# แบบจำลองทางคณิตศาสตร์และงานวิจัย GIS สำหรับวิเคราะห์จุดเสี่ยงน้ำท่วมและคาดการณ์การไหลของน้ำ

เอกสารฉบับนี้รวบรวมทฤษฎี สมการทางคณิตศาสตร์ ตัวแปร หน่วยคำนวณ พารามิเตอร์มาตรฐาน งานวิจัยวิชาการทั้งในประเทศไทยและสากล (โดยเฉพาะบริบทภาคตะวันออก/EEC/จังหวัดระยอง) กรอบเชื่อมโยงแบบจำลอง **HEC-HMS → EPA SWMM → HEC-RAS 1D/2D** พร้อมสมการ **Calibration/Validation** และ **5 สถานการณ์จำลองหลัก** (ปรับใช้ตามแม่แบบวิธีการศึกษาของ สจล. สำหรับบริบท **อบต.ตาสิทธิ์ อ.ปลวกแดง จ.ระยอง**)

---

## ส่วนที่ 1: แบบจำลองวิเคราะห์จุดเสี่ยงน้ำท่วมเชิงพื้นที่ (GIS-MCDA / AHP)

### 1.1 กรอบงานวิจัยที่เกี่ยวข้อง (ทั้งไทยและสากล)
1. **Saaty (1980)** — *The Analytic Hierarchy Process (AHP)*: วางรากฐานการเปรียบเทียบเชิงคู่ (Pairwise Comparison) ด้วยมาตราส่วน 1–9 และการตรวจสอบความสอดคล้องของเหตุผลด้วยค่า Consistency Ratio ($CR < 0.10$)
2. **Kazakis, Kougias, & Patsialis (2015)** — *"Assessment of flood hazard areas at a regional scale using an index-based approach and Analytical Hierarchy Process: Application in Rhodope–Evros region, Greece"*, *Science of the Total Environment*, 538, 555–563: เสนอแบบจำลอง **FIGUSED** ด้วย AHP+GIS 7 ปัจจัยหลัก (Flow accumulation, Rainfall Intensity, Geology, Land Use, Slope, Elevation, Distance from drainage network)
3. **Danumah et al. (2016)** — *"Flood risk assessment and mapping in Abidjan district using multi-criteria analysis (AHP) model and geoinformation techniques"*, *Geoenvironmental Disasters*, 3(1), 10: ประยุกต์ AHP+GIS แยกมิติ Hazard (ปริมาณฝน, ความลาดชัน, ความหนาแน่นทางน้ำ, ดิน/ธรณี) และ Vulnerability (ความหนาแน่นประชากร, การใช้ที่ดิน)
4. **Vojtek & Vojteková (2019)** — *"Flood Susceptibility Mapping on a National Scale in Slovakia Using the Analytical Hierarchy Process"*, *Water*, 11(2): ใช้ 7 ปัจจัยใน 4 กลุ่ม คือ Morphometry (Slope, Elevation), Hydrography (River network density, Distance from rivers), Hydrology (Flow accumulation) และ Permeability (Curve Number: CN, Lithology) โดยพบว่า Slope, River density และ Distance from rivers มีอิทธิพลสูงสุด
5. **บริบทภาคตะวันออกและเขต EEC (ประเทศไทย):**
   * **Siwawut Pattanasri & Manat Srivanit (2022)** — *"An Analysis of Sensitive Urban Form Indicators of Flood Susceptible Prediction Based on Machine Learning Model in the Coastal City of Pattaya"* (Thammasat University): ชี้ให้เห็นว่าพื้นที่ขยายตัวเร็วในภาคตะวันออก/EEC มีปัจจัยชี้วัดสำคัญด้านรูปทรงเมือง (Urban Form) เช่น Land Use, Floor Area Ratio (FAR), Building Coverage Ratio (BCR), Road Density ร่วมกับ DEM Slope, Elevation และ Soil Drainage
   * **ฐานข้อมูล TCI / ThaiJO และแพลตฟอร์ม ROD (Rayong–Chonburi Flood Simulation):** มีการใช้ GIS-AHP ประเมินพื้นที่เสี่ยงภัยน้ำท่วมเป็น 5 ระดับ (น้อยมาก–สูงมาก) ตรวจสอบความแม่นยำด้วยภาพถ่ายดาวเทียมน้ำท่วม GISTDA/Sentinel-1 และระบบจำลองน้ำท่วมออนไลน์ **ROD Platform** สำหรับกลุ่มโครงการพื้นที่ **ระยอง–ชลบุรี**

---

### 1.2 สูตรคำนวณ AHP และดัชนีความเสี่ยงน้ำท่วม (Flood Susceptibility Index: FSI)

#### ขั้นตอนที่ 1: การคำนวณค่าน้ำหนักจาก Pairwise Comparison Matrix $A = [a_{ij}]_{n \times n}$
1. ทำให้ค่าในแต่ละคอลัมน์เป็นมาตรฐาน (Normalize):
   $$\bar{a}_{ij} = \frac{a_{ij}}{\sum_{k=1}^{n} a_{kj}}$$
2. คำนวณค่าน้ำหนักของปัจจัยที่ $i$ ($w_i$):
   $$w_i = \frac{1}{n} \sum_{j=1}^{n} \bar{a}_{ij}, \quad \text{โดยที่ } \sum_{i=1}^{n} w_i = 1$$
3. ตรวจสอบความสอดคล้องของเมทริกซ์ (Consistency Check):
   $$\lambda_{\max} = \frac{1}{n} \sum_{i=1}^{n} \frac{(A \mathbf{w})_i}{w_i}, \qquad CI = \frac{\lambda_{\max} - n}{n - 1}, \qquad CR = \frac{CI}{RI}$$
   * ค่า $RI$ (Saaty, 1980): $n=3 \rightarrow 0.58$, $n=4 \rightarrow 0.90$, $n=5 \rightarrow 1.12$, $n=6 \rightarrow 1.24$, $n=7 \rightarrow 1.32$, $n=8 \rightarrow 1.41$
   * **เกณฑ์ยอมรับ:** $CR < 0.10$

#### ขั้นตอนที่ 2: การคำนวณดัชนีความเสี่ยงน้ำท่วมเชิงพื้นที่ (Weighted Linear Combination)
$$FSI = \sum_{i=1}^{n} \left( w_i \cdot R_i \right)$$
* $FSI$ = Flood Susceptibility Index (ช่วง 1.00–5.00), $w_i$ = น้ำหนัก AHP, $R_i$ = คะแนนจัดชั้นความเสี่ยง (1 = เสี่ยงต่ำมาก ถึง 5 = เสี่ยงสูงมาก)

#### ขั้นตอนที่ 3: ดัชนีความชื้นเชิงภูมิประเทศ (Topographic Wetness Index: TWI)
$$TWI = \ln \left( \frac{A_s}{\tan(\beta)} \right)$$
* $A_s$ = Specific Catchment Area ($\text{m}^2/\text{m}$), $\beta$ = มุมความลาดชัน ($\text{radians}$; กำหนด $\tan\beta \ge 0.001$ ในพื้นที่ราบ)

---

### 1.3 ตารางปัจจัยและค่าน้ำหนัก AHP สำหรับบริบท อบต.ตาสิทธิ์

> **หมายเหตุโปร่งใส:** ค่าน้ำหนักสังเคราะห์อ้างอิงลำดับความสำคัญจากวรรณกรรม (Kazakis et al., 2015; Vojtek & Vojteková, 2019; Danumah et al., 2016) เพื่อเป็น **Baseline / Demo AHP Weights** สำหรับบริบทพื้นที่ราบสลับเนินลูกคลื่นและโซนชุมชน/EEC ของ อบต.ตาสิทธิ์ โดยมีค่า $CR = 0.0114 < 0.10$ จากเมทริกซ์เปรียบเทียบเชิงคู่ $7 \times 7$ และสามารถปรับแก้บนหน้าเว็บได้

| ลำดับ | ปัจจัย (Factor) | หน่วย / แหล่งข้อมูล | ช่วงค่าเสี่ยงสูง (Score 4–5) | ค่าน้ำหนัก ($w_i$) |
| :---: | :--- | :--- | :--- | :---: |
| 1 | **ระยะห่างจากลำน้ำ (Distance from River/Canal)** | เมตร (จากคลองปลวกแดง/คลองกรำ) | $< 100$ ม. (5), $100–250$ ม. (4) | **0.2562** |
| 2 | **ความลาดชัน (Slope from DEM)** | องศา หรือ % (จาก DEM) | $< 2\%$ (5), $2–5\%$ (4) | **0.2123** |
| 3 | **การใช้ประโยชน์ที่ดิน (LULC)** | ชุมชน/อุตสาหกรรม/เกษตร/ป่า | พื้นที่ชุมชนหนาแน่น/โรงงาน/ถนน (5) | **0.1641** |
| 4 | **ดัชนีความชื้นเชิงภูมิประเทศ (TWI)** | ไร้มิติ ($\ln(A_s/\tan\beta)$) | ค่า TWI สูง (แอ่งสะสมน้ำ/ที่ราบลุ่ม) | **0.1398** |
| 5 | **ความหนาแน่นทางน้ำ (Drainage Density)** | $\text{km}/\text{km}^2$ | บริเวณจุดบรรจบลำห้วยสาขาหนาแน่นสูง | **0.0895** |
| 6 | **ปริมาณน้ำฝน / ความเข้มฝน (Rainfall)** | $\text{mm/yr}$ หรือ $\text{mm/24hr}$ | ฝนสะสมสูง (> 90 มม./24 ชม.) | **0.0755** |
| 7 | **ชนิดดิน / ความสามารถในการซึมน้ำ (Soil / HSG)** | กลุ่มดินอุทกวิทยา (HSG A–D) | ดินซึมน้ำช้า / ดินบดอัด (HSG C–D) | **0.0626** |
| | **รวม** | | | **1.0000** |

---

## ส่วนที่ 2: กรอบเชื่อมโยงแบบจำลองอุทกวิทยา–ชลศาสตร์ (Model Chain: HEC-HMS → EPA SWMM → HEC-RAS 1D/2D)

ตามกรอบวิธีการศึกษา (ข้อ 6 ของแม่แบบโครงการ) การจำลองการไหลของน้ำใน อบต.ตาสิทธิ์ เชื่อมโยงเป็นลูกโซ่ต่อเนื่อง 5 ขั้นตอน ดังนี้:

$$\text{1. ฝน (Hyetograph)} \longrightarrow \text{2. น้ำท่า (HEC-HMS / SCS-CN)} \longrightarrow \text{3. ท่อและรางระบาย (EPA SWMM)} \longrightarrow \text{4. คลองและไหลบ่าผิวดิน (HEC-RAS 1D/2D)} \longrightarrow \text{5. แผนที่ความเสี่ยง (GIS)}$$

### 2.1 ขั้นที่ 1–2: แบบจำลองฝน–น้ำท่า (HEC-HMS / SCS-CN & Rational Method)

#### ก. SCS-CN Method (USDA-NRCS Technical Release 55, 1986)
1. **ศักยภาพการกักเก็บน้ำสูงสุด ($S$):**
   $$S = \frac{25400}{CN} - 254 \quad (\text{mm})$$
2. **การสูญเสียเบื้องต้น ($I_a$):** $I_a = 0.2 \cdot S \quad (\text{mm})$
3. **ความลึกน้ำท่าผิวดินสะสม ($Q_t$):**
   $$Q = \begin{cases} \dfrac{(P - I_a)^2}{P - I_a + S} = \dfrac{(P - 0.2S)^2}{P + 0.8S}, & \text{ถ้า } P > I_a \\ 0, & \text{ถ้า } P \le I_a \end{cases} \quad (\text{mm})$$
4. **ปริมาตรน้ำท่าทั้งหมด:** $V_{\text{runoff}} = \left(\dfrac{Q}{1000}\right) \cdot A_{\text{basin}} \quad (\text{m}^3)$
5. **การปรับค่า $CN$ ตามความชื้นดินก่อนฝนตก (AMC):**
   * *AMC I (แห้ง):* $CN_I = \dfrac{4.2 \cdot CN_{II}}{10 - 0.058 \cdot CN_{II}}$
   * *AMC III (ชุ่มน้ำ — ฤดูฝน ก.ย.–ต.ค.):* $CN_{III} = \dfrac{23 \cdot CN_{II}}{10 + 0.13 \cdot CN_{II}}$

*บริบทดิน ต.ตาสิทธิ์:* ดินร่วนปนทรายส่วนใหญ่จัดอยู่ใน **HSG B** (ซึมน้ำปานกลาง) หรือ **HSG C** ในโซนดินบดอัด/ชั้นดินดาน และเทียบเท่าผิวทึบน้ำ ($CN \approx 89–98$) ในพื้นที่อุตสาหกรรมและหมู่บ้านจัดสรร

#### ข. Rational Method (Chow, Maidment & Mays, 1988; กรมทางหลวง/กรมโยธาฯ) สำหรับลุ่มน้ำย่อย $A \le 25\text{ km}^2$
$$Q_p = 0.278 \cdot C_{eq} \cdot I \cdot A, \qquad C_{eq} = \frac{\sum_{i=1}^{k} C_i A_i}{\sum_{i=1}^{k} A_i}$$
* **เวลาการรวมตัวของน้ำ (Kirpich Formula):**
  $$T_c = 0.0195 \cdot L^{0.77} \cdot S_{\text{ch}}^{-0.385} \quad (\text{นาที})$$
  โดย $L$ = ความยาวลำน้ำ ($\text{m}$), $S_{\text{ch}}$ = ความลาดชันเฉลี่ย ($\text{m/m}$)

#### ค. การแปลงน้ำท่าเป็นกราฟน้ำ (SCS Unit Hydrograph สำหรับ HEC-HMS)
* **เวลาหน่วง (Lag Time):** $t_L = 0.6 \cdot T_c$
* **เวลาถึงยอดกราฟ (Time to Peak):** $T_p = \dfrac{\Delta D}{2} + t_L$ ($\Delta D$ = ช่วงเวลาหน่วยฝน)
* **อัตราการไหลสูงสุดของ Unit Hydrograph:**
  $$q_p = \frac{0.208 \cdot A_{\text{km}^2}}{T_p \, (\text{hr})} \quad (\text{m}^3/\text{s per mm})$$

---

### 2.2 ขั้นที่ 3: แบบจำลองระบบท่อ/รางระบายน้ำเขตชุมชน (EPA SWMM & Manning's Equation)

EPA SWMM ใช้จำลองการไหลในท่อระบายน้ำ บ่อพัก และรางระบายน้ำเขตชุมชน ม.1–ม.4 และแนว ทล.3138 ควบคู่กับสมการของแมนนิ่ง (Chow, 1959):

#### ก. สมการแมนนิ่ง (Open-Channel & Conduit Uniform Flow)
$$V = \frac{1}{n} \cdot R^{2/3} \cdot S_0^{1/2}, \qquad Q_{\text{cap}} = A_c \cdot V = \frac{1}{n} \cdot A_c \cdot R^{2/3} \cdot S_0^{1/2}$$
* $R = \dfrac{A_c}{P_w}$ (รัศมีชลศาสตร์, $\text{m}$)
* **หน้าตัดสี่เหลี่ยมคางหมู** (ท้องกว้าง $b$, ลึก $y$, ลาดข้าง $z:1$): $A_c = (b + zy)y$, $P_w = b + 2y\sqrt{1+z^2}$
* **หน้าตัดท่อกลมเต็มท่อ** (เส้นผ่านศูนย์กลาง $D$): $A_c = \dfrac{\pi D^2}{4}$, $R = \dfrac{D}{4}$
* **เกณฑ์น้ำท่วมท่อ/เอ่อบ่อพัก (Surcharge / Flooding):** เมื่ออัตราไหลเข้า $Q_{\text{in}} > Q_{\text{cap}}$ หรือระดับพลังงาน (HGL) สูงกว่าระดับฝาบ่อพัก น้ำส่วนเกินจะเอ่อท่วมผิวดิน

#### ข. การสูบน้ำและพื้นที่หน่วงน้ำ (Pump & Detention Storage / SuDS)
* สมการสมดุลน้ำในบ่อหน่วงน้ำ / แก้มลิงขนาดย่อย:
  $$\frac{dV_{\text{stor}}}{dt} = Q_{\text{in}}(t) - Q_{\text{out}}(t) - Q_{\text{pump}}(t) - Q_{\text{infil}}(t)$$
* ผลของการใช้ **SuDS (Sustainable Drainage Systems)** เช่น พื้นผิวซึมน้ำ/รางพืชคลุมดิน: ลดสัดส่วนพื้นที่ทึบน้ำ ($\%\text{Impervious}$) และลดค่า Composite $CN$ / $C_{eq}$ ของพื้นที่ชุมชนลง $5\%–20\%$ ตามประเภทมาตรการ

---

### 2.3 ขั้นที่ 4: แบบจำลองลำน้ำและการเอ่อล้นผิวดิน (HEC-RAS 1D/2D Shallow Water Equations)

#### ก. สมการ Saint-Venant 1 มิติ (1D Unsteady Flow สำหรับคลองปลวกแดงและคลองกรำ)
$$\frac{\partial A_c}{\partial t} + \frac{\partial Q}{\partial x} = q_l$$
$$\frac{\partial Q}{\partial t} + \frac{\partial (Q^2 / A_c)}{\partial x} + g A_c \left( \frac{\partial h}{\partial x} + S_f \right) = 0, \qquad S_f = \frac{n^2 Q |Q|}{A_c^2 R^{4/3}}$$

#### ข. สมการน้ำตื้น 2 มิติ (2D Shallow Water / Diffusive Wave สำหรับ HEC-RAS 2D Overland Flow)
$$\frac{\partial h}{\partial t} + \frac{\partial (h u)}{\partial x} + \frac{\partial (h v)}{\partial y} = r - f$$
$$\frac{\partial H}{\partial x} + S_{fx} = 0, \qquad \frac{\partial H}{\partial y} + S_{fy} = 0$$
* โดยที่ $h$ = ความลึกน้ำ ($\text{m}$), $H = z_{\text{bed}} + h$ = ระดับผิวน้ำ ($\text{m MSL}$), $u,v$ = ความเร็วแกน $x,y$ ($\text{m/s}$), $g = 9.81\text{ m/s}^2$, $q_l$ = น้ำไหลเข้าด้านข้าง, $r$ = ความเข้มฝน, $f$ = อัตราการซึม

> **แนวทางการคำนวณบน Web GIS (Agent 2):** บนเบราว์เซอร์ที่ยังไม่มี DEM LiDAR 1 ม. และหน้าตัดสำรวจจริง ใช้แนวทาง **Coupled Web Model**: `(1) SCS-CN + Rational Peak Flow` → `(2) Manning Channel/Culvert Capacity + Tailwater Penalty` → `(3) Detention/Pump Balance` → `(4) Overflow Volume Distribution` ลงพื้นที่เสี่ยงตาม DEM/AHP

---

## ส่วนที่ 3: การปรับเทียบ ตรวจสอบความถูกต้อง และวิเคราะห์ความไม่แน่นอน (Calibration, Validation & Uncertainty)

ตามข้อ 6 ของแม่แบบโครงการ แบบจำลองต้องผ่านการปรับเทียบ (Calibration) และตรวจสอบ (Validation) ด้วยข้อมูลจริง (ระดับน้ำ รอยคราบน้ำ ภาพถ่าย บันทึกสูบน้ำ และสัมภาษณ์ชุมชน ม.1–ม.4) พร้อมตัวชี้วัดทางสถิติมาตรฐาน (Moriasi et al., 2007):

1. **Nash-Sutcliffe Efficiency ($NSE$):**
   $$NSE = 1 - \frac{\sum_{t=1}^{N} (O_t - M_t)^2}{\sum_{t=1}^{N} (O_t - \bar{O})^2}$$
   *(เกณฑ์ยอมรับ: $NSE \ge 0.50$ ยอมรับได้, $\ge 0.65$ ดี, $\ge 0.75$ ดีมาก)*
2. **Coefficient of Determination ($R^2$):** ความสอดคล้องเชิงเส้นของกราฟน้ำหรือความลึกน้ำ ($R^2 \ge 0.60$)
3. **Root Mean Square Error ($RMSE$):**
   $$RMSE = \sqrt{\frac{1}{N} \sum_{t=1}^{N} (O_t - M_t)^2}$$
4. **Percent Bias ($PBIAS$):**
   $$PBIAS = \frac{\sum_{t=1}^{N} (O_t - M_t)}{\sum_{t=1}^{N} O_t} \times 100\%$$
   *(เกณฑ์สำหรับ Streamflow: $|PBIAS| < 25\%$; และ Peak Discharge Error $< 15\%$)*
5. **Flood Extent Agreement (กรณีเปรียบเทียบขอบเขตน้ำท่วมดาวเทียม Sentinel-1 / รอยคราบน้ำชุมชน):**
   $$F_{\text{fit}} = \frac{A_{\text{obs}} \cap A_{\text{sim}}}{A_{\text{obs}} \cup A_{\text{sim}}} \times 100\%$$
* **การวิเคราะห์ความไม่แน่นอน (Uncertainty Analysis):** แสดงช่วงความคลาดเคลื่อน ($\pm$ Band) ที่เกิดจาก 2 แหล่งหลัก คือ **(ก) ความละเอียด DEM** (เช่น SRTM/ALOS ~30 ม. vs. LiDAR/GNSS RTK ภาคสนาม) และ **(ข) ความพร้อมของสถิติฝนระยะสั้น/ข้อมูลท่ออุดตัน** โดยจำลองความไวของพารามิเตอร์ ($CN \pm 5$, Manning's $n \pm 15\%$) เพื่อระบุระดับความเชื่อมั่นของผลลัพธ์

---

## ส่วนที่ 4: การตั้งค่าสมการสำหรับ 5 สถานการณ์จำลอง (ข้อ 6.1)

| รหัส | สถานการณ์จำลอง | พารามิเตอร์ที่ปรับเปลี่ยนในสมการ | ผลลัพธ์หลักที่คำนวณแสดงบนเว็บ |
| :---: | :--- | :--- | :--- |
| **S1** | **สถานการณ์ฐาน (Baseline)** | สภาพปัจจุบัน: ใช้ค่า $CN_{II}$, Manning's $n$ ปัจจุบัน (คลองดินมีวัชพืชปานกลาง $n=0.030$), ท่อ/คลองไม่ขยาย, น้ำปลายทางปกติ ($y_{\text{tail}} = 0.50\text{ m}$), ฝนรอบปี 2 ปี | อัตราไหล $Q_p$, ความจุคลอง $Q_{\text{cap}}$, ปริมาณน้ำล้น, ความลึกและระยะเวลาท่วมฐาน |
| **S2** | **สถานการณ์ฝน (Rainfall Scenarios)** | เปลี่ยนรอบปี $T \in \{2, 5, 10, 25, 50, 100\}$ ปี และความชื้นดิน AMC II/III รวมถึงเหตุการณ์ฝนหนักจริง ($\ge 90$ และ $>150\text{ mm/24hr}$) | กราฟเปรียบเทียบ $Q_p$ และพื้นที่ท่วมเพิ่มตามระดับความรุนแรงของฝน |
| **S3** | **สถานการณ์น้ำปลายทาง (Tailwater Boundary)** | ปรับระดับน้ำปลายทางคลองปลวกแดงและผลกระทบจาก **อ่างฯ หนองปลาไหล / ดอกกราย**: ต่ำ (Low Tailwater), ปกติ, และสูง (High Tailwater / Spillway Release) ทำให้ความลาดชันพลังงานลดลง: $S_{\text{eff}} = \max\left(S_{\min}, S_0 - \dfrac{y_{\text{tail}} - y_0}{L_{\text{reach}}}\right)$ | ประสิทธิภาพการระบายลดลง (Backwater Effect), ระดับน้ำท่วมขังและระยะเวลาท่วมนานขึ้น |
| **S4** | **สถานการณ์ระบบขัดข้อง (System Failure)** | • **ท่อ/ตะแกรงอุดตัน:** ลดพื้นที่หน้าตัดประสิทธิผล $A_{\text{eff}} = (1 - \alpha_{\text{block}}) A_c$ (เช่น อุดตัน $\alpha_{\text{block}} = 30\%$ หรือ $50\%$)<br>• **คลองตื้นเขิน/วัชพืชหนา:** เพิ่ม $n \rightarrow 0.045–0.060$<br>• **เครื่องสูบน้ำขัดข้อง/ไฟดับ:** ตั้งค่า $Q_{\text{pump}} = 0$ | จุดคอขวดวิกฤต, ปริมาณน้ำเอ่อท่วมฉับพลันรอบ ทล.3138 และชุมชน |
| **S5** | **สถานการณ์มาตรการแก้ไข (Mitigation Scenarios)** | • **S5a เพิ่มกำลังสูบ:** เพิ่ม $Q_{\text{pump}}$ ในสมการสมดุลน้ำ<br>• **S5b ขยายท่อ/ขุดลอกคลองแก้คอขวด:** เพิ่มความกว้าง $b$/เส้นผ่านศูนย์กลาง $D$ และลด $n \rightarrow 0.022$ (คลองสะอาด) หรือ $0.015$ (คลองคอนกรีต)<br>• **S5c แก้มลิงขนาดย่อย + SuDS:** เพิ่มปริมาตรหน่วงน้ำ $V_{\text{detention}}$ และลดค่า Composite $CN$ / $C_{eq}$ ลง $10\%–15\%$<br>• **S5d มาตรการผสมผสาน (Integrated):** รวม S5a + S5b + S5c | % การลดอัตราไหลสูงสุด ($\% \Delta Q_p$), % การลดปริมาตรน้ำล้น และลดระยะเวลาท่วมขัง |

---

## ส่วนที่ 5: ข้อมูลฝนจังหวัดระยองและสมการ IDF Curve

### 5.1 สถิติปริมาณน้ำฝนจริง จังหวัดระยอง (WMO 1991–2020 & งานวิจัยภาคตะวันออก)
* **ปริมาณฝนเฉลี่ยรายปี (1991–2020):** **1,406.7 มม./ปี**
* **เดือนฝนตกชุกที่สุด:** กันยายน (**268.8 มม.**), ตุลาคม (**196.3 มม.**), พฤษภาคม (**190.5 มม.**), มิถุนายน (**177.9 มม.**), กรกฎาคม (**176.5 มม.**)
* **เดือนแล้งที่สุด:** ธันวาคม (**7.5 มม.**)
* **งานวิจัยการแจกแจงความถี่ฝนรุนแรงในภาคตะวันออก:** **Autcha Araveeporn (2024)**, *Journal of KMUTNB* (ข้อมูล 1993–2022) — พบว่าข้อมูลฝนสูงสุดของ **จังหวัดระยอง** เหมาะสมกับ **Gumbel Distribution** แบบพารามิเตอร์แปรผันตามเวลา (Non-stationary)

### 5.2 รูปแบบสมการ IDF ของกรมชลประทาน (สถานี Z.4, Z.15 อ.ปลวกแดง จ.ระยอง)
$$I = \frac{a \cdot T^m}{(t + b)^n}$$
โดยที่ $I$ = ความเข้มฝน ($\text{mm/hr}$), $T$ = รอบปีการเกิดซ้ำ ($\text{ปี}$), $t$ = ช่วงเวลาฝนตก ($\text{นาที}$), และ $a, b, m, n$ = ค่าคงที่เฉพาะสถานี

> **ข้อจำกัดข้อมูลที่ต้องระบุชัดเจน:** ตารางค่าสัมประสิทธิ์ $a, b, m, n$ และค่าตาราง IDF ฉบับสมบูรณ์ของสถานี Z.4 / Z.15 (อ.ปลวกแดง) อยู่ในเล่มรายงานของกรมชลประทานที่ไม่ได้เผยแพร่ตัวเลขสาธารณะครบถ้วนออนไลน์ ดังนั้นใน `03_tasit_area_parameters.json` จะกำหนดเป็น **Demo / Synthetic Baseline IDF Parameters** ที่สอดคล้องกับเกณฑ์ฝนเตือนภัย ศภช./ปภ. (90 มม. และ >150–200 มม./24 ชม.) เพื่อใช้จำลองบนเว็บจนกว่าจะนำเข้าตารางจริงจากโครงการชลประทานระยอง

---

## ส่วนที่ 6: รายการอ้างอิงวิชาการ (References)

1. Saaty, T. L. (1980). *The Analytic Hierarchy Process*. McGraw-Hill, New York.
2. USDA-NRCS (SCS). (1986). *Urban Hydrology for Small Watersheds*, TR-55. U.S. Department of Agriculture.
3. Chow, V. T. (1959). *Open-Channel Hydraulics*. McGraw-Hill, New York.
4. Chow, V. T., Maidment, D. R., & Mays, L. W. (1988). *Applied Hydrology*. McGraw-Hill, New York.
5. Moriasi, D. N., et al. (2007). Model evaluation guidelines for systematic quantification of accuracy in watershed simulations. *Transactions of the ASABE*, 50(3), 885–900.
6. Kazakis, N., Kougias, I., & Patsialis, T. (2015). Assessment of flood hazard areas at a regional scale using an index-based approach and Analytical Hierarchy Process. *Science of the Total Environment*, 538, 555–563.
7. Danumah, J. H., et al. (2016). Flood risk assessment and mapping in Abidjan district using multi-criteria analysis (AHP) model and geoinformation techniques. *Geoenvironmental Disasters*, 3(1), 10.
8. Vojtek, M., & Vojteková, J. (2019). Flood Susceptibility Mapping on a National Scale in Slovakia Using the Analytical Hierarchy Process. *Water*, 11(2), 364.
9. Araveeporn, A. (2024). A Comparison of Modelling Generalized Extreme Value Distribution of Rainfall Volume in Eastern Thailand Provinces. *The Journal of King Mongkut's University of Technology North Bangkok*.
10. Pattanasri, S., & Srivanit, M. (2022). *An Analysis of Sensitive Urban Form Indicators of Flood Susceptible Prediction Based on Machine Learning Model in the Coastal City of Pattaya*. Thammasat University.
11. กรมชลประทาน (สำนักบริหารจัดการน้ำและอุทกวิทยา). *โครงการศึกษาความสัมพันธ์ระหว่างความเข้มฝน ช่วงเวลา ความถี่ฝน และเปอร์เซนต์การแผ่กระจายของฝนสูงสุด 24 ชั่วโมง (ภาคตะวันออก — สถานี Z.4, Z.15 อ.ปลวกแดง จ.ระยอง)*.
12. World Meteorological Organization (WMO) / กรมอุตุนิยมวิทยา. ข้อมูลภูมิอากาศปกติ จ.ระยอง พ.ศ. 2534–2563 (1991–2020).
13. แม่แบบกรอบวิธีการศึกษาและขอบเขตโครงการ: สถาบันเทคโนโลยีพระจอมเกล้าเจ้าคุณทหารลาดกระบัง (ปรับประยุกต์สมการ 5 สถานการณ์จำลองและลูกโซ่ HEC-HMS / EPA SWMM / HEC-RAS 1D-2D สำหรับ อบต.ตาสิทธิ์ จ.ระยอง).
