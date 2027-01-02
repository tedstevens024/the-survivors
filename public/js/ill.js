// What a fight does to you (the owner's rules, 2027-01-01). Infection (Survival): only about half of the infected, animals
// too, carry it, and it gets into your blood only after the same one has hit you more than three times. From then on each
// of its hits adds a little. It never climbs by itself, and every percent takes a percent of your greatest health until you
// are treated. At a hundred you have five minutes; then you die and get up again as one of them, and that game is over.
// Arms and legs: knocks add up and wear off; only a big fall or a run of heavy blows breaks a bone, you are told before it
// comes to that, and even without a splint it knits in the end.
(() => {
  'use strict';
  const Z = window.Z, G = Z.Game, P = G.P, { clamp } = Z, { min, max, round, hypot, sin, cos, atan2, random } = Math;
  const IL = (Z.Ill = { FREE: 3, MINUTES: 5, CARRY: 0.5, TREAT: { poultice: 12, antib: 50, serum: 100 } }); let hits = new WeakMap(), told = 0;
  const say = (s) => G.msg && G.msg(s), run = () => G.run || {}, has = (id) => !!(G.pack && G.pack.items.some(q => q.id === id));

  // ---------------------------------------------------------------- who carries it
  IL.carries = (o) => { if (!o) return false; if (o.carrier == null) o.carrier = random() < IL.CARRY; return o.carrier; };
  IL.count = (o) => hits.get(o) || 0;
  // a hit from someone's own hands, teeth or claws. bite: how much worse than a scratch (1)
  IL.touch = (o, dmg, bite = 1) => {
    if (!o || typeof o !== 'object' || !G.isSurvival()) return 0; const n = IL.count(o) + 1; hits.set(o, n); if (!IL.carries(o)) return 0;
    if (n === IL.FREE) say(P.infect > 0 ? 'It nearly has you again. Get away from that one.' : 'That one carries the infection. Another hit from it and it gets into your blood.'); if (n <= IL.FREE) return 0;
    const was = P.infect || 0, add = clamp(2.5 + dmg * 0.14, 3, 9) * bite * (G.mods && G.mods.infectMul != null ? G.mods.infectMul : 1); P.infect = min(100, was + add); IL.fit();
    if (!was) { G.banner && G.banner('You are infected', 'Every hit from a carrier takes more of your health', 3.5); say(IL.advice()); } else for (const m of [25, 50, 75, 90]) if (was < m && P.infect >= m) say(`The infection is at ${round(P.infect)}%. ${IL.advice()}`);
    if (P.infect >= 100 && was < 100) IL.last(); return add;
  };
  IL.advice = () => has('antib') || has('serum') ? 'Antibiotics will push it back: press X.' : has('poultice') ? 'A poultice slows it: press X. Antibiotics do more.' : 'Find antibiotics in medical crates, or make a poultice from 3 herbs and a cloth (Tab).';
  // what is left of your health: every percent of infection takes one, down to one
  IL.maxFor = (base) => max(1, round(base * (1 - (P.infect || 0) / 100)));
  IL.fit = () => { const b = P.baseHp || P.maxHp || 100; P.baseHp = b; P.maxHp = IL.maxFor(b); if (P.hp > P.maxHp) P.hp = P.maxHp; };
  IL.treat = (id) => { const n = IL.TREAT[id]; if (!n || !(P.infect > 0)) return false; const was = P.infect, before = P.maxHp; P.infect = was <= n ? 0 : was - n; if (P.infect < 100) P.turnT = null; IL.fit(); P.hp = min(P.maxHp, P.hp + max(0, P.maxHp - before) * 0.5); say(P.infect ? `The infection is down to ${round(P.infect)}%.` : 'The infection is gone.'); return true; };
  IL.last = () => { P.turnT = IL.MINUTES * 60; IL.fit(); told = 999; G.banner && G.banner('The infection has you', 'Five minutes to find antibiotics or a serum', 5); say(has('antib') || has('serum') ? 'You have what you need: press X now.' : 'Medical crates, the trader, a medic in a camp: somebody has antibiotics.'); if (Z.Audio && Z.Audio.heartbeat) Z.Audio.heartbeat(1); };

  // ---------------------------------------------------------------- arms and legs
  const bone = () => P.bone || (P.bone = { arm: 100, leg: 100 }); IL.bone = bone;
  const SAY = { arm: ['Your arm took a hard knock. A few more like that will break it.', 'Your arm is broken: shaky aim, slow reloads, weak swings.'], leg: ['Your leg took a hard knock. Ease off it, or it will break.', 'Your leg is broken: you can hardly walk.'] };
  const fix = () => has('splint') ? 'Press X to splint it.' : '2 sticks and a cloth make a splint (Tab).';
  IL.knock = (k, n) => {
    const b = bone(), was = b[k]; if (n <= 0 || P[k]) return; b[k] = max(0, was - n); b.t = 0;
    if (b[k] <= 0) { P[k] = true; b[k + 'T'] = 600; if (k === 'leg') P.limp = 0; say(SAY[k][1] + ' ' + fix()); if (Z.Audio && Z.Audio.crack) Z.Audio.crack(); } else if (was >= 50 && b[k] < 50) say(SAY[k][0]);
  };
  // a fall, by how fast you came down: from about seven metres a healthy leg can break, from eight it will
  IL.fall = (vy) => IL.knock('leg', max(0, (vy - 11.5) * 15));
  IL.set = (k) => { const b = bone(); P[k] = false; b[k] = max(b[k], 55); }; // splinted
  // a blow from anyone: heavy ones wear down the limb they land on
  IL.blow = (dmg, kind) => { if (dmg < 10) return; const low = kind === 'low'; if (low ? random() < 0.7 : random() < 0.4) IL.knock(low || random() < 0.25 ? 'leg' : 'arm', (dmg - 8) * (low ? 1.5 : 1.25)); };
  IL.cut = (dmg) => { if (random() > clamp(0.06 + dmg / 110, 0.08, 0.34)) return; const was = P.bleed || 0; P.bleed = min(3, was + 1); P.bleedT = 45; if (!was) say('You are bleeding. Bandage it with X, or keep still and it may stop.'); };

  // ---------------------------------------------------------------- each frame
  IL.update = (dt) => {
    const b = bone(), R = run(); b.t = (b.t || 0) + dt;
    if (b.t > 8) for (const k of ['arm', 'leg']) { if (!P[k]) b[k] = min(100, b[k] + dt * 0.55); else if ((b[k + 'T'] = (b[k + 'T'] == null ? 600 : b[k + 'T']) - dt) <= 0) { P[k] = false; b[k] = 45; say(k === 'arm' ? 'Your arm has knitted. Go easy on it.' : 'Your leg has knitted. Go easy on it.'); } }
    if (!P.leg && b.leg < 50) P.limp = max(P.limp || 0, 0.5);
    if (P.bleed === 1 && !P.sprinting && (P.bleedT = (P.bleedT == null ? 45 : P.bleedT) - dt) <= 0) { P.bleed = 0; say('The bleeding has stopped.'); }
    if (!(P.infect > 0)) return; if (P.infect > 100) P.infect = 100;
    if (P.infect >= 100) {
      if (P.turnT == null) P.turnT = IL.MINUTES * 60; P.turnT -= dt; const t = P.turnT; P.maxHp = 1; P.hp = min(P.hp, clamp(t / (IL.MINUTES * 60), 0.001, 1));
      for (const m of [180, 60, 30]) if (told > m && t <= m) { told = m; G.banner && G.banner(m >= 60 ? `${m / 60} minute${m > 60 ? 's' : ''} left` : `${m} seconds left`, 'Antibiotics or a serum, now', 3); }
      R.illT = (R.illT || 0) - dt; if (R.illT <= 0) { R.illT = 0.55 + clamp(t / 300, 0, 1) * 0.6; Z.Audio && Z.Audio.heartbeat && Z.Audio.heartbeat(0.5 + 0.5 * (1 - t / 300)); } if (t <= 0) return IL.turn();
    } else { R.coughT = (R.coughT == null ? 30 : R.coughT) - dt; if (R.coughT <= 0) { R.coughT = 50 - P.infect * 0.35 + random() * 20; if (P.infect > 20 && Z.Audio && Z.Audio.breath) Z.Audio.breath(0.5 + P.infect / 200); } }
  };
  IL.fresh = () => { hits = new WeakMap(); told = 999; P.infect = 0; P.turnT = null; P.bone = { arm: 100, leg: 100 }; P.leg = P.arm = false; P.limp = 0; P.bleed = 0; P.bleedT = null; P.baseHp = null; G.turning = null; G._cam = null; };
  IL.save = () => ({ bone: P.bone ? { arm: round(P.bone.arm), leg: round(P.bone.leg), armT: P.bone.armT, legT: P.bone.legT } : null, turnT: P.turnT == null ? null : round(P.turnT), baseHp: P.baseHp || null });
  IL.load = (d) => { d = d || {}; P.bone = Object.assign({ arm: 100, leg: 100 }, d.bone || {}); P.turnT = d.turnT == null ? null : max(20, d.turnT); told = P.turnT == null ? 999 : P.turnT; };

  // ---------------------------------------------------------------- the end: you die, lie still, and get up again
  const LIE = 6.2;
  IL.turn = () => {
    if (G.turning || P.dead) return; if (Z.Vehicles && Z.Vehicles.active) Z.Vehicles.exit(G); if (G.buildMode && G.toggleBuild) G.toggleBuild(false);
    P.hp = 0; P.dead = true; P.vel.set(0, 0, 0); P.turnT = null; const ZM = Z.Zombies, T = (G.turning = { t: 0, yaw: P.yaw, a: P.yaw + 2.6, said: 0, tint: 0 });
    for (const o of ZM.list) { o.alertLevel = 0; o.state = 'wander'; o.alertState = 'ROAMING'; o.memoryT = 0; }
    const z = ZM.spawn('walker', P.pos.x, P.pos.z, { body: G.body, wander: true, y: P.pos.y }); T.z = z; if (z) { z.pos.copy(P.pos); z.yaw = z.prevYaw = P.yaw + Math.PI; z.state = 'wander'; z.turned = true; z.c0 = z.mats.map(m => m.color ? m.color.clone() : null); z.hp = z.maxHp = 1e6; z.knockdownT = LIE; z.hitDir.set(sin(P.yaw), 0, cos(P.yaw)); }
    if (Z.Audio && Z.Audio.playerDown) Z.Audio.playerDown(); G.onTurn && G.onTurn(true);
  };
  const eye = new Z.M.Vector3(), dir = new Z.M.Vector3();
  IL.turnStep = (dt) => {
    const T = G.turning; if (!T) return; const z = T.z, was = T.t; T.t += dt; const at = (s) => was < s && T.t >= s, A = Z.Audio || {};
    if (z) {
      if (at(3.4)) A.heartbeat && A.heartbeat(0.6); if (at(1.2) || at(2.2)) A.heartbeat && A.heartbeat(1); T.tint = clamp((T.t - 2.6) / 4.4, 0, 1); z.mats.forEach((m, i) => { if (m.color && z.c0[i]) m.color.copy(z.c0[i]).lerp(GREY, T.tint * 0.55); });
      if (T.t > 4.2 && T.t < LIE) { const k = (T.t - 4.2) / 2; if (random() < dt * 9 * (0.4 + k)) { z.mesh.rotation.z += (random() - 0.5) * 0.1 * k; if (A.rustle) A.rustle(z.pos); if (A.groan && random() < 0.3) A.groan(z.pos, 'walker', T.t, 0.5); } } // it takes hold of you
      if (at(LIE + 1.7)) A.attackCry ? A.attackCry(z.pos, 'walker') : A.groan && A.groan(z.pos, 'walker', 1);
      if (T.t > LIE + 1.5) { const dx = (G._cam ? G._cam[0] : z.pos.x) - z.pos.x, dz = (G._cam ? G._cam[2] : z.pos.z) - z.pos.z, d = hypot(dx, dz); z.yaw += Z.angDiff(z.yaw, atan2(dx, dz)) * min(1, dt * 1.6); if (d > 1.25) { z.wanderDir = atan2(dx, dz); z.pos.x += dx / d * 0.5 * dt; z.pos.z += dz / d * 0.5 * dt; } }
    }
    const p = z ? z.pos : P.pos, up = clamp((T.t - LIE) / 1.3, 0, 1), r = 1.1 + 1.5 * clamp(T.t / 2.6, 0, 1) - up * 0.5, a = T.a + T.t * 0.07, h = 0.5 + 1.3 * clamp(T.t / 2.2, 0, 1); let d = r;
    eye.set(p.x, p.y + 0.6, p.z); dir.set(sin(a) * r, h - 0.6, cos(a) * r); const l = dir.length(); dir.divideScalar(l); const hit = Z.World.ray && Z.World.ray(eye, dir, l + 0.3); d = hit ? max(0.5, min(l, hit.t - 0.25)) : l;
    G._cam = [eye.x + dir.x * d, eye.y + dir.y * d, eye.z + dir.z * d, p.x, p.y + 0.25 + up * 1.15, p.z]; T.fade = clamp((T.t - 11.4) / 1.4, 0, 1); G.onTurn && G.onTurn(true, T);
    if (T.t > 13) { G.onTurn && G.onTurn(false); G.turned = { day: run().day || 1, kills: run().kills || 0, time: run().t || 0 }; G.state = 'menu'; G.onMenu && G.onMenu('turned'); }
  };
  const GREY = new Z.M.Color(0.50, 0.58, 0.42);

  // ---------------------------------------------------------------- it does the same to others: half of those the dead bring down get up again, as themselves
  IL.rising = []; IL.bitten = (u, rd) => { if (!rd || !u.mesh || !Z.Game.isSurvival || !Z.Game.isSurvival() || IL.rising.length > 5) return false; IL.rising.push({ rig: u.kind || (u.faction === 'militia' ? 'militia' : u.faction === 'survivors' ? 'ally' : 'raider'), look: u.z ? u.z.look : 0, rd, t: 13 + random() * 16, yaw: u.yaw }); return true; };
  IL.riseStep = (dt) => {
    const ZM = Z.Zombies; for (let i = IL.rising.length - 1; i >= 0; i--) {
      const r = IL.rising[i], rd = r.rd; if (!ZM.corpses.includes(rd) || rd.fade) { IL.rising.splice(i, 1); continue; } r.t -= dt; const p = rd.pts[0].p;
      if (r.t < 3.2 && r.t > 0 && random() < dt * 5) { rd.sleep = 0; for (const q of rd.pts) if (random() < 0.3) { q.o.x += (random() - 0.5) * 0.02; q.o.y -= random() * 0.012; q.o.z += (random() - 0.5) * 0.02; } if (random() < 0.3 && Z.Audio && Z.Audio.groan) Z.Audio.groan(p, 'walker', i, 0.5); } // it takes hold of them
      if (r.t > 0) continue; IL.rising.splice(i, 1); const y = Z.World.groundAt(p.x, p.z, p.y + 0.4), z = ZM.spawn('walker', p.x, p.z, { body: ZM.instance(r.rig, r.look), wander: true, y }); if (!z) continue; rd.t = 41; rd.fade = 1.1;
      z.pos.set(p.x, y, p.z); z.yaw = z.prevYaw = r.yaw; z.state = 'wander'; z.turned = true; z.wasPerson = true; z.knockdownT = 1.1; z.hitDir.set(-sin(r.yaw), 0, -cos(r.yaw)); for (const m of z.mats) if (m.color) m.color.lerp(GREY, 0.5); IL.rose = (IL.rose || 0) + 1;
    }
  };
})();
