(function () {
  const dialog = $('#dialog');
  const form = $('#form');
  const editorSummary = $('#elementEditorSummary');
  const draftStatus = $('#elementEditorDraftStatus');
  const errorsBox = $('#elementEditorErrors');
  const editorCanvas = $('#elementEditorCanvas');
  const originalRenderFieldConfigurator = renderFieldConfigurator;
  const draftPrefix = 'fbp-element-editor-draft-v1:';
  let editorSeed = {};
  let editorMemory = [];
  let editorDraftKey = '';
  let previewMode = 'interior';
  let submitAttempted = false;
  let restoringDraft = false;
  let lastWidthMode = 'equal';
  let widthModeTransitionCaptured = false;
  let skipWidthsForNextRender = false;
  let draftTimer = 0;

  function cloneFieldConfigs(configs) {
    return Array.isArray(configs) ? configs.map(config => ({ ...config })) : [];
  }

  function lowerKitchenMinimumHeight() {
    return LOWER_KITCHEN_FEET_HEIGHT + LOWER_KITCHEN_WORKTOP_THICKNESS + lowerKitchenCarcassHeight({ height: 0 });
  }

  function captureFieldConfigs(includeWidths) {
    if (restoringDraft) return;
    const cards = form.querySelectorAll('#fieldConfigContainer .field-card');
    cards.forEach((card, index) => {
      const config = { ...(editorMemory[index] || {}) };
      card.querySelectorAll('[name]').forEach(control => {
        const match = control.name.match(new RegExp(`^field_${index}_(.+)$`));
        if (!match) return;
        const key = match[1];
        if (key === 'width' && !includeWidths) return;
        const drawerMaterial = key.match(/^drawerFrontMaterialId_(\d+)$/);
        if (drawerMaterial) {
          const ids = Array.isArray(config.drawerFrontMaterialIds) ? config.drawerFrontMaterialIds.slice() : [];
          ids[+drawerMaterial[1]] = control.value;
          config.drawerFrontMaterialIds = ids;
        } else if (key === 'rod') {
          config.rod = control.value === '1';
        } else if (control.type === 'checkbox') {
          config[key] = control.checked;
        } else if (control.type === 'number') {
          config[key] = control.value === '' ? 0 : +control.value;
        } else {
          config[key] = control.value;
        }
      });
      editorMemory[index] = config;
    });
  }

  renderFieldConfigurator = function (seed = {}) {
    if (!dialog.classList.contains('element-editor-open')) return originalRenderFieldConfigurator(seed);
    if (!restoringDraft) captureFieldConfigs(form.elements.fieldWidthMode.value === 'manual' && !skipWidthsForNextRender);
    const values = {
      type: form.elements.type.value,
      width: +form.elements.width.value || 1200,
      height: +form.elements.height.value || 800,
      depth: +form.elements.depth.value || 500,
      partitions: +form.elements.partitions.value || 0,
      shelves: +form.elements.shelves.value || 0,
      fieldWidthMode: form.elements.fieldWidthMode.value,
      corpusMaterialId: form.elements.corpusMaterialId.value,
      doorType: form.elements.doorType.value
    };
    editorSeed = { ...seed, ...values, depthIncludesOverlay: editorSeed.depthIncludesOverlay, fieldConfigs: editorMemory };
    const result = originalRenderFieldConfigurator(editorSeed);
    lastWidthMode = values.fieldWidthMode;
    skipWidthsForNextRender = false;
    refreshConditionalFields();
    return result;
  };

  function fieldContainer(template, name) {
    const nodes = template.content.querySelectorAll('.field');
    const node = Array.from(nodes).find(item => item.querySelector('[name]')?.name === name);
    if (!node) return '';
    const wrapper = document.createElement('div');
    wrapper.className = 'element-editor-field';
    wrapper.dataset.editorField = name;
    wrapper.appendChild(node);
    return wrapper.outerHTML;
  }

  function sectionMarkup(id, title, content, open) {
    return `<details class="element-editor-section" data-section="${id}" ${open ? 'open' : ''}><summary>${title}</summary><div class="element-editor-section-content">${content}</div></details>`;
  }

  function elementEditorMarkup(seed) {
    const template = document.createElement('template');
    template.innerHTML = elementForm(seed);
    const typeSelect = template.content.querySelector('[name="type"]');
    typeSelect.insertAdjacentHTML('beforeend', `<option value="Radni sto" ${seed.type === 'Radni sto' ? 'selected' : ''}>Radni sto</option>`);
    typeSelect.insertAdjacentHTML('beforeend', `<option value="Noćni ormarić" ${seed.type === 'Noćni ormarić' ? 'selected' : ''}>Noćni ormarić</option>`);
    typeSelect.insertAdjacentHTML('beforeend', `<option value="TV komoda" ${seed.type === 'TV komoda' ? 'selected' : ''}>TV komoda</option>`);
    typeSelect.insertAdjacentHTML('beforeend', `<option value="Cipelarnik" ${seed.type === 'Cipelarnik' ? 'selected' : ''}>Cipelarnik</option>`);
    typeSelect.insertAdjacentHTML('beforeend', `<option value="Biblioteka / poličar" ${seed.type === 'Biblioteka / poličar' ? 'selected' : ''}>Biblioteka / poličar</option>`);
    typeSelect.insertAdjacentHTML('beforeend', `<option value="Trpezarijski sto" ${seed.type === 'Trpezarijski sto' ? 'selected' : ''}>Trpezarijski sto</option>`);
    typeSelect.insertAdjacentHTML('beforeend', `<option value="Krevet" ${seed.type === 'Krevet' ? 'selected' : ''}>Krevet</option>`);
    const basics = ['type', 'name'].map(name => fieldContainer(template, name)).join('');
    const dimensions = ['width', 'height', 'depth'].map(name => fieldContainer(template, name)).join('') +
      '<div class="element-editor-field" data-editor-field="lowerKitchenDimensions"><div class="kitchen-config-note"><strong>Konstrukcija donje kuhinje</strong><span data-editor-field="lowerKitchenDimensionsText"></span></div></div>' +
      '<div class="element-editor-field" data-editor-field="upperKitchenDimensions"><div class="kitchen-config-note"><strong>Zidno kačenje gornjeg elementa</strong><span data-editor-field="upperKitchenDimensionsText"></span></div></div>';
    const layout = ['shelves', 'partitions', 'fieldWidthMode'].map(name => fieldContainer(template, name)).join('');
    const materials = ['corpusMaterialId', 'frontMaterialId', 'backMaterialId'].map(name => fieldContainer(template, name)).join('');
    const doorType = fieldContainer(template, 'doorType');
    const legacy = ['doors', 'drawers'].map(name => fieldContainer(template, name)).join('');
    const config = template.content.querySelector('#fieldConfigContainer');
    const configWrapper = document.createElement('div');
    configWrapper.className = 'element-editor-field';
    configWrapper.dataset.editorField = 'fieldConfigContainer';
    if (config) configWrapper.appendChild(config);
    const doorTypeSection = sectionMarkup(
      'fronts',
      'Vrata garderobera',
      `<div class="unified-note" data-editor-field="doorTypeNote">Tip konstrukcije utiče na zazore pri proračunu. Raspored vrata i spoljnih fioka određuje se zasebno u svakom polju.</div>${doorType}`,
      true
    );
    const sections = [
      sectionMarkup('identity', 'Osnovno', basics, true),
      sectionMarkup('dimensions', 'Dimenzije', dimensions, true),
      sectionMarkup('layout', 'Unutrašnja organizacija', layout + configWrapper.outerHTML, true),
      sectionMarkup('desk', 'Raspored radnog stola', deskEditorMarkup(seed), true),
      sectionMarkup('bedside', 'Raspored noćnog ormarića', bedsideEditorMarkup(seed), true),
      sectionMarkup('tv', 'Raspored TV komode', tvEditorMarkup(seed), true),
      sectionMarkup('shoe', 'Raspored cipelarnika', shoeEditorMarkup(seed), true),
      sectionMarkup('bookcase', 'Raspored biblioteke / poličara', bookcaseEditorMarkup(seed), true),
      sectionMarkup('dining', 'Konstrukcija trpezarijskog stola', diningTableEditorMarkup(seed), true),
      sectionMarkup('bed', 'Konstrukcija kreveta', bedEditorMarkup(seed), true),
      doorTypeSection,
      sectionMarkup('mounting', 'Kote montaže i bušenja', technicalMountingPointsMarkup(seed.mountingPoints), false),
      sectionMarkup('materials', 'Materijali', materials, true),
      sectionMarkup('legacy', 'Dodatna podešavanja', legacy, false)
    ];
    const sectionTemplate = document.createElement('template');
    sectionTemplate.innerHTML = sections.join('');
    const constraints = sectionTemplate.content;
    [['width', '1'], ['height', '1'], ['depth', '1'], ['shelves', '0'], ['partitions', '0'], ['doors', '0'], ['drawers', '0']].forEach(([name, min]) => {
      const input = constraints.querySelector(`[name="${name}"]`);
      if (input) input.min = min;
    });
    const partitions = constraints.querySelector('[name="partitions"]');
    if (partitions) partitions.max = '20';
    return sectionTemplate.innerHTML;
  }

  function editorDraftKeyFor(project, element) {
    return `${draftPrefix}${encodeURIComponent(project || 'none')}:${encodeURIComponent(element || 'new')}`;
  }

  function loadDraft(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return { found: false };
      const draft = JSON.parse(raw);
      if (!draft || draft.version !== 1 || !draft.values || typeof draft.values !== 'object') {
        return { found: true, error: 'Sačuvani nacrt nije ispravnog formata.' };
      }
      return { found: true, draft };
    } catch (error) {
      return { found: true, error: `Nacrt nije moguće pročitati: ${error.message}` };
    }
  }

  function removeDraft(key) {
    try {
      localStorage.removeItem(key);
      return '';
    } catch (error) {
      return `Nacrt nije moguće ukloniti: ${error.message}`;
    }
  }

  function setDraftStatus(message, isError) {
    draftStatus.textContent = message;
    draftStatus.classList.toggle('error', !!isError);
  }

  function currentFormValues() {
    return Object.fromEntries(new FormData(form));
  }

  function saveDraftNow() {
    if (!editorDraftKey || !dialog.classList.contains('element-editor-open')) return;
    captureFieldConfigs(form.elements.fieldWidthMode.value === 'manual');
    try {
      localStorage.setItem(editorDraftKey, JSON.stringify({
        version: 1,
        savedAt: new Date().toISOString(),
        values: currentFormValues(),
        fieldConfigs: editorMemory
      }));
      setDraftStatus('Nacrt se čuva automatski.', false);
    } catch (error) {
      setDraftStatus(`Automatsko čuvanje nije uspelo: ${error.message}`, true);
    }
  }

  function queueDraftSave() {
    window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(saveDraftNow, 350);
  }

  function setControlValue(name, value) {
    const control = form.elements.namedItem(name);
    if (!control || !('value' in control)) return;
    control.value = value;
  }

  function focusField(name) {
    const control = form.elements.namedItem(name);
    if (!control || typeof control.focus !== 'function') return;
    const section = control.closest('details');
    if (section) section.open = true;
    control.focus({ preventScroll: true });
    control.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function showEditorErrors(errors) {
    errorsBox.replaceChildren();
    if (!errors.length) {
      errorsBox.hidden = true;
      return;
    }
    const intro = document.createElement('strong');
    intro.textContent = 'Proverite sledeća polja:';
    const list = document.createElement('ul');
    errors.forEach(error => {
      const item = document.createElement('li');
      const link = document.createElement('button');
      link.type = 'button';
      link.textContent = error.message;
      link.addEventListener('click', () => focusField(error.field));
      item.appendChild(link);
      list.appendChild(item);
    });
    errorsBox.append(intro, list);
    errorsBox.hidden = false;
  }

  function hasCurrentFieldWidths() {
    const count = (+form.elements.partitions.value || 0) + 1;
    return Array.from({ length: count }, (_, index) => form.elements.namedItem(`field_${index}_width`)).every(Boolean);
  }

  function validateEditorForm() {
    const errors = [];
    const add = (field, message) => errors.push({ field, message });
    const value = name => form.elements.namedItem(name)?.value ?? '';
    const number = name => Number(value(name));
    const integer = (name, min, max) => {
      const parsed = number(name);
      return Number.isInteger(parsed) && parsed >= min && (max === undefined || parsed <= max);
    };
    const type = value('type');
    const name = value('name').trim();
    if (!name) add('name', 'Unesite naziv elementa.');
    if (!['Garderober', 'Komoda', 'Donji kuhinjski', 'Gornji kuhinjski', 'Radni sto', 'Noćni ormarić', 'TV komoda', 'Cipelarnik', 'Biblioteka / poličar', 'Trpezarijski sto', 'Krevet'].includes(type)) add('type', 'Izaberite tip elementa.');
    ['width', 'height', 'depth'].forEach(field => {
      if (!Number.isFinite(number(field)) || number(field) <= 0) add(field, 'Dimenzija mora biti pozitivan broj.');
    });
    if (type === 'Donji kuhinjski' && Number.isFinite(number('height')) && number('height') > 0 && number('height') < lowerKitchenMinimumHeight()) {
      add('height', `Ukupna visina donjeg elementa mora biti najmanje ${lowerKitchenMinimumHeight()} mm.`);
    }
    if (!integer('mountingPointCount', 0, 100)) add('mountingPointCount', 'Broj tačaka montaže mora biti ceo broj od 0 do 100.');
    const formValues = Object.fromEntries(new FormData(form));
    const mountingPoints = technicalMountingPointsFromValues(formValues);
    const bedDraftForPoints = type === 'Krevet' ? normalized(formValues, editorSeed) : null;
    const bedOutline = bedDraftForPoints && !bedValidation(bedDraftForPoints).length ? bedModel(bedDraftForPoints) : null;
    mountingPoints.forEach((point, index) => {
      const field = key => `mountingPoint_${index}_${key}`;
      const hasData = !!(point.hardwareId || point.component || point.x !== null || point.y !== null ||
        point.diameter !== null || point.depth !== null);
      if (!hasData) return;
      if (point.hardwareId && !hardwareById(point.hardwareId)) add(field('hardwareId'), 'Izabrani artikal okova ne postoji u biblioteci.');
      if (!point.hardwareId && !point.component) add(field('component'), 'Izaberite artikal okova ili unesite naziv komponente.');
      if (!['front', 'side', 'top'].includes(point.view)) add(field('view'), 'Izaberite prednji, bočni ili pogled odozgo.');
      const maxX = bedOutline ? (point.view === 'side' ? bedOutline.overallLength : bedOutline.overallWidth) :
        point.view === 'side' ? number('depth') : number('width');
      const maxY = bedOutline ? (point.view === 'top' ? bedOutline.overallLength : bedOutline.overallHeight) :
        point.view === 'top' ? number('depth') : number('height');
      if (point.x === null || point.x < 0 || point.x > maxX) add(field('x'), 'X koordinata mora biti unutar dimenzije izabranog pogleda.');
      if (point.y === null || point.y < 0 || point.y > maxY) add(field('y'), 'Y koordinata mora biti unutar dimenzije izabranog pogleda.');
      const dimensions = technicalPointResolvedDimensions(point);
      if (!Number.isFinite(dimensions.diameter) || dimensions.diameter <= 0) add(field('diameter'), 'Unesite prečnik rupe ili povežite artikal sa definisanim prečnikom.');
      if (!Number.isFinite(dimensions.depth) || dimensions.depth <= 0) add(field('depth'), 'Unesite dubinu rupe ili povežite artikal sa definisanom dubinom.');
    });
    if (!integer('partitions', 0, 20)) add('partitions', 'Broj vertikalnih pregrada mora biti ceo broj od 0 do 20.');
    if (!integer('shelves', 0, 100)) add('shelves', 'Podrazumevani broj polica mora biti ceo broj od 0 do 100.');
    if (type === 'Radni sto') {
      const desk = normalized(formValues, editorSeed);
      if (desk) errors.push(...deskValidation(desk));
      return errors;
    }
    if (type === 'Noćni ormarić') {
      const bedside = normalized(formValues, editorSeed);
      if (bedside) errors.push(...bedsideValidation(bedside));
      return errors;
    }
    if (type === 'TV komoda') {
      const tv = normalized(formValues, editorSeed);
      if (tv) errors.push(...tvValidation(tv));
      return errors;
    }
    if (type === 'Cipelarnik') {
      const shoe = normalized(formValues, editorSeed);
      if (shoe) errors.push(...shoeValidation(shoe));
      return errors;
    }
    if (type === 'Biblioteka / poličar') {
      const bookcase = normalized(formValues, editorSeed);
      if (bookcase) errors.push(...bookcaseValidation(bookcase));
      return errors;
    }
    if (type === 'Trpezarijski sto') {
      const table = normalized(formValues, editorSeed);
      if (table) errors.push(...diningTableValidation(table));
      return errors;
    }
    if (type === 'Krevet') {
      const bed = normalized(formValues, editorSeed);
      if (bed) errors.push(...bedValidation(bed));
      return errors;
    }
    if (!supportsUnifiedFields(type)) return errors;

    const corpusId = value('corpusMaterialId');
    if (!db.materials.some(item => item.id === corpusId)) add('corpusMaterialId', 'Izaberite postojeći materijal korpusa.');
    if (!db.materials.some(item => item.id === value('frontMaterialId'))) add('frontMaterialId', 'Izaberite postojeći materijal fronta.');
    if (!db.materials.some(item => item.id === value('backMaterialId'))) add('backMaterialId', 'Izaberite postojeći materijal leđa.');

    const partitionCount = integer('partitions', 0, 20) ? number('partitions') : 0;
    const fieldCount = partitionCount + 1;
    const thickness = +(material(corpusId)?.thickness || 18);
    const insideWidth = number('width') - 2 * thickness - partitionCount * thickness;
    let fieldWidthSum = 0;
    for (let index = 0; index < fieldCount; index++) {
      const widthName = `field_${index}_width`;
      const width = number(widthName);
      if (!Number.isFinite(width) || width < 100) add(widthName, `Širina polja ${index + 1} mora biti najmanje 100 mm.`);
      fieldWidthSum += width;
      const shelvesName = `field_${index}_shelves`;
      if (!integer(shelvesName, 0, 20)) add(shelvesName, `Broj polica u polju ${index + 1} mora biti ceo broj od 0 do 20.`);
      const drawersName = `field_${index}_drawers`;
      if (!integer(drawersName, 0, 8)) add(drawersName, `Broj fioka u polju ${index + 1} mora biti ceo broj od 0 do 8.`);
      if (type === 'Garderober' && value(`field_${index}_rod`) === '1' && number(`field_${index}_rodHeight`) < 200) {
        add(`field_${index}_rodHeight`, `Visina šipke u polju ${index + 1} mora biti najmanje 200 mm.`);
      }
    }
    if (insideWidth <= 0) add('width', 'Unutrašnja širina mora biti veća od nule.');
    if (value('fieldWidthMode') === 'manual' && Math.abs(fieldWidthSum - insideWidth) > 1) {
      add('field_0_width', `Zbir širina polja mora biti ${insideWidth.toFixed(1)} mm (trenutno ${fieldWidthSum.toFixed(1)} mm).`);
    } else {
      const totalDepthElement = normalized(formValues, editorSeed);
      if (totalDepthElement) errors.push(...totalDepthValidation(totalDepthElement));
    }
    return errors;
  }

  function setCardControlVisibility(control, visible) {
    if (!control) return;
    control.hidden = !visible;
    const label = control.previousElementSibling;
    if (label?.tagName === 'LABEL') label.hidden = !visible;
  }

  function refreshConditionalFields() {
    if (!dialog.classList.contains('element-editor-open')) return;
    const type = form.elements.type.value;
    const supported = supportsUnifiedFields(type);
    const isDesk = type === 'Radni sto';
    const isBedside = type === 'Noćni ormarić';
    const isTv = type === 'TV komoda';
    const isShoe = type === 'Cipelarnik';
    const isBookcase = type === 'Biblioteka / poličar';
    const isDining = type === 'Trpezarijski sto';
    const isBed = type === 'Krevet';
    const config = form.querySelector('[data-editor-field="fieldConfigContainer"]');
    const legacy = form.querySelector('[data-section="legacy"]');
    const typeLabels = {
      'Garderober': {
        dimensions: 'Dimenzije garderobera',
        layout: 'Organizacija garderobera',
        config: 'Podešavanje polja garderobera',
        fronts: 'Vrata garderobera',
        note: 'Za svako polje garderobera podesite police, šipku, fioke i tip fronta.'
      },
      'Komoda': {
        dimensions: 'Dimenzije komode',
        layout: 'Raspored fioka i polica',
        config: 'Podešavanje polja komode',
        fronts: 'Vrata komode',
        note: 'Za svako polje komode podesite police, fioke, tip fronta i klizače.'
      },
      'Donji kuhinjski': {
        dimensions: 'Dimenzije donjeg kuhinjskog elementa',
        layout: 'Raspored korpusa i frontova',
        config: 'Podešavanje polja donje kuhinje',
        fronts: 'Frontovi donje kuhinje',
        note: 'Po polju podesite police, fioke i frontove; radna ploča i stopice obračunavaju se automatski.'
      },
      'Gornji kuhinjski': {
        dimensions: 'Dimenzije gornjeg kuhinjskog elementa',
        layout: 'Raspored gornjeg kuhinjskog elementa',
        config: 'Podešavanje polja gornje kuhinje',
        fronts: 'Frontovi gornje kuhinje',
        note: 'Za svako polje gornjeg kuhinjskog elementa podesite police i tip fronta.'
      }
    };
    const labels = typeLabels[type] || typeLabels.Garderober;
    dialog.dataset.elementType = type;
    const dimensionsTitle = form.querySelector('[data-section="dimensions"] > summary');
    const layoutTitle = form.querySelector('[data-section="layout"] > summary');
    const frontsSection = form.querySelector('[data-section="fronts"]');
    const frontsTitle = frontsSection?.querySelector(':scope > summary');
    const doorTypeLabel = form.querySelector('[data-editor-field="doorType"] label');
    const lowerKitchen = type === 'Donji kuhinjski';
    const widthLabel = form.querySelector('[data-editor-field="width"] label');
    const heightLabel = form.querySelector('[data-editor-field="height"] label');
    const depthLabel = form.querySelector('[data-editor-field="depth"] label');
    const partitionsLabel = form.querySelector('[data-editor-field="partitions"] label');
    const lowerKitchenDimensions = form.querySelector('[data-editor-field="lowerKitchenDimensions"]');
    const lowerKitchenDimensionsText = form.querySelector('[data-editor-field="lowerKitchenDimensionsText"]');
    const upperKitchenDimensions = form.querySelector('[data-editor-field="upperKitchenDimensions"]');
    const upperKitchenDimensionsText = form.querySelector('[data-editor-field="upperKitchenDimensionsText"]');
    const upperKitchen = type === 'Gornji kuhinjski';
    if (dimensionsTitle) dimensionsTitle.textContent = labels.dimensions;
    if (isDesk && dimensionsTitle) dimensionsTitle.textContent = 'Dimenzije radnog stola';
    if (isBedside && dimensionsTitle) dimensionsTitle.textContent = 'Dimenzije noćnog ormarića';
    if (isTv && dimensionsTitle) dimensionsTitle.textContent = 'Dimenzije TV komode';
    if (isShoe && dimensionsTitle) dimensionsTitle.textContent = 'Dimenzije cipelarnika';
    if (isBookcase && dimensionsTitle) dimensionsTitle.textContent = 'Dimenzije biblioteke / poličara';
    if (isDining && dimensionsTitle) dimensionsTitle.textContent = 'Dimenzije trpezarijskog stola';
    if (isBed && dimensionsTitle) dimensionsTitle.textContent = 'Dimenzije rama kreveta';
    if (layoutTitle) layoutTitle.textContent = labels.layout;
    if (frontsTitle) frontsTitle.textContent = labels.fronts;
    if (frontsSection) frontsSection.hidden = type !== 'Garderober';
    if (doorTypeLabel) doorTypeLabel.textContent = 'Konstrukcija vrata';
    if (widthLabel) widthLabel.textContent = isDining ? 'Dužina sklopljenog stola (mm)' : lowerKitchen ? 'Širina korpusa i radne ploče (mm)' : 'Širina (mm)';
    if (heightLabel) heightLabel.textContent = isDining ? 'Ukupna visina do vrha ploče (mm)' : lowerKitchen ? 'Ukupna visina sa stopicama i pločom (mm)' : 'Visina (mm)';
    if (depthLabel) depthLabel.textContent = lowerKitchen && !editorSeed.depthIncludesOverlay ? 'Dubina korpusa (mm)' : editorSeed.depthIncludesOverlay || isTv || isShoe || isBookcase ? 'Ukupna dubina (mm)' : 'Dubina (mm)';
    if (isBed) {
      if (widthLabel) widthLabel.textContent = 'Spoljna širina rama (mm)';
      if (heightLabel) heightLabel.textContent = 'Visina rama od poda (mm)';
      if (depthLabel) depthLabel.textContent = 'Spoljna dužina rama (mm)';
    }
    if (partitionsLabel) partitionsLabel.textContent = lowerKitchen ? 'Vertikalne pregrade (utiču na stopice)' : 'Vertikalne pregrade';
    if (lowerKitchenDimensions) lowerKitchenDimensions.hidden = !lowerKitchen;
    if (lowerKitchenDimensionsText && lowerKitchen) {
      const height = +form.elements.height.value || 0;
      const depth = +form.elements.depth.value || 0;
      const partitions = +form.elements.partitions.value || 0;
      const carcassHeight = lowerKitchenCarcassHeight({ height });
      const feetCount = lowerKitchenFeetCount({ partitions });
      const depthNote = editorSeed.depthIncludesOverlay
        ? 'Uneta dubina uključuje preklopni front; radna ploča je 40 mm dublja od korpusa.'
        : `Radna ploča: ${depth} mm korpusa + 40 mm = ${depth + 40} mm.`;
      lowerKitchenDimensionsText.textContent = `Završna visina ${height} mm = 100 mm stopice + ${carcassHeight} mm korpus + 37 mm radna ploča. ${depthNote} Stopice: 4 + 2 × ${partitions} pregrada = ${feetCount} kom.`;
    }
    if (upperKitchenDimensions) upperKitchenDimensions.hidden = !upperKitchen;
    if (upperKitchenDimensionsText && upperKitchen) {
      const width = +form.elements.width.value || 0;
      const thickness = +(material(form.elements.corpusMaterialId.value)?.thickness || 18);
      upperKitchenDimensionsText.textContent = `Unete dimenzije su spoljne mere korpusa (${width} × ${+form.elements.height.value || 0} × ${+form.elements.depth.value || 0} mm). Zidni veznik: ${width} - 2 × ${thickness} mm stranice = ${width - 2 * thickness} × 100 mm. Gornji element nema radnu ploču ni stopice.`;
    }
    if (form.elements.height) form.elements.height.min = lowerKitchen ? String(lowerKitchenMinimumHeight()) : '1';
    const defaultShelvesLabel = form.querySelector('[data-editor-field="shelves"] label');
    if (defaultShelvesLabel) defaultShelvesLabel.textContent = type === 'Komoda' ? 'Podrazumevane police po polju' : 'Podrazumevane police';
    if (config) config.hidden = !supported;
    if (legacy) legacy.hidden = supported || isDesk || isBedside || isTv || isShoe || isBookcase || isDining || isBed;
    const layoutSection = form.querySelector('[data-section="layout"]');
    const deskSection = form.querySelector('[data-section="desk"]');
    const bedsideSection = form.querySelector('[data-section="bedside"]');
    const tvSection = form.querySelector('[data-section="tv"]');
    const shoeSection = form.querySelector('[data-section="shoe"]');
    const bookcaseSection = form.querySelector('[data-section="bookcase"]');
    const diningSection = form.querySelector('[data-section="dining"]');
    const bedSection = form.querySelector('[data-section="bed"]');
    if (layoutSection) layoutSection.hidden = isDesk || isBedside || isTv || isShoe || isBookcase || isDining || isBed;
    if (deskSection) deskSection.hidden = !isDesk;
    if (bedsideSection) bedsideSection.hidden = !isBedside;
    if (tvSection) tvSection.hidden = !isTv;
    if (shoeSection) shoeSection.hidden = !isShoe;
    if (bookcaseSection) bookcaseSection.hidden = !isBookcase;
    if (diningSection) diningSection.hidden = !isDining;
    if (bedSection) bedSection.hidden = !isBed;
    const dining = diningTableSettings(Object.fromEntries(new FormData(form)), editorSeed);
    diningSection?.querySelectorAll('[data-dining-mode]').forEach(field => {
      const mode = field.dataset.diningMode;
      field.hidden = mode === 'wood' ? dining.edge !== 'wood' :
        mode === 'extendable' ? dining.extension !== 'extendable' :
        mode === 'rails' ? dining.extension !== 'extendable' || dining.support !== 'rails' :
        mode === 'hardware' ? dining.extension !== 'extendable' || dining.support !== 'hardware' :
        mode === 'leg-depth' ? !['lshape', 'purchased'].includes(dining.legs) :
        mode === 'layered' ? dining.legs !== 'layered' :
        mode === 'purchased' ? dining.legs !== 'purchased' : false;
    });
    for (const name of ['frontMaterialId', 'backMaterialId']) {
      const field = form.querySelector(`[data-editor-field="${name}"]`);
      if (field) field.hidden = isDining || (isBed && Number(form.elements.namedItem('bedDrawerCount')?.value) === 0);
    }
    const corpusLabel = form.querySelector('[data-editor-field="corpusMaterialId"] label');
    if (corpusLabel) corpusLabel.textContent = isDining ? 'Materijal ploče, nogu i veznika' : isBed ? 'Materijal rama, nosača i stranica fioka' : 'Korpus materijal';
    const frontLabel = form.querySelector('[data-editor-field="frontMaterialId"] label');
    const backLabel = form.querySelector('[data-editor-field="backMaterialId"] label');
    if (frontLabel) frontLabel.textContent = isBed ? 'Materijal frontova fioka' : 'Front materijal';
    if (backLabel) backLabel.textContent = isBed ? 'Materijal dna fioka' : 'Leđa materijal';
    const bed = bedSettingsFromValues(Object.fromEntries(new FormData(form)), editorSeed);
    const mattressMode = isBed && bed.dimensionMode === 'mattress';
    form.elements.width.readOnly = mattressMode;
    form.elements.depth.readOnly = mattressMode;
    if (mattressMode) {
      const thickness = Number(material(form.elements.corpusMaterialId.value)?.thickness);
      const valid = [bed.mattressWidth, bed.mattressLength, thickness].every(v => Number.isFinite(v) && v > 0) &&
        [bed.sideGap, bed.endGap].every(v => Number.isFinite(v) && v >= 0);
      form.elements.width.value = valid ? bedDisplay(bed.mattressWidth + 2 * (thickness + bed.sideGap)) : '';
      form.elements.depth.value = valid ? bedDisplay(bed.mattressLength + 2 * (thickness + bed.endGap)) : '';
    }
    bedSection?.querySelectorAll('[data-bed-mode]').forEach(field => {
      const mode = field.dataset.bedMode;
      field.hidden = mode === 'mattress' ? !mattressMode :
        mode === 'headboard' ? bed.headboard !== 'panel' :
        mode === 'base-material' ? bed.baseType === 'purchased' :
        mode === 'purchased' ? bed.baseType !== 'purchased' :
        mode === 'panels' ? bed.baseType !== 'panels' :
        mode === 'slats' ? bed.baseType !== 'slats' :
        mode === 'feet' ? bed.support !== 'feet' : false;
    });
    bed.drawers.forEach((drawer, i) => {
      const casterCount = form.elements.namedItem(`bedDrawer_${i}_casterCount`);
      const clearance = form.elements.namedItem(`bedDrawer_${i}_clearance`);
      const slider = form.elements.namedItem(`bedDrawer_${i}_sliderHardwareId`);
      const caster = form.elements.namedItem(`bedDrawer_${i}_casterHardwareId`);
      if (casterCount?.parentElement) casterCount.parentElement.hidden = drawer.guide !== 'casters';
      if (clearance?.parentElement) clearance.parentElement.hidden = drawer.guide !== 'slides';
      if (slider?.parentElement) slider.parentElement.hidden = drawer.guide !== 'slides';
      if (caster?.parentElement) caster.parentElement.hidden = drawer.guide !== 'casters';
    });
    const bedSummary = bedSection?.querySelector('[data-bed-summary]');
    if (bedSummary && isBed) {
      const current = normalized(Object.fromEntries(new FormData(form)), editorSeed);
      if (current && !bedValidation(current).length) {
        const model = bedModel(current);
        const d = bedDimensions({ mode: 'frame', width: current.width, length: current.depth,
          thickness: Number(material(current.corpusMaterialId).thickness), sideGap: bed.sideGap,
          endGap: bed.endGap, headboardThickness: bed.headboard === 'panel' ? Number(material(current.corpusMaterialId).thickness) : 0 });
        bedSummary.textContent = `Dušek: ${bedDisplay(d.mattressWidth)} × ${bedDisplay(d.mattressLength)} mm. Ram: ${bedDisplay(current.width)} × ${bedDisplay(current.depth)} mm; donja ivica čeone stranice kod nogu: ${bedDisplay(model.footBottom)} mm od poda. Ukupno sa uzglavljem i frontovima: ${model.overallWidth} × ${model.overallLength} × ${model.overallHeight} mm.`;
      } else bedSummary.textContent = 'Dopunite ispravne podatke za izračunavanje ukupnih mera.';
    }
    const tvSupport = form.elements.namedItem('tvSupport')?.value;
    tvSection?.querySelectorAll('[data-tv-support]').forEach(field => { field.hidden = !field.dataset.tvSupport.split(' ').includes(tvSupport); });
    const tvCount = Number(form.elements.namedItem('tvFieldCount')?.value);
    tvSection?.querySelectorAll('[data-tv-field]').forEach(field => { field.hidden = Number(field.dataset.tvField) >= tvCount; });
    const tvManual = form.elements.namedItem('tvWidthMode')?.value === 'manual';
    tvSection?.querySelectorAll('[data-tv-width]').forEach(field => { field.hidden = !tvManual; });
    const shoeCount = Number(form.elements.namedItem('shoeFieldCount')?.value);
    shoeSection?.querySelectorAll('[data-shoe-field]').forEach(field => {
      const index = Number(field.dataset.shoeField);
      field.hidden = index >= shoeCount;
      const mode = form.elements.namedItem(`shoeField${index}Mode`)?.value;
      field.querySelector('[data-shoe-door]').hidden = !['shelves', 'angled'].includes(mode);
    });
    const shoeManual = form.elements.namedItem('shoeWidthMode')?.value === 'manual';
    shoeSection?.querySelectorAll('[data-shoe-width]').forEach(field => { field.hidden = !shoeManual; });
    const shoeSummary = shoeSection?.querySelector('[data-shoe-summary]');
    if (shoeSummary && isShoe) {
      const shoeSettings = shoeSettingsFromValues(Object.fromEntries(new FormData(form)), editorSeed);
      shoeSummary.textContent = `Raspored frontova: ${shoeFrontSummary(shoeSettings.fields.slice(0, shoeCount || 0).map(field => ({ ...field, door: ['shelves', 'angled'].includes(field.mode) && field.door })))}.`;
    }
    const bookcaseCount = Number(form.elements.namedItem('bookcaseFieldCount')?.value);
    const bookcaseSettings = bookcaseSettingsFromValues(Object.fromEntries(new FormData(form)), editorSeed);
    let hasThickShelves = false, hasAdjustableShelves = false, hasDoors = false, hasDrawers = false;
    bookcaseSection?.querySelectorAll('[data-bookcase-field]').forEach(card => {
      const index = Number(card.dataset.bookcaseField), field = bookcaseSettings.fields[index];
      card.hidden = index >= bookcaseCount;
      const mode = field?.mode || 'open';
      card.querySelector('[data-bookcase-shelf-type]').hidden = mode === 'drawers';
      if (index >= bookcaseCount) return;
      hasThickShelves = hasThickShelves || (mode !== 'drawers' && field.shelfType === 'thick');
      hasAdjustableShelves = hasAdjustableShelves || (mode !== 'drawers' && field.shelfType === 'adjustable' && field.count > 0);
      hasDoors = hasDoors || mode === 'doors';
      hasDrawers = hasDrawers || mode === 'drawers';
    });
    const bookcaseManual = form.elements.namedItem('bookcaseWidthMode')?.value === 'manual';
    const bookcaseThickness = +(material(form.elements.corpusMaterialId.value)?.thickness || 18);
    const bookcaseInnerWidth = (+form.elements.width.value || 0) - (bookcaseCount + 1) * bookcaseThickness;
    bookcaseSection?.querySelectorAll('[data-bookcase-width]').forEach(wrapper => {
      wrapper.hidden = !bookcaseManual;
      const input = wrapper.querySelector('input');
      if (!input) return;
      input.readOnly = !bookcaseManual;
      if (!bookcaseManual && bookcaseCount > 0) input.value = (bookcaseInnerWidth / bookcaseCount).toFixed(1);
    });
    const shelfMaterial = bookcaseSection?.querySelector('[data-bookcase-shelf-material]');
    if (shelfMaterial) shelfMaterial.hidden = !hasThickShelves;
    for (const [name, visible] of [
      ['bookcaseSliderHardwareId', hasDrawers],
      ['bookcaseSlideLength', hasDrawers],
      ['bookcaseSlideClearance', hasDrawers],
      ['bookcaseHingeHardwareId', hasDoors],
      ['bookcaseHandleHardwareId', hasDoors || hasDrawers],
      ['bookcaseShelfSupportHardwareId', hasAdjustableShelves]
    ]) setCardControlVisibility(form.elements.namedItem(name)?.parentElement, visible);
    const bedsideMode = form.elements.namedItem('bedsideMode')?.value;
    bedsideSection?.querySelectorAll('[data-bedside-mode]').forEach(field => {
      field.hidden = !field.dataset.bedsideMode.split(' ').includes(bedsideMode);
    });
    const configHeading = config?.querySelector('.field-config h3');
    if (configHeading) configHeading.textContent = labels.config;
    const configNote = config?.querySelector('.unified-note');
    if (configNote) configNote.textContent = labels.note;
    form.querySelectorAll('#fieldConfigContainer .field-card').forEach(card => {
      const prefix = card.querySelector('[name]')?.name.match(/^field_(\d+)_/)?.[1];
      if (prefix === undefined) return;
      const get = suffix => form.elements.namedItem(`field_${prefix}_${suffix}`);
      const rod = get('rod')?.value === '1';
      const drawers = Math.max(0, +get('drawers')?.value || 0);
      const shelves = Math.max(0, +get('shelves')?.value || 0);
      const frontValue = get('frontMode')?.value || 'door_internal';
      const mode = frontMode(frontValue);
      const rodControl = get('rod');
      const rodHeight = get('rodHeight');
      if (rodControl?.parentElement) rodControl.parentElement.hidden = type !== 'Garderober';
      if (rodHeight?.parentElement) rodHeight.parentElement.hidden = type !== 'Garderober' || !rod;
      const shelfControl = get('shelves');
      const shelfLabel = shelfControl?.previousElementSibling;
      if (shelfLabel?.tagName === 'LABEL') shelfLabel.textContent = type === 'Komoda' ? 'Police u polju' : 'Police';
      setCardControlVisibility(get('hingeHardwareId'), mode.hasDoor);
      setCardControlVisibility(get('handleHardwareId'), mode.hasDoor || drawers > 0);
      setCardControlVisibility(get('shelfSupportHardwareId'), shelves > 0);
      setCardControlVisibility(get('rodHardwareId'), type === 'Garderober' && rod);
      const hardwareBox = Array.from(card.querySelectorAll('.article-select')).find(box => !box.closest('.slider-box'));
      if (hardwareBox) {
        hardwareBox.hidden = Array.from(hardwareBox.querySelectorAll('select')).every(control => control.hidden);
      }
      const sliderBox = card.querySelector('.slider-box');
      if (sliderBox) sliderBox.hidden = drawers === 0;
      const zone = get('drawerZoneHeight');
      if (zone?.parentElement) zone.parentElement.hidden = drawers === 0 || !mode.externalDrawers;
      const drawerFit = card.querySelector('.inset-drawer-box:not(.texture-continuity-box)');
      if (drawerFit) drawerFit.hidden = drawers === 0 || !mode.externalDrawers;
      const overrides = card.querySelector('.front-material-overrides');
      if (overrides) {
        const entries = overrides.querySelectorAll('.front-material-grid > div');
        entries.forEach((entry, index) => {
          entry.hidden = index === 0 ? !mode.hasDoor : !mode.externalDrawers || index > drawers;
        });
        overrides.hidden = !mode.hasDoor && (!mode.externalDrawers || drawers === 0);
      }
      const continuity = card.querySelector('.texture-continuity-box');
      if (continuity) continuity.hidden = !mode.hasDoor && (!mode.externalDrawers || drawers === 0);
      const liftBox = card.querySelector('.lift-door-box');
      if (liftBox) liftBox.hidden = type !== 'Gornji kuhinjski' || frontValue !== 'lift_up';
      const frontModeControl = get('frontMode');
      const liftOption = frontModeControl?.querySelector('option[value="lift_up"]');
      if (liftOption) liftOption.disabled = type !== 'Gornji kuhinjski';
      const divider = card.querySelector('.horizontal-divider-box');
      if (divider) divider.hidden = !needsHorizontalDivider({ frontMode: frontValue, drawers });
    });
  }

  function renderEditorPreview() {
    if (!dialog.classList.contains('element-editor-open')) return;
    if (form.elements.fieldWidthMode.value === 'equal' && hasCurrentFieldWidths()) updateFieldWidthSummary();
    const errors = validateEditorForm();
    const blockingErrors = errors.filter(error => error.field !== 'name');
    if (blockingErrors.length) {
      $('#elementEditorPartSummary').textContent = 'Unesite ispravne dimenzije i konfiguraciju za prikaz krojne liste.';
      $('#elementEditorSummaryText').textContent = `${form.elements.type.value} · dopunite obavezne podatke`;
      editorCanvas.getContext('2d').clearRect(0, 0, editorCanvas.width, editorCanvas.height);
      if (submitAttempted) showEditorErrors(errors);
      else errorsBox.hidden = true;
      return;
    }
    const draft = normalized(currentFormValues(), editorSeed);
    if (!draft) return;
    const parts = partsFor(draft);
    const totalQty = parts.reduce((sum, part) => sum + (+part.qty || 0), 0);
    $('#elementEditorSummaryText').textContent = `${draft.type} · ${draft.width} × ${draft.height} × ${draft.depth} mm`;
    $('#elementEditorPartSummary').textContent = `${parts.length} stavki krojne liste · ukupno ${totalQty} kom`;
    const context = editorCanvas.getContext('2d');
    context.clearRect(0, 0, editorCanvas.width, editorCanvas.height);
    const scale = Math.min((editorCanvas.width - 80) / draft.width, (editorCanvas.height - 90) / draft.height);
    const width = draft.width * scale;
    const height = draft.height * scale;
    const x = (editorCanvas.width - width) / 2;
    const y = Math.max(32, (editorCanvas.height - height) / 2);
    if (previewMode === 'front') drawFront(context, draft, x, y, width, height);
    else drawInterior(context, draft, x, y, width, height);
    if (submitAttempted) showEditorErrors(errors);
  }

  function setPreviewMode(mode) {
    previewMode = mode;
    document.querySelectorAll('[data-editor-preview]').forEach(button => {
      button.classList.toggle('active', button.dataset.editorPreview === mode);
    });
    renderEditorPreview();
  }

  function openElementEditor(title, seed, existing) {
    if (!existing) seed = { ...seed, depthIncludesOverlay: true };
    const key = editorDraftKeyFor(projectId, existing?.id);
    const loaded = loadDraft(key);
    let recoveredDraft = null;
    if (loaded.draft && window.confirm('Pronađen je automatski sačuvan nacrt ovog elementa. Da li želite da ga vratite?')) {
      recoveredDraft = loaded.draft;
    } else if (loaded.draft) {
      const error = removeDraft(key);
      if (error) window.alert(error);
    }

    editorDraftKey = key;
    editorMemory = cloneFieldConfigs(recoveredDraft?.fieldConfigs || seed.fieldConfigs);
    editorSeed = seed;
    previewMode = 'interior';
    submitAttempted = false;
    lastWidthMode = seed.fieldWidthMode || 'equal';
    dialog.classList.add('element-editor-open');
    editorSummary.hidden = false;
    let markupSeed = recoveredDraft && Object.prototype.hasOwnProperty.call(recoveredDraft.values, 'mountingPointCount')
      ? { ...seed, mountingPoints: technicalMountingPointsFromValues(recoveredDraft.values) }
      : seed;
    if (recoveredDraft && Object.prototype.hasOwnProperty.call(recoveredDraft.values, 'bedDrawerCount')) {
      markupSeed = { ...markupSeed, bed: bedSettingsFromValues(recoveredDraft.values, seed) };
    }
    showForm(title, elementEditorMarkup(markupSeed), data => {
      const errors = validateEditorForm();
      if (errors.length) {
        submitAttempted = true;
        showEditorErrors(errors);
        focusField(errors[0].field);
        return false;
      }
      const saved = existing
        ? normalized(data, existing)
        : normalized(data, { id: uid(), projectId, depthIncludesOverlay: true });
      if (!saved) {
        submitAttempted = true;
        showEditorErrors([{ field: 'field_0_width', message: 'Proverite zbir ručnih širina polja.' }]);
        return false;
      }
      if (existing) Object.assign(existing, saved);
      else db.elements.push(saved);
      elementId = saved.id;
      save();
      const draftError = removeDraft(editorDraftKey);
      if (draftError) window.alert(`Element je sačuvan. ${draftError}`);
      return true;
    }, () => {
      form.noValidate = true;
      initializeTechnicalMountingPointEditor(form);
      initializeBedEditor(form);
      errorsBox.hidden = true;
      setDraftStatus(loaded.error || 'Nacrt se čuva automatski.', !!loaded.error);
      const values = recoveredDraft?.values || {};
      if (recoveredDraft) {
        restoringDraft = true;
        ['type', 'width', 'height', 'depth', 'shelves', 'partitions', 'fieldWidthMode', 'corpusMaterialId', 'doorType'].forEach(name => {
          if (values[name] !== undefined) setControlValue(name, values[name]);
        });
      }
      renderFieldConfigurator(seed);
      if (recoveredDraft) {
        Object.entries(values).forEach(([name, value]) => {
          if (name.match(/^field_\d+_width$/) && form.elements.fieldWidthMode.value !== 'manual') return;
          setControlValue(name, value);
        });
        restoringDraft = false;
        captureFieldConfigs(form.elements.fieldWidthMode.value === 'manual');
      }
      form.elements.namedItem('bedDimensionMode').dataset.previousMode = form.elements.namedItem('bedDimensionMode').value;
      form.querySelectorAll('[name]').forEach(control => {
        if (!control.id) control.id = `element-editor-${control.name}`;
        const label = control.parentElement?.querySelector(':scope > label');
        if (label) label.htmlFor = control.id;
      });
      refreshConditionalFields();
      renderEditorPreview();
    });

    $('#cancel').onclick = () => {
      window.clearTimeout(draftTimer);
      const error = removeDraft(editorDraftKey);
      if (error) window.alert(error);
      dialog.close();
    };
    document.querySelectorAll('[data-editor-preview]').forEach(button => {
      button.onclick = () => setPreviewMode(button.dataset.editorPreview);
    });
  }

  form.addEventListener('input', event => {
    if (!dialog.classList.contains('element-editor-open')) return;
    if (event.target.name === 'bedDimensionMode') {
      const control = event.target;
      if (control.value === 'mattress' && control.dataset.previousMode === 'frame') {
        const t = Number(material(form.elements.corpusMaterialId.value)?.thickness);
        const s = bedSettingsFromValues(Object.fromEntries(new FormData(form)), editorSeed);
        try {
          const d = bedDimensions({ mode: 'frame', width: Number(form.elements.width.value), length: Number(form.elements.depth.value),
            thickness: t, sideGap: s.sideGap, endGap: s.endGap, headboardThickness: 0 });
          form.elements.namedItem('bedMattressWidth').value = bedDisplay(d.mattressWidth);
          form.elements.namedItem('bedMattressLength').value = bedDisplay(d.mattressLength);
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
          form.elements.namedItem('bedMattressWidth').value = '';
          form.elements.namedItem('bedMattressLength').value = '';
        }
      }
      control.dataset.previousMode = control.value;
    }
    if (event.target.name === 'fieldWidthMode') {
      if (lastWidthMode === 'manual' && form.elements.fieldWidthMode.value === 'equal') {
        captureFieldConfigs(true);
        widthModeTransitionCaptured = true;
      } else if (lastWidthMode === 'equal' && form.elements.fieldWidthMode.value === 'manual') {
        skipWidthsForNextRender = true;
      }
    }
    if (form.elements.fieldWidthMode.value === 'equal' && event.target.name !== 'partitions' && hasCurrentFieldWidths()) updateFieldWidthSummary();
    refreshConditionalFields();
    renderEditorPreview();
    queueDraftSave();
  });

  form.addEventListener('change', event => {
    if (!dialog.classList.contains('element-editor-open')) return;
    const name = event.target.name;
    const rerenderFields = ['type', 'partitions', 'fieldWidthMode', 'width', 'height', 'depth', 'corpusMaterialId', 'doorType'].includes(name);
    if (name === 'fieldWidthMode' && lastWidthMode === 'manual' && form.elements.fieldWidthMode.value === 'equal' && !widthModeTransitionCaptured) {
      captureFieldConfigs(true);
    }
    if (name === 'fieldWidthMode') widthModeTransitionCaptured = false;
    if (rerenderFields) renderFieldConfigurator(editorSeed);
    else captureFieldConfigs(form.elements.fieldWidthMode.value === 'manual');
    refreshConditionalFields();
    renderEditorPreview();
    queueDraftSave();
  });

  dialog.addEventListener('close', () => {
    dialog.classList.remove('element-editor-open');
    editorSummary.hidden = true;
    form.noValidate = false;
    submitAttempted = false;
  });

  dialog.addEventListener('cancel', () => {
    window.clearTimeout(draftTimer);
    saveDraftNow();
  });

  window.addEventListener('pagehide', () => {
    if (dialog.classList.contains('element-editor-open')) saveDraftNow();
  });

  $('#addElement').onclick = () => {
    if (!projectId) return alert('Prvo izaberite projekat.');
    if (!db.materials.length) return alert('Prvo dodajte materijale.');
    const seed = { type: 'Garderober', width: 1200, height: 2400, depth: 600, shelves: 5, partitions: 0, fieldWidthMode: 'equal' };
    openElementEditor('Dodaj element', seed, null);
  };

  $('#editElement').onclick = () => {
    const current = element();
    if (current) openElementEditor('Izmeni element', current, current);
  };
})();
