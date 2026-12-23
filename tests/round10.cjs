// Checks for round 10: realistic object placement (world generator 2). Crates, bales and rocks rest on the ground
// they stand on, nothing grows or stands in the river, on a road or on a building lot (this chunk's or a town
// block next door), trees grow in groves and stand on their trunks instead of being buried on banks, and saves
// remember their generator so a world made before round 10 loads exactly as it was.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };
const SPOTS = [[0, 0], [300, 120], [-400, 200], [600, -300], [-200, -500]];

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, DS = Z.Destruct;
  ok(W.GEN >= 2, `the world generator is version 2 or later (${W.GEN})`);

  const survey = (gen) => {
    G.newWorld(11, true, gen);
    const out = { props: [], chunks: new Map() };
    const seen = new Set();
    for (const [sx, sz] of SPOTS) {
      W.stream(sx, sz, 99);
      for (const c of W.chunks.values()) out.chunks.set(c.key, c);
      for (const d of DS.list) {
        if (d.building || !d.alive || seen.has(d)) continue;
        seen.add(d); out.props.push(d);
      }
    }
    return out;
  };

  // ---------------------------------------------------------------- generator 2
  const g2 = survey(2);
  ok(W.gen === 2, 'a new world is made with generator 2');
  const mine = g2.props.filter(d => ['crate', 'bale', 'rock', 'tree'].includes(d.kind));
  ok(mine.length > 500, `surveyed ${mine.length} crates, bales, rocks and trees around five places`);
  const chunkOf = (d) => g2.chunks.get(Math.round(d.x / W.CH) + ',' + Math.round(d.z / W.CH));
  let wet = 0, onLot = 0, steep = 0, floatC = 0, sunkC = 0, nC = 0;
  const ex = { wet: [], onLot: [], floatC: [] };
  for (const d of mine) {
    const c = chunkOf(d);
    if (W.waterAt(d.x, d.z) != null) { wet++; ex.wet.push(`${d.kind}@${d.x.toFixed(0)},${d.z.toFixed(0)}`); }
    if (c && Z.Town.covered(c, d.x, d.z)) { onLot++; ex.onLot.push(`${d.kind}@${d.x.toFixed(0)},${d.z.toFixed(0)}`); }
    if (d.kind === 'crate' || d.kind === 'bale') {
      const g = W.heightAt(d.x, d.z);
      if (d.y > g + 0.5) continue; // the top crate of a stack
      nC++;
      // the base's middle is at the ground (within 0.15 m), corners may only lift as far as the slope tips them
      if (d.y - g > 0.15) { floatC++; ex.floatC.push(`${d.kind} ${(d.y - g).toFixed(2)}m`); }
      if (g - d.y > 0.3) sunkC++;
      const sl = Math.hypot(W.heightAt(d.x + 1, d.z) - W.heightAt(d.x - 1, d.z), W.heightAt(d.x, d.z + 1) - W.heightAt(d.x, d.z - 1)) / 2;
      if (sl > 0.4) steep++;
    }
  }
  ok(wet === 0, `nothing placed stands in the water (${wet}: ${ex.wet.slice(0, 3).join(' ')})`);
  ok(onLot === 0, `nothing placed stands on a road or a building lot (${onLot}: ${ex.onLot.slice(0, 3).join(' ')})`);
  ok(nC > 40 && floatC === 0, `crates and bales sit on the ground (${floatC} of ${nC} lifted: ${ex.floatC.slice(0, 3).join(' ')})`);
  ok(sunkC === 0, `and none is buried (${sunkC})`);
  ok(steep === 0, `none is on a steep slope (${steep})`);

  // nothing (crate, bale, rock) inside a building from this chunk or the next
  let inB = 0; const exB = [];
  for (const d of mine) {
    if (d.kind === 'tree') continue;
    for (const col of (W.colsAt(d.x, d.z) || [])) if (col.destruct && col.destruct.building && col.y1 > d.y + 0.3 && col.y0 < d.y + 1) { inB++; exB.push(`${d.kind}@${d.x.toFixed(0)},${d.z.toFixed(0)}`); break; }
  }
  ok(inB === 0, `no crate, bale or rock is inside a building, including ones from the chunk next door (${inB}: ${exB.slice(0, 3).join(' ')})`);

  // props don't overlap each other (stacked crates aside)
  const solid = g2.props.filter(d => ['crate', 'bale', 'rock', 'wreck'].includes(d.kind));
  let over = 0;
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const a = solid[i], b = solid[j];
    if (a.kind === 'crate' && b.kind === 'crate') continue;
    if (a.kind === 'rock' && b.kind === 'rock') continue; // a cluster may touch
    const rr = (Math.min(a.w, a.d) + Math.min(b.w, b.d)) / 2 * 0.8;
    if (Math.hypot(a.x - b.x, a.z - b.z) < rr && Math.abs(a.y - b.y) < 1.5) over++;
  }
  ok(over === 0, `crates, bales, rocks and cars don't overlap (${over})`);

  // trees stand on their trunks and grow in groves
  const trees2 = mine.filter(d => d.kind === 'tree');
  const buried = (ts) => ts.filter(d => W.heightAt(d.x, d.z) - d.y > 0.6).length;
  const grove = (ts) => { let n = 0; for (const a of ts) if (ts.some(b => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 4.5)) n++; return n / Math.max(1, ts.length); };
  const b2 = buried(trees2), gr2 = grove(trees2);
  ok(b2 === 0, `no tree trunk is buried (${b2} of ${trees2.length})`);

  // ---------------------------------------------------------------- generator 1 stays as it was
  const g1 = survey(1);
  ok(W.gen === 1, 'a world asked for with generator 1 uses it');
  const trees1 = g1.props.filter(d => d.kind === 'tree');
  const gr1 = grove(trees1), b1 = buried(trees1);
  ok(gr2 > gr1 + 0.05, `trees grow in groves now: ${(gr2 * 100).toFixed(0)}% have a neighbour within 4.5 m, up from ${(gr1 * 100).toFixed(0)}%`);
  console.log(`       (generator 1 had ${b1} buried trunks)`);

  // ---------------------------------------------------------------- saves remember their generator
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  ok(W.gen === W.GEN, `a new run uses the newest generator (${W.gen})`);
  G.saveSurvival(0, true);
  const PR = Z.Prog, snap = PR.listSurvivalSaves()[0];
  ok(!!snap && snap.gen === W.GEN, `the save records its generator (${snap && snap.gen})`);
  if (snap) {
    const old = JSON.parse(JSON.stringify(snap)); delete old.gen; // a save from before round 10
    PR.saveSurvivalSlot(0, old);
    G.loadSurvival(0);
    await H.frames(30);
    ok(W.gen === 1, `a save from before round 10 loads its world with generator 1 (${W.gen})`);
  }
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round10 (${fails})` : 'PASS round10');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round10'); process.exit(1); });
