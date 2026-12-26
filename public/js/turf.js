'use strict';
// Round 13: the ground you walk on. A map of the 96 m round you (a cell every 0.75 m) holds how high the land is, how thick
// the grass grows, how much fallen leaf lies there and how bare it is. Two things read it on the graphics card: the
// ground itself, which mixes turf, leaves, earth and moss by it (engine_gl.js), and a carpet of single grass blades that
// grows out of it round your feet, takes the ground's own colour at the root, bends in the wind and gives way to whoever
// walks through. The map wraps round: as you walk, only the cells that come into range are worked out.
(function () {
  const Z = window.Z, N = 128, CELL = 0.75, SPAN = N * CELL, PATCH = 2, R1 = 9, R2 = 25;
  const { clamp, lerp, smooth, fbm, N1, N2, rng } = Z;
  const F = Z.Turf = { on: true, N, CELL, SPAN, stats: { cells: 0, patches: 0 }, thick: 1 };
  const D = new Float32Array(N * N * 4), KX = new Int32Array(N * N).fill(1 << 30), KZ = new Int32Array(N * N).fill(1 << 30), dirtyRow = new Uint8Array(N);
  let near = null, far = null, scene = null, stale = true, ring = null, lastC = [1 << 30, 0], pushN = 0;
  F.push = new Float32Array(8 * 4);

  // how wooded a spot is: the same noise that plants the trees, smoothed across blocks
  const wood = (cx, cz) => { const W = Z.World, i = W.chunkInfo(cx, cz); if (i.biome === 'forest') return 1; if (i.biome === 'town' || i.biome === 'city') return 0.05; return smooth(0.45, 0.7, fbm(cx * W.CH * 0.006 + 7, cz * W.CH * 0.006, 3, N2)) * 0.5; };
  const woodAt = (x, z) => { const CH = Z.World.CH, fx = x / CH - 0.0, fz = z / CH - 0.0, i = Math.floor(fx), j = Math.floor(fz), u = smooth(0.2, 0.8, fx - i), v = smooth(0.2, 0.8, fz - j); return lerp(lerp(wood(i, j), wood(i + 1, j), u), lerp(wood(i, j + 1), wood(i + 1, j + 1), u), v); };
  // one cell: height, thickness of grass, fallen leaves, bare earth
  function cellAt(x, z, o, k) {
    const W = Z.World, h = W.heightAt(x, z), c = W.chunkAt(x, z); o[k] = h; o[k + 1] = 0; o[k + 2] = 0; o[k + 3] = 0; if (!c) return false;
    const th = W.theme || {}, patch = fbm(x * 0.08 + 3, z * 0.08, 3, N1), small = fbm(x * 0.31 - 5, z * 0.31 + 2, 2, N2), w = woodAt(x, z), urban = c.biome === 'town' || c.biome === 'city';
    let den = smooth(0.26, 0.5, patch * 0.75 + small * 0.25) * lerp(1, 0.42, w), leaf = clamp(w * (0.45 + small * 0.7), 0, 1), bare = smooth(0.44, 0.28, patch * 0.7 + small * 0.3) * (urban ? 1 : 0.8);
    const cs = W.colsAt(x, z);
    if (cs) for (const q of cs) {
      if (q.off) continue; let d;
      if (q.t === 'c') { d = Math.hypot(x - q.x, z - q.z) - q.r; if (q.destruct && q.destruct.kind === 'tree') { leaf = Math.max(leaf, smooth(2.6, 0.3, d) * 0.95); den *= smooth(0.0, 1.5, d); continue; } }
      else if (q.t === 'obb' || (q.t === 'f' && q.hx != null)) { const dx = x - q.x, dz = z - q.z, a = Math.abs(dx * q.cos - dz * q.sin) - q.hx, b = Math.abs(dx * q.sin + dz * q.cos) - q.hz; d = Math.max(a, b); }
      else d = Math.max(q.x0 - x, x - q.x1, q.z0 - z, z - q.z1);
      if (q.y0 != null && q.y0 > h + 1.2) continue; // something overhead
      if (d < 0.05) { den = 0; bare = Math.max(bare, 0.8); } else if (d < 1.1) { den *= smooth(0.05, 0.6, d); bare = Math.max(bare, smooth(1.1, 0.1, d) * 0.6); }
    }
    if (Z.Town && Z.Town.covered(c, x, z)) den = 0;
    if (c.site && (c.site.type === 'barn' || c.site.type === 'junkyard' || c.site.type === 'graveyard')) { const [lx, lz] = c.site.toL(x, z); if (Math.abs(lx) < 12.4 && Math.abs(lz) < 12.4) { if (c.site.type === 'graveyard') den *= 0.8; else { den = 0; bare = 1; } } }
    if (W.riverInfo) { const r = W.riverInfo(x, z); if (r.dist < r.hw + 2.2) { const e = smooth(r.hw + 0.4, r.hw + 2.2, r.dist); den *= e; bare = Math.max(bare, 1 - e); leaf *= e; } }
    if (Z.Under && Z.Under.count && c.cuts && c.cuts.length) for (const q of c.cuts) { const x0 = q.x0 != null ? q.x0 : q[0], x1 = q.x1 != null ? q.x1 : q[1], z0 = q.z0 != null ? q.z0 : q[2], z1 = q.z1 != null ? q.z1 : q[3]; if (x > x0 - 0.8 && x < x1 + 0.8 && z > z0 - 0.8 && z < z1 + 0.8) den = 0; }
    o[k + 1] = clamp(den, 0, 1) * (1 - (th.snow || 0) * 0.75); o[k + 2] = leaf; o[k + 3] = clamp(bare, 0, 1);
    return true;
  }
  F.cellAt = cellAt;
  // the cells in range, nearest first
  const order = () => { if (ring) return ring; ring = []; const h = N / 2; for (let j = -h; j < h; j++) for (let i = -h; i < h; i++) ring.push([i, j, i * i + j * j]); ring.sort((a, b) => a[2] - b[2]); return ring; };
  function fill(px, pz, budget) {
    const ci = Math.floor(px / CELL), cj = Math.floor(pz / CELL); if (ci !== lastC[0] || cj !== lastC[1]) { stale = true; lastC = [ci, cj]; } if (!stale) return 0;
    const O = order(); let done = 0, left = false; const t0 = performance.now();
    for (let q = 0; q < O.length; q++) {
      const i = ci + O[q][0], j = cj + O[q][1], a = ((j % N) + N) % N, b = ((i % N) + N) % N, k = a * N + b; if (KX[k] === i && KZ[k] === j) continue;
      if (done >= budget || (budget < 1e5 && (done & 15) === 15 && performance.now() - t0 > 1.6)) { left = true; break; }
      const ok = cellAt((i + 0.5) * CELL, (j + 0.5) * CELL, D, k * 4); if (ok) { KX[k] = i; KZ[k] = j; } else { KX[k] = 1 << 30; left = true; } dirtyRow[a] = 1; done++;
    }
    stale = left; F.stats.cells += done; return done;
  }
  // something was built, felled or dug here
  F.changed = (x, z, r = 2.5) => { const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = (((j % N) + N) % N) * N + (((i % N) + N) % N); if (KX[k] === i && KZ[k] === j) KX[k] = 1 << 30; } stale = true; };
  F.reset = () => { KX.fill(1 << 30); D.fill(0); dirtyRow.fill(1); stale = true; lastC = [1 << 30, 0]; };
  F.density = (x, z) => { const o = [0, 0, 0, 0]; cellAt(x, z, o, 0); return o; };

  F.chunkCame = () => { stale = true; };
  // each kind of ground gives back as much light as the real thing; blades of grass match the turf they stand in
  const REAL = [[0.086, 0.104, 0.043], [0.125, 0.086, 0.052], [0.158, 0.125, 0.088], [0.062, 0.088, 0.034]]; let gn = null;
  F.gains = () => {
    const W = Z.World, th = (W.theme && W.theme.grass) || [1, 1, 1];
    if (!gn) { gn = { lay: new Float32Array(12), rock: new Float32Array([1, 1, 1]), turf: new Float32Array(3) }; ['gTurf', 'gLitter', 'gDirt', 'gMoss'].forEach((k, i) => { const m = W.meanOf(W.T[k]); for (let j = 0; j < 3; j++) gn.lay[i * 3 + j] = REAL[i][j] / Math.max(1e-3, m[j]); }); const rg = W.M.rock && W.M.rock._gain, c = W.M.rock && W.M.rock.color; if (rg) gn.rock.set([rg[0] * c.r, rg[1] * c.g, rg[2] * c.b]); }
    for (let j = 0; j < 3; j++) gn.turf[j] = REAL[0][j] * th[j] * 1.12; return gn;
  };

  // for the renderer: the map as a texture, only the rows that changed sent over
  F.texture = (gl) => {
    let t = F._t; if (!t || F._gl !== gl) {
      t = F._t = gl.createTexture(); F._gl = gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.FLOAT, D); dirtyRow.fill(0);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); return t;
    }
    gl.bindTexture(gl.TEXTURE_2D, t); let flip = false;
    for (let a = 0; a < N; a++) { if (!dirtyRow[a]) continue; let b = a; while (b < N && dirtyRow[b]) dirtyRow[b++] = 0; if (!flip) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0); flip = true; } gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, a, N, b - a, gl.RGBA, gl.FLOAT, D, a * N * 4); a = b; }
    return t;
  };

  // a square of single blades. position: root x, how far up the blade (0..1), root z; uv: side of the blade, a random number;
  // colour: three more random numbers. The shader (uGrassWind 4) does the rest.
  function patchGeo(n, segs, seed) {
    const r = rng(seed), P = [], U = [], C = [], I = [], nr = [];
    for (let i = 0; i < n; i++) {
      const gx = (i * 0.754877666 + r() * 0.012) % 1, gz = (i * 0.569840296 + r() * 0.012) % 1, x = (gx - 0.5) * PATCH, z = (gz - 0.5) * PATCH, a = r(), b = [r(), r(), r()], v0 = P.length / 3;
      for (let s = 0; s < segs; s++) for (const e of [-1, 1]) { P.push(x, s / segs, z); U.push(e, a); C.push(...b); nr.push(0, 1, 0); }
      P.push(x, 1, z); U.push(0, a); C.push(...b); nr.push(0, 1, 0);
      for (let s = 0; s < segs; s++) { const q = v0 + s * 2; if (s < segs - 1) I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); else I.push(q, q + 1, q + 2); }
    }
    const g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new Z.S.Float32BufferAttribute(nr, 3)); g.setAttribute('uv', new Z.S.Float32BufferAttribute(U, 2)); g.setAttribute('color', new Z.S.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  }
  F.build = (sc) => {
    scene = sc; for (const m of [near, far]) if (m && m.parent) m.parent.remove(m); near = far = null; const W = Z.World, q = Z.quality && Z.quality.grass != null ? Z.quality.grass : 1; if (!(q > 0)) return;
    const mk = (n, segs, seed, max, mode) => { const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.82 }); mat._turf = mode; const m = new Z.S.InstancedMesh(patchGeo(n, segs, seed), mat, max); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.userData.decor = true; m.userData.turf = true; m.name = 'turf'; sc.add(m); return m; };
    near = mk(Math.round(lerp(300, 900, clamp((q - 0.4) / 0.6, 0, 1))), 3, 41, 140, 1); far = mk(Math.round(lerp(120, 420, clamp((q - 0.4) / 0.6, 0, 1))), 1, 42, 700, 2);
  };
  const m4 = new Z.M.Matrix4();
  // which patches are in view, and what pushes the grass aside
  F.update = (px, pz, cam, movers) => {
    if (!F.on || !Z.World || !Z.World.chunks) return; fill(px, pz, 240);
    let k = 0; const put = (x, z, r) => { if (k < 8) { F.push[k * 4] = x; F.push[k * 4 + 1] = z; F.push[k * 4 + 2] = r; F.push[k * 4 + 3] = 1; k++; } };
    if (movers) for (const m of movers) put(m[0], m[1], m[2]); pushN = k; for (; k < 8; k++) F.push[k * 4 + 3] = 0;
    if (!near) return;
    const e = cam && cam.matrixWorld ? cam.matrixWorld.elements : null, fx = e ? -e[8] : 0, fz = e ? -e[10] : 0, fl = Math.hypot(fx, fz), all = !e || fl < 0.55, dx = all ? 0 : fx / fl, dz = all ? 0 : fz / fl;
    const half = all ? 4 : Math.min(1.5, Math.atan(Math.tan((cam.fov || 70) * Math.PI / 360) * (cam.aspect || 1.78)) + 0.12 + Math.abs(e[9]) * 0.4), ca = Math.cos(half);
    const n = Math.ceil(R2 / PATCH), ci = Math.round(px / PATCH), cj = Math.round(pz / PATCH); let a = 0, b = 0;
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = (ci + i) * PATCH, z = (cj + j) * PATCH, ox = x - px, oz = z - pz, d = Math.hypot(ox, oz); if (d > R2 + 1) continue;
      if (!all && d > 3 && (ox * dx + oz * dz) / d < ca && Math.abs(ox * dz - oz * dx) * 0 + (ox * dx + oz * dz) < ca * d - 2) continue;
      const q = (((Math.floor(z / CELL) % N) + N) % N) * N + (((Math.floor(x / CELL) % N) + N) % N); // nothing grows in or round this square: leave it out
      let g = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) g += D[(((Math.floor(z / CELL) + v * 1) % N + N) % N * N + (((Math.floor(x / CELL) + u) % N) + N) % N) * 4 + 1]; if (g <= 0.02 && q >= 0) continue;
      m4.makeTranslation(x, 0, z);
      if (d < R1 + 1.5 && a < 140) near.setMatrixAt(a++, m4); if (d > R1 - 2.5 && b < 700) far.setMatrixAt(b++, m4);
    }
    near.count = a; far.count = b; near.instanceMatrix.needsUpdate = far.instanceMatrix.needsUpdate = true; F.stats.patches = a + b;
  };
  F.prime = (px, pz) => { fill(px, pz, 1e9); };
  F.setOn = (v) => { F.on = !!v; for (const m of [near, far]) if (m) m.visible = F.on; };
  F.meshes = () => [near, far];
  F.R1 = R1; F.R2 = R2;
})();
