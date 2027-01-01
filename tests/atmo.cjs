// Checks for overhaul round 1 (physically based sky, height fog, lit clouds, eye adaptation).
// Part 1 runs the sky model on its own and checks that its colours behave like a real sky.
// Part 2 plays a day in the game with the new settings on and off and checks every value
// the renderer gets is a real number and that switching the settings works both ways.
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };
const finite = (...a) => a.every(Number.isFinite);

// ---------- part 1: the sky model alone
const ctx = { window: {}, Math };
ctx.window.Z = {}; ctx.Z = ctx.window.Z;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/atmo.js'), 'utf8'), ctx);
const A = ctx.Z.Atmo;
const sunAt = (tod) => { const ang = (tod - 0.25) * Math.PI * 2; const v = [Math.cos(ang) * 0.85, Math.sin(ang), 0.35]; const l = Math.hypot(...v); return v.map(x => x / l); };
const sky = (v, s) => { const l = Math.hypot(...v); return A.sky([0, 0, 0], v[0] / l, v[1] / l, v[2] / l, s[0], s[1], s[2]); };
console.log('sky model:');
let allFinite = true;
for (let t = 0; t < 1; t += 0.01) {
  const s = sunAt(t);
  for (const v of [[0, 1, 0], [1, 0, 0], [-1, 0.05, 0], [0, 0.3, 1], [s[0], s[1], s[2]], [0, -0.5, 1]]) if (!finite(...sky(v, s))) allFinite = false;
  if (!finite(...A.sunTransmittance([0, 0, 0], Math.max(0, s[1])))) allFinite = false;
}
ok(allFinite, 'every colour is a real number at every time of day');
const noon = sunAt(0.5), awayNoon = [-noon[0], 0.9, -noon[2]];
const z = sky(awayNoon, noon);
ok(z[2] > z[1] && z[1] > z[0], `noon sky overhead is blue (${z.map(x => x.toFixed(2))})`);
const hz = sky([-noon[0], 0.03, -noon[2]], noon);
ok(hz[0] + hz[1] + hz[2] > z[0] + z[1] + z[2] && hz[2] / hz[0] < z[2] / z[0], `noon horizon is brighter and paler than overhead (${hz.map(x => x.toFixed(2))})`);
ok(hz[1] > 0.3 && hz[1] < 1.4, 'noon horizon about as bright as the old hand-tuned sky (0.68 green)');
const ts = A.sunTransmittance([0, 0, 0], 0.03), tn = A.sunTransmittance([0, 0, 0], 0.95);
ok(ts[0] > ts[1] && ts[1] > ts[2], `low sun is orange-red (${ts.map(x => x.toFixed(3))})`);
ok(tn[0] > 0.8 && tn[2] > 0.6, `high sun is near white (${tn.map(x => x.toFixed(2))})`);
const night = sky([0, 1, 0], sunAt(0.0)), dusk = sky([0, 1, 0], sunAt(0.735)), day = sky([0, 1, 0], sunAt(0.6));
ok(night[0] + night[1] + night[2] < 1e-4, 'no sunlit sky at midnight (the night gradient takes over)');
ok(day[2] > dusk[2] && dusk[2] > night[2], 'the sky darkens through dusk into night');
const glow = sky([sunAt(0.74)[0], 0.04, sunAt(0.74)[2]], sunAt(0.74)), anti = sky([-sunAt(0.74)[0], 0.04, -sunAt(0.74)[2]], sunAt(0.74));
ok(glow[0] > anti[0] * 3, 'at sunset the sky glows near the sun');
// the shader text uses the same numbers as the JavaScript model
ok(/ATMO_R = vec3\(0\.04640/.test(A.GLSL) && /20\.0 \* Ts \* \(ins/.test(A.GLSL), 'shader and JavaScript share the same constants');

// ---------- part 2: in the game
(async () => {
  console.log('\nin the game:');
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {};
  G.P.hp = Math.max(G.P.hp, 100);
  ok(G.state === 'play' || G.state === 'menu', 'a run started (state ' + G.state + ')');
  const W = Z.World, r = G.renderer, U = W.sky.material.uniforms;
  const keep = () => { G.P.hp = Math.max(G.P.hp, 100); G.P.dead = false; if (G.state === 'menu') G.state = 'play'; };
  const bad = [];
  const sample = (label) => {
    const at = r._atmo || {};
    const nums = [U.uHorizon.value.r, U.uHorizon.value.g, U.uZenith.value.b, U.uSunLit.value.r, U.uAmbSky.value.b, U.uCloudOff.value.x,
      W.scene.fog.color.r, W.scene.fog.color.g, W.scene.fog.color.b, W.moon.color.r, W.moon.color.g, W.moon.color.b, W.hemi.color.b,
      at.baseY, at.mist, at.cx, at.cz, r.toneMappingExposure, G.adaptExp];
    if (!finite(...nums)) bad.push(label);
  };
  // run a full day quickly with the new settings on
  Z.Settings.data.physSky = true; Z.Settings.data.autoExposure = true; Z.Settings.apply();
  let mistSeen = 0, sunsetRed = 0, nightDark = 1, noonFog = null;
  for (let k = 0; k < 48; k++) {
    G.tod = k / 48; keep(); await H.frames(3); sample('tod ' + G.tod.toFixed(2));
    mistSeen = Math.max(mistSeen, r._atmo.mist || 0);
    if (Math.abs(G.tod - 0.729) < 0.011) sunsetRed = W.moon.color.r - W.moon.color.b;
    if (Math.abs(G.tod - 0.5) < 0.011) noonFog = W.scene.fog.color.clone();
    if (G.tod < 0.1) nightDark = Math.min(nightDark, W.scene.fog.color.r + W.scene.fog.color.g + W.scene.fog.color.b);
  }
  ok(bad.length === 0, 'every sky, fog, light and exposure value is a real number all day' + (bad.length ? ' (bad at ' + bad.slice(0, 4).join(', ') + ')' : ''));
  ok(U.uPhys.value === 1 && r._atmo.on === true, 'physical sky and height fog are on');
  ok(mistSeen > 0.05, 'morning mist builds around sunrise (' + mistSeen.toFixed(2) + ')');
  ok(sunsetRed > 0.35, 'sunlight turns warm near sunset (red minus blue ' + sunsetRed.toFixed(2) + ')');
  ok(noonFog && noonFog.b > noonFog.r && noonFog.b < 1.2, 'noon fog is a pale blue (' + (noonFog ? [noonFog.r, noonFog.g, noonFog.b].map(x => x.toFixed(2)) : '') + ')');
  ok(nightDark < 0.2, 'night fog stays dark (' + nightDark.toFixed(3) + ')');
  ok(G.post.autoExp === true, 'eye adaptation is on');
  // the eyes adapt on the card (post.js): the game only says how bright it should come out, and never reads the picture back
  const E = G.post.eye; G.tod = 0.5; keep(); await H.frames(2); const noon = E.target; G.tod = 0.0; keep(); await H.frames(2);
  ok(E.target < noon * 0.6 && E.lo < 0 && E.hi > 0 && E.hi < 1.4, 'nights are meant to come out darker than days (' + E.target.toFixed(2) + ' against ' + noon.toFixed(2) + '), and eyes only go so far');
  for (const f of ['post', 'game', 'engine_gl']) ok(!/getBufferSubData|readPixels/.test(require('fs').readFileSync(require('path').join(__dirname, '../public/js/' + f + '.js'), 'utf8').split('\n').filter(l => !/reading a dot back/.test(l)).join('\n')), f + '.js never waits for the card to hand a picture back while you play');
  // switch both settings off: the old sky and fixed exposure come back
  Z.Settings.data.physSky = false; Z.Settings.data.autoExposure = false; Z.Settings.apply();
  for (let k = 0; k < 8; k++) { G.tod = k / 8; keep(); await H.frames(3); sample('off ' + k); }
  ok(U.uPhys.value === 0 && r._atmo.on === false && G.post.autoExp === false, 'turning the settings off brings back the old sky and exposure');
  ok(bad.length === 0, 'values stay real numbers with the settings off');
  Z.Settings.data.physSky = true; Z.Settings.data.autoExposure = true; Z.Settings.apply();
  await H.frames(5);
  ok(H.errors.length === 0, 'no script errors (' + H.errors.length + ')' + (H.errors.length ? ': ' + H.errors[0] : ''));
  console.log(fails ? `\nFAIL atmo (${fails})` : '\nPASS atmo');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
