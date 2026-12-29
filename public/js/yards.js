// Round 11i (world generator 13): what goes with a building outside it. Homes in the medium city get an attached two-car
// garage or a carport, a shed, a patio and a board fence; blocks of projects stand round a shared court downtown; an
// L-shaped motel with its laundry and ice machine, garden flats round an empty pool, a storage yard with an office and a
// gate, a convenience store with a walk-in cooler and a car wash beside the pumps. Built with country.js's frame.
(() => {
  const Z = window.Z;
  const Y = (Z.Yards = {});
  const W = () => Z.World, F = (...a) => Z.Country.frame(...a);
  const T1 = 0.14; // thin walls

  // a wall along x (axis 'x', at z = k) or z in a frame, with openings [{a, b, y0, y1}]
  function wall(f, axis, k, a0, a1, h, mat, ops = [], cm = 'wood', t = T1) {
    const put = (a, b, y0, y1) => { if (b - a < 0.03 || y1 - y0 < 0.03) return; const L = b - a, m = (a + b) / 2, hh = y1 - y0; if (axis === 'x') f.box(L, hh, t, mat, m, (y0 + y1) / 2, k); else f.box(t, hh, L, mat, k, (y0 + y1) / 2, m); if (y0 < 1.9) { if (axis === 'x') f.colBox(a, b, k - t / 2, k + t / 2, y0 - (y0 ? 0 : 0.2), y1, cm); else f.colBox(k - t / 2, k + t / 2, a, b, y0 - (y0 ? 0 : 0.2), y1, cm); } };
    let cur = a0; for (const o of ops.slice().sort((p, q) => p.a - q.a)) { put(cur, o.a, 0, h); put(o.a, o.b, 0, o.y0 || 0); put(o.a, o.b, o.y1, h); cur = o.b; } put(cur, a1, 0, h);
  }
  // a low gable over w x d at height h, ridge along local z
  function gable(f, w, d, h, up, mat, end, over = 0.3) {
    const half = w / 2 + over, slope = Math.hypot(half, up), ang = Math.atan2(up, half);
    for (const s of [-1, 1]) f.box(slope + 0.06, 0.07, d + over * 2, mat, s * half / 2, h + up / 2 + 0.02, 0).rotation.z = -s * ang;
    const p = Z.Geo.path(); p.moveTo(-w / 2, 0); p.lineTo(w / 2, 0); p.lineTo(0, up * (w / 2) / half); p.lineTo(-w / 2, 0); const g = Z.Geo.extrude(p, { depth: 0.1, bevelEnabled: false });
    for (const s of [-1, 1]) f.add(g, end, 0, h, s * d / 2 - 0.05);
  }
  const loot = (c, f, lx, lz, y, tier) => { const [x, z] = f.toW(lx, lz); c.loot.push({ x, z, y: f.base + y, tier }); };
  // a car left standing in a frame, nose along local z
  function car(c, f, lx, lz, y, turn, r) {
    const Wd = W(), M = Wd.M, g = Wd.makeCar(r); if (r() < 0.3) g.traverse(o => { if (o.isMesh && o.material !== M.glass) o.material = M.cars[4]; });
    g.rotation.y = Math.PI / 2 + turn; g.position.set(lx, y, lz); f.g.add(g); const [x, z] = f.toW(lx, lz); c.addCol(Wd.makeOBB(x, z, 4.2, 1.9, f.theta + Math.PI / 2 + turn, f.base + y - 0.1, f.base + y + 1.4, 'metal'));
  }
  const mats = () => Z.Interiors.mats();

  // ---------------------------------------------------------------- homes in the medium city
  // What a home's lot holds. The lot runs 6.4 to 19.6 m from the crossing both ways.
  Y.plan = (c, sx, sz, Wb) => {
    const Wd = W(), q = Z.rng(Wd.hash(c.cx * 2 + (sx > 0 ? 1 : 0), c.cz * 2 + (sz > 0 ? 1 : 0), 0x9a7d) | 0), k = q();
    const o = { q, kind: 'drive', Wb, shift: 0, shed: q() < 0.55, patio: q() < 0.6, fence: q() < 0.45 };
    if (Wb > 9) { o.shed = false; return o; } // a long ranch house fills its lot side to side
    if (k < 0.42) { o.kind = 'garage'; o.Wb = 7.3; o.Wg = 5.1; } else if (k < 0.7) { o.kind = 'carport'; o.Wb = Math.min(Wb, 8.2); o.Wg = 3.1; } else return o;
    o.Db = 8.6; o.along = 2.4; o.lat = 6.65 + o.Wb / 2; // the house moves toward the crossing, the cars stand on its far side
    o.latG = 6.65 + o.Wb + o.Wg / 2 + 0.02; return o;
  };
  Y.home = function* (c, b, o, P, theta) { // P(across, depth): lot coordinates to world, depth from the street back
    const Wd = W(), M = Wd.M, r = o.q, sid = b.style === 'clapboard' ? M.siding : M.brick, parts = (b.yard = { kind: o.kind });
    const front = 6.4 + (o.along || 2.6);
    if (o.kind === 'garage') {
      const D = 5.7, w = o.Wg, h = 2.55, [x, z] = P(o.latG, front + 0.5 + D / 2), f = F(c, x, z, theta, w / 2, D / 2), hw = w / 2, hd = D / 2;
      f.footing(w + 0.1, D + 0.1); f.box(w, 0.08, D, M.concrete, 0, 0.02, 0); f.floorCol(-hw, hw, -hd, hd, 0.06);
      const st = r(), md = -hw + 0.8, wn = 1.0; // the big door: up, stuck half way, or down; a small door at the back
      wall(f, 'x', -hd, -hw, hw, h, sid, [{ a: -2.15, b: 2.15, y1: 2.2 }]); wall(f, 'x', hd, -hw, hw, h, sid, [{ a: md - 0.45, b: md + 0.45, y1: 2.05 }, { a: wn - 0.5, b: wn + 0.5, y0: 1.1, y1: 1.9 }]); wall(f, 'z', -hw, -hd, hd, h, sid); wall(f, 'z', hw, -hd, hd, h, sid);
      f.box(1.0, 0.8, 0.03, M.glass, wn, 1.5, hd); f.colBox(wn - 0.5, wn + 0.5, hd - 0.04, hd + 0.04, 1.1, 1.9, 'glass');
      const drop = st < 0.45 ? 0.35 : st < 0.7 ? 1.15 : 2.2; for (let k = 0; k < Math.ceil(drop / 0.55); k++) { const hh = Math.min(0.54, drop - k * 0.55); f.box(4.3, hh, 0.05, M.paintW, 0, 2.2 - k * 0.55 - hh / 2, -hd + 0.06); f.box(4.2, 0.02, 0.02, M.steel, 0, 2.2 - k * 0.55 - hh + 0.02, -hd + 0.02); }
      if (drop > 0.5) f.colBox(-2.15, 2.15, -hd, -hd + 0.1, 2.2 - drop, 2.2, 'metal'); if (drop < 0.5) f.box(4.2, 0.05, 1.8, M.paintW, 0, 2.38, -hd + 1.0); for (const s of [-1, 1]) { f.box(0.05, 0.05, 2.6, M.steel, s * 2.12, 2.36, -hd + 1.35); f.box(0.03, h - 2.36, 0.03, M.steel, s * 2.12, (h + 2.36) / 2, -hd + 2.6); } // the tracks it runs on
      const lf = f.box(0.88, 2.0, 0.04, M.wood, md - 0.42, 1.03, hd - 0.42); lf.rotation.y = 1.35;
      gable(f, w, D, h, 0.9, M.roof, sid); let bay = -1;
      if (r() < 0.55) { const sd = r() < 0.5 ? 1 : -1; car(c, f, sd > 0 ? 1.15 : -1.05, -0.35, 0.06, (r() - 0.5) * 0.05, r); bay = -sd; } else { f.box(0.9, 0.35, 0.5, mats().red, 0.9, 0.35, -0.6); f.box(0.55, 0.2, 0.4, M.iron, 0.9, 0.6, -0.6); f.add(Z.Geo.cylinder(0.015, 0.015, 1.1, 6), M.steel, 0.9, 0.85, 0.05, 0.7); f.colBox(0.45, 1.35, -0.9, -0.3, 0, 0.7, 'metal'); } // or a mower
      // the bench along the back wall under the window, tools on a board, tins, a shelf of boxes
      f.box(1.9, 0.06, 0.55, M.wood, 1.35, 0.9, hd - 0.36); for (const s of [0.45, 2.25]) f.box(0.08, 0.86, 0.5, M.wood, s, 0.46, hd - 0.36); f.colBox(0.4, 2.3, hd - 0.64, hd - 0.08, 0, 0.94, 'wood'); f.box(0.3, 0.22, 0.2, mats().red, 1.9, 1.04, hd - 0.35); loot(c, f, 1.2, hd - 0.36, 0.95, 1);
      f.box(0.03, 0.9, 1.4, M.wood, hw - 0.1, 1.6, 1.0); for (let k = 0; k < 5; k++) f.box(0.02, 0.3 + (k % 3) * 0.08, 0.05, M.steel, hw - 0.13, 1.65, 0.45 + k * 0.27); if (r() < 0.6) loot(c, f, -hw + 0.6, -hd + 0.8, 0.08, 1);
      f.cover(-hw, hw, -hd, hd); f.done(5); c.avoid.push([x, z, 3.9]); parts.garage = { x, z, base: f.base + 0.06, door: f.toW(0, -hd - 0.8), back: f.toW(md, hd + 0.8), inside: f.toW(md, hd - 1.0), bay: [f.toW(bay * 1.2, -hd - 0.8), f.toW(bay * 1.2, -hd + 1.2)], state: drop < 0.5 ? 'open' : drop < 2 ? 'half' : 'shut' };
      const [ax, az] = P(o.latG, 6.1), [ex, ez] = P(o.latG, front + 0.55); c.statics.add(Wd.ribbon(ax, az, ex, ez, 4.4, 0.035, M.concrete, c.ox, c.oz, 0.25)); c.cover.push([Math.min(ax, ex) - 2.3, Math.max(ax, ex) + 2.3, Math.min(az, ez) - 2.3, Math.max(az, ez) + 2.3]);
      yield;
    } else if (o.kind === 'carport') {
      const D = 5.4, w = o.Wg, h = 2.35, [x, z] = P(o.latG, front + 1.2 + D / 2), f = F(c, x, z, theta, w / 2, D / 2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const px = sx * (w / 2 - 0.12), pz = sz * (D / 2 - 0.3), lo = f.lo - f.base - 0.2; f.box(0.1, h - lo, 0.1, M.paintW, px, (h + lo) / 2, pz); f.colBox(px - 0.06, px + 0.06, pz - 0.06, pz + 0.06, lo, h, 'metal'); }
      f.box(w + 0.3, 0.06, D + 0.4, M.steel, 0, h + 0.05, 0).rotation.z = 0.05; for (let k = -2; k <= 2; k++) f.box(w, 0.1, 0.06, M.paintW, 0, h - 0.04, k * D / 4.6);
      const [ax, az] = P(o.latG, 6.1), [ex, ez] = P(o.latG, front + 1.2 + D); c.statics.add(Wd.ribbon(ax, az, ex, ez, 2.6, 0.035, M.concrete, c.ox, c.oz, 0.25)); c.cover.push([Math.min(ax, ex) - 1.4, Math.max(ax, ex) + 1.4, Math.min(az, ez) - 1.4, Math.max(az, ez) + 1.4]);
      f.done(4); parts.carport = { x, z }; if (r() < 0.5) { c.addVehicle(x, z, theta + Math.PI / 2 + (r() - 0.5) * 0.06); parts.carport.car = true; } else { const [lx, lz] = P(o.latG + 0.8, front + D); c.loot.push({ x: lx, z: lz, y: null, tier: 0 }); } c.avoid.push([x, z, 3.0]);
      yield;
    }
    const back = o.kind === 'drive' ? null : front + o.Db; // where the back yard starts
    if (o.shed && back != null) {
      const w = 2.2, D = 1.9, h = 1.95, [x, z] = P(19.55 - w / 2 - 0.15, 19.5 - D / 2 - 0.15), f = F(c, x, z, theta, w / 2, D / 2), hw = w / 2, hd = D / 2;
      f.footing(w, D); f.box(w, 0.08, D, M.wood, 0, 0.03, 0); f.floorCol(-hw, hw, -hd, hd, 0.07); wall(f, 'x', -hd, -hw, hw, h, M.barn, [{ a: -0.45, b: 0.45, y1: 1.85 }], 'wood', 0.08); wall(f, 'x', hd, -hw, hw, h, M.barn, [], 'wood', 0.08); wall(f, 'z', -hw, -hd, hd, h, M.barn, [], 'wood', 0.08); wall(f, 'z', hw, -hd, hd, h, M.barn, [], 'wood', 0.08);
      gable(f, w, D, h, 0.55, M.roof, M.barn, 0.15); const lf = f.box(0.88, 1.8, 0.04, M.barn, -0.62, 0.95, -hd - 0.42); lf.rotation.y = 1.9;
      f.box(w - 0.2, 0.04, 0.35, M.wood, 0, 1.15, hd - 0.24); f.colBox(-hw, hw, hd - 0.42, hd, 1.1, 1.2, 'wood'); f.box(0.3, 0.25, 0.25, mats().red, -0.5, 1.3, hd - 0.24); for (let k = 0; k < 3; k++) f.add(Z.Geo.cylinder(0.018, 0.018, 1.5, 6), M.wood, hw - 0.15 - k * 0.12, 0.8, hd - 0.5 + k * 0.05, -0.15); loot(c, f, 0.3, hd - 0.35, 1.2, 1);
      f.cover(-hw, hw, -hd, hd); f.done(3); c.avoid.push([x, z, 1.7]); parts.shed = { x, z, base: f.base + 0.07, door: f.toW(0, -hd - 0.7) }; yield;
    }
    if (o.patio) {
      // a patio by the back wall, away from the back door and its steps
      const doors = (b.doors || []).map(d => b.toL(d.x, d.z)).filter(q => q[1] > 0), room = o.kind === 'drive' ? 19.5 - (6.4 + 2.6 + b.hd * 2) : 19.4 - back, D = Math.min(2.4, room - 0.1), w = 3.2;
      const lx = [b.hw - 1.8, -b.hw + 1.8, 0].find(q => !doors.some(d => Math.abs(d[0] - q) < w / 2 + 0.9));
      if (D > 1.5 && lx != null) {
        const [x, z] = b.toW(lx, b.hd + 0.12 + D / 2), f = F(c, x, z, theta, w / 2, D / 2), gy = f.base - 0.02; f.footing(w, D); f.box(w, 0.08, D, M.concrete, 0, 0.01, 0); f.floorCol(-w / 2, w / 2, -D / 2, D / 2, 0.05); void gy;
        f.add(Z.Geo.cylinder(0.5, 0.5, 0.04, 16), M.paintW, 0, 0.74, 0); f.add(Z.Geo.cylinder(0.03, 0.03, 2.2, 6), M.steel, 0, 1.15, 0); f.colCirc(0, 0, 0.48, 0, 0.78, 'metal'); if (r() < 0.6) { const u = f.add(Z.Geo.cone(1.15, 0.4, 8), r() < 0.5 ? M.fabric : M.fabricB, 0, 2.3, 0); u.rotation.z = r() < 0.3 ? 0.35 : 0; }
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5, px = Math.cos(a) * 1.0, pz = Math.sin(a) * Math.min(1.0, D / 2 - 0.3); f.box(0.42, 0.04, 0.42, M.paintW, px, 0.44, pz); f.box(0.42, 0.45, 0.04, M.paintW, px + Math.cos(a) * 0.2, 0.68, pz + Math.sin(a) * 0.2).rotation.y = Math.PI / 2 - a; for (const s of [-1, 1]) f.box(0.04, 0.42, 0.36, M.paintW, px + s * 0.18, 0.23, pz); f.colBox(px - 0.21, px + 0.21, pz - 0.21, pz + 0.21, 0, 0.5, 'wood'); }
        f.cover(-w / 2, w / 2, -D / 2, D / 2); f.done(3); c.avoid.push([x, z, 1.9]); parts.patio = { x, z }; yield;
      }
    }
    if (o.fence) {
      // a board fence along the back of the lot, some boards gone
      const g = new Z.S.Group(), gap = 8 + r() * 9; let run = null, n = 0; const end = () => { if (!run || run[1] - run[0] < 0.5) { run = null; return; } const [ax, az] = P(run[0], 19.75), [ex, ez] = P(run[1], 19.75), y = Math.min(Wd.heightAt(ax, az), Wd.heightAt(ex, ez)); c.addCol({ t: 'b', x0: Math.min(ax, ex) - 0.05, x1: Math.max(ax, ex) + 0.05, z0: Math.min(az, ez) - 0.05, z1: Math.max(az, ez) + 0.05, y0: y - 0.3, y1: Math.max(Wd.heightAt(ax, az), Wd.heightAt(ex, ez)) + 1.6, mat: 'wood' }); run = null; };
      for (let a = 7.0; a < 19.5; a += 0.2) { const gone = Math.abs(a - gap) < 0.75 || r() < 0.03; if (Math.abs(a - gap) < 0.75) { end(); continue; } if (run && a - run[0] > 2.4) end(); if (run) run[1] = a + 0.2; else run = [a, a + 0.2]; if (gone) continue; const [x, z] = P(a + 0.1, 19.75), m = new Z.S.Mesh(Wd.boxGeo(0.18, 1.6 + r() * 0.06, 0.025, 1), M.wood); m.position.set(x - c.ox, Wd.heightAt(x, z) + 0.8, z - c.oz); m.rotation.y = theta; m.rotation.z = r() < 0.06 ? 0.15 : 0; g.add(m); n++; } end();
      for (const yy of [0.45, 1.25]) for (let a = 7.0; a < 19.4; a += 1.55) { if (Math.abs(a + 0.77 - gap) < 1.5) continue; const [x, z] = P(a + 0.77, 19.79), m = new Z.S.Mesh(Wd.boxGeo(1.56, 0.07, 0.04, 1), M.wood); m.position.set(x - c.ox, Wd.heightAt(x, z) + yy, z - c.oz); m.rotation.y = theta; g.add(m); }
      if (n) { g.traverse(q => { if (q.isMesh) q.castShadow = true; }); Wd.mergeGroupByMat(g); g.userData.cullRadius = 8; c.statics.add(g); parts.fence = n; }
    }
  };

  // ---------------------------------------------------------------- the projects: four slabs round a court
  // The corner where four downtown blocks meet: now and then all four lots there are one housing project.
  Y.projects = (cx, cz, sx, sz) => {
    const Wd = W(); if (Wd.gen < 13) return false;
    const x = cx + (sx > 0 ? 1 : 0), z = cz + (sz > 0 ? 1 : 0); if ((Wd.hash(x, z, (Wd.theme.seed ^ 0x9403) | 0) >>> 3) % 9) return false;
    for (const a of [0, 1]) for (const b of [0, 1]) if (Wd.chunkInfo(x - a, z - b).zone !== 'bigcity') return false;
    return true;
  };
  Y.court = function* (c, sx, sz) {
    const Wd = W(), M = Wd.M, r = Z.rng(Wd.hash(c.cx * 2 + (sx > 0 ? 1 : 0), c.cz * 2 + (sz > 0 ? 1 : 0), 0x90c7) | 0), X = (a) => c.ox + sx * a, V = (a) => c.oz + sz * a, theta = sx > 0 ? (sz > 0 ? 0 : Math.PI / 2) : (sz > 0 ? -Math.PI / 2 : Math.PI);
    c.statics.add(Wd.ribbon(X(15.4), V(17.7), X(20), V(17.7), 4.6, 0.028, M.concrete, c.ox, c.oz, 0.3)); c.cover.push([Math.min(X(15), X(20)), Math.max(X(15), X(20)), Math.min(V(15), V(20)), Math.max(V(15), V(20))]);
    const k = (sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0), at = { kind: ['hoop', 'tables', 'climb', 'benches'][k], x: X(18.4), z: V(18.4) }; (c.courts || (c.courts = [])).push(at);
    const f = F(c, at.x, at.z, theta, 1.0, 1.0), lo = f.lo - f.base - 0.2;
    if (k === 0) { // half a basketball court: a pole, a board, a bent rim, painted lines
      f.box(0.14, 3.3 - lo, 0.14, M.steel, 0, (3.3 + lo) / 2, 0); f.colBox(-0.09, 0.09, -0.09, 0.09, lo, 3.3, 'metal'); f.box(1.7, 1.0, 0.05, M.paintW, 0, 3.35, 0.5); f.box(0.08, 0.08, 0.55, M.steel, 0, 3.15, 0.25); f.add(Z.Geo.torus(0.23, 0.018, 6, 16), mats().orange, 0, 3.02, 0.78, Math.PI / 2 + 0.12); f.box(0.55, 0.02, 0.02, mats().red, 0, 3.1, 0.53); for (const s of [-1, 1]) f.box(0.02, 0.4, 0.02, mats().red, s * 0.28, 3.28, 0.53);
      const q = Wd.ribbon(X(15.6), V(16.4), X(19.9), V(16.4), 0.08, 0.04, M.paintW, c.ox, c.oz, 1); c.statics.add(q);
    } else if (k === 1) { // stone tables with stools
      for (const s of [-1, 1]) { f.box(0.75, 0.08, 0.75, M.concrete, s * 1.0, 0.74, s * 0.5); f.box(0.25, 0.74, 0.25, M.concrete, s * 1.0, 0.36, s * 0.5); f.colBox(s * 1.0 - 0.37, s * 1.0 + 0.37, s * 0.5 - 0.37, s * 0.5 + 0.37, lo, 0.78, 'stone'); for (const t of [-1, 1]) { f.add(Z.Geo.cylinder(0.17, 0.17, 0.45, 10), M.concrete, s * 1.0, 0.22, s * 0.5 + t * 0.75); f.colCirc(s * 1.0, s * 0.5 + t * 0.75, 0.18, lo, 0.45, 'stone'); } for (let i = 0; i < 8; i++) f.box(0.06, 0.004, 0.06, M.iron, s * 1.0 - 0.21 + (i % 4) * 0.13, 0.783, s * 0.5 - 0.1 + ((i / 4) | 0) * 0.13); }
    } else if (k === 2) { // a climbing frame, half its bars gone, a spring horse
      for (const px of [-0.9, 0, 0.9]) for (const pz of [-0.9, 0, 0.9]) { if (px === 0 && pz === 0) continue; f.box(0.05, 1.9 - lo, 0.05, mats().blue, px, (1.9 + lo) / 2, pz); f.colBox(px - 0.04, px + 0.04, pz - 0.04, pz + 0.04, lo, 1.9, 'metal'); } for (const yy of [0.65, 1.28, 1.9]) for (const t of [-0.9, 0, 0.9]) { if (r() < 0.8) f.box(1.85, 0.045, 0.045, mats().yellow, 0, yy, t); if (r() < 0.8) f.box(0.045, 0.045, 1.85, mats().red, t, yy, 0); }
    } else { for (const s of [-1, 1]) { f.box(1.7, 0.06, 0.42, M.wood, 0, 0.45, s * 1.1); f.box(1.7, 0.35, 0.05, M.wood, 0, 0.75, s * 1.32); for (const t of [-0.7, 0.7]) f.box(0.12, 0.45, 0.4, M.concrete, t, 0.22, s * 1.1); f.colBox(-0.85, 0.85, s * 1.1 - 0.25, s * 1.1 + 0.25, lo, 0.8, 'wood'); } f.add(Z.Geo.cylinder(0.29, 0.29, 0.88, 14), M.rust, 0, 0.44, 0); f.colCirc(0, 0, 0.3, lo, 0.9, 'metal'); f.add(Z.Geo.cylinder(0.26, 0.26, 0.05, 12), M.iron, 0, 0.86, 0); }
    f.done(3); c.avoid.push([at.x, at.z, 1.9]); { const a = X(16.2), b = V(19.2); if (c.free(a, b, 0.5)) c.loot.push({ x: a, z: b, y: null, tier: 1 }); } yield;
  };

  // ---------------------------------------------------------------- the medium city's roadside (citymid.js hands over)
  // Each takes the lot's middle; local -z faces the arterial, the lot runs 6.5 m each way.
  const sign = (f, text, x, y, z, w, h, back, ry = Math.PI) => { const m = new Z.S.Mesh(Z.Geo.plane(w, h), Z.Interiors.signMat(text, w, h, back)); m.position.set(x, y, z); m.rotation.y = ry; f.g.add(m); return m; };
  Y.sign = sign; Y.gable = gable;
  Y.motel = function* (c, x, z, theta, r, row) {
    const Wd = W(), M = Wd.M, L = F(c, x, z, theta, 6.4, 6.4), h = 2.9, mat = r() < 0.5 ? M.sidingB : M.brick, P = Z.Interiors.P, IM = mats(), rec = { kind: 'motel', x, z, theta, base: L.base, doors: [], shape: 'L', units: 0 };
    const front = { doorOff: -0.45, doorW: 1.0, doorH: 2.2, win: true, winAt: (x0, x1, dc) => [dc + 0.75, x1 - 0.35], winY0: 1.0, winY1: 2.1, broken: () => r() < 0.4, glassCol: true };
    const B = (f, w, hh, d, m, px, py, pz, col, cm = 'wood') => { f.box(w, hh, d, m, px, py, pz); if (col) f.colBox(px - w / 2, px + w / 2, pz - d / 2, pz + d / 2, 0, py + hh / 2, cm); };
    const bedroom = (f, x0, x1, z0, z1, i) => {
      const pz = z1 - 1.5; B(f, Math.min(2.0, x1 - x0 - 0.85), 0.5, 1.45, M.fabric, x1 - 0.05 - Math.min(2.0, x1 - x0 - 0.85) / 2, 0.33, z0 + 2.35, true); B(f, 0.05, 0.9, 1.5, M.wood, x1 - 0.03, 0.55, z0 + 2.35); B(f, 0.4, 0.12, 0.6, M.paintW, x1 - 0.3, 0.63, z0 + 2.35); B(f, 0.42, 0.55, 0.4, M.wood, x1 - 0.25, 0.36, z0 + 1.35, true);
      B(f, 0.4, 0.7, 1.0, M.wood, x0 + 0.24, 0.43, z0 + 2.4, true); B(f, 0.06, 0.45, 0.7, Z.Interiors.mats().screen, x0 + 0.26, 1.05, z0 + 2.4);
      B(f, x1 - x0 - 0.95, h - 0.1, 0.1, M.plaster[1], x1 - (x1 - x0 - 0.95) / 2, h / 2, pz, true); B(f, 0.5, 0.42, 0.55, M.paintW, x1 - 0.4, 0.29, z1 - 0.35, true, 'stone'); B(f, 0.5, 0.82, 0.4, M.paintW, x1 - 1.2, 0.49, z1 - 0.25, true, 'stone'); const [lx, lz] = f.toW(x1 - 0.25, z0 + 1.35); c.loot.push({ x: lx, z: lz, y: f.base + 0.7, tier: 1 }); void i; rec.units++;
    };
    // the wing down the side: the office at the street end, the laundry, a room
    const [wx, wz] = L.toW(-4.35, -2.7), A = row(c, wx, wz, theta - Math.PI / 2, 3, 2.5, 4.0, h, mat, { ...front, doorOff: -0.4, winAt: (x0, x1, dc) => [dc + 0.65, x1 - 0.3] }, (i, f, x0, x1, z0, z1) => {
      if (i === 0) { B(f, 2.0, 1.05, 0.55, M.wood, x1 - 1.05, 0.6, z0 + 2.2, true); B(f, 1.2, 0.8, 0.05, M.wood, x1 - 1.2, 1.7, z1 - 0.04); for (let k = 0; k < 8; k++) B(f, 0.03, 0.08, 0.02, M.steel, x1 - 1.65 + (k % 4) * 0.28, 1.55 + ((k / 4) | 0) * 0.3, z1 - 0.08); const [lx, lz] = f.toW(x1 - 1.1, z0 + 2.2); c.loot.push({ x: lx, z: lz, y: f.base + 1.15, tier: 1 }); rec.office = f.toW((x0 + x1) / 2, z0 + 1.2); return; }
      if (i === 1) { for (let k = 0; k < 2; k++) { const px = x0 + 0.5 + k * 0.78; B(f, 0.7, 0.95, 0.68, M.paintW, px, 0.55, z1 - 0.4, true, 'metal'); f.add(Z.Geo.cylinder(0.2, 0.2, 0.03, 14), M.glass, px, 0.6, z1 - 0.75, Math.PI / 2); B(f, 0.7, 0.9, 0.62, M.paintW, px, 1.5, z1 - 0.38); f.add(Z.Geo.cylinder(0.2, 0.2, 0.03, 14), M.glass, px, 1.5, z1 - 0.7, Math.PI / 2); } B(f, 1.3, 0.05, 0.5, M.wood, x1 - 0.75, 0.86, z0 + 1.7, true); const [lx, lz] = f.toW(x1 - 0.75, z0 + 1.7); c.loot.push({ x: lx, z: lz, y: f.base + 0.95, tier: 1 }); rec.laundry = f.toW((x0 + x1) / 2, z0 + 1.2); return; }
      bedroom(f, x0, x1, z0, z1, i);
    });
    yield;
    const [mx, mz] = L.toW(1.65, 3.75), R = row(c, mx, mz, theta, 2, 3.75, 5.2, h, mat, front, (i, f, x0, x1, z0, z1) => bedroom(f, x0, x1, z0, z1, i));
    // the walk along both wings under a roof on posts, the ice machine and the vending machine at the far end
    for (const [f, L2, d] of [[A.f, A.L, 4.0], [R.f, R.L, 5.2]]) { f.box(L2 + 0.4, 0.1, 1.7, M.concrete, 0, h + 0.05, -d / 2 - 0.85); f.box(L2, 0.1, 1.7, M.sidewalk, 0, 0.05, -d / 2 - 0.85); f.floorCol(-L2 / 2, L2 / 2, -d / 2 - 1.7, -d / 2, 0.1); for (const px of f === A.f ? [-1.75, 0.75] : [-1.0, 2.6, 3.6]) { f.box(0.1, h, 0.1, M.steel, px, h / 2, -d / 2 - 1.6); f.colCirc(px, -d / 2 - 1.6, 0.08, 0, h, 'metal'); } }
    { const f = R.f, ex = R.L / 2 + 0.55; f.box(1.0, 0.1, 2.4, M.sidewalk, ex, 0.05, -1.6); f.box(0.9, 1.5, 0.75, M.steel, ex, 0.85, -1.0); f.box(0.7, 0.45, 0.04, M.paintW, ex, 0.75, -1.39); sign(f, 'ICE', ex, 1.35, -1.385, 0.7, 0.28, IM.blue, Math.PI); f.colBox(ex - 0.45, ex + 0.45, -1.4, -0.6, 0, 1.6, 'metal'); rec.ice = f.toW(ex, -1.9); void P; f.box(0.9, 1.85, 0.6, IM.red, ex, 1.02, 0.2); f.colBox(ex - 0.45, ex + 0.45, -0.1, 0.5, 0, 1.95, 'metal'); f.done(7); }
    A.f.done(8);
    { const dn = L.down(5.6, -5.4); L.box(0.2, 6.0 + dn, 0.2, M.steel, 5.6, 3.0 - dn / 2, -5.4); } L.colCirc(5.6, -5.4, 0.14, -0.5, 6, 'metal'); L.box(2.6, 1.5, 0.22, IM.blue, 5.0, 5.7, -5.4); for (const s of [-1, 1]) sign(L, 'MOTEL', 5.0, 5.9, -5.4 + s * 0.12, 2.3, 0.7, IM.blue, s < 0 ? Math.PI : 0); for (const s of [-1, 1]) sign(L, 'NO VACANCY', 5.0, 5.3, -5.4 + s * 0.12, 1.9, 0.3, IM.red, s < 0 ? Math.PI : 0);
    L.done(4); { const [a, b] = L.toW(-2, -2.6), [e, g] = L.toW(6.3, -2.6); c.statics.add(Wd.ribbon(a, b, e, g, 5.8, 0.03, M.asphalt, c.ox, c.oz, 0.18)); for (let k = 0; k < 4; k++) { const [p, q] = L.toW(-0.9 + k * 2.4, -2.4), [s, t] = L.toW(-0.9 + k * 2.4, 0.2); c.statics.add(Wd.ribbon(p, q, s, t, 0.09, 0.045, M.paint, c.ox, c.oz, 1)); } if (r() < 0.8) { const [p, q] = L.toW(2.9, -3.3); c.addVehicle(p, q, theta + Math.PI / 2 + (r() - 0.5) * 0.1); } }
    L.cover(-6.5, 6.5, -6.4, 6.5); c.avoid.push([x, z, 8]); rec.doors = [...A.doors, ...R.doors]; yield; return rec;
  };
  // garden flats: a long low block at the back of the lot, its doors toward a court with a pool nobody has filled
  Y.pool = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, T = Z.Town, L = F(c, x, z, theta, 6.4, 6.4), [bx, bz] = L.toW(0, 3.2), IM = mats();
    T.setLot({ zone: 'city', front: 'side', use: 'garden' }); const b = yield* T.building(c, bx, bz, theta, 12.2, 6.4, 1, r() < 0.5 ? 'brick' : 'clapboard', r, true); T.setLot(null); c.buildings.push(b); c.avoid.push([bx, bz, 6.4]);
    const D = 1.45, x0 = -4.4, x1 = 1.0, z0 = -5.2, z1 = -2.2, K = Z.Under.kit(c, 'pool'), y0 = L.base + 0.05;
    const deck = (a, e, p, q) => { const lo = L.lo - L.base - 0.3; L.box(e - a, 0.05 - lo, q - p, M.concrete, (a + e) / 2, (0.05 + lo) / 2, (p + q) / 2, 0.4); L.floorCol(a, e, p, q, 0.05); L.colBox(a, e, p, q, lo, 0.02, 'stone'); };
    deck(-5.6, x0, -6.0, -1.4); deck(x1, 2.4, -6.0, -1.4); deck(x0, x1, -6.0, z0); deck(x0, x1, z1, -1.4);
    const [ax, az] = L.toW(x0, z0), [ex, ez] = L.toW(x1, z1), rc = [Math.min(ax, ex), Math.max(ax, ex), Math.min(az, ez), Math.max(az, ez)], bot = y0 - D; c.cuts.push(rc); K.cave(rc[0], rc[1], rc[2], rc[3], bot, y0, true); K.box(rc[0], rc[1], bot - 0.2, bot, rc[2], rc[3], M.tile, 0.6); K.floor(rc[0], rc[1], rc[2], rc[3], bot);
    { const g = [[rc[0], rc[1], rc[2] - 0.12, rc[2]], [rc[0], rc[1], rc[3], rc[3] + 0.12], [rc[0] - 0.12, rc[0], rc[2], rc[3]], [rc[1], rc[1] + 0.12, rc[2], rc[3]]]; for (const q of g) K.solid(q[0], q[1], bot - 0.4, y0 - 0.02, q[2], q[3], M.tile, 'stone', 0.6); }
    const zAx = Math.abs(Math.cos(theta)) > 0.5, mid = (z0 + z1) / 2, [ka, kb] = L.toW(x1, mid), [fa, fb] = L.toW(x1 - 1.9, mid); K.stairs(zAx ? 'x' : 'z', zAx ? kb : ka, 1.2, zAx ? ka : kb, zAx ? fa : fb, y0, bot, M.tile, { foot: bot - 0.05 });
    const nd = (lx, lz, y, e) => { const [px, pz] = L.toW(lx, lz); return K.node(px, y, pz, e); }; K.link(nd(x1 + 0.7, mid, y0, true), nd(x1 - 2.3, mid, bot), nd(x0 + 0.8, mid, bot));
    { const [px, pz] = L.toW((x0 + x1) / 2 - 1.2, mid); K.mesh(Z.Geo.cylinder(1.25, 1.25, 0.012, 18), M.puddle, px, bot + 0.012, pz); for (let i = 0; i < 7; i++) K.mesh(Z.Geo.cylinder(0.09, 0.09, 0.01, 6), Z.Interiors.mats().green, px + (r() - 0.5) * 3, bot + 0.02, pz + (r() - 0.5) * 2); K.loot(px, bot + 0.03, pz, 1); }
    { const [mx, mz] = L.toW(-1.7, -3.7); K.done({ near: [[mx, mz, 34]] }); }
    // a ladder at the deep end, two loungers, a low fence with its gate open, a rules board
    for (const s of [-1, 1]) L.box(0.04, 1.2, 0.04, M.steel, x0 + 0.05, -0.1, mid + s * 0.25); for (let k = 0; k < 3; k++) L.box(0.04, 0.03, 0.5, M.steel, x0 + 0.06, -0.15 - k * 0.3, mid);
    for (const s of [0, 1]) { const px = 1.75, pz = -5.0 + s * 2.6; L.box(0.6, 0.06, 1.3, M.paintW, px, 0.38, pz); L.box(0.6, 0.06, 0.65, M.paintW, px, 0.58, pz + 0.9).rotation.x = -0.7; for (const q of [-0.5, 0.5]) L.box(0.5, 0.36, 0.05, M.steel, px, 0.2, pz + q); L.colBox(px - 0.3, px + 0.3, pz - 0.65, pz + 1.1, 0, 0.6, 'wood'); }
    const rail = (a, e, k, ax2) => { const len = e - a; for (let q = a; q <= e + 0.01; q += 0.24) L.box(0.02, 1.1, 0.02, M.iron, ax2 === 'x' ? q : k, 0.55, ax2 === 'x' ? k : q); L.box(ax2 === 'x' ? len : 0.04, 0.04, ax2 === 'x' ? 0.04 : len, M.iron, ax2 === 'x' ? (a + e) / 2 : k, 1.1, ax2 === 'x' ? k : (a + e) / 2); L.colBox(ax2 === 'x' ? a : k - 0.04, ax2 === 'x' ? e : k + 0.04, ax2 === 'x' ? k - 0.04 : a, ax2 === 'x' ? k + 0.04 : e, -0.2, 1.12, 'metal'); };
    rail(-5.6, 0.6, -6.05, 'x'); rail(1.9, 2.4, -6.05, 'x'); rail(-6.0, -1.5, -5.65, 'z'); sign(L, 'NO LIFEGUARD ON DUTY', -4.2, 0.85, -6.09, 1.4, 0.4, IM.blue, Math.PI);
    if (r() < 0.6) { const [px, pz] = L.toW(4.9, -4.5); c.addVehicle(px, pz, theta + Math.PI / 2); } { const [px, pz] = L.toW(4.4, -6.2), [qx, qz] = L.toW(4.4, -0.8); c.statics.add(Wd.ribbon(px, pz, qx, qz, 3.2, 0.03, M.asphalt, c.ox, c.oz, 0.18)); }
    L.cover(-6, 6.3, -6.3, 6.4); L.done(8); { const [px, pz] = L.toW(-1.7, -3.7); c.avoid.push([px, pz, 5]); }
    yield; return { kind: 'pool', x, z, theta, base: L.base, doors: b.doors, pool: { x: (rc[0] + rc[1]) / 2, z: (rc[2] + rc[3]) / 2, y: bot }, house: b };
  };
  // self storage: the units along the back, a fenced yard with a sliding gate, the office by the gate
  Y.storage = function* (c, x, z, theta, r, units) {
    const Wd = W(), M = Wd.M, L = F(c, x, z, theta, 6.4, 6.4), [ux, uz] = L.toW(0, 4.1), U = yield* units(c, ux, uz, theta, r, true), S = 6.35, FZ = -6.2, IM = mats();
    const mesh = (a, e, k, ax) => { for (let q = a; q <= e + 0.01; q += Math.max(1.2, (e - a) / Math.max(1, Math.round((e - a) / 2)))) L.box(0.06, 2.2, 0.06, M.steel, ax === 'x' ? q : k, 1.1, ax === 'x' ? k : q); L.box(ax === 'x' ? e - a : 0.02, 2.0, ax === 'x' ? 0.02 : e - a, IM.chain, ax === 'x' ? (a + e) / 2 : k, 1.05, ax === 'x' ? k : (a + e) / 2, 2.4).castShadow = false; L.box(ax === 'x' ? e - a : 0.05, 0.05, ax === 'x' ? 0.05 : e - a, M.steel, ax === 'x' ? (a + e) / 2 : k, 2.1, ax === 'x' ? k : (a + e) / 2); L.colBox(ax === 'x' ? a : k - 0.05, ax === 'x' ? e : k + 0.05, ax === 'x' ? k - 0.05 : a, ax === 'x' ? k + 0.05 : e, -0.4, 2.1, 'metal'); };
    mesh(-S, -0.2, FZ, 'x'); mesh(3.6, S, FZ, 'x'); mesh(FZ, 1.9, -S, 'z'); mesh(FZ, 1.9, S, 'z');
    L.box(3.4, 1.9, 0.02, IM.chain, 4.3, 1.0, FZ + 0.16, 2.4); for (const yy of [0.08, 1.95]) L.box(3.4, 0.05, 0.05, M.steel, 4.3, yy, FZ + 0.16); for (const k of [2.62, 4.3, 5.98]) L.box(0.05, 1.9, 0.05, M.steel, k, 1.0, FZ + 0.16); L.colBox(3.6, 6.0, FZ + 0.1, FZ + 0.22, 0, 2.0, 'metal'); // the gate, slid open
    // the office: a small hut with a counter, keys on the wall
    const ox = -4.7, oz = -3.7, w = 2.8, d = 3.0, h = 2.6, m = M.siding; L.box(w, 0.1, d, M.concrete, ox, 0.03, oz); L.floorCol(ox - w / 2, ox + w / 2, oz - d / 2, oz + d / 2, 0.08);
    wall(L, 'z', ox + w / 2, oz - d / 2, oz + d / 2, h, m, [{ a: oz + 0.2, b: oz + 1.15, y1: 2.15 }]); wall(L, 'z', ox - w / 2, oz - d / 2, oz + d / 2, h, m); wall(L, 'x', oz - d / 2, ox - w / 2, ox + w / 2, h, m, [{ a: ox - 0.8, b: ox + 0.8, y0: 1.0, y1: 2.0 }]); wall(L, 'x', oz + d / 2, ox - w / 2, ox + w / 2, h, m);
    L.box(1.6, 1.0, 0.03, M.glass, ox, 1.5, oz - d / 2); L.colBox(ox - 0.8, ox + 0.8, oz - d / 2 - 0.03, oz - d / 2 + 0.03, 1.0, 2.0, 'glass'); L.box(w + 0.4, 0.12, d + 0.4, M.concrete, ox, h + 0.06, oz); L.box(1.6, 1.0, 0.5, M.wood, ox - 0.4, 0.58, oz - 0.5); L.colBox(ox - 1.2, ox + 0.4, oz - 0.75, oz - 0.25, 0, 1.08, 'wood'); L.box(0.03, 0.7, 1.0, M.wood, ox - w / 2 + 0.1, 1.6, oz + 0.5); for (let k = 0; k < 12; k++) L.box(0.02, 0.07, 0.03, M.steel, ox - w / 2 + 0.13, 1.4 + ((k / 4) | 0) * 0.18, oz + 0.15 + (k % 4) * 0.22); loot(c, L, ox - 0.4, oz - 0.5, 1.12, 1); sign(L, 'OFFICE', ox, 2.35, oz - d / 2 - 0.09, 1.4, 0.35, IM.blue, Math.PI);
    sign(L, 'SELF STORAGE', -3.2, 1.7, FZ - 0.08, 2.6, 0.6, IM.orange, Math.PI);
    { const [a, b] = L.toW(0, FZ - 0.3), [e, g] = L.toW(0, 1.9); c.statics.add(Wd.ribbon(a, b, e, g, 12.4, 0.028, M.asphalt, c.ox, c.oz, 0.18)); } if (r() < 0.6) { const [px, pz] = L.toW(3.6, -1.2); c.addVehicle(px, pz, theta + 0.1); }
    L.cover(-6.5, 6.5, -6.4, 6.5); L.done(8); c.avoid.push([x, z, 8]); yield; return { ...U, office: L.toW(ox + w / 2 + 0.7, oz + 0.7), inside: L.toW(ox + 0.5, oz + 0.7), gate: L.toW(1.7, FZ - 0.8), gateIn: L.toW(1.7, FZ + 1.2), base: L.base };
  };
  // the store beside the pumps: shelves, a counter, a glass-fronted walk-in cooler you can get in behind
  Y.mart = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, L = F(c, x, z, theta, 5.4, 6.2), w = 10.4, d = 7.4, h = 3.2, oz = 2.2, hw = w / 2, z0 = oz - d / 2, z1 = oz + d / 2, m = r() < 0.5 ? M.brick : M.concrete, IM = mats();
    L.footing(w, 12.4); L.box(w, 0.08, d, M.tile, 0, 0.04, oz); L.floorCol(-hw, hw, z0, z1, 0.08); wall(L, 'x', z0, -hw, hw, h, m, [{ a: 1.6, b: 2.9, y1: 2.35 }, { a: -4.6, b: 1.1, y0: 0.5, y1: 2.4 }], 'stone', 0.22); wall(L, 'x', z1, -hw, hw, h, m, [{ a: 3.7, b: 4.65, y1: 2.15 }], 'stone', 0.22); wall(L, 'z', -hw, z0, z1, h, m, [], 'stone', 0.22); wall(L, 'z', hw, z0, z1, h, m, [], 'stone', 0.22);
    const broke = r() < 0.5; if (!broke) { L.box(5.7, 1.9, 0.03, M.glass, -1.75, 1.45, z0); L.colBox(-4.6, 1.1, z0 - 0.04, z0 + 0.04, 0.5, 2.4, 'glass'); } L.box(w + 0.5, 0.3, d + 0.5, M.concrete, 0, h + 0.15, oz); L.box(w + 0.2, 0.7, 0.14, IM.red, 0, h - 0.35, z0 - 0.2); sign(L, 'MART  24 HR', -1.2, h - 0.35, z0 - 0.28, 3.6, 0.55, IM.red, Math.PI);
    // the walk-in: glass doors in a row, shelves of bottles behind them, a way in at the end
    const cz = z1 - 1.75; for (let k = 0; k < 7; k++) { const px = -hw + 0.6 + k * 1.05; L.box(0.06, 2.1, 0.08, M.steel, px - 0.52, 1.1, cz); if (k % 3 !== 1) L.box(0.98, 1.95, 0.02, M.glass, px, 1.08, cz).castShadow = false; else L.box(0.98, 1.95, 0.02, M.glass, px - 0.42, 1.08, cz - 0.38).rotation.y = -1.2; L.box(0.03, 0.4, 0.05, M.iron, px + 0.4, 1.1, cz - 0.05); L.box(0.95, 0.03, 0.4, M.steel, px, 0.55, cz + 0.3); L.box(0.95, 0.03, 0.4, M.steel, px, 1.05, cz + 0.3); L.box(0.95, 0.03, 0.4, M.steel, px, 1.5, cz + 0.3); for (let q = 0; q < 5; q++) if (r() < 0.6) L.add(Z.Geo.cylinder(0.045, 0.045, 0.22, 7), [IM.green, IM.red, IM.blue, IM.yellow][(q + k) % 4], px - 0.36 + q * 0.18, 0.68 + ((q + k) % 3) * 0.48, cz + 0.2); }
    const ce = -hw + 0.1 + 7 * 1.05; L.colBox(-hw, ce, cz - 0.05, cz + 0.5, 0, 2.15, 'glass'); L.box(w, h - 2.15, 0.1, M.steel, 0, 2.15 + (h - 2.15) / 2, cz); wall(L, 'z', ce + 0.05, cz + 1.4, z1, h, M.steel, [], 'metal', 0.08); L.box(0.05, 2.0, 0.85, M.steel, ce + 0.5, 1.05, cz + 0.15).rotation.y = 0.9; loot(c, L, -2.0, cz + 1.1, 0.1, 1);
    for (let i = 0; i < 3; i++) { const px = -3.4 + i * 1.9; L.box(0.8, 1.4, 2.4, M.steel, px, 0.76, oz - 1.0); for (const yy of [0.45, 0.85, 1.25]) L.box(0.86, 0.12, 2.3, [IM.yellow, IM.red, IM.blue][(i + (yy > 0.8 ? 1 : 0)) % 3], px, yy, oz - 1.0); L.colBox(px - 0.43, px + 0.43, oz - 2.2, oz + 0.2, 0, 1.46, 'metal'); if (i !== 1) loot(c, L, px, oz - 1.0, 1.5, 1); }
    L.box(0.7, 1.0, 2.6, M.wood, hw - 1.35, 0.58, oz - 0.9); L.colBox(hw - 1.7, hw - 1.0, oz - 2.2, oz + 0.4, 0, 1.08, 'wood'); L.box(0.35, 0.3, 0.3, Z.World.M.iron, hw - 1.35, 1.22, oz - 1.5); L.box(0.1, 1.5, 2.4, M.wood, hw - 0.2, 1.4, oz - 0.9); loot(c, L, hw - 1.35, oz - 0.4, 1.1, 1);
    { const [a, b] = L.toW(0, -6.2), [e, g] = L.toW(0, z0); c.statics.add(Wd.ribbon(a, b, e, g, 11, 0.03, M.asphalt, c.ox, c.oz, 0.18)); } if (r() < 0.5) { const [px, pz] = L.toW(-2.5, -3.8); c.addVehicle(px, pz, theta + (r() - 0.5) * 0.1); }
    L.ramp(2.25, 1.3, z0 - 0.1, -1, 0.08); L.ramp(4.18, 1.0, z1 + 0.1, 1, 0.08); L.cover(-hw - 0.3, hw + 0.3, -6.3, z1 + 0.3); L.done(8); c.avoid.push([x, z, 7.2]); yield;
    return { kind: 'mart', x, z, theta, base: L.base, doors: [{ x: L.toW(2.25, z0 - 1.2)[0], z: L.toW(2.25, z0 - 1.2)[1], inside: L.toW(2.25, z0 + 1.0) }], cooler: [L.toW(ce + 0.7, cz - 0.6), L.toW(ce + 0.65, cz + 0.85), L.toW(ce - 1.6, cz + 1.12)] };
  };
  // a car wash: a tunnel with a track in the floor, brushes, hanging cloths, a dryer, the pay post
  Y.carwash = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, L = F(c, x, z, theta, 4.4, 6.0), w = 4.6, d = 10.4, h = 3.6, hw = w / 2, hd = d / 2, IM = mats(), wet = M.puddle;
    L.footing(w + 0.2, d + 0.2); L.box(w, 0.08, d, M.concrete, 0, 0.04, 0); L.floorCol(-hw, hw, -hd, hd, 0.08);
    for (const s of [-1, 1]) wall(L, 'z', s * hw, -hd, hd, h, M.concrete, [-2.9, 0.4, 3.4].map(q => ({ a: q - 0.7, b: q + 0.7, y0: 1.2, y1: 2.5 })), 'stone', 0.22);
    for (const e of [-1, 1]) L.box(w, 0.7, 0.2, M.concrete, 0, h - 0.35, e * hd); L.box(w + 0.6, 0.25, d + 0.4, M.concrete, 0, h + 0.12, 0); L.box(w + 0.62, 0.8, 0.1, IM.blue, 0, h - 0.1, -hd - 0.2); sign(L, 'CAR WASH', 0, h - 0.1, -hd - 0.27, 3.6, 0.65, IM.blue, Math.PI);
    for (const s of [-1, 1]) L.box(0.1, 0.12, d - 1, IM.yellow, s * 0.95, 0.12, 0);
    for (const [bz, cm] of [[-1.7, IM.blue], [1.4, IM.red]]) for (const s of [-1, 1]) { L.add(Z.Geo.cylinder(0.45, 0.45, 1.9, 14), cm, s * 1.55, 1.1, bz); L.add(Z.Geo.cylinder(0.05, 0.05, 2.9, 8), M.steel, s * 1.55, 1.5, bz); L.colCirc(s * 1.55, bz, 0.4, 0, 2.1, 'wood'); }
    for (let k = 0; k < 12; k++) if (r() < 0.8) L.box(0.26, 1.5 + r() * 0.3, 0.03, k % 2 ? IM.blue : IM.red, -1.75 + k * 0.32, 2.2, -0.1 + (k % 2) * 0.12); L.box(w - 0.3, 0.12, 0.12, M.steel, 0, 3.0, 0); { const b = L.add(Z.Geo.cylinder(0.32, 0.32, 3.2, 12), IM.blue, 0, 2.7, 2.9); b.rotation.z = Math.PI / 2; } for (const s of [-1, 1]) { L.add(Z.Geo.cylinder(0.3, 0.2, 0.5, 12), M.steel, s * 1.0, 3.0, 4.4); }
    L.add(Z.Geo.cylinder(0.9, 0.9, 0.01, 16), wet, 0.2, 0.086, 0.4); { const dn = L.down(-hw - 0.7, -hd - 0.4); L.box(0.35, 1.3 + dn, 0.3, IM.yellow, -hw - 0.7, 0.65 - dn / 2, -hd - 0.4); } L.colBox(-hw - 0.88, -hw - 0.52, -hd - 0.56, -hd - 0.24, -0.4, 1.3, 'metal'); L.box(0.22, 0.2, 0.02, M.glass, -hw - 0.7, 1.05, -hd - 0.56); if (r() < 0.5) car(c, L, 0, 3.0, 0.08, 0, r); loot(c, L, -1.6, 3.4, 0.1, 1);
    L.ramp(0, w - 0.6, -hd, -1, 0.08); L.ramp(0, w - 0.6, hd, 1, 0.08); { const [a, b] = L.toW(0, -7.0), [e, g] = L.toW(0, -hd); c.statics.add(Wd.ribbon(a, b, e, g, 3.6, 0.03, M.asphalt, c.ox, c.oz, 0.18)); } L.cover(-hw - 0.4, hw + 0.4, -hd - 1.8, hd + 0.4); L.done(7); c.avoid.push([x, z, 6]); yield;
    return { kind: 'carwash', x, z, theta, base: L.base, doors: [{ x: L.toW(0, -hd - 1.2)[0], z: L.toW(0, -hd - 1.2)[1], inside: L.toW(0, -hd + 1.4) }] };
  };
  // by the pumps: the tank covers in the ground and their vent pipes
  Y.tanks = (c, x, z, theta) => {
    const Wd = W(), M = Wd.M, L = F(c, x, z, theta, 1.8, 0.6), IM = mats(); L.box(3.8, 0.04, 1.3, M.concrete, 0, 0.0, 0); for (const [k, m] of [[-1, IM.red], [0, IM.yellow], [1, IM.blue]]) { L.add(Z.Geo.cylinder(0.32, 0.32, 0.03, 16), M.iron, k * 1.15, 0.035, 0); L.add(Z.Geo.torus(0.33, 0.03, 6, 18), m, k * 1.15, 0.035, 0, Math.PI / 2); }
    for (const k of [-1, 0, 1]) { L.add(Z.Geo.cylinder(0.035, 0.035, 3.2, 8), M.paintW, k * 0.25, 1.6, 0.85); L.add(Z.Geo.cylinder(0.06, 0.06, 0.1, 8), M.steel, k * 0.25, 3.22, 0.85); } L.colBox(-0.32, 0.32, 0.78, 0.92, -0.3, 3.2, 'metal'); L.done(3); c.avoid.push([x, z, 1.6]); return { x, z };
  };

  // ---------------------------------------------------------------- what a strip mall's three shops sell
  Y.TRADES = ['nails', 'dojo', 'pizza', 'smoke', 'insurance', 'cleaners'];
  const NAMES = { nails: 'NAILS', dojo: 'KARATE', pizza: 'PIZZA', smoke: 'SMOKE SHOP', insurance: 'INSURANCE', cleaners: 'DRY CLEANERS' };
  Y.trades = (r) => { const p = Y.TRADES.slice(), o = []; for (let i = 0; i < 3; i++) o.push(p.splice((r() * p.length) | 0, 1)[0]); return o; };
  Y.tradeName = (t) => NAMES[t];
  Y.tradeMat = (t) => ({ nails: mats().red, dojo: Z.World.M.iron, pizza: mats().green, smoke: mats().blue, insurance: mats().blue, cleaners: mats().orange })[t];
  Y.trade = (c, f, t, x0, x1, z0, z1, h, r) => {
    const Wd = W(), M = Wd.M, IM = mats(), P = Z.Interiors.P, w = x1 - x0, B = (wd, hh, d, m, px, py, pz, col, cm = 'wood') => { f.box(wd, hh, d, m, px, py, pz, 1); if (col) f.colBox(px - wd / 2, px + wd / 2, pz - d / 2, pz + d / 2, 0, py + hh / 2, cm); }, L2 = (px, pz, y, tier = 1) => loot(c, f, px, pz, y, tier), Fl = 0.08;
    void P; // the counter stands clear of the door, which is on the right
    if (t === 'nails') {
      for (let i = 0; i < 3; i++) { const pz = z0 + 1.5 + i * 1.35; B(0.5, 0.05, 1.0, M.paintW, x0 + 0.75, 0.8, pz); B(0.4, 0.72, 0.8, M.paintW, x0 + 0.75, 0.42, pz); f.colBox(x0 + 0.5, x0 + 1.0, pz - 0.5, pz + 0.5, 0, 0.84, 'wood'); for (let k = 0; k < 5; k++) f.add(Z.Geo.cylinder(0.02, 0.02, 0.07, 6), [IM.red, IM.blue, IM.orange][k % 3], x0 + 0.6 + (k % 2) * 0.1, 0.86, pz - 0.3 + k * 0.12); for (const s of [0.3, 1.25]) { f.add(Z.Geo.cylinder(0.2, 0.2, 0.08, 12), IM.red, x0 + s, 0.52, pz); f.add(Z.Geo.cylinder(0.03, 0.03, 0.45, 6), M.steel, x0 + s, 0.28, pz); } }
      for (let i = 0; i < 2; i++) { const px = x0 + 0.8 + i * 1.4; B(0.75, 0.5, 0.8, IM.red, px, 0.45, z1 - 0.6, true); B(0.75, 0.9, 0.15, IM.red, px, 1.0, z1 - 0.2); B(0.6, 0.25, 0.4, M.paintW, px, 0.2, z1 - 1.3, true); } B(1.4, 0.5, 0.12, M.wood, x0 + 0.95, 1.7, z1 - 2.6); L2(x0 + 0.75, z0 + 1.5, 0.9);
    } else if (t === 'dojo') {
      B(w - 0.5, 0.05, z1 - z0 - 2.4, IM.blue, (x0 + x1) / 2, Fl + 0.02, (z0 + z1) / 2 + 0.9); B(w - 1.6, 0.052, z1 - z0 - 3.6, IM.red, (x0 + x1) / 2, Fl + 0.021, (z0 + z1) / 2 + 0.9); f.box(w - 0.8, 1.4, 0.02, M.glass, (x0 + x1) / 2, 1.4, z1 - 0.02);
      for (const s of [0.6, 1.5]) { f.add(Z.Geo.cylinder(0.19, 0.19, 1.0, 12), M.iron, x0 + s, 1.35, z1 - 0.9); f.add(Z.Geo.cylinder(0.01, 0.01, h - 1.85, 4), M.steel, x0 + s, 1.85 + (h - 1.85) / 2, z1 - 0.9); f.colCirc(x0 + s, z1 - 0.9, 0.2, 0.8, 1.9, 'wood'); } for (let k = 0; k < 4; k++) f.box(0.05, 0.05, 1.3, M.wood, x1 - 0.08, 1.2 + k * 0.14, z1 - 2.2); B(1.6, 0.45, 0.35, M.wood, x0 + 1.0, 0.3, z0 + 0.6, true); L2(x0 + 1.0, z0 + 0.6, 0.55);
    } else if (t === 'pizza') {
      B(w - 1.3, 1.02, 0.6, M.wood, x0 + (w - 1.3) / 2 + 0.1, 0.59, z0 + 3.2, true); B(w - 1.6, 0.35, 0.03, M.glass, x0 + (w - 1.3) / 2 + 0.1, 1.28, z0 + 2.95); B(1.7, 1.1, 1.2, M.steel, x0 + 1.05, 0.9, z1 - 0.75, true, 'metal'); B(1.4, 0.28, 0.03, M.iron, x0 + 1.05, 1.0, z1 - 1.36); B(0.2, h - 1.5, 0.2, M.steel, x0 + 1.05, 1.5 + (h - 1.5) / 2, z1 - 0.6); B(1.4, 0.05, 0.7, M.steel, x1 - 0.9, 0.9, z1 - 0.5, true, 'metal'); for (let k = 0; k < 4; k++) B(0.42, 0.045, 0.42, M.crate, x1 - 1.1, 0.95 + k * 0.047, z1 - 0.5);
      for (let k = 0; k < 2; k++) { const pz = z0 + 0.9 + k * 1.1; f.add(Z.Geo.cylinder(0.32, 0.32, 0.04, 14), IM.red, x0 + 0.65, 0.76, pz); f.add(Z.Geo.cylinder(0.04, 0.04, 0.7, 8), M.steel, x0 + 0.65, 0.4, pz); f.colCirc(x0 + 0.65, pz, 0.32, 0, 0.78, 'metal'); } B(w - 1.6, 0.5, 0.05, M.iron, x0 + (w - 1.3) / 2 + 0.1, 2.5, z0 + 3.5); for (let k = 0; k < 3; k++) B(0.7, 0.03, 0.01, M.paintW, x0 + 0.9 + k * 0.95, 2.5, z0 + 3.47); L2(x0 + 1.3, z0 + 3.2, 1.12);
    } else if (t === 'smoke') {
      for (let i = 0; i < 2; i++) { B(0.55, 0.5, 1.8, M.wood, x0 + 0.5, 0.33, z0 + 1.6 + i * 2.1, true); B(0.55, 0.45, 1.8, M.glass, x0 + 0.5, 0.8, z0 + 1.6 + i * 2.1); f.colBox(x0 + 0.22, x0 + 0.78, z0 + 0.7 + i * 2.1, z0 + 2.5 + i * 2.1, 0, 1.03, 'glass'); for (let k = 0; k < 5; k++) f.add(Z.Geo.cylinder(0.02, 0.05, 0.2 + (k % 3) * 0.05, 8), [IM.blue, IM.green, M.glass][k % 3], x0 + 0.5, 0.72, z0 + 0.95 + i * 2.1 + k * 0.3); } B(w - 1.4, 1.0, 0.55, M.wood, x0 + (w - 1.4) / 2 + 0.1, 0.58, z1 - 1.5, true); for (let k = 0; k < 3; k++) { B(w - 0.8, 0.03, 0.25, M.wood, (x0 + x1) / 2, 1.2 + k * 0.4, z1 - 0.15); for (let q = 0; q < 9; q++) B(0.2, 0.24, 0.12, [IM.red, IM.yellow, IM.green, M.paintW][(q + k) % 4], x0 + 0.6 + q * (w - 1.2) / 8, 1.34 + k * 0.4, z1 - 0.15); } L2(x0 + 1.2, z1 - 1.5, 1.1);
    } else if (t === 'insurance') {
      for (let i = 0; i < 2; i++) { const pz = z0 + 2.0 + i * 2.6; B(1.4, 0.05, 0.7, M.wood, x0 + 1.0, 0.78, pz); for (const s of [-1, 1]) B(0.05, 0.7, 0.66, M.wood, x0 + 1.0 + s * 0.66, 0.42, pz); f.colBox(x0 + 0.3, x0 + 1.7, pz - 0.35, pz + 0.35, 0, 0.82, 'wood'); B(0.45, 0.32, 0.04, M.iron, x0 + 1.1, 1.05, pz + 0.1); B(0.4, 0.27, 0.01, IM.screen, x0 + 1.1, 1.05, pz + 0.125); for (const s of [-0.7, 0.75]) { B(0.45, 0.06, 0.45, M.fabricB, x0 + 1.0, 0.5, pz + s); B(0.45, 0.5, 0.05, M.fabricB, x0 + 1.0, 0.78, pz + s + (s > 0 ? 0.22 : -0.22)); f.add(Z.Geo.cylinder(0.03, 0.03, 0.4, 6), M.steel, x0 + 1.0, 0.28, pz + s); } }
      for (let i = 0; i < 4; i++) B(0.45, 1.3, 0.55, M.steel, x0 + 0.4 + i * 0.5, 0.73, z1 - 0.35, true, 'metal'); L2(x0 + 0.8, z0 + 2.0, 0.85); f.add(Z.Geo.cylinder(0.12, 0.09, 0.3, 8), M.brick, x1 - 0.35, 0.23, z1 - 0.4);
    } else {
      B(w - 1.4, 1.0, 0.55, M.wood, x0 + (w - 1.4) / 2 + 0.1, 0.58, z0 + 2.2, true); for (let i = 0; i < 3; i++) { const pz = z0 + 3.4 + i * 1.3, len = w - 1.5; B(len, 0.04, 0.04, M.steel, x0 + 0.3 + len / 2, 1.85, pz); for (const s of [0.3, 0.3 + len]) B(0.04, 1.85, 0.04, M.steel, x0 + s, 0.95, pz); for (let k = 0; k < Math.floor(len / 0.2); k++) if (r() < 0.75) B(0.1, 0.9 + (k % 3) * 0.12, 0.45, k % 3 ? IM.bag : k % 2 ? M.fabric : M.fabricB, x0 + 0.45 + k * 0.2, 1.3 - (k % 3) * 0.05, pz); f.colBox(x0 + 0.3, x0 + 0.3 + len, pz - 0.2, pz + 0.2, 0.3, 1.9, 'wood'); } L2(x0 + 1.0, z0 + 2.2, 1.1);
    }
  };
})();
