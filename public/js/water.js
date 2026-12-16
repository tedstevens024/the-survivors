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

  // Round 9b: one rule for every creature in the river (zombies, people, animals). Call it each frame after the
  // creature has moved on x and z, with the ground height under it. It reads the water there and, when the water is
  // deeper than `swimAt`, holds the creature afloat with `float` metres of it under the surface (head and back out),
  // bobbing on the swell; otherwise it leaves y to the caller (feet on the riverbed). It also makes the rings and
  // splashes. Returns the creature's water state:
  //   dep (water depth), wy (surface or null), swim (afloat), k (speed factor: wading drag or swimming pace),
  //   sub (how much of its height is under water), entered (it just went in this frame).
  // opt: { h: standing height, swimAt, float, swimK (pace when swimming), wadeK (speed lost at swimming depth),
  //        size (splash size), near (close enough to the player to show rings), key (one ring per walker) }
  WT.creature = (o, ground, dt, opt) => {
    const W = Z.World;
    const s = o.wet || (o.wet = { dep: 0, wy: null, swim: false, k: 1, sub: 0, entered: false, ripT: 0 });
    s.entered = false;
    const wy = W && W.waterAt ? W.waterAt(o.pos.x, o.pos.z, ground) : null;
    if (wy == null) {
      if (s.swim && o.vel) o.vel.y = 0;
      s.dep = 0; s.wy = null; s.swim = false; s.k = 1; s.sub = 0;
      return s;
    }
    const h = opt.h || 1.7, dep = Math.max(0, wy - ground), wasDry = s.dep <= 0.05;
    s.dep = dep; s.wy = wy;
    // afloat once the water is deeper than it can stand in; it finds its feet again a little shallower
    s.swim = dep > (s.swim ? opt.swimAt - 0.12 : opt.swimAt);
    const t = W.time ? W.time.value : 0;
    if (s.swim) {
      const want = Math.max(ground, wy + W.waveAt(o.pos.x, o.pos.z, t, dep) - opt.float);
      // it sinks into the water when it jumps or falls in, then comes up to float
      o.pos.y = o.pos.y > want ? Math.max(want, o.pos.y - 9 * dt) : o.pos.y + (want - o.pos.y) * Math.min(1, dt * 4);
      s.k = opt.swimK != null ? opt.swimK : 0.35;
    } else {
      s.k = 1 - (opt.wadeK != null ? opt.wadeK : 0.55) * clamp((dep - h * 0.1) / Math.max(0.2, opt.swimAt - h * 0.1), 0, 1);
    }
    s.sub = clamp(dep / h, 0, 1);
    const v = o.vel ? Math.hypot(o.vel.x, o.vel.z) : (opt.speed || 0);
    if (wasDry && dep > 0.25) {
      s.entered = true;
      if (opt.near && v > 2.5) WT.splash(o.pos, wy, v * 0.6, opt.size || 0.6);
    }
    if (opt.near && dep > 0.1 && v > 0.4 && (s.ripT -= dt) <= 0) {
      s.ripT = s.swim ? 0.5 : 0.7;
      WT.ripple(o.pos.x, o.pos.z, clamp(s.swim ? 0.5 : dep * 0.8, 0.15, 0.6));
    }
    return s;
  };
  // Is the water at (x, z) deeper than `d`? (for creatures deciding whether to step in)
  WT.deeper = (x, z, d) => {
    const W = Z.World; if (!W || !W.waterAt) return false;
    const g = W.heightAt(x, z), wy = W.waterAt(x, z, g);
    return wy != null && wy - g > d;
  };
  // How deep the water is at (x, z) (0 on dry land)
  WT.depthAt = (x, z) => {
    const W = Z.World; if (!W || !W.waterAt) return 0;
    const g = W.heightAt(x, z), wy = W.waterAt(x, z, g);
    return wy == null ? 0 : Math.max(0, wy - g);
  };
  // The heading (sin, cos convention: x += sin, z += cos) toward the shallowest water within `r`
  WT.shoreYaw = (x, z, r) => {
    let best = 0, bd = Infinity;
    for (let k = 0; k < 12; k++) {
      const a = k * Math.PI / 6, d = WT.depthAt(x + Math.sin(a) * r, z + Math.cos(a) * r);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  };
  // The nearest spot within `r` of (x, z) whose water is no deeper than `d`, or null (spawning on land)
  WT.dryNear = (x, z, d, r) => {
    if (!WT.deeper(x, z, d)) return { x, z };
    for (let ring = 1; ring <= 6; ring++) {
      const rr = r * ring / 6;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + ring * 0.4, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
        if (!WT.deeper(px, pz, d)) return { x: px, z: pz };
      }
    }
    return null;
  };
})();
