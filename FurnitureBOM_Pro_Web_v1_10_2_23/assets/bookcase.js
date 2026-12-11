'use strict';

const BOOKCASE_MAX_FIELDS = 6;
const BOOKCASE_FIELD_MODES = { open: 'Otvorene police', doors: 'Police iza vrata', drawers: 'Fioke' };
const BOOKCASE_SHELF_TYPES = {
  adjustable: 'Podesive horizontalne',
  angled: 'Kose sa graničnikom',
  thick: 'Deblje police'
};
const BOOKCASE_FRONT_GAP = 3;

function bookcaseSettingsFromValues(values, old = {}) {
  const previous = old.bookcase || {};
  const text = (name, fallback) => values[name] === undefined ? fallback : String(values[name]);
  const number = (name, fallback) => values[name] === undefined ? fallback : Number(values[name]);
  const thickMaterial = db.materials.find(item => +item.thickness > (+material(old.corpusMaterialId)?.thickness || 18));
  return {
    frontFit: text('bookcaseFrontFit', previous.frontFit || 'inset'),
    fieldCount: number('bookcaseFieldCount', previous.fieldCount ?? 3),
    widthMode: text('bookcaseWidthMode', previous.widthMode || 'equal'),
    shelfMaterialId: text('bookcaseShelfMaterialId', previous.shelfMaterialId || thickMaterial?.id || old.corpusMaterialId || ''),
    angle: number('bookcaseAngle', previous.angle ?? 12),
    stopHeight: number('bookcaseStopHeight', previous.stopHeight ?? 18),
    slideLength: number('bookcaseSlideLength', previous.slideLength ?? 350),
    slideClearance: number('bookcaseSlideClearance', previous.slideClearance ?? 12.7),
    sliderHardwareId: text('bookcaseSliderHardwareId', previous.sliderHardwareId || ''),
    hingeHardwareId: text('bookcaseHingeHardwareId', previous.hingeHardwareId || ''),
    handleHardwareId: text('bookcaseHandleHardwareId', previous.handleHardwareId || ''),
    shelfSupportHardwareId: text('bookcaseShelfSupportHardwareId', previous.shelfSupportHardwareId || ''),
    fields: Array.from({ length: BOOKCASE_MAX_FIELDS }, (_, index) => {
      const field = previous.fields?.[index] || {};
      return {
        mode: text(`bookcaseField${index}Mode`, field.mode || 'open'),
        shelfType: text(`bookcaseField${index}ShelfType`, field.shelfType || 'adjustable'),
        width: number(`bookcaseField${index}Width`, field.width ?? 300),
        count: number(`bookcaseField${index}Count`, field.count ?? 4)
      };
    })
  };
}

function bookcaseFields(element) {
  const settings = element.bookcase || bookcaseSettingsFromValues({}, element);
  const thickness = Number(material(element.corpusMaterialId)?.thickness);
  const equalWidth = (element.width - (settings.fieldCount + 1) * thickness) / settings.fieldCount;
  return (Array.isArray(settings.fields) ? settings.fields : []).slice(0, settings.fieldCount)
    .filter(field => field && typeof field === 'object')
    .map(field => ({ ...field, width: settings.widthMode === 'equal' ? equalWidth : field.width }));
}

function bookcaseEditorMarkup(seed) {
  const settings = bookcaseSettingsFromValues({}, seed);
  const select = (name, value, options) => `<select name="${name}">${options.map(([id, label]) =>
    `<option value="${id}" ${id === value ? 'selected' : ''}>${label}</option>`).join('')}</select>`;
  const number = (label, name, value) => `<div class="field"><label>${label}</label><input name="${name}" type="number" step="any" value="${esc(value ?? '')}"></div>`;
  const hardware = (label, name, category, value) =>
    `<div class="field"><label>${label}</label><select name="${name}">${hardwareOptions(category, value)}</select></div>`;
  const materials = db.materials.map(item =>
    `<option value="${esc(item.id)}" ${item.id === settings.shelfMaterialId ? 'selected' : ''}>${esc(item.name)} (${+item.thickness || 0} mm)</option>`).join('');
  return `<p>Samostojeći korpus bez sokle: bočne stranice do poda, gornja i donja ploča između stranica, uvučena HDF leđa. Uneta dubina je ukupna dubina, uključujući preklopna vrata. Otvorene police popunjavaju celu svetlu širinu polja; police iza vrata su uvučene po dubini da ostane zazor za front.</p>
    <div class="field"><label>Položaj vrata</label>${select('bookcaseFrontFit', settings.frontFit, [['inset', 'Uvučena'], ['overlay', 'Preklopna']])}</div>
    ${number('Broj polja (1–6)', 'bookcaseFieldCount', settings.fieldCount)}
    <div class="field"><label>Širina polja</label>${select('bookcaseWidthMode', settings.widthMode, [['equal', 'Jednake širine'], ['manual', 'Ručne širine']])}</div>
    <div class="field" data-bookcase-shelf-material><label>Materijal debljih polica</label><select name="bookcaseShelfMaterialId">${materials}</select></div>
    ${number('Nagib kosih polica (°)', 'bookcaseAngle', settings.angle)}
    ${number('Visina graničnika kosih polica (mm)', 'bookcaseStopHeight', settings.stopHeight)}
    <div class="validation-note">Podesive police se oslanjaju na izabrane nosače. Kose police su fiksne u zadatom nagibu; njihov graničnik je zaseban deo krojne liste.</div>
    ${settings.fields.map((field, index) => `<fieldset data-bookcase-field="${index}"><legend>Polje ${index + 1}</legend>
      <div class="field"><label>Sadržaj polja</label>${select(`bookcaseField${index}Mode`, field.mode, Object.entries(BOOKCASE_FIELD_MODES))}</div>
      <div class="field" data-bookcase-shelf-type><label>Tip polica</label>${select(`bookcaseField${index}ShelfType`, field.shelfType, Object.entries(BOOKCASE_SHELF_TYPES))}</div>
      <div data-bookcase-width>${number('Svetla širina polja (mm)', `bookcaseField${index}Width`, field.width)}</div>
      ${number('Broj polica ili fioka', `bookcaseField${index}Count`, field.count)}
    </fieldset>`).join('')}
    ${number('Dužina klizača fioka (mm)', 'bookcaseSlideLength', settings.slideLength)}
    ${number('Bočni zazor klizača po strani (mm)', 'bookcaseSlideClearance', settings.slideClearance)}
    ${hardware('Klizač (cena za par)', 'bookcaseSliderHardwareId', 'slider', settings.sliderHardwareId)}
    ${hardware('Šarka (cena po komadu)', 'bookcaseHingeHardwareId', 'hinge', settings.hingeHardwareId)}
    ${hardware('Ručka (cena po komadu)', 'bookcaseHandleHardwareId', 'handle', settings.handleHardwareId)}
    ${hardware('Nosač podesive police (cena po komadu)', 'bookcaseShelfSupportHardwareId', 'shelf_support', settings.shelfSupportHardwareId)}
    <p>Nosače, nagib, graničnik, klizače, šarke, nosivost i spojeve proverava proizvođač. Rupe za podesive police i spojni okov nisu automatski pretpostavljeni; unesite ih kroz kote montaže ako su potrebni.</p>`;
}

function bookcaseGeometry(element) {
  const settings = element.bookcase || bookcaseSettingsFromValues({}, element);
  const fields = bookcaseFields(element);
  const corpusThickness = +material(element.corpusMaterialId).thickness;
  const backThickness = +material(element.backMaterialId).thickness;
  const frontThickness = +material(element.frontMaterialId).thickness;
  const width = +element.width, height = +element.height, depth = +element.depth;
  const hasFronts = fields.some(field => field.mode === 'doors' || field.mode === 'drawers');
  const reduceDepth = !!element.depthIncludesOverlay && settings.frontFit === 'overlay' && hasFronts;
  const bodyDepth = depth - (reduceDepth ? frontThickness : 0);
  return {
    settings, fields, corpusThickness, backThickness, frontThickness,
    width, height, depth, bodyDepth, hasFronts, reduceDepth,
    angle: settings.angle * Math.PI / 180
  };
}

function bookcaseValidation(element) {
  const settings = element.bookcase || bookcaseSettingsFromValues({}, element), errors = [];
  const add = (field, message) => errors.push({ field, message });
  const materialThickness = id => Number(material(id)?.thickness);
  for (const [field, id] of [
    ['corpusMaterialId', element.corpusMaterialId],
    ['frontMaterialId', element.frontMaterialId],
    ['backMaterialId', element.backMaterialId]
  ]) {
    if (!Number.isFinite(materialThickness(id)) || materialThickness(id) <= 0) {
      add(field, 'Izaberite postojeći materijal sa pozitivnom debljinom.');
    }
  }
  if (errors.length) return errors;
  if (!['inset', 'overlay'].includes(settings.frontFit)) add('bookcaseFrontFit', 'Izaberite položaj vrata.');
  if (!['equal', 'manual'].includes(settings.widthMode)) add('bookcaseWidthMode', 'Izaberite način raspodele širina.');
  if (!Number.isInteger(settings.fieldCount) || settings.fieldCount < 1 || settings.fieldCount > BOOKCASE_MAX_FIELDS) {
    add('bookcaseFieldCount', 'Broj polja mora biti ceo broj od 1 do 6.');
    return errors;
  }
  if (!Array.isArray(settings.fields) || settings.fields.length < settings.fieldCount ||
      settings.fields.slice(0, settings.fieldCount).some(field => !field || typeof field !== 'object')) {
    add('bookcaseFieldCount', 'Podešavanja svih polja moraju biti dostupna.');
    return errors;
  }
  const width = Number(element.width), height = Number(element.height), depth = Number(element.depth);
  const t = materialThickness(element.corpusMaterialId), ft = materialThickness(element.frontMaterialId);
  const bt = materialThickness(element.backMaterialId);
  const shelfThickness = materialThickness(settings.shelfMaterialId);
  const activeFields = bookcaseFields(element);
  const hasThickShelves = activeFields.some(field => field.mode !== 'drawers' && field.shelfType === 'thick' && field.count > 0);
  const hasAngledShelves = activeFields.some(field => field.mode !== 'drawers' && field.shelfType === 'angled' && field.count > 0);
  if (!Number.isFinite(width) || width <= (settings.fieldCount + 1) * t) add('width', 'Širina ne ostavlja mesta za polja i stranice.');
  if (!Number.isFinite(height) || height <= 2 * t + BOOKCASE_FRONT_GAP * 2) add('height', 'Visina ne ostavlja dovoljno mesta za police.');
  if (!Number.isFinite(depth) || depth <= 0) add('depth', 'Dubina mora biti pozitivan broj.');
  if (hasThickShelves && (!Number.isFinite(shelfThickness) || shelfThickness <= t)) {
    add('bookcaseShelfMaterialId', 'Za deblje police izaberite materijal deblji od ploče korpusa.');
  }
  if (hasAngledShelves && (!Number.isFinite(settings.angle) || settings.angle < 5 || settings.angle > 30)) {
    add('bookcaseAngle', 'Nagib kosih polica mora biti od 5° do 30°.');
  }
  if (hasAngledShelves && (!Number.isFinite(settings.stopHeight) || settings.stopHeight < 10 || settings.stopHeight > 60)) {
    add('bookcaseStopHeight', 'Visina graničnika mora biti od 10 do 60 mm.');
  }
  if (errors.length) return errors;

  const g = bookcaseGeometry(element), needed = width - (settings.fieldCount + 1) * t;
  const fields = g.fields;
  if (g.bodyDepth - bt < 100) add('depth', 'Dubina korpusa mora ostaviti najmanje 100 mm iza leđa.');
  fields.forEach((field, index) => {
    const modeName = `bookcaseField${index}Mode`, countName = `bookcaseField${index}Count`;
    if (!Object.prototype.hasOwnProperty.call(BOOKCASE_FIELD_MODES, field.mode)) {
      add(modeName, `Izaberite sadržaj za polje ${index + 1}.`);
      return;
    }
    if (field.mode !== 'drawers' && !Object.prototype.hasOwnProperty.call(BOOKCASE_SHELF_TYPES, field.shelfType)) {
      add(`bookcaseField${index}ShelfType`, `Izaberite tip polica za polje ${index + 1}.`);
    }
    const minimum = field.mode === 'drawers' ? 1 : 0;
    const maximum = field.mode === 'drawers' ? 8 : 20;
    if (!Number.isInteger(field.count) || field.count < minimum || field.count > maximum) {
      add(countName, `Broj stavki u polju ${index + 1} mora biti od ${minimum} do ${maximum}.`);
      return;
    }
    if (!Number.isFinite(field.width) || field.width < 100) add(`bookcaseField${index}Width`, `Širina polja ${index + 1} mora biti najmanje 100 mm.`);
    const internalDepth = g.bodyDepth - bt - (field.mode === 'doors' ? g.frontThickness + BOOKCASE_FRONT_GAP : 0);
    if (field.mode !== 'drawers' && field.shelfType === 'angled' && field.count > 0) {
      const verticalPitch = (height - 2 * t) / field.count;
      const rise = internalDepth * Math.tan(g.angle);
      if (verticalPitch < rise + t) add(countName, `Kose police u polju ${index + 1} ne staju pri nagibu od ${settings.angle}°.`);
      else if (verticalPitch * Math.cos(g.angle) < 120) add(countName, `Razmak kosih polica u polju ${index + 1} mora biti najmanje 120 mm.`);
      else if (settings.stopHeight > verticalPitch - t) add('bookcaseStopHeight', `Graničnik je previsok za polje ${index + 1}.`);
    } else if (field.mode === 'drawers') {
      if (field.width - 2 * settings.slideClearance <= 2 * t) add(`bookcaseField${index}Width`, `Polje ${index + 1} je preusko za kutiju fioke.`);
    } else if (field.count * (field.shelfType === 'thick' ? shelfThickness : t) >= height - 2 * t) {
      add(countName, `Police u polju ${index + 1} ne staju u otvor.`);
    }
  });
  if (settings.widthMode === 'manual' && Math.abs(fields.reduce((sum, field) => sum + field.width, 0) - needed) > 0.1) {
    add('bookcaseField0Width', `Zbir svetlih širina polja mora biti ${needed.toFixed(1)} mm.`);
  }
  if (fields.some(field => field.mode === 'drawers')) {
    if (!Number.isFinite(settings.slideLength) || settings.slideLength <= 2 * t ||
        settings.slideLength > g.bodyDepth - bt - (settings.frontFit === 'inset' ? ft : 0)) {
      add('bookcaseSlideLength', 'Dužina klizača ne staje između leđa i fronta.');
    }
    if (!Number.isFinite(settings.slideClearance) || settings.slideClearance <= 0) {
      add('bookcaseSlideClearance', 'Bočni zazor klizača mora biti pozitivan.');
    }
  }
  const counts = bookcaseCounts(element);
  for (const [key, category, name, active] of [
    ['sliderHardwareId', 'slider', 'bookcaseSliderHardwareId', counts.drawers],
    ['hingeHardwareId', 'hinge', 'bookcaseHingeHardwareId', counts.doors],
    ['handleHardwareId', 'handle', 'bookcaseHandleHardwareId', counts.drawers + counts.doors],
    ['shelfSupportHardwareId', 'shelf_support', 'bookcaseShelfSupportHardwareId', counts.adjustableShelves]
  ]) {
    const item = active && settings[key] ? hardwareById(settings[key]) : null;
    if (active && settings[key] && item?.category !== category) add(name, 'Izaberite postojeći artikal odgovarajuće vrste.');
    if (item && item.unit !== (category === 'slider' ? 'par' : 'kom')) add(name, 'Jedinica artikla ne odgovara obračunu.');
  }
  const slider = counts.drawers && hardwareById(settings.sliderHardwareId);
  if (slider?.category === 'slider') {
    if (+slider.length > 0 && Math.abs(+slider.length - settings.slideLength) > 0.01) add('bookcaseSlideLength', 'Dužina mora odgovarati izabranom klizaču.');
    if (+slider.sideClearance > 0 && Math.abs(+slider.sideClearance - settings.slideClearance) > 0.01) add('bookcaseSlideClearance', 'Zazor mora odgovarati izabranom klizaču.');
  }
  return errors;
}

function bookcaseCounts(element) {
  return bookcaseFields(element).reduce((counts, field) => {
    if (field.mode === 'drawers') counts.drawers += field.count;
    else {
      if (field.mode === 'doors') counts.doors++;
      if (field.shelfType === 'adjustable') counts.adjustableShelves += field.count;
    }
    return counts;
  }, { drawers: 0, doors: 0, adjustableShelves: 0 });
}

function bookcaseDoorHeight(element) {
  const settings = element.bookcase || bookcaseSettingsFromValues({}, element);
  const inset = settings.frontFit === 'inset' ? 2 * (+material(element.corpusMaterialId)?.thickness || 0) : 0;
  return Math.max(0, element.height - inset - 2 * BOOKCASE_FRONT_GAP);
}

function bookcaseModel(element) {
  const g = bookcaseGeometry(element), { settings: s, fields, corpusThickness: t, backThickness: bt,
    frontThickness: ft, width: w, height: h, depth: d, bodyDepth, angle } = g;
  const parts = [], shelfLevels = fields.map(() => []);
  const shelfMaterial = material(s.shelfMaterialId) || material(element.corpusMaterialId);
  const shelfT = +shelfMaterial.thickness || t;
  const frontZ = bodyDepth - (g.reduceDepth ? 0 : ft);
  function add(name, x, y, z, partWidth, partHeight, partDepth, cutWidth, cutHeight, type, edges, front = false, extra = {}) {
    parts.push({ name, x, y, z, width: partWidth, height: partHeight, depth: partDepth,
      cutWidth, cutHeight, type, edges, front, ...extra });
  }
  add('Leva stranica', 0, 0, 0, t, h, bodyDepth, h, bodyDepth, 'corpus', { edge_front: 'ABS2' });
  add('Desna stranica', w - t, 0, 0, t, h, bodyDepth, h, bodyDepth, 'corpus', { edge_front: 'ABS2' });
  add('Gornja ploča', t, h - t, 0, w - 2 * t, t, bodyDepth, w - 2 * t, bodyDepth, 'corpus', { edge_front: 'ABS2' });
  add('Donja ploča', t, 0, 0, w - 2 * t, t, bodyDepth, w - 2 * t, bodyDepth, 'corpus', { edge_front: 'ABS2' });
  add('Leđa HDF', t, t, 0, w - 2 * t, h - 2 * t, bt, w - 2 * t, h - 2 * t, 'back', {});
  let x = t;
  fields.forEach((field, index) => {
    if (index > 0) {
      add(`Vertikalna pregrada ${index}`, x, t, bt, t, h - 2 * t, bodyDepth - bt,
        h - 2 * t, bodyDepth - bt, 'corpus', { edge_front: 'ABS2' });
      x += t;
    }
    const faceLeft = s.frontFit === 'overlay' ? x - t / 2 + BOOKCASE_FRONT_GAP / 2 : x + BOOKCASE_FRONT_GAP;
    const faceRight = s.frontFit === 'overlay'
      ? x + field.width + t / 2 - BOOKCASE_FRONT_GAP / 2
      : x + field.width - BOOKCASE_FRONT_GAP;
    if (field.mode === 'drawers') {
      const slot = (h - 2 * t) / field.count;
      for (let drawer = 0; drawer < field.count; drawer++) {
        addPanelDrawer(add, `Polje ${index + 1} — fioka ${drawer + 1}`, x, t + (field.count - drawer - 1) * slot,
          field.width, slot, d, ft, t, bt, s.slideLength, s.slideClearance);
        const face = parts[parts.length - 1];
        const faceHeight = (h - (field.count + 1) * BOOKCASE_FRONT_GAP) / field.count;
        Object.assign(face, {
          x: faceLeft, y: BOOKCASE_FRONT_GAP + (field.count - drawer - 1) * (faceHeight + BOOKCASE_FRONT_GAP),
          z: frontZ, width: faceRight - faceLeft, height: faceHeight,
          cutWidth: faceRight - faceLeft, cutHeight: faceHeight
        });
      }
    } else {
      const closedInset = field.mode === 'doors'
        ? (g.reduceDepth ? BOOKCASE_FRONT_GAP : ft + BOOKCASE_FRONT_GAP) : 0;
      const shelfDepth = Math.max(0, bodyDepth - bt - closedInset);
      if (field.shelfType === 'angled') {
        const openingHeight = h - 2 * t, pitch = openingHeight / (field.count + 1);
        const rise = shelfDepth * Math.tan(angle), slantDepth = shelfDepth / Math.cos(angle);
        for (let shelf = 1; shelf <= field.count; shelf++) {
          const bottom = t + shelf * pitch - shelfT;
          add(`Polje ${index + 1} — kosa polica ${shelf}`, x, bottom, bt, field.width, rise + shelfT,
            shelfDepth, field.width, slantDepth, 'corpus', { edge_front: 'ABS2' }, false,
            { materialId: element.corpusMaterialId, cutOnly: true, sloped: true });
          add(`Polje ${index + 1} — graničnik police ${shelf}`, x, bottom + shelfT,
            bt + shelfDepth - t, field.width, s.stopHeight, t, field.width, s.stopHeight,
            'corpus', { edge_top: 'ABS2', edge_top_dimension: 'width' }, false,
            { materialId: element.corpusMaterialId, onSloped: true });
          for (let step = 0; step < 8; step++) {
            const stepDepth = shelfDepth / 8;
            add(`Polje ${index + 1} — kosa polica ${shelf} prikaz ${step + 1}`, x,
              bottom + rise * (1 - (step + 1) / 8), bt + step * stepDepth, field.width,
              shelfT + rise / 8, stepDepth, field.width, stepDepth, 'corpus', {},
              false, { materialId: element.corpusMaterialId, visual: true });
          }
          shelfLevels[index].push(bottom + rise);
        }
      } else {
        const actualT = field.shelfType === 'thick' ? shelfT : t;
        const actualMaterialId = field.shelfType === 'thick' ? s.shelfMaterialId : element.corpusMaterialId;
        for (let shelf = 1; shelf <= field.count; shelf++) {
          const y = t + (h - 2 * t - field.count * actualT) * shelf / (field.count + 1) + (shelf - 1) * actualT;
          add(`Polje ${index + 1} — ${field.shelfType === 'thick' ? 'debela polica' : 'polica'} ${shelf}`,
            x, y, bt, field.width, actualT, shelfDepth, field.width, shelfDepth, 'corpus',
            { edge_front: 'ABS2' }, false, { materialId: actualMaterialId });
          shelfLevels[index].push(y + actualT);
        }
      }
      if (field.mode === 'doors') {
        const doorHeight = s.frontFit === 'overlay' ? h - 2 * BOOKCASE_FRONT_GAP : h - 2 * t - 2 * BOOKCASE_FRONT_GAP;
        add(`Polje ${index + 1} — vrata`, faceLeft,
          s.frontFit === 'overlay' ? BOOKCASE_FRONT_GAP : t + BOOKCASE_FRONT_GAP,
          frontZ, faceRight - faceLeft, doorHeight, ft, faceRight - faceLeft, doorHeight,
          'front', { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2', edge_back: 'ABS2' }, true);
      }
    }
    x += field.width;
  });
  return { parts, shelfLevels, width: w, height: h, depth: d, bodyDepth };
}

const bookcaseOriginalNormalized = normalized;
normalized = function (values, old = {}) {
  const result = bookcaseOriginalNormalized(values, old);
  if (result?.type === 'Biblioteka / poličar') {
    result.bookcase = bookcaseSettingsFromValues(values, old);
    result.doors = result.drawers = result.partitions = result.shelves = 0;
  }
  return result;
};
const bookcaseOriginalPartsFor = partsFor;
partsFor = function (element) {
  if (element.type !== 'Biblioteka / poličar') return bookcaseOriginalPartsFor(element);
  const errors = bookcaseValidation(element);
  if (errors.length) {
    console.error('Krojna lista biblioteke nije dostupna:', errors);
    return [];
  }
  return bookcaseModel(element).parts.filter(part => !part.visual).map(part => ({
    ...base(part.name, part.type, part.cutWidth, part.cutHeight, 1, part.edges),
    ...(part.name.endsWith(' — vrata') ? { hinges: hinges(part.cutHeight), hinge_holes: hinges(part.cutHeight) } : {}),
    materialId: part.materialId || (part.type === 'front' ? element.frontMaterialId :
      part.type === 'back' ? element.backMaterialId : element.corpusMaterialId),
    material: materialName(part.materialId || (part.type === 'front' ? element.frontMaterialId :
      part.type === 'back' ? element.backMaterialId : element.corpusMaterialId))
  }));
};

function drawBookcase(ctx, element, x, y, width, height, showFronts) {
  if (bookcaseValidation(element).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja biblioteke.', x, y);
    return;
  }
  const model = bookcaseModel(element), sx = width / model.width, sy = height / model.height;
  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(x, y, width, height);
  for (const part of model.parts) {
    if (part.visual || part.cutOnly || part.type === 'back' || part.name.includes('kutije') ||
        (part.front && !showFronts)) continue;
    const px = x + part.x * sx, py = y + (model.height - part.y - part.height) * sy;
    const pw = part.width * sx, ph = part.height * sy;
    const id = part.materialId || (part.type === 'front' ? element.frontMaterialId : element.corpusMaterialId);
    materialPaint(ctx, material(id), px, py, pw, ph, 1);
    ctx.strokeStyle = '#34495e';
    ctx.strokeRect(px, py, pw, ph);
  }
  ctx.restore();
}
const bookcaseOriginalInterior = drawInterior, bookcaseOriginalFront = drawFront;
drawInterior = function (ctx, e, x, y, w, h) {
  return e.type === 'Biblioteka / poličar' ? drawBookcase(ctx, e, x, y, w, h, false) : bookcaseOriginalInterior(ctx, e, x, y, w, h);
};
drawFront = function (ctx, e, x, y, w, h) {
  return e.type === 'Biblioteka / poličar' ? drawBookcase(ctx, e, x, y, w, h, true) : bookcaseOriginalFront(ctx, e, x, y, w, h);
};
const bookcaseOriginalFrontDimensions = drawFrontDimensions;
drawFrontDimensions = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Biblioteka / poličar') return bookcaseOriginalFrontDimensions(ctx, e, x, y, w, h);
  dimArrow(ctx, x, y - 24, x + w, y - 24, `${e.width} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + h, `${e.height} mm`);
};

const bookcaseOriginalSide = drawSideView, bookcaseOriginalTop = drawTopView;
const bookcaseOriginalTechnicalSide = drawTechnicalSide, bookcaseOriginalTechnicalTop = drawTechnicalTop;
function drawBookcaseSide(ctx, element, x, y, maxWidth, maxHeight) {
  if (bookcaseValidation(element).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja biblioteke.', x, y);
    return;
  }
  const model = bookcaseModel(element), scale = Math.min(maxWidth / (element.depth + 60), maxHeight / element.height);
  materialPaint(ctx, material(element.corpusMaterialId), x, y, model.bodyDepth * scale, element.height * scale, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, model.bodyDepth * scale, element.height * scale);
  const frontPart = model.parts.find(part => part.type === 'front');
  if (frontPart) {
    const frontStart = frontPart.z;
    materialPaint(ctx, material(element.frontMaterialId), x + frontStart * scale, y,
      (element.depth - frontStart) * scale, element.height * scale, 1);
    ctx.strokeRect(x + frontStart * scale, y, (element.depth - frontStart) * scale, element.height * scale);
  }
  dimArrow(ctx, x, y - 20, x + element.depth * scale, y - 20, `${element.depth} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + element.height * scale, `${element.height} mm`);
}
drawSideView = function (ctx, e, x, y, w, h) {
  return e.type === 'Biblioteka / poličar' ? drawBookcaseSide(ctx, e, x, y, w, h) : bookcaseOriginalSide(ctx, e, x, y, w, h);
};
function drawBookcaseTop(ctx, element, x, y, maxWidth, maxHeight) {
  if (bookcaseValidation(element).length) {
    ctx.fillStyle = '#b42318';
    ctx.fillText('Proverite podešavanja biblioteke.', x, y);
    return;
  }
  const model = bookcaseModel(element), scale = Math.min(maxWidth / element.width, maxHeight / (element.depth + 45));
  const width = element.width * scale, body = model.bodyDepth * scale;
  materialPaint(ctx, material(element.corpusMaterialId), x, y, width, body, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, width, body);
  model.parts.filter(part => /^Vertikalna pregrada \d+$/.test(part.name)).forEach(part => {
    ctx.fillStyle = '#c3cfda';
    ctx.fillRect(x + part.x * scale, y, part.width * scale, body);
  });
  const fronts = model.parts.filter(part => part.front);
  fronts.forEach(part => {
    const px = x + part.x * scale, py = y + part.z * scale;
    materialPaint(ctx, material(element.frontMaterialId), px, py, part.width * scale, part.depth * scale, 1);
    ctx.strokeRect(px, py, part.width * scale, part.depth * scale);
  });
  dimArrow(ctx, x, y - 22, x + width, y - 22, `${element.width} mm`);
  dimArrow(ctx, x + width + 28, y, x + width + 28, y + element.depth * scale, `${element.depth} mm`);
}
drawTopView = function (ctx, e, x, y, w, h) {
  return e.type === 'Biblioteka / poličar' ? drawBookcaseTop(ctx, e, x, y, w, h) : bookcaseOriginalTop(ctx, e, x, y, w, h);
};
drawTechnicalSide = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Biblioteka / poličar') return bookcaseOriginalTechnicalSide(ctx, e, x, y, w, h);
  technicalViewTitle(ctx, 'BOČNI POGLED', x, y - 40);
  return drawBookcaseSide(ctx, e, x, y, w, h);
};
drawTechnicalTop = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Biblioteka / poličar') return bookcaseOriginalTechnicalTop(ctx, e, x, y, w, h);
  technicalViewTitle(ctx, 'POGLED ODOZGO', x, y - 40);
  return drawBookcaseTop(ctx, e, x, y, w, h);
};

const bookcaseOriginal3D = cabinet3DModelData;
cabinet3DModelData = function (element, showFronts = false) {
  if (element?.type !== 'Biblioteka / poličar') return bookcaseOriginal3D(element, showFronts);
  if (bookcaseValidation(element).length) return { parts: [], width: element.width, height: element.height, depth: element.depth };
  const model = bookcaseModel(element);
  const parts = model.parts.filter(part => !part.cutOnly && (showFronts || !part.front)).map(part => {
    const materialId = part.materialId || (part.type === 'front' ? element.frontMaterialId :
      part.type === 'back' ? element.backMaterialId : element.corpusMaterialId);
    return { ...part, materialId, kind: part.type,
      color: cabinet3DColor(material(materialId)?.baseColor, [0.76, 0.68, 0.56]) };
  });
  return { ...model, parts };
};
window.cabinet3DModelData = cabinet3DModelData;
const bookcaseOriginalRender3D = renderCabinet3D;
renderCabinet3D = function (element) {
  if (element?.type === 'Biblioteka / poličar' && bookcaseValidation(element).length) {
    cabinet3DStatus('3D prikaz nije dostupan: proverite podešavanja biblioteke.');
    return;
  }
  return bookcaseOriginalRender3D(element);
};

const bookcaseOriginalTechnicalData = technicalDimensionData;
technicalDimensionData = function (element) {
  const data = bookcaseOriginalTechnicalData(element);
  if (element.type !== 'Biblioteka / poličar' || bookcaseValidation(element).length) return data;
  const model = bookcaseModel(element), t = model.parts.find(part => part.name === 'Leva stranica')?.width || 0;
  data.construction.carcassHeight = element.height;
  data.construction.usableHeight = element.height - 2 * t;
  data.construction.innerWidth = element.width - (element.bookcase.fieldCount + 1) * t;
  let x = t;
  data.fields = bookcaseFields(element).map((field, index) => {
    const position = x;
    x += field.width + t;
    const shelfPositions = model.shelfLevels[index].map(y => element.height - y);
    return { index: index + 1, x: position, width: field.width, clearHeight: data.construction.usableHeight,
      shelfCount: shelfPositions.length, shelfPositions, drawerCount: field.mode === 'drawers' ? field.count : 0,
      drawerZoneHeight: field.mode === 'drawers' ? data.construction.usableHeight : 0,
      drawerZoneY: field.mode === 'drawers' ? t : null, rodHeight: null,
      frontMode: field.mode === 'doors' ? 'Police iza vrata' : field.mode };
  });
  data.hardware = ['sliderHardwareId', 'hingeHardwareId', 'handleHardwareId', 'shelfSupportHardwareId']
    .map(key => hardwareById(element.bookcase[key])).filter(Boolean).map(item => ({ item, fields: ['Biblioteka / poličar'] }));
  return data;
};
const bookcaseOriginalTechnicalRows = technicalDimensionRows;
technicalDimensionRows = function (element) {
  const rows = bookcaseOriginalTechnicalRows(element);
  if (element.type !== 'Biblioteka / poličar' || bookcaseValidation(element).length) return rows;
  const typeNames = {
    adjustable: 'Podesive horizontalne police',
    angled: 'Kose police sa graničnikom',
    thick: 'Deblje police'
  };
  const fieldRows = bookcaseFields(element).map((field, index) => ({
    group: 'Polja',
    name: `Polje ${index + 1} — sadržaj`,
    dimensions: field.mode === 'drawers'
      ? `${field.count} fioke`
      : `${field.mode === 'doors' ? 'Iza vrata' : 'Otvoreno'}; ${field.count} × ${typeNames[field.shelfType]}`
  }));
  return [...fieldRows, ...rows];
};

const bookcaseOriginalRenderHardware = renderHardware;
renderHardware = function () {
  bookcaseOriginalRenderHardware();
  const elements = db.elements.filter(element =>
    element.projectId === projectId && element.type === 'Biblioteka / poličar');
  if (!elements.length) return;
  const body = $('#hardwareBody');
  if (body.textContent.trim() === 'Nema podataka.') body.textContent = '';
  const summary = body.querySelector('.price-summary');
  if (summary) summary.append(' (bez okova biblioteke / poličara)');
  const rows = elements.flatMap(element => quoteHardwareLinesForElement(element).map(line => {
    const price = quoteOptionalNumber(line.price);
    const known = line.priceSet !== false && price !== null && price >= 0;
    return `<tr><td>${esc(element.name)}</td><td>${esc(line.name)}</td><td>${line.qty} ${esc(line.unit)}</td><td>${known ? `${price.toFixed(2)} €` : 'Nije uneta'}</td><td>${known ? `${(line.qty * price).toFixed(2)} €` : 'Nije poznata'}</td></tr>`;
  })).join('');
  body.insertAdjacentHTML('beforeend', `<h3>Okov biblioteke / poličara</h3>${rows
    ? `<table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jed. cena</th><th>Vrednost</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p>Nema izabranog okova za ovaj raspored.</p>'}<p>Spojni okov i detalje montaže ne određuje automatski.</p>`);
};
