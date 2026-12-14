// Save test: plays a little Survival, saves to a slot, loads it back and checks that the run comes back the same
// (seed, day, kills, player position, health, guns, time of day), then respawns at the start and saves and exits to
// the menu. Fails on any script error. Run: node tests/save.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot();
  const Z = H.Z, G = Z.Game, P = G.P;
  const fails = [], check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails.push(what); };
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 777 });
  await H.frames(240);
  const R = G.test.run();
  R.kills = 13; R.day = 3; P.hp = 61;
  P.pos.x += 3; P.pos.z -= 2;
  const before = { seed: R.seed, day: R.day, kills: R.kills, hp: Math.round(P.hp), x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), tod: +G.tod.toFixed(4), guns: G.guns.map((w) => (w ? w.base.id : null)).join(',') };
  const res = G.saveSurvival(2, true);
  check(res && res.ok !== false, 'saves to slot 3');
  check(G.loadSurvival(2) === true, 'loads slot 3');
  const R2 = G.test.run();
  const after = { seed: R2.seed, day: R2.day, kills: R2.kills, hp: Math.round(P.hp), x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), tod: +G.tod.toFixed(4), guns: G.guns.map((w) => (w ? w.base.id : null)).join(',') };
  for (const k of Object.keys(before)) check(before[k] === after[k], 'loaded ' + k + ' matches (' + before[k] + ' / ' + after[k] + ')');
  await H.frames(120);
  check(G.state === 'play' || G.state === 'menu', 'still in the run after loading (state ' + G.state + ')');
  P.hp = 0; P.dead = true;
  check(G.respawnSurvival('start') === true, 'respawns at the start');
  check(P.hp > 0 && !P.dead, 'alive after respawning');
  await H.frames(60);
  G.exitSurvivalToMenu(true);
  check(G.test.run() === null && G.state === 'title', 'save and exit goes back to the title');
  await H.frames(30);
  check(H.errors.length === 0, 'no script errors (' + H.errors.length + ')' + (H.errors.length ? '\n' + H.errors.slice(0, 3).join('\n') : ''));
  console.log(fails.length ? '\nFAIL save' : '\nPASS save');
  process.exit(fails.length ? 1 : 0);
})();
