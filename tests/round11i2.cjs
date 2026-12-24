// Checks for round 11i, second part (world generator 13): the insides of shops and services (every laid-out room can be
// walked through from the front door, and holds what it should), loading docks, escalators, a police garage, oil pits,
// home garages, carports, sheds, patios and fences, the projects' courts, the L-shaped motel, garden flats round a pool,
// the storage yard, the store and car wash by the pumps, the strip mall's trades. Older saves have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH, V = Z.M.Vector3;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 }); for (let i = 0; i < 4; i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {}; G.hurtPlayer = () => {};
  const seed = 5; G.newWorld(seed, true, 13);
  const walk = (a, b, y0) => { const p = new V(a[0], y0 != null ? y0 : W.groundAt(a[0], a[1], W.heightAt(a[0], a[1]) + 0.6), a[1]); let st = 0; for (let i = 0; i < 400; i++) { const dx = b[0] - p.x, dz = b[1] - p.z, d = Math.hypot(dx, dz); if (d < 0.35) { walk.y = p.y; return ''; } const ox = p.x, oz = p.z; p.x += dx / d * 0.12; p.z += dz / d * 0.12; W.pushOut(p, 0.32, p.y, 1.7); p.y = W.groundAt(p.x, p.z, p.y + 0.3); if (Math.hypot(p.x - ox, p.z - oz) < 0.03) { if (++st > 14) return `stuck ${d.toFixed(1)} m short`; } else st = 0; } return 'never arrives'; };
  const S = 0.25;
  // the share of a room's free floor that joins up with the hall
  const reach = (b, rooms, f) => {
    const y = b.base + f * b.FH + 0.06, nx = Math.ceil(b.hw * 2 / S), nz = Math.ceil(b.hd * 2 / S), free = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz), hx = b.hw - 1.66, out = [];
    const at = (i, k) => b.toW(-b.hw + (i + .5) * S, -b.hd + (k + .5) * S), locks = rooms.flatMap(r => r.locks || []);
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const [x, z] = at(i, k); if ((!W.blocked(x, z, 0.28, y, 1.7, 0.3) && Math.abs(W.groundAt(x, z, y + 0.2) - y) < 0.5) || locks.some(q => x > q.x0 - .3 && x < q.x1 + .3 && z > q.z0 - .3 && z < q.z1 + .3)) free[i + k * nx] = 1; }
    const q = []; for (let i = 0; i < nx; i++) for (let k = 2; k < (f ? nz : 10); k++) if (Math.abs(-b.hw + (i + .5) * S - hx) < 1.2 && free[i + k * nx]) { seen[i + k * nx] = 1; q.push(i + k * nx); }
    while (q.length) { const n = q.pop(), i = n % nx, k = (n / nx) | 0; for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = k + d, m = u + v * nx; if (u < 0 || v < 0 || u >= nx || v >= nz || !free[m] || seen[m]) continue; seen[m] = 1; q.push(m); } }
    for (const r of rooms) if (r.f === f) { let fr = 0, se = 0; for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const lx = -b.hw + (i + .5) * S, lz = -b.hd + (k + .5) * S; if (lx > r.x0 && lx < r.x1 && lz > r.z0 && lz < r.z1 && free[i + k * nx]) { fr++; se += seen[i + k * nx]; } } out.push([r, se / Math.max(1, fr)]); }
    return out;
  };
  const n = {}, bad = {}, kinds = {}, cut = [], few = [];
  const T = (k, m, at) => { n[k] = (n[k] || 0) + 1; if (m) (bad[k] || (bad[k] = [])).push(`${at}: ${m}`); };
  const look = (x, z) => {
    W.stream(x * CH, z * CH, 1); const c = W.chunks.get(x + ',' + z); if (!c) return;
    for (const b of c.buildings || []) {
      if (b.tower || !b.rooms) continue;
      const mine = b.rooms.filter(r => Z.Interiors.has(r.kind) && !(r.y < -1)), per = {};
      for (const f of new Set(mine.map(r => r.f))) for (const [r, s] of reach(b, mine, f)) { if ((per[r.kind] = (per[r.kind] || 0) + 1) > 1) continue; const K = kinds[r.kind] || (kinds[r.kind] = { n: 0, props: 0 }); K.n++; K.props += r.props.filter(p => p.tag !== 'built' && p.tag !== 'debris').length; if (s < 0.6) cut.push(`${c.key} ${b.use} floor ${f + 1} ${r.kind}: ${(s * 100).toFixed(0)}% within reach`); }
      const y = b.yard; if (y) { T('home, ' + y.kind, '', c.key); if (y.garage) { T('garage back door', walk(y.garage.back, y.garage.inside), c.key); if (y.garage.state === 'open') T('garage, driving in', walk(y.garage.bay[0], y.garage.bay[1]), c.key); } if (y.shed) T('shed', walk(y.shed.door, [y.shed.x, y.shed.z]), c.key); if (y.patio) T('patio', '', c.key); if (y.fence) T('board fence', '', c.key); }
      if (b.dock) T('loading dock', walk([b.dock.x, b.dock.z], b.dock.inside, b.dock.y), c.key);
      if (b.esc) { const s = b.stairs.find(q => q.escalator), dx = s.top[0] - s.bottom[0], dz = s.top[1] - s.bottom[1], L = Math.hypot(dx, dz), a = [s.bottom[0] - dx / L * 0.7, s.bottom[1] - dz / L * 0.7], e = [s.top[0] + dx / L * 0.6, s.top[1] + dz / L * 0.6]; let m = walk(a, e, s.y0 + 0.06); if (!m && Math.abs(walk.y - s.y1) > 0.5) m = 'arrives at the wrong height'; T('escalator', m || walk(e, a, s.y1 + 0.06), c.key); }
      if (b.pit) { const [a, e, p, q] = b.pit, m = (a + e) / 2; const s = walk(b.toW(m, q + 0.7), b.toW(m, q - 2.2), b.base + 0.06); T('oil pit', s || (walk.y > b.base - 1.1 ? 'no way down' : ''), c.key); void p; }
      if (b.motor) T('police garage', '', c.key); if (b.bars) T('barred window', '', c.key); if (b.use === 'projects') T('projects', '', c.key); if (b.boarded) T('boarded flats', '', c.key);
    }
    for (const p of (c.landmark && c.landmark.parts) || []) {
      T(p.kind, '', c.key); if (['motel', 'storage', 'mart', 'carwash', 'pool', 'strip'].includes(p.kind)) for (const d of p.doors || []) if (d.inside) T(p.kind + ' door', walk([d.x, d.z], d.inside), c.key);
      if (p.gate) { T('storage gate', walk(p.gate, p.gateIn), c.key); T('storage office', walk(p.office, p.inside), c.key); }
      if (p.cooler) T('walk-in cooler', walk(p.cooler[0], p.cooler[1]) || walk(p.cooler[1], p.cooler[2]), c.key);
      if (p.kind === 'pool') T('pool floor', p.pool.y - W.groundAt(p.pool.x, p.pool.z, p.pool.y + 0.4) < 0.1 ? '' : 'missing', c.key);
      if (p.tanks) T('tank covers', '', c.key); if (p.kind === 'strip') for (const t of p.trades) T('shop: ' + t, '', c.key);
    }
    for (const q of c.courts || []) T('court: ' + q.kind, '', c.key);
  };
  const R = 9; for (let x = -13; x <= R; x++) for (let z = -13; z <= R; z++) { const zn = W.chunkInfo(x, z).zone; if (zn === 'city' || zn === 'bigcity') look(x, z); }
  console.log('\nrooms:');
  for (const k of Z.Interiors.kinds) ok(kinds[k] && kinds[k].props / kinds[k].n >= (k === 'motor' ? 0.5 : k === 'bank' ? 1.5 : 2), `${k}: ${kinds[k] ? `${kinds[k].n} rooms, ${(kinds[k].props / kinds[k].n).toFixed(1)} pieces in each` : 'none found'}`);
  ok(!cut.length, 'every laid-out room can be walked into and through from the hall'); for (const m of cut.slice(0, 8)) console.log('       ' + m);
  console.log('\nplaces:');
  const WANT = ['home, garage', 'home, carport', 'garage back door', 'garage, driving in', 'shed', 'patio', 'board fence', 'loading dock', 'escalator', 'oil pit', 'police garage', 'barred window', 'projects', 'boarded flats', 'court: hoop', 'court: tables', 'court: climb', 'court: benches', 'motel', 'motel door', 'pool', 'pool door', 'pool floor', 'storage', 'storage gate', 'storage office', 'storage door', 'mart', 'mart door', 'walk-in cooler', 'carwash', 'carwash door', 'tank covers', 'strip', 'strip door', ...Z.Yards.TRADES.map(t => 'shop: ' + t)];
  for (const k of WANT) { const b = bad[k] || [], lim = / door$/.test(k) || k === 'pool door' ? Math.ceil(n[k] * 0.03) : 0; ok(n[k] > 0 && b.length <= lim, `${k}: ${n[k] || 0}${b.length ? ` (${b.length} blocked)` : ''}`); if (b.length) console.log('       ' + b.slice(0, 3).join('\n       ')); }
  // older saves keep what they had
  console.log('\nolder saves:');
  G.newWorld(seed, true, 12); let had = 0, seenB = 0; for (let x = -12; x <= -4; x += 2) for (let z = -8; z <= 0; z += 2) { W.stream(x * CH, z * CH, 1); const c = W.chunks.get(x + ',' + z); if (!c) continue; if (c.courts) had++; for (const b of c.buildings || []) { seenB++; if (b.yard || b.dock || b.esc || b.pit || b.motor || b.planned) had++; } for (const p of (c.landmark && c.landmark.parts) || []) if (p.shape || p.gate || p.trades || p.tanks) had++; }
  ok(!had && seenB > 10, `a world from the version before has none of this (${seenB} buildings looked at)`);
  console.log(fails ? `\n${fails} FAILED` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
