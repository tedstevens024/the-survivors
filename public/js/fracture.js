// Destruction, round X1a and X1b: walls break where they are hit, and what falls behaves.
// A wall panel gets a pattern of cells for what it is made of (bricks in groups along the courses, concrete and plaster
// in uneven pieces, boards along the grain). Cells take the blow by where and how hard the panel is hit. One that goes
// leaves a hole to see, shoot and climb through; the panel's solid shape becomes what is left of it. Cells that nothing
// holds any more fall together. Pieces are small rigid bodies that turn, hit, break again, come to rest on the floor and
// on each other, and stay. Nothing here runs while nothing breaks.
(() => {
  'use strict';
  const Z = window.Z, V3 = Z.M.Vector3, F = (Z.Frac = { bodies: [], heaps: [], on: true, stats: { breaks: 0, pieces: 0, ms: 0 } });
  const W = () => Z.World, clamp = Z.clamp, hypot = Math.hypot;
  const hash = (a, b, c = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663) ^ (c * 83492791), 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

  // ---------------------------------------------------------------- what each stuff is like
  // cell: about how wide a piece is; hp: what one square metre of it stands; spread: how much of a blow the neighbours feel;
  // hang: pieces can hang from what is above; dens: weight (kg a litre), for how pieces fly and sound
  const STUFF = {
    brick: { cell: 0.33, hp: 620, spread: 0.30, hang: false, dens: 1.9, snd: 'stone', edge: 0, few: 2, arm: 1.2 },
    concrete: { cell: 0.46, hp: 820, spread: 0.36, hang: true, dens: 2.3, snd: 'stone', edge: 0.05, arm: 1.7 },
    plaster: { cell: 0.36, hp: 260, spread: 0.22, hang: true, dens: 0.9, snd: 'stone', edge: 0.045 },
    slab: { cell: 0.78, hp: 900, spread: 0.36, hang: true, dens: 2.3, snd: 'stone', edge: 0.07, reach: 4.4 },
    board: { cell: 0.9, hp: 420, spread: 0.18, hang: true, dens: 0.6, snd: 'wood', edge: 0.09, reach: 3.6 },
    wood: { cell: 0.9, hp: 330, spread: 0.18, hang: true, dens: 0.6, snd: 'wood', edge: 0.07, arm: 2.0 },
  };
  F.STUFF = STUFF;
  const stuffOf = (d) => (d.kind === 'roof' ? (d.mat === 'stone' ? 'slab' : 'board') : d.kind === 'wallBrick' ? 'brick' : d.kind === 'wallConcrete' ? 'concrete' : d.kind === 'wallInterior' ? 'plaster' : 'wood');

  // ---------------------------------------------------------------- patterns: a panel L long and H high, from its lower left
  const COURSE = 2 / 26, BRICK = 2 / 9; // the brick picture (textures.js): 26 courses and 9 bricks in 2 m
  function cutPattern(kind, L, H, seed) {
    const cells = [], q = (i, j, k) => hash(i + seed, j, k); let at;
    if (kind === 'brick') {
      const rowH = COURSE * 2, rows = Math.max(1, Math.round(H / rowH)), rh = H / rows, starts = [];
      for (let r = 0; r < rows; r++) { const cut = [0]; let u = (r & 1 ? 0.5 : 1) * BRICK * (1 + (q(r, 1) * 2 | 0)); while (u < L - BRICK * 0.6) { cut.push(u); u += BRICK * (1 + (q(r, cut.length, 2) * 1.99 | 0)); } cut.push(L); starts.push([cut, cells.length]); // the upper course of each row reaches half a brick further
        const v0 = r * rh, vm = v0 + rh / 2, v1 = v0 + rh, t = BRICK * 0.5;
        for (let i = 0; i + 1 < cut.length; i++) { const a = cut[i], b = cut[i + 1], a2 = i ? Math.min(a + t, L) : 0, b2 = i + 2 < cut.length ? Math.min(b + t, L) : L; cells.push({ poly: [[a, v0], [b, v0], [b, vm], [b2, vm], [b2, v1], [a2, v1], [a2, vm], [a, vm]] }); } }
      at = (u, v) => { if (u < 0 || v < 0 || u >= L || v >= H) return -1; const r = Math.min(rows - 1, v / rh | 0), [cut, first] = starts[r], w = v - r * rh > rh / 2 ? u - BRICK * 0.5 : u; let i = 0; while (i + 2 < cut.length && w >= cut[i + 1]) i++; return first + i; };
    } else if (kind === 'wood' || kind === 'board') {
      const big = kind === 'board' ? 2 : 1, rows = Math.max(1, Math.round(H / (0.19 * big))), rh = H / rows, starts = []; // boards lying along the wall, of uneven length
      for (let r = 0; r < rows; r++) { const cut = [0]; let u = (0.35 + q(r, 1) * 0.8) * big; while (u < L - 0.3) { cut.push(u); u += (0.45 + q(r, cut.length, 2) * 0.8) * big; } cut.push(L); starts.push([cut, cells.length]);
        const v0 = r * rh, v1 = v0 + rh, tooth = (i) => { const c = cut[i]; if (i === 0 || i === cut.length - 1) return [[c, v0], [c, v1]]; const o = []; for (let k = 0; k <= 4; k++) o.push([c + (k === 0 || k === 4 ? 0 : (q(r, i, 10 + k) - 0.5) * 0.16), v0 + rh * k / 4]); return o; };
        for (let i = 0; i + 1 < cut.length; i++) cells.push({ poly: [...tooth(i + 1), ...tooth(i).reverse()] }); }
      at = (u, v) => { if (u < 0 || v < 0 || u >= L || v >= H) return -1; const r = Math.min(rows - 1, v / rh | 0), [cut, first] = starts[r]; let i = 0; while (i + 2 < cut.length && u >= cut[i + 1]) i++; return first + i; };
    } else {
      // points on a jittered grid; every place belongs to the nearest one
      const g = STUFF[kind].cell, nx = Math.max(1, Math.round(L / g)), ny = Math.max(1, Math.round(H / g)), gx = L / nx, gy = H / ny, P = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) P.push([(i + 0.5 + (q(i, j, 1) - 0.5) * 0.78) * gx, (j + 0.5 + (q(i, j, 2) - 0.5) * 0.78) * gy]);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [px, py] = P[j * nx + i]; let poly = [[0, 0], [L, 0], [L, H], [0, H]];
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const x = i + a, y = j + b; if ((!a && !b) || x < 0 || y < 0 || x >= nx || y >= ny) continue; const [ox, oy] = P[y * nx + x], mx = (px + ox) / 2, my = (py + oy) / 2, dx = ox - px, dy = oy - py, side = (p) => (p[0] - mx) * dx + (p[1] - my) * dy, o = [];
          for (let k = 0; k < poly.length; k++) { const s = poly[k], e = poly[(k + 1) % poly.length], ds = side(s), de = side(e); if (ds <= 0) o.push(s); if ((ds < 0 && de > 0) || (ds > 0 && de < 0)) { const t = ds / (ds - de); o.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]); } } poly = o; if (poly.length < 3) break; }
        cells.push({ poly }); }
      at = (u, v) => { if (u < 0 || v < 0 || u >= L || v >= H) return -1; const i0 = Math.min(nx - 1, u / gx | 0), j0 = Math.min(ny - 1, v / gy | 0); let b = -1, bd = 1e9; for (let j = Math.max(0, j0 - 1); j <= Math.min(ny - 1, j0 + 1); j++) for (let i = Math.max(0, i0 - 1); i <= Math.min(nx - 1, i0 + 1); i++) { const p = P[j * nx + i], d = (p[0] - u) ** 2 + (p[1] - v) ** 2; if (d < bd) { bd = d; b = j * nx + i; } } return b; };
    }
    for (const c of cells) { let a = 0, x = 0, y = 0; const p = c.poly; c.u0 = c.v0 = 1e9; c.u1 = c.v1 = -1e9; for (let i = 0; i < p.length; i++) { const s = p[i], e = p[(i + 1) % p.length], k = s[0] * e[1] - e[0] * s[1]; a += k; x += (s[0] + e[0]) * k; y += (s[1] + e[1]) * k; c.u0 = Math.min(c.u0, s[0]); c.u1 = Math.max(c.u1, s[0]); c.v0 = Math.min(c.v0, s[1]); c.v1 = Math.max(c.v1, s[1]); } c.area = Math.abs(a / 2); c.u = a ? x / (3 * a) : p[0][0]; c.v = a ? y / (3 * a) : p[0][1]; }
    // who touches whom, found by stepping along each outline
    for (let i = 0; i < cells.length; i++) { const c = cells[i], near = new Set(); c.edge = 0; for (let k = 0; k < c.poly.length; k++) { const s = c.poly[k], e = c.poly[(k + 1) % c.poly.length], dx = e[0] - s[0], dy = e[1] - s[1], l = hypot(dx, dy); if (l < 1e-5) continue; const n = Math.max(1, Math.round(l / 0.09)); for (let m = 0; m < n; m++) { const t = (m + 0.5) / n, x = s[0] + dx * t + dy / l * 0.012, y = s[1] + dy * t - dx / l * 0.012, o = at(x, y); if (o >= 0 && o !== i) near.add(o); } } c.near = [...near]; if (c.v0 < 0.03) c.edge |= 1; if (c.v1 > H - 0.03) c.edge |= 2; if (c.u0 < 0.03) c.edge |= 4; if (c.u1 > L - 0.03) c.edge |= 8; }
    return { cells, at, L, H, rows: kind === 'brick' || kind === 'wood' || kind === 'board' ? Math.max(1, Math.round(H / (kind === 'brick' ? COURSE * 2 : kind === 'board' ? 0.38 : 0.19))) : 0 };
  }
  F.cutPattern = cutPattern;
  // panels of one size share a few patterns
  const PATS = new Map(), pattern = (kind, L, H, v) => { const k = kind + '|' + L.toFixed(3) + '|' + H.toFixed(3) + '|' + v; let p = PATS.get(k); if (!p) { if (PATS.size > 160) PATS.delete(PATS.keys().next().value); PATS.set(k, p = cutPattern(kind, L, H, v * 977 + 5)); } return p; };

  // ---------------------------------------------------------------- a panel learns to break
  // d: the wall as destruct.js knows it. Its first mesh is a group with one or two skins, each a box.
  const _m = new Z.M.Matrix4(), _p = new V3(), _q2 = new V3();
  function prepare(d) {
    if (d.frac !== undefined) return d.frac; d.frac = null; const g = d.meshes && d.meshes[0]; if (!g || !g.children || !g.children.length || !F.on) return null;
    const skins = []; for (const m of g.children) if (m.isMesh && m.geometry && m.geometry.userData.box && !m.userData.crack) { const [w, h, t] = m.geometry.userData.box; skins.push({ m, w, h, t }); } if (!skins.length) return null;
    const flat = d.kind === 'roof'; if (flat && (skins[0].h > 0.4 || !d.cols[0] || d.cols[0].t !== 'f')) return null; const ax = flat ? 'y' : skins[0].w >= skins[0].t ? 'x' : 'z', L = ax === 'z' ? skins[0].t : skins[0].w, H = flat ? skins[0].t : skins[0].h, kind = stuffOf(d); if (L < 0.3 || H < (flat ? 0.3 : 0.5)) return null;
    for (const s of skins) { s.th = flat ? s.h : ax === 'x' ? s.t : s.w; s.off = flat ? s.m.position.y : ax === 'x' ? s.m.position.z : s.m.position.x; s.mat = s.m.material;
      // how the picture lies on it: read off the face that looks along the wall's normal
      const ps = s.m.geometry.attributes.position, uv = s.m.geometry.attributes.uv, f = flat ? 2 : ax === 'x' ? 4 : 0, i0 = f * 4, U = (i) => (ax === 'z' ? ps.getZ(i) : ps.getX(i)) + L / 2, Y = (i) => (flat ? ps.getZ(i) : ps.getY(i)) + H / 2; let lo = [1e9, 0], hi = [-1e9, 0], bo = [1e9, 0], to = [-1e9, 0]; for (let i = i0; i < i0 + 4; i++) { if (U(i) < lo[0]) lo = [U(i), uv.getX(i)]; if (U(i) > hi[0]) hi = [U(i), uv.getX(i)]; if (Y(i) < bo[0]) bo = [Y(i), uv.getY(i)]; if (Y(i) > to[0]) to = [Y(i), uv.getY(i)]; }
      s.ku = (hi[1] - lo[1]) / Math.max(1e-6, hi[0] - lo[0]); s.u0 = lo[1]; s.kv = (to[1] - bo[1]) / Math.max(1e-6, to[0] - bo[0]); s.v0 = bo[1]; }
    const T = skins.reduce((a, s) => a + s.th, 0), pat = pattern(kind, L, H, (Math.round(d.x * 31) ^ Math.round(d.z * 57) ^ Math.round(d.y * 91)) & 3), S = STUFF[kind], n = pat.cells.length;
    const fr = d.frac = { d, g, ax, L, H, T, kind, S, skins, pat, n, flat, gone: new Uint8Array(n), hp: new Float32Array(n), left: n, area: 0, meshes: null, cols: null };
    for (let i = 0; i < n; i++) { const a = pat.cells[i].area; fr.hp[i] = S.hp * Math.max(0.03, a) * (0.8 + hash(i, n, 7) * 0.4) * (T < 0.16 ? 0.7 : 1); fr.area += a; }
    let sum = 0; for (const h of fr.hp) sum += h; fr.all = sum; fr.unit = sum / n / (d.maxHp || 200); fr.health = () => { let s = 0; for (let i = 0; i < n; i++) if (!fr.gone[i]) s += Math.max(0, fr.hp[i]); return s / sum; }; fr.keep = 1;
    return fr;
  }
  F.prepare = prepare;
  // how far a place is from a wall panel
  F.reach = (d, p) => { const f = d.kind === 'roof' && d.cols[0]; if (f && f.t === 'f') { let b = 1e9; for (const q of d.cols) b = Math.min(b, hypot(Math.max(q.x0 - p.x, 0, p.x - q.x1), q.y - p.y, Math.max(q.z0 - p.z, 0, p.z - q.z1))); return b; } const c = Math.cos(d.yaw), s = Math.sin(d.yaw), x = p.x - d.x, z = p.z - d.z, u = Math.max(0, Math.abs(x * c - z * s) - d.w / 2), t = Math.max(0, Math.abs(x * s + z * c) - d.d / 2), v = Math.max(d.y - p.y, 0, p.y - d.y - d.h); return hypot(u, t, v); };
  const toLocal = (fr, p) => { fr.g.updateWorldMatrix(true, false); _m.copy(fr.g.matrixWorld).invert(); _p.copy(p).applyMatrix4(_m); return fr.flat ? [_p.x + fr.L / 2, _p.z + fr.H / 2, _p.y] : [(fr.ax === 'x' ? _p.x : _p.z) + fr.L / 2, _p.y + fr.H / 2, fr.ax === 'x' ? _p.z : _p.x]; };
  const toWorld = (fr, u, v, t = 0, out = new V3()) => (fr.flat ? out.set(u - fr.L / 2, t, v - fr.H / 2) : fr.ax === 'x' ? out.set(u - fr.L / 2, v - fr.H / 2, t) : out.set(t, v - fr.H / 2, u - fr.L / 2)).applyMatrix4(fr.g.matrixWorld);

  // ---------------------------------------------------------------- shapes out of cells
  // The skin `s` of the cells in `list`, about (cu, cv); a side is closed wherever the next cell isn't in the list.
  function shape(fr, s, list, has, cu, cv, rough) {
    const P = [], N = [], T = [], { ax, L, H, pat } = fr, z0 = s.off - s.th / 2, z1 = s.off + s.th / 2, flip = ax !== 'x';
    const put = (u, v, z, nu, nv, nz, tu, tv) => { if (ax === 'y') { P.push(u - cu, z, v - cv); N.push(nu, nz, nv); } else if (ax === 'x') { P.push(u - cu, v - cv, z); N.push(nu, nv, nz); } else { P.push(z, v - cv, u - cu); N.push(nz, nv, nu); } T.push(tu, tv); };
    const tri = (a, b, c) => { const L3 = flip ? [a, c, b] : [a, b, c]; for (const q of L3) put(...q); };
    const E = rough ? fr.S.edge : 0;
    for (const i of list) {
      const c = pat.cells[i], p = c.poly, R = []; // the outline; where it is torn, pushed in and out a little
      for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy); if (l < 1e-5) continue; const n = l > 0.16 ? Math.min(6, Math.round(l / 0.12)) : 1; for (let m = 0; m < n; m++) { const t0 = m / n, t = (m + 0.5) / n, x = a[0] + dx * t + dy / l * 0.012, y = a[1] + dy * t - dx / l * 0.012, o = pat.at(x, y), open = o < 0 || !has(o), q0 = [a[0] + dx * t0, a[1] + dy * t0, open, 0]; if (m && open && E) { const j = -hash(Math.round(q0[0] * 100), Math.round(q0[1] * 100), 3) * E; q0[0] += dy / l * j; q0[1] -= dx / l * j; } R.push(q0); } }
      const n = R.length, tu = (u) => s.u0 + u * s.ku, tv = (v) => s.v0 + v * s.kv, C = [c.u, c.v];
      for (let k = 0; k < n; k++) { const a = R[k], b = R[(k + 1) % n];
        tri([C[0], C[1], z1, 0, 0, 1, tu(C[0]), tv(C[1])], [a[0], a[1], z1, 0, 0, 1, tu(a[0]), tv(a[1])], [b[0], b[1], z1, 0, 0, 1, tu(b[0]), tv(b[1])]);
        tri([C[0], C[1], z0, 0, 0, -1, tu(C[0]), tv(C[1])], [b[0], b[1], z0, 0, 0, -1, tu(b[0]), tv(b[1])], [a[0], a[1], z0, 0, 0, -1, tu(a[0]), tv(a[1])]);
        if (a[2]) { const dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1, nu = dy / l, nv = -dx / l, w = Math.abs(s.ku) || 0.5, h0 = tu(a[0]), h1 = h0 + l * w, y0 = tv(a[1]), y1 = y0 + (z1 - z0) * w; tri([a[0], a[1], z1, nu, nv, 0, h0, y1], [a[0], a[1], z0, nu, nv, 0, h0, y0], [b[0], b[1], z0, nu, nv, 0, h1, y0]); tri([a[0], a[1], z1, nu, nv, 0, h0, y1], [b[0], b[1], z0, nu, nv, 0, h1, y0], [b[0], b[1], z1, nu, nv, 0, h1, y1]); } }
    }
    const g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.BufferAttribute(Float32Array.from(P), 3)); g.setAttribute('normal', new Z.S.BufferAttribute(Float32Array.from(N), 3)); g.setAttribute('uv', new Z.S.BufferAttribute(Float32Array.from(T), 2)); return g;
  }

  // what is left of the wall: drawn and solid
  function rebuild(fr) {
    const { d, g } = fr, w = W(); for (const s of fr.skins) if (s.m.parent) s.m.parent.remove(s.m); if (fr.meshes) for (const m of fr.meshes) { g.remove(m); m.geometry.dispose(); }
    for (const k of g.children.slice()) if (k.userData.crack) { g.remove(k); k.geometry && k.geometry.dispose(); }
    fr.meshes = []; const list = []; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) list.push(i); const has = (i) => !fr.gone[i];
    if (list.length) for (const s of fr.skins) { const m = new Z.S.Mesh(shape(fr, s, list, has, fr.L / 2, fr.H / 2, true), s.mat); m.castShadow = s.m.castShadow; m.receiveShadow = true; m.userData.noFarShadow = true; if (s.m.userData.cullDist) m.userData.cullDist = s.m.userData.cullDist; g.add(m); fr.meshes.push(m); }
    // bars bent out of broken concrete, laths and studs in plaster
    if (list.length && !fr.flat && (fr.kind === 'concrete' || fr.kind === 'plaster')) bones(fr, has);
    // solid: a grid of small squares, those still mostly there gathered into boxes
    const q = fr.flat ? 0.2 : 0.12, nu = Math.max(1, Math.round(fr.L / q)), nv = fr.pat.rows || Math.max(1, Math.round(fr.H / q)), full = new Uint8Array(nu * nv); fr.grid = [nu, nv]; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const c = fr.pat.at((i + 0.5) / nu * fr.L, (j + 0.5) / nv * fr.H); if (c >= 0 && !fr.gone[c]) full[j * nu + i] = 1; }
    const was = d.cols[0] || fr.col0; if (!fr.col0) fr.col0 = was; for (const c of d.cols) if (c) w.removeCol(c); if (d.chunk && d.chunk.cols) d.chunk.cols = d.chunk.cols.filter(c => !d.cols.includes(c)); d.cols = [];
    { const lo = Math.ceil(0.42 / fr.H * nv), hi = Math.min(nv, Math.floor(1.72 / fr.H * nv)); let best = 0, at = 0, run = 0; if (fr.H > 1.9 && !fr.flat) for (let i = 0; i <= nu; i++) { let clear = i < nu; for (let j = lo; j < hi && clear; j++) if (full[j * nu + i]) clear = false; if (clear) run++; else { if (run > best) { best = run; at = i - run / 2; } run = 0; } } if (!fr.flat) way(fr, best * fr.L / nu > 0.66 ? at / nu * fr.L : -1); }
    const done = new Uint8Array(nu * nv); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (!full[j * nu + i] || done[j * nu + i]) continue; let a = 1, b = 1; while (i + a < nu && full[j * nu + i + a] && !done[j * nu + i + a]) a++; grow: while (j + b < nv) { for (let k = 0; k < a; k++) if (!full[(j + b) * nu + i + k] || done[(j + b) * nu + i + k]) break grow; b++; } for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) done[(j + y) * nu + i + x] = 1;
      const u0 = i / nu * fr.L, u1 = (i + a) / nu * fr.L, v0 = j / nv * fr.H, v1 = (j + b) / nv * fr.H, t = fr.T / 2, A = toWorld(fr, u0, v0, -t, _p.clone()), B = toWorld(fr, u1, v1, t, _q2.clone()); let c;
      if (fr.flat) c = { t: 'f', x0: Math.min(A.x, B.x), x1: Math.max(A.x, B.x), z0: Math.min(A.z, B.z), z1: Math.max(A.z, B.z), y: was.y, mat: was.mat }; else if (was && was.t === 'b') c = { t: 'b', x0: Math.min(A.x, B.x), x1: Math.max(A.x, B.x), z0: Math.min(A.z, B.z), z1: Math.max(A.z, B.z), y0: A.y, y1: B.y, mat: was.mat }; else c = w.makeOBB((A.x + B.x) / 2, (A.z + B.z) / 2, u1 - u0, fr.T, d.yaw || 0, A.y, B.y, was ? was.mat : d.mat);
      c.destruct = d; w.addCol(c, d.chunk ? d.chunk.cols : null); d.cols.push(c); }
    g.userData.live = true; g.updateMatrixWorld(true); if (Z.Zombies && Z.Zombies.invalidateNav) Z.Zombies.invalidateNav();
  }
  // holes someone fits through: the dead find their way through them (zombie.js)
  F.ways = new Set();
  const way = (fr, u) => { if (fr.way) { F.ways.delete(fr.way); fr.way = null; } if (u < 0) return; const p = toWorld(fr, u, 0.1, 0, new V3()), nx = Math.sin(fr.d.yaw || 0), nz = Math.cos(fr.d.yaw || 0); F.ways.add(fr.way = { x: p.x, y: p.y, z: p.z, nx, nz, chunk: fr.d.chunk }); };
  // steel in concrete and laths behind plaster, standing out of the edge of a hole
  function bones(fr, has) {
    const w = W(), M = w.M, P = [], steel = fr.kind === 'concrete', step = steel ? 0.42 : 0.4, r = steel ? 0.008 : 0.02;
    for (let u = step * 0.6; u < fr.L; u += step) for (let v = 0.12; v < fr.H - 0.1; v += 0.12) { const a = fr.pat.at(u, v), b = fr.pat.at(u, v + 0.12); if (a < 0 || b < 0 || has(a) === has(b)) continue; const up = has(a), len = steel ? 0.10 + hash(Math.round(u * 50), Math.round(v * 50)) * 0.26 : Math.min(0.5, 0.2 + hash(Math.round(u * 50), Math.round(v * 50)) * 0.5), g = steel ? Z.Geo.cylinder(r, r, len, 5) : w.boxGeo(0.045, len, Math.min(0.07, fr.T * 0.6), 1); g.applyMatrix4(new Z.M.Matrix4().makeRotationFromEuler(new Z.M.Euler(steel ? (hash(u * 90 | 0, v * 90 | 0, 1) - 0.5) * 1.1 : 0, 0, steel ? (hash(u * 90 | 0, v * 90 | 0, 2) - 0.5) * 1.1 : 0))); const y = v + 0.06 + (up ? 1 : -1) * len * 0.42 - fr.H / 2; g.applyMatrix4(new Z.M.Matrix4().makeTranslation(fr.ax === 'x' ? u - fr.L / 2 : 0, y, fr.ax === 'x' ? 0 : u - fr.L / 2)); P.push(g); }
    if (!P.length) return; const m = new Z.S.Mesh(P.length > 1 ? w.merge(P) : P[0], steel ? M.rust || M.iron : M.wood); m.castShadow = true; m.receiveShadow = true; m.userData.noFarShadow = true; fr.g.add(m); fr.meshes.push(m);
  }

  // ---------------------------------------------------------------- blows
  // at: where, in the world; r: how wide the blow is; dmg: how hard; from: the middle of a blast (then every cell feels it
  // by its own distance), dir: which way things are thrown. Returns how many cells went.
  F.hit = (d, at, dmg, o = {}) => {
    const fr = prepare(d); if (!fr || !d.alive) return -1; const t0 = performance.now(), [u, v] = toLocal(fr, at), r = o.r || 0.12, lost = []; if (!fr.touched) { fr.touched = true; }
    const { cells } = fr.pat, S = fr.S;
    if (o.blast) { for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { const c = cells[i], q = toWorld(fr, c.u, c.v, 0, _q2), l = hypot(q.x - at.x, q.y - at.y, q.z - at.z); if (l > r) continue; fr.hp[i] -= dmg * (1 - l / r) * (0.85 + hash(i, 21) * 0.3); if (fr.hp[i] <= 0) lost.push(i); } }
    else {
      // the solid squares round a hole don't follow its edge exactly: a shot that meets one works on the piece that square stands for
      let aim = fr.pat.at(u, v); if (fr.grid && (aim < 0 || fr.gone[aim])) { const [nu, nv] = fr.grid, i = clamp(Math.floor(u / fr.L * nu), 0, nu - 1), j = clamp(Math.floor(v / fr.H * nv), 0, nv - 1); aim = -1; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { if (i + a < 0 || i + a >= nu || j + b < 0 || j + b >= nv) continue; const c = fr.pat.at((i + a + 0.5) / nu * fr.L, (j + b + 0.5) / nv * fr.H); if (c >= 0 && !fr.gone[c]) { aim = c; break; } } }
      const near = []; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { const c = cells[i], du = Math.max(c.u0 - u, 0, u - c.u1), dv = Math.max(c.v0 - v, 0, v - c.v1), l = hypot(du, dv); if (l < r || i === aim) near.push([i, Math.min(l, r * 0.99)]); }
      if (!near.length) { let b = -1, bd = 1e9; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { const c = cells[i], l = hypot(c.u - u, c.v - v); if (l < bd) { bd = l; b = i; } } if (b >= 0 && bd < 0.7) near.push([b, 0]); }
      const first = aim >= 0 ? aim : fr.pat.at(u, v), many = Math.max(1, near.length * 0.45); for (const [i, l] of near) { const k = i === first ? 1 : r > 0.3 ? 1 - 0.6 * l / r : (1 - l / r) * 0.75 / many; fr.hp[i] -= dmg * k; for (const j of cells[i].near) if (!fr.gone[j]) fr.hp[j] -= dmg * k * S.spread / cells[i].near.length; }
      for (let i = 0; i < fr.n; i++) if (!fr.gone[i] && fr.hp[i] <= 0) lost.push(i);
    }
    if (lost.length) { for (const i of lost) fr.gone[i] = 1; const loose = unheld(fr); for (const L of loose) for (const i of L) fr.gone[i] = 1; fr.left = 0; let a = 0; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { fr.left++; a += cells[i].area; } fr.keep = a / fr.area; F.stats.breaks++;
      throwOut(fr, lost, at, o, dmg); for (const L of loose) drop(fr, L, o.dir); if (fr.left) rebuild(fr); bare(fr); shake(fr); }
    F.stats.ms = performance.now() - t0; return lost.length;
  };
  // Something gave way. Shortly after, what rested on it is asked again whether anything holds it: the floor over a wall,
  // the walls on a floor, and the things that stood on it. So a house comes down storey by storey, as far as it must.
  const LOOK = [], SAG = []; F.look = LOOK;
  function shake(fr) {
    F._sweep = 5; const d = fr.d, b = d.building; if (!b || !b.destructWalls) return; const y = fr.flat ? (fr.col0 || d.cols[0] || { y: d.y + 0.15 }).y : d.y + d.h, R = hypot(fr.L, fr.H) / 2 + 0.6; toWorld(fr, fr.L / 2, fr.H / 2, 0, _q2); const X = _q2.x, Zz = _q2.z;
    for (const o of b.destructWalls) { if (!o.alive || o === d || LOOK.some(q => q[0] === o)) continue; const fl = o.kind === 'roof'; if (fl === fr.flat) { if (fl || Math.abs(o.y - d.y) > 0.3 || hypot(o.x - X, o.z - Zz) > R + o.w / 2) continue; } else if (Math.abs((fl ? o.y + 0.15 : o.y) - y) > 0.5 || (!fl && !fr.flat)) continue; else if (!fl && hypot(o.x - X, o.z - Zz) > R + o.w / 2) continue; if (!fr.flat && fl && !d.loadBearing) continue; LOOK.push([o, 0.22 + hash(Math.round(o.x * 9), Math.round(o.z * 9), 5) * 0.3]); }
    F.bitsNear(b, X, fr.flat ? y + 0.4 : d.y + d.h / 2, Zz, R + (fr.flat ? 0.3 : 0.6), (o) => LOOK.push([o, 0.25 + hash(Math.round(o.x * 9), Math.round(o.z * 9), 6) * 0.3])); SAG.push([b, X, y, Zz, R, 1.0]);
    if (fr.flat) loosen(fr, y); if (fr.flat && d.chunk) { let n = 0; for (const o of d.chunk.destructs || []) if (o.alive && n < 14 && !/^wall|roof|tree|lamp/.test(o.kind) && Math.abs(o.y - y) < 0.35 && goneAt(fr, o.x, y - 0.1, o.z)) { n++; LOOK.push([o, 0.08 + n * 0.03, true]); } if (Z.Physics && Z.Physics.wakeNear) Z.Physics.wakeNear(X, Zz, R, y - 0.3, y + 2.6); }
  }
  F.recheck = (dt) => { for (let i = SAG.length - 1; i >= 0; i--) if ((SAG[i][5] -= dt) < 0) { const q = SAG.splice(i, 1)[0]; if (sag(...q)) SAG.push([q[0], q[1], q[2], q[3], q[4], 0.35]); break; } for (let i = LOOK.length - 1, n = 0; i >= 0 && n < 2; i--) { const q = LOOK[i]; q[1] -= dt; if (q[1] > 0) continue; LOOK.splice(i, 1); n++; const d = q[0]; if (!d.alive) continue; if (q[2]) { Z.Destruct.damage(d, 99999, null, null, { cascade: true }); continue; }
    const fr = prepare(d); if (!fr) continue; const loose = unheld(fr); if (!loose.length) continue; letGo(d, fr, loose); } };
  function letGo(d, fr, loose) { const { cells } = fr.pat; for (const L of loose) for (const k of L) fr.gone[k] = 1; fr.left = 0; let a = 0; for (let k = 0; k < fr.n; k++) if (!fr.gone[k]) { fr.left++; a += cells[k].area; } fr.keep = a / fr.area; if (Z.Batch) Z.Batch.wake(d.meshes);
    for (const L of loose) drop(fr, L, null); toWorld(fr, fr.L / 2, fr.H / 2, 0, _q2); const at = _q2.clone(); if (Z.FX && Z.FX.demolitionPlume) Z.FX.demolitionPlume(at, null, d.mat, clamp(loose.length * 0.3 + (1 - fr.keep), 0.4, 1.4)); if (Z.Audio && Z.Audio.creak) Z.Audio.creak(at);
    if (fr.left && fr.keep > (fr.flat ? 0.06 : 0.2)) { rebuild(fr); bare(fr); shake(fr); } else Z.Destruct.damage(d, 99999, null, null, { cascade: true }); }
  // groups of cells that nothing carries: not standing on the floor, not keyed into the wall beside, not hung from above
  // What only holds on by a thread goes too: pieces with hardly a neighbour left, one after the other, and what reaches
  // further out from the wall beside it (or hangs lower from what is above it) than such a wall can.
  function thin(fr, mark, up, nb) {
    const { cells } = fr.pat, few = fr.S.few || 1, foot = (i) => (cells[i].edge & 1) && (!up || stands(fr, cells[i].u)), side = (i) => (cells[i].edge & 4 && nb[0]) || (cells[i].edge & 8 && nb[1]), top = (i) => cells[i].edge & 2 && nb[2];
    if (fr.n < 12) return; let k = 0; for (let i = 0; i < fr.n; i++) if (mark[i] && !fr.gone[i]) k++; if (k === fr.n) return;
    const held = (i) => { let n = 0; for (const j of cells[i].near) if (mark[j] && !fr.gone[j]) n++; return n + (foot(i) ? 2 : 0) + (side(i) ? 1 : 0) + (top(i) ? 1 : 0); };
    const D = new Float32Array(fr.n), Q = []; for (let round = 0; round < 3; round++) {
      let go = []; for (let i = 0; i < fr.n; i++) if (mark[i] && !fr.gone[i] && held(i) <= few) go.push(i);
      while (go.length) { const more = []; for (const i of go) { if (!mark[i]) continue; mark[i] = 0; for (const j of cells[i].near) if (mark[j] && !fr.gone[j] && held(j) <= few) more.push(j); } go = more; }
      D.fill(1e9); Q.length = 0; for (let i = 0; i < fr.n; i++) if (mark[i] && !fr.gone[i] && foot(i)) { D[i] = 0; Q.push(i); } for (let h = 0; h < Q.length; h++) for (const j of cells[Q[h]].near) if (mark[j] && !fr.gone[j] && D[j] > 0) { D[j] = 0; Q.push(j); }
      const arm = fr.S.arm || 1.1, L = []; for (let i = 0; i < fr.n; i++) if (mark[i] && !fr.gone[i] && D[i] > 0 && (side(i) || (fr.S.hang && top(i)))) { D[i] = side(i) ? 0.001 : arm * 0.45; L.push(i); }
      for (let h = 0; h < L.length; h++) { const c = cells[L[h]]; for (const j of c.near) if (mark[j] && !fr.gone[j]) { const l = D[L[h]] + hypot(cells[j].u - c.u, cells[j].v - c.v); if (l < D[j] - 1e-4) { D[j] = l; L.push(j); } } }
      let n = 0; for (let i = 0; i < fr.n; i++) if (mark[i] && !fr.gone[i] && D[i] > arm) { mark[i] = 0; n++; } if (!n) break;
    }
  }
  function unheld(fr) {
    const { cells } = fr.pat, mark = new Uint8Array(fr.n);
    if (fr.flat) { // a floor: on the walls under it, and no further out from them than it can reach
      const D = new Float32Array(fr.n).fill(1e9), Q = [], y = fr.d.cols.length ? (fr.col0 || fr.d.cols[0]).y - 0.3 : 0; let any = false; for (let i = 0; i < fr.n; i++) if (!fr.gone[i] && carried(fr, cells[i], y)) { D[i] = 0; Q.push(i); any = true; }
      for (let k = 0; k < Q.length; k++) { const i = Q[k], c = cells[i]; for (const j of c.near) if (!fr.gone[j]) { const l = D[i] + hypot(cells[j].u - c.u, cells[j].v - c.v); if (l < D[j] - 1e-4) { D[j] = l; Q.push(j); } } }
      if (fr.span == null) { let m = 0; for (let i = 0; i < fr.n; i++) if (D[i] < 1e8) m = Math.max(m, D[i]); fr.span = any ? Math.max(fr.S.reach, m * 1.08) : -1; } for (let i = 0; i < fr.n; i++) if (fr.span < 0 || D[i] <= fr.span) mark[i] = 1;
    } else {
      const Q = [], nb = beside(fr), up = fr.d.floor > 0 || fr.d.lift; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { const e = cells[i].edge; if (((e & 1) && (!up || stands(fr, cells[i].u))) || ((e & 4) && nb[0]) || ((e & 8) && nb[1]) || ((e & 2) && fr.S.hang && nb[2])) { mark[i] = 1; Q.push(i); } }
      while (Q.length) for (const j of cells[Q.pop()].near) if (!fr.gone[j] && !mark[j]) { mark[j] = 1; Q.push(j); }
      thin(fr, mark, up, nb);
    }
    const out = []; for (let i = 0; i < fr.n; i++) if (!fr.gone[i] && !mark[i]) { const L = [i]; mark[i] = 1; for (let k = 0; k < L.length; k++) for (const j of cells[L[k]].near) if (!fr.gone[j] && !mark[j]) { mark[j] = 1; L.push(j); } out.push(L); } return out;
  }
  const solidUnder = (x, y, z, own) => { const cs = W().colsAt(x, z); if (cs) for (const c of cs) { if (c.off || c.body || c.destruct === own) continue; if (c.t === 'f') { if (Math.abs(c.y - y) < 0.42 && x > c.x0 - 0.02 && x < c.x1 + 0.02 && z > c.z0 - 0.02 && z < c.z1 + 0.02) return true; continue; } if (c.t === 'r' || (c.destruct && !c.destruct.kind.startsWith('wall')) || c.y0 > y || c.y1 < y - 0.15) continue; if (c.t === 'c' ? hypot(x - c.x, z - c.z) < c.r + 0.1 : c.t === 'obb' ? Math.abs((x - c.x) * c.cos - (z - c.z) * c.sin) < c.hx + 0.1 && Math.abs((x - c.x) * c.sin + (z - c.z) * c.cos) < c.hz + 0.1 : x > c.x0 - 0.1 && x < c.x1 + 0.1 && z > c.z0 - 0.1 && z < c.z1 + 0.1) return true; } return y < W().heightAt(x, z) + 0.1; };
  // a piece of floor with the top of a wall under it somewhere; a piece of wall with floor or wall under its foot
  const carried = (fr, c, y) => { for (const k of [0, 0.5, 0.92]) for (const p of k ? c.poly : [[c.u, c.v]]) { const q = toWorld(fr, c.u + (p[0] - c.u) * k, c.v + (p[1] - c.v) * k, 0, _q2), cs = W().colsAt(q.x, q.z); if (cs) for (const o of cs) if (!o.off && o.t !== 'f' && o.t !== 'r' && !o.body && !(o.destruct && !o.destruct.kind.startsWith('wall')) && o.y0 < y && o.y1 > y - 0.35 && (o.t === 'c' ? hypot(q.x - o.x, q.z - o.z) < o.r + 0.1 : o.t === 'obb' ? Math.abs((q.x - o.x) * o.cos - (q.z - o.z) * o.sin) < o.hx + 0.12 && Math.abs((q.x - o.x) * o.sin + (q.z - o.z) * o.cos) < o.hz + 0.12 : q.x > o.x0 - 0.12 && q.x < o.x1 + 0.12 && q.z > o.z0 - 0.12 && q.z < o.z1 + 0.12)) return true; } return false; };
  const stands = (fr, u) => { const p = toWorld(fr, u, -0.12, 0, _q2); return solidUnder(p.x, p.y, p.z, fr.d); };
  // is there still wall at this panel's left end, right end and above it?
  function beside(fr) {
    const w = W(), at = (u, v) => { const p = toWorld(fr, u, v, 0, _q2), cs = w.colsAt(p.x, p.z); if (cs) for (const c of cs) { if (c.off || (c.destruct && c.destruct === fr.d)) continue; if (c.t === 'f' ? Math.abs(c.y - p.y) < 0.4 && p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1 : (c.t === 'b' || c.t === 'obb') && p.y > c.y0 - 0.05 && p.y < c.y1 + 0.05 && p.x > c.x0 - 0.02 && p.x < c.x1 + 0.02 && p.z > c.z0 - 0.02 && p.z < c.z1 + 0.02) return true; } return false; };
    const side = (u) => [0.15, 0.4, 0.65, 0.9].some(k => at(u, fr.H * k)); return [side(-0.12), side(fr.L + 0.12), [0.2, 0.5, 0.8].some(k => at(fr.L * k, fr.H + 0.12))];
  }

  // ---------------------------------------------------------------- what hung on it
  // Marks and leaves go with the bricks they were on. Frames, pictures, sills, pipes and the like are part of the block's
  // joined shapes: those that touch nothing solid any more are cut out of them and fall, a few milliseconds of it a frame.
  const STRIP = [], AGAIN = new Map(), SETTLE = new Map(); let job = null; // (asked once more when all is quiet: what held a shutter or a pipe may have gone after it was looked at)
  const goneAt = (fr, x, y, z, k = 0.06) => { _p.set(x, y, z).applyMatrix4(fr.inv); const t = fr.flat ? _p.y : fr.ax === 'x' ? _p.z : _p.x, u = (fr.ax === 'z' ? _p.z : _p.x) + fr.L / 2, v = (fr.flat ? _p.z : _p.y) + fr.H / 2; if (Math.abs(t) > fr.T / 2 + 0.5) return false; const c = fr.pat.at(u, v); if (c >= 0) return !!fr.gone[c]; if (u < -k || v < -k || u > fr.L + k || v > fr.H + k) return false; const q = fr.pat.at(clamp(u, 0.01, fr.L - 0.01), clamp(v, 0.01, fr.H - 0.01)); return q >= 0 && !!fr.gone[q]; };
  function bare(fr) {
    const d = fr.d; if (!fr.inv) { fr.g.updateWorldMatrix(true, false); fr.inv = new Z.M.Matrix4().copy(fr.g.matrixWorld).invert(); } const at = (x, y, z) => goneAt(fr, x, y, z), R = hypot(fr.L, fr.H) / 2 + 0.4; toWorld(fr, fr.L / 2, fr.H / 2, 0, _q2);
    if (Z.FX && Z.FX.wipe) Z.FX.wipe(_q2.x, _q2.y, _q2.z, R, at); if (Z.Glass) Z.Glass.loosen(_q2.x, _q2.y, _q2.z, R, at); if (d.building && Z.Overgrow && Z.Overgrow.cut) Z.Overgrow.cut(d, at); if (d.chunk && !STRIP.some(q => q.fr === fr)) STRIP.push({ fr, chunk: d.chunk }); if (d.building) { if (!d.building.based) { Object.defineProperty(d.building, 'based', { value: true }); const c = fr.col0 || d.cols[0]; settle(d.building, c ? [c.t === 'f' ? [c.x0, c.y - 0.32, c.z0, c.x1, c.y + 0.06, c.z1] : [c.x0, c.y0, c.z0, c.x1, c.y1, c.z1]] : []); } SETTLE.set(d.building, 1.1); } if (d.chunk) AGAIN.set(fr, { chunk: d.chunk, t: 1.0 }); if (d.building && d.building.lodShell) AFAR.set(d.building, 0.8);
  }
  // From 45 m on a building is drawn as one plain shape. Once broken that is what is left of its outer walls, holes and all.
  const AFAR = new Map();
  function afar(b) {
    const o = b.lodShell; if (!o || !o.parent) return; o.updateWorldMatrix(true, false); const inv = o.matrixWorld.clone().invert(), L = []; for (const d of b.destructWalls || []) if (d.alive && d.loadBearing && d.meshes[0] && d.meshes[0].parent) { const m = d.frac && d.frac.meshes ? d.frac.meshes[0] : d.meshes[0].children[0]; if (!m || !m.geometry) continue; m.updateWorldMatrix(true, false); let g = m.geometry; g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k); g.applyMatrix4(_mm.multiplyMatrices(inv, m.matrixWorld)); L.push(g); }
    if (Z.Batch) Z.Batch.wake(o); if (!L.length) { o.parent.remove(o); b.lodShell = null; return; } const old = o.geometry; o.geometry = W().merge(L); if (b.shellOwn) old.dispose(); else Object.defineProperty(b, 'shellOwn', { value: true }); F.stats.shells = (F.stats.shells || 0) + 1;
  }
  const boxOf = () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], meet = (a, b, e) => a[0] - e < b[3] && b[0] - e < a[3] && a[1] - e < b[4] && b[1] - e < a[4] && a[2] - e < b[5] && b[2] - e < a[5];
  const holds = (x, y, z, e) => { const cs = W().colsAt(x, z); if (cs) for (const c of cs) { if (c.off || c.body || (c.destruct && !c.destruct.kind.startsWith('wall') && c.destruct.kind !== 'roof')) continue; if (c.t === 'f') { if (Math.abs(c.y - y) < 0.3 && x > c.x0 - e && x < c.x1 + e && z > c.z0 - e && z < c.z1 + e) return true; continue; } if (c.t === 'r' || y < c.y0 - e || y > c.y1 + e) continue; if (c.t === 'c') { if (hypot(x - c.x, z - c.z) < c.r + e) return true; } else if (c.t === 'obb') { const dx = x - c.x, dz = z - c.z; if (Math.abs(dx * c.cos - dz * c.sin) < c.hx + e && Math.abs(dx * c.sin + dz * c.cos) < c.hz + e) return true; } else if (x > c.x0 - e && x < c.x1 + e && z > c.z0 - e && z < c.z1 + e) return true; } return y < W().heightAt(x, z) + 0.06; };
  const _mm = new Z.M.Matrix4();
  const SHELLS = new WeakMap();
  // corners of some separate pieces, as arrays round their middle, square to the way the thing stands (yaw)
  const _back = new Z.M.Quaternion(), _up = new V3(0, 1, 0), _nm = new Z.M.Matrix3();
  function corners(p, cx, cy, cz, he) {
    const src = p.o.geometry, N = src.attributes.normal, uv = src.attributes.uv, col = src.attributes.color, n = p.vi.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tex = new Float32Array(n * 2), cc = col ? new Float32Array(n * 3) : null; _nm.getNormalMatrix(p.o.matrixWorld);
    for (let i = 0; i < n; i++) { _p.set(p.pts[i * 3] - cx, p.pts[i * 3 + 1] - cy, p.pts[i * 3 + 2] - cz).applyQuaternion(_back); pos[i * 3] = _p.x; pos[i * 3 + 1] = _p.y; pos[i * 3 + 2] = _p.z; he[0] = Math.max(he[0], Math.abs(_p.x)); he[1] = Math.max(he[1], Math.abs(_p.y)); he[2] = Math.max(he[2], Math.abs(_p.z)); const v = p.vi[i]; if (N) { _p.set(N.getX(v), N.getY(v), N.getZ(v)).applyMatrix3(_nm).normalize().applyQuaternion(_back); nor[i * 3] = _p.x; nor[i * 3 + 1] = _p.y; nor[i * 3 + 2] = _p.z; } if (uv) { tex[i * 2] = uv.getX(v); tex[i * 2 + 1] = uv.getY(v); } if (cc) { cc[i * 3] = col.getX(v); cc[i * 3 + 1] = col.getY(v); cc[i * 3 + 2] = col.getZ(v); } }
    return { pos, nor, tex, cc };
  }
  const geoOf = (q) => { const g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.BufferAttribute(q.pos, 3)); g.setAttribute('normal', new Z.S.BufferAttribute(q.nor, 3)); g.setAttribute('uv', new Z.S.BufferAttribute(q.tex, 2)); if (q.cc) g.setAttribute('color', new Z.S.BufferAttribute(q.cc, 3)); return g; };
  const isMetal = (m) => { const M = W().M; return m === M.iron || m === M.steel || m === M.rust || m.metalness > 0.5; };
  // one falling body from some pieces that hang together
  function whole(G, yaw, chunk, dens = 350) {
    const b = boxOf(); for (const p of G) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p.b[k]); b[k + 3] = Math.max(b[k + 3], p.b[k + 3]); } if (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < 0.07) return null;
    const cx = (b[0] + b[3]) / 2, cy = (b[1] + b[4]) / 2, cz = (b[2] + b[5]) / 2, g = new Z.S.Group(), he = [0.012, 0.012, 0.012]; let metal = 0; g.position.set(cx, cy, cz); g.quaternion.setFromAxisAngle(_up, yaw); _back.copy(g.quaternion).invert();
    for (const p of G) { const me = new Z.S.Mesh(geoOf(corners(p, cx, cy, cz, he)), p.o.material); me.castShadow = p.o.castShadow; me.receiveShadow = true; g.add(me); if (isMetal(p.o.material)) metal++; }
    return add({ g, he, m: Math.max(0.3, he[0] * he[1] * he[2] * 8 * dens), snd: metal * 2 > G.length ? 'metal' : 'wood', kind: 'dress', chunk });
  }
  // the separate pieces of a thing, ready to be thrown about
  function partsOf(d) {
    const out = []; for (const m of d.meshes) if (m) { m.updateWorldMatrix(true, true); m.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || Array.isArray(o.material) || !o.geometry.attributes.position) return; const it = shells(o); let r; do r = it.next(); while (!r.done); const D = r.value, P = o.geometry.attributes.position.array, ix = o.geometry.index && o.geometry.index.array, E = o.matrixWorld.elements, one = D === 1; for (let k = 0; k < (one ? 1 : D.n); k++) { const q = { o, b: one ? boxOf() : D.box.slice(k * 6, k * 6 + 6), pts: [], vi: [] }, t0 = one ? 0 : D.at[k], t1 = one ? ((ix ? ix.length : P.length / 3) / 3) | 0 : D.at[k + 1]; for (let t = t0; t < t1; t++) { const tr = one ? t : D.tris[t]; for (let j = 0; j < 3; j++) { const v = ix ? ix[tr * 3 + j] : tr * 3 + j, x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], X = E[0] * x + E[4] * y + E[8] * z + E[12], Y = E[1] * x + E[5] * y + E[9] * z + E[13], K = E[2] * x + E[6] * y + E[10] * z + E[14]; q.vi.push(v); q.pts.push(X, Y, K); if (one) { q.b[0] = Math.min(q.b[0], X); q.b[1] = Math.min(q.b[1], Y); q.b[2] = Math.min(q.b[2], K); q.b[3] = Math.max(q.b[3], X); q.b[4] = Math.max(q.b[4], Y); q.b[5] = Math.max(q.b[5], K); } } } q.v = (q.b[3] - q.b[0] + 0.01) * (q.b[4] - q.b[1] + 0.01) * (q.b[5] - q.b[2] + 0.01); out.push(q); } }); }
    return out;
  }
  // A solid cut in two by a plane (through c, facing n): the corners on either side, each closed with a flat face of its own stuff
  function halve(q, c, n) {
    const out = [0, 1].map(() => ({ pos: [], nor: [], tex: [], cc: q.cc ? [] : null })), rim = [], V = q.pos, put = (o, a) => { o.pos.push(a[0], a[1], a[2]); o.nor.push(a[3], a[4], a[5]); o.tex.push(a[6], a[7]); if (o.cc) o.cc.push(a[8], a[9], a[10]); }, at = (i) => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2], q.nor[i * 3], q.nor[i * 3 + 1], q.nor[i * 3 + 2], q.tex[i * 2], q.tex[i * 2 + 1], q.cc ? q.cc[i * 3] : 1, q.cc ? q.cc[i * 3 + 1] : 1, q.cc ? q.cc[i * 3 + 2] : 1], S = (a) => (a[0] - c.x) * n.x + (a[1] - c.y) * n.y + (a[2] - c.z) * n.z;
    for (let i = 0; i + 2 < V.length / 3; i += 3) { const T = [at(i), at(i + 1), at(i + 2)], D = T.map(S); for (const s of [0, 1]) { const sg = s ? -1 : 1, P = []; for (let k = 0; k < 3; k++) { const a = T[k], b = T[(k + 1) % 3], da = D[k] * sg, db = D[(k + 1) % 3] * sg; if (da >= 0) P.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db), m = a.map((v, j) => v + (b[j] - v) * t); P.push(m); if (!s) rim.push(m); } } for (let k = 1; k + 1 < P.length; k++) { put(out[s], P[0]); put(out[s], P[k]); put(out[s], P[k + 1]); } } }
    if (rim.length > 2) { let x = 0, y = 0, z = 0; for (const r of rim) { x += r[0]; y += r[1]; z += r[2]; } x /= rim.length; y /= rim.length; z /= rim.length; const e1 = new V3(Math.abs(n.y) < 0.8 ? 0 : 1, Math.abs(n.y) < 0.8 ? 1 : 0, 0).cross(n).normalize(), e2 = new V3().crossVectors(n, e1), R = rim.map(r => { const dx = r[0] - x, dy = r[1] - y, dz = r[2] - z; return [dx * e1.x + dy * e1.y + dz * e1.z, dx * e2.x + dy * e2.y + dz * e2.z, r]; }).sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])); const col = rim[0].slice(8); for (const s of [0, 1]) { const f = s ? 1 : -1, C = (u, v, r) => [r ? r[0] : x, r ? r[1] : y, r ? r[2] : z, n.x * f, n.y * f, n.z * f, u * 0.7 + 0.5, v * 0.7 + 0.5, ...col]; for (let k = 0; k < R.length; k++) { const a = R[k], b = R[(k + 1) % R.length]; const A = C(a[0], a[1], a[2]), B = C(b[0], b[1], b[2]), O = C(0, 0); if (f > 0) { put(out[s], O); put(out[s], A); put(out[s], B); } else { put(out[s], O); put(out[s], B); put(out[s], A); } } } }
    return out.filter(o => o.pos.length > 8).map(o => ({ pos: Float32Array.from(o.pos), nor: Float32Array.from(o.nor), tex: Float32Array.from(o.tex), cc: o.cc ? Float32Array.from(o.cc) : null }));
  }
  // one solid piece cracks into four to eight
  function crack(p, yaw, d, seed, dens, made) {
      const m0 = (p.b[0] + p.b[3]) / 2, m1 = (p.b[1] + p.b[4]) / 2, m2 = (p.b[2] + p.b[5]) / 2;
      const he = [0, 0, 0]; _back.setFromAxisAngle(_up, yaw).invert(); const src = corners(p, m0, m1, m2, he); let Q = [src]; const cuts = he[0] * he[1] * he[2] > 0.25 ? 3 : 2;
      for (let k = 0; k < cuts; k++) { const N = []; for (const q of Q) { const b = boxOf(); for (let i = 0; i < q.pos.length; i += 3) for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], q.pos[i + j]); b[j + 3] = Math.max(b[j + 3], q.pos[i + j]); } const w = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], ax = w.indexOf(Math.max(...w)), h = (i) => hash(seed + N.length * 7, k, i) - 0.5, n = new V3(ax === 0 ? 1 : h(1) * 0.9, ax === 1 ? 1 : h(2) * 0.9, ax === 2 ? 1 : h(3) * 0.9).normalize(), c = new V3((b[0] + b[3]) / 2 + h(4) * w[0] * 0.3, (b[1] + b[4]) / 2 + h(5) * w[1] * 0.3, (b[2] + b[5]) / 2 + h(6) * w[2] * 0.3); N.push(...halve(q, c, n)); } Q = N; }
      const rot = new Z.M.Quaternion().setFromAxisAngle(_up, yaw); for (const q of Q) { const b = boxOf(); for (let i = 0; i < q.pos.length; i += 3) for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], q.pos[i + j]); b[j + 3] = Math.max(b[j + 3], q.pos[i + j]); } const c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], h2 = [Math.max(0.03, (b[3] - b[0]) / 2), Math.max(0.03, (b[4] - b[1]) / 2), Math.max(0.03, (b[5] - b[2]) / 2)]; for (let i = 0; i < q.pos.length; i++) q.pos[i] -= c[i % 3]; const g = new Z.S.Group(), m = new Z.S.Mesh(geoOf(q), p.o.material); m.castShadow = true; m.receiveShadow = true; g.add(m); g.quaternion.copy(rot); g.position.set(...c).applyQuaternion(rot); g.position.x += m0; g.position.y += m1; g.position.z += m2; made.push(add({ g, he: h2.map(v => v * 0.86), m: Math.max(0.5, h2[0] * h2[1] * h2[2] * 8 * dens * 0.6), snd: /rock|barrier/.test(d.kind) || d.mat === 'stone' ? 'stone' : 'wood', kind: d.kind, chunk: d.chunk })); }
  }
  // A roof slope, a gable, a parapet: a long flat thing chopped into sheets of a metre and a half, each lying in its own plane
  const _n0 = new V3(), _tq = new Z.M.Quaternion();
  function chop(p, yaw, d, seed, dens, made, size, cap) {
    let nx = 0, ny = 0, nz = 0; { const T = p.pts, B = new Map(); for (let i = 0; i + 8 < T.length; i += 9) { _n0.set((T[i + 4] - T[i + 1]) * (T[i + 8] - T[i + 2]) - (T[i + 5] - T[i + 2]) * (T[i + 7] - T[i + 1]), (T[i + 5] - T[i + 2]) * (T[i + 6] - T[i]) - (T[i + 3] - T[i]) * (T[i + 8] - T[i + 2]), (T[i + 3] - T[i]) * (T[i + 7] - T[i + 1]) - (T[i + 4] - T[i + 1]) * (T[i + 6] - T[i])); if (_n0.y < -1e-6 || (Math.abs(_n0.y) < 1e-6 && (_n0.x < -1e-6 || (Math.abs(_n0.x) < 1e-6 && _n0.z < 0)))) _n0.multiplyScalar(-1); const l = _n0.length(); if (l < 1e-6) continue; const k = Math.round(_n0.x / l * 8) + ',' + Math.round(_n0.y / l * 8) + ',' + Math.round(_n0.z / l * 8), e = B.get(k) || [0, 0, 0, 0]; e[0] += l; e[1] += _n0.x; e[2] += _n0.y; e[3] += _n0.z; B.set(k, e); } let m = 0; for (const e of B.values()) if (e[0] > m) { m = e[0]; nx = e[1]; ny = e[2]; nz = e[3]; } }
    const rot = new Z.M.Quaternion().setFromAxisAngle(_up, yaw); _n0.set(nx, ny, nz).normalize(); if (_n0.y > 0.3 && _n0.y < 0.995) rot.premultiply(_tq.setFromUnitVectors(_up, _n0));
    const m0 = (p.b[0] + p.b[3]) / 2, m1 = (p.b[1] + p.b[4]) / 2, m2 = (p.b[2] + p.b[5]) / 2, he = [0, 0, 0]; _back.copy(rot).invert(); const box = (q) => { const b = boxOf(); for (let i = 0; i < q.pos.length; i += 3) for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], q.pos[i + j]); b[j + 3] = Math.max(b[j + 3], q.pos[i + j]); } return b; }, long = (b) => Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
    const Q = [corners(p, m0, m1, m2, he)]; Q[0].b = box(Q[0]); for (let k = 0; k < 60 && Q.length < cap; k++) { let at = -1, most = size; for (let i = 0; i < Q.length; i++) { const l = long(Q[i].b); if (l > most) { most = l; at = i; } } if (at < 0) break; const q = Q[at], b = q.b, w = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], ax = w.indexOf(Math.max(...w)), h = (i) => hash(seed, k, i) - 0.5, n = new V3(ax === 0 ? 1 : h(1) * 0.5, ax === 1 ? 1 : h(2) * 0.5, ax === 2 ? 1 : h(3) * 0.5).normalize(), c = new V3((b[0] + b[3]) / 2 + h(4) * w[0] * 0.25, (b[1] + b[4]) / 2 + h(5) * w[1] * 0.25, (b[2] + b[5]) / 2 + h(6) * w[2] * 0.25), R = halve(q, c, n); if (R.length < 2) { q.b = [0, 0, 0, 0, 0, 0]; q.full = b; continue; } for (const r of R) r.b = box(r); Q.splice(at, 1, ...R); }
    for (const q of Q) { const b = q.full || q.b, c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], h2 = [Math.max(0.03, (b[3] - b[0]) / 2), Math.max(0.03, (b[4] - b[1]) / 2), Math.max(0.03, (b[5] - b[2]) / 2)]; for (let i = 0; i < q.pos.length; i++) q.pos[i] -= c[i % 3]; const g = new Z.S.Group(), m = new Z.S.Mesh(geoOf(q), p.o.material); m.castShadow = true; m.receiveShadow = true; g.add(m); g.quaternion.copy(rot); g.position.set(...c).applyQuaternion(rot); g.position.x += m0; g.position.y += m1; g.position.z += m2; made.push(add({ g, he: h2.map(v => v * 0.94), m: Math.max(0.5, h2[0] * h2[1] * h2[2] * 8 * dens), snd: d.mat === 'stone' ? 'stone' : 'wood', kind: 'roof', chunk: d.chunk })); }
  }
  // Furniture, crates, bales, boulders, barriers: what is made of parts comes apart into them, what is solid cracks.
  F.burst = (d, dir, push = 2.4) => {
    if (!F.on || !d.meshes.length) return false; const L = partsOf(d); if (!L.length) return false; const yaw = d.yaw || 0, solid = /rock|barrier|bale/.test(d.kind), seed = (Math.round(d.x * 53) ^ Math.round(d.z * 97)) & 65535, dens = d.kind === 'rock' ? 1500 : d.kind === 'barrier' ? 1600 : d.kind === 'bale' ? 90 : 320, made = []; let whole0 = 0; for (const q of L) whole0 += q.v;
    L.sort((a, b) => b.v - a.v);
    if (d.kind === 'roof') { // slopes, gables and parapets in sheets, what is small on it (vents, trims) whole
      let room = 44; const rest = []; for (const q of L) { const l = Math.max(q.b[3] - q.b[0], q.b[4] - q.b[1], q.b[5] - q.b[2]); if (l < 2 || room < 4) { rest.push(q); continue; } const n0 = made.length; chop(q, yaw, d, seed + n0, dens, made, 1.7, Math.min(room, 16)); room -= made.length - n0; }
      for (const q of rest.slice(0, 14)) { const b = whole([q], yaw, d.chunk, dens); if (b) made.push(b); }
      for (let i = 0; i < made.length; i++) { const b = made[i]; b.v.set((hash(seed, i, 1) - 0.5) * 0.7, -0.4 * hash(seed, i, 2), (hash(seed, i, 3) - 0.5) * 0.7); b.w.set((hash(seed, i, 4) - 0.5) * 1.4, 0, (hash(seed, i, 6) - 0.5) * 1.4); } F.stats.bursts = (F.stats.bursts || 0) + 1; return made.length > 0;
    }
    if (solid || (L[0].v > whole0 * 0.8 && L.length < 4)) {
      crack(L[0], yaw, d, seed, dens, made); for (const q of L.slice(1)) { const b = whole([q], yaw, d.chunk, dens); if (b) made.push(b); }
    } else {
      const most = 11, big = L.slice(0, most).map(q => [q]); for (const q of L.slice(most)) { let b = 0, bd = 1e9; const x = (q.b[0] + q.b[3]) / 2, y = (q.b[1] + q.b[4]) / 2, z = (q.b[2] + q.b[5]) / 2; big.forEach((g, i) => { const p = g[0].b, dd = Math.max(p[0] - x, 0, x - p[3]) + Math.max(p[1] - y, 0, y - p[4]) + Math.max(p[2] - z, 0, z - p[5]) + g.length * 0.004; if (dd < bd) { bd = dd; b = i; } }); big[b].push(q); }
      const tin = /steel|metal|fridge|freezer|locker|cabinet|stove|tub|machine|dumpster|tank|rack|cell/i.test(d.name) || d.mat === 'metal'; for (const G of big) { if (!tin && G[0].v > 0.045 && G[0].v > whole0 * 0.18 && !isMetal(G[0].o.material)) { crack(G[0], yaw, d, seed + made.length, dens * 0.5, made); G.shift(); if (!G.length) continue; } const b = whole(G, yaw, d.chunk, dens); if (b) made.push(b); }
    }
    for (const b of made) { const i = made.indexOf(b), x = b.p.x - d.x, z = b.p.z - d.z, l = hypot(x, z) + 0.2; b.v.set(x / l * 1.1 + (dir ? dir.x * push : 0) + (hash(seed, i, 1) - 0.5) * 1.2, 0.7 + hash(seed, i, 2) * 1.6, z / l * 1.1 + (dir ? dir.z * push : 0) + (hash(seed, i, 3) - 0.5) * 1.2); b.w.set((hash(seed, i, 4) - 0.5) * 8, (hash(seed, i, 5) - 0.5) * 6, (hash(seed, i, 6) - 0.5) * 8); }
    F.stats.bursts = (F.stats.bursts || 0) + 1; return made.length > 0;
  };
  // the separate pieces of a joined shape: for each its triangles and the box round it in the world (1: it is all one piece, or too large)
  function* shells(o) {
    const g = o.geometry, P = g.attributes.position.array, n = g.attributes.position.count, ix = g.index && g.index.array, m = ((ix ? g.index.count : n) / 3) | 0; if (n > 400000) return 1;
    const id = new Int32Array(n), key = new Map(); let nk = 0; const far = 1 / 0.002, bb = [1e9, 1e9, 1e9]; for (let i = 0; i < n * 3; i += 3) { if (P[i] < bb[0]) bb[0] = P[i]; if (P[i + 1] < bb[1]) bb[1] = P[i + 1]; if (P[i + 2] < bb[2]) bb[2] = P[i + 2]; }
    for (let i = 0, k = 0; i < n; i++, k += 3) { const q = (((P[k] - bb[0]) * far + 0.5 | 0) * 65536 + ((P[k + 2] - bb[2]) * far + 0.5 | 0)) * 65536 + ((P[k + 1] - bb[1]) * far + 0.5 | 0); let w = key.get(q); if (w === undefined) key.set(q, w = nk++); id[i] = w; if (i % 6000 === 5999) yield; }
    const par = new Int32Array(nk); for (let i = 0; i < nk; i++) par[i] = i; const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }; for (let t = 0; t < m; t++) { const a = find(id[ix ? ix[t * 3] : t * 3]), b = find(id[ix ? ix[t * 3 + 1] : t * 3 + 1]); par[b] = a; par[find(id[ix ? ix[t * 3 + 2] : t * 3 + 2])] = a; if (t % 9000 === 8999) yield; }
    const no = new Int32Array(nk).fill(-1); let c = 0; const of = new Int32Array(m); for (let t = 0; t < m; t++) { const r = find(id[ix ? ix[t * 3] : t * 3]); of[t] = no[r] < 0 ? (no[r] = c++) : no[r]; } if (c < 1) return 1; yield;
    const at = new Int32Array(c + 1), tris = new Int32Array(m), box = new Float32Array(c * 6), E = o.matrixWorld.elements; for (let t = 0; t < m; t++) at[of[t] + 1]++; for (let k = 0; k < c; k++) { at[k + 1] += at[k]; box.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9], k * 6); } const w = at.slice(); for (let t = 0; t < m; t++) tris[w[of[t]]++] = t; yield;
    for (let t = 0; t < m; t++) { const b = of[t] * 6; for (let j = 0; j < 3; j++) { const v = (ix ? ix[t * 3 + j] : t * 3 + j) * 3, x = P[v], y = P[v + 1], z = P[v + 2], X = E[0] * x + E[4] * y + E[8] * z + E[12], Y = E[1] * x + E[5] * y + E[9] * z + E[13], K = E[2] * x + E[6] * y + E[10] * z + E[14]; if (X < box[b]) box[b] = X; if (Y < box[b + 1]) box[b + 1] = Y; if (K < box[b + 2]) box[b + 2] = K; if (X > box[b + 3]) box[b + 3] = X; if (Y > box[b + 4]) box[b + 4] = Y; if (K > box[b + 5]) box[b + 5] = K; } if (t % 9000 === 8999) yield; }
    return { n: c, at, tris, box, dead: new Uint8Array(c) };
  }
  // everything of a block's joined shapes that comes near a box
  function near(c, ab, only) {
    const own = new Set(); for (const d of c.destructs || []) for (const m of d.meshes || []) if (m) own.add(m); for (const b of c.bodies || []) if (b.mesh) own.add(b.mesh); const cx = (ab[0] + ab[3]) / 2, cy = (ab[1] + ab[4]) / 2, cz = (ab[2] + ab[5]) / 2, R = hypot(ab[3] - cx, ab[4] - cy, ab[5] - cz), ivy = Z.Overgrow && Z.Overgrow.mat && Z.Overgrow.mat();
    const list = [], look = (o) => { if (own.has(o) || o.userData.live || o.userData.batch) return; const g = o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry, p = g && g.attributes.position; if (p && p.count > 5 && o.visible && !Array.isArray(o.material) && (only ? only.includes(o.material) : o.material !== W().M.ground && !(o.userData.decor && o.material === ivy))) { if (!g.boundingSphere) g.computeBoundingSphere(); _p.copy(g.boundingSphere.center).applyMatrix4(o.matrixWorld); if (hypot(_p.x - cx, _p.y - cy, _p.z - cz) < g.boundingSphere.radius * 1.05 + R) list.push(o); } for (const k of o.children) look(k); }; look(c.group); return list;
  }
  function* shellsOf(o) { let D = SHELLS.get(o.geometry); if (!D) { D = yield* shells(o); SHELLS.set(o.geometry, D); yield; } return D; }

  // ---- the bits of wall over and under windows: made into walls that can break once something near them has, or they are hit
  const BITS = []; F.bitJobs = BITS;
  F.wakeBit = (bit, then) => { if (bit.d) { if (then) then(bit.d); return; } let q = BITS.find(j => j.bit === bit); if (!q) BITS.push(q = { bit, chunk: bit.chunk, then: [] }); if (then) q.then.push(then); };
  F.bitsNear = (b, x, y, z, r, then) => { let n = 0; for (const t of b.bits || []) if (!t.d && !t.gone && hypot(t.x - x, t.z - z) < r + t.w / 2 && y > t.y - r && y < t.y + t.h + r) { F.wakeBit(t, then); n++; } return n; };
  function* wakeBit(q) {
    const t = q.bit; if (t.d || t.gone || t.col.off || !t.col._keys) return; const mats = t.skins.map(s => s[0]), c = t.col, ab = [c.x0 - 0.05, c.y0 - 0.05, c.z0 - 0.05, c.x1 + 0.05, c.y1 + 0.05, c.z1 + 0.05]; let cut = 0;
    for (const o of near(t.chunk, ab, mats)) { const D = yield* shellsOf(o); if (D === 1 || !o.parent) continue; const B = D.box; for (let k = 0, i = 0; k < D.n; k++, i += 6) { if (D.dead[k] || B[i] < ab[0] || B[i + 1] < ab[1] || B[i + 2] < ab[2] || B[i + 3] > ab[3] || B[i + 4] > ab[4] || B[i + 5] > ab[5] || B[i + 4] - B[i + 1] < t.h - 0.06 || Math.max(B[i + 3] - B[i], B[i + 5] - B[i + 2]) < t.w - 0.06) continue; if (Z.Batch && Z.Batch.drop) Z.Batch.drop(o, D.tris.slice(D.at[k], D.at[k + 1])); D.dead[k] = 1; cut++; } }
    if (!cut) { t.gone = true; return; } // (not found: it stays as it was)
    const g = new Z.S.Group(), G = t.chunk.group; for (const m of t.make()) g.add(m); g.position.set(t.x - G.position.x, t.y + t.h / 2 - G.position.y, t.z - G.position.z); g.rotation.y = t.theta; g.userData.live = true; G.add(g); g.updateMatrixWorld(true); t.col.bit = null;
    const d = t.d = Z.Destruct.register(Object.assign({ floor: t.f, x: t.x, y: t.y, z: t.z, w: t.w, h: t.h, mesh: g, col: t.col, chunk: t.chunk }, t.reg)); d.lift = t.lift; d.wasBit = true; for (const f of q.then) f(d);
  }
  // When it has gone quiet: is everything that still stands joined to the ground, one way or another? Two pieces of wall up
  // there can lean on each other with nothing under either. Those come down.
  // (`first`: before anything is taken away: what isn't joined to the ground even then is left alone later)
  const EVER = new WeakSet(), within = (b, q) => { for (const d of b.destructWalls) if (Math.hypot(d.x - (q.x0 + q.x1) / 2, d.z - (q.z0 + q.z1) / 2) < d.w / 2 + 0.6 && Math.abs(d.y - q.y0) < 5) return true; return false; };
  function settle(b, first) {
    const w = W(), N = [], cs = new Set(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const d of b.destructWalls || []) { if (d.chunk) cs.add(d.chunk); if (d.x - d.w < x0) x0 = d.x - d.w; if (d.x + d.w > x1) x1 = d.x + d.w; if (d.z - d.w < z0) z0 = d.z - d.w; if (d.z + d.w > z1) z1 = d.z + d.w; }
    for (const c of cs) for (const o of c.cols || []) { if (!o._keys || o.off || o.body || (o.destruct && !/^wall|^roof/.test(o.destruct.kind)) || o.x1 < x0 || o.x0 > x1 || o.z1 < z0 || o.z0 > z1) continue; const f = o.t === 'f', lo = f ? o.y - 0.32 : o.t === 'r' ? Math.min(o.ya, o.yb) - 0.3 : o.y0, hi = f ? o.y + 0.06 : o.t === 'r' ? Math.max(o.ya, o.yb) + 0.1 : o.y1; const X0 = o.t === 'c' ? o.x - o.r : o.x0, X1 = o.t === 'c' ? o.x + o.r : o.x1, Z0 = o.t === 'c' ? o.z - o.r : o.z0, Z1 = o.t === 'c' ? o.z + o.r : o.z1; if (!(X1 >= X0)) continue; N.push({ o, x0: X0, x1: X1, y0: lo, y1: hi, z0: Z0, z1: Z1, on: lo < w.heightAt((X0 + X1) / 2, (Z0 + Z1) / 2) + 0.45 }); }
    N.sort((p, q) => p.x0 - q.x0); const J = N.map(() => []), e = 0.13; for (let i = 0; i < N.length; i++) { const a = N[i]; for (let j = i + 1; j < N.length && N[j].x0 < a.x1 + e; j++) { const c = N[j]; if (c.y0 < a.y1 + e && c.y1 > a.y0 - e && c.z0 < a.z1 + e && c.z1 > a.z0 - e) { J[i].push(j); J[j].push(i); } } }
    if (first) for (const q of first) for (let i = 0; i < N.length; i++) { const c = N[i]; if (c.y0 < q[4] + e && c.y1 > q[1] - e && c.x0 < q[3] + e && c.x1 > q[0] - e && c.z0 < q[5] + e && c.z1 > q[2] - e) for (let j = 0; j < i; j++) { const a = N[j]; if (a.y0 < q[4] + e && a.y1 > q[1] - e && a.x0 < q[3] + e && a.x1 > q[0] - e && a.z0 < q[5] + e && a.z1 > q[2] - e) { J[i].push(j); J[j].push(i); } } }
    const Q = []; for (let i = 0; i < N.length; i++) if (N[i].on) Q.push(i); if (!Q.length) return 0; for (let k = 0; k < Q.length; k++) for (const j of J[Q[k]]) if (!N[j].on) { N[j].on = true; Q.push(j); }
    if (first) { for (const q of N) if (!q.on) EVER.add(q.o.destruct || q.o); return 0; }
    const D = new Map(); let n = 0; for (const q of N) if (!q.on && !EVER.has(q.o.destruct || q.o) && (q.o.destruct ? q.o.destruct.building === b : within(b, q))) { if (q.o.destruct) { if (q.o.destruct.alive) { const L = D.get(q.o.destruct); if (L) L.push(q); else D.set(q.o.destruct, [q]); } } else if (!q.o.bit && q.o.t !== 'f') { n++; w.removeCol(q.o); for (const c of cs) STRIP.push({ chunk: c, ab: [q.x0 - 0.12, q.y0 - 0.12, q.z0 - 0.12, q.x1 + 0.12, q.y1 + 0.12, q.z1 + 0.12], free: flightBox(q.o) }); } }
    for (const [d, L] of D) { n++; const fr = prepare(d); if (!fr || L.length >= d.cols.length) { Z.Destruct.damage(d, 99999, null, null, { cascade: true }); continue; }
      const G = []; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { const c = fr.pat.cells[i], p = toWorld(fr, c.u, c.v, 0, _q2); if (L.some(q => p.x > q.x0 - 0.04 && p.x < q.x1 + 0.04 && p.z > q.z0 - 0.04 && p.z < q.z1 + 0.04 && p.y > q.y0 - 0.1 && p.y < q.y1 + 0.1)) G.push(i); } if (G.length) letGo(d, fr, [G]); }
    F.stats.settled = (F.stats.settled || 0) + n; if (n) { SETTLE.set(b, 1.1); F._sweep = 5; } return n;
  }
  // ---- what is solid and part of the house but nothing one can break, high up: gone when nothing is under or beside it
  // (all the steps of a flight go with it, whatever they lean against)
  const flightBox = (o) => (o.t !== 'r' ? undefined : [o.x0 - 0.04, Math.min(o.ya, o.yb) - 0.15, o.z0 - 0.04, o.x1 + 0.04, Math.max(o.ya, o.yb) + 0.2, o.z1 + 0.04]);
  function sag(b, x, y, z, r) {
    const c = b && b.destructWalls && b.destructWalls[0] && b.destructWalls[0].chunk; if (!c || !c.cols) return; const w = W(), out = []; for (const o of c.cols) { if (!o._keys || o.off || o.body || o.destruct || o.bit || (o.t !== 'b' && o.t !== 'obb') || o.y0 < y - 0.6 || o.y0 > y + 3.6) continue; const cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2; if (hypot(cx - x, cz - z) > r + 1.5 || o.y0 < w.heightAt(cx, cz) + 0.5) continue; const X = o.x1 - o.x0 > o.z1 - o.z0, a = X ? o.x0 : o.z0, e = X ? o.x1 : o.z1; let held = false; for (const k of [0.5, 0.04, 0.96]) if (solidUnder(X ? a + (e - a) * k : cx, o.y0 - 0.1, X ? cz : a + (e - a) * k, null)) held = true; const m = (o.y0 + o.y1) / 2; for (const s of [a - 0.1, e + 0.1]) { const px = X ? s : cx, pz = X ? cz : s; for (const q of w.colsAt(px, pz) || []) if (q !== o && !q.off && !q.body && (q.t === 'b' || q.t === 'obb') && (!q.destruct || q.destruct.kind.startsWith('wall')) && m > q.y0 && m < q.y1 && px > q.x0 - 0.02 && px < q.x1 + 0.02 && pz > q.z0 - 0.02 && pz < q.z1 + 0.02) held = true; } if (!held) out.push(o); }
    for (const o of c.cols) { // a flight of stairs whose foot stands on nothing
      if (o.t !== 'r' || !o._keys || o.off) continue; const lo = Math.min(o.ya, o.yb), hi = Math.max(o.ya, o.yb), cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2; if (lo < y - 3.8 || lo > y + 3.6 || hypot(cx - x, cz - z) > r + 2.5) continue; const X = o.axis === 'x', up = o.dir > 0; let on = 0, n = 0, fo = 0; // it lies on its floor: with the low end gone, or most of what is under it, it can't stay up there
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const t = i ? 0.1 + i * 0.2 : -0.04, u = up ? t : 1 - t, v = 0.15 + j * 0.35, px = o.x0 + (o.x1 - o.x0) * (X ? u : v), pz = o.z0 + (o.z1 - o.z0) * (X ? v : u); n++; if (solidUnder(px, lo - 0.1, pz, null)) { on++; if (i < 2) fo++; } }
      if (on / n < 0.25 || (!fo && on / n < 0.5)) { o.y0 = lo - 0.3; o.y1 = hi + 1.1; out.push(o); } }
    for (const o of out) { w.removeCol(o); STRIP.push({ chunk: c, ab: [o.x0 - 0.12, o.y0 - 0.12, o.z0 - 0.12, o.x1 + 0.12, o.y1 + 0.12, o.z1 + 0.12], free: flightBox(o) }); } if (out.length) F._sweep = 4; return out.length;
  }
  // ---- fences, signs, racks, railings, machines: solid and drawn, but nothing one could break. Hit hard enough they come
  // out of the block's joined shapes and fly, whole or board by board. What has no shape of its own there stays as it is.
  const FREE = new Set(['wood', 'metal', 'cloth', 'hay', 'rubber', 'stone']), sizeOf = (c) => { const h = c.y1 - c.y0; return c.t === 'c' ? [c.r * 2, h, c.r * 2] : c.t === 'obb' ? [c.hx * 2, h, c.hz * 2] : [c.x1 - c.x0, h, c.z1 - c.z0]; };
  F.loose = (c) => { if (!c || !c._keys || c.off || c.tough || c.destruct || c.bit || c.body || c.vehicle || c.struct || c.station || c.stairBlock || !FREE.has(c.mat) || c.t === 'f' || c.t === 'r') return false; const s = sizeOf(c), v = s[0] * s[1] * s[2]; return s[1] < 4.6 && v < (c.mat === 'stone' ? 0.45 : 9) && Math.max(s[0], s[2]) < 6.5; };
  F.knock = (c, dmg, at, dir, o = {}) => {
    if (!F.on || !F.loose(c)) return false; const s = sizeOf(c), v = s[0] * s[1] * s[2]; if (c.hp0 === undefined) c.hp0 = ({ metal: 230, stone: 300, wood: 95 }[c.mat] || 60) * clamp(v / 0.25, 0.5, 2.2); c.hp0 -= dmg; if (c.hp0 > 0 && !o.quiet) return true; if (BITS.some(q => q.col === c)) return true;
    const x = c.x != null ? c.x : (c.x0 + c.x1) / 2, z = c.z != null ? c.z : (c.z0 + c.z1) / 2; let k = W().chunkAt(x, z); if (!k || !k.cols.includes(c)) { k = null; for (const q of W().chunks.values()) if (q.cols.includes(c)) { k = q; break; } } if (!k) return false;
    if (c.t === 'c') { c.x0 = c.x - c.r; c.x1 = c.x + c.r; c.z0 = c.z - c.r; c.z1 = c.z + c.r; } BITS.push({ col: c, chunk: k, dir: dir && dir.clone(), at: at && at.clone(), o, dmg, then: [] }); return true;
  };
  function* knock(q) {
    const c = q.col, e = 0.14; if (!c._keys || c.off || c.destruct) return; const ab = [c.x0 - e, c.y0 - e, c.z0 - e, c.x1 + e, c.y1 + e, c.z1 + e], s = [c.x1 - c.x0, c.y1 - c.y0, c.z1 - c.z0]; let n = 0;
    for (const o of near(q.chunk, ab)) { const D = yield* shellsOf(o); if (D === 1 || !o.parent) continue; const B = D.box; for (let k = 0, i = 0; k < D.n; k++, i += 6) { if (D.dead[k]) continue; const x = (B[i] + B[i + 3]) / 2, y = (B[i + 1] + B[i + 4]) / 2, z = (B[i + 2] + B[i + 5]) / 2; if (x > ab[0] && x < ab[3] && y > ab[1] && y < ab[4] && z > ab[2] && z < ab[5] && B[i + 3] - B[i] < s[0] + 1.3 && B[i + 5] - B[i + 2] < s[2] + 1.3 && B[i + 4] - B[i + 1] < s[1] + 1.6 && B[i + 4] - B[i + 1] > s[1] * 0.2) n++; } }
    if (!n) { c.tough = true; return; } W().removeCol(c); if (Z.Wounds) Z.Wounds.pane(q.chunk, c, '#:'); const L = q.chunk.cols, j = L.indexOf(c); if (j >= 0) L.splice(j, 1); if (Z.Zombies && Z.Zombies.invalidateNav) Z.Zombies.invalidateNav();
    const p = new V3((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2); if (!q.o.quiet) { if (Z.Audio && Z.Audio.impact) Z.Audio.impact(p, c.mat); if (Z.FX && Z.FX.impact && q.at) Z.FX.impact(q.at, q.dir ? q.dir.clone().multiplyScalar(-1) : _up, c.mat, { dmg: 60 }); if (Z.Physics && Z.Physics.wakeNear) Z.Physics.wakeNear(p.x, p.z, Math.max(s[0], s[2]) * 0.75 + 0.3, c.y0, c.y1 + 0.5); }
    F.stats.knocked = (F.stats.knocked || 0) + 1; yield* strip({ chunk: q.chunk, ab: [ab[0] - 0.5, ab[1], ab[2] - 0.5, ab[3] + 0.5, ab[4] + 0.6, ab[5] + 0.5], free: ab, from: q });
  }
  const near2 = (on, b) => { for (let i = 0; i < on.length; i += 2) if (on[i] > b[0] - 0.7 && on[i] < b[3] + 0.7 && on[i + 1] > b[2] - 0.7 && on[i + 1] < b[5] + 0.7) return true; return false; };
  function* strip(q0) {
    const fr = q0.fr, c = q0.chunk; let ab = q0.ab; if (!ab) { ab = boxOf(); for (const u of [0, fr.L]) for (const v of [0, fr.H]) { toWorld(fr, u, v, 0, _q2); ab[0] = Math.min(ab[0], _q2.x - 0.58); ab[1] = Math.min(ab[1], _q2.y - (fr.flat ? 0.34 : 0.2)); ab[2] = Math.min(ab[2], _q2.z - 0.58); ab[3] = Math.max(ab[3], _q2.x + 0.58); ab[4] = Math.max(ab[4], _q2.y + 0.34); ab[5] = Math.max(ab[5], _q2.z + 0.58); } }
    const list = near(c, ab), S = [];
    for (const o of list) { if (!o.parent) continue; const D = yield* shellsOf(o); if (D === 1) continue; const B = D.box, ix = o.geometry.index && o.geometry.index.array, P = o.geometry.attributes.position.array, E = o.matrixWorld.elements;
      for (let k = 0, i = 0; k < D.n; k++, i += 6) { if (D.dead[k] || B[i] > ab[3] || B[i + 3] < ab[0] || B[i + 1] > ab[4] || B[i + 4] < ab[1] || B[i + 2] > ab[5] || B[i + 5] < ab[2]) continue; const big = Math.max(B[i + 3] - B[i], B[i + 4] - B[i + 1], B[i + 5] - B[i + 2]), q = { o, D, k, b: B.slice(i, i + 6), held: big > 4.5, tris: [], pts: [], vi: [] }; S.push(q); if (q.held) { const s3 = [B[i + 3] - B[i], B[i + 4] - B[i + 1], B[i + 5] - B[i + 2]]; if (big > 14 || s3[1] > 1.1 || D.at[k + 1] - D.at[k] > 400) continue; if (s3[1] < 0.02) { if (!fr || !fr.flat) continue; q.ring = true; } else q.long = true; q.held = false; } if (q0.free) { const f = q0.free, x = (B[i] + B[i + 3]) / 2, y = (B[i + 1] + B[i + 4]) / 2, z = (B[i + 2] + B[i + 5]) / 2; q.free = x > f[0] && x < f[3] && y > f[1] && y < f[4] && z > f[2] && z < f[5]; }
        for (let t = D.at[k]; t < D.at[k + 1]; t++) { const tr = D.tris[t]; q.tris.push(tr); for (let j = 0; j < 3; j++) { const v = ix ? ix[tr * 3 + j] : tr * 3 + j, x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; q.vi.push(v); q.pts.push(E[0] * x + E[4] * y + E[8] * z + E[12], E[1] * x + E[5] * y + E[9] * z + E[13], E[2] * x + E[6] * y + E[10] * z + E[14]); } } } }
    yield;
    // a long thin piece (a ledge, a gutter, a beam): asked every half metre; it falls once hardly any of it is held
    for (const q of S) if (q.long) { const V = q.pts, ax = q.b[3] - q.b[0] > q.b[5] - q.b[2] ? 0 : 2; let a = 0, b = 0; for (let j = 0; j < V.length; j += 3) { if (V[j + ax] < V[a + ax]) a = j; if (V[j + ax] > V[b + ax]) b = j; }
      const dx = V[b] - V[a], dz = V[b + 2] - V[a + 2], l = hypot(dx, dz); let off = 0, lo = 0; if (l > 0.01) for (let j = 0; j < V.length; j += 3) { const e = ((V[j] - V[a]) * dz - (V[j + 2] - V[a + 2]) * dx) / l; off = Math.max(off, e); lo = Math.min(lo, e); }
      if (l < 4.4 || off - lo > 1.3) { q.long = false; if (fr) q.ring = true; else q.held = true; continue; } // not a bar after all
      const m = (off + lo) / 2, n = Math.ceil(l / 0.5), y0 = q.b[1], y1 = q.b[4], e = (off - lo) / 2 + 0.12; q.on = []; let c = 0; for (let i = 0; i <= n; i++) { const t = (i + 0.5) / (n + 1), x = V[a] + dx * t + dz / l * m, z = V[a + 2] + dz * t - dx / l * m; if (holds(x, y0, z, e) || holds(x, (y0 + y1) / 2, z, e) || holds(x, y1, z, e)) { c++; q.on.push(x, z); } } q.held = c > (n + 1) * 0.22; }
    // a wide thin thing that goes round a room or over its floor (skirting, a cornice, a floor covering): asked along its
    // edges. Its box is as big as the room, so it only counts as holding what lies where it is held itself
    const lost = fr && fr.d.building && fr.d.building.destructWalls ? fr.d.building.destructWalls.filter(d => d.frac && d.frac.inv && d.frac.n - d.frac.left > 0) : [];
    for (const q of S) if (q.ring) { const V = q.pts, on = []; let n = 0, h = 0, g = 0; for (let t = 0; t < V.length; t += 9) for (let e = 0; e < 3; e++) { const i = t + e * 3, j = t + (e + 1) % 3 * 3, l = hypot(V[i] - V[j], V[i + 1] - V[j + 1], V[i + 2] - V[j + 2]), m = Math.min(24, Math.ceil(l / 0.6)); for (let k = 0; k < m; k++) { const r = (k + 0.5) / m, x = V[i] + (V[j] - V[i]) * r, y = V[i + 1] + (V[j + 1] - V[i + 1]) * r, z = V[i + 2] + (V[j + 2] - V[i + 2]) * r; n++; if (holds(x, y, z, 0.12)) { h++; on.push(x, z); } else if (goneAt(fr, x, y, z, 0.35) || lost.some(d => goneAt(d.frac, x, y, z, 0.35))) g++; } } q.on = on; q.held = h > n * (q.b[4] - q.b[1] < 0.02 ? 0.4 : 0.15) || g < n * 0.4; if (q.held && !h) q.on = null; yield; }
    // held by something solid, or by something that is
    for (const q of S) { if (q.held || q.free || q.long || q.ring) continue; const n = q.pts.length / 3, st = Math.max(1, (n / 60) | 0), b = q.b; q.flat = Math.min(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < 0.004; let k = 0, w = 0; if (q.flat) { for (let i = 0; i < n; i += 3) { const j = i * 3, x = (q.pts[j] + q.pts[j + 3] + q.pts[j + 6]) / 3, y = (q.pts[j + 1] + q.pts[j + 4] + q.pts[j + 7]) / 3, z = (q.pts[j + 2] + q.pts[j + 5] + q.pts[j + 8]) / 3; k++; if (fr && goneAt(fr, x, y, z)) w++; } q.held = w < k * 0.4 || !k; if (!fr) q.held = false; } else for (let i = 0; i < n && !q.held; i += st) if (holds(q.pts[i * 3], q.pts[i * 3 + 1], q.pts[i * 3 + 2], 0.06)) q.held = true; }
    yield; for (let go = true; go;) { go = false; for (const q of S) if (!q.held && !q.flat && !q.free && !q.long && !q.ring) for (const p of S) if (p.held && !p.flat && meet(q.b, p.b, 0.02) && (!p.on || near2(p.on, q.b)) && (p.b[3] - p.b[0]) * (p.b[4] - p.b[1]) * (p.b[5] - p.b[2]) < 6) { q.held = true; go = true; break; } }
    if (q0.fr && q0.chunk && S.some(q => !q.held)) { AGAIN.set(q0.fr, { chunk: q0.chunk, t: 0.8 }); F._sweep = Math.max(F._sweep || 0, 3); }
    else if (!q0.fr && !q0.from && !q0.twice && q0.chunk && S.length) AGAIN.set(q0, { chunk: q0.chunk, ab: q0.ab, free: q0.free, t: 0.8 }); // (a flight of stairs, a pillar: what hung on it may only be loose now)
    const from = q0.from, planks = from && from.col.mat === 'wood' && (from.o.blast || from.o.vehicle), loose = S.filter(q => !q.held), done = new Set(), M = W().M; for (const q of loose) { if (Z.Batch && Z.Batch.drop) Z.Batch.drop(q.o, q.tris); q.D.dead[q.k] = 1; }
    // what went round a room comes down in lengths, one for each side of it
    for (const q of loose) if (q.ring && !F.quiet.has(c)) { done.add(q); if (q.b[4] - q.b[1] < 0.02) continue; const K = new Map(); for (let t = 0; t < q.pts.length; t += 9) { const x = [q.pts[t], q.pts[t + 3], q.pts[t + 6]], z = [q.pts[t + 2], q.pts[t + 5], q.pts[t + 8]], dx = Math.max(...x) - Math.min(...x), dz = Math.max(...z) - Math.min(...z), k = dx < 0.2 && dz >= dx ? 'x' + Math.round((x[0] + x[1] + x[2]) / 0.9) : dz < 0.2 ? 'z' + Math.round((z[0] + z[1] + z[2]) / 0.9) : 0; if (!k) continue; let L = K.get(k); if (!L) K.set(k, L = { o: q.o, b: boxOf(), pts: [], vi: [] }); for (let j = 0; j < 9; j++) { const v = q.pts[t + j], e = j % 3; L.pts.push(v); if (v < L.b[e]) L.b[e] = v; if (v > L.b[e + 3]) L.b[e + 3] = v; } for (let j = 0; j < 3; j++) L.vi.push(q.vi[t / 3 + j]); }
      for (const L of K.values()) if (Math.max(L.b[3] - L.b[0], L.b[5] - L.b[2]) > 0.4) { const body = whole([L], 0, c); if (body) { body.w.set((hash(body.p.x * 9 | 0, body.p.z * 9 | 0) - 0.5) * 1.2, 0, (hash(body.p.z * 9 | 0, body.p.x * 9 | 0) - 0.5) * 1.2); F.stats.shed = (F.stats.shed || 0) + 1; } } }
    for (const q of loose) { if (done.has(q) || q.flat || F.quiet.has(c)) continue; const G = [q]; done.add(q); for (let k = 0; k < G.length; k++) for (const p of loose) if (!done.has(p) && !p.flat && !(planks && done.size < 14) && meet(G[k].b, p.b, 0.02)) { done.add(p); G.push(p); }
const body = whole(G, fr ? fr.d.yaw || 0 : 0, c); if (!body) continue; if (from && from.dir) { const k = from.o.blast ? 5 : from.o.vehicle ? Math.min(9, 3 + from.dmg / 60) : 1.6, h1 = hash(body.p.x * 13 | 0, body.p.y * 13 | 0, body.p.z * 13 | 0); body.v.set(from.dir.x * k * (0.7 + h1 * 0.5), k * 0.28 * (0.6 + h1), from.dir.z * k * (0.7 + h1 * 0.5)); body.t = -0.0; } body.w.set((hash(body.p.x * 9 | 0, body.p.z * 9 | 0) - 0.5) * (from ? 4 : 1.6), 0, (hash(body.p.z * 9 | 0, body.p.x * 9 | 0) - 0.5) * 1.6); F.stats.shed = (F.stats.shed || 0) + 1; }
  }
F.dress = (ms = 2.5) => { if (!job && !STRIP.length && !BITS.length) return; const t0 = performance.now(); let n = 0; while (performance.now() - t0 < ms && n++ < 6000) { if (!job) { const q = BITS.shift() || STRIP.shift(); if (!q) return; if (W().chunks.get(q.chunk.key) !== q.chunk) continue; job = q.bit ? wakeBit(q) : q.col ? knock(q) : strip(q); } if (job.next().done) job = null; } };

  // ---------------------------------------------------------------- pieces
  const LIMIT = 64, REST = 260, G0 = 9.81; // moving at once; lying about
  function piece(fr, list, solo) { // one body from some cells, both skins on it
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, a = 0; const set = new Set(list); for (const i of list) { const c = fr.pat.cells[i]; u0 = Math.min(u0, c.u0); u1 = Math.max(u1, c.u1); v0 = Math.min(v0, c.v0); v1 = Math.max(v1, c.v1); a += c.area; } const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, grp = new Z.S.Group();
    const one = solo && fr.skins.length > 1 ? fr.skins[0] : null; for (const s0 of one ? [one] : fr.skins) { const s = one ? Object.assign(Object.create(one), { off: 0, th: fr.T }) : s0, m = new Z.S.Mesh(shape(fr, s, list, (i) => set.has(i), cu, cv, list.length < 12), s.mat); m.castShadow = a > 0.06; m.receiveShadow = true; grp.add(m); }
    toWorld(fr, cu, cv, 0, grp.position); fr.g.matrixWorld.decompose(_p, grp.quaternion, _q2); const hu = (u1 - u0) / 2, hv = (v1 - v0) / 2;
    return add({ g: grp, he: fr.flat ? [hu, fr.T / 2, hv] : fr.ax === 'x' ? [hu, hv, fr.T / 2] : [fr.T / 2, hv, hu], m: Math.max(0.2, a * fr.T * 1000 * fr.S.dens), snd: fr.S.snd, kind: fr.kind, chunk: fr.d.chunk, fr, list });
  }
  function add(b) {
    b.p = b.g.position; b.q = b.g.quaternion; b.v = new V3(); b.w = new V3(); b.t = 0; b.still = 0; b.hits = 0; const [x, y, z] = b.he; b.inv = [3 / (b.m * (y * y + z * z)), 3 / (b.m * (x * x + z * z)), 3 / (b.m * (x * x + y * y))]; b.rad = hypot(x, y, z);
    b.g.userData.live = true; W().scene.add(b.g); F.bodies.push(b); F.stats.pieces++; while (F.bodies.length > LIMIT) { const o = F.bodies.shift(); down(o); lay(o); } return b;
  }
  F.stand = settle; F.add = add; F.near = near; F.shellsOf = shellsOf;
  // too many at once: the oldest is put down flat where it would have landed
  const _flat = new Z.M.Quaternion(), _a = new V3(), _b = new V3();
  function down(b) { const [x, y, z] = b.he, m = Math.min(x, y, z); _a.set(x === m ? 1 : 0, x !== m && y === m ? 1 : 0, x !== m && y !== m ? 1 : 0).applyQuaternion(b.q); _b.set(0, _a.y < 0 ? -1 : 1, 0); b.q.premultiply(_flat.setFromUnitVectors(_a, _b)); b.p.y = Math.min(b.p.y, floorAt(b.p.x, b.p.z, b.p.y + 0.3) + m); }
  // the cells the blow knocked out: some to dust and crumbs, the rest thrown as pieces of one to four cells
  // what isn't shown as a piece of its own comes down as rubble (rubble.js)
  const spill = (fr, L, k = 1, now) => { if (!Z.Rubble) return; for (const i of L) { const c = fr.pat.cells[i], p = toWorld(fr, c.u, c.v, 0, _q2); Z.Rubble.add(p.x, p.y, p.z, c.area * fr.T * k, fr.kind, now); } };
  function throwOut(fr, lost, at, o, dmg) {
    const { cells } = fr.pat, dir = o.dir, left = new Set(lost), n = lost.length, per = fr.kind === 'brick' ? (n > 40 ? 5 : 2.4) : n > 24 ? 3 : 1.5; let made = 0;
    for (const i of lost) { if (!left.has(i)) continue; const L = [i]; left.delete(i); const want = 1 + Math.floor(hash(i, n, 5) * per * 1.6); for (let k = 0; k < L.length && L.length < want; k++) for (const j of cells[L[k]].near) if (left.has(j) && L.length < want) { left.delete(j); L.push(j); }
      if (made > 26 || hash(i, n, 9) < 0.16) { spill(fr, L); continue; } made++; const b = piece(fr, L, true), q = b.p, dx = q.x - at.x, dy = q.y - at.y, dz = q.z - at.z, l = hypot(dx, dy, dz) + 0.25, push = (o.blast ? 5.5 : o.vehicle ? 5 : o.r > 0.3 ? 2.6 : 1.2) * (0.6 + hash(i, 3) * 0.7);
      if (o.blast) b.v.set(dx / l * push * 1.3, dy / l * push * 0.8 + 1.8 * hash(i, 8), dz / l * push * 1.3); else if (dir) b.v.set(dir.x * push + (hash(i, 1) - 0.5) * 0.9, dir.y * push * 0.3 + hash(i, 2) * 0.9, dir.z * push + (hash(i, 4) - 0.5) * 0.9);
      b.w.set((hash(i, 11) - 0.5) * 7, (hash(i, 12) - 0.5) * 5, (hash(i, 13) - 0.5) * 7); }
    const p = new V3(); let a = 0; for (const i of lost) { const c = cells[i]; toWorld(fr, c.u, c.v, 0, _q2); p.add(_q2); a += c.area; } p.multiplyScalar(1 / n); if (Z.FX) { if (Z.FX.demolitionPlume && a > 0.25) Z.FX.demolitionPlume(p, dir || null, fr.d.mat, clamp(a * 0.45, 0.25, 1.5)); else if (Z.FX.dirtBurst) Z.FX.dirtBurst(p, clamp(0.3 + a, 0.3, 1)); }
    if (Z.Audio) { if (a > 0.9 && Z.Audio.collapse) Z.Audio.collapse(p); else if (Z.Audio.thud) Z.Audio.thud(p, clamp(0.35 + a, 0.35, 1.2)); } void dmg;
  }
  // a part that nothing holds comes down in one piece, or in a few when it is large
  function drop(fr, list, dir) {
    const { cells } = fr.pat, most = fr.kind === 'brick' ? 26 : fr.flat ? 4 : 9, left = new Set(list); for (const i of list) { if (!left.has(i)) continue; const L = [i]; left.delete(i); for (let k = 0; k < L.length && L.length < most; k++) for (const j of cells[L[k]].near) if (left.has(j) && L.length < most) { left.delete(j); L.push(j); }
      const b = piece(fr, L); b.v.set(dir ? dir.x * 0.5 : 0, 0, dir ? dir.z * 0.5 : 0); b.w.set((hash(i, 1) - 0.5) * 0.8, 0, (hash(i, 2) - 0.5) * 0.8); }
  }
  // the rest of a wall gives way at once
  // Damage remembered (wounds.js): the wall as it was left, without the noise, the pieces and the falling
  F.quiet = new Map();
  F.restore = (d, mask) => { const fr = prepare(d); if (!fr || !d.alive) return false; if (Z.Batch) Z.Batch.wake(d.meshes); let a = 0; fr.left = 0; for (let i = 0; i < fr.n; i++) { fr.gone[i] = mask && !mask[i] ? 0 : 1; if (!fr.gone[i]) { fr.left++; a += fr.pat.cells[i].area; } } fr.keep = a / fr.area; const b = d.building;
    if (fr.left) { d.hp = d.maxHp * fr.health(); d.harvestStep = Math.floor((1 - fr.keep) * 4); rebuild(fr); } else { d.alive = false; d.hp = 0; undress(fr); if (fr.H > 1.9 && !fr.flat) way(fr, fr.L > 0.66 ? fr.L / 2 : -1); for (const c of d.cols) if (c) W().removeCol(c); }
    bare(fr); toWorld(fr, fr.L / 2, fr.H / 2, 0, _q2); if (b) SAG.push([b, _q2.x, fr.flat ? d.y + 0.15 : d.y + d.h, _q2.z, hypot(fr.L, fr.H) / 2, 0.8]); return true; };
  // and some of what came out of it, lying about below
  F.strew = (d) => { const fr = d.frac; if (!fr) return; const L = []; for (let i = 0; i < fr.n; i++) if (fr.gone[i]) L.push(i); spill(fr, L, 0.8, true); const n = Math.min(fr.flat ? 2 : 3, Math.ceil(L.length / 12)); for (let k = 0; k < n; k++) { const i = L[Math.floor(hash(k, fr.n, 41) * L.length)], G = [i]; for (const j of fr.pat.cells[i].near) if (fr.gone[j] && G.length < (fr.kind === 'brick' ? 4 : 2)) G.push(j); const b = piece(fr, G, true), t = (hash(i, k, 43) - 0.5) * 2.2, s = Math.sin(d.yaw || 0), c = Math.cos(d.yaw || 0); if (!fr.flat) { b.p.x += s * t; b.p.z += c * t; b.p.y = Math.min(b.p.y, d.y + 1.2); } down(b); const q = F.bodies.indexOf(b); if (q >= 0) F.bodies.splice(q, 1); lay(b); } };
  const undress = (fr) => { for (const s of fr.skins) if (s.m.parent) s.m.parent.remove(s.m); if (fr.meshes) for (const m of fr.meshes) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); } fr.meshes = null; };
  F.fell = (d, dir) => { const fr = prepare(d); if (!fr) return false; const L = []; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { L.push(i); fr.gone[i] = 1; } fr.left = 0; undress(fr); if (fr.H > 1.9 && !fr.flat) way(fr, fr.L > 0.66 ? fr.L / 2 : -1); if (L.length) drop(fr, L, dir); bare(fr); LATE.push(fr); return true; };

  // (its solid shape is only taken away after F.fell, so what rested on it is told in the next frame)
  const LATE = [];

  // ---------------------------------------------------------------- how pieces move
  const RC = [...Array(8)].map(() => new V3()), _r = new V3(), _j = new V3(), _t = new V3(), _u = new V3(), _qi = new Z.M.Quaternion(), _dq = new Z.M.Quaternion();
  const invI = (b, x, out) => { _qi.copy(b.q).invert(); out.copy(x).applyQuaternion(_qi); out.x *= b.inv[0]; out.y *= b.inv[1]; out.z *= b.inv[2]; return out.applyQuaternion(b.q); };
  // rubble at rest raises the ground for what falls on it, by squares of 20 cm
  const pile = new Map(), PQ = 0.2, pk = (x, z) => Math.floor(x / PQ) * 73856093 ^ Math.floor(z / PQ) * 19349663;
  const floorAt = (x, z, y) => { let g = W().groundAt(x, z, y - 0.4); const p = pile.get(pk(x, z)); if (p !== undefined && p > g && p < y + 0.35) g = Math.min(p, g + 1.3); return g; }; // (no heap is higher than that: what lay there has slid off since)
  function step(b, h) {
    void _r; b.v.y -= G0 * h; b.p.addScaledVector(b.v, h); const wl = b.w.length(); if (wl > 1e-4) { _dq.setFromAxisAngle(_t.copy(b.w).multiplyScalar(1 / wl), wl * h); b.q.premultiply(_dq).normalize(); }
    const [hx, hy, hz] = b.he; let touch = 0, deep = 0, blow = 0;
    if (b.p.y - b.rad < b.gy + 0.9) {
      let n = 0; for (let c = 0; c < 8; c++) { const R = RC[n]; R.set(c & 1 ? hx : -hx, c & 2 ? hy : -hy, c & 4 ? hz : -hz).applyQuaternion(b.q); const x = b.p.x + R.x, y = b.p.y + R.y, z = b.p.z + R.z, g = floorAt(x, z, y + 0.3), over = g - y; if (over <= -0.004 || over > 0.9) continue; n++; if (over > deep) deep = over; } touch = n;
      for (let pass = 0; pass < 3; pass++) for (let c = 0; c < n; c++) { const R = RC[pass & 1 ? n - 1 - c : c];
        _u.crossVectors(b.w, R).add(b.v); const vn = _u.y; if (vn >= 0) continue; _t.set(-R.z, 0, R.x); /* R x up */ invI(b, _t, _j); const k = 1 / b.m + (_j.x * -R.z + _j.z * R.x), j = -(1 + (vn < -1.2 && !pass ? 0.16 : 0)) * vn / k; if (!pass && -vn > blow) blow = -vn; b.v.y += j / b.m; b.w.addScaledVector(_j, j);
        const vt = hypot(_u.x, _u.z); if (vt > 1e-3) { const tx = _u.x / vt, tz = _u.z / vt; _t.set(R.y * tz, R.z * tx - R.x * tz, -R.y * tx); invI(b, _t, _j); const kt = 1 / b.m + (_j.x * _t.x + _j.y * _t.y + _j.z * _t.z), jt = Math.min(vt / kt, 0.62 * j); b.v.x -= tx * jt / b.m; b.v.z -= tz * jt / b.m; b.w.addScaledVector(_j, -jt); } }
    }
    if (deep > 0) { b.p.y += Math.min(deep, 0.12) * 0.7; const calm = touch > 2 && blow < 0.6 ? 16 : b.w.lengthSq() + b.v.lengthSq() < 1.5 && b.t > 1 ? 1.5 + b.t * 0.8 : 1.5; b.w.multiplyScalar(1 - Math.min(0.5, h * calm)); if (touch > 2 && calm > 3) { b.v.x *= 1 - h * 8; b.v.z *= 1 - h * 8; } }
    // walls: the middle of it keeps its distance
    const sp = hypot(b.v.x, b.v.z); if (sp > 0.6 && b.t > 0.12 && (b.k = (b.k || 0) + 1) % 2 === 0) { const r = Math.min(hx, hz, 0.25) + 0.03, x = b.p.x, z = b.p.z; if (W().pushOut(b.p, r, b.p.y - 0.05, 0.12, 0.02)) { const ex = b.p.x - x, ez = b.p.z - z, l = hypot(ex, ez); if (l > 1e-5) { const vn = (b.v.x * ex + b.v.z * ez) / l; if (vn < 0) { b.v.x -= ex / l * vn * 1.2; b.v.z -= ez / l * vn * 1.2; b.w.y *= 0.6; } if (l > 0.4) { b.p.x = x; b.p.z = z; } } } }
    return touch ? blow : -1;
  }
  F.holds = (x, y, z, e) => holds(x, y, z, e); F.pileAt = (x, z) => pile.get(pk(x, z));
  F.update = (dt) => {
    if (SETTLE.size && !LOOK.length && !SAG.length) for (const [b, t] of SETTLE) if (t > dt) SETTLE.set(b, t - dt); else { SETTLE.delete(b); settle(b); break; }
    if (AGAIN.size && !SETTLE.size && !STRIP.length && !job && !LOOK.length && !SAG.length) for (const [fr, q] of AGAIN) if ((q.t -= dt) < 0) { AGAIN.delete(fr); STRIP.push(q.ab ? { chunk: q.chunk, ab: q.ab, free: q.free, twice: true } : { fr, chunk: q.chunk }); if (STRIP.length > 3) break; }
    if (Z.Overgrow && Z.Overgrow.check) Z.Overgrow.check(dt, F.holds);
    if (!F.bodies.length) return; const n = dt > 0.02 ? 2 : 1, h = Math.min(0.034, dt) / n;
    for (let i = F.bodies.length - 1; i >= 0; i--) { const b = F.bodies[i]; b.t += dt; b.gy = floorAt(b.p.x, b.p.z, b.p.y + 0.3); let blow = -1; for (let k = 0; k < n; k++) blow = Math.max(blow, step(b, h));
      if (blow > 1.6 && b.hits < 3) { b.hits++; land(b, blow); if (F.bodies[i] !== b) continue; }
      const e = b.v.lengthSq() + b.w.lengthSq() * 0.04; if (blow >= 0) b.down = 0.12; else b.down = (b.down || 0) - dt; if (b.down > 0 && e < 0.12) b.still += dt; else b.still = Math.max(0, b.still - dt); if ((b.mark = (b.mark || 0) + dt) > 0.5) { b.mark = 0; const w = b.was || (b.was = new V3(1e9)); if (b.down > 0 && w.distanceToSquared(b.p) < 0.004) b.still = 1; w.copy(b.p); } // wedged: it has gone nowhere for half a second
      if (b.still > 0.3 || b.t > 7 || b.p.y < -60) { F.bodies.splice(i, 1); lay(b); } }
  };
  // it hits: sound, dust, whoever is under it, and a large piece breaks into its cells
  function land(b, blow) {
    const E = 0.5 * b.m * blow * blow; if (Z.Audio && Z.Audio.thud && E > 12 && (F._snd || 0) < performance.now()) { F._snd = performance.now() + 60; Z.Audio.thud(b.p, clamp(E / 700, 0.12, 1.4)); } if (Z.FX && Z.FX.dirtBurst && E > 60) Z.FX.dirtBurst(b.p, clamp(E / 900, 0.2, 0.9));
    if (E > 250 && Z.Zombies && Z.Game) for (const zb of Z.Zombies.list.slice()) if (zb.alive && hypot(zb.pos.x - b.p.x, zb.pos.z - b.p.z) < 0.5 + b.rad * 0.6 && Math.abs(zb.pos.y + 1 - b.p.y) < 1.4) Z.Game.damageZombie(zb, clamp(E * 0.12, 20, 400), null, 'blast', new V3(0, -3, 0), zb.pos);
    if (E > 420 && Z.Game && Z.Game.P && !Z.Game.P.dead && (F._hurt || 0) < performance.now()) { const P = Z.Game.P.pos; if (hypot(P.x - b.p.x, P.z - b.p.z) < 0.35 + b.rad * 0.5 && b.p.y > P.y - 0.3 && b.p.y < P.y + 2.1) { F._hurt = performance.now() + 500; Z.Game.hurtPlayer(clamp(E * 0.012, 3, 28), b.p); } }
    if (b.fr && b.list && b.list.length > 2 && blow > 2.6 && F.bodies.length < LIMIT - 6) { // apart it goes, along its own seams
      const i = F.bodies.indexOf(b); if (i < 0) return; const set = new Set(b.list), parts = []; const size = Math.max(1, Math.round(b.list.length / (blow > 5 ? 6 : 3))); for (const c of b.list) { if (!set.has(c)) continue; const L = [c]; set.delete(c); for (let k = 0; k < L.length && L.length < size; k++) for (const j of b.fr.pat.cells[L[k]].near) if (set.has(j) && L.length < size) { set.delete(j); L.push(j); } parts.push(L); }
      if (parts.length < 2) return; F.bodies.splice(i, 1); W().scene.remove(b.g); b.g.traverse(o => o.geometry && o.geometry.dispose()); const c0 = mid(b.fr, b.list); for (const L of parts) { const c1 = mid(b.fr, L), q = piece(b.fr, L, L.length < 3); q.g.quaternion.copy(b.q); q.p.copy(offset(b.fr, c1[0] - c0[0], c1[1] - c0[1]).applyQuaternion(b.q)).add(b.p); q.hits = 1; q.v.copy(b.v).multiplyScalar(0.55); q.v.x += (hash(L[0], 3) - 0.5) * 1.4; q.v.z += (hash(L[0], 4) - 0.5) * 1.4; q.v.y = Math.abs(b.v.y) * 0.18; q.w.copy(b.w).multiplyScalar(0.6); q.w.x += (hash(L[0], 5) - 0.5) * 3; q.w.z += (hash(L[0], 6) - 0.5) * 3; }
    }
  }
  const mid = (fr, L) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const i of L) { const q = fr.pat.cells[i]; a = Math.min(a, q.u0); b = Math.max(b, q.u1); c = Math.min(c, q.v0); d = Math.max(d, q.v1); } return [(a + b) / 2, (c + d) / 2]; }, offset = (fr, u, v) => (fr.flat ? new V3(u, 0, v) : fr.ax === 'x' ? new V3(u, v, 0) : new V3(0, v, u));

  // at rest: into a heap, one mesh for each stuff and 5 m of ground, so a street of rubble costs a few draws
  const HEAP = new Map(); let lying = 0;
  function lay(b) {
    const w = W(), e = b.he, hy = Math.min(...e); b.g.updateMatrixWorld(true); if (b.p.y > -60) { if (b.p.y - hy - w.groundAt(b.p.x, b.p.z, b.p.y - hy + 0.35) > 1.2) F._sweep = Math.max(F._sweep || 0, 1.6); // (so high up on other rubble: looked at once more, that may have slid away)
      const top = b.p.y + hy * 0.7, n = Math.max(1, Math.round(Math.max(e[0], e[2]) * 0.8 / PQ)); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= n * n) { const k = pk(b.p.x + i * PQ, b.p.z + j * PQ), t = top - hypot(i, j) * 0.03; if (!(pile.get(k) > t)) pile.set(k, t); } }
    const ck = w.chunkAt(b.p.x, b.p.z), key = Math.floor(b.p.x / 5) + ',' + Math.floor(b.p.z / 5) + ',' + Math.floor(b.p.y / 3); let H = HEAP.get(key); if (!H) { H = { key, parts: [], g: new Z.S.Group(), chunk: ck, dirty: false }; H.g.userData.cullRadius = 5; H.g.userData.cullDist = 70; H.g.userData.cullAt = [b.p.x, b.p.y, b.p.z]; w.scene.add(H.g); HEAP.set(key, H); F.heaps.push(H); }
    for (const m of b.g.children) { const g = m.geometry; g.applyMatrix4(m.matrixWorld); H.parts.push([g, m.material, b.p.x, b.p.y, b.p.z, b.m / b.g.children.length, b.snd, b.kind]); lying++; } w.scene.remove(b.g); H.dirty = true; F._bake = 0.4;
    while (lying > REST * 2 && F.heaps.length > 1) { const O = F.heaps[0]; if (Z.Rubble) for (const p of O.parts) Z.Rubble.add(p[2], p[3], p[4], p[5] / (p[6] === 'wood' ? 600 : 2000), p[6] === 'wood' ? 'wood' : p[7] || 'concrete', true); gone(O); }
  }
  const gone = (H) => { W().scene.remove(H.g); for (const m of H.g.children) m.geometry.dispose(); for (const p of H.parts) p[0].dispose(); lying -= H.parts.length; F.heaps.splice(F.heaps.indexOf(H), 1); HEAP.delete(H.key); };
  function bake(H) { H.dirty = false; for (const m of H.g.children.slice()) { H.g.remove(m); m.geometry.dispose(); } const by = new Map(); for (const [g, m] of H.parts) { let L = by.get(m); if (!L) by.set(m, L = []); L.push(g); } for (const [m, L] of by) { const o = new Z.S.Mesh(W().merge(L.map(g => g.clone())), m); o.castShadow = true; o.receiveShadow = true; o.userData.noFarShadow = true; H.g.add(o); } }
  // the floor under some of it is gone: it falls on
  function loosen(fr, y) {
    for (const k of [...fr.pat.cells.keys()]) if (fr.gone[k]) { const c = fr.pat.cells[k]; for (let u = c.u0; u <= c.u1 + PQ; u += PQ) for (let v = c.v0; v <= c.v1 + PQ; v += PQ) { const p = toWorld(fr, u, v, 0, _q2), key = pk(p.x, p.z), h = pile.get(key); if (h > y - 0.4 && h < y + 1.2) pile.delete(key); } }
    F._sweep = 4; if (Z.Rubble) { toWorld(fr, fr.L / 2, fr.H / 2, 0, _q2); const R = hypot(fr.L, fr.H) / 2 + 1; Z.Rubble.loosen(_q2.x - R, _q2.x + R, _q2.z - R, _q2.z + R, y, (a, b, c) => goneAt(fr, a, b, c)); }
  }
  // rubble with nothing under it any more falls on: a heap a frame, for a few seconds after something gave way
  let turn = 0; function sweep() {
    if (!F.heaps.length) return; const H = F.heaps[turn++ % F.heaps.length]; let n = 0, any = false; H.parts = H.parts.filter((p) => {
      const g = p[0]; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, g0 = W().groundAt(cx, cz, b.min.y + 0.35); if (b.min.y - g0 < 0.45) return true; if (b.min.y - g0 > 1.5) for (let x = b.min.x - PQ; x < b.max.x + PQ; x += PQ) for (let z = b.min.z - PQ; z < b.max.z + PQ; z += PQ) { const k = pk(x, z); if (pile.get(k) > g0 + 1.3) pile.delete(k); } /* no heap is that high: what it lay on has gone */ const gy = floorAt(cx, cz, b.min.y + 0.35); if (b.min.y - gy < 0.45) return true; let held = 0, lo = gy; for (const [x, z] of [[b.min.x + 0.03, b.min.z + 0.03], [b.max.x - 0.03, b.max.z - 0.03], [b.min.x + 0.03, b.max.z - 0.03], [b.max.x - 0.03, b.min.z + 0.03]]) { const h = W().groundAt(x, z, b.min.y + 0.1); if (b.min.y - h < 0.45) held++; else lo = Math.max(lo, h); } if (held > 1) return true; /* (one corner on something isn't enough) */ any = true;
      if (n++ > 5 || F.bodies.length > LIMIT - 8) { g.translate(0, lo - b.min.y, 0); g.boundingBox = null; p[3] += lo - b.min.y; return true; } // (many at once are put straight down, in the dust)
      lying--; const cy = (b.min.y + b.max.y) / 2, he = [Math.max(0.02, (b.max.x - b.min.x) / 2), Math.max(0.02, (b.max.y - b.min.y) / 2), Math.max(0.02, (b.max.z - b.min.z) / 2)], grp = new Z.S.Group(), m = new Z.S.Mesh(g, p[1]); g.translate(-cx, -cy, -cz); g.boundingBox = null; m.castShadow = true; m.receiveShadow = true; grp.add(m); grp.position.set(cx, cy, cz); add({ g: grp, he, m: p[5], snd: p[6], kind: 'rubble', chunk: H.chunk }); return false; });
    if (any) { if (H.parts.length) H.dirty = true; else { H.dirty = false; gone(H); } }
  }
  F.settle = (dt) => { if (Z.Rubble) Z.Rubble.update(dt); if (F._sweep > 0) { F._sweep -= dt; sweep(); sweep(); } while (LATE.length) shake(LATE.pop()); if (LOOK.length || SAG.length) F.recheck(dt); F.dress(); if (AFAR.size) for (const [b, t] of AFAR) { if (t > dt) { AFAR.set(b, t - dt); continue; } AFAR.delete(b); afar(b); break; } if (F._bake > 0 || F._bake < 0) { F._bake -= dt; } for (const H of F.heaps) if (H.dirty) { bake(H); break; } };
  F.unloadChunk = (c) => { if (Z.Rubble) Z.Rubble.unloadChunk(c); for (let i = LOOK.length - 1; i >= 0; i--) if (LOOK[i][0].chunk === c) LOOK.splice(i, 1); for (const w of F.ways) if (w.chunk === c) F.ways.delete(w); for (const H of F.heaps.slice()) if (H.chunk === c) gone(H); for (let i = F.bodies.length - 1; i >= 0; i--) if (F.bodies[i].chunk === c) { W().scene.remove(F.bodies[i].g); F.bodies.splice(i, 1); } };
  F.clear = () => { if (Z.Rubble) Z.Rubble.clear(); for (const H of F.heaps.slice()) gone(H); for (const b of F.bodies) W().scene && W().scene.remove(b.g); F.bodies.length = 0; pile.clear(); lying = 0; F.ways.clear(); STRIP.length = LOOK.length = LATE.length = BITS.length = SAG.length = 0; AFAR.clear(); AGAIN.clear(); SETTLE.clear(); F.quiet.clear(); job = null; };
})();
