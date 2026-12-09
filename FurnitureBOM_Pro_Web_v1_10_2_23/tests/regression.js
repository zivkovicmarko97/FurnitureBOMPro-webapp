(async function () {
  const originalDb = db;
  const originalProjectId = projectId;
  const addElementButton = document.getElementById('addElement');
  const originalAddElementDisabled = addElementButton.disabled;
  const results = [];
  let editorTestDraftKey = '';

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

    const backupFixture = {
      projects: [{ id: 'archived', name: 'Arhiva', archived: true }],
      elements: [],
      materials: [{ id: 'decor', name: 'Dekor', hasTexture: true, textureDataUrl: 'data:image/png;base64,AA==' }],
      hardware: [{ id: 'hinge' }]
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
        { label: 'Čuva arhivirane projekte, teksture i podešavanja', passed: versionedBackup.data.projects[0].archived && versionedBackup.data.materials[0].textureDataUrl === backupFixture.materials[0].textureDataUrl && versionedBackup.uxPrefs.canvasZoom === 1.2 }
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
  } catch (error) {
    results.push({ name: 'Pokretanje fixture-a', assertions: [{ label: error.message, passed: false }] });
  } finally {
    const editorDialog = document.getElementById('dialog');
    if (editorDialog.open) editorDialog.close();
    if (editorTestDraftKey) localStorage.removeItem(editorTestDraftKey);
    db = originalDb;
    projectId = originalProjectId;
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
