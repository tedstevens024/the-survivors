// What people do for each other and on the move (the owner, 2027-01-01: do what people would be needing to do in a real
// zombie apocalypse). Over the day in people.js, now and then, one of them sets out on an errand: to see to somebody who
// is hurt, to trade with the next place along, to hunt, to look a place over before a raid; and what they fetch is
// carried: wood on a shoulder, water in a bucket, finds in a sack. Danger breaks an errand off like everything else.
(() => {
  'use strict';
  const Z = window.Z, { sin, cos, min, max, hypot, atan2, PI, random } = Math, { angDiff } = Z, W = () => Z.World;
  const ER = (Z.Errands = { on: new Set(), next: 6, did: { tended: 0, trades: 0, hunts: 0, scouted: 0, made: 0, loads: 0 } });

  // ---------------------------------------------------------------- what they carry
  const PROPS = new Map(), _t = new Z.S.Object3D();
  const prop = (k) => {
    let p = PROPS.get(k); if (p) return p; const w = W(), M = w.M, L = [], put = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { _t.position.set(x, y, z); _t.rotation.set(rx, ry, rz); _t.updateMatrix(); g.userData.shared = true; L.push([g, m, _t.matrix.clone()]); }, cloth = M.fabric || M.wood, iron = M.iron || M.steel;
    if (k === 'wood') for (const [x, y, r, l] of [[0, 0, 0.055, 1.25], [0.1, 0.02, 0.045, 1.1], [0.045, 0.085, 0.05, 1.18]]) put(Z.Geo.cylinder(r, r * 0.85, l, 8), M.bark || M.wood, x, y, 0, PI / 2);
    else if (k === 'water') { put(Z.Geo.cylinder(0.135, 0.1, 0.25, 14), iron, 0, -0.42, 0); put(Z.Geo.cylinder(0.118, 0.118, 0.008, 14), M.glassBlue || M.glass || iron, 0, -0.32, 0); for (const s of [1, -1]) put(Z.Geo.cylinder(0.004, 0.004, 0.33, 5), iron, s * 0.066, -0.15, 0, 0, 0, s * 0.42); put(Z.Geo.cylinder(0.013, 0.013, 0.1, 8), M.wood, 0, -0.008, 0, PI / 2); }
    else { put(Z.Geo.sphere(0.2, 12, 9), cloth, 0, -0.1, -0.02); put(Z.Geo.sphere(0.15, 10, 8), cloth, 0.05, 0.03, 0); put(Z.Geo.cylinder(0.035, 0.075, 0.15, 8), cloth, 0.02, 0.18, 0.05, 0.4); }
    PROPS.set(k, L); return L;
  };
  // on a shoulder, in the left hand, or over the back; the rifle goes on its sling meanwhile (people.js poses them)
  ER.load = (u, k) => {
    if ((u.load || null) === (k || null) || !u.bones) return; if (u.loadG) { if (u.loadG.parent) u.loadG.parent.remove(u.loadG); u.loadG = null; } u.load = k || null; if (!k) return; const B = Z.Zombies.B, g = new Z.S.Group(), d = u.dims;
    for (const [geo, m, mx] of prop(k)) { const o = new Z.S.Mesh(geo, m); o.matrix.copy(mx); o.matrix.decompose(o.position, o.quaternion, o.scale); o.castShadow = true; o.userData.shared = true; g.add(o); }
    if (k === 'wood') { g.position.set(-0.17, d.chestL * 1.02, 0.02); g.rotation.set(-0.08, 0.1, 0); u.bones[B.chest].add(g); } else if (k === 'water') { g.position.set(0, -0.085, 0.01); u.bones[B.lH].add(g); } else { g.position.set(-0.08, d.chestL * 0.55, -0.25); g.rotation.set(-0.2, 0, 0); u.bones[B.chest].add(g); } u.loadG = g; ER.did.loads++;
  };
  const LOAD = { wood: 'tote', water: 'pail', sack: 'sling' }; ER.POSES = new Set(Object.values(LOAD)); ER.poseOf = (u) => LOAD[u.load] || null;
  // what comes of the place they are leaving: carried to where things are kept (called by people.js as they pick the next one)
  ER.after = (u, was, to) => { if (!was || !to) return; const k = was.k === 'gather' ? 'wood' : was.k === 'water' ? 'water' : was.k === 'field' ? 'sack' : null; if (k && /store|bench|fire|site|garden|mend|room/.test(to.k)) ER.load(u, k); };

  // ---------------------------------------------------------------- getting about: a way found on foot, or straight across country when it is far
  const way = (u, E, x, z, y, spd, dt, near = 1.1) => {
    const d = hypot(x - u.pos.x, z - u.pos.z); if (d < near) { E.way = E.req = null; return 0; } if (E.best == null || hypot(E.bx - x, E.bz - z) > 4 || d < E.best - 1) { E.best = d; E.bx = x; E.bz = z; E.slow = 0; } else if ((E.slow += dt) > 14) { E.slow = 0; E.lost += 2; E.best = d; }
    if (E.way && !E.leg && hypot(E.gx - x, E.gz - z) > 2.5) E.way = null; if ((E.blind = (E.blind || 0) - dt) > 0) return Z.Roam.walk(u, x, z, spd, dt);
    if (!E.way) { // in stretches of some twenty-five metres, so they come out by the gate or the door first
      if (!E.req) { let gx = x, gz = z, gy = y; E.leg = d > 30; if (E.leg) { const a = atan2(x - u.pos.x, z - u.pos.z); let ok = false; for (const [o, r] of [[0, 25], [0.35, 24], [-0.35, 24], [0, 19], [0.8, 20], [-0.8, 20]]) { const px = u.pos.x + sin(a + o) * r, pz = u.pos.z + cos(a + o) * r, g = Z.Path.stand(px, pz, W().groundAt(px, pz, W().heightAt(px, pz) + 0.5)); if (g == null || (Z.Water && Z.Water.depthAt(px, pz) > 0.5)) continue; gx = px; gz = pz; gy = g; ok = true; break; } if (!ok) { E.blind = 4; return spd; } } E.gx = E.leg ? gx : x; E.gz = E.leg ? gz : z; E.req = Z.Path.request(u.pos, { x: gx, y: gy, z: gz }, 5200); }
      else if (E.req.state === 'done') { E.way = { pts: E.req.pts, i: 0 }; E.req = null; } else if (E.req.state === 'fail') { E.req = null; E.lost++; E.blind = 5; } if (!E.way) return 0.01; }
    if (Z.Routine.goTo(u, E.way, spd, dt)) E.way = null; else if (E.way && E.way.stuck > 1.6) { E.way = null; E.lost++; } return spd;
  };
  ER.way = way;
  const face = (u, o, dt) => { u.yaw += angDiff(u.yaw, atan2(o.pos.x - u.pos.x, o.pos.z - u.pos.z)) * min(1, dt * 5); };
  const near = (a, b) => hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z), say = (u, s) => { const G = Z.Game, P = G && G.P; if (P && G.msg && near(u, P) < 16) G.msg(`${u.name}: "${s}"`); };

  // ---------------------------------------------------------------- the errands. Each is a step; true when it is over
  const DO = {
    // somebody is hurt: they sit down, and get seen to
    tend: (u, E, dt) => {
      const o = E.o; if (!o.alive || o.recruited && o.order === 'follow') return true; if (E.s === 0) { const v = way(u, E, o.pos.x, o.pos.z, o.pos.y, 2.1, dt, 1.0); if (v) return v; E.s = 1; E.t = 0; say(u, 'Sit down. Let me look at that.'); }
      face(u, o, dt); u.poseName = 'kneel'; if (near(u, o) > 2.2) { E.s = 0; u.poseName = null; return 0.01; } E.t += dt; if ((E.beat = (E.beat || 0) - dt) < 0) { E.beat = 1.4 + random(); if (Z.Audio && near(u, Z.Game.P) < 20) Z.Audio.rustle(u.pos); }
      const k = E.med ? 0.5 : 0.3; if (o.hp < o.maxHp) o.hp = min(o.maxHp, o.hp + o.maxHp * k * dt / 12); if (E.t < 12) return 0; ER.did.tended++; if (Z.Trust && E.med) void 0; return true; },
    // the one being seen to, and the one a visitor talks with: they keep still and look at them
    wait: (u, E, dt) => { const o = E.o; if (!o.alive || !o.errand || o.errand.o !== u) return true; if (E.sit && o.errand.s > 0) { u.poseName = 'wound'; u.poseH = 0; } else if (o.errand.s > 0) { face(u, o, dt); u.poseName = o.errand.pose2 || null; } else if (near(u, o) < 14) face(u, o, dt); return 0; },
    // off to the next place with something to swap, and home again with something else
    trade: (u, E, dt) => {
      const S = E.from, T = E.to, o = E.o; if (E.s === 0) { if (!o.alive || T.gone) { E.s = 3; return 0.01; } if (E.lost > 6) return true; const v = way(u, E, o.pos.x, o.pos.z, o.pos.y, 1.55, dt, 1.5); if (near(u, o) < 16 && !E.called) { E.called = 1; E.hers = ER.start(o, 'wait', { o: u }); say(u, 'Trading! Only trading!'); } if (v) return v; E.s = 1; E.t = 0; E.pose2 = 'talk'; }
      if (E.s === 1) { face(u, o, dt); E.t += dt; u.poseName = E.t % 7 < 3.5 ? 'talk' : null; E.pose2 = E.t % 7 < 3.5 ? null : 'talk'; if (E.t < 11) return 0; E.s = 2; E.t = 0; }
      if (E.s === 2) { face(u, o, dt); E.t += dt; u.poseName = E.pose2 = 'hand'; if (E.t > 1.1 && !E.gave) { E.gave = 1; ER.load(u, null); if (Z.Audio && near(u, Z.Game.P) < 24) Z.Audio.rustle(u.pos); } if (E.t > 2.4 && !E.got) { E.got = 1; // each gives what they have more of
          const wood = S.wood - S.things > T.wood - T.things, n = min(3, max(1, Math.floor((wood ? S.wood : S.things) / 2))); if (wood) { S.wood = max(0, S.wood - n); T.wood = min(30, T.wood + n); T.things = max(0, T.things - n); S.things = min(20, S.things + n); } else { S.things = max(0, S.things - n); T.things = min(20, T.things + n); T.wood = max(0, T.wood - n); S.wood = min(30, S.wood + n); } ER.load(u, wood ? 'sack' : 'wood'); ER.did.trades++; u.nowT = 0; } if (E.t < 3.6) return 0; E.pose2 = null; E.o2 = o; E.o = null; E.s = 3; if (E.hers) ER.stop(o); }
      if (S.gone) return true; const v = way(u, E, S.x, S.z, S.y, 1.5, dt, 5); return E.lost > 10 ? true : v || true; },
    // after something to eat
    hunt: (u, E, dt) => {
      const a = E.a; if (E.s === 0) { if (!a.alive || a.infected) return true; E.t += dt; const d = near(u, a); if (E.t > 70 || d > 95) return true; if (d > 26 || !E.clear) { E.look = (E.look || 0) - dt; if (d < 40 && E.look <= 0) { E.look = 0.4; E.clear = d < 34 && !wall(u, a); if (E.clear) return 0; } return way(u, E, a.pos.x, a.pos.z, a.pos.y, d < 45 ? 1.7 : 2.3, dt, 6) || 0.01; }
        face(u, a, dt); u.ready = true; u.crouchT = 0.4; E.aim = (E.aim || 0) + dt; if (E.aim < 1.3) return 0; E.aim = 0.1; E.clear = !wall(u, a); if (!E.clear || u.reloadT > 0) return 0; shoot(u, a); E.shots = (E.shots || 0) + 1; if (E.shots > 7) return true; if (!a.alive) { E.s = 1; E.t = 0; } return 0; }
      if (E.s === 1) { const v = way(u, E, a.pos.x, a.pos.z, a.pos.y, 1.8, dt, 1.2); if (v && E.lost < 4) return v; E.s = 2; E.t = 0; } if (E.s === 2) { u.ready = false; face(u, a, dt); u.poseName = 'kneel'; E.t += dt; if (E.t < 8) return 0; a.skinned = true; ER.load(u, 'sack'); E.from.things = min(20, E.from.things + 2); ER.did.hunts++; E.s = 3; u.poseName = null; }
      const S = E.from; if (S.gone) return true; return E.lost > 8 ? true : way(u, E, S.x, S.z, S.y, 1.5, dt, 5) || true; },
    // somebody looks a place over from cover before the others come for it
    scout: (u, E, dt) => {
      const T = E.to; if (T.gone) return true; if (E.s === 0) { if (E.lost > 6) return true; const v = way(u, E, E.x, E.z, E.y, 1.9, dt, 1.5); if (v) return v; E.s = 1; E.t = 0; } if (E.s === 1) { u.crouchT = 0.5; u.yaw += angDiff(u.yaw, atan2(T.x - u.pos.x, T.z - u.pos.z)) * min(1, dt * 3); u.ready = E.t % 9 < 5; E.t += dt; if (E.t < 22) return 0; E.s = 2; ER.did.scouted++; if (Z.Eco) { T.seen = Z.Game.gameTime || 0; Z.Eco._peopleCd = min(Z.Eco._peopleCd || 0, 50); } }
      const S = E.from; return S.gone || E.lost > 8 ? true : way(u, E, S.x, S.z, S.y, 2.0, dt, 5) || true; },
    // at the bench until it is made: bandages when somebody needs them, then a proper tool, then rounds
    make: (u, E, dt) => {
      const S = E.from, q = E.at; if (E.s === 0) { const v = way(u, E, q.x, q.z, q.y, 1.4, dt, 0.5); if (v) return E.lost > 3 ? true : v; E.s = 1; E.t = 0; } u.yaw += angDiff(u.yaw, q.yaw) * min(1, dt * 5); E.t += dt; const H = Z.Deeds.hold; if (E.t < 14) { u.poseName = 'work'; H(u, E.what === 'band' ? null : 'hammer'); if ((E.beat = (E.beat || 0) - dt) < 0) { E.beat = E.what === 'band' ? 1.6 : 0.55 + random() * 0.4; if (Z.Audio && near(u, Z.Game.P) < 30) E.what === 'band' ? Z.Audio.rustle(u.pos) : Z.Audio.impact(u.pos, E.what === 'tool' ? 'metal' : 'wood'); } return 0; }
      if (!E.got) { E.got = 1; S.things = max(0, S.things - 2); S.made = (S.made || 0) + 1; ER.did.made++; if (E.what === 'band') S.band = (S.band || 0) + 2; else if (E.what === 'tool') { const o = E.o && E.o.alive ? E.o : u; o.tool = E.id; o.madeTool = true; } else for (const o of S.C ? S.C.units : [u]) o.mag = o.magSize; } if (E.what === 'tool') H(u, E.id); u.poseName = 'look'; return E.t < 17 ? 0 : true; },
  };
  const _e = new Z.M.Vector3(), _d = new Z.M.Vector3();
  const wall = (u, a) => { _e.set(u.pos.x, u.pos.y + 1.4, u.pos.z); _d.set(a.pos.x - _e.x, a.pos.y + a.def.h * 0.5 - _e.y, a.pos.z - _e.z); const l = _d.length() || 1; _d.divideScalar(l); return !!W().ray(_e, _d, l - 0.5); };
  const shoot = (u, a) => { u.recoil = 1; u.mag = max(0, u.mag - 1); _e.set(u.pos.x, u.pos.y + 1.4, u.pos.z); _d.set(a.pos.x - _e.x, a.pos.y + a.def.h * 0.5 - _e.y, a.pos.z - _e.z).normalize(); if (Z.Audio && Z.Audio.gunshot) Z.Audio.gunshot({ snd: { f: 340, tail: 0.25, punch: 0.85 } }, _e); if (Z.Eco && Z.Eco.emitHeat) Z.Eco.emitHeat(_e, 40, 0.9, 'gunshot', u.faction); if (random() < 0.62) Z.POIs.damageTarget({ kind: 'wildlife', target: a, point: a.pos.clone() }, 45 * (u.atk || 1), _d.clone(), null, u.faction, u); else if (Z.AI) Z.AI.know(a, 'hurt', true, 4); };

  ER.start = (u, k, o) => { if (!u.rt || u.errand) return null; Z.Routine.leavePlace(u); const E = (u.errand = Object.assign({ k, s: 0, t: 0, lost: 0 }, o)); u.hold = null; ER.on.add(u); return E; };
  ER.stop = (u) => { const E = u.errand; if (!E) return; u.errand = null; ER.on.delete(u); if (E.req) E.req.drop = true; u.poseName = null; u.ready = false; if (Z.Deeds && !u.chop) Z.Deeds.hold(u, null); if (E.k !== 'wait') { ER.load(u, null); const o = E.o; if (o && o.errand && o.errand.k === 'wait' && o.errand.o === u) ER.stop(o); } u.homeX = u.pos.x; u.homeZ = u.pos.z; if (u.rt) { u.rt.act = null; u.rt.at = false; u.rt.way = null; } };
  // one step of it. Returns how fast they walk
  ER.step = (u, dt) => { const E = u.errand; if (u.fix || (u.poseK > 0.35 && !ER.POSES.has(u.poseWas) && !(E.s > 0 || E.k === 'wait'))) { u.fix = null; u.poseName = null; return 0; } E.age = (E.age || 0) + dt; u.poseName = null; const v = E.age > 420 ? true : DO[E.k](u, E, dt); if (v === true) { ER.stop(u); return 0; } if (v > 0.05) u.poseName = ER.poseOf(u); u.homeX = u.pos.x; u.homeZ = u.pos.z; return v; };

  // ---------------------------------------------------------------- who has time for one, and what for
  const idle = (u) => u.alive && u.rt && !u.errand && !u.rescueTarget && !(u.trip) && !(u.rt.alert > 0) && !(u.rt.hideT > 0) && !u.nemesisId && !(u.recruited && u.order === 'follow') && !/sleep|watch|hide|hurt/.test(u.rt.act || '') && u.poseName !== 'sleep', awake = (u) => u.alive && u.rt && !u.errand && !(u.rt.alert > 0) && u.poseName !== 'sleep' && !(u.recruited && u.order === 'follow');
  const TOOLS = ['axe', 'sledge', 'crowbar'];
  ER.offer = (C, only) => { // one errand out of what there is to do, or null
    const free = C.units.filter(idle); if (!free.length || C.alarm > 0) return null; const f = free[0].faction, u = free[(random() * free.length) | 0], S = C.site && !C.site.gone ? C.site : null, h = Z.Routine.hour(), day = h > 7 && h < 18.5, want = (k) => !only || only === k;
    if (want('tend')) { const o = C.units.filter(q => awake(q) && q.hp < q.maxHp * 0.7).sort((a, b) => a.hp - b.hp)[0]; if (o) { const by = free.filter(q => q !== o).sort((a, b) => (b.job === 'medic') - (a.job === 'medic') || near(a, o) - near(b, o))[0]; if (by) { const med = S && S.band > 0; if (med) S.band--; const E = ER.start(by, 'tend', { o, med: med || by.job === 'medic' }); if (E) ER.start(o, 'wait', { o: by, sit: true }); return E; } } }
    if (!S) return null; if (want('make') && S.things >= 2 && (only || random() < 0.5)) { const at = C.places.find(q => q.k === 'bench' && !q.by) || C.places.find(q => q.k === 'store' && !q.by) || C.places.find(q => q.k === 'room' && !q.by); if (at) { const hurt = C.units.some(q => q.alive && q.hp < q.maxHp * 0.7), bare = C.units.find(q => q.alive && !q.madeTool); const what = hurt || !(S.band > 0) ? 'band' : bare ? 'tool' : 'rounds'; return ER.start(u, 'make', { from: S, at, what, o: bare, id: TOOLS[(random() * 3) | 0] }); } }
    if (!day) return null; if (want('hunt') && S.things < 12 && f !== 'militia' && (only || random() < 0.4)) { let a = null, bd = 80; for (const q of (Z.POIs && Z.POIs.wildlife) || []) { if (!q.alive || q.infected || !q.def.meat || !/prey|defend/.test(q.def.role)) continue; const d = near(u, q); if (d < bd) { bd = d; a = q; } } if (a) return ER.start(u, 'hunt', { a, from: S }); }
    const others = [...Z.Deeds.sites.values()].filter(T => T !== S && T.C && T.C.units.some(q => q.alive) && hypot(T.x - S.x, T.z - S.z) < 170 && hypot(T.x - S.x, T.z - S.z) > 14), hostile = (T) => { const o = T.C.units.find(q => q.alive); return Z.Eco ? Z.Eco.isHostile(f, o.faction) : f !== o.faction; };
    if (want('trade') && f !== 'raiders') for (const T of others) { if (hostile(T)) continue; const o = T.C.units.find(idle); if (!o) continue; const E = ER.start(u, 'trade', { from: S, to: T, o }); if (E) ER.load(u, S.wood - S.things > T.wood - T.things ? 'wood' : 'sack'); return E; }
    if (want('scout') && f === 'raiders') for (const T of others) { if (!hostile(T)) continue; for (let i = 0; i < 9; i++) { const a = atan2(S.x - T.x, S.z - T.z) + (i % 2 ? 1 : -1) * ((i + 1) >> 1) * 0.35, r = 27 + (i % 3) * 3, x = T.x + sin(a) * r, z = T.z + cos(a) * r, y = Z.Path.stand(x, z, W().groundAt(x, z, W().heightAt(x, z) + 0.5)); if (y != null) return ER.start(u, 'scout', { from: S, to: T, x, z, y }); } }
    return null;
  };
  let turn = 0; ER.update = (dt, P) => { for (const u of ER.on) if (!u.alive || !u.rt || u.trip || u.recruited && u.order === 'follow') ER.stop(u); if ((ER.next -= dt) > 0) return; ER.next = 3.5; const L = [...Z.Routine.camps.values()].filter(C => C.units.length && !C.light); if (!L.length) return; const C = L[turn++ % L.length]; if (!C.errT) C.errT = ER.now + random() * 40; ER.now += 0; if (ER.now < C.errT) return; if (C.units.filter(q => q.errand && q.errand.k !== 'wait').length >= max(1, Math.floor(C.units.length / 4))) return; C.errT = ER.now + (ER.offer(C) ? 45 + random() * 60 : 12); };
  ER.now = 0; { const up = ER.update; ER.update = (dt, P) => { ER.now += dt; up(dt, P); }; }
  ER.clear = () => { for (const u of [...ER.on]) ER.stop(u); ER.on.clear(); };
})();
