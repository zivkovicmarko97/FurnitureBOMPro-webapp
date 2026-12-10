const BACKUP_FORMAT = 'furniturebompro-backup';
const BACKUP_FORMAT_VERSION = 1;
const BACKUP_DB_NAME = new URLSearchParams(window.location.search).get('run-regression-tests') === '1'
  ? `FurnitureBOMBackupDB-regression-${Date.now()}-${Math.random().toString(36).slice(2)}`
  : 'FurnitureBOMBackupDB';
const BACKUP_STORE_NAME = 'snapshots';
const BACKUP_SNAPSHOT_KEY = 'before-last-restore';

function backupError(message) {
  const error = new Error(message);
  error.name = 'BackupError';
  return error;
}

function validateBackupData(data, uxPrefs) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw backupError('Backup ne sadrži ispravne podatke aplikacije.');
  }
  let migratedData;
  try {
    migratedData = migrateDatabaseData(data);
  } catch (error) {
    throw backupError(`Migracija šeme backup-a nije uspela: ${error.message}`);
  }
  for (const key of ['projects', 'elements', 'materials']) {
    if (!Array.isArray(migratedData[key])) throw backupError(`Neispravna ili nedostajuća lista: ${key}.`);
  }
  if (uxPrefs !== undefined && (!uxPrefs || typeof uxPrefs !== 'object' || Array.isArray(uxPrefs))) {
    throw backupError('Podešavanja u backup-u nisu ispravna.');
  }

  let clonedData;
  let clonedPrefs;
  try {
    clonedData = JSON.parse(JSON.stringify(migratedData));
    clonedPrefs = JSON.parse(JSON.stringify(uxPrefs || {}));
  } catch (error) {
    throw backupError(`Podaci backup-a ne mogu da se obrade: ${error.message}`);
  }

  for (const material of clonedData.materials) {
    if (!material || typeof material !== 'object' || Array.isArray(material)) {
      throw backupError('Backup sadrži neispravan zapis materijala.');
    }
    if (material.textureDataUrl) {
      if (typeof material.textureDataUrl !== 'string' ||
          !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(material.textureDataUrl)) {
        throw backupError(`Tekstura materijala "${material.name || material.id || ''}" nije ispravna.`);
      }
    } else if (material.hasTexture) {
      throw backupError(`Nedostaje tekstura za materijal "${material.name || material.id || ''}".`);
    }
  }
  return { data: clonedData, uxPrefs: clonedPrefs };
}

function normalizeBackupPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw backupError('Izabrani fajl nije backup aplikacije.');
  }
  if (payload.format === BACKUP_FORMAT) {
    if (payload.formatVersion !== BACKUP_FORMAT_VERSION) {
      throw backupError(`Nepodržana verzija backup formata: ${payload.formatVersion}.`);
    }
    const validated = validateBackupData(payload.data, payload.uxPrefs);
    return {
      ...validated,
      sourceVersion: payload.appVersion || 'nepoznata',
      exportedAt: payload.exportedAt || null
    };
  }
  if (Array.isArray(payload.projects)) {
    const validated = validateBackupData(payload);
    return { ...validated, sourceVersion: 'legacy', exportedAt: null };
  }
  throw backupError('Izabrani fajl nije prepoznat kao backup aplikacije.');
}

function backupBlobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || backupError('Čitanje teksture nije uspelo.'));
    reader.readAsDataURL(blob);
  });
}

async function createBackupPayload() {
  let data;
  try {
    data = JSON.parse(JSON.stringify(db));
  } catch (error) {
    throw backupError(`Trenutni podaci ne mogu da se pripreme za backup: ${error.message}`);
  }
  if (!Array.isArray(data.materials)) throw backupError('Lista materijala trenutno nije ispravna.');

  for (const material of data.materials) {
    if (material.textureDataUrl) continue;
    if (material.hasTexture) {
      let blob;
      try {
        blob = await getTextureBlob(material.id);
      } catch (error) {
        throw backupError(`Čitanje teksture za "${material.name || material.id}" nije uspelo: ${error.message}`);
      }
      if (!blob) throw backupError(`Nedostaje tekstura za materijal "${material.name || material.id}".`);
      material.textureDataUrl = await backupBlobToDataUrl(blob);
    }
  }

  const validated = validateBackupData(data, readUxPrefs());
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: '1.10.2.23',
    exportedAt: new Date().toISOString(),
    data: validated.data,
    uxPrefs: validated.uxPrefs
  };
}

function openBackupDatabase() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(backupError('Ovaj pregledač ne podržava IndexedDB; bezbednosni backup nije dostupan.'));
      return;
    }
    let blocked = false;
    const request = indexedDB.open(BACKUP_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(BACKUP_STORE_NAME)) {
        request.result.createObjectStore(BACKUP_STORE_NAME);
      }
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error || backupError('Otvaranje baze sigurnosnih kopija nije uspelo.'));
    request.onblocked = () => {
      blocked = true;
      reject(backupError('Baza sigurnosnih kopija je zauzeta u drugom prozoru.'));
    };
  });
}

async function storeRestoreSnapshot(payload) {
  const database = await openBackupDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(BACKUP_STORE_NAME, 'readwrite');
      transaction.objectStore(BACKUP_STORE_NAME).put({
        savedAt: new Date().toISOString(),
        payload
      }, BACKUP_SNAPSHOT_KEY);
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || backupError('Čuvanje sigurnosne kopije nije uspelo.'));
      transaction.onabort = () => reject(transaction.error || backupError('Čuvanje sigurnosne kopije je prekinuto.'));
    });
  } finally {
    database.close();
  }
}

async function readRestoreSnapshot() {
  const database = await openBackupDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(BACKUP_STORE_NAME, 'readonly');
      const request = transaction.objectStore(BACKUP_STORE_NAME).get(BACKUP_SNAPSHOT_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || backupError('Čitanje sigurnosne kopije nije uspelo.'));
      transaction.onabort = () => reject(transaction.error || backupError('Čitanje sigurnosne kopije je prekinuto.'));
    });
  } finally {
    database.close();
  }
}

function backupRecordCounts(data) {
  const projects = data.projects || [];
  return {
    activeProjects: projects.filter(project => !project.archived).length,
    archivedProjects: projects.filter(project => project.archived).length,
    elements: (data.elements || []).length,
    materials: (data.materials || []).length,
    hardware: (data.hardware || []).length,
    textures: (data.materials || []).filter(material => !!material.textureDataUrl).length
  };
}

function setBackupStatus(message, isError = false) {
  const status = document.getElementById('backupStatus');
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function renderBackupPreview(backup, fileName) {
  const host = document.getElementById('backupPreview');
  host.replaceChildren();
  const counts = backupRecordCounts(backup.data);
  const summary = document.createElement('p');
  summary.textContent = `${fileName} · verzija aplikacije ${backup.sourceVersion}`;
  host.append(summary);

  const list = document.createElement('ul');
  const rows = [
    `Aktivni projekti: ${counts.activeProjects}`,
    `Arhivirani projekti: ${counts.archivedProjects}`,
    `Elementi: ${counts.elements}`,
    `Materijali: ${counts.materials}`,
    `Okovi: ${counts.hardware}`,
    `Prenosive teksture: ${counts.textures}`
  ];
  for (const row of rows) {
    const item = document.createElement('li');
    item.textContent = row;
    list.append(item);
  }
  host.append(list);

  const warning = document.createElement('p');
  warning.textContent = 'Uvoz će zameniti sve trenutne projekte, biblioteke i podešavanja.';
  host.append(warning);
}

function refreshBackupPreferences() {
  initCollapsiblePanels();
  initSidebarResize();
  const preferences = readUxPrefs();
  applyCanvasZoom(Number.isFinite(preferences.canvasZoom) ? preferences.canvasZoom : 1);
}

async function applyBackup(backup) {
  const recoveringFromLoadError = !!databaseLoadError;
  if (!recoveringFromLoadError) {
    const currentBackup = await createBackupPayload();
    await storeRestoreSnapshot(currentBackup);
  }

  const previousDb = db;
  const previousPrimary = localStorage.getItem(KEY);
  const previousPrefs = localStorage.getItem(UX_PREFS_KEY);
  const previousLoadError = databaseLoadError;
  const previousProjectId = projectId;
  const previousArchivedId = archivedId;
  const previousElementId = elementId;
  const previousMaterialId = selectedMaterialId;
  const previousTextureImages = new Map(textureImages);
  try {
    db = backup.data;
    localStorage.setItem(KEY, JSON.stringify(db));
    localStorage.setItem(UX_PREFS_KEY, JSON.stringify(backup.uxPrefs));
    if (recoveringFromLoadError) {
      databaseLoadError = null;
      window.location.reload();
      return;
    }
    projectId = null;
    archivedId = null;
    elementId = null;
    selectedMaterialId = null;
    textureImages.clear();
    render();
    refreshBackupPreferences();
    preloadTextures().then(() => renderMaterials()).catch(error => {
      setBackupStatus(`Backup je vraćen, ali učitavanje tekstura nije uspelo: ${error.message}`, true);
    });
  } catch (error) {
    db = previousDb;
    databaseLoadError = previousLoadError;
    projectId = previousProjectId;
    archivedId = previousArchivedId;
    elementId = previousElementId;
    selectedMaterialId = previousMaterialId;
    textureImages.clear();
    previousTextureImages.forEach((image, materialId) => textureImages.set(materialId, image));
    try {
      if (previousPrimary === null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, previousPrimary);
      if (previousPrefs === null) localStorage.removeItem(UX_PREFS_KEY);
      else localStorage.setItem(UX_PREFS_KEY, previousPrefs);
    } catch (rollbackError) {
      throw backupError(`Vraćanje backup-a nije uspelo, a obnova prethodnih podataka takođe nije uspela: ${rollbackError.message}`);
    }
    try {
      render();
    } catch (renderError) {
      throw backupError(`Vraćanje backup-a nije uspelo; prethodni podaci su sačuvani, ali prikaz nije obnovljen: ${renderError.message}`);
    }
    throw backupError(`Vraćanje backup-a nije uspelo: ${error.message}`);
  }
}

let pendingBackupRestore = null;

document.getElementById('exportBackup').addEventListener('click', async () => {
  const button = document.getElementById('exportBackup');
  button.disabled = true;
  try {
    const payload = await createBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const date = new Date().toISOString().replace(/[:.]/g, '-');
    link.href = url;
    link.download = `furniturebompro-backup-${date}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupStatus('Backup je izvezen.');
  } catch (error) {
    setBackupStatus(`Izvoz nije uspeo: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('selectBackup').addEventListener('click', () => {
  document.getElementById('backupFile').click();
});

document.getElementById('backupFile').addEventListener('change', async event => {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    const backup = normalizeBackupPayload(payload);
    pendingBackupRestore = { backup, fileName: file.name };
    renderBackupPreview(backup, file.name);
    document.getElementById('backupDialogError').textContent = '';
    document.getElementById('confirmBackupRestore').disabled = false;
    document.getElementById('backupDialog').showModal();
  } catch (error) {
    setBackupStatus(`Backup nije moguće uvesti: ${error.message}`, true);
  } finally {
    event.target.value = '';
  }
});

document.getElementById('restorePreviousBackup').addEventListener('click', async () => {
  const button = document.getElementById('restorePreviousBackup');
  button.disabled = true;
  try {
    const snapshot = await readRestoreSnapshot();
    if (!snapshot || !snapshot.payload) throw backupError('Nije pronađena prethodna sigurnosna kopija.');
    const backup = normalizeBackupPayload(snapshot.payload);
    pendingBackupRestore = { backup, fileName: 'Prethodno stanje aplikacije' };
    renderBackupPreview(backup, pendingBackupRestore.fileName);
    document.getElementById('backupDialogError').textContent = '';
    document.getElementById('confirmBackupRestore').disabled = false;
    document.getElementById('backupDialog').showModal();
  } catch (error) {
    setBackupStatus(`Prethodno stanje nije moguće učitati: ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('cancelBackupRestore').addEventListener('click', () => {
  pendingBackupRestore = null;
  document.getElementById('backupDialog').close();
});

document.getElementById('confirmBackupRestore').addEventListener('click', async () => {
  if (!pendingBackupRestore) return;
  const button = document.getElementById('confirmBackupRestore');
  button.disabled = true;
  document.getElementById('backupDialogError').textContent = '';
  try {
    await applyBackup(pendingBackupRestore.backup);
    document.getElementById('backupDialog').close();
    document.getElementById('restorePreviousBackup').hidden = false;
    setBackupStatus('Backup je vraćen. Prethodno stanje je sačuvano i može da se vrati.');
    pendingBackupRestore = null;
  } catch (error) {
    document.getElementById('backupDialogError').textContent = error.message;
    button.disabled = false;
  }
});

document.getElementById('recoverDataFromBackup').addEventListener('click', () => {
  document.getElementById('selectBackup').click();
});

if (databaseLoadError) {
  const warning = document.getElementById('dataLoadWarning');
  document.getElementById('dataLoadWarningText').textContent =
    `${databaseLoadError.message} Podaci nisu menjani; uvezite validan backup za oporavak.`;
  warning.hidden = false;
  const recoveryControls = new Set([
    'recoverDataFromBackup',
    'exportBackup',
    'selectBackup',
    'restorePreviousBackup',
    'backupFile',
    'cancelBackupRestore',
    'confirmBackupRestore'
  ]);
  document.querySelectorAll('button, input, select, textarea').forEach(control => {
    if (!recoveryControls.has(control.id)) control.disabled = true;
  });
  document.getElementById('exportBackup').disabled = true;
  setBackupStatus('Aplikacija je u režimu oporavka; izmene su zaključane.', true);
}

readRestoreSnapshot().then(snapshot => {
  if (snapshot && snapshot.payload) {
    document.getElementById('restorePreviousBackup').hidden = false;
    setBackupStatus('Dostupna je prethodna sigurnosna kopija.');
  }
}).catch(error => {
  setBackupStatus(`Provera prethodne sigurnosne kopije nije uspela: ${error.message}`, true);
});
