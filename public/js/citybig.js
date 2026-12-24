// Round 11f (world generator 10): downtown landmarks. Some big-city blocks give one lot to a parking garage (three
// open decks joined by ramps you can walk or drive up, abandoned cars on every level) or a construction site (a
// fenced lot with a bare steel frame you can climb into, a tower crane, stacked materials). Built with the shared
// frame from country.js.
(() => {
  const Z = window.Z;
  const CB = (Z.CityBig = {});
  const W = () => Z.World;
  const F = (...a) => Z.Country.frame(...a);

  CB.plan = (c, inf) => {
    const Wd = W(); if (Wd.gen < 10 || inf.zone !== 'bigcity' || inf.railLot) return null;
    const h = Wd.hash(c.cx, c.cz, (Wd.theme.seed ^ 0x11f1) | 0), k = h % 7, a = (h >>> 4) & 1 ? 1 : -1, b = (h >>> 5) & 1 ? 1 : -1;
    // round 11h: a station's street stairs take a lot first
    if (inf.subway === 'station' && Z.Under) { const [p, q] = Z.Under.lot(c.cx, c.cz); return { kind: 'subway', lots: { [p + ',' + q]: 'plaza' } }; }
    if (Wd.gen >= 13 && (k === 2 || k === 3)) return { kind: 'highrise', lots: { [a + ',' + b]: 'highrise' } }; // round 11i
    if (k === 0) return { kind: 'garage', lots: { [a + ',' + b]: 'garage' } };
    if (k === 1) return { kind: 'construction', lots: { [a + ',' + b]: 'construction' } };
    return null;
  };

  // a sloped walkway from (lx, lz0) at height y0 to (lx, lz1) at height y1, w wide, along local z
  function rampZ(c, f, lx, w, lz0, lz1, y0, y1, mat, colMat = 'stone') {
    const len = Math.abs(lz1 - lz0), rise = y1 - y0;
    const m = f.box(w, 0.2, Math.hypot(len, rise), mat, lx, (y0 + y1) / 2 - 0.1, (lz0 + lz1) / 2);
    m.rotation.x = -Math.sign(lz1 - lz0) * Math.atan2(rise, len);
    const [ax, az] = f.toW(lx - w / 2, lz0), [bx, bz] = f.toW(lx + w / 2, lz1), [px, pz] = f.toW(lx, lz0), [qx, qz] = f.toW(lx, lz1);
    const axis = Math.abs(qx - px) > Math.abs(qz - pz) ? 'x' : 'z', dir = (axis === 'x' ? qx - px : qz - pz) > 0 ? 1 : -1;
    c.addCol({ t: 'r', x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), axis, dir, ya: f.base + y0, yb: f.base + y1, mat: colMat });
  }
  // a parked or abandoned car on a deck, with its collider
  function car(c, f, lx, lz, y, rot, r) {
    const Wd = W(), M = Wd.M, cm = Wd.makeCar(r);
    if (r() < 0.3) cm.traverse(o => { if (o.isMesh && o.material !== M.glass) o.material = M.cars[4]; });
    cm.rotation.y = rot; cm.position.set(lx, y, lz); f.g.add(cm);
    const [wx, wz] = f.toW(lx, lz); c.addCol(Wd.makeOBB(wx, wz, 4.2, 1.9, f.theta + rot, f.base + y - 0.1, f.base + y + 1.4, 'metal'));
  }

  // A parking garage: ground, middle and top decks 2.8 m apart. The first ramp climbs the +x side from the
  // front, the second climbs the -x side from the back, so you go round and up. Low walls round every deck and
  // round the ramp holes; columns at the corners and down the middle.
  CB.garage = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, S = 5.2, DH = 2.8, RW = 2.9, RZ = 4.0, f = F(c, x, z, theta, S, S);
    f.footing(2 * S + 0.2, 2 * S + 0.2);
    f.box(2 * S, 0.1, 2 * S, M.concrete, 0, 0.05, 0); f.floorCol(-S, S, -S, S, 0.1);
    const R0 = S - RW; // ramp lanes: x in [R0, S] (first) and [-S, -R0] (second)
    const deck = (x0, x1, z0, z1, y) => { f.box(x1 - x0, 0.25, z1 - z0, M.concrete, (x0 + x1) / 2, y - 0.125, (z0 + z1) / 2); f.floorCol(x0, x1, z0, z1, y); };
    // middle deck: all but the first ramp's hole
    deck(-S, R0, -S, S, DH);
    deck(R0, S, RZ, S, DH);
    // top deck: all but the second ramp's hole
    deck(-R0, S, -S, S, 2 * DH);
    deck(-S, -R0, -S, -RZ, 2 * DH);
    rampZ(c, f, (R0 + S) / 2, RW - 0.1, -RZ, RZ, 0.1, DH, M.concrete);
    rampZ(c, f, -(R0 + S) / 2, RW - 0.1, RZ, -RZ, DH, 2 * DH, M.concrete);
    // columns
    for (const [lx, lz] of [[-S + 0.25, -S + 0.25], [S - 0.25, -S + 0.25], [-S + 0.25, S - 0.25], [S - 0.25, S - 0.25], [0, -2.5], [0, 2.5]]) {
      f.box(0.4, 2 * DH, 0.4, M.concrete, lx, DH, lz); f.colBox(lx - 0.2, lx + 0.2, lz - 0.2, lz + 0.2, -0.2, 2 * DH, 'stone');
    }
    // low walls round the decks above the ground, open where a ramp meets its deck
    const wallX = (lz, x0, x1, y) => { f.box(x1 - x0, 1.0, 0.18, M.concrete, (x0 + x1) / 2, y + 0.5, lz); f.colBox(x0, x1, lz - 0.09, lz + 0.09, y - 0.05, y + 1.0, 'stone'); };
    const wallZ = (lx, z0, z1, y) => { f.box(0.18, 1.0, z1 - z0, M.concrete, lx, y + 0.5, (z0 + z1) / 2); f.colBox(lx - 0.09, lx + 0.09, z0, z1, y - 0.05, y + 1.0, 'stone'); };
    for (const y of [DH, 2 * DH]) { wallX(-S + 0.09, -S, S, y); wallX(S - 0.09, -S, S, y); wallZ(-S + 0.09, -S, S, y); wallZ(S - 0.09, -S, S, y); }
    wallZ(R0 - 0.09, -S + 0.2, RZ, DH); // round the first ramp's hole in the middle deck
    wallZ(-R0 + 0.09, -RZ, S - 0.2, 2 * DH); // and the second's in the top deck
    // the front at ground level has a barrier arm beside the ramp and a pay booth
    f.box(0.3, 1.0, 0.3, M.paint, R0 - 0.4, 0.6, -S - 0.2); f.colBox(R0 - 0.55, R0 - 0.25, -S - 0.35, -S - 0.05, 0, 1.1, 'metal');
    const arm = f.box(2.6, 0.08, 0.08, M.paintW, R0 + 0.9, 1.05, -S - 0.2); if (r() < 0.6) arm.rotation.z = 1.1;
    f.box(1.4, 2.3, 1.4, M.glass, -S + 1.2, 1.2, -S + 1.0); f.box(1.5, 0.12, 1.5, M.concrete, -S + 1.2, 2.4, -S + 1.0); f.colBox(-S + 0.5, -S + 1.9, -S + 0.3, -S + 1.7, 0, 2.4, 'glass');
    // light poles on the top deck
    for (const [lx, lz] of [[-2.4, 2.4], [2.4, -2.4]]) { f.box(0.12, 3.2, 0.12, M.pole, lx, 2 * DH + 1.6, lz); f.colCirc(lx, lz, 0.1, 2 * DH, 2 * DH + 3.2, 'metal'); f.box(0.6, 0.12, 0.3, M.steel, lx, 2 * DH + 3.2, lz); }
    // cars: in the bays beside the middle columns, nose in
    const bays = [[-2.3, -1.2, 0], [-2.3, 1.4, 0], [1.7, 0, Math.PI]];
    for (const lvl of [0, 1, 2]) for (const [lx, lz] of bays) if (r() < 0.55) {
      const y = lvl * DH + (lvl ? 0 : 0.1); if (lvl === 2 && lx < -1.5 && lz < -RZ + 2.3) continue;
      if (lvl === 1 && lx > R0 - 2.2) continue;
      car(c, f, lx, lz, y + 0.05, Math.PI / 2 + (r() - 0.5) * 0.2, r);
    }
    // loot: a bag in a car's boot on the middle deck, one in the pay booth, one up top
    for (const [lx, lz, y, tier] of [[-S + 1.2, -S + 1.0, 0.1, 1], [-3.2, 3.6, DH, 1], [3.0, 3.8, 2 * DH, 2]]) { const [wx, wz] = f.toW(lx, lz); c.loot.push({ x: wx, z: wz, y: f.base + y + 0.05, tier }); }
    f.cover(-S, S, -S, S);
    c.avoid.push([x, z, 7.5]);
    f.done(2 * DH + 4);
    yield;
    const [ex, ez] = f.toW((R0 + S) / 2, -S - 1.5), [ix, iz] = f.toW((R0 + S) / 2, -S + 1.0);
    return { kind: 'garage', x, z, theta, base: f.base, decks: [f.base + 0.1, f.base + DH, f.base + 2 * DH], doors: [{ x: ex, z: ez, inside: [ix, iz] }], ramp0: [f.toW((R0 + S) / 2, -RZ + 0.4), f.toW((R0 + S) / 2, RZ - 0.4)], ramp1: [f.toW(-(R0 + S) / 2, RZ - 0.4), f.toW(-(R0 + S) / 2, -RZ + 0.4)] };
  };

  // round 11i: ten to thirty floors of flats (highrise.js)
  CB.highrise = function* (c, x, z, theta, r) { return yield* Z.High.tower(c, x, z, theta, r); };

  // round 11h: the lot over a subway station's stairs; underground.js paves it and builds what is below
  CB.plaza = function* (c, x, z) { yield; return { kind: 'plaza', x, z, base: W().heightAt(x, z) }; };

  // A construction site: a chain-link fence with a gate, a slab, a steel frame two storeys high with a plank floor
  // on the first level and a plank ramp up to it, a tower crane in the corner, rebar, pipes, a site office box.
  CB.construction = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, S = 5.3, FH = 3.2, f = F(c, x, z, theta, S, S);
    f.footing(2 * S, 2 * S);
    f.box(2 * S - 0.2, 0.06, 2 * S - 0.2, M.gravel || M.asphalt, 0, 0.03, 0);
    // the fence, with a gate gap in the front
    const fenceX = (lz, x0, x1) => { f.box(x1 - x0, 2.0, 0.03, M.iron, (x0 + x1) / 2, 1.0, lz); f.colBox(x0, x1, lz - 0.05, lz + 0.05, 0, 2.0, 'metal'); for (let px = x0; px <= x1 + 0.01; px += 2.5) f.box(0.06, 2.1, 0.06, M.steel, px, 1.05, lz); };
    const fenceZ = (lx, z0, z1) => { f.box(0.03, 2.0, z1 - z0, M.iron, lx, 1.0, (z0 + z1) / 2); f.colBox(lx - 0.05, lx + 0.05, z0, z1, 0, 2.0, 'metal'); for (let pz = z0; pz <= z1 + 0.01; pz += 2.5) f.box(0.06, 2.1, 0.06, M.steel, lx, 1.05, pz); };
    fenceX(-S, -S, -1.6); fenceX(-S, 1.6, S); fenceX(S, -S, S); fenceZ(-S, -S, S); fenceZ(S, -S, S);
    const gate = f.box(1.6, 2.0, 0.03, M.iron, 2.4, 1.0, -S - 0.1); gate.rotation.y = 0.3; // swung open
    // the slab and the steel frame: 3 x 3 columns on a 3 m grid, beams at each floor
    const SX = [-3.8, -0.8, 2.2], SZ = [-2.0, 1.0, 4.0];
    f.box(6.6, 0.25, 6.6, M.concrete, -0.8, 0.13, 1.0); f.floorCol(-4.1, 2.5, -2.3, 4.3, 0.25);
    for (const lx of SX) for (const lz of SZ) { f.box(0.25, 2 * FH, 0.25, M.rust, lx, FH + 0.25, lz); f.colBox(lx - 0.13, lx + 0.13, lz - 0.13, lz + 0.13, 0, 2 * FH + 0.25, 'metal'); }
    for (const lv of [1, 2]) {
      const y = lv * FH + 0.25;
      for (const lz of SZ) f.box(6.25, 0.3, 0.2, M.rust, -0.8, y - 0.15, lz);
      for (const lx of SX) f.box(0.2, 0.3, 6.25, M.rust, lx, y - 0.15, 1.0);
    }
    // planks over the first level's two back bays, and a plank ramp up to them from the slab
    const py = FH + 0.25;
    f.box(6.0, 0.08, 3.0, M.wood, -0.8, py + 0.04, 2.5); f.floorCol(-3.8, 2.2, 1.0, 4.0, py + 0.08);
    rampZ(c, f, 1.6, 1.0, -1.7, 1.0, 0.25, py + 0.08, M.wood, 'wood');
    // the crane: a lattice mast in the front left corner, a jib over the lot, a counterweight
    const CX = -S + 1.0, CZ = -S + 1.2, CH = 14;
    for (const a of [-1, 1]) for (const b of [-1, 1]) f.box(0.1, CH, 0.1, M.paint, CX + a * 0.6, CH / 2, CZ + b * 0.6);
    for (let k = 1; k < 7; k++) for (const s of [-1, 1]) { f.box(1.3, 0.06, 0.06, M.paint, CX, k * 2, CZ + s * 0.6); f.box(0.06, 0.06, 1.3, M.paint, CX + s * 0.6, k * 2, CZ); }
    f.colBox(CX - 0.7, CX + 0.7, CZ - 0.7, CZ + 0.7, -0.2, CH, 'metal');
    f.box(1.6, 0.4, 1.6, M.concrete, CX, 0.2, CZ);
    const jibA = r() * 0.8 + 0.4; const jib = new Z.S.Group(); jib.position.set(CX, CH, CZ); jib.rotation.y = jibA; f.g.add(jib);
    const jb = (w, h, d, mat, lx, ly, lz) => { const m = new Z.S.Mesh(Wd.boxGeo(w, h, d, 0.5), mat); m.position.set(lx, ly, lz); m.castShadow = true; jib.add(m); return m; };
    jb(14, 0.6, 0.6, M.paint, 5.0, 0.3, 0); jb(1.4, 1.2, 1.4, M.paint, 0, 0.6, 0); jb(1.6, 1.2, 1.0, M.concrete, -3.0, -0.1, 0);
    jb(0.03, 6, 0.03, M.steel, 8.0, -3.0, 0); jb(0.6, 0.6, 0.6, M.crate, 8.0, -6.3, 0);
    // materials: stacked pipes, rebar bundles, pallets of blocks, a skip
    for (let k = 0; k < 6; k++) { f.add(Z.Geo.cylinder(0.18, 0.18, 4.0, 10), M.steel, 3.3 + (k % 3) * 0.38 - 0.38, 0.2 + ((k / 3) | 0) * 0.34, -3.0, Math.PI / 2, 0, 0); }
    f.colBox(2.5, 4.3, -5.0, -1.0, 0, 0.75, 'metal');
    for (let k = 0; k < 3; k++) f.box(3.6, 0.06, 0.06, M.rust, -2.6, 0.08 + (k === 2 ? 0.06 : 0), -2.95 + (k % 2) * 0.12 + (k === 2 ? 0.06 : 0));
    f.box(1.1, 0.6, 1.1, M.concrete, 4.2, 0.36, 1.4); f.colBox(3.65, 4.75, 0.85, 1.95, 0, 0.66, 'stone');
    f.box(1.8, 1.1, 2.0, M.dumpster || M.steel, 4.2, 0.6, 3.9); f.colBox(3.3, 5.1, 2.9, 4.9, 0, 1.15, 'metal');
    // a portable toilet beside the slab
    f.box(0.9, 2.2, 0.9, M.paint, -4.6, 1.1, -0.6); f.colBox(-5.05, -4.15, -1.05, -0.15, 0, 2.2, 'metal');
    // loot: plans on a sawhorse table on the planks, a toolbox by the pipes
    for (const [lx, lz, y, tier] of [[-2.4, 3.2, py + 0.1, 2], [2.8, -1.4, 0.05, 1]]) { const [wx, wz] = f.toW(lx, lz); c.loot.push({ x: wx, z: wz, y: f.base + y, tier }); }
    f.box(1.2, 0.05, 0.6, M.wood, -2.4, py + 0.85, 3.2); f.colBox(-3.0, -1.8, 2.9, 3.5, py + 0.08, py + 0.88, 'wood');
    c.avoid.push([x, z, 7.5]);
    f.done(CH + 4);
    yield;
    const [ex, ez] = f.toW(0, -S - 1.4), [ix, iz] = f.toW(0, -S + 1.2);
    return { kind: 'construction', x, z, theta, base: f.base, doors: [{ x: ex, z: ez, inside: [ix, iz] }], deck: f.base + py + 0.08, ramp: [f.toW(1.6, -1.4), f.toW(1.6, 0.8)] };
  };
})();
