// Polish 2 (2026-12-26): nature taking the towns back, as in the owner's reference pictures. Grass and weeds come up
// through the asphalt in drifts, creepers cover the road and climb the houses, bushes crowd the kerbs and the foot of
// the walls, saplings stand in the street, green spills over the roofs. All of it is only to look at (bushes hide you,
// as bushes always do): it has no colliders and its own random numbers, so no saved world moves. What grows on a wall
// goes with the wall when it is broken (Z.Overgrow.cut). Streets that people live in are kept clear.
(() => {
  const Z = window.Z, O = (Z.Overgrow = { on: true }), PI = Math.PI, clamp = Z.clamp, lerp = Z.lerp;
  const W = () => Z.World, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // how wild it is here, 0.35 to 1.15: whole streets differ, from still open to nearly closed over
  O.wild = (x, z) => { const T = W().theme || {}, n = Z.fbm(x * 0.013 + 40, z * 0.013 - 11, 3, Z.N2); return clamp(0.30 + smooth(0.28, 0.60, n) * 0.95, 0.35, 1.2) * (T.snow > 0.5 ? 0.45 : T.name === 'Drowned Lowlands' ? 1.15 : 1); };

  // ---------------------------------------------------------------- leaf cards on the foliage sheet (4 x 4 sprays)
  let mat = null; const leafMat = () => { if (mat) return mat; const w = W(), T = w.T; mat = new THREE.MeshStandardMaterial({ map: T.foliage || T.leaf, normalMap: T.foliageN || T.leafN, alphaTest: 0.38, roughness: 0.8, side: THREE.DoubleSide, vertexColors: true, _canopyWind: true }); mat.color = Z.lc(0xf0f4e0); mat._gain = [1.22, 1.2, 1.25]; return mat; };
  O.mat = leafMat;
  const mk = () => ({ p: [], n: [], u: [], c: [], i: [], at: [] });
  // one spray: foot at (x, y, z), growing along d, its flat side towards n; bent at the tip
  const card = (m, x, y, z, d, n, L, w, cell, col, sag = 0.16) => {
    const s = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], l = Math.hypot(...s) || 1, cx = cell % 4, cy = (cell / 4) | 0, b = m.p.length / 3; s[0] /= l; s[1] /= l; s[2] /= l;
    for (const [q, t] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) { const o = -t * t * sag * L; m.p.push(x + d[0] * L * t + s[0] * q * w, y + d[1] * L * t + s[1] * q * w + o, z + d[2] * L * t + s[2] * q * w); m.n.push(n[0], n[1], n[2]); m.u.push((cx + 0.5 + q * 0.97) / 4, 1 - (cy + 1 - (0.012 + t * 0.976)) / 4); const k = lerp(0.72, 1.06, t); m.c.push(col[0] * k, col[1] * k, col[2] * k); }
    m.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  };
  const geo = (m) => { const F = Z.S.Float32BufferAttribute, g = new Z.S.BufferGeometry(); g.setAttribute('position', new F(m.p, 3)); g.setAttribute('normal', new F(m.n, 3)); g.setAttribute('uv', new F(m.u, 2)); g.setAttribute('color', new F(m.c, 3)); g.setIndex(new Z.S.BufferAttribute(m.p.length / 3 > 65000 ? new Uint32Array(m.i) : new Uint16Array(m.i), 1)); g.computeBoundingSphere(); return g; };
  const nrm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  // a creeper lying over the ground (about 1.6 m across) and a broad-leaved weed (about half a metre high), a few of each
  let kit = null; const KIT = () => {
    if (kit) return kit; kit = { mats: [], herbs: [] };
    for (let v = 0; v < 3; v++) {
      const r = Z.rng(911 + v * 77), m = mk(); for (let k = 0; k < 26; k++) { const a = r() * 6.283, R = Math.pow(r(), 0.6) * 0.72, q = a + (r() - 0.5) * 1.6, up = 0.10 + r() * 0.45 * (1 - R), h = 0.02 + (1 - R / 0.8) * 0.13 * r(), g = 0.75 + r() * 0.4; card(m, Math.cos(a) * R, h, Math.sin(a) * R, nrm([Math.cos(q), up, Math.sin(q)]), nrm([(r() - 0.5) * 0.7, 1, (r() - 0.5) * 0.7]), 0.30 + r() * 0.2, 0.34 + r() * 0.16, r() < 0.7 ? 7 : 5, [g * (0.9 + r() * 0.2), g, g * 0.85], 0.35); }
      const G = geo(m); G.userData.shared = true; kit.mats.push(G);
    }
    for (let v = 0; v < 3; v++) {
      const r = Z.rng(411 + v * 31), m = mk(), H = 0.42 + v * 0.16; for (let k = 0; k < 15; k++) { const t = k / 15, a = k * 2.4 + r() * 0.5, up = lerp(0.35, 1.5, t), g = lerp(0.7, 1.1, t); card(m, Math.cos(a) * 0.04, t * H * 0.8, Math.sin(a) * 0.04, nrm([Math.cos(a), up, Math.sin(a)]), nrm([Math.cos(a) * -0.55, 1, Math.sin(a) * -0.55]), lerp(0.34, 0.22, t) * (0.85 + r() * 0.4), 0.2 + r() * 0.08, [7, 8, 5][v], [g, g, g * 0.8], 0.3); }
      const G = geo(m); G.userData.shared = true; kit.herbs.push(G);
    }
    return kit;
  };

  // the turf's own tuft with a third of its blades: there are hundreds in a street
  let thinG = null; const thin = () => { if (thinG) return thinG; const g = W().grassGeo, N = g.attributes.position.count, per = O.BLADE, out = new Z.S.BufferGeometry(), keep = []; if (g.index) return (thinG = g); for (let b = 0; b < 23 && (b + 1) * per <= N; b++) if (b % 3 === 0) for (let k = 0; k < per; k++) keep.push(b * per + k); for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], q = new Float32Array(keep.length * a.itemSize); keep.forEach((i, j) => { for (let c = 0; c < a.itemSize; c++) q[j * a.itemSize + c] = a.array[i * a.itemSize + c]; }); out.setAttribute(k, new Z.S.BufferAttribute(q, a.itemSize)); } out.computeBoundingSphere(); out.userData.shared = true; return (thinG = out); };
  O.thin = () => thin(); O.BLADE = 15;

  // ---------------------------------------------------------------- walls
  // leaves in drifts over a wall, thick at the foot and where they hang from the top; holes: windows and doors in it.
  // P(u, v) gives the point u metres along and v metres up; (nx, nz) is the way out.
  O.wall = (m, P, len, h, nx, nz, r, wild, holes, o = {}) => {
    const st = o.step || 0.30, sd = r() * 100, tx = -nz, tz = nx, top = o.top == null ? r() * 1.1 : o.top, foot = o.foot == null ? 0.25 + r() * 0.95 : o.foot; let n = 0;
    for (let v = 0.05; v < h; v += st) for (let u = st / 2; u < len; u += st) {
      const uu = u + (r() - 0.5) * st, vv = v + (r() - 0.5) * st, k = r(); if (uu < 0.04 || uu > len - 0.04) continue;
      const rise = Z.N1(uu * 0.42 + sd, 3.1), reach = h * clamp(rise * 2.1 - 0.30, 0, 1.15) * clamp(foot, 0, 1.2), drop = h * 0.55 * clamp(Z.N1(uu * 0.55 + sd, 9.7) * 1.8 - 0.7, 0, 1) * clamp(top, 0, 1.2); // how high it has climbed here, how far it hangs
      const a = smooth(reach, reach * 0.45 - 0.1, vv) , b = smooth(h - drop, h - drop * 0.45 + 0.1, vv), gap = Z.fbm(uu * 0.5 + sd, vv * 0.32 - sd, 3, Z.N3), d = Math.max(a, b * 0.95) * smooth(0.26, 0.44, gap + 0.10) * clamp(wild * 1.25, 0, 1.15);
      if (k > d) continue; let hit = 0; for (const q of holes) if (uu > q[0] - 0.08 && uu < q[1] + 0.08 && vv > q[2] - 0.05 && vv < q[3] + 0.1) { hit = q[4] ? 1 : r() < 0.72 ? 1 : 0; if (hit) break; } if (hit) continue;
      const p = P(uu, vv), an = -PI / 2 + (r() - 0.5) * 2.3, ca = Math.cos(an), sa = Math.sin(an), lift = 0.12 + r() * 0.5, L = (0.32 + r() * 0.34) * (o.big || 1), g = lerp(0.62, 1.12, r()) * (0.85 + 0.25 * gap), old = r() < 0.07 ? 1.5 : 1;
      card(m, p[0] + nx * (0.03 + r() * 0.06), p[1], p[2] + nz * (0.03 + r() * 0.06), nrm([tx * ca + nx * lift, sa, tz * ca + nz * lift]), nrm([nx + tx * (r() - 0.5) * 0.8, 0.45, nz + tz * (r() - 0.5) * 0.8]), L, L * (0.8 + r() * 0.3), r() < 0.78 ? 7 : 5, [g * old, g, g * 0.82], 0.05); m.at.push(p[0], p[1], p[2]); n++;
    }
    return n;
  };
  const live = new Map(); // building record: { mesh, at, roof }
  // a moment later: leaves near there that have nothing solid behind them any more fall too (over windows, along the storeys)
  const SEE = [];
  O.check = (dt, holds) => {
    for (let i = SEE.length - 1; i >= 0; i--) { const q = SEE[i]; if ((q.t -= dt) > 0) continue; if (q.again) { q.again = false; q.t = 0.35; } else SEE.splice(i, 1); const m = q.g.mesh, A = q.g.at; if (!m || !m.parent) continue; const ix = m.geometry.index, L = []; let n = 0;
      for (let k = 0; k < A.length / 3; k++) { if (!ix.array[k * 6] && !ix.array[k * 6 + 1]) continue; const x = A[k * 3], y = A[k * 3 + 1], z = A[k * 3 + 2]; if (Math.hypot(x - q.x, z - q.z) > q.r || Math.abs(y - q.y) > q.r || holds(x, y, z, 0.22)) continue; for (let j = 0; j < 6; j++) ix.array[k * 6 + j] = 0; n++; L.push(x, y, z); } if (n) { ix.needsUpdate = true; if (Z.FX && Z.FX.shed) Z.FX.shed(L, 40); } if (SEE.length > 6) continue; return; }
  };
  // a wall, a roof or a floor went: what grew on it goes too
  O.cut = (d, gone) => { // gone(x, y, z): is the wall away there? Without it all of the wall is
    const g = d && d.building && live.get(d.building); if (!g) return; { const q = SEE.find(s => s.g === g && Math.hypot(s.x - d.x, s.z - d.z) < 2 && Math.abs(s.y - d.y) < 2); if (q) { if (!q.again) q.again = true; } else if (g.mesh) SEE.push({ g, x: d.x, y: d.y, z: d.z, r: Math.hypot(d.w || 1, d.h || 1) / 2 + 1.6, t: 0.35 }); } const c = Math.cos(-(d.yaw || 0)), s = Math.sin(-(d.yaw || 0)), hw = d.w / 2 + 0.25, hh = d.h / 2 + 0.25, hd = d.d / 2 + 0.45, roof = d.kind === 'roof', mid = roof ? d.y : d.y + d.h / 2 /* (a wall's own height counts from its foot) */;
    const inside = (x, y, z, up) => { const dx = x - d.x, dz = z - d.z, a = dx * c + dz * s, b = -dx * s + dz * c; return Math.abs(a) < hw && Math.abs(b) < hd && y > mid - hh && y < mid + hh + up; };
    if (g.mesh && !roof) { const ix = g.mesh.geometry.index, A = g.at; const L = []; let n = 0; for (let k = 0; k < A.length / 3; k++) if (ix.array[k * 6 + 1] && inside(A[k * 3], A[k * 3 + 1], A[k * 3 + 2], 0) && (!gone || gone(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]))) { for (let j = 0; j < 6; j++) ix.array[k * 6 + j] = 0; n++; L.push(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]); } if (n) { ix.needsUpdate = true; if (Z.FX && Z.FX.shed) Z.FX.shed(L, 60); } }
    if (roof && g.roof) g.roof = g.roof.filter(it => { if (!inside(it.x, it.y, it.z, 1.5)) return true; Z.Trees.dropItem(it); return false; });
  };
  // all of what grows on a house, once more (it has gone quiet after a fall)
  O.sweep = (b) => { const g = b && live.get(b); if (g && g.mesh && !SEE.some(s => s.g === g && s.r > 1e3)) SEE.push({ g, x: 0, y: 0, z: 0, r: 1e9, t: 0.1 }); };
  O.forget = (c) => { for (const b of c.buildings || []) live.delete(b); };

  // a dead car: leaves over the bonnet, the roof, the boot; they ride on it, so they go where it is shoved
  O.car = (t, x, z, urban) => {
    const w = W(); if (!O.on || !w.M.ivy || !(Z.quality.grass > 0)) return; const r = Z.rng(((x * 91) ^ (z * 1777)) | 0), wild = O.wild(x, z); if (r() > 0.2 + wild * (urban ? 0.7 : 0.55)) return; const K = KIT(), h = (t.userData.obb && t.userData.obb.h) || 1.45;
    for (const [px, py, s] of [[1.45, h * 0.62, 0.85], [-0.2, h * 0.97, 0.9], [-1.75, h * 0.66, 0.7], [0.6, h * 0.8, 0.6]]) if (r() < 0.25 + wild * 0.45) { const m = new Z.S.Mesh(K.mats[(r() * 3) | 0], leafMat()); m.position.set(px + (r() - 0.5) * 0.3, py - 0.04, (r() - 0.5) * 0.7); m.rotation.set(0, r() * 6.28, 0); m.scale.set(s, s * 1.2, s); m.receiveShadow = true; m.castShadow = false; m.userData.decor = true; m.userData.cullDist = 70; t.add(m); }
  };

  // ---------------------------------------------------------------- one block of a town
  O.build = function* (c, inf) {
    const w = W(), CH = w.CH, H = CH / 2, ox = c.ox, oz = c.oz; if (!O.on || !w.M.ivy || !(Z.quality.grass > 0)) return;
    const r = Z.rng(w.hash(c.cx, c.cz, (w.theme.seed ^ 0x6f7e21) | 0) | 0), q = Z.quality.grass, lived = inf.camp && !(Z.Camps && Z.Camps.lived && !Z.Camps.lived(c.cx, c.cz)), city = inf.zone === 'bigcity' ? 1 : inf.zone === 'city' ? 0.85 : 0.7;
    const wild = O.wild(ox, oz) * city * (lived ? 0.25 : 1), add = [[], [], [], [], [], []], tuft = [], items = [], K = KIT(), wet = (x, z) => w.waterAt && w.waterAt(x, z) != null, doors = []; // add: three creepers, three weeds
    for (const b of c.buildings) for (const d of b.doors || []) doors.push(d); const atDoor = (x, z, k = 1.7) => doors.some(d => Math.hypot(d.x - x, d.z - z) < k), kerb = 0.075;
    const covered = (x, z) => { const cs = w.colsAt(x, z); if (cs) for (const cl of cs) { if (cl.off) continue; if (cl.t === 'c' ? Math.hypot(x - cl.x, z - cl.z) < cl.r + 0.1 : cl.t === 'obb' ? (() => { const dx = x - cl.x, dz = z - cl.z; return Math.abs(dx * cl.cos - dz * cl.sin) <= cl.hx && Math.abs(dx * cl.sin + dz * cl.cos) <= cl.hz; })() : x > cl.x0 && x < cl.x1 && z > cl.z0 && z < cl.z1) return true; } return false; };
    const inBlock = (x, z) => Math.abs(x - ox) < H && Math.abs(z - oz) < H;
    const put = (list, x, z, s, y = 0) => { if (!inBlock(x, z) || covered(x, z) || wet(x, z)) return false; list.push([x, w.heightAt(x, z) + y, z, s, r() * 6.283]); return true; };
    const bush = (x, z, s, v, y = null) => { const it = { x, y: y == null ? w.heightAt(x, z) - 0.05 : y, z, yaw: r() * 6.283, s, v: v == null ? 16 + ((r() * 5) | 0) : v, tint: Z.Trees.tint(x, z), n: 0 }; if (it.v < 16) it.small = 2.4; /* a sapling: the lighter builds from nearer by */ items.push(it); if (y == null && v == null && s > 0.6) (c.shrubs || (c.shrubs = [])).push(x, z, 0.85 * s); return it; };
    // a drift of green: a creeper or two in the middle, weeds through it, grass thinning out round it
    const drift = (x, z, R, y, k = 1) => {
      for (let i = 0, n = Math.round(R * R * 1.6 * k + r()); i < n; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.6) * R * 0.8; put(add[(r() * 3) | 0], x + Math.cos(a) * d, z + Math.sin(a) * d, 0.6 + r() * 0.7, y - 0.01); }
      for (let i = 0, n = Math.round(R * R * 1.9 * k); i < n; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * R; put(add[3 + ((r() * 3) | 0)], x + Math.cos(a) * d, z + Math.sin(a) * d, 0.55 + r() * 0.75, y - 0.02); }
      for (let i = 0, n = Math.round(R * R * 7 * k * q + 1); i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R * 1.35; put(tuft, x + Math.cos(a) * d, z + Math.sin(a) * d, 0.4 + r() * r() * 1.1, y - 0.01); }
    };

    // the roads: least where cars wore them smooth last, most along the kerbs, in the middle and at blocked ends
    for (const ew of [true, false]) {
      if (!(ew ? inf.roadEW : inf.roadNS)) continue; const A = (a, b) => ew ? [ox + a, oz + b] : [ox + b, oz + a];
      for (const sd of [-1, 1]) for (let a = -H + r() * 2; a < H; a += 1.2 + r() * 3.4 / wild) { const [x, z] = A(a, sd * (3.25 + r() * 0.5)); if (!atDoor(x, z)) drift(x, z, 0.45 + r() * r() * 1.5 * wild, 0.045, 1); }
      for (let i = 0, n = Math.round((5 + r() * 7) * wild); i < n; i++) { const mid = r() < 0.45, [x, z] = A((r() - 0.5) * CH, mid ? (r() - 0.5) * 0.9 : (r() - 0.5) * 6); drift(x, z, 0.35 + r() * r() * 1.7 * wild, 0.045, 0.9); }
      for (const sd of [-1, 1]) for (let a = -H + r() * 3; a < H; a += 2.2 + r() * 5 / wild) { const [x, z] = A(a, sd * (3.9 + r() * 2.3)); if (Math.abs(a) < 4 && inf.roadEW && inf.roadNS) continue; if (!atDoor(x, z, 2)) drift(x, z, 0.3 + r() * 0.7 * wild, kerb, 0.8); }
      // bushes and saplings on the pavements and, where it is wildest, in the road itself
      for (const sd of [-1, 1]) for (let a = -H + 1 + r() * 4; a < H - 1; a += 2.2 + r() * 6 / wild) {
        if (inf.roadEW && inf.roadNS && Math.abs(a) < 6.5) continue; const road = r() < 0.16 * wild, [x, z] = A(a, sd * (road ? 1.2 + r() * 1.6 : 3.7 + r() * 2.1)); if (covered(x, z) || wet(x, z) || atDoor(x, z, 2.6)) continue;
        const k = r(); if (k < 0.68) bush(x, z, 0.35 + r() * 0.75 * wild); else if (k < 0.68 + 0.26 * wild) { bush(x, z, 0.24 + r() * 0.30, 3 + ((r() * 5) | 0)); drift(x, z, 0.8, road ? 0.045 : kerb, 1); }
      }
      yield;
    }
    // along the foot of the walls
    for (const b of c.buildings) {
      if (b.key !== c.key || !b.toW || !b.hw || b.fallen === true) continue;
      const base = b.base, FH = b.FH || 3, tall = b.tower ? Math.min(b.floors || 8, 9) * FH : (b.floors || 1) * FH, flat = b.style !== 'clapboard' && !b.tower;
      for (const [ax, k, L] of [['x', -b.hd, b.hw], ['x', b.hd, b.hw], ['z', -b.hw, b.hd], ['z', b.hw, b.hd]]) for (let u = -L + r() * 2; u < L; u += 1.6 + r() * 4 / wild) {
        const off = 0.35 + r() * 0.45, kk = k + Math.sign(k) * off, [x, z] = ax === 'x' ? b.toW(u, kk) : b.toW(kk, u); if (!inBlock(x, z) || atDoor(x, z, 2.2) || covered(x, z) || wet(x, z)) continue; const y = inf.roadEW && Math.abs(z - oz) < 6.1 || inf.roadNS && Math.abs(x - ox) < 6.1 ? kerb : 0;
        if (r() < 0.4 * wild) { const [bx, bz] = ax === 'x' ? b.toW(u, k + Math.sign(k) * 0.75) : b.toW(k + Math.sign(k) * 0.75, u); if (!covered(bx, bz)) bush(bx, bz, 0.4 + r() * 0.7 * wild); } else drift(x, z, 0.4 + r() * 0.6, y, 0.9);
      }
      yield;
      // up the walls and down from the roof
      if (lived) continue; const m = mk(), G = { mesh: null, at: null, roof: [] }, bw = O.wild(b.toW(0, 0)[0] * 3.1, b.toW(0, 0)[1] * 3.1) * city, holes = b.holes || [];
      for (const [ax, k, L] of [['x', -b.hd, b.hw], ['x', b.hd, b.hw], ['z', -b.hw, b.hd], ['z', b.hw, b.hd]]) {
        if (r() > 0.62 + bw * 0.4) continue; const s = Math.sign(k), kk = k + s * 0.02, p0 = ax === 'x' ? b.toW(-L, kk) : b.toW(kk, -L), p1 = ax === 'x' ? b.toW(L, kk) : b.toW(kk, L), o = ax === 'x' ? b.toW(0, k + s) : b.toW(k + s, 0), i = ax === 'x' ? b.toW(0, k) : b.toW(k, 0), dx = (p1[0] - p0[0]) / (2 * L), dz = (p1[1] - p0[1]) / (2 * L);
        const hs = holes.filter(q => q.ax === ax && q.s === s).map(q => [q.a + L, q.b + L, q.y0, q.y1, q.door]); if (b.tower) for (const d of b.doors || []) { const u = (d.x - p0[0]) * dx + (d.z - p0[1]) * dz; if (Math.abs((d.x - i[0]) * (o[0] - i[0]) + (d.z - i[1]) * (o[1] - i[1])) < 3) hs.push([u - 1.2, u + 1.2, 0, 3.2, true]); }
        O.wall(m, (u, v) => [p0[0] + dx * u - ox, base - 0.15 + v, p0[1] + dz * u - oz], 2 * L, tall + 0.1, o[0] - i[0], o[1] - i[1], r, 0.35 + bw * 0.75, hs, b.tower ? { step: 0.62, big: 1.6, top: 0 } : { top: flat ? r() * bw * 1.5 : 0 }); yield;
      }
      if (flat && b.roofY !== false) { // the roof garden
        const top = base + tall + 0.08, n = Math.round((3 + r() * 6) * bw); for (let i = 0; i < n; i++) { const edge = r() < 0.6, u = (r() - 0.5) * 2 * (b.hw - 0.5), v = (r() - 0.5) * 2 * (b.hd - 0.5), side = r() < 0.5; const lx = edge && side ? Math.sign(u) * (b.hw - 0.55) : u, lz = edge && !side ? Math.sign(v) * (b.hd - 0.55) : v; if ((b.stairs || []).some(q => q.top && Math.hypot(q.top[0] - lx, q.top[1] - lz) < 1.4)) continue; if (b.fallen && lx > b.fallen.x0 - 0.5 && lx < b.fallen.x1 + 0.5 && lz > b.fallen.z0 - 0.5 && lz < b.fallen.z1 + 0.5) continue; const [x, z] = b.toW(lx, lz), tree = r() < 0.18; G.roof.push(bush(x, z, tree ? 0.18 + r() * 0.16 : 0.4 + r() * 0.6, tree ? 3 + ((r() * 5) | 0) : 16 + ((r() * 5) | 0), top)); }
      }
      if (m.i.length) { const g = geo(m), me = new Z.S.Mesh(g, leafMat()); me.castShadow = false; me.receiveShadow = true; me.userData.decor = true; c.group.add(me); G.mesh = me; G.at = new Float32Array(m.at.length); for (let k = 0; k < m.at.length; k += 3) { G.at[k] = m.at[k] + ox; G.at[k + 1] = m.at[k + 1]; G.at[k + 2] = m.at[k + 2] + oz; } } if (G.mesh || G.roof.length) live.set(b, G);
      yield;
    }
    // what lies on the ground goes out as a handful of instanced batches
    const o = new Z.S.Object3D(), inst = (g, mt, list, sy, far = 74) => { if (!list.length) return; const im = new Z.S.InstancedMesh(g, mt, list.length); list.forEach(([x, y, z, s, a], k) => { o.position.set(x - ox, y, z - oz); o.rotation.set(0, a, 0); o.scale.set(s, s * sy, s); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); im.count = list.length; im.receiveShadow = true; im.castShadow = false; im.userData.decor = true; im.userData.cullDist = far; c.group.add(im); c.dispose.push(im); };
    for (let k = 0; k < 3; k++) inst(K.mats[k], leafMat(), add[k], 1); for (let k = 0; k < 3; k++) inst(K.herbs[k], leafMat(), add[3 + k], 1); inst(thin(), w.grassMat, tuft, 0.95, 62);
    if (Z.Trees && Z.Trees.on) for (const it of items) (c.trees || (c.trees = [])).push(Z.Trees.addItem(it));
    c.overgrown = { creepers: add[0].length + add[1].length + add[2].length, weeds: add[3].length + add[4].length + add[5].length, grass: tuft.length, bushes: items.length, walls: c.buildings.filter(b => live.has(b)).length };
  };
})();
