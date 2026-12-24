// Checks for round 11j (world generator 14): the railway across the map (walked end to end, its crossings, freight cars,
// switch tower, platforms and yard), the places at the edge of town and out in the country (salvage yards, water works,
// campgrounds, radio masts, double-wides, A-frames), what was added to farms, barns, homesteads, sawmills and gas
// stations, the small town's wrap-around porches, garages, fire bay, siren and shop corners. Every way in is walked and
// every ladder is checked from foot to top. Older saves have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH, V = Z.M.Vector3;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 }); for (let i = 0; i < 4; i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {}; G.hurtPlayer = () => {};
  const walk = (pts, y0) => {
    const p = new V(pts[0][0], y0 != null ? y0 : W.groundAt(pts[0][0], pts[0][1], W.heightAt(pts[0][0], pts[0][1]) + 0.6), pts[0][1]);
    for (const b of pts.slice(1)) { let st = 0, there = false; for (let i = 0; i < 900; i++) { const dx = b[0] - p.x, dz = b[1] - p.z, d = Math.hypot(dx, dz); if (d < 0.35) { there = true; break; } const ox = p.x, oz = p.z, oy = p.y; p.x += dx / d * 0.12; p.z += dz / d * 0.12; W.pushOut(p, 0.32, p.y, 1.7); p.y = W.groundAt(p.x, p.z, p.y + 0.3); if (oy - p.y > 0.8) return `falls ${(oy - p.y).toFixed(1)} m`; if (Math.hypot(p.x - ox, p.z - oz) < 0.03) { if (++st > 14) return `stuck ${d.toFixed(1)} m short`; } else st = 0; } if (!there) return 'never got there'; }
    walk.y = p.y; return '';
  };
  const climb = (l) => {
    const g = W.groundAt(l.ex, l.ez, l.ey + 0.3); if (Math.abs(g - l.ey) > 0.12) return `nothing to step onto (${(g - l.ey).toFixed(2)})`;
    const t = new V(l.ex, l.ey, l.ez); W.pushOut(t, 0.32, l.ey + 0.02, 1.7); if (Math.hypot(t.x - l.ex, t.z - l.ez) > 0.25) return 'the top is blocked';
    for (let y = l.y0 + 0.05; y < l.y1; y += 0.5) { const e = new V(l.x + l.nx * 0.4, y, l.z + l.nz * 0.4), a = e.x, b = e.z; W.pushOut(e, 0.3, y, 1.7); if (Math.hypot(e.x - a, e.z - b) > 0.3) return `blocked ${(y - l.y0).toFixed(1)} m up`; } return '';
  };
  const n = {}, bad = {}, T = (k, m, at) => { n[k] = (n[k] || 0) + 1; if (m) (bad[k] || (bad[k] = [])).push(`${at}: ${m}`); };
  const place = (p, at) => { for (const q of p.ways || []) { const m = walk(q.pts, q.start != null ? q.start : null); T(q.name, m || (q.floor != null && Math.abs(walk.y - q.floor) > 0.25 ? `ends at the wrong height (${(walk.y - q.floor).toFixed(2)})` : ''), at); } for (const l of p.ladders || []) T(`${p.kind || 'farm'} ladder`, climb(l), at); };
  const rails = (x, row) => {
    W.stream(x * CH, row * CH, 1); const c = W.chunks.get(x + ',' + row), k = c.railKit, z = row * CH, at = c.key; if (!k) return T('track', 'none', at);
    T('track', walk([[x * CH - 19.5, z], [x * CH + 19.5, z]]) || walk([[x * CH + 19.5, z], [x * CH - 19.5, z]]), at); if (k.bridge) T('river bridge', '', at);
    for (const q of k.crossings) T('level crossing', walk([[q.x + 1.5, q.z - 9], [q.x + 1.5, q.z + 9]]), at);
    for (const q of k.stock) { T('rolling stock', '', at); if (q.way) T('boxcar, climbing in', walk([...q.way, q.inside], q.deck ? q.floor : null) || (Math.abs(walk.y - q.floor) > 0.3 ? 'wrong height' : ''), at); }
    if (k.tower) T('switch tower', walk([k.tower.foot, k.tower.top, k.tower.room]) || (Math.abs(walk.y - k.tower.y) > 0.3 ? 'wrong height' : ''), at); if (k.platform) T('loading platform', walk([k.platform.foot, k.platform.top]), at); if (k.station) T('station platform', walk([[k.station.x + 8, k.station.z], [k.station.x, k.station.z - k.station.sz * 0.6]]), at);
    let step = 0; for (let a = -19; a < 19; a++) step = Math.max(step, Math.abs(Z.Rail.y(x * CH + a + 1, z) - Z.Rail.y(x * CH + a, z))); T('grade', step > 0.16 ? `${(step * 100).toFixed(0)} in a hundred` : '', at);
    for (const p of (c.landmark && c.landmark.parts) || []) { T('by the line: ' + (p.kind || p.use), '', at); if (p.way) T('feed warehouse', walk(p.way, p.floor), at); }
  };
  const seedBad = {};
  for (const seed of [5, 11]) {
    G.newWorld(seed, true, 14); let row = null; for (let z = -20; z < 30; z++) if (Z.Rail.row(z)) { row = z; break; }
    for (let x = -14; x <= 14; x++) rails(x, row);
    const R = 13, seen = {}; for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) {
      const i = W.chunkInfo(cx, cz), k = i.country && i.country.kind, small = i.zone === 'smalltown' && !i.rail; if (!k && !small) continue; const key = k || (i.mainEW || i.mainNS ? 'main street' : 'side street'); if ((seen[key] = (seen[key] || 0) + 1) > (small ? 26 : 5)) continue;
      W.stream(cx * CH, cz * CH, 1); const c = W.chunks.get(cx + ',' + cz), at = `${seed}/${c.key}`; if (k) T('country: ' + k, c.country ? '' : 'not built', at);
      for (const p of [c.country && c.country.place, ...((c.country && c.country.extra) || [])]) if (p) place(p, at); if (c.country) { for (const q of ['tractor', 'aframe', 'greenhouse']) if (c.country.parts.includes(q)) T('part: ' + q, '', at); if (c.country.garage) T('farm garage', walk(c.country.garage.way), at); }
      for (const b of c.buildings || []) { if (b.porch) T('wrap-around porch', walk([[...b.toW((b.porch.side > 0 ? b.hw : -b.hw) + b.porch.side * 0.6, b.porch.ze - 2.1)], [...b.toW((b.porch.side > 0 ? b.hw : -b.hw) + b.porch.side * 0.8, -b.hd - 0.9)], [b.doors[0].inside[0], b.doors[0].inside[1]]].map((q, j) => j === 2 ? b.toW(0, -b.hd - 1.1) : q), b.base + 0.12), at); if (b.mudroom) { const d = b.doors[b.doors.length - 1]; T('mudroom', walk([[d.x, d.z], d.inside]), at); } if (b.garage) T('town garage', walk(b.garage.way), at); if (b.fallen) T('fallen-in roof', '', at); if (b.use === 'townhall') { T('town hall', '', at); if (b.siren) T('siren', '', at); if (b.motor) T('fire bay', b.rooms.some(q => q.kind === 'vbay') ? '' : 'empty', at); } if (b.use === 'victorian') T('victorian', '', at);
        for (const [use, f] of [['general', 'post'], ['general', 'hardware'], ['sporting', 'gunRack'], ['sporting', 'rods'], ['bait', 'bait'], ['tavern', 'darts'], ['printshop', 'paper']]) if (b.use === use) T(`${use}: ${f}`, b[f] ? '' : 'missing', at); if (b.woodStove) T('wood stove', '', at); }
      for (const p of (c.landmark && c.landmark.parts) || []) if (p.ladder) T('water tower ladder', climb(p.ladder), at);
    }
  }
  void seedBad;
  const show = (list) => { for (const [k, lim] of list) { const b = bad[k] || []; ok(n[k] > 0 && b.length <= Math.floor(n[k] * (lim || 0)), `${k}: ${n[k] || 0}${b.length ? ` (${b.length} bad)` : ''}`); if (b.length) console.log('       ' + b.slice(0, 4).join('\n       ')); } };
  console.log('\nthe railway:'); show([['track'], ['grade'], ['river bridge'], ['level crossing'], ['rolling stock'], ['boxcar, climbing in'], ['switch tower'], ['loading platform'], ['station platform'], ['by the line: elevator'], ['by the line: feed'], ['feed warehouse']]);
  console.log('\nplaces:'); show([...Z.Rural.KINDS.map(k => ['country: ' + k]), ['lane'], ['gate'], ['guard shack'], ['office'], ['pump house'], ['catwalk'], ['bathhouse'], ['pavilion'], ['camper'], ['shack'], ['double-wide'], ['double-wide bath'], ['double-wide bedroom'], ['double-wide back door'], ['A-frame'], ['junkyard ladder'], ['waterworks ladder'], ['radio ladder']]);
  console.log('\nfarms and homesteads:'); show([['farm ladder'], ['tack room'], ['farm garage'], ['mudroom'], ['wrap-around porch'], ['wood stove'], ['fallen-in roof'], ['part: tractor'], ['part: aframe'], ['part: greenhouse']]);
  console.log('\nthe small town:'); show([['town garage'], ['victorian'], ['town hall'], ['siren'], ['fire bay'], ['water tower ladder'], ['general: post', 0.2], ['general: hardware', 0.2], ['sporting: gunRack', 0.2], ['sporting: rods', 0.25], ['bait: bait', 0.2], ['tavern: darts'], ['printshop: paper', 0.2]]);
  console.log('\nolder saves:'); G.newWorld(5, true, 13); let had = 0, looked = 0; for (let x = -12; x <= 12; x += 2) for (let z = -10; z <= 10; z += 2) { const i = W.chunkInfo(x, z); if (i.rail || (i.country && Z.Rural.KINDS.includes(i.country.kind))) had++; if (!i.country) continue; W.stream(x * CH, z * CH, 1); const c = W.chunks.get(x + ',' + z); looked++; if (c.railKit || (c.country && (c.country.place || c.country.extra || c.country.garage)) || (c.buildings || []).some(b => b.porch || b.mudroom || b.siren || b.fallen)) had++; }
  ok(!had && looked > 5, `a world from the version before has none of this (${looked} country blocks looked at)`);
  console.log(fails ? `\n${fails} FAILED` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
