// Checks for round 11a, step 1: loose things inside buildings (world generator 3). Kitchens, living rooms, offices,
// bedrooms, bathrooms, storerooms and shops get bottles, cans, jars, mugs, books and boxes on their tables, desks,
// counters and shelves and on the floor. They rest on the surface they were put on, sleep until disturbed, get
// shoved when you walk into them, fall when the table under them breaks, fly in a blast, and the ones worth having
// can be picked up. Worlds made with an older generator don't get them, so old saves keep their layout.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, P = G.P, PH = Z.Physics, ZM = Z.Zombies;
  ok(W.GEN >= 3, `the world generator is version 3 or later (${W.GEN})`);
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.god = true; G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { P.hp = Math.max(P.hp, 100); P.dead = false; if (G.state === 'menu') G.state = 'play'; for (let i = ZM.list.length - 1; i >= 0; i--) ZM.remove(ZM.list[i], i); };
  const small = () => PH.bodies.filter(b => b.small && !b.gone);

  // go to the town buildings until enough are loaded
  let tries = 0;
  while (small().length < 40 && tries < 12) {
    const b = W.buildings.filter(q => q.rooms && q.rooms.length)[tries * 3] || W.buildings[0];
    if (b) { const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; P.pos.set(cx, W.groundAt(cx, cz, 99), cz + Math.max(6, (b.z1 - b.z0) / 2 + 3)); }
    await H.frames(90, undefined, keep); tries++;
  }
  const all = small();
  const kinds = new Set(all.map(b => b.kind));
  ok(all.length >= 40, `buildings are full of small loose things (${all.length} loaded)`);
  ok(kinds.size >= 5, `of several kinds (${[...kinds].join(', ')})`);
  const raised = all.filter(b => b.pos.y - W.heightAt(b.pos.x, b.pos.z) > 0.6);
  ok(raised.length > 5, `many stand on tables, counters and shelves (${raised.length})`);
  const withItem = all.filter(b => b.item);
  ok(withItem.length > 3 && withItem.length < all.length, `some are worth taking, not all (${withItem.length} of ${all.length})`);

  console.log('\nresting:');
  // each thing sits on what is under it: nothing floats or sinks
  let bad = 0, worst = 0;
  for (const b of all) { if (b.down) continue; b.col.off = true; const g = W.groundAt(b.pos.x, b.pos.z, b.pos.y + 0.05); b.col.off = false; const e = Math.abs(g - b.pos.y); worst = Math.max(worst, e); if (e > 0.03) bad++; }
  ok(bad <= Math.max(1, all.length * 0.03), `everything rests on the surface under it (${bad} off, worst ${worst.toFixed(3)} m)`);
  const y0 = all.map(b => b.pos.y), x0 = all.map(b => b.pos.x);
  const asleep0 = all.filter(b => b.sleep > 1.5).length;
  P.pos.set(P.pos.x + 400, P.pos.y, P.pos.z); // well away, so nothing is bumped
  await H.frames(60, undefined, () => { keep(); });
  let moved = 0; all.forEach((b, i) => { if (!b.gone && (Math.abs(b.pos.y - y0[i]) > 0.01 || Math.abs(b.pos.x - x0[i]) > 0.01)) moved++; });
  ok(asleep0 >= all.length * 0.95, `they sleep until disturbed (${asleep0} of ${all.length})`);
  ok(moved === 0, `left alone, nothing moves (${moved} moved)`);

  console.log('\ndisturbed:');
  // walk into one on the floor
  const fl = small().find(b => Math.abs(b.pos.y - W.heightAt(b.pos.x, b.pos.z) - 0.05) < 0.35 && b.kind !== 'box' && b.kind !== 'chair' && b.kind !== 'stool'); // (not one down in a cellar)
  if (fl) {
    const sx = fl.pos.x, sz = fl.pos.z;
    let pushed = 0;
    await H.frames(40, undefined, (i) => { keep(); P.pos.set(sx - 0.42 + i * 0.01, fl.pos.y, sz); P.vel.set(3.5, 0, 0); pushed = Math.max(pushed, Math.hypot(fl.pos.x - sx, fl.pos.z - sz)); });
    ok(pushed > 0.15, `walking into a ${fl.kind} on the floor kicks it along (${pushed.toFixed(2)} m)`);
  } else ok(false, 'found something on the floor to kick');
  P.vel.set(0, 0, 0);

  // break the table under some things
  const D = Z.Destruct, onTop = (d) => small().filter(b => Math.abs(b.pos.x - d.x) < d.w * 0.7 + 0.2 && Math.abs(b.pos.z - d.z) < d.d * 0.7 + 0.2 && b.pos.y > d.y + d.h - 0.1 && b.pos.y < d.y + d.h + 0.2);
  const tbl = D && D.list ? D.list.find(d => d.kind === 'furniture' && d.alive !== false && d.h > 0.5 && d.h < 1.2 && onTop(d).length) : null;
  if (tbl) {
    const items = onTop(tbl), ys = items.map(b => b.pos.y);
    P.pos.set(tbl.x + 3, W.groundAt(tbl.x + 3, tbl.z, tbl.y + 1), tbl.z);
    D.damage(tbl, 1e6, new Z.M.Vector3(tbl.x, tbl.y + 0.5, tbl.z), new Z.M.Vector3(-1, 0, 0), { player: true });
    await H.frames(90, undefined, keep);
    const fell = items.filter((b, i) => ys[i] - b.pos.y > Math.min(0.4, tbl.h * 0.6)).length;
    ok(fell === items.length, `when the ${tbl.name} breaks, what stood on it falls (${fell} of ${items.length})`);
  } else ok(false, 'found a table with things on it to break');

  // a blast throws them
  const near = small().filter(b => b.kind !== 'box' && b.pos.y - W.heightAt(b.pos.x, b.pos.z) < 0.4)[0];
  if (near) {
    const before = near.pos.clone();
    PH.explode(near.pos.clone().add(new Z.M.Vector3(0.8, 0.1, 0)), 4, 0, {});
    // how far it flew, counting the way there: a mug can hit the wall beside it and drop back near where it stood
    let path = 0; const last = before.clone();
    for (let i = 0; i < 40 && !near.gone; i++) { await H.frames(1, undefined, keep); path += near.pos.distanceTo(last); last.copy(near.pos); }
    ok(near.gone || path > 0.8, `a blast throws them about (${near.kind}, ${near.gone ? 'gone' : path.toFixed(2) + ' m flown, ' + near.pos.distanceTo(before).toFixed(2) + ' m from where it stood'})`);
  }

  console.log('\npicking up:');
  // beside a crate or a locker, searching that comes first, so take one that is offered itself when you walk up to it
  let tk = null;
  for (const b of small().filter(q => q.item && q.pos.y - W.heightAt(q.pos.x, q.pos.z) < 1.4).slice(0, 25)) {
    P.pos.set(b.pos.x + 1, W.groundAt(b.pos.x + 1, b.pos.z, b.pos.y + 0.5), b.pos.z); P.yaw = Math.PI / 2; await H.frames(2, undefined, keep);
    if (PH.nearestPickup(P) === b && /hold f to take/i.test(G.prompt || '')) { tk = b; break; }
  }
  if (tk) {
    const dx = 1.0;
    P.pos.set(tk.pos.x + dx, W.groundAt(tk.pos.x + dx, tk.pos.z, tk.pos.y + 0.5), tk.pos.z); P.yaw = Math.PI / 2; // facing -x, toward it
    await H.frames(2, undefined, keep);
    const pick = PH.nearestPickup(P);
    ok(pick === tk, `in front of a ${tk.kind}, you're offered ${Z.Prog.ITEMS[tk.item].name}`);
    G.pack.items.length = 0; // room in the pack
    const id = tk.item, before = G.pack.items.filter(i => i.id === id).length;
    H.key('KeyF', true); await H.frames(30, undefined, () => { keep(); P.pos.set(tk.pos.x + dx, P.pos.y, tk.pos.z); P.yaw = Math.PI / 2; }); H.key('KeyF', false);
    await H.frames(2, undefined, keep);
    const after = G.pack.items.filter(i => i.id === id).length;
    ok(after === before + 1 && tk.gone, `holding F puts it in your pack (${before} to ${after})`);
  } else ok(false, 'found something worth taking');

  console.log('\nbuilding types:');
  G.newWorld(11, true, 3);
  const recs = new Set(), CH = W.CH;
  outer: for (let rr = 0; rr < 40; rr++) for (let i = -rr; i <= rr; i++) for (const [cx, cz] of [[i, -rr], [i, rr], [-rr, i], [rr, i]]) {
    const inf = W.chunkInfo(cx, cz);
    if (inf.biome !== 'town' && inf.biome !== 'city') continue;
    W.stream(cx * CH, cz * CH, 99);
    for (const b of W.buildings) recs.add(b);
    if (recs.size > 160) break outer;
  }
  const uniq = new Map(); for (const b of recs) uniq.set(b.x0.toFixed(1) + ',' + b.z0.toFixed(1), b); // a chunk built twice is one building
  const blds = [...uniq.values()].filter(b => b.use);
  const byUse = {}; for (const b of blds) byUse[b.use] = (byUse[b.use] || 0) + 1;
  ok(blds.length > 40 && blds.length === uniq.size, `every building in a new world has a purpose (${blds.length} of ${uniq.size})`);
  ok(['house', 'apartment', 'store', 'office', 'police', 'firehouse', 'courthouse'].filter(u => byUse[u]).length >= 6, `houses, apartments, stores, offices, police stations, firehouses and courthouses (${JSON.stringify(byUse)})`);
  const has = (u, k) => blds.filter(b => b.use === u).every(b => b.rooms.some(rm => rm.kind === k));
  ok(has('police', 'cells') && blds.filter(b => b.use === 'police' && b.rooms.filter(rm => rm.f === 0).length >= 3).every(b => b.rooms.some(rm => rm.kind === 'lockers')), 'police stations have holding cells, and a locker room when there is space');
  ok(has('firehouse', 'bay') && blds.filter(b => b.use === 'firehouse' && b.floors > 1).every(b => b.rooms.some(rm => rm.kind === 'bunks')), 'firehouses have an engine bay, and bunks upstairs');
  ok(has('courthouse', 'courtroom'), 'courthouses have a courtroom');
  ok(has('store', 'shop'), 'stores have a shop floor');
  ok(blds.filter(b => b.use === 'house').every(b => b.rooms.some(rm => rm.kind === 'kitchen') && b.rooms.some(rm => rm.kind === 'living')), 'houses have a kitchen and a living room');
  // no two buildings alike: size, floors, use and room plan
  const sig = new Set(blds.map(b => [b.use, b.floors, (b.hw * 2).toFixed(1), (b.hd * 2).toFixed(1), b.rooms.map(rm => rm.kind + (rm.props.length)).join('.')].join('|')));
  ok(sig.size >= blds.length * 0.97, `no two buildings come out alike (${sig.size} different of ${blds.length})`);
  // every furnished room still leaves its doorways clear
  let blocked = 0;
  for (const b of blds) for (const rm of b.rooms) for (const cl of rm.clear || []) if (rm.props.some(p => p.x0 < cl.x1 && p.x1 > cl.x0 && p.z0 < cl.z1 && p.z1 > cl.z0 && p.tag !== 'debris')) blocked++;
  ok(blocked === 0, `no furniture stands in a doorway (${blocked})`);

  console.log('\nolder worlds:');
  G.newWorld(4242, true, 2);
  await H.frames(60, undefined, keep);
  ok(small().length === 0, `a world made with generator 2 has none, so old saves keep their layout (${small().length})`);

  await H.frames(5, undefined, keep);
  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round11a (${fails})` : 'PASS round11a');
  process.exit(fails ? 1 : 0);
})();
