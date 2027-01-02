// People who live outside the camps: someone alone in the woods, a scout, a patrol, a stranger passing through, and the
// wounded man near where you land. Each gets a home of their own (a room in the nearest house, or a bedroll by a fire) and
// a day round it, out of what really lies there: they go through the crates and cars nearby, gather wood, fetch water,
// cook, mend, keep watch and sleep. It runs on Z.Routine (people.js) like a camp of one, so danger breaks it off the same way.
(() => {
  'use strict';
  const Z = window.Z, { sin, cos, min, hypot, atan2, abs, PI, random } = Math, W = () => Z.World, RO = (Z.Roam = { REACH: 42, camps: new Set() });
  const DAYS = {
    survivors: [[0, 'sleep'], [5.8, 'wash'], [6.2, 'cook'], [7, 'eat'], [7.6, 'search'], [10.4, 'haul'], [11, 'build'], [12.3, 'eat'], [13, 'search'], [15.2, 'gather'], [16.6, 'fetch'], [17.1, 'cook'], [18, 'eat'], [18.8, 'rest'], [20.4, 'watch'], [22.4, 'sleep']],
    raiders: [[0, 'watch'], [1.5, 'sleep'], [8.4, 'eat'], [9, 'patrol'], [11, 'search'], [13.4, 'haul'], [14, 'build'], [15, 'eat'], [15.6, 'search'], [18, 'patrol'], [19.6, 'cook'], [20.4, 'eat'], [21, 'watch']],
    militia: [[0, 'watch'], [2, 'sleep'], [8, 'eat'], [8.6, 'patrol'], [11, 'watch'], [13, 'eat'], [13.6, 'patrol'], [16, 'build'], [17.4, 'patrol'], [19.4, 'eat'], [20, 'watch']],
    passing: [[0, 'rest'], [5, 'search'], [9, 'patrol'], [12, 'search'], [17, 'rest'], [19, 'patrol'], [21, 'rest']],
  };
  RO.DAYS = DAYS; RO.what = (kind, h) => { const D = DAYS[kind]; let w = D[0][1]; for (const [a, k] of D) if (h >= a) w = k; return w; };

  const stand = (x, z, y) => { const w = W(), g = Z.Path.stand(x, z, y != null ? y : w.groundAt(x, z, w.heightAt(x, z) + 0.4)); return g == null || (Z.Water && Z.Water.depthAt(x, z) > 0.25) ? null : g; };
  // a place to stand beside something, facing it
  const beside = (x, z, y, near, r = 1.0) => { const a0 = atan2(near.z - z, near.x - x); for (let i = 0; i < 8; i++) { const a = a0 + ((i + 1) >> 1) * (i % 2 ? 1 : -1) * PI / 4, px = x + cos(a) * r, pz = z + sin(a) * r, g = stand(px, pz, y); if (g != null && abs(g - (y != null ? y : g)) < 1) return { x: px, z: pz, y: g, yaw: atan2(x - px, z - pz), r: 0.6 }; } return null; };

  // ---------------------------------------------------------------- the few things they carry with them
  let GEO = null, FIRE = null; const dummy = () => new Z.S.Object3D();
  const bundle = () => { if (GEO) return GEO; const w = W(), M = w.M, B = (a, b, c) => w.boxGeo(a, b, c, 1), parts = [], put = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = dummy(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.updateMatrix(); parts.push([g, m, o.matrix.clone()]); };
    put(B(0.74, 0.07, 1.86), M.fabricB || M.fabric, 0, 0.04, 0); put(B(0.7, 0.05, 1.2), M.fabric, 0.02, 0.095, 0.3, 0, 0.03); put(B(0.48, 0.1, 0.28), M.fabricB || M.fabric, 0, 0.11, -0.74);
    put(B(0.34, 0.46, 0.22), M.fabric, 0.72, 0.23, -0.6, -0.16, 0.4); put(B(0.26, 0.18, 0.1), M.fabricB || M.fabric, 0.68, 0.2, -0.45, -0.16, 0.4);
    return (GEO = parts); };
  const hearth = () => { if (FIRE) return FIRE; const w = W(), M = w.M, parts = [], put = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = dummy(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.updateMatrix(); parts.push([g, m, o.matrix.clone()]); }, st = M.stone || M.concrete || M.wood;
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; put(Z.Geo.sphere(0.11 + (i % 3) * 0.02, 7, 5), st, cos(a) * 0.42, 0.05, sin(a) * 0.42, i, a, 0); } for (let i = 0; i < 4; i++) put(Z.Geo.cylinder(0.035, 0.045, 0.62, 6), M.wood, cos(i * 1.57) * 0.09, 0.12, sin(i * 1.57) * 0.09, 1.25 * sin(i * 1.57 + 1.57), 0, 1.25 * cos(i * 1.57 + 0.3)); return (FIRE = parts); };
  const build = (parts, x, y, z, yaw) => { const g = new Z.S.Group(); for (const [geo, m, mx] of parts) { const o = new Z.S.Mesh(geo, m); o.matrix.copy(mx); o.matrix.decompose(o.position, o.quaternion, o.scale); o.castShadow = o.receiveShadow = true; o.userData.shared = true; g.add(o); } g.position.set(x, y, z); g.rotation.y = yaw; W().scene.add(g); return g; };
  const lay = (C, x, y, z, yaw) => { (C.kit = C.kit || { g: [] }).g.push(build(bundle(), x, y, z, yaw)); };
  const light = (C, x, y, z) => { const K = (C.kit = C.kit || { g: [] }); K.g.push(build(hearth(), x, y, z, 0)); K.fire = { x, y: y + 0.16, z, r: 0.42 }; K.lamp = { x, y: y + 0.55, z, color: new Z.M.Color(1, 0.52, 0.2), i: 1.7, d: 9, flick: 0.5, always: true }; W().fires.push(K.fire); W().emitters.push(K.lamp); };
  const pack = (C) => { const K = C.kit; if (!K) return; C.kit = null; const w = W(); for (const g of K.g) w.scene.remove(g); if (K.fire) { const i = w.fires.indexOf(K.fire), j = w.emitters.indexOf(K.lamp); if (i >= 0) w.fires.splice(i, 1); if (j >= 0) w.emitters.splice(j, 1); } }; // (the shapes are shared and stay)

  // ---------------------------------------------------------------- what there is to do round here
  const near = (L, x, z, r) => { const o = []; for (const q of L) { const d = hypot(q.x - x, q.z - z); if (d < r) o.push([d, q]); } return o.sort((a, b) => a[0] - b[0]).map(q => q[1]); };
  RO.look = (C) => {
    const w = W(), hx = C.hx, hz = C.hz, P = C.places = C.places.filter(q => q.home || q.by), add = (k, q, o) => { if (q) P.push(Object.assign({ k, h: 0, yaw: 0, r: 0.7, by: null, n: (C.seq = (C.seq || 0) + 1) }, q, o)); };
    const things = [], put = (p, r) => { if (p) things.push({ x: p.x, z: p.z, y: p.y, r }); }; const ch = w.CH, c0 = Math.round(hx / ch), c1 = Math.round(hz / ch);
    for (let i = c0 - 1; i <= c0 + 1; i++) for (let j = c1 - 1; j <= c1 + 1; j++) { const c = w.chunks.get(i + ',' + j); if (!c || (c.camp && Z.Camps && Z.Camps.lived && Z.Camps.lived(c.cx, c.cz))) continue; for (const s of c.stations || []) put(s.pos, 1.0); for (const b of c.bodies || []) put(b.pos, 2.2); for (const d of c.destructs || []) if (d.kind === 'wreck' || d.kind === 'crate') put(d, d.kind === 'wreck' ? 2.0 : 1.0); for (const t of c.trees || []) if (((t.x * 13 + t.z * 7) | 0) % 5 === 0) put({ x: t.x, z: t.z, y: t.y, tree: 1 }, 1.1); }
    let n = 0; for (const q of near(things, hx, hz, RO.REACH)) { if (n > 11) break; if (P.some(p => hypot(p.x - q.x, p.z - q.z) < 2)) continue; const b = beside(q.x, q.z, null, { x: hx, z: hz }, q.r); if (b && (q.y == null || abs(b.y - q.y) < 1.6)) { add('field', b); n++; } }
    let t = 0; const mid = w.chunks.get(c0 + ',' + c1); for (const q of near((mid && mid.trees) || [], hx, hz, 30)) { if (t > 4) break; const b = beside(q.x, q.z, null, { x: hx, z: hz }, 1.3); if (b) { add('gather', b); t++; } }
    for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2 + C.turn, r = 9 + (i * 5 % 3) * 5, x = hx + cos(a) * r, z = hz + sin(a) * r, y = stand(x, z); if (y != null) add('round', { x, z, y, yaw: PI / 2 - a, r: 1.4 }); } // and the ground they keep an eye on
    if (Z.Water) for (let i = 0; i < 12 && !P.some(p => p.k === 'water'); i++) { const a = i / 12 * PI * 2; for (let r = 8; r < 46; r += 2) if (Z.Water.depthAt(hx + cos(a) * r, hz + sin(a) * r) > 0.12) { const x = hx + cos(a) * (r - 1.6), z = hz + sin(a) * (r - 1.6), y = stand(x, z); if (y != null) add('water', { x, z, y, yaw: PI / 2 - a }); break; } }
  };
  // where they sleep: a room behind the nearest door, or under the sky
  const settleIn = (C, u) => {
    const w = W(), P = C.places, add = (k, q, o) => { if (q) P.push(Object.assign({ k, h: 0, yaw: 0, r: 0.7, by: null, home: true, n: (C.seq = (C.seq || 0) + 1) }, q, o)); }; let door = null, bd = 34, B = null;
    if (!C.light && !C.out) for (const b of w.buildings) { if (!b.doors || !b.doors.length || /^camp/.test(b.use || '')) continue; const d = b.doors[0], e = hypot(d.x - u.pos.x, d.z - u.pos.z); if (e < bd && d.inside) { bd = e; door = d; B = b; } }
    let fx = 0, fz = 0, y = null;
    if (door) { const ix = door.inside[0], iz = door.inside[1], l = hypot(ix - door.x, iz - door.z) || 1, nx = (ix - door.x) / l, nz = (iz - door.z) / l; // in through the door, and to one side of it
      for (const [f, s] of [[1.2, 1.7], [1.2, -1.7], [2.4, 1.2], [2.4, -1.2], [2.0, 0], [3.4, 0]]) { const x = ix + nx * f - nz * s, z = iz + nz * f + nx * s, g = Z.Path.stand(x, z, B.base + 0.1); if (g == null || abs(g - B.base) > 0.4) continue; const a = Z.Path.stand(x - nx * 1.1, z - nz * 1.1, g); if (a == null || !Z.Path.straight({ x: x - nx * 1.1, y: a, z: z - nz * 1.1 }, { x, y: g, z })) continue; const yaw = atan2(nx, nz); lay(C, x, g, z, yaw + PI); add('bed', { x, z, y: g, h: 0.1, yaw: yaw + PI, ax: x - nx * 1.1, az: z - nz * 1.1 }); add('room', { x: x - nx * 1.1, z: z - nz * 1.1, y: a, yaw: yaw }); y = g; break; }
      if (y != null) { const ox = door.x - nx * 1.5, oz = door.z - nz * 1.5, g = stand(ox, oz); if (g != null) add('post', { x: ox, z: oz, y: g, yaw: atan2(-nx, -nz), r: 1.2 }); fx = door.x - nx * 4.2; fz = door.z - nz * 4.2; for (const s of [3.1, -3.1, 5.2]) { const x = door.x - nx * 0.75 - nz * s, z = door.z - nz * 0.75 + nx * s, m = stand(x, z); if (m != null) add('mend', { x, z, y: m, yaw: atan2(nx, nz) }); } C.hx = door.x; C.hz = door.z; } } // the wall beside the door is theirs to mend
    if (y == null) { for (let i = 0; i < 10 && y == null; i++) { const a = i * 2.4, r = i * 0.9, x = u.pos.x + cos(a) * r, z = u.pos.z + sin(a) * r, g = stand(x, z), e = stand(x + 1.0, z); if (g == null || e == null || abs(e - g) > 0.25) continue; y = g; C.hx = x; C.hz = z; fx = x + 1.9; fz = z + 0.3; if (!C.light) { lay(C, x, g + 0.02, z, 0); add('bed', { x, z, y: g, h: 0.1, yaw: 0, ax: x + 1.0, az: z }); } } }
    if (!C.light) { for (let i = 0; i < 8; i++) { const a = i * PI / 4, x = fx + cos(a) * i * 0.35, z = fz + sin(a) * i * 0.35, g = stand(x, z); if (g == null || w.groundAt(x, z, g + 2.6) > g + 0.5) continue; light(C, x, g, z); for (let j = 0, k = 0; j < 7; j++) { const b = j * PI * 2 / 7 + 0.6, sx = x + cos(b) * 1.15, sz = z + sin(b) * 1.15, sy = stand(sx, sz); if (sy == null) continue; const q = { x: sx, z: sz, y: sy, yaw: atan2(x - sx, z - sz), fire: true, warm: true }; add(k === 0 ? 'fire' : k === 1 ? 'seat' : 'stand', q, k === 1 ? { h: 0.02, ax: sx, az: sz } : null); if (++k > 3) break; } break; }
      add('store', beside(C.hx, C.hz, null, { x: fx, z: fz }, 1.5)); add('bench', beside(C.hx, C.hz, null, { x: fx + 2, z: fz + 2 }, 1.9)); }
    C.home = true;
  };

  // ---------------------------------------------------------------- somebody new
  RO.give = (u, kind, far) => {
    const C = { key: '~' + u.id, roam: true, light: kind === 'passing', places: [], units: [], alarm: 0, ax: 0, az: 0, hx: u.pos.x, hz: u.pos.z, turn: random() * 6, kind, next: 0 };
    C.want = kind === 'hurt' ? () => 'hurt' : (q, h) => RO.what(kind, (h + q.rt.r * 0.5) % 24); settleIn(C, u); RO.look(C); C.next = 60; RO.camps.add(C); Z.Routine.adopt(C, u, kind === 'hurt' ? 'hurt' : kind === 'militia' ? 'guard' : 'scavenger'); u.homeX = C.hx; u.homeZ = C.hz; if (far && !C.light) { Z.Routine.pick(u, C.want(u, Z.Routine.hour())); Z.Routine.snap(u); } return C;
  };
  // who still has nothing: called for each person who has no camp; one of them a frame is enough
  let made = 0; RO.frame = () => { made = 0; for (const C of RO.camps) if (!C.units.length || !C.units[0].alive) { pack(C); RO.camps.delete(C); if (Z.Routine) Z.Routine.camps.delete(C.key); } };
  RO.tick = (u, dt, dP) => {
    const C = u.C; if (C) { if (C.roam && !C.out && !u.fix && C.places.some(q => q.k === 'bed' && q.bad > 1)) { C.out = true; pack(C); Z.Routine.free(u); C.places = []; settleIn(C, u); RO.look(C); u.rt.act = null; u.rt.way = u.rt.req = null; u.rt.at = false; } // no way into that house: they sleep outside instead
      if (C.roam && (C.next -= dt) < 0) { C.next = 90 + random() * 40; if (!C.units.some(q => q.rt && q.rt.way)) RO.look(C); } return; }
    if (made || u.recruited || u.passing || (u.nemesisId && !u.eventId) || dP > 95) return; if ((u.newT = (u.newT || 0) + dt) < 0.4) return; if (W().isLoaded && !W().isLoaded(u.pos.x, u.pos.z)) return; made = 1; RO.give(u, u.rescueTarget ? 'hurt' : u.chunkKey || u.lives ? u.faction : 'passing', dP > 45);
  };
  // across open country toward somewhere far: straight on, and round whatever turns out to be in the way
  RO.walk = (u, x, z, spd, dt) => {
    const g = u.trek || (u.trek = { t: 0, x: u.pos.x, z: u.pos.z, off: 0, side: 1, turn: 0 }); g.t += dt; g.turn -= dt;
    if (g.t > 0.7) { const got = hypot(u.pos.x - g.x, u.pos.z - g.z); if (got < spd * g.t * 0.45) { if (g.turn > -2.5) { g.off = min(2.6, g.off + 0.55); if (g.off > 2.4) { g.off = 0.8; g.side = -g.side; } } else { g.off = 1.1; g.side = random() < 0.5 ? 1 : -1; } g.turn = 1.5 + g.off; } g.t = 0; g.x = u.pos.x; g.z = u.pos.z; }
    const a = atan2(x - u.pos.x, z - u.pos.z) + (g.turn > 0 ? g.off * g.side : 0); u.pos.x += sin(a) * spd * dt; u.pos.z += cos(a) * spd * dt; u.yaw += Z.angDiff(u.yaw, a) * min(1, dt * 5); return spd;
  };
  RO.clear = () => { for (const C of RO.camps) pack(C); RO.camps.clear(); }; RO.pack = pack;
})();
