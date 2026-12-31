// Building mode test: starts Survival, turns building mode on and checks the ghost piece, the "not enough materials"
// refusal, placing a foundation deck (it costs materials and counts as built), turning it, demolishing it, and turning
// building mode off. Fails on any script error. Run: node tests/build.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot();
  const Z = H.Z, G = Z.Game, B = Z.Base;
  const fails = [], check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails.push(what); };
  G.noLock = true; G.setMode({ id: 'arcade' }); G.startRun({ seed: 4242 }); // (Survival builds with builder.js: tests/building.cjs)
  // the run starts with the helicopter drop; wait until the player is on the ground
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  check(!(Z.Heli && Z.Heli.inCabin()), 'the player is out of the helicopter');
  const P = G.P, b = G.build;
  const inScene = (o) => { let f = false; G.scene.traverse((x) => { if (x === o) f = true; }); return f; };
  // empty the backpack's building materials so the first try is refused
  for (const it of G.pack.items.slice()) if (it.id === 'planks' || it.id === 'nails') G.pack.remove(it);
  G.test.setLook(P.yaw, -0.35);
  G.toggleBuild(true);
  check(b.on && b.def === B.DEFS[0], 'building mode turns on with the first piece selected (' + (b.def && b.def.id) + ')');
  const found = B.byId.foundation;
  G.selectBuild(found);
  check(b.def === found && b.ghost && inScene(b.ghost), 'selecting the foundation deck puts its ghost in the scene');
  G.test.stepN(3);
  const dist = Math.hypot(b.x - P.pos.x, b.z - P.pos.z);
  check(dist > 0.8 && dist < 7.5, 'the ghost sits in front of the player (' + dist.toFixed(2) + ' m)');
  check(b.ghost.position.x === b.x && b.ghost.position.z === b.z, 'the ghost mesh follows the aim point');
  check(!b.ok && b.reason === 'Not enough materials', 'with no planks the piece is refused (' + b.reason + ')');
  const n0 = B.list.length;
  check(G.placeBuild() === false && B.list.length === n0, 'placing without materials does nothing');
  // give materials and place
  for (let i = 0; i < 4; i++) G.pack.place('planks');
  for (let i = 0; i < 2; i++) G.pack.place('nails');
  // the landing spot can have a tree or the helicopter in front; turn until a clear spot is in view
  for (let i = 0; i < 16; i++) { G.test.setLook(P.yaw + i * Math.PI / 8, -0.35); G.test.stepN(3); if (b.ok) break; }
  check(b.ok, 'with materials the spot is buildable' + (b.ok ? '' : ' (' + b.reason + ')'));
  const have0 = G.have(), built0 = G.test.run().structuresBuilt;
  const placed = G.placeBuild();
  check(placed === true && B.list.length === n0 + 1, 'places the foundation deck (' + B.list.length + ' pieces)');
  const have1 = G.have();
  check((have0.planks - (have1.planks || 0)) + (have0.nails - (have1.nails || 0)) >= 3, 'placing uses up its materials');
  check(G.test.run().structuresBuilt === built0 + 1, 'the run counts the piece as built');
  // turning with R
  const y0 = b.yaw;
  H.tap('KeyR');
  check(Math.abs(b.yaw - y0 - Math.PI / 2) < 1e-6, 'turning the piece adds a quarter turn');
  // demolish the piece just placed: aim at it
  const s = B.list[B.list.length - 1];
  b.aimStruct = s; b.x = s.x; b.y = s.y; b.z = s.z;
  G.demolishBuild();
  G.test.stepN(2);
  check(!B.list.includes(s), 'demolishing removes the piece (' + B.list.length + ' left)');
  const ghost = b.ghost;
  G.toggleBuild(false);
  check(!b.on && !b.ghost && !inScene(ghost), 'turning building mode off removes the ghost');
  await H.frames(30);
  check(H.errors.length === 0, 'no script errors (' + H.errors.length + ')' + (H.errors.length ? '\n' + H.errors.slice(0, 3).join('\n') : ''));
  console.log(fails.length ? '\nFAIL build' : '\nPASS build');
  process.exit(fails.length ? 1 : 0);
})();
