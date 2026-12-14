// ============================================================================
// OFF-THREAD WEB WORKER TERRAIN HEIGHTFIELD GENERATOR (ZERO CHUNK STUTTER!)
// Computes terrain positions, analytical normals, UVs, and snow/biome vertex
// colors off the main thread using Transferable Float32Arrays.
// ============================================================================
'use strict';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function makeNoise(seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const p = new Uint8Array(512), g = new Float32Array(256);
  for (let i = 0; i < 256; i++) { p[i] = i; g[i] = rnd(); }
  for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  return (x, y) => {
    const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = p[p[xi] + yi], b = p[p[xi + 1] + yi], c = p[p[xi] + yi + 1], d = p[p[xi + 1] + yi + 1];
    return lerp(lerp(g[a], g[b], u), lerp(g[c], g[d], u), v);
  };
}
const N1 = makeNoise(11), N2 = makeNoise(37), N3 = makeNoise(91);
const fbm = (x, y, oct, n) => { let v = 0, a = 0.5, f = 1, s = 0; for (let i = 0; i < oct; i++) { v += a * n(x * f, y * f); s += a; a *= 0.5; f *= 2.02; } return v / s; };
const ridge = (x, y, oct, n) => { let v = 0, a = 0.5, f = 1, s = 0; for (let i = 0; i < oct; i++) { v += a * (1 - Math.abs(n(x * f, y * f) * 2 - 1)); s += a; a *= 0.5; f *= 2.03; } return v / s; };

self.onmessage = (ev) => {
  const { id, ox, oz, CH, seg, seed, urban, snow, heights } = ev.data;
  const verts = (seg + 1) * (seg + 1);
  const pos = new Float32Array(verts * 3);
  const nrm = new Float32Array(verts * 3);
  const uv = new Float32Array(verts * 2);
  const col = new Float32Array(verts * 3);
  const step = CH / seg;

  // Fill positions & UVs from sampled height grid (with 1-cell border padding for exact analytical normals)
  const stride = seg + 3;
  const hAt = (ix, iz) => heights[(iz + 1) * stride + (ix + 1)];

  for (let iz = 0; iz <= seg; iz++) {
    const lz = -CH * 0.5 + iz * step;
    const wz = lz + oz;
    for (let ix = 0; ix <= seg; ix++) {
      const lx = -CH * 0.5 + ix * step;
      const wx = lx + ox;
      const idx = iz * (seg + 1) + ix;
      const y = hAt(ix, iz);
      pos[idx * 3] = lx;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = lz;

      const hxL = hAt(ix - 1, iz), hxR = hAt(ix + 1, iz);
      const hzU = hAt(ix, iz - 1), hzD = hAt(ix, iz + 1);
      let nx = hxL - hxR, ny = 2 * step, nz = hzU - hzD;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      nrm[idx * 3] = nx; nrm[idx * 3 + 1] = ny; nrm[idx * 3 + 2] = nz;

      uv[idx * 2] = wx / 3.6;
      uv[idx * 2 + 1] = -wz / 3.6;

      const m = fbm(wx * 0.05, wz * 0.05, 3, N2), slope = 1 - ny;
      let tint = 0.72 + m * 0.5 - slope * 1.5;
      if (urban) tint *= 0.8;
      let rr = tint * (1.02 + (m - 0.5) * 0.2), gg = tint, bb = tint * 0.95;
      if (snow > 0) {
        const sn = snow * smooth(0.25, 0.05, slope) * (0.75 + m * 0.4);
        rr = lerp(rr, 2.4, sn); gg = lerp(gg, 2.45, sn); bb = lerp(bb, 2.6, sn);
      }
      col[idx * 3] = rr; col[idx * 3 + 1] = gg; col[idx * 3 + 2] = bb;
    }
  }
  self.postMessage({ id, pos, nrm, uv, col }, [pos.buffer, nrm.buffer, uv.buffer, col.buffer]);
};
