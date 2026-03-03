/* ============================================================
   todo.js — Task management module
   ============================================================ */
'use strict';

const TodoManager = (() => {
  let tasks   = [];
  let sortable = null;
  let currentFilter   = 'all';
  let currentCategory = 'all';
  let searchQuery     = '';
  let editingId       = null;

  /* ---- Init ---- */
  function init() {
    tasks = Storage.getTasks();
    _bindEvents();
    // Bind card click delegation ONCE on the static container
    const list = document.getElementById('taskList');
    if (list) _bindCardEvents(list);
    render();
  }

  /* ---- CRUD ---- */
  function addTask(data) {
    const task = {
      id:        crypto.randomUUID(),
      title:     data.title.trim(),
      desc:      (data.desc || '').trim(),
      priority:  data.priority  || 'medium',
      category:  data.category  || 'Personal',
      dueDate:   data.dueDate   || '',
      done:      false,
      createdAt: new Date().toISOString(),
      completedAt: null,
      order:     tasks.length,
    };
    tasks.unshift(task);
    _save();
    render();
    Notifications.success(`Task "${task.title}" added!`);
    return task;
  }

  function editTask(id, data) {
    const idx = tasks.findIndex(t => t.id === id);
    if (idx === -1) return;
    Object.assign(tasks[idx], {
      title:    data.title.trim(),
      desc:     (data.desc || '').trim(),
      priority: data.priority,
      category: data.category,
      dueDate:  data.dueDate,
    });
    _save();
    render();
    Notifications.info('Task updated.');
  }

  function deleteTask(id) {
    tasks = tasks.filter(t => t.id !== id);
    _save();
    render();
    Notifications.warning('Task deleted.');
  }

  function toggleTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    task.done = !task.done;
    task.completedAt = task.done ? new Date().toISOString() : null;
    _save();
    render();
    if (task.done) Notifications.success('Task completed! 🎉');
  }

  function getAll()     { return [...tasks]; }
  function getToday()   {
    const today = Storage.today();
    return tasks.filter(t => !t.dueDate || t.dueDate === today || (t.done && t.completedAt && t.completedAt.startsWith(today)));
  }
  function getForDate(dateStr) {
    return tasks.filter(t => t.dueDate === dateStr);
  }

  function getCompletedToday() {
    const today = Storage.today();
    return tasks.filter(t => t.done && t.completedAt && t.completedAt.startsWith(today));
  }

  function getCompletedOnDate(dateStr) {
    return tasks.filter(t => t.done && t.completedAt && t.completedAt.startsWith(dateStr));
  }

  /* ---- Render ---- */
  function render() {
    const filtered = _getFiltered();
    const list     = document.getElementById('taskList');
    const empty    = document.getElementById('taskEmpty');
    const badge    = document.getElementById('tasksBadge');

    if (!list) return;

    const pending = tasks.filter(t => !t.done).length;
    if (badge) badge.textContent = pending > 0 ? String(pending) : '';

    if (filtered.length === 0) {
      list.innerHTML = '';
      if (empty) empty.style.display = 'flex';
      return;
    }

    if (empty) empty.style.display = 'none';
    list.innerHTML = filtered.map(t => _renderCard(t)).join('');

    // Drag-and-drop with SortableJS
    if (sortable) sortable.destroy();
    sortable = new Sortable(list, {
      animation:     150,
      ghostClass:    'sortable-ghost',
      chosenClass:   'sortable-chosen',
      handle:        '.task-drag-handle',
      onEnd: (evt) => {
        const orderedIds = [...list.querySelectorAll('.task-card')].map(el => el.dataset.id);
        const reordered  = orderedIds.map(id => tasks.find(t => t.id === id)).filter(Boolean);
        const others     = tasks.filter(t => !orderedIds.includes(t.id));
        tasks = [...reordered, ...others];
        _save();
      },
    });

    _updateDashboard();
  }

  function _renderCard(task) {
    const isOverdue = task.dueDate && !task.done && new Date(task.dueDate) < new Date(new Date().toDateString());
    const dueTxt    = task.dueDate ? `<span class="task-due ${isOverdue ? 'overdue' : ''}">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
      ${isOverdue ? '⚠ ' : ''}${_fmtDate(task.dueDate)}</span>` : '';

    return `
      <div class="task-card ${task.done ? 'done' : ''}" data-id="${task.id}">
        <div class="task-drag-handle">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 5h2M9 12h2M9 19h2M15 5h2M15 12h2M15 19h2"/>
          </svg>
        </div>
        <div class="task-check" data-action="toggle" data-id="${task.id}"></div>
        <div class="task-body">
          <div class="task-title">${_esc(task.title)}</div>
          ${task.desc ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px">${_esc(task.desc)}</div>` : ''}
          <div class="task-meta">
            <span class="priority-badge ${task.priority}">${_priorityLabel(task.priority)}</span>
            <span class="task-tag">${task.category}</span>
            ${dueTxt}
          </div>
        </div>
        <div class="task-actions">
          <button class="task-action-btn" data-action="edit" data-id="${task.id}" title="Edit">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="task-action-btn delete" data-action="delete" data-id="${task.id}" title="Delete">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>
              <path d="M10 11v6M14 11v6M9 6V4h6v2"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }

  function _bindCardEvents(list) {
    list.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id  = btn.dataset.id;
      const act = btn.dataset.action;

      if (act === 'toggle') toggleTask(id);
      if (act === 'edit')   openEditModal(id);
      if (act === 'delete') {
        ConfirmModal.show('Delete Task', 'Are you sure you want to delete this task?', () => deleteTask(id));
      }
    });
  }

  /* ---- Modal ---- */
  function openAddModal(prefillDate) {
    editingId = null;
    const overlay = document.getElementById('taskModalOverlay');
    document.getElementById('taskModalTitle').textContent = 'Add Task';
    document.getElementById('taskId').value       = '';
    document.getElementById('taskTitle').value    = '';
    document.getElementById('taskDesc').value     = '';
    document.getElementById('taskPriority').value = 'medium';
    document.getElementById('taskCategory').value = 'Personal';
    document.getElementById('taskDueDate').value  = prefillDate || '';
    overlay.classList.add('open');
    setTimeout(() => document.getElementById('taskTitle').focus(), 80);
  }

  function openEditModal(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    editingId = id;
    const overlay = document.getElementById('taskModalOverlay');
    document.getElementById('taskModalTitle').textContent = 'Edit Task';
    document.getElementById('taskId').value       = task.id;
    document.getElementById('taskTitle').value    = task.title;
    document.getElementById('taskDesc').value     = task.desc || '';
    document.getElementById('taskPriority').value = task.priority;
    document.getElementById('taskCategory').value = task.category;
    document.getElementById('taskDueDate').value  = task.dueDate || '';
    overlay.classList.add('open');
    setTimeout(() => document.getElementById('taskTitle').focus(), 80);
  }

  function closeModal() {
    document.getElementById('taskModalOverlay').classList.remove('open');
    editingId = null;
  }

  function _saveModal() {
    const title = document.getElementById('taskTitle').value.trim();
    if (!title) { Notifications.error('Please enter a task title.'); return; }

    const data = {
      title,
      desc:     document.getElementById('taskDesc').value,
      priority: document.getElementById('taskPriority').value,
      category: document.getElementById('taskCategory').value,
      dueDate:  document.getElementById('taskDueDate').value,
    };

    if (editingId) {
      editTask(editingId, data);
    } else {
      addTask(data);
    }
    closeModal();
    CalendarView && CalendarView.refresh && CalendarView.refresh();
  }

  /* ---- Filter & Search ---- */
  function setFilter(f)   { currentFilter = f;   render(); }
  function setCategory(c) { currentCategory = c; render(); }
  function setSearch(q)   { searchQuery = q.toLowerCase(); render(); }

  function _getFiltered() {
    return tasks.filter(t => {
      if (currentFilter === 'pending'   && t.done)          return false;
      if (currentFilter === 'completed' && !t.done)         return false;
      if (currentFilter === 'high'      && t.priority !== 'high')   return false;
      if (currentFilter === 'medium'    && t.priority !== 'medium') return false;
      if (currentFilter === 'low'       && t.priority !== 'low')    return false;
      if (currentCategory !== 'all'     && t.category !== currentCategory) return false;
      if (searchQuery && !t.title.toLowerCase().includes(searchQuery) && !t.desc.toLowerCase().includes(searchQuery)) return false;
      return true;
    });
  }

  /* ---- Dashboard helpers ---- */
  function _updateDashboard() {
    const today     = Storage.today();
    const todayTasks = tasks.filter(t => !t.dueDate || t.dueDate === today);
    const done       = todayTasks.filter(t => t.done).length;
    const total      = todayTasks.length;
    const pct        = total > 0 ? Math.round((done / total) * 100) : 0;

    const pctEl   = document.getElementById('dashProgressPct');
    const fillEl  = document.getElementById('dashProgressFill');
    const listEl  = document.getElementById('dashTaskList');
    const statTotal  = document.getElementById('statTasksTotal');
    const statDone   = document.getElementById('statCompleted');

    if (pctEl) pctEl.textContent = pct + '%';
    if (fillEl) fillEl.style.width = pct + '%';
    if (statTotal)  statTotal.textContent  = tasks.length;
    if (statDone)   statDone.textContent   = getCompletedToday().length;

    if (listEl) {
      const preview = todayTasks.slice(0, 6);
      if (preview.length === 0) {
        listEl.innerHTML = '<p style="font-size:0.8rem;color:var(--text-muted);text-align:center;padding:12px">No tasks for today.</p>';
      } else {
        listEl.innerHTML = preview.map(t => `
          <div class="task-preview-item ${t.done ? 'done' : ''}">
            <div class="task-preview-check"></div>
            <span class="task-preview-title" style="font-size:0.825rem;flex:1">${_esc(t.title)}</span>
            <span class="priority-badge ${t.priority}" style="font-size:0.65rem">${_priorityLabel(t.priority)}</span>
          </div>
        `).join('');
      }
    }
  }

  /* ---- Events ---- */
  function _bindEvents() {
    // Filter chips
    document.querySelectorAll('.filter-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-chip').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        setFilter(btn.dataset.filter);
      });
    });

    // Category filter
    const catFilter = document.getElementById('categoryFilter');
    if (catFilter) catFilter.addEventListener('change', () => setCategory(catFilter.value));

    // Modal events
    document.getElementById('taskModalClose')?.addEventListener('click',  closeModal);
    document.getElementById('taskModalCancel')?.addEventListener('click', closeModal);
    document.getElementById('taskModalSave')?.addEventListener('click',   _saveModal);
    document.getElementById('taskModalOverlay')?.addEventListener('click', e => {
      if (e.target === e.currentTarget) closeModal();
    });

    // Enter key in title input
    document.getElementById('taskTitle')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') _saveModal();
    });
  }

  /* ---- Helpers ---- */
  function _save() { Storage.setTasks(tasks); }

  function _esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function _fmtDate(str) {
    if (!str) return '';
    const d = new Date(str + 'T00:00:00');
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function _priorityLabel(p) {
    return p === 'high' ? '🔴 High' : p === 'medium' ? '🟡 Medium' : '🟢 Low';
  }

  return {
    init,
    render,
    getAll,
    getToday,
    getForDate,
    getCompletedToday,
    getCompletedOnDate,
    openAddModal,
    openEditModal,
    closeModal,
    setSearch,
  };
})();
