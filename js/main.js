/**
 * main.js
 * ตัวควบคุมหลัก (Phase 2 — ผสานข้อมูลวิจัยจริงจาก 03_tasit_area_parameters.json)
 */

import { computeRainfallAndEws, evaluateBasinHydrology } from './models/hydrology.js';
import { buildSpatialGrid, runOverland2dSimulation } from './models/overland2d.js';
import { computeAhpFloodRisk } from './models/ahpRisk.js';
import { TasitGisMap } from './ui/gisMap.js';
import { renderSimulationOutputs, renderGovernancePanel, renderVerifiedPointsSources } from './ui/simulationPanel.js';
import { FloodActionCenter } from './ui/actionCenter.js';

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`ไม่สามารถโหลด ${path} (HTTP ${res.status})`);
  return res.json();
}

function evaluateScenario(grid, tasitParams, simParams, mutateGrid = false) {
  const rainfall = computeRainfallAndEws(tasitParams, simParams);
  const basin = evaluateBasinHydrology(tasitParams, simParams, rainfall);
  const targetGrid = mutateGrid ? grid : buildSpatialGrid(tasitParams);
  runOverland2dSimulation(targetGrid, simParams, rainfall);
  const ahp = computeAhpFloodRisk(targetGrid, tasitParams, basin, simParams, rainfall);
  return { rainfall, basin, ahp };
}

async function initApp() {
  const statusBannerEl = document.getElementById('data-status-banner');
  try {
    const [tasitParams, checklists] = await Promise.all([
      loadJson('./data/tasit_parameters.json'),
      loadJson('./data/action_checklists.json')
    ]);

    const grid = buildSpatialGrid(tasitParams);
    const gisMap = new TasitGisMap(
      document.getElementById('gis-canvas'),
      document.getElementById('feature-inspector'),
      document.getElementById('coords-readout'),
      tasitParams,
      grid
    );
    const actionCenter = new FloodActionCenter(
      document.getElementById('action-center-content'),
      checklists
    );

    renderGovernancePanel(document.getElementById('governance-panel'), tasitParams);
    renderVerifiedPointsSources(document.getElementById('verified-sources-details'), tasitParams);

    const baselineScenario = tasitParams.scenarios_6_1.find((s) => s.id === 'S1_baseline') || tasitParams.scenarios_6_1[0];
    const baselineParams = {
      ...baselineScenario.params,
      rainfall_duration_hr: 3,
      custom_intensity_mmhr: 0,
      custom_rain_24h_mm: 0
    };
    const baselineState = evaluateScenario(grid, tasitParams, baselineParams, false);

    const inputs = {
      scenarioMode: document.getElementById('input-scenario-mode'),
      returnPeriod: document.getElementById('input-return-period'),
      customRainToggle: document.getElementById('input-custom-rain-toggle'),
      customRain24h: document.getElementById('input-custom-rain-24h'),
      durationHr: document.getElementById('input-duration'),
      blockageRatioPct: document.getElementById('input-blockage'),
      manningsMult: document.getElementById('input-mannings-mult'),
      tailwaterOffset: document.getElementById('input-tailwater'),
      amc: document.getElementById('input-amc'),
      pumpMult: document.getElementById('input-pump-mult'),
      sudsCnRed: document.getElementById('input-suds'),
      detentionM3: document.getElementById('input-detention')
    };

    const scenarioDescEl = document.getElementById('scenario-desc');
    const valueLabels = {
      duration: document.getElementById('val-duration'),
      blockage: document.getElementById('val-blockage'),
      manningsMult: document.getElementById('val-mannings-mult'),
      tailwater: document.getElementById('val-tailwater'),
      pumpMult: document.getElementById('val-pump-mult'),
      suds: document.getElementById('val-suds'),
      detention: document.getElementById('val-detention')
    };

    const outputEls = {
      kpiPeakQ: document.getElementById('kpi-peak-q'),
      kpiCapacityQ: document.getElementById('kpi-capacity-q'),
      kpiRunoff: document.getElementById('kpi-runoff'),
      kpiRainfallTotal: document.getElementById('kpi-rainfall-total'),
      kpiVelocity: document.getElementById('kpi-velocity'),
      kpiManningN: document.getElementById('kpi-manning-n'),
      kpiTc: document.getElementById('kpi-tc'),
      kpiTcHours: document.getElementById('kpi-tc-hours'),
      ewsPill: document.getElementById('ews-pill'),
      baselineDeltaEl: document.getElementById('baseline-delta-bar'),
      overallBadge: document.getElementById('overall-risk-badge'),
      villageList: document.getElementById('village-risk-list'),
      hydrographSvg: document.getElementById('hydrograph-svg'),
      wmoNoteEl: document.getElementById('wmo-climate-note')
    };

    function applyScenarioTemplate(scenarioId) {
      const sc = tasitParams.scenarios_6_1.find((s) => s.id === scenarioId);
      if (!sc) return;
      const p = sc.params;
      inputs.customRainToggle.checked = false;
      inputs.customRain24h.disabled = true;
      inputs.returnPeriod.value = String(p.return_period_years);
      inputs.amc.value = p.amc_mode;
      inputs.blockageRatioPct.value = String(Math.round((p.pipe_blockage_ratio || 0) * 100));
      inputs.manningsMult.value = String(p.mannings_n_multiplier ?? 1.0);
      inputs.tailwaterOffset.value = String(p.tailwater_offset_m ?? 0.0);
      inputs.pumpMult.value = String(p.pump_active === false ? 0 : (p.pump_multiplier ?? 1.0));
      inputs.sudsCnRed.value = String(p.suds_cn_reduction ?? 0);
      inputs.detentionM3.value = String(p.detention_volume_m3 ?? 0);
      if (scenarioDescEl) scenarioDescEl.textContent = sc.description;
    }

    function runSimulation() {
      const selectedSc = tasitParams.scenarios_6_1.find((s) => s.id === inputs.scenarioMode.value);
      const pumpMultVal = Number(inputs.pumpMult.value);
      const simParams = {
        return_period_years: Number(inputs.returnPeriod.value),
        custom_rain_24h_mm: inputs.customRainToggle.checked ? Number(inputs.customRain24h.value) : 0,
        custom_intensity_mmhr: 0,
        rainfall_duration_hr: Number(inputs.durationHr.value),
        pipe_blockage_ratio: Number(inputs.blockageRatioPct.value) / 100,
        mannings_n_multiplier: Number(inputs.manningsMult.value),
        tailwater_offset_m: Number(inputs.tailwaterOffset.value),
        effective_slope_penalty_factor: selectedSc?.params?.effective_slope_penalty_factor,
        channel_width_multiplier: selectedSc?.params?.channel_width_multiplier ?? 1.0,
        amc_mode: inputs.amc.value,
        pump_active: pumpMultVal > 0,
        pump_multiplier: pumpMultVal,
        suds_cn_reduction: Number(inputs.sudsCnRed.value),
        detention_volume_m3: Number(inputs.detentionM3.value)
      };

      valueLabels.duration.textContent = `${simParams.rainfall_duration_hr} ชม.`;
      valueLabels.blockage.textContent = `${Math.round(simParams.pipe_blockage_ratio * 100)}%`;
      valueLabels.manningsMult.textContent = `${simParams.mannings_n_multiplier.toFixed(2)}x`;
      valueLabels.tailwater.textContent = `+${simParams.tailwater_offset_m.toFixed(1)} ม.`;
      valueLabels.pumpMult.textContent = pumpMultVal === 0 ? 'ดับ/หยุด (0x)' : `${pumpMultVal.toFixed(1)}x`;
      valueLabels.suds.textContent = `-${simParams.suds_cn_reduction} CN`;
      valueLabels.detention.textContent = `${(simParams.detention_volume_m3 / 1000).toFixed(0)} พัน ลบ.ม.`;

      const simState = evaluateScenario(grid, tasitParams, simParams, true);
      gisMap.setData(grid, simState);
      renderSimulationOutputs(outputEls, simState, baselineState, tasitParams);
      actionCenter.render(simState.rainfall.ews);
    }

    inputs.scenarioMode.addEventListener('change', () => {
      applyScenarioTemplate(inputs.scenarioMode.value);
      runSimulation();
    });

    Object.entries(inputs).forEach(([key, el]) => {
      if (key === 'scenarioMode') return;
      el.addEventListener('input', () => {
        inputs.customRain24h.disabled = !inputs.customRainToggle.checked;
        runSimulation();
      });
      el.addEventListener('change', runSimulation);
    });

    document.querySelectorAll('[data-layer]').forEach((cb) => {
      cb.addEventListener('change', () => {
        gisMap.setLayerVisible(cb.getAttribute('data-layer'), cb.checked);
      });
    });

    document.getElementById('btn-zoom-in').addEventListener('click', () => gisMap.zoomBy(1.2));
    document.getElementById('btn-zoom-out').addEventListener('click', () => gisMap.zoomBy(0.83));
    document.getElementById('btn-zoom-reset').addEventListener('click', () => gisMap.resetView());

    document.querySelectorAll('[data-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const role = btn.getAttribute('data-role');
        document.querySelectorAll('[data-role]').forEach((b) => b.classList.toggle('active', b === btn));
        document.body.classList.toggle('citizen-mode', role === 'citizen');
        actionCenter.setRole(role);
      });
    });

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tabId = btn.getAttribute('data-tab');
        document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('tab-risk-action').style.display = tabId === 'risk-action' ? 'block' : 'none';
        document.getElementById('tab-governance').style.display = tabId === 'governance' ? 'block' : 'none';
      });
    });

    applyScenarioTemplate('S2_rainfall_extremes');
    inputs.scenarioMode.value = 'S2_rainfall_extremes';
    runSimulation();
  } catch (err) {
    console.error(err);
    if (statusBannerEl) {
      statusBannerEl.className = 'status-banner error';
      statusBannerEl.innerHTML = `<strong>ไม่สามารถโหลดไฟล์ข้อมูล JSON:</strong> ${err.message} — หากเปิดผ่าน <code>file://</code> กรุณาเปิดผ่าน Local HTTP Server (เช่น <code>python -m http.server</code>) หรือ GitHub Pages`;
    }
  }
}

initApp();
