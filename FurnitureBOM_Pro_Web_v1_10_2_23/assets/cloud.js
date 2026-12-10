'use strict';

const CLOUD_META_KEY = 'fbp-cloud-sync-v1';
const CLOUD_BACKUP_FORMAT = 'furniturebompro-backup';
const CLOUD_BACKUP_VERSION = 1;
let cloudUser = null;
let cloudMicrosoftEnabled = false;
let cloudWorkspaces = [];
let cloudComparison = null;
let cloudBusy = false;
let cloudConfirmResolver = null;
let cloudRemoteBackupExportedFor = '';
let pendingInviteToken = readPendingInvite();

function readPendingInvite() {
  const queryToken = new URLSearchParams(window.location.search).get('invite');
  if (queryToken) {
    try {
      sessionStorage.setItem('fbp-pending-workspace-invite', queryToken);
    } catch (error) {
      console.warn('Workspace invitation could not be cached for this tab.', error);
    }
    return queryToken;
  }
  try {
    return sessionStorage.getItem('fbp-pending-workspace-invite');
  } catch (error) {
    console.warn('Workspace invitation could not be read from this tab.', error);
    return null;
  }
}

function clearPendingInvite() {
  pendingInviteToken = null;
  try {
    sessionStorage.removeItem('fbp-pending-workspace-invite');
  } catch (error) {
    console.warn('Workspace invitation could not be removed from this tab.', error);
  }
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('invite');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch (error) {
    console.warn('Workspace invitation could not be removed from the address bar.', error);
  }
  document.getElementById('cloudInviteNotice').hidden = true;
}

function setCloudStatus(message, kind = '') {
  const status = document.getElementById('cloudStatus');
  status.textContent = message;
  status.classList.toggle('error', kind === 'error');
  status.classList.toggle('success', kind === 'success');
}

function readCsrfCookie() {
  const cookie = document.cookie.split(';').map(part => part.trim())
    .find(part => part.startsWith('fbp_csrf='));
  if (!cookie) return null;
  try {
    return decodeURIComponent(cookie.slice('fbp_csrf='.length));
  } catch (error) {
    throw new Error(`CSRF kolačić nije ispravan: ${error.message}`);
  }
}

async function cloudRequest(path, options = {}) {
  const method = options.method || 'GET';
  const headers = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = readCsrfCookie();
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }

  let response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body)
    });
  } catch (error) {
    throw new Error(`Serverski API nije dostupan. Otvorite aplikaciju preko FastAPI servera. (${error.message})`);
  }

  const contentType = response.headers.get('content-type') || '';
  let result;
  if (contentType.includes('application/json')) {
    result = await response.json();
  } else {
    result = { detail: await response.text() };
  }
  if (!response.ok) {
    const detail = result && result.detail;
    const message = typeof detail === 'string'
      ? detail
      : detail && typeof detail.message === 'string'
        ? detail.message
        : `Zahtev nije uspeo (HTTP ${response.status}).`;
    const error = new Error(message);
    error.status = response.status;
    error.detail = detail;
    throw error;
  }
  return result;
}

function readCloudMeta() {
  const raw = localStorage.getItem(CLOUD_META_KEY);
  if (raw === null) return { workspaces: {}, selectedWorkspaceId: '' };
  let metadata;
  try {
    metadata = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Lokalno stanje cloud sinhronizacije nije ispravno: ${error.message}`);
  }
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata) ||
      !metadata.workspaces || typeof metadata.workspaces !== 'object' ||
      Array.isArray(metadata.workspaces)) {
    throw new Error('Lokalno stanje cloud sinhronizacije nije prepoznato.');
  }
  return metadata;
}

function writeWorkspaceMeta(workspaceId, revision, fingerprint, remoteFingerprint = fingerprint) {
  const metadata = readCloudMeta();
  metadata.workspaces[workspaceId] = { revision, fingerprint, remoteFingerprint };
  metadata.selectedWorkspaceId = workspaceId;
  localStorage.setItem(CLOUD_META_KEY, JSON.stringify(metadata));
}

function normalizeCloudDatabase(data) {
  let source = data;
  if (source && typeof source === 'object' && !Array.isArray(source) &&
      Object.keys(source).length === 0) {
    source = { projects: [], elements: [], materials: [], hardware: [] };
  }
  return normalizeBackupPayload({
    format: CLOUD_BACKUP_FORMAT,
    formatVersion: CLOUD_BACKUP_VERSION,
    appVersion: 'cloud',
    data: source,
    uxPrefs: readUxPrefs()
  }).data;
}

async function cloudFingerprint(data) {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('Cloud sinhronizacija zahteva HTTPS ili localhost i noviji pregledač.');
  }
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function cloudHasData(data) {
  return ['projects', 'elements', 'materials', 'hardware']
    .some(key => Array.isArray(data[key]) && data[key].length > 0);
}

function cloudCountsLabel(counts) {
  return `Projekti: ${counts.activeProjects + counts.archivedProjects}, elementi: ${counts.elements}, materijali: ${counts.materials}, okovi: ${counts.hardware}`;
}

function selectedWorkspace() {
  const id = document.getElementById('cloudWorkspaceSelect').value;
  return cloudWorkspaces.find(workspace => workspace.id === id) || null;
}

function renderCloudComparison(comparison) {
  const localCounts = backupRecordCounts(comparison.localBackup.data);
  const remoteCounts = backupRecordCounts(comparison.remoteData);
  const summary = document.getElementById('cloudWorkspaceSummary');
  summary.textContent = `${comparison.workspace.name} · ${comparison.workspace.role}\n` +
    `Lokalno: ${cloudCountsLabel(localCounts)}\n` +
    `Cloud: ${cloudCountsLabel(remoteCounts)} · verzija ${comparison.snapshot.revision}`;

  const upload = document.getElementById('cloudUploadLocal');
  const restore = document.getElementById('cloudRestoreRemote');
  const exportRemote = document.getElementById('cloudExportRemote');
  const exportLocal = document.getElementById('cloudExportLocal');
  const localHasData = cloudHasData(comparison.localBackup.data);
  const remoteHasData = cloudHasData(comparison.remoteData);
  const editable = ['owner', 'admin', 'editor'].includes(comparison.workspace.role);

  upload.hidden = !editable || !['local-only', 'local-changed', 'conflict'].includes(comparison.state);
  restore.hidden = !['remote-only', 'remote-changed', 'conflict'].includes(comparison.state);
  exportRemote.hidden = !remoteHasData;
  exportLocal.disabled = !!databaseLoadError;
  upload.disabled = !!databaseLoadError;
  restore.disabled = !!databaseLoadError;

  const messages = {
    'in-sync': 'Lokalna baza i izabrani radni prostor su usklađeni.',
    accepted: 'Cloud podaci su uvezeni. Lokalni podrazumevani podaci ostaju na ovom uređaju.',
    'local-only': 'Ovaj prostor je prazan. Slanje lokalne baze zahteva vašu potvrdu.',
    'remote-only': 'Lokalni podaci su prazni, a prostor sadrži podatke. Možete ih uvesti uz čuvanje lokalnog backup-a.',
    'local-changed': 'Postoje lokalne izmene koje još nisu poslate. Slanje će zameniti ceo cloud snimak.',
    'remote-changed': 'Cloud baza je promenjena od poslednjeg uvoza; proverite je pre nastavka.',
    conflict: 'Lokalna i cloud baza su se menjale nezavisno. Nema automatskog spajanja; izaberite smer tek nakon pregleda backup-a.'
  };
  const info = document.getElementById('cloudSyncInfo');
  info.textContent = messages[comparison.state];
  info.classList.toggle('error', comparison.state === 'conflict');
  info.classList.toggle('success', comparison.state === 'in-sync');
}

async function compareWorkspace(snapshot) {
  if (databaseLoadError) {
    throw new Error('Lokalna baza je u režimu oporavka. Oporavite je iz backup-a pre cloud uvoza.');
  }
  const workspace = selectedWorkspace();
  if (!workspace) throw new Error('Izaberite radni prostor.');
  const localBackup = await createBackupPayload();
  const remoteData = normalizeCloudDatabase(snapshot.data);
  const localFingerprint = await cloudFingerprint(localBackup.data);
  const remoteFingerprint = await cloudFingerprint(remoteData);
  const metadata = readCloudMeta();
  const previous = metadata.workspaces[workspace.id];
  let state;

  if (localFingerprint === remoteFingerprint ||
      (!cloudHasData(localBackup.data) && !cloudHasData(remoteData))) {
    state = 'in-sync';
    writeWorkspaceMeta(workspace.id, snapshot.revision, localFingerprint);
  } else if (previous) {
    const localChanged = localFingerprint !== previous.fingerprint;
    const remoteChanged = snapshot.revision !== previous.revision ||
      remoteFingerprint !== (previous.remoteFingerprint || previous.fingerprint);
    if (!localChanged && !remoteChanged) state = 'accepted';
    else if (localChanged && !remoteChanged) state = 'local-changed';
    else if (!localChanged && remoteChanged) state = 'remote-changed';
    else state = 'conflict';
  } else if (cloudHasData(localBackup.data) && !cloudHasData(remoteData)) {
    state = 'local-only';
  } else if (!cloudHasData(localBackup.data) && cloudHasData(remoteData)) {
    state = 'remote-only';
  } else {
    state = 'conflict';
  }

  cloudComparison = {
    workspace,
    snapshot,
    localBackup,
    remoteData,
    localFingerprint,
    remoteFingerprint,
    state
  };
  renderCloudComparison(cloudComparison);
  if (state === 'in-sync') setCloudStatus('Baze su usklađene.', 'success');
  else if (state === 'accepted') setCloudStatus('Cloud baza je preuzeta; lokalni podrazumevani podaci ostaju na ovom uređaju.');
  else setCloudStatus('Pregled završen. Podaci nisu poslati niti preuzeti.');
  return cloudComparison;
}

async function refreshWorkspace() {
  const workspace = selectedWorkspace();
  cloudComparison = null;
  if (!workspace) {
    document.getElementById('cloudWorkspaceSummary').textContent = 'Nema dostupnog radnog prostora.';
    document.getElementById('cloudSyncInfo').textContent = '';
    document.getElementById('cloudUploadLocal').hidden = true;
    document.getElementById('cloudRestoreRemote').hidden = true;
    document.getElementById('cloudExportRemote').hidden = true;
    return;
  }
  try {
    const snapshot = await cloudRequest(`/api/workspaces/${encodeURIComponent(workspace.id)}/database`);
    await compareWorkspace(snapshot);
    await loadWorkspaceMembers(workspace);
  } catch (error) {
    setCloudStatus(error.message, 'error');
    document.getElementById('cloudSyncInfo').textContent = '';
    document.getElementById('cloudUploadLocal').hidden = true;
    document.getElementById('cloudRestoreRemote').hidden = true;
    document.getElementById('cloudExportRemote').hidden = true;
  }
}

async function loadWorkspaces(preferredId = '') {
  cloudWorkspaces = await cloudRequest('/api/workspaces');
  const select = document.getElementById('cloudWorkspaceSelect');
  select.replaceChildren();
  for (const workspace of cloudWorkspaces) {
    const option = document.createElement('option');
    option.value = workspace.id;
    option.textContent = `${workspace.name} (${workspace.role})`;
    select.append(option);
  }

  let selectedId = preferredId || select.value;
  if (!cloudWorkspaces.some(workspace => workspace.id === selectedId)) {
    selectedId = readCloudMeta().selectedWorkspaceId;
  }
  if (!cloudWorkspaces.some(workspace => workspace.id === selectedId)) {
    selectedId = cloudWorkspaces[0]?.id || '';
  }
  select.value = selectedId;
  select.disabled = cloudWorkspaces.length === 0;
  if (!selectedId) {
    cloudComparison = null;
    document.getElementById('cloudWorkspaceSummary').textContent = 'Još nema radnog prostora.';
    document.getElementById('cloudSyncInfo').textContent = 'Kreirajte prostor ili prihvatite pozivnicu.';
    document.getElementById('cloudUploadLocal').hidden = true;
    document.getElementById('cloudRestoreRemote').hidden = true;
    document.getElementById('cloudExportRemote').hidden = true;
    return;
  }
  await refreshWorkspace();
}

async function loadWorkspaceMembers(workspace) {
  const members = await cloudRequest(`/api/workspaces/${encodeURIComponent(workspace.id)}/members`);
  document.getElementById('cloudMembersList').textContent = members.length
    ? members.map(member => `${member.display_name} · ${member.email} · ${member.role}`).join('\n')
    : 'Nema članova.';
  document.getElementById('cloudInviteForm').hidden = !['owner', 'admin'].includes(workspace.role);
}

async function refreshAccount(user) {
  cloudUser = user;
  const authPanel = document.getElementById('cloudAuthPanel');
  const accountPanel = document.getElementById('cloudAccountPanel');
  authPanel.hidden = !!user;
  accountPanel.hidden = !user;
  if (!user) {
    cloudWorkspaces = [];
    cloudComparison = null;
    document.getElementById('cloudInviteNotice').hidden = !pendingInviteToken;
    if (pendingInviteToken) {
      document.getElementById('cloudInviteMessage').textContent =
        'Ova stranica sadrži pozivnicu za radni prostor. Prijavite se ili napravite nalog da biste je prihvatili.';
    }
    return;
  }

  document.getElementById('cloudInviteNotice').hidden = !pendingInviteToken;
  document.getElementById('cloudUserSummary').textContent = `${user.display_name} · ${user.email}`;
  document.getElementById('cloudLinkMicrosoft').hidden = !cloudMicrosoftEnabled;
  if (pendingInviteToken) {
    document.getElementById('cloudInviteMessage').textContent =
      'Prihvatanje pozivnice je u toku. Potrebna je potvrđena e-pošta koja odgovara pozivnici.';
  }

  let preferredWorkspaceId = '';
  if (pendingInviteToken) {
    try {
      const invitation = await cloudRequest('/api/workspace-invitations/accept', {
        method: 'POST',
        body: { token: pendingInviteToken }
      });
      preferredWorkspaceId = invitation.workspace_id;
      clearPendingInvite();
      setCloudStatus('Pozivnica je prihvaćena.');
    } catch (error) {
      setCloudStatus(`Pozivnica nije prihvaćena: ${error.message}`, 'error');
    }
  }
  await loadWorkspaces(preferredWorkspaceId);
}

async function refreshCloudAccount() {
  try {
    const config = await cloudRequest('/api/config');
    cloudMicrosoftEnabled = config.microsoft_enabled === true;
    document.getElementById('cloudMicrosoftLogin').hidden = !cloudMicrosoftEnabled;
    document.getElementById('cloudLinkMicrosoft').hidden = !cloudMicrosoftEnabled;
  } catch (error) {
    cloudMicrosoftEnabled = false;
    document.getElementById('cloudMicrosoftLogin').hidden = true;
    document.getElementById('cloudLinkMicrosoft').hidden = true;
    setCloudStatus(error.message, 'error');
    return;
  }

  try {
    const user = await cloudRequest('/api/auth/me');
    await refreshAccount(user);
    if (!pendingInviteToken) setCloudStatus('Nalog je povezan sa serverom.');
  } catch (error) {
    await refreshAccount(null);
    if (error.status !== 401) setCloudStatus(error.message, 'error');
    else setCloudStatus('Prijavite se. Postojeći lokalni podaci ostaju samo na ovom uređaju.');
  }
}

function showCloudConfirmation({ title, message, phrase = '' }) {
  const dialog = document.getElementById('cloudActionDialog');
  const phraseWrap = document.getElementById('cloudPhraseWrap');
  const confirmButton = document.getElementById('confirmCloudAction');
  phraseWrap.replaceChildren();
  phraseWrap.hidden = !phrase;
  document.getElementById('cloudActionTitle').textContent = title;
  document.getElementById('cloudActionMessage').textContent = message;
  confirmButton.disabled = !!phrase;
  if (phrase) {
    const label = document.createElement('span');
    label.textContent = `Unesite ${phrase} da biste potvrdili:`;
    const input = document.createElement('input');
    input.type = 'text';
    input.autocomplete = 'off';
    input.setAttribute('aria-label', `Unesite ${phrase}`);
    input.addEventListener('input', () => {
      confirmButton.disabled = input.value.trim().toLocaleUpperCase('sr') !== phrase;
    });
    phraseWrap.append(label, input);
  }
  return new Promise(resolve => {
    cloudConfirmResolver = resolve;
    dialog.returnValue = '';
    dialog.showModal();
  });
}

function finishCloudConfirmation(confirmed) {
  const dialog = document.getElementById('cloudActionDialog');
  if (dialog.open) dialog.close(confirmed ? 'confirm' : 'cancel');
}

async function runCloudAction(action) {
  if (cloudBusy) return;
  cloudBusy = true;
  document.getElementById('cloudRefresh').disabled = true;
  try {
    await action();
  } catch (error) {
    setCloudStatus(error.message, 'error');
    if (error.status === 409) {
      setCloudStatus('Radni prostor je u međuvremenu promenjen. Osvežavam stanje bez prepisivanja podataka.', 'error');
      await refreshWorkspace();
    }
  } finally {
    cloudBusy = false;
    document.getElementById('cloudRefresh').disabled = false;
  }
}

async function uploadLocalData() {
  const workspace = selectedWorkspace();
  if (!workspace || !['owner', 'admin', 'editor'].includes(workspace.role)) {
    throw new Error('Vaša uloga nema dozvolu za izmenu radnog prostora.');
  }
  const snapshot = await cloudRequest(`/api/workspaces/${encodeURIComponent(workspace.id)}/database`);
  const comparison = await compareWorkspace(snapshot);
  if (!['local-only', 'local-changed', 'conflict'].includes(comparison.state)) {
    throw new Error('Lokalna baza nema izmene koje se mogu poslati u ovom stanju.');
  }
  const remoteHasData = cloudHasData(comparison.remoteData);
  const counts = backupRecordCounts(comparison.remoteData);
  const backupKey = `${workspace.id}:${snapshot.revision}`;
  if (remoteHasData && cloudRemoteBackupExportedFor !== backupKey) {
    throw new Error('Pre zamene cloud podataka prvo preuzmite cloud backup za ovu verziju.');
  }
  const message = remoteHasData
    ? `Ova radnja će zameniti sve podatke na serveru (${cloudCountsLabel(counts)}). Pre toga možete preuzeti cloud backup. Lokalna baza se neće menjati.`
    : 'Ova radnja će poslati kopiju lokalne baze u izabrani prazan radni prostor. Lokalni podaci će ostati na ovom uređaju.';
  const confirmed = await showCloudConfirmation({
    title: remoteHasData ? 'Zameni podatke u cloud-u?' : 'Pošalji lokalne podatke?',
    message,
    phrase: remoteHasData ? 'PREPIŠI' : ''
  });
  if (!confirmed) return;

  const result = await cloudRequest(`/api/workspaces/${encodeURIComponent(workspace.id)}/database`, {
    method: 'PUT',
    body: { expected_revision: snapshot.revision, data: comparison.localBackup.data }
  });
  const updatedSnapshot = await cloudRequest(`/api/workspaces/${encodeURIComponent(workspace.id)}/database`);
  if (updatedSnapshot.revision !== result.revision) {
    await compareWorkspace(updatedSnapshot);
    throw new Error('Cloud baza je promenjena odmah nakon slanja. Pregledajte stanje pre sledećeg koraka.');
  }
  await compareWorkspace(updatedSnapshot);
  setCloudStatus('Lokalna baza je poslata u cloud. Lokalna kopija nije menjana.', 'success');
}

async function restoreRemoteData() {
  const workspace = selectedWorkspace();
  if (!workspace) throw new Error('Izaberite radni prostor.');
  if (databaseLoadError) throw new Error('Lokalna baza je u režimu oporavka; cloud uvoz je zaključan.');
  const snapshot = await cloudRequest(`/api/workspaces/${encodeURIComponent(workspace.id)}/database`);
  const comparison = await compareWorkspace(snapshot);
  if (!['remote-only', 'remote-changed', 'conflict'].includes(comparison.state)) {
    throw new Error('Nema novih cloud podataka za uvoz u lokalnu aplikaciju.');
  }
  const localHasData = cloudHasData(comparison.localBackup.data);
  const localCounts = backupRecordCounts(comparison.localBackup.data);
  const remoteCounts = backupRecordCounts(comparison.remoteData);
  const confirmed = await showCloudConfirmation({
    title: 'Uvezi cloud podatke na ovaj uređaj?',
    message: `Lokalna baza (${cloudCountsLabel(localCounts)}) biće zamenjena cloud bazom (${cloudCountsLabel(remoteCounts)}). Prethodni lokalni podaci biće sačuvani u postojećem mehanizmu za vraćanje backup-a.`,
    phrase: localHasData ? 'ZAMENI' : ''
  });
  if (!confirmed) return;

  const remoteBackup = normalizeBackupPayload({
    format: CLOUD_BACKUP_FORMAT,
    formatVersion: CLOUD_BACKUP_VERSION,
    appVersion: 'cloud',
    exportedAt: new Date().toISOString(),
    data: comparison.remoteData,
    uxPrefs: readUxPrefs()
  });
  await applyBackup(remoteBackup);
  document.getElementById('restorePreviousBackup').hidden = false;
  setBackupStatus('Cloud podaci su uvezeni. Prethodna lokalna baza je sačuvana i može da se vrati.');
  const restoredBackup = await createBackupPayload();
  const restoredFingerprint = await cloudFingerprint(restoredBackup.data);
  writeWorkspaceMeta(workspace.id, snapshot.revision, restoredFingerprint, comparison.remoteFingerprint);
  cloudComparison = null;
  await refreshWorkspace();
  setCloudStatus('Cloud podaci su uvezeni. Za povratak prethodne lokalne baze koristite „Vrati stanje pre uvoza“.', 'success');
}

function downloadBackup(payload, name) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportLocalBackup() {
  if (databaseLoadError) throw new Error('Lokalna baza je u režimu oporavka; koristite postojeći backup za oporavak.');
  const payload = await createBackupPayload();
  const date = new Date().toISOString().replace(/[:.]/g, '-');
  downloadBackup(payload, `furniturebompro-local-${date}.json`);
  setCloudStatus('Lokalni backup je preuzet.');
}

async function exportRemoteBackup() {
  const workspace = selectedWorkspace();
  if (!workspace) throw new Error('Izaberite radni prostor.');
  const snapshot = await cloudRequest(`/api/workspaces/${encodeURIComponent(workspace.id)}/database`);
  const data = normalizeCloudDatabase(snapshot.data);
  const payload = normalizeBackupPayload({
    format: CLOUD_BACKUP_FORMAT,
    formatVersion: CLOUD_BACKUP_VERSION,
    appVersion: 'cloud',
    exportedAt: new Date().toISOString(),
    data,
    uxPrefs: readUxPrefs()
  });
  const date = new Date().toISOString().replace(/[:.]/g, '-');
  downloadBackup(payload, `furniturebompro-cloud-${date}.json`);
  cloudRemoteBackupExportedFor = `${workspace.id}:${snapshot.revision}`;
  setCloudStatus('Cloud backup je preuzet.');
}

async function acceptWorkspaceInvite() {
  if (!pendingInviteToken) return null;
  const result = await cloudRequest('/api/workspace-invitations/accept', {
    method: 'POST',
    body: { token: pendingInviteToken }
  });
  clearPendingInvite();
  return result.workspace_id;
}

document.getElementById('openCloudSync').addEventListener('click', async () => {
  const dialog = document.getElementById('cloudDialog');
  if (!dialog.open) dialog.showModal();
  await refreshCloudAccount();
});
document.getElementById('closeCloudDialog').addEventListener('click', () => {
  document.getElementById('cloudDialog').close();
});
document.getElementById('cloudWorkspaceSelect').addEventListener('change', () => {
  const workspace = selectedWorkspace();
  if (workspace) {
    try {
      const metadata = readCloudMeta();
      metadata.selectedWorkspaceId = workspace.id;
      localStorage.setItem(CLOUD_META_KEY, JSON.stringify(metadata));
    } catch (error) {
      setCloudStatus(error.message, 'error');
    }
  }
  runCloudAction(refreshWorkspace);
});
document.getElementById('cloudRefresh').addEventListener('click', () => runCloudAction(async () => {
  if (pendingInviteToken && cloudUser) {
    const workspaceId = await acceptWorkspaceInvite();
    await loadWorkspaces(workspaceId);
  } else {
    await loadWorkspaces(document.getElementById('cloudWorkspaceSelect').value);
  }
}));

document.getElementById('cloudLoginForm').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  runCloudAction(async () => {
    const values = Object.fromEntries(new FormData(form));
    const result = await cloudRequest('/api/auth/login', { method: 'POST', body: values });
    await refreshAccount(result.user);
    setCloudStatus('Prijavljeni ste.');
  });
});
document.getElementById('cloudRegisterForm').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  runCloudAction(async () => {
    const values = Object.fromEntries(new FormData(form));
    const result = await cloudRequest('/api/auth/register', { method: 'POST', body: values });
    form.reset();
    setCloudStatus(`${result.message} Lokalni projekti nisu poslati; uvoz možete pokrenuti nakon prijave.`);
  });
});
document.getElementById('cloudResetForm').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  runCloudAction(async () => {
    const values = Object.fromEntries(new FormData(form));
    const result = await cloudRequest('/api/auth/password-reset', { method: 'POST', body: values });
    form.reset();
    setCloudStatus(result.message);
  });
});
document.getElementById('cloudMicrosoftLogin').addEventListener('click', () => {
  window.location.assign('/api/auth/microsoft');
});
document.getElementById('cloudLinkMicrosoft').addEventListener('click', () => runCloudAction(async () => {
  const result = await cloudRequest('/api/auth/microsoft/link', { method: 'POST' });
  const url = new URL(result.authorization_url, window.location.origin);
  if (url.protocol !== 'https:' || url.hostname !== 'login.microsoftonline.com') {
    throw new Error('Server je vratio neispravnu Microsoft prijavnu adresu.');
  }
  window.location.assign(url.href);
}));
document.getElementById('cloudLogout').addEventListener('click', () => runCloudAction(async () => {
  await cloudRequest('/api/auth/logout', { method: 'POST', body: {} });
  cloudUser = null;
  cloudComparison = null;
  await refreshAccount(null);
  setCloudStatus('Odjavljeni ste. Lokalni projekti su ostali na ovom uređaju.');
}));
document.getElementById('cloudCreateWorkspace').addEventListener('click', () => runCloudAction(async () => {
  const name = window.prompt('Naziv novog radnog prostora:');
  if (name === null) return;
  const workspace = await cloudRequest('/api/workspaces', { method: 'POST', body: { name } });
  await loadWorkspaces(workspace.id);
  setCloudStatus(`Radni prostor „${workspace.name}“ je kreiran.`);
}));
document.getElementById('cloudInviteForm').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  runCloudAction(async () => {
    const workspace = selectedWorkspace();
    if (!workspace) throw new Error('Izaberite radni prostor.');
    const values = Object.fromEntries(new FormData(form));
    await cloudRequest(`/api/workspaces/${encodeURIComponent(workspace.id)}/invitations`, {
      method: 'POST',
      body: values
    });
    form.reset();
    await loadWorkspaceMembers(workspace);
    setCloudStatus('Pozivnica je poslata.');
  });
});
document.getElementById('cloudUploadLocal').addEventListener('click', () => runCloudAction(uploadLocalData));
document.getElementById('cloudRestoreRemote').addEventListener('click', () => runCloudAction(restoreRemoteData));
document.getElementById('cloudExportLocal').addEventListener('click', () => runCloudAction(exportLocalBackup));
document.getElementById('cloudExportRemote').addEventListener('click', () => runCloudAction(exportRemoteBackup));
document.getElementById('cancelCloudAction').addEventListener('click', () => finishCloudConfirmation(false));
document.getElementById('confirmCloudAction').addEventListener('click', () => finishCloudConfirmation(true));
document.getElementById('cloudActionDialog').addEventListener('close', event => {
  if (cloudConfirmResolver) {
    const resolve = cloudConfirmResolver;
    cloudConfirmResolver = null;
    resolve(event.currentTarget.returnValue === 'confirm');
  }
});
document.getElementById('cloudInviteNotice').addEventListener('click', event => {
  if (event.target.closest('#ignoreCloudInvite')) clearPendingInvite();
});
window.addEventListener('fbp-local-data-saved', () => {
  if (!cloudUser || !document.getElementById('cloudDialog').open) return;
  cloudComparison = null;
  document.getElementById('cloudSyncInfo').textContent =
    'Lokalna baza je promenjena. Osvežite pregled pre slanja ili uvoza.';
  document.getElementById('cloudUploadLocal').hidden = true;
  document.getElementById('cloudRestoreRemote').hidden = true;
  setCloudStatus('Postoje lokalne izmene koje još nisu sinhronizovane.');
});
