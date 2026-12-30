// Checks for round 12, steps 2 to 5 (animation): a planted foot keeps its place in the world and stands on the
// ground; hits are added on top of the walk (twist, a dropped arm, a shove) for zombies and people; a knocked down
// zombie falls loosely and gets up from however it lies, without a joint jumping or a hand going into the ground;
// dead bodies are where the renderer thinks they are; the off hand holds the magazine through a reload, and
// aiming starts and stops smoothly.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, P = G.P, ZM = Z.Zombies, B = ZM.B, W = Z.World, V = Z.M.Vector3;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.god = true; G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { P.hp = Math.max(P.hp, 100); P.dead = false; if (G.state === 'menu') G.state = 'play'; };
  await H.frames(20, undefined, keep);
  // the walks and falls are measured on dry, fairly level ground: where the lab stands moves with the random numbers, and on a river bank half of this would be swimming
  { let best = null; for (let x = -60; x <= 60; x += 6) for (let z = -60; z <= 60; z += 6) { let bad = 0, lo = 1e9, hi = -1e9; for (let k = 0; k <= 16; k += 2) for (const o of [0, 3]) { const X = x + k + o, Z2 = z + k - o, h = W.heightAt(X, Z2); lo = Math.min(lo, h); hi = Math.max(hi, h); if (W.riverInfo(X, Z2).inWater || W.groundAt(X, Z2) - h > 0.3) bad++; } const c = bad * 10 + hi - lo + Math.hypot(x, z) * 0.002; if (!best || c < best[0]) best = [c, x, z]; } P.pos.set(best[1], W.groundAt(best[1], best[2]), best[2]); P.vel.set(0, 0, 0); await H.frames(20, undefined, keep); console.log('on level ground at', best.slice(1).join(', '), 'worst', best[0].toFixed(2)); }
  const v = new V(), q = (a, p) => { a = a.slice().sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, (a.length * p) | 0)] : NaN; };
  let only = null;
  const alone = () => { keep(); for (const z of ZM.list.slice()) if (z !== only) ZM.remove(z, ZM.list.indexOf(z)); };
  const spawn = (type, d = 14) => { const zb = ZM.spawn(type, P.pos.x + d, P.pos.z + d); zb.hp = zb.maxHp = 1e6; zb.state = 'chase'; zb.alertLevel = 2; zb.memoryT = 30; only = zb; return zb; };

  console.log('planted feet:');
  // the ankle's real place in the world, from the skeleton, on frames when the foot is flat on the ground
  const feet = async (name, o, mesh, each, n = 170) => {
    const last = [null, null], slide = [], sink = [];
    await H.frames(n, undefined, (i) => {
      each(i); if (i < 40) return; mesh.updateMatrixWorld(true);
      [B.lF, B.rF].forEach((bi, k) => {
        o.bones[bi].getWorldPosition(v); const f = o.ft.f[k], flat = !f.up && Math.abs(f.pitch) < 0.03;
        if (last[k] && last[k].flat && flat) slide.push(Math.hypot(v.x - last[k].x, v.z - last[k].z) * 60);
        sink.push(v.y - W.groundAt(v.x, v.z, o.pos.y + 0.1)); last[k] = { x: v.x, z: v.z, flat };
      });
    });
    ok(slide.length > 25 && q(slide, 0.5) < 0.08, `${name}: a flat foot moves ${(q(slide, 0.5) * 100).toFixed(1)} cm a second while the body does ${o.gSpd.toFixed(1)} m/s (${slide.length} frames)`);
    ok(q(sink, 0.02) > 0.03, `${name}: the ankles stay above the ground (lowest ${(q(sink, 0.02) * 100).toFixed(1)} cm)`);
  };
  for (const type of ['walker', 'runner', 'brute']) {
    const zb = spawn(type);
    await feet(type, zb, zb.mesh, () => { alone(); zb.memoryT = 30; zb.stumbleT = 0; if (Math.hypot(zb.pos.x - P.pos.x, zb.pos.z - P.pos.z) < 4) { zb.pos.x = P.pos.x + 14; zb.pos.z = P.pos.z + 14; } });
  }
  only = null; alone();
  const u = Z.NPCs.spawnUnit('survivors', P.pos.x + 14, P.pos.z + 14, { recruited: true }); u.order = 'follow';
  await feet('a person', u, u.mesh, () => { alone(); if (Math.hypot(u.pos.x - P.pos.x, u.pos.z - P.pos.z) < 5) { u.pos.x = P.pos.x + 14; u.pos.z = P.pos.z + 14; } });

  console.log('\nhits on top of the walk:');
  const hz = spawn('walker', 10); hz.spec.missingL = hz.spec.missingR = null; hz.spec.armsUp = 1;
  await H.frames(50, undefined, alone);
  const fwd = new V(Math.sin(hz.yaw), 0, Math.cos(hz.yaw)), back = fwd.clone().multiplyScalar(-1);
  const at = (side, h) => new V(hz.pos.x + Math.cos(hz.yaw) * side, hz.pos.y + h, hz.pos.z - Math.sin(hz.yaw) * side);
  const ph0 = hz.phase; let tw = 0;
  ZM.hitReact(hz, 'torso', null, back, 1, at(0.2, 1.3));
  await H.frames(8, undefined, () => { alone(); tw = Math.abs(hz.fl[24]) > Math.abs(tw) ? hz.fl[24] : tw; });
  ok(Math.abs(tw) > 0.08, `a shot to one side of the chest twists the body (${tw.toFixed(2)} rad)`);
  ok(hz.phase > ph0 && hz.poseMode === 0, 'and it keeps walking while it does');
  await H.frames(60, undefined, alone);
  let tw2 = 0; ZM.hitReact(hz, 'torso', null, new V(-Math.sin(hz.yaw), 0, -Math.cos(hz.yaw)), 1, at(-0.2, 1.3));
  await H.frames(8, undefined, () => { alone(); tw2 = Math.abs(hz.fl[24]) > Math.abs(tw2) ? hz.fl[24] : tw2; });
  ok(tw * tw2 < 0, 'the other side twists it the other way');
  await H.frames(90, undefined, alone);
  const a0 = hz.bones[B.lUA].rotation.x, b0 = hz.bones[B.rUA].rotation.x;
  for (let i = 0; i < 3; i++) ZM.hitReact(hz, 'arm', 'lUA', new V(-Math.sin(hz.yaw), 0, -Math.cos(hz.yaw)), 1);
  await H.frames(25, undefined, alone);
  const a1 = hz.bones[B.lUA].rotation.x, b1 = hz.bones[B.rUA].rotation.x;
  ok(a1 - a0 > 0.35 && a1 - a0 > (b1 - b0) + 0.2, `a shot arm drops (it swings down ${(a1 - a0).toFixed(2)} rad, the other ${(b1 - b0).toFixed(2)})`);
  Z.NPCs.damageUnit(u, 4, new V(0, 0, 1), { G: null, srcFaction: 'raiders', point: u.pos.clone().setY(u.pos.y + 1.3) });
  await H.frames(4, undefined, alone);
  ok(u.fl && Math.abs(u.fl[0]) + Math.abs(u.fl[1]) > 0.02, 'people flinch too');

  Z.NPCs.clear(); // nobody to shoot at the ones getting up
  console.log('\nfalling and getting up:');
  const names = Object.keys(B);
  let fronts = 0, backs = 0;
  for (const [type, ang] of [['walker', 0], ['walker', Math.PI], ['runner', 2.2], ['brute', 3]]) {
    const zb = spawn(type, 9); zb.spec.missingL = zb.spec.missingR = null; await H.frames(40, undefined, alone);
    const pt = zb.pos.clone(); pt.y += 1.2;
    const down = ZM.knockdown(zb, new V(Math.sin(zb.yaw + ang), 0, Math.cos(zb.yaw + ang)), 1.2, pt), loose = !!zb.rag;
    let last = null, jump = 0, where = '', low = 9, lowN = '', saw = '';
    await H.frames(185, undefined, () => {
      alone(); zb.mesh.updateMatrixWorld(true);
      const st = zb.rag ? 'loose' : zb.getupT > 0 ? 'up' : 'walk'; if (!saw.endsWith(st)) saw += ' ' + st;
      if (st === 'up' && zb.getupT > 1.2) { if (zb.upFront) fronts++; else backs++; }
      const cur = names.map(n => { zb.bones[B[n]].getWorldPosition(v); return [v.x, v.y, v.z]; });
      if (last) cur.forEach((c, i) => { const d = Math.hypot(c[0] - last[i][0], c[1] - last[i][1], c[2] - last[i][2]); if (d > jump) { jump = d; where = names[i] + ' ' + st; } });
      if (st !== 'walk') cur.forEach((c, i) => { const h = c[1] - W.groundAt(c[0], c[2], c[1] + 0.3); if (h < low) { low = h; lowN = names[i] + ' ' + st; } });
      last = cur;
    });
    ok(down && loose && saw === ' loose up walk', `a ${type} goes down loosely, gets up and walks on (${saw.trim()})`);
    ok(jump < 0.32, `no joint jumps (most in a frame ${jump.toFixed(2)} m, ${where})`);
    ok(low > -0.08, `nothing goes into the ground (lowest ${(low * 100).toFixed(0)} cm, ${lowN})`);
  }
  ok(fronts > 0 && backs > 0, 'some got up from their front and some from their back');
  const kz = spawn('walker', 9); await H.frames(20, undefined, alone);
  const rd = ZM.kill(kz, new V(1, 1, 2), kz.pos.clone()); only = null; await H.frames(90, undefined, alone);
  ok(rd.mesh.position.distanceTo(rd.pts[0].p) < 0.05, `a dead body's mesh is where the body lies, so it is drawn whenever you look at it (${rd.mesh.position.distanceTo(rd.pts[0].p).toFixed(2)} m off)`);

  console.log('\nfirst person:');
  const vm = G.vm, st = { ads: false, lookDX: 0, lookDY: 0, bob: 0, bobPhase: 0, breathT: 0, landDip: 0, lean: 0 };
  const step = (n, f) => { for (let i = 0; i < n; i++) { vm.update(1 / 60, st); f && f(i); } };
  for (const cls of ['ar', 'pistol']) {
    const w = Z.Guns.make(Z.Guns.byClass[cls][0].id, 0); w.mag = 0; vm.setGun(w); step(60);
    const T = w.def.ads, xs = [0]; st.ads = true; step(60, () => xs.push(vm.ads));
    const dv = xs.slice(1).map((x, i) => x - xs[i]), t95 = xs.findIndex(x => x > 0.95) / 60, big = Math.max(...dv);
    ok(t95 > T * 0.7 && t95 < T * 1.35 + 0.02 && xs[60] === 1, `${cls}: aiming takes about its own time (${t95.toFixed(2)} s for ${T} s)`);
    ok(dv[0] < big * 0.85 && dv.every(d => d >= -1e-6), `${cls}: it starts gently and never swings back (first frame ${(dv[0] / big * 100).toFixed(0)}% of its top speed)`);
    st.ads = false; step(60);
    vm.startReload(2.2); const gap = [], hand = []; let prev = null, held = 0;
    step(150, () => {
      const g = vm.gun, m = g.moving.mag; const mp = g.holds.mag.at.clone().add(m.position);
      if (m.visible && m.position.length() > 0.02) { gap.push(vm.lh.distanceTo(mp)); held++; }
      if (prev) hand.push(vm.armL.position.distanceTo(prev)); prev = vm.armL.position.clone();
    });
    ok(held > 25 && Math.max(...gap) < 0.01, `${cls}: the magazine stays in the hand while it is out of the gun (${held} frames, at most ${(Math.max(...gap) * 1000).toFixed(0)} mm apart)`);
    ok(Math.max(...hand) < 0.075, `${cls}: the off hand never jumps (most in a frame ${(Math.max(...hand) * 100).toFixed(1)} cm)`);
    ok(vm.lh.distanceTo(vm.gun.holds.L.at) < 0.01 && vm.gun.moving.mag.position.length() === 0, `${cls}: and ends back on the gun, the magazine home`);
  }
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round12b (${fails})` : 'PASS round12b');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round12b (crash)'); process.exit(1); });
