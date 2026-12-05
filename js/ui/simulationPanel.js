/**
 * simulationPanel.js
 * แสดงผล KPI, ช่วงความไม่แน่นอน, เทียบ Baseline, เกณฑ์ ศภช., Calibration Metrics, ผลผลิต 6 รายการ, แผน 6 เดือน, ข้อจำกัด 4 ด้าน และอ้างอิง 12 รายการ
 */

export function renderHydrographSvg(svgEl, hydrograph, capacityM3s) {
  if (!svgEl || !hydrograph || hydrograph.length === 0) return;

  const w = 340;
  const h = 136;
  const padL = 38;
  const padR = 12;
  const padT = 14;
  const padB = 24;

  const maxT = hydrograph[hydrograph.length - 1].timeHr || 1;
  const maxQ = Math.max(capacityM3s * 1.15, ...hydrograph.map((p) => p.dischargeM3s), 1);

  const toX = (t) => padL + (t / maxT) * (w - padL - padR);
  const toY = (q) => h - padB - (q / maxQ) * (h - padT - padB);

  const points = hydrograph.map((p) => `${toX(p.timeHr).toFixed(1)},${toY(p.dischargeM3s).toFixed(1)}`).join(' ');
  const areaPoints = `${toX(0).toFixed(1)},${toY(0).toFixed(1)} ${points} ${toX(maxT).toFixed(1)},${toY(0).toFixed(1)}`;
  const capY = toY(capacityM3s).toFixed(1);

  svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svgEl.innerHTML = `
    <rect x="0" y="0" width="${w}" height="${h}" fill="#f8fafc" rx="6" />
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${h - padB}" stroke="#cbd5e1" stroke-width="1" />
    <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="#cbd5e1" stroke-width="1" />
    <polygon points="${areaPoints}" fill="rgba(2, 132, 199, 0.18)" />
    <polyline points="${points}" fill="none" stroke="#0284c7" stroke-width="2.2" />
    <line x1="${padL}" y1="${capY}" x2="${w - padR}" y2="${capY}" stroke="#dc2626" stroke-width="1.4" stroke-dasharray="4,3" />
    <text x="${w - padR - 2}" y="${Math.max(padT + 9, Number(capY) - 4)}" text-anchor="end" font-size="9.5" fill="#dc2626">ความจุระบายรวม (${capacityM3s.toFixed(1)} m³/s)</text>
    <text x="${padL - 4}" y="${padT + 8}" text-anchor="end" font-size="9" fill="#64748b">${maxQ.toFixed(0)}</text>
    <text x="${padL - 4}" y="${h - padB}" text-anchor="end" font-size="9" fill="#64748b">0</text>
    <text x="${(padL + w - padR) / 2}" y="${h - 6}" text-anchor="middle" font-size="9.5" fill="#475569">เวลาจำลอง (0 – ${maxT.toFixed(1)} ชม.)</text>
  `;
}

export function renderSimulationOutputs(elements, simState, baselineState, tasitParams) {
  const { rainfall, basin, ahp } = simState;
  const unc = basin.uncertainty;

  elements.kpiPeakQ.textContent = `${basin.totalPeakQ.toFixed(1)} m³/s`;
  elements.kpiCapacityQ.textContent = `ความจุ ${basin.totalCapQ.toFixed(1)} [${unc.capacityBandCms[0].toFixed(1)}–${unc.capacityBandCms[1].toFixed(1)}] m³/s`;

  elements.kpiRunoff.textContent = `${basin.avgRunoffMm.toFixed(1)} มม.`;
  elements.kpiRainfallTotal.textContent = `ช่วง CN±5: [${unc.runoffBandMm[0].toFixed(1)}–${unc.runoffBandMm[1].toFixed(1)}] | 24ชม. ${rainfall.rain24hMm.toFixed(0)} มม.`;

  elements.kpiVelocity.textContent = `${basin.avgVelocityMs.toFixed(2)} ม./วินาที`;
  elements.kpiManningN.textContent = `น้ำล้นสุทธิ ${(basin.totalOverflowM3 / 1000).toFixed(1)} พัน ลบ.ม.`;

  elements.kpiTc.textContent = `${basin.maxTcMin.toFixed(0)} นาที`;
  elements.kpiTcHours.textContent = `(${(basin.maxTcMin / 60).toFixed(2)} ชม. | ศภช. ${rainfall.ews.name_th})`;

  // แถบแจ้งเตือนเกณฑ์ ศภช. และเทียบ Baseline
  if (elements.ewsPill) {
    elements.ewsPill.textContent = `ศภช. (${rainfall.rain24hMm.toFixed(0)} มม./24ชม.): ${rainfall.ews.name_th}`;
    elements.ewsPill.style.backgroundColor = rainfall.ews.color;
  }

  if (elements.baselineDeltaEl && baselineState) {
    const b = baselineState.basin;
    const bFsi = baselineState.ahp.overallFsi;
    const qPct = ((basin.totalPeakQ - b.totalPeakQ) / Math.max(0.1, b.totalPeakQ)) * 100;
    const ovPct = b.totalOverflowM3 > 0
      ? ((basin.totalOverflowM3 - b.totalOverflowM3) / b.totalOverflowM3) * 100
      : (basin.totalOverflowM3 > 0 ? 100 : 0);
    const fsiDiff = ahp.overallFsi - bFsi;
    const fmtPct = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(0)}%`;
    elements.baselineDeltaEl.innerHTML = `
      เทียบฐาน S1: <strong>Peak Q ${fmtPct(qPct)}</strong> | <strong>น้ำล้น ${fmtPct(ovPct)}</strong> | <strong>FSI ${fsiDiff >= 0 ? '+' : ''}${fsiDiff.toFixed(2)}</strong>
    `;
  }

  elements.overallBadge.textContent = `FSI ${ahp.overallFsi.toFixed(2)} — ${ahp.overallClass.label_th}`;
  elements.overallBadge.style.backgroundColor = ahp.overallClass.color;

  // การ์ด 4 หมู่บ้าน
  elements.villageList.innerHTML = ahp.villageSummaries.map((v) => `
    <div class="village-card" style="border-left: 4px solid ${v.fsiClass.color}">
      <div class="village-card-top">
        <span class="village-name">${v.name}</span>
        <span class="risk-pill" style="background:${v.fsiClass.color}">${v.fsiClass.label_th} (${v.fsiScore.toFixed(2)})</span>
      </div>
      <div class="village-metrics">
        <span>Qp: <strong>${v.zoneHydro.peakQpCms.toFixed(1)}</strong> / Cap: <strong>${v.zoneHydro.channel.totalCapCms.toFixed(1)}</strong> m³/s</span>
        <span>น้ำท่า: <strong>${v.zoneHydro.scs.runoffMm.toFixed(1)} มม.</strong></span>
        <span>ลึกจำลอง: <strong>${(v.maxDepthEstM * 100).toFixed(0)} ซม.</strong></span>
      </div>
    </div>
  `).join('');

  renderHydrographSvg(elements.hydrographSvg, basin.hydrograph, basin.totalCapQ);

  // แสดงข้อมูล WMO ระยอง
  if (elements.wmoNoteEl && tasitParams) {
    const wmo = tasitParams.rainfall_and_idf_rayong.wmo_climate_normals_1991_2020;
    elements.wmoNoteEl.textContent = `ข้อมูลจริง WMO ระยอง (1991–2020): ฝนเฉลี่ย ${wmo.annual_total_mm} มม./ปี (ชุกสุด ก.ย. ${wmo.wettest_month.mm} มม., แล้งสุด ธ.ค. ${wmo.driest_month.mm} มม.)`;
  }
}

export function renderGovernancePanel(containerEl, tasitParams) {
  if (!containerEl || !tasitParams) return;

  const ahp = tasitParams.ahp_model;
  const ahpRows = ahp.factors.map((f) => `
    <tr><td>${f.name_th}</td><td style="text-align:right;"><strong>${(f.weight * 100).toFixed(2)}%</strong></td></tr>
  `).join('');

  const calRows = tasitParams.model_chain_config.calibration_validation_metrics.map((m) => `
    <tr><td><strong>${m.metric}</strong> (${m.full_name})</td><td>${m.acceptable_threshold}</td></tr>
  `).join('');

  const horizonHtml = tasitParams.management_measures.by_horizon.map((h) => `
    <div class="horizon-item"><strong>${h.horizon}:</strong> ${h.items.join(' • ')}</div>
  `).join('');

  const delivHtml = tasitParams.deliverables_6.map((d) => `
    <li><strong>${d.id}. ${d.title_th}</strong> — <span class="muted">${d.format}</span></li>
  `).join('');

  const workplanRows = tasitParams.workplan_6_months.map((row) => {
    const cells = [1, 2, 3, 4, 5, 6].map((m) =>
      `<td class="gantt-cell">${row.months.includes(m) ? '<span class="gantt-dot">●</span>' : ''}</td>`
    ).join('');
    return `<tr><td>${row.id}. ${row.activity_th}</td>${cells}</tr>`;
  }).join('');

  const riskHtml = tasitParams.risks_and_limitations_4.map((r) => `
    <li><strong>${r.risk_th}:</strong> ${r.mitigation_th}</li>
  `).join('');

  const refHtml = tasitParams.references.map((ref) => `<li>${ref.citation}</li>`).join('');

  containerEl.innerHTML = `
    <div class="gov-section">
      <h3>กรอบเชื่อมโยง 5 ขั้น & เกณฑ์ Calibration/Validation</h3>
      <div class="muted" style="font-size:0.74rem;margin-bottom:6px;">${tasitParams.model_chain_config.pipeline_steps.join(' → ')}</div>
      <table class="gantt-table" style="margin-bottom:6px;">
        <thead><tr><th>ตัวชี้วัด</th><th>เกณฑ์มาตรฐาน (Moriasi et al., 2007)</th></tr></thead>
        <tbody>${calRows}</tbody>
      </table>
      <div class="muted" style="font-size:0.72rem;">สถานะ: รอข้อมูลระดับน้ำ/รอยคราบน้ำจริงจากพื้นที่ ม.1–ม.4 เพื่อสอบเทียบ | ความไม่แน่นอน: CN ${tasitParams.model_chain_config.uncertainty_sensitivity_bands.cn_variation}, Manning's n ${tasitParams.model_chain_config.uncertainty_sensitivity_bands.mannings_n_variation_pct}</div>
    </div>

    <div class="gov-section">
      <h3>น้ำหนัก AHP 7 ปัจจัย (CR = ${ahp.consistency.cr} &lt; 0.10) <span class="badge-demo">Baseline วรรณกรรม</span></h3>
      <table class="gantt-table">
        <thead><tr><th>ปัจจัย</th><th>น้ำหนัก</th></tr></thead>
        <tbody>${ahpRows}</tbody>
      </table>
    </div>

    <div class="gov-section">
      <h3>กรอบแผนปฏิบัติการ 3 ระยะ (เร่งด่วน / กลาง / ยาว)</h3>
      ${horizonHtml}
    </div>

    <div class="gov-section">
      <h3>ผลผลิตหลัก 6 รายการ (Deliverables)</h3>
      <ul class="gov-list">${delivHtml}</ul>
    </div>

    <div class="gov-section">
      <h3>แผนดำเนินงาน 6 เดือน (ด.1–ด.6)</h3>
      <table class="gantt-table">
        <thead><tr><th>กิจกรรม</th><th>ด.1</th><th>ด.2</th><th>ด.3</th><th>ด.4</th><th>ด.5</th><th>ด.6</th></tr></thead>
        <tbody>${workplanRows}</tbody>
      </table>
    </div>

    <div class="gov-section gov-warning">
      <h3>ความเสี่ยงและข้อจำกัด 4 ด้าน (ข้อ 11)</h3>
      <ul class="gov-list">${riskHtml}</ul>
    </div>

    <div class="gov-section">
      <h3>รายการอ้างอิงวิชาการและหน่วยงาน (${tasitParams.references.length} รายการ)</h3>
      <ol class="gov-list">${refHtml}</ol>
    </div>
  `;
}
