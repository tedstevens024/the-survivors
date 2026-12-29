// Round 13: boulders and rubble. Boulders are sculpted once (sculpt.js) as six shapes split along flat planes and worn
// round at the edges, broad at the foot so they sit in the ground. Rubble is what it says: broken slabs with their
// reinforcing bars, or loose bricks on a heap of mortar and dust.
(() => {
  const Z = window.Z, S = Z.Sculpt, R = (Z.Rocks = {});
  const { smax, st, noise } = S, hypot = Math.hypot;
  const LIB = [], KINDS = 6;
  // points of a triangle mesh -> loose triangles, each with the map laid along the plane it faces most, in metres * den
  const loose = (pos, nor, idx, den) => {
    const n = idx.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
    for (let i = 0; i < n; i += 3) {
      let ax = 0, ay = 0, az = 0; for (let k = 0; k < 3; k++) { const j = idx[i + k] * 3; for (let q = 0; q < 3; q++) { P[(i + k) * 3 + q] = pos[j + q]; N[(i + k) * 3 + q] = nor[j + q]; } ax += Math.abs(nor[j]); ay += Math.abs(nor[j + 1]); az += Math.abs(nor[j + 2]); }
      for (let k = 0; k < 3; k++) { const a = (i + k) * 3, b = (i + k) * 2, x = P[a], y = P[a + 1], z = P[a + 2]; if (ay >= ax && ay >= az) { U[b] = x * den; U[b + 1] = z * den; } else if (ax >= az) { U[b] = z * den; U[b + 1] = y * den; } else { U[b] = x * den; U[b + 1] = y * den; } }
    }
    const g = new Z.S.BufferGeometry(), A = (k, a, w) => g.setAttribute(k, new Z.S.BufferAttribute(a, w)); A('position', P, 3); A('normal', N, 3); A('uv', U, 2); return g;
  };
  const shapeOf = (k) => { // one boulder, about a metre and a half across, its foot at y = 0
    const r = Z.rng(9100 + k * 77), PL = []; for (let i = 0; i < 9; i++) { const a = (i + r() * 0.8) / 9 * 6.2832, e = i % 3 === 0 ? 0.55 + r() * 0.5 : r() * 0.75 - 0.12, c = Math.cos(e); PL.push([Math.cos(a) * c, Math.sin(e), Math.sin(a) * c, 0.62 + r() * 0.20]); } PL.push([r() * 0.3 - 0.15, 0.97, r() * 0.3 - 0.15, 0.52 + r() * 0.2]);
    const s = k * 7.3, bed = [r() - 0.5, 1.6, r() - 0.5]; // the grain the rock split along
    return (x, y, z) => {
      const wide = 1 - 0.20 * st(0.45, -0.1, y); let X = x * wide, Y = y - 0.08, W = z * wide, d = -9; for (const p of PL) d = smax(d, X * p[0] + Y * p[1] + W * p[2] - p[3], 0.09);
      const n = noise(x * 2.1 + s, y * 2.1, z * 2.1) * 0.055 + noise(x * 5.3 + s, y * 5.3, z * 5.3) * 0.024, l = (x * bed[0] + y * bed[1] + z * bed[2]) * 3.1 + noise(x * 1.7, y * 1.7 + s, z * 1.7) * 0.7, f = l - Math.floor(l); // ledges
      return (d + n - 0.030 * st(0.80, 0.97, f) * st(0.35, 0.6, noise(x * 1.3 + 9, y * 1.3, z * 1.3 + s) + 0.5) + 0.030 * f) * 0.8;
    };
  };
  R.lib = (k) => LIB[k] || (LIB[k] = S.run(S.nets(shapeOf(k), [-1.05, -0.22, -1.05, 1.05, 0.95, 1.05], 0.105, { slack: 2 })));
  // the same five random numbers as the boulders before round 13, so everything placed after one stays where it was
  R.boulder = (r, s) => {
    const seed = r(), sx = s * (0.85 + r() * 0.52), sy = s * (0.48 + r() * 0.34), sz = s * (0.85 + r() * 0.52), yaw = r() * 6, L = R.lib((seed * 997 | 0) % KINDS), n = L.n, kx = sx * 1.12, ky = sy * 1.30, kz = sz * 1.12, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const j = i * 3; pos[j] = L.pos[j] * kx; pos[j + 1] = L.pos[j + 1] * ky; pos[j + 2] = L.pos[j + 2] * kz; const a = L.nor[j] / kx, b = L.nor[j + 1] / ky, c = L.nor[j + 2] / kz, l = hypot(a, b, c) || 1; nor[j] = a / l; nor[j + 1] = b / l; nor[j + 2] = c / l; }
    const g = loose(pos, nor, L.idx, 0.5), m = new Z.S.Mesh(g, Z.World.M.rock); m.castShadow = true; m.receiveShadow = true; m.rotation.y = yaw;
    // solid as it looks: an oval of three rounds, highest in the middle
    const a = Math.max(sx, sz), b = Math.min(sx, sz) * 0.98, o = a * 1.05 - b, along = sx > sz; m.userData.col = { r: Math.min(sx, sz) * 0.72, h: sy * 1.08, mat: 'stone', more: [-1, 0, 1].map(k => ({ x: along ? k * o : 0, z: along ? 0 : k * o, r: k ? b : b * 1.02, h: sy * (k ? 0.74 : 0.8) })).filter((q, i) => i === 1 || o > 0.05) }; m.userData.cullRadius = Math.max(sx, sy, sz) * 1.35; m.userData.cullDist = 78; return m;
  };

  // ---- rubble
  const bag = () => ({ p: [], n: [], u: [] });
  const face = (b, v, uv) => { const [a, c, d] = v, ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; for (let i = 1; i + 1 < v.length; i++) for (const k of [0, i, i + 1]) { b.p.push(v[k][0], v[k][1], v[k][2]); b.n.push(nx, ny, nz); b.u.push(uv[k][0], uv[k][1]); } };
  const geo = (b) => { const g = new Z.S.BufferGeometry(), A = (k, a, w) => g.setAttribute(k, new Z.S.BufferAttribute(Float32Array.from(a), w)); A('position', b.p, 3); A('normal', b.n, 3); A('uv', b.u, 2); return g; };
  const turn = (yaw, pitch, roll, at) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll); return (x, y, z) => { let X = x * cr - y * sr, Y = x * sr + y * cr, W = z; const Y2 = Y * cp - W * sp; W = Y * sp + W * cp; Y = Y2; return [X * cy + W * sy + at[0], Y + at[1], -X * sy + W * cy + at[2]]; }; };
  // a broken piece of slab: smooth top and bottom, ragged sides that slope
  const chunk = (b, T, R0, th, q, den) => { const n = 6 + (q() * 4 | 0), top = [], bot = [], ex = 0.7 + q() * 0.6; for (let i = 0; i < n; i++) { const a = (i + (q() - 0.5) * 0.7) / n * 6.2832, r0 = R0 * (0.72 + q() * 0.5), r1 = r0 * (0.86 + q() * 0.28); top.push([Math.cos(a) * r0 * ex, th / 2, Math.sin(a) * r0]); bot.push([Math.cos(a) * r1 * ex, -th / 2, Math.sin(a) * r1]); }
    const o = q() * 5, uvt = top.map(v => [v[0] * den + o, v[2] * den]), uvb = bot.map(v => [v[0] * den + o, v[2] * den]), W = (L) => L.map(v => T(v[0], v[1], v[2])), t = W(top), d = W(bot); face(b, t.slice().reverse(), uvt.slice().reverse()); face(b, d, uvb);
    let run = o; for (let i = 0; i < n; i++) { const j = (i + 1) % n, w = hypot(top[j][0] - top[i][0], top[j][2] - top[i][2]) * den, m0 = [(top[i][0] + bot[i][0]) / 2 * 1.05, 0, (top[i][2] + bot[i][2]) / 2 * 1.05], m1 = [(top[j][0] + bot[j][0]) / 2 * 1.05, 0, (top[j][2] + bot[j][2]) / 2 * 1.05], M0 = T(...m0), M1 = T(...m1), h = th / 2 * den; face(b, [t[i], t[j], M1, M0], [[run, h], [run + w, h], [run + w, 0], [run, 0]]); face(b, [M0, M1, d[j], d[i]], [[run, 0], [run + w, 0], [run + w, -h], [run, -h]]); run += w; } };
  // a brick shows one brick of the wall's picture on each face (textures.js: 26 courses of 9 to 2 m)
  const BR = [0.215, 0.065, 0.1025], brick = (b, T, len, q) => { const x = len / 2, y = BR[1] / 2, z = BR[2] / 2, C = [[-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]].map(v => T(v[0], v[1], v[2])), row = q() * 26 | 0, col = q() * 9 | 0, u = (col + 0.5 + (row % 2 ? -0.5 : 0)) / 9, v = (row + 0.5) / 26, a = 0.040 * len / 0.215, c = 0.0135;
    for (const f of [[4, 5, 6, 7], [1, 0, 3, 2], [7, 6, 2, 3], [0, 1, 5, 4], [5, 1, 2, 6], [0, 4, 7, 3]]) face(b, f.map(i => C[i]), [[u - a, v - c], [u + a, v - c], [u + a, v + c], [u - a, v + c]]); };
  const heap = (b, w, h, q, den) => { const N = 11, V = [[0, h, 0]], o = q() * 9, I = []; for (let k = 1; k <= 3; k++) for (let i = 0; i < N; i++) { const a = i / N * 6.2832 + k * 0.3, rr = w * k / 3 * (0.86 + q() * 0.24); V.push([Math.cos(a) * rr, k === 3 ? -0.10 : h * (1 - k / 3) * (0.75 + q() * 0.5), Math.sin(a) * rr]); }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; I.push([0, 1 + j, 1 + i]); for (let k = 0; k < 2; k++) { const p = 1 + k * N, t = p + N; I.push([p + i, p + j, t + j], [p + i, t + j, t + i]); } } for (const t of I) face(b, t.map(i => V[i]), t.map(i => [V[i][0] * den + o, V[i][2] * den])); };
  R.rubble = (r, s, mat, pick) => {
    const M = Z.World.M, seed = r(), sx = s * (0.85 + r() * 0.52), sy = s * (0.48 + r() * 0.34), sz = s * (0.85 + r() * 0.52), yaw = r() * 6; if (pick) mat = pick(r()); const q = Z.rng((seed * 1e6) | 0), b = bag(), dust = bag(), W = Math.max(sx, sz) * 0.95, H = sy * 0.62, bricks = mat === M.brick;
    heap(dust, W, H * 0.8, q, 0.5); // dust and small stuff in the middle
    const spot = (k) => { const a = q() * 6.2832, d = Math.pow(q(), 0.6) * W * k; return [Math.cos(a) * d, Math.max(0, H * 0.8 * (1 - d / W)), Math.sin(a) * d]; };
    if (bricks) for (let i = 0, n = 34 + W * 58 | 0; i < n; i++) { const p = spot(1.12), half = q() < 0.45; p[1] += 0.015 + q() * 0.05; brick(b, turn(q() * 6.28, (q() - 0.5) * 1.5, (q() - 0.5) * 1.3, p), half ? 0.08 + q() * 0.07 : BR[0], q); }
    else { for (let i = 0; i < 6; i++) { const p = spot(0.75), R0 = W * (0.24 + q() * 0.26), th = 0.11 + q() * 0.08; p[1] += 0.03 + i * 0.05 * s; chunk(b, turn(q() * 6.28, (q() - 0.5) * 1.1, (q() - 0.5) * 0.9, p), R0, th, q, 0.33); } for (let i = 0; i < 30; i++) { const p = spot(1.15), R0 = 0.04 + q() * q() * 0.18; p[1] += R0 * 0.3; chunk(b, turn(q() * 6.28, q() - 0.5, q() - 0.5, p), R0, R0 * (0.7 + q() * 0.6), q, 0.33); } }
    const m = new Z.S.Mesh(geo(b), mat); m.castShadow = true; m.receiveShadow = true; m.rotation.y = yaw;
    const more = (g, mt) => { const o = new Z.S.Mesh(g, mt); o.castShadow = true; o.receiveShadow = true; m.add(o); return o; };
    more(geo(dust), M.debris); if (!bricks) for (let i = 0, n = 2 + (q() * 3 | 0); i < n; i++) { const p = spot(0.6), L = 0.35 + q() * 0.5 * s, bar = more(Z.Geo.cylinder(0.008, 0.008, L, 5), M.rust || M.iron); bar.position.set(p[0], p[1] + 0.12 + L * 0.25, p[2]); bar.rotation.set((q() - 0.5) * 1.6, q() * 6, (q() - 0.5) * 1.6); }
    m.userData.col = { r: Math.max(sx, sz) * 0.85, h: sy * 0.92, mat: 'stone' }; m.userData.cullRadius = W * 1.4; m.userData.cullDist = 78; return m;
  };
  // The torn edge of a broken wall: what stands proud of it once the wall itself has gone. cols: [start, width, height]
  // along the wall; th: its thickness; top: the underside of the lintel, if one is left hanging. Local frame: x along the
  // wall, y up, z through it. Returns meshes, all from a random stream of its own.
  R.tornWall = (mat, cols, th, top, seed) => {
    const M = Z.World.M, q = Z.rng(seed), b = bag(), kind = mat === M.brick ? 0 : mat === M.concrete || mat === M.sidewalk ? 1 : 2, out = [], bars = [];
    const lay = (x, y, dx, up) => { // two rows of bricks, some missing, some knocked round
      for (let row = 0; row < 2; row++) for (const s of [-1, 1]) { if (q() < 0.25 + row * 0.35) continue; const loose = q() < 0.35; brick(b, turn(loose ? (q() - 0.5) * 0.9 : (q() - 0.5) * 0.06, loose ? (q() - 0.5) * 0.3 : 0, loose ? (q() - 0.5) * 0.3 : 0, [x + (q() - 0.5) * dx * 0.5, y + up * (0.030 + row * 0.072), s * (th / 2 - 0.045) + (loose ? (q() - 0.5) * 0.05 : 0)]), q() < 0.3 ? 0.11 : BR[0], q); }
    };
    for (const [a, w, h] of cols) {
      const x = a + w / 2;
      if (kind === 0) lay(x, h, w, 1);
      else if (kind === 1) { for (let k = 0; k < 2; k++) chunk(b, turn(q() * 6.28, (q() - 0.5) * 0.8, (q() - 0.5) * 0.8, [x + (q() - 0.5) * w, h - 0.01, (q() - 0.5) * th * 0.6]), 0.06 + q() * 0.07, 0.07 + q() * 0.09, q, 0.5); if (q() < 0.55) bars.push([x, h, (q() - 0.5) * th * 0.4, 0.15 + q() * 0.45]); }
      else { const n = q() < 0.7 ? 1 : 2; for (let k = 0; k < n; k++) { const L = 0.10 + q() * 0.42, W2 = 0.02 + q() * 0.05, T = turn(0, (q() - 0.5) * 0.25, (q() - 0.5) * 0.35, [x + (q() - 0.5) * w * 0.7, h, (k ? -1 : 1) * th * 0.30]), D = 0.011, v = [[-W2, -0.05, -D], [W2, -0.05, -D], [W2, L * (0.5 + q() * 0.4), -D], [-W2 * 0.2, L, -D], [-W2, -0.05, D], [W2, -0.05, D], [W2, L * 0.7, D], [-W2 * 0.2, L, D]].map(c => T(c[0], c[1], c[2])), u = q() * 3; // splintered boards and studs
        for (const f of [[4, 5, 6, 7], [1, 0, 3, 2], [7, 6, 2, 3], [5, 1, 2, 6], [0, 4, 7, 3]]) face(b, f.map(i => v[i]), f.map(i => [u + (i & 1 ? W2 : 0), (i % 4 > 1 ? L : 0)])); } }
      if (top != null && q() < 0.7) { if (kind === 0) lay(x, top, w, -1); else if (kind === 1) { chunk(b, turn(q() * 6.28, (q() - 0.5) * 0.7, (q() - 0.5) * 0.7, [x, top, 0]), 0.05 + q() * 0.07, 0.06 + q() * 0.08, q, 0.5); if (q() < 0.4) bars.push([x, top - 0.30, 0, 0.3]); } }
    }
    const mk = (g, m) => { const o = new Z.S.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; out.push(o); return o; };
    if (b.p.length) mk(geo(b), kind === 0 ? M.brick : kind === 1 ? M.concrete : M.wood);
    for (const [x, y, z, L] of bars) { const o = mk(Z.Geo.cylinder(0.007, 0.007, L, 5), M.rust); o.position.set(x, y + L / 2 - 0.03, z); o.rotation.set((q() - 0.5) * 0.9, 0, (q() - 0.5) * 0.9); }
    return out;
  };
})();
