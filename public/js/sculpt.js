// Round 13: sculpting. A shape is a function that says how far a point is from its surface (negative inside). Shapes
// melt into each other, get carved, padded and creased, and nets() turns the result into one smooth skin with shared
// points, true normals and the darkening of its own folds. Bodies, clothes, faces and hands are made this way (human.js).
(() => {
  const Z = window.Z;
  const S = (Z.Sculpt = {});
  const sqrt = Math.sqrt, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor;

  // ---- joining and carving
  S.smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  S.smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };
  S.st = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // ---- shapes
  S.ell = (x, y, z, a, b, c) => { // an ellipsoid at the origin
    const X = x / a, Y = y / b, W = z / c, k0 = sqrt(X * X + Y * Y + W * W); if (k0 < 1e-4) return -min(a, b, c);
    const X1 = X / a, Y1 = Y / b, W1 = W / c; return k0 * (k0 - 1) / sqrt(X1 * X1 + Y1 * Y1 + W1 * W1);
  };
  S.cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => { // a rod between two points, thick ra at one end, rb at the other
    const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az;
    const t = max(0, min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
    const X = px - dx * t, Y = py - dy * t, W = pz - dz * t; return sqrt(X * X + Y * Y + W * W) - ra - (rb - ra) * t;
  };
  S.box = (x, y, z, a, b, c, r) => { // a box with rounded edges
    const X = abs(x) - a + r, Y = abs(y) - b + r, W = abs(z) - c + r, mx = max(X, 0), my = max(Y, 0), mz = max(W, 0);
    return sqrt(mx * mx + my * my + mz * mz) + min(max(X, Y, W), 0) - r;
  };
  S.tor = (x, y, z, R, r) => { const q = sqrt(x * x + z * z) - R; return sqrt(q * q + y * y) - r; };
  // a smooth curve through evenly spaced values; t 0..1
  S.curve = (v) => { const n = v.length - 1; return (t) => { t = max(0, min(1, t)) * n; const i = min(n - 1, floor(t)), f = t - i, p1 = v[i], p2 = v[i + 1], p0 = i ? v[i - 1] : p1, p3 = i + 2 <= n ? v[i + 2] : p2; return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0))); }; };
  // ---- smooth random lumps, -1..1
  const PR = new Uint8Array(512), VAL = new Float32Array(256);
  { let s = 1234567; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); for (let i = 0; i < 256; i++) { PR[i] = i; VAL[i] = rnd() * 2 - 1; } for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0, t = PR[i]; PR[i] = PR[j]; PR[j] = t; } for (let i = 0; i < 256; i++) PR[256 + i] = PR[i]; }
  const vn = (S.noise = (x, y, z) => {
    const ix = floor(x), iy = floor(y), iz = floor(z); let fx = x - ix, fy = y - iy, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const X = ix & 255, Y = iy & 255, W = iz & 255, X1 = (X + 1) & 255, Y1 = (Y + 1) & 255, W1 = (W + 1) & 255;
    const a = PR[PR[X] + Y], b = PR[PR[X1] + Y], c = PR[PR[X] + Y1], d = PR[PR[X1] + Y1];
    const l0 = VAL[PR[a + W]], l1 = VAL[PR[b + W]], l2 = VAL[PR[c + W]], l3 = VAL[PR[d + W]], h0 = VAL[PR[a + W1]], h1 = VAL[PR[b + W1]], h2 = VAL[PR[c + W1]], h3 = VAL[PR[d + W1]];
    const p = l0 + (l1 - l0) * fx, q = l2 + (l3 - l2) * fx, r = h0 + (h1 - h0) * fx, s = h2 + (h3 - h2) * fx, u = p + (q - p) * fy, v = r + (s - r) * fy; return u + (v - u) * fz;
  });
  S.fbm = (x, y, z) => vn(x, y, z) * 0.57 + vn(x * 2.03 + 7.1, y * 2.03, z * 2.03) * 0.29 + vn(x * 4.1, y * 4.1 + 3.3, z * 4.1) * 0.14;

  // ---- skin a shape. box: [x0, y0, z0, x1, y1, z1]; h: size of one patch; keep(x, y, z): false where nothing can be seen.
  // Only the blocks near the surface are looked at. A generator, so a long job can be spread over many frames.
  let GV = null, GS = null, GI = null;
  S.nets = function* (f, box, h, o = {}) {
    const [x0, y0, z0] = box, nx = Math.ceil((box[3] - x0) / h) + 1, ny = Math.ceil((box[4] - y0) / h) + 1, nz = Math.ceil((box[5] - z0) / h) + 1, N = nx * ny * nz, sy = nx, sz = nx * ny;
    let V, St, I;
    const take = () => { if (!GV || GV.length < N) { GV = new Float32Array(N); GS = new Uint8Array(N); GI = new Int32Array(N); } V = GV; St = GS; I = GI; GV = GS = GI = null; St.fill(0, 0, N); I.fill(-1, 0, N); };
    take();
    const BL = 4, R = h * BL * 0.866 * (o.slack || 1.5), act = []; let work = 0; const keep = o.keep;
    for (let k = 0; k < nz - 1; k += BL) {
      for (let j = 0; j < ny - 1; j += BL) for (let i = 0; i < nx - 1; i += BL) {
        const cx = x0 + (i + 2) * h, cy = y0 + (j + 2) * h, cz = z0 + (k + 2) * h; work++;
        if (keep && !keep(cx, cy, cz, R)) { continue; }
        const c = f(cx, cy, cz), i1 = min(nx - 1, i + BL), j1 = min(ny - 1, j + BL), k1 = min(nz - 1, k + BL);
        if (abs(c) > R) { if (c < 0) for (let kk = k; kk <= k1; kk++) for (let jj = j; jj <= j1; jj++) for (let ii = i; ii <= i1; ii++) { const q = ii + jj * sy + kk * sz; if (!St[q]) { St[q] = 1; V[q] = -1; } } continue; }
        act.push(i, j, k);
        for (let kk = k; kk <= k1; kk++) for (let jj = j; jj <= j1; jj++) for (let ii = i; ii <= i1; ii++) { const q = ii + jj * sy + kk * sz; if (St[q] !== 2) { St[q] = 2; V[q] = f(x0 + ii * h, y0 + jj * h, z0 + kk * h); work++; } }
      }
      if (work > 2500) { work = 0; yield; }
    }
    for (let q = 0; q < N; q++) if (!St[q]) V[q] = 1;
    // one point in every cell the surface passes through
    const P = []; let n = 0;
    for (let a = 0; a < act.length; a += 3) {
      const i1 = min(nx - 1, act[a] + BL), j1 = min(ny - 1, act[a + 1] + BL), k1 = min(nz - 1, act[a + 2] + BL);
      for (let k = act[a + 2]; k < k1; k++) for (let j = act[a + 1]; j < j1; j++) for (let i = act[a]; i < i1; i++) {
        const q = i + j * sy + k * sz, v0 = V[q], v1 = V[q + 1], v2 = V[q + sy], v3 = V[q + sy + 1], v4 = V[q + sz], v5 = V[q + sz + 1], v6 = V[q + sz + sy], v7 = V[q + sz + sy + 1];
        const m = (v0 < 0 ? 1 : 0) + (v1 < 0 ? 1 : 0) + (v2 < 0 ? 1 : 0) + (v3 < 0 ? 1 : 0) + (v4 < 0 ? 1 : 0) + (v5 < 0 ? 1 : 0) + (v6 < 0 ? 1 : 0) + (v7 < 0 ? 1 : 0);
        if (m === 0 || m === 8) continue;
        let sx = 0, syy = 0, szz = 0, c = 0, t;
        if (v0 < 0 !== v1 < 0) { t = v0 / (v0 - v1); sx += t; c++; } if (v2 < 0 !== v3 < 0) { t = v2 / (v2 - v3); sx += t; syy++; c++; } if (v4 < 0 !== v5 < 0) { t = v4 / (v4 - v5); sx += t; szz++; c++; } if (v6 < 0 !== v7 < 0) { t = v6 / (v6 - v7); sx += t; syy++; szz++; c++; }
        if (v0 < 0 !== v2 < 0) { t = v0 / (v0 - v2); syy += t; c++; } if (v1 < 0 !== v3 < 0) { t = v1 / (v1 - v3); syy += t; sx++; c++; } if (v4 < 0 !== v6 < 0) { t = v4 / (v4 - v6); syy += t; szz++; c++; } if (v5 < 0 !== v7 < 0) { t = v5 / (v5 - v7); syy += t; sx++; szz++; c++; }
        if (v0 < 0 !== v4 < 0) { t = v0 / (v0 - v4); szz += t; c++; } if (v1 < 0 !== v5 < 0) { t = v1 / (v1 - v5); szz += t; sx++; c++; } if (v2 < 0 !== v6 < 0) { t = v2 / (v2 - v6); szz += t; syy++; c++; } if (v3 < 0 !== v7 < 0) { t = v3 / (v3 - v7); szz += t; sx++; syy++; c++; }
        P.push(x0 + (i + sx / c) * h, y0 + (j + syy / c) * h, z0 + (k + szz / c) * h); I[q] = n++;
      }
    }
    // four neighbouring points make a patch wherever an edge crosses the surface
    const F = []; const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) F.push(a, c, b, a, d, c); else F.push(a, b, c, a, c, d); };
    for (let a = 0; a < act.length; a += 3) {
      const i1 = min(nx - 1, act[a] + BL), j1 = min(ny - 1, act[a + 1] + BL), k1 = min(nz - 1, act[a + 2] + BL);
      for (let k = act[a + 2]; k < k1; k++) for (let j = act[a + 1]; j < j1; j++) for (let i = act[a]; i < i1; i++) {
        const q = i + j * sy + k * sz; if (I[q] < 0) continue; const s = V[q] < 0;
        if (j && k && s !== V[q + 1] < 0) quad(I[q], I[q - sy], I[q - sy - sz], I[q - sz], !s);
        if (i && k && s !== V[q + sy] < 0) quad(I[q], I[q - sz], I[q - sz - 1], I[q - 1], !s);
        if (i && j && s !== V[q + sz] < 0) quad(I[q], I[q - 1], I[q - 1 - sy], I[q - sy], !s);
      }
    }
    if (!GV || GV.length < V.length) { GV = V; GS = St; GI = I; }
    yield;
    // settle every point on the true surface, read its normal there, and see how closed in it is
    const pos = new Float32Array(P), nor = new Float32Array(n * 3), ao = new Float32Array(n), e = (o.eps || 0.45) * h, A = o.ao || [0.012, 0.035, 0.08];
    for (let i = 0; i < n; i++) {
      let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], gx = 0, gy = 0, gz = 0;
      for (let it = 0; it < 2; it++) {
        const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
        gx = a - b - c + d; gy = c + d - a - b; gz = b + d - a - c; const l = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l;
        if (it) break; const v = max(-h, min(h, (a + b + c + d) * 0.25)); x -= gx * v; y -= gy * v; z -= gz * v;
      }
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nor[i * 3] = gx; nor[i * 3 + 1] = gy; nor[i * 3 + 2] = gz;
      const g = o.aoF || f; let oc = 0; for (let q = 0; q < 3; q++) { const u = A[q]; oc += max(0, 1 - g(x + gx * u, y + gy * u, z + gz * u) / u) * (q === 1 ? 0.4 : 0.3); }
      ao[i] = max(0.12, 1 - oc * 0.95);
      if ((i & 255) === 255) yield;
    }
    return { n, pos, nor, ao, idx: F };
  };
  S.run = (g) => { let r; do r = g.next(); while (!r.done); return r.value; };
})();
