// Checks for overhaul round 4 (zombie animation, hit reactions and ragdolls, first-person feel, physics litter).
// Plays a run and checks: poses blend instead of snapping, the gait slides between shamble and run, hits make
// the struck part flinch and settle, ragdolls keep their shape for a moment and don't fold through themselves,
// each gun has a fixed spray pattern, the gun's recoil springs back, and litter falls, settles, gets kicked,
// blown about and nudged by bullets without ever touching the game's shared random numbers.
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };
const fin = (...a) => a.every(Number.isFinite);

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, L = Z.Litter, ZM = Z.Zombies, B = ZM.B;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { G.P.hp = Math.max(G.P.hp, 100); G.P.dead = false; if (G.state === 'menu') G.state = 'play'; };
  await H.frames(30, undefined, keep);
  const P = G.P;

  console.log('zombie animation:');
  const zb = ZM.spawn('walker', P.pos.x + 6, P.pos.z + 6);
  await H.frames(20, undefined, keep);
  ok(zb.poseMode === 0 && fin(zb.gait, zb.moveK), 'a walking zombie has a gait value and a smoothed speed');
  const rx0 = zb.bones[B.root].rotation.x;
  zb.knockdownT = 1.2;
  await H.frames(1, undefined, keep);
  const rx1 = zb.bones[B.root].rotation.x;
  ok(zb.poseMode === 1 && zb.blendT > 0 && rx1 > -1.4 && rx1 < rx0 + 0.01, `falling blends from the walking pose (root pitch ${rx0.toFixed(2)} to ${rx1.toFixed(2)}, not straight to -1.48)`);
  await H.frames(15, undefined, keep);
  ok(Math.abs(zb.bones[B.root].rotation.x + 1.48) < 0.02 || zb.knockdownT <= 0, 'and reaches the lying pose a moment later');
  zb.knockdownT = 0; zb.getupT = 0;
  await H.frames(30, undefined, keep);
  // gait: a runner speeding up blends from walk to run
  const rn = ZM.spawn('runner', P.pos.x - 8, P.pos.z + 8);
  rn.moveK = 0; rn.gait = 0;
  const gaits = [];
  for (let i = 0; i < 8; i++) { await H.frames(4, undefined, keep); gaits.push(rn.gait); }
  const rising = gaits.every((g, i) => i === 0 || g >= gaits[i - 1] - 0.05);
  ok(rising && gaits[0] < 0.6, `a runner's gait rises smoothly as it speeds up (${gaits.map(g => g.toFixed(2)).join(' ')})`);

  console.log('\nhit reactions:');
  zb.state = 'chase';
  const dir = new Z.M.Vector3(0, 0, 1);
  ZM.hitReact(zb, 'torso', null, dir, 1.2);
  await H.frames(4, undefined, keep);
  const bend = Math.abs(zb.fl[0]) + Math.abs(zb.fl[1]);
  ok(bend > 0.05 && fin(...zb.fl), `a torso shot bends the body (${bend.toFixed(2)} rad)`);
  ZM.hitReact(zb, 'arm', 'lFA', dir, 1);
  await H.frames(3, undefined, keep);
  ok(Math.abs(zb.fl[8]) + Math.abs(zb.fl[9]) > Math.abs(zb.fl[12]) + Math.abs(zb.fl[13]), 'an arm shot moves that arm, not the other one');
  await H.frames(90, undefined, keep);
  ok(zb.fl.every(v => Math.abs(v) < 0.02), 'and the flinch settles within a couple of seconds');
  // shots through the game's own path call it too
  const zh = { zb, region: 'head', part: 'head', point: zb.pos.clone().setY(zb.pos.y + 1.6) };
  zb.hp = 1e6; G.hitZombie(zh, 20, dir.clone(), null);
  await H.frames(2, undefined, keep);
  ok(Math.abs(zb.fl[4]) + Math.abs(zb.fl[5]) > 0.01, 'a real head hit snaps the head back');

  console.log('\nragdolls:');
  const rd = ZM.kill(zb, new Z.M.Vector3(0, 1, 4), zb.pos.clone().setY(zb.pos.y + 1));
  const h0 = rd.pts[2].p.distanceTo(rd.pts[11].p);
  // shape = every joint's place relative to the pelvis; with no muscle tone the body drifts ~0.21 m from its pose in
  // 6 frames, with it ~0.13 m. (Head to one foot alone depends on whether that foot was planted when the shot landed.)
  const pose0 = rd.pts.map(q => q.p.clone().sub(rd.pts[0].p));
  await H.frames(6, undefined, keep);
  const drift = Math.sqrt(rd.pts.reduce((s, q, i) => s + q.p.clone().sub(rd.pts[0].p).sub(pose0[i]).lengthSq(), 0) / rd.pts.length);
  ok(drift < 0.17, `the body keeps its shape for a moment after death (joints drift ${drift.toFixed(2)} m from the death pose; limp would be about 0.21 m)`);
  await H.frames(240, undefined, keep);
  // lying with the knees bent can bring a foot within about half the height of the head; folded in half is about a quarter
  const minHF = Math.min(rd.pts[2].p.distanceTo(rd.pts[11].p), rd.pts[2].p.distanceTo(rd.pts[14].p));
  ok(rd.pts.every(q => fin(q.p.x, q.p.y, q.p.z)) && minHF > h0 * 0.4, `it ends up lying, not folded in half (head to nearest foot ${minHF.toFixed(2)} m)`);
  ok(rd.cons.some(c => c[3]) && rd.pose && rd.pose.length === rd.pts.length, 'limits and the pose at death are kept');

  console.log('\nfirst-person feel:');
  const pats = ['ar', 'smg', 'lmg'].map(id => Array.from({ length: 30 }, (_, n) => Z.Guns.recoilPat({ id }, n)));
  ok(pats.every(p => p.every(v => v >= -0.5 && v <= 0.5)), 'spray patterns stay in range');
  ok(JSON.stringify(pats[0]) === JSON.stringify(Array.from({ length: 30 }, (_, n) => Z.Guns.recoilPat({ id: 'ar' }, n))), 'the same gun always has the same pattern');
  ok(JSON.stringify(pats[0]) !== JSON.stringify(pats[1]), 'different guns have different patterns');
  const avg = pats[0].reduce((a, v) => a + Math.abs(v), 0) / 30;
  ok(avg > 0.12 && avg < 0.38, `the sideways kick is about as big as before on average (${avg.toFixed(2)}; the old random kick averaged 0.25)`);
  ok(Math.abs(pats[0][0]) < 0.2 && Math.abs(pats[0][1]) < 0.2, 'the first shots climb nearly straight');
  const vm = G.vm;
  if (vm && vm.gun) {
    vm.kick = vm.kickV = 0;
    vm.fire(1, 0.3);
    let peak = 0, minAfter = 0;
    for (let i = 0; i < 60; i++) { vm.update(1 / 60, { lookDX: 0, lookDY: 0, bob: 0, bobPhase: 0, breathT: 0, landDip: 0, lean: 0 }); peak = Math.max(peak, vm.kick); if (peak > 0) minAfter = Math.min(minAfter, vm.kick); }
    ok(peak > 0.005 && Math.abs(vm.kick) < 0.002, `the gun punches back and settles (peak ${peak.toFixed(3)} m, after 1 s ${vm.kick.toFixed(4)} m)`);
    ok(minAfter < 0 && minAfter > -peak * 0.4, `with a small overshoot (${minAfter.toFixed(4)} m)`);
  } else ok(false, 'viewmodel reachable as G.vm');

  console.log('\nlitter:');
  const nk = [0, 1, 2].map(k => L.list.filter(b => b.kind === k).length);
  ok(L.list.length > 20, `streets get litter (${L.list.length} pieces: ${nk[0]} cans, ${nk[1]} bottles, ${nk[2]} boxes)`);
  const gap = (b) => b.p.y - W.groundAt(b.p.x, b.p.z, b.p.y + 0.3);
  ok(L.list.every(b => gap(b) > -0.01 && gap(b) < b.k.rad + 0.05), 'every piece starts resting on the ground');
  const box = L.list.find(b => b.kind === 2), can = L.list.find(b => b.kind === 0);
  for (const b of [box, can]) { b.p.y += 1.5; b.w.set(3, 1, 2); b.sleep = 0; }
  await H.frames(150, undefined, keep);
  ok(gap(box) > 0.1 && gap(box) < 0.19 && gap(can) > 0.025 && gap(can) < 0.07, `dropped pieces land and lie flat (box ${gap(box).toFixed(3)} m, can ${gap(can).toFixed(3)} m above ground)`);
  await H.frames(150, undefined, keep);
  ok(box.sleep && can.sleep, `and come to rest (box v²=${box.v.lengthSq().toFixed(4)} w²=${box.w.lengthSq().toFixed(3)} sleep=${box.sleep}; can v²=${can.v.lengthSq().toFixed(4)} w²=${can.w.lengthSq().toFixed(3)} sleep=${can.sleep})`);
  const p0 = box.p.clone();
  L.explode(box.p.clone().add(new Z.M.Vector3(1, -0.2, 0)), 4);
  await H.frames(10, undefined, keep);
  ok(box.p.distanceTo(p0) > 0.3, `a blast throws it (${box.p.distanceTo(p0).toFixed(2)} m)`);
  // a bullet through a can
  await H.frames(200, undefined, keep);
  const cp = can.p.clone();
  const from = cp.clone().add(new Z.M.Vector3(-3, 0.4, 0));
  Z.Physics.fire(from, cp.clone().sub(from).normalize(), { vel: 800, dmg: 40, pen: 1, range: 50, force: 16, falloff: 0 });
  await H.frames(6, undefined, keep);
  ok(!can.sleep || can.p.distanceTo(cp) > 0.02, 'a bullet knocks a can');
  // walking into a box kicks it
  await H.frames(240, undefined, keep);
  const k0 = box.p.clone();
  P.pos.set(box.p.x - 0.3, W.groundAt(box.p.x, box.p.z), box.p.z); P.vel.set(4, 0, 0);
  L.update(1 / 60, P);
  ok(box.v.x > 0.5, `walking into a box kicks it forward (${box.v.x.toFixed(2)} m/s)`);
  // never touch the game's random numbers
  let draws = 0; const mr = H.w.Math.random; H.w.Math.random = () => { draws++; return mr(); };
  for (let i = 0; i < 60; i++) { for (const b of L.list.slice(0, 20)) { b.sleep = 0; b.v.y += 1; } L.update(1 / 60, P); L.explode(box.p, 3); }
  H.w.Math.random = mr;
  ok(draws === 0, `litter uses no shared random numbers (${draws} draws)`);
  ok(box.p.distanceTo(k0) >= 0 && L.list.every(b => fin(b.p.x, b.p.y, b.p.z, b.q.w)), 'all pieces stay finite');
  W.setClutter(false);
  ok(!L.on, 'the Ground Detail setting hides litter too');
  W.setClutter(true);
  const before = L.list.length, c0 = [...W.chunks.values()].find(c => c.litterBodies && c.litterBodies.length);
  const nIn = c0.litterBodies.length; L.unloadChunk(c0);
  ok(L.list.length === before - nIn, 'unloading a chunk removes its litter');

  ok(H.errors.length === 0, 'no errors' + (H.errors.length ? ': ' + H.errors.slice(0, 3).join(' | ') : ''));
  console.log(fails ? `\n${fails} round 4 check(s) failed` : '\nall round 4 checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
