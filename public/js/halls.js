// Round 15 (world generator 16): churches and warehouses. A church is one tall room with pews, an altar, stained
// glass and a bell tower you can climb; it stands on a small-town corner, now and then in the city, or alone in the
// country with its graveyard. A warehouse is a wide shed with a roll-up door left open, two rows of pallet racks, a
// forklift, and an office on a mezzanine up a steel stair. Both can be walked into, and both have a second way out.
(() => {
  const Z = window.Z;
  const H = (Z.Halls = {});
  const W = () => Z.World, F = (...a) => Z.Country.frame(...a), PI = Math.PI, C = (a, b, h, n = 12) => Z.Geo.cylinder(a, b, h, n);

  // ---------------------------------------------------------------- surfaces
  let mats = null;
  function stained(kind) { // leaded glass: coloured panes round a plain device, dark lead between them
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 320; const g = cv.getContext('2d'), r = Z.rng(0x57a1 + kind * 77), pal = [['#7c1f24', '#224a86', '#b98a2c', '#2f6b45', '#5b2f6e'], ['#1f3f7c', '#2b6f86', '#c9a13a', '#8a2a26', '#d8cfa8'], ['#2d6a3c', '#a87420', '#1e4a78', '#7a2430', '#cdbf8e']][kind];
    g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, 128, 320);
    for (let y = 0; y < 20; y++) for (let x = 0; x < 6; x++) { const j = () => (r() - 0.5) * 5, x0 = x * 22 - 2, y0 = y * 16; g.fillStyle = pal[(r() * pal.length) | 0]; g.globalAlpha = 0.75 + r() * 0.25; g.beginPath(); g.moveTo(x0 + 1.5 + j(), y0 + 1.5); g.lineTo(x0 + 20.5, y0 + 1.5 + j() * 0.4); g.lineTo(x0 + 20.5 + j(), y0 + 14.5); g.lineTo(x0 + 1.5, y0 + 14.5); g.closePath(); g.fill(); }
    g.globalAlpha = 1; g.lineWidth = 5; g.strokeStyle = '#0b0b0d'; for (const R of [40, 26]) { g.fillStyle = pal[R === 40 ? 2 : 4]; g.beginPath(); g.arc(64, 110, R, 0, 7); g.fill(); g.stroke(); } g.beginPath(); g.moveTo(64, 60); g.lineTo(64, 250); g.moveTo(34, 110); g.lineTo(94, 110); g.stroke();
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; const sm = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new Z.M.Color(0.16, 0.16, 0.16), roughness: 0.25, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }); sm.userData.glass = true; return sm;
  }
  H.mats = () => mats || (mats = {
    glass: [stained(0), stained(1), stained(2)], brass: W().std({ color: Z.lc(0x9a7430), roughness: 0.38, metalness: 0.75 }), wax: W().std({ color: Z.lc(0xe2d8bd), roughness: 0.6 }), orange: W().std({ color: Z.lc(0xb4561c), roughness: 0.6, metalness: 0.2 }), blue: W().std({ color: Z.lc(0x27466f), roughness: 0.55, metalness: 0.25 }),
    card: W().std({ color: Z.lc(0x9c7a50), roughness: 0.92 }), wrap: W().std({ color: Z.lc(0xaeb6ba), roughness: 0.22, transparent: true, opacity: 0.55 }), lift: W().std({ color: Z.lc(0xc59a1f), roughness: 0.5 }), cloth: W().std({ color: Z.lc(0x6b1f26), roughness: 0.95 }),
  });
  // a sloped walk (stairs or ramp) from (lxA, lzA) low to (lxB, lzB) high, w wide
  const slope = (c, f, lxA, lzA, lxB, lzB, w, ya, yb, mat = 'metal') => {
    const alongX = Math.abs(lxB - lxA) > Math.abs(lzB - lzA), hx = alongX ? 0 : w / 2, hz = alongX ? w / 2 : 0, [ax, az] = f.toW(Math.min(lxA, lxB) - hx, Math.min(lzA, lzB) - hz), [bx, bz] = f.toW(Math.max(lxA, lxB) + hx, Math.max(lzA, lzB) + hz), [px, pz] = f.toW(lxA, lzA), [qx, qz] = f.toW(lxB, lzB), axis = Math.abs(qx - px) > Math.abs(qz - pz) ? 'x' : 'z', dir = (axis === 'x' ? qx - px : qz - pz) > 0 ? 1 : -1;
    return c.addCol({ t: 'r', x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), axis, dir, ya: f.base + ya, yb: f.base + yb, mat });
  };
  // wall pieces round openings. along 'x' (a wall across z = k) or 'z' (across x = k); ops: [from, to, sill, head]
  const wall = (f, along, k, a, b, h, t, mat, ops, colMat, y0 = 0) => {
    const put = (p, q, l, u) => { if (q - p < 0.01 || u - l < 0.01) return; if (along === 'x') { f.box(q - p, u - l, t, mat, (p + q) / 2, y0 + (l + u) / 2, k); if (l < 2) f.colBox(p, q, k - t / 2, k + t / 2, y0 + l - (l ? 0 : 0.25), y0 + u, colMat); } else { f.box(t, u - l, q - p, mat, k, y0 + (l + u) / 2, (p + q) / 2); if (l < 2) f.colBox(k - t / 2, k + t / 2, p, q, y0 + l - (l ? 0 : 0.25), y0 + u, colMat); } };
    let cur = a; for (const [p, q, s, e] of ops.slice().sort((m, n) => m[0] - n[0])) { put(cur, p, 0, h); put(p, q, 0, s); put(p, q, e, h); cur = q; } put(cur, b, 0, h);
  };
  const loot = (c, f, lx, lz, y, tier) => { const [x, z] = f.toW(lx, lz); c.loot.push({ x, z, y: f.base + y, tier }); };
  const loose = (c, f, kind, lx, lz, y, rot, down) => { const [x, z] = f.toW(lx, lz); c.dyn.push({ kind, x, z, y: f.base + y, rot, down: !!down }); };

  // ---------------------------------------------------------------- the church
  H.church = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, X = H.mats(), f = F(c, x, z, theta, 4.4, 6.3), brick = r() < 0.4, mat = brick ? M.brick : M.siding, cm = brick ? 'stone' : 'wood', hw = 4.1, z0 = -2.9, z1 = 6.2, h = 4.4, up = 3.3, t = 0.22, y = 0.14, tw = 1.6, tz = -6.15, TH = 9.4;
    { const dep = f.base - f.lo + 0.25; f.box(hw * 2 + 0.3, dep, z1 - z0 + 0.25, M.concrete, 0, 0.04 - dep / 2, (z0 + z1) / 2, 0.3); f.box(tw * 2 + 0.3, dep, z0 - tz + 0.2, M.concrete, 0, 0.035 - dep / 2, (tz + z0) / 2 - 0.05, 0.3); } f.cover(-hw - 0.4, hw + 0.4, tz - 0.4, z1 + 0.4);
    f.box(hw * 2, 0.14, z1 - z0, M.floor, 0, y - 0.07, (z0 + z1) / 2); f.floorCol(-hw, hw, z0, z1, y); f.box(tw * 2, 0.14, z0 - tz, M.floor, 0, y - 0.07, (tz + z0) / 2); f.floorCol(-tw, tw, tz, z0, y);
    // the nave's walls: three tall windows a side, a wide way in from the tower, a small door behind the altar
    const wz = [-1.35, 1.35, 4.05], ops = wz.map(k => [k - 0.45, k + 0.45, 1.25, 3.55]);
    for (const s of [-1, 1]) {
      wall(f, 'z', s * hw, z0, z1, h, t, mat, ops, cm); wz.forEach((k, i) => {
        const gone = r() < 0.3; for (const e of [-1, 1]) { f.box(t + 0.06, 0.5, 0.07, M.wood, s * hw, 3.42, k + e * 0.24).rotation.x = -e * 0.72; f.box(t + 0.06, 2.4, 0.06, M.wood, s * hw, 2.4, k + e * 0.47); } f.box(t + 0.16, 0.08, 1.1, brick ? M.concrete : M.wood, s * hw, 1.22, k);
        if (!gone) { const m = f.add(Z.Geo.plane(0.9, 2.3), X.glass[(i + (s > 0 ? 1 : 0)) % 3], s * hw, 2.4, k, 0, PI / 2, 0); m.userData.pane = true; f.colBox(s * hw - 0.05, s * hw + 0.05, k - 0.45, k + 0.45, 1.25, 3.55, 'glass'); }
        else { for (let q = 0; q < 4; q++) f.box(0.012, 0.18 + r() * 0.25, 0.1 + r() * 0.12, X.glass[i], s * hw, 1.33 + (q % 2) * 2.05, k - 0.36 + q * 0.24).rotation.x = (r() - 0.5) * 1.2; f.box(0.5, 0.015, 0.5, X.glass[i], s * (hw - 0.5), y + 0.01, k); }
        if (i < 2) f.box(0.3, 2.6, 0.5, mat, s * (hw + 0.2), 1.3, (wz[i] + wz[i + 1]) / 2); // buttress
      });
    }
    wall(f, 'x', z0, -hw, hw, h, t, mat, [[-1.05, 1.05, 0, 2.9]], cm); wall(f, 'x', z1, -hw, hw, h, t, mat, [[2.35, 3.3, 0, 2.15]], cm);
    { const p = Z.Geo.path(); p.moveTo(-hw - 0.11, 0); p.lineTo(hw + 0.11, 0); p.lineTo(0, up); p.lineTo(-hw - 0.11, 0); const g = Z.Geo.extrude(p, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.33, uv.getY(i) * 0.33); for (const k of [z0, z1]) f.add(g, mat, 0, h, k); }
    const half = hw + 0.5, sl = Math.hypot(half, up), an = Math.atan2(up, half); for (const s of [-1, 1]) { f.box(sl + 0.12, 0.1, z1 - z0 + 0.43, M.roof, s * half / 2, h + up / 2 + 0.06, (z0 + z1) / 2 + 0.13, 0.5).rotation.z = -s * an; f.box(sl, 0.04, z1 - z0 - 0.1, M.wood, s * (half / 2 - 0.05), h + up / 2 - 0.06, (z0 + z1) / 2, 0.4).rotation.z = -s * an; }
    for (const k of [-1.2, 1.35, 3.9]) { f.box(hw * 2, 0.18, 0.16, M.wood, 0, h - 0.02, k); f.box(0.14, up - 0.3, 0.14, M.wood, 0, h + up / 2 - 0.1, k); for (const s of [-1, 1]) f.box(2.0, 0.12, 0.12, M.wood, s * 0.85, h + 0.72, k).rotation.z = s * 0.72; }
    yield;
    // the tower: the front door, a ladder up its wall, a floor under the bell with openings on every side
    const yb = 6.3, hatch = [0.55, 1.45, -5.0, -4.0]; wall(f, 'x', tz, -tw, tw, TH, t, mat, [[-0.8, 0.8, 0, 2.55]], cm); wall(f, 'x', z0, -tw, tw, TH - h, t, mat, [], cm, h);
    for (const s of [-1, 1]) wall(f, 'z', s * tw, tz, z0, yb, t, mat, [[-4.85, -4.2, 2.6, 3.8]], cm);
    // (the front wall above the door and the sides above the bell floor open into the belfry)
    f.box(tw * 2 - 0.1, 0.12, hatch[2] - tz, M.wood, 0, yb - 0.06, (tz + hatch[2]) / 2); f.box(tw * 2 - 0.1, 0.12, z0 - hatch[3], M.wood, 0, yb - 0.06, (hatch[3] + z0) / 2); f.box(hatch[0] + tw, 0.12, 1.0, M.wood, (hatch[0] - tw) / 2, yb - 0.06, -4.5);
    f.floorCol(-tw, tw, tz, hatch[2], yb); f.floorCol(-tw, tw, hatch[3], z0, yb); f.floorCol(-tw, hatch[0], hatch[2], hatch[3], yb);
    for (const s of [-1, 1]) wall(f, 'z', s * tw, tz, z0, TH - yb, t, mat, [[-5.2, -3.85, 1.0, 2.6]], cm, yb);
    const lad = Z.Rural.ladder(c, f, 1.42, -4.5, -1, 0, y, yb, 0.0, -4.5, yb);
    [[0.40, 0.34, 0.08, 0], [0.34, 0.27, 0.16, 0.08], [0.27, 0.24, 0.2, 0.24], [0.24, 0.17, 0.09, 0.44], [0.17, 0.05, 0.05, 0.53]].forEach(([a, b, hh, y0]) => f.add(Z.Geo.cylinder(b, a, hh, 18, 1, true), X.brass, 0, yb + 1.64 + y0 + hh / 2, -4.5)); f.add(Z.Geo.torus(0.42, 0.035, 6, 18), X.brass, 0, yb + 1.64, -4.5, PI / 2); f.add(Z.Geo.sphere(0.07, 8, 6), M.iron, 0, yb + 1.58, -4.5); f.box(tw * 2, 0.16, 0.16, M.wood, 0, yb + 2.34, -4.5); f.box(0.06, 0.2, 0.06, M.iron, 0, yb + 2.24, -4.5); f.add(C(0.012, 0.012, yb - 0.4, 4), M.rag || M.fabric, -0.55, yb / 2 + 0.8, -4.5);
    f.box(tw * 2 + 0.5, 0.16, z0 - tz + 0.5, brick ? M.concrete : M.wood, 0, TH + 0.05, (tz + z0) / 2); const sp = f.add(Z.Geo.cone(2.3, 4.6, 4), M.roof, 0, TH + 2.4, (tz + z0) / 2); sp.rotation.y = PI / 4; const cy = TH + 5.2; f.box(0.09, 1.1, 0.09, M.iron, 0, cy, (tz + z0) / 2); f.box(0.6, 0.09, 0.09, M.iron, 0, cy + 0.2, (tz + z0) / 2);
    // the front doors, one standing open, one off its hinge; steps up
    const d1 = f.box(0.78, 2.45, 0.07, M.wood, -0.93, y + 1.22, tz - 0.4); d1.rotation.y = 1.25; const d2 = f.box(0.78, 2.45, 0.07, M.wood, 1.0, y + 1.16, tz + 0.5); d2.rotation.set(0.1, -1.35, 0.05); f.box(2.2, 0.1, 0.9, M.concrete, 0, 0.02, tz - 0.5); f.ramp(0, 1.6, tz, -1, y); f.ramp(2.82, 0.95, z1, 1, y);
    const bd = f.box(0.92, 2.05, 0.05, M.wood, 2.4, y + 1.03, z1 + 0.42); bd.rotation.y = 1.45;
    // ---- inside: pews either side of the aisle, some pushed over, the altar on its step
    let pews = 0; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const pz = -1.75 + i * 0.95; if (r() < 0.12) continue; const tip = r() < 0.14, px = s * 2.5, L = 2.5, g = new Z.S.Group(), add = (a, b, d, X2, Y, Z2, rx = 0) => { const m = new Z.S.Mesh(Wd.boxGeo(a, b, d, 0.6), M.wood); m.position.set(X2, Y, Z2); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; g.add(m); };
      add(L, 0.05, 0.4, 0, 0.45, 0); add(L, 0.55, 0.045, 0, 0.74, -0.2, -0.1); for (const e of [-1, 1]) add(0.05, 0.98, 0.46, e * L / 2, 0.49, -0.02); add(L, 0.12, 0.2, 0, 0.62, -0.34);
      g.rotation.y = tip ? (r() - 0.5) * 0.3 : (r() - 0.5) * 0.03; if (tip) { g.rotation.x = PI / 2 * 0.98; g.position.set(px, y + 0.24, pz - 0.2); } else g.position.set(px, y, pz); f.g.add(g);
      f.colBox(px - L / 2 - 0.03, px + L / 2 + 0.03, pz - 0.28, pz + 0.24, 0, y + (tip ? 0.5 : 0.98), 'wood'); pews++;
      if (!tip && r() < 0.5) loose(c, f, 'book', px + (r() - 0.5) * 1.8, pz + 0.03, y + 0.49, r() * 6.28, true); if (r() < 0.2) loose(c, f, 'book', s * 0.75, pz + 0.3, y + 0.01, r() * 6.28, true);
    }
    const ya = y + 0.18, a0 = 4.1; f.box(hw * 2 - 0.1, 0.18, z1 - a0 - 0.1, M.wood, 0, y + 0.09, (a0 + z1) / 2, 0.4); f.floorCol(-hw, hw, a0, z1, ya); f.box(1.3, 0.012, a0 - z0 + 1.2, X.cloth, 0, y + 0.012, (z0 + a0) / 2 + 0.1); f.box(1.3, 0.012, 1.0, X.cloth, 0, ya + 0.008, a0 + 0.5);
    f.box(1.8, 0.88, 0.7, M.wood, 0, ya + 0.44, 5.2, 0.5); f.box(2.0, 0.07, 0.84, M.concrete, 0, ya + 0.92, 5.2); f.box(0.8, 0.015, 0.86, X.cloth, 0, ya + 0.965, 5.2); f.box(0.8, 0.5, 0.012, X.cloth, 0, ya + 0.7, 4.77); f.colBox(-1.0, 1.0, 4.78, 5.62, 0, ya + 0.95, 'wood');
    f.box(0.14, 2.3, 0.1, M.wood, 0, 3.3, z1 - 0.2); f.box(1.35, 0.14, 0.1, M.wood, 0, 3.75, z1 - 0.2);
    f.box(0.75, 1.05, 0.6, M.wood, -2.55, ya + 0.52, 4.7, 0.6); f.box(0.85, 0.06, 0.6, M.wood, -2.55, ya + 1.12, 4.66).rotation.x = -0.35; f.colBox(-2.95, -2.15, 4.4, 5.0, 0, ya + 1.1, 'wood');
    f.box(1.4, 1.25, 0.6, M.wood, -3.3, ya + 0.62, 5.8, 0.6); f.box(1.3, 0.04, 0.3, M.paintW, -3.3, ya + 0.78, 5.42); f.box(1.3, 0.05, 0.34, M.wood, -3.3, ya + 0.73, 5.42); f.colBox(-4.0, -2.6, 5.25, 6.1, 0, ya + 1.25, 'wood'); // an upright piano
    for (const lx of [-0.75, 0.75]) { f.add(C(0.05, 0.09, 0.05, 10), X.brass, lx, ya + 0.99, 5.2); f.add(C(0.028, 0.028, 0.2, 8), X.wax, lx, ya + 1.1, 5.2); } for (const s of [-1, 1]) { f.add(C(0.02, 0.02, 1.3, 6), X.brass, s * 1.5, ya + 0.65, 4.5); f.add(C(0.15, 0.17, 0.03, 10), X.brass, s * 1.5, ya + 0.015, 4.5); for (const q of [-0.12, 0, 0.12]) f.add(C(0.022, 0.022, 0.14, 7), X.wax, s * 1.5 + q, ya + 1.37, 4.5); f.box(0.32, 0.02, 0.03, X.brass, s * 1.5, ya + 1.29, 4.5); }
    if (r() < 0.55) { const [ex, ez] = f.toW(0, 5.0); for (const lx of [-0.75, 0.75]) f.add(Z.Geo.sphere(0.022, 6, 5), M.ember, lx, ya + 1.23, 5.2); c.emitters.push({ x: ex, y: f.base + ya + 1.5, z: ez, color: new Z.M.Color(0xffa050), i: 1.6, d: 8, flick: 0.35, always: true }); } // someone still lights the candles
    f.add(Z.Geo.torus(0.75, 0.03, 6, 22), M.iron, 0, 3.7, 0.6, PI / 2); f.add(C(0.012, 0.012, 2.6, 4), M.iron, 0, 5.0, 0.6); for (let k = 0; k < 8; k++) f.add(C(0.02, 0.02, 0.12, 6), X.wax, Math.cos(k * PI / 4) * 0.75, 3.78, 0.6 + Math.sin(k * PI / 4) * 0.75);
    loot(c, f, 0.2, 5.2, ya + 0.98, 1); loot(c, f, -1.0, -5.5, yb + 0.05, 2); loot(c, f, 3.6, 5.6, ya + 0.02, 1);
    f.done(TH + 5); c.avoid.push([x, z, 7.4]); yield;
    if (Z.Wild) { c.wild = c.wild || {}; const ir = Z.rng(((x * 7919) ^ (z * 104729)) | 0), win = (u0, sg) => (u, v) => v > 1.0 && v < 3.7 && wz.some(k => Math.abs(k - (u0 + sg * u)) < 0.6); if (ir() < 0.8) Z.Wild.ivyFrame(c, f, 'z', hw + 0.12, z0, z1, 1, -0.2, 4.2, ir, 0.9, win(z0, 1)); if (ir() < 0.6) Z.Wild.ivyFrame(c, f, 'z', -hw - 0.12, z0, z1, -1, -0.2, 3.6, ir, 0.7, win(z0, 1)); if (ir() < 0.8) Z.Wild.ivyFrame(c, f, 'z', -tw - 0.12, tz, z0, -1, -0.2, 8.5, ir, 1.3); }
    const door = f.toW(0, tz - 1.3); return { kind: 'church', x, z, theta, base: f.base, pews, ladder: lad, bell: f.toW(0, -4.5), bellY: f.base + yb, doors: [{ x: door[0], z: door[1], inside: f.toW(0, -4.6) }, { x: f.toW(2.82, z1 + 1.4)[0], z: f.toW(2.82, z1 + 1.4)[1], inside: f.toW(2.82, 5.4) }], way: [f.toW(0, -4.6), f.toW(0, -2.0), f.toW(0, 3.2)], floor: f.base + y };
  };
  // headstones in rows, leaning and sunk, behind or beside the church
  H.graves = (c, x, z, theta, r, rows, cols) => {
    const Wd = W(), M = Wd.M, cs = Math.cos(theta), sn = Math.sin(theta), out = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const lx = (i - (cols - 1) / 2) * 1.7 + (r() - 0.5) * 0.25, lz = (j - (rows - 1) / 2) * 2.2, px = x + lx * cs + lz * sn, pz = z - lx * sn + lz * cs; if (r() < 0.14 || !c.free(px, pz, 0.5) || Wd.waterAt(px, pz) != null) continue;
      const g = new Z.S.Group(), h = 0.65 + r() * 0.4, add = (geo, mt, X2, Y, Z2, rx = 0) => { const m = new Z.S.Mesh(geo, mt); m.position.set(X2, Y, Z2); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; g.add(m); }, k = r();
      if (k < 0.55) { add(Wd.boxGeo(0.55, h - 0.2, 0.12, 0.8), M.concrete, 0, (h - 0.2) / 2, 0); add(Z.Geo.cylinder(0.275, 0.275, 0.12, 14, 1, false, PI / 2, PI), M.concrete, 0, h - 0.2, 0, PI / 2); } else if (k < 0.8) { add(Wd.boxGeo(0.13, h + 0.2, 0.12, 0.8), M.concrete, 0, (h + 0.2) / 2, 0); add(Wd.boxGeo(0.52, 0.13, 0.12, 0.8), M.concrete, 0, h - 0.05, 0); } else add(Wd.boxGeo(0.7, 0.3, 0.4, 0.8), M.concrete, 0, 0.15, 0);
      g.rotation.y = theta; g.rotation.z = (r() - 0.5) * 0.18; Wd.mergeGroupByMat(g); g.userData.cullRadius = 0.8; c.addProp(g, px, pz, { w: 0.58, d: 0.2, h, mat: 'stone' }, 0, null, { kind: 'prop', name: 'Headstone' }); c.avoid.push([px, pz, 0.5]); out.push([px, pz]); c.weeds.push([px + 0.3, pz + 0.25, 0.6 + r() * 0.5], [px - 0.3, pz + 0.2, 0.5 + r() * 0.4]);
    }
    return out;
  };

  // ---------------------------------------------------------------- the warehouse
  const NAMES = ['HOLLIS FREIGHT', 'TRI-COUNTY PAPER', 'MERIDIAN STORAGE', 'OAK RIVER SUPPLY', 'BANNER TOOL & PART'];
  H.warehouse = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, X = H.mats(), I = Z.Interiors.mats(), f = F(c, x, z, theta, 6.4, 6.4), hw = 6.3, hd = 6.2, h = 5.7, t = 0.2, y = 0.12, mat = r() < 0.5 ? M.concrete : M.brick;
    f.footing(hw * 2 + 0.2, hd * 2 + 0.2); f.cover(-hw - 0.3, hw + 0.3, -hd - 0.3, hd + 0.3); f.box(hw * 2, 0.12, hd * 2, M.concrete, 0, y - 0.06, 0, 0.25); f.floorCol(-hw, hw, -hd, hd, y);
    // the front: an open roll door, a shut one, a person door; high strip windows down the sides; a fire door behind
    wall(f, 'x', -hd, -hw, hw, h, t, mat, [[-5.6, -2.4, 0, 3.5], [-1.2, 2.0, 0, 3.5], [3.7, 4.7, 0, 2.2]], 'stone'); wall(f, 'x', hd, -hw, hw, h, t, mat, [[-2.6, -1.6, 0, 2.2]], 'stone');
    for (const s of [-1, 1]) { wall(f, 'z', s * hw, -hd, hd, h, t, mat, [[-4.6, -2.0, 3.9, 4.8], [-1.0, 1.6, 3.9, 4.8]], 'stone'); for (const k of [-3.3, 0.3]) for (let i = 0; i < 3; i++) if (r() < 0.75) f.box(0.025, 0.9, 0.82, M.glass, s * hw, 4.35, k - 0.87 + i * 0.87); }
    for (let k = 0; k < 13; k++) f.box(3.2, 0.24, 0.05, X.blue, 0.4, 0.14 + k * 0.265, -hd + (k % 2) * 0.012); f.colBox(-1.2, 2.0, -hd - 0.08, -hd + 0.08, 0, 3.5, 'metal'); for (let k = 0; k < 3; k++) f.box(3.2, 0.24, 0.05, X.blue, -4.0, 3.42 - k * 0.25, -hd + 0.05); f.add(C(0.22, 0.22, 3.3, 14), M.steel, -4.0, 3.72, -hd + 0.32, 0, 0, PI / 2); f.add(C(0.22, 0.22, 3.3, 14), M.steel, 0.4, 3.72, -hd + 0.32, 0, 0, PI / 2);
    for (const lx of [-5.75, -2.25, -1.35, 2.15]) { const dn = f.down(lx, -hd - 0.35); f.box(0.22, 1.0 + dn, 0.22, I.yellow, lx, 0.5 - dn / 2, -hd - 0.35); f.colBox(lx - 0.12, lx + 0.12, -hd - 0.46, -hd - 0.24, -0.2, 1.0, 'metal'); }
    const pd = f.box(0.95, 2.1, 0.05, M.steel, 4.72, y + 1.05, -hd + 0.5); pd.rotation.y = 1.4; for (const [lx, w, s] of [[-4.0, 3.0, -1], [4.2, 1.0, -1], [-2.1, 1.0, 1]]) f.ramp(lx, w, s * hd, s, y);
    f.box(hw * 2 + 0.3, 0.16, hd * 2 + 0.3, M.roof, 0, h + 0.08, 0, 0.4); for (const s of [-1, 1]) { f.box(hw * 2 + 0.3, 0.5, 0.16, mat, 0, h + 0.36, s * (hd + 0.05)); f.box(0.16, 0.5, hd * 2 + 0.3, mat, s * (hw + 0.05), h + 0.36, 0); } for (const [lx, lz] of [[-3, -3], [2.6, 0.2]]) { f.box(1.5, 0.35, 1.1, M.steel, lx, h + 0.33, lz); f.box(1.36, 0.3, 0.97, M.iron, lx, h + 0.36, lz); }
    Z.Yards.sign(f, NAMES[(r() * NAMES.length) | 0], 0, 4.62, -hd - t / 2 - 0.02, 6.6, 0.95, X.blue);
    for (const k of [-4.2, -1.4, 1.4, 4.2]) { f.box(hw * 2 - 0.2, 0.12, 0.14, M.steel, 0, h - 0.12, k); f.box(hw * 2 - 0.2, 0.08, 0.1, M.steel, 0, h - 0.62, k); for (let i = 0; i < 10; i++) f.box(0.05, 0.62, 0.05, M.steel, -5.65 + i * 1.25, h - 0.38, k).rotation.z = i % 2 ? 0.9 : -0.9; }
    for (const [lx, lz] of [[-3.8, -2.4], [0, -1.6], [4.2, -2.4]]) { const on = r() < 0.4; f.add(Z.Geo.cone(0.3, 0.22, 12, 1, true), M.steel, lx, h - 0.85, lz); f.box(0.03, 0.76, 0.03, M.iron, lx, h - 0.38, lz); f.add(Z.Geo.sphere(0.09, 8, 6), on ? M.tubeGlass : M.lampOff, lx, h - 0.93, lz); if (on) { const [ex, ez] = f.toW(lx, lz); c.emitters.push({ x: ex, y: f.base + h - 1.1, z: ez, color: new Z.M.Color(0xdfe9ff), i: 1.7, d: 11, flick: 0.12, always: true }); } }
    yield;
    // two rows of pallet racks: blue uprights, orange beams, three levels of what nobody came back for
    const load = (lx, lz, ly) => {
      const k = r(); if (k < 0.16) return; f.box(0.98, 0.1, 1.05, M.wood, lx, ly + 0.05, lz);
      if (k < 0.42) { const n = 2 + ((r() * 2) | 0); for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let q = 0; q < n; q++) if (q < n - 1 || r() < 0.7) f.box(0.46, 0.3, 0.48, X.card, lx - 0.24 + a * 0.48, ly + 0.26 + q * 0.31, lz - 0.25 + b * 0.5, 1).rotation.y = (r() - 0.5) * 0.06; if (r() < 0.6) f.box(0.99, n * 0.31 + 0.03, 1.02, X.wrap, lx, ly + 0.11 + n * 0.155, lz); }
      else if (k < 0.6) for (const [a, b] of [[-0.24, -0.26], [0.24, -0.26], [-0.24, 0.26], [0.24, 0.26]]) f.add(C(0.22, 0.22, 0.75, 12), [M.barrelA || M.rust, X.blue, M.rust][(r() * 3) | 0], lx + a, ly + 0.48, lz + b);
      else if (k < 0.78) f.box(0.85, 0.75, 0.9, M.crate, lx, ly + 0.48, lz, 1); else for (let q = 0; q < 4; q++) for (const b of [-0.26, 0.26]) f.box(0.9, 0.15, 0.5, q % 2 ? I.bag : M.fabric, lx + (r() - 0.5) * 0.04, ly + 0.18 + q * 0.15, lz + b).rotation.y = (r() - 0.5) * 0.08;
    };
    const RZ = [-3.6, -1.35, 0.9, 3.15], racks = []; for (const lx of [-1.35, 1.95]) {
      for (const lz of RZ) for (const s of [-0.5, 0.5]) f.box(0.09, 4.3, 0.09, X.blue, lx + s, 2.15 + y, lz);
      const ends = RZ; for (const e of ends) for (let q = 0; q < 3; q++) f.box(1.0, 0.04, 0.04, X.blue, lx, 0.7 + q * 1.4, e).rotation.z = q % 2 ? 0.6 : -0.6;
      for (const ly of [1.55, 3.0]) { for (const s of [-0.5, 0.5]) f.box(0.06, 0.13, 6.75, X.orange, lx + s, ly + y - 0.07, -0.22); for (let b = 0; b < 3; b++) for (let q = 0; q < 5; q++) f.box(0.98, 0.02, 0.1, M.wood, lx, ly + y + 0.01, ends[b] + 0.3 + q * 0.42); }
      for (let b = 0; b < 3; b++) for (const s of [-0.54, 0.54]) for (const ly of [0, 1.57, 3.02]) load(lx, (ends[b] + ends[b + 1]) / 2 + s, y + ly);
      f.colBox(lx - 0.56, lx + 0.56, -3.68, 3.22, 0, 4.4, 'metal'); racks.push(lx);
    }
    yield;
    // the mezzanine across the back: a steel stair up the left wall, an open deck, the office at the right end
    const my = 2.75, mz = 3.55, sx = -5.72; f.box(hw * 2 - 0.2, 0.14, hd - mz - 0.1, I.plate, 0, my - 0.07, (mz + hd) / 2, 0.6); f.floorCol(-hw, hw, mz, hd, my).mat = 'metal'; for (const lx of [-4.9, -1.6, 1.7, 4.9]) { f.box(0.14, my, 0.14, M.steel, lx, my / 2, mz + 0.12); f.colBox(lx - 0.08, lx + 0.08, mz + 0.04, mz + 0.2, 0, my, 'metal'); }
    const s0 = -0.55, n = 14; for (let k = 0; k < n; k++) f.box(0.95, 0.04, 0.27, M.steel, sx, y + (my - y) * (k + 1) / n - 0.02, s0 + (mz - s0) * (k + 0.5) / n); for (const e of [-0.5, 0.5]) { const m = f.box(0.05, 0.24, Math.hypot(mz - s0, my - y), M.steel, sx + e, (my + y) / 2 - 0.1, (s0 + mz) / 2); m.rotation.x = -Math.atan2(my - y, mz - s0); const q = f.box(0.045, 0.045, Math.hypot(mz - s0, my - y), I.yellow, sx + e, (my + y) / 2 + 0.95, (s0 + mz) / 2); q.rotation.x = m.rotation.x; } slope(c, f, sx, s0, sx, mz, 0.95, y, my); f.colBox(sx + 0.48, sx + 0.54, s0 + 1.1, mz, y + 0.9, my + 1.0, 'metal');
    for (const hy of [0.55, 1.05]) f.box(6.8, 0.045, 0.045, I.yellow, -1.8, my + hy, mz + 0.05); for (let k = 0; k < 6; k++) f.box(0.045, 1.05, 0.045, I.yellow, -5.15 + k * 1.33, my + 0.52, mz + 0.05); f.colBox(-5.2, 1.6, mz, mz + 0.08, my, my + 1.08, 'metal');
    { const ox = 1.6, H2 = 2.35; wall(f, 'z', ox, mz + 0.05, hd - 0.1, H2, 0.08, M.plaster || M.paintW, [[4.0, 4.95, 0, 2.05]], 'wood', my); wall(f, 'x', mz + 0.05, ox, hw - 0.1, H2, 0.08, M.plaster || M.paintW, [[2.2, 5.6, 0.95, 1.95]], 'wood', my); f.box(3.4, 1.0, 0.02, M.glass, 3.9, my + 1.45, mz + 0.05); f.box(hw - ox, 0.06, hd - mz, M.plaster || M.paintW, (ox + hw) / 2 - 0.05, my + H2 + 0.03, (mz + hd) / 2);
      f.box(1.5, 0.05, 0.75, M.wood, 4.6, my + 0.76, 4.15); for (const e of [-0.7, 0.7]) f.box(0.05, 0.74, 0.7, M.wood, 4.6 + e, my + 0.37, 4.15); f.colBox(3.85, 5.35, 3.78, 4.53, my, my + 0.78, 'wood'); f.box(0.45, 0.32, 0.04, M.iron, 4.6, my + 1.02, 4.0); f.box(0.4, 0.27, 0.01, I.screen, 4.6, my + 1.02, 4.024); f.box(0.42, 0.02, 0.16, M.iron, 4.6, my + 0.795, 4.3);
      for (let k = 0; k < 3; k++) f.box(0.46, 1.3, 0.55, M.steel, 5.9 - k * 0.48, my + 0.65, hd - 0.42); f.colBox(4.7, 6.15, hd - 0.7, hd - 0.12, my, my + 1.3, 'metal'); f.box(0.9, 0.6, 0.02, M.paintW, 2.6, my + 1.5, hd - 0.13); f.box(1.0, 0.7, 0.012, M.wood, 2.6, my + 1.5, hd - 0.12);
      const [ex, ez] = f.toW(3.9, 4.9); if (r() < 0.5) c.emitters.push({ x: ex, y: f.base + my + 2.1, z: ez, color: new Z.M.Color(0xffe0b0), i: 1.2, d: 6, flick: 0.1, always: true }); loose(c, f, 'chair', 4.6, 4.95, my + 0.01, theta + PI + 0.4, r() < 0.4); loose(c, f, 'mug', 4.15, 4.2, my + 0.79, 0); loose(c, f, 'book', 5.1, 4.2, my + 0.79, 1, true); loot(c, f, 4.95, 4.25, my + 0.8, 2); loot(c, f, 2.4, 5.6, my + 0.02, 2); }
    // under it: a packing bench, a cage of parts; on the floor a forklift where its battery died, pallets, loose boxes
    f.box(2.4, 0.06, 0.8, M.wood, 4.3, 0.95, 5.55); for (const e of [-1.1, 1.1]) f.box(0.07, 0.92, 0.7, M.steel, 4.3 + e, 0.48, 5.55); f.colBox(3.1, 5.5, 5.15, 5.95, 0, 0.98, 'wood'); f.add(C(0.13, 0.13, 0.45, 14), X.card, 3.6, 1.2, 5.6, 0, 0, PI / 2); f.box(0.35, 0.22, 0.3, X.card, 4.9, 1.09, 5.5); loot(c, f, 4.3, 5.5, 1.0, 1);
    { const kx = -3.2, kz = 1.6, g = new Z.S.Group(), a = (w, hh, d, m2, X2, Y, Z2, rx = 0) => { const m = new Z.S.Mesh(Wd.boxGeo(w, hh, d, 0.6), m2); m.position.set(X2, Y, Z2); m.rotation.x = rx; m.castShadow = m.receiveShadow = true; g.add(m); }, cy = (R, w, m2, X2, Y, Z2) => { const m = new Z.S.Mesh(C(R, R, w, 16), m2); m.position.set(X2, Y, Z2); m.rotation.z = PI / 2; g.add(m); };
      a(1.05, 0.55, 1.5, X.lift, 0, 0.55, 0.15); a(1.0, 0.45, 0.45, M.iron, 0, 0.85, 0.75); a(0.55, 0.1, 0.5, M.rubber, 0, 0.9, 0.1); a(0.55, 0.5, 0.1, M.rubber, 0, 1.15, 0.36, -0.15); for (const s of [-1, 1]) { a(0.06, 1.25, 0.06, M.iron, s * 0.48, 1.4, 0.75); a(0.06, 1.3, 0.06, M.iron, s * 0.48, 1.4, -0.5, 0.12); cy(0.26, 0.2, M.rubber, s * 0.46, 0.26, -0.45); cy(0.21, 0.18, M.rubber, s * 0.44, 0.21, 0.68); a(0.09, 2.2, 0.12, M.steel, s * 0.32, 1.15, -0.78); a(0.11, 0.045, 1.05, M.iron, s * 0.24, 0.11, -1.35); } a(1.1, 0.05, 1.35, M.iron, 0, 2.05, 0.12); a(0.85, 0.4, 0.05, M.iron, 0, 0.4, -0.86); a(0.04, 0.5, 0.04, M.iron, 0, 1.0, -0.35, 0.5); { const m = new Z.S.Mesh(Z.Geo.torus(0.16, 0.018, 6, 16), M.rubber); m.position.set(0, 1.25, -0.24); m.rotation.x = -1.0; g.add(m); }
      g.position.set(kx, y, kz); g.rotation.y = 0.12; f.g.add(g); f.colBox(kx - 0.55, kx + 0.55, kz - 0.9, kz + 0.95, 0, 2.05, 'metal'); }
    for (let k = 0; k < 3; k++) { f.box(1.15, 0.12, 1.0, M.wood, 5.3, y + 0.06 + k * 0.13, -4.6 + k * 0.04); } f.colBox(4.7, 5.9, -5.15, -4.05, 0, y + 0.4, 'wood');
    for (let k = 0; k < 4; k++) f.box(0.42, 1.9, 0.6, M.steel, hw - 0.42, y + 0.95, -2.6 + k * 0.62); f.colBox(hw - 0.75, hw - 0.12, -2.95, -0.4, 0, y + 1.9, 'metal'); loot(c, f, 5.2, -2.0, y + 0.02, 1); loot(c, f, -4.6, 5.4, y + 0.02, 1);
    for (const [lx, lz] of [[-4.6, 4.6], [-3.9, 5.3], [0.4, 4.9], [3.6, -3.4], [0.3, -0.6], [4.4, 2.6]]) if (r() < 0.7) loose(c, f, 'box', lx + (r() - 0.5) * 0.4, lz + (r() - 0.5) * 0.4, y + 0.01, r() * 6.28);
    for (let k = 0; k < 9; k++) f.box(0.1, 0.006, 0.9, I.yellow, -2.35, y + 0.004, -5.4 + k * 1.05); 
    f.done(11); c.avoid.push([x, z, 9]); yield;
    if (Z.Wild) { c.wild = c.wild || {}; const ir = Z.rng(((x * 6151) ^ (z * 98317)) | 0); if (ir() < 0.7) Z.Wild.ivyFrame(c, f, 'z', hw + 0.11, -hd, hd, 1, -0.2, 3.7, ir, 0.7); if (ir() < 0.5) Z.Wild.ivyFrame(c, f, 'x', hd + 0.11, -1.3, hw, 1, -0.2, 5.2, ir, 0.8); }
    const D = (lx, lz) => { const [a, b] = f.toW(lx, lz); return { x: a, z: b }; }; return { kind: 'warehouse', x, z, theta, base: f.base, racks: racks.length, doors: [{ ...D(-4.0, -hd - 1.4), inside: f.toW(-4.0, -hd + 1.0) }, { ...D(4.2, -hd - 1.4), inside: f.toW(4.2, -hd + 1.0) }, { ...D(-2.1, hd + 1.4), inside: f.toW(-2.1, hd - 0.9) }], way: [f.toW(-4.0, -hd + 1.0), f.toW(-4.4, -0.9)], stair: [f.toW(sx, s0 - 0.4), f.toW(sx, mz + 0.7)], deck: f.base + my, office: f.toW(2.6, 4.6), floor: f.base + y };
  };
})();
