// Polish 1 (2026-12-26): what stands in the rooms, and what the rooms are finished with.
// Z.Furn.dress(piece) gives a plain piece from buildings.js or interiors.js its real shape: turned legs, drawers with
// handles, cushions that sag, goods on the shelves. The piece keeps its size, its place and its collider, so nothing in a
// saved world moves; only what you see changes. Shapes are made once per kind and variant and shared by every copy.
// Z.Furn.finish(use, seed) picks the walls, floors and ceilings that suit what a building is for.
(() => {
  const Z = window.Z, F = (Z.Furn = { on: true }), PI = Math.PI, clamp = Z.clamp;
  const W = () => Z.World;

  // ---------------------------------------------------------------- materials: a neutral picture, coloured corner by corner
  let mats = null;
  const neutral = (map, nor, o, key) => {
    const w = W(), t = w.T && w.T[map], a = t && w.meanOf ? w.meanOf(t) : [1, 1, 1], k = (v) => (v > 0.02 ? Math.min(3, 1 / v) : 1);
    const m = new THREE.MeshStandardMaterial(Object.assign({ map: t || null, normalMap: (w.T && w.T[nor]) || null, vertexColors: true }, o)); m.color = new Z.M.Color(k(a[0]), k(a[1]), k(a[2])); m.name = key; return m;
  };
  const MT = () => mats || (mats = {
    wood: neutral('veneer', 'veneerN', { roughness: 0.52 }, 'wood'), paint: neutral('enamel', 'enamelN', { roughness: 0.42 }, 'paint'), cloth: neutral('weave', 'weaveN', { roughness: 1 }, 'cloth'),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75, envMapIntensity: 0.9 }), plain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
  });
  F.mats = MT;
  // colours as the light they give back (linear)
  const C = {
    oak: [0.31, 0.205, 0.115], walnut: [0.17, 0.09, 0.045], pine: [0.38, 0.27, 0.155], cherry: [0.24, 0.10, 0.05], grey: [0.30, 0.27, 0.23], cream: [0.55, 0.50, 0.38], sage: [0.27, 0.33, 0.24],
    white: [0.66, 0.65, 0.61], avocado: [0.25, 0.29, 0.10], almond: [0.55, 0.47, 0.32], blue: [0.13, 0.21, 0.30], locker: [0.24, 0.31, 0.33], army: [0.19, 0.22, 0.14], office: [0.40, 0.39, 0.34], black: [0.025, 0.025, 0.028], dark: [0.06, 0.06, 0.065],
    chrome: [0.62, 0.62, 0.61], steel: [0.36, 0.36, 0.36], iron: [0.09, 0.09, 0.09], brass: [0.52, 0.36, 0.13], rust: [0.24, 0.17, 0.08], ivory: [0.60, 0.56, 0.45], tick: [0.52, 0.50, 0.44],
    cRust: [0.23, 0.085, 0.05], cSlate: [0.10, 0.14, 0.19], cOlive: [0.17, 0.17, 0.09], cTan: [0.33, 0.24, 0.15], cWine: [0.17, 0.035, 0.04], cGreen: [0.07, 0.13, 0.09], cGrey: [0.22, 0.21, 0.20], felt: [0.03, 0.16, 0.09], red: [0.36, 0.04, 0.03],
  };
  F.C = C;

  // ---------------------------------------------------------------- shapes: arrays of corners, collected per material
  // Every shape is {p, n, u, i}: positions, normals, texture places in metres, triangles.
  const shapeCache = new Map(), memo = (k, f) => { let s = shapeCache.get(k); if (!s) { s = f(); shapeCache.set(k, s); } return s; };
  // a box with its edges broken: each face pulled in, and the strip between two faces shaded round
  const box = (w, h, d, b = 0.008) => memo('b' + [w, h, d, b].map(v => v.toFixed(4)).join(), () => {
    b = Math.min(b, w * 0.45, h * 0.45, d * 0.45); const X = w / 2, Y = h / 2, D = d / 2, p = [], n = [], u = [], i = [], at = {};
    const face = (ax, s) => { const q = []; const [a1, a2] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1], H = [X, Y, D]; for (const [s1, s2] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0], m = [0, 0, 0]; v[ax] = s * H[ax]; m[ax] = s; v[a1] = s1 * (H[a1] - b); v[a2] = s2 * (H[a2] - b); at[ax + ':' + [Math.sign(v[0]), Math.sign(v[1]), Math.sign(v[2])].join()] = p.length / 3; q.push(p.length / 3); p.push(...v); n.push(...m); u.push(v[a1] + H[a1], v[a2] + H[a2]); }
      const e1 = [0, 0, 0], e2 = [0, 0, 0]; e1[a1] = 1; e2[a2] = 1; const cr = e1[1] * e2[2] - e1[2] * e2[1], cy = e1[2] * e2[0] - e1[0] * e2[2], cz = e1[0] * e2[1] - e1[1] * e2[0], dir = [cr, cy, cz][ax] * s; if (dir > 0) i.push(q[0], q[1], q[2], q[0], q[2], q[3]); else i.push(q[0], q[2], q[1], q[0], q[3], q[2]); };
    for (const ax of [0, 1, 2]) for (const s of [-1, 1]) face(ax, s);
    const tri = (a, b2, c) => { // wound so that it faces out
      const g = (k) => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]], A = g(a), B = g(b2), Q = g(c), e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [Q[0] - A[0], Q[1] - A[1], Q[2] - A[2]], m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const o = m[0] * (A[0] + B[0] + Q[0]) + m[1] * (A[1] + B[1] + Q[1]) + m[2] * (A[2] + B[2] + Q[2]); if (o >= 0) i.push(a, b2, c); else i.push(a, c, b2); };
    const k = (ax, s) => at[ax + ':' + s.join()];
    for (const [a, b2, c] of [[0, 1, 2], [1, 2, 0], [0, 2, 1]]) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { const v0 = [0, 0, 0], v1 = [0, 0, 0]; v0[a] = v1[a] = s1; v0[b2] = v1[b2] = s2; v0[c] = -1; v1[c] = 1; const q = [k(a, v0), k(a, v1), k(b2, v1), k(b2, v0)]; tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(k(0, [x, y, z]), k(1, [x, y, z]), k(2, [x, y, z]));
    return { p, n, u, i };
  });
  // a stuffed box: fuller in the middle, soft at every edge; sag presses the top down, lump roughens it
  const puff = (w, h, d, e = 5, sag = 0, lump = 0, N = 6) => memo('p' + [w, h, d, e, sag, lump, N].join(), () => {
    const p = [], n = [], u = [], i = [], H = [w / 2, h / 2, d / 2];
    for (const ax of [0, 1, 2]) for (const s of [-1, 1]) {
      const [a1, a2] = ax === 0 ? [2, 1] : ax === 1 ? [0, 2] : [0, 1], b0 = p.length / 3;
      for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) {
        const q = [0, 0, 0], t = (k) => { const v = k / N * 2 - 1; return Math.sign(v) * (1 - Math.pow(1 - Math.abs(v), 1.5)); }; q[ax] = s; q[a1] = t(c); q[a2] = t(r);
        const L = Math.pow(Math.pow(Math.abs(q[0]), e) + Math.pow(Math.abs(q[1]), e) + Math.pow(Math.abs(q[2]), e), 1 / e), v = q.map(k => k / L), m = v.map((k, j) => Math.sign(k) * Math.pow(Math.abs(k), e - 1) / H[j]);
        let y = v[1] * H[1]; const mid = Math.max(0, 1 - v[0] * v[0]) * Math.max(0, 1 - v[2] * v[2]); if (v[1] > 0) { y -= sag * mid * v[1]; if (lump) y += (Z.N1(v[0] * w * 9 + 3, v[2] * d * 9 + 7) - 0.5) * lump * mid; m[0] += sag * 2 * v[0] / w * v[1] * -2; m[2] += sag * 2 * v[2] / d * v[1] * -2; }
        const l = Math.hypot(...m) || 1; p.push(v[0] * H[0], y, v[2] * H[2]); n.push(m[0] / l, m[1] / l, m[2] / l); u.push(v[a1] * H[a1] + H[a1], v[a2] * H[a2] + H[a2]);
      }
      const e1 = [0, 0, 0], e2 = [0, 0, 0]; e1[a1] = 1; e2[a2] = 1; const dir = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]][ax] * s;
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const a = b0 + r * (N + 1) + c, b2 = a + 1, q = a + N + 1, z = q + 1; if (dir > 0) i.push(a, b2, z, a, z, q); else i.push(a, z, b2, a, q, z); }
    }
    return { p, n, u, i };
  });
  // turned on a lathe: [[radius, height], ...] from the bottom up
  const lathe = (pts, S = 14, sx = 1, sz = 1) => memo('l' + JSON.stringify([pts, S, sx, sz]), () => {
    const p = [], n = [], u = [], i = []; let run = 0;
    for (let k = 0; k < pts.length - 1; k++) { // each band has its own corners, so hard steps stay hard
      const [r0, y0] = pts[k], [r1, y1] = pts[k + 1], L = Math.hypot(r1 - r0, y1 - y0) || 1e-6, nr = (y1 - y0) / L, ny = -(r1 - r0) / L, b = p.length / 3;
      const soft = (j) => { const a = pts[j - 1], c = pts[j], e = pts[j + 1]; if (!a || !e) return null; const l1 = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-6, l2 = Math.hypot(e[0] - c[0], e[1] - c[1]) || 1e-6, n1 = [(c[1] - a[1]) / l1, -(c[0] - a[0]) / l1], n2 = [(e[1] - c[1]) / l2, -(e[0] - c[0]) / l2]; if (n1[0] * n2[0] + n1[1] * n2[1] < 0.6) return null; const x = n1[0] + n2[0], y = n1[1] + n2[1], l = Math.hypot(x, y); return [x / l, y / l]; };
      const A = soft(k) || [nr, ny], B = soft(k + 1) || [nr, ny];
      for (let j = 0; j <= S; j++) { const a = j / S * PI * 2, c = Math.cos(a), s = Math.sin(a); for (const [r, y, m, v] of [[r0, y0, A, run], [r1, y1, B, run + L]]) { p.push(c * r * sx, y, s * r * sz); const q = [c * m[0] / sx, m[1], s * m[0] / sz], l = Math.hypot(...q) || 1; n.push(q[0] / l, q[1] / l, q[2] / l); u.push(a * Math.max(r0, r1), v); } }
      for (let j = 0; j < S; j++) { const a = b + j * 2; i.push(a, a + 1, a + 3, a, a + 3, a + 2); } run += L;
    }
    return { p, n, u, i };
  });
  const rod = (r, h, S = 8, r2 = r) => lathe([[0, 0], [r, 0], [r2, h], [0, h]], S);
  // a bent tube through points
  const tube = (pts, r = 0.012, S = 6) => memo('t' + JSON.stringify([pts, r, S]), () => {
    const p = [], n = [], u = [], i = []; let run = 0;
    for (let k = 0; k < pts.length; k++) {
      const a = pts[Math.max(0, k - 1)], c = pts[Math.min(pts.length - 1, k + 1)], t = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = Math.hypot(...t) || 1; t[0] /= l; t[1] /= l; t[2] /= l; const up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let e = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]]; const le = Math.hypot(...e); e = e.map(q => q / le); const f = [t[1] * e[2] - t[2] * e[1], t[2] * e[0] - t[0] * e[2], t[0] * e[1] - t[1] * e[0]]; if (k) run += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]);
      for (let j = 0; j <= S; j++) { const q = j / S * PI * 2, x = Math.cos(q), y = Math.sin(q), m = [e[0] * x + f[0] * y, e[1] * x + f[1] * y, e[2] * x + f[2] * y]; p.push(pts[k][0] + m[0] * r, pts[k][1] + m[1] * r, pts[k][2] + m[2] * r); n.push(...m); u.push(q * r, run); }
    }
    for (let k = 0; k < pts.length - 1; k++) for (let j = 0; j < S; j++) { const a = k * (S + 1) + j, b = a + S + 1; i.push(a, a + 1, b + 1, a, b + 1, b); }
    return { p, n, u, i };
  });
  Object.assign(F, { box, puff, lathe, rod, tube });

  // a piece being built: put(material, colour, shape, x, y, z, rx, ry, rz) and bake() into one mesh per material
  function piece() {
    const by = {};
    const P = {
      put(mat, col, s, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, k = 1) {
        const B = by[mat] || (by[mat] = { p: [], n: [], u: [], c: [], i: [] }), b = B.p.length / 3, cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
        const rot = (a, b2, c) => { const y1 = b2 * cx - c * sx, z1 = b2 * sx + c * cx, x2 = a * cy + z1 * sy, z2 = -a * sy + z1 * cy; return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2]; };
        for (let j = 0; j < s.p.length; j += 3) { const v = rot(s.p[j], s.p[j + 1], s.p[j + 2]), m = rot(s.n[j], s.n[j + 1], s.n[j + 2]); B.p.push(v[0] + x, v[1] + y, v[2] + z); B.n.push(m[0], m[1], m[2]); B.c.push(col[0] * k, col[1] * k, col[2] * k); }
        const o = (b * 0.137) % 1; for (let j = 0; j < s.u.length; j += 2) B.u.push(s.u[j] * SCALE[mat] + o, s.u[j + 1] * SCALE[mat] + o * 0.7); for (const j of s.i) B.i.push(j + b); return P;
      },
      // drawers or doors on a front that faces +z
      front(mat, col, w, h, x, y, z, handle = 'bar', hc = C.steel) {
        P.put(mat, col, box(w - 0.012, h - 0.012, 0.022, 0.005), x, y, z);
        if (handle === 'bar') P.put('metal', hc, tube([[-0.05, 0, 0], [-0.05, 0, 0.022], [0.05, 0, 0.022], [0.05, 0, 0]], 0.005, 5), x, y + (h > 0.3 ? h * 0.3 : 0), z + 0.011);
        else if (handle === 'knob') P.put('metal', hc, lathe([[0.006, 0], [0.006, 0.012], [0.016, 0.02], [0.013, 0.03], [0, 0.032]], 8), x, y, z + 0.011, PI / 2); return P;
      },
      bake() {
        // small plain parts (kick boards, labels, knobs) ride along with the piece's main surface: one draw call less each
        const to = by.plain && ['paint', 'wood', 'cloth'].find(m => by[m]); if (to) { const A = by[to], B = by.plain, n = A.p.length / 3; for (const k of ['p', 'n', 'u', 'c']) for (const q of B[k]) A[k].push(q); for (const q of B.i) A.i.push(q + n); delete by.plain; }
        return Object.keys(by).map(m => { const B = by[m], G = new Z.S.BufferGeometry(); G.setAttribute('position', new Z.S.Float32BufferAttribute(B.p, 3)); G.setAttribute('normal', new Z.S.Float32BufferAttribute(B.n, 3)); G.setAttribute('uv', new Z.S.Float32BufferAttribute(B.u, 2)); G.setAttribute('color', new Z.S.Float32BufferAttribute(B.c, 3)); G.setIndex(B.i); G.userData.shared = true; G.userData.painted = true; return [G, m]; }); },
    };
    return P;
  }
  const SCALE = { wood: 0.85, paint: 0.8, cloth: 1.9, metal: 1, plain: 1 }; // pictures per metre
  F.piece = piece;

  // ---------------------------------------------------------------- the pieces
  const WOODS = [C.oak, C.walnut, C.cherry, C.pine], CLOTHS = [C.cRust, C.cSlate, C.cOlive, C.cTan, C.cWine, C.cGreen];
  const K = {
    table(P, [w, d, h], v) {
      const c = WOODS[v % 4], t = 0.034; P.put('wood', c, box(w, t, d, 0.012), 0, h - t / 2, 0);
      const low = h < 0.6, ix = w / 2 - 0.055, iz = d / 2 - 0.055, ah = low ? 0.06 : 0.085;
      for (const s of [-1, 1]) { P.put('wood', c, box(w - 0.13, ah, 0.02, 0.004), 0, h - t - ah / 2, s * (iz + 0.012), 0, 0, 0, 0.82); P.put('wood', c, box(d - 0.13, ah, 0.02, 0.004), s * (ix + 0.012), h - t - ah / 2, 0, 0, PI / 2, 0, 0.82); }
      const L = h - t, leg = v % 3 === 0 ? lathe([[0.016, 0], [0.024, 0.03], [0.02, 0.06], [0.03, L * 0.45], [0.034, L * 0.62], [0.022, L * 0.72], [0.034, L * 0.78], [0.034, L]], 10) : null;
      for (const a of [-1, 1]) for (const b of [-1, 1]) if (leg) P.put('wood', c, leg, a * ix, 0, b * iz, 0, 0, 0, 0.9); else P.put('wood', c, lathe([[0.017, 0], [0.032, L]], 4), a * ix, 0, b * iz, 0, PI / 4, 0, 0.9);
      if (low) P.put('wood', c, box(w - 0.14, 0.016, d - 0.14, 0.005), 0, 0.14, 0, 0, 0, 0, 0.85);
    },
    chair(P, a, v) {
      const c = [C.oak, C.walnut, C.pine][v % 3];
      P.put('wood', c, puff(0.41, 0.036, 0.4, 7, 0.006), 0, 0.452, 0.005);
      for (const s of [-1, 1]) {
        P.put('wood', c, lathe([[0.012, 0], [0.019, 0.12], [0.015, 0.2], [0.021, 0.36], [0.016, 0.44]], 8), s * 0.165, 0, 0.165, 0, 0, 0, 0.92);
        P.put('wood', c, tube([[s * 0.17, 0, -0.185], [s * 0.168, 0.24, -0.172], [s * 0.17, 0.46, -0.168], [s * 0.172, 0.7, -0.185], [s * 0.176, 0.915, -0.2]], 0.0165, 7), 0, 0, 0, 0, 0, 0, 0.92);
        P.put('wood', c, tube([[s * 0.166, 0.19, 0.165], [s * 0.168, 0.2, -0.172]], 0.0095, 6), 0, 0, 0, 0, 0, 0, 0.85);
      }
      P.put('wood', c, tube([[-0.165, 0.245, 0.165], [0.165, 0.245, 0.165]], 0.0095, 6), 0, 0, 0, 0, 0, 0, 0.85);
      if (v % 2) for (const [y, h, z] of [[0.62, 0.05, -0.178], [0.75, 0.055, -0.189], [0.878, 0.075, -0.197]]) P.put('wood', c, box(0.34, h, 0.017, 0.006), 0, y, z, -0.08);
      else { P.put('wood', c, box(0.37, 0.07, 0.02, 0.008), 0, 0.888, -0.198, -0.08); for (let i = -2; i <= 2; i++) P.put('wood', c, tube([[i * 0.062, 0.462, -0.165], [i * 0.062, 0.68, -0.18], [i * 0.062, 0.86, -0.196]], 0.0075, 5), 0, 0, 0, 0, 0, 0, 0.92); }
    },
    sofa(P, [w], v) {
      const c = CLOTHS[v % 6], one = w < 1.2, aw = one ? 0.17 : 0.2, d = one ? 0.8 : 0.9, zb = -d / 2, inner = w - aw * 2, n = one ? 1 : v % 5 === 0 ? 3 : 2, cw = inner / n;
      P.put('cloth', c, box(w - 0.03, 0.2, d - 0.1, 0.02), 0, 0.185, 0.01, 0, 0, 0, 0.75); P.put('cloth', c, puff(inner + 0.02, 0.66, 0.17, 6), 0, 0.55, zb + 0.115, -0.1, 0, 0, 0.9);
      for (const s of [-1, 1]) { P.put('cloth', c, puff(aw, 0.42, d - 0.04, 7), s * (w / 2 - aw / 2), 0.31, 0.012, 0, 0, 0, 0.95); P.put('cloth', c, lathe([[0, 0], [aw * 0.5, 0.004], [aw * 0.56, 0.03], [aw * 0.56, d - 0.07], [aw * 0.5, d - 0.045], [0, d - 0.04]], 14), s * (w / 2 - aw / 2 - 0.004), 0.545, zb + 0.03, PI / 2); for (const q of [-1, 1]) P.put('wood', C.walnut, lathe([[0.016, 0], [0.026, 0.085]], 8), s * (w / 2 - 0.09), 0, q * (d / 2 - 0.1)); }
      for (let i = 0; i < n; i++) {
        const x = -inner / 2 + cw * (i + 0.5), k = 0.95 + ((v * 7 + i * 3) % 5) * 0.025; P.put('cloth', c, puff(cw - 0.012, 0.17, d - 0.27, 6, 0.035, 0.012, 8), x, 0.37, 0.075, 0.015, 0, ((v + i) % 3 - 1) * 0.012, k);
        P.put('cloth', c, puff(cw - 0.03, 0.4, 0.17, 4.2, 0, 0, 7), x + ((v + i * 2) % 3 - 1) * 0.008, 0.635, zb + 0.235, -0.22, 0, ((v * 3 + i) % 3 - 1) * 0.02, k * 1.05);
      }
      if (v % 3 !== 1) P.put('cloth', CLOTHS[(v + 3) % 6], puff(0.36, 0.34, 0.13, 2.6, 0, 0, 6), (v % 2 ? -1 : 1) * (inner / 2 - 0.17), 0.6, zb + 0.4, -0.45, (v % 2 ? 1 : -1) * 0.35, 0.12, 1.3);
    },
    bed(P, a, v) {
      const c = WOODS[(v >> 1) % 4], b = CLOTHS[(v * 5 + 1) % 6];
      for (const s of [-1, 1]) { P.put('wood', c, lathe([[0.03, 0], [0.034, 0.7], [0.026, 0.72], [0.04, 0.77], [0.036, 0.83], [0.012, 0.875], [0, 0.878]], 10), s * 0.71, 0, -1.005); P.put('wood', c, box(0.028, 0.16, 1.98, 0.006), s * 0.728, 0.24, 0, 0, 0, 0, 0.9); P.put('wood', c, lathe([[0.028, 0], [0.032, 0.42], [0.022, 0.45], [0, 0.46]], 10), s * 0.71, 0, 0.985); }
      P.put('wood', c, box(1.38, 0.46, 0.03, 0.01), 0, 0.55, -1.01); P.put('wood', c, box(1.42, 0.06, 0.05, 0.018), 0, 0.79, -1.01); P.put('wood', c, box(1.2, 0.26, 0.012, 0.004), 0, 0.56, -0.99, 0, 0, 0, 0.8); P.put('wood', c, box(1.38, 0.24, 0.028, 0.01), 0, 0.3, 0.985);
      P.put('cloth', C.tick, puff(1.41, 0.22, 1.92, 9, 0.03, 0.02, 9), 0, 0.4, -0.01); // the mattress
      P.put('cloth', b, puff(1.47, 0.17, 1.22, 8, 0.03, 0.05, 11), 0.012, 0.435, 0.33, 0, 0.02); P.put('cloth', b, puff(1.45, 0.05, 0.22, 4, 0, 0.02, 7), 0.01, 0.53, -0.27, 0.05, 0.03, 0, 1.5); // the blanket and its turned-back edge
      for (const s of [-1, 1]) if (s < 0 || v % 3) P.put('cloth', C.ivory, puff(0.56, 0.15, 0.36, 3, 0.03, 0, 7), s * 0.33, 0.545, -0.72, 0.16, s * 0.06 + (v % 4) * 0.05, 0);
    },
    shelf(P, [L, home, food], v) {
      const h = 1.8, d = 0.45, r = Z.rng(v * 7919 + 13), wood = home, c = wood ? WOODS[v % 4] : v % 3 ? C.office : C.steel, m = wood ? 'wood' : 'paint';
      if (wood) { for (const s of [-1, 1]) P.put(m, c, box(0.024, h, d - 0.1, 0.005), s * (L / 2 - 0.0), h / 2, 0.0); P.put(m, c, box(L, h - 0.04, 0.01, 0.002), 0, h / 2, -d / 2 + 0.06, 0, 0, 0, 0.7); P.put(m, c, box(L + 0.04, 0.03, d - 0.06, 0.008), 0, h - 0.015, 0); }
      else { for (const s of [-1, 1]) for (const z of [-1, 1]) P.put('metal', C.steel, box(0.035, h, 0.035, 0.005), s * L / 2, h / 2, z * (d / 2 - 0.02), 0, 0, 0, 0.7); P.put(m, c, box(L - 0.02, h - 0.2, 0.012, 0.002), 0, h / 2 + 0.05, 0, 0, 0, 0, 0.62); P.put(m, c, box(L - 0.02, 0.1, d - 0.02, 0.006), 0, 0.055, 0, 0, 0, 0, 0.6); }
      for (let i = 0; i < 4; i++) {
        const y = 0.15 + i * 0.5; P.put(m, c, box(L - 0.02, 0.022, wood ? d - 0.11 : d, 0.004), 0, y, 0, 0, 0, 0, 0.92); if (!wood) for (const z of [-1, 1]) P.put('plain', [0.42, 0.4, 0.34], box(L - 0.03, 0.03, 0.004, 0.001), 0, y - 0.004, z * (d / 2 + 0.002));
        const T = y + 0.011, sides = wood ? [0.03] : [d / 4 - 0.005, -d / 4 + 0.005]; if (i === 3 && wood) { /* the top board */ }
        for (const z0 of sides) {
          let x = -L / 2 + 0.04; const f = z0 >= 0 ? 0 : PI;
          while (x < L / 2 - 0.06) {
            const q = r(); if (q < (wood ? 0.16 : 0.34)) { x += 0.05 + r() * 0.22; continue; } // gone
            if (wood) { // books, some leaning, some lying
              const n = 2 + ((r() * 7) | 0); for (let b = 0; b < n && x < L / 2 - 0.05; b++) { const t = 0.018 + r() * 0.03, hh = 0.17 + r() * 0.12, lean = r() < 0.12 ? 0.22 : 0, cc = [[0.20, 0.05, 0.04], [0.06, 0.10, 0.17], [0.10, 0.14, 0.07], [0.30, 0.23, 0.13], [0.07, 0.06, 0.06], [0.26, 0.14, 0.05]][(r() * 6) | 0]; P.put('cloth', cc, box(t, hh, 0.15 + r() * 0.05, 0.004), x + t / 2 + lean * 0.06, T + hh / 2, z0, 0, 0, -lean); x += t + lean * 0.1; } continue;
            }
            const w = r(), hue = [[0.42, 0.07, 0.05], [0.50, 0.36, 0.07], [0.08, 0.18, 0.32], [0.12, 0.27, 0.11], [0.52, 0.49, 0.42], [0.45, 0.20, 0.05], [0.24, 0.10, 0.20]][(r() * 7) | 0], n = 1 + ((r() * 3) | 0);
            if (w < 0.42) { // tins
              for (let b = 0; b < n && x < L / 2 - 0.08; b++) { const R = 0.036 + (hue[0] > 0.4 ? 0.006 : 0), H = 0.11, st = r() < 0.4 ? 2 : 1; for (let s = 0; s < st; s++) { P.put('paint', hue, lathe([[R, 0.012], [R, H - 0.012]], 10), x + R, T + s * H, z0 + (r() - 0.5) * 0.05); P.put('metal', C.steel, lathe([[0, 0], [R + 0.002, 0], [R + 0.002, 0.012], [R, 0.012], [R, H - 0.012], [R + 0.002, H - 0.012], [R + 0.002, H], [R - 0.004, H - 0.003], [0, H - 0.003]].slice(0, 9), 10), x + R, T + s * H - 0.0002, z0, 0, 0, 0, 0.9); } x += R * 2 + 0.006; }
            } else if (w < 0.78) { // packets, a few fallen flat
              for (let b = 0; b < n && x < L / 2 - 0.12; b++) { const bw = 0.12 + r() * 0.07, bh = 0.19 + r() * 0.09, bd = 0.055 + r() * 0.03; if (r() < 0.14) { P.put('paint', hue, box(bh, bd, bw, 0.004), x + bh / 2, T + bd / 2, z0, 0, r() * 0.4, 0); x += bh + 0.02; } else { P.put('paint', hue, box(bw, bh, bd, 0.004), x + bw / 2, T + bh / 2, z0 + (r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.25, 0); P.put('plain', [0.55, 0.52, 0.45], box(bw * 0.7, bh * 0.26, 0.002, 0.0005), x + bw / 2, T + bh * 0.62, z0 + (f ? -1 : 1) * (bd / 2 + 0.022), 0, 0, 0); x += bw + 0.012; } }
            } else { // bottles and jars
              for (let b = 0; b < n && x < L / 2 - 0.08; b++) { const g = [[0.05, 0.10, 0.05], [0.16, 0.08, 0.03], [0.30, 0.34, 0.34]][(r() * 3) | 0], jar = r() < 0.4; P.put('plain', g, jar ? lathe([[0, 0], [0.04, 0.003], [0.042, 0.02], [0.042, 0.1], [0.033, 0.115], [0.034, 0.135], [0, 0.136]], 10) : lathe([[0, 0], [0.034, 0.003], [0.036, 0.02], [0.036, 0.16], [0.014, 0.215], [0.014, 0.27], [0, 0.271]], 10), x + 0.04, T, z0); x += 0.09; }
            }
          }
        }
      }
    },
    counter(P, [L, kit], v) {
      const c = kit ? [C.cream, C.sage, C.oak, C.white, C.pine][v % 5] : [C.oak, C.walnut, C.cherry][v % 3], m = kit && v % 5 !== 2 && v % 5 !== 4 ? 'paint' : 'wood', top = kit ? [[0.30, 0.28, 0.25], [0.16, 0.20, 0.17], [0.44, 0.40, 0.32]][v % 3] : C.walnut, n = Math.max(1, Math.round(L / 0.52)), w = (L - 0.01) / n;
      P.put(m, c, box(L, 0.78, 0.56, 0.005), 0, 0.49, -0.02, 0, 0, 0, 0.85); P.put('plain', C.black, box(L - 0.03, 0.1, 0.5, 0.003), 0, 0.05, -0.03);
      P.put(kit ? 'paint' : 'wood', top, box(L + 0.045, 0.036, 0.65, 0.012), 0, 0.915, 0);
      for (let i = 0; i < n; i++) { const x = -L / 2 + 0.005 + w * (i + 0.5); if (kit) { P.front(m, c, w, 0.16, x, 0.80, 0.27, 'bar'); P.put(m, c, box(w - 0.012, 0.575, 0.02, 0.005), x, 0.415, 0.27); P.put(m, c, box(w - 0.12, 0.46, 0.012, 0.004), x, 0.415, 0.279, 0, 0, 0, 0.8); P.put('metal', C.steel, tube([[0, -0.05, 0], [0, -0.05, 0.022], [0, 0.05, 0.022], [0, 0.05, 0]], 0.005, 5), x + (i % 2 ? -1 : 1) * (w / 2 - 0.05), 0.62, 0.282); } else { P.put(m, c, box(w - 0.02, 0.7, 0.02, 0.006), x, 0.49, 0.268); P.put(m, c, box(w - 0.15, 0.54, 0.014, 0.008), x, 0.49, 0.279, 0, 0, 0, 0.82); P.put(m, c, box(w - 0.02, 0.05, 0.03, 0.008), x, 0.125, 0.272, 0, 0, 0, 0.8); } }
      if (kit && L > 1.5) { const x = L / 2 - 0.42; P.put('metal', C.chrome, box(0.54, 0.008, 0.42, 0.003), x, 0.9355, 0.02, 0, 0, 0, 0.7); P.put('plain', C.dark, box(0.44, 0.003, 0.32, 0.001), x, 0.9405, 0.03); P.put('metal', C.chrome, tube([[0, 0, 0], [0, 0.012, 0]], 0.02, 8), x, 0.936, -0.15); }
    },
    fridge(P, a, v) {
      const c = [C.white, C.almond, C.avocado, C.white, C.office][v % 5]; P.put('paint', c, box(0.72, 1.74, 0.62, 0.018), 0, 0.93, -0.05, 0, 0, 0, 0.92); P.put('plain', C.black, box(0.66, 0.07, 0.56, 0.004), 0, 0.035, -0.05); P.put('plain', C.black, box(0.69, 1.68, 0.02, 0.003), 0, 0.94, 0.262);
      P.put('paint', c, box(0.715, 0.46, 0.075, 0.022), 0, 1.565, 0.31); P.put('paint', c, box(0.715, 1.19, 0.075, 0.022), 0, 0.725, 0.31);
      for (const [y, h] of [[1.47, 0.22], [1.08, 0.36]]) P.put('metal', C.chrome, tube([[0, -h / 2, 0], [0, -h / 2 + 0.02, 0.03], [0, h / 2 - 0.02, 0.03], [0, h / 2, 0]], 0.009, 7), 0.29, y, 0.345); P.put('metal', C.steel, box(0.1, 0.022, 0.004, 0.001), -0.24, 1.72, 0.349);
      if (v % 3) { P.put('plain', [0.55, 0.52, 0.44], box(0.12, 0.16, 0.002, 0.0005), -0.1, 1.0, 0.349, 0, 0, 0.06); P.put('plain', [0.45, 0.10, 0.07], box(0.02, 0.02, 0.008, 0.003), -0.1, 1.07, 0.352); P.put('plain', [0.5, 0.42, 0.16], box(0.08, 0.08, 0.002, 0.0005), 0.08, 1.16, 0.349, 0, 0, -0.1); }
    },
    tv(P, a, v) {
      const c = WOODS[v % 4]; P.put('wood', c, box(1.2, 0.03, 0.45, 0.01), 0, 0.485, 0); P.put('wood', c, box(1.16, 0.37, 0.42, 0.006), 0, 0.285, 0, 0, 0, 0, 0.8); for (const s of [-1, 1]) for (const q of [-1, 1]) P.put('wood', C.walnut, lathe([[0.014, 0], [0.024, 0.1]], 8), s * 0.53, 0, q * 0.17);
      for (const s of [-1, 1]) P.front('wood', c, 0.36, 0.34, s * 0.385, 0.285, 0.212, 'knob', C.brass); P.put('plain', C.black, box(0.38, 0.31, 0.01, 0.002), 0, 0.285, 0.208); P.put('wood', c, box(0.4, 0.016, 0.02, 0.003), 0, 0.285, 0.212);
      if (v % 2) { P.put('plain', C.dark, box(0.74, 0.55, 0.12, 0.03), 0, 0.79, 0.1); P.put('plain', C.dark, box(0.56, 0.4, 0.3, 0.05), 0, 0.78, -0.07); P.put('metal', [0.035, 0.045, 0.045], puff(0.6, 0.43, 0.05, 5, 0, 0, 6), 0.0, 0.81, 0.145); P.put('plain', C.steel, box(0.62, 0.05, 0.006, 0.002), 0, 0.555, 0.162); }
      else { P.put('plain', C.black, box(0.92, 0.54, 0.045, 0.012), 0, 0.81, 0); P.put('metal', [0.02, 0.026, 0.03], box(0.87, 0.48, 0.004, 0.001), 0, 0.82, 0.023); P.put('plain', C.black, box(0.36, 0.014, 0.2, 0.006), 0, 0.507, 0); P.put('plain', C.black, box(0.07, 0.05, 0.03, 0.006), 0, 0.53, 0); }
    },
    stove(P, a, v) {
      const c = v % 3 ? C.white : C.almond; P.put('paint', c, box(0.6, 0.82, 0.57, 0.012), 0, 0.47, -0.015); P.put('plain', C.black, box(0.56, 0.06, 0.52, 0.003), 0, 0.03, -0.02); P.put('paint', c, box(0.6, 0.025, 0.6, 0.008), 0, 0.888, 0, 0, 0, 0, 0.95);
      for (const x of [-0.145, 0.145]) for (const z of [-0.12, 0.14]) { const R = x * z > 0 ? 0.095 : 0.075; P.put('metal', C.steel, lathe([[R + 0.012, 0], [R + 0.012, 0.004], [R - 0.01, 0.001]], 16), x, 0.9, z, 0, 0, 0, 0.8); const q = []; for (let i = 0; i <= 40; i++) { const t = i / 40, an = t * PI * 6; q.push([Math.cos(an) * (0.012 + t * (R - 0.018)), 0, Math.sin(an) * (0.012 + t * (R - 0.018))]); } P.put('metal', C.iron, tube(q, 0.0045, 4), x, 0.907, z); }
      P.put('paint', c, box(0.56, 0.5, 0.025, 0.01), 0, 0.44, 0.278); P.put('metal', [0.02, 0.022, 0.025], box(0.38, 0.24, 0.004, 0.001), 0, 0.45, 0.2915); P.put('metal', C.chrome, tube([[-0.23, 0, 0], [-0.23, 0, 0.03], [0.23, 0, 0.03], [0.23, 0, 0]], 0.008, 6), 0, 0.655, 0.288); P.put('paint', c, box(0.56, 0.1, 0.02, 0.006), 0, 0.125, 0.28, 0, 0, 0, 0.92);
      for (let i = 0; i < 5; i++) P.put('plain', C.black, lathe([[0.017, 0], [0.015, 0.018], [0, 0.019]], 10), -0.22 + i * 0.11, 0.79, 0.272, PI / 2);
    },
    toilet(P) {
      const c = C.white; P.put('paint', c, lathe([[0, 0], [0.115, 0], [0.12, 0.02], [0.085, 0.07], [0.09, 0.16], [0.15, 0.28], [0.185, 0.37], [0.19, 0.4], [0.165, 0.403], [0.14, 0.36], [0.09, 0.27], [0, 0.25]], 18, 0.95, 1.18), 0, 0, 0.075); P.put('paint', [0.6, 0.58, 0.52], lathe([[0.135, 0], [0.198, 0], [0.203, 0.012], [0.19, 0.022], [0.145, 0.022], [0.135, 0.01], [0.135, 0]], 20, 0.95, 1.16), 0, 0.402, 0.072);
      P.put('paint', c, box(0.4, 0.34, 0.165, 0.025), 0, 0.59, -0.205); P.put('paint', c, box(0.42, 0.032, 0.185, 0.012), 0, 0.775, -0.2); P.put('metal', C.chrome, tube([[-0.13, 0.7, -0.12], [-0.13, 0.7, -0.105], [-0.07, 0.692, -0.1]], 0.006, 5)); P.put('paint', c, box(0.2, 0.36, 0.2, 0.03), 0, 0.2, -0.13);
    },
    basin(P) {
      const c = C.white; P.put('paint', c, lathe([[0, 0], [0.1, 0], [0.102, 0.03], [0.068, 0.09], [0.062, 0.55], [0.08, 0.74], [0.1, 0.8]], 14)); P.put('paint', c, lathe([[0.08, 0.76], [0.2, 0.8], [0.262, 0.89], [0.27, 0.925], [0.25, 0.932], [0.22, 0.9], [0.14, 0.835], [0, 0.825]], 20, 1.02, 0.77)); P.put('paint', c, box(0.5, 0.05, 0.09, 0.015), 0, 0.905, -0.165);
      P.put('metal', C.chrome, tube([[0, 0.92, -0.16], [0, 1.0, -0.16], [0, 1.025, -0.13], [0, 1.02, -0.06], [0, 0.995, -0.05]], 0.011, 7)); for (const s of [-1, 1]) P.put('metal', C.chrome, lathe([[0.012, 0], [0.012, 0.03], [0.024, 0.036], [0.022, 0.05], [0, 0.052]], 8), s * 0.1, 0.928, -0.16);
    },
    tub(P) {
      const c = C.white, o = (w, d, y, r) => { const q = []; for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2, x = Math.cos(a), z = Math.sin(a), e = 5, l = Math.pow(Math.pow(Math.abs(x), e) + Math.pow(Math.abs(z), e), 1 / e); q.push([x / l * w / 2, y, z / l * d / 2]); } void r; return q; };
      const rings = [o(1.52, 0.67, 0), o(1.56, 0.71, 0.03), o(1.58, 0.73, 0.5), o(1.6, 0.75, 0.52), o(1.6, 0.75, 0.55), o(1.48, 0.62, 0.55), o(1.44, 0.58, 0.52), o(1.3, 0.48, 0.18), o(1.1, 0.38, 0.13), o(0.02, 0.02, 0.125)], p = [], n = [], u = [], i = [];
      for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < 28; j++) { const A = rings[k][j], B = rings[k][(j + 1) % 28], D = rings[k + 1][j], E = rings[k + 1][(j + 1) % 28], e1 = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], e2 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], m = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...m) || 1, b = p.length / 3; for (const q of [A, D, E, B]) { p.push(...q); n.push(m[0] / l, m[1] / l, m[2] / l); u.push(q[0] + q[2], q[1] + k * 0.1); } i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
      P.put('paint', c, { p, n, u, i }); P.put('metal', C.chrome, tube([[-0.72, 0.55, 0], [-0.72, 0.66, 0], [-0.66, 0.68, 0], [-0.6, 0.65, 0]].map(([a, b, d]) => [a, Math.min(b, 0.68) - 0.0, d]), 0.013, 7)); P.put('plain', [0.2, 0.15, 0.1], box(0.9, 0.004, 0.3, 0.001), 0.05, 0.133, 0);
    },
    dresser(P, a, v) {
      const c = WOODS[(v + 1) % 4]; P.put('wood', c, box(1.1, 0.028, 0.45, 0.01), 0, 0.836, 0); P.put('wood', c, box(1.06, 0.74, 0.41, 0.006), 0, 0.45, -0.01, 0, 0, 0, 0.8); for (const s of [-1, 1]) for (const q of [-1, 1]) P.put('wood', c, box(0.05, 0.09, 0.05, 0.01), s * 0.49, 0.045, q * 0.16, 0, 0, 0, 0.7);
      for (let y = 0; y < 3; y++) for (const s of [-1, 1]) { const open = (v + y * 2 + s) % 7 === 0 ? 0.08 : 0; P.front('wood', c, 0.52, 0.232, s * 0.262, 0.215 + y * 0.238, 0.2 + open * 0.1, 'knob', C.brass); }
    },
    freezer(P) { const c = C.white; P.put('paint', c, box(1.3, 0.78, 0.68, 0.02), 0, 0.44, 0, 0, 0, 0, 0.95); P.put('plain', C.black, box(1.24, 0.06, 0.62, 0.004), 0, 0.03, 0); P.put('paint', [0.16, 0.24, 0.36], box(1.305, 0.09, 0.004, 0.001), 0, 0.62, 0.342); P.put('metal', C.steel, box(1.29, 0.03, 0.69, 0.008), 0, 0.845, 0); for (const s of [-1, 1]) P.put('metal', [0.1, 0.12, 0.13], box(0.6, 0.01, 0.6, 0.003), s * 0.31, 0.864 + (s > 0 ? 0.006 : 0), 0); P.put('metal', C.chrome, box(0.12, 0.014, 0.02, 0.004), 0.06, 0.874, 0.2); },
    plant(P, a, v) {
      const r = Z.rng(v * 131 + 5); P.put('plain', [0.30, 0.13, 0.08], lathe([[0, 0], [0.115, 0], [0.15, 0.24], [0.17, 0.245], [0.172, 0.3], [0.155, 0.3], [0.15, 0.27], [0, 0.265]], 14)); P.put('plain', [0.05, 0.035, 0.022], lathe([[0.148, 0], [0, 0.012]], 12), 0, 0.262, 0);
      for (let i = 0; i < 9; i++) { const an = i * 2.4 + r(), R = 0.1 + r() * 0.14, H = 0.16 + r() * 0.34, q = [[0, 0.27, 0]]; for (let k = 1; k <= 4; k++) q.push([Math.cos(an) * R * k * k / 14, 0.27 + H * Math.sin(k / 4 * 2.1), Math.sin(an) * R * k * k / 14]); P.put('plain', [0.16, 0.12, 0.05], tube(q, 0.005, 4)); const e = q[4], g = r() < 0.4 ? [0.13, 0.14, 0.04] : [0.22, 0.15, 0.06]; for (let k = 2; k <= 4; k++) P.put('plain', g, puff(0.05 + r() * 0.03, 0.006, 0.15, 2.2, 0, 0, 3), q[k][0], q[k][1] - 0.02, q[k][2], 0.7 + r() * 0.6, an + r() - PI / 2 * -1, 0); void e; }
    },
    locker(P, a, v) {
      const c = [C.locker, C.army, C.blue, C.office][v % 4]; P.put('paint', c, box(0.48, 1.79, 0.48, 0.008), 0, 0.955, -0.01, 0, 0, 0, 0.85); P.put('plain', C.black, box(0.46, 0.06, 0.44, 0.003), 0, 0.03, -0.01); P.put('paint', c, box(0.45, 1.73, 0.018, 0.006), 0, 0.955, 0.238);
      for (const y of [1.55, 0.3]) for (let i = 0; i < 5; i++) { P.put('plain', C.black, box(0.2, 0.007, 0.003, 0.0005), 0, y + i * 0.028, 0.2475); P.put('paint', c, box(0.2, 0.012, 0.012, 0.004), 0, y + 0.012 + i * 0.028, 0.25); } P.put('metal', C.steel, box(0.03, 0.13, 0.02, 0.006), 0.165, 1.03, 0.25); P.put('plain', C.steel, box(0.07, 0.03, 0.003, 0.0008), 0, 1.45, 0.2485);
    },
    bench(P, [L], v) { const c = [C.oak, C.pine, C.grey][v % 3]; for (let i = 0; i < 3; i++) P.put('wood', c, box(L, 0.034, 0.118, 0.008), 0, 0.462, -0.13 + i * 0.13); for (let i = 0; i < 2; i++) P.put('wood', c, box(L, 0.115, 0.024, 0.007), 0, 0.68 + i * 0.17, -0.19 - i * 0.012, -0.1); for (const s of [-1, 1]) { P.put('metal', C.iron, tube([[0, 0, 0.17], [0, 0.435, 0.155], [0, 0.44, -0.14], [0, 0.46, -0.17], [0, 0.91, -0.21]], 0.016, 6), s * (L / 2 - 0.14), 0, 0); P.put('metal', C.iron, tube([[0, 0.43, -0.15], [0, 0, -0.19]], 0.016, 6), s * (L / 2 - 0.14), 0, 0); } },
    bunk(P, a, v) {
      for (const s of [-1, 1]) for (const q of [-1, 1]) P.put('metal', C.steel, rod(0.021, 1.86, 8), s * 0.455, 0, q * 0.985, 0, 0, 0, 0.55); for (const y of [0.3, 1.38]) { for (const s of [-1, 1]) { P.put('metal', C.steel, box(0.03, 0.05, 1.94, 0.006), s * 0.455, y, 0, 0, 0, 0, 0.55); P.put('metal', C.steel, tube([[-0.455, 0, 0], [0.455, 0, 0]], 0.015, 6), 0, y + 0.3, s * 0.985, 0, 0, 0, 0.55); } P.put('metal', C.steel, box(0.88, 0.012, 1.94, 0.002), 0, y + 0.005, 0, 0, 0, 0, 0.35); }
      P.put('cloth', C.tick, puff(0.89, 0.15, 1.93, 9, 0.02, 0.015, 8), 0, 0.415, 0); P.put('cloth', C.tick, puff(0.89, 0.15, 1.93, 9, 0.02, 0.015, 8), 0, 1.495, 0); P.put('cloth', [C.cOlive, C.cGrey, C.cSlate][v % 3], puff(0.93, 0.12, 1.25, 8, 0.02, 0.05, 10), 0.01, 0.45, 0.32); if (v % 2) P.put('cloth', C.cOlive, puff(0.93, 0.12, 1.1, 8, 0.02, 0.05, 10), 0.0, 1.53, 0.38);
      for (const y of [0.52, 1.6]) P.put('cloth', C.ivory, puff(0.5, 0.11, 0.32, 3, 0.02, 0, 6), 0, y, -0.76, 0.1); for (let i = 0; i < 4; i++) P.put('metal', C.steel, tube([[0.18, 0, 0], [0.455, 0, 0]], 0.012, 6), 0, 0.42 + i * 0.27, 0.985, 0, 0, 0, 0.55); P.put('metal', C.steel, rod(0.014, 1.2, 6), 0.18, 0.3, 0.985, 0, 0, 0, 0.55);
    },
    desk(P, a, v) {
      const st = v % 2, c = st ? C.office : WOODS[v % 4], m = st ? 'paint' : 'wood'; P.put('wood', st ? C.grey : c, box(1.4, 0.032, 0.7, 0.01), 0, 0.744, 0); P.put(m, c, box(0.4, 0.66, 0.62, 0.006), 0.47, 0.395, -0.01, 0, 0, 0, 0.82); P.put('plain', C.black, box(0.36, 0.07, 0.56, 0.003), 0.47, 0.035, -0.01);
      for (const [y, h] of [[0.645, 0.13], [0.505, 0.13], [0.255, 0.35]]) P.front(m, c, 0.4, h, 0.47, y, 0.305, 'bar'); P.put(m, c, box(0.03, 0.728, 0.62, 0.006), -0.665, 0.364, 0, 0, 0, 0, 0.88); P.put(m, c, box(0.93, 0.4, 0.018, 0.004), -0.2, 0.5, -0.28, 0, 0, 0, 0.78);
      const mon = [0.42, 0.39, 0.31]; if (v % 3) { P.put('plain', mon, box(0.42, 0.32, 0.07, 0.02), -0.2, 0.965, 0.0); P.put('plain', mon, box(0.32, 0.26, 0.24, 0.04), -0.2, 0.95, -0.15); P.put('metal', [0.03, 0.04, 0.04], puff(0.33, 0.24, 0.03, 5, 0, 0, 5), -0.2, 0.975, 0.03); P.put('plain', mon, lathe([[0.12, 0], [0.12, 0.012], [0.05, 0.035], [0.05, 0.06]], 12), -0.2, 0.76, -0.09); P.put('plain', mon, box(0.42, 0.022, 0.15, 0.006), -0.2, 0.772, 0.2, 0.05); for (let k = 0; k < 4; k++) P.put('plain', [0.5, 0.48, 0.42], box(0.37, 0.008, 0.022, 0.003), -0.2, 0.787 - k * 0.0014, 0.155 + k * 0.03, 0.05); }
      else { P.put('plain', C.dark, box(0.34, 0.09, 0.3, 0.03), -0.2, 0.805, -0.02); P.put('metal', C.steel, tube([[-0.2, 0, 0], [0.2, 0, 0]], 0.016, 8), -0.2, 0.875, -0.12); for (let k = 0; k < 4; k++) P.put('plain', [0.5, 0.48, 0.42], box(0.24, 0.012, 0.018, 0.004), -0.2, 0.83 - k * 0.014, 0.05 + k * 0.028, 0.35); P.put('plain', [0.6, 0.58, 0.5], box(0.2, 0.2, 0.002, 0.0005), -0.2, 0.96, -0.14, -0.25); }
      P.put('plain', [0.55, 0.53, 0.46], box(0.21, 0.006, 0.297, 0.001), 0.3, 0.763, 0.05, 0, 0.3); P.put('plain', [0.5, 0.47, 0.39], box(0.21, 0.004, 0.297, 0.001), 0.36, 0.768, 0.02, 0, -0.15);
    },
    stool(P, a, v) { const c = [C.cWine, C.cSlate, C.black, C.cGreen][v % 4]; P.put('cloth', c, lathe([[0, 0], [0.165, 0], [0.182, 0.015], [0.182, 0.045], [0.16, 0.066], [0.08, 0.074], [0, 0.075]], 18), 0, 0.695, 0); P.put('metal', C.chrome, lathe([[0.184, 0], [0.188, 0.006], [0.188, 0.018], [0.184, 0.022]], 18), 0, 0.695, 0); P.put('metal', C.chrome, lathe([[0, 0], [0.2, 0], [0.205, 0.008], [0.16, 0.022], [0.05, 0.034], [0.028, 0.06], [0.026, 0.7]], 16)); const q = []; for (let i = 0; i <= 18; i++) q.push([Math.cos(i / 18 * 6.2832) * 0.135, 0.24, Math.sin(i / 18 * 6.2832) * 0.135]); P.put('metal', C.chrome, tube(q, 0.009, 6)); for (const s of [0, 1]) P.put('metal', C.chrome, tube([[-0.135, 0.24, 0], [0.135, 0.24, 0]], 0.007, 5), 0, 0, 0, 0, s * PI / 2); },
    booth(P, a, v) {
      const c = [C.cWine, C.cGreen, C.cSlate, C.red][v % 4]; for (const s of [-1, 1]) { P.put('plain', C.dark, box(1.16, 0.1, 0.42, 0.004), 0, 0.05, s * 0.55); P.put('cloth', c, box(1.2, 0.26, 0.5, 0.01), 0, 0.23, s * 0.55, 0, 0, 0, 0.7); P.put('cloth', c, puff(1.18, 0.13, 0.48, 7, 0.02, 0, 8), 0, 0.4, s * 0.54); for (let i = 0; i < 6; i++) P.put('cloth', c, puff(0.195, 0.56, 0.11, 3.4, 0, 0, 5), -0.49 + i * 0.196, 0.75, s * 0.745, s * -0.05); P.put('metal', C.chrome, box(1.2, 0.022, 0.13, 0.006), 0, 1.035, s * 0.755); }
      P.put('paint', C.ivory, box(1.1, 0.032, 0.6, 0.014), 0, 0.744, 0); P.put('metal', C.chrome, box(1.108, 0.02, 0.608, 0.004), 0, 0.744, 0); P.put('metal', C.steel, lathe([[0, 0], [0.2, 0], [0.2, 0.012], [0.04, 0.04], [0.035, 0.7], [0.12, 0.728]], 14)); P.put('metal', C.chrome, box(0.1, 0.1, 0.06, 0.008), 0.42, 0.81, -0.18); P.put('plain', [0.4, 0.05, 0.03], lathe([[0, 0], [0.026, 0], [0.028, 0.1], [0.01, 0.135], [0.01, 0.15], [0, 0.151]], 10), 0.32, 0.76, -0.2);
    },
    bar(P, [L], v) {
      const c = [C.walnut, C.cherry, C.oak][v % 3], n = Math.max(2, Math.round(L / 0.62)), w = L / n; P.put('wood', c, box(L, 0.94, 0.56, 0.006), 0, 0.51, -0.03, 0, 0, 0, 0.75); P.put('wood', c, box(L, 0.09, 0.6, 0.01), 0, 0.045, -0.01, 0, 0, 0, 0.6); for (let i = 0; i < n; i++) { const x = -L / 2 + w * (i + 0.5); P.put('wood', c, box(w - 0.03, 0.74, 0.03, 0.01), x, 0.53, 0.255); P.put('wood', c, box(w - 0.2, 0.52, 0.02, 0.012), x, 0.53, 0.272, 0, 0, 0, 0.8); } for (let i = 0; i <= n; i++) P.put('wood', c, box(0.06, 0.86, 0.045, 0.012), clamp(-L / 2 + w * i, -L / 2 + 0.03, L / 2 - 0.03), 0.53, 0.262, 0, 0, 0, 1.1);
      P.put('wood', c, box(L + 0.1, 0.052, 0.74, 0.022), 0, 1.034, 0, 0, 0, 0, 1.15); P.put('wood', c, box(L + 0.02, 0.05, 0.62, 0.016), 0, 0.985, 0.0, 0, 0, 0, 0.8); P.put('metal', C.brass, tube([[-L / 2 + 0.02, 0.2, 0.345], [L / 2 - 0.02, 0.2, 0.345]], 0.02, 8)); for (let i = 0; i <= n; i++) P.put('metal', C.brass, tube([[0, 0.2, 0.345], [0, 0.17, 0.27]], 0.01, 5), clamp(-L / 2 + w * i, -L / 2 + 0.05, L / 2 - 0.05), 0, 0);
    },
    pool(P, a, v) {
      const c = [C.walnut, C.cherry][v % 2]; P.put('wood', c, box(2.02, 0.16, 1.02, 0.01), 0, 0.68, 0, 0, 0, 0, 0.8); P.put('cloth', C.felt, box(2.0, 0.02, 1.0, 0.002), 0, 0.79, 0); for (const s of [-1, 1]) { P.put('wood', c, box(2.2, 0.075, 0.11, 0.02), 0, 0.79, s * 0.545); P.put('wood', c, box(0.11, 0.075, 1.0, 0.02), s * 1.045, 0.79, 0); P.put('cloth', C.felt, box(1.86, 0.035, 0.04, 0.012), 0, 0.808, s * 0.475); P.put('cloth', C.felt, box(0.04, 0.035, 0.86, 0.012), s * 0.975, 0.808, 0); }
      for (const x of [-0.97, 0, 0.97]) for (const s of [-1, 1]) P.put('plain', C.black, lathe([[0, 0.002], [0.052, 0.002], [0.056, 0]], 12), x, 0.8285, s * (x ? 0.47 : 0.5)); for (const x of [-0.8, 0.8]) for (const s of [-1, 1]) P.put('wood', c, lathe([[0.05, 0], [0.065, 0.04], [0.045, 0.09], [0.075, 0.26], [0.085, 0.36], [0.05, 0.44], [0.075, 0.48], [0.075, 0.61]], 12), x, 0, s * 0.36); const B = [[0.55, 0.45, 0.06], [0.4, 0.04, 0.03], [0.05, 0.09, 0.3], [0.6, 0.58, 0.5], [0.03, 0.03, 0.03]]; for (let i = 0; i < 5; i++) P.put('metal', B[i], lathe([[0.004, -0.026], [0.018, -0.019], [0.026, 0], [0.018, 0.019], [0.004, 0.026]], 10), -0.6 + ((i * 7 + v) % 11) * 0.12, 0.827, -0.3 + ((i * 5 + v) % 7) * 0.1);
    },
    barber(P, a, v) { const c = [C.cWine, C.black, C.cGreen][v % 3]; P.put('metal', C.chrome, lathe([[0, 0], [0.29, 0], [0.3, 0.015], [0.26, 0.05], [0.09, 0.09], [0.075, 0.12], [0.075, 0.42], [0.16, 0.45]], 18)); P.put('cloth', c, puff(0.54, 0.15, 0.54, 6, 0.02, 0, 7), 0, 0.53, 0.01); P.put('cloth', c, puff(0.52, 0.6, 0.13, 5, 0, 0, 7), 0, 0.87, -0.245, -0.12); P.put('cloth', c, puff(0.28, 0.14, 0.09, 3, 0, 0, 5), 0, 1.2, -0.28, -0.12); for (const s of [-1, 1]) { P.put('metal', C.chrome, tube([[0, 0.48, -0.2], [0, 0.74, -0.2], [0, 0.77, -0.12], [0, 0.77, 0.2], [0, 0.72, 0.24], [0, 0.5, 0.24]], 0.014, 7), s * 0.3, 0, 0); P.put('cloth', c, puff(0.075, 0.05, 0.32, 4, 0, 0, 5), s * 0.3, 0.795, 0.03); } P.put('metal', C.chrome, tube([[-0.14, 0.45, 0.24], [-0.14, 0.2, 0.36], [0.14, 0.2, 0.36], [0.14, 0.45, 0.24]], 0.012, 6)); P.put('metal', C.steel, box(0.32, 0.014, 0.14, 0.004), 0, 0.2, 0.37, 0.25); },
    // a checkout: laminate front with a bumper rail, a worn belt between steel edges, the till with its keys and drawer
    checkout(P, a, v) {
      const c = [[0.44, 0.40, 0.32], [0.30, 0.34, 0.33], [0.42, 0.20, 0.12]][v % 3], top = [0.24, 0.23, 0.21]; P.put('paint', c, box(0.64, 0.80, 1.84, 0.012), 0, 0.47, 0); P.put('plain', C.black, box(0.58, 0.08, 1.76, 0.004), 0, 0.04, 0); for (const s of [-1, 1]) { P.put('plain', C.dark, box(0.025, 0.07, 1.86, 0.01), s * 0.33, 0.55, 0); P.put('metal', C.steel, box(0.012, 0.012, 1.86, 0.004), s * 0.344, 0.55, 0); for (let k = 0; k < 3; k++) P.put('paint', c, box(0.012, 0.36, 0.56, 0.006), s * 0.322, 0.30, -0.6 + k * 0.6, 0, 0, 0, 0.86); }
      P.put('paint', top, box(0.70, 0.032, 1.90, 0.010), 0, 0.884, 0); P.put('plain', C.black, box(0.46, 0.012, 1.22, 0.004), 0, 0.904, -0.27); for (let k = 0; k < 13; k++) P.put('plain', C.dark, box(0.455, 0.002, 0.006, 0.0005), 0, 0.911, -0.84 + k * 0.095); for (const s of [-1, 1]) P.put('metal', C.steel, box(0.022, 0.022, 1.26, 0.005), s * 0.243, 0.908, -0.27); for (const q of [-0.89, 0.355]) P.put('metal', C.steel, lathe([[0.014, -0.23], [0.014, 0.23]], 10), 0, 0.902, q, 0, 0, PI / 2); P.put('plain', C.red, box(0.035, 0.035, 0.40, 0.008), 0, 0.93, -0.55, 0, PI / 2 - 0.12);
      P.put('plain', [0.36, 0.34, 0.29], box(0.38, 0.11, 0.38, 0.012), 0.02, 0.955, 0.70); P.put('plain', C.dark, box(0.31, 0.004, 0.012, 0.001), 0.02, 0.945, 0.508); P.put('metal', C.steel, lathe([[0.011, 0], [0.011, 0.006], [0, 0.007]], 10), 0.14, 0.965, 0.51, -PI / 2); P.put('plain', [0.32, 0.30, 0.26], box(0.35, 0.05, 0.24, 0.012), 0.02, 1.035, 0.64, 0.32); for (let r = 0; r < 4; r++) for (let q = 0; q < 6; q++) P.put('plain', q > 4 ? (r ? [0.36, 0.26, 0.06] : C.red) : [0.52, 0.50, 0.44], box(0.030, 0.014, 0.030, 0.004), -0.09 + q * 0.042 + (q > 4 ? 0.012 : 0), 1.076 - (r - 1.5) * -0.0135, 0.64 + (r - 1.5) * -0.042, 0.32);
      P.put('plain', [0.36, 0.34, 0.29], box(0.36, 0.15, 0.09, 0.014), 0.02, 1.115, 0.81); P.put('plain', [0.03, 0.07, 0.05], box(0.24, 0.055, 0.006, 0.002), 0.05, 1.135, 0.763); P.put('plain', [0.58, 0.56, 0.50], box(0.055, 0.09, 0.002, 0.0005), -0.11, 1.22, 0.79, -0.3); P.put('plain', C.dark, box(0.075, 0.03, 0.14, 0.010), -0.24, 0.925, 0.48, 0.12); P.put('metal', C.steel, tube([[0.30, 0.90, 0.42], [0.30, 1.06, 0.42], [0.30, 1.06, 0.88], [0.30, 0.90, 0.88]], 0.008, 7));
    },
    // a drinks machine: goods on wire shelves behind a door, coin slot, buttons, the hatch at the bottom
    vending(P, a, v) {
      const c = [C.red, [0.04, 0.10, 0.24], [0.05, 0.17, 0.09]][v % 3]; P.put('paint', c, box(0.95, 1.80, 0.70, 0.020), 0, 0.95, -0.02); P.put('plain', C.black, box(0.86, 0.06, 0.62, 0.004), 0, 0.03, -0.02); P.put('plain', C.dark, box(0.63, 1.24, 0.03, 0.010), -0.12, 1.12, 0.335); for (let k = 0; k < 5; k++) { P.put('metal', C.steel, box(0.57, 0.014, 0.05, 0.004), -0.12, 0.58 + k * 0.235, 0.355); for (let q = 0; q < 6; q++) if ((v * 5 + k * 7 + q * 3) % 5) { const col = [C.red, [0.42, 0.36, 0.08], [0.06, 0.20, 0.10], [0.05, 0.12, 0.30], [0.44, 0.42, 0.37]][(k * 2 + q + v) % 5]; P.put('metal', col, lathe([[0, 0], [0.027, 0], [0.031, 0.006], [0.031, 0.105], [0.025, 0.118], [0, 0.116]], 10), -0.36 + q * 0.096, 0.588 + k * 0.235, 0.36); } }
      for (const s of [-1, 1]) P.put('metal', C.steel, box(0.022, 1.28, 0.06, 0.006), -0.12 + s * 0.325, 1.12, 0.355); for (const y of [0.48, 1.76]) P.put('metal', C.steel, box(0.67, 0.022, 0.06, 0.006), -0.12, y, 0.355); P.put('plain', [0.50, 0.47, 0.40], box(0.90, 0.10, 0.012, 0.004), 0, 1.80, 0.333); P.put('plain', C.black, box(0.16, 0.66, 0.014, 0.006), 0.355, 1.20, 0.335); for (let k = 0; k < 8; k++) P.put('plain', [0.46, 0.44, 0.39], box(0.045, 0.030, 0.012, 0.004), 0.325 + (k % 2) * 0.06, 1.46 - ((k / 2) | 0) * 0.055, 0.345); P.put('metal', C.steel, box(0.09, 0.10, 0.02, 0.006), 0.355, 1.10, 0.342); P.put('plain', C.black, box(0.006, 0.05, 0.006, 0.001), 0.355, 1.11, 0.353); P.put('plain', C.black, box(0.52, 0.20, 0.02, 0.010), -0.12, 0.30, 0.330); P.put('metal', C.steel, box(0.48, 0.15, 0.012, 0.005), -0.12, 0.31, 0.343, 0.14);
    },
    // a shop dummy: a turned torso in what is left of the season's clothes, a smooth head, a cap where an arm goes on
    dummy(P, a, v) {
      const skin = [[0.60, 0.56, 0.48], [0.50, 0.40, 0.30], [0.62, 0.60, 0.57]][v % 3], c = CLOTHS[v % 6], c2 = CLOTHS[(v + 3) % 6], el = (pts, n = 22) => lathe(pts, n, 1, 0.66);
      P.put('metal', C.steel, lathe([[0, 0], [0.19, 0], [0.195, 0.008], [0.18, 0.016], [0.03, 0.022], [0.017, 0.04], [0.017, 0.80], [0, 0.80]], 22)); P.put('metal', C.steel, lathe([[0.017, 0], [0.028, 0.004], [0.028, 0.035], [0.017, 0.04]], 12), 0, 0.58, 0);
      P.put('cloth', c2, el([[0.165, 0.74], [0.172, 0.78], [0.168, 0.86], [0.160, 0.94], [0.140, 1.00], [0.130, 1.03]])); P.put('cloth', c, el([[0.166, 0.955], [0.162, 0.98], [0.142, 1.05], [0.140, 1.12], [0.158, 1.24], [0.172, 1.33], [0.176, 1.40], [0.150, 1.455], [0.085, 1.49], [0.066, 1.50]]));
      for (const s of [-1, 1]) { P.put('cloth', c, puff(0.115, 0.13, 0.115, 2.6, 0, 0, 7), s * 0.172, 1.385, 0, 0, 0, s * 0.3); P.put('plain', skin, lathe([[0, 0], [0.036, 0.002], [0.042, 0.02], [0.044, 0.09]], 14), s * 0.205, 1.285, 0, 0, 0, s * 0.18); } for (let k = 0; k < 4; k++) P.put('plain', C.ivory, box(0.011, 0.011, 0.005, 0.002), 0, 1.10 + k * 0.085, 0.098 + k * 0.006);
      P.put('plain', skin, el([[0.058, 1.47], [0.047, 1.51], [0.045, 1.56], [0.062, 1.585], [0.080, 1.62], [0.092, 1.68], [0.094, 1.74], [0.082, 1.80], [0.052, 1.84], [0, 1.852]], 24)); P.put('plain', skin, puff(0.022, 0.04, 0.03, 2.2, 0, 0, 5), 0, 1.69, 0.066); P.put('plain', skin, puff(0.055, 0.03, 0.03, 2.2, 0, 0, 5), 0, 1.615, 0.048);
    },
    // an old flatbed press: cast frame, inking rollers, the big flywheel, a tray of sheets
    press(P, a, v) {
      const c = [C.dark, C.cSlate, C.iron][v % 3]; for (const s of [-1, 1]) { P.put('paint', c, box(0.10, 0.92, 0.80, 0.03), s * 0.60, 0.52, 0); P.put('paint', c, box(0.14, 0.08, 0.90, 0.02), s * 0.60, 0.04, 0); P.put('paint', c, box(0.09, 0.42, 0.34, 0.04), s * 0.60, 1.12, -0.12); for (let k = 0; k < 3; k++) P.put('metal', C.brass, lathe([[0.03, 0], [0.034, 0.01], [0.022, 0.022], [0, 0.024]], 12), s * 0.652, 0.30 + k * 0.26, -0.25, 0, 0, -s * PI / 2); }
      P.put('paint', c, box(1.12, 0.10, 0.74, 0.02), 0, 0.72, 0); P.put('paint', c, box(1.12, 0.08, 0.10, 0.02), 0, 0.25, 0.28); P.put('paint', c, box(1.12, 0.08, 0.10, 0.02), 0, 0.25, -0.28); P.put('metal', C.steel, box(1.02, 0.03, 0.60, 0.006), 0, 0.785, 0.05); P.put('plain', C.black, box(0.80, 0.02, 0.44, 0.004), 0, 0.81, 0.08);
      const rl = (r, y, z, k, col) => P.put(k, col, lathe([[0.022, -0.58], [0.022, -0.53], [r, -0.525], [r, 0.525], [0.022, 0.53], [0.022, 0.58]], 20), 0, y, z, 0, 0, PI / 2); rl(0.20, 1.12, -0.12, 'metal', C.steel); rl(0.05, 0.90, 0.16, 'plain', C.black); rl(0.05, 0.90, 0.28, 'plain', C.black); rl(0.06, 1.36, -0.02, 'plain', C.dark); rl(0.045, 1.33, -0.22, 'metal', C.steel);
      P.put('metal', C.iron, lathe([[0.36, -0.03], [0.40, -0.03], [0.405, 0], [0.40, 0.03], [0.36, 0.03], [0.355, 0], [0.36, -0.03]], 34), 0.74, 0.86, 0, 0, 0, PI / 2); for (let k = 0; k < 3; k++) P.put('metal', C.iron, box(0.024, 0.74, 0.045, 0.008), 0.74, 0.86, 0, k * PI / 3); P.put('metal', C.iron, lathe([[0.06, -0.05], [0.06, 0.05], [0, 0.05]], 14), 0.74, 0.86, 0, 0, 0, PI / 2); P.put('wood', C.oak, lathe([[0.014, 0], [0.02, 0.03], [0.02, 0.10], [0.012, 0.12], [0, 0.12]], 10), 0.77, 1.14, 0, 0, 0, -PI / 2);
      P.put('wood', C.oak, box(0.92, 0.02, 0.36, 0.005), -0.05, 1.04, 0.36, 0.22); for (let k = 0; k < 5; k++) P.put('plain', [0.56 - k * 0.02, 0.53 - k * 0.02, 0.45 - k * 0.02], box(0.60, 0.004, 0.28, 0.001), -0.06 + (k % 2) * 0.012, 1.054 + k * 0.005, 0.355, 0.22, (k - 2) * 0.03);
    },
    // a fire hose wound on its drum, on a stand against the wall, the nozzle hung up beside it
    reel(P, a, v) {
      const hose = [[0.50, 0.40, 0.20], [0.42, 0.06, 0.04], [0.46, 0.44, 0.36]][v % 3], R = C.red; P.put('paint', R, box(0.46, 0.05, 0.34, 0.008), 0, 0.026, -0.08); for (const s of [-1, 1]) P.put('paint', R, tube([[s * 0.2, 0.04, -0.2], [s * 0.17, 0.4, -0.18], [s * 0.05, 0.75, -0.165]], 0.018, 8)); P.put('paint', R, box(0.36, 0.05, 0.03, 0.008), 0, 0.42, -0.18);
      const w = [[0.10, -0.115]]; for (let k = 0; k < 5; k++) for (let q = k ? 1 : 0; q <= 4; q++) { const t = q / 4 * PI; w.push([0.295 + Math.sin(t) * 0.022, -0.105 + k * 0.042 + (1 - Math.cos(t)) * 0.021]); } w.push([0.10, 0.115]); P.put('cloth', hose, lathe(w, 34), 0, 0.75, 0, PI / 2);
      for (const s of [-1, 1]) { P.put('paint', R, lathe([[0.075, 0], [0.335, 0], [0.345, 0.006], [0.345, 0.014], [0.335, 0.018], [0.29, 0.010], [0.10, 0.010], [0.075, 0.016]], 34), 0, 0.75, s > 0 ? 0.116 : -0.134, PI / 2); }
      P.put('metal', C.steel, lathe([[0, -0.19], [0.03, -0.19], [0.03, 0.15], [0.055, 0.155], [0.055, 0.175], [0.02, 0.19], [0, 0.19]], 16), 0, 0.75, 0, PI / 2); P.put('metal', C.steel, tube([[0, 0.75, 0.17], [0.10, 0.80, 0.175], [0.13, 0.815, 0.175], [0.13, 0.815, 0.25]], 0.010, 7));
      P.put('cloth', hose, tube([[0.30, 0.80, 0.03], [0.33, 0.66, 0.05], [0.30, 0.42, 0.07], [0.245, 0.30, 0.08], [0.215, 0.42, 0.08], [0.215, 0.50, 0.08]], 0.018, 8)); P.put('metal', C.brass, lathe([[0.018, 0], [0.024, 0.01], [0.024, 0.04], [0.016, 0.05], [0.013, 0.17], [0.018, 0.175], [0.018, 0.19], [0.010, 0.19]], 12), 0.215, 0.50, 0.08);
    },
    cabinet(P, [w, h, steel], v) {
      if (h > 1.7) { // a wardrobe
        const c = WOODS[v % 4]; P.put('wood', c, box(w, h - 0.08, 0.5, 0.008), 0, h / 2, -0.02, 0, 0, 0, 0.85); P.put('wood', c, box(w, 0.045, 0.55, 0.016), 0, h - 0.022, 0); P.put('wood', c, box(w, 0.07, 0.52, 0.01), 0, 0.035, 0, 0, 0, 0, 0.75); for (const s of [-1, 1]) { const x = s * w / 4, q = w / 2; P.put('wood', c, box(q - 0.012, h - 0.16, 0.024, 0.006), x, h / 2 + 0.01, 0.242); for (const [y, hh] of [[h * 0.72, h * 0.36], [h * 0.29, h * 0.36]]) P.put('wood', c, box(q - 0.13, hh, 0.014, 0.01), x, y, 0.256, 0, 0, 0, 0.82); P.put('metal', C.brass, lathe([[0.006, 0], [0.006, 0.012], [0.015, 0.02], [0.012, 0.03], [0, 0.031]], 8), s * 0.035, h * 0.5, 0.253, PI / 2); } return;
      }
      const c = steel ? [C.office, C.army, C.locker, C.dark][v % 4] : WOODS[v % 4], m = steel ? 'paint' : 'wood', n = Math.max(2, Math.round(h / 0.33)), k = w > 0.8 ? 2 : 1; P.put(m, c, box(w, h - 0.03, 0.53, 0.007), 0, h / 2 + 0.01, -0.01, 0, 0, 0, 0.88); P.put('plain', C.black, box(w - 0.03, 0.04, 0.48, 0.003), 0, 0.02, -0.01);
      for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const H = (h - 0.08) / n, W2 = (w - 0.03) / k, x = -w / 2 + 0.015 + W2 * (j + 0.5), y = 0.055 + H * (i + 0.5), out = (v * 3 + i * 5 + j) % 9 === 0 ? 0.03 : 0; P.put(m, c, box(W2 - 0.01, H - 0.012, 0.022, 0.006), x, y, 0.255 + out * 0.3); P.put('metal', C.chrome, box(0.1, 0.018, 0.018, 0.006), x, y + H * 0.12, 0.27 + out * 0.3, 0, 0, 0, 0.8); if (steel) { P.put('metal', C.steel, box(0.075, 0.035, 0.004, 0.001), x, y + H * 0.3, 0.2665 + out * 0.3); P.put('plain', [0.55, 0.52, 0.43], box(0.062, 0.024, 0.002, 0.0005), x, y + H * 0.3, 0.269 + out * 0.3); } }
    },
    cupboard(P, a, v) { const c = [C.cream, C.sage, C.oak, C.white, C.pine][v % 5], m = v % 5 === 2 || v % 5 === 4 ? 'wood' : 'paint'; P.put(m, c, box(0.585, 0.6, 0.31, 0.005), 0, 0, -0.012, 0, 0, 0, 0.85); for (const s of [-1, 1]) { P.put(m, c, box(0.284, 0.585, 0.018, 0.005), s * 0.146, 0, 0.153); P.put(m, c, box(0.19, 0.46, 0.012, 0.004), s * 0.146, 0, 0.16, 0, 0, 0, 0.8); P.put('metal', C.steel, tube([[0, -0.045, 0], [0, -0.045, 0.02], [0, 0.045, 0.02], [0, 0.045, 0]], 0.005, 5), s * 0.03, -0.18, 0.162); } },
    // cloth hanging in folds from a rail; the origin is its top
    curtain(P, [h], v) {
      const c = CLOTHS[(v >> 1) % 6], N = 22, M = 7, p = [], n = [], u = [], i = [], f = (x, y) => { const t = y / h, w = 1 - 0.18 * Math.sin(t * 2.4); return [x * 0.42 * w + Math.sin(t * 3 + v) * 0.012, -y, Math.sin((x + 0.5) * 6 * 6.2832 + v) * (0.016 + 0.012 * t) + Math.sin(t * 5 + v) * 0.006]; };
      for (let r = 0; r <= M; r++) for (let q = 0; q <= N; q++) { const x = q / N - 0.5, y = r / M * h * (r === M ? 1 + Math.sin(q * 1.7 + v) * 0.012 : 1), a = f(x, y), b = f(x + 0.01, y), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[2]) || 1; p.push(...a); n.push(-d[2] / l, 0, d[0] / l); u.push(x * 0.8, y); }
      for (let r = 0; r < M; r++) for (let q = 0; q < N; q++) { const a = r * (N + 1) + q, b = a + N + 1; i.push(a, b, b + 1, a, b + 1, a + 1); }
      P.put('cloth', c, { p, n, u, i }); const n2 = n.map(k => -k), i2 = []; for (let k = 0; k < i.length; k += 3) i2.push(i[k], i[k + 2], i[k + 1]); P.put('cloth', c, { p, n: n2, u, i: i2 }, 0, 0, -0.002, 0, 0, 0, 0.8);
      P.put('metal', C.brass, tube([[-0.24, 0.012, 0], [0.24, 0.012, 0]], 0.011, 7));
    },
    // a picture: a mitred frame, a mount, and a small painted scene
    frame(P, [w, h, pic], v) {
      const c = [C.walnut, C.oak, C.black, C.brass][v % 4], t = 0.035; for (const s of [-1, 1]) { P.put(v % 4 === 3 ? 'metal' : 'wood', c, box(w + t * 2, t, 0.03, 0.009), 0, s * (h / 2 + t / 2), 0.0); P.put(v % 4 === 3 ? 'metal' : 'wood', c, box(t, h, 0.03, 0.009), s * (w / 2 + t / 2), 0, 0); }
      P.put('plain', [0.55, 0.52, 0.44], box(w, h, 0.006, 0.001), 0, 0, 0); const r = Z.rng(v * 31 + pic * 7), W2 = w - 0.1, H2 = h - 0.1, sky = [[0.30, 0.36, 0.40], [0.45, 0.32, 0.20], [0.24, 0.30, 0.34], [0.42, 0.40, 0.32], [0.33, 0.24, 0.24]][pic % 5], land = [[0.13, 0.16, 0.08], [0.20, 0.13, 0.07], [0.10, 0.14, 0.12], [0.24, 0.20, 0.10], [0.12, 0.09, 0.10]][pic % 5];
      P.put('plain', sky, box(W2, H2, 0.002, 0.0005), 0, 0, 0.004); for (let k = 0; k < 3; k++) { const N = 10, y0 = -H2 * (0.02 + k * 0.15), p = [], n = [], u = [], i = []; for (let q = 0; q <= N; q++) { const x = -W2 / 2 + W2 * q / N, y = y0 + (Z.N1(q * 0.5 + r() * 0.2, k * 7 + v) - 0.5) * H2 * 0.28; p.push(x, y, 0, x, -H2 / 2, 0); n.push(0, 0, 1, 0, 0, 1); u.push(x, y, x, 0); if (q < N) { const a = q * 2; i.push(a + 1, a + 2, a, a + 1, a + 3, a + 2); } } const m = 1.5 - k * 0.45; P.put('plain', [land[0] * m + 0.02 * (2 - k), land[1] * m + 0.02 * (2 - k), land[2] * m + 0.03 * (2 - k)], { p, n, u, i }, 0, 0, 0.0055 + k * 0.0006); }
    },
    bag(P, a, v) { P.put('plain', v % 3 ? C.black : [0.05, 0.06, 0.05], puff(0.5, 0.36, 0.46, 2.4, 0.02, 0.09, 9), 0, 0.165, 0); P.put('plain', C.black, lathe([[0.05, 0], [0.018, 0.035], [0.05, 0.1], [0.03, 0.105], [0, 0.05]], 8), 0.01, 0.33, 0.01, 0.2); },
    // the small loose things (physics.js); the origin is the middle of the base
    bottle(P, a, v) { const g = [[0.05, 0.10, 0.05], [0.15, 0.07, 0.025], [0.30, 0.36, 0.36], [0.06, 0.12, 0.14]][v % 4]; P.put('metal', g, lathe([[0, 0], [0.034, 0], [0.038, 0.006], [0.038, 0.17], [0.03, 0.2], [0.014, 0.232], [0.013, 0.295], [0.016, 0.297], [0.016, 0.306], [0, 0.306]], 14)); P.put('plain', [[0.5, 0.45, 0.32], [0.38, 0.08, 0.05], [0.12, 0.2, 0.34]][v % 3], lathe([[0.0386, 0.05], [0.0386, 0.13]], 14)); },
    can(P, a, v) { const c = [[0.42, 0.06, 0.04], [0.07, 0.20, 0.36], [0.46, 0.34, 0.06], [0.12, 0.27, 0.10]][v % 4]; P.put('paint', c, lathe([[0.036, 0.008], [0.036, 0.112]], 14)); P.put('metal', C.steel, lathe([[0, 0.003], [0.033, 0.003], [0.036, 0], [0.0372, 0.004], [0.036, 0.008]], 14)); P.put('metal', C.steel, lathe([[0.036, 0.112], [0.0372, 0.117], [0.035, 0.12], [0.032, 0.116], [0, 0.116]], 14)); },
    jar(P, a, v) { P.put('metal', [[0.34, 0.30, 0.20], [0.28, 0.12, 0.06], [0.16, 0.18, 0.08]][v % 3], lathe([[0, 0], [0.044, 0], [0.05, 0.01], [0.05, 0.105], [0.04, 0.125], [0.04, 0.132]], 14)); P.put('metal', [C.brass, C.steel, C.red][v % 3], lathe([[0.042, 0.13], [0.045, 0.133], [0.045, 0.154], [0.041, 0.158], [0, 0.158]], 14)); },
    mug(P, a, v) { const c = [C.white, C.cSlate, C.cream, C.cRust][v % 4]; P.put('paint', c, lathe([[0, 0], [0.036, 0], [0.041, 0.006], [0.043, 0.09], [0.041, 0.094], [0.038, 0.09], [0.036, 0.012], [0, 0.01]], 16)); P.put('paint', c, tube([[0.04, 0.075, 0], [0.062, 0.074, 0], [0.071, 0.055, 0], [0.066, 0.034, 0], [0.04, 0.022, 0]], 0.0055, 6)); },
    book(P, a, v) { const c = [[0.20, 0.05, 0.04], [0.06, 0.10, 0.17], [0.09, 0.13, 0.07], [0.22, 0.15, 0.07]][v % 4]; P.put('plain', [0.55, 0.50, 0.38], box(0.145, 0.218, 0.03, 0.001), 0.003, 0.115, 0); for (const s of [-1, 1]) P.put('cloth', c, box(0.158, 0.23, 0.004, 0.0015), 0, 0.115, s * 0.0175); P.put('cloth', c, box(0.006, 0.23, 0.036, 0.0025), -0.077, 0.115, 0); },
    // a cardboard box, taped or with its flaps up
    box(P, a, v) { const c = [0.33, 0.22, 0.12], up = v % 3 === 0; P.put('cloth', c, box(0.38, 0.3, 0.3, 0.005), 0, 0.15, 0); if (up) for (const s of [-1, 1]) { P.put('cloth', c, box(0.37, 0.004, 0.14, 0.001), 0, 0.3 + 0.035, s * 0.205, s * 0.55, 0, 0, 1.15); P.put('cloth', c, box(0.13, 0.004, 0.29, 0.001), s * 0.24, 0.31, 0, 0, 0, s * 0.35, 1.05); } if (up) P.put('plain', [0.03, 0.02, 0.012], box(0.35, 0.002, 0.27, 0.0005), 0, 0.3015, 0); else { P.put('plain', [0.44, 0.34, 0.20], box(0.382, 0.003, 0.05, 0.001), 0, 0.301, 0); for (const s of [-1, 1]) P.put('plain', [0.44, 0.34, 0.20], box(0.002, 0.07, 0.05, 0.0005), s * 0.191, 0.266, 0); } P.put('plain', [0.52, 0.5, 0.44], box(0.09, 0.06, 0.002, 0.0005), 0.08, 0.17, 0.151); },
    // what loot comes in: a canvas duffel, a wooden supply box, a moulded hard case
    duffel(P, a, v) {
      const c = [[0.17, 0.16, 0.09], [0.10, 0.12, 0.13], [0.22, 0.16, 0.09]][v % 3], d = [0.05, 0.045, 0.03]; P.put('cloth', c, puff(0.56, 0.27, 0.3, 3.2, 0.025, 0.035, 9), 0, 0.128, 0); for (const s of [-1, 1]) { P.put('cloth', d, puff(0.05, 0.2, 0.23, 3, 0, 0, 5), s * 0.262, 0.12, 0); const q = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * PI; q.push([-Math.cos(t) * 0.105, 0.2 + Math.sin(t) * (0.115 - s * 0.02), s * (0.095 - Math.sin(t) * 0.05)]); } P.put('cloth', d, tube(q, 0.0095, 6)); for (const x of [-0.105, 0.105]) P.put('cloth', d, puff(0.034, 0.18, 0.02, 5, 0, 0, 3), x, 0.13, s * 0.142); }
      P.put('metal', C.brass, box(0.4, 0.004, 0.012, 0.0015), 0, 0.243, 0); P.put('cloth', c, puff(0.24, 0.13, 0.07, 4, 0, 0, 5), 0, 0.105, 0.145, 0, 0, 0, 0.9); P.put('metal', C.steel, box(0.022, 0.03, 0.006, 0.002), 0, 0.145, 0.182);
    },
    lootbox(P, a, v) {
      const c = [C.pine, C.army, C.grey][v % 3], m = v % 3 === 1 ? 'paint' : 'wood', w = 0.5, h = 0.3, d = 0.35; P.put('plain', C.black, box(w - 0.04, h - 0.03, d - 0.04, 0.002), 0, h / 2, 0); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { P.put(m, c, box(w, 0.086, 0.018, 0.004), 0, 0.05 + i * 0.09, s * (d / 2 - 0.009), 0, 0, 0, 0.9 + ((i + v) % 3) * 0.08); P.put(m, c, box(0.018, 0.086, d - 0.036, 0.004), s * (w / 2 - 0.009), 0.05 + i * 0.09, 0, 0, 0, 0, 0.88 + ((i + v) % 2) * 0.1); }
      for (let i = 0; i < 3; i++) P.put(m, c, box(w + 0.012, 0.018, 0.115, 0.004), 0, h - 0.008, -0.119 + i * 0.119, 0, 0, 0, 1 + ((i * 2 + v) % 3) * 0.07); for (const x of [-0.17, 0.17]) { for (const s of [-1, 1]) P.put('metal', C.iron, box(0.03, h - 0.03, 0.004, 0.001), x, h / 2, s * (d / 2 + 0.002)); P.put('metal', C.iron, box(0.03, 0.004, d + 0.004, 0.001), x, h + 0.003, 0); } P.put('metal', C.steel, box(0.05, 0.06, 0.012, 0.003), 0, h - 0.05, d / 2 + 0.006); for (const s of [-1, 1]) P.put('cloth', C.cTan, tube([[s * w / 2, 0.19, -0.07], [s * (w / 2 + 0.03), 0.165, 0], [s * w / 2, 0.19, 0.07]], 0.008, 6));
    },
    hardcase(P, a, v) {
      const c = [[0.20, 0.17, 0.09], [0.035, 0.036, 0.04], [0.10, 0.13, 0.08]][v % 3]; P.put('plain', c, box(0.6, 0.12, 0.4, 0.022), 0, 0.062, 0); P.put('plain', c, box(0.6, 0.09, 0.4, 0.022), 0, 0.173, 0, 0, 0, 0, 1.08); P.put('plain', C.black, box(0.586, 0.01, 0.386, 0.002), 0, 0.125, 0); for (const x of [-0.24, -0.08, 0.08, 0.24]) { P.put('plain', c, box(0.05, 0.02, 0.36, 0.008), x, 0.214, 0, 0, 0, 0, 0.9); P.put('plain', c, box(0.05, 0.19, 0.014, 0.006), x, 0.115, -0.2, 0, 0, 0, 0.9); }
      for (const x of [-0.19, 0.19]) { P.put('metal', C.steel, box(0.055, 0.07, 0.016, 0.005), x, 0.128, 0.203); P.put('plain', C.black, box(0.035, 0.03, 0.01, 0.003), x, 0.112, 0.213); } P.put('plain', C.black, tube([[-0.07, 0.105, 0.2], [-0.065, 0.105, 0.232], [0.065, 0.105, 0.232], [0.07, 0.105, 0.2]], 0.011, 7)); for (const x of [-0.285, 0.285]) for (const z of [-0.185, 0.185]) P.put('plain', C.black, box(0.05, 0.05, 0.05, 0.012), x, 0.026, z);
    },
    // a sack filled with earth: flat where it lies on the next one, its mouth tied off
    sandbag(P, a, v) { const c = [[0.27, 0.215, 0.135], [0.235, 0.20, 0.13], [0.20, 0.19, 0.12], [0.30, 0.25, 0.17]][v % 4], s = 1 + ((v * 5) % 4 - 1.5) * 0.02; P.put('cloth', c, puff(0.6 * s, 0.27, 0.40, 3.0, 0.012, 0.03, 8), 0, 0.132, 0); P.put('cloth', c, puff(0.09, 0.05, 0.26, 2.4, 0, 0, 4), 0.305, 0.115, 0, 0, 0, 0, 0.85); P.put('cloth', [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], puff(0.02, 0.012, 0.36, 3, 0, 0, 3), 0.255, 0.215, 0, 0, 0, -0.5); P.put('cloth', c, puff(0.07, 0.04, 0.22, 2.4, 0, 0, 4), -0.30, 0.12, 0, 0, 0, 0, 0.8); },
  };
  F.kinds = K;

  // ---------------------------------------------------------------- giving a piece its shape
  const made = new Map(), VAR = 12;
  F.geos = (kind, args = [], v = 0) => { const k = kind + '|' + args.map(a => typeof a === 'number' ? a.toFixed(3) : String(a)).join() + '|' + v; let g = made.get(k); if (!g) { if (made.size > 900) made.delete(made.keys().next().value); const P = piece(); K[kind](P, args, v); g = P.bake(); made.set(k, g); } return g; };
  // lengths fall into 10 cm steps before a shape is made, so a town's counters share a few dozen shapes; the rest is stretched
  const LONG = { shelf: 0, counter: 0, bench: 0, bar: 0 };
  F.dress = (obj, x, z) => {
    if (!F.on || !obj || !W().T || !W().T.veneer) return false; const f = obj.userData.f, seed = Math.abs(Math.floor(x * 7.3) * 31 + Math.floor(z * 5.9) * 17 + Math.floor((x + z) * 3.1)) | 0, v = seed % VAR, m = MT();
    if (f && K[f[0]]) {
      const args = f[1].slice(); let sx = 1; if (f[0] in LONG) { const L = Math.max(0.4, Math.round(args[0] * 10) / 10); sx = args[0] / L; args[0] = L; }
      for (const c of obj.children.slice()) obj.remove(c); for (const [g, k] of F.geos(f[0], args, v)) { const q = new Z.S.Mesh(g, m[k]); q.scale.x = sx; obj.add(q); } obj.userData.furn = f[0]; return true;
    }
    // anything else built of boxes: the same boxes with their edges broken, so light catches them
    for (const c of obj.children) { const b = c.geometry && c.geometry.userData.box; if (!b || Math.min(b[0], b[1], b[2]) < 0.012) continue; const o = c.geometry; c.geometry = F.eased(b); if (!o.userData.shared) o.dispose(); }
    return false;
  };
  const easedG = new Map();
  F.eased = ([w, h, d, k]) => { const key = [w, h, d, k].map(q => q.toFixed(3)).join(); let g = easedG.get(key); if (!g) { if (easedG.size > 900) easedG.delete(easedG.keys().next().value); const s = box(w, h, d, Math.min(0.012, 0.18 * Math.min(w, h, d))); g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new Z.S.Float32BufferAttribute(s.n, 3)); g.setAttribute('uv', new Z.S.Float32BufferAttribute(s.u.map(q => q * k), 2)); g.setIndex(s.i); g.userData.shared = true; easedG.set(key, g); } return g; };
  F.loot = (tier) => { if (!F.on || !W().T || !W().T.veneer) return null; const g = new Z.S.Group(); for (const [q, m] of F.loose(tier >= 2 ? 'hardcase' : tier === 1 ? 'lootbox' : 'duffel', (Math.random() * 12) | 0)) { const o = new Z.S.Mesh(q, m); o.castShadow = o.receiveShadow = true; g.add(o); } return g; };

  // a fitting that stands in a room's own group (cupboards, curtains, pictures): the building joins these into its walls' batch
  F.set = (g, kind, args, x, y, z, ry, rz, wx, wz) => {
    if (!F.on || !W().T || !W().T.veneer) return false; const v = Math.abs(Math.floor(wx * 7.3 + wz * 5.9 + (kind === 'cupboard' || kind === 'curtain' ? 0 : x * 3.7 + z * 2.3))) % VAR, m = MT();
    for (const [q, k] of F.geos(kind, args, v)) { const o = new Z.S.Mesh(q, m[k]); o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.castShadow = false; o.receiveShadow = true; g.add(o); } return true;
  };
  // the loose chairs and stools (physics.js)
  F.loose = (kind, v) => F.on && W().T && W().T.veneer ? F.geos(kind, [], v % VAR).map(([q, k]) => [q, MT()[k]]) : null;

  // ---------------------------------------------------------------- walls, floors, ceilings and rugs
  const fins = new Map();
  const surf = (map, col, o = {}) => { const k = map + col.join(); let m = fins.get(k); if (!m) { const T = W().T; m = neutral(map, map + 'N', Object.assign({ vertexColors: false, roughness: 0.92 }, o), 'fin'); m.color.r *= col[0]; m.color.g *= col[1]; m.color.b *= col[2]; if (Z.Ground) m._walk = Z.Ground.fromMap(map); void T; if (map === 'wallPaint' || map === 'wallDado') m._storey = true; fins.set(k, m); } return m; };
  const HOME = [[0.55, 0.47, 0.33], [0.33, 0.36, 0.23], [0.33, 0.37, 0.36], [0.47, 0.27, 0.18], [0.55, 0.50, 0.40], [0.48, 0.36, 0.15], [0.40, 0.31, 0.29]];
  const KIND = {
    home: { paint: HOME, paper: 0.55, floors: ['wood', 'wood', 'wood', 'carpet'], rug: true },
    ward: { dado: [[0.44, 0.52, 0.40], [0.42, 0.48, 0.45], [0.54, 0.49, 0.36]], floors: [[0.40, 0.42, 0.38], [0.46, 0.43, 0.35], [0.33, 0.39, 0.37]], tiles: true },
    school: { dado: [[0.55, 0.50, 0.35], [0.45, 0.50, 0.38], [0.52, 0.42, 0.32]], floors: [[0.42, 0.37, 0.27], [0.34, 0.36, 0.33], [0.40, 0.30, 0.22]], tiles: true },
    law: { dado: [[0.42, 0.42, 0.37], [0.48, 0.43, 0.32], [0.37, 0.40, 0.30]], floors: [[0.31, 0.32, 0.32], [0.36, 0.33, 0.28]], tiles: true },
    office: { paint: [[0.54, 0.49, 0.38], [0.45, 0.44, 0.38], [0.49, 0.41, 0.29]], floors: ['carpetG', [0.38, 0.37, 0.33], 'carpetG'], tiles: true },
    shop: { paint: [[0.55, 0.49, 0.36], [0.45, 0.47, 0.37], [0.54, 0.42, 0.26], [0.42, 0.45, 0.43]], floors: [[0.46, 0.41, 0.32], [0.42, 0.42, 0.39], [0.38, 0.33, 0.26]], tiles: true },
    eat: { dado: [[0.56, 0.46, 0.30], [0.50, 0.33, 0.24], [0.42, 0.50, 0.44]], floors: ['check', 'check', [0.40, 0.30, 0.20]] },
    work: { paint: [[0.42, 0.39, 0.32], [0.35, 0.37, 0.31]], floors: ['concrete'], bare: true },
  };
  const USE = {
    hospital: 'ward', vetclinic: 'ward', pharmacy: 'ward', school: 'school', library: 'office', recenter: 'school', police: 'law', courthouse: 'law', townhall: 'law', firehouse: 'law', office: 'office', bank: 'office', store: 'shop', grocery: 'shop', bodega: 'shop', department: 'shop', general: 'shop', sporting: 'shop',
    pawn: 'shop', bait: 'shop', hardware: 'shop', laundromat: 'shop', barber: 'eat', diner: 'eat', fastfood: 'eat', tavern: 'home', autoshop: 'work', printshop: 'work', depot: 'law', garage: 'work', storage: 'work', carwash: 'work', warehouse: 'work',
  };
  F.kindOf = (use) => USE[use] || 'home';
  F.finish = (use, seed) => {
    const w = W(), M = w.M; if (!F.on || !w.T || !w.T.wallPaint) return null; const n = F.kindOf(use), k = KIND[n], r = Z.rng((seed | 0) ^ 0x2f6b), pick = (a) => a[(r() * a.length) | 0], walls = [];
    for (let i = 0; i < 3; i++) walls.push(k.dado ? surf('wallDado', k.dado[(i + (seed & 3)) % k.dado.length]) : k.paper && r() < k.paper ? M.plaster[(r() * 3) | 0] : surf('wallPaint', pick(k.paint)));
    const fl = (q) => Array.isArray(q) ? surf('lino', [q[0] * 0.62, q[1] * 0.58, q[2] * 0.5], { roughness: 0.6 }) : q === 'wood' ? M.floor : q === 'carpet' ? surf('weave', pick([C.cTan, C.cGrey, C.cOlive]), { roughness: 1 }) : q === 'carpetG' ? surf('weave', pick([[0.13, 0.15, 0.17], [0.19, 0.17, 0.13], [0.11, 0.14, 0.12]]), { roughness: 1 }) : q === 'check' ? M.tile : M.concrete;
    return { kind: n, walls, floors: [0, 1, 2, 3].map(() => fl(pick(k.floors))), ground: fl(pick(k.floors)), ceiling: k.tiles ? surf('acoustic', [0.56, 0.54, 0.48]) : k.bare ? M.concrete : M.ceiling, rug: !!k.rug, wet: surf('lino', pick([[0.28, 0.22, 0.14], [0.17, 0.20, 0.16], [0.29, 0.26, 0.20]]), { roughness: 0.58 }), check: M.tile };
  };
  // a rug's top shows one of the four on the sheet; it keeps the plain slab's shape
  let rugM = null;
  F.rug = (mesh, x, z, fin) => { const T = W().T; if (!F.on || !T || !T.rugs) return; if (!fin.rug) { mesh.parent.remove(mesh); return; } /* rugs are for homes */ if (!rugM) rugM = new THREE.MeshStandardMaterial({ map: T.rugs, normalMap: T.rugsN, roughness: 1, alphaTest: 0.5 }); const g = mesh.geometry, uv = g.attributes.uv, i = Math.abs((x * 13 + z * 7) | 0) % 4, ox = (i & 1) * 0.5, oy = i > 1 ? 0 : 0.5; for (let k = 0; k < uv.count; k++) { const f = (k / 4) | 0; const a = k % 4, top = f === 2 || f === 3; uv.setXY(k, ox + (top ? (a % 2 ? 0.499 : 0.001) : 0.02), oy + (top ? (a < 2 ? 0.499 : 0.001) : 0.02)); } mesh.material = rugM; };
})();
