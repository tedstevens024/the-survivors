// Round 11g (world generator 11): the small things along streets and in yards, by zone. Downtown and the medium
// city get fire hydrants, trash cans, newspaper boxes, benches, mailboxes, parking meters and bus shelters on the
// sidewalks, and scaffolding on some downtown fronts; homes get grills, trash cans, swing sets, clotheslines,
// propane tanks, dog houses and the odd car up on blocks in their yards; country roads get mailboxes at the
// farm gates, mile markers and culverts. Each loose thing is a physical prop you can knock over or break.
// Everything here draws from its own random stream, so worlds made with older generators are untouched.
(() => {
  const Z = window.Z;
  const SP = (Z.StreetProps = {});
  const W = () => Z.World;
  const HOMES = new Set(['house', 'colonial', 'ranch', 'duplex', 'victorian', 'boarding', 'brownstone', 'cabin']);

  const grp = (parts) => {
    const g = new Z.S.Group();
    for (const [geo, mat, x, y, z, rx = 0, ry = 0, rz = 0] of parts) { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    return g;
  };
  const B = (...a) => W().boxGeo(...a, 1), C = (rt, rb, h, n = 10) => Z.Geo.cylinder(rt, rb, h, n);

  // ------------------------------------------------------------------ the props
  // Polish 3: the same things as they are made: cast, pressed and turned shapes with edges, caps, hinges and handles,
  // inside the same outline. OLD keeps the first plain ones for where they stand (a wide thing takes its height from its
  // corners), so nothing in a world moves.
  const OLD = {
    hydrant: (M) => grp([[C(0.13, 0.15, 0.55), M.cars[0], 0, 0.3, 0], [Z.Geo.sphere(0.13, 10, 6), M.cars[0], 0, 0.6, 0], [C(0.05, 0.05, 0.36, 8), M.cars[0], 0, 0.42, 0, 0, 0, Math.PI / 2], [C(0.06, 0.06, 0.12, 8), M.cars[0], 0, 0.42, 0.12, Math.PI / 2, 0, 0], [C(0.18, 0.18, 0.06), M.cars[0], 0, 0.04, 0]]),
    bin: (M) => grp([[C(0.27, 0.24, 0.85, 12), M.steel, 0, 0.43, 0], [C(0.3, 0.3, 0.06, 12), M.steel, 0, 0.88, 0], [C(0.06, 0.06, 0.06, 8), M.iron, 0, 0.94, 0]]),
    newsbox: (M, r) => { const m = [M.paint, M.cars[1], M.dumpster, M.cars[0]][(r() * 4) | 0]; return grp([[B(0.48, 0.62, 0.44), m, 0, 0.72, 0], [B(0.4, 0.26, 0.02), M.glass, 0, 0.8, -0.23], [B(0.04, 0.42, 0.04), M.iron, -0.18, 0.21, -0.16], [B(0.04, 0.42, 0.04), M.iron, 0.18, 0.21, -0.16], [B(0.04, 0.42, 0.04), M.iron, -0.18, 0.21, 0.16], [B(0.04, 0.42, 0.04), M.iron, 0.18, 0.21, 0.16]]); },
    bench: (M) => grp([[B(1.8, 0.05, 0.42), M.wood, 0, 0.45, 0], [B(1.8, 0.32, 0.04), M.wood, 0, 0.72, 0.2, -0.12, 0, 0], [B(0.06, 0.45, 0.42), M.iron, -0.8, 0.22, 0], [B(0.06, 0.45, 0.42), M.iron, 0.8, 0.22, 0], [B(0.05, 0.75, 0.05), M.iron, -0.8, 0.5, 0.21], [B(0.05, 0.75, 0.05), M.iron, 0.8, 0.5, 0.21]]),
    mailbox: (M) => grp([[B(0.5, 0.75, 0.48), M.dumpster, 0, 0.6, 0], [C(0.25, 0.25, 0.48, 12), M.dumpster, 0, 0.98, 0, Math.PI / 2, 0, 0], [B(0.3, 0.04, 0.02), M.steel, 0, 0.92, -0.25], [B(0.06, 0.24, 0.06), M.iron, -0.2, 0.12, -0.2], [B(0.06, 0.24, 0.06), M.iron, 0.2, 0.12, 0.2], [B(0.06, 0.24, 0.06), M.iron, -0.2, 0.12, 0.2], [B(0.06, 0.24, 0.06), M.iron, 0.2, 0.12, -0.2]]),
    meter: (M) => grp([[C(0.035, 0.035, 1.1, 8), M.iron, 0, 0.55, 0], [B(0.18, 0.26, 0.14), M.steel, 0, 1.22, 0], [B(0.12, 0.08, 0.02), M.glass, 0, 1.28, -0.075]]),
    grill: (M) => grp([[Z.Geo.sphere(0.3, 12, 8), M.iron, 0, 0.78, 0], [C(0.31, 0.31, 0.03, 12), M.iron, 0, 0.8, 0], [C(0.02, 0.02, 0.8, 6), M.iron, 0.18, 0.38, 0.1, 0.25, 0, -0.2], [C(0.02, 0.02, 0.8, 6), M.iron, -0.18, 0.38, 0.1, 0.25, 0, 0.2], [C(0.02, 0.02, 0.8, 6), M.iron, 0, 0.38, -0.2, -0.25, 0, 0]]),
    propane: (M) => grp([[C(0.36, 0.36, 1.3, 14), M.paintW, 0, 0.66, 0, 0, 0, Math.PI / 2], [Z.Geo.sphere(0.36, 12, 8), M.paintW, 0.65, 0.66, 0], [Z.Geo.sphere(0.36, 12, 8), M.paintW, -0.65, 0.66, 0], [B(0.25, 0.3, 0.6), M.concrete, -0.45, 0.15, 0], [B(0.25, 0.3, 0.6), M.concrete, 0.45, 0.15, 0], [C(0.06, 0.06, 0.15, 8), M.steel, 0, 1.08, 0]]),
    doghouse: (M) => grp([[B(0.9, 0.7, 1.1), M.siding || M.wood, 0, 0.35, 0], [B(0.62, 0.06, 1.25), M.roof || M.wood, -0.26, 0.85, 0, 0, 0, 0.6], [B(0.62, 0.06, 1.25), M.roof || M.wood, 0.26, 0.85, 0, 0, 0, -0.6], [B(0.36, 0.45, 0.02), M.iron, 0, 0.25, -0.56]]),
    milepost: (M) => grp([[B(0.08, 1.3, 0.08), M.steel, 0, 0.65, 0], [B(0.3, 0.6, 0.03), M.dumpster, 0, 1.25, -0.05], [B(0.2, 0.08, 0.01), M.paintW, 0, 1.38, -0.07], [B(0.2, 0.08, 0.01), M.paintW, 0, 1.18, -0.07]]),
    postbox: (M) => grp([[B(0.1, 1.05, 0.1), M.pole, 0, 0.52, 0], [B(0.26, 0.24, 0.5), M.rust, 0, 1.15, 0], [C(0.13, 0.13, 0.5, 10), M.rust, 0, 1.27, 0, Math.PI / 2, 0, 0], [B(0.03, 0.18, 0.04), M.cars[0], 0.15, 1.3, 0.15]]),
  };
  const L = (pts, n = 20) => Z.Geo.lathe(pts, n), E = (w, h, d, b = 0.012, k = 1) => Z.Geo.bevelBox(w, h, d, b, k), HP = Math.PI / 2;
  const side = (pts, d, bev = 0.012) => { const p = Z.Geo.path(); p.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) p.lineTo(q[0], q[1]); p.lineTo(pts[0][0], pts[0][1]); const g = Z.Geo.extrude(p, { depth: d - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 }); g.translate(0, 0, -d / 2 + bev); return g; };
  const arch = (w, h, d, n = 9) => { const r = w / 2, pts = [[-r, 0], [r, 0]]; for (let k = 0; k <= n; k++) { const a = k / n * Math.PI; pts.push([Math.cos(a) * r, h - r + Math.sin(a) * r]); } return side(pts, d, 0.006); }; // a loaf: flat below, round on top, along z
  const MAKE = {
    hydrant: (M) => { const R = M.cars[0], P = [[L([[0.0, 0], [0.175, 0], [0.175, 0.03], [0.125, 0.045], [0.108, 0.07], [0.104, 0.36], [0.112, 0.39], [0.142, 0.40], [0.142, 0.43], [0.118, 0.44], [0.121, 0.50], [0.112, 0.57], [0.082, 0.625], [0.05, 0.645], [0.0, 0.648]], 24), R, 0, 0, 0], [C(0.022, 0.026, 0.05, 5), M.iron, 0, 0.668, 0]];
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; P.push([C(0.011, 0.011, 0.022, 6), M.iron, Math.cos(a) * 0.15, 0.038, Math.sin(a) * 0.15], [C(0.009, 0.009, 0.05, 6), M.iron, Math.cos(a) * 0.128, 0.415, Math.sin(a) * 0.128]); }
      for (const sx of [-1, 1]) P.push([L([[0.044, 0], [0.044, 0.05], [0.058, 0.055], [0.058, 0.085], [0.03, 0.095], [0, 0.095]], 14), R, sx * 0.088, 0.30, 0, 0, 0, -sx * HP], [C(0.014, 0.016, 0.03, 5), M.iron, sx * 0.196, 0.30, 0, 0, 0, HP]);
      P.push([L([[0.058, 0], [0.058, 0.045], [0.074, 0.05], [0.074, 0.085], [0.04, 0.097], [0, 0.097]], 16), R, 0, 0.27, -0.09, -HP, 0, 0], [C(0.016, 0.018, 0.03, 5), M.iron, 0, 0.27, -0.2, HP, 0, 0]); return grp(P); },
    bin: (M, r) => { const w = [[0, 0.02], [0.225, 0.02], [0.232, 0]]; for (const y of [0.16, 0.42, 0.68]) w.push([0.232 + y * 0.036, y - 0.02], [0.243 + y * 0.036, y], [0.232 + y * 0.036, y + 0.02]); w.push([0.262, 0.83], [0.276, 0.835], [0.276, 0.85], [0.255, 0.85], [0.225, 0.10], [0, 0.10]);
      return grp([[L(w, 26), M.steel, 0, 0, 0], [L([[0.29, 0], [0.29, 0.03], [0.27, 0.042], [0.2, 0.062], [0.1, 0.08], [0, 0.085]], 26), M.steel, 0.012, 0.845, 0, 0.035, 0, 0.03], [Z.Geo.torus(0.05, 0.009, 7, 14, Math.PI), M.iron, 0.012, 0.922, 0], [Z.Geo.torus(0.045, 0.008, 6, 12, Math.PI), M.iron, 0.268, 0.66, 0, Math.PI, HP, 0], [Z.Geo.torus(0.045, 0.008, 6, 12, Math.PI), M.iron, -0.268, 0.66, 0, Math.PI, HP, 0]]); },
    newsbox: (M, r) => { const m = [M.paint, M.cars[1], M.dumpster, M.cars[0]][(r() * 4) | 0], P = [];
      // side view: a sloping front under the coin head; the door with its window hangs on the slope
      const body = side([[-0.21, 0.40], [0.21, 0.40], [0.21, 1.0], [-0.06, 1.0], [-0.21, 0.86]], 0.47, 0.012); body.rotateY(-HP); P.push([body, m, 0, 0, 0]);
      P.push([E(0.41, 0.33, 0.018, 0.008), m, 0, 0.665, -0.226], [E(0.335, 0.235, 0.008, 0.003), M.glass, 0, 0.685, -0.2375], [E(0.27, 0.17, 0.004, 0.001), M.paintW, 0.01, 0.672, -0.2395, 0, 0, 0.03], [B(0.24, 0.016, 0.002), M.iron, 0.01, 0.735, -0.242, 0, 0, 0.03], [B(0.11, 0.07, 0.002), M.steel, -0.045, 0.655, -0.242, 0, 0, 0.03]);
      P.push([E(0.13, 0.022, 0.03, 0.006), M.steel, 0, 0.535, -0.246], [E(0.16, 0.12, 0.13, 0.012), M.steel, 0.12, 1.05, 0.05], [B(0.05, 0.006, 0.004), M.iron, 0.12, 1.075, -0.017], [C(0.014, 0.014, 0.01, 10), M.iron, 0.12, 1.035, -0.018, HP, 0, 0]);
      P.push([E(0.13, 0.38, 0.13, 0.01), M.iron, 0, 0.21, 0], [E(0.36, 0.022, 0.34, 0.006), M.iron, 0, 0.012, 0]); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push([C(0.012, 0.012, 0.02, 6), M.steel, sx * 0.14, 0.03, sz * 0.13]); return grp(P); },
    bench: (M) => { const P = []; for (let k = 0; k < 5; k++) P.push([E(1.8, 0.032, 0.074, 0.007), M.wood, 0, 0.452 - (k === 0 ? 0.012 : 0) + (k > 2 ? -0.006 * (k - 2) : 0), -0.18 + k * 0.083, k === 0 ? 0.25 : 0, 0, 0]); for (let k = 0; k < 4; k++) P.push([E(1.8, 0.074, 0.028, 0.007), M.wood, 0, 0.55 + k * 0.092, 0.19 + k * 0.017, -0.18, 0, 0]);
      for (const sx of [-0.78, 0, 0.78]) { const leg = side([[-0.2, 0], [-0.15, 0], [-0.12, 0.30], [0.12, 0.33], [0.2, 0], [0.25, 0], [0.2, 0.42], [0.275, 0.88], [0.24, 0.89], [0.165, 0.45], [-0.20, 0.44], [-0.215, 0.40], [-0.17, 0.38]], 0.045, 0.006); leg.rotateY(-HP); P.push([leg, M.iron, sx, 0, 0]);
        if (sx) P.push([E(0.05, 0.03, 0.36, 0.01), M.iron, sx, 0.66, -0.02], [E(0.035, 0.22, 0.035, 0.008), M.iron, sx, 0.55, -0.17]); } return grp(P); },
    mailbox: (M) => { const g = M.dumpster, P = [[arch(0.5, 1.02, 0.47, 14), g, 0, 0.16, 0], [E(0.36, 0.20, 0.016, 0.02), g, 0, 0.90, -0.242], [E(0.22, 0.028, 0.03, 0.008), M.steel, 0, 0.965, -0.262], [E(0.30, 0.11, 0.004, 0.002), M.paintW, 0, 0.64, -0.240], [B(0.2, 0.012, 0.002), M.iron, 0, 0.665, -0.243], [B(0.24, 0.008, 0.002), M.iron, 0, 0.64, -0.243], [B(0.17, 0.008, 0.002), M.iron, -0.03, 0.62, -0.243], [E(0.40, 0.36, 0.01, 0.02), g, 0, 0.42, 0.238], [C(0.012, 0.012, 0.02, 8), M.steel, 0.15, 0.45, 0.246, HP, 0, 0]];
      for (const sx of [-1, 1]) { P.push([E(0.03, 0.05, 0.46, 0.008), g, sx * 0.235, 0.19, 0]); for (const sz of [-1, 1]) P.push([E(0.055, 0.18, 0.055, 0.008), g, sx * 0.2, 0.09, sz * 0.19], [E(0.09, 0.014, 0.09, 0.004), M.iron, sx * 0.2, 0.008, sz * 0.19]); } return grp(P); },
    meter: (M) => { const P = [[C(0.028, 0.032, 1.05, 14), M.iron, 0, 0.525, 0], [L([[0.07, 0], [0.07, 0.012], [0.04, 0.03], [0.034, 0.06]], 16), M.iron, 0, 0, 0], [L([[0.034, 0], [0.045, 0.02], [0.045, 0.05], [0.034, 0.06]], 14), M.steel, 0, 1.02, 0], [E(0.17, 0.17, 0.12, 0.025, 2), M.steel, 0, 1.15, 0]];
      const dome = Z.Geo.cylinder(0.085, 0.085, 0.11, 20, 1, false, 0, Math.PI); dome.rotateX(HP); P.push([arch(0.17, 0.15, 0.115, 12), M.steel, 0, 1.20, 0], [arch(0.125, 0.105, 0.006, 10), M.glass, 0, 1.225, -0.060], [arch(0.125, 0.105, 0.006, 10), M.glass, 0, 1.225, 0.060]); void dome;
      P.push([B(0.09, 0.03, 0.003), M.paintW, 0, 1.245, -0.0645], [B(0.035, 0.006, 0.004), M.iron, 0.03, 1.155, -0.062], [C(0.022, 0.026, 0.02, 12), M.iron, -0.03, 1.145, -0.066, HP, 0, 0], [E(0.05, 0.012, 0.012, 0.004), M.steel, -0.03, 1.145, -0.08], [E(0.09, 0.03, 0.003, 0.001), M.paint, 0, 1.09, -0.061]); return grp(P); },
    grill: (M) => { const P = [[L([[0, 0.50], [0.09, 0.505], [0.2, 0.555], [0.275, 0.64], [0.303, 0.735], [0.306, 0.772], [0.312, 0.776], [0.312, 0.784]], 28), M.iron, 0, 0, 0], [L([[0.316, 0.780], [0.316, 0.792], [0.306, 0.798], [0.292, 0.86], [0.24, 0.945], [0.14, 1.0], [0, 1.018]], 28), M.iron, 0.008, 0, 0, 0, 0, 0.02], [C(0.014, 0.014, 0.12, 8), M.wood, 0.0, 1.062, 0, HP, 0, 0], [C(0.006, 0.006, 0.045, 6), M.steel, 0, 1.035, 0.045], [C(0.006, 0.006, 0.045, 6), M.steel, 0, 1.035, -0.045], [C(0.035, 0.035, 0.006, 14), M.steel, 0.14, 0.998, 0.02, 0, 0, -0.28]];
      const leg = (x, z, wheel) => { const h = 0.62, tx = x * 0.9, tz = z * 0.9; P.push([C(0.011, 0.011, h, 8), M.steel, (x * 0.55 + tx) / 2 + 0, h / 2 + 0.02, (z * 0.55 + tz) / 2, Math.atan2(-(tz - z * 0.55), h) , 0, Math.atan2(tx - x * 0.55, h)]); if (wheel) P.push([C(0.075, 0.075, 0.03, 16), M.rubber, tx, 0.075, tz, 0, 0, HP], [C(0.03, 0.03, 0.034, 10), M.steel, tx, 0.075, tz, 0, 0, HP]); }; leg(0.3, 0.16, true); leg(-0.3, 0.16, true); leg(0, -0.32, false);
      P.push([L([[0, 0.23], [0.13, 0.235], [0.15, 0.25], [0.15, 0.256]], 18), M.steel, 0, 0, 0], [E(0.15, 0.022, 0.03, 0.006), M.wood, 0, 0.73, -0.335]); return grp(P); },
    propane: (M) => { const w = M.paintW, cap = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * HP; cap.push([Math.cos(a) * 0.36, Math.sin(a) * 0.30]); } const prof = [...cap.map(q => [q[0], -0.65 - q[1]]).reverse(), [0.364, -0.64], [0.364, -0.62], [0.36, -0.615], [0.36, -0.01], [0.364, -0.008], [0.364, 0.008], [0.36, 0.01], [0.36, 0.615], [0.364, 0.62], [0.364, 0.64], ...cap.map(q => [q[0], 0.65 + q[1]])];
      const P = [[L(prof, 30), w, 0, 0.66, 0, 0, 0, HP], [L([[0.10, 0], [0.10, 0.06], [0.085, 0.10], [0.045, 0.125], [0, 0.13]], 18), M.steel, 0.06, 0.995, 0], [C(0.03, 0.03, 0.03, 12), M.steel, -0.22, 1.03, 0], [C(0.024, 0.024, 0.004, 12), M.glass, -0.22, 1.047, 0], [B(0.26, 0.10, 0.002), M.paint, 0.3, 0.74, -0.353, -0.22, 0, 0]];
      for (const sx of [-0.45, 0.45]) { P.push([E(0.25, 0.2, 0.62, 0.012), M.concrete, sx, 0.1, 0], [E(0.05, 0.14, 0.5, 0.008), M.steel, sx, 0.262, 0]); for (const sz of [-0.2, 0.2]) P.push([E(0.05, 0.16, 0.06, 0.008), M.steel, sx, 0.34, sz, sz > 0 ? 0.6 : -0.6, 0, 0]); } for (const sx of [-0.5, 0.5]) P.push([Z.Geo.torus(0.035, 0.009, 6, 12, Math.PI), M.steel, sx, 1.015, 0]); return grp(P); },
    doghouse: (M) => { const S = M.siding || M.wood, Rf = M.roof || M.wood, P = [], gable = side([[-0.45, 0.04], [0.45, 0.04], [0.45, 0.68], [0, 1.0], [-0.45, 0.68]], 0.03, 0.004);
      P.push([gable, S, 0, 0, -0.53], [gable, S, 0, 0, 0.53], [B(0.03, 0.62, 1.04), S, -0.435, 0.36, 0], [B(0.03, 0.62, 1.04), S, 0.435, 0.36, 0], [B(0.86, 0.03, 1.04), M.wood, 0, 0.055, 0]);
      const hole = arch(0.37, 0.50, 0.012, 12), rim = arch(0.44, 0.545, 0.018, 12); P.push([rim, M.wood, 0, 0.09, -0.546], [hole, M.iron, 0, 0.10, -0.556]);
      for (const sx of [-1, 1]) { for (let k = 0; k < 4; k++) P.push([B(0.17, 0.016, 1.26), Rf, sx * (0.075 + k * 0.128), 0.985 - k * 0.0905, 0, 0, 0, -sx * 0.60]); P.push([E(0.6, 0.05, 0.02, 0.005), M.wood, sx * 0.25, 0.845, -0.62, 0, 0, -sx * 0.616], [E(0.6, 0.05, 0.02, 0.005), M.wood, sx * 0.25, 0.845, 0.62, 0, 0, -sx * 0.616], [E(0.05, 0.64, 0.05, 0.006), M.wood, sx * 0.44, 0.35, -0.53]); }
      P.push([E(0.09, 0.03, 1.27, 0.008), M.wood, 0, 1.045, 0], [E(0.26, 0.07, 0.012, 0.004), M.wood, 0, 0.74, -0.552]); return grp(P); },
    milepost: (M) => { const plate = side([[-0.15, -0.28], [-0.13, -0.30], [0.13, -0.30], [0.15, -0.28], [0.15, 0.28], [0.13, 0.30], [-0.13, 0.30], [-0.15, 0.28]], 0.008, 0.002), edge = side([[-0.142, -0.272], [-0.125, -0.29], [0.125, -0.29], [0.142, -0.272], [0.142, 0.272], [0.125, 0.29], [-0.125, 0.29], [-0.142, 0.272]], 0.004, 0.001), face = side([[-0.13, -0.26], [-0.115, -0.275], [0.115, -0.275], [0.13, -0.26], [0.13, 0.26], [0.115, 0.275], [-0.115, 0.275], [-0.13, 0.26]], 0.004, 0.001);
      const P = [[E(0.06, 1.5, 0.008, 0.002), M.steel, 0, 0.75, 0.012], [E(0.012, 1.5, 0.03, 0.002), M.steel, -0.034, 0.75, 0], [E(0.012, 1.5, 0.03, 0.002), M.steel, 0.034, 0.75, 0], [plate, M.steel, 0, 1.25, -0.022], [edge, M.paintW, 0, 1.25, -0.0265], [face, M.dumpster, 0, 1.25, -0.0285], [B(0.18, 0.045, 0.002), M.paintW, 0, 1.45, -0.0315], [B(0.035, 0.15, 0.002), M.paintW, 0.07, 1.28, -0.0315], [B(0.10, 0.03, 0.002), M.paintW, -0.045, 1.345, -0.0315], [B(0.03, 0.15, 0.002), M.paintW, -0.08, 1.28, -0.0315], [B(0.10, 0.03, 0.002), M.paintW, -0.02, 1.215, -0.0315]]; for (const y of [1.05, 1.42]) P.push([C(0.009, 0.009, 0.006, 6), M.steel, 0, y, -0.033, HP, 0, 0]); return grp(P); },
    postbox: (M) => { const P = [[E(0.09, 1.04, 0.09, 0.008), M.pole, 0, 0.52, 0.02], [E(0.075, 0.42, 0.06, 0.008), M.pole, 0, 0.86, -0.10, -0.62, 0, 0], [E(0.20, 0.025, 0.46, 0.006), M.pole, 0, 1.045, 0], [arch(0.25, 0.30, 0.49, 12), M.rust, 0, 1.06, 0], [arch(0.262, 0.31, 0.022, 12), M.rust, 0, 1.056, -0.247], [E(0.04, 0.018, 0.022, 0.005), M.steel, 0, 1.335, -0.262]]; P.push([E(0.012, 0.17, 0.022, 0.004), M.cars[0], 0.134, 1.27, 0.09], [E(0.012, 0.055, 0.085, 0.004), M.cars[0], 0.134, 1.335, 0.06], [B(0.13, 0.05, 0.003), M.paintW, 0, 1.21, -0.2585]); return grp(P); },
  };
  const WIDE = new Set(['bench', 'propane', 'doghouse']), feet = {};
  // the plain model's outline, for the few things wide enough to be let down to their lowest corner
  const footOf = (kind, M) => { if (!WIDE.has(kind)) return null; let f = feet[kind]; if (!f) { f = feet[kind] = OLD[kind](M); W().mergeGroupByMat(f); } return f; };
  SP.on = true; SP.OLD = OLD; SP.MAKE = MAKE;
  const INFO = {
    hydrant: [{ r: 0.18, h: 0.75, mat: 'metal' }, 'Fire Hydrant'], bin: [{ r: 0.3, h: 0.95, mat: 'metal' }, 'Trash Can'],
    newsbox: [{ w: 0.5, d: 0.46, h: 1.05, mat: 'metal' }, 'Newspaper Box'], bench: [{ w: 1.8, d: 0.48, h: 0.9, mat: 'wood' }, 'Bench'],
    mailbox: [{ w: 0.52, d: 0.5, h: 1.2, mat: 'metal' }, 'Mailbox'], meter: [{ r: 0.1, h: 1.35, mat: 'metal' }, 'Parking Meter'],
    grill: [{ r: 0.32, h: 1.0, mat: 'metal' }, 'Grill'], propane: [{ w: 2.0, d: 0.74, h: 1.05, mat: 'metal' }, 'Propane Tank'],
    doghouse: [{ w: 0.92, d: 1.12, h: 0.95, mat: 'wood' }, 'Dog House'], milepost: [{ r: 0.1, h: 1.5, mat: 'metal' }, 'Mile Marker'],
    postbox: [{ r: 0.14, h: 1.4, mat: 'wood' }, 'Mailbox'],
  };

  SP.build = function* (c, inf, urban) {
    const Wd = W(); if (Wd.gen < 11) return;
    const r = Z.rng(Wd.hash(c.cx, c.cz, (Wd.theme.seed ^ 0x11a7) | 0) | 0), M = Wd.M, ox = c.ox, oz = c.oz, H = Wd.CH / 2;
    const kit = (c.propKit = { street: 0, shelters: 0, scaffolds: 0, yard: 0, country: 0, kinds: {} });
    const probe = new Z.M.Vector3();
    // nothing solid already stands there (lamps, poles, signals, steps, cars), it is dry and not on a building
    // by the road the chunk's road bands (kept free of other things) are allowed; circles still count
    const nearOk = (x, z, rad) => {
      const rv = Wd.riverInfo(x, z); if (rv.dist < rv.hw + rad + 1.8) return false;
      for (const a of c.avoid) { if (a[0] === 'ew' || a[0] === 'ns') continue; if (Math.hypot(x - a[0], z - a[1]) < rad + a[2]) return false; }
      return true;
    };
    let byRoad = false;
    const clear = (x, z, rad) => {
      if (!(byRoad ? nearOk(x, z, rad) : c.free(x, z, rad)) || Wd.buildingAt(x, z)) return false;
      const y = Wd.heightAt(x, z) + 0.12; probe.set(x, y, z); Wd.pushOut(probe, rad, y + 0.05, 1.6, 0.35);
      return Math.hypot(probe.x - x, probe.z - z) < 0.02;
    };
    const put = (kind, x, z, yaw) => {
      const g = (SP.on ? MAKE : OLD)[kind](M, r); Wd.mergeGroupByMat(g); if (SP.on) g.userData.foot = footOf(kind, M); g.rotation.y = yaw; g.userData.cullRadius = kind === 'propane' ? 1.4 : 1.1;
      const [ci, name] = INFO[kind];
      c.addProp(g, x, z, ci, kind === 'bench' || kind === 'newsbox' || kind === 'mailbox' ? 0.06 : 0, null, { kind: 'prop', name });
      c.avoid.push([x, z, (ci.w ? Math.max(ci.w, ci.d) / 2 : ci.r) + 0.25]);
      kit.kinds[kind] = (kit.kinds[kind] || 0) + 1;
    };
    const zone = inf.zone;
    const strips = []; if (inf.roadEW) strips.push('ew'); if (inf.roadNS) strips.push('ns');
    const both = strips.length === 2 || !!inf.rail;

    // ------------------------------------------------------------------ sidewalks
    byRoad = true;
    if (urban) for (const s of strips) {
      const ew = s === 'ew', A = (a, b) => ew ? [ox + a, oz + b] : [ox + b, oz + a];
      const main = ew ? inf.mainEW : inf.mainNS;
      for (const side of [-1, 1]) {
        const faceRoad = ew ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2); // a prop's local +z toward the buildings
        let hydrant = false, shelter = false;
        for (let a = -H + 3 + r() * 3; a < H - 3; a += 3.2 + r() * 4.5) {
          if (both && Math.abs(a) < 8) continue;
          if (Math.abs(Math.abs(a) - 10) < 1.6) continue;
          const tab = zone === 'bigcity' ? { bin: 2, newsbox: 1.6, hydrant: hydrant ? 0 : 1.6, bench: 0.8, mailbox: 0.5, meter: 1.4, shelter: shelter ? 0 : 0.5, none: 1.2 }
            : zone === 'city' ? { bin: 1.4, newsbox: main ? 0.8 : 0.2, hydrant: hydrant ? 0 : 1.6, bench: main ? 0.7 : 0.2, mailbox: 0.4, meter: main ? 0.9 : 0, shelter: shelter || !main ? 0 : 0.4, none: 2.2 }
              : { bin: 1.2, newsbox: main ? 0.5 : 0, hydrant: hydrant ? 0 : 1.2, bench: main ? 1.0 : 0.2, mailbox: main ? 0.4 : 0.1, none: 3 };
          const k = Wd.wpick(r, tab); if (k === 'none') continue;
          if (k === 'shelter') {
            const [x, z] = A(a, side * 5.2);
            if (![-1.4, 0, 1.4].every(d => clear(...A(a + d, side * 5.2), 0.55))) continue;
            busShelter(c, x, z, faceRoad, r); shelter = true; kit.shelters++; a += 3; continue;
          }
          const b = k === 'meter' ? 3.9 : k === 'bench' ? 5.15 : 4.05;
          const [x, z] = A(a, side * b), rad = k === 'bench' ? 0.45 : 0.4;
          if (!clear(x, z, rad) || (k === 'bench' && !(clear(...A(a - 0.75, side * b), 0.35) && clear(...A(a + 0.75, side * b), 0.35)))) continue;
          put(k, x, z, faceRoad + (k === 'bench' || k === 'newsbox' || k === 'mailbox' ? 0 : r() * 6.28));
          if (k === 'newsbox' && r() < 0.6) { const [x2, z2] = A(a + 0.6, side * b); if (clear(x2, z2, 0.32)) put('newsbox', x2, z2, faceRoad); }
          if (k === 'hydrant') hydrant = true; yield;
          kit.street++;
        }
      }
    }
    yield;

    byRoad = false;
    // ------------------------------------------------------------------ scaffolding on some downtown fronts
    if (zone === 'bigcity') for (const b of c.buildings) {
      if (b.key !== c.key || r() > 0.16 || (b.floors || 1) < 3 || b.tower) continue;
      scaffold(c, b, r); kit.scaffolds++;
    }

    // ------------------------------------------------------------------ yards
    for (const b of c.buildings) {
      if (b.key !== c.key || !HOMES.has(b.use)) continue;
      const rural = !urban, small = zone === 'smalltown' || rural;
      const spots = [];
      for (const [lx, lz] of [[-b.hw * 0.55, b.hd + 1.8], [b.hw * 0.4, b.hd + 2.6], [b.hw + 1.1, b.hd * 0.35], [-b.hw - 1.1, b.hd * 0.2], [b.hw * 0.1, b.hd + 3.6]]) spots.push(b.toW(lx, lz));
      const picks = [];
      picks.push('bin');
      if (r() < 0.55) picks.push('grill');
      if (r() < (small ? 0.45 : 0.25)) picks.push('swing');
      if (small && r() < 0.4) picks.push('propane');
      if (small && r() < 0.35) picks.push('line');
      if (r() < 0.25) picks.push('doghouse');
      if (small && r() < 0.12) picks.push('blocks');
      let si = 0;
      for (const p of picks) {
        let placed = false;
        while (!placed && si < spots.length) {
          const [x, z] = spots[si++];
          const need = p === 'swing' ? 2.0 : p === 'blocks' ? 2.6 : p === 'line' ? 2.4 : p === 'propane' ? 1.2 : 0.6;
          if (!clear(x, z, need)) continue;
          const yaw = b.theta + (r() - 0.5) * 0.4;
          if (p === 'bin') { put('bin', x, z, r() * 6.28); const [x2, z2] = [x + Math.cos(b.theta) * 0.65, z - Math.sin(b.theta) * 0.65]; if (clear(x2, z2, 0.32)) put('bin', x2, z2, r() * 6.28); }
          else if (p === 'swing') swingSet(c, x, z, yaw);
          else if (p === 'line') clothesline(c, x, z, yaw, r);
          else if (p === 'blocks') carOnBlocks(c, x, z, yaw, r);
          else put(p, x, z, yaw);
          kit.yard++; placed = true;
        }
      }
    }
    yield;

    // ------------------------------------------------------------------ country roads
    byRoad = true;
    if (!urban && strips.length) {
      for (const s of strips) {
        const ew = s === 'ew', A = (a, b) => ew ? [ox + a, oz + b] : [ox + b, oz + a];
        const kind = (ew ? inf.ewKind : inf.nsKind) || 'paved', edge = kind === 'gravel' ? 3.6 : 4.3;
        // a mailbox at the road for each home or farm in the chunk, on its side of the road
        for (const b of c.buildings) {
          if (b.key !== c.key || !(HOMES.has(b.use) || b.use === 'farmhouse' || b.use === 'farm')) continue;
          const bc = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], side = Math.sign((ew ? bc[1] - oz : bc[0] - ox) || 1);
          const a = Math.max(-H + 2, Math.min(H - 2, (ew ? bc[0] - ox : bc[1] - oz) + 2.4));
          const [x, z] = A(a, side * (edge + 0.3));
          if (both && Math.abs(a) < 6) continue;
          if (clear(x, z, 0.4)) { put('postbox', x, z, ew ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2)); kit.country++; }
        }
        if (r() < 0.35) {
          const sd = r() < 0.5 ? -1 : 1, a = (r() - 0.5) * (H * 1.4), [x, z] = A(a, sd * (edge + 0.6));
          if (!(both && Math.abs(a) < 7) && clear(x, z, 0.3)) { put('milepost', x, z, ew ? (sd > 0 ? 0 : Math.PI) : (sd > 0 ? Math.PI / 2 : -Math.PI / 2)); kit.country++; }
        }
        if (r() < 0.3) {
          // a culvert: the concrete mouths of a drain pipe under the road, in the ditch on both sides
          const a = (r() - 0.5) * (H * 1.2);
          if (!(both && Math.abs(a) < 8)) for (const sd of [-1, 1]) {
            const [x, z] = A(a, sd * (edge + 0.9)); if (!clear(x, z, 0.6)) continue;
            const y = Wd.heightAt(x, z), g = grp([[C(0.5, 0.5, 0.6, 14), M.concrete, 0, 0, 0, Math.PI / 2, 0, 0], [C(0.36, 0.36, 0.62, 14), M.iron, 0, 0, 0, Math.PI / 2, 0, 0]]);
            g.rotation.y = ew ? 0 : Math.PI / 2; g.position.set(x - ox, y - 0.1, z - oz); Wd.mergeGroupByMat(g); g.userData.cullRadius = 1.2; c.statics.add(g);
            c.addCol({ t: 'c', x, z, r: 0.5, y0: y - 0.6, y1: y + 0.38, mat: 'stone' });
            kit.country++;
          }
        }
      }
    }
    yield;
  };

  // a bus shelter: a roof on posts, a glass back and ends, a bench inside, open toward the road
  function busShelter(c, x, z, yaw, r) {
    const Wd = W(), M = Wd.M, y = Wd.heightAt(x, z) + 0.07, L = 3.2, D = 1.3, Hh = 2.3;
    const broke = r() < 0.5;
    const g = grp([
      [B(L + 0.2, 0.08, D + 0.2), M.steel, 0, Hh, 0],
      [B(0.06, Hh, 0.06), M.steel, -L / 2, Hh / 2, -D / 2], [B(0.06, Hh, 0.06), M.steel, L / 2, Hh / 2, -D / 2], [B(0.06, Hh, 0.06), M.steel, -L / 2, Hh / 2, D / 2], [B(0.06, Hh, 0.06), M.steel, L / 2, Hh / 2, D / 2],
      [B(L, Hh - 0.4, 0.02), M.glass, 0, (Hh - 0.4) / 2 + 0.2, D / 2], [B(0.02, Hh - 0.4, D * 0.7), M.glass, -L / 2, (Hh - 0.4) / 2 + 0.2, D * 0.15],
      [B(1.0, 1.6, 0.04), M.paintW, L / 2 - 0.6, 1.2, D / 2 - 0.04],
      [B(2.0, 0.05, 0.38), M.wood, -0.3, 0.46, D / 2 - 0.3], [B(0.05, 0.45, 0.36), M.iron, -1.2, 0.22, D / 2 - 0.3], [B(0.05, 0.45, 0.36), M.iron, 0.6, 0.22, D / 2 - 0.3],
    ].filter((p, i) => !(broke && i === 6)));
    g.rotation.y = yaw; g.position.set(x - c.ox, y, z - c.oz); Wd.mergeGroupByMat(g); g.userData.cullRadius = 2.6; c.statics.add(g);
    const cs = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, lz) => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
    { const [px, pz] = at(0, D / 2); c.addCol(Wd.makeOBB(px, pz, L, 0.1, yaw, y - 0.2, y + Hh, 'glass')); }
    if (!broke) { const [px, pz] = at(-L / 2, D * 0.15); c.addCol(Wd.makeOBB(px, pz, 0.1, D * 0.7, yaw, y - 0.2, y + Hh, 'glass')); }
    for (const sx of [-1, 1]) { const [px, pz] = at(sx * L / 2, -D / 2); c.addCol({ t: 'c', x: px, z: pz, r: 0.06, y0: y - 0.2, y1: y + Hh, mat: 'metal' }); }
    { const [px, pz] = at(-0.3, D / 2 - 0.3); c.addCol(Wd.makeOBB(px, pz, 2.0, 0.4, yaw, y - 0.2, y + 0.5, 'wood')); }
    c.cover.push([x - 1.8, x + 1.8, z - 1.8, z + 1.8]);
    c.avoid.push([x, z, 2.0]);
  }

  // scaffolding across a downtown building's front: tube frames at each floor, plank decks, a sheet at one end;
  // no post stands in front of the door
  function scaffold(c, b, r) {
    const Wd = W(), M = Wd.M, lv = Math.min(b.floors, 2 + ((r() * 2) | 0)), FH = b.FH || 3.2, L = b.hw * 2 - 0.6, D = 1.1, z0 = -b.hd - 0.25 - D, top = lv * FH + 1.0;
    const d0 = (b.doors || [])[0], doorX = d0 && b.toL ? b.toL(d0.x, d0.z)[0] : 1e9;
    const g = new Z.S.Group(), add = (geo, mat, lx, ly, lz, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(lx, ly, lz); m.rotation.z = rz; m.castShadow = true; g.add(m); return m; };
    const n = Math.max(2, Math.round(L / 2.4)), posts = [];
    for (let i = 0; i <= n; i++) { const px = -L / 2 + i * L / n; if (Math.abs(px - doorX) < 1.0) continue; for (const pz of [z0, z0 + D]) { add(C(0.03, 0.03, top, 6), M.steel, px, top / 2, pz); posts.push([px, pz]); } }
    for (let k = 1; k <= lv; k++) {
      const y = k * FH - 0.4;
      add(B(L, 0.05, D), M.wood, 0, y, z0 + D / 2);
      for (const pz of [z0, z0 + D]) add(C(0.025, 0.025, L, 6), M.steel, 0, y + 1.0, pz, Math.PI / 2);
      add(C(0.025, 0.025, Math.hypot(L / n, FH), 6), M.steel, -L / 2 + L / n / 2, y - FH / 2, z0, Math.atan2(L / n, FH));
    }
    if (r() < 0.6) add(B(1.6, lv * FH, 0.02), M.fabricB || M.paintW, L / 2 - 0.8, lv * FH / 2 + 0.3, z0 - 0.03);
    const y0 = b.base, [wx, wz] = b.toW(0, 0);
    g.position.set(wx - c.ox, y0, wz - c.oz); g.rotation.y = b.theta;
    Wd.mergeGroupByMat(g); g.userData.cullRadius = Math.max(L, lv * FH) * 0.7; c.statics.add(g);
    for (const [px, pz] of posts) { const [x, z] = b.toW(px, pz); c.addCol({ t: 'c', x, z, r: 0.05, y0: y0 - 0.2, y1: y0 + top, mat: 'metal' }); }
    for (let k = 1; k <= lv; k++) {
      const [ax, az] = b.toW(-L / 2, z0), [bx, bz] = b.toW(L / 2, z0 + D);
      c.addCol({ t: 'f', x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), y: y0 + k * FH - 0.37, mat: 'wood' });
    }
  }

  function swingSet(c, x, z, yaw) {
    const Wd = W(), M = Wd.M, y = Wd.heightAt(x, z), L = 2.6, Hs = 2.1;
    const parts = [[C(0.04, 0.04, L, 8), M.steel, 0, Hs, 0, 0, 0, Math.PI / 2]];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push([C(0.035, 0.035, Hs * 1.04, 8), M.steel, sx * L / 2, Hs / 2, sz * 0.45, sz * 0.22, 0, 0]);
    for (const sx of [-0.55, 0.55]) { parts.push([B(0.45, 0.04, 0.18), M.rubber || M.iron, sx, 0.5, 0]); parts.push([B(0.01, Hs - 0.5, 0.01), M.iron, sx - 0.2, (Hs + 0.5) / 2, 0]); parts.push([B(0.01, Hs - 0.5, 0.01), M.iron, sx + 0.2, (Hs + 0.5) / 2, 0]); }
    const g = grp(parts); g.rotation.y = yaw; g.position.set(x - c.ox, y, z - c.oz); Wd.mergeGroupByMat(g); g.userData.cullRadius = 2; c.statics.add(g);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const lx = sx * L / 2, lz = sz * 0.45; c.addCol({ t: 'c', x: x + lx * cs + lz * sn, z: z - lx * sn + lz * cs, r: 0.06, y0: y - 0.2, y1: y + Hs, mat: 'metal' }); }
    c.avoid.push([x, z, 2.0]);
  }
  function clothesline(c, x, z, yaw, r) {
    const Wd = W(), M = Wd.M, y = Wd.heightAt(x, z), L = 4.0;
    const parts = [];
    for (const sx of [-1, 1]) { parts.push([B(0.08, 1.9, 0.08), M.pole, sx * L / 2, 0.95, 0]); parts.push([B(0.06, 0.06, 0.9), M.pole, sx * L / 2, 1.85, 0]); }
    for (const sz of [-0.35, 0, 0.35]) parts.push([B(L, 0.01, 0.01), M.iron, 0, 1.83, sz]);
    for (let k = 0; k < 3; k++) if (r() < 0.7) parts.push([B(0.6 + r() * 0.3, 0.6 + r() * 0.3, 0.01), [M.fabric, M.fabricB, M.paintW][k % 3] || M.paintW, -1.2 + k * 1.1, 1.5, (k - 1) * 0.35]);
    const g = grp(parts); g.rotation.y = yaw; g.position.set(x - c.ox, y, z - c.oz); Wd.mergeGroupByMat(g); g.userData.cullRadius = 2.2; c.statics.add(g);
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (const sx of [-1, 1]) c.addCol({ t: 'c', x: x + sx * L / 2 * cs, z: z - sx * L / 2 * sn, r: 0.07, y0: y - 0.2, y1: y + 1.9, mat: 'wood' });
    c.avoid.push([x, z, 2.3]);
  }
  // a car with its wheels off, up on cinder blocks in the yard
  function carOnBlocks(c, x, z, yaw, r) {
    const Wd = W(), M = Wd.M, y = Wd.heightAt(x, z), car = Wd.makeCar(r);
    Wd.stripCar(car, r);
    car.rotation.y = yaw; car.position.set(x - c.ox, y + 0.28, z - c.oz); car.userData.cullRadius = 3; c.statics.add(car);
    const blocks = new Z.S.Group(); blocks.position.set(x - c.ox, y, z - c.oz); blocks.rotation.y = yaw;
    for (const sx of [-1.3, 1.3]) for (const sz of [-0.7, 0.7]) { const m = new Z.S.Mesh(B(0.4, 0.3, 0.2), M.concrete); m.position.set(sx, 0.15, sz); blocks.add(m); }
    Wd.mergeGroupByMat(blocks); c.statics.add(blocks);
    c.addCol(Wd.makeOBB(x, z, 4.2, 1.9, yaw, y - 0.2, y + 1.7, 'metal'));
    c.avoid.push([x, z, 2.8]);
  }
})();
