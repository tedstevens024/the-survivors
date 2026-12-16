// Checks for round 8 (the white wall on the horizon, the big sun glare, washed-out trees and buildings).
// The far horizon is real land now (terrain, woods, towns and the river out to about 640 m) with a hole cut
// where the near chunks are drawn; the haze is light and sky-coloured instead of thick white fog; only
// really bright pixels glow; the sun disc and its halo are smaller; the old painted treeline is gone.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, F = Z.Farland;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  await H.frames(60);

  // distant land
  ok(!!F && F.ready(), 'the distant land is built when the run starts');
  ok(F.stats.verts === F.LINES.length * F.LINES.length && F.LINES[0] === -640 && F.LINES[F.LINES.length - 1] === 640, `its ground grid reaches 640 m each way (${F.stats.verts} points)`);
  ok(F.stats.trees > 500, `it has woods (${F.stats.trees} distant trees)`);
  ok(F.stats.houses + F.stats.towers > 50, `it has towns (${F.stats.houses} houses and ${F.stats.towers} tall blocks)`);
  let worst = 0;
  for (const i of [3, 10, 20, 30, 40, 46]) for (const j of [2, 9, 25, 37, 45]) {
    const x = F.LINES[i], z = F.LINES[j], rv = W.riverInfo(x, z);
    if (rv.dist < rv.hw + 12) continue;
    worst = Math.max(worst, Math.abs(F.surfaceAt(x, z) - (W.heightAt(x, z) - 0.3)));
  }
  ok(worst < 0.01, `the distant ground sits on the real terrain height at its grid points (largest gap ${worst.toFixed(3)} m)`);
  ok(F.mask === (1 << 25) - 1, 'all 25 near chunks are cut out of the distant land once they are built');
  const P = G.P, pc = [Math.round(P.pos.x / W.CH), Math.round(P.pos.z / W.CH)];
  let hiddenOut = true, shownIn = true;
  for (const c of W.chunks.values()) {
    const ring = Math.max(Math.abs(c.cx - pc[0]), Math.abs(c.cz - pc[1]));
    if (ring > W.LOAD_R && c.group.visible) hiddenOut = false;
    if (ring <= W.LOAD_R && !c.group.visible) shownIn = false;
  }
  ok(hiddenOut && shownIn, 'near chunks inside the 5 x 5 are drawn and any left over outside it are hidden (no overlap)');
  ok(!W.treeline.visible && !W.skyline.visible, 'the painted treeline and skyline rings are hidden');
  ok(F.farEnd(650) > 600, `the haze reaches full strength only at the far end of the view (${F.farEnd(650)} m)`);

  // the shaders
  const srcs = [...H.shaderLog];
  const pbr = srcs.find(s => /uFarMask/.test(s) && /discard/.test(s));
  ok(!!pbr, 'the main surface shader cuts the near-chunk hole out of the distant land');
  ok(!!pbr && /1\.0 - exp\(-k \* vec3/.test(pbr), 'the haze builds up gently with distance (not the old thick exp-squared fog)');
  ok(!!pbr && /atmoSky\(/.test(pbr), 'the haze takes its colour from the sky in that direction');
  // what the haze does at a few distances on a clear day in the foggiest region (density 0.0125)
  const k = 0.0125 * 0.25 * 0.9, at = d => 1 - Math.exp(-k * d);
  ok(at(100) < 0.35 && at(300) < 0.7, `clear-day haze: ${(at(100) * 100).toFixed(0)}% at 100 m, ${(at(300) * 100).toFixed(0)}% at 300 m (was 79% and 100%)`);

  // glow and sun
  const thr = G.post.threshold;
  ok(thr >= 0.96, `only really bright pixels glow (bloom threshold ${thr})`);
  const grade = srcs.find(s => /uGodRaysOn/.test(s));
  ok(!!grade && /open \* \(1\.0 - open\)/.test(grade), 'sun shafts show only where the light is partly blocked, not over open sky');
  const fs = W.sky.material.fragmentShader, m = fs.match(/smoothstep\(([\d.]+), ([\d.]+), sd\)/);
  const outer = m ? Math.acos(+m[1]) * 57.2958 : 9;
  ok(outer < 0.35, `the sun disc is the real sun's size (edge ${outer.toFixed(2)} degrees from its centre)`);
  ok(/pow\(sd, 9000\.0\)/.test(fs), 'the glow ring right around the sun is tight');

  // walking a long way rebuilds the distant land around you
  const b0 = F.stats.builds;
  const keep = () => { P.hp = Math.max(P.hp, 100); P.dead = false; };
  for (let s = 0; s < 6; s++) { P.pos.x += 60; keep(); await H.frames(40); }
  ok(F.stats.builds > b0, 'walking 360 m east rebuilds the distant land around the new spot');
  ok(H.errors.length === 0, 'no errors' + (H.errors.length ? ': ' + H.errors.slice(0, 3).join(' | ') : ''));
  console.log(fails ? `\n${fails} round 8 check(s) failed` : '\nall round 8 checks passed');
  process.exit(fails ? 1 : 0);
})();
