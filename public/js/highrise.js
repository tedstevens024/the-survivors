// Round 11i (world generator 13): high-rise apartments downtown. A tower fills its lot: a lobby with a security desk,
// two elevator shafts (a passenger car and a freight car), a fire stair that runs from the lobby to a hut on the roof,
// two flats to a floor off a shared hallway, and a penthouse at the top. Ten to thirty floors.
// The shell (outside walls, slabs, stairs, shafts) stands complete from the start. The insides of a floor (hallway,
// partitions, furniture, what people left behind) are put in when you come within a floor of it, a room at a time.
// Some cars still run on the building's emergency power: ride them. A dead shaft's doors can be forced, and a ladder
// runs up beside them. Farther off than the streets are loaded, each tower stands on the skyline as a plain block.
(() => {
  const Z = window.Z, { clamp, lerp, lc } = Z;
  const H = (Z.High = {});
  const W = () => Z.World;
  const S = 5.3, IN = 5.1;            // half the footprint, half the inside
  const CX0 = 0.55, CX1 = 1.85;       // the hallway
  const SX0 = 3.12, SX1 = 5.0;        // the shafts: their doors face the hallway (-x)
  const SH = [[-4.95, -3.35], [-3.2, -1.6]]; // each shaft along z
  const RZ0 = -0.35, RZ1 = 4.05;      // the stair flights run between these
  const LANE = [[2.05, 3.5], [3.6, 5.05]];
  const DZ = 2.4;                     // the flats' doors sit at z = -DZ and +DZ
  const PX = -2.4;                    // the wall between a flat's two rooms
  H.towers = [];
  H.count = 0;
  H.reset = () => { H.towers.length = 0; H.count = 0; far.key = ''; };

  H.floorsAt = (cx, cz) => 10 + (W().hash(cx, cz, 0x7071) % 21);
  let mats = null;
  const HM = () => {
    if (mats) return mats;
    const T = Z.T, std = (o) => new THREE.MeshStandardMaterial(o);
    mats = {
      wall: [std({ map: T.concrete, normalMap: T.concreteN, roughness: 0.92, color: lc(0xd8cdb8) }), std({ map: T.concrete, normalMap: T.concreteN, roughness: 0.92, color: lc(0x9aa0a4) }), std({ map: T.brick, normalMap: T.brickN, roughness: 0.92, color: lc(0xc9b49c) }), std({ map: T.concrete, normalMap: T.concreteN, roughness: 0.9, color: lc(0xb08870) })],
      pane: std({ color: lc(0x1c2a36), roughness: 0.14, metalness: 0.55 }), paneLit: std({ color: lc(0x394a52), roughness: 0.2, metalness: 0.4 }),
      far: [0, 1, 2, 3].map(k => std({ map: T.tower, roughness: 0.7, color: lc([0xd8cdb8, 0x9aa0a4, 0xb07a62, 0xb08870][k]) })),
      red: new THREE.MeshBasicMaterial({ color: new Z.M.Color(3.2, 0.25, 0.15) }),
      num: new Map(),
    };
    return mats;
  };
  // a painted number: the floor, by the stairs and the elevators
  function numMat(n) {
    const m = HM().num; if (m.has(n)) return m.get(n);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = '#22303a'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#e8e2d2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 84px "Barlow Condensed", Arial, sans-serif'; g.fillText(String(n), 64, 70);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    const mt = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); m.set(n, mt); return mt;
  }

  // ================================================================ building one
  H.tower = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, X = HM(), N = H.floorsAt(c.cx, c.cz), seed = Wd.hash(c.cx, c.cz, 0x4117);
    const kit = yield* Z.Town.kit(c, x, z, theta, 2 * S, 2 * S, N, 'highrise', r);
    const { rec, base, toW, colBox, colFloor, FH } = kit, g = new Z.S.Group(), TOP = N * FH, lo = kit.lo;
    g.position.set(x - c.ox, base, z - c.oz); g.rotation.y = theta;
    const wm = X.wall[seed & 3], zAxis = Math.abs(Math.cos(theta)) > 0.5;
    const add = (geo, mat, lx, ly, lz) => { const m = new Z.S.Mesh(geo, mat); m.position.set(lx, ly, lz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const box = (x0, x1, y0, y1, z0, z1, mat, uv = 0.33) => add(Wd.boxGeo(x1 - x0, y1 - y0, z1 - z0, uv), mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const solid = (x0, x1, y0, y1, z0, z1, mat, cm = 'stone') => { colBox(x0, x1, z0, z1, y0, y1, cm); return box(x0, x1, y0, y1, z0, z1, mat); };
    c.cover.push([rec.x0 - 0.3, rec.x1 + 0.3, rec.z0 - 0.3, rec.z1 + 0.3]);
    // ------------------------------------------------ the shell: windows in columns, solid between them
    const dep = base - lo + 0.5; box(-S - 0.1, S + 0.1, -dep, -0.05, -S - 0.1, S + 0.1, M.concrete); colBox(-S - 0.1, S + 0.1, -S - 0.1, S + 0.1, -dep, 0.02, 'stone');
    const SIDES = [ // axis, position, outward, window columns
      ['x', -S, -1, [[-4.7, -2.9], [-2.1, -0.3], [0.5, 1.8]]], ['x', S, 1, [[-4.7, -2.9], [-2.1, -0.3], [0.5, 1.8], [2.6, 4.4]]],
      ['z', -S, -1, [[-4.5, -2.8], [-2.0, -0.6], [0.6, 2.0], [2.8, 4.5]]], ['z', S, 1, []],
    ];
    const put = (ax, k, o, a, b, y0, y1, t, mat, cm) => { // a slab of wall lying in the side at k, its outer face flush
      const p0 = o < 0 ? k : k - t, p1 = o < 0 ? k + t : k;
      if (ax === 'x') { if (cm) colBox(a, b, p0, p1, y0, y1, cm); return box(a, b, y0, y1, p0, p1, mat); }
      if (cm) colBox(p0, p1, a, b, y0, y1, cm); return box(p0, p1, y0, y1, a, b, mat);
    };
    const panes = []; // [ax, k, o, a, b]
    for (const [ax, k, o, cols] of SIDES) {
      const e = ax === 'x' ? S : S - 0.2; let cur = -e;
      for (const [a, b] of cols) { put(ax, k, o, cur, a, -0.05, TOP + 0.9, 0.22, wm, 'stone'); cur = b; panes.push([ax, k, o, a, b]); }
      put(ax, k, o, cur, e, -0.05, TOP + 0.9, 0.22, wm, 'stone');
      // sills and heads, one band per floor across the window columns
      if (cols.length) for (let f = 0; f <= N; f++) for (const [a, b] of cols) {
        const y = f * FH, hall = ax === 'x' && a === 0.5;
        if (f === 0) { if (!hall) put(ax, k, o, a, b, -0.05, 0.35, 0.22, M.concrete, 'stone'); continue; }
        put(ax, k, o, a, b, y - 0.55, f === N ? y + 0.9 : y + (hall ? 1.0 : 0.85), 0.2, seed & 4 ? M.concrete : wm, 'stone');
      }
      for (const [a, b] of cols) if (b - a > 1.5) { const m = (a + b) / 2; put(ax, k - o * 0.06, o, m - 0.03, m + 0.03, FH, TOP, 0.06, M.iron); }
      yield;
    }
    // string courses, corner posts, a heavier base and crown
    for (const s of [-1, 1]) for (const q of [-1, 1]) box(s * S - 0.16, s * S + 0.16, 0, TOP + 1.0, q * S - 0.16, q * S + 0.16, M.concrete);
    for (const f of [1, N, ...(seed & 8 ? Array.from({ length: Math.floor(N / 5) }, (_, i) => (i + 1) * 5) : [])]) { const y = f * FH - 0.1, d = 0.14; for (const s of [-1, 1]) { box(-S - d, S + d, y - 0.12, y + 0.12, s * (S + 0.02) - d, s * (S + 0.02) + d, M.concrete); box(s * (S + 0.02) - d, s * (S + 0.02) + d, y - 0.12, y + 0.12, -S - d, S + d, M.concrete); } }
    // balconies up one or two window columns
    const balc = (seed >> 5) % 3, bcols = balc === 0 ? [] : balc === 1 ? [panes.find(p => p[0] === 'z' && p[3] === -4.5)] : [panes[1], panes.find(p => p[0] === 'z' && p[3] === 2.8)];
    for (const [ax, k, o, a, b] of bcols) for (let f = 2; f < N; f++) {
      const y = f * FH, q0 = o < 0 ? k - 0.75 : k, q1 = o < 0 ? k : k + 0.75, qo = o < 0 ? q0 : q1;
      const B = (p0, p1, y0, y1, d0, d1, mt) => ax === 'x' ? box(p0, p1, y0, y1, d0, d1, mt) : box(d0, d1, y0, y1, p0, p1, mt);
      B(a - 0.2, b + 0.2, y - 0.1, y + 0.02, q0, q1, M.concrete); B(a - 0.2, b + 0.2, y + 0.92, y + 0.98, qo - 0.03, qo + 0.03, M.iron); for (let p = a - 0.2; p <= b + 0.21; p += (b - a + 0.4) / 6) B(p - 0.015, p + 0.015, y, y + 0.92, qo - 0.015, qo + 0.015, M.iron);
    }
    yield;
    // the front: glass doors into the lobby (one leaf gone), a canopy, the building's number
    const DX = 1.15; // both street doors stand at the hallway's ends
    for (const o of [-1, 1]) { const zf = o * (S - 0.1); solid(DX - 0.65, DX - 0.05, 0.05, 2.3, zf - 0.03, zf + 0.03, M.glass, 'glass'); box(DX - 0.65, DX + 0.65, 2.3, 2.42, zf - 0.06, zf + 0.06, M.iron); box(DX - 0.07, DX - 0.03, 0.05, 2.3, zf - 0.05, zf + 0.05, M.steel); box(DX - 0.65, DX + 0.65, 2.42, FH - 0.55, zf - 0.02, zf + 0.02, M.glass); }
    box(DX - 1.5, DX + 1.5, 2.65, 2.85, -S - 1.6, -S, M.concrete); for (const s of [-1, 1]) { box(DX + s * 1.35 - 0.06, DX + s * 1.35 + 0.06, -dep, 2.65, -S - 1.5, -S - 1.38, M.steel); colBox(DX + s * 1.35 - 0.07, DX + s * 1.35 + 0.07, -S - 1.52, -S - 1.36, -dep, 2.65, 'metal'); }
    kit.doorSteps(DX, -1, 1.5, S); kit.doorSteps(DX, 1, 1.5, S);
    for (const o of [-1, 1]) { const [dx, dz] = toW(DX, o * (S + 1.2)); rec.doors.push({ x: dx, z: dz, inside: toW(DX, o * (S - 1.2)) }); }
    // ground floor glass (the shop-window kind)
    for (const [ax, k, o, a, b] of panes) if (!(ax === 'x' && a === 0.5)) put(ax, k - o * 0.08, o, a, b, 0.35, FH - 0.55, 0.03, M.glass, 'glass');
    // ------------------------------------------------ slabs, with the holes for the flights and the shafts
    for (let f = 0; f <= N; f++) {
      const y = f * FH + 0.06, mt = f === 0 ? M.terrazzo : f === N ? M.concrete : M.floor, pit = f === 0 ? 0 : 1;
      const P = f === 0 ? [[-S + 0.2, S - 0.2, SH[1][1] + 0.05, S - 0.2], [-S + 0.2, SX0 - 0.1, -S + 0.2, SH[1][1] + 0.05]]
        : f === N ? [[-S + 0.2, 1.95, -S + 0.2, S - 0.2], [1.95, S - 0.2, -S + 0.2, RZ0], [1.95, S - 0.2, RZ1, S - 0.2], [1.95, S - 0.2, RZ0, RZ1, 1]]
          : [[-S + 0.2, SX0 - 0.1, -S + 0.2, RZ0], [SX0 - 0.1, S - 0.2, SH[1][1] + 0.05, RZ0], [-S + 0.2, 1.95, RZ0, RZ1], [-S + 0.2, S - 0.2, RZ1, S - 0.2]];
      for (const [x0, x1, z0, z1, lane] of P) {
        let a = x0, b = x1; if (lane) { const l = LANE[(N - 1) & 1], other = LANE[N & 1]; a = Math.min(other[0], other[1]) - 0.1; b = other[1] + 0.1; void l; } // the roof has only the last flight's hole
        colFloor(a, b, z0, z1, y); box(a, b, y - 0.05, y, z0, z1, mt, 0.5); if (pit) box(a, b, y - 0.24, y - 0.05, z0, z1, M.concrete, 0.3);
      }
      if ((f & 7) === 7) yield;
    }
    // ------------------------------------------------ the stair: flights turn back on themselves between two lanes
    solid(3.51, 3.59, 0.06, TOP, RZ0, RZ1, M.concrete); // the fin wall between the lanes
    solid(1.95, 2.05, 0.06, TOP, RZ0, RZ1, M.concrete); solid(1.95, S - 0.2, 0.06, TOP, SH[1][1] - 0.05, SH[1][1] + 0.05, M.concrete);
    const rail = M.iron;
    for (let f = 0; f < N; f++) {
      const even = f % 2 === 0, [l0, l1] = LANE[f & 1], y = f * FH, steps = 16, len = RZ1 - RZ0;
      for (let s = 0; s < steps; s++) { const top = y + 0.06 + (s + 1) / steps * FH, zz = even ? RZ0 + (s + 0.5) * len / steps : RZ1 - (s + 0.5) * len / steps; box(l0, l1, top - FH / steps - 0.12, top, zz - len / steps / 2, zz + len / steps / 2 + 0.01, M.concrete, 0.6); }
      for (const w of [l0 + 0.06, l1 - 0.06]) { const rl = add(Wd.boxGeo(0.04, 0.05, Math.hypot(FH, len), 1), rail, w, y + FH / 2 + 0.95, (RZ0 + RZ1) / 2); rl.rotation.x = -Math.atan2(FH, len) * (even ? 1 : -1); }
      const [lx, lz] = toW((l0 + l1) / 2, even ? RZ0 : RZ1), [hx, hz] = toW((l0 + l1) / 2, even ? RZ1 : RZ0), [ax, az] = toW(l0, RZ0), [bx, bz] = toW(l1, RZ1);
      const axis = Math.abs(hx - lx) > Math.abs(hz - lz) ? 'x' : 'z', dir = (axis === 'x' ? hx - lx : hz - lz) > 0 ? 1 : -1;
      c.addCol({ t: 'r', x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), axis, dir, ya: base + y + 0.06, yb: base + y + FH + 0.06 });
      // a doorway onto the hallway at the end the stairs meet this floor; the other end is walled up
      const open = even ? [SH[1][1] + 0.05, RZ0] : [RZ1, S - 0.2], shut = even ? [RZ1, S - 0.2] : [SH[1][1] + 0.05, RZ0], y1 = y + FH;
      solid(1.95, 2.05, y + 0.06, y1, shut[0], shut[1], M.concrete); box(1.95, 2.05, y + 2.2, y1, open[0], open[1], M.concrete);
      const nm = new Z.S.Mesh(Z.Geo.plane(0.34, 0.34), numMat(f === 0 ? 'L' : f + 1)); nm.position.set(1.94, y + 1.75, even ? open[1] + 0.35 : open[0] - 0.35); nm.rotation.y = -Math.PI / 2; g.add(nm);
      if ((f & 3) === 3) yield;
    }
    // ------------------------------------------------ the shafts: concrete all round, a doorway on every floor
    const PIT = -1.1, low = Math.min(-0.3, 0), doorW = 0.5;
    solid(SX0 - 0.1, S - 0.2, low, TOP + 1.9, SH[0][1] + 0.0, SH[1][0], M.concrete); // between the two
    const shafts = SH.map(([z0, z1], i) => {
      const zc = (z0 + z1) / 2;
      for (const [a, b] of [[z0 - (i ? 0 : 0.15), zc - doorW], [zc + doorW, z1 + (i ? 0.1 : 0)]]) solid(SX0 - 0.1, SX0, 0.06, TOP, a, b, i ? M.steel : M.metro);
      for (let f = 0; f < N; f++) box(SX0 - 0.1, SX0, f * FH + 2.15, (f + 1) * FH + 0.05, zc - doorW, zc + doorW, i ? M.steel : M.metro);
      colFloor(SX0, SX1, z0, z1, 0.0); // the bottom
      box(SX0, SX1, -0.04, 0.0, z0, z1, M.concrete);
      // rails, a cable, a ladder by the doors
      for (const e of [z0 + 0.06, z1 - 0.06]) box(SX1 - 0.3, SX1 - 0.24, 0, TOP + 1, e - 0.03, e + 0.03, M.steel);
      const lzz = i ? z1 - 0.07 : z0 + 0.07, ln = i ? -1 : 1;
      for (const s of [-1, 1]) box(SX0 + 0.42 + s * 0.2 - 0.02, SX0 + 0.42 + s * 0.2 + 0.02, 0, TOP, lzz - 0.02, lzz + 0.02, M.iron);
      for (let y = 0.3; y < TOP; y += 0.6) box(SX0 + 0.22, SX0 + 0.62, y - 0.015, y + 0.015, lzz - 0.015, lzz + 0.015, M.iron);
      const [wx, wz] = toW(SX0 + 0.42, lzz), [nx, nz] = [toW(SX0 + 0.42, lzz + ln)[0] - wx, toW(SX0 + 0.42, lzz + ln)[1] - wz];
      (c.ladders || (c.ladders = [])).push({ x: wx, z: wz, nx, nz, y0: base, y1: base + TOP - 0.9, shaft: true });
      return { i, z0, z1, zc };
    });
    yield;
    // ------------------------------------------------ the roof: a parapet comes with the shell; a hut over the stair and
    // the lift motors, tanks, vents, a mast with its lamp
    {
      const y = TOP + 0.06, hx = 1.95, hy = 2.5, odd = (N - 1) & 1, arr = odd ? [SH[1][1] + 0.05, RZ0] : [RZ1, S - 0.2];
      solid(hx, S, y, y + hy, SH[0][0] - 0.15, SH[1][1] + 0.05, wm); // the motor room (shut)
      solid(S - 0.2, S, y, y + hy, SH[1][1] + 0.05, S, wm); solid(hx, S, y, y + hy, S - 0.2, S, wm);
      const dz0 = arr[0] + 0.02, dz1 = arr[1] - 0.02; if (dz0 > SH[1][1] + 0.1) solid(hx, hx + 0.1, y, y + hy, SH[1][1] + 0.05, dz0, wm); if (dz1 < S - 0.25) solid(hx, hx + 0.1, y, y + hy, dz1, S, wm);
      box(hx, hx + 0.1, y + 2.15, y + hy, dz0, dz1, wm); box(hx - 0.15, S + 0.05, y + hy, y + hy + 0.14, SH[0][0] - 0.25, S + 0.05, M.concrete); colBox(hx - 0.15, S + 0.05, SH[0][0] - 0.25, S + 0.05, y + hy, y + hy + 0.14, 'stone');
      const door = box(hx - 0.95, hx - 0.05, y, y + 2.1, odd ? dz1 + 0.02 : dz0 - 0.08, odd ? dz1 + 0.08 : dz0 - 0.02, M.steel); void door;
      const tx = -3.3, tz = 3.2; add(Z.Geo.cylinder(1.15, 1.15, 2.1, 16), M.wood, tx, y + 2.5, tz); add(Z.Geo.cone(1.25, 0.8, 16), M.roof, tx, y + 3.95, tz); for (const a of [-0.75, 0.75]) for (const b of [-0.75, 0.75]) box(tx + a - 0.06, tx + a + 0.06, y, y + 1.5, tz + b - 0.06, tz + b + 0.06, M.iron); kit.colCirc(tx, tz, 1.15, y + 1.4, y + 4.3, 'wood');
      for (const [ax, az] of [[-3.6, -3.4], [-0.9, -3.2], [-0.8, 0.4]]) { solid(ax - 0.75, ax + 0.75, y + 0.15, y + 1.05, az - 0.5, az + 0.5, M.steel, 'metal'); for (const q of [-0.55, 0.55]) box(ax + q - 0.05, ax + q + 0.05, y, y + 0.16, az - 0.48, az + 0.48, M.iron); add(Z.Geo.cylinder(0.34, 0.34, 0.08, 14), M.iron, ax, y + 1.09, az); }
      const my = y + hy + 0.1; box(4.0 - 0.06, 4.0 + 0.06, my, my + 6, -3.2 - 0.06, -3.2 + 0.06, M.iron); for (const q of [1.6, 3.2, 4.6]) box(4.0 - 0.7, 4.0 + 0.7, my + q, my + q + 0.04, -3.22, -3.18, M.iron);
      const lamp = new Z.S.Mesh(Z.Geo.sphere(0.12, 10, 8), X.red); lamp.position.set(4.0, my + 6.1, -3.2); g.add(lamp);
      kit.lootAt(-1.6, 3.8, y, 2); kit.lootAt(-4.3, -1.0, y, 1);
    }
    // ------------------------------------------------ colliders for the inside walls: the same on every floor, so each is
    // one tall box; the walls themselves are drawn with the floor
    { const y0 = FH + 0.06, y1 = (N - 1) * FH;
      for (const [a, b] of [[-IN, -DZ - 0.5], [-DZ + 0.5, DZ - 0.5], [DZ + 0.5, IN]]) colBox(CX0 - 0.12, CX0, a, b, y0, y1, 'wood');
      colBox(-IN, CX0 - 0.1, -0.06, 0.06, y0, y1, 'wood');
      for (const [a, b] of [[-IN, -1.5], [-0.6, 0.6], [1.5, IN]]) colBox(PX - 0.06, PX + 0.06, a, b, y0, y1, 'wood'); }
    lobby(kit, box, solid, add, M, FH, r, c, toW, base);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    Wd.mergeGroupByMat(g); g.userData.cullRadius = Math.hypot(S * 1.5, TOP / 2 + 6) + TOP / 2; c.statics.add(g);
    yield;
    // ------------------------------------------------ the way through, for whoever is after you
    const sys = { name: 'tower', nodes: [], links: [], ent: [], c, R: new Map() };
    const nd = (lx, y, lz, ent) => { const [wx, wz] = toW(lx, lz); sys.nodes.push([wx, base + y, wz]); if (ent) sys.ent.push(sys.nodes.length - 1); return sys.nodes.length - 1; };
    const lk = (...a) => { for (let i = 1; i < a.length; i++) sys.links.push([a[i - 1], a[i]]); };
    lk(nd(DX, 0.06, -S - 1.2, true), nd(DX, 0.06, -S + 1.3)); lk(nd(DX, 0.06, S + 1.2, true), nd(DX, 0.06, S - 1.3));
    let last = -1; const e0 = 1, e1 = 3, mid = (l) => (l[0] + l[1]) / 2;
    for (let f = 0; f <= N; f++) {
      const y = f * FH + 0.06, even = f % 2 === 0, ez = even ? (SH[1][1] + 0.05 + RZ0) / 2 : (RZ1 + S - 0.2) / 2, up = LANE[f & 1], dn = LANE[(f + 1) & 1];
      const D = f > 0 ? nd(mid(dn), y, ez) : -1, U0 = f < N ? nd(mid(up), y, ez) : -1, A = nd(f === N ? 1.2 : 1.2, y, ez);
      if (D >= 0) { lk(last, D); }
      if (D >= 0 && U0 >= 0) lk(D, U0);
      lk(mid(LANE[0]) === mid(dn) && D >= 0 ? D : U0 >= 0 && f & 1 ? D : U0 >= 0 ? U0 : D, A);
      if (f < N) {
        const c1 = nd(1.2, y, -DZ), c2 = nd(1.2, y, DZ); lk(c1, A); lk(c2, A); lk(c1, c2);
        if (f === 0) { lk(e0, c1); lk(e1, c2); }
        else for (const s of [-1, 1]) { const a = nd(-0.4, y, s * DZ), b = nd(-1.7, y, s * 1.05), d = nd(-3.2, y, s * 1.05); lk(s < 0 ? c1 : c2, a, b); if (f < N - 1) lk(b, d); }
      }
      last = U0;
    }
    // ------------------------------------------------ the record
    Object.assign(rec, { floors: N, FH, use: 'highrise', zone: 'bigcity', tower: true });
    const t = { c, rec, kit, x, z, theta, base, FH, N, TOP, toW, toL: rec.toL, sys, live: [], panes, wm, seed, g: null, jobs: [], woke: new Set(), cols: c.cols, zAxis };
    c.tower = t; sys.at = (px, pz, py) => px > rec.x0 && px < rec.x1 && pz > rec.z0 && pz < rec.z1 && py > base - 0.6 && py < base + TOP + 3.4;
    t.shafts = shafts;
    // what sits in drawers and on tables up here, decided now so it is the same each time you come back
    return Object.assign(rec, { kind: 'highrise', decks: [] });
  };

  // the lobby: desk, monitors, letter boxes, a sofa, dead plants
  function lobby(kit, box, solid, add, M, FH, r, c, toW, base) {
    const y = 0.06, fm = kit.FM();
    solid(-2.6, -0.4, y, y + 1.05, -1.3, -0.75, M.wood, 'wood'); box(-2.7, -0.3, y + 1.05, y + 1.1, -1.4, -0.7, M.metro); solid(-2.6, -2.1, y, y + 0.75, -0.75, 0.4, M.wood, 'wood');
    for (const px of [-1.9, -1.3, -0.8]) { box(px - 0.2, px + 0.2, y + 1.18, y + 1.46, -0.98, -0.95, fm.black); box(px - 0.03, px + 0.03, y + 1.1, y + 1.2, -0.97, -0.93, M.iron); }
    box(-1.5, -1.05, y, y + 0.5, -0.3, 0.15, M.rubber); box(-1.5, -1.05, y + 0.5, y + 1.05, 0.1, 0.17, M.rubber);
    // letter boxes along the back of the lobby
    solid(-4.6, -1.2, y + 0.5, y + 1.7, 4.8, 5.05, M.steel, 'metal'); for (let k = 0; k < 11; k++) for (let j = 0; j < 4; j++) { const px = -4.45 + k * 0.3, py = y + 0.58 + j * 0.28; if (r() < 0.16) { const d = box(px, px + 0.26, py, py + 0.24, 4.58, 4.79, M.iron); void d; } else box(px, px + 0.26, py, py + 0.24, 4.785, 4.8, M.iron); }
    for (const [sx, sz] of [[-4.4, 2.2], [-4.4, -3.2]]) { solid(sx - 0.42, sx + 0.42, y, y + 0.42, sz - 1.0, sz + 1.0, M.fabric, 'wood'); solid(sx - 0.45, sx - 0.25, y + 0.42, y + 0.9, sz - 1.0, sz + 1.0, M.fabric, 'wood'); }
    solid(-3.3, -2.6, y, y + 0.42, 1.8, 2.7, M.wood, 'wood');
    for (const [px, pz] of [[-4.7, 0.2], [0.0, 4.6], [-0.2, -4.6]]) { add(Z.Geo.cylinder(0.26, 0.2, 0.5, 12), M.concrete, px, y + 0.25, pz); add(Z.Geo.sphere(0.34, 8, 6), fm.leaf, px, y + 0.85, pz); kit.colCirc(px, pz, 0.26, y, y + 0.6, 'stone'); }
    for (const [px, pz] of [[-2.6, 2.9], [-2.6, -2.9]]) { solid(px - 0.2, px + 0.2, y, FH - 0.2, pz - 0.2, pz + 0.2, M.concrete); }
    for (const [px, pz, d] of [[-2.0, -2.2, 0], [-2.0, 2.6, 1], [1.2, 0.2, 0]]) { box(px - 0.6, px + 0.6, FH - 0.3, FH - 0.24, pz - 0.12, pz + 0.12, d ? M.lampOff : M.lampGlass); if (!d) { const [wx, wz] = toW(px, pz); c.emitters.push({ x: wx, y: base + FH - 0.5, z: wz, color: new Z.M.Color(0xfff0d8), i: 2.2, d: 11, flick: 0.12, always: true }); } }
    kit.lootAt(-1.5, -1.02, y + 1.06, 1); kit.lootAt(-3.0, 2.2, y + 0.44, 0);
    // turned over by whoever left last
    box(-3.4, -2.9, y, y + 0.06, -4.4, -3.7, M.carpet);
  }

  // ================================================================ once the streets round it are up
  // the moving and growing parts: panes for floors you are not on, landing doors, the two cars
  function start(t) {
    const Wd = W(), M = Wd.M, X = HM(), { c, FH, N, base } = t, g = (t.g = new Z.S.Group());
    g.position.set(t.x - c.ox, base, t.z - c.oz); g.rotation.y = t.theta; c.group.add(g);
    // dark panes seen from outside, a floor at a time, left out where a floor is furnished
    const pg = new Z.S.Group();
    for (const [ax, k, o, a, b] of t.panes) { const m = new Z.S.Mesh(Wd.boxGeo(ax === 'x' ? b - a : 0.03, FH - 0.55 - 0.85, ax === 'x' ? 0.03 : b - a, 1), X.pane); m.position.set(ax === 'x' ? (a + b) / 2 : k - o * 0.1, 0.85 + (FH - 1.4) / 2, ax === 'x' ? k - o * 0.1 : (a + b) / 2); pg.add(m); }
    Wd.mergeGroupByMat(pg);
    const one = pg.children.find(q => q.isMesh); t.pane = new Z.S.InstancedMesh(one.geometry, X.pane, N); t.pane.frustumCulled = false; t.pane.castShadow = false; g.add(t.pane); c.dispose.push(one.geometry);
    setPanes(t);
    // landing doors: two leaves to a shaft on every floor
    const leaf = Wd.boxGeo(0.05, 2.09, 0.5, 1); t.leaf = [0, 1].map(i => { const m = new Z.S.InstancedMesh(leaf, i ? M.steel : M.iron, 2 * N); m.frustumCulled = false; m.castShadow = false; g.add(m); return m; });
    t.cars = t.shafts.map((s, i) => {
      const rs = Z.rng((t.seed ^ (i * 7793 + 11)) | 0), power = rs() < (i ? 0.35 : 0.65), st = power ? (rs() < 0.6 ? 0 : (rs() * N) | 0) : (rs() * N) | 0;
      const car = { t, i, s, power, y: st * FH, floor: st, to: st, vy: 0, open: 0, wantOpen: 0, forced: new Set(), doors: [], stayT: 0, hum: 0 };
      // the car
      const cg = (car.g = new Z.S.Group()), h = 2.2, x0 = SX0 + 0.12, x1 = SX1 - 0.12, z0 = s.z0 + 0.1, z1 = s.z1 - 0.1;
      const B = (a, b, p, q, u, v, mat) => { const m = new Z.S.Mesh(Wd.boxGeo(b - a, q - p, v - u, 0.8), mat); m.position.set((a + b) / 2, (p + q) / 2, (u + v) / 2); m.receiveShadow = true; cg.add(m); };
      B(x0 - 0.1, x1, 0.0, 0.05, z0, z1, i ? M.steel : M.carpet); B(x0, x1, h, h + 0.08, z0, z1, M.steel); B(x1 - 0.03, x1, 0.05, h, z0, z1, i ? M.steel : M.wood); for (const e of [z0, z1 - 0.03]) B(x0, x1, 0.05, h, e, e + 0.03, i ? M.steel : M.wood);
      B(x1 - 0.1, x1 - 0.06, 0.9, 0.95, z0 + 0.1, z1 - 0.1, M.steel); B(x0 + 0.05, x0 + 0.09, 1.0, 1.5, z1 - 0.06, z1 - 0.03, M.iron); B((x0 + x1) / 2 - 0.4, (x0 + x1) / 2 + 0.4, h - 0.03, h - 0.005, (z0 + z1) / 2 - 0.12, (z0 + z1) / 2 + 0.12, power ? M.lampGlass : M.lampOff);
      Wd.mergeGroupByMat(cg); g.add(cg);
      const [ax, az] = t.toW(x0 - 0.12, z0), [bx, bz] = t.toW(x1, z1);
      const bb = { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
      car.bb = bb; car.floorCol = c.addCol({ t: 'f', ...bb, y: base + car.y + 0.06, mat: 'metal' }); car.roofCol = c.addCol({ t: 'f', ...bb, y: base + car.y + h + 0.14, mat: 'metal' });
      // every landing's doorway is shut by its own collider
      const [px, pz] = t.toW(SX0 - 0.1, s.zc - 0.5), [qx, qz] = t.toW(SX0, s.zc + 0.5);
      for (let f = 0; f < N; f++) car.doors.push(c.addCol({ t: 'b', x0: Math.min(px, qx), x1: Math.max(px, qx), z0: Math.min(pz, qz), z1: Math.max(pz, qz), y0: base + f * FH, y1: base + (f + 1) * FH, mat: 'metal' }));
      if (power) { const [lx, lz] = t.toW((x0 + x1) / 2, (z0 + z1) / 2); car.em = { x: lx, y: base + car.y + 2.0, z: lz, color: new Z.M.Color(0xfff2dc), i: 1.5, d: 5, flick: 0.1, always: true }; c.emitters.push(car.em); Wd.emitters.push(car.em); }
      if (power && rs() < 0.5) { car.wantOpen = 1; car.stayT = 1e9; car.open = 1; } // left standing open
      setDoors(car); return car;
    });
  }
  const _m = new Z.M.Matrix4(), _o = new Z.S.Object3D();
  function setPanes(t) { let n = 0; for (let f = 1; f < t.N; f++) { if (t.live[f]) continue; _m.makeTranslation(0, f * t.FH, 0); t.pane.setMatrixAt(n++, _m); } t.pane.count = n; t.pane.instanceMatrix.needsUpdate = true; }
  function setDoors(car) {
    const { t, i, s } = car, im = t.leaf[i];
    for (let f = 0; f < t.N; f++) {
      const k = car.forced.has(f) ? 0.8 : f === car.floor && Math.abs(car.y - f * t.FH) < 0.05 ? car.open : 0;
      for (const q of [-1, 1]) { _o.position.set(SX0 - 0.05, f * t.FH + 0.06 + 1.05, s.zc + q * (0.25 + 0.44 * k)); _o.updateMatrix(); im.setMatrixAt(f * 2 + (q > 0 ? 1 : 0), _o.matrix); }
      car.doors[f].off = k > 0.7;
    }
    im.instanceMatrix.needsUpdate = true;
  }
  const say = (car) => { const [x, z] = car.t.toW(SX0 - 0.6, car.s.zc); return { x, y: car.t.base + car.y + 1, z }; };
  function noise(car, r, k) { const p = say(car); Z.Zombies && Z.Zombies.notifySound && Z.Zombies.notifySound(new Z.M.Vector3(p.x, p.y, p.z), r, k, 'machine'); }
  function sound(name, car) { const A = Z.Audio; if (!A) return; const p = say(car), v = new Z.M.Vector3(p.x, p.y, p.z); try { if (name === 'ding' && A.ding) A.ding(v); else if (name === 'door' && A.gate) A.gate(v); else if (A.step) A.step('metal', true, v, 0); } catch (e) { /* a sound never stops an elevator */ } }
  H.go = (car, f) => { if (!car.power) return false; car.to = clamp(f, 0, car.t.N - 1); car.wantOpen = 0; car.stayT = 0; if (car.to === car.floor && Math.abs(car.y - car.floor * car.t.FH) < 0.05) { car.wantOpen = 1; car.stayT = 7; } return true; };
  function moveCar(car, dt, P, near) {
    if (!car.power) return;
    const { t } = car, FH = t.FH, ty = car.to * FH, was = car.open, y0 = car.y;
    const at = Math.abs(car.y - ty) < 1e-6;
    if (car.stayT > 0 && car.stayT < 1e8) { car.stayT -= dt; if (car.stayT <= 0) car.wantOpen = 0; }
    const want = at ? car.wantOpen : 0;
    // someone standing in the doorway holds the doors
    const [dx, dz] = t.toL(P.pos.x, P.pos.z), inWay = Math.abs(dx - (SX0 - 0.05)) < 0.4 && Math.abs(dz - car.s.zc) < 0.6 && Math.abs(P.pos.y - t.base - car.y) < 1;
    if (!(want < car.open && inWay)) car.open = clamp(car.open + (want > car.open ? 1 : -1) * dt / 0.9 * (Math.abs(want - car.open) > 0.001 ? 1 : 0), 0, 1);
    if (Math.abs(want - car.open) < 0.02) car.open = want;
    if (!at && car.open <= 0.001) {
      const d = ty - car.y, top = 2.6, brake = Math.sqrt(Math.max(0, 2 * 1.4 * Math.abs(d))), v = Math.min(top, brake + 0.05) * Math.sign(d);
      car.vy = Z.damp(car.vy, v, 4, dt); const st = car.vy * dt; if (Math.abs(st) >= Math.abs(d) - 0.003) { car.y = ty; car.vy = 0; car.floor = car.to; car.wantOpen = 1; car.stayT = 7; sound('ding', car); if (near) noise(car, 14, 0.4); } else car.y += st;
      car.hum -= dt; if (car.hum <= 0) { car.hum = 1.6; noise(car, 11, 0.25); sound('hum', car); }
    } else if (!at) car.vy = 0;
    if (car.y !== y0 || car.open !== was) {
      if (car.y !== y0) { car.floorCol.y = t.base + car.y + 0.06; car.roofCol.y = t.base + car.y + 2.34; car.g.position.y = car.y; if (car.em) car.em.y = t.base + car.y + 2.0; car.floor = Math.round(car.y / FH);
        // carry whoever rides; and nobody is crushed: a car stops above a head
        const inB = (p) => p.x > car.bb.x0 && p.x < car.bb.x1 && p.z > car.bb.z0 && p.z < car.bb.z1;
        if (inB(P.pos) && Math.abs(P.pos.y - (t.base + y0 + 0.06)) < 0.6) P.pos.y = t.base + car.y + 0.06 + Math.max(0, P.pos.y - (t.base + y0 + 0.06));
        else if (inB(P.pos) && car.vy < 0 && P.pos.y < t.base + car.y && P.pos.y > t.base + car.y - 2.2) { car.y = y0; car.vy = 0; car.to = Math.min(t.N - 1, Math.ceil(y0 / FH)); car.floorCol.y = t.base + y0 + 0.06; car.roofCol.y = t.base + y0 + 2.34; car.g.position.y = y0; }
        else if (inB(P.pos) && car.vy > 0 && Math.abs(P.pos.y - (t.base + y0 + 2.34)) < 0.6) P.pos.y = t.base + car.y + 2.34; }
      if (was < 0.02 && car.open > 0 && near) sound('door', car);
      setDoors(car);
    }
  }
  // prompts: call a car, choose a floor by looking up or down, force a dead one's doors
  H.nearestInteract = (P) => {
    if (!H.count) return null;
    for (const t of H.towers) {
      if (!t.cars || !t.sys.at(P.pos.x, P.pos.z, P.pos.y)) continue;
      const [lx, lz] = t.toL(P.pos.x, P.pos.z), ly = P.pos.y - t.base, f = Math.round((ly - 0.06) / t.FH);
      if (Math.abs(ly - 0.06 - f * t.FH) > 0.5 && !(lx > SX0)) return null;
      for (const car of t.cars) {
        if (lz < car.s.z0 - 0.35 || lz > car.s.z1 + 0.35) continue;
        if (lx > SX0 - 0.02 && Math.abs(ly - car.y) < 0.6) { // riding
          if (!car.power || Math.abs(car.vy) > 0.05) return null;
          const k = clamp((P.pitch + 0.75) / 1.5, 0, 1), to = Math.round(k * (t.N - 1));
          return { high: car, to, kind: 'ride', text: to === car.floor ? `Floor ${name(t, to)}. Look up or down to choose another` : `Hold F for floor ${name(t, to)} of ${t.N} (look up or down to choose)`, hold: to === car.floor ? 99 : 0.5, key: 'lift:' + car.i + ':' + to };
        }
        if (lx > SX0 - 1.5 && lx < SX0 - 0.05 && f >= 0 && f < t.N) {
          if (car.forced.has(f)) return null;
          const here = car.floor === f && Math.abs(car.y - f * t.FH) < 0.05;
          if (car.power) { if (here && car.open > 0.7) return null; return { high: car, to: f, kind: 'call', text: car.to === f && !here ? 'The elevator is on its way' : `Hold F to call the ${car.i ? 'freight ' : ''}elevator`, hold: car.to === f && !here ? 99 : 0.4, key: 'call:' + car.i + ':' + f }; }
          return { high: car, to: f, kind: 'force', text: `Hold F to force the ${car.i ? 'freight ' : ''}elevator doors (no power)`, hold: 2.4, key: 'force:' + car.i + ':' + f };
        }
      }
    }
    return null;
  };
  const name = (t, f) => (f === 0 ? 'L' : f === t.N - 1 ? (f + 1) + ', the penthouse' : String(f + 1));
  H.interact = (h, G) => {
    const car = h.high;
    if (h.kind === 'ride' || h.kind === 'call') { H.go(car, h.to); sound('ding', car); return; }
    if (h.kind === 'force') { car.forced.add(h.to); setDoors(car); sound('door', car); noise(car, 24, 0.7); const here = Math.abs(car.y - h.to * car.t.FH) < 0.3; G.msg && G.msg(here ? 'The car is here, dead' : 'An open shaft. There is a ladder just inside'); }
  };

  // ================================================================ the insides of a floor
  function furnishFloor(t, f) {
    const Wd = W(), M = Wd.M, { kit, FH, N, c } = t, y = f * FH + 0.06, top = f === N - 1, grp = new Z.S.Group(), C = kit.capture();
    grp.position.copy(t.g.position); grp.rotation.y = t.theta; c.group.add(grp);
    const jobs = [], rs = Z.rng((t.seed ^ (f * 0x9e37) ^ 0x5bd1) | 0), pm = M.plaster[(rs() * 3) | 0], FM = kit.FM();
    const wg = new Z.S.Group(); grp.add(wg);
    const box = (x0, x1, y0, y1, z0, z1, mat, uv = 0.5) => { const m = new Z.S.Mesh(Wd.boxGeo(x1 - x0, y1 - y0, z1 - z0, uv), mat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = false; m.receiveShadow = true; wg.add(m); return m; };
    const y1 = y + FH - 0.3, dh = y + 2.1;
    jobs.push(() => {
      // clear glass in place of the dark panes, plaster over the inside of the outer walls
      for (const [ax, k, o, a, b] of t.panes) { const broken = rs() < 0.14, k2 = k - o * 0.1; if (broken) continue; if (ax === 'x') box(a, b, y + 0.8, y1 - 0.25, k2 - 0.012, k2 + 0.012, M.glass); else box(k2 - 0.012, k2 + 0.012, y + 0.8, y1 - 0.25, a, b, M.glass); }
      for (const [ax, k, o, a0, b0] of [['x', -S, -1, -IN, 1.85], ['x', S, 1, -IN, 1.9], ['z', -S, -1, -IN, IN]]) {
        const cols = t.panes.filter(p => p[0] === ax && p[1] === k).map(p => [p[3], p[4]]).filter(p => p[0] < b0); let cur = a0; const q0 = o < 0 ? k + 0.22 : k - 0.25, q1 = o < 0 ? k + 0.25 : k - 0.22;
        const P = (a, b, h0, h1) => { if (b - a > 0.02 && h1 - h0 > 0.02) ax === 'x' ? box(a, b, h0, h1, q0, q1, pm) : box(q0, q1, h0, h1, a, b, pm); };
        for (const [a, b] of cols) { P(cur, a, y, y1); P(a, Math.min(b, b0), y, y + 0.78); cur = b; } P(cur, b0, y, y1);
      }
      if (top) { box(CX0 - 0.12, CX0, y + 2.1, y1, -IN, IN, pm); return; }
      // the hallway wall with the two front doors, the wall between the flats, the wall inside each flat
      for (const [a, b] of [[-IN, -DZ - 0.5], [-DZ + 0.5, DZ - 0.5], [DZ + 0.5, IN]]) box(CX0 - 0.12, CX0, y, y1, a, b, pm); for (const s of [-1, 1]) { box(CX0 - 0.12, CX0, dh, y1, s * DZ - 0.5, s * DZ + 0.5, pm); for (const e of [-0.52, 0.52]) box(CX0 - 0.16, CX0 + 0.04, y, dh + 0.04, s * DZ + e - 0.04, s * DZ + e + 0.04, M.wood); }
      box(-IN, CX0 - 0.12, y, y1, -0.06, 0.06, pm); for (const [a, b] of [[-IN, -1.5], [-0.6, 0.6], [1.5, IN]]) box(PX - 0.06, PX + 0.06, y, y1, a, b, pm); for (const s of [-1, 1]) box(PX - 0.06, PX + 0.06, dh, y1, s * 1.05 - 0.45, s * 1.05 + 0.45, pm);
      box(CX0, CX1 + 0.1, y, y + 0.012, -IN, IN, M.carpet); // the runner down the hall
    });
    // front doors: open, gone, shut, or boarded over from the hall
    if (!top) jobs.push(() => {
      for (const s of [-1, 1]) {
        const k = rs(), zc = s * DZ;
        const nm = new Z.S.Mesh(Z.Geo.plane(0.2, 0.2), numMat((f + 1) * 100 + (s < 0 ? 1 : 2))); nm.position.set(CX0 + 0.012, y + 1.7, zc + 0.75); nm.rotation.y = Math.PI / 2; wg.add(nm);
        if (k < 0.2) continue;
        const dg = new Z.S.Group(), leaf = new Z.S.Mesh(Wd.boxGeo(0.05, 2.06, 0.94, 1), M.wood); leaf.position.set(0, 1.03, 0.47); dg.add(leaf); const kn = new Z.S.Mesh(Z.Geo.sphere(0.035, 8, 6), M.steel); kn.position.set(0.05, 1.0, 0.86); dg.add(kn);
        dg.position.set(CX0 - 0.06, y, zc - 0.47); 
        if (k < 0.62) { dg.rotation.y = -(1.5 + rs() * 0.35); wg.add(dg); continue; } // standing open into the flat
        const own = new Z.S.Group(); own.add(dg);
        if (k > 0.8) for (const h of [0.6, 1.1, 1.65]) { const b = new Z.S.Mesh(Wd.boxGeo(0.03, 0.17, 1.25, 1), M.wood); b.position.set(CX0 + 0.02, y + h, zc); b.rotation.x = (rs() - 0.5) * 0.3; own.add(b); }
        Wd.mergeGroupByMat(own); grp.add(own);
        const [wx, wz] = t.toW(CX0 - 0.06, zc), col = kit.colBox(CX0 - 0.12, CX0, zc - 0.5, zc + 0.5, y, y + 2.1, 'wood');
        if (Z.Destruct) Z.Destruct.register({ kind: 'furniture', name: k > 0.8 ? 'Boarded Door' : 'Locked Door', mat: 'wood', hp: k > 0.8 ? 130 : 80, floor: f, building: t.rec, loadBearing: false, x: wx, y: t.base + y, z: wz, w: 0.94, h: 2.1, d: 0.12, yaw: t.theta + Math.PI / 2, mesh: own, col, chunk: c });
      }
      Wd.mergeGroupByMat(wg);
    });
    else jobs.push(() => Wd.mergeGroupByMat(wg));
    // the rooms, furnished by the same hand as every other building
    const R = top ? [[-IN, 0.4, -IN, -0.1, 'living'], [-IN, 0.4, 0.1, IN, 'bedroom']] : [];
    if (!top) for (const s of [-1, 1]) {
      const z0 = s < 0 ? -IN : 0.06, z1 = s < 0 ? -0.06 : IN, gut = rs() < 0.12;
      R.push([PX + 0.06, CX0 - 0.12, z0, z1, gut ? 'storage' : rs() < 0.6 ? 'living' : 'kitchen'], [-IN, PX - 0.06, z0, z1, ['bedroom', 'bedroom', 'bedroom', 'bath', 'office', 'storage'][(rs() * 6) | 0]]);
    }
    for (const [x0, x1, z0, z1, kind] of R) jobs.push(() => {
      const s = z0 < 0 ? -1 : 1, clear = [], wins = [];
      if (!top) { clear.push({ x0: PX - 0.9, x1: PX + 0.9, z0: s * 1.05 - 0.6, z1: s * 1.05 + 0.6 }); if (x1 > 0) clear.push({ x0: x1 - 1.2, x1: x1 + 0.5, z0: s * DZ - 0.65, z1: s * DZ + 0.65 }, { x0: PX, x1: x1, z0: s < 0 ? -DZ : 0.6, z1: s < 0 ? -0.6 : DZ }); }
      else clear.push({ x0: x1 - 1.3, x1: x1 + 0.5, z0: z0 - 1, z1: z1 + 1 });
      for (const [ax, k, o, a, b] of t.panes) { if (ax === 'x') { if (Math.sign(k) === s && a < x1 && b > x0) wins.push({ x0: a - 0.1, x1: b + 0.1, z0: s < 0 ? z0 - 0.5 : z1 - 0.75, z1: s < 0 ? z0 + 0.75 : z1 + 0.5 }); } else if (x0 < -IN + 0.1 && a < z1 && b > z0) wins.push({ x0: x0 - 0.5, x1: x0 + 0.75, z0: a - 0.1, z1: b + 0.1 }); }
      kit.furnish(grp, Z.rng((t.seed ^ (f * 977) ^ ((x0 * 71 + z0 * 131) | 0)) | 0), x0, x1, z0, z1, y, f, { clear, wins, doorPts: [] }, kind);
    });
    jobs.push(() => {
      grp.updateMatrixWorld(true);
      const lamp = rs() < 0.35, [lx, lz] = t.toW(1.2, 0.2); const lg = new Z.S.Mesh(Wd.boxGeo(0.14, 0.05, 1.0, 1), lamp ? M.lampGlass : M.lampOff); lg.position.set(1.2, y1 + 0.02, 0.2); grp.add(lg);
      if (lamp) { const em = { x: lx, y: t.base + y1 - 0.2, z: lz, color: new Z.M.Color(0xffe2b8), i: 1.4, d: 8, flick: 0.2, always: true }; c.emitters.push(em); Wd.emitters.push(em); }
      C.finish('t' + f);
      // who still lives here
      if (!t.woke.has(f)) { t.woke.add(f); t.lurk = t.lurk || []; const n = rs() < 0.45 ? 0 : 1 + ((rs() * (top ? 4 : 2.6)) | 0); for (let k = 0; k < n; k++) t.lurk.push([rs() < 0.3 ? 1.2 : -1.2 - rs() * 2.6, y, (rs() < 0.5 ? -1 : 1) * (0.9 + rs() * 1.2)]); }
    });
    return jobs;
  }

  // ================================================================ every frame
  H.unloadChunk = (c) => { if (!c.tower) return; const i = H.towers.indexOf(c.tower); if (i >= 0) H.towers.splice(i, 1); H.count = H.towers.length; };
  H.populateChunk = (c) => { if (!c.tower) return; start(c.tower); H.towers.push(c.tower); H.count = H.towers.length; far.key = ''; };
  H.at = (x, z, y) => { for (const t of H.towers) if (t.sys.at(x, z, y)) return t; return null; };
  H.update = (dt, cam, P, G) => {
    farUpdate(cam);
    for (const t of H.towers) {
      const d = Math.hypot(cam.x - t.x, cam.z - t.z); if (d > 60) continue;
      const f0 = Math.floor((cam.y - 1.0 - t.base) / t.FH), inside = d < 7.6;
      if (d < 24) for (const f of inside ? [f0, f0 + 1, f0 - 1] : [1, f0]) if (f >= 1 && f < t.N && !t.live[f] && !t.jobs.length) { t.live[f] = 1; t.jobs = furnishFloor(t, f); t.jobs.push(() => setPanes(t)); }
      if (t.jobs.length) { t.jobs.shift()(); if (inside && t.jobs.length && dt > 0) t.jobs.shift()(); }
      for (const car of t.cars) moveCar(car, dt, P, d < 20);
      if (t.lurk && t.lurk.length && G && G.run && !P.dead && !(G.GRACE && G.run.t < G.GRACE) && Z.Zombies.list.length < 36) {
        const [lx, y, lz] = t.lurk.shift(), [wx, wz] = t.toW(lx, lz);
        if (Math.hypot(wx - P.pos.x, wz - P.pos.z) > 3.5 || Math.abs(t.base + y - P.pos.y) > 1.5) { const q = Math.random(), zb = Z.Zombies.spawn(q < 0.7 ? 'walker' : q < 0.86 ? 'runner' : 'crawler', wx, wz, { wander: true, y: t.base + y }); if (zb) zb.inTower = true; }
      }
    }
  };
  // finish everything at once (tests, pictures)
  H.flush = (t, floors) => { for (const f of floors) if (f >= 1 && f < t.N && !t.live[f]) { while (t.jobs.length) t.jobs.shift()(); t.live[f] = 1; for (const j of furnishFloor(t, f)) j(); } while (t.jobs.length) t.jobs.shift()(); setPanes(t); };

  // ================================================================ the skyline: towers beyond the loaded streets
  const far = { key: '', group: null, list: [] };
  H.isTower = (cx, cz) => { const Wd = W(); if (Wd.gen < 13) return null; const inf = Wd.chunkInfo(cx, cz); if (inf.zone !== 'bigcity' || inf.camp) return null; const p = Z.CityBig.plan({ cx, cz }, inf); if (!p || p.kind !== 'highrise') return null; const k = Object.keys(p.lots)[0].split(',').map(Number); return [cx * Wd.CH + k[0] * 11.9, cz * Wd.CH + k[1] * 11.9]; };
  function farUpdate(cam) {
    const Wd = W(); if (Wd.gen < 13) { if (far.group) far.group.visible = false; return; }
    const cx = Math.round(cam.x / Wd.CH), cz = Math.round(cam.z / Wd.CH), key = Wd.theme.seed + ':' + cx + ',' + cz + ':' + H.count + ':' + Wd.chunks.size;
    if (key === far.key) return; far.key = key;
    if (!far.group) { far.group = new Z.S.Group(); far.boxes = [0, 1, 2, 3].map(k => { const g = Z.Geo.box(1, 1, 1), m = new Z.S.InstancedMesh(g, HM().far[k], 40); m.frustumCulled = false; m.castShadow = false; far.group.add(m); return m; }); }
    if (far.group.parent !== Wd.scene) Wd.scene.add(far.group);
    far.group.visible = true; const n = [0, 0, 0, 0], R = 13;
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
      const a = cx + i, b = cz + j; if (Wd.chunks.has(a + ',' + b)) continue; const p = H.isTower(a, b); if (!p) continue;
      const k = Wd.hash(a, b, 0x4117) & 3; if (n[k] >= 40) continue;
      const h = H.floorsAt(a, b) * 3.2 + 1; _o.position.set(p[0], Wd.heightAt(p[0], p[1]) + h / 2, p[1]); _o.scale.set(2 * S, h, 2 * S); _o.updateMatrix(); far.boxes[k].setMatrixAt(n[k]++, _o.matrix);
    }
    _o.scale.set(1, 1, 1); far.boxes.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; });
    H.farCount = n[0] + n[1] + n[2] + n[3];
  }
})();
