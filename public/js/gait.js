// Feet for zombies and people (round 12, step 2). A foot that is on the ground stays exactly where it was put
// down, in the world, until it is time to lift it; the body moves over it. The foot in the air is carried from
// where it left the ground to where it is needed next: ahead of the hips by half the distance the body covers
// while that foot will be down. So walking, sidestepping, turning, being shoved and stopping all come out of one
// rule, and a planted foot can't slide. The legs are then bent to reach the feet (hip, knee and ankle), the heel
// lands first and the toes leave last, and the hips ride as high as the legs can reach.
//
// Nothing here draws random numbers. Loaded before zombie.js.
(() => {
  'use strict';
  const Z = (window.Z = window.Z || {});
  const { clamp, lerp } = Z;
  const PI = Math.PI, TAU = PI * 2;
  const wrap = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
  const ease = (u) => u * u * (3 - 2 * u);
  const Gait = (Z.Gait = {});

  const ANKLE = 0.076;   // ankle joint above the sole
  const TOE = 0.115;     // ball of the foot ahead of the ankle
  const HEEL = 0.05;     // back of the heel behind the ankle
  Gait.ANKLE = ANKLE;

  // How long a step is, and how much of the time each foot is down, at a speed over the ground (metres per second).
  // People and zombies take longer steps as they go faster, and past a jog both feet leave the ground.
  Gait.stepFor = (v, legLen, k = 1) => clamp(0.72 * legLen * Math.sqrt(Math.max(0, v) / 1.2) * k, 0.16, 1.5 * legLen);
  Gait.dutyFor = (v) => { const u = clamp((v - 1.7) / 2.0, 0, 1); return lerp(0.62, 0.36, ease(u)); };

  // ---- one body's feet. o.ft holds the state; B is the bone index table, bones the skeleton, d its lengths.
  function newFoot(side) { return { side, x: 0, y: 0, z: 0, yaw: 0, up: false, s: 0, s0: 0, x0: 0, y0: 0, z0: 0, yaw0: 0, tx: 0, ty: 0, tz: 0, g: 0, pitch: 0, pitch0: 0, a: 0, slope: 0, slope1: 0, quick: false, miss: 0 }; }
  const out = { x: 0, y: 0, z: 0 };

  // where a foot is right now, going by the bones (used when the feet are taken over from another pose)
  function fromBones(f, o, pos, yaw, bones, B, d) {
    const L = f.side > 0, rt = bones[B.root], th = bones[L ? B.lTh : B.rTh], sh = bones[L ? B.lSh : B.rSh];
    // foot in the thigh's own space, then through the thigh and the hips
    const k = sh.rotation.x; let vx = 0, vy = -d.thighL - d.shinL * Math.cos(k), vz = -d.shinL * Math.sin(k);
    const e1 = th.rotation; let c = Math.cos(e1.z), s = Math.sin(e1.z), a = vx * c - vy * s, b = vx * s + vy * c; vx = a; vy = b;
    c = Math.cos(e1.x); s = Math.sin(e1.x); a = vy * c - vz * s; b = vy * s + vz * c; vy = a; vz = b;
    vx += th.position.x; vy += th.position.y; vz += th.position.z;
    const e = rt.rotation;
    c = Math.cos(e.z); s = Math.sin(e.z); a = vx * c - vy * s; b = vx * s + vy * c; vx = a; vy = b;
    c = Math.cos(e.y); s = Math.sin(e.y); a = vx * c + vz * s; b = -vx * s + vz * c; vx = a; vz = b;
    c = Math.cos(e.x); s = Math.sin(e.x); a = vy * c - vz * s; b = vy * s + vz * c; vy = a; vz = b;
    vx += rt.position.x; vy += rt.position.y; vz += rt.position.z;
    c = Math.cos(yaw); s = Math.sin(yaw);
    out.x = pos.x + vx * c + vz * s; out.y = pos.y + vy; out.z = pos.z - vx * s + vz * c;
    return out;
  }
  Gait.footWorld = (o, side, pos, yaw, bones, B, d) => fromBones({ side }, o, pos, yaw, bones, B, d);

  function groundUnder(x, z, py) {
    const W = Z.World; if (!W || !W.groundAt) return py;
    const g = Z.Ground ? Z.Ground.foot(x, z, py) : W.groundAt(x, z, py + 0.08);
    return Math.abs(g - py) > 0.55 ? py : g;
  }

  // how the ground tilts along the foot (only slopes: a stair edge or a kerb is not a slope)
  function tilt(f, yaw, py) {
    const sy = Math.sin(yaw), cy = Math.cos(yaw), d = groundUnder(f.tx + sy * 0.15, f.tz + cy * 0.15, py) - groundUnder(f.tx - sy * 0.07, f.tz - cy * 0.07, py);
    return Math.abs(d) > 0.14 ? 0 : -Math.atan2(d, 0.22);
  }
  // how fast a body really moves over the ground, smoothed: o.gvx, o.gvz and o.gSpd (metres per second)
  Gait.track = (o, pos, dt) => {
    if (o._gx != null && dt > 1e-4) {
      let vx = (pos.x - o._gx) / dt, vz = (pos.z - o._gz) / dt; const v = Math.hypot(vx, vz);
      if (v > 14) { const k = v > 30 ? 0 : 14 / v; vx *= k; vz *= k; } // put somewhere else, not walked there
      const k = Math.min(1, dt * 10); o.gvx += (vx - o.gvx) * k; o.gvz += (vz - o.gvz) * k;
    } else o.gvx = o.gvz = 0;
    o._gx = pos.x; o._gz = pos.z; o.gSpd = Math.hypot(o.gvx, o.gvz);
  };

  // o: the zombie or person. c: how it is moving this frame:
  //   dt, phase (radians, left foot down around pi, right around 0), cadence (radians a second),
  //   vx, vz (over the ground), duty, lift, hipW, limpL, limpR (0 to 1), low (how far the hips are held down),
  //   yawOut (toes turned out), idleSplit (one foot a little ahead when standing), blendIn (seconds)
  Gait.step = (o, c, pos, yaw, bones, B, d) => {
    const dt = Math.min(c.dt, 0.05), L = d.thighL + d.shinL, root = bones[B.root];
    let ft = o.ft;
    if (!ft) ft = o.ft = { on: false, f: [newFoot(1), newFoot(-1)], pelY: root.position.y, sway: 0, slope: 0 };
    const v = Math.hypot(c.vx, c.vz), sy = Math.sin(yaw), cy = Math.cos(yaw);
    if (!ft.on) {
      ft.on = true; ft.pelY = root.position.y;
      for (const f of ft.f) {
        fromBones(f, o, pos, yaw, bones, B, d);
        const g = groundUnder(out.x, out.z, pos.y);
        f.x = out.x; f.z = out.z; f.y = g; f.yaw = yaw; f.pitch = 0; f.up = false; f.a = 0;
        if (out.y - ANKLE - g > 0.12) { f.up = true; f.s = 0; f.s0 = 0; f.x0 = f.x; f.z0 = f.z; f.y0 = out.y - ANKLE; f.yaw0 = yaw; f.pitch0 = 0; f.g = 0; }
      }
    }
    const moving = v > 0.16, D = clamp(c.duty, 0.3, 0.7), hipW = c.hipW;
    const cad = Math.max(1, c.cadence), Ts = TAU * D / cad, Tw = TAU * (1 - D) / cad; // time down, time in the air
    // ---- put each foot where it belongs
    for (let i = 0; i < 2; i++) {
      const f = ft.f[i], other = ft.f[1 - i], limp = f.side > 0 ? c.limpL : c.limpR;
      const ph = f.side > 0 ? c.phase : c.phase + PI;         // now both are down around pi and in the air around 0
      const inAir = wrap(ph) / ((1 - D) * PI);                // -1 to 1 while it should be in the air
      const wantUp = moving && Math.abs(inAir) < 1;
      // under the hip, a little ahead or behind when standing
      const lat = f.side * hipW, fwd0 = moving ? 0 : f.side * c.idleSplit;
      const hx = pos.x + lat * cy + fwd0 * sy, hz = pos.z - lat * sy + fwd0 * cy;
      const yawT = yaw + f.side * (c.yawOut + limp * 0.28);
      const dx = f.x - hx, dz = f.z - hz, off = Math.hypot(dx, dz);
      if (off > 1.7 * L) { f.x = hx; f.z = hz; f.y = groundUnder(hx, hz, pos.y); f.yaw = yawT; f.up = false; f.pitch = 0; f.a = 0; continue; } // moved far in one go
      if (!f.up) {
        const reach = off > 0.82 * L, twist = Math.abs(wrap(f.yaw - yawT));
        const tidy = !moving && !other.up && (off > 0.15 || twist > 0.45);
        if (wantUp || reach || tidy) {
          f.up = true; f.s = 0; f.s0 = wantUp ? (inAir + 1) / 2 : 0; if (f.s0 > 0.75) f.s0 = 0.75;
          f.x0 = f.x; f.y0 = f.y; f.z0 = f.z; f.yaw0 = f.yaw; f.pitch0 = f.pitch; f.g = 0; f.quick = reach && !wantUp;
        }
      }
      if (f.up) {
        // how far through the step: by the walk's own rhythm, or on a short timer when catching or tidying up
        if (moving && !f.quick) {
          const s = Math.abs(inAir) < 1 ? clamp(((inAir + 1) / 2 - f.s0) / (1 - f.s0), 0, 1) : 1;
          f.s = Math.max(f.s, s);
        } else f.s = Math.min(1, f.s + dt / (f.quick ? 0.17 : 0.3));
        const left = (1 - f.s) * Tw * (1 - f.s0), ahead = (left + Ts * 0.5 * (1 - limp * 0.45));
        const wob = c.wobble ? c.wobble * f.side * Math.sin(c.phase * 1.7 + f.side) : 0;
        const ax = moving ? clamp(c.vx * ahead, -1.1, 1.1) : 0, az = moving ? clamp(c.vz * ahead, -1.1, 1.1) : 0;
        f.tx = hx + ax + wob * cy; f.tz = hz + az - wob * sy;
        // look at the ground there as it sets off and again on the way down
        if (f.g === 0 || (f.g === 1 && f.s > 0.6)) { f.ty = groundUnder(f.tx, f.tz, pos.y); if (Z.Ground && f.g === 1) for (let k = 0.7; k > 0.05 && Z.Ground.foot(f.tx, f.tz, pos.y) < pos.y - 0.55; k -= 0.3) { f.tx = hx + (f.tx - hx) * k; f.tz = hz + (f.tz - hz) * k; f.ty = groundUnder(f.tx, f.tz, pos.y); } /* over an edge: set it down short of it */ f.slope1 = tilt(f, yawT, pos.y); f.g++; }
        f.slope += (f.slope1 - f.slope) * Math.min(1, dt * 12);
        const u = ease(f.s);
        f.x = lerp(f.x0, f.tx, u); f.z = lerp(f.z0, f.tz, u);
        f.yaw = f.yaw0 + wrap(yawT - f.yaw0) * u;
        // up quickly when stepping onto something, down late when stepping off it
        const rise = f.ty - f.y0, uy = rise > 0 ? Math.min(1, f.s * 1.35) : clamp((f.s - 0.35) / 0.65, 0, 1);
        const lift = c.lift * (1 - limp * 0.85) * (moving ? 1 : 0.6) + Math.max(0, rise) * 0.1;
        f.y = lerp(f.y0, f.ty, ease(uy)) + lift * Math.sin(PI * Math.min(1, f.s * 1.08));
        const land = moving ? -0.24 * (1 - limp) * clamp(v / 1.4, 0, 1) * (D > 0.45 ? 1 : 0.4) : 0, drag = limp * 0.34 * Math.sin(PI * f.s);
        f.pitch = lerp(f.pitch0, land, ease(clamp(f.s * 1.15, 0, 1))) + drag;
        f.a = -1;
        if (f.s >= 1) { f.up = false; f.y = f.ty = groundUnder(f.x, f.z, pos.y); const qk = f.quick; f.quick = false; if (c.land) c.land(f, moving || qk, o); }
      } else {
        // on the ground: the toes come down after the heel, then the heel lifts as the body passes over
        const a = moving ? wrap(ph - PI) / (D * PI) : 0; f.a = clamp(a, -1, 1);
        const want = !moving ? 0 : a < -0.55 ? f.pitch * clamp((-0.55 - a) / 0.45, 0, 1) : a > 0.25 ? 0.62 * ((a - 0.25) / 0.75) * ((a - 0.25) / 0.75) * (1 - limp * 0.7) * clamp(v / 0.8, 0, 1) : 0;
        f.pitch += (want - f.pitch) * Math.min(1, dt * 22);
      }
    }
    // ---- the hips: as high as the legs reach from the feet that carry weight
    const flat = pos.y + ANKLE + L + 0.02 - c.low;
    let top = flat;
    for (const f of ft.f) {
      const lat = bones[f.side > 0 ? B.lTh : B.rTh].position.x;
      const hx = pos.x + lat * cy, hz = pos.z - lat * sy;
      const ankY = f.y + ANKLE * Math.cos(f.pitch) + (f.pitch > 0 ? TOE : -HEEL) * Math.sin(f.pitch);
      const push = f.pitch > 0 ? TOE * (1 - Math.cos(f.pitch)) + ANKLE * Math.sin(f.pitch) : 0;
      const fx = f.x + Math.sin(f.yaw) * push - hx, fz = f.z + Math.cos(f.yaw) * push - hz;
      const R = L * 0.992, can = ankY + Math.sqrt(Math.max(0.09 * L * L, R * R - fx * fx - fz * fz)) + 0.02;
      const spare = f.up ? Math.min(f.s, 1 - f.s) * 1.6 + 0.02 : 0; // a foot in the air doesn't hold the hips down
      top = Math.min(top, can + spare);
    }
    const want = clamp(top - pos.y, 0.35 * L, 1.25 * L);
    ft.pelY += (want - ft.pelY) * Math.min(1, dt * (want < ft.pelY ? 26 : 14));
    root.position.y = ft.pelY - (c.dip || 0);
    // weight over the standing foot
    const wl = ft.f[0].up ? 0 : 1, wr = ft.f[1].up ? 0 : 1;
    ft.sway += ((wl - wr) * (moving ? 0.028 : 0.02) - ft.sway) * Math.min(1, dt * 7);
    root.position.x = ft.sway;
    Gait.reach(ft, pos, yaw, bones, B, d);
  };

  // bend hip, knee and ankle so each foot is where ft says. Also used after the body was moved by a hit.
  Gait.reach = (ft, pos, yaw, bones, B, d) => {
    const root = bones[B.root], e = root.rotation, sy = Math.sin(yaw), cy = Math.cos(yaw);
    // the hips' rotation (X, then Y, then Z), as rows we can turn a direction back with
    const cx = Math.cos(e.x), sx = Math.sin(e.x), cY = Math.cos(e.y), sY = Math.sin(e.y), cz = Math.cos(e.z), sz = Math.sin(e.z);
    const m00 = cY * cz, m01 = -cY * sz, m02 = sY;
    const m10 = cx * sz + sx * cz * sY, m11 = cx * cz - sx * sz * sY, m12 = -sx * cY;
    const m20 = sx * sz - cx * cz * sY, m21 = sx * cz + cx * sz * sY, m22 = cx * cY;
    const a = d.thighL, b = d.shinL;
    for (const f of ft.f) {
      const lf = f.side > 0, th = bones[lf ? B.lTh : B.rTh], sh = bones[lf ? B.lSh : B.rSh], fo = bones[lf ? B.lF : B.rF];
      // the ankle, from the sole's place and the foot's tilt (rolling over the toes or the heel)
      const sp = Math.sin(f.pitch), cp = Math.cos(f.pitch), piv = f.pitch > 0 ? TOE : -HEEL;
      const push = piv * (1 - cp) + ANKLE * sp, ankY = f.y + piv * sp + ANKLE * cp;
      const wx = f.x + Math.sin(f.yaw) * push - pos.x, wz = f.z + Math.cos(f.yaw) * push - pos.z;
      // into the body's own space, then the hips'
      const px = wx * cy - wz * sy - root.position.x, py = ankY - pos.y - root.position.y, pz = wx * sy + wz * cy - root.position.z;
      let tx = m00 * px + m10 * py + m20 * pz - th.position.x, ty = m01 * px + m11 * py + m21 * pz - th.position.y, tz = m02 * px + m12 * py + m22 * pz - th.position.z;
      let q = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1e-4;
      const max = (a + b) * 0.9995, min = Math.abs(a - b) + 0.12;
      f.miss = q > max ? q - max : 0;
      if (q > max || q < min) { const g = (q > max ? max : min) / q; tx *= g; ty *= g; tz *= g; q *= g; }
      const k = Math.acos(clamp((q * q - a * a - b * b) / (2 * a * b), -1, 1));
      const vy = -a - b * Math.cos(k), vz = -b * Math.sin(k); // the foot in the thigh's space with the knee bent by k
      const zz = Math.asin(clamp(-tx / vy, -0.9, 0.9)) , yy = vy * Math.cos(zz);
      const x = wrap(Math.atan2(tz, ty) - Math.atan2(vz, yy));
      th.rotation.set(x, 0, zz); sh.rotation.set(k, 0, 0);
      fo.rotation.set(clamp(f.pitch + (f.slope || 0) - (e.x + x + k), -1.1, 1.2), clamp(wrap(f.yaw - yaw) - e.y, -0.7, 0.7), clamp(-(e.z + zz), -0.5, 0.5));
    }
  };
  Gait.off = (o, bones, B) => { if (o.ft && o.ft.on) { o.ft.on = false; bones[B.root].position.x = 0; } };
})();
