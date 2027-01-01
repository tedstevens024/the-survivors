// Polish: animals. Deer, wolves, boars, bears and rabbits (and the infected ones) sculpted with sculpt.js into one skin
// over 26 bones, with fur, hooves, claws, teeth and antlers; the raven has feathered wings. They stand on their own four
// feet: every foot is set down on the ground and stays there until its next step, whatever the animal does above it
// (walk, trot, gallop, hop, swim), and the joints between are worked out from that. A killed animal falls and lies there.
// Shots are tested against the body as it stands (BE.hit), not against one ball round the whole animal.
(() => {
  const Z = window.Z, S = Z.Sculpt, BE = (Z.Beasts = { on: true });
  const { smin, smax, st, ell, cap, noise, fbm } = S, { sin, cos, abs, sqrt, min, max, floor, atan2, acos, hypot, PI } = Math;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, lc = (h) => Z.lc(h), W = () => Z.World;
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrapA = (a) => atan2(sin(a), cos(a));
  const B = (BE.B = { root: 0, chest: 1, neck1: 2, neck2: 3, head: 4, jaw: 5, tail1: 6, tail2: 7, earL: 8, earR: 9, FL: 10, FR: 14, HL: 18, HR: 22 }), NB = 26;

  // ================================================================ what each one is made of, in metres. Facing +z, standing.
  // e: an ellipsoid [x, y, z, a, b, c, tilt]; c: a rod [ax, ay, az, bx, by, bz, ra, rb, squash]; both mirrored left to right.
  // J: the joints. F and H: a front and a hind leg from the shoulder or hip down: A, B, C, D (the ankle), toe.
  const K = {
    deer: {
      h: [0.0215, 0.0105, 0.0120], cutY: 1.27, legY: 0.50, fuzz: 0.0035, L: 0.95,
      J: { root: [0.93, -0.42], chest: [0.90, 0.20], neck1: [0.95, 0.44], neck2: [1.16, 0.58], head: [1.385, 0.695], jaw: [1.355, 0.735], nose: [1.235, 0.985], tail1: [1.00, -0.655], tail2: [0.93, -0.73], tailE: [0.82, -0.765], ear: [0.050, 1.440, 0.680], earE: [0.150, 1.520, 0.655] },
      F: [[0.095, 0.84, 0.40], [0.110, 0.62, 0.31], [0.098, 0.375, 0.345], [0.095, 0.085, 0.335], [0.095, 0.0, 0.375]], H: [[0.090, 0.88, -0.44], [0.120, 0.66, -0.27], [0.100, 0.445, -0.545], [0.095, 0.085, -0.495], [0.095, 0.0, -0.455]],
      e: [[0, 0.82, 0.20, 0.150, 0.205, 0.34], [0, 0.805, -0.10, 0.148, 0.165, 0.34], [0, 0.875, -0.42, 0.138, 0.175, 0.235], [0, 0.985, 0.33, 0.050, 0.065, 0.17], [0, 0.76, 0.47, 0.085, 0.140, 0.125], [0.080, 0.845, 0.40, 0.072, 0.175, 0.125, 0.25], [0.075, 0.835, -0.43, 0.082, 0.180, 0.155, -0.15],
        [0, 1.405, 0.765, 0.057, 0.063, 0.098, 0.5], [0.034, 1.400, 0.805, 0.026, 0.028, 0.040, 0.6]],
      c: [[0, 0.985, 0.28, 0, 0.995, -0.42, 0.060, 0.065], [0, 0.965, 0.42, 0, 1.365, 0.685, 0.128, 0.064, 0.72], [0, 0.86, 0.50, 0, 1.30, 0.71, 0.080, 0.042, 0.8], [0, 1.385, 0.80, 0, 1.262, 0.975, 0.046, 0.0270, 0.88], [0, 1.335, 0.755, 0, 1.240, 0.955, 0.030, 0.0165, 0.8],
        [0.115, 0.80, -0.38, 0.120, 0.665, -0.285, 0.105, 0.056, 0.62], [0.105, 0.78, 0.37, 0.110, 0.63, 0.315, 0.070, 0.044, 0.62]],
      legR: { F: [0.040, 0.0225, 0.0175, 0.018], H: [0.050, 0.0235, 0.0185, 0.018], C: 0.0245, D: 0.0215 }, foot: 'hoof', hoofR: 0.024, earR: 0.026, tailR: [0.030, 0.036, 0.016],
      eye: [0.0485, 1.402, 0.822, 0.0120], mouth: 0.0018, head: 1,
      spine: 0.20, neckDown: 2.55, fur: 0.75, run: 7.4,
    },
    wolf: {
      h: [0.0200, 0.0100, 0.0125], cutZ: 0.50, legY: 0.40, fuzz: 0.0085, L: 0.76,
      J: { root: [0.71, -0.34], chest: [0.70, 0.12], neck1: [0.715, 0.32], neck2: [0.775, 0.44], head: [0.835, 0.555], jaw: [0.800, 0.590], nose: [0.768, 0.785], tail1: [0.735, -0.535], tail2: [0.59, -0.635], tailE: [0.35, -0.695], ear: [0.044, 0.893, 0.560], earE: [0.064, 1.000, 0.552] },
      F: [[0.085, 0.63, 0.29], [0.092, 0.455, 0.205], [0.080, 0.190, 0.245], [0.080, 0.058, 0.250], [0.080, 0.0, 0.315]], H: [[0.078, 0.68, -0.36], [0.098, 0.485, -0.235], [0.082, 0.270, -0.470], [0.082, 0.055, -0.425], [0.082, 0.0, -0.355]],
      e: [[0, 0.605, 0.13, 0.118, 0.170, 0.26], [0, 0.615, -0.10, 0.100, 0.122, 0.27], [0, 0.665, -0.33, 0.102, 0.128, 0.19], [0, 0.755, 0.20, 0.058, 0.060, 0.17], [0, 0.565, 0.31, 0.078, 0.120, 0.095], [0.065, 0.640, 0.27, 0.060, 0.140, 0.100, 0.2], [0.060, 0.630, -0.345, 0.062, 0.135, 0.120, -0.2],
        [0, 0.835, 0.610, 0.069, 0.066, 0.090, 0.15], [0.042, 0.812, 0.580, 0.040, 0.048, 0.062], [0.030, 0.846, 0.648, 0.026, 0.020, 0.035, 0.2]],
      c: [[0, 0.755, 0.20, 0, 0.745, -0.40, 0.056, 0.055], [0, 0.690, 0.30, 0, 0.815, 0.560, 0.140, 0.092, 0.80], [0, 0.605, 0.33, 0, 0.755, 0.550, 0.100, 0.062, 0.85], [0, 0.808, 0.655, 0, 0.779, 0.770, 0.047, 0.0290, 0.90], [0, 0.773, 0.620, 0, 0.746, 0.748, 0.032, 0.0175, 0.88],
        [0.085, 0.63, -0.315, 0.098, 0.500, -0.245, 0.080, 0.046, 0.66], [0.088, 0.60, 0.25, 0.092, 0.470, 0.210, 0.058, 0.040, 0.7]],
      legR: { F: [0.039, 0.0265, 0.0235, 0.025], H: [0.046, 0.0245, 0.0215, 0.023], C: 0.0265, D: 0.0245 }, foot: 'paw', pawR: 0.034, earR: 0.036, tailR: [0.036, 0.056, 0.022],
      eye: [0.0315, 0.845, 0.677, 0.0098], mouth: 0.0055, head: 1, fangs: 1,
      spine: 0.34, neckDown: 0.75, fur: 1, run: 6.4, mane: 1,
    },
    boar: {
      h: [0.0205, 0.0115, 0.0125], cutZ: 0.50, legY: 0.345, fuzz: 0.0065, L: 0.62,
      J: { root: [0.62, -0.34], chest: [0.64, 0.14], neck1: [0.650, 0.34], neck2: [0.640, 0.43], head: [0.630, 0.525], jaw: [0.555, 0.585], nose: [0.435, 0.865], tail1: [0.67, -0.555], tail2: [0.58, -0.595], tailE: [0.44, -0.605], ear: [0.070, 0.745, 0.540], earE: [0.122, 0.850, 0.530] },
      F: [[0.105, 0.52, 0.27], [0.110, 0.395, 0.205], [0.098, 0.205, 0.240], [0.096, 0.065, 0.235], [0.096, 0.0, 0.265]], H: [[0.100, 0.57, -0.36], [0.118, 0.420, -0.235], [0.100, 0.245, -0.430], [0.098, 0.065, -0.395], [0.098, 0.0, -0.365]],
      e: [[0, 0.565, 0.16, 0.172, 0.240, 0.33], [0, 0.535, -0.13, 0.165, 0.205, 0.33], [0, 0.590, -0.37, 0.142, 0.180, 0.21], [0, 0.770, 0.19, 0.055, 0.070, 0.24], [0.075, 0.535, 0.27, 0.095, 0.180, 0.125], [0.070, 0.535, -0.37, 0.085, 0.160, 0.135],
        [0, 0.625, 0.565, 0.104, 0.128, 0.150, 0.35], [0.050, 0.555, 0.640, 0.044, 0.060, 0.090, 0.5]],
      c: [[0, 0.70, 0.20, 0, 0.680, -0.38, 0.090, 0.080], [0, 0.600, 0.30, 0, 0.620, 0.540, 0.200, 0.125, 0.82], [0, 0.620, 0.610, 0, 0.462, 0.835, 0.088, 0.0400, 0.80], [0, 0.505, 0.595, 0, 0.422, 0.785, 0.050, 0.0250, 0.85],
        [0.095, 0.55, -0.33, 0.115, 0.430, -0.245, 0.090, 0.055, 0.7], [0.100, 0.50, 0.25, 0.108, 0.405, 0.212, 0.070, 0.050, 0.75]],
      legR: { F: [0.053, 0.0315, 0.0250, 0.024], H: [0.060, 0.0320, 0.0250, 0.024], C: 0.032, D: 0.028 }, foot: 'hoof', hoofR: 0.026, earR: 0.034, tailR: [0.016, 0.011, 0.012],
      eye: [0.0640, 0.632, 0.672, 0.0085], mouth: 0.0050, head: 1, tusks: 1, disc: 1, 
      spine: 0.16, neckDown: 0.62, fur: 1, run: 6.4, mane: 1,
    },
    bear: {
      h: [0.0290, 0.0145, 0.0170], cutZ: 0.72, legY: 0.50, fuzz: 0.0140, L: 0.95,
      J: { root: [0.90, -0.52], chest: [0.92, 0.20], neck1: [0.940, 0.48], neck2: [0.955, 0.62], head: [0.975, 0.765], jaw: [0.915, 0.810], nose: [0.860, 1.130], tail1: [0.92, -0.835], tail2: [0.88, -0.875], tailE: [0.83, -0.905], ear: [0.100, 1.095, 0.765], earE: [0.128, 1.160, 0.755] },
      F: [[0.175, 0.80, 0.42], [0.190, 0.565, 0.305], [0.180, 0.235, 0.345], [0.178, 0.075, 0.355], [0.178, 0.0, 0.460]], H: [[0.165, 0.83, -0.54], [0.195, 0.540, -0.385], [0.178, 0.260, -0.620], [0.178, 0.075, -0.595], [0.178, 0.0, -0.440]],
      e: [[0, 0.800, 0.22, 0.255, 0.300, 0.44], [0, 0.755, -0.14, 0.270, 0.285, 0.46], [0, 0.830, -0.50, 0.240, 0.270, 0.31], [0, 1.085, 0.33, 0.120, 0.120, 0.24], [0.125, 0.790, 0.40, 0.130, 0.250, 0.180], [0.120, 0.760, -0.52, 0.135, 0.240, 0.200],
        [0, 0.985, 0.835, 0.130, 0.128, 0.150, 0.1], [0.075, 0.950, 0.800, 0.070, 0.085, 0.105], [0.045, 1.030, 0.900, 0.045, 0.034, 0.060, 0.2]],
      c: [[0, 1.000, 0.25, 0, 0.975, -0.52, 0.120, 0.125], [0, 0.905, 0.44, 0, 0.960, 0.760, 0.250, 0.150, 0.88], [0, 0.955, 0.920, 0, 0.885, 1.095, 0.080, 0.0500, 0.90], [0, 0.890, 0.860, 0, 0.838, 1.055, 0.056, 0.0300, 0.88],
        [0.155, 0.77, -0.48, 0.190, 0.575, -0.395, 0.170, 0.110, 0.75], [0.165, 0.76, 0.40, 0.185, 0.585, 0.315, 0.135, 0.095, 0.8]],
      legR: { F: [0.092, 0.068, 0.062, 0.064], H: [0.104, 0.066, 0.062, 0.064], C: 0.070, D: 0.068 }, foot: 'paw', pawR: 0.074, claws: 1, earR: 0.042, tailR: [0.050, 0.045, 0.030],
      eye: [0.0560, 1.005, 0.960, 0.0115], mouth: 0.0075, head: 1, fangs: 1.5,
      spine: 0.22, neckDown: 0.70, fur: 1.3, run: 5.5, mane: 1,
    },
    rabbit: {
      h: [0.0100, 0.0062, 0.0062], cutZ: 0.108, legY: 0.075, fuzz: 0.0022, L: 0.17, scale: 1.25,
      J: { root: [0.120, -0.085], chest: [0.118, 0.030], neck1: [0.135, 0.075], neck2: [0.155, 0.095], head: [0.178, 0.112], jaw: [0.165, 0.125], nose: [0.160, 0.205], tail1: [0.105, -0.165], tail2: [0.112, -0.180], tailE: [0.120, -0.195], ear: [0.016, 0.212, 0.112], earE: [0.030, 0.300, 0.072] },
      F: [[0.030, 0.105, 0.070], [0.032, 0.076, 0.052], [0.028, 0.036, 0.072], [0.028, 0.012, 0.076], [0.028, 0.0, 0.096]], H: [[0.038, 0.115, -0.085], [0.052, 0.078, -0.020], [0.044, 0.045, -0.115], [0.044, 0.014, -0.075], [0.044, 0.0, -0.030]],
      e: [[0, 0.110, 0.030, 0.050, 0.055, 0.080], [0, 0.120, -0.075, 0.064, 0.074, 0.098], [0.034, 0.108, -0.080, 0.038, 0.062, 0.066], [0, 0.180, 0.140, 0.032, 0.035, 0.046, 0.15], [0.016, 0.166, 0.150, 0.018, 0.020, 0.028]],
      c: [[0, 0.130, 0.055, 0, 0.170, 0.115, 0.042, 0.030], [0, 0.172, 0.160, 0, 0.164, 0.192, 0.022, 0.0145, 0.9]],
      legR: { F: [0.018, 0.0110, 0.0100, 0.0105], H: [0.026, 0.0130, 0.0115, 0.0120], C: 0.0125, D: 0.0115 }, foot: 'paw', pawR: 0.0130, earR: 0.0165, tailR: [0.018, 0.024, 0.020],
      eye: [0.0275, 0.187, 0.152, 0.0075], mouth: 0, head: 1,
      spine: 0.45, neckDown: 0.45, fur: 0.55, run: 8.2, hop: 1,
    },
  };
  BE.KINDS = K; const famOf = (base) => K[base] && K[base].like || base; // an animal made after another (species.js) moves and is furred like it
  const baseOf = (kind) => kind.replace('infected_', '');

  // ---- the shape as one function of space (sculpt.js)
  function shapeF(k, inf) {
    const P = []; // [bound x, y, z, bound radius, how softly it joins, kind, numbers]
    const add = (type, q, soft) => {
      if (type === 'e') { const r = max(q[3], q[4], q[5]); P.push({ x: q[0], y: q[1], z: q[2], r, soft, e: q, s: sin(q[6] || 0), c: cos(q[6] || 0) }); }
      else { const l = hypot(q[3] - q[0], q[4] - q[1], q[5] - q[2]) / 2; P.push({ x: (q[0] + q[3]) / 2, y: (q[1] + q[4]) / 2, z: (q[2] + q[5]) / 2, r: l + max(q[6], q[7]), soft, k: q, sq: q[8] || 1 }); }
    };
    const u = k.L, thin = inf ? 0.92 : 1, J = k.J;
    for (const q of k.e) { const t = q.slice(); if (inf && t[1] < J.neck1[0] && t[0] === 0) { t[3] *= 0.88; t[4] *= 0.93; } add('e', t, t[7] != null ? t[7] : 0.050 * u); }
    for (const q of k.c) add('c', q, 0.055 * u);
    for (const [L, R] of [[k.F, k.legR.F], [k.H, k.legR.H]]) {
      const [A, Bq, C, D, T] = L, soft = 0.020 * u; void A;
      add('c', [...Bq, ...C, R[0] * thin, R[1]], 0.030 * u); add('c', [...C, ...D, R[2], R[3]], soft); add('e', [C[0], C[1], C[2], k.legR.C, k.legR.C * 1.25, k.legR.C * 1.1], soft);
      if (L === k.H && k.foot === 'hoof' || L === k.H && k.fangs) add('c', [C[0], C[1] + 0.012 * u, C[2] - k.legR.C * 0.7, C[0], C[1] + 0.12 * u, C[2] + 0.03 * u, k.legR.C * 0.55, k.legR.C * 0.4], soft); // the hamstring above the hock
      if (k.foot === 'hoof') { add('e', [D[0], D[1], D[2], k.legR.D, k.legR.D * 1.1, k.legR.D * 1.1], soft); add('c', [...D, T[0], 0.040 * u + 0.004, T[2] - 0.010, k.legR.D * 0.8, k.legR.D * 0.85], soft); }
      else { const pr = k.pawR; add('c', [D[0], D[1], D[2], T[0], pr * 0.62, (D[2] + T[2]) / 2, k.legR.D * 0.95, pr * 0.8], soft); for (const o of [-0.62, -0.22, 0.22, 0.62]) add('e', [T[0] + o * pr, pr * 0.46, T[2] - pr * (0.55 + abs(o) * 0.55), pr * 0.34, pr * 0.44, pr * 0.62], pr * 0.25); }
    }
    { const a = J.tail1, b = J.tail2, e = J.tailE, t = k.tailR; add('c', [0, a[0], a[1] + t[0], 0, b[0], b[1], t[0], t[1]], 0.03 * u); add('c', [0, b[0], b[1], 0, e[0], e[1], t[1], t[2]], 0.03 * u); }
    const n = P.length, seed = inf ? 41.3 : 3.1, ex = k.eye, E0 = J.ear, E1 = J.earE, eR = k.earR, jw = J.jaw, ns = J.nose, up = hypot(ns[0] - jw[0], ns[1] - jw[1]), my = (ns[0] - jw[0]) / up, mz = (ns[1] - jw[1]) / up;
    const ed = [E1[0] - E0[0], E1[1] - E0[1], E1[2] - E0[2]], eL = hypot(ed[0], ed[1], ed[2]);
    const f = (x0, y, z) => {
      const ax = abs(x0); let d = 9;
      for (let i = 0; i < n; i++) {
        const p = P[i], X = ax - p.x, Y = y - p.y, Q = z - p.z, lim = p.r + max(0, d) + p.soft, q2 = X * X + Y * Y + Q * Q;
        if (d < 8 && q2 > lim * lim) continue;
        let v; if (p.e) { const e = p.e; v = ell(X, Y * p.c + Q * p.s, Q * p.c - Y * p.s, e[3], e[4], e[5]); } else { const k2 = p.k, m = p.x, sq = p.sq; v = cap(sq === 1 ? ax : m + (ax - m) / sq, y, z, m + (k2[0] - m) / sq, k2[1], k2[2], m + (k2[3] - m) / sq, k2[4], k2[5], k2[6] / sqrt(sq), k2[7] / sqrt(sq)) * sq; }
        d = d > 8 ? v : smin(d, v, p.soft);
      }
      // an ear: a cupped leaf, open to the front
      { const X = ax - E0[0], Y = y - E0[1], Q = z - E0[2], t = (X * ed[0] + Y * ed[1] + Q * ed[2]) / (eL * eL); if (t > -0.4 && t < 1.3) { const w = eR * sqrt(max(0.02, 1 - Math.pow(abs(clamp(t, 0, 1) * 1.55 - 0.62), 2.2) * 0.95)), px = X - ed[0] * t, py = Y - ed[1] * t, pz = Q - ed[2] * t, end = max(0, t - 1, -0.15 - t) * eL, r = hypot(px, py, pz * 1.9 + (px * px + py * py) * -9 / max(0.02, eR * 22)), q = hypot(max(0, r - w * 0.86), end) - w * 0.18; d = smin(d, q, 0.012 * u); } }
      if (d < 0.08 * u) {
        const hd = k.cutY ? y > k.cutY - 0.05 : z > k.cutZ - 0.02;
        if (hd) { // eye sockets, nostrils, the line of the mouth
          d = smax(d, -(hypot(ax - ex[0] - ex[3] * 0.55, y - ex[1], z - ex[2] - ex[3] * 0.3) - ex[3] * 1.05), ex[3] * 0.5);
          const nx = hypot(ax - k.earR * 0.30, y - ns[0] - 0.004 * u, (z - ns[1] + 0.004) * 0.8) - 0.0058 * u; d = smax(d, -nx, 0.003);
          if (k.mouth) { const Y = y - jw[0], Q = z - jw[1], al = Y * my + Q * mz, si = Y * mz - Q * my + 0.012 * u, op = k.mouth * (inf ? 1.7 : 1) * st(0.02 * u, 0.30 * up, al); if (al > 0.01 * u) d = smax(d, -(abs(si) - op), 0.002); }
        }
        const leg = st(k.legY * 0.75, k.legY * 1.35, y), hk = hd ? 0.35 : 1; // the coat: long on the body, short on face and legs
        const cl = noise(ax * 21 / u + seed, y * 21 / u, z * 9 / u) * 0.6 + noise(ax * 48 / u, y * 48 / u + seed, z * 18 / u) * 0.4; d -= k.fuzz * cl * (0.25 + 0.75 * leg) * hk;
        if (inf && !hd && y > k.legY) { const fl = st(0.45, 0.62, fbm(x0 * 5 / u + seed, y * 5 / u, z * 5 / u) * 0.5 + 0.5); d += 0.0065 * u * (0.5 + 0.5 * sin(z * 62 / u + y * 9)) * st(J.chest[1] - 0.45 * u, J.chest[1] - 0.10 * u, z) * st(J.chest[0] + 0.02, J.chest[0] - 0.12 * u, y); d += fl * 0.010 * u; } // ribs, and flesh gone
      }
      return d;
    };
    return f;
  }

  // ---- colour: [red, green, blue], then blood, dirt and bare flesh
  const COL = {
    deer: { top: 0x7a5534, side: 0x8a6440, belly: 0xc9b99a, leg: 0x7a5a3c, face: 0x7c5a3c, dark: 0x2a1e16 }, rabbit: { top: 0x6d5a46, side: 0x85705a, belly: 0xcfc4b2, leg: 0x7d6954, face: 0x806b55, dark: 0x2c241e },
    boar: { top: 0x2b231d, side: 0x40352b, belly: 0x4c3f34, leg: 0x211b17, face: 0x352b23, dark: 0x15110e }, wolf: { top: 0x3f3d3b, side: 0x6f675c, belly: 0xa79c8a, leg: 0x8a7b66, face: 0x6a6156, dark: 0x1c1a19 },
    bear: { top: 0x4a3322, side: 0x3b281b, belly: 0x2f2017, leg: 0x271b14, face: 0x5a4230, dark: 0x140f0c },
  };
  BE.COL = COL;
  function tintF(kind0, k, inf) {
    const q = {}, own = k.paint, base = own ? '' : famOf(kind0); for (const n in COL[kind0]) { const c = lc(COL[kind0][n]); q[n] = [c.r, c.g, c.b]; } if (inf) for (const n in q) { const g = q[n][0] * 0.3 + q[n][1] * 0.5 + q[n][2] * 0.2; q[n] = [lerp(q[n][0], g * 0.92, 0.6) * 0.72, lerp(q[n][1], g, 0.6) * 0.74, lerp(q[n][2], g * 0.86, 0.6) * 0.68]; }
    const J = k.J, u = k.L, mix = (o, c, t) => { o[0] += (c[0] - o[0]) * t; o[1] += (c[1] - o[1]) * t; o[2] += (c[2] - o[2]) * t; }, ns = J.nose, ex = k.eye, sd = inf ? 17 : 5;
    return (x, y, z, nx, ny, nz, o) => {
      const ax = abs(x), n1 = noise(x * 9 / u + sd, y * 9 / u, z * 9 / u), n2 = noise(x * 60 / u, y * 60 / u, z * 22 / u + sd), hd = k.cutY ? y > k.cutY - 0.03 * u : z > k.cutZ + 0.03 * u;
      o[0] = q.side[0]; o[1] = q.side[1]; o[2] = q.side[2]; o[3] = 0; o[4] = 0.10 + 0.55 * st(k.legY * 0.8, 0, y); o[5] = 0;
      const back = st(J.chest[0] + 0.00 * u, J.chest[0] + 0.12 * u, y + n1 * 0.03 * u) * st(-0.2, 0.5, ny + 0.2); mix(o, q.top, back);
      mix(o, q.belly, st(0.05, -0.6, ny + n1 * 0.2) * st(J.chest[0] + 0.02 * u, J.chest[0] - 0.14 * u, y) * (y > k.legY * 0.9 ? 1 : 0.3)); mix(o, q.leg, st(k.legY * 1.12, k.legY * 0.75, y + n1 * 0.03 * u));
      if (hd) mix(o, q.face, 0.85);
      if (base === 'deer') { const thr = (hd ? st(0.10, 0.02, hypot(y - 1.315, z - 0.80)) : st(0.4, 0.9, nz) * st(1.02, 1.10, y) * 0.75); mix(o, q.belly, clamp(thr, 0, 1) * 0.85); mix(o, q.belly, st(-0.60, -0.70, z) * st(0.2, -0.3, ny) * 0.9); if (hd) { mix(o, q.belly, st(0.030, 0.016, hypot(ax - ex[0], y - ex[1], z - ex[2])) * 0.55); mix(o, q.belly, st(0.045, 0.032, hypot(y - ns[0], z - ns[1])) * st(0.022, 0.034, hypot(y - ns[0], z - ns[1])) * 0.6); } }
      if (base === 'wolf') { mix(o, q.belly, hd ? st(0.835, 0.780, y + ax * 0.2) * 0.8 : st(0.3, 0.9, nz) * st(0.72, 0.58, y) * 0.5); mix(o, q.dark, st(-0.60, -0.70, z) * 0.6); mix(o, q.top, st(0.2, 0.55, n1) * 0.45 * st(0.5, 0.65, y)); }
      if (base === 'boar') mix(o, q.dark, st(0.70, 0.80, y) * 0.8); if (base === 'bear') { mix(o, [q.top[0] * 1.5, q.top[1] * 1.45, q.top[2] * 1.35], st(0.98, 1.12, y + n1 * 0.05) * 0.45); if (hd) mix(o, [q.face[0] * 1.35, q.face[1] * 1.3, q.face[2] * 1.2], st(0.98, 1.06, z) * 0.6); }
      if (base === 'rabbit') { mix(o, q.belly, st(-0.170, -0.185, z) * 0.95); }
      if (own) own(o, x, y, z, ax, hd, mix, q, n1, st, ny, nz);
      { const er = hypot(ax - J.ear[0], y - J.ear[1], z - J.ear[2]); if (hd && y > J.ear[1] + 0.012 * u && er < 0.24 * u + 0.05) { mix(o, k.pinkEar || base === 'rabbit' ? [0.34, 0.17, 0.13] : [q.side[0] * 1.2, q.side[1] * 0.95, q.side[2] * 0.85], st(0.2, 0.7, nz) * 0.75); mix(o, q.dark, st(0.75, 1.0, er / hypot(J.earE[0] - J.ear[0], J.earE[1] - J.ear[1], J.earE[2] - J.ear[2])) * 0.6); } }
      const nd = hypot(y - ns[0], z - ns[1] - (k.disc ? 0 : 0.006 * u)); if (hd) { const nr = (k.disc ? 0.055 : base === 'rabbit' ? 0.030 : 0.034) * u; mix(o, k.noseC || (k.disc ? [0.10, 0.055, 0.045] : base === 'rabbit' ? [0.30, 0.14, 0.12] : [0.012, 0.011, 0.011]), st(nr * 1.12, nr * 0.88, nd)); const e = hypot(ax - ex[0], y - ex[1], z - ex[2]); mix(o, q.dark, st(ex[3] * 2.0, ex[3] * 1.35, e) * 0.85); }
      if (k.foot === 'hoof' && y < 0.045 * u) mix(o, [0.020, 0.017, 0.015], 0.95);
      const v = 0.86 + n2 * 0.16 + n1 * 0.08; o[0] *= v; o[1] *= v; o[2] *= v;
      if (inf) { const p = fbm(x * 5 / u + 41.3, y * 5 / u, z * 5 / u) * 0.5 + 0.5; o[5] = st(0.52, 0.66, p) * (hd ? 0.6 : 1) * (y > k.legY * 0.6 ? 1 : 0.4); o[3] = 0.42 * st(0.44, 0.58, p) + (hd ? st(0.13 * u, 0.03 * u, hypot(y - ns[0], z - ns[1])) * 0.9 : 0); o[4] += 0.25; }
    };
  }

  // ---- which bones move a point
  const segD = (x, y, z, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), u = clamp(t, 0, 1); return [hypot(x - a[0] - dx * u, y - a[1] - dy * u, z - a[2] - dz * u), t]; };
  function weighF(k) {
    const J = k.J, u = k.L, c3 = (q) => [0, q[0], q[1]], n1 = c3(J.neck1), hj = c3(J.head), ns = c3(J.nose), jw = J.jaw, up = hypot(J.nose[0] - jw[0], J.nose[1] - jw[1]), my = (J.nose[0] - jw[0]) / up, mz = (J.nose[1] - jw[1]) / up, t1 = c3(J.tail1), te = c3(J.tailE), zm = (k.F[0][2] + k.H[0][2]) / 2, nl = hypot(hj[1] - n1[1], hj[2] - n1[2]);
    return (x, y, z, w) => {
      w.fill(0); const ax = abs(x), side = x >= 0 ? 0 : 1; let rest = 1;
      // the legs
      const front = z > zm, L = front ? k.F : k.H, b0 = (front ? B.FL : B.HL) + side * 4, rr = front ? k.legR.F : k.legR.H, [d0, s0] = segD(ax, y, z, L[0], L[1]), Bj = L[1], Cj = L[2], Dj = L[3], bw = 0.045 * u;
      let leg = st(0.115 * u + rr[0], 0.02 * u + rr[0], d0) * st(-0.10, 0.62, s0); const low = Bj[1] - 0.01 * u; if (y < low + 0.05 * u) leg = max(leg, st(low + 0.05 * u, low - 0.03 * u, y));
      if (leg > 0) { const wb = st(Bj[1] + bw, Bj[1] - bw, y), wc = st(Cj[1] + bw * 0.6, Cj[1] - bw * 0.6, y), wd = st(Dj[1] + bw * 0.45, Dj[1] - bw * 0.35, y); w[b0] = leg * (1 - wb); w[b0 + 1] = leg * wb * (1 - wc); w[b0 + 2] = leg * wc * (1 - wd); w[b0 + 3] = leg * wc * wd; rest = 1 - leg; if (y < low - 0.03 * u) rest = 0; }
      if (rest <= 0) return;
      // tail
      const [td, tt] = segD(x, y, z, t1, te); let tw = st(-0.12, 0.14, tt) * st(k.tailR[1] * 2.6, k.tailR[1] * 1.7, td); if (z > J.tail1[1] + 0.02 * u) tw = 0; if (tw > 0) { const h = st(0.30, 0.55, tt); w[B.tail1] = rest * tw * (1 - h); w[B.tail2] = rest * tw * h; rest *= 1 - tw; }
      // neck and head
      const [nd, nt] = segD(0, y, z, n1, hj), [hd2] = segD(0, y, z, hj, ns); let nw = st(-0.16, 0.26, nt); if (nw > 0) {
        const hb = 0.045 * u, wh = st(-hb, hb, nd - hd2), h2 = st(0.34, 0.66, nt); let hw = rest * nw * wh; w[B.neck1] += rest * nw * (1 - wh) * (1 - h2); w[B.neck2] += rest * nw * (1 - wh) * h2;
        const E0 = J.ear, E1 = J.earE, [ed, et] = segD(ax, y, z, E0, E1), ew = st(0.05, 0.35, et) * st(k.earR * 1.7, k.earR * 1.2, ed); if (ew > 0) { w[side ? B.earR : B.earL] = hw * ew; hw *= 1 - ew; }
        const Y = y - jw[0], Q = z - jw[1], al = Y * my + Q * mz, si = Y * mz - Q * my + 0.012 * u, j = st(0.004 * u, -0.004 * u, si) * st(0, 0.05 * u, al); w[B.jaw] = hw * j; w[B.head] += hw * (1 - j); rest *= 1 - nw; void nl;
      }
      const c = st(J.root[1] + 0.08 * u, J.chest[1] + 0.02 * u, z); w[B.root] += rest * (1 - c); w[B.chest] += rest * c;
    };
  }

  // ---- horns, teeth and claws: a bent, tapering rod
  function rodM(pts, sides = 6) {
    const pos = [], nor = [], idx = [], n = pts.length; for (let i = 0; i < n; i++) { const a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)], p = pts[i]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; let ux = abs(ty) > 0.9 ? 1 : 0, uy = abs(ty) > 0.9 ? 0 : 1, uz = 0; const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux, vl = hypot(vx, vy, vz) || 1, V = [vx / vl, vy / vl, vz / vl]; ux = V[1] * tz - V[2] * ty; uy = V[2] * tx - V[0] * tz; uz = V[0] * ty - V[1] * tx;
      for (let s = 0; s < sides; s++) { const c = cos(s / sides * 2 * PI), q = sin(s / sides * 2 * PI), nx = ux * c + V[0] * q, ny = uy * c + V[1] * q, nz = uz * c + V[2] * q; pos.push(p[0] + nx * p[3], p[1] + ny * p[3], p[2] + nz * p[3]); nor.push(nx, ny, nz); } }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides, c = a + sides, d = b + sides; idx.push(a, b, d, a, d, c); } return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx, n: pos.length / 3 };
  }
  const flipM = (m) => { const p = m.pos.slice(), n = m.nor.slice(), idx = []; for (let i = 0; i < p.length; i += 3) { p[i] = -p[i]; n[i] = -n[i]; } for (let i = 0; i < m.idx.length; i += 3) idx.push(m.idx[i], m.idx[i + 2], m.idx[i + 1]); return { pos: p, nor: n, idx, n: m.n }; };
  const ballM = (c, r, a = 12, b = 9) => { const g = Z.Geo.sphere(r, a, b), P = g.attributes.position.array, n = P.length / 3, pos = new Float32Array(P.length); for (let i = 0; i < n; i++) { pos[i * 3] = P[i * 3] + c[0]; pos[i * 3 + 1] = P[i * 3 + 1] + c[1]; pos[i * 3 + 2] = P[i * 3 + 2] + c[2]; } return { pos, nor: new Float32Array(g.attributes.normal.array), idx: Array.from(g.index.array), n }; };

  // ---- gather: hide, hard parts and glowing eyes in one geometry
  function* gather(parts, scale) {
    const pos = [], nor = [], uv = [], col = [], body = [], si = [], sw = [], index = [], groups = [], w = new Float32Array(NB), o = [1, 1, 1, 0, 0, 0]; let nv = 0;
    for (const gname of ['hide', 'hard', 'glow']) {
      const start = index.length;
      for (const p of parts) if (p.group === gname) {
        const m = p.m, base = nv;
        for (let i = 0; i < m.n; i++) {
          const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], a = m.nor[i * 3], b = m.nor[i * 3 + 1], c = m.nor[i * 3 + 2]; pos.push(x * scale, y * scale, z * scale); nor.push(a, b, c); uv.push(abs(x) * 0.8 + y, z - y * 0.35);
          if (p.tint) { p.tint(x, y, z, a, b, c, o); const ao = m.ao ? Math.pow(m.ao[i], 1.1) : 1, s = (p.shade || 1) * ao; col.push(max(0, o[0]) * s, max(0, o[1]) * s, max(0, o[2]) * s); body.push(o[3], o[4], o[5]); } else { col.push(...p.rgb); body.push(0, 0, 0); }
          if (p.bone != null) { si.push(p.bone, 0, 0, 0); sw.push(1, 0, 0, 0); } else { p.weigh(x, y, z, w); let t = 0; const B4 = [0, 0, 0, 0], V4 = [0, 0, 0, 0]; for (let q = 0; q < 4; q++) { let bi = -1, bv = 0.004; for (let j = 0; j < NB; j++) if (w[j] > bv) { bv = w[j]; bi = j; } if (bi < 0) break; B4[q] = bi; V4[q] = bv; w[bi] = 0; t += bv; } t = t || 1; si.push(...B4); sw.push(V4[0] / t, V4[1] / t, V4[2] / t, V4[3] / t); }
          nv++; if (nv % 300 === 299) yield;
        }
        for (const i of m.idx) index.push(base + i);
      }
      if (index.length > start) groups.push([gname, start, index.length - start]);
    }
    const g = new Z.S.BufferGeometry(), A = (n, a, q) => g.setAttribute(n, new Z.S.BufferAttribute(new Float32Array(a), q)); A('position', pos, 3); A('normal', nor, 3); A('uv', uv, 2); A('color', col, 3); A('aBody', body, 3); A('skinIndex', si, 4); A('skinWeight', sw, 4);
    g.setIndex(new Z.S.BufferAttribute(nv > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1)); g.userData.groups = groups.map(q => q[0]); groups.forEach((q, i) => g.addGroup(q[1], q[2], i)); g.computeBoundingSphere(); g.userData.shared = true; return g;
  }
  // long hairs standing out from the neck, back and tail, so its outline is not a hard edge
  function tufts(m, k, kind0, tint, inf, rnd) {
    const base = famOf(kind0);
    const pos = [], nor = [], idx = [], u = k.L, J = k.J; let n = 0; const want = k.tufts || (base === 'rabbit' ? 160 : base === 'deer' ? 260 : 720);
    for (let t = 0; t < want * 9 && n < want * 3; t++) {
      const i = (rnd() * m.n) | 0, x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], a = m.nor[i * 3], b = m.nor[i * 3 + 1], c = m.nor[i * 3 + 2]; if (y < k.legY * 1.05) continue;
      let l = 0.030; const neck = st(J.chest[1], J.neck1[1] + 0.02, z), top = st(0.1, 0.8, b), tail = st(J.tail1[1] + 0.02, J.tail2[1], z); if (base === 'wolf') l = 0.034 + 0.030 * neck + 0.022 * top + 0.030 * tail; else if (base === 'bear') l = 0.050 + 0.030 * neck; else if (base === 'boar') l = 0.028 + 0.075 * top * st(J.root[1], J.chest[1], z); else if (base === 'deer') l = 0.016 + 0.045 * tail; else l = 0.012 + 0.018 * tail; if (k.coat) l *= k.coat;
      if (rnd() > 0.35 + 0.65 * max(neck, top, tail) || inf && rnd() < 0.45) continue; l *= (0.7 + rnd() * 0.6);
      let dx = (rnd() - 0.5) * 0.4, dy = -0.35 + (rnd() - 0.5) * 0.3, dz = -0.9; const dn = dx * a + dy * b + dz * c; dx -= a * dn; dy -= b * dn; dz -= c * dn; const dl = hypot(dx, dy, dz) || 1, lift = 0.42 + rnd() * 0.25; dx = dx / dl + a * lift; dy = dy / dl + b * lift; dz = dz / dl + c * lift;
      const sx = dy * c - dz * b, sy = dz * a - dx * c, sz = dx * b - dy * a, sl = hypot(sx, sy, sz) || 1, wd = l * 0.13 / sl, q = pos.length / 3, X = x - a * 0.004 * u, Y = y - b * 0.004 * u, Q = z - c * 0.004 * u;
      pos.push(X - sx * wd, Y - sy * wd, Q - sz * wd, X + sx * wd, Y + sy * wd, Q + sz * wd, X + dx * l, Y + dy * l, Q + dz * l); for (let r = 0; r < 3; r++) nor.push(a, b, c); idx.push(q, q + 1, q + 2, q, q + 2, q + 1); n += 3;
    }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx, n: pos.length / 3 };
  }

  function* buildKind(kind) {
    const inf = kind.startsWith('infected_'), base = baseOf(kind), k = K[base], J = k.J, f = shapeF(k, inf), tint = tintF(base, k, inf), weigh = weighF(k), scale = k.scale || 1;
    let s = 77; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const zb = [J.tailE[1] - k.tailR[1] - 0.06 * k.L, J.nose[1] + 0.06 * k.L], yT = max(J.earE[1], J.chest[0] + 0.32 * k.L) + 0.05 * k.L, wid = max(...k.e.map(q => q[0] + q[3]), k.H[1][0] + k.legR.H[0], J.earE[0]) + 0.045 * k.L, O = { ao: [0.012 * k.L, 0.04 * k.L, 0.09 * k.L] };
    const make = function* (q) {
      const [hB, hH, hL] = k.h.map(h => h * q), ov = 0.6, out = []; const bx = k.cutY ? [-wid, k.legY - hB, zb[0], wid, k.cutY + hB, zb[1]] : [-wid, k.legY - hB, zb[0], wid, yT, k.cutZ + hB], hx = k.cutY ? [-wid, k.cutY - hB * ov, J.head[1] - 0.12 * k.L, wid, yT, zb[1]] : [-wid * 0.95, J.nose[0] - 0.16 * k.L, k.cutZ - hB * ov, wid * 0.95, yT, zb[1]];
      out.push(yield* S.nets(f, bx, hB, O)); out.push(yield* S.nets(f, hx, hH, O));
      for (const L of [k.F, k.H]) { const lo = min(L[2][2], L[3][2], L[1][2]) - 0.09 * k.L, hi = max(L[4][2], L[1][2]) + 0.09 * k.L, xo = max(L[1][0], L[2][0]) + k.legR.H[0] + 0.05 * k.L; out.push(yield* S.nets(f, [0.002, -0.01, lo, xo, k.legY + hB * ov, hi], hL, O)); out.push(flipM2(out[out.length - 1])); }
      return out;
    };
    const flipM2 = (m) => Object.assign(flipM(m), { ao: m.ao });
    const nearM = yield* make(1), farM = yield* make(2.1), hard = [], e = k.eye, bone = [0.42, 0.36, 0.25];
    for (const sx of [1, -1]) hard.push({ group: inf ? 'glow' : 'hard', m: ballM([sx * e[0], e[1], e[2]], e[3]), rgb: inf ? [1.4, 0.35, 0.18] : k.iris || (base === 'wolf' ? [0.30, 0.17, 0.035] : [0.020, 0.012, 0.008]), bone: B.head });
    if (!inf && (k.iris || base === 'wolf')) for (const sx of [1, -1]) hard.push({ group: 'hard', m: ballM([sx * (e[0] + e[3] * 0.42), e[1], e[2] + e[3] * 0.62], e[3] * 0.42, 8, 6), rgb: [0.004, 0.004, 0.004], bone: B.head });
    const pair = (pts, rgb, b, sides) => { const m = rodM(pts, sides); hard.push({ group: 'hard', m, rgb, bone: b }, { group: 'hard', m: flipM(m), rgb, bone: b }); };
    if (base === 'deer') { // antlers: a beam that sweeps out and forward, with four points standing on it
      const beam = [[0.032, 1.445, 0.745, 0.0135], [0.055, 1.50, 0.715, 0.0125], [0.110, 1.575, 0.690, 0.0115], [0.175, 1.655, 0.705, 0.0100], [0.215, 1.735, 0.765, 0.0082], [0.215, 1.800, 0.845, 0.0060], [0.195, 1.835, 0.905, 0.0015]], c = [0.30, 0.215, 0.13], tip = [0.055, 1.52, 0.712];
      pair(beam, c, B.head, 7); pair([[tip[0], tip[1] - 0.01, tip[2], 0.0085], [0.060, 1.545, 0.760, 0.0060], [0.062, 1.585, 0.785, 0.0012]], c, B.head, 5); for (const [i, h, dz] of [[2, 0.150, 0.01], [3, 0.165, 0.02], [4, 0.120, 0.02]]) { const b = beam[i]; pair([[b[0], b[1] - 0.006, b[2], b[3] * 0.85], [b[0] + 0.012, b[1] + h * 0.5, b[2] - dz, b[3] * 0.6], [b[0] + 0.004, b[1] + h, b[2] + dz, 0.0012]], c, B.head, 5); }
    }
    if (k.horns) k.horns(pair, hard, B, { rodM, ballM, flipM });
    const jw = J.jaw, ns = J.nose, up = hypot(ns[0] - jw[0], ns[1] - jw[1]), my = (ns[0] - jw[0]) / up, mz = (ns[1] - jw[1]) / up, on = (al, si) => [jw[0] + my * al + mz * (si - 0.012 * k.L), jw[1] + mz * al - my * (si - 0.012 * k.L)];
    if (k.fangs) { const c = inf ? [0.40, 0.31, 0.15] : [0.55, 0.50, 0.38], g = k.fangs; const tooth = (al, x, l, r, dn, b) => { const [y0, z0] = on(al, dn ? 0.006 * k.L : -0.006 * k.L), [y1, z1] = on(al + 0.004, dn ? -l : l); pair([[x, y0, z0, r], [x, (y0 + y1) / 2, (z0 + z1) / 2, r * 0.75], [x * 0.96, y1, z1, r * 0.12]], c, b, 5); };
      tooth(up * 0.80, 0.0165 * g, 0.021 * g, 0.0042 * g, true, B.head); tooth(up * 0.86, 0.0135 * g, 0.018 * g, 0.0038 * g, false, B.jaw); for (let q = 0; q < 4; q++) { tooth(up * (0.40 + q * 0.095), (0.0265 - q * 0.0022) * g, 0.0085 * g, 0.0034 * g, true, B.head); tooth(up * (0.44 + q * 0.09), (0.0220 - q * 0.0016) * g, 0.0080 * g, 0.0032 * g, false, B.jaw); } for (const x of [0.0035, 0.0100]) tooth(up * 0.93, x * g, 0.0075 * g, 0.0028 * g, true, B.head); }
    if (k.tusks) { const [y0, z0] = on(up * 0.62, -0.004); pair([[0.036, y0, z0, 0.0085], [0.062, y0 + 0.022, z0 + 0.012, 0.0080], [0.074, y0 + 0.058, z0 + 0.012, 0.0055], [0.070, y0 + 0.088, z0 - 0.002, 0.0010]], [0.50, 0.44, 0.32], B.jaw, 6); }
    if (k.claws || k.fangs) for (const [L, b0] of [[k.F, B.FL], [k.H, B.HL]]) for (const sx of [0, 1]) for (const o of [-0.62, -0.22, 0.22, 0.62]) { const T = L[4], pr = k.pawR, l = k.claws ? 0.042 : 0.013, m = rodM([[T[0] + o * pr, pr * 0.44, T[2] - pr * abs(o) * 0.5 - 0.004, pr * 0.13], [T[0] + o * pr * 1.04, pr * 0.36, T[2] - pr * abs(o) * 0.5 + l * 0.6, pr * 0.10], [T[0] + o * pr * 1.05, pr * 0.08, T[2] - pr * abs(o) * 0.5 + l, pr * 0.015]], 4); hard.push({ group: 'hard', m: sx ? flipM(m) : m, rgb: k.claws ? [0.16, 0.12, 0.08] : [0.03, 0.026, 0.022], bone: b0 + sx * 4 + 3 }); }
    void bone; yield;
    const hide = (ms) => ms.map(m => ({ group: 'hide', m, tint, weigh })), T = tufts(nearM[0], k, base, tint, inf, rnd); yield;
    const near = yield* gather([...hide(nearM), { group: 'hide', m: T, tint, weigh, shade: 1.12 }, ...hard], scale); yield;
    const far = yield* gather([...hide(farM), ...hard.slice(0, k.farHard || (base === 'deer' ? 4 : 2))], scale);
    // joints in the scaled model, each bone's place under its parent, and how each leg stands at rest
    const jt = new Array(NB), set = (i, x, y, z) => { jt[i] = [x * scale, y * scale, z * scale]; }, c3 = (n) => [0, J[n][0], J[n][1]];
    for (const n of ['root', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'tail1', 'tail2']) set(B[n], ...c3(n)); set(B.earL, ...J.ear); set(B.earR, -J.ear[0], J.ear[1], J.ear[2]);
    const legs = []; for (const [n, L] of [['FL', k.F], ['FR', k.F], ['HL', k.H], ['HR', k.H]]) { const sx = n[1] === 'L' ? 1 : -1; for (let i = 0; i < 4; i++) set(B[n] + i, sx * L[i][0], L[i][1], L[i][2]); const v = (a, b) => [L[b][1] - L[a][1], L[b][2] - L[a][2]], g = (q) => atan2(-q[1], -q[0]), l = (q) => hypot(q[0], q[1]) * scale, ab = v(0, 1), bc = v(1, 2), cd = v(2, 3), ad = v(0, 3); legs.push({ b: B[n], front: n[0] === 'F', sx, x: sx * L[3][0] * scale, z: L[3][2] * scale, hD: L[3][1] * scale, dx: sx * (L[3][0] - L[0][0]) * scale, l1: l(ab), l2: l(bc), l3: l(cd), r1: g(ab), r2: g(bc), r3: g(cd), rAD: g(ad) }); }
    const par = new Int8Array(NB).fill(-1); par[1] = 0; par[2] = 1; par[3] = 2; par[4] = 3; par[5] = 4; par[6] = 0; par[7] = 6; par[8] = par[9] = 4; for (const [b, p] of [[B.FL, 1], [B.FR, 1], [B.HL, 0], [B.HR, 0]]) { par[b] = p; par[b + 1] = b; par[b + 2] = b + 1; par[b + 3] = b + 2; }
    return { kind, base: famOf(base), own: base, inf, k, near, far, jt, par, legs, scale, L: k.L * scale, tri: [near.index.count / 3, far.index.count / 3], ...caps(k, scale) };
  }
  // what a shot can hit: rods on the bones. [bone, from, bone, to, radius, region]
  function caps(k, s) {
    const J = k.J, r = (i) => k.e[i], o = [], P = (y, z) => [0, y * s, z * s], big = k.e[0], rump = k.e[2], sq = (q) => sqrt(q[3] * q[4]) * 1.04 * s;
    o.push([B.chest, P(big[1], big[2] + big[5] * 0.35), B.root, P(rump[1], rump[2] - rump[5] * 0.15), min(sq(big), sq(k.e[1])), 'torso']); void r;
    o.push([B.neck1, P(J.neck1[0], J.neck1[1]), B.head, P(J.head[0], J.head[1]), k.c[1][7] * 1.25 * s, 'neck']); o.push([B.head, P(k.eye[1], k.eye[2] - 0.05 * k.L), B.head, P(J.nose[0], J.nose[1] - 0.03 * k.L), max(0.045 * k.L, k.eye[0] * 1.15) * s, 'head']);
    for (const [L, R, b0] of [[k.F, k.legR.F, B.FL], [k.H, k.legR.H, B.HL]]) for (const sx of [0, 1]) { const x = (q) => [(sx ? -q[0] : q[0]) * s, q[1] * s, q[2] * s], b = b0 + sx * 4; o.push([b, x(L[0]), b + 1, x(L[1]), (R[0] + 0.03 * k.L) * s, 'leg'], [b + 1, x(L[1]), b + 2, x(L[2]), (R[0] + R[1]) * 0.62 * s, 'leg'], [b + 2, x(L[2]), b + 3, x(L[3]), R[2] * 1.5 * s, 'leg']); }
    return { caps: o };
  }

  // ================================================================ made once for each kind, a slice at a time
  const made = new Map(), order = BE.order = ['infected_wolf', 'wolf', 'deer', 'infected_bear', 'bear', 'boar', 'rabbit', 'infected_raven']; let job = null, jobK = null;
  const start = (kind) => { const o = BE.builders && BE.builders[baseOf(kind)]; return o ? o(kind) : kind.endsWith('raven') ? buildRaven(kind) : buildKind(kind); }; BE.builders = {};
  Object.assign(BE, { gather, rodM, ballM, flipM, NB, fallPose });
  BE.kind = (kind) => { let m = made.get(kind); if (!m) { if (jobK === kind) { m = S.run(job); job = jobK = null; } else m = S.run(start(kind)); made.set(kind, m); } return m; };
  BE.warm = (ms = 3) => { // a few milliseconds of sculpting; true while there is more to do
    if (!job) { jobK = order.find(q => !made.has(q)); if (!jobK) return false; job = start(jobK); }
    const t = performance.now(); do { const r = job.next(); if (r.done) { made.set(jobK, r.value); job = jobK = null; break; } } while (performance.now() - t < ms); return true;
  };
  BE.ready = (kind) => made.has(kind);

  let MT = null; const mats = () => {
    const T = Z.T || (W() && W().T) || {}; if (MT) return MT;
    const std = (body, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, skinning: true, metalness: 0 }, o)); m._body = body; m._shared = true; return m; };
    const fur = (body, r) => std(body, { map: T.w_fur || T.w_hair, normalMap: T.w_furN || T.w_hairN, normalScale: new Z.M.Vector2(1.5, 1.5), roughness: r, color: new Z.M.Color(1.75, 1.75, 1.75) }); // (the coat picture is a middle grey)
    return (MT = { hide: fur(3, 0.93), sick: fur(2, 0.88), slick: std(3, { roughness: 0.40, envMapIntensity: 0.9 }), horny: std(3, { roughness: 0.74, envMapIntensity: 0.6 }), hornSick: std(2, { roughness: 0.78, envMapIntensity: 0.6 }), slickSick: std(2, { roughness: 0.52, envMapIntensity: 0.8 }), hard: std(5, { color: 0xffffff, roughness: 0.30 }), glow: (() => { const m = new THREE.MeshBasicMaterial({ color: new Z.M.Color(1, 1, 1), vertexColors: true, skinning: true, toneMapped: false }); m._shared = true; return m; })() });
  };

  // ================================================================ one animal
  const _q = new Z.M.Quaternion(), _q2 = new Z.M.Quaternion(), _q3 = new Z.M.Quaternion(), _e = new Z.M.Euler(), _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3(), _a = new Z.M.Vector3(), _b = new Z.M.Vector3();
  // No two look the same: each one has a size and a coat of its own. LOOKS: what the coat is multiplied by (r, g, b), how
  // often it turns up, and how far the size goes either way. The pattern of the kind stays; white is a clean light coat.
  const LOOKS = {
    deer: [0.13, [1, 1, 1, 5], [0.74, 0.66, 0.62, 3], [1.22, 1.04, 0.84, 3], [0.62, 0.60, 0.62, 1], [1.9, 1.95, 2.05, 0.25]], rabbit: [0.16, [1, 1, 1, 5], [0.58, 0.52, 0.50, 2], [1.35, 1.10, 0.78, 2], [0.34, 0.34, 0.38, 1], [2.0, 2.0, 2.1, 0.8]], boar: [0.17, [1, 1, 1, 4], [0.62, 0.58, 0.60, 3], [1.45, 1.05, 0.72, 2], [1.3, 1.25, 1.2, 1]],
    wolf: [0.12, [1, 1, 1, 4], [0.42, 0.42, 0.46, 2], [1.5, 1.48, 1.45, 1.4], [1.18, 0.96, 0.74, 2]], bear: [0.15, [1, 1, 1, 4], [0.42, 0.40, 0.44, 3], [1.45, 1.18, 0.82, 2]], fox: [0.11, [1, 1, 1, 6], [0.72, 0.60, 0.55, 2], [0.40, 0.44, 0.56, 1.2], [1.25, 1.12, 0.95, 1.5]],
    dog: [0.20, [1, 1, 1, 3], [0.26, 0.27, 0.31, 3], [1.75, 1.85, 2.0, 2], [0.62, 0.42, 0.34, 2.5], [1.35, 1.12, 0.72, 2], [0.72, 0.80, 0.98, 1.5]], cow: [0.09, [1, 1, 1, 4], [1.05, 0.66, 0.48, 3], [0.62, 0.52, 0.48, 2], [1.12, 1.02, 0.84, 2]], goat: [0.14, [1, 1, 1, 4], [0.62, 0.48, 0.38, 3], [0.36, 0.36, 0.40, 2], [1.25, 1.22, 1.15, 2]],
    moose: [0.10, [1, 1, 1, 4], [0.70, 0.66, 0.66, 3], [1.3, 1.12, 0.92, 2]], raven: [0.10, [1, 1, 1, 4], [1.5, 1.35, 1.15, 1], [0.8, 0.9, 1.2, 2]], vulture: [0.09, [1, 1, 1, 4], [0.76, 0.72, 0.74, 3], [1.25, 1.12, 0.98, 2]], owl: [0.12, [1, 1, 1, 4], [0.72, 0.70, 0.72, 2], [1.32, 1.22, 1.08, 2], [1.15, 0.94, 0.72, 2]], goose: [0.09, [1, 1, 1, 5], [0.82, 0.80, 0.80, 2], [1.18, 1.12, 1.04, 2]],
    trout: [0.20, [1, 1, 1, 4], [1.25, 0.92, 0.66, 2], [0.78, 0.90, 0.72, 2], [0.86, 0.96, 1.2, 2]], catfish: [0.24, [1, 1, 1, 4], [0.68, 0.70, 0.76, 2], [1.2, 1.12, 0.80, 2]], pike: [0.18, [1, 1, 1, 4], [1.2, 1.1, 0.72, 2], [0.72, 0.86, 0.74, 2]], turtle: [0.22, [1, 1, 1, 4], [0.70, 0.78, 0.60, 2], [1.22, 1.06, 0.80, 2]], otter: [0.11, [1, 1, 1, 4], [0.70, 0.66, 0.66, 3], [1.25, 1.12, 1.0, 1.5]], alligator: [0.18, [1, 1, 1, 4], [0.66, 0.72, 0.66, 3], [1.16, 1.14, 0.82, 2]],
  };
  BE.LOOKS = LOOKS; BE.vary = true; let lastLook = -1;
  const lookFor = (kind) => { const L = LOOKS[baseOf(kind)]; if (!L || !BE.vary) return { sz: 1, c: 0, n: 1 }; let s = 0, c = 1; for (let i = 1; i < L.length; i++) s += i === lastLook ? L[i][3] * 0.3 : L[i][3]; let q = Math.random() * s; for (; c < L.length - 1; c++) if ((q -= c === lastLook ? L[c][3] * 0.3 : L[c][3]) <= 0) break; lastLook = c; return { sz: 1 + L[0] * (Math.random() + Math.random() - 1), c: c - 1, n: L.length - 1 }; };
  const coats = new Map(), coatOf = (m, M, c) => { const h = hideOf(m, M); if (!c) return h; const own = baseOf(m.kind), key = own + c + (m.inf ? 'i' : ''); let q = coats.get(key); if (!q) { q = h.clone(); q._shared = true; q._body = h._body; const L = LOOKS[own][c + 1], k = m.inf ? 0.65 : 1; q.color.setRGB(h.color.r * lerp(1, L[0], k), h.color.g * lerp(1, L[1], k), h.color.b * lerp(1, L[2], k)); coats.set(key, q); } return q; };
  const hideOf = (m, M) => m.k.slick ? (m.k.slick > 1 ? (m.inf ? M.hornSick : M.horny) : m.inf ? M.slickSick : M.slick) : m.inf ? M.sick : M.hide; // scales and wet skin have no coat
  BE.make = (kind) => {
    const look = BE.like || lookFor(kind), m = BE.kind(kind), M = mats(), bones = m.jt.map(() => new Z.S.Bone()); m.jt.forEach((p, i) => { const q = m.par[i]; if (q < 0) bones[i].position.set(p[0], p[1], p[2]); else { const o = m.jt[q]; bones[q].add(bones[i]); bones[i].position.set(p[0] - o[0], p[1] - o[1], p[2] - o[2]); } });
    BE.like = null; const inv = m.jt.map(p => new Z.M.Matrix4().makeTranslation(-p[0], -p[1], -p[2])), mesh = new Z.S.SkinnedMesh(m.near, m.near.userData.groups.map(g => g === 'hide' ? coatOf(m, M, look.c) : M[g])); mesh.add(bones[0]); mesh.bind(new Z.S.Skeleton(bones, inv), new Z.M.Matrix4()); mesh.castShadow = mesh.receiveShadow = true;
    const g = new Z.S.Group(); g.add(mesh); g.userData.cullRadius = (m.L * 1.9 + 0.4) * look.sz; g.scale.setScalar(look.sz);
    return { g, legs: [], wings: [], rig: { m, sz: look.sz, coat: look.c, mesh, bones, ph: Math.random(), v: 0, k: 0, turn: 0, pitch: 0, roll: 0, neck: 0, look: 0, jaw: 0, ear: [0, 0], tail: 0, biteT: 9, drop: 0, flex: 0, t: Math.random() * 60, feet: null, off: [0, 0, 0, 0], duty: 0.64, lod: 0 } };
  };
  const setX = (b, x) => { const h = x * 0.5; b.quaternion.set(sin(h), 0, 0, cos(h)); };
  const ang2 = (y, z) => atan2(-z, -y);

  // one leg from where its shoulder is to where its foot stands
  function leg(r, L, px, py, pz, fold, flat) { const m = r.m, J = m.jt, bp = r.bones[L.b].position, jp = J[m.par[L.b]], jb = J[L.b]; let gy = 0, gz = 0; // (px, py, pz): the ankle in the space of the bone it hangs from, from the shoulder or hip
    const b = r.bones, lat = atan2(px - L.dx, -py), Y = -hypot(px - L.dx, py), dAD = wrapA(ang2(Y, pz) - L.rAD), t3 = L.r3 + dAD * 0.85 + fold; let cy = Y + cos(t3) * L.l3, cz = pz + sin(t3) * L.l3; // up the cannon bone from the ankle
    let a = hypot(cy, cz); const lo = abs(L.l1 - L.l2) + 0.004, hi = (L.l1 + L.l2) * 0.9985; if (a > hi) { const g = min(a - hi, 0.17 * m.L) / a; gy = cy * g; gz = cz * g; cy -= gy; cz -= gz; a = hypot(cy, cz); } /* the shoulder blade slides to reach further */ bp.set(jb[0] - jp[0], jb[1] - jp[1] + gy, jb[2] - jp[2] + gz); const c = clamp(a, lo, hi); if (c !== a) { cy *= c / a; cz *= c / a; a = c; }
    const tA = ang2(cy, cz), al = acos(clamp((L.l1 * L.l1 + a * a - L.l2 * L.l2) / (2 * L.l1 * a), -1, 1)), t1 = L.front ? tA + al : tA - al, by = -cos(t1) * L.l1, bz = -sin(t1) * L.l1, t2 = ang2(cy - by, cz - bz), t3b = c === a && a < hi && a > lo ? t3 : ang2(Y - gy - cy, pz - gz - cz);
    const w1 = wrapA(t1 - L.r1), w2 = wrapA(t2 - L.r2), w3 = wrapA(t3b - L.r3), hz = lat * 0.5, hx = w1 * 0.5, q = b[L.b].quaternion; q.set(cos(hz) * sin(hx), sin(hz) * sin(hx), sin(hz) * cos(hx), cos(hz) * cos(hx)); setX(b[L.b + 1], w2 - w1); setX(b[L.b + 2], w3 - w2); setX(b[L.b + 3], clamp(flat - w3, -1.3, 1.5));
  }

  const OFF = { walk: [0.25, 0.75, 0, 0.5], trot: [0.5, 0, 0, 0.5], gallop: [0.52, 0.64, 0, 0.12], hop: [0.46, 0.54, 0, 0.03] }; // FL FR HL HR
  // Pose it: where it is (a.pos), which way it faces (yaw), how fast it goes. o: { swim, graze, stalk, attack, look, y }
  // What an attack looks like (pois.js says when). crouch: weight back over the haunches, head low and still. leap: off the
  // hind legs, forelegs reaching, down on them again. rear and maul: a bear up on its hind legs, then its paw comes
  // down. scrape and rush: a boar rakes the ground, then goes head down. flinch: thrown sideways by a hit.
  const ease = (x) => x * x * (3 - 2 * x), PLAY = { up: 0, fwd: 0, nose: 0, yaw: 0, roll: 0, head: 0, hx: 0, jaw: 0, fore: 0, hind: 0, tuck: 0, paw: 0 };
  function play(r, dt, Lh, bear) {
    const A = PLAY, c = r.act; for (const k in A) A[k] = 0; if (r.shake > 0) { r.shake -= dt; A.head += 0.42 * sin(r.shake * 52) * min(1, r.shake * 6); A.jaw = max(A.jaw, 0.12); } if (!c) return A; c.t += dt; const u = min(1, c.t / c.d);
    if (c.k === 'crouch') { const e = ease(min(1, u * 1.9)), q = 0.012 * sin(c.t * 46) * e; A.up = -0.20 * Lh * e; A.fwd = -0.16 * Lh * e; A.nose = 0.10 * e; A.hx = 0.20 * e; A.head = q; A.roll = q; A.jaw = 0.20 * e; }
    else if (c.k === 'leap') { const h = sin(PI * u), o2 = 1 - ease(min(1, u / 0.18)); A.up = 0.40 * Lh * h - 0.20 * Lh * o2; A.fwd = 0.10 * Lh * h - 0.16 * Lh * o2; A.nose = -0.42 * cos(PI * min(1, u * 1.05)) * min(1, u * 7) * 0.8; A.hx = 0.18 * (1 - u) + 0.10 * h; A.jaw = u < 0.70 ? 0.80 * ease(min(1, u / 0.35)) : u < 0.80 ? 0.02 : 0.10; A.fore = u < 0.86 ? sin(PI * min(1, u / 0.86)) : 0; A.hind = u < 0.9 ? h : 0; A.tuck = u; }
    else if (c.k === 'rear' || c.k === 'maul') { const e = c.k === 'rear' ? ease(min(1, u * 1.5)) : 1 - ease(min(1, max(0, u - 0.12) / 0.38)); A.nose = -0.80 * e; A.up = 0.20 * Lh * e - (c.k === 'maul' && u > 0.45 ? 0.10 * Lh * sin(PI * min(1, (u - 0.45) / 0.55)) : 0); A.fwd = -0.22 * Lh * e + (c.k === 'maul' ? 0.16 * Lh * sin(PI * u) : 0); A.paw = e; A.hx = 0.45 * e; A.jaw = 0.55; }
    else if (c.k === 'snap') { const e = u < 0.42 ? ease(u / 0.42) : 1 - ease((u - 0.42) / 0.58); A.jaw = u < 0.40 ? 0.95 * ease(min(1, u / 0.25)) : 0.02; A.fwd = 0.22 * Lh * e; A.head = (c.side || 1) * 0.30 * e; A.hx = -0.10 * e; A.up = 0.05 * Lh * e; }
    else if (c.k === 'scrape') { const e = ease(min(1, u * 3)); A.hx = 0.42 * e; A.up = -0.05 * Lh * e; A.nose = 0.07 * e; A.paw = max(0, sin(c.t * 15)) * 0.32 * e; A.jaw = 0.15; }
    else if (c.k === 'rush') { const e = sin(PI * u); A.hx = 0.50 - 0.75 * st(0.45, 0.62, u) * e; A.nose = 0.05; A.jaw = 0.2; }
    else if (c.k === 'flinch') { const e = sin(PI * Math.pow(u, 0.55)), q = c.side || 1; A.yaw = 0.42 * e * q; A.roll = -0.30 * e * q; A.up = -0.14 * Lh * e; A.fwd = -0.10 * Lh * e; A.head = -0.62 * e * q; A.hx = -0.25 * e; A.jaw = 0.55 * e; }
    if (c.t >= c.d) r.act = c.k === 'crouch' || c.k === 'rear' || c.k === 'scrape' ? (c.t > c.d + 0.12 ? null : c) : null; return A;
  }
  // (one that is bigger or smaller than its kind walks in a world made smaller or bigger by as much, so its feet still find the ground)
  const small = { pos: new Z.M.Vector3(), rig: null }, so = {}; let sAt = null, sK = 1; const sGround = (x, z) => sAt(x * sK, z * sK) / sK;
  BE.pose = (a, yaw, speed, dt, o = {}) => {
    const s = a.rig.sz || 1; if (s === 1) return poseIt(a, yaw, speed, dt, o); const W2 = W(); sK = s; sAt = o.ground || ((x, z) => W2.heightAt(x, z)); small.pos.copy(a.pos).multiplyScalar(1 / s); small.rig = a.rig; Object.assign(so, { swim: 0, graze: 0, stalk: 0, attack: 0, look: 0, alert: 0 }, o); so.ground = sGround;
    poseIt(small, yaw, speed / s, dt, so); a.rig.mesh.parent.position.multiplyScalar(s); a.rig.base *= s; detail(a.rig, a.pos);
  };
  const poseIt = (a, yaw, speed, dt, o = {}) => {
    const r = a.rig, m = r.m, W2 = W(), bones = r.bones, J = m.jt, Lh = m.L, at = o.ground || ((x, z) => W2.heightAt(x, z)); r.t += dt; if (dt > 0.1) dt = 0.1;
    const sy = sin(yaw), cy = cos(yaw), X = a.pos.x, Zz = a.pos.z, swim = !!o.swim;
    const turn = r.yaw == null ? 0 : wrapA(yaw - r.yaw) / max(dt, 1e-3); r.yaw = yaw; r.turn = damp(r.turn, clamp(turn, -4, 4), 6, dt); r.v = damp(r.v, speed, 10, dt); const v = r.v;
    // gait
    const sq = sqrt(Lh), hop = m.k.hop, g = hop ? 'hop' : v < 1.75 * sq ? 'walk' : v < 3.7 * sq ? 'trot' : 'gallop', move = v > 0.10, gal = damp(r.gal || 0, g === 'gallop' || hop ? min(1, v / (hop ? 1.2 : 1)) : 0, 6, dt); r.gal = gal;
    const SL = g === 'walk' ? 0.80 * Lh + 0.36 * v : g === 'trot' ? 1.15 * Lh + 0.34 * v : hop ? 1.6 * Lh + 0.24 * v : 1.55 * Lh + 0.29 * v, fr = swim ? 1.5 : move ? v / SL : 0, wantD = swim ? 0.3 : min(g === 'walk' ? 0.64 : g === 'trot' ? 0.46 : 0.30, 0.95 * Lh / SL); /* no longer on the ground than a leg can reach */ r.duty = damp(r.duty, wantD, 6, dt); const duty = r.duty; r.ph = (r.ph + fr * dt) % 1;
    for (let i = 0; i < 4; i++) { let d = OFF[swim ? 'trot' : g][i] - r.off[i]; d -= Math.round(d); r.off[i] += d * (1 - Math.exp(-5 * dt)); }
    // the ground under front and back, and how it leans on it
    const zf = m.legs[0].z, zb = m.legs[2].z, gF = at(X + sy * zf, Zz + cy * zf), gB = at(X + sy * zb, Zz + cy * zb), base = swim ? a.pos.y : (gF * -zb + gB * zf) / (zf - zb), slope = swim ? 0.10 : clamp(atan2(gB - gF, zf - zb), -0.6, 0.6), gR = swim ? 0 : clamp(atan2(at(X + cy * 0.25 * Lh, Zz - sy * 0.25 * Lh) - at(X - cy * 0.25 * Lh, Zz + sy * 0.25 * Lh), 0.5 * Lh), -0.4, 0.4);
    const p2 = r.ph * 2 * PI, bob = !move || swim ? sin(r.t * 1.7) * 0.0035 * Lh : (1 - gal) * (g === 'trot' ? 0.022 : 0.010) * Lh * cos(p2 * 2 + 0.6) + gal * (hop ? 0.34 * min(1, v / 5) + 0.05 : 0.075) * Lh * sin(p2 - 0.9);
    const A = play(r, dt, Lh, m.base === 'bear'), air = r.act && r.act.k === 'leap' && r.act.t < r.act.d * 0.9;
    const lunge = r.biteT < 0.45 ? sin(PI * clamp(r.biteT / 0.45, 0, 1)) : 0; r.biteT += dt;
    r.drop = damp(r.drop, o.stalk ? 0.13 : o.attack && move ? 0.04 : v > 3 ? 0.03 : 0, 5, dt); r.pitch = damp(r.pitch, slope, 9, dt); r.roll = damp(r.roll, clamp(-r.turn * 0.045 * min(1, v / 3), -0.16, 0.16) + gR * 0.35, 6, dt);
    const pit = r.pitch - gal * (hop ? 0.24 * min(1, v / 5) : 0.095) * cos(p2 - 0.55) - lunge * 0.10 + A.nose, hc = (J[0][1] + J[1][1]) / 2, zc = (J[0][2] + J[1][2]) / 2, G0 = r.mesh.parent; r.flex = m.k.spine * gal * sin(p2 + 0.5);
    G0.position.set(X, swim ? a.pos.y : base, Zz); G0.rotation.set(0, yaw + A.yaw, 0); r.base = base;
    // body
    const q0 = _q.setFromEuler(_e.set(pit - r.flex * 0.5, 0, r.roll + A.roll)), root = bones[0]; _v.set(0, J[0][1] - hc, J[0][2] - zc).applyQuaternion(q0); root.position.set(_v.x, hc + _v.y + (r.act && r.act.k !== 'rush' ? 0 : bob) - r.drop * Lh + A.up, zc + _v.z + lunge * 0.10 * Lh + A.fwd); root.quaternion.copy(q0);
    const bend = clamp(r.turn * 0.10, -0.28, 0.28), q1 = _q2.setFromEuler(_e.set(r.flex + (m.base === 'deer' && o.graze ? r.neck * 0.14 : 0), bend, 0)); bones[1].quaternion.copy(q1);
    // neck, head, ears, jaw, tail
    const nd = m.k.neckDown; let want = o.graze ? 1 : o.stalk ? (m.base === 'deer' ? 0.2 : 0.42) : swim ? -0.12 : v > 3.2 ? (m.base === 'deer' ? 0.16 : 0.30) : o.alert ? -0.10 : 0.06; r.neck = damp(r.neck, want, o.graze || want < r.neck ? 2.6 : 5, dt); const nk = r.neck * nd + A.hx + lunge * (r.act && r.act.k === 'leap' ? 0.12 : 0.30) - (g === 'walk' && move ? 0.045 * sin(p2 * 2) : 0) - gal * 0.10 * cos(p2 - 0.55), chew = o.graze && r.neck > 0.8 ? 0.10 * max(0, sin(r.t * 7)) : 0;
    r.look = damp(r.look, clamp(o.look || 0, -1.1, 1.1), 4, dt); const lk = r.look, sway = (move ? 0 : 0.10) * sin(r.t * 0.43) * (o.graze ? 0.4 : 1), hp = -slope * 0.5 - A.nose * 0.45, hd2 = A.head; const N = (i, x, y) => bones[i].quaternion.setFromEuler(_e.set(x, y, 0));
    N(2, nk * 0.46 + hp * 0.4, (lk + sway + hd2) * 0.34 + bend * 0.5); N(3, nk * 0.34 + hp * 0.3, (lk + sway + hd2) * 0.33 + bend * 0.4); N(4, (m.base === 'deer' ? -nk * 0.50 : o.graze ? nk * 0.10 : -nk * 0.55) + hp * 0.3 - lunge * 0.35, (lk + sway + hd2) * 0.33);
    r.jaw = damp(r.jaw, A.jaw > 0 ? A.jaw : lunge > 0 ? 0.62 : m.inf ? 0.22 + 0.08 * sin(r.t * 5) : (m.base === 'wolf' || m.base === 'bear') && v > 3 ? 0.17 + 0.05 * sin(r.t * 14) : 0, lunge > 0 || A.jaw > 0 ? 34 : 9, dt); setX(bones[5], r.jaw + chew);
    for (let i = 0; i < 2; i++) { const fl = noise(r.t * 1.3 + i * 9, i * 7.7, 1.5); let e = o.attack || v > 4 ? 0.75 : fl > 0.55 ? 0.5 : 0; r.ear[i] = damp(r.ear[i], e, 14, dt); bones[8 + i].quaternion.setFromEuler(_e.set(-r.ear[i] * 0.9, (i ? -1 : 1) * r.ear[i] * 0.35, 0)); }
    const tl = m.base === 'deer' && v > 3 ? -1.7 : m.base === 'boar' && v > 3 ? -1.4 : v > 3 ? -0.55 : 0; r.tail = damp(r.tail, tl, 7, dt); bones[6].quaternion.setFromEuler(_e.set(r.tail * 0.7 - pit * 0.6, 0.18 * sin(r.t * (move ? 5 : 1.6)), 0)); bones[7].quaternion.setFromEuler(_e.set(r.tail * 0.35 + 0.10 * sin(r.t * 2.1), 0.26 * sin(r.t * (move ? 5 : 1.6) - 0.8), 0));
    // feet: set down, stood on, picked up
    if (!r.feet) r.feet = m.legs.map(L => { const x = X + cy * L.x + sy * L.z, z = Zz - sy * L.x + cy * L.z; return { x, z, y: at(x, z), sw: -1, x0: x, z0: z, y0: 0, x1: x, z1: z, y1: 0 }; });
    _q3.copy(q0).multiply(q1); let busy = 0; for (const f of r.feet) if (f.sw >= 0) busy++;
    for (let i = 0; i < 4; i++) {
      const L = m.legs[i], f = r.feet[i], hx = X + cy * L.x + sy * L.z, hz = Zz - sy * L.x + cy * L.z; let up = 0, s = 0;
      if (hypot(f.x - hx, f.z - hz) > 1.35 * Lh) { f.x = hx; f.z = hz; f.y = at(hx, hz); f.sw = -1; }
      if (air && !swim) { // in the air: forelegs reach, hind legs push off and are drawn up under it
        const w = L.front ? A.fore : A.hind, z = L.z + (L.front ? 0.52 * w : lerp(-0.62, 0.30, ease(A.tuck)) * w) * Lh, y = (L.front ? 0.30 + 0.10 * w : lerp(0.10, 0.34, A.tuck)) * Lh * w + A.up * 0.8; f.x = X + cy * L.x + sy * z; f.z = Zz - sy * L.x + cy * z; f.y = max(at(f.x, f.z), base + y); f.sw = -1; up = 0.55 * w; }
      else if (swim) { const w = p2 + r.off[i] * 2 * PI, x = L.z + sin(w) * 0.26 * Lh; f.x = X + cy * L.x + sy * x; f.z = Zz - sy * L.x + cy * x; f.y = a.pos.y + 0.16 * Lh + max(0, cos(w)) * 0.16 * Lh; f.sw = -1; up = max(0, cos(w)); }
      else if (move) {
        const ph = (r.ph + r.off[i] + 4) % 1; if (ph < duty) { if (f.sw >= 0) { f.sw = -1; f.x = f.x1; f.z = f.z1; f.y = at(f.x, f.z); } }
        else { s = (ph - duty) / (1 - duty); if (f.sw < 0) { f.x0 = f.x; f.z0 = f.z; f.y0 = f.y; } f.sw = s; const ahead = v * (duty / (2 * fr) + (1 - s) * (1 - duty) / fr); f.x1 = hx + sy * ahead; f.z1 = hz + cy * ahead; if (((r.n = (r.n || 0) + 1) & 3) === 0 || !f.y1) f.y1 = at(f.x1, f.z1); }
      } else if (f.sw < 0) { if (busy < 1 && hypot(f.x - hx, f.z - hz) > 0.085 * Lh) { f.sw = 0; f.x0 = f.x; f.z0 = f.z; f.y0 = f.y; f.x1 = hx; f.z1 = hz; f.y1 = at(hx, hz); busy++; } }
      else { f.sw += dt / 0.34; s = f.sw; f.x1 = hx; f.z1 = hz; if (f.sw >= 1) { f.sw = -1; f.x = hx; f.z = hz; f.y = f.y1; } }
      if (f.sw >= 0) { s = f.sw; const e = s * s * (3 - 2 * s); f.x = lerp(f.x0, f.x1, e); f.z = lerp(f.z0, f.z1, e); up = sin(PI * Math.pow(s, 0.85)); f.y = lerp(f.y0, f.y1, e) + up * Lh * (move ? (g === 'walk' ? 0.10 : g === 'trot' ? 0.16 : 0.22) : 0.06); }
      // the ankle, seen from the hip or shoulder
      const dx = f.x - X, dz = f.z - Zz, lx = dx * cy - dz * sy, lz = dx * sy + dz * cy, ly = f.y - G0.position.y + L.hD; let paw = 0; if (L.front && A.paw > 0) paw = r.act && r.act.k === 'scrape' ? (i === (r.pawI || 0) ? A.paw : 0) : A.paw * (i === (r.pawI || 0) ? 1.9 : 1.35);
      _v2.set(lx, ly + paw * 0.42 * Lh, lz + paw * 0.30 * Lh).sub(root.position); let ax, ay, az;
      if (L.front) { _v2.applyQuaternion(_q3b.copy(q0).invert()); _v2.sub(bones[1].position); _v2.applyQuaternion(_q3b.copy(q1).invert()); ax = J[L.b][0] - J[1][0]; ay = J[L.b][1] - J[1][1]; az = J[L.b][2] - J[1][2]; } else { _v2.applyQuaternion(_q3b.copy(q0).invert()); ax = J[L.b][0] - J[0][0]; ay = J[L.b][1] - J[0][1]; az = J[L.b][2] - J[0][2]; }
      const par = L.front ? pit + r.flex * 0.5 : pit - r.flex * 0.5; leg(r, L, _v2.x - ax, _v2.y - ay, _v2.z - az, up * (L.front ? 1.15 : -0.55) * (move || swim ? 1 : 0.6), -par + slope + up * (L.front ? 0.9 : 0.7) * (move ? 1 : 0.4));
    }
    if (a !== small) detail(r, a.pos);
  };
  const _q3b = new Z.M.Quaternion();
  const detail = (r, p) => { const G = Z.Game && Z.Game.P, d = G ? hypot(G.pos.x - p.x, G.pos.z - p.z) : 0, far = r.lod ? d > 21 : d > 25; if (far !== !!r.lod) { r.lod = far ? 1 : 0; r.mesh.geometry = far ? r.m.far : r.m.near; r.mesh.material = r.mesh.geometry.userData.groups.map(g => g === 'hide' ? coatOf(r.m, mats(), r.coat) : mats()[g]); } };
  BE.bite = (a) => { if (a.rig) { a.rig.biteT = 0; a.rig.pawI = Math.random() < 0.5 ? 0 : 1; } };

  // ================================================================ hits
  BE.hit = (a, o, d, maxD) => {
    const r = a.rig, C = r.m.caps; if (!C) return null; const cx = a.pos.x - o.x, cyy = a.pos.y + r.m.L * 0.8 - o.y, cz = a.pos.z - o.z, tc = cx * d.x + cyy * d.y + cz * d.z, R = r.m.L * 1.7; if (tc < -R || tc > maxD + R || cx * cx + cyy * cyy + cz * cz - tc * tc > R * R) return null;
    r.mesh.updateMatrixWorld(true); const J = r.m.jt; let best = null; const pt = (b, p, out) => out.set(p[0] - J[b][0], p[1] - J[b][1], p[2] - J[b][2]).applyMatrix4(r.bones[b].matrixWorld);
    const by = max(0, 1 - tc / 7) * 0.05; // point blank, a hand's breadth is not a miss
    for (const [b0, p0, b1, p1, rad0, region] of C) { const rad = rad0 * (r.sz || 1) + by; pt(b0, p0, _a); pt(b1, p1, _b); const [dd, t] = Z.Zombies.raySeg(o, d, _a, _b, _v2); if (dd < rad && t < maxD && (!best || t < best.t)) best = { t: max(0.01, t - sqrt(rad * rad - dd * dd)), region }; }
    return best;
  };

  // ================================================================ death: the legs go, it rolls onto its side and stays there
  BE.fallen = [];
  BE.fall = (a, dir, vel) => {
    const r = a.rig; if (!r) return false; const side = dir ? ((dir.x * cos(r.yaw || 0) - dir.z * sin(r.yaw || 0)) >= 0 ? 1 : -1) : Math.random() < 0.5 ? 1 : -1, s = r.yaw || 0;
    BE.fallen.push({ a, r, side, t: 0, roll: 0, w: 0.5, life: 110 + Math.random() * 30, vx: (vel ? vel.x : sin(s) * r.v) + (dir ? dir.x * 0.8 : 0), vz: (vel ? vel.z : cos(s) * r.v) + (dir ? dir.z * 0.8 : 0), rnd: Array.from({ length: 12 }, () => Math.random()), y: a.pos.y, vy: 0, start: r.bones.map(b => b.quaternion.clone()), p0: r.bones[0].position.clone(), rest: false });
    if (BE.fallen.length > 10) drop(0); return true;
  };
  const drop = (i) => { const f = BE.fallen[i]; W().scene && W().scene.remove(f.a.mesh); Z.disposeObj && Z.disposeObj(f.a.mesh); BE.fallen.splice(i, 1); };
  BE.clear = () => { while (BE.fallen.length) drop(0); };
  BE.update = (dt, P) => {
    for (let i = BE.fallen.length - 1; i >= 0; i--) {
      const f = BE.fallen[i], a = f.a, r = f.r, m = r.m, W2 = W(); f.t += dt; const far = P ? hypot(P.pos.x - a.pos.x, P.pos.z - a.pos.z) : 0;
      if (f.t > f.life || far > 95) { drop(i); continue; } if (P) detail(r, a.pos); if (f.rest && f.t < f.life - 3) continue;
      const G0 = a.mesh, L = m.L; if (m.fallPose) { m.fallPose(f, dt); continue; }
      if (f.t >= f.life - 3 && f.rest) { G0.position.y = f.yR - (f.t - f.life + 3) / 3 * 0.5 * L; continue; }
      const k = Math.exp(-(f.t < 0.35 ? 1.6 : 4.5) * dt); f.vx *= k; f.vz *= k; a.pos.x += f.vx * dt; a.pos.z += f.vz * dt; W2.pushOut && W2.pushOut(a.pos, 0.25 * L, a.pos.y, 0.6);
      const buck = st(0, 0.34, f.t), wd = (m.k.e[0][3] + 0.02 * m.k.L) * m.scale, H0 = m.jt[0][1], lim = PI / 2 - 0.06; // buckle, then over
      if (f.t > 0.10) { f.w += (5.5 + 9 * sin(min(f.roll, 1.4))) * dt; f.roll += f.w * dt; if (f.roll > lim) { f.roll = lim; if (f.w > 1.1) { f.w *= -0.20; if (!f.hit) { f.hit = 1; Z.Audio && Z.Audio.thud && Z.Audio.thud(a.pos, min(1.2, L)); Z.FX && Z.FX.dirtBurst && L > 0.4 && Z.FX.dirtBurst(a.pos, 0.35 * L); } } else f.w = 0; } }
      const gy = W2.heightAt(a.pos.x, a.pos.z), wy = W2.waterAt ? W2.waterAt(a.pos.x, a.pos.z, gy) : null, fl = wy != null && wy - gy > 0.5 * L ? wy - 0.55 * wd : gy; f.y = f.y > fl ? max(fl, f.y - 7 * dt) : damp(f.y, fl, 8, dt); a.pos.y = f.y;
      const e = 0.5 * L, sl = wy != null && fl > gy ? 0 : clamp(atan2(W2.heightAt(a.pos.x - sin(r.yaw) * e, a.pos.z - cos(r.yaw) * e) - W2.heightAt(a.pos.x + sin(r.yaw) * e, a.pos.z + cos(r.yaw) * e), 2 * e), -0.6, 0.6), rx = cos(r.yaw), rz = -sin(r.yaw), sr = clamp(atan2(W2.heightAt(a.pos.x + rx * e, a.pos.z + rz * e) - W2.heightAt(a.pos.x - rx * e, a.pos.z - rz * e), 2 * e), -0.6, 0.6);
      G0.position.set(a.pos.x, f.y, a.pos.z); G0.rotation.set(0, r.yaw, 0); const b = r.bones, ro = -f.side * f.roll + sr * st(0.4, 1.2, f.roll), c = cos(f.roll), sR = sin(f.roll), hy = lerp(f.p0.y, H0 * 0.70, buck);
      b[0].position.set(f.side * sR * (hy - wd) * 0.55, wd * sR + hy * c * (1 - 0.15 * buck), f.p0.z); b[0].quaternion.setFromEuler(_e.set(sl * st(0.2, 1, f.roll) + 0.16 * buck * c, 0, ro));
      const q = f.rnd, g = st(0.05, 0.85, f.t), S0 = (i2, x, y, z) => { _q2.setFromEuler(_e.set(x, y, z || 0)); b[i2].quaternion.copy(f.start[i2]).slerp(_q2, g); };
      S0(1, (q[0] - 0.5) * 0.25, (q[1] - 0.5) * 0.3); S0(2, 0.15 + q[2] * 0.25, -f.side * 0.0, -f.side * 0.16); S0(3, 0.10 + q[3] * 0.2, 0, -f.side * 0.12); S0(4, -0.15 + q[4] * 0.25, 0, -f.side * 0.10); S0(5, 0.28 + q[5] * 0.15, 0); S0(6, (q[6] - 0.5) * 0.5, 0, f.side * 0.25); S0(7, 0.1, 0); S0(8, -0.3, 0); S0(9, -0.2, 0);
      const twitch = f.t > 0.7 && f.t < 2.6 ? 0.10 * sin(f.t * 23) * max(0, sin(f.t * 4.1)) * (2.6 - f.t) / 1.9 : 0;
      m.legs.forEach((l, n) => { const top = (l.sx > 0) !== (f.side > 0), w = q[6 + n], sag = f.side * (top ? 0.26 + 0.14 * w : 0.04); // the upper legs hang down to the ground
        _e.set((l.front ? -0.30 - w * 0.35 : 0.22 + w * 0.30) + twitch, 0, sag); b[l.b].quaternion.copy(f.start[l.b]).slerp(_q2.setFromEuler(_e), g); _e.set(l.front ? 0.35 + w * 0.5 : -0.10 - w * 0.3, 0, 0); b[l.b + 1].quaternion.copy(f.start[l.b + 1]).slerp(_q2.setFromEuler(_e), g); _e.set(l.front ? 0.15 + w * 0.4 : 0.10 + w * 0.3, 0, 0); b[l.b + 2].quaternion.copy(f.start[l.b + 2]).slerp(_q2.setFromEuler(_e), g); _e.set(0.35 + w * 0.3, 0, 0); b[l.b + 3].quaternion.copy(f.start[l.b + 3]).slerp(_q2.setFromEuler(_e), g); });
      if (f.t > 3 && hypot(f.vx, f.vz) < 0.02 && f.w === 0) { f.rest = !(wy != null && fl > gy); f.yR = f.y; }
    }
  };

  // ================================================================ the raven: sculpted body, feathers laid out one by one on two-part wings
  const RB = { root: 0, neck: 2, head: 4, jaw: 5, tail: 6, w1L: 8, w2L: 9, w3L: 10, w1R: 12, w2R: 13, w3R: 14, legs: 18 };
  function* buildRaven(kind) {
    const inf = kind.startsWith('infected_'), s = 1.18, eye = [0.0235, 0.058, 0.262, 0.0062], sd = 3.7;
    const f = (x0, y, z) => {
      const ax = abs(x0); let d = ell(x0, y, z + 0.01, 0.062, 0.062, 0.150); d = smin(d, ell(x0, y + 0.008, z - 0.075, 0.056, 0.056, 0.080), 0.04); d = smin(d, cap(x0, y, z, 0, 0.012, 0.12, 0, 0.045, 0.215, 0.046, 0.036), 0.035); d = smin(d, ell(x0, y - 0.052, z - 0.240, 0.0315, 0.0320, 0.045), 0.025);
      d = smin(d, cap(x0, y, z, 0, 0.050, 0.272, 0, 0.044, 0.330, 0.0170, 0.0085), 0.012); d = smin(d, cap(x0, y, z, 0, 0.044, 0.330, 0, 0.031, 0.350, 0.0085, 0.0025), 0.006); d = smin(d, cap(x0, y, z, 0, 0.034, 0.272, 0, 0.031, 0.325, 0.0110, 0.0035), 0.008); d = smax(d, -max(abs(y - 0.0385 + (z - 0.29) * 0.06) - (inf ? 0.0022 : 0.0010), 0.275 - z), 0.0015);
      d = smin(d, ell(x0, y - 0.004, z + 0.170, 0.034, 0.024, 0.070), 0.03); d = smin(d, cap(ax, y, z, 0.026, -0.045, -0.03, 0.030, -0.085, -0.010, 0.022, 0.012), 0.02);
      d -= 0.0035 * noise(ax * 70, y * 60, z * 26 + sd) * st(0.27, 0.22, z); if (inf) d += 0.006 * st(0.5, 0.65, fbm(x0 * 14 + 9, y * 14, z * 14) * 0.5 + 0.5) * st(0.25, 0.2, z); return d;
    };
    const tint = (x, y, z, nx, ny, nz, o) => { const n = noise(x * 60, y * 60, z * 30), beak = st(0.266, 0.274, z), g = 0.014 + 0.006 * n; o[0] = g; o[1] = g * 1.02; o[2] = g * 1.22; if (beak > 0) { o[0] = lerp(o[0], 0.022, beak); o[1] = lerp(o[1], 0.021, beak); o[2] = lerp(o[2], 0.021, beak); } const p = inf ? fbm(x * 14 + 9, y * 14, z * 14) * 0.5 + 0.5 : 0; o[3] = inf ? 0.5 * st(0.42, 0.55, p) + 0.5 * st(0.29, 0.33, z) : 0; o[4] = 0.1; o[5] = inf ? st(0.50, 0.64, p) * (1 - beak) : 0; };
    const weigh = (x, y, z, w) => { w.fill(0); const h = st(0.17, 0.225, z), n = st(0.09, 0.15, z), j = z > 0.268 && y < 0.0385 - (z - 0.29) * 0.06 ? 1 : 0, t = st(-0.12, -0.17, z); w[RB.head] = h * (1 - j); w[RB.jaw] = h * j; w[RB.neck] = n * (1 - h); w[RB.tail] = t; w[RB.root] = max(0, 1 - n - t) + 0; if (h > 0) w[RB.root] = 0; };
    const O = { ao: [0.006, 0.018, 0.04] }, bN = yield* S.nets(f, [-0.09, -0.12, -0.26, 0.09, 0.11, 0.36], 0.0066, O), bF = yield* S.nets(f, [-0.09, -0.12, -0.26, 0.09, 0.11, 0.36], 0.0150, O), hard = [];
    for (const sx of [1, -1]) hard.push({ group: inf ? 'glow' : 'hard', m: ballM([sx * eye[0], eye[1], eye[2]], eye[3], 10, 7), rgb: inf ? [1.4, 0.35, 0.18] : [0.02, 0.012, 0.008], bone: RB.head });
    // feathers: a long blade with a raised quill, a little curved and rounded at the tip
    const wp = [], wn = [], wi = [], wb = [], feather = (p, ax, az, len, wid, drop, bone, tip = 0.35) => { // from p along (ax, az), lying flat
      const l = hypot(ax, az), dx = ax / l, dz = az / l, px = -dz, pz = dx, n0 = wp.length / 3, N = 5; for (let i = 0; i <= N; i++) { const t = i / N, w = wid * (t < 0.12 ? 0.35 + t * 5 : 1) * (t > 1 - tip ? sqrt(max(0, 1 - Math.pow((t - 1 + tip) / tip, 2))) * 0.96 + 0.04 : 1), y = p[1] - drop * t * t, x = p[0] + dx * len * t, z = p[2] + dz * len * t; for (const [q, h] of [[-0.42, -0.0016], [0, 0.0022], [0.58, -0.0016]]) { wp.push(x + px * w * q, y + h, z + pz * w * q); wn.push(px * q * 0.35, 0.93, pz * q * 0.35); wb.push(bone); } }
      for (let i = 0; i < N; i++) for (let q = 0; q < 2; q++) { const a = n0 + i * 3 + q, b = a + 1, c = a + 3, e = b + 3; wi.push(a, c, e, a, e, b, a, e, c, a, b, e); } };
    let rs = 9; const rnd = () => ((rs = (rs * 1664525 + 1013904223) >>> 0) / 4294967296), x1 = 0.052, x2 = 0.225, x3 = 0.400, lost = () => inf && rnd() < 0.16; // shoulder, elbow, wrist
    for (let q = 0; q < 7; q++) if (!lost()) { const t = q / 6; feather([lerp(x1, x2, t), 0.030, -0.005 - t * 0.012], 0.04 + t * 0.05, -1, 0.150 + rnd() * 0.012, 0.050, 0.010, RB.w1L); } for (let q = 0; q < 8; q++) if (!lost()) { const t = q / 7; feather([lerp(x2, x3, t), 0.032, -0.012 + t * 0.020], 0.14 + t * 0.20, -1, 0.170 + rnd() * 0.012, 0.046, 0.010, RB.w2L); } for (let q = 0; q < 9; q++) if (!lost()) { const t = q / 8, an = 0.42 + t * 1.02; feather([x3 + t * 0.070, 0.032 + 0.001 * q, 0.010 + t * 0.012], sin(an), -cos(an), 0.200 + 0.085 * sin(t * PI * 0.72) + rnd() * 0.012, 0.038 - t * 0.010, 0.012, RB.w3L, 0.5); }
    for (let row = 0; row < 2; row++) for (let q = 0; q < 16; q++) if (!lost()) { const t = q / 15, x = lerp(x1, x3 + 0.05, t); feather([x, 0.036 + row * 0.004, 0.022 - row * 0.004 + (t > 0.45 ? 0.012 : 0)], 0.10 + t * 0.35, -1, 0.090 - row * 0.030, 0.034, 0.006, x < x2 ? RB.w1L : x < x3 ? RB.w2L : RB.w3L); }
    const arm = [[x1 - 0.02, 0.028, 0.020, 0.017], [x2 * 0.6, 0.030, 0.024, 0.0145], [x2, 0.032, 0.008, 0.0125], [x3, 0.033, 0.030, 0.0095], [x3 + 0.08, 0.034, 0.030, 0.0040]], am = rodM(arm, 7), wing = { pos: new Float32Array(wp), nor: new Float32Array(wn), idx: wi, n: wp.length / 3 }, wbs = Uint8Array.from(wb);
    const wt = (o0) => { let i = 0; return (x, y, z, w) => { w.fill(0); w[wbs[i++ % wbs.length] + o0] = 1; }; }, dk = (x, y, z, nx, ny, nz, o) => { const n = noise(x * 40, 3, z * 40), g = 0.013 + 0.005 * n; o[0] = g; o[1] = g * 1.04; o[2] = g * 1.30; o[3] = inf ? 0.35 * st(0.3, 0.7, n) : 0; o[4] = inf ? 0.25 : 0.05; o[5] = 0; };
    const parts = []; for (const [mm, o0] of [[wing, 0], [flipM(wing), 4]]) parts.push({ group: 'hide', m: mm, tint: dk, weigh: wt(o0) }); for (const [mm, o0] of [[am, 0], [flipM(am), 4]]) parts.push({ group: 'hide', m: mm, tint: dk, weigh: (x, y, z, w) => { w.fill(0); const q = abs(x), a = st(x2 - 0.03, x2 + 0.03, q), b = st(x3 - 0.03, x3 + 0.03, q); w[RB.w1L + o0] = 1 - a; w[RB.w2L + o0] = a * (1 - b); w[RB.w3L + o0] = b; } });
    wp.length = wn.length = wi.length = wb.length = 0; for (let q = -4; q <= 4; q++) if (!lost()) feather([q * 0.006, 0.006 - abs(q) * 0.0012, -0.185], q * 0.075, -1, 0.215 - abs(q) * 0.012, 0.040, 0.006, RB.tail); parts.push({ group: 'hide', m: { pos: new Float32Array(wp), nor: new Float32Array(wn), idx: wi.slice(), n: wp.length / 3 }, tint: dk, bone: RB.tail });
    for (const sx of [1, -1]) { const sh = rodM([[sx * 0.030, -0.080, -0.010, 0.0065], [sx * 0.032, -0.105, -0.075, 0.0045], [sx * 0.032, -0.100, -0.105, 0.0040]], 5); hard.push({ group: 'hard', m: sh, rgb: [0.03, 0.028, 0.028], bone: RB.legs }); for (const o of [-0.35, 0, 0.35]) hard.push({ group: 'hard', m: rodM([[sx * 0.032, -0.100, -0.105, 0.0035], [sx * 0.032 + o * 0.03, -0.108, -0.135, 0.0026], [sx * 0.032 + o * 0.04, -0.118, -0.150, 0.0006]], 4), rgb: [0.03, 0.028, 0.028], bone: RB.legs }); } yield;
    const near = yield* gather([{ group: 'hide', m: bN, tint, weigh }, ...parts, ...hard], s); for (const p of parts) if (p.weigh && p.m.n === wing.n) p.weigh = wt(p.m === wing ? 0 : 4); const far = yield* gather([{ group: 'hide', m: bF, tint, weigh }, ...parts, ...hard.slice(0, 2)], s);
    const jt = Array.from({ length: NB }, () => [0, 0, 0]), par = new Int8Array(NB).fill(0), set = (i, p, x, y, z) => { jt[i] = [x * s, y * s, z * s]; par[i] = p; }; set(0, -1, 0, 0, 0); set(RB.neck, 0, 0, 0.012, 0.12); set(RB.head, RB.neck, 0, 0.045, 0.215); set(RB.jaw, RB.head, 0, 0.038, 0.272); set(RB.tail, 0, 0, 0.004, -0.165); set(RB.legs, 0, 0, -0.07, -0.01); for (const [q, sx] of [[RB.w1L, 1], [RB.w1R, -1]]) { set(q, 0, sx * x1, 0.028, 0.01); set(q + 1, q, sx * x2, 0.031, 0.008); set(q + 2, q + 1, sx * x3, 0.033, 0.028); }
    return { kind, base: 'raven', inf, bird: true, near, far, jt, par, legs: [], scale: s, L: 0.55, k: { L: 0.55 }, tri: [near.index.count / 3, far.index.count / 3], fallPose, caps: [[0, [0, 0, -0.15 * s], RB.head, [0, 0.05 * s, 0.25 * s], 0.105 * s, 'torso'], [RB.w1L, jt[RB.w1L], RB.w3L, jt[RB.w3L], 0.075 * s, 'leg'], [RB.w1R, jt[RB.w1R], RB.w3R, jt[RB.w3R], 0.075 * s, 'leg'], [RB.head, [0, 0.05 * s, 0.24 * s], RB.head, [0, 0.045 * s, 0.33 * s], 0.045 * s, 'head']] };
  }
  const wingPose = (b, fold, up, dt) => { void dt; for (const [q, sx] of [[RB.w1L, 1], [RB.w1R, -1]]) { b[q].scale.set(1, 1, 1); b[q + 1].scale.set(1, 1, 1); b[q].quaternion.setFromEuler(_e.set(0, sx * fold * 1.25, sx * up)); b[q + 1].quaternion.setFromEuler(_e.set(0, -sx * fold * 2.3, sx * up * -0.35)); b[q + 2].quaternion.setFromEuler(_e.set(0, sx * fold * 2.2, sx * up * -0.45)); } };
  // shut (k = 1): each part slides in under the one before, as a fan closes, and the whole lies down along the flank
  const _w1 = new Z.M.Quaternion(), _w2 = new Z.M.Quaternion(), wingShut = (b, k, up, o = {}) => { wingPose(b, 0.10, up, 0); const S0 = lerp(1, o.s || 0.40, k), S1 = lerp(1, 0.80, k); for (const [q, sx] of [[RB.w1L, 1], [RB.w1R, -1]]) {
    _w1.setFromEuler(_e.set(0, 0, -sx * (o.drop || 1.12))); _w2.setFromEuler(_e.set(0, sx * 0.30, 0)); b[q].quaternion.slerp(_w1.multiply(_w2), k); b[q].scale.set(S0, 1, 1); b[q + 1].quaternion.slerp(_w2.set(0, 0, 0, 1), k); b[q + 1].scale.set(S1, 1, 1); _w2.setFromEuler(_e.set(0, sx * 0.62, 0)); b[q + 2].quaternion.slerp(_w2, k); } };
  BE.fly = (a, yaw, speed, dt, o = {}) => {
    const r = a.rig, b = r.bones, g = a.mesh; r.t += dt; const turn = r.yaw == null ? 0 : wrapA(yaw - r.yaw) / max(dt, 1e-3); r.yaw = yaw; r.turn = damp(r.turn, clamp(turn, -3, 3), 4, dt); r.v = damp(r.v, speed, 4, dt); const vy = r.py == null ? 0 : (a.pos.y - r.py) / max(dt, 1e-3); r.py = a.pos.y; r.cl = damp(r.cl || 0, clamp(vy, -5, 5), 4, dt);
    // beats hard when it climbs or hunts, holds its wings out when it goes down
    const eff = clamp(0.45 + r.cl * 0.22 + (o.attack ? 0.35 : 0) + 0.35 * sin(r.t * 0.7), 0.05, 1); r.eff = damp(r.eff == null ? 0.6 : r.eff, eff, 3, dt); r.ph += dt * (2.6 + 2.2 * r.eff) * (r.m.flap || 1); const p = r.ph * 2 * PI, k = (r.m.glide ? r.eff * r.eff : r.eff), up = 0.10 + sin(p) * 0.80 * k, half = max(0, cos(p)) * 0.30 * k; r.biteT += dt; const l = r.biteT < 0.4 ? sin(PI * r.biteT / 0.4) : 0;
    r.fold = 0; g.position.set(a.pos.x, a.pos.y - sin(p) * 0.035 * k, a.pos.z); g.rotation.set(0, yaw, 0); b[0].quaternion.setFromEuler(_e.set(clamp(-r.cl * 0.10, -0.5, 0.6) - l * 0.4, 0, clamp(-r.turn * 0.38, -0.85, 0.85))); wingPose(b, 0.06 + half + (r.cl < -1.5 ? 0.30 : 0), up, dt);
    b[RB.neck].quaternion.setFromEuler(_e.set(0.10, 0, 0)); b[RB.head].quaternion.setFromEuler(_e.set(clamp(r.cl * 0.08, -0.4, 0.3) + l * 0.3, clamp(r.turn * 0.25, -0.5, 0.5), 0)); setX(b[RB.jaw], l * 0.5 + (r.m.inf ? 0.10 + 0.10 * max(0, sin(r.t * 2.3)) : 0)); b[RB.tail].quaternion.setFromEuler(_e.set(-0.10 + clamp(r.cl * 0.10, -0.2, 0.4), 0, clamp(-r.turn * 0.2, -0.4, 0.4))); detail(r, a.pos);
  };
  // on the ground or a branch: wings shut, breast up, now and then a peck; hopping or walking; or sitting on the water
  BE.perch = (a, yaw, speed, dt, o = {}) => {
    const r = a.rig, b = r.bones, g = a.mesh, P = r.m.stand || { pitch: -0.42, leg: 0.115, step: 0.045 }, s = r.m.scale; r.t += dt; r.yaw = yaw; r.v = damp(r.v, speed, 8, dt); r.py = a.pos.y; r.cl = 0; r.biteT += dt; r.ph += dt * (r.v > 0.05 ? 2.6 : 0); const mv = min(1, r.v * 2), st2 = sin(r.ph * 2 * PI), hop = max(0, st2) * P.step * s * mv, pk = r.peck = damp(r.peck || 0, o.peck && !mv ? 0.5 + 0.5 * sin(r.t * 5.2) : 0, 9, dt), l = r.biteT < 0.4 ? sin(PI * r.biteT / 0.4) : 0;
    g.position.set(a.pos.x, a.pos.y + (o.float ? P.float || 0.02 : P.leg) * s + hop, a.pos.z); g.rotation.set(0, yaw, 0); const pit = (o.float ? 0 : P.pitch) + pk * 0.62; b[0].quaternion.setFromEuler(_e.set(pit, 0, st2 * 0.06 * mv)); r.fold = damp(r.fold == null ? 1 : r.fold, o.spread ? 0 : 1, 5, dt); wingShut(b, r.fold, 0.25, P);
    const look = (noise(r.t * 0.55, 3.1, r.m.scale * 9) > 0.1 ? 0.7 : -0.5) * (1 - pk); r.look = damp(r.look, clamp(o.look != null ? o.look : look, -1.4, 1.4), 9, dt); const nk = P.neck || 0; b[RB.neck].quaternion.setFromEuler(_e.set(-nk + pk * 0.9 + l * 0.5, r.look * 0.35, 0)); b[RB.head].quaternion.setFromEuler(_e.set(-pit * 0.75 + nk + pk * 0.35, r.look * 0.65, 0)); setX(b[RB.jaw], l * 0.5 + (o.call ? 0.35 * max(0, sin(r.t * 14)) : 0) + (r.m.inf ? 0.1 : 0)); b[RB.tail].quaternion.setFromEuler(_e.set(0.10 - pit * 0.25, 0, 0)); b[RB.legs].quaternion.setFromEuler(_e.set(-pit + (r.m.legFix || 0), 0, 0)); detail(r, a.pos);
  };
  Object.assign(BE, { RB, wingPose, detail });
  function fallPose(f, dt) { // shot out of the air: it tumbles down and crumples
    const a = f.a, r = f.r, b = r.bones, W2 = W(), gy = W2.heightAt(a.pos.x, a.pos.z), wy = W2.waterAt ? W2.waterAt(a.pos.x, a.pos.z, gy) : null, flr = (wy != null ? wy - 0.04 : gy) + 0.055 * r.m.scale; f.vy -= 11 * dt; f.vx *= 1 - 0.6 * dt; f.vz *= 1 - 0.6 * dt; if (f.t < 0.01) f.spin = [2 + f.rnd[0] * 5, (f.rnd[1] - 0.5) * 6, (f.rnd[2] - 0.5) * 9];
    if (!f.land && a.pos.y > flr) { a.pos.x += f.vx * dt; a.pos.z += f.vz * dt; const ny = a.pos.y + f.vy * dt; if (ny <= flr) { f.land = 1; } a.pos.y = max(flr, ny); f.air = (f.air || 0) + dt; } else f.land = 1; if (f.land && !f.hit) { f.hit = 1; f.t0 = f.t; Z.Audio && Z.Audio.thud && Z.Audio.thud(a.pos, 0.35); }
    const q = f.air || 0, sp = f.spin || [3, 1, 2], g = f.hit ? st(0, 0.25, f.t - f.t0) : 0; _q2.setFromEuler(_e.set(sp[0] * q, sp[1] * q, sp[2] * q)); _q3.setFromEuler(_e.set(0.08, 0, f.side * (PI - 0.35))); b[0].quaternion.copy(_q2).slerp(_q3, g); a.mesh.position.copy(a.pos); wingPose(b, lerp(0.15 + 0.1 * sin(f.t * 30), 0.35 + f.rnd[3] * 0.35, g), lerp(0.9 + 0.4 * sin(f.t * 26), -0.12, g), dt); b[RB.head].quaternion.setFromEuler(_e.set(-0.5 * g, 0.7 * g * f.side, 0)); setX(b[RB.jaw], 0.35);
    if (f.hit && f.t - f.t0 > 0.5) { f.rest = wy == null; f.yR = a.pos.y; }
  }
})();
