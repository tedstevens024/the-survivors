// Checks for round 11b: zones and roads (world generator 5). Towns are split into four zones by density, from a
// downtown core through a medium city and small towns out to the country, with no downtown block next to open
// country. Streets are dressed by zone: downtown has double yellow lines, zebra crossings, traffic signals and back
// alleys with dumpsters and a clear lane; a small town's Main Street has angled parking and shops along it; side
// streets hold homes; country roads are paved two-lane roads or gravel. Everywhere is worn: cracks with weeds,
// puddles, and utility poles with sagging lines, some leaning or down. Older generators are unchanged.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH;
  ok(W.GEN >= 5, `the world generator is version 5 or later (${W.GEN})`);

  // a world whose region has a city
  let seed = 11;
  for (let s = 11; s < 400; s++) { G.newWorld(s, true, 5); if (W.theme.hasCity) { seed = s; break; } }
  G.newWorld(seed, true, 5);
  console.log('zones (seed ' + seed + ', ' + W.theme.name + '):');
  const R = 26, count = {}, at = new Map();
  for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) { const inf = W.chunkInfo(cx, cz); count[inf.zone] = (count[inf.zone] || 0) + 1; at.set(cx + ',' + cz, inf); }
  ok(['bigcity', 'city', 'smalltown', 'country'].every(z => count[z] > 0), `all four zones appear (${Object.entries(count).map(([k, v]) => k + ' ' + v).join(', ')})`);
  let touch = 0, big = 0;
  for (const [k, inf] of at) if (inf.zone === 'bigcity') {
    big++; const [cx, cz] = k.split(',').map(Number);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = at.get((cx + dx) + ',' + (cz + dz)); if (n && n.zone === 'country') { touch++; break; } }
  }
  ok(big > 0 && touch / big < 0.25, `downtown fades out through the city and towns, rarely straight into country (${touch} of ${big} downtown blocks touch it)`);
  const kinds = { paved: 0, gravel: 0 };
  for (const inf of at.values()) if (inf.zone === 'country') { if (inf.roadEW) kinds[inf.ewKind]++; if (inf.roadNS) kinds[inf.nsKind]++; }
  ok(kinds.paved > 0 && kinds.gravel > 0, `country roads are paved or gravel (${kinds.paved} paved, ${kinds.gravel} gravel)`);

  // stream a sample of each zone
  const pick = (zone, test, n) => { const out = []; for (const [k, inf] of at) if (inf.zone === zone && test(inf)) { out.push(k.split(',').map(Number)); if (out.length >= n) break; } return out; };
  const load = (list) => { const got = []; for (const [cx, cz] of list) { W.stream(cx * CH, cz * CH, 99); const c = W.chunks.get(cx + ',' + cz); if (c) got.push(c); } return got; };
  const down = load(pick('bigcity', () => true, 4));
  const towns = load(pick('smalltown', i => i.mainEW || i.mainNS, 3));
  const side = load(pick('smalltown', i => !i.mainEW && !i.mainNS, 3).concat(pick('city', i => !i.mainEW && !i.mainNS, 3)));
  const country = load(pick('country', i => i.roadEW || i.roadNS, 6));
  const kitSum = (cs, k) => cs.reduce((a, c) => a + (c.roadKit ? c.roadKit[k] : 0), 0);

  console.log('\ndowntown:');
  ok(down.length >= 3 && down.every(c => c.zone === 'bigcity'), `downtown blocks built (${down.length})`);
  ok(kitSum(down, 'signals') >= 2 * down.length, `traffic signals at every downtown crossing (${kitSum(down, 'signals')})`);
  ok(kitSum(down, 'zebras') >= 4 * down.length && kitSum(down, 'doubleLine') >= down.length, `zebra crossings and double yellow lines (${kitSum(down, 'zebras')}, ${kitSum(down, 'doubleLine')})`);
  ok(kitSum(down, 'poles') === 0, 'no wooden utility poles downtown (the lines run underground)');
  const blds = down.flatMap(c => c.buildings);
  ok(blds.length > 0 && blds.every(b => b.floors >= 3), `downtown buildings stand three floors or more (${blds.map(b => b.floors).join(' ')})`);
  const du = {}; for (const b of blds) du[b.use] = (du[b.use] || 0) + 1;
  ok((du.office || 0) + (du.apartment || 0) + (du.store || 0) >= blds.length * 0.6 && !du.house, `offices, apartments and stores, no houses (${Object.entries(du).map(([k, v]) => k + ' ' + v).join(', ')})`);
  const al = down.flatMap(c => c.alleys || []);
  ok(al.length >= 3 * down.length - 2, `back alleys round the downtown blocks (${al.length})`);
  let laneBad = 0, laneN = 0;
  for (const c of down) for (const a of c.alleys || []) for (let t = -13; t <= 13; t += 1.3) {
    if (Math.abs(t) < 6.5) continue;
    const x = a.ew ? c.ox + t : a.at + (a.at > c.ox ? 0.55 : -0.55), z = a.ew ? a.at + (a.at > c.oz ? 0.55 : -0.55) : c.oz + t, y = W.heightAt(x, z), p = new Z.M.Vector3(x, y, z);
    laneN++; if (W.pushOut(p, 0.35, y + 0.05, 1.7, 0.3)) laneBad++;
  }
  ok(laneN > 0 && laneBad === 0, `the lane down each alley is clear (${laneBad} of ${laneN} points blocked)`);

  console.log('\nsmall town and side streets:');
  ok(kitSum(towns, 'bays') > 0, `angled parking on Main Street (${kitSum(towns, 'bays')} bays)`);
  const mainB = towns.flatMap(c => c.buildings).filter(b => b.front === 'main');
  const mainShops = mainB.filter(b => b.use === 'store' || b.use === 'office').length;
  ok(mainB.length > 0 && mainShops >= mainB.length * 0.55, `Main Street is mostly shops and offices (${mainShops} of ${mainB.length})`);
  const sideB = side.flatMap(c => c.buildings).filter(b => b.front === 'side');
  const homes = sideB.filter(b => b.use === 'house' || b.use === 'apartment').length;
  ok(sideB.length > 0 && homes === sideB.length, `side streets are homes (${homes} of ${sideB.length})`);
  ok(sideB.every(b => b.floors <= 2), 'homes are one or two floors');

  console.log('\nworn roads:');
  const all = down.concat(towns, side, country);
  ok(kitSum(all, 'cracks') > all.length * 2, `cracks across the roads (${kitSum(all, 'cracks')})`);
  ok(all.filter(c => c.weeds && c.weeds.length > 10).length >= all.length * 0.8, `weeds in the cracks and along the kerbs (${all.map(c => (c.weeds || []).length).join(' ')})`);
  ok(kitSum(all, 'puddles') > 0, `standing water (${kitSum(all, 'puddles')} puddles)`);
  const polesOut = towns.concat(side, country);
  ok(kitSum(polesOut, 'poles') >= polesOut.length && kitSum(polesOut, 'wires') > 0, `utility poles and lines outside downtown (${kitSum(polesOut, 'poles')} poles, ${kitSum(polesOut, 'wires')} wire runs)`);
  // poles over a wider stretch: some lean, a few are down
  let lean = 0, dn = 0, poles = 0;
  for (const inf of at.values()) if ((inf.zone === 'country' || inf.zone === 'smalltown') && poles < 140) {
    if (!(inf.roadEW || inf.roadNS)) continue;
    W.stream(inf.cx * CH, inf.cz * CH, 99); const c = W.chunks.get(inf.cx + ',' + inf.cz);
    if (c && c.roadKit) { lean += c.roadKit.leaning; dn += c.roadKit.down; poles += c.roadKit.poles; }
  }
  ok(lean > 0 && dn > 0 && lean + dn < poles * 0.35, `most poles stand, some lean and a few are down (${lean} leaning, ${dn} down, of ${poles})`);

  console.log('\ndoors:');
  let doorBad = 0, doorN = 0;
  for (const c of all) for (const b of c.buildings) {
    const d = b.doors && b.doors[0]; if (!d) continue;
    const y = W.groundAt(d.x, d.z, W.heightAt(d.x, d.z) + 1.2);
    doorN++; if (W.pushOut(new Z.M.Vector3(d.x, y, d.z), 0.3, y + 0.05, 1.6, 0.35)) doorBad++;
  }
  ok(doorN > 0 && doorBad <= Math.max(1, doorN * 0.05), `nothing new stands in front of the doors (${doorBad} of ${doorN})`);

  console.log('\nolder worlds:');
  G.newWorld(seed, true, 4);
  let z4 = 0; for (let cx = -8; cx <= 8; cx++) for (let cz = -8; cz <= 8; cz++) if (W.chunkInfo(cx, cz).zone) z4++;
  ok(z4 === 0, `a world made with generator 4 has no zones, so old saves keep their layout (${z4})`);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round11b (${fails})` : 'PASS round11b');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round11b (crash)'); process.exit(1); });
