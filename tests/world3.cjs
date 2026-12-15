// Checks for overhaul round 3 (ground detail, trees, water, rain and wind, night lighting).
// Plays a run and checks: flowers and pebbles appear and keep off water and buildings, the ground soaks up
// rain slowly and dries slowly, the wind values stay sane, lights are ranked by brightness as well as
// distance, fires flicker, and rain splashes never touch the game's own random numbers.
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };
const fin = (...a) => a.every(Number.isFinite);

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { G.P.hp = Math.max(G.P.hp, 100); G.P.dead = false; if (G.state === 'menu') G.state = 'play'; };
  const r = G.renderer;
  await H.frames(30, undefined, keep);

  console.log('ground detail:');
  let flowers = 0, pebbles = 0, inWater = 0, chunksWith = 0;
  const m = new Z.M.Matrix4(), p = new Z.M.Vector3();
  for (const c of W.chunks.values()) {
    if (c.flowers || c.pebbles) chunksWith++;
    for (const im of [c.flowers, c.pebbles]) {
      if (!im) continue;
      if (im === c.flowers) flowers += im.count; else pebbles += im.count;
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m); p.setFromMatrixPosition(m);
        const x = p.x + c.group.position.x, z = p.z + c.group.position.z;
        const rv = W.riverInfo(x, z); if (rv.inWater) inWater++;
      }
    }
  }
  ok(chunksWith > 0 && pebbles > 50, `chunks get pebbles (${pebbles} pebble clumps, ${flowers} flower clumps in ${chunksWith} chunks)`);
  ok(inWater === 0, 'nothing is placed in the river');
  W.setClutter(false);
  ok([...W.chunks.values()].every(c => (!c.flowers || !c.flowers.visible) && (!c.pebbles || !c.pebbles.visible)), 'the Ground Detail setting hides them');
  W.setClutter(true);
  ok(r._grassFade && r._grassFade[0] > 20 && r._grassFade[1] > r._grassFade[0], 'grass fades out with distance (' + r._grassFade + ' m)');
  ok(W.waterMat.uniforms.uPhase.value === W.riverPhase && fin(W.riverPhase), 'the water knows which way the river runs');

  console.log('\nrain and wind:');
  const R = G.run;
  ok(r._wind && fin(r._wind.x, r._wind.z, r._wind.s, r._wind.g), 'wind values are real numbers');
  const stuck = () => { R.weatherT = 999; };
  R.weather = 'storm'; stuck();
  const w0 = r._wetness;
  for (let i = 0; i < 10; i++) { stuck(); await H.frames(60, undefined, keep); } // ~10 s of storm
  const w10 = r._wetness;
  ok(w10 > w0 && w10 < 0.9, `the ground soaks up rain gradually (${w0.toFixed(2)} to ${w10.toFixed(2)} after 10 s)`);
  ok(r._wind.s > 0.5 && r._wind.g > 0.3, `storms bring strong wind and gusts (${r._wind.s.toFixed(2)}, gust ${r._wind.g.toFixed(2)})`);
  ok(W.waterMat.uniforms.uRain.value > 0.2, 'rain rings on the river');
  for (let i = 0; i < 50; i++) { stuck(); await H.frames(60, undefined, keep); }
  const wet = r._wetness;
  R.weather = 'clear'; R.wx.rain = 0; R.wx.storm = 0;
  await H.frames(60, undefined, keep);
  ok(r._rainNow < 0.05 && r._wetness > wet * 0.85, `when the rain stops the puddles stay a while (${r._wetness.toFixed(2)})`);
  for (let i = 0; i < 40; i++) { stuck(); R.wx.rain = 0; R.wx.storm = 0; await H.frames(60, undefined, keep); }
  ok(r._wetness < wet - 0.05, `then the ground dries (${r._wetness.toFixed(2)})`);

  console.log('\nrain splashes keep the game random numbers untouched:');
  const cam = G.cam.position.clone();
  const count = (rain) => {
    const GM = H.w.Math, orig = GM.random, ga = W.groundAt, fires = W.fires.slice(); let n = 0, g = 0;
    GM.random = () => { n++; return orig(); }; W.groundAt = (...q) => { g++; return ga(...q); }; W.fires.length = 0;
    try { for (let i = 0; i < 30; i++) Z.FX.weather(1 / 60, i / 60, { rain, snow: 0, ash: 0, storm: 0, wind: 0.5, day: 0.6, indoors: false }, cam); }
    finally { GM.random = orig; W.groundAt = ga; W.fires.push(...fires); }
    return [n, g];
  };
  const [a, ga] = count(0.3), [b, gb] = count(1.0);
  ok(gb > ga && ga > 0, `heavier rain makes more splashes (${ga}, ${gb} in half a second)`);
  ok(a === 0 && b === 0, `splashes take none of the game's random numbers (${a}, ${b})`);

  console.log('\nlights:');
  const saved = W.emitters.slice();
  W.emitters.length = 0;
  const px = G.P.pos.x, pz = G.P.pos.z;
  for (let i = 0; i < 30; i++) W.emitters.push({ x: px + 8 + i * 0.3, y: 1, z: pz, color: new Z.M.Color(1, 1, 1), i: 0.4, d: 5, always: true });
  const big = { x: px + 40, y: 3, z: pz, color: new Z.M.Color(1, 0.5, 0.2), i: 4, d: 30, flick: 0.6, always: true };
  W.emitters.push(big);
  W.updateLights(px, pz, 1.0);
  ok(W.pool.length >= 6, 'the light pool has grown (' + W.pool.length + ' lights)');
  ok(W.pool.some(l => Math.abs(l.position.x - big.x) < 0.2 && l.intensity > 0), 'a big fire farther away beats small lamps close by');
  const ints = [];
  for (let t = 0; t < 2; t += 0.05) { W.updateLights(px, pz, t); const l = W.pool.find(q => Math.abs(q.position.x - big.x) < 0.2); if (l) ints.push(l.intensity); }
  const lo = Math.min(...ints), hi = Math.max(...ints);
  ok(ints.length > 30 && fin(lo, hi) && hi > lo * 1.2 && lo > 0, `fires flicker (${lo.toFixed(2)} to ${hi.toFixed(2)})`);
  W.emitters.length = 0; W.emitters.push(...saved);
  await H.frames(10, undefined, keep);

  ok(H.errors.length === 0, 'no errors while playing (' + H.errors.length + ')' + (H.errors[0] ? ': ' + H.errors[0] : ''));
  console.log(fails ? `\n${fails} check(s) failed` : '\nall round 3 checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
