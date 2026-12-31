// What a building weighed lies in the street afterwards (rubble.js), at the foot of where it stood, spread and not in
// towers; you walk over it; what fell on an upper floor goes down with that floor; and no stairs are left in the air.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot(); const Z = H.Z, G = Z.Game, W = Z.World, D = Z.Destruct, F = Z.Frac, R = Z.Rubble; let fails = 0; const ok = (c, t) => { console.log((c ? '  ok   ' : '  FAIL ') + t); if (!c) fails++; };
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 5, skipHeli: true }); await H.frames(5); const P = G.P;
  const sim = (s) => { for (let i = 0; i < s * 60; i++) { D.update(1 / 60); F.dress(8); } };
  // a heap on its own
  const x0 = P.pos.x + 12, z0 = P.pos.z + 12, v0 = R.total(); for (let i = 0; i < 60; i++) R.add(x0, P.pos.y + 4, z0, 0.1, 'brick'); for (let i = 0; i < 120; i++) R.update(1 / 60); const V = R.total() - v0; let far = 0, high = 0; for (const m of R.heaps.values()) { far = Math.max(far, Math.hypot(m.x - x0, m.z - z0)); high = Math.max(high, m.h); }
  ok(Math.abs(V - 6) < 0.7, `six cubic metres fall and ${V.toFixed(1)} lie there`); ok(high < 0.8 && far > 1.5 && far < 9, `up to ${high.toFixed(2)} m high and ${far.toFixed(1)} m out`); const g = W.groundAt(x0, z0, W.heightAt(x0, z0) + 0.5) - W.heightAt(x0, z0); ok(g > 0.2 && g < 0.6, `you stand ${g.toFixed(2)} m up on it`);
  // a house with stairs to a third storey
  let b = null; for (const [cx, cz] of [[3, 0], [-3, -1], [-2, 1], [-1, 1], [-2, 3], [2, 2], [4, 1], [-4, 0]]) { W.stream(cx * 40, cz * 40, 99); b = W.buildings.find(q => q.destructWalls && q.destructWalls.some(d => d.floor === 2) && q.stairs && q.stairs.length > 1 && !q.razed); if (b) break; }
  if (!b) ok(false, 'found a house with three storeys'); else {
    const L = b.destructWalls, c = L[0].chunk, bx = L.reduce((a, d) => a + d.x, 0) / L.length, bz = L.reduce((a, d) => a + d.z, 0) / L.length, up = () => c.cols.filter(o => o.t === 'r' && o._keys && !o.off && Math.hypot((o.x0 + o.x1) / 2 - bx, (o.z0 + o.z1) / 2 - bz) < 12 && Math.min(o.ya, o.yb) > W.heightAt(bx, bz) + 1.8);
    P.pos.set(bx + 16, W.heightAt(bx + 16, bz), bz); const n0 = up().length, v1 = R.total(); ok(n0 > 0, `${L.length} walls and floors, ${n0} flights of stairs upstairs`);
    const V3 = Z.M.Vector3; for (const h of [0, 1]) for (const d of L.filter(d => d.floor === h && d.kind !== 'roof')) if (d.alive) { D.explode(new V3(d.x, d.y + 1.2, d.z), 6, 260); sim(0.05); } sim(14); for (let k = 0; k < 60 && (F.bodies.length > 6 || R.falling.length); k++) sim(0.5); sim(4);
    const left = up(); ok(!left.length, `blown up from below: ${left.length} flights of ${n0} still up there`); let lying = 0; for (const b of Z.Debris.list) lying += b.m / (b.snd === 'wood' ? 600 : 2000); const V2 = R.total() - v1, whole = L.reduce((a, d) => a + (d.frac ? d.frac.area * d.frac.T * (1 - (d.alive ? d.frac.keep : 0)) : 0), 0); ok(V2 + lying > whole * 0.7 && V2 + lying < whole * 2 /* (stairs, trim and the neighbours' walls lie there too) */, `${whole.toFixed(0)} cubic metres broke off, ${(V2 + lying).toFixed(0)} lie below (${V2.toFixed(0)} in heaps)`);
    let hang = 0; for (const m of R.heaps.values()) if (m.h > 0.05) { const q = m.col ? (W.removeCol(m.col), 1) : 0; if (m.y - W.groundAt(m.x, m.z, m.y + 0.2) > 0.5) hang++; if (q) W.addCol(m.col); } ok(!hang, `no heap hangs in the air (${hang})`);
  }
  R.clear(); ok(R.heaps.size === 0, 'and a new world starts clean'); ok(H.errors.length === 0, `no script errors ${H.errors.slice(0, 2).join(' ')}`); console.log(fails ? `\n${fails} FAILED` : '\nall checks passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
