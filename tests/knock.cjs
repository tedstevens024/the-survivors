// Fences, signs, racks, railings, machines (fracture.js, F.knock): hit hard enough they come loose, drawn and solid at
// once, fly the way they were hit and come to rest; what they have been hit too softly for stays.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot(); const Z = H.Z, G = Z.Game, P = G.P, W = Z.World, D = Z.Destruct, F = Z.Frac, V = Z.M.Vector3;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 }); await H.frames(20); G.god = true; G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { P.hp = Math.max(P.hp, 100); P.dead = false; if (G.state === 'menu') G.state = 'play'; for (const z of Z.Zombies.list.slice()) Z.Zombies.remove(z, Z.Zombies.list.indexOf(z)); };
  const mid = (o) => new V(o.x != null ? o.x : (o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2, o.z != null ? o.z : (o.z0 + o.z1) / 2);
  let tot = 0, gone = 0, first = null; for (const [cx, cz] of [[-1, -1], [1, 0], [1, 2]]) {
    W.stream(cx * W.CH, cz * W.CH, 9); const c = W.chunkAt(cx * W.CH, cz * W.CH), L = c.cols.filter(F.loose); P.pos.set(cx * W.CH, W.heightAt(cx * W.CH, cz * W.CH) + 0.1, cz * W.CH); P.vel.set(0, 0, 0); await H.frames(5, undefined, keep);
    if (!first) { first = 1; const o = L.find(q => q.mat === 'metal') || L[0]; F.knock(o, 5, mid(o), new V(1, 0, 0)); await H.frames(5, undefined, keep); ok(!!o._keys, 'a light tap moves nothing'); }
    for (const o of L) { tot++; F.knock(o, 1e5, mid(o), new V(1, 0, 0), { vehicle: true }); } await H.frames(40, undefined, keep); for (const o of L) if (!o._keys) gone++; else if (!o.tough) ok(false, 'still waiting: ' + o.mat);
    await H.frames(300, undefined, keep); ok(F.bodies.length < 5, `block ${cx},${cz}: ${L.length} things, what flew lies still (${F.bodies.length} moving)`); }
  ok(gone > tot * 0.65, `${gone} of ${tot} come loose, the rest has no shape of its own`);
  { const c = W.chunkAt(1 * W.CH, 2 * W.CH), n = (c.panesGone || []).filter(k => k[0] === '#').length; ok(n > 0, `the block remembers ${n} of them`); W.stream(16 * W.CH, 0, 99); const left = (Z.Wounds.map.get('1,2') || {}); ok(Object.keys(left).filter(k => k[0] === '#').length === n, 'also when it is put away'); W.stream(W.CH, 2 * W.CH, 9); P.pos.set(W.CH, W.heightAt(W.CH, 2 * W.CH) + 0.1, 2 * W.CH); for (let i = 0; i < 120 && (i < 5 || Z.Wounds.busy || F.bitJobs.length); i++) await H.frames(1, undefined, keep); const b0 = F.bodies.length; const d = W.chunkAt(W.CH, 2 * W.CH); ok((d.panesGone || []).filter(k => k[0] === '#').length === n && b0 < 3, `and they are gone when you come back (${(d.panesGone || []).filter(k => k[0] === '#').length} of ${n}, ${b0} flying)`); }
  { const n0 = F.stats.knocked, all = [...W.chunks.values()].flatMap(c => c.cols.filter(o => F.loose(o) && o.mat !== 'stone')); for (let i = 0; i < 8 && i < all.length; i++) { const p = mid(all[Math.floor(i * all.length / 8)]); D.explode(p.clone().add(new V(0.8, 0, 0.8)), 5, 400); await H.frames(10, undefined, keep); } ok(F.stats.knocked - n0 >= 4, `grenades throw things about (${F.stats.knocked - n0} by 8)`); }
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 2).join(' | ')})`); console.log(fails ? `\n${fails} FAILED` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
