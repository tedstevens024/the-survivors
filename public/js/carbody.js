// Round 13: cars with real bodies. Each model is one sculpted shell (sculpt.js) with a hollow cabin, open windows, wheel
// wells, seats and a dashboard; glass, rubber seals, door gaps, lamps, bumpers and handles are laid on that same shell, so
// everything follows the curves. Used by the cars you drive (vehicles.js) and the wrecks (world.js). +X is forward.
(() => {
  const Z = window.Z, S = Z.Sculpt, CB = (Z.CarBody = {});
  const { smin, smax, st, box: sbox, cap: scap, noise } = S, abs = Math.abs, min = Math.min, max = Math.max, hypot = Math.hypot;
  // a height that changes along the car: pairs of x and y, eased between them
  const line = (...p) => (x) => { if (x <= p[0]) return p[1]; for (let i = 2; i < p.length; i += 2) if (x <= p[i]) { const t = (x - p[i - 2]) / (p[i] - p[i - 2]); return p[i - 1] + (p[i + 1] - p[i - 1]) * (t * t * (3 - 2 * t) * 0.6 + t * 0.4); } return p[p.length - 1]; };

  const RAW = new Map(), GEO = new Map();
  const wrap = (r) => { const b = new Z.S.BufferGeometry(), A = (n, a, w) => b.setAttribute(n, new Z.S.BufferAttribute(a, w)); A('position', r.pos, 3); A('normal', r.nor, 3); A('uv', r.uv, 2); A('color', r.color, 3); A('aBody', r.aBody, 3); b.setIndex(new Z.S.BufferAttribute(r.idx, 1)); b.userData.shared = true; b.userData.painted = true; return b; };

  // ---- the models. Lengths in metres. win: side windows as [x at the belt, x at the roof] pairs, front to back
  const base = { front: 2.18, back: -2.16, wx: [1.32, -1.32], wr: 0.36, wz: 0.86, sill: 0.23, half: 0.865, belt: 0.955, roof: 1.465, tumble: 0.40, mid: 0.60, cabHalf: 0.80, thick: 0.05, hood: [0.95, 2.02, 0.70], floor: 0.36, seat: [0.02, -0.92], lampY: 0.70, seatY: 0.44 };
  const MODELS = (CB.MODELS = {
    saloon: Object.assign({}, base, { top: line(-2.16, 0.90, -1.55, 0.965, -1.2, 0.955, 0.9, 0.965, 1.5, 0.90, 2.18, 0.76), fw: [0.98, 0.26], rw: [-1.50, -0.98], doors: [0.70, -0.20, -1.08], win: [[0.72, 0.17], [-0.17, -0.17], [-0.24, -0.24], [-1.16, -0.92]], boot: [-1.56, 0.66] }),
    hatch: Object.assign({}, base, { top: line(-2.16, 0.93, -1.9, 0.96, 0.9, 0.965, 1.5, 0.91, 2.18, 0.77), roof: 1.50, fw: [1.0, 0.30], rw: [-2.06, -1.52], doors: [0.70, -0.24, -1.06], win: [[0.74, 0.21], [-0.21, -0.21], [-0.28, -0.28], [-1.58, -1.38]], boot: [-1.98, 0.66] }),
    estate: Object.assign({}, base, { top: line(-2.16, 0.96, 0.9, 0.985, 1.5, 0.94, 2.18, 0.82), roof: 1.56, belt: 0.98, half: 0.88, fw: [1.0, 0.36], rw: [-2.12, -1.86], doors: [0.72, -0.20, -1.06], win: [[0.74, 0.27], [-0.17, -0.17], [-0.24, -0.24], [-1.83, -1.71]], boot: [-2.0, 0.68], rack: true }),
    pickup: Object.assign({}, base, { front: 2.24, back: -3.66, wx: [1.32, -2.35], wr: 0.44, wz: 0.90, sill: 0.44, half: 0.925, belt: 1.27, roof: 1.93, tumble: 0.30, mid: 0.86, cabHalf: 0.86, thick: 0.055, hood: [0.92, 2.08, 0.74], floor: 0.60, seat: [-0.42], lampY: 1.00, seatY: 0.80,
      top: line(-3.66, 1.30, -1.1, 1.30, 0.8, 1.27, 1.4, 1.23, 2.24, 1.13), fw: [0.90, 0.38], rw: [-1.02, -0.94], doors: [0.62, -0.72], win: [[0.66, 0.25], [-0.76, -0.76]], bed: [-1.14, -3.50], cabBack: -1.06 }),
    truck4: Object.assign({}, base, { front: 2.42, back: -2.42, wx: [1.62, -1.62], wr: 0.50, wz: 1.06, sill: 0.56, half: 1.04, belt: 1.32, roof: 2.03, tumble: 0.14, mid: 0.98, cabHalf: 0.99, thick: 0.06, hood: [0.72, 2.22, 0.80], floor: 0.74, seat: [-0.22, -1.05], lampY: 1.08, seatY: 0.92, army: true, fb: [0.60, 0.84], ly: [[0.99, 1.16], [0.98, 1.14]], lz: [[0.58, 0.84], [0.72, 1.02]],
      top: line(-2.42, 1.33, 0.7, 1.34, 1.6, 1.26, 2.42, 1.20), fw: [0.70, 0.42], rw: [-2.36, -1.40], doors: [0.56, -0.34, -1.16], win: [[0.50, 0.29], [-0.26, -0.26], [-0.42, -0.42], [-1.10, -1.10]], boot: [-2.3, 0.7] }),
  });

  // ---- the shell as a function of a point: outside, cabin glass surface, and the finished body
  const shape = CB.shape = (P) => {
    if (P._shape) return P._shape;
    const [fw0, fw1] = P.fw, [rw0, rw1] = P.rw, H = P.roof - P.belt, arch = P.wr + 0.065;
    const side = (x, y) => { // half width of the lower body
      const t = y - P.mid, f = max(0, (x - 1.35) / 0.85), b = max(0, (-x + P.back + 0.75) / 0.75);
      let w = P.half - (t > 0 ? 0.50 : 0.34) * t * t - f * f * 0.13 - b * b * 0.075;
      const cr = y - (P.belt - 0.145); w += 0.010 * st(0.03, -0.006, cr) * st(-0.16, -0.02, cr); w -= 0.012 * st(P.sill + 0.19, P.sill + 0.12, y); // shoulder crease and tucked sill
      for (const wx of P.wx) { const d = hypot(x - wx, y - P.wr); w += 0.030 * st(arch + 0.15, arch + 0.01, d); } // flared arches
      return w;
    };
    const low = (x, y, z) => {
      const az = abs(z), hy = (y - P.mid) / 0.4, k = z / P.half, k2 = k * k;
      const inHood = st(P.hood[0] - 0.1, P.hood[0] + 0.05, x), bulge = inHood * (0.018 * st(0.40, 0.34, az) - 0.006);
      let d = smax(y - (P.top(x) - k2 * (inHood > 0 ? 0.050 : 0.022) + bulge), az - side(x, y), P.bed && x < -1.1 ? 0.04 : 0.10);
      d = smax(d, x - (P.front - 0.045 * hy * hy - 0.17 * k2 * k2 - (y > P.lampY + 0.06 ? (y - P.lampY - 0.06) * 0.35 : 0)), 0.09);
      d = smax(d, (P.back + 0.040 * hy * hy + 0.09 * k2 * k2 - (P.bed ? 0.02 : 0)) - x, 0.08);
      return smax(d, P.sill + 0.05 * st(1.5, 2.2, x) + 0.09 * st(P.back + 0.5, P.back, x) - y, 0.05);
    };
    const wide = (x, y) => P.cabHalf - abs(y - P.belt) * P.tumble - max(0, x - 0.2) * 0.05 - max(0, -x - 0.8) * 0.03;
    const cab = (x, y, z) => { // cabin above the belt, as if solid
      const t = max(0, y - P.belt) / H, k = z / P.cabHalf;
      const front = (x - (fw0 + (fw1 - fw0) * t) + k * k * 0.10) * 0.72, rear = ((rw0 + (rw1 - rw0) * t) + k * k * 0.05 - x) * (P.bed ? 1 : 0.76);
      const roofY = P.roof + 0.012 - 0.030 * k * k - 0.05 * st(0.1, -0.05, fw1 - x) * 0 - 0.035 * ((x - (fw1 + rw1) * 0.5) / (fw1 - rw1)) * ((x - (fw1 + rw1) * 0.5) / (fw1 - rw1)) * 2;
      let d = smax(front, rear, 0.06); d = smax(d, abs(z) - wide(x, y), 0.10); d = smax(d, (y - roofY) * 0.95, 0.10); return smax(d, P.belt - 0.26 - y, 0.02);
    };
    // window openings: the same outline everywhere, so glass, seals and holes agree
    const yb = P.belt + 0.035, yt = P.roof - 0.075, xAt = (q, y) => q[0] + (q[1] - q[0]) * (y - P.belt) / H;
    const panes = []; for (let i = 0; i + 1 < P.win.length; i += 2) panes.push([P.win[i], P.win[i + 1]]);
    const open = (x, y, z) => { // under 0 inside an opening
      let d = 9; const v = max(yb - y, y - yt), az = abs(z);
      if (az > 0.38) for (const [a, b] of panes) d = min(d, smax(smax(x - xAt(a, y), xAt(b, y) - x, 0.03), v, 0.07));
      const mid = (fw0 + rw0) / 2, w = az - (wide(mid, y) - 0.095), xm = (x > (fw1 + rw1) / 2);
      d = min(d, smax(smax(w, max(yb - y, y - (yt + 0.01)), 0.07), xm ? (fw1 + 0.02 - 0.02) - 0.22 - x : x - (rw1 + (P.bed ? 0.1 : 0.24)), 0.01));
      return d;
    };
    const cavity = (x, y, z) => { // room inside the lower body
      const back = P.bed ? P.cabBack + 0.07 : P.rw[0] + 0.12;
      const d = sbox(x - (back + fw0 - 0.10) / 2, y - (P.floor + P.belt - 0.11) / 2, z, (fw0 - 0.10 - back) / 2, (P.belt - 0.11 - P.floor) / 2, P.half - 0.125, 0.05); return max(d, 0.055 - wells(x, y, z), low(x, y, z) + 0.09);
    };
    const wells = (x, y, z) => { let d = 9; for (const wx of P.wx) d = min(d, max(hypot(x - wx, y - P.wr) - arch, P.half - 0.36 - abs(z))); return d; };
    const outer = (x, y, z) => smin(low(x, y, z), cab(x, y, z), 0.035);
    const body = (x, y, z) => {
      let d = outer(x, y, z);
      if (y > P.floor - 0.1) {
        let inn = min(cavity(x, y, z), max(cab(x, y, z) + P.thick + 0.045 * st(P.belt + 0.05, P.belt - 0.02, y), P.belt - 0.18 - y, y < P.belt ? abs(z) - side(x, y) + 0.095 : -9, y < P.belt - 0.02 ? P.back + 0.12 - x : -9)); d = smax(d, -inn, 0.012);
        if (y > P.belt - 0.05) d = smax(d, -open(x, y, z), 0.014);
        if (P.bed && x < P.bed[0] + 0.2) d = smax(d, -sbox(x - (P.bed[0] + P.bed[1]) / 2, y - 1.45, z, (P.bed[0] - P.bed[1]) / 2, 0.70, P.half - 0.10, 0.04), 0.015);
      }
      if (P.bed && x < P.bed[0]) d = smin(d, max(smax(hypot(x - P.wx[1], y - P.wr) - arch - 0.05, P.half - 0.43 - abs(z), 0.06), abs(z) - P.half + 0.05, y - 1.25), 0.03);
      d = smax(d, -wells(x, y, z), 0.012);
      if (x > P.front - 0.5) d = smax(d, -sbox(x - P.front, y - P.lampY - 0.005, z, 0.13, P.bed ? 0.13 : 0.062, 0.37, 0.02), 0.012); // the grille opening
      if (P.bed && x > -1.2 && x < -1.0 && y > 0.7) d = max(d, -(abs(x + 1.10) - 0.012)); // gap between cab and bed
      return d;
    };
    return (P._shape = { wells, side, low, cab, outer, body, open, wide, panes, xAt, yb, yt, arch, H });
  };

  // ---- small builders that all end up as { pos, nor, col, body, uv, idx }
  const bag = () => ({ pos: [], nor: [], col: [], body: [], idx: [] });
  const put = (b, x, y, z, nx, ny, nz, c, r = 0, d = 0, k = 0) => { b.pos.push(x, y, z); b.nor.push(nx, ny, nz); b.col.push(c[0], c[1], c[2]); b.body.push(r, d, k); return b.pos.length / 3 - 1; };
  const nrm = (f, x, y, z, e = 0.004) => { const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e), g = [a - b - c + d, c + d - a - b, b + d - a - c], l = hypot(g[0], g[1], g[2]) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  // where a straight look from outside meets the shell
  const cast = (f, p, d, far = 1.4) => { let t = 0; for (let i = 0; i < 60 && t < far; i++) { const v = f(p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t); if (v < 0.0006) return [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t]; t += max(0.0008, v * 0.7); } return null; };
  // a narrow band laid along points on the surface
  const band = (b, f, pts, w, lift, c, closed = false) => {
    const n = pts.length; if (n < 2) return; let first = -1, prev = -1;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q0 = pts[closed ? (i + n - 1) % n : max(0, i - 1)], q1 = pts[closed ? (i + 1) % n : min(n - 1, i + 1)], N = nrm(f, p[0], p[1], p[2]);
      let tx = q1[0] - q0[0], ty = q1[1] - q0[1], tz = q1[2] - q0[2]; const l = hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const sx = N[1] * tz - N[2] * ty, sy = N[2] * tx - N[0] * tz, sz = N[0] * ty - N[1] * tx, o = b.pos.length / 3;
      for (const s of [-1, 0, 1]) { const L = lift * (s ? 0.35 : 1); put(b, p[0] + sx * w * s * 0.5 + N[0] * L, p[1] + sy * w * s * 0.5 + N[1] * L, p[2] + sz * w * s * 0.5 + N[2] * L, N[0] + sx * s * 0.3, N[1] + sy * s * 0.3, N[2] + sz * s * 0.3, c); }
      if (prev >= 0) for (const k of [0, 1]) b.idx.push(prev + k, o + k, o + k + 1, prev + k, o + k + 1, prev + k + 1);
      if (first < 0) first = o; prev = o;
    }
    if (closed) for (const k of [0, 1]) b.idx.push(prev + k, first + k, first + k + 1, prev + k, first + k + 1, prev + k + 1);
  };
  const steps = (P, dense = 0.045) => { const out = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], n = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / dense)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } out.push(P[P.length - 1]); return out; };
  const sideLine = (f, P, s, dense) => steps(P, dense).map(([x, y]) => cast(f, [x, y, s * 1.3], [0, 0, -s])).filter(Boolean);
  const topLine = (f, P, dense) => steps(P, dense).map(([x, z]) => cast(f, [x, 2.4, z], [0, -1, 0], 2)).filter(Boolean);
  const endLine = (f, P, s, dense) => steps(P, dense).map(([z, y]) => cast(f, [s * 4.4, y, z], [-s, 0, 0], 4)).filter(Boolean);
  const pour = (b, m, fn) => { const o = b.pos.length / 3; for (let i = 0; i < m.n; i++) { const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], r = fn(x, y, z, m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], m.ao[i]); put(b, x, y, z, m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2], r[0], r[1], r[2], r[3]); } for (const q of m.idx) b.idx.push(q + o); };
  const g3 = (v) => [v, v, v];
  const DARK = [0.022, 0.022, 0.024], SEAL = [0.016, 0.016, 0.017], PLASTIC = [0.040, 0.041, 0.043], CHROME = [0.42, 0.42, 0.43];

  // the whole car, near (fine 1) or far (fine 0). A generator, so it can also be spread out.
  CB.sculpt = function* (name, fine = 1) {
    const P = MODELS[name], F = shape(P), Q = fine === 1 ? 1 : 1.45, h = fine ? 0.050 * Q : 0.105, out = { paint: bag(), trim: bag(), glass: bag(), head: bag(), tail: bag(), dial: null }, f = F.body, ao = { ao: [0.03, 0.09, 0.2] };
    const X0 = P.back - 0.08, X1 = P.front + 0.08, hw = P.half + 0.10;
    // paint, with where rust starts (sills, arches, seams) and where dirt gathers
    const skin = (x, y, z, nx, ny, nz, a) => {
      let d = 9; for (const wx of P.wx) d = min(d, abs(hypot(x - wx, y - P.wr) - F.arch)); const az = abs(z), deep = F.outer(x, y, z), inside = deep < -0.024 && x < P.fw[0] + 0.1 && (!P.bed || x > P.cabBack - 0.02);
      const rust = max(st(0.16, 0.0, d) * 0.62, st(P.sill + 0.24, P.sill + 0.02, y) * 0.60, st(0.05, 0.0, abs(x - P.back - 0.06)) * 0.3, az < P.hood[2] + 0.05 && x > P.hood[0] ? st(0.10, 0.0, abs(x - P.hood[1])) * 0.34 : 0) + (ny > 0.8 ? 0.10 : 0);
      const dirt = st(P.belt - 0.1, P.sill, y) * 0.75 + (ny > 0.7 ? 0.22 : 0) + st(0.35, 0.0, d) * 0.2, well = hypot(x - (abs(x - P.wx[0]) < abs(x - P.wx[1]) ? P.wx[0] : P.wx[1]), y - P.wr) < F.arch + 0.012 && az < F.side(x, y) - 0.02;
      if (well || y < P.sill + 0.015) return [g3(0.10 * a), 0.35, 1, 3]; // underside: tar, not paint
      if (deep < -0.007 && y > P.belt + 0.02 && !inside) return [SEAL, 0, 0.2, 2]; // the cut edge round a window
      if (inside) return [y > P.belt + 0.02 ? g3((y > P.roof - 0.13 ? 0.50 : 0.055) * a) : y > P.belt - 0.13 ? g3(0.05 * a) : y < P.floor + 0.05 ? [0.075 * a, 0.072 * a, 0.068 * a] : [0.13 * a, 0.125 * a, 0.118 * a], 0, 0.25, 2]; // headlining, carpet, door cards
      return [g3(0.35 + 0.65 * a), rust, dirt, 0];
    };
    pour(out.paint, yield* S.nets(f, [X0, P.sill - 0.06, -hw, X1, P.belt + 0.03, hw], h, ao), skin);
    pour(out.paint, yield* S.nets(f, [P.rw[0] - 0.2, P.belt - 0.045, -hw, P.fw[0] + 0.25, P.roof + 0.08, hw], fine ? 0.034 * Q : 0.08, ao), skin);
    // wheel arch lips and window seals hide where the shell was cut
    const T = out.trim, lip = (b, R, w, c, full) => { for (const s of [-1, 1]) for (const wx of P.wx) { const pts = []; const n = fine ? 26 : 12; for (let i = 0; i <= n; i++) { const a = -0.22 + (Math.PI + 0.44) * i / n, x = wx + Math.cos(a) * R, y = P.wr + Math.sin(a) * R; if (y < P.sill + 0.03) continue; pts.push([x, y, s * (F.side(x, y) + 0.001)]); } band(b, F.low, s > 0 ? pts : pts.reverse(), w, 0.010, c); } };
    lip(T, F.arch + 0.012, 0.045, PLASTIC);
    const cabF = (x, y, z) => F.outer(x, y, z), innF = (x, y, z) => -(F.cab(x, y, z) + P.thick + 0.004), lining = (pts) => band(T, innF, pts.map(p => { const N = nrm(F.cab, p[0], p[1], p[2]), k = P.thick + 0.005; return [p[0] - N[0] * k, p[1] - N[1] * k, p[2] - N[2] * k]; }).reverse(), 0.062, 0.006, SEAL, true);
    for (const s of [-1, 1]) for (const [a, b] of F.panes) {
      const e = 0.0, y0 = F.yb, y1 = F.yt, r = 0.035, xa = (y) => F.xAt(a, y), xb = (y) => F.xAt(b, y), loop = [[xa(y0) - r, y0 + e], [xa(y0 + r) - 0.004, y0 + r], [xa(y1 - r) - 0.004, y1 - r], [xa(y1) - r, y1], [xb(y1) + r, y1], [xb(y1 - r) + 0.004, y1 - r], [xb(y0 + r) + 0.004, y0 + r], [xb(y0) + r, y0], [xa(y0) - r, y0]];
      const pts = sideLine(cabF, loop, s, fine ? 0.05 * Q : 0.2); pts.pop(); band(T, cabF, pts, 0.052, 0.006, SEAL, true);
      if (fine === 1) lining(pts); // and the same strip on the inside, where a driver sees it
      const n = fine ? 9 : 2, m = fine ? 5 : 1, G = out.glass, o = G.pos.length / 3; // the pane, just inside the shell, curved like it
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const y = y0 - 0.015 + (y1 - y0 + 0.03) * j / m, x0 = xa(y) + 0.02, x1 = xb(y) - 0.02, x = x0 + (x1 - x0) * i / n, p = cast(F.cab, [x, y, s * 1.3], [0, 0, -s]) || [x, y, s * F.wide(x, y)], N = nrm(F.cab, p[0], p[1], p[2]); put(G, p[0] - N[0] * 0.022, p[1] - N[1] * 0.022, p[2] - N[2] * 0.022, N[0], N[1], N[2], g3(1)); }
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = o + i + j * (n + 1), A = [q, q + 1, q + n + 2, q, q + n + 2, q + n + 1]; if (s > 0) A.reverse(); G.idx.push(...A); }
    }
    yield;
    for (const s of [1, -1]) { // windscreen and rear window
      const mid = (P.fw[0] + P.rw[0]) / 2, y0 = F.yb, y1 = F.yt + 0.01, w = (y) => F.wide(mid, y) - 0.095, G = out.glass, o = G.pos.length / 3, n = fine ? 12 : 3, m = fine ? 6 : 1, xm = (P.fw[1] + P.rw[1]) / 2;
      const hit = (y, z) => cast(F.cab, [s > 0 ? P.fw[0] + 0.5 : P.rw[0] - 0.5, y, z], [-s, 0, 0], 2.2) || [xm, y, z];
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const y = y0 - 0.02 + (y1 - y0 + 0.035) * j / m, z = (w(y) + 0.02) * (2 * i / n - 1), p = hit(y, z), N = nrm(F.cab, p[0], p[1], p[2]); put(G, p[0] - N[0] * 0.022, p[1] - N[1] * 0.022, p[2] - N[2] * 0.022, N[0], N[1], N[2], g3(1)); }
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = o + i + j * (n + 1), A = [q, q + 1, q + n + 2, q, q + n + 2, q + n + 1]; if (s > 0) A.reverse(); G.idx.push(...A); }
      const r = 0.05, loop = [[w(y0) - r, y0], [w(y0 + r), y0 + r], [w(y1 - r), y1 - r], [w(y1) - r, y1], [-w(y1) + r, y1], [-w(y1 - r), y1 - r], [-w(y0 + r), y0 + r], [-w(y0) + r, y0], [w(y0) - r, y0]];
      const pts = steps(loop, fine ? 0.07 * Q : 0.3).map(([z, y]) => cast(cabF, [s > 0 ? P.fw[0] + 0.5 : P.rw[0] - 0.5, y, z], [-s, 0, 0], 2.2)).filter(Boolean); pts.pop(); band(T, cabF, pts, 0.058, 0.006, SEAL, true); if (fine === 1) lining(pts);
    }
    // gaps between panels, handles, mirrors
    const D = P.doors, y0 = P.sill + 0.10, by = P.belt - 0.01;
    if (fine) for (const s of [-1, 1]) {
      const gap = (L, w = 0.008) => band(T, F.outer, sideLine(F.outer, L, s, 0.05), w, 0.0050, DARK);
      gap([[D[0] + 0.05, by], [D[0], by - 0.25], [D[0] - 0.02, y0]]); gap([[D[0] - 0.02, y0], [D[D.length - 1] + 0.05, y0]]);
      for (let i = 1; i < D.length; i++) { const last = i === D.length - 1, xw = P.wx[1] + F.arch + 0.05; if (last && D[i] < xw + 0.1 && !P.bed) gap([[D[i] - 0.05, by], [D[i] - 0.03, by - 0.12], [D[i] + 0.06, P.wr + F.arch - 0.04], [xw + 0.06, P.wr + 0.10], [xw + 0.05, y0]]); else gap([[D[i], by], [D[i], y0]]); }
      if (P.bed) { gap([[-3.50, 1.28], [-3.50, 0.74]]); }
      else { const c = []; for (let i = 0; i <= 14; i++) c.push([-1.62 + Math.cos(i / 14 * 6.283) * 0.075, 0.82 + Math.sin(i / 14 * 6.283) * 0.065]); if (s > 0 && !P.army) gap(c, 0.007); }
      for (let i = 1; i < D.length; i++) { const hx = D[i] + 0.14, hy = P.belt - 0.105, zz = F.side(hx, hy); const hf = (x, y, z) => smin(scap(x, y, z, hx - 0.075, hy, s * (zz + 0.024), hx + 0.075, hy, s * (zz + 0.024), 0.012, 0.012), min(scap(x, y, z, hx - 0.075, hy, s * (zz - 0.01), hx - 0.075, hy, s * (zz + 0.024), 0.012, 0.012), scap(x, y, z, hx + 0.075, hy, s * (zz - 0.01), hx + 0.075, hy, s * (zz + 0.024), 0.012, 0.012)), 0.01); pour(T, yield* S.nets(hf, [hx - 0.1, hy - 0.03, s > 0 ? zz - 0.02 : -zz - 0.05, hx + 0.1, hy + 0.03, s > 0 ? zz + 0.05 : -zz + 0.02], 0.012), () => [PLASTIC, 0, 0, 0]); }
      const rub = []; for (let x = D[0] - 0.06; x > D[D.length - 1] + 0.02; x -= 0.06) rub.push([x, P.mid - 0.02, s * F.side(x, P.mid - 0.02)]); band(T, F.low, s > 0 ? rub : rub.reverse(), 0.05, 0.014, PLASTIC); // rubbing strip
    }
    for (const s of [-1, 1]) { const mx = P.fw[0] - (P.bed ? 0.22 : 0.27), my = P.belt + 0.075, mz = P.cabHalf + (P.bed ? 0.16 : 0.12), sy = P.bed ? 0.12 : 0.062; const mf = (x, y, z) => smin(sbox(x - mx - (abs(z) - mz) * 0.25, y - my, z - s * mz, 0.045 + 0.02 * st(-0.05, 0.08, x - mx), sy, 0.095, 0.035), scap(x, y, z, mx, my - 0.03, s * (P.cabHalf - 0.06), mx, my - 0.02, s * mz, 0.022, 0.018), 0.03); pour(T, yield* S.nets(mf, [mx - 0.1, my - sy - 0.03, s > 0 ? P.cabHalf - 0.07 : -mz - 0.12, mx + 0.13, my + sy + 0.03, s > 0 ? mz + 0.12 : -P.cabHalf + 0.07], fine ? 0.022 * Q : 0.05), (x, y, z, nx) => [nx < -0.9 ? [0.30, 0.32, 0.34] : PLASTIC, 0, 0, nx < -0.9 ? 1 : 0]); }
    // bonnet, boot lid or tailgate
    if (fine) {
      const [hx0, hx1, hz] = P.hood, gapT = (L) => band(T, F.outer, topLine(F.outer, L, 0.06), 0.009, 0.0050, DARK);
      gapT([[hx0 + 0.02, hz], [hx1 - 0.25, hz - 0.015], [hx1 - 0.06, hz - 0.08], [hx1, hz - 0.2], [hx1 + 0.03, 0], [hx1, 0.2 - hz], [hx1 - 0.06, 0.08 - hz], [hx1 - 0.25, 0.015 - hz], [hx0 + 0.02, -hz]]);
      if (P.boot && P.rw[0] > P.back + 0.3) { const [bx, bz] = P.boot; gapT([[bx, bz], [bx, -bz]]); for (const s of [-1, 1]) gapT([[bx, bz * s], [P.back + 0.10, bz * s]]); band(T, F.outer, endLine(F.outer, [[-bz, 0.88], [-bz + 0.03, 0.60], [bz - 0.03, 0.60], [bz, 0.88]], -1, 0.06), 0.009, 0.0050, DARK); }
      else if (!P.bed) band(T, F.outer, endLine(F.outer, [[-0.70, P.belt], [-0.68, 0.56], [0.68, 0.56], [0.70, P.belt]], -1, 0.06), 0.009, 0.0050, DARK);
      else band(T, F.outer, endLine(F.outer, [[-0.80, 1.24], [-0.80, 0.74], [0.80, 0.74], [0.80, 1.24]], -1, 0.06), 0.012, 0.0050, DARK);
    }
    yield;
    // bumpers: a second skin over the nose and tail
    const heavy = P.bed || P.army, fb = P.fb || (P.bed ? [0.50, 0.78] : [0.24, 0.56]), sheet = (off, y0, y1, xs, s) => (x, y, z) => smax(smax(F.low(x, y, z) - off, max(y0 - y, y - y1), 0.03), s > 0 ? xs - x : x - xs, 0.02);
    for (const s of [1, -1]) { const xs = s > 0 ? P.front - 0.50 : P.back + 0.42, bf0 = sheet(heavy ? 0.055 : 0.028, fb[0], fb[1], xs, s), bf = (x, y, z) => { let d = max(bf0(x, y, z), -(F.low(x, y, z) + 0.05)); d = max(d, -(hypot(x - P.wx[s > 0 ? 0 : 1], y - P.wr) - F.arch)); if (s > 0) d = smax(d, -sbox(x - P.front, y - fb[0] - 0.085, z, 0.2, 0.035, 0.42, 0.015), 0.01); return d; };
      pour(T, yield* S.nets(bf, s > 0 ? [xs - 0.05, fb[0] - 0.05, -hw, P.front + 0.12, fb[1] + 0.05, hw] : [P.back - 0.12, fb[0] - 0.05, -hw, xs + 0.05, fb[1] + 0.05, hw], fine ? 0.042 * Q : 0.09), (x, y, z, nx, ny, nz, a) => [P.bed ? g3(0.33 * a) : g3(0.05 * (0.4 + 0.6 * a)), P.bed ? 0.3 : 0, 0.3, P.bed ? 1 : 0]);
      // lamps: glass that follows the wing
      const lz = P.lz ? P.lz[s > 0 ? 0 : 1] : s > 0 ? [0.42, P.bed ? 0.86 : 0.80] : [P.bed ? 0.72 : 0.46, 0.9], ly = P.ly ? P.ly[s > 0 ? 0 : 1] : s > 0 ? (P.bed ? [0.92, 1.08] : [0.63, 0.755]) : (P.bed ? [0.86, 1.16] : [0.66, 0.82]);
      for (const q of [-1, 1]) { const lf = (x, y, z) => { const b = F.low(x, y, z); return smax(max(b - 0.007, -(b + 0.05)), max(ly[0] - y - (abs(z) - lz[0]) * 0.03, y - ly[1], lz[0] - z * q, z * q - lz[1], s > 0 ? P.front - 0.42 - x : x - P.back - 0.34), 0.012); };
        pour(s > 0 ? out.head : out.tail, yield* S.nets(lf, [s > 0 ? P.front - 0.45 : P.back - 0.06, ly[0] - 0.04, q > 0 ? lz[0] - 0.03 : -lz[1] - 0.03, s > 0 ? P.front + 0.06 : P.back + 0.38, ly[1] + 0.03, q > 0 ? lz[1] + 0.03 : -lz[0] + 0.03], fine ? 0.026 * Q : 0.06), (x, y, z, nx, ny, nz, a) => { if (s > 0) { const e = hypot((abs(z) - (lz[0] + 0.12)) / 0.075, (y - (ly[0] + ly[1]) / 2) / 0.055), e2 = hypot((abs(z) - (lz[0] + 0.27)) / 0.06, (y - (ly[0] + ly[1]) / 2) / 0.05); return [abs(z) > lz[1] - 0.09 ? [0.55, 0.20, 0.04] : min(e, e2) < 1 ? g3(0.85 - 0.55 * st(0.75, 1, min(e, e2))) : g3(0.16), 0, 0, 1]; } return [abs(z) < lz[0] + 0.10 && !P.bed ? [0.55, 0.52, 0.48] : y > (ly[0] + ly[1]) / 2 + 0.03 ? [0.45, 0.10, 0.02] : [0.34, 0.012, 0.010], 0, 0, 1]; }); }
    }
    // grille bars, number plates, exhaust, roof bars, wipers' scuttle
    { const bars = P.bed ? 5 : 3, sp = P.bed ? 0.046 : 0.036, gf = (x, y, z) => { let d = 9; for (let i = 0; i < bars; i++) d = min(d, sbox(x - (P.front - 0.055 - 0.17 * (z / P.half) ** 4), y - P.lampY - (i - (bars - 1) / 2) * sp, z, 0.016, 0.009, 0.365, 0.004)); return min(d, sbox(x - P.front + 0.10, y - P.lampY, z, 0.01, P.bed ? 0.12 : 0.06, 0.37, 0.003)); };
      if (fine) pour(T, yield* S.nets(gf, [P.front - 0.13, P.lampY - 0.15, -0.40, P.front, P.lampY + 0.15, 0.40], 0.018), (x) => [x < P.front - 0.085 ? DARK : g3(0.10), 0, 0, 0]);
      for (const s of [1, -1]) { const py = s > 0 ? fb[0] + (P.army ? 0.14 : 0.19) : P.bed || P.army ? 0.98 : 0.70, p = cast(s > 0 ? sheet(heavy ? 0.055 : 0.028, fb[0], fb[1], P.front - 0.5, 1) : F.low, [s * 4.4, py, 0], [-s, 0, 0], 4); if (!p) continue; const o = T.pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(T, p[0] + s * 0.012, py + b * 0.058, a * 0.155 * -s, s, 0, 0, [0.50, 0.50, 0.44], 0, 0.3, 0); T.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
        const o2 = T.pos.length / 3; for (let i = 0; i < 6; i++) { const cx = (i - 2.5) * 0.043; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) put(T, p[0] + s * 0.0135, py - 0.004 + b * 0.028, (cx + a * 0.013) * -s, s, 0, 0, [0.03, 0.035, 0.06]); T.idx.push(o2 + i * 4, o2 + i * 4 + 1, o2 + i * 4 + 2, o2 + i * 4, o2 + i * 4 + 2, o2 + i * 4 + 3); } }
      const ex = (x, y, z) => max(scap(x, y, z, P.back + 0.22, P.sill + 0.045, -0.52, P.back - 0.035, P.sill + 0.045, -0.52, 0.032, 0.032), -scap(x, y, z, P.back, P.sill + 0.045, -0.52, P.back - 0.2, P.sill + 0.045, -0.52, 0.024, 0.024)); if (fine) pour(T, yield* S.nets(ex, [P.back - 0.09, P.sill, -0.57, P.back + 0.27, P.sill + 0.09, -0.47], 0.012), () => [g3(0.22), 0.4, 0.2, 1]);
      if (P.rack) for (const s of [-1, 1]) { const rz = 0.50 * s, rf = (x, y, z) => { let d = scap(x, y, z, 0.05, P.roof + 0.045, rz, -1.75, P.roof + 0.035, rz, 0.014, 0.014); for (const q of [0.05, -0.85, -1.75]) d = smin(d, scap(x, y, z, q, P.roof + 0.045, rz, q, P.roof - 0.02, rz, 0.014, 0.02), 0.02); return d; }; pour(T, yield* S.nets(rf, [-1.8, P.roof - 0.02, rz - 0.04, 0.1, P.roof + 0.08, rz + 0.04], fine ? 0.017 * Q : 0.05), () => [PLASTIC, 0, 0, 0]); }
    }
    yield;
    // the posts beside the screen are lined, so they look whole from the driver's seat
    { const at = (y, q) => { const t = (y - P.belt) / F.H, z = F.wide(P.fw[0] + (P.fw[1] - P.fw[0]) * t, y) - 0.088, k = z / P.cabHalf; return [P.fw[0] + (P.fw[1] - P.fw[0]) * t - k * k * 0.10 - 0.088, y, z * q]; };
      for (const q of [-1, 1]) { const a = at(P.belt - 0.02, q), m = at(P.belt + F.H * 0.5, q), c = at(P.roof - 0.055, q), pf = (x, y, z) => smin(scap(x, y, z, a[0], a[1], a[2], m[0], m[1], m[2], 0.044, 0.038), scap(x, y, z, m[0], m[1], m[2], c[0], c[1], c[2], 0.038, 0.040), 0.03);
        pour(T, yield* S.nets(pf, [c[0] - 0.07, P.belt - 0.08, min(a[2], c[2]) - 0.07, a[0] + 0.07, P.roof, max(a[2], c[2]) + 0.07], fine ? 0.026 * Q : 0.07), (x, y, z, nx, ny, nz, ao) => [g3(0.05 * ao), 0, 0.1, 0]); } }
    // inside: dashboard, seats, the ribs of a pickup's bed
    const zd = P.cabHalf - 0.08, dash = (x, y, z) => { let d = sbox(x - (P.fw[0] - 0.36), y - (P.belt - 0.085), z, 0.20 - 0.02 * abs(z), 0.10, zd, 0.05); d = smin(d, sbox(x - (P.fw[0] - 0.40), y - (P.belt - 0.30), z, 0.13, 0.20, 0.13, 0.03), 0.05); return smin(d, sbox(x - (P.fw[0] - 0.44), y - (P.belt + 0.015), z + 0.40, 0.08, 0.035, 0.17, 0.03), 0.04); };
    pour(T, yield* S.nets(dash, [P.fw[0] - 0.64, P.floor, -zd - 0.03, P.fw[0] - 0.08, P.belt + 0.09, zd + 0.03], fine ? 0.045 * Q : 0.10), (x, y, z, nx, ny, nz, a) => [g3(0.045 * a), 0, 0.25, 0]);
    const seatC = P.bed ? [0.16, 0.13, 0.10] : [0.12, 0.125, 0.135], sy = P.seatY, seat = (cx, cz, w) => (x, y, z) => { const X = x - cx, Yy = y - sy, W = z - cz, puff = 0.012 * Math.cos(W * 38) * st(0.0, 0.05, w - abs(W)); const lean = X + 0.25 + (Yy - 0.1) * 0.24; let d = sbox(X - 0.02, Yy - 0.02, W, 0.26, 0.075 + 0.02 * st(0.1, w, abs(W)), w, 0.05); d = smin(d, sbox(lean, Yy - 0.36, W, 0.065 + 0.03 * st(0.1, w, abs(W)), 0.31, w - 0.02, 0.05), 0.05); d = min(d, sbox(lean - 0.01, Yy - 0.74, W, 0.045, 0.075, 0.12, 0.035)); return d - puff * 0.5; };
    for (let i = 0; i < P.seat.length; i++) for (const cz of i || P.bed ? [0] : [0.38, -0.38]) { const w = i || P.bed ? zd - 0.10 : 0.235, sx = P.seat[i], sf0 = seat(sx, cz, w), sf = i ? (x, y, z) => max(sf0(x, y, z), 0.08 - F.wells(x, y, z)) : sf0; pour(T, yield* S.nets(sf, [sx - 0.62, sy - 0.12, cz - w - 0.03, sx + 0.33, sy + 0.86, cz + w + 0.03], fine ? 0.045 * Q : 0.10), (x, y, z, nx, ny, nz, a) => [[seatC[0] * a, seatC[1] * a, seatC[2] * a], 0, 0.35, 2]); }
    if (P.bed) { const bf = (x, y, z) => { let d = 9; const q = ((z + 5) % 0.16) - 0.08; d = sbox(0, y - 0.752, q, 1, 0.018, 0.045, 0.006); return max(d, x - P.bed[0] - 0.03, P.bed[1] + 0.02 - x, abs(z) - P.half + 0.38 * st(0.55, 0.52, abs(x - P.wx[1])) + 0.10); }; if (fine) pour(out.paint, yield* S.nets(bf, [P.bed[1], 0.72, -P.half, P.bed[0], 0.79, P.half], 0.024), (x, y, z, nx, ny, nz, a) => [g3(0.6 * a), 0.5, 0.6, 0]);
      for (const s of [-1, 1]) { band(T, F.outer, topLine(F.outer, s > 0 ? [[P.bed[0] - 0.03, P.half - 0.085], [P.bed[1] - 0.06, P.half - 0.085]] : [[P.bed[1] - 0.06, 0.085 - P.half], [P.bed[0] - 0.03, 0.085 - P.half]], 0.1), 0.09, 0.016, PLASTIC); } }
    return finish(out);
  };
  // typed arrays, with the map laid from the side, the top or the end, in metres
  const finish = (out) => { const R = {}; for (const k in out) { const b = out[k]; if (!b || !b.idx.length) continue; const n = b.pos.length / 3, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const nl = hypot(b.nor[i * 3], b.nor[i * 3 + 1], b.nor[i * 3 + 2]) || 1; for (let q = 0; q < 3; q++) b.nor[i * 3 + q] /= nl; const x = b.pos[i * 3], y = b.pos[i * 3 + 1], z = b.pos[i * 3 + 2], ax = abs(b.nor[i * 3]), ay = abs(b.nor[i * 3 + 1]), az = abs(b.nor[i * 3 + 2]); if (az >= ax && az >= ay) { uv[i * 2] = x; uv[i * 2 + 1] = y; } else if (ay >= ax) { uv[i * 2] = x; uv[i * 2 + 1] = z + 5; } else { uv[i * 2] = z + 9; uv[i * 2 + 1] = y; } } R[k] = { pos: Float32Array.from(b.pos), nor: Float32Array.from(b.nor), color: Float32Array.from(b.col), aBody: Float32Array.from(b.body), uv, idx: n > 65535 ? Uint32Array.from(b.idx) : Uint16Array.from(b.idx) }; } return R; };

  // a wreck: the same shell after it hit something, sagged and rusted. how: 0 front crash, 1 side hit, 2 stood for years, 3 burnt out
  CB.crash = (src, how, P) => {
    const fresh = how > 3; how %= 4; // 4 and 5: the front or the side stove in just now, so no rust yet
    const R = {}, C = [[P.front + 0.1, P.mid + 0.1, 0.35, 0.95, 0.42], [0.1, P.mid + 0.15, -P.half - 0.05, 0.75, 0.30], [P.back - 0.1, P.belt, 0.5, 0.5, 0.14], [0, P.roof + 0.1, 0, 0.9, 0.16]][how], O = [(P.front + P.back) / 2, P.mid, 0];
    const amt = [0.030, 0.026, 0.014, 0.024][how], bend = (p) => { const d = hypot(p[0] - C[0], (p[1] - C[1]) * 1.1, p[2] - C[2]), k = st(C[3], 0, d) * C[4]; let ux = O[0] - C[0], uy = O[1] - C[1], uz = O[2] - C[2]; if (how === 3) { ux = 0; uz = 0; uy = -1; } const l = hypot(ux, uy, uz); const cr = noise(p[0] * 7, p[1] * 7, p[2] * 7 + how * 9), big = noise(p[0] * 2.1 + how * 5, p[1] * 2.1, p[2] * 2.1), a = amt * (0.35 + 2.2 * k / C[4]); return [p[0] + ux / l * k + cr * a, p[1] + uy / l * k + (noise(p[2] * 6, p[0] * 6, 4 + how)) * a + (how === 0 ? k * 0.22 : 0), p[2] + uz / l * k + big * a]; };
    for (const k in src) {
      const s = src[k], pos = new Float32Array(s.pos), nor = new Float32Array(s.nor), color = new Float32Array(s.color), body = new Float32Array(s.aBody), n = pos.length / 3, e = 0.02;
      for (let i = 0; i < n; i++) {
        const j = i * 3, p = [pos[j], pos[j + 1], pos[j + 2]], N = [nor[j], nor[j + 1], nor[j + 2]], q = bend(p), t = abs(N[1]) < 0.9 ? [N[2], 0, -N[0]] : [0, -N[2], N[1]], tl = hypot(t[0], t[1], t[2]) || 1; t[0] /= tl; t[1] /= tl; t[2] /= tl;
        const u = [N[1] * t[2] - N[2] * t[1], N[2] * t[0] - N[0] * t[2], N[0] * t[1] - N[1] * t[0]], a = bend([p[0] + t[0] * e, p[1] + t[1] * e, p[2] + t[2] * e]), b = bend([p[0] + u[0] * e, p[1] + u[1] * e, p[2] + u[2] * e]);
        const A = [a[0] - q[0], a[1] - q[1], a[2] - q[2]], B = [b[0] - q[0], b[1] - q[1], b[2] - q[2]]; let nx = A[1] * B[2] - A[2] * B[1], ny = A[2] * B[0] - A[0] * B[2], nz = A[0] * B[1] - A[1] * B[0]; if (nx * N[0] + ny * N[1] + nz * N[2] < 0) { nx = -nx; ny = -ny; nz = -nz; } const l = hypot(nx, ny, nz) || 1;
        pos[j] = q[0]; pos[j + 1] = q[1]; pos[j + 2] = q[2]; nor[j] = nx / l; nor[j + 1] = ny / l; nor[j + 2] = nz / l;
        if (k === 'paint' && body[j + 2] < 1) { const near = st(C[3] * 1.1, 0.1, hypot(q[0] - C[0], q[1] - C[1], q[2] - C[2])); if (fresh) { body[j + 1] = min(1, body[j + 1] + near * 0.4); continue; } body[j] = min(1, body[j] * 1.1 + 0.24 + (how === 2 ? 0.12 : near * 0.3)); body[j + 1] = min(1, body[j + 1] + 0.3); }
        if (how === 3) { if (k === 'paint') { if (body[j + 2] < 1) body[j + 2] = 4; } else if (k === 'trim') { const v = 0.02 + 0.03 * (cr3(p) + 1); color[j] = v * 1.3; color[j + 1] = v; color[j + 2] = v * 0.85; body[j + 2] = 0; } }
      }
      // glass: some panes gone, the rest crazed or in splinters round the frame
      let idx = s.idx; if (k === 'glass') { const keep = []; for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, x = s.pos[a], y = s.pos[a + 1], z = s.pos[a + 2], pane = noise(Math.round(x * 1.1) * 3.7 + how * 7, Math.round(z * 1.3) * 5.1, 2.5), hole = noise(x * 3.1 + how, y * 3.3, z * 3.1); if (how === 3 || pane > 0.25) { continue; } if (pane > -0.1 && hole > -0.05) continue; keep.push(idx[i], idx[i + 1], idx[i + 2]); } idx = idx.constructor.from(keep); }
      R[k] = { pos, nor, color, aBody: body, uv: s.uv, idx };
    }
    return R;
  };
  const cr3 = (p) => noise(p[0] * 9, p[1] * 9, p[2] * 9);

  // a wheel, its outer face to +z: a tyre with tread and lettering ridge, and a pressed or cast rim over a brake disc
  const WHEELS = { saloon: [0.36, 0.205, 0], hatch: [0.36, 0.205, 1], estate: [0.36, 0.205, 1], pickup: [0.44, 0.27, 2], truck4: [0.50, 0.32, 2], atv: [0.32, 0.24, 2] };
  CB.wheel = (name, burnt = false, flat = false) => {
    const key = 'wheel' + name + burnt + flat; let g = GEO.get(key); if (g) return g;
    const [R, W, style] = WHEELS[name], b = bag(), hw = W / 2, rim = name === 'atv' ? R * 0.50 : R * 0.655, N = 44, BL = [0.030, 0.029, 0.028], ST = burnt ? [0.20, 0.10, 0.05] : style === 2 ? [0.30, 0.30, 0.31] : [0.46, 0.47, 0.49], chrome = burnt ? 0 : 1;
    if (!burnt) { // the tyre's outline, turned round the axle; the tread steps in and out between blocks
      const L = [[rim - 0.01, -hw * 0.80], [rim + 0.015, -hw * 0.92], [(rim + R) / 2, -hw * 1.04], [R - 0.035, -hw * 0.98], [R - 0.008, -hw * 0.80], [R, -hw * 0.62], [R, -hw * 0.24], [R - 0.009, -hw * 0.20], [R - 0.009, -hw * 0.10], [R, -hw * 0.06], [R, hw * 0.06], [R - 0.009, hw * 0.10], [R - 0.009, hw * 0.20], [R, hw * 0.24], [R, hw * 0.62], [R - 0.008, hw * 0.80], [R - 0.035, hw * 0.98], [(rim + R) / 2 + 0.012, hw * 1.04], [(rim + R) / 2 - 0.012, hw * 1.02], [rim + 0.015, hw * 0.92], [rim - 0.01, hw * 0.80]], m = L.length, o = 0;
      for (let i = 0; i <= N * 2; i++) { const a = i / (N * 2) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        for (let j = 0; j < m; j++) { const q0 = L[max(0, j - 1)], q1 = L[min(m - 1, j + 1)], nl = hypot(q1[0] - q0[0], q1[1] - q0[1]), nr = (q1[1] - q0[1]) / nl, nz = -(q1[0] - q0[0]) / nl, blk = j >= 4 && j <= 15 && j !== 7 && j !== 8 && j !== 11 && j !== 12 && ((i + (j > 9 ? 1 : 0)) & 1) ? (style === 2 ? 0.012 : 0.005) : 0; let r = L[j][0] - blk, x = ca * r, y = sa * r, z = L[j][1];
          if (flat && y < -R * 0.62) { const k = -R * 0.62 - y; z *= 1 + k * 2.2; y = -R * 0.62 - k * 0.45; } put(b, x, y, z, ca * nr, sa * nr, nz, blk ? [0.016, 0.016, 0.016] : BL, 0, blk ? 0.2 : 0.5, 0); }
        if (i) for (let j = 0; j < m - 1; j++) { const p = (i - 1) * m + j, q = i * m + j; b.idx.push(p, q, q + 1, p, q + 1, p + 1); } }
    }
    const zf = hw * 0.62, spokes = 5, f = (x, y, z) => {
      const r = hypot(x, y); let d = max(abs(r - rim + 0.004) - 0.010, abs(z) - hw * 0.86); d = min(d, max(abs(r - rim - 0.006) - 0.010, abs(abs(z) - hw * 0.86) - 0.007)); // the barrel and its lips
      const dish = zf - 0.030 * st(rim, 0, r) + (style === 2 ? -0.045 * st(rim * 0.95, rim * 0.5, r) : 0);
      if (style === 2) { let p = max(abs(z - dish) - 0.0115, r - rim); const a = Math.atan2(y, x), n = 8, q = ((a / (Math.PI * 2) * n + n + 0.5) % 1 - 0.5) / n * Math.PI * 2; p = smax(p, -(hypot(r * Math.cos(q) - rim * 0.74, r * Math.sin(q)) - rim * 0.115), 0.008); d = smin(d, p, 0.012); d = smin(d, max(r - rim * 0.27, abs(z - dish - 0.018) - 0.028), 0.012); }
      else { const a = Math.atan2(y, x), q = ((a / (Math.PI * 2) * spokes + spokes + 0.5) % 1 - 0.5) / spokes * Math.PI * 2, u = r * Math.cos(q), v = r * Math.sin(q); let p = style ? min(abs(v - 0.020 - u * 0.10), abs(v + 0.020 + u * 0.10)) - 0.013 : abs(v) - 0.030 + 0.012 * st(rim * 0.2, rim * 0.6, u); p = max(p, abs(z - dish) - 0.013, r - rim); d = smin(d, p, 0.018); d = smin(d, max(r - rim * 0.28, abs(z - dish) - 0.020), 0.015); }
      for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * 6.2832; d = min(d, max(hypot(x - Math.cos(a) * rim * 0.19, y - Math.sin(a) * rim * 0.19) - 0.011, abs(z - dish - (style === 2 ? 0.050 : 0.018)) - 0.012)); }
      return min(d, max(r - rim * 0.82, abs(z + 0.02) - 0.010), max(r - rim * 0.4, abs(z) - hw * 0.5)); };
    pour(b, S.run(S.nets(f, [-rim - 0.03, -rim - 0.03, -hw, rim + 0.03, rim + 0.03, hw], style === 2 ? 0.0145 : 0.0135, { ao: [0.01, 0.03, 0.06] })), (x, y, z, nx, ny, nz, a) => { const r = hypot(x, y), disc = z < 0.01 && r < rim * 0.86; return [disc ? g3(0.10 * a) : [ST[0] * (0.2 + 0.8 * a), ST[1] * (0.2 + 0.8 * a), ST[2] * (0.2 + 0.8 * a)], burnt ? 0.9 : disc ? 0.55 : style === 2 ? 0.30 : 0.06, 0.25 + 0.4 * (1 - a), burnt ? 0 : disc ? 0 : chrome]; });
    g = wrap(finish({ w: b }).w); GEO.set(key, g); return g;
  };
  // the four-wheeled bike: mudguards, tank and nose in one moulding, a padded saddle, racks
  CB.quad = () => {
    let g = GEO.get('quad'); if (g) return g; const paint = bag(), trim = bag();
    const f = (x, y, z) => { const az = abs(z); let d = smin(S.ell(x - 0.16, y - 0.86, z, 0.40, 0.17, 0.19), S.ell(x - 0.62, y - 0.86, z, 0.36, 0.13, 0.24), 0.14); d = smin(d, sbox(x + 0.45, y - 0.80, z, 0.44, 0.045, 0.27, 0.04), 0.10);
      for (const wx of [0.72, -0.72]) { const r = hypot(x - wx, y - 0.34), a = Math.atan2(y - 0.34, (x - wx) * (wx > 0 ? 1 : -1)); d = smin(d, max(abs(r - 0.455 - 0.05 * st(0.5, 0.72, az)) - 0.021, 0.18 - az, az - 0.74, 0.42 - a, a - 2.75), 0.03); }
      return d; };
    pour(paint, S.run(S.nets(f, [-1.25, 0.40, -0.8, 1.25, 1.10, 0.8], 0.024, { ao: [0.02, 0.06, 0.15] })), (x, y, z, nx, ny, nz, a) => ny < -0.35 ? [g3(0.10 * a), 0, 1, 3] : [g3(0.35 + 0.65 * a), 0.10, st(0.95, 0.6, y) * 0.8 + 0.1, 0]);
    const t = (x, y, z) => { const az = abs(z); let d = smin(sbox(x + 0.30, y - 0.945, z, 0.42, 0.07 + 0.02 * Math.cos(x * 5), 0.17, 0.06), S.ell(x + 0.62, y - 0.99, z, 0.16, 0.07, 0.15), 0.06); // saddle
      d = min(d, sbox(x, y - 0.50, z, 0.24, 0.15, 0.14, 0.04), max(hypot(x - 0.02, y - 0.50) - 0.13, az - 0.23)); for (let i = 0; i < 4; i++) d = min(d, sbox(x + 0.02, y - 0.60 - i * 0.032, z, 0.15, 0.007, 0.13, 0.005)); // engine
      d = min(d, scap(x, y, z, -0.9, 0.40, 0, 0.85, 0.40, 0, 0.035, 0.035), scap(x, y, az, 0.70, 0.36, 0.10, 0.70, 0.33, 0.44, 0.022, 0.022), scap(x, y, az, 0.70, 0.36, 0.42, 0.60, 0.76, 0.20, 0.028, 0.024)); d = min(d, scap(x, y, z, -0.72, 0.34, -0.45, -0.72, 0.34, 0.45, 0.032, 0.032), scap(x, y, az, -0.72, 0.36, 0.30, -0.55, 0.76, 0.18, 0.028, 0.024));
      d = min(d, scap(x, y, z, -0.35, 0.52, -0.27, -0.98, 0.62, -0.27, 0.030, 0.052), scap(x, y, az, -0.36, 0.32, 0.34, 0.36, 0.32, 0.34, 0.035, 0.035), scap(x, y, az, 1.10, 0.44, 0.0, 1.10, 0.44, 0.34, 0.018, 0.018), scap(x, y, az, 1.10, 0.44, 0.34, 1.12, 0.84, 0.30, 0.018, 0.018), scap(x, y, az, 1.12, 0.84, 0.30, 1.12, 0.84, 0.0, 0.018, 0.018));
      for (const [cx, w] of [[0.80, 0.22], [-0.86, 0.26]]) { d = min(d, scap(x, y, az, cx - w, 1.03, 0.36, cx + w, 1.03, 0.36, 0.014, 0.014), scap(x, y, az, cx - w, 1.03, 0.0, cx - w, 1.03, 0.36, 0.014, 0.014), scap(x, y, az, cx + w, 1.03, 0.0, cx + w, 1.03, 0.36, 0.014, 0.014), scap(x, y, az, cx, 0.86, 0.22, cx, 1.03, 0.22, 0.014, 0.014)); for (const q of [0.10, 0.24]) d = min(d, scap(x, y, az, cx - w, 1.03, q, cx + w, 1.03, q, 0.012, 0.012)); }
      return min(d, scap(x, y, z, 0.42, 0.90, 0, 0.32, 1.08, 0, 0.026, 0.022)); };
    pour(trim, S.run(S.nets(t, [-1.2, 0.26, -0.5, 1.2, 1.12, 0.5], 0.0155, { ao: [0.015, 0.04, 0.1] })), (x, y, z, nx, ny, nz, a) => x < 0.15 && x > -0.82 && y > 0.86 && abs(z) < 0.2 ? [g3(0.030 * a), 0, 0.3, 2] : y < 0.70 && abs(z) < 0.24 && abs(x) < 0.3 ? [g3(0.24 * a), 0.25, 0.4, 1] : z < -0.2 && x < -0.3 && y > 0.45 && y < 0.7 ? [g3(0.30 * a), 0.4, 0.2, 1] : [g3(0.035 * a), 0.15, 0.4, 0]);
    const R = finish({ paint, trim }); g = { paint: wrap(R.paint), trim: wrap(R.trim) }; GEO.set('quad', g); return g;
  };

  // ---- finished shapes, kept: name + fine or far + how it was wrecked
  CB.raw = (name, fine = 1) => { const k = name + fine; let r = RAW.get(k); if (!r) RAW.set(k, (r = S.run(CB.sculpt(name, fine)))); return r; };
  CB.give = (name, fine, r) => { if (!RAW.has(name + fine)) RAW.set(name + fine, r); };
  CB.has = (name, fine = 1) => RAW.has(name + fine);
  CB.geos = (name, fine = 1, how = -1) => {
    const key = name + fine + ':' + how; let g = GEO.get(key); if (g) return g; let r = CB.raw(name, fine); if (how >= 0) r = CB.crash(r, how, MODELS[name]); g = {};
    for (const k in r) if (r[k].idx.length) g[k] = wrap(r[k]);
    GEO.set(key, g); return g;
  };
  // The driver's door as a part of its own, for getting in and out: the finished shell is cut along the door's outline, and
  // the cut is lined so you never look inside the sheet metal. Used only while the door moves; shut, the whole shell is back.
  const SPLIT = new Map();
  CB.doorway = (P) => { const F = shape(P), D = P.doors, y0 = max(P.sill + 0.10, P.floor + 0.025), by = P.belt - 0.01, top = F.yt + 0.028, w = P.win[0]; return { pts: [[D[1], y0], [D[0] - 0.02, y0], [D[0], by - 0.25], [D[0] + 0.05, by], [F.xAt(w, F.yt) + 0.04, top], [D[1], top]], hinge: [D[0] + 0.01, 0, -(F.side(D[0], P.mid) - 0.03)] }; };
  CB.split = (name, how = -1) => {
    const key = name + ':' + how; let R = SPLIT.get(key); if (R) return R; const P = MODELS[name], F = shape(P), { pts, hinge } = CB.doorway(P); let r = CB.raw(name, 1); if (how >= 0) r = CB.crash(r, how, P); R = { rest: {}, door: {}, hinge };
    const E = pts.map((a, i) => { const b = pts[(i + 1) % pts.length], l = hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, a[0], a[1]]; }), S14 = 14, mx = P.fw[0] - (P.bed ? 0.22 : 0.27);
    for (const k of ['paint', 'trim', 'glass']) {
      const q = r[k], N = [q.pos, q.nor, q.uv, q.color, q.aBody], W = [3, 3, 2, 3, 3], out = [[], []], used = [[], []];
      const vert = (i) => { const v = new Float32Array(S14); let o = 0; for (let a = 0; a < 5; a++) for (let c = 0; c < W[a]; c++) v[o++] = N[a][i * W[a] + c]; return v; };
      const whole = [new Map(), new Map()], push = (d, v) => { out[d].push(v); return out[d].length - 1; }, tri = (d, i, j, l) => { for (const x of [i, j, l]) { let g = whole[d].get(x); if (g == null) whole[d].set(x, (g = push(d, vert(x)))); used[d].push(g); } }, fan = (d, L) => { if (L.length < 3) return; const b = L.map(v => push(d, v)); for (let i = 1; i + 1 < b.length; i++) used[d].push(b[0], b[i], b[i + 1]); };
      for (let t = 0; t < q.idx.length; t += 3) {
        const i = q.idx[t], j = q.idx[t + 1], l = q.idx[t + 2], cx = (q.pos[i * 3] + q.pos[j * 3] + q.pos[l * 3]) / 3, cy = (q.pos[i * 3 + 1] + q.pos[j * 3 + 1] + q.pos[l * 3 + 1]) / 3, cz = (q.pos[i * 3 + 2] + q.pos[j * 3 + 2] + q.pos[l * 3 + 2]) / 3;
        if (cz > -0.45 || cx < pts[0][0] - 0.1 || cx > pts[3][0] + 0.15 || cy < pts[0][1] - 0.1 || (k === 'trim' && Math.abs(q.aBody[i * 3 + 1] - 0.1) < 1e-3)) { tri(0, i, j, l); continue; }
        if (k === 'trim' && cz < -(P.cabHalf - 0.07) && abs(cx - mx) < 0.15 && cy > P.belt + 0.005 && cy < P.belt + 0.30) { tri(1, i, j, l); continue; } // the mirror goes with it
        if (F.outer(cx, cy, cz) < (k === 'paint' ? -0.155 : -0.10)) { tri(0, i, j, l); continue; }
        let inn = [i, j, l], all = true, none = false; const d = E.map(e => inn.map(v => (q.pos[v * 3] - e[2]) * e[0] + (q.pos[v * 3 + 1] - e[3]) * e[1])); for (const w of d) { if (w[0] < 0 || w[1] < 0 || w[2] < 0) all = false; if (w[0] <= 0 && w[1] <= 0 && w[2] <= 0) none = true; }
        if (all) { tri(1, i, j, l); continue; } if (none) { tri(0, i, j, l); continue; }
        inn = inn.map(vert); for (const e of E) { const a = [], b = []; for (let n = 0; n < inn.length; n++) { const u = inn[n], v = inn[(n + 1) % inn.length], du = (u[0] - e[2]) * e[0] + (u[1] - e[3]) * e[1], dv = (v[0] - e[2]) * e[0] + (v[1] - e[3]) * e[1]; (du >= 0 ? a : b).push(u); if (du >= 0 !== dv >= 0) { const f = du / (du - dv), m = new Float32Array(S14); for (let c = 0; c < S14; c++) m[c] = u[c] + (v[c] - u[c]) * f; a.push(m); b.push(m); } } fan(0, b); inn = a; if (inn.length < 3) break; } fan(1, inn);
      }
      for (const d of [0, 1]) { const n = out[d].length, g = { pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), color: new Float32Array(n * 3), aBody: new Float32Array(n * 3), idx: n > 65535 ? new Uint32Array(used[d]) : new Uint16Array(used[d]) }, A = [g.pos, g.nor, g.uv, g.color, g.aBody]; for (let v = 0; v < n; v++) { let o = 0; for (let a = 0; a < 5; a++) for (let c = 0; c < W[a]; c++) A[a][v * W[a] + c] = out[d][v][o++]; } if (g.idx.length) (d ? R.door : R.rest)[k] = wrap(g); }
    }
    // the lining of the cut: from the outer skin to the inner one, all the way round, seen from both sides
    const b = bag(), L = []; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length], n = max(1, Math.ceil(hypot(q[0] - p[0], q[1] - p[1]) / 0.035)); for (let j = 0; j < n; j++) L.push([p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]); }
    const C = L.map(([x, y]) => { const o = cast(F.body, [x, y, -1.3], [0, 0, 1]); if (!o) return null; let z = o[2] + 0.006, n = 0; while (n++ < 60 && F.body(x, y, z) < 0) z += 0.004; return [x, y, o[2] + 0.001, min(z, o[2] + 0.20)]; });
    for (let i = 0; i < C.length; i++) { const p = C[i], q = C[(i + 1) % C.length]; if (!p || !q) continue; const l = hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; for (const s of [1, -1]) { const o = b.pos.length / 3; put(b, p[0], p[1], p[2], nx * s, ny * s, 0, DARK); put(b, q[0], q[1], q[2], nx * s, ny * s, 0, DARK); put(b, q[0], q[1], q[3], nx * s, ny * s, 0, DARK); put(b, p[0], p[1], p[3], nx * s, ny * s, 0, DARK); if (s > 0) b.idx.push(o, o + 2, o + 1, o, o + 3, o + 2); else b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } }
    R.lining = b.idx.length ? wrap(finish({ w: b }).w) : null; SPLIT.set(key, R); return R;
  };
  CB.jobs = () => { const J = []; for (const n of ['saloon', 'hatch', 'estate', 'pickup']) J.push([n, 1], [n, 0.5]); J.push(['truck4', 1]); for (const n in MODELS) J.push([n, 0]); return J; };
  // the same shape with its corners gathered into cells of `cell` metres: for cars far off, and for what casts a shadow
  CB.coarse = (g, cell) => {
    const A = g.attributes, P = A.position.array, N = A.normal.array, ix = g.index ? g.index.array : null, nI = ix ? ix.length : A.position.count, at = new Map(), to = new Int32Array(A.position.count).fill(-1), keep = [], sum = [], idx = [];
    const cl = (i) => { if (to[i] >= 0) return to[i]; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), f = ay > ax && ay > az ? (ny > 0 ? 1 : 2) : az > ax ? (nz > 0 ? 3 : 4) : nx > 0 ? 5 : 6, k = Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell) + ',' + f; let c = at.get(k); if (c == null) { c = keep.length; at.set(k, c); keep.push(i); sum.push([0, 0, 0, 0]); } const q = sum[c]; q[0] += x; q[1] += y; q[2] += z; q[3]++; return (to[i] = c); };
    const seen = new Set(); for (let i = 0; i < nI; i += 3) { const a = cl(ix ? ix[i] : i), b = cl(ix ? ix[i + 1] : i + 1), c = cl(ix ? ix[i + 2] : i + 2); if (a === b || b === c || a === c) continue; const m = Math.min(a, b, c), k = m === a ? a + ',' + b + ',' + c : m === b ? b + ',' + c + ',' + a : c + ',' + a + ',' + b; if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c); }
    const out = new Z.S.BufferGeometry(); for (const n in A) { const a = A[n], w = new Float32Array(keep.length * a.itemSize); keep.forEach((i, j) => { for (let c = 0; c < a.itemSize; c++) w[j * a.itemSize + c] = n === 'position' ? sum[j][c] / sum[j][3] : a.array[i * a.itemSize + c]; }); out.setAttribute(n, new Z.S.BufferAttribute(w, a.itemSize)); }
    out.setIndex(new Z.S.BufferAttribute(keep.length > 65000 ? new Uint32Array(idx) : new Uint16Array(idx), 1)); out.computeBoundingSphere(); out.userData = Object.assign({}, g.userData, { shared: true }); return out;
  };
  let made = 0; const LITE = new Map(), lite = (g, cell) => { let m = LITE.get(g); if (!m) LITE.set(g, (m = {})); return m[cell] || (made++, m[cell] = CB.coarse(g, cell)); };
  // How much of a car is drawn, by how far off it is: 0 all of it, 1 the plain shell (from 20 m), 2 a rough one (from 46 m).
  // Its shadow always comes from the rough one: nobody can count the spokes in a shadow.
  CB.live = new Set(); let tick = 0;
  const NEAR = [20, 23], MID = [46, 52];
  CB.level = (d, was) => d > (was >= 2 ? MID[0] : MID[1]) ? 2 : d > (was >= 1 ? NEAR[0] : NEAR[1]) ? 1 : 0;
  CB.show = (g, lv) => {
    const w = g.userData.wreck, G = CB.geos(w.model, lv ? 0 : w.fine || 0.5, w.how), kids = w.root ? w.root.children : g.children;
    for (const c of kids) {
      const k = c.userData.part; if (k && G[k]) { c.geometry = lv > 1 ? lite(G[k], 0.115) : G[k]; }
      else if (c.userData.wheel && c.geometry) { const full = c.userData.full || (c.userData.full = c.geometry); c.geometry = lv ? lite(full, lv > 1 ? 0.10 : 0.045) : full; }
    }
  };
  const CASTS = new Map(), casters = (g) => { // one stand-in for the whole car that only casts: made once, when the car is first near
    const w = g.userData.wreck, P = w.root || g; if (g.userData.cast === w.how) return; g.userData.cast = w.how; for (const c of P.children.slice()) if (c.userData.caster) P.remove(c);
    const G = CB.geos(w.model, 0, w.how), list = [], key = [w.model, w.how]; let mat = null;
    for (const c of P.children) { const k = c.userData.part, wh = c.userData.wheel; if (!(k ? c.castShadow || c.userData.didCast : wh)) continue; c.castShadow = false; c.userData.didCast = true; if (k && k !== 'paint' && k !== 'trim') continue; if (k === 'trim') mat = c.material; list.push([k ? lite(G[k], 0.115) : lite(c.userData.full || (c.userData.full = c.geometry), 0.10), c]); key.push(k || [c.position.x, c.position.y, c.position.z].map(q => q.toFixed(2)).join('/')); }
    if (!list.length) return; const id = key.join(); let geo = CASTS.get(id); if (!geo) { geo = Z.Geo.merge(list.map(([q, c]) => { c.updateMatrix(); const n = q.clone(); n.applyMatrix4(c.matrix); return n; })); if (!geo) return; geo.computeBoundingSphere(); geo.userData = { shared: true, painted: true }; CASTS.set(id, geo); }
    for (const on of ['near', 'far']) { const m = new Z.S.Mesh(geo, mat || list[0][1].material); m.castShadow = true; m.receiveShadow = false; m.userData.shadowOnly = on; m.userData.caster = true; m.userData.decor = true; P.add(m); }
  };
  // Past the near ring a parked car is three draws: its paint, its glass, and one lump of everything else (trim, lamps and
  // wheels). What sits inside the cab is too small to see from there.
  const LUMPS = new Map(), lump = (g, lv) => {
    const w = g.userData.wreck, u = g.userData, v = u.veh, on = lv > 0 && !(v && (Math.abs(v.speed || 0) > 0.3 || (Z.Vehicles && Z.Vehicles.active === v)));
    if (u.lumped) { u.lumped.parent && u.lumped.parent.remove(u.lumped); u.lumped = null; g.traverse(o => { o._hid = false; }); }
    if (!on) return; const root = w.root || g, list = [], key = [w.model, w.how, lv]; let mat = null; g.updateMatrixWorld(true); const inv = new Z.M.Matrix4().copy(root.matrixWorld).invert(), m4 = new Z.M.Matrix4();
    g.traverse(o => { if (!o.isMesh || !o.visible || o.userData.shadowOnly || o.isInstancedMesh) return; const m = o.material; if (!m || Array.isArray(m) || m.transparent) return; const k = o.userData.part; if (k === 'paint') return;
      if ((k || o.userData.wheel) && m._body === 8 && o.geometry.attributes.aBody) { mat = m; m4.multiplyMatrices(inv, o.matrixWorld); list.push([o, m4.clone()]); key.push((k || 'w') + m4.elements.map(q => q.toFixed(2)).join('/')); } else if (w.root && !k && o.parent !== g) o._hid = true; });
    if (!mat || list.length < 2) return; const id = key.join(); let geo = LUMPS.get(id); if (!geo) { made++; geo = Z.Geo.merge(list.map(([o, m]) => { const q = (o.userData.wheel ? lite(o.userData.full || o.geometry, lv > 1 ? 0.10 : 0.045) : o.geometry).clone(); q.applyMatrix4(m); return q; })); if (!geo) return; geo.computeBoundingSphere(); geo.userData = { shared: true, painted: true }; LUMPS.set(id, geo); }
    for (const [o] of list) o._hid = true; const L = u.lumped = new Z.S.Mesh(geo, mat); L.castShadow = false; L.receiveShadow = true; L.userData.lump = true; L.userData.decor = true; L.raycast = () => {}; root.add(L);
  };
  CB.lump = lump;
  CB.update = (cam) => {
    const all = tick++ % 6 === 0; made = 0;
    for (const g of CB.live) {
      if (made) { tick = 0; break; } // a new shape took its time: the other cars get their turn next frame
      if (!all && g.userData.lod != null) continue; // a car just built is set right at once
      let top = g; while (top.parent) top = top.parent; if (!top.isScene && top !== Z.World.scene) { g.userData.lost = (g.userData.lost || 0) + 1; if (g.userData.lost > 60) CB.live.delete(g); continue; } g.userData.lost = 0; // (gone with its block: let go of both, or every street you ever walked down stays in memory)
      const u = g.userData, e = g.matrixWorld.elements, d = hypot(e[12] - cam.x, e[14] - cam.z), was = u.far === false ? 0 : u.lod || 0, lv = CB.level(d, was); if (d < 95) casters(g); if (u.lumped && u.veh && Math.abs(u.veh.speed || 0) > 0.3) lump(g, 0); if (lv === was && u.lod != null) continue; // (far = false: someone has just put the full shell back on)
      u.lod = lv; u.far = lv > 0 ? true : undefined; if (u.lumped) lump(g, 0); CB.show(g, lv); if (lv) lump(g, lv);
    }
  };

  // the shells are made in the background from the moment the page loads, so the first streets rarely have to wait for one
  if (typeof Worker === 'function' && typeof importScripts !== 'function' && typeof document !== 'undefined') {
    const jobs = CB.jobs(), next = (w) => { let j; do j = jobs.shift(); while (j && CB.has(j[0], j[1])); if (!j) return w.terminate(); w.postMessage({ car: j[0], fine: j[1] }); };
    for (let i = 0; i < Math.min(2, Math.max(1, ((navigator && navigator.hardwareConcurrency) || 4) - 2)); i++) { let w; try { w = new Worker('/js/body_worker.js'); } catch (e) { break; } w.onmessage = (ev) => { if (ev.data.car) CB.give(ev.data.car, ev.data.fine, ev.data.shape); next(w); }; w.onerror = () => w.terminate(); next(w); }
  }
})();
