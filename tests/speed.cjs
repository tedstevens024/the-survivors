// What keeps a frame short: joined blocks drawn from one buffer each, plants near you as one set per shape, far cars as
// three pieces, land built in the time a frame has to spare. Run: node tests/speed.cjs
'use strict';
const { makeHarness } = require('./harness.cjs');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  BAD  ') + m); if (!c) bad++; };
(async () => {
  const H = makeHarness({ seed: 3 }); await H.boot(); const Z = H.Z, W = Z.World, G = Z.Game, P = G.P, B = Z.Batch; G.noLock = true;
  G.setMode({ id: 'survival' }); G.startRun({ seed: 4242, skipHeli: true }); G.god = true; G.warmUp(); await H.frames(30);
  const go = async (x, z) => { P.pos.set(x, W.heightAt(x, z), z); W.stream(x, z, 99); await H.frames(180); };
  await go(-31, 0); const R = G.renderer;
  const draws = async (on) => { B.on = on; let n = 0; for (const y of [0, 1.57, 3.14, 4.71]) { P.yaw = y; P.pitch = 0; await H.frames(6); n += R._opaque.length; } return n / 4; };
  const apart = await draws(false), joined = await draws(true); ok(joined < apart * 0.55, `far fewer things are drawn on their own (${joined.toFixed(0)} against ${apart.toFixed(0)} a view)`);
  ok(R._slabMain && R._slabMain.length > 20, `${R._slabMain && R._slabMain.length} joined pieces in view come from shared buffers`);
  // every joined piece lies inside its buffer, and carries the corners of the thing it stands for
  let far = 0, seen = 0, wrong = 0;
  for (const c of B.chunks) for (const s of c.joined.slabs || []) { const g = s.geo, n = g.attributes.position.count, ix = g.index.array; for (let i = 0; i < ix.length; i += 97) { seen++; if (ix[i] >= n) far++; } }
  ok(seen > 1000 && !far, `buffer corners all exist (${seen} looked at)`);
  for (const c of [...B.chunks].slice(0, 12)) for (const r of c.joined.recs) if (r.mesh && r.mesh._slab && !(r.mesh._s0 + r.mesh._n <= r.mesh._slab.geo.index.count)) wrong++;
  ok(!wrong, 'every piece ends inside its block\'s buffer');
  // plants: what the shared sets hold is what the blocks near you hold
  let shape = 0, less = 0; for (const q of B.pools.values()) { if (!q.im || q.im2 || !q.im.visible) continue; let n = 0; for (const e of q.list) if (e.now) n += e.n; shape++; if (n !== q.im.count) less++; }
  ok(shape > 3 && !less, `${shape} kinds of plants and pebbles, all copies there`);
  const grass = [...B.pools.values()].find(q => q.im2); if (grass) { const C = [grass.im, grass.im2].map((im) => { let lo = 1e9, hi = 0; for (let i = 0; i < im.count; i++) { const d = Math.hypot(im.instanceMatrix.array[i * 16 + 12] - P.pos.x, im.instanceMatrix.array[i * 16 + 14] - P.pos.z); lo = Math.min(lo, d); hi = Math.max(hi, d); } return [lo, hi, im.count]; }); ok(C[0][1] < 32 && C[1][0] > 18, `full tufts to ${C[0][1].toFixed(0)} m, thin ones from ${C[1][0].toFixed(0)} m`); }
  // a block that goes away takes its buffers and its plants with it
  const c0 = [...B.chunks][0], im0 = c0.group.children.filter(o => o.isInstancedMesh && o._hid); await go(900, 900); ok(!B.chunks.has(c0) && ![...B.pools.values()].some(q => q.list.some(e => e.c === c0)) && im0.every(o => !o._hid), 'a block left behind is let go');
  // what you break or move stops being drawn from the buffer
  await go(-31, 0); let m = null; for (const c of B.chunks) for (const r of c.joined.recs) if (!m && !r.off && r.o._bk === r && r.mesh) m = r; ok(!!m, 'a joined thing to move'); if (m) { m.o.position.y += 1; B.wake(m.o); m.o.updateMatrixWorld(true); await H.frames(3); ok(!m.o._bk, 'moved, it draws itself again'); }
  // the time a frame has to spare decides how much land it builds
  const S0 = W.stream, got = []; W.stream = function (x, z, b, ms) { got.push(ms); return S0.apply(W, arguments); }; Z.Perf.restMs = 2; await H.frames(2); const easy = got[0]; got.length = 0; Z.Perf.restMs = 30; await H.frames(1); const busy = got[0]; W.stream = S0; ok(easy > busy && busy >= 3, `spare time decides the land built: ${easy.toFixed(1)} ms in an easy frame, ${busy.toFixed(1)} in a busy one`);
  ok(/Quality: /.test(Z.Perf.text()), 'the speed report can be written');
  ok(!H.errors.length, 'no errors' + (H.errors.length ? ': ' + H.errors.slice(0, 2).join(' | ').slice(0, 500) : ''));
  console.log(bad ? `FAIL (${bad})` : 'PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
