// A house under fire (fracture.js): floors and walls hold as long as something carries them, and no longer. Nothing moves
// when nothing is broken; a blast upstairs makes a hole and the things on it fall; without its ground floor a house comes
// down storey by storey, and in the end nothing hangs in the air: no wall, no floor, no rubble.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot(); const Z = H.Z, G = Z.Game, F = Z.Frac, W = Z.World, D = Z.Destruct, V = Z.M.Vector3; G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 }); await H.frames(30); G.god = true;
  const run = (n) => { let w = 0; for (let i = 0; i < n; i++) { const t = process.hrtime.bigint(); D.update(1 / 60); w = Math.max(w, Number(process.hrtime.bigint() - t) / 1e6); } return w; };
  const kinds = new Set(); let done = 0;
  for (let k = 0; k < 100 && done < 5; k++) { const cx = (k % 10) - 5, cz = ((k / 10) | 0) - 5; if (!/town|city|burb/i.test(W.chunkInfo(cx, cz).biome || '')) continue; W.stream(cx * W.CH, cz * W.CH, 9); const c = W.chunks.get(cx + ',' + cz);
    for (const b of c.buildings) { const S = b.destructWalls || [], fl = S.filter(d => d.kind === 'roof'); if (fl.length < 2 || done >= 5) continue; const key = S.find(d => d.loadBearing).kind + fl.length; if (kinds.has(key)) continue; kinds.add(key); done++;
      const walls = () => S.filter(d => d.alive && d.loadBearing).length, floors = () => S.filter(d => d.alive && d.kind === 'roof').reduce((a, d) => a + (d.frac ? d.frac.keep : 1), 0), w0 = walls(), f0 = floors(); console.log(`\n${key}: ${w0} walls, ${f0} floors and roofs`);
      for (let q = 0; q < 40 && (F.bodies.length || (Z.Rubble && Z.Rubble.falling.length)); q++) run(60); /* what the last house left has come to rest */ const mv = F.bodies.length; for (const d of S) if (F.prepare(d)) F.look.push([d, 0]); run(S.length + 30); ok(walls() === w0 && floors() === f0 && F.bodies.length <= mv, 'nothing broken: all of it stands');
      const s = fl.find(d => d.floor === 1 && d.frac), y = s && s.cols[0].y; if (s) { D.explode(new V(s.x, y + 0.3, s.z), 4.5, 150); run(260); ok(floors() < f0 && floors() > f0 - 1.6, `a grenade upstairs goes through the floor (${floors().toFixed(2)} of ${f0} left)`); ok(W.groundAt(s.x, s.z, y + 0.2) < y - 1, 'and you can drop through the hole'); }
      const g = S.filter(d => d.floor === 0 && d.loadBearing && d.alive).sort((a, q) => a.x - q.x); for (const d of g) if (d.alive) D.damage(d, 99999, null, new V(1, 0, 0), { cascade: true }); const worst = run(900); ok(walls() === 0 && floors() < 0.01, `without its ground floor the house comes down (${walls()} walls, ${floors().toFixed(2)} floors left)`); ok(F.bodies.length < 6, `and lies still (${F.bodies.length} moving, slowest frame ${worst.toFixed(0)} ms here)`);
      let hi = 0, n = 0, air = 0; for (const h of F.heaps) for (const p of h.parts) { const A = p[0].attributes.position.array; let q = 1e9, x = 0, z = 0; for (let i = 0; i < A.length; i += 3) if (A[i + 1] < q) { q = A[i + 1]; x = A[i]; z = A[i + 2]; } let e = q - W.groundAt(x, z, q + 0.4); { p[0].computeBoundingBox(); const b = p[0].boundingBox; e = Math.min(e, b.min.y - W.groundAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, b.min.y + 0.35)); } n++; hi = Math.max(hi, e); if (e > 1.6) air++; } ok(air <= n * 0.02, `rubble lies on the ground (${air} of ${n} pieces hang, highest ${hi.toFixed(2)} m up the heap)`);
    } }
  ok(done >= 4, `${done} kinds of house`); ok(!H.errors.length, 'no script errors ' + H.errors.slice(0, 2).join(' | ')); console.log(fails ? `\n${fails} FAILED` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
