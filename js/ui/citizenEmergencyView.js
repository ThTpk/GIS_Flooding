/**
 * citizenEmergencyView.js
 * หน้าจอโหมดประชาชน (body.citizen-mode) ภาษาเข้าใจง่าย 4 การ์ดคำถามหลัก:
 * 1) บ้าน/หมู่บ้านปลอดภัยหรือไม่ (ม.1–ม.4)
 * 2) ถนนเส้นไหนน้ำท่วม/ควรเลี่ยง
 * 3) ต้องอพยพไปที่ไหน (แสดงเฉพาะศูนย์ที่ กอปภ. ตรวจรับรองแล้ว หรือแจ้งเตือนรอประกาศทางการ)
 * 4) ติดต่อขอความช่วยเหลือใคร (ปุ่มโทรออกขนาดใหญ่ 1784, 1669, 1586, 1129, 038-010-812)
 */

import { ROAD_STATUS_META } from '../models/icsEscalation.js';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getVillageCitizenStatus(vSpec, simState, mslAssessment, escalation) {
  const vSummary = simState?.ahp?.villageSummaries?.find((v) => v.id === vSpec.id);
  const dynVillage = simState?.dynamicFloodSummary?.villages?.find((v) => v.id === vSpec.id);
  const dynMaxM = dynVillage?.maxDepthEstM ?? 0;
  const dynAreaKm2 = dynVillage?.area10cmKm2 ?? 0;
  const mslItem = mslAssessment?.verifiedAssessment?.find((a) => a.id === vSpec.id);
  const fsi = vSummary?.fsiScore ?? 2.5;
  const isMslFlooded = Boolean(mslItem?.isFlooded);

  if ((isMslFlooded && mslItem.depthM >= 1.0) || dynMaxM >= 0.60 || (escalation.finalLevel >= 3 && fsi >= 3.8)) {
    const depthHint = dynMaxM >= 0.60
      ? `แบบจำลอง ฝน×เวลา คาดการณ์น้ำท่วมลึกสูงสุด ~${(dynMaxM * 100).toFixed(0)} ซม. (พื้นที่ท่วม ≥10 ซม. ~${dynAreaKm2.toFixed(1)} ตร.กม.)`
      : (isMslFlooded
        ? `พื้นดินต่ำกว่า/ใกล้ระดับน้ำอ้างอิง (${vSpec.dem_ref_msl} ม.รทก.) คาดการณ์ท่วมลึก ~${mslItem.depthM.toFixed(1)} ม.`
        : 'คลองใกล้เคียงล้นตลิ่งวิกฤต เตรียมพร้อมอพยพตามประกาศแจ้งเตือนพื้นที่ ต.ตาสิทธิ์');
    return {
      label_th: 'อพยพด่วน / เตรียมย้ายขึ้นที่สูง',
      color: '#dc2626',
      bg: '#fee2e2',
      note_th: `${depthHint} โปรดย้ายสิ่งของและกลุ่มเปราะบางขึ้นที่สูงทันที`
    };
  }
  if (isMslFlooded || dynMaxM >= 0.30 || escalation.finalLevel >= 2 || fsi >= 3.3) {
    return {
      label_th: 'เตรียมยกของขึ้นที่สูง',
      color: '#ea580c',
      bg: '#ffedd5',
      note_th: dynMaxM >= 0.30
        ? `แบบจำลอง ฝน×เวลา คาดการณ์น้ำท่วมขัง ~${(dynMaxM * 100).toFixed(0)} ซม. ยกเครื่องใช้ไฟฟ้าขึ้นที่สูงและระวังถนน ${vSpec.main_roads.join(', ')}`
        : `ระดับน้ำ/ฝนอยู่ในเกณฑ์แจ้งเตือน ยกเครื่องใช้ไฟฟ้าและของมีค่าขึ้นที่สูง ระวังถนน ${vSpec.main_roads.join(', ')}`
    };
  }
  if (dynMaxM >= 0.10 || escalation.finalLevel === 1 || fsi >= 2.7) {
    return {
      label_th: 'เฝ้าระวังใกล้ชิด',
      color: '#ca8a04',
      bg: '#fef9c3',
      note_th: dynMaxM >= 0.10
        ? `อาจมีน้ำขังผิวดินบางจุด ~${(dynMaxM * 100).toFixed(0)} ซม. ติดตามข่าวสารจากหน่วยงานท้องถิ่น และเปิดทางระบายน้ำหน้าบ้าน`
        : 'ติดตามข่าวสารจากหน่วยงานท้องถิ่น และตรวจทางระบายน้ำหน้าบ้านให้เปิดโล่ง'
    };
  }
  return {
    label_th: 'ปลอดภัย (ปกติ)',
    color: '#16a34a',
    bg: '#dcfce7',
    note_th: `พื้นที่ ${vSpec.name_th} (ความสูง ~${vSpec.dem_ref_msl} ม.รทก.) ยังอยู่ในเกณฑ์ปกติ`
  };
}

export function renderCitizenEmergencyView(
  containerEl,
  { escalation, specData, opsState, simState, mslAssessment, selectedMoo = 1, onSelectMoo }
) {
  if (!containerEl || !specData?.citizen_view_spec || !escalation) return;

  const cSpec = specData.citizen_view_spec;
  const villages = cSpec.villages || [];
  const chosenVillage = villages.find((v) => v.moo === Number(selectedMoo)) || villages[0];
  const vStatus = getVillageCitizenStatus(chosenVillage, simState, mslAssessment, escalation);

  const villageTabs = villages.map((v) => {
    const st = getVillageCitizenStatus(v, simState, mslAssessment, escalation);
    const active = v.moo === chosenVillage.moo;
    return `
      <button type="button" class="citizen-moo-btn ${active ? 'active' : ''}" data-citizen-moo="${v.moo}" style="border-color:${st.color};">
        <span>ม.${v.moo} ${escapeHtml(v.name_th.split(' ')[1] || '')}</span>
        <span class="matrix-pill" style="background:${st.bg};color:${st.color};">${escapeHtml(st.label_th.split(' /')[0])}</span>
      </button>
    `;
  }).join('');

  // 2. ถนน 5 สาย
  const roadFeatures = specData.gis_operational_layers?.find((l) => l.layer_id === 'ics_road_crossings')?.features || [];
  const roadsHtml = roadFeatures.map((rd) => {
    const code = opsState?.road_statuses?.[rd.id] || rd.default_status || 'OPEN';
    const meta = ROAD_STATUS_META[code] || ROAD_STATUS_META.OPEN;
    return `
      <div class="citizen-road-row" style="border-left:4px solid ${meta.color};">
        <div>
          <strong>${escapeHtml(rd.name_th)}</strong>
          <div class="citation-line">${escapeHtml(rd.moo)}</div>
        </div>
        <span class="matrix-pill" style="background:${meta.badgeBg};color:${meta.badgeText};border:1px solid ${meta.color};">${escapeHtml(meta.label_th)}</span>
      </div>
    `;
  }).join('');

  // 3. ศูนย์พักพิง (แสดงเฉพาะจุดที่รับรองแล้ว หรือแจ้งเตือนรอประกาศทางการ)
  const shelterDef = specData.gis_operational_layers?.find((l) => l.layer_id === 'ics_shelter_candidates')?.features || [];
  const verifiedShelters = [
    ...shelterDef
      .filter((s) => opsState?.shelters?.[s.id]?.verified_by_sao)
      .map((s) => ({ ...s, ...opsState.shelters[s.id] })),
    ...(opsState?.custom_shelters || []).filter((s) => s.verified_by_sao)
  ];

  const shelterCardBody = verifiedShelters.length > 0
    ? verifiedShelters.map((sh) => {
        const remain = Math.max(0, (Number(sh.capacity_people) || 0) - (Number(sh.current_evacuees) || 0));
        const mapsUrl = sh.lat && sh.lon ? `https://maps.google.com/?q=${sh.lat},${sh.lon}` : null;
        return `
          <div class="citizen-shelter-item">
            <div><strong>✔ ${escapeHtml(sh.name_th)}</strong> (ม.${sh.moo}${sh.dem_elevation_m_msl ? `, สูง ${sh.dem_elevation_m_msl} ม.รทก.` : ''})</div>
            <div>ความจุคงเหลือประมาณ <strong>${remain}</strong> / ${sh.capacity_people || 0} ที่นั่ง</div>
            ${mapsUrl ? `<a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="preset-btn" style="display:inline-block;margin-top:4px;text-decoration:none;">📍 เปิดนำทาง Google Maps</a>` : ''}
          </div>
        `;
      }).join('')
    : `<div class="citizen-shelter-warn">${escapeHtml(cSpec.unverified_shelter_fallback_message_th)}</div>`;

  // 4. ปุ่มสายด่วน
  const dialBtnsHtml = (cSpec.emergency_quick_dials || []).map((d) => `
    <a class="citizen-dial-card" href="tel:${escapeHtml(d.tel)}">
      <div class="citizen-dial-num">📞 ${escapeHtml(d.display)}</div>
      <div class="citizen-dial-lbl">${escapeHtml(d.label_th)}</div>
    </a>
  `).join('');

  containerEl.innerHTML = `
    <div class="citizen-banner" style="background:${escalation.levelMeta.color};">
      <div><strong>สถานะน้ำท่วม ต.ตาสิทธิ์:</strong> ${escapeHtml(escalation.levelMeta.label_th)}</div>
      <div style="font-size:0.8rem;opacity:0.95;">ฝนจำลอง ${Number(simState?.rainfall?.rain24hMm || 0).toFixed(0)} มม./24 ชม. | โปรดติดตามประกาศจริงจากหน่วยงานท้องถิ่น (038-010-812) และ ศภช./ปภ.</div>
    </div>

    <div class="citizen-grid">
      <section class="citizen-card">
        <h3>1. บ้าน / หมู่บ้านของฉันปลอดภัยหรือไม่?</h3>
        <div class="citizen-moo-tabs">${villageTabs}</div>
        <div class="citizen-status-box" style="background:${vStatus.bg};border-left:5px solid ${vStatus.color};">
          <div style="font-weight:700;color:${vStatus.color};font-size:0.95rem;">${escapeHtml(chosenVillage.name_th)}: ${escapeHtml(vStatus.label_th)}</div>
          <div style="font-size:0.82rem;margin-top:4px;">${escapeHtml(vStatus.note_th)}</div>
        </div>
      </section>

      <section class="citizen-card">
        <h3>2. ถนนเส้นไหนน้ำท่วมหรือควรเลี่ยง?</h3>
        <div class="citizen-roads-list">${roadsHtml}</div>
      </section>

      <section class="citizen-card">
        <h3>3. ต้องอพยพไปที่ไหน?</h3>
        ${shelterCardBody}
        <div class="citation-line" style="margin-top:6px;color:#991b1b;">⚠️ <strong>ห้ามอพยพไปพักพิงในจุดลุ่มต่ำ:</strong> ม.1 บ้านคลองกรำ (64 ม.รทก.) และ ม.4 บ้านเนินสำราญ (71 ม.รทก.)</div>
      </section>

      <section class="citizen-card">
        <h3>4. ติดต่อขอความช่วยเหลือใคร? (กดโทรออกได้ทันที)</h3>
        <div class="citizen-dials-grid">${dialBtnsHtml}</div>
      </section>
    </div>
  `;

  containerEl.querySelectorAll('[data-citizen-moo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (typeof onSelectMoo === 'function') onSelectMoo(Number(btn.getAttribute('data-citizen-moo')));
    });
  });
}
