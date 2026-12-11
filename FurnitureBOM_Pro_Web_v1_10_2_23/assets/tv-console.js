'use strict';

const TV_MAX_FIELDS = 6;

function tvSettingsFromValues(values, old = {}) {
  const previous = old.tv || {};
  const text = (name, fallback) => values[name] === undefined ? fallback : String(values[name]);
  const number = (name, fallback) => values[name] === undefined ? fallback : Number(values[name]);
  const optional = (name, fallback) => values[name] === undefined ? fallback : values[name] === '' ? null : Number(values[name]);
  return {
    support: text('tvSupport', previous.support || 'floor'),
    frontFit: text('tvFrontFit', previous.frontFit || 'inset'),
    fieldCount: number('tvFieldCount', previous.fieldCount ?? 3),
    widthMode: text('tvWidthMode', previous.widthMode || 'equal'),
    feetHeight: number('tvFeetHeight', previous.feetHeight ?? 100),
    supportCount: number('tvSupportCount', previous.supportCount ?? 4),
    supportPrice: optional('tvSupportPrice', previous.supportPrice ?? null),
    slideLength: number('tvSlideLength', previous.slideLength ?? 350),
    slideClearance: number('tvSlideClearance', previous.slideClearance ?? 12.7),
    sliderHardwareId: text('tvSliderHardwareId', previous.sliderHardwareId || ''),
    hingeHardwareId: text('tvHingeHardwareId', previous.hingeHardwareId || ''),
    handleHardwareId: text('tvHandleHardwareId', previous.handleHardwareId || ''),
    shelfSupportHardwareId: text('tvShelfSupportHardwareId', previous.shelfSupportHardwareId || ''),
    fields: Array.from({ length: TV_MAX_FIELDS }, (_, index) => {
      const field = previous.fields?.[index] || {};
      return {
        mode: text(`tvField${index}Mode`, field.mode || 'open'),
        width: number(`tvField${index}Width`, field.width ?? 300),
        count: number(`tvField${index}Count`, field.count ?? 1)
      };
    })
  };
}

function tvFields(element) {
  const s = element.tv || tvSettingsFromValues({}, element);
  const t = Number(material(element.corpusMaterialId)?.thickness);
  const count = s.fieldCount;
  const width = (element.width - (count + 1) * t) / count;
  return (Array.isArray(s.fields) ? s.fields : []).slice(0, count).filter(field => field && typeof field === 'object')
    .map(field => ({ ...field, width: s.widthMode === 'equal' ? width : field.width }));
}

function tvEditorMarkup(seed) {
  const s = tvSettingsFromValues({}, seed);
  const select = (name, value, options) => `<select name="${name}">${options.map(([id, label]) => `<option value="${id}" ${id === value ? 'selected' : ''}>${label}</option>`).join('')}</select>`;
  const num = (label, name, value) => `<div class="field"><label>${label}</label><input name="${name}" type="number" step="any" value="${esc(value ?? '')}"></div>`;
  const hw = (label, name, category, value) => `<div class="field"><label>${label}</label><select name="${name}">${hardwareOptions(category, value)}</select></div>`;
  return `<p>Uneta dubina je ukupna dubina, uključujući preklopni front. Leđa su uvučena; gornja i donja ploča su između stranica.</p>
    <div class="field"><label>Oslonac</label>${select('tvSupport', s.support, [['floor', 'Stranice do poda'], ['feet', 'Nogice'], ['wall', 'Zidna komoda']])}</div>
    <div class="field"><label>Frontovi</label>${select('tvFrontFit', s.frontFit, [['inset', 'Uvučeni'], ['overlay', 'Preklopni']])}</div>
    ${num('Broj polja (1–6)', 'tvFieldCount', s.fieldCount)}
    <div class="field"><label>Širina polja</label>${select('tvWidthMode', s.widthMode, [['equal', 'Jednake širine'], ['manual', 'Ručne širine']])}</div>
    <div data-tv-support="feet">${num('Visina nogica (mm)', 'tvFeetHeight', s.feetHeight)}</div>
    <div data-tv-support="feet wall">${num('Broj nogica ili zidnih nosača', 'tvSupportCount', s.supportCount)}${num('Cena jednog nosača ili nogice (€)', 'tvSupportPrice', s.supportPrice)}</div>
    ${s.fields.map((field, i) => `<fieldset data-tv-field="${i}"><legend>Polje ${i + 1}</legend>
      <div class="field"><label>Raspored</label>${select(`tvField${i}Mode`, field.mode, [['open', 'Otvorene police'], ['door', 'Vrata i police'], ['drawers', 'Fioke']])}</div>
      <div data-tv-width>${num('Svetla širina polja (mm)', `tvField${i}Width`, field.width)}</div>
      ${num('Broj polica ili fioka', `tvField${i}Count`, field.count)}
    </fieldset>`).join('')}
    ${num('Dužina bočnih klizača (mm)', 'tvSlideLength', s.slideLength)}
    ${num('Bočni zazor klizača po strani (mm)', 'tvSlideClearance', s.slideClearance)}
    ${hw('Klizač (cena za par)', 'tvSliderHardwareId', 'slider', s.sliderHardwareId)}
    ${hw('Šarka (cena po komadu)', 'tvHingeHardwareId', 'hinge', s.hingeHardwareId)}
    ${hw('Ručka (cena po komadu)', 'tvHandleHardwareId', 'handle', s.handleHardwareId)}
    ${hw('Nosač police (cena po komadu)', 'tvShelfSupportHardwareId', 'shelf_support', s.shelfSupportHardwareId)}
    <p>Nosače, nogice, spojeve i pričvršćenje za zid određuje i proverava proizvođač prema opterećenju i podlozi. Prikaz nogica je ilustrativan. Koristite odgovarajuće bočne klizače i šarke za izabrani položaj fronta; spojni materijal unesite ručno.</p>`;
}

function tvValidation(element) {
  const s = element.tv || tvSettingsFromValues({}, element), errors = [];
  const add = (field, message) => errors.push({ field, message });
  const t = Number(material(element.corpusMaterialId)?.thickness);
  const frontT = Number(material(element.frontMaterialId)?.thickness);
  const backT = Number(material(element.backMaterialId)?.thickness);
  for (const [field, value] of [['corpusMaterialId', t], ['frontMaterialId', frontT], ['backMaterialId', backT]]) {
    if (!Number.isFinite(value) || value <= 0) add(field, 'Izaberite postojeći materijal sa pozitivnom debljinom.');
  }
  if (errors.length) return errors;
  if (!['floor', 'feet', 'wall'].includes(s.support)) add('tvSupport', 'Izaberite način oslanjanja.');
  if (!['inset', 'overlay'].includes(s.frontFit)) add('tvFrontFit', 'Izaberite položaj frontova.');
  if (!['equal', 'manual'].includes(s.widthMode)) add('tvWidthMode', 'Izaberite način raspodele širina.');
  if (!Number.isInteger(s.fieldCount) || s.fieldCount < 1 || s.fieldCount > TV_MAX_FIELDS) {
    add('tvFieldCount', 'Broj polja mora biti ceo broj od 1 do 6.');
    return errors;
  }
  if (!Array.isArray(s.fields) || s.fields.length < s.fieldCount || s.fields.slice(0, s.fieldCount).some(field => !field || typeof field !== 'object')) {
    add('tvFieldCount', 'Podešavanja svih polja moraju biti dostupna.');
    return errors;
  }
  const width = Number(element.width), height = Number(element.height), depth = Number(element.depth);
  const fields = tvFields(element), hasFront = fields.some(field => field.mode !== 'open');
  const bodyDepth = depth - (s.frontFit === 'overlay' && hasFront ? frontT : 0);
  const feet = s.support === 'feet' ? s.feetHeight : 0, bodyHeight = height - feet;
  if (!Number.isFinite(width) || width <= (s.fieldCount + 1) * t) add('width', 'Širina ne ostavlja mesta za polja i stranice.');
  if (!Number.isFinite(height) || bodyHeight <= 2 * t + 2 * DESK_FRONT_GAP) add('height', 'Visina ne ostavlja prostora za korpus.');
  if (!Number.isFinite(depth) || bodyDepth <= backT + (s.frontFit === 'inset' && hasFront ? frontT : 0)) add('depth', 'Dubina ne ostavlja prostora za leđa i front.');
  if (s.support === 'feet' && (!Number.isFinite(feet) || feet <= 0)) add('tvFeetHeight', 'Visina nogica mora biti pozitivna.');
  if (s.support !== 'floor' && (!Number.isInteger(s.supportCount) || s.supportCount < 2 || s.supportCount > 40)) add('tvSupportCount', 'Unesite broj oslonaca od 2 do 40.');
  if (s.supportPrice !== null && (!Number.isFinite(s.supportPrice) || s.supportPrice < 0)) add('tvSupportPrice', 'Cena oslonca mora biti nenegativna.');
  const openingHeight = bodyHeight - 2 * t;
  const needed = width - (s.fieldCount + 1) * t;
  fields.forEach((field, i) => {
    if (!['open', 'door', 'drawers'].includes(field.mode)) add(`tvField${i}Mode`, `Izaberite raspored polja ${i + 1}.`);
    if (!Number.isFinite(field.width) || field.width <= 2 * DESK_FRONT_GAP) add(`tvField${i}Width`, `Polje ${i + 1} mora imati pozitivnu širinu i mesta za zazore.`);
    const min = field.mode === 'drawers' ? 1 : 0;
    if (!Number.isInteger(field.count) || field.count < min || field.count > 8) add(`tvField${i}Count`, `Broj stavki u polju ${i + 1} mora biti od ${min} do 8.`);
    if (field.mode === 'drawers' && field.count > 0) {
      if (field.width - 2 * s.slideClearance <= 2 * t) add(`tvField${i}Width`, `Polje ${i + 1} je preusko za kutiju fioke.`);
      if (Math.min(120, openingHeight / field.count - 2 * DESK_FRONT_GAP - 20) < backT) add(`tvField${i}Count`, `Fioke u polju ${i + 1} nemaju dovoljno visine.`);
    } else if (field.count * t >= openingHeight) add(`tvField${i}Count`, `Police u polju ${i + 1} ne staju u otvor.`);
  });
  if (s.widthMode === 'manual' && Math.abs(fields.reduce((sum, field) => sum + field.width, 0) - needed) > 0.1) add('tvField0Width', `Zbir svetlih širina polja mora biti ${needed.toFixed(1)} mm.`);
  if (fields.some(field => field.mode === 'drawers')) {
    const frontSpace = s.frontFit === 'inset' ? frontT : 0;
    if (!Number.isFinite(s.slideLength) || s.slideLength <= 2 * t || s.slideLength > bodyDepth - backT - frontSpace) add('tvSlideLength', 'Dužina klizača ne staje između leđa i fronta.');
    if (!Number.isFinite(s.slideClearance) || s.slideClearance <= 0) add('tvSlideClearance', 'Bočni zazor mora biti pozitivan.');
  }
  const counts = tvCounts(element);
  for (const [key, category, name, active] of [
    ['sliderHardwareId', 'slider', 'tvSliderHardwareId', counts.drawers],
    ['hingeHardwareId', 'hinge', 'tvHingeHardwareId', counts.doors],
    ['handleHardwareId', 'handle', 'tvHandleHardwareId', counts.drawers + counts.doors],
    ['shelfSupportHardwareId', 'shelf_support', 'tvShelfSupportHardwareId', counts.shelves]
  ]) {
    const item = active && s[key] ? hardwareById(s[key]) : null;
    if (active && s[key] && item?.category !== category) add(name, 'Izaberite postojeći artikal odgovarajuće vrste.');
    if (item && item.unit !== (category === 'slider' ? 'par' : 'kom')) add(name, 'Jedinica artikla ne odgovara obračunu.');
  }
  const slider = counts.drawers && hardwareById(s.sliderHardwareId);
  if (slider?.category === 'slider') {
    if (+slider.length > 0 && Math.abs(+slider.length - s.slideLength) > 0.01) add('tvSlideLength', 'Dužina mora odgovarati izabranom klizaču.');
    if (+slider.sideClearance > 0 && Math.abs(+slider.sideClearance - s.slideClearance) > 0.01) add('tvSlideClearance', 'Zazor mora odgovarati izabranom klizaču.');
  }
  return errors;
}

function tvCounts(element) {
  const fields = tvFields(element);
  return fields.reduce((result, field) => {
    if (field.mode === 'drawers') result.drawers += field.count;
    else {
      result.shelves += field.count;
      if (field.mode === 'door') result.doors++;
    }
    return result;
  }, { drawers: 0, shelves: 0, doors: 0 });
}

function tvModel(element) {
  const s = element.tv || tvSettingsFromValues({}, element), fields = tvFields(element);
  const t = +material(element.corpusMaterialId).thickness, backT = +material(element.backMaterialId).thickness, frontT = +material(element.frontMaterialId).thickness;
  const w = +element.width, h = +element.height, d = +element.depth;
  const baseY = s.support === 'feet' ? s.feetHeight : 0, bodyH = h - baseY;
  const overlay = s.frontFit === 'overlay', bodyD = d - (overlay && fields.some(field => field.mode !== 'open') ? frontT : 0);
  const openingH = bodyH - 2 * t, parts = [];
  function add(name, x, y, z, width, height, depth, cutWidth, cutHeight, type, edges, front = false) {
    parts.push({ name, x, y, z, width, height, depth, cutWidth, cutHeight, type, edges, front });
  }
  add('Leva stranica', 0, baseY, 0, t, bodyH, bodyD, bodyH, bodyD, 'corpus', { edge_front: 'ABS2' });
  add('Desna stranica', w - t, baseY, 0, t, bodyH, bodyD, bodyH, bodyD, 'corpus', { edge_front: 'ABS2' });
  add('Gornja ploča', t, h - t, 0, w - 2 * t, t, bodyD, w - 2 * t, bodyD, 'corpus', { edge_front: 'ABS2' });
  add('Donja ploča', t, baseY, 0, w - 2 * t, t, bodyD, w - 2 * t, bodyD, 'corpus', { edge_front: 'ABS2' });
  add('Leđa', t, baseY + t, 0, w - 2 * t, openingH, backT, w - 2 * t, openingH, 'back', {});
  let x = t;
  fields.forEach((field, i) => {
    if (i > 0) {
      add(`Pregrada ${i}`, x, baseY + t, backT, t, openingH, bodyD - backT, openingH, bodyD - backT, 'corpus', { edge_front: 'ABS2' });
      x += t;
    }
    const left = overlay ? x - (i === 0 ? t : t / 2) + DESK_FRONT_GAP / 2 : x + DESK_FRONT_GAP;
    const right = overlay ? x + field.width + (i === fields.length - 1 ? t : t / 2) - DESK_FRONT_GAP / 2 : x + field.width - DESK_FRONT_GAP;
    const frontZ = overlay ? bodyD : d - frontT;
    if (field.mode === 'drawers') {
      const slot = openingH / field.count;
      for (let j = 0; j < field.count; j++) {
        addPanelDrawer(add, `Polje ${i + 1} — fioka ${j + 1}`, x, baseY + t + (field.count - j - 1) * slot, field.width, slot, frontZ + frontT, frontT, t, backT, s.slideLength, s.slideClearance);
        if (overlay) {
          const part = parts[parts.length - 1], faceH = (bodyH - (field.count + 1) * DESK_FRONT_GAP) / field.count;
          Object.assign(part, { x: left, y: baseY + DESK_FRONT_GAP + (field.count - j - 1) * (faceH + DESK_FRONT_GAP), width: right - left, height: faceH, cutWidth: right - left, cutHeight: faceH });
        }
      }
    } else {
      const shelfD = bodyD - backT - (!overlay && field.mode === 'door' ? frontT : 0);
      for (let j = 1; j <= field.count; j++) {
        const y = baseY + t + (openingH - field.count * t) * j / (field.count + 1) + (j - 1) * t;
        add(`Polje ${i + 1} — polica ${j}`, x, y, backT, field.width, t, shelfD, field.width, shelfD, 'corpus', { edge_front: 'ABS2' });
      }
      if (field.mode === 'door') {
        const y = overlay ? baseY + DESK_FRONT_GAP : baseY + t + DESK_FRONT_GAP;
        const faceH = (overlay ? bodyH : openingH) - 2 * DESK_FRONT_GAP;
        add(`Polje ${i + 1} — vrata`, left, y, frontZ, right - left, faceH, frontT, right - left, faceH, 'front', { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2', edge_back: 'ABS2' }, true);
      }
    }
    x += field.width;
  });
  return { parts, width: w, height: h, depth: d, bodyDepth: bodyD };
}

const tvOriginalNormalized = normalized;
normalized = function (values, old = {}) {
  const result = tvOriginalNormalized(values, old);
  if (result?.type === 'TV komoda') {
    result.tv = tvSettingsFromValues(values, old);
    result.doors = result.drawers = result.partitions = result.shelves = 0;
  }
  return result;
};
const tvOriginalPartsFor = partsFor;
partsFor = function (element) {
  if (element.type !== 'TV komoda') return tvOriginalPartsFor(element);
  const errors = tvValidation(element);
  if (errors.length) {
    console.error('Krojna lista TV komode nije dostupna:', errors);
    return [];
  }
  return tvModel(element).parts.map(part => ({
    ...base(part.name, part.type, part.cutWidth, part.cutHeight, 1, part.edges),
    ...(part.name.endsWith(' — vrata') ? { hinges: hinges(part.cutHeight), hinge_holes: hinges(part.cutHeight) } : {}),
    material: materialName(part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId)
  }));
};

function drawTvFront(ctx, element, x, y, width, height, showFronts) {
  if (tvValidation(element).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja TV komode.', x, y);
    return;
  }
  const model = tvModel(element), sx = width / model.width, sy = height / model.height;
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
  if (element.tv.support === 'feet') {
    ctx.fillStyle = '#65717a';
    ctx.fillRect(x + width * 0.06, y + height - element.tv.feetHeight * sy, width * 0.04, element.tv.feetHeight * sy);
    ctx.fillRect(x + width * 0.9, y + height - element.tv.feetHeight * sy, width * 0.04, element.tv.feetHeight * sy);
  }
  ctx.restore();
}
const tvOriginalInterior = drawInterior, tvOriginalFront = drawFront;
drawInterior = function (ctx, e, x, y, w, h) { return e.type === 'TV komoda' ? drawTvFront(ctx, e, x, y, w, h, false) : tvOriginalInterior(ctx, e, x, y, w, h); };
drawFront = function (ctx, e, x, y, w, h) { return e.type === 'TV komoda' ? drawTvFront(ctx, e, x, y, w, h, true) : tvOriginalFront(ctx, e, x, y, w, h); };
const tvOriginalDimensions = drawFrontDimensions;
drawFrontDimensions = function (ctx, e, x, y, w, h) {
  if (e.type !== 'TV komoda') return tvOriginalDimensions(ctx, e, x, y, w, h);
  dimArrow(ctx, x, y - 24, x + w, y - 24, `${e.width} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + h, `${e.height} mm`);
};
const tvOriginalSide = drawSideView, tvOriginalTop = drawTopView;
const tvOriginalTechnicalSide = drawTechnicalSide, tvOriginalTechnicalTop = drawTechnicalTop;
function drawTvSide(ctx, e, x, y, maxWidth, maxHeight) {
  if (tvValidation(e).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja TV komode.', x, y);
    return;
  }
  const model = tvModel(e), scale = Math.min(maxWidth / (e.depth + 60), maxHeight / e.height);
  const bodyH = e.height - (e.tv.support === 'feet' ? e.tv.feetHeight : 0);
  materialPaint(ctx, material(e.corpusMaterialId), x, y, model.bodyDepth * scale, bodyH * scale, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, model.bodyDepth * scale, bodyH * scale);
  if (model.bodyDepth < e.depth) {
    materialPaint(ctx, material(e.frontMaterialId), x + model.bodyDepth * scale, y, (e.depth - model.bodyDepth) * scale, bodyH * scale, 1);
    ctx.strokeRect(x + model.bodyDepth * scale, y, (e.depth - model.bodyDepth) * scale, bodyH * scale);
  }
  dimArrow(ctx, x, y - 20, x + e.depth * scale, y - 20, `${e.depth} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + e.height * scale, `${e.height} mm`);
}
drawSideView = function (ctx, e, x, y, w, h) { return e.type === 'TV komoda' ? drawTvSide(ctx, e, x, y, w, h) : tvOriginalSide(ctx, e, x, y, w, h); };
function drawTvTop(ctx, e, x, y, maxWidth, maxHeight) {
  if (tvValidation(e).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja TV komode.', x, y);
    return;
  }
  const model = tvModel(e), scale = Math.min(maxWidth / e.width, maxHeight / (e.depth + 45));
  const width = e.width * scale, body = model.bodyDepth * scale, front = (e.depth - model.bodyDepth) * scale;
  materialPaint(ctx, material(e.corpusMaterialId), x, y, width, body, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, width, body);
  if (front > 0) {
    materialPaint(ctx, material(e.frontMaterialId), x, y + body, width, front, 1);
    ctx.strokeRect(x, y + body, width, front);
  }
  dimArrow(ctx, x, y - 22, x + width, y - 22, `${e.width} mm`);
  dimArrow(ctx, x + width + 28, y, x + width + 28, y + e.depth * scale, `${e.depth} mm`);
}
drawTopView = function (ctx, e, x, y, w, h) { return e.type === 'TV komoda' ? drawTvTop(ctx, e, x, y, w, h) : tvOriginalTop(ctx, e, x, y, w, h); };
drawTechnicalSide = function (ctx, e, x, y, w, h) { return e.type === 'TV komoda' ? drawTvSide(ctx, e, x, y, w, h) : tvOriginalTechnicalSide(ctx, e, x, y, w, h); };
drawTechnicalTop = function (ctx, e, x, y, w, h) { return e.type === 'TV komoda' ? drawTvTop(ctx, e, x, y, w, h) : tvOriginalTechnicalTop(ctx, e, x, y, w, h); };
const tvOriginal3D = cabinet3DModelData;
cabinet3DModelData = function (element, showFronts = false) {
  if (element?.type !== 'TV komoda') return tvOriginal3D(element, showFronts);
  if (tvValidation(element).length) return { parts: [], width: element.width, height: element.height, depth: element.depth };
  const model = tvModel(element);
  const parts = model.parts.filter(part => showFronts || !part.front).map(part => {
    const materialId = part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId;
    return { ...part, materialId, kind: part.type, color: cabinet3DColor(material(materialId)?.baseColor, [0.76, 0.68, 0.56]) };
  });
  if (element.tv.support === 'feet') {
    const count = element.tv.supportCount, groups = Math.ceil(count / 2), size = Math.min(30, model.bodyDepth / 4, model.width / (groups * 2));
    for (let i = 0; i < count; i++) {
      const xpos = groups === 1 ? (model.width - size) / 2 : size + (model.width - 3 * size) * Math.floor(i / 2) / (groups - 1);
      parts.push({ name: `Nogica ${i + 1}`, x: xpos, y: 0, z: i % 2 ? model.bodyDepth - 2 * size : size, width: size, height: element.tv.feetHeight, depth: size, color: [0.47, 0.53, 0.59], kind: 'hardware', materialId: null });
    }
  }
  return { ...model, parts };
};
window.cabinet3DModelData = cabinet3DModelData;
const tvOriginalRender3D = renderCabinet3D;
renderCabinet3D = function (element) {
  if (element?.type === 'TV komoda' && tvValidation(element).length) {
    cabinet3DStatus('3D prikaz nije dostupan: proverite podešavanja TV komode.');
    return;
  }
  return tvOriginalRender3D(element);
};
const tvOriginalTechnicalData = technicalDimensionData;
technicalDimensionData = function (element) {
  const data = tvOriginalTechnicalData(element);
  if (element.type !== 'TV komoda') return data;
  if (tvValidation(element).length) return data;
  const s = element.tv, t = +material(element.corpusMaterialId)?.thickness || 0;
  data.construction.carcassHeight = element.height - (s.support === 'feet' ? s.feetHeight : 0);
  data.construction.usableHeight = data.construction.carcassHeight - 2 * t;
  data.construction.innerWidth = element.width - (s.fieldCount + 1) * t;
  const model = tvModel(element);
  let x = t;
  data.fields = tvFields(element).map((field, index) => {
    const position = x;
    x += field.width + t;
    const shelfPositions = model.parts.filter(part => part.name.startsWith(`Polje ${index + 1} — polica `))
      .map(part => element.height - part.y - part.height);
    return { index: index + 1, x: position, width: field.width, clearHeight: data.construction.usableHeight,
      shelfCount: shelfPositions.length, shelfPositions, drawerCount: field.mode === 'drawers' ? field.count : 0,
      drawerZoneHeight: field.mode === 'drawers' ? data.construction.usableHeight : 0,
      drawerZoneY: field.mode === 'drawers' ? t : null, rodHeight: null, frontMode: field.mode };
  });
  data.hardware = ['sliderHardwareId', 'hingeHardwareId', 'handleHardwareId', 'shelfSupportHardwareId']
    .map(key => hardwareById(s[key])).filter(Boolean).map(item => ({ item, fields: ['TV komoda'] }));
  return data;
};
const tvOriginalHardware = renderHardware;
renderHardware = function () {
  tvOriginalHardware();
  const elements = db.elements.filter(element => element.projectId === projectId && element.type === 'TV komoda');
  if (!elements.length) return;
  const body = $('#hardwareBody');
  if (body.textContent.trim() === 'Nema podataka.') body.textContent = '';
  const summary = body.querySelector('.price-summary');
  if (summary) summary.append(' (bez okova TV komoda)');
  const rows = elements.flatMap(element => quoteHardwareLinesForElement(element).map(line => {
    const price = quoteOptionalNumber(line.price), known = line.priceSet !== false && price !== null && price >= 0;
    return `<tr><td>${esc(element.name)}</td><td>${esc(line.name)}</td><td>${line.qty} ${esc(line.unit)}</td><td>${known ? `${price.toFixed(2)} €` : 'Nije uneta'}</td><td>${known ? `${(line.qty * price).toFixed(2)} €` : 'Nije poznata'}</td></tr>`;
  })).join('');
  body.insertAdjacentHTML('beforeend', `<h3>Okov TV komoda</h3>${rows ? `<table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jed. cena</th><th>Vrednost</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Nema izabranog okova za ovaj raspored.</p>'}<p>Spojni okov i nosivost montaže ne određuju se automatski.</p>`);
};
