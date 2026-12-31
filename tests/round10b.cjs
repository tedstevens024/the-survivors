// Checks for round 10b, phase 1: animals run on the shared brain (ai/ai_core.js + ai/ai_profiles.js).
// Thinking is staggered and slows with distance; prey flee threats and the herd bolts together; a hurt animal
// remembers who hurt it and a boar turns on them; wolves hunt in packs that share a target and only two bite you
// at once (the rest circle); a wolf creeps up on you from behind; a badly hurt wolf backs off; what animals learn
// is kept in the save; F6 lists what each one is thinking.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, P = G.P, ZM = Z.Zombies, PO = Z.POIs, AI = Z.AI;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.god = true; G.inGrace = () => false; G.onMenu = () => {}; G.onBoonReady = () => {};
  const noZ = () => { for (let i = ZM.list.length - 1; i >= 0; i--) ZM.remove(ZM.list[i], i); };
  // people from the places near the test spot are kept out too (newer worlds build more there)
  const noN = () => { if (Z.NPCs) for (const u of Z.NPCs.units) if (u.alive && !u.testKeep) { u.alive = false; u.hp = 0; } };
  const clear = () => { noZ(); noN(); for (const a of PO.wildlife) a.alive = false; AI.director.reset(); };
  const dry = (x, z) => !(Z.Water && Z.Water.deeper(x, z, 0.02));
  // a dry, open spot to test in
  let O = null;
  for (let r = 0; r < 400 && !O; r += 12) for (let k = 0; k < 8 && !O; k++) { const x = P.pos.x + Math.cos(k) * r, z = P.pos.z + Math.sin(k) * r; if (dry(x, z) && dry(x + 30, z) && dry(x - 30, z) && dry(x, z + 30) && dry(x, z - 30)) O = { x, z }; }
  const put = (x, z) => { P.pos.set(x, W.groundAt ? W.groundAt(x, z, 99) : W.heightAt(x, z), z); P.vel && P.vel.set(0, 0, 0); };
  const keep = () => { P.hp = Math.max(P.hp, 100); P.dead = false; if (G.state === 'menu') G.state = 'play'; G.noise = 0; noZ(); };
  ok(!!O, 'found open dry ground to test on');
  ok(Object.entries(PO.WILD_DEFS).every(([k, d]) => AI.profiles[k] || (/^(prey|predator|defend|flyer|infected|fish|bird)$/.test(d.role) && AI.profiles.deer && AI.profiles.boar && AI.profiles.wolf && AI.profiles.infected_wolf)), 'every kind of animal has a profile');

  // ---------------------------------------------------------------- thinking rate
  console.log('\nthinking:');
  clear(); put(O.x + 200, O.z);
  await H.frames(2);
  const nearD = [], farD = [];
  for (let i = 0; i < 6; i++) nearD.push(PO.spawnWildlife('deer', O.x + 200 + 12 + i, O.z + 10));
  for (let i = 0; i < 6; i++) farD.push(PO.spawnWildlife('deer', O.x + 200 + 85, O.z + i * 2));
  const t0 = AI.stats.thinks;
  let nT = 0, fT = 0; const cnt = new Map();
  const wrap = AI.due; AI.due = (o, d, dt) => { const r = wrap(o, d, dt); if (r) cnt.set(o, (cnt.get(o) || 0) + 1); return r; };
  await H.frames(120, undefined, () => { keep(); put(O.x + 200, O.z); for (const a of [...nearD, ...farD]) { a.pos.x = a.homeX; a.pos.z = a.homeZ; } });
  AI.due = wrap;
  for (const a of nearD) nT += cnt.get(a) || 0; for (const a of farD) fT += cnt.get(a) || 0;
  ok(nT / 6 > 10 && nT / 6 < 22, `animals close by think about 8 times a second (${(nT / 12).toFixed(1)} a second each)`);
  ok(fT / 6 >= 1 && fT / 6 <= 4, `far away, about once a second (${(fT / 12).toFixed(1)})`);
  ok(AI.stats.thinks > t0, 'and only then, not every frame');

  // ---------------------------------------------------------------- prey
  console.log('\nprey:');
  clear(); put(O.x + 22, O.z + 40); await H.frames(2);
  const d1 = PO.spawnWildlife('deer', O.x, O.z), d2 = PO.spawnWildlife('deer', O.x + 14, O.z);
  const only = (...keepers) => { for (const a of PO.wildlife) if (!keepers.includes(a)) a.alive = false; }; // the world's own spawns stay out of it
  await H.frames(70, undefined, () => { keep(); noN(); only(d1, d2); put(O.x + 22, O.z + 40); });
  ok(d1.goal === 'graze' && d2.goal === 'graze', `with nothing around, deer graze (${d1.goal}, ${d2.goal})`);
  const zb = ZM.spawn('walker', O.x - 6, O.z, {}); zb.hp = zb.maxHp = 1e6; zb.speed = 0;
  let fled1 = false, fled2 = false, d2Danger = 0;
  await H.frames(120, undefined, () => { P.hp = 100; P.dead = false; G.noise = 0; only(d1, d2); put(O.x + 22, O.z + 40); zb.pos.set(O.x - 6, zb.pos.y, O.z); if (d1.goal === 'flee') fled1 = true; if (d2.goal === 'flee') fled2 = true; });
  ok(fled1, 'a deer a few metres from a zombie bolts');
  ok(fled2, 'and the deer grazing 14 m off bolts with it (the herd alarm)');
  ok(Math.hypot(d1.pos.x - zb.pos.x, d1.pos.z - zb.pos.z) > 10, `running away from it (${Math.hypot(d1.pos.x - zb.pos.x, d1.pos.z - zb.pos.z).toFixed(1)} m off)`);
  ZM.remove(zb, ZM.list.indexOf(zb));

  clear(); put(O.x, O.z); await H.frames(2);
  const boar = PO.spawnWildlife('boar', O.x + 6, O.z);
  PO.damageTarget({ kind: 'wildlife', target: boar, point: boar.pos.clone() }, 20, new Z.M.Vector3(1, 0, 0), null, 'player');
  ok(AI.fact(boar, 'hurtBy') === P, 'a shot animal remembers who shot it');
  let charged = false, bit = false; const hp0 = P.hp; let hurtSeen = false;
  const oh = G.hurtPlayer; G.hurtPlayer = (...a) => { hurtSeen = true; return oh && oh.apply(G, a); };
  await H.frames(150, undefined, () => { G.noise = 0; noZ(); P.dead = false; put(O.x, O.z); if (boar.goal === 'charge') charged = true; });
  G.hurtPlayer = oh;
  bit = hurtSeen || P.hp < hp0;
  ok(charged, `a hurt boar close by turns on you (${boar.goal})`);
  ok(bit, 'and hits you');

  // ---------------------------------------------------------------- predators
  console.log('\npredators:');
  clear(); put(O.x, O.z); P.yaw = 0; await H.frames(2);
  const pack = 'packT';
  const wolves = [0, 1, 2].map(i => { const w = PO.spawnWildlife('wolf', O.x + (i - 1) * 2, O.z - 9); w.pack = pack; return w; });
  let maxBiting = 0, circled = false, shared = true;
  await H.frames(240, undefined, () => {
    keep(); put(O.x, O.z);
    const hunting = wolves.filter(w => w.goal === 'hunt');
    maxBiting = Math.max(maxBiting, AI.director.holders(P));
    for (const w of hunting) if (w.tgt && w.tgt !== P) shared = false;
    if (hunting.length === 3 && wolves.some(w => Math.hypot(w.pos.x - P.pos.x, w.pos.z - P.pos.z) > 3.5)) circled = true;
  });
  ok(wolves.every(w => w.goal === 'hunt' || w.goal === 'stalk'), `a pack of wolves goes after you (${wolves.map(w => w.goal).join(', ')})`);
  ok(shared, 'all of them on the same target');
  ok(maxBiting <= 2 && maxBiting >= 1, `at most two attack at once (${maxBiting})`);
  ok(circled, 'the third waits its turn a few metres off');

  clear(); put(O.x, O.z); P.yaw = 0; await H.frames(2);
  // the player looks along -z (forward = (-sin yaw, -cos yaw)); a wolf 26 m behind (+z) creeps, one in front rushes
  const wb = PO.spawnWildlife('wolf', O.x, O.z + 26), wf = PO.spawnWildlife('wolf', O.x + 30, O.z - 26);
  let sawStalk = false, frontStalk = false, slow = 99;
  await H.frames(40, undefined, () => { keep(); put(O.x, O.z); P.yaw = 0; if (wb.goal === 'stalk') { sawStalk = true; slow = Math.min(slow, Math.hypot(wb.pos.x - P.pos.x, wb.pos.z - P.pos.z)); } if (wf.goal === 'stalk') frontStalk = true; });
  ok(sawStalk, `a wolf behind you creeps up instead of charging (${wb.goal})`);
  ok(!frontStalk, `one you are facing doesn't bother sneaking (${wf.goal})`);

  clear(); put(O.x, O.z); await H.frames(2);
  const wr = PO.spawnWildlife('wolf', O.x + 6, O.z); wr.hp = wr.maxHp * 0.12;
  let backed = false;
  await H.frames(60, undefined, () => { keep(); put(O.x, O.z); if (wr.goal === 'retreat') backed = true; });
  ok(backed, `a badly hurt wolf backs off (${wr.goal})`);
  ok(Math.hypot(wr.pos.x - P.pos.x, wr.pos.z - P.pos.z) > 8, `away from you (${Math.hypot(wr.pos.x - P.pos.x, wr.pos.z - P.pos.z).toFixed(1)} m)`);

  // ---------------------------------------------------------------- people (phase 2)
  console.log('\npeople:');
  const NP = Z.NPCs;
  const pinZ = (list) => { for (const [z, x, zz] of list) { z.pos.x = x; z.pos.z = zz; z.hp = z.maxHp = 1e6; } };
  const rid = (u) => { u.alive = false; u.hp = 0; };
  clear(); put(O.x + 40, O.z + 40); await H.frames(2);
  const zs = [ZM.spawn('walker', O.x - 15, O.z, {})];
  const zl = zs.map(z => [z, z.pos.x, z.pos.z]);
  const r1 = NP.spawnUnit('raiders', O.x, O.z, {});
  let fought = false;
  await H.frames(90, undefined, () => { P.dead = false; G.noise = 0; only(); pinZ(zl); r1.hp = r1.maxHp; if (r1.goal === 'fight') fought = true; });
  ok(fought, `a healthy raider fights a zombie 15 m off (${r1.goal})`);
  // hurt but still able: takes cover further back
  r1.hp = r1.maxHp * 0.5; AI.know(r1, 'hurt', true, 8);
  let covered = false;
  await H.frames(90, undefined, () => { P.dead = false; G.noise = 0; only(); pinZ(zl); r1.hp = r1.maxHp * 0.5; AI.know(r1, 'hurt', true, 8); if (r1.goal === 'cover') covered = true; });
  ok(covered, `hurt, it falls back to cover (${r1.goal})`);
  ok(r1.crouchT > 0, 'crouched');
  rid(r1); for (const z of zs) ZM.remove(z, ZM.list.indexOf(z));
  await H.frames(2);
  // badly hurt and outnumbered: breaks and runs
  const zs2 = [0, 1, 2, 3].map(i => ZM.spawn('walker', O.x - 12, O.z - 3 + i * 2, {}));
  const zl2 = zs2.map(z => [z, z.pos.x, z.pos.z]);
  const r2 = NP.spawnUnit('raiders', O.x, O.z, {});
  let ran = false, shotWhileRunning = false; const x0 = r2.pos.x;
  await H.frames(150, undefined, () => {
    P.dead = false; G.noise = 0; only(); pinZ(zl2); r2.hp = r2.maxHp * 0.12;
    if (r2.goal === 'flee') { ran = true; if (r2.recoil > 0.95) shotWhileRunning = true; }
  });
  ok(ran, `badly hurt and outnumbered four to one, it runs (${r2.goal})`);
  ok(r2.pos.x > x0 + 4, `away from them (${(r2.pos.x - x0).toFixed(1)} m)`);
  ok(!shotWhileRunning, 'without stopping to shoot');
  rid(r2);
  const cp = NP.spawnUnit('survivors', O.x, O.z, { recruited: true }); cp.order = 'follow';
  let cpFled = false;
  await H.frames(120, undefined, () => { P.dead = false; G.noise = 0; only(); pinZ(zl2); cp.hp = cp.maxHp * 0.1; if (cp.goal === 'flee') cpFled = true; });
  ok(!cpFled, `a companion never runs off and leaves you (${cp.goal})`);
  rid(cp); for (const z of zs2) ZM.remove(z, ZM.list.indexOf(z));
  // on a busy machine the fights above can end before a raider lands a clear shot; give one a little longer
  const learned = () => Object.keys(AI.learn.tables).some(k => k === 'raiders' || k === 'companion');
  if (!learned()) {
    const zs3 = [ZM.spawn('walker', O.x - 12, O.z, {})], zl3 = zs3.map(z => [z, z.pos.x, z.pos.z]);
    const r3 = NP.spawnUnit('raiders', O.x, O.z, {});
    for (let k = 0; k < 6 && !learned(); k++) await H.frames(60, undefined, () => { P.dead = false; G.noise = 0; only(); pinZ(zl3); r3.hp = r3.maxHp; });
    rid(r3); for (const z of zs3) ZM.remove(z, ZM.list.indexOf(z));
  }
  ok(learned(), 'people learn from their fights too');

  // ---------------------------------------------------------------- zombies (phase 3)
  console.log('\nzombies:');
  clear(); put(O.x, O.z); await H.frames(2);
  const zw = ZM.spawn('walker', O.x + 4, O.z, {}); zw.hp = zw.maxHp = 1e6;
  await H.frames(300, undefined, () => { P.hp = 100; P.dead = false; G.noise = 0; only(); put(O.x, O.z); zw.pos.x = O.x + 0.9; zw.pos.z = O.z; for (const z of ZM.list) if (z !== zw) z.alive = false; }); // held at arm's length
  ok(!!zw.goal && !!zw.aiScores, `a zombie's tactic shows on the shared brain (${zw.goal})`);
  const zt = AI.learn.tables.zombie_walker;
  const zv = zt ? Math.max(...Object.values(zt).map(c => c.v)) : 0;
  ok(zv > 0, `biting you teaches walkers that what they did works (+${zv.toFixed(3)})`);
  ok(AI.debugLines(P).some(l => /walker/i.test(l)), 'F6 lists zombies too');
  ZM.remove(zw, ZM.list.indexOf(zw));

  // ---------------------------------------------------------------- learning and saving
  console.log('\nlearning:');
  const before = JSON.stringify(AI.serialize());
  const wl = PO.spawnWildlife('wolf', O.x + 3, O.z);
  AI.learn.episode(wl, 'wolf', 'Hn-', 'hunt');
  for (let i = 0; i < 5; i++) AI.learn.credit(wl, 1);
  const v = AI.learn.bias('wolf', 'Hn-', 'hunt');
  ok(v > 0.05 && v <= AI.learn.CAP, `a goal that paid off scores higher next time (+${v.toFixed(3)}, capped at ${AI.learn.CAP})`);
  ok(JSON.stringify(AI.serialize()) !== before, 'what was learned shows in the save data');
  G.saveSurvival(2, true);
  const saved = Z.Prog.listSurvivalSaves()[2];
  ok(!!(saved && saved.ai && saved.ai.learn && saved.ai.learn.wolf), 'what was learned is written into the save');
  AI.reset(); ok(AI.learn.bias('wolf', 'Hn-', 'hunt') === 0, 'a new world starts fresh');
  G.loadSurvival(2);
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  ok(Math.abs(AI.learn.bias('wolf', 'Hn-', 'hunt') - v) < 1e-9, `and loading the save brings it back (+${AI.learn.bias('wolf', 'Hn-', 'hunt').toFixed(3)})`);
  G.god = true; G.inGrace = () => false;

  console.log('\ndebug:');
  put(O.x, O.z); PO.spawnWildlife('wolf', O.x + 10, O.z + 10); await H.frames(70, undefined, keep);
  const lines = AI.debugLines(P);
  ok(lines.length > 0 && /Wolf|wolf/.test(lines.join('\n')), `F6 lists what nearby animals are thinking (${(lines[0] || '').slice(0, 60)})`);
  AI.toggleDebug(); await H.frames(20, undefined, keep); AI.toggleDebug();

  await H.frames(10, undefined, keep);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round10b (${fails})` : 'PASS round10b');
  process.exit(fails ? 1 : 0);
})();
