const MODEL_3D_VERTEX_SHADER = `
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec3 aColor;
attribute vec2 aTexCoord;
uniform mat4 uMatrix;
varying vec3 vColor;
varying float vLight;
varying vec2 vTexCoord;
void main() {
  gl_Position = uMatrix * vec4(aPosition, 1.0);
  vColor = aColor;
  vTexCoord = aTexCoord;
  vLight = 0.45 + 0.55 * max(dot(normalize(aNormal), normalize(vec3(0.35, 0.8, 0.5))), 0.0);
}`;

const MODEL_3D_FRAGMENT_SHADER = `
precision mediump float;
varying vec3 vColor;
varying float vLight;
varying vec2 vTexCoord;
uniform sampler2D uTexture;
uniform bool uUseTexture;
void main() {
  vec4 texel = uUseTexture ? texture2D(uTexture, fract(vTexCoord)) : vec4(vColor, 0.0);
  vec3 surface = mix(vColor, texel.rgb, texel.a);
  gl_FragColor = vec4(surface * vLight, 1.0);
}`;

let cabinet3DRenderer = null;
let cabinet3DShowFronts = false;
let cabinet3DLastElementId = null;
let cabinet3DState = { yaw: 0.65, pitch: 0.3, distance: 3000 };
let cabinet3DViewportActive = false;
let cabinet3DPreviousScrollLeft = 0;
let cabinet3DPreviousScrollTop = 0;

function cabinet3DColor(value, fallback) {
  const match = /^#([0-9a-f]{6})$/i.exec(value || '');
  if (!match) return fallback;
  const hex = match[1];
  return [0, 2, 4].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
}

function cabinet3DModelData(elementData, showFronts = false) {
  if (!elementData) return { parts: [], width: 0, height: 0, depth: 0 };

  const thickness = Math.max(1, +(material(elementData.corpusMaterialId)?.thickness || 18));
  const wardrobe = elementData.type === 'Garderober';
  const lowerKitchen = elementData.type === 'Donji kuhinjski';
  const upperKitchen = elementData.type === 'Gornji kuhinjski';
  const width = Math.max(1, +elementData.width || 1);
  const totalHeight = Math.max(1, +elementData.height || 1);
  const depth = Math.max(1, +elementData.depth || 1);
  const carcassHeight = constructionHeight(elementData);
  const feetHeight = lowerKitchen ? LOWER_KITCHEN_FEET_HEIGHT : 0;
  const bodyY = feetHeight;
  const bodyHeight = lowerKitchen ? carcassHeight : totalHeight;
  const bottomY = wardrobe ? WARDROBE_BOTTOM_OFFSET : bodyY;
  const topY = bodyY + bodyHeight - thickness;
  const usableHeight = wardrobe ? wardrobeUsableHeight(elementData) : carcassHeight;
  const backThickness = Math.max(3, +(material(elementData.backMaterialId)?.thickness || 3));
  const corpusColor = cabinet3DColor(material(elementData.corpusMaterialId)?.baseColor, [0.76, 0.68, 0.56]);
  const frontColor = cabinet3DColor(material(elementData.frontMaterialId)?.baseColor, [0.66, 0.52, 0.38]);
  const backColor = cabinet3DColor(material(elementData.backMaterialId)?.baseColor, [0.7, 0.74, 0.77]);
  const metalColor = [0.47, 0.53, 0.59];
  const parts = [];

  function add(name, x, y, z, partWidth, partHeight, partDepth, color = corpusColor, kind = 'carcass', materialId = elementData.corpusMaterialId, textureOrigin = null) {
    if (![x, y, z, partWidth, partHeight, partDepth].every(Number.isFinite)) return;
    if (partWidth <= 0 || partHeight <= 0 || partDepth <= 0) return;
    parts.push({ name, x, y, z, width: partWidth, height: partHeight, depth: partDepth, color, kind, materialId, textureOrigin });
  }

  add('Leva bočna stranica', 0, bodyY, 0, thickness, bodyHeight, depth, wardrobe ? frontColor : corpusColor, 'carcass', wardrobe ? elementData.frontMaterialId : elementData.corpusMaterialId);
  add('Desna bočna stranica', width - thickness, bodyY, 0, thickness, bodyHeight, depth, wardrobe ? frontColor : corpusColor, 'carcass', wardrobe ? elementData.frontMaterialId : elementData.corpusMaterialId);
  add('Gornja ploča', thickness, topY, 0, width - thickness * 2, thickness, depth);
  add('Donja ploča', thickness, bottomY, 0, width - thickness * 2, thickness, depth);
  add('Leđa', 0, wardrobe ? WARDROBE_BOTTOM_OFFSET : bodyY, 0, width,
    wardrobe ? usableHeight : bodyHeight, backThickness, backColor, 'back', elementData.backMaterialId);

  const fields = supportsUnifiedFields(elementData.type)
    ? unifiedFieldConfigs(elementData, thickness)
    : [];
  let fieldX = thickness;
  fields.forEach((field, index) => {
    const fieldWidth = Math.max(1, +field.width || 1);
    if (index > 0) {
      add(`Vertikalna pregrada ${index}`, fieldX, bottomY + thickness, 0, thickness,
        Math.max(1, usableHeight - thickness * 2), depth);
      fieldX += thickness;
    }

    const drawerZone = field.drawers
      ? Math.min(usableHeight * 0.65, Math.max(0, +field.drawerZoneHeight || 0))
      : 0;
    const clearHeight = Math.max(0, usableHeight - thickness * 2 - drawerZone);
    const shelfDepth = Math.max(1, depth - 20);
    for (let shelf = 1; shelf <= Math.max(0, +field.shelves || 0); shelf++) {
      const shelfY = bottomY + thickness + clearHeight * shelf / (Math.max(0, +field.shelves || 0) + 1);
      add(`Polica ${index + 1}.${shelf}`, fieldX, shelfY, 10, fieldWidth, thickness, shelfDepth);
    }

    if (field.rod && elementData.type !== 'Donji kuhinjski') {
      const rodY = bottomY + thickness + clearHeight * Math.min(0.9, Math.max(0, +field.rodHeight || 0) / usableHeight);
      add(`Šipka ${index + 1}`, fieldX + 8, rodY, depth * 0.72,
        Math.max(1, fieldWidth - 16), 10, 10, metalColor, 'hardware', null);
    }

    if (showFronts && (elementData.type !== 'Komoda' || Array.isArray(elementData.fieldConfigs))) {
      const mode = frontMode(field.frontMode);
      const layout = externalFrontLayout(elementData, field);
      const faceThickness = Math.max(1, thickness);
      const faceWidth = Math.max(1, fieldWidth - 3);
      const frontY = wardrobe ? WARDROBE_BOTTOM_OFFSET : bodyY;
      const frontHeight = layout.effectiveHeight;
      const frontZ = depth - faceThickness;
      const textureOrigin = field.textureContinuity === 'independent' ? null
        : { x: field.textureContinuity === 'field' ? fieldX : 0, y: 0 };

      if (mode.externalDrawers && layout.drawerCount) {
        const faceHeight = Math.max(1, (layout.zone - layout.gapCount * FRONT_VERTICAL_GAP) / layout.drawerCount);
        const drawerStart = mode.drawersTop ? frontY + frontHeight - layout.zone : frontY;
        for (let drawer = 0; drawer < layout.drawerCount; drawer++) {
          const frontIndex = layout.drawerCount - drawer - 1;
          const frontId = material(field.drawerFrontMaterialIds?.[frontIndex])?.id || elementData.frontMaterialId;
          const color = cabinet3DColor(material(frontId)?.baseColor, frontColor);
          add(`Front fioke ${index + 1}.${frontIndex + 1}`, fieldX + 1.5,
            drawerStart + drawer * (faceHeight + FRONT_VERTICAL_GAP), frontZ,
            faceWidth, faceHeight, faceThickness, color, 'front', frontId, textureOrigin);
        }
      }

      if (mode.hasDoor) {
        const doorY = mode.drawersTop ? frontY : frontY + (mode.externalDrawers ? layout.zone : 0);
        const doorHeight = frontHeight - (mode.externalDrawers ? layout.zone : 0);
        const frontId = material(field.doorFrontMaterialId)?.id || elementData.frontMaterialId;
        const color = cabinet3DColor(material(frontId)?.baseColor, frontColor);
        add(`Vrata polja ${index + 1}`, fieldX + 1.5, doorY, frontZ,
          faceWidth, doorHeight, faceThickness, color, 'front', frontId, textureOrigin);
      }
    }
    fieldX += fieldWidth;
  });

  if (wardrobe) {
    add('Prednja sokla garderobera', thickness, 0, depth - thickness,
      width - thickness * 2, WARDROBE_BOTTOM_OFFSET, thickness, frontColor, 'front', elementData.frontMaterialId);
  }

  if (lowerKitchen) {
    const footDepth = 35;
    const footWidth = 35;
    const footY = 0;
    const footXs = [thickness, width - thickness - footWidth];
    for (let index = 1; index <= Math.max(0, +elementData.partitions || 0); index++) {
      footXs.push(width * index / ((+elementData.partitions || 0) + 1) - footWidth / 2);
    }
    footXs.forEach((x, index) => {
      add(`Stopica ${index + 1}`, x, footY, 10, footWidth, feetHeight, footDepth, metalColor, 'hardware', null);
      add(`Stopica ${index + 1} pozadi`, x, footY, depth - footDepth - 10,
        footWidth, feetHeight, footDepth, metalColor, 'hardware', null);
    });
    add('Radna ploča', 0, totalHeight - LOWER_KITCHEN_WORKTOP_THICKNESS, -20,
      width, LOWER_KITCHEN_WORKTOP_THICKNESS, depth + 40, corpusColor, 'worktop', elementData.corpusMaterialId);
  }

  if (upperKitchen) {
    add('Zidni veznik', thickness, topY - 100, 0, width - thickness * 2,
      Math.min(100, usableHeight - thickness), thickness);
  }

  if (elementData.type === 'Komoda' && showFronts && !Array.isArray(elementData.fieldConfigs)) {
    const drawerCount = Math.max(1, +elementData.drawers || 1);
    const faceHeight = Math.max(1, (bodyHeight - (drawerCount + 1) * 3) / drawerCount);
    for (let drawer = 0; drawer < drawerCount; drawer++) {
      add(`Front fioke ${drawer + 1}`, thickness + 1.5,
        bodyY + 3 + drawer * (faceHeight + 3), depth - thickness,
        width - thickness * 2 - 3, faceHeight, thickness, frontColor, 'front', elementData.frontMaterialId);
    }
  }

  return { parts, width, height: totalHeight, depth };
}

function cabinet3DCompileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Nije moguće napraviti WebGL shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || 'Nepoznata greška pri kompajliranju WebGL shadera.';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function cabinet3DCreateRenderer(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false })
    || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });
  if (!gl) throw new Error('WebGL nije dostupan u ovom pregledaču.');

  const program = gl.createProgram();
  if (!program) throw new Error('Nije moguće napraviti WebGL program.');
  const vertexShader = cabinet3DCompileShader(gl, gl.VERTEX_SHADER, MODEL_3D_VERTEX_SHADER);
  const fragmentShader = cabinet3DCompileShader(gl, gl.FRAGMENT_SHADER, MODEL_3D_FRAGMENT_SHADER);
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'Nije moguće povezati WebGL program.');
  }
  const buffers = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
  if (buffers.some(buffer => !buffer)) throw new Error('Nije moguće napraviti WebGL bafer.');
  return {
    gl,
    program,
    matrix: gl.getUniformLocation(program, 'uMatrix'),
    position: gl.getAttribLocation(program, 'aPosition'),
    normal: gl.getAttribLocation(program, 'aNormal'),
    color: gl.getAttribLocation(program, 'aColor'),
    texCoord: gl.getAttribLocation(program, 'aTexCoord'),
    texture: gl.getUniformLocation(program, 'uTexture'),
    useTexture: gl.getUniformLocation(program, 'uUseTexture'),
    buffers,
    textures: new Map()
  };
}

function cabinet3DMatrixMultiply(a, b) {
  const out = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      out[column * 4 + row] =
        a[row] * b[column * 4] +
        a[4 + row] * b[column * 4 + 1] +
        a[8 + row] * b[column * 4 + 2] +
        a[12 + row] * b[column * 4 + 3];
    }
  }
  return out;
}

function cabinet3DNormalize(vector) {
  const length = Math.hypot(...vector) || 1;
  return vector.map(value => value / length);
}

function cabinet3DLookAt(eye, target) {
  const z = cabinet3DNormalize([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const x = cabinet3DNormalize([z[2], 0, -z[0]]);
  const y = [
    z[1] * x[2] - z[2] * x[1],
    z[2] * x[0] - z[0] * x[2],
    z[0] * x[1] - z[1] * x[0]
  ];
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
    -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
    -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]),
    1
  ]);
}

function cabinet3DPerspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0
  ]);
}

function cabinet3DGeometry(model) {
  const positions = [];
  const normals = [];
  const colors = [];
  const texCoords = [];
  const ranges = [];
  const faces = [
    { points: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], normal: [0, 0, 1] },
    { points: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], normal: [0, 0, -1] },
    { points: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], normal: [-1, 0, 0] },
    { points: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], normal: [1, 0, 0] },
    { points: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], normal: [0, 1, 0] },
    { points: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], normal: [0, -1, 0] }
  ];
  const triangles = [0, 1, 2, 0, 2, 3];

  model.parts.forEach(part => {
    const start = positions.length / 3;
    const mat = material(part.materialId);
    const scale = Math.max(0.25, Math.min(4, (+mat?.textureScale || 100) / 100));
    const tileSize = 600 * scale;
    faces.forEach(face => {
      triangles.forEach(index => {
        const point = face.points[index];
        positions.push(part.x + point[0] * part.width, part.y + point[1] * part.height, part.z + point[2] * part.depth);
        normals.push(...face.normal);
        colors.push(...part.color);
        let u, v;
        if (face.normal[0]) {
          u = point[2] * part.depth;
          v = point[1] * part.height;
        } else if (face.normal[1]) {
          u = point[0] * part.width;
          v = point[2] * part.depth;
        } else {
          u = point[0] * part.width + (part.textureOrigin ? part.x - part.textureOrigin.x : 0);
          v = point[1] * part.height + (part.textureOrigin ? part.y - part.textureOrigin.y : 0);
        }
        if (mat?.grainDirection === 'horizontal') [u, v] = [v, -u];
        texCoords.push(u / tileSize, v / tileSize);
      });
    });
    ranges.push({ start, count: positions.length / 3 - start, materialId: part.materialId });
  });
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    texCoords: new Float32Array(texCoords),
    ranges
  };
}

function cabinet3DTexture(renderer, materialId) {
  const { gl, textures } = renderer;
  const image = materialId ? textureImages.get(materialId) : null;
  const cached = textures.get(materialId);
  if (cached && cached.image !== image) {
    gl.deleteTexture(cached.texture);
    textures.delete(materialId);
  }
  if (!image?.naturalWidth || !image.naturalHeight) return null;
  if (textures.has(materialId)) return textures.get(materialId).texture;
  const texture = gl.createTexture();
  if (!texture) throw new Error('Nije moguće napraviti 3D teksturu.');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  let source = image;
  if (image.naturalWidth > maxSize || image.naturalHeight > maxSize) {
    const ratio = Math.min(maxSize / image.naturalWidth, maxSize / image.naturalHeight);
    source = document.createElement('canvas');
    source.width = Math.max(1, Math.floor(image.naturalWidth * ratio));
    source.height = Math.max(1, Math.floor(image.naturalHeight * ratio));
    const context = source.getContext('2d');
    if (!context) {
      gl.deleteTexture(texture);
      throw new Error('Nije moguće pripremiti veliku teksturu.');
    }
    context.drawImage(image, 0, 0, source.width, source.height);
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  const error = gl.getError();
  if (error !== gl.NO_ERROR) {
    gl.deleteTexture(texture);
    throw new Error(`WebGL nije prihvatio teksturu (kod ${error}).`);
  }
  textures.set(materialId, { texture, image });
  return texture;
}

function cabinet3DAttribute(gl, buffer, location, values, size) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
}

function cabinet3DStatus(message) {
  const status = document.getElementById('model3dStatus');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('is-visible', !!message);
}

function cabinet3DPositionOverlays() {
  const viewport = document.getElementById('canvasViewport');
  const controls = document.getElementById('model3dControls');
  const status = document.getElementById('model3dStatus');
  const zoom = Math.max(0.5, +canvasZoom || 1);
  if (!viewport) return;
  const left = viewport.scrollLeft / zoom;
  const top = viewport.scrollTop / zoom;
  if (controls) {
    controls.style.left = `${left + 12}px`;
    controls.style.top = `${top + 12}px`;
  }
  if (status) {
    status.style.left = `${left}px`;
    status.style.top = `${top}px`;
    status.style.width = `${viewport.clientWidth / zoom}px`;
    status.style.height = `${viewport.clientHeight / zoom}px`;
  }
}

function renderCabinet3D(elementData) {
  const canvas = document.getElementById('model3dCanvas');
  const stage = document.getElementById('canvasStage');
  if (!canvas || !stage) return;

  if (!elementData) {
    cabinet3DStatus('Izaberite element za 3D pregled.');
    return;
  }

  if (!cabinet3DRenderer) {
    try {
      cabinet3DRenderer = cabinet3DCreateRenderer(canvas);
    } catch (error) {
      console.error('3D prikaz nije pokrenut.', error);
      cabinet3DStatus(error.message);
      return;
    }
  }

  const model = cabinet3DModelData(elementData, cabinet3DShowFronts);
  const gl = cabinet3DRenderer.gl;
  const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  const canvasWidth = Math.max(1, Math.round(1200 * pixelRatio));
  const canvasHeight = Math.max(1, Math.round(650 * pixelRatio));
  if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
  }

  const extent = Math.max(model.width, model.height, model.depth, 1);
  if (cabinet3DLastElementId !== elementData.id) {
    cabinet3DState = { yaw: 0.65, pitch: 0.3, distance: extent * 2.8 };
    cabinet3DLastElementId = elementData.id;
  }

  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0.953, 0.969, 0.98, 1);
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(cabinet3DRenderer.program);

  const target = [model.width / 2, model.height / 2, model.depth / 2];
  const radius = cabinet3DState.distance;
  const horizontal = Math.cos(cabinet3DState.pitch) * radius;
  const eye = [
    target[0] + Math.sin(cabinet3DState.yaw) * horizontal,
    target[1] + Math.sin(cabinet3DState.pitch) * radius,
    target[2] + Math.cos(cabinet3DState.yaw) * horizontal
  ];
  const projection = cabinet3DPerspective(Math.PI / 4, canvas.width / canvas.height, 1, extent * 12);
  const view = cabinet3DLookAt(eye, target);
  gl.uniformMatrix4fv(cabinet3DRenderer.matrix, false, cabinet3DMatrixMultiply(projection, view));

  const geometry = cabinet3DGeometry(model);
  cabinet3DAttribute(gl, cabinet3DRenderer.buffers[0], cabinet3DRenderer.position, geometry.positions, 3);
  cabinet3DAttribute(gl, cabinet3DRenderer.buffers[1], cabinet3DRenderer.normal, geometry.normals, 3);
  cabinet3DAttribute(gl, cabinet3DRenderer.buffers[2], cabinet3DRenderer.color, geometry.colors, 3);
  cabinet3DAttribute(gl, cabinet3DRenderer.buffers[3], cabinet3DRenderer.texCoord, geometry.texCoords, 2);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(cabinet3DRenderer.texture, 0);
  const activeMaterialIds = new Set(geometry.ranges.map(range => range.materialId).filter(Boolean));
  for (const [id, cached] of cabinet3DRenderer.textures) {
    if (!activeMaterialIds.has(id)) {
      gl.deleteTexture(cached.texture);
      cabinet3DRenderer.textures.delete(id);
    }
  }
  const missingTextures = new Set();
  try {
    for (const range of geometry.ranges) {
      const texture = cabinet3DTexture(cabinet3DRenderer, range.materialId);
      const mat = material(range.materialId);
      if (!texture && (mat?.hasTexture || mat?.textureDataUrl)) missingTextures.add(mat.name || 'materijal');
      gl.uniform1i(cabinet3DRenderer.useTexture, texture ? 1 : 0);
      if (texture) gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.drawArrays(gl.TRIANGLES, range.start, range.count);
    }
  } catch (error) {
    console.error('3D tekstura nije prikazana.', error);
    cabinet3DStatus(`Greška pri prikazu 3D teksture: ${error.message}`);
    return;
  }
  const warning = document.getElementById('model3dTextureWarning');
  if (warning) warning.textContent = missingTextures.size
    ? `Tekstura nije učitana za: ${[...missingTextures].join(', ')}. Prikazana je osnovna boja.`
    : '';
  cabinet3DStatus('');
}

const cabinet3DOriginalDraw = draw;
draw = function () {
  const stage = document.getElementById('canvasStage');
  const viewport = document.getElementById('canvasViewport');
  const controls = document.getElementById('model3dControls');
  const is3D = previewMode === '3d';
  if (is3D && !cabinet3DViewportActive && viewport && stage) {
    cabinet3DPreviousScrollLeft = viewport.scrollLeft;
    cabinet3DPreviousScrollTop = viewport.scrollTop;
    viewport.scrollLeft = Math.max(0, (stage.scrollWidth - viewport.clientWidth) / 2);
    viewport.scrollTop = Math.max(0, (stage.scrollHeight - viewport.clientHeight) / 2);
    cabinet3DViewportActive = true;
  } else if (!is3D && cabinet3DViewportActive && viewport) {
    viewport.scrollLeft = cabinet3DPreviousScrollLeft;
    viewport.scrollTop = cabinet3DPreviousScrollTop;
    cabinet3DViewportActive = false;
  }
  stage?.classList.toggle('is-3d', is3D);
  if (is3D) cabinet3DPositionOverlays();
  if (controls) controls.setAttribute('aria-hidden', String(!is3D));
  cabinet3DOriginalDraw();
  if (is3D) renderCabinet3D(element());
};

const cabinet3DOriginalSetPreviewMode = setPreviewMode;
setPreviewMode = function (mode) {
  const button = document.getElementById('model3dView');
  if (mode !== '3d') button?.classList.remove('active');
  cabinet3DOriginalSetPreviewMode(mode);
  if (mode === '3d') {
    button?.classList.add('active');
    document.getElementById('viewLabel').textContent = 'Prikaz: 3D model';
  }
};

const cabinet3DOriginalApplyCanvasZoom = applyCanvasZoom;
applyCanvasZoom = function (value) {
  cabinet3DOriginalApplyCanvasZoom(value);
  if (previewMode !== '3d') return;
  const viewport = document.getElementById('canvasViewport');
  const stage = document.getElementById('canvasStage');
  if (viewport && stage) {
    viewport.scrollLeft = Math.max(0, (stage.scrollWidth - viewport.clientWidth) / 2);
    viewport.scrollTop = Math.max(0, (stage.scrollHeight - viewport.clientHeight) / 2);
    cabinet3DPositionOverlays();
  }
  renderCabinet3D(element());
};

document.getElementById('model3dView').onclick = () => setPreviewMode('3d');
document.getElementById('model3dShowFronts').addEventListener('change', event => {
  cabinet3DShowFronts = event.target.checked;
  if (previewMode === '3d') renderCabinet3D(element());
});

const cabinet3DCanvas = document.getElementById('model3dCanvas');
cabinet3DCanvas.addEventListener('pointerdown', event => {
  cabinet3DCanvas.setPointerCapture(event.pointerId);
  cabinet3DCanvas.dataset.dragX = String(event.clientX);
  cabinet3DCanvas.dataset.dragY = String(event.clientY);
  cabinet3DCanvas.classList.add('is-dragging');
});
cabinet3DCanvas.addEventListener('pointermove', event => {
  if (!cabinet3DCanvas.hasPointerCapture(event.pointerId)) return;
  const previousX = +(cabinet3DCanvas.dataset.dragX || event.clientX);
  const previousY = +(cabinet3DCanvas.dataset.dragY || event.clientY);
  cabinet3DState.yaw += (event.clientX - previousX) * 0.01;
  cabinet3DState.pitch = Math.max(-1.1, Math.min(1.1, cabinet3DState.pitch + (previousY - event.clientY) * 0.01));
  cabinet3DCanvas.dataset.dragX = String(event.clientX);
  cabinet3DCanvas.dataset.dragY = String(event.clientY);
  if (previewMode === '3d') renderCabinet3D(element());
});
cabinet3DCanvas.addEventListener('pointerup', event => {
  if (cabinet3DCanvas.hasPointerCapture(event.pointerId)) cabinet3DCanvas.releasePointerCapture(event.pointerId);
  cabinet3DCanvas.classList.remove('is-dragging');
});
cabinet3DCanvas.addEventListener('pointercancel', () => cabinet3DCanvas.classList.remove('is-dragging'));
cabinet3DCanvas.addEventListener('wheel', event => {
  event.preventDefault();
  const extent = Math.max(+element()?.width || 1, +element()?.height || 1, +element()?.depth || 1);
  cabinet3DState.distance = Math.max(extent * 1.15, Math.min(extent * 7, cabinet3DState.distance * (event.deltaY < 0 ? 0.9 : 1.1)));
  if (previewMode === '3d') renderCabinet3D(element());
}, { passive: false });
cabinet3DCanvas.addEventListener('keydown', event => {
  if (event.key.startsWith('Arrow')) {
    event.preventDefault();
    cabinet3DState.yaw += event.key === 'ArrowLeft' ? -0.1 : event.key === 'ArrowRight' ? 0.1 : 0;
    cabinet3DState.pitch = Math.max(-1.1, Math.min(1.1, cabinet3DState.pitch + (event.key === 'ArrowUp' ? 0.1 : event.key === 'ArrowDown' ? -0.1 : 0)));
  } else if (event.key === '+' || event.key === '=') {
    cabinet3DState.distance *= 0.9;
  } else if (event.key === '-') {
    cabinet3DState.distance *= 1.1;
  } else {
    return;
  }
  renderCabinet3D(element());
});

window.cabinet3DModelData = cabinet3DModelData;
document.getElementById('canvasViewport').addEventListener('scroll', () => {
  if (cabinet3DViewportActive) cabinet3DPositionOverlays();
}, { passive: true });
