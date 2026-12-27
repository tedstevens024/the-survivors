// Director and pacing test: game modes and Arcade presets (with old saves and out-of-range values), the landing grace
// spawn cap, pacing phases, a timed horde event ending in relief, dusk and the scheduled blood moon, and the quiet zone
// round a base. Seeded, so it plays the same each time. Fails on any script error. Run: node tests/director.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game;
  const fails = [], check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails.push(what); };
  // modes
  G.setMode({ id: 'arcade', preset: 'hardcore' });
  let m = G.getMode();
  check(m.id === 'arcade' && m.ruleset === 'arcade' && m.density === 1.5 && m.bloodEvery === 1, 'Arcade hardcore preset (density ' + m.density + ', blood moon every ' + m.bloodEvery + ')');
  G.setMode({ id: 'explorer' }); m = G.getMode();
  check(m.id === 'arcade' && m.preset === 'explorer' && m.density === 0.5, 'an old Explorer save becomes Arcade Explorer');
  G.setMode({ id: 'survival', density: 9, escalation: 0.01, bloodEvery: 40 }); m = G.getMode();
  check(m.density === 2 && m.escalation === 0.25 && m.bloodEvery === 7, 'out-of-range sliders are clamped');
  G.setMode({ id: 'nope' });
  check(G.getMode().id === 'survival', 'an unknown mode falls back to Survival');
  // a Survival run
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  const R = () => G.test.run(), P = G.P;
  check(G.inGrace() && G.spawnCap <= 8, 'during the landing grace period at most 8 spawn (' + G.spawnCap + ')');
  check(['calm', 'build', 'peak', 'relief'].includes(R().pace.phase), 'the run has a pacing phase (' + R().pace.phase + ')');
  check(Math.abs(G.untilTod(G.tod)) < 1e-9 && Math.abs(G.untilTod((G.tod + 0.5) % 1) - 480) < 1e-6, 'time until a clock time is worked out (half a day is 480 s)');
  // keep the player alive and keep menus (level-up rewards and the like) from pausing the run
  G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { P.hp = Math.max(P.hp, 100); P.dead = false; if (G.state === 'menu') G.state = 'play'; };
  // a horde event runs its course and the run eases off afterwards
  G.startEvent('horde');
  check(R().event && R().event.type === 'horde', 'a horde event starts');
  check(R().pace.phase === 'peak' || (G.test.stepN(2), R().pace.phase === 'peak'), 'an event is a peak');
  for (let i = 0; i < 60 && R().event; i++) { G.test.stepN(30); keep(); }
  check(!R().event && R().pace.phase === 'relief', 'when it ends the run moves to relief (' + R().pace.phase + ')');
  // dusk before a blood moon night, then full dark
  R().event = null; R().nightN = R().mode.bloodEvery - 1; R().lastTod = null;
  G.tod = 0.71; G.test.stepN(1); G.tod = 0.73; G.test.stepN(1); keep();
  check(R().nightN === R().mode.bloodEvery && R().bloodTonight === true, 'dusk on the scheduled night warns of a blood moon');
  G.tod = 0.785; G.test.stepN(1); G.tod = 0.80; G.test.stepN(1); keep();
  check(R().event && R().event.type === 'bloodmoon' && !R().bloodTonight, 'full dark starts the blood moon');
  R().event = null;
  // a base of four pieces makes a quiet zone round it
  const def = Z.Base.byId.foundation, W = Z.World;
  for (const [dx, dz] of [[4, 4], [6.6, 4], [4, 6.6], [6.6, 6.6]]) { const x = P.pos.x + dx, z = P.pos.z + dz; Z.Base.place(def, x, z, 0, W.heightAt(x, z)); }
  G.test.stepN(40); keep();
  const bz = G.baseZone();
  check(!!bz && bz.n >= 4, 'four pieces close together count as a base' + (bz ? ' (' + bz.n + ' pieces, radius ' + bz.r.toFixed(1) + ' m)' : ''));
  check(G.inQuietZone(), 'standing by it puts the player in its quiet zone');
  { const was = G.isSurvival, at = (surv, t, per, top) => { G.isSurvival = () => surv; const v = G.growth(t, per, top); G.isSurvival = was; return v; };
    check(Math.abs(at(true, 60, 700, 2.2) - at(false, 60, 700, 2.2)) < 0.01, 'the first minutes are as hard in Survival as in Arcade');
    check(22 * at(true, 3600 * 5, 700, 2.2) < 50 && at(true, 3600, 700, 2.2) > 2, 'hours into Survival a walker still needs three hits to kill you');
    check(at(true, 3600 * 5, 420, 3.5) <= 3.5 && at(true, 1200, 420, 3.5) > 2.5, 'and takes at most three and a half times the bullets');
    check(at(false, 3600, 420, 3.5) > 9, 'Arcade keeps climbing'); }
  check(typeof G.onScreamerAlert(P.pos, P.pos) === 'number', 'a screamer call brings zombies in');
  await H.frames(30);
  check(H.errors.length === 0, 'no script errors (' + H.errors.length + ')' + (H.errors.length ? '\n' + H.errors.slice(0, 3).join('\n') : ''));
  console.log(fails.length ? '\nFAIL director' : '\nPASS director');
  process.exit(fails.length ? 1 : 0);
})();
