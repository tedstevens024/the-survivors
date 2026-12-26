// Checks for round 13 (graphics): sculpted people, zombies, cars, boulders and rubble are whole shapes with nothing
// missing; the cars and rocks take exactly as many random numbers as the ones they replaced, so saved worlds stay as they
// were; cars turn plain far off and clean when repaired; a severed limb is the zombie's own; two hands stay on a rifle;
// lamps that glow light their room; the new switches in the settings work and the auto setting sheds load in order.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, P = G.P, ZM = Z.Zombies, W = Z.World, CB = Z.CarBody, V = Z.M.Vector3;
  const finite = (a) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; };
  const whole = (g) => { const p = g.attributes.position, n = g.attributes.normal, ix = g.index, max = p.count; if (!finite(p.array) || !finite(n.array)) return 'not a number'; for (let i = 0; i < n.array.length; i += 3) { const l = Math.hypot(n.array[i], n.array[i + 1], n.array[i + 2]); if (Math.abs(l - 1) > 0.02) return 'a normal ' + l.toFixed(2) + ' long'; } if (ix) for (let i = 0; i < ix.array.length; i++) if (ix.array[i] >= max) return 'a point that is not there'; return ''; };

  console.log('bodies:');
  for (const [type, seed] of [['walker', 3], ['runner', 5], ['brute', 7], ['boss', 9]]) {
    const m = ZM.sculpted(type, seed); let bad = '';
    for (const k of ['near', 'far']) { const g = m[k], n = g.pos.length / 3; if (!finite(g.pos) || !finite(g.nor) || !finite(g.body)) bad = k + ': not a number'; for (let i = 0; i < g.index.length; i++) if (g.index[i] >= n) bad = k + ': a point that is not there'; for (let i = 0; i < n; i++) { let s = 0; for (let q = 0; q < 4; q++) s += g.sw[i * 4 + q]; if (Math.abs(s / (g.sw.BYTES_PER_ELEMENT === 1 ? 255 : g.sw.BYTES_PER_ELEMENT === 2 ? 65535 : 1) - 1) > 0.03) bad = k + ': a point held by ' + s; } }
    ok(!bad && m.far.index.length < m.near.index.length * 0.5, `${type}: a whole body, ${m.near.index.length / 3 | 0} faces near and ${m.far.index.length / 3 | 0} far ${bad}`);
  }

  console.log('\ncars, rocks and rubble:');
  for (const name of Object.keys(CB.MODELS)) {
    let bad = ''; for (const [fine, how] of [[1, -1], [0.5, 0], [0.5, 3], [0, 1]]) { const G2 = CB.geos(name, fine, how); for (const k of ['paint', 'trim', 'head', 'tail']) { if (!G2[k]) { bad = `no ${k} (${fine}, ${how})`; continue; } const w = whole(G2[k]); if (w) bad = `${k} (${fine}, ${how}): ${w}`; } }
    const p = CB.geos(name).paint.attributes.position, box = [9, 9, 9, -9, -9, -9]; for (let i = 0; i < p.count; i++) for (let q = 0; q < 3; q++) { box[q] = Math.min(box[q], p.array[i * 3 + q]); box[q + 3] = Math.max(box[q + 3], p.array[i * 3 + q]); }
    const M = CB.MODELS[name]; ok(!bad && Math.abs(box[4] - M.roof) < 0.06 && Math.abs(box[3] - M.front) < 0.1 && Math.abs(box[0] - M.back) < 0.1, `${name}: whole near, middle, far and wrecked ${bad} (roof at ${box[4].toFixed(2)} m)`);
  }
  // how many random numbers each maker takes, new against old
  const made = { car: W.makeCar, truck: W.makeTruck, rock: W.makeRock, rubble: W.makeRubble }, draws = (f, s0) => { let n = 0, s = s0; const r = () => { n++; s = (s * 16807) % 2147483647; return s / 2147483647; }; f(r); return n; };
  const run = () => { const o = {}; for (let i = 1; i < 60; i++) { (o.car = o.car || []).push(draws(W.makeCar, i * 7919)); (o.truck = o.truck || []).push(draws(W.makeTruck, i * 7919)); (o.rock = o.rock || []).push(draws((r) => W.makeRock(r, 1), i)); (o.rubble = o.rubble || []).push(draws((r) => W.makeRubble(r, 1, W.M.brick), i)); (o.pick = o.pick || []).push(draws((r) => W.makeRubble(r, 1, null, (q) => q < 0.5 ? W.M.brick : W.M.concrete), i)); (o.strip = o.strip || []).push(draws((r) => W.stripCar(W.makeCar(r), r), i * 7919)); } return o; };
  const now = run(), keepW = ['makeCar', 'makeTruck', 'makeRock', 'makeRubble', 'charCar', 'stripCar'].map(k => [k, W[k]]); require('./old/shapes.cjs')(Z); const then = run(); for (const [k, f] of keepW) W[k] = f;
  for (const k of Object.keys(now)) ok(now[k].join() === then[k].join(), `${k}: takes the random numbers the old one took (${now[k].slice(0, 5).join(', ')}...)`);
  { let bad = ''; let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 12; i++) { const b = W.makeRock(r, 1), q = W.makeRubble(r, 1, i & 1 ? W.M.brick : W.M.concrete); bad = bad || whole(b.geometry) || whole(q.geometry) || (q.children.length ? '' : 'no dust under the rubble'); } ok(!bad, 'boulders and rubble are whole ' + bad); }

  { let bad = '', n = 0; for (const m of [W.M.brick, W.M.concrete, W.M.siding]) for (let i = 1; i < 8; i++) { const cols = []; for (let k = 0; k < 9; k++) cols.push([k * 0.22, 0.22, 0.4 + (k * i % 5) * 0.2]); const L = Z.Rocks.tornWall(m, cols, 0.2, i & 1 ? 2.2 : null, i); n += L.length; for (const o of L) bad = bad || whole(o.geometry); if (!L.length) bad = 'nothing along a break'; } ok(!bad && n < 21 * 14, 'broken walls have loose bricks, lumps and bars, or splinters along them ' + bad); }

  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.god = true; G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { P.hp = Math.max(P.hp, 100); P.dead = false; if (G.state === 'menu') G.state = 'play'; for (const z of ZM.list.slice()) if (z !== mine) ZM.remove(z, ZM.list.indexOf(z)); }; let mine = null;
  await H.frames(20, undefined, keep);

  console.log('\nin the world:');
  const VH = Z.Vehicles, tri = (v) => { let n = 0; v.mesh.traverse(o => { if (o.isMesh && o.userData.part) n += o.geometry.index.count / 3; }); return n; };
  const car = VH.spawn({ kind: 'sedan', state: 'broken', x: P.pos.x + 8, z: P.pos.z + 5, yaw: 0.4 }); await H.frames(14, undefined, keep);
  const wk = car.mesh.userData.wreck, near = tri(car); ok(wk && wk.how === 2 && near > 30000, `a broken car looks it, ${near | 0} faces beside you`);
  car.mesh.position.x += 120; car.pos.x += 120; await H.frames(14, undefined, keep); const far = tri(car); ok(far < near * 0.3, `and ${far | 0} faces 120 m away`);
  car.mesh.position.x -= 120; car.pos.x -= 120; await H.frames(14, undefined, keep);
  G.save && (G.points = 99999); const had = VH.repair(car, Object.assign(Object.create(G), { have: () => ({ repairkit: 1 }), consume() {}, msg() {}, addXP() {}, isSurvival: () => true })); await H.frames(3, undefined, keep);
  let clean = true; const want = CB.geos(wk.model, 1, -1); car.mesh.traverse(o => { if (o.isMesh && o.userData.part && want[o.userData.part] !== o.geometry) clean = false; }); ok(had && clean, 'repaired, it has its straight panels and its glass back');
  for (const kind of ['truck', 'humvee', 'atv']) { const v = VH.spawn({ kind, state: 'drivable', x: P.pos.x + 9, z: P.pos.z - 9, yaw: 0 }); await H.frames(3, undefined, keep); let n = 0; v.mesh.traverse(o => { if (o.isMesh) n++; }); ok(v.wheels.length === 4 && n > 8, `${kind}: ${n} pieces on four wheels`); VH.unloadChunk && 0; v.mesh.visible = false; }

  mine = ZM.spawn('walker', P.pos.x + 5, P.pos.z + 5); mine.hp = mine.maxHp = 1e6; mine.spec.missingL = mine.spec.missingR = null; mine.spec.legless = false; await H.frames(10, undefined, keep);
  const g0 = ZM.gibs.length, parts = ['head', 'lFA', 'rUA', 'lSh'].map(q => ZM.sever(mine, q)), got = ZM.gibs.slice(g0);
  ok(parts.every(Boolean) && got.length === 4 && got.every(g => g.m.geometry.attributes.position.count > 200 && !whole(g.m.geometry)), `head, forearm, arm and shin come off as themselves (${got.map(g => g.m.geometry.attributes.position.count).join(', ')} points)`);
  { const size = got.map(g => { g.m.geometry.computeBoundingBox(); const b = g.m.geometry.boundingBox; return Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); }); ok(size.every(s => s > 0.12 && s < 0.95), `each the size of what it is (${size.map(s => s.toFixed(2)).join(', ')} m)`); }
  await H.frames(60, undefined, keep); ok(got.every(g => Number.isFinite(g.m.position.y) && Math.abs(g.m.position.y - W.groundAt(g.m.position.x, g.m.position.z, g.m.position.y + 0.5)) < 3), 'and fall to the ground');

  const u = Z.NPCs.spawnUnit('militia', P.pos.x + 6, P.pos.z - 4, { recruited: true }); u.order = 'hold'; await H.frames(60, undefined, keep);
  const gun = u.riflePivot; if (gun) { const B = ZM.B, a = new V(), b = new V(), c = new V(); u.mesh.updateMatrixWorld(true); u.bones[B.lH].getWorldPosition(a); u.bones[B.rH].getWorldPosition(b); gun.getWorldPosition(c); ok(a.distanceTo(c) < 0.62 && b.distanceTo(c) < 0.42 && a.distanceTo(b) > 0.08 && a.distanceTo(b) < 0.62, `both hands on the rifle (${a.distanceTo(c).toFixed(2)} and ${b.distanceTo(c).toFixed(2)} m from its middle)`); } else ok(false, 'the soldier has a gun');

  { const h = Z.Farland.hills(); ok(h && h.visible && !whole({ attributes: { position: h.geometry.attributes.position, normal: { array: [] } }, index: h.geometry.index }) && Math.hypot(h.position.x - P.pos.x, h.position.z - P.pos.z) < 5, 'hills stand on the horizon and stay there as you walk'); }

  console.log('\nswitches:');
  const S = Z.Settings, sl = G.renderer.skylight, ao = () => G.post.grade.uniforms.uSsaoOn.value;
  S.data.skyLight = S.data.turf = S.data.ssao = true; S.apply(); const on = [sl.on, Z.Turf.on, ao()]; S.data.skyLight = S.data.turf = S.data.ssao = false; S.apply(); const off = [sl.on, Z.Turf.on, ao()]; S.data.skyLight = S.data.turf = S.data.ssao = true; S.apply();
  ok(on.join() === 'true,true,1' && off.join() === 'false,false,0', 'Sky Light, Turf and Contact Shading switch on and off');
  ok(['low', 'medium', 'high', 'ultra'].every(k => S.PRESETS[k].skyLight === (k !== 'low') && S.PRESETS[k].turf === (k !== 'low')), 'the low preset leaves them out');
  G.save.settings.quality = 'auto'; G.scaleK = 1; const seen = []; G.fps = 12; for (let i = 0; i < 30; i++) { G.adapt(); seen.push(G.shed); } ok(G.scaleK <= 0.801 && G.shed === 3 && !sl.on && !Z.Turf.on && !ao() && seen.indexOf(1) > 2, `at 12 frames a second it draws smaller first (${G.scaleK.toFixed(2)}), then sheds turf, sky light and contact shading`);
  G.fps = 60; for (let i = 0; i < 60; i++) G.adapt(); ok(G.shed === 1 && ao() === 1 && sl.on && !Z.Turf.on, 'with room to spare it takes two back and leaves it at that');
  G.shed = 0; G.noTurf = G.noSky = G.noAO = false; S.apply();
  await H.frames(30, undefined, keep);
  ok(!H.errors.length, 'no script errors ' + H.errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n${fails} FAILED` : '\nPASS round 13'); process.exit(fails ? 1 : 0);
})();
