/**
 * ahpRisk.js
 * แบบจำลอง GIS-MCDA / AHP 7 ปัจจัย (CR = 0.01136) ตาม 03_tasit_area_parameters.json
 */

import { clamp } from './hydrology.js';

function scoreDistanceFromRiver(distM) {
  if (distM < 100) return 5;
  if (distM <= 250) return 4;
  if (distM <= 500) return 3;
  if (distM <= 1000) return 2;
  return 1;
}

function scoreSlope(slopePct) {
  if (slopePct < 2) return 5;
  if (slopePct <= 5) return 4;
  if (slopePct <= 10) return 3;
  if (slopePct <= 15) return 2;
  return 1;
}

function scoreLulc(lulcClass) {
  if (lulcClass === 'industrial' || lulcClass === 'commercial' || lulcClass === 'paved_roads') return 5;
  if (lulcClass === 'residential_dense') return 4;
  if (lulcClass === 'residential_medium' || lulcClass === 'agriculture_row') return 3;
  if (lulcClass === 'agriculture_orchard_good' || lulcClass === 'residential_rural') return 2;
  return 1;
}

function scoreTwi(twi) {
  if (twi > 12) return 5;
  if (twi >= 9) return 4;
  if (twi >= 6) return 3;
  if (twi >= 3) return 2;
  return 1;
}

function scoreDrainageDensity(dd) {
  if (dd > 2.5) return 5;
  if (dd >= 1.8) return 4;
  if (dd >= 1.2) return 3;
  if (dd >= 0.6) return 2;
  return 1;
}

function scoreRainfall24h(rain24hMm) {
  if (rain24hMm > 150) return 5;
  if (rain24hMm >= 90) return 4;
  if (rain24hMm >= 60) return 3;
  if (rain24hMm >= 35) return 2;
  return 1;
}

function scoreSoilHsg(hsg) {
  if (hsg === 'D') return 5;
  if (hsg === 'C') return 4;
  if (hsg === 'B') return 3;
  return 1;
}

export function classifyFsi(fsiScore, fsiClasses) {
  for (const c of fsiClasses) {
    if (fsiScore >= c.min && fsiScore <= c.max) return c;
  }
  return fsiClasses[fsiClasses.length - 1];
}

/**
 * คำนวณ Flood Susceptibility Index (FSI = sum(w_i * R_i), ช่วง 1.0–5.0)
 * รวมแรงกดดันน้ำล้นตลิ่งตามแนว polyline ของคลองที่ล้นจริง (distToCanalM <= 450 ม.)
 */
export function computeAhpFloodRisk(grid, tasitParams, basinHydro, simParams, rainfall, canalCapacities = null) {
  const ahp = tasitParams.ahp_model;
  const weightMap = Object.fromEntries(ahp.factors.map((f) => [f.id, f.weight]));
  const fsiClasses = ahp.fsi_classification;
  const canalById = new Map((canalCapacities?.canals || []).map((c) => [c.id, c]));

  // ปรับเพิ่มคะแนนความเสี่ยงพลวัตเมื่อท่อตัน/น้ำล้นตลิ่ง/ท้ายน้ำสูง หรือลดลงเมื่อใช้ SuDS/แก้มลิง
  const blockage = clamp(Number(simParams.pipe_blockage_ratio) || 0, 0, 0.85);
  const tailwater = Number(simParams.tailwater_offset_m) || 0;
  const sudsRelief = (Number(simParams.suds_cn_reduction) || 0) * 0.04;
  const hydraulicStress = clamp((basinHydro.utilizationRatio - 1.5) * 0.08 + blockage * 0.6 + tailwater * 0.25 - sudsRelief, -0.4, 0.75);

  const rainScore = scoreRainfall24h(rainfall.rain24hMm);

  for (const cell of grid.cells) {
    const rDist = scoreDistanceFromRiver(cell.distToCanalM);
    const rSlope = scoreSlope(cell.slopePct);
    const rLulc = scoreLulc(cell.lulcClass);
    const rTwi = scoreTwi(cell.twi);
    const rDd = scoreDrainageDensity(cell.drainageDensityKmSq);
    const rRain = rainScore;
    const rHsg = scoreSoilHsg(cell.hsg);

    const baseFsi =
      weightMap.distance_from_river * rDist +
      weightMap.slope * rSlope +
      weightMap.lulc * rLulc +
      weightMap.twi * rTwi +
      weightMap.drainage_density * rDd +
      weightMap.rainfall * rRain +
      weightMap.soil_hsg * rHsg;

    let canalOverflowStress = 0;
    const canalObj = cell.nearestCanalModelId ? canalById.get(cell.nearestCanalModelId) : null;
    if (canalObj && cell.distToCanalM <= 450) {
      if (canalObj.loadRatio > 1.0) {
        const proxFactor = clamp(1 - (cell.distToCanalM / 450) * 0.65, 0.35, 1.0);
        canalOverflowStress = clamp((canalObj.loadRatio - 1.0) * 0.45 * proxFactor, 0.08, 0.85);
      } else if (canalObj.loadRatio >= 0.80) {
        canalOverflowStress = clamp(0.12 * (1 - cell.distToCanalM / 450), 0.02, 0.12);
      }
    }
    cell.canalOverflowStress = canalOverflowStress;

    const dynamicFsi = clamp(baseFsi + hydraulicStress + canalOverflowStress, 1.0, 5.0);
    cell.fsiScore = dynamicFsi;
    cell.fsiClass = classifyFsi(dynamicFsi, fsiClasses);
  }

  const villagePoints = tasitParams.spatial_reference.verified_points.filter((p) => p.category === 'village');
  const zoneByVillage = {
    moo1_khlong_kram: basinHydro.zoneResults[0],
    moo2_khao_rakhang: basinHydro.zoneResults[1],
    moo3_nong_khang_khao: basinHydro.zoneResults[2],
    moo4_noen_samran: basinHydro.zoneResults[3]
  };

  const villageSummaries = villagePoints.map((v) => {
    const insideCells = grid.cells.filter((c) => c.inTasitBoundary && c.villageId === v.id);
    const vCells = insideCells.length ? insideCells : grid.cells.filter((c) => c.villageId === v.id);
    const avgFsi = vCells.length
      ? vCells.reduce((s, c) => s + c.fsiScore, 0) / vCells.length
      : 2.5;
    const peakFsi = vCells.length ? Math.max(...vCells.map((c) => c.fsiScore)) : 2.5;
    const combinedFsi = clamp(0.75 * avgFsi + 0.25 * peakFsi, 1.0, 5.0);
    const maxDepthEstM = vCells.length ? Math.max(...vCells.map((c) => c.depthEstM)) : 0;
    const zoneHydro = zoneByVillage[v.id];

    return {
      id: v.id,
      name: v.name_th,
      moo: v.moo,
      lat: v.lat,
      lon: v.lon,
      fsiScore: combinedFsi,
      fsiClass: classifyFsi(combinedFsi, fsiClasses),
      maxDepthEstM,
      zoneHydro
    };
  });

  const overallFsi = Math.max(...villageSummaries.map((v) => v.fsiScore));
  const overallClass = classifyFsi(overallFsi, fsiClasses);

  return {
    consistency: ahp.consistency,
    factors: ahp.factors,
    overallFsi,
    overallClass,
    villageSummaries
  };
}
