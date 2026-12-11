'use strict';

const SHOE_MAX_FIELDS = 6;
const SHOE_MIN_CLEARANCE = 80;
const SHOE_TILT_MIN_SLOT = 110;
const SHOE_TRAY_LIFT = 20;
const SHOE_SLOPE_STEPS = 8;
const SHOE_MODES = {
  shelves: 'Podesive police',
  angled: 'Kose police sa graničnikom',
  tilt: 'Kipujuće pregrade',
  open: 'Otvorene pregrade',
  drawers: 'Fioke'
};
CATEGORY_LABELS.tilt_mechanism = 'Kipujući mehanizam za obuću';

function shoeSettingsFromValues(values, old = {}) {
  const previous = old.shoe || {};
  const text = (name, fallback) => values[name] === undefined ? fallback : String(values[name]);
  const number = (name, fallback) => values[name] === undefined ? fallback : Number(values[name]);
  const defaults = [
    { mode: 'tilt', width: 300, count: 2, door: false },
    { mode: 'shelves', width: 300, count: 3, door: true }
  ];
  return {
    frontFit: text('shoeFrontFit', previous.frontFit || 'inset'),
    fieldCount: number('shoeFieldCount', previous.fieldCount ?? 2),
    widthMode: text('shoeWidthMode', previous.widthMode || 'equal'),
    plinthHeight: number('shoePlinthHeight', previous.plinthHeight ?? 80),
    plinthSetback: number('shoePlinthSetback', previous.plinthSetback ?? 30),
    angle: number('shoeAngle', previous.angle ?? 15),
    stopHeight: number('shoeStopHeight', previous.stopHeight ?? 30),
    slideLength: number('shoeSlideLength', previous.slideLength ?? 250),
    slideClearance: number('shoeSlideClearance', previous.slideClearance ?? 12.7),
    sliderHardwareId: text('shoeSliderHardwareId', previous.sliderHardwareId || ''),
    hingeHardwareId: text('shoeHingeHardwareId', previous.hingeHardwareId || ''),
    handleHardwareId: text('shoeHandleHardwareId', previous.handleHardwareId || ''),
    shelfSupportHardwareId: text('shoeShelfSupportHardwareId', previous.shelfSupportHardwareId || ''),
    tiltHardwareId: text('shoeTiltHardwareId', previous.tiltHardwareId || ''),
    fields: Array.from({ length: SHOE_MAX_FIELDS }, (_, index) => {
      const field = previous.fields?.[index] || defaults[index] || {};
      const door = values[`shoeField${index}Door`];
      return {
        mode: text(`shoeField${index}Mode`, field.mode || 'open'),
        width: number(`shoeField${index}Width`, field.width ?? 300),
        count: number(`shoeField${index}Count`, field.count ?? 1),
        door: door === undefined ? !!field.door : door === '1'
      };
    })
  };
}

function shoeFields(element) {
  const s = element.shoe || shoeSettingsFromValues({}, element);
  const t = Number(material(element.corpusMaterialId)?.thickness);
  const count = s.fieldCount;
  const width = (element.width - (count + 1) * t) / count;
  return (Array.isArray(s.fields) ? s.fields : []).slice(0, count).filter(field => field && typeof field === 'object')
    .map(field => ({
      ...field,
      door: ['shelves', 'angled'].includes(field.mode) && !!field.door,
      width: s.widthMode === 'equal' ? width : field.width
    }));
}

function shoeFieldHasFront(field) {
  return field.mode === 'tilt' || field.mode === 'drawers' || !!field.door;
}

function shoeFrontSummary(fields) {
  const kinds = new Set();
  fields.forEach(field => {
    if (field.door) kinds.add('door');
    if (field.mode === 'tilt') kinds.add('tilt');
    if (field.mode === 'drawers') kinds.add('drawers');
  });
  if (!kinds.size) return 'Otvoreni cipelarnik bez frontova';
  if (kinds.size > 1) return 'Kombinacija frontova';
  return { door: 'Vrata preko polica', tilt: 'Kipujući frontovi', drawers: 'Frontovi fioka' }[[...kinds][0]];
}

function shoeEditorMarkup(seed) {
  const s = shoeSettingsFromValues({}, seed);
  const select = (name, value, options) => `<select name="${name}">${options.map(([id, label]) => `<option value="${id}" ${id === value ? 'selected' : ''}>${label}</option>`).join('')}</select>`;
  const num = (label, name, value) => `<div class="field"><label>${label}</label><input name="${name}" type="number" step="any" value="${esc(value ?? '')}"></div>`;
  const hw = (label, name, category, value) => `<div class="field"><label>${label}</label><select name="${name}">${hardwareOptions(category, value)}</select></div>`;
  return `<p>Uneta dubina je ukupna dubina, uključujući preklopni front. Bočne stranice idu do poda, sokla je uvučena, a leđa su uvučena u korpus. Gornja i donja ploča su između stranica.</p>
    <div class="field"><label>Frontovi</label>${select('shoeFrontFit', s.frontFit, [['inset', 'Uvučeni'], ['overlay', 'Preklopni']])}</div>
    ${num('Broj polja (1–6)', 'shoeFieldCount', s.fieldCount)}
    <div class="field"><label>Širina polja</label>${select('shoeWidthMode', s.widthMode, [['equal', 'Jednake širine'], ['manual', 'Ručne širine']])}</div>
    ${num('Visina sokle (mm)', 'shoePlinthHeight', s.plinthHeight)}
    ${num('Uvučenost sokle od prednje ivice (mm)', 'shoePlinthSetback', s.plinthSetback)}
    ${num('Nagib kosih polica (°)', 'shoeAngle', s.angle)}
    ${num('Visina graničnika kose police (mm)', 'shoeStopHeight', s.stopHeight)}
    <div class="validation-note" data-shoe-summary></div>
    ${s.fields.map((field, i) => `<fieldset data-shoe-field="${i}"><legend>Polje ${i + 1}</legend>
      <div class="field"><label>Način odlaganja</label>${select(`shoeField${i}Mode`, field.mode, Object.entries(SHOE_MODES))}</div>
      <div class="field" data-shoe-door><label>Vrata preko polja</label>${select(`shoeField${i}Door`, field.door ? '1' : '0', [['0', 'Bez vrata'], ['1', 'Sa vratima']])}</div>
      <div data-shoe-width>${num('Svetla širina polja (mm)', `shoeField${i}Width`, field.width)}</div>
      ${num('Broj polica, nivoa, pregrada ili fioka', `shoeField${i}Count`, field.count)}
    </fieldset>`).join('')}
    ${num('Dužina bočnih klizača (mm)', 'shoeSlideLength', s.slideLength)}
    ${num('Bočni zazor klizača po strani (mm)', 'shoeSlideClearance', s.slideClearance)}
    ${hw('Klizač (cena za par)', 'shoeSliderHardwareId', 'slider', s.sliderHardwareId)}
    ${hw('Šarka (cena po komadu)', 'shoeHingeHardwareId', 'hinge', s.hingeHardwareId)}
    ${hw('Ručka (cena po komadu)', 'shoeHandleHardwareId', 'handle', s.handleHardwareId)}
    ${hw('Nosač podesive police (cena po komadu)', 'shoeShelfSupportHardwareId', 'shelf_support', s.shelfSupportHardwareId)}
    ${hw('Kipujući mehanizam (jedan komplet po nivou)', 'shoeTiltHardwareId', 'tilt_mechanism', s.tiltHardwareId)}
    <p>Kipujući mehanizam, njegov hod i nosivost, nagib polica, klizače i spojeve proverava proizvođač. Kose police i kipujući nosači su u 3D prikazu ilustrativni. Spojni materijal unesite ručno.</p>`;
}

function shoeGeometry(element) {
  const s = element.shoe || shoeSettingsFromValues({}, element), fields = shoeFields(element);
  const t = +material(element.corpusMaterialId).thickness, backT = +material(element.backMaterialId).thickness, frontT = +material(element.frontMaterialId).thickness;
  const w = +element.width, h = +element.height, d = +element.depth;
  const overlay = s.frontFit === 'overlay', hasFront = fields.some(shoeFieldHasFront);
  const bodyD = d - (overlay && hasFront ? frontT : 0), baseY = s.plinthHeight, bodyH = h - baseY, openingH = bodyH - 2 * t;
  return {
    s, fields, t, backT, frontT, w, h, d, overlay, hasFront, bodyD, baseY, bodyH, openingH,
    frontSpace: field => !overlay && shoeFieldHasFront(field) ? frontT : 0,
    angle: s.angle * Math.PI / 180
  };
}

function shoeDoorHeight(element) {
  const g = shoeGeometry(element);
  return (g.overlay ? g.bodyH : g.openingH) - 2 * DESK_FRONT_GAP;
}

function shoeCounts(element) {
  return shoeFields(element).reduce((result, field) => {
    if (field.mode === 'drawers') result.drawers += field.count;
    else if (field.mode === 'tilt') result.tilt += field.count;
    else if (field.mode === 'shelves') result.shelves += field.count;
    else if (field.mode === 'angled') result.angled += field.count;
    else if (field.mode === 'open') result.open += field.count;
    if (field.door) result.doors++;
    return result;
  }, { drawers: 0, tilt: 0, shelves: 0, angled: 0, open: 0, doors: 0 });
}

function shoeValidation(element) {
  const s = element.shoe || shoeSettingsFromValues({}, element), errors = [];
  const add = (field, message) => errors.push({ field, message });
  const t = Number(material(element.corpusMaterialId)?.thickness);
  const frontT = Number(material(element.frontMaterialId)?.thickness);
  const backT = Number(material(element.backMaterialId)?.thickness);
  for (const [field, value] of [['corpusMaterialId', t], ['frontMaterialId', frontT], ['backMaterialId', backT]]) {
    if (!Number.isFinite(value) || value <= 0) add(field, 'Izaberite postojeći materijal sa pozitivnom debljinom.');
  }
  if (errors.length) return errors;
  if (!['inset', 'overlay'].includes(s.frontFit)) add('shoeFrontFit', 'Izaberite položaj frontova.');
  if (!['equal', 'manual'].includes(s.widthMode)) add('shoeWidthMode', 'Izaberite način raspodele širina.');
  if (!Number.isInteger(s.fieldCount) || s.fieldCount < 1 || s.fieldCount > SHOE_MAX_FIELDS) {
    add('shoeFieldCount', 'Broj polja mora biti ceo broj od 1 do 6.');
    return errors;
  }
  if (!Array.isArray(s.fields) || s.fields.length < s.fieldCount || s.fields.slice(0, s.fieldCount).some(field => !field || typeof field !== 'object')) {
    add('shoeFieldCount', 'Podešavanja svih polja moraju biti dostupna.');
    return errors;
  }
  const width = Number(element.width), height = Number(element.height), depth = Number(element.depth);
  if (!Number.isFinite(s.plinthHeight) || s.plinthHeight < 30 || s.plinthHeight > 300) add('shoePlinthHeight', 'Visina sokle mora biti od 30 do 300 mm.');
  if (!Number.isFinite(s.plinthSetback) || s.plinthSetback < 0 || s.plinthSetback > 150) add('shoePlinthSetback', 'Uvučenost sokle mora biti od 0 do 150 mm.');
  if (!Number.isFinite(s.angle) || s.angle < 5 || s.angle > 30) add('shoeAngle', 'Nagib kosih polica mora biti od 5° do 30°.');
  if (!Number.isFinite(s.stopHeight) || s.stopHeight < 10 || s.stopHeight > 80) add('shoeStopHeight', 'Visina graničnika mora biti od 10 do 80 mm.');
  if (errors.length) return errors;
  if (!Number.isFinite(width) || width <= (s.fieldCount + 1) * t) add('width', 'Širina ne ostavlja mesta za polja i stranice.');
  if (!Number.isFinite(height) || height - s.plinthHeight <= 2 * t + 2 * DESK_FRONT_GAP) add('height', 'Visina ne ostavlja prostora za korpus iznad sokle.');
  if (!Number.isFinite(depth) || depth <= 0) add('depth', 'Dubina mora biti pozitivan broj.');
  if (errors.length) return errors;
  const fields = shoeFields(element), g = shoeGeometry(element);
  const needed = width - (s.fieldCount + 1) * t;
  if (g.bodyD - backT - (g.overlay ? 0 : g.hasFront ? frontT : 0) < 100) add('depth', 'Dubina mora ostaviti najmanje 100 mm iza leđa i fronta.');
  else if (s.plinthSetback + t > g.bodyD - backT - 20) add('shoePlinthSetback', 'Sokla uvučena toliko ne staje ispred leđa.');
  fields.forEach((field, i) => {
    const mode = `shoeField${i}Mode`, widthName = `shoeField${i}Width`, countName = `shoeField${i}Count`;
    if (!SHOE_MODES[field.mode]) {
      add(mode, `Izaberite način odlaganja za polje ${i + 1}.`);
      return;
    }
    if (!Number.isFinite(field.width) || field.width <= 2 * DESK_FRONT_GAP) add(widthName, `Polje ${i + 1} mora imati pozitivnu širinu i mesta za zazore.`);
    const min = ['drawers', 'tilt', 'angled'].includes(field.mode) ? 1 : 0;
    const max = { drawers: 8, tilt: 6, angled: 8 }[field.mode] || 12;
    if (!Number.isInteger(field.count) || field.count < min || field.count > max) {
      add(countName, `Broj stavki u polju ${i + 1} mora biti od ${min} do ${max}.`);
      return;
    }
    const run = g.bodyD - backT - g.frontSpace(field);
    if (field.mode === 'shelves' || field.mode === 'open') {
      if (field.count * t >= g.openingH) add(countName, `Police u polju ${i + 1} ne staju u otvor.`);
    } else if (field.mode === 'angled') {
      const zone = g.openingH / field.count, rise = run * Math.tan(g.angle);
      if (zone < rise + t) add(countName, `Kose police u polju ${i + 1} su previsoke za nagib od ${s.angle}°; smanjite broj ili nagib.`);
      else if (zone * Math.cos(g.angle) - t < SHOE_MIN_CLEARANCE) add(countName, `Razmak kosih polica u polju ${i + 1} mora biti najmanje ${SHOE_MIN_CLEARANCE} mm za obuću.`);
      else if (s.stopHeight > zone - t) add('shoeStopHeight', `Graničnik je previsok za polje ${i + 1}.`);
    } else if (field.mode === 'tilt') {
      const slot = (g.openingH - (field.count - 1) * t) / field.count;
      if (slot < SHOE_TILT_MIN_SLOT) add(countName, `Nivoi u polju ${i + 1} moraju imati najmanje ${SHOE_TILT_MIN_SLOT} mm visine.`);
      if (run - 20 < 80) add('depth', 'Dubina ne ostavlja dovoljno mesta za kipujući nosač obuće.');
    } else if (field.mode === 'drawers') {
      if (field.width - 2 * s.slideClearance <= 2 * t) add(widthName, `Polje ${i + 1} je preusko za kutiju fioke.`);
      if (Math.min(120, g.openingH / field.count - 2 * DESK_FRONT_GAP - 20) < backT) add(countName, `Fioke u polju ${i + 1} nemaju dovoljno visine.`);
    }
  });
  if (s.widthMode === 'manual' && Math.abs(fields.reduce((sum, field) => sum + field.width, 0) - needed) > 0.1) {
    add('shoeField0Width', `Zbir svetlih širina polja mora biti ${needed.toFixed(1)} mm.`);
  }
  if (fields.some(field => field.mode === 'drawers')) {
    const frontSpace = g.overlay ? 0 : frontT;
    if (!Number.isFinite(s.slideLength) || s.slideLength <= 2 * t || s.slideLength > g.bodyD - backT - frontSpace) add('shoeSlideLength', 'Dužina klizača ne staje između leđa i fronta.');
    if (!Number.isFinite(s.slideClearance) || s.slideClearance <= 0) add('shoeSlideClearance', 'Bočni zazor mora biti pozitivan.');
  }
  const counts = shoeCounts(element);
  for (const [key, category, name, active] of [
    ['sliderHardwareId', 'slider', 'shoeSliderHardwareId', counts.drawers],
    ['hingeHardwareId', 'hinge', 'shoeHingeHardwareId', counts.doors],
    ['handleHardwareId', 'handle', 'shoeHandleHardwareId', counts.drawers + counts.doors + counts.tilt],
    ['shelfSupportHardwareId', 'shelf_support', 'shoeShelfSupportHardwareId', counts.shelves],
    ['tiltHardwareId', 'tilt_mechanism', 'shoeTiltHardwareId', counts.tilt]
  ]) {
    const item = active && s[key] ? hardwareById(s[key]) : null;
    if (active && s[key] && item?.category !== category) add(name, 'Izaberite postojeći artikal odgovarajuće vrste.');
    const units = category === 'slider' ? ['par'] : category === 'tilt_mechanism' ? ['kom', 'par'] : ['kom'];
    if (item && !units.includes(item.unit)) add(name, 'Jedinica artikla ne odgovara obračunu.');
  }
  const slider = counts.drawers && hardwareById(s.sliderHardwareId);
  if (slider?.category === 'slider') {
    if (+slider.length > 0 && Math.abs(+slider.length - s.slideLength) > 0.01) add('shoeSlideLength', 'Dužina mora odgovarati izabranom klizaču.');
    if (+slider.sideClearance > 0 && Math.abs(+slider.sideClearance - s.slideClearance) > 0.01) add('shoeSlideClearance', 'Zazor mora odgovarati izabranom klizaču.');
  }
  return errors;
}

function shoeModel(element) {
  const g = shoeGeometry(element), { s, fields, t, backT, frontT, w, h, d, overlay, bodyD, baseY, bodyH, openingH } = g;
  const gap = DESK_FRONT_GAP, parts = [], levels = fields.map(() => []);
  function add(name, x, y, z, width, height, depth, cutWidth, cutHeight, type, edges, front = false, extra = {}) {
    parts.push({ name, x, y, z, width, height, depth, cutWidth, cutHeight, type, edges, front, ...extra });
  }
  add('Leva stranica', 0, 0, 0, t, h, bodyD, h, bodyD, 'corpus', { edge_front: 'ABS2' });
  add('Desna stranica', w - t, 0, 0, t, h, bodyD, h, bodyD, 'corpus', { edge_front: 'ABS2' });
  add('Gornja ploča', t, h - t, 0, w - 2 * t, t, bodyD, w - 2 * t, bodyD, 'corpus', { edge_front: 'ABS2' });
  add('Donja ploča', t, baseY, 0, w - 2 * t, t, bodyD, w - 2 * t, bodyD, 'corpus', { edge_front: 'ABS2' });
  add('Sokla', t, 0, bodyD - s.plinthSetback - t, w - 2 * t, baseY, t, w - 2 * t, baseY, 'corpus', { edge_top: 'ABS2', edge_top_dimension: 'width' });
  add('Leđa', t, baseY + t, 0, w - 2 * t, openingH, backT, w - 2 * t, openingH, 'back', {});
  let x = t;
  fields.forEach((field, i) => {
    if (i > 0) {
      add(`Pregrada ${i}`, x, baseY + t, backT, t, openingH, bodyD - backT, openingH, bodyD - backT, 'corpus', { edge_front: 'ABS2' });
      x += t;
    }
    const zFront = bodyD - g.frontSpace(field), run = zFront - backT, n = field.count;
    const left = overlay ? x - (i === 0 ? t : t / 2) + gap / 2 : x + gap;
    const right = overlay ? x + field.width + (i === fields.length - 1 ? t : t / 2) - gap / 2 : x + field.width - gap;
    const faceEdges = { edge_left: 'ABS2', edge_right: 'ABS2', edge_front: 'ABS2', edge_back: 'ABS2' };
    if (field.mode === 'shelves' || field.mode === 'open') {
      const label = field.mode === 'shelves' ? 'polica' : 'pregrada';
      for (let j = 1; j <= n; j++) {
        const y = baseY + t + (openingH - n * t) * j / (n + 1) + (j - 1) * t;
        add(`Polje ${i + 1} — ${label} ${j}`, x, y, backT, field.width, t, run, field.width, run, 'corpus', { edge_front: 'ABS2' });
        levels[i].push(y + t);
      }
    } else if (field.mode === 'angled') {
      const zone = openingH / n, rise = run * Math.tan(g.angle), slant = run / Math.cos(g.angle);
      for (let j = 1; j <= n; j++) {
        const zoneBottom = baseY + t + (j - 1) * zone;
        add(`Polje ${i + 1} — kosa polica ${j}`, x, zoneBottom, backT, field.width, rise + t, run, field.width, slant, 'corpus', { edge_front: 'ABS2' }, false, { sloped: true, cutOnly: true });
        add(`Polje ${i + 1} — graničnik kose police ${j}`, x, zoneBottom + t, zFront - t, field.width, s.stopHeight, t, field.width, s.stopHeight, 'corpus', { edge_top: 'ABS2', edge_top_dimension: 'width' }, false, { onSloped: true });
        for (let k = 0; k < SHOE_SLOPE_STEPS; k++) {
          const step = run / SHOE_SLOPE_STEPS;
          add(`Polje ${i + 1} — kosa polica ${j} (prikaz ${k + 1})`, x, zoneBottom + rise * (1 - (k + 1) / SHOE_SLOPE_STEPS), backT + k * step, field.width, t + rise / SHOE_SLOPE_STEPS, step, field.width, step, 'corpus', {}, false, { visual: true });
        }
        levels[i].push(zoneBottom + t);
      }
    } else if (field.mode === 'tilt') {
      const slot = (openingH - (n - 1) * t) / n, faceH = (bodyH - (n + 1) * gap) / n;
      for (let j = 0; j < n; j++) {
        const slotBottom = baseY + t + (n - 1 - j) * (slot + t);
        if (j < n - 1) {
          add(`Polje ${i + 1} — pregrada nivoa ${j + 1}`, x, slotBottom - t, backT, field.width, t, run, field.width, run, 'corpus', { edge_front: 'ABS2' });
          levels[i].push(slotBottom);
        }
        add(`Polje ${i + 1} — nivo ${j + 1} nosač obuće`, x + 5, slotBottom + SHOE_TRAY_LIFT, backT + 10, field.width - 10, t, run - 20, field.width - 10, run - 20, 'corpus', { edge_front: 'ABS2' });
        if (overlay) {
          const y = baseY + gap + (n - 1 - j) * (faceH + gap);
          add(`Polje ${i + 1} — nivo ${j + 1} kipujući front`, left, y, zFront, right - left, faceH, frontT, right - left, faceH, 'front', faceEdges, true);
        } else {
          add(`Polje ${i + 1} — nivo ${j + 1} kipujući front`, left, slotBottom + gap, zFront, right - left, slot - 2 * gap, frontT, right - left, slot - 2 * gap, 'front', faceEdges, true);
        }
      }
    } else if (field.mode === 'drawers') {
      const slot = openingH / n;
      for (let j = 0; j < n; j++) {
        addPanelDrawer(add, `Polje ${i + 1} — fioka ${j + 1}`, x, baseY + t + (n - j - 1) * slot, field.width, slot, d, frontT, t, backT, s.slideLength, s.slideClearance);
        if (overlay) {
          const part = parts[parts.length - 1], faceH = (bodyH - (n + 1) * gap) / n;
          Object.assign(part, { x: left, y: baseY + gap + (n - j - 1) * (faceH + gap), width: right - left, height: faceH, cutWidth: right - left, cutHeight: faceH });
        }
      }
    }
    if (field.door) {
      const y = overlay ? baseY + gap : baseY + t + gap, faceH = shoeDoorHeight(element);
      add(`Polje ${i + 1} — vrata`, left, y, zFront, right - left, faceH, frontT, right - left, faceH, 'front', faceEdges, true);
    }
    x += field.width;
  });
  return { parts, levels, width: w, height: h, depth: d, bodyDepth: bodyD };
}

const shoeOriginalNormalized = normalized;
normalized = function (values, old = {}) {
  const result = shoeOriginalNormalized(values, old);
  if (result?.type === 'Cipelarnik') {
    result.shoe = shoeSettingsFromValues(values, old);
    result.doors = result.drawers = result.partitions = result.shelves = 0;
  }
  return result;
};
const shoeOriginalPartsFor = partsFor;
partsFor = function (element) {
  if (element.type !== 'Cipelarnik') return shoeOriginalPartsFor(element);
  const errors = shoeValidation(element);
  if (errors.length) {
    console.error('Krojna lista cipelarnika nije dostupna:', errors);
    return [];
  }
  return shoeModel(element).parts.filter(part => !part.visual).map(part => ({
    ...base(part.name, part.type, part.cutWidth, part.cutHeight, 1, part.edges),
    ...(part.name.endsWith(' — vrata') ? { hinges: hinges(part.cutHeight), hinge_holes: hinges(part.cutHeight) } : {}),
    material: materialName(part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId)
  }));
};

function shoeInvalidNote(ctx, x, y) {
  ctx.fillStyle = '#b42318';
  ctx.fillText('Proverite podešavanja cipelarnika.', x, y);
}

function drawShoeFront(ctx, element, x, y, width, height, showFronts) {
  if (shoeValidation(element).length) return shoeInvalidNote(ctx, x, y);
  const model = shoeModel(element), sx = width / model.width, sy = height / model.height;
  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(x, y, width, height);
  for (const part of model.parts) {
    if (part.visual || part.type === 'back' || part.name.includes('kutije') || (part.front && !showFronts)) continue;
    const px = x + part.x * sx, py = y + (model.height - part.y - part.height) * sy;
    const pw = part.width * sx, ph = part.height * sy;
    materialPaint(ctx, material(part.type === 'front' ? element.frontMaterialId : element.corpusMaterialId), px, py, pw, ph, 1);
    ctx.strokeStyle = '#34495e';
    ctx.strokeRect(px, py, pw, ph);
  }
  ctx.restore();
}
const shoeOriginalInterior = drawInterior, shoeOriginalFront = drawFront;
drawInterior = function (ctx, e, x, y, w, h) { return e.type === 'Cipelarnik' ? drawShoeFront(ctx, e, x, y, w, h, false) : shoeOriginalInterior(ctx, e, x, y, w, h); };
drawFront = function (ctx, e, x, y, w, h) { return e.type === 'Cipelarnik' ? drawShoeFront(ctx, e, x, y, w, h, true) : shoeOriginalFront(ctx, e, x, y, w, h); };
const shoeOriginalDimensions = drawFrontDimensions;
drawFrontDimensions = function (ctx, e, x, y, w, h) {
  if (e.type !== 'Cipelarnik') return shoeOriginalDimensions(ctx, e, x, y, w, h);
  dimArrow(ctx, x, y - 24, x + w, y - 24, `${e.width} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + h, `${e.height} mm`);
};
const shoeOriginalSide = drawSideView, shoeOriginalTop = drawTopView;
const shoeOriginalTechnicalSide = drawTechnicalSide, shoeOriginalTechnicalTop = drawTechnicalTop;
function drawShoeSide(ctx, e, x, y, maxWidth, maxHeight) {
  if (shoeValidation(e).length) return shoeInvalidNote(ctx, x, y);
  const g = shoeGeometry(e), scale = Math.min(maxWidth / (e.depth + 60), maxHeight / e.height);
  materialPaint(ctx, material(e.corpusMaterialId), x, y, g.bodyD * scale, e.height * scale, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, g.bodyD * scale, e.height * scale);
  if (g.bodyD < e.depth) {
    materialPaint(ctx, material(e.frontMaterialId), x + g.bodyD * scale, y, (e.depth - g.bodyD) * scale, g.bodyH * scale, 1);
    ctx.strokeRect(x + g.bodyD * scale, y, (e.depth - g.bodyD) * scale, g.bodyH * scale);
  }
  ctx.save();
  ctx.setLineDash([5, 4]);
  const plinthX = x + (g.bodyD - g.s.plinthSetback - g.t) * scale;
  ctx.strokeRect(plinthX, y + g.bodyH * scale, g.t * scale, g.baseY * scale);
  ctx.restore();
  dimArrow(ctx, x, y - 20, x + e.depth * scale, y - 20, `${e.depth} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + e.height * scale, `${e.height} mm`);
}
drawSideView = function (ctx, e, x, y, w, h) { return e.type === 'Cipelarnik' ? drawShoeSide(ctx, e, x, y, w, h) : shoeOriginalSide(ctx, e, x, y, w, h); };
function drawShoeTop(ctx, e, x, y, maxWidth, maxHeight) {
  if (shoeValidation(e).length) return shoeInvalidNote(ctx, x, y);
  const model = shoeModel(e), scale = Math.min(maxWidth / e.width, maxHeight / (e.depth + 45));
  const width = e.width * scale, body = model.bodyDepth * scale, front = (e.depth - model.bodyDepth) * scale;
  materialPaint(ctx, material(e.corpusMaterialId), x, y, width, body, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, width, body);
  ctx.fillStyle = '#c3cfda';
  model.parts.filter(part => /^Pregrada \d+$/.test(part.name)).forEach(part => ctx.fillRect(x + part.x * scale, y, part.width * scale, body));
  if (front > 0) {
    materialPaint(ctx, material(e.frontMaterialId), x, y + body, width, front, 1);
    ctx.strokeRect(x, y + body, width, front);
  }
  dimArrow(ctx, x, y - 22, x + width, y - 22, `${e.width} mm`);
  dimArrow(ctx, x + width + 28, y, x + width + 28, y + e.depth * scale, `${e.depth} mm`);
}
drawTopView = function (ctx, e, x, y, w, h) { return e.type === 'Cipelarnik' ? drawShoeTop(ctx, e, x, y, w, h) : shoeOriginalTop(ctx, e, x, y, w, h); };
drawTechnicalSide = function (ctx, e, x, y, w, h) { return e.type === 'Cipelarnik' ? drawShoeSide(ctx, e, x, y, w, h) : shoeOriginalTechnicalSide(ctx, e, x, y, w, h); };
drawTechnicalTop = function (ctx, e, x, y, w, h) { return e.type === 'Cipelarnik' ? drawShoeTop(ctx, e, x, y, w, h) : shoeOriginalTechnicalTop(ctx, e, x, y, w, h); };
const shoeOriginal3D = cabinet3DModelData;
cabinet3DModelData = function (element, showFronts = false) {
  if (element?.type !== 'Cipelarnik') return shoeOriginal3D(element, showFronts);
  if (shoeValidation(element).length) return { parts: [], width: element.width, height: element.height, depth: element.depth };
  const model = shoeModel(element);
  const parts = model.parts.filter(part => !part.cutOnly && (showFronts || !part.front)).map(part => {
    const materialId = part.type === 'front' ? element.frontMaterialId : part.type === 'back' ? element.backMaterialId : element.corpusMaterialId;
    return { ...part, materialId, kind: part.type, color: cabinet3DColor(material(materialId)?.baseColor, [0.76, 0.68, 0.56]) };
  });
  return { ...model, parts };
};
window.cabinet3DModelData = cabinet3DModelData;
const shoeOriginalRender3D = renderCabinet3D;
renderCabinet3D = function (element) {
  if (element?.type === 'Cipelarnik' && shoeValidation(element).length) {
    cabinet3DStatus('3D prikaz nije dostupan: proverite podešavanja cipelarnika.');
    return;
  }
  return shoeOriginalRender3D(element);
};
const shoeOriginalTechnicalData = technicalDimensionData;
technicalDimensionData = function (element) {
  const data = shoeOriginalTechnicalData(element);
  if (element.type !== 'Cipelarnik' || shoeValidation(element).length) return data;
  const s = element.shoe, t = +material(element.corpusMaterialId)?.thickness || 0;
  const model = shoeModel(element);
  data.construction.carcassHeight = element.height - s.plinthHeight;
  data.construction.usableHeight = data.construction.carcassHeight - 2 * t;
  data.construction.innerWidth = element.width - (s.fieldCount + 1) * t;
  let x = t;
  data.fields = shoeFields(element).map((field, index) => {
    const position = x;
    x += field.width + t;
    const positions = model.levels[index].map(y => element.height - y);
    return { index: index + 1, x: position, width: field.width, clearHeight: data.construction.usableHeight,
      shelfCount: positions.length, shelfPositions: positions, drawerCount: field.mode === 'drawers' ? field.count : 0,
      drawerZoneHeight: field.mode === 'drawers' ? data.construction.usableHeight : 0,
      drawerZoneY: field.mode === 'drawers' ? t : null, rodHeight: null, frontMode: field.mode };
  });
  data.hardware = ['sliderHardwareId', 'hingeHardwareId', 'handleHardwareId', 'shelfSupportHardwareId', 'tiltHardwareId']
    .map(key => hardwareById(s[key])).filter(Boolean).map(item => ({ item, fields: ['Cipelarnik'] }));
  return data;
};
const shoeOriginalHardware = renderHardware;
renderHardware = function () {
  shoeOriginalHardware();
  const elements = db.elements.filter(element => element.projectId === projectId && element.type === 'Cipelarnik');
  if (!elements.length) return;
  const body = $('#hardwareBody');
  if (body.textContent.trim() === 'Nema podataka.') body.textContent = '';
  const summary = body.querySelector('.price-summary');
  if (summary) summary.append(' (bez okova cipelarnika)');
  const rows = elements.flatMap(element => quoteHardwareLinesForElement(element).map(line => {
    const price = quoteOptionalNumber(line.price), known = line.priceSet !== false && price !== null && price >= 0;
    return `<tr><td>${esc(element.name)}</td><td>${esc(line.name)}</td><td>${line.qty} ${esc(line.unit)}</td><td>${known ? `${price.toFixed(2)} €` : 'Nije uneta'}</td><td>${known ? `${(line.qty * price).toFixed(2)} €` : 'Nije poznata'}</td></tr>`;
  })).join('');
  body.insertAdjacentHTML('beforeend', `<h3>Okov cipelarnika</h3>${rows ? `<table class="table"><thead><tr><th>Element</th><th>Artikal</th><th>Količina</th><th>Jed. cena</th><th>Vrednost</th></tr></thead><tbody>${rows}</tbody></table>` : '<p>Nema izabranog okova za ovaj raspored.</p>'}<p>Spojni okov, mehanizam kipovanja i nosivost ne određuju se automatski.</p>`);
};
