// ============================================================================
// THREE-TIER HUMAN FACTION AI (RAIDERS / CAUTIOUS SURVIVORS / HELIOS MILITIA)
// + RECRUITABLE COMPANIONS & FOUR-WAY TACTICAL TARGET PRIORITY
// - Respects Z.Eco's strict 80/15/5 population budget (humans are rare ~5%!)
// - Raiders (Locked -100): shoot on sight, ambush roads, raid high-heat bases
// - Cautious Survivors (Starts Neutral 0): warn armed/trespassing players;
//   earn trust (+1..+100) by helping against zombies/Raiders -> recruit & trade!
// - HELIOS Militia (Starts Cold -25): high-tech military remnants guarding
//   restricted zones; warn & fire on trespassers until rep >= +10!
// - Dynamic Horde Interruption: humans shift fire onto incoming zombies &
//   infected wolves whenever a horde crashes a human-vs-human gunfight!
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp, damp, lerp, angDiff, lc } = Z;

  const ALLY_NAMES = ['Cpl. Vance', 'Sgt. Reyes', 'Spc. Mercer', 'Pfc. Kowalski', 'Doc Chen', 'Lt. Ortiz'];
  const MILITIA_NAMES = ['Cmdr. Thorne', 'Sgt. Kael', 'Operative Ward', 'Spec. Hale'];
  const NPCs = (Z.NPCs = {
    units: [],      // unified array of ALL human faction units (raiders, survivors, militia)
    raiders: [],    // live subset of hostile raiders (kept in sync for backwards compatibility)
    allies: [],     // live subset of survivor companions & neutral/friendly survivors
    militia: [],    // live subset of secretive HELIOS militia troopers
    raidersKilled: 0,
    campDead: {},   // round 15: camp (chunk key) -> which of its people have been killed
  });

  const NOKIND = { hp: 1, dmg: 1, rate: 1, speed: 1, dist: 0 };
  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3(), _sosCol = new Z.M.Color(0.4, 2.2, 4.5);

  // Build a sculpted high-triangle 3D tactical carbine/rifle (baked into 2 material meshes)
  function buildTacticalRifle(faction) {
    const W = Z.World;
    const isMil = faction === 'militia', isAlly = faction === 'survivors';
    const metal = new THREE.MeshStandardMaterial({
      map: Z.Zombies && Z.Zombies.T && Z.Zombies.T.gunmetal ? Z.Zombies.T.gunmetal : null,
      color: lc(isMil ? 0x1d2229 : isAlly ? 0x262b32 : 0x2e2926), roughness: isMil ? 0.28 : 0.34, metalness: 0.88,
    });
    const poly = new THREE.MeshStandardMaterial({
      color: lc(isMil ? 0x1a1e24 : isAlly ? 0x26322b : 0x3b2a1e), roughness: 0.72, metalness: 0.14,
    });
    const mParts = [], pParts = [];
    const add = (arr, g, x, y, z, rx = 0, ry = 0, rz = 0) => {
      if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
      g.translate(x, y, z);
      arr.push(W.norm(g)); g.dispose();
    };
    add(mParts, Z.Geo.bevelBox(0.048, 0.088, 0.24, 0.008, 2), 0, 0.02, 0.02);
    for (let i = 0; i < 8; i++) add(mParts, Z.Geo.bevelBox(0.028, 0.014, 0.024, 0.003, 1), 0, 0.068, -0.05 + i * 0.046);
    add(pParts, Z.Geo.bevelBox(0.050, 0.058, 0.26, 0.012, 2), 0, 0.024, 0.26);
    add(mParts, Z.Geo.cylinder(0.012, 0.015, 0.34, 20), 0, 0.028, 0.48, Math.PI / 2);
    if (isAlly || isMil) {
      add(mParts, Z.Geo.cylinder(0.021, 0.021, 0.15, 20), 0, 0.028, 0.68, Math.PI / 2);
    } else {
      add(mParts, Z.Geo.cylinder(0.017, 0.014, 0.06, 16), 0, 0.028, 0.66, Math.PI / 2);
    }
    add(pParts, Z.Geo.bevelBox(0.030, 0.11, 0.062, 0.006, 2), 0, -0.065, 0.095, -0.16);
    add(pParts, Z.Geo.bevelBox(0.029, 0.095, 0.060, 0.006, 2), 0, -0.148, 0.120, -0.32); // the magazine sweeps forward
    add(pParts, Z.Geo.bevelBox(0.034, 0.11, 0.044, 0.007, 2), 0, -0.062, -0.065, 0.32); // the pistol grip leans back
    add(mParts, Z.Geo.bevelBox(0.009, 0.004, 0.056, 0.001, 1), 0, -0.052, -0.006); add(mParts, Z.Geo.bevelBox(0.009, 0.030, 0.004, 0.001, 1), 0, -0.038, 0.023); add(mParts, Z.Geo.bevelBox(0.006, 0.024, 0.005, 0.001, 1), 0, -0.034, -0.010, -0.15); // trigger and its guard
    add(pParts, Z.Geo.bevelBox(0.030, 0.075, 0.032, 0.006, 2), 0, -0.032, 0.27, 0.22);
    add(mParts, Z.Geo.cylinder(0.017, 0.017, 0.18, 16), 0, 0.026, -0.17, Math.PI / 2);
    add(pParts, Z.Geo.bevelBox(0.044, 0.115, 0.14, 0.010, 2), 0, -0.004, -0.25);
    add(mParts, Z.Geo.bevelBox(0.044, 0.052, 0.088, 0.008, 2), 0, 0.092, 0.02);

    const rg = new Z.S.Group();
    const mm = new Z.S.Mesh(W.merge(mParts), metal); mm.castShadow = true;
    const pm = new Z.S.Mesh(W.merge(pParts), poly); pm.castShadow = true;
    mParts.forEach(g => g.dispose()); pParts.forEach(g => g.dispose());
    rg.add(mm, pm);
    return rg;
  }

  // What people carry is a real gun, the same one you could pick up (weapons.js), with its own shape for their hands to
  // close round. From further off, a plain rifle stands in for it.
  const CARRY = { raiders: ['longmarch', 'talon-7', 'vesper-9', 'ridgeline', 'foxglove', 'pike-45'], survivors: ['scout-300', 'fenwick-ar', 'longmarch', 'juniper-k', 'ridgeline'], militia: ['halberd-a3', 'granite-308', 'corsair-556', 'lantern-m'] }, PLAIN = {}, _ry = new Z.M.Quaternion(0, 1, 0, 0);
  const plainRifle = (f) => { const g = buildTacticalRifle(f); g.traverse(o => { if (o.geometry) o.geometry.userData.shared = true; }); return g; };
  function giveRifle(faction, pivot, kind) {
    const L = (kind && Z.Kinds.K[kind].guns) || CARRY[faction] || CARRY.raiders, id = L[(Math.random() * L.length) | 0], far = (PLAIN[faction] || (PLAIN[faction] = plainRifle(faction))).clone(), G = Z.Guns, def = G && G.DEFS && G.DEFS.find(q => q.id === id); pivot.add(far); if (!def) return { far, near: null };
    const g = G.build(def, 0), near = new Z.S.Group(); near.add(g.group); g.group.quaternion.copy(_ry); g.group.scale.setScalar(GUN); g.group.position.set(0, -0.052, -0.125 + (g.recB - 0.014) * GUN); g.group.traverse(o => { if (o.isMesh) { const G2 = o.geometry; o.castShadow = (G2.index ? G2.index.count : G2.attributes.position.count) > 1500; if (o.userData.laser) o.visible = false; } }); // its small parts add nothing to its shadow
    if (g.moving.flLens) g.moving.flLens.visible = false; near.visible = false; pivot.add(near); return { far, near, gun: g, id };
  }
  // where both hands go on the gun somebody carries, in the space of the rifle's pivot: the right on the grip, the left
  // round the receiver just ahead of the magazine, as far as their arms comfortably reach
  const GUN = 0.82, carried = {};
  NPCs.gripsOf = (npc) => {
    if (npc.holds) return npc.holds;
    const q = npc.rifle; if (!q || !q.gun) return NPCs.rifleHold(npc.faction || 'raiders', npc.riflePivot.children[0]);
    let C = carried[q.id]; if (!C) {
      const HD = Z.Hands, g = q.gun, sc = 0.98 / GUN, R = Object.assign({ sc }, Z.Guns.gripPlan(g).R), L = { sc, at: [-0.012, g.boreY - 0.055, Math.min(g.recF * 0.80, g.recF * 0.45 - 0.085)], thumbSide: [-0.50, 0.30, -0.80], fingers: [0.72, -0.42, -0.56], left: true }, o = g.group.position.clone();
      const t = (x, y, z) => new Z.M.Vector3(-x, y, -z), one = (h, e) => { const m = h.m.elements; return { hold: h, at: t(h.at.x, h.at.y, h.at.z).multiplyScalar(GUN).add(o), off: t(h.p.x - h.at.x, h.p.y - h.at.y, h.p.z - h.at.z).multiplyScalar(GUN), f: t(-m[4], -m[5], -m[6]), b: t(m[8], m[9], m[10]), pose: h.pose, e, sc: 0.98 }; };
      const plain = (p) => HD.hold(Object.assign({}, p, { tris: new Float64Array(0), loose: HD.POSES.grip, lift: 0.02 }));
      C = carried[q.id] = { R: one(plain(R), ELBOW.R), L: one(plain(L), ELBOW.L) }; C.job = (function* () { const all = Z.Guns.shapesOf(g.group); yield; for (const [k, p] of [['R', R], ['L', L]]) { const tris = HD.triangles(all, new Z.M.Vector3(...p.at), 0.17); yield; const h = yield* HD.holding(Object.assign({ tris }, p)); h.tris = tris; C[k] = one(h, ELBOW[k]); } })();
    }
    if (C.job && !NPCs._held) { NPCs._held = 1; const end = performance.now() + (NPCs._now || 0.8); while (C.job && performance.now() < end) if (C.job.next().done) C.job = null; } return C;
  };
  // near or far, as seen from the camera
  NPCs.rifleDetail = (npc, d) => { const q = npc.rifle; if (!q || !q.near) return; const n = q.near.visible ? d < 24 : d < 21; if (n !== q.near.visible) { q.near.visible = n; q.far.visible = !n; } };

  function buildHumanoid(faction, kind, look) {
    const g = new Z.S.Group();
    const seed = look != null ? look : (Math.random() * 1e9) | 0;
    const rigType = kind || (faction === 'militia' ? 'militia' : faction === 'survivors' ? 'ally' : 'raider');
    const built = Z.Zombies.instance ? Z.Zombies.instance(rigType, seed) : Z.Zombies.build(rigType, seed); // shared body, own bones
    const B = Z.Zombies.B;
    g.add(built.mesh);

    const riflePivot = new Z.S.Group();
    riflePivot.position.set(-0.11, built.dims.chestL * 0.62, 0.24);
    const rf = giveRifle(faction, riflePivot, kind);
    built.bones[B.chest].add(riflePivot);

    g.userData.cullRadius = 2.0;
    // its hands: 0 the left, 1 the right (hands.js)
    const fh = built.skeleton.fingers.hands, e = fh[0].H, fingers = { L: fh[0].pose, R: fh[1].pose, size: Math.hypot(e[1], e[5], e[9]), all: built.skeleton.fingers };
    return { g, mesh: built.mesh, bones: built.bones, dims: built.dims, riflePivot, fingers, rifle: rf, look: seed };
  }

  // people in deep water: chest deep they swim, head up, with the rifle slung
  const NSWIM = { h: 1.78, swimAt: 1.35, float: 1.3, swimK: 0.45, wadeK: 0.55, size: 0.6, near: false, speed: 0 };
  function swimNPC(npc, dt, moveSpd, b, d, B) {
    npc.phase += dt * (1.6 + clamp(moveSpd / 2, 0, 1) * 1.8);
    const p = npc.phase, sw = Math.sin(p), cw = Math.cos(p);
    b[B.root].position.y = d.legLen - 0.05 + Math.sin(p * 2) * 0.03;
    b[B.root].rotation.set(0.95, 0, 0);
    b[B.spine].rotation.set(0.05, 0, 0); b[B.chest].rotation.set(0, 0, 0);
    b[B.neck].rotation.set(-0.75, 0, 0); b[B.head].rotation.set(-0.35, 0, 0);
    // breaststroke: arms sweep out and back together, then glide forward
    const pull = Math.max(0, sw);
    b[B.lUA].rotation.set(-2.2 + pull * 1.1, 0, 0.3 + pull * 0.9); b[B.rUA].rotation.set(-2.2 + pull * 1.1, 0, -0.3 - pull * 0.9);
    b[B.lFA].rotation.set(-0.3 - pull * 0.8, 0, 0); b[B.rFA].rotation.set(-0.3 - pull * 0.8, 0, 0);
    b[B.lH].rotation.set(0, 0, 0); b[B.rH].rotation.set(0, 0, 0);
    const kick = Math.max(0, -cw);
    b[B.lTh].rotation.set(-0.2 - kick * 0.6, 0, 0.15 + kick * 0.3); b[B.rTh].rotation.set(-0.2 - kick * 0.6, 0, -0.15 - kick * 0.3);
    b[B.lSh].rotation.set(0.3 + kick * 1.1, 0, 0); b[B.rSh].rotation.set(0.3 + kick * 1.1, 0, 0);
    b[B.lF].rotation.set(0.5, 0, 0); b[B.rF].rotation.set(0.5, 0, 0);
  }
  // round 13: both hands really hold the rifle. Shoulder, elbow and wrist are worked out from where the grips are,
  // all in the chest's own space, so it holds in any stance.
  const _hS = new Z.M.Vector3(), _hW = new Z.M.Vector3(), _hE = new Z.M.Vector3(), _hD = new Z.M.Vector3(), _hP = new Z.M.Vector3(), _hF = new Z.M.Vector3(), _hB = new Z.M.Vector3(), _hX = new Z.M.Vector3();
  const _hQ = new Z.M.Quaternion(), _hR = new Z.M.Quaternion(), _hT = new Z.M.Quaternion(), _hM = new Z.M.Matrix4(), _hN = new Z.M.Matrix4(), DOWN = new Z.M.Vector3(0, -1, 0);
  // The palms and fingers are laid on the rifle's own shape (hands.js), once for each kind of rifle.
  const ELBOW = { R: [-0.75, -0.65, -0.25], L: [0.55, -0.85, 0.05] }, riflesHeld = {};
  NPCs.rifleHold = (faction, rg) => {
    let H = riflesHeld[faction]; if (H) return H; const HD = Z.Hands, all = Z.Guns.shapesOf(rg), one = (o) => { const tris = HD.triangles(all, new Z.M.Vector3(...o.at), 0.13), h = HD.hold(Object.assign({ sc: 0.97, tris }, o)); h.tris = tris; const e = h.m.elements; return { hold: h, at: h.at, off: h.p.clone().sub(h.at), f: new Z.M.Vector3(-e[4], -e[5], -e[6]), b: new Z.M.Vector3(e[8], e[9], e[10]), pose: h.pose }; };
    H = riflesHeld[faction] = { R: one({ at: [-0.017, -0.058, -0.070], thumbSide: [0, 0.949, 0.315], fingers: [-0.30, -0.16, 0.94], trigger: [-0.001, -0.036, -0.0005] }), L: one({ at: [0.015, -0.036, 0.266], thumbSide: [0, 0.976, 0.218], fingers: [-0.22, -0.15, 0.96], left: true }) };
    for (const k of ['R', 'L']) H[k].e = ELBOW[k]; return H;
  };
  const basis = (m, f, b) => { _hX.crossVectors(b, f).normalize(); _hP.crossVectors(f, _hX).normalize(); m.set(_hX.x, f.x, _hP.x, 0, _hX.y, f.y, _hP.y, 0, _hX.z, f.z, _hP.z, 0, 0, 0, 0, 1); return m; };
  // round 15: a fresh magazine: down off the rifle, to the vest and back up
  const THEIRS = [[0.08, 'r_out'], [0.34, 'r_pouch'], [0.64, 'r_seat'], [0.84, 'r_home']]; // (heard from where they stand)
  const RELOAD = 2.4, _rM = new Z.M.Vector3(), _rV = new Z.M.Vector3();
  function reloadHand(npc, pv, d) {
    const p = 1 - npc.reloadT / RELOAD, st = (a, b) => { const k = clamp((p - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
    _rM.set(0, -0.17, 0.12).applyQuaternion(pv.quaternion).add(pv.position); _rV.set(0.13, d.chestL * 0.1, 0.17);
    const toMag = st(0.03, 0.16) - st(0.84, 0.98), toVest = st(0.2, 0.36) - st(0.52, 0.7); _hW.lerp(_rM, clamp(toMag, 0, 1)).lerp(_rV, clamp(toVest, 0, 1)); npc.loose = Math.min(1, (st(0.02, 0.07) - st(0.10, 0.16)) + (st(0.84, 0.88) - st(0.92, 0.98))) + (toVest > 0.5 && toVest < 0.98 ? 0.6 : 0);
  }
  function holdRifle(npc, b, B, d) {
    const pv = npc.riflePivot, RH = NPCs.gripsOf(npc), F = npc.fingers, HD = Z.Hands;
    for (let n = 0; n < 2; n++) {
      const h = n ? RH.L : RH.R, k = n ? 1 : -1, ua = b[n ? B.lUA : B.rUA], fa = b[n ? B.lFA : B.rFA], hb = b[n ? B.lH : B.rH], sc = F ? F.size / (h.sc || 0.97) : 1;
      // how the hand must lie, in chest space
      _hF.copy(h.f).applyQuaternion(pv.quaternion); _hB.copy(h.b).applyQuaternion(pv.quaternion);
      basis(_hM, _hF, _hB); _hD.set(k * 0.7833, 0, 0.6216); basis(_hN, DOWN, _hD); _hM.multiply(_hN.transpose()); _hR.setFromRotationMatrix(_hM); // from how it is sculpted (human.js) to how it must be
      _hW.copy(h.off).multiplyScalar(sc).add(h.at).applyQuaternion(pv.quaternion).add(pv.position);
      if (n && npc.reloadT > 0) reloadHand(npc, pv, d);
      _hS.copy(ua.position); _hD.subVectors(_hW, _hS); const L1 = d.uaL, L2 = d.faL, far = (L1 + L2) * 0.995; let q = _hD.length() || 1e-4; if (q > far) { _hD.multiplyScalar(far / q); _hW.copy(_hS).add(_hD); q = far; } _hD.multiplyScalar(1 / q);
      _hE.set(h.e[0], h.e[1], h.e[2]); _hE.addScaledVector(_hD, -_hE.dot(_hD)).normalize(); const a = clamp((L1 * L1 - L2 * L2 + q * q) / (2 * q), -L1, L1);
      _hE.multiplyScalar(Math.sqrt(Math.max(0, L1 * L1 - a * a))).addScaledVector(_hD, a).add(_hS);
      _hP.subVectors(_hE, _hS).normalize(); ua.quaternion.setFromUnitVectors(DOWN, _hP);
      _hP.subVectors(_hW, _hE).normalize(); _hQ.setFromUnitVectors(DOWN, _hP);
      _hT.copy(_hQ).invert().multiply(_hR); let tw = 2 * Math.atan2(_hT.y, _hT.w); if (tw > Math.PI) tw -= Math.PI * 2; if (tw < -Math.PI) tw += Math.PI * 2; _hX.set(0, 1, 0); _hT.setFromAxisAngle(_hX, tw * 0.6); _hQ.multiply(_hT); // the forearm turns with the hand
      _hT.copy(ua.quaternion).invert(); fa.quaternion.multiplyQuaternions(_hT, _hQ); _hT.copy(_hQ).invert(); hb.quaternion.multiplyQuaternions(_hT, _hR);
    }
  }
  const _fp = new Float32Array(20), _mz = new Z.M.Vector3();
  const FEET = { dt: 0, phase: 0, cadence: 1, vx: 0, vz: 0, duty: 0.6, lift: 0.07, hipW: 0.1, limpL: 0, limpR: 0, low: 0, yawOut: 0.1, idleSplit: 0.05, dip: 0, wobble: 0 };
  function animateNPC(npc, dt, moveSpd, aiming, crouching, swimming) {
    const b = npc.bones, d = npc.dims, B = Z.Zombies.B;
    if (!b || !B) return;
    if (npc.riflePivot) npc.riflePivot.visible = !swimming;
    if (swimming) { Z.Gait.off(npc, b, B); swimNPC(npc, dt, moveSpd, b, d, B); return; }
    npc.crouchBlend = damp(npc.crouchBlend || 0, crouching ? 1 : 0, 9, dt);
    npc.recoil = Math.max(0, (npc.recoil || 0) - dt * 6.5);
    const c = npc.crouchBlend, m = clamp(moveSpd / 4.2, 0, 1);
    // round 12: step rate matched to ground speed, so a planted foot stays put (half a cycle per step length)
    Z.Gait.track(npc, npc.pos, dt);
    const gs = npc.gSpd, stepLen = Z.Gait.stepFor(gs, d.legLen, 1.06 * (1 - c * 0.3));
    const matched = Math.PI * gs / stepLen, old = gs * 2.9 + 1.4, wM = clamp(gs / 0.4, 0, 1);
    npc.cadence = old + (clamp(matched, 1.4, 15) - old) * wM; npc.stepLen = stepLen;
    npc.phase += dt * npc.cadence;
    const sw = Math.sin(npc.phase) * 0.68 * m, cw = Math.cos(npc.phase);
    const bob = Math.abs(cw) * 0.045 * m;

    b[B.root].position.y = d.legLen - 0.03 - bob - c * 0.34;
    b[B.root].rotation.set(c * 0.14, sw * 0.08, 0);
    b[B.lTh].rotation.set(-sw - 0.05 - c * 0.92, 0, 0.05);
    b[B.rTh].rotation.set(sw - 0.05 - c * 0.78, 0, -0.05);
    b[B.lSh].rotation.set(Math.max(0, cw) * 0.95 * m + 0.08 + c * 1.45, 0, 0);
    b[B.rSh].rotation.set(Math.max(0, -cw) * 0.95 * m + 0.08 + c * 1.25, 0, 0);
    b[B.lF].rotation.set(-0.08 - c * 0.35, 0, 0);
    b[B.rF].rotation.set(-0.08 - c * 0.35, 0, 0);
    const rec = npc.recoil;
    b[B.spine].rotation.set(0.08 + c * 0.24 - rec * 0.08, -0.18 - sw * 0.10, 0);
    b[B.chest].rotation.set(0.06 + c * 0.12 - rec * 0.12, 0.14, 0);
    b[B.neck].rotation.set(-0.08 - c * 0.22, 0.04, 0);
    b[B.head].rotation.set(-0.04 - c * 0.24 + Math.sin(npc.phase * 0.4) * 0.02, 0.04, 0);
    const aimLift = aiming ? 0.32 : 0.0;
    b[B.rUA].rotation.set(-0.82 - aimLift - rec * 0.22, -0.18, -0.22);
    b[B.rFA].rotation.set(-1.05 - aimLift * 0.3, 0, 0.28);
    b[B.rH].rotation.set(0.15, 0, 0);
    b[B.lUA].rotation.set(-0.98 - aimLift - rec * 0.18, 0.42, 0.24);
    b[B.lFA].rotation.set(-0.78 - aimLift * 0.2, 0, -0.42);
    b[B.lH].rotation.set(0.20, 0, 0);
    if (npc.riflePivot) {
      const k = (npc.aimK = damp(npc.aimK === undefined ? (aiming ? 1 : 0) : npc.aimK, aiming ? 1 : 0, 10, dt)), pv = npc.riflePivot, br = Math.sin(npc.phase * 0.4) * 0.004;
      pv.position.set(lerp(-0.045, -0.105, k), d.chestL * lerp(0.42, 0.90, k) + br, lerp(0.315, 0.375, k) - rec * 0.05);
      pv.rotation.set(lerp(0.52 - c * 0.38, -0.10, k) - rec * 0.10 - c * 0.50 * k, lerp(0.62, 0.04, k), lerp(0.10, 0, k));
      if (npc.reloadT > 0) { const p = 1 - npc.reloadT / RELOAD, r = Math.sin(clamp(p * 1.1, 0, 1) * Math.PI); pv.rotation.z += r * 0.55; pv.rotation.x += r * 0.25; pv.position.y -= r * 0.03; b[B.head].rotation.x += r * 0.3; }
      holdRifle(npc, b, B, d);
    }
    // round 15: running they lean into it; standing about they shift their weight; round a corner they lean out; and what
    // they do in camp goes over the top of it all (people.js)
    if (m > 0.75) { b[B.spine].rotation.x += (m - 0.75) * 0.9; b[B.head].rotation.x -= (m - 0.75) * 0.6; }
    b[B.root].position.x = 0; if (Math.abs(npc.lean || 0) > 0.01) { b[B.root].rotation.z += npc.lean * 0.16; b[B.spine].rotation.z += npc.lean * 0.2; b[B.head].rotation.z -= npc.lean * 0.2; }
    let held = 0; if (Z.Pose) { if (moveSpd < 0.15 && !aiming && c < 0.2 && (npc.lodD || 0) < 40) Z.Pose.idle(npc, (npc.idleK = damp(npc.idleK || 0, 1, 2, dt)), b, B); else npc.idleK = 0; if (npc.poseName || npc.poseK > 0) held = Z.Pose.apply(npc, dt, b, B, d); }
    if (npc.riflePivot && held > 0.45) { const pv = npc.riflePivot; if (npc.poseWas === 'sleep') { pv.position.set(0.46, -0.1, 0.02); pv.rotation.set(-Math.PI / 2, 0, 0.3); } else { pv.position.set(0.0, d.chestL * 0.42, -0.21); pv.rotation.set(-Math.PI / 2, 0.8, Math.PI / 2); } } // slung, or by the bed
    { const cam = Z.Game && Z.Game.camera; if (cam && npc.rifle) NPCs.rifleDetail(npc, cam.position.distanceTo(npc.pos)); }
    if (npc.fingers && npc.fingers.all.near !== false) { // closed round the rifle, or at rest when it is put away
      const F = npc.fingers, P = Z.Hands.POSES, away = !npc.riflePivot || held > 0.45 || swimming, e = 1 - Math.exp(-dt * 14), H = away ? null : NPCs.gripsOf(npc);
      if (H) { Z.Hands.ease(F.R, H.R.pose, e); if (npc.reloadT > 0) { Z.Hands.mix(_fp, P.grip, P.open, clamp(npc.loose || 0, 0, 1)); Z.Hands.ease(F.L, _fp, e); } else Z.Hands.ease(F.L, H.L.pose, e); }
      else { const w = npc.poseWas === 'eat' || npc.poseWas === 'work' || npc.poseWas === 'chop' || npc.poseWas === 'sling' || npc.poseWas === 'look'; Z.Hands.ease(F.R, w ? P.grip : P.rest, e * 0.5); Z.Hands.ease(F.L, npc.poseWas === 'eat' || npc.poseWas === 'chop' || npc.poseWas === 'pail' ? P.grip : P.rest, e * 0.5); }
    }
    if (npc.fl && Z.Zombies.applyFlinch) Z.Zombies.applyFlinch(npc, dt);
    // round 12: their feet are planted in the world, and the legs reach for them (gait.js)
    if (held > 0.02 && (npc.poseWas === 'sit' || npc.poseWas === 'eat' || npc.poseWas === 'sleep' || npc.poseWas === 'kneel' || npc.poseWas === 'wound')) Z.Gait.off(npc, b, B);
    else if ((npc.lodD || 0) < 45) {
      const F = FEET; F.dt = dt; F.phase = npc.phase; F.cadence = npc.cadence; F.vx = npc.gvx; F.vz = npc.gvz;
      F.duty = Z.Gait.dutyFor(gs); F.lift = 0.06 + m * 0.09; F.hipW = Math.abs(b[B.lTh].position.x) * (1.1 - m * 0.35 + c * 0.35);
      F.low = d.legLen * (0.035 + m * 0.04) + c * 0.34; F.idleSplit = 0.05 + c * 0.16; F.yawOut = 0.1 + c * 0.12; F.dip = npc.fl ? Math.abs(npc.fl[0]) * 0.05 : 0;
      F.land = Z.Self ? Z.Self.theirs : null; Z.Gait.step(npc, F, npc.pos, npc.yaw, b, B, d);
    } else Z.Gait.off(npc, b, B);
  }

  NPCs.animate = animateNPC; NPCs.holdRifle = holdRifle;
  function syncSubsets() {
    NPCs.raiders.length = 0; NPCs.allies.length = 0; NPCs.militia.length = 0;
    for (const u of NPCs.units) {
      if (!u.alive) continue;
      if (u.faction === 'raiders') NPCs.raiders.push(u);
      else if (u.faction === 'militia') NPCs.militia.push(u);
      else NPCs.allies.push(u);
    }
  }

  NPCs.none = () => !!(Z.Game && Z.Game.noPeople && Z.Game.noPeople()); // Arcade has no people at all

  const freeName = (L) => { const i0 = (Math.random() * L.length) | 0; for (let i = 0; i < L.length; i++) { const n = L[(i0 + i) % L.length]; if (!NPCs.units.some(u => u.alive && u.name === n)) return n; } return L[i0]; };
  // Unified spawner for all 3 human factions: 'raiders' | 'survivors' | 'militia'
  NPCs.spawnUnit = (faction, x, z, opts = {}) => {
    const W = Z.World;
    if (!W || !W.scene || NPCs.none()) return null;
    const f = faction === 'ally' ? 'survivors' : faction === 'raider' ? 'raiders' : faction;
    const kind = Z.Kinds ? (Z.Kinds.K[opts.kind] && Z.Kinds.K[opts.kind].side === f ? opts.kind : Z.Kinds.pick(f, opts.kindQ)) : null, KK = kind ? Z.Kinds.K[kind] : { hp: 1, dmg: 1, rate: 1 };
    const m = buildHumanoid(f, kind, opts.look), gdef = m.rifle && m.rifle.gun && Z.Guns.DEFS.find(q => q.id === m.rifle.id);
    const y = opts.y != null ? opts.y : W.heightAt(x, z);
    m.g.position.set(x, y, z);
    W.scene.add(m.g);
    const isMil = f === 'militia', isSurv = f === 'survivors', hp0 = Math.round((isMil ? 210 : isSurv ? 240 : 135) * KK.hp);
    const u = {
      id: opts.id || (`${f}_${Math.random().toString(36).slice(2, 7)}`),
      faction: f,
      name: opts.name || (isMil ? MILITIA_NAMES[NPCs.militia.length % MILITIA_NAMES.length]
        : isSurv ? (KK.names ? freeName(KK.names) : ALLY_NAMES[NPCs.allies.length % ALLY_NAMES.length])
        : KK.name || 'Raider'),
      kind, kindName: KK.name || '', look: m.look,
      candidateName: opts.candidateName || null,
      nemesisId: opts.nemesisId || null,
      rank: opts.rank || 'grunt',
      chunkKey: opts.chunkKey || null,
      eventId: opts.eventId || null,
      mesh: m.g, skinnedMesh: m.mesh, bones: m.bones, dims: m.dims, riflePivot: m.riflePivot, fingers: m.fingers, rifle: m.rifle,
      z: m,
      pos: new Z.M.Vector3(x, y, z), homeX: x, homeZ: z,
      guardX: opts.guardX != null ? opts.guardX : x,
      guardZ: opts.guardZ != null ? opts.guardZ : z,
      yaw: Math.random() * 6.28,
      hp: opts.hp || hp0,
      maxHp: opts.hp || hp0,
      alive: true,
      recruited: !!opts.recruited,
      rescueTarget: !!opts.rescueTarget,
      order: opts.order || 'follow',
      gunName: opts.gunName || (gdef ? gdef.name : isMil ? 'HELIOS Spec-Carbine' : isSurv ? 'Service Carbine' : 'Scrap AK'),
      gunDmg: opts.gunDmg || Math.round((isMil ? 32 : isSurv ? 34 : 11) * KK.dmg),
      dmg: opts.gunDmg || Math.round((isMil ? 14 : isSurv ? 12 : 11) * KK.dmg),
      fireRate: opts.fireRate || (isMil ? 0.34 : isSurv ? 0.38 : 0.42) * KK.rate,
      fireCd: 0.6 + Math.random() * 0.8, burstLeft: 0,
      strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 2 + Math.random() * 3,
      crouchT: 0, crouchBlend: 0, mag: isMil ? 30 : 24, magSize: isMil ? 30 : 24, reloadT: 0, poseName: null, poseK: 0, lean: 0, recoil: 0, phase: Math.random() * 6,
      warnT: 0, warnSpoken: false, provokedT: 0,
      spottedPlayer: false, smokeUsed: false, hordeKills: 0, dmgTakenFromPlayer: 0, lastHitCause: 'bullet',
      aiState: 'PATROL',
      lastTargetKind: null,
    };
    Z.Levels.give(u, 'human', hp0, u.recruited ? Math.max(1, Math.round(Z.Levels.world())) : undefined); if (opts.lv) Z.Levels.load(u, opts.lv); if (opts.hp) { u.maxHp = opts.lv ? u.maxHp : Math.max(u.maxHp, opts.hp); u.hp = Math.min(opts.hp, u.maxHp); }
    animateNPC(u, 0.016, 0, false, u.rescueTarget);
    if (u.nemesisId && Z.Nemesis) {
      const prof = Z.Nemesis.get(u.nemesisId);
      if (prof) {
        prof.worldUnitId = u.id;
        prof.lastPos = { x, z };
        u.name = prof.fullName;
        u.rank = prof.rank;
        u.level = prof.power; u.atk = Z.Levels.atkAt('human', u.level) * u.luckAtk; // a named one's power is its level
        u.maxHp = prof.maxHp;
        u.hp = opts.hp || prof.maxHp;
        if (prof.weaponLoadout === 'shotgun') { u.gunName = 'CQB Breacher Shotgun'; u.dmg = Math.max(u.dmg, 19); }
        else if (prof.weaponLoadout === 'lmg') { u.gunName = 'Heavy Squad SAW'; u.dmg = Math.max(u.dmg, 16); }
        Z.Nemesis.applyVisuals(u, prof, false);
      }
    }
    NPCs.units.push(u);
    syncSubsets();
    return u;
  };

  // Spawn a named Nemesis Captain/Warlord (+ optional squad bodyguard respecting 80/15/5 cap!)
  NPCs.spawnNemesis = (prof, x, z, opts = {}) => {
    if (!prof) return null;
    const isAlly = prof.relationTag === 'SWORN_ALLY' && !!opts.recruited;
    const u = NPCs.spawnUnit(prof.faction, x, z, Object.assign({}, opts, {
      nemesisId: prof.id,
      rank: prof.rank,
      name: prof.fullName,
      hp: prof.maxHp, kind: prof.weaponLoadout === 'shotgun' ? { raiders: 'raider_breacher', survivors: 'ally_farmer', militia: 'militia_trooper' }[prof.faction] : prof.weaponLoadout === 'lmg' ? { raiders: 'raider_captain', survivors: 'ally_deputy', militia: 'militia_heavy' }[prof.faction] : prof.kind,
      recruited: isAlly,
    }));
    if (u && !opts.noSquad && prof.squadSize > 0 && (!Z.Eco || Z.Eco.canSpawn('humans'))) {
      const sx = x + (Math.random() - 0.5) * 4.5, sz = z + (Math.random() - 0.5) * 4.5;
      NPCs.spawnUnit(prof.faction, sx, sz, { eventId: opts.eventId || null });
    }
    return u;
  };

  // Backwards-compatible convenience wrappers
  NPCs.spawnRaider = (x, z, chunkKey = null) => NPCs.spawnUnit('raiders', x, z, { chunkKey });
  NPCs.spawnAlly = (x, z, opts = {}) => NPCs.spawnUnit('survivors', x, z, { ...opts, rescueTarget: !opts.recruited });
  NPCs.spawnMilitia = (x, z, opts = {}) => NPCs.spawnUnit('militia', x, z, opts);

  // Someone living on their own: about one in 300 m of land, never near the landing zone or a camp with people
  NPCs.loner = (cx, cz) => (Z.World.hash(cx, cz, 7731) % 58) === 0 && Math.hypot(cx, cz) > 6 && !(Z.Camps && Z.Camps.near(cx, cz, 4));

  // Strict 80/15/5 Human Faction Chunk Population (RARE encounters — NEVER floods the world with Raiders!)
  NPCs.populateChunk = (c) => {
    const W = Z.World;
    if (!c || (c.cx === 0 && c.cz === 0) || NPCs.none()) return;
    // 1. Guaranteed rescueable Cautious Survivor (Cpl. Vance) NW of spawn
    if (c.cx === -1 && c.cz === 0 && !NPCs.allies.length) {
      const met = Z.Trust && Z.Trust.book && Z.Trust.book.has('nCpl. Vance'), gone = NPCs.campDead['-1,0']; if (gone && gone.length) return; // (dead, or gone with you)
      const u = NPCs.spawnUnit('survivors', -22, -16, { recruited: false, rescueTarget: !met, name: 'Cpl. Vance', kindQ: 0.31 }); if (u) { u.tid = 'nCpl. Vance'; u.camp = '-1,0'; u.campIdx = 0; u.lives = met; u.hp = met ? u.maxHp : u.maxHp * 0.6; }
      return;
    }
    // round 10b, phase 4: a faction camp's people live there (camps.js lays out where); the camp is their home
    if (c.camp && c.campSpots && c.campSpots.length) {
      if (Z.Camps && !Z.Camps.lived(c.cx, c.cz)) return; // given up: only the buildings are left
      const sp = c.campSpots, gone = NPCs.campDead[c.key];
      for (let i = 0; i < c.camp.heads; i++) {
        const s = sp[i % sp.length], j = i < sp.length ? 0 : 0.8;
        const x = s.x + (Math.random() - 0.5) * j, z = s.z + (Math.random() - 0.5) * j;
        if (W.riverInfo && W.riverInfo(x, z).inWater) continue;
        if (gone && gone.includes(i)) continue; // round 15: who died here stays dead
        const u = NPCs.spawnUnit(c.camp.faction, x, z, { chunkKey: c.key, y: s.y, kind: i === 0 && c.camp.heads >= 6 && Z.Kinds ? { raiders: 'raider_captain', survivors: 'ally_deputy', militia: 'militia_heavy' }[c.camp.faction] : undefined, kindQ: ((W.hash(c.cx * 31 + i, c.cz * 17 - i, 4409) >>> 0) % 997) / 997 }); // the same people every time you come by
        if (u && s.y != null) u.hold = [s.x, s.z, s.r || 1]; // round 11k: a lookout keeps to the roof, a room's people to their room
        if (u) { u.camp = c.key; u.yaw = s.yaw || 0; if (s.guard) u.campRole = 'guard'; if (Z.Routine) Z.Routine.join(c, u, i, s); }
      }
      return;
    }
    if (Z.Eco && !Z.Eco.canSpawn('humans')) return;

    // 2. Secretive HELIOS Militia guarding the restricted Bio-Lab (-1,-1) or Radio Tower (0,-3) (max 1-2!)
    if ((c.cx === -1 && c.cz === -1) || (c.cx === 0 && c.cz === -3)) {
      const rx = c.ox + 8.5, rz = c.oz + 9.5;
      if (!W.riverInfo || !W.riverInfo(rx, rz).inWater) NPCs.spawnUnit('militia', rx, rz, { chunkKey: c.key });
      return;
    }
    // 3. (Route 9 Gas Station stands empty: with Vance and the laboratory's guard, two people near the landing are plenty)
    if (c.cx === -2 && c.cz === 0) return;
    // 4. One raider scout near Bravo Convoy (0,-2), and now and then someone on their own far from any camp
    if (c.cx === 0 && c.cz === -2) {
      const rx = c.ox + 9.5, rz = c.oz + 6.5;
      if (!W.riverInfo || !W.riverInfo(rx, rz).inWater) NPCs.spawnUnit('raiders', rx, rz, { chunkKey: c.key });
    } else if (NPCs.loner(c.cx, c.cz)) {
      const rx = c.ox + 5, rz = c.oz - 4;
      if (!W.riverInfo || !W.riverInfo(rx, rz).inWater) {
        const roll = (W.hash(c.cx, c.cz, 119) % 10);
        const fac = roll < 4 ? 'raiders' : roll < 8 ? 'survivors' : 'militia';
        if (NPCs.campDead[c.key] && NPCs.campDead[c.key].length) return; const u = NPCs.spawnUnit(fac, rx, rz, { chunkKey: c.key, kindQ: ((W.hash(c.cx * 31, c.cz * 17, 4409) >>> 0) % 997) / 997 }); if (u) { u.tid = 'k' + c.key; u.camp = c.key; u.campIdx = 0; }
      }
    }
  };

  NPCs.unloadChunk = (c) => {
    const W = Z.World;
    let changed = false; if (Z.Routine) Z.Routine.drop(c.key);
    for (let i = NPCs.units.length - 1; i >= 0; i--) {
      const u = NPCs.units[i];
      if (!u.recruited && u.chunkKey === c.key) {
        W && W.scene && W.scene.remove(u.mesh);
        Z.disposeObj && Z.disposeObj(u.mesh);
        u.alive = false;
        NPCs.units.splice(i, 1);
        changed = true;
      }
    }
    if (changed) syncSubsets();
  };

  // Universal bullet raycast against all non-recruited human factions (Raiders, Militia, Survivors)
  NPCs.rayHit = (origin, dir, maxD) => {
    let best = null, bd = maxD;
    for (const u of NPCs.units) {
      if (!u.alive) continue;
      if (u.bones && u.dims && Z.Zombies.bodyHit) { const h = Z.Zombies.bodyHit(u, origin, dir, bd); if (h) { bd = h.t; best = { kind: 'raider', faction: u.faction, target: u, region: h.region, part: h.part, t: h.t, point: h.point }; } continue; } // the body as it stands, not two balls
      const hx = u.pos.x - origin.x, hy = u.pos.y + 1.62 - origin.y, hz = u.pos.z - origin.z;
      const th = hx * dir.x + hy * dir.y + hz * dir.z;
      if (th > 0 && th < bd) {
        const d2 = hx * hx + hy * hy + hz * hz - th * th;
        if (d2 < 0.24 * 0.24) { bd = th; best = { kind: 'raider', faction: u.faction, target: u, region: 'head', t: th, point: origin.clone().addScaledVector(dir, th) }; continue; }
      }
      const cy = u.pos.y + (u.crouchT > 0 ? 0.78 : 1.05) - origin.y;
      const tb = hx * dir.x + cy * dir.y + hz * dir.z;
      if (tb > 0 && tb < bd) {
        const d2 = hx * hx + cy * cy + hz * hz - tb * tb;
        if (d2 < 0.44 * 0.44) { bd = tb; best = { kind: 'raider', faction: u.faction, target: u, region: 'torso', t: tb, point: origin.clone().addScaledVector(dir, tb) }; }
      }
    }
    return best;
  };

  // Damage any human NPC (from Player, Zombies, Infected Wildlife, or rival Human Factions!)
  NPCs.damageUnit = (u, dmg, dir, opts = {}) => {
    if (!u || !u.alive) return;
    const head = !!opts.head, G = opts.G || Z.Game, srcFaction = opts.srcFaction || 'player';
    const cause = opts.kind || (head ? 'head' : 'bullet');
    const prof = (u.nemesisId && Z.Nemesis) ? Z.Nemesis.get(u.nemesisId) : null;
    let finalDmg = dmg * (head ? 2.2 : opts.region === 'arm' || opts.region === 'leg' ? 0.75 : 1.0);
    if (prof && Z.Nemesis && Z.Nemesis.modifyDamage) {
      finalDmg = Z.Nemesis.modifyDamage(prof, finalDmg, cause, head ? 'head' : 'torso', srcFaction);
    }
    if (u.kind && Z.Kinds.K[u.kind] && Z.Kinds.K[u.kind].armour && !head && opts.region !== 'arm' && opts.region !== 'leg' && cause !== 'fire') finalDmg *= Z.Kinds.K[u.kind].armour; // plates
    u.hp -= finalDmg;
    u.lastHitCause = cause;
    // round 12: people flinch away from a hit too, on top of whatever they are doing
    if (dir && u.bones && Z.Zombies.hitReact) Z.Zombies.hitReact(u, head ? 'head' : opts.region || 'torso', opts.part || null, dir, Math.min(1.2, dmg / 35), opts.point || null);
    // round 10b: remember being hit, and learn that what it was doing cost it
    if (Z.AI) { Z.AI.know(u, 'hurt', true, 5); Z.AI.learn.credit(u, u.hp <= 0 ? -1 : -Math.min(0.6, finalDmg / Math.max(1, u.maxHp))); }
    u.crouchT = 1.6;
    u.strafe = -u.strafe;
    const wName = (G && G.weapon && G.weapon() && G.weapon().def && G.weapon().def.name) || '';
    if (srcFaction === 'player') {
      u.dmgTakenFromPlayer += finalDmg;
      if (prof && wName) prof.lastPlayerWeapon = wName;
      // Betrayal check: shooting a Cautious/Friendly Survivor, Militia, or Sworn Ally creates a Blood-Feud Rival!
      if (!u.recruited || (prof && prof.relationTag === 'SWORN_ALLY')) {
        u.provokedT = 55;
        if (u.faction === 'survivors' || u.faction === 'militia') {
          const wasFriendly = u.recruited || (prof && prof.relationTag === 'SWORN_ALLY') || (Z.Eco && Z.Eco.getRep(u.faction) >= 0);
          if (u.recruited && u.dmgTakenFromPlayer > 30) {
            u.recruited = false; // Defects right out of your squad!
          }
          if (wasFriendly && u.dmgTakenFromPlayer > 22 && Z.Nemesis) {
            Z.Nemesis.triggerBetrayal(u, wName || 'your weapon', G);
          }
          if (Z.Eco) {
            Z.Eco.addRep(u.faction, u.hp <= 0 ? -35 : -12, 'Fired on faction member', G);
          }
        }
      }
    }
    // Smoke Tactician Nemesis escapes with blinding smoke when badly wounded!
    if (u.hp > 0 && u.hp < u.maxHp * 0.24 && prof && !u.smokeUsed && prof.traits.includes('smoke_tactician') && srcFaction === 'player') {
      u.smokeUsed = true;
      u.alive = false;
      Z.FX && Z.FX.smokePlume && Z.FX.smokePlume(u.pos.clone(), 8, 1.15);
      Z.World && Z.World.scene && Z.World.scene.remove(u.mesh);
      Z.disposeObj && Z.disposeObj(u.mesh);
      syncSubsets();
      Z.Nemesis.handleEscape(u, cause, G);
      G && G.msg && G.msg(`${prof.fullName} got away in the smoke. You will meet again.`);
      return;
    }

    const hitPt = opts.point || u.pos.clone().setY(u.pos.y + 1.1);
    Z.FX && Z.FX.blood && Z.FX.blood(hitPt, dir || _v.set(0, 1, 0), 1.3, head);
    Z.Audio && Z.Audio.flesh && Z.Audio.flesh(hitPt, head);
    if (srcFaction === 'player' && Z.Audio && Z.Audio.hitmark) Z.Audio.hitmark(u.hp <= 0, head);
    if (u.hp <= 0 && u.recruited && !u.gone && Z.Settle) { // your own people go down before they die
      if (u.settler) { if (Z.Settle.falls(u, srcFaction)) return; } else if (u.order === 'follow' && !(u.down > 0) && srcFaction !== 'player' && !(u.fellT > Z.AI.now)) { u.down = 45; u.fellT = Z.AI.now + 90; u.hp = 1; G && G.msg && G.msg(`${u.name} is down! Get to them within 45 seconds.`); return; }
    }
    if (u.trip) { if (u.hp <= 0) Z.Drivers.drop(u); else Z.Drivers.hit(u); }
    if (u.hp <= 0) {
      u.alive = false;
      if (u.faction === 'raiders') NPCs.raidersKilled++;
      if (u.camp && u.campIdx != null) { // the camp remembers
        const L = NPCs.campDead[u.camp] || (NPCs.campDead[u.camp] = []); if (!L.includes(u.campIdx)) L.push(u.campIdx); const C = u.C; if (Z.Routine) Z.Routine.leave(u);
        if (C && !C.units.length && !C.empty) { C.empty = true; const PG = Z.Game; if (PG && PG.msg && srcFaction === 'player') PG.msg('Camp cleared. Nobody is left here.'); }
      }
      const fell = Z.Pose && !(prof && Z.Nemesis) ? Z.Pose.fall(u, dir, opts.point) : null;
      if (!fell) Z.World && Z.World.scene && Z.World.scene.remove(u.mesh); else if ((srcFaction === 'zombies' || srcFaction === 'wildlife_infected') && !head && Z.Ill && Math.random() < 0.5) Z.Ill.bitten(u, fell); // (ill.js)
      Z.disposeObj && Z.disposeObj(u.mesh);
      Z.FX && Z.FX.bloodPool && Z.FX.bloodPool(u.pos);
      if (Z.Stations && Z.Stations.addLoot) Z.Stations.addLoot(u.pos.clone(), prof ? 2 : (u.faction === 'militia' ? 2 : 1));
      syncSubsets();

      // NEMESIS FATE RESOLUTION: Killed by Zombies -> Reanimates as Named Special Infected!
      if ((srcFaction === 'zombies' || srcFaction === 'wildlife_infected') && prof && Z.Nemesis) {
        Z.Nemesis.onKilledByZombies(u, head ? 'decap' : cause, G, !!opts.immediateReanim);
        return;
      }
      // Killed by Player -> Check Cheat Death / Scar Adaptation OR Slain
      if (srcFaction === 'player' && prof && Z.Nemesis) {
        const res = Z.Nemesis.handleDefeatByPlayer(u, cause, G, !!opts.forceCheat);
        if (res.cheatedDeath && G && G.msg) {
          G.msg(`${prof.fullName} should be dead, and crawled away instead.`);
        }
      } else if (prof) {
        prof.status = 'dead'; prof.worldUnitId = null;
      }

      if (srcFaction === 'player' && G) {
        if (u.faction === 'raiders' || (prof && prof.relationTag === 'BLOOD_FEUD')) {
          const rew = prof ? (prof.rank === 'warlord' ? 420 : 260) : 140;
          G.credits = (G.credits || 0) + rew;
          G.addXP && G.addXP(prof ? 180 : 75);
          G.msg && G.msg(`${prof ? prof.fullName : 'Raider'} is down (+${rew} Cr)`);
          if (Z.Eco) {
            const nearSurv = NPCs.allies.some(a => a.alive && Math.hypot(a.pos.x - u.pos.x, a.pos.z - u.pos.z) < 42);
            const nearMil = NPCs.militia.some(m => m.alive && Math.hypot(m.pos.x - u.pos.x, m.pos.z - u.pos.z) < 48);
            if (nearSurv) Z.Eco.addRep('survivors', prof ? 20 : 12, 'Defended against Raiders', G);
            if (nearMil) Z.Eco.addRep('militia', prof ? 22 : 14, 'Eliminated Raiders near perimeter', G);
          }
          if ((prof || Math.random() < 0.25) && G.pack && !G.pack.items.some(i => i.id === 'keycard')) {
            G.pack.place('keycard'); G.msg('They carried a HELIOS keycard.');
          }
        } else {
          G.msg && G.msg(`${u.name} (${u.faction.toUpperCase()}) killed.`);
        }
      }
    }
  };
  NPCs.damageRaider = (hit, dmg, dir, G) => {
    if (!hit || !hit.target) return;
    NPCs.damageUnit(hit.target, dmg, dir, { head: hit.region === 'head', region: hit.region, part: hit.part, kind: hit.kind || (hit.region === 'head' ? 'head' : 'bullet'), point: hit.point, G, srcFaction: G ? 'player' : 'zombies' });
  };

  NPCs.nearestInteract = (P) => {
    for (const al of (Z.Trust ? NPCs.allies.concat(NPCs.militia) : NPCs.allies)) {
      if (!al.alive || al.provokedT > 0) continue;
      if (Math.hypot(al.pos.x - P.pos.x, al.pos.z - P.pos.z) < 2.9 && Math.abs(al.pos.y - P.pos.y) < 2.2) {
        if (al.down > 0) return { kind: 'ally_up', ally: al, hold: 2.2, text: `Hold F to get ${al.name} back up` };
        if (al.rescueTarget && !al.recruited) return { kind: 'ally_rescue', ally: al, hold: 1.0, text: `Hold F to help ${al.name}` };
        if (!Z.Trust || !Z.Trust.talks(al)) continue; const cd = Math.cos(P.pitch || 0) || 1, fx = (al.pos.x - P.pos.x) * -Math.sin(P.yaw) + (al.pos.z - P.pos.z) * -Math.cos(P.yaw); void cd; if (fx < 0.3) continue; // (the one in front of you)
        return { kind: 'ally_talk', ally: al, hold: 0.25, text: al.poseName === 'sleep' ? `F to wake ${al.name}` : `F to talk to ${al.name} · ${Z.Trust.level(al)}` };
      }
    }
    return null;
  };

  NPCs.interact = (cand, G) => {
    if (!cand || !cand.ally) return false;
    const al = cand.ally;
    if (cand.kind === 'ally_talk') return Z.Trust.open(al);
    if (cand.kind === 'ally_up') { al.down = 0; al.poseName = null; al.hp = Math.max(al.hp, al.maxHp * 0.4); if (Z.Craft.count('bandage')) { Z.Craft.spend({ bandage: 1 }); al.hp = Math.max(al.hp, al.maxHp * 0.65); } Z.Trust.add(al, 6, 'you got them back up'); Z.Audio && Z.Audio.pickup && Z.Audio.pickup(); return true; }
    if (cand.kind === 'ally_rescue') { // helped, not hired: they thank you, and think well of you from now on
      al.rescueTarget = false; al.lives = true; al.hp = al.maxHp; if (al.C && Z.Routine) { Z.Routine.leave(al); al.C = null; } al.homeX = al.pos.x; al.homeZ = al.pos.z; al.tid = al.tid || 'n' + al.name; Z.Trust.add(al, Math.max(0, 52 - Z.Trust.of(al).v), 'you came when nobody else did'); if (Z.Eco) Z.Eco.addRep('survivors', 8, `Helped ${al.name}`, G); Z.Audio && Z.Audio.buy && Z.Audio.buy(); G.addXP && G.addXP(110);
      G.msg && G.msg(`${al.name}: "I thought that was it for me. Talk to me when I have caught my breath."`); return true;
    }
    return false;
  };

  // Smart 4-Way Target Evaluation for any human faction unit:
  // Prioritizes encroaching Zombies / Infected Wildlife (< 15m HORDE INTERRUPT!), then rival Hostile Humans / Player!
  function pickTarget(u, P, G, ZL, WL, playerHostile) {
    const eco = Z.Eco;
    let best = null, bestScore = -1;

    // 1. Zombies (top urgency whenever within 16m — interrupts human-vs-human firefights!)
    for (const zb of ZL) {
      if (!zb.alive) continue;
      const d = Math.hypot(zb.pos.x - u.pos.x, zb.pos.z - u.pos.z);
      if (d > 34) continue;
      let sc = (1 - d / 34) * 1.15;
      if (d < 15) sc += 0.95; // HORDE INTERRUPTION PRIORITY!
      if (zb.base && zb.base.heavy) sc += 0.25;
      if (sc > bestScore) { bestScore = sc; best = { kind: 'zombie', obj: zb, x: zb.pos.x, y: zb.pos.y + 1.1, z: zb.pos.z, dist: d, isHorde: d < 15 }; }
    }
    // 2. Infected Wildlife (Infected Wolves, Bears, Ravens)
    for (const a of WL) {
      if (!a.alive || !a.infected || a.def.role === 'fish') continue;
      const d = Math.hypot(a.pos.x - u.pos.x, a.pos.z - u.pos.z);
      if (d > 28) continue;
      let sc = (1 - d / 28) * 1.15 + (d < 10 ? 1.15 : d < 14 ? 0.90 : 0);
      if (sc > bestScore) { bestScore = sc; best = { kind: 'wildlife', obj: a, x: a.pos.x, y: a.pos.y + Math.min(0.75, (a.def.h || 1.2) * 0.55), z: a.pos.z, dist: d, isHorde: d < 14 }; }
    }
    // 3. Rival Human Factions (via Universal Faction Matrix)
    for (const o of NPCs.units) {
      if (o.down > 0) continue;
      if (!o.alive || o === u || o.faction === u.faction) continue;
      if (u.recruited && o.faction === 'survivors') continue;
      const hostile = eco ? eco.isHostile(u.faction, o.faction) : (u.faction === 'raiders' || o.faction === 'raiders');
      if (!hostile) continue;
      const d = Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z);
      if (d > 42) continue;
      const lowHpBonus = (1 - o.hp / Math.max(1, o.maxHp)) * 0.35; // flank/focus weakened targets
      const sc = (1 - d / 42) * 0.95 + lowHpBonus;
      if (sc > bestScore) { bestScore = sc; best = { kind: 'human', obj: o, x: o.pos.x, y: o.pos.y + 1.25, z: o.pos.z, dist: d, isHorde: false }; }
    }
    // 4. Player (only if hostile via Faction Matrix, trespass timer expired, or directly provoked!)
    if (!u.recruited && playerHostile && !P.dead && !(Z.Heli && Z.Heli.inCabin())) {
      const dP = Math.hypot(P.pos.x - u.pos.x, P.pos.z - u.pos.z);
      if (dP < 44) {
        const sc = (1 - dP / 44) * 1.05;
        if (sc > bestScore) { bestScore = sc; best = { kind: 'player', obj: P, x: P.pos.x, y: P.pos.y + 1.35, z: P.pos.z, dist: dP, isHorde: false }; }
      }
    }
    return best;
  }

  NPCs.leave = (u) => {
    if (u.nemesisId && Z.Nemesis) { const p = Z.Nemesis.get(u.nemesisId); if (p && p.worldUnitId === u.id) p.worldUnitId = null; }
    const W = Z.World; W && W.scene && W.scene.remove(u.mesh); Z.disposeObj && Z.disposeObj(u.mesh);
    u.alive = false; const i = NPCs.units.indexOf(u); if (i >= 0) NPCs.units.splice(i, 1); syncSubsets();
  };

  NPCs.update = (dt, P, G, t) => {
    NPCs._held = 0; // one gun's grips are worked out at a time
    const W = Z.World;
    const ZL = (Z.Zombies && Z.Zombies.list) || [];
    const WL = (Z.POIs && Z.POIs.wildlife) || [];
    const eco = Z.Eco; if (Z.Routine) { Z.Routine.t = t; Z.Path.tick(); }
    const playerArmed = !!(G && G.weapon && G.weapon() && !(G.buildMode));
    const playerAiming = !!(G && G.vm && G.vm.ads > 0.3);

    if (Z.Kinds) Z.Kinds.update(dt, P); if (Z.Roam) Z.Roam.frame(); if (Z.Deeds) Z.Deeds.update(dt, P); if (Z.Errands) Z.Errands.update(dt, P); if (Z.Ill && Z.Ill.rising && Z.Ill.rising.length) Z.Ill.riseStep(dt);
    for (let i = NPCs.units.length - 1; i >= 0; i--) {
      const u = NPCs.units[i];
      if (!u.alive) { NPCs.units.splice(i, 1); syncSubsets(); continue; }
      if (u.hp <= 0) {
        NPCs.damageUnit(u, 1, _v.set(0, 1, 0), { G, srcFaction: 'zombies' });
        continue;
      }

      const dP = Math.hypot(P.pos.x - u.pos.x, P.pos.z - u.pos.z); if (u.trip && u.in > 0 && Z.Drivers.ride(u, dt, null)) continue; // sat in a car (drivers.js)
      if (!u.recruited && dP > 118 && !u.trip) {
        // If a damaged grunt survives & slips out of range after fighting the player, promote them to a Nemesis!
        if (u.dmgTakenFromPlayer > 35 && !u.nemesisId && Z.Nemesis) {
          Z.Nemesis.handleEscape(u, u.lastHitCause || 'bullet', G);
        }
        if (!u.chunkKey) NPCs.leave(u); // people who came with an event or a hunt go on their way
        continue;
      }
      if (!u.recruited && !u.chunkKey && !u.rescueTarget && !u.lives && !u.trip) { // passing through: after a while with nothing to fight they move on, away from you
        u.stay = (u.stay || 0) + dt;
        if (u.stay > 80 && !u.lastTargetKind) { u.stay = 45; u.passing = true; if (u.C && u.C.roam) Z.Routine.leave(u), u.C = null; u.hold = null; const a = Math.atan2(u.pos.z - P.pos.z, u.pos.x - P.pos.x); u.homeX = P.pos.x + Math.cos(a) * 170; u.homeZ = P.pos.z + Math.sin(a) * 170; }
      }
      const prof = (u.nemesisId && Z.Nemesis) ? Z.Nemesis.get(u.nemesisId) : null;
      if (prof) prof.lastPos = { x: u.pos.x, z: u.pos.z };
      const tDefs = prof && Z.Nemesis ? Z.Nemesis.getTraitDefs(prof) : [];
      const KK = (u.kind && Z.Kinds.K[u.kind]) || NOKIND; const hasFlanker = KK.speed > 1.15 || tDefs.some(x => x.id === 'flanker');
      const hasSuppress = tDefs.some(x => x.id === 'heavy_suppress');
      const hasHordeSlayer = tDefs.some(x => x.id === 'horde_slayer');
      const hasSharp = !!KK.sharp || tDefs.some(x => x.id === 'sharpshooter');

      u.crouchT = Math.max(0, u.crouchT - dt);
      u.provokedT = Math.max(0, u.provokedT - dt);
      u.fireCd -= dt;
      u.strafeT -= dt;
      if (u.strafeT <= 0) { u.strafeT = (hasFlanker ? 1.2 : 2.0) + Math.random() * 2.0; u.strafe = -u.strafe; }

      // Recruited companions passively bandage out of combat
      if (u.recruited) u.hp = Math.min(u.maxHp, u.hp + dt * 2.2);

      // someone of yours who is down lies there until the danger has passed, or until you help them up
      if (u.down > 0) { u.down -= dt; u.poseName = 'sleep'; u.poseH = 0; u.pos.y = W.groundAt(u.pos.x, u.pos.z, u.pos.y); u.mesh.position.copy(u.pos); u.mesh.rotation.y = u.yaw; animateNPC(u, dt, 0, false, false); if (u.down <= 0) { if (u.settler) u.poseName = null; else { u.down = 0; u.gone = true; NPCs.damageUnit(u, u.maxHp * 4, _v.set(0, 1, 0), { G, srcFaction: 'zombies' }); } } continue; }
      if (u.recruited && u.order === 'guard' && !u.C && Z.Settle) Z.Settle.nest(u);

      if (!u.recruited && Z.Roam && !u.boarding) { Z.Roam.tick(u, dt, dP); if (u.rescueTarget && dP < 60 && Math.random() < dt * 1.2 && Z.FX && Z.FX.sparkle) Z.FX.sparkle(_v.set(u.pos.x, u.pos.y + 1.95, u.pos.z), _sosCol, 1); } // everybody out here has a day of their own (roam.js)

      // ---- THREE-TIER PLAYER STANCE, NEMESIS BLOOD-FEUD & PERIMETER WARNING LOGIC ----
      let playerHostile = u.provokedT > 0 || (prof && prof.relationTag === 'BLOOD_FEUD');
      const rel = u.recruited || (prof && prof.relationTag === 'SWORN_ALLY') ? 'allied'
        : (prof && prof.relationTag === 'BLOOD_FEUD') ? 'hostile'
        : eco ? eco.relation(u.faction, 'player') : (u.faction === 'raiders' ? 'hostile' : 'allied');
      if (rel === 'hostile') playerHostile = true;
      else if (rel === 'cautious' && !u.recruited && !P.dead) {
        const warnDist = u.faction === 'militia' ? 20 : 14;
        const trespass = !(u.poseName === 'sleep') && (u.faction === 'militia' && dP < warnDist) || (u.faction === 'survivors' && dP < warnDist && playerAiming && playerArmed);
        if (trespass) {
          u.warnT += dt;
          u.aiState = 'WARNING';
          if (!u.warnSpoken && G && G.msg) {
            u.warnSpoken = true;
            if (u.faction === 'militia') G.msg(`${u.name}: "That is close enough. Turn round, or we shoot."`);
            else G.msg(`${u.name}: "Easy. Put that gun down, or keep walking."`);
          }
          const grace = u.faction === 'militia' ? 3.2 : 5.5;
          if (u.warnT >= grace) playerHostile = true;
        } else {
          u.warnT = Math.max(0, u.warnT - dt * 0.8);
          if (u.warnT <= 0) u.warnSpoken = false;
        }
      }

      // Contextual Nemesis Taunt / Return Bark on first spotting player within 32m!
      if (prof && !u.spottedPlayer && dP < 32 && !P.dead) {
        u.spottedPlayer = true;
        const trig = (prof.scars.length > 0 || prof.killsPlayer > 0 || prof.relationTag === 'BLOOD_FEUD') ? 'spotted_return' : 'spotted';
        Z.Nemesis.bark(prof, trig, {});
      }

      // ---- FOUR-WAY TARGET EVALUATION (Zombies / Infected Wildlife / Rival Humans / Player) ----
      let tgt = pickTarget(u, P, G, ZL, WL, playerHostile); if (u.C && !(u.recruited && u.order === 'follow')) tgt = Z.Routine.sees(u, tgt, dt, P, G); if (tgt && Z.Deeds && Z.Deeds.blind(u, tgt, dt)) tgt = null; // round 15: only what they could notice
      if (tgt && tgt.isHorde && (u.lastTargetKind === 'human' || u.lastTargetKind === 'player') && dP < 48) {
        if (prof && Z.Nemesis) Z.Nemesis.bark(prof, 'horde_interrupt', {});
        else if (G && G.msg) G.msg(`${u.name}: "Forget them, the dead are coming!"`);
      }
      u.lastTargetKind = tgt ? tgt.kind : null;

      // ---- round 10b: the shared brain picks what to do about it (ai/ai_profiles.js: raiders, survivors,
      // militia, companion); the movement below carries the goal out ----
      const AI = Z.AI, aprof = AI.profiles[u.recruited ? 'companion' : u.faction] || AI.profiles.survivors;
      if (AI.due(u, dP, dt)) {
        let friends = 0, foes = 0;
        for (const zb of ZL) if (zb.alive && Math.abs(zb.pos.x - u.pos.x) < 25 && Math.hypot(zb.pos.x - u.pos.x, zb.pos.z - u.pos.z) < 25) foes++;
        for (const o of NPCs.units) {
          if (o === u || !o.alive || Math.hypot(o.pos.x - u.pos.x, o.pos.z - u.pos.z) > 25) continue;
          if (o.faction === u.faction || (u.recruited && o.recruited)) friends++;
          else if (eco ? eco.isHostile(u.faction, o.faction) : (u.faction === 'raiders' || o.faction === 'raiders')) foes++;
        }
        if (u.recruited && dP < 25) friends++;
        if (tgt && tgt.kind === 'player') foes++;
        AI.decide(u, aprof, {
          hp: u.hp / Math.max(1, u.maxHp), targetD: tgt ? tgt.dist : undefined, hurt: AI.conf(u, 'hurt'),
          outnumbered: clamp((foes - friends) / 4, 0, 1), homeD: Math.hypot(u.pos.x - u.homeX, u.pos.z - u.homeZ) || 0, friends, foes,
        });
        if (u.goal === 'flee' && tgt) { u.fleeX = tgt.x; u.fleeZ = tgt.z; }
      }
      if (u.kind) Z.Kinds.act(u, dt, tgt, dP, P, G);
      const fleeing = !u.recruited && u.goal === 'flee';
      const covering = u.goal === 'cover';
      if (covering) u.crouchT = Math.max(u.crouchT, 0.3);

      let moveSpd = 0;
      const px = u.pos.x, pz = u.pos.z;
      const after = !tgt && u.hunt && !u.recruited && (!u.C || u.C.roam) && !u.fix; const day = !after && u.C && (!u.recruited || u.order !== 'follow') ? Z.Routine.step(u, dt, tgt, dP) : null; let cv = null; if (u.recruited && u.life && u.life.act && (tgt || u.order !== 'follow')) Z.Company.stop(u);
      const toCar = u.boarding && u.trip ? Z.Drivers.ride(u, dt, tgt) : false; if (toCar === true) continue;
      if (toCar) moveSpd = toCar;
      else if (day != null) { moveSpd = day; u.aiState = u.rt.alert > 0 ? 'ALERT' : (u.rt.act || 'idle').toUpperCase(); }
      else if (u.recruited && u.order === 'follow' && tgt && tgt.kind === 'human' && dP < 14 && Z.Cover && (cv = Z.Cover.step(u, tgt, dt))) { u.aiState = 'IN_COVER'; moveSpd = cv.spd; }
      else if (u.recruited && u.order === 'follow') {
        // walking with you
        // behind you and to one side, by the way you are going (it used to be in front of your face, wherever you looked)
        const pv = Math.hypot(P.vel.x, P.vel.z); if (u.fhx == null) { u.fhx = -Math.sin(P.yaw); u.fhz = -Math.cos(P.yaw); } if (pv > 0.8) { const k = Math.min(1, dt * 2.5); u.fhx += (P.vel.x / pv - u.fhx) * k; u.fhz += (P.vel.z / pv - u.fhz) * k; const l = Math.hypot(u.fhx, u.fhz) || 1; u.fhx /= l; u.fhz /= l; }
        const goalX = P.pos.x - u.fhx * 2.4 - u.fhz * 1.5, goalZ = P.pos.z - u.fhz * 2.4 + u.fhx * 1.5;
        const gdx = goalX - u.pos.x, gdz = goalZ - u.pos.z, gDist = Math.hypot(gdx, gdz);
        if (u.order === 'follow' && gDist > 28) {
          u.pos.set(goalX, W.groundAt(goalX, goalZ, P.pos.y + 2), goalZ);
          if ((Z.Under && Z.Under.count && Z.Under.at(P.pos.x, P.pos.z, P.pos.y)) || (Z.High && Z.High.count && Z.High.at(P.pos.x, P.pos.z, P.pos.y))) u.pos.copy(P.pos); // down below there may be solid ground where that spot is
        } else if (u.order === 'follow' && Z.Under && Z.Under.any() && Z.Under.steer(u.pos, P.pos, u.um || (u.um = {}), _v2, dt)) {
          // round 11h: down the stairs after you, and back up
          const dy = Math.abs(P.pos.y - u.pos.y), flat = Math.hypot(P.pos.x - u.pos.x, P.pos.z - u.pos.z);
          if (flat > 2.8 || dy > 1.2) { const spd = flat > 9 || dy > 2 ? 5.0 : 3.4; u.pos.x += _v2.x * spd * dt; u.pos.z += _v2.z * spd * dt; moveSpd = spd; if (!tgt) u.yaw += angDiff(u.yaw, Math.atan2(_v2.x, _v2.z)) * Math.min(1, dt * 8); }
        } else if (tgt) { u.yaw += angDiff(u.yaw, Math.atan2(tgt.x - u.pos.x, tgt.z - u.pos.z)) * Math.min(1, dt * 8);
          if (gDist > 4) { const spd = gDist > 9 ? 5.6 : 3.4; u.pos.x += (gdx / gDist) * spd * dt; u.pos.z += (gdz / gDist) * spd * dt; moveSpd = spd; }
        } else moveSpd = Z.Company.step(u, dt, P, goalX, goalZ, gDist);
        u.aiState = tgt ? (tgt.isHorde ? 'RETARGET_HORDE' : 'ENGAGING') : u.order.toUpperCase();
      } else if (u.recruited && tgt && Math.hypot(u.homeX - u.pos.x, u.homeZ - u.pos.z) > 24) { // they do not chase far from home
        const hx = u.homeX - u.pos.x, hz = u.homeZ - u.pos.z, hl = Math.hypot(hx, hz); u.pos.x += hx / hl * 3.4 * dt; u.pos.z += hz / hl * 3.4 * dt; moveSpd = 3.4; u.yaw += angDiff(u.yaw, Math.atan2(tgt.x - u.pos.x, tgt.z - u.pos.z)) * Math.min(1, dt * 6);
      } else if (fleeing) {
        // broken: run from the fight, looking back over a shoulder now and then
        u.aiState = 'FLEEING';
        const fx = u.pos.x - (u.fleeX != null ? u.fleeX : P.pos.x), fz = u.pos.z - (u.fleeZ != null ? u.fleeZ : P.pos.z), fd = Math.hypot(fx, fz) || 1;
        u.pos.x += (fx / fd) * 4.8 * dt; u.pos.z += (fz / fd) * 4.8 * dt;
        moveSpd = 4.8; u.yaw += angDiff(u.yaw, Math.atan2(fx, fz)) * Math.min(1, dt * 8);
      } else if (tgt && (tgt.kind === 'human' || tgt.kind === 'player') && !tDefs.some(x => x.id === 'flanker') && !KK.rush && !(prof && prof.weaponLoadout === 'shotgun') && !u.hold && !(u.openT > AI.now) && Z.Cover && !(u.wet && u.wet.swim) && (cv = Z.Cover.step(u, tgt, dt))) {
        // round 15: from behind something solid, out only to shoot
        u.aiState = cv.run ? 'TO_COVER' : cv.up ? 'PEEKING' : 'IN_COVER'; moveSpd = cv.spd;
      } else if (tgt) {
        u.lean = damp(u.lean || 0, 0, 8, dt);
        u.aiState = tgt.isHorde ? 'RETARGET_HORDE' : u.crouchT > 0 ? 'COVER_FLANK' : (hasFlanker ? 'FLANKING' : 'ENGAGING');
        const dx = tgt.x - u.pos.x, dz = tgt.z - u.pos.z;
        u.yaw += angDiff(u.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 8.5);
        const dirX = tgt.dist > 0.1 ? dx / tgt.dist : 0, dirZ = tgt.dist > 0.1 ? dz / tgt.dist : 1;
        const isShotgun = prof && prof.weaponLoadout === 'shotgun';
        const desiredDist = (isShotgun ? 8.5 : (tgt.kind === 'zombie' || tgt.kind === 'wildlife') ? 13 + clamp(KK.dist * 0.4, -5, 5) : KK.dist ? 19 + KK.dist : (hasSharp ? 27 : 19)) + (covering && !KK.rush ? 9 : 0);
        const radial = clamp((tgt.dist - desiredDist) * 0.42, -2.8, 3.2);
        const spdMul = KK.speed !== 1 ? KK.speed : hasFlanker ? 1.28 : 1.0;
        const strafeMul = hasFlanker ? 3.5 : 2.5;
        const sx = (dirX * radial - dirZ * u.strafe * strafeMul) * (u.crouchT > 0 ? 0.55 : 1.0) * spdMul;
        const sz = (dirZ * radial + dirX * u.strafe * strafeMul) * (u.crouchT > 0 ? 0.55 : 1.0) * spdMul;
        u.pos.x += sx * dt; u.pos.z += sz * dt;
        moveSpd = Math.hypot(sx, sz);
      } else if (u.warnT > 0) {
        u.yaw += angDiff(u.yaw, Math.atan2(P.pos.x - u.pos.x, P.pos.z - u.pos.z)) * Math.min(1, dt * 7);
      } else {
        u.aiState = 'PATROL'; if (Z.Deeds && (moveSpd = Z.Deeds.hunt(u, dt))) u.aiState = 'AFTER THEM'; else {
        const hdx = u.homeX - u.pos.x, hdz = u.homeZ - u.pos.z, hd = Math.hypot(hdx, hdz);
        if (hd > 8) {
          moveSpd = Z.Roam ? Z.Roam.walk(u, u.homeX, u.homeZ, 1.8, dt) : 0;
        } }
      }

      // ---- WATER: wading slows them, deep water makes them swim; only companions following you go in deep,
      // everyone else stops at the bank rather than wade in past their chest
      const mdx = u.pos.x - px, mdz = u.pos.z - pz, md = Math.hypot(mdx, mdz);
      if (md > 1e-5 && md < 3 && Z.Water) {
        const k = (u.wet ? u.wet.k : 1) * (Z.Wild ? 1 - 0.55 * Z.Wild.hedgeAt(u.pos.x, u.pos.z) : 1);
        u.pos.x = px + mdx * k; u.pos.z = pz + mdz * k; moveSpd *= k;
        if (!u.recruited && !(u.wet && u.wet.swim)) {
          const dNew = Z.Water.depthAt(u.pos.x, u.pos.z);
          // never step deeper than chest deep; already that deep, they may still walk back out
          if (dNew > NSWIM.swimAt - 0.2 && dNew > Z.Water.depthAt(px, pz) + 1e-4) { u.pos.x = px; u.pos.z = pz; moveSpd = 0; }
        }
      }
      const swimming = !!(u.wet && u.wet.swim); if (Z.Deeds && !swimming) { const s = Z.Deeds.breach(u, dt, tgt, px, pz, moveSpd, dP); if (s != null) moveSpd = s; } // a wall in the way, and a tool for it (deeds.js)

      // ---- WEAPON FIRE + NEMESIS TRAITS + GLOBAL HEAT/NOISE ATTRACTION ----
      const maxRange = hasSharp ? 56 : 42; if (!cv) { if (u.cv && !tgt) Z.Cover.drop(u); if (!tgt) u.lean = damp(u.lean || 0, 0, 8, dt); }
      if (u.reloadT > 0) { u.reloadT -= dt; if (dP < 22 && Z.Audio && Z.Audio.part) { const k = 1 - u.reloadT / RELOAD, n = u.rPart || 0; if (n < THEIRS.length && k >= THEIRS[n][0]) { Z.Audio.part(THEIRS[n][1], null, 1, u.pos); u.rPart = n + 1; } } if (u.reloadT <= 0) { u.reloadT = 0; u.mag = u.magSize; } }
      else if (u.mag <= 0 || (!tgt && u.mag < u.magSize * 0.5 && u.fireCd < -2.5 && !u.fix)) { u.reloadT = RELOAD; u.rPart = 0; }
      if (tgt && !swimming && !fleeing && !(u.reloadT > 0) && !(cv && !cv.up) && !(u.poseK > 0.2) && u.fireCd <= 0 && tgt.dist < maxRange) {
        const isBurst = !KK.single && !KK.rush && (u.faction === 'raiders' || u.faction === 'militia' || hasSuppress);
        const cdScale = (hasSuppress ? 0.72 : 1.0) * (u.led > AI.now ? 0.82 : 1) * (u.recruited ? 1 : KK.rate);
        u.fireCd = ((isBurst && u.burstLeft > 0) ? 0.14 : (u.recruited ? u.fireRate : (1.05 + Math.random() * 0.85))) * cdScale;
        if (isBurst) u.burstLeft = u.burstLeft > 0 ? u.burstLeft - 1 : (KK.burst || (hasSuppress ? 4 : 2));
        const eye = _v.set(u.pos.x, u.pos.y + (u.crouchT > 0 ? 1.0 : 1.4), u.pos.z);
        const aim = _v2.set(tgt.x - eye.x, tgt.y - eye.y, tgt.z - eye.z).normalize();
        const blk = W.ray(eye, aim, tgt.dist - 0.6);
        if (blk && cv && (u.noShot = (u.noShot || 0) + 1) >= 3) { u.noShot = 0; u.openT = AI.now + 9; Z.Cover.drop(u); } // nothing to be hit from here: out, and find a better place
        if (!blk) {
          u.recoil = 1.0; u.mag--; u.noShot = 0;
          AI.learn.credit(u, 0.06); // a clear shot at the target: what it was doing is working
          Z.Audio && Z.Audio.gunshot && Z.Audio.gunshot({ snd: { f: u.faction === 'militia' ? 370 : u.faction === 'survivors' ? 340 : 300, tail: 0.22, punch: 0.85 } }, eye);
          if (Z.FX && Z.FX.tracer) { const q = u.rifle; Z.FX.tracer(q && q.near && q.near.visible ? q.gun.muzzle.getWorldPosition(_mz) : eye, _v2.set(tgt.x, tgt.y, tgt.z)); }
          // Loud human gunfights ALWAYS emit Global Acoustic Heat -> pulls zombie hordes & infected wildlife!
          if (eco) eco.emitHeat(eye, 46, 1.05, 'gunshot', u.faction);
          else if (Z.Zombies && Z.Zombies.notifySound) Z.Zombies.notifySound(eye, 42, 0.9, 'gunshot');

          const antiZ = hasHordeSlayer ? 1.65 : 1.0;
          if (tgt.kind === 'zombie' && G && G.damageZombie) {
            const wasAlive = tgt.obj.alive;
            G.damageZombie(tgt.obj, Math.round((u.recruited ? u.gunDmg : (u.faction === 'militia' ? 46 : 38) * KK.dmg) * antiZ * u.atk), aim, 'turret');
            if (wasAlive && !tgt.obj.alive) {
              u.hordeKills++;
              if (prof) prof.killsZombies++;
              // Grunt who slays 3+ zombies in a horde assault gets promoted to Lieutenant!
              if (!u.nemesisId && u.hordeKills >= 3 && Z.Nemesis) {
                Z.Nemesis.promoteGrunt(u, 'survived_horde', { G });
              }
            }
          } else if (tgt.kind === 'wildlife' && Z.POIs && Z.POIs.damageTarget) {
            Z.POIs.damageTarget({ kind: 'wildlife', target: tgt.obj, point: tgt.obj.pos.clone() }, Math.round(36 * KK.dmg * (KK.wild || 1) * antiZ * u.atk), aim, null, u.faction, u);
          } else if (tgt.kind === 'human') {
            NPCs.damageUnit(tgt.obj, (u.faction === 'militia' ? 24 : (prof ? 24 : 18)) * KK.dmg * u.atk, aim, { G: null, srcFaction: u.faction });
          } else if (tgt.kind === 'player') {
            Z.Audio && Z.Audio.whiz && Z.Audio.whiz(P.pos);
            const hitChance = (u.crouchT > 0 ? 0.35 : 0.48) * (hasSharp ? 1.35 : 1.0);
            if (Math.random() < hitChance && G && G.hurtPlayer) {
              const pWasAlive = !P.dead;
              G.hurtPlayer(u.dmg * u.atk, eye, 'bullet');
              // Nemesis Rule: If ANY human grunt downs/kills the player, promote them IMMEDIATELY!
              if (pWasAlive && P.dead && Z.Nemesis) {
                Z.Nemesis.promoteGrunt(u, 'killed_player', { G, weapon: u.gunName });
              }
            }
          }
        }
      }

      if (u.fix) { u.pos.y = u.fix.y; }
      else if (u.hold && !u.recruited) { const hx = u.pos.x - u.hold[0], hz = u.pos.z - u.hold[1], hd = Math.hypot(hx, hz); if (hd > u.hold[2]) { u.pos.x = u.hold[0] + hx / hd * u.hold[2]; u.pos.z = u.hold[1] + hz / hd * u.hold[2]; moveSpd = 0; } }
      if (!u.fix) { const ex = u.pos.x - px, ez = u.pos.z - pz, far = Math.hypot(ex, ez) > 1.5; if (!far) { u.pos.x = px; u.pos.z = pz; } Z.Contact.move(u.pos, far ? 0 : ex, far ? 0 : ez, 0.36, u.pos.y, 1.5); } // (further is a jump, not a step)
      const gyN = u.fix ? u.fix.y : W.groundAt(u.pos.x, u.pos.z, u.pos.y);
      if (Z.Water) { NSWIM.near = dP < 30; NSWIM.speed = moveSpd; Z.Water.creature(u, W.terrainAt(u.pos.x, u.pos.z, u.pos.y), dt, NSWIM); }
      if (!(u.wet && u.wet.swim)) u.pos.y = gyN;
      u.mesh.position.copy(u.pos);
      u.mesh.rotation.y = u.yaw; u.lodD = dP;
      animateNPC(u, dt, moveSpd, !!(tgt || u.warnT > 0 || u.ready) && !(cv && (cv.run || !cv.up)) && !(u.wet && u.wet.swim), u.crouchT > 0, u.wet && u.wet.swim);
    }
  };

  NPCs.clear = () => {
    const W = Z.World;
    for (const u of NPCs.units) { W && W.scene && W.scene.remove(u.mesh); Z.disposeObj && Z.disposeObj(u.mesh); }
    if (Z.Kinds) Z.Kinds.fires.length = 0; if (Z.Drivers) Z.Drivers.clear(); if (Z.Roam) Z.Roam.clear(); if (Z.Ill && Z.Ill.rising) Z.Ill.rising.length = 0; if (Z.Errands) Z.Errands.clear(); if (Z.Deeds) Z.Deeds.clear();
    NPCs.units.length = 0; NPCs.campDead = {}; if (Z.Routine) Z.Routine.clear();
    syncSubsets();
  };

  NPCs.serialize = () => ({
    raidersKilled: NPCs.raidersKilled, campDead: NPCs.campDead,
    allies: NPCs.allies.filter(a => a.alive && a.recruited && !a.settler).map(a => ({
      id: a.id, tid: a.tid || null, look: a.look, sheet: a.sheet || null, name: a.name, nemesisId: a.nemesisId || null, x: a.pos.x, z: a.pos.z, hp: a.hp, lv: Z.Levels.saved(a),
      order: a.order, guardX: a.guardX, guardZ: a.guardZ,
      gunName: a.gunName, gunDmg: a.gunDmg, fireRate: a.fireRate, kind: a.kind,
    })),
  });

  NPCs.restore = (d) => {
    if (!d) return;
    NPCs.raidersKilled = d.raidersKilled || 0;
    NPCs.campDead = d.campDead && typeof d.campDead === 'object' ? JSON.parse(JSON.stringify(d.campDead)) : {};
    for (const u of NPCs.units.slice()) { const L = u.camp && NPCs.campDead[u.camp]; if (L && L.includes(u.campIdx)) { if (Z.Routine) Z.Routine.leave(u); u.alive = false; Z.World.scene.remove(u.mesh); Z.disposeObj && Z.disposeObj(u.mesh); NPCs.units.splice(NPCs.units.indexOf(u), 1); } }
    syncSubsets();
    if (Array.isArray(d.allies)) {
      // one walks with you; from before there could be more, and the others stay near where they were (settle.js)
      if (d.allies.some(a => a.tid === 'nCpl. Vance')) for (const u of NPCs.units.slice()) if (u.tid === 'nCpl. Vance' && !u.recruited) { if (Z.Routine) Z.Routine.leave(u); NPCs.leave(u); NPCs.campDead['-1,0'] = [0]; }
      let one = false; for (const a of d.allies) { let order = a.order === 'follow' && !one ? 'follow' : 'guard'; if (order === 'follow') one = true; const u = NPCs.spawnUnit('survivors', a.x, a.z, { ...a, order, guardX: a.order === 'follow' ? a.x : a.guardX, guardZ: a.order === 'follow' ? a.z : a.guardZ, recruited: true, rescueTarget: false }); if (u) { if (a.tid) u.tid = a.tid; if (a.sheet) u.sheet = a.sheet; } }
    }
  };
})();
