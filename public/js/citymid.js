// Round 11e (world generator 9): the medium city's strips. Some arterial blocks hold a strip mall (a row of three
// small shops under one flat roof, a parking lot in front), a motel (a row of rooms, each with a bed and a
// bathroom, and the office at the end), a self-storage yard (rows of units behind roll-up doors, some forced open),
// or a gas station on the corner. Built here with the shared frame from country.js; every unit can be walked into.
(() => {
  const Z = window.Z;
  const CM = (Z.CityMid = {});
  const W = () => Z.World;
  const F = (...a) => Z.Country.frame(...a);

  CM.plan = (c, inf) => {
    const Wd = W(); if (inf.railLot) return null; if (Wd.gen < 9 || inf.zone !== 'city' || !(inf.mainEW || inf.mainNS)) return null;
    const h = Wd.hash(c.cx, c.cz, (Wd.theme.seed ^ 0x11e9) | 0), k = h % 10, a = (h >>> 4) & 1 ? 1 : -1, b = (h >>> 5) & 1 ? 1 : -1;
    // the lots that face the arterial: on its far side from the block centre, by its axis
    const along = inf.mainEW ? 'ew' : 'ns';
    if (k === 0) return { kind: 'strip', along, lots: { [a + ',' + b]: 'strip' } };
    if (k === 1) return { kind: 'motel', along, lots: { [a + ',' + b]: 'motel' } };
    if (k === 2) return { kind: 'storage', along, lots: { [a + ',' + b]: 'storage' } };
    if (k === 3) {
      const lots = { [a + ',' + b]: 'gas' }; // round 11i: beside the pumps, a store or a car wash
      if (Wd.gen >= 13) lots[along === 'ew' ? -a + ',' + b : a + ',' + -b] = (h >>> 6) & 1 ? 'mart' : 'carwash';
      return { kind: 'gas', along, lots };
    }
    if (Wd.gen >= 16 && k >= 5 && k <= 7) { const w = k === 7 ? 'church' : 'warehouse'; return { kind: w, along, lots: { [a + ',' + b]: w } }; } // round 15 (halls.js)
    if (Wd.gen >= 13 && k === 4) return { kind: 'pool', along, lots: { [a + ',' + b]: 'pool' } };
    return null;
  };

  // a row of n units side by side along local x, each w wide and d deep, fronts on local -z, one storey; per unit
  // fill(i, f, x0, x1) furnishes it. Returns the frame and the doors.
  function row(c, x, z, theta, n, w, d, h, mat, front, fill) {
    const Wd = W(), M = Wd.M, L = n * w, f = F(c, x, z, theta, L / 2, d / 2), hd = d / 2, t = 0.22, doors = [];
    f.footing(L + 0.3, d + 0.3);
    f.box(L, 0.08, d, M.concrete, 0, 0.04, 0); f.floorCol(-L / 2, L / 2, -hd, hd, 0.08);
    f.box(L, h, t, mat, 0, h / 2, hd); f.colBox(-L / 2, L / 2, hd - t / 2, hd + t / 2, -0.2, h, 'stone');
    for (let i = 0; i <= n; i++) { const lx = -L / 2 + i * w; f.box(t, h, d, mat, lx, h / 2, 0); f.colBox(lx - t / 2, lx + t / 2, -hd, hd, -0.2, h, 'stone'); }
    for (let i = 0; i < n; i++) {
      const x0 = -L / 2 + i * w, x1 = x0 + w, dc = (x0 + x1) / 2 + front.doorOff * w / 2, dw = front.doorW;
      // the front of this unit: wall pieces round the door and any window (front.win: width of a shop or motel window)
      const pieces = [];
      const ops = [{ a: dc - dw / 2, b: dc + dw / 2, y0: 0, y1: front.doorH }];
      if (front.win) { const wa = front.winAt(x0, x1, dc); if (wa) ops.push({ a: wa[0], b: wa[1], y0: front.winY0, y1: front.winY1, glass: true }); }
      ops.sort((p, q) => p.a - q.a);
      let cur = x0 + t / 2;
      for (const o of ops) { if (o.a > cur) pieces.push([cur, o.a, 0, h]); if (o.y0 > 0.01) pieces.push([o.a, o.b, 0, o.y0]); if (o.y1 < h - 0.01) pieces.push([o.a, o.b, o.y1, h]); if (o.glass && !front.broken(i)) f.box(o.b - o.a, o.y1 - o.y0, 0.03, M.glass, (o.a + o.b) / 2, (o.y0 + o.y1) / 2, -hd); cur = o.b; }
      if (cur < x1 - t / 2) pieces.push([cur, x1 - t / 2, 0, h]);
      for (const [a0, a1, y0, y1] of pieces) { f.box(a1 - a0, y1 - y0, t, mat, (a0 + a1) / 2, (y0 + y1) / 2, -hd); if (y0 < 1.6) f.colBox(a0, a1, -hd - t / 2, -hd + t / 2, y0 - 0.2, y1, 'stone'); }
      if (front.glassCol) for (const o of ops) if (o.glass && !front.broken(i)) f.colBox(o.a, o.b, -hd - 0.05, -hd + 0.05, o.y0, o.y1, 'glass');
      const [ox, oz] = f.toW(dc, -hd - 1.2), [ix, iz] = f.toW(dc, -hd + 1.2);
      doors.push({ x: ox, z: oz, inside: [ix, iz], unit: i });
      fill(i, f, x0 + t / 2, x1 - t / 2, -hd + t / 2, hd - t / 2, dc);
    }
    f.box(L + 0.6, 0.3, d + 0.6, M.concrete, 0, h + 0.15, 0);
    f.cover(-L / 2 - 0.3, L / 2 + 0.3, -hd - 0.3, hd + 0.3);
    return { f, doors, L };
  }
  const furn = (f, geo, mat, x, y, z, col, colMat = 'wood') => { const m = f.add(geo, mat, x, y, z); if (col) f.colBox(...col, colMat); return m; };

  // the strip mall: three shops, a shared sign band, a sidewalk and parking out front
  CM.strip = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 4.2, d = 8.0, h = 3.4, trades = Wd.gen >= 13 && Z.Yards ? Z.Yards.trades(r) : null;
    const broke = new Set([0, 1, 2].filter(() => r() < 0.4));
    const { f, doors, L } = row(c, x, z + 0, theta, 3, w, d, h, r() < 0.5 ? M.brick : M.concrete, { doorOff: 0.45, doorW: 1.1, doorH: 2.3, win: true, winAt: (x0, x1, dc) => [x0 + 0.4, dc - 0.75], winY0: 0.5, winY1: 2.5, broken: (i) => broke.has(i), glassCol: true },
      (i, fr, x0, x1, z0, z1) => {
        if (trades) { Z.Yards.trade(c, fr, trades[i], x0, x1, z0, z1, h, r); return; }
        // a counter and shelves in each shop
        furn(fr, Wd.boxGeo(1.6, 0.9, 0.6, 1), M.wood, x0 + 1.1, 0.53, z0 + 2.2, [x0 + 0.3, x0 + 1.9, z0 + 1.9, z0 + 2.5, 0, 0.98]);
        for (let k = 0; k < 2; k++) furn(fr, Wd.boxGeo(0.45, 1.8, 2.4, 1), M.steel, x0 + 0.5 + k * (x1 - x0 - 1.0), 0.98, z1 - 1.8, [x0 + 0.27 + k * (x1 - x0 - 1.0), x0 + 0.73 + k * (x1 - x0 - 1.0), z1 - 3.0, z1 - 0.6, 0, 1.9], 'metal');
        const [lx, lz] = fr.toW(x0 + 1.1, z0 + 2.2); c.loot.push({ x: lx, z: lz, y: fr.base + 1.0, tier: 1 });
      });
    f.box(L, 0.7, 0.12, M.paintW, 0, h - 0.45, -d / 2 - 0.2);
    for (let i = 0; i < 3; i++) if (trades) Z.Yards.sign(f, Z.Yards.tradeName(trades[i]), -L / 2 + (i + 0.5) * w, h - 0.45, -d / 2 - 0.27, w - 0.8, 0.55, Z.Yards.tradeMat(trades[i])); else f.box(w - 1.0, 0.5, 0.05, M.cars[(i + 1) % 4], -L / 2 + (i + 0.5) * w, h - 0.45, -d / 2 - 0.28);
    f.box(L + 0.4, 0.1, 2.0, M.concrete, 0, h + 0.05, -d / 2 - 1.0); // the canopy over the walk
    f.box(L + 0.2, 0.12, 2.2, M.sidewalk, 0, 0.06, -d / 2 - 1.1); f.floorCol(-L / 2 - 0.1, L / 2 + 0.1, -d / 2 - 2.2, -d / 2, 0.12);
    f.done(10);
    c.avoid.push([x, z, 7.5]);
    yield;
    return { kind: 'strip', x, z, theta, base: f.base, doors, trades };
  };

  // the motel: a row of rooms, each with a bed, a nightstand and a bathroom at the back, the office at one end
  CM.motel = function* (c, x, z, theta, r) {
    if (W().gen >= 13 && Z.Yards) return yield* Z.Yards.motel(c, x, z, theta, r, row); // round 11i: L-shaped, with a laundry and ice
    const Wd = W(), M = Wd.M, w = 3.6, d = 7.6, h = 2.9, n = 3;
    const { f, doors, L } = row(c, x, z, theta, n, w, d, h, r() < 0.5 ? M.sidingB : M.brick, { doorOff: -0.45, doorW: 1.0, doorH: 2.2, win: true, winAt: (x0, x1, dc) => [dc + 0.8, x1 - 0.4], winY0: 1.0, winY1: 2.1, broken: () => r() < 0.4, glassCol: true },
      (i, fr, x0, x1, z0, z1) => {
        const office = i === 0;
        if (office) {
          furn(fr, Wd.boxGeo(2.2, 1.05, 0.6, 1), M.wood, (x0 + x1) / 2, 0.6, z0 + 2.4, [x0 + 0.5, x1 - 0.5, z0 + 2.1, z0 + 2.7, 0, 1.13]);
          furn(fr, Wd.boxGeo(0.6, 1.4, 0.4, 1), M.wood, x1 - 0.4, 0.78, z1 - 0.3, [x1 - 0.7, x1 - 0.1, z1 - 0.5, z1 - 0.1, 0, 1.48]);
          const [lx, lz] = fr.toW((x0 + x1) / 2, z0 + 2.4); c.loot.push({ x: lx, z: lz, y: fr.base + 1.2, tier: 1 });
          return;
        }
        // the bed, a nightstand, a TV on a low dresser, and the bathroom partition at the back with its doorway
        furn(fr, Wd.boxGeo(1.5, 0.55, 2.0, 1), M.fabric, x0 + 1.0, 0.36, z0 + 3.6, [x0 + 0.25, x0 + 1.75, z0 + 2.6, z0 + 4.6, 0, 0.64]);
        furn(fr, Wd.boxGeo(0.45, 0.55, 0.4, 1), M.wood, x0 + 2.1, 0.36, z0 + 2.9, null);
        furn(fr, Wd.boxGeo(1.0, 0.7, 0.45, 1), M.wood, x1 - 0.32, 0.43, z0 + 3.4, [x1 - 0.55, x1 - 0.1, z0 + 2.9, z0 + 3.9, 0, 0.78]);
        fr.box(0.08, 0.5, 0.7, M.glass, x1 - 0.32, 1.05, z0 + 3.4);
        const pz = z1 - 1.8;
        fr.box(x1 - x0 - 1.0, h - 0.1, 0.1, M.plaster[1], x0 + (x1 - x0 - 1.0) / 2, h / 2, pz); fr.colBox(x0, x1 - 1.0, pz - 0.05, pz + 0.05, 0, h, 'wood');
        fr.box(0.7, 0.4, 0.5, M.tile, x0 + 0.5, 0.28, z1 - 0.4); fr.box(0.4, 0.8, 0.35, M.tile, x1 - 0.5, 0.48, z1 - 0.3);
        const [lx, lz] = fr.toW(x0 + 2.1, z0 + 2.9); c.loot.push({ x: lx, z: lz, y: fr.base + 0.7, tier: 1 });
      });
    // a walkway with a roof on posts along the fronts, numbers by the doors, the sign pole
    f.box(L + 0.6, 0.1, 1.8, M.concrete, 0, h + 0.05, -d / 2 - 0.9);
    for (let k = 0; k <= n; k++) { const px = -L / 2 + k * w; f.box(0.12, h, 0.12, M.steel, px, h / 2, -d / 2 - 1.7); f.colCirc(px, -d / 2 - 1.7, 0.09, 0, h, 'metal'); }
    f.box(L + 0.2, 0.1, 2.0, M.sidewalk, 0, 0.05, -d / 2 - 1.0); f.floorCol(-L / 2 - 0.1, L / 2 + 0.1, -d / 2 - 2.0, -d / 2, 0.1);
    f.box(0.2, 6.0, 0.2, M.steel, L / 2 + 0.8, 3.0, -d / 2 - 2.5); f.colCirc(L / 2 + 0.8, -d / 2 - 2.5, 0.14, 0, 6, 'metal');
    f.box(2.4, 1.4, 0.25, M.cars[1], L / 2 + 0.8, 5.9, -d / 2 - 2.5); f.box(2.0, 1.0, 0.02, M.paintW, L / 2 + 0.8, 5.9, -d / 2 - 2.64);
    f.done(9);
    c.avoid.push([x, z, 7]);
    yield;
    return { kind: 'motel', x, z, theta, base: f.base, doors };
  };

  // self storage: a block of units with roll-up doors, some forced open with junk inside, a fence and gate
  for (const k of ['pool', 'mart', 'carwash']) CM[k] = function* (...a) { return yield* Z.Yards[k](...a); };
  CM.storage = function* (c, x, z, theta, r, bare) {
    if (W().gen >= 13 && Z.Yards && !bare) return yield* Z.Yards.storage(c, x, z, theta, r, CM.storage);
    const Wd = W(), M = Wd.M, w = 2.9, d = 4.2, h = 2.8, n = 4, open = [0, 1, 2, 3].map(() => r() < 0.5);
    open[(r() * 4) | 0] = true;
    const { f, doors, L } = row(c, x, z, theta, n, w, d, h, M.concrete, { doorOff: 0, doorW: 2.3, doorH: 2.4, win: false, broken: () => false },
      (i, fr, x0, x1, z0, z1) => {
        if (!open[i]) { fr.box(2.32, 2.4, 0.06, M.steel, (x0 + x1) / 2, 1.2, z0 - 0.1); fr.colBox((x0 + x1) / 2 - 1.16, (x0 + x1) / 2 + 1.16, z0 - 0.15, z0 - 0.05, 0, 2.4, 'metal'); return; }
        fr.box(2.32, 0.5, 0.3, M.steel, (x0 + x1) / 2, 2.15, z0 - 0.1); // rolled up
        for (let k = 0; k < 3; k++) { const s2 = 0.5 + r() * 0.4; const lx = x0 + 0.5 + k * 0.8, lz = z1 - 0.5 - r() * 0.8; fr.box(s2, s2, s2, M.crate, lx, 0.08 + s2 / 2, lz); fr.colBox(lx - s2 / 2, lx + s2 / 2, lz - s2 / 2, lz + s2 / 2, 0, s2 + 0.08, 'wood'); }
        if (r() < 0.5) { fr.box(0.6, 1.1, 0.6, M.fabricB, x1 - 0.5, 0.63, z0 + 0.8); }
        const [lx, lz] = fr.toW((x0 + x1) / 2, z1 - 0.8); c.loot.push({ x: lx, z: lz, y: null, tier: 1 });
      });
    for (let i = 0; i < n; i++) f.box(0.4, 0.25, 0.02, M.paintW, -L / 2 + (i + 0.5) * w, h - 0.15, -d / 2 - 0.13);
    // the yard in front, fenced, a gate gap
    if (!bare) {
    f.box(L + 2, 0.06, 4.0, M.asphalt, 0, 0.03, -d / 2 - 2.0); f.cover(-L / 2 - 1, L / 2 + 1, -d / 2 - 4.0, -d / 2);
    for (const sx of [-1, 1]) { f.box(0.03, 2.0, 4.0, M.iron, sx * (L / 2 + 0.9), 1.0, -d / 2 - 2.0); f.colBox(sx * (L / 2 + 0.9) - 0.05, sx * (L / 2 + 0.9) + 0.05, -d / 2 - 4.0, -d / 2, 0, 2.0, 'metal'); }
    }
    f.done(8);
    c.avoid.push([x, z, 7]);
    yield;
    return { kind: 'storage', x, z, theta, base: f.base, doors: doors.filter(dr => open[dr.unit]), units: n, open: open.filter(Boolean).length };
  };

  // a corner gas station, as in the country: canopy and pumps toward the arterial, the price sign by the corner
  CM.gas = function* (c, x, z, theta, r) {
    const C = Z.Country;
    C.canopy(c, x, z, theta, r);
    const ct = Math.cos(theta), st = Math.sin(theta);
    C.priceSign(c, x + 4.6 * ct - 3.8 * st, z - 4.6 * st - 3.8 * ct, theta, r);
    const tanks = W().gen >= 13 && Z.Yards ? Z.Yards.tanks(c, x - 4.4 * ct + 0.6 * st, z + 4.4 * st + 0.6 * ct, theta + Math.PI / 2) : null;
    c.avoid.push([x, z, 6]);
    yield;
    return { kind: 'gas', x, z, theta, tanks };
  };
})();
