'use strict';

function bedDisplay(value) {
  return Number(value.toFixed(3));
}

for (const [category, label] of [
  ['bed_foot', 'Nogica kreveta'],
  ['bed_caster', 'Točkić fioke kreveta'],
  ['bed_base', 'Gotova podnica kreveta']
]) {
  CATEGORY_LABELS[category] = label;
  const option = document.createElement('option');
  option.value = category;
  option.textContent = label;
  document.querySelector('#hardwareCategory').appendChild(option);
}

function bedSettingsFromValues(values, old = {}) {
  const previous = old.bed || {};
  const text = (name, fallback) => values[`bed${name}`] === undefined
    ? fallback : String(values[`bed${name}`]);
  const number = (name, fallback) => {
    const raw = values[`bed${name}`];
    return raw === undefined ? fallback : String(raw).trim() === '' ? NaN : Number(raw);
  };
  const rows = (name, keys, fallback) => {
    const rawCount = values[`bed${name}Count`];
    if (rawCount === undefined) return (Array.isArray(fallback) ? fallback : []).map(row => ({ ...row }));
    const count = Number(rawCount);
    if (!Number.isInteger(count) || count < 0 || count > 100) return [];
    return Array.from({ length: count }, (_, index) => {
      const row = {};
      for (const [key, isNumber] of keys) {
        const raw = values[`bed${name}_${index}_${key}`];
        row[key] = isNumber ? (raw === undefined || String(raw).trim() === '' ? NaN : Number(raw)) : String(raw ?? '');
      }
      return row;
    });
  };
  return {
    dimensionMode: text('DimensionMode', previous.dimensionMode || 'frame'),
    mattressWidth: number('MattressWidth', previous.mattressWidth ?? 1600),
    mattressLength: number('MattressLength', previous.mattressLength ?? 2000),
    sideGap: number('SideGap', previous.sideGap ?? 5),
    endGap: number('EndGap', previous.endGap ?? 10),
    join: text('Join', previous.join || 'sides'),
    headboard: text('Headboard', previous.headboard || 'none'),
    headboardHeight: number('HeadboardHeight', previous.headboardHeight ?? 900),
    baseType: text('BaseType', previous.baseType || 'panels'),
    baseMaterialId: text('BaseMaterialId', previous.baseMaterialId || old.corpusMaterialId || ''),
    baseHardwareId: text('BaseHardwareId', previous.baseHardwareId || ''),
    baseWidth: number('BaseWidth', previous.baseWidth ?? 1600),
    baseLength: number('BaseLength', previous.baseLength ?? 2000),
    baseThickness: number('BaseThickness', previous.baseThickness ?? 40),
    baseInset: number('BaseInset', previous.baseInset ?? 50),
    railWidth: number('RailWidth', previous.railWidth ?? 40),
    beamHeight: number('BeamHeight', previous.beamHeight ?? 150),
    panelCount: number('PanelCount', previous.panelCount ?? 2),
    slatCount: number('SlatCount', previous.slatCount ?? 20),
    slatWidth: number('SlatWidth', previous.slatWidth ?? 80),
    slatEndGap: number('SlatEndGap', previous.slatEndGap ?? 20),
    support: text('Support', previous.support || 'floor'),
    supportHeight: number('SupportHeight', previous.supportHeight ?? 240),
    footOpeningHeight: number('FootOpeningHeight', previous.footOpeningHeight ?? 0),
    frameFootWidth: number('FrameFootWidth', previous.frameFootWidth ?? 50),
    frameFootDepth: number('FrameFootDepth', previous.frameFootDepth ?? 50),
    frameFootHardwareId: text('FrameFootHardwareId', previous.frameFootHardwareId || ''),
    centerFootWidth: number('CenterFootWidth', previous.centerFootWidth ?? 50),
    centerFootDepth: number('CenterFootDepth', previous.centerFootDepth ?? 50),
    centerFootHardwareId: text('CenterFootHardwareId', previous.centerFootHardwareId || ''),
    frameFeet: rows('FrameFoot', [['x', true], ['z', true]], previous.frameFeet),
    centerFeet: rows('CenterFoot', [['z', true]], previous.centerFeet || [{ z: 100 }]),
    drawers: rows('Drawer', [
      ['direction', false], ['fit', false], ['guide', false], ['offset', true], ['width', true],
      ['length', true], ['y', true], ['height', true], ['frontWidth', true], ['frontHeight', true],
      ['frontBottom', true], ['clearance', true], ['travel', true], ['sliderHardwareId', false],
      ['casterHardwareId', false], ['casterCount', true], ['handleHardwareId', false]
    ], previous.drawers)
  };
}

function bedRowMarkup(kind, rows) {
  const n = (name, label, value) =>
    `<div class="field"><label for="element-editor-${esc(name)}">${label}</label><input id="element-editor-${esc(name)}" type="number" step="any" name="${esc(name)}" value="${esc(Number.isFinite(value) ? value : '')}"></div>`;
  const select = (name, label, value, options) =>
    `<div class="field"><label for="element-editor-${esc(name)}">${label}</label><select id="element-editor-${esc(name)}" name="${esc(name)}">${options.map(([id, title]) =>
      `<option value="${esc(id)}" ${value === id ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select></div>`;
  const hardware = (name, label, category, value) =>
    `<div class="field"><label for="element-editor-${esc(name)}">${label}</label><select id="element-editor-${esc(name)}" name="${esc(name)}">${hardwareOptions(category, value)}</select></div>`;
  return `<div data-bed-rows="${kind}"><input type="hidden" name="bed${kind}Count" value="${rows.length}">
    ${rows.map((row, i) => {
      const name = key => `bed${kind}_${i}_${key}`;
      const remove = `<button type="button" class="red" data-bed-remove="${kind}" data-bed-index="${i}">Ukloni</button>`;
      if (kind === 'FrameFoot') return `<div class="field-card"><strong>Nogica rama ${i + 1}</strong>
        ${n(name('x'), 'X od leve ivice (mm)', row.x)}${n(name('z'), 'Z od uzglavlja (mm)', row.z)}${remove}</div>`;
      if (kind === 'CenterFoot') return `<div class="field-card"><strong>Nogica središnjeg nosača ${i + 1}</strong>
        ${n(name('z'), 'Z od uzglavlja (mm)', row.z)}${remove}</div>`;
      return `<div class="field-card"><strong>Fioka ${i + 1}</strong>
        ${select(name('direction'), 'Smer izvlačenja', row.direction, [['foot', 'Odnožje'], ['left', 'Levo'], ['right', 'Desno']])}
        ${select(name('fit'), 'Front', row.fit, [['inset', 'Uvučen'], ['overlay', 'Preklopni']])}
        ${select(name('guide'), 'Vođenje', row.guide, [['slides', 'Bočni klizači'], ['casters', 'Točkići']])}
        ${n(name('offset'), 'Položaj preko otvora od leve ivice / uzglavlja (mm)', row.offset)}
        ${n(name('width'), 'Širina kutije preko otvora (mm)', row.width)}
        ${n(name('length'), 'Dužina kutije u smeru izvlačenja (mm)', row.length)}
        ${n(name('y'), 'Dno kutije od poda (mm)', row.y)}
        ${n(name('height'), 'Visina kutije (mm)', row.height)}
        ${n(name('frontWidth'), 'Širina fronta preko otvora (mm)', row.frontWidth)}
        ${n(name('frontHeight'), 'Visina fronta (mm)', row.frontHeight)}
        ${n(name('frontBottom'), 'Koliko front pada ispod dna kutije (mm)', row.frontBottom)}
        ${n(name('clearance'), 'Zazor klizača po strani (mm)', row.clearance)}
        ${n(name('travel'), 'Proveravani hod izvlačenja (mm)', row.travel)}
        ${hardware(name('sliderHardwareId'), 'Bočni klizači (par)', 'slider', row.sliderHardwareId)}
        ${hardware(name('casterHardwareId'), 'Točkić (kom)', 'bed_caster', row.casterHardwareId)}
        ${n(name('casterCount'), 'Broj točkića', row.casterCount)}
        ${hardware(name('handleHardwareId'), 'Ručka (opciono)', 'handle', row.handleHardwareId)}
        ${remove}</div>`;
    }).join('')}
    <button type="button" data-bed-add="${kind}">+ Dodaj ${kind === 'Drawer' ? 'fioku' : 'nogicu'}</button>
  </div>`;
}

function bedEditorMarkup(seed) {
  const s = bedSettingsFromValues({}, seed);
  const n = (label, name, value, mode = '') => `<div class="field" data-bed-mode="${mode}"><label>${label}</label><input name="bed${name}" type="number" step="any" value="${esc(Number.isFinite(value) ? value : '')}"></div>`;
  const select = (label, name, value, options, mode = '') => `<div class="field" data-bed-mode="${mode}"><label>${label}</label><select name="bed${name}">${options.map(([id, title]) => `<option value="${id}" ${id === value ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select></div>`;
  const hardware = (label, name, category, value, mode = '') => `<div class="field" data-bed-mode="${mode}"><label>${label}</label><select name="bed${name}">${hardwareOptions(category, value)}</select></div>`;
  return `<p>X je širina od leve ivice, Z dužina od uzglavlja, a visina se meri od poda. Mere nogica označavaju pravougaoni rezervisani prostor; položaji su njihove početne ivice. Donja ivica čeone stranice ne može biti niža od gornje ivice nogica rama. Mere za krojenje unose se na 0,1 mm.</p>
    <p>Potrebne nogice, točkiće i gotovu podnicu prethodno unesite u odgovarajuće kategorije biblioteke okova. Bočni klizači se biraju kao par.</p>
    ${select('Način unosa širine i dužine', 'DimensionMode', s.dimensionMode, [['frame', 'Spoljne mere rama'], ['mattress', 'Mere dušeka']])}
    ${n('Širina dušeka (mm)', 'MattressWidth', s.mattressWidth, 'mattress')}
    ${n('Dužina dušeka (mm)', 'MattressLength', s.mattressLength, 'mattress')}
    ${n('Zazor sa svake bočne strane dušeka (mm)', 'SideGap', s.sideGap)}
    ${n('Zazor na svakom kraju dušeka (mm)', 'EndGap', s.endGap)}
    ${select('Spoj rama', 'Join', s.join, [['sides', 'Bočne pune dužine'], ['ends', 'Čeone pune širine']])}
    ${select('Uzglavlje', 'Headboard', s.headboard, [['none', 'Bez uzglavlja'], ['panel', 'Pločasto od poda']])}
    ${n('Visina uzglavlja od poda (mm)', 'HeadboardHeight', s.headboardHeight, 'headboard')}
    ${select('Podnica', 'BaseType', s.baseType, [['panels', 'Pločasta'], ['slats', 'Zasebne letvice krojene iz ploče'], ['purchased', 'Gotova letvičasta']])}
    <div class="field" data-bed-mode="base-material"><label>Materijal podnice</label><select name="bedBaseMaterialId">${matOptions(s.baseMaterialId)}</select></div>
    ${hardware('Gotova podnica (komplet)', 'BaseHardwareId', 'bed_base', s.baseHardwareId, 'purchased')}
    ${n('Širina gotove podnice (mm)', 'BaseWidth', s.baseWidth, 'purchased')}
    ${n('Dužina gotove podnice (mm)', 'BaseLength', s.baseLength, 'purchased')}
    ${n('Debljina gotove podnice (mm)', 'BaseThickness', s.baseThickness, 'purchased')}
    ${n('Položaj gornje površine podnice ispod vrha rama (mm)', 'BaseInset', s.baseInset)}
    ${n('Širina bočnih pločastih nosača (mm)', 'RailWidth', s.railWidth)}
    ${n('Visina središnjeg pločastog nosača (mm)', 'BeamHeight', s.beamHeight)}
    ${n('Broj ploča podnice po dužini', 'PanelCount', s.panelCount, 'panels')}
    ${n('Broj letvica', 'SlatCount', s.slatCount, 'slats')}
    ${n('Širina letvice po dužini kreveta (mm)', 'SlatWidth', s.slatWidth, 'slats')}
    ${n('Krajnji zazor letvica (mm)', 'SlatEndGap', s.slatEndGap, 'slats')}
    ${select('Oslonac rama', 'Support', s.support, [['floor', 'Bočne stranice do poda'], ['feet', 'Nogice']])}
    ${n('Visina nogica rama (mm)', 'SupportHeight', s.supportHeight, 'feet')}
    ${n('Donja ivica čeone stranice kod nogu od poda (mm)', 'FootOpeningHeight', s.footOpeningHeight)}
    ${n('Širina nogice rama X (mm)', 'FrameFootWidth', s.frameFootWidth, 'feet')}
    ${n('Dubina nogice rama Z (mm)', 'FrameFootDepth', s.frameFootDepth, 'feet')}
    ${hardware('Nogica rama (kom)', 'FrameFootHardwareId', 'bed_foot', s.frameFootHardwareId, 'feet')}
    <div data-bed-mode="feet">${bedRowMarkup('FrameFoot', s.frameFeet)}</div>
    ${n('Širina nogice središnjeg nosača X (mm)', 'CenterFootWidth', s.centerFootWidth)}
    ${n('Dubina nogice središnjeg nosača Z (mm)', 'CenterFootDepth', s.centerFootDepth)}
    ${hardware('Nogica središnjeg nosača (kom)', 'CenterFootHardwareId', 'bed_foot', s.centerFootHardwareId)}
    ${bedRowMarkup('CenterFoot', s.centerFeet)}
    <h3>Fioke</h3>
    <p>Za fioku iz odnožja položaj se meri po širini od leve ivice; za bočnu po dužini od uzglavlja. Front je centriran preko kutije i kutija naleže na njega. Kod klizača se dva fiksna pločasta nosača pružaju od dna kutije do donje ivice rama i pokrivaju dužinu do njegove spoljne ivice. Preklopni front mora pokriti oba nosača. Kod točkića ceo prostor ispod kutije rezervisan je za točkiće.</p>
    ${bedRowMarkup('Drawer', s.drawers)}
    <p data-bed-summary></p>
    <p>Provera putanje odnosi se na pojedinačnu fioku dok su ostale zatvorene, unutar unetih pravougaonih mera. Ne proverava prostor sobe, stvarnu geometriju i rad okova. Proizvođač proverava nosivost, spojeve, stabilnost, provetravanje i kompatibilnost svih okova; spojni materijal unosi se ručno.</p>`;
}

function initializeBedEditor(form) {
  if (form.dataset.bedEditorInitialized) return;
  form.dataset.bedEditorInitialized = 'true';
  form.addEventListener('click', event => {
    const button = event.target.closest('[data-bed-add], [data-bed-remove]');
    if (!button) return;
    const kind = button.dataset.bedAdd || button.dataset.bedRemove;
    const settings = bedSettingsFromValues(Object.fromEntries(new FormData(form)));
    const key = kind === 'FrameFoot' ? 'frameFeet' : kind === 'CenterFoot' ? 'centerFeet' : 'drawers';
    const rows = settings[key];
    if (button.dataset.bedAdd) {
      if (rows.length >= 100) return;
      rows.push(kind === 'FrameFoot' ? { x: 0, z: 0 } : kind === 'CenterFoot' ? { z: 100 } :
        { direction: 'foot', fit: 'overlay', guide: 'slides', offset: 100, width: 400, length: 800,
          y: 0, height: 140, frontWidth: 480, frontHeight: 180, frontBottom: 0, clearance: 12.7,
          travel: 800, sliderHardwareId: '', casterHardwareId: '', casterCount: 4, handleHardwareId: '' });
    } else rows.splice(Number(button.dataset.bedIndex), 1);
    const template = document.createElement('template');
    template.innerHTML = bedRowMarkup(kind, rows);
    form.querySelector(`[data-bed-rows="${kind}"]`).replaceWith(template.content.firstElementChild);
    form.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function bedPlanInput(element) {
  const s = element.bed, t = Number(material(element.corpusMaterialId)?.thickness);
  const baseThickness = s.baseType === 'purchased' ? s.baseThickness : Number(material(s.baseMaterialId)?.thickness);
  return {
    ...s, width: Number(element.width), length: Number(element.depth), height: Number(element.height), thickness: t,
    supportHeight: s.support === 'floor' ? 0 : s.supportHeight,
    frameFeet: s.support === 'feet' ? s.frameFeet : [],
    drawers: s.drawers.map(drawer => ({ ...drawer, clearance: drawer.guide === 'slides' ? drawer.clearance : 0 })),
    headboardHeight: s.headboard === 'panel' ? s.headboardHeight : 0,
    headboardThickness: s.headboard === 'panel' ? t : 0,
    baseThickness,
    drawerThicknesses: { frame: t, front: Number(material(element.frontMaterialId)?.thickness),
      bottom: Number(material(element.backMaterialId)?.thickness) }
  };
}

function bedValidation(element) {
  const s = element.bed || bedSettingsFromValues({}, element), errors = [];
  const add = (field, message) => errors.push({ field, message });
  if (!Array.isArray(s.centerFeet) || !Array.isArray(s.frameFeet) || !Array.isArray(s.drawers)) {
    add('bedDrawerCount', 'Sačuvani raspored nogica ili fioka nije ispravan.');
    return errors;
  }
  const t = Number(material(element.corpusMaterialId)?.thickness);
  if (!Number.isFinite(t) || t <= 0) add('corpusMaterialId', 'Izaberite materijal rama sa pozitivnom debljinom.');
  const precision = (field, value) => {
    if (Number.isFinite(value) && Math.abs(value * 10 - Math.round(value * 10)) > 1e-6) {
      add(field, 'Mere kreveta moraju biti zadate najpreciznije na 0,1 mm, kao i krojna lista.');
    }
  };
  for (const [field, value] of [
    ['width', Number(element.width)], ['height', Number(element.height)], ['depth', Number(element.depth)],
    ['corpusMaterialId', t], ['bedSideGap', s.sideGap], ['bedEndGap', s.endGap],
    ['bedBaseInset', s.baseInset], ['bedRailWidth', s.railWidth], ['bedBeamHeight', s.beamHeight],
    ['bedFootOpeningHeight', s.footOpeningHeight], ['bedCenterFootWidth', s.centerFootWidth],
    ['bedCenterFootDepth', s.centerFootDepth]
  ]) precision(field, value);
  if (s.dimensionMode === 'mattress') {
    precision('bedMattressWidth', s.mattressWidth);
    precision('bedMattressLength', s.mattressLength);
  }
  if (s.headboard === 'panel') precision('bedHeadboardHeight', s.headboardHeight);
  if (s.support === 'feet') {
    for (const [field, value] of [['bedSupportHeight', s.supportHeight], ['bedFrameFootWidth', s.frameFootWidth],
      ['bedFrameFootDepth', s.frameFootDepth]]) precision(field, value);
    s.frameFeet.forEach((foot, i) => { precision(`bedFrameFoot_${i}_x`, foot.x); precision(`bedFrameFoot_${i}_z`, foot.z); });
  }
  s.centerFeet.forEach((foot, i) => precision(`bedCenterFoot_${i}_z`, foot.z));
  if (s.baseType === 'purchased') {
    for (const [field, value] of [['bedBaseWidth', s.baseWidth], ['bedBaseLength', s.baseLength],
      ['bedBaseThickness', s.baseThickness]]) precision(field, value);
  } else {
    precision('bedBaseMaterialId', Number(material(s.baseMaterialId)?.thickness));
    if (s.baseType === 'slats') { precision('bedSlatWidth', s.slatWidth); precision('bedSlatEndGap', s.slatEndGap); }
  }
  if (!['frame', 'mattress'].includes(s.dimensionMode)) add('bedDimensionMode', 'Izaberite režim dimenzija.');
  if (s.dimensionMode === 'mattress' &&
      (![s.mattressWidth, s.mattressLength].every(value => Number.isFinite(value) && value > 0))) {
    add('bedMattressWidth', 'Unesite pozitivnu širinu i dužinu dušeka.');
  }
  if (!['none', 'panel'].includes(s.headboard) || (s.headboard === 'panel' && !(s.headboardHeight > 0))) add('bedHeadboardHeight', 'Unesite pozitivnu visinu uzglavlja od poda.');
  if (!['floor', 'feet'].includes(s.support)) add('bedSupport', 'Izaberite oslonac rama.');
  if (s.support === 'feet' && (!Number.isFinite(s.supportHeight) || s.supportHeight <= 0)) add('bedSupportHeight', 'Visina nogica rama mora biti pozitivna.');
  const checkArticle = (id, category, unit, field) => {
    const item = hardwareById(id);
    if (!item || item.category !== category || item.unit !== unit) add(field, `Izaberite odgovarajući artikal sa jedinicom ${unit}.`);
  };
  if (s.support === 'feet') checkArticle(s.frameFootHardwareId, 'bed_foot', 'kom', 'bedFrameFootHardwareId');
  checkArticle(s.centerFootHardwareId, 'bed_foot', 'kom', 'bedCenterFootHardwareId');
  if (s.baseType === 'purchased') checkArticle(s.baseHardwareId, 'bed_base', 'kom', 'bedBaseHardwareId');
  else if (!material(s.baseMaterialId) || !(Number(material(s.baseMaterialId).thickness) > 0)) add('bedBaseMaterialId', 'Izaberite materijal podnice sa pozitivnom debljinom.');
  if (s.drawers.length) {
    for (const [field, id] of [['frontMaterialId', element.frontMaterialId], ['backMaterialId', element.backMaterialId]]) {
      if (!(Number(material(id)?.thickness) > 0)) add(field, 'Izaberite materijal sa pozitivnom debljinom za fioku.');
      precision(field, Number(material(id)?.thickness));
    }
  }
  s.drawers.forEach((drawer, i) => {
    const prefix = `bedDrawer_${i}_`;
    for (const key of ['offset', 'width', 'length', 'y', 'height', 'frontWidth', 'frontHeight', 'frontBottom', 'travel']) {
      precision(prefix + key, drawer[key]);
    }
    if (drawer.guide === 'slides') precision(prefix + 'clearance', drawer.clearance);
    if (drawer.guide === 'slides') checkArticle(drawer.sliderHardwareId, 'slider', 'par', prefix + 'sliderHardwareId');
    if (drawer.guide === 'casters') {
      checkArticle(drawer.casterHardwareId, 'bed_caster', 'kom', prefix + 'casterHardwareId');
      if (!Number.isInteger(drawer.casterCount) || drawer.casterCount < 1 || drawer.casterCount > 100) add(prefix + 'casterCount', 'Unesite broj točkića od 1 do 100.');
    }
    if (drawer.handleHardwareId) checkArticle(drawer.handleHardwareId, 'handle', 'kom', prefix + 'handleHardwareId');
  });
  try {
    const dimensions = bedDimensions({ mode: 'frame', width: Number(element.width), length: Number(element.depth),
      thickness: t, sideGap: s.sideGap, endGap: s.endGap, headboardThickness: s.headboard === 'panel' ? t : 0 });
    if (s.dimensionMode === 'mattress' &&
        (Math.abs(dimensions.mattressWidth - s.mattressWidth) > 0.001 || Math.abs(dimensions.mattressLength - s.mattressLength) > 0.001)) {
      add('bedMattressWidth', 'Unete mere dušeka ne odgovaraju dimenzijama rama i zazorima.');
    }
    bedConstructionPlan(bedPlanInput({ ...element, bed: s }));
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    add('bedDrawerCount', error.message);
  }
  return errors;
}

const bedOriginalNormalized = normalized;
normalized = function (values, old = {}) {
  const result = bedOriginalNormalized(values, old);
  if (result?.type === 'Krevet') {
    result.bed = bedSettingsFromValues(values, old);
    result.doors = result.drawers = result.partitions = result.shelves = 0;
  }
  return result;
};

const bedOriginalMaterialUsage = materialUsage;
materialUsage = function (id) {
  const used = bedOriginalMaterialUsage(id);
  for (const element of db.elements) {
    if (element.type === 'Krevet' && element.bed?.baseType !== 'purchased' &&
        element.bed?.baseMaterialId === id && !used.includes(element)) used.push(element);
  }
  return used;
};

function bedModel(element) {
  const model = bedConstructionPlan(bedPlanInput(element));
  const parts = model.parts.map(part => {
    const materialId = ['frame-foot', 'center-foot', 'purchased-base'].includes(part.role) ? '' :
      part.role === 'base' ? element.bed.baseMaterialId :
      part.role === 'drawer-bottom' ? element.backMaterialId :
        part.role === 'drawer-front' ? element.frontMaterialId : element.corpusMaterialId;
    return { ...part, materialId };
  });
  return { ...model, parts, overallWidth: bedDisplay(model.overallWidth), overallLength: bedDisplay(model.overallLength),
    overallHeight: bedDisplay(Math.max(model.headboardEnvelopeHeight, ...parts.map(p => p.y + p.height))) };
}

const bedOriginalPartsFor = partsFor;
partsFor = function (element) {
  if (element.type !== 'Krevet') return bedOriginalPartsFor(element);
  const errors = bedValidation(element);
  if (errors.length) {
    console.error('Krojna lista kreveta nije dostupna:', errors);
    return [];
  }
  return bedModel(element).parts.filter(part => !['frame-foot', 'center-foot', 'purchased-base'].includes(part.role)).map(part => {
    const front = part.role === 'drawer-front';
    const frameSide = part.role === 'frame' && /stranica rama|Čeona stranica/.test(part.name);
    const edges = front || part.role === 'headboard'
      ? { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2', edge_back: 'ABS2' }
      : frameSide ? { edge_front: 'ABS2', ...(part.y > 0 ? { edge_back: 'ABS2' } : {}) }
        : part.role === 'drawer' ? { edge_front: 'ABS2' } : {};
    return { ...base(part.name, front ? 'front' : part.role === 'drawer-bottom' ? 'back' : 'corpus',
      part.cutWidth, part.cutHeight, 1, edges), materialId: part.materialId, material: materialName(part.materialId) };
  });
};

function drawBed(ctx, element, x, y, width, height, projection, interior = false) {
  const errors = bedValidation(element);
  if (errors.length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja kreveta.', x, y);
    return;
  }
  const model = bedModel(element);
  const horizontal = projection === 'side' ? model.overallLength : model.overallWidth;
  const vertical = projection === 'top' ? model.overallLength : model.overallHeight;
  const scale = Math.min(width / horizontal, height / vertical);
  const parts = model.parts.filter(part => !interior ||
    (part.role !== 'drawer-front' && part.name !== 'Čeona stranica kod nogu'));
  parts.sort((a, b) => projection === 'top' ? a.y - b.y :
    projection === 'side' ? a.x - b.x : a.z - b.z);
  ctx.save();
  for (const part of parts) {
    const px = x + (projection === 'side' ? part.z - model.minZ : part.x - model.minX) * scale;
    const py = y + (projection === 'top' ? part.z - model.minZ : model.overallHeight - part.y - part.height) * scale;
    const pw = (projection === 'side' ? part.depth : part.width) * scale;
    const ph = (projection === 'top' ? part.depth : part.height) * scale;
    if (['frame-foot', 'center-foot', 'purchased-base'].includes(part.role)) {
      ctx.fillStyle = '#9aa9b6';
      ctx.fillRect(px, py, pw, ph);
    } else materialPaint(ctx, material(part.materialId), px, py, pw, ph, 1);
    ctx.strokeStyle = '#34495e';
    ctx.strokeRect(px, py, pw, ph);
  }
  ctx.restore();
}

const bedOriginalInterior = drawInterior, bedOriginalFront = drawFront;
drawInterior = function (ctx, e, x, y, w, h) {
  return e.type === 'Krevet' ? drawBed(ctx, e, x, y, w, h, 'front', true) : bedOriginalInterior(ctx, e, x, y, w, h);
};
drawFront = function (ctx, e, x, y, w, h) {
  return e.type === 'Krevet' ? drawBed(ctx, e, x, y, w, h, 'front') : bedOriginalFront(ctx, e, x, y, w, h);
};
const bedOriginalFrontDimensions = drawFrontDimensions;
drawFrontDimensions = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Krevet') return bedOriginalFrontDimensions(ctx, e, x, y, w, h);
  if (bedValidation(e).length) return;
  const model = bedModel(e), scale = Math.min(w / model.overallWidth, h / model.overallHeight);
  dimArrow(ctx, x, y - 24, x + model.overallWidth * scale, y - 24, `${model.overallWidth} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + model.overallHeight * scale, `${model.overallHeight} mm`);
};
const bedOriginalSide = drawSideView, bedOriginalTop = drawTopView;
const bedOriginalTechnicalSide = drawTechnicalSide, bedOriginalTechnicalTop = drawTechnicalTop;
function drawBedDimensioned(ctx, e, x, y, w, h, projection) {
  drawBed(ctx, e, x, y, w, h, projection);
  if (bedValidation(e).length) return;
  const model = bedModel(e);
  const horizontal = projection === 'side' ? model.overallLength : model.overallWidth;
  const vertical = projection === 'side' ? model.overallHeight : model.overallLength;
  const scale = Math.min(w / horizontal, h / vertical);
  dimArrow(ctx, x, y - 22, x + horizontal * scale, y - 22, `${horizontal} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + vertical * scale, `${vertical} mm`);
}
drawSideView = function (ctx, e, x, y, w, h) {
  return e.type === 'Krevet' ? drawBedDimensioned(ctx, e, x, y, w, h, 'side') : bedOriginalSide(ctx, e, x, y, w, h);
};
drawTopView = function (ctx, e, x, y, w, h) {
  return e.type === 'Krevet' ? drawBedDimensioned(ctx, e, x, y, w, h, 'top') : bedOriginalTop(ctx, e, x, y, w, h);
};
drawTechnicalSide = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Krevet') return bedOriginalTechnicalSide(ctx, e, x, y, w, h);
  technicalViewTitle(ctx, 'BOČNI POGLED', x, y - 40);
  return drawBedDimensioned(ctx, e, x, y, w, h, 'side');
};
drawTechnicalTop = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Krevet') return bedOriginalTechnicalTop(ctx, e, x, y, w, h);
  technicalViewTitle(ctx, 'POGLED ODOZGO', x, y - 40);
  return drawBedDimensioned(ctx, e, x, y, w, h, 'top');
};
const bedOriginalDepthLabel = drawDepthLabel;
drawDepthLabel = function (ctx, e, x, y) {
  if (e.type !== 'Krevet') return bedOriginalDepthLabel(ctx, e, x, y);
  if (bedValidation(e).length) return;
  ctx.fillText(`Dužina rama: ${e.depth} mm; ukupna: ${bedModel(e).overallLength} mm`, x, y);
};

const bedOriginal3D = cabinet3DModelData;
cabinet3DModelData = function (element, showFronts = false) {
  if (element?.type !== 'Krevet') return bedOriginal3D(element, showFronts);
  if (bedValidation(element).length) return { parts: [], width: element.width, height: element.height, depth: element.depth };
  const model = bedModel(element);
  return {
    width: model.overallWidth, height: model.overallHeight, depth: model.overallLength,
    parts: model.parts.filter(part => showFronts || part.role !== 'drawer-front').map(part => ({
      ...part, x: part.x - model.minX, z: part.z - model.minZ,
      kind: part.role === 'drawer-front' ? 'front' : 'corpus',
      color: cabinet3DColor(material(part.materialId)?.baseColor,
        part.materialId ? [0.76, 0.68, 0.56] : [0.6, 0.66, 0.7])
    }))
  };
};
window.cabinet3DModelData = cabinet3DModelData;
const bedOriginalRender3D = renderCabinet3D;
renderCabinet3D = function (element) {
  if (element?.type === 'Krevet' && bedValidation(element).length) {
    cabinet3DStatus('3D prikaz nije dostupan: proverite podešavanja kreveta.');
    return;
  }
  return bedOriginalRender3D(element);
};

const bedOriginalTechnicalData = technicalDimensionData;
technicalDimensionData = function (element) {
  const data = bedOriginalTechnicalData(element);
  if (element.type !== 'Krevet' || bedValidation(element).length) return data;
  const model = bedModel(element), s = element.bed;
  data.overall = { width: model.overallWidth, height: model.overallHeight, depth: model.overallLength };
  data.construction.carcassHeight = element.height;
  data.construction.usableHeight = model.baseBottom;
  data.construction.innerWidth = model.innerWidth;
  const ids = [s.centerFootHardwareId, s.support === 'feet' ? s.frameFootHardwareId : '',
    s.baseType === 'purchased' ? s.baseHardwareId : '',
    ...s.drawers.flatMap(drawer => [drawer.guide === 'slides' ? drawer.sliderHardwareId : drawer.casterHardwareId, drawer.handleHardwareId])];
  data.hardware = [...new Set(ids)].map(id => hardwareById(id)).filter(Boolean)
    .map(item => ({ item, fields: ['krevet'] }));
  return data;
};
const bedOriginalTechnicalRows = technicalDimensionRows;
technicalDimensionRows = function (element) {
  const rows = bedOriginalTechnicalRows(element);
  if (element.type !== 'Krevet' || bedValidation(element).length) return rows;
  for (const part of bedModel(element).parts) {
    if (!['frame-foot', 'center-foot', 'drawer-front', 'drawer-support'].includes(part.role)) continue;
    rows.push({ group: 'Položaji kreveta', name: part.name,
      dimensions: `X ${bedDisplay(part.x)} mm, Y ${bedDisplay(part.y)} mm od poda, Z ${bedDisplay(part.z)} mm od ivice rama kod uzglavlja` });
  }
  return rows;
};

const bedOriginalHardware = renderHardware;
renderHardware = function () {
  bedOriginalHardware();
  const beds = db.elements.filter(element => element.projectId === projectId && element.type === 'Krevet');
  if (!beds.length) return;
  const body = $('#hardwareBody');
  if (body.textContent.trim() === 'Nema podataka.') body.textContent = '';
  const summary = body.querySelector('.price-summary');
  if (summary) summary.append(' (bez okova kreveta)');
  const rows = beds.flatMap(element => quoteHardwareLinesForElement(element).map(line => {
    const known = quoteEnteredPrice(line);
    return `<tr><td>${esc(element.name)}</td><td>${esc(line.name)}</td><td>${line.qty} ${esc(line.unit)}</td><td>${known ? `${Number(line.price).toFixed(2)} €` : 'Nije uneta'}</td><td>${known ? `${(line.qty * Number(line.price)).toFixed(2)} €` : 'Nije poznata'}</td></tr>`;
  })).join('');
  body.insertAdjacentHTML('beforeend', `<h3>Okov kreveta</h3>${rows ? `<table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jed. cena</th><th>Vrednost</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Nisu izabrani gotovi okovi.</p>'}`);
};
