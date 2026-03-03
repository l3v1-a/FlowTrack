/* ============================================================
   insights.js — Charts & analytics module
   ============================================================ */
'use strict';

const InsightsManager = (() => {
  const charts = {};

  /* ---- Init ---- */
  function init() {
    // Charts are rendered on demand when view is opened
  }

  /* ---- Render all charts ---- */
  function render() {
    _renderWeeklyTaskChart();
    _renderCategoryChart();
    _renderPriorityChart();
    _renderHabitChart();
    _renderPomodoroChart();
    _renderWeeklyScore();
    _renderDashWeeklyChart();
    _renderHabitWeeklyChart();
  }

  /* ---- Helpers ---- */
  function _last7Days() {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({
        key:   Storage.dateKey(d),
        label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      });
    }
    return days;
  }

  function _chartDefaults() {
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    return {
      gridColor:  isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
      tickColor:  isDark ? '#555577' : '#9898b8',
      font:       'Inter, sans-serif',
    };
  }

  function _destroyChart(id) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  }

  function _createChart(id, config) {
    _destroyChart(id);
    const canvas = document.getElementById(id);
    if (!canvas) return null;
    charts[id] = new Chart(canvas, config);
    return charts[id];
  }

  /* ---- Weekly Task Completion (Insights + Dashboard) ---- */
  function _renderWeeklyTaskChart() {
    const days   = _last7Days();
    const tasks  = Storage.getTasks();
    const d      = _chartDefaults();

    const data = days.map(day =>
      tasks.filter(t => t.done && t.completedAt && t.completedAt.startsWith(day.key)).length
    );

    const cfg = {
      type: 'bar',
      data: {
        labels: days.map(x => x.label),
        datasets: [{
          label: 'Completed',
          data,
          backgroundColor: 'rgba(0,212,170,0.7)',
          borderColor:     '#00d4aa',
          borderWidth:     2,
          borderRadius:    6,
          borderSkipped:   false,
        }],
      },
      options: _baseBarOptions(d, 'Tasks completed'),
    };

    _createChart('insightWeeklyChart', cfg);
    _createChart('weeklyChartDash', JSON.parse(JSON.stringify(cfg)));
  }

  /* ---- Category Donut ---- */
  function _renderCategoryChart() {
    const tasks = Storage.getTasks();
    const cats  = {};
    tasks.forEach(t => { cats[t.category] = (cats[t.category] || 0) + 1; });

    const labels = Object.keys(cats);
    const data   = Object.values(cats);
    const colors = ['#00d4aa','#a78bfa','#60a5fa','#fb923c','#f472b6','#4ade80','#fbbf24'];

    _createChart('insightCategoryChart', {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors.slice(0, labels.length),
          borderWidth: 0,
          hoverOffset: 8,
        }],
      },
      options: _baseDoughnutOptions(_chartDefaults()),
    });
  }

  /* ---- Priority Donut ---- */
  function _renderPriorityChart() {
    const tasks = Storage.getTasks();
    const counts = { high: 0, medium: 0, low: 0 };
    tasks.forEach(t => counts[t.priority]++);

    _createChart('insightPriorityChart', {
      type: 'doughnut',
      data: {
        labels: ['High', 'Medium', 'Low'],
        datasets: [{
          data: [counts.high, counts.medium, counts.low],
          backgroundColor: ['#f87171','#fbbf24','#4ade80'],
          borderWidth: 0,
          hoverOffset: 8,
        }],
      },
      options: _baseDoughnutOptions(_chartDefaults()),
    });
  }

  /* ---- Habit Completion Chart ---- */
  function _renderHabitChart() {
    const days = _last7Days();
    const d    = _chartDefaults();

    const data = days.map(day => HabitsManager.getCompletionForDate(day.key));

    _createChart('insightHabitChart', {
      type: 'line',
      data: {
        labels: days.map(x => x.label),
        datasets: [{
          label: 'Habit %',
          data,
          borderColor:     '#a78bfa',
          backgroundColor: 'rgba(167,139,250,0.15)',
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: '#a78bfa',
          tension: 0.4,
          fill: true,
        }],
      },
      options: _baseLineOptions(d, '% complete'),
    });

    _createChart('habitWeeklyChart', {
      type: 'bar',
      data: {
        labels: days.map(x => x.label),
        datasets: [{
          label: 'Habit %',
          data,
          backgroundColor: 'rgba(167,139,250,0.7)',
          borderColor:     '#a78bfa',
          borderWidth:     2,
          borderRadius:    6,
          borderSkipped:   false,
        }],
      },
      options: _baseBarOptions(d, '% complete'),
    });
  }

  /* ---- Pomodoro Sessions Chart ---- */
  function _renderPomodoroChart() {
    const days   = _last7Days();
    const stats  = Storage.getPomoStats();
    const d      = _chartDefaults();

    const data = days.map(day => (stats.daily && stats.daily[day.key]) || 0);

    _createChart('insightPomodoroChart', {
      type: 'bar',
      data: {
        labels: days.map(x => x.label),
        datasets: [{
          label: 'Sessions',
          data,
          backgroundColor: 'rgba(96,165,250,0.7)',
          borderColor:     '#60a5fa',
          borderWidth:     2,
          borderRadius:    6,
          borderSkipped:   false,
        }],
      },
      options: _baseBarOptions(d, 'Pomodoro sessions'),
    });
  }

  /* ---- Weekly Score Ring ---- */
  function _renderWeeklyScore() {
    const days  = _last7Days();
    const tasks = Storage.getTasks();

    let totalScore = 0;
    days.forEach(day => {
      const dayTasks = tasks.filter(t => t.dueDate === day.key);
      const done     = dayTasks.filter(t => t.done).length;
      const taskPct  = dayTasks.length > 0 ? (done / dayTasks.length) * 60 : 0;
      const habitPct = HabitsManager.getCompletionForDate(day.key) * 0.4;
      totalScore += taskPct + habitPct;
    });

    const score = Math.min(100, Math.round(totalScore / days.length));
    const ring  = document.getElementById('weeklyScoreRing');
    const val   = document.getElementById('weeklyScoreVal');

    if (val) val.textContent = score;
    if (ring) {
      const circumference = 2 * Math.PI * 50;
      ring.style.strokeDashoffset = circumference - (score / 100) * circumference;
    }
  }

  /* ---- Dashboard Mini Chart ---- */
  function _renderDashWeeklyChart() {
    // Already handled in _renderWeeklyTaskChart
  }

  function _renderHabitWeeklyChart() {
    // Already handled in _renderHabitChart
  }

  /* ---- Chart option presets ---- */
  function _baseBarOptions(d, yLabel) {
    return {
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` ${ctx.parsed.y} ${yLabel || ''}` } },
      },
      scales: {
        x: {
          grid:  { color: d.gridColor },
          ticks: { color: d.tickColor, font: { family: d.font, size: 11 } },
        },
        y: {
          grid:  { color: d.gridColor },
          ticks: { color: d.tickColor, font: { family: d.font, size: 11 }, stepSize: 1 },
          beginAtZero: true,
        },
      },
    };
  }

  function _baseLineOptions(d, yLabel) {
    return {
      responsive: true,
      plugins: {
        legend: { display: false },
      },
      scales: {
        x: {
          grid:  { color: d.gridColor },
          ticks: { color: d.tickColor, font: { family: d.font, size: 11 } },
        },
        y: {
          grid:  { color: d.gridColor },
          ticks: { color: d.tickColor, font: { family: d.font, size: 11 } },
          beginAtZero: true,
          max: 100,
        },
      },
    };
  }

  function _baseDoughnutOptions(d) {
    return {
      responsive: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: d.tickColor,
            font: { family: d.font, size: 11 },
            padding: 12,
          },
        },
      },
      cutout: '65%',
    };
  }

  /* ---- Public ---- */
  function refreshAll() {
    // Called after theme changes or data updates
    Object.values(charts).forEach(c => c.destroy());
    Object.keys(charts).forEach(k => delete charts[k]);
    render();
  }

  return { init, render, refreshAll };
})();
