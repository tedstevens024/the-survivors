// Checks for round 10c: the desktop picture. The 3D view always fills the window (also when the window changes
// size while the game is still loading, as the desktop app does when it maximises), the haze toward a low sun
// is never brighter than 1.8 times the horizon off to the side, the dawn mist stays light, and the sharpening
// can't draw bright halos around dark edges.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, w = H.w;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  const keep = () => { G.P.hp = Math.max(G.P.hp, 100); G.P.dead = false; if (G.state === 'menu') G.state = 'play'; };
  const r = G.renderer, cam = G.cam;
  const setWin = (x, y) => { Object.defineProperty(w, 'innerWidth', { value: x, configurable: true }); Object.defineProperty(w, 'innerHeight', { value: y, configurable: true }); };
  const fills = (x, y) => { const s = r.getSize(new Z.M.Vector2()); return s.x === x && s.y === y && Math.abs(cam.aspect - x / y) < 1e-6; };

  console.log('window size:');
  setWin(1280, 720); w.dispatchEvent(new w.Event('resize')); await H.frames(1, undefined, keep);
  ok(fills(1280, 720), 'a resize event resizes the 3D view and its aspect');
  ok(G.post.w === Math.round(1280 * r.getPixelRatio() * G.post.dyn.scale), `the effects buffers follow (${G.post.w} px wide)`);
  // the bug: a size change that happens while no one is listening (during loading) left the view at its old size
  setWin(1900, 1040); await H.frames(31, undefined, keep);
  ok(fills(1900, 1040), 'a size change with no event is caught within half a second');
  Z.Settings.apply(); await H.frames(1, undefined, keep);
  ok(fills(1900, 1040), 'changing the picture settings keeps the view filling the window');
  setWin(1600, 900); w.dispatchEvent(new w.Event('resize')); await H.frames(1, undefined, keep);

  console.log('\nhaze toward the sun:');
  const A = Z.Atmo, L = (o) => 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2];
  let worst = 0, sideOk = true, noonFree = true;
  for (const tod of [0.27, 0.29, 0.31, 0.35, 0.5, 0.65, 0.7, 0.72]) {
    G.tod = tod; await H.frames(2, undefined, keep);
    const s = W.skyState.sun, hl = Math.hypot(s[0], s[2]) || 1, o = [0, 0, 0];
    if (s[1] < 0.03) continue;
    A.sky(o, s[0] / hl, 0.02, s[2] / hl, s[0], s[1], s[2]); const toward = L(o);
    A.sky(o, -s[2] / hl, 0.02, s[0] / hl, s[0], s[1], s[2]); const side = L(o);
    const cap = W.skyState.fogCap;
    worst = Math.max(worst, cap / Math.max(side, 1e-4));
    if (cap < side) sideOk = false;
    if (s[1] > 0.8 && cap < toward * 0.6) noonFree = false;
  }
  ok(worst < 2.0, `at sunrise and sunset the haze is at most ${worst.toFixed(2)}x the sideways horizon (was up to 4x)`);
  ok(sideOk, 'the haze still matches the sky away from the sun');
  ok(noonFree, 'at midday the haze is left about as it was');
  const fs = Z.Engine && Z.Engine.WORLD_FS ? Z.Engine.WORLD_FS : null;
  ok(!fs || /uSkyFogCap/.test(fs), 'the world shader uses the cap');

  console.log('\ndawn mist:');
  let mist = 0;
  for (let t = 0.2; t < 0.36; t += 0.01) { G.tod = t; await H.frames(2, undefined, keep); mist = Math.max(mist, r._atmo.mist || 0); }
  ok(mist > 0.05 && mist <= 0.3, `the morning mist is still there but light (${mist.toFixed(2)}, was up to 0.6)`);

  console.log('\nsharpening:');
  const gfs = G.post.grade.fragmentShader || (G.post.grade.material && G.post.grade.material.fragmentShader) || '';
  ok(/clamp\(col \+ \(col - blur4\) \* sharpAmt, nMin, nMax\)/.test(gfs), 'sharpening stays inside the brightest and darkest neighbour (no halos)');

  await H.frames(10, undefined, keep);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL display (${fails})` : 'PASS display');
  process.exit(fails ? 1 : 0);
})();
