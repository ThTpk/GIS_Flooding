/**
 * simulationPanel.js
 * แสดงผล KPI พร้อมแหล่งอ้างอิงกำกับทุกการ์ด, หมู่บ้าน, เกณฑ์ ศภช., Calibration, ผลผลิต 6 รายการ, แผน 6 เดือน, ข้อจำกัด 4 ด้าน และอ้างอิงครบถ้วน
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

export function renderVillageRiskCards(villageListEl, ahp, tasitParams) {
  if (!villageListEl || !ahp?.villageSummaries) return;
  const ptById = Object.fromEntries(tasitParams.spatial_reference.verified_points.map((p) => [p.id, p]));
  villageListEl.innerHTML = ahp.villageSummaries.map((v) => {
    const src = ptById[v.id]?.source || '-';
    return `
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
        <div class="citation-line">พิกัดอ้างอิง: ${src} | โซนพื้นที่/หน้าตัดคลอง: สาธิต (Demo Sub-catchment)</div>
      </div>
    `;
  }).join('');
}

export function renderSimulationOutputs(elements, simState, baselineState, tasitParams) {
  const { rainfall, basin, ahp } = simState;
  const unc = basin.uncertainty;

  if (elements.kpiPeakQ) {
    elements.kpiPeakQ.textContent = `${basin.totalPeakQ.toFixed(1)} m³/s`;
    elements.kpiCapacityQ.textContent = `ความจุ ${basin.totalCapQ.toFixed(1)} [${unc.capacityBandCms[0].toFixed(1)}–${unc.capacityBandCms[1].toFixed(1)}] m³/s`;
  }

  if (elements.kpiRunoff) {
    elements.kpiRunoff.textContent = `${basin.avgRunoffMm.toFixed(1)} มม.`;
    elements.kpiRainfallTotal.textContent = `CN±5: [${unc.runoffBandMm[0].toFixed(1)}–${unc.runoffBandMm[1].toFixed(1)}] | 24ชม. ${rainfall.rain24hMm.toFixed(0)} มม.`;
  }

  if (elements.kpiVelocity) {
    elements.kpiVelocity.textContent = `${basin.avgVelocityMs.toFixed(2)} ม./วินาที`;
    elements.kpiManningN.textContent = `น้ำล้นสุทธิ ${(basin.totalOverflowM3 / 1000).toFixed(1)} พัน ลบ.ม.`;
  }

  if (elements.kpiTc) {
    elements.kpiTc.textContent = `${basin.maxTcMin.toFixed(0)} นาที`;
    elements.kpiTcHours.textContent = `(${(basin.maxTcMin / 60).toFixed(2)} ชม. | ศภช. ${rainfall.ews.name_th})`;
  }

  if (elements.ewsPill) {
    elements.ewsPill.innerHTML = `ศภช. (${rainfall.rain24hMm.toFixed(0)} มม./24ชม.): ${rainfall.ews.name_th} — อ้างอิง thaiwater.net`;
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

  if (elements.drainageSummaryBar && simState.drainageBalance) {
    const db = simState.drainageBalance;
    elements.drainageSummaryBar.style.borderLeft = `4px solid ${db.overallStatus.color}`;
    elements.drainageSummaryBar.innerHTML = `
      <div><strong>สมดุลระบายน้ำ (L<sub>R</sub> = ${(db.overallLoadRatio * 100).toFixed(0)}%):</strong> ${db.overallStatus.label_th} | ระดับฝน ${db.activeTier.tier}: ${db.activeTier.name_th}</div>
      <div class="citation-line">Q<sub>in</sub> ${db.totalQIn.toFixed(1)} / Q<sub>cap,eff</sub> ${db.totalQCapEff.toFixed(1)} m³/s | น้ำล้น ${(db.totalOverflowM3 / 1000).toFixed(1)} พัน ลบ.ม. | ระบายแห้งสูงสุด ${db.maxDrainHr.toFixed(1)} ชม. (EPA SWMM / Chow 1988)</div>
    `;
  }

  renderVillageRiskCards(elements.villageList, ahp, tasitParams);

  renderHydrographSvg(elements.hydrographSvg, basin.hydrograph, basin.totalCapQ);

  if (elements.wmoNoteEl && tasitParams) {
    const wmo = tasitParams.rainfall_and_idf_rayong.wmo_climate_normals_1991_2020;
    const freq = tasitParams.rainfall_and_idf_rayong.frequency_distribution_research;
    elements.wmoNoteEl.innerHTML = `
      <strong>อ้างอิงฝนระยอง:</strong> ${wmo.source} — เฉลี่ย ${wmo.annual_total_mm} มม./ปี (ก.ย. ${wmo.wettest_month.mm} มม., ธ.ค. ${wmo.driest_month.mm} มม.) | การแจกแจง Gumbel: ${freq.source}
    `;
  }
}

export function renderVerifiedPointsSources(containerEl, tasitParams) {
  if (!containerEl || !tasitParams) return;
  const rows = tasitParams.spatial_reference.verified_points.map((pt) => `
    <li>
      <strong>${pt.name_th}</strong> (${pt.lat.toFixed(5)}°N, ${pt.lon.toFixed(5)}°E) —
      <span class="muted">แหล่งที่มา: ${pt.source}</span>
    </li>
  `).join('');

  containerEl.innerHTML = `
    <summary>แหล่งอ้างอิงพิกัดจริง 9 จุด และเส้นสังเขปสาธิต (คลิกเพื่อดูรายละเอียด)</summary>
    <ul class="gov-list" style="margin-top:6px;">${rows}</ul>
    <div class="citation-line" style="margin-top:4px;"><strong>แนวคลองปลวกแดง–คลองกรำ และ ทล.3138:</strong> Demo / Schematic Geometry (${tasitParams.spatial_reference.demo_schematic_polylines.warning_th})</div>
  `;
}

export function renderMslAssessmentPanel(containerEl, mslAssessment, demData) {
  if (!containerEl || !mslAssessment) return;
  const H = mslAssessment.floodLevelMsl;

  const pointsRows = mslAssessment.verifiedAssessment.map((pt) => {
    const statusBadge = pt.isFlooded
      ? `<span class="risk-pill" style="background:#dc2626">ท่วมลึก ${pt.depthM.toFixed(1)} ม.</span>`
      : `<span class="risk-pill" style="background:#16a34a">พ้นน้ำ +${pt.clearanceM.toFixed(1)} ม.</span>`;
    return `
      <tr>
        <td>${pt.name_th.split(' (')[0]}</td>
        <td style="text-align:right;"><strong>${pt.groundMsl.toFixed(0)} ม.</strong></td>
        <td style="text-align:center;">${statusBadge}</td>
      </tr>
    `;
  }).join('');

  const villageRows = mslAssessment.villageInundation.map((v) => `
    <div class="village-card" style="border-left: 4px solid ${v.floodedPct > 50 ? '#dc2626' : (v.floodedPct > 0 ? '#f97316' : '#16a34a')}">
      <div class="village-card-top">
        <span class="village-name">${v.name_th.split(' (')[0]}</span>
        <span class="risk-pill" style="background:${v.floodedPct > 50 ? '#dc2626' : (v.floodedPct > 0 ? '#f97316' : '#16a34a')}">ท่วม ${v.floodedPct.toFixed(0)}% ของพื้นที่</span>
      </div>
      <div class="village-metrics">
        <span>ระดับพื้นดิน: <strong>${v.minGroundMsl.toFixed(0)}–${v.maxGroundMsl.toFixed(0)} ม.รทก.</strong></span>
        <span>จุดอ้างอิง: <strong>${v.refPointMsl.toFixed(0)} ม.รทก.</strong></span>
        <span>ลึกสุด: <strong>${v.maxDepthM.toFixed(1)} ม.</strong></span>
      </div>
    </div>
  `).join('');

  containerEl.innerHTML = `
    <div class="msl-summary-box">
      <div>ณ ระดับน้ำ <strong>${H.toFixed(1)} ม.รทก. (m MSL)</strong>: พื้นที่ภายในแนวเขต ต.ตาสิทธิ์ (รหัส DOPA 210602) ถูกน้ำท่วมประมาณ <strong>${mslAssessment.estimatedFloodedSqkm.toFixed(2)} / ${mslAssessment.refAreaSqkm.toFixed(2)} ตร.กม. (${mslAssessment.floodedPct.toFixed(1)}%)</strong> | ลึกเฉลี่ย <strong>${mslAssessment.avgDepthFloodedM.toFixed(1)} ม.</strong> (สูงสุด ${mslAssessment.maxDepthM.toFixed(1)} ม.)</div>
      <div class="citation-line">วิธีประเมิน: เปรียบเทียบ H_flood - Z_ground บนจุดภายในขอบเขตจริง (GeoThai/boundaries DOPA 210602 &amp; chingchai/OpenGISData-Thailand) ร่วมกับ ${demData?._meta?.source || 'Copernicus DEM GLO-90'}</div>
    </div>

    <div style="margin-top:8px;">
      <div class="kpi-label" style="font-weight:700;margin-bottom:4px;">สรุปพื้นที่ท่วมรายหมู่บ้าน (ม.1–ม.4)</div>
      <div class="village-list">${villageRows}</div>
    </div>

    <div style="margin-top:8px;">
      <div class="kpi-label" style="font-weight:700;margin-bottom:4px;">เกณฑ์ระดับน้ำเริ่มท่วมแต่ละจุดอ้างอิง (เรียงจากต่ำไปสูง)</div>
      <table class="gantt-table">
        <thead><tr><th>สถานที่ / จุดอ้างอิง</th><th>ความสูงพื้นดิน (ม.รทก.)</th><th>สถานะ ณ ${H.toFixed(1)} ม.</th></tr></thead>
        <tbody>${pointsRows}</tbody>
      </table>
    </div>
  `;
}

export function renderRiverAndDrainagePanel(
  containerEl,
  drainageData,
  drainageBalance,
  allFiveTiers,
  canalModelData = null,
  canalCapacities = null
) {
  if (!containerEl || !drainageData || !drainageBalance) return;
  const chain = drainageData.river_basin_chain;

  let canalCapacitySectionHtml = '';
  if (canalModelData && canalCapacities) {
    const pubRefsHtml = (canalModelData.published_discharge_references || []).map((ref) => {
      if (ref.station) {
        return `
          <div class="discharge-ref-card">
            <div><strong>${ref.station}</strong> <span class="badge-verified">ข้อมูลจริง</span></div>
            <div>เต็มตลิ่ง: <strong>${ref.bankfull_capacity_cms.toFixed(2)} ลบ.ม./วินาที</strong> (ที่ระดับตลิ่ง <strong>${ref.bank_level_m_msl.toFixed(2)} ม.รทก.</strong>)</div>
            <div class="citation-line">${ref.note} | แหล่งอ้างอิง: <a href="https://www.rid.go.th" target="_blank" rel="noopener noreferrer">rid.go.th</a>, <a href="https://www.hydro-8.com" target="_blank" rel="noopener noreferrer">hydro-8.com</a></div>
          </div>
        `;
      }
      const rateText = ref.actual_release_cms
        ? `ระบายจริงช่วงวิกฤต <strong>${ref.actual_release_cms.toFixed(2)} ลบ.ม./วิ</strong> (${ref.breakdown}) | Spillway ออกแบบ <strong>${ref.max_design_spillway_cms} ลบ.ม./วิ</strong>`
        : `สูบผันเชื่อมหนองปลาไหลสูงสุด <strong>${ref.diversion_pump_max_cms.toFixed(1)} ลบ.ม./วิ</strong> | Spillway ออกแบบ <strong>${ref.max_design_spillway_cms} ลบ.ม./วิ</strong>`;
      const srcLinks = (ref.sources || []).map((s) => `<a href="https://www.${s}" target="_blank" rel="noopener noreferrer">${s}</a>`).join(', ');
      return `
        <div class="discharge-ref-card">
          <div><strong>${ref.structure}</strong> <span class="badge-verified">ข้อมูลจริง</span></div>
          <div>${rateText}</div>
          <div class="citation-line">แหล่งอ้างอิง: ${srcLinks}</div>
        </div>
      `;
    }).join('');

    const isClean = canalCapacities.canalCondition === 'clean';
    const rainMm = canalCapacities.rain24hMm;
    const amcLabel = canalCapacities.amcMode.replace('_', ' ');

    const canalRowsHtml = canalCapacities.canals.map((c) => {
      const geomTag = c.is_demo_geometry
        ? '<span class="badge-demo">Demo Geom</span>'
        : '<span class="badge-verified">ข้อมูลจริง OSM+DEM</span>';
      const secTag = '<span class="badge-demo">Demo Cross-Section</span>';
      const z62Note = c.official_gauge_reference
        ? `<div class="citation-line" style="color:#0369a1;">เทียบ RID ${c.official_gauge_reference.station_id}: ${c.official_gauge_reference.official_bankfull_capacity_cms.toFixed(0)} m³/s</div>`
        : '';
      const overflowList = c.isOverflowing
        ? c.overflowAreas.map((a) => `<div style="margin-top:2px;">• <strong>${a.area_name_th}</strong> (${a.moo})</div>`).join('')
        : `<div class="muted" style="margin-top:2px;">ยังไม่ล้น (เริ่มล้น ≥${c.pCritActiveMm.toFixed(1)} มม.: ${c.overflowAreas[0]?.moo || '-'})</div>`;

      return `
        <tr>
          <td>
            <strong>${c.name_th}</strong>
            <div style="margin-top:2px;">${geomTag} ${secTag}</div>
            <div class="citation-line">L=${c.length_m.toLocaleString()} ม., S=${c.slope_s.toFixed(5)}</div>
            ${z62Note}
          </td>
          <td>
            <div>Q<sub>cap</sub>: <strong>${c.qBankfullCms.toFixed(1)}</strong></div>
            <div>P<sub>crit</sub>: <strong>${c.pCritActiveMm.toFixed(1)}</strong> มม.</div>
            <div>Q<sub>in</sub>: <strong>${c.qInCms.toFixed(1)}</strong> m³/s</div>
            <div class="citation-line">ล้น ${(c.overflowVolumeM3 / 1000).toFixed(0)}k m³</div>
          </td>
          <td style="font-size:0.68rem;">
            <div><span class="matrix-pill" style="background:${c.loadStatus.badgeBg};color:${c.loadStatus.badgeText};border:1px solid ${c.loadStatus.color};">${c.loadPct.toFixed(0)}% ${c.loadStatus.short_th}</span></div>
            ${overflowList}
            <div style="margin-top:4px;"><button class="preset-btn focus-canal-btn" data-focus-canal="${c.id}" type="button">🔍 ดูจุดล้น</button></div>
          </td>
        </tr>
      `;
    }).join('');

    const matrixHeaders = canalCapacities.matrixLevelsMm.map((mm) => {
      const isActiveCol = Math.abs(rainMm - mm) <= 15;
      return `<th class="${isActiveCol ? 'matrix-col-active' : ''}">${mm} มม.</th>`;
    }).join('');

    const matrixRowsHtml = canalCapacities.canals.map((c) => {
      const cells = c.matrixByRain.map((cell) => {
        const isActiveCol = Math.abs(rainMm - cell.rain24hMm) <= 15;
        const areaHint = c.overflowAreas.map((a) => a.area_name_th).join(' / ');
        const titleAttr = `${c.name_th} ที่ฝน ${cell.rain24hMm} มม.: Q_in ${cell.qInCms.toFixed(1)} / Q_cap ${c.qBankfullCms.toFixed(1)} m³/s (${cell.loadPct.toFixed(0)}%) — พื้นที่เสี่ยง: ${areaHint}`;
        return `
          <td class="${isActiveCol ? 'matrix-col-active' : ''}">
            <span class="matrix-pill" title="${titleAttr}" style="background:${cell.loadStatus.badgeBg};color:${cell.loadStatus.badgeText};border:1px solid ${cell.loadStatus.color};">${cell.loadPct.toFixed(0)}% ${cell.isOverflowing ? 'ล้น' : cell.loadStatus.short_th}</span>
          </td>
        `;
      }).join('');
      return `
        <tr>
          <td><strong>${c.name_th.split(' (')[0]}</strong><div class="citation-line">P<sub>crit</sub> ${c.pCritActiveMm.toFixed(1)} มม.</div></td>
          ${cells}
        </tr>
      `;
    }).join('');

    canalCapacitySectionHtml = `
      <div class="gov-section" id="canal-capacity-section">
        <h3>ความจุรายคลอง &amp; พื้นที่น้ำล้นตลิ่ง (${canalCapacities.canals.length} คลอง)</h3>
        <div class="citation-line" style="margin-bottom:6px;">
          <span class="badge-verified">ข้อมูลจริง</span> ความยาว L และความลาดชัน S จาก OSM + Copernicus DEM (6 คลอง) และอัตราการระบายจริงจากกรมชลประทาน (RID Z.62 / อ่างฯ ดอกกราย / อ่างฯ คลองใหญ่) |
          <span class="badge-demo">Demo Cross-Section</span> หน้าตัดสี่เหลี่ยมคางหมูและพารามิเตอร์อุทกวิทยาตามวรรณกรรม Chow (1959) / TR-55 (รอสำรวจจริง)
        </div>

        <div class="discharge-ref-grid">${pubRefsHtml}</div>

        <div class="canal-condition-bar">
          <span style="font-size:0.75rem;font-weight:700;color:#0c4a6e;">สภาพคลอง:</span>
          <button class="condition-btn ${isClean ? 'active' : ''}" data-canal-condition="clean" type="button">คลองสะอาด (ขุดลอก)</button>
          <button class="condition-btn ${!isClean ? 'active' : ''}" data-canal-condition="silted" type="button">คลองตื้นเขิน (สิ่งกีดขวาง)</button>
          <span class="canal-summary-pill">ฝน ${rainMm.toFixed(0)} มม. (${amcLabel}) | ล้น ${canalCapacities.overflowingCount}/${canalCapacities.canals.length} คลอง</span>
        </div>

        <div style="margin-bottom:10px;">
          <table class="gantt-table canal-table">
            <thead>
              <tr>
                <th style="width:40%;">คลอง / ลำน้ำ</th>
                <th style="width:27%;">Q<sub>cap</sub> / P<sub>crit</sub> / Q<sub>in</sub></th>
                <th style="width:33%;">ภาระ พื้นที่ล้น &amp; จุดล้น</th>
              </tr>
            </thead>
            <tbody>${canalRowsHtml}</tbody>
          </table>
        </div>

        <h4 style="margin:6px 0 4px;font-size:0.8rem;color:#0c4a6e;">เมทริกซ์ปริมาณฝนระดับต่างๆ (10 / 35 / 65 / 90 / 120 / 150 มม.) vs สถานะ 8 คลอง</h4>
        <div class="citation-line" style="margin-bottom:4px;">ชี้เมาส์บนค่าในตารางเพื่อดูพื้นที่ล้นตลิ่ง | อ้างอิง: <a href="https://www.rid.go.th" target="_blank" rel="noopener noreferrer">rid.go.th</a>, <a href="https://www.hydro-8.com" target="_blank" rel="noopener noreferrer">hydro-8.com</a>, <a href="https://www.dailynews.co.th" target="_blank" rel="noopener noreferrer">dailynews.co.th</a>, <a href="https://www.khaosod.co.th" target="_blank" rel="noopener noreferrer">khaosod.co.th</a></div>
        <div class="table-scroll-x">
          <table class="gantt-table matrix-table">
            <thead>
              <tr><th>คลอง / ลำน้ำ</th>${matrixHeaders}</tr>
            </thead>
            <tbody>${matrixRowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  const chainHtml = chain.nodes.map((node) => {
    let resSubHtml = '';
    if (node.reservoirs) {
      resSubHtml = `<ul class="gov-list" style="margin-top:4px;">${node.reservoirs.map((r) => `
        <li><strong>${r.name_th}</strong>: รนก. ${r.normal_storage_mcm} ล้าน ลบ.ม. | รับน้ำ ${r.catchment_area_sqkm} ตร.กม. ${r.spillway_capacity_cms ? `| Spillway ${r.spillway_capacity_cms} cms` : ''} <span class="muted">(${r.source})</span></li>
      `).join('')}</ul>`;
    }
    return `
      <div class="chain-node">
        <div><strong>${node.order}. ${node.name_th}</strong> <span class="badge-verified">ข้อมูลจริง</span></div>
        <div class="muted" style="font-size:0.74rem;">${node.flow_behavior}</div>
        ${resSubHtml}
        <div class="citation-line">อ้างอิง: ${node.source || chain.source_note}</div>
      </div>
    `;
  }).join('');

  const zonesHtml = drainageBalance.zoneResults.map((z) => `
    <div class="village-card" style="border-left: 4px solid ${z.loadStatus.color}">
      <div class="village-card-top">
        <span class="village-name">${z.name_th} <span class="badge-demo">Demo Parameter</span></span>
        <span class="risk-pill" style="background:${z.loadStatus.color}">L_R ${(z.loadRatio * 100).toFixed(0)}%</span>
      </div>
      <div class="village-metrics">
        <span>Q<sub>in</sub>: <strong>${z.qInCms.toFixed(1)}</strong> / Q<sub>cap,eff</sub>: <strong>${z.qCapEff.toFixed(1)} m³/s</strong></span>
        <span>ล้น: <strong>${(z.vOverflowM3 / 1000).toFixed(1)} พัน ลบ.ม.</strong></span>
        <span>ลึกเฉลี่ย: <strong>${(z.hFloodM * 100).toFixed(0)} ซม.</strong></span>
        <span>ระบายแห้ง: <strong>${z.tDrainHr.toFixed(1)} ชม.</strong></span>
      </div>
      <div class="citation-line">ทางน้ำรับน้ำ: ${z.receiving_water_th} | คอขวด: ${z.bottlenecks_and_issues_th[0]}</div>
    </div>
  `).join('');

  const activeTierId = drainageBalance.activeTier.id;
  const tiersRows = allFiveTiers.map(({ tier, balance }) => {
    const isActive = tier.id === activeTierId;
    const rangeTxt = tier.rain_24h_max_mm === null ? `> ${tier.rain_24h_min_mm}` : `${tier.rain_24h_min_mm}–${tier.rain_24h_max_mm}`;
    return `
      <tr class="${isActive ? 'tier-row-active' : ''}">
        <td><strong>${tier.tier}. ${tier.name_th.split(' (')[0]}</strong><div class="citation-line">${rangeTxt} มม. (${tier.standard_source.split(' (')[0]})</div></td>
        <td style="text-align:center;"><span class="risk-pill" style="background:${tier.color}">${(balance.overallLoadRatio * 100).toFixed(0)}%</span></td>
        <td style="text-align:right;">${(balance.totalOverflowM3 / 1000).toFixed(1)} พัน ลบ.ม.</td>
        <td style="text-align:right;">${balance.maxDrainHr.toFixed(1)} ชม.</td>
        <td style="font-size:0.71rem;">${tier.sao_action_th}</td>
      </tr>
    `;
  }).join('');

  const catalogHtml = (drainageData.tasit_water_catalog || []).map((item) => {
    const badge = item.has_osm_geometry
      ? `<span class="badge-verified">${item.status_label}</span>`
      : `<span class="badge-demo">${item.status_label}</span>`;
    return `
      <div class="catalog-card">
        <div class="catalog-card-top">
          <strong>${item.name_th}</strong>
          <button class="preset-btn focus-water-btn" data-focus-water="${item.id}" type="button">🔍 ดูบนแผนที่</button>
        </div>
        <div style="margin:2px 0;">${badge} <span class="muted" style="font-size:0.71rem;">(${item.type_th})</span></div>
        <div class="muted" style="font-size:0.73rem;">${item.location_th}</div>
        <div class="citation-line">อ้างอิง: ${item.sources}</div>
      </div>
    `;
  }).join('');

  containerEl.innerHTML = `
    ${canalCapacitySectionHtml}

    <div class="gov-section">
      <h3>สารบัญคลอง ลำน้ำ และแหล่งน้ำใน ต.ตาสิทธิ์ (${(drainageData.tasit_water_catalog || []).length} รายการ)</h3>
      <div class="citation-line" style="margin-bottom:6px;">รวบรวมจากประกาศราชการ (<a href="https://www.dwr.go.th" target="_blank" rel="noopener noreferrer">dwr.go.th</a>, <a href="https://www.alro.go.th" target="_blank" rel="noopener noreferrer">alro.go.th</a>, <a href="https://www.ocs.go.th" target="_blank" rel="noopener noreferrer">ocs.go.th</a>, <a href="https://www.opsmoac.go.th" target="_blank" rel="noopener noreferrer">opsmoac.go.th</a>, <a href="https://www.cdd.go.th" target="_blank" rel="noopener noreferrer">cdd.go.th</a>, rayong-pao.go.th, lddservice.org, <a href="https://www.rid.go.th" target="_blank" rel="noopener noreferrer">rid.go.th</a>) และ OSM 79 features</div>
      <div class="catalog-list">${catalogHtml}</div>
    </div>

    <div class="gov-section">
      <h3>1. ห่วงโซ่โครงข่ายแม่น้ำและทางระบายน้ำจริง</h3>
      <div class="muted" style="font-size:0.75rem;margin-bottom:6px;">
        <strong>${chain.main_basin_th}</strong> — ${chain.sub_basin_th} (พื้นที่ <strong>${chain.sub_basin_area_sqkm.toLocaleString()} ตร.กม.</strong>, ความยาวแม่น้ำระยอง ~<strong>${chain.rayong_river_length_km} กม.</strong>)
      </div>
      <div class="chain-list">${chainHtml}</div>
      <div class="citation-line">อ้างอิง: ${chain.source_note} | โครงข่ายสายน้ำ 79 รายการบนแผนที่: OpenStreetMap Overpass API</div>
    </div>

    <div class="gov-section">
      <h3>2. สถานะการระบายน้ำ 4 โซน (ณ ฝน 24 ชม. ${drainageBalance.rain24hMm.toFixed(0)} มม.)</h3>
      <div class="citation-line" style="margin-bottom:6px;">สมการ: ${drainageData.drainage_balance_equations.description} (ความจุหน้าตัดคลอง/พื้นที่ขังเป็นค่าสาธิตจนกว่าจะสำรวจ GNSS/RTK)</div>
      <div class="village-list">${zonesHtml}</div>
    </div>

    <div class="gov-section">
      <h3>3. ตารางเปรียบเทียบพฤติกรรมการระบายน้ำครบ 5 ระดับฝน (TMD + ศภช.)</h3>
      <div class="citation-line" style="margin-bottom:4px;">แถวไฮไลต์คือระดับฝนที่กำลังจำลองอยู่ | อ้างอิง: <a href="https://www.tmd.go.th" target="_blank" rel="noopener noreferrer">tmd.go.th</a>, <a href="https://www.thaiwater.net" target="_blank" rel="noopener noreferrer">thaiwater.net</a>, <a href="https://www.disaster.go.th" target="_blank" rel="noopener noreferrer">disaster.go.th</a></div>
      <table class="gantt-table">
        <thead><tr><th>ระดับฝน (24 ชม.)</th><th>Load Ratio</th><th>น้ำล้นรวม</th><th>ระบายแห้ง</th><th>แนวทางปฏิบัติพื้นที่ ต.ตาสิทธิ์</th></tr></thead>
        <tbody>${tiersRows}</tbody>
      </table>
    </div>
  `;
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

  const agencyRefs = [
    'กรมป้องกันและบรรเทาสาธารณภัย (ปภ.). (2565). แผนการป้องกันและบรรเทาสาธารณภัยแห่งชาติ พ.ศ. 2564–2570 และ พระราชบัญญัติป้องกันและบรรเทาสาธารณภัย พ.ศ. 2550.',
    'ศูนย์เตือนภัยพิบัติแห่งชาติ (ศภช.) และสถาบันสารสนเทศทรัพยากรน้ำ (สสน.). เกณฑ์ฝนสะสม 24 ชม. (90 / >150 มม.) และระบบ CBS — <a href="https://www.thaiwater.net" target="_blank" rel="noopener noreferrer">https://www.thaiwater.net</a>',
    'กรมชลประทาน (โครงการชลประทานระยอง) / ONWR / อบจ.ระยอง. ข้อมูลอ่างเก็บน้ำหนองปลาไหล และอ่างเก็บน้ำดอกกราย — <a href="https://www.rid.go.th" target="_blank" rel="noopener noreferrer">https://www.rid.go.th</a>',
    'กรมทางหลวง. ระบบบริหารจัดการภัยพิบัติกรมทางหลวง (HDMS) และทางหลวงหมายเลข 3138 — <a href="https://hdms.doh.go.th" target="_blank" rel="noopener noreferrer">https://hdms.doh.go.th</a>',
    'ฐานข้อมูลพิกัดสถานที่ราชการและชุมชนท้องถิ่น: yellowpages.co.th (ศูนย์ประสานงาน ต.ตาสิทธิ์), watthaifinder.com (วัดคลองกรำ ม.1), noplink.com (ม.2, ม.4), moph.go.th / healthserv.net (รพ.สต.หนองค้างคาว ม.3), Wikipedia (ทต.จอมพลเจ้าพระยา), และ rayongtouristpolice.com (สถิติประชากร ต.ตาสิทธิ์ ~10,116 คน).',
    'แนวเขตตำบลตาสิทธิ์ (รหัส DOPA 210602) และพื้นที่อ้างอิง 63.70 ตร.กม.: GeoThai/boundaries (subdistricts.geojson) & chingchai/OpenGISData-Thailand.',
    'ข้อมูลระดับสูงภูมิประเทศ (24–200 ม.รทก. / m MSL): Copernicus DEM GLO-90 via Open-Meteo Elevation API (https://api.open-meteo.com/v1/elevation).',
    'โครงข่ายแม่น้ำ ลำคลอง และอ่างเก็บน้ำจริง (79 features): OpenStreetMap contributors via Overpass API (https://www.openstreetmap.org).',
    'กรมทรัพยากรน้ำ (DWR) & สำนักงานปลัดกระทรวงเกษตรและสหกรณ์ (สป.กษ.): ข้อมูลลำน้ำสาธารณะคลองระเวิงและคลองกรำ ต.ตาสิทธิ์ — <a href="https://www.dwr.go.th" target="_blank" rel="noopener noreferrer">https://www.dwr.go.th</a>, <a href="https://www.opsmoac.go.th" target="_blank" rel="noopener noreferrer">https://www.opsmoac.go.th</a>.',
    'ส.ป.ก. & สำนักงานคณะกรรมการกฤษฎีกา (สคก.): กฎกระทรวงกำหนดเขตพื้นที่คุ้มครองสิ่งแวดล้อม อ.ปลวกแดง จ.ระยอง พ.ศ. 2565 (คลองระเวิง, คลองภูไทร, คลองหินลอย) — <a href="https://www.alro.go.th" target="_blank" rel="noopener noreferrer">https://www.alro.go.th</a>, <a href="https://www.ocs.go.th" target="_blank" rel="noopener noreferrer">https://www.ocs.go.th</a> (รวมอ้างอิง lawplayer.com).',
    'กรมพัฒนาที่ดิน (lddservice.org), กรมการพัฒนาชุมชน (cdd.go.th), และ อบจ.ระยอง (rayong-pao.go.th): ข้อมูลคลองปลวกแดงและคลองหินลอย — <a href="https://www.cdd.go.th" target="_blank" rel="noopener noreferrer">https://www.cdd.go.th</a>.',
    'กรมชลประทาน (สำนักบริหารจัดการน้ำและอุทกวิทยา) และศูนย์อุทกวิทยาภาคตะวันออก: ข้อมูลสถานีวัดน้ำท่า Z.62 คลองใหญ่ บ้านค่าย จ.ระยอง (ระดับตลิ่ง 6.85 ม.รทก., ความจุเต็มตลิ่ง 153.00 ลบ.ม./วินาที) — <a href="https://www.rid.go.th" target="_blank" rel="noopener noreferrer">https://www.rid.go.th</a>, <a href="https://www.hydro-8.com" target="_blank" rel="noopener noreferrer">https://www.hydro-8.com</a>.',
    'รายงานสถานการณ์การระบายน้ำอ่างเก็บน้ำ จ.ระยอง: อ่างฯ ดอกกรายระบายช่วงวิกฤต 56.38 ลบ.ม./วิ (Spillway 45.45 + ช่องปกติ 10.93; ออกแบบ 340 ลบ.ม./วิ) และอ่างฯ คลองใหญ่สูบผันสูงสุด 9.0 ลบ.ม./วิ (Spillway 460 ลบ.ม./วิ) — <a href="https://www.dailynews.co.th" target="_blank" rel="noopener noreferrer">dailynews.co.th</a>, ch7.com, <a href="https://www.khaosod.co.th" target="_blank" rel="noopener noreferrer">khaosod.co.th</a>.',
    'เกณฑ์ปริมาณน้ำฝนรายวัน 5 ระดับ (ฝนเล็กน้อย–หนักมาก): กรมอุตุนิยมวิทยา (TMD) — <a href="https://www.tmd.go.th" target="_blank" rel="noopener noreferrer">https://www.tmd.go.th</a>.',
    'แผนป้องกันและบรรเทาสาธารณภัยจังหวัดระยอง (ลุ่มน้ำสาขาคลองใหญ่–แม่น้ำระยอง 1,630 ตร.กม.): กรมป้องกันและบรรเทาสาธารณภัย — <a href="https://www.disaster.go.th" target="_blank" rel="noopener noreferrer">https://www.disaster.go.th</a>.',
    'ข้อมูลภูมิศาสตร์แม่น้ำระยอง (ห้วยท่าจาม → คลองใหญ่ → แม่น้ำระยอง ~70 กม. → อ่าวไทย): <a href="https://th.wikipedia.org/wiki/%E0%B9%81%E0%B8%A1%E0%B9%88%E0%B8%99%E0%B9%89%E0%B8%B3%E0%B8%A3%E0%B8%B0%E0%B8%A2%E0%B8%AD%E0%B8%87" target="_blank" rel="noopener noreferrer">Wikipedia แม่น้ำระยอง</a> และข้อมูลอ่างฯ คลองใหญ่ (45.47 MCM, 218 ตร.กม.) จากกรมชลประทาน.',
    'Rossman, L. A. (US EPA). Storm Water Management Model (EPA SWMM) User\'s Manual (สมการสมดุลปริมาตรและการระบายน้ำ).',
    'แม่แบบกรอบวิธีการศึกษาและขอบเขตโครงการ: สถาบันเทคโนโลยีพระจอมเกล้าเจ้าคุณทหารลาดกระบัง (สจล.) — ปรับประยุกต์เชิงวิธีการสำหรับพื้นที่ศึกษา ต.ตาสิทธิ์ อ.ปลวกแดง จ.ระยอง.'
  ];

  const refHtml = [
    ...tasitParams.references.map((ref) => `<li>${ref.citation}</li>`),
    ...agencyRefs.map((text) => `<li>${text}</li>`)
  ].join('');

  containerEl.innerHTML = `
    <div class="gov-section">
      <h3>กรอบเชื่อมโยง 5 ขั้น & เกณฑ์ Calibration/Validation</h3>
      <div class="citation-line" style="margin-bottom:4px;">อ้างอิง: Moriasi et al. (2007), Trans. ASABE, 50(3), 885–900 &amp; แม่แบบวิธีการศึกษา สจล.</div>
      <div class="muted" style="font-size:0.74rem;margin-bottom:6px;">${tasitParams.model_chain_config.pipeline_steps.join(' → ')}</div>
      <table class="gantt-table" style="margin-bottom:6px;">
        <thead><tr><th>ตัวชี้วัด</th><th>เกณฑ์มาตรฐาน (Moriasi et al., 2007)</th></tr></thead>
        <tbody>${calRows}</tbody>
      </table>
      <div class="muted" style="font-size:0.72rem;">สถานะ: รอข้อมูลระดับน้ำ/รอยคราบน้ำจริงจากพื้นที่ ม.1–ม.4 เพื่อสอบเทียบ | ความไม่แน่นอน: CN ${tasitParams.model_chain_config.uncertainty_sensitivity_bands.cn_variation}, Manning's n ${tasitParams.model_chain_config.uncertainty_sensitivity_bands.mannings_n_variation_pct}</div>
    </div>

    <div class="gov-section">
      <h3>น้ำหนัก AHP 7 ปัจจัย (CR = ${ahp.consistency.cr} &lt; 0.10) <span class="badge-demo">Baseline วรรณกรรม</span></h3>
      <div class="citation-line" style="margin-bottom:4px;">อ้างอิง: Saaty (1980); Kazakis et al. (2015); Danumah et al. (2016); Vojtek &amp; Vojteková (2019); Pattanasri &amp; Srivanit (2022)</div>
      <table class="gantt-table">
        <thead><tr><th>ปัจจัย</th><th>น้ำหนัก</th></tr></thead>
        <tbody>${ahpRows}</tbody>
      </table>
    </div>

    <div class="gov-section">
      <h3>กรอบแผนปฏิบัติการ 3 ระยะ (เร่งด่วน / กลาง / ยาว)</h3>
      <div class="citation-line" style="margin-bottom:4px;">อ้างอิง: พ.ร.บ. ปภ. 2550, แผน ปภ.แห่งชาติ 2564–2570, แม่แบบ สจล. (SuDS/แก้มลิง)</div>
      ${horizonHtml}
    </div>

    <div class="gov-section">
      <h3>ผลผลิตหลัก 6 รายการ (Deliverables)</h3>
      <div class="citation-line" style="margin-bottom:4px;">อ้างอิง: กรอบผลผลิตข้อ 7 ของแม่แบบวิธีการศึกษา สจล. ปรับใช้กับพื้นที่ศึกษา ต.ตาสิทธิ์</div>
      <ul class="gov-list">${delivHtml}</ul>
    </div>

    <div class="gov-section">
      <h3>แผนดำเนินงาน 6 เดือน (ด.1–ด.6)</h3>
      <div class="citation-line" style="margin-bottom:4px;">อ้างอิง: กรอบแผนงานข้อ 8 ของแม่แบบวิธีการศึกษา สจล.</div>
      <table class="gantt-table">
        <thead><tr><th>กิจกรรม</th><th>ด.1</th><th>ด.2</th><th>ด.3</th><th>ด.4</th><th>ด.5</th><th>ด.6</th></tr></thead>
        <tbody>${workplanRows}</tbody>
      </table>
    </div>

    <div class="gov-section gov-warning">
      <h3>ความเสี่ยงและข้อจำกัด 4 ด้าน (ข้อ 11)</h3>
      <div class="citation-line" style="margin-bottom:4px;">อ้างอิง: แม่แบบข้อ 11 &amp; แนวทางจัดการความเสี่ยงภาคสนาม พื้นที่ศึกษา ต.ตาสิทธิ์</div>
      <ul class="gov-list">${riskHtml}</ul>
    </div>

    <div class="gov-section">
      <h3>รายการอ้างอิงวิชาการ หน่วยงาน และกฎหมายครบถ้วน (${tasitParams.references.length + agencyRefs.length} รายการ)</h3>
      <ol class="gov-list">${refHtml}</ol>
    </div>
  `;
}

/**
 * เรนเดอร์แท็บแรก: จำลองน้ำท่วม 2D (ความเข้มฝน I × เวลาฝนตก t) พร้อมพื้นที่ได้รับผลกระทบและเมทริกซ์ 5×5
 */
export function renderRainDurationPanel(containerEl, simState, simParams) {
  if (!containerEl || !simState) return;
  const { rainfall, dynamicFloodSummary: sum, rainDurationMatrix: matrix } = simState;
  if (!sum) return;

  const isRateMode = (rainfall.rainInputMode || simParams?.rain_input_mode) === 'rate_duration';
  const modeNote = isRateMode
    ? `จำลองตรง: <strong>${rainfall.intensityMmHr.toFixed(0)} มม./ชม. × ${rainfall.durationHr.toFixed(1)} ชม. = ${rainfall.eventRainfallMm.toFixed(1)} มม.</strong>`
    : `เทียบ IDF/กำหนดเอง: <strong>${rainfall.intensityMmHr.toFixed(1)} มม./ชม. × ${rainfall.durationHr.toFixed(1)} ชม. = ${rainfall.eventRainfallMm.toFixed(1)} มม.</strong>`;

  const zoomBtn = (lat, lon, label) =>
    `<button type="button" class="focus-water-btn" data-zoom-lat="${lat}" data-zoom-lon="${lon}" data-zoom-label="${label}">🔍 ซูมดูบริเวณนี้</button>`;

  const villageRows = (sum.villages || []).map((v) => {
    const col = v.severity === 'severe' ? '#dc2626' : (v.severity === 'high' ? '#ea580c' : (v.severity === 'watch' ? '#ca8a04' : '#16a34a'));
    return `
      <div class="sim-area-row">
        <div>
          <strong>${v.name_th}</strong>
          <div class="muted" style="font-size:0.69rem;">
            ลึกสุด <strong style="color:${col}">${(v.maxDepthEstM * 100).toFixed(0)} ซม.</strong> | ท่วม ≥10 ซม.: ${v.area10cmKm2.toFixed(2)} ตร.กม. (${v.floodedSharePct.toFixed(0)}%) — ${v.status}
          </div>
        </div>
        ${zoomBtn(v.lat, v.lon, v.name_th)}
      </div>
    `;
  }).join('');

  const canalListToShow = sum.overflowingCanals.length > 0
    ? sum.overflowingCanals
    : sum.watchCanals.slice(0, 4);
  const canalRows = canalListToShow.length > 0
    ? canalListToShow.map((c) => `
      <div class="sim-area-row">
        <div>
          <strong style="color:${c.loadStatus.color}">${c.name_th.split(' (')[0]}</strong>
          <div class="muted" style="font-size:0.69rem;">
            ภาระน้ำ ${c.loadPct.toFixed(0)}% (${c.loadStatus.short_th}) | ล้นสะสม ${(c.overflowVolumeM3 / 1000).toFixed(1)} พัน ลบ.ม.
          </div>
        </div>
        ${zoomBtn(c.lat, c.lon, c.name_th)}
      </div>
    `).join('')
    : '<div class="muted" style="font-size:0.74rem;padding:4px 2px;">ไม่มีคลองสายใดล้นตลิ่งหรือเข้าใกล้ระดับวิกฤตในสถานการณ์นี้</div>';

  const roadRows = (sum.roads || []).map((r) => {
    const cm = r.modeledDepthM * 100;
    const col = cm >= 60 ? '#dc2626' : (cm >= 30 ? '#ea580c' : (cm >= 10 ? '#0284c7' : '#16a34a'));
    return `
      <div class="sim-area-row">
        <div>
          <strong>${r.name_th}</strong>
          <div class="muted" style="font-size:0.69rem;">
            ระดับแบบจำลอง <strong style="color:${col}">${cm.toFixed(0)} ซม.</strong> — ${r.status}
          </div>
        </div>
        ${zoomBtn(r.lat, r.lon, r.name_th)}
      </div>
    `;
  }).join('');

  let matrixHtml = '<div class="muted" style="font-size:0.73rem;">กำลังคำนวณเมทริกซ์ 5×5...</div>';
  if (matrix?.intensities && matrix?.durations) {
    const durHeaders = matrix.durations.map((d) => `<th>${d} ชม.</th>`).join('');
    const curI = Math.round(Number(rainfall.intensityMmHr) || 0);
    const curT = Number(rainfall.durationHr) || 0;
    const bodyRows = matrix.intensities.map((I) => {
      const tds = matrix.durations.map((t) => {
        const cell = matrix.cells.find((c) => c.intensityMmHr === I && c.durationHr === t);
        if (!cell) return '<td>-</td>';
        const isActive = Math.abs(curI - I) <= 1 && Math.abs(curT - t) < 0.1;
        return `
          <td>
            <button
              type="button"
              class="matrix-cell-btn sev-${cell.severity} ${isActive ? 'is-active-cell' : ''}"
              data-matrix-rate="${I}"
              data-matrix-dur="${t}"
              title="คลิกจำลอง ${I} มม./ชม. × ${t} ชม. (ฝนรวม ${cell.eventRainfallMm.toFixed(0)} มม. | ลึกสุด ${(cell.maxDepthM * 100).toFixed(0)} ซม.)"
            >${cell.area10cmKm2.toFixed(1)}<br><span style="font-weight:400;font-size:0.63rem;">${cell.eventRainfallMm.toFixed(0)}มม.</span></button>
          </td>
        `;
      }).join('');
      return `<tr><th>${I}</th>${tds}</tr>`;
    }).join('');

    matrixHtml = `
      <table class="matrix-grid-table" aria-label="เมทริกซ์ความเข้มฝนคูณเวลา">
        <thead><tr><th>I \\ t</th>${durHeaders}</tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>
      <div class="citation-line" style="margin-top:4px;">ค่าในช่อง = พื้นที่ท่วม ≥10 ซม. (ตร.กม.) และฝนรวม P (มม.) — คลิกช่องใดก็ได้เพื่อจำลองทันที</div>
    `;
  }

  const maxLocBtn = sum.maxDepthLoc && sum.maxDepthM >= 0.1
    ? zoomBtn(sum.maxDepthLoc.lat, sum.maxDepthLoc.lon, 'จุดคาดการณ์น้ำลึกสุด')
    : '';

  containerEl.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
      <strong style="font-size:0.86rem;">ผลจำลองน้ำท่วม 2D (ฝน × เวลา)</strong>
      <span class="badge-demo">แบบจำลอง D8 + Volume-Spread เบื้องต้น (รอสอบเทียบภาคสนาม/GISTDA)</span>
    </div>
    <div class="citation-line" style="margin-bottom:6px;color:#0f172a;">${modeNote} | ความชื้นดิน ${simParams?.amc_mode || 'AMC_II'}</div>

    <div class="sim-summary-grid">
      <div class="sim-stat-card">
        <div class="sim-stat-lbl">พื้นที่ท่วมลึก ≥ 10 ซม.</div>
        <div class="sim-stat-val">${sum.area10cmKm2.toFixed(2)} ตร.กม.</div>
        <div class="sim-stat-sub">${sum.area10cmPct.toFixed(1)}% ของเขตพื้นที่ศึกษา (${sum.refAreaKm2.toFixed(2)} ตร.กม.)</div>
      </div>
      <div class="sim-stat-card">
        <div class="sim-stat-lbl">พื้นที่ท่วมลึก ≥ 30 ซม.</div>
        <div class="sim-stat-val">${sum.area30cmKm2.toFixed(2)} ตร.กม.</div>
        <div class="sim-stat-sub">${sum.area30cmPct.toFixed(1)}% | &gt;60 ซม.: ${sum.area60cmKm2.toFixed(2)} ตร.กม.</div>
      </div>
      <div class="sim-stat-card">
        <div class="sim-stat-lbl">ความลึกสูงสุด / เฉลี่ย</div>
        <div class="sim-stat-val">${(sum.maxDepthM * 100).toFixed(0)} ซม. <span style="font-size:0.74rem;font-weight:600;">(${sum.maxDepthM.toFixed(2)} ม.)</span></div>
        <div class="sim-stat-sub" style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
          <span>เฉลี่ยจุดท่วม ${(sum.avgFloodedDepthM * 100).toFixed(0)} ซม.</span>
          ${maxLocBtn}
        </div>
      </div>
      <div class="sim-stat-card">
        <div class="sim-stat-lbl">คลองล้นตลิ่ง (&gt;100% ความจุ)</div>
        <div class="sim-stat-val" style="color:${sum.overflowingCanals.length > 0 ? '#dc2626' : '#16a34a'}">${sum.overflowingCanals.length} / ${simState.canalCapacities?.canals?.length || 8} คลอง</div>
        <div class="sim-stat-sub">เฝ้าระวัง 80–100%: ${sum.watchCanals.length} คลอง</div>
      </div>
    </div>

    <div class="sim-section-box">
      <div class="sim-section-title"><span>1. รายหมู่บ้าน (ม.1–ม.4)</span></div>
      ${villageRows}
    </div>

    <div class="sim-section-box">
      <div class="sim-section-title"><span>2. คลองล้นตลิ่ง / เฝ้าระวัง</span></div>
      ${canalRows}
    </div>

    <div class="sim-section-box">
      <div class="sim-section-title"><span>3. สายทางหลัก 5 จุด (เทียบแบบจำลอง)</span></div>
      ${roadRows}
    </div>

    <div class="sim-section-box">
      <div class="sim-section-title"><span>4. เมทริกซ์ 5×5: ความเข้มฝน I (มม./ชม.) × เวลา t (ชม.)</span></div>
      ${matrixHtml}
    </div>
  `;
}
