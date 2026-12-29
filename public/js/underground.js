// Round 11h (world generator 12): underground. The land is a height map, which can't have anything under it, so this
// file adds the missing half: "caves", boxes of open air below the ground. A cave is closed (a room with ground on top)
// or open (a stairwell or shaft you can look down into); the ground's mesh is cut where a cave is open. World queries
// ask here first: Z.Under.at(x, z, y) says which cave a pair of feet is in, and the walkable ground there is the cave's
// floor instead of the land above. Each structure (a cellar, a station, a tunnel) also has a little graph of points,
// which zombies and people follow up and down the stairs.
// Built here: the pieces (rooms, stairs), subway lines with stations and tunnels under downtown, and prepper bunkers.
// Basements are built by buildings.js with the same pieces.
(() => {
  const Z = window.Z, { clamp, lerp } = Z;
  const U = (Z.Under = {});
  const W = () => Z.World;
  const GRID = 4, grid = new Map(), key = (i, j) => i * 100003 + j;
  U.count = 0;

  // ---------------------------------------------------------------- caves
  // {x0, x1, z0, z1, y0 (floor), y1 (ceiling), open, sys}
  U.add = (c, cave) => {
    cave._k = [];
    for (let i = Math.floor(cave.x0 / GRID); i <= Math.floor(cave.x1 / GRID); i++) for (let j = Math.floor(cave.z0 / GRID); j <= Math.floor(cave.z1 / GRID); j++) {
      const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(cave); cave._k.push(k);
    }
    (c.caves || (c.caves = [])).push(cave); U.count++;
    return cave;
  };
  U.unloadChunk = (c) => {
    for (const cave of c.caves || []) { for (const k of cave._k) { const a = grid.get(k); if (!a) continue; const i = a.indexOf(cave); if (i >= 0) a.splice(i, 1); if (!a.length) grid.delete(k); } U.count--; }
    c.caves = null;
  };
  U.reset = () => { grid.clear(); U.count = 0; U.K = 0; seen.clear(); };
  // the cave someone whose feet are at (x, y, z) stands in, or null when they are on top of the land
  U.at = (x, z, y) => {
    if (!U.count || y === undefined) return null;
    const a = grid.get(key(Math.floor(x / GRID), Math.floor(z / GRID))); if (!a) return null;
    let best = null, bd = 1e9;
    for (const c of a) {
      if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue;
      if (!c.open && y > c.y1 - 0.4) continue;       // on the ground above it
      const d = y < c.y0 - 0.7 ? 50 + c.y0 - y : c.hole ? -0.5 : c.open ? 0.5 : 0; // below its floor: another cave under this one fits better
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };
  // is this point open air inside a cave (for bullets and sight lines)
  U.air = (x, y, z) => {
    const a = grid.get(key(Math.floor(x / GRID), Math.floor(z / GRID))); if (!a) return false;
    for (const c of a) if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1 && y >= c.y0 - 0.02 && (c.open || y <= c.y1)) return true;
    return false;
  };
  U.anyNear = (x, z) => U.count > 0 && !!grid.get(key(Math.floor(x / GRID), Math.floor(z / GRID)));

  // ---------------------------------------------------------------- cutting the ground's mesh
  // Triangles that cross a hole are clipped against its four sides and the outside parts kept, so the edge is exact.
  U.cut = (geo, rects, ox, oz) => {
    if (!rects || !rects.length) return;
    const src = geo.userData.fullIndex || (geo.userData.fullIndex = (geo.index.array || geo.index).slice());
    const base = geo.userData.baseCount || (geo.userData.baseCount = geo.attributes.position.count);
    const N = { position: 3, normal: 3, uv: 2, color: 3 }, arr = {}, names = Object.keys(N).filter(n => geo.attributes[n]);
    for (const n of names) arr[n] = Array.from(geo.attributes[n].array.slice(0, base * N[n]));
    const idx = [], P = arr.position;
    let count = base;
    const mix = (a, b, t) => { for (const n of names) { const s = N[n], A = arr[n]; for (let k = 0; k < s; k++) A.push(A[a * s + k] + (A[b * s + k] - A[a * s + k]) * t); } return count++; };
    // split a convex polygon by the line axis = v; returns [below, above]
    const split = (poly, ax, v) => {
      const lo = [], hi = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], da = P[a * 3 + ax] - v, db = P[b * 3 + ax] - v;
        if (da <= 0) lo.push(a); if (da >= 0) hi.push(a);
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const m = mix(a, b, da / (da - db)); lo.push(m); hi.push(m); }
      }
      return [lo.length > 2 ? lo : null, hi.length > 2 ? hi : null];
    };
    const R = rects.map(r => [r[0] - ox, r[1] - ox, r[2] - oz, r[3] - oz]);
    for (let i = 0; i < src.length; i += 3) {
      let polys = [[src[i], src[i + 1], src[i + 2]]];
      for (const r of R) {
        const next = [];
        for (const p of polys) {
          let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
          for (const v of p) { const x = P[v * 3], z = P[v * 3 + 2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
          if (x1 <= r[0] || x0 >= r[1] || z1 <= r[2] || z0 >= r[3]) { next.push(p); continue; }
          let q = p, s;
          s = split(q, 0, r[0]); if (s[0]) next.push(s[0]); q = s[1]; if (!q) continue;
          s = split(q, 0, r[1]); if (s[1]) next.push(s[1]); q = s[0]; if (!q) continue;
          s = split(q, 2, r[2]); if (s[0]) next.push(s[0]); q = s[1]; if (!q) continue;
          s = split(q, 2, r[3]); if (s[1]) next.push(s[1]);
        }
        polys = next;
      }
      for (const p of polys) for (let k = 1; k + 1 < p.length; k++) idx.push(p[0], p[k], p[k + 1]);
    }
    for (const n of names) geo.setAttribute(n, new Z.S.BufferAttribute(new Float32Array(arr[n]), N[n]));
    geo.setIndex(idx);
  };

  // ---------------------------------------------------------------- the pieces: a kit for building below ground
  // All in world coordinates; everything drawn goes into one group per structure, shown only when you are near it.
  U.kit = (c, name) => {
    const Wd = W(), M = Wd.M, g = new Z.S.Group(), sys = { name, nodes: [], links: [], ent: [], c };
    const K = { g, sys, M, c };
    K.box = (x0, x1, y0, y1, z0, z1, mat, uv = 0.5) => { const m = new Z.S.Mesh(Wd.boxGeo(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), uv), mat); m.position.set((x0 + x1) / 2 - c.ox, (y0 + y1) / 2, (z0 + z1) / 2 - c.oz); g.add(m); return m; };
    K.mesh = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x - c.ox, y, z - c.oz); m.rotation.set(rx, ry, rz); g.add(m); return m; };
    K.col = (x0, x1, y0, y1, z0, z1, mat = 'stone') => c.addCol({ t: 'b', x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, mat });
    K.solid = (x0, x1, y0, y1, z0, z1, mat, cm = 'stone', uv) => { K.col(x0, x1, y0, y1, z0, z1, cm); return K.box(x0, x1, y0, y1, z0, z1, mat, uv); };
    K.floor = (x0, x1, z0, z1, y, mat = 'stone') => c.addCol({ t: 'f', x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y, mat });
    K.cave = (x0, x1, z0, z1, y0, y1, open, hole) => U.add(c, { hole: !!hole, // hole: a stairwell between two levels down there
      x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, open: !!open, sys });
    K.node = (x, y, z, ent) => { sys.nodes.push([x, y, z]); const i = sys.nodes.length - 1; if (ent) sys.ent.push(i); return i; };
    K.link = (...ids) => { for (let i = 1; i < ids.length; i++) sys.links.push([ids[i - 1], ids[i]]); };
    K.loot = (x, y, z, tier = 1) => c.loot.push({ x, y, z, tier });
    K.light = (x, y, z, o = {}) => { if (o.rod) for (const q of [-0.28, 0.28]) K.box(x + q - 0.012, x + q + 0.012, y, y + o.rod, z - 0.012, z + 0.012, M.iron); K.box(x - 0.35, x + 0.35, y - 0.03, y + 0.03, z - 0.08, z + 0.08, o.off ? M.lampOff : M.lampGlass); if (!o.off) c.emitters.push({ x, y: y - 0.25, z, color: new Z.M.Color(o.color || 0xffd9a0), i: o.i || 1.7, d: o.d || 11, flick: o.flick != null ? o.flick : 0.1, dead: !!o.dead, always: true }); };
    K.spot = (x, y, z, n = 1) => (c.underSpots || (c.underSpots = [])).push({ x, y, z, n });
    // a wall along x (at z = k) or z (at x = k), t thick, from p0 to p1, yF to yC, with openings [{a, b, y0, y1}]
    K.wall = (axis, k, t, p0, p1, yF, yC, mat, ops = [], cm = 'stone') => {
      const put = (a, b, y0, y1) => { if (b - a < 0.02 || y1 - y0 < 0.02) return; if (axis === 'x') K.solid(a, b, y0, y1, k - t / 2, k + t / 2, mat, cm); else K.solid(k - t / 2, k + t / 2, y0, y1, a, b, mat, cm); };
      let cur = p0;
      for (const o of ops.slice().sort((p, q) => p.a - q.a)) { put(cur, o.a, yF, yC); const lo = o.y0 != null ? o.y0 : yF, hi = o.y1 != null ? o.y1 : yF + 2.2; put(o.a, o.b, yF, lo); put(o.a, o.b, hi, yC); cur = o.b; }
      put(cur, p1, yF, yC);
    };
    // a closed room: floor, ceiling, walls (outside the given box) with openings per side {xm, xp, zm, zp}
    K.room = (x0, x1, z0, z1, yF, yC, m, ops = {}, o = {}) => {
      const t = 0.3, wm = m.wall || M.concrete;
      if (!o.noCave) K.cave(x0, x1, z0, z1, yF, yC, false);
      K.box(x0, x1, yF - 0.2, yF, z0, z1, m.floor || M.concrete, m.uvF || 0.4); K.floor(x0, x1, z0, z1, yF);
      if (!o.noCeil) K.box(x0 - t, x1 + t, yC, yC + 0.25, z0 - t, z1 + t, m.ceil || M.concrete, 0.3).castShadow = true;
      if (ops.zm !== null) K.wall('x', z0 - t / 2, t, x0 - t, x1 + t, yF - 0.2, yC, wm, ops.zm || []);
      if (ops.zp !== null) K.wall('x', z1 + t / 2, t, x0 - t, x1 + t, yF - 0.2, yC, wm, ops.zp || []);
      if (ops.xm !== null) K.wall('z', x0 - t / 2, t, z0, z1, yF - 0.2, yC, wm, ops.xm || []);
      if (ops.xp !== null) K.wall('z', x1 + t / 2, t, z0, z1, yF - 0.2, yC, wm, ops.xp || []);
    };
    // stairs from (a, yTop) down to (b, yBot) along `axis` ('x' or 'z'), centred on k across it, w wide. Filled in
    // underneath, a ramp to walk on, blocks low down so nobody walks into the side of them.
    K.stairs = (axis, k, w, a, b, yTop, yBot, mat, o = {}) => {
      const H = yTop - yBot, n = Math.max(3, Math.round(H / 0.18)), L = b - a, foot = o.foot != null ? o.foot : yBot;
      for (let i = 0; i < n; i++) {
        const p0 = a + L * i / n, p1 = a + L * (i + 1) / n, top = yTop - H * (i + 1) / (n + 1);
        const y0 = o.hollow ? top - 0.12 : foot - 0.05;
        if (axis === 'x') K.box(p0, p1, y0, top, k - w / 2, k + w / 2, mat, 0.6); else K.box(k - w / 2, k + w / 2, y0, top, p0, p1, mat, 0.6);
        const e0 = p0, e1 = p0 + Math.sign(L) * 0.06; // a worn metal nosing
        if (axis === 'x') K.box(e0, e1, top, top + 0.012, k - w / 2, k + w / 2, M.steel); else K.box(k - w / 2, k + w / 2, top, top + 0.012, e0, e1, M.steel);
      }
      const lo = Math.min(a, b), hi = Math.max(a, b), dir = b > a ? -1 : 1; // the ramp rises toward a
      c.addCol(axis === 'x' ? { t: 'r', x0: lo, x1: hi, z0: k - w / 2, z1: k + w / 2, axis: 'x', dir, ya: yBot, yb: yTop, mat: 'stone' } : { t: 'r', x0: k - w / 2, x1: k + w / 2, z0: lo, z1: hi, axis: 'z', dir, ya: yBot, yb: yTop, mat: 'stone' });
      if (!o.hollow && !o.walled) for (let i = 0; i < 4; i++) { // blocks under the high part, seen from beside it at the bottom
        const p0 = a + L * i / 5, p1 = a + L * (i + 1) / 5, top = yTop - H * (i + 1) / 5 - 0.45; if (top < yBot + 0.4) break;
        if (axis === 'x') K.col(p0, p1, yBot, top, k - w / 2, k + w / 2); else K.col(k - w / 2, k + w / 2, yBot, top, p0, p1);
      }
    };
    K.rail = (x0, z0, x1, z1, y, h = 1.0, mat) => { // a handrail with posts, blocking
      const m = mat || M.steel, L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.4)), al = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      for (const yy of [h, h * 0.55]) K.box(Math.min(x0, x1) - (al ? 0 : 0.025), Math.max(x0, x1) + (al ? 0 : 0.025), y + yy - 0.025, y + yy + 0.025, Math.min(z0, z1) - (al ? 0.025 : 0), Math.max(z0, z1) + (al ? 0.025 : 0), m);
      for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); K.box(x - 0.025, x + 0.025, y, y + h, z - 0.025, z + 0.025, m); }
      K.col(Math.min(x0, x1) - 0.05, Math.max(x0, x1) + 0.05, y - 0.05, y + h, Math.min(z0, z1) - 0.05, Math.max(z0, z1) + 0.05, 'metal');
    };
    // finish: merge what was drawn, hang it on the chunk, work out the ways through
    K.done = (o = {}) => {
      g.traverse(q => { if (q.isMesh) { q.castShadow = q.castShadow !== false; q.receiveShadow = true; } });
      Wd.mergeGroupByMat(g); g.userData.under = true;
      const b = o.near || null; g.userData.near = b;
      c.group.add(g); (c.underGroups || (c.underGroups = [])).push(g); (c.keep || []).push(g);
      routes(sys); (c.underSys || (c.underSys = [])).push(sys);
      return sys;
    };
    return K;
  };

  // painted signs: the station's name, posters. Each is painted once and shared.
  const paints = new Map(), NAMES = ['HALDEN ST', 'QUARRY AVE', 'ASH & 9TH', 'KESTREL SQ', 'FOUNDRY RD', 'TANNER ST', 'OLD MILL', 'HARROW ST', 'COBBLE PT', 'SEXTON RD', 'CANAL GATE', 'BRICKYARD'];
  const POSTERS = [['STAY HOME', 'STAY ALIVE', '#7a1f16', '#f0e2c4'], ['REPORT', 'THE SICK', '#e4d9b8', '#14344a'], ['EVACUATION', 'THIS WAY', '#1f5a3c', '#f2efe2'], ['WASH. COVER.', 'KEEP AWAY.', '#d8a02c', '#1b1710'], ['LAST TRAIN', '9:40 PM', '#20242c', '#e8e4d8']];
  function painted(key, w, h, draw) {
    let m = paints.get(key); if (m) return m;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), r = Z.rng(key.length * 7919 + key.charCodeAt(1) * 31);
    draw(g, w, h);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.4 ? '60,36,16' : '0,0,0'},${(r() * 0.22).toFixed(3)})`; g.fillRect(r() * w, r() * h, 2 + r() * w * 0.05, 2 + r() * h * 0.07); }
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); paints.set(key, m); return m;
  }
  const nameSign = (text) => painted('n' + text, 1024, 160, (g, w, h) => { g.fillStyle = '#0d1a26'; g.fillRect(0, 0, w, h); g.fillStyle = '#e9e6da'; g.fillRect(0, 10, w, 6); g.font = `bold ${h * 0.62}px "Barlow Condensed", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h * 0.56); });
  const poster = (k) => { const [a, b, bg, fg] = POSTERS[k % POSTERS.length]; return painted('p' + a, 512, 256, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${h * 0.27}px "Barlow Condensed", Arial, sans-serif`; g.fillText(a, w / 2, h * 0.36); g.fillText(b, w / 2, h * 0.68); }); };

  // ---------------------------------------------------------------- finding a way
  function routes(s) {
    const n = s.nodes.length, D = Array.from({ length: n }, () => new Float32Array(n).fill(1e9));
    for (let i = 0; i < n; i++) D[i][i] = 0;
    for (const [a, b] of s.links) { const p = s.nodes[a], q = s.nodes[b], d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); D[a][b] = D[b][a] = Math.min(D[a][b], d); }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) D[i][j] = D[i][k] + D[k][j];
    s.D = D;
  }
  // can someone walk straight from a to b (nothing solid in the way, and not a drop to another level)
  U.clear = (x0, y0, z0, x1, y1, z1) => {
    const Wd = W(), L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 0.4)); let y = y0;
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = lerp(x0, x1, t), z = lerp(z0, z1, t);
      if (i < n && Wd.blocked(x, z, 0.24, y + 0.05, 1.5)) return false;
      const g = Wd.groundAt(x, z, y + 0.1); if (g < y - 1.0) return false; y = g;
    }
    return Math.abs(y - y1) < 0.7; // the track bed is a metre below the platform: that is not one floor
  };
  const near = (s, x, y, z, only) => { let b = -1, bd = 1e9; for (const i of only || s.nodes.keys()) { const p = s.nodes[i], d = Math.hypot(p[0] - x, p[2] - z) + Math.abs(p[1] - y) * 2.5; if (d < bd) { bd = d; b = i; } } return b; };
  // which way someone at `pos` should go to reach `to`, when either is underground. Returns false when both are on top
  // (use the ordinary paths). memo: a small object kept by the walker. out: a vector for the direction.
  // towers (highrise.js, round 11i) have a way through of their own, found the same way
  const where = (p) => (U.count && U.at(p.x, p.z, p.y)) || (Z.High && Z.High.count && Z.High.at(p.x, p.z, p.y)) || null;
  U.any = () => U.count > 0 || !!(Z.High && Z.High.count);
  // distances from every spot to one goal: worked out whole for small structures, a goal at a time for a tower
  function row(s, goal) {
    if (s.D) return s.D[goal];
    let R = s.R.get(goal); if (R) return R;
    if (!s.adj) { s.adj = s.nodes.map(() => []); for (const [p, q] of s.links) { const a = s.nodes[p], b = s.nodes[q], d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); s.adj[p].push([q, d]); s.adj[q].push([p, d]); } }
    R = new Float32Array(s.nodes.length).fill(1e9); R[goal] = 0; let open = [goal];
    while (open.length) { const next = []; for (const i of open) for (const [j, d] of s.adj[i]) if (R[i] + d < R[j] - 1e-4) { R[j] = R[i] + d; next.push(j); } open = next; }
    if (s.R.size > 40) s.R.clear(); s.R.set(goal, R); return R;
  }
  U.steer = (pos, to, memo, out, dt) => {
    if (!U.any()) return false;
    const a = where(pos), b = where(to);
    if (!a && !b) { memo.i = -1; return false; }
    memo.t = (memo.t || 0) - dt;
    if (memo.t <= 0 || memo.i == null || memo.i < 0) {
      memo.t = 0.35 + (memo.j = ((memo.j || 0) + 0.137) % 0.2);
      memo.direct = false; memo.i = -1;
      if (a && b && Math.abs(pos.y - to.y) < 1.2 && U.clear(pos.x, pos.y, pos.z, to.x, to.y, to.z)) { memo.direct = true; memo.a = -1; }
      else {
        const s = a ? a.sys : b.sys;
        // where to in this structure: the spot nearest the target, or the way in or out nearest it
        const goal = a && b && a.sys !== b.sys ? near(s, to.x, to.y, to.z) : b && b.sys === s ? near(s, to.x, to.y, to.z) : s.ent.length ? near(s, to.x, to.y, to.z, s.ent) : -1;
        if (goal < 0) return false;
        const Dg = row(s, goal);
        // already on the way from one spot to the next: keep to it (stairs and doorways are walked end to end, never half and back)
        const reached = i => { const p = s.nodes[i]; return Math.hypot(p[0] - pos.x, p[2] - pos.z) < 0.6 && Math.abs(p[1] - pos.y) < 1.4; };
        if (memo.s !== s) memo.a = -1;
        if (memo.a >= 0) {
          if (Dg[memo.b] > Dg[memo.a] + 0.01) { const q = memo.a; memo.a = memo.b; memo.b = q; memo.best = 1e9; }
          const p = s.nodes[memo.a], q = s.nodes[memo.b], ux = q[0] - p[0], uz = q[2] - p[2], L2 = ux * ux + uz * uz || 1;
          const k = clamp(((pos.x - p[0]) * ux + (pos.z - p[2]) * uz) / L2, 0, 1), off = Math.hypot(p[0] + ux * k - pos.x, p[2] + uz * k - pos.z), left = Math.hypot(q[0] - pos.x, q[2] - pos.z);
          if (left < memo.best - 0.15) { memo.best = left; memo.stall = 0; } else memo.stall += 1;
          if (off > 1.5 || memo.stall > 8 || pos.y < Math.min(p[1], q[1]) - 1.2 || pos.y > Math.max(p[1], q[1]) + 1.2) memo.a = -1;
        }
        const onTo = i => { if (i === goal) { memo.a = -1; if (a && b) memo.direct = true; memo.i = i; return; } memo.a = i; memo.i = memo.b = step(s, i, goal); memo.best = 1e9; memo.stall = 0; };
        if (memo.a >= 0) { memo.i = memo.b; if (reached(memo.b)) onTo(memo.b); } else
        if (!a) { // still on top: make for the way in (the ordinary path brings it close, see entrance())
          const e = near(s, pos.x, pos.y, pos.z, s.ent), p = s.nodes[e];
          if (e < 0 || Math.hypot(p[0] - pos.x, p[2] - pos.z) > 6 || !U.clear(pos.x, pos.y, pos.z, p[0], p[1], p[2])) return false;
          if (reached(e)) onTo(e); else memo.i = e;
        } else {
          let bi = -1, bd = 1e9;
          for (let i = 0; i < s.nodes.length; i++) {
            const p = s.nodes[i], d = Math.hypot(p[0] - pos.x, p[2] - pos.z), dy = Math.abs(p[1] - pos.y);
            if (d > 26) continue;
            const c = d + Dg[i] + dy * 1.5; if (c >= bd || !U.clear(pos.x, pos.y, pos.z, p[0], p[1], p[2])) continue;
            bd = c; bi = i;
          }
          memo.i = bi < 0 ? near(s, pos.x, pos.y, pos.z) : bi;
          if (reached(memo.i)) onTo(memo.i);
        }
        memo.s = s;
      }
    }
    if (memo.direct) out.set(to.x - pos.x, 0, to.z - pos.z);
    else { const p = memo.s && memo.s.nodes[memo.i]; if (!p) return false; out.set(p[0] - pos.x, 0, p[2] - pos.z); if (out.lengthSq() < 0.16) { memo.t = 0; } }
    if (out.lengthSq() > 1e-5) out.normalize();
    return true;
  };
  function step(s, from, goal) { let b = goal, bd = 1e9; for (const [p, q] of s.links) { const o = p === from ? q : q === from ? p : -1; if (o < 0) continue; const u = s.nodes[from], w = s.nodes[o], d = Math.hypot(u[0] - w[0], u[1] - w[1], u[2] - w[2]) + row(s, goal)[o]; if (d < bd) { bd = d; b = o; } } return b; }
  // the way in on top of the land nearest someone underground (the ordinary path field aims here)
  U.entrance = (pos) => {
    const a = U.count ? U.at(pos.x, pos.z, pos.y) : null;
    if (!a) { // up in a tower: the street door
      const t = Z.High && Z.High.count ? Z.High.at(pos.x, pos.z, pos.y) : null; if (!t || pos.y < t.base + 1.5) return null;
      return t.sys.nodes[t.sys.ent[0]];
    }
    let best = null, bd = 1e9;
    const Wd = W();
    for (const c of Wd.chunks.values()) for (const s of c.underSys || []) for (const i of s.ent) { const p = s.nodes[i], d = Math.hypot(p[0] - pos.x, p[2] - pos.z) + (s === a.sys ? 0 : 30); if (d < bd) { bd = d; best = p; } }
    return best;
  };

  // ---------------------------------------------------------------- each frame
  // How dark it gets (U.K, 0 on top to 1 deep down), which structures are drawn, and who is lurking down there
  const seen = new Set();
  U.K = 0;
  U.update = (dt, cam, P, G) => {
    const Wd = W();
    let deep = 0;
    if (U.count && U.at(cam.x, cam.z, cam.y - 1)) deep = clamp((Wd.heightAt(cam.x, cam.z) - cam.y + 0.4) / 2.2, 0, 1);
    U.K = Z.damp(U.K || 0, deep, 5, dt);
    U.inside = !!U.count && !!U.at(P.pos.x, P.pos.z, P.pos.y) && P.pos.y < Wd.heightAt(P.pos.x, P.pos.z) - 1.2;
    U.vt = (U.vt || 0) - dt; if (U.vt > 0) return; U.vt = 0.25;
    for (const c of Wd.chunks.values()) {
      if (c.underGroups) for (const g of c.underGroups) {
        const b = g.userData.near; let on = deep > 0;
        if (!on) { on = !b; for (const e of b || []) if (Math.hypot(e[0] - cam.x, e[1] - cam.z) < (e[2] || 26)) on = true; }
        g.visible = on;
      }
      if (c.underSpots && !seen.has(c.key) && G && G.run && P && !P.dead) {
        const close = c.underSpots.some(s => Math.hypot(s.x - P.pos.x, s.z - P.pos.z) < 30);
        const how = U.inside || (c.underSys || []).some(s => s.ent.some(i => Math.hypot(s.nodes[i][0] - P.pos.x, s.nodes[i][2] - P.pos.z) < 9));
        if (close && how) { seen.add(c.key); U.wake(c, P, G); }
      }
    }
  };
  // the dead that shuffle about below: they are there when you come down, a few to a cellar, more in the subway
  U.wake = (c, P, G) => {
    const ZM = Z.Zombies, room = Math.max(0, 34 - ZM.list.length); let n = 0;
    const calm = G.run && G.GRACE && G.run.t < G.GRACE;
    for (const s of c.underSpots) {
      if (n >= room || calm) break;
      if (Math.hypot(s.x - P.pos.x, s.z - P.pos.z) < 5 && Math.abs(s.y - P.pos.y) < 2) continue;
      for (let k = 0; k < s.n && n < room; k++) {
        const t = Math.random(), type = t < 0.62 ? 'walker' : t < 0.8 ? 'runner' : t < 0.92 ? 'crawler' : 'stalker';
        const zb = ZM.spawn(type, s.x + (Math.random() - 0.5) * 1.2, s.z + (Math.random() - 0.5) * 1.2, { wander: true, y: s.y }); if (zb) { zb.under = true; n++; }
      }
    }
  };

  // ================================================================ the subway
  // Lines run north to south under every third street that crosses downtown, and on through the city round it. Every
  // other downtown block on a line has a station: street stairs in a small plaza, a ticket hall with a booth and
  // turnstiles, and an island platform between two tracks. Between stations you can walk the tunnels.
  const TH = 4.9, HWID = 6.8; // tunnel height, half width
  U.plan = (inf) => {
    const Wd = W(), th = Wd.theme; if (Wd.gen < 12 || !th || !th.hasCity) return null;
    if (inf.zone !== 'bigcity' && inf.zone !== 'city') return null;
    const m = (a, n) => ((a % n) + n) % n;
    if (m(inf.cx - th.townAt[0], 3) !== 0) return null;
    const x = inf.cx * Wd.CH, z = inf.cz * Wd.CH;
    for (const dz of [-20, 0, 20]) { const rv = Wd.riverInfo(x, z + dz); if (rv.dist < rv.hw + 22) return null; } // never under the river
    if (Math.hypot(inf.cx, inf.cz) < 1.5) return null;
    return inf.zone === 'bigcity' && (m(inf.cz - th.townAt[1], 2) === 0 || (Wd.hash(inf.cx, inf.cz, 0x5b7) & 3) === 0) ? 'station' : 'tunnel';
  };
  const bedAt = (x, z) => W().flatH(x, z) - 9.9; // the track bed at a block's edge

  // a subway car, side doors open onto a platform (or shut, in a tunnel). x, z centre; y: its floor. Runs along z.
  function subwayCar(K, x, z, yF, side, open, r) {
    const M = K.M, L = 13.6, w = 2.7, h = 2.35, skin = M.steel, z0 = z - L / 2, z1 = z + L / 2, band = M.cars[(r() * 4) | 0];
    K.box(x - w / 2, x + w / 2, yF - 0.18, yF, z0, z1, M.rubber); K.box(x - w / 2 + 0.2, x + w / 2 - 0.2, yF - 0.95, yF - 0.18, z0 + 0.8, z1 - 0.8, M.iron);
    K.box(x - w / 2, x + w / 2, yF + h, yF + h + 0.14, z0, z1, skin); K.floor(x - w / 2, x + w / 2, z0, z1, yF, 'metal');
    const doors = [-4.4, 0, 4.4];
    for (const s of [-1, 1]) {
      const sx = x + s * (w / 2 - 0.05), isOpen = open && s === side, parts = [];
      let cur = z0; for (const d of doors) { parts.push([cur, z + d - 0.7]); cur = z + d + 0.7; } parts.push([cur, z1]);
      for (const [a, b] of parts) {
        K.solid(sx - 0.05, sx + 0.05, yF - 0.05, yF + 0.95, a, b, skin, 'metal'); K.box(sx - 0.055, sx + 0.055, yF + 0.7, yF + 0.88, a, b, band);
        K.box(sx - 0.02, sx + 0.02, yF + 0.95, yF + 1.8, a + 0.15, b - 0.15, M.glass); K.col(sx - 0.04, sx + 0.04, yF + 0.95, yF + 1.8, a, b, 'glass');
        K.box(sx - 0.05, sx + 0.05, yF + 1.8, yF + h, a, b, skin);
      }
      for (const d of doors) {
        K.box(sx - 0.05, sx + 0.05, yF + 2.05, yF + h, z + d - 0.7, z + d + 0.7, skin);
        const gap = isOpen ? (r() < 0.8 ? 0.62 : 0.3) : 0; // leaves pushed back, or jammed part way
        for (const q of [-1, 1]) K.solid(sx - 0.03, sx + 0.03, yF, yF + 2.05, z + d + q * (0.35 + gap) - 0.35, z + d + q * (0.35 + gap) + 0.35, M.steel, 'metal');
      }
    }
    for (const e of [z0, z1]) { K.solid(x - w / 2, x + w / 2, yF - 0.05, yF + h, e - 0.05, e + 0.05, skin, 'metal'); K.box(x - 0.8, x + 0.8, yF + 1.1, yF + 1.9, e - 0.06, e + 0.06, M.glass); }
    for (const e of [-0.85, 0.85]) K.box(x + e - 0.1, x + e + 0.1, yF + 0.35, yF + 0.5, z0 - 0.08, z0 - 0.04, M.lampOff);
    for (const s of [-1, 1]) for (const d of [-2.2, 2.2]) { // benches between the doors, a pole by each door
      K.solid(x + s * 1.02 - 0.22, x + s * 1.02 + 0.22, yF, yF + 0.45, z + d - 1.3, z + d + 1.3, M.cars[1], 'metal'); K.box(x + s * 1.2 - 0.04, x + s * 1.2 + 0.04, yF + 0.45, yF + 0.9, z + d - 1.3, z + d + 1.3, M.cars[1]);
    }
    for (const d of [-3.4, -1, 1, 3.4]) K.mesh(Z.Geo.cylinder(0.02, 0.02, h, 6), M.steel, x + (d > 0 ? 0.45 : -0.45), yF + h / 2, z + d);
    for (const wz of [-4.6, -3.0, 3.0, 4.6]) for (const s of [-1, 1]) K.mesh(Z.Geo.cylinder(0.42, 0.42, 0.12, 14), M.iron, x + s * 0.72, yF - 0.72, z + wz, 0, 0, Math.PI / 2);
    if (open) K.light(x, yF + h - 0.05, z + (r() - 0.5) * 6, { i: 0.9, d: 7, flick: 0.5, dead: r() < 0.6, color: 0xdfe8ff });
  }
  // sleepers and rails along z over [z0, z1], the bed rising from y0 to y1
  function track(K, x, z0, z1, y0, y1) {
    const M = K.M, L = z1 - z0, a = Math.atan2(y1 - y0, L), len = Math.hypot(L, y1 - y0), ym = (y0 + y1) / 2, zm = (z0 + z1) / 2;
    for (const s of [-0.72, 0.72]) K.mesh(W().boxGeo(0.07, 0.14, len, 1), M.steel, x + s, ym + 0.2, zm, -a, 0, 0);
    K.mesh(W().boxGeo(0.1, 0.12, len, 1), M.rust, x + 1.15, ym + 0.24, zm, -a, 0, 0); // the third rail, long dead
    for (let z = z0 + 0.4; z < z1; z += 0.8) K.box(x - 1.2, x + 1.2, lerp(y0, y1, (z - z0) / L), lerp(y0, y1, (z - z0) / L) + 0.13, z - 0.11, z + 0.11, M.pole);
  }
  function rubble(K, x, z, y, r, n, spread) {
    for (let i = 0; i < n; i++) { const s = 0.3 + r() * 0.7, m = W().makeRubble(r, s, null, (q) => q < 0.6 ? K.M.concrete : K.M.brick); const px = x + (r() - 0.5) * spread, pz = z + (r() - 0.5) * 1.6; m.position.set(px - K.c.ox, y - 0.1 + r() * 0.5, pz - K.c.oz); K.g.add(m); }
  }

  U.subway = function* (c, inf) {
    const Wd = W(), kind = U.plan(inf); if (!kind) return;
    const r = Z.rng((Wd.hash(c.cx, c.cz, 0x5ab) ^ (Wd.theme.seed | 0)) | 0), M = Wd.M, ox = c.ox, oz = c.oz, K = U.kit(c, 'subway'), H = Wd.CH / 2;
    const nb = (d) => !!U.plan(Wd.chunkInfo(c.cx, c.cz + d)), nN = nb(-1), nS = nb(1);
    const b0 = bedAt(ox, oz - H), b1 = bedAt(ox, oz + H);
    const X0 = ox - HWID, X1 = ox + HWID, T1 = ox - 4.6, T2 = ox + 4.6;
    // one stretch of tunnel shell from za to zb, the bed going from ya to yb
    const shell = (za, zb, ya, yb, gaps = {}) => {
      const lo = Math.min(ya, yb), hi = Math.max(ya, yb), L = zb - za, a = Math.atan2(yb - ya, L), len = Math.hypot(L, yb - ya) + 0.05, ym = (ya + yb) / 2, zm = (za + zb) / 2;
      K.cave(X0, X1, za, zb, lo, hi + TH, false);
      K.mesh(Wd.boxGeo(2 * HWID, 0.2, len, 0.35), M.gravel, ox, ym - 0.1, zm, -a, 0, 0);
      K.mesh(Wd.boxGeo(2 * HWID + 0.6, 0.35, len, 0.25), M.concrete, ox, ym + TH + 0.17, zm, -a, 0, 0);
      if (hi - lo > 0.01) c.addCol({ t: 'r', x0: X0, x1: X1, z0: za, z1: zb, axis: 'z', dir: yb > ya ? 1 : -1, ya: lo, yb: hi, mat: 'stone' });
      c.addCol({ t: 'f', x0: X0, x1: X1, z0: za, z1: zb, y: hi + TH + 0.25, mat: 'stone' });
      for (const s of [-1, 1]) {
        const x = s < 0 ? X0 - 0.15 : X1 + 0.15, g = gaps[s];
        for (const [p, q] of g ? [[za, g[0]], [g[1], zb]] : [[za, zb]]) K.solid(x - 0.15, x + 0.15, lo - 0.3, hi + TH + 0.2, p, q, M.concrete);
        if (g) K.solid(x - 0.15, x + 0.15, lerp(ya, yb, (g[0] - za) / L) + 2.3, hi + TH + 0.2, g[0], g[1], M.concrete);
        for (const yy of [2.6, 2.85, 3.1]) K.mesh(Z.Geo.cylinder(0.05, 0.05, len, 6), M.rubber, x - s * 0.22, ym + yy, zm, Math.PI / 2 - a, 0, 0); // cables
      }
      for (const x of [T1, T2]) track(K, x, za, zb, ya, yb);
    };
    const cap = (zz, d, y) => { K.solid(X0, X1, y - 0.3, y + TH + 0.6, zz + d * 0.15 - 0.15, zz + d * 0.15 + 0.15, M.concrete); rubble(K, ox, zz - d * 1.0, y, r, 9, 11); };
    const n0 = K.node(T2 - 1.9, b0, oz - H + 0.4), n1 = K.node(T2 - 1.9, b1, oz + H - 0.4);
    if (!nN) cap(oz - H, -1, b0); if (!nS) cap(oz + H, 1, b1);

    if (kind === 'tunnel') {
      const side = r() < 0.5 ? -1 : 1, maint = r() < 0.6, mz = oz + (r() - 0.5) * 16, my = lerp(b0, b1, (mz - oz + H) / (2 * H));
      shell(oz - H, oz + H, b0, b1, maint ? { [side]: [mz - 0.6, mz + 0.6] } : {});
      yield;
      for (let z = oz - H + 2.5; z < oz + H; z += 5) { const y = lerp(b0, b1, (z - oz + H) / (2 * H)); K.solid(ox - 0.25, ox + 0.25, y - 0.2, y + TH, z - 0.25, z + 0.25, M.concrete); }
      const mid = K.node(T2 - 1.9, (b0 + b1) / 2, oz); K.link(n0, mid, n1);
      const ml = K.node(T1 + 1.9, (b0 + b1) / 2, oz), m0 = K.node(T1 + 1.9, b0, oz - H + 0.4), m1 = K.node(T1 + 1.9, b1, oz + H - 0.4); K.link(m0, ml, m1); K.link(n0, m0); K.link(n1, m1);
      for (let k = 0; k < 3; k++) { const z = oz - 14 + k * 14, y = lerp(b0, b1, (z - oz + H) / (2 * H)); K.light(ox + (k % 2 ? 1 : -1) * 2.2, y + TH - 0.15, z, { rod: 0.3, i: 1.3, d: 12, color: k === 1 ? 0xff5a3a : 0xffc98a, flick: 0.2, dead: r() < 0.4, off: r() < 0.35 }); }
      if (r() < 0.45) { // a train left in the tunnel, on the track away from the maintenance room
        const x = maint ? (side < 0 ? T2 : T1) : r() < 0.5 ? T1 : T2, z = oz + (r() - 0.5) * 10, y = lerp(b0, b1, (z - oz + H) / (2 * H));
        subwayCar(K, x, z, y + 1.25, 1, false, r); K.col(x - 1.3, x + 1.3, y - 0.2, y + 1.3, z - 6.8, z + 6.8, 'metal'); K.spot(x < ox ? T1 + 1.9 : T2 - 1.9, y, z + 8, 2);
      } else K.spot(T1, lerp(b0, b1, 0.3), oz - 8, 2);
      K.spot(T2, lerp(b0, b1, 0.75), oz + 10, 1);
      if (r() < 0.4) rubble(K, T1, oz + 12, lerp(b0, b1, 0.8), r, 5, 3);
      if (maint) {
        // a maintenance room off the tunnel: workbench, lockers, a switch cabinet
        const xa = side < 0 ? X0 - 0.3 - 4.6 : X1 + 0.3, xb = xa + 4.6, yF = my, near1 = side < 0 ? xb : xa;
        K.room(xa, xb, mz - 2.6, mz + 2.6, yF, yF + 2.7, { wall: M.concrete }, side < 0 ? { xp: null } : { xm: null });
        const px = side < 0 ? X0 - 0.15 : X1 + 0.15; // the shared wall is the tunnel's own; fill round its opening on this side
        K.cave(px - 0.2, px + 0.2, mz - 0.6, mz + 0.6, yF, yF + 2.3, false); K.floor(px - 0.25, px + 0.25, mz - 0.6, mz + 0.6, yF);
        const far = side < 0 ? xa : xb, s2 = -side;
        K.solid(far + s2 * 0.05, far + s2 * 0.75, yF, yF + 0.9, mz - 1.4, mz + 1.4, M.wood, 'wood'); K.loot(far + s2 * 0.4, yF + 0.95, mz, 2);
        for (let i = 0; i < 3; i++) K.solid(xa + 0.6 + i * 0.55, xa + 1.1 + i * 0.55, yF, yF + 1.9, mz + 2.1, mz + 2.55, M.steel, 'metal');
        K.solid(xa + 1.0, xa + 2.6, yF, yF + 1.7, mz - 2.55, mz - 2.15, M.signal, 'metal'); for (let i = 0; i < 4; i++) K.box(xa + 1.15 + i * 0.36, xa + 1.35 + i * 0.36, yF + 1.0, yF + 1.3, mz - 2.15, mz - 2.12, i % 2 ? M.lampOff : M.paint);
        K.light((xa + xb) / 2, yF + 2.6, mz, { i: 1.5, d: 8 }); K.spot((xa + xb) / 2, yF, mz, 1);
        const a = K.node(near1 + side * 0.9, yF, mz), b = K.node(px - side * 1.0, yF, mz); K.link(a, b); K.link(b, side > 0 ? mid : ml); K.link(b, side > 0 ? n0 : m0); K.link(b, side > 0 ? n1 : m1);
      }
      K.done({ near: [] });
      return;
    }

    // ---------------------------------------------------------------- a station
    const lotA = (Wd.hash(c.cx, c.cz, 0x51) & 1) ? 1 : -1, lotB = (Wd.hash(c.cx, c.cz, 0x52) & 1) ? 1 : -1; // the plaza's lot, the same as plan()
    const bed = (b0 + b1) / 2, yP = bed + 1.1, yM = yP + 4.35, yMC = yM + 2.9; // bed, platform, ticket hall floor and ceiling
    const FL = 17.6; // the level part, either side of the middle
    shell(oz - H, oz - FL, b0, bed); shell(oz + FL, oz + H, bed, b1);
    // the platform hall
    const stName = NAMES[Wd.hash(c.cx, c.cz, 60607) % NAMES.length];
    K.cave(X0, X1, oz - FL, oz + FL, bed, yM - 0.35, false);
    K.box(X0, X1, bed - 0.2, bed, oz - FL, oz + FL, M.gravel, 0.35);
    c.addCol({ t: 'f', x0: X0, x1: X1, z0: oz - FL, z1: oz + FL, y: bed, mat: 'stone' });
    for (const s of [-1, 1]) {
      const x = s < 0 ? X0 - 0.15 : X1 + 0.15; K.solid(x - 0.15, x + 0.15, bed - 0.3, yM, oz - FL, oz + FL, M.metro, 'stone', 0.5);
      K.box(x - s * 0.16 - 0.02, x - s * 0.16 + 0.02, yP + 1.9, yP + 2.35, oz - FL + 0.5, oz + FL - 0.5, M.cars[(c.cx & 1) + 1]); // the station's colour band
      for (let k = -1; k <= 1; k++) K.box(x - s * 0.19 - 0.02, x - s * 0.19 + 0.02, yP + 0.6, yP + 1.7, oz + k * 9 - 1.1, oz + k * 9 + 1.1, M.iron); // poster frames
      for (let k = -1; k <= 1; k++) K.mesh(Z.Geo.plane(2.06, 0.98), poster(((r() * 5) | 0)), x - s * 0.215, yP + 1.15, oz + k * 9, 0, -s * Math.PI / 2, 0);
      for (const k of [-1.5, -0.5, 0.5, 1.5]) K.mesh(Z.Geo.plane(2.6, 0.4), nameSign(stName), x - s * 0.19, yP + 2.125, oz + k * 9, 0, -s * Math.PI / 2, 0);

    }
    for (const x of [T1, T2]) track(K, x, oz - FL, oz + FL, bed, bed);
    yield;
    const PW = 2.75, sv = lotB, za = oz + sv * 14.6, zb = oz + sv * 7.6; // the platform; stairs from za (hall) down to zb (platform)
    K.solid(ox - PW, ox + PW, bed - 0.1, yP, oz - 16.4, oz + 16.4, M.concrete); K.floor(ox - PW, ox + PW, oz - 16.4, oz + 16.4, yP);
    K.box(ox - PW, ox + PW, yP, yP + 0.015, oz - 16.4, oz + 16.4, M.terrazzo, 0.5);
    for (const s of [-1, 1]) K.box(ox + s * PW - s * 0.45, ox + s * PW, yP + 0.015, yP + 0.03, oz - 16.4, oz + 16.4, M.paint);
    for (const s of [-1, 1]) { // steps from the platform's ends down to the tracks
      K.stairs('z', ox, 1.4, oz + s * 16.4, oz + s * 17.55, yP, bed, M.concrete, { walled: true }); }
    for (let k = -2; k <= 2; k++) { const z = oz + k * 5.6 - sv * 2; if (sv * (z - oz) > 6.6 && sv * (z - oz) < 15.4) continue; K.solid(ox - 0.25, ox + 0.25, yP, yM - 0.3, z - 0.25, z + 0.25, M.steel, 'metal'); }
    for (const k of [-1, 1]) { const z = oz - sv * 2.8 + k * 2.4; K.solid(ox - 0.9, ox + 0.9, yP + 0.4, yP + 0.46, z - 0.25, z + 0.25, M.wood, 'wood'); K.box(ox - 0.8, ox - 0.7, yP, yP + 0.4, z - 0.2, z + 0.2, M.iron); K.box(ox + 0.7, ox + 0.8, yP, yP + 0.4, z - 0.2, z + 0.2, M.iron); }
    for (let k = -2; k <= 2; k++) K.light(ox + (k % 2 ? 1.6 : -1.6), yM - 0.45, oz + k * 6, { i: 3.6, d: 15, color: 0xe8eeff, flick: 0.15, dead: r() < 0.35, off: r() < 0.2 });
    if (r() < 0.7) subwayCar(K, r() < 0.5 ? T1 + 0.35 : T2 - 0.35, oz - sv * 5, yP, 0, true, r); // set below: the open side faces the platform
    K.box(ox - 2.2, ox + 2.2, yM - 0.95, yM - 0.55, oz - sv * 6 - 0.04, oz - sv * 6 + 0.04, M.iron); K.box(ox - 2.0, ox + 2.0, yM - 0.9, yM - 0.6, oz - sv * 6 - 0.05, oz - sv * 6 + 0.05, M.iron); for (const q of [0, 1]) K.mesh(Z.Geo.plane(3.9, 0.34), nameSign(stName), ox, yM - 0.75, oz - sv * 6 + (q ? -0.062 : 0.062), 0, q ? Math.PI : 0, 0); // the hanging sign
    yield;
    // the ticket hall: from under the street to under the plaza lot
    const u = (v) => ox + lotA * v, w2 = (v) => oz + lotB * v, HU0 = -4.2, HU1 = 9.6, HV0 = 6.6, HV1 = 16.6;
    {
      const x0 = Math.min(u(HU0), u(HU1)), x1 = Math.max(u(HU0), u(HU1)), z0 = Math.min(w2(HV0), w2(HV1)), z1 = Math.max(w2(HV0), w2(HV1));
      K.cave(x0, x1, z0, z1, yM, yMC, false);
      // its floor, round the hole for the platform stairs
      const hx0 = ox - 1.3, hx1 = ox + 1.3, hz0 = Math.min(za, zb), hz1 = Math.max(za, zb);
      for (const [a, b, p, q] of [[x0, hx0, z0, z1], [hx1, x1, z0, z1], [hx0, hx1, z0, hz0], [hx0, hx1, hz1, z1]]) if (b - a > 0.02 && q - p > 0.02) { K.box(a, b, yM - 0.3, yM, p, q, M.terrazzo, 0.5); K.floor(a, b, p, q, yM); }
      // the platform hall's roof beyond the ticket hall
      for (const [a, b, p, q] of [[X0, X1, oz - FL - 0.1, z0], [X0, X1, z1, oz + FL + 0.1], [X0, x0, z0, z1], [x1, X1, z0, z1]]) if (b - a > 0.02 && q - p > 0.02) { K.box(a, b, yM - 0.35, yM - 0.05, p, q, M.concrete, 0.3); K.floor(a, b, p, q, yM - 0.05); }
      K.cave(hx0, hx1, hz0, hz1, yP, yMC, false, true);
      const st = [{ a: w2(12) - 1.3, b: w2(12) + 1.3, y1: yM + 2.6 }], big = { [lotA > 0 ? 'xp' : 'xm']: st };
      K.box(x0 - 0.3, x1 + 0.3, yMC, yMC + 0.3, z0 - 0.3, z1 + 0.3, M.concrete, 0.3); c.addCol({ t: 'f', x0, x1, z0, z1, y: yMC + 0.25, mat: 'stone' });
      K.wall('x', z0 - 0.15, 0.3, x0 - 0.3, x1 + 0.3, yM - 0.2, yMC, M.metro); K.wall('x', z1 + 0.15, 0.3, x0 - 0.3, x1 + 0.3, yM - 0.2, yMC, M.metro);
      K.wall('z', x0 - 0.15, 0.3, z0, z1, yM - 0.2, yMC, M.metro, big.xm || []); K.wall('z', x1 + 0.15, 0.3, z0, z1, yM - 0.2, yMC, M.metro, big.xp || []);
      K.stairs('z', ox, 2.6, za, zb, yM, yP, M.concrete, { foot: yP });
      K.rail(hx0, hz0, hx0, hz1, yM); K.rail(hx1, hz0, hx1, hz1, yM); K.rail(hx0, zb, hx1, zb, yM);
      // turnstiles across the hall, a gate left open at one end, the booth by the stairs
      const tu = u(4.0);
      for (let k = 0; k < 6; k++) { const z = w2(7.6 + k * 1.15); if (k === 4) continue; K.solid(tu - 0.6, tu + 0.6, yM, yM + 1.05, z - 0.13, z + 0.13, M.steel, 'metal'); if (k < 3 || k === 5) K.mesh(Z.Geo.cylinder(0.02, 0.02, 0.8, 6), M.steel, tu, yM + 0.85, z + lotB * 0.5, Math.PI / 2, 0, 0); }
      K.rail(tu, w2(6.7), tu, w2(7.5), yM); K.rail(tu, w2(14.6), tu, w2(16.5), yM);
      const bx = u(7.6), bz = w2(8.2); K.solid(bx - 1.1, bx + 1.1, yM, yM + 1.1, bz - 1.1, bz + 1.1, M.paint, 'metal'); K.box(bx - 1.1, bx + 1.1, yM + 1.1, yM + 2.2, bz - 1.1, bz + 1.1, M.glass); K.col(bx - 1.1, bx + 1.1, yM + 1.1, yM + 2.2, bz - 1.1, bz + 1.1, 'glass'); K.box(bx - 1.2, bx + 1.2, yM + 2.2, yM + 2.35, bz - 1.2, bz + 1.2, M.steel);
      for (let k = 0; k < 2; k++) { const mz = w2(14.4 + k * 1.1); K.solid(u(9.55) - 0.35, u(9.55) + 0.35, yM, yM + 1.8, mz - 0.45, mz + 0.45, M.cars[1], 'metal'); } // ticket machines
      K.loot(u(9.0), yM + 0.02, w2(15.8), 1); K.loot(u(-3.4), yM + 0.02, w2(8), 2); K.loot(ox, yP + 0.48, oz - sv * 0.4, 1);
      for (const v of [-2.5, 2.4, 7.2]) K.light(u(v), yMC - 0.06, w2(11.6), { i: 1.8, d: 10, color: 0xe8eeff, flick: 0.12, dead: r() < 0.3 });
      // the street stairs, up along the lot to the plaza
      const gTop = Math.max(Wd.heightAt(u(17), w2(10.7)), Wd.heightAt(u(17), w2(13.3)), Wd.heightAt(u(16), w2(12))) + 0.08, SU = 16.1;
      const run0 = u(SU), run1 = u(HU1 + 0.3), xa = Math.min(run0, run1), xb = Math.max(run0, run1), zc = w2(12);
      K.cave(xa, xb, zc - 1.3, zc + 1.3, yM, gTop, true); c.cuts.push([xa, xb, zc - 1.3, zc + 1.3]);
      K.cave(Math.min(u(HU1), run1) - 0.02, Math.max(u(HU1), run1) + 0.02, zc - 1.3, zc + 1.3, yM, yM + 2.6, false); K.floor(Math.min(u(HU1), run1), Math.max(u(HU1), run1), zc - 1.3, zc + 1.3, yM);
      K.stairs('x', zc, 2.6, run0, run1, gTop, yM, M.concrete, { foot: yM - 0.1, walled: true });
      for (const s of [-1, 1]) { K.solid(xa, xb, yM - 0.2, gTop + 0.02, zc + s * 1.45 - 0.15, zc + s * 1.45 + 0.15, M.metro); }
      K.box(Math.min(run1, run1 + lotA * 0.3), Math.max(run1, run1 + lotA * 0.3), yM + 2.6, gTop, zc - 1.3, zc + 1.3, M.concrete); K.col(Math.min(run1, run1 + lotA * 0.3), Math.max(run1, run1 + lotA * 0.3), yM + 2.6, gTop + 1.0, zc - 1.3, zc + 1.3);
      { const x = run1 + lotA * 0.05; for (const e of [-1.3, 1.3]) K.box(x - 0.03, x + 0.03, gTop + 1.0, gTop + 2.2, zc + e - 0.03, zc + e + 0.03, M.iron); K.box(x - 0.03, x + 0.03, gTop + 1.75, gTop + 2.2, zc - 1.36, zc + 1.36, M.iron); for (const q of [-1, 1]) K.mesh(Z.Geo.plane(2.6, 0.41), nameSign(stName), x + q * 0.034, gTop + 1.975, zc, 0, q * Math.PI / 2, 0); } // the station's name over the far end
      // on top: a railing round the stairwell, lamp posts either side of the way down, a canopy
      for (const s of [-1, 1]) K.rail(xa, zc + s * 1.45, xb, zc + s * 1.45, gTop, 1.05, M.iron); K.rail(run1 + lotA * 0.05, zc - 1.45, run1 + lotA * 0.05, zc + 1.45, gTop, 1.05, M.iron);
      for (const s of [-1, 1]) { const lx = u(SU + 0.1), lz = zc + s * 1.6; K.mesh(Z.Geo.cylinder(0.05, 0.07, 2.6, 8), M.iron, lx, gTop + 1.3, lz); K.mesh(Z.Geo.sphere(0.2, 12, 8), s > 0 ? M.lampGlass : M.lampOff, lx, gTop + 2.7, lz); c.addCol({ t: 'c', x: lx, z: lz, r: 0.08, y0: gTop - 0.5, y1: gTop + 2.7, mat: 'metal' }); }
      c.emitters.push({ x: u(SU + 0.1), y: gTop + 2.6, z: zc + 1.6, color: new Z.M.Color(0xbfe0c8), i: 1.6, d: 10, flick: 0.1 });
      K.light(u(13), yM + 3.0, zc - 1.2, { i: 1.1, d: 8, dead: r() < 0.4 });
      // the plaza: paving, two benches, a map board
      const px0 = Math.min(u(6.5), u(17.4)), px1 = Math.max(u(6.5), u(17.4)), pz0 = Math.min(w2(6.5), w2(17.4)), pz1 = Math.max(w2(6.5), w2(17.4));
      const slab = new Z.S.Group(), pave = (a, b, p, q) => { const m = Wd.ribbon(a, (p + q) / 2, b, (p + q) / 2, q - p, 0.05, M.sidewalk, ox, oz, 0.3); slab.add(m); };
      pave(px0, px1, pz0, zc - 1.6); pave(px0, px1, zc + 1.6, pz1); if (lotA > 0) pave(px0, xa, zc - 1.6, zc + 1.6); else pave(xb, px1, zc - 1.6, zc + 1.6);
      c.statics.add(slab); c.cover.push([px0, px1, pz0, pz1]); c.avoid.push([(px0 + px1) / 2, (pz0 + pz1) / 2, 7.6]);
      const gy = (x, z) => Wd.heightAt(x, z);
      for (const v of [8.2, 15.8]) { const x = u(12), z = w2(v), y = gy(x, z); K.box(x - 0.9, x + 0.9, y + 0.42, y + 0.48, z - 0.22, z + 0.22, M.wood); for (const s of [-0.75, 0.75]) K.box(x + s - 0.04, x + s + 0.04, y - 0.1, y + 0.42, z - 0.2, z + 0.2, M.iron); K.col(x - 0.9, x + 0.9, y - 0.2, y + 0.48, z - 0.22, z + 0.22, 'wood'); }
      { const x = u(8.4), z = w2(15.6), y = gy(x, z); K.solid(x - 0.06, x + 0.06, y + 0.4, y + 2.1, z - 0.7, z + 0.7, M.iron, 'metal'); for (const q of [-1, 1]) { K.mesh(Z.Geo.plane(1.36, 0.8), poster(q > 0 ? 2 : 0), x + q * 0.064, y + 1.35, z, 0, q * Math.PI / 2, 0); K.mesh(Z.Geo.plane(1.36, 0.22), nameSign(stName), x + q * 0.064, y + 1.94, z, 0, q * Math.PI / 2, 0); } for (const s of [-0.65, 0.65]) K.box(x - 0.05, x + 0.05, y - 0.2, y + 0.5, z + s - 0.04, z + s + 0.04, M.iron); }
      // the way through
      const top = K.node(u(SU + 0.8), gTop, zc, true), ft = K.node(u(HU1 - 0.6), yM, zc), gt = K.node(tu + lotA * 1.2, yM, w2(12.2)), gi = K.node(tu - lotA * 1.2, yM, w2(12.2)), hd = K.node(u(2.2), yM, w2(15.6)), sh = K.node(ox, yM, za + sv * 0.6), pf = K.node(ox, yP, zb - sv * 0.6);
      const pn = K.node(ox - 2.05, yP, oz - 15.5), ps = K.node(ox - 2.05, yP, oz + 15.5), pm = K.node(ox - 1.6, yP, oz - sv * 3), en = K.node(ox, bed, oz - 18.0), es = K.node(ox, bed, oz + 18.0), pn2 = K.node(ox, yP, oz - 15.6), ps2 = K.node(ox, yP, oz + 15.6), sd = K.node(ox - 2.05, yP, zb - sv * 0.4);
      K.link(top, ft, gt, gi, hd, sh, pf, pm); if (sv > 0) { K.link(pm, pn, pn2, en); K.link(pf, sd, ps); K.link(ps, ps2, es); } else { K.link(pm, ps, ps2, es); K.link(pf, sd, pn); K.link(pn, pn2, en); } K.link(en, n0); K.link(es, n1);
      for (const tx of [T1 + 1.3, T2 - 1.3]) { K.link(en, K.node(tx, bed, oz - 18.0)); K.link(es, K.node(tx, bed, oz + 18.0)); } // along the tracks to the end steps, for anyone who drops off the edge
      K.spot(u(-2.5), yM, w2(9.5), 1); K.spot(ox + 1.6, yP, oz - sv * 9, 2); K.spot(ox - 1.6, yP, oz - sv * 1, 1); K.spot(T1, bed, oz + 6, 1);
      U.lastStation = { x: ox, z: oz, top: K.sys.nodes[top], hall: K.sys.nodes[gi], platform: K.sys.nodes[pm], bed, yP, yM };
      c.landmark = c.landmark || { kind: 'subway', parts: [] }; c.landmark.station = U.lastStation;
      K.done({ near: [[u(13), zc, 24]] });
    }
  };
  // which lot the street stairs take (CityBig.plan asks)
  U.lot = (cx, cz) => { const Wd = W(); return [(Wd.hash(cx, cz, 0x51) & 1) ? 1 : -1, (Wd.hash(cx, cz, 0x52) & 1) ? 1 : -1]; };

  // ================================================================ the prepper bunker, dug in
  // On top: a concrete hatch house with a steel door, solar panels, vents and an aerial. Below: stairs to a corridor,
  // a living room with bunks, a store of food, and a generator room that still runs.
  U.bunker = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, K = U.kit(c, 'bunker'), ct = Math.round(Math.cos(theta)), st = Math.round(Math.sin(theta));
    const P2 = (lx, lz) => [x + lx * ct + lz * st, z - lx * st + lz * ct];
    const B = (lx0, lx1, lz0, lz1) => { const [a, b] = P2(lx0, lz0), [p, q] = P2(lx1, lz1); return [Math.min(a, p), Math.max(a, p), Math.min(b, q), Math.max(b, q)]; };
    let hi = -1e9, lo = 1e9; for (let i = -2; i <= 2; i++) for (let k = -2; k <= 2; k++) { const [a, b] = P2(i * 2.6, k * 2.6), h = Wd.heightAt(a, b); hi = Math.max(hi, h); lo = Math.min(lo, h); }
    let top = -1e9; for (const [a, b] of [[-1, -4.6], [1, -4.6], [-1, -1], [1, -1], [0, -3]]) { const [p, q] = P2(a, b); top = Math.max(top, Wd.heightAt(p, q)); } top += 0.08;
    const yC = lo - 0.7, yF = yC - 2.5, dn = top - yF, run = Math.min(6.4, dn / 0.72); // stairs run from lz = -4.4 inward
    const S = (lx0, lx1, y0, y1, lz0, lz1, mat, cm, uv) => { const b = B(lx0, lx1, lz0, lz1); return K.solid(b[0], b[1], y0, y1, b[2], b[3], mat, cm, uv); };
    const D = (lx0, lx1, y0, y1, lz0, lz1, mat, uv) => { const b = B(lx0, lx1, lz0, lz1); return K.box(b[0], b[1], y0, y1, b[2], b[3], mat, uv); };
    const z0 = -4.4, z1 = z0 + run;
    // the stairwell: open to the sky under the hatch house
    { const b = B(-0.7, 0.7, z0, z1); K.cave(b[0], b[1], b[2], b[3], yF, top, true); c.cuts.push(b); }
    const ax = ct ? 'z' : 'x', [k0, k1] = P2(0, z0), [e0, e1] = P2(0, z1);
    K.stairs(ax, ct ? k0 : k1, 1.4, ct ? k1 : k0, ct ? e1 : e0, top, yF, M.concrete, { foot: yF - 0.1, walled: true });
    for (const s of [-1, 1]) S(s < 0 ? -0.95 : 0.7, s < 0 ? -0.7 : 0.95, yF - 0.2, top + 0.02, z0 - 0.2, z1, M.concrete);
    // rooms: a corridor from the foot of the stairs, living room to one side, stores and the generator to the other
    const cz0 = z1, cz1 = z1 + 6.2, room = (lx0, lx1, lz0, lz1) => { const b = B(lx0, lx1, lz0, lz1); K.cave(b[0], b[1], b[2], b[3], yF, yC, false); D(lx0, lx1, yF - 0.2, yF, lz0, lz1, M.concrete, 0.4); K.floor(b[0], b[1], b[2], b[3], yF); };
    room(-0.7, 0.7, cz0 - 0.02, cz1); room(-5.6, -1.0, cz0 + 0.3, cz1); room(1.0, 4.9, cz0 + 0.3, cz0 + 3.0); room(1.0, 4.9, cz0 + 3.3, cz1);
    for (const [lx, lz] of [[-0.85, cz0 + 1.6], [0.85, cz0 + 1.6], [0.85, cz0 + 4.7]]) { const b = B(lx - 0.17, lx + 0.17, lz - 0.5, lz + 0.5); K.cave(b[0], b[1], b[2], b[3], yF, yF + 2.05, false); K.floor(b[0], b[1], b[2], b[3], yF); D(lx - 0.17, lx + 0.17, yF - 0.2, yF, lz - 0.5, lz + 0.5, M.concrete); }
    { const b = B(-5.9, 5.2, z1 - 0.0, cz1 + 0.3); K.box(b[0], b[1], yC, yC + 0.3, b[2], b[3], M.concrete, 0.3); c.addCol({ t: 'f', x0: b[0], x1: b[1], z0: b[2], z1: b[3], y: yC + 0.25, mat: 'stone' }); }
    const wz = (lx, a, b, gaps) => { let cur = a; for (const g of gaps) { S(lx - 0.15, lx + 0.15, yF - 0.2, yC, cur, g - 0.5, M.concrete); S(lx - 0.15, lx + 0.15, yF + 2.05, yC, g - 0.5, g + 0.5, M.concrete); cur = g + 0.5; } S(lx - 0.15, lx + 0.15, yF - 0.2, yC, cur, b, M.concrete); };
    const wx = (lz, a, b) => S(a, b, yF - 0.2, yC, lz - 0.15, lz + 0.15, M.concrete);
    wz(-0.85, cz0, cz1, [cz0 + 1.6]); wz(0.85, cz0, cz1, [cz0 + 1.6, cz0 + 4.7]); wz(-5.75, cz0, cz1, []); wz(5.05, cz0, cz1, []);
    wx(cz1 + 0.15, -5.9, 5.2); wx(cz0 + 0.15, -5.9, -0.7); wx(cz0 + 0.15, 0.7, 5.2); wx(cz0 + 3.15, 1.0, 4.9);
    { const b = B(-0.7, 0.7, z1 - 0.15, z1 + 0.15); K.box(b[0], b[1], yC, top, b[2], b[3], M.concrete); K.col(b[0], b[1], yC, top, b[2], b[3]); }
    yield;
    // the living room: two bunks, a table and chairs, a radio desk, a rug, a stove
    for (const lz of [cz0 + 1.6, cz0 + 4.2]) for (const h of [0.45, 1.45]) { S(-5.5, -4.6, yF + h - 0.08, yF + h + 0.08, lz - 0.95, lz + 0.95, M.fabricB, 'wood'); if (h > 1) for (const s of [-0.9, 0.9]) D(-5.5, -5.42, yF, yF + 1.7, lz + s - 0.04, lz + s + 0.04, M.steel); }
    S(-3.7, -2.5, yF + 0.7, yF + 0.76, cz0 + 2.4, cz0 + 3.3, M.wood, 'wood'); D(-3.15, -3.05, yF, yF + 0.7, cz0 + 2.8, cz0 + 2.9, M.wood);
    S(-2.9, -1.5, yF, yF + 0.78, cz1 - 0.65, cz1 - 0.05, M.steel, 'metal'); D(-2.6, -2.0, yF + 0.78, yF + 1.15, cz1 - 0.45, cz1 - 0.12, M.signal); D(-2.45, -2.3, yF + 0.9, yF + 1.05, cz1 - 0.47, cz1 - 0.44, M.lampGlass);
    D(-4.2, -1.8, yF, yF + 0.02, cz0 + 1.8, cz0 + 3.9, M.carpet);
    // the store: shelves of tins and jars, water drums
    for (const lz of [cz0 + 0.55, cz0 + 2.75]) { for (const h of [0.4, 1.0, 1.6]) { S(1.3, 4.7, yF + h - 0.03, yF + h + 0.03, lz - 0.22, lz + 0.22, M.steel, 'metal'); for (let i = 0; i < 9; i++) if (r() < 0.75) { const [p, q] = P2(1.5 + i * 0.36, lz + (r() - 0.5) * 0.2); K.mesh(Z.Geo.cylinder(0.06, 0.06, 0.14, 8), r() < 0.5 ? M.cars[0] : M.paintW, p, yF + h + 0.1, q); } } for (const lx of [1.32, 4.68]) D(lx - 0.03, lx + 0.03, yF, yF + 1.9, lz - 0.2, lz + 0.2, M.steel); }
    // the generator, its fuel drums, a battery rack
    S(2.4, 4.0, yF, yF + 1.0, cz0 + 4.4, cz0 + 5.3, M.paint, 'metal'); D(2.6, 3.8, yF + 1.0, yF + 1.12, cz0 + 4.5, cz0 + 5.2, M.iron); { const [p, q] = P2(3.6, cz0 + 4.85); K.mesh(Z.Geo.cylinder(0.05, 0.05, yC - yF - 1.0, 8), M.rust, p, (yC + yF + 1.0) / 2, q); }
    for (const lx of [1.5, 4.5]) { const [p, q] = P2(lx, cz1 - 0.45); K.mesh(Z.Geo.cylinder(0.29, 0.29, 0.88, 14), M.barrelA || M.rust, p, yF + 0.44, q); c.addCol({ t: 'c', x: p, z: q, r: 0.3, y0: yF, y1: yF + 0.9, mat: 'metal' }); }
    S(1.05, 1.45, yF, yF + 1.5, cz0 + 5.4, cz1 - 0.95, M.signal, 'metal');
    const L3 = (lx, lz, o) => { const [p, q] = P2(lx, lz); K.light(p, yC - 0.06, q, o); };
    L3(-3.2, cz0 + 2.9, { i: 2.0, d: 9 }); L3(0, cz0 + 3.2, { i: 1.4, d: 8, flick: 0.2 }); L3(3, cz0 + 1.6, { i: 1.3, d: 7 }); L3(3, cz0 + 4.8, { i: 1.5, d: 8, color: 0xff9a5a, flick: 0.25 });
    // on top: the hatch house, solar panels on frames, vent pipes, an aerial
    for (const s of [-1, 1]) S(s < 0 ? -1.0 : 0.75, s < 0 ? -0.75 : 1.0, top - 0.4, top + 2.2, z0 - 0.1, z1 + 0.1, M.concrete);
    S(-1.0, 1.0, top - 0.1, top + 2.2, z1 - 0.05, z1 + 0.2, M.concrete); { const b = B(-1.15, 1.15, z0 - 0.4, z1 + 0.35); K.box(b[0], b[1], top + 2.2, top + 2.42, b[2], b[3], M.concrete, 0.3); }
    { const b = B(-1.4, 0.72, z0 - 0.16, z0 - 0.1); void b; const [hx, hz] = P2(-0.75, z0 - 0.1); const dr = new Z.S.Group(); const lf = new Z.S.Mesh(Wd.boxGeo(1.4, 2.05, 0.09, 1), M.steel); lf.position.set(0.7, 1.05, 0); dr.add(lf); const wh = new Z.S.Mesh(Z.Geo.torus(0.18, 0.025, 6, 16), M.iron); wh.position.set(1.0, 1.1, -0.1); dr.add(wh); dr.position.set(hx - c.ox, top, hz - c.oz); dr.rotation.y = theta + 1.9; K.g.add(dr); }
    for (let i = 0; i < 3; i++) { const [p, q] = P2(3.2 + (i % 2) * 0.1, -2.6 + i * 2.3), y = Wd.heightAt(p, q); const pn = K.mesh(Wd.boxGeo(1.9, 0.05, 1.2, 1), M.glass, p, y + 1.0, q, 0.6, 0, 0); void pn; K.mesh(Wd.boxGeo(1.98, 0.04, 1.28, 1), M.steel, p, y + 0.97, q, 0.6, 0, 0); for (const s of [-0.8, 0.8]) { K.box(p + s - 0.03, p + s + 0.03, y - 0.2, y + 0.7, q + 0.3, q + 0.36, M.steel); K.box(p + s - 0.03, p + s + 0.03, y - 0.2, y + 1.3, q - 0.36, q - 0.3, M.steel); } K.col(p - 0.95, p + 0.95, y, y + 1.2, q - 0.5, q + 0.5, 'metal'); }
    for (const [lx, lz] of [[-2.6, cz0 + 1.2], [2.8, cz0 + 4.8]]) { const [p, q] = P2(lx, lz), y = Wd.heightAt(p, q); K.mesh(Z.Geo.cylinder(0.09, 0.09, 1.1, 10), M.steel, p, y + 0.5, q); K.mesh(Z.Geo.cone(0.2, 0.18, 10), M.steel, p, y + 1.14, q); c.addCol({ t: 'c', x: p, z: q, r: 0.12, y0: y - 0.2, y1: y + 1.1, mat: 'metal' }); }
    { const [p, q] = P2(-2.2, -2.6), y = Wd.heightAt(p, q); K.mesh(Z.Geo.cylinder(0.03, 0.04, 7, 6), M.steel, p, y + 3.5, q); for (const h of [5.2, 6.0, 6.7]) K.box(p - 0.6, p + 0.6, y + h, y + h + 0.03, q - 0.015, q + 0.015, M.steel); c.addCol({ t: 'c', x: p, z: q, r: 0.08, y0: y - 0.2, y1: y + 7, mat: 'metal' }); }
    const n = (lx, lz, y, e) => { const [p, q] = P2(lx, lz); return K.node(p, y, q, e); };
    const a = n(0, z0 - 0.9, top, true), b = n(0, z1 + 0.6, yF), d = n(0, cz0 + 1.6, yF), e = n(-2.0, cz0 + 1.6, yF), f = n(1.8, cz0 + 1.6, yF), h = n(0, cz0 + 4.7, yF), i = n(1.7, cz0 + 4.0, yF);
    K.link(a, b, d, e); K.link(d, f); K.link(d, h, i);
    for (const [lx, lz, y, t] of [[-3.1, cz0 + 2.8, yF + 0.78, 2], [-2.0, cz1 - 0.35, yF + 0.8, 1], [3.0, cz0 + 0.55, yF + 1.05, 2], [2.2, cz0 + 2.75, yF + 1.05, 1], [1.7, cz1 - 0.5, yF + 0.02, 1]]) { const [p, q] = P2(lx, lz); K.loot(p, y, q, t); }
    if (r() < 0.6) { const [p, q] = P2(-3, cz0 + 4.6); K.spot(p, yF, q, 1); }
    { const [p, q] = P2(0, 0); c.avoid.push([p, q, 6.6]); }
    const [dx, dz] = P2(0, z0 - 1.0), [ix, iz] = P2(0, z0 + 0.4), [mx, mz] = P2(0, 0);
    K.done({ near: [[mx, mz, 60]] });
    return { kind: 'bunker', x: mx, z: mz, theta, base: top, under: { yF, room: P2(-2.0, cz0 + 1.6) }, hw: 1.2, hd: 3, doors: [{ x: dx, z: dz, inside: [ix, iz] }] };
  };
})();
