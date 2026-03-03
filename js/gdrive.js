/* ============================================================
   gdrive.js — Google Drive sync module
   Saves all FlowTrack data to the user's Google Drive
   (hidden appDataFolder — no clutter in their Drive root)
   ============================================================ */
'use strict';

const GoogleDrive = (() => {
  const FILE_NAME = 'flowtrack-data.json';
  const SCOPES    = 'https://www.googleapis.com/auth/drive.appdata';
  const DISCOVERY = 'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest';

  let tokenClient      = null;
  let isGapiReady      = false;
  let isSignedIn       = false;
  let fileId           = null;
  let syncTimer        = null;
  let onReloadCallback = null;

  /* ---- Public API ---- */

  async function init(reloadCallback) {
    onReloadCallback = reloadCallback;
    _setupModalEvents();
    _setupTopbarEvents();
    _renderStatus();

    const clientId     = _getClientId();
    const storedToken  = localStorage.getItem('ft_drive_token');
    if (!clientId || !storedToken) return;

    try {
      await _loadLibraries(clientId);
      gapi.client.setToken({ access_token: storedToken });
      // Quick validation: list files
      await _findFile();
      isSignedIn = true;
      _renderStatus();
      await _pullFromDrive(/* silent */ true);
    } catch (_) {
      // Token expired or invalid
      localStorage.removeItem('ft_drive_token');
      gapi.client.setToken('');
      _renderStatus();
    }
  }

  async function signIn() {
    const clientId = _getClientId();
    if (!clientId) {
      _openSetupModal();
      return;
    }
    if (!isGapiReady) {
      _setSyncStatus('Connecting…', 'syncing');
      await _loadLibraries(clientId);
    }
    // '' = use session if available, no forced consent screen re-shown
    tokenClient.requestAccessToken({ prompt: '' });
  }

  function signOut() {
    try {
      const t = gapi.client.getToken();
      if (t) { google.accounts.oauth2.revoke(t.access_token, () => {}); gapi.client.setToken(''); }
    } catch (_) {}
    localStorage.removeItem('ft_drive_token');
    isSignedIn = false;
    fileId     = null;
    tokenClient = null;
    isGapiReady = false;
    _renderStatus();
    Notifications.info('Disconnected from Google Drive.');
  }

  /* Debounced — called by storage.js on every write */
  function scheduleSync() {
    if (!isSignedIn) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(_pushToDrive, 2500);
  }

  /* ---- Library loading ---- */

  function _loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  async function _loadLibraries(clientId) {
    if (isGapiReady) return;
    await _loadScript('https://apis.google.com/js/api.js');
    await _loadScript('https://accounts.google.com/gsi/client');

    await new Promise((resolve, reject) => {
      gapi.load('client', async () => {
        try {
          await gapi.client.init({ discoveryDocs: [DISCOVERY] });
          resolve();
        } catch (e) { reject(e); }
      });
    });

    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope:     SCOPES,
      callback:  async (response) => {
        if (response.error) {
          Notifications.error('Google sign-in failed: ' + response.error);
          _setSyncStatus('Auth error', 'error');
          return;
        }
        const tok = gapi.client.getToken();
        if (tok) localStorage.setItem('ft_drive_token', tok.access_token);
        isSignedIn = true;
        _renderStatus();
        await _pullFromDrive(false);
      },
    });

    isGapiReady = true;
  }

  /* ---- Drive file operations ---- */

  async function _findFile() {
    const res = await gapi.client.drive.files.list({
      spaces: 'appDataFolder',
      fields: 'files(id)',
      q:      `name = '${FILE_NAME}' and trashed = false`,
    });
    const files = res.result.files || [];
    fileId = files.length > 0 ? files[0].id : null;
    return fileId;
  }

  async function _pullFromDrive(silent = false) {
    _setSyncStatus('Loading…', 'syncing');
    try {
      await _findFile();

      if (!fileId) {
        await _pushToDrive();
        if (!silent) Notifications.success('Data synced to Google Drive! ☁');
        return;
      }

      const token = gapi.client.getToken().access_token;
      const res   = await fetch(
        `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();
      Storage.importAll(data);
      if (onReloadCallback) onReloadCallback();

      _setSyncStatus('Synced', 'synced');
      if (!silent) Notifications.success('Data loaded from Google Drive! ☁');
    } catch (e) {
      console.error('[FlowTrack] Drive pull error:', e);
      _setSyncStatus('Sync error', 'error');
      Notifications.error('Failed to load from Drive — check console.');
    }
  }

  async function _pushToDrive() {
    if (!isSignedIn) return;
    _setSyncStatus('Saving…', 'syncing');
    try {
      const tok = gapi.client.getToken();
      if (!tok) throw new Error('No access token');
      const token = tok.access_token;
      localStorage.setItem('ft_drive_token', token);

      const payload = JSON.stringify({
        version:  1,
        syncedAt: new Date().toISOString(),
        tasks:    Storage.getTasks(),
        habits:   Storage.getHabits(),
        habitLogs: Storage.getHabitLogs(),
        pomodoroSettings: Storage.getPomodoroSettings(),
        pomoStats: Storage.getPomoStats(),
        settings:  Storage.getSettings(),
      });

      if (!fileId) await _findFile();

      if (fileId) {
        await fetch(
          `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
          {
            method:  'PATCH',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body:    payload,
          }
        );
      } else {
        const form = new FormData();
        form.append('metadata', new Blob(
          [JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'] })],
          { type: 'application/json' }
        ));
        form.append('file', new Blob([payload], { type: 'application/json' }));

        const res = await fetch(
          'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
          { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form }
        );
        const json = await res.json();
        fileId = json.id || null;
      }

      _setSyncStatus('Synced', 'synced');
    } catch (e) {
      console.error('[FlowTrack] Drive push error:', e);
      _setSyncStatus('Sync error', 'error');
    }
  }

  /* ---- UI ---- */

  function _renderStatus() {
    const connectBtn  = document.getElementById('driveConnectBtn');
    const connectedGrp = document.getElementById('driveConnectedGroup');
    if (!connectBtn) return;
    if (isSignedIn) {
      connectBtn.style.display  = 'none';
      connectedGrp.style.display = 'flex';
    } else {
      connectBtn.style.display  = 'flex';
      connectedGrp.style.display = 'none';
    }
  }

  function _setSyncStatus(text, state) {
    const el = document.getElementById('driveSyncStatus');
    if (!el) return;
    const icon = { synced: '☁', syncing: '↻', error: '⚠' }[state] || '☁';
    el.innerHTML  = `<span class="sync-spin ${state === 'syncing' ? 'spinning' : ''}">${icon}</span> ${text}`;
    el.dataset.state = state;
  }

  function _getClientId() { return localStorage.getItem('ft_drive_client_id') || ''; }
  function _setClientId(id) { localStorage.setItem('ft_drive_client_id', id.trim()); }

  function _openSetupModal() {
    const overlay = document.getElementById('driveSetupOverlay');
    const input   = document.getElementById('driveClientIdInput');
    const hint    = document.getElementById('setupOriginHint');
    if (input) input.value = _getClientId();
    if (hint)  hint.textContent = location.origin;
    overlay?.classList.add('open');
    setTimeout(() => input?.focus(), 80);
  }

  function _setupModalEvents() {
    const overlay   = document.getElementById('driveSetupOverlay');
    const closeBtn  = document.getElementById('driveSetupClose');
    const cancelBtn = document.getElementById('driveSetupCancel');
    const saveBtn   = document.getElementById('driveSetupSave');
    const input     = document.getElementById('driveClientIdInput');

    const close = () => overlay?.classList.remove('open');

    closeBtn?.addEventListener('click',  close);
    cancelBtn?.addEventListener('click', close);
    overlay?.addEventListener('click', e => { if (e.target === e.currentTarget) close(); });

    saveBtn?.addEventListener('click', async () => {
      const id = input?.value.trim() || '';
      if (!id) { Notifications.error('Please paste your Google Client ID.'); return; }
      if (!id.includes('.googleusercontent.com') && !id.match(/^\d{12,}/)) {
        Notifications.warning('This doesn\'t look like a valid Client ID. Proceeding anyway…');
      }
      _setClientId(id);
      tokenClient = null;
      isGapiReady = false;
      close();
      Notifications.info('Client ID saved. Opening Google sign-in…');
      await signIn();
    });
  }

  function _setupTopbarEvents() {
    document.getElementById('driveConnectBtn')?.addEventListener('click', signIn);

    document.getElementById('driveSignOutBtn')?.addEventListener('click', signOut);

    document.getElementById('driveForceSyncBtn')?.addEventListener('click', async () => {
      if (!isSignedIn) { await signIn(); return; }
      await _pushToDrive();
      Notifications.success('Drive synced! ☁');
    });

    document.getElementById('driveSettingsBtn')?.addEventListener('click', _openSetupModal);
  }

  return { init, signIn, signOut, scheduleSync };
})();
