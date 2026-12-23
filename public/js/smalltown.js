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
    const Wd = W(); if (Wd.gen < 8 || inf.zone !== 'smalltown') return null;
    const h = Wd.hash(c.cx, c.cz, (Wd.theme.seed ^ 0x11d8) | 0), k = h % 12;
    const side = !inf.mainEW && !inf.mainNS;
    if (k === 0) return { kind: 'tower', lots: { [((h >>> 4) & 1 ? 1 : -1) + ',' + ((h >>> 5) & 1 ? 1 : -1)]: 'tower' } };
    if (k === 1) { const a = ((h >>> 4) & 1 ? 1 : -1), b = ((h >>> 5) & 1 ? 1 : -1); return { kind: 'depot', lots: { [a + ',' + b]: 'depot', [(-a) + ',' + b]: 'elevator' } }; }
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
    f.add(Z.Geo.torus(3.6, 0.04, 6, 24), M.iron, 0, H + 1.0, 0).rotation.x = Math.PI / 2;
    f.add(Z.Geo.cylinder(3.6, 3.6, 0.06, 24), M.iron, 0, H + 0.05, 0);
    f.add(Z.Geo.cylinder(0.12, 0.12, H, 6), M.iron, 0, H / 2, 0); // the riser pipe
    for (const s2 of [-0.22, 0.22]) f.add(Z.Geo.cylinder(0.02, 0.02, H, 4), M.iron, top + 0.15 + s2, H / 2, 0);
    for (let yy = 0.5; yy < H; yy += 0.45) f.box(0.44, 0.03, 0.03, M.iron, top + 0.15, yy, 0);
    f.box(3.0, 1.2, 0.04, M.paintW, 0, H + 2.4, -3.22); // a blank painted panel where the town's name was
    f.done(H + 6);
    c.avoid.push([x, z, 4.2]);
    yield;
    return { kind: 'tower', x, z };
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
    return { kind: 'elevator', x, z, H };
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
