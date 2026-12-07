/**
 * dataLoader.js
 * ตัวโหลดไฟล์ข้อมูล GeoJSON/JSON ด้วย relative path (./data/...) สำหรับทุกหน้า
 */

export async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`ไม่สามารถโหลด ${path} (HTTP ${res.status})`);
  return res.json();
}

export async function loadCoreMapDatasets() {
  const [tasitParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData, icsSpecData] = await Promise.all([
    loadJson('./data/tasit_parameters.json'),
    loadJson('./data/tasit_dem_elevation.json'),
    loadJson('./data/tasit_boundary.geojson'),
    loadJson('./data/tasit_waterways.geojson'),
    loadJson('./data/canal_capacity_model.json'),
    loadJson('./data/ics_system_spec.json')
  ]);
  return { tasitParams, demData, boundaryGeoJson, waterwaysGeoJson, canalModelData, icsSpecData };
}
