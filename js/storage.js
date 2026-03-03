/* ============================================================
   storage.js — LocalStorage persistence layer
   ============================================================ */
'use strict';

const Storage = (() => {
  const KEYS = {
    TASKS:       'ft_tasks',
    HABITS:      'ft_habits',
    HABIT_LOGS:  'ft_habit_logs',
    POMODORO:    'ft_pomodoro',
    SETTINGS:    'ft_settings',
    POMO_STATS:  'ft_pomo_stats',
  };

  const DEFAULTS = {
    TASKS: [],
    HABITS: [],
    HABIT_LOGS: {},   // { 'YYYY-MM-DD': { habitId: count } }
    POMODORO: { work: 25, short: 5, long: 15, sessions: 4 },
    SETTINGS: { theme: 'dark' },
    POMO_STATS: { total: 0, daily: {}, weekly: {} },
  };

  function get(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }

  function set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error('Storage write failed:', e);
      return false;
    }
  }

  function getTasks() {
    return get(KEYS.TASKS) || [...DEFAULTS.TASKS];
  }

  function setTasks(tasks) {
    const ok = set(KEYS.TASKS, tasks);
    _sync();
    return ok;
  }

  function getHabits() {
    return get(KEYS.HABITS) || [...DEFAULTS.HABITS];
  }

  function setHabits(habits) {
    const ok = set(KEYS.HABITS, habits);
    _sync();
    return ok;
  }

  function getHabitLogs() {
    return get(KEYS.HABIT_LOGS) || { ...DEFAULTS.HABIT_LOGS };
  }

  function setHabitLogs(logs) {
    const ok = set(KEYS.HABIT_LOGS, logs);
    _sync();
    return ok;
  }

  function getPomodoroSettings() {
    return { ...DEFAULTS.POMODORO, ...(get(KEYS.POMODORO) || {}) };
  }

  function setPomodoroSettings(s) {
    const ok = set(KEYS.POMODORO, s);
    _sync();
    return ok;
  }

  function getPomoStats() {
    return { ...DEFAULTS.POMO_STATS, ...(get(KEYS.POMO_STATS) || {}) };
  }

  function setPomoStats(s) {
    const ok = set(KEYS.POMO_STATS, s);
    _sync();
    return ok;
  }

  function getSettings() {
    return { ...DEFAULTS.SETTINGS, ...(get(KEYS.SETTINGS) || {}) };
  }

  function setSettings(s) {
    const ok = set(KEYS.SETTINGS, s);
    _sync();
    return ok;
  }

  /* Trigger Drive sync if module is loaded */
  function _sync() {
    if (typeof GoogleDrive !== 'undefined') GoogleDrive.scheduleSync();
  }

  /* Export all data as JSON blob */
  function exportAll() {
    const data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      tasks:       getTasks(),
      habits:      getHabits(),
      habitLogs:   getHabitLogs(),
      pomodoroSettings: getPomodoroSettings(),
      pomoStats:   getPomoStats(),
      settings:    getSettings(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `flowtrack-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  /* Import data from JSON */
  function importAll(json) {
    try {
      const data = typeof json === 'string' ? JSON.parse(json) : json;
      if (data.tasks)    setTasks(data.tasks);
      if (data.habits)   setHabits(data.habits);
      if (data.habitLogs) setHabitLogs(data.habitLogs);
      if (data.pomodoroSettings) setPomodoroSettings(data.pomodoroSettings);
      if (data.pomoStats) setPomoStats(data.pomoStats);
      if (data.settings)  setSettings(data.settings);
      return true;
    } catch (e) {
      console.error('Import failed:', e);
      return false;
    }
  }

  /* Utility: today's date key */
  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  /* Utility: date key from Date object */
  function dateKey(d) {
    return d.toISOString().slice(0, 10);
  }

  return {
    getTasks, setTasks,
    getHabits, setHabits,
    getHabitLogs, setHabitLogs,
    getPomodoroSettings, setPomodoroSettings,
    getPomoStats, setPomoStats,
    getSettings, setSettings,
    exportAll, importAll,
    today, dateKey,
  };
})();
