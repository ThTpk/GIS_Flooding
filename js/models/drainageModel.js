/**
 * drainageModel.js
 * โมดูลคำนวณสมดุลการระบายน้ำ (Storage-Drainage Continuity Model) ตาม 05_drainage_rainfall_tiers.json
 * คำนวณ Q_in, Q_cap_eff, Load Ratio (L_R), V_overflow, h_flood, และ T_drain รายโซน (ม.1–ม.4) และทั้ง 5 ระดับฝน TMD+ศภช.
 */

import { clamp, computeScsCnRunoff } from './hydrology.js';

export function matchRainfallTier(tiers, rain24hMm) {
  for (const t of tiers) {
    const minOk = rain24hMm >= (t.rain_24h_min_mm ?? 0);
    const maxOk = t.rain_24h_max_mm === null ? true : rain24hMm <= t.rain_24h_max_mm;
    if (minOk && maxOk) return t;
  }
  return rain24hMm < 0.1 ? tiers[0] : tiers[tiers.length - 1];
}

function classifyLoadRatio(lr) {
  if (lr < 0.55) return { id: 'normal', label_th: 'ปกติ (ระบายคล่อง)', color: '#16a34a' };
  if (lr <= 0.95) return { id: 'watch', label_th: 'ใกล้เต็มความจุ', color: '#eab308' };
  if (lr <= 1.40) return { id: 'surcharge', label_th: 'เต็มท่อ / เอ่อบ่อพัก (Surcharge)', color: '#f97316' };
  return { id: 'overflow', label_th: 'ล้นระบบ / ท่วมขังวิกฤต', color: '#dc2626' };
}

/**
 * คำนวณสมดุลการระบายน้ำสำหรับความเข้มฝนและปริมาณฝนเหตุการณ์ที่กำหนด
 */
export function evaluateDrainageBalance(drainageData, rain24hMm, intensityMmHr, eventRainfallMm, simParams) {
  const zones = drainageData.drainage_zones;
  const durationHr = clamp(Number(simParams.rainfall_duration_hr) || 3, 0.5, 24);
  const durationSec = durationHr * 3600;

  const blockage = clamp(Number(simParams.pipe_blockage_ratio) || 0, 0, 0.85);
  const nMult = Number(simParams.mannings_n_multiplier) || 1.0;
  const widthMult = Number(simParams.channel_width_multiplier) || 1.0;
  const tailwaterPenalty = Number(simParams.effective_slope_penalty_factor) ||
    clamp(1 - (Number(simParams.tailwater_offset_m) || 0) * 0.25, 0.45, 1.15);
  const sudsRed = Number(simParams.suds_cn_reduction) || 0;
  const extraDetentionTotal = Number(simParams.detention_volume_m3) || 0;
  const totalAreaKm2 = zones.reduce((s, z) => s + z.demo_hydraulics.area_sqkm, 0);

  const zoneResults = zones.map((z) => {
    const h = z.demo_hydraulics;
    const scs = computeScsCnRunoff(eventRainfallMm, h.composite_cn_amc2, sudsRed, simParams.amc_mode);
    const cAdj = clamp(h.composite_c - sudsRed * 0.014, 0.15, 0.95);
    const qInCms = 0.278 * cAdj * intensityMmHr * h.area_sqkm;
    const vRunoffM3 = (scs.runoffMm / 1000) * (h.area_sqkm * 1e6);

    // Q_cap_effective = (1 - blockage) * Q_manning_effective + Q_pump_active
    const qManningEff = h.channel_capacity_qcap_cms * widthMult * (1 / nMult) * Math.sqrt(tailwaterPenalty);
    const qPumpActive = simParams.pump_active === false
      ? 0
      : h.pump_capacity_cms * (Number(simParams.pump_multiplier) || 1.0);
    const qCapEff = Math.max(0.1, (1 - blockage) * qManningEff + qPumpActive);

    const loadRatio = qInCms / qCapEff;
    const loadStatus = classifyLoadRatio(loadRatio);

    const vDetention = h.base_detention_m3 + extraDetentionTotal * (h.area_sqkm / totalAreaKm2);
    // ปริมาตรที่ระบายทันระหว่างฝนตก (สมดุลเชิงต่อเนื่อง)
    const vDrainedDuringStorm = qCapEff * durationSec * 0.65;
    const vOverflowM3 = Math.max(0, vRunoffM3 - vDrainedDuringStorm - vDetention);

    const hFloodM = vOverflowM3 / Math.max(1000, h.ponding_area_m2);
    // หลังฝนหยุด อัตราการระบายสุทธิขึ้นกับท้ายน้ำและปั๊ม (ใช้สัดส่วน 0.6 ของความจุประสิทธิผล)
    const qDrainNet = Math.max(0.25, qCapEff * 0.6);
    const tDrainHr = vOverflowM3 / (3600 * qDrainNet);

    return {
      zone_id: z.zone_id,
      moo: z.moo,
      name_th: z.name_th,
      receiving_water_th: z.receiving_water_th,
      road_crossings: z.road_crossings,
      bottlenecks_and_issues_th: z.bottlenecks_and_issues_th,
      is_demo_parameter: h.is_demo_parameter,
      areaKm2: h.area_sqkm,
      runoffMm: scs.runoffMm,
      vRunoffM3,
      qInCms,
      qCapEff,
      loadRatio,
      loadStatus,
      vDetention,
      vOverflowM3,
      hFloodM,
      tDrainHr
    };
  });

  const totalQIn = zoneResults.reduce((s, z) => s + z.qInCms, 0);
  const totalQCapEff = zoneResults.reduce((s, z) => s + z.qCapEff, 0);
  const overallLoadRatio = totalQIn / Math.max(0.1, totalQCapEff);
  const totalOverflowM3 = zoneResults.reduce((s, z) => s + z.vOverflowM3, 0);
  const maxDepthM = Math.max(...zoneResults.map((z) => z.hFloodM));
  const maxDrainHr = Math.max(...zoneResults.map((z) => z.tDrainHr));
  const activeTier = matchRainfallTier(drainageData.rainfall_tiers, rain24hMm);

  return {
    rain24hMm,
    activeTier,
    totalQIn,
    totalQCapEff,
    overallLoadRatio,
    overallStatus: classifyLoadRatio(overallLoadRatio),
    totalOverflowM3,
    maxDepthM,
    maxDrainHr,
    zoneResults
  };
}

/**
 * ประเมินตารางเปรียบเทียบครบทั้ง 5 ระดับฝน (TMD + ศภช.) ภายใต้เงื่อนไขสถานการณ์ปัจจุบัน
 */
export function evaluateAllFiveRainfallTiers(drainageData, simParams) {
  const durationHr = clamp(Number(simParams.rainfall_duration_hr) || 3, 0.5, 24);
  return drainageData.rainfall_tiers.map((tier) => {
    const p24 = tier.representative_rain_mm;
    const iEff = (p24 * 0.42) / Math.pow(durationHr, 0.55);
    const pStorm = p24 * Math.min(1, Math.pow(durationHr / 24, 0.25));
    const bal = evaluateDrainageBalance(drainageData, p24, iEff, pStorm, simParams);
    return {
      tier,
      balance: bal
    };
  });
}
