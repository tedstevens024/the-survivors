// What stands is decided by weight (load.js), over real houses: whole ones stand, a doorway hacked into a wall fells nothing, a house
// that lost a tenth of its ground floor stands, one that lost most of it comes down, and one that lost half goes only sometimes.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot(); const Z = H.Z, G = Z.Game, W = Z.World, L = Z.Load, F = Z.Frac; G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 }); await H.frames(3);
  const FR = [0.1, 0.35, 0.5, 0.75], down = FR.map(() => 0), T0 = Date.now(); let N = 0, whole = 0, door = 0, doors = 0, metal = 0;
  for (let k = 0; k < 100 && N < 26 && Date.now() - T0 < 60000; k++) { const cx = (k % 10) - 5, cz = ((k / 10) | 0) - 5; if (!/town|city|burb/i.test(W.chunkInfo(cx, cz).biome || '')) continue; W.stream(cx * W.CH, cz * W.CH, 9); const c = W.chunks.get(cx + ',' + cz);
    for (const b of c.buildings) { const S = b.destructWalls || []; if (S.length < 12) continue; const h = L.house(b), g = h.W.filter(w => w.d.floor === 0); if (g.length < 6) continue; N++; const worst = () => Math.max(...h.W.filter(w => w.d.alive).flatMap(w => w.S.map(s => s.u))), fall = () => { for (let i = 0; i < 40; i++) { L.run(h); const bad = h.W.filter(w => w.d.alive && w.S.some(s => s.u > 1)); if (!bad.length) return; for (const w of bad) w.d.alive = false; } };
      L.run(h); if (worst() <= 1) whole++;
      { const w = g.filter(w => !w.weak && w.d.w >= 2.4 && !w.side && w.d.h > 2.3)[0]; if (w && doors < 10) { const fr = F.prepare(w.d); if (fr && fr.left === fr.n) { doors++; const gone = []; for (let i = 0; i < fr.n; i++) { const q = fr.pat.cells[i]; if (Math.abs(q.u - fr.L / 2) < 0.45 && q.v < 1.9) { fr.gone[i] = 1; fr.left--; gone.push(i); } } L.run(h); if (worst() <= 1) door++; else console.log('       (a doorway strains a ' + w.d.kind + ' of ' + w.d.w.toFixed(1) + ' m to ' + worst().toFixed(2) + ')'); for (const i of gone) { fr.gone[i] = 0; fr.left++; } } } }
      const e0 = g[0].d, near = g.slice().sort((p, r) => Math.hypot(p.d.x - e0.x, p.d.z - e0.z) - Math.hypot(r.d.x - e0.x, r.d.z - e0.z)); FR.forEach((f, i) => { const al = S.map(d => d.alive); near.slice(0, Math.round(near.length * f)).forEach(w => { w.d.alive = false; }); const before = h.W.filter(w => w.d.alive).length; fall(); if (before - h.W.filter(w => w.d.alive).length > h.W.length * 0.1) down[i]++; S.forEach((d, j) => { d.alive = al[j]; }); }); } }
  ok(N > 15 && whole === N, `${whole} of ${N} houses stand as built`); ok(doors > 3 && door >= doors * 0.8, `a doorway hacked into a ground floor wall: ${door} of ${doors} stand`);
  ok(down[0] <= N * 0.05, `a tenth of the ground floor gone: ${down[0]} of ${N} come down`); ok(down[1] <= down[2] && down[2] <= down[3] + 1, `a third: ${down[1]}, half: ${down[2]}`); ok(down[3] > N * 0.7, `three quarters: ${down[3]}`);
  void metal; ok(!H.errors.length, 'no script errors ' + H.errors.slice(0, 2).join(' | ')); console.log(fails ? `\n${fails} FAILED` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
