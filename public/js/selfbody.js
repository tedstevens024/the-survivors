// Your own body, as you see it when you look down (the owner, 2027-01-01: "to boxy needs to be more realistic and smooth";
// feet must look and sound right on every surface and every change of level). The same feet everybody else has (gait.js):
// each is put down on the real top of what is there, a tread, a kerb, a slope, a rug, and stays until it is lifted again.
// A step is heard when that foot lands, as what it landed on.
(() => {
  'use strict';
  const Z = window.Z, SF = (Z.Self = {}), { clamp, lerp, damp } = Z, { sin, cos, PI, abs, min, max, hypot, atan2 } = Math;
  const O = { ft: null }; let twist = 0, breath = 0, was = 'feet', hipB = 0.12, neckB = 0.12, lean = 0; const _p = { x: 0, y: 0, z: 0 };
  const LEN = [[0, 0.36], [1, 0.60], [2, 0.86], [3, 1.12], [4.2, 1.42], [5.5, 1.68], [7, 1.95], [9, 2.25]];
  // how long one step is at this speed (metres); short ones when you creep along crouched
  SF.stepLen = (v, crouch = 0, grade = 0) => { let i = 1; while (i < LEN.length - 1 && v > LEN[i][0]) i++; const a = LEN[i - 1], b = LEN[i]; return lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0]), 0, 1)) * (1 - 0.22 * crouch) * (1 - 0.34 * clamp((abs(grade) - 0.25) / 0.3, 0, 1)); }; // (and on stairs two or three treads at a time, not five)
  SF.reset = () => { O.ft = null; twist = 0; };
  SF.feet = () => (O.ft && O.ft.on ? O.ft.f : null);
  SF.last = null; // the last step: { mat, x, y, z, side, t }

  // coming down off something: both boots at once, as hard as you fell
  let hush = 0; SF.landed = (v, surf) => { hush = 0.16; const A = Z.Audio; if (!A || !A.step) return; A.step(surf, true, P ? P.pos : null, G && G.indoors ? 0 : rain, clamp(v / 6, 0.7, 1.9), -1); A.step(surf, true, P ? P.pos : null, 0, clamp(v / 7, 0.6, 1.6), 1); if (v > 5.5 && A.landing) A.landing(clamp((v - 4) / 8, 0.2, 1)); };

  const C = { dt: 0, phase: 0, cadence: 0, vx: 0, vz: 0, duty: 0.6, lift: 0.1, hipW: 0.1, limpL: 0, limpR: 0, low: 0, yawOut: 0.12, idleSplit: 0.05, wobble: 0, dip: 0, land: null };
  let P = null, G = null, rain = 0, n = 0;
  C.land = (f, moving) => {
    const A = Z.Audio, hs = hypot(P.vel.x, P.vel.z), r = Z.Ground.at(f.x, f.z, f.y + 0.06, G.indoors ? 0 : rain), surf = P.inWater ? 'water' : r.mat, side = f.side; n++;
    if (hush > 0) return; SF.last = { mat: surf, x: f.x, y: f.y, z: f.z, side, n, moving };
    const walk = moving && hs > 0.45, k = walk ? clamp(0.45 + hs / 7, 0.45, 1.2) * (1 - 0.55 * P.crouch) : 0.22; // a shuffle on the spot is hardly heard
    if (A) A.under = surf; if (A && A.step) A.step(surf, P.sprinting, P.pos, G.indoors ? 0 : rain, k, -side);
    if (!walk) return; const FX = Z.FX;
    if (P.inWater && FX && FX.waterSplash) { _p.x = f.x; _p.y = f.y; _p.z = f.z; FX.waterSplash(P.pos, P.sprinting ? 0.9 : 0.5); }
    else if (!G.indoors && (surf === 'mud' || surf === 'snow' || surf === 'grass' || surf === 'dirt') && FX && FX.footprint) FX.footprint(P.pos, P.yaw, side > 0, surf === 'snow');
    if (P.crouch < 0.5) G.noise = max(G.noise || 0, P.sprinting ? 0.25 : 0.1);
  };

  // everybody else's feet, the living and the dead: heard from where that foot came down, as what it came down on
  let ear = null, room = 0, at = 0; SF.theirs = (f, moving, o) => {
    const A = Z.Audio, cam = Z.Game && Z.Game.P; if (!moving || !A || !A.step || !cam) return; const d = hypot(f.x - cam.pos.x, f.z - cam.pos.z); if (d > 17 || abs(f.y - cam.pos.y) > 5) return; const t = performance.now(); if (t - at > 1000) { at = t; room = 0; } if (++room > 14) return; // a crowd is a dozen feet, not a hundred
    ear = ear || { x: 0, y: 0, z: 0 }; ear.x = f.x; ear.y = f.y; ear.z = f.z; const v = o && o.gSpd || 1.2, big = o && o.base && o.base.heavy ? 1.5 : 1; A.step(Z.Ground.at(f.x, f.z, f.y + 0.06, 0).mat, v > 3.4, ear, 0, clamp(0.4 + v / 6, 0.4, 1.1) * big);
  };

  // what you see of yourself has no head and no arms (those are the camera and the arms you always see), but your shadow
  // has: a whole figure in the same pose, drawn into the shadows and nowhere else
  let shade = null; const COPY = ['root', 'spine', 'chest', 'lTh', 'lSh', 'lF', 'rTh', 'rSh', 'rF'];
  SF.dropShade = () => { if (shade && shade.mesh.parent) shade.mesh.parent.remove(shade.mesh); shade = null; };
  const cast = (body, armed) => {
    if (!body.mesh.parent) return; if (!shade || shade.of !== body) { SF.dropShade(); const c = Z.Zombies.clone(body); shade = { of: body, mesh: c.mesh, bones: c.bones, gun: new Z.S.Mesh(Z.Geo.box(0.045, 0.09, 0.72), body.mesh.material[0] || body.mesh.material) }; for (const m of [c.mesh, shade.gun]) { m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.userData.shadowOnly = 'near'; m.userData.noFlash = true; } body.mesh.castShadow = false; body.mesh.parent.add(c.mesh); c.mesh.add(shade.gun); }
    const B = Z.Zombies.B, a = body.bones, b = shade.bones, M = shade.mesh; M.visible = body.mesh.visible; if (!M.visible) return; M.position.copy(body.mesh.position); M.rotation.copy(body.mesh.rotation); for (const k of COPY) { b[B[k]].position.copy(a[B[k]].position); b[B[k]].quaternion.copy(a[B[k]].quaternion); }
    b[B.neck].rotation.set(clamp(-P.pitch, -0.8, 0.9) * 0.5 - lean * 0.6, 0, 0); b[B.head].rotation.set(clamp(-P.pitch, -0.8, 0.9) * 0.5 - lean * 0.4, 0, 0); const sw = sin(P.bobPhase) * min(1, hypot(P.vel.x, P.vel.z) / 4);
    if (armed) { b[B.rUA].rotation.set(-0.72 - lean, 0, -0.32); b[B.rFA].rotation.set(-1.28, 0, 0.35); b[B.lUA].rotation.set(-1.08 - lean, 0, -0.30); b[B.lFA].rotation.set(-0.72, 0, -0.20); } else { b[B.rUA].rotation.set(sw * 0.5, 0, -0.14); b[B.rFA].rotation.set(-0.35, 0, 0); b[B.lUA].rotation.set(-sw * 0.5, 0, 0.14); b[B.lFA].rotation.set(-0.35, 0, 0); }
    shade.gun.visible = armed; shade.gun.position.set(0, 1.28 - P.crouch * 0.5, 0.46);
  };
  const POSE = { air: [-0.55, 0.95, -0.20, 0.12, 0.45, -0.25], fall: [-0.35, 0.55, -0.15, -0.10, 0.35, -0.1], slide: [-1.35, 0.25, 0.1, -0.7, 1.65, 0.1], vault: [-1.2, 1.4, 0, -0.4, 0.5, 0], swim: [0.25, 0.30, 0.9, 0.05, 0.55, 0.9], climb: [-0.9, 1.35, 0, -0.35, 0.6, 0] };
  // body: the figure; p: the player; g: the game; wet: rain 0..1
  SF.pose = (body, p, g, dt, wet) => {
    P = p; G = g; rain = wet; const B = Z.Zombies.B, b = body.bones, d = body.dims, GT = Z.Gait, yaw0 = P.yaw + PI, sy = sin(yaw0), cy = cos(yaw0), cr = P.crouch, hs = hypot(P.vel.x, P.vel.z), m = clamp(hs / 4.2, 0, 1), ph = P.bobPhase;
    dt = min(dt, 0.05); hush -= dt; breath += dt * (1.5 + m * 2.2);
    const down = clamp(-P.pitch / 1.4, 0, 1), dk = down * down * (3 - 2 * down), run = P.sprinting ? 1 : 0;
    // the eyes are in front of the neck; when the head goes down they go further forward, and the chest gives them room
    hipB = damp(hipB, 0.115 + dk * 0.045 + cr * 0.11 + run * 0.06, 10, dt); neckB = damp(neckB, 0.13 + dk * 0.20 + cr * 0.05, 12, dt);
    // hips turn part of the way toward where you are going, so a sidestep is a step and not a shuffle of crossed legs
    const f = P.vel.x * sy + P.vel.z * cy, s = P.vel.x * cy - P.vel.z * sy; let a = hs > 0.5 ? atan2(s, f) : 0; if (a > PI / 2) a -= PI; else if (a < -PI / 2) a += PI; twist = damp(twist, clamp(a * 0.55, -0.62, 0.62) * min(1, hs / 1.5), 8, dt);
    const yaw = yaw0 + twist, footB = hipB * 0.45, px = P.pos.x - sy * footB, pz = P.pos.z - cy * footB, /* the feet stand under your weight, the hips a little behind them */ mesh = body.mesh; mesh.position.set(px, P.pos.y, pz); mesh.rotation.set(0, yaw, 0);
    const feet = P.onGround && !P.swimming && !P.vault && !(P.slideT > 0) && !P.ladder, root = b[B.root];
    const pose = feet ? null : P.vault ? 'vault' : P.slideT > 0 ? 'slide' : P.swimming ? 'swim' : P.ladder ? 'climb' : P.vel.y > -1 ? 'air' : 'fall';
    // back and chest: how far the neck sits behind the hips or before them decides the lean
    const T = d.spineL + d.chestL + 0.08, want = Math.asin(clamp((hipB + cr * 0.20 - neckB) / T, -0.35, 0.8)) + run * 0.05 * m; lean = damp(lean, pose === 'slide' ? -0.5 : pose === 'swim' ? 0.9 : want, 10, dt);
    const sw = sin(ph) * m, tx = lean * 0.55, ty = -twist * 0.55 + sw * 0.07;
    b[B.spine].rotation.set(tx, ty, -P.lean * 0.34 + (O.ft ? -O.ft.sway * 0.8 : 0)); b[B.chest].rotation.set(lean - tx + sin(breath) * 0.006, -twist * 0.45 + sw * 0.05, -P.lean * 0.2);
    root.rotation.set(0, -sw * 0.09 * (1 - cr * 0.5), 0); root.position.z = damp(root.position.z, -0.20 * cr - (hipB - footB), 12, dt);
    if (feet) {
      _p.x = px; _p.z = pz; _p.y = P.pos.y + (P.stepLag || 0); if (was !== 'feet' && O.ft) O.ft.on = false; was = 'feet';
      C.dt = dt; C.phase = ph; C.cadence = PI * hs / SF.stepLen(hs, cr, P.grade); C.vx = P.vel.x; C.vz = P.vel.z; C.duty = GT.dutyFor(hs) - 0.05 * run; C.lift = 0.05 + m * 0.07 + run * 0.05; C.hipW = abs(b[B.lTh].position.x) * (1.12 - m * 0.35 + cr * 0.45);
      C.limpL = P.leg ? 0.7 : P.limp > 0 ? 0.4 : 0; C.limpR = 0; C.low = d.legLen * (0.02 + m * 0.045) + cr * 0.37 + (P.landDip || 0) * 0.17; C.idleSplit = 0.035 + cr * 0.15; C.yawOut = 0.11 + cr * 0.10; mesh.position.y = _p.y;
      GT.step(O, C, _p, yaw, b, B, d);
    } else {
      const L = POSE[pose], k = 1 - Math.exp(-dt * 13); let q = 0; was = pose; if (O.ft) { O.ft.on = false; O.ft.sway = 0; }
      if (pose === 'climb' || pose === 'swim') q = sin(ph * (pose === 'swim' ? 1 : 1)) * (pose === 'swim' ? 0.28 : 0.45);
      const go = (i, v, o = 0) => { const r = b[i].rotation; r.set(r.x + (v - r.x) * k, r.y * (1 - k), r.z + (o - r.z) * k); };
      go(B.lTh, L[0] + q, 0.05); go(B.lSh, L[1] + abs(q) * 0.5); go(B.lF, L[2]); go(B.rTh, L[3] - q, -0.05); go(B.rSh, L[4] + abs(q) * 0.5); go(B.rF, L[5]);
      const hy = d.legLen - 0.03 - cr * 0.40 - (pose === 'slide' ? 0.42 : 0); root.position.y += (hy - root.position.y) * k; root.position.x *= 1 - k;
    }
    cast(body, !!(G.weapon && G.weapon()) && !P.swimming && !P.ladder);
  };
})();
