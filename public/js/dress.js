// Round 13: what people wear, and putting a whole body together: skin, face, hands, clothes, hair and kit become one
// rigged mesh, with a lighter copy for far away.
(() => {
  const Z = window.Z, S = Z.Sculpt, HU = Z.Human, { smin, smax, st, ell, cap, box, tor, curve, noise, fbm } = S;
  const { abs, min, max, sqrt, sin, cos, PI, exp } = Math, { mkr, neckF } = HU._;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => max(a, min(b, x));
  const near = (x, w) => exp(-(x / w) * (x / w)); // 1 on the line, fading over w

  // ================================================================ tops. ease: how loose; sleeve: metres down the arm; hem: where it ends (0 the hips, 1 the neck)
  const TOPS = {
    tee: { ease: 0.012, sleeve: 0.45, hem: -0.02, neck: 'crew', fold: 1.0 }, tank: { ease: 0.010, sleeve: 0, hem: 0.0, neck: 'low', fold: 1.0 },
    shirt: { ease: 0.015, sleeve: 0.95, hem: -0.07, neck: 'collar', fold: 1.15, front: 'buttons' }, polo: { ease: 0.013, sleeve: 0.47, hem: -0.03, neck: 'collar', fold: 1.0 },
    jacket: { ease: 0.024, sleeve: 0.97, hem: -0.03, neck: 'stand', fold: 1.35, front: 'zip', pockets: 1 }, hoodie: { ease: 0.021, sleeve: 0.97, hem: -0.01, neck: 'hood', fold: 1.3, front: 'pouch' },
    combat: { ease: 0.013, sleeve: 0.97, hem: 0.02, neck: 'stand', fold: 1.0, pockets: 1 }, coverall: { ease: 0.018, sleeve: 0.96, hem: -0.12, neck: 'collar', fold: 1.2, front: 'zip', pockets: 1 },
  };
  function topF(s, D, o, c, r) {
    const F = HU.folds(o, r() * 90, c.fold), { U, g, Y0, LT, AL } = o, hy = Y0 + LT * c.hem, sl = AL * (c.sleeve || 0), sd = r() * 90, tear = c.tear || 0, cut = s.cuts || {}, nz = 0.018 * U, ny = Y0 + LT * (c.neck === 'low' ? 1.0 : 1.03), stand = c.neck === 'stand', hood = c.neck === 'hood', collar = c.neck === 'collar';
    const jag = tear ? 0.05 * min(1, tear * 3) : 0, nr = (c.neck === 'low' ? 0.092 : c.neck === 'crew' ? 0.074 : 0.071) * U * lerp(1, g / U, 0.5);
    const f = (x, y, z) => {
      const ax = abs(x), T = o.T(y); if (T > 1.35) return (T - 1.2) * LT;
      const s0 = o.armS(ax, y); let d = 1;
      if (T > c.hem - 0.25) {
        d = smin(o.trunk(x, y, z, 1, c.ease, c.ease), o.muscle(ax, y, z) - c.ease * 0.62, 0.05 * U); d -= F.trunk(x, y, z);
        if (z > 0) {
          if (c.front === 'buttons') d -= 0.0016 * st(0.0150, 0.0135, ax) + 0.0024 * near(ax, 0.0046) * near(((y - Y0) / (0.088 * U) + 90) % 1 - 0.5, 0.055);
          else if (c.front === 'zip') d += 0.0040 * near(ax - 0.0045, 0.0022) - 0.0022 * st(0.0035, 0.0025, ax);
          else if (c.front === 'pouch') d -= 0.0085 * st(0.0, 0.012, 0.125 * U - ax - max(0, T - 0.10) * 0.14) * st(0.02, 0.06, T) * st(0.30, 0.27, T);
          if (c.pockets && ax > 0.03 && ax < 0.13 * U) { const px = st(0.045, 0.040, abs(ax - 0.083 * U)); d -= px * (0.0052 * st(0.52, 0.535, T) * st(0.735, 0.72, T) + 0.0032 * st(0.665, 0.675, T) * st(0.745, 0.735, T)); }
        }
        if (stand || hood || c.front === 'zip') d -= 0.0045 * near(T - c.hem - 0.035, 0.03) * (0.8 + 0.2 * sin(Math.atan2(x, z) * 90)); // ribbed waistband
        d = smax(d, hy - y + jag * noise(x * 26, 3, z * 26 + sd) * (y < hy + 0.09 ? 1 : 0), 0.006);
        if (c.neck === 'crew') d -= 0.0022 * near(ell(x, y - ny, z - nz, nr, 0.052 * U, nr * 1.12) - 0.007, 0.0055);
      }
      if (sl > 0 && s0 > -0.12) {
        const q = o.armO(ax, y), n = x > 0 ? 0 : 40; let a = o.arm(ax, y, z, c.ease * 0.95, 1) - F.limb(s0 / AL, Math.atan2(z, q), D.uaL, sl, s0, n);
        const lost = cut['arm' + (x > 0 ? 'L' : 'R')], e = lost !== undefined ? min(sl, lost * U + 0.02) : sl; if (c.sleeve > 0.9) a += 0.006 * st(e - 0.055, e - 0.035, s0) - 0.0025 * near(s0 - e + 0.012, 0.012); // cuffs
        a = smax(a, s0 - e + (jag + (lost !== undefined ? 0.03 : 0)) * noise(q * 30 + n, z * 30, sd), 0.006); d = smin(d, a, 0.055 * U);
      } else if (sl === 0) d = smax(d, -(ell(ax - 0.205 * U, y - Y0 - LT * 0.86, z, 0.072 * U, 0.125 * U, 0.11 * U)), 0.008);
      if (T > 0.7) { // the neck opening, and what stands around it
        d = smax(d, -ell(x, y - ny - 0.03 * U, z - nz, nr, 0.075 * U + (collar && !c.closed ? 0.05 * U * st(0.03, 0, ax) * (z > 0 ? 1 : 0) : 0), nr * 1.14), 0.005);
        const zc = z + 0.010 * U, R = sqrt(x * x * 1.05 + zc * zc);
        if (hood) { const h = tor(x / 1.12, y - Y0 - LT * 1.045 + zc * 0.55, zc + 0.022 * U, 0.082 * U, 0.021 * U + max(0, -zc) * 0.24 + 0.006 * noise(x * 26, y * 30, sd)); d = smin(d, max(h, (zc > 0 ? 0.012 - ax : -1)), 0.012); }
      }
      if (tear > 0) { const h = fbm(x * 8.5 + sd, y * 8.5, z * 8.5); d = smax(d, (h - (0.52 - tear * 0.55)) * 0.10, 0.003); } // holes
      return d;
    };
    if (collar || stand) { // a collar is thin cloth standing free, so it is made apart and finer
      f.collar = (x, y, z) => {
        const ax = abs(x), zc = z + 0.010 * U, R = sqrt(x * x * 1.05 + zc * zc), n = 0.0012 * noise(x * 40, y * 40 + sd, z * 40);
        if (collar) { const yt = Y0 + LT * 1.120 - max(0, zc) * 0.62, dn = max(0, yt - y), w = 0.0635 * U + dn * 0.60 * st(0.0, 0.02, dn), h = 0.050 * U + (zc > 0.02 ? 0.022 * st(0.060, 0.022, ax) : 0); let d = smax(abs(R - w) * 0.88 - 0.0060 - n, max(y - yt, yt - h - y), 0.004); d = min(d, max(abs(R - 0.0635 * U) - 0.0036, y - yt + 0.002, yt - 0.055 * U - y)); return zc > 0 ? smax(d, 0.0060 + dn * 0.46 - ax, 0.003) : d; }
        const yt = Y0 + LT * 1.135 - max(0, zc) * 0.55, dn = max(0, yt - y), w = 0.0665 * U + dn * 0.32; const d = smax(abs(R - w) * 0.95 - 0.0064 - n, max(y - yt, yt - 0.068 * U - y), 0.005); return zc > 0 ? smax(d, 0.0085 + max(0, y - yt + 0.040 * U) * 0.5 - ax, 0.003) : d;
      };
      f.collarBox = [-0.125 * U, Y0 + LT * 0.90, -0.125 * U, 0.125 * U, Y0 + LT * 1.17, 0.125 * U];
    }
    f.box = [-(o.AL * 0.82 * (c.sleeve || 0) + D.shX + 0.10 * U + 0.05), hy - 0.06, -0.24 * U - s.belly * 0.02 - 0.05 * g, 0, Y0 + LT * 1.18, 0.20 * U + s.belly * 0.10 + 0.05 * g]; f.box[3] = -f.box[0]; return f;
  }
  // ---------------------------------------------------------------- trousers
  function botF(s, D, o, c, r) {
    const F = HU.folds(o, r() * 90, c.fold || 1), { U, g, Y0, LT, LL } = o, sd = r() * 90, end = LL * (c.leg || 0.975), tear = c.tear || 0, cut = s.cuts || {}, jag = tear ? 0.05 : 0;
    const f = (x, y, z) => {
      const ax = abs(x), T = o.T(y), s0 = o.legS(ax, y); let d = 1;
      if (T > -0.42) {
        d = o.trunk(x, y, z, 0, 0.0085, 0.0095); d = smin(d, ell(ax - 0.070 * g, y - Y0 + 0.055 * U, z + 0.070 * g, 0.082 * g, 0.088 * g, 0.064 * g), 0.04) - 0.5 * F.trunk(x, y, z);
        if (z > 0) d += 0.0022 * near(x - 0.012, 0.0022) * st(-0.25, -0.2, T); else { d += 0.0022 * near(x, 0.0022); const px = st(0.056, 0.052, abs(ax - 0.074 * g)); d -= px * 0.0028 * st(-0.33, -0.31, T + ax * 0.2) * st(-0.03, -0.05, T); } // fly, seat seam and back pockets
        d -= 0.0034 * st(0.050, 0.060, T) * st(0.135, 0.125, T); // the belt
      }
      const q = o.legO(ax, y), n = x > 0 ? 0 : 40, a = Math.atan2(z, q); let l = o.leg(ax, y, z, c.ease || 0.010, c.loose || 0.8) - F.limb(s0 / LL, a, D.thighL, end, s0, n);
      l += 0.0016 * near(a > 0 ? a - 0.05 : 9, 0.05) - 0.0022 * near(s0 - end + 0.012, 0.009);
      if (c.cargo && q > 0) l -= 0.013 * st(0.052, 0.046, abs(z)) * st(0.50, 0.52, s0 / LL) * st(0.72, 0.70, s0 / LL) * st(0.0, 0.03, q) + 0.004 * st(0.056, 0.050, abs(z)) * st(0.49, 0.50, s0 / LL) * st(0.565, 0.555, s0 / LL) * st(0, 0.03, q);
      const e = cut.legs !== undefined ? cut.legs * U + 0.03 : end; l = smax(l, s0 - e + (jag + (cut.legs !== undefined ? 0.05 : 0)) * noise(q * 28 + n, z * 28, sd), 0.006);
      d = smin(d, l, 0.05 * U); d = smax(d, (T - 0.14) * LT, 0.005);
      if (tear > 0) { const h = fbm(x * 8 + sd, y * 8, z * 8) + 0.16 * near(s0 - D.thighL, 0.07) * (z > 0 ? 1 : 0); d = smax(d, (h - (0.54 - tear * 0.5)) * 0.10, 0.003); }
      return d;
    };
    const w = (D.hipX + LL * sin(HU.SPREAD) + 0.13 * o.gl); f.box = [-w, D.J.root[1] - LL * 1.02 - 0.03, -0.22 * o.gl - 0.02, w, Y0 + LT * 0.16, 0.20 * o.gl + s.belly * 0.05]; return f;
  }
  HU.TOPS = TOPS; HU.topF = topF; HU.botF = botF;

  // ================================================================ hair: a mass that grows from the hairline and falls in locks
  function hairF(h, P, kind, sd) {
    const long = kind === 'long' || kind === 'tail', th = kind === 'crop' ? 0.0055 : kind === 'short' ? 0.012 : kind === 'messy' ? 0.019 : 0.015;
    return (x, y, z) => {
      const ax = abs(x), b = min(ell(x, y - 0.126, z + 0.012, 0.0765 * P.wide, 0.081, 0.096), ax < 0.070 || y > 0.12 ? h(x, y, z) : 1);
      const H = z > 0.0 ? lerp(0.078, 0.150, st(0.012, 0.062, z)) - 0.022 * st(0.02, 0.055, ax) * st(0.02, 0.05, z) * (P.fem ? 0.2 : 1) : long ? 0.066 - 0.13 * st(0, -0.05, z) : lerp(0.074, 0.018, st(-0.012, -0.055, z)); // the hairline
      const a = Math.atan2(x, -z - 0.012), lock = 1 - abs(noise(a * 7 + noise(a * 3, y * 9, sd) * 1.4 + sd, y * (long ? 6 : 16), z * 9 + sd)), fine = noise(a * 38, y * 26, sd);
      const top = st(0.13, 0.19, y); let d = b - th * (0.55 + 0.6 * top + (z > 0.03 ? 0.35 * top : 0)) - th * 0.42 * (lock * lock - 0.35) - 0.0010 * fine - (kind === 'messy' ? 0.010 * max(0, noise(x * 34 + sd, y * 30, z * 34)) : 0);
      d = smax(d, (H - y) * 0.8 + 0.004 * noise(a * 26, sd, 1), 0.012);
      if (kind === 'long') { let l = max(abs(sqrt(x * x + (z + 0.022) * (z + 0.022) * 0.72) - 0.077 - 0.008 * st(0.1, -0.05, y) - 0.004 * lock) - 0.0085 * st(-0.125, -0.02, y) - 0.001, y - 0.12, -0.125 + 0.022 * noise(a * 9, sd, 2) - y); l = smax(l, z - 0.012 + max(0, 0.05 - y) * 0.12, 0.012); d = smin(d, l + 0.0012 * fine, 0.012); }
      if (kind === 'tail') { d = smin(d, ell(x, y - 0.125, z + 0.112, 0.020, 0.020, 0.016), 0.008); d = smin(d, cap(x, y, z, 0, 0.115, -0.122, 0.006, -0.05, -0.128, 0.020, 0.007) - 0.003 * lock + 0.001 * fine, 0.008); }
      return d;
    };
  }
  function beardF(h, sd) { return (x, y, z) => { const ax = abs(x), n = noise(x * 90 + sd, y * 60, z * 90); let d = h(x, y, z) - 0.0065 - 0.0030 * n - 0.010 * st(0.012, -0.03, y) * st(0.03, 0.07, z); d = smax(d, y - 0.031 - max(0, ax - 0.026) * 0.75, 0.005); d = smax(d, -(ell(x, y - 0.0195, z - 0.095, 0.023, 0.0085, 0.03)), 0.003); d = smax(d, 0.0 - z + 0.004 - max(0, y) * 0.1, 0.006); return smax(d, -0.052 - y, 0.01); }; }

  // ================================================================ headgear (head space)
  const skull = (x, y, z) => ell(x, y - 0.126, z + 0.012, 0.0785, 0.083, 0.0985);
  const HEADGEAR = {
    helmet: { h: 0.0065, box: [-0.125, -0.05, -0.145, 0.125, 0.245, 0.125], f: (h) => (x, y, z) => {
      const ax = abs(x), b = skull(x, y, z), rim = z > 0.02 ? lerp(0.098, 0.128, st(0.02, 0.07, z)) : lerp(0.098, 0.058, st(-0.01, -0.07, z)); let d = smax(b - 0.021, -(b - 0.010), 0.002); d = smax(d, rim - y, 0.004); d -= 0.0022 * near(y - rim - 0.004, 0.004);
      d = min(d, max(box(ax - 0.0985, y - 0.148, z + 0.008, 0.006, 0.0075, 0.050, 0.002), 0)) + 0; d = min(d, box(x, y - 0.170, z - 0.100, 0.018, 0.021, 0.010, 0.003)); // rails and the mount on the brow
      d -= z < -0.02 ? 0.0024 * st(0.030, 0.027, ax) * st(0.11, 0.115, y) * st(0.19, 0.185, y) : 0;
      let st1 = min(cap(ax, y, z, 0.083, 0.098, 0.006, 0.060, 0.008, 0.026, 0.0065, 0.0065), cap(ax, y, z, 0.060, 0.008, 0.026, 0, -0.028, 0.072, 0.0065, 0.0065), cap(ax, y, z, 0.082, 0.085, -0.045, 0.060, 0.008, 0.026, 0.0065, 0.0065)); return min(d, max(st1, h(x, y, z) - 0.0046)); }, col: (x, y, z, C) => (y < 0.095 && z > -0.05 ? C.strap : C.main) },
    // a riot helmet: a deep shell down to the nape, and a dark visor hinged at the temples, cracked across
    riot: { h: 0.0072, box: [-0.140, -0.085, -0.165, 0.140, 0.262, 0.165], f: () => (x, y, z) => { const ax = abs(x), b = skull(x, y, z), rim = z > 0.03 ? 0.128 : lerp(0.128, -0.012, st(0.03, -0.075, z)); let d = smax(smax(b - 0.030, -(b - 0.016), 0.003), rim - y, 0.005) - 0.0030 * near(y - rim - 0.006, 0.006) - 0.0025 * near(ax - 0.02, 0.004) * st(0.15, 0.2, y);
      d = min(d, box(ax - 0.108, y - 0.118, z - 0.004, 0.0075, 0.017, 0.017, 0.006)); const a = Math.atan2(x, z), r = sqrt(x * x + (z + 0.008) * (z + 0.008) * 0.78), lo = -0.052 + 0.020 * st(0.7, 1.3, abs(a)), crack = 0.0016 * near(y - 0.052 - 0.030 * sin(a * 7.0) - 0.010 * sin(a * 23), 0.0022); return min(d, max(abs(r - 0.119 - max(0, y - 0.09) * -0.10) - 0.0036 + crack, lo - y, y - 0.142, (abs(a) - 1.36) * 0.1)); }, col: (x, y, z, C) => (y < 0.126 && z > 0.012 && abs(x) < 0.105 ? C.strap : C.main) },
    beanie: { h: 0.0068, box: [-0.11, 0.05, -0.135, 0.11, 0.245, 0.115], f: () => (x, y, z) => { const a = Math.atan2(x, z), rim = 0.112 - z * -0.16 + (z < 0 ? z * 0.12 : 0), b = skull(x, y, z), up = st(rim + 0.034, rim + 0.040, y); let d = b - 0.0080 - 0.006 * st(0.17, 0.215, y) * st(0.04, -0.06, z) - (1 - up) * 0.0055 - 0.0011 * sin(a * 58) - 0.003 * noise(x * 26, y * 30, z * 26) * up; return smax(d, rim - y, 0.006); } },
    cap: { h: 0.0068, box: [-0.115, 0.08, -0.13, 0.115, 0.235, 0.205], f: () => (x, y, z) => { const b = skull(x, y, z), ax = abs(x), rim = 0.122 + z * 0.12; let d = smax(b - 0.0092 - 0.004 * st(0.15, 0.2, y) * st(-0.03, 0.05, z) + 0.0013 * (near(x, 0.0016) + near(ax - abs(z + 0.01) * 0.8, 0.0016)), rim - y, 0.005); d = min(d, ell(x, y - 0.219, z + 0.012, 0.007, 0.004, 0.007)); const by = 0.128 + 0.012 * 1 - x * x * 3.6 - (z - 0.07) * 0.14, q = sqrt(x * x * 0.92 + (z - 0.062) * (z - 0.062) * 0.62) - 0.079; return smin(d, max(abs(y - by) - 0.0024, q, 0.062 - z), 0.006); } },
    hard: { h: 0.0070, box: [-0.135, 0.07, -0.16, 0.135, 0.255, 0.160], f: () => (x, y, z) => { const b = skull(x, y, z); let d = smax(smax(b - 0.022, -(b - 0.012), 0.002), 0.118 - y, 0.004) - 0.0035 * near(x, 0.008) * st(0.13, 0.16, y); return smin(d, max(abs(y - 0.120 + max(0, z) * 0.10) - 0.003, sqrt(x * x + (z - 0.004) * (z - 0.004) * 0.72) - 0.118, 0.092 - sqrt(x * x + z * z * 0.8)), 0.006); } },
    balaclava: { h: 0.0065, box: [-0.105, -0.085, -0.125, 0.105, 0.225, 0.13], f: (h) => (x, y, z) => { let d = min(h(x, y, z), skull(x, y, z)) - 0.0042 - 0.0016 * noise(x * 60, y * 34, z * 60) - 0.0012 * sin(y * 900) * 0.3; d = smax(d, -ell(x, y - 0.084, z - 0.100, 0.053, 0.0165, 0.058), 0.004); return smax(d, -0.075 - y, 0.004); } },
    bandana: { h: 0.0062, box: [-0.105, -0.085, -0.115, 0.105, 0.080, 0.145], f: (h) => (x, y, z) => { const n = noise(x * 34, y * 52 + abs(x) * 30, 4); let d = h(x, y, z) - 0.0060 - 0.0035 * n - 0.010 * st(0.0, -0.04, y) * st(0.0, 0.06, z); d = smax(d, y - 0.058 - (0.095 - z) * -0.02 - 0.004 * n, 0.004); d = smax(d, -0.066 - y + (abs(x) > 0.03 ? (abs(x) - 0.03) * 0.7 : 0), 0.004); return smax(d, -0.075 - z, 0.004); } },
    shemagh: { h: 0.0085, box: [-0.15, -0.115, -0.15, 0.15, 0.045, 0.145], f: () => (x, y, z) => { const a = Math.atan2(x, z), n = 1 - abs(noise(a * 2.2, y * 34 + sin(a) * 1.5, 8)); return tor(x, y + 0.055 + z * 0.12, z + 0.006, 0.076, 0.021) * 0.95 - 0.013 * n * n - 0.006 * noise(a * 3, y * 20, 3); } },
    goggles: { h: 0.0052, out: 0.004, box: [-0.105, 0.045, -0.125, 0.105, 0.135, 0.130], f: (h) => (x, y, z) => { const ax = abs(x), e = z - 0.082 + ax * ax * 5.5; let d = box(x, y - 0.083, e, 0.0640, 0.0260 - 0.006 * near(x, 0.014), 0.0165, 0.010); d = smax(d, -box(x, y - 0.083, e - 0.016, 0.0550, 0.0185 - 0.005 * near(x, 0.014), 0.0060, 0.004), 0.002); const b = min(skull(x, y, z), h(x, y, z)); return smin(d, max(abs(b - 0.0030) - 0.0018, abs(y - 0.088) - 0.011, z - 0.062), 0.004); }, lens: 1 },
  };
  HU.HEADGEAR = HEADGEAR; HU.hairF = hairF; HU.beardF = beardF;

  // ================================================================ kit worn on the body
  const KIT = {
    // plates front and back that follow the chest, straps, rows of webbing, pouches
    vest: (o, ease) => { const { U, g, Y0, LT } = o; return (x, y, z) => {
      const ax = abs(x), T = o.T(y); if (T < 0.15 || T > 1.2) return min(abs(T - 0.15), abs(T - 1.2)) * LT + 0.02; const b = min(o.trunk(x, y, z, 1, ease, ease), o.muscle(ax, y, z) - ease * 0.62), front = z > 0; let d = smax(b - 0.023, -(b - 0.003), 0.004);
      const w = lerp(0.150, 0.100, st(0.70, 0.86, T)) * g; let m = max(max((0.33 - T) * LT, (T - 0.89) * LT), ax - w); const strap = max(max((0.80 - T) * LT, (T - 1.16) * LT), abs(ax - 0.082 * g) - 0.024 * U), side = max(abs(T - 0.44) * LT - 0.050 * U, 0.02 - ax); m = min(m, strap, side); d = smax(d, m, 0.008) - 0.0014 * near(m + 0.008, 0.003);
      const s0 = b - 0.021; if (front) { d -= 0.0022 * st(0.50, 0.51, T) * st(0.88, 0.87, T) * (((T - 0.5) * LT / 0.026 + 9) % 1 < 0.55 ? 1 : 0) * st(0.095 * g, 0.09 * g, ax); for (let i = -1; i <= 1; i++) { d = min(d, box(x - i * 0.072 * U, y - Y0 - LT * 0.455, s0 - 0.016, 0.0325 * U, 0.066 * U, 0.0205, 0.007)); d = min(d, box(x - i * 0.072 * U, y - Y0 - LT * 0.555, s0 - 0.022, 0.0340 * U, 0.0165 * U, 0.0170, 0.004)); } d = min(d, box(x - 0.055 * U, y - Y0 - LT * 0.735, s0 - 0.012, 0.048 * U, 0.034 * U, 0.0150, 0.007)); d = min(d, box(x + 0.078 * U, y - Y0 - LT * 0.74, s0 - 0.016, 0.0245 * U, 0.052 * U, 0.0165, 0.006)); d = min(d, cap(x, y, z, -0.088 * U, Y0 + LT * 0.82, 0.150 * g + ease, -0.105 * U, Y0 + LT * 1.13, 0.125 * g, 0.0045, 0.0028)); }
      else d -= 0.0022 * st(0.38, 0.39, T) * st(0.84, 0.83, T) * (((T - 0.4) * LT / 0.026 + 9) % 1 < 0.55 ? 1 : 0) * st(0.12 * g, 0.115 * g, ax);
      return d; }; },
    rig: (o, ease) => { const { U, g, Y0, LT } = o; return (x, y, z) => { // a light chest rig
      const ax = abs(x), T = o.T(y); if (T < 0.2 || T > 1.2) return min(abs(T - 0.2), abs(T - 1.2)) * LT + 0.02; const b = min(o.trunk(x, y, z, 1, ease, ease), o.muscle(ax, y, z) - ease * 0.62), s0 = b - 0.006; let d = max(b - 0.0085, -0.02 - b, min(abs(T - 0.50) * LT - 0.018 * U, max(abs(ax - lerp(0.105, 0.070, st(0.55, 1.05, T)) * g) - 0.019 * U, (0.5 - T) * LT)));
      if (z > 0) for (let i = -2; i <= 2; i++) { d = min(d, box(x - i * 0.063 * U, y - Y0 - LT * 0.50, s0 - 0.014, 0.0285 * U, 0.056 * U, 0.0185, 0.007)); d = min(d, box(x - i * 0.063 * U, y - Y0 - LT * 0.585, s0 - 0.019, 0.0300 * U, 0.0140 * U, 0.0160, 0.004)); } return d; }; },
    pack: (o, ease, big) => { const { U, g, Y0, LT } = o, H = big ? 0.225 : 0.165, dz = big ? 0.088 : 0.062, cz = -(0.116 * g + ease + dz * 0.95), cy = Y0 + LT * (big ? 0.66 : 0.68); return (x, y, z) => {
      const ax = abs(x), T = o.T(y), n = fbm(x * 11, y * 11, z * 11); let d = box(x, y - cy, z - cz - 0.012 * n + (y - cy) * 0.08, 0.142 * U - max(0, y - cy) * 0.10, H * U, dz, 0.048) - 0.010 * n;
      d = smin(d, box(x, y - cy + H * 0.36 * U, z - cz + dz * 1.05, 0.098 * U, H * 0.50 * U, 0.034, 0.022) - 0.006 * n, 0.010); d = smin(d, box(ax - 0.146 * U, y - cy + H * 0.45 * U, z - cz, 0.026, H * 0.42 * U, 0.046, 0.018), 0.008); d += 0.0030 * near(y - cy - H * 0.52 * U + abs(x) * 0.06, 0.004) + 0.0022 * near(ax - 0.062, 0.003); d -= 0.004 * st(0.0125, 0.0105, abs(ax - 0.075));
      if (big) d = min(d, cap(x, y, z, -0.15 * U, cy + H * 1.10 * U, cz + 0.02, 0.15 * U, cy + H * 1.10 * U, cz + 0.02, 0.054, 0.054) - 0.004 * noise(x * 6, y * 60, z * 60));
 return d; }; },
    straps: (o, ease) => { const { U, g, Y0, LT } = o; return (x, y, z) => { const ax = abs(x), T = o.T(y); if (T < 0.3 || T > 1.25) return min(abs(T - 0.3), abs(T - 1.25)) * LT + 0.02; const b = min(o.trunk(x, y, z, 1, ease, ease), o.muscle(ax, y, z) - ease * 0.62) - (o.vestOn ? 0.024 : 0.002); let d = smax(max(b - 0.0105, -0.012 - b), max(abs(ax - lerp(0.128, 0.092, st(0.5, 0.95, T)) * g) - 0.0215 * U, (0.42 - T) * LT, z > -0.02 ? -1 : (0.9 - T) * LT), 0.005); return d + 0.0012 * near(abs(ax - lerp(0.128, 0.092, st(0.5, 0.95, T)) * g) - 0.016 * U, 0.002); }; },
    belt: (o, ease, slim) => { const { U, g, gl, Y0, LT } = o; return (x, y, z) => { const ax = abs(x), T = o.T(y); if (T > 0.4) return (T - 0.3) * LT + 0.02; const b = o.trunk(x, y, z, 1, ease, ease); let d = max(b - 0.0110, -0.02 - b, abs(T - 0.085) * LT - 0.0235 * U); if (z > 0) d = min(d, box(x, y - Y0 - LT * 0.085, b - 0.012, 0.027, 0.022, 0.006, 0.003)); if (!slim) d = min(d, box(ax - 0.135 * g, y - Y0 - LT * 0.06, b - 0.026, 0.035, 0.055 * U, 0.020, 0.008));
      if (x < 0) { const s0 = o.legS(ax, y), l = o.leg(ax, y, z, 0.014, 0.8), q = o.legO(ax, y); if (s0 > 0.02 && q > -0.02) { d = min(d, box(s0 - 0.165 * U, z - 0.002, l - 0.020, 0.085, 0.036, 0.0175, 0.008), box(s0 - 0.082 * U, z - 0.006, l - 0.030, 0.040, 0.0165, 0.0150, 0.006)); } d = min(d, max(l - 0.0065, -0.02 - l, abs(s0 - 0.185 * U) - 0.014)); } return d; }; },
    knees: (o) => { const { U, gl } = o; return (x, y, z) => { const ax = abs(x), s0 = o.legS(ax, y) - o.thighL, l = o.leg(ax, y, z, 0.014, 0.8), c = Math.atan2(o.legO(ax, y), z); let d = max(abs(l - 0.009) - 0.0075, sqrt(s0 * s0 / 0.0072 + c * c / 0.95) * 0.08 - 0.08); d -= 0.0035 * near(s0, 0.006) + 0.003 * near(abs(s0) - 0.036, 0.004); return min(d, max(l - 0.0060, -0.02 - l, min(abs(s0 - 0.050), abs(s0 + 0.050)) - 0.0125)); }; },
    pads: (o, ease) => { const { U, g } = o; return (x, y, z) => { const ax = abs(x), s0 = o.armS(ax, y), a = o.arm(ax, y, z, ease, 1), q = Math.atan2(z, o.armO(ax, y)); return max(abs(a - 0.010) - 0.0065, sqrt(s0 * s0 * 0 + Math.pow((s0 - 0.055) / 0.085, 2) + Math.pow(q / 1.25, 2)) * 0.085 - 0.085) - 0.003 * near(s0 - 0.09, 0.006); }; },
    plate: (o, ease) => { const { U, g, Y0, LT } = o; return (x, y, z) => { const ax = abs(x), T = o.T(y), b = min(o.trunk(x, y, z, 1, ease, ease), o.muscle(ax, y, z) - ease * 0.62); let d = max(abs(b - 0.016) - 0.010, max(max((0.30 - T) * LT, (T - 0.90) * LT), ax - 0.170 * g + max(0, T - 0.72) * 0.22)) - 0.004 * noise(x * 13, y * 13, z * 13); d -= 0.007 * near((((ax + 0.02) / 0.075) % 1) - 0.5, 0.09) * near((((T * LT) / 0.10) % 1) - 0.5, 0.07); return d; }; },
  };
  HU.KIT = KIT;
})();

// ================================================================ one whole body
(() => {
  const Z = window.Z, S = Z.Sculpt, HU = Z.Human, { st, noise, fbm } = S, { abs, min, max, sqrt, sin, cos, PI, exp } = Math, { mkr, foot, hand, head } = HU._;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => max(a, min(b, x));

  // Everything a body needs is collected as pieces: { group, mesh, far, place, weigh, uv, tint }.
  // tint(x, y, z, nx, ny, nz, out): colour r g b, then blood, grime and a third number whose meaning depends on the cloth.
  const NAILS = [], P_NB = 18; // a body's own bones; its fingers come after them
  function* pieces(s, D, B, r) {
    const J = D.J, o = HU.shape(s, D, J, r), { U, g, Y0, LT, AL, LL, hs } = o; o.thighL = D.thighL;
    const list = [], cut = s.cuts || {}, sd = r() * 90, top = s.wear.top, bot = s.wear.bottom, kit = s.wear.kit || [], ha = HU.LEAN;
    // ---- which bones move a point
    const weigh = (x, y, z, W) => {
      const ax = abs(x), T = o.T(y), L = x > 0, s0 = o.armS(ax, y), q = o.armO(ax, y), lat = sqrt(q * q + z * z), a = st(-0.055 * U, 0.060 * U, s0) * st(0.150 * U, 0.085 * U, lat) * (T > 0.25 || s0 > 0.2 ? 1 : 0);
      const ls = o.legS(ax, y), l = st(-0.030 * U, 0.090 * U, ls) * (T < 0.3 ? 1 : 0);
      W.fill(0); let t = 1;
      if (a > 0) { const e = st(-0.045 * U, 0.045 * U, s0 - D.uaL), h = st(-0.022 * U, 0.018 * U, s0 - AL); W[L ? B.lUA : B.rUA] += a * (1 - e); W[L ? B.lFA : B.rFA] += a * e * (1 - h); W[L ? B.lH : B.rH] += a * e * h; t -= a; }
      if (l > 0 && t > 0) { const k = st(-0.055 * U, 0.055 * U, ls - D.thighL), f = st(-0.03 * U, 0.02 * U, ls - LL), mid = clamp(0.5 + x / (0.05 * U), 0, 1); const w = t * l; const lw = w * mid, rw = w * (1 - mid); W[B.lTh] += lw * (1 - k); W[B.lSh] += lw * k * (1 - f); W[B.lF] += lw * k * f; W[B.rTh] += rw * (1 - k); W[B.rSh] += rw * k * (1 - f); W[B.rF] += rw * k * f; t -= w; }
      if (t > 0) {
        const c = st(0.02, 0.26, T), d = st(0.36, 0.64, T), n = st(0.96, 1.10, T), hd = n * st(-0.055 * hs, 0.030 * hs, y - o.hd[1]);
        W[B.root] += t * (1 - c); W[B.spine] += t * c * (1 - d); W[B.chest] += t * d * (1 - n); W[B.neck] += t * n * (1 - hd); W[B.head] += t * hd;
      }
    };
    // ---- how a flat pattern wraps round: u across, v along, in metres
    const zones = (x, y, z) => { const ax = abs(x), T = o.T(y), s0 = o.armS(ax, y), q = o.armO(ax, y); if (s0 > 0.03 * U && sqrt(q * q + z * z) < 0.13 * U && T > -0.6) return x > 0 ? 1 : 2; if (T < -0.10 && o.legS(ax, y) > 0.05 * U) return x > 0 ? 3 : 4; return T > 1.16 ? 5 : 0; };
    const wrap = (k, x, y, z, out) => {
      const ax = abs(x);
      if (k === 1 || k === 2) { out[0] = Math.atan2(o.armO(ax, y), z); out[2] = 0.047 * g; out[1] = -o.armS(ax, y); }
      else if (k === 3 || k === 4) { out[0] = Math.atan2(k === 3 ? x - D.hipX - (Y0 - y) * 0.07 : -x - D.hipX - (Y0 - y) * 0.07, z); out[2] = 0.075 * U; out[1] = y; }
      else if (k === 5) { out[0] = Math.atan2(x - o.hd[0], z - o.hd[2] + 0.01); out[2] = 0.085 * hs; out[1] = y; }
      else { out[0] = Math.atan2(x, z); out[2] = 0.150 * g; out[1] = y; }
    };
    // ---- blood and dirt
    const bl = s.blood, dirt = s.grime, hurt = s.hurt || [];
    const bloodAt = (x, y, z) => {
      const T = o.T(y); let b = bl * 0.62 * exp(-Math.pow((T - 0.92) / 0.34, 2)) * st(-0.02, 0.08, z) * st(0.17, 0.05, abs(x - 0.02 * sin(sd))) + bl * 0.30 * (noise(x * 5 + sd, y * 4, z * 5) * 0.5 + 0.5);
      for (const h of hurt) { const d = sqrt((x - h[0]) * (x - h[0]) + (y - h[1]) * (y - h[1]) * (y < h[1] ? 0.35 : 1) + (z - h[2]) * (z - h[2])); b += 0.9 * st(h[3] * 2.4, h[3] * 0.5, d); }
      const ax = abs(x), s0 = o.armS(ax, y), c = cut['arm' + (x > 0 ? 'L' : 'R')]; if (c !== undefined && s0 > 0.02 && abs(o.armO(ax, y)) < 0.12) b += 1.2 * st(c * U - 0.15, c * U - 0.02, s0); if (cut.legs !== undefined) b += 1.2 * st(cut.legs * U - 0.18, cut.legs * U - 0.02, o.legS(ax, y));
      if (s0 > AL * 0.75 && abs(o.armO(ax, y)) < 0.1) b += bl * 0.5; return min(1.3, b);
    };
    const grimeAt = (x, y, z) => { const T = o.T(y); return dirt * (0.32 + 0.5 * st(-0.9, -1.75, T) + 0.42 * exp(-Math.pow((o.legS(abs(x), y) - D.thighL) / 0.09, 2)) * (z > 0 ? 1 : 0.2) + 0.28 * noise(x * 6, y * 5 + sd, z * 6)); };

    // ---- clothes
    const topC = top && Object.assign({}, HU.TOPS[top.cut], top), fT = top && HU.topF(s, D, o, topC, r), fB = bot && HU.botF(s, D, o, bot, r);
    const cover = (x, y, z) => min(fT ? fT(x, y, z) : 1, fB ? fB(x, y, z) : 1);
    const hC = (s.fine || 1) * 0.0175 * U, hF = 0.038 * U;
    // ---- the head comes ready made
    const hd = yield* head(s.faceId, s.dead, s.fem), hP = hd.P, hc = s.hair ? [s.hair.r, s.hair.g, s.hair.b] : null, sk = s.skin, hw = s.wear.head, bald = !hc || s.hairKind === 'bald';
    const hairline = (x, y, z) => { const ax = abs(x), Hl = z > 0.0 ? lerp(0.078, 0.150, st(0.012, 0.062, z)) - 0.022 * st(0.02, 0.055, ax) * st(0.02, 0.05, z) * (s.fem ? 0.2 : 1) : lerp(0.074, 0.018, st(-0.012, -0.055, z)); return y - Hl; };
    const my = 0.0195, mw = hP.mouthW, mo = hP.open * 0.0095;
    const headTint = (x, y, z, nx, ny, nz, out) => { // x, y, z in head space
      const ax = abs(x), n1 = noise(x * 70 + sd, y * 70, z * 70), n2 = noise(x * 22, y * 22 + sd, z * 22); let R = 1 + n2 * 0.05, G = 1 + n2 * 0.05, Bb = 1 + n2 * 0.05, blood = 0, gr = dirt * 0.25, raw = 0;
      const dk = s.dead ? 0.75 : 1;
      if (z > 0.03 && y < 0.13 && y > -0.03) {
        const lx = ax / mw, lipT = st(1.05, 0.85, lx) * st(0.0125 + mo * 0.6, 0.0095 + mo * 0.6, abs(y - my + mo * 0.3)); // lips
        if (z > 0.076) { R = lerp(R, s.dead ? 0.62 : 0.90, lipT * 0.8); G = lerp(G, s.dead ? 0.42 : 0.52, lipT * 0.8); Bb = lerp(Bb, s.dead ? 0.46 : 0.56, lipT * 0.8); }
        const ex = ax - hP.eyeX * hP.wide, ey = y - 0.081, er = sqrt(ex * ex + ey * ey * 1.5); const ring = st(0.030, 0.012, er) * (s.dead ? 0.62 : 0.10 + 0.16 * hP.age); R *= 1 - ring * 0.75; G *= 1 - ring * 0.95; Bb *= 1 - ring * 0.82; // tired eyes
        const lash = near(ey - 0.0052 - (ex < 0 ? 0 : -ex * 0.12), 0.0016) * st(0.0145, 0.012, abs(ex)) * (s.fem ? 0.8 : 0.45) * st(0.060, 0.068, z); R *= 1 - lash; G *= 1 - lash; Bb *= 1 - lash;
        if (hc && z > 0.052) { const by = 0.1005 + 0.0035 * sin(clamp((ax - 0.012) / 0.036, 0, 1) * 2.6) - y, bk = near(by, 0.0042 - 0.0012 * st(0.03, 0.05, ax)) * st(0.0105, 0.0150, ax + n1 * 0.002) * st(0.0540, 0.0480, ax) * (0.72 + 0.28 * noise(x * 300, y * 900, 3)) * (s.dead ? 0.6 : s.fem ? 0.75 : 0.92); R = lerp(R, hc[0] * 0.8 / sk.r, bk); G = lerp(G, hc[1] * 0.8 / sk.g, bk); Bb = lerp(Bb, hc[2] * 0.8 / sk.b, bk); }
        if (!s.dead) { const warm = 0.10 * (near(sqrt((ax - 0.040) * (ax - 0.040) + (y - 0.050) * (y - 0.050)), 0.016) + near(sqrt(x * x + (y - 0.047) * (y - 0.047)), 0.013)); G *= 1 - warm; Bb *= 1 - warm * 0.9; }
        if (s.dead) { const m = st(1.5, 0.7, lx * lx + Math.pow((y - my + mo) / (0.022 + mo), 2) + n1 * 0.35); blood += m * (0.25 + bl * 0.75) + bl * 0.55 * st(0.020, 0.008, ax + n1 * 0.004) * st(0.012, 0.0, y); }
        if (z < 0.0885 - ax * ax * 9 && ax < mw * 1.15 && abs(y - my + mo * 0.4) < 0.004 + mo + hP.lipless * 0.005 && s.dead) { R = 0.18; G = 0.04; Bb = 0.04; blood = 0; } // inside the mouth
      }
      if (!s.fem && !s.dead && hc && y < 0.045 && z > -0.015) { const k = s.stubble * st(0.046 - 0.0 * ax, 0.028, y - max(0, ax - 0.03) * 0.8) * st(-0.045, -0.03, y) * (0.75 + 0.25 * n1); R = lerp(R, lerp(R, hc[0] / sk.r, 0.42), k); G = lerp(G, lerp(G, hc[1] / sk.g, 0.36), k); Bb = lerp(Bb, lerp(Bb, hc[2] / sk.b, 0.30), k); }
      if (hc && s.hairKind !== 'bald') { const k = st(-0.004, 0.006, hairline(x, y, z) + n1 * 0.0035) * (s.hairKind === 'buzz' ? 0.80 : 0.92) * (s.dead ? st(0.35, 0.1, n2) : 1); R = lerp(R, hc[0] / sk.r, k); G = lerp(G, hc[1] / sk.g, k); Bb = lerp(Bb, hc[2] / sk.b, k); }
      for (const w of hP.wounds) { const d = sqrt((x - w[0]) * (x - w[0]) + (y - w[1]) * (y - w[1]) + (z - w[2]) * (z - w[2])) / w[3]; raw = max(raw, st(1.35, 0.85, d + n1 * 0.2)); blood += 0.55 * st(2.3, 1.1, d + n1 * 0.3); if (y < w[1] && abs(x - w[0]) < w[3] * 0.8) blood += bl * 0.6 * st(0.07, 0.0, w[1] - y); }
      out[0] = R * (s.dead ? 0.96 : 1); out[1] = G; out[2] = Bb; out[3] = blood; out[4] = gr; out[5] = raw; return dk;
    };
    const near = (x, w) => exp(-(x / w) * (x / w));
    const inHead = (f) => (x, y, z, nx, ny, nz, out) => f((x - o.hd[0]) / hs, (y - o.hd[1]) / hs, (z - o.hd[2]) / hs, nx, ny, nz, out);
    const jawW = (x, y, z, W) => { // the lower jaw swings on its own bone
      const ax = abs(x), n = st(-0.055, 0.030, y), wide = 0.0030 + max(0, ax - mw * 0.9) * 0.75, j = n * st(my + wide * 0.4, my - wide, y) * st(0.0, 0.040, z) * st(-0.050, -0.022, y + max(0, 0.05 - z) * 0.6); W.fill(0); W[B.head] = n * (1 - j) + 0; W[B.jaw] = j; W[B.neck] = 1 - n; const e = W[B.head] + W[B.jaw] + W[B.neck]; W[B.head] /= e; W[B.jaw] /= e; W[B.neck] /= e;
    };
    const asHead = (m) => ({ m, sc: hs, at: o.hd }), hWeigh = (x, y, z, W) => jawW((x - o.hd[0]) / hs, (y - o.hd[1]) / hs, (z - o.hd[2]) / hs, W);
    if (!s.noHead) {
      list.push({ group: 'skin', near: hd.parts.map(asHead), far: hd.far.map(asHead), weigh: hWeigh, tint: inHead(headTint) });
      // teeth: two rows
      if (s.dead) for (const up of [1, 0]) { const tm = teeth(up, mw, r); list.push({ group: 'eyes', near: [{ m: tm, sc: hs, at: [o.hd[0], o.hd[1] + (my + (up ? mo * 0.55 + 0.0022 : -mo * 1.15 - 0.0022)) * hs, o.hd[2]] }], far: [], weigh: (x, y, z, W) => { W.fill(0); W[up ? B.head : B.jaw] = 1; }, tint: (x, y, z, a, b, c, out) => { const n = noise(x * 300, y * 200, sd); out[0] = 0.55 + n * 0.12; out[1] = 0.44 + n * 0.12; out[2] = 0.26 + n * 0.08; out[3] = out[4] = out[5] = 0; } }); }
      for (const sx of [-1, 1]) list.push({ group: 'eyes', near: [{ m: eyeball(s, sx), sc: hs, at: [o.hd[0] + sx * hP.eyeX * hP.wide * hs, o.hd[1] + 0.081 * hs, o.hd[2] + 0.0705 * hs] }], far: [{ m: eyeball(s, sx, 1), sc: hs, at: [o.hd[0] + sx * hP.eyeX * hP.wide * hs, o.hd[1] + 0.081 * hs, o.hd[2] + 0.0705 * hs] }], weigh: (x, y, z, W) => { W.fill(0); W[B.head] = 1; }, tint: null });
    }
    yield;
    // ---- hands and feet, ready made
    for (const sx of [1, -1]) {
      const lost = cut['arm' + (sx > 0 ? 'L' : 'R')] !== undefined; if (!lost) {
        const h = yield* hand(s.handPose || (s.dead ? 'claw' : 'rest'), s.dead ? (sx > 0 ? 0 : 1) + 2 * (s.faceId % 2) : 0), m = J['hand' + (sx > 0 ? 'L' : 'R')], gl = s.wear.gloves, sc = U * lerp(1, g / U, 0.55) * (s.fem ? 0.9 : 1), bone = sx > 0 ? B.lH : B.rH, fa = sx > 0 ? B.lFA : B.rFA;
        const tint = (x, y, z, nx, ny, nz, out) => { const s0 = o.armS(abs(x), y) - AL, n = noise(x * 60, y * 60, z * 60); if (gl) { out[0] = gl[0] * (1 + n * 0.1); out[1] = gl[1] * (1 + n * 0.1); out[2] = gl[2] * (1 + n * 0.1); out[3] = bl * 0.4; out[4] = dirt * 0.7; out[5] = 0; } else { const tip = st(0.13 * U, 0.18 * U, s0); out[0] = 1 - tip * (s.dead ? 0.35 : 0.02); out[1] = 1 - tip * (s.dead ? 0.45 : 0.12) - 0.06 * max(0, n); out[2] = 1 - tip * (s.dead ? 0.42 : 0.10) - 0.05 * max(0, n); out[3] = s.dead ? bl * 0.55 + tip * bl * 0.6 : 0; out[4] = dirt * 0.6; out[5] = 0; } };
        const wrist = (x, y, z, W) => { const k = st(-0.022 * U, 0.018 * U, o.armS(abs(x), y) - AL); W.fill(0); W[bone] = k; W[fa] = 1 - k; return k; };
        list.push({ group: gl ? 'gear' : 'skin', near: [], far: h.far.map(q => ({ m: q, sc, mat: m, flip: sx > 0 })), weigh: wrist, tint });
        // near by: the hand with a joint for every knuckle (hands.js), its finger bones after the body's own
        const HD = Z.Hands, Hi = HD.onBody(s, D, sx).F.Hi, base = P_NB + (sx > 0 ? 0 : 15), W16 = new Float64Array(16), own = (x, y, z) => [Hi[0] * x + Hi[1] * y + Hi[2] * z + Hi[3], Hi[4] * x + Hi[5] * y + Hi[6] * z + Hi[7], Hi[8] * x + Hi[9] * y + Hi[10] * z + Hi[11]], c3 = [1, 1, 1];
        const mesh = yield* HD.mesh(0.0043, s.dead), fingers = (x, y, z, W) => { const k = wrist(x, y, z, W), q = own(x, y, z); if (q[1] > -0.008) return; HD.weigh(q[0], q[1], q[2], W16); W[bone] = k * W16[0]; for (let j = 0; j < 15; j++) W[base + j] = k * W16[j + 1]; };
        list.push({ group: gl ? 'gear' : 'skin', near: [{ m: mesh, sc, mat: m, flip: sx > 0 }], far: [], weigh: fingers, tint: gl ? tint : (x, y, z, nx, ny, nz, out) => { const q = own(x, y, z); HD.skinTint(q[0], q[1], q[2], c3, s.dead); const tip = st(-0.10, -0.17, q[1]); out[0] = c3[0]; out[1] = c3[1]; out[2] = c3[2]; out[3] = s.dead ? bl * (0.45 + tip * 0.75) : 0; out[4] = dirt * 0.6; out[5] = 0; } });
        if (!gl) { const nl = NAILS[s.dead ? 1 : 0] || (NAILS[s.dead ? 1 : 0] = HD.nails(s.dead)); let at = 0; list.push({ group: 'skin', near: [{ m: nl, sc, mat: m, flip: sx > 0 }], far: [], weigh: (x, y, z, W) => { let bi = 0, bd = 1e9; const q = own(x, y, z); for (let i = 0; i < 5; i++) { const t = HD.REST[i].P[3], e = (q[0] - t[0]) ** 2 + (q[1] - t[1]) ** 2 + (q[2] - t[2]) ** 2; if (e < bd) { bd = e; bi = i; } } W.fill(0); W[base + bi * 3 + 2] = 1; }, tint: (x, y, z, nx, ny, nz, out) => { at++; if (s.dead) { const n = 0.8 + 0.4 * noise(x * 400, y * 400, z * 400); out[0] = 0.55 * n; out[1] = 0.46 * n; out[2] = 0.36 * n; out[3] = bl * 0.6; } else { out[0] = 1.12; out[1] = 1.06; out[2] = 1.06; out[3] = 0; } out[4] = dirt * 0.5; out[5] = 0; } }); }
      }
      if (cut.legs === undefined) {
        const kind = s.wear.shoes || 'bare', f = yield* foot(kind), m = J['foot' + (sx > 0 ? 'L' : 'R')], sc = U * lerp(1, g / U, 0.4) * (s.fem ? 0.98 : 1.07), cs = s.wear.shoeCol || [0.05, 0.04, 0.03], bone = sx > 0 ? B.lF : B.rF, sh = sx > 0 ? B.lSh : B.rSh, by = J.ankle[1];
        const tint = (x, y, z, nx, ny, nz, out) => { const h = (y - by) / sc, n = noise(x * 40, y * 40, z * 40); if (kind === 'bare') { out[0] = out[1] = out[2] = 1 + n * 0.08; out[1] *= 0.94; out[3] = bl * 0.4; out[4] = dirt * 1.1 + 0.25; out[5] = 0; return; } const sole = st(-0.054, -0.0565, h), sw = s.wear.sole || [0.03, 0.03, 0.03]; for (let i = 0; i < 3; i++) out[i] = lerp(cs[i], sw[i], sole) * (1 + n * 0.15); out[3] = bl * 0.35; out[4] = dirt * (0.35 + 0.7 * st(-0.01, -0.07, h)); out[5] = 0; };
        list.push({ group: kind === 'bare' ? 'skin' : 'gear', near: f.parts.map(q => ({ m: q, sc, mat: m, flip: sx > 0 })), far: f.far.map(q => ({ m: q, sc, mat: m, flip: sx > 0 })), weigh: (x, y, z, W) => { const k = st(0.035, 0.0, (y - by) / U); W.fill(0); W[bone] = k; W[sh] = 1 - k; }, tint, zone: 6 });
      }
    }
    // ---- skin wherever the clothes leave it bare
    const armX = D.shX + sin(ha) * AL + 0.05, neckTop = o.hd[1] - 0.050 * hs, low = cut.legs !== undefined ? J.hip[1] - cut.legs * U * 1.25 - 0.12 : J.ankle[1] - 0.012;
    const seen = (x, y, z, R) => { const c = cover(x, y, z); return c > -(R || 0) * 1.3 - 0.006; };
    const skinBox = [-armX, fB && !bot.tear && bot.leg > 0.9 ? Y0 - 0.12 : low, -0.27 * g, armX, neckTop + 0.02, 0.26 * g + s.belly * 0.12];
    const flesh = (x, y, z, nx, ny, nz, out) => {
      const n = noise(x * 16 + sd, y * 16, z * 16), n1 = noise(x * 60, y * 60, z * 60); let raw = 0; for (const h of hurt) raw = max(raw, st(1.25, 0.8, sqrt((x - h[0]) * (x - h[0]) + (y - h[1]) * (y - h[1]) + (z - h[2]) * (z - h[2])) / h[3] + n1 * 0.2));
      const c = cut['arm' + (x > 0 ? 'L' : 'R')], s0 = o.armS(abs(x), y); if (c !== undefined && s0 > 0.02) raw = max(raw, st(c * U - 0.045, c * U - 0.015, s0 + n1 * 0.02)); if (cut.legs !== undefined) raw = max(raw, st(cut.legs * U - 0.06, cut.legs * U - 0.01, o.legS(abs(x), y) + n1 * 0.03));
      const m = 1 + n * 0.05; out[0] = m; out[1] = m; out[2] = m; out[3] = s.dead ? bloodAt(x, y, z) : bl * 0.2; out[4] = dirt * 0.35; out[5] = raw;
    };
    const fS = hurt.length ? (x, y, z) => { let d = o.skin(x, y, z); for (const h of hurt) { const q = sqrt((x - h[0]) * (x - h[0]) + (y - h[1]) * (y - h[1]) + (z - h[2]) * (z - h[2])) - h[3] * (1 + 0.35 * noise(x * 60, y * 60, z * 60)); d = S.smax(d, -q * 0.7, 0.008); } return d; } : o.skin;
    const below = (m) => { HU.trim(m, (x, y, z) => y < neckTop + 0.004 && seen(x, y, z, 0) && (o.armS(abs(x), y) < AL + 0.012 || o.T(y) < -0.6)); return m; };
    list.push({ group: 'skin', near: [{ m: below(yield* S.nets(fS, skinBox, 0.0150 * U, { keep: seen })) }], far: [{ m: below(yield* S.nets(fS, skinBox, hF, { keep: seen })) }], weigh, tint: flesh });
    // ---- cloth
    const clothTint = (c) => (x, y, z, nx, ny, nz, out) => { const T = o.T(y); let k = 1 + 0.05 * noise(x * 7 + sd, y * 7, z * 7); if (c === bot && T > 0.045 && T < 0.135) k *= 0.0; out[0] = out[1] = out[2] = k || 0.12; out[3] = bloodAt(x, y, z); out[4] = grimeAt(x, y, z); out[5] = c.wear || 0; if (!k) { out[1] = 0.09; out[2] = 0.06; } };
    if (fT) { const kp = (x, y, z, R) => o.skin(x, y, z) > -R * 1.3 - 0.014; list.push({ group: 'top', near: [{ m: yield* S.nets(fT, fT.box, hC, { keep: kp, eps: 0.28 }) }], far: [{ m: yield* S.nets(fT, fT.box, hF, {}) }], weigh, tint: clothTint(top) }); if (fT.collar) list.push({ group: 'top', near: [{ m: yield* S.nets(fT.collar, fT.collarBox, 0.0072 * U, { eps: 0.3 }) }], far: [{ m: yield* S.nets(fT.collar, fT.collarBox, 0.0165 * U) }], weigh, tint: clothTint(top) }); }
    if (fB) { const kp = (x, y, z, R) => o.skin(x, y, z) > -R * 1.3 - 0.014 && !(fT && o.T(y) > topC.hem + 0.1 && fT(x, y, z) < -R * 1.3 - 0.01); list.push({ group: 'bottom', near: [{ m: yield* S.nets(fB, fB.box, hC, { keep: kp, eps: 0.28 }) }], far: [{ m: yield* S.nets(fB, fB.box, hF, {}) }], weigh, tint: clothTint(bot) }); }
    // ---- hair, beard, headgear
    const hsBox = (b) => b, masked = s.wear.face && s.wear.face.kind === 'balaclava', hatOn = masked || (hw && (hw.kind === 'helmet' || hw.kind === 'riot' || hw.kind === 'beanie' || hw.kind === 'cap' || hw.kind === 'hard'));
    const headPiece = function* (f, b, h, group, tint) { const a = yield* S.nets(f, b, h, { ao: [0.006, 0.016, 0.035], eps: 0.3 }), q = yield* S.nets(f, b, h * 2.1, { ao: [0.006, 0.016, 0.035] }); list.push({ group, near: [asHead(a)], far: [asHead(q)], weigh: (x, y, z, W) => { const n = st(-0.075, 0.0, (y - o.hd[1]) / hs); W.fill(0); W[B.head] = n; W[B.neck] = 1 - n; }, tint: inHead(tint) }); };
    if (!s.noHead) {
      if (hc && ['crop', 'short', 'messy', 'long', 'tail'].includes(s.hairKind) && !(hatOn && s.hairKind !== 'long' && s.hairKind !== 'tail')) { let f = HU.hairF(hd.f, hP, s.hairKind, sd); if (hatOn) { const f0 = f; f = (x, y, z) => S.smax(f0(x, y, z), y - 0.118, 0.01); } if (s.dead) { const f1 = f; f = (x, y, z) => S.smax(f1(x, y, z), fbm(x * 18 + sd, y * 18, z * 18) * 0.05 - 0.008, 0.006); }
        const lg = s.hairKind === 'long' || s.hairKind === 'tail'; yield* headPiece(f, [-0.125, lg ? -0.16 : -0.01, -0.165, 0.125, 0.245, 0.115], 0.0085, 'hair', (x, y, z, nx, ny, nz, out) => { const n = noise(x * 90, y * 24 + sd, z * 90), k = 0.85 + 0.35 * n; out[0] = k; out[1] = k; out[2] = k; out[3] = s.dead ? bl * 0.35 : 0; out[4] = dirt * 0.3; out[5] = 0; }); }
      if (s.beard && hc && !(s.wear.face && s.wear.face.kind !== 'shemagh')) yield* headPiece(HU.beardF(hd.f, sd), [-0.09, -0.075, -0.03, 0.09, 0.075, 0.13], 0.0065, 'hair', (x, y, z, nx, ny, nz, out) => { const k = 0.9 + 0.3 * noise(x * 120, y * 50, z * 120); out[0] = out[1] = out[2] = k; out[3] = s.dead ? bl * 0.6 : 0; out[4] = dirt * 0.3; out[5] = 0; });
      for (const w of [hw, s.wear.face, s.wear.eyes]) if (w) { const G = HU.HEADGEAR[w.kind]; if (!G) continue; const c = w.col, sc = w.strap || [0.03, 0.03, 0.028]; yield* headPiece(G.f(G.out && masked ? (x, y, z) => min(hd.f(x, y, z), z < 0.05 ? 1 : hd.f(x, y, z)) - 0.0045 : hd.f), G.box, G.h, w.cloth ? 'top2' : 'gear', (x, y, z, nx, ny, nz, out) => { const n = 1 + 0.10 * noise(x * 50, y * 50, z * 50); let q = c; if (G.col) q = G.col(x, y, z, { strap: sc, main: c }); if (G.lens && z - 0.082 + x * x * 5.5 > 0.0035 && abs(y - 0.083) < 0.017 && abs(x) < 0.0535) { q = [0.012, 0.014, 0.016]; out[5] = 1; } else out[5] = 0; out[0] = q[0] * n; out[1] = q[1] * n; out[2] = q[2] * n; out[3] = bl * 0.25; out[4] = dirt * 0.45; }); }
    }
    // ---- kit
    o.vestOn = kit.some(k => k.kind === 'vest' || k.kind === 'rig'); const ez = topC ? topC.ease : 0.004;
    const KB = { vest: [-0.24, 0.10, -0.30, 0.24, 1.25, 0.33], rig: [-0.22, 0.2, -0.24, 0.22, 1.2, 0.30], straps: [-0.20, 0.35, -0.24, 0.20, 1.24, 0.30], pack: [-0.24, 0.05, -0.50, 0.24, 1.25, 0.27], belt: [-0.30, -0.75, -0.24, 0.30, 0.32, 0.27], plate: [-0.26, 0.2, -0.26, 0.26, 1.0, 0.27] };
    for (const k of kit.slice()) if (k.kind === 'pack') kit.push({ kind: 'straps', col: k.col });
    for (const k of kit) {
      const f = HU.KIT[k.kind](o, ez, k.big); let b = KB[k.kind]; if (k.kind === 'knees') b = [-(D.hipX + 0.16), J.knee[1] - 0.12, -0.12, D.hipX + 0.16, J.knee[1] + 0.12, 0.17]; else if (k.kind === 'pads') b = [-(D.shX + 0.24), J.sh[1] - 0.22, -0.13, D.shX + 0.24, J.sh[1] + 0.14, 0.14]; else b = [b[0] * g, Y0 + LT * b[1], b[2] * g - ez, b[3] * g, Y0 + LT * b[4], b[5] * g + ez + s.belly * 0.05];
      const c = k.col, c2 = k.col2 || c, h = (k.kind === 'pack' ? 0.0165 : k.kind === 'straps' ? 0.0105 : 0.0125) * U * (s.fine || 1), kp = k.kind === 'pack' ? null : (x, y, z, R) => o.skin(x, y, z) > -R * 1.3;
      list.push({ group: 'gear', near: [{ m: yield* S.nets(f, b, h, { keep: kp, eps: 0.25, slack: 2.0 }) }], far: [{ m: yield* S.nets(f, b, h * 2.4, { slack: 1.8 }) }], weigh, tint: (x, y, z, nx, ny, nz, out) => { const n = 1 + 0.12 * noise(x * 24 + sd, y * 24, z * 24), t = k.col2 ? st(0.0, 0.2, noise(x * 9, y * 9 + 5, z * 9)) : 0; for (let i = 0; i < 3; i++) out[i] = lerp(c[i], c2[i], t) * n; out[3] = bloodAt(x, y, z) * 0.7; out[4] = grimeAt(x, y, z) * 0.7; out[5] = k.metal ? 2 : 0; } });
    }
    // ---- lumps, plates and lights that only some of the dead have (zombie_body.js)
    if (s.extra) yield* s.extra({ o, S, list, B, J, D, weigh, r, bloodAt, grimeAt, hF });
    return { list, o, zones, wrap };
  }

  // ---- small ready parts
  function eyeball(s, sx, far) {
    const pos = [], nor = [], idx = [], vc = [], seg = far ? 8 : 16, look = 0.02 * sx, A = far ? [0, 0.52, 1.0, 1.9] : [0, 0.20, 0.22, 0.38, 0.52, 0.57, 0.75, 1.05, 1.45, 1.9], R = 0.0122, ir = s.iris, wh = s.white; let n = 0;
    A.forEach((a, i) => { for (let j = 0; j <= seg; j++) { const b = j / seg * 2 * PI, bul = a < 0.6 ? 0.0007 * cos(a * 2.6) : 0, v = [sin(a) * cos(b) + look, sin(a) * sin(b), cos(a)]; pos.push(v[0] * (R + bul), v[1] * (R + bul), v[2] * (R + bul)); nor.push(v[0], v[1], v[2]); const k = a < 0.21 ? 0 : a < 0.45 ? 1 : a < 0.6 ? 2 : 3, st1 = 0.8 + 0.4 * noise(b * 7, a * 4, 3), c = k === 0 ? s.pupil : k === 1 ? ir.map(q => q * st1) : k === 2 ? ir.map(q => q * 0.35) : [wh[0], wh[1] * (1 - 0.22 * st(0.9, 1.5, a)), wh[2] * (1 - 0.25 * st(0.9, 1.5, a))]; vc.push(...c); n++; } if (i) for (let j = 0; j < seg; j++) { const p = (i - 1) * (seg + 1) + j, q = i * (seg + 1) + j; idx.push(p, q, q + 1, p, q + 1, p + 1); } });
    return { n, pos, nor, idx, vc };
  }
  function teeth(up, mw, r) {
    const pos = [], nor = [], idx = []; let n = 0;
    for (let t = 0; t < 10; t++) {
      if (r() < 0.16) continue; const a = (t - 4.5) * 0.205, x = sin(a) * 0.0235, z = 0.0655 + cos(a) * 0.0225, w = 0.0026 - abs(t - 4.5) * 0.0001 + r() * 0.0003, h = 0.0040 + r() * 0.0014 - (t === 4 || t === 5 ? -0.0008 : 0), tilt = (r() - 0.5) * 0.25, ry = a;
      for (let i = 0; i <= 5; i++) for (let j = 0; j <= 8; j++) { const p = i / 5 * PI, q = j / 8 * 2 * PI, ex = sin(p) * cos(q), ey = cos(p), ez = sin(p) * sin(q), sgn = (v) => Math.sign(v) * Math.pow(abs(v), 0.6), X = sgn(ex) * w + ey * h * tilt, Y = sgn(ey) * h, W = ez * 0.0018; pos.push(x + X * cos(ry) + W * sin(ry), Y, z - X * sin(ry) + W * cos(ry)); const NX = ex, NZ = ez; nor.push(NX * cos(ry) + NZ * sin(ry), ey * 0.5, -NX * sin(ry) + NZ * cos(ry)); if (i < 5 && j < 8) { const b = n + i * 9 + j; idx.push(b, b + 1, b + 9, b + 1, b + 10, b + 9); } } n += 54;
    }
    return { n, pos, nor, idx };
  }

  // ================================================================ gather the pieces into one geometry per distance
  const GROUPS = ['skin', 'top', 'bottom', 'eyes', 'hair', 'gear', 'glow'];
  function gather(P, which, NB) {
    const pos = [], nor = [], uv = [], col = [], body = [], si = [], sw = [], index = [], groups = [], W = new Float32Array(NB), out = [1, 1, 1, 0, 0, 0], u3 = [0, 0, 1]; let nv = 0;
    const { zones, wrap } = P, map = new Map();
    for (const gname of GROUPS) {
      const start = index.length;
      for (const pc of P.list) if (pc.group === gname || (pc.group === 'top2' && gname === 'gear')) for (const q of pc[which]) {
        const m = q.m, n = m.n || m.pos.length / 3, X = new Float32Array(n * 3), N = new Float32Array(n * 3), sc = q.sc || 1, e = q.mat, fl = q.flip ? -1 : 1, at = q.at || [0, 0, 0];
        for (let i = 0; i < n; i++) {
          let x = m.pos[i * 3] * sc * fl, y = m.pos[i * 3 + 1] * sc, z = m.pos[i * 3 + 2] * sc, a = m.nor[i * 3] * fl, b = m.nor[i * 3 + 1], c = m.nor[i * 3 + 2];
          if (e) { const x1 = e[0] * x + e[4] * y + e[8] * z + e[12], y1 = e[1] * x + e[5] * y + e[9] * z + e[13], z1 = e[2] * x + e[6] * y + e[10] * z + e[14]; const a1 = e[0] * a + e[4] * b + e[8] * c, b1 = e[1] * a + e[5] * b + e[9] * c, c1 = e[2] * a + e[6] * b + e[10] * c; x = x1; y = y1; z = z1; a = a1; b = b1; c = c1; } else { x += at[0]; y += at[1]; z += at[2]; }
          X[i * 3] = x; X[i * 3 + 1] = y; X[i * 3 + 2] = z; N[i * 3] = a; N[i * 3 + 1] = b; N[i * 3 + 2] = c;
        }
        const zn = new Uint8Array(n); for (let i = 0; i < n; i++) zn[i] = pc.zone || zones(X[i * 3], X[i * 3 + 1], X[i * 3 + 2]);
        map.clear(); const I = m.idx, put = (i, k, turn) => {
          const key = i * 16 + k * 2 + turn; let v = map.get(key); if (v !== undefined) return v; v = nv++; map.set(key, v);
          const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2], a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2], ao = m.ao ? m.ao[i] : 1; pos.push(x, y, z); nor.push(a, b, c);
          if (k === 6) { uv.push(x + z * 0.9, y + z * 0.35); } else { wrap(k, x, y, z, u3); uv.push((u3[0] + turn * 2 * PI) * u3[2], u3[1]); }
          if (m.vc) { col.push(m.vc[i * 3], m.vc[i * 3 + 1], m.vc[i * 3 + 2]); body.push(0, 0, 0); } else { pc.tint(x, y, z, a, b, c, out); const q1 = Math.pow(ao, 1.15); col.push(max(0, out[0]) * q1, max(0, out[1]) * q1, max(0, out[2]) * q1); body.push(clamp(out[3], 0, 1.5), clamp(out[4], 0, 1.5), out[5]); }
          pc.weigh(x, y, z, W); let t = 0; const B4 = [0, 0, 0, 0], V4 = [0, 0, 0, 0]; for (let k4 = 0; k4 < 4; k4++) { let bi = -1, bv = 0.004; for (let j = 0; j < NB; j++) if (W[j] > bv) { bv = W[j]; bi = j; } if (bi < 0) break; B4[k4] = bi; V4[k4] = bv; W[bi] = 0; t += bv; } t = t || 1; si.push(...B4); sw.push(V4[0] / t, V4[1] / t, V4[2] / t, V4[3] / t); return v;
        };
        for (let i = 0; i < I.length; i += 3) {
          let a = I[i], b = I[i + 1], c = I[i + 2]; if (q.flip) { const t = b; b = c; c = t; } const k = zn[a] === zn[b] || zn[a] === zn[c] ? zn[a] : zn[b]; let ta = 0, tb = 0, tc = 0;
          if (k < 6) { wrap(k, X[a * 3], X[a * 3 + 1], X[a * 3 + 2], u3); const ua = u3[0]; wrap(k, X[b * 3], X[b * 3 + 1], X[b * 3 + 2], u3); const ub = u3[0]; wrap(k, X[c * 3], X[c * 3 + 1], X[c * 3 + 2], u3); const uc = u3[0]; if (max(ua, ub, uc) - min(ua, ub, uc) > PI) { ta = ua < 0 ? 1 : 0; tb = ub < 0 ? 1 : 0; tc = uc < 0 ? 1 : 0; } }
          index.push(put(a, k, ta), put(b, k, tb), put(c, k, tc));
        }
      }
      if (index.length > start) groups.push([gname, start, index.length - start]);
    }
    return { nv, pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), col: new Float32Array(col), body: new Float32Array(body), si: new Float32Array(si), sw: new Float32Array(sw), index: nv > 65535 ? new Uint32Array(index) : new Uint16Array(index), groups };
  }
  // ---------------------------------------------------------------- your own forearms, seen up close: the wrist and the sleeve
  // (the hands are in hands.js). side 1 right, -1 left. The arm runs back along +z.
  HU.ownArm = (side, cloth) => {
    const out = { sleeve: null, skin: null };
    // the arm itself: a sleeve that has been pushed up a little, gathered over the wrist
    const ax = (z) => z < 0.28 ? -0.004 - z * 0.02 : -0.0096 - (z - 0.28) * (z - 0.28) * 0.55, F = (x, y, z) => { const cy = ax(z), Y = y - cy, L = Math.sqrt(x * x + Y * Y * 1.08), a = Math.atan2(Y, x), R = lerp(0.0325, 0.0455, st(0.06, 0.34, z)) + 0.007 * st(0.30, 0.60, z), rd = (n) => { n = 1 - abs(n); return n * n; };
      const pile = exp(-Math.pow((z - 0.115) / 0.055, 2)), f = 0.0042 * rd(noise(a * 0.9 + z * 6, z * 11, side * 4)) + 0.0065 * pile * rd(noise(a * 0.7 + 2, z * 46 + sin(a) * 1.3, side * 9)) + 0.0050 * exp(-Math.pow((z - 0.38) / 0.09, 2)) * rd(noise(a * 0.8, z * 30 + cos(a), side * 5)) - 0.0028;
      let d = (L - R - f) * 0.92; d += 0.0016 * near2(a + 1.5, 0.05); d = S.smin(d, L - 0.0318 - 0.0016 * near2(((z - 0.075) / 0.018), 1) + (z > 0.098 ? (z - 0.098) * 0.6 : 0), 0.004); return S.smax(d, 0.062 - z, 0.0035); };
    const near2 = (x, w) => exp(-(x / w) * (x / w));
    const SL = S.run(S.nets(F, [-0.075, -0.17, 0.05, 0.075, 0.075, 0.70], 0.0072, { ao: [0.004, 0.012, 0.03], eps: 0.3 }));
    const W = S.run(S.nets((x, y, z) => S.cap(x, y, z, 0, 0.000, 0.066, 0, -0.005, 0.11, 0.0262, 0.0290), [-0.04, -0.04, 0.0, 0.04, 0.04, 0.12], 0.008));
    const geo = (m, map, uv, tint) => { // map: point and normal into arm space
      const g = new Z.S.BufferGeometry(), n = m.n, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), Bd = new Float32Array(n * 3), U2 = new Float32Array(n * 2), o = [1, 1, 1, 0, 0, 0];
      for (let i = 0; i < n; i++) { const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], a = m.nor[i * 3], b = m.nor[i * 3 + 1], c = m.nor[i * 3 + 2]; tint(x, y, z, o); const q = Math.pow(m.ao[i], 1.1); const v = map(x, y, z, 1), w = map(a, b, c, 0); P.set(v, i * 3); N.set(w, i * 3); C[i * 3] = o[0] * q; C[i * 3 + 1] = o[1] * q; C[i * 3 + 2] = o[2] * q; Bd[i * 3] = o[3]; Bd[i * 3 + 1] = o[4]; Bd[i * 3 + 2] = o[5]; const t = uv(x, y, z); U2[i * 2] = t[0]; U2[i * 2 + 1] = t[1]; }
      const I = m.idx.slice(), det = (() => { const a = map(1, 0, 0, 0), b = map(0, 1, 0, 0), c = map(0, 0, 1, 0); return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); })(); if (det < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
      const A = (k, arr, s) => g.setAttribute(k, new Z.S.BufferAttribute(arr, s)); A('position', P, 3); A('normal', N, 3); A('uv', U2, 2); A('color', C, 3); A('aBody', Bd, 3); g.setIndex(new Z.S.BufferAttribute(n > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); return g;
    };
    const am = (x, y, z, p) => [x * side + (p ? side * 0.0275 * st(0.34, 0.06, z) : 0), y, z];
    out.sleeve = geo(SL, am, (x, y, z) => [Math.atan2(y - ax(z), x) * 0.045, z], (x, y, z, o) => { o[0] = o[1] = o[2] = 1; o[3] = 0; o[4] = 0.20 + 0.25 * st(0.12, 0.06, z); o[5] = 0; });
    out.skin = geo(W, am, (x, y, z) => [Math.atan2(y, x) * 0.03, z], (x, y, z, o) => { o[0] = o[1] = o[2] = 1; o[3] = 0; o[4] = 0.05; o[5] = 0; }); return out;
  };
  HU.pieces = pieces; HU.gather = gather; HU.GROUPS = GROUPS;
})();
