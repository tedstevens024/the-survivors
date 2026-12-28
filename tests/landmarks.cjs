// Polish 6 (world generator 18): the special places in the country. Each kind stands on level, dry ground with nothing
// growing in it, can be walked into, and has its terminal and its vault where a player can get at them; the bunker's
// relay and synthesis bench and the radio tower's desk and landing pad work for the campaign; the tower's deck is dry
// and can be reached from both banks. Older worlds keep the places they were made with.
// Run: node tests/landmarks.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 3 }); await H.boot(); const Z = H.Z, W = Z.World, G = Z.Game, PO = Z.POIs, CM = Z.Campaign, L = Z.Landmarks;
  ok(W.GEN >= 18 && !!L, `the world generator is version 18 or later (${W.GEN})`);
  // walk: every place that can be reached on foot from a point, in steps of a quarter metre
  const S = 0.25, walk = (x0, z0, R) => { const seen = new Map(), key = (i, k, y) => i + ',' + k + ',' + Math.round(y / 1.5), y0 = W.groundAt(x0, z0, W.heightAt(x0, z0) + 0.6), q = [[0, 0, y0]]; seen.set(key(0, 0, y0), q[0]); // (a floor above another counts on its own)
    while (q.length) { const [i, k, y] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = i + a, m = k + b; if (Math.abs(n * S) > R || Math.abs(m * S) > R) continue; const x = x0 + n * S, z = z0 + m * S, g = W.groundAt(x, z, y + 0.5), id = key(n, m, g); if (seen.has(id) || Math.abs(g - y) > 0.5 || W.blocked(x, z, 0.28, g + 0.02, 1.6)) continue; const c = [n, m, g]; seen.set(id, c); q.push(c); } }
    return (x, z, y, d) => { for (const [n, m, g] of seen.values()) if (Math.abs(g - y) < 1.4 && Math.hypot(x0 + n * S - x, z0 + m * S - z) < d) return true; return false; }; };
  const tally = {}, bad = { grown: [], shut: [], wet: [], steep: [], count: [] }; let towers = 0, dry = 0, banks = 0, relay = 0, dense = [];
  for (const seed of [5, 33]) {
    G.newWorld(seed, true); const want = {};
    for (let R = 0; R < 16; R++) for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) {
      if (Math.max(Math.abs(cx), Math.abs(cz)) !== R) continue; const inf = W.chunkInfo(cx, cz), p = inf.country; if (!p || !p.poi) continue; const id = p.poi + (p.road ? ' by a road' : ''); if (want[id]) continue; want[id] = 1; tally[id] = (tally[id] || 0) + 1;
      W.stream(cx * W.CH, cz * W.CH, 99); const c = W.chunks.get(cx + ',' + cz), o = c.special, name = `${seed}: ${id} ${cx},${cz}`; if (!o) { bad.count.push(name); continue; }
      const T = PO.terminals.filter(t => t.chunkKey === c.key), V = PO.vaults.filter(v => v.chunkKey === c.key), M = PO.list.filter(q => q.chunkKey === c.key), F = o.f || o.b;
      if (o.tower) { towers++; const t = CM.tower, y = t.y; let wet = 0; for (let a = -7.5; a <= 7.5; a += 2.5) for (let b = -7.5; b <= 7.5; b += 2.5) { const w = W.waterAt(o.x + a, o.z + b); if (w != null && w > y - 0.3) wet++; } if (!wet && Math.abs(W.groundAt(t.padPos.x, t.padPos.z, y + 0.5) - y) < 0.05) dry++;
        const from = walk(o.x, o.z + 1.6, 26); for (const s of [-1, 1]) { let there = false; for (let d = 9; d < 25 && !there; d += 1) if (W.waterAt(o.x + s * d, o.z + 1) == null) there = from(o.x + s * d, o.z + 1.05, W.heightAt(o.x + s * d, o.z + 1), 1.2); if (there) banks++; } if (!from(t.consolePos.x, t.consolePos.z, y, 2.2)) bad.shut.push(name + ' desk'); continue; }
      if (T.length !== 1 || V.length !== 1 || M.length !== 1) bad.count.push(name + ` ${T.length}/${V.length}/${M.length}`);
      const hw = o.b ? o.b.hw : o.bunker ? 7 : 4, hd = o.b ? o.b.hd : o.bunker ? 8 : 4; // nothing grown inside the walls
      const inside = (x, z) => { const th = F.theta, dx = x - o.x, dz = z - o.z, q = o.b ? o.b.toL(x, z) : [dx * Math.cos(th) - dz * Math.sin(th), dx * Math.sin(th) + dz * Math.cos(th)]; return Math.abs(q[0]) < hw && Math.abs(q[1]) < hd; };
      if ((c.trees || []).some(t => t.x != null && inside(t.x, t.z)) || (c.shrubs || []).some((v, i, a) => i % 3 === 0 && inside(v, a[i + 1]))) bad.grown.push(name);
      let hi = -99, lo = 99; for (let a = -1; a <= 1; a += 0.5) for (let b = -1; b <= 1; b += 0.5) { const [x, z] = F.toW(a * hw, b * hd), h = W.heightAt(x, z); hi = Math.max(hi, h); lo = Math.min(lo, h); if (W.waterAt(x, z) != null) bad.wet.push(name); } if (hi - lo > 2.2) bad.steep.push(name + ' ' + (hi - lo).toFixed(1));
      const [sx, sz] = F.toW(0, -(o.b ? o.b.hd : o.bunker ? 8 : 6) - 3.2), from = walk(sx, sz, 22); if (T[0] && !from(T[0].pos.x, T[0].pos.z, T[0].pos.y - 1.1, 1.5)) bad.shut.push(name + ' terminal'); if (V[0] && !from(V[0].pos.x, V[0].pos.z, V[0].pos.y - 1.0, 1.8)) bad.shut.push(name + ' vault');
      if (o.bunker) { const f = CM.bunkerFixtures.filter(q => q.chunkKey === c.key); if (f.length === 2 && f.every(q => from(q.pos.x, q.pos.z, q.pos.y - 1.2, 1.9))) relay++; let n = 0; c.group.traverse(m => { if (m.geometry && m.geometry.attributes.position && m.geometry.index) n += m.geometry.index.count / 3; }); dense.push(Math.round(n / 1000)); }
    }
  }
  console.log('  ' + Object.entries(tally).map(([k, v]) => v + ' ' + k).join(', '));
  ok(['bunker', 'convoy', 'gas', 'police', 'hospital', 'firehouse', 'tower'].every(k => Object.keys(tally).some(t => t.startsWith(k))), 'every kind is found within a walk of the start'); ok(!bad.count.length, 'each has one terminal, one vault and one mark on the map ' + bad.count.join('; '));
  ok(!bad.grown.length, 'nothing grows inside them ' + bad.grown.join('; ')); ok(!bad.wet.length && !bad.steep.length, 'they stand on dry, level ground ' + [...new Set(bad.wet), ...bad.steep].join('; ')); ok(!bad.shut.length, 'and you can walk to everything in them ' + bad.shut.join('; '));
  ok(relay === 2, `the bunker's power relay and synthesis bench are in place (${relay} of 2; ${dense.join(' and ')} thousand triangles with its block)`); ok(towers === 2 && dry === 2 && banks === 4, `the radio tower's deck is dry and both banks lead to it (${dry} of ${towers}, ${banks} ways)`);
  // the campaign can be played through them: power, serum, broadcast, pick-up
  { G.newWorld(5, true); W.stream(-40, -40, 99); const P = G.P, at = (p, y) => { P.pos.set(p.x, y != null ? y : p.y - 1.2, p.z); return CM.nearestInteract(P); }, was = [CM.active, CM.act, CM.bunkerPowered, CM.hasSerum]; CM.active = true; const [pw, sy] = ['bunker_power', 'bunker_synth'].map(k => CM.bunkerFixtures.find(f => f.kind === k)); CM.act = 1; CM.bunkerPowered = false; const a = at(pw.pos); CM.act = 3; CM.hasSerum = false; const b = at(sy.pos); W.stream(0, -120, 99); CM.act = 4; CM.siegeActive = false; const d = at(CM.tower.consolePos, CM.tower.y);
    ok(a && a.kind === 'campaign_power' && b && b.kind === 'campaign_synth' && d && d.kind === 'campaign_tower', 'the campaign finds all three'); [CM.active, CM.act, CM.bunkerPowered, CM.hasSerum] = was; }
  { G.newWorld(5, true, 17); W.stream(-40, -40, 99); const c = W.chunks.get('-1,-1'); ok(!c.special && PO.terminals.some(t => t.chunkKey === '-1,-1') && CM.bunkerFixtures.length === 2, 'a world made before keeps its old bunker, with everything in it'); }
  ok(!H.errors.length, 'no script errors ' + (H.errors[0] || '').slice(0, 300)); console.log(fails ? `${fails} FAILED` : 'All landmark checks pass'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
