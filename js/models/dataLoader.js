/**
 * dataLoader.js
 * ตัวโหลดไฟล์ข้อมูล GeoJSON/JSON ด้วย relative path (./data/...) สำหรับทุกหน้า
 * พร้อมกรองคำเฉพาะหน่วยงาน ("อบต.ตาสิทธิ์" -> คำกลางพื้นที่ศึกษา) ก่อนนำไปแสดงผล
 */

export function sanitizeDisplayText(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/กอปภ\.\s*อบต\.\s*ตาสิทธิ์/g, 'กอปภ.พื้นที่ศึกษา')
    .replace(/\(กอปภ\.\s*อบต\.\)/g, '(กอปภ.พื้นที่)')
    .replace(/สำนักงาน\s*อบต\.\s*ตาสิทธิ์/g, 'ศูนย์ประสานงานพื้นที่ ต.ตาสิทธิ์')
    .replace(/นายก\s*อบต\./g, 'ผู้อำนวยการท้องถิ่น')
    .replace(/อบต\.\s*ตาสิทธิ์/g, 'พื้นที่ศึกษา ต.ตาสิทธิ์')
    .replace(/อบต\./g, 'หน่วยงานท้องถิ่น');
}

function sanitizeJsonStrings(node) {
  if (typeof node === 'string') return sanitizeDisplayText(node);
  if (Array.isArray(node)) return node.map(sanitizeJsonStrings);
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      out[k] = sanitizeJsonStrings(v);
    }
    return out;
  }
  return node;
}

export async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`ไม่สามารถโหลด ${path} (HTTP ${res.status})`);
  const data = await res.json();
  return sanitizeJsonStrings(data);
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
