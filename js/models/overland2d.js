/**
 * overland2d.js
 * แบบจำลอง Simplified 2D Flow Direction (D8), TWI และ Overland Accumulation บนพื้นที่จริง อบต.ตาสิทธิ์
 * ใช้ข้อมูลความสูง DEM จริง 24x25 (Copernicus DEM GLO-90, m MSL) และตัดขอบเขตจริงจาก tasit_boundary.geojson
 */

import { clamp, computeRainfallAndEws, computeScsCnRunoff } from './hydrology.js';
import { evaluateCanalCapacities } from './canalCapacityModel.js';

export function extractBoundaryRings(boundaryGeoJson) {
  const rings = [];
  if (!boundaryGeoJson?.features) return rings;
  for (const feat of boundaryGeoJson.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    if (geom.type === 'Polygon' && geom.coordinates?.[0]) {
      rings.push(geom.coordinates[0]);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates || []) {
        if (poly?.[0]) rings.push(poly[0]);
      }
    }
  }
  return rings;
}

export function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) &&
      (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInBoundary(lng, lat, rings) {
  if (!rings || rings.length === 0) return true;
  return rings.some((ring) => pointInRing(lng, lat, ring));
}

/**
 * Bilinear Interpolation จากตารางกริด (24x25) ที่จุดพิกัดใดๆ (lat, lng)
 */
export function bilinearSample(grid, lat, lng, accessor) {
  const { min_lng, max_lng, min_lat, max_lat } = grid.bounds;
  const dLng = (max_lng - min_lng) / grid.cols;
  const dLat = (max_lat - min_lat) / grid.rows;

  const colF = clamp((lng - min_lng) / dLng - 0.5, 0, grid.cols - 1);
  const rowF = clamp((max_lat - lat) / dLat - 0.5, 0, grid.rows - 1);

  const c0 = Math.floor(colF);
  const r0 = Math.floor(rowF);
  const c1 = Math.min(grid.cols - 1, c0 + 1);
  const r1 = Math.min(grid.rows - 1, r0 + 1);

  const tx = colF - c0;
  const ty = rowF - r0;

  const v00 = accessor(grid.cells[r0 * grid.cols + c0]);
  const v10 = accessor(grid.cells[r0 * grid.cols + c1]);
  const v01 = accessor(grid.cells[r1 * grid.cols + c0]);
  const v11 = accessor(grid.cells[r1 * grid.cols + c1]);

  const top = v00 * (1 - tx) + v10 * tx;
  const bot = v01 * (1 - tx) + v11 * tx;
  return top * (1 - ty) + bot * ty;
}

const OSM_WATERWAY_CATEGORIES = new Set(['river', 'canal', 'stream']);

const DEFAULT_OSM_TO_CANAL_MODEL = {
  528387717: 'khlong_raweng_upper',
  528386952: 'khlong_raweng_kram',
  322442192: 'west_main_channel',
  695513809: 'khlong_yai',
  27838590: 'khlong_yai',
  1055271781: 'khlong_chak_chao_diao',
  1055275821: 'khlong_chak_chao_diao',
  1498997895: 'khlong_nong_krap'
};

function distPointToSegmentMeters(pxLon, pyLat, x1Lon, y1Lat, x2Lon, y2Lat, mPerDegLon, mPerDegLat) {
  const px = (pxLon - x1Lon) * mPerDegLon;
  const py = (pyLat - y1Lat) * mPerDegLat;
  const dx = (x2Lon - x1Lon) * mPerDegLon;
  const dy = (y2Lat - y1Lat) * mPerDegLat;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px, py);
  const t = clamp((px * dx + py * dy) / lenSq, 0, 1);
  return Math.hypot(px - t * dx, py - t * dy);
}

/**
 * ความยาวส่วนของเส้นตรง (ในพิกัดเมตรเทียบกับศูนย์กลางเซลล์) ที่อยู่ภายในรัศมี radiusM สำหรับคำนวณ D_d = sum(L) / (pi * R^2)
 */
function clippedLengthInRadiusM(axM, ayM, bxM, byM, radiusM) {
  const dx = bxM - axM;
  const dy = byM - ayM;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return 0;
  const a = lenSq;
  const b = 2 * (axM * dx + ayM * dy);
  const c = axM * axM + ayM * ayM - radiusM * radiusM;
  const disc = b * b - 4 * a * c;
  if (disc <= 0) return 0;
  const sqrtD = Math.sqrt(disc);
  const t0 = clamp((-b - sqrtD) / (2 * a), 0, 1);
  const t1 = clamp((-b + sqrtD) / (2 * a), 0, 1);
  if (t1 <= t0) return 0;
  return (t1 - t0) * Math.sqrt(lenSq);
}

function collectWaterwayPolylines(tasitParams, waterwaysGeoJson) {
  const lines = [];
  let osmCount = 0;
  let schematicCount = 0;

  if (waterwaysGeoJson?.features) {
    for (const feat of waterwaysGeoJson.features) {
      const p = feat.properties || {};
      const g = feat.geometry;
      if (!g || !OSM_WATERWAY_CATEGORIES.has(p.category)) continue;

      const osmId = p.osm_id ? Number(p.osm_id) : null;
      const canalModelId = osmId ? (DEFAULT_OSM_TO_CANAL_MODEL[osmId] || null) : null;

      if (g.type === 'LineString' && Array.isArray(g.coordinates) && g.coordinates.length >= 2) {
        lines.push({
          coordsLonLat: g.coordinates,
          osmId,
          canalModelId,
          isSchematic: false
        });
        osmCount += 1;
      } else if (g.type === 'MultiLineString' && Array.isArray(g.coordinates)) {
        for (const part of g.coordinates) {
          if (part.length >= 2) {
            lines.push({
              coordsLonLat: part,
              osmId,
              canalModelId,
              isSchematic: false
            });
          }
        }
        osmCount += 1;
      }
    }
  }

  const schematicCanals = tasitParams?.spatial_reference?.demo_schematic_polylines?.canals || [];
  for (const sc of schematicCanals) {
    if (!Array.isArray(sc.coordinates) || sc.coordinates.length < 2) continue;
    lines.push({
      coordsLonLat: sc.coordinates.map(([lat, lon]) => [lon, lat]),
      osmId: null,
      canalModelId: sc.canal_model_id || null,
      isSchematic: true
    });
    schematicCount += 1;
  }

  return { lines, osmCount, schematicCount };
}

/**
 * สร้างตารางกริดบนขอบเขตพิกัดจริง โดยอ่านความสูง m MSL (24x25), เช็ก Point-in-Polygon และวิเคราะห์ระยะ/ความหนาแน่นลำน้ำจริงจาก OSM + สังเขป
 */
export function buildSpatialGrid(tasitParams, demData = null, boundaryGeoJson = null, waterwaysGeoJson = null) {
  const cols = demData?.cols || 24;
  const rows = demData?.rows || 25;
  const cellSizeM = 600;

  const bounds = demData?.bounds || {
    min_lng: 101.168,
    max_lng: 101.296,
    min_lat: 12.888,
    max_lat: 13.092
  };

  const boundaryRings = extractBoundaryRings(boundaryGeoJson);
  const { lines: waterwayLines, osmCount: osmWaterwayCount, schematicCount: schematicCanalCount } = collectWaterwayPolylines(tasitParams, waterwaysGeoJson);
  const densityRadiusM = 1000;
  const densityAreaKm2 = Math.PI * 1.0 * 1.0;

  // เตรียม Bounding Box ต่อเส้นลำน้ำเพื่อเร่งความเร็วในการค้นหาเฉพาะเส้นที่อยู่ในระยะใกล้เซลล์
  const preparedLines = waterwayLines.map((line) => {
    let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const [lon, lat] of line.coordsLonLat) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    return { ...line, minLon, maxLon, minLat, maxLat };
  });

  const verifiedVillages = tasitParams.spatial_reference.verified_points.filter((p) => p.category === 'village');
  const zones = tasitParams.hydrology_and_hydraulics.demo_subcatchments_tasit.zones;

  const villageZoneMap = {
    moo1_khlong_kram: zones[0],
    moo2_khao_rakhang: zones[1],
    moo3_nong_khang_khao: zones[2],
    moo4_noen_samran: zones[3]
  };

  const dLng = (bounds.max_lng - bounds.min_lng) / cols;
  const dLat = (bounds.max_lat - bounds.min_lat) / rows;
  const cells = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const lng = bounds.min_lng + (c + 0.5) * dLng;
      const lat = bounds.max_lat - (r + 0.5) * dLat;
      const inTasitBoundary = pointInBoundary(lng, lat, boundaryRings);

      const mPerDegLat = 111195;
      const mPerDegLon = 111195 * Math.cos((lat * Math.PI) / 180);
      const radiusDeg = 0.011; // ~1.2 กม. สำหรับกรอง Bounding Box รอบเซลล์ในการคำนวณ D_d

      let minDistM = Infinity;
      let nearestOsmWayId = null;
      let nearestCanalModelId = null;
      let sumLengthWithin1KmM = 0;

      for (const line of preparedLines) {
        const coords = line.coordsLonLat;
        const nearBBox =
          lng >= line.minLon - radiusDeg &&
          lng <= line.maxLon + radiusDeg &&
          lat >= line.minLat - radiusDeg &&
          lat <= line.maxLat + radiusDeg;

        for (let k = 0; k < coords.length - 1; k++) {
          const [lon1, lat1] = coords[k];
          const [lon2, lat2] = coords[k + 1];
          const dM = distPointToSegmentMeters(lng, lat, lon1, lat1, lon2, lat2, mPerDegLon, mPerDegLat);
          if (dM < minDistM) {
            minDistM = dM;
            nearestOsmWayId = line.osmId;
            nearestCanalModelId = line.canalModelId;
          }
          if (nearBBox) {
            const axM = (lon1 - lng) * mPerDegLon;
            const ayM = (lat1 - lat) * mPerDegLat;
            const bxM = (lon2 - lng) * mPerDegLon;
            const byM = (lat2 - lat) * mPerDegLat;
            sumLengthWithin1KmM += clippedLengthInRadiusM(axM, ayM, bxM, byM, densityRadiusM);
          }
        }
      }

      const distToCanalM = Number.isFinite(minDistM) ? minDistM : 5000;
      const drainageDensityKmSq = (sumLengthWithin1KmM / 1000) / densityAreaKm2;

      let nearestVillage = verifiedVillages[0];
      let minVDist = Infinity;
      for (const v of verifiedVillages) {
        const d = Math.hypot(lng - v.lon, lat - v.lat);
        if (d < minVDist) {
          minVDist = d;
          nearestVillage = v;
        }
      }
      const zone = villageZoneMap[nearestVillage.id] || zones[0];

      let elevationM;
      let isRealDem = false;
      if (demData?.grid_elevations_msl && demData.grid_elevations_msl.length === cols * rows) {
        elevationM = Number(demData.grid_elevations_msl[idx]);
        isRealDem = true;
      } else {
        const normY = 1 - r / (rows - 1);
        elevationM = 44 + normY * 50;
      }

      let lulcClass = 'agriculture_row';
      let lulcNumeric = 3;
      let hsg = zone.default_hsg || 'B';
      if (distToCanalM < 250) {
        lulcClass = 'residential_medium';
        lulcNumeric = 3;
      } else if (nearestVillage.id === 'moo3_nong_khang_khao') {
        lulcClass = 'industrial';
        lulcNumeric = 5;
        hsg = 'C';
      } else if (nearestVillage.id === 'moo1_khlong_kram' && minVDist < 0.018) {
        lulcClass = 'residential_dense';
        lulcNumeric = 4;
      } else if (nearestVillage.id === 'moo2_khao_rakhang' && lat > 13.045) {
        lulcClass = 'forest_good';
        lulcNumeric = 1;
      } else if (nearestVillage.id === 'moo4_noen_samran' && minVDist < 0.015) {
        lulcClass = 'residential_dense';
        lulcNumeric = 4;
      }

      cells.push({
        index: idx,
        row: r,
        col: c,
        lng,
        lat,
        dLng,
        dLat,
        inTasitBoundary,
        elevationM,
        isRealDem,
        slopePct: 0.5,
        distToCanalM,
        nearestOsmWayId,
        nearestCanalModelId,
        drainageDensityKmSq,
        overbankDepthM: 0,
        isCanalOverflowArea: false,
        canalOverflowStress: 0,
        villageId: nearestVillage.id,
        zoneId: zone.id,
        zoneBaseCn: zone.composite_cn_amc2,
        lulcClass,
        lulcNumeric,
        hsg,
        cellAreaM2: cellSizeM * cellSizeM,
        d8TargetIndex: -1,
        flowVec: [0, 0],
        upstreamCount: 1,
        twi: 6.0,
        runoffMm: 0,
        accumulationM3: 0,
        depthEstM: 0,
        mslFloodDepthM: 0,
        isFloodedByMsl: false
      });
    }
  }

  const neighbors = [
    [-1, -1], [0, -1], [1, -1],
    [-1,  0],          [1,  0],
    [-1,  1], [0,  1], [1,  1]
  ];

  for (const cell of cells) {
    let bestDrop = 0;
    let bestNeighbor = null;
    let maxGrad = 0.002;

    for (const [dc, dr] of neighbors) {
      const nc = cell.col + dc;
      const nr = cell.row + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nb = cells[nr * cols + nc];
      const stepDist = cellSizeM * Math.hypot(dc, dr);
      const drop = (cell.elevationM - nb.elevationM) / stepDist;
      if (drop > maxGrad) maxGrad = drop;
      if (drop > bestDrop) {
        bestDrop = drop;
        bestNeighbor = { nb, dc, dr };
      }
    }

    cell.slopePct = clamp(maxGrad * 100, 0.2, 22);
    if (bestNeighbor) {
      cell.d8TargetIndex = bestNeighbor.nb.index;
      const len = Math.hypot(bestNeighbor.dc, bestNeighbor.dr) || 1;
      cell.flowVec = [bestNeighbor.dc / len, bestNeighbor.dr / len];
    }
  }

  const sortedDesc = cells.map((c) => c.index).sort((a, b) => cells[b].elevationM - cells[a].elevationM);
  for (const idx of sortedDesc) {
    const cell = cells[idx];
    if (cell.d8TargetIndex >= 0) {
      cells[cell.d8TargetIndex].upstreamCount += cell.upstreamCount;
    }
  }
  for (const cell of cells) {
    const specificAreaAs = (cell.upstreamCount * cell.cellAreaM2) / cellSizeM;
    const tanBeta = Math.max(0.002, cell.slopePct / 100);
    cell.twi = Math.log(specificAreaAs / tanBeta);
  }

  return {
    cols,
    rows,
    cellSizeM,
    bounds,
    boundaryRings,
    osmWaterwayCount,
    schematicCanalCount,
    minMsl: demData?.min_msl ?? Math.min(...cells.map((c) => c.elevationM)),
    maxMsl: demData?.max_msl ?? Math.max(...cells.map((c) => c.elevationM)),
    cells,
    sortedDesc
  };
}

/**
 * จำลองการไหลบ่าบนผิวดิน (2D Overland Accumulation) ผสานผลคลองล้นตลิ่งตามแนว polyline (d_canal <= 450 ม.)
 */
export function runOverland2dSimulation(grid, simParams, rainfall, canalCapacities = null) {
  const sudsRed = Number(simParams.suds_cn_reduction) || 0;
  const blockage = clamp(Number(simParams.pipe_blockage_ratio) || 0, 0, 0.85);
  const tailwaterPenalty = Number(simParams.tailwater_offset_m) || 0;
  const canalById = new Map((canalCapacities?.canals || []).map((c) => [c.id, c]));
  const eventRainMm = Math.max(0, Number(rainfall?.eventRainfallMm) || 0);
  const durationHr = clamp(Number(rainfall?.durationHr ?? simParams.rainfall_duration_hr) || 3, 0.5, 24);

  if (eventRainMm <= 0) {
    for (const cell of grid.cells) {
      cell.runoffMm = 0;
      cell.accumulationM3 = 0;
      cell.overbankDepthM = 0;
      cell.isCanalOverflowArea = false;
      cell.depthEstM = 0;
    }
    return { maxDepthM: 0 };
  }

  for (const cell of grid.cells) {
    const scs = computeScsCnRunoff(eventRainMm, cell.zoneBaseCn, sudsRed, simParams.amc_mode);
    cell.runoffMm = scs.runoffMm;
    cell.accumulationM3 = (scs.runoffMm / 1000) * cell.cellAreaM2;
    cell.overbankDepthM = 0;
    cell.isCanalOverflowArea = false;
  }

  // น้ำฝนที่ตกต่อเนื่องนาน (durationHr สูง) ลดอัตราการซึมผิวดินและเพิ่มสัดส่วนน้ำท่าที่สะสมลงลุ่มต่ำ
  const durationAccumFactor = 1 + Math.min(0.24, Math.max(0, durationHr - 1) * 0.02);

  for (const idx of grid.sortedDesc) {
    const cell = grid.cells[idx];
    if (cell.d8TargetIndex >= 0) {
      const canalObj = cell.nearestCanalModelId ? canalById.get(cell.nearestCanalModelId) : null;
      const isBankOverflow = Boolean(canalObj && canalObj.loadRatio > 1.0 && cell.distToCanalM <= 450);
      const baseRetention = cell.distToCanalM < 450
        ? clamp(0.14 + blockage * 0.45 + tailwaterPenalty * 0.12 + (isBankOverflow ? 0.22 : 0), 0.1, 0.82)
        : clamp(0.06 + blockage * 0.12, 0.05, 0.25);
      const retention = clamp(baseRetention / durationAccumFactor, 0.04, 0.82);
      grid.cells[cell.d8TargetIndex].accumulationM3 += cell.accumulationM3 * (1 - retention);
    }
  }

  let maxDepthM = 0;
  const pumpRelief = simParams.pump_active === false ? 0 : Math.min(0.25, (Number(simParams.pump_multiplier) || 1) * 0.08);
  // ความสามารถระบายน้ำและซึมผิวดินเริ่มต้น: ป้องกันฝนเบา (เช่น 15 มม./1 ชม.) ไม่ให้กลายเป็นน้ำท่วมเทียม
  const microDrainThresholdM = clamp(0.024 * (1 - blockage * 0.55) * (1 - Math.min(0.35, Math.max(0, durationHr - 1) * 0.03)), 0.008, 0.026);

  for (const cell of grid.cells) {
    const eqAccum = cell.accumulationM3 / cell.cellAreaM2;
    const pondingFactor = cell.slopePct < 2.0 ? 1.3 : (cell.slopePct < 5.0 ? 1.0 : 0.68);
    const raw = Math.pow(eqAccum, 0.52) * 0.14 * pondingFactor * durationAccumFactor * (1 + blockage * 0.5 + tailwaterPenalty * 0.18);
    let overlandDepthM = 0;
    if (cell.runoffMm > 0 || eqAccum > 0.006) {
      const netRaw = raw - microDrainThresholdM;
      overlandDepthM = netRaw > 0 ? clamp(netRaw * (1 - pumpRelief), 0, 2.2) : 0;
    }

    const canalObj = cell.nearestCanalModelId ? canalById.get(cell.nearestCanalModelId) : null;
    let overbankAddM = 0;
    if (canalObj && canalObj.loadRatio > 1.0 && cell.distToCanalM <= 450) {
      const proxFactor = clamp(1 - (cell.distToCanalM / 450) * 0.85, 0.15, 1.0);
      const excessRatio = clamp(canalObj.loadRatio - 1.0, 0, 3.0);
      const volHeadM = clamp((canalObj.overflowVolumeM3 || 0) / (Math.max(1000, canalObj.length_m) * 450), 0, 0.65);
      overbankAddM = clamp((0.12 * excessRatio + volHeadM * 0.55) * proxFactor, 0.04, 0.95);
      cell.overbankDepthM = overbankAddM;
      cell.isCanalOverflowArea = true;
    }

    cell.depthEstM = clamp(overlandDepthM + overbankAddM, 0, 2.5);
    if (cell.depthEstM > maxDepthM) maxDepthM = cell.depthEstM;
  }

  return { maxDepthM };
}

/**
 * สรุปพื้นที่น้ำท่วมจากแบบจำลอง 2D (ฝน × เวลา) ภายในขอบเขต อบต.ตาสิทธิ์ (DOPA 63.70 ตร.กม.)
 * แยกตามระดับความลึก >=10 ซม., >=30 ซม., >=60 ซม., หมู่บ้าน ม.1-ม.4, คลองล้นตลิ่ง และสายทางหลัก
 */
export function summarizeDynamicFloodAreas(grid, tasitParams, canalCapacities = null, icsSpecData = null) {
  const refAreaKm2 = Number(tasitParams?.admin_area_km2_dopa) || grid?.tasitGridAreaKm2 || 63.7;
  const insideCells = (grid?.cells || []).filter((c) => c.inTasitBoundary);
  const totalInside = insideCells.length;

  let count10 = 0;
  let count30 = 0;
  let count60 = 0;
  let depthSum10 = 0;
  let maxDepthM = 0;
  let maxCell = null;

  const verifiedVillages = (tasitParams?.spatial_reference?.verified_points || [])
    .filter((p) => p.category === 'village');
  const villageList = verifiedVillages.length > 0 ? verifiedVillages : (tasitParams?.villages || []);
  const villageStatsMap = new Map();
  for (const v of villageList) {
    villageStatsMap.set(v.id, {
      id: v.id,
      name_th: v.name_th,
      lat: v.lat,
      lon: v.lon,
      totalCells: 0,
      count10: 0,
      count30: 0,
      maxDepthM: 0,
      depthSum10: 0
    });
  }

  for (const cell of insideCells) {
    const d = Number(cell.depthEstM) || 0;
    if (d > maxDepthM) {
      maxDepthM = d;
      maxCell = cell;
    }
    if (d >= 0.1) {
      count10 += 1;
      depthSum10 += d;
    }
    if (d >= 0.3) count30 += 1;
    if (d >= 0.6) count60 += 1;

    const vs = villageStatsMap.get(cell.villageId);
    if (vs) {
      vs.totalCells += 1;
      if (d > vs.maxDepthM) vs.maxDepthM = d;
      if (d >= 0.1) {
        vs.count10 += 1;
        vs.depthSum10 += d;
      }
      if (d >= 0.3) vs.count30 += 1;
    }
  }

  const ratio10 = totalInside > 0 ? count10 / totalInside : 0;
  const ratio30 = totalInside > 0 ? count30 / totalInside : 0;
  const ratio60 = totalInside > 0 ? count60 / totalInside : 0;

  const villages = Array.from(villageStatsMap.values()).map((vs) => {
    const vAreaShareKm2 = totalInside > 0 ? (vs.totalCells / totalInside) * refAreaKm2 : 0;
    const vFlooded10Km2 = totalInside > 0 ? (vs.count10 / totalInside) * refAreaKm2 : 0;
    const vFlooded30Km2 = totalInside > 0 ? (vs.count30 / totalInside) * refAreaKm2 : 0;
    const sharePct = vs.totalCells > 0 ? (vs.count10 / vs.totalCells) * 100 : 0;
    const avgDepth10M = vs.count10 > 0 ? vs.depthSum10 / vs.count10 : 0;
    let status = 'ปกติ';
    let severity = 'normal';
    if (vs.maxDepthM >= 0.6) {
      status = 'ท่วมสูง (>60 ซม.)';
      severity = 'severe';
    } else if (vs.maxDepthM >= 0.3) {
      status = 'ท่วมขัง (>=30 ซม.)';
      severity = 'high';
    } else if (vs.maxDepthM >= 0.1) {
      status = 'น้ำขังผิวดิน (10-30 ซม.)';
      severity = 'watch';
    }
    return {
      id: vs.id,
      name_th: vs.name_th,
      lat: vs.lat,
      lon: vs.lon,
      zoneAreaKm2: vAreaShareKm2,
      area10cmKm2: vFlooded10Km2,
      area30cmKm2: vFlooded30Km2,
      floodedSharePct: sharePct,
      maxDepthEstM: vs.maxDepthM,
      avgFloodedDepthM: avgDepth10M,
      status,
      severity
    };
  }).sort((a, b) => b.maxDepthEstM - a.maxDepthEstM);

  const canals = (canalCapacities?.canals || []).map((c) => {
    const firstArea = c.overflowAreas?.[0] || null;
    const canalCells = insideCells.filter((cell) => cell.nearestCanalModelId === c.id && cell.distToCanalM <= 650);
    let focusCell = null;
    for (const cc of canalCells) {
      if (!focusCell || cc.depthEstM > focusCell.depthEstM) focusCell = cc;
    }
    return {
      id: c.id,
      name_th: c.name_th,
      loadRatio: c.loadRatio,
      loadPct: c.loadPct,
      loadStatus: c.loadStatus,
      isOverflowing: c.isOverflowing,
      overflowVolumeM3: c.overflowVolumeM3 || 0,
      lat: firstArea?.lat ?? focusCell?.lat ?? 13.025,
      lon: firstArea?.lon ?? focusCell?.lon ?? 101.215
    };
  });

  const overflowingCanals = canals.filter((c) => c.isOverflowing).sort((a, b) => b.loadRatio - a.loadRatio);
  const watchCanals = canals.filter((c) => !c.isOverflowing && c.loadRatio >= 0.8).sort((a, b) => b.loadRatio - a.loadRatio);

  const roadLayer = (icsSpecData?.gis_operational_layers || []).find((l) => l.layer_id === 'ics_road_crossings');
  const roadFeatures = roadLayer?.features || icsSpecData?.road_crossings || [];
  const roads = roadFeatures.map((r) => {
    const sampledDepthM = bilinearSample(grid, r.lat, r.lon, (c) => Number(c.depthEstM) || 0);
    const sampledOverbankM = bilinearSample(grid, r.lat, r.lon, (c) => Number(c.overbankDepthM) || 0);
    const modeledDepthM = Number.isFinite(sampledDepthM) ? sampledDepthM : 0;
    const overbankM = Number.isFinite(sampledOverbankM) ? sampledOverbankM : 0;
    const passable = modeledDepthM < 0.30;
    let status = 'สัญจรได้ปกติ';
    if (modeledDepthM >= 0.60) status = 'รถเล็กผ่านไม่ได้ (>60 ซม.)';
    else if (modeledDepthM >= 0.30) status = 'น้ำท่วมผิวจราจรสูง (30-60 ซม.)';
    else if (modeledDepthM >= 0.10) status = 'มีน้ำขังไหล่ทาง (10-30 ซม.)';
    return {
      id: r.id,
      name_th: r.name_th,
      moo: r.moo || '',
      linked_canal_id: r.linked_canal_id || null,
      lat: r.lat,
      lon: r.lon,
      modeledDepthM,
      overbankDepthM: overbankM,
      passable,
      status
    };
  }).sort((a, b) => b.modeledDepthM - a.modeledDepthM);

  return {
    refAreaKm2,
    totalInsideCells: totalInside,
    area10cmKm2: ratio10 * refAreaKm2,
    area10cmPct: ratio10 * 100,
    area30cmKm2: ratio30 * refAreaKm2,
    area30cmPct: ratio30 * 100,
    area60cmKm2: ratio60 * refAreaKm2,
    area60cmPct: ratio60 * 100,
    cells10cmCount: count10,
    cells30cmCount: count30,
    maxDepthM,
    maxDepthLoc: maxCell ? { lat: maxCell.lat, lon: maxCell.lon, villageId: maxCell.villageId } : null,
    avgFloodedDepthM: count10 > 0 ? depthSum10 / count10 : 0,
    villages,
    overflowingCanals,
    watchCanals,
    roads
  };
}

/**
 * สร้างเมทริกซ์ 5×5 (ความเข้มฝน I มม./ชม. × เวลาฝนตก t ชม.) บนสำเนากริดเพื่อเทียบผลลัพธ์แบบโต้ตอบโดยไม่แก้กริดหลัก
 */
export function evaluateIntensityDurationMatrix(
  grid,
  tasitParams,
  baseSimParams,
  canalModelData,
  canalCondition = 'silted',
  intensities = [15, 30, 50, 75, 100],
  durations = [1, 2, 3, 6, 12]
) {
  const workGrid = {
    ...grid,
    cells: (grid?.cells || []).map((c) => ({ ...c }))
  };
  const insideCount = workGrid.cells.filter((c) => c.inTasitBoundary).length;
  const refAreaKm2 = Number(tasitParams?.admin_area_km2_dopa) || grid?.tasitGridAreaKm2 || 63.7;
  const cells = [];

  for (const I of intensities) {
    for (const t of durations) {
      const scenarioParams = {
        ...baseSimParams,
        rain_input_mode: 'rate_duration',
        custom_rain_24h_mm: null,
        custom_intensity_mmhr: null,
        rain_rate_mmhr: I,
        rainfall_duration_hr: t
      };
      const rain = computeRainfallAndEws(tasitParams, scenarioParams);
      const canalEval = canalModelData
        ? evaluateCanalCapacities(canalModelData, rain.rain24hMm, scenarioParams, canalCondition)
        : null;
      const runRes = runOverland2dSimulation(workGrid, scenarioParams, rain, canalEval);

      let count10 = 0;
      let count30 = 0;
      for (const c of workGrid.cells) {
        if (!c.inTasitBoundary) continue;
        if (c.depthEstM >= 0.1) count10 += 1;
        if (c.depthEstM >= 0.3) count30 += 1;
      }
      const ratio10 = insideCount > 0 ? count10 / insideCount : 0;
      const ratio30 = insideCount > 0 ? count30 / insideCount : 0;
      const overflowingCanalsCount = canalEval
        ? (Number.isFinite(canalEval.overflowingCount)
          ? canalEval.overflowingCount
          : (canalEval.canals || []).filter((c) => c.isOverflowing).length)
        : 0;

      let severity = 'none';
      if (ratio30 >= 0.08 || runRes.maxDepthM >= 0.75) severity = 'severe';
      else if (ratio10 >= 0.08 || runRes.maxDepthM >= 0.35 || overflowingCanalsCount >= 2) severity = 'high';
      else if (ratio10 > 0 || overflowingCanalsCount > 0) severity = 'watch';

      cells.push({
        intensityMmHr: I,
        durationHr: t,
        eventRainfallMm: rain.eventRainfallMm,
        area10cmKm2: ratio10 * refAreaKm2,
        area10cmPct: ratio10 * 100,
        area30cmKm2: ratio30 * refAreaKm2,
        maxDepthM: runRes.maxDepthM,
        overflowingCanalsCount,
        severity
      });
    }
  }

  return { intensities, durations, cells };
}
