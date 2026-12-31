// What a wall weighs doesn't vanish. The pieces you see flying are only some of it (fracture.js keeps a few hundred); all the
// rest comes down as heaps: every square of ground remembers how much brick, concrete or wood fell on it, shows it as a
// heap of that size, lets it slide outwards when it gets steep, and carries you when you walk over it.
(() => {
  'use strict';
  const Z = window.Z, RB = (Z.Rubble = { heaps: new Map(), on: true }), S = 1.4, BLK = 21, TOP = 0.66, H = RB.heaps, { min, max, floor, hypot, sin, cos, round } = Math, W = () => Z.World;
  const hash = (a, b, c = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663) ^ (c * 83492791), 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const KIND = { brick: 0, concrete: 1, plaster: 1, slab: 1, wood: 2, board: 2 }, LOOSE = [1.5, 1.45, 1.9]; // broken up it takes that much more room
  const HGT = (m) => (m.v[0] * LOOSE[0] + m.v[1] * LOOSE[1] + m.v[2] * LOOSE[2]) / (S * S);

  // ---------------------------------------------------------------- the shapes: a low cone of crumbs with bricks, lumps or boards on it
  let GEO = null; const BASE = []; function shapes() {
    if (GEO) return GEO; const w = W(), M = w.M; GEO = [];
    for (let k = 0; k < 3; k++) for (let v = 0; v < 2; v++) {
      const L = [], R = (i, j) => hash(i + k * 97 + v * 31, j, 7), put = (g, x, y, z, a, b, c) => { const q = g.index ? g.toNonIndexed() : g, m = new Z.M.Matrix4().compose(new Z.M.Vector3(x, y, z), new Z.M.Quaternion().setFromEuler(new Z.M.Euler(a, b, c)), new Z.M.Vector3(1, 1, 1)); q.applyMatrix4(m); L.push(q); };
      { const n = 11, pos = [], uv = [], ring = (r, i) => { const a = i / n * 6.2832, q = r * (0.86 + 0.28 * R(i % n, r * 10 | 0)); return [cos(a) * q, max(0, 0.42 * (1 - (r / 1.12) ** 1.4)) + (r < 1 ? (R(i % n, 50 + r * 10 | 0) - 0.5) * 0.10 : -0.05), sin(a) * q]; }, P = [0, 0.45, 0.8, 1.12]; const tri = (a, b, c) => { for (const p of [a, b, c]) { pos.push(...p); uv.push(p[0] / 1.2, p[2] / 1.2); } }; for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const a = j ? ring(P[j], i) : [0, 0.44, 0], b = j ? ring(P[j], i + 1) : null, c = ring(P[j + 1], i), d = ring(P[j + 1], i + 1); if (j) { tri(a, b, c); tri(b, d, c); } else tri(a, d, c); } const g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new Z.S.BufferAttribute(new Float32Array(uv), 2)); g.computeVertexNormals(); if (k === 1) { g.userData.shared = true; BASE.push(g); } }
      const n = k === 2 ? 17 : k ? 34 : 46; for (let i = 0; i < n; i++) { const a = R(i, 1) * 6.2832, r = Math.sqrt(R(i, 2)) * 1.12, y = 0.42 * (1 - (r / 1.2) ** 1.4), x = cos(a) * r, z = sin(a) * r, t = 0.5;
        if (k === 0) { const b = R(i, 3) < 0.2 ? 1.5 : 1; put(w.boxGeo(0.21 * b, 0.075 * (b > 1 ? 1.9 : 1), 0.10 * (b > 1 ? 1.3 : 1), 1), x, y + 0.02, z, (R(i, 4) - 0.5) * 1.3, R(i, 5) * 6.28, (R(i, 6) - 0.5) * 1.3); } else if (k === 1) { const s = 0.09 + R(i, 3) ** 2 * 0.24, g = w.boxGeo(s * 1.5, s * 0.75, s * 1.15, 1), A = g.attributes.position; for (let q = 0; q < A.count; q++) { const X = A.array[q * 3], Y = A.array[q * 3 + 1], Q = A.array[q * 3 + 2], o = round(X * 50) + round(Y * 50) * 7 + round(Q * 50) * 13; A.array[q * 3] += (hash(o, i, 1) - 0.5) * s * 0.55; A.array[q * 3 + 1] += (hash(o, i, 2) - 0.5) * s * 0.4; A.array[q * 3 + 2] += (hash(o, i, 3) - 0.5) * s * 0.55; } g.computeVertexNormals(); put(g, x, y + 0.02, z, (R(i, 4) - 0.5) * t * 2, R(i, 5) * 6.28, (R(i, 6) - 0.5) * t * 2); } else put(w.boxGeo(0.45 + R(i, 3) * 0.75, 0.03, 0.10 + R(i, 7) * 0.08, 1), x * 0.7, y + 0.05 + R(i, 8) * 0.06, z * 0.7, (R(i, 4) - 0.5) * 0.5, R(i, 5) * 6.28, (R(i, 6) - 0.5) * 0.55); }
      const g = w.merge(L); g.userData.shared = true; GEO.push([g, k === 0 ? M.brick || M.rock : k === 1 ? M.concrete : M.plank || M.wood]);
    }
    for (const g of BASE) GEO.push([g, M.gravel || M.concrete]); // the crumbs and dust under them
    return GEO;
  }

  // ---------------------------------------------------------------- how much lies where
  const FALL = [], BL = new Map(); RB.falling = FALL;
  // `vol` cubic metres of `kind` break off at x, y, z: they are down a moment later
  RB.add = (x, y, z, vol, kind, now) => { if (!RB.on || !(vol > 0.0004)) return; const k = KIND[kind] == null ? 1 : KIND[kind]; if (now) { settle(x, y, z, vol, k); return; } const last = FALL[FALL.length - 1]; if (last && last.k === k && hypot(last.x - x, last.z - z) < 0.6 && Math.abs(last.y - y) < 0.8) { last.vol += vol; return; } const g = bed(x, z, y + 0.1); FALL.push({ x: x + (hash(x * 50 | 0, z * 50 | 0, 1) - 0.5) * 0.9, y, z: z + (hash(x * 50 | 0, z * 50 | 0, 2) - 0.5) * 0.9, vol, k, t: Math.sqrt(max(0, y - g) / 4.9) + 0.1 }); };
  const keyOf = (i, j, y) => i + ',' + j + ',' + round(y / 1.3), blockOf = (m) => { const k = floor(m.x / BLK) + ',' + floor(m.z / BLK); let b = BL.get(k); if (!b) BL.set(k, b = { L: new Set(), im: [], cx: floor(m.x / BLK), cz: floor(m.z / BLK), dirty: true }); return b; };
  // crumbs run down between loose lumps: they lie on what stands, never on a piece that may still slide
  const OFF = []; const bed = (x, z, y) => { const w = W(), cs = w.colsAt(x, z); OFF.length = 0; if (cs) for (const c of cs) if (c.debris && !c.off) { c.off = true; OFF.push(c); } const g = w.groundAt(x, z, y); for (const c of OFF) c.off = false; return g; };
  // the heap on that square, or a new one: on the floor that is there
  function heap(i, j, y) {
    const w = W(), x = (i + 0.5) * S, z = (j + 0.5) * S; let g = bed(x, z, y + 0.2); for (const d of [0, -1, 1]) { const m = H.get(i + ',' + j + ',' + (round(g / 1.3) + d)); if (m && g - m.y > -0.3 && g - m.y < 0.75) return m; }
    const c = w.chunkAt && w.chunkAt(x, z); if (!c) return null; const m = { i, j, x, y: g, z, v: [0, 0, 0], h: 0, col: null, chunk: c, key: keyOf(i, j, g) }; H.set(m.key, m); m.b = blockOf(m); m.b.L.add(m); return m;
  }
  const AR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  function settle(x, y, z, vol, k) {
    const m = heap(floor(x / S), floor(z / S), y); if (!m) return; m.v[k] += vol; let Q = [m]; for (let n = 0; Q.length && n < 40; n++) { const q = Q.shift(); q.h = HGT(q); mark(q); if (q.h <= TOP) { // steep against what lies beside it: some slides off
          for (const a of AR) if (q.h > 0.34 && n < 14) { const o = side(q, a); if (o && q.h - o.h > 0.36) slide(q, o, (q.h - o.h) * 0.22, Q); } continue; }
      let any = false; const s = hash(q.i, q.j, n) * 8 | 0; let best = null, bh = q.h - 0.08; for (let e = 0; e < 8; e++) { const o = side(q, AR[(e + s) & 7]); if (o && o.h < bh) { bh = o.h; best = o; } } if (best) { slide(q, best, min(q.h - TOP + 0.05, (q.h - best.h) * 0.6), Q); any = true; if (q.h > TOP) Q.push(q); } if (!any) { const f = TOP / q.h; for (let e = 0; e < 3; e++) q.v[e] *= f; q.h = TOP; } }
  }
  const side = (q, a) => { const o = heap(q.i + a[0], q.j + a[1], q.y + 0.35); return o && o !== q && o.y - q.y < 0.4 ? o : null; };
  const slide = (q, o, h, Q) => { const f = min(0.9, h / max(0.01, q.h)); for (let e = 0; e < 3; e++) { const d = q.v[e] * f; q.v[e] -= d; o.v[e] += d; } q.h = HGT(q); o.h = HGT(o); mark(q); mark(o); if (!Q.includes(o)) Q.push(o); };
  const mark = (m) => { m.b.dirty = true; m.dirty = true; };
  const drop = (m) => { if (m.col) { W().removeCol(m.col); m.col = null; } H.delete(m.key); m.b.L.delete(m); m.b.dirty = true; };
  // you, the dead and what falls stand on it
  function solid(m) { m.dirty = false; const h = m.h > 0.16 ? m.h * 0.62 : 0; if (m.col ? Math.abs(m.col.y - m.y - h) < 0.04 : !h) return; if (m.col) { W().removeCol(m.col); m.col = null; } if (!h) return; const r = S * 0.5; m.col = { t: 'f', x0: m.x - r, x1: m.x + r, z0: m.z - r, z1: m.z + r, y: m.y + h, y0: m.y, y1: m.y + h, mat: 'stone', rubble: m }; W().addCol(m.col); }

  // ---------------------------------------------------------------- drawn a block at a time
  const _m = new Z.M.Matrix4(), _q = new Z.M.Quaternion(), _p = new Z.M.Vector3(), _s = new Z.M.Vector3(), _up = new Z.M.Vector3(0, 1, 0), _c = new Z.M.Color();
  function draw(b) {
    b.dirty = false; const G = shapes(), L = G.map(() => []), w = W(); let y = 0, n = 0; for (const m of b.L) { if (m.dirty) solid(m); if (m.h < 0.035) continue; L[6 + (hash(m.i, m.j, 9) > 0.5 ? 1 : 0)].push([m, 3, m.h]); const t = m.v[0] * 1.5 + m.v[1] * 1.45 + m.v[2] * 1.9; y += m.y; n++; let left = m.h; for (let k = 0; k < 3; k++) { const part = m.v[k] * LOOSE[k] / t; if (part < 0.14) continue; L[k * 2 + (hash(m.i, m.j, k) > 0.5 ? 1 : 0)].push([m, k, left * (part > 0.6 ? 1 : 0.62 + part * 0.5)]); } }
    G.forEach(([g, mat], i) => { let im = b.im[i]; const Q = L[i]; if (!Q.length) { if (im) im.visible = false; return; } if (!im || im.cap < Q.length) { if (im) { w.scene.remove(im); im.dispose && im.dispose(); } const cap = Q.length + 12; im = b.im[i] = new Z.S.InstancedMesh(g, mat, cap); im.cap = cap; im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; const u = im.userData; u.live = true; u.cullDist = 95; u.cullRadius = BLK * 0.75; w.scene.add(im); }
      Q.forEach(([m, k, h], e) => { const a = hash(m.i, m.j, 11 + (k === 3 ? 0 : k)), r = min(1.08, 0.5 + m.h * 1.6) * (0.92 + a * 0.16); _p.set(m.x + (hash(m.i, m.j, 12) - 0.5) * 0.5, m.y - 0.01, m.z + (hash(m.i, m.j, 13) - 0.5) * 0.5); _q.setFromAxisAngle(_up, a * 6.28); _s.set(r, h / 0.46, r); im.setMatrixAt(e, _m.compose(_p, _q, _s)); const t = 0.74 + hash(m.i, m.j, 14) * 0.3; const br = k === 3 ? m.v[0] / (m.v[0] + m.v[1] + m.v[2]) : 0; im.setColorAt && im.setColorAt(e, _c.setRGB(t * (0.72 + br * 0.08), t * (0.72 - br * 0.06), t * (0.72 - br * 0.10))); }); im.count = Q.length; im.visible = true; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.userData.cullAt = [(b.cx + 0.5) * BLK, n ? y / n : 0, (b.cz + 0.5) * BLK]; });
  }
  const refall = (m, t) => { drop(m); m.v.forEach((v, k) => { if (v > 0) FALL.push({ x: m.x, y: m.y - 0.5, z: m.z, vol: v, k, t }); }); };
  let turn = null; const look = () => { if (!H.size) return; const busy = Z.Frac && Z.Frac.bodies && Z.Frac.bodies.length ? 9 : 3; /* (while things still fall, what lay on them must follow soon) */ for (let i = 0; i < busy; i++) { let n = turn && turn.next(); if (!n || n.done) { turn = H.values(); n = turn.next(); } const m = n.value; if (!m) return; if (m.col) m.col.off = true; const g = bed(m.x, m.z, m.y + 0.2); if (m.col) m.col.off = false; if (m.y - g > 0.45) refall(m, 0.15); } }; // what it lay on has gone
  RB.update = (dt) => { look(); for (let i = FALL.length - 1; i >= 0; i--) { const f = FALL[i]; if ((f.t -= dt) > 0) continue; FALL.splice(i, 1); settle(f.x, f.y, f.z, f.vol, f.k); } let n = 0; for (const [k, b] of BL) if (b.dirty) { draw(b); if (!b.L.size) { wipe(b); BL.delete(k); } if (++n > 1) break; } };
  // the floor under it has gone: on it falls
  RB.loosen = (x0, x1, z0, z1, y, goneAt) => { for (const m of [...H.values()]) if (m.x > x0 && m.x < x1 && m.z > z0 && m.z < z1 && Math.abs(m.y - y) < 0.4 && goneAt(m.x, m.y - 0.1, m.z)) refall(m, 0.3 + hash(m.i, m.j, 5) * 0.4); };
  RB.at = (x, z, y) => { for (const d of [0, -1, 1]) { const m = H.get(floor(x / S) + ',' + floor(z / S) + ',' + (round(y / 1.3) + d)); if (m) return m; } return null; };
  RB.total = () => { let v = 0; for (const m of H.values()) v += m.v[0] + m.v[1] + m.v[2]; return v; };
  const wipe = (b) => { for (const im of b.im) if (im) { W().scene && W().scene.remove(im); im.dispose && im.dispose(); } b.im = []; };
  RB.unloadChunk = (c) => { for (const m of [...H.values()]) if (m.chunk === c) drop(m); };
  RB.clear = () => { for (const m of H.values()) if (m.col) W().removeCol(m.col); H.clear(); for (const b of BL.values()) wipe(b); BL.clear(); FALL.length = 0; };
})();
