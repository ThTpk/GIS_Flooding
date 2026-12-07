/**
 * mslFloodApp.js
 * ตัวควบคุมหน้า msl-flood.html: ประเมินพื้นที่น้ำท่วมตามระดับน้ำทะเลปานกลาง (ม.รทก. / m MSL)
 */

import { loadCoreMapDatasets } from './models/dataLoader.js?v=20261207b';
import { buildSpatialGrid } from './models/overland2d.js';
import { assessInundationByMsl } from './models/inundationMsl.js';
import { SplitFloodMap } from './ui/gisMap.js?v=20261207b';
import { renderMslAssessmentPanel } from './ui/simulationPanel.js?v=20261207b';

async function initMslFloodApp() {
  const bannerEl = document.getElementById('data-status-banner');
  try {
    const { tasitParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData } = await loadCoreMapDatasets();
    const grid = buildSpatialGrid(tasitParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData);

    const mslFloodMap = new SplitFloodMap({
      containerEl: document.getElementById('map-msl-flood'),
      mode: 'msl_flood',
      tasitParams,
      boundaryGeoJson,
      waterwaysGeoJson,
      grid
    });

    const sliderEl = document.getElementById('input-flood-msl');
    const valEl = document.getElementById('val-flood-msl');
    const statsBarEl = document.getElementById('msl-flood-stats-bar');
    const panelEl = document.getElementById('msl-assessment-panel');
    const riskBadgeEl = document.getElementById('msl-risk-badge');

    function updateMsl() {
      const hMsl = Number(sliderEl.value);
      valEl.textContent = `${hMsl.toFixed(1)} ม.รทก. (m MSL)`;

      const assessment = assessInundationByMsl(grid, tasitParams, demData, boundaryGeoJson, hMsl);
      mslFloodMap.setData(grid, null, assessment);
      renderMslAssessmentPanel(panelEl, assessment, demData);

      const floodedPts = (assessment.verifiedAssessment || [])
        .filter((a) => a.category !== 'reservoir' && a.category !== 'administration_neighbor' && a.isFlooded)
        .map((a) => `${a.name_th.split(' (')[0]} (${a.depthM.toFixed(1)} ม.)`);
      const ptsSummary = floodedPts.length > 0 ? floodedPts.join(', ') : 'ทุกจุดอ้างอิง ม.1–ม.4 / อบต. พ้นน้ำ';

      if (statsBarEl) {
        statsBarEl.innerHTML = `
          <span><strong>ระดับน้ำตั้งไว้:</strong> <strong style="color:#1d4ed8">${hMsl.toFixed(1)} ม.รทก.</strong></span>
          <span><strong>พื้นที่ต่ำกว่าระดับน้ำ:</strong> <strong>${assessment.estimatedFloodedSqkm.toFixed(2)} ตร.กม.</strong> (${assessment.floodedPct.toFixed(1)}% ของ 63.70 ตร.กม.)</span>
          <span><strong>จุดกระทบ:</strong> ${ptsSummary}</span>
        `;
      }
      if (riskBadgeEl) {
        riskBadgeEl.textContent = `${hMsl.toFixed(1)} ม.รทก. | ท่วม ${assessment.estimatedFloodedSqkm.toFixed(1)} ตร.กม.`;
        riskBadgeEl.style.background = hMsl >= 80 ? '#dc2626' : (hMsl >= 72 ? '#ea580c' : (hMsl >= 65 ? '#ca8a04' : '#16a34a'));
      }

      document.querySelectorAll('[data-msl-preset]').forEach((btn) => {
        btn.classList.toggle('active-preset', Number(btn.getAttribute('data-msl-preset')) === hMsl);
      });
    }

    sliderEl.addEventListener('input', updateMsl);
    sliderEl.addEventListener('change', updateMsl);

    document.querySelectorAll('[data-msl-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sliderEl.value = btn.getAttribute('data-msl-preset');
        updateMsl();
      });
    });

    document.getElementById('input-basemap')?.addEventListener('change', (e) => {
      mslFloodMap.setBasemap(e.target.value);
    });

    document.getElementById('btn-map-reset')?.addEventListener('click', () => {
      if (mslFloodMap.boundaryBounds && mslFloodMap.map) {
        mslFloodMap.map.fitBounds(mslFloodMap.boundaryBounds, { padding: [18, 18] });
      }
    });

    updateMsl();
  } catch (err) {
    console.error(err);
    if (bannerEl) {
      bannerEl.className = 'status-banner error';
      bannerEl.innerHTML = `<strong>ไม่สามารถโหลดข้อมูลระดับความสูง DEM ได้:</strong> ${err.message}`;
    }
  }
}

initMslFloodApp();
