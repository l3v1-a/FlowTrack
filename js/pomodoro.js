/* ============================================================
   pomodoro.js — Pomodoro timer module
   ============================================================ */
'use strict';

const PomodoroTimer = (() => {
  const MODES = { work: 'work', short: 'short', long: 'long' };

  let settings   = Storage.getPomodoroSettings();
  let stats      = Storage.getPomoStats();
  let mode       = MODES.work;
  let running    = false;
  let remaining  = 0;         // seconds
  let totalSecs  = 0;         // seconds for current mode
  let timer      = null;
  let session    = 1;
  const SESSIONS = 4;
  let audioCtx   = null;

  /* ---- Init ---- */
  function init() {
    settings = Storage.getPomodoroSettings();
    stats    = Storage.getPomoStats();
    _syncInputs();
    _setMode(MODES.work);
    _updateStats();
    _bindEvents();
  }

  /* ---- Core ---- */
  function _setMode(m) {
    mode = m;
    const mins = m === MODES.work ? settings.work
               : m === MODES.short ? settings.short
               : settings.long;
    totalSecs = mins * 60;
    remaining = totalSecs;
    running   = false;
    clearInterval(timer);
    _updateDisplay();
    _updateRing();
    _updatePlayPause();

    document.querySelectorAll('.pomo-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.mode === m);
    });
  }

  function _start() {
    if (running) return;
    running = true;
    _updatePlayPause();
    timer = setInterval(() => {
      remaining--;
      if (remaining <= 0) {
        remaining = 0;
        _tick();
        _onComplete();
      } else {
        _tick();
      }
    }, 1000);
  }

  function _pause() {
    running = false;
    clearInterval(timer);
    _updatePlayPause();
  }

  function _reset() {
    _pause();
    _setMode(mode);
  }

  function _skip() {
    _pause();
    _onComplete(true);
  }

  function _onComplete(skipped = false) {
    _playChime();

    if (mode === MODES.work && !skipped) {
      _recordSession();
      Notifications.success(`🍅 Focus session ${session} complete!`);
    }

    // Auto advance
    if (mode === MODES.work) {
      if (session >= SESSIONS) {
        session = 1;
        _updateDots();
        _setMode(MODES.long);
        Notifications.info('Long break time! You earned it. 🎉');
      } else {
        session++;
        _updateDots();
        _setMode(MODES.short);
        Notifications.info('Short break!');
      }
    } else {
      _setMode(MODES.work);
      Notifications.info('Back to focus!');
    }
  }

  function _recordSession() {
    const today = Storage.today();
    stats.total = (stats.total || 0) + 1;
    if (!stats.daily) stats.daily = {};
    stats.daily[today] = (stats.daily[today] || 0) + 1;
    Storage.setPomoStats(stats);
    _updateStats();
  }

  /* ---- Display ---- */
  function _tick() {
    _updateDisplay();
    _updateRing();
  }

  function _updateDisplay() {
    const m = Math.floor(remaining / 60);
    const s = remaining % 60;
    const el = document.getElementById('pomoTime');
    if (el) el.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;

    // Update page title
    if (running) {
      document.title = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')} — FlowTrack`;
    } else {
      document.title = 'FlowTrack — Daily Activity Tracker';
    }
  }

  function _updateRing() {
    const circle = document.getElementById('pomoRingProgress');
    if (!circle) return;
    const circumference = 2 * Math.PI * 88; // r=88
    const fraction      = totalSecs > 0 ? remaining / totalSecs : 0;
    circle.style.strokeDashoffset = circumference * (1 - fraction);

    // Dynamic color
    const hue   = mode === MODES.work ? '170' : mode === MODES.short ? '263' : '200';
    circle.style.stroke = `hsl(${hue}, 80%, 65%)`;
  }

  function _updatePlayPause() {
    const play  = document.getElementById('pomoPlayIcon');
    const pause = document.getElementById('pomoPauseIcon');
    if (!play || !pause) return;
    play.style.display  = running ? 'none' : 'block';
    pause.style.display = running ? 'block' : 'none';
  }

  function _updateDots() {
    const wrap = document.getElementById('pomoDots');
    const lbl  = document.getElementById('pomoSessionsLabel');
    if (!wrap) return;

    let html = '';
    for (let i = 1; i <= SESSIONS; i++) {
      let cls = 'pomo-dot';
      if (i < session) cls += ' done';
      else if (i === session && mode === MODES.work) cls += ' active';
      html += `<div class="${cls}"></div>`;
    }
    wrap.innerHTML = html;
    if (lbl) lbl.textContent = `Session ${session} of ${SESSIONS}`;
  }

  function _updateStats() {
    const today    = Storage.today();
    const dayCount = (stats.daily && stats.daily[today]) || 0;

    // This week
    let weekCount = 0;
    const now = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const k = Storage.dateKey(d);
      weekCount += (stats.daily && stats.daily[k]) || 0;
    }

    const dcEl = document.getElementById('pomoDayCount');
    const wcEl = document.getElementById('pomoWeekCount');
    const tcEl = document.getElementById('pomoTotalCount');
    if (dcEl) dcEl.textContent = dayCount;
    if (wcEl) wcEl.textContent = weekCount;
    if (tcEl) tcEl.textContent = stats.total || 0;

    _updateDots();
    _updateCurrentTask();
  }

  function _updateCurrentTask() {
    const el = document.getElementById('pomoCurrentTask');
    if (!el) return;
    const tasks   = Storage.getTasks();
    const pending = tasks.filter(t => !t.done && t.priority === 'high');
    el.textContent = pending.length > 0 ? pending[0].title : (tasks.find(t => !t.done)?.title || 'No task selected');
  }

  /* ---- Settings Sync ---- */
  function _syncInputs() {
    const ws = document.getElementById('pomoWorkMin');
    const ss = document.getElementById('pomoShortMin');
    const ls = document.getElementById('pomoLongMin');
    if (ws) ws.value = settings.work;
    if (ss) ss.value = settings.short;
    if (ls) ls.value = settings.long;
  }

  function _saveSettings() {
    const ws = parseInt(document.getElementById('pomoWorkMin')?.value, 10);
    const ss = parseInt(document.getElementById('pomoShortMin')?.value, 10);
    const ls = parseInt(document.getElementById('pomoLongMin')?.value, 10);
    if (ws > 0) settings.work  = ws;
    if (ss > 0) settings.short = ss;
    if (ls > 0) settings.long  = ls;
    Storage.setPomodoroSettings(settings);
    _setMode(mode);
    Notifications.info('Timer settings saved.');
  }

  /* ---- Audio ---- */
  function _playChime() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const freqs = [523, 659, 784, 1047];
      freqs.forEach((freq, i) => {
        const osc  = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.value = freq;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime + i * 0.15);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + i * 0.15 + 0.4);
        osc.start(audioCtx.currentTime + i * 0.15);
        osc.stop(audioCtx.currentTime  + i * 0.15 + 0.5);
      });
    } catch (_) {}
  }

  /* ---- Events ---- */
  function _bindEvents() {
    document.getElementById('pomoStart')?.addEventListener('click', () => {
      if (running) _pause(); else _start();
    });

    document.getElementById('pomoReset')?.addEventListener('click', _reset);
    document.getElementById('pomoSkip')?.addEventListener('click',  _skip);

    document.querySelectorAll('.pomo-tab').forEach(tab => {
      tab.addEventListener('click', () => _setMode(tab.dataset.mode));
    });

    ['pomoWorkMin','pomoShortMin','pomoLongMin'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', _saveSettings);
    });
  }

  function getStats() { return stats; }

  return { init, getStats };
})();
