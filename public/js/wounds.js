// What you broke stays broken. Every block remembers its breached walls, fallen floors, smashed furniture and shattered
// panes when it is put away, and has them again when you come back, in the same run or from a save.
(function () {
  'use strict';
  const Z = window.Z, M = Z.Wounds = { most: 260 }, MAP = new Map(), QUEUE = []; let job = null;
  const W = () => Z.World, F = () => Z.Frac, ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  // one bit a piece, six to a letter
  const pack = (a) => { let s = ''; for (let i = 0; i < a.length; i += 6) { let v = 0; for (let k = 0; k < 6; k++) if (a[i + k]) v |= 1 << k; s += ABC[v]; } return s; }, unpack = (s, n) => { if (typeof s !== 'string' || s.length !== Math.ceil(n / 6)) return null; const a = new Uint8Array(n); for (let i = 0; i < n; i++) { const v = ABC.indexOf(s[(i / 6) | 0]); if (v < 0) return null; a[i] = (v >> (i % 6)) & 1; } return a; };
  const at = (c, x, y, z) => Math.round((x - c.cx * W().CH) * 10) + ',' + Math.round(y * 10) + ',' + Math.round((z - c.cz * W().CH) * 10);
  const keyOf = (c, d) => { const p = d.at0 || [d.x, d.y, d.z]; return (d.wasBit ? '~' : '') + d.kind + ':' + at(c, p[0], p[1], p[2]); }, paneKey = (c, o, p = '*:') => p + at(c, (o.x0 + o.x1) / 2, o.y0, (o.z0 + o.z1) / 2);
  M.pane = (c, o, p) => { (c.panesGone || (c.panesGone = [])).push(paneKey(c, o, p)); };
  // trees grow back, as they always did; everything else is kept
  function note(c) {
    const was = MAP.get(c.key), out = c.healing ? Object.assign({}, was) : {}; let n = c.healing ? Object.keys(out).length : 0;
    for (const d of c.destructs || []) { if (d.kind === 'tree' || d.kind === 'works') continue; const fr = d.frac; if (d.alive && !(fr && fr.left < fr.n)) continue; out[keyOf(c, d)] = d.alive ? pack(fr.gone) : 0; n++; } for (const k of c.panesGone || []) { out[k] = 0; n++; }
    MAP.delete(c.key); if (n) MAP.set(c.key, out); while (MAP.size > M.most) MAP.delete(MAP.keys().next().value);
  }
  M.unloadChunk = (c) => { note(c); const i = QUEUE.findIndex(q => q.c === c); if (i >= 0) QUEUE.splice(i, 1); if (job && job.c === c) job = null; if (F() && F().quiet) F().quiet.delete(c); };
  M.populateChunk = (c) => { if (!MAP.has(c.key)) return; c.healing = true; QUEUE.push({ c }); };
  function* apply(c) {
    const R = MAP.get(c.key), FR = F(), by = new Map(), rubble = []; if (!R || !FR) { c.healing = false; return; } FR.quiet.set(c, 1e9); for (const d of c.destructs || []) by.set(keyOf(c, d), d);
    for (const b of c.buildings || []) for (const t of (b.bits || [])) { const k = '~' + t.reg.kind + ':' + at(c, t.x, t.y, t.z); if (k in R) FR.wakeBit(t, (d) => { FR.restore(d, R[k] ? unpack(R[k], (FR.prepare(d) || { n: 0 }).n) : null); }); }
    for (const k in R) { if (k[0] === '*' || k[0] === '~' || k[0] === '#') continue; const d = by.get(k); if (!d || !d.alive) continue; const r = R[k]; if (/^wall|^roof/.test(d.kind) && FR.prepare(d)) { FR.restore(d, r ? unpack(r, d.frac.n) : null); if (d.frac.left < d.frac.n) rubble.push(d); } else if (!r) Z.Destruct.vanish(d); yield; }
    if (Z.Glass) for (const o of c.cols.slice()) if (o.mat === 'glass' && o._keys && !o.destruct && paneKey(c, o) in R) { Z.Glass.hit(o, null, null, { quiet: true }); yield; }
    for (const o of c.cols.slice()) if (paneKey(c, o, '#:') in R && FR.loose(o)) { FR.knock(o, 1e6, null, null, { quiet: true }); yield; }
    for (const d of rubble) { FR.strew(d); yield; } if (Z.Zombies && Z.Zombies.invalidateNav) Z.Zombies.invalidateNav(); c.healing = false; FR.quiet.set(c, 5);
  }
  const run = (ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (!job) { if (!QUEUE.length) return; const P = Z.Game && Z.Game.P; if (P && QUEUE.length > 1) { const D = (q) => Math.hypot(q.c.cx * W().CH - P.pos.x, q.c.cz * W().CH - P.pos.z); QUEUE.sort((a, b) => D(a) - D(b)); } const q = QUEUE.shift(); if (W().chunks.get(q.c.key) !== q.c) { if (q.c.healing && (q.w = (q.w || 0) + 1) < 600) QUEUE.push(q); return; } job = apply(q.c); job.c = q.c; } if (job.next().done) job = null; } };
  M.update = (dt) => { if (job || QUEUE.length) run(2); const q = F() && F().quiet; if (q && q.size) for (const [c, t] of q) if (t < 1e8) { if (t < dt) q.delete(c); else q.set(c, t - dt); } };
  M.rush = () => { for (let i = 0; i < 40 && (job || QUEUE.length); i++) run(200); };
  M.clear = () => { MAP.clear(); QUEUE.length = 0; job = null; };
  M.save = () => { for (const c of W().chunks.values()) note(c); const o = {}; for (const [k, v] of MAP) o[k] = v; return o; };
  M.load = (o) => { M.clear(); if (o && typeof o === 'object') for (const k of Object.keys(o).slice(-M.most)) if (/^-?\d+,-?\d+$/.test(k) && o[k] && typeof o[k] === 'object') MAP.set(k, Object.assign({}, o[k])); for (const c of W().chunks.values()) M.populateChunk(c); };
  Object.defineProperty(M, 'map', { get: () => MAP }); Object.defineProperty(M, 'busy', { get: () => !!job || QUEUE.length > 0 });
})();
