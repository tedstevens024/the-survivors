// Checks for round 11d (world generator 8): the small town. Main Street holds general stores, diners, taverns,
// barbers, print shops and sporting goods, with painted boards over their fronts; a town hall now and then; side
// streets hold Victorian houses with corner towers and boarding houses as well as plain homes. Some blocks have a
// water tower, a rail depot with a grain elevator and a boxcar on a spur, or a trailer park. Each is furnished or
// built for what it is and can be walked into. Older generators have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH;
  ok(W.GEN >= 8 && !!Z.SmallTown, `the world generator is version 8 or later, with the small town (${W.GEN})`);
  let seed = 11; for (let s = 11; s < 300; s++) { G.newWorld(s, true, 8); let n = 0; for (let cx = -20; cx <= 20; cx++) for (let cz = -20; cz <= 20; cz++) if (W.chunkInfo(cx, cz).zone === 'smalltown') n++; if (n > 80) { seed = s; break; } }
  G.newWorld(seed, true, 8);
  const R = 26, town = [];
  for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) { const inf = W.chunkInfo(cx, cz); if (inf.zone === 'smalltown') town.push(inf); }
  console.log(`seed ${seed}: ${town.length} small-town blocks`);
  const clear = (x, z, y) => { const yy = y != null ? y : W.groundAt(x, z, W.heightAt(x, z) + 1.4); return !W.pushOut(new Z.M.Vector3(x, yy, z), 0.3, yy + 0.05, 1.6, 0.35); };
  // a doorway is clear when you can stand in it: a nudge to one side (the edge of a stair just inside) is fine
  const standable = (x, z, y) => { const yy = y != null ? y : W.groundAt(x, z, W.heightAt(x, z) + 1.4), p = new Z.M.Vector3(x, yy, z); W.pushOut(p, 0.3, yy + 0.05, 1.6, 0.35); return Math.hypot(p.x - x, p.z - z) < 0.31; };
  const uses = {}, kinds = {}, marks = {}, T = { doors: 0, doorBad: 0, rooms: {}, signs: 0, towers: 0, trailers: 0, trailerIn: 0, elevators: 0, depots: 0, solid: 0, solidN: 0 };
  let streamed = 0;
  for (const inf of town) {
    if (streamed > 70) break;
    const want = Z.SmallTown.plan({ cx: inf.cx, cz: inf.cz }, inf);
    if (!want && streamed > 40) continue;
    W.stream(inf.cx * CH, inf.cz * CH, 99); streamed++;
    const c = W.chunks.get(inf.cx + ',' + inf.cz); if (!c) continue;
    if (c.landmark) { marks[c.landmark.kind] = (marks[c.landmark.kind] || 0) + 1; }
    for (const b of c.buildings) {
      uses[b.use] = (uses[b.use] || 0) + 1;
      for (const rm of b.rooms || []) kinds[rm.kind] = (kinds[rm.kind] || 0) + 1;
      const d = b.doors && b.doors[0]; if (!d) continue;
      T.doors++; if (!standable(d.x, d.z) || !standable(d.inside[0], d.inside[1], b.base + 0.1)) {
        T.doorBad++;
        const why = [[d.x, d.z, null, 'out'], [d.inside[0], d.inside[1], b.base + 0.1, 'in']].filter(([x, z, y]) => !standable(x, z, y)).map(([x, z, y, w]) => { const yy = y != null ? y : W.groundAt(x, z, W.heightAt(x, z) + 1.4); const near = c.cols.filter(k => (k.t === 'c' && Math.hypot(k.x - x, k.z - z) < k.r + 0.35) || ((k.t === 'b') && x > k.x0 - 0.3 && x < k.x1 + 0.3 && z > k.z0 - 0.3 && z < k.z1 + 0.3) || (k.t === 'obb' && Math.hypot(k.x - x, k.z - z) < Math.hypot(k.hx, k.hz) + 0.3)).filter(k => !(k.y1 <= yy + 0.35 || k.y0 >= yy + 1.6)); return w + ':' + near.map(k => k.t + '/' + k.mat + '/' + (k.y1 - k.y0).toFixed(1)).join(','); });
        console.log('    blocked', b.use, c.key, why.join(' '));
      }
    }
    for (const p of (c.landmark ? c.landmark.parts : [])) {
      if (p.kind === 'tower') { T.towers++; T.solidN++; if (!clear(p.x + 2.6, p.z + 2.6)) T.solid++; }
      if (p.kind === 'elevator') { T.elevators++; T.solidN++; if (!clear(p.x, p.z)) T.solid++; }
      if (p.kind === 'trailer') { T.trailers++; const d = p.doors[0]; if (clear(d.x, d.z) && clear(d.inside[0], d.inside[1], p.floorY + 0.02) && Math.abs(W.groundAt(d.inside[0], d.inside[1], p.floorY + 0.5) - p.floorY) < 0.08) T.trailerIn++; }
      if (p.use === 'depot') T.depots++;
    }
  }
  console.log('  uses: ' + Object.entries(uses).map(([k, v]) => k + ' ' + v).join(', '));
  console.log('  rooms: ' + Object.entries(kinds).map(([k, v]) => k + ' ' + v).join(', '));
  ok(['general', 'diner', 'tavern', 'barber', 'printshop', 'sporting'].filter(u => uses[u]).length >= 5, 'Main Street has general stores, diners, taverns, barbers, print shops and sporting goods');
  ok(['diner', 'bar', 'barber', 'press'].every(k => kinds[k]), 'each furnished for what it is: diner counters and booths, bars, barber chairs, the press');
  ok((uses.victorian || 0) > 0 && (uses.boarding || 0) > 0, `Victorian houses and boarding houses on the side streets (${uses.victorian || 0}, ${uses.boarding || 0})`);
  ok((uses.townhall || 0) + (uses.firehouse || 0) > 0, `a town hall or fire hall (${uses.townhall || 0}, ${uses.firehouse || 0})`);
  ok(T.doors > 20 && T.doorBad === 0, `you can walk into the buildings (${T.doors - T.doorBad} of ${T.doors})`);
  console.log('\nlandmarks: ' + Object.entries(marks).map(([k, v]) => k + ' ' + v).join(', '));
  ok(T.towers > 0, `water towers (${T.towers})`);
  ok(T.elevators > 0 && T.depots > 0, `rail depots with grain elevators (${T.depots}, ${T.elevators})`);
  ok(T.trailers > 0 && T.trailerIn === T.trailers, `trailer parks, every trailer walk-in up its steps (${T.trailerIn} of ${T.trailers})`);
  ok(T.solidN > 0 && T.solid === T.solidN, `towers and elevators stand solid (${T.solid} of ${T.solidN})`);

  console.log('\nolder worlds:');
  G.newWorld(seed, true, 7);
  let old = 0; for (let cx = -14; cx <= 14; cx++) for (let cz = -14; cz <= 14; cz++) { const inf = W.chunkInfo(cx, cz); if (Z.SmallTown.plan({ cx, cz }, inf)) old++; }
  ok(old === 0, `a world made with generator 7 has none of this (${old})`);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round11d (${fails})` : 'PASS round11d');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round11d (crash)'); process.exit(1); });
