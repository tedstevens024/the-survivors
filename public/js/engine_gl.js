// ============================================================================
// NEON YARD ENGINE — High-Performance Raw WebGL2 PBR Engine (Zero Three.js)
// Passes 1-4 Refined:
// - Gribb-Hartmann 6-Plane Camera Frustum Culling + Shadow Radius Culling
// - Cached WebGL2 VAOs + Per-Frame Uniform Batching + Material Sorting
// - Cook-Torrance GGX PBR + Cotangent Normal Mapping + Wet-Rain Specular Sheen
// - 12-Tap Rotated Poisson Soft PCF Shadows + Studio/Sky IBL + Night Rim Pop
// - 18-Bone GPU Skeletal Skinning + GPU Instancing + Wind Sway + Grass
// - Tactical Weapon Flashlight Spotlight + Stability Overlay
// - Offscreen RenderTargets (5-Level HDR Bloom + Live Sniper Scope Lenses)
// ============================================================================
(function () {
  'use strict';
  const Z = (window.Z = window.Z || {});
  const M = Z.M;
  const S = Z.S;

  const FrontSide = 0, BackSide = 1, DoubleSide = 2;
  const NormalBlending = 1, AdditiveBlending = 2;
  const RepeatWrapping = 1000, ClampToEdgeWrapping = 1001;
  const LinearFilter = 1006, NearestFilter = 1003;
  const RGBAFormat = 1023;
  const LinearEncoding = 3000, sRGBEncoding = 3001;
  const NoToneMapping = 0, ACESFilmicToneMapping = 4;
  const PCFSoftShadowMap = 2;
  const DynamicDrawUsage = 35048;

  let _matId = 1, _texId = 1;

  function toColor(v, fallback = 0xffffff) {
    if (v && v.isColor) return v.clone();
    return new M.Color(v !== undefined && v !== null ? v : fallback);
  }

  class Texture {
    constructor(image = null) {
      this.id = _texId++;
      this.uuid = M.MathUtils.generateUUID();
      this.image = image;
      this.wrapS = ClampToEdgeWrapping;
      this.wrapT = ClampToEdgeWrapping;
      this.magFilter = LinearFilter;
      this.minFilter = LinearFilter;
      this.repeat = new M.Vector2(1, 1);
      this.offset = new M.Vector2(0, 0);
      this.anisotropy = 4;
      this.encoding = LinearEncoding;
      this.flipY = true;
      this.generateMipmaps = true;
      this.needsUpdate = true;
      this._glMap = new WeakMap();
      this._glRefs = [];
      this._isRT = false;
    }
    dispose() {
      this._disposed = true;
      for (let i = 0; i < this._glRefs.length; i++) {
        const [gl, tex] = this._glRefs[i];
        try { gl.deleteTexture(tex); } catch {}
      }
      this._glRefs.length = 0;
      this._glMap = new WeakMap();
    }
  }
  Texture.prototype.isTexture = true;

  class CanvasTexture extends Texture {
    constructor(canvas) {
      super(canvas);
      this.isCanvasTexture = true;
      this.needsUpdate = true;
    }
  }

  class WebGLRenderTarget {
    constructor(width, height, opts = {}) {
      this.width = Math.max(1, width | 0);
      this.height = Math.max(1, height | 0);
      this.depthBuffer = opts.depthBuffer !== undefined ? !!opts.depthBuffer : true;
      this.stencilBuffer = !!opts.stencilBuffer;
      this.hdr = !!opts.hdr; // round 13: holds light, not screen colours (16-bit floats)
      this.texture = new Texture(null);
      this.texture._isRT = true;
      this.texture.flipY = false;
      this.texture.generateMipmaps = false;
      this.texture.minFilter = opts.minFilter || LinearFilter;
      this.texture.magFilter = opts.magFilter || LinearFilter;
      this.texture.wrapS = ClampToEdgeWrapping;
      this.texture.wrapT = ClampToEdgeWrapping;
      this.depthTexture = opts.depthTexture ? new Texture(null) : null;
      if (this.depthTexture) {
        this.depthTexture._isRT = true;
        this.depthTexture.flipY = false;
        this.depthTexture.generateMipmaps = false;
      }
      this._fboMap = new WeakMap();
      this._fboRefs = [];
    }
    _destroyGL() {
      for (let i = 0; i < this._fboRefs.length; i++) {
        const [gl, e] = this._fboRefs[i];
        try {
          if (e.fbo) gl.deleteFramebuffer(e.fbo);
          if (e.tex) gl.deleteTexture(e.tex);
          if (e.rb) gl.deleteRenderbuffer(e.rb);
          if (e.dTex) gl.deleteTexture(e.dTex);
        } catch {}
      }
      this._fboRefs.length = 0;
      this._fboMap = new WeakMap();
      this.texture._glMap = new WeakMap();
      if (this.depthTexture) this.depthTexture._glMap = new WeakMap();
    }
    setSize(w, h) {
      const nw = Math.max(1, w | 0), nh = Math.max(1, h | 0);
      if (nw !== this.width || nh !== this.height) {
        this.width = nw; this.height = nh;
        this._destroyGL();
      }
    }
    dispose() { this._destroyGL(); }
  }
  WebGLRenderTarget.prototype.isWebGLRenderTarget = true;

  class PMREMGenerator {
    constructor(renderer) { this._r = renderer; }
    fromScene() {
      const rt = new WebGLRenderTarget(4, 4, { depthBuffer: false });
      rt.texture._isEnv = true;
      return rt;
    }
    dispose() {}
  }

  class Light extends S.Object3D {
    constructor(color = 0xffffff, intensity = 1) {
      super();
      this.isLight = true;
      this.color = toColor(color, 0xffffff);
      this.intensity = intensity;
    }
  }

  class HemisphereLight extends Light {
    constructor(skyColor = 0xffffff, groundColor = 0x444444, intensity = 1) {
      super(skyColor, intensity);
      this.type = 'HemisphereLight';
      this.isHemisphereLight = true;
      this.groundColor = toColor(groundColor, 0x444444);
    }
  }

  class DirectionalLight extends Light {
    constructor(color = 0xffffff, intensity = 1) {
      super(color, intensity);
      this.type = 'DirectionalLight';
      this.isDirectionalLight = true;
      this.target = new S.Object3D();
      this.shadow = {
        camera: new S.OrthographicCamera(-36, 36, 36, -36, 1, 220),
        mapSize: new M.Vector2(1024, 1024),
        bias: -0.0005,
        normalBias: 0.03,
      };
    }
  }

  class PointLight extends Light {
    constructor(color = 0xffffff, intensity = 1, distance = 0, decay = 2) {
      super(color, intensity);
      this.type = 'PointLight';
      this.isPointLight = true;
      this.distance = distance;
      this.decay = decay;
    }
  }

  class Material {
    constructor(opts = {}) {
      this.id = _matId++;
      this.uuid = M.MathUtils.generateUUID();
      this.side = FrontSide;
      this.transparent = false;
      this.opacity = 1.0;
      this.alphaTest = 0.0;
      this.depthTest = true;
      this.depthWrite = true;
      this.blending = NormalBlending;
      this.vertexColors = false;
      this.fog = true;
      this.toneMapped = true;
      this.polygonOffset = false;
      this.polygonOffsetFactor = 0;
      this.polygonOffsetUnits = 0;
      this.skinning = false;
      this.visible = true;
      this.userData = {};
      Object.assign(this, opts);
      if (opts.color !== undefined) this.color = toColor(opts.color, 0xffffff);
      else if (!this.color) this.color = new M.Color(1, 1, 1);
    }
    dispose() {}
    clone() {
      const m = new this.constructor();
      Object.assign(m, this);
      m.id = _matId++;
      m.uuid = M.MathUtils.generateUUID();
      if (this.color) m.color = this.color.clone();
      if (this.emissive) m.emissive = this.emissive.clone();
      return m;
    }
  }

  class MeshStandardMaterial extends Material {
    constructor(opts = {}) {
      super({
        roughness: 1.0,
        metalness: 0.0,
        map: null,
        normalMap: null,
        normalScale: new M.Vector2(1, 1),
        roughnessMap: null,
        metalnessMap: null,
        emissive: new M.Color(0, 0, 0),
        emissiveMap: null,
        emissiveIntensity: 1.0,
        envMapIntensity: 0.85,
      });
      Object.assign(this, opts);
      this.color = toColor(opts.color, 0xffffff);
      this.emissive = toColor(opts.emissive, 0x000000);
      if (opts.normalScale) this.normalScale = opts.normalScale.isVector2 ? opts.normalScale.clone() : new M.Vector2(opts.normalScale, opts.normalScale);
      this.type = 'MeshStandardMaterial';
      this.isMeshStandardMaterial = true;
    }
  }

  class MeshBasicMaterial extends Material {
    constructor(opts = {}) {
      super({ map: null });
      Object.assign(this, opts);
      this.color = toColor(opts.color, 0xffffff);
      this.type = 'MeshBasicMaterial';
      this.isMeshBasicMaterial = true;
    }
  }

  class SpriteMaterial extends Material {
    constructor(opts = {}) {
      super({ map: null, rotation: 0, sizeAttenuation: true });
      Object.assign(this, opts);
      this.color = toColor(opts.color, 0xffffff);
      this.type = 'SpriteMaterial';
      this.isSpriteMaterial = true;
    }
  }

  class ShaderMaterial extends Material {
    constructor(opts = {}) {
      super({ uniforms: {}, defines: {}, vertexShader: '', fragmentShader: '' });
      Object.assign(this, opts);
      this.uniforms = opts.uniforms || {};
      this.defines = opts.defines || {};
      this.type = 'ShaderMaterial';
      this.isShaderMaterial = true;
    }
  }

  class RawShaderMaterial extends ShaderMaterial {
    constructor(opts = {}) {
      super(opts);
      this.type = 'RawShaderMaterial';
      this.isRawShaderMaterial = true;
    }
  }

  const ACES = `// round 13: the film curve (ACES, Hill's fit). It lets very bright colours run toward white instead of
// turning into flat, over-strong ones the way a curve on each channel by itself does
vec3 aces(vec3 x) {
  vec3 v = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * (x * 1.6667);
  v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * v, 0.0, 1.0);
}
`;

  const PBR_VS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
layout(location = 3) in vec3 color;
layout(location = 4) in vec4 skinIndex;
layout(location = 5) in vec4 skinWeight;
layout(location = 6) in vec4 iCol0;
layout(location = 7) in vec4 iCol1;
layout(location = 8) in vec4 iCol2;
layout(location = 9) in vec4 iCol3;
layout(location = 10) in vec3 iColor;
layout(location = 12) in vec3 aBody; // round 13 (dress.js): blood, dirt and a third number for each point of a body
layout(location = 13) in vec4 aPar; // a block's joined corners (batch.js) bring their own roughness, metal, shine and grain
layout(location = 11) in float swayH; // canopy sway height for leaves baked into a chunk mesh; -10000 when absent

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uLightSpace;
uniform mat4 uLightSpaceFar;
uniform mat4 uFlashLightSpace;
uniform int uInstanced;
uniform int uHasInstColor;
uniform int uSkinned;
uniform int uHasColor;
uniform int uGrassWind;
uniform float uTime;
uniform vec4 uWind;       // Overhaul 11: wind direction (x, z), strength 0..1, gust strength 0..1
uniform vec3 uCameraPos;  // shared with the fragment shader
uniform vec2 uGrassFade;  // Overhaul 8: grass shrinks into the ground between these distances
uniform vec2 uUvRepeat;
uniform vec2 uUvOffset;
uniform mat4 uBindMatrix;
uniform mat4 uBindMatrixInv;
uniform highp sampler2D uBoneTex; // every skeleton in view is a row of this picture: a draw only says which row, where it used to send 28 matrices with every single thing drawn
uniform int uBoneRow;
mat4 boneAt(float i) { int k = int(i + 0.5), x = (k % 48) * 4, y = uBoneRow + k / 48; return mat4(texelFetch(uBoneTex, ivec2(x, y), 0), texelFetch(uBoneTex, ivec2(x + 1, y), 0), texelFetch(uBoneTex, ivec2(x + 2, y), 0), texelFetch(uBoneTex, ivec2(x + 3, y), 0)); }
uniform int uTreeMode;    // overhaul 9 (trees.js): 1 leaves, 2 bark, 3 a picture of a tree standing in for it far away
uniform vec4 uFarHole;
uniform int uFarMask;
uniform highp sampler2D uField; // round 13 (turf.js): the ground round you: height, grass, fallen leaves, bare earth
uniform vec4 uPush[8];
uniform vec3 uTurfCol;
uniform int uBody;        // what a body part is made of: 1 living skin, 2 dead skin, 3 cloth, 4 hair, 5 eyes and teeth, 6 kit
uniform int uSlab;        // 1: a joined block with paint numbers in its corners, 2: a joined block of one paint, 0: anything else
uniform float uRoughness, uMetalness, uEnvInt;

flat out vec4 vPar;
invariant gl_Position;
out vec3 vTree;           // how much of this copy shows (see the fragment shader), and its heading (cos, sin)
out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec3 vColor;
out vec4 vLightPos;
out vec4 vLightPosFar;
out vec4 vFlashPos;

void main() {
  vec3 pos = position;
  vec3 nrm = normal;

  if (uSkinned == 1) {
    mat4 skinMat =
      skinWeight.x * boneAt(skinIndex.x) + skinWeight.y * boneAt(skinIndex.y) + skinWeight.z * boneAt(skinIndex.z) + skinWeight.w * boneAt(skinIndex.w);
    vec4 bPos = uBindMatrix * vec4(pos, 1.0);
    pos = (uBindMatrixInv * (skinMat * bPos)).xyz;
    mat3 sm3 = mat3(uBindMatrixInv) * mat3(skinMat) * mat3(uBindMatrix);
    nrm = normalize(sm3 * nrm);
  }

  mat4 modelMat = uInstanced == 1 ? (uModel * mat4(iCol0, iCol1, iCol2, iCol3)) : uModel;

  // Overhaul 11: one wind field for grass and trees. Gusts roll across the land as bands along the wind.
  vec2 wDir = length(uWind.xy) > 0.01 ? normalize(uWind.xy) : vec2(0.8, 0.6);
  float wStr = uWind.z, wAmp = 0.45 + wStr * 1.85;
  if (uGrassWind == 1 || uGrassWind == 3) {
    vec4 gw = modelMat * vec4(0.0, 0.0, 0.0, 1.0);
    // Overhaul 8: shrink into the ground with distance (no hard edge where grass stops)
    float fd = length(gw.xz - uCameraPos.xz);
    vec2 fr = uGrassWind == 3 ? vec2(16.0, 26.0) : (uGrassFade.y > 0.0 ? uGrassFade : vec2(1e5, 2e5));
    pos *= 1.0 - smoothstep(fr.x, fr.y, fd);
  }
  if (uGrassWind == 1) {
    vec4 gw = modelMat * vec4(0.0, 0.0, 0.0, 1.0);
    float gh = pos.y * pos.y;
    float band = sin(dot(gw.xz, wDir) * 0.075 - uTime * (1.4 + wStr * 1.6) + sin(dot(gw.xz, vec2(-wDir.y, wDir.x)) * 0.05) * 1.7) * 0.5 + 0.5;
    float gust = smoothstep(0.35, 1.0, band) * uWind.w;
    pos.x += (sin(uTime * 1.6 + gw.x * 0.31 + gw.z * 0.17) * 0.55 + sin(uTime * 3.7 + gw.x * 1.3) * 0.15) * gh * 0.9 * wAmp;
    pos.z += cos(uTime * 1.2 + gw.z * 0.27) * 0.45 * gh * 0.9 * wAmp;
    pos.xz += wDir * gh * (wStr * 0.35 + gust * 1.1) * (0.85 + 0.15 * sin(uTime * 6.0 + gw.x));
  } else if (uGrassWind == 2 && uTreeMode == 0) {
    vec4 wp0 = modelMat * vec4(pos, 1.0);
    float sway = clamp(((swayH > -9000.0 ? swayH : pos.y) - 1.2) * 0.12, 0.0, 0.22);
    float band = sin(dot(wp0.xz, wDir) * 0.045 - uTime * (0.9 + wStr * 1.1)) * 0.5 + 0.5;
    float gust = smoothstep(0.4, 1.0, band) * uWind.w;
    pos.x += sin(uTime * 1.35 + wp0.x * 0.25 + wp0.z * 0.19) * sway * 0.48 * wAmp;
    pos.z += cos(uTime * 1.05 + wp0.z * 0.22 - wp0.x * 0.16) * sway * 0.36 * wAmp;
    pos.xz += wDir * sway * (wStr * 0.5 + gust * 1.2);
  }

  vec4 wp = modelMat * vec4(pos, 1.0); vec3 turfCol = vec3(1.0);
  if (uGrassWind >= 4) {
    // one blade of the grass carpet (turf.js). Where it stands decides whether it grows at all, how tall and what colour
    vec2 rt = wp.xz; vec4 f = texture(uField, rt / 96.0); float d = length(rt - uCameraPos.xz), t = pos.y, a = uv.y;
    vec2 q = floor(rt * 1.7), qf = fract(rt * 1.7) - 0.5; float c1 = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453), c2 = fract(c1 * 57.31); // tufts: neighbours lean and grow alike
    float edge = smoothstep(6.2, 9.0, d), keep = clamp((f.g - 0.06) * 2.1, 0.0, 1.0) * (0.72 + 0.4 * c1); keep *= uGrassWind == 4 ? 1.0 - edge : edge * (1.0 - smoothstep(13.0, 25.0, d));
    float grow = smoothstep(0.0, 0.16, keep - a * 0.92);
    float h = mix(0.07, 0.225, color.r * color.r * 0.62 + c1 * 0.38) * (0.6 + 0.65 * f.g) * (color.g > 0.95 ? 1.7 : 1.0) * grow;
    float ang = color.b * 6.2832 + (c2 - 0.5) * 2.0, lean = 0.2 + 0.75 * fract(color.b * 13.7); vec2 fc = vec2(cos(ang), sin(ang));
    float band = sin(dot(rt, wDir) * 0.075 - uTime * (1.4 + wStr * 1.6) + sin(dot(rt, vec2(-wDir.y, wDir.x)) * 0.05) * 1.7) * 0.5 + 0.5, gust = smoothstep(0.35, 1.0, band) * uWind.w;
    vec2 off = fc * lean * t * t + wDir * t * t * (wStr * 0.35 + gust * 1.0) + vec2(sin(uTime * 2.3 + rt.x * 2.1 + a * 6.0), cos(uTime * 1.9 + rt.y * 1.8 + a * 5.0)) * t * t * 0.09 * wAmp; float flat1 = 1.0;
    for (int i = 0; i < 8; i++) if (uPush[i].w > 0.5) { vec2 v = rt - uPush[i].xy; float l = length(v), k = 1.0 - smoothstep(uPush[i].z * 0.35, uPush[i].z, l); off += v / max(l, 0.05) * k * t * 1.1; flat1 *= 1.0 - 0.75 * k; }
    vec2 vd = normalize(uCameraPos.xz - rt + 1e-4), side = normalize(mix(vec2(-fc.y, fc.x), vec2(-vd.y, vd.x) * (dot(vec2(-vd.y, vd.x), vec2(-fc.y, fc.x)) < 0.0 ? -1.0 : 1.0), 0.45));
    float w = mix(0.0026, 0.0052, color.g) * (uGrassWind == 4 ? 1.0 + d * 0.12 : 2.1 + d * 0.15) * (1.0 - t * t * 0.55);
    float bend = length(off), up = t * h * flat1 * (1.0 - 0.28 * min(bend, 1.2));
    wp = vec4(rt.x + off.x * h + side.x * uv.x * w, f.r + up - 0.012, rt.y + off.y * h + side.y * uv.x * w, 1.0);
    if (grow < 0.02) wp = vec4(rt.x, f.r - 0.3, rt.y, 1.0);
    nrm = normalize(vec3(fc.x * 0.22 + side.x * uv.x * 0.45, 1.0, fc.y * 0.22 + side.y * uv.x * 0.45));
    turfCol = uTurfCol * mix(0.42, 1.32, t) * mix(vec3(0.86, 0.95, 0.80), vec3(1.16, 1.08, 1.05), c2) * (0.82 + 0.36 * color.r);
    if (fract(a * 31.7) > 0.86 - f.a * 0.2) turfCol = mix(turfCol, vec3(0.30, 0.235, 0.12) * mix(0.5, 1.15, t), 0.8); // dead stalks
  }
  vUv = uv * uUvRepeat + uUvOffset;
  vTree = vec3(1.0, 1.0, 0.0);
  if (uTreeMode == 1 || uTreeMode == 2) {
    // the whole tree leans with the gusts, each limb swings to its own beat, and leaves flutter; bark and leaves move
    // by the same rule, so sprays stay on their twigs. swayH: limb number + how loose this spot is
    vec3 b0 = modelMat[3].xyz; float ph = 0.0, lw = 0.0; if (swayH > -9000.0) { ph = floor(swayH); lw = fract(swayH); }
    float hN = max(length(wp.xyz - b0), 0.0) * 0.1, tb = hN * hN;
    float band = sin(dot(b0.xz, wDir) * 0.045 - uTime * (0.9 + wStr * 1.1)) * 0.5 + 0.5, gust = smoothstep(0.4, 1.0, band) * uWind.w;
    wp.xz += wDir * tb * (wStr * 0.16 + gust * 0.42) + vec2(sin(uTime * 0.9 + b0.x), cos(uTime * 0.8 + b0.z)) * tb * 0.045 * wAmp;
    float lf = lw * lw * (0.5 + gust);
    wp.xyz += vec3(sin(uTime * 1.7 + ph * 1.9 + b0.x), cos(uTime * 2.1 + ph * 2.3) * 0.8, cos(uTime * 1.5 + ph * 1.3 + b0.z)) * lf * 0.075 * wAmp + vec3(wDir.x, -0.3, wDir.y) * lw * lw * gust * 0.16;
    if (uTreeMode == 1) wp.xyz += vec3(sin(uTime * 6.1 + pos.x * 3.7 + pos.y * 2.9), sin(uTime * 7.3 + pos.z * 4.3 + pos.x * 2.1), 0.0) * 0.011 * wAmp * (0.35 + gust);
  } else if (uTreeMode == 3) {
    // a picture that turns to face you: the nearest of eight sides, seen level or from above
    vec3 b0 = modelMat[3].xyz; float s = length(modelMat[1].xyz), c = modelMat[0].x / s, sn = -modelMat[0].z / s;
    vTree.yz = vec2(c, sn);
    vec3 ctr = b0 + vec3(0.0, 5.0 * s, 0.0), tc = uCameraPos - ctr; float dh = max(length(tc.xz), 0.001);
    float a = atan(c * tc.x - sn * tc.z, sn * tc.x + c * tc.z), fr = mod(floor(a / 0.78539816 + 0.5), 8.0), row = atan(tc.y, dh) > 0.36 ? 1.0 : 0.0;
    vec3 f = vec3(tc.x, 0.0, tc.z) / dh, rt = vec3(f.z, 0.0, -f.x), up = row > 0.5 ? cross(normalize(tc), rt) : vec3(0.0, 1.0, 0.0);
    wp = vec4(ctr + rt * (position.x * 12.5 * s) + up * (position.y * 12.5 * s), 1.0);
    float variant = floor(iColor.y * 0.5);
    vUv = vec2((fr + row * 8.0 + 0.5 + position.x * 0.97) / 16.0, (variant + 0.5 + position.y * 0.97) / 16.0);
    nrm = vec3(0.0, 1.0, 0.0);
    if (uFarHole.w > 0.5) { vec2 fq = floor((b0.xz - uFarHole.xy) / uFarHole.z + 2.5); if (fq.x >= 0.0 && fq.y >= 0.0 && fq.x < 5.0 && fq.y < 5.0 && ((uFarMask >> (int(fq.y) * 5 + int(fq.x))) & 1) != 0) wp = vec4(uCameraPos, 1.0); }
  }
  vWorldPos = wp.xyz;
  vNormal = mat3(modelMat) * nrm; { float nl = dot(vNormal, vNormal); vNormal = nl > 1e-20 ? vNormal * inversesqrt(nl) : vec3(0.0, 1.0, 0.0); } // (a splinter without a side of its own faces up: no direction at all would paint it black)
  vColor = uGrassWind >= 4 ? turfCol : uHasColor == 1 ? (uSlab > 0 ? color * 4.0 : color) : vec3(1.0);
  vPar = uSlab == 1 ? vec4(aPar.x, aPar.y, aPar.z * 4.0, aPar.w * 8.0 - 4.0) : vec4(uRoughness, uMetalness, uEnvInt, 1.0);
  if (uInstanced == 1 && uHasInstColor == 1) {
    if (uTreeMode > 0) { vTree.x = iColor.z; float warm = fract(iColor.y * 0.5) * 2.0; vColor *= iColor.x; if (uTreeMode != 2) vColor *= mix(vec3(0.95, 1.0, 0.92), vec3(1.42, 1.06, 0.62), warm); }
    else vColor *= iColor;
  }
  if (uBody > 0) vTree = aBody;
  vLightPos = uLightSpace * wp;
  vLightPosFar = uLightSpaceFar * wp;
  vFlashPos = uFlashLightSpace * wp;
  gl_Position = uViewProj * wp;
}
`;

  const PBR_FS = `#version 300 es
precision highp float;
precision highp int;
const float PI = 3.14159265359;
const int MAX_PT = 24;

uniform int uUnlit;
uniform int uUseMap;
uniform int uMapSRGB;
uniform int uUseNormalMap;
uniform int uUseRoughMap;
uniform int uUseMetalMap;
uniform int uUseEmissiveMap;
uniform int uUseShadows;
uniform int uUseFog;
uniform int uToneMapped;
uniform int uToSRGB;
uniform int uFlashlightOn;
uniform int uHeadlightOn;
uniform int uGrassWind;
uniform int uTreeMode;
uniform int uTerrainSplat;
uniform float uWetness;
uniform float uRain;        // Overhaul 11: rain falling right now (ripples); uWetness is how wet things still are
uniform vec4 uRiver;        // Overhaul 10: river centre-line parameters (on, seed phase) for wet banks
uniform float uTime;
uniform float uCloudCover;
uniform vec3 uVehPos;
uniform vec3 uVehDir;
uniform vec3 uVehRight;

uniform sampler2D uMap;
uniform sampler2D uNormalMap;
uniform sampler2D uRoughMap;
uniform sampler2D uMetalMap;
uniform sampler2D uEmissiveMap;
uniform sampler2D uShadowMap;
uniform sampler2D uShadowMapFar;
uniform sampler2D uFlashShadowMap;
uniform sampler2D uRockMap;
uniform sampler2D uRockNormal;
uniform float uPomScale;
uniform int uUseFarShadow;
uniform int uUseFlashShadow;

uniform vec3 uColor;
uniform float uOpacity;
uniform float uAlphaTest;
uniform int uSlab;
flat in vec4 vPar; // roughness, metal, shine of the surroundings, depth of the grain
uniform vec2 uNormalScale;
uniform vec3 uEmissive;
uniform float uEmissiveInt;
uniform float uExposure;
uniform vec4 uStabilityOverlay;

uniform vec3 uCameraPos;
uniform vec3 uCameraDir;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform int uAtmoOn;
uniform int uSoftShadows;
uniform float uNoiseFrame, uShadowDepthRange, uShadowWorldSize;
uniform float uFogBaseY, uMist;
// Round 8: the haze fades things toward the sky's own colour at the horizon in that direction
uniform vec3 uSkySun, uSkyNight, uSkyHaze;
//@SKYLIGHT
uniform int uLayOn;      // round 13: the ground in four kinds (turf, leaves, earth, moss), mixed by the map in turf.js
uniform highp sampler2D uField;
uniform mediump sampler2DArray uLayC, uLayN;
uniform vec3 uLayG[4];
uniform vec3 uRockG;
uniform int uBody;
uniform int uWear; // round 13: outside walls weather by where they stand: mud splashed up from the ground, rain runs, dull and bright patches
uniform float uSkyFogCap; // round 10c: brightest the haze may get (see world.js)
uniform vec2 uSkyCB;     // cloud cover, blood moon
uniform float uFarEnd;   // camera far plane: everything has melted into the horizon by here
uniform vec4 uFarHole;   // distant land only: (centre chunk x, z, chunk size, on); with uFarMask, the 5 x 5 chunks drawn up close
uniform int uFarMask;    // bit (row * 5 + col) set where that loaded chunk is drawn, so the distant land leaves a hole there
//@ATMO
uniform vec2 uCloudOff;
uniform vec3 uSunTint;

uniform vec3 uHemiSky;
uniform vec3 uHemiGround;
uniform float uHemiInt;

uniform int uDirCount;
uniform vec3 uDirPos[2];
uniform vec3 uDirCol[2];
uniform float uShadowBias;

uniform int uPtCount;
uniform vec4 uPtPosDist[MAX_PT];
uniform vec4 uPtColDecay[MAX_PT];

in vec3 vTree;
in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec3 vColor;
in vec4 vLightPos;
in vec4 vLightPosFar;
in vec4 vFlashPos;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vNoise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

mat3 cotangentFrame(vec3 N, vec3 p, vec2 uv) {
  vec3 dp1 = dFdx(p);
  vec3 dp2 = dFdy(p);
  vec2 duv1 = dFdx(uv);
  vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, N);
  vec3 dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float invmax = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-8);
  return mat3(T * invmax, B * invmax, N);
}

float DistributionGGX(vec3 N, vec3 H, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float NdotH = max(dot(N, H), 0.0);
  float d = (NdotH * NdotH * (a2 - 1.0) + 1.0);
  return a2 / max(PI * d * d, 0.0001);
}

float GeometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
  float r = roughness + 1.0;
  float k = (r * r) / 8.0;
  float nv = max(dot(N, V), 0.0);
  float nl = max(dot(N, L), 0.0);
  return (nv / (nv * (1.0 - k) + k + 1e-5)) * (nl / (nl * (1.0 - k) + k + 1e-5));
}

vec3 fresnelSchlick(float cosTheta, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// Fast 8-tap Rotated Poisson PCF Shadows (silky soft edges at high FPS)
const vec2 POISSON[8] = vec2[8](
  vec2(-0.613392,  0.617481), vec2( 0.170019, -0.040254),
  vec2(-0.299417,  0.791925), vec2( 0.645680,  0.493210),
  vec2(-0.651784,  0.717887), vec2( 0.421003,  0.027070),
  vec2(-0.817194, -0.271096), vec2(-0.705374, -0.668203)
);

float sampleShadowMap(sampler2D smap, vec3 pc, float bias, float spread) {
  vec2 tsz = vec2(textureSize(smap, 0));
  if (uSoftShadows == 1) {
    // Overhaul 7: contact-hardening shadows. Find how far the blockers are above this point; the sun is
    // half a degree wide, so the shadow edge widens by about 0.9 cm per metre of gap (sharp where an
    // object meets the ground, soft at the end of a long tree shadow).
    float bSum = 0.0, bN = 0.0;
    for (int i = 0; i < 4; i++) {
      float d = texture(smap, pc.xy + POISSON[i * 2] * (4.0 / tsz)).r;
      if (pc.z - bias > d) { bSum += d; bN += 1.0; }
    }
    if (bN < 0.5) return 0.0;
    float gapM = max(pc.z - bSum / bN, 0.0) * uShadowDepthRange;
    spread = clamp(gapM * 0.0093 / (uShadowWorldSize / tsz.x), 1.0, 7.0);
  }
  vec2 texel = spread / tsz;
  float ang = hash21(gl_FragCoord.xy + vec2(uNoiseFrame * 7.13, uNoiseFrame * 3.71)) * 6.283185;
  mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  float sh = 0.0;
  for (int i = 0; i < 8; i++) {
    float d = texture(smap, pc.xy + (rot * POISSON[i]) * texel).r;
    sh += (pc.z - bias > d) ? 1.0 : 0.0;
  }
  return sh * 0.125;
}

float sampleShadowMap4(sampler2D smap, vec3 pc, float bias, float spread) {
  vec2 texel = spread / vec2(textureSize(smap, 0));
  float sh = 0.0;
  sh += (pc.z - bias > texture(smap, pc.xy + vec2(-0.5, -0.5) * texel).r) ? 1.0 : 0.0;
  sh += (pc.z - bias > texture(smap, pc.xy + vec2( 0.5, -0.5) * texel).r) ? 1.0 : 0.0;
  sh += (pc.z - bias > texture(smap, pc.xy + vec2(-0.5,  0.5) * texel).r) ? 1.0 : 0.0;
  sh += (pc.z - bias > texture(smap, pc.xy + vec2( 0.5,  0.5) * texel).r) ? 1.0 : 0.0;
  return sh * 0.25;
}

float calcShadow(vec4 lpNear, vec4 lpFar, vec3 N, vec3 L) {
  if (uUseShadows == 0) return 0.0;
  float ndotl = max(dot(N, L), 0.0);
  vec3 pcN = lpNear.xyz / lpNear.w * 0.5 + 0.5;
  float edgeN = max(abs(pcN.x - 0.5), abs(pcN.y - 0.5));
  float biasN = max(0.0014 * (1.0 - ndotl), abs(uShadowBias) + 0.0003);
  float shN = 0.0;
  bool inNear = (pcN.z <= 1.0 && edgeN < 0.49);
  if (inNear) shN = sampleShadowMap(uShadowMap, pcN, biasN, 1.35);
  if (uUseFarShadow == 0) return inNear ? shN : 0.0;
  float blend = smoothstep(0.39, 0.485, edgeN);
  if (inNear && blend <= 0.001) return shN;
  vec3 pcF = lpFar.xyz / lpFar.w * 0.5 + 0.5;
  float shF = 0.0;
  if (pcF.z <= 1.0 && pcF.x > 0.01 && pcF.x < 0.99 && pcF.y > 0.01 && pcF.y < 0.99) {
    float biasF = max(0.0032 * (1.0 - ndotl), abs(uShadowBias) + 0.0008);
    shF = sampleShadowMap4(uShadowMapFar, pcF, biasF, 1.55);
  }
  return inNear ? mix(shN, shF, blend) : shF;
}

vec3 evalLight(vec3 N, vec3 V, vec3 L, vec3 rad, vec3 albedo, float rough, float metal, vec3 F0) {
  vec3 H = normalize(V + L);
  float D = DistributionGGX(N, H, rough);
  float G = GeometrySmith(N, V, L, rough);
  vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
  vec3 spec = (D * G * F) / (4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0) + 0.0001);
  vec3 kD = (vec3(1.0) - F) * (1.0 - metal);
  return (kD * albedo / PI + spec) * rad * max(dot(N, L), 0.0);
}

${ACES}
// one kind of ground at p: colour and height, and which way it slopes. Seen twice, turned and shifted, so the eye finds no repeat
void groundLayer(int i, vec2 p, vec2 gx, vec2 gy, float k, out vec4 c, out vec2 n) {
  float l = float(i); vec2 u = p / 2.6 + l * 0.37; vec4 a = textureGrad(uLayC, vec3(u, l), gx / 2.6, gy / 2.6), b = textureGrad(uLayN, vec3(u, l), gx / 2.6, gy / 2.6);
  mat2 r = mat2(0.7986, 0.6018, -0.6018, 0.7986) * (1.0 / 3.1); vec2 v = r * p + l * 0.61 + 0.23, vx = r * gx, vy = r * gy; vec4 a2 = textureGrad(uLayC, vec3(v, l), vx, vy), b2 = textureGrad(uLayN, vec3(v, l), vx, vy);
  vec2 n2 = (b2.xy * 2.0 - 1.0) * mat2(0.7986, 0.6018, -0.6018, 0.7986);
  k = clamp(k + (b2.b - b.b) * 0.9, 0.0, 1.0); c = vec4(mix(a.rgb, a2.rgb, k), mix(b.b, b2.b, k)); n = mix(b.xy * 2.0 - 1.0, n2, k);
}
void main() {
  // one build of a tree dissolves into the next: x < 1 keeps that share of the dots, 2 + x keeps the others
  if (uTreeMode > 0 && vTree.x != 1.0) { float dn = hash21(gl_FragCoord.xy + vec2(uNoiseFrame * 5.17, uNoiseFrame * 2.93)); if (vTree.x < 1.5 ? dn >= vTree.x : dn < vTree.x - 2.0) discard; }
  if (uFarHole.w > 0.5 && uTreeMode != 3) {
    vec2 fq = floor((vWorldPos.xz - uFarHole.xy) / uFarHole.z + 2.5);
    if (fq.x >= 0.0 && fq.y >= 0.0 && fq.x < 5.0 && fq.y < 5.0 && ((uFarMask >> (int(fq.y) * 5 + int(fq.x))) & 1) != 0) discard;
  }
  vec2 uv = vUv;
  float camDist0 = length(uCameraPos - vWorldPos);
  bool foliage = uGrassWind == 1 || uGrassWind == 2 || uGrassWind >= 4;
  vec3 Ngeom0 = normalize((gl_FrontFacing || uGrassWind >= 1) ? vNormal : -vNormal);
  // Real 4-Step Steep Parallax Occlusion Mapping (POM) for 3D brick mortar, asphalt cracks, rock & bark relief!
  if (uPomScale > 0.001 && uUseMap == 1 && uUseNormalMap == 1 && uUnlit == 0 && camDist0 < 16.0) {
    float pomFade = 1.0 - smoothstep(8.0, 16.0, camDist0);
    mat3 tbn = cotangentFrame(Ngeom0, vWorldPos, vUv);
    vec3 Vw = normalize(uCameraPos - vWorldPos);
    vec3 Vts = normalize(transpose(tbn) * Vw);
    vec2 pDir = (Vts.xy / max(abs(Vts.z), 0.35)) * (uPomScale * pomFade);
    float layerD = 0.25, curLayer = 0.0;
    vec2 dUv = pDir * layerD;
    vec2 curUv = uv;
    // Sample genuine packed physical relief height from normalMap.a (brick mortar, cracked asphalt, bark grooves!)
    float curH = 1.0 - texture(uNormalMap, curUv).a;
    vec2 prevUv = curUv; float prevH = curH;
    for (int pi = 0; pi < 4; pi++) {
      if (curLayer >= curH) break;
      prevUv = curUv; prevH = curH;
      curUv -= dUv;
      curH = 1.0 - texture(uNormalMap, curUv).a;
      curLayer += layerD;
    }
    float afterD = curH - curLayer;
    float beforeD = prevH - (curLayer - layerD);
    float wPom = clamp(afterD / max(0.0001, afterD - beforeD), 0.0, 1.0);
    uv = mix(curUv, prevUv, wPom);
  }

  vec4 texCol = vec4(1.0);
  if (uUseMap == 1) {
    texCol = texture(uMap, uv);
    if (uMapSRGB == 1) texCol.rgb = pow(max(texCol.rgb, vec3(0.0)), vec3(2.2));
  }
  float alpha = texCol.a * uOpacity;
  if (uTreeMode == 1 || uTreeMode == 3 || uGrassWind == 2) { // small, far leaves blur away in the picture's smaller copies: make up for it so crowns stay full
    vec2 tx = vUv * vec2(textureSize(uMap, 0)), dx = dFdx(tx), dy = dFdy(tx); alpha *= 1.0 + max(0.0, 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-6))) * (uTreeMode == 3 ? 0.12 : 0.24);
  }
  if (uAlphaTest > 0.0 && alpha < uAlphaTest) discard;

  vec3 baseCol = texCol.rgb * uColor * vColor;
  vec3 color; float airLit = 1.0; // how much daylight the air here has to show its haze with
  // Overhaul 9: trees aren't all one green. Slow colour drift across the land (fresher, darker, yellower stands)
  if (uGrassWind == 2) {
    float tv = vNoise2(vWorldPos.xz * 0.045 + 7.1), tv2 = vNoise2(vWorldPos.xz * 0.19 - 3.3);
    baseCol *= mix(vec3(0.82, 0.88, 0.80), vec3(1.12, 1.06, 0.86), tv) * (0.9 + tv2 * 0.2);
  }

  if (uWear >= 8 && abs(Ngeom0.y) < 0.6) { // polish 5: no street is one colour. Every block of land has its own brick from its own kiln, its own concrete, its own house paint
    vec2 lot = floor((vWorldPos.xz + 20.0) / 40.0); float a = fract(sin(dot(lot, vec2(127.1, 311.7))) * 43758.5453), b = fract(sin(dot(lot, vec2(269.5, 183.3))) * 24634.6345); vec3 t;
    if (uWear == 8) t = a < 0.42 ? vec3(1.0, 0.98, 0.96) : a < 0.62 ? vec3(0.74, 0.84, 0.92) : a < 0.80 ? vec3(1.14, 1.36, 1.34) : a < 0.92 ? vec3(1.34, 1.90, 2.12) : vec3(0.92, 0.80, 0.74);
    else if (uWear == 9) t = a < 0.40 ? vec3(1.0) : a < 0.60 ? vec3(1.07, 1.0, 0.88) : a < 0.80 ? vec3(0.88, 0.93, 0.97) : vec3(1.10, 1.03, 0.94);
    else t = a < 0.30 ? vec3(1.0) : a < 0.46 ? vec3(0.98, 0.90, 0.68) : a < 0.60 ? vec3(0.70, 0.82, 0.66) : a < 0.74 ? vec3(0.78, 0.88, 0.98) : a < 0.86 ? vec3(0.76, 0.38, 0.30) : vec3(0.72, 0.68, 0.62);
    baseCol *= t * mix(0.90, 1.08, b);
  }
  if (uWear == 1 || uWear >= 7) {
    float hz = abs(Ngeom0.x) > abs(Ngeom0.z) ? vWorldPos.z : vWorldPos.x, w1 = vNoise2(vec2(hz * 0.23 + 3.0, vWorldPos.y * 0.31)), w2 = vNoise2(vec2(hz * 1.1 - 7.0, vWorldPos.y * 0.9)), run = vNoise2(vec2(hz * 3.7, vWorldPos.y * 0.16 + 5.0)) * vNoise2(vec2(hz * 0.8 + 9.0, vWorldPos.y * 0.4));
    baseCol *= mix(0.80, 1.14, w1 * 0.7 + w2 * 0.3) * (1.0 - smoothstep(0.28, 0.62, run) * 0.3) * mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.03), w2);
    if (uWear == 7 && Ngeom0.y > 0.35) { float mo = vNoise2(vWorldPos.xz * 1.3) * 0.6 + vNoise2(vWorldPos.xz * 9.0 + 4.0) * 0.4; baseCol = mix(baseCol, mix(vec3(0.050, 0.068, 0.022), vec3(0.090, 0.100, 0.035), vNoise2(vWorldPos.xz * 60.0)), smoothstep(0.50, 0.66, mo) * smoothstep(0.35, 0.75, Ngeom0.y) * 0.85); } // moss where rain sits
    vec2 fd = abs(vWorldPos.xz - uCameraPos.xz); if (uLayOn == 2 && max(fd.x, fd.y) < 44.0 && abs(Ngeom0.y) < 0.6) {
      float up = vWorldPos.y - texture(uField, (vWorldPos.xz + Ngeom0.xz * 0.6) / 96.0).r, sp = 1.0 - smoothstep(0.05, 0.55 + w2 * 0.9, up); // mud
      baseCol = mix(baseCol, vec3(0.105, 0.085, 0.060) * (0.7 + 0.6 * w2), sp * 0.62); baseCol = mix(baseCol, vec3(0.055, 0.075, 0.030), sp * smoothstep(0.55, 0.8, vNoise2(vec2(hz * 0.6, up * 2.0) + 31.0)) * 0.5);
    }
  }
  if (uWear == 2 && Ngeom0.y > 0.6) { // roads: tar gone grey in the wheel tracks, square repairs, sealed cracks, oil; laid out by where you are, so no two stretches match
    vec2 w = vWorldPos.xz; float a1 = vNoise2(w * 0.11), a2 = vNoise2(w * 0.73 + 9.0), a3 = vNoise2(w * 3.1), a4 = vNoise2(w * 11.0 - 4.0), near = 1.0 - smoothstep(5.0, 16.0, camDist0);
    baseCol *= mix(0.78, 1.20, a1 * 0.55 + a2 * 0.30 + a3 * 0.15);
    vec2 cell = floor(w / vec2(6.3, 4.7)), q = w - cell * vec2(6.3, 4.7) - vec2(3.15, 2.35); float h1 = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.55), h2 = fract(h1 * 91.7), h3 = fract(h1 * 517.3); // a cut-out filled with new tar
    vec2 e = vec2(0.6 + h2 * 1.9, 0.5 + h3 * 1.3) - abs(q - (vec2(h3, h2) - 0.5) * 1.2) + (a4 - 0.5) * 0.05; float ed = min(e.x, e.y), pa = h1 > 0.80 ? smoothstep(0.0, 0.03, ed) : 0.0; baseCol = mix(baseCol, vec3(0.020, 0.020, 0.021) * (0.8 + 0.5 * a4), pa * (0.45 + 0.3 * h2)); baseCol *= 1.0 - (h1 > 0.80 ? smoothstep(0.05, 0.0, abs(ed - 0.02)) * 0.5 : 0.0);
    float c1 = abs(2.0 * vNoise2(w * 0.42 + a2 * 0.9) - 1.0), c2 = abs(2.0 * vNoise2(w * 1.7 + a3 * 0.5 + 30.0) - 1.0), wide = 0.012 + 0.016 * a4;
    float crack = smoothstep(wide, wide * 0.35, c1) * smoothstep(0.35, 0.6, a1 + a3 * 0.2) + smoothstep(0.05, 0.02, c2) * smoothstep(0.62, 0.74, a2) * near; baseCol *= 1.0 - min(1.0, crack) * 0.72;
    float weed = smoothstep(0.10, 0.02, c1) * smoothstep(0.55, 0.72, a3 * 0.6 + a4 * 0.4) * smoothstep(0.45, 0.7, a1); baseCol = mix(baseCol, vec3(0.050, 0.070, 0.022) * (0.6 + a4), weed * 0.6);
    float oil = smoothstep(0.70, 0.86, a2 * 0.6 + a3 * 0.4); baseCol *= 1.0 - oil * 0.45;
    // polish 2: years of nobody sweeping. Soil blown in, moss on the damp of it, dead leaves caught in it
    float big = vNoise2(w * 0.057 + 17.0), silt = smoothstep(0.42, 0.68, big * 0.50 + a2 * 0.32 + a3 * 0.18); vec3 dirt = mix(vec3(0.095, 0.074, 0.050), vec3(0.170, 0.135, 0.092), a3 * 0.6 + a4 * 0.4);
    baseCol = mix(baseCol, dirt, silt * (0.55 + 0.35 * a4)); baseCol = mix(baseCol, vec3(0.052, 0.068, 0.024) * (0.6 + 0.8 * a4), smoothstep(0.62, 0.80, vNoise2(w * 0.31 - 8.0) * 0.55 + a3 * 0.25 + silt * 0.25) * 0.7);
    if (near > 0.0) { vec2 lc = floor(w * 9.0), lf = fract(w * 9.0) - 0.5; float lh = fract(sin(dot(lc, vec2(41.3, 289.1))) * 43758.5), la = lh * 6.28; lf -= (vec2(fract(lh * 17.0), fract(lh * 53.0)) - 0.5) * 0.5; vec2 lr = vec2(lf.x * cos(la) + lf.y * sin(la), -lf.x * sin(la) + lf.y * cos(la)); float leaf = smoothstep(1.0, 0.8, length(lr / vec2(0.36, 0.17))) * step(0.72 - silt * 0.3, fract(lh * 91.0)) * smoothstep(0.35, 0.6, big + silt * 0.3); baseCol = mix(baseCol, mix(vec3(0.20, 0.105, 0.035), vec3(0.29, 0.20, 0.07), fract(lh * 7.0)), leaf * near * 0.85); }
    if (near > 0.0) { float st1 = vNoise2(w * 74.0), st2 = vNoise2(w * 157.0 + 3.0); baseCol *= mix(1.0, mix(0.62, 1.55, smoothstep(0.30, 0.78, st1 * 0.6 + st2 * 0.4)), near * 0.75 * (1.0 - pa * 0.5)); }
  }
  if (uWear == 3) { // painted lines: worn through to the tar by the wheels, gone altogether in places
    vec2 w = vWorldPos.xz; float b1 = vNoise2(w * 0.21 + 5.0), b2 = vNoise2(w * 1.9), b3 = vNoise2(w * 9.0 - 2.0), b4 = vNoise2(w * 31.0); if (b1 * 0.42 + b2 * 0.24 + b3 * 0.20 + b4 * 0.14 > 0.555) discard;
    baseCol *= mix(0.45, 0.95, b2 * 0.5 + b3 * 0.5); baseCol = mix(baseCol, vec3(0.105, 0.085, 0.060), smoothstep(0.50, 0.74, vNoise2(w * 0.057 + 17.0) * 0.5 + vNoise2(w * 0.73 + 9.0) * 0.32 + 0.09) * 0.75);
  }
  if (uWear == 4 && Ngeom0.y > 0.6) { // pavements: stained slabs, soil in the corners, moss in the joints
    vec2 w = vWorldPos.xz; float a1 = vNoise2(w * 0.17 + 3.0), a2 = vNoise2(w * 0.9), a3 = vNoise2(w * 4.3 + 1.0), a4 = vNoise2(w * 17.0); baseCol *= mix(0.62, 1.10, a1 * 0.5 + a2 * 0.3 + a3 * 0.2);
    float silt = smoothstep(0.52, 0.78, a1 * 0.45 + a2 * 0.35 + a3 * 0.20); baseCol = mix(baseCol, mix(vec3(0.085, 0.066, 0.045), vec3(0.160, 0.128, 0.088), a4), silt * 0.75); baseCol = mix(baseCol, vec3(0.050, 0.066, 0.022) * (0.6 + 0.8 * a4), smoothstep(0.55, 0.78, vNoise2(w * 0.4 + 23.0) * 0.6 + a3 * 0.4) * 0.6);
    float blot = smoothstep(0.74, 0.80, vNoise2(w * 2.3 + 60.0)); baseCol *= 1.0 - blot * 0.35;
  }
  if (uWear == 5 || uWear == 6) { // bare earth: clods, damp and dry patches, small stones; 6: a rut worn into gravel, broken up along its edges
    vec2 w = vWorldPos.xz + vWorldPos.y * vec2(0.7, 0.4); float b1 = vNoise2(w * 0.6), b2 = vNoise2(w * 3.7 + 2.0), b3 = vNoise2(w * 14.0), b4 = vNoise2(w * 47.0);
    float rutK = b1 * 0.35 + b2 * 0.30 + b3 * 0.20 + b4 * 0.15; if (uWear == 6) { float h9 = fract(sin(dot(floor(w * 90.0), vec2(12.9898, 78.233))) * 43758.5453); if (rutK + (h9 - 0.5) * 0.30 < 0.50) discard; baseCol = mix(vec3(0.27, 0.235, 0.185), baseCol, smoothstep(0.44, 0.62, rutK)); }
    baseCol *= mix(0.55, 1.45, b1 * 0.35 + b2 * 0.3 + b3 * 0.2 + b4 * 0.15); { float st5 = vNoise2(w * 33.0 + 9.0); baseCol = mix(baseCol, vec3(0.115, 0.100, 0.080) * (0.75 + 0.5 * b4), smoothstep(0.80, 0.88, st5) * 0.7); } baseCol = mix(baseCol, vec3(0.050, 0.062, 0.022), smoothstep(0.62, 0.8, b1 * 0.6 + b2 * 0.4) * 0.5);
  }
  float bodyWet = 0.0, bodyMetal = 0.0, bodyGloss = 0.0, bodyRough = -1.0;
  if (uBody >= 7) { // cars (carbody.js): how likely rust is here, how much dirt lies here, and what it is made of
    vec2 q = vUv + uColor.rg * 23.0; float k = vTree.z, f1 = vNoise2(q * 3.1), f2 = vNoise2(q * 9.7 + 3.0), f3 = vNoise2(q * 31.0 - 7.0), f4 = vNoise2(q * 118.0 + 2.0), nn = f1 * 0.40 + f2 * 0.30 + f3 * 0.20 + f4 * 0.10;
    vec3 rustC = mix(vec3(0.085, 0.032, 0.014), vec3(0.26, 0.095, 0.030), clamp(f3 * 0.7 + f4 * 0.6 - 0.15, 0.0, 1.0)); rustC = mix(rustC, vec3(0.040, 0.022, 0.016), smoothstep(0.55, 0.85, f2 * 0.6 + f4 * 0.4));
    float ru = vTree.x > 0.001 ? smoothstep(0.0, 0.035, vTree.x * 0.86 - nn) : 0.0;
    if (k > 3.5) { // burnt out: the paint is gone, bare steel gone to orange, soot and pale ash
      baseCol = mix(rustC * 1.05, vec3(0.022, 0.020, 0.019), smoothstep(0.42, 0.62, f1 * 0.6 + f2 * 0.4)); baseCol = mix(baseCol, vec3(0.24, 0.22, 0.20), smoothstep(0.62, 0.80, f2 * 0.5 + f1 * 0.5) * (0.4 + 0.4 * f4)); bodyRough = 0.94;
    } else if (k > 2.5) { bodyRough = 0.95; baseCol = mix(vColor, vec3(0.085, 0.066, 0.048), (0.35 + 0.5 * f2) * vTree.y); }
    else if (k > 1.5) { bodyRough = 0.93; baseCol = vColor * (0.93 + 0.14 * f4); baseCol = mix(baseCol, vec3(0.12, 0.10, 0.08), smoothstep(0.45, 0.8, f1 * 0.5 + f2 * 0.5) * vTree.y); }
    else if (k > 0.5) { bodyRough = 0.24; bodyMetal = baseCol.r > baseCol.b * 1.6 ? 0.0 : 0.65; }
    else if (uBody == 7) { // paint: clear coat over colour, bleached and peeling where the sun gets at it, chipped to primer round the rust
      float sun = smoothstep(0.45, 0.95, Ngeom0.y) , peel = smoothstep(0.52, 0.60, f1 * 0.55 + f2 * 0.35 + f3 * 0.10) * sun; baseCol = mix(baseCol, vec3(dot(baseCol, vec3(0.34))) * 1.25 + 0.02, sun * 0.18 + peel * 0.42); bodyRough = mix(0.20 + 0.10 * f2, 0.70, peel);
      float edge = vTree.x > 0.001 ? smoothstep(-0.055, -0.035, vTree.x * 0.86 - nn) * step(0.18, vTree.x) : 0.0; baseCol = mix(baseCol, vec3(0.30, 0.27, 0.24) * (0.7 + 0.4 * f4), edge * 0.75); bodyRough = mix(bodyRough, 0.75, edge);
      float scr = smoothstep(0.93, 0.97, vNoise2(vec2(q.x * 5.0 + q.y * 3.0, q.y * 210.0))) * smoothstep(0.55, 0.7, f1); baseCol = mix(baseCol, vec3(0.35), scr * 0.5);
    }
    baseCol = mix(baseCol, rustC, ru); if (ru > 0.0) { bodyRough = mix(bodyRough < 0.0 ? 0.74 : bodyRough, 0.92, ru); bodyMetal *= 1.0 - ru; }
    float dust = clamp(vTree.y * (0.35 + 0.9 * f2) + smoothstep(0.62, 0.85, vNoise2(vec2(q.x * 14.0, q.y * 1.3))) * 0.16 * vTree.y, 0.0, 1.0); if (k < 2.5) { baseCol = mix(baseCol, vec3(0.150, 0.125, 0.095) * (0.75 + 0.4 * f4), dust * 0.50); if (bodyRough >= 0.0) bodyRough = mix(bodyRough, 0.90, dust * 0.65); }
  } else if (uBody > 0) {
    vec2 q = vUv; float n1 = vNoise2(q * 41.0), n2 = vNoise2(q * 173.0 + 5.0), n3 = vNoise2(q * 9.0 - 3.0);
    if (uBody == 2) { // the dead: blotched where the blood settled, dark veins under thin skin
      baseCol *= mix(vec3(1.0), vec3(0.60, 0.52, 0.66), smoothstep(0.42, 0.80, n3 * 0.65 + n1 * 0.35)); float w = n3 * 1.6, ve = 1.0 - abs(2.0 * vNoise2(q * 13.0 + w) - 1.0); baseCol *= mix(vec3(1.0), vec3(0.50, 0.46, 0.62), smoothstep(0.90, 0.985, ve) * smoothstep(0.3, 0.6, vNoise2(q * 5.0 + 20.0)) * 0.8);
      baseCol *= mix(1.0, 0.70, smoothstep(0.66, 0.78, vNoise2(q * 74.0 + 11.0)));
    } else if (uBody == 1) baseCol *= mix(vec3(1.02, 0.97, 0.95), vec3(0.98, 1.02, 1.02), n3 * 0.6 + n1 * 0.4);
    if (uBody <= 2) { float raw = smoothstep(0.32, 0.62, vTree.z + (n1 - 0.5) * 0.45); vec3 fl = mix(vec3(0.085, 0.008, 0.007), vec3(0.30, 0.055, 0.040), n1 * 0.55 + n2 * 0.45); fl = mix(fl, vec3(0.42, 0.33, 0.20), smoothstep(0.72, 0.86, vNoise2(q * 60.0 + 40.0)) * 0.5); baseCol = mix(baseCol, fl, raw); bodyWet = raw * 0.9; }
    if (uBody != 5) {
      float g = smoothstep(0.18, 1.0, vTree.y + (n1 - 0.5) * 0.45 + (n3 - 0.5) * 0.55); baseCol = mix(baseCol, vec3(0.074, 0.058, 0.041) * (0.65 + 0.7 * n2), g * (uBody <= 2 ? 0.55 : 0.72)); bodyWet *= 1.0 - g * 0.5;
      float b = smoothstep(0.50, 0.60, vTree.x + (n3 - 0.5) * 0.55 + (n1 - 0.5) * 0.42 + (n2 - 0.5) * 0.10), old = vNoise2(q * 17.0 + 60.0); vec3 bc = mix(vec3(0.105, 0.007, 0.006), vec3(0.030, 0.008, 0.006), old * 0.8 + n2 * 0.2); baseCol = mix(baseCol, bc, b * 0.93); bodyWet = max(bodyWet, b * (uBody <= 2 ? 0.85 : 0.45) * (1.0 - old * 0.7));
    }
    if (uBody == 6) { if (vTree.z > 1.5) { float worn = smoothstep(0.35, 0.7, n1 * 0.6 + n3 * 0.4); bodyMetal = 0.75 * worn; baseCol *= mix(0.55, 1.35, worn); bodyGloss = 0.42; } else if (vTree.z > 0.5) bodyGloss = 0.9; }
  }
  if (uUnlit == 1) {
    color = baseCol;
  } else {
    vec3 Ngeom = Ngeom0;
    vec3 N = Ngeom;
    if (uTerrainSplat == 1 && uUseMap == 1) {
      if (uLayOn == 1) {
      vec2 P = vWorldPos.xz, gx = dFdx(P), gy = dFdy(P); vec4 f = texture(uField, P / 96.0); vec2 fd = abs(P - uCameraPos.xz); float inW = 1.0 - smoothstep(36.0, 45.0, max(fd.x, fd.y));
      float m1 = vNoise2(P * 0.08 + 3.0), m2 = vNoise2(P * 0.31 - 5.0), m3 = vNoise2(P * 1.1), m4 = vNoise2(P * 2.7 + 9.0), mm = m1 * 0.7 + m2 * 0.3;
      vec3 q = mix(vec3(smoothstep(0.28, 0.55, mm), smoothstep(0.6, 0.85, vNoise2(P * 0.021 + 9.0)) * 0.6, smoothstep(0.34, 0.2, mm)), f.gba, inW);
      vec4 w = vec4(0.42 + q.x * 0.75, q.y * 1.25, q.z * 1.2, smoothstep(0.5, 0.8, vNoise2(P * 0.13 + 31.0)) * (0.5 + q.y * 0.45) * (1.0 - q.z));
      w += (vec4(m3, m4, 1.0 - m3, 1.0 - m4) - 0.5) * 0.42;
      int i1 = 0, i2 = 1; float w1 = -9.0, w2 = -9.0; for (int i = 0; i < 4; i++) { float v = w[i]; if (v > w1) { w2 = w1; i2 = i1; w1 = v; i1 = i; } else if (v > w2) { w2 = v; i2 = i; } }
      vec4 c1, c2; vec2 n1, n2; float kk = smoothstep(0.38, 0.62, vNoise2(P * 0.6 + 17.0)); groundLayer(i1, P, gx, gy, kk, c1, n1); c1.rgb = pow(c1.rgb, vec3(2.2)) * uLayG[i1];
      if (w1 - w2 < 0.45) { groundLayer(i2, P, gx, gy, kk, c2, n2); c2.rgb = pow(c2.rgb, vec3(2.2)) * uLayG[i2]; float a = w1 + c1.a * 0.42, b = w2 + c2.a * 0.42, top = max(a, b) - 0.14, ka = max(a - top, 0.0), kb = max(b - top, 0.0); kb /= ka + kb; c1 = mix(c1, c2, kb); n1 = mix(n1, n2, kb); }
      float big = vNoise2(P * 0.017 + 2.0), big2 = vNoise2(P * 0.05 - 7.0);
      vec3 ga = c1.rgb * vColor * uColor * mix(vec3(0.84, 0.90, 0.80), vec3(1.14, 1.06, 1.04), big * 0.65 + big2 * 0.35) * mix(0.62, 1.16, smoothstep(0.1, 0.75, c1.a));
      float slope = 1.0 - clamp(Ngeom.y, 0.0, 1.0), rockBlend = smoothstep(0.085, 0.26, slope + (m2 - 0.5) * 0.09 + (0.5 - c1.a) * 0.05);
      N = normalize(Ngeom + vec3(n1.x, 0.0, n1.y) * 1.15 * uNormalScale.x * (1.0 - smoothstep(30.0, 70.0, camDist0) * 0.6));
      if (rockBlend > 0.0) {
        vec2 rUv = (abs(Ngeom.x) > abs(Ngeom.z)) ? vWorldPos.zy * 0.24 : vWorldPos.xy * 0.24, rUvTop = P * 0.22; float sm = smoothstep(0.08, 0.35, slope);
        vec3 rockAlb = pow(max(mix(texture(uRockMap, rUvTop).rgb, texture(uRockMap, rUv).rgb, sm), vec3(0.0)), vec3(2.2)) * uRockG * vColor * (0.8 + 0.4 * m1); vec3 nmR = texture(uRockNormal, mix(rUvTop, rUv, sm)).xyz * 2.0 - 1.0;
        ga = mix(ga, rockAlb, rockBlend); N = normalize(mix(N, normalize(cotangentFrame(Ngeom, vWorldPos, mix(rUvTop, rUv, sm)) * vec3(nmR.xy * 1.3, nmR.z)), rockBlend));
      }
      baseCol = ga;
      } else {
      // HD Multi-Layer Procedural Terrain Splatting: dual-scale tile breakup + slope-driven rock cliff strata!
      vec2 uvFar = vWorldPos.xz * 0.085 + vec2(0.37, 0.61);
      vec3 farTex = pow(max(texture(uMap, uvFar).rgb, vec3(0.0)), vec3(2.2)) * uColor * vColor;
      float macroBreak = vNoise2(vWorldPos.xz * 0.14) * 0.6 + vNoise2(vWorldPos.xz * 0.48 + 4.2) * 0.4;
      vec3 groundAlb = mix(baseCol, farTex, 0.34 + macroBreak * 0.18);
      // Subtle woodland moss / pine-needle floor & damp earth patches
      float mossPatch = smoothstep(0.56, 0.82, vNoise2(vWorldPos.xz * 0.075 + vec2(11.3, 5.7)));
      groundAlb = mix(groundAlb, groundAlb * vec3(0.76, 0.88, 0.66), mossPatch * 0.42);
      // Slope-based triplanar rock outcrop / cliff face splatting
      float slope = 1.0 - clamp(Ngeom.y, 0.0, 1.0);
      float rockBlend = smoothstep(0.085, 0.28, slope + (macroBreak - 0.5) * 0.09);
      vec2 rUv = (abs(Ngeom.x) > abs(Ngeom.z)) ? vWorldPos.zy * 0.24 : vWorldPos.xy * 0.24;
      vec2 rUvTop = vWorldPos.xz * 0.22;
      vec3 rockAlb = pow(max(mix(texture(uRockMap, rUvTop).rgb, texture(uRockMap, rUv).rgb, smoothstep(0.08, 0.35, slope)), vec3(0.0)), vec3(2.2)) * vec3(0.92, 0.90, 0.86);
      baseCol = mix(groundAlb, rockAlb, rockBlend);
      if (uUseNormalMap == 1) {
        vec3 nmG = texture(uNormalMap, uv).xyz * 2.0 - 1.0;
        vec3 nmG2 = texture(uNormalMap, uvFar).xyz * 2.0 - 1.0;
        vec3 nmR = texture(uRockNormal, mix(rUvTop, rUv, smoothstep(0.08, 0.35, slope))).xyz * 2.0 - 1.0;
        vec3 nm = normalize(mix(normalize(nmG * 0.72 + nmG2 * 0.38), nmR * vec3(1.25, 1.25, 1.0), rockBlend));
        nm.xy *= uSlab == 1 ? vec2(vPar.w) : uNormalScale;
        N = normalize(cotangentFrame(Ngeom, vWorldPos, uv) * nm);
      }
      }
    } else if (uTreeMode == 3) {
      vec3 on = texture(uNormalMap, uv).xyz * 2.0 - 1.0; Ngeom = N = normalize(vec3(vTree.y * on.x + vTree.z * on.z, on.y, -vTree.z * on.x + vTree.y * on.z));
    } else if (uUseNormalMap == 1) {
      vec3 nm = texture(uNormalMap, uv).xyz * 2.0 - 1.0;
      nm.xy *= uSlab == 1 ? vec2(vPar.w) : uNormalScale;
      N = normalize(cotangentFrame(Ngeom, vWorldPos, uv) * nm);
    }

    // a blade or leaf seen from behind its own bent normal would shine like metal: turn the normal just toward you
    if (foliage) { vec3 Vf = normalize(uCameraPos - vWorldPos); float nv = dot(N, Vf); if (nv < 0.2) N = normalize(N + Vf * (0.2 - nv)); }

    float rough = vPar.x;
    float metal = vPar.y;
    if (uUseRoughMap == 1) rough *= texture(uRoughMap, uv).g;
    if (uUseMetalMap == 1) metal *= texture(uMetalMap, uv).b;
    if (uBody > 0) { rough = mix(rough, 0.24, bodyWet); rough = mix(rough, 0.10, bodyGloss); metal = bodyMetal; if (bodyRough >= 0.0) rough = bodyRough; }
    // World-space multi-scale micro-detail breakup on close matte terrain/surfaces (crisp detail right at boots!)
    float camDist = camDist0;
    if (uBody == 0 && metal < 0.12 && rough > 0.65 && camDist < 28.0) {
      float fade = 1.0 - smoothstep(10.0, 28.0, camDist);
      float mn1 = vNoise2(vWorldPos.xz * 8.5 + vWorldPos.y * 3.1);
      float mn2 = vNoise2(vWorldPos.xz * 31.0 - vWorldPos.y * 11.0);
      float grain = (mn1 * 0.62 + mn2 * 0.38) - 0.5;
      baseCol *= 1.0 + grain * 0.24 * fade;
      rough = clamp(rough + grain * 0.11 * fade, 0.08, 0.98);
      if (uTerrainSplat == 1 && camDist < 14.0) {
        float nf = (1.0 - smoothstep(4.0, 14.0, camDist)) * 0.14;
        float gx = vNoise2(vWorldPos.xz * 19.0 + vec2(0.08, 0.0)) - vNoise2(vWorldPos.xz * 19.0 - vec2(0.08, 0.0));
        float gz = vNoise2(vWorldPos.xz * 19.0 + vec2(0.0, 0.08)) - vNoise2(vWorldPos.xz * 19.0 - vec2(0.0, 0.08));
        N = normalize(N + vec3(gx, 0.0, gz) * nf);
      }
    }
    // Overhaul 10: wet, dark mud along the river's edge, whatever the weather
    if (uTerrainSplat == 1 && uRiver.x > 0.5 && length(vWorldPos.xz) > 13.5) {
      float az = abs(vWorldPos.z), m = smoothstep(8.0, 42.0, az);
      float rcx = 22.5 + sin(vWorldPos.z * 0.013) * 14.0 * m + sin(vWorldPos.z * 0.0055 + uRiver.y) * 13.0 * m;
      float rhw = 5.6 + sin(vWorldPos.z * 0.023 + 1.4) * 1.15;
      float rd = abs(vWorldPos.x - rcx) - rhw;
      float bank = (1.0 - smoothstep(-0.4, 3.2 + vNoise2(vWorldPos.xz * 0.6) * 1.4, rd)) * smoothstep(-1.5, 0.0, rd + 1.0);
      baseCol *= mix(1.0, 0.58, bank);
      rough = mix(rough, 0.32, bank * 0.85);
    }
    // FIX #1: Rain wetness sheen ONLY creates mirror puddles on solid ground/asphalt/roofs — NEVER on tree leaves (uGrassWind >= 1)!
    if (uWetness > 0.05) {
      float upFace = smoothstep(0.35, 0.85, Ngeom.y);
      if (uGrassWind >= 1) {
        // Wet foliage simply deepens saturation & gains subtle damp sheen (never turns white mirror!)
        baseCol *= mix(1.0, 0.84, uWetness * 0.7);
        rough = mix(rough, max(0.54, rough * 0.82), uWetness * upFace);
      } else {
        // Overhaul 11: puddles grow as the ground soaks up rain and shrink as it dries
        float pn = vNoise2(vWorldPos.xz * 0.65) * 0.75 + vNoise2(vWorldPos.xz * 0.17 + 5.0) * 0.25;
        float puddle = smoothstep(0.74 - uWetness * 0.24, 0.80 - uWetness * 0.14, pn) * upFace * min(1.0, uWetness * 1.6);
        rough = mix(rough, mix(max(0.14, rough * 0.42), 0.05, puddle), uWetness * upFace);
        baseCol *= mix(1.0, 0.76, uWetness * upFace);
        if (puddle > 0.08 && camDist < 34.0 && uRain > 0.03) {
          vec2 pCell = floor(vWorldPos.xz * 2.1);
          vec2 pFrac = fract(vWorldPos.xz * 2.1) - 0.5;
          float ph = fract(uTime * 1.45 + hash21(pCell) * 6.283);
          float dR = length(pFrac);
          float ring = sin((dR - ph * 0.52) * 38.0) * exp(-abs(dR - ph * 0.52) * 14.0) * (1.0 - ph);
          vec2 rDir = pFrac / max(dR, 0.001);
          N = normalize(N + vec3(rDir.x, 0.0, rDir.y) * ring * puddle * 0.16 * min(1.0, uRain * 1.5) * (1.0 - smoothstep(14.0, 34.0, camDist)));
        }
      }
    }
    rough = clamp(rough, 0.05, 0.98);
    metal = clamp(metal, 0.0, 1.0);

    vec3 V = normalize(uCameraPos - vWorldPos);
    vec3 F0 = mix(vec3(0.04), baseCol, metal);
    // Upgrade #3: Multi-scatter GGX energy conservation compensation (prevents dark rough metals!)
    vec3 msComp = 1.0 + F0 * (0.34 * rough * rough);
    vec3 Lo = vec3(0.0);

    // Upgrade #8: Drifting procedural 3D cloud shadows across sunlit terrain & roofs
    float cloudSh = 1.0;
    if (uCloudCover > 0.08 && uDirCount > 0) {
      vec2 cUv = vWorldPos.xz * 0.011 + (uAtmoOn == 1 ? uCloudOff : vec2(uTime * 0.018, uTime * 0.007));
      float cn = vNoise2(cUv) * 0.62 + vNoise2(cUv * 2.15 + 3.7) * 0.38;
      cloudSh = mix(1.0, 0.58, smoothstep(0.68 - uCloudCover * 0.34, 0.88 - uCloudCover * 0.25, cn) * uCloudCover * 0.72);
    }

    float slIn = 0.0; vec4 sl = vec4(0.0, 0.75, 0.0, 0.5); float slSun = 1.0;
#ifdef SKYLIGHT
    if (uSlOn == 1) {
      vec3 sp = vWorldPos + Ngeom * 0.55 + V * 0.12; slIn = skyInside(sp);
      if (slIn > 0.0) { vec3 sg = (sp - uSlOrg) / SL_CELL; sl = skyFetch(uSlVis, sg); slSun = skyFetch(uSlSun, sg).r; }
    }
#endif
    for (int i = 0; i < 2; i++) {
      if (i >= uDirCount) break;
      vec3 L = normalize(uDirPos[i]);
      float sh = (i == 0) ? calcShadow(vLightPos, vLightPosFar, Ngeom, L) : 0.0;
      float sunVis = (1.0 - sh * mix(0.86, 1.0, slIn)) * (i == 0 ? cloudSh : 1.0);
      Lo += sunVis * evalLight(N, V, L, uDirCol[i], baseCol, rough, metal, F0) * msComp;
      if (uBody == 1 || uBody == 2) { // light that goes into skin comes out again redder and further round
        float nl = dot(N, L), wr = max(0.0, (dot(Ngeom, L) + 0.45) / 1.45); Lo += uDirCol[i] * sunVis * baseCol * (uBody == 1 ? vec3(0.34, 0.13, 0.08) : vec3(0.24, 0.14, 0.10)) * max(0.0, wr * wr - max(nl, 0.0) * 0.75) * 0.6;
      } else if (uBody == 4) { vec3 T = normalize(cross(N, cross(vec3(0.0, 1.0, 0.0), N)) + N * 0.12), Hh = normalize(L + V); float th = dot(T, Hh), sn = sqrt(max(0.0, 1.0 - th * th)); Lo += uDirCol[i] * sunVis * (vec3(0.028) * pow(sn, 60.0) + baseCol * 0.30 * pow(sn, 14.0)) * smoothstep(-0.2, 0.5, dot(N, L)); }
      // Backlit foliage subsurface translucency & soft organic wrap (rich warm emerald-gold glow, never clips white!)
      if (i == 0 && (foliage || (rough > 0.84 && metal < 0.05))) {
        // Overhaul 9: leaves glow when the sun is behind them, most when it is low
        float backLit = pow(clamp(dot(V, -L), 0.0, 1.0), foliage ? 2.4 : 3.2) * (1.0 - sh * 0.65) * cloudSh;
        float lowSun = foliage ? 1.0 + (1.0 - clamp(L.y * 2.2, 0.0, 1.0)) * 0.8 : 1.0;
        vec3 sssRad = min(uDirCol[0], vec3(2.0)) * (foliage ? vec3(1.0, 1.04, 0.72) : vec3(1.0));
        Lo += baseCol * sssRad * backLit * lowSun * (foliage ? 0.26 : 0.09);
      }
    }

    for (int i = 0; i < MAX_PT; i++) {
      if (i >= uPtCount) break;
      vec3 toL = uPtPosDist[i].xyz - vWorldPos;
      float dist = length(toL);
      float maxD = uPtPosDist[i].w;
      if (maxD <= 0.0 || dist < maxD) {
        vec3 L = toL / max(dist, 0.001);
        float decay = uPtColDecay[i].w;
        float att = 1.0 / (1.0 + pow(dist, max(1.0, decay)) * 0.25);
        if (maxD > 0.0) {
          float w = clamp(1.0 - pow(dist / maxD, 4.0), 0.0, 1.0);
          att *= w * w;
        }
        Lo += evalLight(N, V, L, uPtColDecay[i].rgb * (att * 0.62), // surfaces give back their true share of light since round 13, so lamps need less
          baseCol, rough, metal, F0) * msComp;
      }
    }

    // Dual-Zone Tactical LED Weapon Flashlight Optics (hot inner hotspot + soft wide spill + subtle lens ring)
    if (uFlashlightOn == 1) {
      vec3 toF = vWorldPos - uCameraPos;
      float fd = length(toF);
      if (fd > 0.22 && fd < 54.0) {
        vec3 df = toF / fd;
        float cosA = dot(df, normalize(uCameraDir));
        float hotspot = smoothstep(0.935, 0.986, cosA);
        float spill = smoothstep(0.78, 0.945, cosA) * 0.44;
        float ring = exp(-pow((cosA - 0.905) * 48.0, 2.0)) * 0.14;
        float beam = clamp(hotspot * 1.15 + spill + ring, 0.0, 1.35);
        // Real-time Perspective Flashlight Shadow Casting (horror shadows behind crates, pillars & zombies!)
        if (uUseFlashShadow == 1 && vFlashPos.w > 0.15) {
          vec3 fpc = (vFlashPos.xyz / vFlashPos.w) * 0.5 + 0.5;
          if (fpc.x > 0.01 && fpc.x < 0.99 && fpc.y > 0.01 && fpc.y < 0.99 && fpc.z <= 1.0) {
            float fSh = sampleShadowMap4(uFlashShadowMap, fpc, 0.0022, 1.3);
            beam *= (1.0 - fSh * 0.92);
          }
        }
        float att = clamp(1.0 - fd / 54.0, 0.0, 1.0);
        att = att * att / (1.0 + 0.028 * fd * fd);
        vec3 ledCol = mix(vec3(3.6, 3.8, 4.4), vec3(5.6, 5.4, 4.9), hotspot);
        // polish: it reaches the far side of a road at midnight; the gun and hand that carry it stay out of its beam
        att *= mix(0.10, 1.12, smoothstep(0.55, 1.6, fd));
        Lo += evalLight(N, V, -df, ledCol * (beam * att), baseCol, rough, metal, F0);
      }
    }

    // Upgrade #5: True Twin-Beam Automotive Vehicle Headlights anchored to active vehicle bumper!
    if (uHeadlightOn == 1) {
      for (int hi = 0; hi < 2; hi++) {
        float sideSign = (hi == 0) ? -0.68 : 0.68;
        vec3 hOrigin = uVehPos + uVehRight * sideSign;
        vec3 toH = vWorldPos - hOrigin;
        float hd = length(toH);
        if (hd > 0.4 && hd < 68.0) {
          vec3 dh = toH / hd;
          float cosH = dot(dh, uVehDir);
          float core = smoothstep(0.86, 0.975, cosH);
          float wide = smoothstep(0.68, 0.90, cosH) * 0.42;
          float att = clamp(1.0 - hd / 68.0, 0.0, 1.0);
          att = att * att / (1.0 + 0.018 * hd * hd);
          vec3 halCol = vec3(5.2, 4.85, 4.1) * (core + wide) * (att * 0.55);
          Lo += evalLight(N, V, -dh, halCol, baseCol, rough, metal, F0);
        }
      }
    }

    // Upgrade #3 & #4: Hemisphere Sky/Ground IBL + Contact Horizon AO + Sun/Moon Specular Disk Glint
    float hemiT = N.y * 0.5 + 0.5;
    float cavityAO = mix(0.62, 1.0, smoothstep(-0.75, 0.38, N.y));
    float groundContact = mix(0.84, 1.0, smoothstep(0.0, 0.65, abs(Ngeom.y) + 0.25));
    vec3 skyIrr = mix(uHemiGround, uHemiSky, hemiT) * uHemiInt * cavityAO * groundContact;
#ifdef SKYLIGHT
    float slOpen = 1.0, slRefl = 1.0;
    if (slIn > 0.0) {
      // light from the open sky this point can see, light thrown up by the land where the land is lit, and what the walls
      // of a closed-in place pass between themselves
      slOpen = clamp(sl.w * 2.0, 0.0, 1.0); airLit = mix(1.0, 0.2 + 0.8 * slOpen, slIn);
      float up = clamp(sl.w + 0.667 * dot(sl.xyz, N), 0.0, 1.1);
      up = up < 1.0 ? pow(up, 0.52) : up; // light that gets in is passed from wall to wall, so a little goes a long way
      vec3 e = uHemiSky * up + uHemiGround * (0.5 - 0.5 * N.y) * mix(slOpen * slOpen, 1.0, 0.12);
      float nearSun = slSun * smoothstep(0.02, 0.3, slOpen) * (1.0 - slOpen); // a patch of sun on the floor lights the room
      if (uDirCount > 0) e += uDirCol[0] * nearSun * 0.09;
      e *= 1.0 + (1.0 - slOpen) * 0.35;
      e = mix(e, dot(e, vec3(0.3, 0.5, 0.2)) * vec3(1.06, 1.0, 0.9), (1.0 - slOpen) * 0.7); // by the time it has crossed a room, sky light has lost its blue
      e = max(e, (uHemiSky * 0.7 + uHemiGround * 0.3) * uSlK.x * (0.75 + 0.25 * N.y));
      skyIrr = mix(skyIrr, e * uHemiInt * uSlK.y * mix(0.85, 1.0, cavityAO), slIn);
    }
#endif
    float NdotV = max(dot(N, V), 0.0);
    if (foliage) NdotV = max(abs(dot(N, V)), 0.55); // a leaf's bent normal may face away from you; that must not turn it into a mirror of the sky
    vec3 kS = fresnelSchlick(NdotV, F0);
    vec3 kD = (vec3(1.0) - kS) * (1.0 - metal);
    vec3 diffuseIBL = kD * skyIrr * baseCol;

    // Upgrade: Analytical 360-degree HDR Outdoor Environment Reflection Map (deep zenith -> luminous horizon -> dark treeline band -> ground bounce -> sun glint!)
    // Gives guns, optics, vehicles, steel & wet puddles dramatic metallic contrast instead of flat solid grey!
    vec3 R = reflect(-V, N);
    float skyScale = max(0.10, uHemiInt);
    float az = atan(R.z, R.x);
    float treelineH = 0.05 + 0.075 * vNoise2(vec2(az * 4.5, 1.3)) + 0.035 * vNoise2(vec2(az * 13.0, 4.7));
    float aboveTrees = smoothstep(treelineH - 0.05 - rough * 0.22, treelineH + 0.05 + rough * 0.22, R.y);
    vec3 horizonGlow = mix(uHemiSky * 1.55, uFogColor * 1.85 + vec3(0.12, 0.10, 0.08), 0.55) * skyScale;
    // polish 3: a real sky is a softer blue than it was, with clouds in it (gun barrels and struts mirrored a bright blue)
    vec3 zenithSky = uHemiSky * vec3(0.50, 0.62, 0.86) * skyScale; { vec2 cp = R.xz / (max(R.y, 0.0) + 0.35); zenithSky = mix(zenithSky, uHemiSky * vec3(0.92, 0.90, 0.88) * skyScale, smoothstep(0.42, 0.72, vNoise2(cp * 1.7 + 3.0) * 0.65 + vNoise2(cp * 5.1) * 0.35) * 0.7); }
    vec3 skyDome = mix(horizonGlow, zenithSky, pow(clamp(R.y, 0.0, 1.0), 0.55));
    // Dark silhouetted forest/building band right at the horizon creates crisp chrome/steel reflection streaks!
    vec3 darkBand = mix(uHemiGround * 0.42, vec3(0.03, 0.04, 0.05), 0.55) * skyScale;
    vec3 groundBounce = uHemiGround * (0.55 + 0.45 * vNoise2(vec2(az * 3.0, R.y * 4.0))) * skyScale;
    vec3 lowerHalf = mix(groundBounce, darkBand, smoothstep(-0.35, 0.04, R.y));
    vec3 studioRefl = mix(lowerHalf, skyDome, aboveTrees);
#ifdef SKYLIGHT
    if (slIn > 0.0) { // indoors a mirror shows the room, not the sky; the sky only where it can be seen that way
      slRefl = smoothstep(0.0, 0.55, sl.w * 0.4 + dot(sl.xyz, R)); vec3 room = skyIrr * 0.55;
      studioRefl = mix(studioRefl, mix(room, studioRefl, slRefl), slIn);
    }
#endif
    // Crisp high-energy directional sun/moon reflection hotspot on metals & wet glass
    if (uDirCount > 0) {
      float sunDot = max(dot(R, normalize(uDirPos[0])), 0.0);
      float sunSpec = pow(sunDot, mix(140.0, 10.0, rough)) * (1.25 - rough * 0.85) + pow(sunDot, 12.0) * 0.25;
      studioRefl += uDirCol[0] * sunSpec * cloudSh * mix(1.0, slSun, slIn);
    }
    // what a surface mirrors: sharp when polished, a wide blur of its surroundings when rough (worn metal used to go black)
    vec3 blurred = skyIrr * mix(1.0, 0.82, rough);
    vec2 ab; { vec4 q = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a4 = min(q.x * q.x, exp2(-9.28 * NdotV)) * q.x + q.y; ab = vec2(-1.04, 1.04) * a4 + q.zw; }
    vec3 envF = F0 * ab.x + vec3(ab.y);
    vec3 specIBL = mix(blurred, studioRefl, pow(1.0 - rough, 1.2)) * envF * msComp * vPar.z * cavityAO;
    if (foliage) specIBL *= 0.35;
    // Physically grounded grazing rim: crisp metallic gleam, ZERO pale halo on foliage/grass!
    float smoothK = foliage ? 0.0 : pow(1.0 - rough, 2.2);
    float rim = pow(1.0 - NdotV, 3.4) * smoothK * (0.16 + metal * 0.48);
    vec3 rimCol = (horizonGlow * 0.9 + vec3(0.06, 0.08, 0.11)) * rim;
#ifdef SKYLIGHT
    rimCol *= mix(1.0, slRefl, slIn);
#endif

    if (uBody == 3) rimCol += skyIrr * baseCol * pow(1.0 - NdotV, 3.0) * 0.55; // the fuzz of cloth against the light
    vec3 em = uEmissive * uEmissiveInt;
    if (uUseEmissiveMap == 1) em *= texture(uEmissiveMap, vUv).rgb;

    color = diffuseIBL + specIBL + rimCol + Lo + em;
  }

  if (uStabilityOverlay.a > 0.01) {
    float stShade = 0.42 + 0.58 * clamp(dot(normalize(vNormal), normalize(vec3(0.45, 0.82, 0.35))) * 0.5 + 0.5, 0.0, 1.0);
    vec3 stTint = uStabilityOverlay.rgb * (0.26 + 0.44 * stShade);
    float texLum = clamp(dot(baseCol, vec3(0.299, 0.587, 0.114)), 0.25, 1.15);
    color = mix(color, stTint * (0.55 + 0.45 * texLum), uStabilityOverlay.a);
  }

  // Upgrade #1: Height-Layered Volumetric Atmospheric Aerial Perspective + Mie Sun In-Scattering Halo
  if (uUseFog == 1 && uFogDensity > 0.0) {
    vec3 toCam = vWorldPos - uCameraPos;
    float d = length(toCam);
    vec3 fogCol = uFogColor;
    vec3 f3;
    if (uAtmoOn == 1) {
      // Round 8: haze instead of a wall. The air takes a share of the view per metre (about a fifth at 100 m on a
      // clear day, far more in fog), so far land fades gradually, and it fades toward the sky's own colour at the
      // horizon in that direction (the same sky model the dome uses), so hills melt into the sky behind them and
      // nothing turns brighter than the sky. Haze still pools in hollows and in dawn mist (overhaul 2), and the air
      // takes out blue a little faster than red. By the far plane everything has become horizon.
      vec3 vd = toCam / max(d, 1e-3);
      vec3 p = atmoSky(vec3(vd.x, max(vd.y, 0.0), vd.z), uSkySun) * mix(vec3(1.0), uSkyHaze, 0.5);
      float pl = dot(p, vec3(0.2126, 0.7152, 0.0722));
      if (pl > uSkyFogCap) { p *= uSkyFogCap / pl; pl = uSkyFogCap; }
      fogCol = uSkyNight + mix(p, vec3(pl) * 0.62, uSkyCB.x * 0.62) * (1.0 - uSkyCB.y * 0.9);
      float yMid = 0.5 * (vWorldPos.y + uCameraPos.y) - uFogBaseY;
      float hK = exp(-clamp(yMid, -8.0, 60.0) / 12.0);
      float k = uFogDensity * 0.25 * clamp(mix(0.75, 1.1, min(hK, 1.5)) * (1.0 + uMist * min(hK, 1.6) * 1.5), mix(0.6, 0.26, smoothstep(10.0, 55.0, yMid)), 2.6); // thinner looking down from a high roof
      f3 = 1.0 - exp(-k * vec3(0.9, 1.0, 1.12) * d);
      f3 = max(f3, vec3(smoothstep(uFarEnd * 0.7, uFarEnd * 0.97, d)));
    } else {
      float relH = clamp((vWorldPos.y - uCameraPos.y + 3.0) * 0.055, -0.35, 1.25);
      float heightFactor = exp(-max(0.0, relH) * 0.65);
      float effDens = uFogDensity * mix(0.76, 1.22, heightFactor);
      f3 = vec3(1.0 - exp(-effDens * effDens * d * d));
      if (uDirCount > 0 && d > 10.0) {
        vec3 vd = toCam / d;
        float sunCos = max(dot(vd, normalize(uDirPos[0])), 0.0);
        float mie = pow(sunCos, 6.0) * 0.065 + pow(sunCos, 24.0) * 0.14;
        fogCol += min(uDirCol[0], vec3(1.55)) * mie * clamp((d - 10.0) / 72.0, 0.0, 1.0);
      }
    }
    if (uFlashlightOn == 1 && d > 1.5 && d < 32.0) {
      vec3 vd = toCam / d;
      float beamHaze = smoothstep(0.86, 0.985, dot(vd, normalize(uCameraDir))) * (1.0 - d / 32.0);
      color += vec3(0.055, 0.06, 0.07) * beamHaze * clamp(uFogDensity * 28.0, 0.25, 1.0);
    }
    color = mix(color, fogCol * airLit, clamp(f3 * sqrt(airLit), 0.0, 1.0));
  }

  // a sum that came out as no number would be a black dot, and a black square once the later passes have spread it
  if (!all(lessThan(abs(color), vec3(6.0e4)))) color = clamp(vColor, 0.0, 1.0) * 0.12;
  if (uToneMapped == 1) color = aces(color * uExposure);
  if (uToSRGB == 1) color = pow(max(color, vec3(0.0)), vec3(1.0 / 2.2));
  fragColor = vec4(color, alpha);
}
`;

  const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 4) in vec4 skinIndex;
layout(location = 5) in vec4 skinWeight;
layout(location = 6) in vec4 iCol0;
layout(location = 7) in vec4 iCol1;
layout(location = 8) in vec4 iCol2;
layout(location = 9) in vec4 iCol3;

uniform mat4 uModel;
uniform mat4 uLightSpace;
uniform int uInstanced;
uniform int uSkinned;
uniform mat4 uBindMatrix;
uniform mat4 uBindMatrixInv;
uniform highp sampler2D uBoneTex; // every skeleton in view is a row of this picture: a draw only says which row, where it used to send 28 matrices with every single thing drawn
uniform int uBoneRow;
mat4 boneAt(float i) { int k = int(i + 0.5), x = (k % 48) * 4, y = uBoneRow + k / 48; return mat4(texelFetch(uBoneTex, ivec2(x, y), 0), texelFetch(uBoneTex, ivec2(x + 1, y), 0), texelFetch(uBoneTex, ivec2(x + 2, y), 0), texelFetch(uBoneTex, ivec2(x + 3, y), 0)); }

void main() {
  vec3 pos = position;
  if (uSkinned == 1) {
    mat4 skinMat =
      skinWeight.x * boneAt(skinIndex.x) + skinWeight.y * boneAt(skinIndex.y) + skinWeight.z * boneAt(skinIndex.z) + skinWeight.w * boneAt(skinIndex.w);
    pos = (uBindMatrixInv * (skinMat * (uBindMatrix * vec4(pos, 1.0)))).xyz;
  }
  mat4 modelMat = uInstanced == 1 ? (uModel * mat4(iCol0, iCol1, iCol2, iCol3)) : uModel;
  gl_Position = uLightSpace * modelMat * vec4(pos, 1.0);
}
`;

  // the joined blocks' depth alone, before anything is painted: what a near wall hides is then never painted at all
  const PRE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
uniform mat4 uModel;
uniform mat4 uViewProj;
invariant gl_Position;
void main() { vec4 wp = uModel * vec4(position, 1.0); gl_Position = uViewProj * wp; }
`;
  const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}
`;
  // leaves, fences and other cut-out pictures cast the shadow of what is painted, not of the whole card
  const SHADOW_CUT_VS = SHADOW_VS.replace('uniform mat4 uModel;', 'layout(location = 2) in vec2 uv;\nuniform vec2 uUvRepeat;\nout vec2 vUv;\nuniform mat4 uModel;').replace('vec3 pos = position;', 'vec3 pos = position; vUv = uv * uUvRepeat;');
  const SHADOW_CUT_FS = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uMap; uniform float uCut;
void main() { if (textureLod(uMap, vUv, 1.0).a < uCut) discard; }
`;

  const SPRITE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
layout(location = 2) in vec2 uv;
uniform mat4 uView;
uniform mat4 uProj;
uniform vec3 uWorldPos;
uniform vec2 uScale;
uniform float uRot;
out vec2 vUv;
void main() {
  vec4 mv = uView * vec4(uWorldPos, 1.0);
  float c = cos(uRot), s = sin(uRot);
  vec2 p = position.xy * uScale;
  mv.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  vUv = uv;
  gl_Position = uProj * mv;
}
`;

  const SPRITE_FS = `#version 300 es
precision highp float;
uniform int uUseMap;
uniform sampler2D uMap;
uniform vec3 uColor;
uniform float uOpacity;
uniform int uToneMapped;
uniform int uToSRGB;
uniform float uExposure;
in vec2 vUv;
out vec4 fragColor;
${ACES}void main() {
  vec4 t = uUseMap == 1 ? texture(uMap, vUv) : vec4(1.0);
  vec3 col = t.rgb * uColor;
  float a = t.a * uOpacity;
  if (a < 0.004) discard;
  if (uToneMapped == 1) col = aces(col * uExposure);
  if (uToSRGB == 1) col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  fragColor = vec4(col, a);
}
`;

  const byOrd = (a, b) => a._ord - b._ord;
  const NONE = new Float32Array(0);
  // a value the shader already has is not sent again (each of these is set nowhere else)
  const i1 = (gl, l, v) => { if (l && l.v0 !== v) { l.v0 = v; gl.uniform1i(l, v); } }, f1 = (gl, l, v) => { if (l && l.v0 !== v) { l.v0 = v; gl.uniform1f(l, v); } };
  const f2 = (gl, l, a, b) => { if (l && (l.v0 !== a || l.v1 !== b)) { l.v0 = a; l.v1 = b; gl.uniform2f(l, a, b); } };
  const f3 = (gl, l, a, b, c) => { if (l && (l.v0 !== a || l.v1 !== b || l.v2 !== c)) { l.v0 = a; l.v1 = b; l.v2 = c; gl.uniform3f(l, a, b, c); } };
  const f4 = (gl, l, a, b, c, d) => { if (l && (l.v0 !== a || l.v1 !== b || l.v2 !== c || l.v3 !== d)) { l.v0 = a; l.v1 = b; l.v2 = c; l.v3 = d; gl.uniform4f(l, a, b, c, d); } };
  const ONE = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  class WebGLRenderer {
    constructor(opts = {}) {
      this.domElement = opts.canvas || document.createElement('canvas');
      const gl = this.domElement.getContext('webgl2', {
        alpha: !!opts.alpha,
        antialias: !!opts.antialias,
        depth: true,
        stencil: !!opts.stencil,
        powerPreference: opts.powerPreference || 'high-performance',
        preserveDrawingBuffer: !!opts.preserveDrawingBuffer,
      });
      if (!gl) throw new Error('WebGL2 context unavailable.');
      this.gl = gl;
      this._alpha = !!opts.alpha;
      this._pixelRatio = 1;
      this._width = 300;
      this._height = 150;
      this._target = null;
      this.autoClear = true;
      this.outputEncoding = sRGBEncoding;
      this.toneMapping = ACESFilmicToneMapping;
      this.toneMappingExposure = 1.0;
      this.shadowMap = { enabled: false, type: PCFSoftShadowMap };
      this._flashlightOn = false;
      this._wetness = 0;

      this._anisoExt = gl.getExtension('EXT_texture_filter_anisotropic');
      this._maxAniso = this._anisoExt ? Math.min(8, gl.getParameter(this._anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
      this.capabilities = { getMaxAnisotropy: () => this._maxAniso };
      // round 13: can the picture be kept as light (16-bit floats) until the last step?
      this.canHdr = !!(gl.RGBA16F && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')));

      // Round 8: the haze uses the sky model from atmo.js (loaded after this file, before the renderer is made)
      const atmoGLSL = (typeof Z !== 'undefined' && Z.Atmo && Z.Atmo.GLSL) || 'vec3 atmoSky(vec3 v, vec3 s){ return vec3(0.0); }\n';
      this._pbrProg = this._compile(PBR_VS, PBR_FS.replace('//@ATMO', atmoGLSL).replace('//@SKYLIGHT', (Z.SkyLight && Z.SkyLight.GLSL) || 'uniform int uSlOn;'), 'PBR');
      this._shProg = this._compile(SHADOW_VS, SHADOW_FS, 'Shadow');
      this._shCut = this._compile(SHADOW_CUT_VS, SHADOW_CUT_FS, 'ShadowCut');
      this._preProg = this._compile(PRE_VS, SHADOW_FS, 'Depth'); this.prePass = true; this._multi = gl.getExtension('WEBGL_multi_draw'); if (this._multi && !this._multi.multiDrawElementsWEBGL) this._multi = null; this._msC = new Int32Array(4096); this._msO = new Int32Array(4096); this._msN = 0; this._slabMain = []; this._sgen = 0;
      this._sprProg = this._compile(SPRITE_VS, SPRITE_FS, 'Sprite');
      this._customProgs = new WeakMap(); this._bySrc = new Map();
      this._geoCache = new WeakMap();
      // GPU memory safety net (crash fix): every geometry's buffers are listed here with when they were last drawn.
      // Buffers of a geometry that has not been drawn for GEO_IDLE_MS are given back to the GPU; if it is drawn
      // again it is simply uploaded again from its own arrays. This catches meshes that were taken out of the scene
      // without being disposed, which otherwise kept their GPU buffers until the browser ran out of video memory.
      this._geoLive = new Set();
      this._now = 0;
      this._gcAt = 0;
      this.GEO_IDLE_MS = 120000;
      this.gpuFreed = 0;
      this.gl.vertexAttrib1f(11, -10000); // swayH when a mesh has none
      this._instBufCache = new WeakMap();
      this._shadowFbo = null;
      this._shadowTex = null;
      this._shadowSize = 0;
      this._shadowFboFar = null;
      this._shadowTexFar = null;
      this._shadowSizeFar = 0;
      this._farShadowCam = new S.OrthographicCamera(-92, 92, 92, -92, 1, 260);
      this._farShadowTick = 0;
      this._farShadowLastPos = new M.Vector3(1e9, 0, 1e9);
      this._flashFbo = null;
      this._flashTex = null;
      this._flashCam = new S.PerspectiveCamera(58, 1, 0.28, 46);
      this._flashSpace = new M.Matrix4();
      this._pomEnabled = true;
      this._csmEnabled = true;
      this._flashShadowEnabled = true;

      this._whiteTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this._whiteTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

      this._m4A = new M.Matrix4();
      this._vp = new M.Matrix4();
      this._m3 = new M.Matrix3();
      this._zero = new M.Vector3(); this._v3A = new M.Vector3();
      this._v3B = new M.Vector3();
      this._v3C = new M.Vector3();
      this._camPos = new M.Vector3();
      this.smallCull = 0.004; // cull meshes whose radius is under this fraction of their distance (0 turns it off)
      this._camDir = new M.Vector3();
      this._opaque = [];
      this._transparent = [];
      this._castersNear = [];
      this._castersFar = [];
      this._castersFlash = [];
      this._dirLights = [];
      this._ptLights = [];
      this._glState = { depthTest: -1, depthWrite: -1, cull: -1, blend: -1, poly: -1 };
      this._planes = new Float32Array(24); // 6 frustum planes (nx,ny,nz,d)
      this._dirPosBuf = new Float32Array(6);
      this._dirColBuf = new Float32Array(6);
      this._ptPosBuf = new Float32Array(96);
      this._ptColBuf = new Float32Array(96);
      this._ptScore = [];
      this._lightSpace = new M.Matrix4();
      this._lightSpaceFar = new M.Matrix4();
      this.info = { render: { calls: 0, culled: 0 } };
    }

    setPixelRatio(pr) { this._pixelRatio = pr || 1; }
    getPixelRatio() { return this._pixelRatio; }
    setSize(w, h, updateStyle = true) {
      this._width = Math.max(1, w | 0);
      this._height = Math.max(1, h | 0);
      const pw = Math.max(1, Math.round(this._width * this._pixelRatio));
      const ph = Math.max(1, Math.round(this._height * this._pixelRatio));
      const cv = this.domElement; if (cv.width !== pw) cv.width = pw; if (cv.height !== ph) cv.height = ph; // (setting even the same size again would wipe the picture)
      if (updateStyle) {
        this.domElement.style.width = this._width + 'px';
        this.domElement.style.height = this._height + 'px';
      }
    }
    getSize(out) { return out.set(this._width, this._height); }

    setRenderTarget(rt) {
      this._hdrOut = !!(rt && rt.hdr && this.canHdr); // drawing light, not screen colours
      this._target = rt || null;
      const gl = this.gl;
      if (rt && rt._noDepth) { // the same picture without its depth attached, for passes that read that depth
        const e = this._getRT(rt); if (!e.flat) { e.flat = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, e.flat); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, e.tex, 0); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, e.flat); gl.viewport(0, 0, rt.width, rt.height); return;
      }
      if (!rt) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, this.domElement.width, this.domElement.height);
      } else {
        const entry = this._getRT(rt);
        gl.bindFramebuffer(gl.FRAMEBUFFER, entry.fbo);
        gl.viewport(0, 0, rt.width, rt.height);
      }
    }

    clear(color = true, depth = true) {
      const gl = this.gl;
      let mask = 0;
      if (color) { gl.clearColor(0, 0, 0, this._alpha ? 0 : 1); mask |= gl.COLOR_BUFFER_BIT; }
      if (depth) { gl.depthMask(true); mask |= gl.DEPTH_BUFFER_BIT; }
      if (mask) gl.clear(mask);
    }

    _extractFrustum(vp) {
      const m = vp.elements, p = this._planes;
      const setP = (i, a, b, c, d) => {
        const l = Math.hypot(a, b, c) || 1;
        p[i] = a / l; p[i + 1] = b / l; p[i + 2] = c / l; p[i + 3] = d / l;
      };
      setP(0,  m[3] + m[0], m[7] + m[4], m[11] + m[8],  m[15] + m[12]);
      setP(4,  m[3] - m[0], m[7] - m[4], m[11] - m[8],  m[15] - m[12]);
      setP(8,  m[3] + m[1], m[7] + m[5], m[11] + m[9],  m[15] + m[13]);
      setP(12, m[3] - m[1], m[7] - m[5], m[11] - m[9],  m[15] - m[13]);
      setP(16, m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]);
      setP(20, m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);
    }

    // world-space bounding radius of a mesh (geometry sphere times its largest scale)
    _worldRadius(obj) {
      if (obj._fix && obj.geometry && !obj.isInstancedMesh) { if (!obj._at) Z.Batch.at(obj); if (obj._at) return obj._at[3]; }
      const geo = obj.geometry; if (!geo) return Infinity;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const bs = geo.boundingSphere; if (!bs || !isFinite(bs.radius)) return Infinity;
      const e = obj.matrixWorld.elements;
      return bs.radius * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
    }

    // Of everything near that casts, what throws its shadow (its sphere swept along the light) into the picture. The near
    // map is drawn afresh for every picture, so what falls behind you never has to be in it.
    _fallIn(list, from, to, le) {
      const out = this._casts || (this._casts = []); out.length = 0; const p = this._planes, k = Math.hypot(le[0], le[4], le[8]), LONG = 70;
      let sx = to.x - from.x, sy = to.y - from.y, sz = to.z - from.z; const l = Math.hypot(sx, sy, sz) || 1; sx = sx / l * LONG; sy = sy / l * LONG; sz = sz / l * LONG;
      for (let n = 0; n < list.length; n++) {
        const o = list[n]; if (o.isInstancedMesh || o.frustumCulled === false || this.allShadows) { out.push(o); continue; }
        let x, y, z, r; const A = o._fix && !o.isSkinnedMesh ? o._at : null;
        if (A) { x = A[0]; y = A[1]; z = A[2]; r = A[3]; }
        else { r = this._worldRadius(o); if (!isFinite(r)) { out.push(o); continue; } const b = o.geometry.boundingSphere.center, e = o.matrixWorld.elements; x = e[0] * b.x + e[4] * b.y + e[8] * b.z + e[12]; y = e[1] * b.x + e[5] * b.y + e[9] * b.z + e[13]; z = e[2] * b.x + e[6] * b.y + e[10] * b.z + e[14]; if (o.isSkinnedMesh) r = r * 1.5 + 0.6; }
        r += 0.3; const m = 1 + r * k; if (Math.abs(le[0] * x + le[4] * y + le[8] * z + le[12]) > m || Math.abs(le[1] * x + le[5] * y + le[9] * z + le[13]) > m) continue;
        let seen = true; for (let i = 0; i < 24; i += 4) if (p[i] * x + p[i + 1] * y + p[i + 2] * z + p[i + 3] + Math.max(0, p[i] * sx + p[i + 1] * sy + p[i + 2] * sz) < -r) { seen = false; break; }
        if (seen) out.push(o);
      }
      return out;
    }

    _inFrustum(obj) {
      if (obj.frustumCulled === false || obj.isInstancedMesh) return true;
      if (obj._fix && !obj.isSkinnedMesh && (obj._at || (obj.geometry && obj.geometry.attributes.position && (Z.Batch.at(obj), obj._at)))) { // it never moves: where it is was worked out once (batch.js)
        const A = obj._at, x = A[0], y = A[1], z = A[2], r = A[3], q = this._planes, cp = this._camPos;
        if (this.smallCull > 0) { const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z; if (r * r < this.smallCull * this.smallCull * (dx * dx + dy * dy + dz * dz)) return false; }
        for (let i = 0; i < 24; i += 4) if (q[i] * x + q[i + 1] * y + q[i + 2] * z + q[i + 3] < -r) return false;
        return true;
      }
      const geo = obj.geometry;
      if (!geo) return true;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const bs = geo.boundingSphere;
      if (!bs || !isFinite(bs.radius)) return true;
      const c = this._v3C.copy(bs.center).applyMatrix4(obj.matrixWorld);
      const e = obj.matrixWorld.elements;
      const sx = Math.hypot(e[0], e[1], e[2]);
      const sy = Math.hypot(e[4], e[5], e[6]);
      const sz = Math.hypot(e[8], e[9], e[10]);
      let r = bs.radius * Math.max(sx, sy, sz);
      if (obj.isSkinnedMesh) r = r * 1.5 + 0.6; // the bind-pose sphere doesn't follow the pose: leave room for limbs and lunges
      else if (this.smallCull > 0) { // skip things too small to see from here (under about 8 px across at 1080p)
        const cp = this._camPos, dx = c.x - cp.x, dy = c.y - cp.y, dz = c.z - cp.z;
        if (r * r < this.smallCull * this.smallCull * (dx * dx + dy * dy + dz * dz)) return false;
      }
      const p = this._planes;
      for (let i = 0; i < 24; i += 4) {
        if (p[i] * c.x + p[i + 1] * c.y + p[i + 2] * c.z + p[i + 3] < -r) return false;
      }
      return true;
    }

    _compile(vsSrc, fsSrc, label) {
      const gl = this.gl;
      const comp = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          const log = gl.getShaderInfoLog(sh);
          gl.deleteShader(sh);
          throw new Error(`WebGL2 Shader (${label}) compile error: ${log}\n${src}`);
        }
        return sh;
      };
      const vs = comp(gl.VERTEX_SHADER, vsSrc);
      const fs = comp(gl.FRAGMENT_SHADER, fsSrc);
      const p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs); gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(p);
        gl.deleteProgram(p);
        throw new Error(`WebGL2 Program (${label}) link error: ${log}`);
      }
      const u = {};
      const nU = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < nU; i++) {
        const info = gl.getActiveUniform(p, i);
        if (!info) continue;
        const base = info.name.replace(/\[0\]$/, '');
        u[info.name] = gl.getUniformLocation(p, info.name);
        u[base] = u[info.name];
      }
      const a = {};
      const nA = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
      for (let i = 0; i < nA; i++) {
        const info = gl.getActiveAttrib(p, i);
        if (info) a[info.name] = gl.getAttribLocation(p, info.name);
      }
      return { p, u, a };
    }

    _getCustomProg(mat) {
      let prog = this._customProgs.get(mat);
      if (prog) return prog;
      let defs = '';
      if (mat.defines) for (const k of Object.keys(mat.defines)) defs += `#define ${k} ${mat.defines[k]}\n`;
      let vs = mat.vertexShader || '';
      let fs = mat.fragmentShader || '';
      // round 13: a shader marked `light` (sky, water, sparks, rain) gives light; drawn straight to a screen picture
      // (a scope's view, or no 16-bit targets) the film curve is put on the end of it here
      if (mat.light) fs = fs.replace(/void\s+main\s*\(/, 'void sceneMain(') + '\nuniform float uOutExp;\n' + ACES + 'void main(){ sceneMain(); if (uOutExp > 0.0) gl_FragColor.rgb = pow(max(aces(gl_FragColor.rgb * uOutExp), vec3(0.0)), vec3(1.0 / 2.2)); }\n';
      if (!mat.isRawShaderMaterial) {
        const vsHeader =
          'precision highp float;\n' + defs +
          'uniform mat4 modelMatrix;\nuniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\n' +
          'uniform mat4 viewMatrix;\nuniform mat3 normalMatrix;\nuniform vec3 cameraPosition;\n' +
          'attribute vec3 position;\nattribute vec3 normal;\nattribute vec2 uv;\n';
        const fsHeader = 'precision highp float;\n' + defs + 'uniform mat4 viewMatrix;\nuniform vec3 cameraPosition;\n';
        vs = vsHeader + vs;
        fs = fsHeader + fs;
      } else if (defs) {
        vs = defs + vs;
        fs = defs + fs;
      }
      const src = vs + '\u0000' + fs; prog = this._bySrc.get(src); // materials with the same shader share it: a new one never stops the game to compile
      if (!prog) { prog = this._compile(vs, fs, mat.type || 'CustomShader'); if (Z.Perf) Z.Perf.note('new shader'); this._bySrc.set(src, prog); }
      this._customProgs.set(mat, prog);
      return prog;
    }

    _getRT(rt) {
      let e = rt._fboMap.get(this.gl);
      if (e) return e;
      const gl = this.gl;
      const fbo = gl.createFramebuffer();
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (rt.hdr && this.canHdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, rt.width, rt.height, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, rt.width, rt.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      let rb = null, dTex = null;
      if (rt.depthBuffer) {
        if (rt.depthTexture) {
          dTex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, dTex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, rt.width, rt.height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, dTex, 0);
          rt.depthTexture._glMap.set(this.gl, dTex);
        } else {
          rb = gl.createRenderbuffer();
          gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
          gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, rt.width, rt.height);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      e = { fbo, tex, rb, dTex };
      rt._fboMap.set(this.gl, e);
      if (rt._fboRefs) rt._fboRefs.push([this.gl, e]);
      rt.texture._glMap.set(this.gl, tex);
      return e;
    }

    _getTex(texObj) {
      if (!texObj) return this._whiteTex;
      const gl = this.gl;
      let glTex = texObj._glMap.get(gl);
      if (texObj._isRT) return glTex || this._whiteTex;
      if (!glTex) {
        glTex = gl.createTexture();
        texObj._glMap.set(gl, glTex);
        if (texObj._glRefs) texObj._glRefs.push([gl, glTex]);
        texObj.needsUpdate = true;
      }
      if (texObj.needsUpdate && texObj.image) {
        texObj.needsUpdate = false;
        gl.bindTexture(gl.TEXTURE_2D, glTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, texObj.flipY ? 1 : 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texObj.image);
        const w = texObj.image.width || 1, h = texObj.image.height || 1;
        const isPow2 = (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
        const wrapS = texObj.wrapS === RepeatWrapping ? gl.REPEAT : gl.CLAMP_TO_EDGE;
        const wrapT = texObj.wrapT === RepeatWrapping ? gl.REPEAT : gl.CLAMP_TO_EDGE;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT);
        if (texObj.generateMipmaps && isPow2) {
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        } else {
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        // Upgrade #6: Automatic 8x Hardware Anisotropic Filtering on all mipmapped PBR maps (crisp grazing roads & masonry!)
        if (this._anisoExt && (texObj.anisotropy > 1 || (texObj.generateMipmaps && isPow2))) {
          const wantA = Math.max(texObj.anisotropy || 1, (texObj.generateMipmaps && isPow2) ? 8 : 1);
          gl.texParameterf(gl.TEXTURE_2D, this._anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this._maxAniso, wantA));
        }
      }
      return glTex;
    }

    // round 13: the ground's four kinds as one stack of pictures, and the map of what grows where (turf.js)
    _bindGround(pr) {
      const gl = this.gl, F = Z.Turf, T = Z.World && Z.World.T;
      gl.uniform1i(pr.u.uField, 12); gl.uniform1i(pr.u.uLayC, 13); gl.uniform1i(pr.u.uLayN, 14);
      const keys = ['gTurf', 'gLitter', 'gDirt', 'gMoss'];
      if (!this._lay) {
        const mk = (n, key) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); return t; };
        this._lay = [mk(), mk()]; const one = new Uint8Array(16).fill(128);
        for (const t of this._lay) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, 1, 1, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, one); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
      }
      if (!this._layOk && F && T && this === (Z.Game && Z.Game.renderer) && keys.every(k => T[k] && T[k].image && T[k].image.width === 1024 && T[k + 'N'])) {
        [0, 1].forEach((i) => {
          gl.activeTexture(gl.TEXTURE13 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this._lay[i]); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
          gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA, 1024, 1024, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          keys.forEach((k, l) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, l, 1024, 1024, 1, gl.RGBA, gl.UNSIGNED_BYTE, T[k + (i ? 'N' : '')].image));
          gl.generateMipmap(gl.TEXTURE_2D_ARRAY); const P = gl.texParameteri.bind(gl, gl.TEXTURE_2D_ARRAY); P(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); P(gl.TEXTURE_MAG_FILTER, gl.LINEAR); P(gl.TEXTURE_WRAP_S, gl.REPEAT); P(gl.TEXTURE_WRAP_T, gl.REPEAT);
          if (this._anisoExt) gl.texParameterf(gl.TEXTURE_2D_ARRAY, this._anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(this._maxAniso, 8));
        });
        this._layOk = gl.getError() === gl.NO_ERROR;
      }
      gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this._lay[0]); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this._lay[1]);
      gl.activeTexture(gl.TEXTURE12); if (F && this._layOk) { gl.bindTexture(gl.TEXTURE_2D, F.texture(gl)); gl.uniform4fv(pr.u.uPush, F.push); const g = F.gains(); gl.uniform3fv(pr.u.uLayG, g.lay); gl.uniform3fv(pr.u.uRockG, g.rock); gl.uniform3fv(pr.u.uTurfCol, g.turf); } else gl.bindTexture(gl.TEXTURE_2D, this._whiteTex);
    }

    // give back the GPU buffers of geometries that have not been drawn for a while (see _geoLive)
    _sweepGeo() {
      const gl = this.gl, cut = this._now - this.GEO_IDLE_MS;
      for (const rec of this._geoLive) {
        if (rec.used > cut || rec.keep) continue;
        if (rec.vao) gl.deleteVertexArray(rec.vao);
        for (const k in rec.bufs) gl.deleteBuffer(rec.bufs[k]);
        if (rec.idxBuf) gl.deleteBuffer(rec.idxBuf);
        rec.vao = null; rec.bufs = {}; rec.idxBuf = null; rec.ver = {}; rec.freed = true;
        this._geoLive.delete(rec);
        this.gpuFreed++;
      }
    }
    _touchGeo(root) {
      const now = this._now, cache = this._geoCache;
      root.traverse((o) => { if (o.geometry) { const rec = cache.get(o.geometry); if (rec && !rec.freed) rec.used = now; } });
    }
    gpuStats() { return { geometries: this._geoLive.size, freed: this.gpuFreed }; }

    // sends a big shape to the card a list at a time, one step each time it is called on
    *upload(geo) {
      this._now = this._now || performance.now(); const A = geo.attributes, names = Object.keys(A), whole = {}; for (const n of names) whole[n] = A[n];
      const gl = this.gl; for (const n of names) { for (const k of names) if (k !== n) delete A[k]; A[n] = whole[n]; const ix = geo.index, og = geo.onlyGpu; geo.index = null; geo.onlyGpu = false; this._getGeo(geo); geo.index = ix; geo.onlyGpu = og; for (const k of names) A[k] = whole[k]; yield; }
      gl.bindVertexArray(null); this._getGeo(geo);
    }

    _getGeo(geo) {
      const gl = this.gl;
      let rec = this._geoCache.get(geo);
      if (!rec) {
        rec = { bufs: {}, idxBuf: null, idxType: gl.UNSIGNED_SHORT, idxCount: 0, ver: {}, vao: null, used: 0, freed: false };
        this._geoCache.set(geo, rec);
        this._geoLive.add(rec);
        // Free this record's GPU objects once. The listener removes itself, so a geometry that is
        // disposed twice, or drawn again after a dispose, never deletes the same buffer twice.
        const onDispose = () => {
          if (geo.removeEventListener) geo.removeEventListener('dispose', onDispose);
          if (rec.vao) gl.deleteVertexArray(rec.vao);
          for (const k in rec.bufs) gl.deleteBuffer(rec.bufs[k]);
          if (rec.idxBuf) gl.deleteBuffer(rec.idxBuf);
          rec.vao = null; rec.bufs = {}; rec.idxBuf = null;
          this._geoLive.delete(rec);
          if (this._geoCache.get(geo) === rec) this._geoCache.delete(geo);
        };
        geo.addEventListener && geo.addEventListener('dispose', onDispose);
      } else if (rec.freed) {
        // its buffers were given back while it was out of use: upload it again
        rec.freed = false; rec.bufs = {}; rec.ver = {}; rec.idxBuf = null; rec.vao = null;
        this._geoLive.add(rec);
      }
      rec.used = this._now;
      let dirty = false;
      let unboundVao = false;
      const unbindVaoOnce = () => { if (!unboundVao) { gl.bindVertexArray(null); unboundVao = true; } };
      for (const name in geo.attributes) {
        const attr = geo.attributes[name];
        if (!attr || !attr.array) continue;
        let buf = rec.bufs[name];
        if (!buf) { buf = gl.createBuffer(); rec.bufs[name] = buf; rec.ver[name] = -1; dirty = true; }
        if (rec.ver[name] !== attr.version) {
          rec.ver[name] = attr.version; const T = attr.array; (rec.fmt || (rec.fmt = {}))[name] = [T instanceof Int16Array ? gl.SHORT : T instanceof Uint16Array ? gl.UNSIGNED_SHORT : T instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.FLOAT, attr.itemSize, !!attr.normalized];
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          if (attr.parts && attr.sent === T.length) { const sz = T.BYTES_PER_ELEMENT; for (const [s, n] of attr.parts) gl.bufferSubData(gl.ARRAY_BUFFER, s * sz, T, s, n); attr.parts.length = 0; continue; } if (attr.parts) { attr.parts.length = 0; attr.sent = T.length; } // only what changed (debris.js)
          gl.bufferData(gl.ARRAY_BUFFER, attr.array, attr.usage === DynamicDrawUsage ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
        }
      }
      if (geo.index) {
        if (!rec.idxBuf) { rec.idxBuf = gl.createBuffer(); rec.ver.__idx = -1; dirty = true; }
        if (rec.ver.__idx !== geo.index.version) {
          unbindVaoOnce();
          rec.ver.__idx = geo.index.version;
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rec.idxBuf);
          const parts = geo.index.parts; if (parts && rec.idxCount) { const a = geo.index.array, sz = a.BYTES_PER_ELEMENT; for (const [s, n] of parts) gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, s * sz, a, s, n); parts.length = 0; } // a few pieces cut out (batch.js)
          else gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.index.array, gl.STATIC_DRAW);
          rec.idxType = geo.index.array instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
          rec.idxCount = geo.index.count;
        }
      }
      if (!rec.vao || dirty) {
        if (!rec.vao) rec.vao = gl.createVertexArray();
        gl.bindVertexArray(rec.vao);
        this._attrs(rec); rec.gen = (rec.gen || 0) + 1;
        gl.bindVertexArray(null);
        if (geo.onlyGpu) { rec.keep = true; for (const k in geo.attributes) geo.attributes[k].array = NONE; } // a joined mesh: the card has its corners now, the parts it was made of still have theirs
      }
      return rec;
    }

    // where a vertex array finds each of a shape's numbers
    _attrs(rec) {
      const gl = this.gl;
      const setA = (loc, name, size, def) => {
        if (rec.bufs[name]) {
          gl.bindBuffer(gl.ARRAY_BUFFER, rec.bufs[name]);
          gl.enableVertexAttribArray(loc);
          const f = rec.fmt && rec.fmt[name]; if (f && f[0] !== gl.FLOAT) gl.vertexAttribPointer(loc, f[1], f[0], f[2], 0, 0); else gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
        } else {
          gl.disableVertexAttribArray(loc);
          if (def === 3) gl.vertexAttrib3f(loc, 0, 1, 0);
          else if (def === 2) gl.vertexAttrib2f(loc, 0, 0);
        }
      };
      setA(0, 'position', 3, 0); if (rec.bufs.aPar) setA(13, 'aPar', 4, 0);
      setA(1, 'normal', 3, 3);
      setA(2, 'uv', 2, 2);
      setA(3, 'color', 3, 0);
      setA(4, 'skinIndex', 4, 0);
      setA(5, 'skinWeight', 4, 0); if (rec.bufs.skinIndex && !rec.bufs.skinWeight) gl.vertexAttrib4f(5, 1, 0, 0, 0); // (one bone and no weights: rubble)
      // swayH: the height a leaf had in its own tree, kept when trees are baked into one chunk mesh. Without it the
      // shader reads the constant -10000 and uses the vertex's own height, as before.
      if (rec.bufs.aBody) setA(12, 'aBody', 3, 0); else { gl.disableVertexAttribArray(12); gl.vertexAttrib3f(12, 0, 0, 0); }
      if (rec.bufs.swayH) setA(11, 'swayH', 1, 0); else { gl.disableVertexAttribArray(11); gl.vertexAttrib1f(11, -10000); }
      if (rec.idxBuf) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rec.idxBuf);
    }

    _ensureShadowMap(size) {
      const gl = this.gl;
      const mkDepth = (sz) => {
        const fbo = gl.createFramebuffer(), tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, sz, sz, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
        gl.drawBuffers([gl.NONE]);
        gl.readBuffer(gl.NONE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return { fbo, tex };
      };
      if (this._shadowSize !== size || !this._shadowFbo) {
        if (this._shadowFbo) gl.deleteFramebuffer(this._shadowFbo);
        if (this._shadowTex) gl.deleteTexture(this._shadowTex);
        this._shadowSize = size;
        const near = mkDepth(size);
        this._shadowFbo = near.fbo; this._shadowTex = near.tex;
      }
      const farSz = Math.min(1024, Math.max(512, (size * 0.75) | 0));
      if (this._shadowSizeFar !== farSz || !this._shadowFboFar) {
        if (this._shadowFboFar) gl.deleteFramebuffer(this._shadowFboFar);
        if (this._shadowTexFar) gl.deleteTexture(this._shadowTexFar);
        this._shadowSizeFar = farSz;
        const far = mkDepth(farSz);
        this._shadowFboFar = far.fbo; this._shadowTexFar = far.tex;
      }
      if (!this._flashFbo) {
        const fl = mkDepth(512);
        this._flashFbo = fl.fbo; this._flashTex = fl.tex;
      }
    }

    // a crowd of the same thing has a vertex array of its own, set up once; true when each has its own colour
    _bindInstanced(obj, geo) {
      const gl = this.gl;
      let rec = this._instBufCache.get(obj);
      if (!rec) {
        rec = { matBuf: gl.createBuffer(), colBuf: null, mVer: -1, cVer: -1, vao: null, of: null, gen: 0, hasC: false };
        this._instBufCache.set(obj, rec);
        const onDispose = () => {
          if (obj.removeEventListener) obj.removeEventListener('dispose', onDispose);
          if (rec.matBuf) { gl.deleteBuffer(rec.matBuf); rec.matBuf = null; }
          if (rec.colBuf) { gl.deleteBuffer(rec.colBuf); rec.colBuf = null; }
          if (rec.vao) { gl.deleteVertexArray(rec.vao); rec.vao = null; }
          if (this._instBufCache.get(obj) === rec) this._instBufCache.delete(obj);
        };
        obj.addEventListener && obj.addEventListener('dispose', onDispose);
      }
      if (rec.mVer !== obj.instanceMatrix.version) {
        rec.mVer = obj.instanceMatrix.version;
        gl.bindBuffer(gl.ARRAY_BUFFER, rec.matBuf); gl.bufferData(gl.ARRAY_BUFFER, obj.instanceMatrix.array, gl.DYNAMIC_DRAW);
      }
      const hasC = !!(obj.instanceColor && obj.instanceColor.array);
      if (hasC && rec.cVer !== obj.instanceColor.version) {
        if (!rec.colBuf) rec.colBuf = gl.createBuffer();
        rec.cVer = obj.instanceColor.version;
        gl.bindBuffer(gl.ARRAY_BUFFER, rec.colBuf); gl.bufferData(gl.ARRAY_BUFFER, obj.instanceColor.array, gl.DYNAMIC_DRAW);
      }
      if (!rec.vao || rec.of !== geo || rec.gen !== geo.gen || rec.hasC !== hasC) {
        if (rec.vao) gl.deleteVertexArray(rec.vao); rec.vao = gl.createVertexArray(); rec.of = geo; rec.gen = geo.gen; rec.hasC = hasC;
        gl.bindVertexArray(rec.vao); this._attrs(geo);
        gl.bindBuffer(gl.ARRAY_BUFFER, rec.matBuf);
        for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(6 + i); gl.vertexAttribPointer(6 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(6 + i, 1); }
        if (hasC) { gl.bindBuffer(gl.ARRAY_BUFFER, rec.colBuf); gl.enableVertexAttribArray(10); gl.vertexAttribPointer(10, 3, gl.FLOAT, false, 12, 0); gl.vertexAttribDivisor(10, 1); }
      } else gl.bindVertexArray(rec.vao);
      return hasC;
    }

    // never ask the GPU for more instances than the buffers hold (a browser drops the whole draw if we do)
    _instCount(obj) {
      let n = Math.min(obj.count, obj.instanceMatrix.array.length / 16);
      if (obj.instanceColor && obj.instanceColor.array) n = Math.min(n, obj.instanceColor.array.length / 3);
      return n | 0;
    }

    _applyState(mat) {
      const gl = this.gl, st = this._glState;
      const dt = mat.depthTest === false ? 0 : 1;
      if (st.depthTest !== dt) { st.depthTest = dt; if (dt) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); } else gl.disable(gl.DEPTH_TEST); }
      const dw = mat.depthWrite !== false ? 1 : 0;
      if (st.depthWrite !== dw) { st.depthWrite = dw; gl.depthMask(!!dw); }
      const cm = mat.side === DoubleSide ? 0 : mat.side === BackSide ? 2 : 1;
      if (st.cull !== cm) {
        st.cull = cm;
        if (cm === 0) gl.disable(gl.CULL_FACE);
        else { gl.enable(gl.CULL_FACE); gl.cullFace(cm === 2 ? gl.FRONT : gl.BACK); }
      }
      const bm = (mat.transparent || mat.blending === AdditiveBlending) ? (mat.blending === AdditiveBlending ? 2 : mat.blending === 4 ? 3 : 1) : 0; // 4: darken what is there (dst x src)
      if (st.blend !== bm) {
        st.blend = bm;
        if (bm === 0) gl.disable(gl.BLEND);
        else if (bm === 3) { gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); }
        else { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, bm === 2 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); }
      }
      const po = mat.polygonOffset ? 1 : 0;
      if (st.poly !== po || po) {
        st.poly = po;
        if (po) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(mat.polygonOffsetFactor || 0, mat.polygonOffsetUnits || 0); }
        else gl.disable(gl.POLYGON_OFFSET_FILL);
      }
    }

    // the skeletons of everybody drawn or casting this time, all in one picture sent once
    _bonesOut(...lists) {
      const gl = this.gl, W = 48 * 4, pass = (this._bonePass = (this._bonePass || 0) + 1); let n = 0; const S = this._skels || (this._skels = []); S.length = 0;
      for (const L of lists) for (let i = 0; i < L.length; i++) { const o = L[i]; if (!o.isSkinnedMesh || !o.skeleton) continue; const k = o.skeleton; if (k._pass === pass) continue; k._pass = pass; k._row = n; n += k.rows || 1; k.update(); S.push(k); } // (all the rubble of the world shares one skeleton of many rows: debris.js)
      if (!this._boneTex || n > this._boneRows) {
        const rows = Math.max(64, n + 32); if (!this._boneTex) this._boneTex = gl.createTexture(); this._boneRows = rows; this._boneData = new Float32Array(W * 4 * rows);
        gl.activeTexture(gl.TEXTURE17); gl.bindTexture(gl.TEXTURE_2D, this._boneTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, W, rows, 0, gl.RGBA, gl.FLOAT, null);
        for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST); for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
        for (const q of [this._pbrProg, this._shProg, this._shCut]) if (q.u.uBoneTex) { gl.useProgram(q.p); gl.uniform1i(q.u.uBoneTex, 17); }
        this._activeProg = null;
      }
      gl.activeTexture(gl.TEXTURE17); gl.bindTexture(gl.TEXTURE_2D, this._boneTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0); // a picture sent earlier may have left this on: rows upside down give people each other's skeletons
      if (n) { const D = this._boneData; for (let i = 0; i < S.length; i++) { const b = S[i].boneMatrices, m = W * 4 * (S[i].rows || 1); D.set(b.length > m ? b.subarray(0, m) : b, S[i]._row * W * 4); } gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, n, gl.RGBA, gl.FLOAT, D.subarray(0, n * W * 4)); }
      gl.activeTexture(gl.TEXTURE0);
    }

    // Ultra-fast Post-Processing Fullscreen Quad Pass (skips scene traversal, frustum & 35 PBR uniforms!)
    renderQuad(quad, mat, camera) {
      this._now = performance.now();
      this.setRenderTarget(this._target);
      if (this.autoClear) this.clear(true, true);
      if (camera.parent === null && camera._matDirty !== false) { camera.updateMatrixWorld(false); camera._matDirty = false; }
      this._drawMesh(quad, mat, camera, null, this._camPos, null, null, null);
    }

    _drawDepth(fbo, sz, mat4, list, bothSides) { // draws a list of casters into a depth map, seen through mat4
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, sz, sz);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      let sp = this._shProg; gl.useProgram(sp.p);
      gl.uniformMatrix4fv(sp.u.uLightSpace, false, mat4.elements);
      let cutMat = null, both = false, slabs = 0;
      for (let i = 0; i < list.length; i++) {
        const obj = list[i], geo = obj.geometry; if (obj._slab) { slabs++; continue; }
        if (!geo || !geo.attributes.position) continue;
        const rec = this._getGeo(geo), mt = obj.material, cut = mt && mt.alphaTest > 0 && mt.map && !obj.isSkinnedMesh ? mt : null;
        if (cut !== cutMat) {
          if (!cut !== !cutMat) { sp = cut ? this._shCut : this._shProg; gl.useProgram(sp.p); gl.uniformMatrix4fv(sp.u.uLightSpace, false, mat4.elements); }
          if (cut) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this._getTex(cut.map)); gl.uniform1i(sp.u.uMap, 0); gl.uniform1f(sp.u.uCut, cut.alphaTest); gl.uniform2f(sp.u.uUvRepeat, cut.map.repeat ? cut.map.repeat.x : 1, cut.map.repeat ? cut.map.repeat.y : 1); }
          cutMat = cut;
        }
        const ds = !!(cut && cut.side === DoubleSide); if (ds !== both && !bothSides) { both = ds; if (ds) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); }
        if (!obj.isInstancedMesh) gl.bindVertexArray(rec.vao);
        gl.uniformMatrix4fv(sp.u.uModel, false, obj.matrixWorld.elements);
        i1(gl, sp.u.uInstanced, obj.isInstancedMesh ? 1 : 0);
        i1(gl, sp.u.uSkinned, obj.isSkinnedMesh ? 1 : 0);
        if (obj.isSkinnedMesh && obj.skeleton) {
          gl.uniformMatrix4fv(sp.u.uBindMatrix, false, obj.bindMatrix.elements);
          gl.uniformMatrix4fv(sp.u.uBindMatrixInv, false, obj.bindMatrixInverse.elements);
          gl.uniform1i(sp.u.uBoneRow, obj.skeleton._row | 0);
        }
        if (obj.isInstancedMesh) {
          if (obj.count > 0) {
            this._bindInstanced(obj, rec);
            if (rec.idxBuf) gl.drawElementsInstanced(gl.TRIANGLES, rec.idxCount, rec.idxType, 0, this._instCount(obj));
            else gl.drawArraysInstanced(gl.TRIANGLES, 0, geo.attributes.position.count, this._instCount(obj));
            this.info.render.calls++;
          }
        } else {
          if (rec.idxBuf) gl.drawElements(gl.TRIANGLES, rec.idxCount, rec.idxType, 0);
          else gl.drawArrays(gl.TRIANGLES, 0, geo.attributes.position.count);
          this.info.render.calls++;
        }
      }
      if (both) gl.enable(gl.CULL_FACE);
      if (slabs) this._depthSlabs(list, mat4, bothSides);
    }

    // --- joined blocks (batch.js): a slab holds all the still corners of a block, and each stand-in in the scene is a run
    // of it. Runs that share a paint and a slab go to the card in one call.
    _run(start, count, sz) { const n = this._msN, C = this._msC, O = this._msO; if (n && O[n - 1] + C[n - 1] * sz === start * sz) { C[n - 1] += count; return; } C[n] = count; O[n] = start * sz; this._msN = n + 1; }
    _runs(type) {
      const n = this._msN, gl = this.gl; if (!n) return; this._msN = 0;
      if (this._multi && n > 1) this._multi.multiDrawElementsWEBGL(gl.TRIANGLES, this._msC, 0, type, this._msO, 0, n); else for (let i = 0; i < n; i++) gl.drawElements(gl.TRIANGLES, this._msC[i], type, this._msO[i]);
      this.info.render.calls += this._multi ? 1 : n; this.info.render.runs = (this.info.render.runs || 0) + n;
    }
    // the slabs that have something in this list, each with its runs in order
    _bySlab(list, pick) {
      const g = ++this._sgen, out = []; for (let i = 0; i < list.length; i++) { const o = list[i], S = o._slab; if (!S || (pick && !pick(o))) continue; if (S._g !== g) { S._g = g; S._l ? (S._l.length = 0) : (S._l = []); out.push(S); } S._l.push(o); } return out;
    }
    _slabRec(S) { const rec = this._getGeo(S.geo); this.gl.bindVertexArray(rec.vao); return rec; }
    _depthSlabs(list, mat4, bothSides) {
      const gl = this.gl; let any = false;
      for (const cut of [false, true]) {
        const L = this._bySlab(list, (o) => { const c = o._cut; if (c) any = true; return c === cut; }); if (!L.length) { if (!any) return; continue; }
        const sp = cut ? this._shCut : this._shProg; gl.useProgram(sp.p); gl.uniformMatrix4fv(sp.u.uLightSpace, false, mat4.elements); i1(gl, sp.u.uInstanced, 0); i1(gl, sp.u.uSkinned, 0); gl.uniformMatrix4fv(sp.u.uModel, false, ONE); let both = false;
        for (const S of L) {
          const rec = this._slabRec(S), sz = rec.idxType === gl.UNSIGNED_INT ? 4 : 2; let was = null;
          for (const o of S._l) {
            if (cut && o.material !== was) { this._runs(rec.idxType); was = o.material; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this._getTex(was.map)); gl.uniform1i(sp.u.uMap, 0); gl.uniform1f(sp.u.uCut, was.alphaTest); gl.uniform2f(sp.u.uUvRepeat, was.map.repeat ? was.map.repeat.x : 1, was.map.repeat ? was.map.repeat.y : 1); const ds = was.side === DoubleSide; if (ds !== both && !bothSides) { both = ds; if (ds) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); } }
            this._run(o._s0, o._n, sz);
          }
          this._runs(rec.idxType);
        }
        if (both) gl.enable(gl.CULL_FACE);
      }
    }
    _slabDepthFirst(list, camPos) {
      const gl = this.gl, pr = this._preProg, st = this._glState, L = this._bySlab(list, (o) => o._pre > 0); if (!L.length) return;
      for (const S of L) { const e = S.root.matrixWorld.elements; S._d = (e[12] - camPos.x) ** 2 + (e[14] - camPos.z) ** 2; } L.sort((a, b) => a._d - b._d);
      gl.useProgram(pr.p); gl.uniformMatrix4fv(pr.u.uViewProj, false, this._vp.elements); gl.uniformMatrix4fv(pr.u.uModel, false, ONE); gl.colorMask(false, false, false, false); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0.5, 2); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); let ds = false;
      for (const S of L) {
        const rec = this._slabRec(S), sz = rec.idxType === gl.UNSIGNED_INT ? 4 : 2;
        for (const side of [1, 2]) for (const o of S._l) if (o._pre === side) { if ((side === 2) !== ds) { this._runs(rec.idxType); ds = side === 2; if (ds) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); } this._run(o._s0, o._n, sz); }
        this._runs(rec.idxType);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); st.depthTest = 1; st.depthWrite = 1; st.blend = 0; st.poly = 0; st.cull = -1; this._activeProg = null;
    }
    _slabPaint(list, scene, shadowDir) {
      if (!list.length) return; const gl = this.gl, pr = this._pbrProg; list.sort((a, b) => a._key - b._key || a._s0 - b._s0);
      gl.useProgram(pr.p); this._activeProg = pr.p; this._activeMatId = -1; i1(gl, pr.u.uInstanced, 0); i1(gl, pr.u.uSkinned, 0); i1(gl, pr.u.uHasColor, 1); i1(gl, pr.u.uHasInstColor, 0); f4(gl, pr.u.uStabilityOverlay, 0, 0, 0, 0); gl.uniformMatrix4fv(pr.u.uModel, false, ONE);
      let S = null, rec = null, sz = 2, key = -1;
      for (let i = 0; i < list.length; i++) {
        const o = list[i], m = o.material;
        if (o._key !== key || o._slab !== S) {
          if (rec) this._runs(rec.idxType); key = o._key;
          if (m.id !== this._activeMatId) { this._paint(m, pr, scene); i1(gl, pr.u.uSlab, m._par ? 1 : 2); } i1(gl, pr.u.uUseShadows, shadowDir && o.receiveShadow && this._shadowTex ? 1 : 0);
          if (o._slab !== S) { S = o._slab; rec = this._slabRec(S); sz = rec.idxType === gl.UNSIGNED_INT ? 4 : 2; }
        }
        this._run(o._s0, o._n, sz);
      }
      this._runs(rec.idxType); i1(gl, pr.u.uSlab, 0); gl.bindVertexArray(null);
    }

    render(scene, camera) {
      if (Z.Batch && Z.Batch.pool && this === (Z.Game && Z.Game.renderer) && camera === Z.Game.camera) Z.Batch.pool(camera.position);
      const gl = this.gl;
      this._now = performance.now();
      if (this._now - this._gcAt > 5000) { this._gcAt = this._now; this._sweepGeo(); }
      scene.updateMatrixWorld(false);
      if (camera.parent === null) camera.updateMatrixWorld(false);
      this._vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this._extractFrustum(this._vp);

      const camPos = camera.getWorldPosition(this._camPos);
      const camDir = camera.getWorldDirection(this._camDir);
      this.info.render.calls = 0;
      this.info.render.culled = 0;

      const opaque = this._opaque, transparent = this._transparent, slabMain = this._slabMain; slabMain.length = 0; this.info.render.runs = 0;
      const castersNear = this._castersNear, castersFar = this._castersFar, castersFlash = this._castersFlash;
      const dirLights = this._dirLights, ptLights = this._ptLights;
      opaque.length = transparent.length = castersNear.length = castersFar.length = castersFlash.length = dirLights.length = ptLights.length = 0;
      let hemi = null;
      const doFlashSh = !!(this.shadowMap.enabled && this._flashlightOn && this._flashShadowEnabled !== false);

      // things only out of view (behind you) keep their GPU buffers: every 20 s mark them as in use, so turning
      // around never has to upload hundreds of them in one frame (the idle sweep is for things gone from the scene)
      const touch = this._now - (this._touchAt || 0) > 20000;
      if (touch) this._touchAt = this._now;
      const joined = !Z.Batch || Z.Batch.active();
      const walk = (o) => {
        if (!o.visible || o._hid) return;
        const ud = o.userData;
        if (joined ? o._bk : ud.batch) { if (joined) { const ch = o._walk || o.children; for (let i = 0; i < ch.length; i++) walk(ch[i]); } return; }
        let skipMainDraw = !!(ud && ud.shadowOnly); // a build that only casts: 'near' or 'far' cascade
        // Hierarchical sphere frustum + distance + 3-Tier LOD cull on chunks/buildings/interiors!
        if (ud && (ud.cullRadius > 0 || ud.cullDist > 0 || ud.lodMin > 0 || ud.lodMax > 0)) {
          const e = o.matrixWorld.elements;
          const ca = ud.cullAt, cx = ca ? ca[0] : e[12], cy = ca ? ca[1] : e[13] + (ud.cullY || 0), cz = ca ? ca[2] : e[14];
          const dx = cx - camPos.x, dz = cz - camPos.z, d2 = dx * dx + dz * dz;
          if (ud.cullDist > 0 && d2 > ud.cullDist * ud.cullDist) {
            this.info.render.culled += o.children.length || 1;
            return;
          }
          if (ud.lodMax > 0 && d2 > ud.lodMax * ud.lodMax) {
            this.info.render.culled += o.children.length || 1;
            return;
          }
          if (ud.lodMin > 0 && d2 < ud.lodMin * ud.lodMin) {
            if (!ud.castFarOnly) { this.info.render.culled += o.children.length || 1; return; }
            skipMainDraw = true;
          }
          if (!skipMainDraw && ud.cullRadius > 0) {
            const r = ud.cullRadius, pl = this._planes;
            for (let i = 0; i < 24; i += 4) {
              if (pl[i] * cx + pl[i + 1] * cy + pl[i + 2] * cz + pl[i + 3] < -r) {
                this.info.render.culled += o.children.length || 1;
                if (touch) this._touchGeo(o);
                return;
              }
            }
          }
        }
        if (o.isLight) {
          if (o.isHemisphereLight) hemi = o;
          else if (o.isDirectionalLight) dirLights.push(o);
          else if (o.isPointLight && o.intensity > 0.001) ptLights.push(o);
        } else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
          const mat = o.material;
          if (!mat) return;
          const isArr = Array.isArray(mat);
          const isTrans = isArr ? mat.some(m => m && (m.transparent || m.blending === AdditiveBlending)) : (mat.transparent || mat.blending === AdditiveBlending);
          // 2-Cascade CSM + Flashlight Shadow Range Cull (skips 80-panel wall details in far cascade via noFarShadow!)
          if (o.castShadow && o.isMesh && !isTrans) {
            const e = o.matrixWorld.elements;
            let dx = e[12] - camPos.x, dz = e[14] - camPos.z, d2 = dx * dx + dz * dz;
            if (ud && ud.shadowByBounds) {
              // a batch of baked props: measure from its nearest edge, so props near the camera keep near shadows
              const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
              const bs = g.boundingSphere; dx = e[12] + bs.center.x - camPos.x; dz = e[14] + bs.center.z - camPos.z;
              const dd = Math.max(0, Math.sqrt(dx * dx + dz * dz) - bs.radius); d2 = dd * dd;
            }
            if (!(ud && (ud.castFarOnly || ud.shadowOnly === 'far')) && (o.isInstancedMesh || o.frustumCulled === false || d2 < 25 * 25)) castersNear.push(o);
            // far cascade: small things past 30 m cast shadows too small to see there
            if (!o.isSkinnedMesh && !(ud && (ud.noFarShadow || ud.shadowOnly === 'near')) && (o.isInstancedMesh || (d2 < 86 * 86 && (d2 < 30 * 30 || this._worldRadius(o) > 0.75)))) castersFar.push(o);
            if (doFlashSh && !(ud && (ud.castFarOnly || ud.noFlash || ud.shadowOnly === 'far')) && (d2 < 38 * 38 || (ud && ud.shadowOnly))) castersFlash.push(o);
          }
          if (skipMainDraw) return;
          if (!this._inFrustum(o)) { this.info.render.culled++; if (touch) this._touchGeo(o); return; }
          if (o._slab) slabMain.push(o); else if (isTrans) transparent.push(o); else opaque.push(o);
        }
        const ch = joined && o._walk ? o._walk : o.children;
        for (let i = 0; i < ch.length; i++) walk(ch[i]);
      };
      walk(scene);
      this._bonesOut(opaque, transparent, castersNear, castersFlash);

      // 1. 2-CASCADE SHADOW MAP PASS (CSM: Razor-sharp Near 0-22m + Far 22-96m with texel snapping!)
      const PF = Z.Perf; if (PF) { PF.t('draw: sorting out what is in view'); PF.gpu('shadows'); }
      let shadowDir = null;
      if (this.keepShadows && this._shadowFbo && dirLights.length > 0 && dirLights[0].castShadow) shadowDir = dirLights[0]; // a second look at the same moment (a scope, a mirror): the shadows are already drawn
      else if (this.shadowMap.enabled && (castersNear.length > 0 || castersFar.length > 0) && dirLights.length > 0 && dirLights[0].castShadow) {
        shadowDir = dirLights[0];
        const sSize = Math.max(512, shadowDir.shadow.mapSize.x | 0);
        this._ensureShadowMap(sSize);
        const sCam = shadowDir.shadow.camera;
        // Tighten near cascade frustum to [-21, 21] for 3x sharper close-up gun/truck/doorway shadows!
        if (sCam.right !== 21) { sCam.left = -21; sCam.right = 21; sCam.top = 21; sCam.bottom = -21; sCam.near = 1; sCam.far = 220; sCam.updateProjectionMatrix(); }
        shadowDir.getWorldPosition(this._v3A);
        shadowDir.target.getWorldPosition(this._v3B);
        sCam.position.copy(this._v3A);
        sCam.lookAt(this._v3B);
        sCam.updateMatrixWorld(true);
        this._lightSpace.multiplyMatrices(sCam.projectionMatrix, sCam.matrixWorldInverse);
        const le = this._lightSpace.elements, halfS = sSize * 0.5;
        le[12] += (Math.round(le[12] * halfS) - le[12] * halfS) / halfS;
        le[13] += (Math.round(le[13] * halfS) - le[13] * halfS) / halfS;

        gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
        gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
        const renderCascade = (fbo, sz, mat4, list) => this._drawDepth(fbo, sz, mat4, list);

        // Pass 1A: Near Cascade (every frame, razor sharp)
        renderCascade(this._shadowFbo, sSize, this._lightSpace, this._fallIn(castersNear, this._v3A, this._v3B, le));

        // Pass 1B: Far Cascade (updates every 4th frame or when camera moves > 2.5m — big FPS win!)
        const movedFar = this._farShadowLastPos.distanceToSquared(camPos) > 6.25;
        if (this._csmEnabled !== false && ((this._farShadowTick++ % 4 === 0) || movedFar)) {
          this._farShadowLastPos.copy(camPos);
          const fCam = this._farShadowCam;
          fCam.position.copy(this._v3A);
          fCam.lookAt(this._v3B);
          fCam.updateMatrixWorld(true);
          this._lightSpaceFar.multiplyMatrices(fCam.projectionMatrix, fCam.matrixWorldInverse);
          const lfe = this._lightSpaceFar.elements, halfF = this._shadowSizeFar * 0.5;
          lfe[12] += (Math.round(lfe[12] * halfF) - lfe[12] * halfF) / halfF;
          lfe[13] += (Math.round(lfe[13] * halfF) - lfe[13] * halfF) / halfF;
          renderCascade(this._shadowFboFar, this._shadowSizeFar, this._lightSpaceFar, castersFar);
        }
        // Pass 1C: Real-Time Perspective Flashlight Shadow Map (when tactical light [L] is ON!)
        let flashShadowReady = false;
        if (doFlashSh && this._flashFbo && castersFlash.length > 0) {
          const fCam = this._flashCam;
          // Offset slightly down-right to weapon underbarrel rail so objects cast distinct scary shadows!
          const ce = camera.matrixWorld.elements;
          fCam.position.set(camPos.x + ce[0] * 0.14 - ce[4] * 0.12, camPos.y + ce[1] * 0.14 - ce[5] * 0.12, camPos.z + ce[2] * 0.14 - ce[6] * 0.12);
          this._v3C.copy(fCam.position).add(camDir);
          fCam.lookAt(this._v3C);
          fCam.updateMatrixWorld(true);
          this._flashSpace.multiplyMatrices(fCam.projectionMatrix, fCam.matrixWorldInverse);
          gl.cullFace(gl.BACK);
          renderCascade(this._flashFbo, 512, this._flashSpace, castersFlash);
          flashShadowReady = true;
        }
        this._flashShadowReady = flashShadowReady;
        gl.bindVertexArray(null);
        gl.cullFace(gl.BACK);
        this._glState.depthTest = 1; this._glState.depthWrite = 1; this._glState.blend = 0; this._glState.cull = 1;
      } else {
        this._flashShadowReady = false;
      }

      // Round 13: one more direction of the sky for the grid of open sky round the player (skylight.js)
      if (PF) { PF.t('draw: shadows'); PF.gpu('sky light'); }
      if (this.skylight && this._skylightNow && !this.keepShadows) {
        let sd = null; if (dirLights.length) { const a = dirLights[0].getWorldPosition(this._v3A), b = dirLights[0].target ? dirLights[0].target.getWorldPosition(this._v3B) : this._v3B.set(0, 0, 0), l = a.distanceTo(b) || 1; sd = [(a.x - b.x) / l, (a.y - b.y) / l, (a.z - b.z) / l]; }
        this.skylight.step(scene, camPos, sd);
      }

      if (PF) { PF.t('draw: sky light'); PF.gpu('scene'); }
      // 2. MAIN PASS (Per-frame uniform setup + material-sorted opaque pass)
      this.setRenderTarget(this._target);
      if (this.autoClear) this.clear(true, true);

      const dCount = Math.min(2, dirLights.length);
      for (let i = 0; i < dCount; i++) {
        const dl = dirLights[i];
        const lp = dl.getWorldPosition(this._v3A);
        const lt = dl.target ? dl.target.getWorldPosition(this._v3B) : this._v3B.set(0, 0, 0);
        const dx = lp.x - lt.x, dy = lp.y - lt.y, dz = lp.z - lt.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        this._dirPosBuf[i * 3] = dx / len; this._dirPosBuf[i * 3 + 1] = dy / len; this._dirPosBuf[i * 3 + 2] = dz / len;
        this._dirColBuf[i * 3] = dl.color.r * dl.intensity;
        this._dirColBuf[i * 3 + 1] = dl.color.g * dl.intensity;
        this._dirColBuf[i * 3 + 2] = dl.color.b * dl.intensity;
      }
      // Overhaul 12: up to 24 lights. Lights outside the view are dropped and the rest ranked by how much
      // they light what the camera sees (bright and near first), so a fire across the map can't steal a slot.
      {
        const pl6 = this._planes, sc = this._ptScore; sc.length = 0;
        for (const l of ptLights) {
          const lp = l.getWorldPosition(this._v3A), rr = l.distance || 30;
          let vis = true;
          for (let k = 0; k < 24; k += 4) if (pl6[k] * lp.x + pl6[k + 1] * lp.y + pl6[k + 2] * lp.z + pl6[k + 3] < -rr) { vis = false; break; }
          if (!vis) continue;
          const d = Math.max(0, Math.hypot(lp.x - camPos.x, lp.y - camPos.y, lp.z - camPos.z) - rr * 0.5);
          l._score = l.intensity * rr / (1 + d * d * 0.02); sc.push(l);
        }
        sc.sort((a, b) => b._score - a._score);
        ptLights.length = 0; for (const l of sc) ptLights.push(l);
      }
      const pCount = Math.min(this.maxPointLights || 24, ptLights.length);
      for (let i = 0; i < pCount; i++) {
        const pl = ptLights[i];
        const lp = pl.getWorldPosition(this._v3A);
        this._ptPosBuf[i * 4] = lp.x; this._ptPosBuf[i * 4 + 1] = lp.y; this._ptPosBuf[i * 4 + 2] = lp.z; this._ptPosBuf[i * 4 + 3] = pl.distance || 0;
        this._ptColBuf[i * 4] = pl.color.r * pl.intensity; this._ptColBuf[i * 4 + 1] = pl.color.g * pl.intensity; this._ptColBuf[i * 4 + 2] = pl.color.b * pl.intensity; this._ptColBuf[i * 4 + 3] = pl.decay || 2;
      }

      if (this.prePass && slabMain.length) this._slabDepthFirst(slabMain, camPos);
      // Upload global PBR uniforms ONCE per frame!
      const pr = this._pbrProg;
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u.uViewProj, false, this._vp.elements);
      gl.uniformMatrix4fv(pr.u.uLightSpace, false, this._lightSpace.elements);
      gl.uniformMatrix4fv(pr.u.uLightSpaceFar, false, this._lightSpaceFar.elements);
      gl.uniformMatrix4fv(pr.u.uFlashLightSpace, false, this._flashSpace.elements);
      gl.uniform1f(pr.u.uTime, (Z.World && Z.World.time) ? Z.World.time.value : performance.now() * 0.001);
      gl.uniform1f(pr.u.uExposure, this.toneMappingExposure);
      gl.uniform1i(pr.u.uToSRGB, this.outputEncoding === sRGBEncoding && !this._hdrOut ? 1 : 0);
      gl.uniform1i(pr.u.uFlashlightOn, this._flashlightOn ? 1 : 0);
      gl.uniform1i(pr.u.uHeadlightOn, this._headlightOn ? 1 : 0);
      if (this._vehPos) gl.uniform3f(pr.u.uVehPos, this._vehPos.x, this._vehPos.y, this._vehPos.z);
      if (this._vehDir) gl.uniform3f(pr.u.uVehDir, this._vehDir.x, this._vehDir.y, this._vehDir.z);
      if (this._vehRight) gl.uniform3f(pr.u.uVehRight, this._vehRight.x, this._vehRight.y, this._vehRight.z);
      gl.uniform1f(pr.u.uWetness, this._wetness || 0);
      gl.uniform1f(pr.u.uRain, this._rainNow != null ? this._rainNow : (this._wetness || 0));
      const wd = this._wind;
      gl.uniform4f(pr.u.uWind, wd ? wd.x : 0.8, wd ? wd.z : 0.6, wd ? wd.s : 0.3, wd ? wd.g : 0);
      gl.uniform2f(pr.u.uGrassFade, this._grassFade ? this._grassFade[0] : 0, this._grassFade ? this._grassFade[1] : 0);
      gl.uniform4f(pr.u.uRiver, this._river ? 1 : 0, this._river ? this._river.phase : 0, 0, 0);
      gl.uniform1f(pr.u.uCloudCover, this._cloudCover || 0);
      gl.uniform1i(pr.u.uSoftShadows, this._softShadows ? 1 : 0);
      gl.uniform1f(pr.u.uNoiseFrame, this._noiseFrame || 0);
      gl.uniform1f(pr.u.uShadowDepthRange, 219.0);
      gl.uniform1f(pr.u.uShadowWorldSize, 42.0);
      const at = this._atmo;
      gl.uniform1i(pr.u.uAtmoOn, at && at.on ? 1 : 0);
      if (at && at.on) {
        gl.uniform1f(pr.u.uFogBaseY, at.baseY || 0); gl.uniform1f(pr.u.uMist, at.mist || 0);
        gl.uniform2f(pr.u.uCloudOff, at.cx || 0, at.cz || 0);
        gl.uniform3f(pr.u.uSunTint, at.tr != null ? at.tr : 1, at.tg != null ? at.tg : 1, at.tb != null ? at.tb : 1);
        const sk = at.sky;
        if (sk) {
          gl.uniform3f(pr.u.uSkySun, sk.sun[0], sk.sun[1], sk.sun[2]);
          gl.uniform3f(pr.u.uSkyNight, sk.night[0], sk.night[1], sk.night[2]);
          gl.uniform3f(pr.u.uSkyHaze, sk.haze[0], sk.haze[1], sk.haze[2]);
          gl.uniform2f(pr.u.uSkyCB, sk.cover, sk.blood);
          if (pr.u.uSkyFogCap) gl.uniform1f(pr.u.uSkyFogCap, sk.fogCap != null ? sk.fogCap : 99);
        } else { if (pr.u.uSkyFogCap) gl.uniform1f(pr.u.uSkyFogCap, 99); gl.uniform3f(pr.u.uSkySun, 0, 1, 0); gl.uniform3f(pr.u.uSkyNight, 0, 0, 0); gl.uniform3f(pr.u.uSkyHaze, 1, 1, 1); gl.uniform2f(pr.u.uSkyCB, 0, 0); }
      }
      gl.uniform1f(pr.u.uFarEnd, (Z.Farland && Z.Farland.farEnd) ? Z.Farland.farEnd((camera && camera.far) || 650) : ((camera && camera.far) || 650));
      gl.uniform3f(pr.u.uCameraPos, camPos.x, camPos.y, camPos.z);
      gl.uniform3f(pr.u.uCameraDir, camDir.x, camDir.y, camDir.z);
      if (scene.fog) {
        gl.uniform3f(pr.u.uFogColor, scene.fog.color.r, scene.fog.color.g, scene.fog.color.b);
        gl.uniform1f(pr.u.uFogDensity, scene.fog.density || 0.015);
      } else gl.uniform1f(pr.u.uFogDensity, 0);
      if (hemi) {
        gl.uniform3f(pr.u.uHemiSky, hemi.color.r, hemi.color.g, hemi.color.b);
        gl.uniform3f(pr.u.uHemiGround, hemi.groundColor.r, hemi.groundColor.g, hemi.groundColor.b);
        gl.uniform1f(pr.u.uHemiInt, hemi.intensity);
      } else {
        gl.uniform3f(pr.u.uHemiSky, 0.5, 0.55, 0.65);
        gl.uniform3f(pr.u.uHemiGround, 0.15, 0.12, 0.1);
        gl.uniform1f(pr.u.uHemiInt, 0.7);
      }
      gl.uniform1i(pr.u.uDirCount, dCount);
      if (dCount > 0) { gl.uniform3fv(pr.u.uDirPos, this._dirPosBuf); gl.uniform3fv(pr.u.uDirCol, this._dirColBuf); }
      gl.uniform1i(pr.u.uPtCount, pCount);
      if (pCount > 0) { gl.uniform4fv(pr.u.uPtPosDist, this._ptPosBuf); gl.uniform4fv(pr.u.uPtColDecay, this._ptColBuf); }
      if (shadowDir && this._shadowTex) {
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, this._shadowTex);
        gl.uniform1i(pr.u.uShadowMap, 5);
        gl.uniform1f(pr.u.uShadowBias, shadowDir.shadow.bias || -0.0005);
        if (this._shadowTexFar && this._csmEnabled !== false) {
          gl.activeTexture(gl.TEXTURE8);
          gl.bindTexture(gl.TEXTURE_2D, this._shadowTexFar);
          gl.uniform1i(pr.u.uShadowMapFar, 8);
          gl.uniform1i(pr.u.uUseFarShadow, 1);
        } else gl.uniform1i(pr.u.uUseFarShadow, 0);
      } else {
        gl.uniform1i(pr.u.uUseFarShadow, 0);
      }
      if (this._flashShadowReady && this._flashTex) {
        gl.activeTexture(gl.TEXTURE9);
        gl.bindTexture(gl.TEXTURE_2D, this._flashTex);
        gl.uniform1i(pr.u.uFlashShadowMap, 9);
        gl.uniform1i(pr.u.uUseFlashShadow, 1);
      } else {
        gl.uniform1i(pr.u.uUseFlashShadow, 0);
      }
      if (this.skylight) this.skylight.bind(pr, 10);
      this._bindGround(pr);
      gl.uniform1i(pr.u.uMap, 0);
      gl.uniform1i(pr.u.uNormalMap, 1);
      gl.uniform1i(pr.u.uRoughMap, 2);
      gl.uniform1i(pr.u.uMetalMap, 3);
      gl.uniform1i(pr.u.uEmissiveMap, 4);
      gl.uniform1i(pr.u.uRockMap, 6);
      gl.uniform1i(pr.u.uRockNormal, 7);

      // roughly near to far, by material within each ring of distance: what a near wall hides is then never shaded
      for (let i = 0; i < opaque.length; i++) { const o = opaque[i], g = o.geometry, e = o.matrixWorld.elements; let d; if (o.isInstancedMesh) d = 20; else { const b = g.boundingSphere, c = b ? b.center : this._zero, r = b ? b.radius : 0, x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12] - camPos.x, y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13] - camPos.y, z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14] - camPos.z; d = Math.max(0, Math.sqrt(x * x + y * y + z * z) - r * 0.7); }
        const m = o.material; o._ord = (o.renderOrder || 0) * 1e8 + ((m._terrainSplat ? 4 : d < 5 ? 0 : d < 12 ? 1 : d < 26 ? 2 : d < 55 ? 3 : 5) + (m.alphaTest > 0 ? 0.5 : 0)) * 2e6 + (m.id || 0); }
      opaque.sort(byOrd);
      transparent.sort((a, b) => {
        const ro = (a.renderOrder || 0) - (b.renderOrder || 0);
        if (ro !== 0) return ro;
        const da = a.getWorldPosition(this._v3A).distanceToSquared(camPos);
        const db = b.getWorldPosition(this._v3B).distanceToSquared(camPos);
        return db - da;
      });

      this._activeProg = pr.p;
      this._activeMatId = -1;

      const drawList = (list) => {
        for (let i = 0; i < list.length; i++) {
          const obj = list[i];
          if (obj.isSprite) { this._drawSprite(obj, camera); continue; }
          const mat = obj.material;
          if (Array.isArray(mat)) {
            const groups = obj.geometry.groups && obj.geometry.groups.length > 0
              ? obj.geometry.groups
              : [{ start: 0, count: obj.geometry.index ? obj.geometry.index.count : obj.geometry.attributes.position.count, materialIndex: 0 }];
            for (let g = 0; g < groups.length; g++) {
              const gr = groups[g], m = mat[gr.materialIndex];
              if (m && m.visible !== false) this._drawMesh(obj, m, camera, scene, camPos, shadowDir, gr.start, gr.count);
            }
          } else if (mat.visible !== false) {
            this._drawMesh(obj, mat, camera, scene, camPos, shadowDir, null, null);
          }
        }
      };

      drawList(opaque); this._slabPaint(slabMain, scene, shadowDir); if (PF) PF.gpu('glass, water, smoke');
      drawList(transparent); if (PF) { PF.t('draw: scene'); PF.gpu('picture effects'); }
      gl.bindVertexArray(null);
    }

    _drawSprite(obj, camera) {
      const gl = this.gl, mat = obj.material, sp = this._sprProg;
      const rec = this._getGeo(obj.geometry);
      this._applyState(mat);
      gl.useProgram(sp.p);
      this._activeProg = sp.p;
      this._activeMatId = -1;
      const wp = obj.getWorldPosition(this._v3A);
      const sc = this._v3B.setFromMatrixScale(obj.matrixWorld);
      gl.uniformMatrix4fv(sp.u.uView, false, camera.matrixWorldInverse.elements);
      gl.uniformMatrix4fv(sp.u.uProj, false, camera.projectionMatrix.elements);
      gl.uniform3f(sp.u.uWorldPos, wp.x, wp.y, wp.z);
      gl.uniform2f(sp.u.uScale, sc.x, sc.y);
      gl.uniform1f(sp.u.uRot, mat.rotation || 0);
      gl.uniform3f(sp.u.uColor, mat.color.r, mat.color.g, mat.color.b);
      gl.uniform1f(sp.u.uOpacity, mat.opacity !== undefined ? mat.opacity : 1);
      gl.uniform1i(sp.u.uToneMapped, !this._hdrOut && mat.toneMapped !== false && this.toneMapping === ACESFilmicToneMapping ? 1 : 0);
      gl.uniform1i(sp.u.uToSRGB, this.outputEncoding === sRGBEncoding && !this._hdrOut ? 1 : 0);
      gl.uniform1f(sp.u.uExposure, this.toneMappingExposure);
      if (mat.map) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this._getTex(mat.map));
        gl.uniform1i(sp.u.uUseMap, 1);
        gl.uniform1i(sp.u.uMap, 0);
      } else gl.uniform1i(sp.u.uUseMap, 0);
      gl.bindVertexArray(rec.vao);
      gl.drawElements(gl.TRIANGLES, rec.idxCount, rec.idxType, 0);
      this.info.render.calls++;
    }

    _paint(mat, pr, scene) {
        const gl = this.gl;
        this._activeMatId = mat.id;
        this._applyState(mat);
        i1(gl, pr.u.uUnlit, mat.isMeshBasicMaterial ? 1 : 0);
        i1(gl, pr.u.uGrassWind, mat._canopyWind ? 2 : (mat.onBeforeCompile || mat._grassWind) ? 1 : mat._fadeClutter ? 3 : mat._turf ? 3 + mat._turf : 0);
        i1(gl, pr.u.uTreeMode, mat._treeMode || 0);
        const useSplat = !!(mat._terrainSplat && mat._rockMap && mat._rockNormal);
        i1(gl, pr.u.uTerrainSplat, useSplat ? 1 : 0); i1(gl, pr.u.uLayOn, this._layOk ? (useSplat ? 1 : 2) : 0); i1(gl, pr.u.uWear, mat._wear ? +mat._wear : 0); i1(gl, pr.u.uBody, mat._body || 0);
        if (useSplat) {
          gl.activeTexture(gl.TEXTURE6);
          gl.bindTexture(gl.TEXTURE_2D, this._getTex(mat._rockMap));
          gl.activeTexture(gl.TEXTURE7);
          gl.bindTexture(gl.TEXTURE_2D, this._getTex(mat._rockNormal));
        }
        const rep = (mat.map && mat.map.repeat) || (mat.normalMap && mat.normalMap.repeat);
        const off = (mat.map && mat.map.offset) || (mat.normalMap && mat.normalMap.offset);
        f2(gl, pr.u.uUvRepeat, rep ? rep.x : 1, rep ? rep.y : 1);
        f2(gl, pr.u.uUvOffset, off ? off.x : 0, off ? off.y : 0);
        { const gn = mat._terrainSplat && this._layOk ? null : mat._gain || (mat.map && mat.map._gain); /* each kind of ground has its own brightness */ if (gn) f3(gl, pr.u.uColor, mat.color.r * gn[0], mat.color.g * gn[1], mat.color.b * gn[2]); else f3(gl, pr.u.uColor, mat.color.r, mat.color.g, mat.color.b); }
        f1(gl, pr.u.uOpacity, mat.opacity !== undefined ? mat.opacity : 1);
        f1(gl, pr.u.uAlphaTest, mat.alphaTest || 0);
        f1(gl, pr.u.uRoughness, mat.roughness !== undefined ? mat.roughness : 0.85);
        f1(gl, pr.u.uMetalness, mat.metalness !== undefined ? mat.metalness : 0.0);
        f2(gl, pr.u.uNormalScale, mat.normalScale ? mat.normalScale.x : 1, mat.normalScale ? mat.normalScale.y : 1);
        f1(gl, pr.u.uPomScale, this._pomEnabled !== false ? (mat._pom || 0) : 0);
        f3(gl, pr.u.uEmissive, mat.emissive ? mat.emissive.r : 0, mat.emissive ? mat.emissive.g : 0, mat.emissive ? mat.emissive.b : 0);
        f1(gl, pr.u.uEmissiveInt, mat.emissiveIntensity !== undefined ? mat.emissiveIntensity : 1);
        f1(gl, pr.u.uEnvInt, mat.envMapIntensity !== undefined ? mat.envMapIntensity : 0.85);
        i1(gl, pr.u.uToneMapped, !this._hdrOut && mat.toneMapped !== false && this.toneMapping === ACESFilmicToneMapping ? 1 : 0);
        i1(gl, pr.u.uUseFog, scene.fog && mat.fog !== false ? 1 : 0);
        const fh = mat._farHole;
        f4(gl, pr.u.uFarHole, fh ? fh[0] : 0, fh ? fh[1] : 0, fh ? fh[2] : 0, fh && fh[3] ? 1 : 0);
        i1(gl, pr.u.uFarMask, fh ? (fh[4] | 0) : 0);

        const bindT = (unit, texObj, flagU) => {
          if (texObj) {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, this._getTex(texObj));
            i1(gl, pr.u[flagU], 1);
          } else i1(gl, pr.u[flagU], 0);
        };
        bindT(0, mat.map, 'uUseMap');
        i1(gl, pr.u.uMapSRGB, (mat.map && mat.map.encoding === sRGBEncoding) ? 1 : 0);
        bindT(1, mat.normalMap, 'uUseNormalMap');
        bindT(2, mat.roughnessMap, 'uUseRoughMap');
        bindT(3, mat.metalnessMap, 'uUseMetalMap');
        bindT(4, mat.emissiveMap, 'uUseEmissiveMap');
    }

    _drawMesh(obj, mat, camera, scene, camPos, shadowDir, gStart, gCount) {
      const gl = this.gl, geo = obj.geometry;
      if (!geo || !geo.attributes.position) return;
      if (obj.isInstancedMesh && obj.count <= 0) return;

      const rec = this._getGeo(geo);

      if (mat.isShaderMaterial) {
        const pr = this._getCustomProg(mat);
        this._applyState(mat);
        gl.bindVertexArray(null);
        gl.useProgram(pr.p);
        this._activeProg = pr.p;
        this._activeMatId = -1;
        this._m4A.multiplyMatrices(camera.matrixWorldInverse, obj.matrixWorld);
        this._m3.getNormalMatrix(this._m4A);
        if (pr.u.modelMatrix) gl.uniformMatrix4fv(pr.u.modelMatrix, false, obj.matrixWorld.elements);
        if (pr.u.viewMatrix) gl.uniformMatrix4fv(pr.u.viewMatrix, false, camera.matrixWorldInverse.elements);
        if (pr.u.modelViewMatrix) gl.uniformMatrix4fv(pr.u.modelViewMatrix, false, this._m4A.elements);
        if (pr.u.projectionMatrix) gl.uniformMatrix4fv(pr.u.projectionMatrix, false, camera.projectionMatrix.elements);
        if (pr.u.normalMatrix) gl.uniformMatrix3fv(pr.u.normalMatrix, false, this._m3.elements);
        if (pr.u.cameraPosition) gl.uniform3f(pr.u.cameraPosition, camPos.x, camPos.y, camPos.z);

        if (pr.u.uOutExp) gl.uniform1f(pr.u.uOutExp, this._hdrOut ? 0 : this.toneMappingExposure);
        let texUnit = 0;
        for (const k in mat.uniforms) {
          const loc = pr.u[k];
          if (loc === undefined || loc === null) continue;
          const v = mat.uniforms[k].value;
          if (v === null || v === undefined) continue;
          if (typeof v === 'number') gl.uniform1f(loc, v);
          else if (v.isVector2) gl.uniform2f(loc, v.x, v.y);
          else if (v.isVector3) gl.uniform3f(loc, v.x, v.y, v.z);
          else if (v.isVector4) gl.uniform4f(loc, v.x, v.y, v.z, v.w);
          else if (v.isColor) gl.uniform3f(loc, v.r, v.g, v.b);
          else if (v.isMatrix4) gl.uniformMatrix4fv(loc, false, v.elements);
          else if (v.isMatrix3) gl.uniformMatrix3fv(loc, false, v.elements);
          else if (v.isTexture) { gl.activeTexture(gl.TEXTURE0 + texUnit); gl.bindTexture(gl.TEXTURE_2D, this._getTex(v)); gl.uniform1i(loc, texUnit++); }
          else if (Array.isArray(v) || ArrayBuffer.isView(v)) gl.uniform1fv(loc, v);
        }

        const boundLocs = [];
        for (const name in pr.a) {
          const loc = pr.a[name], attr = geo.attributes[name];
          if (loc < 0 || !attr || !rec.bufs[name]) continue;
          gl.bindBuffer(gl.ARRAY_BUFFER, rec.bufs[name]);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, attr.itemSize, gl.FLOAT, !!attr.normalized, 0, 0);
          boundLocs.push(loc);
        }
        const mode = obj.isPoints ? gl.POINTS : obj.isLineSegments ? gl.LINES : obj.isLine ? gl.LINE_STRIP : gl.TRIANGLES;
        const dr = geo.drawRange || { start: 0, count: Infinity };
        if (rec.idxBuf) {
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rec.idxBuf);
          const cnt = Math.min(rec.idxCount, dr.count);
          if (cnt > 0) gl.drawElements(mode, cnt, rec.idxType, dr.start * (rec.idxType === gl.UNSIGNED_INT ? 4 : 2));
        } else {
          const cnt = Math.min(geo.attributes.position.count, dr.count);
          if (cnt > 0) gl.drawArrays(mode, dr.start, cnt);
        }
        for (let i = 0; i < boundLocs.length; i++) gl.disableVertexAttribArray(boundLocs[i]);
        this.info.render.calls++;
        return;
      }

      const pr = this._pbrProg;
      if (this._activeProg !== pr.p) {
        gl.useProgram(pr.p);
        this._activeProg = pr.p;
        this._activeMatId = -1;
      }

      // Bind material uniforms & textures ONLY when material changes!
      if (this._activeMatId !== mat.id) this._paint(mat, pr, scene);

      gl.uniformMatrix4fv(pr.u.uModel, false, obj.matrixWorld.elements);
      i1(gl, pr.u.uInstanced, obj.isInstancedMesh ? 1 : 0);
      i1(gl, pr.u.uSkinned, obj.isSkinnedMesh ? 1 : 0);
      i1(gl, pr.u.uHasColor, mat.vertexColors && rec.bufs.color ? 1 : 0);
      i1(gl, pr.u.uUseShadows, (shadowDir && obj.receiveShadow && this._shadowTex) ? 1 : 0);

      const stOv = obj.userData && obj.userData.stabilityOverlay;
      const showSt = Z.Structural && (Z.Structural.showOverlay || (Z.Game && Z.Game.build && Z.Game.build.on && !(Z.Builder && Z.Builder.on())));
      if (stOv && showSt) f4(gl, pr.u.uStabilityOverlay, stOv[0], stOv[1], stOv[2], Z.Structural.showOverlay ? 0.50 : 0.34);
      else f4(gl, pr.u.uStabilityOverlay, 0, 0, 0, 0);

      if (obj.isSkinnedMesh && obj.skeleton) {
        gl.uniformMatrix4fv(pr.u.uBindMatrix, false, obj.bindMatrix.elements);
        gl.uniformMatrix4fv(pr.u.uBindMatrixInv, false, obj.bindMatrixInverse.elements);
        i1(gl, pr.u.uBoneRow, obj.skeleton._row | 0);
      }

      if (!obj.isInstancedMesh) gl.bindVertexArray(rec.vao);
      const mode = obj.isPoints ? gl.POINTS : obj.isLineSegments ? gl.LINES : obj.isLine ? gl.LINE_STRIP : gl.TRIANGLES;
      if (obj.isInstancedMesh) {
        const hasICol = this._bindInstanced(obj, rec);
        i1(gl, pr.u.uHasInstColor, hasICol ? 1 : 0);
        if (rec.idxBuf) gl.drawElementsInstanced(mode, rec.idxCount, rec.idxType, 0, this._instCount(obj));
        else gl.drawArraysInstanced(mode, 0, geo.attributes.position.count, this._instCount(obj));
      } else {
        i1(gl, pr.u.uHasInstColor, 0);
        if (rec.idxBuf) {
          const start = gStart !== null ? gStart : 0;
          const count = gCount !== null ? gCount : rec.idxCount;
          gl.drawElements(mode, count, rec.idxType, start * (rec.idxType === gl.UNSIGNED_INT ? 4 : 2));
        } else {
          const start = gStart !== null ? gStart : 0;
          const count = gCount !== null ? gCount : geo.attributes.position.count;
          gl.drawArrays(mode, start, count);
        }
      }
      this.info.render.calls++;
    }
  }

  window.THREE = {
    FrontSide, BackSide, DoubleSide,
    NormalBlending, AdditiveBlending,
    RepeatWrapping, ClampToEdgeWrapping,
    LinearFilter, NearestFilter, RGBAFormat,
    LinearEncoding, sRGBEncoding,
    NoToneMapping, ACESFilmicToneMapping,
    PCFSoftShadowMap, DynamicDrawUsage,
    Texture, CanvasTexture, WebGLRenderTarget, PMREMGenerator,
    Light, HemisphereLight, DirectionalLight, PointLight,
    Material, MeshStandardMaterial, MeshBasicMaterial, SpriteMaterial, ShaderMaterial, RawShaderMaterial,
    WebGLRenderer,
    Raycaster: S.Raycaster,
    Vector2: M.Vector2, Vector3: M.Vector3, Vector4: M.Vector4,
    Matrix3: M.Matrix3, Matrix4: M.Matrix4, Quaternion: M.Quaternion, Euler: M.Euler, Color: M.Color,
  };
  Z.EngineGL = window.THREE;
  Z.ACES = ACES;
})();
