// Round 13: people and the dead, sculpted (sculpt.js) instead of put together from tubes. One skin runs from the neck
// to the wrists over real muscle; faces have lids, lips, noses and ears and no two are alike; hands have joints;
// clothes are their own cloth, loose, creased at the joints, hemmed, and torn on the dead; hair, helmets, vests and
// packs sit on the body they were made for. zombie_body.js decides who somebody is and hands the numbers over.
(() => {
  const Z = window.Z, S = Z.Sculpt, { smin, smax, st, ell, cap, box, tor, curve, noise, fbm } = S;
  const HU = (Z.Human = {});
  const { abs, min, max, sqrt, sin, cos, PI, exp } = Math;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => max(a, min(b, x));
  const mkr = (s) => { s >>>= 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const LEAN = 0.92, SPREAD = 0.07; // the sculpting pose: arms held out from the sides, feet a little apart
  HU.LEAN = LEAN; HU.SPREAD = SPREAD;

  // ================================================================ heads (head bone at the origin, chin at -0.03, crown at 0.205, facing +z)
  function face(r, dead, fem) {
    const P = { dead, fem, seed: r() * 90 };
    P.wide = 1 + (r() - 0.5) * 0.09 - fem * 0.035; P.jaw = (fem ? 0.045 : 0.052) + r() * 0.008; P.jawR = (fem ? 0.0145 : 0.018) + r() * 0.004; P.chin = (r() - 0.5) * 0.008; P.chinW = (fem ? 0.013 : 0.018) + r() * 0.006;
    P.brow = (fem ? 0.0062 : 0.0092) + r() * 0.003; P.noseL = (r() - 0.5) * 0.008; P.noseW = (fem ? 0.9 : 1) + (r() - 0.4) * 0.3; P.noseZ = (r() - 0.45) * 0.008; P.hook = (r() - 0.4) * 0.005;
    P.lip = (fem ? 1.2 : 0.95) + (r() - 0.5) * 0.35; P.mouthW = 0.0215 + (r() - 0.5) * 0.005; P.cheek = 0.4 + r() * 0.6; P.age = fem ? r() * 0.7 : r(); P.eyeH = 0.0043 + r() * 0.0014; P.eyeX = 0.0315 + (r() - 0.5) * 0.002; P.ear = 0.9 + r() * 0.25;
    P.gaunt = dead ? 0.45 + r() * 0.55 : r() * 0.25 * P.age; P.open = dead ? 0.25 + r() * 0.75 : 0; P.noNose = dead && r() < 0.14; P.lipless = dead ? (r() < 0.4 ? 0.6 + r() * 0.4 : r() * 0.3) : 0;
    P.wounds = []; if (dead) { const n = 1 + ((r() * 3) | 0); for (let i = 0; i < n; i++) { const a = (r() - 0.5) * 2.4, h = r() * 0.17 - 0.005; P.wounds.push([sin(a) * 0.078, h, cos(a) * 0.092 - 0.004, 0.009 + r() * 0.013]); } }
    return P;
  }
  function headF(P) {
    const jr = P.jawR, jx = P.jaw, ex = P.eyeX, g = P.gaunt, lipk = P.lip * (1 - P.lipless * 0.8), W = P.wounds, mo = P.open * 0.0095, my = 0.0195, sd = P.seed, ag = P.age;
    const nz = 0.108 + P.noseZ, ny = 0.049 - P.noseL * 0.6, nw = P.noseW, eh = P.dead ? P.eyeH + 0.0012 : P.eyeH;
    return (x0, y, z) => {
      const x = x0 / P.wide, ax = abs(x);
      // skull, face and jaw
      let d = ell(x, y - 0.126, z + 0.012, 0.0765, 0.081, 0.096);
      if (y < 0.16 && z > -0.075) {
        d = smin(d, ell(x, y - 0.062, z - 0.034, 0.060, 0.080, 0.058), 0.035);
        d = smin(d, cap(ax, y, z, jx - 0.004, 0.022, 0.006, 0.010, -0.012 + P.chin, 0.074, jr * 0.86, jr * 0.8), 0.030); d = smin(d, cap(ax, y, z, jx - 0.006, 0.022, 0.008, 0.0525, 0.075, 0.008, jr * 0.75, 0.0135), 0.024);
        d = smin(d, ell(x, y + 0.012 - P.chin, z - 0.081, P.chinW, 0.0145, 0.0125), 0.016);
        d = smin(d, ell(ax - 0.0435, y - 0.0585, z - 0.0575, 0.0205, 0.0115, 0.0195), 0.024 - g * 0.004); // cheekbones
        if (g > 0.05) { d = smax(d, -(ell(ax - 0.060, y - 0.026, z - 0.052, 0.020, 0.024, 0.024) + 0.017 - g * 0.013), 0.026); d = smax(d, -(ell(ax - 0.084, y - 0.108, z - 0.045, 0.018, 0.026, 0.026) + 0.013 - g * 0.010), 0.024); } // hollow cheeks and temples
      }
      if (z > 0.028 && y > -0.045 && y < 0.150 && ax < 0.085) {
        // brows, sockets, eyelids
        d = smin(d, cap(ax, y, z, 0.013, 0.0985, 0.0845, 0.046, 0.099, 0.064, P.brow, P.brow * 0.7), 0.017);
        const qx = ax - ex, qy = y - 0.081, qz = z - 0.0705, er = sqrt(qx * qx + qy * qy + qz * qz);
        d = smax(d, -(ell(qx + 0.0005, qy - 0.0005, qz - 0.022, 0.021, 0.0145 + g * 0.0015, 0.0195 + g * 0.003)), 0.014);
        let lid = er - 0.0144; if (g > 0.4) lid += (g - 0.4) * 0.0012; d = smin(d, lid, 0.0055);
        const cu = qy + qx * 0.10 + 0.0004, open = eh * (1 - (qx / 0.0142) * (qx / 0.0142)), slit = max(P.dead ? abs(cu) - open : max(cu - open * 0.62, -cu - open * 0.86), abs(qx) - 0.0142) /* the upper lid of someone calm rests on the iris */; if (qz > 0) d = smax(d, -max(slit, 0.0104 - er), 0.0014);
        d = d + 0.0011 * exp(-Math.pow((qy - 0.0125) / 0.0016, 2)) * exp(-(qx * qx) / 0.00018); // fold above the lid
        d = d + (0.0008 + ag * 0.0012 + g * 0.0012) * exp(-Math.pow((qy + 0.0135 + abs(qx) * 0.15) / 0.0022, 2)) * exp(-(qx * qx) / 0.00022); // bag below
        // nose
        if (!P.noNose) {
          let n = cap(x, y, z, 0, 0.089, 0.0855, 0, 0.066, 0.0965 + P.noseZ * 0.5 + P.hook, 0.0062, 0.0074); n = smin(n, cap(x, y, z, 0, 0.067, 0.0960 + P.noseZ * 0.5 + P.hook, 0, ny + 0.002, nz, 0.0072, 0.0092), 0.006);
          n = smin(n, ell(ax - 0.0112 * nw, y - ny + 0.003, z - nz + 0.0105, 0.0072, 0.0068, 0.0098), 0.006);
          n = smax(n, -(ell(ax - 0.0062 * nw, y - ny + 0.0105, z - nz + 0.0065, 0.0036, 0.0046, 0.0060)), 0.003); d = smin(d, n, 0.013);
        } else d = smax(d, -ell(ax - 0.004, y - ny - 0.004, z - 0.094, 0.0072, 0.013, 0.014), 0.005);
        // mouth
        const mw = P.mouthW, arch = 0.0011 * cos(min(ax / 0.006, 2) * PI * 0.5);
        d = smin(d, ell(x, y - my, z - 0.082, 0.030, 0.021, 0.0135), 0.018); // the round of the teeth
        if (lipk > 0.1) { d = smin(d, ell(x, y - my - 0.0052 - mo * 0.5 + arch * 0.6, z - 0.0925 + ax * ax * 9, mw, 0.0050 * lipk, 0.0062), 0.0045); d = smin(d, ell(x, y - my + 0.0060 + mo, z - 0.0915 + ax * ax * 10, mw * 0.88, 0.0060 * lipk, 0.0066), 0.0050); }
        if (P.dead) { const sl = ell(x, y - my + mo * 0.4, z - 0.090, mw * (1.0 + P.lipless * 0.25), 0.0025 + mo + P.lipless * 0.004, 0.022); d = smax(d, -sl, 0.003); }
        else d += 0.0030 * exp(-Math.pow((y - my + (ax * ax) * 1.2) / 0.0019, 2)) * (ax < mw * 0.9 ? 1 : exp(-Math.pow((ax - mw * 0.9) / 0.004, 2)));
        d += 0.0012 * exp(-Math.pow(x / 0.0028, 2)) * st(my + 0.008, my + 0.012, y) * st(ny - 0.004, ny - 0.010, y); // the groove under the nose
        d += 0.0016 * exp(-Math.pow((y - 0.0035) / 0.0045, 2)) * exp(-(x * x) / 0.0003); // between lip and chin
        const fold = abs(cap(x === 0 ? 0 : ax, y, z, 0.0155 * nw, ny + 0.004, 0.092, 0.0300, 0.012, 0.079, 0, 0)); d += (0.0006 + ag * 0.0020 + g * 0.0012) * exp(-Math.pow(fold / 0.0024, 2));
        if (ag > 0.45 || P.dead) d += 0.00055 * (ag + g * 0.6) * st(0.108, 0.118, y) * st(0.146, 0.136, y) * sin(y * 620 + noise(x * 40, y * 30, sd) * 3); // lined forehead
      }
      // ears
      if (ax > 0.058 && y > 0.025 && y < 0.115 && abs(z) < 0.045) {
        const ey = y - 0.071, ez = z + 0.007 + ey * 0.18, eX = ax - 0.0775 - max(0, -ez) * 0.36, k = P.ear;
        let e = ell(eX, ey, ez, 0.0062, 0.0315 * k, 0.0195 * k); e = smax(e, -ell(eX - 0.0060, ey - 0.0035, ez - 0.0015, 0.0062, 0.0215 * k, 0.0118 * k), 0.0028); e = smin(e, cap(eX, ey, ez, 0.001, 0.016, 0.003, 0.002, -0.013, 0.0045, 0.0026, 0.0034), 0.004); d = smin(d, e, 0.010);
      }
      d = smin(d, neckF(x0, y, z, P.fem), 0.020);
      if (P.dead) { d += fbm(x0 * 32 + sd, y * 32, z * 32) * 0.0024; for (let i = 0; i < W.length; i++) { const w = W[i], q = sqrt((x0 - w[0]) * (x0 - w[0]) + (y - w[1]) * (y - w[1]) + (z - w[2]) * (z - w[2])) - w[3] * (1 + 0.35 * noise(x0 * 120, y * 120, z * 120)); d = smax(d, -q * 0.8, 0.004); } }
      return d;
    };
  }
  // the neck belongs to both the head and the body, so the two meet without a seam
  function neckF(x, y, z, fem) {
    const ax = abs(x), k = fem ? 0.86 : 1; let d = cap(x, y, z, 0, -0.16, -0.034, 0, 0.035, -0.014, 0.0585 * k, 0.0535 * k);
    d = smin(d, cap(ax, y, z, 0.050 * k, 0.028, -0.014, 0.013, -0.135, 0.030, 0.0105, 0.0085), 0.016); // the two cords of the neck
    d = smin(d, cap(x, y, z, 0, -0.022, 0.026, 0, -0.11, 0.018, 0.017 * k, 0.018 * k), 0.018); if (!fem) d = smin(d, ell(x, y + 0.050, z - 0.040, 0.0075, 0.010, 0.0065), 0.012);
    return d;
  }
  const HEADS = new Map();
  // heads are sculpted once and shared: ten living men, ten living women and as many of the dead
  function* head(id, dead, fem) {
    const key = id + (dead ? 'd' : 'l') + (fem ? 'f' : 'm'); let h = HEADS.get(key); if (h) return h;
    const P = face(mkr(id * 977 + (dead ? 131 : 7) + (fem ? 5011 : 0)), dead, fem ? 1 : 0), f = headF(P);
    const inFace = (x, y, z) => z > 0.034 && y > -0.036 && y < 0.112 && abs(x) < 0.058;
    const fine = yield* S.nets(f, [-0.064, -0.042, 0.028, 0.064, 0.118, 0.140], 0.0037, { ao: [0.004, 0.012, 0.03] });
    const rest = yield* S.nets(f, [-0.100, -0.075, -0.125, 0.100, 0.222, 0.120], 0.0085, { ao: [0.008, 0.02, 0.05], keep: (x, y, z, R) => !(z > 0.040 + R && y > -0.030 + R && y < 0.106 - R && abs(x) < 0.052 - R) });
    const lf = yield* S.nets(f, [-0.100, -0.075, -0.125, 0.100, 0.222, 0.140], 0.0115, { ao: [0.008, 0.02, 0.05] });
    trim(fine, inFace); trim(rest, (x, y, z) => !inFace(x, y, z)); trim(rest, (x, y) => y > -0.062); trim(lf, (x, y) => y > -0.062);
    h = { P, f, parts: [fine, rest], far: [lf] }; HEADS.set(key, h); return h;
  }
  // drop the patches whose three corners all fall outside
  function trim(m, inside) {
    const { pos, idx } = m, out = [], k = new Uint8Array(m.n); for (let i = 0; i < m.n; i++) k[i] = inside(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) ? 1 : 0;
    for (let i = 0; i < idx.length; i += 3) if (k[idx[i]] || k[idx[i + 1]] || k[idx[i + 2]]) out.push(idx[i], idx[i + 1], idx[i + 2]); m.idx = out; return m;
  }
  HU.face = face; HU.headF = headF; HU.head = head; HU.trim = trim;

  // ================================================================ hands (wrist at the origin, fingers down -y, back of the hand toward +z, thumb toward +x)
  const FING = [[0.0275, 0.041, 0.0255, 0.021, 0.0088], [0.0093, 0.0455, 0.029, 0.022, 0.0090], [-0.0090, 0.0425, 0.027, 0.0215, 0.0086], [-0.0262, 0.033, 0.0205, 0.0185, 0.0076]];
  function handF(pose, seed) { // pose: rest, claw, grip, or a list of curls
    const bones = [], r = mkr(seed || 1);
    for (let i = 0; i < 4; i++) {
      const [bx, a, b, c, rad] = FING[i], k = pose.curl ? pose.curl[i] : pose === 'claw' ? [0.05 + r() * 0.25, 0.7 + r() * 0.5, 0.5 + r() * 0.3] : pose === 'grip' ? [0.75, 1.25, 0.65] : [0.28 + i * 0.05, 0.42 + i * 0.05, 0.25], fan = (bx / 0.0275) * (pose === 'claw' ? 0.20 : pose === 'grip' || pose.curl ? 0.02 : 0.07);
      let x = bx, y = -0.086 + abs(bx - 0.006) * 0.28 * 1, z = 0.001, t = 0; const len = [a, b, c];
      for (let j = 0; j < 3; j++) { t += k[j]; const L = len[j], nx = x + sin(fan) * L * cos(t), ny = y - cos(fan) * L * cos(t), nz = z - sin(t) * L, ra = rad * (1 - j * 0.075), rb = rad * (0.925 - j * 0.075); bones.push([x, y, z, nx, ny, nz, ra, j === 2 ? rb * 0.86 : rb]); x = nx; y = ny; z = nz; }
      bones[bones.length - 1].nail = 1;
    }
    const th = pose.thumb ? pose.thumb : pose === 'claw' ? [0.9, 0.35, 0.3] : pose === 'grip' ? [0.55, 0.5, 0.35] : [0.62, 0.25, 0.2], tz = pose.tz !== undefined ? pose.tz : pose === 'grip' ? -0.75 : -0.42;
    { let x = 0.020, y = -0.022, z = -0.006, a = th[0]; const L = [0.046, 0.034, 0.027], R = [0.0135, 0.0105, 0.0098, 0.0080]; for (let j = 0; j < 3; j++) { const nx = x + sin(a) * L[j] * 0.92, ny = y - cos(a) * L[j], nz = z + tz * L[j] * (j ? 0.7 : 0.5); bones.push([x, y, z, nx, ny, nz, R[j], R[j + 1]]); x = nx; y = ny; z = nz; a -= th[j + 1] * (pose === 'grip' || pose.curl ? 1.1 : 0.5); } bones[bones.length - 1].nail = 1; }
    const f = (x, y, z) => {
      let d = box(x, y + 0.050, z + 0.0005 + 0.0045 * (1 - (x / 0.04) * (x / 0.04)) * -1, 0.0395 - max(0, y + 0.045) * 0.35, 0.044, 0.0128, 0.0122);
      d = smin(d, cap(x, y * 1, z, 0, 0.055, 0, 0, -0.012, 0, 0.0262, 0.0265) + 0.003 * 0, 0.022); // wrist
      d = smin(d, ell(x - 0.022, y + 0.036, z + 0.0125, 0.0155, 0.028, 0.0115), 0.010); d = smin(d, ell(x + 0.026, y + 0.044, z + 0.0095, 0.012, 0.030, 0.0105), 0.010); // the two pads of the palm
      if (y > -0.09 && z > 0) d += 0.0011 * exp(-Math.pow((((x + 0.0355) / 0.0183) % 1 - 0.5) / 0.22, 2)) * st(-0.02, -0.05, y) - 0.0006; // cords on the back
      let q = 1; for (let i = 0; i < bones.length; i++) { const b = bones[i], e = cap(x, y, z, b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]); q = i % 3 ? smin(q, e, 0.0022) : i ? min(q, e) : e; if (b.nail) q = min(q, e); }
      return smin(d, q, 0.0085);
    };
    f.bones = bones; return f;
  }
  const HANDS = new Map();
  function* hand(pose, v) {
    const key = pose + v; let h = HANDS.get(key); if (h) return h; const f = handF(pose, v * 31 + 5), b = [-0.075, -0.195, -0.10, 0.085, 0.030, 0.045];
    h = { f, parts: [yield* S.nets(f, b, 0.0062, { ao: [0.004, 0.012, 0.025] })], far: [yield* S.nets(f, b, 0.0105, { ao: [0.004, 0.012, 0.025] })] };
    for (const m of [h.parts[0], h.far[0]]) trim(m, (x, y) => y < 0.012); HANDS.set(key, h); return h;
  }
  HU.handF = handF; HU.hand = hand;

  // ================================================================ feet and footwear (ankle at the origin, toes toward +z, ground at -0.078)
  function footF(kind) {
    const bare = kind === 'bare', boot = kind === 'boot', g = bare ? -0.006 : 0;
    return (x, y, z) => {
      const X = x - 0.006 * st(0.02, 0.14, z);
      let d = ell(X, y + 0.040, z + 0.026, 0.0355 + g, 0.044, 0.041 + g * 0.6);
      d = smin(d, cap(X, y, z, 0, -0.012, -0.004, 0.002, -0.050, 0.088, 0.040 + g, 0.031 + g), 0.03); d = smin(d, ell(X - 0.002, y + 0.056, z - 0.100, 0.0465 + g, 0.026 + g * 0.6, 0.052), 0.03);
      if (!bare) d = smin(d, ell(X, y + 0.050, z - 0.142, 0.0405, 0.028, 0.044), 0.024);
      else for (let i = 0; i < 5; i++) { const tx = 0.027 - i * 0.0142, tz = 0.166 - i * i * 0.0022 - i * 0.005; d = smin(d, cap(X, y, z, tx, -0.060, tz - 0.030, tx, -0.066, tz, 0.0105 - i * 0.0009 + (i ? 0 : 0.0025), 0.0088 - i * 0.0007 + (i ? 0 : 0.003)), 0.006); }
      d = smin(d, cap(X, y, z, 0, 0.060, -0.006, 0, -0.020, -0.006, (boot ? 0.046 : 0.037) + g * 0.5, 0.040 + g), 0.025);
      if (!bare) {
        if (y < -0.054) d -= (boot ? 0.0052 : 0.0042) * st(-0.0545, -0.0560, y); // the edge of the sole
        if (z > 0.012 && z < 0.105 && y > -0.050) { d -= 0.0022 * max(0, sin(z * 400)) * st(0.022, 0.014, abs(X)); d += 0.0015 * exp(-Math.pow((abs(X) - 0.0245) / 0.002, 2)); } // laces and the tongue
        d += 0.0014 * exp(-Math.pow((z - 0.128 + X * X * 14) / 0.0022, 2)) * st(-0.056, -0.05, y); d += 0.0012 * exp(-Math.pow((z + 0.020 + (y + 0.02) * 0.3) / 0.002, 2)) * st(-0.056, -0.05, y); // seams
        if (boot && z < 0.02) d -= 0.003 * exp(-Math.pow((y - 0.046) / 0.007, 2));
      }
      d = smax(d, -(y + 0.078), 0.004); if (!bare && z > 0.030 && z < 0.056) d = smax(d, -(y + 0.078 - 0.0055), 0.003);
      return d;
    };
  }
  const FEET = new Map();
  function* foot(kind) {
    let h = FEET.get(kind); if (h) return h; const f = footF(kind), b = [-0.065, -0.088, -0.085, 0.070, 0.075, 0.205];
    h = { f, parts: [yield* S.nets(f, b, 0.0085, { eps: 0.3 })], far: [yield* S.nets(f, b, 0.017)] };
    FEET.set(kind, h); return h;
  }

  // ================================================================ the body
  const ARM = curve([0.0530, 0.0555, 0.0510, 0.0485, 0.0455, 0.0425, 0.0405, 0.0435, 0.0420, 0.0375, 0.0325, 0.0285, 0.0272]);
  const ARMF = curve([0.004, 0.004, 0.005, 0.009, 0.008, 0.003, 0.001, 0.003, 0.003, 0.001, 0, 0, 0]), ARMB = curve([0.004, 0.006, 0.008, 0.008, 0.005, 0.002, 0.002, 0.001, 0.002, 0, 0, 0, 0]);
  const LEG = curve([0.0860, 0.0860, 0.0830, 0.0775, 0.0700, 0.0610, 0.0560, 0.0545, 0.0555, 0.0510, 0.0420, 0.0365, 0.0375]);
  const LEGF = curve([0.004, 0.008, 0.012, 0.012, 0.008, 0.004, 0.005, -0.001, -0.003, -0.003, -0.002, 0, 0]), LEGB = curve([0.010, 0.006, 0.007, 0.008, 0.005, 0.001, 0.001, 0.012, 0.018, 0.012, 0.004, 0.001, 0.002]);
  const KT = [-0.16, -0.08, 0, 0.12, 0.26, 0.40, 0.55, 0.70, 0.80, 0.90, 0.97, 1.06];
  const evenly = (v) => { const out = []; for (let i = 0; i <= 24; i++) { const t = KT[0] + (i / 24) * (KT[11] - KT[0]); let j = 0; while (j < 10 && KT[j + 1] < t) j++; const f = (t - KT[j]) / (KT[j + 1] - KT[j]); out.push(v[j] + (v[j + 1] - v[j]) * f); } const c = curve(out); return (T) => c((T - KT[0]) / (KT[11] - KT[0])); };
  const TW = evenly([0.085, 0.135, 0.160, 0.165, 0.150, 0.138, 0.146, 0.160, 0.158, 0.138, 0.095, 0.060]), TWF = evenly([0.085, 0.140, 0.170, 0.172, 0.146, 0.124, 0.132, 0.143, 0.140, 0.120, 0.082, 0.052]);
  const TD = evenly([0.075, 0.100, 0.112, 0.108, 0.098, 0.094, 0.106, 0.116, 0.112, 0.092, 0.072, 0.058]), TC = evenly([0, -0.005, -0.008, 0, 0.006, 0.006, 0, -0.004, -0.010, -0.016, -0.018, -0.022]);

  // everything about one person's shape. J: where the joints are in the sculpting pose.
  function shape(s, D, J, r) {
    const U = D.H / 1.75, g = U * Math.pow(s.bulk, 0.85) * (s.wasted || 1), gl = U * Math.pow(s.bulk, 0.7) * (s.wasted || 1), fem = s.fem ? 1 : 0, w = fem ? TWF : TW, bel = max(0, s.belly - 0.88), sd = r() * 90;
    const Y0 = J.root[1], LT = D.torsoL, sx = J.sh[0], sy = J.sh[1], ca = cos(LEAN), sa = sin(LEAN), AL = D.uaL + D.faL, hx = J.hip[0], hy = J.hip[1], cl = cos(SPREAD), sl = sin(SPREAD), LL = D.thighL + D.shinL, hs = D.hs, hd = J.head;
    const o = { U, g, gl, sd, Y0, LT, AL, LL, hs, hd, fem };
    const lean = s.wasted ? (1 - s.wasted) * 4 : 0; // 0 well fed, 1 skin and bone
    o.T = (y) => (y - Y0) / LT;
    o.armS = (ax, y) => (ax - sx) * sa - (y - sy) * ca; o.armO = (ax, y) => (ax - sx) * ca + (y - sy) * sa; // along and across the arm
    o.legS = (ax, y) => (ax - hx) * sl - (y - hy) * cl; o.legO = (ax, y) => (ax - hx) * cl + (y - hy) * sl;
    o.trunk = (x, y, z, eT, eW, eD) => { // the trunk as a stack of soft ovals; eT lets cloth hang straight where the waist goes in
      const T = (y - Y0) / LT, ww = w(T), dd = TD(T), hang = eT ? st(0.72, 0.5, T) : 0, belly = bel * 0.13 * exp(-Math.pow((T - 0.30) / 0.20, 2));
      const W = (eT ? lerp(ww, max(ww, 0.158), hang * eT) : ww) * g + eW + belly * 0.35 * U, De = (eT ? lerp(dd, max(dd, 0.110), hang * eT) : dd) * g * (fem ? 0.93 : 1) + eD, zc = TC(T) * U, zz = z - zc, q = zz > 0 ? De + belly * U : De;
      const X = x / W, Q = zz / q, k0 = sqrt(X * X + Q * Q), X1 = X / W, Q1 = Q / q, k1 = sqrt(X1 * X1 + Q1 * Q1) || 1e-3; let d = k0 < 0.05 ? -min(W, q) : k0 * (k0 - 1) / k1 * 0.94;
      const over = (T - 1.03) * LT, under = (-0.15 - T) * LT; if (over > -0.03) d = smax(d, over, 0.03); if (under > -0.05) d = smax(d, under, 0.05); return d;
    };
    o.arm = (ax, y, z, e, loose) => {
      const s0 = (ax - sx) * sa - (y - sy) * ca, q = (ax - sx) * ca + (y - sy) * sa, t = s0 / AL, L = sqrt(z * z + q * q), c = L > 1e-4 ? z / L : 0;
      let R = ARM(t); if (loose) R = max(R - 0.004, lerp(R, 0.052 - 0.010 * clamp(t, 0, 1), loose)); R = (R + (c > 0 ? ARMF(t) * c * c : ARMB(t) * c * c) * (loose ? 0.4 : 1)) * g + e; if (t > 0.85 && !loose) R *= 1 - 0.18 * st(0.85, 1, t) * c * c; // flat at the wrist
      if (s0 < 0) return sqrt(s0 * s0 + L * L) - R; return s0 > AL ? sqrt((s0 - AL) * (s0 - AL) + max(0, L - R) * max(0, L - R)) + (L < R ? 0 : 0) : (L - R) * 0.97;
    };
    o.leg = (ax, y, z, e, loose) => {
      const s0 = (ax - hx) * sl - (y - hy) * cl, q = (ax - hx) * cl + (y - hy) * sl, t = s0 / LL, zz = z + 0.004 - 0.016 * U * st(0.35, 0.95, t) + 0.010 * U * st(0.45, 0.1, t) * 0, L = sqrt(zz * zz + q * q), c = L > 1e-4 ? zz / L : 0;
      let R = LEG(t) * (fem && t < 0.4 ? 1.03 : 1); if (loose) R = max(R, lerp(0.078, 0.066, clamp(t, 0, 1)) * loose + R * (1 - loose)); R = (R + (c > 0 ? LEGF(t) : LEGB(t)) * c * c * (loose ? 0.5 : 1)) * gl + e;
      if (s0 < 0) return sqrt(s0 * s0 + L * L) - R; return s0 > LL ? max(L - R, s0 - LL) : (L - R) * 0.97;
    };
    o.muscle = (ax, y, z) => muscle(ax, y, z, 0);
    o.neck = (x, y, z) => neckF((x - hd[0]) / hs, (y - hd[1]) / hs, (z - hd[2]) / hs, fem) * hs;
    const muscle = (ax, y, z, T) => { // what lies over the frame of the trunk
      let d = 1; const u = U, gg = g / U;
      d = cap(ax, y, z, 0.030 * u, Y0 + LT * 1.06, -0.030 * u, sx * 0.88, sy + 0.028 * u, -0.012 * u, 0.034 * g, 0.026 * g); // from the neck to the shoulder
      if (z > 0) { if (fem) d = smin(d, ell(ax - 0.070 * g, y - Y0 - LT * 0.685, z - 0.088 * g, 0.056 * g, 0.054 * g, 0.044 * g), 0.03); else d = smin(d, ell(ax - 0.072 * g, y - Y0 - LT * 0.735, z - 0.080 * g, 0.078 * g, 0.052 * g, 0.034 * g * (1 - lean * 0.35)), 0.025); }
      else d = smin(d, ell(ax - 0.078 * g, y - Y0 - LT * 0.76, z + 0.092 * g, 0.060 * g, 0.080 * g, 0.026 * g), 0.03);
      d = smin(d, ell(ax - 0.070 * g, y - Y0 + 0.055 * u, z + 0.070 * g, 0.076 * g, 0.082 * g, 0.058 * g * (1 - lean * 0.3)), 0.03); return d;
    };
    const cut = s.cuts || {}; // lost limbs: how far along the limb the body goes on
    o.skin = (x, y, z) => {
      const ax = abs(x), T = (y - Y0) / LT; let d = 1;
      const s0 = (ax - sx) * sa - (y - sy) * ca;
      if (T > -0.35) {
        d = o.trunk(x, y, z, 0, 0, 0); if (T > -0.3 && T < 1.25) d = smin(d, muscle(ax, y, z, T), 0.035 * U);
        if (T > 0.0 && T < 1.0) {
          const zz = z - TC(T) * U; if (zz < 0) d += 0.0065 * U * exp(-(x * x) / 0.00016) * st(0.02, 0.2, T); else { d += 0.004 * U * exp(-(x * x) / 0.00012) * st(0.5, 0.65, T) * st(0.95, 0.85, T); if (!bel) d += 0.0018 * (1 + lean) * (cos(T * 62) > 0.7 ? 1 : 0) * st(0.06, 0.03, ax) * st(0.15, 0.25, T) * st(0.55, 0.48, T); d = smax(d, -(ell(x, y - Y0 - LT * 0.17, zz - (0.106 * g + bel * 0.13 * U * 0.8), 0.006, 0.009, 0.010)), 0.008); }
          if (lean > 0.25 && T > 0.42 && T < 0.92) d += 0.0036 * lean * sin((y + ax * 0.45) * 178 / U) * st(0.42, 0.5, T) * st(0.92, 0.8, T) * st(0.02, 0.05, ax); // ribs
          if (z > 0 && T > 0.86) d = smin(d, cap(ax, y, z, 0.018 * U, Y0 + LT * 0.955, 0.050 * U, sx * 0.86, sy + 0.022 * U, 0.018 * U, 0.0085 * U, 0.0075 * U) + (lean > 0.3 ? -0.0015 : 0.0015), 0.014);
        }
      }
      if (T > 0.85) d = smin(d, o.neck(x, y, z), 0.035 * U);
      const side = x > 0 ? 'L' : 'R';
      if (s0 > -0.13) { let a = o.arm(ax, y, z, 0, 0); const c = cut['arm' + side]; if (c !== undefined) a = smax(a, s0 - c * U - fbm(x * 40, y * 40, z * 40 + sd) * 0.028, 0.010); if (s0 > D.uaL - 0.06 * U && s0 < D.uaL + 0.06 * U && z < 0) a = smin(a, ell(s0 - D.uaL, (ax - sx) * ca + (y - sy) * sa, z + 0.030 * g, 0.020 * U, 0.018 * U, 0.018 * U), 0.02); d = smin(d, a, 0.045 * U); }
      if (T < 0.25) { let a = o.leg(ax, y, z, 0, 0); const ls = (ax - hx) * sl - (y - hy) * cl; if (cut.legs !== undefined) a = smax(a, ls - cut.legs * U * (x > 0 ? 1 : 1.25) - fbm(x * 30, y * 30, z * 30 + sd) * 0.05, 0.012); else if (abs(ls - D.thighL) < 0.08 && z > 0) a = smin(a, ell(ls - D.thighL, (ax - hx) * cl + (y - hy) * sl, z - 0.040 * gl, 0.030 * U, 0.026 * U, 0.024 * U), 0.02); d = smin(d, a, 0.045 * U); }
      if (s.decay > 0.05) d += fbm(x * 14 + sd, y * 14, z * 14) * 0.0045 * s.decay;
      return d;
    };
    return o;
  }

  // ================================================================ cloth
  // folds: long soft pulls everywhere, tight creases where a joint bends or cloth piles up
  function folds(o, sd, amt) {
    const { U, Y0, LT } = o;
    const ridge = (n) => { n = 1 - abs(n); return n * n; };
    return {
      trunk: (x, y, z) => { const T = (y - Y0) / LT, a = Math.atan2(x, z); return amt * (0.0072 * ridge(noise(a * 1.7 + sd, y * 3.2 + a * 0.8, sd)) * st(1.0, 0.75, T) + 0.0060 * ridge(noise(x * 9 + sd, y * 17 + abs(x) * 16, z * 5)) * st(0.75, 0.45, T) * st(-0.25, 0, T) + 0.0045 * ridge(noise(x * 14, (y * 0.7 - abs(x) * 0.9) * 26 + sd, z * 4)) * st(0.5, 0.7, T) * st(0.05, 0.12, abs(x)) - 0.0065); },
      limb: (t, a, joint, end, s0, n) => { // a: angle round the limb; joint and end in metres along it
        const j = (s0 - joint) / 0.085, e = (s0 - end) / 0.10; return amt * (0.0065 * ridge(noise(a * 0.9 + n + s0 * 7, s0 * 4 + n, sd)) + exp(-j * j) * 0.0088 * ridge(noise(a * 0.8 + n, s0 * 34 + sin(a + n) * 1.2, sd + 3)) + (e < 0.1 ? exp(-e * e) * 0.0085 * ridge(noise(a * 0.7 + n, s0 * 40 + a * 0.5, sd + 9)) : 0) - 0.0060); },
    };
  }
  // where the joints are in the sculpting pose
  HU.joints = (D) => {
    const y0 = D.rootY, Rz = (a) => [cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], Ry = (a) => [cos(a), 0, -sin(a), 0, 0, 1, 0, 0, sin(a), 0, cos(a), 0, 0, 0, 0, 1], mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
    const J = { root: [0, y0, 0], sh: [D.shX, y0 + 0.08 + D.spineL + D.chestL * 0.82, 0], hip: [D.hipX, y0 - 0.02, 0], head: [0, y0 + D.torsoL + D.neckL, 0.02] }, AL = D.uaL + D.faL, LL = D.thighL + D.shinL;
    J.knee = [D.hipX + sin(SPREAD) * D.thighL, J.hip[1] - cos(SPREAD) * D.thighL, 0]; J.ankle = [D.hipX + sin(SPREAD) * LL, J.hip[1] - cos(SPREAD) * LL, 0];
    for (const [n, k] of [['L', 1], ['R', -1]]) { const h = mul(Rz(k * LEAN), Ry(k * D.palm)); h[12] = k * (D.shX + sin(LEAN) * AL); h[13] = J.sh[1] - cos(LEAN) * AL; h[14] = 0; J['hand' + n] = h; const f = mul(Rz(k * SPREAD), Ry(k * 0.12)); f[12] = k * J.ankle[0]; f[13] = J.ankle[1]; f[14] = 0; J['foot' + n] = f; }
    return J;
  };
  HU.shape = shape; HU.folds = folds; HU.ARM = ARM;
  HU._ = { foot, hand, head, mkr, LEAN, SPREAD, neckF };
})();
