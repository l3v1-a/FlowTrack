/* ============================================================
   app.js — Main application entry point
   Handles routing, theming, FAB, global events & auto-save
   ============================================================ */
'use strict';

/* ---- Confirm Modal (shared helper) ---- */
const ConfirmModal = (() => {
  let _callback = null;

  function show(title, message, onConfirm) {
    _callback = onConfirm;
    document.getElementById('confirmTitle').textContent   = title;
    document.getElementById('confirmMessage').textContent = message;
    document.getElementById('confirmModalOverlay').classList.add('open');
  }

  function _close() {
    document.getElementById('confirmModalOverlay').classList.remove('open');
    _callback = null;
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('confirmClose')?.addEventListener('click',  _close);
    document.getElementById('confirmCancel')?.addEventListener('click', _close);
    document.getElementById('confirmOk')?.addEventListener('click', () => {
      if (_callback) _callback();
      _close();
    });
    document.getElementById('confirmModalOverlay')?.addEventListener('click', e => {
      if (e.target === e.currentTarget) _close();
    });
  });

  return { show };
})();

/* ---- Main App ---- */
const App = (() => {
  let currentView = 'dashboard';

  /* ---- Init ---- */
  function init() {
    _applyTheme();
    _initModules();
    _setupRouter();
    _setupFAB();
    _setupThemeToggle();
    _setupSearch();
    _setupExportImport();
    _updatePageDate();
    _setupAutoSave();
    _setQuote();
    _setupMobileMenu();

    // Navigate to saved view or dashboard
    const hash = window.location.hash.replace('#','') || 'dashboard';
    _navigate(hash);

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') _closeAllModals();
    });

    // Initialize Google Drive sync (non-blocking)
    GoogleDrive.init(() => {
      // Called when Drive pulls fresh data — re-render all modules
      TodoManager.init();
      HabitsManager.init();
      CalendarView.render();
      InsightsManager.render();
    });
  }

  /* ---- Module Init ---- */
  function _initModules() {
    TodoManager.init();
    HabitsManager.init();
    CalendarView.init();
    PomodoroTimer.init();
    InsightsManager.init();

    // Render charts after a short delay so canvas elements are visible
    setTimeout(() => InsightsManager.render(), 200);
  }

  /* ---- Router ---- */
  function _setupRouter() {
    document.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', e => {
        e.preventDefault();
        const view = item.dataset.view;
        _navigate(view);
        // Close mobile menu
        _closeMobileMenu();
      });
    });

    window.addEventListener('hashchange', () => {
      const view = window.location.hash.replace('#','') || 'dashboard';
      _navigate(view, false);
    });
  }

  function _navigate(view, pushHash = true) {
    const views = document.querySelectorAll('.view');
    const navItems = document.querySelectorAll('.nav-item');

    // Hide all
    views.forEach(v => v.classList.remove('active'));
    navItems.forEach(n => n.classList.remove('active'));

    // Show target
    const target = document.getElementById(`view-${view}`);
    if (!target) return;
    target.classList.add('active');

    const navEl = document.querySelector(`[data-view="${view}"]`);
    if (navEl) navEl.classList.add('active');

    currentView = view;

    // Update page title
    const titles = {
      dashboard: 'Dashboard',
      tasks:     'Tasks',
      habits:    'Habits',
      calendar:  'Calendar',
      pomodoro:  'Pomodoro',
      insights:  'Insights',
    };
    const titleEl = document.getElementById('pageTitle');
    if (titleEl) titleEl.textContent = titles[view] || view;

    if (pushHash) window.location.hash = '#' + view;

    // Render charts when insights view becomes active
    if (view === 'insights') InsightsManager.render();
    if (view === 'calendar') CalendarView.render();
  }

  /* ---- FAB ---- */
  function _setupFAB() {
    const fab     = document.getElementById('fabBtn');
    const menu    = document.getElementById('fabMenu');

    fab?.addEventListener('click', () => {
      const isOpen = menu.classList.contains('open');
      if (isOpen) {
        menu.classList.remove('open');
        fab.style.transform = '';
      } else {
        menu.classList.add('open');
        fab.style.transform = 'rotate(45deg)';
      }
    });

    // FAB menu items
    document.querySelectorAll('.fab-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        menu.classList.remove('open');
        fab.style.transform = '';

        if (action === 'add-task') {
          _navigate('tasks');
          setTimeout(() => TodoManager.openAddModal(), 150);
        }
        if (action === 'add-habit') {
          _navigate('habits');
          setTimeout(() => HabitsManager.openAddModal(), 150);
        }
      });
    });

    // Close FAB on outside click
    document.addEventListener('click', e => {
      if (!e.target.closest('#fabWrap')) {
        menu.classList.remove('open');
        fab.style.transform = '';
      }
    });
  }

  /* ---- Theme ---- */
  function _applyTheme() {
    const settings = Storage.getSettings();
    const isLight  = settings.theme === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'light' : 'dark');

    const toggle   = document.getElementById('themeToggle');
    const sunIcon  = document.getElementById('themeIconSun');
    const moonIcon = document.getElementById('themeIconMoon');

    if (toggle) toggle.checked = isLight;
    if (sunIcon)  sunIcon.style.display  = isLight ? 'none'  : 'block';
    if (moonIcon) moonIcon.style.display = isLight ? 'block' : 'none';
  }

  function _setupThemeToggle() {
    document.getElementById('themeToggle')?.addEventListener('change', e => {
      const isLight = e.target.checked;
      const theme   = isLight ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', theme);

      const sunIcon  = document.getElementById('themeIconSun');
      const moonIcon = document.getElementById('themeIconMoon');
      if (sunIcon)  sunIcon.style.display  = isLight ? 'none'  : 'block';
      if (moonIcon) moonIcon.style.display = isLight ? 'block' : 'none';

      const settings = Storage.getSettings();
      settings.theme = theme;
      Storage.setSettings(settings);

      // Re-render charts with correct colors
      setTimeout(() => InsightsManager.refreshAll(), 50);
      Notifications.info(`Switched to ${isLight ? 'light' : 'dark'} mode.`);
    });
  }

  /* ---- Sidebar Toggle ---- */
  function _setupMobileMenu() {
    const btn     = document.getElementById('mobileMenu');
    const sidebar = document.getElementById('sidebar');

    btn?.addEventListener('click', () => {
      const isOpen = sidebar.classList.contains('mobile-open');
      if (isOpen) {
        _closeMobileMenu();
      } else {
        sidebar.classList.add('mobile-open');
        _showSidebarOverlay();
      }
    });

    document.getElementById('sidebarToggle')?.addEventListener('click', () => {
      if (window.innerWidth > 768) {
        sidebar.classList.toggle('collapsed');
      } else {
        _closeMobileMenu();
      }
    });
  }

  function _closeMobileMenu() {
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    _removeSidebarOverlay();
  }

  function _showSidebarOverlay() {
    let overlay = document.querySelector('.sidebar-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'sidebar-overlay';
      document.body.appendChild(overlay);
    }
    overlay.style.display = 'block';
    overlay.addEventListener('click', _closeMobileMenu);
  }

  function _removeSidebarOverlay() {
    const overlay = document.querySelector('.sidebar-overlay');
    if (overlay) overlay.style.display = 'none';
  }

  /* ---- Search ---- */
  function _setupSearch() {
    let searchTimeout;
    document.getElementById('globalSearch')?.addEventListener('input', e => {
      clearTimeout(searchTimeout);
      const q = e.target.value;
      searchTimeout = setTimeout(() => {
        TodoManager.setSearch(q);
        if (q && currentView !== 'tasks') _navigate('tasks');
      }, 200);
    });
  }

  /* ---- Export / Import ---- */
  function _setupExportImport() {
    document.getElementById('exportBtn')?.addEventListener('click', () => {
      Storage.exportAll();
      Notifications.success('Data exported successfully!');
    });

    document.getElementById('importFile')?.addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const ok = Storage.importAll(ev.target.result);
        if (ok) {
          Notifications.success('Data imported! Reloading…');
          setTimeout(() => window.location.reload(), 1200);
        } else {
          Notifications.error('Import failed. Invalid file format.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }

  /* ---- Page Date ---- */
  function _updatePageDate() {
    const el = document.getElementById('pageDate');
    if (!el) return;
    el.textContent = new Date().toLocaleDateString(undefined, {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });
  }

  /* ---- Auto Save indicator ---- */
  function _setupAutoSave() {
    // Storage saves on every action, this just confirms periodically
    setInterval(() => {
      // Refresh dashboard stats silently
      TodoManager.render();
      HabitsManager.render();
    }, 60000); // every minute
  }

  /* ---- Quote ---- */
  function _setQuote() {
    const el = document.getElementById('quoteText');
    if (el) el.textContent = Quotes.getDaily();
  }

  /* ---- Close all modals ---- */
  function _closeAllModals() {
    document.querySelectorAll('.modal-overlay.open').forEach(o => o.classList.remove('open'));
  }

  return { init };
})();

/* ---- Bootstrap ---- */
document.addEventListener('DOMContentLoaded', () => {
  // Seed sample data for first launch
  (() => {
    const tasks  = Storage.getTasks();
    const habits = Storage.getHabits();
    if (tasks.length === 0 && habits.length === 0) {
      const today = Storage.today();
      const yesterday = Storage.dateKey(new Date(Date.now() - 86400000));
      const sampleTasks = [
        { id: crypto.randomUUID(), title: 'Review project proposal', desc: 'Go through the Q2 project proposal and add comments', priority: 'high', category: 'Work', dueDate: today, done: false, createdAt: new Date().toISOString(), completedAt: null, order: 0 },
        { id: crypto.randomUUID(), title: 'Morning run — 5km', desc: '', priority: 'medium', category: 'Fitness', dueDate: today, done: true, createdAt: new Date().toISOString(), completedAt: new Date().toISOString(), order: 1 },
        { id: crypto.randomUUID(), title: 'Read Chapter 4 of Deep Work', desc: '', priority: 'low', category: 'Study', dueDate: today, done: false, createdAt: new Date().toISOString(), completedAt: null, order: 2 },
        { id: crypto.randomUUID(), title: 'Grocery shopping', desc: 'Fruits, vegetables, chicken, oats', priority: 'medium', category: 'Personal', dueDate: today, done: false, createdAt: new Date().toISOString(), completedAt: null, order: 3 },
        { id: crypto.randomUUID(), title: 'Team standup meeting', desc: '', priority: 'high', category: 'Work', dueDate: yesterday, done: true, createdAt: new Date().toISOString(), completedAt: new Date(Date.now() - 86400000).toISOString(), order: 4 },
      ];
      const sampleHabits = [
        { id: 'h1', name: 'Morning Meditation', icon: '🧘', category: 'Mindfulness', target: 1, createdAt: new Date().toISOString() },
        { id: 'h2', name: 'Drink 8 glasses of water', icon: '💧', category: 'Nutrition', target: 8, createdAt: new Date().toISOString() },
        { id: 'h3', name: 'Read 30 minutes', icon: '📚', category: 'Learning', target: 1, createdAt: new Date().toISOString() },
        { id: 'h4', name: 'Exercise', icon: '🏃', category: 'Fitness', target: 1, createdAt: new Date().toISOString() },
      ];
      const logs = {};
      for (let i = 1; i <= 7; i++) {
        const d = new Date(Date.now() - i * 86400000);
        const k = Storage.dateKey(d);
        logs[k] = {};
        sampleHabits.forEach(h => {
          if (Math.random() > 0.3) logs[k][h.id] = h.target;
        });
      }
      logs[today] = { h1: 1, h2: 3, h3: 0, h4: 1 };
      Storage.setTasks(sampleTasks);
      Storage.setHabits(sampleHabits);
      Storage.setHabitLogs(logs);
    }
  })();

  App.init();
});
