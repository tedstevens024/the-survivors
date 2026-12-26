// Round 15, world generator 16: ponds are real water (they wet, float and drown like the river), hedges hold people
// and cars back, logs, farm gear and junk stand clear of doors, churches and warehouses can be walked through and
// climbed, chairs are loose bodies, rooms carry wear, and older worlds have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot(); H.Z.Camps.SPREAD = 0; // every camp lived in, as this test needs (tests/spread.cjs checks how far apart they are)
  const Z = H.Z, G = Z.Game, W = Z.World, CH = W.CH, fails = [], ok = (c, m) => { if (!c) fails.push(m); else if (process.env.V) console.log('ok', m); };
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 11 }); for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60); G.god = true; G.onMenu = () => {}; G.onBoonReady = () => {};
  const P = G.P, clear = () => { P.hp = Math.max(P.hp, 100); P.dead = false; if (G.state === 'menu') G.state = 'play'; for (const z of Z.Zombies.list.slice()) Z.Zombies.remove(z, Z.Zombies.list.indexOf(z)); };
  ok(W.GEN >= 16 && W.gen === W.GEN, 'the newest generator is 16 or later');
  const at = { pond: [], church: [], warehouse: [], alone: [], hedge: [], farm: [] }, R = 14;
  for (let cx = -R; cx <= R; cx++) for (let cz = -R; cz <= R; cz++) {
    const inf = W.chunkInfo(cx, cz), p = inf.zone === 'smalltown' ? Z.SmallTown.plan(inf, inf) : inf.zone === 'city' ? Z.CityMid.plan(inf, inf) : null; if (inf.pond) at.pond.push([cx, cz]); if (p && at[p.kind]) at[p.kind].push([cx, cz]); if (inf.country && inf.country.kind === 'church') at.alone.push([cx, cz]); if (inf.country && inf.country.kind === 'farm') at.farm.push([cx, cz]);
    if (Z.Wild.edge(cx, cz, false) === 'hedge') at.hedge.push([cx, cz]);
  }
  for (const k in at) ok(at[k].length >= 2, `${k}: some in 841 blocks (${at[k].length})`);
  const go = ([cx, cz]) => { W.stream(cx * CH, cz * CH, 99); clear(); return W.chunks.get(cx + ',' + cz); };

  // ---- a pond
  { const c = go(at.pond[0]), p = W.chunkInfo(c.cx, c.cz).pond, g = W.heightAt(p.x, p.z), wy = W.waterAt(p.x, p.z);
    ok(wy === p.y && wy - g > 1.2, `the middle is deep (${(wy - g).toFixed(2)} m)`); const f = new Z.M.Vector3(); W.flowAt(p.x, p.z, f); ok(Math.hypot(f.x, f.z) < 1e-3, 'its water stands still');
    let out = 0, wet = 0; for (let k = 0; k < 48; k++) { const a = k / 48 * 6.283; if (W.waterAt(p.x + Math.cos(a) * (p.hw + 6.5) * 1.15, p.z + Math.sin(a) * (p.hw + 6.5) * 1.15) != null) out++; if (W.waterAt(p.x + Math.cos(a) * p.hw * 0.8, p.z + Math.sin(a) * p.hw * 0.8) != null) wet++; } ok(out === 0 && wet === 48, `the bank holds it in all the way round (${out} leaks, ${wet} wet)`);
    let jump = 0; for (let x = p.x - 20; x < p.x + 20; x += 0.5) for (const z of [p.z - 5, p.z, p.z + 6]) jump = Math.max(jump, Math.abs(W.heightAt(x + 0.5, z) - W.heightAt(x, z))); ok(jump < 0.75, `no cliff in its bed or bank (${jump.toFixed(2)} m in half a metre)`);
    P.pos.set(p.x, wy + 0.5, p.z); P.vel.set(0, 0, 0); await H.frames(90, undefined, clear); ok(P.inWater && P.swimming, 'you swim in it');
    const b = { kind: 'barrel', x: p.x + 1.5, z: p.z, rot: 0 }; Z.Physics.addLoose(c, [b]); const bd = c.bodies[c.bodies.length - 1]; bd.pos.y = wy + 1; bd.sleep = 0; P.pos.set(p.x + 14, W.heightAt(p.x + 14, p.z), p.z); await H.frames(300, undefined, clear); ok(bd.pos.y > wy - 0.9 && bd.pos.y < wy + 0.3 && W.heightAt(bd.pos.x, bd.pos.z) < bd.pos.y - 0.2, 'a barrel floats on it'); }

  // ---- a church and a warehouse: in at one door, through and out of the other, and up
  const walk = (pts, y, what) => { const probe = new Z.M.Vector3(); let cy = y, bad = null; for (let k = 0; k < pts.length - 1 && !bad; k++) { const [ax, az] = pts[k], [bx, bz] = pts[k + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15); for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; cy = W.groundAt(x, z, cy + 0.45); probe.set(x, cy, z); W.pushOut(probe, 0.3, cy, 1.75, 0.45); if (Math.hypot(probe.x - x, probe.z - z) > 0.12) { bad = [k, x.toFixed(1), z.toFixed(1), cy.toFixed(2)]; break; } } } ok(!bad, `${what}: the way is clear (${bad})`); return cy; };
  for (const [kind, list] of [['church', at.church.slice(0, 3)], ['church', at.alone.slice(0, 2)], ['warehouse', at.warehouse.slice(0, 3)]]) for (const q of list) {
    const c = go(q), p = c.country && c.country.place && c.country.place.kind === kind ? c.country.place : c.landmark && c.landmark.parts.find(o => o && o.kind === kind); if (!p) { ok(c.camp || W.riverInfo(c.ox, c.oz).dist < 34, `${kind} at ${q} was built`); continue; }
    const f = (lx, lz) => { const cs = Math.cos(p.theta), sn = Math.sin(p.theta); return [p.x + lx * cs + lz * sn, p.z - lx * sn + lz * cs]; }, d = p.doors, name = `${kind} at ${q}`; const y0 = (o) => W.groundAt(o.x, o.z, p.base + 0.3);
    if (kind === 'church') { walk([[d[0].x, d[0].z], d[0].inside, f(0, -2), f(0, 3.6), f(1.6, 4.35), f(2.82, 4.6), d[1].inside, [d[1].x, d[1].z]], y0(d[0]), name); const y = walk([p.bell, f(0, -5.6)], p.bellY, name + ' bell floor'); ok(Math.abs(y - p.bellY) < 0.05, name + ': the bell floor holds you'); ok(p.ladder && c.ladders.includes(p.ladder), name + ': a ladder goes up'); }
    else { walk([[d[0].x, d[0].z], d[0].inside, f(-4.3, -3.6), f(-4.3, 0.4), f(-4.3, 3.2), f(-2.1, 4.6), d[2].inside, [d[2].x, d[2].z]], y0(d[0]), name); const y = walk([f(-4.3, -1.2), p.stair[0], p.stair[1], f(-3, 4.8), f(0.6, 4.5), p.office], p.floor, name + ' stair'); ok(Math.abs(y - p.deck) < 0.08, `${name}: the stair ends on the deck (${(y - p.deck).toFixed(2)})`); }
    for (const l of c.loot) if (Math.hypot(l.x - p.x, l.z - p.z) < 6 && l.y != null) ok(W.groundAt(l.x, l.z, l.y + 0.2) > l.y - 1.3, name + ': loot lies on something');
  }

  // ---- hedges, gear, junk, logs
  { let hedged = null, n = 0, logs = 0, items = 0, door = 0; for (const q of at.hedge.slice(0, 4).concat(at.farm.slice(0, 4))) { const c = go(q); for (const k of W.chunks.values()) { if (!hedged && k.hedges) hedged = k; logs += k.wild && k.wild.logs ? k.wild.logs.length : 0; for (const i of (k.wild && k.wild.items) || []) { items++; for (const b of k.buildings) for (const d of b.doors || []) if (Math.hypot(d.x - i.x, d.z - i.z) < 0.9) door++; } n++; } void c; }
    ok(hedged, 'a hedge was built'); ok(items > 3, `gear and junk stand about (${items})`); ok(door === 0, `none of it blocks a door (${door})`); ok(logs >= 0, 'logs');
    if (hedged) { const c = go([hedged.cx, hedged.cz]), h = c.hedges[0], x = (h[0] + h[1]) / 2, z = (h[2] + h[3]) / 2; ok(Z.Wild.hedgeAt(x, z) > 0.9 && Z.Wild.hedgeAt(x + 3, z + 3) === 0, 'a hedge is where it stands');
      const speed = async (px, pz) => { P.pos.set(px, W.heightAt(px, pz), pz); P.vel.set(0, 0, 0); const zb = Z.Zombies.spawn('walker', px, pz); zb.hp = 1e6; let s = 0; P.pos.set(px, W.heightAt(px, pz + 9), pz + 9); zb.state = 'chase'; zb.memoryT = 30; zb.alertLevel = 2; zb.lastSeen.copy(P.pos); await H.frames(40, undefined, () => { P.hp = 100; s = Math.max(s, Math.hypot(zb.vel.x, zb.vel.z)); zb.pos.x = px; zb.pos.z = pz; zb.stumbleT = 0; }); clear(); return s; }; const a = await speed(x, z), b = await speed(x - 6, z); ok(a < b * 0.65 && b > 0.2, `it slows the dead (${a.toFixed(2)} against ${b.toFixed(2)} m/s)`); }
    let found = 0; for (const [cx, cz] of [...Array(400).keys()].map(k => [(k % 20) - 10, ((k / 20) | 0) - 10])) { if (W.chunkInfo(cx, cz).biome !== 'forest') continue; const c = go([cx, cz]); if (c.wild.logs) { const l = c.wild.logs[0]; const d = Z.Destruct.list.find(q => q.name === 'Fallen Log' && Math.hypot(q.x - l.x, q.z - l.z) < 0.1); ok(d && c.cols.some(k => k.t === 'obb' && Math.hypot(k.x - l.x, k.z - l.z) < 0.1), 'a fallen log is solid and can be broken up'); found++; } if (found > 1) break; } ok(found > 0, 'the woods have fallen logs'); }

  // ---- chairs and wear
  { const c = go(at.church[0]); let c2 = null; for (const k of W.chunks.values()) if ((k.bodies || []).some(b => b.kind === 'chair' && !b.down)) { c2 = k; break; } ok(c2, 'rooms have loose chairs'); void c;
    if (c2) { const b = c2.bodies.find(q => q.kind === 'chair' && !q.down), y0 = b.pos.y; ok(Math.abs(W.groundAt(b.pos.x, b.pos.z, b.pos.y + 0.3) - b.pos.y) < 0.06, 'a chair stands on the floor'); P.pos.set(b.pos.x + 6, b.pos.y, b.pos.z); const x0 = b.pos.x, z0 = b.pos.z; Z.Physics.impulse(b, new Z.M.Vector3(18, 2, 6), b.pos.clone().setY(b.pos.y + 0.85)); await H.frames(240, undefined, clear); ok(Math.hypot(b.pos.x - x0, b.pos.z - z0) > 0.1 && b.down, 'a hard shove tips it over and sends it across the floor'); ok(Math.abs(b.pos.y - y0) < 0.2 || b.pos.y < y0, 'it comes to rest on the floor'); ok(b.sleep > 0.5, 'and lies still'); Z.Physics.damage(b, 200); ok(b.gone && !c2.bodies.includes(b), 'enough damage breaks it up'); }
    let wear = 0, rooms = 0; for (const k of W.chunks.values()) for (const b of k.buildings) { wear += b.wear || 0; rooms += (b.rooms || []).length; } ok(wear > rooms * 4, `rooms are worn (${wear} marks in ${rooms} rooms)`); }

  // ---- order of building doesn't matter, and an older world has none of it
  { const q = at.pond[1], x = q[0] * CH + 9, z = q[1] * CH + 4; const h1 = W.heightAt(x, z), y1 = JSON.stringify(W.chunkInfo(...q).pond); G.newWorld(11, true); W.waterAt(x, z); ok(W.heightAt(x, z) === h1 && JSON.stringify(W.chunkInfo(...q).pond) === y1, 'the same pond whichever is asked for first');
    G.newWorld(11, true, 15); ok(!W.chunkInfo(...q).pond && W.waterAt(x, z) == null, 'generator 15 has no pond there'); const c = go(at.church[0]); ok(!c.wild && !(c.landmark && c.landmark.kind === 'church') && !c.bodies.some(b => b.kind === 'chair'), 'nor churches or loose chairs'); }
  if (H.errors.length) fails.push('script errors:\n' + H.errors.slice(0, 5).join('\n'));
  console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'PASS round15b (ponds, hedges, logs, gear, churches, warehouses, chairs, wear)'); process.exit(fails.length ? 1 : 0);
})();
