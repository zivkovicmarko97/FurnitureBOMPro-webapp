(async function () {
  const originalDb = db;
  const originalProjectId = projectId;
  const addElementButton = document.getElementById('addElement');
  const originalAddElementDisabled = addElementButton.disabled;
  const results = [];
  let editorTestDraftKey = '';

  async function deleteIsolatedBackupDatabase() {
    if (!BACKUP_DB_NAME.startsWith('FurnitureBOMBackupDB-regression-')) return;
    await new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase(BACKUP_DB_NAME);
      request.onsuccess = resolve;
      request.onerror = () => reject(request.error || new Error('Brisanje testne IndexedDB baze nije uspelo.'));
      request.onblocked = () => reject(new Error('Testna IndexedDB baza je zauzeta i nije mogla biti obrisana.'));
    });
  }

  function runFixture(name, element, checks) {
    const parts = partsFor(element);
    const assertions = checks.map(([label, check]) => {
      try {
        return { label, passed: !!check(parts) };
      } catch (error) {
        return { label, passed: false, error: error.message };
      }
    });
    results.push({ name, assertions });
  }

  function runCuttingOptimizationFixtures() {
    const assertions = [];
    const check = (label, passed) => assertions.push({ label, passed: !!passed });
    const board = { width: 2800, height: 2070 };
    const packed = packCuttingSheets([
      { name: 'Bočna stranica', width: 1400, height: 1000, qty: 1 },
      { name: 'Polica', width: 1000, height: 1000, qty: 2 }
    ], board, 3, false);
    const placements = packed.sheets.flatMap(sheet => sheet.placements);
    const inBounds = packed.sheets.every(sheet => sheet.placements.every(part =>
      part.x >= 0 && part.y >= 0 && part.x + part.width <= sheet.width && part.y + part.height <= sheet.height));
    const nonOverlapping = packed.sheets.every(sheet => sheet.placements.every((first, index) =>
      sheet.placements.slice(index + 1).every(second =>
        first.x + first.width <= second.x || second.x + second.width <= first.x ||
        first.y + first.height <= second.y || second.y + second.height <= first.y)));
    check('Guillotine raspored postavlja sve delove unutar ploče bez preklapanja',
      packed.sheets.length === 1 && placements.length === 3 && inBounds && nonOverlapping);

    const grainLocked = packCuttingSheets([{ name: 'Bočna', width: 2100, height: 800, qty: 1 }],
      { width: 1000, height: 2200 }, 3, false);
    const grainFree = packCuttingSheets([{ name: 'Bočna', width: 2100, height: 800, qty: 1 }],
      { width: 1000, height: 2200 }, 3, true);
    check('Smer godova blokira okretanje, a materijal bez smera dozvoljava rotaciju',
      grainLocked.unplaced.length === 1 && grainFree.sheets[0]?.placements[0]?.rotated === true);

    const verticalGrainGroup = renderCuttingGroup({
      id: 'vertical-grain',
      material: { name: 'Vertikalni godovi', thickness: 18, grainDirection: 'vertical' },
      parts: [
        { name: 'Vrata 1', elementName: 'Test', width: 373, height: 2370, qty: 2 },
        { name: 'Leđa', elementName: 'Test', width: 1200, height: 2370, qty: 1 },
        { name: 'Pregrada', elementName: 'Test', width: 2334, height: 600, qty: 2 }
      ]
    }, { kerfMm: 3, sheetByMaterial: {} });
    const horizontalGrainGroup = renderCuttingGroup({
      id: 'horizontal-grain',
      material: { name: 'Horizontalni godovi', thickness: 18, grainDirection: 'horizontal' },
      parts: [
        { name: 'Vrata 1', elementName: 'Test', width: 2370, height: 373, qty: 1 },
        { name: 'Vrata 2', elementName: 'Test', width: 373, height: 2370, qty: 1 }
      ]
    }, { kerfMm: 3, sheetByMaterial: {} });
    check('Vertikalni godovi poravnavaju dužu osu sa stranom ploče od 2800 mm bez okretanja godova',
      verticalGrainGroup.sheetCount === 2 && verticalGrainGroup.placedCount === 5 &&
      verticalGrainGroup.unplacedCount === 0 && verticalGrainGroup.html.includes('2070 × 2800 mm') &&
      verticalGrainGroup.html.includes('600 × 2334 mm, rotirano') &&
      verticalGrainGroup.html.includes('duže ose delova poravnate su sa godovima'));
    check('Horizontalni godovi zadržavaju orijentaciju ploče i poravnavaju dužu osu bez okretanja godova',
      horizontalGrainGroup.sheetCount === 1 && horizontalGrainGroup.placedCount === 2 &&
      horizontalGrainGroup.unplacedCount === 0 && horizontalGrainGroup.html.includes('2800 × 2070 mm') &&
      horizontalGrainGroup.html.includes('2370 × 373 mm, rotirano'));

    const noKerf = packCuttingSheets([{ name: 'Panel', width: 1000, height: 1000, qty: 2 }],
      { width: 2000, height: 1000 }, 0, false);
    const withKerf = packCuttingSheets([{ name: 'Panel', width: 1000, height: 1000, qty: 2 }],
      { width: 2000, height: 1000 }, 3, false);
    check('Širina reza se uračunava između susednih delova',
      noKerf.sheets.length === 1 && withKerf.sheets.length === 2);

    const trimmed = packCuttingSheets([
      { name: 'Panel sa obrezivanjem', width: 2780, height: 2050, qty: 1 }
    ], board, 3, false, 10);
    const trimmedPlacement = trimmed.sheets[0]?.placements[0];
    check('Obrezivanje čuva rub od 10 mm oko svih delova',
      trimmedPlacement?.x === 10 && trimmedPlacement?.y === 10 &&
      trimmedPlacement.x + trimmedPlacement.width <= 2790 &&
      trimmedPlacement.y + trimmedPlacement.height <= 2060);

    const fitsWithoutTrim = packCuttingSheets([{ name: 'Širok panel', width: 2790, height: 1000, qty: 1 }],
      board, 3, true);
    const tooWideAfterTrim = packCuttingSheets([{ name: 'Širok panel', width: 2790, height: 1000, qty: 1 }],
      board, 3, true, 10);
    check('Trim umanjuje korisnu površinu i prijavljuje deo koji više ne staje',
      fitsWithoutTrim.unplaced.length === 0 && tooWideAfterTrim.unplaced.length === 1);
    check('Nova podešavanja trimovanja podrazumevano su prazna odnosno 0 mm',
      Object.keys(cuttingSettingsFor({}).trimByMaterial).length === 0);

    const trimmedGroup = renderCuttingGroup({
      id: 'trim-test',
      material: { name: 'Trim test', thickness: 18, grainDirection: 'none' },
      parts: [{ name: 'Panel', elementName: 'Test', width: 500, height: 400, qty: 1 }]
    }, { kerfMm: 3, sheetByMaterial: {}, trimByMaterial: { 'trim-test': 10 } });
    check('Dijagram označava obrezane ivice i izračunava njihovu površinu',
      trimmedGroup.trimMm === 10 && trimmedGroup.trimArea > 0 &&
      trimmedGroup.html.includes('Obrezivanje: 10 mm po ivici') &&
      trimmedGroup.html.includes('x="10" y="10"'));

    const saved = {
      db,
      projectId,
      elementId,
      selectedMaterialId,
      primaryData: localStorage.getItem(KEY)
    };
    try {
      db = {
        projects: [{ id: 'cutting-regression', name: 'Optimizacija test' }],
        elements: [{
          id: 'cutting-element',
          projectId: 'cutting-regression',
          type: 'Komoda',
          name: 'Test komoda',
          width: 900,
          height: 800,
          depth: 450,
          partitions: 0,
          drawers: 2,
          doors: 0,
          corpusMaterialId: 'cut-corpus',
          frontMaterialId: 'cut-front',
          backMaterialId: 'cut-back'
        }],
        materials: [
          { id: 'cut-corpus', name: 'Test korpus', thickness: 18, grainDirection: 'vertical' },
          { id: 'cut-front', name: 'Test front', thickness: 18, grainDirection: 'none' },
          { id: 'cut-back', name: 'Test leđa', thickness: 3, grainDirection: 'none' }
        ],
        hardware: []
      };
      projectId = 'cutting-regression';
      elementId = null;
      selectedMaterialId = null;
      render();
      const optimizer = document.getElementById('cutOptimizer');
      const sheetSelect = optimizer?.querySelector('[data-cutting-sheet="cut-corpus"]');
      const trimInput = optimizer?.querySelector('[data-cutting-trim="cut-corpus"]');
      check('Krojna lista prikazuje podešavanja i dijagrame po materijalu',
        !!optimizer && !!sheetSelect && optimizer.querySelectorAll('.cutting-sheet-svg').length > 0 &&
        optimizer.textContent.includes('Optimizacija krojenja'));
      check('Standardni format ploče je početno podešen na 2800 × 2070 mm',
        sheetSelect?.value === '2800x2070');
      check('Obrezivanje se podešava posebno po materijalu i počinje od 0 mm',
        trimInput?.value === '0');

      if (sheetSelect) {
        sheetSelect.value = '2500x1250';
        sheetSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const kerfInput = document.querySelector('[data-cutting-kerf]');
      if (kerfInput) {
        kerfInput.value = '4';
        kerfInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const savedTrimInput = document.querySelector('[data-cutting-trim="cut-corpus"]');
      if (savedTrimInput) {
        savedTrimInput.value = '10';
        savedTrimInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const savedProject = JSON.parse(localStorage.getItem(KEY)).projects[0];
      check('Format ploče i širina reza se čuvaju uz projekat',
        savedProject.cuttingSettings.sheetByMaterial['cut-corpus'] === '2500x1250' &&
        savedProject.cuttingSettings.kerfMm === 4);
      check('Obrezivanje po materijalu se čuva uz podešavanja projekta',
        savedProject.cuttingSettings.trimByMaterial['cut-corpus'] === 10);
    } catch (error) {
      check(`Test interfejsa se izvršio bez greške: ${error.message}`, false);
    } finally {
      db = saved.db;
      projectId = saved.projectId;
      elementId = saved.elementId;
      selectedMaterialId = saved.selectedMaterialId;
      if (saved.primaryData === null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, saved.primaryData);
      render();
    }
    results.push({ name: 'Optimizacija krojenja', assertions });
  }

  async function runCloudUiFixtures() {
    const saved = {
      db,
      projectId,
      archivedId,
      elementId,
      selectedMaterialId,
      databaseLoadError,
      textureImages: new Map(textureImages),
      pendingBackupRestore,
      primaryData: localStorage.getItem(KEY),
      uxPrefs: localStorage.getItem(UX_PREFS_KEY),
      fetch: window.fetch,
      downloadBackup,
      cloudUser,
      cloudWorkspaces,
      cloudComparison,
      cloudBusy,
      cloudConfirmResolver,
      cloudRemoteBackupExportedFor,
      cloudMeta: localStorage.getItem(CLOUD_META_KEY),
      restorePreviousHidden: document.getElementById('restorePreviousBackup').hidden,
      cloudStatus: {
        text: document.getElementById('cloudStatus').textContent,
        className: document.getElementById('cloudStatus').className
      },
      cloudWorkspaceSummary: document.getElementById('cloudWorkspaceSummary').textContent,
      cloudSyncInfo: {
        text: document.getElementById('cloudSyncInfo').textContent,
        className: document.getElementById('cloudSyncInfo').className
      },
      backupStatus: {
        text: document.getElementById('backupStatus').textContent,
        className: document.getElementById('backupStatus').className
      },
      backupPreview: document.getElementById('backupPreview').innerHTML,
      backupDialogError: document.getElementById('backupDialogError').textContent,
      backupConfirmDisabled: document.getElementById('confirmBackupRestore').disabled,
      restorePreviousDisabled: document.getElementById('restorePreviousBackup').disabled
    };
    const cloudResults = [];
    const emptyData = { projects: [], elements: [], materials: [], hardware: [] };
    const makeData = id => ({
      projects: [{ id, name: id }],
      elements: [],
      materials: [{ id: `material-${id}`, name: 'Test materijal', thickness: 18 }],
      hardware: []
    });

    function response(status, payload) {
      return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: name => name.toLowerCase() === 'content-type' ? 'application/json' : '' },
        json: async () => payload,
        text: async () => JSON.stringify(payload)
      };
    }

    function prepareCloudFixture(options) {
      const fixture = {
        authenticated: options.authenticated !== false,
        localData: options.localData || makeData('local-project'),
        remoteData: options.remoteData || emptyData,
        revision: options.revision || 1,
        conflictOnPut: !!options.conflictOnPut,
        conflictRemoteData: options.conflictRemoteData || makeData('concurrent-project'),
        calls: [],
        putRequests: []
      };
      db = fixture.localData;
      cloudUser = null;
      cloudWorkspaces = [];
      cloudComparison = null;
      cloudBusy = false;
      cloudConfirmResolver = null;
      cloudRemoteBackupExportedFor = '';
      localStorage.removeItem(CLOUD_META_KEY);

      window.fetch = async (input, requestOptions = {}) => {
        const path = new URL(String(input), window.location.href).pathname.replace(/^\/[A-Za-z]:/, '');
        const method = (requestOptions.method || 'GET').toUpperCase();
        const body = requestOptions.body ? JSON.parse(requestOptions.body) : null;
        fixture.calls.push({ method, path, body });

        if (method === 'GET' && path === '/api/config') {
          return response(200, { microsoft_enabled: false });
        }
        if (method === 'GET' && path === '/api/auth/me') {
          return fixture.authenticated
            ? response(200, { display_name: 'Test korisnik', email: 'test@example.com' })
            : response(401, { detail: 'Prijava je potrebna.' });
        }
        if (method === 'POST' && path === '/api/auth/register') {
          return response(201, { message: 'Nalog je kreiran. Proverite e-poštu.' });
        }
        if (method === 'GET' && path === '/api/workspaces') {
          return response(200, [{ id: 'test-workspace', name: 'Test radionica', role: 'owner' }]);
        }
        if (method === 'GET' && path === '/api/workspaces/test-workspace/members') {
          return response(200, []);
        }
        if (path === '/api/workspaces/test-workspace/database' && method === 'GET') {
          return response(200, { data: fixture.remoteData, revision: fixture.revision });
        }
        if (path === '/api/workspaces/test-workspace/database' && method === 'PUT') {
          fixture.putRequests.push(body);
          if (fixture.conflictOnPut) {
            fixture.remoteData = fixture.conflictRemoteData;
            fixture.revision += 1;
            return response(409, { detail: 'Radni prostor je promenjen.' });
          }
          fixture.remoteData = body.data;
          fixture.revision += 1;
          return response(200, { revision: fixture.revision });
        }
        return response(404, { detail: `Nepoznat test API zahtev: ${method} ${path}` });
      };
      return fixture;
    }

    async function waitFor(predicate) {
      for (let attempt = 0; attempt < 150; attempt += 1) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw new Error(`Isteklo je vreme čekanja na cloud UI stanje (comparison=${cloudComparison?.state || 'none'}, busy=${cloudBusy}, status="${document.getElementById('cloudStatus').textContent}", info="${document.getElementById('cloudSyncInfo').textContent}").`);
    }

    async function openCloudFixture(fixture) {
      const dialog = document.getElementById('cloudDialog');
      if (dialog.open) dialog.close();
      cloudComparison = null;
      document.getElementById('cloudWorkspaceSummary').textContent = '';
      document.getElementById('cloudSyncInfo').textContent = '';
      document.getElementById('openCloudSync').click();
      await waitFor(() => fixture.authenticated
        ? cloudComparison?.workspace.id === 'test-workspace' &&
          cloudComparison.snapshot.revision === fixture.revision
        : fixture.calls.some(call => call.method === 'GET' && call.path === '/api/auth/me') &&
          !document.getElementById('cloudAuthPanel').hidden &&
          document.getElementById('cloudStatus').textContent.includes('Prijavite se.'));
    }

    async function runCase(name, options, exercise) {
      const assertions = [];
      const check = (label, passed) => assertions.push({ label, passed: !!passed });
      let fixture;
      try {
        fixture = prepareCloudFixture(options);
        await openCloudFixture(fixture);
        await exercise(fixture, check);
      } catch (error) {
        const location = error.stack ? error.stack.split('\n').slice(1, 3).join(' ') : '';
        check(`Scenario se izvršio bez greške: ${error.message} ${location}`, false);
      } finally {
        if (cloudConfirmResolver) finishCloudConfirmation(false);
        const actionDialog = document.getElementById('cloudActionDialog');
        if (actionDialog.open) actionDialog.close('cancel');
        const backupDialog = document.getElementById('backupDialog');
        if (backupDialog.open) backupDialog.close();
        const cloudDialog = document.getElementById('cloudDialog');
        if (cloudDialog.open) cloudDialog.close();
        try {
          await waitFor(() => !cloudBusy);
        } catch {
          cloudBusy = false;
        }
      }
      cloudResults.push({ name, assertions });
    }

    try {
      await runCase('Cloud UI — registracija bez slanja lokalnih podataka', {
        authenticated: false,
        localData: makeData('registration-local-project')
      }, async (fixture, check) => {
        const localBefore = JSON.stringify(db);
        const form = document.getElementById('cloudRegisterForm');
        form.closest('details').open = true;
        form.elements.namedItem('display_name').value = 'Test korisnik';
        form.elements.namedItem('email').value = 'test@example.com';
        form.elements.namedItem('password').value = 'test-password-123';
        form.elements.namedItem('workspace_name').value = 'Test radionica';
        form.requestSubmit();
        await waitFor(() => fixture.calls.some(call => call.method === 'POST' && call.path === '/api/auth/register'));
        await waitFor(() => !cloudBusy);
        const request = fixture.calls.find(call => call.method === 'POST' && call.path === '/api/auth/register');
        check('Registracija šalje samo nalog i naziv radionice', Object.keys(request.body).sort().join(',') === 'display_name,email,password,workspace_name');
        check('Registracija ne šalje lokalne projekte i ne poziva upload API', !Object.keys(request.body).some(key => ['projects', 'elements', 'materials', 'hardware', 'data'].includes(key)) &&
          !fixture.calls.some(call => call.method === 'PUT' || call.path.endsWith('/database')));
        check('Lokalni podaci ostaju nepromenjeni', JSON.stringify(db) === localBefore);
      });

      await runCase('Cloud UI — slanje lokalnih podataka zahteva potvrdu', {
        localData: makeData('upload-local-project'),
        remoteData: emptyData,
        revision: 3
      }, async (fixture, check) => {
        const localBefore = JSON.stringify(db);
        const upload = document.getElementById('cloudUploadLocal');
        upload.click();
        await waitFor(() => document.getElementById('cloudActionDialog').open);
        check('Dijalog potvrde se prikazuje pre slanja', fixture.putRequests.length === 0);
        document.getElementById('cancelCloudAction').click();
        await waitFor(() => !document.getElementById('cloudActionDialog').open && !cloudBusy);
        check('Otkazivanje ne šalje podatke', fixture.putRequests.length === 0);

        upload.click();
        await waitFor(() => document.getElementById('cloudActionDialog').open);
        document.getElementById('confirmCloudAction').click();
        await waitFor(() => fixture.putRequests.length === 1 && !cloudBusy);
        check('Potvrda šalje tačnu lokalnu bazu uz očekivanu reviziju', fixture.putRequests[0].expected_revision === 3 &&
          fixture.putRequests[0].data.projects[0].id === 'upload-local-project');
        check('Slanje ne menja lokalne podatke', JSON.stringify(db) === localBefore);
      });

      await runCase('Cloud UI — backup i fraza pre zamene cloud podataka', {
        localData: makeData('overwrite-local-project'),
        remoteData: makeData('overwrite-cloud-project'),
        revision: 7
      }, async (fixture, check) => {
        const downloads = [];
        downloadBackup = (payload, name) => downloads.push({ payload, name });
        const upload = document.getElementById('cloudUploadLocal');
        const readsBeforeUpload = fixture.calls.filter(call => call.method === 'GET' && call.path.endsWith('/database')).length;
        upload.click();
        await waitFor(() => fixture.calls.filter(call => call.method === 'GET' && call.path.endsWith('/database')).length > readsBeforeUpload && !cloudBusy);
        const noBackupBlocked = fixture.putRequests.length === 0 &&
          !document.getElementById('cloudActionDialog').open &&
          document.getElementById('cloudStatus').textContent.includes('Pre zamene cloud podataka prvo preuzmite');
        check('Zamena je blokirana dok se ne preuzme cloud backup', noBackupBlocked);

        document.getElementById('cloudExportRemote').click();
        await waitFor(() => downloads.length === 1 && !cloudBusy);
        check('Preuzet je backup baš iz cloud-a', downloads[0].name.startsWith('furniturebompro-cloud-') &&
          downloads[0].payload.data.projects[0].id === 'overwrite-cloud-project');

        upload.click();
        await waitFor(() => document.getElementById('cloudActionDialog').open);
        const phrase = document.querySelector('#cloudPhraseWrap input');
        const confirm = document.getElementById('confirmCloudAction');
        check('Potvrda PREPIŠI je obavezna i početno onemogućena', !!phrase && confirm.disabled);
        phrase.value = 'pogrešno';
        phrase.dispatchEvent(new Event('input', { bubbles: true }));
        check('Pogrešna fraza ne omogućava zamenu', confirm.disabled);
        document.getElementById('cancelCloudAction').click();
        await waitFor(() => !document.getElementById('cloudActionDialog').open && !cloudBusy);
        check('Otkazivanje posle backupa i dalje ne šalje podatke', fixture.putRequests.length === 0);

        upload.click();
        await waitFor(() => document.getElementById('cloudActionDialog').open);
        const confirmedPhrase = document.querySelector('#cloudPhraseWrap input');
        confirmedPhrase.value = 'prepiši';
        confirmedPhrase.dispatchEvent(new Event('input', { bubbles: true }));
        document.getElementById('confirmCloudAction').click();
        await waitFor(() => fixture.putRequests.length === 1 && !cloudBusy);
        check('Ispravna fraza šalje lokalni snimak za aktuelnu reviziju', fixture.putRequests[0].expected_revision === 7 &&
          fixture.putRequests[0].data.projects[0].id === 'overwrite-local-project');
      });

      await runCase('Cloud UI — uvoz uz potvrdu i vraćanje prethodne lokalne baze', {
        localData: makeData('rollback-local-project'),
        remoteData: makeData('rollback-cloud-project'),
        revision: 4
      }, async (fixture, check) => {
        check('Test koristi izolovanu IndexedDB bazu',
          BACKUP_DB_NAME.startsWith('FurnitureBOMBackupDB-regression-'));
        const restore = document.getElementById('cloudRestoreRemote');
        check('Konflikt prikazuje dostupnu akciju za uvoz',
          cloudComparison?.state === 'conflict' && !restore.hidden && !restore.disabled && document.getElementById('cloudDialog').open && !databaseLoadError);
        restore.click();
        await waitFor(() => document.getElementById('cloudActionDialog').open);
        const phrase = document.querySelector('#cloudPhraseWrap input');
        const confirm = document.getElementById('confirmCloudAction');
        check('Uvoz postojeće lokalne baze zahteva frazu ZAMENI', !!phrase && confirm.disabled);
        phrase.value = 'ZAMENI';
        phrase.dispatchEvent(new Event('input', { bubbles: true }));
        confirm.click();
        await waitFor(() => !cloudBusy && !document.getElementById('cloudActionDialog').open);
        check('Cloud snimak je stvarno primenjen', db.projects[0]?.id === 'rollback-cloud-project' &&
          JSON.parse(localStorage.getItem(KEY)).projects[0]?.id === 'rollback-cloud-project' &&
          !document.getElementById('restorePreviousBackup').hidden);
        const previousSnapshot = await readRestoreSnapshot();
        check('Prethodna lokalna baza je sačuvana u IndexedDB',
          previousSnapshot?.payload?.data?.projects?.[0]?.id === 'rollback-local-project' &&
          Number.isFinite(Date.parse(previousSnapshot.savedAt)));

        document.getElementById('closeCloudDialog').click();
        document.getElementById('restorePreviousBackup').click();
        await waitFor(() => document.getElementById('backupDialog').open);
        document.getElementById('confirmBackupRestore').click();
        await waitFor(() => !document.getElementById('backupDialog').open &&
          db.projects[0]?.id === 'rollback-local-project');
        const restoredSnapshot = await readRestoreSnapshot();
        check('Prethodna baza je stvarno vraćena iz IndexedDB',
          JSON.parse(localStorage.getItem(KEY)).projects[0]?.id === 'rollback-local-project' &&
          restoredSnapshot?.payload?.data?.projects?.[0]?.id === 'rollback-cloud-project');
      });

      await runCase('Cloud UI — konflikt revizije ne prepisuje niti ponavlja slanje', {
        localData: makeData('conflict-local-project'),
        remoteData: emptyData,
        revision: 5,
        conflictOnPut: true,
        conflictRemoteData: makeData('conflict-concurrent-project')
      }, async (fixture, check) => {
        const localBefore = JSON.stringify(db);
        const upload = document.getElementById('cloudUploadLocal');
        check('Lokalne izmene prikazuju akciju za slanje',
          cloudComparison?.state === 'local-only' && !upload.hidden && !upload.disabled && document.getElementById('cloudDialog').open && !databaseLoadError);
        upload.click();
        await waitFor(() => document.getElementById('cloudActionDialog').open);
        document.getElementById('confirmCloudAction').click();
        await waitFor(() => fixture.putRequests.length === 1 && !cloudBusy &&
          document.getElementById('cloudSyncInfo').textContent.includes('Nema automatskog spajanja'));
        check('Konflikt osvežava stanje umesto automatskog ponovnog slanja', fixture.putRequests.length === 1 &&
          fixture.putRequests[0].expected_revision === 5);
        check('Konkurentni cloud podaci ne zamenjuju lokalnu bazu', JSON.stringify(db) === localBefore &&
          fixture.remoteData.projects[0].id === 'conflict-concurrent-project');
      });
    } finally {
      if (cloudConfirmResolver) finishCloudConfirmation(false);
      for (const id of ['cloudActionDialog', 'backupDialog', 'cloudDialog']) {
        const dialog = document.getElementById(id);
        if (dialog.open) dialog.close();
      }
      window.fetch = saved.fetch;
      downloadBackup = saved.downloadBackup;
      db = saved.db;
      projectId = saved.projectId;
      archivedId = saved.archivedId;
      elementId = saved.elementId;
      selectedMaterialId = saved.selectedMaterialId;
      databaseLoadError = saved.databaseLoadError;
      textureImages.clear();
      saved.textureImages.forEach((image, materialId) => textureImages.set(materialId, image));
      pendingBackupRestore = saved.pendingBackupRestore;
      cloudUser = saved.cloudUser;
      cloudWorkspaces = saved.cloudWorkspaces;
      cloudComparison = saved.cloudComparison;
      cloudBusy = saved.cloudBusy;
      cloudConfirmResolver = saved.cloudConfirmResolver;
      cloudRemoteBackupExportedFor = saved.cloudRemoteBackupExportedFor;
      document.getElementById('restorePreviousBackup').hidden = saved.restorePreviousHidden;
      document.getElementById('cloudStatus').textContent = saved.cloudStatus.text;
      document.getElementById('cloudStatus').className = saved.cloudStatus.className;
      document.getElementById('cloudWorkspaceSummary').textContent = saved.cloudWorkspaceSummary;
      document.getElementById('cloudSyncInfo').textContent = saved.cloudSyncInfo.text;
      document.getElementById('cloudSyncInfo').className = saved.cloudSyncInfo.className;
      document.getElementById('backupStatus').textContent = saved.backupStatus.text;
      document.getElementById('backupStatus').className = saved.backupStatus.className;
      document.getElementById('backupPreview').innerHTML = saved.backupPreview;
      document.getElementById('backupDialogError').textContent = saved.backupDialogError;
      document.getElementById('confirmBackupRestore').disabled = saved.backupConfirmDisabled;
      document.getElementById('restorePreviousBackup').disabled = saved.restorePreviousDisabled;
      if (saved.primaryData === null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, saved.primaryData);
      if (saved.uxPrefs === null) localStorage.removeItem(UX_PREFS_KEY);
      else localStorage.setItem(UX_PREFS_KEY, saved.uxPrefs);
      if (saved.cloudMeta === null) localStorage.removeItem(CLOUD_META_KEY);
      else localStorage.setItem(CLOUD_META_KEY, saved.cloudMeta);
      render();
    }

    results.push(...cloudResults);
  }

  try {
    db = {
      projects: [],
      elements: [],
      materials: [
        { id: 'corpus', name: 'Korpus 18', thickness: 18 },
        { id: 'front', name: 'Front', thickness: 18 },
        { id: 'back', name: 'HDF', thickness: 3 }
      ],
      hardware: []
    };

    const base = {
      projectId: 'regression-project',
      corpusMaterialId: 'corpus',
      frontMaterialId: 'front',
      backMaterialId: 'back',
      fieldWidthMode: 'equal'
    };

    runFixture('Komoda — osnovna', {
      ...base, type: 'Komoda', width: 900, height: 800, depth: 450, partitions: 0, drawers: 2,
      fieldConfigs: [{ drawers: 2, frontMode: 'door_only' }]
    }, [
      ['Bočne stranice su 800 × 450 mm, količina 2', p => p.some(x => x.name === 'Bočna stranica' && x.width === 800 && x.height === 450 && x.qty === 2)],
      ['Gornja ploča je 864 × 450 mm', p => p.some(x => x.name === 'Gornja ploča' && x.width === 864 && x.height === 450)],
      ['Kutije dve fioke imaju ukupno 4 bočne stranice', p => p.some(x => x.name === 'Stranica fioke - polje 1' && x.qty === 4)]
    ]);

    runFixture('Komoda — složena polja', {
      ...base, type: 'Komoda', width: 1200, height: 900, depth: 500, partitions: 1, drawers: 0,
      fieldConfigs: [
        { drawers: 2, frontMode: 'door_external', drawerZoneHeight: 420 },
        { shelves: 2, frontMode: 'open_only' }
      ]
    }, [
      ['Postoji jedna vertikalna pregrada', p => p.some(x => x.name === 'Vertikalna pregrada' && x.qty === 1)],
      ['Dva spoljna fronta fioka su zasebni delovi', p => p.filter(x => x.name.startsWith('Spoljni front fioke')).length === 2],
      ['Drugo polje sadrži dve police', p => p.some(x => x.name === 'Polica - polje 2' && x.qty === 2)]
    ]);

    runFixture('Garderober — osnovni', {
      ...base, type: 'Garderober', width: 1200, height: 2400, depth: 600, partitions: 1,
      doorType: 'Standardna',
      fieldConfigs: [{ frontMode: 'door_only' }, { shelves: 2, frontMode: 'open_only' }]
    }, [
      ['Sokla garderobera je 30 mm', p => p.some(x => x.name === 'Sokla garderobera' && x.height === 30)],
      ['Leđa koriste korisnu visinu 2370 mm', p => p.some(x => x.name === 'Leđa HDF' && x.height === 2370)],
      ['Standardna vrata koriste korisnu visinu 2370 mm', p => p.some(x => x.name === 'Vrata polja 1' && x.height === 2370)]
    ]);

    runFixture('Garderober — uvučena vrata i fioke', {
      ...base, type: 'Garderober', width: 600, height: 2400, depth: 600, partitions: 0,
      doorType: 'Uvučena',
      fieldConfigs: [{ drawers: 3, drawerZoneHeight: 650, frontMode: 'door_external', drawerFrontFit: 'inset' }]
    }, [
      ['Tri uvučena fronta fioka se generišu', p => p.filter(x => x.name.startsWith('Uvučeni front fioke')).reduce((n, x) => n + x.qty, 0) === 3],
      ['Visina fronta fioke je 212.7 mm', p => p.some(x => x.name === 'Uvučeni front fioke 1 - polje 1' && x.height === 212.7)],
      ['Visina vrata je 1660 mm', p => p.some(x => x.name === 'Vrata polja 1' && x.height === 1660)]
    ]);

    runFixture('Donja kuhinja — osnovna', {
      ...base, type: 'Donji kuhinjski', width: 1200, height: 900, depth: 600, partitions: 1,
      fieldConfigs: [{ frontMode: 'door_only' }, { shelves: 1, frontMode: 'open_only' }]
    }, [
      ['Visina korpusa je 763 mm', p => p.some(x => x.name === 'Bočna stranica' && x.width === 763)],
      ['Dva vezača su generisana', p => p.find(x => x.name === 'Vezač')?.qty === 2],
      ['Radna ploča je duboka 640 mm', p => p.some(x => x.name === 'Radna ploča 37 mm' && x.height === 640)]
    ]);

    runFixture('Donja kuhinja — kombinovane fioke', {
      ...base, type: 'Donji kuhinjski', width: 1200, height: 900, depth: 600, partitions: 1,
      fieldConfigs: [
        { drawers: 2, drawerZoneHeight: 500, frontMode: 'door_external' },
        { drawers: 1, drawerZoneHeight: 300, frontMode: 'drawers_open' }
      ]
    }, [
      ['Tri spoljna fronta fioka se generišu', p => p.filter(x => x.name.startsWith('Spoljni front fioke')).length === 3],
      ['Horizontalna pregrada pune dubine 600 mm', p => p.some(x => x.name === 'Horizontalna pregrada - polje 1' && x.width === 573 && x.height === 600)],
      ['Sa jednom pregradom se računaju 6 stopica', () => lowerKitchenFeetCount({ partitions: 1 }) === 6]
    ]);

    runFixture('Gornja kuhinja — osnovna', {
      ...base, type: 'Gornji kuhinjski', width: 800, height: 720, depth: 350, partitions: 0,
      fieldConfigs: [{ frontMode: 'door_only' }]
    }, [
      ['Gornja ploča je široka 764 mm', p => p.some(x => x.name === 'Gornja ploča' && x.width === 764)],
      ['Zidni veznik je širok 764 mm', p => p.some(x => x.name === 'Vešalica/zidni veznik' && x.width === 764)],
      ['Vrata su široka 761 mm', p => p.some(x => x.name === 'Vrata polja 1' && x.width === 761)]
    ]);

    runFixture('Gornja kuhinja — podizni front', {
      ...base, type: 'Gornji kuhinjski', width: 1200, height: 900, depth: 350, partitions: 1,
      fieldConfigs: [
        { frontMode: 'lift_up', liftQty: 2 },
        { shelves: 2, frontMode: 'open_only' }
      ]
    }, [
      ['Podizni front čuva količinu amortizera 2', p => p.some(x => x.name === 'Podizni front polja 1' && x.liftQty === 2)],
      ['Drugo polje sadrži dve police', p => p.some(x => x.name === 'Polica - polje 2' && x.qty === 2)],
      ['Vertikalna pregrada je 864 × 350 mm', p => p.some(x => x.name === 'Vertikalna pregrada' && x.width === 864 && x.height === 350)]
    ]);

    const technicalFixture = {
      ...base, type: 'Donji kuhinjski', name: 'Tehnički test', width: 1200, height: 900, depth: 600, partitions: 1,
      fieldConfigs: [{ shelves: 1, frontMode: 'door_only' }, { drawers: 2, drawerZoneHeight: 420, frontMode: 'door_external' }]
    };
    const technicalData = technicalDimensionData(technicalFixture);
    results.push({
      name: 'Tehničke kote — izvedene dimenzije',
      assertions: [
        { label: 'Raščlanjuje ukupne mere i konstrukciju donje kuhinje', passed: technicalData.overall.width === 1200 && technicalData.construction.carcassHeight === 763 && technicalData.construction.feetHeight === 100 && technicalData.construction.worktopThickness === 37 && technicalData.construction.worktopDepth === 640 && technicalData.construction.feetCount === 6 },
        { label: 'Uključuje širine/X položaje polja, kote polica i fioka i dimenzije frontova', passed: technicalData.fields.length === 2 && technicalData.fields[0].x === 18 && technicalData.fields[0].shelfPositions[0] === 418.5 && technicalData.fields[1].drawerZoneY === 380 && technicalDimensionRows(technicalFixture).some(row => row.name === 'Vrata polja 1' && row.dimensions.includes('mm')) },
        { label: 'Prikazuje debljinu radne ploče iz modela, ne debljinu korpusa', passed: technicalDimensionRows(technicalFixture).some(row => row.name === 'Radna ploča 37 mm' && row.thickness === 37) },
        { label: 'Dimenzioni raspored ne izmišlja koordinate montaže', passed: technicalDimensionScheduleHtml(technicalFixture).includes('Nema unetih koordinata montaže') }
      ]
    });
    const wardrobeTechnicalFixture = {
      ...base, type: 'Garderober', name: 'Garderober kote', width: 1200, height: 2400, depth: 600, partitions: 0,
      fieldConfigs: [{ shelves: 1, frontMode: 'door_only' }]
    };
    const wardrobeTechnicalData = technicalDimensionData(wardrobeTechnicalFixture);
    results.push({
      name: 'Tehničke kote — garderober sa soklom',
      assertions: [
        { label: 'Razdvaja visinu bočnih stranica, korisnu visinu i soklu', passed: wardrobeTechnicalData.construction.carcassHeight === 2400 && wardrobeTechnicalData.construction.usableHeight === 2370 && wardrobeTechnicalData.construction.plinthHeight === 30 },
        { label: 'Kota police prati korisnu visinu garderobera', passed: wardrobeTechnicalData.fields[0].shelfPositions[0] === 1185 && technicalDimensionRows(wardrobeTechnicalFixture).some(row => row.name === 'Bočna stranica' && row.dimensions === '2400 × 600 mm') }
      ]
    });
    const wardrobe3DModel = cabinet3DModelData(wardrobeTechnicalFixture);
    const wardrobe3DModelWithFronts = cabinet3DModelData(wardrobeTechnicalFixture, true);
    const kitchen3DModel = cabinet3DModelData(technicalFixture);
    const kitchen3DModelWithFronts = cabinet3DModelData(technicalFixture, true);
    results.push({
      name: '3D prikaz — model konstrukcije',
      assertions: [
        { label: 'Garderober zadržava bočne stranice visine 2400 mm i prednju soklu', passed: wardrobe3DModel.parts.some(part => part.name === 'Leva bočna stranica' && part.height === 2400) && wardrobe3DModel.parts.some(part => part.name === 'Prednja sokla garderobera' && part.y === 0 && part.height === 30) },
        { label: 'Frontovi se prikazuju samo kada su uključeni', passed: !wardrobe3DModel.parts.some(part => part.name === 'Vrata polja 1') && wardrobe3DModelWithFronts.parts.some(part => part.name === 'Vrata polja 1') },
        { label: 'Kuhinja koristi pregradu, postojeće police, završnu visinu i frontove', passed: kitchen3DModel.parts.some(part => part.name === 'Vertikalna pregrada 1') && kitchen3DModel.parts.filter(part => part.name.startsWith('Polica ')).length === 1 && kitchen3DModel.parts.some(part => part.name === 'Radna ploča' && part.height === 37 && part.y === 863) && kitchen3DModelWithFronts.parts.some(part => part.kind === 'front') }
      ]
    });

    db.hardware.push({
      id: 'mounting-hinge', category: 'hinge', manufacturer: 'Test', model: 'H-1', sku: 'H-1',
      name: 'Šarka za regresiju', cupDiameter: 35, cupDepth: 12, mountingHoleDiameter: 5, mountingHoleDepth: 11,
      mountingHoleSpacing: 32, mountingEdgeOffset: 4
    });
    const hardwareMetadata = hardwareFromData({
      category: 'hinge', name: 'Test', manufacturer: 'Test', model: 'H-2', sku: 'H-2',
      price: '1', unit: 'kom', cupDiameter: '35', cupDepth: '12',
      mountingHoleDiameter: '5', mountingHoleDepth: '11', mountingHoleSpacing: '32', mountingEdgeOffset: '4'
    }, { id: 'metadata-test' });
    const legacyHardwareMetadata = hardwareFromData({
      category: 'hinge', name: 'Stari artikal', manufacturer: 'Test', model: 'H-0', sku: 'H-0', price: '1', unit: 'kom'
    }, { id: 'legacy-hardware' });
    const newHardwareForm = hardwareForm();
    const oldHardwareForm = hardwareForm({ id: 'legacy-hardware', category: 'hinge' });
    results.push({
      name: 'Okov — opciona geometrija montaže',
      assertions: [
        { label: 'Čuva unete prečnike, dubine, razmake i odstojanje od ivice', passed: hardwareMetadata.mountingHoleDiameter === 5 && hardwareMetadata.mountingHoleDepth === 11 && hardwareMetadata.mountingHoleSpacing === 32 && hardwareMetadata.mountingEdgeOffset === 4 },
        { label: 'Stari artikli bez metapodataka ostaju validni i bez izmišljenih mera', passed: legacyHardwareMetadata.mountingHoleDiameter === null && legacyHardwareMetadata.mountingHoleDepth === null && legacyHardwareMetadata.mountingHoleSpacing === null && legacyHardwareMetadata.mountingEdgeOffset === null },
        { label: 'Novi i stari artikli bez podataka ne dobijaju prečnike ili dubine kao podrazumevane vrednosti', passed: newHardwareForm.includes('name="cupDiameter" type="number" min="0" step="any" value=""') && newHardwareForm.includes('name="cupDepth" type="number" min="0" step="any" value=""') && newHardwareForm.includes('name="mountingHoleDiameter" type="number" min="0" step="any" value=""') && oldHardwareForm.includes('name="cupDiameter" type="number" min="0" step="any" value=""') && oldHardwareForm.includes('name="cupDepth" type="number" min="0" step="any" value=""') }
      ]
    });
    const linkedPoint = { hardwareId: 'mounting-hinge', holeType: 'mounting', diameter: null, depth: null };
    const linkedDimensions = technicalPointResolvedDimensions(linkedPoint);
    const linkedPointMarkup = technicalMountingPointsMarkup([{ ...linkedPoint, view: 'front', x: 32, y: 80 }]);
    const technicalPointElement = {
      ...technicalFixture,
      mountingPoints: [{ ...linkedPoint, component: 'Šarka', view: 'front', x: 32, y: 80 }]
    };
    results.push({
      name: 'Koordinate montaže — prikaz i povezivanje sa okovom',
      assertions: [
        { label: 'Preuzima prečnik i dubinu iz izabranog artikla', passed: linkedDimensions.diameter === 5 && linkedDimensions.depth === 11 },
        { label: 'Zadržava izabrani artikal pri ponovnom otvaranju editora', passed: linkedPointMarkup.includes('value="mounting-hinge" selected') },
        { label: 'Prikazuje tačku, pogled i koordinatu u dimenzionom rasporedu', passed: technicalDimensionScheduleHtml(technicalPointElement).includes('D1') && technicalDimensionScheduleHtml(technicalPointElement).includes('Prednji') && technicalDimensionScheduleHtml(technicalPointElement).includes('32') },
        { label: 'Tehnički list za štampu koristi kotirani prikaz i dimenzioni raspored', passed: printableElementGroup(technicalPointElement, 0).includes('Tehnički prikaz') && printableElementGroup(technicalPointElement, 0).includes('Koordinate rupa i montaže') }
      ]
    });

    const backupFixture = {
      projects: [{ id: 'archived', name: 'Arhiva', archived: true }],
      elements: [{ id: 'element-with-hole', mountingPoints: [{ view: 'front', x: 32, y: 80, diameter: 5, depth: 11 }] }],
      materials: [{ id: 'decor', name: 'Dekor', hasTexture: true, textureDataUrl: 'data:image/png;base64,AA==' }],
      hardware: [{ id: 'hinge', mountingHoleDiameter: 5, mountingHoleDepth: 11 }]
    };
    const versionedBackup = normalizeBackupPayload({
      format: BACKUP_FORMAT,
      formatVersion: BACKUP_FORMAT_VERSION,
      appVersion: '1.10.2.23',
      data: backupFixture,
      uxPrefs: { canvasZoom: 1.2 }
    });
    results.push({
      name: 'Backup — verzionisani format',
      assertions: [
        { label: 'Čuva projekte, teksture, tačke montaže, metapodatke okova i podešavanja', passed: versionedBackup.data.projects[0].archived && versionedBackup.data.materials[0].textureDataUrl === backupFixture.materials[0].textureDataUrl && versionedBackup.data.elements[0].mountingPoints[0].x === 32 && versionedBackup.data.hardware[0].mountingHoleDiameter === 5 && versionedBackup.data.hardware[0].mountingHoleDepth === 11 && versionedBackup.uxPrefs.canvasZoom === 1.2 }
      ]
    });

    const legacyBackup = normalizeBackupPayload({ projects: [], elements: [], materials: [] });
    results.push({
      name: 'Backup — legacy format',
      assertions: [{ label: 'Prihvata legacy podatke i dodaje praznu listu okova', passed: Array.isArray(legacyBackup.data.hardware) }]
    });

    let rejectsUnknownVersion = false;
    try {
      normalizeBackupPayload({ format: BACKUP_FORMAT, formatVersion: 999, data: backupFixture });
    } catch {
      rejectsUnknownVersion = true;
    }
    results.push({
      name: 'Backup — nepoznata verzija',
      assertions: [{ label: 'Odbacuje nepodržan format bez izmene podataka', passed: rejectsUnknownVersion }]
    });

    let rejectsMissingTexture = false;
    try {
      normalizeBackupPayload({
        format: BACKUP_FORMAT,
        formatVersion: BACKUP_FORMAT_VERSION,
        data: { projects: [], elements: [], materials: [{ id: 'missing', hasTexture: true }], hardware: [] }
      });
    } catch {
      rejectsMissingTexture = true;
    }
    results.push({
      name: 'Backup — nedostajuća tekstura',
      assertions: [{ label: 'Odbacuje backup koji bi izgubio označenu teksturu', passed: rejectsMissingTexture }]
    });

    const migratedLegacyData = migrateDatabaseData({
      projects: [{ id: 'legacy-project', name: 'Legacy projekat' }],
      elements: [],
      materials: [],
      customField: 'sačuvano'
    });
    results.push({
      name: 'Migracija — unversionisana baza',
      assertions: [
        { label: 'Dodaje verziju šeme i listu okova bez gubitka podataka', passed: migratedLegacyData.schemaVersion === CURRENT_DATA_SCHEMA_VERSION && Array.isArray(migratedLegacyData.hardware) && migratedLegacyData.customField === 'sačuvano' }
      ]
    });

    let rejectsFutureSchema = false;
    try {
      migrateDatabaseData({
        schemaVersion: CURRENT_DATA_SCHEMA_VERSION + 1,
        projects: [], elements: [], materials: [], hardware: []
      });
    } catch {
      rejectsFutureSchema = true;
    }
    results.push({
      name: 'Migracija — novija šema',
      assertions: [{ label: 'Odbija noviju šemu umesto da je prepiše starijim podacima', passed: rejectsFutureSchema }]
    });

    const quoteTestDb = db;
    const quoteTestProjectId = projectId;
    db = {
      projects: [{ id: 'quote-project', name: 'Ponuda test', quote: { customerName: 'Kupac', markupPercent: 20, vatPercent: 20 } }],
      elements: [],
      materials: [
        { id: 'quote-corpus', name: 'Korpus', thickness: 18, price: 10, priceSet: true },
        { id: 'quote-front', name: 'Front', thickness: 18, price: 20, priceSet: true },
        { id: 'quote-back', name: 'Leđa', thickness: 3, price: 5, priceSet: true }
      ],
      hardware: [{ id: 'quote-rod', name: 'Šipka', sku: 'SIP-1', unit: 'mm', price: 0.02, priceSet: true, endClearance: 10 }]
    };
    const quoteWardrobe = {
      id: 'quote-wardrobe', projectId: 'quote-project', type: 'Garderober', name: 'Test garderober',
      width: 600, height: 1200, depth: 500, partitions: 0, shelves: 0, doors: 0, drawers: 0,
      corpusMaterialId: 'quote-corpus', frontMaterialId: 'quote-front', backMaterialId: 'quote-back',
      fieldConfigs: [{ shelves: 0, rod: true, rodHardwareId: 'quote-rod', frontMode: 'open_only' }]
    };
    db.elements.push(quoteWardrobe);
    db.projects[0].cuttingSettings = {
      trimByMaterial: { 'quote-corpus': 10, 'quote-back': 10 }
    };
    const quoteBoardModel = quoteBuildModel(db.projects[0]);
    const quoteWholeBoardCost = quoteBoardModel.materialWaste.reduce((sum, item) =>
      sum + quoteMoney(item.purchasedArea * item.unitPrice), 0);
    const quoteWasteAmountsValid = quoteBoardModel.materialWaste.every(item =>
      item.complete && item.wasteAmount === quoteMoney(item.wasteArea * item.unitPrice));
    const quoteCostingHtml = quoteCostingMarkup(quoteBoardModel);
    const incompleteCuttingProject = {
      ...db.projects[0],
      cuttingSettings: {
        ...db.projects[0].cuttingSettings,
        trimByMaterial: { ...db.projects[0].cuttingSettings.trimByMaterial, 'quote-corpus': 610 }
      }
    };
    const incompleteCuttingQuote = quoteBuildModel(incompleteCuttingProject);
    const quoteWardrobeCosts = quoteElementCosts(quoteWardrobe);
    const pricedRod = quoteWardrobeCosts.hardware.find(item => item.id === 'quote-rod');
    const quotePricedSupportCosts = quoteElementCosts(quoteWardrobe, { rodSupportPrice: 0.5 });
    const quoteLowerKitchenFeet = quoteHardwareLinesForElement({
      type: 'Donji kuhinjski', width: 600, height: 900, depth: 600, partitions: 0,
      shelves: 0, fieldConfigs: [{ shelves: 0, rod: false, drawers: 0, frontMode: 'open_only' }]
    }, { lowerKitchenFootPrice: 1.25 });
    const quoteSupport = quotePricedSupportCosts.hardware.find(item => item.name === 'Nosač šipke');
    const quoteFeet = quoteLowerKitchenFeet.find(item => item.name === 'Podesiva stopica');
    const quoteMaterialForm = materialForm({ name: 'Bez cene', price: 0 });
    const quoteHardwareForm = hardwareForm({ name: 'Bez cene', price: 0 });
    const quoteEmptyMaterial = materialFromForm({ name: 'Bez cene', price: '' }, { id: 'quote-empty' });
    const quoteEmptyHardware = hardwareFromData({ name: 'Bez cene', price: '' }, { id: 'quote-empty-hardware' });
    const quoteLaborSale = quoteSalePrices([
      { element: { name: 'Element A' }, materialTotal: 100, hardwareTotal: 50, missing: [] }
    ], { includeLabor: true, hours: 2, hourlyRate: 25, markupPercent: 20, vatPercent: 20 });
    const quoteNoLaborSale = quoteSalePrices([
      { element: { name: 'Element A' }, materialTotal: 100, hardwareTotal: 50, missing: [] }
    ], { includeLabor: false, markupPercent: 20, vatPercent: 20 });
    const quoteIncompleteSale = quoteSalePrices([
      { element: { name: 'Element A' }, materialTotal: 100, hardwareTotal: 0, missing: ['Okov bez cene'] }
    ], { includeLabor: false, markupPercent: 20, vatPercent: 20 });
    const quoteInvalidVatSale = quoteSalePrices([
      { element: { name: 'Element A' }, materialTotal: 100, hardwareTotal: 0, missing: [] }
    ], { includeLabor: false, markupPercent: 20, vatPercent: 120 });
    const quoteBackup = normalizeBackupPayload({
      projects: [{ id: 'quote-project', name: 'Ponuda test', quote: { customerName: 'Kupac', markupPercent: 15 } }],
      elements: [], materials: [], hardware: []
    });
    results.push({
      name: 'Troškovnik i ponuda',
      assertions: [
        { label: 'Otpad i obrezivanje su prikazani po materijalu u troškovniku', passed: quoteBoardModel.materialWaste.length === 2 && quoteBoardModel.materialWaste.some(item => item.trimMm === 10 && item.trimArea > 0) && quoteCostingHtml.includes('Otpad krojenja po materijalu') },
        { label: 'Cena materijala obuhvata cele kupljene ploče, uključujući otpad', passed: quoteWasteAmountsValid && quoteBoardModel.materialTotal === quoteWholeBoardCost },
        { label: 'Nepotpun raspored blokira konačnu ponudu', passed: !incompleteCuttingQuote.sale.ready && incompleteCuttingQuote.sale.missing.some(item => item.includes('Krojni plan') && item.includes('nije potpun')) },
        { label: 'Površina krojnog dela uzima u obzir širinu, visinu i količinu', passed: quotePartArea({ width: 500, height: 400, qty: 3 }) === 0.6 },
        { label: 'Cena okova po milimetru koristi količinu i cenu iz biblioteke', passed: pricedRod?.qty === 554 && pricedRod.amount === 11.08 },
        { label: 'Nepoznati nosači i cene se označavaju, a ne tretiraju kao nulti trošak', passed: quoteWardrobeCosts.missing.some(item => item.includes('Nosač šipke')) && quoteWardrobeCosts.materialTotal > 0 },
        { label: 'Mogu ručno da se unesu cene nosača šipke i stopica po komadu', passed: quoteSupport?.known && quoteSupport.amount === 1 && quoteFeet?.qty === 4 && quoteFeet.price === 1.25 },
        { label: 'Materijali i okovi bez cene ostaju prazni u editoru cena', passed: quoteMaterialForm.includes('name="price" type="number" min="0" step="any" value=""') && quoteHardwareForm.includes('name="price" type="number" min="0" step="any" value=""') && !quoteMaterialForm.includes('name="price" type="number" value="0" required') },
        { label: 'Prazna cena se pamti kao nepoznata, a ne kao besplatna', passed: quoteEmptyMaterial.priceSet === false && quoteEmptyHardware.priceSet === false },
        { label: 'Računa rad, uvećanje troška i PDV bez podrazumevanih tarifa', passed: quoteLaborSale.ready && quoteLaborSale.net === 240 && quoteLaborSale.vat === 48 && quoteLaborSale.total === 288 },
        { label: 'Omogućava izostavljanje rada iz obračuna', passed: quoteNoLaborSale.ready && quoteNoLaborSale.lines.length === 1 && quoteNoLaborSale.total === 216 },
        { label: 'Ne dozvoljava konačnu ponudu dok postoje nepoznati troškovi', passed: !quoteIncompleteSale.ready && quoteIncompleteSale.missing.includes('Okov bez cene') },
        { label: 'Odbija neispravnu PDV stopu veću od 100%', passed: !quoteInvalidVatSale.ready && quoteInvalidVatSale.missing.some(item => item.includes('PDV stopa mora biti između')) },
        { label: 'Podešavanja ponude se zadržavaju u backup-u projekta', passed: quoteBackup.data.projects[0].quote.customerName === 'Kupac' && quoteBackup.data.projects[0].quote.markupPercent === 15 }
      ]
    });
    db = quoteTestDb;
    projectId = quoteTestProjectId;

    projectId = `editor-regression-${Date.now()}`;
    editorTestDraftKey = `fbp-element-editor-draft-v1:${encodeURIComponent(projectId)}:new`;
    addElementButton.disabled = false;
    addElementButton.click();
    const editorForm = document.getElementById('form');
    const editorDialog = document.getElementById('dialog');
    const editorChecks = [];
    editorChecks.push({
      label: 'Otvara se prošireni editor sa pregledom uživo',
      passed: editorDialog.open && editorDialog.classList.contains('element-editor-open') && !document.getElementById('elementEditorSummary').hidden
    });
    const mountingSection = editorForm.querySelector('[data-section="mounting"]');
    editorChecks.push({
      label: 'Editor ima sekciju za koordinate i dodavanje montažnih tačaka',
      passed: !!mountingSection && mountingSection.querySelector('[name="mountingPointCount"]')?.value === '0' &&
        mountingSection.textContent.includes('gornjeg levog ugla') && !!mountingSection.querySelector('[data-technical-point-add]')
    });
    mountingSection.open = true;
    mountingSection.querySelector('[data-technical-point-add]').click();
    const pointControl = key => editorForm.elements.namedItem(`mountingPoint_0_${key}`);
    pointControl('hardwareId').value = 'mounting-hinge';
    pointControl('hardwareId').dispatchEvent(new Event('change', { bubbles: true }));
    pointControl('component').value = 'Šarka vrata';
    pointControl('view').value = 'front';
    pointControl('x').value = '32';
    pointControl('y').value = '80';
    pointControl('x').dispatchEvent(new Event('input', { bubbles: true }));
    pointControl('y').dispatchEvent(new Event('input', { bubbles: true }));
    const savedMountingPoint = normalized(Object.fromEntries(new FormData(editorForm))).mountingPoints[0];
    const savedPointDimensions = technicalPointResolvedDimensions(savedMountingPoint);
    editorChecks.push({
      label: 'Editor čuva X/Y, pogled i podatke rupe iz izabranog okova',
      passed: savedMountingPoint.hardwareId === 'mounting-hinge' && savedMountingPoint.view === 'front' &&
        savedMountingPoint.x === 32 && savedMountingPoint.y === 80 && savedMountingPoint.diameter === null &&
        savedPointDimensions.diameter === 5 && savedPointDimensions.depth === 11 &&
        pointControl('diameter').placeholder.includes('iz biblioteke')
    });
    pointControl('x').value = '1300';
    pointControl('x').dispatchEvent(new Event('input', { bubbles: true }));
    editorForm.requestSubmit();
    editorChecks.push({
      label: 'Odbija koordinatu van granica izabranog pogleda',
      passed: Array.from(document.getElementById('elementEditorErrors').querySelectorAll('button'))
        .some(button => button.textContent.includes('X koordinata mora biti unutar'))
    });
    pointControl('x').value = '32';
    pointControl('x').dispatchEvent(new Event('input', { bubbles: true }));
    const wardrobeFronts = editorForm.querySelector('[data-section="fronts"]');
    const wardrobeDoorType = editorForm.elements.namedItem('doorType');
    editorChecks.push({
      label: 'Garderober prikazuje kontrolu konstrukcije vrata',
      passed: !wardrobeFronts.hidden && wardrobeDoorType.value === 'Standardna' &&
        editorForm.querySelector('[data-editor-field="doorType"] label').textContent === 'Konstrukcija vrata'
    });
    const shelves = editorForm.elements.namedItem('field_0_shelves');
    const rod = editorForm.elements.namedItem('field_0_rod');
    const rodHeight = editorForm.elements.namedItem('field_0_rodHeight');
    const frontMode = editorForm.elements.namedItem('field_0_frontMode');
    shelves.value = '3';
    rodHeight.value = '1550';
    frontMode.value = 'open_only';
    renderFieldConfigurator({
      type: 'Garderober', width: 1200, height: 2400, depth: 600, partitions: 0,
      shelves: 5, fieldWidthMode: 'equal', corpusMaterialId: 'corpus', fieldConfigs: []
    });
    editorChecks.push({
      label: 'Ponovno iscrtavanje polja čuva unete police i skrivenu visinu šipke',
      passed: editorForm.elements.namedItem('field_0_shelves').value === '3' && editorForm.elements.namedItem('field_0_rodHeight').value === '1550' && editorForm.elements.namedItem('field_0_rodHeight').parentElement.hidden
    });
    editorChecks.push({
      label: 'Skrivena kompatibilna polja ostaju uključena u podatke forme',
      passed: editorForm.elements.namedItem('doors').value === '2' && new FormData(editorForm).has('doors')
    });
    const wardrobeFrontMode = editorForm.elements.namedItem('field_0_frontMode');
    wardrobeFrontMode.value = 'door_only';
    wardrobeFrontMode.dispatchEvent(new Event('input', { bubbles: true }));
    wardrobeFrontMode.dispatchEvent(new Event('change', { bubbles: true }));
    const standardDoor = partsFor(normalized(Object.fromEntries(new FormData(editorForm))))
      .find(part => part.name === 'Vrata polja 1');
    wardrobeDoorType.value = 'Uvučena';
    wardrobeDoorType.dispatchEvent(new Event('input', { bubbles: true }));
    wardrobeDoorType.dispatchEvent(new Event('change', { bubbles: true }));
    const insetDoor = partsFor(normalized(Object.fromEntries(new FormData(editorForm))))
      .find(part => part.name === 'Vrata polja 1');
    editorChecks.push({
      label: 'Izbor uvučenih vrata osvežava zazore i obračun fronta',
      passed: !!standardDoor && !!insetDoor && standardDoor.width > insetDoor.width &&
        standardDoor.height > insetDoor.height && !!editorForm.querySelector('#fieldConfigContainer .front-gap-note')
    });
    const activeRod = editorForm.elements.namedItem('field_0_rod');
    activeRod.value = '1';
    activeRod.dispatchEvent(new Event('change', { bubbles: true }));
    const activeRodHeight = editorForm.elements.namedItem('field_0_rodHeight');
    activeRodHeight.value = '1550';
    activeRodHeight.dispatchEvent(new Event('input', { bubbles: true }));
    const elementType = editorForm.elements.namedItem('type');
    elementType.value = 'Komoda';
    elementType.dispatchEvent(new Event('input', { bubbles: true }));
    elementType.dispatchEvent(new Event('change', { bubbles: true }));
    const komodaRod = editorForm.elements.namedItem('field_0_rod');
    const komodaRodHeight = editorForm.elements.namedItem('field_0_rodHeight');
    const komodaConfig = editorForm.querySelector('#fieldConfigContainer');
    editorChecks.push({
      label: 'Konstrukcija vrata se skriva za komodu, ali ostaje u podacima',
      passed: wardrobeFronts.hidden && new FormData(editorForm).has('doorType') &&
        new FormData(editorForm).get('doorType') === 'Uvučena'
    });
    editorChecks.push({
      label: 'Komoda ima nazive sekcija i podešavanja prilagođene svom tipu',
      passed: editorForm.querySelector('[data-section="dimensions"] > summary').textContent === 'Dimenzije komode' &&
        editorForm.querySelector('[data-section="layout"] > summary').textContent === 'Raspored fioka i polica' &&
        komodaConfig.querySelector('.field-config h3').textContent === 'Podešavanje polja komode'
    });
    const komodaDraft = normalized(Object.fromEntries(new FormData(editorForm)));
    editorChecks.push({
      label: 'Skrivene postavke šipke ostaju sačuvane u modelu komode',
      passed: komodaRod.parentElement.hidden && komodaRodHeight.parentElement.hidden &&
        new FormData(editorForm).has('field_0_rodHeight') &&
        komodaDraft.fieldConfigs[0].rod && komodaDraft.fieldConfigs[0].rodHeight === 1550
    });
    const liftOption = editorForm.querySelector('[name="field_0_frontMode"] option[value="lift_up"]');
    editorChecks.push({
      label: 'Podizni front nije dostupan za komodu',
      passed: !!liftOption && liftOption.disabled
    });
    const setEditorControl = (name, value) => {
      const control = editorForm.elements.namedItem(name);
      control.value = value;
      control.dispatchEvent(new Event('input', { bubbles: true }));
      control.dispatchEvent(new Event('change', { bubbles: true }));
      return control;
    };
    setEditorControl('field_0_drawers', '2');
    setEditorControl('field_0_frontMode', 'door_only');
    const komodaParts = partsFor(normalized(Object.fromEntries(new FormData(editorForm))));
    editorChecks.push({
      label: 'Broj fioka iz podešavanja polja komode stiže do krojne liste',
      passed: komodaParts.some(part => part.name === 'Stranica fioke - polje 1' && part.qty === 4)
    });
    setEditorControl('field_0_frontMode', 'door_external');
    editorChecks.push({
      label: 'Podešavanja klizača i položaja fronta prikazuju se za spoljne fioke',
      passed: !editorForm.querySelector('#fieldConfigContainer .slider-box').hidden &&
        !editorForm.querySelector('#fieldConfigContainer .inset-drawer-box:not(.texture-continuity-box)').hidden
    });
    setEditorControl('field_0_drawers', '0');
    setEditorControl('field_0_frontMode', 'door_top_door_bottom');
    editorChecks.push({
      label: 'Podešavanje horizontalne pregrade dostupno je za vrata gore i dole bez fioka',
      passed: !editorForm.querySelector('#fieldConfigContainer .horizontal-divider-box').hidden
    });
    setEditorControl('doorType', 'Standardna');
    setEditorControl('type', 'Donji kuhinjski');
    setEditorControl('height', '900');
    setEditorControl('depth', '600');
    setEditorControl('partitions', '1');
    const lowerKitchenNote = editorForm.querySelector('[data-editor-field="lowerKitchenDimensionsText"]');
    const lowerKitchenDraft = normalized(Object.fromEntries(new FormData(editorForm)));
    const lowerKitchenParts = partsFor(lowerKitchenDraft);
    editorChecks.push({
      label: 'Donji element objašnjava završnu visinu, radnu ploču i stopice',
      passed: editorForm.elements.height.min === '337' &&
        editorForm.querySelector('[data-editor-field="height"] label').textContent === 'Ukupna visina sa stopicama i pločom (mm)' &&
        lowerKitchenNote.textContent.includes('763 mm korpus') &&
        lowerKitchenNote.textContent.includes('640 mm') &&
        lowerKitchenNote.textContent.includes('6 kom') &&
        editorForm.querySelector('#fieldConfigContainer .kitchen-height-note').textContent.includes('900 mm')
    });
    editorChecks.push({
      label: 'Krojna lista iz donjeg kuhinjskog editora čuva postojeće mere',
      passed: lowerKitchenParts.some(part => part.name === 'Bočna stranica' && part.width === 763) &&
        lowerKitchenParts.some(part => part.name === 'Radna ploča 37 mm' && part.height === 640) &&
        lowerKitchenFeetCount(lowerKitchenDraft) === 6
    });
    setEditorControl('height', '336');
    editorForm.requestSubmit();
    const lowerHeightError = Array.from(document.getElementById('elementEditorErrors').querySelectorAll('button'))
      .find(button => button.textContent.includes('najmanje 337 mm'));
    editorChecks.push({
      label: 'Donji element odbija završnu visinu manju od minimalne konstrukcije',
      passed: !!lowerHeightError
    });
    setEditorControl('height', '900');
    editorChecks.push({
      label: 'Donji kuhinjski tok ne prikazuje postavke garderobera',
      passed: editorForm.querySelector('[data-section="fronts"]').hidden &&
        !editorForm.querySelector('[name="field_0_rod"]') &&
        editorForm.querySelector('[name="field_0_frontMode"] option[value="lift_up"]').disabled
    });
    const widthMode = editorForm.elements.namedItem('fieldWidthMode');
    widthMode.value = 'manual';
    widthMode.dispatchEvent(new Event('input', { bubbles: true }));
    widthMode.dispatchEvent(new Event('change', { bubbles: true }));
    editorForm.elements.namedItem('field_0_width').value = '1000';
    editorForm.elements.namedItem('field_0_width').dispatchEvent(new Event('input', { bubbles: true }));
    widthMode.value = 'equal';
    widthMode.dispatchEvent(new Event('input', { bubbles: true }));
    widthMode.dispatchEvent(new Event('change', { bubbles: true }));
    widthMode.value = 'manual';
    widthMode.dispatchEvent(new Event('input', { bubbles: true }));
    widthMode.dispatchEvent(new Event('change', { bubbles: true }));
    editorChecks.push({
      label: 'Ručne širine opstaju pri prelasku na jednake širine i nazad',
      passed: editorForm.elements.namedItem('field_0_width').value === '1000.0'
    });
    editorForm.elements.namedItem('field_0_width').value = '500';
    editorForm.requestSubmit();
    const editorErrors = document.getElementById('elementEditorErrors');
    const widthError = Array.from(editorErrors.querySelectorAll('button')).find(button => button.textContent.startsWith('Zbir širina polja'));
    if (widthError) widthError.click();
    editorChecks.push({
      label: 'Neispravne ručne širine prijavljuju grešku i vode do odgovarajućeg polja',
      passed: !editorErrors.hidden && !!widthError && document.activeElement.name === 'field_0_width'
    });
    setEditorControl('fieldWidthMode', 'equal');
    setEditorControl('type', 'Gornji kuhinjski');
    setEditorControl('width', '800');
    setEditorControl('height', '720');
    setEditorControl('depth', '350');
    setEditorControl('partitions', '0');
    const upperKitchenNote = editorForm.querySelector('[data-editor-field="upperKitchenDimensionsText"]');
    editorChecks.push({
      label: 'Gornji element objašnjava spoljne mere i zidni veznik',
      passed: !editorForm.querySelector('[data-editor-field="upperKitchenDimensions"]').hidden &&
        editorForm.querySelector('[data-editor-field="lowerKitchenDimensions"]').hidden &&
        upperKitchenNote.textContent.includes('800 × 720 × 350 mm') &&
        upperKitchenNote.textContent.includes('800 - 2 × 18 mm stranice = 764 × 100 mm') &&
        upperKitchenNote.textContent.includes('nema radnu ploču ni stopice')
    });
    setEditorControl('field_0_frontMode', 'lift_up');
    setEditorControl('field_0_liftQty', '2');
    const upperKitchenDraft = normalized(Object.fromEntries(new FormData(editorForm)));
    const upperKitchenParts = partsFor(upperKitchenDraft);
    editorChecks.push({
      label: 'Podizni front gornjeg elementa čuva amortizere i zidni veznik u krojnoj listi',
      passed: !editorForm.querySelector('.lift-door-box').hidden &&
        upperKitchenParts.some(part => part.name === 'Podizni front polja 1' && part.opening === 'nagore' && part.liftQty === 2) &&
        upperKitchenParts.some(part => part.name === 'Vešalica/zidni veznik' && part.width === 764 && part.height === 100)
    });
    const draftName = editorForm.elements.namedItem('name');
    draftName.value = 'Sačuvani nacrt';
    draftName.dispatchEvent(new Event('input', { bubbles: true }));
    editorDialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    const savedDraft = JSON.parse(localStorage.getItem(editorTestDraftKey));
    editorDialog.close();
    await new Promise(resolve => setTimeout(resolve, 50));
    const originalConfirm = window.confirm;
    let restoredDraftName = '';
    try {
      window.confirm = () => true;
      addElementButton.click();
      restoredDraftName = editorForm.elements.namedItem('name').value;
    } finally {
      window.confirm = originalConfirm;
    }
    document.getElementById('cancel').click();
    await new Promise(resolve => setTimeout(resolve, 50));
    editorChecks.push({
      label: 'Nacrt se automatski čuva, vraća pri ponovnom otvaranju i briše pri odustajanju',
      passed: savedDraft.values.name === 'Sačuvani nacrt' && restoredDraftName === 'Sačuvani nacrt' && localStorage.getItem(editorTestDraftKey) === null
    });
    results.push({ name: 'Editor elemenata', assertions: editorChecks });
    runCuttingOptimizationFixtures();
    await runCloudUiFixtures();
  } catch (error) {
    results.push({ name: 'Pokretanje fixture-a', assertions: [{ label: error.message, passed: false }] });
  } finally {
    const editorDialog = document.getElementById('dialog');
    if (editorDialog.open) editorDialog.close();
    if (editorTestDraftKey) localStorage.removeItem(editorTestDraftKey);
    try {
      await deleteIsolatedBackupDatabase();
    } catch (error) {
      results.push({ name: 'IndexedDB test cleanup', assertions: [{ label: error.message, passed: false }] });
    }
    db = originalDb;
    projectId = originalProjectId;
    render();
    addElementButton.disabled = originalAddElementDisabled;
  }

  const assertions = results.flatMap(result => result.assertions.map(assertion => ({
    fixture: result.name,
    ...assertion
  })));
  const passed = assertions.filter(assertion => assertion.passed).length;
  const report = document.createElement('section');
  report.id = 'regressionTestResults';
  report.setAttribute('aria-live', 'polite');
  report.style.cssText = 'position:fixed;z-index:10000;inset:12px 12px auto auto;max-width:min(620px,90vw);max-height:80vh;overflow:auto;padding:16px;background:#fff;border:2px solid #245b83;box-shadow:0 8px 30px #17203355;font:14px/1.45 Segoe UI,sans-serif;color:#172033';
  const heading = document.createElement('strong');
  heading.textContent = `Regresioni testovi: ${passed}/${assertions.length} prošlo`;
  report.appendChild(heading);
  const list = document.createElement('ul');
  assertions.forEach(assertion => {
    const item = document.createElement('li');
    item.textContent = `${assertion.passed ? 'PROŠAO' : 'NEUSPEO'} — ${assertion.fixture}: ${assertion.label}`;
    item.style.color = assertion.passed ? '#267a3f' : '#b42318';
    list.appendChild(item);
  });
  report.appendChild(list);
  document.body.appendChild(report);
  window.furnitureBomRegressionResults = { passed, total: assertions.length, assertions };
})();
