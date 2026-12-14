// Checks that painting textures in background workers gives the same textures as painting them
// on the main thread: the same keys, the same pixels in each canvas, and the same settings.
// Runs in plain node with small stand-ins for canvas, OffscreenCanvas and Worker.
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const JS = path.join(__dirname, '..', 'public', 'js');
const md5 = (...parts) => { const h = crypto.createHash('md5'); for (const p of parts) h.update(typeof p === 'string' ? p : Buffer.from(p.buffer || p)); return h.digest('hex'); };

function fakeCanvas() {
  const c = { width: 1, height: 1, __h: '' };
  const ctx = new Proxy({
    canvas: c,
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(img) { c.__h = md5(c.__h, 'put', img.data); },
    drawImage(src, ...a) { c.__h = c.__h ? md5(c.__h, 'draw', src.__h, a.join(',')) : src.__h; },
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    measureText: () => ({ width: 10 }),
  }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  c.getContext = () => ctx;
  return c;
}
const THREE_MAIN = () => ({
  CanvasTexture: function (image) { this.image = image; this.wrapS = 1001; this.wrapT = 1001; this.encoding = 3000; this.repeat = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } }; },
  RepeatWrapping: 1000, ClampToEdgeWrapping: 1001, sRGBEncoding: 3001,
});
const load = (ctx, f) => vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });

function mainContext(withWorkers, failJob) {
  const g = { console, setTimeout, clearTimeout, navigator: { hardwareConcurrency: 4 }, Math, Date };
  g.window = g; g.document = { createElement: () => fakeCanvas() }; g.THREE = THREE_MAIN();
  vm.createContext(g);
  if (withWorkers) {
    g.OffscreenCanvas = function (w, h) { const c = fakeCanvas(); c.width = w; c.height = h; c.transferToImageBitmap = () => ({ width: c.width, height: c.height, __h: c.__h, close() {} }); return c; };
    g.OffscreenCanvas.prototype.transferToImageBitmap = function () {};
    g.createImageBitmap = () => {};
    g.Worker = function (url) {
      if (url !== '/js/tex_worker.js') throw new Error('unexpected worker ' + url);
      const me = this; let dead = false;
      const w = { console, setTimeout, Math, Date, navigator: g.navigator };
      w.self = w; w.OffscreenCanvas = g.OffscreenCanvas;
      w.postMessage = (data) => setImmediate(() => { if (!dead && me.onmessage) me.onmessage({ data }); });
      w.importScripts = (...names) => { for (const n of names) load(w, n); };
      vm.createContext(w);
      load(w, 'tex_worker.js');
      this.postMessage = (data) => setImmediate(() => {
        if (dead) return;
        if (data.job === failJob) { if (me.onmessage) me.onmessage({ data: { job: data.job, error: 'simulated failure' } }); return; }
        w.onmessage({ data });
      });
      this.terminate = () => { dead = true; };
      g.__workers = (g.__workers || 0) + 1;
    };
  }
  load(g, 'util.js'); load(g, 'textures.js');
  return g;
}
async function paintAll(withWorkers, failJob) {
  const g = mainContext(withWorkers, failJob);
  const progress = [];
  const T = await g.Z.buildTextures((f, name) => progress.push(name));
  const map = {};
  for (const k of Object.keys(T).sort()) { const t = T[k]; map[k] = { h: t.image.__h, w: t.image.width, h2: t.image.height, wrapS: t.wrapS, wrapT: t.wrapT, enc: t.encoding, rx: t.repeat.x, ry: t.repeat.y }; }
  return { map, progress, workers: g.__workers || 0 };
}
(async () => {
  let t = Date.now();
  const a = await paintAll(false); const ta = Date.now() - t; t = Date.now();
  const b = await paintAll(true); const tb = Date.now() - t;
  const fails = [];
  // A job that fails in a worker must still be painted, on the main thread.
  const realWarn = console.warn; console.warn = () => {};
  const c = await paintAll(true, 'skin'); console.warn = realWarn;
  if (JSON.stringify(c.map) !== JSON.stringify(a.map)) fails.push('after a failed worker job the textures differ from the main-thread textures');
  const ka = Object.keys(a.map), kb = Object.keys(b.map);
  if (ka.join() !== kb.join()) fails.push('different texture keys: ' + ka.filter(k => !b.map[k]).concat(kb.filter(k => !a.map[k])).join(','));
  for (const k of ka) if (b.map[k] && JSON.stringify(a.map[k]) !== JSON.stringify(b.map[k])) fails.push('texture ' + k + ' differs: ' + JSON.stringify(a.map[k]) + ' vs ' + JSON.stringify(b.map[k]));
  if (!a.map.ground || !a.map.ground.h) fails.push('ground texture has no pixels');
  if (b.workers < 1) fails.push('worker path did not start any workers');
  if (new Set(b.progress).size !== a.progress.length) fails.push('progress reported ' + b.progress.length + ' of ' + a.progress.length + ' jobs');
  console.log(`textures: ${ka.length} keys, main thread ${ta} ms, worker path ${tb} ms (${b.workers} simulated workers, run one after another here)`);
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('PASS textures from workers match the main-thread textures');
})();
