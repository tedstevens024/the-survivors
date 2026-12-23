// Checks for round 11f (world generator 10): the big city. Downtown holds bodegas, department stores, banks,
// pharmacies, laundromats, pawn shops, fast food, hospitals, brownstones, housing projects and lofts among the
// offices and apartments, each furnished for what it is. Some blocks give a lot to a parking garage, whose ramps
// climb from deck to deck, or to a construction site, whose plank ramp climbs into the steel frame. Older
// generators have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH;
  ok(W.GEN >= 10 && !!Z.CityBig, `the world generator is version 10 or later, with the big city (${W.GEN})`);
  let seed = 11; for (let s = 11; s < 300; s++) { G.newWorld(s, true, 10); if (!W.theme.hasCity) continue; let n = 0; for (let cx = -20; cx <= 20; cx++) for (let cz = -20; cz <= 20; cz++) if (W.chunkInfo(cx, cz).zone === 'bigcity') n++; if (n > 60) { seed = s; break; } }
  G.newWorld(seed, true, 10);
  const R = 26, big = [];
  for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) { const inf = W.chunkInfo(cx, cz); if (inf.zone === 'bigcity') big.push(inf); }
  console.log(`seed ${seed}: ${big.length} big-city blocks`);
  const standable = (x, z, y) => { const yy = y != null ? y : W.groundAt(x, z, W.heightAt(x, z) + 1.4), p = new Z.M.Vector3(x, yy, z); W.pushOut(p, 0.3, yy + 0.05, 1.6, 0.35); return Math.hypot(p.x - x, p.z - z) < 0.31; };
  const uses = {}, kinds = {}, marks = {}, T = { doors: 0, doorBad: 0, gates: 0, gateBad: 0, rampBad: 0, ramps: 0, decks: 0 };
  let streamed = 0;
  for (const inf of big) {
    if (streamed > 60) break;
    const want = Z.CityBig.plan({ cx: inf.cx, cz: inf.cz }, inf);
    if (!want && streamed > 30) continue;
    W.stream(inf.cx * CH, inf.cz * CH, 99); streamed++;
    const c = W.chunks.get(inf.cx + ',' + inf.cz); if (!c) continue;
    if (c.landmark) marks[c.landmark.kind] = (marks[c.landmark.kind] || 0) + 1;
    for (const b of c.buildings) {
      uses[b.use] = (uses[b.use] || 0) + 1;
      for (const rm of b.rooms || []) kinds[rm.kind] = (kinds[rm.kind] || 0) + 1;
      const d = (b.doors || [])[0]; if (!d) continue;
      T.doors++; if (!standable(d.x, d.z) || !standable(d.inside[0], d.inside[1], b.base + 0.1)) { T.doorBad++; console.log('    blocked', b.use, c.key); }
    }
    for (const p of (c.landmark ? c.landmark.parts : [])) {
      for (const d of p.doors || []) { T.gates++; if (!standable(d.x, d.z) || !standable(d.inside[0], d.inside[1], p.base + 0.15)) { T.gateBad++; console.log('    way in blocked', p.kind, c.key); } }
      // walk each ramp: the ground under you rises steadily from its foot to its head, and nothing stands in the way
      const walk = (a, b, y0, y1) => {
        T.ramps++; let bad = 0;
        for (let i = 0; i <= 10; i++) {
          const t = i / 10, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, want = y0 + (y1 - y0) * t, g = W.groundAt(x, z, want + 0.45);
          if (Math.abs(g - want) > 0.4 || !standable(x, z, g)) bad++;
        }
        if (bad) { T.rampBad++; console.log('    ramp', p.kind, c.key, bad + ' bad steps'); }
      };
      if (p.kind === 'garage') {
        const [d0, d1, d2] = p.decks;
        walk(p.ramp0[0], p.ramp0[1], d0 + (d1 - d0) * 0.05, d0 + (d1 - d0) * 0.95);
        walk(p.ramp1[0], p.ramp1[1], d1 + (d2 - d1) * 0.05, d1 + (d2 - d1) * 0.95);
        T.decks++;
      }
      if (p.kind === 'construction') { walk(p.ramp[0], p.ramp[1], p.base + 0.25 + (p.deck - p.base - 0.25) * 0.1, p.base + 0.25 + (p.deck - p.base - 0.25) * 0.9); T.decks++; }
    }
  }
  console.log('  uses: ' + Object.entries(uses).map(([k, v]) => k + ' ' + v).join(', '));
  console.log('  rooms: ' + Object.entries(kinds).map(([k, v]) => k + ' ' + v).join(', '));
  const want = ['bodega', 'department', 'bank', 'pharmacy', 'laundromat', 'pawn', 'fastfood', 'hospital'];
  ok(want.filter(u => uses[u]).length >= 6, `bodegas, department stores, banks, pharmacies, laundromats, pawn shops, fast food and hospitals downtown (${want.map(u => uses[u] || 0).join(', ')})`);
  ok(['dept', 'laundry', 'pawn', 'bank', 'ward'].filter(k => kinds[k]).length >= 4, 'each furnished for what it is');
  ok(['brownstone', 'projects', 'loft'].every(u => uses[u]), `brownstones, housing projects and lofts (${['brownstone', 'projects', 'loft'].map(u => uses[u] || 0).join(', ')})`);
  ok(T.doors > 30 && T.doorBad === 0, `you can walk into the buildings (${T.doors - T.doorBad} of ${T.doors})`);
  console.log('\nlandmarks: ' + Object.entries(marks).map(([k, v]) => k + ' ' + v).join(', '));
  ok(marks.garage && marks.construction, 'parking garages and construction sites');
  ok(T.gates > 0 && T.gateBad === 0, `you can walk in at the front of each (${T.gates - T.gateBad} of ${T.gates})`);
  ok(T.ramps > 0 && T.rampBad === 0, `every ramp climbs smoothly from deck to deck (${T.ramps - T.rampBad} of ${T.ramps})`);

  console.log('\nolder worlds:');
  G.newWorld(seed, true, 9);
  let old = 0; for (let cx = -14; cx <= 14; cx++) for (let cz = -14; cz <= 14; cz++) { const inf = W.chunkInfo(cx, cz); if (Z.CityBig.plan({ cx, cz }, inf)) old++; }
  ok(old === 0, `a world made with generator 9 has none of this (${old})`);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round11f (${fails})` : 'PASS round11f');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round11f (crash)'); process.exit(1); });
