'use strict';

function bedsideSettingsFromValues(values, old = {}) {
  const previous = old.bedside || {};
  const number = (name, fallback) => values[name] === undefined ? fallback : Number(values[name]);
  const text = (name, fallback) => values[name] === undefined ? fallback : String(values[name]);
  return {
    mode: text('bedsideMode', previous.mode || 'drawers'),
    drawerCount: number('bedsideDrawerCount', previous.drawerCount ?? 2),
    shelfCount: number('bedsideShelfCount', previous.shelfCount ?? 1),
    slideLength: number('bedsideSlideLength', previous.slideLength ?? 350),
    slideClearance: number('bedsideSlideClearance', previous.slideClearance ?? 12.7),
    sliderHardwareId: text('bedsideSliderHardwareId', previous.sliderHardwareId || ''),
    hingeHardwareId: text('bedsideHingeHardwareId', previous.hingeHardwareId || ''),
    handleHardwareId: text('bedsideHandleHardwareId', previous.handleHardwareId || ''),
    shelfSupportHardwareId: text('bedsideShelfSupportHardwareId', previous.shelfSupportHardwareId || '')
  };
}

function bedsideEditorMarkup(seed) {
  const s = bedsideSettingsFromValues({}, seed);
  const number = (label, name, value, mode) => `<div class="field" data-bedside-mode="${mode}"><label>${label}</label><input name="${name}" type="number" step="any" value="${esc(value)}"></div>`;
  const hardware = (label, name, category, value, mode) => `<div class="field" data-bedside-mode="${mode}"><label>${label}</label><select name="${name}">${hardwareOptions(category, value)}</select></div>`;
  return `<p>Stranice su do poda, gornja i donja ploča su između stranica, a leđa i frontovi uvučeni. Proverite spojeve i stabilnost konstrukcije.</p>
    <div class="field"><label>Raspored</label><select name="bedsideMode">
      ${[['drawers', 'Fioke'], ['door', 'Vrata i police'], ['open', 'Otvorene police']].map(([value, label]) => `<option value="${value}" ${s.mode === value ? 'selected' : ''}>${label}</option>`).join('')}
    </select></div>
    ${number('Broj fioka', 'bedsideDrawerCount', s.drawerCount, 'drawers')}
    ${number('Broj polica', 'bedsideShelfCount', s.shelfCount, 'door open')}
    ${number('Dužina bočnih klizača (mm)', 'bedsideSlideLength', s.slideLength, 'drawers')}
    ${number('Bočni zazor klizača po strani (mm)', 'bedsideSlideClearance', s.slideClearance, 'drawers')}
    ${hardware('Klizač (cena za par)', 'bedsideSliderHardwareId', 'slider', s.sliderHardwareId, 'drawers')}
    ${hardware('Šarka (cena po komadu)', 'bedsideHingeHardwareId', 'hinge', s.hingeHardwareId, 'door')}
    ${hardware('Ručka (cena po komadu)', 'bedsideHandleHardwareId', 'handle', s.handleHardwareId, 'drawers door')}
    ${hardware('Nosač police (cena po komadu)', 'bedsideShelfSupportHardwareId', 'shelf_support', s.shelfSupportHardwareId, 'door open')}
    <p>Za fioke su predviđeni bočni klizači, ne skriveni donji. Unete mere moraju odgovarati izabranom klizaču; za uvučena vrata izaberite odgovarajuće šarke. Proizvođač proverava nosivost i montažu. Spojni okov unesite ručno u potrošni materijal.</p>`;
}

function bedsideValidation(element) {
  const s = element.bedside || bedsideSettingsFromValues({}, element), errors = [];
  const add = (field, message) => errors.push({ field, message });
  const t = Number(material(element.corpusMaterialId)?.thickness);
  const frontT = Number(material(element.frontMaterialId)?.thickness);
  const backT = Number(material(element.backMaterialId)?.thickness);
  for (const [field, thickness] of [['corpusMaterialId', t], ['frontMaterialId', frontT], ['backMaterialId', backT]]) {
    if (!Number.isFinite(thickness) || thickness <= 0) add(field, 'Izaberite postojeći materijal sa pozitivnom debljinom.');
  }
  if (errors.length) return errors;
  const w = Number(element.width), h = Number(element.height), d = Number(element.depth);
  if (!Number.isFinite(w) || w <= 2 * t + 2 * DESK_FRONT_GAP) add('width', 'Širina mora ostaviti mesta između stranica za otvor i zazore.');
  if (!Number.isFinite(h) || h <= 2 * t + 2 * DESK_FRONT_GAP) add('height', 'Visina mora ostaviti mesta između ploča za otvor i zazore.');
  if (!Number.isFinite(d) || d <= backT + (s.mode === 'open' ? 0 : frontT)) add('depth', 'Dubina mora ostaviti prostora između leđa i fronta.');
  if (!['drawers', 'door', 'open'].includes(s.mode)) add('bedsideMode', 'Izaberite raspored ormarića.');
  if (s.mode === 'drawers') {
    if (!Number.isInteger(s.drawerCount) || s.drawerCount < 1 || s.drawerCount > 8) add('bedsideDrawerCount', 'Broj fioka mora biti ceo broj od 1 do 8.');
    if (!Number.isFinite(s.slideLength) || s.slideLength <= 2 * t || s.slideLength > d - backT - frontT) add('bedsideSlideLength', 'Dužina klizača mora stati između leđa i fronta i biti veća od dve debljine korpusa.');
    if (!Number.isFinite(s.slideClearance) || s.slideClearance <= 0 || w - 2 * t - 2 * s.slideClearance <= 2 * t) add('bedsideSlideClearance', 'Zazor klizača mora biti pozitivan i ostaviti mesta za kutiju fioke.');
    if (s.drawerCount > 0 && Math.min(120, (h - 2 * t) / s.drawerCount - 2 * DESK_FRONT_GAP - 20) < backT) add('bedsideDrawerCount', 'Nema dovoljno visine za kutije i dna fioka.');
  } else if (s.mode === 'door' || s.mode === 'open') {
    if (!Number.isInteger(s.shelfCount) || s.shelfCount < 0 || s.shelfCount > 8 || h - 2 * t <= s.shelfCount * t) add('bedsideShelfCount', 'Broj polica mora biti od 0 do 8 i police moraju stati u otvor.');
  }
  for (const [key, category, field, active] of [
    ['sliderHardwareId', 'slider', 'bedsideSliderHardwareId', s.mode === 'drawers'],
    ['hingeHardwareId', 'hinge', 'bedsideHingeHardwareId', s.mode === 'door'],
    ['handleHardwareId', 'handle', 'bedsideHandleHardwareId', s.mode !== 'open'],
    ['shelfSupportHardwareId', 'shelf_support', 'bedsideShelfSupportHardwareId', s.mode !== 'drawers' && s.shelfCount > 0]
  ]) {
    const item = active && s[key] ? hardwareById(s[key]) : null;
    if (active && s[key] && item?.category !== category) add(field, 'Izaberite postojeći artikal odgovarajuće vrste.');
    if (item && item.unit !== (category === 'slider' ? 'par' : 'kom')) add(field, category === 'slider' ? 'Klizač mora imati cenu po paru.' : 'Artikal mora imati cenu po komadu.');
  }
  const slider = s.mode === 'drawers' && hardwareById(s.sliderHardwareId);
  if (slider?.category === 'slider') {
    if (+slider.length > 0 && Math.abs(+slider.length - s.slideLength) > 0.01) add('bedsideSlideLength', 'Dužina mora odgovarati izabranom klizaču.');
    if (+slider.sideClearance > 0 && Math.abs(+slider.sideClearance - s.slideClearance) > 0.01) add('bedsideSlideClearance', 'Zazor mora odgovarati izabranom klizaču.');
  }
  return errors;
}

function bedsideModel(element) {
  const s = element.bedside || bedsideSettingsFromValues({}, element);
  const t = +material(element.corpusMaterialId).thickness, backT = +material(element.backMaterialId).thickness;
  const frontT = +material(element.frontMaterialId).thickness;
  const w = +element.width, h = +element.height, d = +element.depth, inside = w - 2 * t, opening = h - 2 * t;
  const parts = [];
  function add(name, x, y, z, width, height, depth, cutWidth, cutHeight, type, edges, front = false) {
    parts.push({ name, x, y, z, width, height, depth, cutWidth, cutHeight, type, edges, front });
  }
  add('Leva stranica', 0, 0, 0, t, h, d, h, d, 'corpus', { edge_front: 'ABS2' });
  add('Desna stranica', w - t, 0, 0, t, h, d, h, d, 'corpus', { edge_front: 'ABS2' });
  add('Gornja ploča', t, h - t, 0, inside, t, d, inside, d, 'corpus', { edge_front: 'ABS2' });
  add('Donja ploča', t, 0, 0, inside, t, d, inside, d, 'corpus', { edge_front: 'ABS2' });
  add('Leđa', t, t, 0, inside, opening, backT, inside, opening, 'back', {});
  if (s.mode === 'drawers') {
    const slot = opening / s.drawerCount;
    for (let i = 0; i < s.drawerCount; i++) {
      addPanelDrawer(add, `Fioka ${i + 1}`, t, t + (s.drawerCount - i - 1) * slot, inside, slot, d, frontT, t, backT, s.slideLength, s.slideClearance);
    }
  } else {
    const shelfDepth = d - backT - (s.mode === 'door' ? frontT : 0);
    for (let i = 1; i <= s.shelfCount; i++) {
      const y = t + (opening - s.shelfCount * t) * i / (s.shelfCount + 1) + (i - 1) * t;
      add(`Polica ${i}`, t, y, backT, inside, t, shelfDepth, inside, shelfDepth, 'corpus', { edge_front: 'ABS2' });
    }
    if (s.mode === 'door') add('Vrata', t + DESK_FRONT_GAP, t + DESK_FRONT_GAP, d - frontT, inside - 2 * DESK_FRONT_GAP, opening - 2 * DESK_FRONT_GAP, frontT, inside - 2 * DESK_FRONT_GAP, opening - 2 * DESK_FRONT_GAP, 'front', { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2', edge_back: 'ABS2' }, true);
  }
  return { parts, width: w, height: h, depth: d };
}

const bedsideOriginalNormalized = normalized;
normalized = function (values, old = {}) {
  const result = bedsideOriginalNormalized(values, old);
  if (result?.type === 'Noćni ormarić') {
    result.bedside = bedsideSettingsFromValues(values, old);
    result.doors = result.drawers = result.partitions = result.shelves = 0;
  }
  return result;
};

const bedsideOriginalPartsFor = partsFor;
partsFor = function (element) {
  if (element.type !== 'Noćni ormarić') return bedsideOriginalPartsFor(element);
  const errors = bedsideValidation(element);
  if (errors.length) {
    console.error('Krojna lista noćnog ormarića nije dostupna:', errors);
    return [];
  }
  return bedsideModel(element).parts.map(part => ({
    ...base(part.name, part.type, part.cutWidth, part.cutHeight, 1, part.edges),
    ...(part.name === 'Vrata' ? { hinges: hinges(part.cutHeight), hinge_holes: hinges(part.cutHeight) } : {}),
    material: materialName(part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId)
  }));
};

function drawBedsideFront(ctx, element, x, y, width, height, showFronts) {
  if (bedsideValidation(element).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja noćnog ormarića.', x, y);
    return;
  }
  const model = bedsideModel(element), sx = width / model.width, sy = height / model.height;
  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(x, y, width, height);
  for (const part of model.parts) {
    if (part.type === 'back' || part.name.includes('kutije') || (part.front && !showFronts)) continue;
    const px = x + part.x * sx, py = y + (model.height - part.y - part.height) * sy;
    const pw = part.width * sx, ph = part.height * sy;
    materialPaint(ctx, material(part.type === 'front' ? element.frontMaterialId : element.corpusMaterialId), px, py, pw, ph, 1);
    ctx.strokeStyle = '#34495e';
    ctx.strokeRect(px, py, pw, ph);
  }
  ctx.restore();
}

const bedsideOriginalInterior = drawInterior, bedsideOriginalFront = drawFront;
drawInterior = function (ctx, element, x, y, width, height) {
  return element.type === 'Noćni ormarić' ? drawBedsideFront(ctx, element, x, y, width, height, false) : bedsideOriginalInterior(ctx, element, x, y, width, height);
};
drawFront = function (ctx, element, x, y, width, height) {
  return element.type === 'Noćni ormarić' ? drawBedsideFront(ctx, element, x, y, width, height, true) : bedsideOriginalFront(ctx, element, x, y, width, height);
};
const bedsideOriginalDimensions = drawFrontDimensions;
drawFrontDimensions = function (ctx, element, x, y, width, height) {
  if (element.type !== 'Noćni ormarić') return bedsideOriginalDimensions(ctx, element, x, y, width, height);
  dimArrow(ctx, x, y - 24, x + width, y - 24, `${element.width} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + height, `${element.height} mm`);
};
const bedsideOriginalSide = drawSideView, bedsideOriginalTop = drawTopView;
drawSideView = function (ctx, e, x, y, w, h) { return e.type === 'Noćni ormarić' ? drawDeskSide(ctx, e, x, y, w, h) : bedsideOriginalSide(ctx, e, x, y, w, h); };
drawTopView = function (ctx, e, x, y, w, h) { return e.type === 'Noćni ormarić' ? drawDeskTop(ctx, e, x, y, w, h) : bedsideOriginalTop(ctx, e, x, y, w, h); };
const bedsideOriginalTechnicalSide = drawTechnicalSide, bedsideOriginalTechnicalTop = drawTechnicalTop;
drawTechnicalSide = function (ctx, e, x, y, w, h) { return e.type === 'Noćni ormarić' ? drawDeskSide(ctx, e, x, y, w, h) : bedsideOriginalTechnicalSide(ctx, e, x, y, w, h); };
drawTechnicalTop = function (ctx, e, x, y, w, h) { return e.type === 'Noćni ormarić' ? drawDeskTop(ctx, e, x, y, w, h) : bedsideOriginalTechnicalTop(ctx, e, x, y, w, h); };

const bedsideOriginal3D = cabinet3DModelData;
cabinet3DModelData = function (element, showFronts = false) {
  if (element?.type !== 'Noćni ormarić') return bedsideOriginal3D(element, showFronts);
  if (bedsideValidation(element).length) return { parts: [], width: element.width, height: element.height, depth: element.depth };
  const model = bedsideModel(element);
  return { ...model, parts: model.parts.filter(part => showFronts || !part.front).map(part => {
    const materialId = part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId;
    return { ...part, materialId, kind: part.type, color: cabinet3DColor(material(materialId)?.baseColor, [0.76, 0.68, 0.56]) };
  }) };
};
window.cabinet3DModelData = cabinet3DModelData;
const bedsideOriginalRender3D = renderCabinet3D;
renderCabinet3D = function (element) {
  if (element?.type === 'Noćni ormarić' && bedsideValidation(element).length) {
    cabinet3DStatus('3D prikaz nije dostupan: proverite podešavanja noćnog ormarića.');
    return;
  }
  return bedsideOriginalRender3D(element);
};
const bedsideOriginalTechnicalData = technicalDimensionData;
technicalDimensionData = function (element) {
  const data = bedsideOriginalTechnicalData(element);
  if (element.type !== 'Noćni ormarić') return data;
  const s = element.bedside || bedsideSettingsFromValues({}, element);
  data.construction.usableHeight = element.height - 2 * +(material(element.corpusMaterialId)?.thickness || 0);
  const keys = s.mode === 'drawers' ? ['sliderHardwareId', 'handleHardwareId'] : s.mode === 'door' ? ['hingeHardwareId', 'handleHardwareId', 'shelfSupportHardwareId'] : ['shelfSupportHardwareId'];
  data.hardware = keys.map(key => hardwareById(s[key])).filter(Boolean).map(item => ({ item, fields: ['ormarić'] }));
  return data;
};

const bedsideOriginalHardware = renderHardware;
renderHardware = function () {
  bedsideOriginalHardware();
  const elements = db.elements.filter(element => element.projectId === projectId && element.type === 'Noćni ormarić');
  if (!elements.length) return;
  const body = $('#hardwareBody');
  if (body.textContent.trim() === 'Nema podataka.') body.textContent = '';
  const summary = body.querySelector('.price-summary');
  if (summary) summary.append(' (bez okova noćnih ormarića)');
  const rows = elements.flatMap(element => quoteHardwareLinesForElement(element).map(line => {
    const price = quoteOptionalNumber(line.price);
    const known = line.priceSet !== false && price !== null && price >= 0;
    return `<tr><td>${esc(element.name)}</td><td>${esc(line.name)}</td><td>${line.qty} ${esc(line.unit)}</td><td>${known ? `${price.toFixed(2)} €` : 'Nije uneta'}</td><td>${known ? `${(line.qty * price).toFixed(2)} €` : 'Nije poznata'}</td></tr>`;
  })).join('');
  body.insertAdjacentHTML('beforeend', `<h3>Okov noćnih ormarića</h3>${rows ? `<table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jed. cena</th><th>Vrednost</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Nema izabranog okova za ovaj raspored.</p>'}<p>Spojni okov nije automatski određen.</p>`);
};
