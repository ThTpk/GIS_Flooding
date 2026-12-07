/**
 * icsCommandPanel.js
 * แถบ Worst-Signal Escalation 4 สัญญาณ (ไม่บีบพื้นที่แผนที่), คำอธิบาย AEP = 1/T + ข้อควรระวัง 5 ประการ + ลิงก์สด 6 แหล่ง
 * และแท็บ "บัญชาการ ICS" (Checklist 6 บทบาทใน localStorage, SOP 5 จุดเสี่ยง, ทรัพยากร/ศูนย์พักพิง, SitRep/CBS/ประกาศ, สายด่วน 11 หน่วยงาน)
 */

import {
  RESERVOIR_STATUS_OPTIONS,
  ROAD_STATUS_META,
  computeAnnualExceedanceProbability,
  buildSitRepText,
  buildCbsRequestText,
  buildCitizenAlertText
} from '../models/icsEscalation.js';

const ICS_ROLE_LABELS = [
  { key: 'incident_commander', title_th: '1. ผู้บัญชาการเหตุการณ์ (IC / ผู้อำนวยการท้องถิ่น)' },
  { key: 'command_staff_pio_safety_liaison', title_th: '2. ฝ่ายอำนวยการ (PIO แจ้งเตือน / LNO ประสาน / Safety)' },
  { key: 'operations_section', title_th: '3. ส่วนปฏิบัติการ (Operations — กองช่าง / อปพร.)' },
  { key: 'planning_gis_section', title_th: '4. ส่วนวางแผนและข้อมูล GIS (Planning & GIS)' },
  { key: 'logistics_section', title_th: '5. ส่วนส่งกำลังบำรุง (Logistics — สูบน้ำ / กระสอบทราย / พักพิง)' },
  { key: 'finance_admin_relief_section', title_th: '6. ส่วนการเงินและเยียวยา (Finance / Admin & Relief)' }
];

const SITE_SOP_DETAILS = {
  road_hwy3138_sao: {
    mechanism_th: 'คลองระเวิง–คลองกรำ (way/528386952) ตัดผ่าน ทล.3138; ถนนทำตัวเป็นคันกั้นน้ำหากท่อลอดอุดตัน',
    sop_th: 'ตรวจเปิดตะแกรงหน้าศูนย์ประสานงานพื้นที่–ตลาดตาสิทธิ์ เดินเครื่องสูบน้ำโซน ม.2 และประสาน แขวงฯ ระยอง (1586 / 038-611-590) หากน้ำ >30 ซม. ห้ามรถเล็กผ่าน + ย้าย กอปภ. ขึ้นชั้น 2/จุดสูง >85 ม. เมื่อใกล้ 77 ม.รทก.'
  },
  road_m1_khlong_kram: {
    mechanism_th: 'จุดต่ำสุดในตำบล (64 ม.รทก.) รับน้ำ 2 ทางจากลำน้ำฝั่งตะวันตกและคลองระเวิง–คลองกรำ (สูบตั้งต้น = 0 m³/s)',
    sop_th: 'เร่งกำจัดวัชพืชคอสะพาน ระดมเครื่องสูบน้ำเคลื่อนที่และกระสอบทรายเข้าปากซอยคลองกรำ 8–ย่านจัดสรร แจ้ง PEA (1129) ตัดไฟชั้นล่าง และอพยพกลุ่มเปราะบางขึ้นเนินสูง ม.2'
  },
  road_hwy3574_khao_noi: {
    mechanism_th: 'น้ำหลากเร็วจากเชิงเขาเขาระฆังลงคลองระเวิงตอนบน (way/528387717) และคอสะพาน ทล.3574',
    sop_th: 'ขุดลอกคลองระเวิง–กรำล่วงหน้า (ยืดขีดรับฝนจาก ~68.4 เป็น ~91.0 มม.) เฝ้าระวังกระแสน้ำเชี่ยวและห้ามขับรถฝ่าช่วงน้ำไหลหลาก'
  },
  road_ry7086_m3: {
    mechanism_th: 'โซนชุมชนหนาแน่นและนิคมฯ (CN สูงสุด 86) ริมคลองภูไทรและ รย.7086 รอยต่อ ทต.จอมพลเจ้าพระยา',
    sop_th: 'ตรวจบ่อหน่วงน้ำ 6 บ่อ ม.3 และเดินเครื่องสูบน้ำเต็มกำลัง ประสานงาน 3 ฝ่าย (พื้นที่ ต.ตาสิทธิ์ – ทต.จอมพลเจ้าพระยา – ทช. 1146 / ทล. 1586) ไม่ให้สูบน้ำดันข้ามเขต'
  },
  road_m4_noen_samran: {
    mechanism_th: 'น้ำชุมชนและเกษตรบรรจบลงคลองปลวกแดง ได้รับผลน้ำหนุน Backwater จากคลองใหญ่ Z.62–อ่างฯ (สูบตั้งต้น = 0 m³/s)',
    sop_th: 'เฝ้าระวังระดับน้ำอ่างฯ (ชป. 1460) เตรียมเครื่องสูบเคลื่อนที่และกระสอบทรายรอบตลาดเนินสำราญ และอพยพกลุ่มเปราะบางก่อนระดับน้ำถึง 71–72 ม.รทก.'
  }
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadTextFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyTextWithFeedback(btnEl, text) {
  try {
    await navigator.clipboard.writeText(text);
    const old = btnEl.textContent;
    btnEl.textContent = '✓ คัดลอกแล้ว';
    setTimeout(() => { btnEl.textContent = old; }, 1400);
  } catch {
    btnEl.textContent = 'คัดลอกไม่สำเร็จ (โปรดเลือกข้อความ)';
  }
}

export function renderAepBadgeHint(aepHintEl, returnPeriodYears) {
  if (!aepHintEl) return;
  const aep = computeAnnualExceedanceProbability(returnPeriodYears);
  aepHintEl.innerHTML = `<strong>AEP = 1/${aep.returnPeriodYears}:</strong> ${aep.label_th} — ${aep.explanation_th}`;
}

/**
 * แถบ Worst-Signal Escalation 4 สัญญาณขนาดกะทัดรัดเหนือพื้นที่แผนที่ (ไม่บีบความสูงแผนที่)
 */
export function renderIcsEscalationStrip(stripEl, { escalation, opsState, specData, returnPeriodYears, onReservoirChange }) {
  if (!stripEl || !escalation) return;

  const lm = escalation.levelMeta;
  const aep = computeAnnualExceedanceProbability(returnPeriodYears);

  const signalChips = escalation.signalLevels.map((s) => {
    const icon = ['🟢', '🟡', '🟠', '🔴'][s.level];
    const trigStyle = s.isPrimaryTrigger ? 'outline:2px solid #0f172a;font-weight:700;' : '';
    return `
      <span class="ics-sig-chip" style="background:${s.badgeBg};color:${s.badgeText};border:1px solid ${s.color};${trigStyle}" title="${escapeHtml(s.reason_th)}">
        ${icon} ${escapeHtml(s.name_th.split(' (')[0])}: <strong>${escapeHtml(s.valueText)}</strong>${s.isPrimaryTrigger ? ' ★' : ''}
      </span>
    `;
  }).join('');

  const reservoirOpts = RESERVOIR_STATUS_OPTIONS.map((opt) =>
    `<option value="${opt.level}" ${Number(opsState.reservoir_status_level) === opt.level ? 'selected' : ''}>${opt.level}: ${opt.short_th}</option>`
  ).join('');

  const liveLinksHtml = (specData?.live_verification_links || []).map((lk) => `
    <a class="ics-live-link" href="${escapeHtml(lk.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(lk.purpose_th)}">🔗 ${escapeHtml(lk.name_th.split(' (')[0])}</a>
  `).join('');

  const cpWarnBanner = escalation.commandPostWarning.needsRelocationWarning
    ? `<span class="ics-cp-alert">⚠️ ${escapeHtml(escalation.commandPostWarning.message_th)}</span>`
    : '';

  stripEl.innerHTML = `
    <div class="ics-strip-row">
      <div class="ics-strip-main">
        <span class="ics-level-pill" style="background:${lm.color};">ICS ${escapeHtml(lm.label_th)}</span>
        <span class="ics-trigger-text"><strong>สัญญาณจุดชนวน (Worst-Signal):</strong> ${escapeHtml(escalation.primaryTriggerReason)}</span>
        ${cpWarnBanner}
      </div>
      <div class="ics-strip-controls">
        <label class="ics-res-label">สถานะอ่างฯ/Z.62:
          <select id="ics-reservoir-select">${reservoirOpts}</select>
        </label>
        <span class="ics-aep-pill" title="${escapeHtml(aep.explanation_th)}">${escapeHtml(aep.label_th)}</span>
      </div>
    </div>
    <div class="ics-strip-subrow">
      <div class="ics-signals-bar">${signalChips}</div>
      <details class="ics-links-details">
        <summary>🔎 ตรวจข้อมูลสด (6 แหล่ง) &amp; ข้อควรระวัง 5 ประการ</summary>
        <div class="ics-links-popover">
          <div class="ics-live-links-row">${liveLinksHtml}</div>
          <div class="ics-caution-grid">
            <div><strong>ขอบเขต What-if vs พยากรณ์จริง:</strong> ผลจำลองในเว็บใช้หน้าตัดคลอง 8 สายสาธิต + IDF ทดลองเพื่อวางแผนล่วงหน้า <u>ไม่ใช่พยากรณ์อากาศจริง</u> — ให้เทียบ TMD / ThaiWater / RID Z.62 ก่อนสั่งการ</div>
            <ul class="gov-list" style="margin:4px 0 0;">
              <li><strong>1. AEP = 1/T:</strong> ฝนรอบ 100 ปีมีโอกาสเกิด 1%/ปี ในทุกๆ ปี ไม่ใช่รอครบ 100 ปี</li>
              <li><strong>2. เกณฑ์ ม.รทก. (Bathtub):</strong> ท่วมซอยลุ่มต่ำใน ม.2 (85 ม.) / ม.3 (82 ม.) เกิดได้จากท่อตัน/ฝนหนักเฉพาะจุดโดยน้ำรวมไม่ต้องถึง 80 ม.</li>
              <li><strong>3. หน้าตัดและกำลังสูบตั้งต้น:</strong> เป็นค่าแบบจำลองสาธิต โปรดกรอกยอดเครื่องสูบ–กระสอบทรายจริงในแท็บ "บัญชาการ ICS"</li>
              <li><strong>4. ศูนย์พักพิงชั่วคราว:</strong> จุดสูง 82–111 ม. ต้องกดรับรอง 5 ข้อหน้างานก่อนเปิดรับผู้อพยพ</li>
              <li><strong>5. ความปลอดภัยชุดปฏิบัติการ:</strong> ประสาน PEA (1129) ตัดไฟจุดท่วมขังและห้ามลุยน้ำเชี่ยวบน ทล.3138 / ทล.3574</li>
            </ul>
          </div>
        </div>
      </details>
    </div>
  `;

  const resSel = stripEl.querySelector('#ics-reservoir-select');
  if (resSel && typeof onReservoirChange === 'function') {
    resSel.addEventListener('change', (e) => {
      onReservoirChange(Number(e.target.value));
    });
  }
}

/**
 * เรนเดอร์แท็บ "บัญชาการ ICS" ภายใน panel-side
 */
export function renderIcsCommandPanel(panelEl, context) {
  if (!panelEl || !context?.escalation || !context?.matrixData || !context?.specData) return;

  const {
    escalation,
    opsState,
    specData,
    matrixData,
    simState,
    rain24hMm,
    waterLevelMsl,
    activeReportType = 'sitrep',
    onOpsStateChange,
    onResetOpsState,
    onFocusLocation,
    onSwitchReportType
  } = context;

  const activeLevelObj = matrixData.incident_levels.find((l) => l.level_number === escalation.finalLevel)
    || matrixData.incident_levels[0];

  // 1) Checklist 6 บทบาท ICS พร้อม Progress Bar และ timestamp ใน localStorage
  let totalTasks = 0;
  let doneTasks = 0;
  const rolesHtml = ICS_ROLE_LABELS.map(({ key, title_th }) => {
    const tasks = activeLevelObj.action_checklist_by_ics_role?.[key] || [];
    if (tasks.length === 0) return '';
    const itemsHtml = tasks.map((text, idx) => {
      const taskKey = `lvl${activeLevelObj.level_number}_${key}_${idx}`;
      const rec = opsState.checked_ics_tasks?.[taskKey];
      const isChecked = Boolean(rec?.checked);
      totalTasks += 1;
      if (isChecked) doneTasks += 1;
      const timeBadge = isChecked && rec?.checked_at
        ? `<span class="ics-checked-time">(${escapeHtml(rec.checked_at)})</span>`
        : '';
      return `
        <label class="checklist-item">
          <input type="checkbox" data-ics-task="${taskKey}" ${isChecked ? 'checked' : ''} />
          <span>${escapeHtml(text)} ${timeBadge}</span>
        </label>
      `;
    }).join('');
    return `
      <div class="ics-role-block">
        <div class="ics-role-title">${escapeHtml(title_th)}</div>
        <div class="checklist-group">${itemsHtml}</div>
      </div>
    `;
  }).join('');

  // 2) SOP 5 จุดเสี่ยง & ปุ่มเปลี่ยนสถานะถนน (OPEN / CAUTION_SMALL_CARS / DETOUR_CLOSED)
  const opLayers = specData.gis_operational_layers || [];
  const roadFeatures = opLayers.find((l) => l.layer_id === 'ics_road_crossings')?.features || [];
  const canalsList = simState?.canalCapacities?.canals || [];

  const sopCardsHtml = roadFeatures.map((rd) => {
    const currentStatus = opsState.road_statuses?.[rd.id] || rd.default_status || 'OPEN';
    const rMeta = ROAD_STATUS_META[currentStatus] || ROAD_STATUS_META.OPEN;
    const linkedCanal = canalsList.find((c) => c.id === rd.linked_canal_id);
    const sopMeta = SITE_SOP_DETAILS[rd.id] || {};
    const statusBtns = ['OPEN', 'CAUTION_SMALL_CARS', 'DETOUR_CLOSED'].map((stKey) => {
      const m = ROAD_STATUS_META[stKey];
      const active = currentStatus === stKey;
      return `<button type="button" class="ics-road-btn ${active ? 'active' : ''}" style="${active ? `background:${m.color};border-color:${m.color};color:#fff;` : ''}" data-road-id="${rd.id}" data-road-status="${stKey}">${escapeHtml(m.short_th)}</button>`;
    }).join('');

    return `
      <div class="village-card" style="border-left:4px solid ${rMeta.color}">
        <div class="village-card-top">
          <span class="village-name">${escapeHtml(rd.name_th)} (${escapeHtml(rd.moo)})</span>
          <button type="button" class="preset-btn focus-water-btn" data-ics-zoom-lat="${rd.lat}" data-ics-zoom-lon="${rd.lon}" data-ics-zoom-label="${escapeHtml(rd.name_th)}">🔍 ซูมจุดนี้</button>
        </div>
        <div class="citation-line">เกณฑ์ล้นคลอง: ตื้น ${rd.critical_rain_silted_mm} / สะอาด ${rd.critical_rain_clean_mm} มม. ${linkedCanal ? `| ปัจจุบัน: <strong style="color:${linkedCanal.loadStatus.color}">${linkedCanal.loadPct.toFixed(0)}%</strong>` : ''} | ${escapeHtml(rd.road_agency)}</div>
        <div class="muted" style="font-size:0.71rem;margin-top:3px;"><strong>SOP:</strong> ${escapeHtml(sopMeta.sop_th || sopMeta.mechanism_th || '')}</div>
        <div class="ics-road-btn-row">${statusBtns}</div>
      </div>
    `;
  }).join('');

  // 3) ตัวจัดการทรัพยากรรายโซน (ม.1–ม.4) & ศูนย์พักพิง (เกณฑ์ 5 ข้อ + เพิ่มจุดใหม่)
  const zoneSeeds = opLayers.find((l) => l.layer_id === 'ics_pump_sandbag_deployments')?.seed_zones || [];
  const resourceRowsHtml = zoneSeeds.map((pz) => {
    const r = opsState.resources_by_zone?.[pz.zone_id] || {};
    return `
      <tr>
        <td>
          <strong>${escapeHtml(pz.name_th.split(' (')[0])}</strong>
          <div class="citation-line">${r.is_user_verified_inventory ? '<span class="badge-verified">ตรวจนับจริง</span>' : '<span class="badge-demo">ค่าตั้งต้นปรับได้</span>'}</div>
        </td>
        <td>
          <input type="number" class="ics-num-in" min="0" max="50" step="1" data-res-zone="${pz.zone_id}" data-res-field="pumps_count" value="${r.pumps_count || 0}" title="จำนวนเครื่องสูบน้ำ" /> เครื่อง
          <input type="number" class="ics-num-in" min="0" max="30" step="0.1" data-res-zone="${pz.zone_id}" data-res-field="total_pump_cms" value="${Number(r.total_pump_cms || 0).toFixed(1)}" title="กำลังสูบรวม (m³/s)" /> m³/s
          <select class="ics-sel-in" data-res-zone="${pz.zone_id}" data-res-field="pump_status">
            <option value="STANDBY" ${r.pump_status === 'STANDBY' ? 'selected' : ''}>STANDBY</option>
            <option value="RUNNING" ${r.pump_status === 'RUNNING' ? 'selected' : ''}>RUNNING</option>
            <option value="FAULT" ${r.pump_status === 'FAULT' ? 'selected' : ''}>FAULT</option>
          </select>
        </td>
        <td>
          <input type="number" class="ics-num-in" min="0" step="50" data-res-zone="${pz.zone_id}" data-res-field="sandbags_deployed" value="${r.sandbags_deployed || 0}" title="กระสอบทราย" /> ใบ
          <div>
            เรือ <input type="number" class="ics-num-in" style="width:40px;" min="0" data-res-zone="${pz.zone_id}" data-res-field="boats_count" value="${r.boats_count || 0}" />
            รถ <input type="number" class="ics-num-in" style="width:40px;" min="0" data-res-zone="${pz.zone_id}" data-res-field="trucks_count" value="${r.trucks_count || 0}" />
          </div>
        </td>
      </tr>
    `;
  }).join('');

  const shelterDef = opLayers.find((l) => l.layer_id === 'ics_shelter_candidates');
  const checks5Labels = shelterDef?.verification_checklist_5 || [];
  const candidateShelters = [
    ...(shelterDef?.features || []),
    ...(opsState.custom_shelters || []).map((cs) => ({ ...cs, isCustom: true }))
  ];

  const sheltersHtml = candidateShelters.map((sh) => {
    const st = sh.isCustom ? sh : (opsState.shelters?.[sh.id] || {});
    const verified = Boolean(st.verified_by_sao);
    const checks = Array.isArray(st.checklist_5) ? st.checklist_5 : [false, false, false, false, false];
    const checksHtml = !sh.isCustom
      ? checks5Labels.map((lbl, i) => `
          <label class="ics-check-mini">
            <input type="checkbox" data-shelter-check-id="${sh.id}" data-shelter-check-idx="${i}" ${checks[i] ? 'checked' : ''} />
            <span>${escapeHtml(lbl)}</span>
          </label>
        `).join('')
      : '';

    return `
      <div class="village-card" style="border-left:4px solid ${verified ? '#16a34a' : '#f59e0b'}">
        <div class="village-card-top">
          <span class="village-name">${escapeHtml(sh.name_th)} (ม.${sh.moo} | ${sh.dem_elevation_m_msl ?? '-'} ม.)</span>
          ${sh.lat && sh.lon ? `<button type="button" class="preset-btn focus-water-btn" data-ics-zoom-lat="${sh.lat}" data-ics-zoom-lon="${sh.lon}" data-ics-zoom-label="${escapeHtml(sh.name_th)}">🔍 ดู</button>` : ''}
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:4px 0;">
          <label class="ics-verify-toggle">
            <input type="checkbox" data-shelter-verify="${sh.id}" data-is-custom="${sh.isCustom ? '1' : '0'}" ${verified ? 'checked' : ''} />
            ${verified ? '<span class="badge-verified">ตรวจรับรองแล้ว (พร้อมเปิดใช้งาน)</span>' : '<span class="badge-demo">รอตรวจรับรองหน้างาน</span>'}
          </label>
          <span style="font-size:0.71rem;">รับได้ <input type="number" class="ics-num-in" min="0" data-shelter-field="capacity_people" data-shelter-id="${sh.id}" data-is-custom="${sh.isCustom ? '1' : '0'}" value="${st.capacity_people || 0}" /> | พัก <input type="number" class="ics-num-in" min="0" data-shelter-field="current_evacuees" data-shelter-id="${sh.id}" data-is-custom="${sh.isCustom ? '1' : '0'}" value="${st.current_evacuees || 0}" /> คน</span>
        </div>
        ${checksHtml ? `<details class="sources-details" style="margin-top:4px;padding:4px 6px;"><summary style="font-size:0.71rem;">เกณฑ์ตรวจรับรองหน้างาน 5 ข้อ (${checks.filter(Boolean).length}/5)</summary><div style="margin-top:4px;">${checksHtml}</div></details>` : ''}
      </div>
    `;
  }).join('');

  // 4) รายงาน SitRep / CBS / ประกาศประชาชน
  const reportState = { escalation, rain24hMm, waterLevelMsl, canalCapacities: simState?.canalCapacities, opsState, specData, simState };
  let generatedReportText = '';
  let reportFileName = 'tasit_sitrep.md';
  if (activeReportType === 'cbs') {
    generatedReportText = buildCbsRequestText(reportState);
    reportFileName = 'tasit_cbs_1784_request.txt';
  } else if (activeReportType === 'citizen') {
    generatedReportText = buildCitizenAlertText(reportState);
    reportFileName = 'tasit_citizen_alert.txt';
  } else {
    generatedReportText = buildSitRepText(reportState);
    reportFileName = 'tasit_sitrep.md';
  }

  // 5) สายด่วน 11 หน่วยงานจริง
  const contactsRowsHtml = (matrixData.interagency_contacts || []).map((c) => {
    const firstPhone = c.phone ? c.phone.split('/')[0].trim().replace(/[^0-9]/g, '') : '';
    const dialBtn = firstPhone
      ? `<a class="ics-dial-btn" href="tel:${firstPhone}">📞 ${escapeHtml(c.phone)}</a> <button type="button" class="preset-btn focus-water-btn" data-copy-text="${escapeHtml(c.phone)}">คัดลอก</button>`
      : `<span class="muted" style="font-size:0.68rem;">ประสานผ่าน อ.ปลวกแดง</span>`;
    return `
      <tr>
        <td><strong>${escapeHtml(c.agency_th)}</strong><div class="citation-line">${escapeHtml(c.role_th)}</div></td>
        <td>${dialBtn}${c.url ? `<div class="citation-line"><a href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(c.url)}</a></div>` : ''}</td>
      </tr>
    `;
  }).join('');

  const pctDone = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  panelEl.innerHTML = `
    <div class="gov-section" style="border-left:4px solid ${escalation.levelMeta.color};">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
        <h3 style="margin:0;">1. Checklist สั่งการ ICS 6 บทบาท (${escapeHtml(escalation.levelMeta.label_th)})</h3>
        <button id="btn-ics-clear-checks" class="preset-btn focus-water-btn" type="button">ล้างติ๊กเหตุการณ์นี้</button>
      </div>
      <div class="citation-line">${escapeHtml(activeLevelObj.ics_posture)} | <strong>ปภ.:</strong> ${escapeHtml(activeLevelObj.ddpm_statutory_level)}</div>
      <div class="ics-progress-wrap">
        <div class="ics-progress-bar"><div class="ics-progress-fill" style="width:${pctDone}%;background:${escalation.levelMeta.color};"></div></div>
        <span style="font-size:0.72rem;font-weight:700;">เสร็จแล้ว ${doneTasks} / ${totalTasks} ข้อ (${pctDone}%)</span>
      </div>
      <div>${rolesHtml}</div>
    </div>

    <div class="gov-section">
      <h3>2. SOP 5 จุดเสี่ยง &amp; สถานะเปิด/ปิดถนน (localStorage)</h3>
      <div class="village-list">${sopCardsHtml}</div>
    </div>

    <div class="gov-section">
      <h3>3. ตัวจัดการทรัพยากร (สูบน้ำ–กระสอบทราย) &amp; ศูนย์พักพิง</h3>
      <div class="citation-line" style="margin-bottom:6px;color:#92400e;"><strong>หมายเหตุความโปร่งใส:</strong> ค่าเริ่มต้นเป็นพารามิเตอร์แบบจำลอง (Demo Placeholder) กรุณากรอกยอดครุภัณฑ์และผลการตรวจรับรองหน้างานจริงในพื้นที่ ต.ตาสิทธิ์ | ห้ามใช้จุดลุ่มต่ำ ม.1 (64 ม.) / ม.4 (71 ม.) เป็นศูนย์พักพิง</div>
      <table class="gantt-table" style="margin-bottom:8px;">
        <thead><tr><th>โซน / หมู่บ้าน</th><th>เครื่องสูบน้ำ &amp; สถานะ</th><th>กระสอบ / เรือ / รถ</th></tr></thead>
        <tbody>${resourceRowsHtml}</tbody>
      </table>
      <div class="village-list">${sheltersHtml}</div>
      <div class="ics-add-shelter-box">
        <div style="font-size:0.74rem;font-weight:700;margin-bottom:4px;">+ เพิ่มจุดพักพิงสำรองหน้างาน</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          <input id="ics-new-shelter-name" type="text" placeholder="ชื่ออาคาร/วัด/โรงเรียน" style="flex:1;min-width:120px;padding:3px 6px;font-size:0.74rem;" />
          <input id="ics-new-shelter-moo" type="number" min="1" max="4" value="2" style="width:46px;padding:3px;font-size:0.74rem;" title="หมู่ที่" />
          <input id="ics-new-shelter-cap" type="number" min="0" value="100" style="width:60px;padding:3px;font-size:0.74rem;" title="ความจุ (คน)" />
          <button id="btn-ics-add-shelter" class="preset-btn" type="button">+ เพิ่ม</button>
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
        <button id="btn-ics-export-json" class="preset-btn" type="button">⬇ Export JSON Snapshot</button>
        <label class="preset-btn" style="cursor:pointer;">⬆ Import JSON <input id="input-ics-import-json" type="file" accept=".json,application/json" style="display:none;" /></label>
        <button id="btn-ics-reset-all" class="preset-btn" type="button" style="background:#fee2e2;color:#991b1b;border-color:#fca5a5;">↺ รีเซ็ตค่าโรงงาน</button>
      </div>
    </div>

    <div class="gov-section">
      <h3>4. ศูนย์สร้างรายงาน &amp; แจ้งเตือนอัตโนมัติ (SitRep / CBS 1784 / ประชาชน)</h3>
      <div class="preset-row" style="margin-bottom:6px;">
        <button type="button" class="preset-btn ${activeReportType === 'sitrep' ? 'active-preset' : ''}" data-ics-report-tab="sitrep">SitRep (อำเภอ/จังหวัด)</button>
        <button type="button" class="preset-btn ${activeReportType === 'cbs' ? 'active-preset' : ''}" data-ics-report-tab="cbs">คำขอ CBS (1784)</button>
        <button type="button" class="preset-btn ${activeReportType === 'citizen' ? 'active-preset' : ''}" data-ics-report-tab="citizen">ประกาศประชาชน ม.1–ม.4</button>
      </div>
      <div style="margin-bottom:6px;">
        <label style="font-size:0.72rem;font-weight:700;">ข้อเสนอ/การขอกำลังสนับสนุนเพิ่มเติม (ใส่ใน SitRep):</label>
        <input id="ics-support-request-input" type="text" value="${escapeHtml(opsState.support_request || '')}" style="width:100%;padding:4px 6px;font-size:0.74rem;border:1px solid #cbd5e1;border-radius:6px;margin-top:2px;" />
      </div>
      <textarea id="ics-report-preview" rows="8" readonly class="ics-report-textarea">${escapeHtml(generatedReportText)}</textarea>
      <div style="display:flex;gap:6px;margin-top:6px;">
        <button id="btn-ics-copy-report" class="preset-btn" type="button">📋 คัดลอกข้อความ</button>
        <button id="btn-ics-download-report" class="preset-btn" type="button">⬇ ดาวน์โหลด (${reportFileName})</button>
      </div>
    </div>

    <div class="gov-section">
      <h3>5. ทำเนียบสายด่วนประสานงานข้ามหน่วยงาน (${(matrixData.interagency_contacts || []).length} หน่วยงานจริง)</h3>
      <table class="gantt-table">
        <thead><tr><th>หน่วยงาน / บทบาท</th><th>เบอร์โทร / ช่องทาง</th></tr></thead>
        <tbody>${contactsRowsHtml}</tbody>
      </table>
    </div>
  `;

  // Event bindings
  panelEl.querySelectorAll('[data-ics-task]').forEach((cb) => {
    cb.addEventListener('change', (e) => {
      const k = e.target.getAttribute('data-ics-task');
      const nowStr = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      const next = {
        ...opsState,
        checked_ics_tasks: {
          ...(opsState.checked_ics_tasks || {}),
          [k]: { checked: e.target.checked, checked_at: e.target.checked ? nowStr : '' }
        }
      };
      onOpsStateChange(next);
    });
  });

  panelEl.querySelector('#btn-ics-clear-checks')?.addEventListener('click', () => {
    onOpsStateChange({ ...opsState, checked_ics_tasks: {} });
  });

  panelEl.querySelectorAll('[data-road-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rid = btn.getAttribute('data-road-id');
      const st = btn.getAttribute('data-road-status');
      onOpsStateChange({
        ...opsState,
        road_statuses: { ...(opsState.road_statuses || {}), [rid]: st }
      });
    });
  });

  panelEl.querySelectorAll('[data-ics-zoom-lat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lat = Number(btn.getAttribute('data-ics-zoom-lat'));
      const lon = Number(btn.getAttribute('data-ics-zoom-lon'));
      const lbl = btn.getAttribute('data-ics-zoom-label');
      onFocusLocation(lat, lon, 15, lbl);
    });
  });

  panelEl.querySelectorAll('[data-res-zone]').forEach((el) => {
    el.addEventListener('change', () => {
      const zoneId = el.getAttribute('data-res-zone');
      const field = el.getAttribute('data-res-field');
      const val = el.tagName === 'SELECT' ? el.value : Math.max(0, Number(el.value) || 0);
      const prevZone = opsState.resources_by_zone?.[zoneId] || {};
      onOpsStateChange({
        ...opsState,
        resources_by_zone: {
          ...(opsState.resources_by_zone || {}),
          [zoneId]: { ...prevZone, [field]: val, is_user_verified_inventory: true }
        }
      });
    });
  });

  panelEl.querySelectorAll('[data-shelter-check-id]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const shId = cb.getAttribute('data-shelter-check-id');
      const idx = Number(cb.getAttribute('data-shelter-check-idx'));
      const prev = opsState.shelters?.[shId] || { verified_by_sao: false, checklist_5: [false, false, false, false, false] };
      const list = [...(prev.checklist_5 || [false, false, false, false, false])];
      list[idx] = cb.checked;
      onOpsStateChange({
        ...opsState,
        shelters: {
          ...(opsState.shelters || {}),
          [shId]: { ...prev, checklist_5: list }
        }
      });
    });
  });

  panelEl.querySelectorAll('[data-shelter-verify]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const shId = cb.getAttribute('data-shelter-verify');
      const isCustom = cb.getAttribute('data-is-custom') === '1';
      if (isCustom) {
        const nextCustom = (opsState.custom_shelters || []).map((s) =>
          s.id === shId ? { ...s, verified_by_sao: cb.checked } : s
        );
        onOpsStateChange({ ...opsState, custom_shelters: nextCustom });
      } else {
        const prev = opsState.shelters?.[shId] || {};
        onOpsStateChange({
          ...opsState,
          shelters: { ...(opsState.shelters || {}), [shId]: { ...prev, verified_by_sao: cb.checked } }
        });
      }
    });
  });

  panelEl.querySelectorAll('[data-shelter-field]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const shId = inp.getAttribute('data-shelter-id');
      const field = inp.getAttribute('data-shelter-field');
      const isCustom = inp.getAttribute('data-is-custom') === '1';
      const val = Math.max(0, Math.round(Number(inp.value) || 0));
      if (isCustom) {
        const nextCustom = (opsState.custom_shelters || []).map((s) =>
          s.id === shId ? { ...s, [field]: val } : s
        );
        onOpsStateChange({ ...opsState, custom_shelters: nextCustom });
      } else {
        const prev = opsState.shelters?.[shId] || {};
        onOpsStateChange({
          ...opsState,
          shelters: { ...(opsState.shelters || {}), [shId]: { ...prev, [field]: val } }
        });
      }
    });
  });

  panelEl.querySelector('#btn-ics-add-shelter')?.addEventListener('click', () => {
    const name = panelEl.querySelector('#ics-new-shelter-name')?.value?.trim();
    if (!name) return;
    const moo = Math.min(4, Math.max(1, Number(panelEl.querySelector('#ics-new-shelter-moo')?.value) || 2));
    const cap = Math.max(0, Number(panelEl.querySelector('#ics-new-shelter-cap')?.value) || 100);
    const newSh = {
      id: `custom_shelter_${Date.now()}`,
      name_th: name,
      moo,
      lat: null,
      lon: null,
      dem_elevation_m_msl: moo === 2 ? 85 : null,
      verified_by_sao: true,
      capacity_people: cap,
      current_evacuees: 0
    };
    onOpsStateChange({
      ...opsState,
      custom_shelters: [...(opsState.custom_shelters || []), newSh]
    });
  });

  panelEl.querySelector('#btn-ics-export-json')?.addEventListener('click', () => {
    downloadTextFile(`tasit_ics_snapshot_${Date.now()}.json`, JSON.stringify(opsState, null, 2), 'application/json;charset=utf-8');
  });

  panelEl.querySelector('#input-ics-import-json')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result));
        if (imported && typeof imported === 'object') onOpsStateChange(imported);
      } catch {
        // Ignore invalid JSON file silently
      }
    };
    reader.readAsText(file);
  });

  panelEl.querySelector('#btn-ics-reset-all')?.addEventListener('click', () => {
    if (typeof onResetOpsState === 'function') onResetOpsState();
  });

  panelEl.querySelectorAll('[data-ics-report-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (typeof onSwitchReportType === 'function') onSwitchReportType(btn.getAttribute('data-ics-report-tab'));
    });
  });

  panelEl.querySelector('#ics-support-request-input')?.addEventListener('change', (e) => {
    onOpsStateChange({ ...opsState, support_request: e.target.value });
  });

  panelEl.querySelector('#btn-ics-copy-report')?.addEventListener('click', (e) => {
    const txt = panelEl.querySelector('#ics-report-preview')?.value || '';
    copyTextWithFeedback(e.target, txt);
  });

  panelEl.querySelector('#btn-ics-download-report')?.addEventListener('click', () => {
    const txt = panelEl.querySelector('#ics-report-preview')?.value || '';
    downloadTextFile(reportFileName, txt);
  });

  panelEl.querySelectorAll('[data-copy-text]').forEach((btn) => {
    btn.addEventListener('click', () => {
      copyTextWithFeedback(btn, btn.getAttribute('data-copy-text'));
    });
  });
}
