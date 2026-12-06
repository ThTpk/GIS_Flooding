# ระบบ GIS และแบบจำลองทางคณิตศาสตร์วิเคราะห์จุดเสี่ยงน้ำท่วม–คาดการณ์การไหลของน้ำ (อบต.ตาสิทธิ์)
**Ta Sit SAO Web GIS & Flood Risk Mathematical Modeling System (Pluak Daeng, Rayong, Thailand)**

[![GitHub Repository](https://img.shields.io/badge/GitHub-ThTpk%2FGIS__Flooding-0369a1)](https://github.com/ThTpk/GIS_Flooding)

เว็บแอปพลิเคชันระบบสารสนเทศภูมิศาสตร์ (GIS) และแบบจำลองคณิตศาสตร์เชิงโต้ตอบสำหรับพื้นที่ **องค์การบริหารส่วนตำบลตาสิทธิ์ (อบต.ตาสิทธิ์)** อำเภอปลวกแดง จังหวัดระยอง (ม.1 บ้านคลองกรำ, ม.2 บ้านเขาระฆัง, ม.3 บ้านหนองค้างคาว นอกเขต ทต.จอมพลเจ้าพระยา, ม.4 บ้านเนินสำราญ; ประชากร ~10,116 คน อ้างอิง `rayongtouristpolice.com`) ในเขตลุ่มน้ำชายฝั่งทะเลตะวันออก

---

## 1. ขอบเขตระบบและแบบจำลองทางคณิตศาสตร์ (Mathematical Models & Inline Sources)

- **แผนที่ GIS จริงพื้นที่ อบต.ตาสิทธิ์ (`js/ui/gisMap.js` & Leaflet):**
  - แสดงแผนที่จริงของ ต.ตาสิทธิ์ อ.ปลวกแดง จ.ระยอง ผ่าน **OpenStreetMap / Esri World Imagery (ดาวเทียม) / OpenTopoMap**
  - **เส้น Polyline แนวเขตจริง อบต.ตาสิทธิ์ (`tasit_boundary.geojson`):** แนวเขต ต.ตาสิทธิ์ รหัส DOPA `210602` (`GeoThai/boundaries`, พื้นที่อ้างอิง `63.70 ตร.กม.` จาก `chingchai/OpenGISData-Thailand`, ครอบคลุมพื้นที่นอกเขต ทต.จอมพลเจ้าพระยา)
  - **Layer ความสูงพื้นที่จากระดับน้ำทะเลปานกลาง (DEM m MSL, เปิด-ปิดได้):** ใช้ข้อมูลความสูงจริง **Copernicus DEM GLO-90** (`data/tasit_dem_elevation.json`, กริด `24x25` ช่วง **24–200 ม.รทก.**) แสดงผลแบบ **Smooth Bilinear Interpolated Raster (`L.imageOverlay`) ตัดขอบตามแนวเขต ต.ตาสิทธิ์ จริง** (ไม่แสดงเป็นช่องตารางสี่เหลี่ยม) พร้อม **เส้นชั้นความสูง Contour Lines** ทุก 10 ม.รทก.
  - **ตัวประเมินพื้นที่น้ำท่วมตามระดับน้ำทะเลปานกลาง (`js/models/inundationMsl.js`):** ปรับระดับน้ำ $H_{flood}$ (40–120 ม.รทก.) เพื่อประเมินสัดส่วนพื้นที่ภายในแนวเขต ต.ตาสิทธิ์ (ตร.กม. / %), แสดงผืนน้ำท่วม + เส้นขอบน้ำท่วม (Flood Shoreline), และจุด/หมู่บ้านที่จะท่วมทันที (ม.1 บ้านคลองกรำ 64 ม.รทก., ม.4 บ้านเนินสำราญ 71 ม.รทก., สำนักงาน อบต.ตาสิทธิ์ 77 ม.รทก., ทต.จอมพลเจ้าพระยา 79 ม.รทก., ม.3 บ้านหนองค้างคาว 82 ม.รทก., ม.2 บ้านเขาระฆัง 85 ม.รทก., สำนักสงฆ์ภูระฆัง 111 ม.รทก.)
  - แสดงพิกัดอ้างอิงจริง **9 จุด (EPSG:4326)** พร้อมแสดงฟิลด์ `source` ใน Feature Inspector และตารางอ้างอิง:
    - สำนักงาน อบต.ตาสิทธิ์ (`yellowpages.co.th / GPS ท้องถิ่น`)
    - ม.1 บ้านคลองกรำ (`watthaifinder.com / แผนที่ GPS`)
    - ม.2 บ้านเขาระฆัง (`noplink.com`), สำนักสงฆ์ภูระฆัง ม.2 (`GPS ท้องถิ่น`)
    - ม.3 บ้านหนองค้างคาว (`moph.go.th / healthserv.net`), ทต.จอมพลเจ้าพระยา (`Wikipedia`)
    - ม.4 บ้านเนินสำราญ (`noplink.com`)
    - อ่างเก็บน้ำหนองปลาไหล — ความจุ 163.75 / 205.85 MCM, รับน้ำ 408 ตร.กม. (`กรมชลประทาน rid.go.th / ONWR`)
    - อ่างเก็บน้ำดอกกราย — ความจุ 79.41 / 82.0 MCM, Spillway 340 m³/s, รับน้ำ 291 ตร.กม. (`กรมชลประทาน rid.go.th / อบจ.ระยอง`)
  - แสดงแนวคลองปลวกแดง–คลองกรำ และ ทล.3138 (`Demo / Schematic Geometry`), ทิศทางไหล **D8**, ดัชนี **TWI**, และแผนที่ **FSI 5 ระดับ**
- **โครงข่ายแม่น้ำ การระบายน้ำ 4 โซน และสารบัญคลอง ต.ตาสิทธิ์ (`js/models/drainageModel.js`, `tasit_waterways.geojson`, `drainage_rainfall_tiers.json`):**
  - แสดงโครงข่ายลำน้ำ ฝาย/ทำนบ บ่อหน่วงน้ำ และอ่างเก็บน้ำจริง **79 features** จาก **OpenStreetMap Overpass API** พร้อมป้ายชื่อบนแผนที่ และคลิกตรวจดู `way/<osm_id>` กับบริบทจริง
  - **สารบัญคลอง ลำน้ำ และแหล่งน้ำใน ต.ตาสิทธิ์ (`tasit_water_catalog`, 11 รายการ) พร้อมปุ่ม "🔍 ดูบนแผนที่":**
    - **คลองระเวิง (Khlong Rawing):** ลำน้ำสายหลัก ต.ตาสิทธิ์ (`dwr.go.th`, `alro.go.th` กฎกระทรวงฯ 2565, `ocs.go.th`, `lawplayer.com`, OSM `way/528387717`, `way/528386952`)
    - **คลองกรำ / คลองกร่ำ (Khlong Kram):** ลำน้ำสำคัญ ม.1 (`dwr.go.th`, `opsmoac.go.th`, จุดอ้างอิงซอยคลองกรำ 8 และวัดคลองกรำ)
    - **คลองภูไทร (Khlong Phu Sai)** และ **คลองหินลอย:** ยืนยันชื่อจากกฎกระทรวงเขตคุ้มครองสิ่งแวดล้อม อ.ปลวกแดง พ.ศ. 2565 (`alro.go.th`, `cdd.go.th`, `rayong-pao.go.th` — รอสำรวจแนวเส้น GNSS/RTK)
    - **คลองปลวกแดง** (`lddservice.org`), **คลองใหญ่** (`way/27838590`, `way/695513809`), **คลองซากเจ้าเดี่ยว** (`way/1055271781`, `way/1055275821`), **คลองหนองกรับ** (`way/1498997895`), **กลุ่มบ่อหน่วงน้ำ ม.3 (6 บ่อ)**, **ฝาย/ทำนบน้ำ ต.ตาสิทธิ์ (3 จุด)** และ **อ่างเก็บน้ำ 3 แห่ง** (หนองปลาไหล, คลองใหญ่ 45.47 MCM, ดอกกราย)
  - **แบบจำลองความจุรายคลอง 8 คลอง & จุดเสี่ยงคลองล้นตลิ่ง (`js/models/canalCapacityModel.js`, `data/canal_capacity_model.json`):**
    - ใช้ความยาว `L` และความลาดชัน `S` จริงจาก **OSM + Copernicus DEM GLO-90** (6 คลอง; คลองภูไทรและคลองปลวกแดงติดป้าย `Demo Geometry`) ร่วมกับหน้าตัดสี่เหลี่ยมคางหมูสาธิต (**`Demo Cross-Section`**)
    - เชื่อมโยงข้อมูลความจุ/ระบายน้ำจริงจากกรมชลประทาน (**สถานี RID `Z.62` คลองใหญ่ บ้านค่าย** `153.00 ลบ.ม./วินาที` ที่ `6.85 ม.รทก.` จาก `rid.go.th`/`hydro-8.com`, **อ่างฯ ดอกกราย** `56.38 ลบ.ม./วิ` จาก `dailynews.co.th`/`ch7.com`, **อ่างฯ คลองใหญ่** สูบผัน `9.0 ลบ.ม./วิ` จาก `khaosod.co.th`)
    - คำนวณเรียลไทม์ตามปริมาณฝน 24 ชม., AMC I–III, สภาพ **คลองสะอาด (ขุดลอก)** vs **คลองตื้นเขิน (สิ่งกีดขวาง)**, กำลังสูบ, และ SuDS พร้อม Layer **`จุดเสี่ยงคลองล้นตลิ่ง (ตามปริมาณฝน)`** (12 พื้นที่ล้น, เขียว <80% / ส้ม 80–100% / แดง >100%), ปรับสีเส้นคลอง OSM 6 คลอง, ตารางเมทริกซ์ฝน `10 / 35 / 65 / 90 / 120 / 150 มม.` และปุ่ม **`🔍 ดูจุดล้น`**
  - คำนวณสมดุลการระบายน้ำ ($Q_{in}$, $Q_{cap,eff}$, Load Ratio $L_R$, $V_{overflow}$, $h_{flood}$, เวลาระบายน้ำ $T_{drain}$) พร้อมปุ่มเลือกเร็ว **ปริมาณฝน 5 ระดับ (5, 25, 65, 120, 180 มม./24 ชม.)** ตามเกณฑ์ **กรมอุตุนิยมวิทยา (TMD)** และ **ศภช.** และตารางเปรียบเทียบครบทั้ง 5 ระดับฝน
- **แบบจำลองอุทกวิทยา–ชลศาสตร์ (`js/models/hydrology.js`, `overland2d.js`, `ahpRisk.js`):**
  - **GIS-MCDA / AHP (7 ปัจจัย, CR = 0.01136 < 0.10):** Saaty (1980), Kazakis et al. (2015), Danumah et al. (2016), Vojtek & Vojteková (2019), Pattanasri & Srivanit (2022)
  - **SCS-CN Runoff & AMC I/II/III:** USDA-NRCS Technical Release 55 (TR-55, 1986)
  - **Rational Method & Kirpich $T_c$:** Chow, Maidment & Mays (1988) และแนวทางกรมทางหลวง/กรมโยธาธิการและผังเมือง
  - **Manning's Equation (หน้าตัดสี่เหลี่ยมคางหมู/ท่ออุดตัน):** Chow, V. T. (1959) *Open-Channel Hydraulics*
  - **สถิติฝนระยอง & สมการ IDF:** WMO / กรมอุตุนิยมวิทยา (1991–2020: เฉลี่ย 1,406.7 มม./ปี), Araveeporn (2024) *Journal of KMUTNB*, และรูปสมการ IDF สถานี Z.4/Z.15 อ.ปลวกแดง (กรมชลประทาน — สัมประสิทธิ์เป็นค่าสาธิตภาคตะวันออก)
  - **5 สถานการณ์จำลอง (ข้อ 6.1) & Calibration:** กรอบวิธีการศึกษา สจล. ปรับใช้กับ อบต.ตาสิทธิ์ (`S1` Baseline, `S2` ฝนออกแบบ 2–100 ปี, `S3` น้ำปลายทางสูง Tailwater, `S4` ระบบขัดข้อง, `S5` มาตรการผสมผสาน SuDS/แก้มลิง/แก้คอขวด/เพิ่มสูบ) พร้อมเทียบ Delta กับสถานการณ์ฐาน, ช่วงความไม่แน่นอน (`CN ± 5`, `n ± 15%`), และเกณฑ์ Calibration (`NSE`, `R²`, `PBIAS`, `RMSE`) ตาม Moriasi et al. (2007)
- **แบบจำลองน้ำท่วม 2D เชิงเวลา ความเข้มฝน × เวลา (`P = I × t`) — Phase 6 (`hydrology.js`, `canalCapacityModel.js`, `overland2d.js`, `gisMap.js`, `simulationPanel.js`):**
  - **โหมดกำหนดสถานการณ์ฝนโดยตรง (`rate_duration` เป็นค่าเริ่มต้น, สลับกลับ `IDF ตามรอบปี` ได้):** สไลเดอร์ความเข้มฝน **I (5–120 มม./ชม.)** พร้อม Preset (`10 / 25 / 50 / 80`) และระยะเวลาฝนตก **t (0.5–24 ชม.)** พร้อม Preset (`1 / 2 / 3 / 6 / 12`) แสดงสมการเรียลไทม์ `P = I × t` และเชื่อม `t` เข้ากับระยะเวลาไหลถึงจุดรวมน้ำของคลอง (`Tc`) เพื่อประเมินการสะสมน้ำบ่าผิวดิน D8 + Volume-Spread และน้ำล้นตลิ่ง
  - **แผนที่หลัก (`#gis-map`) & การแยกแผนที่เปรียบเทียบอิสระ 2 ชุด (`SplitFloodMap`):**
    - **แผนที่หลัก `#gis-map` เปิดเริ่มต้นเพียง 3 ชั้นข้อมูล:** `boundary_tasit` (แนวเขต อบต.ตาสิทธิ์ DOPA 210602), `osm_waterways` (ลำน้ำ/อ่างฯ จริง OSM 79 รายการ) และ `dem_elevation_msl` (ความสูง Copernicus DEM + Contour ม.รทก.) ส่วนชั้นข้อมูลอื่นทั้งหมดเริ่มเป็นปิด (`unchecked`) และติ๊กเปิดเพิ่มได้ทุกเมื่อ
    - **แผนที่แยก A (`#map-model-flood`):** แสดงพื้นที่น้ำท่วมจากแบบจำลอง (`dynamic_rain_flood` แบบ Smooth `L.imageOverlay` + เส้นขอบความลึก `0.10 ม.` + จุดคลองล้นตลิ่ง) พร้อมแถบสรุปค่าเรียลไทม์ (`P = I × t`, พื้นที่ท่วม ตร.กม./%, ความลึกสูงสุด ซม., จำนวนคลองล้น) และซิงก์การซูม/โฟกัสอัตโนมัติ
    - **แผนที่แยก B (`#map-msl-flood`):** แสดงพื้นที่น้ำท่วมตามระดับน้ำทะเล (`inundation_msl` แบบ Smooth `L.imageOverlay` + Shoreline Contour + จุดอ้างอิงจริง อบต./ม.1–ม.4) พร้อมย้ายชุดควบคุมระดับน้ำ ม.รทก. (`40–120 ม.รทก.` + Preset `50/65/72/80/88 ม.`) และแถบสรุปค่าเรียลไทม์มาไว้บนแผนที่ชุดนี้โดยตรง
  - **แท็บแรก `จำลอง ฝน×เวลา`:** สรุปพื้นที่ท่วม (`>=10 ซม.` และ `>=30 ซม.` เป็น ตร.กม. / % ของเขต DOPA 63.70 ตร.กม.), ความลึกสูงสุด/เฉลี่ย, รายการพื้นที่กระทบ (หมู่บ้าน ม.1–ม.4, คลองล้นตลิ่ง, ถนนหลัก 5 สาย) พร้อมปุ่ม **`🔍 ซูมดูบริเวณนี้`**, ป้ายความโปร่งใส **`แบบจำลอง D8 + Volume-Spread เบื้องต้น (รอสอบเทียบภาคสนาม/GISTDA)`** และ **เมทริกซ์ 5×5 (`I ∈ {15, 30, 50, 75, 100} × t ∈ {1, 2, 3, 6, 12}`)** แบบคลิกเปลี่ยนสถานการณ์ทันที
- **ศูนย์บริหารจัดการน้ำท่วม 3 ระยะ & ระบบบัญชาการเหตุการณ์ ICS (Phase 5 — `js/models/icsEscalation.js`, `js/ui/icsCommandPanel.js`, `js/ui/citizenEmergencyView.js`):**
  - **Worst-Signal Escalation Dashboard (4 สัญญาณพร้อมกัน):** ประเมินระดับเหตุการณ์ `0–3` (`ปกติ / เฝ้าระวัง / แจ้งเตือน-เปิด กอปภ. / วิกฤต-อพยพ`) ตาม **พ.ร.บ. ปภ. 2550** จาก (1) ฝน 24 ชม. (2) Load Ratio คลอง 8 สาย (3) สถานะอ่างฯ/น้ำหนุนปลายทางและสถานี `Z.62` (4) ระดับน้ำ ม.รทก. พร้อมระบุสัญญาณจุดชนวนหลัก, คำอธิบาย **AEP = 1/T**, ข้อควรระวัง 5 ประการ และลิงก์ตรวจเทียบข้อมูลสด 6 แหล่ง (`GISTDA Flood`, `ThaiWater`, `TMD`, `RID Water`, `Big Data SWOC`, `DOH HDMS`)
  - **4 Operational ICS Layers (`gisMap.js`):** ศูนย์บัญชาการ กอปภ.อบต.ตาสิทธิ์ (`77 ม.รทก.` + แจ้งเตือนย้ายขึ้นชั้น 2/จุดสูงเมื่อน้ำ `>= 75.5 ม.`), จุดพื้นที่สูงรอรับรองเป็นศูนย์พักพิง (`82–111 ม.รทก.` ติดป้าย `รอตรวจรับรองหน้างาน` จนกว่าจะติ๊กเกณฑ์ 5 ข้อ), จุดตัดถนน 5 สาย (`OPEN / CAUTION_SMALL_CARS / DETOUR_CLOSED`), และจุดวางกำลังเครื่องสูบน้ำ–กระสอบทรายที่แก้ไขยอดจริงได้
  - **แท็บ "บัญชาการ ICS" & รายงานอัตโนมัติ:** Checklist 6 บทบาท ICS และ 3 ระยะ (`localStorage` `tasit_ics_ops_state_v1`), SOP 5 จุดเสี่ยง, ตัวจัดการทรัพยากร/ศูนย์พักพิง + Export/Import JSON Snapshot, เครื่องมือสร้าง **SitRep**, **คำขอ CBS (1784)**, **ประกาศประชาชน ม.1–ม.4**, และทำเนียบสายด่วน 11 หน่วยงาน
  - **โหมด "ประชาชน" (`citizenEmergencyView.js`):** ซ่อนค่าคำนวณทางเทคนิค แสดงการ์ด 4 คำถามเข้าใจง่าย (ความปลอดภัย ม.1–ม.4, ถนนควรเลี่ยง, จุดอพยพเฉพาะจุดที่รับรองแล้วหรือคำแนะนำจุดสูง ม.2, และปุ่มโทรออก `038-010-812`, `1784`, `1669`, `1586`, `1129`)
  - เชื่อมโยงเกณฑ์เตือนภัย **ศภช./สสน.** (`60–89.9` เฝ้าระวัง / `90–150` แจ้งเตือน / `>150` มม./24 ชม. วิกฤต CBS — `https://www.thaiwater.net`), **พ.ร.บ. ป้องกันและบรรเทาสาธารณภัย พ.ศ. 2550**, **แผน ปภ.แห่งชาติ พ.ศ. 2564–2570**, **กรมทางหลวง HDMS (`https://hdms.doh.go.th`)**, **กรมชลประทาน (`https://www.rid.go.th`)**

---

## 2. ความโปร่งใสและข้อจำกัดของข้อมูล (Data Transparency & Limitations)

- **ข้อมูลอ้างอิงจริง:** พิกัด 9 จุดอ้างอิง, ความจุอ่างฯ หนองปลาไหล–ดอกกราย, สถิติฝน WMO ระยอง 1991–2020, ตาราง CN (USDA TR-55), Manning's $n$ (Chow 1959) และเกณฑ์เตือนภัย ศภช.
- **ข้อมูลสาธิต/สมมติฐาน (`is_demo_parameter` / `is_demo_geometry`):** แนวเส้นคลองสังเขป, ลุ่มน้ำย่อยสาธิต 4 โซน, DEM สังเขป และสัมประสิทธิ์ Sherman IDF ทดลอง เป็นค่าสาธิตตามวรรณกรรมเพื่อใช้ทดสอบระบบจนกว่าจะมีการสำรวจ **GNSS/RTK**, หน้าตัดคลอง/ท่อจริง และขอตาราง IDF ทางการของสถานี Z.4/Z.15 อ.ปลวกแดง จากกรมชลประทาน
- **ข้อกำหนดสำคัญ:** *ห้ามใช้ผลจำลองจากเว็บแอปพลิเคชันแทนการสำรวจและตรวจสอบภาคสนามจริง*

---

## 3. โครงสร้างไฟล์ (Repository Structure)

```text
.
├── index.html                  # หน้าเว็บหลัก (GitHub Pages Root Entry)
├── .nojekyll                   # ป้องกัน Jekyll processing บน GitHub Pages
├── ARCHITECTURE_AND_UI.md      # เอกสารสถาปัตยกรรมระบบและสูตรคำนวณ
├── README.md                   # เอกสารแนะนำโครงการและรายการอ้างอิงครบถ้วน
├── css/
│   └── styles.css              # สไตล์หน้าเว็บ
├── data/
│   ├── tasit_parameters.json       # พารามิเตอร์จริง+สาธิตของ อบต.ตาสิทธิ์
│   ├── tasit_dem_elevation.json    # ความสูงพื้นที่จริง 24x25 (Copernicus DEM GLO-90, 24–200 ม.รทก.)
│   ├── tasit_boundary.geojson      # แนวเขตจริง ต.ตาสิทธิ์ (DOPA 210602, GeoThai/boundaries)
│   ├── tasit_waterways.geojson     # โครงข่ายแม่น้ำ ลำคลอง ฝาย บ่อหน่วงน้ำ และอ่างฯ จริง 79 features (OSM Overpass API)
│   ├── drainage_rainfall_tiers.json # ห่วงโซ่แม่น้ำ, 4 โซนระบายน้ำ, เกณฑ์ฝน 5 ระดับ TMD/ศภช.
│   ├── canal_capacity_model.json   # ความจุเต็มตลิ่ง 8 คลอง เกณฑ์ฝนวิกฤต และ 12 พื้นที่ล้นตลิ่ง
│   ├── incident_action_matrix.json # ตารางสั่งการ ICS ระดับ 0–3, Checklist 6 บทบาท, จุดสูง และสายด่วน 11 หน่วยงาน
│   ├── ics_system_spec.json        # สเปก Worst-Signal Escalation, 4 ICS GIS Layers และ Template รายงาน
│   └── action_checklists.json      # เช็กลิสต์บริหารจัดการน้ำท่วม 3 ระยะ
├── js/
│   ├── main.js
│   ├── models/                     # hydrology.js, drainageModel.js, canalCapacityModel.js, icsEscalation.js, overland2d.js, ahpRisk.js, inundationMsl.js
│   └── ui/                         # gisMap.js, simulationPanel.js, actionCenter.js, icsCommandPanel.js, citizenEmergencyView.js
├── emergency/                      # คู่มือ ICS และสเปกบัญชาการเหตุการณ์
│   ├── 01_flood_ics_playbook_tasit.md
│   ├── 02_incident_action_matrix.json
│   ├── 03_ics_information_system_requirements.md
│   └── 03_ics_system_spec.json
└── research/                       # เอกสารงานวิจัยและกรอบแนวทางจาก Agent 1
    ├── 01_flood_management_framework.md
    ├── 02_mathematical_models_and_research.md
    ├── 03_tasit_area_parameters.json
    ├── 04_river_and_drainage_system.md
    ├── 05_drainage_rainfall_tiers.json
    ├── 06_canal_capacity_and_overflow_model.md
    └── 06_canal_capacity_model.json
```

---

## 4. วิธีเปิดใช้งานในเครื่อง (Run Locally) & การเผยแพร่ GitHub Pages

1. เปิดผ่าน Local HTTP Server (ไม่เปิดผ่าน `file://` โดยตรง):
   ```bash
   python -m http.server 8080
   # หรือ npx serve .
   ```
   จากนั้นเปิดเบราว์เซอร์ที่ `http://localhost:8080`
2. **GitHub Pages:** เข้า `https://github.com/ThTpk/GIS_Flooding` → **Settings** → **Pages** → เลือก Branch `main` / `/ (root)` → **Save** เพื่อเผยแพร่ที่ `https://thtpk.github.io/GIS_Flooding/`

---

## 5. รายการอ้างอิงฉบับสมบูรณ์ (Complete References)

### งานวิจัยวิชาการและคู่มือมาตรฐาน (Academic & Technical Standards)
1. Saaty, T. L. (1980). *The Analytic Hierarchy Process*. McGraw-Hill, New York.
2. USDA-NRCS (SCS). (1986). *Urban Hydrology for Small Watersheds*, TR-55. U.S. Department of Agriculture.
3. Chow, V. T. (1959). *Open-Channel Hydraulics*. McGraw-Hill, New York.
4. Chow, V. T., Maidment, D. R., & Mays, L. W. (1988). *Applied Hydrology*. McGraw-Hill, New York.
5. Moriasi, D. N., et al. (2007). Model evaluation guidelines for systematic quantification of accuracy in watershed simulations. *Transactions of the ASABE*, 50(3), 885–900.
6. Kazakis, N., Kougias, I., & Patsialis, T. (2015). Assessment of flood hazard areas at a regional scale using an index-based approach and Analytical Hierarchy Process. *Science of the Total Environment*, 538, 555–563.
7. Danumah, J. H., et al. (2016). Flood risk assessment and mapping in Abidjan district using multi-criteria analysis (AHP) model and geoinformation techniques. *Geoenvironmental Disasters*, 3(1), 10.
8. Vojtek, M., & Vojteková, J. (2019). Flood Susceptibility Mapping on a National Scale in Slovakia Using the Analytical Hierarchy Process. *Water*, 11(2), 364.
9. Araveeporn, A. (2024). A Comparison of Modelling Generalized Extreme Value Distribution of Rainfall Volume in Eastern Thailand Provinces. *The Journal of King Mongkut's University of Technology North Bangkok* (1993–2022 data).
10. Pattanasri, S., & Srivanit, M. (2022). *An Analysis of Sensitive Urban Form Indicators of Flood Susceptible Prediction Based on Machine Learning Model in the Coastal City of Pattaya*. Thammasat University.

### หน่วยงานราชการ กฎหมาย และฐานข้อมูลพื้นที่ (Thai Agencies, Laws & Field Sources)
11. World Meteorological Organization (WMO) / กรมอุตุนิยมวิทยา. ข้อมูลภูมิอากาศปกติ จ.ระยอง พ.ศ. 2534–2563 (1991–2020).
12. กรมชลประทาน (สำนักบริหารจัดการน้ำและอุทกวิทยา / โครงการชลประทานระยอง) และ ONWR / อบจ.ระยอง. โครงการศึกษาความสัมพันธ์ IDF ภาคตะวันออก (สถานี Z.4, Z.15 อ.ปลวกแดง) และข้อมูลอ่างเก็บน้ำหนองปลาไหล–ดอกกราย — [https://www.rid.go.th](https://www.rid.go.th)
13. กรมป้องกันและบรรเทาสาธารณภัย (ปภ.). (2565). *แผนการป้องกันและบรรเทาสาธารณภัยแห่งชาติ พ.ศ. 2564–2570*. กระทรวงมหาดไทย และ *พระราชบัญญัติป้องกันและบรรเทาสาธารณภัย พ.ศ. 2550*.
14. ศูนย์เตือนภัยพิบัติแห่งชาติ (ศภช.) และสถาบันสารสนเทศทรัพยากรน้ำ (สสน.) / สทนช. เกณฑ์ฝนสะสม 24 ชั่วโมง (90 มม. เฝ้าระวัง / >150–200 มม. วิกฤต) และระบบ Cell Broadcast Service — [https://www.thaiwater.net](https://www.thaiwater.net)
15. กรมทางหลวง. ระบบบริหารจัดการภัยพิบัติกรมทางหลวง (HDMS) และทางหลวงหมายเลข 3138 — [https://hdms.doh.go.th](https://hdms.doh.go.th)
16. ฐานข้อมูลพิกัดสถานที่ราชการและหมู่บ้านพื้นที่ ต.ตาสิทธิ์: `yellowpages.co.th` (อบต.ตาสิทธิ์), `watthaifinder.com` (วัดคลองกรำ ม.1), `noplink.com` (ม.2, ม.4), `moph.go.th` / `healthserv.net` (รพ.สต.บ้านหนองค้างคาว ม.3), `Wikipedia` (สำนักงาน ทต.จอมพลเจ้าพระยา) และ `rayongtouristpolice.com` (สถิติประชากร ต.ตาสิทธิ์).
17. แนวเขตตำบลตาสิทธิ์ (รหัส DOPA `210602`) และข้อมูลพื้นที่อ้างอิง `63.70 ตร.กม.`: `GeoThai/boundaries` (`subdistricts.geojson`) และ `chingchai/OpenGISData-Thailand`.
18. ข้อมูลความสูงภูมิประเทศ (24–200 ม.รทก. / `m MSL`): `Copernicus DEM GLO-90` ผ่าน Open-Meteo Elevation API (`https://api.open-meteo.com/v1/elevation`).
19. กรมอุตุนิยมวิทยา (TMD). *เกณฑ์ปริมาณน้ำฝนรายวัน 5 ระดับ (24 ชั่วโมง)* — [https://www.tmd.go.th](https://www.tmd.go.th).
20. แผนป้องกันและบรรเทาสาธารณภัยจังหวัดระยอง. *ลุ่มน้ำสาขาคลองใหญ่–แม่น้ำระยอง (1,630 ตร.กม.)* — [https://www.disaster.go.th](https://www.disaster.go.th).
21. ข้อมูลภูมิศาสตร์แม่น้ำระยอง (ห้วยท่าจาม → คลองใหญ่ → แม่น้ำระยอง ~70 กม. → อ่าวไทย) — [Wikipedia แม่น้ำระยอง](https://th.wikipedia.org/wiki/%E0%B9%81%E0%B8%A1%E0%B9%88%E0%B8%99%E0%B9%89%E0%B8%B3%E0%B8%A3%E0%B8%B0%E0%B8%A2%E0%B8%AD%E0%B8%87).
22. โครงข่ายแม่น้ำ ลำคลอง และอ่างเก็บน้ำ (79 features): `OpenStreetMap contributors via Overpass API` (`https://www.openstreetmap.org`) และ Rossman, L. A. (US EPA). *Storm Water Management Model (SWMM)*.
23. กรมทรัพยากรน้ำ (DWR), สำนักงานปลัดกระทรวงเกษตรและสหกรณ์ (สป.กษ.), ส.ป.ก. และ สคก. (กฎกระทรวงเขตพื้นที่คุ้มครองสิ่งแวดล้อม อ.ปลวกแดง จ.ระยอง พ.ศ. 2565 — คลองระเวิง, คลองกรำ, คลองภูไทร, คลองหินลอย): [https://www.dwr.go.th](https://www.dwr.go.th), [https://www.alro.go.th](https://www.alro.go.th), [https://www.ocs.go.th](https://www.ocs.go.th), [https://www.opsmoac.go.th](https://www.opsmoac.go.th) (รวมอ้างอิง `lawplayer.com`).
24. กรมพัฒนาที่ดิน (`lddservice.org`), กรมการพัฒนาชุมชน ([https://www.cdd.go.th](https://www.cdd.go.th)), และ อบจ.ระยอง (`rayong-pao.go.th`) — ข้อมูลคลองปลวกแดงและคลองหินลอย.
25. กรมชลประทาน และศูนย์อุทกวิทยาภาคตะวันออก (`hydro-8.com`): ข้อมูลสถานีวัดน้ำท่า `Z.62` คลองใหญ่ บ้านค่าย จ.ระยอง (ระดับตลิ่ง `6.85 ม.รทก.`, ความจุลำน้ำ `153.00 ลบ.ม./วินาที`) — [https://www.rid.go.th](https://www.rid.go.th), [https://www.hydro-8.com](https://www.hydro-8.com).
26. รายงานสถานการณ์ระบายน้ำ จ.ระยอง: อ่างเก็บน้ำดอกกรายระบายช่วงวิกฤต `56.38 ลบ.ม./วินาที` (`dailynews.co.th`, `ch7.com`) และอ่างเก็บน้ำคลองใหญ่สูบผันสูงสุด `9.0 ลบ.ม./วินาที` (`khaosod.co.th`).
27. แม่แบบกรอบวิธีการศึกษาและขอบเขตโครงการ: สถาบันเทคโนโลยีพระจอมเกล้าเจ้าคุณทหารลาดกระบัง (สจล.) — ปรับประยุกต์เชิงวิธีการสำหรับพื้นที่ อบต.ตาสิทธิ์ อ.ปลวกแดง จ.ระยอง.
