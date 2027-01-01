// Distant land (round 8). The world is only built in full for the 5 x 5 chunks (about 100 m) around you, so
// everything past that used to be hidden behind thick white fog, which read as a white wall on the horizon.
// This draws a cheap stand-in out to about 640 m instead: a coarse terrain grid from the same height function,
// low-poly trees where the woods are, simple blocks where the towns and cities are, and the river. Where a loaded
// chunk is drawn up close, the shader cuts a hole in all of it (one bit per chunk), so the two never overlap.
(() => {
  const Z = window.Z;
  const { clamp, lerp, smooth, fbm, rng, N2 } = Z;
  const F = (Z.Farland = {});
  const FAR = 640, NEAR_STEP = 20, FAR_STEP = 40, NEAR_SPAN = 320, DROP = 0.3;
  const RECENTER = 2;            // chunks the player may walk from the grid centre before it is rebuilt
  const MAX_TREES = 9000, MAX_HOUSES = 2400, MAX_TOWERS = 1600;
  let mats = null, meshes = null, center = null, job = null, river = null, riverKey = '', seedKey = '';
  F.on = true;
  F.stats = { builds: 0, trees: 0, houses: 0, towers: 0, verts: 0 };

  // grid lines: every 20 m out to 320 m from the centre, then every 40 m out to 640 m
  const LINES = (() => { const a = []; for (let v = -FAR; v <= FAR;) { a.push(v); v += (v >= -NEAR_SPAN && v < NEAR_SPAN) ? NEAR_STEP : FAR_STEP; } return a; })();
  F.LINES = LINES;

  function makeMats() {
    const W = Z.World, T = W.T || {};
    const hole = () => [0, 0, W.CH, 0, 0];
    const ground = W.std({ map: T.ground, normalMap: T.groundN, normalScale: new Z.M.Vector2(0.9, 0.9), roughness: 0.96, vertexColors: true, _terrainSplat: !!(T.rock && T.rockN), _rockMap: T.rock, _rockNormal: T.rockN });
    const tree = W.std({ color: 0xffffff, roughness: 0.92, vertexColors: true });
    const house = W.std({ map: T.farHouse, color: 0xffffff, roughness: 0.9, vertexColors: true });
    const tower = W.std({ map: T.farTower, color: 0xffffff, roughness: 0.85, vertexColors: true });
    for (const m of [ground, tree, house, tower]) m._farHole = hole(); ground._gain = W.M.ground._gain;
    return { ground, tree, house, tower };
  }

  // one geometry per kind, coloured per vertex (trunk, leaves, walls, roof); each copy also gets its own tint
  function paint(g, fn) {
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const [r, gg, b] = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b; }
    g.setAttribute('color', new Z.S.BufferAttribute(c, 3));
    return g;
  }
  function makeGeos() {
    const G = Z.Geo, merge = Z.World.merge;
    const bark = [0.32, 0.25, 0.19];
    // a pine 1 m tall: thin trunk and two stacked cones
    const pTrunk = G.cylinder(0.025, 0.035, 0.22, 5); pTrunk.translate(0, 0.11, 0);
    const pLow = G.cone(0.24, 0.55, 7); pLow.translate(0, 0.42, 0);
    const pTop = G.cone(0.16, 0.45, 7); pTop.translate(0, 0.76, 0);
    const pine = merge([paint(pTrunk, () => bark), paint(pLow, () => [0.17, 0.27, 0.16]), paint(pTop, () => [0.19, 0.30, 0.17])]);
    // a leafy tree 1 m tall: trunk and a squashed blob of leaves
    const lTrunk = G.cylinder(0.03, 0.045, 0.42, 5); lTrunk.translate(0, 0.21, 0);
    const lCrown = G.sphere(0.3, 7, 5); lCrown.scale(1.1, 0.85, 1.1); lCrown.translate(0, 0.66, 0);
    const leafy = merge([paint(lTrunk, () => bark), paint(lCrown, (x, y) => { const k = 0.85 + (y - 0.4) * 0.5; return [0.22 * k, 0.33 * k, 0.15 * k]; })]);
    // a house 1 x 1 x 1 m walls with a pitched roof on top; a tower is a plain block with a darker top
    const walls = G.box(1, 1, 1); walls.translate(0, 0.5, 0);
    const roof = G.cylinder(0.62, 0.62, 1.04, 3, 1, false); roof.rotateZ(Math.PI / 2); roof.rotateX(-Math.PI / 2); roof.scale(1, 0.55, 1.15); roof.translate(0, 1.17, 0);
    { const u = roof.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.01, 0.01); }
    const house = merge([paint(walls, () => [0.86, 0.84, 0.80]), paint(roof, () => [0.30, 0.27, 0.26])]);
    const tw = G.box(1, 1, 1); tw.translate(0, 0.5, 0); const hut = G.box(0.42, 0.07, 0.36); hut.translate(0.12, 1.03, -0.08); { const u = hut.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.004, 0.004); } // the lift house on the roof
    const tower = merge([paint(tw, (x, y) => (y > 0.97 ? [0.80, 0.80, 0.80] : [0.95, 0.95, 0.95])), paint(hut, () => [0.6, 0.6, 0.6])]);
    return { pine, leafy, house, tower };
  }

  function inst(geo, mat, n) {
    const m = new Z.S.InstancedMesh(geo, mat, n);
    m.count = 0; m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; m.userData.farland = true;
    return m;
  }

  // Round 13: hills on the horizon, past the last real land. Two rows of ridges, each fading into the haze at its foot;
  // their shape comes from the world's seed, their colour from the sky (F.tint, called with the horizon's colour).
  let hills = null, hillSeed = null;
  function makeHills(seed) {
    const W = Z.World, K = 220, pos = [], col = [], idx = [], r = Z.rng((seed || 1) ^ 0x51ab), ph = [0, 1, 2, 3, 4, 5, 6, 7].map(() => r() * 6.28), rise = 0.75 + r() * 0.5;
    for (const [R, H, dark, o] of [[646, 74, 0.90, 0], [634, 44, 0.80, 4]]) { const b0 = pos.length / 3; for (let i = 0; i <= K; i++) { const a = i / K * Math.PI * 2, wave = Math.sin(a * 2 + ph[o]) * 0.5 + Math.sin(a * 3 + ph[o + 1]) * 0.45 + Math.sin(a * 7 + ph[o + 2]) * 0.22 + Math.sin(a * 13 + ph[o + 3]) * 0.13, fine = (Z.fbm(Math.cos(a) * 9 + o + ph[0], Math.sin(a) * 9, 4, Z.N1) - 0.5) * 0.75;
        const h = Math.max(4, H * rise * (0.55 + wave * 0.40 + fine * 0.62)); for (const [y, c] of [[-60, 1.0], [h * 0.25, 0.4 + 0.6 * dark], [h, dark]]) { pos.push(Math.cos(a) * R, y, Math.sin(a) * R); col.push(c * 0.99, c, c * (1 + (1 - c) * 0.35)); }
        if (i) for (let k = 0; k < 2; k++) { const p = b0 + (i - 1) * 3 + k, q = b0 + i * 3 + k; idx.push(p, q, q + 1, p, q + 1, p + 1); } } }
    const g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Z.S.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    if (hills) { hills.geometry.dispose(); hills.geometry = g; } else { hills = new Z.S.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false, side: THREE.DoubleSide })); hills.castShadow = false; hills.receiveShadow = false; hills.frustumCulled = false; hills.userData.farland = true; }
    hillSeed = seed; if (W.scene && hills.parent !== meshes.group) meshes.group.add(hills);
  }
  F.tint = (c) => { if (hills) hills.material.color.copy(c); };
  F.hills = () => hills;

  function ensure() {
    if (meshes) return true;
    const W = Z.World;
    if (!W || !W.scene || !W.M || !W.heightAt) return false;
    mats = makeMats();
    const geos = makeGeos();
    meshes = {
      group: new Z.S.Group(),
      ground: null,
      pine: inst(geos.pine, mats.tree, MAX_TREES),
      leafy: inst(geos.leafy, mats.tree, MAX_TREES),
      house: inst(geos.house, mats.house, MAX_HOUSES),
      tower: inst(geos.tower, mats.tower || mats.house, MAX_TOWERS),
    };
    // overhaul 9: far trees are pictures of the real ones (trees.js); the cones and blobs stay only where that can't run
    const pic = Z.Trees && Z.Trees.on ? Z.Trees.farMesh(MAX_TREES * 2) : null;
    if (pic) { meshes.wood = pic; meshes.wood.material._farHole = [0, 0, W.CH, 0, 0]; mats.wood = pic.material; meshes.group.add(pic); }
    meshes.group.name = 'farland';
    for (const k of ['pine', 'leafy', 'house', 'tower']) meshes.group.add(meshes[k]);
    W.scene.add(meshes.group);
    return true;
  }

  // ---------------------------------------------------------------- building one far grid (a generator, run in slices)
  function* buildGen(ccx, ccz) {
    const W = Z.World, CH = W.CH, th = W.theme || {}, cx0 = ccx * CH, cz0 = ccz * CH, N = LINES.length;
    const H = new Float32Array(N * N);
    // heights, row by row
    for (let j = 0; j < N; j++) {
      const z = cz0 + LINES[j];
      for (let i = 0; i < N; i++) {
        const x = cx0 + LINES[i];
        let h = W.heightAt(x, z);
        // keep a channel open where the river runs, so the coarse grid doesn't cover the water
        const rv = W.riverInfo(x, z);
        if (rv.dist < rv.hw + 7) h = Math.min(h, rv.waterY - 0.6);
        H[j * N + i] = h - DROP;
      }
      yield;
    }
    const at = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
    // the mesh: position, normal, uv, colour
    const pos = new Float32Array(N * N * 3), nrm = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), col = new Float32Array(N * N * 3);
    const snow = th.snow || 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = cx0 + LINES[i], z = cz0 + LINES[j];
      pos[k * 3] = x; pos[k * 3 + 1] = at(i, j); pos[k * 3 + 2] = z;
      const dx = LINES[Math.min(i + 1, N - 1)] - LINES[Math.max(i - 1, 0)], dz = LINES[Math.min(j + 1, N - 1)] - LINES[Math.max(j - 1, 0)];
      let nx = -(at(i + 1, j) - at(i - 1, j)) / dx, nz = -(at(i, j + 1) - at(i, j - 1)) / dz;
      const l = Math.hypot(nx, 1, nz); nx /= l; nz /= l; const ny = 1 / l;
      nrm[k * 3] = nx; nrm[k * 3 + 1] = ny; nrm[k * 3 + 2] = nz;
      uv[k * 2] = x / 3.6; uv[k * 2 + 1] = -z / 3.6;
      // same colouring as the chunk ground, a touch greener because far grass is not drawn blade by blade
      const m = fbm(x * 0.05, z * 0.05, 3, N2), slope = 1 - ny;
      const inf = W.chunkInfo(Math.round(x / CH), Math.round(z / CH));
      let tint = 0.72 + m * 0.5 - slope * 1.5;
      if (inf.biome === 'town' || inf.biome === 'city') tint *= 0.8;
      let r = tint * (1.0 + (m - 0.5) * 0.2), g = tint * 1.04, b = tint * 0.88;
      if (snow > 0) { const s = snow * smooth(0.25, 0.05, slope) * (0.75 + m * 0.4); r = lerp(r, 2.4, s); g = lerp(g, 2.45, s); b = lerp(b, 2.6, s); }
      col[k * 3] = r; col[k * 3 + 1] = g; col[k * 3 + 2] = b;
      if (k % 120 === 119) yield;
    }
    const idx = [];
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new Z.S.BufferGeometry();
    geo.setAttribute('position', new Z.S.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new Z.S.BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new Z.S.BufferAttribute(uv, 2));
    geo.setAttribute('color', new Z.S.BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeBoundingSphere();
    yield;
    // surface height on the far grid itself, so trees and blocks sit on what is drawn
    const lineIdx = v => { let lo = 0, hi = N - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (LINES[mid] <= v) lo = mid; else hi = mid; } return lo; };
    const surf = (x, z) => {
      const lx = clamp(x - cx0, -FAR, FAR - 0.01), lz = clamp(z - cz0, -FAR, FAR - 0.01);
      const i = lineIdx(lx), j = lineIdx(lz), u = (lx - LINES[i]) / (LINES[i + 1] - LINES[i]), v = (lz - LINES[j]) / (LINES[j + 1] - LINES[j]);
      // match the triangle split used above (a, c, b / b, c, d)
      const h00 = at(i, j), h10 = at(i + 1, j), h01 = at(i, j + 1), h11 = at(i + 1, j + 1);
      return u + v <= 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
    };
    // trees, houses and towers chunk by chunk out to the edge of the grid
    const out = { pine: [], leafy: [], house: [], tower: [] };
    const R = Math.floor(FAR / CH) - 1, pine = th.pine != null ? th.pine : 0.3, seed = (th.seed || 1) ^ 0x5a17f00d;
    const ash = (th.name || '').startsWith('Ashfall');
    let n = 0;
    for (let cj = -R; cj <= R; cj++) {
      for (let ci = -R; ci <= R; ci++) {
        const cx = ccx + ci, cz = ccz + cj;
        if (cx === 0 && cz === 0) continue;
        const inf = W.chunkInfo(cx, cz), r = rng(W.hash(cx, cz, seed)), ox = cx * CH, oz = cz * CH;
        const urban = inf.biome === 'town' || inf.biome === 'city';
        const onRoad = (x, z) => ((inf.roadEW || inf.rail) && Math.abs(z - oz) < 6.5) || (inf.roadNS && Math.abs(x - ox) < 6.5);
        const onRiver = (x, z) => { const rv = W.riverInfo(x, z); return rv.dist < rv.hw + 4; };
        // woods: the same noise the chunk builder uses for how wooded a field is
        const woods = inf.biome === 'forest' ? 1 : urban ? 0.08 : smooth(0.45, 0.7, fbm(ox * 0.006 + 7, oz * 0.006, 3, N2)) * 0.5;
        let nT = Math.round((urban ? 1 : 2) + woods * (inf.biome === 'forest' ? 20 : 11));
        if (inf.site) nT = Math.min(nT, 3);
        for (let t = 0; t < nT; t++) {
          const x = ox + (r() - 0.5) * CH * 0.96, z = oz + (r() - 0.5) * CH * 0.96;
          if (onRoad(x, z) || onRiver(x, z)) continue;
          if (inf.site && Math.abs(x - inf.site.x) < 16 && Math.abs(z - inf.site.z) < 16) continue;
          const isPine = r() < pine, hgt = isPine ? 7 + r() * 8 : 5 + r() * 6, wid = hgt * (isPine ? 0.95 + r() * 0.3 : 1.0 + r() * 0.5);
          const v = 0.8 + r() * 0.4;
          let tint = ash ? [0.95 * v, 0.82 * v, 0.62 * v] : [v * (0.92 + r() * 0.12), v, v * (0.9 + r() * 0.1)];
          if (snow > 0.3) tint = [lerp(tint[0], 2.2, 0.35), lerp(tint[1], 2.25, 0.35), lerp(tint[2], 2.4, 0.35)];
          (isPine ? out.pine : out.leafy).push(x, surf(x, z) - 0.2, z, wid, hgt, r() * 6.283, tint[0], tint[1], tint[2]);
        }
        if (urban) {
          // blocks on the four corners between the two roads, like the lots in a real town chunk
          const city = inf.biome === 'city';
          for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            if (r() < (city ? 0.08 : 0.2)) continue;
            const x = ox + sx * (9.5 + r() * 4), z = oz + sz * (9.5 + r() * 4);
            if (onRiver(x, z)) continue;
            const y = surf(x, z) - 0.15, rot = (r() < 0.5 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.08;
            const v = 0.75 + r() * 0.4;
            const hue = r(), tint = hue < 0.35 ? [0.62 * v, 0.38 * v, 0.29 * v] : hue < 0.7 ? [0.74 * v, 0.71 * v, 0.64 * v] : [0.56 * v, 0.60 * v, 0.63 * v];
            if (city && r() < 0.75) out.tower.push(x, y, z, 9 + r() * 5, 12 + r() * r() * 34, rot, tint[0], tint[1], tint[2], 9 + r() * 5);
            else out.house.push(x, y, z, 7 + r() * 3, 3.2 + r() * 2.6, rot, tint[0], tint[1], tint[2], 8 + r() * 3);
          }
        }
        if (++n % 10 === 0) yield;
      }
    }
    const wood = meshes.wood ? yield* fillWood(out) : 0;
    return { ccx, ccz, geo, out, surf, wood };
  }

  const _m = new Z.M.Matrix4(), _q = new Z.M.Quaternion(), _p = new Z.M.Vector3(), _s = new Z.M.Vector3(), _c = new Z.M.Color(), _y = new Z.M.Vector3(0, 1, 0);
  function fill(mesh, arr, stride, max) {
    let k = 0;
    for (let i = 0; i + stride <= arr.length && k < max; i += stride, k++) {
      _p.set(arr[i], arr[i + 1], arr[i + 2]);
      _q.setFromAxisAngle(_y, arr[i + 5]);
      _s.set(arr[i + 3], arr[i + 4], stride > 9 ? arr[i + 9] : arr[i + 3]);
      _m.compose(_p, _q, _s); mesh.setMatrixAt(k, _m);
      _c.setRGB(arr[i + 6], arr[i + 7], arr[i + 8]); mesh.setColorAt(k, _c);
    }
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return k;
  }

  function* fillWood(out) { // the instances are written ahead of the swap, a few hundred at a time; the count changes with the ground
    const im = meshes.wood, max = im.instanceMatrix.array.length / 16; let k = 0;
    for (const [a, coni] of [[out.pine, true], [out.leafy, false]]) for (let i = 0; i + 9 <= a.length && k < max; i += 9, k++) { const x = a[i], z = a[i + 2], t = Z.Trees.tint(x, z); Z.Trees.putFar(im, k, x, a[i + 1], z, a[i + 5], a[i + 4] / Z.Trees.REF, Z.Trees.pick(coni, x, z), t[0], t[1]); if (k % 250 === 249) yield; }
    return k;
  }

  function swapIn(res) {
    const W = Z.World;
    if (meshes.ground) { meshes.group.remove(meshes.ground); meshes.ground.geometry.dispose(); }
    const g = new Z.S.Mesh(res.geo, mats.ground);
    g.castShadow = false; g.receiveShadow = false; g.frustumCulled = false; g.userData.farland = true; g.renderOrder = -1;
    meshes.ground = g; meshes.group.add(g);
    if (meshes.wood) { const im = meshes.wood; F.stats.trees = im.count = res.wood; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    else F.stats.trees = fill(meshes.pine, res.out.pine, 9, MAX_TREES) + fill(meshes.leafy, res.out.leafy, 9, MAX_TREES);
    F.stats.houses = fill(meshes.house, res.out.house, 10, MAX_HOUSES);
    F.stats.towers = fill(meshes.tower, res.out.tower, 10, MAX_TOWERS);
    F.stats.verts = res.geo.attributes.position.count;
    F.stats.builds++;
    center = { ccx: res.ccx, ccz: res.ccz, surf: res.surf };
    riverKey = '';
    // the painted treeline and skyline rings stand in for land that is now really there
    if (W.treeline) W.treeline.visible = false;
    if (W.skyline) W.skyline.visible = false;
  }

  // ---------------------------------------------------------------- the far river, cut where the near chunks draw their own
  function buildRiver(mask, pcx, pcz) {
    const W = Z.World, CH = W.CH;
    if (river) { meshes.group.remove(river); river.geometry.dispose(); river = null; }
    if (!W.waterMat || !center) return;
    const z0 = center.ccz * CH - FAR, z1 = center.ccz * CH + FAR, step = 10, across = 4;
    const pos = [], shore = [], idx = [];
    const covered = (x, z) => {
      const ci = Math.round(x / CH) - pcx + 2, cj = Math.round(z / CH) - pcz + 2;
      return ci >= 0 && cj >= 0 && ci < 5 && cj < 5 && ((mask >> (cj * 5 + ci)) & 1);
    };
    for (let z = z0; z < z1; z += step) {
      const za = z, zb = z + step;
      const ra = W.riverInfo(W.riverCenterX(za), za), rb = W.riverInfo(W.riverCenterX(zb), zb);
      for (let a = 0; a < across; a++) {
        const ua = a / across * 2 - 1, ub = (a + 1) / across * 2 - 1;
        const xm = lerp(ra.cx, rb.cx, 0.5) + (ua + ub) * 0.5 * (ra.hw + W.WATER_REACH);
        if (covered(xm, (za + zb) * 0.5)) continue;
        const b = pos.length / 3;
        for (const [r, zz] of [[ra, za], [rb, zb]]) for (const u of [ua, ub]) { const x = r.cx + u * (r.hw + W.WATER_REACH), g = center.surf(x, zz), sink = Math.abs(u) === 1 && g < r.waterY; pos.push(x, sink ? g - 0.12 : r.waterY, zz); shore.push(sink ? 0 : r.waterY - g); } // the outer edge dips under low ground and fades
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    // round 15: the ponds out there, as plain discs
    if (W.gen >= 16) for (let cx = center.ccx - Math.floor(FAR / CH); cx <= center.ccx + Math.floor(FAR / CH); cx++) for (let cz = center.ccz - Math.floor(FAR / CH); cz <= center.ccz + Math.floor(FAR / CH); cz++) {
      const p = W.chunkInfo(cx, cz).pond; if (!p || covered(cx * CH, cz * CH)) continue; const b = pos.length / 3; pos.push(p.x, p.y, p.z); shore.push(1.6);
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, d = (p.hw + 3) * (1 + 0.1 * Math.sin(2 * a + p.a)); pos.push(p.x + Math.cos(a) * d, p.y, p.z + Math.sin(a) * d); shore.push(0.3); idx.push(b, b + 1 + (k + 1) % 12, b + 1 + k); }
    }
    if (!idx.length) return;
    const g = new Z.S.BufferGeometry();
    g.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3));
    g.setAttribute('aDepth', new Z.S.Float32BufferAttribute(shore, 1));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    river = new Z.S.Mesh(g, W.waterMat);
    river.renderOrder = 2; river.castShadow = false; river.receiveShadow = false; river.frustumCulled = false; river.userData.farland = true;
    meshes.group.add(river);
  }

  // which of the 5 x 5 chunks around (pcx, pcz) are loaded, finished and drawn up close
  F.maskAt = (pcx, pcz) => {
    const W = Z.World, R = W.LOAD_R, jobKey = W.chunkJobKey ? W.chunkJobKey() : null;
    let mask = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      if (Math.abs(i) > R || Math.abs(j) > R) continue;
      const k = (pcx + i) + ',' + (pcz + j);
      if (W.chunks.has(k) && k !== jobKey) mask |= 1 << ((j + 2) * 5 + (i + 2));
    }
    return mask;
  };

  F.reset = () => {
    job = null; center = null; seedKey = '';
    if (meshes) {
      if (meshes.ground) { meshes.group.remove(meshes.ground); meshes.ground.geometry.dispose(); meshes.ground = null; }
      if (river) { meshes.group.remove(river); river.geometry.dispose(); river = null; }
      for (const k of ['pine', 'leafy', 'wood', 'house', 'tower']) if (meshes[k]) meshes[k].count = 0;
    }
  };

  // Call every frame with the player's position. sliceMs limits the work per call; without it a grid is built whole.
  F.update = (px, pz, sliceMs) => {
    const W = Z.World;
    if (!ensure()) return;
    const CH = W.CH, pcx = Math.round(px / CH), pcz = Math.round(pz / CH);
    const key = (W.theme && W.theme.seed) + ':' + (W.theme && W.theme.name);
    if (key !== seedKey) { F.reset(); seedKey = key; }
    meshes.group.visible = F.on;
    const th = W.theme || {}; if (hillSeed !== (th.seed || 1)) makeHills(th.seed || 1); hills.position.set(px, F.surfaceAt(px, pz) || 0, pz); hills.visible = !!center;
    if (!F.on) { if (W.treeline) W.treeline.visible = true; if (W.skyline) W.skyline.visible = th.town > 0.3 || !!th.hasCity; for (const c of W.chunks.values()) c.group.visible = true; return; }
    // keep the ground colour in step with the region's
    mats.ground.color.copy(W.M.ground.color);
    // (re)build the grid when there is none or the player has walked well away from its centre
    const far = !center || Math.abs(pcx - center.ccx) > RECENTER || Math.abs(pcz - center.ccz) > RECENTER;
    if (far && (!job || Math.abs(pcx - job.ccx) > RECENTER || Math.abs(pcz - job.ccz) > RECENTER)) job = { ccx: pcx, ccz: pcz, gen: buildGen(pcx, pcz) };
    if (job) {
      const t0 = performance.now();
      let r;
      do { r = job.gen.next(); } while (!r.done && (sliceMs == null || performance.now() - t0 < sliceMs));
      if (r.done) { swapIn(r.value); job = null; }
    }
    if (!center) { if (W.treeline) W.treeline.visible = true; return; }
    // the hole: one bit per near chunk that is finished; near chunks outside the 5 x 5, or half built, are hidden
    const mask = F.maskAt(pcx, pcz), jobKey = W.chunkJobKey ? W.chunkJobKey() : null, R = W.LOAD_R;
    for (const [k, c] of W.chunks) c.group.visible = Math.abs(c.cx - pcx) <= R && Math.abs(c.cz - pcz) <= R && k !== jobKey;
    for (const m of Object.values(mats)) { const h = m._farHole; h[0] = pcx * CH; h[1] = pcz * CH; h[2] = CH; h[3] = 1; h[4] = mask; }
    const rk = pcx + ',' + pcz + ':' + mask + ':' + center.ccx + ',' + center.ccz;
    if (rk !== riverKey) { riverKey = rk; buildRiver(mask, pcx, pcz); }
    F.mask = mask;
  };
  // where the haze reaches full strength: the far edge of the view with distant land on, else just past the loaded chunks
  F.farEnd = (camFar) => (F.on && center ? Math.min(camFar, FAR + 10) : 150);
  F.ready = () => !!center;
  // height of the far land as drawn (for tests)
  F.surfaceAt = (x, z) => (center ? center.surf(x, z) : null);
  F.meshes = () => meshes;
  F.materials = () => mats;
})();
