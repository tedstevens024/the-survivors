// Checks for round 11c, step 2 (world generator 7): more of the country. Fire lookouts you can climb to the cab,
// ranger stations, bunkers dug into mounds, greenhouses, smokehouses, sawmills, electrical substations, piers with
// boathouses on the river, and covered bridges where country roads cross it. Generator 6 has none of these.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH, C = Z.Country;
  ok(W.GEN >= 7, `the world generator is version 7 or later (${W.GEN})`);
  G.newWorld(11, true, 7);
  const R = 30, at = [], count = {};
  for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) { const inf = W.chunkInfo(cx, cz); if (inf.country) { at.push(inf); count[inf.country.kind] = (count[inf.country.kind] || 0) + 1; } }
  ok(C.KINDS7.every(k => count[k] > 0), `every kind appears (${Object.entries(count).map(([k, v]) => k + ' ' + v).join(', ')})`);
  ok(at.filter(i => i.country.kind === 'ranger').every(i => i.biome === 'forest' && (i.roadEW || i.roadNS)), 'ranger stations stand in the woods by a road');
  ok(at.filter(i => i.country.kind === 'pier').every(i => Math.abs(i.cx * CH - W.riverCenterX(i.cz * CH)) < 14), 'piers are on the river');

  const clear = (x, z, y) => { const yy = y != null ? y : W.groundAt(x, z, W.heightAt(x, z) + 1.4); return !W.pushOut(new Z.M.Vector3(x, yy, z), 0.3, yy + 0.05, 1.6, 0.35); };
  const T = {};
  const each = (kind, n, fn) => { let k = 0; for (const inf of at) if (inf.country.kind === kind && k < n) { W.stream(inf.cx * CH, inf.cz * CH, 99); const c = W.chunks.get(inf.cx + ',' + inf.cz); if (c && c.country) { k++; fn(c); } } return k; };

  console.log('\nlookouts:');
  T.towers = 0; T.climbed = 0; T.blocked = 0;
  each('lookout', 3, c => {
    const t = c.country.tower; if (!t) return; T.towers++;
    // walk up: along the foot of each flight to its top, step by step, feet following the ground under them
    const S = 2.0, run = 2 * S + 0.6;
    const loc = [];
    for (let i = 0; i < 4; i++) {
      const sx = [-(S + 0.6), 0, S + 0.6, 0][i], sz = [0, S + 0.6, 0, -(S + 0.6)][i], sign = [1, 1, -1, -1][i];
      for (let k = 0; k <= 16; k++) { const a = (k / 16 - 0.5) * run * sign; loc.push(i % 2 === 0 ? [sx, a] : [a, sz]); }
    }
    loc.push([-(S + 0.7), -(S + 0.6)], [-(S + 0.7), -1.0], [-(S + 0.3), -1.6], [-1.0, -1.6]);
    // the tower's own frame: x and z turned by its theta (a quarter turn)
    const th2 = t.theta != null ? t.theta : 0, cs = Math.cos(th2), sn = Math.sin(th2);
    let y = W.groundAt(t.x + loc[0][0] * cs + loc[0][1] * sn, t.z - loc[0][0] * sn + loc[0][1] * cs, W.heightAt(t.x, t.z) + 1.0), maxStep = 0, bad = 0;
    for (const [lx, lz] of loc) {
      const x = t.x + lx * cs + lz * sn, z = t.z - lx * sn + lz * cs, g = W.groundAt(x, z, y);
      maxStep = Math.max(maxStep, g - y); y = g;
      if (W.pushOut(new Z.M.Vector3(x, y, z), 0.25, y + 0.05, 1.6, 0.35)) bad++;
    }
    if (y > t.top - 0.3 && maxStep < 0.6) T.climbed++;
    if (bad) { T.blocked++; console.log('    tower', c.key, 'path blocked at', bad, 'points, reached', y.toFixed(2), 'of', t.top.toFixed(2)); }
  });
  ok(T.towers > 0 && T.climbed === T.towers, `you can climb the stairs to the cab of every lookout (${T.climbed} of ${T.towers})`);
  ok(T.blocked === 0, `nothing blocks the way up (${T.blocked})`);

  console.log('\nbunkers, ranger stations, substations:');
  const door = (b, y) => { const d = b.doors[0]; return clear(d.x, d.z) && clear(d.inside[0], d.inside[1], y != null ? y : b.base + 0.1); };
  T.bunkers = 0; T.bunkerIn = 0;
  each('bunker', 2, c => { for (const b of c.buildings.filter(b => b.kind === 'bunker')) { T.bunkers++; if (door(b)) T.bunkerIn++; } });
  ok(T.bunkers > 0 && T.bunkerIn === T.bunkers, `you can walk into the bunkers (${T.bunkerIn} of ${T.bunkers})`);
  T.rangers = 0; T.rangerIn = 0; T.flag = 0;
  each('ranger', 2, c => { for (const b of c.buildings.filter(b => b.use === 'ranger')) { T.rangers++; if (door(b)) T.rangerIn++; } if (c.country.parts.includes('flagpole')) T.flag++; });
  ok(T.rangers > 0 && T.rangerIn === T.rangers && T.flag === T.rangers, `ranger stations, with a flagpole, walk-in (${T.rangerIn} of ${T.rangers})`);
  T.subs = 0; T.subIn = 0; T.fence = 0;
  each('substation', 2, c => {
    const b = c.country.compound; if (!b) return; T.subs++; if (door(b)) T.subIn++;
    const cs = Math.cos(b.theta), sn = Math.sin(b.theta), x = b.x + 6 * cs, z = b.z - 6 * sn; if (!clear(x, z)) T.fence++;
  });
  ok(T.subs > 0 && T.subIn === T.subs, `substations: through the gate (${T.subIn} of ${T.subs})`);
  ok(T.fence === T.subs, 'and the fence keeps you out elsewhere');

  console.log('\nsmaller places:');
  const parts = (kind, part, n) => { let got = 0, of = 0; each(kind, n, c => { of++; if (c.country.parts.includes(part)) got++; }); return [got, of]; };
  const [gh, ghn] = parts('greenhouse', 'greenhouse', 2); ok(ghn > 0 && gh === ghn, `greenhouses (${gh} of ${ghn})`);
  const [sm, smn] = parts('sawmill', 'sawmill', 2); ok(smn > 0 && sm === smn, `sawmills (${sm} of ${smn})`);
  let smoke = 0; each('homestead', 4, c => { if (c.country.parts.includes('smokehouse')) smoke++; });
  ok(smoke > 0, `smokehouses behind homesteads (${smoke} of 4)`);

  console.log('\nthe river:');
  T.piers = 0; T.onDeck = 0;
  each('pier', 3, c => {
    const p = c.country.pier; if (!p) return; T.piers++;
    const end = p.x1, g = W.groundAt(end, p.z, p.deckY + 0.5), rv = W.riverInfo(end, p.z);
    if (Math.abs(g - (p.deckY + 0.06)) < 0.1 && rv.waterY < p.deckY) T.onDeck++;
  });
  ok(T.piers > 0 && T.onDeck === T.piers, `you can stand at the end of each pier, over the water (${T.onDeck} of ${T.piers})`);
  // covered bridges: find a country road crossing the river
  let br = null;
  for (let cz = -R; cz <= R && !br; cz++) {
    const rx = W.riverCenterX(cz * CH), cx = Math.round(rx / CH), inf = W.chunkInfo(cx, cz);
    if (!inf.roadEW || inf.biome === 'town' || inf.biome === 'city') continue;
    W.stream(cx * CH, cz * CH, 99); const c = W.chunks.get(cx + ',' + cz); if (c && c.coveredBridge) br = c.coveredBridge;
  }
  ok(!!br, 'covered bridges where country roads cross the river');
  if (br) {
    let through = 0, n = 0; for (let t = -0.4; t <= 0.4; t += 0.1) { const x = br.x + t * br.len; n++; if (clear(x, br.z, br.deckY)) through++; }
    ok(through === n, `you can walk or drive straight through (${through} of ${n})`);
    ok(!clear(br.x, br.z + 4.1, br.deckY + 1.5), 'and its walls keep you on the deck');
  }

  console.log('\nolder worlds:');
  G.newWorld(11, true, 6);
  let old = 0; for (let cx = -12; cx <= 12; cx++) for (let cz = -12; cz <= 12; cz++) { const inf = W.chunkInfo(cx, cz); if (inf.country && !C.KINDS.includes(inf.country.kind)) old++; }
  ok(old === 0, `a world made with generator 6 has none of the new kinds (${old})`);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round11c2 (${fails})` : 'PASS round11c2');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round11c2 (crash)'); process.exit(1); });
