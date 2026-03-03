/* ============================================================
   calendar.js — Monthly calendar view
   ============================================================ */
'use strict';

const CalendarView = (() => {
  let year  = new Date().getFullYear();
  let month = new Date().getMonth(); // 0-indexed
  let selectedDate = Storage.today();

  const MONTHS = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];

  /* ---- Init ---- */
  function init() {
    _bindEvents();
    render();
  }

  /* ---- Render ---- */
  function render() {
    _renderGrid();
    _renderSidebar(selectedDate);
    _updateLabel();
  }

  function refresh() {
    render();
  }

  function _updateLabel() {
    const el = document.getElementById('calMonthLabel');
    if (el) el.textContent = `${MONTHS[month]} ${year}`;
  }

  function _renderGrid() {
    const grid  = document.getElementById('calGrid');
    if (!grid) return;

    const firstDay = new Date(year, month, 1).getDay();
    const daysIn   = new Date(year, month + 1, 0).getDate();
    const today    = Storage.today();
    const tasks    = Storage.getTasks ? Storage.getTasks() : [];

    let html = '';

    // Previous month padding
    const prevDays = new Date(year, month, 0).getDate();
    for (let i = firstDay - 1; i >= 0; i--) {
      html += `<div class="cal-day other-month"><span>${prevDays - i}</span></div>`;
    }

    for (let d = 1; d <= daysIn; d++) {
      const dateStr  = _padDate(year, month + 1, d);
      const isToday  = dateStr === today;
      const isSel    = dateStr === selectedDate;
      const dayTasks = tasks.filter(t => t.dueDate === dateStr);
      const doneTasks = dayTasks.filter(t => t.done);
      const hasTasks = dayTasks.length > 0;
      const habitPct = HabitsManager.getCompletionForDate(dateStr);
      const allDone  = hasTasks && doneTasks.length === dayTasks.length;

      let cls = 'cal-day';
      if (isToday) cls += ' today';
      if (isSel && !isToday) cls += ' selected';
      if (isSel && isToday)  cls += ' selected';
      if (hasTasks) cls += allDone ? ' completed-day' : ' has-tasks';

      const score = _productivityScore(dateStr, dayTasks, habitPct);
      const scoreHtml = dateStr <= today && score > 0
        ? `<div class="cal-day-score">${score}</div>`
        : '';

      html += `
        <div class="${cls}" data-date="${dateStr}">
          <span>${d}</span>
          ${scoreHtml}
        </div>
      `;
    }

    // Next month padding
    const total = firstDay + daysIn;
    const remaining = total % 7 === 0 ? 0 : 7 - (total % 7);
    for (let i = 1; i <= remaining; i++) {
      html += `<div class="cal-day other-month"><span>${i}</span></div>`;
    }

    grid.innerHTML = html;

    grid.querySelectorAll('.cal-day:not(.empty):not(.other-month)').forEach(el => {
      el.addEventListener('click', () => {
        selectedDate = el.dataset.date;
        render();
      });
    });
  }

  function _renderSidebar(dateStr) {
    const label    = document.getElementById('calSelectedLabel');
    const container = document.getElementById('calDayTasks');
    if (!label || !container) return;

    const tasks = (Storage.getTasks ? Storage.getTasks() : []).filter(t => t.dueDate === dateStr);

    const d = new Date(dateStr + 'T00:00:00');
    label.textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

    const habitPct = HabitsManager.getCompletionForDate(dateStr);

    if (tasks.length === 0 && habitPct === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📅</div>
          <p>No tasks for this date.</p>
        </div>
        <button class="cal-add-btn" data-action="add-for-date" data-date="${dateStr}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          Add Task
        </button>
      `;
    } else {
      container.innerHTML = `
        ${habitPct > 0 ? `
          <div style="background:var(--bg-card);border-radius:var(--radius-md);padding:10px 12px;margin-bottom:10px;font-size:0.8rem">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
              <span style="color:var(--text-secondary)">Habit completion</span>
              <span style="color:var(--accent-teal);font-weight:700">${habitPct}%</span>
            </div>
            <div class="progress-bar"><div class="progress-fill" style="width:${habitPct}%"></div></div>
          </div>
        ` : ''}
        ${tasks.map(t => `
          <div class="cal-task-item ${t.done ? 'done' : ''}" style="border-left-color:${_priorityColor(t.priority)}">
            <div style="flex:1">
              <div class="cal-task-title" style="font-size:0.825rem;font-weight:500">${_esc(t.title)}</div>
              <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px">${t.category} · ${_priorityLabel(t.priority)}</div>
            </div>
            ${t.done ? '<span style="color:var(--accent-teal);font-size:0.8rem">✓</span>' : ''}
          </div>
        `).join('')}
        <button class="cal-add-btn" data-action="add-for-date" data-date="${dateStr}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path d="M12 5v14M5 12h14"/>
          </svg>
          Add Task
        </button>
      `;
    }

    // Bind add button
    container.querySelector('[data-action="add-for-date"]')?.addEventListener('click', (e) => {
      TodoManager.openAddModal(e.currentTarget.dataset.date);
    });
  }

  function _productivityScore(dateStr, tasks, habitPct) {
    if (tasks.length === 0 && habitPct === 0) return 0;
    const taskScore  = tasks.length > 0 ? Math.round((tasks.filter(t => t.done).length / tasks.length) * 60) : 0;
    const habitScore = Math.round(habitPct * 0.4);
    return taskScore + habitScore;
  }

  /* ---- Events ---- */
  function _bindEvents() {
    document.getElementById('calPrev')?.addEventListener('click', () => {
      month--;
      if (month < 0) { month = 11; year--; }
      render();
    });

    document.getElementById('calNext')?.addEventListener('click', () => {
      month++;
      if (month > 11) { month = 0; year++; }
      render();
    });
  }

  /* ---- Helpers ---- */
  function _padDate(y, m, d) {
    return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  }

  function _esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function _priorityColor(p) {
    return p === 'high' ? 'var(--accent-red)' : p === 'medium' ? '#fbbf24' : 'var(--accent-green)';
  }

  function _priorityLabel(p) {
    return p === 'high' ? '🔴 High' : p === 'medium' ? '🟡 Medium' : '🟢 Low';
  }

  return { init, render, refresh };
})();
