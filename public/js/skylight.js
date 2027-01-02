'use strict';
// Round 13: light from the sky that knows about walls.
//
// Until now every surface got the same share of sky light, so a windowless cellar was as bright as a field and rooms
// looked flat. Here a grid of 96 x 24 x 96 points (72 x 18 x 72 m round the player) learns how much sky each point can
// see and from which side. One direction of the sky is looked at per frame: the world is drawn as a depth map along that
// direction, and every point of the grid checks whether something stands between it and the sky. After 48 directions the
// grid is right; standing still, more rounds make it smoother. The surface shader reads it back, so light comes into a
// room through its windows and doors, fades toward the back wall, and it is dusky under trees, porches and parked cars.
//
// What each point stores (4 half floats): xyz = which way the open sky lies, w = how much of it. That is the first two
// bands of spherical harmonics of "is there sky that way"; the colours are applied when a surface reads it, so dawn,
// storms and night need nothing redone. A second value holds whether the sun reaches the point, for sunlight thrown back
// by floors and walls.
(function () {
  const NX = 96, NY = 24, CELL = 0.75, COLS = 6, ROWS = 4, TW = NX * COLS, TH = NX * ROWS;
  const R = 54, DEPTH = 170, SNAP = 6; // metres: half width of the depth map, how far up it looks; grid moves in steps of 6 cells

  const FULL_VS = `#version 300 es
precision highp float;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec3 uOrg; // the grid's lowest corner
out vec4 o;
// the point of the grid that this pixel stands for
vec3 cellOf() { ivec2 c = ivec2(gl_FragCoord.xy); ivec2 t = c / ${NX}; return vec3(float(c.x % ${NX}), float(t.y * ${COLS} + t.x), float(c.y % ${NX})); }`;
  // walls, floors, furniture and cars go in as the solid boxes the game already keeps for bumping into things: thousands of
  // them in a single draw. Only big shapes with no such box (pitched roofs, tree crowns) are drawn for themselves.
  const BOX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 iA; // middle x y z, half length
layout(location = 1) in vec4 iB; // half height, half width, cos, sin
uniform mat4 uLS;
const vec3 V[8] = vec3[8](vec3(-1, -1, -1), vec3(1, -1, -1), vec3(1, 1, -1), vec3(-1, 1, -1), vec3(-1, -1, 1), vec3(1, -1, 1), vec3(1, 1, 1), vec3(-1, 1, 1));
const int I[36] = int[36](0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2);
void main() { vec3 v = V[I[gl_VertexID]] * vec3(iA.w, iB.x, iB.y); gl_Position = uLS * vec4(iA.x + iB.z * v.x + iB.w * v.z, iA.y + v.y, iA.z - iB.w * v.x + iB.z * v.z, 1.0); }`;
  const BOX_FS = `#version 300 es
precision highp float;
void main() {}`;
  const MAXB = 12000;
  const TEST_FS = COMMON + `
uniform sampler2D uDepth, uGround; uniform mat4 uLS; uniform vec3 uDir; uniform float uSunPass;
void main() {
  vec3 c = cellOf(), p = uOrg + (c + 0.5) * ${CELL.toFixed(3)};
  float g = texture(uGround, (c.xz + 0.5) / ${NX}.0).r; p.y = max(p.y, g + 0.35); // points inside the land speak for the surface above them
  vec4 l = uLS * vec4(p, 1.0); vec3 q = l.xyz * 0.5 + 0.5;
  float vis = q.z - 0.0009 > texture(uDepth, q.xy).r ? 0.0 : 1.0;
  o = uSunPass > 0.5 ? vec4(vis) : vec4(uDir * vis, vis);
}`;
  const MIX_FS = COMMON + `
uniform sampler2D uAcc; uniform float uN;
void main() { vec4 a = texelFetch(uAcc, ivec2(gl_FragCoord.xy), 0) / uN; o = vec4(a.xyz * 1.5, a.w * 0.5); }`;
  // the grid has moved: carry what is known over to the new place
  const MOVE_FS = COMMON + `
uniform sampler2D uOld, uNew; uniform vec3 uShift;
void main() {
  ivec3 c = ivec3(cellOf() + uShift + 0.5);
  if (c.x < 0 || c.y < 0 || c.z < 0 || c.x >= ${NX} || c.y >= ${NY} || c.z >= ${NX}) o = texelFetch(uNew, ivec2(gl_FragCoord.xy), 0);
  else o = texelFetch(uOld, ivec2(c.x + (c.y % ${COLS}) * ${NX}, c.z + (c.y / ${COLS}) * ${NX}), 0);
}`;

  // for the surface shader: how much sky a point sees, read smoothly from the eight nearest grid points
  const GLSL = `
#define SKYLIGHT 1
#define SL_CELL ${CELL.toFixed(3)}
uniform int uSlOn;
uniform sampler2D uSlVis, uSlSun;
uniform vec3 uSlOrg;
uniform vec2 uSlK; // x: least share of sky light anywhere, y: strength
vec4 skyFetch(sampler2D t, vec3 g) {
  float y0 = floor(g.y - 0.5), f = g.y - 0.5 - y0; y0 = clamp(y0, 0.0, ${NY - 1}.0); float y1 = min(y0 + 1.0, ${NY - 1}.0);
  vec2 xz = clamp(g.xz, vec2(0.5), vec2(${NX - 0.5}));
  vec2 a = (xz + vec2(mod(y0, ${COLS}.0), floor(y0 / ${COLS}.0)) * ${NX}.0) / vec2(${TW}.0, ${TH}.0), b = (xz + vec2(mod(y1, ${COLS}.0), floor(y1 / ${COLS}.0)) * ${NX}.0) / vec2(${TW}.0, ${TH}.0);
  return mix(texture(t, a), texture(t, b), f);
}
// w of the answer: 1 inside the grid, fading to 0 at its edge
float skyInside(vec3 p) { vec3 g = (p - uSlOrg) / ${CELL.toFixed(3)}; vec3 e = min(g, vec3(${NX}.0, ${NY}.0, ${NX}.0) - g); return clamp(min(min(e.x, e.z) / 6.0, e.y / 2.0), 0.0, 1.0); }`;

  class SkyLight {
    constructor(r) {
      this.r = r; const gl = this.gl = r.gl; this.ok = false; this.on = true; this.size = 768;
      this.org = [1e9, 0, 0]; this.pubOrg = null; this.dir = 0; this.n = 0; this.rounds = 0; this.list = []; this.tick = 0; this.dirty = 0; this.fade = 0; this.ground = new Float32Array(NX * NX); this.row = 0;
      if (!r.canHdr) return;
      try {
        this.pTest = r._compile(FULL_VS, TEST_FS, 'SkyTest'); this.pMix = r._compile(FULL_VS, MIX_FS, 'SkyMix'); this.pMove = r._compile(FULL_VS, MOVE_FS, 'SkyMove');
        const mk = () => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, TW, TH, 0, gl.RGBA, gl.HALF_FLOAT, null); this._par(gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f }; };
        this.acc = mk(); this.tgt = mk(); this.pub = mk(); this.tmp = mk(); this.sunT = mk(); this.sun = mk(); this.sunTmp = mk();
        this.gTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.gTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NX, NX, 0, gl.RED, gl.FLOAT, this.ground); this._par(gl.LINEAR);
        this.dTex = gl.createTexture(); this.dFbo = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, this.dTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.size, this.size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); this._par(gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.dFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.dTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
        this.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, this.acc.f); this.ok = this.ok && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.vao = gl.createVertexArray();
        this.pBox = r._compile(BOX_VS, BOX_FS, 'SkyBox'); this.boxData = new Float32Array(MAXB * 8); this.boxes = 0; this.bVao = gl.createVertexArray(); this.bBuf = gl.createBuffer(); gl.bindVertexArray(this.bVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.bBuf); gl.bufferData(gl.ARRAY_BUFFER, this.boxData.byteLength, gl.DYNAMIC_DRAW);
        for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null);
      } catch (e) { console.warn('sky light off:', e.message); this.ok = false; }
      this.dirs = []; const N = SkyLight.DIRS, ga = Math.PI * (3 - Math.sqrt(5)); // evenly spread over the upper half, taken in a mixed order
      for (let i = 0; i < N; i++) { const k = (i * 29) % N, y = (k + 0.5) / N, q = Math.sqrt(1 - y * y), a = k * ga; this.dirs.push([Math.cos(a) * q, y, Math.sin(a) * q]); }
      this.cam = new Z.S.OrthographicCamera(-R, R, R, -R, 0.5, DEPTH * 1.6); this.ls = new Z.M.Matrix4(); this.look = new Z.M.Vector3();
    }
    _par(f) { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    get active() { return this.ok && this.on && !!this.pubOrg; }
    changed(x, z) { if (this.pubOrg && Math.abs(x - this.org[0] - NX * CELL / 2) < 30 && Math.abs(z - this.org[2] - NX * CELL / 2) < 30) this.again = 1; }


    _want(cam) { const s = SNAP * CELL, h = NX * CELL / 2; return [Math.round(cam.x / s) * s - h, Math.round((cam.y - 0.4 * NY * CELL) / 1.5) * 1.5, Math.round(cam.z / s) * s - h]; }
    *_collecting(scene) { let left = 700; this.scene = scene; // everything solid near the grid, whatever direction it is in
      const L = this.list; L.length = 0; const cx = this.org[0] + NX * CELL / 2, cz = this.org[2] + NX * CELL / 2;
      const walk = function* (o) {
        if (--left < 0) { left = 700; yield; }
        if (!o.visible) return; const ud = o.userData, e = o.matrixWorld.elements;
        if (ud) { if (ud.shadowOnly === 'near' || ud.noSky || ud.shelf || o._bk || (ud.batch && !ud.sky)) return; if (ud.cullDist > 0 || ud.lodMax > 0 || ud.lodMin > 0) { const d = Math.hypot(e[12] - cx, e[14] - cz); if (ud.lodMax > 0 && d > Math.max(ud.lodMax, 20) || (ud.lodMin > 0 && d < ud.lodMin) || (ud.cullDist > 0 && d > Math.max(ud.cullDist, 60))) return; } }
        if (o.isMesh && !o.isSkinnedMesh && o.geometry) {
          const m = Array.isArray(o.material) ? o.material[0] : o.material;
          if (m && o.castShadow && !m.transparent && !m._terrainSplat && !m.isShaderMaterial && !m.polygonOffset && m.blending !== 2) {
            const g = o.geometry; if (o.isInstancedMesh) L.push(o); else { if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere, x = e[12] + b.center.x, z = e[14] + b.center.z, r = b.radius; if (r > 4 && r < 200 && Math.hypot(x - cx, z - cz) < 48 + r * 0.7) L.push(o); }
          }
        }
        const ch = o.children; for (let i = 0; i < ch.length; i++) if (ch[i].children.length || ch[i].isMesh) yield* walk(ch[i]);
      };
      yield* walk(scene); yield; this._boxes(cx, cz);
    }
    // all at once when there is nothing to show yet, else a part each frame; true once the list is whole
    _collect(scene, all) { const g = this._coll || (this._coll = this._collecting(scene)); let d; do d = g.next().done; while (!d && all); if (d) this._coll = null; return d; }
    _boxes(cx, cz) {
      const at = Z.World.colsAt, D = this.boxData, seen = (this._stamp = (this._stamp | 0) + 1); let n = 0;
      for (let i = -52; i <= 52; i += 4) for (let j = -52; j <= 52; j += 4) {
        const a = at(cx + i, cz + j); if (!a) continue;
        for (const c of a) {
          if (c._sl === seen || c.off || c.debris || c.rubble || c.mat === 'glass' || c.t === 'r' || n >= MAXB) continue; c._sl = seen;
          const k = n * 8; let hx, hy, hz;
          if (c.t === 'f') { hx = c.hx != null ? c.hx : (c.x1 - c.x0) / 2; hz = c.hz != null ? c.hz : (c.z1 - c.z0) / 2; hy = 0.1; D[k + 1] = c.y - 0.1; D[k] = c.hx != null ? c.x : (c.x0 + c.x1) / 2; D[k + 2] = c.hx != null ? c.z : (c.z0 + c.z1) / 2; }
          else {
            const y0 = Math.max(-60, c.y0), y1 = Math.min(200, c.y1); hy = (y1 - y0) / 2; if (!(hy > 0.12)) continue; D[k + 1] = (y0 + y1) / 2;
            if (c.t === 'c') { hx = hz = c.r * 0.85; D[k] = c.x; D[k + 2] = c.z; } else if (c.t === 'obb') { hx = c.hx; hz = c.hz; D[k] = c.x; D[k + 2] = c.z; } else { hx = (c.x1 - c.x0) / 2; hz = (c.z1 - c.z0) / 2; D[k] = (c.x0 + c.x1) / 2; D[k + 2] = (c.z0 + c.z1) / 2; }
            if (Math.min(hx, hz) < 0.06 && c.mat === 'metal') continue; // wire fences let light through
          }
          if (!(hx * hy * hz > 0.002)) continue;
          // (loose pieces are left out above: they are kept as the upright box they fit in, which would stand there as a block of darkness)
          D[k + 3] = hx; D[k + 4] = hy; D[k + 5] = hz; const rot = c.cos != null && (c.t === 'obb' || c.hx != null); D[k + 6] = rot ? c.cos : 1; D[k + 7] = rot ? c.sin : 0; n++;
        }
      }
      this.boxes = n; const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.bBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 8); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }
    _begin() { this.dir = 0; this.n = 0; this.row = 0; const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.acc.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    _rows(k) { const W = Z.World, o = this.org, G = this.ground; const end = Math.min(NX, this.row + k); for (let j = this.row; j < end; j++) for (let i = 0; i < NX; i += 2) { const h = W.heightAt(o[0] + (i + 1) * CELL, o[2] + (j + 0.5) * CELL); G[j * NX + i] = G[j * NX + i + 1] = h; } this.row = end; if (end >= NX) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.gTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NX, NX, gl.RED, gl.FLOAT, G); } }
    _quad(p, to, org) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, TW, TH); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.useProgram(p.p); if (p.u.uOrg) gl.uniform3f(p.u.uOrg, org[0], org[1], org[2]); gl.bindVertexArray(this.vao); }
    _tex(unit, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }
    _look(d) { // the depth map along direction d
      // streets left behind are thrown away while a round is still going: drawing them again would bring their buffers back
      { const L = this.list; let n = 0; for (let i = 0; i < L.length; i++) { let q = L[i]; while (q.parent) q = q.parent; if (q === this.scene) L[n++] = L[i]; } L.length = n; }
      const gl = this.gl, c = this.cam, cx = this.org[0] + NX * CELL / 2, cy = this.org[1] + NY * CELL / 2, cz = this.org[2] + NX * CELL / 2;
      c.position.set(cx + d[0] * DEPTH, cy + d[1] * DEPTH, cz + d[2] * DEPTH); this.look.set(cx, cy, cz); c.up.set(0, d[1] > 0.99 ? 0 : 1, d[1] > 0.99 ? 1 : 0); c.lookAt(this.look); c.updateMatrixWorld(true); this.ls.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); this.r._drawDepth(this.dFbo, this.size, this.ls, this.list, true);
      gl.useProgram(this.pBox.p); gl.uniformMatrix4fv(this.pBox.u.uLS, false, this.ls.elements); gl.bindVertexArray(this.bVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.boxes); gl.bindVertexArray(null);
    }
    _test(to, d, sun) {
      const gl = this.gl, p = this.pTest; this._quad(p, to, this.org); if (sun) gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); }
      this._tex(0, this.dTex, p.u.uDepth); this._tex(1, this.gTex, p.u.uGround); gl.uniformMatrix4fv(p.u.uLS, false, this.ls.elements); gl.uniform3f(p.u.uDir, d[0], d[1], d[2]); gl.uniform1f(p.u.uSunPass, sun ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    _finish() { // a full round of directions is in: fold it into the average, carry the shown grid over if it moved
      const gl = this.gl; this.rounds = this.dirty ? 1 : Math.min(4, this.rounds + 1); this.dirty = 0;
      this._quad(this.pMix, this.tgt, this.org); const k = 1 / this.rounds; if (k < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, k); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } else gl.disable(gl.BLEND);
      this._tex(0, this.acc.t, this.pMix.u.uAcc); gl.uniform1f(this.pMix.u.uN, this.n); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
      const a = this.org, b = this.pubOrg;
      if (!b || a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) {
        const sh = b ? [(a[0] - b[0]) / CELL, (a[1] - b[1]) / CELL, (a[2] - b[2]) / CELL] : [1e5, 0, 0], p = this.pMove;
        for (const [old, nw, tmp] of [['pub', 'tgt', 'tmp'], ['sun', 'sunT', 'sunTmp']]) { this._quad(p, this[tmp], a); this._tex(0, this[old].t, p.u.uOld); this._tex(1, this[nw].t, p.u.uNew); gl.uniform3f(p.u.uShift, sh[0], sh[1], sh[2]); gl.drawArrays(gl.TRIANGLES, 0, 3); const t = this[old]; this[old] = this[tmp]; this[tmp] = t; }
        this.pubOrg = a.slice();
      }
      this.fade = 30;
    }
    _ease() { // the shown grid slides to the new one over half a second, so nothing pops
      if (this.fade <= 0) return; this.fade--; const gl = this.gl, k = this.fade === 0 ? 1 : 0.14, p = this.pMove;
      for (const [to, from] of [[this.pub, this.tgt], [this.sun, this.sunT]]) { this._quad(p, to, this.pubOrg); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, k); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); this._tex(0, from.t, p.u.uOld); this._tex(1, from.t, p.u.uNew); gl.uniform3f(p.u.uShift, 0, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.disable(gl.BLEND);
    }
    // one frame's worth of work. sun: direction to the sun or moon. k: how many directions to do at once
    step(scene, cam, sun, k = 1) {
      if (!this.ok || !this.on || !Z.World || !Z.World.heightAt) return;
      const gl = this.gl, want = this._want(cam), far = !this.pubOrg || Math.hypot(want[0] - this.pubOrg[0], want[2] - this.pubOrg[2]) > 24 || Math.abs(want[1] - this.pubOrg[1]) > 5;
      if (this.dir === 0 && this.n === 0) {
        if (!this._coll || far) if (want[0] !== this.org[0] || want[1] !== this.org[1] || want[2] !== this.org[2]) { this.org = want; this.row = 0; this.rounds = 0; this._moving = true; this._coll = null; }
        if (this.row < NX) { this._rows(!this.pubOrg ? NX : far ? 20 : 8); if (this.row < NX) { this._done(); return; } }
        else if (!this._coll && !this._moving && this.rounds >= 4 && !this.again && (this.tick++ % 90)) { this._ease(); this._done(); return; } // settled: one round now and then for doors and falling walls
        if (this.pubOrg && !this._same()) this.fade = 0; // the shown grid belongs to the old place until this round is in
        if (!this._collect(scene, far)) { if (this._same()) this._ease(); this._done(); return; }
        if (this.again) { this.again = 0; this.dirty = 1; } // the world changed nearby: what was learned before no longer counts
        const row = this.row; this._begin(); this.row = row; this._moving = false;
      }
      if (far) k = Math.max(k, 6);
      if (this._idle && !far && (this._sk = (this._sk | 0) + 1) % 2) { if (this._same()) this._ease(); this._done(); return; }
      for (; k > 0 && this.dir < this.dirs.length; k--) { const d = this.dirs[this.dir++]; this._look(d); this._test(this.acc, d, false); this.n++; }
      if (this.dir >= this.dirs.length) { if (sun && sun[1] > 0.02) { this._look(sun); this._test(this.sunT, sun, true); } this._finish(); this.dir = 0; this.n = 0; this._idle = this.rounds >= 2; }
      else if (this._same()) this._ease();
      this._done();
    }
    _same() { const a = this.org, b = this.pubOrg; return !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }
    _done() { const gl = this.gl, s = this.r._glState; gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.disable(gl.BLEND); s.depthTest = 1; s.depthWrite = 1; s.blend = 0; s.cull = 1; }
    // everything at once, for the end of a loading screen
    prime(scene, cam, sun) { if (!this.ok || !this.on) return; this._coll = null; this.dir = this.n = 0; this.pubOrg = null; this.org = [1e9, 0, 0]; for (let i = 0; i < 40 && !this.pubOrg; i++) this.step(scene, cam, sun, 12); this.fade = 1; }
    reset() { this._coll = null; this.pubOrg = null; this.org = [1e9, 0, 0]; this.dir = this.n = 0; this.list.length = 0; }
    bind(pr, unit) { // for the surface shader
      const gl = this.gl, on = this.active; gl.uniform1i(pr.u.uSlOn, on ? 1 : 0); gl.uniform1i(pr.u.uSlVis, unit); gl.uniform1i(pr.u.uSlSun, unit + 1); if (!on) return;
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, this.pub.t); gl.activeTexture(gl.TEXTURE0 + unit + 1); gl.bindTexture(gl.TEXTURE_2D, this.sun.t); const o = this.pubOrg; gl.uniform3f(pr.u.uSlOrg, o[0], o[1], o[2]); gl.uniform2f(pr.u.uSlK, this.least != null ? this.least : 0.05, this.strength != null ? this.strength : 1);
    }
  }
  SkyLight.DIRS = 48; SkyLight.GLSL = GLSL; SkyLight.GRID = { NX, NY, CELL, TW, TH, COLS };
  Z.SkyLight = SkyLight;
})();
