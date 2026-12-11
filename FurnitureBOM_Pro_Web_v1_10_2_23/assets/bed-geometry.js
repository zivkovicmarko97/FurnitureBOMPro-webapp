'use strict';

function bedDimensions(input) {
  const { mode, width, length, thickness, sideGap, endGap, headboardThickness } = input;
  if (!['frame', 'mattress'].includes(mode) ||
      ![width, length, thickness].every(value => Number.isFinite(value) && value > 0) ||
      ![sideGap, endGap, headboardThickness].every(value => Number.isFinite(value) && value >= 0)) {
    throw new RangeError('Unesite ispravne mere rama, dušeka i zazora.');
  }
  const frameWidth = mode === 'frame' ? width : width + 2 * (thickness + sideGap);
  const frameLength = mode === 'frame' ? length : length + 2 * (thickness + endGap);
  const mattressWidth = mode === 'mattress' ? width : width - 2 * (thickness + sideGap);
  const mattressLength = mode === 'mattress' ? length : length - 2 * (thickness + endGap);
  if (mattressWidth <= 0 || mattressLength <= 0) {
    throw new RangeError('Ram ne ostavlja dovoljno prostora za dušek i zadate zazore.');
  }
  return { frameWidth, frameLength, mattressWidth, mattressLength,
    headboardEnvelopeWidth: frameWidth, headboardEnvelopeLength: frameLength + headboardThickness };
}

function bedSlatPositions(length, endGap, slatWidth, count) {
  if (!Number.isFinite(length) || length <= 0 || !Number.isFinite(endGap) || endGap < 0 ||
      !Number.isFinite(slatWidth) || slatWidth <= 0 || !Number.isInteger(count) || count < 1 || count > 100) {
    throw new RangeError('Unesite ispravne mere i broj letvica.');
  }
  const available = length - 2 * endGap;
  if (available < count * slatWidth) throw new RangeError('Letvice i krajnji zazori ne staju u ram.');
  if (count === 1) return [(length - slatWidth) / 2];
  const gap = (available - count * slatWidth) / (count - 1);
  return Array.from({ length: count }, (_, index) => endGap + index * (slatWidth + gap));
}

function bedFramePlan(input) {
  const { width, length, height, thickness: t, join, supportHeight, footOpeningHeight,
    headboardHeight, headboardThickness, baseType, baseInset, baseThickness, railWidth,
    beamHeight } = input;
  const positive = [width, length, height, t, baseThickness, railWidth, beamHeight];
  const nonnegative = [supportHeight, footOpeningHeight, headboardHeight, headboardThickness, baseInset];
  if (!positive.every(value => Number.isFinite(value) && value > 0) ||
      !nonnegative.every(value => Number.isFinite(value) && value >= 0) ||
      !['sides', 'ends'].includes(join) || !['slats', 'panels', 'purchased'].includes(baseType)) {
    throw new RangeError('Unesite ispravne mere i način izrade kreveta.');
  }
  const innerWidth = width - 2 * t;
  const innerLength = length - 2 * t;
  const footBottom = Math.max(supportHeight, footOpeningHeight);
  const baseBottom = height - baseInset - baseThickness;
  const beamBottom = baseBottom - beamHeight;
  if (innerWidth <= 0 || innerLength <= 0 || supportHeight >= height ||
      footBottom >= height || baseBottom - t < supportHeight || beamBottom < 0 ||
      railWidth * 2 + t >= innerWidth ||
      ((headboardHeight === 0) !== (headboardThickness === 0))) {
    throw new RangeError('Delovi rama, nosači ili podnica ne staju u zadate dimenzije.');
  }

  const parts = [];
  function panel(name, x, y, z, partWidth, partHeight, partDepth, cutWidth, cutHeight, role) {
    parts.push({ name, x, y, z, width: partWidth, height: partHeight, depth: partDepth,
      cutWidth, cutHeight, role });
  }
  const sideZ = join === 'sides' ? 0 : t;
  const sideLength = join === 'sides' ? length : innerLength;
  const endX = join === 'sides' ? t : 0;
  const endWidth = join === 'sides' ? innerWidth : width;
  panel('Leva stranica rama', 0, supportHeight, sideZ, t, height - supportHeight, sideLength,
    sideLength, height - supportHeight, 'frame');
  panel('Desna stranica rama', width - t, supportHeight, sideZ, t, height - supportHeight, sideLength,
    sideLength, height - supportHeight, 'frame');
  panel('Čeona stranica kod uzglavlja', endX, supportHeight, 0, endWidth, height - supportHeight, t,
    endWidth, height - supportHeight, 'frame');
  panel('Čeona stranica kod nogu', endX, footBottom, length - t, endWidth, height - footBottom, t,
    endWidth, height - footBottom, 'frame');
  if (headboardHeight > 0) {
    panel('Uzglavlje', 0, 0, -headboardThickness, width, headboardHeight, headboardThickness,
      width, headboardHeight, 'headboard');
  }
  for (const [name, x] of [['Levi nosač podnice', t], ['Desni nosač podnice', width - t - railWidth]]) {
    panel(name, x, baseBottom - t, t, railWidth, t, innerLength, innerLength, railWidth, 'frame');
  }
  panel('Središnji nosač podnice', (width - t) / 2, beamBottom, t, t, beamHeight, innerLength,
    innerLength, beamHeight, 'frame');

  if (baseType === 'slats') {
    const positions = bedSlatPositions(innerLength, input.slatEndGap, input.slatWidth, input.slatCount);
    positions.forEach((position, index) => panel(`Letvica podnice ${index + 1}`, t, baseBottom, t + position,
      innerWidth, baseThickness, input.slatWidth, innerWidth, input.slatWidth, 'base'));
  } else if (baseType === 'panels') {
    const count = input.panelCount;
    if (!Number.isInteger(count) || count < 1 || count > 100) {
      throw new RangeError('Broj ploča podnice mora biti ceo broj od 1 do 100.');
    }
    const tenths = Math.floor((innerLength + 1e-8) * 10);
    const baseTenths = Math.floor(tenths / count), remainder = tenths % count;
    if (baseTenths < 1) throw new RangeError('Broj ploča podnice prevelik je za raspoloživu dužinu.');
    let position = t;
    for (let index = 0; index < count; index++) {
      const panelLength = (baseTenths + (index < remainder ? 1 : 0)) / 10;
      panel(`Ploča podnice ${index + 1}`, t, baseBottom, position,
        innerWidth, baseThickness, panelLength, innerWidth, panelLength, 'base');
      position += panelLength;
    }
  } else {
    const { baseWidth, baseLength } = input;
    if (!Number.isFinite(baseWidth) || !Number.isFinite(baseLength) ||
        baseWidth <= innerWidth - 2 * railWidth || baseWidth > innerWidth ||
        baseLength <= 0 || baseLength > innerLength) {
      throw new RangeError('Gotova podnica mora stati u ram i oslanjati se na oba bočna nosača.');
    }
    panel('Gotova podnica', (width - baseWidth) / 2, baseBottom, (length - baseLength) / 2,
      baseWidth, baseThickness, baseLength, 0, 0, 'purchased-base');
  }
  return { parts, width, length, height, innerWidth, innerLength, baseBottom, beamBottom,
    footBottom, headboardEnvelopeHeight: Math.max(height, headboardHeight),
    headboardEnvelopeLength: length + headboardThickness };
}

function bedBoxesOverlap(a, b) {
  return ['x', 'y', 'z'].every((axis, index) => {
    const size = ['width', 'height', 'depth'][index];
    return a[axis] < b[axis] + b[size] - 1e-7 &&
      b[axis] < a[axis] + a[size] - 1e-7;
  });
}

function bedDrawerSweep(box, direction, travel) {
  if (!['left', 'right', 'foot'].includes(direction) ||
      !Number.isFinite(travel) || travel <= 0 ||
      !['x', 'y', 'z', 'width', 'height', 'depth'].every(key => Number.isFinite(box[key])) ||
      !(box.width > 0 && box.height > 0 && box.depth > 0)) {
    throw new RangeError('Unesite ispravnu veličinu i hod fioke.');
  }
  if (direction === 'left') return { ...box, x: box.x - travel, width: box.width + travel };
  if (direction === 'right') return { ...box, width: box.width + travel };
  return { ...box, depth: box.depth + travel };
}

function bedDrawerObstacles(drawer, staticParts, otherDrawers) {
  if (!Array.isArray(drawer.parts) || drawer.parts.length === 0 ||
      !Array.isArray(staticParts) || !Array.isArray(otherDrawers) ||
      otherDrawers.some(other => !Array.isArray(other.parts))) {
    throw new RangeError('Unesite delove fioke i prepreke za proveru putanje.');
  }
  const obstacles = staticParts.concat(otherDrawers.flatMap(other => other.parts));
  const swept = drawer.parts.map(part => bedDrawerSweep(part, drawer.direction, drawer.travel));
  return obstacles.filter(obstacle => swept.some(part => bedBoxesOverlap(part, obstacle)));
}

function bedFeetPlan(frame, options) {
  const { supportHeight, frameFeet, centerFeet, frameFootWidth, frameFootDepth,
    centerFootWidth, centerFootDepth, thickness } = options;
  if (!Array.isArray(frameFeet) || !Array.isArray(centerFeet) || centerFeet.length === 0 ||
      (supportHeight > 0 && frameFeet.length === 0) || (supportHeight === 0 && frameFeet.length > 0) ||
      ![centerFootWidth, centerFootDepth].every(v => Number.isFinite(v) && v > 0) ||
      (supportHeight > 0 && ![frameFootWidth, frameFootDepth].every(v => Number.isFinite(v) && v > 0)) ||
      frame.beamBottom <= 0) {
    throw new RangeError('Unesite oslonce rama i najmanje jednu nogicu središnjeg nosača sa pozitivnim merama.');
  }
  const parts = [];
  const bounds = foot => Number.isFinite(foot.x) && Number.isFinite(foot.z) &&
    foot.x >= 0 && foot.z >= 0 && foot.x + foot.width <= frame.width &&
    foot.z + foot.depth <= frame.length;
  frameFeet.forEach((position, index) => {
    const foot = { name: `Nogica rama ${index + 1}`, x: position.x, y: 0, z: position.z,
      width: frameFootWidth, height: supportHeight, depth: frameFootDepth, role: 'frame-foot' };
    const bears = frame.parts.some(part => part.role === 'frame' && part.y === supportHeight &&
      bedBoxesOverlap({ ...foot, y: supportHeight, height: 1 }, part));
    if (!bounds(foot) || !bears) throw new RangeError(`Nogica rama ${index + 1} mora biti unutar rama i ispod njegove stranice.`);
    parts.push(foot);
  });
  centerFeet.forEach((position, index) => {
    const foot = { name: `Nogica središnjeg nosača ${index + 1}`,
      x: (frame.width - centerFootWidth) / 2, y: 0, z: position.z,
      width: centerFootWidth, height: frame.beamBottom, depth: centerFootDepth, role: 'center-foot' };
    if (!bounds(foot) || foot.z < thickness || foot.z + foot.depth > frame.length - thickness) {
      throw new RangeError(`Nogica središnjeg nosača ${index + 1} mora stati ispod nosača.`);
    }
    parts.push(foot);
  });
  return parts;
}

function bedDrawerPlan(frame, drawer, thicknesses, index) {
  const { direction, fit, guide, offset, width, length, y, height, frontWidth,
    frontHeight, frontBottom, clearance, travel } = drawer;
  const { frame: t, front: ft, bottom: bt } = thicknesses;
  const positive = [width, length, height, frontWidth, frontHeight, travel, t, ft, bt];
  if (!['left', 'right', 'foot'].includes(direction) || !['inset', 'overlay'].includes(fit) ||
      !['slides', 'casters'].includes(guide) ||
      !positive.every(v => Number.isFinite(v) && v > 0) ||
      ![offset, y, frontBottom, clearance].every(v => Number.isFinite(v) && v >= 0) ||
      width <= 2 * t || length <= 2 * t || height <= bt || frontWidth < width ||
      frontBottom > y || frontHeight < height + frontBottom ||
      (guide === 'slides' && clearance <= 0) ||
      (guide === 'casters' && y <= 0)) {
    throw new RangeError(`Fioka ${index + 1}: proverite dimenzije, položaj, zazore i prednju ploču.`);
  }
  const side = direction !== 'foot';
  const farLimit = side ? frame.length : frame.width;
  if (offset + width > farLimit) throw new RangeError(`Fioka ${index + 1}: kutija izlazi iz širine otvora.`);
  const near = direction === 'left' ? (fit === 'overlay' ? 0 : t + ft) :
    direction === 'right' ? frame.width - (fit === 'overlay' ? 0 : t + ft) :
      frame.length - (fit === 'overlay' ? 0 : t + ft);
  const start = direction === 'left' ? near : near - length;
  const limit = side ? frame.width : frame.length;
  if (start < 0 || start + length > limit) throw new RangeError(`Fioka ${index + 1}: kutija ne staje u ram.`);
  const body = side
    ? { x: start, y, z: offset, width: length, height, depth: width }
    : { x: offset, y, z: start, width, height, depth: length };
  const crossFront = offset - (frontWidth - width) / 2;
  const front = side
    ? { x: direction === 'left' ? near - ft : near, y: y - frontBottom, z: crossFront,
      width: ft, height: frontHeight, depth: frontWidth }
    : { x: crossFront, y: y - frontBottom, z: near,
      width: frontWidth, height: frontHeight, depth: ft };
  if (crossFront < 0 || crossFront + frontWidth > farLimit) {
    throw new RangeError(`Fioka ${index + 1}: front izlazi preko širine stranice ili odnožja.`);
  }
  const prefix = `Fioka ${index + 1}`;
  const parts = [];
  const add = (name, box, cutWidth, cutHeight, role) =>
    parts.push({ name: `${prefix} — ${name}`, ...box, cutWidth, cutHeight, role });
  if (side) {
    add('prva bočna stranica', { ...body, depth: t }, length, height, 'drawer');
    add('druga bočna stranica', { ...body, z: body.z + width - t, depth: t }, length, height, 'drawer');
    add('prednja stranica kutije', { ...body, x: direction === 'left' ? body.x : body.x + length - t,
      z: body.z + t, width: t, depth: width - 2 * t }, width - 2 * t, height, 'drawer');
    add('zadnja stranica kutije', { ...body, x: direction === 'left' ? body.x + length - t : body.x,
      z: body.z + t, width: t, depth: width - 2 * t }, width - 2 * t, height, 'drawer');
  } else {
    add('leva bočna stranica', { ...body, width: t }, length, height, 'drawer');
    add('desna bočna stranica', { ...body, x: body.x + width - t, width: t }, length, height, 'drawer');
    add('prednja stranica kutije', { ...body, x: body.x + t, z: body.z + length - t,
      width: width - 2 * t, depth: t }, width - 2 * t, height, 'drawer');
    add('zadnja stranica kutije', { ...body, x: body.x + t, width: width - 2 * t, depth: t },
      width - 2 * t, height, 'drawer');
  }
  const bottom = { x: body.x + t, y: body.y, z: body.z + t,
    width: body.width - 2 * t, height: bt, depth: body.depth - 2 * t };
  add('dno između stranica', bottom, bottom.width, bottom.depth, 'drawer-bottom');
  add('front', front, frontWidth, frontHeight, 'drawer-front');

  const supports = [];
  if (guide === 'slides') {
    const top = side ? frame.supportHeight : frame.footBottom;
    if (top < y + height) throw new RangeError(`Fioka ${index + 1}: fiksni nosači moraju dosezati do rama iznad kutije.`);
    const offsets = [offset - clearance - t, offset + width + clearance];
    if (offsets[0] < 0 || offsets[1] + t > farLimit) {
      throw new RangeError(`Fioka ${index + 1}: nosači i zazori klizača ne staju unutar rama.`);
    }
    offsets.forEach((cross, i) => {
      const box = side
        ? { x: direction === 'left' ? 0 : body.x, y, z: cross,
          width: direction === 'left' ? body.x + body.width : frame.width - body.x,
          height: top - y, depth: t }
        : { x: cross, y, z: body.z, width: t, height: top - y, depth: frame.length - body.z };
      supports.push({ name: `${prefix} — fiksni nosač ${i + 1}`, ...box,
        cutWidth: side ? box.width : box.depth, cutHeight: box.height, role: 'drawer-support' });
    });
    if (fit === 'overlay' && (crossFront > offsets[0] || crossFront + frontWidth < offsets[1] + t ||
        front.y > y || front.y + front.height < top)) {
      throw new RangeError(`Fioka ${index + 1}: preklopni front mora pokriti oba fiksna nosača.`);
    }
  }
  const moving = [body, front];
  if (guide === 'casters') moving.push({ ...body, y: 0, height: y });
  return { direction, travel, parts, supports, moving };
}

function bedConstructionPlan(input) {
  const frame = bedFramePlan(input);
  frame.supportHeight = input.supportHeight;
  if (input.supportHeight === 0 && input.drawers.some(drawer => drawer.direction !== 'foot')) {
    throw new RangeError('Kod stranica do poda fioke se izvlače samo iz odnožja.');
  }
  const feet = bedFeetPlan(frame, input);
  const drawers = input.drawers.map((drawer, index) => bedDrawerPlan(frame, drawer, input.drawerThicknesses, index));
  const stationary = frame.parts.concat(feet, drawers.flatMap(drawer => drawer.supports));
  for (let i = 0; i < stationary.length; i++) {
    const collision = stationary.slice(i + 1).find(other => bedBoxesOverlap(stationary[i], other));
    if (collision) throw new RangeError(`Delovi „${stationary[i].name}“ i „${collision.name}“ se preklapaju.`);
  }
  drawers.forEach((drawer, index) => {
    const obstacles = bedDrawerObstacles({ direction: drawer.direction, travel: drawer.travel, parts: drawer.moving },
      stationary, drawers.filter((_, otherIndex) => otherIndex !== index).map(other => ({ parts: other.moving })));
    if (obstacles.length) throw new RangeError(`Putanju fioke ${index + 1} blokira „${obstacles[0].name || 'druga zatvorena fioka'}“.`);
  });
  const parts = stationary.concat(drawers.flatMap(drawer => drawer.parts));
  const minX = Math.min(0, ...parts.map(part => part.x));
  const maxX = Math.max(frame.width, ...parts.map(part => part.x + part.width));
  const minZ = Math.min(0, ...parts.map(part => part.z));
  const maxZ = Math.max(frame.length, ...parts.map(part => part.z + part.depth));
  return { ...frame, parts, drawers, minX, minZ, overallWidth: maxX - minX, overallLength: maxZ - minZ };
}
