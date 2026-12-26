// Baked props test: destructible trees, rocks, crates and bales are baked into a few meshes per chunk and become
// their own object again on the first hit. Checks that each one is out of the chunk until hit, that leaves keep the
// sway height they had in their own tree, that a hit tree hides its part of the batch and comes back where it stood,
// and that felling and breaking still work. Run: node tests/sleepers.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, DS = Z.Destruct;
  const fails = [], check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails.push(what); };
  // Trees now sleep as instances in the woods' own batches (trees.js, tested in trees.cjs). The older way, baking them
  // into the chunk, is still what runs where that can't, so it is what this test looks at.
  if (Z.Trees) Z.Trees.on = false;
  G.newWorld(11, true); W.stream(0, 0, 99);
  const inside = (root, o) => { for (let p = o; p; p = p.parent) if (p === root) return true; return false; };
  const sleepers = DS.list.filter((d) => d.wake);
  const kinds = {}; for (const d of sleepers) kinds[d.kind] = (kinds[d.kind] || 0) + 1;
  check(sleepers.length > 40 && kinds.tree > 10, 'props are baked (' + JSON.stringify(kinds) + ')');
  check(sleepers.every((d) => !inside(d.chunk.group, d.meshes[0])), 'baked props are not in the chunk as their own objects');
  const batches = []; for (const c of W.chunks.values()) for (const m of c.group.children) if (m.userData.shadowByBounds) batches.push(m);
  const leafBatches = batches.filter((m) => m.material._canopyWind);
  check(leafBatches.length > 0 && leafBatches.every((m) => m.geometry.attributes.swayH && m.geometry.attributes.swayH.count === m.geometry.attributes.position.count), 'leaf batches carry a sway height for every vertex');
  // the sway heights of one tree's leaves are the heights its own leaf mesh had
  const tree = sleepers.find((d) => d.kind === 'tree' && d.meshes[0].children.some((m) => m.material._canopyWind));
  const leafMesh = tree.meshes[0].children.find((m) => m.material._canopyWind);
  const lp = leafMesh.geometry.index ? leafMesh.geometry.toNonIndexed().attributes.position : leafMesh.geometry.attributes.position;
  const batch = leafBatches.find((m) => m.parent === tree.chunk.group && m.material === leafMesh.material);
  let found = false;
  if (batch) {
    const sh = batch.geometry.attributes.swayH.array;
    for (let s = 0; s + lp.count <= sh.length && !found; s++) {
      let same = true; for (let i = 0; i < lp.count && same; i += 7) if (Math.abs(sh[s + i] - lp.getY(i)) > 1e-5) same = false;
      if (same) found = true;
    }
  }
  check(found, 'a tree\'s leaves keep their own heights for the wind sway');
  // a hit wakes the tree: it goes back into the chunk where it stood, and its part of the batch is hidden
  const before = batch.geometry.attributes.position.version, wp0 = new Z.M.Vector3();
  const obj = tree.meshes[0]; obj.updateMatrixWorld(true); obj.getWorldPosition(wp0);
  DS.damage(tree, 1, null, null, {});
  const wp1 = new Z.M.Vector3(); obj.updateMatrixWorld(true); obj.getWorldPosition(wp1);
  check(!tree.wake && inside(tree.chunk.group, obj), 'the first hit puts the tree back into the chunk');
  check(wp0.distanceTo(wp1) < 1e-4, 'the tree stands where it stood (moved ' + wp0.distanceTo(wp1).toFixed(6) + ' m)');
  check(batch.geometry.attributes.position.version > before, 'its part of the leaf batch is hidden');
  for (let i = 0; i < 40 && tree.alive; i++) DS.damage(tree, 400, null, new Z.M.Vector3(1, 0, 0), { harvest: true });
  check(!tree.alive && DS.falling.some((f) => f.obj === obj), 'the tree can be felled and falls');
  for (let i = 0; i < 120; i++) DS.update ? DS.update(1 / 60) : null;
  const rock = sleepers.find((d) => d.kind === 'rock' && d.alive);
  if (rock) { for (let i = 0; i < 40 && rock.alive; i++) DS.damage(rock, 400, null, null, { harvest: true }); check(!rock.alive && !inside(rock.chunk.group, rock.meshes[0]), 'a rock can be broken and is gone'); }
  const crate = sleepers.find((d) => d.kind === 'crate' && d.alive);
  if (crate) { for (let i = 0; i < 40 && crate.alive; i++) DS.damage(crate, 400, null, null, {}); check(!crate.alive, 'a crate can be broken'); }
  check(H.errors.length === 0, 'no script errors (' + H.errors.length + ')' + (H.errors.length ? '\n' + H.errors.slice(0, 3).join('\n') : ''));
  console.log(fails.length ? '\nFAIL sleepers' : '\nPASS sleepers');
  process.exit(fails.length ? 1 : 0);
})();
