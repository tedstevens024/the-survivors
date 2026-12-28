// Checks for overhaul round 2 (dynamic resolution, quality presets, TAA, softer shadows).
// Plays a run with TAA on and off, checks the camera nudge never leaks into the game's own camera,
// steps dynamic resolution with made-up frame times, and checks the presets and shadow settings.
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, S = Z.Settings;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { G.P.hp = Math.max(G.P.hp, 100); G.P.dead = false; if (G.state === 'menu') G.state = 'play'; };
  const P = G.post, r = G.renderer, cam = G.cam;

  console.log('defaults:');
  ok(S.data.taa === true && S.data.dynRes === true, 'TAA and dynamic resolution are on by default');
  ok(P.taaOn === true && P.dyn.on === true, 'the settings reach the renderer');
  ok(P.grade.uniforms.uFxaaOn.value === 0, 'FXAA is skipped while TAA is on');

  console.log('\nTAA:');
  const before = cam.projectionMatrix.elements.slice();
  const jits = new Set(); let leaked = false, badJit = false;
  for (let i = 0; i < 40; i++) {
    await H.frames(1, undefined, keep);
    jits.add(P._jit);
    const pe = cam.projectionMatrix.elements;
    if (Math.abs(pe[8] - before[8]) > 1e-9 || Math.abs(pe[9] - before[9]) > 1e-9) leaked = true;
    if (!(r._noiseFrame >= 0 && r._noiseFrame < 8)) badJit = true;
  }
  ok(!leaked, 'the sub-pixel nudge is taken off the camera after every frame');
  ok(jits.size === 8 && !badJit, 'the nudge cycles through 8 positions');
  ok(P.taaRT[0].width === P.sceneRT.width && P.taaRT[1].height === P.sceneRT.height, 'history buffers match the scene size');
  ok(P._taaReset === false, 'history is kept between frames');
  const T = P.taa.uniforms;
  ok(T.uInvVP.value.elements.every(Number.isFinite) && T.uPrevVP.value.elements.every(Number.isFinite), 'reprojection matrices are real numbers');
  S.data.taa = false; S.apply(); await H.frames(2, undefined, keep);
  ok(P.taaOn === false && P._taaReset === true && r._noiseFrame === 0, 'turning TAA off stops the nudge and drops history');
  ok(P.grade.uniforms.uFxaaOn.value === 1, 'FXAA comes back when TAA is off');
  S.data.taa = true; S.apply(); await H.frames(3, undefined, keep);

  console.log('\ndynamic resolution:');
  const fullW = P.w;
  const PF = H.Z.Perf; PF.gpuMs = 22; // the card is what holds things up
  for (let i = 0; i < 120; i++) P.updateDynRes(30); // 3.6 s of slow frames
  ok(P.dyn.scale < 1 && P.dyn.scale >= 0.6, 'slow frames lower the resolution (scale ' + P.dyn.scale + ')');
  ok(P.w < fullW && P.taaRT[0].width === P.w, 'the scene and history buffers shrink with it');
  for (let i = 0; i < 1000; i++) P.updateDynRes(40);
  ok(Math.abs(P.dyn.scale - 0.6) < 1e-9, 'it never goes below 60%');
  const low = P.dyn.scale; PF.gpuMs = 5;
  for (let i = 0; i < 300; i++) P.updateDynRes(10); // 3 s of fast frames, too soon after a drop
  ok(P.dyn.scale === low, 'it waits a while after a drop before going back up');
  for (let i = 0; i < 3000; i++) P.updateDynRes(10);
  ok(P.dyn.scale === 1 && P.w === fullW, 'steady fast frames bring it back to full');
  for (let i = 0; i < 600; i++) P.updateDynRes(40); ok(P.dyn.scale === 1, 'slow frames that are not the card\'s doing leave the picture sharp');
  PF.gpuMs = -1; // a card whose time can't be measured: a step down that buys nothing is taken back
  let least = 1; for (let i = 0; i < 400; i++) { P.updateDynRes(40); least = Math.min(least, P.dyn.scale); } ok(least < 1 && P.dyn.scale === 1, `without a clock on the card it tries a step (${least}) and takes it back when nothing got faster`);
  P.dyn.hold = 0; for (let i = 0; i < 900; i++) P.updateDynRes(8 + 26 * P.dyn.scale * P.dyn.scale); ok(P.dyn.scale <= 0.7, `and keeps going when each step helps (${P.dyn.scale})`); for (let i = 0; i < 4000; i++) P.updateDynRes(10); ok(P.dyn.scale === 1, 'and comes back');
  for (let i = 0; i < 200; i++) P.updateDynRes(1000);
  ok(P.dyn.scale === 1, 'pauses and tab switches are ignored');
  P.dyn.hold = 0; for (let i = 0; i < 120; i++) P.updateDynRes(30);
  S.data.dynRes = false; S.apply(); P.updateDynRes(16);
  ok(P.dyn.scale === 1 && P.w === fullW, 'turning it off restores full resolution');
  S.data.dynRes = true; S.apply();

  console.log('\nshadows and presets:');
  S.data.shadows = 'ultra'; S.apply();
  ok(r._softShadows === true && Z.World.moon.shadow.mapSize.x === 4096, 'Ultra shadows: 4096 map, softer edges');
  S.data.shadows = 'low'; S.apply();
  ok(r._softShadows === false && Z.World.moon.shadow.mapSize.x === 1024, 'Low shadows: 1024 map, plain edges');
  S.applyPreset('low');
  ok(S.data.taa === false && S.data.shadows === 'low' && S.data.ssr === false && P.taaOn === false, 'the Low preset turns heavy effects off');
  S.applyPreset('ultra');
  ok(S.data.taa === true && S.data.shadows === 'ultra' && r._softShadows === true && P.taaOn === true, 'the Ultra preset turns everything on');
  S.applyPreset('nonsense');
  ok(S.data.shadows === 'ultra', 'an unknown preset changes nothing');
  await H.frames(30, undefined, keep);

  const taaSrc = [...H.shaderLog].some(src => /uPrevVP/.test(src));
  ok(H.errors.length === 0, 'no errors while playing (' + H.errors.length + ')' + (H.errors[0] ? ': ' + H.errors[0] : ''));
  ok(taaSrc, 'the TAA shader was handed to WebGL (tests/shaders.cjs compiles it)');
  console.log(fails ? `\n${fails} check(s) failed` : '\nall round 2 checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
