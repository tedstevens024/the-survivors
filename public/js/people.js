// Round 15: how people live and fight. Z.Path finds a way on foot through buildings and yards; Z.Routine gives everyone
// in a camp a job and a day (stand watch, cook, tend, work, eat, sit by the fire, sleep) that is dropped when danger
// comes; Z.Cover finds something solid to fight from and leans out of it; Z.Pose is how they sit, lie, cook, mend and
// shift their weight; and the dead fall like everything else.
(() => {
  'use strict';
  const Z = window.Z, { clamp, damp, lerp, angDiff } = Z, V = Z.M.Vector3, Q = Z.M.Quaternion, PI = Math.PI, { sin, cos, abs, max, min, hypot, atan2 } = Math;
  const W = () => Z.World;

  // ================================================================ finding a way: A* over half-metre steps on whatever can be stood on
  const Path = (Z.Path = { queue: [], budget: 90, memo: new Map(), age: 0 }), S = 0.5, RAD = 0.3;
  Path.stand = (x, z, y) => { const w = W(), g = w.groundAt(x, z, y); if (g - y > 0.5 || y - g > 0.75) return null; return w.blocked(x, z, RAD, g, 1.55) ? null : g; };
  // can they walk straight from a to b (both {x, y, z})?
  Path.straight = (a, b) => { const d = hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.25); let y = a.y; for (let i = 1; i <= n; i++) { y = Path.stand(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, y); if (y == null) return false; } return abs(y - b.y) < 0.6; };
  Path.request = (from, to, cap = 4200) => { const r = { from: { x: from.x, y: from.y, z: from.z }, to: { x: to.x, y: to.y, z: to.z }, state: 'busy', pts: null, left: cap, open: null }; Path.queue.push(r); return r; };
  // the same steps are asked for again and again, so what was found is kept for a while (the grid is the world's)
  const cell = (i, j, y) => { const k = (i & 8191) * 8192 * 256 + (j & 8191) * 256 + ((Math.round(y * 4) + 4096) & 255); let g = Path.memo.get(k); if (g === undefined) Path.memo.set(k, (g = Path.stand(i * S, j * S, y))); return g; };
  const DIR = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  const up = (h, i) => { const n = h[i]; while (i > 0) { const p = (i - 1) >> 1; if (h[p].f <= n.f) break; h[i] = h[p]; i = p; } h[i] = n; };
  const pop = (h) => { const r = h[0], n = h.pop(); if (h.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1].f < h[c].f) c++; if (h[c].f >= n.f) break; h[i] = h[c]; i = c; } h[i] = n; } return r; };
  const key = (i, j, y) => (i + 512) * 1048576 + (j + 512) * 1024 + Math.round(y * 1.5) + 200; // floors are over two metres apart, steps under half
  Path.search = (r, n) => {
    const { from: a, to: b } = r, oi = Math.round(a.x / S), oj = Math.round(a.z / S);
    if (!r.open) { r.seen = new Map(); r.open = []; for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const y = cell(oi + di, oj + dj, a.y); if (y == null) continue; const s = { i: di, j: dj, y, g: hypot(di, dj), f: 0, p: null }; r.open.push(s); r.seen.set(key(di, dj, y), s); } r.open.sort((p, q) => p.g - q.g); }
    const h = (x, y, z) => hypot(b.x - x, b.z - z) * 1.02 + abs(b.y - y) * 1.6;
    while (n-- > 0 && r.left-- > 0) {
      const c = r.open.length ? pop(r.open) : null; if (!c) { r.state = 'fail'; return; } if (c.done) continue; c.done = true; const x = (oi + c.i) * S, z = (oj + c.j) * S;
      if (hypot(b.x - x, b.z - z) < 0.55 && abs(b.y - c.y) < 0.7) { // there: pull the string tight
        const L = [{ x: b.x, y: b.y, z: b.z }]; for (let q = c; q; q = q.p) L.push({ x: (oi + q.i) * S, y: q.y, z: (oj + q.j) * S }); L.push({ x: a.x, y: a.y, z: a.z }); L.reverse(); const out = [L[0]]; let k = 0;
        while (k < L.length - 1) { let m = min(L.length - 1, k + 14); while (m > k + 1 && !(abs(L[m].y - L[k].y) < 0.3 && Path.straight(L[k], L[m]))) m--; out.push(L[m]); k = m; }
        out.shift(); r.pts = out; r.state = 'done'; r.seen = r.open = null; return;
      }
      for (const [dx, dz, w] of DIR) {
        const i = c.i + dx, j = c.j + dz; if (abs(i) > 90 || abs(j) > 90) continue; const nx = (oi + i) * S, nz = (oj + j) * S, y = cell(oi + i, oj + j, c.y); if (y == null) continue;
        if (w > 1 && (cell(oi + i, oj + c.j, c.y) == null || cell(oi + c.i, oj + j, c.y) == null)) continue; // not round a corner
        const g = c.g + w * S + abs(y - c.y) * 0.4, k = key(i, j, y), o = r.seen.get(k); if (o && (o.done || o.g <= g)) continue; const q = { i, j, y, g, f: g + h(nx, y, nz), p: c }; r.seen.set(k, q); r.open.push(q); up(r.open, r.open.length - 1);
      }
    }
    if (r.left <= 0) { r.state = 'fail'; r.seen = r.open = null; }
  };
  Path.tick = () => { if (++Path.age > 900 || Path.memo.size > 60000) { Path.age = 0; Path.memo.clear(); } let n = Path.budget; while (n > 0 && Path.queue.length) { const r = Path.queue[0]; if (r.drop) { Path.queue.shift(); continue; } const l = r.left; Path.search(r, n); n -= max(1, l - r.left); if (r.state !== 'busy') Path.queue.shift(); else break; } };
  Path.find = (from, to) => { const r = { from, to, state: 'busy', left: 9000, open: null }; while (r.state === 'busy') Path.search(r, 2000); return r.pts; };
  // walk along a way; returns true when there. o.way: { pts, i }
  const goTo = (u, way, spd, dt) => {
    const p = way.pts[way.i]; if (!p) return true; const dx = p.x - u.pos.x, dz = p.z - u.pos.z, d = hypot(dx, dz); if (d < 0.18) { way.i++; way.stuck = 0; return way.i >= way.pts.length; }
    const st = min(spd * dt, d); u.pos.x += dx / d * st; u.pos.z += dz / d * st; u.yaw += angDiff(u.yaw, atan2(dx, dz)) * min(1, dt * 7);
    if (way.best == null || way.at !== way.i || d < way.best - 0.02) { way.best = d; way.at = way.i; way.stuck = 0; } else way.stuck = (way.stuck || 0) + dt; return false;
  };

  // ================================================================ the day in a camp
  const R = (Z.Routine = { camps: new Map() });
  // what each does when, by the hour. The night guard keeps the day guard's hours turned round.
  const DAY = {
    guard: [[0, 'sleep'], [5.5, 'eat'], [6.2, 'watch'], [12, 'eat'], [12.6, 'watch'], [18.2, 'eat'], [19, 'social'], [21.5, 'sleep']],
    nightguard: [[0, 'watch'], [6.2, 'eat'], [7, 'sleep'], [14.5, 'wash'], [15, 'build'], [17.4, 'eat'], [18.2, 'watch']],
    cook: [[0, 'sleep'], [5, 'wash'], [5.4, 'cook'], [8, 'fetch'], [9, 'build'], [10.5, 'cook'], [13, 'rest'], [15, 'garden'], [16.4, 'cook'], [19.4, 'social'], [21.8, 'sleep']],
    medic: [[0, 'sleep'], [6.4, 'wash'], [6.8, 'eat'], [7.6, 'tend'], [12.2, 'eat'], [13, 'tend'], [16.4, 'build'], [18.4, 'eat'], [19.4, 'social'], [22.4, 'sleep']],
    scavenger: [[0, 'sleep'], [6, 'wash'], [6.3, 'eat'], [7, 'work'], [8.6, 'search'], [10.6, 'haul'], [12.3, 'eat'], [13.1, 'build'], [14.8, 'search'], [15.8, 'haul'], [16.5, 'build'], [18.7, 'eat'], [19.4, 'social'], [22, 'sleep']],
  };
  R.DAY = DAY;
  R.what = (role, h) => { const D = DAY[role] || DAY.scavenger; let w = D[0][1]; for (const [a, k] of D) if (h >= a) w = k; return w; };
  // which places serve for it, best first, and how the body holds itself there
  const USE = { sleep: ['bed', 'floor', 'seat'], eat: ['seat', 'stand'], social: ['seat', 'stand'], rest: ['seat', 'room'], cook: ['fire', 'stand'], work: ['bench', 'garden', 'store', 'room'], garden: ['garden', 'bench', 'store', 'room'], haul: ['store', 'water', 'bench', 'room'], search: ['field', 'store', 'room'], patrol: ['round', 'post'], mend: ['mend', 'store', 'bench', 'room'], gather: ['gather', 'field', 'store', 'room'], fetch: ['water', 'store', 'room'], wash: ['water', 'room'], tend: ['room', 'bench'], watch: ['post', 'round'], hurt: ['seat', 'stand', 'bed', 'round'], build: ['mend', 'store', 'bench', 'room'], hide: ['bed', 'floor', 'room', 'seat', 'stand'] };
  // how long they stay at one thing before the next place, in seconds (so much, and so much more by luck), and the errand that comes between
  const STINT = { build: [90, 30], watch: [45, 30], patrol: [5, 7], search: [13, 12], gather: [12, 12], haul: [7, 7], work: [22, 18], mend: [18, 16], garden: [18, 14], cook: [26, 20], tend: [13, 12], wash: [11, 9], fetch: [9, 7], eat: [60, 40], social: [45, 45], rest: [40, 30], hurt: [16, 14] }, ERRAND = { cook: ['haul', 'fetch'], tend: ['fetch', 'work'], work: ['haul', 'search'], mend: ['haul'], garden: ['fetch'], search: ['haul'], gather: ['haul'], watch: ['patrol'], rest: ['patrol'], social: ['patrol'], build: ['gather', 'haul'] };
  const HOLD = { seat: 'sit', bed: 'sleep', floor: 'sleep', fire: 'cook', bench: 'work', garden: 'kneel', site: 'work', water: 'wash', store: 'lift', field: 'kneel', gather: 'work', mend: 'work' };
  // what they do with their hands there, one after the other (null: look about); nobody holds one pose for long
  const TURN = { site: ['work', 'work', 'lift', 'work'], field: ['kneel', null, 'lift', 'kneel', 'scan'], room: ['work', null, 'lift', 'fold'], garden: ['kneel', 'work', null], store: ['lift', null, 'work'], bench: ['work', 'work', null], gather: ['kneel', 'work', null], mend: ['work', 'work', null, 'work'], water: ['wash', 'wash', null], fire: ['cook', 'cook', 'warm'] };
  R.join = (c, u, i, s) => {
    let C = R.camps.get(c.key); if (!C) {
      R.camps.set(c.key, (C = { key: c.key, places: [], units: [], alarm: 0, ax: 0, az: 0 })); const P = C.places; let n = 0; const add = (k, q) => P.push({ k, x: q.x, z: q.z, y: q.y != null ? q.y : W().groundAt(q.x, q.z), h: q.h || 0, yaw: q.yaw || 0, ax: q.ax, az: q.az, r: q.r, roof: q.roof, fire: q.fire, by: null, n: n++ });
      for (const q of c.campPlaces || []) add(q.k, q);
      for (const q of c.campSpots) { if (q.guard) add('post', q); else if (q.inside) { add('room', q); add('floor', { ...q, h: 0.05 }); } else add(q.fire ? 'stand' : 'store', q); }
      if (!P.some(q => q.k === 'post')) add('post', c.campSpots[0]);
      // the ground around the place is theirs too: spots to walk the round by, and to go looking for things
      { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of P) { x0 = min(x0, q.x); x1 = max(x1, q.x); z0 = min(z0, q.z); z1 = max(z1, q.z); } const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.3, far = i % 3 === 2 ? 17 : 8, x = mx + cos(a) * ((x1 - x0) / 2 + far), z = mz + sin(a) * ((z1 - z0) / 2 + far), y = Path.stand(x, z, W().groundAt(x, z, W().heightAt(x, z) + 0.4)); if (y == null || (Z.Water && Z.Water.depthAt(x, z) > 0.2)) continue; add(far > 10 ? 'field' : 'round', { x, z, y, yaw: PI / 2 - a, r: 1.6 }); } }
    }
    const posts = C.places.filter(q => q.k === 'post').length, j = c.camp.jobs || (c.camp.jobs = jobs(c.camp.heads, posts));
    u.job = j[i % j.length]; u.campIdx = i; u.C = C; C.units.push(u); u.rt = { act: null, place: null, way: null, req: null, t: 0, at: false, wait: 0, alert: 0, fails: 0, seen: false, look: 0, r: (i * 0.618) % 1 }; u.hold = null;
    const h = hour(); pick(u, R.what(u.job, h)); snap(u);
  };
  // a place of your own making: the same life, but what to do when comes from whoever runs it (settle.js)
  R.adopt = (C, u, job) => { R.leave(u); u.job = job || 'scavenger'; u.C = C; C.units.push(u); u.rt = { act: null, place: null, way: null, req: null, t: 0, at: false, wait: 0, alert: 0, fails: 0, seen: false, look: 0, r: Math.random() }; u.hold = null; if (!R.camps.has(C.key)) R.camps.set(C.key, C); };
  // out of so many people: watchers for the posts by day and by night, then a cook, a medic, and the rest scavenge
  const jobs = (n, posts) => { const J = [], g = max(1, min(posts, Math.floor(n * 0.3))), g2 = max(n > 3 ? 1 : 0, min(posts, Math.floor(n * 0.25))); for (let i = 0; i < n; i++) J.push(i < g ? 'guard' : i === g ? 'cook' : i < g + 1 + g2 ? 'nightguard' : i === g + 1 + g2 ? 'medic' : 'scavenger'); return J; };
  R.jobs = jobs;
  const hour = () => (((Z.Game && Z.Game.tod) || 0.4) % 1) * 24; R.hour = hour;
  const free = (u) => { if (u.held && Z.Deeds && !u.chop) Z.Deeds.hold(u, null); if (u.rt.place && u.rt.place.by === u) u.rt.place.by = null; u.rt.place = null; };
  const pick = (u, act, on = false) => { // on: somewhere else than where they have just been
    const was = u.rt.place, done = u.rt.at && u.rt.t > 3;
    if (act === 'build' && Z.Deeds && u.C) { const S = Z.Deeds.site(u.C), j = S && Z.Deeds.next(S, u.pos.x, u.pos.z); if (j) { const T = u.rt; free(u); T.act = act; T.at = false; T.way = T.req = null; T.t = 0; j.by = u; T.place = { k: 'site', h: 0, n: 0, by: u, job: j, x: j.at.x, z: j.at.z, y: j.at.y, yaw: j.at.yaw, r: 0.5 }; T.job = j; return; } } // something here to put up or to put right (deeds.js)
    const T = u.rt, C = u.C; free(u); T.act = act; T.at = false; T.way = T.req = null; T.t = 0; let best = null, bs = 1e9; const home = act === 'sleep' ? T.bed : null; const high = act === 'watch' && !C.places.some(q => q.k === 'post' && q.roof && q.by); // somebody always keeps a lookout from a roof
    for (const [o, k] of (USE[act] || ['room']).entries()) { for (const q of C.places) { if (q.k !== k || q.by || q.bad > 2) continue; const s = o * 100 + (q === home ? -50 : 0) - (high && q.roof ? 60 : 0) + hypot(q.x - u.pos.x, q.z - u.pos.z) * 0.25 + abs(q.y - u.pos.y) * 0.5 + ((q.n * 7 + (T.r * 97 | 0)) % 13) * 0.35 + (on && q === was ? 150 : 0) + (on ? ((q.n * 31 + T.n * 17) % 23) * 0.5 : 0) + (q.last > R.t - 90 ? 12 : 0); if (s < bs) { bs = s; best = q; } } if (best && !(on && best === was)) break; }
    if (best) { if (Z.Errands && done) Z.Errands.after(u, was, best); best.by = u; best.last = R.t; T.place = best; if (act === 'sleep') T.bed = best; }
  };
  const approach = (q) => ({ x: q.ax != null ? q.ax : q.x, z: q.az != null ? q.az : q.z, y: q.y });
  const y0 = (u, q) => { let b = null, bd = 60; for (const z of Z.Zombies.list) if (z.alive) { const d = hypot(z.pos.x - u.pos.x, z.pos.z - u.pos.z); if (d < bd) { bd = d; b = z; } } return b ? atan2(b.pos.x - u.pos.x, b.pos.z - u.pos.z) : q.yaw; }; // (an eye on the nearest of them)
  const settle = (u) => { const T = u.rt, q = T.place; if (u.load && Z.Errands) { if (q && u.C && u.C.units.length && Z.Audio && hypot(u.pos.x - Z.Game.P.pos.x, u.pos.z - Z.Game.P.pos.z) < 24) (u.load === 'wood' ? Z.Audio.thud : Z.Audio.rustle)(u.pos, 0.3); Z.Errands.load(u, null); } T.at = true; T.way = T.req = null; T.fails = 0; if (!q) return; const p = HOLD[q.k]; u.fix = p === 'sit' || p === 'sleep' ? q : null; u.hold = u.fix ? null : [q.x, q.z, q.r || 1.2]; };
  const snap = (u) => { const T = u.rt, q = T.place; if (!q) { T.at = true; return; } u.pos.set(q.x, q.y, q.z); u.yaw = q.yaw; u.homeX = q.x; u.homeZ = q.z; settle(u); u.poseK = u.fix ? 1 : 0; if (u.ft) Z.Gait.off(u, u.bones, Z.Zombies.B); };
  R.snap = snap; R.pick = pick; R.free = free; R.goTo = goTo; R.leavePlace = (u) => { if (u.fix) { if (u.fix.ax != null) { u.pos.x = u.fix.ax; u.pos.z = u.fix.az; } u.fix = null; } free(u); u.rt.at = false; if (u.rt.req) u.rt.req.drop = true; u.rt.way = u.rt.req = null; u.rt.act = 'errand'; u.poseName = null; };
  // someone in a camp only acts on what they could notice: seen with nothing between, close by, heard, or raised by the others
  // too many of them for somebody alone: indoors or flat on the ground, without a sound, until they have gone by
  const hide = (u, dt) => { const T = u.rt; T.hideT = max(0, (T.hideT || 0) - dt); if ((T.count = (T.count || 0) - dt) > 0) return; T.count = 0.8 + T.r * 0.3; if (u.C.units.length > 2 || u.faction === 'militia') return; let n = 0, close = 99; for (const z of Z.Zombies.list) { if (!z.alive) continue; const d = hypot(z.pos.x - u.pos.x, z.pos.z - u.pos.z); if (d < 34) n++; if (d < close) close = d; } if (n >= 5 && close > 5) { if (!(T.hideT > 0)) R.hid = (R.hid || 0) + 1; T.hideT = 9; } else if (close < 4.5) T.hideT = 0; };
  R.sees = (u, tgt, dt, P, G) => {
    if (!u.recruited && Z.Zombies) { if (tgt && !u.rt.had) u.rt.count = 0; /* counted before the first shot */ u.rt.had = !!tgt; hide(u, dt); if (u.rt.hideT > 0 && !(tgt && tgt.kind !== 'zombie' && tgt.dist < 20)) { u.rt.alert = 0; return null; } }
    const T = u.rt, C = u.C, asleep = u.poseName === 'sleep' && u.poseK > 0.5; T.alert = max(0, T.alert - dt); T.look -= dt;
    if (Z.AI && Z.AI.conf(u, 'hurt') > 0.3) { T.alert = 14; raise(C, u, tgt); }
    const near = hypot(P.pos.x - u.pos.x, P.pos.z - u.pos.z), loud = (G && G.noise) || 0; if (loud > 0.55 && !u.recruited && near < (asleep ? 34 : 45)) { T.alert = max(T.alert, 9); T.face = [P.pos.x, P.pos.z]; raise(C, u, P.pos); }
    if (tgt) { if (T.look <= 0) { T.look = 0.35 + T.r * 0.2; T.seen = tgt.dist < (asleep ? 2.2 : 6) && abs(tgt.y - 1.2 - u.pos.y) < 2.2 && !(asleep && tgt.kind === 'player' && P.crouch > 0.5); if (!T.seen && !asleep && tgt.dist < 40) { eye.set(u.pos.x, u.pos.y + 1.6, u.pos.z); aim.set(tgt.x - eye.x, tgt.y - eye.y, tgt.z - eye.z); const d = aim.length() || 1; aim.divideScalar(d); T.seen = !W().ray(eye, aim, d - 0.6); } }
      if (T.seen) { T.alert = 12; raise(C, u, tgt); T.lostT = 0; return tgt; } T.lostT = (T.lostT || 0) + dt; if (T.alert > 0 && T.lostT < 4 && !asleep) return tgt; }
    if (C.alarm > 0 && C.alarmBy !== u) { T.wake = (T.wake || 0) + dt; if (T.wake > (asleep ? 0.8 + T.r * 2 : 0.2 + T.r * 0.5)) { T.alert = max(T.alert, 6); T.face = [C.ax, C.az]; } } else T.wake = 0;
    return null;
  };
  const eye = new V(), aim = new V();
  const raise = (C, u, tgt) => { C.alarm = 8; C.alarmBy = u; if (tgt) { C.ax = tgt.x; C.az = tgt.z; } };
  // one step of the day. Returns how fast they walk, or null when something else has their attention
  R.step = (u, dt, tgt, dP) => {
    const T = u.rt, C = u.C; if (!C) return null; if (C.t !== R.t) { C.t = R.t; C.alarm = max(0, C.alarm - dt); }
    if (tgt || T.alert > 0 || u.warnT > 0 || u.goal === 'flee') { // up, and ready
      if (Z.Errands) { if (u.errand) Z.Errands.stop(u); if (u.load) Z.Errands.load(u, null); }
      if (u.fix) { u.pos.x = u.fix.ax != null ? u.fix.ax : u.pos.x; u.pos.z = u.fix.az != null ? u.fix.az : u.pos.z; u.fix = null; } if (T.at || T.way) { const q = T.place; if (q && q.roof) u.hold = [q.x, q.z, q.r || 0.8]; else u.hold = null; u.homeX = u.pos.x; u.homeZ = u.pos.z; free(u); T.at = false; T.way = T.req = null; T.act = null; } u.poseName = null;
      if (tgt || u.warnT > 0 || u.goal === 'flee') return null; if (T.face) { u.yaw += angDiff(u.yaw, atan2(T.face[0] - u.pos.x, T.face[1] - u.pos.z)) * min(1, dt * 5); u.ready = true; } return 0;
    }
    u.ready = false; if (u.errand) { if (!(T.hideT > 0)) return Z.Errands.step(u, dt); Z.Errands.stop(u); } T.t += dt; const want = T.hideT > 0 ? 'hide' : C.want ? C.want(u, hour()) : R.what(u.job, (hour() + T.r * 0.35) % 24);
    if (want !== T.act || (!T.place && T.t > 12)) { T.n = T.n || 0; T.sub = null; pick(u, want); if (!T.place) T.at = true; }
    else if (T.at && STINT[want] && T.t > (STINT[want][0] + STINT[want][1] * ((T.r * 7 + (T.n || 0) * 0.381) % 1)) * (T.place && T.place.roof ? 2.2 : 1)) { // on to the next thing: another place, an errand between, a guard's round
      T.n = (T.n || 0) + 1; const o = T.place, E = ERRAND[want], seated = o && o.k === 'seat'; let go = want; if (want === 'eat') { if (!seated || T.n % 2) go = 'eat'; } else if (E && (T.n % 2 || T.sub == null)) go = T.sub ? want : E[(T.n >> 1) % E.length];
      if (want === 'watch' && go === 'patrol' && !C.roam && !C.places.some(q => q.k === 'post' && q.by && q.by !== u)) go = 'watch'; // never leave the camp without eyes
      pick(u, go, true); T.sub = go === want ? null : go; T.act = want; if (!T.place) T.at = true; else if (T.place === o) { settle(u); } }
    const q = T.place; if (!q) return 0;
    if (!T.at) {
      if (dP > 62) { snap(u); return 0; } const lp = Z.Errands && u.load ? Z.Errands.poseOf(u) : null; u.poseName = lp; if (u.fix) { const g = u.fix; u.fix = null; if (g.ax != null) { u.pos.x = g.ax; u.pos.z = g.az; } } if (u.poseK > 0.35 && !(lp && u.poseWas === lp) && !(Z.Errands && Z.Errands.POSES.has(u.poseWas))) return 0; u.hold = null; const a = approach(q);
      if (!T.way) { if (!T.req) { if (hypot(a.x - u.pos.x, a.z - u.pos.z) < 7 && abs(a.y - u.pos.y) < 0.4 && Path.straight(u.pos, a)) T.way = { pts: [a], i: 0 }; else T.req = Path.request(u.pos, a); } else if (T.req.state === 'done') { T.way = { pts: T.req.pts, i: 0 }; T.req = null; } else if (T.req.state === 'fail') { T.req = null; lost(u, q, dP); } if (!T.way) return 0; }
      const spd = want === 'hurt' ? 0.75 : (want === 'hide' ? 3.4 : want === 'patrol' || T.sub === 'patrol' ? 1.15 : 1.35) + T.r * 0.2; if (goTo(u, T.way, spd, dt)) { if (HOLD[q.k] === 'sit' || HOLD[q.k] === 'sleep' || hypot(q.x - u.pos.x, q.z - u.pos.z) < 1.2) { settle(u); u.homeX = q.x; u.homeZ = q.z; } else lost(u, q, dP); } else if (T.way.stuck > 1.6) { T.way = null; lost(u, q, dP); } return spd;
    }
    if (T.act === 'hide') { if (u.fix) { u.fix = null; u.hold = [q.x, q.z, 1]; } u.poseName = null; u.crouchT = 0.5; u.yaw += angDiff(u.yaw, y0(u, q)) * min(1, dt * 2); return 0; }
    // there: sit, lie down or get on with it
    if (Z.Deeds && C.site !== undefined && C.site && !C.site.gone && !u.fix) { if (q.job) { const e = Z.Deeds.work(C.site, q.job, dt, u, dP); if (e) { q.job.by = null; T.n = (T.n || 0) + 1; if (e === 'wood') { pick(u, 'gather', true); T.sub = 'gather'; } else { T.sub = null; pick(u, 'build', true); } T.act = want; if (!T.place) T.at = true; return 0; } } else Z.Deeds.yield(C.site, T.sub || T.act, dt, u); } // what comes of it (deeds.js)
    u.poseName = HOLD[q.k] || null; if (T.act === 'eat' && u.poseName === 'sit') u.poseName = 'eat'; const L = TURN[q.k], doing = T.act !== 'patrol' && T.act !== 'eat' && T.act !== 'social'; if (L && !u.fix && doing) u.poseName = L[Math.floor(T.t / 6.5 + q.n + T.r * 5) % L.length]; else if (want === 'hurt') u.poseName = u.fix ? 'wound' : dP < 42 && T.t % 13 < 7 ? 'wave' : 'scan'; else if (!u.poseName) { const i = Math.floor((T.t + T.r * 50) / 10) + Math.floor(T.r * 9); u.poseName = q.k === 'post' || q.k === 'round' ? (i % 3 === 0 ? 'scan' : null) : T.act === 'social' || T.act === 'rest' || T.act === 'eat' ? (q.warm || q.fire ? ['warm', 'talk', 'warm', 'fold'] : ['talk', 'fold', null, 'talk'])[i % 4] : null; } const wave = u.poseName === 'wave' && Z.Game ? atan2(Z.Game.P.pos.x - u.pos.x, Z.Game.P.pos.z - u.pos.z) : null, y = wave != null ? wave : q.yaw;
    if (u.fix) { const k = 1 - Math.exp(-dt * 5); u.pos.x += (q.x - u.pos.x) * k; u.pos.z += (q.z - u.pos.z) * k; u.pos.y = q.y; } u.poseH = q.h; u.yaw += angDiff(u.yaw, y + (u.poseName ? 0 : sin(u.phase * 0.05 + T.r * 9) * 0.5)) * min(1, dt * 4); return 0;
  };
  // no way there: try once more, then somewhere else; far off or out of sight they are simply put there
  const lost = (u, q, dP) => { const T = u.rt; T.fails++; if (T.fails > 1) { q.bad = (q.bad || 0) + 1; if (T.fails > 3 && dP > 16 && !inView(u, q)) { snap(u); return; } if (T.fails > 3) { free(u); T.at = true; T.t = 0; return; } pick(u, T.act); } };
  const inView = (u, q) => { const G = Z.Game, P = G && G.P; if (!P) return false; const f = (x, z) => { const dx = x - P.pos.x, dz = z - P.pos.z, d = hypot(dx, dz) || 1; return (-sin(P.yaw) * dx - cos(P.yaw) * dz) / d > 0.4; }; return f(u.pos.x, u.pos.z) || f(q.x, q.z); };
  R.leave = (u) => { if (Z.Errands) { Z.Errands.stop(u); if (u.load) Z.Errands.load(u, null); } if (!u.C) return; if (!u.rt) { u.C = null; return; } free(u); const i = u.C.units.indexOf(u); if (i >= 0) u.C.units.splice(i, 1); u.fix = null; u.poseName = null; if (u.rt.req) u.rt.req.drop = true; };
  R.drop = (key) => { Path.memo.clear(); const C = R.camps.get(key); if (C) { for (const u of C.units.slice()) R.leave(u); R.camps.delete(key); } };
  R.clear = () => { R.camps.clear(); Path.queue.length = 0; Path.memo.clear(); };

  // ================================================================ cover: something solid between you and them, near enough to run to
  const Cov = (Z.Cover = {}), o = new V(), d = new V();
  const hits = (ax, ay, az, bx, by, bz) => { o.set(ax, ay, az); d.set(bx - ax, by - ay, bz - az); const l = d.length() || 1; d.divideScalar(l); const h = W().ray(o, d, l); return h ? h.t < l - 0.15 : false; };
  // foe: { x, y (its eye), z }. Returns { x, y, z, low, side } or null. low: shoot over it; else lean out to side (-1, 1)
  Cov.find = (pos, foe, reach = 9, avoid = null) => {
    let best = null, bs = 1e9; for (let ring = 0; ring < 4; ring++) { const r = [0.01, 0.28, 0.6, 1][ring] * reach, n = ring ? 12 : 1; for (let i = 0; i < n; i++) {
      const a = (i + ring * 0.37) / n * PI * 2, x = pos.x + cos(a) * r, z = pos.z + sin(a) * r, fd = hypot(foe.x - x, foe.z - z); if (fd < 5) continue; const y = Path.stand(x, z, pos.y); if (y == null || (Z.Water && Z.Water.depthAt(x, z) > 0.8 && y < W().heightAt(x, z) + 0.3)) continue; if (avoid && avoid.some(q => q && hypot(q.x - x, q.z - z) < 1.3)) continue;
      if (!hits(foe.x, foe.y, foe.z, x, y + 0.6, z)) continue; const high = hits(foe.x, foe.y, foe.z, x, y + 1.5, z); let side = 0; const fx = (foe.x - x) / fd, fz = (foe.z - z) / fd;
      if (high) { for (const s of [1, -1]) { const px = x - fz * s * 0.75, pz = z + fx * s * 0.75; if (Path.stand(px, pz, y) != null && !hits(foe.x, foe.y, foe.z, px, y + 1.4, pz)) { side = s; break; } } if (!side) continue; }
      const sc = r + abs(fd - 16) * 0.12 + (high ? 0.8 : 0); if (sc < bs && (r < 0.3 || Path.straight(pos, { x, y, z }))) { bs = sc; best = { x, y, z, low: !high, side }; } } if (best && ring > 1) break; }
    return best;
  };
  // fight from it. Returns { spd, up }: up when they may shoot; null when there is none and they fight in the open
  Cov.step = (u, tgt, dt, fast = 4.2) => {
    let C = u.cv; if (!C) C = u.cv = { at: null, next: 0, t: 0, out: false, off: 0 }; C.next -= dt; C.t -= dt; const foe = { x: tgt.x, y: tgt.y + 0.2, z: tgt.z };
    if (C.next <= 0) { C.next = 1.6 + (u.fireCd > 0 ? u.fireCd : 0) * 0.3; const q = C.at; if (!q || !hits(foe.x, foe.y, foe.z, q.x, q.y + 0.6, q.z) || hypot(q.x - tgt.x, q.z - tgt.z) < 4.5) { const mates = u.C ? u.C.units.map(m => m !== u && m.cv && m.cv.at) : Z.NPCs.units.map(m => m !== u && m.cv && m.cv.at); C.at = Cov.find(u.pos, foe, 9, mates); C.out = false; C.t = 0.7; } }
    const q = C.at; if (!q) return null; const fx = tgt.x - q.x, fz = tgt.z - q.z, l = hypot(fx, fz) || 1; u.yaw += angDiff(u.yaw, atan2(tgt.x - u.pos.x, tgt.z - u.pos.z)) * min(1, dt * 8);
    if (u.reloadT > 0 && C.out) { C.out = false; C.t = u.reloadT; }
    if (C.t <= 0) { const wait = u.reloadT > 0 || (Z.AI && Z.AI.conf(u, 'hurt') > 0.5); if (C.out) { C.out = false; C.t = 1.1 + ((u.phase * 7) % 1) * 1.4; } else if (!wait) { C.out = true; C.t = 1.3 + ((u.phase * 3) % 1) * 1.0; } else C.t = 0.4; }
    const k = C.out && !q.low ? 0.75 : 0, gx = q.x - fz / l * q.side * k, gz = q.z + fx / l * q.side * k, dx = gx - u.pos.x, dz = gz - u.pos.z, dd = hypot(dx, dz), near = dd < 1.4; const v = near ? 2.2 : fast, st = min(v * dt, dd); if (dd > 0.02) { u.pos.x += dx / dd * st; u.pos.z += dz / dd * st; }
    if (dd < 0.4 || near) u.crouchT = C.out && (q.low || dd < 0.35) ? (q.low ? 0 : 0) : 0.3; else u.crouchT = 0; u.lean = damp(u.lean || 0, C.out && !q.low ? q.side : 0, 8, dt); if (!near && dd > 1.4) u.yaw += angDiff(u.yaw, atan2(dx, dz)) * min(1, dt * 12);
    return { spd: dd > 0.05 ? (near ? min(v, dd * 6) : v) : 0, up: C.out && dd < 0.45, run: dd > 1.4 };
  };
  Cov.drop = (u) => { u.cv = null; };

  // ================================================================ how they hold themselves
  const Pose = (Z.Pose = {}), q0 = new Q(), q1 = new Q(), eul = new Z.M.Euler();
  const LIE = new Set(['sleep']);
  Pose.apply = (u, dt, b, B, dm) => {
    const name = u.poseName, was = u.poseWas; if (name) { if (was && was !== name && LIE.has(was) !== LIE.has(name) && u.poseK > 0.05) u.poseK = max(0, u.poseK - dt * 1.6); else { u.poseWas = name; u.poseK = min(1, (u.poseK || 0) + dt * (LIE.has(name) ? 0.8 : 1.5)); } } else u.poseK = max(0, (u.poseK || 0) - dt * (LIE.has(was) ? 1.1 : 2.2));
    const K0 = u.poseK || 0; if (K0 <= 0 || !u.poseWas) return 0; const K = K0 * K0 * (3 - 2 * K0), P = u.poseWas, t = (u.poseT = (u.poseT || 0) + dt) + (u.rt ? u.rt.r * 20 : 0), set = (i, x, y, z) => { const n = b[i]; q0.copy(n.quaternion); eul.set(x, y, z); q1.setFromEuler(eul); n.quaternion.copy(q0).slerp(q1, K); }, L = dm.legLen, br = sin(t * 1.5), h = u.poseH || 0, y0 = b[B.root].position.y; let y = L - 0.03;
    const slow = sin(t * 0.37) * 0.5 + sin(t * 0.23 + 1.7) * 0.5;
    if (P === 'sit' || P === 'eat' || P === 'wound') { y = h + 0.1; set(B.root, 0.06, 0, 0); for (const s of [1, -1]) { const T = s > 0 ? B.lTh : B.rTh, S1 = s > 0 ? B.lSh : B.rSh, F = s > 0 ? B.lF : B.rF, drop = clamp((y - 0.08 - dm.legLen * 0.52) / (dm.legLen * 0.52), -0.7, 0.5); set(T, -1.45 - drop * 0.5, 0, s * 0.17); set(S1, 1.38 + drop * 0.55 + (s > 0 ? 0.18 : 0), 0, 0); set(F, 0.05, 0, 0); }
      set(B.spine, 0.2 + br * 0.012, 0, slow * 0.04); set(B.chest, 0.12 + br * 0.015, slow * 0.1, 0); set(B.neck, 0.05, slow * 0.25, 0); set(B.head, 0.1, slow * 0.35, 0); const bite = P === 'eat' ? max(0, sin(t * 0.9)) : 0, talk = P === 'sit' ? max(0, sin(t * 0.31 + 2)) * max(0, sin(t * 3.1)) * 0.5 : 0;
      set(B.lUA, -0.55, 0.1, 0.16); set(B.lFA, -1.05, 0, -0.45); set(B.lH, 0, 0, 0); set(B.rUA, -0.6 - bite * 0.45 - talk * 0.5, -0.1, -0.16); set(B.rFA, -1.05 - bite * 1.1 - talk * 0.4, 0, 0.45 + bite * 0.12); set(B.rH, 0, 0, 0); if (bite > 0.5) set(B.head, 0.22, 0, 0);
      if (P === 'wound') { const w = sin(t * 1.9), g = max(0, sin(t * 0.43)); set(B.spine, 0.34, 0, -0.05); set(B.head, 0.34 - g * 0.5, slow * 0.2, 0); set(B.lUA, -0.95, 0.1, 0.1); set(B.lFA, -0.6 - w * 0.1, 0, -0.3); set(B.rUA, -0.95 + w * 0.16, -0.1, -0.1); set(B.rFA, -0.65 - w * 0.25, 0, 0.3); } } // binding a leg, looking up now and then
    else if (P === 'sleep') { y = h + 0.13; set(B.root, -PI / 2, 0, 0); const side = u.rt && u.rt.r > 0.5 ? 1 : -1; set(B.spine, 0.03 + br * 0.012, 0, 0); set(B.chest, 0.03 + sin(t * 1.1) * 0.02, 0, 0); set(B.neck, 0.12, side * 0.3, 0); set(B.head, 0.1, side * 0.45, 0); set(B.lTh, -0.08, 0, 0.1); set(B.rTh, -0.42, 0, -0.16); set(B.lSh, 0.06, 0, 0); set(B.rSh, 0.8, 0, 0); set(B.lF, 0.5, 0, 0); set(B.rF, 0.4, 0, 0); set(B.lUA, -0.25, 0, 0.3); set(B.lFA, -1.5, 0, -0.75); set(B.rUA, 0.05, 0, -0.35); set(B.rFA, -0.25, 0, 0.1); set(B.lH, 0, 0, 0); set(B.rH, 0, 0, 0); }
    else if (P === 'kneel') { y = L * 0.56; set(B.root, 0.1, 0, 0); set(B.lTh, -1.45, 0, 0.12); set(B.lSh, 1.5, 0, 0); set(B.lF, 0, 0, 0); set(B.rTh, 0.02, 0, -0.1); set(B.rSh, 1.55, 0, 0); set(B.rF, 0.7, 0, 0); const w = sin(t * 2.2); set(B.spine, 0.42, 0, 0); set(B.chest, 0.24, w * 0.06, 0); set(B.neck, 0.05, 0, 0); set(B.head, 0.12, slow * 0.15, 0); set(B.lUA, -0.95, 0.1, 0.12); set(B.lFA, -0.55 - w * 0.12, 0, -0.15); set(B.rUA, -0.95 + w * 0.2, -0.1, -0.12); set(B.rFA, -0.6 - w * 0.25, 0, 0.15); set(B.lH, 0, 0, 0); set(B.rH, 0, 0, 0); }
    else if (P === 'wave') { y = b[B.root].position.y; const w = sin(t * 5.2); set(B.rUA, -2.75, 0, -0.35 + w * 0.28); set(B.rFA, -0.35, 0, 0.1 + w * 0.35); set(B.rH, 0, 0, w * 0.2); set(B.lUA, -0.05, 0, 0.16); set(B.lFA, -0.3, 0, 0); set(B.spine, 0.03, 0, 0.05); set(B.chest, 0, w * 0.04, 0); set(B.head, -0.05, 0, 0.04); set(B.lTh, -0.14, 0, 0.06); set(B.lSh, 0.28, 0, 0); } // arm up, weight off the bad leg
    else if (P === 'fold' || P === 'warm' || P === 'scan' || P === 'stretch' || P === 'talk') { y = b[B.root].position.y; const a = sin(t * 0.6); // standing easy
      if (P === 'fold') { set(B.rUA, -0.62, -0.1, 0.02); set(B.rFA, -1.45, 0, 1.0); set(B.lUA, -0.7, 0.1, -0.02); set(B.lFA, -1.5, 0, -1.0); set(B.spine, 0.02, 0, 0); set(B.chest, 0.02 + br * 0.015, slow * 0.12, 0); set(B.head, 0.06, slow * 0.5, 0); }
      else if (P === 'warm') { const w = sin(t * 2.3) * 0.05; set(B.rUA, -0.85 + w, 0.05, -0.04); set(B.rFA, -0.75, 0, 0.18); set(B.lUA, -0.85 - w, -0.05, 0.04); set(B.lFA, -0.75, 0, -0.18); set(B.rH, -0.55, 0, 0); set(B.lH, -0.55, 0, 0); set(B.spine, 0.2, 0, 0); set(B.chest, 0.1 + br * 0.012, 0, 0); set(B.head, 0.22, slow * 0.25, 0); }
      else if (P === 'scan') { set(B.rUA, -1.35, -0.25, -0.62); set(B.rFA, -2.05, 0, 0.55); set(B.rH, 0, 0, 0.2); set(B.lUA, -0.02, 0, 0.12); set(B.lFA, -0.25, 0, -0.05); set(B.lH, 0, 0, 0); set(B.spine, 0.02, a * 0.18, 0); set(B.chest, 0.02, a * 0.2, 0); set(B.neck, 0, a * 0.3, 0); set(B.head, -0.02, a * 0.35, 0); }
      else if (P === 'stretch') { const k = clamp(sin(min(t % 9, 3.1)), 0, 1); set(B.rUA, -0.2 - k * 2.6, 0, -0.16 - k * 0.1); set(B.lUA, -0.2 - k * 2.6, 0, 0.16 + k * 0.1); set(B.rFA, -0.3 - (1 - k) * 0.2, 0, 0.1); set(B.lFA, -0.3 - (1 - k) * 0.2, 0, -0.1); set(B.spine, -0.1 * k, 0, 0); set(B.chest, -0.12 * k, 0, 0); set(B.head, -0.2 * k, 0, 0); }
      else { const g = max(0, sin(t * 0.8)), h2 = sin(t * 3.4); set(B.rUA, -0.35 - g * 0.35, -0.1, -0.18); set(B.rFA, -0.95 - g * (0.35 + h2 * 0.2), 0, 0.25); set(B.lUA, -0.05, 0, 0.14); set(B.lFA, -0.35 - max(0, -sin(t * 0.5)) * 0.5, 0, -0.1); set(B.spine, 0.04, 0, slow * 0.03); set(B.chest, 0.03 + br * 0.012, slow * 0.1, 0); set(B.head, 0.02 + g * h2 * 0.05, slow * 0.2, 0); } }
    else if (P === 'tote' || P === 'pail' || P === 'sling') { // walking with a load: only the arms and the back have to do with it
      y = b[B.root].position.y; const a = sin(u.phase || 0) * min(1, (u.gSpd || 0) * 0.8); if (P === 'tote') { set(B.rUA, -1.85, -0.3, -0.22); set(B.rFA, -1.7, 0, 0.35); set(B.lUA, a * 0.45, 0, 0.14); set(B.lFA, -0.35, 0, 0); set(B.spine, 0.1, 0, -0.06); set(B.chest, 0.05, 0, -0.04); set(B.head, 0.02, 0.1, 0.1); }
      else if (P === 'pail') { set(B.lUA, a * 0.12, 0, 0.2); set(B.lFA, -0.12, 0, 0); set(B.lH, 0, 0, -0.1); set(B.rUA, -a * 0.5 - 0.1, 0, -0.34); set(B.rFA, -0.45, 0, 0); set(B.spine, 0.05, 0, -0.13); set(B.chest, 0.03, 0, -0.05); set(B.head, 0, 0, 0.12); if (u.loadG) { q0.identity(); for (let o = b[B.lH]; o && o !== u.mesh; o = o.parent) q0.premultiply(o.quaternion); u.loadG.quaternion.copy(q0.invert()); u.loadG.rotateX(sin((u.phase || 0) + 0.7) * 0.1 * min(1, u.gSpd || 0)); } } // (a full bucket hangs straight down)
      else { set(B.rUA, -0.95, -0.15, -0.5); set(B.rFA, -2.15, 0, 0.25); set(B.lUA, a * 0.5, 0, 0.14); set(B.lFA, -0.4, 0, 0); set(B.spine, 0.2, 0, 0); set(B.chest, 0.1, 0, 0); set(B.head, -0.12, 0, 0); } }
    else if (P === 'hand' || P === 'look') { // held out to somebody, or up to the light
      y = b[B.root].position.y; if (P === 'hand') { set(B.rUA, -1.05, -0.1, -0.05); set(B.rFA, -0.55, 0, 0.12); set(B.lUA, -0.95, 0.1, 0.05); set(B.lFA, -0.65, 0, -0.12); set(B.spine, 0.12, 0, 0); set(B.chest, 0.06, 0, 0); set(B.head, 0.1, 0, 0); } else { set(B.rUA, -0.95, -0.15, -0.1); set(B.rFA, -1.25, 0, 0.5); set(B.rH, 0, 0, slow * 0.5); set(B.lUA, -0.5, 0.1, 0.1); set(B.lFA, -1.2, 0, -0.5); set(B.spine, 0.04, 0, 0); set(B.chest, 0.05, 0, 0); set(B.head, 0.3, -0.1 + slow * 0.1, 0); } }
    else if (P === 'chop') { // both hands on a tool, up over the shoulder and down into whatever is in the way (deeds.js)
      const s = u.swing != null ? u.swing : (t * 0.9) % 1, up = s < 0.55 ? Math.sin(s / 0.55 * PI / 2) : s < 0.7 ? 1 - (s - 0.55) / 0.15 : 0, hit = s < 0.55 ? 0 : s < 0.7 ? (s - 0.55) / 0.15 : 1 - (s - 0.7) / 0.3; y = L - 0.05 - hit * 0.07;
      set(B.root, hit * 0.06, -0.25 * up + 0.2 * hit, 0); set(B.lTh, -0.34 - hit * 0.12, 0, 0.1); set(B.lSh, 0.4, 0, 0); set(B.lF, -0.06, 0, 0); set(B.rTh, 0.16, 0, -0.12); set(B.rSh, 0.3, 0, 0); set(B.rF, -0.1, 0, 0);
      set(B.spine, -0.16 * up + 0.34 * hit + 0.06, -0.3 * up + 0.24 * hit, 0); set(B.chest, -0.14 * up + 0.24 * hit, -0.34 * up + 0.3 * hit, 0); set(B.neck, 0.05, 0.2 * up, 0); set(B.head, 0.06 + up * 0.1, 0.25 * up - 0.2 * hit, 0);
      set(B.rUA, -0.5 - up * 2.0 - hit * 0.75, -0.1, -0.25 + hit * 0.2); set(B.rFA, -0.75 - up * 0.75 + hit * 0.5, 0, 0.45); set(B.rH, 0.2 - hit * 0.5, 0, 0); set(B.lUA, -0.75 - up * 1.45 - hit * 0.5, 0.35, 0.05); set(B.lFA, -1.0 - up * 0.5 + hit * 0.55, 0, -0.75); set(B.lH, 0, 0, 0); }
    else { // on their feet, hands busy: stirring, hammering and filing, washing, lifting things about
      const W1 = { cook: [0.34, 1.6], work: [0.3, 5.2], wash: [0.62, 2.6], lift: [0.45, 1.1] }[P] || [0.3, 2], w = sin(t * W1[1]), c2 = cos(t * W1[1]), beat = P === 'work' ? Math.pow(max(0, w), 2) * (sin(t * 0.6) > -0.2 ? 1 : 0.15) : w; y = L - 0.05 - (P === 'lift' ? max(0, w) * 0.12 : 0);
      set(B.spine, W1[0] + (P === 'lift' ? max(0, w) * 0.4 : 0), 0, 0); set(B.chest, 0.16 + br * 0.012, w * 0.05, 0); set(B.neck, 0.06, 0, 0); set(B.head, 0.16, slow * 0.22, 0);
      set(B.lUA, P === 'work' ? -0.75 : -0.62 - c2 * 0.06, 0.12, 0.14); set(B.lFA, -0.85, 0, -0.3); set(B.rUA, (P === 'work' ? -0.95 - beat * 0.35 : -0.8 + c2 * 0.12), -0.1 + w * 0.08, -0.14); set(B.rFA, (P === 'work' ? -0.7 - beat * 0.8 : -0.7 + w * 0.12), 0, 0.3); set(B.lH, 0, 0, 0); set(B.rH, 0, 0, 0); }
    b[B.root].position.y = lerp(y0, y, K); return K;
  };
  // standing about: weight from one leg to the other, a look round now and then, breathing
  Pose.idle = (u, k, b, B) => { const t = (u.poseT = (u.poseT || 0) + 0.016), s = sin(t * 0.45 + (u.rt ? u.rt.r * 9 : 0)), a = clamp(s * 2.2, -1, 1) * k, look = clamp(sin(t * 0.29) * 3 - 1.6, -1, 1) * k; b[B.root].position.x = a * 0.035; b[B.root].rotation.z += a * 0.045; b[B.spine].rotation.z -= a * 0.06; b[B.chest].rotation.x += sin(t * 1.6) * 0.018 * k; b[B.neck].rotation.y += look * 0.3; b[B.head].rotation.y += look * 0.45; b[B.head].rotation.x += max(0, s) * 0.06 * k; };

  // ================================================================ a person shot down falls as the others do, and drops the rifle
  Pose.fall = (u, dir, point) => {
    if (Z.Errands) { Z.Errands.stop(u); Z.Errands.load(u, null); }
    const ZM = Z.Zombies, m = u.z; if (!ZM || !ZM.kill || !m || !m.mesh || !m.bones) return null; const g = u.mesh, me = m.mesh, w = W();
    g.updateMatrixWorld(true); g.remove(me); me.position.copy(u.pos); me.rotation.set(0, u.yaw, 0); w.scene.add(me); if (Z.Gait) Z.Gait.off(u, u.bones, ZM.B); if (u.fingers) { Z.Hands.ease(u.fingers.L, Z.Hands.POSES.rest, 0.85); Z.Hands.ease(u.fingers.R, Z.Hands.POSES.rest, 0.7); } // the grip goes
    let gun = null; if (u.riflePivot && u.riflePivot.parent) { gun = u.riflePivot; const p = new V(); gun.getWorldPosition(p); gun.parent.remove(gun); gun.visible = true; const s = u.yaw + 0.8; gun.position.set(p.x + sin(s) * 0.35, w.groundAt(p.x, p.z, u.pos.y + 0.3) + 0.045, p.z + cos(s) * 0.35); gun.rotation.set(0, s + 1.2, PI / 2); w.scene.add(gun); }
    const imp = dir ? new V(dir.x * 3.2, 0.9, dir.z * 3.2) : new V(0, 0.4, 0), mats = Array.isArray(me.material) ? me.material : [me.material];
    const zb = { mesh: me, bones: m.bones, dims: m.dims, mats, rest: null, vel: new V(u.gvx || 0, 0, u.gvz || 0), pos: u.pos.clone(), yaw: u.yaw, type: 'person', base: {}, alive: true, person: true, gone: () => { if (gun) { w.scene.remove(gun); Z.disposeObj && Z.disposeObj(gun); } } };
    w.scene.remove(g); return ZM.kill(zb, imp, point || null);
  };
})();
