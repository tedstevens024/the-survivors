// Procedural texture factory: every surface in the game is painted here at load time.
(() => {
  const Z = window.Z;
  const { clamp, lerp, smooth, fbm, ridge, N1, N2, N3, rng } = Z;

  function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // Run a per-pixel painter. fill(u, v, x, y, out) writes rgba 0..1 into out; returns {canvas, height}
  function paint(w, h, fill, wantHeight) {
    const c = canvasOf(w, h), ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h), d = img.data;
    const H = wantHeight ? new Float32Array(w * h) : null;
    const o = [0, 0, 0, 1, 0];
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        o[3] = 1; o[4] = 0;
        fill(x / w, v, x, y, o);
        const i = (y * w + x) * 4;
        d[i] = clamp(o[0], 0, 1) * 255; d[i + 1] = clamp(o[1], 0, 1) * 255; d[i + 2] = clamp(o[2], 0, 1) * 255; d[i + 3] = clamp(o[3], 0, 1) * 255;
        if (H) H[y * w + x] = o[4];
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: c, height: H, w, h };
  }

  function normalFrom(p, strength) {
    const { w, h, height: H } = p;
    const c = canvasOf(w, h), ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h), d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const l = H[y * w + ((x - 1 + w) % w)], r = H[y * w + ((x + 1) % w)];
      const t = H[((y - 1 + h) % h) * w + x], b = H[((y + 1) % h) * w + x];
      let nx = (l - r) * strength, ny = (t - b) * strength, nz = 1;
      const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
      const i = (y * w + x) * 4;
      // Pack true normalized relief height into alpha channel for razor-sharp GPU Parallax Occlusion Mapping (POM)!
      d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = clamp(H[y * w + x], 0, 1) * 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function tex(canvas, srgb = true, rx = 1, ry = 1) {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Z.maxAniso || 4;
    return t;
  }
  const mix3 = (o, a, b, t) => { o[0] = lerp(a[0], b[0], t); o[1] = lerp(a[1], b[1], t); o[2] = lerp(a[2], b[2], t); };
  const hex3 = h => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  // cellular (worley-ish) distance for pebbles/blotches, tileable at period P
  const mfloor = Math.floor, msin = Math.sin, msqrt = Math.sqrt; // local aliases keep cell() fast in every host
  function cell(u, v, P, seed = 1) {
    const x = u * P, y = v * P, xi = mfloor(x), yi = mfloor(y);
    let best = 9, best2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j;
      const wx = ((cx % P) + P) % P, wy = ((cy % P) + P) % P;
      const hsh = msin(wx * 127.1 + wy * 311.7 + seed * 74.7) * 43758.5453;
      const fx = hsh - mfloor(hsh), hs2 = msin(wx * 269.5 + wy * 183.3 + seed * 12.9) * 43758.5453, fy = hs2 - mfloor(hs2);
      const dx = cx + fx - x, dy = cy + fy - y, dd = msqrt(dx * dx + dy * dy);
      if (dd < best) { best2 = best; best = dd; id = fx; } else if (dd < best2) best2 = dd;
    }
    return [best, best2, id];
  }

  const T = {};
  const jobs = [];
  const job = (name, fn) => jobs.push([name, fn]);

  // ---------- ground: HD 512px lush woodland grass + GPU GLSL multi-layer splatting & close-up micro-normals ----------
  job('ground', () => {
    const grassA = hex3(0x324621), grassB = hex3(0x4c5d2c), moss = hex3(0x283a1d), dry = hex3(0x6b603c), soil = hex3(0x372c21), soilD = hex3(0x231b13), stone = hex3(0x68655e);
    const p = paint(512, 512, (u, v, x, y, o) => {
      const macro = fbm(u * 4, v * 4, 4, N1, 4);
      const mid = fbm(u * 14, v * 14, 3, N3, 14);
      const soilMask = smooth(0.58, 0.74, macro) * 0.72;
      const g = N2(u * 192, v * 192, 192), g2 = N3(u * 384, v * 96, 384), g3 = N1(u * 96, v * 384, 96);
      const blades = Math.max(g2, g3 * 0.92);
      mix3(o, grassA, grassB, mid);
      mix3(o, o, moss, smooth(0.52, 0.78, fbm(u * 8 + 3, v * 8 + 1, 3, N2, 8)) * 0.45);
      mix3(o, o, dry, smooth(0.62, 0.86, g) * 0.48);
      const bladeLit = smooth(0.52, 0.94, blades);
      o[0] *= 0.78 + bladeLit * 0.44; o[1] *= 0.80 + bladeLit * 0.48; o[2] *= 0.76 + bladeLit * 0.30;
      // Subtle organic soil earth & embedded river-pebble flecks
      const sc = [0, 0, 0]; mix3(sc, soil, soilD, fbm(u * 36, v * 36, 3, N2, 36));
      mix3(o, o, sc, soilMask);
      const grain = N1(u * 256, v * 256, 256);
      const peb = smooth(0.86, 0.94, N2(u * 64, v * 64, 64)) * smooth(0.5, 0.8, N3(u * 128, v * 128, 128));
      const pebC = [0, 0, 0]; mix3(pebC, stone, soilD, 0.25 + grain * 0.45);
      mix3(o, o, pebC, peb * (0.28 + soilMask * 0.72));
      const hgt = lerp(blades * 0.55 + g * 0.28 + grain * 0.14, fbm(u * 40, v * 40, 3, N2, 40) * 0.55 + grain * 0.2, soilMask) + peb * 0.85;
      o[4] = hgt;
    }, true);
    T.ground = tex(p.canvas, true, 1, 1);
    T.groundN = tex(normalFrom(p, 5.2), false, 1, 1);
  });


  // ---------- round 13: the ground up close, in four kinds that mix: turf, fallen leaves, bare earth, moss and clover ----------
  // Every blade, leaf, twig and stone is drawn as itself, once for colour and once for height, so light and the grass
  // growing out of it have something real to sit on. Each picture covers 2.6 m and repeats without a seam.
  const GN = 1024;
  function groundPair(seed, base) {
    const col = canvasOf(GN, GN), hgt = canvasOf(GN, GN), a = col.getContext('2d'), b = hgt.getContext('2d', { willReadFrequently: true }), r = rng(seed);
    const p = paint(GN / 2, GN / 2, base, true), hc = canvasOf(GN / 2, GN / 2), hx = hc.getContext('2d'), im = hx.createImageData(GN / 2, GN / 2);
    for (let i = 0; i < p.height.length; i++) { const v = clamp(p.height[i], 0, 1) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } hx.putImageData(im, 0, 0);
    a.imageSmoothingEnabled = b.imageSmoothingEnabled = true; a.drawImage(p.canvas, 0, 0, GN, GN); b.drawImage(hc, 0, 0, GN, GN);
    a.lineCap = b.lineCap = 'round';
    const css = (q, k = 1) => `rgb(${clamp(q[0] * k * 255, 0, 255) | 0},${clamp(q[1] * k * 255, 0, 255) | 0},${clamp(q[2] * k * 255, 0, 255) | 0})`, grey = (h) => { const v = clamp(h, 0, 1) * 255 | 0; return `rgb(${v},${v},${v})`; };
    // draw fn(ctx) at (x, y), and again on the other side wherever it hangs over an edge
    const put = (x, y, rad, fnA, fnB) => { for (const dx of x < rad ? [0, GN] : x > GN - rad ? [0, -GN] : [0]) for (const dy of y < rad ? [0, GN] : y > GN - rad ? [0, -GN] : [0]) { a.setTransform(1, 0, 0, 1, x + dx, y + dy); fnA(a); b.setTransform(1, 0, 0, 1, x + dx, y + dy); fnB(b); } };
    const blade = (x, y, ang, len, w, c, h) => { const bend = (r() - 0.5) * 0.9, mx = Math.cos(ang) * len * 0.5, my = Math.sin(ang) * len * 0.5, ex = Math.cos(ang + bend) * len, ey = Math.sin(ang + bend) * len;
      const f = (ctx, st, lw) => { ctx.strokeStyle = st; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke(); };
      put(x, y, len + 4, (ctx) => { f(ctx, css(c, 0.62), w); ctx.translate(0.4, -0.6); f(ctx, css(c), w * 0.55); }, (ctx) => f(ctx, grey(h), w)); };
    const stone = (x, y, rad, c, h) => { const n = 9, pts = []; for (let i = 0; i < n; i++) { const t = i / n * 6.283, q = rad * (0.75 + r() * 0.4); pts.push([Math.cos(t) * q * 1.15, Math.sin(t) * q * 0.9]); }
      const path = (ctx, k) => { ctx.beginPath(); pts.forEach(([px, py], i) => { const [qx, qy] = pts[(i + 1) % n]; if (!i) ctx.moveTo((px + qx) / 2 * k, (py + qy) / 2 * k); const [sx, sy] = pts[(i + 2) % n]; ctx.quadraticCurveTo(qx * k, qy * k, (qx + sx) / 2 * k, (qy + sy) / 2 * k); }); ctx.closePath(); };
      put(x, y, rad * 1.6, (ctx) => { ctx.fillStyle = 'rgba(8,6,4,0.30)'; ctx.translate(rad * 0.10, rad * 0.13); path(ctx, 1.03); ctx.fill(); ctx.translate(-rad * 0.10, -rad * 0.13); const gr = ctx.createRadialGradient(-rad * 0.32, -rad * 0.36, rad * 0.08, 0, 0, rad * 1.12); gr.addColorStop(0, css(c, 1.08)); gr.addColorStop(0.55, css(c, 0.96)); gr.addColorStop(1, css(c, 0.66)); ctx.fillStyle = gr; path(ctx, 1); ctx.fill(); if (rad > 5) for (let q = 0; q < rad * 1.6; q++) { ctx.fillStyle = css(c, q & 1 ? 0.78 : 1.18); ctx.fillRect(((q * 7.3) % 1.3 - 0.65) * rad, ((q * 3.7) % 1.1 - 0.55) * rad, 1, 1); } },
        (ctx) => { for (let k = 0; k < 4; k++) { ctx.fillStyle = grey(h * (0.55 + k * 0.15)); path(ctx, 1 - k * 0.2); ctx.fill(); } }); };
    const twig = (x, y, len, w) => { const ang = r() * 6.283, k1 = ang + (r() - 0.5) * 0.7, c = [0.24 + r() * 0.1, 0.19 + r() * 0.06, 0.14], x1 = Math.cos(ang) * len * 0.55, y1 = Math.sin(ang) * len * 0.55, x2 = x1 + Math.cos(k1) * len * 0.45, y2 = y1 + Math.sin(k1) * len * 0.45, x3 = x1 + Math.cos(ang + 0.9) * len * 0.22, y3 = y1 + Math.sin(ang + 0.9) * len * 0.22;
      const f = (ctx, st, lw) => { ctx.strokeStyle = st; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.moveTo(x1, y1); ctx.lineTo(x3, y3); ctx.stroke(); };
      put(x, y, len + 5, (ctx) => { ctx.translate(1.5, 2); f(ctx, 'rgba(6,5,3,0.5)', w * 1.3); ctx.translate(-1.5, -2); f(ctx, css(c, 0.75), w); ctx.translate(-0.3, -0.7); f(ctx, css(c, 1.35), w * 0.4); }, (ctx) => f(ctx, grey(0.95), w)); };
    const done = (key, strength) => {
      a.setTransform(1, 0, 0, 1, 0, 0); b.setTransform(1, 0, 0, 1, 0, 0);
      const d = b.getImageData(0, 0, GN, GN).data, nc = canvasOf(GN, GN), nx = nc.getContext('2d'), im2 = nx.createImageData(GN, GN), o = im2.data, at = (x, y) => d[(((y + GN) & (GN - 1)) * GN + ((x + GN) & (GN - 1))) * 4];
      for (let y = 0; y < GN; y++) for (let x = 0; x < GN; x++) { const k = strength / 255, dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y - 1) - at(x, y + 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * GN + x) * 4; o[i] = (dx / l * 0.5 + 0.5) * 255; o[i + 1] = (dy / l * 0.5 + 0.5) * 255; o[i + 2] = d[i]; o[i + 3] = 255; } // blue: height
      nx.putImageData(im2, 0, 0); T[key] = tex(col, true); T[key + 'N'] = tex(nc, false);
    };
    return { a, b, r, put, blade, stone, twig, done, css, grey };
  }
  const earth = (o, u, v, dark, light, h0) => { const n = fbm(u * 6, v * 6, 5, N1, 6), f = fbm(u * 40, v * 40, 3, N2, 40), g = N3(u * 256, v * 256, 256), c = cell(u, v, 60, 3); mix3(o, dark, light, clamp(n * 0.7 + f * 0.45 - 0.12, 0, 1)); const k = 0.86 + g * 0.28; o[0] *= k; o[1] *= k; o[2] *= k; o[4] = h0 * (n * 0.4 + f * 0.4 + g * 0.12 + smooth(0.5, 0.1, c[0]) * 0.18); };
  job('gTurf', () => {
    const G = groundPair(311, (u, v, x, y, o) => earth(o, u, v, [0.13, 0.11, 0.075], [0.25, 0.21, 0.145], 0.35)), { r } = G;
    for (let i = 0; i < 26000; i++) { const t = i / 26000, x = r() * GN, y = r() * GN, clump = fbm(x / GN * 5, y / GN * 5, 3, N2, 5); if (clump < 0.36 && r() < 0.6) continue;
      const q = r(), c = q < 0.14 ? [0.56, 0.49, 0.30] : q < 0.24 ? [0.45, 0.40, 0.24] : [0.24 + r() * 0.13 + clump * 0.06, 0.33 + r() * 0.13, 0.13 + r() * 0.07], k = 0.55 + t * 0.62;
      G.blade(x, y, r() * 6.283, 14 + r() * 30, 1.3 + r() * 1.7, [c[0] * k, c[1] * k, c[2] * k], 0.3 + t * 0.65); }
    for (let i = 0; i < 26; i++) G.twig(r() * GN, r() * GN, 20 + r() * 40, 1.6 + r() * 1.4);
    G.done('gTurf', 3.2);
  });
  job('gLitter', () => {
    const G = groundPair(733, (u, v, x, y, o) => earth(o, u, v, [0.115, 0.085, 0.06], [0.21, 0.16, 0.11], 0.3)), { r, put, css, grey } = G;
    const PAL = [[0.46, 0.31, 0.17], [0.55, 0.38, 0.2], [0.38, 0.26, 0.16], [0.6, 0.46, 0.27], [0.5, 0.27, 0.13], [0.33, 0.25, 0.17], [0.43, 0.37, 0.24]];
    const needles = (n, t) => { for (let i = 0; i < n; i++) { const c = r() < 0.6 ? [0.44, 0.3, 0.17] : [0.34, 0.25, 0.15]; G.blade(r() * GN, r() * GN, r() * 6.283, 16 + r() * 18, 1.1 + r() * 0.6, c, 0.3 + t * 0.5); } };
    needles(3000, 0);
    for (let i = 0; i < 2600; i++) { const t = i / 2600, L = 13 + r() * 21, W = L * (0.36 + r() * 0.26), rot = r() * 6.283, c = PAL[(r() * PAL.length) | 0], k = 0.6 + t * 0.55, lob = r() < 0.55 ? 0 : 0.35, curl = 0.3 + r() * 0.7;
      const shape = (ctx, s) => { ctx.beginPath(); const n = 22; for (let j = 0; j <= n; j++) { const q = j / n * 2, up = q <= 1 ? 1 : -1, f = q <= 1 ? q : 2 - q, wd = Math.sin(Math.pow(f, 0.85) * Math.PI) * W * 0.5 * (1 - lob * 0.5 + lob * Math.abs(Math.sin(f * 11))) * s; ctx.lineTo((f - 0.5) * L * s, wd * up); } ctx.closePath(); };
      put(r() * GN, r() * GN, L, (ctx) => { ctx.rotate(rot); ctx.fillStyle = 'rgba(8,5,3,0.5)'; ctx.translate(1.2, 1.8); shape(ctx, 1.04); ctx.fill(); ctx.translate(-1.2, -1.8); ctx.fillStyle = css(c, k * 0.82); shape(ctx, 1); ctx.fill(); ctx.save(); ctx.clip(); ctx.fillStyle = css(c, k * 1.12); ctx.fillRect(-L, -W, L * 2, W); ctx.restore(); ctx.strokeStyle = css(c, k * 0.55); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-L * 0.62, 0); ctx.lineTo(L * 0.48, 0); for (let j = -2; j < 4; j++) { ctx.moveTo(j * L * 0.11, 0); ctx.lineTo(j * L * 0.11 + L * 0.1, W * 0.3); ctx.moveTo(j * L * 0.11, 0); ctx.lineTo(j * L * 0.11 + L * 0.1, -W * 0.3); } ctx.stroke(); },
        (ctx) => { ctx.rotate(rot); ctx.fillStyle = grey(0.35 + t * 0.5); shape(ctx, 1); ctx.fill(); ctx.fillStyle = grey(0.35 + t * 0.5 - 0.12 * curl); shape(ctx, 0.62); ctx.fill(); }); }
    needles(900, 1); for (let i = 0; i < 70; i++) G.twig(r() * GN, r() * GN, 24 + r() * 80, 2 + r() * 3);
    G.done('gLitter', 3.4);
  });
  job('gDirt', () => {
    const G = groundPair(977, (u, v, x, y, o) => { earth(o, u, v, [0.21, 0.165, 0.115], [0.40, 0.33, 0.245], 0.55); const cr = smooth(0.93, 0.985, ridge(u * 7, v * 7, 3, N2, 7)) * smooth(0.45, 0.65, fbm(u * 3, v * 3, 3, N3, 3)); o[0] *= 1 - cr * 0.45; o[1] *= 1 - cr * 0.45; o[2] *= 1 - cr * 0.45; o[4] -= cr * 0.12; }), { r } = G;
    for (let i = 0; i < 2600; i++) { const rad = 1.4 + Math.pow(r(), 5) * 17, g = 0.215 + r() * 0.165, w = 0.025 + r() * 0.055; G.stone(r() * GN, r() * GN, rad, [g + w, g + w * 0.4, g - w * 0.5], 0.5 + Math.min(0.5, rad * 0.045)); }
    for (let i = 0; i < 420; i++) G.blade(r() * GN, r() * GN, r() * 6.283, 14 + r() * 26, 1.2 + r(), [0.55, 0.47, 0.31], 0.72);
    for (let i = 0; i < 22; i++) G.twig(r() * GN, r() * GN, 20 + r() * 46, 1.6 + r() * 1.8);
    G.done('gDirt', 3.0);
  });
  job('gMoss', () => {
    const G = groundPair(1231, (u, v, x, y, o) => { earth(o, u, v, [0.12, 0.12, 0.065], [0.21, 0.23, 0.11], 0.4); }), { r, put, css, grey } = G;
    for (let i = 0; i < 9000; i++) { const t = i / 9000, x = r() * GN, y = r() * GN, m = fbm(x / GN * 7, y / GN * 7, 4, N1, 7), k = 0.6 + t * 0.6, rad = 2 + r() * 5, c = [0.22 + m * 0.12, 0.3 + m * 0.13, 0.1 + m * 0.04]; put(x, y, rad, (ctx) => { ctx.fillStyle = css(c, k); ctx.beginPath(); ctx.arc(0, 0, rad, 0, 6.283); ctx.fill(); }, (ctx) => { ctx.fillStyle = grey(0.25 + t * 0.35 + m * 0.25); ctx.beginPath(); ctx.arc(0, 0, rad, 0, 6.283); ctx.fill(); }); }
    for (let i = 0; i < 1500; i++) { const t = i / 1500, x = r() * GN, y = r() * GN; if (fbm(x / GN * 4 + 2, y / GN * 4, 3, N3, 4) < 0.5) continue; const s = 5 + r() * 5, rot = r() * 6.283, c = [0.2 + r() * 0.05, 0.36 + r() * 0.09, 0.15], k = 0.7 + t * 0.5;
      const leaf3 = (ctx, st, q) => { ctx.fillStyle = st; for (let j = 0; j < 3; j++) { const g = rot + j * 2.094; ctx.beginPath(); ctx.ellipse(Math.cos(g) * s * 0.72, Math.sin(g) * s * 0.72, s * 0.66 * q, s * 0.52 * q, g, 0, 6.283); ctx.fill(); } };
      put(x, y, s * 2, (ctx) => { ctx.translate(1, 1.6); leaf3(ctx, 'rgba(5,8,3,0.5)', 1.06); ctx.translate(-1, -1.6); leaf3(ctx, css(c, k * 0.78), 1); leaf3(ctx, css(c, k * 1.15), 0.62); }, (ctx) => { leaf3(ctx, grey(0.6 + t * 0.35), 1); }); }
    for (let i = 0; i < 1600; i++) G.blade(r() * GN, r() * GN, r() * 6.283, 12 + r() * 24, 1.2 + r() * 1.2, r() < 0.3 ? [0.5, 0.43, 0.27] : [0.3, 0.39, 0.17], 0.85);
    G.done('gMoss', 2.6);
  });

  // ---------- barn wood: red paint peeling off grey boards ----------
  function wideBoards(paintCol, peelAmt, boardsN, seed) {
    const r = rng(seed);
    const shades = Array.from({ length: boardsN }, () => 0.75 + r() * 0.35);
    const wood = hex3(0x7a6a58), woodD = hex3(0x3b3027), paintC = hex3(paintCol || 0x000000);
    return paint(512, 512, (u, v, x, y, o) => {
      const bx = u * boardsN, bi = Math.floor(bx), bf = bx - bi;
      const gap = smooth(0.0, 0.035, bf) * smooth(1.0, 0.965, bf);
      const grain = Math.sin((u * 90 + fbm(u * 6, v * 2, 3, N2, 6) * 7 + bi * 3.1) * 6.0) * 0.5 + 0.5;
      const knot = smooth(0.12, 0.0, Math.hypot((bf - 0.5) * 0.7, ((v * 3 + bi * 0.37) % 1) - 0.5)) * (bi % 3 === 0 ? 1 : 0);
      const s = shades[bi % boardsN];
      mix3(o, woodD, wood, (0.45 + grain * 0.35 + fbm(u * 64, v * 8, 3, N1, 64) * 0.3) * s);
      o[0] *= 1 - knot * 0.5; o[1] *= 1 - knot * 0.5; o[2] *= 1 - knot * 0.5;
      let h = grain * 0.25 + gap * 0.6 - knot * 0.3;
      if (paintCol != null) {
        const pm = fbm(u * 8 + bi, v * 8, 4, N3, 8);
        const painted = smooth(peelAmt, peelAmt + 0.04, pm);
        const edge = smooth(peelAmt - 0.02, peelAmt, pm) - painted;
        const pc = [0, 0, 0]; mix3(pc, paintC, [paintC[0] * 0.6, paintC[1] * 0.6, paintC[2] * 0.6], fbm(u * 24, v * 24, 3, N2, 24));
        mix3(o, o, pc, painted * 0.95);
        o[0] *= 1 - edge * 0.5; o[1] *= 1 - edge * 0.5; o[2] *= 1 - edge * 0.5;
        h += painted * 0.15;
      }
      // grime towards the bottom (v=1 is bottom of the image)
      const grime = smooth(0.6, 1.0, v) * (0.5 + fbm(u * 10, v * 10, 3, N1, 10) * 0.6);
      o[0] *= 1 - grime * 0.45; o[1] *= 1 - grime * 0.4; o[2] *= 1 - grime * 0.45;
      o[0] *= gap * 0.85 + 0.15; o[1] *= gap * 0.85 + 0.15; o[2] *= gap * 0.85 + 0.15;
      const nail = smooth(0.012, 0.004, Math.hypot(bf - 0.5, ((v * 2) % 1) - 0.12) / boardsN * 6);
      mix3(o, o, [0.12, 0.1, 0.09], nail);
      o[4] = h;
    }, true);
  }
  // sawn planks running up the picture: boardsN across, each with its own tone, run of grain, ends and nails
  function boards(paintCol, peelAmt, boardsN, seed, o2 = {}) {
    const N = o2.size || 1024, hs = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7 + seed) * 43758.5453; return q - Math.floor(q); }, wood = o2.wood || [0.55, 0.475, 0.385], woodD = o2.dark || [0.27, 0.215, 0.165], pc0 = hex3(paintCol || 0), W = 2200 / boardsN; // W: board width in mm
    return paint(N, N, (u, v, x, y, o) => {
      const bx = u * boardsN, bi = Math.floor(bx) % boardsN, bf = bx - Math.floor(bx), off = hs(bi, 1), ev = (v + off) % 1, piece = o2.ends ? (ev < 0.46 ? 1 : 2) : 0, id = hs(bi + piece * 17, 5), id2 = hs(bi + piece * 31, 9);
      const e = Math.min(bf, 1 - bf) * W, end = o2.ends ? Math.min(Math.abs(ev - 0.46), ev, 1 - ev) * 2200 : 99, gap = smooth(1.0, 2.6, Math.min(e, end));
      const w = fbm(u * boardsN * 1.0 + id * 9, v * 3, 3, N2, 64), gr = fbm(u * 210 + w * 9, v * 5 + id * 7, 3, N1, 210), ring = Math.sin((bf * (5 + id * 5) + w * 7 + id2 * 9) * 6.283) * 0.5 + 0.5, fine = N3(u * 700, v * 26, 700);
      const kx = (bf - 0.3 - id * 0.4) * W, ky = (((v * 2 + id2 * 3) % 1) - 0.5) * 1100, kd = Math.hypot(kx, ky * 0.62), knot = id > 0.62 ? smooth(13, 7, kd) : 0, halo = id > 0.62 ? smooth(40, 12, kd) : 0;
      const t = clamp(0.62 + (id - 0.5) * 0.4 + (gr - 0.5) * 0.7 + (ring - 0.5) * 0.22 + (fine - 0.5) * 0.16 - halo * 0.16, 0, 1.15); mix3(o, woodD, wood, t); mix3(o, o, [0.16, 0.11, 0.075], knot * 0.75);
      let h = 0.6 + (gr - 0.5) * 0.24 + (fine - 0.5) * 0.08 + (id2 - 0.5) * 0.1 - knot * 0.08;
      if (paintCol != null) { const pm = fbm(u * 60 + id * 3, v * 5, 4, N3, 60) * 0.58 + fbm(u * 150, v * 14, 2, N1, 150) * 0.18 + fbm(u * 4, v * 3, 3, N2, 4) * 0.20 + (id - 0.5) * 0.10 + 0.03 + (gr - 0.5) * 0.12, on = smooth(peelAmt, peelAmt + 0.012, pm), lip = smooth(peelAmt + 0.05, peelAmt + 0.012, pm) * on, k = 0.82 + fbm(u * 7, v * 7, 4, N1, 7) * 0.4 + (id - 0.5) * 0.1; mix3(o, o, [pc0[0] * k, pc0[1] * k, pc0[2] * k], on * 0.97); o[0] += lip * 0.05; o[1] += lip * 0.05; o[2] += lip * 0.05; h += on * 0.14 + lip * 0.07; }
      const ny = (v * (o2.ends ? 1 : 3)) % 1, nail = o2.ends ? smooth(3.6, 2.4, Math.hypot(Math.min(Math.abs(bf - 0.18), Math.abs(bf - 0.82)) * W, end - 16)) : smooth(3.8, 2.6, Math.hypot(Math.min(Math.abs(bf - 0.2), Math.abs(bf - 0.8)) * W, (ny - 0.5) * 733)); mix3(o, o, [0.17, 0.12, 0.1], nail * 0.85);
      const rust = o2.ends ? 0 : smooth(3, 1, Math.min(Math.abs(bf - 0.2), Math.abs(bf - 0.8)) * W) * smooth(0.5, 0.52, ny) * smooth(0.75, 0.52, ny); mix3(o, o, [0.3, 0.18, 0.11], rust * 0.35);
      const dirt = smooth(0.45, 0.8, fbm(u * 3, v * 3, 4, N1, 3)) * 0.28; o[0] *= 1 - dirt; o[1] *= 1 - dirt; o[2] *= 1 - dirt; const g = 0.2 + 0.8 * gap; o[0] *= g; o[1] *= g; o[2] *= g;
      o[4] = h * gap;
    }, true);
  }
  // weatherboard: long boards laid level, each lapping the one below, paint flaking along the grain
  function lapped(seed) {
    const R = 18, hs = (a) => { const q = Math.sin(a * 127.1 + seed) * 43758.5453; return q - Math.floor(q); };
    return paint(1024, 1024, (u, v, x, y, o) => {
      const ry = v * R, ri = Math.floor(ry) % R, rf = ry - Math.floor(ry), id = hs(ri + 1), jo = (u + id) % 1, joint = smooth(0.0016, 0.0006, Math.min(jo, 1 - jo)), gr = fbm(u * 6 + id * 5, v * 260, 3, N1, 260), fine = N3(u * 30, v * 620, 620);
      const pm = fbm(u * 7, v * 40, 4, N2, 40) * 0.62 + fbm(u * 3 + 1, v * 3, 4, N3, 3) * 0.38 + (gr - 0.5) * 0.14 - smooth(0.55, 1, rf) * 0.085 - (id - 0.5) * 0.05, on = smooth(0.335, 0.349, pm), lip = smooth(0.385, 0.349, pm) * on; // paint: thinnest along the drip edge
      mix3(o, [0.40, 0.355, 0.30], [0.60, 0.55, 0.47], clamp(0.5 + (gr - 0.5) * 1.2 + (fine - 0.5) * 0.3, 0, 1)); const k = 0.83 + (id - 0.5) * 0.06 + (fbm(u * 9, v * 9, 4, N1, 9) - 0.5) * 0.16; mix3(o, o, [k, k * 0.985, k * 0.95], on * 0.97);
      const sh = smooth(0.0, 0.085, rf), drip = smooth(0.55, 0.85, fbm(u * 60, v * 1.5, 3, N3, 60)) * 0.16 + smooth(0.5, 0.85, fbm(u * 4, v * 4, 4, N3, 4)) * 0.18; const d = (0.42 + 0.58 * sh) * (1 - drip) * (1 - joint * 0.5); o[0] *= d; o[1] *= d; o[2] *= d * (1 - drip * 0.15);
      o[4] = 0.25 + rf * 0.55 + on * 0.05 + lip * 0.03 + (gr - 0.5) * 0.05 - joint * 0.25;
    }, true);
  }
  job('barn', () => { const p = boards(0x6e362a, 0.385, 11, 11); T.barn = tex(p.canvas); T.barnN = tex(normalFrom(p, 2.6), false); });
  job('wood', () => { const p = boards(null, 0, 14, 23); T.wood = tex(p.canvas); T.woodN = tex(normalFrom(p, 2.4), false); });
  job('floor', () => { const p = boards(null, 0, 18, 67, { ends: true, wood: [0.62, 0.45, 0.29], dark: [0.29, 0.185, 0.11] }); T.floor = tex(p.canvas); T.floorN = tex(normalFrom(p, 1.8), false); });
  job('clap', () => { const p = lapped(5); T.clap = tex(p.canvas); T.clapN = tex(normalFrom(p, 5.0), false); });

  // ---------- crate: framed boards with a diagonal brace ----------
  job('crate', () => {
    const base = wideBoards(null, 0, 4, 41);
    const c = canvasOf(512, 512), ctx = c.getContext('2d');
    ctx.drawImage(base.canvas, 0, 0);
    const H = new Float32Array(base.height);
    const frame = (x, y, w, h) => {
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      ctx.translate(x + w / 2, y + h / 2); ctx.rotate(w > h ? 0 : Math.PI / 2);
      ctx.drawImage(base.canvas, -256, -256); ctx.restore();
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, y + h - 3, w, 3);
      ctx.fillStyle = 'rgba(255,240,220,0.08)'; ctx.fillRect(x, y, w, 2);
      for (let yy = Math.max(0, y | 0); yy < Math.min(512, y + h); yy++) for (let xx = Math.max(0, x | 0); xx < Math.min(512, x + w); xx++) H[yy * 512 + xx] = 1.4 + base.height[yy * 512 + xx] * 0.3;
    };
    frame(0, 0, 512, 56); frame(0, 456, 512, 56); frame(0, 0, 56, 512); frame(456, 0, 56, 512);
    // diagonal brace
    ctx.save(); ctx.translate(256, 256); ctx.rotate(-Math.PI / 4);
    ctx.beginPath(); ctx.rect(-340, -30, 680, 60); ctx.clip(); ctx.drawImage(base.canvas, -256, -256);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-340, 27, 680, 3); ctx.restore();
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) { const dd = Math.abs((x - 256) + (y - 256)) / Math.SQRT2; if (dd < 30 && x > 50 && x < 462 && y > 50 && y < 462) H[y * 512 + x] = 1.3; }
    // nails
    ctx.fillStyle = '#1c1714';
    [[28, 28], [484, 28], [28, 484], [484, 484], [256, 28], [256, 484], [28, 256], [484, 256]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); });
    T.crate = tex(c); T.crateN = tex(normalFrom({ w: 512, h: 512, height: H }, 4), false);
  });

  // ---------- bark (HD 512px deeply furrowed timber bark with moss & micro fissures) ----------
  job('bark', () => {
    const p = paint(512, 512, (u, v, x, y, o) => {
      const r1 = ridge(u * 10, v * 2.5, 4, N2, 10);
      const r2 = ridge(u * 26, v * 6, 3, N3, 26);
      const n = fbm(u * 24, v * 12, 3, N1, 24);
      const plate = smooth(0.35, 0.78, r1);
      const c = 0.065 + plate * 0.13 + r2 * 0.055 + n * 0.05;
      o[0] = c * 1.14; o[1] = c * 0.94; o[2] = c * 0.76;
      const moss = smooth(0.56, 0.74, fbm(u * 5, v * 5, 4, N3, 5)) * 0.62;
      mix3(o, o, [0.14, 0.21, 0.09], moss);
      o[4] = plate * 1.15 + r2 * 0.45 + n * 0.2;
    }, true);
    T.bark = tex(p.canvas, true, 1, 3); T.barkN = tex(normalFrom(p, 7.6), false, 1, 3);
  });

  // ---------- foliage (overhaul 9): one picture with 16 sprays, each a twig with its own leaves ----------
  // rows: oak x3 + a bare twig; maple x3 + a bush; birch x3 + a solid spot (for shadows of wood); pine x2, spruce x2
  job('foliage', () => {
    const N = 2048, C = 512, col = canvasOf(N, N), nor = canvasOf(N, N), a = col.getContext('2d'), b = nor.getContext('2d'), r = rng(4711);
    b.fillStyle = 'rgb(128,128,255)'; b.fillRect(0, 0, N, N); const both = (f) => { f(a); f(b); }, rgb = (q) => `rgb(${q.map(v => clamp(Math.round(v), 0, 255)).join(',')})`;
    const ncol = (nx, ny) => { const l = Math.hypot(nx, ny, 1); return rgb([(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255]); };
    // leaf outlines, half of each (foot at 0,0, tip at 1,0; y is the width)
    const SHAPES = {
      oak: [[0, 0], [0.10, 0.03], [0.20, 0.13], [0.27, 0.09], [0.38, 0.22], [0.45, 0.13], [0.58, 0.27], [0.65, 0.16], [0.78, 0.24], [0.86, 0.12], [0.95, 0.10], [1, 0]],
      maple: [[0, 0], [0.06, 0.02], [0.02, 0.24], [0.16, 0.22], [0.14, 0.44], [0.30, 0.34], [0.40, 0.50], [0.46, 0.30], [0.58, 0.32], [0.56, 0.16], [0.74, 0.20], [0.80, 0.10], [1, 0]],
      birch: [[0, 0], [0.08, 0.12], [0.20, 0.27], [0.34, 0.33], [0.48, 0.30], [0.64, 0.21], [0.80, 0.11], [0.92, 0.04], [1, 0]],
      bush: [[0, 0], [0.12, 0.12], [0.30, 0.20], [0.55, 0.20], [0.80, 0.11], [1, 0]],
    };
    const half = (ctx, sh, s) => { ctx.beginPath(); ctx.moveTo(0, 0); for (const [x, y] of sh) ctx.lineTo(x, y * s); ctx.closePath(); ctx.fill(); };
    function leaf(x, y, rot, len, sh, c, lit) {
      const S = SHAPES[sh], sq = 0.62 + r() * 0.38, tx = (r() - 0.5) * 0.7, ty = (r() - 0.5) * 0.7, cs = Math.cos(rot), sn = Math.sin(rot), blotch = r() < 0.08;
      const base = c.map((v, i) => v * lit * (blotch ? [1.35, 1.0, 0.7][i] : 1));
      both(ctx => { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(len, len * sq); });
      a.fillStyle = rgb(base); half(a, S, 1); a.fillStyle = rgb(base.map(v => v * 0.86)); half(a, S, -1);
      const fold = 0.55, n = (s) => ncol(tx - sn * fold * s, -(ty + cs * fold * s)); b.fillStyle = n(1); half(b, S, 1); b.fillStyle = n(-1); half(b, S, -1);
      a.strokeStyle = rgb(base.map((v, i) => v * [1.35, 1.25, 1.25][i] + 8)); a.lineWidth = 0.022; a.beginPath(); a.moveTo(0, 0); a.lineTo(0.94, 0); for (const t of [0.25, 0.42, 0.58, 0.74]) for (const q of [-1, 1]) { a.moveTo(t - 0.1, 0); a.lineTo(t + 0.07, q * 0.15 * (1.1 - t)); } a.stroke();
      both(ctx => ctx.restore());
    }
    const stem = (pts, w0, w1, c) => { for (let k = 0; k < pts.length - 1; k++) both(ctx => { ctx.strokeStyle = ctx === a ? rgb(c) : 'rgb(128,128,255)'; ctx.lineCap = 'round'; ctx.lineWidth = lerp(w0, w1, k / (pts.length - 1)); ctx.beginPath(); ctx.moveTo(...pts[k]); ctx.lineTo(...pts[k + 1]); ctx.stroke(); }); };
    const clipCell = (i, f) => { const x = (i % 4) * C, y = ((i / 4) | 0) * C; both(ctx => { ctx.save(); ctx.beginPath(); ctx.rect(x + 3, y + 3, C - 6, C - 6); ctx.clip(); ctx.translate(x, y); }); f(); both(ctx => ctx.restore()); };
    // a twig that wanders up the cell with side twigs left and right; returns places a leaf can grow from
    function twig(c, opt) {
      const spots = [], main = []; let x = 256, y = 508, d = -PI / 2 + (r() - 0.5) * 0.1; for (let k = 0; k <= 12; k++) { main.push([x, y]); d += (r() - 0.5) * 0.24 + (-PI / 2 - d) * 0.2; x += Math.cos(d) * opt.reach / 12; y += Math.sin(d) * opt.reach / 12; }
      const subs = []; for (let k = 1; k < 12; k++) { const s = k % 2 ? 1 : -1, L = opt.side * Math.sin(PI * (0.12 + 0.80 * k / 12)) * lerp(0.75, 1.15, r()); let q = main[k].slice(), e = -PI / 2 + s * lerp(1.15, 0.7, k / 12) + (r() - 0.5) * 0.3; const p = [q]; for (let j = 0; j < 5; j++) { e += -s * 0.06 + (r() - 0.5) * 0.25; q = [q[0] + Math.cos(e) * L / 5, q[1] + Math.sin(e) * L / 5]; p.push(q); } subs.push(p); }
      for (const p of subs) stem(p, opt.w * 0.55, 1.6, c); stem(main, opt.w, 2, c);
      const along = (p, n) => { for (let k = 0; k < n; k++) { const t = (k + 0.5 + (r() - 0.5) * 0.6) / n * (p.length - 1), i = Math.min(t | 0, p.length - 2), u = t - i, dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1]; spots.push([p[i][0] + dx * u, p[i][1] + dy * u, Math.atan2(dy, dx), k % 2 ? 1 : -1]); } };
      for (const p of subs) along(p, opt.per); along(main.slice(3), opt.per + 3); for (const p of [...subs, main]) { const e = p[p.length - 1], f = p[p.length - 2]; spots.push([e[0], e[1], Math.atan2(e[1] - f[1], e[0] - f[0]), 0]); } return spots;
    }
    const PI = Math.PI, brown = [74, 58, 42];
    const leafy = (sh, c, L0, L1, per, w, reach = 400, side = 185) => () => { const sp = twig(brown, { reach, side, per, w }); for (let pass = 0; pass < 2; pass++) for (const s of sp) { if (pass === 0 && r() < 0.35) continue; const rot = s[2] + s[3] * lerp(0.5, 1.25, r()) + (r() - 0.5) * 0.4, L = lerp(L0, L1, r()), v = lerp(0.8, 1.18, r()); leaf(s[0] + (r() - 0.5) * 10, s[1] + (r() - 0.5) * 10, rot, L, sh, [c[0] * v * lerp(0.90, 1.10, r()), c[1] * v, c[2] * v], pass ? lerp(0.9, 1.15, r()) : 0.62); } };
    for (let k = 0; k < 3; k++) clipCell(k, leafy('oak', [86, 106, 44], 66, 96, 5, 8));
    clipCell(3, () => { const sp = twig([92, 80, 66], { reach: 420, side: 200, per: 3, w: 9 }); for (const s of sp) if (r() < 0.06) leaf(s[0], s[1], s[2] + 1, 44, 'oak', [120, 86, 48], 0.9); });
    for (let k = 0; k < 3; k++) clipCell(4 + k, leafy('maple', [98, 122, 48], 66, 94, 4, 7));
    clipCell(7, leafy('bush', [82, 100, 50], 40, 62, 7, 6, 420, 215));
    for (let k = 0; k < 3; k++) clipCell(8 + k, leafy('birch', [112, 132, 56], 38, 56, 7, 5));
    a.fillStyle = 'rgb(82,66,50)'; a.fillRect(3 * C, 2 * C, C, C);
    const needles = (pts, L, n, ang, c, wd) => { for (let k = 0; k < n; k++) { const t = r() * (pts.length - 1), i = Math.min(t | 0, pts.length - 2), u = t - i, dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], x = pts[i][0] + dx * u, y = pts[i][1] + dy * u, s = r() < 0.5 ? 1 : -1, e = Math.atan2(dy, dx) + s * ang * lerp(0.35, 1.2, r()), l = L * lerp(0.65, 1.15, r()), v = lerp(0.62, 1.28, k / n) * lerp(0.85, 1.15, r()), x1 = x + Math.cos(e) * l, y1 = y + Math.sin(e) * l + l * 0.06; both(ctx => { ctx.strokeStyle = ctx === a ? rgb([c[0] * v, c[1] * v, c[2] * v]) : ncol(-Math.sin(e) * 0.5 * s, -Math.cos(e) * 0.5 * s); ctx.lineWidth = wd; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1); ctx.stroke(); }); } };
    const fan = (n, reach, side, up) => { const main = []; let x = 256, y = 508, d = -PI / 2; for (let k = 0; k <= 10; k++) { main.push([x, y]); d += (r() - 0.5) * 0.12 + (-PI / 2 - d) * 0.3; x += Math.cos(d) * reach / 10; y += Math.sin(d) * reach / 10; } const subs = []; for (let k = 1; k <= n; k++) { const t = lerp(0.10, 0.88, k / n) * 10, i = t | 0, u = t - i, p0 = [lerp(main[i][0], main[i + 1][0], u), lerp(main[i][1], main[i + 1][1], u)], s = k % 2 ? 1 : -1, L = side * lerp(1.0, 0.35, k / n) * lerp(0.85, 1.12, r()); let q = p0, e = -PI / 2 + s * up; const p = [q]; for (let j = 0; j < 4; j++) { e -= s * 0.09; q = [q[0] + Math.cos(e) * L / 4, q[1] + Math.sin(e) * L / 4]; p.push(q); } subs.push(p); } return { main, subs }; };
    for (let k = 0; k < 2; k++) clipCell(12 + k, () => { const f = fan(7, 385, 215, 0.95); for (const p of [...f.subs, f.main]) needles(p, 62, 130, 0.75, [44, 66, 38], 2.6); for (const p of f.subs) stem(p, 5, 2, [96, 72, 48]); stem(f.main, 8, 3, [92, 70, 48]); for (const p of [...f.subs, f.main]) needles(p, 58, 105, 0.62, [70, 96, 52], 2.4); });
    for (let k = 0; k < 2; k++) clipCell(14 + k, () => { const f = fan(11, 425, 245, 0.95); for (const p of [...f.subs, f.main]) needles(p, 29, 150, 1.0, [40, 62, 44], 3.0); for (const p of f.subs) stem(p, 4, 1.5, [84, 64, 46]); stem(f.main, 7, 2.5, [84, 64, 46]); for (const p of [...f.subs, f.main]) needles(p, 27, 140, 0.8, [66, 94, 62], 2.6); });
    // the colour under the cut-out edge is leaf green, not black, so far leaves keep no dark rim
    const img = a.getImageData(0, 0, N, N), d = img.data, CB = [[78, 94, 42], [90, 110, 46], [100, 118, 52], [54, 78, 46]]; for (let y = 0; y < N; y++) { const q = CB[(y / C) | 0]; for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, al = d[i + 3]; if (al === 0) { d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = 1; } } } a.putImageData(img, 0, 0);
    T.foliage = tex(col, true, 1, 1); T.foliageN = tex(nor, false, 1, 1); for (const t of [T.foliage, T.foliageN]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  });

  // ---------- pine bark (thick rust-brown plates over dark cracks) and birch bark (white, with dark lines and scars) ----------
  job('barks', () => {
    const p = paint(512, 512, (u, v, x, y, o) => { const c = cell(u + fbm(u * 6, v * 6, 2, N1, 6) * 0.05, v, 6, 5), e = smooth(0.03, 0.22, c[1] - c[0]), f = fbm(u * 20, v * 40, 3, N2, 20), k = 0.5 + 0.5 * f, t = e * (0.75 + 0.25 * ridge(u * 6, v * 22, 3, N3, 6)); o[0] = lerp(0.07, 0.34 * k + 0.09, t); o[1] = lerp(0.05, 0.215 * k + 0.055, t); o[2] = lerp(0.04, 0.145 * k + 0.04, t); o[4] = t * 0.9 + f * 0.2; }, true);
    T.barkPine = tex(p.canvas, true, 1, 3); T.barkPineN = tex(normalFrom(p, 6.5), false, 1, 3);
    const c = canvasOf(512, 512), g = c.getContext('2d'), r = rng(88), H = new Float32Array(512 * 512); g.fillStyle = 'rgb(206,200,188)'; g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 260; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '232,228,218' : '168,158,144'},${0.10 + r() * 0.22})`; g.fillRect(r() * 512 - 60, r() * 512, 60 + r() * 200, 2 + r() * 16); }
    const dash = (x, y, w, h, al) => { g.fillStyle = `rgba(48,40,34,${al})`; for (const q of [-512, 0, 512]) { g.beginPath(); g.ellipse(x + q, y, w, h, 0, 0, 7); g.fill(); } }; for (let k = 0; k < 210; k++) dash(r() * 512, r() * 512, 8 + r() * 34, 0.9 + r() * 2.0, 0.45 + r() * 0.45);
    for (let k = 0; k < 7; k++) { const x = r() * 512, y = 30 + r() * 450; dash(x, y, 26 + r() * 26, 7 + r() * 9, 0.8); for (let j = 0; j < 10; j++) dash(x + (r() - 0.5) * 70, y + (r() - 0.5) * 34, 6 + r() * 16, 1.5 + r() * 3, 0.55); }
    const im = g.getImageData(0, 0, 512, 512).data; for (let i = 0; i < 512 * 512; i++) H[i] = im[i * 4] / 255; T.barkBirch = tex(c, true, 1, 3); T.barkBirchN = tex(normalFrom({ w: 512, h: 512, height: H }, 2.6), false, 1, 3);
  });

  // ---------- rock / stratified granite cliff & boulder (HD 512px + triplanar GPU detail) ----------
  job('rock', () => { // 2 m to a tile: grey granite, grains a few millimetres across, hairline splits, old lichen in crusts
    const p = paint(1024, 1024, (u, v, x, y, o) => {
      const big = fbm(u * 3, v * 3, 4, N3, 3), mid = fbm(u * 14, v * 14, 4, N1, 14), g1 = N1(u * 300, v * 300, 300), g2 = N2(u * 512, v * 512, 512), bed = fbm(u * 3 + 5, v * 22, 4, N2, 3 * 1);
      let c = 0.33 + (big - 0.5) * 0.20 + (mid - 0.5) * 0.22 + (g1 - 0.5) * 0.13;
      o[0] = c * 1.03; o[1] = c; o[2] = c * 0.94; mix3(o, o, [0.40, 0.33, 0.25], smooth(0.52, 0.75, bed) * 0.35); // iron in the rock
      if (g2 > 0.80) { const k = smooth(0.80, 0.9, g2) * 0.55; mix3(o, o, [0.62, 0.60, 0.56], k); } else if (g2 < 0.18) mix3(o, o, [0.10, 0.10, 0.10], smooth(0.18, 0.08, g2) * 0.6); // quartz and mica
      const cr = smooth(0.955, 0.992, ridge(u * 4, v * 4, 4, N2, 4)), cr2 = smooth(0.965, 0.995, ridge(u * 11 + 3, v * 11, 3, N3, 11)) * 0.6, cd = Math.min(1, cr + cr2); o[0] *= 1 - cd * 0.7; o[1] *= 1 - cd * 0.7; o[2] *= 1 - cd * 0.68;
      const lf = fbm(u * 18 + 3, v * 18, 4, N3, 18), where = smooth(0.48, 0.66, fbm(u * 4 + 1, v * 4, 3, N1, 4)), li = smooth(0.60, 0.625, lf) * where, rim = smooth(0.60, 0.61, lf) * smooth(0.64, 0.62, lf) * where; mix3(o, o, [0.50, 0.53, 0.42], li * (0.55 + 0.35 * g1)); mix3(o, o, [0.62, 0.63, 0.55], rim * 0.5);
      const or = smooth(0.70, 0.72, fbm(u * 26 + 9, v * 26, 3, N2, 26)) * smooth(0.55, 0.7, big); mix3(o, o, [0.50, 0.32, 0.10], or * 0.7);
      const wet = smooth(0.55, 0.8, fbm(u * 9, v * 2.0 + 0, 3, N2, 1 * 1)) * 0; o[0] *= 1 - wet;
      o[4] = mid * 0.9 + big * 0.5 + g1 * 0.16 + g2 * 0.10 - cd * 0.8 + li * 0.10;
    }, true);
    T.rock = tex(p.canvas); T.rockN = tex(normalFrom(p, 3.4), false);
  });

  job('debris', () => { // 2 m to a tile: what lies between broken bricks and slabs: mortar dust, grit, crumbs of both
    const p = paint(512, 512, (u, v, x, y, o) => {
      const big = fbm(u * 5, v * 5, 4, N3, 5), g = N1(u * 120, v * 120, 120), g2 = N2(u * 256, v * 256, 256), l = N3(u * 46, v * 46, 46), id = N1(u * 23 + 5, v * 23, 23);
      const c = 0.36 + (big - 0.5) * 0.24 + (g2 - 0.5) * 0.14; o[0] = c * 1.05; o[1] = c * 0.98; o[2] = c * 0.88;
      const bit = smooth(0.62, 0.70, l), bit2 = smooth(0.66, 0.76, g); if (id > 0.60) mix3(o, o, [0.46, 0.25, 0.18], bit * 0.85); else mix3(o, o, [0.52, 0.51, 0.48], bit * 0.8); mix3(o, o, [0.20, 0.185, 0.165], smooth(0.42, 0.30, l) * 0.6); mix3(o, o, [0.55, 0.53, 0.49], bit2 * 0.4);
      o[4] = bit * 0.9 + bit2 * 0.4 + g2 * 0.15 + big * 0.3;
    }, true);
    T.debris = tex(p.canvas, true); T.debrisN = tex(normalFrom(p, 3.2), false);
  });

  // ---------- weathered painted metal (realistic automotive patina, subtle edge rust + roughness/metal map) ----------
  function metal(paintHex, rustAmt, ribs, seed) {
    // round 13: rust that bleeds down from seams and scratches and eats in with a ragged, blistered rim, not in patches
    const pc = hex3(paintHex), dark = [0.17, 0.095, 0.065], mid = [0.36, 0.20, 0.12], hot = [0.50, 0.29, 0.15];
    const rmC = canvasOf(512, 512), rctx = rmC.getContext('2d'), rimg = rctx.createImageData(512, 512);
    const off = seed * 3.7, cover = 1 - rustAmt; // about how much of it has gone
    const p = paint(512, 512, (u, v, x, y, o) => {
      const big = fbm(u * 3 + off, v * 3, 4, N3, 3), run = fbm(u * 26 + off, v * 2, 3, N1, 26), fine = fbm(u * 34, v * 34, 4, N2, 34), g = N2(u * 256, v * 256, 256), blis = N1(u * 90 + off, v * 90, 90);
      const seam = ribs ? smooth(0.10, 0.0, Math.abs(((v * 3) % 1) - 0.5) - 0.38) * 0.10 : 0, q = big * 0.42 + run * 0.30 + fine * 0.28 + seam + smooth(0.8, 1, v) * 0.06, lim = 0.66 - cover * 0.34;
      const r = smooth(lim, lim + 0.035, q), halo = smooth(lim - 0.11, lim, q) * (1 - r), pit = smooth(lim + 0.05, lim + 0.16, q); // bare rust, the stain round it, the eaten-out middle
      const scratch = smooth(0.985, 1, N2(u * 512, v * 8, 512)) * 0.4, chalk = fbm(u * 5 + 9, v * 5, 3, N3, 5);
      for (let k = 0; k < 3; k++) o[k] = pc[k] * (0.84 + chalk * 0.30 + (g - 0.5) * 0.08);
      mix3(o, o, [0.42, 0.28, 0.18], halo * 0.42 + smooth(0.56, 0.8, run) * 0.16); mix3(o, o, [0.58, 0.59, 0.60], scratch * (1 - r));
      const rc = [0, 0, 0]; mix3(rc, mid, hot, smooth(0.45, 0.75, fine * 0.6 + blis * 0.4)); mix3(rc, rc, dark, pit * (0.35 + 0.6 * blis)); mix3(o, o, rc, r * 0.96);
      let h = r * (0.30 + blis * 0.35) - pit * 0.30 + halo * 0.12 - scratch * 0.2 + g * 0.05;
      if (ribs) { const band = Math.abs(((v * 3) % 1) - 0.5); h += smooth(0.06, 0.0, band - 0.44) * 2; }
      o[4] = h;
      const i = (y * 512 + x) * 4;
      rimg.data[i] = 0; rimg.data[i + 1] = clamp(0.38 + r * 0.52 + halo * 0.2 + chalk * 0.12 - scratch * 0.15, 0.12, 0.97) * 255; rimg.data[i + 2] = (1 - r * 0.92) * (1 - halo * 0.4) * 0.72 * 255; rimg.data[i + 3] = 255;
    }, true);
    rctx.putImageData(rimg, 0, 0);
    return { p, rm: rmC };
  }
  job('barrel', () => {
    const a = metal(0x2f4a3f, 0.56, true, 1), b = metal(0x6b5a2a, 0.52, true, 2);
    T.barrelA = tex(a.p.canvas); T.barrelAN = tex(normalFrom(a.p, 3.2), false); T.barrelARM = tex(a.rm, false);
    T.barrelB = tex(b.p.canvas); T.barrelBN = tex(normalFrom(b.p, 3.2), false); T.barrelBRM = tex(b.rm, false);
  });
  job('truck', () => {
    const m = metal(0x2e4554, 0.66, false, 4);
    T.truck = tex(m.p.canvas); T.truckN = tex(normalFrom(m.p, 2.4), false); T.truckRM = tex(m.rm, false);
  });
  job('cars', () => {
    const defs = { carRed: [0x611c19, 0.72, 5], carWhite: [0x9b968a, 0.70, 6], carBlack: [0x1c2024, 0.73, 7], carGreen: [0x34462a, 0.68, 8], carBurnt: [0x181412, 0.48, 9] };
    for (const k in defs) { const m = metal(defs[k][0], defs[k][1], false, defs[k][2]); T[k] = tex(m.p.canvas); T[k + 'N'] = tex(normalFrom(m.p, 2.4), false); T[k + 'RM'] = tex(m.rm, false); }
  });
  job('roof', () => {
    const m = metal(0x7d7a74, 0.38, false, 3);
    // corrugation baked into the height
    const H = m.p.height; for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) H[y * 512 + x] += Math.sin(x / 512 * Math.PI * 2 * 12) * 1.6;
    T.roof = tex(m.p.canvas, true, 1, 1); T.roofN = tex(normalFrom(m.p, 2.4), false, 1, 1); T.roofRM = tex(m.rm, false, 1, 1);
  });

  // ---------- hay & conifer pine needles ----------
  job('hay', () => {
    // cut straw, 50 cm to a tile: thousands of stalks laid one over another, most of them along u, some split, some still green
    const S = 512, C = new Float32Array(S * S * 3), D = new Float32Array(S * S), q = rng(173); for (let k = 0; k < S * S; k++) { const n = N3((k % S) * 0.25, ((k / S) | 0) * 0.25, 128); C[k * 3] = 0.24 + n * 0.08; C[k * 3 + 1] = 0.175 + n * 0.06; C[k * 3 + 2] = 0.075 + n * 0.03; }
    for (let n = 0; n < 7000; n++) {
      const x0 = q() * S, y0 = q() * S, a = (q() + q() + q() - 1.5) * (q() < 0.2 ? 2.1 : 0.62), L = 26 + q() * 70, w = 1.0 + q() * 1.5, z = 0.25 + 0.75 * n / 7000, bend = (q() - 0.5) * 0.012, t = q(), br = 0.72 + q() * 0.42, col = t < 0.14 ? [0.50, 0.46, 0.20] : t < 0.34 ? [0.55, 0.385, 0.17] : t < 0.8 ? [0.74, 0.585, 0.30] : [0.86, 0.75, 0.48];
      let px = x0, py = y0, an = a; for (let l = 0; l < L; l += 0.8) { px += Math.cos(an) * 0.8; py += Math.sin(an) * 0.8; an += bend; for (let e = -w; e <= w; e += 0.8) { const ix = ((px - Math.sin(an) * e | 0) % S + S) % S, iy = ((py + Math.cos(an) * e | 0) % S + S) % S, k = iy * S + ix, r = 1 - (e / (w + 0.3)) * (e / (w + 0.3)), sh = br * (0.62 + 0.38 * r); C[k * 3] = col[0] * sh; C[k * 3 + 1] = col[1] * sh; C[k * 3 + 2] = col[2] * sh; D[k] = z * 0.8 + r * 0.22; } }
    }
    const p = paint(S, S, (u, v, x, y, o) => { const k = y * S + x, big = 0.84 + fbm(u * 3, v * 3, 3, N1, 3) * 0.32; o[0] = C[k * 3] * big; o[1] = C[k * 3 + 1] * big; o[2] = C[k * 3 + 2] * big; o[4] = D[k]; }, true);
    T.hay = tex(p.canvas, true, 2, 2); T.hayN = tex(normalFrom(p, 2.2), false, 2, 2);
    // HD 512px feathery alpha-tested conifer bough frond texture (realistic individual spruce/pine sprigs, zero blocky triangles!)
    const pc = canvasOf(512, 512), pctx = pc.getContext('2d'), pr = rng(71);
    const pH = new Float32Array(512 * 512);
    pctx.clearRect(0, 0, 512, 512);
    // Woody central stem + 5 radiating lateral twigs
    const drawSprig = (x0, y0, ang, len, width, depth) => {
      const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
      pctx.strokeStyle = depth === 0 ? '#3b281a' : '#2d2015';
      pctx.lineWidth = Math.max(2, width);
      pctx.lineCap = 'round';
      pctx.beginPath(); pctx.moveTo(x0, y0); pctx.lineTo(x1, y1); pctx.stroke();
      // Dense radiating pine needles along both sides of the twig
      const steps = Math.floor(len * 0.48);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const bx = lerp(x0, x1, t), by = lerp(y0, y1, t);
        for (const s of [-1, 1]) {
          const nAng = ang + s * (0.42 + pr() * 0.46);
          const nLen = (14 + pr() * 22) * (1 - t * 0.48) * (depth === 0 ? 1.05 : 0.82);
          const shade = 0.62 + t * 0.38 + pr() * 0.22;
          const R = Math.round(clamp(30 * shade, 14, 95));
          const G = Math.round(clamp(68 * shade + (pr() > 0.7 ? 16 : 0), 28, 138));
          const B = Math.round(clamp(34 * shade, 16, 72));
          pctx.strokeStyle = `rgb(${R},${G},${B})`;
          pctx.lineWidth = 2.0 + pr() * 1.4;
          pctx.beginPath(); pctx.moveTo(bx, by); pctx.lineTo(bx + Math.cos(nAng) * nLen, by + Math.sin(nAng) * nLen); pctx.stroke();
        }
      }
      if (depth < 1) {
        for (let k = 0; k < 6; k++) {
          const t = 0.16 + k * 0.135;
          const sx = lerp(x0, x1, t), sy = lerp(y0, y1, t);
          for (const s of [-1, 1]) {
            drawSprig(sx, sy, ang + s * (0.58 + pr() * 0.25), len * (0.48 - t * 0.26), 3, 1);
          }
        }
      }
    };
    drawSprig(256, 495, -Math.PI / 2, 445, 7, 0);
    // Secondary offset fronds for dense volumetric bough feel
    drawSprig(165, 480, -Math.PI / 2 - 0.18, 340, 5, 1);
    drawSprig(347, 480, -Math.PI / 2 + 0.18, 340, 5, 1);
    const pImg = pctx.getImageData(0, 0, 512, 512).data;
    for (let i = 0; i < 512 * 512; i++) pH[i] = pImg[i * 4 + 3] > 20 ? (pImg[i * 4 + 1] / 255) * 1.15 : 0;
    T.pine = tex(pc, true, 1, 1); T.pine.wrapS = T.pine.wrapT = THREE.ClampToEdgeWrapping;
    T.pineN = tex(normalFrom({ w: 512, h: 512, height: pH }, 5.5), false, 1, 1); T.pineN.wrapS = T.pineN.wrapT = THREE.ClampToEdgeWrapping;

    // HD 512px alpha-tested deciduous leafy broadleaf canopy cluster (oak/birch leaves with central veins!)
    const lc2 = canvasOf(512, 512), lctx = lc2.getContext('2d'), lr = rng(93);
    const lH = new Float32Array(512 * 512);
    lctx.clearRect(0, 0, 512, 512);
    // Thin twigs fanning out inside leaf cluster
    lctx.strokeStyle = '#39281b'; lctx.lineWidth = 5; lctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const a = -Math.PI / 2 + (k - 2) * 0.42;
      lctx.beginPath(); lctx.moveTo(256, 455); lctx.lineTo(256 + Math.cos(a) * 290, 455 + Math.sin(a) * 290); lctx.stroke();
    }
    // 135 layered overlapping broadleaf blades with shaded interiors and sunlit tips
    for (let i = 0; i < 135; i++) {
      const ang = lr() * 6.283, rad = Math.pow(lr(), 0.65) * 212;
      const cx = 256 + Math.cos(ang) * rad, cy = 256 + Math.sin(ang) * rad;
      const rot = ang + (lr() - 0.5) * 1.1;
      const lw = 24 + lr() * 22, lh = 13 + lr() * 11;
      const depth = 0.55 + (i / 135) * 0.55;
      const warm = lr() < 0.22 ? 1.28 : 1.0;
      const R = Math.round(clamp(44 * depth * warm, 18, 128));
      const G = Math.round(clamp(82 * depth + lr() * 16, 36, 152));
      const B = Math.round(clamp(28 * depth, 14, 70));
      lctx.save(); lctx.translate(cx, cy); lctx.rotate(rot);
      lctx.fillStyle = `rgb(${R},${G},${B})`;
      lctx.beginPath();
      lctx.moveTo(-lw, 0);
      lctx.quadraticCurveTo(-lw * 0.2, -lh, lw, 0);
      lctx.quadraticCurveTo(-lw * 0.2, lh, -lw, 0);
      lctx.fill();
      // Leaf central vein highlight
      lctx.strokeStyle = `rgba(${Math.min(255, R + 24)},${Math.min(255, G + 26)},${Math.min(255, B + 14)},0.65)`;
      lctx.lineWidth = 1.4;
      lctx.beginPath(); lctx.moveTo(-lw * 0.85, 0); lctx.lineTo(lw * 0.78, 0); lctx.stroke();
      lctx.restore();
    }
    const lImg = lctx.getImageData(0, 0, 512, 512).data;
    for (let i = 0; i < 512 * 512; i++) lH[i] = lImg[i * 4 + 3] > 20 ? (lImg[i * 4 + 1] / 255) * 1.1 : 0;
    T.leaf = tex(lc2, true, 1, 1); T.leaf.wrapS = T.leaf.wrapT = THREE.ClampToEdgeWrapping;
    T.leafN = tex(normalFrom({ w: 512, h: 512, height: lH }, 4.6), false, 1, 1); T.leafN.wrapS = T.leafN.wrapT = THREE.ClampToEdgeWrapping;
  });

  // living skin for the survivor: HD 384px dermal pores, micro-creases & warm subsurface variation
  function skinLive(seed) {
    const off = seed * 7.3;
    return paint(384, 384, (u, v, x, y, o) => {
      const m = fbm(u * 8 + off, v * 8, 4, N1, 8), pore = N3(u * 256, v * 256, 256), crease = ridge(u * 18, v * 24, 3, N2, 18);
      const warm = smooth(0.45, 0.82, fbm(u * 4 + 5, v * 4 + off, 3, N2, 4));
      const cLine = smooth(0.92, 0.99, crease) * 0.06;
      o[0] = 0.82 + m * 0.16 + warm * 0.055 - pore * 0.045 - cLine;
      o[1] = 0.79 + m * 0.14 - warm * 0.025 - pore * 0.045 - cLine;
      o[2] = 0.77 + m * 0.13 - warm * 0.04 - pore * 0.04 - cLine;
      o[4] = m * 0.34 + pore * 0.45 - cLine * 4.5;
    }, true);
  }
  job('skinL', () => { const l = skinLive(4); T.skinL = tex(l.canvas); T.skinLN = tex(normalFrom(l, 3.4), false); });
  // ---------- round 13: skin and cloth at true size for the sculpted bodies (dress.js). Colour comes from the dye, so these stay pale
  const worn = (key, tile, srgbMap, p, strength) => { T[key] = tex(p.canvas, srgbMap, 1 / tile, 1 / tile); T[key + 'N'] = tex(normalFrom(p, strength), false, 1 / tile, 1 / tile); };
  const crinkle = (u, v, s) => { const a = 1 - Math.abs(fbm(u * 5 + s, v * 5, 3, N1, 5) * 2 - 1), b = 1 - Math.abs(fbm(u * 11, v * 11 + s, 3, N2, 11) * 2 - 1); return a * a * 0.65 + b * b * 0.35; };
  job('wskin', () => worn('w_skin', 0.17, true, paint(512, 512, (u, v, x, y, o) => {
    const pore = cell(u, v, 58, 3), p = smooth(0.42, 0.12, pore[0]) * (0.4 + pore[2] * 0.6), line = Math.max(ridge(u * 26 + v * 9, v * 24, 3, N2, 0) - 0.72, 0), l2 = 1 - Math.abs(fbm(u * 30, v * 30, 2, N1, 30) * 2 - 1), m = fbm(u * 6, v * 6, 4, N3, 6), mole = cell(u, v, 7, 19), ml = mole[2] > 0.8 ? smooth(0.10, 0.05, mole[0]) : 0;
    const c = 0.93 + (m - 0.5) * 0.12 - p * 0.07 - l2 * l2 * 0.03; o[0] = c - ml * 0.25; o[1] = c - p * 0.02 - ml * 0.38; o[2] = c - p * 0.02 - ml * 0.42; o[4] = 0.55 + m * 0.25 - p * 0.30 - l2 * l2 * l2 * 0.22 + ml * 0.2 + line * 0;
  }, true), 2.0));
  job('wclothA', () => { const S = 512;
    worn('w_jersey', 0.30, true, paint(S, S, (u, v, x, y, o) => { const rib = 0.5 + 0.5 * Math.cos(u * 128 * Math.PI * 2), f = N3(u * 256, v * 256, 256), k = crinkle(u, v, 3), m = fbm(u * 7, v * 7, 4, N1, 7), c = 0.90 + (rib - 0.5) * 0.06 + (f - 0.5) * 0.08 + (m - 0.5) * 0.10; o[0] = o[1] = o[2] = c; o[4] = 0.3 + rib * 0.05 + f * 0.05 + k * 0.42; }, true), 2.4);
    worn('w_twill', 0.30, true, paint(S, S, (u, v, x, y, o) => { const w = (x + y) & 1, f = N3(u * 256, v * 256, 256), k = crinkle(u, v, 9), m = fbm(u * 6, v * 6, 4, N2, 6), sl = N1(u * 256, v * 10, 256), c = 0.91 + w * 0.03 + (f - 0.5) * 0.05 + (m - 0.5) * 0.08 + (sl - 0.5) * 0.05; o[0] = o[1] = o[2] = c; o[4] = 0.3 + w * 0.03 + f * 0.03 + k * 0.5; }, true), 2.6);
    worn('w_canvas', 0.26, true, paint(S, S, (u, v, x, y, o) => { const a = 0.5 + 0.5 * Math.cos(u * 170 * Math.PI * 2), b = 0.5 + 0.5 * Math.cos(v * 170 * Math.PI * 2), over = ((Math.floor(u * 170) + Math.floor(v * 170)) & 1) ? a : b, sl = N1(u * 170, v * 14, 170) * 0.5 + N2(u * 14, v * 170, 14) * 0.5, k = crinkle(u, v, 5), m = fbm(u * 8, v * 8, 4, N1, 8), c = 0.84 + over * 0.09 + (sl - 0.5) * 0.12 + (m - 0.5) * 0.14 - k * 0.02; o[0] = o[1] = o[2] = c; o[4] = 0.25 + over * 0.10 + sl * 0.06 + k * 0.36; }, true), 2.6);
  });
  job('wclothB', () => { const S = 512;
    worn('w_denim', 0.26, true, paint(S, S, (u, v, x, y, o) => { const tw = 0.5 + 0.5 * Math.cos((u * 128 + v * 256) * Math.PI * 2), sl = N1(u * 256, v * 8, 256), f = N3(u * 256, v * 256, 256), m = fbm(u * 5, v * 5, 4, N2, 5), k = crinkle(u, v, 12), hi = smooth(0.62, 0.9, k), c = 0.74 + tw * 0.13 + (sl - 0.5) * 0.24 + (f - 0.5) * 0.10 + (m - 0.5) * 0.22 + hi * 0.10; o[0] = c + hi * 0.02; o[1] = c; o[2] = c - hi * 0.01; o[4] = 0.25 + tw * 0.08 + sl * 0.05 + k * 0.40; }, true), 2.6);
    worn('w_fleece', 0.30, true, paint(S, S, (u, v, x, y, o) => { const f = fbm(u * 64, v * 64, 3, N3, 64), g = N1(u * 256, v * 256, 256), k = crinkle(u, v, 21), m = fbm(u * 5, v * 5, 3, N2, 5), c = 0.86 + (f - 0.5) * 0.18 + (g - 0.5) * 0.10 + (m - 0.5) * 0.08; o[0] = o[1] = o[2] = c; o[4] = 0.3 + f * 0.16 + g * 0.06 + k * 0.30; }, true), 2.6);
    worn('w_leather', 0.28, true, paint(S, S, (u, v, x, y, o) => { const q = cell(u, v, 46, 5), e = smooth(0.0, 0.22, q[1] - q[0]), m = fbm(u * 6, v * 6, 4, N1, 6), k = crinkle(u, v, 31), wearing = smooth(0.66, 0.92, k) * smooth(0.4, 0.7, m), c = 0.78 + e * 0.12 + (m - 0.5) * 0.18; o[0] = c + wearing * 0.16; o[1] = c + wearing * 0.12; o[2] = c + wearing * 0.07; o[4] = 0.25 + e * 0.12 + k * 0.42; }, true), 2.8);
  });
  job('wclothC', () => { const S = 512;
    const plaid = (key, A, B, C) => worn(key, 0.21, true, paint(S, S, (u, v, x, y, o) => {
      const band = (t) => { t = (t * 2) % 1; return t < 0.42 ? 1 : 0; }, thin = (t) => { t = (t * 2) % 1; return (t > 0.67 && t < 0.70) || (t > 0.75 && t < 0.78) ? 1 : 0; }, tw = ((x + y) >> 1) & 1, h = band(u), w = band(v), hx3 = thin(u), wx = thin(v), warp = h ? B : A, weft = w ? B : A, f = N3(u * 256, v * 256, 256), fz = fbm(u * 60, v * 60, 2, N1, 60), k = crinkle(u, v, 17);
      for (let i = 0; i < 3; i++) { const a = hx3 ? C[i] : warp[i], b = wx ? C[i] : weft[i]; o[i] = (tw ? a * 0.62 + b * 0.38 : a * 0.38 + b * 0.62) * (0.86 + f * 0.14 + fz * 0.14); } o[4] = 0.28 + tw * 0.03 + f * 0.05 + fz * 0.08 + k * 0.42;
    }, true), 2.5);
    plaid('w_plaidR', hex3(0x8a2a22), hex3(0x1d1716), hex3(0xb8a27a)); plaid('w_plaidB', hex3(0x35566e), hex3(0x1a2028), hex3(0xa8b0ae)); plaid('w_plaidG', hex3(0x4d6148), hex3(0x20241c), hex3(0xb39a5a));
  });
  job('wfur', () => worn('w_fur', 0.13, true, paint(512, 512, (u, v, x, y, o) => { // short coat: hairs lying back in small locks (animals.js)
    const wv = Math.sin(v * Math.PI * 4 + u * 9) * 0.007 + (fbm(u * 6, v * 6, 2, N3, 6) - 0.5) * 0.05, a = N1((u + wv) * 200, v * 9, 200), b = N2((u - wv) * 100, v * 7, 100), k = N3((u + wv) * 30, v * 6, 30), m = fbm(u * 5, v * 5, 3, N1, 5), lock = Math.pow(1 - Math.abs(((k * 3 + v * 6) % 1) * 2 - 1), 0.6), c = 0.60 + a * 0.20 + b * 0.14 + (lock - 0.5) * 0.18 + (m - 0.5) * 0.16; o[0] = c; o[1] = c * 0.985; o[2] = c * 0.965; o[4] = a * 0.30 + b * 0.26 + lock * 0.36 + k * 0.2;
  }, true), 3.4));
  job('whair', () => worn('w_hair', 0.10, true, paint(512, 512, (u, v, x, y, o) => { const wv = Math.sin(v * Math.PI * 2) * 0.006, a = N1((u + wv) * 256, v * 5, 256), b = N2((u - wv) * 128, v * 3, 128), c2 = N3(u * 36, v * 2, 36), c = 0.52 + a * 0.26 + b * 0.20 + c2 * 0.16; o[0] = c; o[1] = c * 0.985; o[2] = c * 0.96; o[4] = a * 0.35 + b * 0.35 + c2 * 0.4; }, true), 3.2));

  // ---------- clothing: crisp 256px woven fabric, plaid, stitching, mud & tears (alpha) ----------
  function cloth(kind, cA, cB, tearAmt, seed, clean) {
    if (clean) tearAmt = 0;
    const A = hex3(cA), B = hex3(cB);
    const off = seed * 5.3;
    return paint(256, 256, (u, v, x, y, o) => {
      const weave = ((x + y) % 2 === 0 ? 1 : 0.88) * (0.91 + N2(u * 256, v * 256, 256) * 0.14);
      const fold = fbm(u * 5 + off, v * 12, 3, N1, 5);
      if (kind === 'plaid') {
        const sx = Math.floor(u * 16) % 4, sy = Math.floor(v * 16) % 4;
        const band = (sx === 0 || sx === 1) + (sy === 0 || sy === 1);
        const thin = (Math.floor(u * 64) % 16 === 7) || (Math.floor(v * 64) % 16 === 7);
        mix3(o, A, B, band === 2 ? 1 : band === 1 ? 0.5 : 0);
        if (thin) mix3(o, o, [0.8, 0.75, 0.6], 0.6);
      } else if (kind === 'denim') {
        const tw = ((x + y * 3) % 4 < 2) ? 1 : 0.8;
        mix3(o, A, B, fbm(u * 8 + off, v * 8, 3, N1, 8)); o[0] *= tw; o[1] *= tw; o[2] *= tw;
        const seam = smooth(0.010, 0.0, Math.abs(u - 0.5)) + smooth(0.010, 0.0, Math.abs(u - 0.02));
        mix3(o, o, [0.75, 0.55, 0.25], seam * 0.8);
      } else {
        mix3(o, A, B, fbm(u * 6 + off, v * 6, 3, N1, 6));
      }
      const foldK = 0.86 + fold * 0.26;
      o[0] *= weave * foldK; o[1] *= weave * foldK; o[2] *= weave * foldK;
      const dirt = smooth(0.5, 0.8, fbm(u * 5 + off, v * 5, 4, N3, 5));
      mix3(o, o, [0.16, 0.13, 0.09], dirt * (clean ? 0.22 : 0.65));
      const blood = clean ? 0 : smooth(0.66, 0.74, fbm(u * 4, v * 4 + off, 4, N2, 4)) + smooth(0.85, 0.95, N1(u * 40, v * 2 + off, 40)) * smooth(0.2, 0.5, v) * 0.7;
      mix3(o, o, [0.22, 0.02, 0.015], clamp(blood, 0, 1) * 0.9);
      const tear = fbm(u * 6 + 17 + off, v * 6, 4, N3, 6) + smooth(0.75, 1.0, v) * 0.25;
      if (tearAmt > 0) {
        const hole = smooth(1 - tearAmt, 1 - tearAmt + 0.015, tear);
        const fray = smooth(1 - tearAmt - 0.04, 1 - tearAmt, tear) - hole;
        o[0] *= 1 - fray * 0.6; o[1] *= 1 - fray * 0.6; o[2] *= 1 - fray * 0.6;
        o[3] = 1 - hole;
      }
      o[4] = weave * 0.35 + fold * 0.45 + dirt * 0.2 - (tearAmt > 0 ? smooth(1 - tearAmt - 0.05, 1 - tearAmt, tear) * 0.35 : 0);
    }, true);
  }
  job('cloth', () => {
    const p = cloth('plain', 0x3a3428, 0x4e4535, 0, 9); T.rag = tex(p.canvas); T.ragN = tex(normalFrom(p, 3.2), false);
  });

  // ---------- how rooms wear (round 15): 4 x 2 cells of stains, mostly clear ----------
  // mould, water runs, grease and soot, a scuffed path; an oil stain, a ceiling ring, lifted paint, dirt off the floor
  job('wear', () => {
    const p = paint(1024, 512, (u, v, x, y, o) => {
      const cell2 = ((u * 4) | 0) + ((v * 2) | 0) * 4, a = (u * 4) % 1, b = (v * 2) % 1, dx = a - 0.5, dy = b - 0.5, r = Math.hypot(dx, dy) * 2, s = cell2 * 3.1, n = fbm(a * 5 + s, b * 5 + s, 5, N1), n2 = fbm(a * 16 + s, b * 16, 4, N2), edge = smooth(1.0, 0.72, Math.max(Math.abs(dx), Math.abs(dy)) * 2); let c = [0.1, 0.1, 0.08], k = 0;
      if (cell2 === 0) { const m = smooth(0.40, 0.66, n + (0.5 - r) * 0.42), sp = smooth(0.54, 0.7, n2); k = m * (0.32 + 0.6 * sp); c = [0.075 + n2 * 0.05, 0.095 + n2 * 0.07, 0.06]; }
      else if (cell2 === 1) { const run = fbm(a * 9 + 3, b * 0.7, 4, N2), l = smooth(0.46, 0.72, run) * smooth(1.0, 0.1 + run * 0.6, b) , rim = smooth(0.05, 0.0, Math.abs(run - 0.52)) * 0.5; k = (l * 0.62 + rim * smooth(0.95, 0.3, b)) * smooth(0, 0.12, a) * smooth(1, 0.88, a) * (0.7 + n2 * 0.5); c = [0.25 + n * 0.1, 0.17 + n * 0.07, 0.08]; }
      else if (cell2 === 2) { const f = smooth(1.05, 0.1, Math.hypot(dx * 1.9, (b - 0.72) * 1.5)); k = f * (0.55 + n * 0.55); c = [0.11 + n2 * 0.08, 0.075 + n2 * 0.05, 0.035]; const d = smooth(0.62, 0.7, fbm(a * 24, b * 5, 3, N2)) * f; k = Math.max(k, d * 0.8); }
      else if (cell2 === 3) { const f = smooth(0.5, 0.12, Math.abs(dx + (n - 0.5) * 0.25)) * smooth(0.5, 0.3, Math.abs(dy)); k = f * (0.18 + 0.42 * smooth(0.42, 0.7, fbm(a * 7, b * 26, 4, N1))); c = [0.16 + n2 * 0.1, 0.135 + n2 * 0.08, 0.1 + n2 * 0.06]; }
      else if (cell2 === 4) { const q = r + (n - 0.5) * 0.7; k = smooth(0.86, 0.55, q) * (0.72 + n2 * 0.3) + smooth(0.09, 0.0, Math.abs(q - 0.84)) * 0.25; c = [0.035, 0.03, 0.026]; }
      else if (cell2 === 5) { const q = r + (n - 0.5) * 0.6; let g = 0; for (const [R2, w] of [[0.8, 0.5], [0.6, 0.35], [0.42, 0.28]]) g += smooth(0.07, 0.0, Math.abs(q - R2)) * w; k = Math.min(0.85, g + smooth(0.82, 0.2, q) * 0.3); c = [0.3 + n2 * 0.08, 0.2 + n2 * 0.05, 0.085]; }
      else if (cell2 === 6) { const q = r + (n - 0.5) * 1.1 + (n2 - 0.5) * 0.25, inn = smooth(0.62, 0.58, q), lip = smooth(0.045, 0.0, Math.abs(q - 0.62)); k = Math.min(1, inn * 0.9 + lip * 0.8); const g = 0.36 + n2 * 0.16; c = lip > 0.3 ? [0.62, 0.6, 0.54] : [g, g * 0.93, g * 0.8]; if (q > 0.62 && q < 0.72) { k = 0.35 * (1 - (q - 0.62) / 0.1); c = [0.05, 0.05, 0.045]; } }
      else { const hgt = 1 - b; k = smooth(0.85, 0.0, hgt + (n - 0.5) * 0.6) * (0.5 + n2 * 0.5) * 0.85; c = [0.13 + n2 * 0.05, 0.105 + n2 * 0.04, 0.07]; }
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = clamp(cell2 === 7 ? k * smooth(1.0, 0.9, 1 - b) : k * edge, 0, 1);
    });
    T.wear = tex(p.canvas); T.wear.wrapS = T.wear.wrapT = THREE.ClampToEdgeWrapping;
  });

  // ---------- decals and sprites ----------
  job('decals', () => {
    const blood = paint(256, 256, (u, v, x, y, o) => {
      const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy);
      const n = fbm(u * 6, v * 6, 4, N1, 6);
      const core = smooth(0.32, 0.2, r + (n - 0.5) * 0.35);
      const drops = smooth(0.08, 0.04, cell(u, v, 14, 5)[0]) * smooth(0.5, 0.25, r) * (N2(u * 14, v * 14, 14) > 0.55 ? 1 : 0);
      const a = clamp(core + drops, 0, 1);
      const dark = fbm(u * 18, v * 18, 3, N3, 18);
      o[0] = 0.16 + dark * 0.14; o[1] = 0.01; o[2] = 0.01; o[3] = a * (0.75 + 0.25 * smooth(0.0, 0.25, 0.32 - r));
    });
    T.blood = tex(blood.canvas); T.blood.wrapS = T.blood.wrapT = THREE.ClampToEdgeWrapping;
    const soil = paint(256, 256, (u, v, x, y, o) => {
      const r = Math.hypot(u - 0.5, v - 0.5), n = fbm(u * 8, v * 8, 4, N2, 8);
      o[0] = 0.12 + n * 0.1; o[1] = 0.09 + n * 0.07; o[2] = 0.06 + n * 0.05; o[3] = smooth(0.48, 0.25, r + (n - 0.5) * 0.25);
    });
    T.soil = tex(soil.canvas); T.soil.wrapS = T.soil.wrapT = THREE.ClampToEdgeWrapping;
  });
  job('sprites', () => {
    const soft = paint(64, 64, (u, v, x, y, o) => { const r = Math.hypot(u - 0.5, v - 0.5) * 2; o[0] = o[1] = o[2] = 1; o[3] = Math.pow(clamp(1 - r, 0, 1), 1.6); });
    T.soft = tex(soft.canvas, false);
    const puff = paint(128, 128, (u, v, x, y, o) => { const r = Math.hypot(u - 0.5, v - 0.5) * 2; const n = fbm(u * 5, v * 5, 4, N1, 5); o[0] = o[1] = o[2] = 0.85 + n * 0.15; o[3] = clamp(smooth(1, 0.2, r + (n - 0.5) * 0.7), 0, 1) * (0.5 + n * 0.5); });
    T.puff = tex(puff.canvas, false);
    const star = paint(128, 128, (u, v, x, y, o) => {
      const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2, a = Math.atan2(dy, dx);
      const rays = Math.pow(Math.abs(Math.cos(a * 3.0)), 18) * smooth(1, 0.1, r) + Math.pow(Math.abs(Math.cos(a * 3.0 + 0.5)), 30) * smooth(0.8, 0.05, r) * 0.6;
      const core = smooth(0.45, 0.0, r);
      o[0] = 1; o[1] = 0.8 + core * 0.2; o[2] = 0.45 + core * 0.5; o[3] = clamp(core + rays, 0, 1);
    });
    T.flash = tex(star.canvas); T.flash.wrapS = T.flash.wrapT = THREE.ClampToEdgeWrapping;
    // distant treeline silhouette (alpha), drawn with canvas paths
    const c = canvasOf(2048, 256), ctx = c.getContext('2d'), r = rng(5);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(0, 256);
    for (let x = 0; x <= 2048; x += 4) ctx.lineTo(x, 200 - fbm(x / 2048 * 6, 0.3, 4, N1, 6) * 60);
    ctx.lineTo(2048, 256); ctx.fill();
    for (let i = 0; i < 170; i++) {
      const x = r() * 2048, h = 40 + r() * 120, w = 10 + r() * 22, base = 210 - fbm(x / 2048 * 6, 0.3, 4, N1, 6) * 60;
      if (r() < 0.65) { // conifer
        ctx.beginPath(); ctx.moveTo(x, base - h);
        for (let k = 0; k <= 6; k++) { const t = k / 6; ctx.lineTo(x + w * t * 1.2 * (k % 2 ? 1 : 0.7), base - h + h * t); }
        for (let k = 6; k >= 0; k--) { const t = k / 6; ctx.lineTo(x - w * t * 1.2 * (k % 2 ? 1 : 0.7), base - h + h * t); }
        ctx.fill();
      } else { // bare tree
        ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
        const br = (x0, y0, ang, len, d) => { if (d > 5) return; const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len; ctx.lineWidth = Math.max(1, 5 - d); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); br(x1, y1, ang - 0.4 - r() * 0.3, len * 0.72, d + 1); br(x1, y1, ang + 0.4 + r() * 0.3, len * 0.7, d + 1); };
        br(x, base, -Math.PI / 2, h * 0.35, 0);
      }
    }
    T.treeline = tex(c, false); T.treeline.wrapT = THREE.ClampToEdgeWrapping; T.treeline.repeat.set(3, 1);
  });

  // ---------- weapon and arms (512px brushed gunmetal, diamond-stippled polymer, multicam camo, ballistic gloves) ----------
  job('gear', () => {
    const gm = paint(512, 512, (u, v, x, y, o) => {
      // phosphated steel: an even grey grain, the faint lay of the grinding under it, handling that only polishes it a little,
      // and a few hair scratches that never line up. No bright patches: they would repeat all over a gun
      const n = fbm(u * 5, v * 5, 4, N1, 5), brush = N2(u * 16, v * 512, 512), sp = N3(u * 256, v * 256, 256), g2 = N1(u * 128, v * 128, 128);
      let c = 0.135 + (n - 0.5) * 0.034 + (brush - 0.5) * 0.020 + (sp - 0.5) * 0.022 + (g2 - 0.5) * 0.012;
      let scr = 0; for (let k = 0; k < 9; k++) { const a = k * 2.399 + 0.4, ca = Math.cos(a), sa = Math.sin(a); let dx = u - ((k * 0.618) % 1), dy = v - ((k * 0.377 + 0.13) % 1); dx -= Math.round(dx); dy -= Math.round(dy); const al = dx * ca + dy * sa, ac = -dx * sa + dy * ca + al * al * (k % 2 ? 0.6 : -0.4), L = 0.05 + (k % 4) * 0.035; if (Math.abs(al) < L) scr = Math.max(scr, smooth(0.0022, 0.0004, Math.abs(ac)) * (1 - (al / L) * (al / L)) * (0.35 + (k % 3) * 0.2)); }
      o[0] = c * 0.99; o[1] = c * 1.01; o[2] = c * 1.05; const rub = smooth(0.60, 0.86, fbm(u * 3 + 4, v * 3 + 1, 3, N3, 3)); mix3(o, o, [0.24, 0.245, 0.255], rub * 0.18); mix3(o, o, [0.36, 0.37, 0.39], scr * 0.55);
      o[4] = brush * 0.32 + sp * 0.34 + g2 * 0.1 - scr * 0.35;
    }, true);
    T.gunmetal = tex(gm.canvas); T.gunmetalN = tex(normalFrom(gm, 2.4), false);
    const poly = paint(512, 512, (u, v, x, y, o) => {
      const gx = Math.abs(((u * 64) % 1) - 0.5), gy = Math.abs(((v * 64) % 1) - 0.5);
      const check = clamp(1 - (gx + gy) * 1.6, 0, 1);
      const s = N1(u * 256, v * 256, 256), c = 0.075 + s * 0.035 + check * 0.025;
      o[0] = c * 1.03; o[1] = c; o[2] = c * 0.94;
      o[4] = s * 0.55 + check * 0.85;
    }, true);
    T.polymer = tex(poly.canvas); T.polymerN = tex(normalFrom(poly, 6.5), false);
    // Multicam / woodland tactical weapon finish
    const camo = paint(512, 512, (u, v, x, y, o) => {
      const a = fbm(u * 2, v * 2, 5, N1, 2), b = fbm(u * 3 + 1, v * 3 + 2, 5, N2, 3), c2 = fbm(u * 5 + 2, v * 5 + 4, 4, N3, 5);
      const base = [0.24, 0.25, 0.17], dark = [0.11, 0.13, 0.09], tan = [0.38, 0.33, 0.22], bark = [0.20, 0.15, 0.10];
      mix3(o, base, tan, smooth(0.48, 0.54, a));
      mix3(o, o, bark, smooth(0.55, 0.60, b) * 0.9);
      mix3(o, o, dark, smooth(0.60, 0.64, c2) * 0.95);
      const gr = N1(u * 256, v * 256, 256);
      o[0] *= 0.92 + gr * 0.16; o[1] *= 0.92 + gr * 0.16; o[2] *= 0.92 + gr * 0.16;
      o[4] = gr * 0.6;
    }, true);
    T.camo = tex(camo.canvas);
    const jacket = cloth('plain', 0x2d3123, 0x3e432f, 0, 11);
    T.jacket = tex(jacket.canvas, true, 2, 2); T.jacketN = tex(normalFrom(jacket, 3.0), false, 2, 2);
    const cj = cloth('plain', 0x2d3123, 0x3e432f, 0, 11, true); T.c_jacket = tex(cj.canvas); T.c_jacketN = tex(normalFrom(cj, 2.8), false);
    const glove = paint(256, 256, (u, v, x, y, o) => {
      const n = fbm(u * 14, v * 14, 4, N2, 14), grain = N3(u * 192, v * 192, 192);
      const seam = smooth(0.010, 0, Math.abs(u - 0.5)) * 0.45;
      const stitch = seam > 0.1 ? (Math.sin(v * 220) > 0.3 ? 0.35 : 0) : 0;
      const c = 0.072 + n * 0.055 + grain * 0.028;
      o[0] = c * 1.12 - seam * 0.04 + stitch * 0.08; o[1] = c * 0.96 - seam * 0.04 + stitch * 0.07; o[2] = c * 0.86 - seam * 0.04 + stitch * 0.05;
      o[4] = n * 0.72 + grain * 0.55 - seam * 1.1 + stitch * 0.8;
    }, true);
    T.glove = tex(glove.canvas); T.gloveN = tex(normalFrom(glove, 5.4), false);
  });


  // ---------- town surfaces: 1024px HD asphalt & brick + concrete, plaster, tiles, sidewalk ----------
  job('asphalt', () => { // 5.5 m to a tile: worn blacktop, the stones showing where tyres polished the tar off (engine_gl.js adds cracks and repairs that never repeat)
    const p = paint(1024, 1024, (u, v, x, y, o) => {
      const g = N2(u * 512, v * 512, 512), g2 = N1(u * 340, v * 340, 340), m = fbm(u * 5, v * 5, 5, N3, 5), f = fbm(u * 60, v * 60, 3, N1, 60);
      let c = 0.215 + (g - 0.5) * 0.10 + (g2 - 0.5) * 0.09 + (m - 0.5) * 0.07 + (f - 0.5) * 0.05; if (g > 0.86) c += 0.13 * smooth(0.86, 0.95, g);
      o[0] = c * 1.01; o[1] = c; o[2] = c * 0.985;
      const cr = smooth(0.972, 0.994, ridge(u * 7 + 3, v * 7, 4, N1, 7)) * smooth(0.45, 0.6, m); o[0] *= 1 - cr * 0.6; o[1] *= 1 - cr * 0.6; o[2] *= 1 - cr * 0.6;
      o[4] = g * 0.42 + g2 * 0.34 + f * 0.2 - cr * 0.9;
    }, true);
    T.asphalt = tex(p.canvas, true); T.asphaltN = tex(normalFrom(p, 2.6), false);
  });
  // Round 13: walls at their true size and depth. A tile is 2 m: 26 courses of brick, each brick its own shade from the
  // kiln, some spalled, lime washed out of the joints, soot under the wear. Heights are in millimetres, so light rakes them right.
  job('brick', () => {
    const PAL = [[0.45, 0.245, 0.18], [0.50, 0.285, 0.205], [0.385, 0.205, 0.155], [0.54, 0.345, 0.25], [0.33, 0.185, 0.15], [0.47, 0.265, 0.19]], hs = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
    const p = paint(1024, 1024, (u, v, x, y, o) => {
      const rows = 26, cols = 9, wob = (fbm(u * 9, v * 9, 3, N3, 9) - 0.5) * 0.09, ry = v * rows + wob, ri = ((Math.floor(ry) % rows) + rows) % rows, rf = ry - Math.floor(ry);
      const rx = u * cols + (ri % 2) * 0.5 + (hs(ri, 3.3) - 0.5) * 0.08 + wob * 0.4, ci = ((Math.floor(rx) % cols) + cols) % cols, cf = rx - Math.floor(rx), id = hs(ci + 1, ri + 7), id2 = hs(ci + 31, ri + 3);
      const g = fbm(u * 60, v * 60, 3, N1, 60), f = N2(u * 420, v * 420, 420), ex = Math.min(cf, 1 - cf) * 222, ey = Math.min(rf, 1 - rf) * 77, e = Math.min(ex, ey) + (g - 0.5) * 3.5; // mm from the brick's edge
      const face = smooth(4.2, 7.0, e), spall = id2 > 0.93 ? smooth(0.42, 0.55, fbm(u * 24 + 3, v * 24, 3, N3, 24)) * face : 0;
      const c = PAL[(id * PAL.length) | 0], sh = 0.86 + id2 * 0.26 + (g - 0.5) * 0.42 + (f - 0.5) * 0.12; o[0] = c[0] * sh; o[1] = c[1] * sh; o[2] = c[2] * sh;
      const rim = smooth(12, 6.5, e) * face; o[0] = lerp(o[0], o[0] * 1.14 + 0.02, rim); o[1] = lerp(o[1], o[1] * 1.16 + 0.02, rim); o[2] = lerp(o[2], o[2] * 1.18 + 0.02, rim);
      mix3(o, o, [0.58, 0.36, 0.26], spall * 0.7);
      const m = 0.47 + (g - 0.5) * 0.2 + (f - 0.5) * 0.12; mix3(o, [m, m * 0.955, m * 0.87], [o[0], o[1], o[2]], face);
      const big = fbm(u * 3, v * 3, 4, N3, 3), salt = smooth(0.6, 0.78, fbm(u * 7 + 5, v * 7, 4, N2, 7)) * 0.3; mix3(o, o, [0.66, 0.62, 0.56], salt * (0.5 + 0.5 * (1 - face)));
      const soot = smooth(0.42, 0.8, big) * 0.15; o[0] *= 1 - soot; o[1] *= 1 - soot; o[2] *= 1 - soot * 0.95;
      o[4] = face * (0.72 + (g - 0.5) * 0.22 + (hs(ci, ri) - 0.5) * 0.14) - spall * 0.3 + f * 0.05 + (1 - face) * (0.12 + g * 0.1);
    }, true);
    T.brick = tex(p.canvas); T.brickN = tex(normalFrom(p, 2.6), false);
  });
  // cast concrete, 3 m to a tile: panels a metre and a half across, tie holes, air bubbles, hairline cracks, rain marks
  job('concrete', () => {
    const p = paint(1024, 1024, (u, v, x, y, o) => {
      const n = fbm(u * 5, v * 5, 5, N1, 5), f = fbm(u * 70, v * 70, 3, N2, 70), s = N3(u * 512, v * 512, 512), c = 0.56 + (n - 0.5) * 0.17 + (f - 0.5) * 0.09 + (s - 0.5) * 0.05;
      o[0] = c; o[1] = c * 0.982; o[2] = c * 0.94;
      const run = smooth(0.52, 0.85, fbm(u * 34, v * 1.0, 3, N3, 34)) * smooth(0.35, 0.7, fbm(u * 4 + 2, v * 2, 3, N2, 4)); o[0] *= 1 - run * 0.24; o[1] *= 1 - run * 0.24; o[2] *= 1 - run * 0.22;
      const seam = Math.max(smooth(0.0022, 0.0008, Math.abs((v * 2 % 1) - 0.5) / 2), smooth(0.0022, 0.0008, Math.abs((u * 2 % 1) - 0.5) / 2)), tone = N2(Math.floor(u * 2 + 0.5) % 2 * 3.7 + 0.5, Math.floor(v * 2 + 0.5) % 2 * 5.1 + 0.5, 64) - 0.5; o[0] *= 1 + tone * 0.1; o[1] *= 1 + tone * 0.1; o[2] *= 1 + tone * 0.1;
      const crack = smooth(0.972, 0.994, ridge(u * 3 + 1, v * 3, 5, N2, 3)) * smooth(0.45, 0.6, fbm(u * 3, v * 3 + 4, 3, N1, 3)), hx = ((u * 4) % 1) - 0.5, hy = ((v * 4) % 1) - 0.5, hole = smooth(0.02, 0.014, Math.hypot(hx, hy));
      const b = cell(u, v, 70, 9), pit = smooth(0.13, 0.05, b[0]) * (b[2] > 0.72 ? 1 : 0), dk = Math.max(seam * 0.35, crack * 0.55, hole * 0.62, pit * 0.45); o[0] *= 1 - dk; o[1] *= 1 - dk; o[2] *= 1 - dk;
      o[4] = 0.7 + (n - 0.5) * 0.25 + (f - 0.5) * 0.1 + (s - 0.5) * 0.05 - seam * 0.3 - crack * 0.4 - hole * 0.6 - pit * 0.35;
    }, true);
    T.concrete = tex(p.canvas); T.concreteN = tex(normalFrom(p, 1.7), false);
    // a plastered ceiling: roller marks, yellow water rings, hairline cracks, flakes of paint gone
    const q = paint(1024, 1024, (u, v, x, y, o) => {
      const n = fbm(u * 4, v * 4, 5, N1, 4), f = fbm(u * 90, v * 90, 3, N2, 90), c = 0.74 + (n - 0.5) * 0.12 + (f - 0.5) * 0.05; o[0] = c; o[1] = c * 0.975; o[2] = c * 0.91;
      const w = fbm(u * 3 + 7, v * 3, 4, N3, 3), ring = smooth(0.035, 0.0, Math.abs(w - 0.6)) * 0.8 + smooth(0.6, 0.72, w) * 0.45; mix3(o, o, [0.47, 0.37, 0.22], ring * 0.38);
      const fl = fbm(u * 9 + 3, v * 9, 5, N2, 9) + smooth(0.55, 0.75, w) * 0.12, gone = smooth(0.752, 0.762, fl), under = 0.55 + (f - 0.5) * 0.3 + (n - 0.5) * 0.3; mix3(o, o, [under, under * 0.93, under * 0.82], gone); const lip = smooth(0.725, 0.75, fl) - gone, crack = smooth(0.965, 0.99, ridge(u * 4, v * 4, 4, N1, 4)) * smooth(0.45, 0.6, n);
      o[0] *= 1 - crack * 0.5 + lip * 0.06; o[1] *= 1 - crack * 0.5 + lip * 0.06; o[2] *= 1 - crack * 0.5 + lip * 0.06; o[4] = 0.6 + (f - 0.5) * 0.14 - gone * 0.3 + lip * 0.16 - crack * 0.35;
    }, true);
    T.ceil = tex(q.canvas); T.ceilN = tex(normalFrom(q, 1.6), false);
  });
  // old wallpaper, 2.2 m to a tile: a printed pattern gone dull, seams lifting, strips torn down to the plaster
  job('plaster', () => {
    const papers = [[[0.56, 0.52, 0.41], [0.63, 0.59, 0.48], [0.47, 0.42, 0.31]], [[0.43, 0.51, 0.47], [0.50, 0.58, 0.535], [0.35, 0.42, 0.38]], [[0.57, 0.43, 0.38], [0.64, 0.51, 0.455], [0.47, 0.33, 0.285]]];
    const mk = (k) => paint(1024, 1024, (u, v, x, y, o) => {
      const [a, b, d] = papers[k], q = k === 0 ? 24 : 16, px = (u * q) % 1 - 0.5, st = smooth(0.24, 0.3, Math.abs(px)); mix3(o, a, b, st * 0.8);
      if (k === 0) { const l = smooth(0.03, 0.015, Math.abs(Math.abs(px) - 0.27)); mix3(o, o, d, l * 0.6); }
      else { const row = Math.floor(v * q), qx = (u * q + (row & 1) * 0.5) % 1 - 0.5, qy = (v * q) % 1 - 0.5, r = Math.hypot(qx, qy), an = Math.atan2(qy, qx), pet = k === 1 ? 0.2 + 0.08 * Math.cos(an * 5) : 0.17 + 0.09 * Math.abs(Math.cos(an * 2)); mix3(o, o, d, (smooth(pet, pet - 0.03, r) * 0.55 + smooth(0.02, 0.0, Math.abs(r - 0.32)) * 0.3)); mix3(o, o, b, smooth(0.07, 0.05, r)); }
      const n = fbm(u * 6, v * 6, 5, N1, 6), f = fbm(u * 80, v * 80, 3, N3, 80), sh = 0.9 + (n - 0.5) * 0.34 + (f - 0.5) * 0.1; o[0] *= sh; o[1] *= sh; o[2] *= sh;
      const water = smooth(0.5, 0.8, fbm(u * 5 + k * 2, v * 2, 5, N3, 5)); mix3(o, o, [o[0] * 0.78, o[1] * 0.68, o[2] * 0.5], water * 0.75);
      const sx = (u * 4 + 0.13) % 1, seam = smooth(0.006, 0.002, Math.abs(sx - 0.5)), t = fbm(u * 3 + k * 5, v * 3 + k, 4, N2, 3) * 0.7 + fbm(u * 22, v * 14, 3, N1, 22) * 0.3 + smooth(0.12, 0.0, Math.abs(sx - 0.5)) * 0.035, torn = smooth(0.692, 0.70, t), edge = smooth(0.674, 0.692, t) - torn;
      const pl = 0.62 + (f - 0.5) * 0.2 + (n - 0.5) * 0.16; mix3(o, o, [pl, pl * 0.95, pl * 0.85], torn); mix3(o, o, [0.76, 0.71, 0.61], edge * 0.8); // the paper's pale back along the tear
      const scr = smooth(0.985, 0.996, ridge(u * 7 + 2, v * 2, 3, N3, 7)); o[0] *= 1 - seam * 0.22 - scr * 0.25; o[1] *= 1 - seam * 0.22 - scr * 0.25; o[2] *= 1 - seam * 0.22 - scr * 0.25;
      o[4] = 0.6 - torn * 0.32 + edge * 0.22 + (f - 0.5) * 0.1 + seam * 0.1 - scr * 0.1;
    }, true);
    for (let k = 0; k < 3; k++) { const p = mk(k); T['plaster' + k] = tex(p.canvas); T['plaster' + k + 'N'] = tex(normalFrom(p, 1.5), false); }
  });
  job('tile', () => {
    const p = paint(512, 512, (u, v, x, y, o) => {
      const tx = u * 8, ty = v * 8, fx = tx % 1, fy = ty % 1, id = (Math.floor(tx) + Math.floor(ty)) % 2;
      const grout = 1 - smooth(0, 0.04, fx) * smooth(1, 0.96, fx) * smooth(0, 0.04, fy) * smooth(1, 0.96, fy);
      const c = id ? 0.55 : 0.2, n = fbm(u * 16, v * 16, 3, N1, 16);
      o[0] = c * (0.95 + n * 0.1); o[1] = c * (0.93 + n * 0.1); o[2] = c * (0.88 + n * 0.1);
      mix3(o, o, [0.18, 0.16, 0.13], grout);
      const dirt = smooth(0.45, 0.8, fbm(u * 4, v * 4, 4, N3, 4)); o[0] *= 1 - dirt * 0.5; o[1] *= 1 - dirt * 0.52; o[2] *= 1 - dirt * 0.55;
      o[4] = (1 - grout) * 0.6;
    }, true);
    T.tile = tex(p.canvas, true, 1, 1); T.tileN = tex(normalFrom(p, 3), false);
    const sw = paint(1024, 1024, (u, v, x, y, o) => {
      const tx = u * 4, ty = v * 4, fx = tx % 1, fy = ty % 1, e = Math.min(fx, 1 - fx, fy, 1 - fy), n = fbm(u * 8, v * 8, 5, N1, 8), f = fbm(u * 120, v * 120, 3, N2, 120), s = N3(u * 512, v * 512, 512), id = N2(Math.floor(tx) * 2.7 + 0.5, Math.floor(ty) * 3.9 + 0.5, 64);
      const seam = 1 - smooth(0.004, 0.011, e + (f - 0.5) * 0.006), trowel = smooth(0.05, 0.03, e) * (1 - seam), c = 0.55 + (n - 0.5) * 0.15 + (f - 0.5) * 0.1 + (s - 0.5) * 0.09 + (id - 0.5) * 0.12 + trowel * 0.03; o[0] = c; o[1] = c * 0.975; o[2] = c * 0.925;
      const crack = smooth(0.962, 0.988, ridge(u * 4 + 2, v * 4, 5, N3, 4)) * smooth(0.5, 0.62, fbm(u * 3 + 6, v * 3, 3, N1, 3)), b = cell(u, v, 26, 21), gum = smooth(0.12, 0.09, b[0]) * (b[2] > 0.955 ? 1 : 0), stain = smooth(0.5, 0.78, fbm(u * 5 + 3, v * 5, 4, N2, 5)) * 0.24;
      const d = 1 - Math.max(stain, crack * 0.5, gum * 0.45); o[0] *= d; o[1] *= d; o[2] *= d; mix3(o, o, [0.23, 0.2, 0.15], seam * 0.85); mix3(o, o, [0.2, 0.25, 0.1], seam * smooth(0.55, 0.66, fbm(u * 24, v * 24, 2, N3, 24)));
      o[4] = 0.7 - seam * 0.5 - crack * 0.35 + (f - 0.5) * 0.12 + (s - 0.5) * 0.08 + gum * 0.03 - trowel * 0.03;
    }, true);
    T.sidewalk = tex(sw.canvas); T.sidewalkN = tex(normalFrom(sw, 1.9), false);
    const carpet = paint(256, 256, (u, v, x, y, o) => {
      const n = N2(u * 256, v * 256, 256), m = fbm(u * 4, v * 4, 4, N1, 4);
      const c = 0.18 + n * 0.06; o[0] = c * 1.4; o[1] = c * 0.8; o[2] = c * 0.7;
      const stain = smooth(0.55, 0.7, m); o[0] *= 1 - stain * 0.5; o[1] *= 1 - stain * 0.5; o[2] *= 1 - stain * 0.5;
      o[4] = n;
    }, true);
    T.carpet = tex(carpet.canvas, true, 2, 2); T.carpetN = tex(normalFrom(carpet, 3), false, 2, 2);
  });
  // Polish 1 (2026-12-26): the insides of buildings. Neutral pictures, coloured by the material that uses them (furniture.js),
  // so one picture serves a dozen rooms. A wall picture is one storey high: its bottom is the floor, its top the ceiling.
  job('roomWall', () => {
    const mk = (dado) => paint(1024, 1024, (u, v, x, y, o) => {
      const n = fbm(u * 5, v * 5, 5, N1, 5), f = fbm(u * 90, v * 90, 3, N3, 90), roll = fbm(u * 150, v * 14, 2, N2, 150), hgt = 1 - v; // hgt: 0 at the floor
      let c = 0.74 + (n - 0.5) * 0.10 + (f - 0.5) * 0.035 + (roll - 0.5) * 0.03, h = 0.5 + (f - 0.5) * 0.16 + (roll - 0.5) * 0.1;
      if (dado) { const low = smooth(0.404, 0.4, hgt); c = lerp(c, c * 0.62, low); const line = smooth(0.4, 0.402, hgt) * smooth(0.414, 0.412, hgt); c = lerp(c, 0.2, line * 0.9); h += line * 0.05; }
      o[0] = c; o[1] = c; o[2] = c;
      const grime = smooth(0.2, 0.0, hgt + (n - 0.5) * 0.2) * 0.42 + smooth(0.52, 0.8, fbm(u * 3 + 7, v * 3, 5, N2, 3)) * 0.2; mix3(o, o, [0.30, 0.25, 0.18], grime);
      const run = smooth(0.56, 0.78, fbm(u * 22 + 3, v * 1.2 + 1, 4, N3, 22)) * smooth(0.55, 0.98, hgt) * smooth(0.42, 0.6, fbm(u * 3 + 1, 2.5, 3, N1, 3)); mix3(o, o, [0.42, 0.31, 0.17], run * 0.5); // damp down from the ceiling
      const scuff = smooth(0.975, 0.992, ridge(u * 9, v * 26, 3, N1, 9)) * smooth(0.34, 0.24, hgt); mix3(o, o, [0.2, 0.18, 0.16], scuff * 0.55);
      const t = fbm(u * 4 + 2, v * 4 + 5, 4, N3, 4) * 0.62 + fbm(u * 30, v * 30, 3, N1, 30) * 0.38 + smooth(0.16, 0, hgt) * 0.05, chip = smooth(0.688, 0.697, t), lip = smooth(0.676, 0.688, t) * (1 - chip);
      const pl = 0.56 + (f - 0.5) * 0.24 + (n - 0.5) * 0.14; mix3(o, o, [pl, pl * 0.94, pl * 0.84], chip); mix3(o, o, [0.9, 0.88, 0.84], lip * 0.45); h += lip * 0.12 - chip * 0.28;
      const crack = smooth(0.978, 0.994, ridge(u * 3 + 4, v * 3 + 1, 5, N2, 3)) * smooth(0.46, 0.6, fbm(u * 3 + 9, v * 3 + 2, 3, N1, 3)); mix3(o, o, [0.16, 0.14, 0.12], crack * 0.75); h -= crack * 0.2;
      o[4] = h;
    }, true);
    const a = mk(false); T.wallPaint = tex(a.canvas); T.wallPaintN = tex(normalFrom(a, 1.7), false);
    const b = mk(true); T.wallDado = tex(b.canvas); T.wallDadoN = tex(normalFrom(b, 1.7), false);
  });
  job('roomFloor', () => {
    // vinyl tiles, 30 cm: speckled, waxed once, now scratched, a few lifted or gone down to the black glue
    const p = paint(1024, 1024, (u, v, x, y, o) => {
      const tx = u * 8, ty = v * 8, fx = tx % 1, fy = ty % 1, ix = Math.floor(tx), iy = Math.floor(ty), id = N2(ix * 5.3 + 0.5, iy * 9.1 + 0.5, 512), id2 = N1(ix * 3.1 + 0.5, iy * 7.7 + 0.5, 512), e = Math.min(fx, 1 - fx, fy, 1 - fy);
      const seam = smooth(0.012, 0.004, e), chipc = cell(u, v, 90, 9), s = N3(u * 700, v * 700, 700), n = fbm(u * 6, v * 6, 4, N1, 6), along = (ix + iy) & 1 ? fbm(u * 6, v * 110, 3, N2, 6) : fbm(u * 110, v * 6, 3, N2, 110);
      let c = 0.62 + (id - 0.5) * 0.11 + (n - 0.5) * 0.08 + (along - 0.5) * 0.09 + (s - 0.5) * 0.05; const sp = smooth(0.3, 0.2, chipc[0]); c += sp * (chipc[2] > 0.6 ? 0.16 : chipc[2] < 0.3 ? -0.2 : 0);
      o[0] = c; o[1] = c; o[2] = c; let h = 0.5 + (id2 - 0.5) * 0.05 - seam * 0.25 + (s - 0.5) * 0.02;
      const gone = id2 > 0.86 && id > 0.55 ? smooth(0.0, 0.03, e) : 0; mix3(o, o, [0.12 + s * 0.05, 0.105 + s * 0.05, 0.09 + s * 0.04], gone); h -= gone * 0.3;
      const brk = smooth(0.965, 0.985, ridge(u * 7, v * 7, 4, N3, 7)) * (id > 0.52 ? 1 : 0); mix3(o, o, [0.13, 0.11, 0.09], brk * 0.8); h -= brk * 0.12;
      const dirt = smooth(0.42, 0.8, fbm(u * 4 + 2, v * 4 + 6, 5, N2, 4)), foot = smooth(0.5, 0.72, fbm(u * 14, v * 14 + 3, 4, N3, 14)); mix3(o, o, [0.24, 0.2, 0.145], dirt * 0.55 + foot * 0.12); mix3(o, o, [0.1, 0.085, 0.065], seam * 0.8);
      o[4] = h;
    }, true);
    T.lino = tex(p.canvas); T.linoN = tex(normalFrom(p, 1.5), false);
    // ceiling tiles in a steel grid, 60 cm: pin holes, yellow rings, some sagging, some fallen out
    const q = paint(1024, 1024, (u, v, x, y, o) => {
      const tx = u * 4, ty = v * 4, fx = tx % 1, fy = ty % 1, ix = Math.floor(tx), iy = Math.floor(ty), id = N2(ix * 11.3 + 0.5, iy * 4.7 + 0.5, 512), e = Math.min(fx, 1 - fx, fy, 1 - fy), bar = smooth(0.026, 0.02, e), n = fbm(u * 7, v * 7, 5, N1, 7), s = N3(u * 512, v * 512, 512);
      const hole = cell(u, v, 120, 31), pin = smooth(0.2, 0.12, hole[0]) * (hole[2] > 0.35 ? 1 : 0), worm = smooth(0.94, 0.975, ridge(u * 40, v * 40, 2, N2, 40)) * 0.6; let c = 0.7 + (n - 0.5) * 0.06 + (id - 0.5) * 0.05 + (s - 0.5) * 0.05 - pin * 0.22 - worm * 0.14;
      o[0] = c; o[1] = c * 0.98; o[2] = c * 0.93; const gone = id > 0.8 ? 1 : 0; let h = 0.45 - pin * 0.12 - worm * 0.08;
      const w = fbm(u * 3 + ix, v * 3 + iy * 2, 5, N3, 0), ring = smooth(0.54, 0.57, w), rim = smooth(0.535, 0.553, w) * smooth(0.585, 0.565, w); if (id < 0.42) { mix3(o, o, [0.5, 0.38, 0.22], ring * 0.45); mix3(o, o, [0.32, 0.2, 0.1], rim * 0.6); }
      if (gone) { const d = 0.035 + n * 0.03 + smooth(0.96, 0.98, ridge(u * 9, v * 9, 2, N1, 9)) * 0.06; mix3(o, o, [d, d * 0.95, d * 0.9], 1); h = 0.1; } mix3(o, o, [0.72, 0.71, 0.68], bar); if (bar > 0.5) h = 0.75; const sh = smooth(0.05, 0.026, e) * (1 - bar); o[0] *= 1 - sh * 0.45; o[1] *= 1 - sh * 0.45; o[2] *= 1 - sh * 0.45;
      const rust = bar * smooth(0.55, 0.7, fbm(u * 20, v * 20, 3, N3, 20)); mix3(o, o, [0.36, 0.2, 0.1], rust * 0.7); o[4] = h;
    }, true);
    T.acoustic = tex(q.canvas); T.acousticN = tex(normalFrom(q, 2.0), false);
  });
  job('roomThings', () => {
    // sheet steel painted at a factory: white goods, lockers, cabinets. Orange peel, rust from chips and edges, greasy hands
    const p = paint(512, 512, (u, v, x, y, o) => {
      const n = fbm(u * 5, v * 5, 5, N1, 5), peel = fbm(u * 120, v * 120, 2, N3, 120), t = fbm(u * 6 + 3, v * 6, 5, N2, 6) * 0.7 + fbm(u * 40, v * 40, 3, N3, 40) * 0.3, chip = smooth(0.735, 0.747, t), rim = smooth(0.708, 0.735, t) * (1 - chip);
      const c = 0.76 + (n - 0.5) * 0.08 + (peel - 0.5) * 0.02; o[0] = c; o[1] = c; o[2] = c; const grime = smooth(0.48, 0.8, fbm(u * 3 + 5, v * 3 + 1, 5, N3, 3)); mix3(o, o, [0.33, 0.27, 0.19], grime * 0.42 + smooth(0.75, 1, v) * 0.14);
      const drip = smooth(0.6, 0.78, fbm(u * 34, v * 1.5, 3, N1, 34)) * smooth(0.55, 0.64, t + 0.02); mix3(o, o, [0.42, 0.22, 0.1], Math.max(rim * 0.55, drip * 0.4)); const r2 = 0.2 + (peel - 0.5) * 0.12 + n * 0.1; mix3(o, o, [r2 * 1.2, r2 * 0.62, r2 * 0.36], chip);
      const scr = smooth(0.988, 0.997, ridge(u * 8, v * 3, 3, N2, 8)); mix3(o, o, [0.48, 0.47, 0.45], scr * 0.6); o[4] = 0.5 + (peel - 0.5) * 0.06 - chip * 0.2 - scr * 0.08 + rim * 0.03;
    }, true);
    T.enamel = tex(p.canvas); T.enamelN = tex(normalFrom(p, 1.2), false);
    // furniture wood: one sheet of straight grain with darker pores, rings from cups, scratches, worn varnish. The grain runs along u
    const w = paint(1024, 512, (u, v, x, y, o) => {
      const warp = (fbm(u * 2, v * 3, 3, N1, 2) - 0.5) * 0.045, gv = v + warp, g1 = fbm(u * 1, gv * 30, 4, N2, 1), g2 = fbm(u * 3, gv * 170, 3, N3, 3), pore = smooth(0.62, 0.8, fbm(u * 5, gv * 300, 2, N1, 5)), cath = 0.5 + 0.5 * Math.sin((gv * 11 + fbm(u * 1, gv * 4, 2, N3, 1) * 5) * 6.28);
      let c = 0.62 + (g1 - 0.5) * 0.30 + (g2 - 0.5) * 0.12 + (cath - 0.5) * 0.09 - pore * 0.1; o[0] = c; o[1] = c * 0.93; o[2] = c * 0.84; let h = 0.5 + (g2 - 0.5) * 0.1 - pore * 0.16;
      const bare = smooth(0.56, 0.68, fbm(u * 4 + 4, v * 3 + 2, 5, N2, 4)); mix3(o, o, [c * 1.12, c * 1.06, c * 0.98], bare * 0.6); const scr = smooth(0.985, 0.996, ridge(u * 6 + 3, v * 4 + 1, 3, N1, 6)); mix3(o, o, [0.32, 0.27, 0.21], scr * 0.7); h -= scr * 0.12;
      const dirt = smooth(0.52, 0.8, fbm(u * 5 + 9, v * 4 + 3, 4, N3, 5)); mix3(o, o, [0.22, 0.17, 0.12], dirt * 0.5); for (const [a, b, r] of [[0.3, 0.4, 0.035], [0.36, 0.52, 0.034], [0.78, 0.7, 0.04]]) { const d = Math.hypot((u - a) * 2, v - b); mix3(o, o, [0.24, 0.17, 0.1], smooth(0.004, 0.001, Math.abs(d - r)) * 0.5); }
      o[4] = h;
    }, true);
    T.veneer = tex(w.canvas); T.veneerN = tex(normalFrom(w, 1.4), false);
    // woven upholstery: over and under, pilled, a few dark old stains, a rubbed patch
    const k = paint(512, 512, (u, v, x, y, o) => {
      const q = 72, a = Math.sin(u * q * 6.283), b = Math.sin(v * q * 6.283), over = (Math.floor(u * q) + Math.floor(v * q)) & 1, th = over ? Math.abs(a) : Math.abs(b), n = fbm(u * 6, v * 6, 4, N1, 6), sl = fbm(u * 50, v * 50, 2, N3, 50);
      let c = 0.5 + th * 0.2 + (over ? 0.05 : 0) + (n - 0.5) * 0.12 + (sl - 0.5) * 0.14; o[0] = c; o[1] = c; o[2] = c; const st = smooth(0.58, 0.86, fbm(u * 3 + 6, v * 3 + 2, 4, N2, 3)); mix3(o, o, [0.24, 0.2, 0.16], st * 0.5); const rub = smooth(0.55, 0.75, fbm(u * 4, v * 4 + 8, 4, N3, 4)); mix3(o, o, [0.78, 0.76, 0.72], rub * 0.22);
      o[4] = 0.35 + th * 0.35 + (sl - 0.5) * 0.12;
    }, true);
    T.weave = tex(k.canvas); T.weaveN = tex(normalFrom(k, 1.6), false);
  });
  // four rugs on one sheet: a red Persian field, a blue one, a plain wool one with stripes, a braided oval
  job('rugs', () => {
    const R = [[[0.36, 0.08, 0.07], [0.09, 0.10, 0.17], [0.60, 0.48, 0.30]], [[0.10, 0.15, 0.25], [0.33, 0.10, 0.08], [0.58, 0.52, 0.40]], [[0.46, 0.41, 0.33], [0.26, 0.16, 0.10], [0.16, 0.20, 0.18]], [[0.30, 0.25, 0.17], [0.20, 0.27, 0.23], [0.45, 0.22, 0.14]]];
    const p = paint(1024, 1024, (u, v, x, y, o) => {
      const i = (u > 0.5 ? 1 : 0) + (v > 0.5 ? 2 : 0), a = (u * 2) % 1, b = (v * 2) % 1, [f, d, l] = R[i], ex = Math.min(a, 1 - a) * 3, ey = Math.min(b, 1 - b) * 2, e = Math.min(ex, ey), X = (a - 0.5) * 3, Y = (b - 0.5) * 2, kn = N3(u * 520, v * 520, 520), row = Math.sin(v * 1024 * 1.57);
      mix3(o, f, f, 0);
      if (i < 2) {
        const pet = (cx, cy, r, k) => { const dx = X - cx, dy = Y - cy, dd = Math.hypot(dx, dy), an = Math.atan2(dy, dx); return smooth(0.02, 0, dd - r * (0.72 + 0.28 * Math.cos(an * k))); };
        const med = Math.abs(X) * 0.72 + Math.abs(Y) * 1.1; if (med < 0.62) mix3(o, o, d, 1); if (Math.abs(med - 0.62) < 0.025) mix3(o, o, l, 1); mix3(o, o, l, pet(0, 0, 0.26, 8)); mix3(o, o, f, pet(0, 0, 0.15, 8)); for (const s of [-1, 1]) { mix3(o, o, l, pet(s * 0.52, 0, 0.1, 5)); mix3(o, o, l, pet(0, s * 0.36, 0.08, 5)); for (const t of [-1, 1]) mix3(o, o, i ? l : d, pet(s * 0.86, t * 0.52, 0.17, 6)); }
        const gx = ((X * 4 + 50) % 1) - 0.5, gy = ((Y * 4 + 50) % 1) - 0.5; if (med > 0.66) mix3(o, o, l, smooth(0.11, 0.07, Math.abs(gx) + Math.abs(gy)) * 0.55);
        if (e < 0.24) { mix3(o, o, d, 1); const s = ((ex < ey ? Y : X) * 5 + 50) % 1 - 0.5, t = (e - 0.12) * 5; mix3(o, o, l, smooth(0.32, 0.26, Math.abs(s) + Math.abs(t))); mix3(o, o, f, smooth(0.17, 0.12, Math.abs(s) + Math.abs(t))); } if (Math.abs(e - 0.24) < 0.012 || Math.abs(e - 0.03) < 0.012) mix3(o, o, l, 1);
      } else if (i === 2) { const s = Math.abs(X); if (s > 1.12 && s < 1.2 || s > 1.26 && s < 1.3) mix3(o, o, d, 1); if (s > 1.0 && s < 1.06) mix3(o, o, l, 1); }
      else { const el = Math.hypot(X / 1.46, Y / 0.96), k = Math.floor(el * 9); mix3(o, o, k % 3 === 0 ? d : k % 3 === 1 ? f : l, 1); if (Math.abs((el * 9) % 1 - 0.5) > 0.44) { o[0] *= 0.6; o[1] *= 0.6; o[2] *= 0.6; } if (el > 1) o[3] = 0; }
      const n = fbm(u * 10, v * 10, 5, N1, 10), sh = 0.84 + (kn - 0.5) * 0.3 + row * 0.05 + (n - 0.5) * 0.26; o[0] *= sh; o[1] *= sh; o[2] *= sh; const dirt = smooth(0.5, 0.75, fbm(u * 7 + 3, v * 7, 5, N2, 7)); mix3(o, o, [0.15, 0.12, 0.085], dirt * 0.6); const worn = smooth(0.62, 0.74, fbm(u * 8 + 1, v * 8 + 5, 4, N3, 8)); mix3(o, o, [0.42, 0.37, 0.28], worn * 0.45);
      const fray = e + (fbm(u * 60, v * 60, 2, N2, 60) - 0.5) * 0.05; if (i < 3 && fray < 0.006) o[3] = 0; o[4] = kn * 0.6 + 0.2 + row * 0.1;
    }, true);
    T.rugs = tex(p.canvas); T.rugsN = tex(normalFrom(p, 1.6), false);
  });
  // round 11i: a tower's face from far off: twenty floors of windows, some still curtained, a few with someone's lamp
  job('tower', () => {
    const c = canvasOf(256, 1024), ctx = c.getContext('2d'), r = rng(4117); ctx.fillStyle = '#9a9690'; ctx.fillRect(0, 0, 256, 1024);
    const FN = 20, fh = 1024 / FN;
    for (let i = 0; i < 1600; i++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '40,34,28' : '190,186,178'},${(r() * 0.1).toFixed(3)})`; ctx.fillRect(r() * 256, r() * 1024, 2 + r() * 10, 4 + r() * 60); }
    for (let f = 0; f < FN; f++) for (let k = 0; k < 4; k++) {
      const x = 14 + k * 60, y = f * fh + 12, w = 46, h = fh * 0.56, q = r();
      ctx.fillStyle = q < 0.06 ? '#c9a566' : q < 0.3 ? '#4a4f50' : q < 0.4 ? '#0c0f12' : '#1c2832'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(160,185,205,0.25)'; if (q > 0.4) ctx.fillRect(x, y, w, h * 0.35); ctx.fillStyle = '#6c6862'; ctx.fillRect(x + w / 2 - 1, y, 2, h); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, y + h, w, 3);
      if (q > 0.4 && q < 0.47) { ctx.fillStyle = 'rgba(20,14,10,0.55)'; ctx.fillRect(x - 3, y - 14, w + 6, 16); }
    }
    T.tower = tex(c);
  });
  // round 11h: the underground stations: small white glazed tiles laid like bricks (chipped, stained, some gone), and a
  // speckled poured-stone floor worn dark where people walked
  job('metro', () => {
    const p = paint(1024, 1024, (u, v, x, y, o) => {
      const ry = v * 24, row = Math.floor(ry), rx = u * 12 + (row & 1) * 0.5, col = Math.floor(rx) % 12, fx = rx % 1, fy = ry % 1;
      const face = smooth(0, 0.045, fx) * smooth(1, 0.955, fx) * smooth(0, 0.09, fy) * smooth(1, 0.91, fy);
      const id = N2(col * 7.3 + 0.5, row * 3.7 + 0.5, 512), n = fbm(u * 10, v * 10, 4, N1, 10), big = fbm(u * 3, v * 3, 4, N3, 3);
      const gone = smooth(0.8, 0.82, id) * smooth(0.52, 0.6, big), crack = smooth(0.955, 0.985, ridge(u * 5, v * 5, 4, N2, 5));
      const c = 0.6 + (id - 0.5) * 0.1 + (n - 0.5) * 0.06;
      o[0] = c; o[1] = c * 0.985; o[2] = c * 0.93;
      mix3(o, o, [0.1, 0.09, 0.075], 1 - face);
      mix3(o, o, [0.2, 0.18, 0.15], gone);
      const run = smooth(0.52, 0.8, fbm(u * 26, 3.5, 4, N3, 26)) * smooth(0.35, 0.65, big); // rusty water running down
      mix3(o, o, [0.3, 0.17, 0.08], run * 0.55);
      const dirt = smooth(0.42, 0.85, fbm(u * 5 + 3, v * 5, 5, N2, 5)); o[0] *= 1 - dirt * 0.5; o[1] *= 1 - dirt * 0.52; o[2] *= 1 - dirt * 0.56;
      o[0] *= 1 - crack * 0.5; o[1] *= 1 - crack * 0.5; o[2] *= 1 - crack * 0.5;
      o[4] = face * 0.6 * (1 - gone) + gone * n * 0.25 - crack * 0.2;
    }, true);
    T.metro = tex(p.canvas); T.metroN = tex(normalFrom(p, 3.2), false);
    const q = paint(512, 512, (u, v, x, y, o) => {
      const chip = cell(u, v, 46, 5), s = N2(Math.floor(u * 512) * 0.37, Math.floor(v * 512) * 0.61, 512), n = fbm(u * 6, v * 6, 4, N1, 6);
      const c = 0.27 + (n - 0.5) * 0.1; o[0] = c; o[1] = c * 0.97; o[2] = c * 0.91;
      const k = smooth(0.32, 0.22, chip[0]); mix3(o, o, chip[2] > 0.66 ? [0.5, 0.47, 0.42] : chip[2] > 0.33 ? [0.12, 0.11, 0.1] : [0.34, 0.2, 0.15], k * 0.75);
      const seam = Math.max(smooth(0.006, 0.002, Math.abs((u * 2 % 1) - 0.5)), smooth(0.006, 0.002, Math.abs((v * 2 % 1) - 0.5))); mix3(o, o, [0.3, 0.24, 0.12], seam); // brass strips
      const dirt = smooth(0.45, 0.8, fbm(u * 4 + 1, v * 4, 5, N3, 4)); o[0] *= 1 - dirt * 0.55; o[1] *= 1 - dirt * 0.56; o[2] *= 1 - dirt * 0.58;
      o[4] = 0.5 + s * 0.05 - seam * 0.05 - dirt * 0.08;
    }, true);
    T.terrazzo = tex(q.canvas); T.terrazzoN = tex(normalFrom(q, 1.5), false);
  });
  job('farTower', () => { // one side of a high block seen from far off: floors, rows of windows, some gone, soot over some
    const W = 128, H = 256, nx = 9, ny = 18, r = rng(311), hole = []; for (let i = 0; i < nx * ny; i++) hole.push(r()); const burn = [[r(), 0.3 + r() * 0.5], [r(), 0.4 + r() * 0.5]];
    const p = paint(W, H, (u, v, x, y, o) => { const cx = u * nx, cy = v * ny, i = Math.floor(cx), j = Math.floor(cy), fx = cx - i, fy = cy - j, h = hole[(j * nx + i) % hole.length], win = fx > 0.22 && fx < 0.80 && fy > 0.24 && fy < 0.80;
      let c = 0.80 + (N3(u * 20, v * 40, 20) - 0.5) * 0.16; if (fy < 0.08) c *= 0.82; let q = [c, c, c]; if (win) q = h < 0.16 ? [0.05, 0.05, 0.05] : h < 0.60 ? [0.20, 0.23, 0.26] : [0.30, 0.34, 0.38]; let so = 0; for (const b of burn) so = Math.max(so, smooth(0.20, 0.0, Math.hypot(u - b[0], (v - b[1]) * 1.6))); so = Math.max(so, smooth(0.6, 0.9, fbm(u * 3, v * 2, 3, N2, 3)) * 0.4); for (let k = 0; k < 3; k++) o[k] = q[k] * (1 - so * 0.75); }, false);
    T.farTower = tex(p.canvas, true);
    const h = paint(128, 64, (u, v, x, y, o) => { const cx = u * 4, i = Math.floor(cx), fx = cx - i, fy = 1 - v, win = i !== 1 && fx > 0.28 && fx < 0.72 && fy > 0.42 && fy < 0.76, door = i === 1 && fx > 0.32 && fx < 0.68 && fy < 0.70, c = 0.82 + (N3(u * 14, v * 8, 14) - 0.5) * 0.2 - (Math.sin(v * 95) > 0.86 ? 0.07 : 0) - smooth(0.16, 0.0, fy) * 0.25; o[0] = win ? 0.13 : door ? 0.20 : c; o[1] = win ? 0.15 : door ? 0.16 : c; o[2] = win ? 0.17 : door ? 0.13 : c; if (!win && !door && (i !== 1 ? fx > 0.24 && fx < 0.76 && fy > 0.38 && fy < 0.80 : fx > 0.28 && fx < 0.72 && fy < 0.75)) { o[0] = o[1] = o[2] = 0.92; } }, false);
    T.farHouse = tex(h.canvas, true);
  });
  job('skyline', () => {
    // distant ruined city skyline silhouette (alpha), with a few dead window lights
    const c = canvasOf(2048, 256), ctx = c.getContext('2d'), r = rng(77);
    ctx.fillStyle = '#fff';
    let x = 0;
    while (x < 2048) {
      const w = 20 + r() * 70, h = 30 + Math.pow(r(), 1.8) * 190, top = 256 - h;
      ctx.fillRect(x, top, w, h);
      if (r() < 0.4) { const cut = r() * w * 0.6; ctx.clearRect(x + w - cut, top, cut, r() * 30); }
      if (r() < 0.25) { ctx.fillRect(x + w * 0.45, top - 30, 2, 30); }
      x += w + (r() < 0.3 ? r() * 20 : 0);
    }
    T.skyline = tex(c, false); T.skyline.wrapT = THREE.ClampToEdgeWrapping; T.skyline.repeat.set(2, 1);
  });

  // ---------- running the jobs ----------
  // Every job is independent: it paints its own canvases and only writes its own keys of T.
  // So the jobs can run in parallel in background workers (js/tex_worker.js loads this same file
  // and paints there). Anything the workers can't finish is painted here on the main thread.
  Z.texJobNames = jobs.map(j => j[0]);
  Z.runTexJob = (name) => { const j = jobs.find(q => q[0] === name); if (j) j[1](); };

  // Rough cost of each job, so the heavy ones start first and the workers finish together.
  const COST = { gTurf: 9, gLitter: 8, gDirt: 8, gMoss: 8, metro: 9, foliage: 9, wskin: 11, wfur: 8, wclothA: 10, wclothB: 10, wclothC: 10, whair: 7, cars: 10, plaster: 12, roomWall: 13, roomFloor: 11, roomThings: 9, rugs: 8, floor: 7, clap: 7, wood: 7, cloth: 2, asphalt: 6, brick: 8, barrel: 4, gear: 4, rock: 2, ground: 2, concrete: 9, barn: 7, bark: 2, tile: 6 };
  const canUseWorkers = () => {
    try {
      if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') return false;
      if (typeof OffscreenCanvas.prototype.transferToImageBitmap !== 'function') return false;
      return !!new OffscreenCanvas(1, 1).getContext('2d');
    } catch (e) { return false; }
  };
  // Rebuild a worker's textures on the main thread: copy each bitmap onto a normal canvas so the
  // engine uploads it exactly as before (same flipY and alpha handling as a painted canvas).
  let tiny = null;
  const blank = (c) => {
    if (!tiny) { const k = canvasOf(8, 8); tiny = k.getContext('2d', { willReadFrequently: true }); } if (!tiny || !tiny.getImageData) return false;
    tiny.clearRect(0, 0, 8, 8); tiny.drawImage(c, 0, 0, 8, 8); const d = tiny.getImageData(0, 0, 8, 8).data; if (!d || d.length < 256) return false; for (let i = 0; i < 256; i++) if ((i & 3) !== 3 ? d[i] : (d[i] && d[i] !== 255)) return false; return true;
  };
  function adopt(data) {
    const canv = data.bitmaps.map(b => {
      const c = canvasOf(b.width, b.height);
      c.getContext('2d').drawImage(b, 0, 0);
      if (b.close) b.close();
      return c;
    });
    // now and then a graphics driver hands back an empty picture, and every boulder in the world is black: such a job is painted again here
    for (const e of data.out) if (blank(canv[e.img])) { (Z.texRedo = Z.texRedo || []).push(data.job); throw new Error('came back empty: ' + e.key); }
    for (const e of data.out) {
      const t = tex(canv[e.img], e.srgb, e.rx, e.ry);
      t.wrapS = e.wrapS === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      t.wrapT = e.wrapT === 'clamp' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      T[e.key] = t;
    }
  }
  function paintInWorkers(onJob) {
    const queue = Z.texJobNames.slice().sort((a, b) => (COST[b] || 1) - (COST[a] || 1));
    const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1, queue.length));
    return new Promise((resolve) => {
      const workers = []; let live = 0, finished = false, stall = null;
      const finish = () => {
        if (finished) return; finished = true; clearTimeout(stall);
        for (const w of workers) { try { w.terminate(); } catch (e) { /* already gone */ } }
        resolve();
      };
      // If nothing comes back for a long while, give up and let the main thread paint the rest.
      const kick = () => { clearTimeout(stall); stall = setTimeout(finish, 20000); };
      const feed = (w) => {
        if (finished) return;
        if (!queue.length) { w.busy = null; if (!workers.some(q => q.busy)) finish(); return; }
        w.busy = queue.shift(); w.postMessage({ job: w.busy });
      };
      const drop = (w) => { if (w.dead) return; w.dead = true; live--; w.busy = null; try { w.terminate(); } catch (e) { /* gone */ } if (live <= 0 || !workers.some(q => q.busy)) finish(); };
      for (let i = 0; i < n; i++) {
        let w;
        try { w = new Worker('/js/tex_worker.js'); } catch (e) { break; }
        workers.push(w); live++;
        w.onmessage = (ev) => {
          const d = ev.data; kick();
          if (d && d.job && !d.error) { try { adopt(d); onJob(d.job); } catch (e) { console.warn('texture worker result failed', d.job, e); } }
          else if (d && d.error) console.warn('texture worker job failed', d.job, d.error);
          feed(w);
        };
        w.onerror = (e) => { console.warn('texture worker stopped', e && e.message); if (e && e.preventDefault) e.preventDefault(); drop(w); };
        feed(w);
      }
      if (!workers.length) finish(); else kick();
    });
  }

  Z.buildTextures = async (onProgress) => {
    const done = new Set();
    const report = (name) => { done.add(name); onProgress && onProgress(done.size / jobs.length, name); };
    if (canUseWorkers()) {
      try { await paintInWorkers(report); } catch (e) { console.warn('texture workers unavailable', e); }
    }
    // Paint whatever is left here, yielding between jobs so the loading bar moves.
    for (let i = 0; i < jobs.length; i++) {
      if (done.has(jobs[i][0])) continue;
      jobs[i][1]();
      report(jobs[i][0]);
      await new Promise(r => setTimeout(r, 0));
    }
    return T;
  };
  Z.T = T;
})();
