// npm test: boots the game headlessly, plays Survival then Arcade, and fails on script errors,
// NaN camera/uniform data, or a swarm during the landing grace period. Prints CPU and draw-call stats.
// The game's random numbers are seeded, so a run can be replayed: SMOKE_SEED=n node tests/smoke.cjs (default 1).
// SMOKE_SEED=random picks a new seed and prints it.
'use strict';
const { makeHarness } = require('./harness.cjs');

const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); console.log((ok ? '  ok   ' : '  FAIL ') + msg); };
const secs = (n) => 60 * n;

(async () => {
  const t0 = Date.now();
  const envSeed = process.env.SMOKE_SEED;
  const seed = envSeed === 'random' ? (Math.random() * 2 ** 31) >>> 0 : envSeed ? +envSeed : 1;
  console.log(`random seed ${seed} (replay with SMOKE_SEED=${seed})`);
  const H = makeHarness({ seed });
  await H.boot();
  const Z = H.Z, G = Z.Game, P = G.P;
  console.log(`boot: ${((Date.now() - t0) / 1000).toFixed(1)}s (real time), state ${G.state}`);
  check(G.state === 'title', 'boots to the title screen');
  G.noLock = true;
  const invuln = () => { P.hp = Math.max(P.hp, 100); P.dead = false; };
  const camOk = () => [...G.cam.matrixWorld.elements, ...G.cam.quaternion.toArray()].every(Number.isFinite);
  let camBad = 0;

  for (const mode of ['survival', 'arcade']) {
    console.log(`\n${mode}:`);
    G.setMode(mode === 'arcade' ? { id: 'arcade', preset: 'standard' } : { id: 'survival' });
    G.startRun({ seed: 12345 });
    H.resetStats();
    const graceS = mode === 'survival' ? G.GRACE.survival : G.GRACE.arcade;
    let nearInGrace = 0, dmgInGrace = 0, last = P.hp; const attackers = new Set();
    // stand still through most of the grace period
    await H.frames(secs(Math.min(60, graceS - 5)), undefined, () => {
      if (!camOk()) camBad++;
      if (P.hp < last) dmgInGrace += last - P.hp;
      invuln(); last = P.hp;
      const near = Z.Zombies.list.filter(z => z.alive !== false && z.pos && Math.hypot(z.pos.x - P.pos.x, z.pos.z - P.pos.z) < 12).length;
      nearInGrace = Math.max(nearInGrace, near);
      for (const z of Z.Zombies.list) if (z.alive !== false && z.pos && Math.hypot(z.pos.x - P.pos.x, z.pos.z - P.pos.z) < 2.5) attackers.add(z);
    });
    console.log(`  grace: most zombies within 12 m ${nearInGrace}, zombies that reached you ${attackers.size}, damage taken ${Math.round(dmgInGrace)}`);
    // one wandering walker may find you (that's fair); a swarm may not. Damage alone is too random to test.
    check(nearInGrace <= 3 && attackers.size <= 2, `${mode}: no swarm while standing still in the landing grace period`);
    // move, fight, use menus
    H.key('KeyW', true); H.key('ShiftLeft', true);
    await H.frames(secs(20), undefined, (i) => {
      invuln(); if (!camOk()) camBad++;
      if (i % 90 === 0) H.mouse('mousemove', 0, 200, 0);
      if (i % 40 === 5) H.mouse('mousedown', 0); if (i % 40 === 9) H.mouse('mouseup', 0);
      if (i % 300 === 150) H.tap('KeyR');
    });
    H.key('KeyW', false); H.key('ShiftLeft', false);
    for (const k of ['Tab', 'KeyP', 'KeyK']) { H.tap(k); await H.frames(20, undefined, invuln); H.tap(k); await H.frames(10, undefined, invuln); }
    if (G.state !== 'play' && G.onMenu) { H.tap('Escape'); await H.frames(5); }
    // night with a crowd
    G.tod = 0.9;
    for (let i = 0; i < 25; i++) { const a = i / 25 * 6.28; G.spawnZombie(i % 4 ? 'walker' : 'runner', P.pos.x + Math.cos(a) * 16, P.pos.z + Math.sin(a) * 16); }
    await H.frames(secs(15), undefined, (i) => { invuln(); if (!camOk()) camBad++; if (i % 20 === 0) H.mouse('mousedown', 0); if (i % 20 === 4) H.mouse('mouseup', 0); });
    console.log('  perf (CPU only, fake GPU):', JSON.stringify(H.stats()));
    check(G.state === 'play' || G.state === 'menu', `${mode}: still in a run (state ${G.state})`);
    G.abandon && G.abandon();
    await H.frames(10);
  }
  console.log('');
  const rep = H.report();
  check(rep.errorCount === 0, `no script errors (${rep.errorCount})${rep.errors.length ? '\n' + rep.errors.slice(0, 5).join('\n') : ''}`);
  check(camBad === 0, `camera matrices always finite (${camBad} bad frames)`);
  const serious = rep.glIssues.filter(x => !/double\/foreign delete/.test(x)), dbl = rep.glIssues.filter(x => /double\/foreign delete/.test(x));
  check(serious.length === 0, `no WebGL misuse or NaN uniforms${serious.length ? '\n    ' + serious.join('\n    ') : ''}`);
  check(dbl.length === 0, `no GPU buffer deleted twice${dbl.length ? ': ' + dbl.join('; ') : ''}`);
  if (rep.consoleErrs.length) console.log('console errors/warnings:\n  ' + rep.consoleErrs.join('\n  '));
  if (fails.length) console.log(`\nreplay this run with: SMOKE_SEED=${seed} node tests/smoke.cjs`);
  console.log(`\n${fails.length ? fails.length + ' check(s) failed' : 'all checks passed'} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
