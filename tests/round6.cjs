// Checks for round 6 (tougher zombie senses and injuries).
// Plays a Survival run and checks: tall grass and bushes give cover, cover hides a crouching survivor better
// than standing and noise gives you away, a zombie in cover takes longer to notice you, three or more
// chasing zombies fan out around you instead of queueing in one line, and a hurt arm widens the spread,
// trembles the aim, shows on the HUD, is fixed by a splint and survives a save and load.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, ZM = Z.Zombies, W = Z.World, V = Z.M.Vector3;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {};
  const P = G.P;
  let hold = null;
  const keep = () => {
    P.hp = Math.max(P.hp, 100); P.dead = false; P.bleed = 0;
    if (G.state === 'menu') G.state = 'play';
    if (hold) { P.pos.x = hold.x; P.pos.z = hold.z; P.pos.y = W.groundAt(hold.x, hold.z, P.pos.y + 0.5); P.vel.set(0, 0, 0); }
  };
  await H.frames(30, undefined, keep);
  for (const zb of ZM.list.slice()) ZM.remove(zb, ZM.list.indexOf(zb));

  console.log('cover:');
  let shrubs = 0; for (const c of W.chunks.values()) shrubs += c.shrubs ? c.shrubs.length / 3 : 0;
  ok(shrubs > 0, `bushes are recorded as cover (${shrubs} near you)`);
  let best = null, open = null;
  for (const c of W.chunks.values()) {
    const sb = c.shrubs || [];
    for (let i = 0; i < sb.length; i += 3) { const v = W.coverAt(sb[i], sb[i + 1]); if (!best || v > best.v) best = { x: sb[i], z: sb[i + 1], v }; }
  }
  for (let r = 4; r < 60 && !open; r += 3) for (let a = 0; a < 6.28 && !open; a += 0.4) {
    const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
    if (W.isLoaded(x, z) && W.coverAt(x, z) === 0 && !W.buildingAt(x, z)) open = { x, z };
  }
  ok(best && best.v > 0.9, `standing in a bush hides you (${best ? best.v.toFixed(2) : '-'})`);
  ok(!!open, 'open ground gives no cover');
  let grass = 0;
  for (let i = 0; i < 400; i++) { const x = P.pos.x + (i % 20 - 10) * 4, z = P.pos.z + ((i / 20 | 0) - 10) * 4; const v = W.coverAt(x, z); if (v > 0.3 && v < 0.9) grass++; }
  ok(grass > 0, `tall grass patches give partial cover (${grass} of 400 spots)`);
  const q = Z.quality.grass; Z.quality.grass = 0; const same = W.coverAt(best.x + 3, best.z + 3); Z.quality.grass = q;
  ok(same === W.coverAt(best.x + 3, best.z + 3), 'cover does not depend on the grass quality setting');

  G.flashlight = false;
  hold = best; P.crouch = 1; P.crouchWant = true;
  await H.frames(10, undefined, keep);
  const crouched = ZM.playerConceal;
  P.crouch = 0; P.crouchWant = false;
  await H.frames(3, undefined, () => { keep(); P.crouch = 0; });
  const standing = ZM.playerConceal;
  ok(crouched > 0.6 && standing > 0.2 && standing < crouched, `crouching in cover hides you better than standing (${crouched.toFixed(2)} vs ${standing.toFixed(2)})`);
  G.noise = 1; await H.frames(1, undefined, () => { keep(); P.crouch = 1; G.noise = 1; });
  ok(ZM.playerConceal < 0.05, `noise gives you away (${ZM.playerConceal.toFixed(2)})`);
  G.noise = 0;

  // the same zombie watching you from the same spot, once with you crouched in a bush and once crouched in the open
  const watch = async (spot) => {
    hold = spot;
    await H.frames(4, undefined, () => { keep(); P.crouch = 1; });
    const zb = ZM.spawn('walker', spot.x + 7, spot.z, { wander: true });
    zb.hp = zb.maxHp = 1e6;
    let gained = 0, n = 0;
    await H.frames(12, undefined, () => {
      keep(); P.crouch = 1; G.noise = 0;
      zb.pos.set(spot.x + 7, W.groundAt(spot.x + 7, spot.z, P.pos.y + 1), spot.z); zb.vel.set(0, 0, 0);
      zb.yaw = Math.atan2(P.pos.x - zb.pos.x, P.pos.z - zb.pos.z);
      zb.hasLos = true; zb.losT = 1;
      if (zb.state === 'chase') zb.state = 'wander';
      if (++n <= 10) gained = Math.max(gained, zb.suspicion);
    });
    ZM.remove(zb, ZM.list.indexOf(zb));
    return gained;
  };
  const sCover = await watch(best), sOpen = await watch(open);
  ok(sCover < sOpen * 0.5, `a zombie looking at you notices you far slower in cover (${sCover.toFixed(2)} vs ${sOpen.toFixed(2)} in the open)`);

  console.log('\nsurrounding:');
  // an open field with nothing built nearby, so fences and walls don't get in the pack's way
  const clear = (x, z) => {
    for (let dx = -24; dx <= 24; dx += 4) for (let dz = -6; dz <= 24; dz += 4) {
      const qx = x + dx, qz = z + dz, c = W.chunkAt(qx, qz);
      if (!c || c.biome === 'town' || c.biome === 'city' || W.buildingAt(qx, qz) || W.siteAt(qx, qz)) return false;
      if (W.riverInfo && W.riverInfo(qx, qz).inWater) return false;
      const g = W.groundAt(qx, qz, 50); if (!(Math.abs(g - W.heightAt(qx, qz)) < 0.3)) return false;
    }
    return true;
  };
  let field = null;
  // newer worlds build more near the start, so look further out, loading the ground as the search reaches it
  for (let r = 0; r < 260 && !field; r += 6) for (let a = 0; a < 6.28 && !field; a += 0.3) {
    const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
    if (r > 84 && !W.chunkAt(x, z)) W.stream(x, z, 99);
    if (clear(x, z)) field = { x, z };
  }
  ok(!!field, 'found an open field to test in');
  hold = field || open; P.crouch = 0;
  // this checks how a pack spreads round you, not how it finds a way through woods: trees, rocks and props near the
  // spot are set aside while it runs (newer worlds grow thicker stands near the start)
  const setAside = [];
  for (const c of W.chunks.values()) for (const k of c.cols) {
    if (k.off || k.t === 'f' || k.t === 'r') continue;
    const x = k.x != null ? k.x : (k.x0 + k.x1) / 2, z = k.z != null ? k.z : (k.z0 + k.z1) / 2;
    if (Math.abs(x - hold.x) < 30 && z > hold.z - 12 && z < hold.z + 30) { k.off = true; setAside.push(k); }
  }
  await H.frames(30, undefined, keep);
  const fs = hold;
  await H.frames(4, undefined, keep);
  const pack = [];
  for (let i = 0; i < 5; i++) {
    const zb = ZM.spawn('runner', fs.x + (i - 2) * 1.6, fs.z + 18);
    zb.hp = zb.maxHp = 1e6; zb.state = 'chase'; zb.alertLevel = 2; zb.memoryT = 30; zb.role = 'brute';
    pack.push(zb);
  }
  const spread = () => {
    const a = pack.map(z => Math.atan2(z.pos.x - P.pos.x, z.pos.z - P.pos.z)).sort((x, y) => x - y);
    let gap = 0; for (let i = 0; i < a.length; i++) gap = Math.max(gap, ((a[(i + 1) % a.length] - a[i]) + Math.PI * 4) % (Math.PI * 2));
    return Math.PI * 2 - gap;   // the arc they cover around you
  };
  const arc0 = spread();
  let maxArc = 0, ringed = 0;
  // six seconds: about as long as a pack of mixed speeds needs to reach you from 18 m away
  await H.frames(360, undefined, () => { keep(); for (const z of pack) z.memoryT = 30; maxArc = Math.max(maxArc, spread()); ringed = Math.max(ringed, ZM.surrounding || 0); });
  ok(ringed >= 3, `the pack is given places around you (${ringed} zombies)`);
  ok(maxArc > arc0 + 1.2, `they fan out around you (from ${(arc0 * 57.3).toFixed(0)}° to ${(maxArc * 57.3).toFixed(0)}° of the circle)`);
  for (const z of pack) ZM.remove(z, ZM.list.indexOf(z));
  for (const k of setAside) k.off = false;
  await H.frames(2, undefined, keep);

  console.log('\nhurt arm:');
  hold = open;
  const w = G.weapon();
  P.arm = false; const s0 = G.spreadNow();
  P.arm = true;
  const s1 = G.spreadNow();
  ok(w && s1 > s0 * 1.5, `a hurt arm widens the spread (${s0.toFixed(4)} to ${s1.toFixed(4)})`);
  const yaws = [];
  await H.frames(90, undefined, () => { keep(); yaws.push(G.camera ? G.camera.rotation.x - P.pitch : 0); });
  const amp = Math.max(...yaws.slice(-30)) - Math.min(...yaws.slice(-30));
  ok(G.armShake > 0.8 && amp > 0.002, `the aim trembles (${amp.toFixed(4)} rad)`);
  ok(/(HURT|SORE|BROKEN) ARM/.test(H.w.document.body.innerHTML), 'the HUD shows the hurt arm');
  const res = G.saveSurvival(2, true);
  P.arm = false;
  ok(res && res.ok !== false && G.loadSurvival(2) === true && P.arm === true, 'a save and load keeps the hurt arm');
  await H.frames(10);
  ok(G.useItem({ id: 'splint' }) === true && P.arm === false, 'a splint fixes it');
  P.arm = true;
  ok(G.useItem({ id: 'medkit' }) === true && P.arm === false, 'so does a medkit');
  await H.frames(40);
  ok(G.armShake < 0.2, `and the aim steadies (${G.armShake.toFixed(2)})`);
  let hurt = 0;
  for (let i = 0; i < 300 && !P.arm; i++) { P.hp = 200; G.hurtPlayer(10, { x: P.pos.x + 1, z: P.pos.z }); hurt++; }
  ok(P.arm, `hard zombie hits can hurt your arm (after ${hurt} hits)`);
  P.arm = false; P.bleed = 0; P.infect = 0;

  ok(H.errors.length === 0, 'no errors' + (H.errors.length ? ': ' + H.errors.slice(0, 3).join(' | ') : ''));
  console.log(fails ? `\n${fails} round 6 check(s) failed` : '\nall round 6 checks passed');
  process.exit(fails ? 1 : 0);
})();
