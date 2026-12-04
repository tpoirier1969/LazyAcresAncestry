import {
  ATLAS_FALLBACK_TEXTURE_URL,
  ATLAS_HOME_ANCHOR,
  ATLAS_LIMB_LIGHT,
  ATLAS_MIN_CHANNEL,
  ATLAS_TEXTURE_URL,
} from './atlas-map.js';

export const ATLAS_FLIP_Y = false;

export function atlasPointToLocal(longitudeDeg, latitudeDeg, anchor = ATLAS_HOME_ANCHOR) {
  const lon = longitudeDeg * Math.PI / 180;
  const lat = latitudeDeg * Math.PI / 180;
  const cosLat = Math.cos(lat);
  const point = {
    x: Math.sin(lon) * cosLat,
    y: Math.sin(lat),
    z: -Math.cos(lon) * cosLat,
  };

  const yaw = anchor.longitude * Math.PI / 180;
  const pitch = -anchor.latitude * Math.PI / 180;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const x1 = cy * point.x + sy * point.z;
  const z1 = -sy * point.x + cy * point.z;

  return {
    x: x1,
    y: cp * point.y - sp * z1,
    z: sp * point.y + cp * z1,
  };
}

export function atlasLocalToPoint(local, anchor = ATLAS_HOME_ANCHOR) {
  const yaw = anchor.longitude * Math.PI / 180;
  const pitch = -anchor.latitude * Math.PI / 180;
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y = cp * local.y + sp * local.z;
  const z1 = -sp * local.y + cp * local.z;
  const x = cy * local.x - sy * z1;
  const z = sy * local.x + cy * z1;
  return {
    longitude: normalizeLongitude(Math.atan2(x, -z) * 180 / Math.PI),
    latitude: Math.asin(clamp(y, -1, 1)) * 180 / Math.PI,
  };
}

export function viewingAtlasPoint(yaw, pitch, anchor = ATLAS_HOME_ANCHOR) {
  const front = inverseRotatePoint({ x: 0, y: 0, z: -1 }, yaw, pitch);
  return atlasLocalToPoint(front, anchor);
}

export function buildSphereMesh(longitudeSegments = 360, latitudeSegments = 180) {
  const vertices = [];
  const indices = [];

  for (let row = 0; row <= latitudeSegments; row += 1) {
    const v = row / latitudeSegments;
    const latitudeDeg = 90 - v * 180;

    for (let col = 0; col <= longitudeSegments; col += 1) {
      const u = col / longitudeSegments;
      const longitudeDeg = u * 360 - 180;
      const local = atlasPointToLocal(longitudeDeg, latitudeDeg);
      vertices.push(local.x, local.y, local.z, u, v);
    }
  }

  const stride = longitudeSegments + 1;
  for (let row = 0; row < latitudeSegments; row += 1) {
    for (let col = 0; col < longitudeSegments; col += 1) {
      const a = row * stride + col;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, c, d, b);
    }
  }

  return {
    vertices: new Float32Array(vertices),
    indices: new Uint16Array(indices),
    vertexCount: (longitudeSegments + 1) * (latitudeSegments + 1),
    triangleCount: longitudeSegments * latitudeSegments * 2,
  };
}

export function embeddedRasterSource(svgText) {
  if (typeof svgText !== 'string') return null;
  const match = svgText.match(/<image\b[^>]*\bhref=["'](data:image\/(?:jpeg|jpg|png|webp);base64,[^"']+)["']/i);
  return match?.[1] || null;
}

export class GlobeWebGLRenderer {
  constructor(canvas, textureUrl, onReady = null) {
    this.canvas = canvas;
    this.textureUrl = textureUrl;
    this.onReady = onReady;
    const options = { alpha: true, antialias: true, premultipliedAlpha: false, depth: true };
    this.gl = canvas?.getContext('webgl2', options) || canvas?.getContext('webgl', options);
    this.available = Boolean(this.gl);
    this.ready = false;
    this.textureError = null;
    this.image = null;
    this.software = null;

    canvas?.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      this.ready = false;
      this.onReady?.();
    });
    canvas?.addEventListener('webglcontextrestored', () => {
      this.initializeGpu();
      if (this.available && this.image) {
        try {
          this.uploadTexture(this.image);
          this.ready = true;
        } catch (error) {
          this.textureError = error;
        }
      }
      this.onReady?.();
    });
    this.initializeGpu();
    this.loadTexture();
  }

  initializeGpu() {
    if (!this.gl) return;
    try {
      this.initialize();
      this.available = true;
    } catch (error) {
      console.warn('Atlas WebGL initialization failed; using Canvas 2D', error);
      this.available = false;
    }
  }

  initialize() {
    const gl = this.gl;
    this.program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    this.locations = {
      position: gl.getAttribLocation(this.program, 'aPosition'),
      uv: gl.getAttribLocation(this.program, 'aUv'),
      radius: gl.getUniformLocation(this.program, 'uRadius'),
      yaw: gl.getUniformLocation(this.program, 'uYaw'),
      pitch: gl.getUniformLocation(this.program, 'uPitch'),
      viewTilt: gl.getUniformLocation(this.program, 'uViewTilt'),
      focal: gl.getUniformLocation(this.program, 'uFocal'),
      centerZ: gl.getUniformLocation(this.program, 'uCenterZ'),
      cx: gl.getUniformLocation(this.program, 'uCx'),
      cy: gl.getUniformLocation(this.program, 'uCy'),
      viewport: gl.getUniformLocation(this.program, 'uViewport'),
      nearDepth: gl.getUniformLocation(this.program, 'uNearDepth'),
      farDepth: gl.getUniformLocation(this.program, 'uFarDepth'),
      atlas: gl.getUniformLocation(this.program, 'uAtlas'),
    };

    const mesh = buildSphereMesh();
    this.indexCount = mesh.indices.length;

    this.vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);

    this.indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

    this.texture = gl.createTexture();

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.frontFace(gl.CW);
  }

  async loadTexture() {
    const urls = [...new Set([this.textureUrl, ATLAS_FALLBACK_TEXTURE_URL])];
    let lastError = null;

    for (const url of urls) {
      try {
        const source = await textureImageSource(url, url !== ATLAS_TEXTURE_URL && url !== ATLAS_FALLBACK_TEXTURE_URL);
        const image = await loadImage(source);
        // Retain the best decoded image if WebGL is unavailable, lost, or
        // rejects an upload. Software rendering uses the same atlas artwork.
        if (!this.image) this.image = image;
        if (this.available && !this.gl.isContextLost()) {
          this.uploadTexture(image);
          this.image = image;
          this.ready = true;
        }
        this.textureError = null;
        this.onReady?.();
        return;
      } catch (error) {
        lastError = error;
      }
    }

    this.textureError = lastError || new Error('Unknown atlas texture load failure');
    if (!this.image) console.warn('No atlas artwork could be decoded', this.textureError);
    this.onReady?.();
  }

  uploadTexture(image) {
    if (!this.available) throw new Error('WebGL renderer is not available');
    const gl = this.gl;
    clearGlErrors(gl);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, ATLAS_FLIP_Y);

    const maximum = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const limit = Math.min(maximum, 4096);
    // A driver can reject textures below MAX_TEXTURE_SIZE under memory
    // pressure. Retry with less artwork memory and no mipmap allocation.
    for (const [size, quality] of [[limit, true], [Math.min(limit, 2048), false]]) {
      clearGlErrors(gl);
      const source = scaledTextureSource(image, size);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      configureTextureQuality(gl, source, quality);
      if (gl.getError() === gl.NO_ERROR && !gl.isContextLost()) return;
    }
    throw new Error('WebGL could not upload the atlas texture');
  }

  resize(cssWidth, cssHeight, dpr) {
    if (!this.canvas) return;
    const width = Math.max(1, Math.round(cssWidth * dpr));
    const height = Math.max(1, Math.round(cssHeight * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  render(camera, yaw, pitch, radius, fallbackContext) {
    const gl = this.gl;
    if (!this.ready || !this.available || gl.isContextLost()) {
      if (!this.image || !fallbackContext || this.softwareError) return false;
      try {
        this.software ||= new CanvasAtlas(this.image);
        return this.software.render(fallbackContext, camera, yaw, pitch, radius);
      } catch (error) {
        // Keep the scene usable if even Canvas 2D artwork is unavailable.
        if (!this.softwareError) console.warn('Canvas atlas rendering failed', error);
        this.softwareError = error;
        return false;
      }
    }
    const width = this.canvas.width;
    const height = this.canvas.height;
    if (!width || !height) return false;

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vertexBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);

    const stride = 5 * Float32Array.BYTES_PER_ELEMENT;
    gl.enableVertexAttribArray(this.locations.position);
    gl.vertexAttribPointer(this.locations.position, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.locations.uv);
    gl.vertexAttribPointer(this.locations.uv, 2, gl.FLOAT, false, stride, 3 * Float32Array.BYTES_PER_ELEMENT);

    const dpr = camera.dpr || 1;
    const focal = camera.focal * dpr;
    const cx = camera.cx * dpr;
    const cy = camera.cy * dpr;
    const nearDepth = Math.max(0.05, camera.centerZ - radius - 0.5);
    const farDepth = camera.centerZ + radius + 0.5;

    gl.uniform1f(this.locations.radius, radius);
    gl.uniform1f(this.locations.yaw, yaw);
    gl.uniform1f(this.locations.pitch, pitch);
    gl.uniform1f(this.locations.viewTilt, camera.viewTilt || 0);
    gl.uniform1f(this.locations.focal, focal);
    gl.uniform1f(this.locations.centerZ, camera.centerZ);
    gl.uniform1f(this.locations.cx, cx);
    gl.uniform1f(this.locations.cy, cy);
    gl.uniform2f(this.locations.viewport, width, height);
    gl.uniform1f(this.locations.nearDepth, nearDepth);
    gl.uniform1f(this.locations.farDepth, farDepth);

    bindTexture(gl, this.texture, 0, this.locations.atlas);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
    return true;
  }
}

export function atlasUvBounds(bounds) {
  if (!bounds) return { left: 0, top: 0, right: 1, bottom: 1 };
  return {
    left: (bounds.west + 180) / 360,
    top: (90 - bounds.north) / 180,
    right: (bounds.east + 180) / 360,
    bottom: (90 - bounds.south) / 180,
  };
}

async function textureImageSource(url, inspectSvg) {
  if (!inspectSvg || !/\.svg(?:$|[?#])/i.test(url)) return url;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Atlas SVG request failed with HTTP ${response.status}`);
  const svgText = await response.text();
  // A wrapper with an undecodable embedded image can still decode as a flat
  // SVG background. Never mistake that background for successful map art.
  return embeddedRasterSource(svgText) || url;
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.addEventListener('load', () => resolve(image), { once: true });
    image.addEventListener('error', () => reject(new Error(`Unable to decode atlas image source: ${source.startsWith('data:') ? 'embedded raster' : source}`)), { once: true });
    image.src = source;
  });
}

function scaledTextureSource(image, maximum, forceCanvas = false) {
  const width = image.naturalWidth || image.width || 1;
  const height = image.naturalHeight || image.height || 1;
  const scale = Math.min(1, maximum / width, maximum / height);
  if (scale === 1 && !forceCanvas) return image;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width * scale));
  canvas.height = Math.max(1, Math.floor(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to create atlas downsampling canvas');
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Trace the same perspective rays as the GPU, at an intentionally low
// resolution independent of the display pixel ratio.
class CanvasAtlas {
  constructor(image) {
    const texture = scaledTextureSource(image, 2048, true);
    this.source = texture.getContext('2d').getImageData(0, 0, texture.width, texture.height);
    this.frame = document.createElement('canvas');
    this.context = this.frame.getContext('2d');
  }

  render(target, camera, yaw, pitch, radius) {
    const cssWidth = target.canvas.width / (camera.dpr || 1);
    const cssHeight = target.canvas.height / (camera.dpr || 1);
    if (!cssWidth || !cssHeight) return false;
    const scale = Math.min(1, 360 / Math.max(cssWidth, cssHeight));
    const width = Math.max(1, Math.round(cssWidth * scale));
    const height = Math.max(1, Math.round(cssHeight * scale));
    if (this.frame.width !== width || this.frame.height !== height || !this.pixels) {
      this.frame.width = width;
      this.frame.height = height;
      this.pixels = this.context.createImageData(width, height);
      this.lastProjection = null;
    }

    const { cx, cy, focal, centerZ, viewTilt = 0 } = camera;
    const projection = [width, height, cssWidth, cssHeight, cx, cy, focal, centerZ, viewTilt, yaw, pitch, radius].join(',');
    if (projection !== this.lastProjection) {
      const viewCos = Math.cos(viewTilt);
      const viewSin = Math.sin(viewTilt);
      const centerY = -viewSin * radius;
      const centerDepth = centerZ - radius + viewCos * radius;
      const outside = centerY * centerY + centerDepth * centerDepth - radius * radius;
      const anchorYaw = ATLAS_HOME_ANCHOR.longitude * Math.PI / 180;
      const anchorPitch = -ATLAS_HOME_ANCHOR.latitude * Math.PI / 180;
      const toAtlas = (x, y, z) => inverseRotatePoint(inverseRotatePoint({
        x, y: viewCos * y + viewSin * z, z: -viewSin * y + viewCos * z,
      }, yaw, pitch), anchorYaw, anchorPitch);
      const axes = [toAtlas(1, 0, 0), toAtlas(0, 1, 0), toAtlas(0, 0, 1)];
      const { width: textureWidth, height: textureHeight, data: source } = this.source;
      const { data } = this.pixels;
      data.fill(0);
      const stepX = cssWidth / width / focal;
      const stepY = cssHeight / height / focal;
      const firstX = stepX / 2 - cx / focal;
      const firstY = cy / focal - stepY / 2;
      for (let row = 0; row < height; row += 1) {
        const dy = firstY - row * stepY;
        const along = dy * centerY + centerDepth;
        for (let col = 0; col < width; col += 1) {
          const dx = firstX + col * stepX;
          const ray2 = dx * dx + dy * dy + 1;
          const discriminant = along * along - ray2 * outside;
          if (discriminant <= 0) continue;
          const depth = (along - Math.sqrt(discriminant)) / ray2;
          if (depth <= 0) continue;
          const nx = dx * depth / radius;
          const ny = (dy * depth - centerY) / radius;
          const nz = (depth - centerDepth) / radius;
          const atlasX = nx * axes[0].x + ny * axes[1].x + nz * axes[2].x;
          const atlasY = nx * axes[0].y + ny * axes[1].y + nz * axes[2].y;
          const atlasZ = nx * axes[0].z + ny * axes[1].z + nz * axes[2].z;
          const u = Math.atan2(atlasX, -atlasZ) / (2 * Math.PI) + 0.5;
          const v = 0.5 - Math.asin(clamp(atlasY, -1, 1)) / Math.PI;
          const i = (row * width + col) * 4;
          // Bilinear sampling, including longitude wrap, prevents a visibly
          // blocky coastline when the software globe zooms into a region.
          const texX = u * textureWidth - 0.5;
          const texY = clamp(v * textureHeight - 0.5, 0, textureHeight - 1);
          const floorX = Math.floor(texX);
          const top = Math.floor(texY);
          const bottom = Math.min(top + 1, textureHeight - 1);
          const left = (floorX + textureWidth) % textureWidth;
          const right = (floorX + 1) % textureWidth;
          const fx = texX - floorX;
          const fy = texY - top;
          const j00 = (top * textureWidth + left) * 4;
          const j10 = (top * textureWidth + right) * 4;
          const j01 = (bottom * textureWidth + left) * 4;
          const j11 = (bottom * textureWidth + right) * 4;
          const shade = ATLAS_LIMB_LIGHT + (1 - ATLAS_LIMB_LIGHT) * Math.pow(clamp(-nz, 0, 1), 0.45);
          for (let channel = 0; channel < 4; channel += 1) {
            const upper = source[j00 + channel] * (1 - fx) + source[j10 + channel] * fx;
            const lower = source[j01 + channel] * (1 - fx) + source[j11 + channel] * fx;
            const value = upper * (1 - fy) + lower * fy;
            data[i + channel] = channel < 3 ? Math.max(ATLAS_MIN_CHANNEL, value * shade) : value;
          }
        }
      }
      this.context.putImageData(this.pixels, 0, 0);
      this.lastProjection = projection;
    }
    target.drawImage(this.frame, 0, 0, cssWidth, cssHeight);
    return true;
  }
}

function clearGlErrors(gl) {
  for (let i = 0; i < 8 && gl.getError() !== gl.NO_ERROR; i += 1) {
    // Drain stale WebGL errors so the texture upload can be validated itself.
  }
}

function inverseRotatePoint(point, yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y = cp * point.y + sp * point.z;
  const z1 = -sp * point.y + cp * point.z;
  return {
    x: cy * point.x - sy * z1,
    y,
    z: sy * point.x + cy * z1,
  };
}

function bindTexture(gl, texture, unit, uniform) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.uniform1i(uniform, unit);
}

function configureTextureQuality(gl, image, mipmaps) {
  const width = image.naturalWidth || image.width || 1;
  const height = image.naturalHeight || image.height || 1;
  const webgl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const powerOfTwo = isPowerOfTwo(width) && isPowerOfTwo(height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, webgl2 || powerOfTwo ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  if (mipmaps && (webgl2 || powerOfTwo)) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }

  const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic')
    || gl.getExtension('MOZ_EXT_texture_filter_anisotropic')
    || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
  if (anisotropy) {
    const maximum = gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
    gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, maximum));
  }
}

function isPowerOfTwo(value) {
  return value > 0 && (value & (value - 1)) === 0;
}

function normalizeLongitude(value) {
  return ((value + 180) % 360 + 360) % 360 - 180;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(info || 'Unable to compile WebGL shader');
  }
  return shader;
}

function createProgram(gl, vertexSource, fragmentSource) {
  const vertex = createShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(info || 'Unable to link WebGL program');
  }
  return program;
}

const VERTEX_SHADER = `
attribute vec3 aPosition;
attribute vec2 aUv;

uniform float uRadius;
uniform float uYaw;
uniform float uPitch;
uniform float uViewTilt;
uniform float uFocal;
uniform float uCenterZ;
uniform float uCx;
uniform float uCy;
uniform vec2 uViewport;
uniform float uNearDepth;
uniform float uFarDepth;

varying vec2 vUv;
varying vec3 vNormal;

vec3 rotateSphere(vec3 p) {
  float cy = cos(uYaw);
  float sy = sin(uYaw);
  float cp = cos(uPitch);
  float sp = sin(uPitch);
  float x1 = cy * p.x + sy * p.z;
  float z1 = -sy * p.x + cy * p.z;
  return vec3(
    x1,
    cp * p.y - sp * z1,
    sp * p.y + cp * z1
  );
}

void main() {
  vec3 sphereNormal = rotateSphere(aPosition);
  vec3 world = sphereNormal * uRadius;
  world.z += uCenterZ;

  float viewCos = cos(uViewTilt);
  float viewSin = sin(uViewTilt);
  float pivotZ = uCenterZ - uRadius;
  float relativeZ = world.z - pivotZ;
  vec3 pitchedWorld = vec3(
    world.x,
    viewCos * world.y - viewSin * relativeZ,
    pivotZ + viewSin * world.y + viewCos * relativeZ
  );
  vec3 pitchedNormal = vec3(
    sphereNormal.x,
    viewCos * sphereNormal.y - viewSin * sphereNormal.z,
    viewSin * sphereNormal.y + viewCos * sphereNormal.z
  );

  float depth = pitchedWorld.z;
  float screenX = uCx + pitchedWorld.x * uFocal / depth;
  float screenY = uCy - pitchedWorld.y * uFocal / depth;
  float ndcX = screenX / (uViewport.x * 0.5) - 1.0;
  float ndcY = 1.0 - screenY / (uViewport.y * 0.5);
  float ndcZ = clamp((depth - uNearDepth) / (uFarDepth - uNearDepth), 0.0, 1.0) * 2.0 - 1.0;

  gl_Position = vec4(ndcX * depth, ndcY * depth, ndcZ * depth, depth);
  vUv = aUv;
  vNormal = pitchedNormal;
}
`;

const FRAGMENT_SHADER = `
precision highp float;

uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec3 vNormal;

void main() {
  vec4 source = texture2D(uAtlas, vUv);
  float facing = clamp(-vNormal.z, 0.0, 1.0);
  float sphereShade = ${ATLAS_LIMB_LIGHT} + (1.0 - ${ATLAS_LIMB_LIGHT}) * pow(facing, 0.45);
  gl_FragColor = vec4(max(source.rgb * sphereShade, vec3(${ATLAS_MIN_CHANNEL}.0 / 255.0)), source.a);
}
`;
