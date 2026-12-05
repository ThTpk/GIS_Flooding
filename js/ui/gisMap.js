/**
 * gisMap.js
 * แผนที่ GIS จริงของพื้นที่ อบต.ตาสิทธิ์ ด้วย Leaflet (OSM / Esri Satellite / OpenTopoMap)
 * รองรับการเปิด-ปิด Layer: ความสูงพื้นที่ (m MSL), พื้นที่น้ำท่วมตามระดับ ม.รทก., AHP FSI 5 ระดับ, จุดอ้างอิงจริง 9 จุด, อ่างเก็บน้ำ, คลอง/ทล.3138/D8, LULC, TWI
 */

export class TasitGisMap {
  constructor(mapContainerEl, inspectorEl, coordsReadoutEl, tasitParams, demData, grid) {
    this.container = mapContainerEl;
    this.inspectorEl = inspectorEl;
    this.coordsReadoutEl = coordsReadoutEl;
    this.tasitParams = tasitParams;
    this.demData = demData;
    this.grid = grid;

    this.layers = {
      dem_elevation_msl: true,
      inundation_msl: true,
      flood_risk_heatmap: false,
      verified_points: true,
      reservoir_ref: true,
      canal_flow: true,
      land_use: false,
      twi_layer: false
    };

    this.simState = null;
    this.mslAssessment = null;
    this.map = null;
    this.basemaps = {};
    this.activeBasemapKey = 'osm';
    this.overlayGroups = {};

    this._initLeaflet();
  }

  _initLeaflet() {
    if (typeof window.L === 'undefined') {
      this.container.innerHTML = '<div style="padding:20px;color:#b91c1c;">ไม่สามารถโหลด Leaflet Map ได้ (อาจไม่มีอินเทอร์เน็ต)</div>';
      return;
    }
    const L = window.L;
    const center = this.tasitParams.spatial_reference.map_center;

    this.map = L.map(this.container, {
      center: [center.lat, center.lon],
      zoom: 12,
      zoomControl: false
    });

    this.basemaps = {
      osm: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }),
      satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 18,
        attribution: 'Tiles &copy; Esri'
      }),
      topo: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        maxZoom: 17,
        attribution: '&copy; OpenTopoMap (CC-BY-SA)'
      })
    };
    this.basemaps.osm.addTo(this.map);

    L.control.scale({ metric: true, imperial: false }).addTo(this.map);

    // สร้าง LayerGroup สำหรับแต่ละชั้นข้อมูลที่เปิด-ปิดได้
    for (const key of Object.keys(this.layers)) {
      this.overlayGroups[key] = L.layerGroup();
      if (this.layers[key]) {
        this.overlayGroups[key].addTo(this.map);
      }
    }

    this.map.on('mousemove', (e) => {
      if (this.coordsReadoutEl) {
        const elev = this._lookupElevationAt(e.latlng.lat, e.latlng.lng);
        const elevText = elev !== null ? ` | ความสูง ~${elev.toFixed(0)} ม.รทก.` : '';
        this.coordsReadoutEl.textContent = `EPSG:4326 | ${e.latlng.lat.toFixed(5)}°N, ${e.latlng.lng.toFixed(5)}°E${elevText}`;
      }
    });

    this.map.on('click', (e) => {
      this._inspectCoordinate(e.latlng.lat, e.latlng.lng);
    });
  }

  _lookupElevationAt(lat, lng) {
    if (!this.grid) return null;
    const { min_lng, max_lng, min_lat, max_lat } = this.grid.bounds;
    const col = Math.floor(((lng - min_lng) / (max_lng - min_lng)) * this.grid.cols);
    const row = Math.floor(((max_lat - lat) / (max_lat - min_lat)) * this.grid.rows);
    if (col >= 0 && col < this.grid.cols && row >= 0 && row < this.grid.rows) {
      return this.grid.cells[row * this.grid.cols + col].elevationM;
    }
    return null;
  }

  setBasemap(key) {
    if (!this.map || !this.basemaps[key] || key === this.activeBasemapKey) return;
    if (this.basemaps[this.activeBasemapKey]) {
      this.map.removeLayer(this.basemaps[this.activeBasemapKey]);
    }
    this.basemaps[key].addTo(this.map);
    this.activeBasemapKey = key;
  }

  setLayerVisible(layerId, visible) {
    this.layers[layerId] = visible;
    if (!this.map || !this.overlayGroups[layerId]) return;
    if (visible) {
      this.overlayGroups[layerId].addTo(this.map);
    } else {
      this.map.removeLayer(this.overlayGroups[layerId]);
    }
  }

  zoomBy(delta) {
    if (!this.map) return;
    if (delta > 1) this.map.zoomIn();
    else this.map.zoomOut();
  }

  resetView() {
    if (!this.map) return;
    const center = this.tasitParams.spatial_reference.map_center;
    this.map.setView([center.lat, center.lon], 12);
  }

  setData(grid, simState, mslAssessment) {
    this.grid = grid;
    this.simState = simState;
    this.mslAssessment = mslAssessment;
    this.render();
  }

  _elevationColor(elevM) {
    // Hypsometric color ramp (23 - 179 m MSL)
    if (elevM < 45) return '#0ea5e9';
    if (elevM < 60) return '#22c55e';
    if (elevM < 75) return '#84cc16';
    if (elevM < 90) return '#eab308';
    if (elevM < 110) return '#f97316';
    return '#b91c1c';
  }

  _inundationDepthColor(depthM) {
    if (depthM <= 0) return 'transparent';
    if (depthM < 1.5) return '#38bdf8';
    if (depthM < 5.0) return '#0284c7';
    if (depthM < 12.0) return '#1d4ed8';
    return '#312e81';
  }

  _inspectCoordinate(lat, lng) {
    if (!this.grid) return;
    const { min_lng, max_lng, min_lat, max_lat } = this.grid.bounds;
    const col = Math.floor(((lng - min_lng) / (max_lng - min_lng)) * this.grid.cols);
    const row = Math.floor(((max_lat - lat) / (max_lat - min_lat)) * this.grid.rows);
    if (col >= 0 && col < this.grid.cols && row >= 0 && row < this.grid.rows) {
      const cell = this.grid.cells[row * this.grid.cols + col];
      const village = this.simState?.ahp?.villageSummaries?.find((v) => v.id === cell.villageId) || null;
      const lulcItem = this.tasitParams.hydrology_and_hydraulics.scs_cn_table_tr55.classes.find((c) => c.id === cell.lulcClass);
      const floodLevel = this.mslAssessment?.floodLevelMsl ?? 0;
      const mslStatus = cell.isFloodedByMsl
        ? `<strong style="color:#1d4ed8">ท่วมลึก ${cell.mslFloodDepthM.toFixed(1)} ม.</strong> (ที่ระดับ ${floodLevel.toFixed(1)} ม.รทก.)`
        : `<strong style="color:#16a34a">พ้นน้ำ +${(cell.elevationM - floodLevel).toFixed(1)} ม.</strong>`;

      this.inspectorEl.innerHTML = `
        <div class="inspector-title">จุดบนแผนที่ (${cell.lat.toFixed(4)}°N, ${cell.lng.toFixed(4)}°E) — ${village ? village.name : 'พื้นที่ลุ่มน้ำ'} <span class="badge-verified">DEM จริง m MSL</span></div>
        <div class="inspector-meta">
          <span>ความสูงพื้นที่: <strong>${cell.elevationM.toFixed(1)} ม.รทก. (m MSL)</strong></span>
          <span>สถานะน้ำท่วม ม.รทก.: ${mslStatus}</span>
          <span>FSI (AHP): <strong style="color:${cell.fsiClass?.color}">${cell.fsiScore?.toFixed(2)} (${cell.fsiClass?.label_th})</strong></span>
          <span>ความลาดชัน: <strong>${cell.slopePct.toFixed(2)}%</strong></span>
          <span>TWI: <strong>${cell.twi.toFixed(2)}</strong></span>
          <span>LULC (สาธิต): <strong>${lulcItem?.name_th || cell.lulcClass}</strong></span>
        </div>
        <p class="inspector-note"><strong>แหล่งอ้างอิง DEM:</strong> ${this.demData?._meta?.source || 'Copernicus DEM GLO-90'} (${this.demData?._meta?.resolution_note || ''})</p>
      `;
    }
  }

  _inspectVerifiedPoint(pt) {
    const vSummary = this.simState?.ahp?.villageSummaries?.find((v) => v.id === pt.id);
    const mslItem = this.mslAssessment?.verifiedAssessment?.find((a) => a.id === pt.id);
    const floodLevel = this.mslAssessment?.floodLevelMsl ?? 0;

    let extraHtml = '';
    if (mslItem) {
      extraHtml += `<span>ความสูงพื้นดิน: <strong>${mslItem.groundMsl.toFixed(1)} ม.รทก. (m MSL)</strong></span>`;
      extraHtml += mslItem.isFlooded
        ? `<span>ที่ระดับ ${floodLevel.toFixed(1)} ม.รทก.: <strong style="color:#dc2626">ท่วมลึก ${mslItem.depthM.toFixed(1)} ม.</strong></span>`
        : `<span>ที่ระดับ ${floodLevel.toFixed(1)} ม.รทก.: <strong style="color:#16a34a">ปลอดภัย (+${mslItem.clearanceM.toFixed(1)} ม.)</strong></span>`;
    }
    if (pt.category === 'reservoir') {
      extraHtml += `
        <span>ความจุปกติ/สูงสุด: <strong>${pt.normal_storage_mcm} / ${pt.max_storage_mcm} ล้าน ลบ.ม.</strong></span>
        <span>รับน้ำ: <strong>${pt.catchment_area_sqkm} ตร.กม.</strong></span>
        ${pt.spillway_capacity_cms ? `<span>Spillway: <strong>${pt.spillway_capacity_cms} ลบ.ม./วิ</strong></span>` : ''}
      `;
    } else if (vSummary) {
      extraHtml += `<span>FSI (AHP): <strong style="color:${vSummary.fsiClass.color}">${vSummary.fsiScore.toFixed(2)} (${vSummary.fsiClass.label_th})</strong></span>`;
    }

    this.inspectorEl.innerHTML = `
      <div class="inspector-title">${pt.name_th} <span class="badge-verified">พิกัดจริง (Verified)</span></div>
      <div class="inspector-meta">
        <span>พิกัด: <strong>${pt.lat.toFixed(5)}°N, ${pt.lon.toFixed(5)}°E</strong></span>
        ${extraHtml}
      </div>
      <p class="inspector-note">${pt.address || pt.notes || ''} | <strong>แหล่งอ้างอิง:</strong> ${pt.source} &amp; Copernicus DEM (m MSL)</p>
    `;
  }

  render() {
    if (!this.map || typeof window.L === 'undefined' || !this.grid) return;
    const L = window.L;

    Object.values(this.overlayGroups).forEach((g) => g.clearLayers());

    const lulcColors = {
      industrial: '#64748b',
      residential_dense: '#f472b6',
      residential_medium: '#fb923c',
      agriculture_row: '#a3e635',
      forest_good: '#15803d'
    };

    // 1. วาดกริดลงแต่ละ LayerGroup ที่เปิดได้
    for (const cell of this.grid.cells) {
      const cellBounds = [
        [cell.lat - cell.dLat / 2, cell.lng - cell.dLng / 2],
        [cell.lat + cell.dLat / 2, cell.lng + cell.dLng / 2]
      ];

      // Layer: ความสูงพื้นที่จากระดับน้ำทะเลปานกลาง (m MSL)
      L.rectangle(cellBounds, {
        stroke: true,
        color: '#475569',
        weight: 0.3,
        opacity: 0.25,
        fillColor: this._elevationColor(cell.elevationM),
        fillOpacity: 0.42
      })
        .on('click', () => this._inspectCoordinate(cell.lat, cell.lng))
        .bindTooltip(`ความสูง: ${cell.elevationM.toFixed(0)} ม.รทก.`, { sticky: true })
        .addTo(this.overlayGroups.dem_elevation_msl);

      // Layer: พื้นที่น้ำท่วมตามระดับน้ำทะเลปานกลาง (Flood Inundation @ H m MSL)
      if (cell.isFloodedByMsl) {
        L.rectangle(cellBounds, {
          stroke: true,
          color: '#1e3a8a',
          weight: 0.6,
          opacity: 0.55,
          fillColor: this._inundationDepthColor(cell.mslFloodDepthM),
          fillOpacity: 0.58
        })
          .on('click', () => this._inspectCoordinate(cell.lat, cell.lng))
          .bindTooltip(`ท่วมลึก ~${cell.mslFloodDepthM.toFixed(1)} ม. (พื้นดิน ${cell.elevationM.toFixed(0)} ม.รทก.)`, { sticky: true })
          .addTo(this.overlayGroups.inundation_msl);
      }

      // Layer: แผนที่ความเสี่ยง AHP FSI 5 ระดับ
      if (cell.fsiClass) {
        L.rectangle(cellBounds, {
          stroke: false,
          fillColor: cell.fsiClass.color,
          fillOpacity: 0.46
        })
          .on('click', () => this._inspectCoordinate(cell.lat, cell.lng))
          .addTo(this.overlayGroups.flood_risk_heatmap);
      }

      // Layer: การใช้ที่ดิน LULC (สาธิต)
      L.rectangle(cellBounds, {
        stroke: false,
        fillColor: lulcColors[cell.lulcClass] || '#cbd5e1',
        fillOpacity: 0.40
      })
        .on('click', () => this._inspectCoordinate(cell.lat, cell.lng))
        .addTo(this.overlayGroups.land_use);

      // Layer: ดัชนี TWI
      const twiNorm = Math.min(1, Math.max(0, (cell.twi - 4) / 10));
      L.rectangle(cellBounds, {
        stroke: false,
        fillColor: '#0284c7',
        fillOpacity: 0.1 + twiNorm * 0.55
      })
        .on('click', () => this._inspectCoordinate(cell.lat, cell.lng))
        .addTo(this.overlayGroups.twi_layer);
    }

    // 2. Layer: แนวคลองสังเขป, ทล.3138 และทิศทางไหล D8
    const polylines = this.tasitParams.spatial_reference.demo_schematic_polylines;
    for (const hwy of polylines.highways) {
      L.polyline(hwy.coordinates, { color: '#44403c', weight: 4, dashArray: '8, 5' })
        .on('click', () => {
          this.inspectorEl.innerHTML = `
            <div class="inspector-title">${hwy.name_th} <span class="badge-demo">Demo / Schematic Geometry</span></div>
            <div class="inspector-meta"><span>บทบาท: <strong>${hwy.role}</strong></span></div>
            <p class="inspector-note">${polylines.warning_th}</p>
          `;
        })
        .addTo(this.overlayGroups.canal_flow);
    }

    for (const canal of polylines.canals) {
      L.polyline(canal.coordinates, {
        color: canal.id.includes('pluak') ? '#0284c7' : '#38bdf8',
        weight: canal.id.includes('pluak') ? 4.5 : 3.2
      })
        .on('click', () => {
          this.inspectorEl.innerHTML = `
            <div class="inspector-title">${canal.name_th} <span class="badge-demo">Demo / Schematic Geometry</span></div>
            <p class="inspector-note">${polylines.warning_th}</p>
          `;
        })
        .addTo(this.overlayGroups.canal_flow);
    }

    // ลูกศรทิศทางการไหล D8 บนกริด
    for (const cell of this.grid.cells) {
      if (cell.row % 2 !== 0 || cell.col % 2 !== 0) continue;
      const [vx, vy] = cell.flowVec;
      if (vx === 0 && vy === 0) continue;
      const endLat = cell.lat - vy * 0.0038;
      const endLng = cell.lng + vx * 0.0038;
      L.polyline([[cell.lat, cell.lng], [endLat, endLng]], {
        color: '#0e7490',
        weight: 1.4,
        opacity: 0.72
      }).addTo(this.overlayGroups.canal_flow);
    }

    // 3. Layer: จุดอ้างอิงจริง 9 จุด (verified_points) & อ่างเก็บน้ำ
    for (const pt of this.tasitParams.spatial_reference.verified_points) {
      const mslItem = this.mslAssessment?.verifiedAssessment?.find((a) => a.id === pt.id);
      const isFlooded = mslItem?.isFlooded;
      const targetGroup = pt.category === 'reservoir'
        ? this.overlayGroups.reservoir_ref
        : this.overlayGroups.verified_points;

      let fillColor = '#7c3aed';
      if (pt.category === 'reservoir') fillColor = '#0369a1';
      else if (pt.category === 'village') fillColor = isFlooded ? '#dc2626' : '#16a34a';
      else if (pt.category === 'administration') fillColor = isFlooded ? '#dc2626' : '#7c3aed';
      else if (pt.category === 'administration_neighbor') fillColor = '#64748b';
      else if (pt.category === 'landmark') fillColor = '#0f766e';

      const mslTxt = mslItem ? `${mslItem.groundMsl.toFixed(0)} ม.รทก.` : '';
      const statusTxt = mslItem
        ? (isFlooded ? `ท่วม ${mslItem.depthM.toFixed(1)} ม.` : 'พ้นน้ำ')
        : '';

      const marker = L.circleMarker([pt.lat, pt.lon], {
        radius: pt.category === 'reservoir' ? 9 : 7.5,
        color: '#ffffff',
        weight: 2,
        fillColor,
        fillOpacity: 0.95
      });

      const shortName = pt.name_th.split(' (')[0];
      marker.bindTooltip(`${shortName} (${mslTxt} | ${statusTxt})`, {
        permanent: pt.category === 'village' || pt.category === 'administration' || pt.category === 'reservoir',
        direction: 'top',
        className: isFlooded ? 'map-label-flooded' : 'map-label-normal'
      });

      marker.on('click', () => this._inspectVerifiedPoint(pt));
      marker.addTo(targetGroup);
    }
  }
}
