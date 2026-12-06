/**
 * overland2d.js
 * แบบจำลอง Simplified 2D Flow Direction (D8), TWI และ Overland Accumulation บนพื้นที่จริง อบต.ตาสิทธิ์
 * ใช้ข้อมูลความสูง DEM จริง 24x25 (Copernicus DEM GLO-90, m MSL) และตัดขอบเขตจริงจาก tasit_boundary.geojson
 */

import { clamp, computeScsCnRunoff } from './hydrology.js';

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

function distPointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * สร้างตารางกริดบนขอบเขตพิกัดจริง โดยอ่านความสูง m MSL (24x25) และเช็ก Point-in-Polygon ในแนวเขต ต.ตาสิทธิ์
 */
export function buildSpatialGrid(tasitParams, demData = null, boundaryGeoJson = null) {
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
  const polylines = tasitParams.spatial_reference.demo_schematic_polylines;
  const canals = polylines.canals || [];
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

      let minDistDeg = Infinity;
      for (const canal of canals) {
        for (let k = 0; k < canal.coordinates.length - 1; k++) {
          const [lat1, lon1] = canal.coordinates[k];
          const [lat2, lon2] = canal.coordinates[k + 1];
          const d = distPointToSegment(lng, lat, lon1, lat1, lon2, lat2);
          if (d < minDistDeg) minDistDeg = d;
        }
      }
      const distToCanalM = minDistDeg * 111000;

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
        drainageDensityKmSq: distToCanalM < 600 ? 2.2 : (distToCanalM < 1300 ? 1.5 : 0.8),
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
    minMsl: demData?.min_msl ?? Math.min(...cells.map((c) => c.elevationM)),
    maxMsl: demData?.max_msl ?? Math.max(...cells.map((c) => c.elevationM)),
    cells,
    sortedDesc
  };
}

/**
 * จำลองการไหลบ่าบนผิวดิน (2D Overland Accumulation)
 */
export function runOverland2dSimulation(grid, simParams, rainfall) {
  const sudsRed = Number(simParams.suds_cn_reduction) || 0;
  const blockage = clamp(Number(simParams.pipe_blockage_ratio) || 0, 0, 0.85);
  const tailwaterPenalty = Number(simParams.tailwater_offset_m) || 0;

  for (const cell of grid.cells) {
    const scs = computeScsCnRunoff(rainfall.eventRainfallMm, cell.zoneBaseCn, sudsRed, simParams.amc_mode);
    cell.runoffMm = scs.runoffMm;
    cell.accumulationM3 = (scs.runoffMm / 1000) * cell.cellAreaM2;
  }

  for (const idx of grid.sortedDesc) {
    const cell = grid.cells[idx];
    if (cell.d8TargetIndex >= 0) {
      const retention = cell.distToCanalM < 450
        ? clamp(0.14 + blockage * 0.45 + tailwaterPenalty * 0.12, 0.1, 0.75)
        : clamp(0.06 + blockage * 0.12, 0.05, 0.25);
      grid.cells[cell.d8TargetIndex].accumulationM3 += cell.accumulationM3 * (1 - retention);
    }
  }

  let maxDepthM = 0;
  const pumpRelief = simParams.pump_active === false ? 0 : Math.min(0.25, (Number(simParams.pump_multiplier) || 1) * 0.08);
  for (const cell of grid.cells) {
    const eqAccum = cell.accumulationM3 / cell.cellAreaM2;
    const pondingFactor = cell.slopePct < 2.0 ? 1.3 : (cell.slopePct < 5.0 ? 1.0 : 0.68);
    const raw = Math.pow(eqAccum, 0.52) * 0.14 * pondingFactor * (1 + blockage * 0.5 + tailwaterPenalty * 0.18);
    cell.depthEstM = clamp(raw * (1 - pumpRelief), 0, 2.2);
    if (cell.depthEstM > maxDepthM) maxDepthM = cell.depthEstM;
  }

  return { maxDepthM };
}
