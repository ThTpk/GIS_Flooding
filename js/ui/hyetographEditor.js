/**
 * hyetographEditor.js
 * กราฟ Hyetograph ปริมาณฝน 12 ชม. ราย 15 นาที (48 ช่วง) แบบ Interactive:
 * - คลิกหรือลากปาดผ่านแท่งกราฟ 48 ช่องเพื่อปรับปริมาณฝน (มม./15 นาที)
 * - ซิงค์ 2 ทิศทางกับตารางตัวเลข 4×12 (<input type="number">)
 * - แสดง Tooltip ค่า มม./15 นาที, มม./ชม. และเกณฑ์ TMD/ศภช.
 * - วาดกราฟน้ำท่า Q_in(t) เทียบความจุระบาย Q_cap (~155.31 m3/s) และปริมาตรน้ำขังสะสม
 */

import { STEPS_15M, formatStepTimeLabel } from '../models/hyetograph15mModel.js';
import { clamp } from '../models/hydrology.js';

function classifyStepIntensityTh(mm15m) {
  const mmHr = mm15m * 4;
  if (mm15m <= 0.05) return 'ไม่มีฝน';
  if (mmHr < 10) return 'ฝนเบา (TMD)';
  if (mmHr < 35) return 'ฝนปานกลาง';
  if (mmHr < 65) return 'ฝนหนัก';
  return 'ฝนหนักมาก–วิกฤต';
}

export class HyetographEditor {
  constructor({ svgEl, hydroSvgEl, numberGridEl, hoverTipEl, onValuesChange, onSelectEditStep = null }) {
    this.svgEl = svgEl;
    this.hydroSvgEl = hydroSvgEl;
    this.numberGridEl = numberGridEl;
    this.hoverTipEl = hoverTipEl;
    this.onValuesChange = onValuesChange;
    this.onSelectEditStep = onSelectEditStep;

    this.values = new Array(STEPS_15M).fill(0);
    this.yMaxMm = 50;
    this.activeStep = null;
    this.selectedEditStep = 16;
    this.isDragging = false;
    this.numInputs = [];

    this._buildNumberInputs();
    this._bindPointerEvents();
  }

  setSelectedEditStep(k) {
    this.selectedEditStep = clamp(Math.floor(Number(k) || 0), 0, STEPS_15M - 1);
    this.renderBars();
  }

  setYMax(maxVal) {
    this.yMaxMm = maxVal > 50 ? 65 : 50;
    this.renderBars();
  }

  setValues(arr, emit = false) {
    for (let i = 0; i < STEPS_15M; i++) {
      this.values[i] = clamp(Math.round((Number(arr?.[i]) || 0) * 2) / 2, 0, 65);
      if (this.numInputs[i]) {
        this.numInputs[i].value = this.values[i].toFixed(1);
      }
    }
    const maxV = Math.max(...this.values);
    if (maxV > 50 && this.yMaxMm < 65) this.yMaxMm = 65;
    this.renderBars();
    if (emit && this.onValuesChange) this.onValuesChange([...this.values]);
  }

  setActiveStep(stepIdxOrNull) {
    this.activeStep = stepIdxOrNull;
    this.renderBars();
  }

  _buildNumberInputs() {
    if (!this.numberGridEl) return;
    this.numberGridEl.innerHTML = '';
    this.numInputs = [];
    for (let k = 0; k < STEPS_15M; k++) {
      const lblInfo = formatStepTimeLabel(k);
      const wrap = document.createElement('label');
      wrap.className = 'hyeto-num-cell';
      const title = document.createElement('span');
      title.textContent = lblInfo.endStr;
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.min = '0';
      inp.max = '65';
      inp.step = '0.5';
      inp.value = '0.0';
      inp.setAttribute('data-hyeto-step', String(k));
      inp.title = `ช่วง ${lblInfo.rangeStr} (มม./15 นาที)`;
      inp.addEventListener('input', () => {
        const val = clamp(Number(inp.value) || 0, 0, 65);
        this.values[k] = val;
        if (val > 50 && this.yMaxMm < 65) this.yMaxMm = 65;
        this.renderBars();
        if (this.onValuesChange) this.onValuesChange([...this.values]);
      });
      wrap.appendChild(title);
      wrap.appendChild(inp);
      this.numberGridEl.appendChild(wrap);
      this.numInputs.push(inp);
    }
  }

  _bindPointerEvents() {
    if (!this.svgEl) return;
    const padL = 40;
    const padR = 12;
    const padT = 18;
    const padB = 28;
    const w = 720;
    const h = 230;
    this._geom = { w, h, padL, padR, padT, padB };

    const updateFromClient = (clientX, clientY, commitValue) => {
      const rect = this.svgEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const xSvg = ((clientX - rect.left) / rect.width) * w;
      const ySvg = ((clientY - rect.top) / rect.height) * h;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const k = clamp(Math.floor(((xSvg - padL) / plotW) * STEPS_15M), 0, STEPS_15M - 1);
      const valRaw = clamp(((padT + plotH - ySvg) / plotH) * this.yMaxMm, 0, this.yMaxMm);
      const snapped = Math.round(valRaw * 2) / 2;

      if (commitValue) {
        this.selectedEditStep = k;
        this.values[k] = snapped;
        if (this.numInputs[k]) this.numInputs[k].value = snapped.toFixed(1);
        this.renderBars();
        if (this.onSelectEditStep) this.onSelectEditStep(k, snapped);
        if (this.onValuesChange) this.onValuesChange([...this.values]);
      }

      const shownVal = commitValue ? snapped : this.values[k];
      const lbl = formatStepTimeLabel(k);
      if (this.hoverTipEl) {
        this.hoverTipEl.textContent = `ช่วง ${lbl.rangeStr} | ${shownVal.toFixed(1)} มม./15 นาที (~${(shownVal * 4).toFixed(0)} มม./ชม.) — ${classifyStepIntensityTh(shownVal)}`;
      }
    };

    this.svgEl.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      try { this.svgEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      updateFromClient(e.clientX, e.clientY, true);
    });
    this.svgEl.addEventListener('pointermove', (e) => {
      updateFromClient(e.clientX, e.clientY, this.isDragging);
    });
    const endDrag = () => { this.isDragging = false; };
    this.svgEl.addEventListener('pointerup', endDrag);
    this.svgEl.addEventListener('pointercancel', endDrag);
  }

  renderBars() {
    if (!this.svgEl) return;
    const { w, h, padL, padR, padT, padB } = this._geom;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const barW = plotW / STEPS_15M;

    const yTicks = this.yMaxMm > 50 ? [0, 15, 30, 45, 65] : [0, 10, 20, 30, 40, 50];
    const gridLines = yTicks.map((tv) => {
      const y = padT + plotH - (tv / this.yMaxMm) * plotH;
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${w - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1" />
        <text x="${padL - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="#64748b">${tv}</text>
      `;
    }).join('');

    const hourTicks = [];
    for (let hr = 0; hr <= 12; hr += 2) {
      const x = padL + (hr / 12) * plotW;
      hourTicks.push(`
        <line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${h - padB}" stroke="#e2e8f0" stroke-dasharray="2,3" stroke-width="1" />
        <text x="${x.toFixed(1)}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#475569">${hr} ชม.</text>
      `);
    }

    const bars = this.values.map((val, k) => {
      const x = padL + k * barW + 1;
      const bw = Math.max(3, barW - 2);
      const bh = clamp((val / this.yMaxMm) * plotH, 0, plotH);
      const y = padT + plotH - bh;
      const isCur = this.activeStep === k;
      const isSelected = this.selectedEditStep === k;
      let fill = '#38bdf8';
      if (val >= 16) fill = '#1d4ed8';
      else if (val >= 8) fill = '#0284c7';
      else if (val >= 3) fill = '#0ea5e9';
      if (isCur) fill = '#f97316';
      const clickPad = `<rect x="${(padL + k * barW).toFixed(1)}" y="${padT}" width="${barW.toFixed(1)}" height="${plotH}" fill="transparent" />`;
      const bar = bh > 0
        ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${fill}" opacity="${isCur ? '1' : '0.88'}" />`
        : '';
      return clickPad + bar;
    }).join('');

    const selectedBand = this.selectedEditStep !== null && this.selectedEditStep >= 0 && this.selectedEditStep < STEPS_15M
      ? `<rect x="${(padL + this.selectedEditStep * barW).toFixed(1)}" y="${padT}" width="${barW.toFixed(1)}" height="${plotH}" fill="rgba(29,78,216,0.12)" stroke="#1d4ed8" stroke-width="1.4" stroke-dasharray="3,2" />`
      : '';

    const activeBand = this.activeStep !== null && this.activeStep >= 0 && this.activeStep < STEPS_15M
      ? `<rect x="${(padL + this.activeStep * barW).toFixed(1)}" y="${padT}" width="${barW.toFixed(1)}" height="${plotH}" fill="rgba(249,115,22,0.14)" stroke="#f97316" stroke-width="1" />`
      : '';

    this.svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.svgEl.innerHTML = `
      <rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff" rx="6" />
      ${gridLines}
      ${hourTicks.join('')}
      ${selectedBand}
      ${activeBand}
      ${bars}
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${h - padB}" stroke="#94a3b8" stroke-width="1.2" />
      <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="#94a3b8" stroke-width="1.2" />
      <text x="12" y="${(padT + plotH / 2).toFixed(1)}" transform="rotate(-90 12 ${(padT + plotH / 2).toFixed(1)})" text-anchor="middle" font-size="10" fill="#475569">มม./15 นาที</text>
    `;
  }

  renderHydrograph(hyetoResult, highlightStep = null) {
    if (!this.hydroSvgEl || !hyetoResult?.steps?.length) return;
    const w = 520;
    const h = 230;
    const padL = 44;
    const padR = 46;
    const padT = 18;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const steps = hyetoResult.steps;
    const qCap = hyetoResult.qCapEff || 155.31;
    const maxQ = Math.max(qCap * 1.18, hyetoResult.peakQInCms * 1.12, 20);
    const maxPond = Math.max(hyetoResult.maxPondM3 * 1.15, 10000);

    const toX = (k) => padL + ((k + 0.5) / STEPS_15M) * plotW;
    const toYq = (q) => padT + plotH - (q / maxQ) * plotH;
    const toYv = (v) => padT + plotH - (v / maxPond) * plotH;

    const qPts = steps.map((s) => `${toX(s.k).toFixed(1)},${toYq(s.qInTotalCms).toFixed(1)}`).join(' ');
    const vPts = steps.map((s) => `${toX(s.k).toFixed(1)},${toYv(s.vPondM3).toFixed(1)}`).join(' ');
    const vArea = `${toX(0).toFixed(1)},${(padT + plotH).toFixed(1)} ${vPts} ${toX(STEPS_15M - 1).toFixed(1)},${(padT + plotH).toFixed(1)}`;
    const capY = toYq(qCap);

    const cursorLine = highlightStep !== null && highlightStep >= 0
      ? `<line x1="${toX(highlightStep).toFixed(1)}" y1="${padT}" x2="${toX(highlightStep).toFixed(1)}" y2="${padT + plotH}" stroke="#f97316" stroke-width="2" />`
      : '';

    const xLbls = [0, 12, 24, 36, 47].map((k) =>
      `<text x="${toX(k).toFixed(1)}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#475569">${Math.round(((k + 1) * 15) / 60)} ชม.</text>`
    ).join('');

    this.hydroSvgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.hydroSvgEl.innerHTML = `
      <rect x="0" y="0" width="${w}" height="${h}" fill="#ffffff" rx="6" />
      <polygon points="${vArea}" fill="rgba(56, 189, 248, 0.24)" />
      <polyline points="${vPts}" fill="none" stroke="#0ea5e9" stroke-width="1.6" stroke-dasharray="3,2" />
      <line x1="${padL}" y1="${capY.toFixed(1)}" x2="${w - padR}" y2="${capY.toFixed(1)}" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="5,3" />
      <text x="${w - padR - 4}" y="${Math.max(padT + 10, capY - 4).toFixed(1)}" text-anchor="end" font-size="10" font-weight="700" fill="#dc2626">Q_cap ${qCap.toFixed(1)} m³/s</text>
      <polyline points="${qPts}" fill="none" stroke="#1d4ed8" stroke-width="2.4" />
      ${cursorLine}
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1.2" />
      <line x1="${padL}" y1="${padT + plotH}" x2="${w - padR}" y2="${padT + plotH}" stroke="#94a3b8" stroke-width="1.2" />
      <text x="${padL - 4}" y="${padT + 8}" text-anchor="end" font-size="9.5" fill="#1d4ed8">${maxQ.toFixed(0)}</text>
      <text x="${padL - 4}" y="${padT + plotH}" text-anchor="end" font-size="9.5" fill="#64748b">0</text>
      <text x="${w - padR + 4}" y="${padT + 8}" text-anchor="start" font-size="9" fill="#0284c7">${(maxPond / 1000).toFixed(0)}k m³</text>
      ${xLbls}
      <text x="${padL + 4}" y="${padT + 10}" font-size="9.5" font-weight="700" fill="#1d4ed8">── Q_in (m³/s)  ▒ น้ำขัง V_pond (m³)</text>
    `;
  }
}
