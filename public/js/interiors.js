// Round 11i (world generator 13): the insides of shops and services, finished. buildings.js asks here first for each
// room it furnishes; a room this file knows is laid out here, any other the older way. X carries the building's own
// helpers: X.place(piece, x, z, turn, tag) puts a piece down if it fits (clear of doors, windows and what is there) and
// returns its footprint; X.part draws a partition with doorways; X.add and X.colBox are for what is built in.
(() => {
  const Z = window.Z;
  const I = (Z.Interiors = {});
  // The rooms on a floor, front to back, from generator 13 on (null: the older plan).
  I.plan = (use, f, floors, rec) => {
    const top = (a) => a[Math.min(f, a.length - 1)];
    if (use === 'hospital') return top([['reception', 'er', 'ward'], ['theatre', 'ward', 'office'], ['ward', 'ward', 'storage']]);
    if (use === 'police') return top(rec.motor ? [['motor', 'cells'], ['dispatch', 'evidence', 'armory'], ['office', 'lockers', 'meeting']] : floors > 1 ? [['reception', 'cells', 'dispatch'], ['evidence', 'armory', 'office'], ['lockers', 'office', 'meeting']] : [['dispatch', 'cells', 'evidence']]);
    if (use === 'townhall' && !f && rec.motor) return ['vbay', 'hall']; // round 11j
    if (use === 'school') return top([['classroom', 'cafeteria', 'lab'], ['gym'], ['classroom', 'lockers', 'classroom']]);
    if (use === 'recenter' && f) return ['weights', 'lockers', 'office'];
    if (use === 'department') return f < 2 ? ['dept'] : null;
    if (use === 'library' && f) return ['study', 'stacks'];
    if (use === 'vetclinic' && !f) return ['reception', 'exam', 'groom'];
    return null;
  };
  // chain-link mesh you can see through
  function chainLink() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'); g.clearRect(0, 0, 128, 128); g.lineWidth = 3.4;
    for (const [c, o] of [['#5d6266', 1], ['#aab0b4', 0]]) { g.strokeStyle = c; for (let k = -4; k <= 8; k++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(k * 32 + o, s > 0 ? 0 : 128); g.lineTo(k * 32 + 128 + o, s > 0 ? 128 : 0); g.stroke(); } }
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, metalness: 0.4, alphaTest: 0.42, side: THREE.DoubleSide });
  }
  let mats = null;
  const MM = () => mats || (mats = {
    green: new THREE.MeshStandardMaterial({ color: Z.lc(0x4c7a3a), roughness: 0.9 }), red: new THREE.MeshStandardMaterial({ color: Z.lc(0xa8281c), roughness: 0.6 }), orange: new THREE.MeshStandardMaterial({ color: Z.lc(0xc97a1e), roughness: 0.8 }),
    yellow: new THREE.MeshStandardMaterial({ color: Z.lc(0xc9a82a), roughness: 0.7 }), blue: new THREE.MeshStandardMaterial({ color: Z.lc(0x2c4f78), roughness: 0.6 }), meat: new THREE.MeshStandardMaterial({ color: Z.lc(0x7a3228), roughness: 0.6 }), bag: new THREE.MeshStandardMaterial({ color: Z.lc(0xb9c2c6), roughness: 0.25, metalness: 0.1 }),
    chain: chainLink(),
    sludge: new THREE.MeshStandardMaterial({ color: Z.lc(0x22352f), roughness: 0.12, metalness: 0.1 }),
    plate: new THREE.MeshStandardMaterial({ color: Z.lc(0x20262b), roughness: 0.6 }), boxcar: new THREE.MeshStandardMaterial({ color: Z.lc(0x5e2e22), roughness: 0.8 }),
    screen: new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.05, 0.16, 0.12) }), mat: new THREE.MeshStandardMaterial({ color: Z.lc(0x2f5a4a), roughness: 0.95 }), blood: new THREE.MeshStandardMaterial({ color: Z.lc(0x3a0d0a), roughness: 0.35 }),
  });
  // the metal edges of a glass case d deep, from y0 to y1, and the goods' shelf inside it
  const caseFrame = (X, L, d, y0, y1) => { if (!X.fine) return []; const B = (a, b, c) => Z.Geo.bevelBox(a, b, c, 0.004, 1), S = X.M.steel, o = [], x = L / 2 - 0.012, z = d / 2 - 0.004; for (const sz of [-z, z]) { o.push([B(L, 0.022, 0.022), S, 0, y0 + 0.012, sz], [B(L, 0.022, 0.022), S, 0, y1, sz]); for (const sx of [-x, x]) o.push([B(0.022, y1 - y0, 0.022), S, sx, (y0 + y1) / 2, sz]); } for (const sx of [-x, x]) o.push([B(0.022, 0.022, d), S, sx, y1, 0]); o.push([B(L - 0.05, 0.008, d * 0.6), X.pane, 0, (y0 + y1) / 2, 0]); return o; };
  // Polish 3: two big things that were a few plain boxes, in the same outline
  // the vault: a stepped round door in a riveted frame, hinges as thick as an arm, locking bolts, a wheel and two dials
  function vaultDoor(X, x, y, z) {
    const M = X.M, L = Z.Geo.lathe, HP = Math.PI / 2, add = (g, m, px, py, pz, rx = 0, rz = 0) => { const o = X.add(g, m, x + px, y + py, z + pz); o.rotation.x = rx; o.rotation.z = rz; return o; }, bev = Z.Geo.bevelBox;
    for (const s of [-1, 1]) { add(bev(0.26, 2.16, 0.12, 0.015, 1), M.steel, s * 1.02, 0, -0.05); add(bev(1.8, 0.2, 0.12, 0.015, 1), M.steel, 0, s * 0.98, -0.05); }
    add(L([[0, 0], [0.90, 0], [0.90, 0.10], [0.86, 0.12], [0.86, 0.17], [0.80, 0.19], [0.80, 0.23], [0.66, 0.235], [0.65, 0.215], [0.30, 0.215], [0.29, 0.245], [0, 0.245]], 40), M.steel, 0, 0, 0, -HP);
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.2832; add(Z.Geo.sphere(0.018, 8, 5), M.iron, Math.cos(a) * 0.73, Math.sin(a) * 0.73, -0.236); }
    for (let k = 0; k < 10; k++) { const a = k / 10 * 6.2832 + 0.16; const o = add(Z.Geo.cylinder(0.028, 0.028, 0.32, 12), M.iron, Math.cos(a) * 0.46, Math.sin(a) * 0.46, -0.245, 0, a + HP); void o; add(bev(0.09, 0.07, 0.05, 0.008, 1), M.steel, Math.cos(a) * 0.55, Math.sin(a) * 0.55, -0.24, 0, a); }
    add(L([[0, 0], [0.09, 0], [0.09, 0.03], [0.05, 0.05], [0.05, 0.12], [0, 0.13]], 20), M.iron, 0, 0, -0.245, -HP); add(Z.Geo.torus(0.27, 0.018, 10, 36), M.steel, 0, 0, -0.345);
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.2832 + 0.3; add(Z.Geo.cylinder(0.013, 0.016, 0.24, 10), M.steel, Math.cos(a) * 0.15, Math.sin(a) * 0.15, -0.345, 0, a + HP); add(Z.Geo.sphere(0.03, 10, 8), M.iron, Math.cos(a) * 0.30, Math.sin(a) * 0.30, -0.345); }
    for (const s of [-1, 1]) { add(L([[0, 0], [0.075, 0], [0.075, 0.015], [0.05, 0.02], [0.045, 0.045], [0, 0.047]], 20), M.iron, s * 0.13, 0.38, -0.236, -HP); add(X.bx(0.006, 0.03, 0.004), X.fm.white, s * 0.13, 0.405, -0.286);
      add(Z.Geo.cylinder(0.075, 0.075, 0.42, 16), M.iron, -1.0, s * 0.55, -0.15); add(bev(0.42, 0.24, 0.07, 0.015, 1), M.steel, -0.80, s * 0.55, -0.19); for (const q of [-1, 1]) add(Z.Geo.cylinder(0.02, 0.02, 0.02, 6), M.iron, -0.68, s * 0.55 + q * 0.07, -0.232, HP); }
  }
  // the engine: a raked cab with doors and glass, roller shutters over the lockers, a pump panel, ladder, hose and beacons
  function fireEngine(X, tx, y, tz, W2, L) {
    const M = X.M, red = MM().red, white = X.fm.white, black = X.fm.black, HP = Math.PI / 2, H = W2 / 2, ch = M.steel, bev = (a, b, c, e = 0.012) => Z.Geo.bevelBox(a, b, c, e, 1);
    const A = (g, m, px, py, pz, rx = 0, ry = 0, rz = 0) => { const o = X.add(g, m, tx + px, y + py, tz + pz); o.rotation.set(rx, ry, rz); return o; };
    const lathe = (p, n = 16) => Z.Geo.lathe(p, n), z0 = -L / 2, zc = -L * 0.2, z1 = L / 2, R = 0.48, za = -L * 0.33, zb = L * 0.27;
    // the side view, cut out round the wheels and pushed through to the other side
    const prof = (pts, w, e = 0.02) => { const p = Z.Geo.path(); p.moveTo(-pts[0][0], pts[0][1]); for (const q of pts.slice(1)) p.lineTo(-q[0], q[1]); p.lineTo(-pts[0][0], pts[0][1]); const g = Z.Geo.extrude(p, { depth: w - e * 2, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 2 }); g.translate(0, 0, -w / 2 + e); g.rotateY(HP); return g; };
    const arc = (c, r, up = 0.48) => Array.from({ length: 11 }, (_, k) => { const a = Math.PI - k / 10 * Math.PI; return [c + Math.cos(a) * r, up + Math.sin(a) * r]; });
    A(prof([[z0 + 0.03, 0.62], [z0 + 0.03, 1.32], [z0 + 0.10, 1.42], [zc, 1.42], [zc, 0.62], ...arc(za, R + 0.1, 0.5).reverse()], W2), red, 0, 0, 0);
    A(prof([[z0 + 0.10, 1.42], [z0 + 0.32, 2.36], [z0 + 0.42, 2.44], [zc, 2.44], [zc, 1.42]], W2 * 0.965, 0.03), red, 0, 0, 0);
    A(prof([[zc + 0.05, 0.62], [zc + 0.05, 2.32], [z1 - 0.04, 2.32], [z1 - 0.04, 0.62], ...arc(zb, R + 0.1, 0.5).reverse()], W2, 0.015), red, 0, 0, 0);
    A(bev(W2 * 0.7, 0.3, L * 0.94), black, 0, 0.55, 0); // the frame underneath
    // cab glass: the raked screen in two halves, a window in each door, the crew window behind
    const rk = Math.atan2(0.22, 0.94); for (const s of [-1, 1]) A(bev(W2 * 0.43, 0.72, 0.02, 0.006), M.glass, s * W2 * 0.225, 1.90, z0 + 0.205, rk); A(bev(0.03, 0.78, 0.03, 0.006), black, 0, 1.90, z0 + 0.20, rk);
    const cl = zc - z0; for (const s of [-1, 1]) {
      const sx = s * (H * 0.965 + 0.002); A(bev(0.016, 0.62, cl * 0.30, 0.004), M.glass, sx, 1.88, z0 + cl * 0.42); A(bev(0.016, 0.62, cl * 0.24, 0.004), M.glass, sx, 1.88, z0 + cl * 0.80);
      for (const q of [0.235, 0.605, 0.965]) A(bev(0.008, 1.62, 0.014, 0.003), black, s * (H + 0.001), 1.5, z0 + cl * q); for (const q of [0.55, 0.90]) { A(bev(0.03, 0.03, 0.16, 0.008), ch, s * (H + 0.02), 1.30, z0 + cl * q); }
      A(Z.Geo.cylinder(0.012, 0.012, 0.75, 10), ch, s * (H + 0.045), 1.62, z0 + cl * 0.635); A(bev(0.30, 0.05, cl * 0.34, 0.01), ch, s * (H - 0.10), 0.46, z0 + cl * 0.86); // grab rail, step
      A(bev(0.10, 0.36, 0.19, 0.03), black, s * (H + 0.15), 1.86, z0 + 0.28, 0, s * 0.25); A(bev(0.17, 0.30, 0.008, 0.002), ch, s * (H + 0.155), 1.86, z0 + 0.385, 0, s * 0.25); A(Z.Geo.cylinder(0.012, 0.012, 0.24, 8), black, s * (H + 0.05), 2.0, z0 + 0.28, 0, 0, HP);
      // reflective stripe the whole way along
      A(bev(0.008, 0.15, cl - 0.12, 0.002), white, s * (H + 0.002), 1.13, z0 + cl / 2 + 0.03); A(bev(0.008, 0.15, z1 - zc - 0.12, 0.002), white, s * (H + 0.002), 1.13, (zc + z1) / 2); A(bev(0.009, 0.03, cl - 0.12, 0.002), MM().yellow, s * (H + 0.003), 1.03, z0 + cl / 2 + 0.03); A(bev(0.009, 0.03, z1 - zc - 0.12, 0.002), MM().yellow, s * (H + 0.003), 1.03, (zc + z1) / 2);
      // lockers behind roller shutters: slats, a lift bar, a frame
      const n = 3, a0 = zc + 0.62, sp = (z1 - 0.14 - a0) / n; for (let k = 0; k < n; k++) { const m = a0 + sp * (k + 0.5), low = Math.abs(m - zb) < R + sp * 0.4 ? 1.24 : 0.74, hh = 2.18 - low, w = sp - 0.09; A(bev(0.012, hh + 0.07, w + 0.06, 0.004), ch, s * H, low + hh / 2, m); const q = Math.round(hh / 0.075); for (let i = 0; i < q; i++) A(bev(0.022, hh / q * 0.86, w, 0.008), ch, s * (H + 0.012), low + (i + 0.5) * hh / q, m); A(Z.Geo.cylinder(0.012, 0.012, w * 0.8, 8), black, s * (H + 0.04), low + 0.09, m, HP); }
      // the pump panel between cab and lockers: dials, valves, capped outlets
      const pz = zc + 0.33; A(bev(0.02, 1.30, 0.50, 0.006), black, s * (H + 0.002), 1.52, pz); for (let i = 0; i < 6; i++) { const u = (i % 3 - 1) * 0.15, v = 1.98 - ((i / 3) | 0) * 0.17; A(lathe([[0, 0], [0.062, 0], [0.062, 0.018], [0.052, 0.022], [0.052, 0.014], [0, 0.014]], 18), ch, s * (H + 0.012), v, pz + u, 0, 0, -s * HP); A(Z.Geo.cylinder(0.05, 0.05, 0.003, 16), white, s * (H + 0.028), v, pz + u, 0, 0, HP); A(X.bx(0.003, 0.04, 0.005), black, s * (H + 0.031), v + 0.012, pz + u, i * 0.8 - 1.6); }
      for (let i = 0; i < 3; i++) { const u = (i - 1) * 0.15; A(bev(0.05, 0.10, 0.02, 0.006), i === 1 ? MM().yellow : red, s * (H + 0.035), 1.58, pz + u); A(Z.Geo.cylinder(0.008, 0.008, 0.06, 6), ch, s * (H + 0.02), 1.55, pz + u, 0, 0, HP); } for (const u of [-0.12, 0.12]) A(lathe([[0.05, 0], [0.05, 0.05], [0.066, 0.055], [0.066, 0.10], [0.03, 0.11], [0, 0.11]], 14), ch, s * (H + 0.01), 1.30, pz + u, 0, 0, -s * HP);
      // wheels, arches, lamps along the side
      for (const zq of [za, zb]) { const wg = Z.CarBody && Z.CarBody.wheel && M.carTrim ? Z.CarBody.wheel('pickup', false, false) : null; if (wg) { if (!wg.boundingBox) wg.computeBoundingBox(); const wr = wg.boundingBox.max.y || 0.36, o = A(wg, M.carTrim, s * (H - 0.10), R, zq, 0, s * HP); o.scale.setScalar(R / wr); } else A(Z.Geo.cylinder(R, R, 0.3, 24), M.rubber, s * (H - 0.12), R, zq, 0, 0, HP);
        const lip = Z.Geo.torus(R + 0.10, 0.022, 8, 24, Math.PI); A(lip, ch, s * (H + 0.004), 0.5, zq, 0, HP); }
      for (let k = 0; k < 4; k++) A(bev(0.02, 0.05, 0.09, 0.008), MM().orange, s * (H + 0.006), 0.70, z0 + L * (0.31 + k * 0.10));
    }
    // the face: grille, lamps, bumper with its siren and tow eyes
    A(bev(W2 * 0.52, 0.42, 0.03, 0.01), black, 0, 1.03, z0 + 0.02); for (let k = 0; k < 5; k++) A(bev(W2 * 0.50, 0.03, 0.03, 0.008), ch, 0, 0.88 + k * 0.075, z0 + 0.006); for (const s of [-1, 1]) { A(bev(0.30, 0.34, 0.03, 0.012), ch, s * (H - 0.20), 1.03, z0 + 0.02); for (const q of [0.085, -0.075]) A(lathe([[0, 0.03], [0.045, 0.022], [0.066, 0], [0.072, -0.01]], 18), white, s * (H - 0.20), 1.03 + q, z0 + 0.0, -HP); A(bev(0.12, 0.05, 0.03, 0.01), MM().orange, s * (H - 0.09), 1.27, z0 + 0.03); }
    A(bev(W2 + 0.02, 0.26, 0.20, 0.03), ch, 0, 0.60, z0 + 0.02); A(lathe([[0, 0.05], [0.07, 0.05], [0.10, 0.02], [0.105, 0]], 20), ch, -W2 * 0.22, 0.62, z0 - 0.08, -HP); for (const s of [-1, 1]) A(Z.Geo.torus(0.04, 0.012, 8, 16), black, s * W2 * 0.33, 0.55, z0 - 0.09); A(bev(0.34, 0.11, 0.006, 0.002), white, W2 * 0.12, 0.60, z0 - 0.084);
    // roof: beacons, ladder on its gantry, hose flaked in its bed, the monitor
    A(bev(W2 * 0.74, 0.05, 0.28, 0.012), ch, 0, 2.47, z0 + 0.62); for (const s of [-1, 1]) A(bev(W2 * 0.26, 0.10, 0.24, 0.03), MM().blue, s * W2 * 0.225, 2.53, z0 + 0.62); A(bev(W2 * 0.16, 0.10, 0.22, 0.03), white, 0, 2.53, z0 + 0.62);
    const l0 = zc + 0.1, l1 = z1 - 0.1, lx = W2 * 0.24; for (const s of [-1, 1]) A(bev(0.035, 0.07, l1 - l0, 0.008), ch, lx + s * 0.2, 2.49, (l0 + l1) / 2); for (let k = 0, n = Math.round((l1 - l0) / 0.28); k <= n; k++) A(Z.Geo.cylinder(0.014, 0.014, 0.4, 8), ch, lx, 2.49, l0 + 0.06 + (l1 - l0 - 0.12) * k / n, 0, 0, HP); for (const q of [0.25, 0.75]) A(bev(0.5, 0.10, 0.05, 0.01), black, lx, 2.38, l0 + (l1 - l0) * q);
    for (let k = 0; k < 7; k++) A(bev(0.075, 0.07 + (k % 3) * 0.012, (l1 - l0) * 0.62, 0.025), k % 2 ? M.fabricB : M.fabric, -W2 * 0.42 + k * 0.085, 2.36, (l0 + l1) / 2 + 0.35); A(lathe([[0.09, 0], [0.09, 0.03], [0.05, 0.05], [0.05, 0.12]], 16), ch, -W2 * 0.2, 2.32, l0 + 0.18); A(lathe([[0.05, 0], [0.045, 0.2], [0.032, 0.42], [0.04, 0.46]], 14), red, -W2 * 0.2, 2.46, l0 + 0.22, -1.2);
    // the back: shutter, steps, lamps, a ladder up to the hose
    A(bev(W2 * 0.62, 1.2, 0.02, 0.006), ch, 0, 1.55, z1 - 0.03); for (let i = 0; i < 15; i++) A(bev(W2 * 0.60, 0.066, 0.022, 0.008), ch, 0, 0.99 + i * 0.079, z1 - 0.02); A(bev(W2, 0.06, 0.30, 0.012), ch, 0, 0.52, z1 - 0.02); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) A(bev(0.14, 0.10, 0.03, 0.014), i === 1 ? MM().orange : i ? white : red, s * (H - 0.14), 0.82 + i * 0.13, z1 - 0.025);
  }

  I.mats = MM;

  // ---------------------------------------------------------------- pieces
  const P = {
    // a cooking line: grill with a hood, two fryers, a steel prep table
    grill: (X, L) => X.grp([[X.bx(L, 0.9, 0.7), X.M.steel, 0, 0.45, 0], [X.bx(L * 0.45, 0.03, 0.55), X.fm.black, -L * 0.24, 0.92, 0], [X.bx(L * 0.2, 0.1, 0.5), X.fm.black, L * 0.14, 0.9, 0], [X.bx(L * 0.2, 0.1, 0.5), X.fm.black, L * 0.37, 0.9, 0], [X.bx(L * 0.12, 0.05, 0.4), X.M.steel, L * 0.14, 0.96, 0.05], [X.bx(L * 0.12, 0.05, 0.4), X.M.steel, L * 0.37, 0.96, 0.05], [X.bx(L, 0.4, 0.8), X.M.steel, 0, 2.1, 0], [X.bx(L, 1.0, 0.03), X.M.steel, 0, 1.4, -0.36]]),
    prep: (X, L) => X.grp([[X.bx(L, 0.04, 0.7), X.M.steel, 0, 0.9, 0], [X.bx(L - 0.1, 0.03, 0.6), X.M.steel, 0, 0.25, 0], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [X.bx(0.05, 0.9, 0.05), X.M.steel, a * (L / 2 - 0.06), 0.45, b * 0.3])]),
    screenDesk: (X) => X.grp([[X.bx(1.3, 0.04, 0.7), X.M.wood, 0, 0.74, 0], [X.bx(0.04, 0.72, 0.66), X.M.wood, -0.63, 0.36, 0], [X.bx(0.04, 0.72, 0.66), X.M.wood, 0.63, 0.36, 0], [X.bx(0.46, 0.32, 0.03), X.fm.black, 0, 1.02, -0.15], [X.bx(0.42, 0.28, 0.005), MM().screen, 0, 1.02, -0.132], [X.bx(0.06, 0.12, 0.06), X.fm.black, 0, 0.82, -0.17], [X.bx(0.42, 0.02, 0.14), X.fm.black, 0, 0.77, 0.12]]),
    gurney: (X) => X.grp([[X.bx(0.7, 0.1, 1.9), X.fm.white, 0, 0.8, 0], [X.bx(0.66, 0.08, 0.35), X.M.fabricB, 0, 0.89, -0.7], [X.bx(0.6, 0.04, 1.7), X.M.steel, 0, 0.35, 0], ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [X.bx(0.04, 0.72, 0.04), X.M.steel, a * 0.3, 0.38, b * 0.8]), [X.bx(0.02, 0.2, 1.2), X.M.steel, 0.36, 0.95, 0], [X.bx(0.02, 0.2, 1.2), X.M.steel, -0.36, 0.95, 0]]),
    drip: (X) => X.grp([[Z.Geo.cylinder(0.015, 0.015, 1.8, 6), X.M.steel, 0, 0.9, 0], [Z.Geo.cylinder(0.2, 0.22, 0.04, 10), X.M.steel, 0, 0.03, 0], [X.bx(0.12, 0.2, 0.05), MM().bag, 0.08, 1.65, 0]]),
    monitor: (X) => X.grp([[X.bx(0.5, 0.9, 0.45), X.fm.white, 0, 0.5, 0], [X.bx(0.45, 0.34, 0.12), X.fm.black, 0, 1.2, 0], [X.bx(0.4, 0.28, 0.01), MM().screen, 0, 1.2, 0.066]]),
    crateStand: (X, mat) => X.grp([[X.bx(1.3, 0.6, 0.9), X.M.wood, 0, 0.3, 0], [X.bx(1.3, 0.1, 0.95), X.M.wood, 0, 0.72, 0, 0.28], ...Array.from({ length: 15 }, (_, i) => [Z.Geo.sphere(0.075, 6, 5), mat, -0.5 + (i % 5) * 0.25, 0.86 - ((i / 5) | 0) * 0.08 + 0.02, -0.28 + ((i / 5) | 0) * 0.28])]),
    clothesRail: (X, L, bagged) => X.grp([[X.bx(L, 0.035, 0.035), X.M.steel, 0, 1.75, 0], [X.bx(0.04, 1.75, 0.5), X.M.steel, -L / 2 + 0.02, 0.87, 0], [X.bx(0.04, 1.75, 0.5), X.M.steel, L / 2 - 0.02, 0.87, 0], ...Array.from({ length: Math.floor((L - 0.3) / 0.16) }, (_, i) => [X.bx(0.09, 0.8 + (i * 7 % 5) * 0.09, 0.46), bagged && i % 3 ? MM().bag : i % 2 ? X.M.fabric : X.M.fabricB, -L / 2 + 0.22 + i * 0.16, 1.7 - (0.8 + (i * 7 % 5) * 0.09) / 2, 0])]),
    glassCase: (X, L) => X.grp([[X.bx(L, 0.55, 0.55), X.fm.white, 0, 0.28, 0], [X.bx(L, 0.45, 0.55), X.pane, 0, 0.78, 0], [X.bx(L + 0.02, 0.03, 0.58), X.fine ? X.pane : X.M.steel, 0, 1.02, 0], ...caseFrame(X, L, 0.55, 0.55, 1.02)]),
    carrel: (X) => X.grp([[X.bx(1.0, 0.04, 0.6), X.M.wood, 0, 0.74, 0], [X.bx(1.0, 1.2, 0.04), X.M.wood, 0, 0.6, -0.3], [X.bx(0.04, 1.2, 0.6), X.M.wood, -0.5, 0.6, 0], [X.bx(0.04, 1.2, 0.6), X.M.wood, 0.5, 0.6, 0]]),
    benchPress: (X) => X.grp([[X.bx(0.35, 0.1, 1.2), X.fm.black, 0, 0.45, 0.1], [X.bx(0.08, 0.42, 0.08), X.M.steel, 0, 0.21, 0.55], [X.bx(0.08, 0.42, 0.08), X.M.steel, 0, 0.21, -0.35], [X.bx(0.06, 1.1, 0.06), X.M.steel, -0.55, 0.55, -0.45], [X.bx(0.06, 1.1, 0.06), X.M.steel, 0.55, 0.55, -0.45], [Z.Geo.cylinder(0.015, 0.015, 1.7, 6), X.M.steel, 0, 1.08, -0.42, 0, 0, Math.PI / 2], [Z.Geo.cylinder(0.2, 0.2, 0.07, 14), X.fm.black, -0.75, 1.08, -0.42, 0, 0, Math.PI / 2], [Z.Geo.cylinder(0.2, 0.2, 0.07, 14), X.fm.black, 0.75, 1.08, -0.42, 0, 0, Math.PI / 2]]),
    dumbbells: (X) => X.grp([[X.bx(1.8, 0.05, 0.35), X.M.steel, 0, 0.45, 0], [X.bx(1.8, 0.05, 0.35), X.M.steel, 0, 0.85, -0.1], [X.bx(0.05, 0.9, 0.4), X.M.steel, -0.88, 0.45, 0], [X.bx(0.05, 0.9, 0.4), X.M.steel, 0.88, 0.45, 0], ...Array.from({ length: 12 }, (_, i) => [Z.Geo.cylinder(0.07 + (i % 6) * 0.008, 0.07 + (i % 6) * 0.008, 0.24, 10), X.fm.black, -0.7 + (i % 6) * 0.28, i < 6 ? 0.55 : 0.95, i < 6 ? 0 : -0.1, Math.PI / 2, 0, 0])]),
    treadmill: (X) => X.grp([[X.bx(0.75, 0.16, 1.7), X.fm.black, 0, 0.12, 0], [X.bx(0.05, 1.15, 0.05), X.M.steel, -0.34, 0.65, -0.72, 0.12], [X.bx(0.05, 1.15, 0.05), X.M.steel, 0.34, 0.65, -0.72, 0.12], [X.bx(0.75, 0.25, 0.08), X.fm.black, 0, 1.25, -0.8]]),
    labBench: (X, L) => X.grp([[X.bx(L, 0.86, 0.8), X.fm.white, 0, 0.43, 0], [X.bx(L + 0.06, 0.05, 0.86), X.fm.black, 0, 0.89, 0]]),
    tub: (X) => X.grp([[X.bx(1.3, 0.1, 0.7), X.M.steel, 0, 0.55, 0], [X.bx(1.3, 0.4, 0.04), X.M.steel, 0, 0.8, 0.33], [X.bx(1.3, 0.55, 0.04), X.M.steel, 0, 0.87, -0.33], [X.bx(0.04, 0.4, 0.7), X.M.steel, -0.63, 0.8, 0], [X.bx(0.04, 0.4, 0.7), X.M.steel, 0.63, 0.8, 0], [X.bx(1.1, 0.5, 0.5), X.M.steel, 0, 0.25, 0], [Z.Geo.cylinder(0.018, 0.018, 0.5, 6), X.M.steel, 0.4, 1.3, -0.3]]),
    forklift: (X) => X.grp([[X.bx(1.05, 0.7, 1.5), MM().yellow, 0, 0.6, 0.25], [X.bx(0.95, 0.5, 0.35), X.fm.black, 0, 0.85, 0.95], [X.bx(0.5, 0.12, 0.45), X.fm.black, 0, 1.0, 0.3], [X.bx(0.5, 0.45, 0.1), X.fm.black, 0, 1.25, 0.55], ...[[-1, -0.35], [1, -0.35], [-1, 0.75], [1, 0.75]].map(([a, b]) => [X.bx(0.05, 1.2, 0.05), X.fm.black, a * 0.48, 1.5, b]), [X.bx(1.05, 0.05, 1.2), X.fm.black, 0, 2.1, 0.2], [X.bx(0.08, 2.1, 0.12), X.M.steel, -0.3, 1.1, -0.58], [X.bx(0.08, 2.1, 0.12), X.M.steel, 0.3, 1.1, -0.58], [X.bx(0.12, 0.05, 1.0), X.M.steel, -0.25, 0.12, -1.1], [X.bx(0.12, 0.05, 1.0), X.M.steel, 0.25, 0.12, -1.1], ...[[-1, -0.25], [1, -0.25], [-1, 0.75], [1, 0.75]].map(([a, b]) => [Z.Geo.cylinder(0.27, 0.27, 0.2, 14), X.M.rubber, a * 0.45, 0.27, b, 0, 0, Math.PI / 2])]),
    plants: (X, i) => X.grp([[X.bx(1.6, 0.05, 0.7), X.M.wood, 0, 0.7, 0], [X.bx(0.06, 0.7, 0.6), X.M.wood, -0.72, 0.35, 0], [X.bx(0.06, 0.7, 0.6), X.M.wood, 0.72, 0.35, 0], ...Array.from({ length: 8 }, (_, k) => [Z.Geo.cylinder(0.09, 0.07, 0.15, 8), X.M.brick, -0.6 + (k % 4) * 0.4, 0.8, k < 4 ? -0.17 : 0.17]), ...Array.from({ length: 8 }, (_, k) => [Z.Geo.sphere(0.12 + ((k * 3 + i) % 3) * 0.02, 6, 5), (k + i) % 3 ? X.fm.leaf : MM().green, -0.6 + (k % 4) * 0.4, 0.97, k < 4 ? -0.17 : 0.17])]),
    atm: (X) => X.grp([[X.bx(0.7, 1.55, 0.6), MM().blue, 0, 0.78, 0], [X.bx(0.42, 0.3, 0.02), MM().screen, 0, 1.25, 0.305], [X.bx(0.5, 0.06, 0.18), X.M.steel, 0, 0.95, 0.35], [X.bx(0.3, 0.03, 0.02), X.fm.black, 0, 0.8, 0.305]]),
    safe: (X) => X.grp([[X.bx(0.8, 1.2, 0.7), X.M.iron, 0, 0.6, 0], [X.bx(0.66, 1.05, 0.04), X.M.steel, 0, 0.62, 0.36], [Z.Geo.cylinder(0.1, 0.1, 0.05, 12), X.fm.black, 0.12, 0.7, 0.4, Math.PI / 2, 0, 0]]),
    longTable: (X, L) => X.grp([[X.bx(L, 0.05, 0.75), X.fm.white, 0, 0.73, 0], [X.bx(0.08, 0.7, 0.5), X.M.steel, -L / 2 + 0.3, 0.36, 0], [X.bx(0.08, 0.7, 0.5), X.M.steel, L / 2 - 0.3, 0.36, 0], [X.bx(L, 0.05, 0.28), X.M.wood, 0, 0.44, 0.62], [X.bx(L, 0.05, 0.28), X.M.wood, 0, 0.44, -0.62], [X.bx(0.06, 0.42, 1.3), X.M.steel, -L / 2 + 0.3, 0.21, 0], [X.bx(0.06, 0.42, 1.3), X.M.steel, L / 2 - 0.3, 0.21, 0]]),
    vending: (X) => X.grp([[X.bx(0.95, 1.85, 0.75), MM().red, 0, 0.93, 0], [X.bx(0.6, 1.3, 0.02), X.M.glass, -0.12, 1.1, 0.385], [X.bx(0.14, 0.4, 0.02), X.fm.black, 0.35, 1.15, 0.385]], 'vending'),
  };
  I.P = P;

  // ---------------------------------------------------------------- rooms. true: done here
  const R = {
    aisles(X) {
      const { x0, x1, z0, z1, cz, w, d, place } = X, F = X.furn;
      if (X.use === 'pharmacy') {
        // the prescription counter across the back, the dispensary's shelves behind it, a door in the partition
        const pz = z1 - 1.9, gap = x0 + 0.95; X.part('x', pz, x0, x1, [[gap - 0.5, gap + 0.5]], { h: 1.05, top: 2.3 }); X.back(pz);
        X.sign('PHARMACY', (gap + x1) / 2, X.y + 2.5, pz - 0.06, Math.min(2.8, w - 2), 0.4, Math.PI, MM().green);
        for (let i = 0; i < 3; i++) { const sh = place(F.shelf(1.5), gap + 2.1 + i * 1.6, z1 - 0.26, Math.PI, 'shelf'); if (sh) { sh.tier = 2; if (i < 2) X.lootOn(sh, -0.75); } }
        for (let i = 0; i < 3; i++) { const sx = x0 + 1.5 + i * 1.9; if (sx > x1 - 1.8) break; const sh = place(F.shelf(Math.min(3.6, d - 6)), sx, cz - 0.4, Math.PI / 2, 'shelf'); if (sh && i === 1) { sh.tier = 1; X.lootOn(sh, -0.75); } }
        const ck = place(F.counter(1.6), x0 + 1.3, z0 + 1.4, 0, 'counter'); if (ck) X.lootOn(ck);
        for (let i = 0; i < 3; i++) place(F.chair(), x1 - 0.4, pz - 0.6 - i * 0.6, -Math.PI / 2, 'chair');
        return true;
      }
      // a grocery: produce stands in the front, aisles, a meat counter along the back, checkouts by the door
      const fr = [MM().red, MM().green, MM().orange, MM().yellow];
      for (let i = 0; i < 4; i++) { const px = x0 + 0.8 + (i % 2) * 1.5, pz = z0 + 1.2 + ((i / 2) | 0) * 1.15; place(P.crateStand(X, fr[i]), px, pz, 0, 'crate'); }
      const L = Math.min(w - 1.4, 4.6), mc = place(X.grp([[X.bx(L, 0.8, 0.8), X.fm.white, 0, 0.4, 0], [X.bx(L, 0.4, 0.75), X.pane, 0, 1.0, 0], [X.bx(L, 0.04, 0.8), X.M.steel, 0, 1.22, 0], ...caseFrame(X, L, 0.75, 0.8, 1.2), ...Array.from({ length: Math.floor(L / 0.45) }, (_, i) => [X.bx(0.3, 0.08, 0.4), MM().meat, -L / 2 + 0.3 + i * 0.45, 0.86, 0])]), x0 + 0.4 + L / 2, z1 - 1.35, Math.PI, 'counter'); if (mc) { mc.tier = 1; X.lootOn(mc); X.sign('MEAT', (mc.x0 + mc.x1) / 2, X.y + 2.2, z1 - 0.06, 1.6, 0.4, Math.PI, MM().red); }
      for (let i = 0; i < 4; i++) { const sx = x0 + 1.4 + i * 1.8; if (sx > x1 - 1.4) break; const sh = place(F.shelf(Math.min(3.6, d - 6.4)), sx, cz + 0.5, Math.PI / 2, 'shelf'); if (sh && i % 2 === 0) { sh.tier = 1; X.lootOn(sh, -0.75); } }
      for (let i = 0; i < 2; i++) { const ck = place(X.grp([[X.bx(0.7, 0.9, 1.9), X.M.wood, 0, 0.45, 0], [X.bx(0.5, 0.02, 1.2), X.fm.black, 0, 0.91, -0.25], [X.bx(0.35, 0.3, 0.3), X.fm.black, 0, 1.05, 0.7]], 'checkout'), x1 - 1.7 - i * 1.55, z0 + 1.6, 0, 'counter'); if (ck && !i) X.lootOn(ck); }
      place(F.freezer(), x1 - 0.8, z1 - 0.45, Math.PI, 'freezer');
      return true;
    },
    bank(X) {
      const { x0, x1, z0, z1, cx, w, d, place } = X, F = X.furn;
      // a cash-machine lobby behind glass by the front, the teller line, the manager's glass office, the vault
      const lz = z0 + 2.1, lx = x0 + 2.4; X.part('x', lz, x0, lx, [], { mat: X.M.glass, cm: 'glass' }); X.part('z', lx, z0, lz, [[z0 + 0.7, z0 + 1.7]], { mat: X.M.glass, cm: 'glass' });
      for (let i = 0; i < 2; i++) { const a = place(P.atm(X), x0 + 0.65 + i * 1.0, lz - 0.38, Math.PI, 'cabinet'); if (a && !i) { a.tier = 1; X.lootOn(a); } }
      const tl = Math.min(w - 2.0, 4.6), tz = z1 - 3.0, tc = place(X.grp([[X.bx(tl, 1.1, 0.6), X.M.wood, 0, 0.55, 0], [X.bx(tl, 0.9, 0.03), X.pane, 0, 1.55, 0], ...[0, 1, 2, 3].map(k => [X.bx(0.04, 0.9, 0.3), X.M.steel, -tl / 2 + k * tl / 3, 1.55, 0])]), x1 - 0.2 - tl / 2, tz, 0, 'counter'); if (tc) { tc.tier = 1; X.lootOn(tc); }
      const ox = x0 + 2.7, oz = z1 - 2.7; X.part('x', oz, x0, ox, [[ox - 1.15, ox - 0.2]], { mat: X.M.glass, cm: 'glass' }); X.part('z', ox, oz, z1, [], { mat: X.M.glass, cm: 'glass' });
      const dk = place(F.desk(), x0 + 1.0, z1 - 1.4, Math.PI / 2, 'desk'); if (dk) { place(F.chair(), dk.x0 - 0.3 > x0 ? dk.x0 - 0.3 : dk.x1 + 0.35, z1 - 1.4, -Math.PI / 2, 'chair'); dk.tier = 1; X.lootOn(dk); } place(F.cabinet(), x0 + 0.35, z1 - 0.35, Math.PI, 'cabinet');
      const vx = (ox + x1) / 2 + 0.3; if (X.fine) vaultDoor(X, vx, X.y + 1.1, z1 - 0.03); else { X.add(Z.Geo.cylinder(0.9, 0.9, 0.25, 20), X.M.steel, vx, X.y + 1.1, z1 - 0.15).rotation.x = Math.PI / 2; X.add(Z.Geo.torus(0.32, 0.03, 8, 18), X.M.iron, vx, X.y + 1.1, z1 - 0.34); for (const a of [0, 1.05, 2.1]) X.add(X.bx(0.6, 0.04, 0.04), X.M.iron, vx, X.y + 1.1, z1 - 0.33).rotation.z = a; }
      X.lootAt(vx, z1 - 0.8, X.y + 0.03, 2);
      for (let i = 0; i < 4; i++) X.add(Z.Geo.cylinder(0.02, 0.02, 0.95, 6), X.M.steel, x1 - 0.9 - i * 0.9, X.y + 0.48, tz - 1.4); // the queue's posts
      return true;
    },
    diner(X) {
      const { x0, x1, z0, z1, cx, w, d, place } = X, F = X.furn;
      // the kitchen behind a partition at the back, with a serving hatch; its walk-in freezer in the corner
      const kz = z1 - 2.7, door = [x1 - 1.55, x1 - 0.55], cold = w > 5.4; X.part('x', kz, x0, x1, [door], { hatch: [x0 + (cold ? 1.9 : 0.3), door[0] - 0.4] }); X.back(kz);
      const fx = cold ? x0 + 1.7 : x0; if (cold) { X.part('z', fx, kz, z1, [[kz + 0.3, kz + 1.25]], { mat: X.M.steel, cm: 'metal' }); // the walk-in
      const fs = place(F.shelf(1.3), x0 + 0.26, z1 - 0.95, Math.PI / 2, 'shelf'); if (fs) { fs.tier = 1; X.lootOn(fs, -0.75); } place(F.shelf(0.9), x0 + 0.95, z1 - 0.26, Math.PI, 'shelf');
      X.add(X.bx(0.05, 2.0, 0.9), X.M.steel, fx + 0.45, X.y + 1.02, kz + 0.28, 0).rotation.y = Math.PI / 2 - 0.25; } // its door, open
      const gl = Math.min(2.4, x1 - fx - 2.2), gr = place(P.grill(X, gl), fx + 0.25 + gl / 2, z1 - 0.42, Math.PI, 'stove'); void gr;
      place(P.prep(X, 1.4), (fx + door[0]) / 2 + 0.2, kz + 1.05, 0, 'table');
      // out front: counter with stools (or the order counter with lit menu boards), booths, tables
      const L = Math.min(w - 2.6, 3.6), ct = place(F.counter(L), x0 + 0.4 + L / 2, kz - 0.75, 0, 'counter'); if (ct) { ct.tier = 1; X.lootOn(ct); }
      if (X.use === 'fastfood') { for (let i = 0; i < 3; i++) { const mx = x0 + 0.9 + i * 1.15; if (mx > x1 - 0.8) break; X.add(X.bx(1.05, 0.55, 0.06), X.fm.black, mx, X.y + 2.45, kz - 0.09); for (let k = 0; k < 4; k++) X.add(X.bx(0.75, 0.04, 0.01), X.fm.white, mx, X.y + 2.27 + k * 0.12, kz - 0.125); } if (ct) X.add(X.bx(0.3, 0.25, 0.25), X.fm.black, ct.x0 + 0.5, X.y + 1.1, kz - 0.75); }
      else if (ct) for (let i = 0; i < 5; i++) place(F.stool(), ct.x0 + 0.4 + i * (ct.x1 - ct.x0 - 0.8) / 4, ct.z0 - 0.4, 0, 'stool');
      for (let i = 0; i < 3; i++) { const bz = z0 + 1.1 + i * 1.75; if (bz > kz - 2.2) break; place(F.booth(), x0 + 0.95, bz, Math.PI / 2, 'booth'); }
      const tb = place(F.table(0.8, 0.8, 0.76), cx + 0.6, (z0 + kz) / 2 - 0.3, 0, 'table'); if (tb) for (const sd of [-1, 1]) place(F.chair(), (tb.x0 + tb.x1) / 2 + sd * 0.7, (tb.z0 + tb.z1) / 2, sd > 0 ? -Math.PI / 2 : Math.PI / 2, 'chair');
      return true;
    },
    dept(X) {
      const { x0, x1, z0, z1, w, place } = X, F = X.furn, e = X.rec.esc;
      if (X.f === 0) { // cosmetics by the door: glass counters in a square, mirrors
        for (const [a, b, t] of [[0, -0.75, 0], [0, 0.75, Math.PI], [-0.95, 0, Math.PI / 2]]) { const cs = place(P.glassCase(X, 1.3), x0 + 2.0 + a, z0 + 2.0 + b, t, 'counter'); if (cs && b < 0) { cs.tier = 1; X.lootOn(cs); } }
        for (let k = 0; k < 2; k++) X.add(X.bx(0.6, 0.9, 0.03), X.M.glass, x0 + 1.2 + k * 0.9, X.y + 1.7, z0 + 0.05);
      }
      const mats = []; for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) { const px = x0 + 0.95 + i * 2.15, pz = z0 + (X.f ? 1.4 : 4.0) + row * 1.6; if (px > x1 - 1.5 || pz > z1 - 0.7) continue; const rl = place(P.clothesRail(X, 1.35), px, pz, 0, 'rack'); if (rl) mats.push(rl); }
      if (mats[1]) { mats[1].tier = 1; X.lootAt((mats[1].x0 + mats[1].x1) / 2, mats[1].z1 + 0.25, X.y + 0.02, 1); }
      for (let k = 0; k < 3; k++) place(X.grp([[Z.Geo.cylinder(0.12, 0.15, 0.6, 8), X.fm.white, 0, 1.3, 0], [Z.Geo.sphere(0.12, 8, 6), X.fm.white, 0, 1.75, 0], [Z.Geo.cylinder(0.07, 0.06, 0.55, 6), k % 2 ? X.M.fabric : X.M.fabricB, 0, 0.75, 0], [Z.Geo.cylinder(0.03, 0.03, 1.0, 6), X.M.steel, 0, 0.5, 0], [Z.Geo.cylinder(0.2, 0.2, 0.03, 10), X.M.steel, 0, 0.02, 0]], 'dummy'), x1 - 0.6, z0 + 1.2 + k * 0.9, 0, 'plant');
      const ct = place(F.counter(1.6), x1 - 0.6, z1 - 1.5, -Math.PI / 2, 'counter'); if (ct) X.lootOn(ct);
      void e; return true;
    },
    pawn(X) {
      const { x0, x1, z0, z1, cx, w, d, place } = X, F = X.furn;
      // a back office behind a locked door: a safe, a desk, the good stuff
      const oz = z1 - 2.6, dx = x1 - 0.95; X.part('x', oz, x0, x1, [[dx - 0.47, dx + 0.47]]); X.back(oz); X.lockedDoor('x', oz, dx, 'Locked Office Door', 150);
      const sf = place(P.safe(X), x0 + 0.5, z1 - 0.5, Math.PI, 'cabinet'); if (sf) { sf.tier = 2; X.lootOn(sf); } const dk = place(F.desk(), x0 + 2.2, z1 - 0.8, Math.PI, 'desk'); if (dk) { dk.tier = 2; X.lootOn(dk); }
      for (let i = 0; i < 3; i++) { const cs = place(P.glassCase(X, 1.4), x0 + 1.0 + i * 1.5, oz - 1.2, 0, 'counter'); if (cs && i === 1) { cs.tier = 1; X.lootOn(cs); } }
      for (let i = 0; i < 2; i++) { const sh = place(F.shelf(Math.min(2.2, d - 4.6)), i ? x0 + 0.28 : x1 - 0.28, (z0 + oz) / 2 - 0.2, i ? Math.PI / 2 : -Math.PI / 2, 'shelf'); if (sh && !i) X.lootOn(sh, -0.75); }
      for (let i = 0; i < 4; i++) { const gx = x0 + 0.8 + i * 0.65; X.add(Z.Geo.cylinder(0.17, 0.2, 0.09, 12), X.M.wood, gx, X.y + 1.55, oz - 0.1).rotation.x = Math.PI / 2; X.add(X.bx(0.05, 0.65, 0.04), X.M.wood, gx, X.y + 1.98, oz - 0.1); } // guitars on the wall
      return true;
    },
    cleaner(X) {
      const { x0, x1, z0, z1, cx, w, d, place } = X, F = X.furn;
      const ct = place(F.counter(Math.min(3.0, w - 2.0)), x0 + 1.9, z0 + 1.7, 0, 'counter'); if (ct) { ct.tier = 1; X.lootOn(ct); }
      for (let i = 0; i < 4; i++) { const pz = z0 + 3.0 + i * 1.25; if (pz > z1 - 1.8) break; for (const sd of [0, 1]) { const L = Math.min(2.4, (w - 1.6) / 2); place(P.clothesRail(X, L, true), x0 + 0.3 + L / 2 + sd * (L + 0.8), pz, 0, 'rack'); } }
      for (let i = 0; i < 2; i++) place(X.grp([[X.bx(1.2, 0.8, 0.7), X.fm.white, 0, 0.4, 0], [X.bx(1.2, 0.12, 0.45), X.M.fabricB, 0, 0.88, 0], [X.bx(1.1, 0.1, 0.4), X.M.steel, 0, 1.25, -0.15, -0.5], [X.bx(0.06, 0.6, 0.06), X.M.steel, -0.5, 1.05, -0.3]]), x0 + 1.0 + i * 1.6, z1 - 0.5, Math.PI, 'table'); // pressing machines
      const dr = place(X.grp([[X.bx(1.1, 1.8, 1.0), X.fm.white, 0, 0.9, 0], [Z.Geo.cylinder(0.36, 0.36, 0.04, 18), X.M.glass, 0, 1.0, 0.51, Math.PI / 2, 0, 0], [Z.Geo.torus(0.37, 0.03, 8, 18), X.M.steel, 0, 1.0, 0.51]]), x1 - 0.7, z1 - 0.6, Math.PI, 'fridge'); void dr;
      return true;
    },
    er(X) {
      const { x0, x1, z0, z1, w, d, cz, place } = X, F = X.furn;
      // the emergency bay: gurneys in curtained bays, drip stands, monitors, a supply cabinet
      if (d < 3.1) for (let i = 0; i < 3; i++) { const px = x0 + 1.05 + i * 2.35; if (px > x1 - 1.0) break; const gy = place(P.gurney(X), px, z1 - 0.45, Math.PI / 2, 'bed'); if (gy) { if (!i) { gy.tier = 2; X.lootOn(gy); } place(i % 2 ? P.monitor(X) : P.drip(X), gy.x1 + 0.25, z1 - 0.35, Math.PI, 'cabinet'); } }
      else for (let i = 0; i < 3; i++) { const px = x0 + 0.8 + i * 1.7; if (px > x1 - 1.3) break; const gy = place(P.gurney(X), px, z1 - 1.1, 0, 'bed'); if (gy) { if (!i) { gy.tier = 2; X.lootOn(gy); } place(i % 2 ? P.monitor(X) : P.drip(X), gy.x1 + 0.3, z1 - 0.4, Math.PI, 'cabinet'); X.add(X.bx(0.03, 1.7, 1.7), X.M.fabricB, gy.x1 + 0.62, X.y + 1.15, z1 - 0.95).castShadow = false; X.add(X.bx(0.03, 0.03, 1.8), X.M.steel, gy.x1 + 0.62, X.y + 2.05, z1 - 0.95); } }
      const cb = place(F.cabinet(0.9, 1.8), x0 + 0.3, z0 + 0.7, Math.PI / 2, 'cabinet'); if (cb) { cb.tier = 2; X.lootOn(cb); } place(P.gurney(X), x0 + 1.6, z0 + 0.6, Math.PI / 2, 'bed'); X.stain(x0 + w * 0.5, cz);
      return true;
    },
    theatre(X) {
      const { x0, x1, z0, z1, cx, cz, w, place } = X, F = X.furn;
      const t = place(X.grp([[X.bx(0.65, 0.1, 1.95), X.M.fabricB, 0, 0.92, 0], [X.bx(0.5, 0.06, 1.7), X.M.steel, 0, 0.84, 0], [X.bx(0.3, 0.8, 0.5), X.M.steel, 0, 0.42, 0], [X.bx(0.6, 0.06, 0.9), X.M.steel, 0, 0.03, 0]]), cx - 0.3, cz, 0, 'table'); if (t) { t.tier = 2; X.lootOn(t); X.stain((t.x0 + t.x1) / 2, t.z1 - 0.3); }
      for (const [a, b] of [[-0.25, -0.2], [0.35, 0.25]]) { X.add(Z.Geo.cylinder(0.36, 0.28, 0.12, 18), X.fm.white, cx - 0.3 + a, X.y + 2.15, cz + b).rotation.x = 0.25; X.add(Z.Geo.cylinder(0.02, 0.02, X.FH - 2.3, 6), X.M.steel, cx - 0.3 + a, X.y + 2.2 + (X.FH - 2.3) / 2, cz + b); }
      place(P.monitor(X), cx - 1.4, cz - 0.6, Math.PI / 2, 'cabinet'); place(P.drip(X), cx + 0.5, cz - 0.7, 0, 'cabinet'); const tr = place(P.prep(X, 1.1), cx + 0.9, cz + 0.4, Math.PI / 2, 'table'); if (tr) { tr.tier = 2; X.lootOn(tr); }
      place(F.cabinet(0.9, 1.8), x0 + 0.3, z1 - 0.7, Math.PI / 2, 'cabinet'); place(F.counter(1.4), x0 + 0.9, z0 + 0.35, 0, 'counter');
      return true;
    },
    dispatch(X) {
      const { x0, x1, z0, z1, cx, cz, w, d, place } = X, F = X.furn;
      for (let i = 0; i < 3; i++) { const px = x0 + 0.9 + i * 1.5; if (px > x1 - 0.8) break; const dk = place(P.screenDesk(X), px, z1 - 0.6, Math.PI, 'desk'); if (dk) { if (!i) { dk.tier = 1; X.lootOn(dk); } place(F.chair(), px, z1 - 1.3, 0, 'chair'); } }
      X.add(X.bx(Math.min(2.2, w - 1), 1.1, 0.02), X.M.signal, cx, X.y + 1.75, z1 - 0.02).castShadow = false; for (let k = 0; k < 5; k++) X.add(X.bx(0.4 + k * 0.25, 0.02, 0.01), X.fm.white, cx - 0.4 + k * 0.1, X.y + 1.4 + k * 0.17, z1 - 0.035).rotation.z = (k % 2 ? 0.5 : -0.35);
      const rk = place(X.grp([[X.bx(0.6, 1.9, 0.6), X.fm.black, 0, 0.95, 0], ...[0, 1, 2, 3, 4].map(k => [X.bx(0.52, 0.2, 0.02), k % 2 ? X.M.steel : X.M.iron, 0, 0.4 + k * 0.3, 0.31])]), x0 + 0.4, z0 + 0.5, 0, 'locker'); if (rk) { rk.tier = 1; X.lootOn(rk); }
      return true;
    },
    evidence(X) {
      const { x0, x1, z0, z1, cx, w, d, place } = X, F = X.furn;
      // wire caging with a gate, shelves of tagged boxes behind it, the sign-out desk in front
      const kz = z0 + Math.min(1.9, d * 0.4), gx = x0 + 0.95; X.part('x', kz, x0, x1, [[gx - 0.5, gx + 0.5]], { wire: true });
      for (let i = 0; i < 4; i++) { const sx = x0 + 0.95 + i * 1.7; if (sx > x1 - 0.6) break; const sh = place(F.shelf(1.5), sx, z1 - 0.27, Math.PI, 'shelf'); if (sh) { sh.tier = 2; if (i % 2 === 0) X.lootOn(sh, -0.75); for (let k = 0; k < 5; k++) X.add(X.bx(0.26, 0.22, 0.34), X.M.crate, sh.x0 + 0.2 + k * 0.28, X.y + 0.78 + (k % 2) * 0.5, z1 - 0.27); } }
      if (d > 3) for (const s of [0, 1]) { const sh = place(F.shelf(Math.min(1.5, z1 - kz - 0.9)), s ? x1 - 0.27 : x0 + 0.27, z1 - 1.0, s ? -Math.PI / 2 : Math.PI / 2, 'shelf'); if (sh) { sh.tier = 2; if (!s) X.lootOn(sh, -0.75); } }
      const dk = place(F.desk(), x1 - 1.0, z0 + 0.7, 0, 'desk'); if (dk) X.lootOn(dk);
      return true;
    },
    lab(X) {
      const { x0, x1, z0, z1, cx, w, d, y, place } = X, F = X.furn;
      // benches in rows (along the back wall when the room is shallow), burners, flasks and stands left on them
      const L = Math.min(2.2, w - 2.0), at = d < 4.4 ? [[x0 + 0.35 + L / 2, z1 - 0.5], [x0 + 0.95 + L * 1.5, z1 - 0.5], [x0 + 0.35 + L / 2, z0 + 1.1]] : [0, 1, 2].map(i => [x0 + 0.5 + L / 2, z0 + 1.0 + i * 1.5]);
      at.forEach(([px, pz], i) => { if (px + L / 2 > x1 - 0.2 || pz > z1 - 0.45) return; const b = place(P.labBench(X, L), px, pz, 0, 'table'); if (!b) return; if (!i) { b.tier = 1; X.lootOn(b); }
        const m = (b.x0 + b.x1) / 2, q = (b.z0 + b.z1) / 2, D = (g, mt, a, h, c2) => { X.add(g, mt, m + a, y + 0.915 + h, q + c2).castShadow = false; };
        D(Z.Geo.cylinder(0.012, 0.012, 0.4, 6), X.M.steel, -L * 0.3, 0.2, 0); D(X.bx(0.22, 0.015, 0.15), X.M.steel, -L * 0.3 + 0.05, 0.008, 0); D(Z.Geo.sphere(0.06, 8, 6), X.M.glass, -L * 0.3 + 0.1, 0.24, 0); D(Z.Geo.cylinder(0.03, 0.07, 0.15, 10), X.M.glass, L * 0.08, 0.075, 0.1); D(Z.Geo.cylinder(0.04, 0.04, 0.2, 10), i % 2 ? MM().blue : MM().green, L * 0.2, 0.1, -0.12); D(Z.Geo.cylinder(0.02, 0.045, 0.12, 8), X.M.steel, L * 0.34, 0.06, 0.05);
        const s = pz > z1 - 1 ? -1 : 1; for (let k = 0; k < 3; k++) place(F.stool(), b.x0 + 0.4 + k * (L - 0.8) / 2, s < 0 ? b.z0 - 0.3 : b.z1 + 0.3, 0, 'stool'); });
      X.add(X.bx(0.03, 1.0, Math.min(2.2, d - 1)), X.M.signal, x0 + 0.02, y + 1.6, (z0 + z1) / 2).castShadow = false; place(F.cabinet(0.9, 1.8), x1 - 0.6, z1 - 0.3, Math.PI, 'cabinet'); void cx;
      return true;
    },
    cafeteria(X) {
      const { x0, x1, z0, z1, w, d, place } = X;
      const L = Math.min(w - 1.6, 3.0), sv = place(X.grp([[X.bx(L, 0.88, 0.7), X.M.steel, 0, 0.44, 0], [X.bx(L, 0.03, 0.3), X.M.steel, 0, 0.86, 0.4], ...[0, 1, 2, 3].map(k => [X.bx(L / 5, 0.04, 0.45), X.fm.black, -L / 2 + (k + 0.75) * L / 4.4, 0.9, 0])]), x0 + 0.3 + L / 2, z1 - 0.65, Math.PI, 'counter'); if (sv) { sv.tier = 1; X.lootOn(sv); const g = X.add(X.bx(sv.x1 - sv.x0, 0.4, 0.02), X.M.glass, (sv.x0 + sv.x1) / 2, X.y + 1.25, sv.z0 + 0.25); g.rotation.x = 0.4; g.castShadow = false; }
      let n = 0; for (let k = 0; k < 4 && n < 4; k++) for (let i = 0; i < 3 && n < 4; i++) { const pz = z0 + 0.85 + k * 0.9, px = x0 + 1.25 + i * 2.35; if (pz > z1 - (px < x0 + 0.3 + L + 1 ? 2.1 : 0.9) || px > x1 - 1.1) continue; if (place(P.longTable(X, 1.9), px, pz, 0, 'table')) n++; }
      place(P.vending(X), x1 - 0.6, z1 - 0.45, Math.PI, 'fridge'); void d;
      return true;
    },
    weights(X) {
      const { x0, x1, z0, z1, cx, w, d, place } = X;
      const mz = (z0 + z1) / 2; for (let i = 0; i < 2; i++) place(P.benchPress(X), x0 + 1.15 + i * 2.0, mz + 0.3, 0, 'bench'); place(P.dumbbells(X), x0 + 1.1, z0 + 0.3, 0, 'shelf'); for (let i = 0; i < 2; i++) place(P.treadmill(X), x1 - 1.6 - i * 0.95, mz - 0.1, 0, 'bench'); place(X.furn.locker(), x0 + 0.3, z1 - 0.28, Math.PI, 'locker');
      X.add(X.bx(Math.min(3, w - 0.6), 1.5, 0.02), X.M.glass, cx, X.y + 1.4, z1 - 0.02).castShadow = false; X.add(X.bx(w - 0.4, 0.015, d - 0.4), X.fm.black, cx, X.y + 0.008, (z0 + z1) / 2).castShadow = false;
      return true;
    },
    study(X) {
      const { x0, x1, z0, z1, cx, w, d, place } = X, F = X.furn;
      // computers along one wall, study carrels along the other, a glass study room in the corner when there is space
      for (let i = 0; i < 4; i++) { const px = x0 + 0.85 + i * 1.4; if (px > x1 - 0.7) break; const dk = place(P.screenDesk(X), px, z1 - 0.5, Math.PI, 'desk'); if (dk) { if (!i) X.lootOn(dk); place(F.chair(), px, z1 - 1.15, 0, 'chair'); } }
      for (let i = 0; i < 4; i++) { const px = x0 + 0.65 + i * 1.08; if (px > x1 - 0.6) break; const c = place(P.carrel(X), px, z0 + 0.4, 0, 'desk'); if (c) place(F.chair(), px, z0 + 1.0, Math.PI, 'chair'); }
      if (d > 5.4 && w > 4) { const tb = place(F.table(1.6, 0.9, 0.76), cx, (z0 + z1) / 2, 0, 'table'); if (tb) for (const sd of [-1, 1]) place(F.chair(), (tb.x0 + tb.x1) / 2 + sd * 0.4, tb.z1 + 0.32, Math.PI, 'chair'); }
      return true;
    },
    groom(X) {
      const { x0, x1, z0, z1, cx, cz, place } = X, F = X.furn;
      for (let i = 0; i < 2; i++) place(P.tub(X), x0 + 0.95 + i * 1.6, z0 + 0.45, 0, 'tub');
      const t = place(X.grp([[X.bx(1.0, 0.05, 0.6), X.fm.black, 0, 0.85, 0], [Z.Geo.cylinder(0.05, 0.05, 0.82, 8), X.M.steel, 0, 0.42, 0], [X.bx(0.5, 0.04, 0.4), X.M.steel, 0, 0.02, 0], [Z.Geo.cylinder(0.015, 0.015, 0.9, 6), X.M.steel, 0.45, 1.3, 0], [X.bx(0.5, 0.02, 0.02), X.M.steel, 0.22, 1.74, 0]]), cx, cz, 0, 'table'); if (t) { t.tier = 1; X.lootOn(t); }
      const sh = place(F.shelf(1.2), x0 + 0.27, z1 - 1.0, Math.PI / 2, 'shelf'); if (sh) X.lootOn(sh, -0.75);
      return true;
    },
    racks(X) {
      const { x0, x1, z0, z1, cx, cz, w, d, place } = X, F = X.furn;
      const ct = place(F.counter(Math.min(2.6, w - 2.8)), x0 + 1.7, z0 + 1.5, 0, 'counter'); if (ct) { ct.tier = 1; X.lootOn(ct); }
      place(P.forklift(X), x0 + 3.15, z1 - 1.3, 0, 'forklift'); // parked where it ran out
      for (let i = 0; i < 3; i++) { const sx = x0 + 1.1 + i * 1.8; if (sx > x1 - 1.9) break; const sh = place(F.shelf(Math.min(3.4, d - 6)), sx, cz + 0.2, Math.PI / 2, 'rack'); if (sh) { sh.tier = 1; if (i === 1) X.lootOn(sh, -0.75); } }
      // the garden corner: tables of seedlings gone wild, sacks of soil
      for (let i = 0; i < 2; i++) place(P.plants(X, i), x0 + 0.95 + i * 0.1, z1 - 0.5 - i * 1.3, 0, 'table'); for (let i = 0; i < 2; i++) place(X.grp([0, 1, 2, 3].map(k => [X.bx(0.75, 0.14, 0.45), k % 2 ? X.M.fabric : MM().green, (k % 2) * 0.04, 0.07 + k * 0.14, 0])), x0 + 0.6 + i * 0.95, z1 - 2.6, 0, 'crate');
      return true;
    },
    bay(X) {
      const { x0, x1, z0, z1, cz, d, place } = X, F = X.furn, M = X.M;
      // the engine is still in its bay
      const lx1 = Math.min(X.frontDoorX - 1.0, -X.hw + 4.3), tx = (x0 + 0.35 + lx1) / 2, L = Math.min(6.6, d - 2.6), W2 = Math.min(2.2, lx1 - x0 - 1.0), tz = z0 + 0.5 + L / 2, y = X.y, A = (a, b, c, m, px, py, pz) => X.add(X.bx(a, b, c), m, tx + px, y + py, tz + pz);
      if (X.fine) fireEngine(X, tx, y, tz, W2, L); else {
      A(W2, 1.25, L * 0.3, MM().red, 0, 1.15, -L * 0.35); A(W2 * 0.96, 0.75, L * 0.24, M.glass, 0, 2.05, -L * 0.33); A(W2, 0.12, L * 0.28, MM().red, 0, 2.48, -L * 0.34); A(W2, 1.75, L * 0.66, MM().red, 0, 1.4, L * 0.15); A(W2 * 0.95, 0.5, L * 0.96, X.fm.black, 0, 0.45, 0);
      A(W2 + 0.02, 0.14, L * 0.66, X.fm.white, 0, 1.2, L * 0.15); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) A(0.03, 0.85, L * 0.17, M.steel, s * (W2 / 2 + 0.01), 1.75, -L * 0.1 + k * L * 0.21); A(0.5, 0.18, L * 0.8, M.steel, 0.3, 2.45, L * 0.1); for (let k = 0; k < 9; k++) A(0.5, 0.05, 0.05, M.iron, 0.3, 2.56, -L * 0.28 + k * L * 0.085);
      A(W2 * 0.7, 0.12, 0.3, MM().blue, 0, 2.6, -L * 0.36); for (const [s, q] of [[-1, -0.33], [1, -0.33], [-1, 0.27], [1, 0.27]]) X.add(Z.Geo.cylinder(0.48, 0.48, 0.3, 16), M.rubber, tx + s * (W2 / 2 - 0.12), y + 0.48, tz + q * L).rotation.z = Math.PI / 2;
      }
      X.block(tx - W2 / 2, tx + W2 / 2, tz - L / 2, tz + L / 2, 2.6, 'metal'); X.lootAt(tx + W2 / 2 + 0.4, tz + L * 0.2, y + 0.02, 1);
      for (let i = 0; i < 3; i++) place(F.reel(), x1 - 0.35, z0 + 1.0 + i * 1.3, -Math.PI / 2, 'reel'); const rk = place(F.shelf(1.8), x1 - 0.3, z1 - 1.4, -Math.PI / 2, 'rack'); if (rk) { rk.tier = 1; X.lootOn(rk, -0.75); }
      for (let i = 0; i < 6; i++) { const lk = place(F.locker(), x0 + 0.3 + i * 0.52, z1 - 0.28, Math.PI, 'locker'); if (lk && i === 2) X.lootOn(lk); }
      return true;
    },
    garage(X) {
      const { x0, x1, z0, z1, cz, d, place } = X, F = X.furn, pit = X.rec.pit, M = X.M, y = X.y;
      if (!pit) return true;
      const px = (pit[0] + pit[1]) / 2, car = X.Wd.makeCar(X.r); car.rotation.y = Math.PI / 2; car.position.set(px, y, pit[2] + 1.9); car.traverse(o => { if (o.isMesh) o.castShadow = true; }); X.addObj(car); X.col(px - 0.9, px + 0.9, pit[2] - 0.2, pit[2] + 4.0, y + 0.35, y + 1.5, 'metal'); X.mark(px - 1.0, px + 1.0, pit[2] - 0.6, pit[3] + 1.0, 1.5);
      for (const s of [0, 1]) X.add(X.bx(0.14, 0.02, pit[3] - pit[2] + 0.3), MM().yellow, s ? pit[1] + 0.12 : pit[0] - 0.12, y + 0.012, (pit[2] + pit[3]) / 2);
      for (let i = 0; i < 3; i++) { const tc = place(F.cabinet(0.75, 1.1), x1 - 0.3, z1 - 0.9 - i * 0.9, -Math.PI / 2, 'cabinet'); if (tc && i === 1) { tc.tier = 1; X.lootOn(tc); } }
      place(F.table(2.2, 0.7, 0.9), x0 + 1.5, z1 - 0.4, 0, 'table'); for (let k = 0; k < 4; k++) X.add(Z.Geo.torus(0.3, 0.11, 8, 14), M.rubber, x1 - 0.5, y + 0.11 + k * 0.22, z1 - 0.45).rotation.x = Math.PI / 2;
      for (let i = 0; i < 3; i++) place(X.grp([[Z.Geo.cylinder(0.29, 0.29, 0.88, 14), i ? MM().blue : MM().red, 0, 0.44, 0]]), x0 + 0.4 + i * 0.65, z1 - 1.3, 0, 'crate'); // oil drums
      for (let i = 0; i < 3; i++) place(F.chair(), x1 - 0.35, z0 + 1.9 + i * 0.6, -Math.PI / 2, 'chair'); const cf = place(F.table(0.6, 0.6, 0.45), x1 - 1.05, z0 + 2.5, 0, 'table'); if (cf) X.lootOn(cf);
      return true;
    },
  };
  // a police garage: the patrol car nose-out behind its bay door, tyres, a bench, a charging rack
  R.motor = (X) => {
    const { x0, x1, z0, z1, place } = X, F = X.furn, tx = (-X.hw + 0.8 - X.hw + 3.9) / 2, y = X.y, tz = z0 + 2.6, A = (a, b, c, m, px, py, pz) => X.add(X.bx(a, b, c), m, tx + px, y + py, tz + pz), M = X.M, fm = X.fm;
    A(1.85, 0.62, 4.5, fm.white, 0, 0.62, 0); A(1.88, 0.36, 1.35, fm.black, 0, 0.62, -1.5); A(1.88, 0.36, 1.2, fm.black, 0, 0.62, 1.6); A(1.55, 0.55, 2.1, M.glass, 0, 1.18, 0.25); A(1.5, 0.05, 1.7, fm.white, 0, 1.47, 0.3); for (const s of [-1, 1]) for (const k of [-0.75, 0.25, 1.25]) A(0.05, 0.55, 0.07, fm.white, s * 0.75, 1.18, k);
    A(1.15, 0.1, 0.28, fm.black, 0, 1.55, 0.2); A(0.5, 0.11, 0.26, MM().red, -0.3, 1.56, 0.2); A(0.5, 0.11, 0.26, MM().blue, 0.3, 1.56, 0.2); A(1.7, 0.18, 0.1, fm.black, 0, 0.42, -2.3); A(1.7, 0.18, 0.1, fm.black, 0, 0.42, 2.3); for (const s of [-1, 1]) { A(0.32, 0.14, 0.05, M.glass, s * 0.65, 0.72, -2.27); A(0.3, 0.12, 0.05, MM().red, s * 0.68, 0.72, 2.27); }
    for (const s of [-1, 1]) for (const q of [-1.4, 1.4]) X.add(Z.Geo.cylinder(0.33, 0.33, 0.22, 16), M.rubber, tx + s * 0.82, y + 0.33, tz + q).rotation.z = Math.PI / 2;
    X.block(tx - 0.95, tx + 0.95, tz - 2.3, tz + 2.3, 1.5, 'metal'); X.lootAt(tx + 1.3, tz + 1.2, y + 0.02, 1);
    const rk = place(F.shelf(1.6), x1 - 0.3, z1 - 1.3, -Math.PI / 2, 'rack'); if (rk) { rk.tier = 1; X.lootOn(rk, -0.75); }
    for (let k = 0; k < 3; k++) X.add(Z.Geo.torus(0.3, 0.11, 8, 14), M.rubber, x0 + 0.45, y + 0.11 + k * 0.22, z1 - 0.45).rotation.x = Math.PI / 2;
    return true;
  };
  I.has = (kind) => !!R[kind];
  I.add = (kind, fn) => { R[kind] = fn; }; // round 11j: a room laid out elsewhere (ruralkit.js)
  I.room = (kind, X) => R[kind](X);
  I.kinds = Object.keys(R);

  // ---------------------------------------------------------------- what a laid-out room builds with
  const signs = new Map();
  const signMat = (text, w, h, back) => {
    const k = text + '|' + (w / h).toFixed(2) + '|' + (back ? back.uuid : ''); if (signs.has(k)) return signs.get(k);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.max(32, Math.round(512 * h / w)); const x = cv.getContext('2d');
    x.fillStyle = back && back.color ? '#' + back.color.clone().convertLinearToSRGB().getHexString() : '#1d2a33'; x.fillRect(0, 0, cv.width, cv.height); x.strokeStyle = '#e8e2d2'; x.lineWidth = 6; x.strokeRect(8, 8, cv.width - 16, cv.height - 16);
    let px = cv.height * 0.72; const f = () => { x.font = `bold ${px}px "Barlow Condensed", Arial, sans-serif`; }; f(); const tw = x.measureText(text).width || 1; if (tw > cv.width * 0.86) { px *= cv.width * 0.86 / tw; f(); }
    x.fillStyle = '#e8e2d2'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, cv.width / 2, cv.height * 0.54);
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); signs.set(k, m); return m;
  };
  I.signMat = signMat;
  I.tools = (B) => {
    const { Wd, M, add, colBox, toW, base, c, rec, room, keep, g, f, FH, theta, inMat, y } = B, H = FH - 0.14, T = 0.1, fine = !!(Z.Furn && Z.Furn.on && M.pane), pane = fine ? M.pane : M.glass, bx = (a, b, q) => Wd.boxGeo(a, b, q, 0.6);
    const mark = (x0, x1, z0, z1, h) => room.props.push({ x0, x1, z0, z1, h, top: y + h, y, tag: 'built', tipped: false });
    // a stretch of partition from a0 to a1, y0 to y1 above the floor
    const piece = (axis, k, a0, a1, h0, h1, mat, cm) => {
      if (a1 - a0 < 0.03 || h1 - h0 < 0.03) return;
      const L = a1 - a0, m = (a0 + a1) / 2, hh = h1 - h0;
      const sk = (a, b, q) => { if (!mat._storey) return bx(a, b, q); const g2 = Wd.boxGeo(a, b, q, 1 / FH), uv = g2.attributes.uv; for (let i = 0; i < uv.count; i++) if (((i / 4) | 0) % 6 < 2 || ((i / 4) | 0) > 3) uv.setY(i, uv.getY(i) + h0 / FH); return g2; }, fineGlass = fine && mat === M.glass, tk = fineGlass ? 0.024 : T, o = axis === 'x' ? add(sk(L, hh, tk), fineGlass ? pane : mat, m, y + (h0 + h1) / 2, k) : add(sk(tk, hh, L), fineGlass ? pane : mat, k, y + (h0 + h1) / 2, m); if (mat === M.glass) o.castShadow = false;
      // polish 3: a glass wall is panes you can see through in a metal frame (it was a black slab)
      if (fineGlass) { const rail = (a, h, w, t) => { const q = axis === 'x' ? add(Z.Geo.bevelBox(w, t, 0.06, 0.006, 1), M.steel, a, y + h, k) : add(Z.Geo.bevelBox(0.06, t, w, 0.006, 1), M.steel, k, y + h, a); q.castShadow = false; }; rail(m, h0 + 0.05, L, 0.1); rail(m, h1 - 0.035, L, 0.07); const n = Math.max(1, Math.round(L / 1.25)); for (let i = 0; i <= n; i++) rail(a0 + 0.025 + (L - 0.05) * i / n, (h0 + h1) / 2, 0.05, hh); if (hh > 1.8 && h0 < 0.1) rail(m, h0 + 1.0, L, 0.045); }
      if (h0 < 2.0) { if (axis === 'x') colBox(a0, a1, k - T / 2, k + T / 2, y + h0 - (h0 ? 0 : 0.05), y + h1, cm); else colBox(k - T / 2, k + T / 2, a0, a1, y + h0 - (h0 ? 0 : 0.05), y + h1, cm); }
    };
    return {
      fine, pane, mark, sign: (text, sx, sy, sz, w, h, ry, back) => { const m = new Z.S.Mesh(Z.Geo.plane(w, h), signMat(text, w, h, back)); m.position.set(sx, sy, sz); m.rotation.y = ry; g.add(m); return m; },
      col: colBox, block: (a, b, p, q, h, cm) => { colBox(a, b, p, q, y, y + h, cm); mark(a, b, p, q, h); }, addObj: (o) => g.add(o),
      stain: (sx, sz) => { const m = add(Z.Geo.cylinder(0.45, 0.45, 0.004, 14), I.mats().blood, sx, y + 0.006, sz); m.scale.set(1, 1, 0.7); m.castShadow = false; },
      part: (axis, k, a0, a1, gaps, o = {}) => {
        const mat = o.mat || inMat, cm = o.cm || (mat === M.glass ? 'glass' : 'wood'), low = o.h || H, D = 2.12; let cur = a0;
        const span = (s0, s1) => {
          if (s1 - s0 < 0.03) return;
          if (o.wire) {
            for (let a = s0; a <= s1; a += 0.14) { const p = add(Wd.boxGeo(0.012, H, 0.012, 1), M.iron, axis === 'x' ? a : k, y + H / 2, axis === 'x' ? k : a); p.castShadow = false; }
            for (let h = 0.05; h < H; h += 0.4) add(axis === 'x' ? Wd.boxGeo(s1 - s0, 0.03, 0.03, 1) : Wd.boxGeo(0.03, 0.03, s1 - s0, 1), M.steel, axis === 'x' ? (s0 + s1) / 2 : k, y + h, axis === 'x' ? k : (s0 + s1) / 2).castShadow = false;
            if (axis === 'x') colBox(s0, s1, k - 0.03, k + 0.03, y, y + H, 'metal'); else colBox(k - 0.03, k + 0.03, s0, s1, y, y + H, 'metal'); return;
          }
          if (o.hatch) { const [h0, h1] = [Math.max(s0, o.hatch[0]), Math.min(s1, o.hatch[1])]; if (h1 - h0 > 0.5) { piece(axis, k, s0, h0, 0, H, mat, cm); piece(axis, k, h1, s1, 0, H, mat, cm); piece(axis, k, h0, h1, 0, 1.05, mat, cm); piece(axis, k, h0, h1, 1.85, H, mat, cm); add(axis === 'x' ? Wd.boxGeo(h1 - h0, 0.04, 0.4, 1) : Wd.boxGeo(0.4, 0.04, h1 - h0, 1), M.steel, axis === 'x' ? (h0 + h1) / 2 : k, y + 1.07, axis === 'x' ? k : (h0 + h1) / 2); return; } }
          piece(axis, k, s0, s1, 0, low, mat, cm); if (o.top) { piece(axis, k, s0, s1, o.top, H, mat, cm); add(axis === 'x' ? Wd.boxGeo(s1 - s0, 0.05, 0.45, 1) : Wd.boxGeo(0.45, 0.05, s1 - s0, 1), M.wood, axis === 'x' ? (s0 + s1) / 2 : k, y + low + 0.02, axis === 'x' ? k : (s0 + s1) / 2); }
        };
        for (const [p, q] of [...gaps].sort((a, b) => a[0] - b[0])) {
          span(cur, p); if (!o.wire) piece(axis, k, p, q, D, H, mat, cm); cur = q;
          keep.clear.push(axis === 'x' ? { x0: p - 0.1, x1: q + 0.1, z0: k - 1.0, z1: k + 1.0 } : { x0: k - 1.0, x1: k + 1.0, z0: p - 0.1, z1: q + 0.1 });
          mark(...(axis === 'x' ? [cur, cur, k, k] : [k, k, cur, cur]), 0);
          room.gates = room.gates || []; room.gates.push(axis === 'x' ? { x: (p + q) / 2, z: k, axis } : { x: k, z: (p + q) / 2, axis });
        }
        span(cur, a1);
        cur = a0; for (const [p, q] of [...gaps, [a1, a1]].sort((a, b) => a[0] - b[0])) { if (p - cur > 0.05) mark(...(axis === 'x' ? [cur, p, k - T / 2, k + T / 2] : [k - T / 2, k + T / 2, cur, p]), low); cur = q; }
      },
      // a wall round the back room where it meets the stair hall
      back: (kz) => { const hx = B.room.x1; const T2 = hx - T / 2; piece('z', T2, kz, B.room.z1, 0, H, inMat, 'wood'); mark(hx - T, hx, kz, B.room.z1, H); },
      lockedDoor: (axis, k, at, name, hp) => {
        const own = new Z.S.Group(), wd = 0.92, leaf = new Z.S.Mesh(Wd.boxGeo(wd, 2.06, 0.05, 1), M.wood); leaf.position.set(at, y + 1.03, k); own.add(leaf); const kn = new Z.S.Mesh(Z.Geo.sphere(0.035, 8, 6), M.steel); kn.position.set(at + 0.36, y + 1.0, k - 0.05); own.add(kn); const pl = new Z.S.Mesh(Wd.boxGeo(0.12, 0.2, 0.02, 1), M.steel); pl.position.set(at + 0.36, y + 1.2, k - 0.035); own.add(pl);
        g.add(own); const col = colBox(at - 0.47, at + 0.47, k - 0.04, k + 0.04, y, y + 2.1, 'wood'), [wx, wz] = toW(at, k); (room.locks = room.locks || []).push(col);
        if (Z.Destruct && c.keep) { c.keep.push(own); Z.Destruct.register({ kind: 'furniture', name, mat: 'wood', hp, floor: f, building: rec, loadBearing: false, x: wx, y: base + y, z: wz, w: wd, h: 2.1, d: 0.12, yaw: theta, mesh: own, col, chunk: c }); }
      },
    };
  };

  // ---------------------------------------------------------------- what stands outside the rooms on a floor
  I.floor = (B) => {
    const { Wd, M, add, colBox, colFloor, c, rec, toW, base, y, f, use, hw, hd, WT, hx0, hx1, zs, FH, dock, doorSteps, FM } = B, fm = FM(), yf = y + 0.06;
    if (f === 0 && dock) {
      // a loading dock: a platform at truck height, rubber bumpers, a roller door half up, steps down
      const [a, b] = dock, D = 1.5, m = (a + b) / 2, W2 = b - a + 0.5, lo = Math.min(Wd.heightAt(...toW(a, hd + D)), Wd.heightAt(...toW(b, hd + D)), Wd.heightAt(...toW(m, hd + D * 0.5))) - base - 0.3;
      add(Wd.boxGeo(W2, 0.06 - lo, D, 0.5), M.concrete, m, (lo + 0.06) / 2, hd + D / 2); colBox(m - W2 / 2, m + W2 / 2, hd, hd + D, lo, 0.03, 'stone'); colFloor(m - W2 / 2, m + W2 / 2, hd, hd + D, 0.06);
      add(Wd.boxGeo(W2, 0.012, 0.12, 1), I.mats().yellow, m, 0.067, hd + D - 0.08).castShadow = false; for (const s of [-1, 1]) add(Wd.boxGeo(0.25, 0.3, 0.12, 1), M.rubber, m + s * (W2 / 2 - 0.35), -0.12, hd + D + 0.06);
      add(Wd.boxGeo(b - a + 0.1, 0.35, 0.35, 1), M.steel, m, 2.62, hd - WT - 0.1); add(Wd.boxGeo(b - a, 0.45, 0.04, 1), M.steel, m, 2.28, hd - WT / 2); for (let k = 0; k < 3; k++) add(Wd.boxGeo(b - a, 0.02, 0.06, 1), M.iron, m, 2.12 + k * 0.15, hd - WT / 2);
      doorSteps(m, 1, 1.2, hd + D, 0.06); const [wx, wz] = toW(m, hd + D * 0.5); rec.dock = { x: wx, z: wz, y: base + 0.06, inside: toW(m, hd - WT - 0.8) }; rec.doors.push({ x: toW(m, hd + D + 1.2)[0], z: toW(m, hd + D + 1.2)[1], inside: toW(m, hd - 1.2) }); c.avoid.push([wx, wz, 2.2]);
    }
    if (f === 0 && rec.esc) {
      // an escalator that stopped with the power: grooved steps up between glass sides, black handrails
      const E = rec.esc, n = 19, L = E.z1 - E.z0, cxe = (E.x0 + E.x1) / 2, w = E.x1 - E.x0 - 0.24;
      for (let k = 0; k < n; k++) { const top = yf + (k + 1) / n * FH, zz = E.z0 + (k + 0.5) * L / n; add(Wd.boxGeo(w, 0.2, L / n + 0.01, 1), M.steel, cxe, top - 0.1, zz); add(Wd.boxGeo(w, 0.012, 0.03, 1), I.mats().yellow, cxe, top + 0.003, zz - L / n / 2 + 0.03).castShadow = false; }
      const ang = Math.atan2(FH, L), S = Math.hypot(FH, L);
      for (const s of [-1, 1]) { const sx = cxe + s * (w / 2 + 0.06), side = add(Wd.boxGeo(0.1, 0.5, S, 1), M.steel, sx, yf + FH / 2 - 0.12, (E.z0 + E.z1) / 2); side.rotation.x = -ang; const gl = add(Wd.boxGeo(0.03, 0.75, S, 1), M.glass, sx, yf + FH / 2 + 0.45, (E.z0 + E.z1) / 2); gl.rotation.x = -ang; gl.castShadow = false; const hr = add(Wd.boxGeo(0.09, 0.06, S + 0.3, 1), fm.black, sx, yf + FH / 2 + 0.86, (E.z0 + E.z1) / 2); hr.rotation.x = -ang; for (let k = 0; k < 6; k++) { const q = yf + (k + 0.5) / 6 * FH, zz = E.z0 + (k + 0.5) * L / 6; colBox(sx - 0.05, sx + 0.05, zz - L / 12, zz + L / 12, q - FH / 12 - (k > 2 ? 0.6 : 0.3), q + FH / 12 + 0.75, 'glass'); } }
      const [lx, lz] = toW(cxe, E.z0), [hx, hz] = toW(cxe, E.z1), [ax, az] = toW(cxe - w / 2, E.z0), [ex, ez] = toW(cxe + w / 2, E.z1), axis = Math.abs(hx - lx) > Math.abs(hz - lz) ? 'x' : 'z', dir = (axis === 'x' ? hx - lx : hz - lz) > 0 ? 1 : -1;
      c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis, dir, ya: base + yf, yb: base + yf + FH }); rec.stairs.push({ floor: 0, escalator: true, bottom: [lx, lz], top: [hx, hz], y0: base + y, y1: base + y + FH });
      colBox(cxe - w / 2, cxe + w / 2, E.z0 + L * 0.5, E.z1, yf, yf + FH * 0.5 - 0.2, 'metal').stairBlock = true;
    }
    if (f === 1 && rec.esc) { const E = rec.esc, m = (E.z0 + E.z1) / 2, L = E.z1 - E.z0; for (const [w, d, px, pz] of [[0.05, L, E.x1 + 0.03, m], [E.x1 - E.x0, 0.05, (E.x0 + E.x1) / 2, E.z0 - 0.03]]) { add(Wd.boxGeo(w, 0.9, d, 1), M.glass, px, yf + 0.5, pz).castShadow = false; add(Wd.boxGeo(w + 0.04, 0.06, d + 0.04, 1), M.steel, px, yf + 1.0, pz); colBox(px - w / 2, px + w / 2, pz - d / 2, pz + d / 2, yf, yf + 1.03, 'glass'); } }
    // a school's hall: a run of lockers along the outside wall, clear of the stairs and the front door
    if (use === 'school') { const n = Math.floor((zs - 0.2 + hd - WT - 1.9) / 0.4); for (let k = 0; k < n; k++) { const zz = -hd + WT + 2.0 + k * 0.4; add(Wd.boxGeo(0.32, 1.75, 0.38, 1), k % 3 ? I.mats().blue : I.mats().yellow, hx1 - 0.17, yf + 0.88, zz); add(Wd.boxGeo(0.015, 0.1, 0.03, 1), M.steel, hx1 - 0.335, yf + 1.0, zz + 0.12); } if (n > 0) colBox(hx1 - 0.33, hx1, -hd + WT + 1.8, -hd + WT + 1.8 + n * 0.4, yf, yf + 1.75, 'metal'); }
  };
})();
