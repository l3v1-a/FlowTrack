/* ============================================================
   notifications.js — Toast notification system
   ============================================================ */
'use strict';

const Notifications = (() => {
  const container = () => document.getElementById('toastContainer');

  const ICONS = {
    success: '✓',
    error:   '✕',
    info:    'ℹ',
    warning: '⚠',
  };

  function show(message, type = 'info', duration = 3000) {
    const c     = container();
    if (!c) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span class="toast-icon">${ICONS[type] || ICONS.info}</span>
      <span>${message}</span>
    `;
    c.appendChild(toast);

    const remove = () => {
      toast.classList.add('hide');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
    };

    setTimeout(remove, duration);
    toast.addEventListener('click', remove);
  }

  return {
    success: (msg, dur) => show(msg, 'success', dur),
    error:   (msg, dur) => show(msg, 'error',   dur),
    info:    (msg, dur) => show(msg, 'info',     dur),
    warning: (msg, dur) => show(msg, 'warning',  dur),
  };
})();
