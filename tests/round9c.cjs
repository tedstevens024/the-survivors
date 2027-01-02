// Checks for round 9c: water reaches every creature, not just you. Zombies, people and animals wade slower
// in shallow water and swim (floating with their heads out) in deep water. Wandering zombies, grazing animals
// and strangers keep out of deep water; companions follow you in, deer and wolves swim across when fleeing or
// chasing, rabbits never go in, and roaming zombies don't start out floating mid-river.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, P = G.P, WT = Z.Water, ZM = Z.Zombies, NP = Z.NPCs, PO = Z.POIs;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.god = true;
  const clearAll = () => {
    for (let i = ZM.list.length - 1; i >= 0; i--) ZM.remove(ZM.list[i], i);
    for (const a of PO.wildlife) { a.alive = false; }
  };
  const depth = (p) => WT.depthAt(p.x, p.z);
  // zombies the world spawns nearby would pull people and wolves into a fight; these checks are about water
  const noZ = () => { for (let i = ZM.list.length - 1; i >= 0; i--) ZM.remove(ZM.list[i], i); };

  // a deep stretch of river and its east bank
  const mid = (() => { for (let z = -40; z <= 60; z += 2) { const x = W.riverCenterX(z); if (WT.depthAt(x, z) > 1.5) return { x, z }; } return null; })();
  ok(!!mid, 'found deep water in the river');
  if (!mid) { console.log('FAIL round9c'); process.exit(1); }
  let bankX = mid.x; while (WT.depthAt(bankX, mid.z) > 0.02 && bankX < mid.x + 40) bankX += 0.25;
  const bank = { x: bankX + 3, z: mid.z };
  ok(depth(bank) === 0, `the east bank is dry (${(bankX - mid.x).toFixed(1)} m from the middle)`);
  const park = () => { P.pos.set(mid.x + 70, W.groundAt(mid.x + 70, mid.z, 99), mid.z); };
  park(); G.noise = 0;
  clearAll(); await H.frames(5);

  // ---------------------------------------------------------------- zombies
  const zs = ZM.spawn('walker', mid.x, mid.z, {}); zs.hp = zs.maxHp = 1e6;
  let swam = false, yOk = false;
  await H.frames(90, undefined, () => {
    zs.pos.x = mid.x; zs.pos.z = mid.z;
    if (zs.wet && zs.wet.swim) { swam = true; const g = W.heightAt(zs.pos.x, zs.pos.z); if (zs.pos.y > g + 0.3 && zs.pos.y < zs.wet.wy) yOk = true; }
  });
  ok(swam, 'a zombie in deep water swims');
  ok(yOk, `and floats off the riverbed with its head out (feet ${(zs.pos.y - W.heightAt(zs.pos.x, zs.pos.z)).toFixed(2)} m up)`);
  ZM.remove(zs, ZM.list.indexOf(zs));

  const zw = ZM.spawn('walker', mid.x, mid.z, { wander: true });
  ok(depth(zw.pos) <= 0.9, `a roaming zombie spawned in the river starts on land or in the shallows (${depth(zw.pos).toFixed(2)} m)`);
  ZM.remove(zw, ZM.list.indexOf(zw));

  // a wanderer on the bank, headed into the river, turns away
  const zb = ZM.spawn('walker', bank.x, bank.z, { wander: true }); zb.hp = zb.maxHp = 1e6;
  zb.state = 'wander'; zb.alertLevel = 0; zb.wanderDir = Math.PI; zb.wanderT = 30;
  let zMax = 0, zNear = 99;
  await H.frames(600, undefined, () => { park(); if (zb.state === 'wander') { zMax = Math.max(zMax, depth(zb.pos)); zNear = Math.min(zNear, zb.pos.x - bankX); } });
  ok(zNear < 2.5, `it walks up to the water's edge (${zNear.toFixed(1)} m from it)`);
  ok(zMax < 1.2, `a wandering zombie walking toward the river doesn't wade in past its chest (deepest ${zMax.toFixed(2)} m)`);
  ZM.remove(zb, ZM.list.indexOf(zb));

  // ---------------------------------------------------------------- people
  const st = NP.spawnUnit('survivors', bank.x, bank.z, {});
  st.homeX = mid.x - 30; st.homeZ = mid.z; st.passing = true; // on the way through, and where they are going is across the river
  let sMax = 0, sK = 1;
  await H.frames(900, undefined, () => { park(); noZ(); for (const a of (Z.POIs && Z.POIs.wildlife) || []) a.alive = false; sMax = Math.max(sMax, depth(st.pos)); if (st.wet) sK = Math.min(sK, st.wet.k); });
  ok(sMax < 1.2, `a stranger walking home across the river stops at chest depth (deepest ${sMax.toFixed(2)} m)`);
  ok(sMax > 0.2, `but does wade into the shallows (${sMax.toFixed(2)} m)`);
  ok(sK < 0.8, `wading slows them (down to x${sK.toFixed(2)} speed)`);
  st.alive = false; st.hp = 0;

  const cp = NP.spawnUnit('survivors', bank.x, bank.z, { recruited: true }); cp.order = 'follow';
  let cSwim = false, gunHidden = true;
  await H.frames(900, undefined, () => {
    P.pos.set(mid.x, P.pos.y, mid.z); P.vel && P.vel.set(0, 0, 0);
    if (cp.wet && cp.wet.swim) { cSwim = true; if (cp.riflePivot && cp.riflePivot.visible) gunHidden = false; }
  });
  ok(cSwim, `a companion follows you into deep water and swims (${depth(cp.pos).toFixed(2)} m)`);
  ok(gunHidden, 'with the rifle slung while swimming');
  cp.alive = false; cp.hp = 0;
  park(); await H.frames(30);

  // ---------------------------------------------------------------- animals
  clearAll(); await H.frames(2);
  const graze = PO.spawnWildlife('deer', bank.x, bank.z);
  graze.yaw = -Math.PI / 2; graze.forceGoal = 'graze'; graze.timer = 30; // facing the river (x += sin(yaw))
  let gMax = 0;
  await H.frames(600, undefined, () => { park(); G.noise = 0; graze.timer = Math.max(graze.timer, 5); if (graze.state === 'graze') gMax = Math.max(gMax, depth(graze.pos)); });
  ok(gMax < 0.8, `a grazing deer doesn't wander into deep water (deepest ${gMax.toFixed(2)} m)`);
  graze.alive = false;

  const deer = PO.spawnWildlife('deer', bank.x, bank.z);
  let dSwim = false;
  await H.frames(900, undefined, () => {
    park(); deer.forceGoal = 'flee'; deer.fleeX = bank.x + 40; deer.fleeZ = bank.z; // fleeing west, across
    if (deer.wet && deer.wet.swim) dSwim = true;
  });
  ok(dSwim, 'a fleeing deer swims the river');
  ok(deer.pos.x < mid.x, `and gets across (${(deer.pos.x - mid.x).toFixed(1)} m past the middle)`);
  deer.alive = false;

  const rab = PO.spawnWildlife('rabbit', bank.x, bank.z);
  let rMax = 0;
  await H.frames(600, undefined, () => {
    park(); rab.forceGoal = 'flee'; rab.fleeX = bank.x + 40; rab.fleeZ = bank.z;
    rMax = Math.max(rMax, depth(rab.pos));
  });
  ok(rMax < 0.35, `a fleeing rabbit won't go in the river (deepest ${rMax.toFixed(2)} m)`);
  rab.alive = false;

  const wolf = PO.spawnWildlife('wolf', bank.x, bank.z);
  let wSwim = false;
  await H.frames(900, undefined, () => {
    park(); noZ(); if (wolf.wet && wolf.wet.swim) wSwim = true;
    wolf.forceGoal = 'retreat'; wolf.fleeX = bank.x + 40; wolf.fleeZ = bank.z; // backing off west, across the water
  });
  ok(wSwim, 'a wolf headed across swims too');
  wolf.alive = false;

  await H.frames(10);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round9c (${fails})` : 'PASS round9c');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round9c'); process.exit(1); });
