// The Survivors geometry builders (engine step E2): our own boxes, planes, cylinders, cones,
// spheres, tori, rings, circles, icosphere rocks, 2D outline paths with extrusion, and merging.
// Each builder writes the same vertices, normals, uvs and index order the game was made with,
// so textures and shading line up exactly. They return a plain geometry container
// (Z.S.BufferGeometry for now; our own buffer type replaces it in step E4/E5).
(() => {
  const Geo = (Z.Geo = {});
  function make(pos, nor, uv, idx) {
    const g = new Z.S.BufferGeometry();
    if (idx) g.setIndex(idx);
    g.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3));
    if (nor) g.setAttribute('normal', new Z.S.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2));
    return g;
  }

  // ---- box: six faces, each a grid, in the order +x, -x, +y, -y, +z, -z
  let unit = null; // a plain box is the unit one, stretched (they are made by the thousand)
  Geo.box = (width = 1, height = 1, depth = 1, ws = 1, hs = 1, ds = 1) => {
    ws = Math.floor(ws); hs = Math.floor(hs); ds = Math.floor(ds);
    const small = ws === 1 && hs === 1 && ds === 1 && width > 0 && height > 0 && depth > 0;
    if (small && unit) {
      const g = new Z.S.BufferGeometry(), P = unit.p, p = new Float32Array(72), x = width / 2, y = height / 2, z = depth / 2; for (let i = 0; i < 72; i += 3) { p[i] = P[i] * x; p[i + 1] = P[i + 1] * y; p[i + 2] = P[i + 2] * z; }
      g.setIndex(new Z.S.BufferAttribute(unit.i.slice(), 1)); g.setAttribute('position', new Z.S.BufferAttribute(p, 3)); g.setAttribute('normal', new Z.S.BufferAttribute(unit.n.slice(), 3)); g.setAttribute('uv', new Z.S.BufferAttribute(unit.u.slice(), 2));
      for (let f = 0; f < 6; f++) g.addGroup(f * 6, 6, f); return g;
    }
    const idx = [], pos = [], nor = [], uv = [], groups = []; let nv = 0, gStart = 0;
    const AX = { x: 0, y: 1, z: 2 };
    function face(u, v, w, udir, vdir, W, H, D, gx, gy, mi) {
      const sw = W / gx, sh = H / gy, wh = W / 2, hh = H / 2, dh = D / 2, gx1 = gx + 1, gy1 = gy + 1; let cnt = 0, gc = 0;
      const p = [0, 0, 0];
      for (let iy = 0; iy < gy1; iy++) {
        const y = iy * sh - hh;
        for (let ix = 0; ix < gx1; ix++) {
          const x = ix * sw - wh;
          p[AX[u]] = x * udir; p[AX[v]] = y * vdir; p[AX[w]] = dh; pos.push(p[0], p[1], p[2]);
          p[AX[u]] = 0; p[AX[v]] = 0; p[AX[w]] = D > 0 ? 1 : -1; nor.push(p[0], p[1], p[2]);
          uv.push(ix / gx, 1 - iy / gy); cnt++;
        }
      }
      for (let iy = 0; iy < gy; iy++) for (let ix = 0; ix < gx; ix++) {
        const a = nv + ix + gx1 * iy, b = nv + ix + gx1 * (iy + 1), c = nv + ix + 1 + gx1 * (iy + 1), d = nv + ix + 1 + gx1 * iy;
        idx.push(a, b, d, b, c, d); gc += 6;
      }
      groups.push([gStart, gc, mi]); gStart += gc; nv += cnt;
    }
    face('z', 'y', 'x', -1, -1, depth, height, width, ds, hs, 0);
    face('z', 'y', 'x', 1, -1, depth, height, -width, ds, hs, 1);
    face('x', 'z', 'y', 1, 1, width, depth, height, ws, ds, 2);
    face('x', 'z', 'y', 1, -1, width, depth, -height, ws, ds, 3);
    face('x', 'y', 'z', 1, -1, width, height, depth, ws, hs, 4);
    face('x', 'y', 'z', -1, -1, width, height, -depth, ws, hs, 5);
    const g = make(pos, nor, uv, idx); for (const [s, c, m] of groups) g.addGroup(s, c, m);
    if (small && !unit) { const A = g.attributes; unit = { p: Float32Array.from(A.position.array, (v) => Math.sign(v)), n: A.normal.array.slice(), u: A.uv.array.slice(), i: g.index.array.slice() }; }
    return g;
  };

  // ---- plane in XY facing +z
  Geo.plane = (width = 1, height = 1, ws = 1, hs = 1) => {
    const gx = Math.floor(ws), gy = Math.floor(hs), gx1 = gx + 1, gy1 = gy + 1, sw = width / gx, sh = height / gy;
    const idx = [], pos = [], nor = [], uv = [];
    for (let iy = 0; iy < gy1; iy++) { const y = iy * sh - height / 2; for (let ix = 0; ix < gx1; ix++) { pos.push(ix * sw - width / 2, -y, 0); nor.push(0, 0, 1); uv.push(ix / gx, 1 - iy / gy); } }
    for (let iy = 0; iy < gy; iy++) for (let ix = 0; ix < gx; ix++) { const a = ix + gx1 * iy, b = ix + gx1 * (iy + 1), c = ix + 1 + gx1 * (iy + 1), d = ix + 1 + gx1 * iy; idx.push(a, b, d, b, c, d); }
    return make(pos, nor, uv, idx);
  };

  // ---- disc in XY
  Geo.circle = (radius = 1, segs = 8, t0 = 0, tl = Math.PI * 2) => {
    segs = Math.max(3, segs);
    const idx = [], pos = [0, 0, 0], nor = [0, 0, 1], uv = [0.5, 0.5];
    for (let s = 0, i = 3; s <= segs; s++, i += 3) { const a = t0 + s / segs * tl; pos.push(radius * Math.cos(a), radius * Math.sin(a), 0); nor.push(0, 0, 1); uv.push((pos[i] / radius + 1) / 2, (pos[i + 1] / radius + 1) / 2); }
    for (let i = 1; i <= segs; i++) idx.push(i, i + 1, 0);
    return make(pos, nor, uv, idx);
  };

  // ---- flat ring in XY
  Geo.ring = (inner = 0.5, outer = 1, ts = 8, ps = 1, t0 = 0, tl = Math.PI * 2) => {
    ts = Math.max(3, ts); ps = Math.max(1, ps);
    const idx = [], pos = [], nor = [], uv = []; let r = inner; const step = (outer - inner) / ps;
    for (let j = 0; j <= ps; j++) { for (let i = 0; i <= ts; i++) { const a = t0 + i / ts * tl, x = r * Math.cos(a), y = r * Math.sin(a); pos.push(x, y, 0); nor.push(0, 0, 1); uv.push((x / outer + 1) / 2, (y / outer + 1) / 2); } r += step; }
    for (let j = 0; j < ps; j++) { const L = j * (ts + 1); for (let i = 0; i < ts; i++) { const a = i + L, b = a + ts + 1, c = a + ts + 2, d = a + 1; idx.push(a, b, d, b, c, d); } }
    return make(pos, nor, uv, idx);
  };

  // ---- cylinder (and cone, with a zero top radius) along y
  Geo.cylinder = (rTop = 1, rBot = 1, height = 1, rs = 8, hs = 1, open = false, t0 = 0, tl = Math.PI * 2) => {
    rs = Math.floor(rs); hs = Math.floor(hs);
    const idx = [], pos = [], nor = [], uv = [], groups = [], rows = []; let index = 0, gStart = 0; const hh = height / 2;
    { // the side
      let gc = 0; const slope = (rBot - rTop) / height;
      for (let y = 0; y <= hs; y++) {
        const row = [], v = y / hs, r = v * (rBot - rTop) + rTop;
        for (let x = 0; x <= rs; x++) {
          const u = x / rs, th = u * tl + t0, s = Math.sin(th), c = Math.cos(th);
          pos.push(r * s, -v * height + hh, r * c);
          const l = Math.sqrt(s * s + slope * slope + c * c) || 1; nor.push(s / l, slope / l, c / l);
          uv.push(u, 1 - v); row.push(index++);
        }
        rows.push(row);
      }
      for (let x = 0; x < rs; x++) for (let y = 0; y < hs; y++) { const a = rows[y][x], b = rows[y + 1][x], c = rows[y + 1][x + 1], d = rows[y][x + 1]; idx.push(a, b, d, b, c, d); gc += 6; }
      groups.push([gStart, gc, 0]); gStart += gc;
    }
    const cap = (top) => {
      const c0 = index, r = top ? rTop : rBot, sg = top ? 1 : -1; let gc = 0;
      for (let x = 1; x <= rs; x++) { pos.push(0, hh * sg, 0); nor.push(0, sg, 0); uv.push(0.5, 0.5); index++; }
      const c1 = index;
      for (let x = 0; x <= rs; x++) { const u = x / rs, th = u * tl + t0, c = Math.cos(th), s = Math.sin(th); pos.push(r * s, hh * sg, r * c); nor.push(0, sg, 0); uv.push(c * 0.5 + 0.5, s * 0.5 * sg + 0.5); index++; }
      for (let x = 0; x < rs; x++) { const c = c0 + x, i = c1 + x; if (top) idx.push(i, i + 1, c); else idx.push(i + 1, i, c); gc += 3; }
      groups.push([gStart, gc, top ? 1 : 2]); gStart += gc;
    };
    if (!open) { if (rTop > 0) cap(true); if (rBot > 0) cap(false); }
    const g = make(pos, nor, uv, idx); for (const [s, c, m] of groups) g.addGroup(s, c, m); return g;
  };
  Geo.cone = (radius = 1, height = 1, rs = 8, hs = 1, open = false, t0 = 0, tl = Math.PI * 2) => Geo.cylinder(0, radius, height, rs, hs, open, t0, tl);

  // ---- UV sphere
  Geo.sphere = (radius = 1, ws = 8, hs = 6, p0 = 0, pl = Math.PI * 2, t0 = 0, tl = Math.PI) => {
    ws = Math.max(3, Math.floor(ws)); hs = Math.max(2, Math.floor(hs));
    const tEnd = Math.min(t0 + tl, Math.PI), grid = [], idx = [], pos = [], nor = [], uv = []; let index = 0;
    for (let iy = 0; iy <= hs; iy++) {
      const row = [], v = iy / hs; let uo = 0;
      if (iy == 0 && t0 == 0) uo = 0.5 / ws; else if (iy == hs && tEnd == Math.PI) uo = -0.5 / ws;
      for (let ix = 0; ix <= ws; ix++) {
        const u = ix / ws;
        const x = -radius * Math.cos(p0 + u * pl) * Math.sin(t0 + v * tl), y = radius * Math.cos(t0 + v * tl), z = radius * Math.sin(p0 + u * pl) * Math.sin(t0 + v * tl);
        pos.push(x, y, z); const l = Math.sqrt(x * x + y * y + z * z) || 1; nor.push(x / l, y / l, z / l);
        uv.push(u + uo, 1 - v); row.push(index++);
      }
      grid.push(row);
    }
    for (let iy = 0; iy < hs; iy++) for (let ix = 0; ix < ws; ix++) {
      const a = grid[iy][ix + 1], b = grid[iy][ix], c = grid[iy + 1][ix], d = grid[iy + 1][ix + 1];
      if (iy !== 0 || t0 > 0) idx.push(a, b, d);
      if (iy !== hs - 1 || tEnd < Math.PI) idx.push(b, c, d);
    }
    return make(pos, nor, uv, idx);
  };

  // ---- torus in XY
  Geo.torus = (radius = 1, tube = 0.4, rs = 8, ts = 6, arc = Math.PI * 2) => {
    rs = Math.floor(rs); ts = Math.floor(ts);
    const idx = [], pos = [], nor = [], uv = [];
    for (let j = 0; j <= rs; j++) for (let i = 0; i <= ts; i++) {
      const u = i / ts * arc, v = j / rs * Math.PI * 2;
      const x = (radius + tube * Math.cos(v)) * Math.cos(u), y = (radius + tube * Math.cos(v)) * Math.sin(u), z = tube * Math.sin(v);
      pos.push(x, y, z); const nx = x - radius * Math.cos(u), ny = y - radius * Math.sin(u), l = Math.sqrt(nx * nx + ny * ny + z * z) || 1; nor.push(nx / l, ny / l, z / l);
      uv.push(i / ts, j / rs);
    }
    for (let j = 1; j <= rs; j++) for (let i = 1; i <= ts; i++) { const a = (ts + 1) * j + i - 1, b = (ts + 1) * (j - 1) + i - 1, c = (ts + 1) * (j - 1) + i, d = (ts + 1) * j + i; idx.push(a, b, d, b, c, d); }
    return make(pos, nor, uv, idx);
  };

  // ---- icosphere (used for rocks): an icosahedron, each face split into a triangle grid, pushed out to the radius
  const T = (1 + Math.sqrt(5)) / 2;
  const ICO_V = [-1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, 0, 0, -1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, T, 0, -1, T, 0, 1, -T, 0, -1, -T, 0, 1];
  const ICO_I = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  Geo.icosphere = (radius = 1, detail = 0) => {
    const vb = [], ub = [];
    const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const push = (p) => vb.push(p[0], p[1], p[2]);
    for (let i = 0; i < ICO_I.length; i += 3) {
      const g = (k) => [ICO_V[k * 3], ICO_V[k * 3 + 1], ICO_V[k * 3 + 2]];
      const a = g(ICO_I[i]), b = g(ICO_I[i + 1]), c = g(ICO_I[i + 2]), cols = detail + 1, v = [];
      for (let r = 0; r <= cols; r++) {
        v[r] = []; const aj = lerp3(a, c, r / cols), bj = lerp3(b, c, r / cols), rows = cols - r;
        for (let j = 0; j <= rows; j++) v[r][j] = (j === 0 && r === cols) ? aj : lerp3(aj, bj, j / rows);
      }
      for (let r = 0; r < cols; r++) for (let j = 0; j < 2 * (cols - r) - 1; j++) {
        const k = Math.floor(j / 2);
        if (j % 2 === 0) { push(v[r][k + 1]); push(v[r + 1][k]); push(v[r][k]); }
        else { push(v[r][k + 1]); push(v[r + 1][k + 1]); push(v[r + 1][k]); }
      }
    }
    for (let i = 0; i < vb.length; i += 3) { const l = Math.sqrt(vb[i] ** 2 + vb[i + 1] ** 2 + vb[i + 2] ** 2), s = l ? 1 / l : 1; vb[i] = vb[i] * s * radius; vb[i + 1] = vb[i + 1] * s * radius; vb[i + 2] = vb[i + 2] * s * radius; }
    const azi = (x, y, z) => Math.atan2(z, -x), inc = (x, y, z) => Math.atan2(-y, Math.sqrt(x * x + z * z));
    for (let i = 0; i < vb.length; i += 3) ub.push(azi(vb[i], vb[i + 1], vb[i + 2]) / 2 / Math.PI + 0.5, 1 - (inc(vb[i], vb[i + 1], vb[i + 2]) / Math.PI + 0.5));
    for (let i = 0, j = 0; i < vb.length; i += 9, j += 6) { // fix the seam: triangles that straddle it
      const cx = (vb[i] + vb[i + 3] + vb[i + 6]) / 3, cy = (vb[i + 1] + vb[i + 4] + vb[i + 7]) / 3, cz = (vb[i + 2] + vb[i + 5] + vb[i + 8]) / 3, az = azi(cx, cy, cz);
      for (let k = 0; k < 3; k++) { const u = ub[j + k * 2]; if (az < 0 && u === 1) ub[j + k * 2] = u - 1; if (vb[i + k * 3] === 0 && vb[i + k * 3 + 2] === 0) ub[j + k * 2] = az / 2 / Math.PI + 0.5; }
    }
    for (let i = 0; i < ub.length; i += 6) { const x0 = ub[i], x1 = ub[i + 2], x2 = ub[i + 4]; if (Math.max(x0, x1, x2) > 0.9 && Math.min(x0, x1, x2) < 0.1) { if (x0 < 0.2) ub[i] += 1; if (x1 < 0.2) ub[i + 2] += 1; if (x2 < 0.2) ub[i + 4] += 1; } }
    const nb = vb.slice();
    if (detail === 0) { flatNormals(vb, nb); }
    else for (let i = 0; i < nb.length; i += 3) { const l = Math.sqrt(nb[i] ** 2 + nb[i + 1] ** 2 + nb[i + 2] ** 2) || 1; nb[i] /= l; nb[i + 1] /= l; nb[i + 2] /= l; }
    return make(vb, nb, ub);
  };
  function flatNormals(p, out) { // one normal per triangle, for non-indexed meshes
    for (let i = 0; i < p.length; i += 9) {
      const ax = p[i] - p[i + 3], ay = p[i + 1] - p[i + 4], az = p[i + 2] - p[i + 5], cx = p[i + 6] - p[i + 3], cy = p[i + 7] - p[i + 4], cz = p[i + 8] - p[i + 5];
      let nx = cy * az - cz * ay, ny = cz * ax - cx * az, nz = cx * ay - cy * ax; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 9; k += 3) { out[i + k] = nx; out[i + k + 1] = ny; out[i + k + 2] = nz; }
    }
  }

  // ---- 2D outlines: lines, arcs and quadratic curves, sampled into points
  class Path {
    constructor() { this.segs = []; this.cur = null; }
    moveTo(x, y) { this.cur = { x, y }; return this; }
    lineTo(x, y) { this.segs.push({ k: 'line', a: { ...this.cur }, b: { x, y } }); this.cur = { x, y }; return this; }
    quadraticCurveTo(cx, cy, x, y) { this.segs.push({ k: 'quad', a: { ...this.cur }, c: { x: cx, y: cy }, b: { x, y } }); this.cur = { x, y }; return this; }
    absarc(x, y, r, a0, a1, cw) {
      const s = { k: 'arc', x, y, r, a0, a1, cw };
      if (this.segs.length > 0) { const f = arcPt(s, 0); if (f.x !== this.cur.x || f.y !== this.cur.y) this.lineTo(f.x, f.y); }
      this.segs.push(s); this.cur = arcPt(s, 1); return this;
    }
    points(div = 12) {
      const out = []; let last = null;
      for (const s of this.segs) {
        const n = s.k === 'arc' ? div * 2 : s.k === 'line' ? 1 : div;
        for (let d = 0; d <= n; d++) {
          const t = d / n; let p;
          if (s.k === 'line') p = d === n ? { x: s.b.x, y: s.b.y } : (d === 0 ? { x: s.a.x, y: s.a.y } : { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t });
          else if (s.k === 'quad') { const k = 1 - t; p = { x: k * k * s.a.x + 2 * k * t * s.c.x + t * t * s.b.x, y: k * k * s.a.y + 2 * k * t * s.c.y + t * t * s.b.y }; }
          else p = arcPt(s, t);
          if (last && last.x === p.x && last.y === p.y) continue;
          out.push(p); last = p;
        }
      }
      return out;
    }
  }
  function arcPt(s, t) {
    const TWO = Math.PI * 2; let da = s.a1 - s.a0; const same = Math.abs(da) < Number.EPSILON;
    while (da < 0) da += TWO; while (da > TWO) da -= TWO;
    if (da < Number.EPSILON) da = same ? 0 : TWO;
    if (s.cw === true && !same) da = da === TWO ? -TWO : da - TWO;
    const a = s.a0 + t * da; return { x: s.x + s.r * Math.cos(a), y: s.y + s.r * Math.sin(a) };
  }
  Geo.Path = Path;
  Geo.path = () => new Path();
  const area2 = (c) => { let a = 0; for (let p = c.length - 1, q = 0; q < c.length; p = q++) a += c[p].x * c[q].y - c[q].x * c[p].y; return a * 0.5; };

  // ear clipping for a simple polygon (counter-clockwise), returns index triples
  function triangulate(pts) {
    const n = pts.length, V = []; for (let i = 0; i < n; i++) V.push(i);
    const tris = []; const ccw = area2(pts) > 0;
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const inside = (p, a, b, c) => { const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p); return ccw ? d1 >= 0 && d2 >= 0 && d3 >= 0 : d1 <= 0 && d2 <= 0 && d3 <= 0; };
    let guard = 0;
    while (V.length > 3 && guard++ < n * n) {
      let cut = false;
      for (let i = 0; i < V.length; i++) {
        const ia = V[(i + V.length - 1) % V.length], ib = V[i], ic = V[(i + 1) % V.length], a = pts[ia], b = pts[ib], c = pts[ic];
        const cr = cross(a, b, c); if (ccw ? cr <= 1e-12 : cr >= -1e-12) continue; // reflex or flat
        let ok = true; for (const j of V) { if (j === ia || j === ib || j === ic) continue; const p = pts[j]; if ((p.x === a.x && p.y === a.y) || (p.x === b.x && p.y === b.y) || (p.x === c.x && p.y === c.y)) continue; if (inside(p, a, b, c)) { ok = false; break; } }
        if (!ok) continue;
        tris.push([ia, ib, ic]); V.splice(i, 1); cut = true; break;
      }
      if (!cut) { // degenerate: drop a flat vertex
        let k = V.findIndex((ib, i) => Math.abs(cross(pts[V[(i + V.length - 1) % V.length]], pts[ib], pts[V[(i + 1) % V.length]])) <= 1e-12);
        if (k < 0) k = 0; V.splice(k, 1);
      }
    }
    if (V.length === 3) tris.push([V[0], V[1], V[2]]);
    return tris;
  }
  Geo.triangulate = triangulate;

  // ---- extrude a closed outline along +z (no holes), with an optional rounded bevel
  Geo.extrude = (shapes, o = {}) => {
    shapes = Array.isArray(shapes) ? shapes : [shapes];
    const P = [], U = [];
    for (const shape of shapes) {
      const curveSeg = o.curveSegments ?? 12, steps = o.steps ?? 1, depth = o.depth ?? 100;
      const bev = o.bevelEnabled ?? true;
      const bT = bev ? (o.bevelThickness ?? 6) : 0, bS = bev ? (o.bevelSize ?? bT - 2) : 0, bO = bev ? (o.bevelOffset ?? 0) : 0, bN = bev ? (o.bevelSegments ?? 3) : 0;
      let vs = shape.points(curveSeg);
      if (area2(vs) >= 0) vs = vs.reverse(); // the outline runs clockwise
      if (vs.length > 2 && vs[0].x === vs[vs.length - 1].x && vs[0].y === vs[vs.length - 1].y) vs.pop();
      const tri = triangulate(vs.slice().reverse()).map(t => t.map(i => vs.length - 1 - i)); // triangulate CCW, map back
      const n = vs.length, mv = vs.map((p, i) => bevelVec(p, vs[(i + n - 1) % n], vs[(i + 1) % n]));
      const ph = []; const v = (x, y, z) => ph.push(x, y, z);
      const ring = (bs, z) => { for (let i = 0; i < n; i++) v(vs[i].x + mv[i].x * bs, vs[i].y + mv[i].y * bs, z); };
      for (let b = 0; b < bN; b++) { const t = b / bN; ring(bS * Math.sin(t * Math.PI / 2) + bO, -bT * Math.cos(t * Math.PI / 2)); }
      const bs = bS + bO;
      for (let s = 0; s <= steps; s++) for (let i = 0; i < n; i++) { const p = bev ? { x: vs[i].x + mv[i].x * bs, y: vs[i].y + mv[i].y * bs } : vs[i]; v(p.x, p.y, depth / steps * s); }
      for (let b = bN - 1; b >= 0; b--) { const t = b / bN; ring(bS * Math.sin(t * Math.PI / 2) + bO, depth + bT * Math.cos(t * Math.PI / 2)); }
      const add = (i) => P.push(ph[i * 3], ph[i * 3 + 1], ph[i * 3 + 2]);
      const top = (a, b, c) => { add(a); add(b); add(c); for (const k of [a, b, c]) U.push(ph[k * 3], ph[k * 3 + 1]); };
      const layers = steps + bN * 2;
      for (const f of tri) top(f[2], f[1], f[0]);
      for (const f of tri) top(f[0] + n * layers, f[1] + n * layers, f[2] + n * layers);
      for (let i = n - 1; i >= 0; i--) {
        const j = i, k = i - 1 < 0 ? n - 1 : i - 1;
        for (let s = 0; s < layers; s++) {
          const a = j + n * s, b = k + n * s, c = k + n * (s + 1), d = j + n * (s + 1);
          for (const q of [a, b, d, b, c, d]) add(q);
          const byX = Math.abs(ph[a * 3 + 1] - ph[b * 3 + 1]) < 0.01;
          const uvOf = (q) => [byX ? ph[q * 3] : ph[q * 3 + 1], 1 - ph[q * 3 + 2]];
          for (const q of [a, b, d, b, c, d]) U.push(...uvOf(q));
        }
      }
    }
    const N = P.slice(); flatNormals(P, N);
    return make(P, N, U);
  };
  function bevelVec(p, prev, next) { // how a corner moves when the outline grows by one unit
    const px = p.x - prev.x, py = p.y - prev.y, nx = next.x - p.x, ny = next.y - p.y, pl2 = px * px + py * py, col = px * ny - py * nx;
    let tx, ty, shrink;
    if (Math.abs(col) > Number.EPSILON) {
      const pl = Math.sqrt(pl2), nl = Math.sqrt(nx * nx + ny * ny);
      const psx = prev.x - py / pl, psy = prev.y + px / pl, nsx = next.x - ny / nl, nsy = next.y + nx / nl;
      const sf = ((nsx - psx) * ny - (nsy - psy) * nx) / (px * ny - py * nx);
      tx = psx + px * sf - p.x; ty = psy + py * sf - p.y;
      const tl2 = tx * tx + ty * ty; if (tl2 <= 2) return { x: tx, y: ty }; shrink = Math.sqrt(tl2 / 2);
    } else {
      let same = false;
      if (px > Number.EPSILON) same = nx > Number.EPSILON; else if (px < -Number.EPSILON) same = nx < -Number.EPSILON; else same = Math.sign(py) === Math.sign(ny);
      if (same) { tx = -py; ty = px; shrink = Math.sqrt(pl2); } else { tx = px; ty = py; shrink = Math.sqrt(pl2 / 2); }
    }
    return { x: tx / shrink, y: ty / shrink };
  }

  // ---- lathe: surface of revolution around Y from [[r, y], ...] profile points (bottom-to-top auto-normalized)
  Geo.lathe = (rawPts, segs = 24, phiStart = 0, phiLen = Math.PI * 2) => {
    segs = Math.max(4, Math.floor(segs));
    const pts = (rawPts.length > 1 && rawPts[rawPts.length - 1][1] < rawPts[0][1]) ? rawPts.slice().reverse() : rawPts;
    const n = pts.length, idx = [], pos = [], nor = [], uv = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, phi = phiStart + u * phiLen, s = Math.sin(phi), c = Math.cos(phi);
      for (let j = 0; j < n; j++) {
        const r = Math.max(0, pts[j][0]), y = pts[j][1];
        pos.push(r * s, y, r * c);
        const p0 = pts[Math.max(0, j - 1)], p1 = pts[Math.min(n - 1, j + 1)];
        const dr = p1[0] - p0[0], dy = p1[1] - p0[1];
        let nr = dy, ny = -dr; const nl = Math.hypot(nr, ny) || 1; nr /= nl; ny /= nl;
        nor.push(nr * s, ny, nr * c);
        uv.push(u, j / Math.max(1, n - 1));
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j, b = (i + 1) * n + j, c = (i + 1) * n + (j + 1), d = i * n + (j + 1);
        idx.push(a, b, d, b, c, d);
      }
    }
    return make(pos, nor, uv, idx);
  };

  // ---- beveled box centered at origin (chamfered/rounded high-poly block instead of razor-sharp primitive cube)
  const bevels = new Map(); // the same rail, foot or bracket is asked for over and over: each size is worked out once and copied
  Geo.bevelBox = (w = 1, h = 1, d = 1, bevel = 0.04, segs = 2) => {
    const key = w + ',' + h + ',' + d + ',' + bevel + ',' + segs; let t = bevels.get(key); if (!t) { t = bevelled(w, h, d, bevel, segs); if (bevels.size > 900) bevels.clear(); bevels.set(key, t); } return t.clone();
  };
  const bevelled = (w, h, d, bevel, segs) => {
    const b = Math.min(bevel, w * 0.28, h * 0.28, d * 0.28);
    const hw = Math.max(0.002, w * 0.5 - b), hh = Math.max(0.002, h * 0.5 - b), dep = Math.max(0.002, d - b * 2);
    const p = new Path().moveTo(-hw, -hh).lineTo(hw, -hh).lineTo(hw, hh).lineTo(-hw, hh).lineTo(-hw, -hh);
    const g = Geo.extrude(p, { depth: dep, steps: 1, bevelEnabled: b > 1e-4, bevelThickness: b, bevelSize: b, bevelSegments: segs });
    g.translate(0, 0, -dep * 0.5);
    g.computeVertexNormals();
    return g;
  };

  // ---- merge several geometries into one (all indexed or all not, same attributes)
  Geo.merge = (list, useGroups = false) => {
    if (!list.length) return null;
    const indexed = list[0].index !== null, names = Object.keys(list[0].attributes);
    for (const g of list) { if ((g.index !== null) !== indexed || Object.keys(g.attributes).length !== names.length || names.some(n => !g.attributes[n])) { console.error('Z.Geo.merge: geometries do not match'); return null; } }
    const out = new Z.S.BufferGeometry();
    if (indexed) { const idx = []; let off = 0; for (const g of list) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx.push(a[i] + off); off += g.attributes.position.count; } out.setIndex(idx); }
    for (const n of names) {
      const a0 = list[0].attributes[n], len = list.reduce((s, g) => s + g.attributes[n].array.length, 0), arr = new a0.array.constructor(len); let o = 0;
      for (const g of list) { const a = g.attributes[n]; if (a.itemSize !== a0.itemSize || a.normalized !== a0.normalized) { console.error('Z.Geo.merge: attribute ' + n + ' does not match'); return null; } arr.set(a.array, o); o += a.array.length; }
      out.setAttribute(n, new Z.S.BufferAttribute(arr, a0.itemSize, a0.normalized));
    }
    if (useGroups) { let off = 0; list.forEach((g, i) => { const c = indexed ? g.index.count : g.attributes.position.count; out.addGroup(off, c, i); off += c; }); }
    return out;
  };
})();
