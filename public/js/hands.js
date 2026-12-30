// Hands. One right hand, sculpted open and relaxed over its real bones, with a joint for every knuckle; the left one is
// its mirror image. Any pose is twenty numbers: how far each finger is spread and how far each of its three joints is
// bent. A hand that holds something is not posed by hand: hold() lays the palm against the thing's own surface and
// closes each finger, joint by joint, until it touches (grips of guns, tools and bombs all go through it). Your own
// arms are built here; everybody else's hands are part of their body (dress.js) and move on the same joints.
// Hand space: the wrist at the origin, fingers down -y, back of the hand toward +z, thumb toward +x. Metres.
(() => {
  const Z = window.Z, S = Z.Sculpt, { smin, smax, st, ell, cap, noise } = S, { abs, min, max, sqrt, sin, cos, exp } = Math, lerp = (a, b, t) => a + (b - a) * t;
  const HD = (Z.Hands = {});
  // knuckle, lengths of the three bones, how thick at each joint and at the tip, which way it fans out, relaxed bend
  const FIN = [
    { o: [0.0268, -0.0850, 0.0030], L: [0.0430, 0.0255, 0.0190], r: [0.0094, 0.0087, 0.0078, 0.0068], fan: 0.115, n: [0.16, 0.24, 0.14] },
    { o: [0.0075, -0.0895, 0.0048], L: [0.0475, 0.0300, 0.0200], r: [0.0096, 0.0089, 0.0080, 0.0070], fan: 0.020, n: [0.19, 0.27, 0.16] },
    { o: [-0.0115, -0.0850, 0.0032], L: [0.0440, 0.0280, 0.0200], r: [0.0091, 0.0084, 0.0076, 0.0066], fan: -0.075, n: [0.22, 0.29, 0.17] },
    { o: [-0.0285, -0.0755, -0.0010], L: [0.0345, 0.0205, 0.0180], r: [0.0081, 0.0073, 0.0066, 0.0058], fan: -0.185, n: [0.24, 0.30, 0.18] },
  ];
  const TH = { o: [0.0205, -0.0150, -0.0080], L: [0.0440, 0.0325, 0.0250], r: [0.0140, 0.0116, 0.0106, 0.0088], n: [0, 0.06, 0.12] };
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const about = (v, a, t) => { const c = cos(t), s = sin(t), k = dot(a, v) * (1 - c), x = cross(a, v); return [v[0] * c + x[0] * s + a[0] * k, v[1] * c + x[1] * s + a[1] * k, v[2] * c + x[2] * s + a[2] * k]; };

  // the bones at rest: for each finger (0 to 3 index to little, 4 the thumb) its four joints, the direction of each bone
  // and the axis it bends about
  const REST = [];
  for (let i = 0; i < 5; i++) {
    const F = i < 4 ? FIN[i] : TH, a = i < 4 ? [cos(F.fan), sin(F.fan), 0] : null, d0 = i < 4 ? [sin(F.fan), -cos(F.fan), 0] : unit([0.60, -0.73, -0.33]);
    const ax = a || unit(cross(d0, [-0.62, -0.20, -0.76])), P = [F.o.slice()], D = []; let t = 0;
    for (let j = 0; j < 3; j++) { t += F.n[j]; const d = about(d0, ax, t); D.push(d); const p = P[j]; P.push([p[0] + d[0] * F.L[j], p[1] + d[1] * F.L[j], p[2] + d[2] * F.L[j]]); }
    REST.push({ P, D, a: ax, r: F.r, t: F.r.map((q, j) => q * (j === 1 || j === 2 ? 0.90 : 0.80)), L: F.L, n: F.n });
  }
  HD.REST = REST; HD.JOINTS = 15; HD.POSE = 20;

  // ---------------------------------------------------------------- moving the joints
  // A pose: for each finger [spread, knuckle, middle, tip] in radians of bend; for the thumb [across the palm, base, middle, tip]
  const pose = (...f) => { const p = new Float32Array(20); f.forEach((q, i) => p.set(q, i * 4)); return p; };
  HD.pose = pose;
  HD.POSES = {
    rest: pose([0, 0.30, 0.42, 0.24], [0, 0.36, 0.48, 0.28], [0, 0.42, 0.52, 0.30], [0, 0.46, 0.54, 0.30], [0.25, 0.10, 0.22, 0.22]),
    open: pose([0.05, 0.05, 0.10, 0.06], [0, 0.05, 0.10, 0.06], [-0.03, 0.06, 0.12, 0.07], [-0.08, 0.08, 0.14, 0.08], [-0.10, -0.10, 0.02, 0.02]),
    flat: pose([0.10, -0.12, 0.10, 0.08], [0.02, -0.12, 0.10, 0.08], [-0.05, -0.12, 0.10, 0.08], [-0.14, -0.10, 0.12, 0.08], [-0.25, -0.15, 0.05, 0.05]),
    fist: pose([-0.05, 1.35, 1.65, 0.95], [0, 1.42, 1.70, 0.98], [0.05, 1.45, 1.70, 0.98], [0.10, 1.45, 1.62, 0.95], [0.95, 0.45, 0.65, 0.75]),
    grip: pose([-0.04, 0.95, 1.20, 0.60], [0, 1.00, 1.25, 0.62], [0.04, 1.05, 1.25, 0.62], [0.10, 1.10, 1.20, 0.60], [0.70, 0.25, 0.40, 0.35]),
    claw: pose([0.10, 0.10, 1.00, 0.70], [0.02, 0.05, 1.10, 0.75], [-0.08, 0.12, 1.05, 0.70], [-0.20, 0.18, 0.95, 0.65], [0.10, 0.10, 0.45, 0.60]),
    pinch: pose([-0.05, 0.85, 0.75, 0.35], [0, 0.95, 0.85, 0.40], [0.03, 1.05, 1.05, 0.50], [0.08, 1.15, 1.15, 0.55], [0.75, 0.20, 0.25, 0.25]),
  };
  const mul = (A, a, B, b, C, c) => { // C = A B, all 3 x 4 by rows
    for (let r = 0; r < 3; r++) { const x = A[a + r * 4], y = A[a + r * 4 + 1], z = A[a + r * 4 + 2], w = A[a + r * 4 + 3]; for (let k = 0; k < 4; k++) C[c + r * 4 + k] = x * B[b + k] + y * B[b + 4 + k] + z * B[b + 8 + k] + (k === 3 ? w : 0); }
  };
  const turn = (M, m, a, t, o) => { // a turn by t about the axis a through the point o
    const c = cos(t), s = sin(t), k = 1 - c, x = a[0], y = a[1], z = a[2];
    const r00 = c + x * x * k, r01 = x * y * k - z * s, r02 = x * z * k + y * s, r10 = y * x * k + z * s, r11 = c + y * y * k, r12 = y * z * k - x * s, r20 = z * x * k - y * s, r21 = z * y * k + x * s, r22 = c + z * z * k;
    M[m] = r00; M[m + 1] = r01; M[m + 2] = r02; M[m + 3] = o[0] - r00 * o[0] - r01 * o[1] - r02 * o[2]; M[m + 4] = r10; M[m + 5] = r11; M[m + 6] = r12; M[m + 7] = o[1] - r10 * o[0] - r11 * o[1] - r12 * o[2]; M[m + 8] = r20; M[m + 9] = r21; M[m + 10] = r22; M[m + 11] = o[2] - r20 * o[0] - r21 * o[1] - r22 * o[2];
  };
  const A = new Float64Array(12), T1 = new Float64Array(12), T2 = new Float64Array(12), UPZ = [0, 0, 1], UPY = [0, 1, 0];
  // where every bone of finger i is, against how it was sculpted: 3 matrices of 12 numbers each into out at `at`
  const finger = (i, p, q, out, at) => {
    const R = REST[i], n = R.n; turn(A, 0, i < 4 ? UPZ : UPY, p[q], R.P[0]); turn(T1, 0, R.a, p[q + 1] - n[0], R.P[0]); mul(A, 0, T1, 0, out, at);
    turn(T1, 0, R.a, p[q + 2] - n[1], R.P[1]); mul(out, at, T1, 0, out, at + 12); turn(T1, 0, R.a, p[q + 3] - n[2], R.P[2]); mul(out, at + 12, T1, 0, out, at + 24);
  };
  HD.solve = (p, out) => { for (let i = 0; i < 5; i++) finger(i, p, i * 4, out, i * 36); return out; };

  // A skeleton with hands: skeleton.fingers = { base, hands: [{ bone, H, Hi, pose }] }. The finger joints are no objects of
  // their own; their matrices are worked out here when the body is drawn close by (from far off its hands are one piece).
  const FK = new Float64Array(180), C1 = new Float64Array(12), C2 = new Float64Array(12), C3 = new Float64Array(12);
  HD.write = (sk) => {
    const F = sk.fingers, out = sk.boneMatrices; if (F.near === false) return; let n = F.base * 16;
    for (const h of F.hands) {
      const b = h.bone * 16; 
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) C1[r * 4 + c] = out[b + c * 4 + r];
      mul(C1, 0, h.H, 0, C2, 0); HD.solve(h.pose, FK);
      for (let j = 0; j < 15; j++, n += 16) { mul(C2, 0, FK, j * 12, C3, 0); mul(C3, 0, h.Hi, 0, C1, 0); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[n + c * 4 + r] = C1[r * 4 + c]; out[n + 3] = out[n + 7] = out[n + 11] = 0; out[n + 15] = 1; }
    }
  };
  // from a 4 x 4 by columns, a scale and a mirroring to the 3 x 4 that takes hand space to body space, and back
  HD.frame = (m, sc, flip) => {
    const H = new Float64Array(12), Hi = new Float64Array(12), s = [sc * (flip ? -1 : 1), sc, sc]; for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) H[r * 4 + c] = m[c * 4 + r] * s[c]; H[r * 4 + 3] = m[12 + r]; }
    for (let r = 0; r < 3; r++) { for (let c = 0; c < 3; c++) Hi[r * 4 + c] = H[c * 4 + r] / (sc * sc); Hi[r * 4 + 3] = -(Hi[r * 4] * H[3] + Hi[r * 4 + 1] * H[7] + Hi[r * 4 + 2] * H[11]); } return { H, Hi };
  };
  HD.ease = (p, to, k) => { for (let i = 0; i < 20; i++) p[i] += (to[i] - p[i]) * k; return p; };
  HD.mix = (out, a, b, k) => { for (let i = 0; i < 20; i++) out[i] = a[i] + (b[i] - a[i]) * k; return out; };

  // ---------------------------------------------------------------- sculpting it
  const seg = (p, a, b, o) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz, t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / l2, k = max(0, min(1, t)), x = p[0] - a[0] - dx * k, y = p[1] - a[1] - dy * k, z = p[2] - a[2] - dz * k; o[0] = sqrt(x * x + y * y + z * z); o[1] = t; return o; };
  const _p = [0, 0, 0], _o = [0, 0];
  // where a point lies along finger i: [distance from its skin, metres along it from the knuckle, how far to the palm side]
  let thin = 1; // the dead have hardly any flesh left on their fingers
  const along = (i, x, y, z, out) => {
    const R = REST[i]; _p[0] = x; _p[1] = y; _p[2] = z; let best = 1e9, s = 0, off = 0, jb = 0;
    for (let j = 0; j < 3; j++) { seg(_p, R.P[j], R.P[j + 1], _o); const k = max(0, min(1, _o[1])), d = _o[0] - (R.r[j] + (R.r[j + 1] - R.r[j]) * k) * thin; if (d < best) { best = d; s = off + (j === 0 ? min(1, _o[1]) : j === 2 ? max(0, _o[1]) : k) * R.L[j]; jb = j; } off += R.L[j]; }
    out[0] = best; out[1] = s; const d = R.D[jb], up = cross(d, R.a), q = R.P[jb]; out[2] = -((x - q[0]) * up[0] + (y - q[1]) * up[1] + (z - q[2]) * up[2]); return out;
  };
  HD.along = along;
  const UPS = REST.map(R => R.D.map(d => cross(d, R.a))); // toward the back of each bone
  const bump = (x, y, z, c, a, b, cc) => ell(x - c[0], y - c[1], z - c[2], a, b, cc);
  const g2 = (x, w) => exp(-(x / w) * (x / w));
  const LINES = [[-0.036, -0.058, -0.018, -0.064, 0.002, -0.070, 0.014, -0.080], [0.031, -0.066, 0.014, -0.061, -0.006, -0.051, -0.026, -0.036], [0.031, -0.063, 0.015, -0.053, 0.007, -0.038, 0.006, -0.018]]; // the lines of the palm
  function flesh(x, y, z) {
    // the wrist: wider than it is deep, with the knob of the little finger's side
    let d = (sqrt((x / 1.36) * (x / 1.36) + z * z + max(0, -0.004 - y) * max(0, -0.004 - y)) - 0.0205 - 0.0016 * st(0.02, 0.06, y)) * 0.95; d = smin(d, ell(x + 0.0235, y - 0.020, z - 0.0075, 0.0085, 0.0095, 0.0080), 0.007);
    if (y < 0.03) {
      // the palm: four bones side by side under one skin
      for (let i = 0; i < 4; i++) { const o = FIN[i].o; d = smin(d, cap(x, y, z, o[0] * 0.56, -0.010, -0.0005, o[0], o[1], o[2] - 0.0015, 0.0132, FIN[i].r[0] + 0.0012), 0.011); }
      d = smin(d, S.box(x - 0.0005, y + 0.047, z + 0.0030, 0.0325 - max(0, y + 0.040) * 0.30, 0.036, 0.0118, 0.0110), 0.010);
      d = smin(d, ell(x - 0.0215, y + 0.0385, z + 0.0140, 0.0150, 0.0275, 0.0112), 0.010); // ball of the thumb
      d = smin(d, ell(x + 0.0255, y + 0.0430, z + 0.0105, 0.0112, 0.0305, 0.0105), 0.010); // heel on the other side
      d = smax(d, -ell(x + 0.0005, y + 0.0520, z + 0.0315, 0.0190, 0.0280, thin < 1 ? 0.0200 : 0.0165), 0.009); if (thin < 1 && z > 0) for (let i = 0; i < 3; i++) { const a = FIN[i].o, b = FIN[i + 1].o; d = smax(d, -cap(x, y, z, (a[0] + b[0]) * 0.32, -0.030, 0.0165, (a[0] + b[0]) * 0.5, -0.074, 0.0165, 0.0038, 0.0052), 0.006); } // the hollow between
      for (let i = 0; i < 3; i++) { const a = FIN[i].o, b = FIN[i + 1].o, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2; d = smin(d, cap(x, y, z, mx, my + 0.004, mz - 0.0035, mx, my - 0.0085, mz - 0.0050, 0.0068, 0.0040), 0.006); } // skin between the fingers
      for (let i = 0; i < 4; i++) { const o = FIN[i].o; d = smin(d, ell(x - o[0], y - o[1] - 0.0015, z - o[2] - 0.0058, 0.0074, 0.0095, 0.0060), 0.005); if (z > 0) d = smin(d, cap(x, y, z, o[0] * 0.38, -0.004, 0.0132, o[0], o[1] + 0.013, o[2] + 0.0088, 0.0015, 0.0019), 0.0042); } // knuckles and the cords to them
      d = smin(d, ell(x - TH.o[0] - 0.004, y - TH.o[1] - 0.002, z - TH.o[2] - 0.004, 0.0085, 0.0100, 0.0080), 0.008);
      if (z > 0 && y < -0.01) d -= 0.0007 * max(0, 1 - abs(noise(x * 46 + 3, y * 17, 2.2)) * 7) * st(-0.012, -0.03, y) * st(-0.088, -0.07, y); // veins
    }
    if (z < -0.004 && y < -0.02 && y > -0.09 && d < 0.004) { let c = 1; for (const l of LINES) for (let i = 0; i < l.length - 2; i += 2) { const ax = l[i], ay = l[i + 1], bx = l[i + 2] - ax, by = l[i + 3] - ay, k = max(0, min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by))); c = min(c, Math.hypot(x - ax - bx * k, y - ay - by * k)); } d += 0.0009 * g2(c, 0.0013); }
    let q = 1;
    for (let i = 0; i < 5; i++) {
      const R = REST[i], P = R.P, r = thin < 1 ? R.t : R.r, U = UPS[i], L = R.L; if (i < 4) { if (y > -0.05 || abs(x - (P[0][0] + P[3][0]) / 2) > 0.034) continue; }
      let f = cap(x, y, z, P[0][0], P[0][1], P[0][2], P[1][0], P[1][1], P[1][2], r[0], r[1] * 0.965); f = smin(f, cap(x, y, z, P[1][0], P[1][1], P[1][2], P[2][0], P[2][1], P[2][2], r[1] * 0.965, r[2] * 0.965), 0.0030); f = smin(f, cap(x, y, z, P[2][0], P[2][1], P[2][2], P[3][0], P[3][1], P[3][2], r[2] * 0.965, r[3]), 0.0026);
      for (let j = 1; j < 3; j++) { // the joints stand out on the back and the flesh between them on the palm side
        const c = P[j], u = U[j], v = U[j - 1], k = r[j]; f = smin(f, bump(x, y, z, [c[0] + (u[0] + v[0]) * 0.0009, c[1] + (u[1] + v[1]) * 0.0009, c[2] + (u[2] + v[2]) * 0.0009], k * 1.02, 0.0105, k * 0.99), 0.0050);
      }
      if (thin === 1) for (let j = i < 4 ? 0 : 1; j < 3; j++) { const a = P[j], b = P[j + 1], u = U[j], w = j === 2 ? 0.55 : 0.52, k = r[j] * 0.86; f = smin(f, bump(x, y, z, [a[0] + (b[0] - a[0]) * w - u[0] * k * 0.30, a[1] + (b[1] - a[1]) * w - u[1] * k * 0.30, a[2] + (b[2] - a[2]) * w - u[2] * k * 0.30], k * 0.98, L[j] * 0.40, k * 0.92), 0.0040); }
      { const c = P[3], u = U[2]; f = smin(f, bump(x, y, z, [c[0] - u[0] * 0.0012, c[1] - u[1] * 0.0012, c[2] - u[2] * 0.0012], r[3] * 1.02, r[3] * 1.12, r[3] * 0.92), 0.0030); }
      if (f < 0.004) { // folds: across the palm side at each joint, fine ones over the knuckle
        along(i, x, y, z, _al); const s = _al[1], pal = _al[2]; if (pal > 0) for (const c of [i < 4 ? L[0] * 0.38 : -1, L[0], L[0] + L[1]]) f += 0.00060 * g2(s - c, 0.0014) * st(0.001, 0.005, pal); else { const e = s - L[0]; const w = st(0.003, 0.007, -pal), n = noise(x * 300, y * 300, z * 300) * 0.0009; f += 0.00022 * w * (g2(e + n, 0.0010) + g2(e - 0.0036 + n, 0.0009) + g2(e + 0.0034 - n, 0.0009)); f += 0.00016 * w * (g2(s - L[0] - L[1] + n, 0.0009) + g2(s - L[0] - L[1] + 0.0024 - n, 0.0008)); }
      }
      if (i < 4) q = min(q, f); else d = smin(d, f, 0.0120);
    }
    if (q < 1) d = smin(d, q, 0.0070); // the fingers grow out of the palm but never into each other
    return d + 0.00016 * noise(x * 260, y * 260, z * 260);
  }
  const _al = [0, 0, 0];
  HD.flesh = flesh;
  const BOX = [-0.062, -0.196, -0.085, 0.082, 0.048, 0.034];
  const MADE = new Map();
  // the whole hand at a given fineness, kept (everybody shares it)
  HD.mesh = function* (h, gaunt) { const key = h + (gaunt ? 'g' : ''); let m = MADE.get(key); if (!m) { thin = gaunt ? 0.84 : 1; try { m = S.run(S.nets(flesh, BOX, h, { ao: [0.003, 0.009, 0.02] })); } finally { thin = 1; } Z.Human.trim(m, (x, y) => y < 0.014); MADE.set(key, m); yield; } return m; };

  // ---- which joints move a point: up to four of them as [joint or -1 for the wrist, share]
  const _w = new Float64Array(15);
  HD.weigh = (x, y, z, out) => {
    _w.fill(0); let sum = 0; const sh = [0, 0, 0, 0, 0], S1 = [0, 0, 0, 0, 0];
    for (let i = 0; i < 5; i++) { along(i, x, y, z, _al); const d = max(0, _al[0]); sh[i] = i < 4 ? exp(-(d / 0.0040) * (d / 0.0040)) : exp(-(d / 0.0075) * (d / 0.0075)); S1[i] = _al[1]; sum += sh[i]; }
    let hand = 1;
    for (let i = 0; i < 5; i++) {
      if (sh[i] < 0.004) continue; const k = sum > 1 ? sh[i] / sum : sh[i], s = S1[i], L = REST[i].L, w1 = i < 4 ? st(-0.0085, 0.0095, s) : st(-0.004, 0.022, s), w2 = st(L[0] - 0.0060, L[0] + 0.0060, s), w3 = st(L[0] + L[1] - 0.0050, L[0] + L[1] + 0.0050, s);
      _w[i * 3] = k * w1 * (1 - w2); _w[i * 3 + 1] = k * w2 * (1 - w3); _w[i * 3 + 2] = k * w3; hand -= k * w1;
    }
    out.fill(0); out[0] = max(0, hand); for (let j = 0; j < 15; j++) out[j + 1] = _w[j]; return out;
  };

  // the same skin set in one pose for good (hands far away, and pictures for the tests)
  HD.bake = (m, p) => {
    const M = HD.solve(p, new Float64Array(180)), W = new Float64Array(16), pos = new Float32Array(m.n * 3), nor = new Float32Array(m.n * 3);
    for (let i = 0; i < m.n; i++) { const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], a = m.nor[i * 3], b = m.nor[i * 3 + 1], c = m.nor[i * 3 + 2]; if (m.own) { W.fill(0); W[m.own[i] + 1] = 1; } else HD.weigh(x, y, z, W); const k = W[0]; let X = x * k, Y = y * k, Q = z * k, A1 = a * k, B1 = b * k, C1 = c * k; for (let j = 0; j < 15; j++) { const w = W[j + 1], e = j * 12; if (w < 0.002) continue; X += w * (M[e] * x + M[e + 1] * y + M[e + 2] * z + M[e + 3]); Y += w * (M[e + 4] * x + M[e + 5] * y + M[e + 6] * z + M[e + 7]); Q += w * (M[e + 8] * x + M[e + 9] * y + M[e + 10] * z + M[e + 11]); A1 += w * (M[e] * a + M[e + 1] * b + M[e + 2] * c); B1 += w * (M[e + 4] * a + M[e + 5] * b + M[e + 6] * c); C1 += w * (M[e + 8] * a + M[e + 9] * b + M[e + 10] * c); } const l = Math.hypot(A1, B1, C1) || 1; pos[i * 3] = X; pos[i * 3 + 1] = Y; pos[i * 3 + 2] = Q; nor[i * 3] = A1 / l; nor[i * 3 + 1] = B1 / l; nor[i * 3 + 2] = C1 / l; }
    return { n: m.n, pos, nor, ao: m.ao, idx: m.idx, vc: m.vc };
  };

  // ---- nails: a curved plate on the end of each finger, as a small grid of its own
  HD.nails = (claws) => {
    thin = claws ? 0.84 : 1; const pos = [], nor = [], idx = [], uv = [], own = []; const NU = 7, NV = 6;
    for (let i = 0; i < 5; i++) {
      const R = REST[i], d = R.D[2], u = UPS[i][2], a = R.a, p = R.P[2], r0 = R.r[2] * 0.965, r1 = R.r[3], W = (i < 4 ? 0.80 : 0.86), len = (i < 4 ? 0.0118 : 0.0145) * R.r[3] / 0.0068 * (i < 4 ? 1 : 0.86), s0 = R.L[2] + r1 * 0.72 - len, grow = claws ? 0.0034 + 0.0040 * abs(sin(i * 5.1 + 1)) : 0, base = pos.length / 3;
      for (let v = 0; v <= NV; v++) for (let w = 0; w <= NU; w++) {
        const f = v / NV, e = w / NU * 2 - 1, s = s0 + f * (len + grow), k = max(0, min(1, s / R.L[2])), rr = r0 + (r1 - r0) * k, over = max(0, s - R.L[2]), rad = sqrt(max(0.000004, rr * rr - over * over * 0.72)), round = f < 0.3 ? (0.3 - f) / 0.3 : f > 0.85 ? (f - 0.85) / 0.15 * 0.5 : 0, an = e * W * (1 - round * round * 0.34);
        const edge = abs(e) > 0.99 || v === 0 ? -0.0005 : 0, ca = cos(an), sa = sin(an), dx = a[0] * sa + u[0] * ca, dy = a[1] * sa + u[1] * ca, dz = a[2] * sa + u[2] * ca, cx = p[0] + d[0] * s, cy = p[1] + d[1] * s, cz = p[2] + d[2] * s;
        let lo = 0, hi = rad * 1.6; for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (flesh(cx + dx * m, cy + dy * m, cz + dz * m) > 0) hi = m; else lo = m; } const skin = over > 0 ? max(lo, rad * 0.92 * (claws ? 0.9 : 1)) : lo, h = skin + 0.00042 + edge; // lies on the skin; sides and root run under it
        pos.push(p[0] + d[0] * s + a[0] * sa * h + u[0] * ca * h, p[1] + d[1] * s + a[1] * sa * h + u[1] * ca * h, p[2] + d[2] * s + a[2] * sa * h + u[2] * ca * h);
        const tl = over / max(0.001, rad) * 0.35, n = unit([a[0] * sa + u[0] * ca + d[0] * tl, a[1] * sa + u[1] * ca + d[1] * tl, a[2] * sa + u[2] * ca + d[2] * tl]); nor.push(...n); uv.push(e, f); own.push(i * 3 + 2);
      }
      for (let v = 0; v < NV; v++) for (let w = 0; w < NU; w++) { const q = base + v * (NU + 1) + w; idx.push(q, q + NU + 1, q + 1, q + 1, q + NU + 1, q + NU + 2); }
    }
    thin = 1; return { n: pos.length / 3, pos: new Float32Array(pos), nor: new Float32Array(nor), idx, uv, own };
  };
  // the colour of skin over the hand: redder at the knuckles and fingertips, paler in the palm, dark in the folds
  HD.skinTint = (x, y, z, out, dead) => {
    let red = 0, fold = 0, tip = 0; for (let i = 0; i < 5; i++) { along(i, x, y, z, _al); if (_al[0] > 0.004) continue; const L = REST[i].L, s = _al[1], pal = _al[2]; if (pal < 0) red = max(red, st(0, 0.005, -pal) * max(g2(s, 0.010) * 0.7, g2(s - L[0], 0.009) * 0.8, g2(s - L[0] - L[1], 0.006) * 0.5)); tip = max(tip, st(L[0] + L[1] + 0.008, L[0] + L[1] + L[2], s)); const m = pal > 0 ? 0.75 : 0.22; fold = max(fold, m * g2(s - L[0], 0.0013), m * g2(s - L[0] - L[1], 0.0012)); }
    let line = 0; if (z < -0.004 && y < -0.018 && y > -0.09) { let c = 1; for (const l of LINES) for (let i = 0; i < l.length - 2; i += 2) { const ax = l[i], ay = l[i + 1], bx = l[i + 2] - ax, by = l[i + 3] - ay, k = max(0, min(1, ((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by))); c = min(c, Math.hypot(x - ax - bx * k, y - ay - by * k)); } line = 0.7 * g2(c, 0.0012); } fold = max(fold, line);
    const palm = st(0.0, -0.010, z) * (y > -0.09 ? 1 : 0.6) * (y < 0.01 ? 1 : 0), n = noise(x * 70, y * 70, z * 70);
    if (dead) { const t = max(tip, red * 0.5); out[0] = 1 - t * 0.42 - fold * 0.3; out[1] = 1 - t * 0.52 - fold * 0.3; out[2] = 1 - t * 0.48 - fold * 0.3; return out; }
    out[0] = (1 + 0.05 * palm + 0.03 * n) * (1 - 0.38 * fold); out[1] = (1 - 0.13 * max(red, tip * 0.7) + 0.02 * palm + 0.03 * n) * (1 - 0.46 * fold); out[2] = (1 - 0.16 * max(red, tip * 0.7) + 0.03 * n) * (1 - 0.46 * fold); return out;
  };

  // ---------------------------------------------------------------- everybody else's hands: part of the body, on its own joints
  // where a body's hands are in the pose it is sculpted in: for the left (sx 1) and the right (sx -1)
  HD.onBody = (s, D, sx) => { const U = D.H / 1.75, g = U * Math.pow(s.bulk, 0.85) * s.wasted, sc = U * lerp(1, g / U, 0.55) * (s.fem ? 0.9 : 1), m = D.J['hand' + (sx > 0 ? 'L' : 'R')]; return { m, sc, F: HD.frame(m, sc, sx > 0) }; };
  // gives a body's skeleton its fingers: base is the first index after its own bones, left hand first
  HD.give = (sk, s, D, lH, rH, name) => { const p = HD.POSES[name || (s.dead ? 'claw' : 'rest')], one = (sx, bone) => Object.assign({ bone, pose: Float32Array.from(p) }, HD.onBody(s, D, sx).F); sk.fingers = { base: sk.bones.length, hands: [one(1, lH), one(-1, rH)] }; sk.init(); return sk; };
  HD.giveAgain = (sk, from) => { sk.fingers = { base: from.base, hands: from.hands.map(h => Object.assign({}, h, { pose: Float32Array.from(h.pose) })) }; sk.init(); return sk; };

  // ---------------------------------------------------------------- your own hands, seen up close: real fingers in a fingerless glove
  // Drawn on seventeen bones: 0 the forearm, 1 the hand, then the finger joints. side 1 right, -1 left (mirrored).
  const SC = (HD.OWN = 0.92), HEM = [0.62, 0.62, 0.62, 0.64, 0.50]; // how far along its first bone each finger leaves the glove (the thumb: its second)
  const hemAt = (i) => i < 4 ? REST[i].L[0] * HEM[i] : REST[4].L[0] + REST[4].L[1] * HEM[4];
  // where a point lies against the edge of the glove: below 0 inside it
  const past = (x, y, z) => { let b = 1e9, e = -1; for (let i = 0; i < 5; i++) { along(i, x, y, z, _al); if (_al[0] < b) { b = _al[0]; e = _al[1] - hemAt(i); } } return b > 0.012 ? -1 : e; };
  function glove(x, y, z) {
    let d = flesh(x, y, z) - 0.0011; if (d > 0.012) return d;
    if (z > 0) for (let i = 0; i < 4; i++) { const o = FIN[i].o; d = smin(d, S.box(x - o[0], y - o[1] - 0.0020, z - o[2] - 0.0112, 0.0050, 0.0072, 0.0018, 0.0030), 0.0022); } // hard pads over the knuckles
    if (z > 0 && y > -0.075 && y < -0.02) d += 0.0008 * g2(((x + y * 0.10) / 0.0125 + 8) % 1 - 0.5, 0.11) * st(-0.075, -0.066, y) * st(-0.02, -0.03, y); // stitched ribs on the back
    const e = past(x, y, z); if (e > -0.010) d -= 0.0007 * (g2(e + 0.0016, 0.0012) + 0.6 * g2(e + 0.0060, 0.0009)); // rolled edge
    if (y > -0.012) { const c = cap(x / 1.16, y, z, 0, 0.040, 0, 0, 0.004, 0, 0.0288, 0.0268) * 0.95; d = smin(d, c, 0.009); d -= 0.0017 * exp(-Math.pow((y - 0.021) / 0.0078, 4)); } // cuff and strap
    d -= 0.0006 * noise(x * 120, y * 90, z * 120); d = smax(d, y - 0.038, 0.002); return smax(d, e, 0.0009);
  }
  const pick = (m, keep) => { // only the part of a mesh whose points pass
    const id = new Int32Array(m.n).fill(-1), P = [], N = [], AO = [], I = []; const at = (i) => { if (id[i] < 0) { id[i] = P.length / 3; P.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); N.push(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]); AO.push(m.ao[i]); } return id[i]; };
    const ok = new Uint8Array(m.n); for (let i = 0; i < m.n; i++) ok[i] = keep(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]) ? 1 : 0;
    for (let t = 0; t < m.idx.length; t += 3) { const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2]; if (ok[a] || ok[b] || ok[c]) I.push(at(a), at(b), at(c)); } return { n: P.length / 3, pos: Float32Array.from(P), nor: Float32Array.from(N), ao: AO, idx: I };
  };
  let own = null;
  HD.ownHand = (side) => {
    if (!own) { const g = S.run(S.nets(glove, BOX, 0.0023, { ao: [0.002, 0.007, 0.018] })), k = pick(S.run(S.nets(flesh, BOX, 0.00165, { ao: [0.002, 0.007, 0.018] })), (x, y, z) => past(x, y, z) > -0.004); own = { glove: g, skin: k, nail: HD.nails() }; }
    const W = new Float64Array(16), geo = (m, tint, uvOf) => {
      const n = m.n, g = new Z.S.BufferGeometry(), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), Bd = new Float32Array(n * 3), U = new Float32Array(n * 2), si = new Float32Array(n * 4), sw = new Float32Array(n * 4), o = [1, 1, 1, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2]; P[i * 3] = x * side * SC; P[i * 3 + 1] = y * SC; P[i * 3 + 2] = z * SC; N[i * 3] = m.nor[i * 3] * side; N[i * 3 + 1] = m.nor[i * 3 + 1]; N[i * 3 + 2] = m.nor[i * 3 + 2];
        o[3] = o[4] = o[5] = 0; tint(x, y, z, o, i); const q = m.ao ? Math.pow(m.ao[i], 1.1) : 1; C[i * 3] = o[0] * q; C[i * 3 + 1] = o[1] * q; C[i * 3 + 2] = o[2] * q; Bd[i * 3] = o[3]; Bd[i * 3 + 1] = o[4]; Bd[i * 3 + 2] = o[5]; const t = uvOf(x, y, z, i); U[i * 2] = t[0]; U[i * 2 + 1] = t[1];
        if (m.own) { si[i * 4] = m.own[i] + 2; sw[i * 4] = 1; continue; } HD.weigh(x, y, z, W); const fore = st(-0.004, 0.030, y); let k = 0, tot = 0;
        if (fore > 0) { si[i * 4] = 0; sw[i * 4] = fore; k = 1; tot = fore; W[0] *= 1 - fore; } for (; k < 4; k++) { let bi = -1, bv = 0.004; for (let j = 0; j < 16; j++) if (W[j] > bv) { bv = W[j]; bi = j; } if (bi < 0) break; si[i * 4 + k] = bi + 1; sw[i * 4 + k] = bv; W[bi] = 0; tot += bv; } for (k = 0; k < 4; k++) sw[i * 4 + k] /= tot || 1;
      }
      const I = m.idx.slice(); if (side < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
      const A = (k, a, s) => g.setAttribute(k, new Z.S.BufferAttribute(a, s)); A('position', P, 3); A('normal', N, 3); A('uv', U, 2); A('color', C, 3); A('aBody', Bd, 3); A('skinIndex', si, 4); A('skinWeight', sw, 4); g.setIndex(new Z.S.BufferAttribute(n > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); g.userData.shared = true; return g;
    };
    const gt = (x, y, z, o) => { let pad = 0; if (z > 0) for (let i = 0; i < 4; i++) { const q = FIN[i].o; pad = max(pad, st(0.0010, -0.0002, S.box(x - q[0], y - q[1] - 0.002, z - q[2] - 0.0112, 0.0050, 0.0072, 0.0018, 0.0030))); } const strap = st(0.012, 0.014, y) * st(0.031, 0.029, y), palm = st(-0.002, -0.010, z) * st(0.010, 0.004, y), n = 1 + 0.12 * noise(x * 90, y * 90, z * 90), e = past(x, y, z), hem = st(-0.0042, -0.0034, e), c = pad > 0.5 ? [0.030, 0.030, 0.032] : strap > 0.5 ? [0.035, 0.035, 0.036] : hem > 0.5 ? [0.060, 0.055, 0.045] : palm > 0.5 ? [0.150, 0.102, 0.066] : [0.108, 0.100, 0.080]; o[0] = c[0] * n; o[1] = c[1] * n; o[2] = c[2] * n; o[4] = 0.16; };
    return { glove: geo(own.glove, gt, (x, y, z) => [x + z * 0.8, y + z * 0.3]), skin: geo(own.skin, (x, y, z, o) => { HD.skinTint(x, y, z, o); o[4] = 0.05; }, (x, y, z) => [x + z * 0.9, y + z * 0.35]), nail: geo(own.nail, (x, y, z, o, i) => { const f = own.nail.uv[i * 2 + 1], e = own.nail.uv[i * 2], rim = max(st(0.80, 0.90, f), 0), dirt = st(0.93, 1, f) * 0.5 + st(0.8, 1, abs(e)) * 0.25; o[0] = lerp(1.06, 1.16, rim) * (1 - dirt); o[1] = lerp(1.02, 1.28, rim) * (1 - dirt); o[2] = lerp(1.04, 1.36, rim) * (1 - dirt); }, (x, y, z, i) => [own.nail.uv[i * 2] * 0.01, own.nail.uv[i * 2 + 1] * 0.01]) };
  };
  // the arm at rest: where hand space (already sized and mirrored) lies in the arm's own space, forearm along +z
  HD.wristAt = (side) => new Z.M.Vector3(side * 0.0275, 0.002, 0.052);
  HD.handToArm = (side) => { const w = HD.wristAt(side), m = new Z.M.Matrix4(); m.set(0, 0, side, w.x, side, 0, 0, w.y, 0, 1, 0, w.z, 0, 0, 0, 1); return m; };

  // ---------------------------------------------------------------- holding things
  // Triangles of what is held, in whatever space the hold is asked in. meshes: [{ geometry, m }] with m a Matrix4 into it.
  HD.triangles = (list, at, reach = 0.15) => {
    const out = [], v = new Z.M.Vector3();
    for (const q of list) {
      const P = q.geometry.attributes.position, I = q.geometry.index, n = I ? I.count : P.count, c = new Float64Array(P.count * 3); if (!P.array.length) continue;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (q.m) v.applyMatrix4(q.m); c[i * 3] = v.x; c[i * 3 + 1] = v.y; c[i * 3 + 2] = v.z; }
      for (let i = 0; i + 2 < n; i += 3) {
        const a = (I ? I.getX(i) : i) * 3, b = (I ? I.getX(i + 1) : i + 1) * 3, d = (I ? I.getX(i + 2) : i + 2) * 3, x = (c[a] + c[b] + c[d]) / 3, y = (c[a + 1] + c[b + 1] + c[d + 1]) / 3, z = (c[a + 2] + c[b + 2] + c[d + 2]) / 3;
        const r = sqrt(max((c[a] - x) ** 2 + (c[a + 1] - y) ** 2 + (c[a + 2] - z) ** 2, (c[b] - x) ** 2 + (c[b + 1] - y) ** 2 + (c[b + 2] - z) ** 2, (c[d] - x) ** 2 + (c[d + 1] - y) ** 2 + (c[d + 2] - z) ** 2));
        if (Math.hypot(x - at.x, y - at.y, z - at.z) - r > reach) continue; out.push(c[a], c[a + 1], c[a + 2], c[b], c[b + 1], c[b + 2], c[d], c[d + 1], c[d + 2], x, y, z, r);
      }
    }
    return Float64Array.from(out);
  };
  // distance from a point to the nearest triangle, never looking further than `cut`
  const near = (T, px, py, pz, cut) => {
    let best = cut * cut;
    for (let t = 0; t < T.length; t += 13) {
      const X = px - T[t + 9], Y = py - T[t + 10], W = pz - T[t + 11], r = T[t + 12], q = sqrt(X * X + Y * Y + W * W) - r; if (q > 0 && q * q >= best) continue;
      const ax = T[t], ay = T[t + 1], az = T[t + 2], abx = T[t + 3] - ax, aby = T[t + 4] - ay, abz = T[t + 5] - az, acx = T[t + 6] - ax, acy = T[t + 7] - ay, acz = T[t + 8] - az, apx = px - ax, apy = py - ay, apz = pz - az;
      const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let u, v;
      if (d1 <= 0 && d2 <= 0) { u = v = 0; } else {
        const bx = apx - abx, by = apy - aby, bz = apz - abz, d3 = abx * bx + aby * by + abz * bz, d4 = acx * bx + acy * by + acz * bz;
        if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; } else {
          const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3 || 1e-12); v = 0; } else {
            const cx = apx - acx, cy = apy - acy, cz = apz - acz, d5 = abx * cx + aby * cy + abz * cz, d6 = acx * cx + acy * cy + acz * cz;
            if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; } else {
              const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6 || 1e-12); } else {
                const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { v = (d4 - d3) / ((d4 - d3) + (d5 - d6) || 1e-12); u = 1 - v; } else { const k = 1 / (va + vb + vc || 1e-12); u = vb * k; v = vc * k; }
              }
            }
          }
        }
      }
      const dx = apx - abx * u - acx * v, dy = apy - aby * u - acy * v, dz = apz - abz * u - acz * v, dd = dx * dx + dy * dy + dz * dz; if (dd < best) best = dd;
    }
    return sqrt(best);
  };
  HD.nearTri = near;
  // points on the palm that meet what is held, each with the flesh round it
  const PALM = [[0.024, -0.082, -0.002, 0.0112], [0.008, -0.086, -0.001, 0.0114], [-0.011, -0.082, -0.002, 0.0110], [-0.027, -0.073, -0.004, 0.0100], [0.020, -0.062, -0.003, 0.0125], [0.003, -0.066, -0.0005, 0.0125], [-0.014, -0.062, -0.002, 0.0125], [-0.026, -0.052, -0.006, 0.0125], [0.017, -0.040, -0.008, 0.0140], [-0.022, -0.036, -0.006, 0.0140], [0.0, -0.040, -0.0005, 0.0130], [0.026, -0.030, -0.010, 0.0130]];
  const LIMIT = [1.50, 1.80, 1.05];
  // Holds something. o: { tris, at (a point on it that the middle of the palm meets), fingers and thumb side (directions),
  // back (made to fit), left (a mirrored hand), sc (size), trigger (a point the first finger goes to), thumb (how far across
  // it starts), slack (skin gives this much), stop (fingers that stay out of it) }. Gives { p: wrist, x, y, z: axes, pose }.
  HD.hold = (o) => S.run(HD.holding(o));
  HD.holding = function* (o) {
    const sc = o.sc || 0.92, f = unit(o.fingers), r0 = o.thumbSide, k = dot(f, r0), r = unit([r0[0] - f[0] * k, r0[1] - f[1] * k, r0[2] - f[2] * k]), b = o.left ? cross(r, f) : cross(f, r), X = r, Y = [-f[0], -f[1], -f[2]], W = b;
    const give = o.slack != null ? o.slack : 0.0012, c = o.palm || [0.001, -0.062, -0.0135], T0 = o.tris, T = new Float64Array(T0.length);
    // the thing in the hand's own space, the palm at its place on it
    const put = (lift) => { const ox = o.at[0] + b[0] * lift, oy = o.at[1] + b[1] * lift, oz = o.at[2] + b[2] * lift; for (let t = 0; t < T0.length; t += 13) { for (let q = 0; q < 12; q += 3) { const x = T0[t + q] - ox, y = T0[t + q + 1] - oy, z = T0[t + q + 2] - oz; T[t + q] = (x * X[0] + y * X[1] + z * X[2]) / sc + c[0]; T[t + q + 1] = (x * Y[0] + y * Y[1] + z * Y[2]) / sc + c[1]; T[t + q + 2] = (x * W[0] + y * W[1] + z * W[2]) / sc + c[2]; } T[t + 12] = T0[t + 12] / sc; } };
    put(0); let lift = 0.05; // come down on it from outside until the palm touches
    if (o.loose) lift = o.lift || 0; else { const free = (h) => { for (const q of PALM) if (near(T, q[0], q[1], q[2] + h, 0.03) < q[3] - give) return false; return true; }; let h = 0.05; while (h > -0.03 && free(h)) h -= 0.002; let lo = h, hi = h + 0.002; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (free(m)) hi = m; else lo = m; } lift = hi; }
    put(lift * sc); yield; const p = pose([0.02, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [-0.02, 0, 0, 0], [0, 0, 0, 0]), M = new Float64Array(36), q = new Float64Array(20);
    const hit = (i, from) => { // does a bone of finger i, from `from` on, touch?
      const R = REST[i]; finger(i, q, i * 4, M, 0);
      for (let j = from; j < 3; j++) { const a = R.P[j], e = R.P[j + 1], n = j === 0 ? 3 : 3; for (let s = j === 0 ? 1 : 0; s <= n; s++) { const u = s / n, x = a[0] + (e[0] - a[0]) * u, y = a[1] + (e[1] - a[1]) * u, z = a[2] + (e[2] - a[2]) * u, m = j * 12, rr = R.r[j] + (R.r[j + 1] - R.r[j]) * u - give; if (near(T, M[m] * x + M[m + 1] * y + M[m + 2] * z + M[m + 3], M[m + 4] * x + M[m + 5] * y + M[m + 6] * z + M[m + 7], M[m + 8] * x + M[m + 9] * y + M[m + 10] * z + M[m + 11], 0.02) < rr) return j; } } return -1;
    };
    const close = (i, start, rate, most) => { // bends all three joints together; whatever touches stops, the rest goes on
      const a = i * 4 + 1; for (let j = 0; j < 3; j++) q[a + j] = start[j]; let from = 0;
      // already inside where it starts: open up until it is clear
      for (let g = 0; g < 30 && hit(i, 0) >= 0; g++) q[a] -= 0.05;
      const D = 0.05; for (let g = 0; g < 90 && from < 3; g++) {
        const was = [q[a], q[a + 1], q[a + 2]]; let moved = false; for (let j = from; j < 3; j++) { const v = min(most[j], q[a + j] + D * rate[j]); if (v > q[a + j]) { q[a + j] = v; moved = true; } } if (!moved) break;
        const h = hit(i, from); if (h < 0) continue; let lo = 0, hi = 1; const now = [q[a], q[a + 1], q[a + 2]]; for (let n = 0; n < 4; n++) { const m = (lo + hi) / 2; for (let j = 0; j < 3; j++) q[a + j] = was[j] + (now[j] - was[j]) * m; if (hit(i, from) >= 0) hi = m; else lo = m; } for (let j = 0; j < 3; j++) q[a + j] = was[j] + (now[j] - was[j]) * lo; from = h + 1;
      }
    };
    if (o.loose) q.set(o.loose); else { q.set(p); const list = [0, 1, 2, 3].filter(i => !(o.trigger && i === 0) && !(o.stop && o.stop.includes(i)));
    for (const i of list) { q[i * 4] = (o.fan != null ? o.fan : 0.25) * -FIN[i].fan; close(i, [-0.25, 0.05, 0.05], [1.0, 1.12, 0.62], LIMIT); yield; }
    if (o.stop) for (const i of o.stop) { const g = o.free || HD.POSES.rest; for (let j = 0; j < 4; j++) q[i * 4 + j] = g[i * 4 + j]; }
    { // the thumb comes round from the side: as far across as there is room for, then closes
      for (const across of o.thumb != null ? [o.thumb] : [1.20, 1.0, 0.8, 0.6, 0.4, 0.2, 0, -0.2, -0.4]) { q[16] = across; q[17] = -0.35; q[18] = q[19] = 0; if (hit(4, 0) >= 0 && across > -0.4 && o.thumb == null) continue; close(4, [-0.35, 0, 0], [0.8, 0.8, 0.7], [0.75, 0.95, 1.05]); break; } yield;
    } }
    if (o.trigger) { // the first finger lies along the side and its last pad rests on the trigger
      const x = o.trigger[0] - o.at[0] - b[0] * lift * sc, y = o.trigger[1] - o.at[1] - b[1] * lift * sc, z = o.trigger[2] - o.at[2] - b[2] * lift * sc, t = [(x * X[0] + y * X[1] + z * X[2]) / sc + c[0], (x * Y[0] + y * Y[1] + z * Y[2]) / sc + c[1], (x * W[0] + y * W[1] + z * W[2]) / sc + c[2]], R = REST[0];
      let best = 1e9, bq = null; for (let s = -0.45; s <= 0.45; s += 0.075) for (let a = -0.35; a <= 1.35; a += 0.1) for (let e = 0.05; e <= 1.5; e += 0.1) { q[0] = s; q[1] = a; q[2] = e; q[3] = 0.12 + e * 0.38; finger(0, q, 0, M, 0); const u = 0.72, xx = R.P[2][0] + (R.P[3][0] - R.P[2][0]) * u, yy = R.P[2][1] + (R.P[3][1] - R.P[2][1]) * u, zz = R.P[2][2] + (R.P[3][2] - R.P[2][2]) * u, m = 24, v = (M[m] * xx + M[m + 1] * yy + M[m + 2] * zz + M[m + 3] - t[0]) ** 2 + (M[m + 4] * xx + M[m + 5] * yy + M[m + 6] * zz + M[m + 7] - t[1]) ** 2 + (M[m + 8] * xx + M[m + 9] * yy + M[m + 10] * zz + M[m + 11] - t[2]) ** 2 + s * s * 0.00002; if (v < best) { best = v; bq = [q[0], q[1], q[2], q[3]]; } }
      q.set(bq, 0); o.miss = sqrt(best);
    }
    p.set(q); const wr = [o.at[0] + b[0] * lift * sc - (X[0] * c[0] + Y[0] * c[1] + W[0] * c[2]) * sc, o.at[1] + b[1] * lift * sc - (X[1] * c[0] + Y[1] * c[1] + W[1] * c[2]) * sc, o.at[2] + b[2] * lift * sc - (X[2] * c[0] + Y[2] * c[1] + W[2] * c[2]) * sc];
    // axes of the hand as its mesh has them: a left hand is mirrored, so its own x runs away from the thumb
    const x = o.left ? [-X[0], -X[1], -X[2]] : X, m4 = new Z.M.Matrix4(); m4.set(x[0], Y[0], W[0], wr[0], x[1], Y[1], W[1], wr[1], x[2], Y[2], W[2], wr[2], 0, 0, 0, 1);
    return { miss: o.miss || 0, m: m4, p: new Z.M.Vector3(wr[0], wr[1], wr[2]), q: new Z.M.Quaternion().setFromRotationMatrix(m4), pose: p, at: new Z.M.Vector3(o.at[0], o.at[1], o.at[2]), left: !!o.left, sc };
  };
  // where the pads of thumb and first two fingers come together in a pose (hand space)
  HD.pinchPoint = (p) => { const M = HD.solve(p, new Float64Array(180)), o = [0, 0, 0]; for (const [i, w] of [[4, 0.5], [0, 0.25], [1, 0.25]]) { const R = REST[i], a = R.P[2], b = R.P[3], u = UPS[i][2], r = R.r[3] * 0.9, x = a[0] + (b[0] - a[0]) * 0.85 - u[0] * r, y = a[1] + (b[1] - a[1]) * 0.85 - u[1] * r, z = a[2] + (b[2] - a[2]) * 0.85 - u[2] * r, m = (i * 3 + 2) * 12; for (let k = 0; k < 3; k++) o[k] += w * (M[m + k * 4] * x + M[m + k * 4 + 1] * y + M[m + k * 4 + 2] * z + M[m + k * 4 + 3]); } return o; };
  // how far inside a thing the hand of a hold is, and which fingers touch it (for the tests): metres
  HD.check = (h, tris) => {
    const e = h.m.elements, sc = h.sc, out = { deep: 0, touch: [], gap: [] }, M = HD.solve(h.pose, new Float64Array(180)), W = (x, y, z) => { if (h.left) x = -x; x *= sc; y *= sc; z *= sc; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; };
    for (let i = 0; i < 5; i++) { const R = REST[i]; let g = 1; for (let j = 0; j < 3; j++) for (let s = j ? 0 : 1; s <= 3; s++) { const a = R.P[j], b = R.P[j + 1], u = s / 3, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, z = a[2] + (b[2] - a[2]) * u, m = (i * 3 + j) * 12, w = W(M[m] * x + M[m + 1] * y + M[m + 2] * z + M[m + 3], M[m + 4] * x + M[m + 5] * y + M[m + 6] * z + M[m + 7], M[m + 8] * x + M[m + 9] * y + M[m + 10] * z + M[m + 11]); g = min(g, near(tris, w[0], w[1], w[2], 0.06) - (R.r[j] + (R.r[j + 1] - R.r[j]) * u) * sc); } out.gap.push(g); if (g < 0.0025) out.touch.push(i); out.deep = max(out.deep, -g); }
    return out;
  };
})();
