function optionalDimensionField(label, name, value) {
  const fieldId = `hardware-${name}`;
  const inputValue = value === null || value === undefined ? '' : esc(value);
  return `<div class="field"><label for="${fieldId}">${label}</label><input id="${fieldId}" name="${name}" type="number" min="0" step="any" value="${inputValue}"></div>`;
}

const originalTechnicalHardwareForm = hardwareForm;
hardwareForm = function (item = {}) {
  let html = originalTechnicalHardwareForm(item);
  if (!(+item.cupDiameter > 0)) {
    html = html.replace(/<div class="field"><label>Prečnik čašice šarke \(mm\)<\/label><input name="cupDiameter" type="number" value="[^"]*" required><\/div>/, optionalDimensionField('Prečnik čašice šarke (mm)', 'cupDiameter', null));
  }
  if (!(+item.cupDepth > 0)) {
    html = html.replace(/<div class="field"><label>Dubina čašice \(mm\)<\/label><input name="cupDepth" type="number" value="[^"]*" required><\/div>/, optionalDimensionField('Dubina čašice (mm)', 'cupDepth', null));
  }
  return html +
    '<div class="technical-hardware-fields"><h3>Podaci za bušenje i montažu (opciono)</h3>' +
    optionalDimensionField('Prečnik montažne rupe (mm)', 'mountingHoleDiameter', item.mountingHoleDiameter) +
    optionalDimensionField('Dubina montažne rupe (mm)', 'mountingHoleDepth', item.mountingHoleDepth) +
    optionalDimensionField('Razmak centara montažnih rupa (mm)', 'mountingHoleSpacing', item.mountingHoleSpacing) +
    optionalDimensionField('Odstojanje montažne rupe od ivice (mm)', 'mountingEdgeOffset', item.mountingEdgeOffset) +
    '</div>';
};

const originalTechnicalHardwareFromData = hardwareFromData;
hardwareFromData = function (data, old = {}) {
  const item = originalTechnicalHardwareFromData(data, old);
  ['mountingHoleDiameter', 'mountingHoleDepth', 'mountingHoleSpacing', 'mountingEdgeOffset'].forEach(key => {
    const raw = String(data[key] ?? '').trim();
    item[key] = raw === '' ? null : Number(raw);
  });
  return item;
};

const originalTechnicalHardwareLibraryRender = renderHardwareLibrary;
renderHardwareLibrary = function () {
  originalTechnicalHardwareLibraryRender();
  (db.hardware || []).forEach(item => {
    const card = Array.from(document.querySelectorAll('[data-hid]')).find(node => node.dataset.hid === item.id);
    const metadata = card?.querySelector('.hardware-meta');
    if (!metadata) return;
    const details = [];
    if (item.category === 'hinge' && item.cupDiameter) {
      details.push(`Čašica Ø${item.cupDiameter} × ${item.cupDepth || '—'} mm`);
    }
    if (item.mountingHoleDiameter || item.mountingHoleDepth) {
      details.push(`Montaža Ø${item.mountingHoleDiameter ?? '—'} × ${item.mountingHoleDepth ?? '—'} mm`);
    }
    if (item.mountingHoleSpacing) details.push(`Razmak ${item.mountingHoleSpacing} mm`);
    if (item.mountingEdgeOffset) details.push(`Odstojanje od ivice ${item.mountingEdgeOffset} mm`);
    if (!details.length) return;
    const tag = document.createElement('span');
    tag.className = 'hardware-tag';
    tag.textContent = details.join(' | ');
    metadata.appendChild(tag);
  });
};

function technicalHardwareForPoint(point) {
  const item = point.hardwareId ? hardwareById(point.hardwareId) : null;
  if (!item) return { diameter: null, depth: null };
  if (point.holeType === 'cup' && item.category === 'hinge') {
    return { diameter: +item.cupDiameter || null, depth: +item.cupDepth || null };
  }
  if (point.holeType === 'mounting') {
    return {
      diameter: +item.mountingHoleDiameter || null,
      depth: +item.mountingHoleDepth || null
    };
  }
  return { diameter: null, depth: null };
}

function technicalPointValue(value) {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function technicalMountingPointsFromValues(values = {}) {
  const count = Math.max(0, Math.min(100, Number(values.mountingPointCount) || 0));
  return Array.from({ length: count }, (_, index) => {
    const value = key => values[`mountingPoint_${index}_${key}`] ?? '';
    return {
      hardwareId: String(value('hardwareId')),
      component: String(value('component')).trim(),
      view: String(value('view') || 'front'),
      x: technicalPointValue(value('x')),
      y: technicalPointValue(value('y')),
      holeType: String(value('holeType') || 'mounting'),
      diameter: technicalPointValue(value('diameter')),
      depth: technicalPointValue(value('depth'))
    };
  });
}

const originalTechnicalNormalized = normalized;
normalized = function (values, old = {}) {
  const element = originalTechnicalNormalized(values, old);
  if (!element) return null;
  if (Object.prototype.hasOwnProperty.call(values, 'mountingPointCount')) {
    element.mountingPoints = technicalMountingPointsFromValues(values);
  } else if (Array.isArray(values.mountingPoints)) {
    element.mountingPoints = values.mountingPoints.map(point => ({ ...point }));
  } else {
    element.mountingPoints = Array.isArray(old.mountingPoints) ? old.mountingPoints.map(point => ({ ...point })) : [];
  }
  return element;
};

function technicalMountingPointsMarkup(points = []) {
  const rows = Array.isArray(points) ? points : [];
  const hardwareOptions = selected => [
    `<option value="" ${selected ? '' : 'selected'}>Bez povezivanja sa artiklom</option>`,
    ...(db.hardware || []).map(item =>
      `<option value="${esc(item.id)}" ${String(item.id) === String(selected) ? 'selected' : ''}>${esc(item.sku)} — ${esc(item.name)}</option>`)
  ].join('');
  const viewOptions = [
    ['front', 'Prednji pogled'],
    ['side', 'Bočni pogled'],
    ['top', 'Pogled odozgo']
  ];
  const holeOptions = [
    ['mounting', 'Montažna rupa'],
    ['cup', 'Čašica šarke'],
    ['other', 'Drugo']
  ];
  const renderRow = (point = {}, index) => {
    const name = key => `mountingPoint_${index}_${key}`;
    const hardwareDimensions = technicalHardwareForPoint(point);
    const options = (items, selected) => items.map(([value, label]) =>
      `<option value="${value}" ${selected === value ? 'selected' : ''}>${label}</option>`).join('');
    const input = (key, value, label, placeholder = '') =>
      `<input aria-label="${label}" name="${name(key)}" type="number" min="0" step="any" value="${value ?? ''}" placeholder="${esc(placeholder)}">`;
    return `<tr>
      <td><select aria-label="Okov tačke ${index + 1}" name="${name('hardwareId')}">${hardwareOptions(point.hardwareId)}</select></td>
      <td><input aria-label="Komponenta tačke ${index + 1}" name="${name('component')}" type="text" value="${esc(point.component || '')}" placeholder="Opis ako nema artikla"></td>
      <td><select aria-label="Pogled tačke ${index + 1}" name="${name('view')}">${options(viewOptions, point.view || 'front')}</select></td>
      <td>${input('x', point.x, 'X tačke ' + (index + 1) + ' u mm')}</td>
      <td>${input('y', point.y, 'Y tačke ' + (index + 1) + ' u mm')}</td>
      <td><select aria-label="Tip rupe tačke ${index + 1}" name="${name('holeType')}">${options(holeOptions, point.holeType || 'mounting')}</select></td>
      <td>${input('diameter', point.diameter, 'Prečnik rupe tačke ' + (index + 1) + ' u mm', hardwareDimensions.diameter ? `${hardwareDimensions.diameter} iz biblioteke` : '')}</td>
      <td>${input('depth', point.depth, 'Dubina rupe tačke ' + (index + 1) + ' u mm', hardwareDimensions.depth ? `${hardwareDimensions.depth} iz biblioteke` : '')}</td>
      <td><button type="button" class="red" data-technical-point-remove="${index}" aria-label="Ukloni tačku ${index + 1}">Ukloni</button></td>
    </tr>`;
  };
  return `<div class="technical-mounting-editor">
    <p>X i Y se mere u milimetrima od gornjeg levog ugla izabranog ortogonalnog pogleda. Unesite jednu rupu po redu. Prečnik i dubina mogu se preuzeti iz povezanog artikla; nepostavljene mere se ne pretpostavljaju.</p>
    <input type="hidden" name="mountingPointCount" value="${rows.length}">
    <div class="technical-mounting-table-wrap"><table class="table technical-mounting-table">
      <thead><tr><th>Artikal okova</th><th>Komponenta</th><th>Pogled</th><th>X [mm]</th><th>Y [mm]</th><th>Tip rupe</th><th>Ø [mm]</th><th>Dubina [mm]</th><th></th></tr></thead>
      <tbody>${rows.map(renderRow).join('')}</tbody>
    </table></div>
    <button type="button" data-technical-point-add>+ Dodaj tačku</button>
  </div>`;
}

function technicalMountingPointRows(form) {
  const rows = Array.from(form.querySelectorAll('.technical-mounting-table tbody tr'));
  return rows.map(row => {
    const value = key => row.querySelector(`[name$="_${key}"]`)?.value ?? '';
    return {
      hardwareId: value('hardwareId'),
      component: value('component').trim(),
      view: value('view') || 'front',
      x: technicalPointValue(value('x')),
      y: technicalPointValue(value('y')),
      holeType: value('holeType') || 'mounting',
      diameter: technicalPointValue(value('diameter')),
      depth: technicalPointValue(value('depth'))
    };
  });
}

function initializeTechnicalMountingPointEditor(form) {
  if (form.dataset.technicalMountingEditorInitialized) return;
  form.dataset.technicalMountingEditorInitialized = 'true';
  form.addEventListener('click', event => {
    const addButton = event.target.closest('[data-technical-point-add]');
    const removeButton = event.target.closest('[data-technical-point-remove]');
    if (!addButton && !removeButton) return;
    const container = form.querySelector('.technical-mounting-editor');
    if (!container) return;
    const rows = technicalMountingPointRows(form);
    if (addButton) {
      if (rows.length >= 100) return;
      rows.push({});
    } else {
      rows.splice(Number(removeButton.dataset.technicalPointRemove), 1);
    }
    const wrapper = document.createElement('template');
    wrapper.innerHTML = technicalMountingPointsMarkup(rows);
    container.replaceWith(wrapper.content.firstElementChild);
    form.dispatchEvent(new Event('input', { bubbles: true }));
  });
  form.addEventListener('change', event => {
    const select = event.target.closest('.technical-mounting-table select[name$="_hardwareId"], .technical-mounting-table select[name$="_holeType"]');
    if (!select) return;
    const row = select.closest('tr');
    const point = technicalMountingPointRows(form)[Array.from(row.parentElement.children).indexOf(row)];
    const dimensions = technicalHardwareForPoint(point);
    const diameter = row.querySelector('[name$="_diameter"]');
    const depth = row.querySelector('[name$="_depth"]');
    diameter.placeholder = dimensions.diameter ? `${dimensions.diameter} iz biblioteke` : '';
    depth.placeholder = dimensions.depth ? `${dimensions.depth} iz biblioteke` : '';
  });
}

function technicalDimensionData(element) {
  const thickness = +(material(element.corpusMaterialId)?.thickness || 18);
  const effectiveHeight = element.type === 'Garderober' ? wardrobeUsableHeight(element) : constructionHeight(element);
  const verticalOffset = element.type === 'Donji kuhinjski' ? LOWER_KITCHEN_WORKTOP_THICKNESS : 0;
  const fields = supportsUnifiedFields(element.type) ? unifiedFieldConfigs(element, thickness) : [];
  const parts = partsFor(element);
  const drawerZone = field => field.drawers
    ? Math.min(effectiveHeight * 0.65, effectiveHeight * field.drawerZoneHeight / effectiveHeight)
    : 0;
  let fieldX = thickness;
  const fieldDimensions = fields.map((field, index) => {
    const zone = drawerZone(field);
    const shelfSpan = Math.max(0, effectiveHeight - 2 * thickness - zone);
    const shelfPositions = Array.from({ length: field.shelves }, (_, shelfIndex) =>
      verticalOffset + thickness + shelfSpan * (shelfIndex + 1) / (field.shelves + 1));
    const front = frontMode(field.frontMode);
    const result = {
      index: index + 1,
      x: fieldX,
      width: field.width,
      clearHeight: Math.max(0, effectiveHeight - 2 * thickness - zone),
      shelfCount: field.shelves,
      shelfPositions,
      drawerCount: field.drawers,
      drawerZoneHeight: zone,
      drawerZoneY: zone ? (front.drawersTop ? verticalOffset : verticalOffset + effectiveHeight - zone) : null,
      rodHeight: field.rod ? field.rodHeight : null,
      frontMode: field.frontMode
    };
    fieldX += field.width + thickness;
    return result;
  });
  const selectedHardware = new Map();
  fields.forEach((field, index) => {
    ['hingeHardwareId', 'handleHardwareId', 'sliderHardwareId', 'shelfSupportHardwareId', 'rodHardwareId']
      .forEach(key => {
        const item = field[key] ? hardwareById(field[key]) : null;
        if (!item) return;
        if (!selectedHardware.has(item.id)) selectedHardware.set(item.id, { item, fields: [] });
        selectedHardware.get(item.id).fields.push(index + 1);
      });
  });
  const construction = {
    carcassHeight: constructionHeight(element),
    usableHeight: effectiveHeight,
    carcassThickness: thickness,
    innerWidth: element.width - 2 * thickness - Math.max(0, +element.partitions || 0) * thickness
  };
  if (element.type === 'Garderober') construction.plinthHeight = WARDROBE_BOTTOM_OFFSET;
  if (element.type === 'Donji kuhinjski') {
    construction.feetHeight = LOWER_KITCHEN_FEET_HEIGHT;
    construction.worktopThickness = LOWER_KITCHEN_WORKTOP_THICKNESS;
    construction.worktopDepth = element.depth + 40;
    construction.feetCount = lowerKitchenFeetCount(element);
  }
  if (element.type === 'Gornji kuhinjski') {
    construction.wallHangerWidth = element.width - 2 * thickness;
    construction.wallHangerHeight = 100;
  }
  return {
    overall: { width: element.width, height: element.height, depth: element.depth },
    construction,
    fields: fieldDimensions,
    parts,
    hardware: Array.from(selectedHardware.values()),
    mountingPoints: Array.isArray(element.mountingPoints) ? element.mountingPoints : []
  };
}

function technicalPointResolvedDimensions(point) {
  const fromHardware = technicalHardwareForPoint(point);
  return {
    diameter: point.diameter ?? fromHardware.diameter,
    depth: point.depth ?? fromHardware.depth
  };
}

function technicalDimensionRows(element) {
  const data = technicalDimensionData(element);
  const rows = [];
  data.fields.forEach(field => {
    rows.push({
      group: 'Polja',
      name: `Polje ${field.index} — X od leve spoljne ivice`,
      dimensions: `${field.x} mm`
    });
    rows.push({
      group: 'Polja',
      name: `Polje ${field.index} — otvor`,
      dimensions: `${field.width} × ${field.clearHeight} mm`
    });
    if (field.drawerZoneHeight) {
      rows.push({
        group: 'Fioke',
        name: `Zona fioka — polje ${field.index}, X od vrha`,
        dimensions: `${field.drawerZoneY} mm; visina ${field.drawerZoneHeight} mm`
      });
    }
    field.shelfPositions.forEach((position, index) => {
      rows.push({
        group: 'Police',
        name: `Polica ${index + 1} — polje ${field.index}, kota od vrha`,
        dimensions: `${position.toFixed(1)} mm`
      });
    });
  });
  data.parts.forEach(part => {
    const materialId = part.materialId || (
      part.type === 'back' ? element.backMaterialId
        : part.type === 'front' ? element.frontMaterialId
          : element.corpusMaterialId
    );
    const partMaterial = material(materialId);
    rows.push({
      group: part.type === 'front' || part.type === 'front-visible' ? 'Frontovi' : 'Delovi',
      name: part.name,
      dimensions: `${part.width} × ${part.height} mm`,
      quantity: part.qty,
      thickness: part.name === 'Radna ploča 37 mm'
        ? LOWER_KITCHEN_WORKTOP_THICKNESS
        : partMaterial ? +partMaterial.thickness : null
    });
  });
  return rows;
}

function technicalDimensionScheduleHtml(element) {
  const data = technicalDimensionData(element);
  const details = [];
  details.push(`Spoljne mere: ${data.overall.width} × ${data.overall.height} × ${data.overall.depth} mm.`);
  if (element.type === 'Krevet' && !bedValidation(element).length) {
    const bed = element.bed;
    const d = bedDimensions({ mode: 'frame', width: element.width, length: element.depth,
      thickness: Number(material(element.corpusMaterialId).thickness), sideGap: bed.sideGap,
      endGap: bed.endGap, headboardThickness: bed.headboard === 'panel' ? Number(material(element.corpusMaterialId).thickness) : 0 });
    details.push(`Ram: ${bedDisplay(element.width)} × ${bedDisplay(element.depth)} mm, visina od poda ${bedDisplay(element.height)} mm. Dušek: ${bedDisplay(d.mattressWidth)} × ${bedDisplay(d.mattressLength)} mm.`);
    details.push('Ukupne mere uključuju uzglavlje i zatvorene preklopne frontove. Putanja se proverava za jednu fioku dok su ostale zatvorene; okov, spojeve i nosivost proverava proizvođač.');
  } else if (element.type === 'Trpezarijski sto') {
    const table = element.diningTable || diningTableSettings({}, element);
    details.push(`Visina nogu: ${data.construction.carcassHeight} mm; razmak između nogu: ${data.construction.innerWidth} mm; debljina ploče: ${data.construction.carcassThickness} mm.`);
    if (table.extension === 'extendable') details.push(`Dužina razvučenog stola: ${Number(element.width) + table.insertLength} mm; umetak: ${table.insertLength} mm. Pristup, spojeve i kompatibilnost mehanizma proverava proizvođač.`);
  } else {
    details.push(`Korpus: ${data.construction.innerWidth} mm unutrašnje širine; visina ${data.construction.carcassHeight} mm; korisna visina ${data.construction.usableHeight} mm; debljina materijala ${data.construction.carcassThickness} mm.`);
  }
  if (data.construction.plinthHeight) details.push(`Sokla garderobera: ${data.construction.plinthHeight} mm.`);
  if (data.construction.feetHeight) {
    details.push(`Stopice: ${data.construction.feetHeight} mm, ${data.construction.feetCount} kom. Radna ploča: ${data.construction.worktopThickness} mm debljine × ${data.construction.worktopDepth} mm dubine.`);
  }
  if (data.construction.wallHangerWidth) {
    details.push(`Zidni veznik: ${data.construction.wallHangerWidth} × ${data.construction.wallHangerHeight} mm.`);
  }
  const dimensionRows = technicalDimensionRows(element);
  const pointRows = data.mountingPoints.map((point, index) => {
    const dimensions = technicalPointResolvedDimensions(point);
    const hardware = point.hardwareId ? hardwareById(point.hardwareId) : null;
    return `<tr><td>D${index + 1}</td><td>${esc(point.component || hardware?.name || 'Tačka montaže')}</td><td>${esc({ front: 'Prednji', side: 'Bočni', top: 'Odozgo' }[point.view] || point.view)}</td><td>${esc(point.x ?? '—')}</td><td>${esc(point.y ?? '—')}</td><td>${esc(dimensions.diameter ?? 'nije definisano')}</td><td>${esc(dimensions.depth ?? 'nije definisano')}</td></tr>`;
  }).join('');
  const hardwareRows = data.hardware.map(({ item, fields }) => {
    const values = [
      item.category === 'hinge' ? `Čašica Ø${item.cupDiameter || '—'} × ${item.cupDepth || '—'} mm` : '',
      `Montažna rupa Ø${item.mountingHoleDiameter ?? '—'} × ${item.mountingHoleDepth ?? '—'} mm`,
      `Razmak rupa ${item.mountingHoleSpacing ?? item.holeSpacing ?? '—'} mm`,
      `Odstojanje od ivice ${item.mountingEdgeOffset ?? '—'} mm`
    ].filter(Boolean).join('; ');
    return `<tr><td>${esc(item.sku || item.name)}</td><td>${esc(item.name)}</td><td>${fields.join(', ')}</td><td>${esc(values)}</td></tr>`;
  }).join('');
  return `<section class="technical-dimension-schedule">
    <h3>Dimenzioni raspored — ${esc(element.name)}</h3>
    <p>${details.map(esc).join('<br>')}</p>
    <h4>Otvori, police i krojne mere</h4>
    <div class="technical-schedule-table-wrap"><table class="table"><thead><tr><th>Grupa</th><th>Stavka</th><th>Dimenzije / kota [mm]</th><th>Količina</th><th>Debljina</th></tr></thead><tbody>${dimensionRows.map(row => `<tr><td>${esc(row.group)}</td><td>${esc(row.name)}</td><td>${esc(row.dimensions)}</td><td>${row.quantity ?? '—'}</td><td>${row.thickness === null ? 'nije definisano' : `${row.thickness} mm`}</td></tr>`).join('')}</tbody></table></div>
    <h4>Okovi i podaci za bušenje</h4>
    ${hardwareRows ? `<div class="technical-schedule-table-wrap"><table class="table"><thead><tr><th>Šifra</th><th>Artikal</th><th>Polja</th><th>Podaci iz biblioteke</th></tr></thead><tbody>${hardwareRows}</tbody></table></div>` : '<p>Nisu povezani konkretni artikli iz biblioteke okova.</p>'}
    <h4>Koordinate rupa i montaže</h4>
    ${pointRows ? `<div class="technical-schedule-table-wrap"><table class="table"><thead><tr><th>Tačka</th><th>Komponenta</th><th>Pogled</th><th>X [mm]</th><th>Y [mm]</th><th>Ø [mm]</th><th>Dubina [mm]</th></tr></thead><tbody>${pointRows}</tbody></table></div>` : '<p>Nema unetih koordinata montaže. Nedostajuće pozicije i mere rupa nisu pretpostavljene.</p>'}
  </section>`;
}

const originalTechnicalSheet = drawTechnicalSheet;
drawTechnicalSheet = function (ctx, element) {
  originalTechnicalSheet(ctx, element);
  ctx.fillStyle = '#fff';
  ctx.fillRect(80, 40, 410, 62);
  technicalViewTitle(ctx, 'PREDNJI POGLED', 90, 62);
  const scale = Math.min(390 / element.width, 460 / element.height);
  drawFrontDimensions(ctx, element, 90, 105, element.width * scale, element.height * scale);
  const views = {
    front: { x: 90, y: 105, scale, width: element.width, height: element.height },
    side: {
      x: 690, y: 110,
      scale: Math.min(260 / (element.depth + 60), 270 / element.height),
      width: element.depth, height: element.height
    },
    top: {
      x: 650, y: 445,
      scale: Math.min(390 / element.width, 120 / (element.depth + 45)),
      width: element.width, height: element.depth
    }
  };
  if (element.type === 'Krevet' && !bedValidation(element).length) {
    const model = bedModel(element);
    views.front = { x: 90, y: 105,
      scale: Math.min(element.width * scale / model.overallWidth, element.height * scale / model.overallHeight),
      width: model.overallWidth, height: model.overallHeight };
    views.side = { x: 690, y: 110,
      scale: Math.min(260 / model.overallLength, 270 / model.overallHeight),
      width: model.overallLength, height: model.overallHeight };
    views.top = { x: 650, y: 445,
      scale: Math.min(390 / model.overallWidth, 120 / model.overallLength),
      width: model.overallWidth, height: model.overallLength };
  }
  (Array.isArray(element.mountingPoints) ? element.mountingPoints : []).forEach((point, index) => {
    const view = views[point.view];
    if (!view || point.x === null || point.y === null) return;
    const diameter = technicalPointResolvedDimensions(point).diameter;
    const px = view.x + point.x * view.scale;
    const py = view.y + point.y * view.scale;
    const radius = Math.max(3, Math.min(14, (+(diameter || 0) * view.scale) / 2));
    ctx.save();
    ctx.strokeStyle = '#7c3aed';
    ctx.fillStyle = '#7c3aed';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - radius - 3, py);
    ctx.lineTo(px + radius + 3, py);
    ctx.moveTo(px, py - radius - 3);
    ctx.lineTo(px, py + radius + 3);
    ctx.stroke();
    ctx.font = '10px Segoe UI';
    ctx.fillText(`D${index + 1}`, px + radius + 3, py - radius - 2);
    ctx.restore();
  });
};

const originalTechnicalDraw = draw;
draw = function () {
  originalTechnicalDraw();
  const schedule = document.getElementById('technicalDimensionSchedule');
  if (!schedule) return;
  const current = element();
  schedule.hidden = previewMode !== 'technical' || !current;
  schedule.innerHTML = schedule.hidden ? '' : technicalDimensionScheduleHtml(current);
};

printableElementGroup = function (element, index) {
  const technical = technicalSheetDataUrl(element);
  return `<section class="element-cut-group"><header class="element-cut-header"><h3>${index + 1}. ${esc(element.type)} — ${esc(element.name)}</h3><div class="element-cut-meta">${element.width} × ${element.height} × ${element.depth} mm</div></header><div class="pdf-comparison"><img src="${technical}" alt="Tehnički prikaz ${esc(element.name)}"></div>${technicalDimensionScheduleHtml(element)}${cutTableForElement(element, index)}</section>`;
};

draw();
