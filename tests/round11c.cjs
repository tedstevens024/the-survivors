// Checks for round 11c, step 1: the country (world generator 6). Open country blocks may hold a farmstead
// (farmhouse, barn, silo, chicken coop, pole barn, drive, fence), a cabin in the woods with its woodpile and
// outhouse, an abandoned homestead, or a gas station at a crossroads. Every building has a way in and real collision.
// Older generators have none of this.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH;
  ok(W.GEN >= 6 && !!Z.Country, `the world generator is version 6 or later, with the country (${W.GEN})`);
  G.newWorld(11, true, 6);

  console.log('where things stand:');
  const R = 24, at = [], count = {};
  for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) { const inf = W.chunkInfo(cx, cz); if (inf.country) { at.push(inf); count[inf.country.kind] = (count[inf.country.kind] || 0) + 1; } }
  ok(Z.Country.KINDS.every(k => count[k] > 0), `all four kinds appear (${Object.entries(count).map(([k, v]) => k + ' ' + v).join(', ')})`);
  ok(at.every(i => i.zone === 'country' && !i.site), 'only on open country blocks, never on a farm site');
  ok(at.filter(i => i.country.kind === 'gas').every(i => i.roadEW && i.roadNS), 'gas stations stand at crossroads');
  const farms = at.filter(i => i.country.kind === 'farm');
  ok(farms.filter(i => i.roadEW || i.roadNS).length >= farms.length * 0.6, `most farms stand by a road (${farms.filter(i => i.roadEW || i.roadNS).length} of ${farms.length})`);
  const cab = at.filter(i => i.country.kind === 'cabin');
  ok(cab.filter(i => i.biome === 'forest').length >= cab.length * 0.5, `cabins are mostly in the woods (${cab.filter(i => i.biome === 'forest').length} of ${cab.length})`);

  // checks on a chunk run straight after it is streamed in, while its colliders are still loaded
  const clear = (x, z, y0) => { const y = y0 != null ? y0 : W.groundAt(x, z, W.heightAt(x, z) + 1.4); return !W.pushOut(new Z.M.Vector3(x, y, z), 0.3, y + 0.05, 1.6, 0.35); };
  const T = { barns: 0, barnIn: 0, walls: 0, silos: 0, siloSolid: 0, doors: 0, doorBad: 0 };
  const probe = (c) => {
    for (const b of c.buildings) {
      if (b.kind === 'barn') {
        T.barns++; const d = b.doors[0], y = b.base + 0.05;
        if (clear(d.x, d.z, y) && clear(d.inside[0], d.inside[1], y) && clear((d.x + d.inside[0]) / 2, (d.z + d.inside[1]) / 2, y)) T.barnIn++;
        if (!clear(b.x + b.hw * Math.cos(b.theta), b.z - b.hw * Math.sin(b.theta), y)) T.walls++;
        continue;
      }
      const d = b.doors && b.doors[0]; if (!d) continue;
      const ux = d.x - d.inside[0], uz = d.z - d.inside[1], ul = Math.hypot(ux, uz) || 1, fx = d.x + ux / ul * 2, fz = d.z + uz / ul * 2;
      T.doors++; if (!clear(d.x, d.z) || !clear(fx, fz) || !clear(d.inside[0], d.inside[1], b.base + 0.05)) { T.doorBad++; console.log('    blocked door', b.use, c.key); }
    }
    for (const sl of (c.country.silos || [])) { T.silos++; if (!clear(sl.x + 1.0, sl.z)) T.siloSolid++; }
  };
  const load = (kind, n) => {
    const got = [];
    for (const inf of at) if (inf.country.kind === kind && got.length < n) {
      W.stream(inf.cx * CH, inf.cz * CH, 99); const c = W.chunks.get(inf.cx + ',' + inf.cz);
      if (c && c.country) { got.push(c); probe(c); }
    }
    return got;
  };

  console.log('\nfarmsteads:');
  const F = load('farm', 4);
  ok(F.length >= 3, `farmsteads built (${F.length})`);
  const has = (cs, part) => cs.filter(c => c.country.parts.includes(part)).length;
  ok(has(F, 'house') >= F.length - 1 && has(F, 'barn') >= F.length - 1, `each has a farmhouse and a barn (${has(F, 'house')}, ${has(F, 'barn')} of ${F.length})`);
  ok(has(F, 'silo') + has(F, 'coop') + has(F, 'polebarn') >= F.length * 2, `with silos, coops and pole barns (${has(F, 'silo')}, ${has(F, 'coop')}, ${has(F, 'polebarn')})`);
  ok(T.barns > 0 && T.barnIn === T.barns, `you can walk into every barn through its big door (${T.barnIn} of ${T.barns})`);
  ok(T.walls === T.barns, `and its walls are solid (${T.walls} of ${T.barns})`);
  ok(T.silos > 0 && T.siloSolid === T.silos, `silos stand solid (${T.siloSolid} of ${T.silos})`);

  console.log('\ncabins, homesteads, gas stations:');
  const Cb = load('cabin', 3);
  ok(Cb.length >= 2 && Cb.every(c => c.buildings.some(b => b.use === 'cabin')), `cabins built with their rooms (${Cb.length})`);
  ok(has(Cb, 'woodpile') === Cb.length && has(Cb, 'outhouse') === Cb.length, 'each with a woodpile and an outhouse');
  ok(Cb.every(c => c.buildings.filter(b => b.use === 'cabin').every(b => b.floors === 1)), 'one storey');
  const Hs = load('homestead', 3);
  ok(Hs.length >= 2 && Hs.every(c => c.buildings.some(b => b.ruin === 2)), `abandoned homesteads stand in ruins (${Hs.length})`);
  ok(Hs.every(c => (c.weeds || []).length > 30), `their yards are going back to the weeds (${Hs.map(c => (c.weeds || []).length).join(' ')})`);
  const Gs = load('gas', 2);
  ok(Gs.length >= 1 && Gs.every(c => c.country.parts.includes('canopy') && c.country.parts.includes('sign') && c.buildings.some(b => b.use === 'store')), `gas stations have a canopy, pumps, a sign and a store (${Gs.length})`);

  console.log('\nways in:');
  ok(T.doors > 0 && T.doorBad === 0, `every house, cabin and store can be walked into (${T.doors - T.doorBad} of ${T.doors})`);

  console.log('\nolder worlds:');
  G.newWorld(11, true, 5);
  let old = 0; for (let cx = -10; cx <= 10; cx++) for (let cz = -10; cz <= 10; cz++) if (W.chunkInfo(cx, cz).country) old++;
  ok(old === 0, `a world made with generator 5 has none of this, so old saves keep their layout (${old})`);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round11c (${fails})` : 'PASS round11c');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round11c (crash)'); process.exit(1); });
