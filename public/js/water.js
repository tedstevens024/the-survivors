// Water (round 9): ripple rings on the river surface, and the buoyancy and drag that make things float.
// The surface height, swell and current come from the world (W.waterAt, W.waveAt, W.flowAt), so the player,
// zombies, bodies and loose objects all agree with the water that is drawn.
(() => {
  const Z = window.Z;
  const { clamp } = Z;
  const WT = (Z.Water = {});
  const MAX = 8;
  let next = 0, lastAt = new Map();

  // start a ring at (x, z) with strength 0..1; key throttles one source (a walker) to a ring every `gap` seconds
  WT.ripple = (x, z, strength = 0.6, key = null, gap = 0.3) => {
    const W = Z.World; if (!W || !W.waterMat) return false;
    const t = W.time.value;
    if (key != null) { const l = lastAt.get(key); if (l != null && t - l < gap) return false; lastAt.set(key, t); }
    const u = W.waterMat.uniforms.uRip.value, i = next++ % MAX;
    u[i * 4] = x; u[i * 4 + 1] = z; u[i * 4 + 2] = t; u[i * 4 + 3] = clamp(strength, 0.05, 1);
    WT.count = (WT.count || 0) + 1;
    return true;
  };
  // how many rings are still spreading
  WT.active = () => {
    const W = Z.World; if (!W || !W.waterMat) return 0;
    const u = W.waterMat.uniforms.uRip.value, t = W.time.value; let n = 0;
    for (let i = 0; i < MAX; i++) if (u[i * 4 + 3] > 0 && t - u[i * 4 + 2] < 3) n++;
    return n;
  };
  WT.clear = () => { const W = Z.World; if (W && W.waterMat) W.waterMat.uniforms.uRip.value.fill(0); lastAt = new Map(); next = 0; };

  // Something splashing in: rings, spray and a sound, sized by how hard it hit (m/s down) and how big it is (0..1+)
  WT.splash = (pos, wy, speed, size = 1) => {
    const k = clamp(speed / 8, 0.15, 1.4) * size;
    WT.ripple(pos.x, pos.z, clamp(k, 0.2, 1));
    if (Z.FX && Z.FX.waterSplash) Z.FX.waterSplash({ x: pos.x, y: wy, z: pos.z }, clamp(k * 1.4, 0.3, 2));
    if (Z.Audio && Z.Audio.step && k > 0.35) Z.Audio.step('water', true, pos, 0);
  };

  // Buoyancy for one floating point mass: returns the upward acceleration (m/s^2) for a body whose bottom sits at
  // `bottom` and that is `height` tall, with `density` relative to water (0.3 floats high, 1.0 hangs just under).
  // `g` is the gravity the caller uses (20 for the player, 9.81 for props and litter), so a fully under body of
  // density d gets g / d upward and floats with a fraction d of its height under water.
  WT.lift = (bottom, height, wy, density, g = 20) => {
    const sub = clamp((wy - bottom) / Math.max(height, 0.05), 0, 1);
    return sub * g / Math.max(density, 0.05);
  };
  // fraction of a body under water
  WT.submerged = (bottom, height, wy) => clamp((wy - bottom) / Math.max(height, 0.05), 0, 1);
})();
