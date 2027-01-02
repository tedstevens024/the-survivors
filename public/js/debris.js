// Everything that has broken off: drawn, and moved by the rigid bodies (rigid.js), which work beside the game on another
// core where there is one. All pieces of one material on one block of land are drawn at once: their corners lie in one
// long list, and each piece has a row in a picture of numbers that says where it is. So hundreds of bricks cost a few draws.
(() => {
  'use strict';
  const Z = window.Z, V3 = Z.M.Vector3, CAP = 1180, D = (Z.Debris = { list: [], by: new Array(CAP + 1).fill(null), stats: { ms: 0, late: 0, most: 0 }, on: true }), W = () => Z.World, { floor, max, min, hypot, abs } = Math; D.CAP = CAP;

  // ---------------------------------------------------------------- drawing
  const ROWS = Math.ceil((CAP + 2) / 48), MAT = new Float32Array(16 * 48 * ROWS), skel = { boneMatrices: MAT, rows: ROWS, bones: [], boneInverses: [], update() {}, pose() {}, dispose() {} }; D.skel = skel; // number 0 is nothing: what is let go of points there
  const POOLS = new Map(); D.pools = POOLS; const ids = new WeakMap(); let idn = 0; const idOf = (m) => { let i = ids.get(m); if (!i) ids.set(m, i = ++idn); return i; };
  function pool(mat, col, x, z, shade) {
    const CH = 40, cx = Math.round(x / CH), cz = Math.round(z / CH), k = idOf(mat) + (col ? 'c' : '') + (shade ? 's' : '') + ',' + cx + ',' + cz; let q = POOLS.get(k); if (q && q.mesh.parent) return q; if (q) POOLS.delete(k);
    const g = new Z.S.BufferGeometry(), m = new Z.S.SkinnedMesh(g, mat); m.skeleton = skel; m.bindMode = 'detached'; m.castShadow = !!shade; m.receiveShadow = true; m.raycast = () => {}; m.name = 'debris'; m.userData.live = true; m.userData.noFarShadow = true; q = { k, g, mesh: m, mat, col, n: 0, cap: 0, free: [], live: 0, c: [cx * CH, cz * CH] }; grow(q, 1536); g.boundingSphere = new Z.M.Sphere(new V3(cx * CH, (W() ? W().heightAt(cx * CH, cz * CH) : 0) + 6, cz * CH), 26); W().scene.add(m); POOLS.set(k, q); return q;
  }
  const NAMES = [['position', 3, Float32Array], ['normal', 3, Int16Array], ['uv', 2, Float32Array], ['skinIndex', 1, Uint16Array]];
  function grow(q, cap) { const g = q.g; for (const [name, s, T] of q.col ? [...NAMES, ['color', 3, Float32Array]] : NAMES) { const was = g.attributes[name], A = new T(cap * s); if (was) A.set(was.array); if (was) { was.array = A; was.count = cap; was.version++; was.sent = 0; } else { const a = new Z.S.BufferAttribute(A, s, T === Int16Array); a.usage = 35048; a.parts = []; g.setAttribute(name, a); } } q.cap = cap; g.setDrawRange(0, q.n); }
  const changed = (q, name, at, n) => { const a = q.g.attributes[name], s = a.itemSize; a.version++; if (a.parts.length < 60) a.parts.push([at * s, n * s]); else { a.parts.length = 0; a.sent = 0; } };
  function room(q, n) { for (let i = 0; i < q.free.length; i++) { const f = q.free[i]; if (f[1] < n) continue; const at = f[0]; if (f[1] === n) q.free.splice(i, 1); else { f[0] += n; f[1] -= n; } return at; } if (q.n + n > q.cap) grow(q, max(q.n + n, q.cap * 2)); const at = q.n; q.n += n; q.g.setDrawRange(0, q.n); return at; }
  // corners (three to a triangle, about the middle of the piece) into the list of their material. Returns where they are
  function put(id, pos, nor, uv, col, mat, x, z, shade) {
    const n = pos.length / 3; if (!n) return null; const q = pool(mat, !!col, x, z, shade), at = room(q, n), A = q.g.attributes; A.position.array.set(pos, at * 3); { const N = A.normal.array; for (let i = 0, o = at * 3; i < nor.length; i += 3) { const x = nor[i], y = nor[i + 1], z = nor[i + 2]; if (x * x + y * y + z * z > 1e-6) { N[o + i] = x * 32767; N[o + i + 1] = y * 32767; N[o + i + 2] = z * 32767; } else { N[o + i] = N[o + i + 2] = 0; N[o + i + 1] = 32767; } } } if (uv) A.uv.array.set(uv, at * 2); if (col) A.color.array.set(col, at * 3); const S = A.skinIndex.array; S.fill(id, at, at + n); for (const k of col ? ['position', 'normal', 'uv', 'color', 'skinIndex'] : ['position', 'normal', 'uv', 'skinIndex']) changed(q, k, at, n); q.live += n; return { q, at, n };
  }
  const retag = (c, at, n, id) => { c.q.g.attributes.skinIndex.array.fill(id, at, at + n); changed(c.q, 'skinIndex', at, n); };
  function letgo(q, at, n) { q.live -= n; const F = q.free; F.push([at, n]); if (F.length > 1) { F.sort((a, b) => a[0] - b[0]); for (let i = F.length - 1; i > 0; i--) if (F[i - 1][0] + F[i - 1][1] === F[i][0]) { F[i - 1][1] += F[i][1]; F.splice(i, 1); } } const l = F[F.length - 1]; if (l && l[0] + l[1] === q.n) { q.n = l[0]; F.pop(); q.g.setDrawRange(0, q.n); } if (q.live <= 0) { W().scene && W().scene.remove(q.mesh); q.g.dispose(); POOLS.delete(q.k); } }
  function place(b) { // where a piece is, for the card
    const o = b.id * 16, { x, y, z, w } = b.q, p = b.p, M = MAT, a = b.off; const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2; M[o] = 1 - yy - zz; M[o + 1] = xy + wz; M[o + 2] = xz - wy; M[o + 3] = 0; M[o + 4] = xy - wz; M[o + 5] = 1 - xx - zz; M[o + 6] = yz + wx; M[o + 7] = 0; M[o + 8] = xz + wy; M[o + 9] = yz - wx; M[o + 10] = 1 - xx - yy; M[o + 11] = 0; const ox = a ? a[0] : 0, oy = a ? a[1] : 0, oz = a ? a[2] : 0; M[o + 12] = p.x - (M[o] * ox + M[o + 4] * oy + M[o + 8] * oz); M[o + 13] = p.y - (M[o + 1] * ox + M[o + 5] * oy + M[o + 9] * oz); M[o + 14] = p.z - (M[o + 2] * ox + M[o + 6] * oy + M[o + 10] * oz); M[o + 15] = 1;
  }

  // ---------------------------------------------------------------- talking to the rigid bodies
  let orders = [], worker = null, here = null, seq = 0, out = 0, owed = 0; const back = []; D.mode = 'here';
  const say = (...a) => orders.push(a);
  D.start = () => { if (here || worker) return; if (!D.alone && typeof Worker !== 'undefined' && typeof process === 'undefined' && (navigator.hardwareConcurrency || 4) > 2) try { worker = new Worker('/js/rigid_worker.js'); D.mode = 'worker'; worker.onmessage = (ev) => { if (ev.data.error) { console.warn('rigid', ev.data.error); return; } back.push(ev.data); out--; }; worker.onerror = () => { worker = null; D.mode = 'here'; out = 0; here = root(); D.again(); }; return; } catch (e) { worker = null; } here = root(); };
  const root = () => window.rigidDo(window.makeRigid(CAP + 20)); const born = new Int32Array(CAP + 1), freeId = []; let nextId = 1;
  D.inPage = () => { D.alone = true; if (worker) { worker.terminate(); worker = null; } here = null; D.mode = 'here'; orders.length = 0; back.length = 0; out = 0; D.again(); D.start(); }; // (for looking at it in slow motion)
  D.again = () => { for (const b of D.list) say('add', orderOf(b)); STILL.clear(); TILES.clear(); };
  const orderOf = (b) => ({ i: b.id, p: [b.p.x, b.p.y, b.p.z], q: [b.q.x, b.q.y, b.q.z, b.q.w], h: b.he.slice(), m: b.m, v: [b.v.x, b.v.y, b.v.z], w: [b.w.x, b.w.y, b.w.z], fr: b.rough, re: b.jump, own: b.own || 0 });

  // b: { p, q, he (half sizes), m, v, w, parts: [{ pos, nor, uv, col, mat, shade }], ... whatever its owner wants to know }
  D.add = (b) => {
    if (!D.on || !W().scene || !(b.he[0] > 0 && b.he[1] > 0 && b.he[2] > 0 && hypot(...b.he) < 30 && b.p.x === b.p.x)) { D.stats.odd = (D.stats.odd || 0) + 1; if (D.debug) console.log('odd piece', b.he, b.list && b.list.length, b.kind, b.p, new Error().stack); return null; } D.start(); let id = freeId.length ? freeId.pop() : nextId <= CAP ? nextId++ : 0; if (!id) { D.crowded && D.crowded(); id = freeId.length ? freeId.pop() : 0; if (!id) return null; }
    b.id = id; b.t = 0; b.asleep = false; b.v = b.v || new V3(); b.w = b.w || new V3(); if (b.rough == null) b.rough = { wood: 0.55, metal: 0.42, glass: 0.4 }[b.snd] || 0.78; if (b.jump == null) b.jump = { metal: 0.22, wood: 0.14 }[b.snd] || 0.07; b.chunks = b.chunks || []; for (const c of b.parts || []) { const r = put(id, c.pos, c.nor, c.uv, c.col, c.mat, b.p.x, b.p.z, c.shade !== false); if (r) { if (c.cells) for (const [cell, s, n] of c.cells) b.chunks.push({ q: r.q, at: r.at + s, n, cell, tag: c.tag }); else b.chunks.push(r); } } b.parts = null; for (const c of b.taken || []) { retag(c, c.at, c.n, id); b.chunks.push(c); } b.taken = null; // (taken: shapes that were part of another piece until now)
    D.by[id] = b; D.list.push(b); born[id] = seq + 1; place(b); say('add', orderOf(b)); D.stats.most = max(D.stats.most, D.list.length); return b;
  };
  D.remove = (b, keep) => { if (D.by[b.id] !== b) return; D.by[b.id] = null; const i = D.list.indexOf(b); if (i >= 0) { D.list[i] = D.list[D.list.length - 1]; D.list.pop(); } say('rem', b.id); if (!keep) for (const c of b.chunks) { retag(c, c.at, c.n, 0); letgo(c.q, c.at, c.n); } freeId.unshift(b.id); if (b.col) { W().removeCol(b.col); b.col = null; } b.gone = true; };
  D.place = place; D.let = (c) => { retag(c, c.at, c.n, 0); letgo(c.q, c.at, c.n); };
  D.setSpeed = (b) => { if (b.id) say('set', b.id, b.v.x, b.v.y, b.v.z, b.w.x, b.w.y, b.w.z); }; D.move = (b) => { if (b.id) { place(b); say('at', b.id, b.p.x, b.p.y, b.p.z); } };
  D.push = (b, j, at) => { b.asleep = false; if (b.col) { W().removeCol(b.col); b.col = null; } say('push', b.id, j.x, j.y, j.z, at ? at.x : null, at ? at.y : 0, at ? at.z : 0); };
  D.blast = (p, r, power) => { if (!D.list.length) return; ready(p.x - r, p.x + r, p.z - r, p.z + r); say('blast', p.x, p.y, p.z, r, power); };
  D.join = (o) => say('join', { a: o.a.id, b: o.b ? o.b.id : -1, at: [o.at.x, o.at.y, o.at.z], f: o.f, give: o.give, bend: o.bend, id: o.id });
  D.wake = (x0, y0, z0, x1, y1, z1) => { if (!D.list.length) return; for (const b of D.list) if (b.p.x > x0 - 2 && b.p.x < x1 + 2 && b.p.z > z0 - 2 && b.p.z < z1 + 2) { ready(x0, x1, z0, z1); say('stir', x0, y0, z0, x1, y1, z1); return; } };

  // ---------------------------------------------------------------- what stands round them: walls, floors, stairs, the land
  const TILE = 4, LAND = 8, TILES = new Map(), STILL = new Map(), LANDS = new Map(); let sid = 1; D.tiles = TILES;
  const qy = (yaw) => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  function box(c) { // a solid thing of the world as a box: middle, half sizes, turn, whose it is, how rough
    const own = c.destruct && c.destruct.frac ? c.destruct.frac.no || 0 : 0, ro = c.mat === 'metal' || c.mat === 'glass' ? 0.5 : c.mat === 'wood' ? 0.65 : 0.8; if (c.t === 'c') return [c.x, (c.y0 + c.y1) / 2, c.z, c.r * 0.86, (c.y1 - c.y0) / 2, c.r * 0.86, 0, 0, 0, 1, own, ro];
    if (c.t === 'f') return c.hx != null ? [c.x, c.y - 0.13, c.z, c.hx, 0.13, c.hz, ...qy(Math.atan2(c.sin, c.cos)), own, ro] : [(c.x0 + c.x1) / 2, c.y - 0.13, (c.z0 + c.z1) / 2, (c.x1 - c.x0) / 2, 0.13, (c.z1 - c.z0) / 2, 0, 0, 0, 1, own, ro];
    if (c.t === 'r') { const X = c.axis === 'x', l = X ? c.x1 - c.x0 : c.z1 - c.z0, w = X ? c.z1 - c.z0 : c.x1 - c.x0, r = (c.yb - c.ya), up = (c.dir > 0 ? 1 : -1) * abs(r), a = Math.atan2(up, l), L = hypot(l, up), n = 0.12, cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, cy = (c.ya + c.yb) / 2 - n / Math.cos(a); return X ? [cx, cy, cz, L / 2, n, w / 2, 0, 0, Math.sin(a / 2), Math.cos(a / 2), own, ro] : [cx, cy, cz, w / 2, n, L / 2, Math.sin(-a / 2), 0, 0, Math.cos(a / 2), own, ro]; }
    if (c.t === 'obb') return [c.x, (c.y0 + c.y1) / 2, c.z, c.hx, (c.y1 - c.y0) / 2, c.hz, ...qy(Math.atan2(c.sin, c.cos)), own, ro]; if (c.t === 'b') return [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2, (c.x1 - c.x0) / 2, (c.y1 - c.y0) / 2, (c.z1 - c.z0) / 2, 0, 0, 0, 1, own, ro]; return null;
  }
  const counts = (c) => !c.debris && !c.off && c.t; const ext = (c) => (c.t === 'c' ? [c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r] : [c.x0, c.x1, c.z0, c.z1]);
  const hold = (c, t) => { let s = STILL.get(c); if (!s) { const b = box(c); if (!b || !(b[3] > 0 && b[4] > 0 && b[5] > 0)) return; s = { id: sid++, n: 0 }; STILL.set(c, s); say('still', s.id, b); } if (!t.cs.has(c)) { t.cs.add(c); s.n++; } }, drop = (c, t, stir) => { if (!t.cs.delete(c)) return; const s = STILL.get(c); if (s && --s.n <= 0) { STILL.delete(c); say('unstill', s.id, stir); } };
  function tile(a, b) {
    const k = a + ',' + b; let t = TILES.get(k); if (!t) { t = { a, b, cs: new Set(), left: 0, look: 0.5 }; TILES.set(k, t); W().forColsInRect(a * TILE, (a + 1) * TILE, b * TILE, (b + 1) * TILE, (c) => { if (counts(c)) hold(c, t); });
      const la = floor(a * TILE / LAND), lb = floor(b * TILE / LAND), lk = la + ',' + lb; let l = LANDS.get(lk); if (!l) { const h = new Float32Array((LAND + 1) ** 2); for (let j = 0; j <= LAND; j++) for (let i = 0; i <= LAND; i++) h[j * (LAND + 1) + i] = W().heightAt(la * LAND + i, lb * LAND + j); LANDS.set(lk, l = { n: 0, la, lb }); say('land', la, lb, h); } l.n++; t.l = l; t.lk = lk; } t.left = 3; return t;
  }
  const shut = (k, t) => { for (const c of [...t.cs]) drop(c, t, false); if (--t.l.n <= 0) { LANDS.delete(t.lk); say('unland', t.l.la, t.l.lb); } TILES.delete(k); };
  function ready(x0, x1, z0, z1) { for (let a = floor(x0 / TILE); a <= floor(x1 / TILE); a++) for (let b = floor(z0 / TILE); b <= floor(z1 / TILE); b++) tile(a, b); } D.ready = ready;
  // the world tells: something solid has come or gone (world.js, addCol and removeCol)
  D.solid = (c, there) => { if (!TILES.size && (there || !D.list.length)) return; if (c.debris) return; const [x0, x1, z0, z1] = ext(c); if (!there && D.list.length) { for (const b of D.list) if (b.asleep && b.p.x > x0 - 1.5 && b.p.x < x1 + 1.5 && b.p.z > z0 - 1.5 && b.p.z < z1 + 1.5) { ready(x0 - 0.5, x1 + 0.5, z0 - 0.5, z1 + 0.5); const lo = c.t === 'f' ? c.y - 0.3 : c.t === 'r' ? min(c.ya, c.yb) - 0.3 : c.y0, hi = c.t === 'f' ? c.y : c.t === 'r' ? max(c.ya, c.yb) : c.y1; say('stir', x0 - 0.05, lo - 0.1, z0 - 0.05, x1 + 0.05, hi + 0.1, z1 + 0.05); break; } }
    for (let a = floor(x0 / TILE); a <= floor(x1 / TILE); a++) for (let b = floor(z0 / TILE); b <= floor(z1 / TILE); b++) { const t = TILES.get(a + ',' + b); if (t) { if (there) { if (counts(c)) hold(c, t); } else drop(c, t, true); } } };

  // ---------------------------------------------------------------- people, animals and cars among them
  const ACT = []; let who = []; D.who = (i) => who[i];
  function actors(P, near) {
    ACT.length = 0; who.length = 0; const [x0, x1, z0, z1] = near, add = (o, x, y, z, a, b, c, yaw, vx, vy, vz) => { if (x < x0 || x > x1 || z < z0 || z > z1 || who.length > 40) return; ACT.push(who.length + 1, x, y + b, z, a, b, c, Math.sin(yaw / 2), Math.cos(yaw / 2), vx, vy, vz); who.push(o); }; const seen = D._seen || (D._seen = new WeakMap()), sp = (o, p) => { let s = seen.get(o); const t = D.clock; if (!s) { seen.set(o, s = { x: p.x, y: p.y, z: p.z, t, v: [0, 0, 0] }); return s.v; } const d = t - s.t; if (d > 0.004) { const k = d > 0.3 ? 0 : 1 / d; s.v = [(p.x - s.x) * k, (p.y - s.y) * k, (p.z - s.z) * k]; for (let i = 0; i < 3; i++) s.v[i] = max(-30, min(30, s.v[i])); s.x = p.x; s.y = p.y; s.z = p.z; s.t = t; } return s.v; };
    if (P && !P.dead && !(Z.Vehicles && Z.Vehicles.active)) add(P, P.pos.x, P.pos.y + 0.12, P.pos.z, 0.27, 0.74, 0.27, 0, ...sp(P, P.pos)); for (const z of (Z.Zombies && Z.Zombies.list) || []) if (z.alive && z.pos) add(z, z.pos.x, z.pos.y + 0.1, z.pos.z, 0.25, 0.75, 0.25, 0, ...sp(z, z.pos)); for (const u of (Z.NPCs && Z.NPCs.units) || []) if (u.alive !== false && u.pos) add(u, u.pos.x, u.pos.y + 0.1, u.pos.z, 0.25, 0.75, 0.25, 0, ...sp(u, u.pos)); for (const a of (Z.POIs && Z.POIs.wildlife) || []) if (a.alive && a.pos && a.def) add(a, a.pos.x, a.pos.y, a.pos.z, a.def.rad * 0.6, (a.def.h || 0.6) / 2, a.def.rad, a.rig ? a.rig.yaw || 0 : 0, ...sp(a, a.pos));
    const v = Z.Vehicles && Z.Vehicles.active; if (v && v.pos) add(v, v.pos.x, v.pos.y + 0.18, v.pos.z, (v.colW || 1.8) / 2, (v.colH || 1.4) / 2 - 0.09, (v.colD || 4) / 2, v.yaw || 0, ...sp(v, v.pos));
  }

  // what lies in the way and isn't too heavy is pushed aside by whoever walks into it
  const PUSH = new V3(); function wade(o, p, v, strong) {
    const l = hypot(v[0], v[2]); if (l < 0.35) return; const x = p.x + v[0] / l * 0.34, z = p.z + v[2] / l * 0.34, cs = W().colsAt(x, z); if (!cs) return; for (const c of cs) { const b = c.debris; if (!b || c.off || !b.asleep || b.m > strong || c.y1 < p.y + 0.1 || c.y0 > p.y + 1.5) continue; const a = b.p.x - p.x, e = b.p.z - p.z; if (a * v[0] + e * v[2] < 0 || hypot(a, e) > 0.4 + max(b.he[0], b.he[2])) continue; ready(b.p.x - 1, b.p.x + 1, b.p.z - 1, b.p.z + 1); const k = min(b.m, strong * 0.5) * min(l, 3) * 0.55; D.push(b, PUSH.set(v[0] / l * k, k * 0.12, v[2] / l * k)); if (b.m > 12 && Z.Audio && Z.Audio.thud && (o._sc || 0) < D.clock) { o._sc = D.clock + 0.5; Z.Audio.thud(b.p, 0.12); } return; } }
  D.wade = (P) => { if (!D.list.length) return; const go = (o, p, strong) => wade(o, p, (o.vel && [o.vel.x, 0, o.vel.z]) || VEL(o, p), strong); if (P && !P.dead && !(Z.Vehicles && Z.Vehicles.active)) go(P, P.pos, 90); for (const z of (Z.Zombies && Z.Zombies.list) || []) if (z.alive && z.pos && P && hypot(z.pos.x - P.pos.x, z.pos.z - P.pos.z) < 45) go(z, z.pos, z.def && z.def.hp > 300 ? 400 : 70); };
  const LASTP = new WeakMap(), VEL = (o, p) => { const s = LASTP.get(o), t = D.clock; if (!s) { LASTP.set(o, { x: p.x, z: p.z, t, v: [0, 0, 0] }); return [0, 0, 0]; } const d = t - s.t; if (d > 0.05) { s.v = d > 0.4 ? [0, 0, 0] : [(p.x - s.x) / d, 0, (p.z - s.z) / d]; s.x = p.x; s.z = p.z; s.t = t; } return s.v; };

  // ---------------------------------------------------------------- a frame
  D.clock = 0; const box4 = [0, 0, 0, 0];
  function take(r) {
    const A = r.at; for (let o = 0; o < A.length; o += 14) { const b = D.by[A[o]]; if (!b || born[A[o]] > r.n) continue; b.p.set(A[o + 1], A[o + 2], A[o + 3]); b.q.set(A[o + 4], A[o + 5], A[o + 6], A[o + 7]); b.v.set(A[o + 8], A[o + 9], A[o + 10]); b.w.set(A[o + 11], A[o + 12], A[o + 13]); if (b.asleep) { b.asleep = false; if (b.col) { W().removeCol(b.col); b.col = null; } } b.seen = r.n; place(b); }
    for (const e of r.hits) { const b = D.by[e[0]]; if (b && born[e[0]] <= r.n && D.onHit) { const o = e[1] >= 0 ? (e[9] ? who[e[9] - 1] : e[1] <= CAP + 20 ? D.by[e[1]] : null) : null; D.onHit(b, o || null, e[2], e, !!(e[9] && o)); } } // (whoever it struck may be gone by now)
    for (const t of r.torn) if (D.onTorn) D.onTorn(D.by[t[0]], D.by[t[1]], t[2]);
    for (const i of r.slept) { const b = D.by[i]; if (b && born[i] <= r.n && !b.asleep) { b.asleep = true; b.v.set(0, 0, 0); b.w.set(0, 0, 0); if (b.p.y < -250) { D.stats.lost = (D.stats.lost || 0) + 1; D.remove(b); } else if (D.onRest) D.onRest(b); } } D.stats.ms = r.ms; D.stats.live = r.live;
  }
  D.update = (dt, P) => {
    D.clock += dt; if (!D.list.length && !orders.length && !back.length) { if (TILES.size) for (const [k, t] of TILES) shut(k, t); return; } D.start(); while (back.length) take(back.shift()); D.wade(P);
    let any = false, n = 0; for (const b of D.list) if (!b.asleep) { b.t += dt; any = true; n++; const e = hypot(...b.he) + 0.6, vx = b.v.x * 0.12, vz = b.v.z * 0.12, x0 = min(b.p.x, b.p.x + vx) - e, x1 = max(b.p.x, b.p.x + vx) + e, z0 = min(b.p.z, b.p.z + vz) - e, z1 = max(b.p.z, b.p.z + vz) + e; ready(x0, x1, z0, z1); if (n === 1) { box4[0] = x0; box4[1] = x1; box4[2] = z0; box4[3] = z1; } else { box4[0] = min(box4[0], x0); box4[1] = max(box4[1], x1); box4[2] = min(box4[2], z0); box4[3] = max(box4[3], z1); } } D.moving = n;
    for (const [k, t] of TILES) if ((t.left -= dt) < 0) shut(k, t); else if ((t.look -= dt) < 0) { t.look = 0.5; for (const c of [...t.cs]) if (c.off || !c._keys) drop(c, t, true); }
    if (!any && !orders.length && !out) return; owed = min(0.05, owed + dt); if (out > 1) { D.stats.late++; return; } // it has not kept up: the time is owed
    let act = null; if (any) { actors(P, box4); if (ACT.length) act = Float32Array.from(ACT); } const m = { n: ++seq, dt: owed, do: orders, act }; orders = []; owed = 0; if (worker) { out++; worker.postMessage(m); } else { const r = here(m); if (r) take(r); }
  };
  D.clear = () => { for (const b of D.list.slice()) D.remove(b); orders = [['clear']]; TILES.clear(); STILL.clear(); LANDS.clear(); for (const q of [...POOLS.values()]) { W().scene && W().scene.remove(q.mesh); q.g.dispose(); } POOLS.clear(); D.by.fill(null); freeId.length = 0; nextId = 1; D.list.length = 0; back.length = 0; };
})();
