// Checks for the second half of round 6: packs that arrive from every side, hiding that shakes off a chase,
// searching that covers ground, sound through walls, and what a hurt arm, a hurt leg and a full pack do to you.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, ZM = Z.Zombies, W = Z.World, V = Z.M.Vector3;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {};
  const P = G.P; let hold = null; const realHurt = G.hurtPlayer; let hits = [];
  const wipe = () => { for (const z of ZM.list.slice()) ZM.remove(z, ZM.list.indexOf(z)); };
  const others = (mine) => { for (const z of ZM.list.slice()) if (!mine.includes(z)) ZM.remove(z, ZM.list.indexOf(z)); };
  const keep = () => { P.hp = 100; P.dead = false; P.bleed = 0; P.infect = 0; if (G.state === 'menu') G.state = 'play'; if (hold) { P.pos.x = hold.x; P.pos.z = hold.z; P.pos.y = W.groundAt(hold.x, hold.z, P.pos.y + 0.5); P.vel.set(0, 0, 0); } };
  if (Z.NPCs) Z.NPCs.units.length = 0; if (Z.POIs && Z.POIs.wildlife) Z.POIs.wildlife.length = 0;

  // an open field with trees and props set aside
  const clear = (x, z) => { for (let dx = -28; dx <= 28; dx += 7) for (let dz = -28; dz <= 28; dz += 7) { const qx = x + dx, qz = z + dz, c = W.chunkAt(qx, qz); if (!c || c.biome === 'town' || c.biome === 'city' || W.buildingAt(qx, qz) || W.siteAt(qx, qz) || W.riverInfo(qx, qz).inWater) return false; } return true; };
  let f = null;
  for (let r = 0; r < 400 && !f; r += 8) for (let a = 0; a < 6.28 && !f; a += 0.3) { const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r; if (r > 84 && !W.chunkAt(x, z)) W.stream(x, z, 99); if (clear(x, z)) f = { x, z }; }
  P.pos.x = f.x; P.pos.z = f.z; W.stream(f.x, f.z, 99);
  for (const c of W.chunks.values()) for (const k of c.cols) { if (k.off || k.t === 'f' || k.t === 'r') continue; const x = k.x != null ? k.x : (k.x0 + k.x1) / 2, z = k.z != null ? k.z : (k.z0 + k.z1) / 2; if (Math.hypot(x - f.x, z - f.z) < 50) k.off = true; }
  hold = f; await H.frames(4, undefined, keep);

  console.log('packs arrive from every side:');
  G.hurtPlayer = (d, s, k) => { if (s) hits.push(k || ''); };
  for (const [type, secs] of [['runner', 11], ['walker', 30]]) {
    wipe(); hits = [];
    const pack = []; for (let i = 0; i < 5; i++) { const z = ZM.spawn(type, f.x + (i - 2) * 1.6, f.z + 15 + (i % 2) * 1.4); z.hp = z.maxHp = 1e6; z.state = 'chase'; z.alertLevel = 2; z.memoryT = 30; pack.push(z); }
    let minD = 9; const came = pack.map(() => null);
    for (let i = 0; i < secs * 60; i++) { await H.frames(1, undefined, () => { keep(); others(pack); for (const z of pack) z.memoryT = 30; }); pack.forEach((z, k) => { const dx = z.pos.x - f.x, dz = z.pos.z - f.z, d = Math.hypot(dx, dz); if (came[k] != null) minD = Math.min(minD, d); if (d < 2.4 && came[k] == null) came[k] = Math.atan2(dx, dz); }); }
    const as = came.filter(a => a != null).sort((a, b) => a - b); let gap = 0; for (let i = 0; i < as.length; i++) gap = Math.max(gap, ((as[(i + 1) % as.length] - as[i]) + Math.PI * 4) % (Math.PI * 2));
    ok(as.length === 5, `all five ${type}s reach you (${as.length})`);
    ok(as.length > 1 && (Math.PI * 2 - gap) * 57.3 > (type === 'runner' ? 165 : 130), `and from a wide arc (${((Math.PI * 2 - gap) * 57.3).toFixed(0)}°)`);
    ok(hits.length > 0 && minD > 0.45, `they hit you but never stand inside you (${hits.length} hits, closest ${minD.toFixed(2)} m)`);
  }
  G.hurtPlayer = realHurt;

  console.log('\nhiding shakes off a chase:');
  // no raiders in the neighbourhood: their shots carry 46 m, and a zombie that hears one goes on hunting, as it should
  Z.NPCs.clear(); const people = Z.NPCs.update; Z.NPCs.update = () => {};
  const oldCover = W.coverAt; let cover = 0; W.coverAt = () => cover;
  const chase = async (cov) => {
    wipe(); cover = cov; G.flashlight = false; G.hurtPlayer = () => {};
    const z = ZM.spawn('walker', f.x + 9, f.z + 16); z.hp = z.maxHp = 1e6; z.state = 'chase'; z.alertLevel = 2; z.memoryT = 11; z.lastSeen.set(f.x + 9, P.pos.y, f.z); z.lostLosT = 1; z.yaw = Math.PI; z.speed = 1.6;
    let near = 99, gaveUp = null;
    for (let i = 0; i < 24 * 60; i++) { await H.frames(1, undefined, () => { keep(); others([z]); P.crouch = 1; P.crouchWant = true; G.noise = 0; }); near = Math.min(near, Math.hypot(z.pos.x - f.x, z.pos.z - f.z)); if (gaveUp == null && z.state === 'search') gaveUp = i / 60; if (z.state === 'chase' && near < 2) break; }
    return { near, gaveUp, st: z.state };
  };
  const hid = await chase(1), seen = await chase(0);
  ok(hid.gaveUp != null && hid.near > 1.5, `crouched in a bush, it loses you and searches (after ${hid.gaveUp && hid.gaveUp.toFixed(1)} s, came within ${hid.near.toFixed(1)} m)`);
  ok(seen.near < 2, `crouched in the open, it walks right up to you (${seen.near.toFixed(1)} m)`);
  // a wound no longer tells it where you are for ever
  { cover = 1; wipe(); const z = ZM.spawn('walker', f.x + 16, f.z); z.maxHp = 200; z.hp = 150; z.state = 'chase'; z.memoryT = 3; z.lastSeen.set(f.x + 22, P.pos.y, f.z + 8); z.lostLosT = 2; z.yaw = Math.PI / 2; z.seenHp = 150;
    await H.frames(60, undefined, () => { keep(); others([z]); P.crouch = 1; P.crouchWant = true; G.noise = 0; });
    ok(Math.hypot(z.lastSeen.x - f.x, z.lastSeen.z - f.z) > 10, 'a wounded zombie does not know where you are for ever'); }

  console.log('\nsearching:');
  { cover = 0; hold = { x: f.x - 60, z: f.z }; wipe(); await H.frames(2, undefined, keep);
    const g = []; for (let i = 0; i < 4; i++) { const z = ZM.spawn('walker', f.x + i * 0.8, f.z); z.state = 'search'; z.searchT = 30; z.searchPt = null; z.investPos.set(f.x, P.pos.y, f.z); g.push(z); }
    let spread = 0; for (let i = 0; i < 14 * 60; i++) { await H.frames(1, undefined, () => { keep(); others(g); G.noise = 0; for (const z of g) if (z.state !== 'search') z.state = 'search'; }); if (i % 30 === 0) for (const a of g) for (const b of g) spread = Math.max(spread, Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)); }
    ok(spread > 6, `a group spreads over the ground when it searches (${spread.toFixed(1)} m apart)`); hold = f; }
  W.coverAt = oldCover; P.crouchWant = false; Z.NPCs.update = people;

  console.log('\nsound:');
  { wipe(); const old = W.buildingAt, B = {};
    const hear = (walls) => { wipe(); const z = ZM.spawn('walker', f.x + 14, f.z, { wander: true }); z.state = 'wander'; W.buildingAt = (x) => walls && x < f.x + 5 ? B : null; ZM.notifySound(new V(f.x, P.pos.y, f.z), 24, 0.4); W.buildingAt = old; return z.state; };
    ok(hear(false) !== 'wander' && hear(true) === 'wander', 'a wall dulls a sound: the same noise is heard outside but not from inside a house'); wipe(); }

  console.log('\nyour body:');
  G.hurtPlayer = realHurt; hold = null;
  const w = G.weapon(); w.mag = 1; w.reserve = 200;
  const vm = Z.vm || G.vm; P.arm = false; G.reload(); const r0 = G.reloadTotal; await H.frames(400, undefined, () => { keep(); P.arm = false; });
  w.mag = 1; P.arm = true; G.reload(); const r1 = G.reloadTotal; await H.frames(500, undefined, () => { keep(); });
  ok(r1 > r0 * 1.25, `a hurt arm slows the reload (${r0.toFixed(2)} to ${r1.toFixed(2)} s)`); P.arm = false;
  const GM = H.w.Math, R0 = GM.random; let n = 0; GM.random = () => 0.2; G.god = false; P.limp = 0; P.leg = false; G.hurtPlayer(16, new V(P.pos.x + 1, P.pos.y, P.pos.z), 'low'); GM.random = R0;
  ok(P.limp > 0 || (P.bone && P.bone.leg < 100), 'a crawler can hurt your leg'); P.hp = 100; P.bleed = 0;
  // sprinting speed: fit, limping, loaded
  const K = G._in.keys;
  const walk = async (setup) => { hold = f; keep(); await H.frames(3, undefined, keep); hold = null; const x0 = P.pos.x, z0 = P.pos.z; P.stamina = 100; P.exhausted = false; K.KeyW = true; K.ShiftLeft = true; await H.frames(90, undefined, () => { keep(); wipe(); setup(); }); const st = P.stamina; K.KeyW = false; K.ShiftLeft = false; await H.frames(30, undefined, keep); return { d: Math.hypot(P.pos.x - x0, P.pos.z - z0), st }; };
  {
    P.limp = 0; const fit = await walk(() => { P.limp = 0; }), lame = await walk(() => { P.limp = 50; }); P.limp = 0;
    const oc = G.carryCap; G.carryCap = () => G.carriedKg() + 0.01; const heavy = await walk(() => { P.limp = 0; }); G.carryCap = oc;
    ok(lame.d < fit.d * 0.88, `a hurt leg slows you (${fit.d.toFixed(1)} m to ${lame.d.toFixed(1)} m)`);
    ok(heavy.d < fit.d * 0.96 && heavy.st < fit.st, `a full pack slows you and tires you faster (${heavy.d.toFixed(1)} m, stamina ${heavy.st.toFixed(0)} against ${fit.st.toFixed(0)})`);
  }
  P.limp = 40; await H.frames(30, undefined, keep);
  ok(/HURT LEG/.test(H.w.document.body.innerHTML), 'HURT LEG shows in the status line');
  const res = G.saveSurvival(2, true); P.limp = 0;
  ok(res && res.ok !== false && G.loadSurvival(2) === true && P.limp > 30, 'a save and load keeps it'); await H.frames(10);
  ok(G.useItem({ id: 'bandage' }) === true && !(P.limp > 0), 'a bandage fixes it');
  ok(H.errors.length === 0, 'no errors' + (H.errors.length ? ': ' + H.errors.slice(0, 3).join(' | ') : ''));
  console.log(fails ? `\nFAIL (${fails})` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
