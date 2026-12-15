// Layout test: a seed must always build the same world. Saves keep only the seed and what the player built, so if
// the trees, rocks, buildings or colliders a seed makes ever change, old saves load into a different world.
// Builds the ground around two spots for one seed in one go, then again in small time slices (the way the game
// streams it while you walk), and checks both against each other and against tests/layout.expected.txt.
// Run: node tests/layout.cjs   (UPDATE_LAYOUT=1 writes a new expected hash, only for a change meant to move things)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
const SEED = 11, SPOTS = [[0, 0], [300, 120]];
const EXPECT = path.join(__dirname, 'layout.expected.txt');

(async () => {
  const H = makeHarness(); await H.boot();
  if (H.errors.length) { console.log('FAIL boot errors\n' + H.errors.join('\n')); process.exit(1); }
  const Z = H.Z, G = Z.Game, W = Z.World;
  const round = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
  const SKIP = new Set(['building', 'mesh', 'chunk', 'owner', 'cols', 'rec', 'uuid', 'id']); // back-links and random ids
  const clean = (o, depth = 0) => {
    if (o == null || typeof o !== 'object') return round(o);
    if (depth > 3) return '#';
    if (Array.isArray(o)) return o.map((x) => clean(x, depth + 1));
    const out = {};
    for (const k of Object.keys(o).sort()) { if (SKIP.has(k) || typeof o[k] === 'function') continue; out[k] = clean(o[k], depth + 1); }
    return out;
  };
  // Destructible props are baked into chunk meshes and only become their own objects when first hit (world.js,
  // bakeSleepers). The hash wakes them all first and leaves out the baked batches, so it sees every prop either way.
  const meshes = (o, acc) => {
    if (o.userData && (o.userData.shadowByBounds || o.userData.decor)) return; // baked batches; flowers and pebbles (own random numbers)
    const g = o.geometry && o.geometry.attributes && o.geometry.attributes.position;
    acc.push([o.type || '', round(o.position.x), round(o.position.y), round(o.position.z), round(o.rotation.y), o.material && o.material.name, g ? g.count : 0].join(','));
    for (const ch of o.children || []) meshes(ch, acc);
  };
  const build = (sliced) => {
    let st = SEED >>> 0; H.w.Math.random = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
    G.newWorld(SEED, true);
    for (const [x, z] of SPOTS) {
      if (sliced) H.withRealClock(() => { for (let i = 0; i < 3000; i++) W.stream(x, z, 1, 0.01); });
      W.stream(x, z, 99);
    }
    for (const d of Z.Destruct.list) if (d.wake) { const wake = d.wake; delete d.wake; wake(); }
    const h = crypto.createHash('md5');
    for (const k of [...W.chunks.keys()].sort()) {
      const c = W.chunks.get(k), acc = []; meshes(c.group, acc);
      h.update(k + '|' + JSON.stringify(clean(c.cols)) + JSON.stringify(clean(c.loot)) + JSON.stringify(clean(c.buildings)) + acc.sort().join(';'));
    }
    return W.chunks.size + ':' + h.digest('hex');
  };
  const whole = build(false), sliced = build(true);
  const fails = [];
  if (whole !== sliced) fails.push('building in slices made a different world (' + sliced + ') than building in one go (' + whole + ')');
  if (process.env.UPDATE_LAYOUT) { fs.writeFileSync(EXPECT, whole + '\n'); console.log('wrote', EXPECT, whole); }
  else if (!fs.existsSync(EXPECT)) fails.push('no ' + EXPECT + ' yet; run with UPDATE_LAYOUT=1 once');
  else { const want = fs.readFileSync(EXPECT, 'utf8').trim(); if (want !== whole) fails.push('seed ' + SEED + ' now builds a different world: ' + whole + ', expected ' + want); }
  if (H.errors.length) fails.push('script errors:\n' + H.errors.slice(0, 5).join('\n'));
  console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'PASS layout (' + whole + ')');
  process.exit(fails.length ? 1 : 0);
})();
