// Checks for polish round 1 (rooms): the new furniture (furniture.js) stands exactly where the plain boxes stood, inside
// the space they took, and swapping it in changes no collider, no loot, no loose thing and no building; every shape is
// sound; every kind of building gets walls, floors and a ceiling that suit it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot(); const Z = H.Z, G = Z.Game, W = Z.World, F = Z.Furn;
  console.log('shapes:');
  const args = { table: [1.2, 0.8, 0.76], shelf: [1.6, true], counter: [2, true], sofa: [2], bench: [1.6], bar: [2.4], cabinet: [0.5, 1.3, true], curtain: [1.9], frame: [0.7, 0.5, 1] };
  let bad = [], heavy = [], most = 0; const size = {};
  for (const k of Object.keys(F.kinds)) for (let v = 0; v < 12; v++) {
    let tris = 0; const B = [9, 9, 9, -9, -9, -9];
    for (const [g] of F.geos(k, args[k] || [], v)) { const p = g.attributes.position.array, n = g.attributes.normal.array; tris += g.index.count / 3; for (let i = 0; i < p.length; i++) { if (!isFinite(p[i]) || !isFinite(n[i])) bad.push(k + v); B[i % 3] = Math.min(B[i % 3], p[i]); B[3 + i % 3] = Math.max(B[3 + i % 3], p[i]); }
      for (let i = 0; i < n.length; i += 3) if (Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) > 0.02) { bad.push(k + v + ' normal'); break; } if (Math.max(...g.index.array) >= p.length / 3) bad.push(k + ' index'); }
    if (tris > 9000) heavy.push(k + ' ' + tris); most = Math.max(most, tris); size[k] = B;
  }
  ok(!bad.length, `all ${Object.keys(F.kinds).length} kinds, 12 variants each, are sound (${[...new Set(bad)].slice(0, 5).join(', ')})`); ok(!heavy.length, `none is too heavy (at most ${most} triangles) ${heavy.slice(0, 4).join(', ')}`);
  const tall = { chair: 0.93, table: 0.76, fridge: 1.8, bed: 0.9, sofa: 0.88, desk: 1.13, locker: 1.85, toilet: 0.79, shelf: 2.0 };
  for (const k in tall) if (size[k][4] > tall[k] + 0.06 || size[k][1] < -0.02) bad.push(`${k} ${size[k][1].toFixed(2)}..${size[k][4].toFixed(2)}`);
  ok(!bad.length, `they stand on the floor and are as tall as before (${bad.slice(0, 5).join(', ')})`);

  console.log('\nnothing moves:');
  const SKIP = new Set(['building', 'mesh', 'chunk', 'owner', 'cols', 'rec', 'uuid', 'id', 'visualMat', 'walk']), r3 = (v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v;
  const clean = (o, d = 0) => { if (o == null || typeof o !== 'object') return r3(o); if (d > 3) return '#'; if (Array.isArray(o)) return o.map(x => clean(x, d + 1)); const out = {}; for (const k of Object.keys(o).sort()) if (!SKIP.has(k) && typeof o[k] !== 'function') out[k] = clean(o[k], d + 1); return out; };
  // mugs and books that would hang in the air beside the new pieces are left out (d.none); they are the only things that may differ
  // (one that lies has its middle half its length from where it was put)
  const near = (x, z) => x.toFixed(3) + ',' + z.toFixed(3), inAir = (q) => { const b = q.body, k = b.down ? b.h / 2 : 0; return air.has(near(q.x + Math.cos(b.yaw || 0) * k, q.z - Math.sin(b.yaw || 0) * k)); };
  const spots = [], air = new Set(); let things = 0; const build = (on) => {
    F.on = on; let st = 7; H.w.Math.random = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; }; G.newWorld(11, true);
    if (!spots.length) for (const zone of ['bigcity', 'city', 'smalltown']) { let hit = null; for (let R = 2; R < 40 && !hit; R++) for (let x = -R; x <= R && !hit; x++) for (const z of [-R, R]) if (W.chunkInfo(x, z).zone === zone) { hit = [x, z]; break; } if (hit) spots.push(hit); }
    const out = []; let pieces = 0, rooms = 0; for (const [x, z] of spots) { W.stream(x * W.CH, z * W.CH, 1); for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) W.stream((x + i) * W.CH, (z + k) * W.CH, 1); for (const [key, c] of [...W.chunks].sort((a, b) => a[0] < b[0] ? -1 : 1)) { for (const d of c.dyn) { things++; if (d.none) air.add(near(d.x, d.z)); } out.push(key + JSON.stringify([clean(c.cols.filter(q => !(q.body && inAir(q)))), clean(c.loot), clean(c.buildings), clean(c.dyn)])); c.group.traverse(o => { if (o.userData.furn) pieces++; }); for (const b of c.buildings) rooms += b.rooms.length; } } return { out, pieces, rooms };
  };
  const b = build(true), a = build(false); let diff = a.out.findIndex((s, i) => s !== b.out[i]); if (diff >= 0) { const s = a.out[diff], t = b.out[diff]; let i = 0; while (s[i] === t[i]) i++; diff = s.slice(i - 60, i + 60) + ' | ' + t.slice(i - 10, i + 60); }
  ok(spots.length === 3 && a.rooms > 60, `looked at ${a.rooms} rooms in ${spots.length} kinds of town`); ok(diff === -1, `colliders, loot, loose things and buildings are the same with the new furniture (${diff})`); F.on = true; ok(air.size < things * 0.03, `${air.size} of ${things / 2} loose things are left out because nothing is under them`); ok(a.pieces === 0 && b.pieces > 100, `and ${b.pieces} pieces are dressed`);

  console.log('\nsurfaces that suit the building:');
  const f = (u) => F.finish(u, 99); ok(f('hospital').walls[0]._storey && f('hospital').ceiling !== f('house').ceiling, 'a hospital has two-tone walls and a tiled ceiling, a house does not'); ok(f('house').rug && !f('school').rug && !f('police').rug, 'rugs lie in homes only');
  const uses = Z.Town.USES; ok(['house', 'office', 'diner', 'warehouse', 'nothing known', ...uses].every(u => { const q = f(u); return q && q.walls.length === 3 && q.walls.every(Boolean) && q.floors.length === 4 && q.floors.every(Boolean) && q.ground && q.ceiling; }), 'every kind of building gets all its surfaces');
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL furniture (${fails})` : 'PASS furniture'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL furniture (crash)'); process.exit(1); });
