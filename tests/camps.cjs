// Checks for round 10b, phase 4: faction camps (world generator 4). Some town and city blocks are held by raiders,
// survivors or the militia, each faction with its own range of head counts. A camp's size follows its head count (one,
// two or four lots), its yard is walled with that faction's barricades and has a gate toward the street and a clear
// way from the gate to the building's door, tents or containers, a cook fire, and a watchtower from six people up.
// Its people live there. Worlds made with older generators have no camps, so old saves keep their layout.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot(); H.Z.Camps.SPREAD = 0; // every camp lived in, as this test needs (tests/spread.cjs checks how far apart they are)
  const Z = H.Z, G = Z.Game, W = Z.World, NP = Z.NPCs, CP = Z.Camps;
  ok(W.GEN >= 4 && !!CP, `the world generator is version 4 or later, with camps (${W.GEN})`);

  const survey = (gen, want = 8) => {
    G.newWorld(11, true, gen);
    const camps = new Map(), CH = W.CH;
    outer: for (let rr = 0; rr < 45; rr++) for (let i = -rr; i <= rr; i++) for (const [cx, cz] of [[i, -rr], [i, rr], [-rr, i], [rr, i]]) {
      const inf = W.chunkInfo(cx, cz);
      if (inf.biome !== 'town' && inf.biome !== 'city') continue;
      if (gen >= 4 && !inf.camp) continue;
      W.stream(cx * CH, cz * CH, 99);
      for (const c of W.chunks.values()) if (c.camp && !camps.has(c.key)) {
        camps.set(c.key, { c, camp: c.camp, people: NP.units.filter(u => u.camp === c.key && u.alive), blds: c.buildings.filter(b => b.camp) });
      }
      if (camps.size >= want || (gen < 4 && rr > 12)) break outer;
    }
    return [...camps.values()];
  };
  const camps = survey(4);
  ok(camps.length >= 6, `found ${camps.length} camps`);
  const facs = new Set(camps.map(k => k.camp.faction));
  ok(facs.size >= 2, `held by different factions (${[...facs].join(', ')})`);
  ok(camps.every(k => { const [lo, hi] = CP.FACTIONS[k.camp.faction].heads; return k.camp.heads >= lo && k.camp.heads <= hi; }), `each camp's size is in its faction's range (${camps.map(k => k.camp.faction[0] + k.camp.heads).join(' ')})`);
  ok(new Set(camps.map(k => k.camp.heads)).size >= 3, 'camps hold different numbers of people');
  ok(camps.every(k => k.blds.length <= CP.lotsFor(k.camp.heads) && k.blds.length >= 1), `bigger camps take more of the block (${camps.map(k => k.camp.heads + ':' + k.blds.length).join(' ')})`);
  ok(camps.every(k => k.people.length >= k.camp.heads - 1 && k.people.every(u => u.faction === k.camp.faction)), `their people live there (${camps.map(k => k.people.length + '/' + k.camp.heads).join(' ')})`);
  ok(camps.every(k => k.c.campFire), 'every camp has a cook fire');
  ok(camps.filter(k => k.camp.heads >= 6).every(k => k.c.campTower), 'camps of six or more have a watchtower');

  console.log('\nthe way in:');
  let gateBlocked = 0, laneBlocked = 0, n = 0;
  for (const k of camps) for (const b of k.blds) {
    const g = b.campGate; if (!g) continue; n++;
    const y = W.heightAt(g.x, g.z), p = new Z.M.Vector3(g.x, y, g.z);
    if (W.pushOut(p, 0.4, y, 1.7, 0.0)) gateBlocked++;
    const d = b.doors && b.doors[0];
    if (d) for (let s = 1; s < 8; s++) {
      const x = g.x + (d.x - g.x) * s / 8, z = g.z + (d.z - g.z) * s / 8, yy = W.groundAt(x, z, W.heightAt(x, z) + 1.5), q = new Z.M.Vector3(x, yy, z);
      if (W.pushOut(q, 0.3, yy + 0.05, 1.6, 0.0)) { laneBlocked++; console.log('    blocked at', s, 'of 8 in', k.c.key); break; }
    }
  }
  const nb = camps.reduce((a, k) => a + k.blds.length, 0);
  ok(n === nb, `every camp lot has a gate toward the street (${n} of ${nb})`);
  ok(gateBlocked === 0, `the gate is open (${gateBlocked} blocked)`);
  ok(laneBlocked === 0, `and the way from the gate to the door is clear (${laneBlocked} blocked)`);

  console.log('\nolder worlds:');
  G.newWorld(11, true, 3);
  let marked = 0, towns = 0;
  for (let cx = -30; cx <= 30; cx++) for (let cz = -30; cz <= 30; cz++) { const inf = W.chunkInfo(cx, cz); if (inf.biome === 'town' || inf.biome === 'city') { towns++; if (inf.camp) marked++; } }
  const tc = [...camps.map(k => k.c.key)][0].split(',').map(Number);
  W.stream(tc[0] * W.CH, tc[1] * W.CH, 99);
  const oc = W.chunks.get(tc.join(','));
  ok(marked === 0 && !!oc && !oc.camp && !oc.buildings.some(b => b.camp), `a world made with generator 3 has no camps, so old saves keep their layout (${marked} of ${towns} blocks; the block that holds a camp in a new world is plain)`);

  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL camps (${fails})` : 'PASS camps');
  process.exit(fails ? 1 : 0);
})();
