/**
 * overland2d.js
 * แบบจำลอง Simplified 2D Flow Direction (D8), TWI และ Overland Accumulation บนพื้นที่จริง อบต.ตาสิทธิ์
 */

import { clamp, computeScsCnRunoff } from './hydrology.js';

function distPointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * สร้างตารางกริดบนขอบเขตพิกัดจริงที่ครอบคลุมทั้ง 9 จุดอ้างอิงของ อบต.ตาสิทธิ์ และอ่างฯ ข้างเคียง
 */
export function buildSpatialGrid(tasitParams) {
  const cols = 24;
  const rows = 20;
  const cellSizeM = 650;

  // ขอบเขตครอบคลุม 9 verified_points (lat: 12.896..13.076, lon: 101.198..101.279)
  const bounds = {
    min_lng: 101.182,
    max_lng: 101.294,
    min_lat: 12.888,
    max_lat: 13.088
  };

  const polylines = tasitParams.spatial_reference.demo_schematic_polylines;
  const canals = polylines.canals || [];
  const verifiedVillages = tasitParams.spatial_reference.verified_points.filter((p) => p.category === 'village');
  const zones = tasitParams.hydrology_and_hydraulics.demo_subcatchments_tasit.zones;

  // ผูกหมู่บ้านเข้ากับ subcatchment zone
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
      const lng = bounds.min_lng + (c + 0.5) * dLng;
      const lat = bounds.max_lat - (r + 0.5) * dLat;

      // ระยะห่างถึงแนวคลองสังเขป (พิกัดใน JSON เป็น [lat, lon])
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

      // หาหมู่บ้านอ้างอิงที่ใกล้ที่สุด (Voronoi / Nearest Village Center)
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

      // DEM สังเขป: ตอนเหนือและเนินเขาระฆังสูงกว่าทางใต้และแนวคลองปลวกแดงที่ไหลลงอ่างฯ หนองปลาไหล
      const normY = 1 - r / (rows - 1); // 1 = เหนือ, 0 = ใต้
      const hillDist = Math.hypot(lng - 101.233, lat - 13.065);
      const hillBonus = 18 * Math.exp(-(hillDist * hillDist) / 0.0008);
      const canalCarve = 5.5 * Math.exp(-distToCanalM / 800);
      const elevationM = 24 + normY * 32 + hillBonus - canalCarve;

      // ประเภทการใช้ที่ดินโครงร่างตามโซนหมู่บ้านและแนวคลอง
      let lulcClass = 'agriculture_row';
      let hsg = zone.default_hsg || 'B';
      if (distToCanalM < 250) {
        lulcClass = 'residential_medium';
      } else if (nearestVillage.id === 'moo3_nong_khang_khao') {
        lulcClass = 'industrial';
        hsg = 'C';
      } else if (nearestVillage.id === 'moo1_khlong_kram' && minVDist < 0.018) {
        lulcClass = 'residential_dense';
      } else if (nearestVillage.id === 'moo2_khao_rakhang' && lat > 13.045) {
        lulcClass = 'forest_good';
      } else if (nearestVillage.id === 'moo4_noen_samran' && minVDist < 0.015) {
        lulcClass = 'residential_dense';
      }

      cells.push({
        index: r * cols + c,
        row: r,
        col: c,
        lng,
        lat,
        elevationM,
        slopePct: 0.5,
        distToCanalM,
        drainageDensityKmSq: distToCanalM < 600 ? 2.2 : (distToCanalM < 1300 ? 1.5 : 0.8),
        villageId: nearestVillage.id,
        zoneId: zone.id,
        zoneBaseCn: zone.composite_cn_amc2,
        lulcClass,
        hsg,
        cellAreaM2: cellSizeM * cellSizeM,
        d8TargetIndex: -1,
        flowVec: [0, 0],
        upstreamCount: 1,
        twi: 6.0,
        runoffMm: 0,
        accumulationM3: 0,
        depthEstM: 0
      });
    }
  }

  // คำนวณ Slope, D8 Flow Direction และ Topographic Wetness Index (TWI = ln(As / tan(beta)))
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

  // Topological sort (สูงลงต่ำ) เพื่อนับพื้นที่สะสม (Upstream Count) สำหรับคำนวณ TWI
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

  return { cols, rows, cellSizeM, bounds, cells, sortedDesc };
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
