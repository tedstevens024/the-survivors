// Checks for round 7 (the sun was too big and too bright).
// The sun disc in the sky shader is under a degree across, the haze glow around it drops below
// the bloom threshold within a few degrees, and the bloom's bright pass caps very bright pixels so the
// sun can't smear across the screen.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, A = Z.Atmo;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  await H.frames(60);

  const fs = W.sky.material.fragmentShader;
  const m = fs.match(/smoothstep\(([\d.]+), ([\d.]+), sd\)/);
  ok(!!m, 'the sky shader draws a sun disc');
  if (m) {
    const outer = Math.acos(+m[1]) * 57.2958, inner = Math.acos(+m[2]) * 57.2958;
    ok(outer < 0.5 && inner > 0.2, `the sun is under a degree across (its edge runs from ${inner.toFixed(2)} to ${outer.toFixed(2)} degrees from its centre)`);
  }
  ok(!/pow\(sd, 8\.0\) \* 2\.2/.test(fs), 'the bright cloud edge near the sun is narrow');
  const lum = (o) => 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2];
  for (const el of [15, 45]) {
    const r = el * Math.PI / 180, sx = Math.cos(r), sy = Math.sin(r);
    const at = (deg) => { const q = (el + deg) * Math.PI / 180, o = [0, 0, 0]; A.sky(o, Math.cos(q), Math.sin(q), 0, sx, sy, 0); return lum(o); };
    ok(at(10) < 0.9 && at(0) < 1.8, `sun ${el} degrees up: the sky glow is ${at(0).toFixed(2)} at the sun and ${at(10).toFixed(2)} ten degrees away`);
  }
  ok(/min\(c\.rgb, vec3\(4\.0\)\)/.test(G.post.bright.material ? G.post.bright.material.fragmentShader : (G.post.bright.fragmentShader || '')), 'the bloom caps very bright pixels');
  ok(H.errors.length === 0, 'no errors' + (H.errors.length ? ': ' + H.errors.slice(0, 3).join(' | ') : ''));
  console.log(fails ? `\n${fails} round 7 check(s) failed` : '\nall round 7 checks passed');
  process.exit(fails ? 1 : 0);
})();
