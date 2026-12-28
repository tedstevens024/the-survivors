// Joining what never moves (performance round, 2026-12-28).
// A block of town is 600 to 2000 separate little meshes: window frames, trims, shelves, fittings. Every frame the game
// worked out where each of some 34,000 of them stood and handed the visible 3000 to the graphics card one by one, which
// took far longer than drawing them. Here a finished block's still meshes are joined, by material, by how far they
// are drawn and by where they stand, into a few larger meshes that are worked out once and drawn in one go.
//   - The little meshes stay in the scene for the game's own use, marked `_bk`: the renderer passes over them, and
//     over every group that holds nothing else (`_walk` on a group lists the children still worth visiting).
//   - Anything that gets hit, moved, hidden, repainted or taken away is cut out of its joined mesh and draws itself
//     again: at once where the game tells us (Batch.wake, and taking it out of its group), and otherwise within a
//     quarter of a second, by a look at a share of them every frame (Batch.look).
//   - Batch.on = false draws everything the old way, which the build view's stability colours also use.
(() => {
  'use strict';
  const Z = window.Z;
  const B = (Z.Batch = { on: true, chunks: new Set(), woken: 0, stats: { joined: 0, meshes: 0 } });
  const KEEP_BIG = 9000; // meshes with more corners than this are already a batch of their own
  const _m = new Z.M.Matrix4(), _inv = new Z.M.Matrix4(), _n = new Z.M.Matrix3();
  const fancy = (m) => !!(m._canopyWind || m._grassWind || m._turf || m._treeMode || m._fadeClutter || m._farHole || m._terrainSplat || m.onBeforeCompile || m._body);

  // can this mesh be joined with others of its material?
  const joins = (o) => {
    const m = o.material, g = o.geometry; if (!m || !g || Array.isArray(m) || o.isInstancedMesh || o.isSkinnedMesh || o.isPoints || o.isLine) return false;
    if (m.isShaderMaterial || m.transparent || m.blending === THREE.AdditiveBlending || m.visible === false || fancy(m) || o.frustumCulled === false || o.renderOrder) return false;
    const a = g.attributes, p = a.position; if (!p || !p.count || p.count > KEEP_BIG || a.skinIndex || a.aBody || a.swayH || (g.morphAttributes && g.morphAttributes.position)) return false;
    return !(g.groups && g.groups.length > 1 && Array.isArray(m)) && p.itemSize === 3 && !(a.color && m.vertexColors && a.color.itemSize !== 3);
  };
  // Two paints that differ in nothing but their colour are one material here: the colour goes into the corners.
  const kinds = new Map(), plain = new WeakMap(); const SKIP = new Set(['id', 'uuid', 'name', 'color', 'userData', 'vertexColors', 'version', 'needsUpdate']);
  const kindOf = (m) => {
    let k = plain.get(m); if (k !== undefined) return k;
    const e = m.emissive; if (e && (e.r || e.g || e.b) || m.emissiveMap) k = null; else {
      const sig = [m.isMeshBasicMaterial ? 'b' : 's'];
      for (const n of Object.keys(m).sort()) { if (SKIP.has(n)) continue; const v = m[n]; if (v == null || typeof v === 'function') continue; sig.push(n + '=' + (typeof v === 'number' ? v.toFixed(2) : typeof v !== 'object' ? v : v.isTexture || v.image ? (v._bid || (v._bid = ++B.tex)) : v.isColor || Array.isArray(v) || 'x' in v ? JSON.stringify(v) : (v._bid || (v._bid = ++B.tex)))); }
      const id = sig.join(';'); k = kinds.get(id); if (!k) { k = m.clone(); k.color = new Z.M.Color(1, 1, 1); k.vertexColors = true; k.name = 'joined'; kinds.set(id, k); }
    }
    plain.set(m, k); return k;
  };
  B.tex = 0; B.kinds = kinds;
  // things drawn up to about the same distance go together
  const far = (d) => (d <= 26 ? 26 : d <= 34 ? 34 : d <= 48 ? 48 : d <= 72 ? 72 : d <= 105 ? 105 : 1e9);
  // how wide a square to join over: what is only drawn close by is joined in small squares, so little is drawn needlessly
  const cellOf = (d) => (d <= 30 ? 10 : d <= 50 ? 14 : 20);

  // Joins a block's still meshes. A generator, so a block under way costs a little each frame (W.stream).
  B.join = function* (c) {
    if (!B.on || !c || !c.group) return;
    const roots = [c.group]; if (c.underGroups) for (const g of c.underGroups) roots.push(g); // cellars are shown and hidden as a whole
    const J = c.joined = { recs: [], trs: null, i: 0 };
    for (const root of roots) yield* joinRoot(c, root, J, roots);
    J.trs = new Float64Array(J.recs.length * 10); J.recs.forEach((r, i) => { r.i = i; note(J.trs, i * 10, r.o); });
    if (J.recs.length) B.chunks.add(c); B.stats.meshes += J.recs.length;
  };
  // where a still mesh is and how big, in the world
  const at = (k) => { const g = k.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const e = k.matrixWorld.elements, b = g.boundingSphere; if (!b) return; const x = b.center.x, y = b.center.y, z = b.center.z; k._at = [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], b.radius * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]))]; };
  B.at = at; // (worked out the first time the renderer asks)
  const note = (T, k, o) => { const p = o.position, q = o.quaternion, s = o.scale; T[k] = p.x; T[k + 1] = p.y; T[k + 2] = p.z; T[k + 3] = q.x; T[k + 4] = q.y; T[k + 5] = q.z; T[k + 6] = q.w; T[k + 7] = s.x; T[k + 8] = s.y; T[k + 9] = s.z; };
  const same = (T, k, o) => { const p = o.position, q = o.quaternion, s = o.scale; return T[k] === p.x && T[k + 1] === p.y && T[k + 2] === p.z && T[k + 3] === q.x && T[k + 4] === q.y && T[k + 5] === q.z && T[k + 6] === q.w && T[k + 7] === s.x && T[k + 8] === s.y && T[k + 9] === s.z; };

  function* joinRoot(c, root, J, roots) {
    root.updateWorldMatrix(true, true); _inv.copy(root.matrixWorld).invert();
    const buckets = new Map(), groups = [], out = [];
    const put = (k, d, x, y, z, rad, cell) => {
      const mat0 = k.material, kd = kindOf(mat0), mat = kd || mat0, g = k.geometry, ud = k.userData, col = !!kd || !!(mat.vertexColors && g.attributes.color), small = k.castShadow && rad <= 0.75; while (rad >= cell * 0.9 && cell < 40) cell = cell < 20 ? 20 : 40;
      const h = cell === 40 ? 40 : 12, cx = Math.floor(x / cell + (cell === 40 ? 0.5 : 0)), cy = Math.floor(y / h), cz = Math.floor(z / cell + (cell === 40 ? 0.5 : 0));
      const key = `${mat.id}|${col ? 1 : 0}${k.castShadow ? 1 : 0}${k.receiveShadow ? 1 : 0}${ud.noFarShadow || small ? 1 : 0}${ud.noFlash ? 1 : 0}${k.castShadow && rad > 4 ? 1 : 0}|${d}|${cell}|${cx},${cy},${cz}`;
      let q = buckets.get(key); if (!q) buckets.set(key, q = { mat, col, cast: k.castShadow, recv: k.receiveShadow, noFar: !!(ud.noFarShadow || small), noFlash: !!ud.noFlash, sky: k.castShadow && rad > 4, d, cell, at: [(cx + (cell === 40 ? 0 : 0.5)) * cell, (cy + 0.5) * h, (cz + (cell === 40 ? 0 : 0.5)) * cell], list: [], nv: 0, ni: 0, w: null });
      q.list.push(k); q.w = [k, d, x, y, z, rad]; q.nv += g.attributes.position.count; q.ni += g.index ? g.index.count : g.attributes.position.count;
    };
    let seen = 0; const alone = []; const gather = function* (o, dist) {
      const kids = o.children;
      for (let i = 0; i < kids.length; i++) {
        const k = kids[i], ud = k.userData; if (++seen % 160 === 0) yield; if (!k.visible || ud.live || ud.castFarOnly || ud.shadowOnly || ud.lodMin > 0 || roots.includes(k)) continue;
        const d = Math.min(dist, ud.cullDist > 0 ? ud.cullDist : 1e9, ud.lodMax > 0 ? ud.lodMax : 1e9);
        if (k.isMesh) {
          if (joins(k)) {
            const g = k.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
            const e = _m.multiplyMatrices(_inv, k.matrixWorld).elements, b = g.boundingSphere.center, x = e[0] * b.x + e[4] * b.y + e[8] * b.z + e[12], y = e[1] * b.x + e[5] * b.y + e[9] * b.z + e[13], z = e[2] * b.x + e[6] * b.y + e[10] * b.z + e[14];
            const S = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])), rad = g.boundingSphere.radius * S;
            if (rad < 36 && Number.isFinite(x + y + z)) {
              put(k, far(d), x, y, z, rad, cellOf(far(d)));
            }
          }
        }
        if (k.children.length) { groups.push(k); yield* gather(k, d); }
      }
    };
    yield* gather(root, 1e9); yield;
    for (const step of [20, 40]) for (const [key, q] of [...buckets]) if (q.list.length === 1 && q.cell < step && q.d > step * 0.9) { buckets.delete(key); put(...q.w, step); } // one of its kind here: join it over a wider square
    for (const q of buckets.values()) {
      if (q.list.length < 2) continue;
      const pos = new Float32Array(q.nv * 3), nor = new Float32Array(q.nv * 3), uv = new Float32Array(q.nv * 2), col = q.col ? new Float32Array(q.nv * 3) : null, idx = q.nv < 65536 ? new Uint16Array(q.ni) : new Uint32Array(q.ni);
      let v = 0, n = 0, work = 0; const recs = [], [ox, oy, oz] = q.at;
      for (const o of q.list) {
        const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = col && o.material.vertexColors && g.attributes.color, tint = plain.get(o.material) ? o.material.color : null, cnt = P.count; _m.multiplyMatrices(_inv, o.matrixWorld); const e = _m.elements, pa = P.array;
        const a0 = e[0], a1 = e[1], a2 = e[2], b0 = e[4], b1 = e[5], b2 = e[6], c0 = e[8], c1 = e[9], c2 = e[10], tx = e[12] - ox, ty = e[13] - oy, tz = e[14] - oz;
        for (let i = 0, s = 0, t = v * 3; i < cnt; i++, s += 3, t += 3) { const x = pa[s], y = pa[s + 1], z = pa[s + 2]; pos[t] = a0 * x + b0 * y + c0 * z + tx; pos[t + 1] = a1 * x + b1 * y + c1 * z + ty; pos[t + 2] = a2 * x + b2 * y + c2 * z + tz; }
        const det = a0 * (b1 * c2 - b2 * c1) - b0 * (a1 * c2 - a2 * c1) + c0 * (a1 * b2 - a2 * b1);
        if (N) { _n.getNormalMatrix(_m); const f = _n.elements, na = N.array; for (let i = 0, s = 0, t = v * 3; i < cnt; i++, s += 3, t += 3) { const x = na[s], y = na[s + 1], z = na[s + 2], X = f[0] * x + f[3] * y + f[6] * z, Y = f[1] * x + f[4] * y + f[7] * z, Zz = f[2] * x + f[5] * y + f[8] * z, l = 1 / (Math.sqrt(X * X + Y * Y + Zz * Zz) || 1); nor[t] = X * l; nor[t + 1] = Y * l; nor[t + 2] = Zz * l; } } else for (let i = 0, t = v * 3 + 1; i < cnt; i++, t += 3) nor[t] = 1;
        if (U) uv.set(U.array.length === cnt * 2 ? U.array : U.array.subarray(0, cnt * 2), v * 2);
        if (C) col.set(C.array.length === cnt * 3 ? C.array : C.array.subarray(0, cnt * 3), v * 3); else if (col) col.fill(1, v * 3, (v + cnt) * 3);
        if (tint && (tint.r !== 1 || tint.g !== 1 || tint.b !== 1)) for (let t = v * 3, end = (v + cnt) * 3; t < end; t += 3) { col[t] *= tint.r; col[t + 1] *= tint.g; col[t + 2] *= tint.b; }
        const m = g.index ? g.index.count : cnt, ia = g.index ? g.index.array : null, turn = det < 0; // mirrored parts keep their faces outward
        for (let i = 0; i + 2 < m; i += 3) { const p = ia ? ia[i] : i, r = ia ? ia[i + 1] : i + 1, s = ia ? ia[i + 2] : i + 2; idx[n + i] = v + p; idx[n + i + 1] = v + (turn ? s : r); idx[n + i + 2] = v + (turn ? r : s); }
        recs.push({ o, start: n, count: m, g, m: o.material, ver: P.version, mesh: null, i: 0 }); v += cnt; n += m; work += cnt;
        if (work > 12000) { work = 0; yield; _inv.copy(root.matrixWorld).invert(); }
      }
      const G = new Z.S.BufferGeometry(); G.setAttribute('position', new Z.S.BufferAttribute(pos, 3)); G.setAttribute('normal', new Z.S.BufferAttribute(nor, 3)); G.setAttribute('uv', new Z.S.BufferAttribute(uv, 2)); if (col) G.setAttribute('color', new Z.S.BufferAttribute(col, 3)); G.setIndex(new Z.S.BufferAttribute(idx, 1)); G.computeBoundingSphere(); G.computeBoundingBox();
      G.onlyGpu = true; // its corners live on the card alone once they are there (engine_gl.js)
      const M = new Z.S.Mesh(G, q.mat); M.raycast = () => {}; M.position.set(ox, oy, oz); M.castShadow = q.cast; M.receiveShadow = q.recv; const ud = M.userData; ud.batch = true; ud.shadowByBounds = true; if (q.d < 1e8) ud.cullDist = q.d; if (q.noFar) ud.noFarShadow = true; if (q.noFlash) ud.noFlash = true; if (q.sky) ud.sky = true; // big enough to matter to the light of the sky (skylight.js)
      M.updateMatrix(); M.matrixAutoUpdate = false; for (const r of recs) r.mesh = M; out.push([M, recs]); B.stats.joined++;
      const R = Z.Game && Z.Game.renderer; if (R && R._getGeo) { R._now = R._now || performance.now(); R._getGeo(G); } // hand it to the card now, a piece at a time, not all in the frame it comes into view
      yield;
    }
    // all at once, so nothing is ever drawn twice or missing
    for (const [M, recs] of out) { root.add(M); M.matrixWorld.multiplyMatrices(root.matrixWorld, M.matrix); for (const r of recs) { if (r.o.parent) { r.o._bk = r; J.recs.push(r); } else cut(r); } }
    // the rest never moves either as far as anyone knows: work out where it stands once
    for (const g of groups) if (g.isGroup) { J.recs.push({ o: g, mesh: null, i: 0 }); g._bk0 = true; }
    const still = (o) => { for (const k of o.children) {
      if (!k._bk && !k._bk0 && !k.userData.batch) J.recs.push({ o: k, mesh: null, alone: true, root, i: 0 });
      k._fix = true; k._at = null; if (k.isMesh && !k._bk && k.geometry && !k.isInstancedMesh && !k.isSkinnedMesh) alone.push(k);
      if (k.children.length) still(k);
    } };
    still(root);
    const prune = (o) => { // which children does the renderer still have to visit?
      const keep = []; for (const k of o.children) { const kids = k.children.length ? prune(k) : false; if (!(k._bk || (k._bk0 && !k.isLight)) || kids || roots.includes(k)) keep.push(k); }
      if (keep.length < o.children.length) o._walk = keep; return (o._walk || o.children).length > 0;
    };
    prune(root); root._bkRoot = true; root._fix = false; root._move = roots[0] === root ? roots.slice(1).filter(q => { for (let p = q.parent; p; p = p.parent) if (p === root) return true; return false; }) : []; root.updateMatrix(); root.matrixAutoUpdate = false; // a block itself stays where it is
    { let n = 0; for (const k of alone) { if (k._fix && !k._at) { at(k); if (++n % 60 === 0) yield; } } }
  }

  // cuts one mesh's corners out of its joined mesh
  const cut = (r) => { const M = r.mesh; if (!M) return; const ix = M.geometry.index; ix.array.fill(0, r.start, r.start + r.count); (ix.parts || (ix.parts = [])).push([r.start, r.count]); ix.version++; };
  // this object (and what it holds) draws itself again from now on
  const up = (o) => { for (let n = o, p = o.parent; p; n = p, p = p.parent) { if (p._walk && !p._walk.includes(n)) p._walk.push(n); if (p._move) { loose(o, p); break; } } };
  // it can move from now on: its place is worked out every frame again
  const loose = (o, root) => { o.traverse(q => { q._fix = false; q.matrixAutoUpdate = true; }); if (!root._move.includes(o)) root._move.push(o); };
  B.wake = (o) => {
    if (!o) return; if (Array.isArray(o)) { for (const q of o) B.wake(q); return; }
    let any = false; o.traverse(q => { const r = q._bk; if (r) { q._bk = null; cut(r); any = true; B.woken++; if (q.parent && q !== o && q.parent._walk && !q.parent._walk.includes(q)) q.parent._walk.push(q); } if (q._bk0) { q._bk0 = false; any = true; } if (q._fix) any = true; });
    if (any) up(o);
  };
  // a look at some of them each frame: whatever changed without telling us goes back to drawing itself
  let turn = 0;
  B.look = (n = 1300) => {
    if (!B.chunks.size) return; const L = [...B.chunks]; let guard = L.length + 1;
    while (n > 0 && guard-- > 0) {
      const c = L[turn % L.length], J = c.joined; if (!J || !J.trs) { turn++; continue; }
      const R = J.recs, T = J.trs; let i = J.i; const end = Math.min(R.length, i + n); n -= end - i;
      for (; i < end; i++) { const r = R[i], o = r.o; if (r.off) continue; if (r.alone) { if (!o._fix) r.off = true; else if (!same(T, i * 10, o)) { r.off = true; if (B.log) B.log(o, r); B.wake(o); } continue; } if (r.mesh ? (o._bk !== r) : !o._bk0) { r.off = true; continue; } if (!o.visible || !same(T, i * 10, o) || (r.mesh && (o.geometry !== r.g || o.material !== r.m || r.g.attributes.position.version !== r.ver))) { r.off = true; if (B.log) B.log(o, r); B.wake(o); } }
      if (i >= R.length) { J.i = 0; turn++; } else { J.i = i; break; }
    }
  };
  // Loose things at rest (mugs, chairs, guns on the ground, tool chests: some 2300 round you in a town) stand on shelves:
  // one per ten metres, passed over whole when it is out of view or too far for anything on it to be drawn. What is
  // picked up, kicked or opened comes off its shelf (scene.add takes it from there) and is followed every frame again.
  const SH = 10;
  B.shelve = (c, mesh, x, y, z) => {
    const W = Z.World; if (!B.on || !c || !W.chunks) { if (mesh.parent !== W.scene) W.scene.add(mesh); return; } if (mesh.parent) mesh.parent.remove(mesh);
    const k = Math.floor(x / SH) + ',' + Math.floor(z / SH) + ',' + Math.floor(y / 6), S = c.shelves || (c.shelves = new Map()); let s = S.get(k);
    if (!s) { s = new Z.S.Group(); const u = s.userData; u.shelf = true; u.cullAt = [(Math.floor(x / SH) + 0.5) * SH, (Math.floor(y / 6) + 0.5) * 6, (Math.floor(z / SH) + 0.5) * SH]; u.cullRadius = 10; u.cullDist = 1; s.matrixAutoUpdate = false; s._move = []; S.set(k, s); W.scene.add(s); }
    const d = mesh.userData.cullDist > 0 ? mesh.userData.cullDist : 400; s.userData.cullDist = Math.max(s.userData.cullDist, d + 8);
    s.children.push(mesh); mesh.parent = s; mesh.updateMatrixWorld(true); fixed(mesh);
  };
  const fixed = (o) => { o.traverse(k => { k._fix = true; k._at = null; }); };
  B.unfix = (o) => { o.traverse(k => { k._fix = false; }); };
  B.forget = (c) => { if (c.shelves) { for (const s of c.shelves.values()) if (s.parent) s.parent.remove(s); c.shelves = null; } B.chunks.delete(c); if (c.joined) { c.joined.recs.length = 0; c.joined = null; } };
  B.clear = () => { B.chunks.clear(); };
  // everything one by one while the build view colours each part by how well it stands
  B.active = () => B.on && !(Z.Structural && (Z.Structural.showOverlay || (Z.Game && Z.Game.build && Z.Game.build.on)));
})();
