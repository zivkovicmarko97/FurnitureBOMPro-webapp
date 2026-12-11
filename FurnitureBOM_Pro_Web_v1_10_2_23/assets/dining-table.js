'use strict';

function diningTableTopPlan(width, depth, insertLength, edgeMode, stripWidth) {
  const values = [width, depth, insertLength, stripWidth];
  if (!values.every(Number.isFinite) || width <= 0 || depth <= 0 ||
      insertLength < 0 || stripWidth < 0 || !['band', 'wood'].includes(edgeMode)) {
    throw new RangeError('Neispravne dimenzije ploče trpezarijskog stola.');
  }
  const sections = insertLength > 0
    ? [{ name: 'Leva ploča', length: width / 2 }, { name: 'Desna ploča', length: width / 2 },
      { name: 'Umetak', length: insertLength }]
    : [{ name: 'Ploča', length: width }];
  const offset = edgeMode === 'wood' ? stripWidth : 0;
  if (edgeMode === 'wood' && (stripWidth <= 0 ||
      sections.some(section => section.length <= 2 * offset) || depth <= 2 * offset)) {
    throw new RangeError('Širina letvice ne ostavlja dovoljno prostora za ploču.');
  }
  return sections.map(section => ({
    ...section,
    depth,
    coreLength: section.length - 2 * offset,
    coreDepth: depth - 2 * offset,
    strips: edgeMode === 'wood' ? [
      { length: Math.max(section.length, depth), qty: 2 },
      { length: Math.min(section.length, depth) - 2 * offset, qty: 2 }
    ] : []
  }));
}

function diningTableStorageFit(options) {
  const { insertLength, insertDepth, insertThickness, spaceLength, spaceDepth,
    spaceHeight, clearanceLength, clearanceDepth, clearanceHeight,
    supportHeight, railWidth, railBearing } = options;
  const required = [insertLength, insertDepth, insertThickness, spaceLength, spaceDepth, spaceHeight];
  const clearances = [clearanceLength, clearanceDepth, clearanceHeight, supportHeight, railWidth, railBearing];
  if (!required.every(value => Number.isFinite(value) && value > 0) ||
      !clearances.every(value => Number.isFinite(value) && value >= 0) ||
      (railWidth > 0 && (railBearing <= 0 || railBearing > railWidth))) {
    throw new RangeError('Unesite ispravne mere prostora, umetka i zazora.');
  }
  const availableLength = spaceLength - 2 * clearanceLength;
  const availableDepth = spaceDepth - 2 * clearanceDepth;
  const requiredHeight = insertThickness + supportHeight + clearanceHeight;
  if (requiredHeight > spaceHeight || 2 * railWidth >= spaceDepth) return { fits: false, orientations: [] };
  const orientations = [
    { rotated: false, length: insertLength, depth: insertDepth },
    { rotated: true, length: insertDepth, depth: insertLength }
  ].filter(orientation => orientation.length <= availableLength &&
    orientation.depth <= availableDepth &&
    (railWidth === 0 || orientation.depth >= spaceDepth - 2 * railWidth + 2 * railBearing));
  return { fits: orientations.length > 0, orientations };
}

CATEGORY_LABELS.dining_leg = 'Noga trpezarijskog stola';
CATEGORY_LABELS.dining_extension = 'Mehanizam za razvlačenje stola';
CATEGORY_LABELS.dining_insert_support = 'Nosač umetka stola';
for (const category of ['dining_leg', 'dining_extension', 'dining_insert_support']) {
  const option = document.createElement('option');
  option.value = category;
  option.textContent = CATEGORY_LABELS[category];
  document.querySelector('#hardwareCategory').appendChild(option);
}

const diningOriginalMaterialForm = materialForm;
materialForm = function (record = {}) {
  const value = record.linearPrice === null || record.linearPrice === undefined ? '' : record.linearPrice;
  return diningOriginalMaterialForm(record) +
    `<div class="field"><label>Cena letvice po dužnom metru (opciono)</label><input name="linearPrice" type="number" min="0" step="any" value="${esc(value)}"></div>`;
};
const diningOriginalMaterialFromForm = materialFromForm;
materialFromForm = function (data, old = {}) {
  const result = diningOriginalMaterialFromForm(data, old);
  const raw = String(data.linearPrice ?? '').trim();
  result.linearPrice = raw !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0 ? Number(raw) : null;
  return result;
};
const diningOriginalMaterialUsage = materialUsage;
materialUsage = function (id) {
  const used = diningOriginalMaterialUsage(id);
  for (const element of db.elements) {
    if (element.type === 'Trpezarijski sto' && element.diningTable?.edge === 'wood' &&
        element.diningTable.stripMaterialId === id && !used.includes(element)) used.push(element);
  }
  return used;
};

function diningTableSettings(values, old = {}) {
  const previous = old.diningTable || {};
  const text = (name, fallback) => values[`dining${name}`] === undefined
    ? fallback : String(values[`dining${name}`]);
  const number = (name, fallback) => values[`dining${name}`] === undefined
    ? fallback : String(values[`dining${name}`]).trim() === '' ? NaN : Number(values[`dining${name}`]);
  return {
    extension: text('Extension', previous.extension || 'fixed'),
    insertLength: number('InsertLength', previous.insertLength ?? 400),
    edge: text('Edge', previous.edge || 'band'),
    stripWidth: number('StripWidth', previous.stripWidth ?? 20),
    stripMaterialId: text('StripMaterialId', previous.stripMaterialId || ''),
    legs: text('Legs', previous.legs || 'straight'),
    legWidth: number('LegWidth', previous.legWidth ?? 100),
    legDepth: number('LegDepth', previous.legDepth ?? 100),
    legLayers: number('LegLayers', previous.legLayers ?? 2),
    insetX: number('InsetX', previous.insetX ?? 50),
    insetZ: number('InsetZ', previous.insetZ ?? 50),
    braceHeight: number('BraceHeight', previous.braceHeight ?? 120),
    legHardwareId: text('LegHardwareId', previous.legHardwareId || ''),
    extensionHardwareId: text('ExtensionHardwareId', previous.extensionHardwareId || ''),
    support: text('Support', previous.support || 'rails'),
    supportHardwareId: text('SupportHardwareId', previous.supportHardwareId || ''),
    railWidth: number('RailWidth', previous.railWidth ?? 80),
    railBearing: number('RailBearing', previous.railBearing ?? 10),
    clearanceX: number('ClearanceX', previous.clearanceX ?? null),
    clearanceZ: number('ClearanceZ', previous.clearanceZ ?? null),
    mechanismHeight: number('MechanismHeight', previous.mechanismHeight ?? null),
    supportHeight: number('SupportHeight', previous.supportHeight ?? null),
    clearanceHeight: number('ClearanceHeight', previous.clearanceHeight ?? null)
  };
}

function diningTableEditorMarkup(seed) {
  const s = diningTableSettings({}, seed);
  const select = (label, name, value, options, mode = '') =>
    `<div class="field" data-dining-mode="${mode}"><label>${label}</label><select name="dining${name}">${options.map(([id, title]) =>
      `<option value="${esc(id)}" ${value === id ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select></div>`;
  const number = (label, name, value, mode = '') =>
    `<div class="field" data-dining-mode="${mode}"><label>${label}</label><input type="number" step="any" name="dining${name}" value="${esc(Number.isFinite(value) ? value : '')}"></div>`;
  const hardware = (label, name, category, value, mode) =>
    `<div class="field" data-dining-mode="${mode}"><label>${label}</label><select name="dining${name}">${hardwareOptions(category, value)}</select></div>`;
  return `<p>Širina je sklopljena dužina stola; visina se meri od poda do gornje površine ploče. Ploča i veznici koriste materijal korpusa.</p>
    ${select('Ploča', 'Extension', s.extension, [['fixed', 'Fiksna'], ['extendable', 'Razvlačiva']])}
    ${number('Dužina umetka (mm)', 'InsertLength', s.insertLength, 'extendable')}
    ${select('Obrada ivica ploče', 'Edge', s.edge, [['band', 'Kant traka'], ['wood', 'Drvene letvice']])}
    ${number('Širina drvene letvice (mm)', 'StripWidth', s.stripWidth, 'wood')}
    <div class="field" data-dining-mode="wood"><label>Materijal drvenih letvica</label><select name="diningStripMaterialId"><option value="">Izaberite materijal</option>${matOptions(s.stripMaterialId)}</select></div>
    ${select('Noge', 'Legs', s.legs, [['straight', 'Ravne od ploče'], ['layered', 'Višeslojne od ploče'], ['lshape', 'L-profil od ploče'], ['purchased', 'Gotove noge']])}
    ${number('Širina noge / prvog kraka (mm)', 'LegWidth', s.legWidth)}
    ${number('Dubina gotove noge / širina drugog kraka (mm)', 'LegDepth', s.legDepth, 'leg-depth')}
    ${number('Broj slojeva noge', 'LegLayers', s.legLayers, 'layered')}
    ${hardware('Gotova noga (po komadu)', 'LegHardwareId', 'dining_leg', s.legHardwareId, 'purchased')}
    ${number('Uvučenost nogu od krajeva (mm)', 'InsetX', s.insetX)}
    ${number('Uvučenost nogu od bočnih ivica (mm)', 'InsetZ', s.insetZ)}
    ${number('Visina veznika (mm)', 'BraceHeight', s.braceHeight)}
    ${hardware('Mehanizam razvlačenja (komplet)', 'ExtensionHardwareId', 'dining_extension', s.extensionHardwareId, 'extendable')}
    ${select('Odlaganje umetka', 'Support', s.support, [['rails', 'Dve pločaste letvice'], ['hardware', 'Gotov nosač']], 'extendable')}
    ${number('Širina pločastih nosača (mm)', 'RailWidth', s.railWidth, 'rails')}
    ${number('Minimalni oslonac umetka na svakom nosaču (mm)', 'RailBearing', s.railBearing, 'rails')}
    ${hardware('Gotov nosač umetka (komplet)', 'SupportHardwareId', 'dining_insert_support', s.supportHardwareId, 'hardware')}
    ${number('Rezervisani prostor i zazor na svakom kraju (mm)', 'ClearanceX', s.clearanceX, 'extendable')}
    ${number('Rezervisani prostor i zazor sa svake strane (mm)', 'ClearanceZ', s.clearanceZ, 'extendable')}
    ${number('Visina koju mehanizam zauzima ispod ploče (mm)', 'MechanismHeight', s.mechanismHeight, 'extendable')}
    ${number('Visina gotovog nosača ispod umetka (mm)', 'SupportHeight', s.supportHeight, 'hardware')}
    ${number('Vertikalni zazor iznad umetka (mm)', 'ClearanceHeight', s.clearanceHeight, 'extendable')}
    <p>Letvice imaju visinu jednaku debljini ploče i čeone spojeve. Vidljive vertikalne i donje ivice nogu od ploče, donje ivice veznika i slobodne ivice nosača kantovane su. Pločasti nosači se nalaze uz unutrašnju stranu dugih veznika. Provera odlaganja pretpostavlja centriran umetak i pravougaoni rezervisani prostor. Gotove noge su prikazane kao pravougaoni blokovi; proverite njihove mere i visinu. Proizvođač mora proveriti ubacivanje i vađenje, stvarni položaj okova, hod, nosivost, spojeve i stabilnost.</p>`;
}

function diningTableGeometry(element) {
  const s = element.diningTable || diningTableSettings({}, element);
  const t = Number(material(element.corpusMaterialId)?.thickness);
  const legX = s.legs === 'purchased' ? s.legWidth : s.legs === 'lshape' ? s.legWidth : t * (s.legs === 'layered' ? s.legLayers : 1);
  const legZ = s.legs === 'purchased' || s.legs === 'lshape' ? s.legDepth : s.legWidth;
  return { s, t, legX, legZ, width: Number(element.width), depth: Number(element.depth),
    height: Number(element.height), spaceLength: Number(element.width) - 2 * (s.insetX + legX),
    spaceDepth: Number(element.depth) - 2 * (s.insetZ + t) };
}

function diningTableValidation(element) {
  const g = diningTableGeometry(element), s = g.s, errors = [];
  const add = (field, message) => errors.push({ field, message });
  if (!Number.isFinite(g.t) || g.t <= 0) add('corpusMaterialId', 'Izaberite materijal sa pozitivnom debljinom.');
  if (![g.width, g.height, g.depth].every(v => Number.isFinite(v) && v > 0)) add('width', 'Sve dimenzije moraju biti pozitivne.');
  if (!['fixed', 'extendable'].includes(s.extension)) add('diningExtension', 'Izaberite tip ploče.');
  if (!['band', 'wood'].includes(s.edge)) add('diningEdge', 'Izaberite obradu ivica.');
  if (!['straight', 'layered', 'lshape', 'purchased'].includes(s.legs)) add('diningLegs', 'Izaberite vrstu nogu.');
  if (!['rails', 'hardware'].includes(s.support)) add('diningSupport', 'Izaberite nosač umetka.');
  if (!Number.isFinite(s.legWidth) || s.legWidth <= 0) add('diningLegWidth', 'Širina noge mora biti pozitivna.');
  if (['purchased', 'lshape'].includes(s.legs) && (!Number.isFinite(s.legDepth) || s.legDepth <= 0)) add('diningLegDepth', 'Unesite pozitivnu širinu drugog kraka ili dubinu noge.');
  if (s.legs === 'layered' && (!Number.isInteger(s.legLayers) || s.legLayers < 2 || s.legLayers > 20)) add('diningLegLayers', 'Broj slojeva mora biti ceo broj od 2 do 20.');
  if (s.legs === 'lshape' && (s.legWidth <= g.t || s.legDepth <= g.t)) add('diningLegDepth', 'Oba kraka L-profila moraju biti šira od debljine ploče.');
  if (!Number.isFinite(s.insetX) || s.insetX < 0 || !Number.isFinite(s.insetZ) || s.insetZ < 0) add('diningInsetX', 'Uvučenost mora biti nenegativna.');
  if (!Number.isFinite(s.braceHeight) || s.braceHeight <= 0 || s.braceHeight >= g.height - g.t) add('diningBraceHeight', 'Visina veznika mora stati ispod ploče i iznad poda.');
  if (!(g.spaceLength > 0) || !(g.depth - 2 * (s.insetZ + g.legZ) > 0) || g.legX < g.t || g.legZ < g.t) add('diningLegWidth', 'Noge i veznici moraju imati dovoljno prostora bez preklapanja.');
  if (s.extension === 'extendable' && (!Number.isFinite(s.insertLength) || s.insertLength <= 0)) add('diningInsertLength', 'Dužina umetka mora biti pozitivna.');
  try { diningTableTopPlan(g.width, g.depth, s.extension === 'extendable' ? s.insertLength : 0, s.edge, s.edge === 'wood' ? s.stripWidth : 0); }
  catch (error) {
    if (!(error instanceof RangeError)) throw error;
    add('diningStripWidth', error.message);
  }
  if (s.edge === 'wood') {
    const strip = material(s.stripMaterialId);
    if (!strip || Number(strip.thickness) !== g.t) add('diningStripMaterialId', 'Izaberite materijal letvice iste debljine kao ploča.');
  }
  for (const [active, id, category, field] of [
    [s.legs === 'purchased', s.legHardwareId, 'dining_leg', 'diningLegHardwareId'],
    [s.extension === 'extendable', s.extensionHardwareId, 'dining_extension', 'diningExtensionHardwareId'],
    [s.extension === 'extendable' && s.support === 'hardware', s.supportHardwareId, 'dining_insert_support', 'diningSupportHardwareId']
  ]) {
    if (!active) continue;
    const item = hardwareById(id);
    if (!item || item.category !== category || item.unit !== 'kom') add(field, 'Izaberite odgovarajući artikal sa jedinicom komad / komplet.');
  }
  if (s.extension === 'extendable') {
    for (const [field, value] of [['diningClearanceX', s.clearanceX], ['diningClearanceZ', s.clearanceZ],
      ['diningClearanceHeight', s.clearanceHeight], ['diningMechanismHeight', s.mechanismHeight]]) {
      if (!Number.isFinite(value) || value < 0) add(field, 'Unesite nenegativnu meru prema tehničkim podacima okova.');
    }
    if (s.support === 'hardware' && (!Number.isFinite(s.supportHeight) || s.supportHeight < 0)) add('diningSupportHeight', 'Unesite nenegativnu visinu nosača.');
    if (s.support === 'rails' && (!Number.isFinite(s.railWidth) || s.railWidth <= 0)) add('diningRailWidth', 'Širina nosača mora biti pozitivna.');
    if (s.support === 'rails' && (!Number.isFinite(s.railBearing) || s.railBearing <= 0 || s.railBearing > s.railWidth)) add('diningRailBearing', 'Oslonac mora biti pozitivan i ne veći od širine nosača.');
  }
  if (s.extension === 'extendable' && errors.length === 0) {
    try {
      const fit = diningTableStorageFit({
        insertLength: s.insertLength, insertDepth: g.depth, insertThickness: g.t,
        spaceLength: g.spaceLength, spaceDepth: g.spaceDepth,
        spaceHeight: s.braceHeight - s.mechanismHeight,
        clearanceLength: s.clearanceX, clearanceDepth: s.clearanceZ, clearanceHeight: s.clearanceHeight,
        supportHeight: s.support === 'rails' ? g.t : s.supportHeight,
        railWidth: s.support === 'rails' ? s.railWidth : 0,
        railBearing: s.support === 'rails' ? s.railBearing : 0
      });
      if (!fit.fits) add('diningInsertLength', 'Umetak i nosači ne staju u raspoloživ prostor uz zadate zazore.');
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      add('diningClearanceX', error.message);
    }
  }
  return errors;
}

function diningTableModel(element, expanded = false) {
  const g = diningTableGeometry(element), s = g.s, t = g.t;
  const { width: w, depth: d, height: h, legX, legZ } = g;
  const parts = [];
  function add(name, x, y, z, width, height, depth, cutWidth, cutHeight, extra = {}) {
    parts.push({ name, x, y, z, width, height, depth, cutWidth, cutHeight,
      materialId: element.corpusMaterialId, edges: {}, ...extra });
  }
  function topSection(section, originX, originZ, y, rotated) {
    const b = s.edge === 'wood' ? s.stripWidth : 0;
    function piece(name, x, z, width, depth, cutWidth, cutHeight, extra = {}) {
      if (rotated) add(name, originX + z, y, originZ + x, depth, t, width, cutWidth, cutHeight, extra);
      else add(name, originX + x, y, originZ + z, width, t, depth, cutWidth, cutHeight, extra);
    }
    const edges = s.edge === 'band' ? { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2', edge_back: 'ABS2' } : {};
    piece(section.name, b, b, section.coreLength, section.coreDepth, section.coreLength, section.coreDepth, { edges });
    if (!b) return;
    const strip = (name, x, z, width, depth, length) => piece(`${section.name} — ${name}`, x, z, width, depth,
      length, b, { materialId: s.stripMaterialId, linear: true });
    if (section.length >= section.depth) {
      strip('duga letvica 1', 0, 0, section.length, b, section.length);
      strip('duga letvica 2', 0, section.depth - b, section.length, b, section.length);
      strip('kratka letvica 1', 0, b, b, section.depth - 2 * b, section.depth - 2 * b);
      strip('kratka letvica 2', section.length - b, b, b, section.depth - 2 * b, section.depth - 2 * b);
    } else {
      strip('duga letvica 1', 0, 0, b, section.depth, section.depth);
      strip('duga letvica 2', section.length - b, 0, b, section.depth, section.depth);
      strip('kratka letvica 1', b, 0, section.length - 2 * b, b, section.length - 2 * b);
      strip('kratka letvica 2', b, section.depth - b, section.length - 2 * b, b, section.length - 2 * b);
    }
  }
  const sections = diningTableTopPlan(w, d, s.extension === 'extendable' ? s.insertLength : 0, s.edge, s.edge === 'wood' ? s.stripWidth : 0);
  topSection(sections[0], 0, 0, h - t, false);
  if (s.extension === 'extendable') topSection(sections[1], w / 2, 0, h - t, false);
  for (const right of [false, true]) for (const back of [false, true]) {
    const x = right ? w - s.insetX - legX : s.insetX;
    const z = back ? d - s.insetZ - legZ : s.insetZ;
    const name = `Noga ${right ? 'desna' : 'leva'} ${back ? 'zadnja' : 'prednja'}`;
    if (s.legs === 'purchased') {
      add(name, x, 0, z, legX, h - t, legZ, 0, 0, { visual: true });
    } else if (s.legs === 'lshape') {
      const plateZ = back ? z + legZ - t : z;
      const plateX = right ? x + legX - t : x;
      add(`${name} — prvi krak`, x, 0, plateZ, legX, h - t, t, legX, h - t,
        { edges: { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2' } });
      add(`${name} — drugi krak`, plateX, 0, back ? z : z + t, t, h - t, legZ - t, legZ - t, h - t,
        { edges: { [back ? 'edge_left' : 'edge_right']: 'ABS2', edge_front: 'ABS2' } });
    } else {
      const count = s.legs === 'layered' ? s.legLayers : 1;
      for (let layer = 0; layer < count; layer++) {
        add(`${name} — sloj ${layer + 1}`, x + layer * t, 0, z, t, h - t, legZ, legZ, h - t,
          { edges: { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2' } });
      }
    }
  }
  const braceY = h - t - s.braceHeight;
  for (const [label, z] of [['Prednji', s.insetZ], ['Zadnji', d - s.insetZ - t]]) {
    add(`${label} veznik`, s.insetX + legX, braceY, z, g.spaceLength, s.braceHeight, t, g.spaceLength, s.braceHeight,
      { edges: { edge_front: 'ABS2' } });
  }
  const sideLength = d - 2 * (s.insetZ + legZ);
  for (const [label, x] of [['Levi', s.insetX], ['Desni', w - s.insetX - t]]) {
    add(`${label} veznik`, x, braceY, s.insetZ + legZ, t, s.braceHeight, sideLength, sideLength, s.braceHeight,
      { edges: { edge_front: 'ABS2' } });
  }
  if (s.extension === 'extendable') {
    const fit = diningTableStorageFit({
      insertLength: s.insertLength, insertDepth: d, insertThickness: t,
      spaceLength: g.spaceLength, spaceDepth: g.spaceDepth,
      spaceHeight: s.braceHeight - s.mechanismHeight,
      clearanceLength: s.clearanceX, clearanceDepth: s.clearanceZ, clearanceHeight: s.clearanceHeight,
      supportHeight: s.support === 'rails' ? t : s.supportHeight, railWidth: s.support === 'rails' ? s.railWidth : 0,
      railBearing: s.support === 'rails' ? s.railBearing : 0
    });
    const orientation = fit.orientations[0];
    const x = s.insetX + legX + (g.spaceLength - orientation.length) / 2;
    const z = s.insetZ + t + (g.spaceDepth - orientation.depth) / 2;
    const y = h - t - s.mechanismHeight - s.clearanceHeight - t;
    topSection(sections[2], x, z, y, orientation.rotated);
    if (s.support === 'rails') {
      for (const [label, railZ] of [['Prednji', s.insetZ + t], ['Zadnji', d - s.insetZ - t - s.railWidth]]) {
        add(`${label} nosač umetka`, s.insetX + legX, y - t, railZ, g.spaceLength, t, s.railWidth, g.spaceLength, s.railWidth,
          { edges: { edge_front: 'ABS2' } });
      }
    }
  }
  if (expanded && s.extension === 'extendable') {
    for (let i = parts.length - 1; i >= 0; i--) {
      if (parts[i].name.startsWith('Umetak')) parts.splice(i, 1);
      else if (parts[i].name.startsWith('Desna ploča')) parts[i].x += s.insertLength;
      else if (!parts[i].name.startsWith('Leva ploča')) parts[i].x += s.insertLength / 2;
    }
    topSection(sections[2], w / 2, 0, h - t, false);
  }
  return { parts, width: w + (expanded && s.extension === 'extendable' ? s.insertLength : 0), height: h, depth: d };
}

const diningOriginalNormalized = normalized;
normalized = function (values, old = {}) {
  const result = diningOriginalNormalized(values, old);
  if (result?.type === 'Trpezarijski sto') {
    result.diningTable = diningTableSettings(values, old);
    result.doors = result.drawers = result.partitions = result.shelves = 0;
  }
  return result;
};
const diningOriginalPartsFor = partsFor;
partsFor = function (element) {
  if (element.type !== 'Trpezarijski sto') return diningOriginalPartsFor(element);
  const errors = diningTableValidation(element);
  if (errors.length) {
    console.error('Krojna lista trpezarijskog stola nije dostupna:', errors);
    return [];
  }
  return diningTableModel(element).parts.filter(part => !part.visual).map(part => ({
    ...base(part.name, 'corpus', part.cutWidth, part.cutHeight, 1, part.edges),
    materialId: part.materialId, material: materialName(part.materialId), linear: !!part.linear
  }));
};

function drawDiningTable(ctx, element, x, y, width, height, projection) {
  if (diningTableValidation(element).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja trpezarijskog stola.', x, y);
    return;
  }
  const model = diningTableModel(element);
  const horizontal = projection === 'side' ? model.depth : model.width;
  const vertical = projection === 'top' ? model.depth : model.height;
  const scale = Math.min(width / horizontal, height / vertical);
  ctx.save();
  const ordered = projection === 'top' ? model.parts.slice().sort((a, b) => a.y - b.y) : model.parts;
  for (const part of ordered) {
    const px = x + (projection === 'side' ? part.z : part.x) * scale;
    const py = y + (projection === 'top' ? part.z : model.height - part.y - part.height) * scale;
    const pw = (projection === 'side' ? part.depth : part.width) * scale;
    const ph = (projection === 'top' ? part.depth : part.height) * scale;
    materialPaint(ctx, material(part.materialId), px, py, pw, ph, 1);
    ctx.strokeStyle = '#34495e';
    ctx.strokeRect(px, py, pw, ph);
  }
  ctx.restore();
}
const diningOriginalInterior = drawInterior, diningOriginalFront = drawFront;
drawInterior = function (ctx, e, x, y, w, h) {
  return e.type === 'Trpezarijski sto' ? drawDiningTable(ctx, e, x, y, w, h, 'front') : diningOriginalInterior(ctx, e, x, y, w, h);
};
drawFront = function (ctx, e, x, y, w, h) {
  return e.type === 'Trpezarijski sto' ? drawDiningTable(ctx, e, x, y, w, h, 'front') : diningOriginalFront(ctx, e, x, y, w, h);
};
const diningOriginalFrontDimensions = drawFrontDimensions;
drawFrontDimensions = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Trpezarijski sto') return diningOriginalFrontDimensions(ctx, e, x, y, w, h);
  dimArrow(ctx, x, y - 24, x + w, y - 24, `${e.width} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + h, `${e.height} mm`);
};
const diningOriginalSide = drawSideView, diningOriginalTop = drawTopView;
const diningOriginalTechnicalSide = drawTechnicalSide, diningOriginalTechnicalTop = drawTechnicalTop;
function drawDiningDimensioned(ctx, e, x, y, w, h, view) {
  drawDiningTable(ctx, e, x, y, w, h, view);
  const horizontal = view === 'side' ? e.depth : e.width;
  const vertical = view === 'side' ? e.height : e.depth;
  const scale = Math.min(w / horizontal, h / vertical);
  dimArrow(ctx, x, y - 22, x + horizontal * scale, y - 22, `${horizontal} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + vertical * scale, `${vertical} mm`);
}
drawSideView = function (ctx, e, x, y, w, h) {
  return e.type === 'Trpezarijski sto' ? drawDiningDimensioned(ctx, e, x, y, w, h, 'side') : diningOriginalSide(ctx, e, x, y, w, h);
};
drawTopView = function (ctx, e, x, y, w, h) {
  return e.type === 'Trpezarijski sto' ? drawDiningDimensioned(ctx, e, x, y, w, h, 'top') : diningOriginalTop(ctx, e, x, y, w, h);
};
drawTechnicalSide = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Trpezarijski sto') return diningOriginalTechnicalSide(ctx, e, x, y, w, h);
  technicalViewTitle(ctx, 'BOČNI POGLED', x, y - 40);
  return drawDiningDimensioned(ctx, e, x, y, w, h, 'side');
};
drawTechnicalTop = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Trpezarijski sto') return diningOriginalTechnicalTop(ctx, e, x, y, w, h);
  technicalViewTitle(ctx, 'POGLED ODOZGO', x, y - 40);
  return drawDiningDimensioned(ctx, e, x, y, w, h, 'top');
};
const diningOriginal3D = cabinet3DModelData;
cabinet3DModelData = function (element, showFronts = false) {
  if (element?.type !== 'Trpezarijski sto') return diningOriginal3D(element, showFronts);
  if (diningTableValidation(element).length) return { parts: [], width: element.width, height: element.height, depth: element.depth };
  const expanded = !!element.id && !!document.querySelector('#diningExpanded')?.checked && element.id === window.element()?.id;
  const model = diningTableModel(element, expanded);
  return { ...model, parts: model.parts.map(part => ({ ...part, kind: 'corpus',
    color: cabinet3DColor(material(part.materialId)?.baseColor, [0.76, 0.68, 0.56]) })) };
};
window.cabinet3DModelData = cabinet3DModelData;
document.querySelector('#diningExpanded').addEventListener('change', () => renderCabinet3D(element()));
const diningOriginalRender3D = renderCabinet3D;
renderCabinet3D = function (element) {
  const toggle = document.querySelector('#diningExpandedLabel');
  if (toggle) toggle.hidden = element?.type !== 'Trpezarijski sto' || element.diningTable?.extension !== 'extendable';
  if (element?.type === 'Trpezarijski sto' && diningTableValidation(element).length) {
    cabinet3DStatus('3D prikaz nije dostupan: proverite podešavanja trpezarijskog stola.');
    return;
  }
  return diningOriginalRender3D(element);
};
const diningOriginalTechnicalData = technicalDimensionData;
technicalDimensionData = function (element) {
  const data = diningOriginalTechnicalData(element);
  if (element.type !== 'Trpezarijski sto') return data;
  const g = diningTableGeometry(element);
  data.construction.carcassHeight = g.height - g.t;
  data.construction.usableHeight = g.height - g.t;
  data.construction.innerWidth = g.spaceLength;
  data.hardware = [
    g.s.legs === 'purchased' ? g.s.legHardwareId : '',
    g.s.extension === 'extendable' ? g.s.extensionHardwareId : '',
    g.s.extension === 'extendable' && g.s.support === 'hardware' ? g.s.supportHardwareId : ''
  ]
    .map(id => hardwareById(id)).filter(Boolean).map(item => ({ item, fields: ['sto'] }));
  return data;
};
const diningOriginalHardware = renderHardware;
renderHardware = function () {
  diningOriginalHardware();
  const tables = db.elements.filter(element => element.projectId === projectId && element.type === 'Trpezarijski sto');
  if (!tables.length) return;
  const body = $('#hardwareBody');
  if (body.textContent.trim() === 'Nema podataka.') body.textContent = '';
  const summary = body.querySelector('.price-summary');
  if (summary) summary.append(' (bez okova trpezarijskih stolova)');
  const rows = tables.flatMap(element => quoteHardwareLinesForElement(element).map(line => {
    const known = quoteEnteredPrice(line);
    return `<tr><td>${esc(element.name)}</td><td>${esc(line.name)}</td><td>${line.qty} ${esc(line.unit)}</td><td>${known ? `${Number(line.price).toFixed(2)} €` : 'Nije uneta'}</td><td>${known ? `${(line.qty * Number(line.price)).toFixed(2)} €` : 'Nije poznata'}</td></tr>`;
  })).join('');
  body.insertAdjacentHTML('beforeend', `<h3>Okov trpezarijskih stolova</h3>${rows ? `<table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jed. cena</th><th>Vrednost</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Nisu izabrani gotovi okovi.</p>'}<p>Stabilnost, spojeve, okove i pristup umetku proverava proizvođač.</p>`);
};
