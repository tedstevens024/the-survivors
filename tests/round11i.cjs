// Checks for round 11i (world generator 13): high-rise apartments with stairs you can walk to the roof, elevators you
// can call, ride and force open, ladders up their shafts, furnished floors that appear as you come near, zombies that
// climb after you; fire escapes from the alley to the roof, roof huts, hospital helipads. Older saves have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, HR = Z.High, ZM = Z.Zombies, V = Z.M.Vector3, CH = W.CH, P = G.P;
  ok(W.GEN >= 13 && !!HR, `the world generator is version 13 or later (${W.GEN})`);
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {}; G.hurtPlayer = () => {};
  const seed = 5; G.newWorld(seed, true, 13);
  const list = []; for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) if (HR.isTower(x, z)) list.push([x, z, HR.floorsAt(x, z)]);
  list.sort((a, b) => a[2] - b[2]);
  ok(list.length >= 6 && list[0][2] >= 10 && list[list.length - 1][2] <= 30 && list[list.length - 1][2] >= 22, `${list.length} towers downtown, ${list[0][2]} to ${list[list.length - 1][2]} floors`);
  const walk = (a, b, tag) => {
    const p = new V(a[0], W.groundAt(a[0], a[2], a[1] + 0.3), a[2]), step = 0.12; let stuck = 0;
    for (let i = 0; i < 900; i++) {
      const dx = b[0] - p.x, dz = b[2] - p.z, d = Math.hypot(dx, dz); if (d < 0.3) return Math.abs(p.y - b[1]) < 0.7 ? '' : `${tag}: arrives at the wrong height (${p.y.toFixed(1)} not ${b[1].toFixed(1)})`;
      const ox = p.x, oz = p.z; p.x += dx / d * Math.min(step, d); p.z += dz / d * Math.min(step, d); W.pushOut(p, 0.32, p.y, 1.7);
      const g = W.groundAt(p.x, p.z, p.y); if (g < p.y - 0.9) return `${tag}: falls ${(p.y - g).toFixed(1)} m`; p.y = g;
      if (W.ceilingAt(p.x, p.z, p.y) - p.y < 1.3) return `${tag}: ceiling too low (${(W.ceilingAt(p.x, p.z, p.y) - p.y).toFixed(2)})`;
      if (Math.hypot(p.x - ox, p.z - oz) < step * 0.2) { if (++stuck > 12) return `${tag}: stuck at ${(p.x - W.chunkAt(p.x, p.z).ox).toFixed(1)}, ${(p.z - W.chunkAt(p.x, p.z).oz).toFixed(1)}, y ${p.y.toFixed(1)}`; } else stuck = 0;
    }
    return `${tag}: never arrives`;
  };
  // ------------------------------------------------------------------ the towers
  console.log('\ntowers:');
  const bad = []; let ways = 0, locked = 0, t = null;
  for (const [cx, cz, n] of [list[0], list[list.length - 1]]) {
    W.stream(cx * CH, cz * CH, 99); const c = W.chunks.get(cx + ',' + cz); t = c.tower; if (!t) { ok(false, 'no tower at ' + cx + ',' + cz); continue; }
    HR.flush(t, [1, 2, 3, 4, 5, t.N - 2, t.N - 1]);
    const s = t.sys; for (const [a, b] of s.links) for (const [p, q] of [[a, b], [b, a]]) { ways++; const A = s.nodes[p], B = s.nodes[q], mx = (A[0] + B[0]) / 2, mz = (A[2] + B[2]) / 2; if (Z.Destruct.list.some(d => /Door$/.test(d.name || '') && Math.abs(d.y - A[1]) < 1 && Math.hypot(d.x - mx, d.z - mz) < 1.2)) { locked++; continue; } const m = walk(s.nodes[p], s.nodes[q], `${c.key} (${n} floors) ${p}>${q}`); if (m) bad.push(m + '  from ' + s.nodes[p].map((v, i) => (v - [c.ox, t.base, c.oz][i]).toFixed(1)).join('/')); }
    ok(t.N === n && c.buildings.some(b => b.tower), `${c.key}: ${t.N} floors, ${(t.TOP + 3).toFixed(0)} m high, a building like the others to the rest of the game`);
  }
  ok(!bad.length, `every way from the street to the roof can be walked both ways (${ways} walked, ${locked / 2} doors found locked or boarded)`); for (const m of bad.slice(0, 14)) console.log('       ' + m);
  const rooms = t.rec.rooms.length; ok(rooms >= 18, `floors are furnished as you come near (${rooms} rooms, ${Z.Destruct.list.filter(d => d.building === t.rec).length} things in them)`);
  ok(HR.farCount > 0, `towers beyond the loaded streets stand on the skyline (${HR.farCount})`);
  // ------------------------------------------------------------------ elevators
  console.log('\nelevators:');
  const key = (k, on) => H.key(k, on);
  const wipe = () => { for (const z of ZM.list.slice()) ZM.remove(z, ZM.list.indexOf(z)); };
  const alive = () => { P.hp = 100; P.dead = false; P.bleed = 0; if (G.state === 'menu') G.state = 'play'; G.GRACE = 0; };
  const stand = (lx, y, lz, yaw) => { const [x, z] = t.toW(lx, lz); P.pos.set(x, t.base + y, z); P.vel.set(0, 0, 0); P.ladder = null; P.onGround = true; if (yaw != null) P.yaw = yaw; };
  let live = null; for (const [cx, cz] of list) { W.stream(cx * CH, cz * CH, 99); const q = W.chunks.get(cx + ',' + cz).tower; if (q && q.cars.some(k => k.power) && q.cars.some(k => !k.power)) { live = q; break; } }
  ok(!!live, 'some elevators still run and some are dead'); t = live; stand(1.2, 0.06, 0); await H.frames(10, undefined, () => { alive(); wipe(); });
  const car = t.cars.find(k => k.power), dead = t.cars.find(k => !k.power);
  {
    const f = 6; stand(2.4, f * t.FH + 0.06, car.s.zc); let p = HR.nearestInteract(P); ok(p && p.kind === 'call', `a prompt to call it on floor ${f + 1} (${p && p.text})`);
    ok(car.doors[f].off !== true || car.floor === f, 'its doors are shut until it comes'); if (p) HR.interact(p, G);
    let n = 0; for (; n < 60 * 40 && !(car.floor === f && car.open > 0.9 && Math.abs(car.vy) < 0.01); n++) await H.frames(1, undefined, () => { alive(); wipe(); stand(2.4, f * t.FH + 0.06, car.s.zc); });
    ok(car.floor === f && car.open > 0.9 && car.doors[f].off, `it comes and opens (${(n / 60).toFixed(1)} s)`);
    stand(4.05, f * t.FH + 0.12, car.s.zc); P.pitch = 0.75; await H.frames(3, undefined, alive); p = HR.nearestInteract(P); ok(p && p.kind === 'ride' && p.to === t.N - 1, `looking up inside offers the top floor (${p && p.text})`);
    P.pitch = -0.74; p = HR.nearestInteract(P); ok(p && p.to === 0, `looking down offers the lobby (${p && p.text})`);
    P.pitch = 0.75; HR.interact(HR.nearestInteract(P), G); let jump = 0, ly = P.pos.y, off = 0; n = 0;
    for (; n < 60 * 60 && !(car.floor === t.N - 1 && car.open > 0.9); n++) { await H.frames(1, undefined, () => { alive(); wipe(); }); jump = Math.max(jump, Math.abs(P.pos.y - ly)); ly = P.pos.y; off = Math.max(off, Math.abs(P.pos.y - t.base - car.y - 0.06)); }
    ok(Math.abs(P.pos.y - t.base - (t.N - 1) * t.FH) < 0.3 && jump < 0.12 && off < 0.2 && car.open > 0.9, `it carries you to the penthouse (${(n / 60).toFixed(0)} s, open ${car.open.toFixed(1)}, biggest step ${jump.toFixed(3)} m, ${off.toFixed(2)} m off its floor at most)`);
  }
  // ------------------------------------------------------------------ a dead shaft: force the doors, climb the ladder
  {
    const f = 1; stand(2.4, f * t.FH + 0.06, dead.s.zc); const p = HR.nearestInteract(P); ok(p && p.kind === 'force', `a dead one's doors can be forced (${p && p.text})`); if (p) HR.interact(p, G);
    ok(dead.doors[f].off, 'they stay open'); dead.floor = 0; dead.y = 0; dead.floorCol.y = t.base + 0.06; dead.roofCol.y = t.base + 2.34;
    const l = t.c.ladders.filter(q => q.shaft)[dead.i]; const yaw = Math.atan2(l.nx, l.nz); // facing the ladder
    P.pos.set(l.x + l.nx * 0.4, t.base + f * t.FH + 0.1, l.z + l.nz * 0.4); P.vel.set(0, 0, 0); P.onGround = false; P.yaw = yaw; P.pitch = 0.2; await H.frames(4, undefined, () => { alive(); wipe(); }); ok(!!P.ladder, 'stepping into the shaft you catch the ladder');
    key('KeyW', true); let y0 = P.pos.y; await H.frames(150, undefined, () => { alive(); wipe(); }); const up = P.pos.y - y0; P.pitch = -0.9; y0 = P.pos.y; await H.frames(60, undefined, () => { alive(); wipe(); }); const dn = P.pos.y - y0; key('KeyW', false);
    ok(up > 3.5 && dn < -1.2, `up it goes (${up.toFixed(1)} m in 2.5 s), and down looking down (${dn.toFixed(1)} m)`);
  }
  // ------------------------------------------------------------------ the dead climb after you
  {
    const n = t.sys, top = n.nodes.filter(q => Math.abs(q[1] - (t.base + 3 * t.FH + 0.06)) < 0.1), hold = top[2]; wipe();
    HR.flush(t, [1, 2, 3, 4]); const door = n.nodes[n.ent[0]]; P.pos.set(...hold); await H.frames(8, undefined, () => { alive(); P.pos.set(...hold); });
    wipe(); const z = ZM.spawn('runner', door[0], door[2]); z.hp = z.maxHp = 1e6; z.spec.limp = 0; let near = 99, i = 0;
    for (; i < 60 * 45 && near > 2.3; i++) { await H.frames(1, undefined, () => { alive(); P.pos.set(...hold); P.vel.set(0, 0, 0); for (const q of ZM.list.slice()) if (q !== z) ZM.remove(q, ZM.list.indexOf(q)); z.state = 'chase'; z.memoryT = 20; }); near = Math.min(near, Math.hypot(z.pos.x - hold[0], z.pos.y - hold[1], z.pos.z - hold[2])); }
    ok(near <= 2.3, `a runner climbs from the street to the fourth floor after you (${(i / 60).toFixed(0)} s, came within ${near.toFixed(1)} m, y ${(z.pos.y - t.base).toFixed(1)}, ${t.toL(z.pos.x, z.pos.z).map(v => v.toFixed(1))})`);
  }
  // ------------------------------------------------------------------ fire escapes, roof huts, helipads
  console.log('\nfire escapes and roofs:');
  let esc = 0, roofs = 0, pads = 0; const b2 = []; const seen = new Set();
  const look = () => { for (const c of W.chunks.values()) if (!seen.has(c.key)) { seen.add(c.key); for (const b of c.buildings) {
    if (b.tower) continue;
    if (b.roof) { roofs++; if (b.roof.pad) pads++; const st = b.stairs.filter(s => !s.escape).pop(), top = [st.top[0], b.roof.y, st.top[1]], m = walk([st.bottom[0], st.y0 + 0.06, st.bottom[1]], top, `${c.key} ${b.use} stairs to the roof`); if (m) b2.push(m);
      const e = [b.roof.door[0], b.roof.y, b.roof.door[1]]; const [tx, tz] = b.toL(...st.top), [dx, dz] = b.toL(...b.roof.door), mid = b.toW(tx, dz); const m2 = walk(top, [mid[0], b.roof.y, mid[1]], `${c.key} ${b.use} hut landing`) || walk([mid[0], b.roof.y, mid[1]], e, `${c.key} ${b.use} out of the hut`); if (m2) b2.push(m2); void dx; }
    if (b.escape) { esc++; const D = b.escape.doors; D.forEach((d, i) => { const m = walk([d.x, d.y, d.z], [d.out[0], d.y, d.out[1]], `${c.key} ${b.use} floor ${i + 1} door`); if (m) b2.push(m); });
      for (const s of b.stairs.filter(q => q.escape)) { const [ax, az] = [s.bottom[0], s.bottom[1]], k = s.floor, a = D[k - 1].out, z = D[k].out, m = walk([a[0], D[k - 1].y, a[1]], [z[0], D[k].y, z[1]], `${c.key} ${b.use} flight ${k}`); void ax; void az; if (m) { // round the corner into its lane
            const [l0x] = b.toL(...a), [l1x] = b.toL(...z), lz = b.hd + (k & 1 ? 1.12 : 0.4), A = b.toW(l0x, lz), B = b.toW(l1x, lz); const m3 = walk([A[0], D[k - 1].y, A[1]], [B[0], D[k].y, B[1]], `${c.key} ${b.use} flight ${k}`); if (m3) b2.push(m3); } }
      const lads = c.ladders.filter(l => l.ex != null && l.x > b.x0 - 2 && l.x < b.x1 + 2 && l.z > b.z0 - 2 && l.z < b.z1 + 2); if (lads.length < 2) b2.push(`${c.key} ${b.use}: ${lads.length} ladders`);
      for (const l of lads) { const g = W.groundAt(l.ex, l.ez, l.ey + 0.2); if (Math.abs(g - l.ey) > 0.3) b2.push(`${c.key} ${b.use}: ladder top steps onto ${g.toFixed(1)}, not ${l.ey.toFixed(1)}`); const q = new V(l.x + l.nx * 0.38, l.y0 + 0.1, l.z + l.nz * 0.38), q0 = q.clone(); W.pushOut(q, 0.3, q.y, 1.7); if (q.distanceTo(q0) > 0.35) b2.push(`${c.key} ${b.use}: something stands in front of a ladder`); }
    }
  } } };
  const big = []; for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) if (W.chunkInfo(x, z).zone === 'bigcity') big.push([x, z]);
  for (let k = 0; k < big.length; k += Math.ceil(big.length / 7)) { W.stream(big[k][0] * CH, big[k][1] * CH, 99); look(); }
  ok(esc >= 3 && roofs >= 8, `${esc} fire escapes, ${roofs} roofs with a way up, ${pads} helipads`);
  ok(!b2.length, 'every flight, door and landing can be walked, every ladder comes out on a floor'); for (const m of b2.slice(0, 14)) console.log('       ' + m);
  // a player climbs one from the alley with the keys alone
  {
    let L = null; for (const c of W.chunks.values()) for (const l of c.ladders || []) if (l.ex != null && !L && l.y0 < W.heightAt(l.x, l.z) + 0.6) L = l;
    if (L) { P.pos.set(L.x + L.nx * 1.3, W.groundAt(L.x + L.nx * 1.3, L.z + L.nz * 1.3), L.z + L.nz * 1.3); P.vel.set(0, 0, 0); P.ladder = null; P.yaw = Math.atan2(L.nx, L.nz); P.pitch = 0.3; P.crouchWant = false; key('KeyW', true); let i = 0; for (; i < 60 * 8 && !(P.onGround && P.pos.y > L.ey - 0.3); i++) await H.frames(1, undefined, () => { alive(); wipe(); }); key('KeyW', false);
      ok(P.pos.y > L.ey - 0.3 && P.onGround, `walking into the ladder in the alley takes you up onto the first landing (${(i / 60).toFixed(1)} s, ${(P.pos.y - L.y0).toFixed(1)} m up)`); } else ok(false, 'no ladder from an alley');
  }
  G.newWorld(seed, true, 12); W.stream(list[0][0] * CH, list[0][1] * CH, 99); ok(!HR.count && [...W.chunks.values()].every(c => !c.tower && !c.ladders), 'older saves have none of it');
  ok(!H.errors.length, H.errors.length ? H.errors.slice(0, 4).join('\n') : 'no errors');
  console.log(fails ? `\nFAIL (${fails})` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
