/**
 * actionCenter.js
 * ศูนย์บริหารจัดการน้ำท่วม 3 ระยะ เชื่อมโยงเกณฑ์เตือนภัย ศภช. และบันทึกสถานะใน localStorage (tasit_ics_ops_state_v1)
 */

import { loadIcsOpsState, saveIcsOpsState } from '../models/icsEscalation.js';

export class FloodActionCenter {
  constructor(containerEl, checklistsData) {
    this.containerEl = containerEl;
    this.data = checklistsData;
    const savedOps = loadIcsOpsState();
    this.checkedIds = new Set(savedOps.checked_action_center_tasks || []);
    this.role = 'official';
    this.currentEws = null;
    this.currentEscalation = null;
  }

  setRole(role) {
    this.role = role;
    if (this.currentEws) this.render(this.currentEws, this.currentEscalation);
  }

  _persistChecked() {
    const ops = loadIcsOpsState();
    ops.checked_action_center_tasks = Array.from(this.checkedIds);
    saveIcsOpsState(ops);
  }

  clearChecked() {
    this.checkedIds.clear();
    this._persistChecked();
    if (this.currentEws) this.render(this.currentEws, this.currentEscalation);
  }

  render(ews, escalation = null) {
    this.currentEws = ews;
    this.currentEscalation = escalation;
    const banner = this.data.ews_guidance[ews.id] || this.data.ews_guidance.normal;
    const isOfficial = this.role === 'official';

    const phasesHtml = this.data.phases.map((phase) => {
      const isHighlighted = phase.active_on_ews.includes(ews.id);
      const tasks = isOfficial ? phase.official_tasks : phase.citizen_tasks;

      const tasksHtml = tasks.map((task) => {
        const checked = this.checkedIds.has(task.id) ? 'checked' : '';
        return `
          <label class="checklist-item ${task.priority === 'high' ? 'priority-high' : ''}">
            <input type="checkbox" data-task-id="${task.id}" ${checked} />
            <span>${task.text}</span>
          </label>
        `;
      }).join('');

      return `
        <div class="phase-block ${isHighlighted ? 'phase-active' : ''}">
          <div class="phase-header">
            <span>${phase.title}</span>
            ${isHighlighted ? '<span class="phase-tag">แนะนำปฏิบัติตามเกณฑ์ปัจจุบัน</span>' : ''}
          </div>
          <div class="citation-line">อ้างอิง: ${phase.source}</div>
          <div class="checklist-group">${tasksHtml}</div>
        </div>
      `;
    }).join('');

    const icsPill = escalation
      ? `<span class="matrix-pill" style="background:${escalation.levelMeta.badgeBg};color:${escalation.levelMeta.badgeText};border:1px solid ${escalation.levelMeta.color};margin-left:6px;">ICS ${escalation.levelMeta.label_th}</span>`
      : '';

    this.containerEl.innerHTML = `
      <div class="action-banner" style="border-left: 5px solid ${ews.color}">
        <div class="action-banner-title">${banner.title}${icsPill}</div>
        <div class="action-banner-summary">${banner.summary}</div>
        <div class="action-role-note">มุมมอง: <strong>${isOfficial ? 'เจ้าหน้าที่พื้นที่ศึกษา ต.ตาสิทธิ์ (กอปภ.พื้นที่)' : 'ประชาชน ต.ตาสิทธิ์'}</strong> (บันทึกอัตโนมัติใน localStorage)</div>
        <div class="citation-line">อ้างอิง: ${banner.source} | <a href="https://www.thaiwater.net" target="_blank" rel="noopener noreferrer">ศภช./สสน.</a> • <a href="https://www.rid.go.th" target="_blank" rel="noopener noreferrer">กรมชลประทาน</a> • <a href="https://hdms.doh.go.th" target="_blank" rel="noopener noreferrer">ทล. HDMS</a></div>
      </div>
      <div class="phases-list">${phasesHtml}</div>
    `;

    this.containerEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', (e) => {
        const id = e.target.getAttribute('data-task-id');
        if (e.target.checked) this.checkedIds.add(id);
        else this.checkedIds.delete(id);
        this._persistChecked();
      });
    });
  }
}
