'use strict';

function overlayDepthInfo(element) {
  if (!element.depthIncludesOverlay || !supportsUnifiedFields(element.type)) return { reduction: 0, fields: [] };
  const thickness = +(material(element.corpusMaterialId)?.thickness || 18);
  const fields = unifiedFieldConfigs(element, thickness);
  const overlays = [];
  fields.forEach(field => {
    const mode = frontMode(field.frontMode);
    if (mode.hasDoor && !isInsetDoorElement(element)) overlays.push(field.doorFrontMaterialId || element.frontMaterialId);
    if (mode.externalDrawers && field.drawers && !isInsetDrawerField(field)) {
      for (let i = 0; i < field.drawers; i++) overlays.push(field.drawerFrontMaterialIds?.[i] || element.frontMaterialId);
    }
  });
  const values = overlays.map(id => Number(material(id)?.thickness));
  return { reduction: values.length ? Math.max(...values) : 0, fields, valid: values.every(value => Number.isFinite(value) && value > 0) };
}

function totalDepthValidation(element) {
  if (!element.depthIncludesOverlay || !supportsUnifiedFields(element.type)) return [];
  const info = overlayDepthInfo(element), errors = [];
  if (!info.valid) errors.push({ field: 'frontMaterialId', message: 'Materijali preklopnih frontova moraju imati pozitivnu debljinu.' });
  const bodyDepth = Number(element.depth) - info.reduction;
  if (!Number.isFinite(bodyDepth) || bodyDepth <= 40) errors.push({ field: 'depth', message: 'Ukupna dubina mora ostaviti više od 40 mm za korpus iza preklopnog fronta.' });
  info.fields.forEach((field, index) => {
    if (field.drawers && (!Number.isFinite(Number(field.sliderLength)) || Number(field.sliderLength) < 250 || Number(field.sliderLength) > bodyDepth - 40)) {
      errors.push({ field: `field_${index}_sliderLength`, message: `Klizač u polju ${index + 1} mora biti najmanje 250 mm i stati u korpus iza fronta.` });
    }
  });
  return errors;
}

const totalDepthOriginalParts = partsFor;
partsFor = function (element) {
  const info = overlayDepthInfo(element);
  const errors = totalDepthValidation(element);
  if (errors.length) {
    console.error('Krojna lista nije dostupna zbog ukupne dubine:', errors);
    return [];
  }
  if (!info.reduction) return totalDepthOriginalParts(element);
  return totalDepthOriginalParts({ ...element, depth: element.depth - info.reduction });
};

const totalDepthOriginal3D = cabinet3DModelData;
cabinet3DModelData = function (element, showFronts = false) {
  const info = element ? overlayDepthInfo(element) : { reduction: 0 };
  if (element && totalDepthValidation(element).length) return { parts: [], width: element.width, height: element.height, depth: element.depth };
  if (!info.reduction) return totalDepthOriginal3D(element, showFronts);
  const bodyDepth = element.depth - info.reduction;
  const model = totalDepthOriginal3D({ ...element, depth: bodyDepth }, showFronts);
  const parts = model.parts.map(part => {
    if (part.kind !== 'front') return part;
    const door = part.name.match(/^Vrata polja (\d+)/);
    const drawer = part.name.match(/^Front fioke (\d+)\./);
    const field = info.fields[Number((door || drawer)?.[1]) - 1];
    if (!field) return part;
    const overlay = door ? !isInsetDoorElement(element) : !isInsetDrawerField(field);
    const frontT = Number(material(part.materialId)?.thickness);
    if (!(frontT > 0)) return part;
    return { ...part, z: overlay ? bodyDepth : bodyDepth - frontT, depth: frontT };
  });
  return { ...model, depth: element.depth, parts };
};
window.cabinet3DModelData = cabinet3DModelData;
const totalDepthOriginalRender3D = renderCabinet3D;
renderCabinet3D = function (element) {
  if (element && totalDepthValidation(element).length) {
    cabinet3DStatus('3D prikaz nije dostupan: proverite ukupnu dubinu i klizače.');
    return;
  }
  return totalDepthOriginalRender3D(element);
};

function drawTotalDepthSide(ctx, element, x, y, maxWidth, maxHeight) {
  const info = overlayDepthInfo(element), total = element.depth;
  const scale = Math.min(maxWidth / (total + 60), maxHeight / element.height);
  const lower = element.type === 'Donji kuhinjski', feet = lower ? LOWER_KITCHEN_FEET_HEIGHT : 0;
  const worktop = lower ? LOWER_KITCHEN_WORKTOP_THICKNESS : 0, bodyHeight = element.height - feet - worktop;
  const bodyDepth = total - info.reduction, bodyY = y + worktop * scale;
  materialPaint(ctx, material(element.corpusMaterialId), x, bodyY, bodyDepth * scale, bodyHeight * scale, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, bodyY, bodyDepth * scale, bodyHeight * scale);
  materialPaint(ctx, material(element.frontMaterialId), x + bodyDepth * scale, bodyY, info.reduction * scale, bodyHeight * scale, 1);
  ctx.strokeRect(x + bodyDepth * scale, bodyY, info.reduction * scale, bodyHeight * scale);
  if (lower) {
    materialPaint(ctx, material(element.corpusMaterialId), x, y, (bodyDepth + 40) * scale, worktop * scale, 1);
    ctx.strokeRect(x, y, (bodyDepth + 40) * scale, worktop * scale);
    ctx.fillStyle = '#65717a';
    ctx.fillRect(x + bodyDepth * scale * 0.1, bodyY + bodyHeight * scale, Math.max(3, 25 * scale), feet * scale);
    ctx.fillRect(x + bodyDepth * scale * 0.85, bodyY + bodyHeight * scale, Math.max(3, 25 * scale), feet * scale);
  }
  dimArrow(ctx, x, y - 20, x + total * scale, y - 20, `${total} mm`);
  dimArrow(ctx, x - 28, y, x - 28, y + element.height * scale, `${element.height} mm`);
}
const totalDepthOriginalSide = drawSideView, totalDepthOriginalTechnicalSide = drawTechnicalSide;
drawSideView = function (ctx, e, x, y, w, h) {
  return overlayDepthInfo(e).reduction > 0 ? drawTotalDepthSide(ctx, e, x, y, w, h) : totalDepthOriginalSide(ctx, e, x, y, w, h);
};
drawTechnicalSide = function (ctx, e, x, y, w, h) {
  if (!overlayDepthInfo(e).reduction) return totalDepthOriginalTechnicalSide(ctx, e, x, y, w, h);
  technicalViewTitle(ctx, 'BOČNI POGLED', x, y - 40);
  return drawTotalDepthSide(ctx, e, x, y, w, h);
};
function drawTotalDepthTop(ctx, element, x, y, maxWidth, maxHeight) {
  const info = overlayDepthInfo(element), total = element.depth;
  const scale = Math.min(maxWidth / element.width, maxHeight / (total + 45));
  const width = element.width * scale, body = (total - info.reduction) * scale;
  materialPaint(ctx, material(element.corpusMaterialId), x, y, width, body, 1);
  ctx.strokeStyle = '#172033';
  ctx.strokeRect(x, y, width, body);
  const thickness = +(material(element.corpusMaterialId)?.thickness || 18);
  let partitionX = thickness;
  ctx.fillStyle = '#c3cfda';
  info.fields.slice(0, -1).forEach(field => {
    partitionX += field.width;
    ctx.fillRect(x + partitionX * scale, y, thickness * scale, body);
    partitionX += thickness;
  });
  cabinet3DModelData(element, true).parts.filter(part => /^(Vrata polja |Front fioke )/.test(part.name)).forEach(part => {
    const px = x + part.x * scale, py = y + part.z * scale;
    materialPaint(ctx, material(part.materialId), px, py, part.width * scale, part.depth * scale, 1);
    ctx.strokeRect(px, py, part.width * scale, part.depth * scale);
  });
  dimArrow(ctx, x, y - 22, x + width, y - 22, `${element.width} mm`);
  dimArrow(ctx, x + width + 28, y, x + width + 28, y + total * scale, `${total} mm`);
}
const totalDepthOriginalTop = drawTopView, totalDepthOriginalTechnicalTop = drawTechnicalTop;
drawTopView = function (ctx, e, x, y, w, h) {
  return overlayDepthInfo(e).reduction > 0 ? drawTotalDepthTop(ctx, e, x, y, w, h) : totalDepthOriginalTop(ctx, e, x, y, w, h);
};
drawTechnicalTop = function (ctx, e, x, y, w, h) {
  if (!overlayDepthInfo(e).reduction) return totalDepthOriginalTechnicalTop(ctx, e, x, y, w, h);
  technicalViewTitle(ctx, 'POGLED ODOZGO', x, y - 40);
  return drawTotalDepthTop(ctx, e, x, y, w, h);
};

const totalDepthOriginalTechnicalData = technicalDimensionData;
technicalDimensionData = function (element) {
  const data = totalDepthOriginalTechnicalData(element), info = overlayDepthInfo(element);
  if (info.reduction && element.type === 'Donji kuhinjski') data.construction.worktopDepth = element.depth - info.reduction + 40;
  return data;
};
