// Survival: how people, animals and the dead are spread out (the owner, 2026-12-26: people were "way to close and
// constantly around you", "zombies are the most spawned , then infected animals are next , raiders and npcs and normal
// animals", "a realistic balance of infected life and non infected life"). Camps with people are far apart, the rest
// stand empty; people passing through come rarely, keep their distance and go again; and round the player the order holds.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 3 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, NP = Z.NPCs, CP = Z.Camps, P = G.P; G.noLock = true;
  G.renderer.render = () => {}; if (G.post) G.post.render = () => {}; // counting only, nothing to look at
  G.setMode({ id: 'survival' });

  console.log('camps:');
  const each = (r, f) => { for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) f(x, z); };
  let least = 1e9, nearest = 1e9, all = 0, homes = 0, far = 0; const per = [];
  for (const [seed, gen] of [[5, W.GEN], [11, W.GEN], [777, W.GEN], [11, 4], [11, 15]]) {
    G.newWorld(seed, true, gen); const L = [], C = []; each(24, (x, z) => { if (W.chunkInfo(x, z).camp) { C.push([x, z]); if (CP.lived(x, z)) L.push([x, z]); } });
    for (let i = 0; i < L.length; i++) { nearest = Math.min(nearest, Math.hypot(...L[i])); for (let j = 0; j < i; j++) least = Math.min(least, Math.hypot(L[i][0] - L[j][0], L[i][1] - L[j][1])); }
    all += C.length; homes += L.length; per.push(`${L.length} of ${C.length}`);
    for (const [x, z] of C) if (Math.hypot(x, z) >= CP.CLEAR && Math.hypot(x, z) < 15 && !L.some(q => Math.hypot(q[0] - x, q[1] - z) <= CP.SPREAD * 2)) far++;
  }
  ok(homes > 15, `camps with people: ${per.join(', ')}`);
  ok(least > CP.SPREAD && nearest >= CP.CLEAR, `never closer than ${Math.round(least * W.CH)} m to each other, or ${Math.round(nearest * W.CH)} m to the landing zone`);
  ok(far === 0, 'and from any given-up camp there is one with people within two such stretches');
  G.newWorld(11, true, W.GEN); let empty = null, home = null;
  each(20, (x, z) => { if (Math.hypot(x, z) > 5 && W.chunkInfo(x, z).camp) { if (CP.lived(x, z)) home = home || [x, z]; else empty = empty || [x, z]; } });
  const see = ([x, z]) => { W.stream(x * W.CH, z * W.CH, 99); const c = W.chunks.get(x + ',' + z); return { c, n: NP.units.filter(u => u.camp === c.key).length, fire: c.fires.length }; };
  const e = see(empty), h = see(home);
  ok(e.c.camp && e.n === 0 && !e.fire && e.c.buildings.some(b => b.camp), 'a given-up camp still stands, with nobody there and its fire out');
  ok(h.n >= h.c.camp.heads - 1 && h.fire, `a camp with people is as full as ever (${h.n} of ${h.c.camp.heads}), its fire lit`);

  console.log('\npeople passing through:');
  G.startRun({ seed: 5, skipHeli: true }); G.run.t = 400; const alive = () => { P.hp = P.maxHp; P.dead = false; P.food = P.water = 100; G.state = 'play'; };
  const came = []; const su = NP.spawnUnit; NP.spawnUnit = (f, x, z, o = {}) => { const u = su(f, x, z, o); if (u && !o.chunkKey) came.push([Math.hypot(x - P.pos.x, z - P.pos.z), u, Z.Eco._now || 0]); return u; };
  // half an hour of their clocks, without the rest of the game: how often do they come?
  let t = 0, groups = 0, was = 0; const E = Z.Eco;
  for (; t < 1800; t += 0.5) { E.update(0.5, P, G, t); Z.Nemesis.update(0.5, P, G, t); if (came.length > was) { groups++; was = came.length; } for (const u of NP.units.slice()) if (!u.chunkKey && !u.recruited) NP.leave(u); for (const z of Z.Zombies.list.slice(8)) Z.Zombies.remove(z); for (const a of Z.POIs.wildlife.slice(4)) a.hp = 0, a.alive = false; }
  ok(groups >= 1 && groups <= 8, `${groups} times in half an hour someone comes by`);
  ok(came.every(c => c[0] > 55), `never closer than ${Math.round(Math.min(...came.map(c => c[0])))} m when they appear`);
  alive(); const u = su('raiders', P.pos.x + 70, P.pos.z, { eventId: 'x' }), d0 = Math.hypot(u.pos.x - P.pos.x, u.pos.z - P.pos.z); u.stay = 78;
  Z.Zombies.list.slice().forEach(z => Z.Zombies.remove(z)); for (const a of Z.POIs.wildlife.slice()) { a.alive = false; W.scene.remove(a.mesh); } Z.POIs.wildlife.length = 0;
  for (let i = 0; i < 60 * 42; i++) { alive(); NP.update(1 / 60, P, G, i / 60); } // only the people, so nothing else comes near
  ok(!NP.units.includes(u) || Math.hypot(u.pos.x - P.pos.x, u.pos.z - P.pos.z) > d0 + 20, 'with nothing to do there they walk on, and are gone');

  console.log('\nround the player:');
  const spot = (f) => { for (let R = 4; R < 30; R++) for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) if (Math.max(Math.abs(x), Math.abs(z)) === R && f(W.chunkInfo(x, z), x, z)) return [x, z]; };
  const sum = { z: 0, i: 0, p: 0, a: 0, n: 0 };
  for (const [name, f, tod] of [['small town, day', (i, x, z) => i.zone === 'smalltown' && !CP.near(x, z, 3), 0.35], ['city, night', (i, x, z) => i.zone === 'city' && !CP.near(x, z, 3), 0.8], ['country, day', (i, x, z) => i.zone === 'country' && !CP.near(x, z, 3), 0.45]]) {
    const [cx, cz] = spot(f); W.stream(cx * W.CH, cz * W.CH, 99); P.pos.set(cx * W.CH, W.heightAt(cx * W.CH, cz * W.CH), cz * W.CH); G.run.t = 400; G.tod = tod; const s = { z: 0, i: 0, p: 0, a: 0, n: 0 };
    await H.frames(60 * 100, undefined, (k) => {
      alive(); P.vel.set(0, 0, 0);
      if (k % 45 === 0) { const c = Z.Zombies.list.filter(z => z.alive && Math.hypot(z.pos.x - P.pos.x, z.pos.z - P.pos.z) < 7)[0]; if (c) Z.Zombies.remove(c); const w = Z.POIs.wildlife.find(a => a.alive && a.infected && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < 5); if (w && k % 135 === 0) w.alive = false, W.scene.remove(w.mesh); }
      if (k < 1800 || k % 30) return; const near = (o) => o.alive && Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z) < 80;
      s.n++; s.z += Z.Zombies.list.filter(near).length; s.i += Z.POIs.wildlife.filter(a => a.infected && near(a)).length; s.a += Z.POIs.wildlife.filter(a => !a.infected && near(a)).length; s.p += NP.units.filter(q => !q.recruited && near(q)).length;
    });
    for (const q in sum) sum[q] += s[q]; const m = (q) => (s[q] / s.n).toFixed(1);
    ok(s.z > s.i && s.i > s.p && s.i > s.a, `${name}: ${m('z')} zombies, ${m('i')} infected animals, ${m('p')} people, ${m('a')} healthy animals`);
  }
  ok(sum.i > sum.a + sum.p, `infected animals outnumber people and healthy animals together (${(sum.i / sum.n).toFixed(1)} to ${((sum.a + sum.p) / sum.n).toFixed(1)})`);
  const rep = H.report(); ok(rep.errorCount === 0, `no script errors (${rep.errorCount}) ${rep.errors.slice(0, 3).join(' ')}`);
  console.log(fails ? `\n${fails} FAILED` : '\nall checks passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
