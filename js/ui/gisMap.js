/**
 * gisMap.js
 * Interactive Canvas GIS Map Engine สำหรับ อบต.ตาสิทธิ์ (Phase 2 — พิกัดจริง 9 จุด + แนวคลองสังเขป + FSI 5 ระดับ)
 */

export class TasitGisMap {
  constructor(canvasEl, inspectorEl, coordsReadoutEl, tasitParams, grid) {
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.inspectorEl = inspectorEl;
    this.coordsReadoutEl = coordsReadoutEl;
    this.tasitParams = tasitParams;
    this.grid = grid;

    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.isDragging = false;
    this.dragMoved = false;
    this.lastMouse = { x: 0, y: 0 };

    this.layers = {
      flood_risk_heatmap: true,
      verified_points: true,
      canal_flow: true,
      reservoir_ref: true,
      dem_slope: false,
      land_use: false,
      twi_layer: false
    };

    this.simState = null;
    this.selectedFeature = null;
    this.animPhase = 0;
    this.rafId = null;

    this._bindEvents();
    this._startAnimation();
  }

  setData(grid, simState) {
    this.grid = grid;
    this.simState = simState;
    this.render();
  }

  setLayerVisible(layerId, visible) {
    this.layers[layerId] = visible;
    this.render();
  }

  zoomBy(factor) {
    this.zoom = Math.min(4.5, Math.max(0.75, this.zoom * factor));
    this.render();
  }

  resetView() {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.render();
  }

  _getViewportTransform() {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width || 720;
    const h = rect.height || 520;
    const pad = 34;
    const { min_lng, max_lng, min_lat, max_lat } = this.grid.bounds;
    const dataW = max_lng - min_lng;
    const dataH = max_lat - min_lat;

    const baseScale = Math.min((w - pad * 2) / dataW, (h - pad * 2) / dataH);
    const scale = baseScale * this.zoom;
    const contentW = dataW * scale;
    const contentH = dataH * scale;
    const offsetX = (w - contentW) / 2 + this.panX;
    const offsetY = (h - contentH) / 2 + this.panY;

    return {
      w,
      h,
      scale,
      toPixel: (lng, lat) => [
        offsetX + (lng - min_lng) * scale,
        offsetY + (max_lat - lat) * scale
      ],
      toGeo: (px, py) => [
        min_lng + (px - offsetX) / scale,
        max_lat - (py - offsetY) / scale
      ]
    };
  }

  _bindEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      this.isDragging = true;
      this.dragMoved = false;
      this.lastMouse = { x: e.clientX, y: e.clientY };
    });

    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (e.target === this.canvas) {
        const tf = this._getViewportTransform();
        const [lng, lat] = tf.toGeo(e.clientX - rect.left, e.clientY - rect.top);
        if (this.coordsReadoutEl) {
          this.coordsReadoutEl.textContent = `EPSG:4326 | ${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E`;
        }
      }
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastMouse.x;
      const dy = e.clientY - this.lastMouse.y;
      if (Math.hypot(dx, dy) > 3) this.dragMoved = true;
      this.panX += dx;
      this.panY += dy;
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.render();
    });

    window.addEventListener('mouseup', (e) => {
      if (this.isDragging && !this.dragMoved && e.target === this.canvas) {
        const rect = this.canvas.getBoundingClientRect();
        this._handleClick(e.clientX - rect.left, e.clientY - rect.top);
      }
      this.isDragging = false;
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomBy(e.deltaY < 0 ? 1.12 : 0.89);
    }, { passive: false });

    window.addEventListener('resize', () => this.render());
  }

  _handleClick(px, py) {
    const tf = this._getViewportTransform();
    const [lng, lat] = tf.toGeo(px, py);

    // 1. ตรวจสอบ 9 จุดอ้างอิงจริง (verified_points)
    for (const pt of this.tasitParams.spatial_reference.verified_points) {
      if (pt.category === 'reservoir' && !this.layers.reservoir_ref) continue;
      if (pt.category !== 'reservoir' && !this.layers.verified_points) continue;
      const [vx, vy] = tf.toPixel(pt.lon, pt.lat);
      if (Math.hypot(px - vx, py - vy) <= 16) {
        this.selectedFeature = { kind: 'verified_point', data: pt };
        this._renderInspector();
        this.render();
        return;
      }
    }

    // 1.5 ตรวจสอบเส้นสังเขปคลอง/ทางหลวง (Demo / Schematic Geometry)
    if (this.layers.canal_flow) {
      const polylines = this.tasitParams.spatial_reference.demo_schematic_polylines;
      const lines = [
        ...polylines.highways.map((h) => ({ ...h, lineKind: 'ทางหลวง (แนวสังเขป)' })),
        ...polylines.canals.map((c) => ({ ...c, lineKind: 'คลองระบายน้ำ (แนวสังเขป)' }))
      ];
      for (const line of lines) {
        for (let k = 0; k < line.coordinates.length - 1; k++) {
          const [lat1, lon1] = line.coordinates[k];
          const [lat2, lon2] = line.coordinates[k + 1];
          const [x1, y1] = tf.toPixel(lon1, lat1);
          const [x2, y2] = tf.toPixel(lon2, lat2);
          const dx = x2 - x1;
          const dy = y2 - y1;
          const len2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
          if (Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)) <= 8) {
            this.selectedFeature = { kind: 'schematic_line', data: line, warning: polylines.warning_th };
            this._renderInspector();
            this.render();
            return;
          }
        }
      }
    }

    // 2. ตรวจสอบเซลล์กริด
    const { min_lng, max_lng, min_lat, max_lat } = this.grid.bounds;
    const col = Math.floor(((lng - min_lng) / (max_lng - min_lng)) * this.grid.cols);
    const row = Math.floor(((max_lat - lat) / (max_lat - min_lat)) * this.grid.rows);
    if (col >= 0 && col < this.grid.cols && row >= 0 && row < this.grid.rows) {
      const cell = this.grid.cells[row * this.grid.cols + col];
      const village = this.simState?.ahp?.villageSummaries?.find((v) => v.id === cell.villageId) || null;
      this.selectedFeature = { kind: 'cell', data: cell, village };
      this._renderInspector();
      this.render();
    }
  }

  _renderInspector() {
    if (!this.inspectorEl || !this.selectedFeature) return;

    if (this.selectedFeature.kind === 'schematic_line') {
      const { data: line, warning } = this.selectedFeature;
      this.inspectorEl.innerHTML = `
        <div class="inspector-title">${line.name_th} <span class="badge-demo">Demo / Schematic Geometry</span></div>
        <div class="inspector-meta">
          <span>ประเภท: <strong>${line.lineKind}</strong></span>
          <span>แหล่งที่มา: <strong>แนวสังเขปสาธิต (Agent 1) — ${line.role || 'โครงข่ายคลองจำลอง'}</strong></span>
        </div>
        <p class="inspector-note">${warning}</p>
      `;
      return;
    }

    if (this.selectedFeature.kind === 'verified_point') {
      const pt = this.selectedFeature.data;
      const vSummary = this.simState?.ahp?.villageSummaries?.find((v) => v.id === pt.id);
      let extraHtml = '';
      if (pt.category === 'reservoir') {
        extraHtml = `
          <span>ความจุปกติ/สูงสุด: <strong>${pt.normal_storage_mcm} / ${pt.max_storage_mcm} ล้าน ลบ.ม.</strong></span>
          <span>พื้นที่รับน้ำ: <strong>${pt.catchment_area_sqkm} ตร.กม.</strong></span>
          ${pt.spillway_capacity_cms ? `<span>Spillway: <strong>${pt.spillway_capacity_cms} ลบ.ม./วิ</strong></span>` : ''}
        `;
      } else if (vSummary) {
        extraHtml = `
          <span>ดัชนี AHP (FSI): <strong style="color:${vSummary.fsiClass.color}">${vSummary.fsiScore.toFixed(2)} (${vSummary.fsiClass.label_th})</strong></span>
          <span>Qp / Cap (โซนสาธิต): <strong>${vSummary.zoneHydro.peakQpCms.toFixed(1)} / ${vSummary.zoneHydro.channel.totalCapCms.toFixed(1)} m³/s</strong></span>
        `;
      }

      this.inspectorEl.innerHTML = `
        <div class="inspector-title">${pt.name_th} <span class="badge-verified">พิกัดจริง (Verified)</span></div>
        <div class="inspector-meta">
          <span>พิกัด: <strong>${pt.lat.toFixed(5)}°N, ${pt.lon.toFixed(5)}°E</strong></span>
          ${extraHtml}
        </div>
        <p class="inspector-note">${pt.address || pt.notes || ''} | <strong>แหล่งอ้างอิง:</strong> ${pt.source}</p>
      `;
      return;
    }

    const { data: cell, village } = this.selectedFeature;
    const lulcItem = this.tasitParams.hydrology_and_hydraulics.scs_cn_table_tr55.classes.find((c) => c.id === cell.lulcClass);
    this.inspectorEl.innerHTML = `
      <div class="inspector-title">กริดวิเคราะห์ (${cell.lat.toFixed(4)}°N, ${cell.lng.toFixed(4)}°E) — ${village ? village.name : 'พื้นที่ลุ่มน้ำ'} <span class="badge-demo">Demo / Schematic Grid</span></div>
      <div class="inspector-meta">
        <span>FSI (AHP): <strong style="color:${cell.fsiClass?.color}">${cell.fsiScore?.toFixed(2)} (${cell.fsiClass?.label_th})</strong></span>
        <span>ความลาดชัน: <strong>${cell.slopePct.toFixed(2)}%</strong></span>
        <span>TWI: <strong>${cell.twi.toFixed(2)}</strong></span>
        <span>การใช้ที่ดิน: <strong>${lulcItem?.name_th || cell.lulcClass}</strong></span>
        <span>น้ำท่า SCS-CN: <strong>${cell.runoffMm.toFixed(1)} มม.</strong></span>
        <span>ลึกสะสมจำลอง: <strong>${(cell.depthEstM * 100).toFixed(0)} ซม.</strong></span>
      </div>
      <p class="inspector-note"><strong>แหล่งอ้างอิงสมการ:</strong> AHP 7 ปัจจัย CR=0.01136 (Saaty 1980; Kazakis et al. 2015; Vojtek &amp; Vojteková 2019), SCS-CN (USDA TR-55 1986), DEM/ขอบเขตกริดเป็นโครงสร้างสาธิตจนกว่าจะสำรวจ GNSS/RTK</p>
    `;
  }

  _startAnimation() {
    const tick = () => {
      if (this.layers.canal_flow) {
        const speedFactor = this.simState ? Math.max(0.5, this.simState.basin.avgVelocityMs) : 1.0;
        this.animPhase = (this.animPhase + 0.014 * speedFactor) % 1;
        this.render();
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _hexToRgba(hex, alpha) {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  render() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width));
    const height = Math.max(260, Math.floor(rect.height));
    if (this.canvas.width !== width * dpr || this.canvas.height !== height * dpr) {
      this.canvas.width = width * dpr;
      this.canvas.height = height * dpr;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, width, height);

    const tf = this._getViewportTransform();
    const { min_lng, max_lng, min_lat, max_lat } = this.grid.bounds;
    const dLng = (max_lng - min_lng) / this.grid.cols;
    const dLat = (max_lat - min_lat) / this.grid.rows;

    // 1. ชั้นกริด (DEM / LULC / TWI / Flood Risk Heatmap)
    const lulcColors = {
      industrial: 'rgba(100, 116, 139, 0.52)',
      residential_dense: 'rgba(244, 114, 182, 0.45)',
      residential_medium: 'rgba(251, 146, 60, 0.42)',
      agriculture_row: 'rgba(163, 230, 53, 0.38)',
      forest_good: 'rgba(21, 128, 61, 0.48)'
    };

    for (const cell of this.grid.cells) {
      const cellMinLng = min_lng + cell.col * dLng;
      const cellMaxLat = max_lat - cell.row * dLat;
      const [x1, y1] = tf.toPixel(cellMinLng, cellMaxLat);
      const [x2, y2] = tf.toPixel(cellMinLng + dLng, cellMaxLat - dLat);
      const cw = x2 - x1 + 0.6;
      const ch = y2 - y1 + 0.6;

      if (this.layers.dem_slope) {
        const t = Math.min(1, Math.max(0, (cell.elevationM - 22) / 50));
        ctx.fillStyle = `rgba(${Math.round(34 + t * 180)}, ${Math.round(135 + t * 70)}, ${Math.round(85 - t * 25)}, 0.45)`;
        ctx.fillRect(x1, y1, cw, ch);
      }

      if (this.layers.land_use) {
        ctx.fillStyle = lulcColors[cell.lulcClass] || 'rgba(203, 213, 225, 0.35)';
        ctx.fillRect(x1, y1, cw, ch);
      }

      if (this.layers.twi_layer) {
        const t = Math.min(1, Math.max(0, (cell.twi - 4) / 10));
        ctx.fillStyle = `rgba(14, 165, 233, ${0.12 + t * 0.55})`;
        ctx.fillRect(x1, y1, cw, ch);
      }

      if (this.layers.flood_risk_heatmap && cell.fsiClass) {
        ctx.fillStyle = this._hexToRgba(cell.fsiClass.color, 0.48);
        ctx.fillRect(x1, y1, cw, ch);
      }

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 0.5;
      ctx.strokeRect(x1, y1, cw, ch);
    }

    // 2. โครงข่ายคลอง (สังเขป) ทล.3138 และ D8 Flow Vectors
    if (this.layers.canal_flow) {
      // D8 Flow Vectors
      ctx.strokeStyle = 'rgba(14, 116, 144, 0.52)';
      ctx.fillStyle = 'rgba(14, 116, 144, 0.62)';
      ctx.lineWidth = 1;
      for (const cell of this.grid.cells) {
        if (cell.row % 2 !== 0 || cell.col % 2 !== 0) continue;
        const [vx, vy] = cell.flowVec;
        if (vx === 0 && vy === 0) continue;
        const [px, py] = tf.toPixel(cell.lng, cell.lat);
        const ex = px + vx * 9;
        const ey = py + vy * 9;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        const ang = Math.atan2(vy, vx);
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - 3.5 * Math.cos(ang - 0.55), ey - 3.5 * Math.sin(ang - 0.55));
        ctx.lineTo(ex - 3.5 * Math.cos(ang + 0.55), ey - 3.5 * Math.sin(ang + 0.55));
        ctx.closePath();
        ctx.fill();
      }

      const polylines = this.tasitParams.spatial_reference.demo_schematic_polylines;
      // ทางหลวง 3138
      for (const hwy of polylines.highways) {
        ctx.beginPath();
        hwy.coordinates.forEach(([lat, lon], idx) => {
          const [px, py] = tf.toPixel(lon, lat);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = '#57534e';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([7, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
        const mid = hwy.coordinates[2];
        const [mx, my] = tf.toPixel(mid[1], mid[0]);
        ctx.font = '600 10.5px "Segoe UI", Tahoma, sans-serif';
        ctx.fillStyle = '#44403c';
        ctx.fillText('ทล.3138 (สังเขป)', mx + 8, my + 12);
      }

      // คลองปลวกแดง & คลองกรำ
      for (const canal of polylines.canals) {
        ctx.beginPath();
        canal.coordinates.forEach(([lat, lon], idx) => {
          const [px, py] = tf.toPixel(lon, lat);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = canal.id.includes('pluak') ? '#0284c7' : '#38bdf8';
        ctx.lineWidth = canal.id.includes('pluak') ? 4.2 : 3.0;
        ctx.stroke();

        // ลูกศรเคลื่อนที่ตามแนวคลอง
        for (let k = 0; k < canal.coordinates.length - 1; k++) {
          const [lat1, lon1] = canal.coordinates[k];
          const [lat2, lon2] = canal.coordinates[k + 1];
          const [x1, y1] = tf.toPixel(lon1, lat1);
          const [x2, y2] = tf.toPixel(lon2, lat2);
          const ax = x1 + (x2 - x1) * this.animPhase;
          const ay = y1 + (y2 - y1) * this.animPhase;
          const ang = Math.atan2(y2 - y1, x2 - x1);
          ctx.fillStyle = '#0c4a6e';
          ctx.beginPath();
          ctx.moveTo(ax + 5 * Math.cos(ang), ay + 5 * Math.sin(ang));
          ctx.lineTo(ax - 5 * Math.cos(ang - 0.6), ay - 5 * Math.sin(ang - 0.6));
          ctx.lineTo(ax - 5 * Math.cos(ang + 0.6), ay - 5 * Math.sin(ang + 0.6));
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // 3. 9 จุดอ้างอิงจริง (verified_points)
    for (const pt of this.tasitParams.spatial_reference.verified_points) {
      if (pt.category === 'reservoir' && !this.layers.reservoir_ref) continue;
      if (pt.category !== 'reservoir' && !this.layers.verified_points) continue;

      const [px, py] = tf.toPixel(pt.lon, pt.lat);
      const isSelected = this.selectedFeature?.kind === 'verified_point' && this.selectedFeature.data.id === pt.id;
      const vSummary = this.simState?.ahp?.villageSummaries?.find((v) => v.id === pt.id);

      let markerColor = '#1e293b';
      let shortLabel = pt.name_th;
      if (pt.category === 'reservoir') {
        markerColor = '#0369a1';
        shortLabel = `${pt.name_th} (${pt.normal_storage_mcm}/${pt.max_storage_mcm} MCM)`;
      } else if (pt.category === 'village') {
        markerColor = vSummary ? vSummary.fsiClass.color : '#ea580c';
        shortLabel = `ม.${pt.moo} ${pt.name_th.split(' (')[0].replace(/^ม\.\d\s*/, '')}`;
      } else if (pt.category === 'administration') {
        markerColor = '#7c3aed';
        shortLabel = 'อบต.ตาสิทธิ์';
      } else if (pt.category === 'administration_neighbor') {
        markerColor = '#64748b';
        shortLabel = 'ทต.จอมพลฯ';
      } else if (pt.category === 'landmark') {
        markerColor = '#0f766e';
        shortLabel = 'ภูระฆัง ม.2';
      }

      if (isSelected) {
        ctx.beginPath();
        ctx.arc(px, py, 13, 0, Math.PI * 2);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      ctx.beginPath();
      if (pt.category === 'reservoir') {
        ctx.rect(px - 7, py - 7, 14, 14);
      } else {
        ctx.arc(px, py, pt.category === 'village' ? 7.5 : 6, 0, Math.PI * 2);
      }
      ctx.fillStyle = markerColor;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // ป้ายชื่อจุด
      ctx.font = '600 10.5px "Segoe UI", Tahoma, sans-serif';
      const tw = ctx.measureText(shortLabel).width + 10;
      const labelY = py - 15;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
      ctx.strokeStyle = markerColor;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(px - tw / 2, labelY - 9, tw, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(shortLabel, px, labelY - 0.5);
    }

    // ป้ายระบุสถานะความโปร่งใสบนมุมแผนที่
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 315, 24, 5);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '11px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('9 พิกัดอ้างอิงจริง (EPSG:4326) | แนวคลอง/DEM เป็นโครงสังเขปสาธิต', 18, 22);

    // เข็มทิศ N
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(width - 26, 26, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', width - 26, 27);

    ctx.restore();
  }
}
