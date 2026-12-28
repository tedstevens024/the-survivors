// Headless play-test harness for The Survivors (Node): runs the real game scripts in jsdom with stand-ins for
// WebGL2, canvas 2D, Web Audio and the terrain Worker. Drives frames with fake time and records script errors,
// non-finite (NaN) uniforms, draw calls, GPU objects and CPU time per frame. It cannot compile shaders or show pixels.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { JSDOM } = require('jsdom');

const ROOT = process.env.GAME_ROOT || path.join(__dirname, '..');
const JS = path.join(ROOT, 'public/js');

function makeHarness(opts = {}) {
  const rawHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scripts = [...rawHtml.matchAll(/<script src="\/js\/([^"]+)"><\/script>/g)].map(m => m[1]);
  const inline = rawHtml.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/)[1];
  const html = rawHtml.replace(/<script[\s\S]*?<\/script>/g, '');
  const errors = [], consoleErrs = [], glIssues = new Map();
  const issue = (k, detail) => { const r = glIssues.get(k) || { n: 0, ex: detail, stack: new Error().stack.split('\n').slice(3, 12).join('\n'), at: now }; r.n++; glIssues.set(k, r); };
  let now = 1000;
  const dom = new JSDOM(html, { url: 'http://127.0.0.1:5173/', runScripts: 'outside-only', pretendToBeVisual: false });
  const w = dom.window;
  const shaderLog = new Set(); // every shader source the game hands to WebGL (tests/shaders.cjs compiles them)
  // ---- time
  w.performance.now = () => now;
  const realDateNow = Date.now; const t0 = realDateNow();
  w.Date.now = () => t0 + now;
  let rafQ = [], rafId = 1; const tasks = [];
  w.requestAnimationFrame = (cb) => { rafQ.push([rafId, cb]); return rafId++; };
  w.cancelAnimationFrame = (id) => { rafQ = rafQ.filter(r => r[0] !== id); };
  const timers = [];
  w.setTimeout = (cb, ms = 0, ...a) => { const id = rafId++; timers.push({ id, at: now + (+ms || 0), cb, a }); return id; };
  w.clearTimeout = (id) => { const i = timers.findIndex(t => t.id === id); if (i >= 0) timers.splice(i, 1); };
  w.setInterval = (cb, ms = 0) => { const id = rafId++; const t = { id, at: now + ms, cb, every: Math.max(1, ms) }; timers.push(t); return id; };
  w.clearInterval = w.clearTimeout;
  // ---- console capture
  const origErr = console.error;
  w.console.error = (...a) => { consoleErrs.push(a.map(x => (x && x.stack) || String(x)).join(' ').slice(0, 600)); };
  w.console.warn = (...a) => { consoleErrs.push('warn: ' + a.map(String).join(' ').slice(0, 300)); };
  w.console.log = () => {};
  w.addEventListener('error', (e) => { errors.push((e.error && e.error.stack) || e.message); });
  // ---- layout-ish
  Object.defineProperty(w, 'innerWidth', { value: 1600, configurable: true });
  Object.defineProperty(w, 'innerHeight', { value: 900, configurable: true });
  w.devicePixelRatio = 1;
  w.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, right: 1600, bottom: 900, width: 1600, height: 900, x: 0, y: 0 }; };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} });
  w.HTMLCanvasElement.prototype.requestPointerLock = function () { lockEl = this; w.document.dispatchEvent(new w.Event('pointerlockchange')); return Promise.resolve(); };
  let lockEl = null;
  Object.defineProperty(w.document, 'pointerLockElement', { get: () => lockEl, configurable: true });
  w.document.exitPointerLock = () => { lockEl = null; };
  w.HTMLMediaElement && (w.HTMLMediaElement.prototype.play = () => Promise.resolve());
  w.navigator.getGamepads = () => [];
  w.Element.prototype.scrollIntoView = function () {};
  // ---- fake 2D context
  const ctx2dProto = {
    createImageData(a, b) { const W = typeof a === 'object' ? a.width : a, H = typeof a === 'object' ? a.height : b; return { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }; },
    putImageData(img) { if (globalThis.__putImageHook) globalThis.__putImageHook(img); }, // lets texture tests fingerprint painted pixels
    getImageData(x, y, W, H) { return { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }; },
    measureText(t) { return { width: String(t).length * 7, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }; },
    createLinearGradient() { return { addColorStop() {} }; }, createRadialGradient() { return { addColorStop() {} }; }, createConicGradient() { return { addColorStop() {} }; },
    createPattern() { return {}; }, getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; }, isPointInPath() { return false; }, getLineDash() { return []; },
  };
  function make2d(canvas) {
    const store = { canvas };
    return new Proxy(store, { get(t, k) { if (k in t) return t[k]; if (k in ctx2dProto) return ctx2dProto[k]; return () => {}; }, set(t, k, v) { t[k] = v; return true; } });
  }
  // ---- fake WebGL2
  const glStats = { draws: 0, tris: 0, created: {}, deleted: {}, frameDraws: [], bufferBytes: 0, texUploads: 0, programsUsed: 0 };
  const constCache = new Map(); let constN = 0x8000;
  const K = (name) => { if (!constCache.has(name)) constCache.set(name, constN++); return constCache.get(name); };
  const live = { buffer: new Set(), texture: new Set(), vertexArray: new Set(), framebuffer: new Set(), renderbuffer: new Set(), program: new Set(), shader: new Set(), query: new Set() };
  let objId = 1;
  function makeGL(canvas, attrs) {
    const state = { program: null, vao: null };
    const progSrc = new Map();
    const shaderSrc = new Map();
    const uniformLocs = new Map(); // loc -> {name,type,size}
    const create = (kind) => () => { const o = { __kind: kind, __id: objId++ }; live[kind] && live[kind].add(o); glStats.created[kind] = (glStats.created[kind] || 0) + 1; return o; };
    const del = (kind) => (o) => { if (!o) return; if (live[kind] && !live[kind].has(o)) issue('double/foreign delete ' + kind); live[kind] && live[kind].delete(o); glStats.deleted[kind] = (glStats.deleted[kind] || 0) + 1; };
    const checkNaN = (name, arr) => { if (!arr) return; for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) { issue('non-finite uniform ' + name, [...arr].slice(0, 16)); return; } };
    const uni = (n) => (loc, ...v) => { if (loc == null) return; const u = uniformLocs.get(loc); if (!u) { issue('uniform loc from other program'); return; } if (u.prog !== state.program) issue('uniform set on non-current program: ' + u.name); for (const x of v) if (typeof x === 'number' && !Number.isFinite(x)) issue('non-finite uniform ' + u.name, v); };
    const univ = (n) => (loc, a, b) => { if (loc == null) return; const u = uniformLocs.get(loc); const arr = (n.startsWith('Matrix')) ? b : a; if (!u) { issue('uniform loc from other program'); return; } if (u.prog !== state.program) issue('uniform set on non-current program: ' + u.name); const per = { '1f': 1, '2f': 2, '3f': 3, '4f': 4, '1i': 1, '2i': 2, '3i': 3, '4i': 4, Matrix3f: 9, Matrix4f: 16, Matrix2f: 4 }[n]; if (arr && per && arr.length % per) issue('uniform array length mismatch ' + u.name + ' (' + n + ', len ' + arr.length + ')'); checkNaN(u.name, arr); };
    const fns = {
      canvas, drawingBufferWidth: 1600, drawingBufferHeight: 900,
      getContextAttributes: () => Object.assign({ alpha: false, antialias: false, depth: true, stencil: false }, attrs || {}),
      isContextLost: () => false,
      getExtension: (n) => n === 'WEBGL_multi_draw' ? { multiDrawElementsWEBGL: (mode, C, c0, type, O, o0, n) => { if (!state.program) issue('draw with no program'); if (!(n > 0)) issue('multi draw of ' + n); glStats.draws++; for (let i = 0; i < n; i++) { if (!(C[c0 + i] > 0) || !(O[o0 + i] >= 0)) issue('multi draw run ' + C[c0 + i] + ' at ' + O[o0 + i]); glStats.tris += C[c0 + i] / 3; } } } : ({ MAX_TEXTURE_MAX_ANISOTROPY_EXT: K('MAX_ANISO'), TEXTURE_MAX_ANISOTROPY_EXT: K('ANISO') }),
      getSupportedExtensions: () => ['EXT_color_buffer_float', 'EXT_texture_filter_anisotropic', 'OES_texture_float_linear'],
      getParameter: (p) => { if (p === K('MAX_ANISO')) return 16; if (p === K('VERSION')) return 'WebGL 2.0 (fake)'; if (p === K('RENDERER') || p === K('VENDOR') || p === K('SHADING_LANGUAGE_VERSION')) return 'fake'; if (p === K('VIEWPORT') || p === K('SCISSOR_BOX')) return new Int32Array([0, 0, 1600, 900]); if (p === K('MAX_SAMPLES')) return 4; return 4096; },
      getError: () => 0,
      createShader: (type) => { const o = create('shader')(); o.type = type; return o; }, deleteShader: del('shader'),
      shaderSource: (s, src) => { shaderSrc.set(s, src); s.src = src; shaderLog.add(src); },
      compileShader: () => {}, getShaderParameter: () => true, getShaderInfoLog: () => '',
      createProgram: create('program'), deleteProgram: del('program'),
      attachShader: (p, s) => { const a = progSrc.get(p) || []; a.push(s.src || ''); progSrc.set(p, a); },
      linkProgram: (p) => {
        const src = (progSrc.get(p) || []).join('\n').replace(/\/\/.*$/gm, '');
        const us = [], seen = new Set();
        for (const m of src.matchAll(/^\s*uniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+(\w+)\s*(\[\s*(\w+)\s*\])?\s*;/gm)) { if (seen.has(m[2])) continue; seen.add(m[2]); us.push({ type: m[1], name: m[3] ? m[2] + '[0]' : m[2], size: m[3] ? (parseInt(m[4]) || 4) : 1 }); }
        const as = [], seenA = new Set();
        const vs = (progSrc.get(p) || [])[0] || '';
        for (const m of vs.replace(/\/\/.*$/gm, '').matchAll(/^\s*(?:layout\s*\([^)]*\)\s*)?in\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+(\w+)\s*;/gm)) { if (!seenA.has(m[2])) { seenA.add(m[2]); as.push({ type: m[1], name: m[2] }); } }
        p.__u = us; p.__a = as;
      },
      getProgramParameter: (p, k) => { if (k === K('ACTIVE_UNIFORMS')) return (p.__u || []).length; if (k === K('ACTIVE_ATTRIBUTES')) return (p.__a || []).length; return true; },
      getProgramInfoLog: () => '',
      getActiveUniform: (p, i) => p.__u && p.__u[i] ? { name: p.__u[i].name, size: p.__u[i].size, type: 0 } : null,
      getActiveAttrib: (p, i) => p.__a && p.__a[i] ? { name: p.__a[i].name, size: 1, type: 0 } : null,
      getUniformLocation: (p, name) => { const base = name.replace(/\[0\]$/, ''); const u = (p.__u || []).find(x => x.name === name || x.name === base + '[0]' || x.name === base); if (!u) { const m = name.match(/^(\w+)\[(\d+)\]$/); if (m && (p.__u || []).find(x => x.name === m[1] + '[0]')) { const loc = { name }; uniformLocs.set(loc, { name, prog: p }); return loc; } return null; } p.__locs = p.__locs || {}; if (!p.__locs[name]) { const loc = { name }; uniformLocs.set(loc, { name, prog: p }); p.__locs[name] = loc; } return p.__locs[name]; },
      getAttribLocation: (p, name) => (p.__a || []).findIndex(a => a.name === name),
      useProgram: (p) => { state.program = p; },
      createBuffer: create('buffer'), deleteBuffer: del('buffer'),
      bindBuffer: (t, b) => { if (b && live.buffer && !live.buffer.has(b)) issue('bind of deleted buffer'); state.bound = b; },
      bufferData: (t, d, u) => { if (state.bound) state.bound.__data = d; if (d && d.byteLength != null) { glStats.bufferBytes += d.byteLength; if (d instanceof Float32Array && opts.checkNaNBuffers) { for (let i = 0; i < d.length; i += 7) if (!Number.isFinite(d[i])) { issue('non-finite vertex data'); break; } } } },
      bufferSubData: () => {},
      createTexture: create('texture'), deleteTexture: del('texture'),
      texImage2D: () => { glStats.texUploads++; }, texSubImage2D: () => {}, texImage3D: () => {}, texStorage2D: () => {},
      createVertexArray: create('vertexArray'), deleteVertexArray: del('vertexArray'), bindVertexArray: (v) => { if (v && live.vertexArray && !live.vertexArray.has(v)) issue('bind of deleted vertex array'); state.vao = v; },
      createFramebuffer: create('framebuffer'), deleteFramebuffer: del('framebuffer'),
      createRenderbuffer: create('renderbuffer'), deleteRenderbuffer: del('renderbuffer'),
      checkFramebufferStatus: () => K('FRAMEBUFFER_COMPLETE'),
      createQuery: create('query'), deleteQuery: del('query'), getQueryParameter: () => 0,
      fenceSync: () => ({}), clientWaitSync: () => K('ALREADY_SIGNALED'), deleteSync: () => {},
      readPixels: () => {},
      drawElements: (mode, count, type, off) => { if (!state.program) issue('draw with no program'); if (!(count > 0)) issue('drawElements count ' + count); glStats.draws++; glStats.tris += count / 3; },
      drawArrays: (mode, first, count) => { if (!state.program) issue('draw with no program'); if (!(count > 0)) issue('drawArrays count ' + count); glStats.draws++; glStats.tris += count / 3; },
      drawElementsInstanced: (mode, count, type, off, inst) => { glStats.draws++; glStats.tris += count / 3 * inst; if (!(inst > 0)) issue('instanced draw with ' + inst + ' instances'); },
      drawArraysInstanced: (mode, f, count, inst) => { glStats.draws++; glStats.tris += count / 3 * inst; },
    };
    for (const n of ['1f', '2f', '3f', '4f', '1i', '2i', '3i', '4i', '1ui']) fns['uniform' + n] = uni(n);
    for (const n of ['1f', '2f', '3f', '4f', '1i', '2i', '3i', '4i', 'Matrix2f', 'Matrix3f', 'Matrix4f']) fns['uniform' + n + 'v'] = univ(n);
    return new Proxy(fns, { get(t, k) { if (k in t) return t[k]; if (typeof k === 'string' && /^[A-Z0-9_]+$/.test(k)) return K(k); if (typeof k === 'symbol') return undefined; return () => {}; } });
  }
  w.HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (this.__ctx) return this.__ctx;
    if (type === '2d') return (this.__ctx = make2d(this));
    if (type === 'webgl2') return (this.__ctx = makeGL(this, attrs));
    return null;
  };
  w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
  // ---- fake WebAudio (deep proxy)
  const audioStats = { nodes: 0 };
  function deep(name) {
    const fn = function () {};
    const cache = {};
    return new Proxy(fn, {
      get(t, k) {
        if (k in cache) return cache[k];
        if (k === Symbol.toPrimitive) return () => 0;
        if (typeof k === 'symbol') return undefined;
        if (k === 'then') return undefined;
        if (['value', 'currentTime', 'length', 'duration', 'numberOfChannels', 'minValue', 'maxValue', 'defaultValue', 'channelCount'].includes(k)) return k === 'currentTime' ? now / 1000 : k === 'sampleRate' ? 48000 : 0;
        if (k === 'sampleRate') return 48000;
        if (k === 'state') return 'running';
        if (k === 'createBuffer') return (ch, len, rate) => { audioStats.nodes++; const data = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: (i) => data[i], copyToChannel() {}, copyFromChannel() {} }; };
        if (k === 'resume' || k === 'suspend' || k === 'close') return () => Promise.resolve();
        if (k === 'decodeAudioData') return () => Promise.resolve(deep('buf'));
        if (k === 'getByteFrequencyData' || k === 'getFloatTimeDomainData' || k === 'getByteTimeDomainData' || k === 'getFloatFrequencyData') return () => {};
        if (k === 'frequencyBinCount' || k === 'fftSize') return 1024;
        if (k === 'connect') return (x) => x || deep('n');
        if (typeof k === 'string' && k.startsWith('create')) return () => { audioStats.nodes++; return deep(k); };
        const c = deep(name + '.' + k); cache[k] = c; return c;
      },
      set(t, k, v) { cache[k] = v; return true; },
      apply() { return deep(name + '()'); },
      construct() { return deep(name + ' new'); },
    });
  }
  w.AudioContext = function () { return deep('ctx'); };
  w.webkitAudioContext = w.AudioContext;
  // ---- fake Worker
  const workerStats = { posted: 0, replied: 0 };
  w.Worker = class {
    constructor(url) {
      const file = path.join(ROOT, 'public', url.replace(/^\//, ''));
      const self = { postMessage: (d) => { workerStats.replied++; tasks.push(() => this.onmessage && this.onmessage({ data: d })); } };
      const ctx = vm.createContext({ self, Math, Float32Array, Uint8Array, Int32Array, console });
      vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: url });
      this._self = self;
    }
    postMessage(d) { workerStats.posted++; tasks.push(() => { try { this._self.onmessage({ data: d }); } catch (e) { errors.push('worker: ' + e.stack); } }); }
    terminate() {}
  };
  w.localStorage.clear(); w.sessionStorage.clear();
  // opts.storage: { local: {k: v}, session: {k: v} } carried over from an earlier page, as a reload would keep them
  if (opts.storage) { for (const k in opts.storage.local || {}) w.localStorage.setItem(k, opts.storage.local[k]); for (const k in opts.storage.session || {}) w.sessionStorage.setItem(k, opts.storage.session[k]); }
  // opts.seed: the game's Math.random becomes a seeded generator (mulberry32) before any script loads, so a run can be
  // replayed exactly. Each harness gets its own generator.
  if (opts.seed != null) {
    let a = (+opts.seed >>> 0) || 1;
    w.Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // ---- load scripts
  for (const f of scripts) {
    const src = fs.readFileSync(path.join(JS, f), 'utf8');
    try { w.eval(src + '\n//# sourceURL=' + f); } catch (e) { errors.push('load ' + f + ': ' + e.stack); }
  }
  // Game time stands still within a frame (performance.now only moves between frames). Code that limits its own work
  // by the clock, like chunk streaming's time slices, needs a clock that moves: withRealClock lends it one.
  const withRealClock = (fn) => {
    const frozen = w.performance.now, f0 = frozen(), t0 = Number(process.hrtime.bigint()) / 1e6;
    w.performance.now = () => f0 + (Number(process.hrtime.bigint()) / 1e6 - t0);
    try { return fn(); } finally { w.performance.now = frozen; }
  };
  if (opts.realStreamClock && w.Z.World && w.Z.World.stream) {
    const stream = w.Z.World.stream;
    w.Z.World.stream = function (...a) { return withRealClock(() => stream.apply(this, a)); };
  }
  const H = {
    w, Z: w.Z, withRealClock, shaderLog, errors, consoleErrs, glIssues, glStats, live, audioStats, workerStats,
    get now() { return now; },
    async boot() { try { w.eval(inline); } catch (e) { errors.push('inline: ' + e.stack); } for (let i = 0; i < 200 && !(w.Z.Game && w.Z.Game.state === 'title') ; i++) await H.frames(1); if (w.Z.Levels && opts.levels !== true) w.Z.Levels.pin = 1; },
    runTasks() { const n = tasks.length; for (let i = 0; i < n; i++) { const t = tasks.shift(); try { t(); } catch (e) { errors.push('task: ' + e.stack); } } for (const t of timers.slice()) if (t.at <= now) { if (t.every) t.at = now + t.every; else timers.splice(timers.indexOf(t), 1); try { t.cb(...(t.a || [])); } catch (e) { errors.push('timer: ' + e.stack); } } },
    frameTimes: [],
    async frames(n, dtMs = 1000 / 60, each) {
      for (let i = 0; i < n; i++) {
        now += dtMs;
        H.runTasks();
        const q = rafQ; rafQ = [];
        const d0 = glStats.draws, tr0 = glStats.tris;
        const s = process.hrtime.bigint();
        for (const [, cb] of q) { try { cb(now); } catch (e) { errors.push('frame: ' + e.stack); } }
        const ms = Number(process.hrtime.bigint() - s) / 1e6;
        H.frameTimes.push(ms);
        glStats.frameDraws.push([glStats.draws - d0, glStats.tris - tr0]);
        if (each) each(i);
        if (i % 50 === 0) await new Promise(r => setImmediate(r));
      }
    },
    key(code, down) { const ev = new w.KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace(/^Key/, '').toLowerCase(), bubbles: true }); w.dispatchEvent(ev); },
    tap(code) { H.key(code, true); H.key(code, false); },
    mouse(type, button = 0, mx = 0, my = 0) { const ev = new w.MouseEvent(type, { button, bubbles: true }); Object.defineProperty(ev, 'movementX', { value: mx }); Object.defineProperty(ev, 'movementY', { value: my }); w.dispatchEvent(ev); },
    stats() { const ft = H.frameTimes.slice().sort((a, b) => a - b); const fd = glStats.frameDraws; const avg = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); return { frames: ft.length, cpuMsAvg: +avg(H.frameTimes).toFixed(2), cpuMsP95: +(ft[Math.floor(ft.length * 0.95)] || 0).toFixed(2), cpuMsMax: +(ft[ft.length - 1] || 0).toFixed(2), longFrames: ft.filter(x => x > 100).length, drawsAvg: Math.round(avg(fd.map(x => x[0]))), drawsMax: Math.max(0, ...fd.map(x => x[0])), trisAvgK: Math.round(avg(fd.map(x => x[1])) / 1000) }; },
    resetStats() { H.frameTimes = []; glStats.frameDraws = []; },
    liveCounts() { const o = {}; for (const k in live) o[k] = live[k].size; return o; },
    report() { return { firstStacks: [...glIssues].map(([k, v]) => k + ' @t=' + v.at + '\n' + v.stack),  errors: errors.slice(0, 30), errorCount: errors.length, consoleErrs: [...new Set(consoleErrs)].slice(0, 30), glIssues: [...glIssues].map(([k, v]) => k + ' x' + v.n + (v.ex ? ' e.g. ' + JSON.stringify(v.ex).slice(0, 160) : '')) }; },
  };
  return H;
}
module.exports = { makeHarness };
