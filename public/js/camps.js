// The Survivors: faction camps (round 10b, phase 4; world generator 4).
// Some town and city blocks are held by a faction: raiders, survivors or the HELIOS militia. Each camp has its own head
// count (each faction a different range), and its size follows it: a few people hold one lot (a ruined building with a
// barricaded yard), more take two lots, the biggest hold the whole block. The yard is walled with what each side would
// use (raiders: wrecked and burnt cars, scrap sheets and spikes; survivors: plank fences and sandbags, garden beds and
// water tanks; militia: chain-link, concrete barriers, containers and floodlights), with a gate toward the street,
// tents or containers to sleep in, a cook fire, and a watchtower once there are six or more of them. The people are
// spawned by npcs.js from c.camp and c.campSpots. Everything here draws from the camp's own random stream.
(() => {
  const Z = window.Z;
  const CP = (Z.Camps = {});
  const W = () => Z.World;
  // what each faction's camps hold: head count range, and the lots a camp of that size takes
  CP.FACTIONS = {
    raiders: { heads: [5, 12] },
    survivors: { heads: [3, 9] },
    militia: { heads: [7, 14] },
  };
  CP.lotsFor = (heads) => (heads <= 5 ? 1 : heads <= 10 ? 2 : 4);

  // which town blocks hold a camp (world generator 4 and later); called from chunkInfo with the block's own hash
  CP.pick = (cx, cz, hv) => {
    if (Math.hypot(cx, cz) < 2.5 || hv % 10 !== 0) return null;
    const fac = ['raiders', 'survivors', 'militia'][(hv >>> 3) % 3], [lo, hi] = CP.FACTIONS[fac].heads;
    return { faction: fac, heads: lo + ((hv >>> 7) % (hi - lo + 1)), n: hv >>> 0 };
  };

  // Which camps still have people (the owner, 2026-12-26: people were "way to close and constantly around you"). The
  // buildings stand where they always did, so old worlds keep their layout, but only one camp in a wide stretch of
  // land is lived in: the one with the lowest number of all within SPREAD blocks (a block is 40 m), and none near the
  // landing zone. The others were given up: cold fires, dark lamps, whatever was left behind.
  CP.SPREAD = 8; CP.CLEAR = 5;
  const known = new Map(); CP.forget = () => known.clear(); // each world has its own
  CP.lived = (cx, cz) => {
    if (Z.NPCs && Z.NPCs.none && Z.NPCs.none()) return false; // Arcade: nobody
    if (!CP.SPREAD) return true;
    const Wd = Z.World, k = cx + ',' + cz;
    let v = known.get(k); if (v !== undefined) return v;
    const mine = Wd.chunkInfo(cx, cz).camp; v = !!mine && Math.hypot(cx, cz) >= CP.CLEAR; const S = CP.SPREAD;
    for (let x = cx - S; v && x <= cx + S; x++) for (let z = cz - S; v && z <= cz + S; z++) {
      if ((x === cx && z === cz) || Math.hypot(x - cx, z - cz) > S || Math.hypot(x, z) < CP.CLEAR) continue;
      const o = Wd.chunkInfo(x, z).camp; if (o && (o.n < mine.n || (o.n === mine.n && (x < cx || (x === cx && z < cz))))) v = false;
    }
    known.set(k, v); return v;
  };
  // the nearest camp with people, within r blocks
  CP.near = (cx, cz, r) => { for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) if (Z.World.chunkInfo(x, z).camp && CP.lived(x, z)) return true; return false; };

  let mats = null;
  const MT = () => {
    if (mats) return mats;
    const lc = Z.lc, std = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: lc(c), roughness: r, metalness: m });
    mats = {
      tentA: std(0x5b6340, 0.95), tentB: std(0x6e5a3e, 0.95), tentC: std(0x3f4a52, 0.95),
      container: [std(0x6b3b2a, 0.7, 0.3), std(0x2f4f5e, 0.7, 0.3), std(0x5a5e3a, 0.7, 0.3)],
      spray: [std(0xb23a2a, 0.9), std(0xd8c04a, 0.9), std(0x3a8ac0, 0.9), std(0xe6e3dc, 0.9)],
      tank: std(0x3a3d40, 0.5, 0.4), green: std(0x3f5a2a, 0.95), mesh: std(0x8a8d90, 0.6, 0.6),
    };
    return mats;
  };

  // c: chunk; lot: {x0, x1, z0, z1, fx, fz} world bounds and the outward normal of its street edge; b: the building
  // record in it (or null); camp: {faction, heads}; sr: the camp's random stream
  CP.yard = function* (c, lot, b, camp, sr) {
    const Wd = W(), M = Wd.M, mt = MT(), fac = camp.faction;
    const spots = c.campSpots || (c.campSpots = []);
    const places = c.campPlaces || (c.campPlaces = []); // where they sit, cook, work and sleep (people.js)
    const taken = [];
    if (b) taken.push([b.x0 - 0.6, b.x1 + 0.6, b.z0 - 0.6, b.z1 + 0.6]);
    const hit = (x0, x1, z0, z1) => taken.some(t => x0 < t[1] && x1 > t[0] && z0 < t[3] && z1 > t[2]);
    const g0 = (x, z) => Wd.heightAt(x, z);
    const stat = (obj, x, z, yOff = 0) => { obj.position.set(x - c.ox, g0(x, z) + yOff, z - c.oz); obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); c.statics.add(obj); return obj; };
    const obb = (x, z, w, d, yaw, h, mat) => { const y = g0(x, z); return c.addCol(Wd.makeOBB(x, z, w, d, yaw, y - 0.3, y + h, mat)); };

    // ---------------------------------------------------------------- the wall around the yard, with a gate
    const inset = 0.5, X0 = lot.x0 + inset, X1 = lot.x1 - inset, Z0 = lot.z0 + inset, Z1 = lot.z1 - inset;
    const edges = [
      { a: [X0, Z0], b: [X1, Z0], n: [0, -1] }, { a: [X1, Z0], b: [X1, Z1], n: [1, 0] },
      { a: [X1, Z1], b: [X0, Z1], n: [0, 1] }, { a: [X0, Z1], b: [X0, Z0], n: [-1, 0] },
    ];
    let gate = null;
    for (const e of edges) {
      const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), ux = (e.b[0] - e.a[0]) / len, uz = (e.b[1] - e.a[1]) / len;
      const yaw = Math.atan2(uz, ux) * -1; // pieces run along the edge
      const front = e.n[0] === lot.fx && e.n[1] === lot.fz;
      const gateAt = front ? len / 2 : -99;
      if (front) { gate = { x: e.a[0] + ux * gateAt, z: e.a[1] + uz * gateAt, nx: e.n[0], nz: e.n[1] }; if (b) b.campGate = gate; (c.campGates || (c.campGates = [])).push(gate); }
      for (let t = 0; t < len - 0.4;) {
        const pl = fac === 'raiders' ? (sr() < 0.45 ? 4.3 : 2.2) : fac === 'militia' ? 2.0 : 1.9;
        const mid = t + pl / 2;
        if (Math.abs(mid - gateAt) < 1.6 + pl / 2) { t = Math.max(t + 0.25, gateAt + 1.6); continue; } // the gate (always moves on)
        const x = e.a[0] + ux * mid, z = e.a[1] + uz * mid;
        if (hit(x - 0.3, x + 0.3, z - 0.3, z + 0.3)) { t += pl; continue; } // the building is the wall here
        wallPiece(x, z, yaw, pl, sr);
        t += pl;
        if ((t | 0) % 3 === 0) yield;
      }
    }
    function wallPiece(x, z, yaw, pl, rr) {
      if (fac === 'raiders' && pl > 3) {
        // a wreck on its side or burnt out, pushed into the line
        const car = Wd.makeCar(rr); car.rotation.y = yaw; if (rr() < 0.5) Wd.charCar(car);
        stat(car, x, z); obb(x, z, 4.2, 1.9, yaw, 1.5, 'metal');
      } else if (fac === 'raiders') {
        // scrap sheets on posts, with spikes along the top
        const g = new Z.S.Group();
        for (let i = 0; i < 3; i++) { const s = new Z.S.Mesh(Wd.boxGeo(pl / 3 + 0.12, 1.9 + rr() * 0.5, 0.05, 1), rr() < 0.5 ? M.iron : M.roof); s.position.set(-pl / 3 + i * pl / 3, 1.0, (rr() - 0.5) * 0.08); s.rotation.z = (rr() - 0.5) * 0.08; g.add(s); }
        for (let i = 0; i < 5; i++) { const sp = new Z.S.Mesh(Z.Geo.cylinder(0.0, 0.035, 0.45, 5), M.iron); sp.position.set(-pl / 2 + 0.2 + i * (pl - 0.4) / 4, 2.2, 0); sp.rotation.z = (rr() - 0.5) * 0.5; g.add(sp); }
        if (rr() < 0.4) { const sp = new Z.S.Mesh(Wd.boxGeo(pl * 0.6, 0.5, 0.02, 1), mt.spray[(rr() * mt.spray.length) | 0]); sp.position.set((rr() - 0.5) * 0.5, 1.1 + rr() * 0.4, -0.04); sp.rotation.z = (rr() - 0.5) * 0.6; g.add(sp); }
        g.rotation.y = yaw; stat(g, x, z); obb(x, z, pl, 0.3, yaw, 2.2, 'metal');
      } else if (fac === 'survivors') {
        // plank fence, sandbags at its foot
        const g = new Z.S.Group();
        for (let i = 0; i < 6; i++) { const p = new Z.S.Mesh(Wd.boxGeo(0.28, 1.6 + rr() * 0.35, 0.05, 1), M.wood); p.position.set(-pl / 2 + 0.16 + i * (pl - 0.32) / 5, 0.85, 0); p.rotation.z = (rr() - 0.5) * 0.06; g.add(p); }
        for (const h of [0.5, 1.35]) { const rail = new Z.S.Mesh(Wd.boxGeo(pl, 0.1, 0.06, 1), M.wood); rail.position.set(0, h, -0.06); g.add(rail); }
        g.rotation.y = yaw; stat(g, x, z); obb(x, z, pl, 0.3, yaw, 1.8, 'wood');
      } else {
        // chain-link on steel posts, a concrete barrier in front every so often
        const g = new Z.S.Group();
        for (const s of [-1, 1]) { const p = new Z.S.Mesh(Z.Geo.cylinder(0.04, 0.04, 2.6, 6), M.iron); p.position.set(s * pl / 2, 1.3, 0); g.add(p); }
        const net = new Z.S.Mesh(Wd.boxGeo(pl, 2.3, 0.02, 1), mt.mesh); net.position.set(0, 1.25, 0); g.add(net);
        const wire = new Z.S.Mesh(Z.Geo.cylinder(0.12, 0.12, pl, 8), M.iron); wire.rotation.z = Math.PI / 2; wire.position.set(0, 2.62, 0); g.add(wire); // razor wire coil
        g.rotation.y = yaw; stat(g, x, z); obb(x, z, pl, 0.25, yaw, 2.7, 'metal');
      }
    }

    // ---------------------------------------------------------------- the yard (the world's own clutter keeps out of it)
    c.avoid.push([(X0 + X1) / 2, (Z0 + Z1) / 2, Math.hypot(X1 - X0, Z1 - Z0) / 2]);
    const free = (x, z, rad) => x - rad > X0 + 0.4 && x + rad < X1 - 0.4 && z - rad > Z0 + 0.4 && z + rad < Z1 - 0.4 && !hit(x - rad, x + rad, z - rad, z + rad) &&
      !(gate && Math.hypot(x - gate.x, z - gate.z) < rad + 2.2);
    const claim = (x, z, rad) => taken.push([x - rad, x + rad, z - rad, z + rad]);
    const place = (rad, tries = 30) => { for (let i = 0; i < tries; i++) { const x = X0 + rad + sr() * (X1 - X0 - 2 * rad), z = Z0 + rad + sr() * (Z1 - Z0 - 2 * rad); if (free(x, z, rad)) { claim(x, z, rad); return [x, z]; } } return null; };
    // keep a lane from the gate to the building's door clear
    if (gate && b && b.doors && b.doors[0]) {
      const d = b.doors[0];
      for (let k = 0; k <= 8; k++) { const x = gate.x + (d.x - gate.x) * k / 8, z = gate.z + (d.z - gate.z) * k / 8; claim(x, z, 1.1); }
    }
    const nPeople = camp.heads;
    // the cook fire: a ring of stones round embers, a pot, and seats
    { const p = place(1.6, 60) || place(1.1, 60); if (p) {
      const g = new Z.S.Group();
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, st = new Z.S.Mesh(Z.Geo.sphere(0.14, 6, 5), M.rock); st.position.set(Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55); g.add(st); }
      const coal = new Z.S.Mesh(Z.Geo.circle(0.42, 14), M.ember); coal.rotation.x = -Math.PI / 2; coal.position.y = 0.05; g.add(coal);
      for (const s of [-1, 1]) { const st = new Z.S.Mesh(Wd.boxGeo(1.4, 0.08, 0.32, 1), M.wood); st.position.set(0, 0.42, s * 1.3); g.add(st); const l1 = new Z.S.Mesh(Wd.boxGeo(0.08, 0.42, 0.3, 1), M.wood); l1.position.set(-0.6, 0.21, s * 1.3); g.add(l1); const l2 = l1.clone(); l2.position.x = 0.6; g.add(l2); }
      stat(g, p[0], p[1]);
      const y = g0(p[0], p[1]);
      c.emitters.push({ x: p[0], y: y + 0.6, z: p[1], color: new Z.M.Color(0xff8a3a), i: 2.4, d: 11, flick: 0.35, always: true });
      c.campFire = { x: p[0], z: p[1] };
      for (const s of [-1, 1]) spots.push({ x: p[0], z: p[1] + s * 1.3, yaw: s > 0 ? Math.PI : 0 });
      for (const s of [-1, 1]) for (const q of [-0.38, 0.38]) places.push({ k: 'seat', x: p[0] + q, z: p[1] + s * 1.3, y, h: 0.46, yaw: s > 0 ? Math.PI : 0, ax: p[0] + q, az: p[1] + s * 1.75 });
      places.push({ k: 'fire', x: p[0] + 1.0, z: p[1], y, yaw: -Math.PI / 2 });
    } }
    // sleeping: tents for raiders and survivors, containers for the militia
    const nBeds = fac === 'militia' ? Math.ceil(nPeople / 6) : Math.ceil(nPeople / 4);
    for (let i = 0; i < nBeds; i++) {
      if (fac === 'militia') {
        const p = place(2.4); if (!p) continue;
        const yaw = sr() < 0.5 ? 0 : Math.PI / 2, g = new Z.S.Group(), box = new Z.S.Mesh(Wd.boxGeo(5.8, 2.5, 2.4, 0.6), mt.container[(sr() * 3) | 0]); box.position.y = 1.25; g.add(box);
        for (let k = -4; k <= 4; k++) { const rib = new Z.S.Mesh(Wd.boxGeo(0.06, 2.4, 2.45, 1), box.material); rib.position.set(k * 0.68, 1.25, 0); g.add(rib); }
        g.rotation.y = yaw; stat(g, p[0], p[1]); obb(p[0], p[1], 5.8, 2.4, yaw, 2.5, 'metal');
        spots.push({ x: p[0] + (yaw ? 1.8 : 0), z: p[1] + (yaw ? 0 : 1.8), yaw });
      } else {
        const p = place(1.5); if (!p) continue;
        const yaw = sr() * 6.28, g = new Z.S.Group(), mat = [mt.tentA, mt.tentB, mt.tentC][(sr() * 3) | 0];
        for (const s of [-1, 1]) { const side = new Z.S.Mesh(Wd.boxGeo(2.2, 0.03, 1.35, 1), mat); side.position.set(0, 0.55, s * 0.5); side.rotation.x = s * 0.85; g.add(side); }
        const pole = new Z.S.Mesh(Wd.boxGeo(2.3, 0.04, 0.04, 1), M.wood); pole.position.y = 1.05; g.add(pole);
        g.rotation.y = yaw; stat(g, p[0], p[1]); obb(p[0], p[1], 2.2, 1.9, yaw, 1.1, 'wood');
        spots.push({ x: p[0] + Math.cos(yaw) * 1.6, z: p[1] - Math.sin(yaw) * 1.6, yaw });
        places.push({ k: 'bed', x: p[0], z: p[1], y: g0(p[0], p[1]), h: 0.06, yaw: yaw + Math.PI / 2, ax: p[0] + Math.cos(yaw) * 1.6, az: p[1] - Math.sin(yaw) * 1.6 });
      }
      yield;
    }
    // a watchtower in a corner once there are six or more
    if (nPeople >= 6) {
      const cx = lot.fx ? (lot.fx > 0 ? X1 - 1.3 : X0 + 1.3) : (sr() < 0.5 ? X0 + 1.3 : X1 - 1.3);
      const cz = lot.fz ? (lot.fz > 0 ? Z1 - 1.3 : Z0 + 1.3) : (sr() < 0.5 ? Z0 + 1.3 : Z1 - 1.3);
      if (!hit(cx - 1.1, cx + 1.1, cz - 1.1, cz + 1.1)) {
        claim(cx, cz, 1.1);
        const g = new Z.S.Group(), H = 3.6;
        for (const [a, bb] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const post = new Z.S.Mesh(Wd.boxGeo(0.16, H + 1.2, 0.16, 1), M.wood); post.position.set(a * 0.9, (H + 1.2) / 2, bb * 0.9); g.add(post); }
        const deck = new Z.S.Mesh(Wd.boxGeo(2.1, 0.12, 2.1, 1), M.wood); deck.position.y = H; g.add(deck);
        for (let k = 0; k < 4; k++) { const rail = new Z.S.Mesh(Wd.boxGeo(2.0, 0.9, 0.05, 1), fac === 'militia' ? M.iron : M.wood); rail.position.set(k === 1 ? 1.0 : k === 3 ? -1.0 : 0, H + 0.5, k === 0 ? 1.0 : k === 2 ? -1.0 : 0); rail.rotation.y = k % 2 ? Math.PI / 2 : 0; g.add(rail); }
        const roof = new Z.S.Mesh(Wd.boxGeo(2.4, 0.06, 2.4, 1), M.roof); roof.position.y = H + 1.25; g.add(roof);
        for (let k = 0; k < 9; k++) { const rung = new Z.S.Mesh(Wd.boxGeo(0.5, 0.05, 0.05, 1), M.wood); rung.position.set(0, 0.35 + k * 0.4, -0.95); g.add(rung); }
        stat(g, cx, cz);
        for (const [a, bb] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.addCol({ t: 'c', x: cx + a * 0.9, z: cz + bb * 0.9, r: 0.12, y0: g0(cx, cz) - 0.3, y1: g0(cx, cz) + H + 1.2, mat: 'wood' });
        c.campTower = { x: cx, z: cz, y: g0(cx, cz) + H };
        if (fac === 'militia') c.emitters.push({ x: cx, y: g0(cx, cz) + H + 1.1, z: cz, color: new Z.M.Color(0xdfe8ff), i: 3.2, d: 24, flick: 0.02, always: true });
      }
    }
    // each side's own touches
    if (fac === 'survivors') {
      for (let i = 0; i < 2; i++) { const p = place(1.3); if (!p) continue; const g = new Z.S.Group(), bed = new Z.S.Mesh(Wd.boxGeo(2.2, 0.3, 1.0, 1), M.wood); bed.position.y = 0.15; g.add(bed); const soil = new Z.S.Mesh(Wd.boxGeo(2.05, 0.04, 0.85, 1), M.soil); soil.position.y = 0.31; g.add(soil); for (let k = 0; k < 5; k++) { const pl = new Z.S.Mesh(Z.Geo.sphere(0.16 + sr() * 0.08, 6, 5), mt.green); pl.position.set(-0.8 + k * 0.4, 0.42, (sr() - 0.5) * 0.4); g.add(pl); } g.rotation.y = sr() < 0.5 ? 0 : Math.PI / 2; stat(g, p[0], p[1]); obb(p[0], p[1], 2.2, 1.0, g.rotation.y, 0.45, 'wood'); }
      const p = place(0.9); if (p) { const g = new Z.S.Group(), t = new Z.S.Mesh(Z.Geo.cylinder(0.75, 0.75, 1.6, 14), mt.tank); t.position.y = 1.35; g.add(t); for (const [a, bb] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const lg = new Z.S.Mesh(Wd.boxGeo(0.1, 0.6, 0.1, 1), M.wood); lg.position.set(a * 0.5, 0.3, bb * 0.5); g.add(lg); } stat(g, p[0], p[1]); c.addCol({ t: 'c', x: p[0], z: p[1], r: 0.78, y0: g0(p[0], p[1]) - 0.3, y1: g0(p[0], p[1]) + 2.2, mat: 'metal' }); }
    } else if (fac === 'militia' && gate) {
      // a sandbag checkpoint either side of the gate
      for (const s of [-1, 1]) {
        const px = gate.x + (gate.nz ? s * 2.3 : 0) - gate.nx * 1.0, pz = gate.z + (gate.nx ? s * 2.3 : 0) - gate.nz * 1.0;
        const sb = Z.Town.barrier(() => 0.9); sb.rotation.y = gate.nx ? 0 : Math.PI / 2; stat(sb, px, pz); obb(px, pz, 0.7, 1.9, sb.rotation.y, 0.9, 'stone');
        spots.push({ x: px - gate.nx * 1.2, z: pz - gate.nz * 1.2, yaw: Math.atan2(gate.nx, gate.nz) });
      }
      c.emitters.push({ x: gate.x - gate.nx * 1.5, y: g0(gate.x, gate.z) + 4.0, z: gate.z - gate.nz * 1.5, color: new Z.M.Color(0xe8eeff), i: 3.0, d: 22, flick: 0.02, always: true });
    } else if (fac === 'raiders') {
      // a burnt-out car in the yard
      const p = place(2.4); if (p) { const car = Wd.makeCar(sr); car.rotation.y = sr() * 6.28; Wd.charCar(car, 'all'); stat(car, p[0], p[1]); obb(p[0], p[1], 4.2, 1.9, car.rotation.y, 1.4, 'metal'); }
    }
    // people also live in the building: one spot in each ground floor room
    if (b) for (const rm of b.rooms) if (rm.f === 0) { const [x, z] = b.toW((rm.x0 + rm.x1) / 2, (rm.z0 + rm.z1) / 2); spots.push({ x, z, yaw: sr() * 6.28, inside: true }); }
    // and the gate is watched
    if (gate) spots.unshift({ x: gate.x - gate.nx * 1.6 + (gate.nz ? 1.6 : 0), z: gate.z - gate.nz * 1.6 + (gate.nx ? 1.6 : 0), yaw: Math.atan2(gate.nx, gate.nz), guard: true });
    // and loot is kept where they sleep
    if (spots.length) c.loot.push({ x: spots[spots.length - 1].x, z: spots[spots.length - 1].z, y: null, tier: fac === 'militia' ? 2 : 1 });
  };
})();
