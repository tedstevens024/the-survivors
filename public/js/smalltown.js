// Round 11d (world generator 8): the small town's landmarks. One small-town block in a few gets its water tower on a
// lot, a rail depot with a grain elevator and a spur of track with a boxcar left on it, or (toward the edge of
// town) a trailer park. The depot itself is built with the town building kit; the rest is built here, each with
// real collision. Shops, diners, taverns, barbers, print shops, sporting goods, general stores, a town hall,
// Victorian houses and boarding houses come from the kit's uses in buildings.js.
(() => {
  const Z = window.Z;
  const S = (Z.SmallTown = {});
  const W = () => Z.World;
  const F = (...a) => Z.Country.frame(...a);

  // which landmark, if any, a small-town block holds, and which of its lots take it
  S.plan = (c, inf) => {
    const Wd = W(); if (Wd.gen < 8) return null;
    if (inf.rail) { // round 11j: the station, or the grain elevator and feed warehouse, stand by the railway
      const L = inf.railLot; if (!L) return null; const at = (a, b) => (a * L[0]) + ',' + (b * L[1]);
      return inf.railKind === 'station' ? { kind: 'depot', lots: { [at(1, 1)]: 'depot' } } : { kind: 'freight', lots: { [at(1, 1)]: 'elevator', [at(-1, 1)]: 'feed' } };
    }
    if (inf.zone !== 'smalltown') return null;
    const h = Wd.hash(c.cx, c.cz, (Wd.theme.seed ^ 0x11d8) | 0), k = h % 12;
    const side = !inf.mainEW && !inf.mainNS;
    if (k === 0) return { kind: 'tower', lots: { [((h >>> 4) & 1 ? 1 : -1) + ',' + ((h >>> 5) & 1 ? 1 : -1)]: 'tower' } };
    if (k === 1) { const a = ((h >>> 4) & 1 ? 1 : -1), b = ((h >>> 5) & 1 ? 1 : -1); return { kind: 'depot', lots: { [a + ',' + b]: 'depot', [(-a) + ',' + b]: 'elevator' } }; }
    if (Wd.gen >= 16 && (k === 5 || k === 7)) return { kind: k === 5 ? 'church' : 'warehouse', lots: { [((h >>> 4) & 1 ? 1 : -1) + ',' + ((h >>> 5) & 1 ? 1 : -1)]: k === 5 ? 'church' : 'warehouse' } }; // round 15
    if (k === 3 && side && (inf.density == null || inf.density < 0.45)) return { kind: 'trailers', lots: { '-1,-1': 'trailers', '1,-1': 'trailers', '-1,1': 'trailers', '1,1': 'trailers' } };
    return null;
  };

  // a water tower: four splayed legs, cross bracing, the tank with a cone roof and a catwalk, a ladder up one leg
  S.waterTower = function* (c, x, z, r) {
    const Wd = W(), M = Wd.M, H = 13, f = F(c, x, z, 0, 3.5, 3.5), lg = 2.6, top = 1.9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x0 = sx * lg, z0 = sz * lg, x1 = sx * top, z1 = sz * top, L = Math.hypot(x1 - x0, H, z1 - z0);
      const leg = f.add(Z.Geo.cylinder(0.14, 0.18, L, 8), M.steel, (x0 + x1) / 2, H / 2, (z0 + z1) / 2);
      leg.rotation.set(Math.atan2(z0 - z1, H), 0, -Math.atan2(x0 - x1, H));
      f.colCirc(x0, z0, 0.22, -0.3, 6, 'metal');
      f.box(0.7, 0.4, 0.7, M.concrete, x0, 0.1, z0);
    }
    for (const yy of [H * 0.35, H * 0.7]) { const sp = lg - (lg - top) * yy / H; for (const s2 of [-1, 1]) { f.box(2 * sp, 0.08, 0.08, M.steel, 0, yy, s2 * sp); f.box(0.08, 0.08, 2 * sp, M.steel, s2 * sp, yy, 0); } }
    f.add(Z.Geo.cylinder(3.2, 3.2, 4.2, 20), M.steel, 0, H + 2.1, 0);
    f.add(Z.Geo.cone(3.35, 1.6, 20), M.roof, 0, H + 5.0, 0);
    if (!(Wd.gen >= 14 && Z.Rural)) { f.add(Z.Geo.torus(3.6, 0.04, 6, 24), M.iron, 0, H + 1.0, 0).rotation.x = Math.PI / 2; f.add(Z.Geo.cylinder(3.6, 3.6, 0.06, 24), M.iron, 0, H + 0.05, 0); }
    f.add(Z.Geo.cylinder(0.12, 0.12, H, 6), M.iron, 0, H / 2, 0); // the riser pipe
    for (const s2 of [-0.22, 0.22]) f.add(Z.Geo.cylinder(0.02, 0.02, H, 4), M.iron, top + 0.15 + s2, H / 2, 0);
    for (let yy = 0.5; yy < H; yy += 0.45) f.box(0.44, 0.03, 0.03, M.iron, top + 0.15, yy, 0);
    let lad = null; if (Wd.gen >= 14 && Z.Rural) { // round 11j: the ladder can be climbed to the walk round the tank
      const lx = 4.3; f.add(Z.Geo.cylinder(4.2, 4.2, 0.07, 28), M.iron, 0, H + 0.04, 0); f.add(Z.Geo.torus(4.12, 0.035, 6, 28), M.iron, 0, H + 1.08, 0).rotation.x = Math.PI / 2; for (const q of [0.35, 0.7, 0.97]) for (const s2 of [-1, 1]) f.box(lx - 1.9, 0.08, 0.08, M.steel, (lx + 1.9) / 2, H * q, s2 * 0.24); lad = Z.Rural.tankLadder(c, f, lx, 0, 1, 0, 0.1, H, lx - 0.62, 0, H + 0.08);
      for (const [a, b, p, q] of [[-2.9, 2.9, 2.0, 4.1], [-2.9, 2.9, -4.1, -2.0], [2.0, 4.15, -2.9, 2.9], [-4.1, -2.0, -2.9, 2.9]]) f.floorCol(a, b, p, q, H + 0.08).mat = 'metal'; f.colCirc(0, 0, 3.2, H + 0.1, H + 4.2, 'metal');
      for (let k = 0; k < 20; k++) { const t = (k + 0.5) / 20 * Math.PI * 2; if (Math.cos(t) > 0.985) continue; const [wx, wz] = f.toW(Math.cos(t) * 4.12, Math.sin(t) * 4.12); c.addCol(Wd.makeOBB(wx, wz, 0.06, 1.31, -t, f.base + H + 0.08, f.base + H + 1.1, 'metal')); f.box(0.04, 1.0, 0.04, M.iron, Math.cos(t) * 4.12, H + 0.55, Math.sin(t) * 4.12); }
      Z.Rural.loot(c, f, -3.65, 0, H + 0.1, 3);
    }
    f.box(3.0, 1.2, 0.04, M.paintW, 0, H + 2.4, -3.22); // a blank painted panel where the town's name was
    f.done(H + 6);
    c.avoid.push([x, z, 4.2]);
    yield;
    return { kind: 'tower', x, z, ladder: lad };
  };

  // a grain elevator: four concrete bins, the head house on top, a leg down to the loading shed, and a spur of
  // track along the lot with a boxcar
  S.grainElevator = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, f = F(c, x, z, theta, 6, 6), rb = 1.9, H = 17 + r() * 4;
    f.footing(9, 9);
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) { f.add(Z.Geo.cylinder(rb, rb, H, 18), M.concrete, lx * rb - 1.6, H / 2, lz * rb + 1.2); f.colCirc(lx * rb - 1.6, lz * rb + 1.2, rb, -0.3, H, 'stone'); }
    f.box(4.4, 4.6, 4.4, M.concrete, -1.6, H + 2.3, 1.2);
    const rf = f.box(4.8, 0.1, 4.8, M.roof, -1.6, H + 4.7, 1.2); rf.rotation.x = 0.08;
    for (let k = 0; k < 3; k++) f.box(0.05, 1.0, 0.8, M.glass, -1.6 + 2.22, H + 2.5, -0.2 + k * 1.3);
    // the loading shed against the bins, with its door toward the track
    f.box(3.0, 3.2, 3.4, M.barn, 2.9, 1.6, 1.2); f.colBox(1.4, 4.4, -0.5, 2.9, 0, 3.2, 'wood');
    const lr = f.box(3.4, 0.08, 3.8, M.roof, 2.9, 3.35, 1.2); lr.rotation.z = -0.15;
    const leg = f.box(0.5, Math.hypot(H - 3, 3.5), 0.5, M.steel, 1.4, (H + 3.2) / 2, 1.2); leg.rotation.z = Math.atan2(3.5, H - 3);
    // the spur along the front of the lot: ties, two rails, a boxcar
    const tz = -4.9;
    for (let lx = -6.3; lx <= 6.3; lx += 0.65) f.box(0.22, 0.12, 2.5, M.wood, lx, 0.06, tz);
    for (const s2 of [-0.72, 0.72]) f.box(13, 0.12, 0.08, M.steel, 0, 0.18, tz + s2);
    f.cover(-6.6, 6.6, tz - 1.4, tz + 1.4);
    const car = new Z.S.Group(), cl = 8.4;
    const body = new Z.S.Mesh(Wd.boxGeo(cl, 2.7, 2.8, 0.25), M.rust); body.position.y = 2.25; car.add(body);
    const roof = new Z.S.Mesh(Wd.boxGeo(cl + 0.1, 0.12, 2.9, 0.5), M.rust); roof.position.y = 3.65; car.add(roof);
    const door = new Z.S.Mesh(Wd.boxGeo(2.0, 2.3, 0.06, 0.5), M.steel); door.position.set(0.8, 2.15, -1.45); car.add(door);
    for (const bx of [-cl / 2 + 1.2, cl / 2 - 1.2]) { const bog = new Z.S.Mesh(Wd.boxGeo(1.8, 0.5, 2.2, 1), M.iron); bog.position.set(bx, 0.6, 0); car.add(bog); for (const wx of [-0.55, 0.55]) for (const wz of [-0.72, 0.72]) { const wh = new Z.S.Mesh(Z.Geo.cylinder(0.42, 0.42, 0.1, 14), M.iron); wh.rotation.x = Math.PI / 2; wh.position.set(bx + wx, 0.6, wz); car.add(wh); } }
    car.position.set(0.4, 0, tz); f.g.add(car);
    f.colBox(-cl / 2 + 0.4, cl / 2 + 0.4, tz - 1.45, tz + 1.45, 0, 3.7, 'metal');
    f.done(H + 5);
    const [lx, lz] = f.toW(2.9, -0.9); c.loot.push({ x: lx, z: lz, y: null, tier: 1 });
    c.avoid.push([x, z, 7.5]);
    yield;
    return { kind: 'elevator', x, z, H, bins: [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([lx, lz]) => [...f.toW(lx * rb - 1.6, lz * rb + 1.2), rb]) };
  };

  // Round 11j: the feed warehouse by the elevator: a tall board shed with a raised dock and sliding door, pallets of
  // sacks and a scale-master's desk; beside it a truck scale, its deck flush with the drive, and the beam house
  S.feed = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, f = F(c, x, z, theta, 6.4, 6.4), I = Z.Interiors.mats(), x0 = -6.2, x1 = 2.9, z0 = -1.4, z1 = 6.2, h = 4.2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = 0.75, t = 0.16;
    { const lo = f.lo - f.base - 0.3; f.box(x1 - x0, y - lo, z1 - z0, M.concrete, cx, (y + lo) / 2, cz, 0.4); f.colBox(x0, x1, z0, z1, lo, y - 0.03, 'stone'); f.floorCol(x0, x1, z0, z1, y); f.box(x1 - x0, y - lo, 1.7, M.concrete, cx, (y + lo) / 2, z0 - 0.85, 0.4); f.colBox(x0, x1, z0 - 1.7, z0, lo, y - 0.03, 'stone'); f.floorCol(x0, x1, z0 - 1.7, z0, y); f.box(x1 - x0, 0.25, 0.1, M.rubber, cx, y - 0.2, z0 - 1.74); }
    const wx = (k, a, b, l, u) => { f.box(b - a, u - l, t, M.barn, (a + b) / 2, y + (l + u) / 2, k); if (l < 1.5) f.colBox(a, b, k - t / 2, k + t / 2, y + l - 0.1, y + u, 'wood'); }, wz = (k, a, b) => { f.box(t, h, b - a, M.barn, k, y + h / 2, (a + b) / 2); f.colBox(k - t / 2, k + t / 2, a, b, y - 0.1, y + h, 'wood'); };
    wx(z0, x0, -3.4, 0, h); wx(z0, -0.6, x1, 0, h); wx(z0, -3.4, -0.6, 2.8, h); wx(z1, x0, x1, 0, h); wz(x0, z0, z1); wz(x1, z0, z1); f.box(2.9, 2.8, 0.07, M.wood, 1.0, y + 1.4, z0 - 0.16); f.box(6.2, 0.08, 0.08, M.steel, -0.6, y + 2.92, z0 - 0.16);
    const up = 1.5, half = (z1 - z0) / 2 + 0.4, sl = Math.hypot(half, up), an = Math.atan2(up, half); for (const s of [-1, 1]) f.box(x1 - x0 + 0.6, 0.08, sl + 0.05, M.roof, cx, y + h + up / 2, cz + s * half / 2).rotation.x = s * an; { const p = Z.Geo.path(); p.moveTo(-(z1 - z0) / 2, 0); p.lineTo((z1 - z0) / 2, 0); p.lineTo(0, up * 0.92); p.lineTo(-(z1 - z0) / 2, 0); const g = Z.Geo.extrude(p, { depth: 0.12, bevelEnabled: false }); for (const k of [x0 - 0.06, x1 - 0.06]) f.add(g, M.barn, k, y + h, cz, 0, Math.PI / 2); }
    Z.Yards.sign(f, 'FEED & SEED', -2.0, y + h - 0.55, z0 - 0.12, 4.2, 0.75, I.green, Math.PI);
    for (let i = 0; i < 6; i++) { const px = x0 + 1.1 + (i % 3) * 2.1, pz = z1 - 1.0 - ((i / 3) | 0) * 2.3, n = 2 + ((r() * 4) | 0); f.box(1.2, 0.13, 1.1, M.wood, px, y + 0.07, pz); for (let k = 0; k < n; k++) for (const s of [-1, 1]) f.box(0.55, 0.17, 1.0, [M.fabric, I.bag, M.rag || M.fabric][(i + k) % 3], px + s * 0.29, y + 0.22 + k * 0.175, pz, 0.8).rotation.y = (r() - 0.5) * 0.08; f.colBox(px - 0.62, px + 0.62, pz - 0.56, pz + 0.56, y, y + 0.14 + n * 0.175, 'wood'); if (i % 2 === 0) { const [lx, lz] = f.toW(px, pz); c.loot.push({ x: lx, z: lz, y: f.base + y + 0.18 + n * 0.175, tier: 1 }); } }
    f.box(1.3, 0.05, 0.65, M.wood, x1 - 0.8, y + 0.78, z0 + 0.8); for (const s of [-0.55, 0.55]) f.box(0.05, 0.76, 0.6, M.wood, x1 - 0.8 + s, y + 0.38, z0 + 0.8); f.colBox(x1 - 1.45, x1 - 0.15, z0 + 0.47, z0 + 1.13, y, y + 0.8, 'wood'); f.box(0.5, 0.9, 0.4, M.iron, x1 - 0.4, y + 0.45, z0 + 1.9); f.box(0.45, 0.35, 0.06, M.paintW, x1 - 0.4, y + 1.05, z0 + 1.9); f.colBox(x1 - 0.65, x1 - 0.15, z0 + 1.7, z0 + 2.1, y, y + 1.2, 'metal');
    { const [gx, gz] = f.toW(x0 + 0.7, z0 - 1.7 - 2.6), gy = Wd.heightAt(gx, gz) - f.base, m = f.box(1.3, 0.12, Math.hypot(2.6, y - gy), M.concrete, x0 + 0.7, (y + gy) / 2 - 0.06, z0 - 3.0, 0.4); m.rotation.x = -Math.atan2(y - gy, 2.6); const [ax, az] = f.toW(x0 + 0.05, z0 - 4.3), [ex, ez] = f.toW(x0 + 1.35, z0 - 1.7), [hx, hz] = f.toW(x0 + 0.7, z0 - 1.7), axis = Math.abs(hx - gx) > Math.abs(hz - gz) ? 'x' : 'z', dir = (axis === 'x' ? hx - gx : hz - gz) > 0 ? 1 : -1; c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis, dir, ya: f.base + gy, yb: f.base + y, mat: 'stone' }); }
    // the truck scale: a plank and steel deck between kerbs, its beam house alongside
    { const sx = 4.75, sy = 0.12; f.box(2.7, 0.3, 9.0, M.steel, sx, sy - 0.15, 0.2, 0.8); f.floorCol(sx - 1.35, sx + 1.35, -4.3, 4.7, sy); for (let k = 0; k < 15; k++) f.box(2.5, 0.03, 0.5, M.wood, sx, sy + 0.012, -3.98 + k * 0.6); for (const s of [-1, 1]) f.box(0.14, 0.22, 9.0, M.concrete, sx + s * 1.42, sy + 0.05, 0.2); f.box(0.7, 1.5, 0.5, M.siding, 6.35, 0.75, 0.2); f.box(0.5, 0.35, 0.02, M.glass, 6.0, 1.2, 0.2).rotation.y = Math.PI / 2; f.box(0.9, 0.08, 0.7, M.roof, 6.35, 1.55, 0.2).rotation.x = 0.1; f.colBox(6.0, 6.7, -0.05, 0.45, -0.3, 1.5, 'wood'); Z.Yards.sign(f, 'TRUCK SCALE', 5.96, 1.75, 0.2, 1.3, 0.3, I.plate, -Math.PI / 2); }
    f.cover(-6.4, 6.6, -4.6, 6.4); f.done(9); c.avoid.push([x, z, 8]); yield;
    return { kind: 'feed', x, z, theta, base: f.base, doors: [{ x: f.toW(x0 + 0.7, z0 - 4.7)[0], z: f.toW(x0 + 0.7, z0 - 4.7)[1], inside: f.toW(x0 + 0.7, z0 - 0.9) }], way: [f.toW(x0 + 0.7, z0 - 0.9), f.toW(-2.0, z0 - 0.9), f.toW(-2.0, z0 + 1.2)], floor: f.base + y };
  };

  // a single-wide trailer: a long box on blocks, a door with steps in the middle of the long side, windows, an
  // awning, a bed and a kitchen counter inside
  function trailer(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 2.7, d = 9.0, h = 2.4, y0 = 0.55, f = F(c, x, z, theta, w / 2 + 1.4, d / 2), hw = w / 2, hd = d / 2;
    const skin = r() < 0.5 ? M.sidingB : M.siding;
    for (const s2 of [-1, 1]) { f.box(w, h, 0.08, skin, 0, y0 + h / 2, s2 * hd); f.colBox(-hw, hw, s2 * hd - 0.06, s2 * hd + 0.06, -0.5, y0 + h, 'metal'); }
    f.box(0.08, h, d, skin, hw, y0 + h / 2, 0); f.colBox(hw - 0.06, hw + 0.06, -hd, hd, -0.5, y0 + h, 'metal');
    for (const s2 of [-1, 1]) { f.box(0.08, h, hd - 0.5, skin, -hw, y0 + h / 2, s2 * (0.5 + (hd - 0.5) / 2)); f.colBox(-hw - 0.06, -hw + 0.06, s2 > 0 ? 0.5 : -hd, s2 > 0 ? hd : -0.5, -0.5, y0 + h, 'metal'); }
    f.box(0.08, h - 2.0, 1.0, skin, -hw, y0 + 2.0 + (h - 2.0) / 2, 0);
    for (const lz of [-2.6, 2.6]) f.box(0.03, 0.7, 1.2, M.glass, -hw - 0.03, y0 + 1.4, lz);
    f.box(w + 0.1, 0.08, d + 0.1, M.roof, 0, y0 + h + 0.04, 0);
    f.box(w, 0.1, d, M.floor, 0, y0 + 0.05, 0); f.floorCol(-hw, hw, -hd, hd, y0 + 0.1);
    { const dep = f.base - f.lo + y0; f.box(w - 0.1, dep, d - 0.1, M.concrete, 0, y0 - dep / 2, 0); } // skirting down to the ground
    // steps up to the door, and an awning over them
    for (let k = 0; k < 3; k++) f.box(0.35, 0.18 * (k + 1), 1.0, M.wood, -hw - 0.95 + k * 0.33, 0.09 * (k + 1), 0);
    { const [ax, az] = f.toW(-hw - 1.1, -0.5), [ex, ez] = f.toW(-hw, 0.5), [hx, hz] = f.toW(-hw, 0), [lx2, lz2] = f.toW(-hw - 1.1, 0);
      const axis = Math.abs(hx - lx2) > Math.abs(hz - lz2) ? 'x' : 'z', dir = (axis === 'x' ? hx - lx2 : hz - lz2) > 0 ? 1 : -1;
      c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis, dir, ya: f.base + 0.05, yb: f.base + y0 + 0.1, mat: 'wood' }); }
    const aw = f.box(1.6, 0.04, 2.6, M.roof, -hw - 0.8, y0 + 2.25, 0); aw.rotation.z = -0.12;
    for (const lz of [-1.2, 1.2]) f.box(0.05, y0 + 2.2, 0.05, M.steel, -hw - 1.5, (y0 + 2.2) / 2, lz);
    // inside: a bed at one end, a counter and a table at the other
    f.box(1.5, 0.45, 2.0, M.fabric, 0.4, y0 + 0.32, hd - 1.15); f.colBox(-0.35, 1.15, hd - 2.15, hd - 0.15, y0, y0 + 0.55, 'wood');
    f.box(0.6, 0.9, 2.2, M.wood, hw - 0.4, y0 + 0.55, -hd + 1.4); f.colBox(hw - 0.7, hw - 0.1, -hd + 0.3, -hd + 2.5, y0, y0 + 1.0, 'wood');
    f.box(0.8, 0.04, 0.8, M.wood, -0.3, y0 + 0.82, -hd + 2.2);
    f.cover(-hw - 1.6, hw, -hd, hd);
    f.done(6);
    if (r() < 0.6) { const [px, pz] = f.toW(hw + 0.6, -hd + 1.0); const tank = new Z.S.Group(); const cyl = new Z.S.Mesh(Z.Geo.cylinder(0.32, 0.32, 1.1, 12), M.paintW); cyl.position.y = 0.55; tank.add(cyl); const cap = new Z.S.Mesh(Z.Geo.sphere(0.32, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.paintW); cap.position.y = 1.1; tank.add(cap); Wd.mergeGroupByMat(tank); c.addProp(tank, px, pz, { r: 0.34, h: 1.4, mat: 'metal' }, 0, null, { kind: 'barrel', name: 'Propane Tank' }); }
    const [dx, dz] = f.toW(-hw - 1.5, 0), [ix, iz] = f.toW(-0.4, 0);
    return { kind: 'trailer', x, z, theta, base: f.base, floorY: f.base + y0 + 0.1, doors: [{ x: dx, z: dz, inside: [ix, iz] }] };
  }
  // a trailer park lot: two trailers side by side, their doors toward the lot's middle lane
  S.trailerLot = function* (c, cxL, czL, faceX, sx, sz, r) {
    const out = [];
    // the trailers' long sides run away from the street; theta turns local +x (their door side faces local -x)
    for (const k of [-1, 1]) {
      const x = faceX ? cxL : cxL + k * 3.4, z = faceX ? czL + k * 3.4 : czL;
      const theta = faceX ? (k > 0 ? -Math.PI / 2 : Math.PI / 2) : (k > 0 ? 0 : Math.PI);
      out.push(trailer(c, x, z, theta, r)); c.avoid.push([x, z, 5]);
      yield;
    }
    return out;
  };
})();
