// Checks for round 12, step 1 (animation): zombies and people step at the rate their bodies really move over the
// ground, so a planted foot stays put instead of sliding, at a shamble, a walk and a run; a zombie turning on the
// spot shuffles its feet instead of spinning on them.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, P = G.P, ZM = Z.Zombies;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.god = true; G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { P.hp = Math.max(P.hp, 100); P.dead = false; if (G.state === 'menu') G.state = 'play'; };
  await H.frames(20, undefined, keep);

  // how far a planted foot would slide: the ground the body covers against what the steps cover, over the frames
  // it is really walking (not lunging, stumbling or dodging)
  const slip = (o) => { const step = o.stepLen * o.cadence / Math.PI; return Math.abs((o.gSpd != null ? o.gSpd : o.spd) - step) / Math.max(0.3, step); };
  console.log('zombies:');
  for (const type of ['walker', 'runner']) {
    for (const zb of ZM.list.slice()) ZM.remove(zb, ZM.list.indexOf(zb));
    const zb = ZM.spawn(type, P.pos.x + 14, P.pos.z + 14); zb.hp = zb.maxHp = 1e6; zb.state = 'chase'; zb.alertLevel = 2; zb.memoryT = 30;
    const s = [];
    await H.frames(150, undefined, () => {
      keep(); zb.memoryT = 30;
      if (Math.hypot(zb.pos.x - P.pos.x, zb.pos.z - P.pos.z) < 3) { zb.pos.x = P.pos.x + 14; zb.pos.z = P.pos.z + 14; zb._at = null; }
      if (zb.gSpd > 0.5 && zb.cadence && !(zb.lungeT > 0 || zb.stumbleT > 0 || zb.evadeT > 0 || zb.attackT > 0)) s.push(slip(zb));
    });
    s.sort((a, b) => a - b);
    const med = s.length ? s[s.length >> 1] : 1;
    ok(s.length > 30 && med < 0.2, `a ${type}'s steps keep up with its body (a planted foot slides ${(med * 100).toFixed(0)}% of a step, ${s.length} frames)`);
  }
  // turning on the spot
  for (const z of ZM.list.slice()) ZM.remove(z, ZM.list.indexOf(z));
  const tz = ZM.spawn('walker', P.pos.x + 6, P.pos.z); tz.hp = tz.maxHp = 1e6;
  let shuffled = 0;
  await H.frames(40, undefined, () => { keep(); tz.vel && tz.vel.set(0, 0, 0); tz.moveK = 0; tz.turnK = 3; tz.yaw += 0.05; if (tz.strideNow > 0.1) shuffled++; });
  ok(shuffled > 10, `turning on the spot, a zombie shuffles its feet (${shuffled} of 40 frames)`);

  console.log('\npeople:');
  for (const z of ZM.list.slice()) ZM.remove(z, ZM.list.indexOf(z));
  const NP = Z.NPCs;
  if (NP && NP.spawnUnit) {
    // on dry land all the way: a swimmer takes no steps
    const wet = (x, z) => Z.World.riverInfo(x, z).inWater; let dir = [1, 1]; for (const q of [[1, 1], [-1, 1], [1, -1], [-1, -1], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]]) if (![2, 5, 8, 11, 14, 16].some(k => wet(P.pos.x + q[0] * k, P.pos.z + q[1] * k))) { dir = q; break; }
    const u = NP.spawnUnit('survivors', P.pos.x + dir[0] * 10, P.pos.z + dir[1] * 10, { recruited: true }); u.order = 'follow';
    const s = []; let lx = u.pos.x, lz = u.pos.z;
    await H.frames(160, undefined, (i) => {
      keep();
      if (i % 50 === 0) { u.pos.x = P.pos.x + dir[0] * 16; u.pos.z = P.pos.z + dir[1] * 16; lx = u.pos.x; lz = u.pos.z; return; }
      const sp = Math.hypot(u.pos.x - lx, u.pos.z - lz) / (1 / 60); lx = u.pos.x; lz = u.pos.z;
      if (sp > 0.6 && u.cadence) s.push(Math.abs(sp - u.stepLen * u.cadence / Math.PI) / Math.max(0.3, u.stepLen * u.cadence / Math.PI));
    });
    s.sort((a, b) => a - b);
    const med = s.length ? s[s.length >> 1] : 1;
    ok(s.length > 20 && med < 0.3, `a person walking with you steps at the rate they move (slides ${(med * 100).toFixed(0)}% of a step, ${s.length} frames)`);
  }
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round12 (${fails})` : 'PASS round12');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round12 (crash)'); process.exit(1); });
