'use strict';

const DESK_BRACE_HEIGHT = 100;
const DESK_FRONT_GAP = 3;

function deskSettingsFromValues(values, old = {}) {
  const previous = old.desk || {};
  const number = (name, fallback) => values[name] === undefined ? fallback : Number(values[name]);
  const text = (name, fallback) => values[name] === undefined ? fallback : String(values[name]);
  return {
    wideDrawer: text('deskWideDrawer', previous.wideDrawer ? 'yes' : 'no') === 'yes',
    wideHeight: number('deskWideHeight', previous.wideHeight ?? 160),
    leftMode: text('deskLeftMode', previous.leftMode || 'none'),
    leftWidth: number('deskLeftWidth', previous.leftWidth ?? 400),
    leftCount: number('deskLeftCount', previous.leftCount ?? 2),
    rightMode: text('deskRightMode', previous.rightMode || 'none'),
    rightWidth: number('deskRightWidth', previous.rightWidth ?? 400),
    rightCount: number('deskRightCount', previous.rightCount ?? 2),
    slideLength: number('deskSlideLength', previous.slideLength ?? 450),
    slideClearance: number('deskSlideClearance', previous.slideClearance ?? 12.7),
    sliderHardwareId: text('deskSliderHardwareId', previous.sliderHardwareId || ''),
    handleHardwareId: text('deskHandleHardwareId', previous.handleHardwareId || ''),
    shelfSupportHardwareId: text('deskShelfSupportHardwareId', previous.shelfSupportHardwareId || '')
  };
}

function deskCounts(settings) {
  const blocks = [settings.leftMode, settings.rightMode];
  return {
    drawers: (settings.wideDrawer ? 1 : 0) +
      (blocks[0] === 'drawers' ? settings.leftCount : 0) +
      (blocks[1] === 'drawers' ? settings.rightCount : 0),
    shelves: (blocks[0] === 'shelves' ? settings.leftCount : 0) +
      (blocks[1] === 'shelves' ? settings.rightCount : 0)
  };
}

function deskEditorMarkup(seed) {
  const s = deskSettingsFromValues({}, seed);
  const select = (label, name, value, options) => `<div class="field"><label>${label}</label><select name="${name}">${options.map(([id, title]) => `<option value="${esc(id)}" ${value === id ? 'selected' : ''}>${esc(title)}</option>`).join('')}</select></div>`;
  const number = (label, name, value) => `<div class="field"><label>${label}</label><input name="${name}" type="number" step="any" value="${esc(value)}"></div>`;
  const modes = [['none', 'Bez bloka'], ['shelves', 'Police'], ['drawers', 'Fioke']];
  return `<p>Zadnji veznik: ${DESK_BRACE_HEIGHT} mm. Ploča leži preko stranica; bočni blokovi su ispod široke fioke kada je uključena.</p>
    ${select('Široka fioka ispod ploče', 'deskWideDrawer', s.wideDrawer ? 'yes' : 'no', [['no', 'Bez široke fioke'], ['yes', 'Jedna široka fioka']])}
    ${number('Visina zone široke fioke (mm)', 'deskWideHeight', s.wideHeight)}
    ${select('Leva strana', 'deskLeftMode', s.leftMode, modes)}
    ${number('Spoljašnja širina levog bloka (mm)', 'deskLeftWidth', s.leftWidth)}
    ${number('Broj polica ili fioka levo', 'deskLeftCount', s.leftCount)}
    ${select('Desna strana', 'deskRightMode', s.rightMode, modes)}
    ${number('Spoljašnja širina desnog bloka (mm)', 'deskRightWidth', s.rightWidth)}
    ${number('Broj polica ili fioka desno', 'deskRightCount', s.rightCount)}
    ${number('Dužina klizača svih fioka (mm)', 'deskSlideLength', s.slideLength)}
    ${number('Bočni zazor klizača po strani (mm)', 'deskSlideClearance', s.slideClearance)}
    <div class="field"><label>Artikal klizača (par)</label><select name="deskSliderHardwareId">${hardwareOptions('slider', s.sliderHardwareId)}</select></div>
    <div class="field"><label>Ručka fioke</label><select name="deskHandleHardwareId">${hardwareOptions('handle', s.handleHardwareId)}</select></div>
    <div class="field"><label>Nosač police</label><select name="deskShelfSupportHardwareId">${hardwareOptions('shelf_support', s.shelfSupportHardwareId)}</select></div>
    <p>Za sve fioke koristite iste bočne klizače, sa cenom za par. Unete mere moraju odgovarati izabranom artiklu; skriveni donji klizači nisu podržani. Proverite dozvoljenu širinu i nosivost klizača, posebno za široku fioku. Povezivanje ploča i stabilnost proverava proizvođač.</p>`;
}

function deskValidation(element) {
  const settings = element.desk || deskSettingsFromValues({}, element);
  const errors = [];
  const add = (field, message) => errors.push({ field, message });
  const t = Number(material(element.corpusMaterialId)?.thickness);
  const backT = Number(material(element.backMaterialId)?.thickness);
  const frontT = Number(material(element.frontMaterialId)?.thickness);
  for (const [field, id] of [['corpusMaterialId', element.corpusMaterialId], ['frontMaterialId', element.frontMaterialId], ['backMaterialId', element.backMaterialId]]) {
    if (!material(id)) add(field, 'Izaberite postojeći materijal.');
  }
  if (!(t > 0) || !Number.isFinite(t)) add('corpusMaterialId', 'Materijal korpusa mora imati pozitivnu debljinu.');
  if (!(frontT > 0) || !Number.isFinite(frontT)) add('frontMaterialId', 'Materijal fronta mora imati pozitivnu debljinu.');
  if (!(backT > 0) || !Number.isFinite(backT)) add('backMaterialId', 'Materijal dna fioka mora imati pozitivnu debljinu.');
  if (!(t > 0 && frontT > 0 && backT > 0)) return errors;
  const w = Number(element.width), h = Number(element.height), d = Number(element.depth);
  if (!Number.isFinite(w) || !(w > 2 * t)) add('width', 'Širina mora biti konačna i veća od dve debljine stranice.');
  if (!Number.isFinite(h) || !(h > t + DESK_BRACE_HEIGHT)) add('height', 'Visina mora biti konačna i veća od debljine ploče i zadnjeg veznika.');
  if (!Number.isFinite(d) || !(d > 2 * t)) add('depth', 'Dubina mora biti konačna i veća od dve debljine materijala.');
  if (settings.wideDrawer && (!Number.isFinite(settings.wideHeight) || settings.wideHeight < DESK_BRACE_HEIGHT)) {
    add('deskWideHeight', `Visina široke fioke mora biti najmanje ${DESK_BRACE_HEIGHT} mm zbog zadnjeg veznika.`);
  }
  const wideHeight = settings.wideDrawer ? settings.wideHeight : 0;
  const sectionHeight = h - t - wideHeight - (settings.wideDrawer ? t : 0);
  if (!(sectionHeight > t)) add('height', 'Ispod fioke i ploče mora ostati prostora za bočne blokove i noge.');
  let occupied = 0;
  for (const [side, label] of [['left', 'levi'], ['right', 'desni']]) {
    const mode = settings[`${side}Mode`], width = settings[`${side}Width`], count = settings[`${side}Count`];
    if (!['none', 'shelves', 'drawers'].includes(mode)) add(`desk${side === 'left' ? 'Left' : 'Right'}Mode`, 'Izaberite vrstu bočnog bloka.');
    if (mode === 'none') continue;
    const prefix = side === 'left' ? 'deskLeft' : 'deskRight';
    if (!Number.isFinite(width) || width <= 2 * t + 60) add(`${prefix}Width`, `Širina ${label}og bloka mora ostaviti najmanje 60 mm između stranica.`);
    else occupied += width - t;
    if (!Number.isInteger(count) || count < 1 || count > 8) add(`${prefix}Count`, `Broj stavki za ${label} blok mora biti ceo broj od 1 do 8.`);
    if (mode === 'drawers' && Number.isInteger(count) && count > 0 && (sectionHeight - t) / count <= 2 * DESK_FRONT_GAP + 20) {
      add(`${prefix}Count`, `Nema dovoljno visine za fioke u ${label}om bloku.`);
    }
    if (mode === 'shelves' && Number.isInteger(count) && sectionHeight - t <= count * t) {
      add(`${prefix}Count`, `Nema dovoljno visine za police u ${label}om bloku.`);
    }
  }
  if (w - 2 * t - occupied <= 0) add('width', 'Bočni blokovi ne smeju da zatvore prostor između stranica stola.');
  const counts = deskCounts(settings);
  if (counts.drawers) {
    if (!Number.isFinite(settings.slideLength) || settings.slideLength <= 2 * t || settings.slideLength > d - t - frontT) add('deskSlideLength', 'Dužina klizača mora stati iza fronta, ispred zadnjeg veznika, i biti veća od dve debljine korpusa.');
    if (!Number.isFinite(settings.slideClearance) || settings.slideClearance <= 0) add('deskSlideClearance', 'Bočni zazor klizača mora biti pozitivan broj.');
    const openings = [];
    if (settings.wideDrawer) openings.push(w - 2 * t);
    if (settings.leftMode === 'drawers') openings.push(settings.leftWidth - 2 * t);
    if (settings.rightMode === 'drawers') openings.push(settings.rightWidth - 2 * t);
    if (openings.some(opening => opening - 2 * settings.slideClearance <= 2 * t)) add('deskSlideClearance', 'Zazor klizača ne ostavlja mesta za kutiju fioke.');
    const slotHeights = [];
    if (settings.wideDrawer) slotHeights.push(wideHeight);
    if (settings.leftMode === 'drawers' && settings.leftCount > 0) slotHeights.push((sectionHeight - t) / settings.leftCount);
    if (settings.rightMode === 'drawers' && settings.rightCount > 0) slotHeights.push((sectionHeight - t) / settings.rightCount);
    if (slotHeights.some(slot => Math.min(120, slot - 2 * DESK_FRONT_GAP - 20) < backT)) add('backMaterialId', 'Dno fioke ne sme biti deblje od visine njene kutije.');
  }
  for (const [key, category, field] of [['sliderHardwareId', 'slider', 'deskSliderHardwareId'], ['handleHardwareId', 'handle', 'deskHandleHardwareId'], ['shelfSupportHardwareId', 'shelf_support', 'deskShelfSupportHardwareId']]) {
    const id = settings[key];
    if (id && hardwareById(id)?.category !== category) add(field, 'Izaberite postojeći artikal odgovarajuće vrste.');
  }
  const slider = counts.drawers && hardwareById(settings.sliderHardwareId);
  if (slider?.category === 'slider') {
    if (slider.unit !== 'par') add('deskSliderHardwareId', 'Artikal klizača mora imati cenu po paru.');
    if (+slider.length > 0 && Math.abs(+slider.length - settings.slideLength) > 0.01) add('deskSlideLength', 'Dužina mora odgovarati izabranom artiklu klizača.');
    if (+slider.sideClearance > 0 && Math.abs(+slider.sideClearance - settings.slideClearance) > 0.01) add('deskSlideClearance', 'Zazor mora odgovarati izabranom artiklu klizača.');
  }
  for (const [id, active, field] of [[settings.handleHardwareId, counts.drawers, 'deskHandleHardwareId'], [settings.shelfSupportHardwareId, counts.shelves, 'deskShelfSupportHardwareId']]) {
    const item = active && hardwareById(id);
    if (item && item.unit !== 'kom') add(field, 'Za ovaj artikal potrebna je cena po komadu.');
  }
  return errors;
}

function addPanelDrawer(add, name, x, y, openingWidth, slotHeight, depth, frontThickness, corpusThickness, bottomThickness, slideLength, slideClearance) {
  const t = corpusThickness, boxWidth = openingWidth - 2 * slideClearance;
  const boxHeight = Math.min(120, slotHeight - 2 * DESK_FRONT_GAP - 20);
  const boxX = x + slideClearance, boxY = y + (slotHeight - boxHeight) / 2, boxZ = depth - frontThickness - slideLength;
  const sideEdge = { edge_top: 'ABS2', edge_top_dimension: 'width' };
  add(`${name} — leva stranica kutije`, boxX, boxY, boxZ, t, boxHeight, slideLength, slideLength, boxHeight, 'corpus', sideEdge);
  add(`${name} — desna stranica kutije`, boxX + boxWidth - t, boxY, boxZ, t, boxHeight, slideLength, slideLength, boxHeight, 'corpus', sideEdge);
  add(`${name} — prednja stranica kutije`, boxX + t, boxY, boxZ + slideLength - t, boxWidth - 2 * t, boxHeight, t, boxWidth - 2 * t, boxHeight, 'corpus', sideEdge);
  add(`${name} — zadnja stranica kutije`, boxX + t, boxY, boxZ, boxWidth - 2 * t, boxHeight, t, boxWidth - 2 * t, boxHeight, 'corpus', sideEdge);
  add(`${name} — dno`, boxX + t, boxY, boxZ + t, boxWidth - 2 * t, bottomThickness, slideLength - 2 * t, boxWidth - 2 * t, slideLength - 2 * t, 'back', {});
  add(`${name} — front`, x + DESK_FRONT_GAP, y + DESK_FRONT_GAP, depth - frontThickness, openingWidth - 2 * DESK_FRONT_GAP, slotHeight - 2 * DESK_FRONT_GAP, frontThickness, openingWidth - 2 * DESK_FRONT_GAP, slotHeight - 2 * DESK_FRONT_GAP, 'front', { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2', edge_back: 'ABS2' }, true);
}

function deskModel(element) {
  const s = element.desk || deskSettingsFromValues({}, element), t = +material(element.corpusMaterialId).thickness;
  const backT = +material(element.backMaterialId).thickness;
  const frontT = +material(element.frontMaterialId).thickness;
  const w = +element.width, h = +element.height, d = +element.depth;
  const wideHeight = s.wideDrawer ? s.wideHeight : 0;
  const blockHeight = h - t - wideHeight - (s.wideDrawer ? t : 0);
  const parts = [];
  function add(name, x, y, z, width, height, depth, cutWidth, cutHeight, type, edges, front = false) {
    parts.push({ name, x, y, z, width, height, depth, cutWidth, cutHeight, type, edges, front });
  }
  add('Radna ploča', 0, h - t, 0, w, t, d, w, d, 'corpus', { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2', edge_back: 'ABS2' });
  add('Leva stranica stola', 0, 0, 0, t, h - t, d, h - t, d, 'corpus', { edge_front: 'ABS2' });
  add('Desna stranica stola', w - t, 0, 0, t, h - t, d, h - t, d, 'corpus', { edge_front: 'ABS2' });
  add('Zadnji veznik', t, h - t - DESK_BRACE_HEIGHT, 0, w - 2 * t, DESK_BRACE_HEIGHT, t, w - 2 * t, DESK_BRACE_HEIGHT, 'corpus', { edge_top: 'ABS2', edge_top_dimension: 'width' });
  if (s.wideDrawer) {
    add('Ploča ispod široke fioke', t, blockHeight, 0, w - 2 * t, t, d, w - 2 * t, d, 'corpus', { edge_front: 'ABS2' });
  }
  function drawer(name, x, y, openingWidth, slotHeight) {
    addPanelDrawer(add, name, x, y, openingWidth, slotHeight, d, frontT, t, backT, s.slideLength, s.slideClearance);
  }
  if (s.wideDrawer) drawer('Široka fioka', t, blockHeight + t, w - 2 * t, wideHeight);
  for (const [side, label] of [['left', 'Levi'], ['right', 'Desni']]) {
    const mode = s[`${side}Mode`], blockWidth = s[`${side}Width`], count = s[`${side}Count`];
    if (mode === 'none') continue;
    const x = side === 'left' ? t : w - blockWidth + t;
    const inside = blockWidth - 2 * t;
    const dividerX = side === 'left' ? blockWidth - t : w - blockWidth;
    add(`${label} blok — pregrada`, dividerX, 0, t, t, blockHeight, d - t, blockHeight, d - t, 'corpus', { edge_front: 'ABS2' });
    add(`${label} blok — dno`, x, 0, t, inside, t, d - t, inside, d - t, 'corpus', { edge_front: 'ABS2' });
    if (mode === 'shelves') {
      for (let i = 1; i <= count; i++) {
        const y = t + (blockHeight - t - count * t) * i / (count + 1) + (i - 1) * t;
        add(`${label} blok — polica ${i}`, x, y, t, inside, t, d - t, inside, d - t, 'corpus', { edge_front: 'ABS2' });
      }
    } else {
      const slot = (blockHeight - t) / count;
      for (let i = 0; i < count; i++) drawer(`${label} blok — fioka ${i + 1}`, x, t + (count - i - 1) * slot, inside, slot);
    }
  }
  return { parts, width: w, height: h, depth: d };
}

const deskOriginalNormalized = normalized;
normalized = function (values, old = {}) {
  const result = deskOriginalNormalized(values, old);
  if (result?.type === 'Radni sto') {
    result.desk = deskSettingsFromValues(values, old);
    result.doors = 0;
    result.drawers = 0;
    result.partitions = 0;
    result.shelves = 0;
  }
  return result;
};

const deskOriginalPartsFor = partsFor;
partsFor = function (element) {
  if (element.type !== 'Radni sto') return deskOriginalPartsFor(element);
  const errors = deskValidation(element);
  if (errors.length) {
    console.error('Krojna lista radnog stola nije dostupna:', errors);
    return [];
  }
  return deskModel(element).parts.map(part => ({
    ...base(part.name, part.type, part.cutWidth, part.cutHeight, 1, part.edges),
    material: materialName(part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId)
  }));
};

function drawDeskFront(ctx, element, x, y, width, height, showFronts) {
  if (deskValidation(element).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite dimenzije i podešavanja radnog stola.', x, y);
    return;
  }
  const model = deskModel(element);
  const sx = width / model.width, sy = height / model.height;
  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(x, y, width, height);
  for (const part of model.parts) {
    if (part.name.includes('kutije') || part.name.endsWith(' — dno') && part.type === 'back') continue;
    if (part.front && !showFronts) continue;
    const px = x + part.x * sx, py = y + (model.height - part.y - part.height) * sy;
    const pw = part.width * sx, ph = part.height * sy;
    const id = part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId;
    materialPaint(ctx, material(id), px, py, pw, ph, 1);
    ctx.strokeStyle = '#34495e';
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
  }
  ctx.restore();
}

const deskOriginalDrawInterior = drawInterior;
drawInterior = function (ctx, element, x, y, width, height) {
  if (element.type === 'Radni sto') return drawDeskFront(ctx, element, x, y, width, height, false);
  return deskOriginalDrawInterior(ctx, element, x, y, width, height);
};
const deskOriginalDrawFront = drawFront;
drawFront = function (ctx, element, x, y, width, height) {
  if (element.type === 'Radni sto') return drawDeskFront(ctx, element, x, y, width, height, true);
  return deskOriginalDrawFront(ctx, element, x, y, width, height);
};
const deskOriginalDrawFrontDimensions = drawFrontDimensions;
drawFrontDimensions = function (ctx, element, x, y, width, height) {
  if (element.type !== 'Radni sto') return deskOriginalDrawFrontDimensions(ctx, element, x, y, width, height);
  dimArrow(ctx, x, y - 24, x + width, y - 24, `${element.width} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + height, `${element.height} mm`);
};

function drawDeskSide(ctx, element, x, y, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / (element.depth + 60), maxHeight / element.height);
  const width = element.depth * scale, height = element.height * scale;
  materialPaint(ctx, material(element.corpusMaterialId), x, y, width, height, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, width, height);
  dimArrow(ctx, x, y - 20, x + width, y - 20, `${element.depth} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + height, `${element.height} mm`);
}
function drawDeskTop(ctx, element, x, y, maxWidth, maxHeight) {
  const scale = Math.min(maxWidth / element.width, maxHeight / (element.depth + 45));
  const width = element.width * scale, depth = element.depth * scale;
  materialPaint(ctx, material(element.corpusMaterialId), x, y, width, depth, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, width, depth);
  dimArrow(ctx, x, y - 22, x + width, y - 22, `${element.width} mm`);
  dimArrow(ctx, x + width + 28, y, x + width + 28, y + depth, `${element.depth} mm`);
}
const deskOriginalSide = drawSideView, deskOriginalTop = drawTopView;
drawSideView = function (ctx, element, x, y, width, height) {
  if (element.type === 'Radni sto') return drawDeskSide(ctx, element, x, y, width, height);
  return deskOriginalSide(ctx, element, x, y, width, height);
};
drawTopView = function (ctx, element, x, y, width, height) {
  if (element.type === 'Radni sto') return drawDeskTop(ctx, element, x, y, width, height);
  return deskOriginalTop(ctx, element, x, y, width, height);
};
const deskOriginalTechnicalSide = drawTechnicalSide, deskOriginalTechnicalTop = drawTechnicalTop;
drawTechnicalSide = function (ctx, element, x, y, width, height) {
  if (element.type === 'Radni sto') return drawDeskSide(ctx, element, x, y, width, height);
  return deskOriginalTechnicalSide(ctx, element, x, y, width, height);
};
drawTechnicalTop = function (ctx, element, x, y, width, height) {
  if (element.type === 'Radni sto') return drawDeskTop(ctx, element, x, y, width, height);
  return deskOriginalTechnicalTop(ctx, element, x, y, width, height);
};

const deskOriginal3DModel = cabinet3DModelData;
cabinet3DModelData = function (element, showFronts = false) {
  if (element?.type !== 'Radni sto') return deskOriginal3DModel(element, showFronts);
  if (deskValidation(element).length) return { parts: [], width: element.width, height: element.height, depth: element.depth };
  const model = deskModel(element);
  return { ...model, parts: model.parts.filter(part => showFronts || !part.front).map(part => {
    const materialId = part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId;
    return { ...part, materialId, kind: part.type, color: cabinet3DColor(material(materialId)?.baseColor, [0.76, 0.68, 0.56]) };
  }) };
};
window.cabinet3DModelData = cabinet3DModelData;
const deskOriginalRender3D = renderCabinet3D;
renderCabinet3D = function (element) {
  if (element?.type === 'Radni sto' && deskValidation(element).length) {
    cabinet3DStatus('3D prikaz nije dostupan: proverite dimenzije i podešavanja radnog stola.');
    return;
  }
  return deskOriginalRender3D(element);
};

const deskOriginalTechnicalData = technicalDimensionData;
technicalDimensionData = function (element) {
  const data = deskOriginalTechnicalData(element);
  if (element.type !== 'Radni sto') return data;
  const t = +(material(element.corpusMaterialId)?.thickness || 0);
  const settings = element.desk || deskSettingsFromValues({}, element);
  data.construction.carcassHeight = element.height - t;
  data.construction.usableHeight = element.height - t - (settings.wideDrawer ? settings.wideHeight + t : 0);
  data.hardware = ['sliderHardwareId', 'handleHardwareId', 'shelfSupportHardwareId']
    .map(key => hardwareById(settings[key]))
    .filter(Boolean)
    .map(item => ({ item, fields: ['sto'] }));
  return data;
};

const deskOriginalHardware = renderHardware;
renderHardware = function () {
  deskOriginalHardware();
  const desks = db.elements.filter(element => element.projectId === projectId && element.type === 'Radni sto');
  if (!desks.length) return;
  const body = $('#hardwareBody');
  if (body.textContent.trim() === 'Nema podataka.') body.textContent = '';
  const summary = body.querySelector('.price-summary');
  if (summary) summary.append(' (bez okova radnih stolova)');
  const rows = desks.flatMap(element => quoteHardwareLinesForElement(element).map(line => {
    const price = quoteOptionalNumber(line.price);
    const known = line.priceSet !== false && price !== null && price >= 0;
    return `<tr><td>${esc(element.name)}</td><td>${esc(line.name)}</td><td>${line.qty} ${esc(line.unit)}</td><td>${known ? `${price.toFixed(2)} €` : 'Nije uneta'}</td><td>${known ? `${(line.qty * price).toFixed(2)} €` : 'Nije poznata'}</td></tr>`;
  })).join('');
  body.insertAdjacentHTML('beforeend', `<h3>Okov radnih stolova</h3>${rows ? `<table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jed. cena</th><th>Vrednost</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Nisu potrebni klizači, ručke ili nosači polica.</p>'}<p>Spojni okov i nosivost klizača nisu automatski određeni.</p>`);
};
