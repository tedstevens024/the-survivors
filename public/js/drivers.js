// Other people on the roads. Now and then a car comes by with raiders, survivors or militia in it: someone at the wheel, the
// others beside and behind, driving the real roads in their own lane with the same car you would drive, round wrecks and
// over the dead. Raiders who see you pull up and get out; the others may stop to look through a place, climb back in and go
// on. Shoot the driver and the car rolls to a stop, and it is yours if you want it.
(() => {
  'use strict';
  const Z = window.Z, { sin, cos, min, max, hypot, atan2, abs, sign, random, PI } = Math, { clamp, angDiff } = Z, W = () => Z.World, DV = (Z.Drivers = { trips: [], next: 70, most: 1, lane: 1.9, did: { trips: 0, stops: 0, nodes: 0, left: 0 } });
  const inf = (cx, cz) => W().chunkInfo(cx, cz), goes = (f, d) => (d[0] ? f.roadEW : f.roadNS), wet = (x, z) => Z.Water && Z.Water.depthAt && Z.Water.depthAt(x, z) > 0.5 && W().groundAt(x, z, W().heightAt(x, z) + 6) < W().heightAt(x, z) + 0.8;
  const own = (v, off) => { for (const c of v.cols || []) c.off = off; };
  // out of a crossing: mostly straight on, sometimes round a corner, never back the way they came if there is any other road
  const turn = (T) => { const f = inf(T.cx, T.cz), [dx, dz] = T.dir, O = []; for (const d of [[dx, dz], [dz, -dx], [-dz, dx]]) { if (!goes(f, d) || !goes(inf(T.cx + d[0], T.cz + d[1]), d)) continue; const CH = W().CH; if (wet((T.cx + d[0] * 0.5) * CH, (T.cz + d[1] * 0.5) * CH) || wet((T.cx + d[0]) * CH, (T.cz + d[1]) * CH)) continue; O.push([d, (d[0] === dx && d[1] === dz ? 3 : 1) * (0.5 + random())]); } if (!O.length) return null; O.sort((a, b) => b[1] - a[1]); return O[0][0]; };

  // ---------------------------------------------------------------- setting out
  DV.start = (P, G, o = {}) => {
    const w = W(), CH = w.CH, px = Math.round(P.pos.x / CH), pz = Math.round(P.pos.z / CH), C = []; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const cx = px + i, cz = pz + j, d = hypot(cx * CH - P.pos.x, cz * CH - P.pos.z); if (d < (o.near || 78) || d > 128) continue; if (w.isLoaded && !w.isLoaded(cx * CH, cz * CH)) continue; const f = inf(cx, cz); for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (!goes(f, dir) || !goes(inf(cx + dir[0], cz + dir[1]), dir)) continue; const in2 = hypot((cx + dir[0]) * CH - P.pos.x, (cz + dir[1]) * CH - P.pos.z) < d; if (!in2) continue; const vx = cx * CH - P.pos.x, vz = cz * CH - P.pos.z, seen = (-sin(P.yaw) * vx - cos(P.yaw) * vz) / d; C.push([cx, cz, dir, random() - (seen > 0.5 ? 1 : 0)]); } }
    if (!C.length) return null; C.sort((a, b) => b[3] - a[3]); const r = random(), fac = o.faction || (r < 0.46 ? 'survivors' : r < 0.8 ? 'raiders' : 'militia');
    for (const [cx, cz, dir] of C.slice(0, 4)) { const yaw = atan2(-dir[1], dir[0]), x = cx * CH - dir[1] * DV.lane + dir[0] * 4, z = cz * CH + dir[0] * DV.lane + dir[1] * 4, y = w.groundAt(x, z, w.heightAt(x, z) + 1); let free = !wet(x, z); for (const k of [-2.4, 0, 2.4]) if (w.blocked(x + dir[0] * k, z + dir[1] * k, 1.1, y, 1.5)) free = false; if (!free) continue;
      const v = Z.Vehicles.spawn({ x, z, yaw, kind: o.kind || (fac === 'militia' ? 'humvee' : random() < 0.5 ? 'truck' : 'sedan'), state: 'drivable' }); v.chunkKey = null; v.lights = (w.dayness || 0) < 0.55; const T = { v, fac, crew: [], dir, cx, cz, state: 'drive', t: 0, think: 0, off: 0, stuck: 0, back: 0, fails: 0, stopAt: o.stopAt != null ? o.stopAt : 20 + random() * 40, met: false }; const n = o.n || (fac === 'militia' ? 3 : 1 + (random() * 2.2 | 0));
      for (let i = 0; i < n; i++) { const u = Z.NPCs.spawnUnit(fac, x, z, {}); if (!u) break; u.trip = T; T.crew.push(u); sit(u, T, i); } if (!T.crew.length) { Z.Vehicles.remove(v); return null; } v.crew = T; v.ai = { t: 0, s: 0, h: false }; v.speed = 6; DV.trips.push(T); DV.did.trips++; return T; }
    return null;
  };
  const sit = (u, T, n) => { u.seat = n; u.in = 1; u.boarding = false; u.fix = null; u.hold = null; if (u.ft && Z.Gait) Z.Gait.off(u, u.bones, Z.Zombies.B); const f = Z.Driver.figureOf(u); f.S = n ? Z.Driver.place(T.v, n) : null; u.poseName = null; u.poseK = 0; T.v.chassis.add(u.mesh); if (u.riflePivot) u.riflePivot.visible = false; };
  const beside = (T, n) => { const v = T.v, st = Z.Driver.stance(v, Z.Driver.place(v, n)), c = cos(v.yaw), s = sin(v.yaw); return [v.pos.x + c * st[0] + s * st[1], v.pos.z - s * st[0] + c * st[1]]; };
  // back on their own feet beside the door
  const stand = (u, T) => { const w = W(), n = u.seat, [x, z] = beside(T, n); let px = x, pz = z; const y = w.groundAt(x, z, T.v.pos.y + 1); if (w.blocked(x, z, 0.3, y, 1.6)) { const q = [beside(T, n ? 0 : 1), [T.v.pos.x - cos(T.v.yaw) * 3.4, T.v.pos.z + sin(T.v.yaw) * 3.4]].find(q => !w.blocked(q[0], q[1], 0.3, w.groundAt(q[0], q[1], T.v.pos.y + 1), 1.6)); if (q) { px = q[0]; pz = q[1]; } } u.mesh.parent && u.mesh.parent.remove(u.mesh); w.scene.add(u.mesh); u.pos.set(px, w.groundAt(px, pz, T.v.pos.y + 1), pz); u.yaw = T.v.yaw + (n === 1 || n === 3 ? 0 : PI); u.mesh.position.copy(u.pos); u.mesh.rotation.set(0, u.yaw, 0); u.in = 0; u.seat = -1; u.homeX = px; u.homeZ = pz; if (u.riflePivot) u.riflePivot.visible = true; if (u.ft && Z.Gait) Z.Gait.off(u, u.bones, Z.Zombies.B); };
  DV.stand = stand;
  // killed, hauled out or done with it: this one is no longer part of the trip
  DV.drop = (u) => { const T = u.trip; if (!T) return; if (u.in > 0) stand(u, T); u.trip = null; u.boarding = false; const i = T.crew.indexOf(u); if (i >= 0) T.crew.splice(i, 1); if (!T.crew.length) end(T); else if (i === 0 && T.state === 'drive') pull(T, 'shot'); };
  const end = (T) => { const i = DV.trips.indexOf(T); if (i >= 0) DV.trips.splice(i, 1); T.v.crew = null; T.v.ai = null; const c = W().chunkAt(T.v.pos.x, T.v.pos.z); T.v.chunkKey = c ? c.key : null; if (Z.Audio && Z.Audio.carGone) Z.Audio.carGone(); };
  const pull = (T, why) => { if (T.state !== 'drive') return; T.state = 'stop'; T.why = why; T.t = 0; };
  DV.hit = (u) => { if (u.trip) { u.trip.met = true; pull(u.trip, 'shot'); } };
  DV.stop = (why) => { for (const T of DV.trips) pull(T, why || 'asked'); };

  // ---------------------------------------------------------------- at the wheel
  const drive = (T, dt) => {
    const w = W(), CH = w.CH, v = T.v, A = v.ai, [dx, dz] = T.dir, nx = (T.cx + dx) * CH, nz = (T.cz + dz) * CH, left = (nx - v.pos.x) * dx + (nz - v.pos.z) * dz; // to the next crossing
    if (left < 5.5) { const c = [T.cx + dx, T.cz + dz]; T.cx = c[0]; T.cz = c[1]; DV.did.nodes++; const d = turn(T); if (!d) { T.end = true; pull(T, 'end'); return; } T.bend = d[0] !== dx || d[1] !== dz ? 1.6 : 0; T.dir = d; return drive(T, 0); }
    T.bend = max(0, (T.bend || 0) - dt); const look = clamp(4.5 + abs(v.speed) * 0.55, 5, 11), ry = -dz, rz = dx; // right of the way they go
    if ((T.think -= dt) <= 0) { T.think = 0.16; own(v, true); let best = 0, bs = -1e9, bf = 0; const hw = v.halfWid + 0.3, c = cos(v.yaw), s = -sin(v.yaw); for (const off of [0, -1.3, -2.6, 1.3, 2.6, -3.9, 3.9, -5.4]) { let free = 0; for (const a of [3.4, 6, 8.6, 11.4, 14.5, 18, 21.5]) { const k = min(1, a / 9), X0 = v.pos.x + c * a, Z0 = v.pos.z + s * a, al = (X0 - T.cx * CH) * dx + (Z0 - T.cz * CH) * dz, X1 = T.cx * CH + dx * al + ry * (DV.lane + off), Z1 = T.cz * CH + dz * al + rz * (DV.lane + off), x = X0 + (X1 - X0) * k, z = Z0 + (Z1 - Z0) * k, y = w.groundAt(x, z, v.pos.y + 0.9); if (w.blocked(x, z, hw, y, 1.3) || abs(y - v.pos.y) > 1.2 + a * 0.12 || wet(x, z)) break; free = a; } const q = free * 1.2 - abs(off) * 0.55 - abs(off - T.off) * (T.lock > 0 ? 3 : 0.6); if (q > bs) { bs = q; best = off; bf = free; } } own(v, false); if (abs(best - T.off) > 1) T.lock = 2.2; T.lock = max(0, (T.lock || 0) - 0.16); T.off = best; T.free = bf; }
    const al = (v.pos.x - T.cx * CH) * dx + (v.pos.z - T.cz * CH) * dz, tx = T.cx * CH + dx * (al + look) + ry * (DV.lane + T.off), tz = T.cz * CH + dz * (al + look) + rz * (DV.lane + T.off), e = angDiff(v.yaw, atan2(-(tz - v.pos.z), tx - v.pos.x));
    let want = (T.hurry ? 15 : 10.5) * (abs(T.off) > 1 ? 0.7 : 1); if (T.bend > 0 || abs(e) > 0.5) want = 4.6; if (T.free < 21) want = min(want, 1.8 + T.free * 0.45); if (T.free < 3.5) want = 0;
    if (T.back > 0) { T.back -= dt; if (T.back < 1.7 && T.free >= 11) T.back = 0; A.t = v.speed > -3 ? -0.9 : 0; A.s = -sign(e || 1) * 0.8; A.h = false; return; }
    A.t = clamp((want - v.speed) * 0.45, -1, 1); A.s = clamp(e * 2.1, -1, 1); A.h = false; const moved = abs(v.speed) > 0.7; T.stuck = moved ? max(0, T.stuck - dt * 2) : T.stuck + dt; if (T.stuck > 2.4) { T.stuck = 0; T.back = 3; if (++T.fails > 6) { T.end = true; pull(T, 'blocked'); } else if (T.fails > 2 && !T.turned) { T.turned = true; T.cx += dx; T.cz += dz; T.dir = [-dx, -dz]; T.back = 3; DV.did.back = (DV.did.back || 0) + 1; } } // no way through: round they go, and back the way they came else if (moved) T.fails = max(0, T.fails - dt * 0.05);
  };
  const halt = (T, dt) => { const v = T.v, A = v.ai; A.s = 0; A.t = v.speed > 0.4 ? -0.8 : v.speed < -0.4 ? 0.5 : 0; A.h = abs(v.speed) < 3; };

  // ---------------------------------------------------------------- every frame
  let cool = 0;
  DV.update = (dt, P, G) => {
    const w = W(); if (!w || !Z.Vehicles || !Z.Driver) return; const surv = G && G.isSurvival && G.isSurvival();
    if (surv && DV.on !== false && G.state === 'play' && (DV.next -= dt) <= 0) { DV.next = 25; if (DV.trips.length < DV.most && !(Z.Under && Z.Under.inside) && (!Z.Eco || Z.Eco.canSpawn('humans')) && DV.start(P, G)) DV.next = 150 + random() * 170; }
    let near = null, nd = 75; for (const T of DV.trips.slice()) {
      const v = T.v; T.t += dt; if (!v.alive || Z.Vehicles.active === v) { for (const u of T.crew.slice()) { if (u.in > 0) stand(u, T); u.trip = null; u.boarding = false; } T.crew.length = 0; end(T); continue; }
      const d = hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z), here = !w.isLoaded || w.isLoaded(v.pos.x, v.pos.z); if (d > 150 || !here) { for (const u of T.crew.slice()) { u.trip = null; u.mesh.parent && u.mesh.parent.remove(u.mesh); Z.NPCs.leave(u); } T.crew.length = 0; end(T); Z.Vehicles.remove(v); continue; }
      if (d < nd) { nd = d; near = T; }
      if (T.state === 'drive') { drive(T, dt);
        if ((T.look = (T.look || 0) - dt) < 0) { T.look = 0.5; if (v.hp < v.maxHp * 0.4) pull(T, 'hurt'); let dead = 0; for (const z of Z.Zombies.list) if (z.alive && abs(z.pos.x - v.pos.x) < 20 && abs(z.pos.z - v.pos.z) < 20) dead++; T.hurry = dead > 5;
          const ahead = ((P.pos.x - v.pos.x) * cos(v.yaw) - (P.pos.z - v.pos.z) * sin(v.yaw)); if (!T.met && d < 34 && ahead > -4 && !P.dead && !(P.crouch > 0.5 && d > 15) && !Z.Vehicles.active) { const rel = Z.Eco ? Z.Eco.relation(T.fac, 'player') : T.fac === 'raiders' ? 'hostile' : 'allied'; if (rel === 'hostile') { if (d < 27) { T.met = true; pull(T, 'you'); G.msg && G.msg(T.fac === 'raiders' ? 'A car pulls up hard. Raiders.' : 'A car pulls up hard.'); } } else if (d < 17) { T.met = true; if (T.fac === 'survivors' && !T.hurry && random() < 0.6) { pull(T, 'hello'); } else if (Z.Audio && Z.Audio.horn) Z.Audio.horn(v.kind === 'truck', v.pos); } }
          if (!T.hurry && (T.stopAt -= 0.5) < 0) { const b = w.buildings.find(b => b.doors && b.doors.length && hypot((b.x0 + b.x1) / 2 - v.pos.x, (b.z0 + b.z1) / 2 - v.pos.z) < 26); if (b) { T.stopAt = 60 + random() * 60; pull(T, 'search'); } } } }
      else if (T.state === 'stop') { halt(T, dt); if (abs(v.speed) < 0.4 || T.t > 5) { T.state = 'out'; T.t = 0; T.wait = T.why === 'search' ? 55 + random() * 40 : T.why === 'hello' ? 40 : 30; DV.did.stops++; } }
      else if (T.state === 'out') { halt(T, dt); const fight = T.crew.some(u => u.lastTargetKind || (u.rt && u.rt.alert > 0)); if (fight) T.calm = 0; else T.calm = (T.calm || 0) + dt; if (T.t > T.wait && T.calm > 6) { if (T.end || v.hp < v.maxHp * 0.3) { for (const u of T.crew.slice()) { u.trip = null; u.boarding = false; } T.crew.length = 0; end(T); continue; } T.state = 'back'; T.t = 0; T.crew.forEach((u, i) => { u.boarding = true; u.want = i; if (u.C && u.C.roam) { Z.Routine.leave(u); Z.Roam.pack(u.C); u.C = null; u.hold = null; } }); } }
      else if (T.state === 'back') { halt(T, dt); if (T.crew.some(u => u.lastTargetKind)) { T.state = 'out'; T.t = 0; T.wait = 12; for (const u of T.crew) { u.boarding = false; if (u.in > 0) stand(u, T); } } else if (T.crew.every(u => u.in >= 1)) { T.state = 'drive'; T.t = 0; T.think = 0; T.met = T.met && T.why !== 'search'; near1(T); DV.did.left++; } else if (T.t > 40) for (const u of T.crew) if (!(u.in > 0)) sit(u, T, u.want); }
    }
    if (Z.Audio && Z.Audio.carAt) { const T = near; if (T && T.state !== 'out') Z.Audio.carAt(T.v.pos, clamp(abs(T.v.speed) / T.v.topSpeed, 0, 1), max(0, T.v.ai ? T.v.ai.t : 0), T.v.kind !== 'sedan'); else if (Z.Audio.carGone) Z.Audio.carGone(); } void cool;
  };
  // which crossing lies behind them now (they may have rolled on)
  const near1 = (T) => { const CH = W().CH, [dx, dz] = T.dir, k = Math.floor(dx ? (dx > 0 ? T.v.pos.x / CH : -T.v.pos.x / CH) : dz > 0 ? T.v.pos.z / CH : -T.v.pos.z / CH); if (dx) T.cx = dx * k; else T.cz = dz * k; };

  // somebody who is in a car, getting in or out of one: npcs.js hands them over. True: nothing else for them to do
  DV.ride = (u, dt, tgt) => {
    const T = u.trip; if (!T) return false; const v = T.v;
    if (u.in > 0) { const out = T.state === 'out', S = Z.Driver.place(v, u.seat); u.in = clamp(u.in + dt / (out ? -1.15 : 1.5) * (out && (u.seat === 1 || u.seat === 3) ? 0.9 : 1), 0, 1); if (!u.seat && Z.Cabin && v.cabin && v.kind !== 'atv') Z.Cabin.door(v, u.in < 1 ? Z.Driver.doorAt(u.in) : 0); if (u.in <= 0) { stand(u, T); return false; }
      const c = cos(v.yaw), s = sin(v.yaw); u.pos.set(v.pos.x + c * S.hip[0] + s * S.hip[2], v.pos.y, v.pos.z - s * S.hip[0] + c * S.hip[2]); u.yaw = v.yaw + PI / 2; u.aiState = 'DRIVING'; Z.Driver.pose(v, dt, false, max(0.001, u.in), Z.Driver.figureOf(u)); return true; }
    if (u.boarding && !tgt) { const [x, z] = beside(T, u.want), d = hypot(x - u.pos.x, z - u.pos.z); if (d < 0.75) { sit(u, T, u.want); u.in = 0.02; return true; } u.aiState = 'BACK TO THE CAR'; return Z.Roam.walk(u, x, z, d > 9 ? 2.4 : 1.5, dt); }
    return false;
  };
  DV.clear = () => { for (const T of DV.trips.slice()) { for (const u of T.crew) { u.trip = null; if (u.mesh && u.mesh.parent && u.in > 0) u.mesh.parent.remove(u.mesh); } T.crew.length = 0; end(T); } DV.trips.length = 0; DV.next = 70; };
})();
