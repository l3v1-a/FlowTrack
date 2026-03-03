/* ============================================================
   habits.js — Daily habit tracker module
   ============================================================ */
'use strict';

const HabitsManager = (() => {
  let habits  = [];
  let logs    = {};    // { 'YYYY-MM-DD': { habitId: count } }
  let editingId = null;

  /* ---- Init ---- */
  function init() {
    habits = Storage.getHabits();
    logs   = Storage.getHabitLogs();
    _bindEvents();
    // Bind habit-item click delegation ONCE on the static container
    const list = document.getElementById('habitList');
    if (list) _bindHabitItemEvents(list);
    render();
  }

  /* ---- CRUD ---- */
  function addHabit(data) {
    const h = {
      id:        crypto.randomUUID(),
      name:      data.name.trim(),
      icon:      data.icon || '⭐',
      category:  data.category || 'Other',
      target:    parseInt(data.target, 10) || 1,
      createdAt: new Date().toISOString(),
    };
    habits.push(h);
    _save();
    render();
    Notifications.success(`Habit "${h.name}" added!`);
    return h;
  }

  function editHabit(id, data) {
    const h = habits.find(x => x.id === id);
    if (!h) return;
    Object.assign(h, {
      name:     data.name.trim(),
      icon:     data.icon || '⭐',
      category: data.category,
      target:   parseInt(data.target, 10) || 1,
    });
    _save();
    render();
    Notifications.info('Habit updated.');
  }

  function deleteHabit(id) {
    habits = habits.filter(h => h.id !== id);
    _save();
    render();
    Notifications.warning('Habit deleted.');
  }

  /* ---- Logging ---- */
  function increment(habitId, dateStr) {
    const d   = dateStr || Storage.today();
    if (!logs[d]) logs[d] = {};
    const h   = habits.find(x => x.id === habitId);
    if (!h) return;
    const cur = logs[d][habitId] || 0;
    logs[d][habitId] = cur + 1;
    Storage.setHabitLogs(logs);
    render();
    if (logs[d][habitId] >= h.target) Notifications.success(`🎉 "${h.name}" complete!`);
  }

  function decrement(habitId, dateStr) {
    const d = dateStr || Storage.today();
    if (!logs[d]) return;
    logs[d][habitId] = Math.max(0, (logs[d][habitId] || 0) - 1);
    Storage.setHabitLogs(logs);
    render();
  }

  function getCount(habitId, dateStr) {
    const d = dateStr || Storage.today();
    return (logs[d] && logs[d][habitId]) || 0;
  }

  function isCompleted(habitId, dateStr) {
    const h = habits.find(x => x.id === habitId);
    if (!h) return false;
    return getCount(habitId, dateStr) >= h.target;
  }

  /* ---- Stats ---- */
  function getStreak(habitId) {
    let streak = 0;
    const today = new Date();
    for (let i = 0; i < 365; i++) {
      const d   = new Date(today);
      d.setDate(d.getDate() - i);
      const key = Storage.dateKey(d);
      if (isCompleted(habitId, key)) streak++;
      else if (i > 0) break; // Allow today to not count
    }
    return streak;
  }

  function getCompletionForDate(dateStr) {
    if (habits.length === 0) return 0;
    const done = habits.filter(h => isCompleted(h.id, dateStr)).length;
    return Math.round((done / habits.length) * 100);
  }

  function getAll() { return [...habits]; }

  /* ---- Render ---- */
  function render() {
    const today = Storage.today();
    _renderHabitList(today);
    _renderStreakBoard();
    _updateDashboard(today);
    _renderProgress(today);
  }

  function _renderHabitList(dateStr) {
    const list  = document.getElementById('habitList');
    const empty = document.getElementById('habitEmpty');
    if (!list) return;

    if (habits.length === 0) {
      list.innerHTML = '';
      if (empty) empty.style.display = 'flex';
      return;
    }

    if (empty) empty.style.display = 'none';

    if (empty) empty.style.display = 'none';

    list.innerHTML = habits.map(h => {
      const count = getCount(h.id, dateStr);
      const done  = count >= h.target;
      return `
        <div class="habit-item ${done ? 'completed' : ''}" data-id="${h.id}">
          <div class="habit-emoji">${h.icon}</div>
          <div class="habit-info">
            <div class="habit-name">${_esc(h.name)}</div>
            <div class="habit-sub">${h.category} · ${count}/${h.target} ${done ? '✓' : ''}</div>
          </div>
          <div class="habit-counter">
            <button class="habit-counter-btn" data-action="dec" data-id="${h.id}">−</button>
            <span class="habit-count-val">${count}/${h.target}</span>
            <button class="habit-counter-btn" data-action="inc" data-id="${h.id}">+</button>
          </div>
          <div class="habit-actions">
            <button class="habit-action-btn" data-action="edit" data-id="${h.id}" title="Edit">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            <button class="habit-action-btn delete" data-action="delete" data-id="${h.id}" title="Delete">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
              </svg>
            </button>
          </div>
        </div>
      `;
    }).join('');
  }

  function _renderStreakBoard() {
    const board = document.getElementById('streakBoard');
    if (!board) return;

    if (habits.length === 0) {
      board.innerHTML = '<p style="font-size:0.82rem;color:var(--text-muted);padding:16px">Add habits to see streaks.</p>';
      return;
    }

    board.innerHTML = habits.map(h => `
      <div class="streak-card">
        <div class="streak-emoji">${h.icon}</div>
        <div class="streak-info">
          <div class="streak-name">${_esc(h.name)}</div>
          <div class="streak-lbl">day streak</div>
        </div>
        <div>
          <div class="streak-val">${getStreak(h.id)}</div>
        </div>
      </div>
    `).join('');
  }

  function _renderProgress(dateStr) {
    const pct  = getCompletionForDate(dateStr);
    const pctEl  = document.getElementById('habitProgressPct');
    const fillEl = document.getElementById('habitProgressFill');
    if (pctEl)   pctEl.textContent  = pct + '%';
    if (fillEl)  fillEl.style.width = pct + '%';
  }

  function _updateDashboard(dateStr) {
    const board  = document.getElementById('dashHabitList');
    const statEl = document.getElementById('statHabits');
    const strEL  = document.getElementById('statStreak');

    if (statEl) {
      const done = habits.filter(h => isCompleted(h.id, dateStr)).length;
      statEl.textContent = `${done}/${habits.length}`;
    }

    // Find best streak across all habits
    if (strEL) {
      const best = habits.reduce((m, h) => Math.max(m, getStreak(h.id)), 0);
      strEL.textContent = best;
    }

    if (board) {
      if (habits.length === 0) {
        board.innerHTML = '<p style="font-size:0.8rem;color:var(--text-muted);text-align:center;padding:12px">No habits tracked yet.</p>';
        return;
      }
      board.innerHTML = habits.slice(0, 5).map(h => `
        <div class="habit-streak-item">
          <div class="habit-streak-emoji">${h.icon}</div>
          <div class="habit-streak-info">
            <div class="habit-streak-name">${_esc(h.name)}</div>
            <div class="habit-streak-sub">${getCount(h.id, dateStr)}/${h.target} today</div>
          </div>
          <div class="habit-streak-badge">${getStreak(h.id)}🔥</div>
        </div>
      `).join('');
    }
  }

  /* ---- Modal ---- */
  function openAddModal() {
    editingId = null;
    const overlay = document.getElementById('habitModalOverlay');
    document.getElementById('habitModalTitle').textContent = 'Add Habit';
    document.getElementById('habitId').value       = '';
    document.getElementById('habitName').value     = '';
    document.getElementById('habitIcon').value     = '⭐';
    document.getElementById('habitCategory').value = 'Other';
    document.getElementById('habitTarget').value   = '1';
    overlay.classList.add('open');
    setTimeout(() => document.getElementById('habitName').focus(), 80);
  }

  function openEditModal(id) {
    const h = habits.find(x => x.id === id);
    if (!h) return;
    editingId = id;
    const overlay = document.getElementById('habitModalOverlay');
    document.getElementById('habitModalTitle').textContent = 'Edit Habit';
    document.getElementById('habitId').value       = h.id;
    document.getElementById('habitName').value     = h.name;
    document.getElementById('habitIcon').value     = h.icon;
    document.getElementById('habitCategory').value = h.category;
    document.getElementById('habitTarget').value   = h.target;
    overlay.classList.add('open');
  }

  function closeModal() {
    document.getElementById('habitModalOverlay').classList.remove('open');
    editingId = null;
  }

  function _saveModal() {
    const name = document.getElementById('habitName').value.trim();
    if (!name) { Notifications.error('Please enter a habit name.'); return; }

    const data = {
      name,
      icon:     document.getElementById('habitIcon').value || '⭐',
      category: document.getElementById('habitCategory').value,
      target:   document.getElementById('habitTarget').value,
    };

    if (editingId) editHabit(editingId, data);
    else addHabit(data);
    closeModal();
  }

  /* ---- Events ---- */
  function _bindEvents() {
    document.getElementById('habitModalClose')?.addEventListener('click',  closeModal);
    document.getElementById('habitModalCancel')?.addEventListener('click', closeModal);
    document.getElementById('habitModalSave')?.addEventListener('click',   _saveModal);
    document.getElementById('habitModalOverlay')?.addEventListener('click', e => {
      if (e.target === e.currentTarget) closeModal();
    });
    document.getElementById('habitName')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') _saveModal();
    });
  }

  function _bindHabitItemEvents(list) {
    list.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id  = btn.dataset.id;
      const act = btn.dataset.action;

      if (act === 'inc')    increment(id);
      if (act === 'dec')    decrement(id);
      if (act === 'edit')   openEditModal(id);
      if (act === 'delete') {
        ConfirmModal.show('Delete Habit', 'Delete this habit and all its logs?', () => deleteHabit(id));
      }
    });
  }

  /* ---- Helpers ---- */
  function _save() {
    Storage.setHabits(habits);
    logs = Storage.getHabitLogs();
  }

  function _esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  return {
    init, render, getAll, getStreak,
    getCompletionForDate, getCount, isCompleted,
    openAddModal,
  };
})();
