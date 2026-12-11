'use strict';

const CUTTING_SHEET_FORMATS = [
  { id: '2800x2070', label: '2800 × 2070 mm', width: 2800, height: 2070 },
  { id: '2800x1300', label: '2800 × 1300 mm', width: 2800, height: 1300 },
  { id: '2500x1250', label: '2500 × 1250 mm', width: 2500, height: 1250 },
  { id: '2440x1220', label: '2440 × 1220 mm', width: 2440, height: 1220 }
];
const DEFAULT_CUTTING_SHEET_FORMAT = CUTTING_SHEET_FORMATS[0];
const CUTTING_SHEET_COLORS = ['#dceeff', '#fce8d5', '#e3f2df', '#f2e5f5', '#fff2bf', '#d8f0ed'];

function packCuttingSheets(parts, sheetFormat, kerfMm, rotationMode, trimMm = 0) {
  if (!sheetFormat || !Number.isFinite(sheetFormat.width) || !Number.isFinite(sheetFormat.height) ||
      sheetFormat.width <= 0 || sheetFormat.height <= 0) {
    throw new RangeError('Format ploče mora imati pozitivnu širinu i visinu.');
  }
  if (!Number.isFinite(kerfMm) || kerfMm < 0) {
    throw new RangeError('Širina reza mora biti broj koji nije negativan.');
  }
  if (!Number.isFinite(trimMm) || trimMm < 0 ||
      trimMm * 2 >= Math.min(sheetFormat.width, sheetFormat.height)) {
    throw new RangeError('Obrezivanje mora biti nenegativno i manje od polovine kraće strane ploče.');
  }
  const usableWidth = sheetFormat.width - trimMm * 2;
  const usableHeight = sheetFormat.height - trimMm * 2;

  const remaining = [];
  const unplaced = [];
  let sequence = 0;
  for (const part of parts) {
    const width = Number(part.width);
    const height = Number(part.height);
    const quantity = Number(part.qty);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 ||
        !Number.isInteger(quantity) || quantity < 0) {
      unplaced.push({ part, reason: 'Neispravne dimenzije ili količina.' });
      continue;
    }
    if (quantity === 0) continue;
    for (let index = 0; index < quantity; index += 1) {
      remaining.push({
        ...part,
        width,
        height,
        instance: sequence++,
        area: width * height
      });
    }
  }
  remaining.sort((a, b) =>
    Math.max(b.width, b.height) - Math.max(a.width, a.height) || b.area - a.area);

  const sheets = [];
  function orientations(part) {
    if (rotationMode === 'grain-vertical' || rotationMode === 'grain-horizontal') {
      const rotated = rotationMode === 'grain-vertical'
        ? part.width > part.height
        : part.height > part.width;
      return [{
        width: rotated ? part.height : part.width,
        height: rotated ? part.width : part.height,
        rotated
      }];
    }
    const result = [{ width: part.width, height: part.height, rotated: false }];
    if (rotationMode === true && part.width !== part.height) {
      result.push({ width: part.height, height: part.width, rotated: true });
    }
    return result;
  }
  function addPlacement(sheet, row, part, orientation) {
    const x = trimMm + row.usedWidth + (row.placements.length ? kerfMm : 0);
    const placement = {
      part,
      x,
      y: row.y,
      width: orientation.width,
      height: orientation.height,
      rotated: orientation.rotated
    };
    row.placements.push(placement);
    row.usedWidth = x + orientation.width - trimMm;
    sheet.placements.push(placement);
    sheet.partArea += orientation.width * orientation.height;
  }
  function newSheet() {
    const sheet = {
      width: sheetFormat.width,
      height: sheetFormat.height,
      rows: [],
      placements: [],
      usedHeight: 0,
      partArea: 0,
      trimMm,
      usableX: trimMm,
      usableY: trimMm,
      usableWidth,
      usableHeight
    };
    sheets.push(sheet);
    return sheet;
  }
  function bestExistingRow(part) {
    let best = null;
    const choices = orientations(part);
    for (const sheet of sheets) {
      for (const row of sheet.rows) {
        for (const orientation of choices) {
          if (orientation.height > row.height) continue;
          const x = trimMm + row.usedWidth + (row.placements.length ? kerfMm : 0);
          const right = x + orientation.width;
          if (right > sheet.width - trimMm) continue;
          const widthSlack = sheet.width - trimMm - right;
          const heightSlack = row.height - orientation.height;
          if (!best || widthSlack < best.widthSlack ||
              (widthSlack === best.widthSlack && heightSlack < best.heightSlack)) {
            best = { sheet, row, orientation, widthSlack, heightSlack };
          }
        }
      }
    }
    return best;
  }
  function createRow(part) {
    const choices = orientations(part)
      .filter(orientation => orientation.width <= usableWidth && orientation.height <= usableHeight)
      .sort((a, b) => a.height - b.height || b.width - a.width);
    for (const orientation of choices) {
      let bestSheet = null;
      let bestSlack = Infinity;
      for (const sheet of sheets) {
        const y = trimMm + sheet.usedHeight + (sheet.rows.length ? kerfMm : 0);
        const bottom = y + orientation.height;
        if (bottom <= sheet.height - trimMm && sheet.height - trimMm - bottom < bestSlack) {
          bestSheet = sheet;
          bestSlack = sheet.height - trimMm - bottom;
        }
      }
      if (bestSheet) return { sheet: bestSheet, orientation };
    }
    if (!choices.length) return null;
    return { sheet: newSheet(), orientation: choices[0] };
  }

  while (remaining.length) {
    let existingPlacement = null;
    let existingIndex = -1;
    for (let index = 0; index < remaining.length; index += 1) {
      existingPlacement = bestExistingRow(remaining[index]);
      if (existingPlacement) {
        existingIndex = index;
        break;
      }
    }
    if (existingPlacement) {
      const [part] = remaining.splice(existingIndex, 1);
      addPlacement(existingPlacement.sheet, existingPlacement.row, part, existingPlacement.orientation);
      continue;
    }

    let rowPlacement = null;
    let rowIndex = -1;
    for (let index = 0; index < remaining.length; index += 1) {
      rowPlacement = createRow(remaining[index]);
      if (rowPlacement) {
        rowIndex = index;
        break;
      }
    }
    if (!rowPlacement) {
      const part = remaining.shift();
      unplaced.push({ part, reason: 'Deo ne staje na izabrani format ploče.' });
      continue;
    }

    const [part] = remaining.splice(rowIndex, 1);
    const y = trimMm + rowPlacement.sheet.usedHeight + (rowPlacement.sheet.rows.length ? kerfMm : 0);
    const row = { y, height: rowPlacement.orientation.height, usedWidth: 0, placements: [] };
    rowPlacement.sheet.rows.push(row);
    rowPlacement.sheet.usedHeight = y + row.height - trimMm;
    addPlacement(rowPlacement.sheet, row, part, rowPlacement.orientation);
  }

  return { sheets, unplaced };
}

function cuttingSettingsFor(projectRecord) {
  const stored = projectRecord?.cuttingSettings || {};
  const kerfMm = Number(stored.kerfMm);
  const trimByMaterial = stored.trimByMaterial && typeof stored.trimByMaterial === 'object' &&
    !Array.isArray(stored.trimByMaterial)
    ? Object.fromEntries(Object.entries(stored.trimByMaterial).filter(([, value]) =>
      Number.isFinite(Number(value)) && Number(value) >= 0).map(([id, value]) => [id, Number(value)]))
    : {};
  return {
    kerfMm: Number.isFinite(kerfMm) && kerfMm >= 0 && kerfMm <= 20 ? kerfMm : 3,
    sheetByMaterial: stored.sheetByMaterial && typeof stored.sheetByMaterial === 'object' &&
      !Array.isArray(stored.sheetByMaterial)
      ? stored.sheetByMaterial
      : {},
    trimByMaterial
  };
}

function cuttingMaterialId(elementData, part) {
  if (part.materialId && material(part.materialId)) return part.materialId;
  if ((part.type === 'front' || part.type === 'front-visible') && material(elementData.frontMaterialId)) {
    return elementData.frontMaterialId;
  }
  if (part.type === 'back' && material(elementData.backMaterialId)) return elementData.backMaterialId;
  if (elementData.corpusMaterialId && material(elementData.corpusMaterialId)) return elementData.corpusMaterialId;
  return db.materials.find(item => item.name === part.material)?.id || '';
}

function cuttingGroupsFor(elements) {
  const groups = new Map();
  const unassigned = [];
  for (const elementData of elements) {
    for (const part of elementPartsWithContext(elementData)) {
      if (part.linear) continue;
      const materialId = cuttingMaterialId(elementData, part);
      const partMaterial = material(materialId);
      if (!partMaterial) {
        unassigned.push({ part, elementData });
        continue;
      }
      if (!groups.has(materialId)) {
        groups.set(materialId, { id: materialId, material: partMaterial, parts: [] });
      }
      groups.get(materialId).parts.push({
        name: part.name,
        elementId: elementData.id,
        elementName: elementData.name,
        width: part.width,
        height: part.height,
        qty: part.qty
      });
    }
  }
  return { groups: [...groups.values()].sort((a, b) => a.material.name.localeCompare(b.material.name, 'sr')), unassigned };
}

function renderCuttingSheet(sheet, materialName, sheetIndex) {
  const placements = sheet.placements.map((placement, index) => {
    const color = CUTTING_SHEET_COLORS[index % CUTTING_SHEET_COLORS.length];
    const title = `${placement.part.elementName} — ${placement.part.name}, ${placement.width} × ${placement.height} mm${placement.rotated ? ', rotirano' : ''}`;
    const label = placement.width >= 180 && placement.height >= 55
      ? `<text x="${placement.x + 8}" y="${placement.y + 24}" font-size="20">${esc(placement.part.name)}${placement.rotated ? ' ↻' : ''}</text>
         <text x="${placement.x + 8}" y="${placement.y + 46}" font-size="16">${placement.width} × ${placement.height}</text>`
      : '';
    return `<g><title>${esc(title)}</title><rect x="${placement.x}" y="${placement.y}" width="${placement.width}" height="${placement.height}" fill="${color}" stroke="#476178" stroke-width="4" vector-effect="non-scaling-stroke" rx="3"/>${label}</g>`;
  }).join('');
  const trim = sheet.trimMm;
  const trimZones = trim
    ? `<g fill="#fbe8e6" stroke="#cf796d" stroke-width="2">
        <rect x="0" y="0" width="${sheet.width}" height="${trim}"/>
        <rect x="0" y="${sheet.height - trim}" width="${sheet.width}" height="${trim}"/>
        <rect x="0" y="${trim}" width="${trim}" height="${sheet.usableHeight}"/>
        <rect x="${sheet.width - trim}" y="${trim}" width="${trim}" height="${sheet.usableHeight}"/>
       </g><rect x="${sheet.usableX}" y="${sheet.usableY}" width="${sheet.usableWidth}" height="${sheet.usableHeight}" fill="none" stroke="#cf796d" stroke-width="4" stroke-dasharray="16 12"/>`
    : '';
  return `<svg class="cutting-sheet-svg" viewBox="0 0 ${sheet.width} ${sheet.height}" role="img" aria-label="${esc(materialName)}, ploča ${sheetIndex + 1}">
    <rect x="0" y="0" width="${sheet.width}" height="${sheet.height}" fill="#fff" stroke="#17324d" stroke-width="7" vector-effect="non-scaling-stroke"/>
    ${trimZones}
    ${placements}
  </svg>`;
}

function renderCuttingGroup(group, settings) {
  const storedFormat = settings.sheetByMaterial[group.id];
  const selectedFormat = CUTTING_SHEET_FORMATS.find(item => item.id === storedFormat) || DEFAULT_CUTTING_SHEET_FORMAT;
  const trimMm = settings.trimByMaterial?.[group.id] ?? 0;
  const grainDirection = group.material.grainDirection;
  const format = grainDirection === 'vertical'
    ? { ...selectedFormat, width: selectedFormat.height, height: selectedFormat.width }
    : selectedFormat;
  const rotationMode = grainDirection === 'vertical'
    ? 'grain-vertical'
    : grainDirection === 'horizontal'
      ? 'grain-horizontal'
      : true;
  const canRotate = rotationMode === true;
  const packed = trimMm * 2 < Math.min(format.width, format.height)
    ? packCuttingSheets(group.parts, format, settings.kerfMm, rotationMode, trimMm)
    : {
      sheets: [],
      unplaced: group.parts.flatMap(part => Array.from({ length: Math.max(1, Number(part.qty) || 1) }, () => ({
        part,
        reason: 'Obrezivanje ivica je preveliko za izabrani format ploče.'
      })))
    };
  const partArea = packed.sheets.reduce((sum, sheet) => sum + sheet.partArea, 0);
  const sheetArea = packed.sheets.length * format.width * format.height;
  const trimArea = packed.sheets.length * (format.width * format.height -
    (format.width - trimMm * 2) * (format.height - trimMm * 2));
  const wasteArea = Math.max(0, sheetArea - partArea);
  const utilization = sheetArea ? partArea / sheetArea * 100 : 0;
  const grainText = canRotate
    ? 'Smer godova nije definisan; delovi se mogu rotirati.'
    : grainDirection === 'vertical'
      ? `Godovi vertikalno prate stranu ploče od ${selectedFormat.width} mm; prikaz ploče je okrenut, a duže ose delova poravnate su sa godovima.`
      : `Godovi horizontalno prate stranu ploče od ${selectedFormat.width} mm; duže ose delova poravnate su sa godovima.`;
  const unplaced = packed.unplaced.length
    ? `<div class="cutting-unplaced"><strong>Delovi koji nisu raspoređeni (${packed.unplaced.length}):</strong><ul>${packed.unplaced.map(item =>
      `<li>${esc(item.part.elementName || '')} — ${esc(item.part.name || '')} (${item.part.width} × ${item.part.height} mm): ${esc(item.reason)}</li>`
    ).join('')}</ul></div>`
    : '';
  const sheets = packed.sheets.map((sheet, index) => {
    const sheetUtilization = sheet.partArea / (sheet.width * sheet.height) * 100;
    return `<article class="cutting-sheet-card">
      <header><strong>Ploča ${index + 1}</strong><span>${sheetUtilization.toFixed(1)}% iskorišćeno</span></header>
      <div class="cutting-sheet-dimensions">${sheet.width} × ${sheet.height} mm · ${sheet.placements.length} delova</div>
      ${renderCuttingSheet(sheet, group.material.name, index)}
    </article>`;
  }).join('');
  return {
    html: `<section class="cutting-material-group">
      <header class="cutting-material-header">
        <div><h3>${esc(group.material.name)}${group.material.thickness ? ` · ${esc(group.material.thickness)} mm` : ''}</h3><span>${esc(grainText)}</span><span>Obrezivanje: ${trimMm} mm po ivici</span></div>
      </header>
      <div class="cutting-material-summary"><strong>${packed.sheets.length} ploča</strong><span>${packed.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0)} raspoređenih delova</span><span>${utilization.toFixed(1)}% ukupne iskorišćenosti</span><span>Otpad: ${(wasteArea / 1e6).toFixed(3)} m²</span></div>
      ${unplaced}
      <div class="cutting-sheet-grid">${sheets || '<p class="cutting-empty">Nema delova koji mogu da se rasporede.</p>'}</div>
    </section>`,
    partArea,
    sheetArea,
    sheetCount: packed.sheets.length,
    placedCount: packed.sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0),
    unplacedCount: packed.unplaced.length,
    unplaced,
    trimMm,
    trimArea,
    wasteArea
  };
}

function renderCuttingOptimization(elements, projectRecord) {
  const { groups, unassigned } = cuttingGroupsFor(elements);
  const settings = cuttingSettingsFor(projectRecord);
  const renderedGroups = groups.map(group => renderCuttingGroup(group, settings));
  const totalSheetArea = renderedGroups.reduce((sum, group) => sum + group.sheetArea, 0);
  const totalPartArea = renderedGroups.reduce((sum, group) => sum + group.partArea, 0);
  const totalSheets = renderedGroups.reduce((sum, group) => sum + group.sheetCount, 0);
  const totalPlaced = renderedGroups.reduce((sum, group) => sum + group.placedCount, 0);
  const totalUnplaced = renderedGroups.reduce((sum, group) => sum + group.unplacedCount, 0);
  const totalUtilization = totalSheetArea ? totalPartArea / totalSheetArea * 100 : 0;
  const unassignedHtml = unassigned.length
    ? `<div class="cutting-unplaced"><strong>Materijal nije prepoznat za ${unassigned.length} delova:</strong><ul>${unassigned.map(item =>
      `<li>${esc(item.elementData.name)} — ${esc(item.part.name)} (${item.part.width} × ${item.part.height} mm)</li>`
    ).join('')}</ul></div>`
    : '';
  const materialSettings = groups.map(group => {
    const format = CUTTING_SHEET_FORMATS.find(item => item.id === settings.sheetByMaterial[group.id]) || DEFAULT_CUTTING_SHEET_FORMAT;
    const trimMm = settings.trimByMaterial?.[group.id] ?? 0;
    return `<tr><td>${esc(group.material.name)}</td><td>${esc(group.material.thickness || '')} mm</td><td><select aria-label="Format ploče za ${esc(group.material.name)}" data-cutting-sheet="${esc(group.id)}">${CUTTING_SHEET_FORMATS.map(item =>
      `<option value="${item.id}" ${item.id === format.id ? 'selected' : ''}>${item.label}</option>`
    ).join('')}</select></td><td><input aria-label="Obrezivanje ivica za ${esc(group.material.name)} (mm po ivici)" type="number" min="0" step="0.1" value="${trimMm}" data-cutting-trim="${esc(group.id)}"></td></tr>`;
  }).join('');
  const results = renderedGroups.map(group => group.html).join('');
  return `<section class="cut-optimizer" id="cutOptimizer">
    <header class="cut-optimizer-header"><div><h2>Optimizacija krojenja</h2><p>Guillotine raspored po materijalu, uz širinu testere i smer godova.</p></div><button type="button" data-cutting-print>Štampaj raspored</button></header>
    <details class="cutting-settings"><summary>Podešavanja rasporeda</summary>
      <div class="cutting-settings-row"><label>Širina reza testere (mm)<input type="number" min="0" max="20" step="0.1" value="${settings.kerfMm}" data-cutting-kerf></label><span>Početna vrednost: 3 mm. Vrednost se čuva uz projekat.</span></div>
      ${materialSettings ? `<div class="cutting-settings-table-wrap"><table class="table"><thead><tr><th>Materijal</th><th>Debljina</th><th>Format ploče</th><th>Obrezivanje po ivici (mm)</th></tr></thead><tbody>${materialSettings}</tbody></table></div>` : '<p>Nema prepoznatih materijala za optimizaciju.</p>'}
    </details>
    <p class="cutting-method-note">Formati i obrezivanje ivica su podesivi po materijalu. Otpad obuhvata obrezane ivice, širinu reza i preostale delove ploče; proverite plan na svojoj testeri pre proizvodnje.</p>
    <div id="cuttingResults">
      <div class="cutting-overview"><strong>${totalSheets} ploča</strong><span>${totalPlaced} delova raspoređeno</span><span>${totalUtilization.toFixed(1)}% iskorišćenosti</span>${totalUnplaced ? `<span class="cutting-warning">${totalUnplaced} delova nije raspoređeno</span>` : ''}</div>
      ${unassignedHtml}${results || '<p class="cutting-empty">Delovi nemaju materijal za optimizaciju.</p>'}
    </div>
  </section>`;
}

function printCuttingOptimization() {
  const results = document.getElementById('cuttingResults');
  if (!results) return;
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Prozor za štampu nije mogao da se otvori. Dozvolite iskačuće prozore za aplikaciju.');
    return;
  }
  printWindow.document.write(`<!doctype html><html lang="sr"><head><meta charset="utf-8"><title>Raspored krojenja</title><style>
    *{box-sizing:border-box}body{font:12px Segoe UI,Arial,sans-serif;color:#172033;margin:20px}.cutting-overview,.cutting-material-summary{display:flex;gap:18px;margin:10px 0;padding:10px;background:#eef4f8}.cutting-material-group{margin:18px 0;page-break-inside:avoid}.cutting-material-header,.cutting-sheet-card header{display:flex;justify-content:space-between;align-items:center;gap:12px}.cutting-material-header h3{margin:0}.cutting-material-header>span,.cutting-sheet-dimensions{color:#526579;font-size:11px}.cutting-sheet-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.cutting-sheet-card{border:1px solid #cbd6df;padding:8px;break-inside:avoid}.cutting-sheet-card header{font-size:11px}.cutting-sheet-svg{display:block;width:100%;height:auto;margin-top:6px;border:1px solid #d5dee8}.cutting-unplaced{padding:8px;background:#fff3e0;color:#7a4700}.cutting-unplaced ul{margin:4px 0;padding-left:22px}@page{margin:12mm}@media print{.cutting-material-group{page-break-inside:auto}}
  </style></head><body><h1>Raspored krojenja — ${esc(project()?.name || '')}</h1>${results.innerHTML}<script>onload=()=>print()<\/script></body></html>`);
  printWindow.document.close();
}

const originalRenderCutForOptimization = renderCut;
renderCut = function () {
  originalRenderCutForOptimization();
  const currentProject = project();
  const elements = currentProject ? db.elements.filter(item => item.projectId === currentProject.id) : [];
  if (!currentProject || !elements.length) return;
  document.getElementById('cutBody').insertAdjacentHTML('afterbegin', renderCuttingOptimization(elements, currentProject));
};

document.getElementById('cutBody').addEventListener('change', event => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
  const currentProject = project();
  if (!currentProject) return;
  const settings = cuttingSettingsFor(currentProject);
  const sheetByMaterial = { ...settings.sheetByMaterial };
  const trimByMaterial = { ...settings.trimByMaterial };

  if (target.matches('[data-cutting-kerf]')) {
    const kerf = Number(target.value);
    if (!Number.isFinite(kerf) || kerf < 0 || kerf > 20) {
      target.setCustomValidity('Unesite širinu reza između 0 i 20 mm.');
      target.reportValidity();
      target.value = String(settings.kerfMm);
      return;
    }
    target.setCustomValidity('');
    currentProject.cuttingSettings = { ...currentProject.cuttingSettings, kerfMm: kerf, sheetByMaterial };
  } else if (target.matches('[data-cutting-sheet]')) {
    const format = CUTTING_SHEET_FORMATS.find(item => item.id === target.value);
    if (!format) {
      target.value = DEFAULT_CUTTING_SHEET_FORMAT.id;
      return;
    }
    const materialId = target.dataset.cuttingSheet;
    const trimMm = trimByMaterial[materialId] ?? 0;
    if (trimMm * 2 >= Math.min(format.width, format.height)) {
      target.setCustomValidity('Izabrani format je premali za podešeno obrezivanje ivica.');
      target.reportValidity();
      target.value = sheetByMaterial[materialId] || DEFAULT_CUTTING_SHEET_FORMAT.id;
      return;
    }
    target.setCustomValidity('');
    sheetByMaterial[materialId] = format.id;
    currentProject.cuttingSettings = { ...currentProject.cuttingSettings, kerfMm: settings.kerfMm, sheetByMaterial, trimByMaterial };
  } else if (target.matches('[data-cutting-trim]')) {
    const materialId = target.dataset.cuttingTrim;
    const trimMm = Number(target.value);
    const format = CUTTING_SHEET_FORMATS.find(item =>
      item.id === sheetByMaterial[materialId]) || DEFAULT_CUTTING_SHEET_FORMAT;
    if (!Number.isFinite(trimMm) || trimMm < 0 ||
        trimMm * 2 >= Math.min(format.width, format.height)) {
      target.setCustomValidity('Unesite obrezivanje manje od polovine kraće strane izabrane ploče.');
      target.reportValidity();
      target.value = String(settings.trimByMaterial[materialId] ?? 0);
      return;
    }
    target.setCustomValidity('');
    trimByMaterial[materialId] = trimMm;
    currentProject.cuttingSettings = { ...currentProject.cuttingSettings, kerfMm: settings.kerfMm, sheetByMaterial, trimByMaterial };
  } else {
    return;
  }
  save();
});

document.getElementById('cutBody').addEventListener('click', event => {
  if (event.target.closest('[data-cutting-print]')) printCuttingOptimization();
});

renderCut();
