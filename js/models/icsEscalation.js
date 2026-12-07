/**
 * icsEscalation.js
 * โมดูลประเมินระดับบัญชาการเหตุการณ์ฉุกเฉิน 0–3 แบบ Worst-Signal Escalation จาก 4 สัญญาณพร้อมกัน,
 * คำนวณความน่าจะเป็นรายปี AEP = 1/T, จัดการสถานะปฏิบัติการใน localStorage และสร้างร่างรายงาน SitRep / CBS / ประกาศประชาชน
 */

export const ICS_STORAGE_KEY = 'tasit_ics_ops_state_v1';

export const MAIN_CANAL_IDS = ['khlong_raweng_kram', 'khlong_pluak_daeng', 'khlong_yai'];
export const EDGE_CANAL_IDS = [
  'khlong_phuthai',
  'west_main_channel',
  'khlong_raweng_upper',
  'khlong_chak_chao_diao',
  'khlong_nong_krap'
];

export const ESCALATION_LEVEL_META = [
  {
    level: 0,
    id: 'level_0_normal',
    code: 'GREEN',
    color: '#16a34a',
    badgeBg: '#dcfce7',
    badgeText: '#166534',
    label_th: 'ระดับ 0: ปกติ',
    ddpm_statutory_level: 'ภารกิจเตรียมพร้อมก่อนเกิดภัย (Pre-Flood: Mitigation & Preparedness)'
  },
  {
    level: 1,
    id: 'level_1_watch',
    code: 'YELLOW',
    color: '#ca8a04',
    badgeBg: '#fef9c3',
    badgeText: '#854d0e',
    label_th: 'ระดับ 1: เฝ้าระวัง',
    ddpm_statutory_level: 'สาธารณภัยขนาดเล็ก (ระดับ 1) — ผอ.ท้องถิ่นเตรียมพร้อมรับมือ'
  },
  {
    level: 2,
    id: 'level_2_warning',
    code: 'ORANGE',
    color: '#ea580c',
    badgeBg: '#ffedd5',
    badgeText: '#9a3412',
    label_th: 'ระดับ 2: แจ้งเตือน / เปิด กอปภ.',
    ddpm_statutory_level: 'สาธารณภัยขนาดเล็ก (ระดับ 1 เต็มรูป) เตรียมประสานจังหวัด (ระดับ 2)'
  },
  {
    level: 3,
    id: 'level_3_critical_evacuation',
    code: 'RED',
    color: '#dc2626',
    badgeBg: '#fee2e2',
    badgeText: '#991b1b',
    label_th: 'ระดับ 3: วิกฤต / อพยพ',
    ddpm_statutory_level: 'สาธารณภัยระดับ 1 ขั้นวิกฤต → ร้องขอยกระดับสู่ระดับ 2 (ผู้ว่าราชการจังหวัดระยอง)'
  }
];

export const RESERVOIR_STATUS_OPTIONS = [
  {
    level: 0,
    short_th: 'ปกติ (< รนก.)',
    label_th: 'ปกติ (< รนก. หนองปลาไหล 163.75 / ดอกกราย 79.41 / คลองใหญ่ 45.47 ล้าน ลบ.ม.)'
  },
  {
    level: 1,
    short_th: 'เฝ้าระวัง (เริ่มพร่อง/ผัน 9.0 cms)',
    label_th: 'เฝ้าระวัง (ใกล้ รนก. / เริ่มพร่องน้ำหรือสูบผันคลองใหญ่ 9.0 ลบ.ม./วิ)'
  },
  {
    level: 2,
    short_th: 'แจ้งเตือน (น้ำหนุน Backwater)',
    label_th: 'แจ้งเตือน (ระบายน้ำต่อเนื่อง เกิดน้ำหนุน Backwater ในคลองปลวกแดง–คลองใหญ่)'
  },
  {
    level: 3,
    short_th: 'วิกฤต (Spillway 56.38+ / Z.62 เต็มตลิ่ง)',
    label_th: 'วิกฤต (ระบายล้น Spillway เช่น ดอกกราย >=56.38 ลบ.ม./วิ หรือ Z.62 แตะตลิ่ง 6.85 ม.รทก. / 153 ลบ.ม./วิ)'
  }
];

export const ROAD_STATUS_META = {
  OPEN: {
    code: 'OPEN',
    label_th: 'ผ่านได้ปกติ',
    short_th: 'เปิดปกติ',
    color: '#16a34a',
    badgeBg: '#dcfce7',
    badgeText: '#166534'
  },
  CAUTION_SMALL_CARS: {
    code: 'CAUTION_SMALL_CARS',
    label_th: 'น้ำขัง / รถเล็กโปรดระวัง',
    short_th: 'ระวังรถเล็ก',
    color: '#f97316',
    badgeBg: '#ffedd5',
    badgeText: '#9a3412'
  },
  DETOUR_CLOSED: {
    code: 'DETOUR_CLOSED',
    label_th: 'ปิดเส้นทาง / ใช้ทางเลี่ยง',
    short_th: 'ปิดทาง-เลี่ยง',
    color: '#dc2626',
    badgeBg: '#fee2e2',
    badgeText: '#991b1b'
  }
};

function getSafeStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    return null;
  }
  return null;
}

export function createDefaultIcsOpsState(specData = null) {
  const layers = specData?.gis_operational_layers || [];
  const roadFeatures = layers.find((l) => l.layer_id === 'ics_road_crossings')?.features || [];
  const shelterFeatures = layers.find((l) => l.layer_id === 'ics_shelter_candidates')?.features || [];
  const zoneSeeds = layers.find((l) => l.layer_id === 'ics_pump_sandbag_deployments')?.seed_zones || [];

  const road_statuses = {};
  for (const r of roadFeatures) {
    road_statuses[r.id] = r.default_status || 'OPEN';
  }

  const shelters = {};
  for (const s of shelterFeatures) {
    shelters[s.id] = {
      verified_by_sao: false,
      checklist_5: [false, false, false, false, false],
      capacity_people: s.default_capacity_people ?? 0,
      current_evacuees: 0,
      note: ''
    };
  }

  const resources_by_zone = {};
  for (const z of zoneSeeds) {
    resources_by_zone[z.zone_id] = {
      pumps_count: z.model_default_pump_cms > 0 ? 1 : 0,
      total_pump_cms: z.model_default_pump_cms,
      pump_status: 'STANDBY',
      sandbags_deployed: 0,
      boats_count: 0,
      trucks_count: 0,
      is_user_verified_inventory: false
    };
  }

  return {
    version: 1,
    reservoir_status_level: 0,
    reservoir_status_note: '',
    checked_ics_tasks: {},
    checked_action_center_tasks: [],
    road_statuses,
    shelters,
    custom_shelters: [],
    resources_by_zone,
    support_request: 'ขอรับการสนับสนุนเครื่องสูบน้ำเคลื่อนที่ รถยกสูง และทีมเฝ้าระวังระดับน้ำร่วมกับอำเภอปลวกแดง/ชลประทาน'
  };
}

export function loadIcsOpsState(specData = null) {
  const defaults = createDefaultIcsOpsState(specData);
  const storage = getSafeStorage();
  if (!storage) return defaults;

  try {
    const raw = storage.getItem(ICS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;

    return {
      ...defaults,
      ...parsed,
      checked_ics_tasks: { ...defaults.checked_ics_tasks, ...(parsed.checked_ics_tasks || {}) },
      checked_action_center_tasks: Array.isArray(parsed.checked_action_center_tasks) ? parsed.checked_action_center_tasks : [],
      road_statuses: { ...defaults.road_statuses, ...(parsed.road_statuses || {}) },
      shelters: Object.fromEntries(
        Object.keys(defaults.shelters).map((k) => [
          k,
          {
            ...defaults.shelters[k],
            ...(parsed.shelters?.[k] || {}),
            checklist_5: Array.isArray(parsed.shelters?.[k]?.checklist_5)
              ? parsed.shelters[k].checklist_5.slice(0, 5)
              : [...defaults.shelters[k].checklist_5]
          }
        ])
      ),
      custom_shelters: Array.isArray(parsed.custom_shelters) ? parsed.custom_shelters : [],
      resources_by_zone: Object.fromEntries(
        Object.keys(defaults.resources_by_zone).map((k) => [
          k,
          { ...defaults.resources_by_zone[k], ...(parsed.resources_by_zone?.[k] || {}) }
        ])
      )
    };
  } catch {
    return defaults;
  }
}

export function saveIcsOpsState(state) {
  const storage = getSafeStorage();
  if (!storage || !state) return false;
  try {
    storage.setItem(ICS_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function resetIcsOpsState(specData = null) {
  const fresh = createDefaultIcsOpsState(specData);
  saveIcsOpsState(fresh);
  return fresh;
}

/**
 * คำนวณความน่าจะเป็นที่ฝนหรือระดับน้ำจะเกิดซ้ำในปีใดๆ: AEP = 1 / T
 */
export function computeAnnualExceedanceProbability(returnPeriodYears) {
  const T = Math.max(1, Number(returnPeriodYears) || 2);
  const aep = 1 / T;
  const aepPct = aep * 100;
  const pctStr = Number.isInteger(aepPct) ? `${aepPct}` : aepPct.toFixed(1);
  return {
    returnPeriodYears: T,
    aep,
    aepPct,
    label_th: `รอบ ${T} ปี (โอกาสเกิด ${pctStr}%/ปี)`,
    explanation_th: `เหตุการณ์รอบ ${T} ปี มีโอกาสเกิดซ้ำได้ ${pctStr}% ในทุกๆ ปี ไม่ได้แปลว่าจะเกิดแค่ ${T} ปีต่อครั้ง`
  };
}

function classifyRainSignal(rain24hMm) {
  const p = Math.max(0, Number(rain24hMm) || 0);
  if (p > 150.0) {
    return { level: 3, valueText: `${p.toFixed(1)} มม./24 ชม.`, reason_th: `ฝน 24 ชม. ${p.toFixed(0)} มม. > เกณฑ์วิกฤต ศภช. 150 มม.` };
  }
  if (p >= 90.0) {
    return { level: 2, valueText: `${p.toFixed(1)} มม./24 ชม.`, reason_th: `ฝน 24 ชม. ${p.toFixed(0)} มม. ถึงเกณฑ์แจ้งเตือน ศภช. (90–150 มม.)` };
  }
  if (p >= 60.0) {
    return { level: 1, valueText: `${p.toFixed(1)} มม./24 ชม.`, reason_th: `ฝน 24 ชม. ${p.toFixed(0)} มม. เข้าเกณฑ์เฝ้าระวัง (60–89.9 มม.)` };
  }
  return { level: 0, valueText: `${p.toFixed(1)} มม./24 ชม.`, reason_th: `ฝน 24 ชม. ${p.toFixed(0)} มม. ต่ำกว่าเกณฑ์เฝ้าระวัง (<60 มม.)` };
}

function classifyCanalLoadSignal(canalCapacities, fallbackMaxLr = 0) {
  const canals = canalCapacities?.canals;
  if (!Array.isArray(canals) || canals.length === 0) {
    const lr = Math.max(0, Number(fallbackMaxLr) || 0);
    const pct = `${(lr * 100).toFixed(0)}%`;
    if (lr >= 1.5) return { level: 3, valueText: `L_R สูงสุด ${pct}`, reason_th: `Load Ratio คลองสูงสุด ${pct} (>= 150%)`, maxLoadRatio: lr };
    if (lr >= 1.0) return { level: 2, valueText: `L_R สูงสุด ${pct}`, reason_th: `Load Ratio คลองสูงสุด ${pct} (ล้นตลิ่ง >= 100%)`, maxLoadRatio: lr };
    if (lr >= 0.8) return { level: 1, valueText: `L_R สูงสุด ${pct}`, reason_th: `Load Ratio คลองสูงสุด ${pct} (ใกล้เต็มตลิ่ง 80–99%)`, maxLoadRatio: lr };
    return { level: 0, valueText: `L_R สูงสุด ${pct}`, reason_th: `ทุกคลอง L_R < 80% (${pct})`, maxLoadRatio: lr };
  }

  const mainCanals = canals.filter((c) => MAIN_CANAL_IDS.includes(c.id));
  const maxLR = Math.max(0, ...canals.map((c) => c.loadRatio));
  const maxMainLR = Math.max(0, ...mainCanals.map((c) => c.loadRatio));
  const critCount = canals.filter((c) => c.loadRatio >= 1.50).length;
  const overflowCount = canals.filter((c) => c.loadRatio >= 1.00).length;
  const topCanal = canals.reduce((best, c) => (c.loadRatio > (best?.loadRatio ?? -1) ? c : best), canals[0]);
  const topMain = mainCanals.reduce((best, c) => (c.loadRatio > (best?.loadRatio ?? -1) ? c : best), mainCanals[0] || topCanal);

  if (maxMainLR >= 1.50 || critCount >= 6) {
    return {
      level: 3,
      maxLoadRatio: maxLR,
      valueText: `L_R สูงสุด ${(maxLR * 100).toFixed(0)}% (${overflowCount}/${canals.length} ล้น)`,
      reason_th: `คลองสายหลัก ${topMain.name_th.split(' (')[0]} L_R = ${(topMain.loadRatio * 100).toFixed(0)}% และมี ${critCount}/${canals.length} คลองล้นวิกฤต (>=150%)`
    };
  }
  if (maxMainLR >= 1.00) {
    return {
      level: 2,
      maxLoadRatio: maxLR,
      valueText: `L_R สูงสุด ${(maxLR * 100).toFixed(0)}% (${overflowCount}/${canals.length} ล้น)`,
      reason_th: `คลองสายหลัก ${topMain.name_th.split(' (')[0]} ล้นตลิ่ง L_R = ${(topMain.loadRatio * 100).toFixed(0)}% (>=100%)`
    };
  }
  if (maxLR >= 0.80) {
    return {
      level: 1,
      maxLoadRatio: maxLR,
      valueText: `L_R สูงสุด ${(maxLR * 100).toFixed(0)}%`,
      reason_th: `${topCanal.name_th.split(' (')[0]} มีภาระ ${(topCanal.loadRatio * 100).toFixed(0)}% (ใกล้เต็ม/ล้นเฉพาะคลองชายขอบ)`
    };
  }
  return {
    level: 0,
    maxLoadRatio: maxLR,
    valueText: `สูงสุด ${(maxLR * 100).toFixed(0)}% (<80%)`,
    reason_th: 'คลองทั้ง 8 สายรับน้ำได้ปกติ (L_R < 80%)'
  };
}

function classifyReservoirSignal(reservoirStatusLevel) {
  const lvl = Math.min(3, Math.max(0, Math.round(Number(reservoirStatusLevel) || 0)));
  const opt = RESERVOIR_STATUS_OPTIONS[lvl];
  return {
    level: lvl,
    valueText: opt.short_th,
    reason_th: opt.label_th
  };
}

function classifyMslSignal(waterLevelMsl) {
  const h = Number(waterLevelMsl) || 0;
  if (h >= 80.0) {
    return { level: 3, valueText: `${h.toFixed(1)} ม.รทก.`, reason_th: `ระดับน้ำอ้างอิง ${h.toFixed(1)} ม.รทก. >= 80.0 ม. (ถึงศูนย์พื้นที่/ม.3/ม.2)` };
  }
  if (h >= 72.0) {
    return { level: 2, valueText: `${h.toFixed(1)} ม.รทก.`, reason_th: `ระดับน้ำอ้างอิง ${h.toFixed(1)} ม.รทก. (72.0–79.9 ม. ท่วม ม.1+ม.4 / ประชิดศูนย์พื้นที่)` };
  }
  if (h >= 65.0) {
    return { level: 1, valueText: `${h.toFixed(1)} ม.รทก.`, reason_th: `ระดับน้ำอ้างอิง ${h.toFixed(1)} ม.รทก. (65.0–71.9 ม. แตะระดับ ม.1 64 ม.)` };
  }
  return { level: 0, valueText: `${h.toFixed(1)} ม.รทก.`, reason_th: `ระดับน้ำอ้างอิง ${h.toFixed(1)} ม.รทก. < 65.0 ม. (อยู่ในคลอง/อ่างฯ)` };
}

/**
 * ประเมินระดับวิกฤต 0–3 ตามหลัก Worst-Signal Escalation จาก 4 สัญญาณพร้อมกัน
 */
export function evaluateWorstSignalEscalation({
  rain24hMm = 0,
  canalCapacities = null,
  maxCanalLoadRatio = 0,
  reservoirStatusLevel = 0,
  waterLevelMsl = 60
} = {}) {
  const s1 = { id: 'signal_rain', name_th: '1. ฝน 24 ชม. (TMD/ศภช.)', ...classifyRainSignal(rain24hMm) };
  const s2 = { id: 'signal_canal_lr', name_th: '2. ภาระคลอง 8 สาย (L_R)', ...classifyCanalLoadSignal(canalCapacities, maxCanalLoadRatio) };
  const s3 = { id: 'signal_reservoir', name_th: '3. อ่างฯ & น้ำหนุนปลายทาง', ...classifyReservoirSignal(reservoirStatusLevel) };
  const s4 = { id: 'signal_msl', name_th: '4. ระดับน้ำ ม.รทก. (DEM)', ...classifyMslSignal(waterLevelMsl) };

  const rawSignals = [s1, s2, s3, s4];
  const finalLevel = Math.max(...rawSignals.map((s) => s.level));
  const levelMeta = ESCALATION_LEVEL_META[finalLevel];

  const signalLevels = rawSignals.map((s) => {
    const meta = ESCALATION_LEVEL_META[s.level];
    return {
      ...s,
      code: meta.code,
      color: meta.color,
      badgeBg: meta.badgeBg,
      badgeText: meta.badgeText,
      levelLabel_th: meta.label_th,
      isPrimaryTrigger: s.level === finalLevel && finalLevel > 0
    };
  });

  const primaryTriggers = signalLevels.filter((s) => s.isPrimaryTrigger);
  const primaryTriggerReason = primaryTriggers.length > 0
    ? primaryTriggers.map((t) => `${t.name_th}: ${t.reason_th}`).join(' | ')
    : 'ทุกสัญญาณอยู่ในเกณฑ์ปกติ (ระดับ 0)';

  const relocateThresholdMsl = 75.5;
  const cpElevationMsl = 77.0;
  const mslNum = Number(waterLevelMsl) || 0;
  const needsRelocationWarning = mslNum >= relocateThresholdMsl;
  const commandPostWarning = {
    needsRelocationWarning,
    thresholdMsl: relocateThresholdMsl,
    elevationMsl: cpElevationMsl,
    waterLevelMsl: mslNum,
    message_th: mslNum >= cpElevationMsl
      ? `เตือนวิกฤต: ระดับน้ำ (${mslNum.toFixed(1)} ม.) แตะ/เกินพื้นดินศูนย์ประสานงาน ต.ตาสิทธิ์ (77.0 ม.รทก.) — ให้ย้าย กอปภ. ขึ้นชั้น 2 หรือศูนย์สำรองพื้นที่สูง ม.2 (>85 ม.รทก.) ทันที`
      : (needsRelocationWarning
        ? `เฝ้าระวังย้าย กอปภ.: ระดับน้ำ (${mslNum.toFixed(1)} ม.) เหลือระยะพ้นน้ำ <= 1.5 ม. จากศูนย์ประสานงาน ต.ตาสิทธิ์ (77.0 ม.) — เตรียมย้ายขึ้นชั้น 2 หรือจุดสูง >85 ม.รทก.`
        : `ศูนย์ประสานงานพื้นที่ ต.ตาสิทธิ์ (77.0 ม.รทก.) พ้นน้ำ +${(cpElevationMsl - mslNum).toFixed(1)} ม.`)
  };

  return {
    finalLevel,
    levelMeta,
    signalLevels,
    primaryTriggers,
    primaryTriggerReason,
    commandPostWarning
  };
}

function formatThaiTimestamp(date = new Date()) {
  return date.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function summarizeReportContext(state) {
  const {
    escalation,
    rain24hMm = 0,
    waterLevelMsl = 72,
    canalCapacities = null,
    opsState = {},
    specData = {},
    simState = null
  } = state;

  const roadFeatures = specData?.gis_operational_layers?.find((l) => l.layer_id === 'ics_road_crossings')?.features || [];
  const shelterFeatures = specData?.gis_operational_layers?.find((l) => l.layer_id === 'ics_shelter_candidates')?.features || [];

  const overflowCanals = (canalCapacities?.canals || [])
    .filter((c) => c.loadRatio >= 1.0)
    .map((c) => `${c.name_th.split(' (')[0]} (L_R ${c.loadPct.toFixed(0)}%)`);
  const overflowCanalsSummary = overflowCanals.length > 0 ? overflowCanals.join(', ') : 'ยังไม่มีคลองล้นตลิ่ง (L_R < 100%)';

  const roadLines = roadFeatures.map((r) => {
    const code = opsState.road_statuses?.[r.id] || r.default_status || 'OPEN';
    const meta = ROAD_STATUS_META[code] || ROAD_STATUS_META.OPEN;
    return `${r.name_th.split(' (')[0]} (${r.moo}): ${meta.label_th}`;
  });
  const closedRoads = roadFeatures.filter((r) => (opsState.road_statuses?.[r.id] || 'OPEN') !== 'OPEN');
  const closedRoadsShort = closedRoads.length > 0
    ? closedRoads.map((r) => r.name_th.split('–')[0].trim()).join(', ')
    : 'จุดน้ำท่วมขังและคอสะพานใน ม.1–ม.4';

  const zones = Object.entries(opsState.resources_by_zone || {});
  const totalPumps = zones.reduce((s, [, z]) => s + (Number(z.pumps_count) || 0), 0);
  const totalPumpCms = zones.reduce((s, [, z]) => s + (Number(z.total_pump_cms) || 0), 0);
  const totalSandbags = zones.reduce((s, [, z]) => s + (Number(z.sandbags_deployed) || 0), 0);
  const totalBoats = zones.reduce((s, [, z]) => s + (Number(z.boats_count) || 0), 0);

  const verifiedShelters = [
    ...shelterFeatures
      .filter((s) => opsState.shelters?.[s.id]?.verified_by_sao)
      .map((s) => {
        const st = opsState.shelters[s.id];
        return `${s.name_th} (${s.dem_elevation_m_msl} ม.รทก., รับได้ ${st.capacity_people || 0} คน / พักอยู่ ${st.current_evacuees || 0} คน)`;
      }),
    ...(opsState.custom_shelters || [])
      .filter((s) => s.verified_by_sao)
      .map((s) => `${s.name_th} ม.${s.moo} (รับได้ ${s.capacity_people || 0} คน / พักอยู่ ${s.current_evacuees || 0} คน)`)
  ];

  const verifiedSheltersText = verifiedShelters.length > 0
    ? verifiedShelters.join('; ')
    : (specData?.citizen_view_spec?.unverified_shelter_fallback_message_th || 'รอ กอปภ.พื้นที่ศึกษา ตรวจรับรองศูนย์พักพิงทางการ (โทร 038-010-812)');

  const resLvl = Number(opsState.reservoir_status_level) || 0;
  const reservoirLabel = RESERVOIR_STATUS_OPTIONS[resLvl]?.label_th || RESERVOIR_STATUS_OPTIONS[0].label_th;

  const affectedVillages = (simState?.ahp?.villageSummaries || [])
    .filter((v) => v.fsiScore >= 3.0 || v.maxDepthEstM >= 0.15)
    .map((v) => v.name.split(' (')[0]);
  const affectedVillagesText = affectedVillages.length > 0 ? affectedVillages.join(', ') : 'ม.1–ม.4 ต.ตาสิทธิ์';

  return {
    timestamp: formatThaiTimestamp(),
    icsLevelLabel: escalation?.levelMeta?.label_th || 'ระดับ 0: ปกติ',
    ddpmStatutoryLevel: escalation?.levelMeta?.ddpm_statutory_level || '',
    primaryTriggerReason: escalation?.primaryTriggerReason || '-',
    rain24hMm: Number(rain24hMm).toFixed(1),
    reservoirStatusLabel: reservoirLabel,
    floodMsl: Number(waterLevelMsl).toFixed(1),
    overflowCanalsSummary,
    roadStatusesSummary: roadLines.join(' | '),
    closedRoadsShort,
    resourcesAndSheltersSummary: `เครื่องสูบน้ำ ${totalPumps} เครื่อง (${totalPumpCms.toFixed(1)} m³/s), กระสอบทราย ${totalSandbags.toLocaleString()} ใบ, เรือ ${totalBoats} ลำ | ศูนย์พักพิง: ${verifiedSheltersText}`,
    verifiedSheltersText,
    affectedVillagesText,
    supportRequest: opsState.support_request || 'ประสานติดตามสถานการณ์และเตรียมกำลังเสริม'
  };
}

function applyTemplate(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => (vars[key] !== undefined ? String(vars[key]) : ''));
}

export function buildSitRepText(state) {
  const c = summarizeReportContext(state);
  const tpl = state?.specData?.report_templates?.sitrep_template_th
    || 'รายงานสถานการณ์อุทกภัย (SitRep) — กอปภ.พื้นที่ศึกษา ต.ตาสิทธิ์\nวัน/เวลา: {{timestamp}}\nระดับ: {{ics_level_label}} ({{ddpm_statutory_level}})\nสัญญาณหลัก: {{primary_trigger_reason}}\n1) ฝน: {{rain_24h_mm}} มม. | อ่างฯ: {{reservoir_status_label}} | ม.รทก.: {{flood_msl}}\n2) คลองล้น: {{overflow_canals_summary}}\n3) ถนน: {{road_statuses_summary}}\n4) ทรัพยากร/ศูนย์พักพิง: {{resources_and_shelters_summary}}\n5) ข้อเสนอ: {{support_request}}';
  return applyTemplate(tpl, {
    timestamp: c.timestamp,
    ics_level_label: c.icsLevelLabel,
    ddpm_statutory_level: c.ddpmStatutoryLevel,
    primary_trigger_reason: c.primaryTriggerReason,
    rain_24h_mm: c.rain24hMm,
    reservoir_status_label: c.reservoirStatusLabel,
    flood_msl: c.floodMsl,
    overflow_canals_summary: c.overflowCanalsSummary,
    road_statuses_summary: c.roadStatusesSummary,
    resources_and_shelters_summary: c.resourcesAndSheltersSummary,
    support_request: c.supportRequest
  });
}

export function buildCbsRequestText(state) {
  const c = summarizeReportContext(state);
  const tpl = state?.specData?.report_templates?.cbs_request_template_th
    || 'แบบคำขอแจ้งเตือน CBS (1784)\nระดับ: {{ics_level_label}} | เกณฑ์: {{primary_trigger_reason}}\nข้อความ: ระวังน้ำท่วม {{closed_roads_short}} โทร 038-010-812 หรือ 1784';
  return applyTemplate(tpl, {
    ics_level_label: c.icsLevelLabel,
    primary_trigger_reason: c.primaryTriggerReason,
    closed_roads_short: c.closedRoadsShort
  });
}

export function buildCitizenAlertText(state) {
  const c = summarizeReportContext(state);
  const tpl = state?.specData?.report_templates?.citizen_announcement_template_th
    || 'ประกาศแจ้งเตือนภัยพื้นที่ ต.ตาสิทธิ์\nเวลา: {{timestamp}} | สถานะ: {{ics_level_label}}\nพื้นที่: {{affected_villages_th}}\nถนน: {{road_statuses_summary}}\nจุดอพยพ: {{verified_shelters_or_notice}}';
  return applyTemplate(tpl, {
    timestamp: c.timestamp,
    ics_level_label: c.icsLevelLabel,
    affected_villages_th: c.affectedVillagesText,
    road_statuses_summary: c.roadStatusesSummary,
    verified_shelters_or_notice: c.verifiedSheltersText
  });
}
