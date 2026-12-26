// Checks for round 11k (world generator 15): faction camps in real buildings. A camp holds one to four buildings of two or
// three floors by its head count; every hole in a ground-floor wall is closed; the gates can be walked through and lead to
// every door; the stairs go up to a roof with a lookout on it; plank bridges join facing roofs; the walls leave no way
// round; the people stand where they should, upstairs and on the roof as well. Older saves keep the camps they had.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot(); H.Z.Camps.SPREAD = 0; // every camp lived in, as this test needs (tests/spread.cjs checks how far apart they are)
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH, V = Z.M.Vector3, NP = Z.NPCs, CP = Z.Camps;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 }); for (let i = 0; i < 4; i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {}; G.hurtPlayer = () => {};
  const S = 0.3, bad = {}, T = (k, m, at) => { bad[k] = bad[k] || { n: 0, b: [] }; bad[k].n++; if (m) bad[k].b.push(`${at}: ${m}`); };
  // everywhere a person can get to on foot from a point at street level, inside a square round the block
  const flood = (c, start, R = 26) => {
    const n = Math.ceil(2 * R / S), seen = new Uint8Array(n * n), x0 = c.ox - R, z0 = c.oz - R, open = (i, k) => { const x = x0 + (i + .5) * S, z = z0 + (k + .5) * S, h = W.heightAt(x, z), y = W.groundAt(x, z, h + 0.5); return !W.blocked(x, z, 0.3, y, 1.7, 0.35); };
    const I = (x) => Math.floor((x - x0) / S), K = (z) => Math.floor((z - z0) / S), q = []; let a = I(start[0]), b = K(start[1]);
    if (!open(a, b)) { let f = false; for (let r = 1; r < 6 && !f; r++) for (let i = -r; i <= r && !f; i++) for (let k = -r; k <= r; k++) if (open(a + i, b + k)) { a += i; b += k; f = true; break; } } seen[a + b * n] = 1; q.push([a, b]);
    while (q.length) { const [i, k] = q.pop(); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = i + u, w = k + v; if (p < 0 || w < 0 || p >= n || w >= n || seen[p + w * n] || !open(p, w)) continue; seen[p + w * n] = 1; q.push([p, w]); } }
    return (x, z, r = 0.7) => { const i = I(x), k = K(z), m = Math.ceil(r / S); for (let a2 = -m; a2 <= m; a2++) for (let b2 = -m; b2 <= m; b2++) if (seen[i + a2 + (k + b2) * n]) return true; return false; };
  };
  const step = (p, b, max = 900) => { let st = 0; for (let i = 0; i < max; i++) { const dx = b[0] - p.x, dz = b[1] - p.z, d = Math.hypot(dx, dz); if (d < 0.35) return ''; const ox = p.x, oz = p.z, oy = p.y; p.x += dx / d * 0.1; p.z += dz / d * 0.1; W.pushOut(p, 0.3, p.y, 1.7, 0.35); p.y = W.groundAt(p.x, p.z, p.y + 0.35); if (oy - p.y > 0.9) return `falls ${(oy - p.y).toFixed(1)} m`; if (Math.hypot(p.x - ox, p.z - oz) < 0.025) { if (++st > 14) return `stuck ${d.toFixed(1)} m short`; } else st = 0; } return 'never got there'; };
  const sizes = {}, facs = {}, camps = [];
  for (const seed of [5, 11]) {
    G.newWorld(seed, true, 15); let k = 0;
    for (let R = 3; R < 34 && k < 14; R++) for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      if (Math.max(Math.abs(x), Math.abs(z)) !== R || k >= 14) continue; const inf = W.chunkInfo(x, z); if (!inf.camp) continue;
      W.stream(x * CH, z * CH, 1); const c = W.chunks.get(x + ',' + z); if (!c.camp) continue; k++; const at = `${seed}/${c.key} ${c.camp.faction} ${c.camp.heads}`, bs = c.buildings.filter(b => b.camp), kit = c.campKit;
      const people = NP.units.filter(u => u.camp === c.key && u.alive), up = people.filter(u => u.pos.y > W.heightAt(u.pos.x, u.pos.z) + 2); camps.push({ x: x * CH, z: z * CH, heads: c.camp.heads, n: bs.length }); sizes[bs.length] = (sizes[bs.length] || 0) + 1; facs[c.camp.faction] = (facs[c.camp.faction] || 0) + 1;
      T('people', people.length >= c.camp.heads - 1 ? '' : `${people.length} of ${c.camp.heads}`, at); T('someone upstairs or on a roof', up.length ? '' : 'nobody', at); T('fire', c.campFire ? '' : 'none', at); T('beds', kit.beds >= bs.length ? '' : `${kit.beds}`, at);
      for (const g of c.campGates) T('gate', W.blocked(g.x, g.z, 0.5, W.heightAt(g.x, g.z), 1.7, 0.35) ? 'blocked' : '', at);
      const g = c.campGates[0], reach = flood(c, [g.x - g.nx * 1.5, g.z - g.nz * 1.5]); for (const b of bs) { T('door from the gate', reach(b.doors[0].x, b.doors[0].z, 1.0) ? '' : 'no way', at); }
      // with the gates and the buildings' doors shut the yard must be closed
      { const shut = c.campGates.map(q => W.addCol(W.makeOBB(q.x, q.z, 3.6, 0.5, Math.atan2(-q.uz, q.ux), W.heightAt(q.x, q.z) - 1, W.heightAt(q.x, q.z) + 3, 'metal'))); for (const b of bs) for (const d of b.doors) { const [a, e] = d.inside, m = [(d.x + a) / 2, (d.z + e) / 2]; shut.push(W.addCol({ t: 'b', x0: m[0] - 0.75, x1: m[0] + 0.75, z0: m[1] - 0.75, z1: m[1] + 0.75, y0: b.base - 1, y1: b.base + 2.4, mat: 'metal' })); }
        const inside = flood(c, [g.x - g.nx * 2.0, g.z - g.nz * 2.0]), o = [g.x + g.nx * 2.5, g.z + g.nz * 2.5]; T('no way round the walls', inside(o[0], o[1], 0.5) ? 'open' : '', at); for (const q of shut) W.removeCol(q); }
      for (const b of bs) {
        T('floors', b.floors >= 2 && b.roof ? '' : 'no way up to the roof', at); T('holes closed', (b.breaches || []).filter(h => h.f === 0 && h.y0 < 0.6).every(h => { const m = (h.p0 + h.p1) / 2, o = h.k + h.sign * 0.17, [px, pz] = h.axis === 'x' ? b.toW(m, o) : b.toW(o, m); return W.blocked(px, pz, 0.1, b.base + 0.5, 1.2, 0.1); }) ? '' : 'a hole left open', at);
        const s = b.stairs[0]; if (s) { const p = new V(s.bottom[0], s.y0 + 0.06, s.bottom[1]); T('stairs', step(p, s.top) || (Math.abs(p.y - s.y1) > 0.5 ? 'wrong floor' : ''), at); }
        const last = b.stairs[b.stairs.length - 1]; if (last && b.roof) { const p = new V(last.bottom[0], last.y0 + 0.06, last.bottom[1]); let m = step(p, last.top); if (!m) { const dx = last.top[0] - last.bottom[0], dz = last.top[1] - last.bottom[1], l = Math.hypot(dx, dz); m = step(p, [last.top[0] + dx / l * 0.6, last.top[1] + dz / l * 0.6]) || step(p, b.roof.door); } T('out onto the roof', m || (Math.abs(p.y - b.roof.y) > 0.3 ? 'not on the roof' : ''), at); }
        T('lookout', c.campSpots.some(q => q.roof && Math.hypot(q.x - b.toW(-2.9, -3.1)[0], q.z - b.toW(-2.9, -3.1)[1]) < 1 && !W.blocked(q.x, q.z, 0.3, q.y, 1.7, 0.2)) ? '' : 'nowhere to stand', at);
      }
      for (const q of c.campBridges || []) { const p = new V(q.a[0], q.y0, q.a[1]); const m = step(p, q.b); T('roof bridge', m || (Math.abs(p.y - q.y1) > 0.3 ? 'ends off the roof' : ''), at); }
      for (const q of c.campSpots) if (q.y != null) { const y = W.groundAt(q.x, q.z, q.y + 0.4); T('a place to stand', Math.abs(y - q.y) < 0.4 ? '' : `floor ${(y - q.y).toFixed(1)} m off`, at); }
    }
  }
  console.log('\nsizes:'); ok(camps.every(k => k.n <= CP.buildingsFor(k.heads) && k.n >= 1), `one to four buildings by head count (${camps.map(k => k.heads + ':' + k.n).join(' ')})`); ok([1, 2, 3, 4].every(k => sizes[k]), `every size turns up (${JSON.stringify(sizes)})`); ok(Object.keys(facs).length === 3, `all three sides hold camps (${JSON.stringify(facs)})`);
  console.log('\nin each:'); const LIM = { 'a place to stand': 0.03, 'someone upstairs or on a roof': 0.1, beds: 0.15, people: 0.05 }; for (const [k, v] of Object.entries(bad)) { ok(v.b.length <= Math.floor(v.n * (LIM[k] || 0)), `${k}: ${v.n}${v.b.length ? ` (${v.b.length} bad)` : ''}`); if (v.b.length) console.log('       ' + v.b.slice(0, 4).join('\n       ')); }
  ok((bad['roof bridge'] || {}).n > 3, 'roofs are joined by bridges');
  // they hold their posts in a fight
  { W.stream(camps[camps.length - 1].x, camps[camps.length - 1].z, 1); const u = NP.units.find(q => q.alive && q.hold && q.pos.y > W.heightAt(q.pos.x, q.pos.z) + 5); let far = 0; if (u) { G.P.pos.set(u.pos.x + 14, W.heightAt(u.pos.x + 14, u.pos.z), u.pos.z); for (let i = 0; i < 240; i++) { NP.update(1 / 30, G.P, G, i / 30); far = Math.max(far, Math.hypot(u.pos.x - u.hold[0], u.pos.z - u.hold[1])); } } ok(!!u && far < u.hold[2] + 0.5, `a lookout keeps to the roof when it comes to a fight (${far.toFixed(2)} m from the post)`); }
  console.log('\nolder saves:'); G.newWorld(5, true, 14); let old = 0, had = 0; for (let x = -12; x <= 12 && old < 4; x++) for (let z = -12; z <= 12; z++) { const i = W.chunkInfo(x, z); if (!i.camp) continue; W.stream(x * CH, z * CH, 1); const c = W.chunks.get(x + ',' + z); if (!c.camp) continue; old++; if (c.campKit || c.buildings.some(b => b.breaches || (b.camp && b.floors > 1))) had++; } ok(old > 1 && !had, `a world from the version before keeps its own camps (${old} looked at)`);
  if (H.errors.length) ok(false, 'script errors: ' + H.errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n${fails} FAILED` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
