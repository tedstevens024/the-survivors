// Shared helpers: math, seeded random, tileable noise, colour helpers.
(() => {
  const Z = (window.Z = window.Z || {});
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[(Math.random() * arr.length) | 0];
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
  const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Value noise with optional period (for tileable textures)
  function makeNoise(seed) {
    const r = rng(seed);
    const perm = new Uint8Array(512);
    const base = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [base[i], base[j]] = [base[j], base[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
    const g = new Float32Array(256);
    for (let i = 0; i < 256; i++) g[i] = r();
    // Flattened lattice table: G[(X << 8) | Y] holds exactly g[perm[perm[X] + Y]], so a lookup is one read.
    const G = new Float32Array(65536);
    for (let X = 0; X < 256; X++) for (let Y = 0; Y < 256; Y++) G[(X << 8) | Y] = g[perm[perm[X] + Y]];
    const floor = Math.floor; // local alias: a global lookup per call is slow in some hosts (e.g. the test harness)
    return (x, y, P = 256) => {
      const xi = floor(x), yi = floor(y);
      const xf = x - xi, yf = y - yi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      let X0, Y0, X1, Y1;
      if (P > 0 && P <= 1073741824 && (P & (P - 1)) === 0 && P === (P | 0) && xi === (xi | 0) && yi === (yi | 0)) {
        // Power-of-two period (the usual case): wrap with a mask, same result as the modulo below.
        const m = P - 1; X0 = xi & m; Y0 = yi & m; X1 = (X0 + 1) & m; Y1 = (Y0 + 1) & m;
      } else {
        X0 = ((xi % P) + P) % P; Y0 = ((yi % P) + P) % P; X1 = (X0 + 1) % P; Y1 = (Y0 + 1) % P;
      }
      const x0 = (X0 & 255) << 8, x1 = (X1 & 255) << 8, y0 = Y0 & 255, y1 = Y1 & 255;
      const a = G[x0 | y0], b = G[x1 | y0], c = G[x0 | y1], d = G[x1 | y1];
      const top = a + (b - a) * u, bot = c + (d - c) * u;
      return top + (bot - top) * v;
    };
  }
  const N1 = makeNoise(7), N2 = makeNoise(91), N3 = makeNoise(1234);
  function fbm(x, y, oct = 4, n = N1, P = 256) {
    let s = 0, a = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f, P * f); norm += a; f *= 2; a *= 0.5; }
    return s / norm;
  }
  // ridged noise for cracks/veins
  const mabs = Math.abs;
  function ridge(x, y, oct = 4, n = N2, P = 256) {
    let s = 0, a = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) { s += a * (1 - mabs(n(x * f, y * f, P * f) * 2 - 1)); norm += a; f *= 2; a *= 0.5; }
    return s / norm;
  }

  // sRGB hex -> linear Z.M.Color
  const lc = hex => new Z.M.Color(hex).convertSRGBToLinear();

  // Safely dispose non-shared geometries, skeleton textures & InstancedMesh buffers on removed objects (prevents WebGL2 VRAM leaks!)
  function disposeObj(root) {
    if (!root) return;
    const visit = (o) => {
      if (o.isInstancedMesh && o.dispose) o.dispose();
      if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared) && o.geometry.dispose) o.geometry.dispose();
      if (o.skeleton && o.skeleton.dispose) o.skeleton.dispose();
      const ch = o.children;
      if (ch) for (let i = 0; i < ch.length; i++) visit(ch[i]);
    };
    visit(root);
  }

  Object.assign(Z, { TAU, clamp, lerp, smooth, rand, pick, damp, angDiff, rng, makeNoise, N1, N2, N3, fbm, ridge, lc, disposeObj });
})();

// Lightweight studio/sky environment token for the custom WebGL2 PBR renderer
window.Z.makeEnv = (renderer) => {
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene();
  pm.dispose();
  return rt.texture;
};
