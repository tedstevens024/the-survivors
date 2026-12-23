// Checks for round 11e (world generator 9): the medium city. Arterials hold groceries, hardware stores, auto shops
// with a car up on the lift, libraries, vet clinics, schools and rec centres among the stores and offices, each
// furnished for what it is; side streets hold colonial houses with a portico, long ranch houses, duplexes with two
// front doors and garden apartments. Some arterial blocks have a strip mall, a motel, a self-storage yard or a gas
// station, every unit walk-in. Older generators have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH;
  ok(W.GEN >= 9 && !!Z.CityMid, `the world generator is version 9 or later, with the medium city (${W.GEN})`);
  let seed = 11; for (let s = 11; s < 300; s++) { G.newWorld(s, true, 9); if (!W.theme.hasCity) continue; let n = 0; for (let cx = -20; cx <= 20; cx++) for (let cz = -20; cz <= 20; cz++) if (W.chunkInfo(cx, cz).zone === 'city') n++; if (n > 120) { seed = s; break; } }
  G.newWorld(seed, true, 9);
  const R = 26, city = [];
  for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) { const inf = W.chunkInfo(cx, cz); if (inf.zone === 'city') city.push(inf); }
  console.log(`seed ${seed}: ${city.length} medium-city blocks`);
  const standable = (x, z, y) => { const yy = y != null ? y : W.groundAt(x, z, W.heightAt(x, z) + 1.4), p = new Z.M.Vector3(x, yy, z); W.pushOut(p, 0.3, yy + 0.05, 1.6, 0.35); return Math.hypot(p.x - x, p.z - z) < 0.31; };
  const uses = {}, kinds = {}, marks = {}, T = { doors: 0, doorBad: 0, units: 0, unitBad: 0, second: 0, lift: 0 };
  let streamed = 0;
  for (const inf of city) {
    if (streamed > 70) break;
    const want = Z.CityMid.plan({ cx: inf.cx, cz: inf.cz }, inf);
    if (!want && streamed > 35) continue;
    W.stream(inf.cx * CH, inf.cz * CH, 99); streamed++;
    const c = W.chunks.get(inf.cx + ',' + inf.cz); if (!c) continue;
    if (c.landmark) marks[c.landmark.kind] = (marks[c.landmark.kind] || 0) + 1;
    for (const b of c.buildings) {
      uses[b.use] = (uses[b.use] || 0) + 1;
      for (const rm of b.rooms || []) kinds[rm.kind] = (kinds[rm.kind] || 0) + 1;
      for (const d of b.doors || []) {
        if (d.second) T.second++;
        if (d !== b.doors[0] && !d.second) continue;
        T.doors++; if (!standable(d.x, d.z) || !standable(d.inside[0], d.inside[1], b.base + 0.1)) { T.doorBad++; console.log('    blocked', b.use, c.key, d.second ? '(second door)' : ''); }
      }
    }
    for (const p of (c.landmark ? c.landmark.parts : [])) for (const d of p.doors || []) {
      T.units++; const y = p.base + 0.12;
      if (!standable(d.x, d.z) || !standable(d.inside[0], d.inside[1], y)) { T.unitBad++; console.log('    unit blocked', p.kind, c.key, d.unit); }
    }
  }
  console.log('  uses: ' + Object.entries(uses).map(([k, v]) => k + ' ' + v).join(', '));
  console.log('  rooms: ' + Object.entries(kinds).map(([k, v]) => k + ' ' + v).join(', '));
  ok(['grocery', 'hardware', 'autoshop', 'library', 'vetclinic', 'school', 'recenter'].filter(u => uses[u]).length >= 5, 'groceries, hardware stores, auto shops, libraries, vet clinics, schools and rec centres along the arterials');
  ok(['aisles', 'racks', 'garage', 'stacks', 'exam', 'classroom', 'gym'].filter(k => kinds[k]).length >= 5, 'each furnished for what it is');
  ok(['colonial', 'ranch', 'duplex', 'garden'].every(u => uses[u]), `colonials, ranch houses, duplexes and garden apartments (${['colonial', 'ranch', 'duplex', 'garden'].map(u => uses[u] || 0).join(', ')})`);
  ok(T.second > 0, `duplexes have a second front door (${T.second})`);
  ok(T.doors > 30 && T.doorBad === 0, `you can walk into the buildings (${T.doors - T.doorBad} of ${T.doors})`);
  console.log('\nstrips: ' + Object.entries(marks).map(([k, v]) => k + ' ' + v).join(', '));
  ok(['strip', 'motel', 'storage', 'gas'].every(k => marks[k]), 'strip malls, motels, self storage and gas stations');
  ok(T.units > 0 && T.unitBad === 0, `every shop, motel room and open storage unit can be walked into (${T.units - T.unitBad} of ${T.units})`);

  console.log('\nolder worlds:');
  G.newWorld(seed, true, 8);
  let old = 0; for (let cx = -14; cx <= 14; cx++) for (let cz = -14; cz <= 14; cz++) { const inf = W.chunkInfo(cx, cz); if (Z.CityMid.plan({ cx, cz }, inf)) old++; }
  ok(old === 0, `a world made with generator 8 has none of this (${old})`);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round11e (${fails})` : 'PASS round11e');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round11e (crash)'); process.exit(1); });
