/**
 * main.js
 * ตัวควบคุมหลัก (Phase 3 — ผสานโครงข่ายแม่น้ำ OSM 57 เส้น + สมดุลระบายน้ำ 5 ระดับฝน TMD/ศภช. + Leaflet DEM m MSL)
 */

import { computeRainfallAndEws, evaluateBasinHydrology } from './models/hydrology.js';
import { buildSpatialGrid, runOverland2dSimulation } from './models/overland2d.js';
import { computeAhpFloodRisk } from './models/ahpRisk.js';
import { assessInundationByMsl } from './models/inundationMsl.js';
import { evaluateDrainageBalance, evaluateAllFiveRainfallTiers } from './models/drainageModel.js';
import { evaluateCanalCapacities } from './models/canalCapacityModel.js';
import {
  evaluateWorstSignalEscalation,
  loadIcsOpsState,
  saveIcsOpsState,
  resetIcsOpsState
} from './models/icsEscalation.js';
import { TasitGisMap } from './ui/gisMap.js';
import {
  renderSimulationOutputs,
  renderGovernancePanel,
  renderVerifiedPointsSources,
  renderMslAssessmentPanel,
  renderRiverAndDrainagePanel
} from './ui/simulationPanel.js';
import {
  renderAepBadgeHint,
  renderIcsEscalationStrip,
  renderIcsCommandPanel
} from './ui/icsCommandPanel.js';
import { renderCitizenEmergencyView } from './ui/citizenEmergencyView.js';
import { FloodActionCenter } from './ui/actionCenter.js';

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`ไม่สามารถโหลด ${path} (HTTP ${res.status})`);
  return res.json();
}

function evaluateScenario(
  grid,
  tasitParams,
  simParams,
  demData,
  boundaryGeoJson,
  drainageData,
  canalModelData,
  canalCondition = 'silted',
  waterwaysGeoJson = null,
  mutateGrid = false
) {
  const rainfall = computeRainfallAndEws(tasitParams, simParams);
  const basin = evaluateBasinHydrology(tasitParams, simParams, rainfall);
  const targetGrid = mutateGrid ? grid : buildSpatialGrid(tasitParams, demData, boundaryGeoJson, waterwaysGeoJson);
  const canalCapacities = evaluateCanalCapacities(
    canalModelData,
    rainfall.rain24hMm,
    simParams,
    canalCondition
  );
  runOverland2dSimulation(targetGrid, simParams, rainfall, canalCapacities);
  const ahp = computeAhpFloodRisk(targetGrid, tasitParams, basin, simParams, rainfall, canalCapacities);
  const drainageBalance = evaluateDrainageBalance(
    drainageData,
    rainfall.rain24hMm,
    rainfall.intensityMmHr,
    rainfall.eventRainfallMm,
    simParams
  );
  return { rainfall, basin, ahp, drainageBalance, canalCapacities };
}

async function initApp() {
  const statusBannerEl = document.getElementById('data-status-banner');
  try {
    const [tasitParams, checklists, demData, boundaryGeoJson, waterwaysGeoJson, drainageData, canalModelData, matrixData, specData] = await Promise.all([
      loadJson('./data/tasit_parameters.json'),
      loadJson('./data/action_checklists.json'),
      loadJson('./data/tasit_dem_elevation.json'),
      loadJson('./data/tasit_boundary.geojson'),
      loadJson('./data/tasit_waterways.geojson'),
      loadJson('./data/drainage_rainfall_tiers.json'),
      loadJson('./data/canal_capacity_model.json'),
      loadJson('./data/incident_action_matrix.json'),
      loadJson('./data/ics_system_spec.json')
    ]);

    const grid = buildSpatialGrid(tasitParams, demData, boundaryGeoJson, waterwaysGeoJson);
    const gisMap = new TasitGisMap(
      document.getElementById('gis-map'),
      document.getElementById('feature-inspector'),
      document.getElementById('coords-readout'),
      tasitParams,
      demData,
      boundaryGeoJson,
      waterwaysGeoJson,
      drainageData,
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
    let canalCondition = 'silted';
    const baselineState = evaluateScenario(grid, tasitParams, baselineParams, demData, boundaryGeoJson, drainageData, canalModelData, 'clean', waterwaysGeoJson, false);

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
      detentionM3: document.getElementById('input-detention'),
      floodMsl: document.getElementById('input-flood-msl')
    };

    const scenarioDescEl = document.getElementById('scenario-desc');
    const valueLabels = {
      duration: document.getElementById('val-duration'),
      blockage: document.getElementById('val-blockage'),
      manningsMult: document.getElementById('val-mannings-mult'),
      tailwater: document.getElementById('val-tailwater'),
      pumpMult: document.getElementById('val-pump-mult'),
      suds: document.getElementById('val-suds'),
      detention: document.getElementById('val-detention'),
      floodMsl: document.getElementById('val-flood-msl')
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
      drainageSummaryBar: document.getElementById('drainage-summary-bar'),
      overallBadge: document.getElementById('overall-risk-badge'),
      villageList: document.getElementById('village-risk-list'),
      hydrographSvg: document.getElementById('hydrograph-svg'),
      wmoNoteEl: document.getElementById('wmo-climate-note')
    };

    const mslPanelEl = document.getElementById('msl-assessment-panel');
    const riverDrainagePanelEl = document.getElementById('river-drainage-panel');
    const icsStripEl = document.getElementById('ics-escalation-strip');
    const icsCommandPanelEl = document.getElementById('ics-command-panel');
    const citizenPanelEl = document.getElementById('citizen-emergency-panel');
    const aepHintEl = document.getElementById('aep-hint-line');
    let lastSimState = null;
    let lastMslAssessment = null;
    let opsState = loadIcsOpsState(specData);
    let activeReportType = 'sitrep';
    let selectedCitizenMoo = 1;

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

    function computeAndRenderIcs(shouldUpdateMap = false) {
      if (!lastSimState) return;
      const floodLevelMsl = Number(inputs.floodMsl.value);
      const escalation = evaluateWorstSignalEscalation({
        rain24hMm: lastSimState.rainfall.rain24hMm,
        canalCapacities: lastSimState.canalCapacities,
        reservoirStatusLevel: opsState.reservoir_status_level,
        waterLevelMsl: floodLevelMsl
      });
      const icsState = { escalation, opsState, specData };

      if (shouldUpdateMap) {
        gisMap.setData(grid, lastSimState, lastMslAssessment, icsState);
      }

      renderAepBadgeHint(aepHintEl, Number(inputs.returnPeriod.value));
      renderIcsEscalationStrip(icsStripEl, {
        escalation,
        opsState,
        specData,
        returnPeriodYears: Number(inputs.returnPeriod.value),
        onReservoirChange: (newLvl) => {
          opsState = { ...opsState, reservoir_status_level: newLvl };
          saveIcsOpsState(opsState);
          computeAndRenderIcs(true);
        }
      });
      renderIcsCommandPanel(icsCommandPanelEl, {
        escalation,
        opsState,
        specData,
        matrixData,
        simState: lastSimState,
        rain24hMm: lastSimState.rainfall.rain24hMm,
        waterLevelMsl: floodLevelMsl,
        activeReportType,
        onOpsStateChange: (nextOps) => {
          opsState = nextOps;
          saveIcsOpsState(opsState);
          computeAndRenderIcs(true);
        },
        onResetOpsState: () => {
          opsState = resetIcsOpsState(specData);
          actionCenter.clearChecked();
          computeAndRenderIcs(true);
        },
        onFocusLocation: (lat, lon, zoom, label) => {
          gisMap.focusCoordinates(lat, lon, zoom, label);
        },
        onSwitchReportType: (repType) => {
          activeReportType = repType;
          computeAndRenderIcs(false);
        }
      });
      renderCitizenEmergencyView(citizenPanelEl, {
        escalation,
        specData,
        opsState,
        simState: lastSimState,
        mslAssessment: lastMslAssessment,
        selectedMoo: selectedCitizenMoo,
        onSelectMoo: (moo) => {
          selectedCitizenMoo = moo;
          computeAndRenderIcs(false);
        }
      });
      actionCenter.render(lastSimState.rainfall.ews, escalation);
    }

    function updateMslOnly() {
      const floodLevelMsl = Number(inputs.floodMsl.value);
      valueLabels.floodMsl.textContent = `${floodLevelMsl.toFixed(1)} ม.รทก. (m MSL)`;
      lastMslAssessment = assessInundationByMsl(grid, tasitParams, demData, boundaryGeoJson, floodLevelMsl);
      renderMslAssessmentPanel(mslPanelEl, lastMslAssessment, demData);
      computeAndRenderIcs(true);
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

      lastSimState = evaluateScenario(grid, tasitParams, simParams, demData, boundaryGeoJson, drainageData, canalModelData, canalCondition, waterwaysGeoJson, true);
      const floodLevelMsl = Number(inputs.floodMsl.value);
      valueLabels.floodMsl.textContent = `${floodLevelMsl.toFixed(1)} ม.รทก. (m MSL)`;
      lastMslAssessment = assessInundationByMsl(grid, tasitParams, demData, boundaryGeoJson, floodLevelMsl);
      const allFiveTiers = evaluateAllFiveRainfallTiers(drainageData, simParams);

      renderSimulationOutputs(outputEls, lastSimState, baselineState, tasitParams);
      renderMslAssessmentPanel(mslPanelEl, lastMslAssessment, demData);
      renderRiverAndDrainagePanel(
        riverDrainagePanelEl,
        drainageData,
        lastSimState.drainageBalance,
        allFiveTiers,
        canalModelData,
        lastSimState.canalCapacities
      );
      computeAndRenderIcs(true);
    }

    inputs.scenarioMode.addEventListener('change', () => {
      applyScenarioTemplate(inputs.scenarioMode.value);
      runSimulation();
    });

    inputs.floodMsl.addEventListener('input', updateMslOnly);
    inputs.floodMsl.addEventListener('change', updateMslOnly);

    document.querySelectorAll('[data-msl-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inputs.floodMsl.value = btn.getAttribute('data-msl-preset');
        updateMslOnly();
      });
    });

    // ปุ่มเลือกเร็วทดสอบปริมาณฝน 5 ระดับ (TMD / ศภช.)
    document.querySelectorAll('[data-rain-tier-mm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mm = btn.getAttribute('data-rain-tier-mm');
        inputs.customRainToggle.checked = true;
        inputs.customRain24h.disabled = false;
        inputs.customRain24h.value = mm;
        document.querySelectorAll('[data-rain-tier-mm]').forEach((b) => b.classList.toggle('active-preset', b === btn));
        runSimulation();
      });
    });

    Object.entries(inputs).forEach(([key, el]) => {
      if (key === 'scenarioMode' || key === 'floodMsl') return;
      el.addEventListener('input', () => {
        inputs.customRain24h.disabled = !inputs.customRainToggle.checked;
        runSimulation();
      });
      el.addEventListener('change', runSimulation);
    });

    document.getElementById('input-basemap').addEventListener('change', (e) => {
      gisMap.setBasemap(e.target.value);
    });

    document.querySelectorAll('[data-layer]').forEach((cb) => {
      cb.addEventListener('change', () => {
        gisMap.setLayerVisible(cb.getAttribute('data-layer'), cb.checked);
      });
    });

    document.getElementById('btn-zoom-in').addEventListener('click', () => gisMap.zoomBy(1.2));
    document.getElementById('btn-zoom-out').addEventListener('click', () => gisMap.zoomBy(0.83));
    document.getElementById('btn-zoom-reset').addEventListener('click', () => gisMap.resetView());

    if (riverDrainagePanelEl) {
      riverDrainagePanelEl.addEventListener('click', (e) => {
        const condBtn = e.target.closest('[data-canal-condition]');
        if (condBtn) {
          canalCondition = condBtn.getAttribute('data-canal-condition') === 'clean' ? 'clean' : 'silted';
          runSimulation();
          return;
        }

        const canalBtn = e.target.closest('[data-focus-canal]');
        if (canalBtn) {
          const canalId = canalBtn.getAttribute('data-focus-canal');
          const canalObj = (lastSimState?.canalCapacities?.canals || []).find((c) => c.id === canalId);
          if (!canalObj) return;
          gisMap.focusCanalOverflow(canalObj);
          const overflowCb = document.querySelector('input[data-layer="canal_overflow_zones"]');
          if (overflowCb) overflowCb.checked = true;
          const osmCb = document.querySelector('input[data-layer="osm_waterways"]');
          if (osmCb && canalObj.osm_way_ids?.length > 0) osmCb.checked = true;
          return;
        }

        const btn = e.target.closest('[data-focus-water]');
        if (!btn) return;
        const catalogId = btn.getAttribute('data-focus-water');
        const item = (drainageData.tasit_water_catalog || []).find((c) => c.id === catalogId);
        if (!item) return;
        gisMap.focusWaterCatalogItem(item);
        const osmCb = document.querySelector('input[data-layer="osm_waterways"]');
        if (osmCb && item.has_osm_geometry) osmCb.checked = true;
      });
    }

    const workspaceEl = document.getElementById('workspace-main');
    const expandBtn = document.getElementById('btn-expand-map');
    if (expandBtn && workspaceEl) {
      expandBtn.addEventListener('click', () => {
        const expanded = workspaceEl.classList.toggle('map-expanded');
        expandBtn.classList.toggle('active-expand', expanded);
        expandBtn.textContent = expanded ? '✕ ย่อกลับ' : '⛶ ขยายแผนที่';
        setTimeout(() => {
          if (gisMap.map) {
            gisMap.map.invalidateSize({ animate: false });
            gisMap.resetView();
          }
        }, 60);
      });
    }

    function switchRightTab(tabId) {
      document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-tab') === tabId));
      document.getElementById('tab-river-drainage').style.display = tabId === 'river-drainage' ? 'block' : 'none';
      document.getElementById('tab-ics-command').style.display = tabId === 'ics-command' ? 'block' : 'none';
      document.getElementById('tab-msl-inundation').style.display = tabId === 'msl-inundation' ? 'block' : 'none';
      document.getElementById('tab-risk-action').style.display = tabId === 'risk-action' ? 'block' : 'none';
      document.getElementById('tab-governance').style.display = tabId === 'governance' ? 'block' : 'none';
    }

    let lastOfficialTab = 'river-drainage';
    document.querySelectorAll('[data-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const role = btn.getAttribute('data-role');
        document.querySelectorAll('[data-role]').forEach((b) => b.classList.toggle('active', b === btn));
        const isCitizen = role === 'citizen';
        document.body.classList.toggle('citizen-mode', isCitizen);
        actionCenter.setRole(role);
        if (isCitizen) {
          switchRightTab('risk-action');
        } else {
          switchRightTab(lastOfficialTab);
        }
        setTimeout(() => {
          if (gisMap.map) gisMap.map.invalidateSize({ animate: false });
        }, 60);
      });
    });

    document.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tabId = btn.getAttribute('data-tab');
        lastOfficialTab = tabId;
        switchRightTab(tabId);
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
