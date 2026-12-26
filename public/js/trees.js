// Trees (overhaul 9, finished 2026-12-26). Every tree used to be its own mesh: a few thick limbs with big leaf cards.
// Now a small library of trees is grown once, limb by limb (trunk, limbs that reach for the edge of the crown, side
// branches, then sprays of leaves along them): oaks, maples, birches, pines, spruces and dead snags. The woods are
// drawn from that library in instanced batches: full trees near you, a lighter build further out, and past that a
// picture of the tree taken from eight sides and two heights (the "stand-in"), out to the horizon with farland.js.
// The world itself is unchanged: where a tree stands, how big it is and what blocks you come from the same random
// numbers as before (W.makeTree and W.makePine still make the object that is chopped down).
(() => {
  const Z = window.Z, { clamp, lerp, smooth, rng } = Z, PI = Math.PI;
  const TR = (Z.Trees = { on: true, items: new Set(), stats: {} });
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mixv = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const REF = 10, SPAN = 12.5; // every library tree is 10 m tall; its picture covers a 12.5 m square round its middle
  TR.REF = REF; TR.SPAN = SPAN;

  // ---------------------------------------------------------------- the kinds
  // cells: which sprays of the foliage picture it wears (column + row * 4)
  const KINDS = {
    oak: { cells: [0, 1, 2], bark: 'bark', base: 0.24, R: 0.46, wide: 0.46, limbs: 10, low: 0.18, high: 1.05, up: 0.10, sec: 2.5, leaf: 1.02, r0: 0.27, wander: 0.10, dens: 1.0, trunk: 0.72 },
    maple: { cells: [4, 5, 6], bark: 'bark', base: 0.20, R: 0.37, wide: 0.42, limbs: 13, low: 0.45, high: 1.2, up: 0.14, sec: 2.7, leaf: 0.98, r0: 0.21, wander: 0.05, dens: 1.0, trunk: 0.84 },
    birch: { cells: [8, 9, 10], bark: 'barkBirch', base: 0.26, R: 0.27, wide: 0.40, limbs: 15, low: 0.55, high: 1.25, up: -0.05, sec: 2.6, leaf: 0.86, r0: 0.13, wander: 0.07, dens: 0.8, trunk: 0.93 },
    dead: { cells: [3], bark: 'bark', base: 0.30, R: 0.36, wide: 0.45, limbs: 9, low: 0.1, high: 1.0, up: 0.06, sec: 1.5, leaf: 0.95, r0: 0.23, wander: 0.13, dens: 0.35, trunk: 0.86, bare: true },
    pine: { cells: [12, 13], bark: 'barkPine', conifer: true, base: 0.34, R: 0.24, whorl: 0.62, per: 5, pitch: 0.30, droop: 0.05, leaf: 1.0, r0: 0.21, step: 0.44, tier: 0.55 },
    spruce: { cells: [14, 15], bark: 'barkPine', conifer: true, base: 0.09, R: 0.23, whorl: 0.40, per: 6, pitch: -0.10, droop: 0.20, leaf: 0.92, r0: 0.19, step: 0.50, tier: 1.0 },
    bush: { cells: [7], bark: 'bark', bush: true, stems: 9, spread: 0.62, leaf: 0.42 }, // 1 m high; the old ones were leaf fans in the ground
    scrub: { cells: [8, 9, 10], bark: 'bark', bush: true, stems: 7, spread: 0.85, leaf: 0.38 },
    dry: { cells: [3, 3, 7], bark: 'bark', bush: true, stems: 8, spread: 0.7, leaf: 0.44 },
  };
  const VARIANTS = ['oak', 'oak', 'oak', 'maple', 'maple', 'maple', 'birch', 'birch', 'dead', 'dead', 'pine', 'pine', 'pine', 'spruce', 'spruce', 'spruce', 'bush', 'bush', 'scrub', 'scrub', 'dry'];
  const LEAFY = [0, 1, 2, 0, 1, 2, 3, 4, 5, 3, 4, 5, 6, 7, 6, 7], CONI = [10, 11, 12, 13, 14, 15], DEAD = [8, 9], BUSH = 16;
  TR.KINDS = KINDS; TR.VARIANTS = VARIANTS;

  // ---------------------------------------------------------------- mesh writers
  const mk = () => ({ p: [], n: [], u: [], c: [], s: [], i: [] });
  function toGeo(m) {
    const S = Z.S, g = new S.BufferGeometry(), F = (a, k) => new S.BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', F(m.p, 3)); g.setAttribute('normal', F(m.n, 3)); g.setAttribute('uv', F(m.u, 2)); g.setAttribute('color', F(m.c, 3)); g.setAttribute('swayH', F(m.s, 1));
    g.setIndex(new S.BufferAttribute(m.p.length / 3 > 65000 ? new Uint32Array(m.i) : new Uint16Array(m.i), 1)); g.computeBoundingSphere(); g.userData.shared = true; return g;
  }
  // a branch as one smooth tube along its path; roots: how far the foot of the trunk spreads
  function tube(m, b, nr, o = {}) {
    const { pts, rad, w } = b, n = pts.length, i0 = m.p.length / 3, tiles = Math.max(1, Math.round(2 * PI * rad[0] / 0.55)); let side = null, len = 0;
    for (let k = 0; k < n; k++) {
      const t = nrm(sub(pts[Math.min(k + 1, n - 1)], pts[Math.max(k - 1, 0)])); if (!side) side = nrm(cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t)); side = nrm(add(side, t, -dot(side, t))); const bi = cross(t, side); if (k) len += Math.hypot(...sub(pts[k], pts[k - 1]));
      for (let j = 0; j <= nr; j++) {
        const a = j / nr * 2 * PI, ca = Math.cos(a), sa = Math.sin(a), d = add([side[0] * ca, side[1] * ca, side[2] * ca], bi, sa); let r = rad[k];
        if (o.roots) { const y = pts[k][1], f = clamp(1 - y / 0.75, 0, 1.4); r *= 1 + f * f * (0.42 + 0.34 * Math.sin(a * 5 + o.roots)); } if (nr > 7) r *= 1 + 0.05 * Math.sin(a * 3 + len * 1.7 + (o.roots || 0));
        const p = add(pts[k], d, r), ao = b.ao ? b.ao(p) : 1, low = o.roots ? lerp(0.72, 1, smooth(0, 0.9, pts[k][1])) : 1; m.p.push(p[0], p[1], p[2]); m.n.push(d[0], d[1], d[2]); m.u.push(j / nr * tiles, len * 0.27 + (b.v0 || 0)); const q = ao * low; m.c.push(q, q, q); m.s.push(b.ph + Math.min(0.98, w ? w[k] : 0));
      }
    }
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < nr; j++) { const a = i0 + k * (nr + 1) + j, c = a + nr + 1; m.i.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  // one spray: a folded card from its foot along `dir`; lod 0 has four triangles and sags at the end, lod 1 is a flat one
  function card(m, s, lod, k = 1) {
    const L = s.L * k, W = s.L * k * 0.5 * (s.wide || 1), dir = s.dir, side = nrm(cross(dir, s.up)), up = cross(side, dir), cx = s.cell % 4, cy = (s.cell / 4) | 0, i0 = m.p.length / 3, cols = lod ? [-1, 1] : [-1, 0, 1], rows = lod ? [0, 1] : [0, 1], back = lod ? L * 0.12 : 0.05;
    for (const t of rows) for (const q of cols) {
      let p = add(add(s.p, dir, L * t - back), side, W * q); if (!lod) p = add(p, up, -Math.abs(q) * W * 0.30 - t * t * L * (s.sag || 0.1)); else p = add(p, up, -t * t * L * (s.sag || 0.1) * 0.7);
      const out = s.out(p), n = nrm(add(add([out[0] * 0.78, out[1] * 0.78, out[2] * 0.78], up, 0.34 * (up[1] < 0 ? -1 : 1)), side, q * 0.16)); m.p.push(p[0], p[1], p[2]); m.n.push(n[0], n[1], n[2]); m.u.push((cx + 0.5 + q * 0.488) / 4, 1 - (cy + 1 - (0.012 + t * 0.976)) / 4);
      const ao = s.ao(p) * s.tint; m.c.push(ao * s.hue, ao, ao * (2 - s.hue) * 0.98); m.s.push(s.ph + Math.min(0.98, s.w + t * 0.12));
    }
    const nc = cols.length; for (let j = 0; j < nc - 1; j++) m.i.push(i0 + j, i0 + j + 1, i0 + nc + j, i0 + j + 1, i0 + nc + j + 1, i0 + nc + j);
  }

  // ---------------------------------------------------------------- growing one tree: its branches and its sprays
  function path(p, dir, L, n, r, up, wob, w0, w1) { // a limb: n steps, bending toward the light (up > 0) or down, with a wobble
    const pts = [p], w = [w0]; let d = nrm(dir), wx = (r() - 0.5) * wob, wz = (r() - 0.5) * wob; for (let k = 1; k <= n; k++) { d = nrm([d[0] + wx, d[1] + up, d[2] + wz]); if (k % 2) { wx = (r() - 0.5) * wob; wz = (r() - 0.5) * wob; } pts.push(add(pts[k - 1], d, L / n)); w.push(lerp(w0, w1, k / n)); } return { pts, w };
  }
  const atT = (b, t) => { const f = clamp(t, 0, 1) * (b.pts.length - 1), k = Math.min(f | 0, b.pts.length - 2), u = f - k; return { p: mixv(b.pts[k], b.pts[k + 1], u), d: nrm(sub(b.pts[k + 1], b.pts[k])), r: lerp(b.rad[k], b.rad[k + 1], u), w: lerp(b.w[k], b.w[k + 1], u) }; };
  function growLeafy(K, seed) {
    const r = rng(seed), H = REF, br = [], sp = [], R = K.R * H * lerp(0.92, 1.08, r()), y0 = K.base * H, cy = lerp(y0, H, K.wide), lean = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06];
    const inside = (p) => { const q = p[1] < cy ? (cy - p[1]) / (cy - y0 + 0.6) : (p[1] - cy) / (H - cy + 0.1); return Math.hypot(p[0] / R, p[2] / R, q); }, c0 = [0, lerp(y0, H, 0.4), 0];
    const ao = (p) => { const d = inside(p); return lerp(0.34, 1, smooth(0.25, 1.0, d)) * lerp(0.70, 1.04, smooth(y0, H, p[1])); }, out = (p) => nrm([p[0] / R, (p[1] - c0[1]) / (H * 0.36), p[2] / R]), aoB = (p) => (p[1] < y0 ? 1 : lerp(0.55, 1, smooth(0.3, 1, inside(p))));
    const T = { pts: [], rad: [], w: [], ph: 0, ao: aoB }; { let x = 0, z = 0, vx = lean[0], vz = lean[1]; const n = 11, top = K.trunk * H; for (let k = 0; k <= n; k++) { const t = k / n, y = lerp(-0.45, top, Math.pow(t, 1.15)); if (k) { x += vx * top / n; z += vz * top / n; vx += (r() - 0.5) * K.wander; vz += (r() - 0.5) * K.wander; vx *= 0.8; vz *= 0.8; } T.pts.push([x, y, z]); T.rad.push(K.r0 * Math.pow(1 - t * 0.93, 0.85) + 0.012); T.w.push(0.02 + t * t * 0.18); } } T.level = 0; br.push(T);
    const spray = (b, t, w, ph, ls = 1) => { const a = atT(b, t), o = out(a.p), rnd = [r() - 0.5, r() - 0.45, r() - 0.5], dir = nrm(add(add([a.d[0] * 0.65, a.d[1] * 0.65, a.d[2] * 0.65], o, 0.45), rnd, 1.15)), up = nrm([o[0] * 0.5 + (r() - 0.5) * 0.9, 0.9, o[2] * 0.5 + (r() - 0.5) * 0.9]); sp.push({ p: a.p, dir, up, L: K.leaf * lerp(0.78, 1.22, r()) * ls, cell: K.cells[(r() * K.cells.length) | 0], out, ao, w, ph, tint: lerp(0.82, 1.12, r()), hue: lerp(0.93, 1.10, r()), sag: 0.12, rank: r() }); };
    const nL = K.limbs, a0 = r() * 6.28;
    for (let i = 0; i <= nL; i++) {
      const lead = i === nL, u = i / (nL - 1), sy = lead ? K.trunk * 0.985 : lerp(K.base * 0.92, K.trunk * 0.93, Math.pow(u, 0.9)), foot = atT(T, clamp(Math.pow((sy * H + 0.45) / (K.trunk * H + 0.45), 1 / 1.15), 0, 1)), az = a0 + i * 2.39996 + (r() - 0.5) * 0.5, el = lead ? 1.4 : lerp(K.low, K.high, u) + (r() - 0.5) * 0.25, dir = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];
      let L = 0.4; while (L < 8 && inside(add(foot.p, dir, L)) < 0.86) L += 0.15; L = Math.max(0.7, L * lerp(0.86, 1.06, r())); if (K.bare && r() < 0.3) L *= 0.45; const ph = 1 + (i % 15), n = L > 2 ? 7 : 4, r1 = Math.min(foot.r * 0.72, 0.022 + L * 0.026), b = path(foot.p, dir, L, n, r, K.up, 0.30 + K.wander, 0.1, 0.55); b.rad = b.pts.map((_, k) => r1 * Math.pow(1 - k / n * 0.9, 0.9) + 0.006); b.ph = ph; b.ao = aoB; b.level = 1; br.push(b);
      const nS = Math.max(2, Math.round(L * K.sec)); let sgn = r() < 0.5 ? 1 : -1;
      for (let q = 0; q < nS; q++) {
        const t = lerp(0.2, 0.97, (q + r() * 0.6) / nS), f = atT(b, t), sd = nrm(cross(f.d, [0, 1, 0])); sgn = -sgn; const d2 = nrm(add(add([f.d[0] * 0.55, f.d[1] * 0.55 + 0.18 + (r() - 0.5) * 0.7, f.d[2] * 0.55], sd, sgn * (0.75 + r() * 0.35)), [(r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4])), l2 = clamp(L * (0.62 * (1 - t) + 0.16) * lerp(0.8, 1.2, r()), 0.35, 1.9), s = path(f.p, d2, l2, 3, r, K.up * 0.9, 0.5, f.w, 0.8), r2 = Math.min(f.r * 0.62, 0.007 + l2 * 0.013); s.rad = s.pts.map((_, k) => r2 * (1 - k / 3 * 0.8) + 0.003); s.ph = ph; s.ao = aoB; s.level = 2; br.push(s);
        const nn = Math.max(1, Math.round((l2 * 2.7 + 0.8) * K.dens)); for (let e = 0; e < nn; e++) if (!K.bare || r() < 0.5) spray(s, nn === 1 ? 0.9 : lerp(0.3, 1, e / (nn - 1)), 0.62 + 0.2 * e / nn, ph);
      }
      if (!K.bare) { spray(b, 1, 0.6, ph); spray(b, 0.93, 0.55, ph); if (lead) for (let e = 0; e < 4; e++) spray(b, 0.5 + e * 0.15, 0.5, ph); }
    }
    return { br, sp, H };
  }
  function growConifer(K, seed) {
    const r = rng(seed), H = REF, br = [], sp = [], R = K.R * H * lerp(0.9, 1.1, r()), y0 = K.base * H, prof = (y) => { const t = clamp((y - y0) / (H - y0), 0, 1); return R * (K.tier < 1 ? Math.pow(Math.sin(PI * Math.pow(lerp(0.12, 1, t), 0.62)), 0.8) * 0.95 + 0.12 : Math.pow(1 - t, 0.82) + 0.03); };
    const ao = (p) => lerp(0.32, 1, smooth(0.15, 1.0, Math.hypot(p[0], p[2]) / (prof(p[1]) + 0.05))) * lerp(0.72, 1.05, smooth(y0, H, p[1])), out = (p) => { const l = Math.hypot(p[0], p[2]) || 1; return nrm([p[0] / l, 0.42, p[2] / l]); }, aoB = (p) => (p[1] < y0 ? 0.95 : 0.6);
    const T = { pts: [], rad: [], w: [], ph: 0, ao: aoB, level: 0 }, vx = (r() - 0.5) * 0.05, vz = (r() - 0.5) * 0.05; for (let k = 0; k <= 11; k++) { const t = k / 11, y = lerp(-0.4, H * 0.985, Math.pow(t, 1.1)); T.pts.push([vx * y * t * 2, y, vz * y * t * 2]); T.rad.push(K.r0 * Math.pow(1 - t * 0.95, 0.9) + 0.008); T.w.push(0.02 + t * t * 0.2); } br.push(T);
    const on = (y) => atT(T, clamp(Math.pow((y + 0.4) / (H * 0.985 + 0.4), 1 / 1.1), 0, 1));
    for (let y = y0 * 0.45, k = 0; y < y0 && k < 9; y += 0.35 + r() * 0.3, k++) { const f = on(y), a = r() * 6.28, b = path(f.p, [Math.cos(a), -0.1 + r() * 0.2, Math.sin(a)], 0.25 + r() * 0.6, 2, r, -0.05, 0.3, 0.02, 0.1); b.rad = [0.02, 0.013, 0.005]; b.ph = 0; b.ao = aoB; b.level = 2; br.push(b); } // broken stubs under the crown
    let wh = 0; for (let y = y0; y < H - 0.35; y += K.whorl * lerp(1.0, 0.62, (y - y0) / (H - y0)) * lerp(0.85, 1.15, r()), wh++) {
      const t = (y - y0) / (H - y0), n = K.per + ((r() * 2) | 0), a0 = r() * 6.28;
      for (let i = 0; i < n; i++) {
        const yy = y + (r() - 0.5) * 0.22, f = on(yy), a = a0 + i / n * 6.283 + (r() - 0.5) * 0.4, L = Math.max(0.28, prof(yy) * lerp(0.78, 1.1, r())), el = K.pitch + t * 0.75 + (r() - 0.5) * 0.18, ph = 1 + ((wh * 3 + i) % 15), b = path(f.p, [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], L, 4, r, -K.droop * (1 - t) * 0.6 + 0.03, 0.12, 0.08, 0.6), r1 = Math.min(f.r * 0.6, 0.009 + L * 0.012); b.rad = b.pts.map((_, k) => r1 * (1 - k / 4 * 0.85) + 0.003); b.ph = ph; b.ao = aoB; b.level = 2; br.push(b);
        const m = Math.max(1, Math.round(L / K.step)); let sg = 1;
        for (let e = 0; e < m; e++) for (const s of [1, -1]) { if (e === m - 1 && s < 0) break; const tt = lerp(0.24, 0.9, m === 1 ? 0.7 : e / (m - 1)), q = atT(b, tt), sd = nrm(cross(q.d, [0, 1, 0])); sg = -sg; const tip = e === m - 1, dir = nrm(add(add([q.d[0], q.d[1] + (r() - 0.5) * 0.25, q.d[2]], sd, tip ? 0 : s * (0.7 + r() * 0.35)), [0, K.tier < 1 ? 0.22 : -0.10, 0])); sp.push({ p: q.p, dir, up: nrm([(r() - 0.5) * 0.7, 1, (r() - 0.5) * 0.7]), L: K.leaf * clamp(0.45 + L * 0.34, 0.5, 1.05) * lerp(0.8, 1.15, r()), cell: K.cells[(r() * K.cells.length) | 0], out, ao, w: 0.3 + tt * 0.35, ph, tint: lerp(0.8, 1.12, r()), hue: lerp(0.94, 1.06, r()), sag: 0.10, rank: r(), wide: 1 }); }
      }
    }
    for (let e = 0; e < 5; e++) { const f = on(H - 0.05 - e * 0.13), a = e * 2.4; sp.push({ p: f.p, dir: nrm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]), up: [Math.cos(a), 0.2, Math.sin(a)], L: 0.55, cell: K.cells[0], out, ao, w: 0.25, ph: 1, tint: 1.05, hue: 1, sag: 0, rank: r() }); }
    return { br, sp, H };
  }

  function growBush(K, seed) {
    const r = rng(seed), br = [], sp = [], c0 = [0, 0.25, 0], R = K.spread * 1.05, d = (p) => Math.hypot(p[0] / R, (p[1] - 0.35) / 0.6, p[2] / R), ao = (p) => lerp(0.30, 1.02, smooth(0.15, 1, d(p))) * lerp(0.6, 1.05, smooth(-0.05, 0.75, p[1])), out = (p) => nrm([p[0] / R, (p[1] - c0[1]) * 1.4 + 0.25, p[2] / R]);
    for (let i = 0; i < K.stems; i++) {
      const a = i / K.stems * 6.283 + r() * 0.6, el = lerp(0.55, 1.35, r()), L = lerp(0.55, 0.92, r()), ph = 1 + (i % 15), b = path([Math.cos(a) * 0.05, -0.05, Math.sin(a) * 0.05], [Math.cos(a) * Math.cos(el) * K.spread * 1.3, Math.sin(el), Math.sin(a) * Math.cos(el) * K.spread * 1.3], L, 4, r, 0.03, 0.35, 0.1, 0.6); b.rad = b.pts.map((_, k) => 0.013 * (1 - k / 4 * 0.8)); b.ph = ph; b.ao = ao; b.level = 2; br.push(b);
      for (let e = 0; e < 5; e++) { const t = lerp(0.22, 1, e / 4), q = atT(b, t), o = out(q.p); sp.push({ p: q.p, dir: nrm([q.d[0] * 0.6 + o[0] * 0.6 + (r() - 0.5) * 0.9, q.d[1] * 0.6 + 0.25 + (r() - 0.5) * 0.4, q.d[2] * 0.6 + o[2] * 0.6 + (r() - 0.5) * 0.9]), up: nrm([o[0] + (r() - 0.5), 0.8, o[2] + (r() - 0.5)]), L: K.leaf * lerp(0.75, 1.2, r()), cell: K.cells[(r() * K.cells.length) | 0], out, ao, w: 0.55 + t * 0.3, ph, tint: lerp(0.82, 1.12, r()), hue: lerp(0.94, 1.08, r()), sag: 0.12, rank: r() }); }
    }
    return { br, sp, H: 1 };
  }

  // ---------------------------------------------------------------- the library: each tree in three builds
  const lib = TR.lib = [];
  function build(v) {
    const kind = VARIANTS[v], K = KINDS[kind], t = K.bush ? growBush(K, 7001 + v * 977) : K.conifer ? growConifer(K, 7001 + v * 977) : growLeafy(K, 7001 + v * 977), bark = mk(), leaf = mk(), bark1 = mk(), leaf1 = mk(), sh = mk(), sh2 = mk();
    const thin = (b, k) => { const pick = b.pts.map((_, i) => i).filter(i => i % k === 0 || i === b.pts.length - 1); return { ...b, pts: pick.map(i => b.pts[i]), rad: pick.map(i => b.rad[i]), w: pick.map(i => b.w[i]) }; };
    t.br.forEach((b) => { const root = b.level === 0; tube(bark, b, root ? 12 : b.level === 1 ? 7 : 4, root ? { roots: 1 + v } : {}); if (b.level < 2 || K.bare) { const q = thin(b, root ? 2 : 3); tube(bark1, q, root ? 7 : 4, root ? { roots: 1 + v } : {}); } if (b.level < 2) tube(sh, thin(b, root ? 2 : 3), root ? 6 : 4); if (root) tube(sh2, thin(b, 4), 4); });
    const nSh = sh.p.length / 3, nSh2 = sh2.p.length / 3;
    const every = (k, m, lod, s) => { const n = Math.max(1, Math.round(k)); t.sp.forEach((q, i) => { if (i % n === 0) card(m, q, lod, s); }); };
    every(1, leaf, 0, 1); if (K.bush) { every(3, leaf1, 1, 1.6); every(2, sh, 1, 1.2); every(8, sh2, 1, 2); } else if (K.conifer) { every(2, leaf1, 1, 1.5); every(3, sh, 1, 1.75); every(7, sh2, 1, 2.4); } else { every(K.bare ? 1 : 2.6, leaf1, 1, K.bare ? 1 : 1.55); every(K.bare ? 2 : 3, sh, 1, K.bare ? 1 : 1.6); every(8, sh2, 1, 2.3); }
    // trunk and limbs of the shadow build read a solid spot of the leaf picture, so one mesh casts both
    const solid = (m, n) => { for (let i = 0; i < n; i++) { m.u[i * 2] = 3.5 / 4; m.u[i * 2 + 1] = 1 - 2.5 / 4; } }; solid(sh, nSh); solid(sh2, nSh2);
    return { kind, K, H: t.H, bark: toGeo(bark), leaf: toGeo(leaf), bark1: toGeo(bark1), leaf1: toGeo(leaf1), sh: toGeo(sh), sh2: toGeo(sh2), tris: [bark.i.length + leaf.i.length, bark1.i.length + leaf1.i.length, sh.i.length, sh2.i.length].map(q => q / 3) };
  }
  TR.get = (v) => lib[v] || (lib[v] = build(v));

  // ---------------------------------------------------------------- materials
  let M = null;
  TR.mats = () => {
    if (M) return M; const W = Z.World, T = W.T || {}, D = THREE.DoubleSide, col = (h) => { const c = new Z.M.Color(h); return c.convertSRGBToLinear ? c.convertSRGBToLinear() : c; };
    const leaves = W.std({ color: 0xffffff, roughness: 0.74, map: T.foliage, normalMap: T.foliageN, normalScale: new Z.M.Vector2(0.75, 0.75), alphaTest: 0.42, side: D, vertexColors: true, _canopyWind: true, _treeMode: 1 });
    const bark = (map, n, c) => W.std({ color: c, roughness: 0.93, map: T[map] || T.bark, normalMap: T[n] || T.barkN, normalScale: new Z.M.Vector2(1.1, 1.1), vertexColors: true, _treeMode: 2 });
    leaves._gain = [1.4, 1.35, 1.9]; // the paint was judged by eye; this is what sunlit leaves really give back
    M = { leaves, bark: bark('bark', 'barkN', col(0xffffff)), barkPine: bark('barkPine', 'barkPineN', col(0xffffff)), barkBirch: bark('barkBirch', 'barkBirchN', col(0xffffff)), near: null, far: null }; return M;
  };
  // region tint (snow, haze): the same leanings the old leaf colours had
  TR.applyTheme = (th) => { const m = TR.mats(); m.leaves.color.setRGB(1, 1, 1).lerp(new Z.M.Color(0.95, 0.78, 0.5), (th.snow || 0) * 0.3 + (th.haze ? 0.3 : 0)); for (const k of ['near', 'far']) if (m[k]) m[k].color.copy(m.leaves.color); };

  // ---------------------------------------------------------------- the stand-ins: every tree photographed from 8 sides, level and from above
  const COLS = 16, ROWS = 16, CELL = 128;
  function bakePictures() {
    const G = Z.Game, rd = G && G.renderer; if (!rd || !rd.gl || !rd._getTex) return null; const gl = rd.gl, W = COLS * CELL, HH = ROWS * CELL, m = TR.mats();
    const VS = `#version 300 es
precision highp float; layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec2 uv; layout(location=3) in vec3 color;
uniform vec3 uR, uU, uF, uC; uniform float uS; uniform vec2 uRep; out vec3 vN; out vec2 vUv; out vec3 vC;
void main(){ vec3 q = position - uC; vN = normal; vUv = uv * uRep; vC = color; gl_Position = vec4(dot(q, uR) / uS * 2.0, dot(q, uU) / uS * 2.0, -dot(q, uF) / 20.0, 1.0); }`;
    const FS = `#version 300 es
precision highp float; in vec3 vN; in vec2 vUv; in vec3 vC; uniform sampler2D uMap; uniform float uCut; uniform int uPass; uniform vec3 uF; out vec4 o;
void main(){ vec4 t = texture(uMap, vUv); if (uCut > 0.0 && t.a < uCut * 0.8) discard; if (uPass == 0) { vec3 c = pow(t.rgb, vec3(2.2)) * vC; o = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0); } else { vec3 n = normalize(vN); if (uCut > 0.0 && dot(n, uF) < 0.0) n = normalize(n - uF * dot(n, uF) * 1.3); o = vec4(n * 0.5 + 0.5, 1.0); } }`;
    let pr; try { pr = rd._compile(VS, FS, 'TreePictures'); } catch (e) { console.warn('tree pictures', e); return null; }
    const mkT = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, HH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4); return t; };
    const tex = [mkT(), mkT()], fbo = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, HH); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    const maps = { leaf: rd._getTex(m.leaves.map), bark: rd._getTex(m.bark.map), barkPine: rd._getTex(m.barkPine.map), barkBirch: rd._getTex(m.barkBirch.map) };
    gl.useProgram(pr.p); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(pr.u.uMap, 0);
    for (let ps = 0; ps < 2; ps++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex[ps], 0); gl.uniform1i(pr.u.uPass, ps); gl.viewport(0, 0, W, HH); gl.scissor(0, 0, W, HH); gl.clearColor(0.26, 0.31, 0.17, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (let v = 0; v < BUSH; v++) { const L = TR.get(v), coni = !!L.K.conifer; gl.scissor(0, v * CELL, W, CELL); if (!ps) { gl.clearColor(coni ? 0.16 : 0.27, coni ? 0.22 : 0.33, coni ? 0.13 : 0.15, 0); gl.clear(gl.COLOR_BUFFER_BIT); } else { gl.clearColor(0.5, 0.85, 0.5, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
        for (let q = 0; q < 16; q++) { const a = (q % 8) * PI / 4, el = q < 8 ? 0.06 : 0.70, f = [Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)], R = [Math.cos(a), 0, -Math.sin(a)], U = cross(f, R); gl.viewport(q * CELL, v * CELL, CELL, CELL); gl.scissor(q * CELL + 1, v * CELL + 1, CELL - 2, CELL - 2);
          gl.uniform3f(pr.u.uR, R[0], R[1], R[2]); gl.uniform3f(pr.u.uU, U[0], U[1], U[2]); gl.uniform3f(pr.u.uF, f[0], f[1], f[2]); gl.uniform3f(pr.u.uC, 0, REF * 0.5, 0); gl.uniform1f(pr.u.uS, SPAN);
          for (const [g, tx, cut, rep] of [[L.bark, maps[L.K.bark], 0, 3], [L.leaf, maps.leaf, 0.42, 1]]) { const rec = rd._getGeo(g); gl.bindVertexArray(rec.vao); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1f(pr.u.uCut, cut); gl.uniform2f(pr.u.uRep, 1, rep); gl.drawElements(gl.TRIANGLES, rec.idxCount, rec.idxType, 0); } } }
      gl.bindVertexArray(null); gl.bindTexture(gl.TEXTURE_2D, tex[ps]); gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fbo); gl.deleteRenderbuffer(rb); gl.deleteProgram(pr.p); if (rd._glState) for (const k of Object.keys(rd._glState)) rd._glState[k] = -1; rd._activeProg = null; rd._activeMatId = -1; rd.setRenderTarget(rd._target);
    return tex.map((t, i) => { const x = new THREE.CanvasTexture(null); x.wrapS = x.wrapT = THREE.ClampToEdgeWrapping; x._isRT = true; x._glMap.set(gl, t); x.needsUpdate = false; if (!i) x.encoding = THREE.sRGBEncoding; return x; });
  }
  let quad = null;
  function pictures() {
    const m = TR.mats(); if (m.near) return true; const t = bakePictures(); if (!t) return false; const W = Z.World;
    const mat = () => W.std({ color: 0xffffff, roughness: 0.8, map: t[0], normalMap: t[1], alphaTest: 0.36, side: THREE.DoubleSide, _canopyWind: true, _treeMode: 3 }); m.near = mat(); m.far = mat(); m.near._gain = m.far._gain = m.leaves._gain; m.near.color.copy(m.leaves.color); m.far.color.copy(m.leaves.color);
    quad = new Z.S.BufferGeometry(); quad.setAttribute('position', new Z.S.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); quad.setAttribute('normal', new Z.S.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); quad.setAttribute('uv', new Z.S.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); quad.setIndex(new Z.S.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1)); quad.computeBoundingSphere(); quad.userData.shared = true;
    return true;
  }
  TR.pictures = pictures; TR.quad = () => quad;
  // a batch of far stand-ins (farland.js fills it)
  TR.farMesh = (max) => { if (!pictures()) return null; const im = new Z.S.InstancedMesh(quad, TR.mats().far, max); im.count = 0; im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; im.userData.farland = true; return im; };

  // ---------------------------------------------------------------- which library tree stands here
  // chosen from the place (not from the chunk's random numbers), so a wood is always the same wood
  const h2 = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
  TR.pick = (coni, x, z) => { const a = h2(x, z, 1), grove = Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.7) * 0.5 + 0.5; if (coni) return CONI[(clamp(grove * 0.75 + a * 0.25 + (h2(x, z, 2) - 0.5) * 0.3, 0, 0.999) < 0.5 ? 0 : 3) + ((h2(x, z, 3) * 3) | 0)]; if (h2(x, z, 4) < 0.05) return DEAD[(a * 2) | 0]; const g = clamp(grove * 0.7 + h2(x, z, 5) * 0.3, 0, 0.999), base = g < 0.42 ? 0 : g < 0.78 ? 3 : 6; return base === 6 ? 6 + ((a * 2) | 0) : base + ((a * 3) | 0); };
  TR.pickBush = (x, z) => BUSH + (h2(x, z, 8) < 0.10 ? 4 : (h2(x, z, 9) < 0.55 ? 0 : 2) + ((h2(x, z, 1) * 2) | 0));
  TR.tint = (x, z) => [lerp(0.84, 1.14, h2(x, z, 6)), Math.pow(h2(x, z, 7), 2.2) * 0.8];

  // the object for one tree (what is hit, shaken and felled); height as the world asked for
  TR.object = (v, height, layout) => {
    const L = TR.get(v), m = TR.mats(), g = new Z.S.Group(), s = height / REF, mk2 = (geo, mat, n) => { const q = new Z.S.Mesh(geo, mat); q.scale.setScalar(s); q.castShadow = true; q.receiveShadow = true; q.userData.layoutCount = n; g.add(q); return q; };
    mk2(L.bark, m[L.K.bark], layout[0]); if (layout[1]) mk2(L.leaf, m.leaves, layout[1]); g.userData.tree = { v, s }; return g;
  };

  TR.place = (g, x, z) => { const t = g.userData.tree, v = TR.pick(t.coni, x, z), L = TR.get(v), m = TR.mats(); if (v !== t.v) { t.v = v; g.children[0].geometry = L.bark; g.children[0].material = m[L.K.bark]; if (g.children[1]) g.children[1].geometry = L.leaf; } t.tint = TR.tint(x, z); };
  TR.itemOf = (g) => { const p = new Z.M.Vector3(), q = new Z.M.Quaternion(); g.getWorldPosition(p); g.getWorldQuaternion(q); const t = g.userData.tree; return { x: p.x, y: p.y, z: p.z, yaw: 2 * Math.atan2(q.y, q.w), s: t.s, v: t.v, tint: t.tint || [1, 0.2] }; };

  // Placing the woods still runs the old trees' random numbers, so every block after a tree is where it always was.
  // (tests/trees.cjs checks both against the old builders in world.js: the numbers used and the corner counts that
  // tests/layout.cjs hashes.)
  TR.leafy = (r, height) => {
    let nb = 0, nl = 0; const go = (rad, depth) => {
      nb += Math.max(6, 12 - depth * 2) * 24; if (depth >= 2) { r(); const n = depth === 2 ? 2 : 3; for (let k = 0; k < n * 6; k++) r(); nl += 36 * (n + (depth === 2 ? 1 : 0)); }
      if (depth >= 3 || rad < 0.025) return; const n = depth === 0 ? 4 : 2 + (r() < 0.55 ? 1 : 0); for (let k = 0; k < n; k++) { r(); r(); r(); r(); r(); go(rad * 0.62, depth + 1); }
    };
    r(); r(); go(0.20 + height * 0.024, 0); for (let k = 0; k < 4; k++) { r(); nb += 126; } return [nb, nl];
  };
  TR.shrub = (r) => { const n = 7 + ((r() * 4) | 0); for (let k = 0; k < n * 5; k++) r(); return n * 36; };
  TR.conifer = (r) => {
    r(); r(); let nb = 18 * 60 + 108, nl = 0; for (let k = 0; k < 5; k++) { r(); nb += 126; } const n = 26 + ((r() * 8) | 0); r();
    for (let i = 0; i < n; i++) { const t = i / (n - 1); for (let k = 0; k < 5; k++) r(); nl += 36 * (t > 0.72 ? 1 : 2); if (i % 3 === 0 && t < 0.65) nb += 72; } for (let k = 0; k < 2; k++) { r(); nl += 36; } return [nb, nl];
  };

  // ---------------------------------------------------------------- the woods around you, sorted into batches
  // an item: { x, y, z, yaw, s, v, tint } ; TR.add when its block is finished, TR.drop when it is felled or unloaded
  let dirty = true, lastX = 1e9, lastZ = 1e9, group = null; const batches = new Map(), nearMax = 2600; let nearIm = null;
  TR.addItem = (it) => { TR.items.add(it); dirty = true; return it; }; TR.dropItem = (it) => { if (TR.items.delete(it)) dirty = true; };
  TR.reset = () => { TR.items.clear(); dirty = true; lastX = 1e9; };
  TR.touch = () => { dirty = true; };
  const RANGE = () => { const q = Z.quality || {}, k = (q.treeLod != null ? q.treeLod : q.grass >= 0.95 ? 1 : q.grass >= 0.7 ? 0.75 : 0.45); return { a: 30 * k, b: 78 * k, band: 7 * k + 2 }; };
  const _m = new Float32Array(16);
  function batch(key, geo, mat, o = {}) {
    let b = batches.get(key); if (b) return b; const im = new Z.S.InstancedMesh(geo, mat, 32); im.count = 0; im.frustumCulled = false; im.castShadow = !!o.shadow; im.receiveShadow = !o.shadow; if (o.shadow) im.userData.shadowOnly = o.shadow; im.setColorAt && im.setColorAt(0, new Z.M.Color(1, 1, 1)); group.add(im); b = { im, n: 0 }; batches.set(key, b); return b;
  }
  function put(b, it, fade, vr) {
    const im = b.im, cap = im.instanceMatrix.array.length / 16; if (b.n >= cap) { // grow: a bigger buffer, same mesh
      const nc = cap * 2, a = new Float32Array(nc * 16), c = new Float32Array(nc * 3); a.set(im.instanceMatrix.array); c.set(im.instanceColor.array); im.instanceMatrix.array = a; im.instanceMatrix.count = nc; im.instanceColor.array = c; im.instanceColor.count = nc; }
    const k = b.n++, a = im.instanceMatrix.array, o = k * 16, s = it.s, c = Math.cos(it.yaw) * s, q = Math.sin(it.yaw) * s; a[o] = c; a[o + 1] = 0; a[o + 2] = -q; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = s; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = q; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0; a[o + 12] = it.x; a[o + 13] = it.y; a[o + 14] = it.z; a[o + 15] = 1;
    const d = im.instanceColor.array; d[k * 3] = it.tint[0]; d[k * 3 + 1] = it.tint[1] * 0.99 + (vr != null ? vr * 2 : 0); d[k * 3 + 2] = fade;
  }
  TR.putFar = (im, k, x, y, z, yaw, s, v, br, warm) => { const a = im.instanceMatrix.array, o = k * 16, c = Math.cos(yaw) * s, q = Math.sin(yaw) * s; a.set([c, 0, -q, 0, 0, s, 0, 0, q, 0, c, 0, x, y, z, 1], o); if (!im.instanceColor) im.setColorAt(0, new Z.M.Color(1, 1, 1)); const d = im.instanceColor.array; d[k * 3] = br; d[k * 3 + 1] = warm * 0.99 + v * 2; d[k * 3 + 2] = 1; };
  TR.update = (px, pz) => {
    const W = Z.World; if (!TR.on || !W || !W.scene) return; if (!group) { group = new Z.S.Group(); group.name = 'trees'; W.scene.add(group); } else if (group.parent !== W.scene) W.scene.add(group);
    if (!dirty && Math.hypot(px - lastX, pz - lastZ) < 1.5) return; dirty = false; lastX = px; lastZ = pz; const pics = pictures(), { a: A, b: B, band } = RANGE(), m = TR.mats();
    if (pics && !nearIm) { nearIm = { im: new Z.S.InstancedMesh(quad, m.near, nearMax), n: 0 }; nearIm.im.setColorAt(0, new Z.M.Color(1, 1, 1)); nearIm.im.frustumCulled = false; nearIm.im.castShadow = false; nearIm.im.receiveShadow = false; group.add(nearIm.im); }
    for (const b of batches.values()) b.n = 0; if (nearIm) nearIm.n = 0; let n0 = 0, n1 = 0, n2 = 0;
    for (const it of TR.items) {
      const d = Math.hypot(it.x - px, it.z - pz), v = it.v;
      if (v >= BUSH) { const g0 = clamp((A * 0.8 + band - d) / band, 0, 1), g1 = clamp((B * 0.85 + band - d) / band, 0, 1); if (g1 <= 0) continue; const L = TR.get(v); if (g0 > 0) { put(batch(v + 'b0', L.bark, m.bark), it, g0); put(batch(v + 'l0', L.leaf, m.leaves), it, g0); } if (g0 < 1) put(batch(v + 'l1', L.leaf1, m.leaves), it, g0 > 0 ? 2 + g0 : g1); if (d < 24) put(batch(v + 's0', L.sh, m.leaves, { shadow: 'near' }), it, 1); continue; }
      const L = TR.get(v), e = it.small ? d * it.small : d, f0 = clamp((A + band - e) / band, 0, 1), f1 = pics ? clamp((B + band - e) / band, 0, 1) : 1; // how much of the full build, and of the light build, shows here
      if (f0 > 0) { put(batch(v + 'b0', L.bark, m[L.K.bark]), it, f0); put(batch(v + 'l0', L.leaf, m.leaves), it, f0); n0++; }
      if (f0 < 1 && f1 > 0) { const f = f0 > 0 ? 2 + f0 : f1; put(batch(v + 'b1', L.bark1, m[L.K.bark]), it, f); put(batch(v + 'l1', L.leaf1, m.leaves), it, f); n1++; }
      if (f1 < 1 && nearIm) { put(nearIm, it, f1 > 0 ? 2 + f1 : 1, v); n2++; }
      if (it.small && d > 40) continue; // a sapling's shadow is too thin to see from there
      if (d < 34) put(batch(v + 's0', L.sh, m.leaves, { shadow: 'near' }), it, 1); if (d < 92) put(d < 46 ? batch(v + 's1', L.sh, m.leaves, { shadow: 'far' }) : batch(v + 's2', L.sh2, m.leaves, { shadow: 'far' }), it, 1);
    }
    for (const b of [...batches.values(), ...(nearIm ? [nearIm] : [])]) { b.im.count = b.n; b.im.visible = b.n > 0; if (b.n) { b.im.instanceMatrix.needsUpdate = true; b.im.instanceColor.needsUpdate = true; } }
    TR.stats = { n0, n1, n2, items: TR.items.size, batches: batches.size };
  };
  TR.group = () => group;
})();
