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

  function runDiningTableGeometryFixtures() {
    const fixed = diningTableTopPlan(1200, 800, 0, 'band', 0);
    const extendable = diningTableTopPlan(1200, 800, 400, 'wood', 20);
    const storage = {
      insertLength: 400, insertDepth: 800, insertThickness: 18,
      spaceLength: 900, spaceDepth: 500, spaceHeight: 100,
      clearanceLength: 10, clearanceDepth: 10, clearanceHeight: 10,
      supportHeight: 18, railWidth: 80, railBearing: 10
    };
    const rotated = diningTableStorageFit(storage);
    let rejectsInvalid = false;
    try { diningTableTopPlan(1200, 800, 40, 'wood', 20); } catch (error) {
      rejectsInvalid = error instanceof RangeError;
    }
    results.push({ name: 'Trpezarijski sto — geometrija', assertions: [
      { label: 'Fiksna ploča sa kant trakom ostaje puna i nema drvene letvice',
        passed: fixed.length === 1 && fixed[0].coreLength === 1200 && fixed[0].coreDepth === 800 && fixed[0].strips.length === 0 },
      { label: 'Razvlačiva ploča i umetak imaju jezgro i čeono spojene letvice na sve četiri ivice',
        passed: extendable.length === 3 && extendable[0].coreLength === 560 &&
          extendable[0].coreDepth === 760 && extendable[0].strips[0].length === 800 &&
          extendable[0].strips[1].length === 560 && extendable[2].coreLength === 360 &&
          extendable[2].strips[0].length === 800 && extendable[2].strips[1].length === 360 &&
          extendable.every(section => section.strips.every(strip => strip.qty === 2)) },
      { label: 'Letvice koje ne ostavljaju jezgro nisu dozvoljene', passed: rejectsInvalid },
      { label: 'Umetak može stati rotiran, ali mora ležati na oba nosača',
        passed: rotated.fits && rotated.orientations.length === 1 && rotated.orientations[0].rotated &&
          !diningTableStorageFit({ ...storage, railWidth: 20 }).fits },
      { label: 'Nedovoljna visina i nepoklapanje sa površinama nosača blokiraju odlaganje',
        passed: !diningTableStorageFit({ ...storage, spaceHeight: 40 }).fits &&
          !diningTableStorageFit({ ...storage, railWidth: 50 }).fits }
    ] });
  }

  function runBedGeometryFixtures() {
    const dimensions = { mode: 'mattress', width: 1600, length: 2000, thickness: 18,
      sideGap: 5, endGap: 10, headboardThickness: 18 };
    const measured = bedDimensions(dimensions);
    const reversed = bedDimensions({ ...dimensions, mode: 'frame',
      width: measured.frameWidth, length: measured.frameLength });
    const input = {
      width: measured.frameWidth, length: measured.frameLength, height: 500, thickness: 18,
      join: 'sides', supportHeight: 0, footOpeningHeight: 180,
      headboardHeight: 900, headboardThickness: 18, baseType: 'slats',
      baseInset: 50, baseThickness: 18, railWidth: 40, beamHeight: 150,
      slatEndGap: 20, slatWidth: 80, slatCount: 20
    };
    const sides = bedFramePlan(input);
    const ends = bedFramePlan({ ...input, join: 'ends', baseType: 'panels', panelCount: 2 });
    const slats = sides.parts.filter(part => part.role === 'base');
    const panel = (model, name) => model.parts.find(part => part.name === name);
    const rejects = callback => {
      try { callback(); return false; }
      catch (error) { if (!(error instanceof RangeError)) throw error; return true; }
    };
    const drawer = { direction: 'foot', travel: 500, parts: [
      { x: 100, y: 0, z: 300, width: 400, height: 120, depth: 500 },
      { x: 80, y: 0, z: 800, width: 440, height: 140, depth: 18 }
    ] };
    const collision = { name: 'Nogica', x: 200, y: 0, z: 1100, width: 50, height: 100, depth: 50 };
    const clear = { ...collision, x: 600 };
    const footDrawer = { direction: 'foot', fit: 'overlay', guide: 'slides', offset: 100,
      width: 400, length: 800, y: 0, height: 140, frontWidth: 480, frontHeight: 180,
      frontBottom: 0, clearance: 12, travel: 800 };
    const construction = { ...input, frameFeet: [], centerFeet: [{ z: 1500 }],
      frameFootWidth: 50, frameFootDepth: 50, centerFootWidth: 50, centerFootDepth: 50,
      drawerThicknesses: { frame: 18, front: 18, bottom: 8 }, drawers: [footDrawer] };
    const completed = bedConstructionPlan(construction);
    const sideDrawer = { ...footDrawer, direction: 'left', offset: 300, width: 450, length: 400,
      height: 180, frontWidth: 530, frontHeight: 240, travel: 400 };
    const onFeet = { ...construction, supportHeight: 240,
      frameFeet: [{ x: 0, z: 0 }, { x: 0, z: 1996 }, { x: 1596, z: 0 }, { x: 1596, z: 1996 }],
      frameFootWidth: 50, frameFootDepth: 60, centerFeet: [{ z: 500 }], drawers: [sideDrawer] };
    const threeDirections = { ...onFeet, drawers: [
      { ...sideDrawer, offset: 250 },
      { ...sideDrawer, direction: 'right', offset: 900 },
      { ...footDrawer, frontHeight: 240 }
    ] };
    results.push({ name: 'Krevet — osnovna geometrija', assertions: [
      { label: 'Dimenzije dušeka i rama se preračunavaju u oba smera, uz zaseban gabarit uzglavlja',
        passed: measured.frameWidth === 1646 && measured.frameLength === 2056 &&
          measured.headboardEnvelopeLength === 2074 && reversed.mattressWidth === 1600 && reversed.mattressLength === 2000 },
      { label: 'Spojevi daju pune bočne ili pune čeone stranice, bez preklapanja',
        passed: panel(sides, 'Leva stranica rama').cutWidth === 2056 &&
          panel(sides, 'Čeona stranica kod nogu').cutWidth === 1610 &&
          panel(ends, 'Leva stranica rama').cutWidth === 2020 &&
          panel(ends, 'Čeona stranica kod nogu').cutWidth === 1646 &&
          !bedBoxesOverlap(panel(sides, 'Leva stranica rama'), panel(sides, 'Čeona stranica kod nogu')) &&
          !bedBoxesOverlap(panel(ends, 'Leva stranica rama'), panel(ends, 'Čeona stranica kod nogu')) },
      { label: 'Podignuta čeona stranica i uzglavlje su na zadatim visinama',
        passed: panel(sides, 'Čeona stranica kod nogu').y === 180 &&
          panel(sides, 'Uzglavlje').height === 900 && panel(sides, 'Uzglavlje').z === -18 },
      { label: 'Letvice prelaze unutrašnju širinu i imaju ravnomerne razmake',
        passed: slats.length === 20 && slats.every(part => part.width === 1610) &&
          Math.abs(slats[0].z - 38) < 1e-7 &&
          Math.abs(slats[19].z + slats[19].depth - (2056 - 18 - 20)) < 1e-7 &&
          Math.abs((slats[2].z - slats[1].z) - (slats[1].z - slats[0].z)) < 1e-7 },
      { label: 'Pločasta podnica je podeljena bez gubitka dužine',
        passed: ends.parts.filter(part => part.role === 'base').length === 2 &&
          ends.parts.filter(part => part.role === 'base').reduce((sum, part) => sum + part.depth, 0) === 2020 },
      { label: 'Ploče se dele u desetinama milimetra bez zbira većeg od raspoložive dužine',
        passed: (() => { const model = bedFramePlan({ ...input, length: 2057, baseType: 'panels', panelCount: 3 });
          const lengths = model.parts.filter(part => part.role === 'base').map(part => part.cutHeight);
          return lengths.length === 3 && Math.abs(lengths.reduce((sum, value) => sum + value, 0) - 2021) < 1e-8 &&
            lengths.every(value => Math.abs(value * 10 - Math.round(value * 10)) < 1e-8); })() },
      { label: 'Konstrukcioni delovi dodiruju se bez međusobnog prodora',
        passed: [sides, ends].every(model => model.parts.every((part, index) =>
          model.parts.slice(index + 1).every(other => !bedBoxesOverlap(part, other)))) },
      { label: 'Gotova podnica oslonjena je na oba nosača, a jedna letvica je centrirana',
        passed: bedFramePlan({ ...input, baseType: 'purchased', baseWidth: 1600, baseLength: 1900 })
          .parts.some(part => part.role === 'purchased-base') &&
          bedSlatPositions(1000, 20, 100, 1)[0] === 450 },
      { label: 'Neispravne dimenzije, raspored letvica i nepoduprta gotova podnica se odbijaju',
        passed: rejects(() => bedDimensions({ ...dimensions, mode: 'frame', width: 40 })) &&
          rejects(() => bedFramePlan({ ...input, slatCount: 100 })) &&
          rejects(() => bedFramePlan({ ...input, baseType: 'purchased', baseWidth: 1400, baseLength: 1900 })) },
      { label: 'Putanja jedne fioke obuhvata i front i proverava statične prepreke i zatvorene fioke',
        passed: bedDrawerObstacles(drawer, [collision, clear], [{ parts: [clear] }]).length === 1 &&
          bedDrawerObstacles(drawer, [], [{ parts: [collision] }]).length === 1 &&
          bedDrawerObstacles(drawer, [clear], []).length === 0 },
      { label: 'Fioka na klizačima ima četiri stranice, dno između njih, front i dva fiksna nosača',
        passed: completed.parts.filter(part => part.role === 'drawer').length === 4 &&
          completed.parts.filter(part => part.role === 'drawer-bottom').length === 1 &&
          completed.parts.filter(part => part.role === 'drawer-front').length === 1 &&
          completed.parts.filter(part => part.role === 'drawer-support').length === 2 &&
          completed.overallLength === measured.frameLength + 36 },
      { label: 'Bočna fioka je moguća uz nogice; stranice do poda dozvoljavaju samo odnožje',
        passed: bedConstructionPlan(onFeet).parts.filter(part => part.role === 'frame-foot').length === 4 &&
          rejects(() => bedConstructionPlan({ ...construction, drawers: [sideDrawer] })) },
      { label: 'Leva, desna i fioka iz odnožja mogu zajedno kada su putanje slobodne',
        passed: bedConstructionPlan(threeDirections).drawers.length === 3 },
      { label: 'Nosači, front i nogice ne smeju da blokiraju sklop i putanju fioke',
        passed: rejects(() => bedConstructionPlan({ ...construction, centerFootWidth: 1000 })) &&
          rejects(() => bedConstructionPlan({ ...construction, drawers: [{ ...footDrawer, frontWidth: 420 }] })) &&
          rejects(() => bedConstructionPlan({ ...construction, drawers: [{ ...footDrawer, height: 8 }] })) &&
          rejects(() => bedConstructionPlan({ ...construction, drawers: [footDrawer, { ...footDrawer, offset: 300 }] })) },
      { label: 'Fioka na točkićima ostavlja prostor za točkiće i nema pločaste nosače klizača',
        passed: bedConstructionPlan({ ...construction, drawers: [{ ...footDrawer, guide: 'casters',
          y: 30, height: 120, frontHeight: 150, frontBottom: 30 }] })
          .parts.every(part => part.role !== 'drawer-support') }
    ] });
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

    const deskBase = {
      ...base, id: 'desk-regression', name: 'Sto', type: 'Radni sto',
      width: 1400, height: 760, depth: 600, desk: deskSettingsFromValues({})
    };
    const deskComplex = {
      ...deskBase, desk: { ...deskBase.desk, wideDrawer: true, leftMode: 'drawers',
        leftCount: 2, rightMode: 'shelves', rightCount: 3 }
    };
    const model = deskModel(deskComplex);
    const overlap = (a, b) => ['x', 'y', 'z'].every((axis, i) => {
      const size = ['width', 'height', 'depth'][i];
      return a[axis] < b[axis] + b[size] - 0.0001 && b[axis] < a[axis] + a[size] - 0.0001;
    });
    const noOverlap = model.parts.every((a, i) => model.parts.slice(i + 1).every(b => !overlap(a, b)));
    db.materials.push({ id: 'dining-strip', name: 'Hrastova letvica', thickness: 18, linearPrice: 5 });
    db.hardware.push(
      { id: 'dining-leg', category: 'dining_leg', name: 'Noga', unit: 'kom', price: 3, priceSet: true },
      { id: 'dining-extension', category: 'dining_extension', name: 'Mehanizam', unit: 'kom', price: 20, priceSet: true },
      { id: 'dining-support', category: 'dining_insert_support', name: 'Nosač', unit: 'kom', price: 10, priceSet: true }
    );
    const diningBase = { ...base, id: 'dining-regression', name: 'Trpezarijski', type: 'Trpezarijski sto',
      width: 1600, height: 760, depth: 800, diningTable: diningTableSettings({}) };
    const diningExtended = { ...diningBase, diningTable: { ...diningBase.diningTable,
      extension: 'extendable', insertLength: 600, edge: 'wood', stripWidth: 20,
      stripMaterialId: 'dining-strip', extensionHardwareId: 'dining-extension',
      clearanceX: 10, clearanceZ: 10, clearanceHeight: 10, mechanismHeight: 20, railWidth: 80 } };
    const diningVariants = [
      diningBase,
      { ...diningBase, diningTable: { ...diningBase.diningTable, legs: 'layered', legLayers: 3 } },
      { ...diningBase, diningTable: { ...diningBase.diningTable, legs: 'lshape', legWidth: 100, legDepth: 90 } },
      { ...diningBase, diningTable: { ...diningBase.diningTable, legs: 'purchased', legHardwareId: 'dining-leg' } },
      diningExtended
    ];
    const diningNoOverlap = table => {
      const parts = diningTableModel(table).parts;
      return parts.every((a, i) => parts.slice(i + 1).every(b => !overlap(a, b)));
    };
    const diningParts = partsFor(diningExtended), diningCost = quoteElementCosts(diningExtended);
    const diningPurchased = { ...diningExtended, diningTable: { ...diningExtended.diningTable,
      legs: 'purchased', legHardwareId: 'dining-leg', support: 'hardware',
      supportHardwareId: 'dining-support', supportHeight: 20 } };
    const diningBackup = normalizeBackupPayload({ projects: [], elements: [diningExtended], materials: db.materials, hardware: db.hardware });
    results.push({ name: 'Trpezarijski sto — editor i obračun', assertions: [
      { label: 'Sve vrste nogu i veznici su bez preklapanja', passed: diningVariants.every(table =>
        diningTableValidation(table).length === 0 && diningNoOverlap(table)) },
      { label: 'Višeslojna i L noga daju potrebne delove bez dvostruke debljine',
        passed: partsFor(diningVariants[1]).filter(p => p.name.includes('Noga')).length === 12 &&
          partsFor(diningVariants[2]).filter(p => p.name.includes('drugi krak')).every(p => p.width === 72) },
      { label: 'Vidljive ivice nogu, veznika i nosača ulaze u kantovanje',
        passed: quoteEdgeLength(diningParts.find(p => p.name === 'Noga leva prednja — sloj 1')) === 1.584 &&
          quoteEdgeLength(diningParts.find(p => p.name === 'Prednji veznik')) === 1.464 &&
          quoteEdgeLength(diningParts.find(p => p.name === 'Prednji nosač umetka')) === 1.464 },
      { label: 'Odloženi umetak, nosači i mehanizam su uključeni u konstrukciju',
        passed: diningParts.filter(p => p.name.includes('nosač umetka')).length === 2 &&
          diningParts.filter(p => p.linear).length === 12 &&
          quoteHardwareLinesForElement(diningExtended)[0].qty === 1 },
      { label: 'Letvice se obračunavaju po metru i izuzete su iz krojenja ploča',
        passed: Math.abs(diningCost.materials.find(row => row.unit === 'm')?.area - 8.96) < 1e-8 &&
          diningCost.materials.find(row => row.unit === 'm')?.amount === 44.8 &&
          cuttingGroupsFor([diningExtended]).groups.every(group => group.id !== 'dining-strip') },
      { label: 'Gotove noge, mehanizam i nosač ulaze u troškovnik',
        passed: diningTableValidation(diningPurchased).length === 0 && quoteElementCosts(diningPurchased).hardwareTotal === 42 },
      { label: 'Nedostajuća cena letvice blokira ponudu',
        passed: (() => { const mat = db.materials.find(m => m.id === 'dining-strip'); mat.linearPrice = null;
          const missing = quoteElementCosts(diningExtended).missing.some(text => text.includes('dužnom metru'));
          mat.linearPrice = 5; return missing; })() },
      { label: 'Nepoznata cena mehanizma blokira konačnu ponudu',
        passed: (() => { const item = db.hardware.find(h => h.id === 'dining-extension'); item.priceSet = false;
          const cost = quoteElementCosts(diningExtended);
          const blocked = cost.missing.some(text => text.includes('Mehanizam')) &&
            !quoteSalePrices([cost], { includeLabor: false, markupPercent: 0, vatPercent: 0 }).ready;
          item.priceSet = true; return blocked; })() },
      { label: 'Kratka letvica zadržava stvarnu dužinu čak i kada je kraća od svoje širine',
        passed: partsFor({ ...diningPurchased, diningTable: { ...diningPurchased.diningTable, insertLength: 50 } })
          .filter(p => p.name.startsWith('Umetak — kratka')).every(p => p.width === 10) &&
          partsFor({ ...diningPurchased, diningTable: { ...diningPurchased.diningTable, insertLength: 50 } })
            .filter(p => p.name.startsWith('Umetak — kratka')).length === 2 },
      { label: 'Izabrani materijal letvica ne može biti obrisan dok se koristi',
        passed: (() => { db.elements.push(diningExtended); const used = materialUsage('dining-strip').includes(diningExtended);
          db.elements.pop(); return used; })() },
      { label: 'Nedovoljno prostora ili pogrešna jedinica okova blokira konstrukciju',
        passed: diningTableValidation({ ...diningExtended, diningTable: { ...diningExtended.diningTable, insertLength: 100 } }).length > 0 &&
          diningTableValidation({ ...diningPurchased, diningTable: { ...diningPurchased.diningTable, legHardwareId: 'dining-extension' } }).length > 0 },
      { label: 'Razvučeni 3D model pomera samo ploče i čuva ukupnu dužinu',
        passed: (() => { const extended = diningTableModel(diningExtended, true);
          return extended.width === 2200 && extended.parts.find(p => p.name === 'Umetak').y === 742 &&
            extended.parts.every((a, i) => extended.parts.slice(i + 1).every(b => !overlap(a, b))); })() },
      { label: 'Backup čuva konstrukciju i cenu letvice',
        passed: diningBackup.data.elements[0].diningTable.insertLength === 600 &&
          diningBackup.data.materials.find(m => m.id === 'dining-strip').linearPrice === 5 }
    ] });
    db.hardware.push(
      { id: 'bed-foot', category: 'bed_foot', name: 'Nogica kreveta', unit: 'kom', price: 3, priceSet: true },
      { id: 'bed-slider', category: 'slider', name: 'Bočni klizači', unit: 'par', price: 8, priceSet: true },
      { id: 'bed-caster', category: 'bed_caster', name: 'Točkić', unit: 'kom', price: 2, priceSet: true },
      { id: 'bed-base', category: 'bed_base', name: 'Letvičasta podnica', unit: 'kom', price: 25, priceSet: true }
    );
    const bedDrawer = { direction: 'foot', fit: 'overlay', guide: 'slides', offset: 100,
      width: 400, length: 800, y: 0, height: 140, frontWidth: 480, frontHeight: 180,
      frontBottom: 0, clearance: 12, travel: 800, sliderHardwareId: 'bed-slider',
      casterHardwareId: 'bed-caster', casterCount: 4, handleHardwareId: '' };
    const bedElement = { ...base, id: 'bed-regression', name: 'Krevet test', type: 'Krevet',
      width: 1646, height: 500, depth: 2056,
      bed: { ...bedSettingsFromValues({}), baseType: 'slats', baseMaterialId: 'corpus', headboard: 'panel',
        footOpeningHeight: 180, centerFootHardwareId: 'bed-foot', centerFeet: [{ z: 1500 }], drawers: [bedDrawer] } };
    const bedParts = partsFor(bedElement);
    const bedBackup = normalizeBackupPayload({ projects: [], elements: [bedElement], materials: db.materials, hardware: db.hardware });
    const purchasedBed = { ...bedElement, bed: { ...bedElement.bed, baseType: 'purchased',
      baseHardwareId: 'bed-base', baseWidth: 1600, baseLength: 1900, baseThickness: 40 } };
    results.push({ name: 'Krevet — model, obračun i prikazi', assertions: [
      { label: 'Ispravan krevet koristi istu konstrukciju za delove, 3D i tehničke mere',
        passed: bedValidation(bedElement).length === 0 && bedParts.length === 36 &&
          cabinet3DModelData(bedElement, true).parts.length === 37 &&
          technicalDimensionData(bedElement).overall.depth === 2092 },
      { label: 'Fioka, dno i dva fiksna nosača ulaze u kroj sa svojim materijalima',
        passed: bedParts.filter(p => p.name.includes('fiksni nosač')).length === 2 &&
          bedParts.find(p => p.name.endsWith('dno između stranica'))?.materialId === 'back' &&
          bedParts.find(p => p.name.endsWith(' — front'))?.materialId === 'front' &&
          cuttingGroupsFor([bedElement]).groups.some(group => group.id === 'back') },
      { label: 'Nogice, klizači i gotova podnica ulaze u obračun po izabranom artiklu',
        passed: quoteElementCosts(bedElement).hardwareTotal === 11 &&
          bedValidation(purchasedBed).length === 0 && quoteElementCosts(purchasedBed).hardwareTotal === 36 },
      { label: 'Nepoznata cena gotove podnice blokira ponudu',
        passed: (() => { const item = hardwareById('bed-base'); item.priceSet = false;
          const cost = quoteElementCosts(purchasedBed); item.priceSet = true;
          return cost.missing.some(text => text.includes('Letvičasta podnica')) &&
            !quoteSalePrices([cost], { includeLabor: false, markupPercent: 0, vatPercent: 0 }).ready; })() },
      { label: 'Backup čuva smer, mere i izabrane okove fioke',
        passed: bedBackup.data.elements[0].bed.drawers[0].direction === 'foot' &&
          bedBackup.data.elements[0].bed.drawers[0].sliderHardwareId === 'bed-slider' &&
          bedBackup.data.elements[0].bed.centerFeet[0].z === 1500 },
      { label: 'Prebacivanje na točkiće obračunava njihovu količinu umesto klizača',
        passed: (() => { const casters = { ...bedElement, bed: { ...bedElement.bed, drawers: [{ ...bedDrawer,
          guide: 'casters', y: 30, height: 120, frontHeight: 150, frontBottom: 30 }] } };
          return bedValidation(casters).length === 0 && quoteElementCosts(casters).hardwareTotal === 11; })() },
      { label: 'Neaktivne nogice rama i zazor klizača ne blokiraju stranice do poda i točkiće',
        passed: (() => { const bed = { ...bedElement, bed: { ...bedElement.bed, frameFeet: [{ x: 0, z: 0 }],
          drawers: [{ ...bedDrawer, guide: 'casters', clearance: NaN, y: 30, height: 120,
            frontHeight: 150, frontBottom: 30 }] } };
          return bedValidation(bed).length === 0 && bedModel(bed).parts.every(part => part.role !== 'frame-foot'); })() },
      { label: 'Prevelika preciznost se odbija umesto pogrešnog zaokruživanja krojnih mera',
        passed: bedValidation({ ...bedElement, width: 1646.05 }).some(error => error.field === 'width') }
    ] });
    const hardwareLines = quoteHardwareLinesForElement(deskComplex);
    db.hardware.push(
      { id: 'desk-slider', category: 'slider', name: 'Klizač', unit: 'par', price: 8, priceSet: true, length: 450, sideClearance: 12.7 },
      { id: 'desk-handle', category: 'handle', name: 'Ručka', unit: 'kom', price: 2, priceSet: true },
      { id: 'desk-support', category: 'shelf_support', name: 'Nosač', unit: 'kom', price: 0.5, priceSet: true }
    );
    const pricedDesk = { ...deskComplex, desk: { ...deskComplex.desk, sliderHardwareId: 'desk-slider',
      handleHardwareId: 'desk-handle', shelfSupportHardwareId: 'desk-support' } };
    const pricedDeskCosts = quoteElementCosts(pricedDesk, {});
    const deskBackup = normalizeBackupPayload({ projects: [], elements: [pricedDesk], materials: db.materials, hardware: db.hardware });
    results.push({ name: 'Radni sto', assertions: [
      { label: 'Osnovni sto ima ploču preko dve stranice i zadnji veznik, bez donje ploče',
        passed: deskValidation(deskBase).length === 0 && partsFor(deskBase).length === 4 &&
          partsFor(deskBase).some(p => p.name === 'Radna ploča' && p.width === 1400 && p.height === 600) &&
          partsFor(deskBase).some(p => p.name === 'Leva stranica stola' && p.width === 742) },
      { label: 'Široka fioka i nezavisni bočni blokovi daju odgovarajuće delove i količine',
        passed: deskValidation(deskComplex).length === 0 && model.parts.length === 30 &&
          model.parts.some(p => p.name === 'Ploča ispod široke fioke' && p.width === 1364) &&
          model.parts.filter(p => p.name.includes('polica')).length === 3 &&
          model.parts.filter(p => p.front).length === 3 },
      { label: 'Delovi kombinovanog stola se geometrijski ne preklapaju',
        passed: noOverlap },
      { label: 'Kutije fioka naležu na frontove i ostaju ispred zadnjeg veznika',
        passed: model.parts.filter(p => p.name.endsWith(' — leva stranica kutije')).every(p =>
          p.z >= 18 && p.z + p.depth === 582) },
      { label: '3D model i krojna lista koriste iste delove, uz opciono prikazivanje frontova',
        passed: cabinet3DModelData(deskComplex, true).parts.length === partsFor(deskComplex).length &&
          cabinet3DModelData(deskComplex, false).parts.length === model.parts.length - 3 },
      { label: 'Broj potrebnih klizača, ručki i nosača polica ulazi u troškovnik',
        passed: hardwareLines.find(line => line.name === 'Par bočnih klizača')?.qty === 3 &&
          hardwareLines.find(line => line.name === 'Ručka za fioku')?.qty === 3 &&
          hardwareLines.find(line => line.name === 'Nosač police')?.qty === 12 },
      { label: 'Izabrani okovi ulaze u cenu i mere klizača moraju odgovarati artiklu',
        passed: pricedDeskCosts.hardwareTotal === 36 && deskValidation(pricedDesk).length === 0 &&
          deskValidation({ ...pricedDesk, desk: { ...pricedDesk.desk, slideLength: 500 } }).some(e => e.field === 'deskSlideLength') },
      { label: 'Backup čuva konfiguraciju stola i izabrane okove',
        passed: deskBackup.data.elements[0].desk.wideDrawer &&
          deskBackup.data.elements[0].desk.rightCount === 3 &&
          deskBackup.data.elements[0].desk.sliderHardwareId === 'desk-slider' },
      { label: 'Neispravne mere i zazor blokiraju model i troškovnik',
        passed: deskValidation({ ...deskComplex, desk: { ...deskComplex.desk, slideClearance: 0 } }).some(e => e.field === 'deskSlideClearance') &&
          deskValidation({ ...deskComplex, width: 700 }).some(e => e.field === 'width') &&
          quoteElementCosts({ ...deskComplex, depth: 100 }, {}).missing.some(m => m.includes('Radni sto')) }
    ] });
    db.hardware.length = 0;
    const bedsideBase = { ...base, id: 'bedside-regression', name: 'Noćni', type: 'Noćni ormarić',
      width: 500, height: 600, depth: 400, bedside: bedsideSettingsFromValues({}) };
    const bedsideDoor = { ...bedsideBase, bedside: { ...bedsideBase.bedside, mode: 'door', shelfCount: 2 } };
    const bedsideOpen = { ...bedsideBase, bedside: { ...bedsideBase.bedside, mode: 'open', shelfCount: 2 } };
    const bedsideModels = [bedsideBase, bedsideDoor, bedsideOpen].map(bedsideModel);
    const bedsideLines = quoteHardwareLinesForElement(bedsideDoor);
    db.hardware.push(
      { id: 'bedside-hinge', category: 'hinge', name: 'Šarka', unit: 'kom', price: 2, priceSet: true },
      { id: 'bedside-handle', category: 'handle', name: 'Ručka', unit: 'kom', price: 3, priceSet: true },
      { id: 'bedside-support', category: 'shelf_support', name: 'Nosač', unit: 'kom', price: 0.5, priceSet: true }
    );
    const pricedBedside = { ...bedsideDoor, bedside: { ...bedsideDoor.bedside,
      hingeHardwareId: 'bedside-hinge', handleHardwareId: 'bedside-handle', shelfSupportHardwareId: 'bedside-support' } };
    const bedsideBackup = normalizeBackupPayload({ projects: [], elements: [pricedBedside], materials: db.materials, hardware: db.hardware });
    results.push({ name: 'Noćni ormarić', assertions: [
      { label: 'Dve stranice su do poda, ploče između njih, a fioke imaju kutije i frontove',
        passed: bedsideValidation(bedsideBase).length === 0 && partsFor(bedsideBase).length === 17 &&
          partsFor(bedsideBase).find(p => p.name === 'Leva stranica')?.width === 600 &&
          partsFor(bedsideBase).find(p => p.name === 'Gornja ploča')?.width === 464 &&
          partsFor(bedsideBase).filter(p => p.name.endsWith(' — front')).length === 2 },
      { label: 'Vrata i police i otvorene police imaju ispravne delove i mere',
        passed: partsFor(bedsideDoor).filter(p => p.name.startsWith('Polica')).length === 2 &&
          partsFor(bedsideDoor).some(p => p.name === 'Vrata' && p.width === 458 && p.height === 558 && p.hinges === 2 && p.hinge_holes === 2) &&
          !partsFor(bedsideOpen).some(p => p.name === 'Vrata') &&
          partsFor(bedsideOpen).filter(p => p.name.startsWith('Polica')).length === 2 },
      { label: 'Delovi svih rasporeda ne preklapaju se, a fioke naležu na front',
        passed: bedsideModels.every(m => m.parts.every((a, i) => m.parts.slice(i + 1).every(b => !overlap(a, b)))) &&
          bedsideModels[0].parts.filter(p => p.name.endsWith(' — leva stranica kutije')).every(p => p.z >= 3 && p.z + p.depth === 382) },
      { label: '3D model koristi krojne delove i opcione frontove',
        passed: cabinet3DModelData(bedsideBase, true).parts.length === partsFor(bedsideBase).length &&
          cabinet3DModelData(bedsideBase, false).parts.length === partsFor(bedsideBase).length - 2 },
      { label: 'Odgovarajuće količine okova ulaze u troškovnik, uključujući izabrane cene',
        passed: bedsideLines.find(p => p.name === 'Šarka 110°')?.qty === 2 &&
          bedsideLines.find(p => p.name === 'Nosač police')?.qty === 8 &&
          quoteElementCosts(pricedBedside, {}).hardwareTotal === 11 },
      { label: 'Neispravne dimenzije i klizači blokiraju konačan obračun',
        passed: bedsideValidation({ ...bedsideBase, depth: 200 }).some(e => e.field === 'bedsideSlideLength') &&
          bedsideValidation({ ...bedsideBase, bedside: { ...bedsideBase.bedside, drawerCount: 0 } }).some(e => e.field === 'bedsideDrawerCount') &&
          quoteElementCosts({ ...bedsideBase, depth: 200 }, {}).missing.some(m => m.includes('Noćni ormarić')) },
      { label: 'Backup čuva raspored i izabrane artikle',
        passed: bedsideBackup.data.elements[0].bedside.mode === 'door' &&
          bedsideBackup.data.elements[0].bedside.shelfCount === 2 &&
          bedsideBackup.data.elements[0].bedside.hingeHardwareId === 'bedside-hinge' }
    ] });
    db.hardware.length = 0;

    const tvSettings = tvSettingsFromValues({});
    tvSettings.fields[0] = { mode: 'door', width: 500, count: 2 };
    tvSettings.fields[1] = { mode: 'drawers', width: 600, count: 2 };
    tvSettings.fields[2] = { mode: 'open', width: 628, count: 1 };
    const tvBase = { ...base, id: 'tv-regression', name: 'TV', type: 'TV komoda',
      width: 1800, height: 600, depth: 450, tv: tvSettings };
    const tvVariants = ['floor', 'feet', 'wall'].flatMap(support => ['inset', 'overlay'].map(frontFit =>
      ({ ...tvBase, tv: { ...tvSettings, support, frontFit } })));
    const tvOverlay = tvVariants.find(e => e.tv.support === 'feet' && e.tv.frontFit === 'overlay');
    const tvManual = { ...tvBase, tv: { ...tvSettings, widthMode: 'manual' } };
    const tvMissingSupport = quoteElementCosts(tvOverlay, {});
    const tvSupportPriced = quoteElementCosts({ ...tvOverlay, tv: { ...tvOverlay.tv, supportPrice: 3 } }, {});
    const tvBackup = normalizeBackupPayload({ projects: [], elements: [tvOverlay], materials: db.materials, hardware: db.hardware });
    const tvCheckOverlap = model => model.parts.every((a, i) => model.parts.slice(i + 1).every(b => !overlap(a, b)));
    db.materials.push({ id: 'tv-depth-thick-front', name: 'Deblji front', thickness: 25 });
    const depthBase = { ...base, width: 900, height: 800, depth: 600, partitions: 0, doorType: 'Standardna',
      fieldConfigs: [{ frontMode: 'door_only', drawers: 0, shelves: 0 }], depthIncludesOverlay: true };
    const depthCases = ['Garderober', 'Komoda', 'Donji kuhinjski', 'Gornji kuhinjski'].map(type => ({ ...depthBase, type }));
    const mixedDepth = { ...depthBase, type: 'Garderober', partitions: 1, fieldConfigs: [
      { frontMode: 'door_only', doorFrontMaterialId: 'tv-depth-thick-front', drawers: 0 },
      { frontMode: 'drawers_open', drawers: 1, sliderLength: 400, drawerFrontFit: 'inset' }
    ] };
    const mixedFronts = cabinet3DModelData(mixedDepth, true).parts;
    results.push({ name: 'TV komoda i ukupna dubina', assertions: [
      { label: 'Sva tri oslonca i oba položaja fronta imaju nepreklopljenu konstrukciju',
        passed: tvVariants.every(e => tvValidation(e).length === 0 && tvCheckOverlap(tvModel(e))) },
      { label: 'Preklopni front ulazi u ukupnu dubinu, a uvučeni ne skraćuje korpus',
        passed: tvModel(tvOverlay).bodyDepth === 432 && tvModel(tvVariants[0]).bodyDepth === 450 &&
          tvModel(tvOverlay).parts.filter(p => p.front).every(p => p.z + p.depth === 450) },
      { label: 'Visina na nogicama uključuje oslonce, a fioke, vrata i police su nezavisni',
        passed: tvModel(tvOverlay).parts.find(p => p.name === 'Leva stranica')?.height === 500 &&
          tvCounts(tvOverlay).drawers === 2 && tvCounts(tvOverlay).doors === 1 && tvCounts(tvOverlay).shelves === 3 },
      { label: 'Ručne širine moraju odgovarati raspoloživom otvoru',
        passed: tvValidation(tvManual).length === 0 &&
          tvValidation({ ...tvManual, tv: { ...tvManual.tv, fields: tvManual.tv.fields.map((f, i) => i === 0 ? { ...f, width: 499 } : f) } }).some(e => e.field === 'tvField0Width') },
      { label: 'Nedostajuća cena oslonaca blokira obračun i uneta cena ulazi u trošak',
        passed: tvMissingSupport.missing.some(m => m.includes('Nogica TV komode')) &&
          tvSupportPriced.hardware.find(h => h.name === 'Nogica TV komode')?.amount === 12 },
      { label: 'Okovi prate vrata, fioke i police svih TV polja',
        passed: [['Par bočnih klizača', 2], ['Šarka 110°', 2], ['Ručka', 3], ['Nosač police', 12], ['Nogica TV komode', 4]]
          .every(([name, qty]) => tvSupportPriced.hardware.find(h => h.name === name)?.qty === qty) },
      { label: 'Nedostajuća polja i predugački klizači ne prolaze validaciju',
        passed: tvValidation({ ...tvOverlay, tv: { ...tvOverlay.tv, fields: [] } }).length > 0 &&
          tvValidation({ ...tvOverlay, tv: { ...tvOverlay.tv, slideLength: 450 } }).length > 0 },
      { label: '3D i tehnički list koriste iste delove i prikazuju polja',
        passed: cabinet3DModelData(tvVariants[0], true).parts.length === partsFor(tvVariants[0]).length &&
          technicalDimensionData(tvOverlay).fields.length === 3 && technicalDimensionScheduleHtml(tvOverlay).includes('Polje 2') },
      { label: 'Podešavanja TV komode preživljavaju backup',
        passed: tvBackup.data.elements[0].tv.frontFit === 'overlay' && tvBackup.data.elements[0].tv.fields[1].mode === 'drawers' },
      { label: 'Novo pravilo skraćuje korpus za debljinu fronta, stari elementi ostaju nepromenjeni',
        passed: depthCases.every(e => partsFor(e).find(p => p.name === 'Bočna stranica')?.height === 582 &&
          partsFor({ ...e, depthIncludesOverlay: false }).find(p => p.name === 'Bočna stranica')?.height === 600 &&
          cabinet3DModelData(e, true).parts.find(p => p.name === 'Vrata polja 1')?.z === 582) },
      { label: 'Kod donje kuhinje radna ploča je 40 mm dublja od novog korpusa',
        passed: partsFor(depthCases[2]).find(p => p.name === 'Radna ploča 37 mm')?.height === 622 &&
          technicalDimensionData(depthCases[2]).construction.worktopDepth === 622 },
      { label: 'Uvučeni front ne skraćuje korpus',
        passed: partsFor({ ...depthBase, type: 'Garderober', doorType: 'Uvučena' }).find(p => p.name === 'Bočna stranica')?.height === 600 },
      { label: 'Deblji preklopni i uvučeni frontovi koriste istu prednju ravan korpusa',
        passed: overlayDepthInfo(mixedDepth).reduction === 25 &&
          mixedFronts.find(p => p.name === 'Vrata polja 1')?.z === 575 &&
          mixedFronts.find(p => p.name === 'Front fioke 2.1')?.z === 557 },
      { label: 'Klizač mora stati u korpus nakon uračunavanja fronta',
        passed: totalDepthValidation({ ...mixedDepth, fieldConfigs: [mixedDepth.fieldConfigs[0],
          { ...mixedDepth.fieldConfigs[1], sliderLength: 550 }] }).length > 0 }
    ] });

    const shoeSettings = shoeSettingsFromValues({ shoeFieldCount: 5 });
    shoeSettings.fields = [
      { mode: 'shelves', width: 300, count: 3, door: true },
      { mode: 'angled', width: 300, count: 2, door: false },
      { mode: 'tilt', width: 300, count: 3, door: false },
      { mode: 'open', width: 300, count: 2, door: false },
      { mode: 'drawers', width: 300, count: 2, door: false },
      { mode: 'open', width: 300, count: 1, door: false }
    ];
    const shoeBase = { ...base, id: 'shoe-regression', name: 'Cipelarnik', type: 'Cipelarnik',
      width: 1500, height: 1000, depth: 320, shoe: shoeSettings };
    const shoeInset = shoeBase, shoeOverlay = { ...shoeBase, shoe: { ...shoeSettings, frontFit: 'overlay' } };
    const shoeCheckOverlap = e => {
      const parts = shoeModel(e).parts.filter(p => !p.visual);
      return parts.every((a, i) => parts.slice(i + 1).every(b => {
        const stopOnShelf = (a.onSloped && b.sloped) || (b.onSloped && a.sloped);
        return stopOnShelf || !overlap(a, b);
      }));
    };
    const shoeSteps = shoeModel(shoeOverlay).parts.filter(p => p.visual);
    const shoeShelf = shoeModel(shoeOverlay).parts.find(p => p.sloped);
    db.hardware.push({ id: 'shoe-tilt', category: 'tilt_mechanism', name: 'Kipujući mehanizam', unit: 'kom', price: 15, priceSet: true });
    const shoeMissing = quoteElementCosts(shoeOverlay, {});
    const shoePriced = quoteElementCosts({ ...shoeOverlay, shoe: { ...shoeSettings, frontFit: 'overlay', tiltHardwareId: 'shoe-tilt' } }, {});
    const shoeBackup = normalizeBackupPayload({ projects: [], elements: [shoeOverlay], materials: db.materials, hardware: db.hardware });
    results.push({ name: 'Cipelarnik', assertions: [
      { label: 'Svi načini odlaganja imaju ispravnu i nepreklopljenu konstrukciju u oba položaja fronta',
        passed: [shoeInset, shoeOverlay].every(e => shoeValidation(e).length === 0 && shoeCheckOverlap(e)) },
      { label: 'Preklopni front ulazi u ukupnu dubinu, sokla je uvučena, a stranice idu do poda',
        passed: shoeModel(shoeOverlay).bodyDepth === 302 && shoeModel(shoeInset).bodyDepth === 320 &&
          [shoeInset, shoeOverlay].every(e => shoeModel(e).parts.filter(p => p.front).every(p => p.z + p.depth === 320)) &&
          shoeModel(shoeOverlay).parts.find(p => p.name === 'Sokla').z === 254 &&
          shoeModel(shoeOverlay).parts.find(p => p.name === 'Leva stranica').height === 1000 },
      { label: 'Kose police imaju dužinu po nagibu, graničnik i ilustrativne stepenice unutar svog obima',
        passed: Math.abs(shoeShelf.cutHeight - 299 / Math.cos(15 * Math.PI / 180)) < 0.01 &&
          shoeModel(shoeOverlay).parts.filter(p => p.name.includes('graničnik kose police')).length === 2 &&
          shoeSteps.length === 16 && shoeSteps.every(step => step.y >= shoeModel(shoeOverlay).parts.find(p => p.sloped && p.name === step.name.split(' (')[0]).y - 0.001) },
      { label: 'Kipujući nivoi imaju front, nosač i pregrade; polica i otvorene pregrade se razlikuju',
        passed: [shoeModel(shoeOverlay).parts.filter(p => p.name.includes('kipujući front')).length,
          shoeModel(shoeOverlay).parts.filter(p => p.name.includes('nosač obuće')).length,
          shoeModel(shoeOverlay).parts.filter(p => p.name.includes('pregrada nivoa')).length,
          shoeModel(shoeOverlay).parts.filter(p => /— polica \d$/.test(p.name)).length,
          shoeModel(shoeOverlay).parts.filter(p => /— pregrada \d$/.test(p.name)).length].join() === '3,3,2,3,2' },
      { label: 'Raspored frontova se određuje po poljima (vrata, kipujući, kombinacija, otvoren)',
        passed: shoeFrontSummary([{ mode: 'shelves', door: true }, { mode: 'angled', door: true }]) === 'Vrata preko polica' &&
          shoeFrontSummary([{ mode: 'tilt' }]) === 'Kipujući frontovi' &&
          shoeFrontSummary(shoeSettings.fields) === 'Kombinacija frontova' &&
          shoeFrontSummary([{ mode: 'open' }, { mode: 'shelves', door: false }]) === 'Otvoreni cipelarnik bez frontova' },
      { label: 'Cipelarnik bez frontova ne skraćuje korpus za preklopni front',
        passed: shoeModel({ ...shoeOverlay, shoe: { ...shoeSettings, frontFit: 'overlay', fieldCount: 1, fields: [{ mode: 'open', width: 300, count: 2, door: false }] } }).bodyDepth === 320 },
      { label: 'Okovi prate vrata, fioke, police i kipujuće nivoe; kipujući mehanizam bez artikla blokira ponudu',
        passed: [['Par bočnih klizača', 2], ['Šarka 110°', hinges(shoeDoorHeight(shoeOverlay))], ['Ručka', 6], ['Nosač police', 12], ['Kipujući mehanizam', 3]]
          .every(([name, qty]) => shoePriced.hardware.find(h => h.name === name)?.qty === qty) &&
          shoeMissing.missing.some(m => m.includes('Kipujući mehanizam')) &&
          shoePriced.hardware.find(h => h.name === 'Kipujući mehanizam')?.amount === 45 },
      { label: 'Neispravni nagib, previše nivoa i pogrešan artikal ne prolaze validaciju',
        passed: shoeValidation({ ...shoeOverlay, shoe: { ...shoeSettings, frontFit: 'overlay', angle: 35 } }).some(e => e.field === 'shoeAngle') &&
          shoeValidation({ ...shoeOverlay, height: 400 }).some(e => e.field === 'shoeField2Count') &&
          shoeValidation({ ...shoeOverlay, shoe: { ...shoeSettings, frontFit: 'overlay', sliderHardwareId: 'shoe-tilt' } }).some(e => e.field === 'shoeSliderHardwareId') },
      { label: '3D, krojna lista i tehnički list koriste isti model',
        passed: cabinet3DModelData(shoeOverlay, true).parts.length === shoeModel(shoeOverlay).parts.filter(p => !p.cutOnly).length &&
          partsFor(shoeOverlay).length === shoeModel(shoeOverlay).parts.filter(p => !p.visual).length &&
          technicalDimensionData(shoeOverlay).fields.length === 5 },
      { label: 'Podešavanja cipelarnika preživljavaju backup',
        passed: shoeBackup.data.elements[0].shoe.frontFit === 'overlay' && shoeBackup.data.elements[0].shoe.fields[2].mode === 'tilt' }
    ] });

    db.materials.push({ id: 'bookcase-thick', name: 'Masivna polica', thickness: 25, price: 18, priceSet: true });
    db.hardware.push(
      { id: 'bookcase-slider', category: 'slider', name: 'Klizač', unit: 'par', price: 8, priceSet: true, length: 350, sideClearance: 12.7 },
      { id: 'bookcase-hinge', category: 'hinge', name: 'Šarka', unit: 'kom', price: 2, priceSet: true },
      { id: 'bookcase-handle', category: 'handle', name: 'Ručka', unit: 'kom', price: 1.5, priceSet: true },
      { id: 'bookcase-support', category: 'shelf_support', name: 'Nosač', unit: 'kom', price: 0.25, priceSet: true }
    );
    const bookcaseSettings = bookcaseSettingsFromValues({ bookcaseFieldCount: 4 });
    Object.assign(bookcaseSettings, {
      widthMode: 'manual', frontFit: 'overlay', shelfMaterialId: 'bookcase-thick',
      fields: [
        { mode: 'open', shelfType: 'adjustable', width: 250, count: 2 },
        { mode: 'doors', shelfType: 'angled', width: 300, count: 2 },
        { mode: 'open', shelfType: 'thick', width: 260, count: 1 },
        { mode: 'drawers', shelfType: 'adjustable', width: 300, count: 2 },
        { mode: 'open', shelfType: 'adjustable', width: 300, count: 2 },
        { mode: 'open', shelfType: 'adjustable', width: 300, count: 2 }
      ],
      sliderHardwareId: 'bookcase-slider', hingeHardwareId: 'bookcase-hinge',
      handleHardwareId: 'bookcase-handle', shelfSupportHardwareId: 'bookcase-support'
    });
    const bookcaseBase = { ...base, id: 'bookcase-regression', name: 'Biblioteka',
      type: 'Biblioteka / poličar', width: 1200, height: 1800, depth: 600, depthIncludesOverlay: true,
      bookcase: bookcaseSettings };
    const bookcaseInset = { ...bookcaseBase, bookcase: { ...bookcaseSettings, frontFit: 'inset' } };
    const bookcaseModelOverlay = bookcaseModel(bookcaseBase);
    const bookcaseModelInset = bookcaseModel(bookcaseInset);
    const bookcaseCosts = quoteElementCosts(bookcaseBase, {});
    const bookcaseMissingHardware = quoteElementCosts({
      ...bookcaseBase, bookcase: { ...bookcaseSettings, handleHardwareId: '' }
    }, {});
    const bookcaseBackup = normalizeBackupPayload({ projects: [], elements: [bookcaseBase], materials: db.materials, hardware: db.hardware });
    const bookcaseStructuralParts = bookcaseModelOverlay.parts.filter(part => !part.visual && !part.cutOnly);
    const bookcaseNoOverlap = bookcaseStructuralParts.every((part, index) =>
      bookcaseStructuralParts.slice(index + 1).every(other => !overlap(part, other)));
    const bookcaseEqual = { ...bookcaseBase, bookcase: { ...bookcaseSettings, widthMode: 'equal', fieldCount: 3 } };
    results.push({ name: 'Biblioteka / poličar', assertions: [
      { label: 'Jednake/ručne širine, vrata, fioke i police po polju prolaze validaciju',
        passed: bookcaseValidation(bookcaseBase).length === 0 &&
          bookcaseFields(bookcaseBase).map(f => f.width).join() === '250,300,260,300' &&
          bookcaseFields(bookcaseEqual).map(f => f.width).join() === '376,376,376' && bookcaseNoOverlap },
      { label: 'Otvorena i zatvorena polja imaju punu svetlu širinu polica',
        passed: bookcaseModelOverlay.parts.find(p => p.name === 'Polje 1 — polica 1')?.width === 250 &&
          bookcaseModelOverlay.parts.find(p => p.name === 'Polje 2 — kosa polica 1')?.width === 300 },
      { label: 'Police iza fronta su uvučene po debljini fronta uz 3 mm zazor',
        passed: bookcaseModelOverlay.parts.find(p => p.name === 'Polje 2 — kosa polica 1')?.z === 3 &&
          bookcaseModelOverlay.parts.find(p => p.name === 'Polje 2 — kosa polica 1')?.depth === 576 &&
          bookcaseModelInset.parts.find(p => p.name === 'Polje 2 — kosa polica 1')?.depth === 576 },
      { label: 'Otvorene police ostaju pune dubine, a deblja polica koristi izabrani materijal',
        passed: bookcaseModelOverlay.parts.find(p => p.name === 'Polje 1 — polica 1')?.depth === 579 &&
          bookcaseModelOverlay.parts.find(p => p.name === 'Polje 3 — debela polica 1')?.height === 25 &&
          partsFor(bookcaseBase).find(p => p.name === 'Polje 3 — debela polica 1')?.materialId === 'bookcase-thick' &&
          bookcaseCosts.materials.find(row => row.id === 'bookcase-thick')?.area > 0 },
      { label: 'Ukupna dubina uključuje nova preklopna vrata, a uvučena i stara semantika ostaju pune',
        passed: bookcaseModelOverlay.bodyDepth === 582 && bookcaseModelInset.bodyDepth === 600 &&
          bookcaseModel({ ...bookcaseBase, depthIncludesOverlay: false }).bodyDepth === 600 },
      { label: 'Okov fioka, vrata, ručke i podesivih polica ulazi u obračun',
        passed: [['Klizač', 2], ['Šarka', hinges(bookcaseDoorHeight(bookcaseBase))],
          ['Ručka', 3], ['Nosač', 8]].every(([name, qty]) =>
          bookcaseCosts.hardware.find(item => item.name === name)?.qty === qty) &&
          bookcaseMissingHardware.missing.some(message => message.includes('Okov „Ručka“')) },
      { label: 'Krojna lista, 3D i tehnički raspored koriste delove iste konstrukcije',
        passed: partsFor(bookcaseBase).length === bookcaseModelOverlay.parts.filter(part => !part.visual).length &&
          cabinet3DModelData(bookcaseBase, true).parts.length === bookcaseModelOverlay.parts.filter(part => !part.cutOnly).length &&
          technicalDimensionData(bookcaseBase).fields.length === 4 &&
          technicalDimensionRows(bookcaseBase).some(row => row.name === 'Polje 2 — sadržaj') &&
          technicalDimensionScheduleHtml(bookcaseBase).includes('Polje 2') },
      { label: 'Invalidna širina, tanak materijal deblje police i neodgovarajući okov se odbijaju',
        passed: bookcaseValidation({ ...bookcaseBase, bookcase: { ...bookcaseSettings, widthMode: 'manual',
          fields: bookcaseSettings.fields.map((field, index) => index === 0 ? { ...field, width: 249 } : field) } })
          .some(error => error.field === 'bookcaseField0Width') &&
          bookcaseValidation({ ...bookcaseBase, bookcase: { ...bookcaseSettings, shelfMaterialId: 'corpus' } })
            .some(error => error.field === 'bookcaseShelfMaterialId') &&
          bookcaseValidation({ ...bookcaseBase, bookcase: { ...bookcaseSettings, hingeHardwareId: 'bookcase-slider' } })
            .some(error => error.field === 'bookcaseHingeHardwareId') },
      { label: 'Podesavanja polja i izbor materijala čuvaju se u backup-u',
        passed: bookcaseBackup.data.elements[0].bookcase.fields[1].shelfType === 'angled' &&
          bookcaseBackup.data.elements[0].bookcase.shelfMaterialId === 'bookcase-thick' }
    ] });
    db.hardware.length = 0;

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
    db.materials.push({ id: 'alternate-front', name: 'Drugi front', baseColor: '#ff0000', textureScale: 200, grainDirection: 'horizontal' });
    const material3DModel = cabinet3DModelData({
      ...technicalFixture,
      fieldConfigs: [
        { frontMode: 'door_only', doorFrontMaterialId: 'alternate-front', textureContinuity: 'field' },
        { drawers: 2, drawerZoneHeight: 420, frontMode: 'door_external', drawerFrontMaterialIds: ['alternate-front', ''] }
      ]
    }, true);
    const texturedGeometry = cabinet3DGeometry({ parts: [
      { x: 600, y: 0, z: 0, width: 600, height: 600, depth: 18, color: [1, 1, 1], materialId: 'alternate-front', textureOrigin: { x: 0, y: 0 } }
    ] });
    const dresser3DModel = cabinet3DModelData({
      ...base, type: 'Komoda', width: 900, height: 800, depth: 450, partitions: 0,
      fieldConfigs: [{ drawers: 2, drawerZoneHeight: 450, frontMode: 'drawers_open', drawerFrontMaterialIds: ['alternate-front', ''] }]
    }, true);
    db.materials.pop();
    results.push({
      name: '3D prikaz — model konstrukcije',
      assertions: [
        { label: 'Garderober zadržava bočne stranice visine 2400 mm i prednju soklu', passed: wardrobe3DModel.parts.some(part => part.name === 'Leva bočna stranica' && part.height === 2400) && wardrobe3DModel.parts.some(part => part.name === 'Prednja sokla garderobera' && part.y === 0 && part.height === 30) },
        { label: 'Frontovi se prikazuju samo kada su uključeni', passed: !wardrobe3DModel.parts.some(part => part.name === 'Vrata polja 1') && wardrobe3DModelWithFronts.parts.some(part => part.name === 'Vrata polja 1') },
        { label: 'Kuhinja koristi pregradu, postojeće police, završnu visinu i frontove', passed: kitchen3DModel.parts.some(part => part.name === 'Vertikalna pregrada 1') && kitchen3DModel.parts.filter(part => part.name.startsWith('Polica ')).length === 1 && kitchen3DModel.parts.some(part => part.name === 'Radna ploča' && part.height === 37 && part.y === 863 && part.materialId === 'corpus') && kitchen3DModelWithFronts.parts.some(part => part.kind === 'front') },
        { label: '3D model koristi materijale korpusa, leđa i pojedinačnih frontova', passed: material3DModel.parts.some(part => part.name === 'Gornja ploča' && part.materialId === 'corpus') && material3DModel.parts.some(part => part.name === 'Leđa' && part.materialId === 'back') && material3DModel.parts.some(part => part.name === 'Vrata polja 1' && part.materialId === 'alternate-front' && part.color[0] === 1 && part.color[1] === 0 && part.textureOrigin.x === 18) && material3DModel.parts.some(part => part.name === 'Front fioke 2.1' && part.materialId === 'alternate-front' && part.y > material3DModel.parts.find(other => other.name === 'Front fioke 2.2').y) && material3DModel.parts.some(part => part.name === 'Front fioke 2.2' && part.materialId === 'front') },
        { label: 'Komoda prikazuje materijal izabran za pojedinačni front fioke', passed: dresser3DModel.parts.filter(part => part.kind === 'front').length === 2 && dresser3DModel.parts.some(part => part.name === 'Front fioke 1.1' && part.materialId === 'alternate-front') },
        { label: 'Koordinate teksture uvažavaju smer, skalu i zajednički početak', passed: texturedGeometry.ranges.length === 1 && texturedGeometry.texCoords.length === 72 && Math.abs(texturedGeometry.texCoords[0]) < 0.0001 && Math.abs(texturedGeometry.texCoords[1] + 0.5) < 0.0001 }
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
    const quoteWholeBoardCost = quoteMoney(quoteBoardModel.materialWaste.reduce((sum, item) =>
      sum + quoteMoney(item.purchasedArea * item.unitPrice), 0));
    const quoteWasteAmountsValid = quoteBoardModel.materialWaste.every(item =>
      item.complete && item.wasteAmount === quoteMoney(item.wasteArea * item.unitPrice));
    const quoteCostingHtml = quoteCostingMarkup(quoteBoardModel);
    const incompleteCuttingProject = {
      ...db.projects[0],
      cuttingSettings: {
        ...db.projects[0].cuttingSettings,
        trimByMaterial: { ...db.projects[0].cuttingSettings.trimByMaterial, 'quote-corpus': 800 }
      }
    };
    const incompleteCuttingQuote = quoteBuildModel(incompleteCuttingProject);
    db.materials.find(item => item.id === 'quote-corpus').price = 1;
    db.elements.push(
      { ...quoteWardrobe, id: 'quote-wardrobe-2' },
      { ...quoteWardrobe, id: 'quote-wardrobe-3' }
    );
    const splitBoardModel = quoteBuildModel(db.projects[0]);
    const splitBoardTotalsMatch = splitBoardModel.materialWaste.every(item =>
      item.complete && quoteMoney(splitBoardModel.elements.reduce((sum, elementCost) =>
        sum + elementCost.materials.filter(line => line.id === item.id)
          .reduce((lineSum, line) => lineSum + line.amount, 0), 0)) ===
        quoteMoney(item.purchasedArea * item.unitPrice));
    db.elements.splice(1);
    db.materials.find(item => item.id === 'quote-corpus').price = 10;
    const edgeAssignments = {};
    partsFor(quoteWardrobe).filter(part => quoteEdgeLength(part) > 0).forEach((part, index) => {
      edgeAssignments[quotePartKey(quoteWardrobe, part)] = index % 2 ? 'band-b' : 'band-a';
    });
    const extrasProject = {
      ...db.projects[0],
      quote: {
        ...db.projects[0].quote, includeLabor: false, rodSupportPrice: 0.5,
        edgeBands: [{ id: 'band-a', name: 'ABS beli', price: 2 }, { id: 'band-b', name: 'ABS hrast', price: 3 }],
        edgeAssignments, consumables: [{ name: 'Lepak', qty: 2.5, unit: 'kg', price: 4 }]
      }
    };
    const extrasModel = quoteBuildModel(extrasProject);
    const missingBandModel = quoteBuildModel({ ...extrasProject, quote: { ...extrasProject.quote, edgeAssignments: {} } });
    const missingConsumableModel = quoteBuildModel({ ...extrasProject, quote: { ...extrasProject.quote, consumables: [{ name: 'Lepak', qty: 1, unit: 'kg', price: null }] } });
    const zeroConsumableModel = quoteBuildModel({ ...extrasProject, quote: { ...extrasProject.quote, consumables: [], noConsumables: true } });
    const extrasForm = document.createElement('form');
    extrasForm.innerHTML = quoteExtrasMarkup(extrasModel);
    extrasForm.querySelectorAll('[data-edge-assignment]').forEach(select => { select.value = select.dataset.selectedBand; });
    const savedExtras = quoteReadExtras(extrasForm, {});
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
        { label: 'Otpad i obrezivanje su prikazani po materijalu u troškovniku', passed: ['quote-corpus', 'quote-back'].every(id => quoteBoardModel.materialWaste.some(item => item.id === id && item.trimMm === 10 && item.trimArea > 0)) && quoteCostingHtml.includes('Otpad krojenja po materijalu') },
        { label: 'Cena materijala obuhvata cele kupljene ploče, uključujući otpad', passed: quoteWasteAmountsValid && quoteBoardModel.materialTotal === quoteWholeBoardCost },
        { label: 'Raspodela na više elemenata čuva cenu celih ploča do centa', passed: splitBoardModel.elements.length === 3 && splitBoardTotalsMatch },
        { label: 'Nepotpun raspored blokira konačnu ponudu', passed: !incompleteCuttingQuote.sale.ready && incompleteCuttingQuote.sale.missing.some(item => item.includes('Krojni plan') && item.includes('nije potpun')) },
        { label: 'Površina krojnog dela uzima u obzir širinu, visinu i količinu', passed: quotePartArea({ width: 500, height: 400, qty: 3 }) === 0.6 },
        { label: 'Dužina svih označenih ivica uključuje količinu delova', passed: quoteEdgeLength({ width: 500, height: 400, qty: 3, edge_left: 1, edge_right: 1, edge_top: 1, edge_bottom: 1, edge_front: 1, edge_back: 1 }) === 7.8 },
        { label: 'Gornja ivica sokle prati širinu, a bočne stranice dubinu dela', passed: (() => { const parts = partsFor(quoteWardrobe), plinth = parts.find(part => part.name === 'Sokla garderobera'), side = parts.find(part => part.name === 'Bočna stranica'); return plinth && side && plinth.edge_top_dimension === 'width' && quoteEdgeLength(plinth) === (plinth.width + 2 * plinth.height) / 1000 && edgeText(plinth).includes(`Gornja (${plinth.width})`) && side.edge_top_dimension !== 'width' && edgeText(side).includes(`Gornja (${side.height})`); })() },
        { label: 'Gornja ivica delova kutije fioke prati dužinu dela', passed: (() => { const parts = unifiedDrawerParts(quoteWardrobe, { index: 1, drawers: 1, width: 500, sliderSideClearance: 12, sliderLength: 400, sliderBottomClearance: 0 }, 18).filter(part => part.edge_top); return parts.length === 2 && parts.every(part => part.edge_top_dimension === 'width' && quoteEdgeLength(part) === part.width * part.qty / 1000 && edgeText(part).includes(`Gornja (${part.width})`)); })() },
        { label: 'Dodeljene različite trake i potrošni materijal ulaze u trošak i ponudu', passed: extrasModel.sale.ready && extrasModel.edging.rows.some(row => row.band.id === 'band-a') && extrasModel.edging.rows.some(row => row.band.id === 'band-b') && extrasModel.edgeTotal > 0 && extrasModel.consumableTotal === 10 && extrasModel.directTotal === quoteMoney(extrasModel.materialTotal + extrasModel.hardwareTotal + extrasModel.edgeTotal + 10) && extrasModel.sale.lines.some(line => line.name === 'Potrošni materijal' && line.amount === 12) },
        { label: 'Nedodeljena traka ili nedostajuća cena potrošnog materijala blokira ponudu', passed: !missingBandModel.sale.ready && missingBandModel.sale.missing.some(item => item.includes('kant traku')) && !missingConsumableModel.sale.ready && missingConsumableModel.sale.missing.some(item => item.includes('potrošnog materijala')) },
        { label: 'Odsustvo potrošnog materijala mora biti potvrđeno', passed: quoteConsumables({}).missing.length > 0 && zeroConsumableModel.sale.ready },
        { label: 'Dodele i stavke preživljavaju čitanje obrasca', passed: savedExtras.edgeBands.length === 2 && Object.keys(savedExtras.edgeAssignments).length > 0 && savedExtras.consumables[0].qty === 2.5 && savedExtras.consumables[0].price === 4 },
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
        lowerKitchenNote.textContent.includes('Uneta dubina uključuje preklopni front') &&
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
    setEditorControl('type', 'Radni sto');
    setEditorControl('width', '1400');
    setEditorControl('height', '760');
    setEditorControl('depth', '600');
    setEditorControl('deskWideDrawer', 'yes');
    setEditorControl('deskLeftMode', 'drawers');
    setEditorControl('deskRightMode', 'shelves');
    setEditorControl('deskRightCount', '3');
    const deskDraft = normalized(Object.fromEntries(new FormData(editorForm)));
    editorChecks.push({
      label: 'Editor stola čuva široku fioku i nezavisne blokove u modelu',
      passed: !editorForm.querySelector('[data-section="desk"]').hidden &&
        editorForm.querySelector('[data-section="layout"]').hidden &&
        deskDraft.desk.wideDrawer && deskDraft.desk.leftMode === 'drawers' &&
        deskDraft.desk.rightMode === 'shelves' && deskDraft.desk.rightCount === 3 &&
        partsFor(deskDraft).filter(part => part.name.endsWith(' — front')).length === 3
    });
    setEditorControl('type', 'Noćni ormarić');
    setEditorControl('width', '500');
    setEditorControl('height', '600');
    setEditorControl('depth', '400');
    setEditorControl('bedsideMode', 'door');
    setEditorControl('bedsideShelfCount', '2');
    const bedsideDraft = normalized(Object.fromEntries(new FormData(editorForm)));
    editorChecks.push({
      label: 'Editor noćnog ormarića čuva raspored i prikazuje samo odgovarajuće kontrole',
      passed: !editorForm.querySelector('[data-section="bedside"]').hidden &&
        editorForm.querySelector('[data-section="layout"]').hidden &&
        editorForm.elements.namedItem('bedsideDrawerCount').closest('.field').hidden &&
        !editorForm.elements.namedItem('bedsideShelfCount').closest('.field').hidden &&
        bedsideDraft.bedside.mode === 'door' && bedsideDraft.bedside.shelfCount === 2 &&
        partsFor(bedsideDraft).some(part => part.name === 'Vrata')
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
    addElementButton.click();
    const diningType = editorForm.elements.namedItem('type');
    diningType.value = 'Trpezarijski sto';
    diningType.dispatchEvent(new Event('change', { bubbles: true }));
    for (const [name, value] of [['name', 'Test trpezarijski'], ['width', '1600'], ['height', '760'], ['depth', '800']]) {
      const control = editorForm.elements.namedItem(name);
      control.value = value;
      control.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const diningEditorVisible = !editorForm.querySelector('[data-section="dining"]').hidden &&
      editorForm.querySelector('[data-section="layout"]').hidden &&
      editorForm.querySelector('[data-editor-field="frontMaterialId"]').hidden;
    editorForm.requestSubmit();
    const savedDining = db.elements.find(item => item.name === 'Test trpezarijski');
    document.getElementById('editElement').click();
    const reopenedDining = editorDialog.open && editorForm.elements.namedItem('type').value === 'Trpezarijski sto' &&
      editorForm.elements.namedItem('diningLegs').value === 'straight';
    if (editorDialog.open) document.getElementById('cancel').click();
    editorChecks.push({ label: 'Trpezarijski sto može da se kreira, sačuva i ponovo otvori',
      passed: diningEditorVisible && savedDining?.diningTable.legs === 'straight' && reopenedDining });
    db.hardware.push(
      { id: 'bed-foot', category: 'bed_foot', name: 'Nogica kreveta', unit: 'kom', price: 3, priceSet: true },
      { id: 'bed-slider', category: 'slider', name: 'Bočni klizači', unit: 'par', price: 8, priceSet: true }
    );
    addElementButton.disabled = false;
    addElementButton.click();
    setEditorControl('type', 'Krevet');
    for (const [name, value] of [['name', 'Test krevet'], ['width', '1646'], ['height', '500'], ['depth', '2056'],
      ['corpusMaterialId', 'corpus'], ['frontMaterialId', 'front'], ['backMaterialId', 'back'],
      ['bedBaseMaterialId', 'corpus'], ['bedCenterFootHardwareId', 'bed-foot'],
      ['bedCenterFoot_0_z', '1500'], ['bedFootOpeningHeight', '180'], ['bedHeadboard', 'panel']]) {
      setEditorControl(name, value);
    }
    setEditorControl('bedDimensionMode', 'mattress');
    const mattressModeWorks = editorForm.elements.width.readOnly &&
      editorForm.elements.namedItem('bedMattressWidth').value === '1600' &&
      editorForm.elements.namedItem('bedMattressLength').value === '2000';
    editorForm.querySelector('[data-bed-add="Drawer"]').click();
    setEditorControl('bedDrawer_0_sliderHardwareId', 'bed-slider');
    const drawerLabelWorks = editorForm.querySelector('label[for="element-editor-bedDrawer_0_width"]')?.control ===
      editorForm.elements.namedItem('bedDrawer_0_width');
    setEditorControl('bedDrawer_0_guide', 'casters');
    setEditorControl('bedDrawer_0_guide', 'slides');
    const bedHiddenValuesKept = editorForm.elements.namedItem('bedDrawer_0_sliderHardwareId').value === 'bed-slider';
    const bedEditorVisible = !editorForm.querySelector('[data-section="bed"]').hidden &&
      editorForm.querySelector('[data-section="layout"]').hidden &&
      !editorForm.querySelector('[data-editor-field="frontMaterialId"]').hidden;
    editorDialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    editorDialog.close();
    await new Promise(resolve => setTimeout(resolve, 50));
    try {
      window.confirm = () => true;
      addElementButton.disabled = false;
      addElementButton.click();
    } finally {
      window.confirm = originalConfirm;
    }
    const bedDraftRestored = editorForm.elements.namedItem('bedDrawerCount').value === '1' &&
      editorForm.elements.namedItem('bedDrawer_0_sliderHardwareId').value === 'bed-slider' &&
      editorForm.elements.namedItem('bedDimensionMode').value === 'mattress';
    editorForm.requestSubmit();
    const bedSaveErrors = document.getElementById('elementEditorErrors').textContent;
    const savedBed = db.elements.find(item => item.name === 'Test krevet');
    if (!editorDialog.open) document.getElementById('editElement').click();
    const reopenedBed = !!savedBed && editorDialog.open &&
      editorForm.elements.namedItem('type').value === 'Krevet' &&
      editorForm.elements.namedItem('bedDrawer_0_sliderHardwareId').value === 'bed-slider' &&
      editorForm.elements.namedItem('bedCenterFoot_0_z').value === '1500';
    if (editorDialog.open) document.getElementById('cancel').click();
    editorChecks.push(
      { label: 'Krevet: dimenzije dušeka preračunavaju ram', passed: mattressModeWorks },
      { label: 'Krevet: editor prikazuje konstrukciju i materijale fioke', passed: bedEditorVisible },
      { label: 'Krevet: promene vođenja čuvaju klizač i novi red ima pristupačne oznake',
        passed: bedHiddenValuesKept && drawerLabelWorks },
      { label: 'Kontrola razvlačenja stola nije vidljiva kada je skrivena',
        passed: (() => { const label = document.getElementById('diningExpandedLabel'), old = label.hidden;
          label.hidden = true; const hidden = getComputedStyle(label).display === 'none';
          label.hidden = false; const visible = getComputedStyle(label).display !== 'none';
          label.hidden = old; return hidden && visible; })() },
      { label: 'Krevet: nacrt vraća fioku i izabrani klizač', passed: bedDraftRestored },
      { label: 'Krevet: čuvanje i ponovno otvaranje čuvaju mere i fioku',
        passed: reopenedBed && savedBed?.width === 1646 && savedBed?.depth === 2056 && savedBed.bed.drawers.length === 1,
        error: savedBed ? undefined : bedSaveErrors }
    );
    results.push({ name: 'Editor elemenata', assertions: editorChecks });
    runDiningTableGeometryFixtures();
    runBedGeometryFixtures();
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
