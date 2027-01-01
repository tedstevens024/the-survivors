// Round 11k (world generator 15): faction camps in real buildings. A camp holds one to four broken-down buildings of two
// or three floors by its head count, made with the town's building kit: rooms people live in, holes in the walls
// patched with sheet metal, planks and car doors, stairs up to a roof with a lookout behind sandbags. Walls of scrap run
// from building to building across the street, so the street between them is the camp's yard, with a watched gate, a
// fire, a bench, water, and what each side keeps; where two buildings face each other a plank bridge joins the roofs.
(() => {
  const Z = window.Z, CP = Z.Camps;
  const W = () => Z.World, IM = () => Z.Interiors.mats(), PI = Math.PI;
  const C = (a, b, h, n = 8, open = false) => Z.Geo.cylinder(a, b, h, n, 1, open);
  CP.buildingsFor = (heads) => (heads <= 4 ? 1 : heads <= 7 ? 2 : heads <= 10 ? 3 : 4);
  // the rooms each side makes of a building, floor by floor (buildings.js reads these)
  CP.ROOMS = {
    campraiders: [['kitchen', 'storage', 'living'], ['bunks', 'living', 'storage'], ['bunks', 'bunks', 'storage']],
    campsurvivors: [['kitchen', 'living', 'storage'], ['bunks', 'bedroom', 'living'], ['bunks', 'bedroom', 'office']],
    campmilitia: [['lockers', 'kitchen', 'office'], ['bunks', 'armory', 'bunks'], ['bunks', 'office', 'storage']],
  };
  // how a camp's building is made
  CP.shape = (camp, sr, pair) => ({ Wb: 9.4, Db: 9.2, along: 0.5, floors: pair != null ? pair : sr() < (camp.faction === 'militia' ? 0.6 : 0.35) ? 3 : 2, style: camp.faction === 'militia' ? 'concrete' : sr() < 0.7 ? 'brick' : 'concrete', use: 'camp' + camp.faction });

  // a building's own frame at its own floor height, for things fixed to it
  function on(c, b) {
    const Wd = W(), g = new Z.S.Group(), [bx, bz] = b.toW(0, 0); g.position.set(bx - c.ox, b.base, bz - c.oz); g.rotation.y = b.theta;
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const col = (x0, x1, z0, z1, y0, y1, mat = 'wood', t = 'b') => { const [ax, az] = b.toW(x0, z0), [ex, ez] = b.toW(x1, z1), o = { t, x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), mat }; if (t === 'f') o.y = b.base + y0; else { o.y0 = b.base + y0; o.y1 = b.base + y1; } return c.addCol(o); };
    return { g, add, box: (w, h, d, mat, x, y, z, rx, ry, rz) => add(Wd.boxGeo(w, h, d, 0.7), mat, x, y, z, rx, ry, rz), col, done: (r) => { Wd.mergeGroupByMat(g); g.userData.cullRadius = r; c.statics.add(g); } };
  }
  const light = (c, b, x, y, z, color, i, d, flick = 0.12) => { const [wx, wz] = b.toW(x, z); c.emitters.push({ x: wx, y: b.base + y, z: wz, color: new Z.M.Color(color), i, d, flick, always: true }); };
  const lantern = (f, x, y, z) => { const M = W().M; f.add(C(0.07, 0.08, 0.05), M.iron, x, y + 0.025, z); f.add(C(0.055, 0.055, 0.13), M.lampGlass, x, y + 0.115, z); f.add(C(0.03, 0.07, 0.05), M.iron, x, y + 0.2, z); };

  // ---------------------------------------------------------------- holes in the walls, closed with what they had
  function patch(f, b, h, fac, sr) {
    const M = W().M, I = IM(), L = h.p1 - h.p0, y0 = h.y0, H = Math.min(h.y1 - h.y0, 2.6), out = h.sign, k = h.k + out * 0.17, along = h.axis === 'x';
    const put = (w, hh, d, mat, a, y, off, tilt) => { const m = along ? f.box(w, hh, d, mat, a, y, k + out * off) : f.box(d, hh, w, mat, k + out * off, y, a); if (along) m.rotation.z = tilt; else m.rotation.x = tilt; return m; };
    const n = Math.max(2, Math.round(L / 1.1)), sheets = fac === 'survivors' ? [M.wood, M.wood, M.roof, M.wood] : fac === 'militia' ? [M.steel, M.iron, M.concrete, M.steel] : [M.rust, M.roof, M.cars[1], M.iron];
    for (let i = 0; i < n; i++) { const a = h.p0 + (i + 0.5) * L / n, mat = sheets[(sr() * sheets.length) | 0], hh = H * (0.72 + sr() * 0.26); put(L / n + 0.16, hh, 0.05, mat, a, y0 + hh / 2, (i % 2) * 0.05, (sr() - 0.5) * 0.1); if (mat === M.cars[1] && hh > 1.4) put(0.55, 0.4, 0.02, M.glass, a, y0 + hh * 0.72, 0.09, 0); }
    for (let i = 0; i < 3; i++) put(L + 0.35, 0.16, 0.04, i % 2 && fac !== 'survivors' ? M.iron : M.wood, (h.p0 + h.p1) / 2, y0 + 0.35 + i * H * 0.32, 0.12, (sr() - 0.5) * 0.14);
    for (let i = 0; i < n * 2; i++) put(0.05, 0.05, 0.03, M.steel, h.p0 + sr() * L, y0 + 0.3 + sr() * (H - 0.5), 0.15, 0);
    if (along) f.col(h.p0 - 0.05, h.p1 + 0.05, k - 0.1, k + 0.12, y0 - 0.1, y0 + H * 0.92, 'metal'); else f.col(k - 0.1, k + 0.12, h.p0 - 0.05, h.p1 + 0.05, y0 - 0.1, y0 + H * 0.92, 'metal'); void I; void b;
  }

  // ---------------------------------------------------------------- the roof: a lookout behind sandbags under a lean-to
  function roof(c, f, b, fac, sr, spots) {
    const M = W().M, I = IM(), y = b.roof.y - b.base, hw = b.hw, hd = b.hd, x = -hw + 1.75, z = -hd + 1.45;
    const bag = (bx, by, bz, t) => { const own = Z.Furn && Z.Furn.loose('sandbag', Math.abs(Math.round(bx * 7 + by * 13 + bz * 3))); if (own) { for (const [q, mt] of own) f.add(q, mt, bx, by - 0.125, bz, 0, t, 0); return; } const m = f.add(Z.Geo.sphere(0.3, 8, 6), M.fabric, bx, by, bz, 0, t, 0); m.scale.set(1.05, 0.42, 0.62); }; // sandbags along the parapet, a gap to shoot through
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - (r === 2 ? 2 : 0); i++) { const q = -hw + 0.55 + i * 0.5 + (r % 2) * 0.22; if (r === 2 && (i === 2)) continue; bag(q, y + 0.85 + r * 0.2, -hd + 0.18, 0); } for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) bag(-hw + 0.18, y + 0.85 + r * 0.2, -hd + 0.7 + i * 0.5 + (r % 2) * 0.22, PI / 2);
    f.col(-hw, -hw + 3.1, -hd, -hd + 0.36, y + 0.8, y + 1.22, 'cloth'); f.col(-hw, -hw + 0.36, -hd, -hd + 2.6, y + 0.8, y + 1.1, 'cloth');
    for (const [a, q, h] of [[-hw + 0.4, -hd + 0.4, 2.45], [-hw + 3.1, -hd + 0.4, 2.45], [-hw + 0.4, -hd + 2.7, 2.1], [-hw + 3.1, -hd + 2.7, 2.1]]) { f.box(0.09, h, 0.09, M.wood, a, y + h / 2, q); f.col(a - 0.06, a + 0.06, q - 0.06, q + 0.06, y, y + h, 'wood'); } f.box(3.3, 0.04, 2.9, fac === 'survivors' ? M.fabricB : M.roof, -hw + 1.75, y + 2.32, -hd + 1.55, 0.15, 0, 0);
    f.box(0.7, 0.45, 0.5, M.wood, -hw + 2.7, y + 0.23, -hd + 2.2); f.col(-hw + 2.35, -hw + 3.05, -hd + 1.95, -hd + 2.45, y, y + 0.45); lantern(f, -hw + 2.6, y + 0.45, -hd + 2.15); light(c, b, -hw + 2.4, y + 1.2, -hd + 2.0, 0xffb066, 1.6, 8);
    f.box(0.5, 0.08, 1.7, M.fabricB, -hw + 0.85, y + 0.05, -hd + 3.9); f.add(C(0.13, 0.13, 0.5, 8), M.fabric, -hw + 0.85, y + 0.15, -hd + 4.6, 0, 0, PI / 2); // a bedroll
    { const [sx, sz] = b.toW(x, z), [ax, az] = b.toW(x, z - 4); spots.push({ x: sx, z: sz, y: b.base + y, yaw: Math.atan2(ax - sx, az - sz), roof: true, guard: true, r: 0.8 }); }
    const cx = -hw + 1.3, cz = hd - 1.3; if (fac === 'militia') { // a searchlight on the front corner and a mast at the back
      f.add(C(0.05, 0.06, 1.3), M.steel, 0.4, y + 1.4, -hd + 0.2); f.add(C(0.24, 0.2, 0.34, 14), M.iron, 0.4, y + 2.1, -hd + 0.15, PI / 2 - 0.3); f.add(C(0.22, 0.22, 0.02, 14), M.lampGlass, 0.4, y + 2.05, -hd - 0.03, PI / 2 - 0.3); light(c, b, 0.4, y + 1.9, -hd - 0.6, 0xe8eeff, 3.2, 26, 0.02);
      f.add(C(0.03, 0.05, 4.2), M.steel, cx, y + 2.1, cz); for (let k = 0; k < 3; k++) f.box(1.1 - k * 0.25, 0.03, 0.03, M.steel, cx, y + 3.0 + k * 0.45, cz); f.col(cx - 0.08, cx + 0.08, cz - 0.08, cz + 0.08, y, y + 4, 'metal');
    } else if (fac === 'survivors') { // barrels that catch the rain, and beans in crates
      for (let k = 0; k < 2; k++) { f.add(C(0.3, 0.3, 0.9, 14), I.blue, cx + k * 0.72, y + 0.45, cz); f.add(C(0.27, 0.27, 0.02, 14), I.sludge, cx + k * 0.72, y + 0.86, cz); f.col(cx + k * 0.72 - 0.28, cx + k * 0.72 + 0.28, cz - 0.28, cz + 0.28, y, y + 0.9, 'metal'); }
      for (let k = 0; k < 2; k++) { const q = -hd + 5.6; f.box(1.3, 0.3, 0.6, M.wood, -hw + 1.2, y + 0.15, q + k * 0.9); f.box(1.2, 0.02, 0.5, M.soil, -hw + 1.2, y + 0.3, q + k * 0.9); for (let i = 0; i < 6; i++) f.add(Z.Geo.sphere(0.09, 6, 5), I.green, -hw + 0.7 + i * 0.2, y + 0.4 + (i % 2) * 0.06, q + k * 0.9 + (i % 3 - 1) * 0.12); f.col(-hw + 0.55, -hw + 1.85, q + k * 0.9 - 0.3, q + k * 0.9 + 0.3, y, y + 0.34); }
    } else { // a scrap banner, spikes along the front
      f.add(C(0.04, 0.05, 3.4), M.iron, 0.9, y + 1.7, -hd + 0.14); f.box(0.03, 1.2, 1.0, I.red, 0.9, y + 2.7, -hd + 0.68, 0, 0.0, 0); f.box(0.035, 0.3, 0.3, M.paintW, 0.9, y + 2.75, -hd + 0.7); for (let k = 0; k < 6; k++) f.add(C(0, 0.035, 0.7, 5), M.iron, 1.4 + k * 0.45, y + 1.05, -hd + 0.05, -0.5, 0, (sr() - 0.5) * 0.4);
    }
  }

  // ---------------------------------------------------------------- the rooms: bedding on the floor, a lantern, washing, paint on the walls
  function* lived(c, f, b, fac, sr, spots) {
    const M = W().M, I = IM(), over = (a, q) => a.x0 < q.x1 + 0.05 && a.x1 > q.x0 - 0.05 && a.z0 < q.z1 + 0.05 && a.z1 > q.z0 - 0.05; let beds = 0;
    // somewhere to sleep: the middle, which way the pillow is, how high the bedding (people.js)
    const bedAt = (lx, lz, hx, hz, yy, h) => { const [x, z] = b.toW(lx, lz), [px, pz] = b.toW(lx + hx, lz + hz); c.campPlaces.push({ k: 'bed', x, z, y: b.base + yy, h, yaw: Math.atan2(x - px, z - pz), inside: true }); };
    for (const rm of b.rooms) {
      yield; const y = rm.y, fit = (w, d) => { for (let k = 0; k < 14; k++) { const x = rm.x0 + w / 2 + 0.05 + sr() * (rm.x1 - rm.x0 - w - 0.1), z = rm.z0 + d / 2 + 0.05 + sr() * (rm.z1 - rm.z0 - d - 0.1), q = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }; if (rm.props.some(p => over(p, q)) || (rm.clear || []).some(p => over(p, q))) continue; rm.props.push({ ...q, h: 0.2, top: y + 0.2, y, tag: 'built', tipped: false }); return [x, z]; } return null; };
      if (rm.kind !== 'kitchen' && rm.kind !== 'bunks') { const turn = sr() < 0.5, p = fit(turn ? 1.9 : 0.8, turn ? 0.8 : 1.9); if (p) { const g = (w, h, d, mat, a, yy, q) => (turn ? f.box(d, h, w, mat, p[0] + q, yy, p[1] + a) : f.box(w, h, d, mat, p[0] + a, yy, p[1] + q)); g(0.8, 0.14, 1.9, M.paintW, 0, y + 0.07, 0); g(0.82, 0.05, 1.2, [M.fabric, I.red, M.fabricB][(sr() * 3) | 0], 0, y + 0.17, 0.3); g(0.5, 0.1, 0.3, M.fabric, 0, y + 0.18, -0.75); beds++; bedAt(p[0], p[1], turn ? -1 : 0, turn ? 0 : -1, y, 0.2); } }
      for (const q of rm.props) if ((q.tag === 'bunk' || q.tag === 'bed') && !q.tipped) { const lx = (q.x0 + q.x1) / 2, lz = (q.z0 + q.z1) / 2, along = q.x1 - q.x0 > q.z1 - q.z0; bedAt(lx, lz, along ? (lx < (rm.x0 + rm.x1) / 2 ? -1 : 1) : 0, along ? 0 : (lz < (rm.z0 + rm.z1) / 2 ? -1 : 1), y, 0.52); }
      { const p = fit(0.45, 0.45); if (p) { f.box(0.42, 0.36, 0.42, M.wood, p[0], y + 0.18, p[1], 0, sr(), 0); lantern(f, p[0], y + 0.36, p[1]); light(c, b, p[0], y + 0.9, p[1], 0xffa552, 1.7, 7); } }
      { const p = fit(0.7, 0.7); if (p) { const n = 2 + ((sr() * 3) | 0); for (let k = 0; k < n; k++) f.add(C(0.045, 0.045, 0.12, 8), [M.steel, I.red, I.green][k % 3], p[0] + (sr() - 0.5) * 0.5, y + 0.06, p[1] + (sr() - 0.5) * 0.5); if (fac === 'militia') f.box(0.6, 0.25, 0.3, I.green, p[0], y + 0.13, p[1]); else f.add(Z.Geo.sphere(0.25, 8, 6), M.fabric, p[0], y + 0.16, p[1]).scale.y = 0.7; } }
      // a line of washing across the room, or a map or a mark on the wall
      if (rm.kind === 'bunks' || rm.kind === 'living') { const z = rm.z1 - 0.5, L = rm.x1 - rm.x0; f.add(C(0.006, 0.006, L, 4), M.rubber, (rm.x0 + rm.x1) / 2, y + 2.12, z, 0, 0, PI / 2); for (let k = 0; k < 4; k++) f.box(0.42, 0.55, 0.012, [M.fabric, M.fabricB, I.bag, I.red][(k + ((sr() * 4) | 0)) % 4], rm.x0 + 0.6 + k * (L - 1.2) / 3, y + 1.84, z).castShadow = false; }
      { const [x, z] = b.toW((rm.x0 + rm.x1) / 2, (rm.z0 + rm.z1) / 2), p = new Z.M.Vector3(x, b.base + rm.y, z); W().pushOut(p, 0.36, p.y, 1.6); spots.push({ x: p.x, z: p.z, y: b.base + rm.y, yaw: sr() * 6.28, inside: true, r: 1.0, f: rm.f }); }
    }
    return beds;
  }

  // ---------------------------------------------------------------- the walls from building to building
  // runs: [x0, z0, x1, z1, gate at (metres along) or null] in the block's own coordinates
  function* walls(c, runs, fac, sr, gates) {
    const Wd = W(), M = Wd.M, I = IM(), g = new Z.S.Group(), ox = c.ox, oz = c.oz; let n = 0;
    const put = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz, 'YXZ'); m.castShadow = mat !== I.chain; m.receiveShadow = true; g.add(m); return m; };
    for (const [x0, z0, x1, z1, gate] of runs) {
      const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, yaw = Math.atan2(-uz, ux), GW = 1.7;
      if (gate != null) { const gx = x0 + ux * gate, gz = z0 + uz * gate; gates.push({ x: ox + gx, z: oz + gz, ux, uz }); for (const s of [-1, 1]) { const px = gx + ux * s * (GW + 0.12), pz = gz + uz * s * (GW + 0.12), y = Wd.heightAt(ox + px, oz + pz); put(Wd.boxGeo(0.22, 3.4, 0.22, 0.7), fac === 'survivors' ? M.wood : M.iron, px, y + 1.6, pz, 0, yaw); c.addCol({ t: 'c', x: ox + px, z: oz + pz, r: 0.15, y0: y - 0.3, y1: y + 3.3, mat: 'wood' });
        const q = s * (GW + 0.1) , lx = gx + ux * q + uz * 0.85, lz = gz + uz * q - ux * 0.85; void lx; void lz; } const y = Wd.heightAt(ox + gx, oz + gz); put(Wd.boxGeo(2 * GW + 0.7, 0.3, 0.14, 0.7), M.wood, gx, y + 3.15, gz, 0, yaw); if (fac === 'raiders') for (let k = -3; k <= 3; k++) put(C(0, 0.04, 0.5, 5), M.iron, gx + ux * k * 0.5, y + 3.5, gz + uz * k * 0.5); else if (fac === 'militia') put(Wd.boxGeo(1.6, 0.45, 0.05, 1), I.yellow, gx, y + 2.85, gz + 0.0, 0, yaw); else for (let k = -4; k <= 4; k++) put(Wd.boxGeo(0.22, 0.28, 0.01, 1), [I.red, I.blue, I.yellow][(k + 9) % 3], gx + ux * k * 0.38, y + 2.85, gz + uz * k * 0.38, 0, yaw); }
      const spans = gate == null ? [[0, L]] : [[0, gate - GW], [gate + GW, L]];
      for (const [a, e] of spans) {
        const len = e - a; if (len < 0.3) continue; const k = Math.max(1, Math.round(len / 2.1)), pl = len / k;
        for (let i = 0; i < k; i++) {
          const t = a + (i + 0.5) * pl, x = x0 + ux * t, z = z0 + uz * t, y = Wd.heightAt(ox + x, oz + z), N = (w, h, d, mat, along, yy, off, rz = 0) => put(Wd.boxGeo(w, h, d, 0.8), mat, x + ux * along + uz * off, y + yy, z + uz * along - ux * off, 0, yaw, rz); let top = 2.3, th = 0.35;
          if (fac === 'raiders') {
            if (sr() < 0.28 && pl > 1.7) { const car = Wd.makeCar(sr), burnt = sr() < 0.6; car.rotation.y = yaw + PI / 2 * 0; car.position.set(x, y + (sr() < 0.5 ? 0 : 0.02), z); if (burnt) Wd.charCar(car); g.add(car); th = 1.8; for (let q = 0; q < 2; q++) N(pl / 2 + 0.2, 1.3, 0.05, q ? M.rust : M.roof, (q - 0.5) * pl / 2, 1.95, 0, (sr() - 0.5) * 0.12); }
            else { for (let q = 0; q < 3; q++) N(pl / 3 + 0.14, 2.0 + sr() * 0.6, 0.05, [M.rust, M.roof, M.iron, M.cars[(sr() * 3) | 0]][(sr() * 4) | 0], (q - 1) * pl / 3, 1.12, (q % 2) * 0.07, (sr() - 0.5) * 0.07); N(pl + 0.1, 0.14, 0.08, M.wood, 0, 0.75, 0.12); N(pl + 0.1, 0.14, 0.08, M.wood, 0, 1.75, 0.12); for (let q = 0; q < 4; q++) put(C(0, 0.035, 0.55, 5), M.iron, x + ux * (q - 1.5) * pl / 4, y + 2.45, z + uz * (q - 1.5) * pl / 4, (sr() - 0.5) * 0.5, 0, (sr() - 0.5) * 0.5); if (sr() < 0.35) N(pl * 0.5, 0.45, 0.012, [I.red, I.yellow, M.paintW][(sr() * 3) | 0], 0, 1.3 + sr() * 0.4, -0.05, (sr() - 0.5) * 0.7); }
          } else if (fac === 'survivors') {
            for (let q = 0; q < 6; q++) N(pl / 6 - 0.02, 1.9 + sr() * 0.45, 0.05, sr() < 0.12 ? M.cars[(sr() * 3) | 0] : M.wood, (q - 2.5) * pl / 6, 1.02, 0, (sr() - 0.5) * 0.04); for (const h of [0.45, 1.6]) N(pl, 0.12, 0.07, M.wood, 0, h, 0.07); N(0.12, 2.5, 0.12, M.wood, -pl / 2, 1.1, 0.12); if (i % 2) for (let r2 = 0; r2 < 2; r2++) for (let q = 0; q < 4 - r2; q++) { const m = put(Z.Geo.sphere(0.32, 8, 6), M.fabric, x + ux * ((q - 1.5 + r2 * 0.5) * 0.52) - uz * 0.3, y + 0.13 + r2 * 0.22, z + uz * ((q - 1.5 + r2 * 0.5) * 0.52) + ux * 0.3, 0, yaw); m.scale.set(1, 0.42, 0.62); } top = 2.1; th = 0.4;
          } else {
            const p = Z.Geo.path(); p.moveTo(-0.32, 0); p.lineTo(0.32, 0); p.lineTo(0.13, 0.32); p.lineTo(0.1, 0.9); p.lineTo(-0.1, 0.9); p.lineTo(-0.13, 0.32); p.lineTo(-0.32, 0); const e2 = Z.Geo.extrude(p, { depth: pl - 0.06, bevelEnabled: false }); e2.translate(0, 0, -(pl - 0.06) / 2); put(e2, M.concrete, x, y, z, 0, yaw + PI / 2); N(0.08, 2.7, 0.08, M.steel, -pl / 2, 1.35, 0); N(pl, 1.75, 0.015, I.chain, 0, 1.75, 0); N(pl, 0.05, 0.05, M.steel, 0, 2.62, 0); for (let q = 0; q < 5; q++) { const m = put(Z.Geo.torus(0.2, 0.012, 5, 12), M.steel, x + ux * (q - 2) * pl / 5, y + 2.82, z + uz * (q - 2) * pl / 5, 0, yaw + PI / 2 + 0.5); void m; } top = 2.8; th = 0.4;
          }
          c.addCol(Wd.makeOBB(ox + x, oz + z, pl + 0.05, th, yaw, y - 0.4, y + top, fac === 'survivors' ? 'wood' : 'metal')); n++; if (n % 4 === 0) yield;
        }
      }
    }
    Wd.mergeGroupByMat(g); g.userData.cullRadius = 30; c.statics.add(g);
  }

  // ---------------------------------------------------------------- the whole camp, once its buildings stand
  // list: [{ b, sx, sz, cx }] the buildings with their lots; cx is the middle of a lot from the crossing
  CP.site = function* (c, camp, list, sr) {
    const Wd = W(), M = Wd.M, I = IM(), fac = camp.faction, ox = c.ox, oz = c.oz, H = 4.7, F0 = 7.05, cx = list[0].cx, out = cx + H + 0.25, inn = cx - H + 0.1, has = (a, b) => list.some(q => q.sx === a && q.sz === b), n = list.length, spots = c.campSpots = [], places = c.campPlaces = [], gates = [], runs = []; let rects = [];
    // the yard's outline
    if (n === 1) { const { sx, sz } = list[0], a = sx * inn, b = sx * out, z = sz * 1.3; runs.push([a, sz * F0, a, z, null], [a, z, b, z, Math.abs(b - a) / 2], [b, z, b, sz * F0, null]); rects = [[Math.min(a, b), Math.max(a, b), Math.min(z, sz * F0), Math.max(z, sz * F0)]]; }
    else {
      const pairs = [-1, 1].filter(s => has(s, -1) && has(s, 1)), rows = [-1, 1].filter(s => has(-1, s) && has(1, s));
      if (n === 2 && pairs.length) { const s = pairs[0]; runs.push([s * inn, -F0, s * inn, F0, F0], [s * out, -F0, s * out, F0, null]); rects = [[Math.min(s * inn, s * out), Math.max(s * inn, s * out), -F0, F0]]; }
      else if (n === 2 && rows.length) { const s = rows[0], z = -s * 6.3; runs.push([-out, s * F0, -out, z, null], [-out, z, out, z, out], [out, z, out, s * F0, null], [-inn, s * 9.6, inn, s * 9.6, null]); rects = [[-out, out, Math.min(z, s * F0), Math.max(z, s * F0)]]; }
      else if (n === 2) { for (const q of list) { const a = q.sx * inn, b = q.sx * out, z = q.sz * 1.3; runs.push([a, q.sz * F0, a, z, null], [a, z, b, z, Math.abs(b - a) / 2], [b, z, b, q.sz * F0, null]); rects.push([Math.min(a, b), Math.max(a, b), Math.min(z, q.sz * F0), Math.max(z, q.sz * F0)]); } } // across the crossing from each other
      else if (n === 3) { const m = [[-1, -1], [-1, 1], [1, -1], [1, 1]].find(([a, b]) => !has(a, b)), [mx, mz] = m; runs.push([-mx * out, -F0, -mx * out, F0, null], [mx * out, -mz * F0, mx * out, mz * 6.5, null], [-inn, -mz * 9.6, inn, -mz * 9.6, inn], [-mx * inn, mz * 6.5, mx * out, mz * 6.5, inn]); rects = [[-out, out, -6.4, 6.4]]; }
      else { runs.push([-out, -F0, -out, F0, null], [out, -F0, out, F0, F0], [-inn, -9.6, inn, -9.6, inn], [-inn, 9.6, inn, 9.6, null]); rects = [[-out, out, -F0, F0]]; }
    }
    yield* walls(c, runs, fac, sr, gates); c.campGates = gates; c.campRuns = runs.length;
    for (const [a, b, p, q] of rects) for (let x = a; x < b + 4; x += 6) c.avoid.push([ox + Math.min(x + 1, b), oz + (p + q) / 2, Math.max(q - p, 6) / 2 + 1.5]);
    // the buildings: patches, roofs, rooms
    let beds = 0, patches = 0; for (const { b } of list) { const f = on(c, b); for (const h of b.breaches || []) { if (h.f > 0 && sr() < 0.3) continue; patch(f, b, h, fac, sr); patches++; yield; } if (b.roof) roof(c, f, b, fac, sr, spots); beds += yield* lived(c, f, b, fac, sr, spots); yield; f.done(12); yield; }
    c.campKit = { patches, beds, buildings: n, bridges: 0 };
    // which way is out at a gate: away from the yard
    for (const g of gates) { const mx = rects.reduce((s, q) => s + (q[0] + q[1]) / 2, 0) / rects.length + ox, mz = rects.reduce((s, q) => s + (q[2] + q[3]) / 2, 0) / rects.length + oz; g.nx = -g.uz; g.nz = g.ux; if ((g.x - mx) * g.nx + (g.z - mz) * g.nz < 0) { g.nx *= -1; g.nz *= -1; } }
    // ---------------------------------------------------------------- the yard
    const taken = [], claim = (x, z, r) => taken.push([x, z, r]), hitCol = (x, z, r) => c.cols.some(q => { const a0 = q.x0 != null ? q.x0 : q.x - q.r, a1 = q.x1 != null ? q.x1 : q.x + q.r, b0 = q.z0 != null ? q.z0 : q.z - q.r, b1 = q.z1 != null ? q.z1 : q.z + q.r; if (q.t === 'f' || q.t === 'r') return false; return x + r > a0 && x - r < a1 && z + r > b0 && z - r < b1 && q.y1 > Wd.heightAt(x, z) + 0.25; });
    for (const g of gates) for (let k = -1; k <= 4; k++) claim(g.x - g.nx * k * 0.9, g.z - g.nz * k * 0.9, 1.3); for (const { b } of list) { const d = b.doors[0], [ix, iz] = d.inside, l = Math.hypot(d.x - ix, d.z - iz) || 1; for (let k = 0; k < 4; k++) claim(d.x + (d.x - ix) / l * k * 0.9, d.z + (d.z - iz) / l * k * 0.9, 1.0); }
    const spot = (r, tries = 60) => { for (let k = 0; k < tries; k++) { const q = rects[(sr() * rects.length) | 0], x = ox + q[0] + r + 0.5 + sr() * (q[1] - q[0] - 2 * r - 1), z = oz + q[2] + r + 0.4 + sr() * (q[3] - q[2] - 2 * r - 0.8); if (taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + r) || hitCol(x, z, r)) continue; claim(x, z, r); return [x, z]; } return null; };
    const at = (x, z, yaw) => { const g = new Z.S.Group(), y = Wd.heightAt(x, z), ct = Math.cos(yaw), st = Math.sin(yaw), add = (geo, mat, a, h, b, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(a, h, b); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; }; g.position.set(x - ox, y, z - oz); g.rotation.y = yaw; return { g, y, add, box: (w, h, d, mat, a, yy, b, rx, ry, rz) => add(Wd.boxGeo(w, h, d, 0.8), mat, a, yy, b, rx, ry, rz), toW: (a, b) => [x + a * ct + b * st, z - a * st + b * ct], solid: (a, b, w, d, h, mat = 'wood', h0 = 0) => { const X = x + a * ct + b * st, Zz = z - a * st + b * ct; c.addCol(Wd.makeOBB(X, Zz, w, d, yaw, y - 0.2 + h0, y + h, mat)); }, done: (r) => { Wd.mergeGroupByMat(g); g.userData.cullRadius = r; c.statics.add(g); } }; };
    { // the fire in a cut drum, a pot over it, seats made of what there was
      const p = spot(1.9, 160) || spot(1.4, 160) || spot(1.0, 200); if (p) { const f = at(p[0], p[1], sr() * 6.28); f.add(C(0.42, 0.36, 0.5, 14, true), M.rust, 0, 0.27, 0); f.add(Z.Geo.circle(0.38, 14), M.ember, 0, 0.42, 0, -PI / 2); for (let k = 0; k < 4; k++) f.add(C(0.04, 0.05, 0.6, 6), M.burnt, 0, 0.5, 0, 1.1, k * 0.8, 0); for (const s of [-1, 1]) f.box(0.05, 1.3, 0.05, M.iron, s * 0.62, 0.65, 0); f.box(1.35, 0.05, 0.05, M.iron, 0, 1.28, 0); f.add(C(0.17, 0.13, 0.24, 12), M.iron, 0, 0.85, 0); f.box(0.02, 0.32, 0.02, M.iron, 0, 1.12, 0); f.solid(0, 0, 0.8, 0.8, 0.6, 'metal');
        for (const [a, b, k] of [[0, 1.35, 0], [0, -1.35, 0], [-1.35, 0, 1]]) { if (k) { f.add(Z.Geo.torus(0.3, 0.12, 8, 14), M.rubber, a, 0.12, b, PI / 2); f.add(Z.Geo.torus(0.3, 0.12, 8, 14), M.rubber, a, 0.34, b, PI / 2); f.solid(a, b, 0.7, 0.7, 0.46, 'rubber'); } else { f.box(1.5, 0.07, 0.34, M.wood, a, 0.44, b); for (const s of [-0.6, 0.6]) f.box(0.18, 0.42, 0.3, M.concrete, a + s, 0.21, b); f.solid(a, b, 1.5, 0.34, 0.48); } const [sx, sz] = f.toW(a * 1.75, b * 1.75); spots.push({ x: sx, z: sz, yaw: Math.atan2(p[0] - sx, p[1] - sz), fire: true }); for (const q of k ? [0] : [-0.38, 0.38]) { const [tx, tz] = f.toW(a + q, b); places.push({ k: 'seat', x: tx, z: tz, y: f.y, h: k ? 0.46 : 0.475, yaw: Math.atan2(p[0] - tx, p[1] - tz), ax: sx, az: sz }); } } { const [tx, tz] = f.toW(1.0, 0); places.push({ k: 'fire', x: tx, z: tz, y: f.y, yaw: Math.atan2(p[0] - tx, p[1] - tz) }); }
        c.emitters.push({ x: p[0], y: f.y + 0.8, z: p[1], color: new Z.M.Color(0xff8a3a), i: 2.6, d: 12, flick: 0.35, always: true }); if (c.fires) c.fires.push(new Z.M.Vector3(p[0], f.y + 0.5, p[1])); f.done(3); c.campFire = { x: p[0], z: p[1] }; }
    }
    yield;
    { // a workbench under a tarp with tools, a stripped engine
      const p = spot(1.5, 90) || spot(1.2, 90); if (p) { const f = at(p[0], p[1], sr() < 0.5 ? 0 : PI / 2); f.box(1.9, 0.07, 0.7, M.wood, 0, 0.9, 0); for (const a of [-0.85, 0.85]) for (const b of [-0.28, 0.28]) f.box(0.08, 0.88, 0.08, M.wood, a, 0.44, b); f.solid(0, 0, 1.9, 0.7, 0.94); f.box(0.5, 0.4, 0.4, M.iron, -0.5, 1.14, 0); for (let k = 0; k < 4; k++) f.add(C(0.05, 0.05, 0.12, 8), M.steel, -0.64 + k * 0.1, 1.38, 0.1); f.box(0.3, 0.2, 0.2, I.red, 0.45, 1.03, 0.1); f.box(0.3, 0.03, 0.05, M.steel, 0.2, 0.95, -0.18, 0, 0.6, 0); lantern(f, 0.8, 0.94, -0.15); const [lx, lz] = f.toW(0.55, -0.1); c.loot.push({ x: lx, z: lz, y: f.y + 0.96, tier: 1 }); f.done(3); const [sx, sz] = f.toW(0, -0.95); spots.push({ x: sx, z: sz, yaw: Math.atan2(p[0] - sx, p[1] - sz) }); places.push({ k: 'bench', x: sx, z: sz, y: f.y, yaw: Math.atan2(p[0] - sx, p[1] - sz) }); } }
    yield;
    { // water and stores: a tank on blocks, crates under a net
      const p = spot(1.1, 80); if (p) { const f = at(p[0], p[1], sr() * 6.28); f.add(C(0.62, 0.62, 1.2, 16), I.blue, 0, 1.0, 0); f.add(C(0.2, 0.2, 0.08, 12), M.iron, 0, 1.64, 0); for (const a of [-0.35, 0.35]) f.box(0.3, 0.4, 1.0, M.concrete, a, 0.2, 0); f.box(0.06, 0.06, 0.18, M.steel, 0, 0.6, -0.68); f.add(C(0.13, 0.11, 0.24, 10), M.steel, 0, 0.12, -0.85); f.solid(0, 0, 1.2, 1.2, 1.65, 'metal'); f.done(2); const [sx, sz] = f.toW(0, -1.15); places.push({ k: 'water', x: sx, z: sz, y: f.y, yaw: Math.atan2(p[0] - sx, p[1] - sz) }); }
      const q = spot(1.3, 80); if (q) { const f = at(q[0], q[1], sr() * 6.28); for (const [a, h, b, t] of [[-0.45, 0, 0, 0.1], [0.4, 0, 0.1, -0.15], [0, 0.62, 0, 0.3], [0.1, 0, 0.85, 0.05]]) f.box(0.75, 0.62, 0.62, fac === 'militia' ? I.green : M.wood, a, h + 0.31, b, 0, t, 0); f.solid(0, 0.2, 1.7, 1.3, 0.64); f.solid(0, 0, 0.7, 0.6, 1.24, 'wood', 0.6); const [lx, lz] = f.toW(0.4, 0.1); c.loot.push({ x: lx, z: lz, y: f.y + 0.65, tier: 2 }); f.done(2); } }
    for (let k = 0; k < (n > 2 ? 2 : 1); k++) { // what each side keeps in its yard
      yield;
      if (fac === 'survivors') { const p = spot(1.3, 70); if (p) { const f = at(p[0], p[1], sr() < 0.5 ? 0 : PI / 2); f.box(2.3, 0.36, 1.1, M.wood, 0, 0.18, 0); f.box(2.15, 0.03, 0.95, M.soil, 0, 0.37, 0); for (let i = 0; i < 12; i++) { f.add(Z.Geo.sphere(0.12, 6, 5), I.green, -0.9 + (i % 6) * 0.36, 0.48, i < 6 ? -0.25 : 0.25); if (i % 3 === 0) f.add(Z.Geo.sphere(0.05, 6, 5), I.red, -0.85 + (i % 6) * 0.36, 0.55, i < 6 ? -0.18 : 0.3); } f.solid(0, 0, 2.3, 1.1, 0.4); f.done(2); for (const q of [-0.5, 0.5]) { const [sx, sz] = f.toW(q, -1.0), [tx, tz] = f.toW(q, 0); places.push({ k: 'garden', x: sx, z: sz, y: f.y, yaw: Math.atan2(tx - sx, tz - sz) }); } } }
      else if (fac === 'militia') { const p = spot(1.3, 70); if (p) { const f = at(p[0], p[1], sr() < 0.5 ? 0 : PI / 2); f.box(1.8, 1.0, 0.9, I.green, 0, 0.6, 0); f.box(1.0, 0.5, 0.02, M.iron, 0.2, 0.65, -0.46); f.add(C(0.04, 0.04, 2.6), M.steel, 1.2, 1.3, 0); for (const s of [-1, 1]) { f.box(0.35, 0.28, 0.1, M.iron, 1.2 + s * 0.25, 2.6, 0); f.box(0.3, 0.22, 0.02, M.lampGlass, 1.2 + s * 0.25, 2.6, -0.06); } f.solid(0, 0, 1.8, 0.9, 1.1, 'metal'); f.solid(1.2, 0, 0.15, 0.15, 2.5, 'metal'); c.emitters.push({ x: p[0], y: f.y + 2.6, z: p[1], color: new Z.M.Color(0xe8eeff), i: 2.8, d: 18, flick: 0.02, always: true }); f.done(3); const [sx, sz] = f.toW(0.2, -0.9); places.push({ k: 'bench', x: sx, z: sz, y: f.y, yaw: Math.atan2(p[0] - sx, p[1] - sz) }); } }
      else { const p = spot(1.0, 70); if (p) { const f = at(p[0], p[1], sr() * 6.28); f.add(C(0.06, 0.08, 2.4), M.iron, 0, 1.2, 0); for (let i = 0; i < 4; i++) f.add(Z.Geo.torus(0.3, 0.1, 8, 14), M.rubber, 0, 0.12 + i * 0.2, 0, PI / 2); f.add(Z.Geo.sphere(0.13, 10, 8), M.paintW, 0, 2.45, 0); f.box(0.9, 0.06, 0.06, M.iron, 0, 2.0, 0, 0, 0, 0.1); for (const s of [-1, 1]) f.add(C(0, 0.04, 0.35, 5), M.iron, s * 0.42, 2.2, 0); f.solid(0, 0, 0.8, 0.8, 0.9, 'rubber'); f.done(2); } } }
    yield;
    if (n > 1) { const p = spot(2.7, 90); if (p) { c.addVehicle(p[0], p[1], (sr() < 0.5 ? 0 : PI) + (sr() - 0.5) * 0.3, 'drivable'); } }
    // guards inside the gate, first of all
    for (const g of gates) for (const s of [-1, 1]) spots.unshift({ x: g.x - g.nx * 1.4 + g.ux * s * 2.2, z: g.z - g.nz * 1.4 + g.uz * s * 2.2, yaw: Math.atan2(g.nx, g.nz), guard: true });
    // ---------------------------------------------------------------- a plank bridge from roof to roof where two buildings face each other
    for (const s of [-1, 1]) { const a = list.find(q => q.sx === s && q.sz < 0), b = list.find(q => q.sx === s && q.sz > 0); if (!a || !b || !a.b.roof || !b.b.roof) continue; const ya = a.b.roof.y, yb = b.b.roof.y; if (Math.abs(ya - yb) > 1.6) continue;
      const x = a.b.toW(0, 0)[0], za = a.b.toW(0, -a.b.hd)[1] - 0.1, zb = b.b.toW(0, -b.b.hd)[1] + 0.1, L = zb - za, Y0 = ya + 0.84, Y1 = yb + 0.84, g = new Z.S.Group(), an = Math.atan2(Y1 - Y0, L); g.position.set(x - ox, 0, (za + zb) / 2 - oz); const put = (geo, mat, px, py, pz, rx = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.set(rx, 0, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); };
      const yAt = (z) => Y0 + (Y1 - Y0) * (z + L / 2) / L; for (let i = 0; i < Math.floor(L / 0.34); i++) { const z = -L / 2 + 0.17 + i * 0.34; if (sr() < 0.05 && i > 2 && i < L / 0.34 - 3) continue; put(Wd.boxGeo(1.15 + sr() * 0.15, 0.05, 0.3, 0.8), M.wood, (sr() - 0.5) * 0.05, yAt(z) - 0.03, z, -an, (sr() - 0.5) * 0.03); } for (const q of [-0.45, 0.45]) put(Wd.boxGeo(0.12, 0.14, L, 0.6), M.wood, q, (Y0 + Y1) / 2 - 0.12, 0, -an); for (const q of [-0.62, 0.62]) { put(C(0.02, 0.02, L, 5), M.rubber, q, (Y0 + Y1) / 2 + 0.95, 0, PI / 2 - an); put(C(0.015, 0.015, L, 5), M.rubber, q, (Y0 + Y1) / 2 + 0.5, 0, PI / 2 - an); for (let i = 0; i <= 5; i++) { const z = -L / 2 + i * L / 5; put(C(0.025, 0.025, 1.05, 5), M.iron, q, yAt(z) + 0.48, z); } c.addCol({ t: 'b', x0: x + q - 0.04, x1: x + q + 0.04, z0: za, z1: zb, y0: Math.min(Y0, Y1) - 0.1, y1: Math.max(Y0, Y1) + 1.0, mat: 'cloth' }); }
      c.addCol({ t: 'r', x0: x - 0.6, x1: x + 0.6, z0: za - 0.25, z1: zb + 0.25, axis: 'z', dir: 1, ya: Y0, yb: Y1, mat: 'wood' }); Wd.mergeGroupByMat(g); g.userData.cullRadius = 9; c.statics.add(g);
      for (const q of [a, b]) { const f = on(c, q.b), y = q.b.roof.y - q.b.base; for (let k = 0; k < 2; k++) { const h = 0.56 - k * 0.28; f.box(1.2, h, 0.42, M.wood, 0, y + h / 2, -q.b.hd + 0.46 + k * 0.42); f.col(-0.6, 0.6, -q.b.hd + 0.25 + k * 0.42, -q.b.hd + 0.67 + k * 0.42, y, y + h); } f.done(2); }
      c.campKit.bridges++; (c.campBridges || (c.campBridges = [])).push({ a: [x, a.b.toW(0, -a.b.hd + 1.7)[1]], b: [x, b.b.toW(0, -b.b.hd + 1.7)[1]], y0: ya, y1: yb }); }
    c.loot.push({ x: list[0].b.toW(-2, 0)[0], z: list[0].b.toW(-2, 0)[1], y: list[0].b.base + 0.1, tier: 2 }); yield;
  };
})();
