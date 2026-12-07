/**
 * rainFloodApp.js
 * ตัวควบคุมหน้า rain-flood.html: กราฟป้อนปริมาณฝน 12 ชม. ราย 15 นาที (48 ช่วง)
 * + โมเดล SCS-CN + Unit Hydrograph + Routing + แผนที่น้ำท่วม 2D (#map-model-flood)
 */

import { loadCoreMapDatasets } from './models/dataLoader.js?v=20261207b';
import { buildSpatialGrid } from './models/overland2d.js';
import {
  STEPS_15M,
  HYETOGRAPH_PRESETS,
  formatStepTimeLabel,
  runHyetograph15mSimulation,
  evaluateHyetographStepOnGrid
} from './models/hyetograph15mModel.js?v=20261207b';
import { SplitFloodMap } from './ui/gisMap.js?v=20261207b';
import { HyetographEditor } from './ui/hyetographEditor.js?v=20261207b';

function renderSummarySidebar(containerEl, hyetoResult, stepEval, simParams) {
  if (!containerEl || !stepEval) return;
  const sum = stepEval.dynamicFloodSummary;
  const step = stepEval.step;
  const peakStep = hyetoResult.steps[hyetoResult.peakStepIndex];
  const canalsAll = stepEval.canalCapacities?.canals || [];

  const zoomBtn = (lat, lon, label) =>
    `<button type="button" class="focus-water-btn" data-zoom-lat="${lat}" data-zoom-lon="${lon}" data-zoom-label="${label}">🔍 ซูมดู</button>`;

  const villageRows = (sum.villages || []).map((v) => {
    const col = v.severity === 'severe' ? '#dc2626' : (v.severity === 'high' ? '#ea580c' : (v.severity === 'watch' ? '#ca8a04' : '#16a34a'));
    return `
      <div class="sim-area-row">
        <div>
          <strong>${v.name_th}</strong>
          <div class="muted" style="font-size:0.7rem;">
            ลึกสุด <strong style="color:${col}">${(v.maxDepthEstM * 100).toFixed(0)} ซม.</strong> | ท่วม ≥10 ซม.: ${v.area10cmKm2.toFixed(2)} ตร.กม. (${v.floodedSharePct.toFixed(0)}%) — ${v.status}
          </div>
        </div>
        ${zoomBtn(v.lat, v.lon, v.name_th)}
      </div>
    `;
  }).join('');

  const canalRows = canalsAll.slice().sort((a, b) => b.loadRatio - a.loadRatio).map((c) => {
    const fa = c.overflowAreas?.[0];
    return `
      <div class="sim-area-row">
        <div>
          <strong style="color:${c.loadStatus.color}">${c.name_th.split(' (')[0]}</strong>
          <div class="muted" style="font-size:0.7rem;">
            ภาระน้ำ <strong>${c.loadPct.toFixed(0)}%</strong> (${c.loadStatus.short_th}) | Q<sub>in</sub> ${c.qInCms.toFixed(1)} / Q<sub>cap</sub> ${c.qBankfullCms.toFixed(1)} m³/s
          </div>
        </div>
        ${fa ? zoomBtn(fa.lat, fa.lon, c.name_th) : ''}
      </div>
    `;
  }).join('');

  const roadRows = (sum.roads || []).map((r) => {
    const cm = r.modeledDepthM * 100;
    const col = cm >= 60 ? '#dc2626' : (cm >= 30 ? '#ea580c' : (cm >= 10 ? '#0284c7' : '#16a34a'));
    return `
      <div class="sim-area-row">
        <div>
          <strong>${r.name_th}</strong>
          <div class="muted" style="font-size:0.7rem;">
            ระดับแบบจำลอง <strong style="color:${col}">${cm.toFixed(0)} ซม.</strong> — ${r.status}
          </div>
        </div>
        ${zoomBtn(r.lat, r.lon, r.name_th)}
      </div>
    `;
  }).join('');

  const timeDesc = stepEval.isInitialT0
    ? `เวลา 00:00 (เงื่อนไขตั้งต้นก่อนเริ่มฝน: น้ำในคลอง ${hyetoResult.initialCanalFillPct.toFixed(0)}%${sum.initialMslFloodM ? `, ม.รทก. ${sum.initialMslFloodM.toFixed(1)} ม.` : ', พื้นดินแห้ง'})`
    : (stepEval.isPeakEnvelope
      ? `ช่วงท่วมสูงสุดตลอด 12 ชม. (จุดพีกเวลา ${peakStep.time.rangeStr})`
      : `ช่วงเวลา ${step.time.rangeStr} (ฝนช่วงนี้ ${step.pMm.toFixed(1)} มม. | สะสม ${step.pCumMm.toFixed(1)} มม.)`);

  const mslBreakdownHtml = sum.initialMslFloodM !== null
    ? `<div class="citation-line" style="margin-bottom:6px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;padding:4px 8px;color:#0c4a6e;">
        <strong>แยกผล ณ ${stepEval.isInitialT0 ? 't=00:00' : step.time.rangeStr}:</strong>
        น้ำตั้งต้น (ม.รทก. ${sum.initialMslFloodM.toFixed(1)} ม.) = <strong>${sum.initialMslArea10Km2.toFixed(2)} ตร.กม.</strong>
        | น้ำฝนทบเพิ่ม = <strong>+${sum.rainAddedArea10Km2.toFixed(2)} ตร.กม.</strong> (สูงสุดจากการฝน <strong>+${(sum.maxRainAddedDepthM * 100).toFixed(0)} ซม.</strong>)
       </div>`
    : '';

  containerEl.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
      <span class="citation-line" style="color:#0f172a;font-weight:700;">${timeDesc}</span>
      <span class="badge-demo">แบบจำลอง 15-min SCS-CN + Unit Hydrograph + 2D D8</span>
    </div>
    ${mslBreakdownHtml}

    <div class="sim-summary-grid">
      <div class="sim-stat-card">
        <div class="sim-stat-lbl">ฝนสะสม 12 ชม. (Σ P)</div>
        <div class="sim-stat-val">${hyetoResult.totalRainfallMm.toFixed(1)} มม.</div>
        <div class="sim-stat-sub">พีก ${hyetoResult.peakRain15mMm.toFixed(1)} มม./15น. (${hyetoResult.peakIntensityMmHr.toFixed(0)} มม./ชม.)</div>
      </div>
      <div class="sim-stat-card">
        <div class="sim-stat-lbl">Q<sub>in</sub> พีก / ความจุรวม Q<sub>cap</sub></div>
        <div class="sim-stat-val" style="color:${hyetoResult.peakQInCms > hyetoResult.qCapEff ? '#dc2626' : '#0369a1'}">${hyetoResult.peakQInCms.toFixed(1)} <span style="font-size:0.74rem;font-weight:600;">/ ${hyetoResult.qCapEff.toFixed(1)} m³/s</span></div>
        <div class="sim-stat-sub">ขังค้างสูงสุด ${(hyetoResult.maxPondM3 / 1000).toFixed(1)} พัน ลบ.ม. | ${simParams.amc_mode}</div>
      </div>
      <div class="sim-stat-card">
        <div class="sim-stat-lbl">พื้นที่ท่วม ≥10 / ≥30 / ≥60 ซม.</div>
        <div class="sim-stat-val">${sum.area10cmKm2.toFixed(2)} ตร.กม. <span style="font-size:0.72rem;font-weight:600;">(${sum.area10cmPct.toFixed(1)}%)</span></div>
        <div class="sim-stat-sub">≥30 ซม.: ${sum.area30cmKm2.toFixed(2)} | ≥60 ซม.: ${sum.area60cmKm2.toFixed(2)} ตร.กม.</div>
      </div>
      <div class="sim-stat-card">
        <div class="sim-stat-lbl">ความลึกสูงสุด &amp; คลองล้นตลิ่ง</div>
        <div class="sim-stat-val">${(sum.maxDepthM * 100).toFixed(0)} ซม. <span style="font-size:0.74rem;font-weight:600;">| ${sum.overflowingCanals.length}/8 คลอง</span></div>
        <div class="sim-stat-sub" style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
          <span>เฉลี่ย ${(sum.avgFloodedDepthM * 100).toFixed(0)} ซม.</span>
          ${sum.maxDepthLoc && sum.maxDepthM >= 0.1 ? zoomBtn(sum.maxDepthLoc.lat, sum.maxDepthLoc.lon, 'จุดคาดการณ์น้ำลึกสุด') : ''}
        </div>
      </div>
    </div>

    <div class="sim-section-box">
      <div class="sim-section-title"><span>1. รายหมู่บ้าน (ม.1–ม.4)</span></div>
      ${villageRows}
    </div>

    <div class="sim-section-box">
      <div class="sim-section-title"><span>2. สถานะคลองทั้ง 8 สาย</span></div>
      ${canalRows}
    </div>

    <div class="sim-section-box">
      <div class="sim-section-title"><span>3. สายทางหลัก 5 จุด</span></div>
      ${roadRows}
    </div>
  `;
}

async function initRainFloodApp() {
  const bannerEl = document.getElementById('data-status-banner');
  try {
    const { tasitParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData, icsSpecData } = await loadCoreMapDatasets();
    const grid = buildSpatialGrid(tasitParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData);

    const modelFloodMap = new SplitFloodMap({
      containerEl: document.getElementById('map-model-flood'),
      mode: 'model_flood',
      tasitParams,
      boundaryGeoJson,
      waterwaysGeoJson,
      grid
    });

    const statsBarEl = document.getElementById('model-flood-stats-bar');
    const summaryEl = document.getElementById('rain-summary-panel');
    const peakBadgeEl = document.getElementById('rain-peak-badge');
    const btnPeakMode = document.getElementById('btn-mode-peak');
    const btnStepMode = document.getElementById('btn-mode-step');
    const stepSliderEl = document.getElementById('input-time-step');
    const stepValEl = document.getElementById('val-time-step');
    const btnPlay = document.getElementById('btn-play-timeline');
    const btnYScale = document.getElementById('btn-hyeto-yscale');

    const amcEl = document.getElementById('input-amc');
    const blockageEl = document.getElementById('input-blockage');
    const pumpEl = document.getElementById('input-pump-mult');
    const sudsEl = document.getElementById('input-suds');
    const detentionEl = document.getElementById('input-detention');
    const canalCondEl = document.getElementById('input-canal-cond');

    const slotSelectEl = document.getElementById('input-selected-slot');
    const slotSpanEl = document.getElementById('input-slot-span');
    const slotSliderEl = document.getElementById('input-slot-mm-slider');
    const slotNumEl = document.getElementById('input-slot-mm-num');

    const initCanalEl = document.getElementById('input-init-canal-fill');
    const initCanalValEl = document.getElementById('val-init-canal-fill');
    const initMslEnableEl = document.getElementById('input-init-msl-enable');
    const initMslEl = document.getElementById('input-init-msl-m');
    const initMslValEl = document.getElementById('val-init-msl-m');

    const valBlockEl = document.getElementById('val-blockage');
    const valPumpEl = document.getElementById('val-pump-mult');
    const valSudsEl = document.getElementById('val-suds');
    const valDetEl = document.getElementById('val-detention');

    const defaultPreset = HYETOGRAPH_PRESETS.find((p) => p.id === 'scs_type2_peak_12h') || HYETOGRAPH_PRESETS[2];
    let currentP15m = [...defaultPreset.values];
    let selectedEditSlot = 16;
    let timelineMode = 'peak'; // 'peak' | 'step'
    let playTimer = null;
    let lastHyetoResult = null;

    if (slotSelectEl) {
      slotSelectEl.innerHTML = Array.from({ length: STEPS_15M }, (_, k) =>
        `<option value="${k}">${formatStepTimeLabel(k).rangeStr} (ช่วง ${k + 1})</option>`
      ).join('');
      slotSelectEl.value = String(selectedEditSlot);
    }

    function syncSelectedSlotControls() {
      const val = Number(currentP15m[selectedEditSlot] || 0);
      if (slotSelectEl) slotSelectEl.value = String(selectedEditSlot);
      if (slotSliderEl) slotSliderEl.value = String(val);
      if (slotNumEl) slotNumEl.value = val.toFixed(1);
      document.querySelectorAll('[data-slot-mm]').forEach((b) => {
        b.classList.toggle('active-preset', Math.abs(Number(b.getAttribute('data-slot-mm')) - val) < 0.05);
      });
    }

    function getSimParams() {
      const pumpMult = Number(pumpEl.value);
      return {
        amc_mode: amcEl.value || 'AMC_II',
        pipe_blockage_ratio: Number(blockageEl.value) / 100,
        pump_active: pumpMult > 0,
        pump_multiplier: pumpMult,
        suds_cn_reduction: Number(sudsEl.value),
        detention_volume_m3: Number(detentionEl.value),
        mannings_n_multiplier: 1.0,
        tailwater_offset_m: 0.0,
        initial_canal_fill_pct: Number(initCanalEl?.value || 0),
        initial_flood_msl_enabled: Boolean(initMslEnableEl?.checked),
        initial_flood_msl_m: Number(initMslEl?.value || 65)
      };
    }

    function updateUiStateOnly() {
      valBlockEl.textContent = `${blockageEl.value}%`;
      valPumpEl.textContent = Number(pumpEl.value) === 0 ? 'ดับ (0x)' : `${Number(pumpEl.value).toFixed(1)}x`;
      valSudsEl.textContent = `-${sudsEl.value} CN`;
      valDetEl.textContent = `${(Number(detentionEl.value) / 1000).toFixed(0)} พัน ลบ.ม.`;

      const initPct = Number(initCanalEl?.value || 0);
      if (initCanalValEl && lastHyetoResult) {
        initCanalValEl.textContent = `${initPct.toFixed(0)}% (${lastHyetoResult.qInitCms.toFixed(1)} m³/s)`;
      }
      document.querySelectorAll('[data-init-canal-pct]').forEach((b) => {
        b.classList.toggle('active-preset', Number(b.getAttribute('data-init-canal-pct')) === initPct);
      });

      const mslOn = Boolean(initMslEnableEl?.checked);
      const mslVal = Number(initMslEl?.value || 65);
      if (initMslEl) initMslEl.disabled = !mslOn;
      if (initMslValEl) {
        initMslValEl.textContent = mslOn ? `${mslVal.toFixed(1)} ม.รทก.` : 'ไม่ท่วมตั้งต้น (แห้ง)';
        initMslValEl.style.color = mslOn ? '#dc2626' : '#16a34a';
      }
      document.querySelectorAll('[data-init-msl]').forEach((b) => {
        const attr = b.getAttribute('data-init-msl');
        const active = attr === 'off' ? !mslOn : (mslOn && Math.abs(Number(attr) - mslVal) < 0.05);
        b.classList.toggle('active-preset', active);
      });

      btnPeakMode.classList.toggle('active', timelineMode === 'peak');
      btnStepMode.classList.toggle('active', timelineMode === 'step');
      if (timelineMode === 'peak' && lastHyetoResult) {
        const pk = lastHyetoResult.steps[lastHyetoResult.peakStepIndex];
        stepValEl.textContent = `ช่วงท่วมสูงสุด (พีก ${pk.time.rangeStr})`;
      } else {
        const k = Number(stepSliderEl.value);
        stepValEl.textContent = k < 0
          ? '00:00 (เงื่อนไขตั้งต้นก่อนเริ่มฝน)'
          : `เวลา ${formatStepTimeLabel(k).rangeStr} (ช่วง ${k + 1}/48)`;
      }
      if (btnYScale) {
        btnYScale.textContent = `แกน Y สูงสุด: ${editor.yMaxMm} มม./15 นาที`;
      }
      syncSelectedSlotControls();
    }

    function renderGridForCurrentTime(recomputeHyeto = true) {
      const simParams = getSimParams();
      const canalCond = canalCondEl.value === 'clean' ? 'clean' : 'silted';
      if (recomputeHyeto || !lastHyetoResult) {
        lastHyetoResult = runHyetograph15mSimulation(tasitParams, currentP15m, simParams);
      }

      const stepKey = timelineMode === 'peak' ? 'peak' : Number(stepSliderEl.value);
      const stepEval = evaluateHyetographStepOnGrid(
        grid, tasitParams, canalModelData, icsSpecData, lastHyetoResult, stepKey, simParams, canalCond
      );

      editor.setActiveStep(timelineMode === 'step' ? stepEval.stepIndex : lastHyetoResult.peakStepIndex);
      editor.renderHydrograph(lastHyetoResult, stepEval.isInitialT0 ? null : stepEval.stepIndex);
      updateUiStateOnly();

      const simStateForMap = {
        rainfall: stepEval.rainfall,
        canalCapacities: stepEval.canalCapacities,
        overlandMaxDepthM: stepEval.overlandMaxDepthM,
        dynamicFloodSummary: stepEval.dynamicFloodSummary
      };
      modelFloodMap.setData(grid, simStateForMap, null);

      const sum = stepEval.dynamicFloodSummary;
      if (statsBarEl) {
        const mslNote = sum.initialMslFloodM !== null
          ? `<span><strong>ตั้งต้น ม.รทก. (${sum.initialMslFloodM.toFixed(1)} ม.):</strong> ${sum.initialMslArea10Km2.toFixed(2)} ตร.กม. | <strong>ฝนเพิ่ม:</strong> +${sum.rainAddedArea10Km2.toFixed(2)} ตร.กม.</span>`
          : '';
        statsBarEl.innerHTML = `
          <span><strong>เวลา:</strong> ${stepEval.isInitialT0 ? '00:00 (ตั้งต้น)' : (stepEval.isPeakEnvelope ? `พีก ${lastHyetoResult.steps[lastHyetoResult.peakStepIndex].time.rangeStr}` : stepEval.step.time.rangeStr)}</span>
          <span><strong>ฝนสะสม 12 ชม.:</strong> ${lastHyetoResult.totalRainfallMm.toFixed(1)} มม.</span>
          <span><strong>Q<sub>in</sub> รวม / Q<sub>cap</sub>:</strong> ${stepEval.step.qInTotalCms.toFixed(1)} / ${lastHyetoResult.qCapEff.toFixed(1)} m³/s</span>
          ${mslNote}
          <span><strong>พื้นที่ท่วมรวม (≥10 ซม.):</strong> <strong>${sum.area10cmKm2.toFixed(2)} ตร.กม.</strong> (${sum.area10cmPct.toFixed(1)}%)</span>
          <span><strong>ลึกสูงสุด:</strong> <strong style="color:${sum.maxDepthM >= 0.3 ? '#dc2626' : '#0284c7'}">${(sum.maxDepthM * 100).toFixed(0)} ซม.</strong></span>
          <span><strong>คลองล้นตลิ่ง:</strong> <strong style="color:${sum.overflowingCanals.length > 0 ? '#dc2626' : '#16a34a'}">${sum.overflowingCanals.length} / 8 คลอง</strong></span>
        `;
      }
      if (peakBadgeEl) {
        peakBadgeEl.textContent = `ฝน 12 ชม. ${lastHyetoResult.totalRainfallMm.toFixed(0)} มม. | ท่วม ${sum.area10cmKm2.toFixed(1)} ตร.กม.`;
        peakBadgeEl.style.background = sum.area10cmKm2 >= 15 ? '#dc2626' : (sum.area10cmKm2 >= 3 ? '#ea580c' : '#16a34a');
      }

      renderSummarySidebar(summaryEl, lastHyetoResult, stepEval, simParams);
    }

    const editor = new HyetographEditor({
      svgEl: document.getElementById('hyetograph-svg'),
      hydroSvgEl: document.getElementById('rain-hydrograph-svg'),
      numberGridEl: document.getElementById('hyeto-number-grid'),
      hoverTipEl: document.getElementById('hyeto-hover-tip'),
      onSelectEditStep: (k) => {
        selectedEditSlot = k;
        syncSelectedSlotControls();
      },
      onValuesChange: (vals) => {
        currentP15m = vals;
        document.querySelectorAll('[data-hyeto-preset]').forEach((b) => b.classList.remove('active-preset'));
        renderGridForCurrentTime(true);
      }
    });

    function applyValueToSelectedSpan(mmVal) {
      const span = Math.max(1, Number(slotSpanEl?.value || 1));
      const clampedVal = Math.max(0, Math.min(65, Number(mmVal) || 0));
      for (let offset = 0; offset < span; offset++) {
        const idx = selectedEditSlot + offset;
        if (idx >= 0 && idx < STEPS_15M) currentP15m[idx] = clampedVal;
      }
      document.querySelectorAll('[data-hyeto-preset]').forEach((b) => b.classList.remove('active-preset'));
      editor.setValues(currentP15m, false);
      renderGridForCurrentTime(true);
    }

    slotSelectEl?.addEventListener('change', () => {
      selectedEditSlot = Number(slotSelectEl.value) || 0;
      editor.setSelectedEditStep(selectedEditSlot);
      syncSelectedSlotControls();
    });

    slotSliderEl?.addEventListener('input', () => applyValueToSelectedSpan(slotSliderEl.value));
    slotNumEl?.addEventListener('input', () => applyValueToSelectedSpan(slotNumEl.value));

    document.querySelectorAll('[data-slot-mm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyValueToSelectedSpan(btn.getAttribute('data-slot-mm'));
      });
    });

    initCanalEl?.addEventListener('input', () => renderGridForCurrentTime(true));
    document.querySelectorAll('[data-init-canal-pct]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (initCanalEl) initCanalEl.value = btn.getAttribute('data-init-canal-pct');
        renderGridForCurrentTime(true);
      });
    });

    initMslEnableEl?.addEventListener('change', () => renderGridForCurrentTime(true));
    initMslEl?.addEventListener('input', () => renderGridForCurrentTime(true));
    document.querySelectorAll('[data-init-msl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-init-msl');
        if (val === 'off') {
          if (initMslEnableEl) initMslEnableEl.checked = false;
        } else {
          if (initMslEnableEl) initMslEnableEl.checked = true;
          if (initMslEl) initMslEl.value = val;
        }
        renderGridForCurrentTime(true);
      });
    });

    editor.setValues(currentP15m, false);

    document.querySelectorAll('[data-hyeto-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-hyeto-preset');
        const preset = HYETOGRAPH_PRESETS.find((p) => p.id === id);
        if (!preset) return;
        document.querySelectorAll('[data-hyeto-preset]').forEach((b) => b.classList.toggle('active-preset', b === btn));
        currentP15m = [...preset.values];
        editor.setValues(currentP15m, false);
        renderGridForCurrentTime(true);
      });
    });

    document.getElementById('btn-hyeto-clear')?.addEventListener('click', () => {
      document.querySelectorAll('[data-hyeto-preset]').forEach((b) => b.classList.remove('active-preset'));
      currentP15m = new Array(STEPS_15M).fill(0);
      editor.setValues(currentP15m, false);
      renderGridForCurrentTime(true);
    });

    btnYScale?.addEventListener('click', () => {
      editor.setYMax(editor.yMaxMm === 50 ? 65 : 50);
      updateUiStateOnly();
    });

    [amcEl, blockageEl, pumpEl, sudsEl, detentionEl, canalCondEl].forEach((el) => {
      el?.addEventListener('input', () => renderGridForCurrentTime(true));
      el?.addEventListener('change', () => renderGridForCurrentTime(true));
    });

    function stopAnimation() {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
        btnPlay.textContent = '▶ เล่น';
      }
    }

    btnPeakMode?.addEventListener('click', () => {
      stopAnimation();
      timelineMode = 'peak';
      renderGridForCurrentTime(false);
    });

    btnStepMode?.addEventListener('click', () => {
      timelineMode = 'step';
      renderGridForCurrentTime(false);
    });

    stepSliderEl?.addEventListener('input', () => {
      stopAnimation();
      timelineMode = 'step';
      renderGridForCurrentTime(false);
    });

    btnPlay?.addEventListener('click', () => {
      if (playTimer) {
        stopAnimation();
        return;
      }
      timelineMode = 'step';
      if (Number(stepSliderEl.value) >= STEPS_15M - 1) stepSliderEl.value = '0';
      btnPlay.textContent = '⏸ หยุด';
      renderGridForCurrentTime(false);
      playTimer = setInterval(() => {
        const next = Number(stepSliderEl.value) + 1;
        if (next >= STEPS_15M) {
          stopAnimation();
          return;
        }
        stepSliderEl.value = String(next);
        renderGridForCurrentTime(false);
      }, 320);
    });

    summaryEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-zoom-lat][data-zoom-lon]');
      if (!btn) return;
      const lat = Number(btn.getAttribute('data-zoom-lat'));
      const lon = Number(btn.getAttribute('data-zoom-lon'));
      const label = btn.getAttribute('data-zoom-label') || 'จุดสนใจ';
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        modelFloodMap.focusCoordinates(lat, lon, 15, label);
      }
    });

    document.getElementById('input-basemap')?.addEventListener('change', (e) => {
      modelFloodMap.setBasemap(e.target.value);
    });

    document.getElementById('btn-map-reset')?.addEventListener('click', () => {
      if (modelFloodMap.boundaryBounds && modelFloodMap.map) {
        modelFloodMap.map.fitBounds(modelFloodMap.boundaryBounds, { padding: [18, 18] });
      }
    });

    renderGridForCurrentTime(true);
  } catch (err) {
    console.error(err);
    if (bannerEl) {
      bannerEl.className = 'status-banner error';
      bannerEl.innerHTML = `<strong>ไม่สามารถโหลดข้อมูลแบบจำลองฝนได้:</strong> ${err.message}`;
    }
  }
}

initRainFloodApp();
