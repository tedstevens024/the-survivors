// Checks for round 11g (world generator 11): street and yard props. Sidewalks get fire hydrants, trash cans,
// newspaper boxes, benches, mailboxes, parking meters and bus shelters by zone, some downtown fronts get
// scaffolding, homes get yard things (grills, bins, swing sets, clotheslines, propane tanks, dog houses, a car on
// blocks), and country roads get mailboxes at the gates, mile markers and culverts. Loose props are physical, none
// stands in the road or in front of a door, and older generators have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH;
  ok(W.GEN >= 11 && !!Z.StreetProps, `the world generator is version 11 or later, with street props (${W.GEN})`);
  let seed = 11; for (let s = 11; s < 300; s++) { G.newWorld(s, true, 11); if (W.theme.hasCity) { seed = s; break; } }
  G.newWorld(seed, true, 11);
  const R = 24, byZone = { bigcity: [], city: [], smalltown: [], country: [] };
  for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) { const inf = W.chunkInfo(cx, cz); if (byZone[inf.zone] && byZone[inf.zone].length < 22) byZone[inf.zone].push(inf); }
  const standable = (x, z, y) => { const yy = y != null ? y : W.groundAt(x, z, W.heightAt(x, z) + 1.4), p = new Z.M.Vector3(x, yy, z); W.pushOut(p, 0.3, yy + 0.05, 1.6, 0.35); return Math.hypot(p.x - x, p.z - z) < 0.31; };
  const kinds = {}, T = { shelters: 0, scaffolds: 0, yard: 0, country: 0, doors: 0, doorBad: 0, inRoad: 0, props: 0 };
  const names = new Set(['Fire Hydrant', 'Trash Can', 'Newspaper Box', 'Bench', 'Mailbox', 'Parking Meter', 'Grill', 'Propane Tank', 'Dog House', 'Mile Marker']);
  const perZone = {};
  for (const [zone, list] of Object.entries(byZone)) {
    perZone[zone] = {};
    for (const inf of list) {
      W.stream(inf.cx * CH, inf.cz * CH, 99);
      const c = W.chunks.get(inf.cx + ',' + inf.cz); if (!c || !c.propKit) continue;
      const k = c.propKit; T.shelters += k.shelters; T.scaffolds += k.scaffolds; T.yard += k.yard; T.country += k.country;
      for (const [n, v] of Object.entries(k.kinds)) { kinds[n] = (kinds[n] || 0) + v; perZone[zone][n] = (perZone[zone][n] || 0) + v; }
      for (const b of c.buildings) { const d = (b.doors || [])[0]; if (!d || b.key !== c.key) continue; T.doors++; if (!standable(d.x, d.z) || !standable(d.inside[0], d.inside[1], b.base + 0.1)) { T.doorBad++; console.log('    blocked', b.use, c.key); } }
      // loose props: registered as physical things, and none on the roadway
      if (Z.Destruct && Z.Destruct.list) for (const d of Z.Destruct.list) {
        if (d.chunk !== c || !names.has(d.name)) continue; T.props++;
        const lx = d.x - c.ox, lz = d.z - c.oz, half = (inf.zone === 'country' ? 3.0 : 3.6);
        if ((inf.roadEW && Math.abs(lz) < half) || (inf.roadNS && Math.abs(lx) < half)) { T.inRoad++; console.log('    in the road', d.name, c.key, lx.toFixed(1), lz.toFixed(1)); }
      }
    }
  }
  for (const [zone, k] of Object.entries(perZone)) console.log(`  ${zone}: ` + Object.entries(k).map(([n, v]) => n + ' ' + v).join(', '));
  console.log(`  bus shelters ${T.shelters}, scaffolds ${T.scaffolds}, yard things ${T.yard}, by country roads ${T.country}`);
  const city = perZone.bigcity, med = perZone.city;
  ok(['hydrant', 'bin', 'newsbox', 'bench', 'meter'].every(n => (city[n] || 0) + (med[n] || 0) > 0), 'hydrants, trash cans, newspaper boxes, benches and parking meters on city sidewalks');
  ok(T.shelters > 0, `bus shelters on the main streets (${T.shelters})`);
  ok(T.scaffolds > 0, `scaffolding on some downtown fronts (${T.scaffolds})`);
  ok(T.yard > 20 && ['grill', 'bin'].every(n => kinds[n]), `homes have things in their yards (${T.yard})`);
  ok((perZone.country.postbox || 0) + (perZone.smalltown.postbox || 0) > 0 && T.country > 0, `mailboxes, mile markers and culverts along country roads (${T.country})`);
  ok(T.props > 50, `loose props are physical things you can knock about (${T.props})`);
  ok(T.inRoad === 0, `none stands in the road (${T.inRoad})`);
  ok(T.doors > 30 && T.doorBad === 0, `none blocks a door (${T.doors - T.doorBad} of ${T.doors})`);

  console.log('\nolder worlds:');
  G.newWorld(seed, true, 10);
  const inf0 = byZone.bigcity[0] || byZone.city[0]; W.stream(inf0.cx * CH, inf0.cz * CH, 99);
  const c0 = W.chunks.get(inf0.cx + ',' + inf0.cz);
  ok(c0 && !c0.propKit, 'a world made with generator 10 has none of this');
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round11g (${fails})` : 'PASS round11g');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round11g (crash)'); process.exit(1); });
