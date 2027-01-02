// Layout test: a seed must always build the same world. Saves keep only the seed and what the player built, so if
// the trees, rocks, buildings or colliders a seed makes ever change, old saves load into a different world.
// Builds the ground around two spots for one seed in one go, then again in small time slices (the way the game
// streams it while you walk), and checks both against each other and against tests/layout.expected.txt.
// Each world generator version (W.GEN; saves remember theirs) has its own line in the expected file: a save made with
// version 1 must still load into exactly the same world after round 10 brought version 2.
// Run: node tests/layout.cjs   (UPDATE_LAYOUT=1 writes new expected hashes, only for a change meant to move things
// in the newest version; never change an older version's line)
// 2026-12-29: every line was written anew once (UPDATE_LAYOUT=all) when floating props and wrong solid shapes were fixed in
// old worlds too. Compared thing by thing before (8 generators, 25 blocks each): nothing is gone, loot and buildings are
// where they were; boulders by houses stand on the ground, and lying things are solid where they lie (moved 0.6 m at most).
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
const SEED = 11, SPOTS = [[0, 0], [300, 120]];
const EXPECT = path.join(__dirname, 'layout.expected.txt');

(async () => {
  const H = makeHarness(); await H.boot();
  if (H.errors.length) { console.log('FAIL boot errors\n' + H.errors.join('\n')); process.exit(1); }
  const Z = H.Z, G = Z.Game, W = Z.World;
  require('./old/shapes.cjs')(Z); // cars, boulders and rubble got new shapes in round 13; the old ones stand in for them here
  W.plainBreaks = true; // the loose bricks and splinters along broken walls came in round 13 too
  W.M.ceiling = null; // round 13 gave ceilings their own surface (buildings.js); without it they are one with the slab above, as when the hashes were made
  if (Z.Furn) Z.Furn.on = false; // furniture and room surfaces got new shapes in polish 1 (furniture.js); tests/furniture.cjs checks that nothing moved with them
  W.M.road = W.M.paintW; // polish 2 gave painted lines on roads a worn surface of their own
  if (Z.StreetProps) Z.StreetProps.on = false; if (Z.Wild) Z.Wild.on = false; // so did street props and fallen logs; tests/props.cjs checks that nothing moved with them
  W.M.rut = null; // polish 3 gave the wheel ruts of gravel roads a surface of their own (they were turned earth)
  W.plainBales = true; // straw bales got shapes of their own in polish 5, in the same places
  W.tubesLit = 0.5; W.M.tubeGlass = W.M.lampGlass; W.M.tubeOff = W.M.lampOff; // and fewer ceiling panels glow, on a surface of their own; which panel hangs where did not change
  const round = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
  const SKIP = new Set(['building', 'mesh', 'chunk', 'owner', 'cols', 'rec', 'uuid', 'id',
    'visualMat', 'at0', 'walk']); // (walk: what a floor sounds like underfoot)
  // (at0: where it stood at first, said twice) back-links and random ids; and how a thing's surface looks, which may improve without moving anything
  const clean = (o, depth = 0) => {
    if (o == null || typeof o !== 'object') return round(o);
    if (depth > 3) return '#';
    if (Array.isArray(o)) return o.map((x) => clean(x, depth + 1));
    const out = {};
    for (const k of Object.keys(o).sort()) { if (SKIP.has(k) || typeof o[k] === 'function') continue; out[k] = clean(o[k], depth + 1); }
    return out;
  };
  // The block under a stair lane stood under its low half until round 11i (so no stairs could be walked up). Moving it to
  // the high half is a repair, not a new layout, so those blocks are left out of the hash.
  // Trees and bushes got new shapes in overhaul 9 (trees.js) without moving: each says how many corners it had before.
  // Destructible props are baked into chunk meshes and only become their own objects when first hit (world.js,
  // bakeSleepers). The hash wakes them all first and leaves out the baked batches, so it sees every prop either way.
  const meshes = (o, acc) => {
    if (o.userData && (o.userData.shadowByBounds || o.userData.decor)) return; // baked batches; flowers and pebbles (own random numbers)
    const g = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    acc.push([o.type || '', round(o.position.x), round(o.position.y), round(o.position.z), round(o.rotation.y), o.material && o.material.name, o.userData && o.userData.layoutCount != null ? o.userData.layoutCount : g ? g.count : 0].join(','));
    for (const ch of o.children || []) meshes(ch, acc);
  };
  const build = (sliced, gen) => {
    let st = SEED >>> 0; H.w.Math.random = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
    G.newWorld(SEED, true, gen);
    for (const [x, z] of SPOTS) {
      if (sliced) H.withRealClock(() => { for (let i = 0; i < 3000; i++) W.stream(x, z, 1, 0.01); });
      W.stream(x, z, 99);
    }
    for (const d of Z.Destruct.list) if (d.wake) { const wake = d.wake; delete d.wake; wake(); }
    const h = crypto.createHash('md5');
    for (const k of [...W.chunks.keys()].sort()) {
      const c = W.chunks.get(k), acc = []; meshes(c.group, acc);
      h.update(k + '|' + JSON.stringify(clean(c.cols.filter(q => !q.stairBlock))) + JSON.stringify(clean(c.loot)) + JSON.stringify(clean(c.buildings)) + acc.sort().join(';'));
    }
    return W.chunks.size + ':' + h.digest('hex');
  };
  const fails = [], got = [];
  const want = fs.existsSync(EXPECT) ? fs.readFileSync(EXPECT, 'utf8').trim().split('\n') : [];
  for (let gen = 1; gen <= (process.env.LAYOUT_MAX ? +process.env.LAYOUT_MAX : W.GEN); gen++) {
    if (process.env.LAYOUT_FROM && gen < +process.env.LAYOUT_FROM) { got.push(want[gen - 1]); continue; } // while working on the newest one
    const whole = build(false, gen), sliced = build(true, gen);
    got.push(whole);
    if (whole !== sliced) fails.push('generator ' + gen + ': building in slices made a different world (' + sliced + ') than building in one go (' + whole + ')');
    if (!process.env.UPDATE_LAYOUT || (gen < W.GEN && process.env.UPDATE_LAYOUT !== 'all')) {
      if (!want[gen - 1]) fails.push('no expected hash for generator ' + gen + ' yet; run with UPDATE_LAYOUT=1 once');
      else if (want[gen - 1] !== whole) fails.push('seed ' + SEED + ' with generator ' + gen + ' now builds a different world: ' + whole + ', expected ' + want[gen - 1]);
    }
  }
  if (process.env.UPDATE_LAYOUT && !fails.length) { fs.writeFileSync(EXPECT, got.join('\n') + '\n'); console.log('wrote', EXPECT, got.join(' ')); }
  if (H.errors.length) fails.push('script errors:\n' + H.errors.slice(0, 5).join('\n'));
  console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'PASS layout (' + got.join(', ') + ')');
  process.exit(fails.length ? 1 : 0);
})();
