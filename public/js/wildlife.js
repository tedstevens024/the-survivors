// How the birds, the fish and the animals of the river bank live (V1). pois.js keeps every animal in one list and calls
// in here for those that don't walk the land: ravens and owls that sit on roofs, vultures that wheel over the dead, geese
// that float in a party and leave in a line, shoals of trout, a pike lying in wait, an alligator that waits for you to
// come and drink. Infected birds hunt with pois.js's swoop; infected fish come for whoever is in the water.
(() => {
  'use strict';
  const Z = window.Z, L = Z.WildLife = {}, { clamp, damp, angDiff } = Z, { sin, cos, max, min, hypot, atan2, abs, PI } = Math, R = Math.random, Wt = () => Z.Water, W = () => Z.World;
  const FAR = { raven: 10, owl: 8, goose: 7, vulture: 12 };
  const gap = (a, p) => hypot(a.pos.x - p.x, a.pos.z - p.z);

  // ---------------------------------------------------------------- what frightens it
  function threat(a, P, G, distP, far) {
    let d = P.dead ? 1e9 : distP * (P.crouch > 0.5 ? 1.7 : 1), x = P.pos.x, z = P.pos.z; for (const zb of (Z.Zombies && Z.Zombies.list) || []) { if (!zb.alive) continue; const q = gap(a, zb.pos); if (q < d) { d = q; x = zb.pos.x; z = zb.pos.z; } }
    for (const o of Z.POIs.wildlife) if (o !== a && o.alive && (o.infected || o.def.role === 'predator') && o.def.role !== 'fish') { const q = gap(a, o.pos); if (q < d) { d = q; x = o.pos.x; z = o.pos.z; } }
    const loud = ((G && G.noise) || 0) > 0.35 && distP < 45, sc = Z.AI && Z.AI.fact(a, 'scare'), hurt = Z.AI && Z.AI.fact(a, 'hurt'); if (loud) { x = P.pos.x; z = P.pos.z; } if (sc) { x = sc.x; z = sc.z; } return d < far || loud || sc || hurt ? { x, z, d } : null;
  }
  // ---------------------------------------------------------------- birds
  // somewhere to sit: a roof if there is one near, otherwise open ground; geese look for water or its edge
  function seat(a, x, z, r0, r1, away) {
    const w = W(); let best = null, bs = -1e9; for (let i = 0; i < 14; i++) { const an = R() * 6.283, r = r0 + R() * (r1 - r0), px = x + sin(an) * r, pz = z + cos(an) * r; if (!w.chunkAt(px, pz)) continue; const g = w.heightAt(px, pz), top = a.kind === 'goose' ? g : w.groundAt(px, pz, g + 16), dep = Wt() ? Wt().depthAt(px, pz) : 0; let s = R() * 2; if (a.kind === 'goose') s += dep > 0.35 ? 8 : dep > 0.02 ? 1 : 0; else { if (dep > 0.05) continue; if (top > g + 2) s += a.kind === 'vulture' ? 3 : 6; if (w.ceilingAt && w.ceilingAt(px, pz, top + 0.2) < top + 2) continue; } if (away) s += min(6, hypot(px - away.x, pz - away.z) * 0.12); if (s > bs) { bs = s; best = { x: px, z: pz, y: dep > 0.05 && a.kind === 'goose' ? g + dep : top, wet: dep > 0.3 && a.kind === 'goose' }; } }
    return best;
  }
  const corpseNear = (a) => { let b = null, bd = 60; for (const c of (Z.Zombies && Z.Zombies.corpses) || []) { const p = c.pos || (c.mesh && c.mesh.position); if (!p) continue; const d = gap(a, p); if (d < bd) { bd = d; b = p; } } for (const f of (Z.Beasts && Z.Beasts.fallen) || []) { if (!f.rest) continue; const d = gap(a, f.a.pos); if (d < bd) { bd = d; b = f.a.pos; } } return b; };
  const night = () => { const s = Z.Game && Z.Game.tod; return s != null && (s < 0.22 || s > 0.80); };
  function takeOff(a, from) {
    a.mode = 'fly'; a.flyT = 6 + R() * 5; a.cruise = a.kind === 'vulture' ? 15 + R() * 6 : a.kind === 'goose' ? 11 + R() * 4 : 7 + R() * 6; a.goalP = null; if (from) { a.hd = atan2(a.pos.x - from.x, a.pos.z - from.z) + (R() - 0.5) * 0.9; a.yaw = a.hd; a.shy = from; } a.v = max(a.v || 0, 2.2);
    if (Z.Audio && Z.Audio.wings) Z.Audio.wings(a.pos, a.def.rad); if (from && Z.Audio && Z.Audio.birdCall) Z.Audio.birdCall(a.pos, a.kind, 1);
    if (from && Z.AI) for (const o of Z.POIs.wildlife) if (o !== a && o.alive && o.def.role === 'bird' && gap(a, o.pos) < 14 && o.mode !== 'fly') { o.mode = 'fly'; o.flyT = a.flyT + R(); o.cruise = o.kind === 'vulture' ? 16 : a.cruise + R(); o.hd = o.yaw = a.hd + (R() - 0.5) * 0.4; o.v = max(o.v || 0, 2); o.shy = from; o.goalP = null; o.wing = o.flock === a.flock ? a : null; }
  }
  L.bird = (a, dt, P, G, t, distP) => {
    const w = W(), BE = Z.Beasts, k = a.kind, D = a.def; if (!Number.isFinite(a.hd)) a.hd = a.yaw; if (!a.mode) { a.mode = 'fly'; a.flyT = 2 + R() * 4; a.cruise = 9; a.hd = a.yaw; a.v = D.spd * 0.6; a.pos.y = max(a.pos.y, w.heightAt(a.pos.x, a.pos.z) + 9); }
    a.tick = (a.tick || R() * 0.3) - dt; const due = a.tick <= 0; if (due) a.tick = 0.22 + R() * 0.12;
    if (a.mode === 'sit') {
      a.state = 'graze'; const s = a.seat || (a.seat = { x: a.pos.x, z: a.pos.z, y: a.pos.y }), g = w.heightAt(a.pos.x, a.pos.z), wy = w.waterAt ? w.waterAt(a.pos.x, a.pos.z, g) : null, wet = wy != null && wy - g > 0.12;
      if (due) { const th = threat(a, P, G, distP, FAR[k] || 9); if (th) { takeOff(a, th); return; } if (R() < (k === 'owl' ? 0.004 : 0.012)) { takeOff(a, null); return; } if (R() < 0.10 && !(k === 'owl' && !night())) { a.walkT = 0.8 + R() * 1.6; a.yaw = a.hd + (R() - 0.5) * 2.4; } if (R() < 0.02 && Z.Audio && Z.Audio.birdCall) { a.callT = 0.7; Z.Audio.birdCall(a.pos, k, 0.6); } a.peckOn = R() < (k === 'owl' ? 0 : wet ? 0.15 : 0.45); }
      a.callT = max(0, (a.callT || 0) - dt); a.walkT = max(0, (a.walkT || 0) - dt); let v = a.walkT > 0 ? (wet ? 0.45 : k === 'goose' ? 0.55 : 0.35) : 0; a.hd += clamp(angDiff(a.hd, a.yaw), -3 * dt, 3 * dt);
      if (v) { const nx = a.pos.x + sin(a.hd) * v * dt, nz = a.pos.z + cos(a.hd) * v * dt, ny = w.groundAt(nx, nz, a.pos.y + 0.25); if (wet || abs(ny - a.pos.y) < 0.18) { a.pos.x = nx; a.pos.z = nz; if (!wet) a.pos.y = ny; } else { a.yaw = a.hd + PI * (0.7 + R() * 0.6); v = 0; } }
      if (wet) { a.pos.y = wy + (w.waveAt ? w.waveAt(a.pos.x, a.pos.z, w.time ? w.time.value : 0, wy - g) : 0); if (v && distP < 25 && (a.ripT = (a.ripT || 0) - dt) <= 0) { a.ripT = 0.8; Z.Water.ripple(a.pos.x, a.pos.z, 0.18); } } else a.pos.y = damp(a.pos.y, w.groundAt(a.pos.x, a.pos.z, a.pos.y + 0.3), 12, dt); void s;
      if (a.rig) BE.perch(a, a.hd, v, dt, { peck: a.peckOn, float: wet, call: a.callT > 0 }); return;
    }
    // in the air
    a.state = 'fly'; a.flyT -= dt; const g = w.heightAt(a.pos.x, a.pos.z); let to = a.hd, alt = g + a.cruise, v = D.spd, spread = false;
    if (a.wing && (!a.wing.alive || a.wing.mode !== 'fly')) a.wing = null;
    if (a.mode === 'land' && a.goalP) { const q = a.goalP, dx = q.x - a.pos.x, dz = q.z - a.pos.z, d = hypot(dx, dz); to = atan2(dx, dz); v = clamp(d * 0.75, 1.3, D.spd); alt = q.y + min(a.cruise, max(0, (d - 0.6) * 0.42)); spread = d < 5; if (d < 0.7 && a.pos.y < q.y + 0.35) { a.mode = 'sit'; a.seat = q; a.pos.y = q.y; a.v = 0; a.yaw = a.hd; if (q.wet && distP < 30) Z.Water.ripple(a.pos.x, a.pos.z, 0.5); return; } if (due) { const th = threat(a, P, G, distP, (FAR[k] || 9) * 1.2); if (th && gap(a, q) < 9) takeOff(a, th); } if ((a.landT = (a.landT || 0) + dt) > 14) takeOff(a, null); }
    else if (a.wing) { const o = a.wing, i = a.slot || (a.slot = 1 + ((a.aiId || 0) % 5)), s = i & 1 ? 1 : -1, n = (i + 1) >> 1, bx = o.pos.x - sin(o.hd) * 1.5 * n + cos(o.hd) * 1.3 * n * s, bz = o.pos.z - cos(o.hd) * 1.5 * n - sin(o.hd) * 1.3 * n * s, dx = bx - a.pos.x, dz = bz - a.pos.z, d = hypot(dx, dz); to = d > 1 ? atan2(dx, dz) : o.hd; v = d > 1 ? D.spd * clamp(0.75 + d * 0.12, 0.8, 1.35) : o.v; alt = o.pos.y; if (o.mode === 'land' && o.goalP) { a.wing = null; a.mode = 'land'; a.landT = 0; a.goalP = Object.assign({}, o.goalP, { x: o.goalP.x + s * n * 0.9, z: o.goalP.z + n * 0.8 }); if (!a.goalP.wet) a.goalP.y = w.groundAt(a.goalP.x, a.goalP.z, o.goalP.y + 1.2); } }
    else { // cruising: vultures and ravens wheel, geese go straight; after a while, down to somewhere away from what scared it
      if (due && k === 'vulture') { const c = corpseNear(a); a.ring = c ? { x: c.x, z: c.z } : a.ring || { x: a.homeX, z: a.homeZ }; }
      if (k === 'vulture' && a.ring) { const dx = a.pos.x - a.ring.x, dz = a.pos.z - a.ring.z, d = hypot(dx, dz) || 1, s = a.spin || (a.spin = R() < 0.5 ? 1 : -1), an = atan2(dx, dz) + s * (0.55 + clamp((9 - d) * 0.06, -0.5, 0.5)); to = atan2(a.ring.x + sin(an) * 10 - a.pos.x, a.ring.z + cos(an) * 10 - a.pos.z); v = D.spd * 0.72; } else if (k !== 'goose' && due) a.yaw = a.hd + (R() - 0.5) * 0.7; if (k !== 'vulture') to = k === 'goose' ? a.hd + sin(t * 0.4 + a.phase) * 0.004 : a.yaw;
      if (gap(a, P.pos) > 62) to = atan2(P.pos.x - a.pos.x, P.pos.z - a.pos.z);
      if (a.flyT <= 0 && due) { const c = k === 'vulture' && a.ring && corpseNear(a), th = threat(a, P, G, distP, 0.1), q = c && gap({ pos: c }, P.pos) > 16 && !th ? { x: c.x + 0.9, z: c.z + 0.4, y: w.groundAt(c.x + 0.9, c.z + 0.4, w.heightAt(c.x, c.z) + 1.5) } : seat(a, a.pos.x + sin(a.hd) * 8, a.pos.z + cos(a.hd) * 8, 4, 26, a.shy || P.pos); if (q && hypot(q.x - P.pos.x, q.z - P.pos.z) > (FAR[k] || 9) * 1.3) { a.goalP = q; a.mode = 'land'; a.landT = 0; } else a.flyT = 1.5; } }
    const tr = (a.mode === 'land' ? 3.2 : a.wing ? 2.6 : 1.7) * dt; a.hd += clamp(angDiff(a.hd, to), -tr, tr); a.v = damp(a.v || 0, v, 2.2, dt); a.pos.x += sin(a.hd) * a.v * dt; a.pos.z += cos(a.hd) * a.v * dt;
    const under = w.groundAt(a.pos.x, a.pos.z, a.pos.y + 0.5), vy = clamp((max(alt, a.mode === 'land' ? -1e9 : under + 2.2) - a.pos.y) * 1.1, -3.6, 3.4); a.vy = damp(a.vy || 0, vy, 3.5, dt); a.pos.y = max(under + 0.05, a.pos.y + a.vy * dt); a.alt = a.pos.y - g;
    if (a.rig) BE.fly(a, a.hd, a.v, dt, { attack: a.vy > 1.5, spread });
  };

  // ---------------------------------------------------------------- fish
  L.fish = (a, dt, P, G, t, distP) => {
    const w = W(), D = a.def, g = w.heightAt(a.pos.x, a.pos.z), wy = w.waterAt(a.pos.x, a.pos.z, g), dep = wy == null ? 0 : wy - g, ill = a.infected; a.tick = (a.tick || R() * 0.2) - dt; const due = a.tick <= 0; if (due) a.tick = 0.16 + R() * 0.08;
    if (dep < 0.12) { a.dryT = (a.dryT || 0) + dt; if (a.dryT > 9) { a.alive = false; w.scene.remove(a.mesh); Z.disposeObj && Z.disposeObj(a.mesh); return; } a.pos.y = g + 0.07 + abs(sin(t * 7 + a.phase)) * 0.12; const y = Wt().shoreYaw(a.pos.x, a.pos.z, 3) + PI; a.hd += clamp(angDiff(a.hd, y), -4 * dt, 4 * dt); a.pos.x += sin(a.hd) * 0.5 * dt; a.pos.z += cos(a.hd) * 0.5 * dt; if (a.rig) Z.Beasts.swim(a, a.hd, 2.4, dt); return; } // stranded: it flaps back towards the water
    a.dryT = 0; const pw = !P.dead && P.pos.y < wy + 0.3 && Wt().depthAt(P.pos.x, P.pos.z) > 0.35;
    if (due) {
      let prey = null, pd = ill ? 14 : a.kind === 'pike' ? 6 : 0; if (pd) { if (ill && pw && distP < pd) { prey = P; pd = distP; } for (const o of Z.POIs.wildlife) { if (o === a || !o.alive || o.infected === a.infected || !(o.def.role === 'fish' ? ill || o.kind === 'trout' : ill && o.wet && o.wet.swim)) continue; const d = gap(a, o.pos); if (d < pd) { pd = d; prey = o; } } } a.tgt = prey;
      if (!prey) { let fx = 0, fz = 0, n = 0, hx = 0, hz = 0, cx = 0, cz = 0; for (const o of Z.POIs.wildlife) { if (o === a || !o.alive || o.def.role !== 'fish') continue; const d = gap(a, o.pos); if (d > 5) continue; if (o.kind === a.kind && o.flock === a.flock) { n++; hx += sin(o.hd || 0); hz += cos(o.hd || 0); cx += o.pos.x; cz += o.pos.z; if (d < 0.7) { fx += (a.pos.x - o.pos.x) * 2; fz += (a.pos.z - o.pos.z) * 2; } } else if (!ill && (o.infected || o.kind === 'pike') && d < 3.5) { fx += (a.pos.x - o.pos.x) / d * 4; fz += (a.pos.z - o.pos.z) / d * 4; a.dart = 0.9; } }
        if (!ill && distP < (P.crouch > 0.5 ? 2 : 4.2) && !P.dead) { fx += (a.pos.x - P.pos.x) / max(0.3, distP) * 5; fz += (a.pos.z - P.pos.z) / max(0.3, distP) * 5; a.dart = 1.1; } if (((G && G.noise) || 0) > 0.35 && distP < 20) a.dart = 1.2;
        if (R() < 0.10) a.yaw = a.hd + (R() - 0.5) * 1.6; let x = sin(a.yaw), z = cos(a.yaw); if (n) { x += hx / n * 0.8 + (cx / n - a.pos.x) * 0.35; z += hz / n * 0.8 + (cz / n - a.pos.z) * 0.35; } a.yaw = atan2(x + fx, z + fz); a.idle = a.kind === 'pike' && !ill ? (a.dart > 0 ? 0 : 0.92) : a.kind === 'catfish' ? 0.45 : 0.15; }
      // keep where it is deep enough: feel the bed ahead and turn along it
      const need = max(0.30, a.rig ? a.rig.m.scale * 0.28 : 0.3), look = 0.7 + (a.v || 0) * 0.6, ok = (y) => Wt().depthAt(a.pos.x + sin(y) * look, a.pos.z + cos(y) * look) > need; a.steer = 0; if (!ok(a.yaw)) { const s = a.side || (a.side = R() < 0.5 ? 1 : -1); a.steer = null; for (const o of [0.6, 1.2, 1.9, 2.6]) { if (ok(a.yaw + o * s)) { a.steer = o * s; break; } if (ok(a.yaw - o * s)) { a.steer = -o * s; a.side = -s; break; } } if (a.steer == null) { a.steer = 0; a.yaw = Wt().shoreYaw(a.pos.x, a.pos.z, 2.5) + PI; } else { a.yaw += a.steer; } } else if (R() < 0.05) a.side = 0;
    }
    a.dart = max(0, (a.dart || 0) - dt); let v = D.spd * (a.dart > 0 ? 1 : 0.30 * (1 - (a.idle || 0) * (0.5 + 0.5 * sin(t * 0.5 + a.phase)))), y0 = g + max(0.09, dep * (a.kind === 'catfish' ? 0.18 : 0.42)); const tg = a.tgt && a.tgt.alive !== false && !a.tgt.dead ? a.tgt : null;
    if (tg) { const dx = tg.pos.x - a.pos.x, dz = tg.pos.z - a.pos.z, d = hypot(dx, dz); a.state = 'attack'; if (a.backT > 0) { a.backT -= dt; a.yaw = atan2(-dx, -dz) + (a.aiId & 1 ? 0.7 : -0.7); v = D.spd * 0.7; } else { a.yaw = atan2(dx, dz); v = D.spd * (d < 3.5 ? 1.25 : 0.8); y0 = clamp(tg === P ? P.pos.y + 0.5 : tg.pos.y, g + 0.1, wy - 0.12); const busy = tg === P && Z.AI.now - Z.POIs.struckAt < 0.7; if (d < D.rad + 0.55 && !busy && a.atkCd <= 0) { if (tg === P) Z.POIs.struckAt = Z.AI.now; a.atkCd = 1.2; a.backT = 1.0 + R() * 0.8; if (a.rig) Z.Beasts.bite(a); a.jaws = { tg, t: 0.10, reach: 0.95, learn: 0.3, hold: 0 }; if (distP < 25) Z.Water.splash(a.pos, wy, 2.4, 0.4); } } } else a.state = ill ? 'prowl' : 'graze';
    const q = a.state === 'attack' || a.dart > 0, tr = (q ? 5.5 : 2.2) * dt; a.hd = a.hd == null ? a.yaw : a.hd + clamp(angDiff(a.hd, a.yaw), -tr, tr); a.v = damp(a.v || 0, v, q ? 6 : 1.6, dt); const nx = a.pos.x + sin(a.hd) * a.v * dt, nz = a.pos.z + cos(a.hd) * a.v * dt; if (Wt().depthAt(nx, nz) > 0.16) { a.pos.x = nx; a.pos.z = nz; } else { a.v *= 0.5; a.yaw = Wt().shoreYaw(a.pos.x, a.pos.z, 2) + PI; }
    a.pos.y = a.pos.y > wy ? wy - 0.1 : damp(a.pos.y, clamp(y0, g + 0.07, wy - 0.07), q ? 3 : 0.9, dt); const g2 = w.heightAt(a.pos.x, a.pos.z) + 0.05; if (a.pos.y < g2) a.pos.y = min(g2, wy - 0.05); if (a.rig) Z.Beasts.swim(a, a.hd, a.v, dt, { attack: !!tg }); if (distP < 16 && wy - a.pos.y < 0.22 && R() < dt * 0.25) Z.Water.ripple(a.pos.x, a.pos.z, 0.2);
  };

  // ---------------------------------------------------------------- alligator (healthy): lies in the shallows with its eyes out, or on the bank, until something comes close enough
  L.lurk = (a, dt, P, G, t, distP) => {
    const D = a.def, dep = Wt().depthAt(a.pos.x, a.pos.z); if (due(a)) { let tg = null, d = 9; const by = Z.AI && Z.AI.fact(a, 'hurtBy'); if (by && by.pos && !by.dead && by.alive !== false && gap(a, by.pos) < 22) { tg = by; d = 0; } const near = (o, p) => { const q = gap(a, p); if (q < d && Wt().depthAt(p.x, p.z) + (hypot(p.x - a.homeX, p.z - a.homeZ) < 13 ? 1 : 0) > 0.3) { d = q; tg = o; } }; if (!P.dead && !(G && G.inGrace && G.inGrace())) near(P, P.pos); for (const o of Z.POIs.wildlife) if (o !== a && o.alive && !o.infected && o.def.role !== 'bird' && o.def.role !== 'fish' && o.def.rad < 0.8 && o.def.role !== 'predator') near(o, o.pos); for (const z of (Z.Zombies && Z.Zombies.list) || []) if (z.alive) near(z, z.pos); a.tgt = tg; if (!tg && R() < 0.02) { a.restT = 14 + R() * 24; a.yaw = a.hd + (R() - 0.5) * 2; } }
    const tg = a.tgt; if (tg && tg.alive !== false && !tg.dead && hypot(tg.pos.x - a.homeX, tg.pos.z - a.homeZ) < 26) return null; // pois.js carries the attack out
    a.tgt = null; a.state = 'graze'; a.restT = (a.restT || 8) - dt; const hx = a.homeX - a.pos.x, hz = a.homeZ - a.pos.z, hd = hypot(hx, hz); if (hd > 6) { a.yaw = atan2(hx, hz); return dep > 0.5 ? 1.0 : 0.7; } return a.restT > 6 && dep < 0.9 ? 0 : dep > 0.35 ? 0.55 : 0.4;
  };
  const due = (a) => { if ((a.lt = (a.lt || 0) - 1) > 0) return false; a.lt = 12 + (R() * 6 | 0); return true; };

  // ---------------------------------------------------------------- where each kind turns up
  L.nearWater = (P, r0, r1, dep, n = 26) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, r = r0 + R() * (r1 - r0), x = P.pos.x + sin(a) * r, z = P.pos.z + cos(a) * r; if (W().chunkAt(x, z) && Wt().depthAt(x, z) > dep) return { x, z }; } return null; };
  L.bank = (q) => { for (let i = 0; i < 24; i++) { const a = i * 0.7854 * 0.62, r = 0.8 + i * 0.35, x = q.x + sin(a) * r, z = q.z + cos(a) * r; if (Wt().depthAt(x, z) < 0.05) return { x, z }; } return q; };
  const pick = (list) => { let s = 0; for (const q of list) s += q[1]; let r = R() * s; for (const q of list) if ((r -= q[1]) <= 0) return q[0]; return list[0][0]; };
  L.pick = (ill, x, z, tier) => { const i = W().chunkInfo(Math.round(x / W().CH), Math.round(z / W().CH)), town = i && i.zone && i.zone !== 'country', D = Z.POIs.WILD_DEFS;
    const all = ill ? [['infected_wolf', 30], ['infected_dog', town ? 34 : 14], ['infected_raven', 14], ['infected_vulture', 8], ['infected_owl', night() ? 9 : 2], ['infected_fox', 9], ['infected_deer', 9], ['infected_boar', 9], ['infected_rabbit', 6], ['infected_goat', 5], ['infected_cow', 6], ['infected_bear', 7], ['infected_moose', 4]]
      : [['deer', 24], ['rabbit', 16], ['boar', 10], ['wolf', 10], ['fox', 12], ['dog', town ? 26 : 4], ['cow', 11], ['goat', 9], ['moose', 5], ['bear', 5]];
    return pick(all.filter(([k]) => D[k] && !(town && D[k].zone === 'country') && !(D[k].tier === 2 && (tier || 1) < 3))); };
  // The drowned: they lie under the surface of rivers and ponds, a few at a time, and come up when you walk by or wade in.
  const drowned = (dt, P, G) => {
    drT -= dt; if (drT > 0) return; drT = 0.35; const ZM = Z.Zombies; if (!ZM || !ZM.list || !G || !G.spawnZombie) return; let n = 0;
    for (const z of ZM.list) { if (!z.alive || z.type !== 'drowned') continue; n++; const d = gap(z, P.pos); if (z.state === 'dormant' && !P.dead && d < (Wt().depthAt(P.pos.x, P.pos.z) > 0.2 ? 13 : 8)) { z.state = 'chase'; z.alertLevel = 2; z.alertState = 'HUNTING'; z.intent = 'assault'; z.memoryT = 12; z.lastSeen.copy(P.pos); const g = W().heightAt(z.pos.x, z.pos.z), y = W().waterAt(z.pos.x, z.pos.z, g); if (y != null) Wt().splash(z.pos, y, 3, 0.9); if (Z.Audio && Z.Audio.groan) Z.Audio.groan(z.pos, 'drowned', z.seed || 1); } }
    if ((dnT -= 0.35) > 0 || n >= 3 || (G.inGrace && G.inGrace()) || ZM.list.length >= (Z.quality ? Z.quality.maxZ : 32)) return; dnT = 9 + R() * 10; const q = L.nearWater(P, 16, 40, 0.95, 18); if (!q) return; const z = G.spawnZombie('drowned', q.x, q.z, { wander: true, lurk: true }); if (z) { const g = W().heightAt(q.x, q.z), y = W().waterAt(q.x, q.z, g); if (y != null) z.pos.y = Math.max(g, y - 2); }
  };
  let drT = 0, dnT = 12;
  // birds and life in the water have room of their own, beside the budget for what walks (ecosystem.js)
  let airT = 6, wetT = 4; L.reset = () => { airT = 6; wetT = 4; };
  // healthy birds and fish count too: what is infected stays ahead of all that is healthy
  L.spawn = (dt, P, G, E) => {
    const LW = Z.POIs.wildlife, spawn = Z.POIs.spawnWildlife; airT -= dt; wetT -= dt;
    drowned(dt, P, G);
    if (airT <= 0) { airT = 7 + R() * 8; let n = 0, well = 0, ill = 0; for (const a of LW) if (a.alive && a.def.role !== 'fish') { if (a.def.role === 'bird') n++; if (a.infected) ill++; else well++; } const room = max(1, ill - 1) - well; if (n < 5 && room > 0) { const lake = R() < 0.4 && L.nearWater(P, 18, 55, 0.5, 14), k = lake ? 'goose' : pick([['raven', 5], ['vulture', 3], ['owl', night() ? 6 : 1]]), an = R() * 6.283, r = 34 + R() * 20, x = lake ? lake.x : P.pos.x + sin(an) * r, z = lake ? lake.z : P.pos.z + cos(an) * r, m = min(6 - n, room, 1 + (R() * (Z.POIs.WILD_DEFS[k].herd || 1) | 0)), flock = 'f' + (R() * 1e9 | 0); let lead = null; for (let i = 0; i < m; i++) { const a = spawn(k, x + (R() - 0.5) * 4, z + (R() - 0.5) * 4); a.flock = flock; if (k === 'goose') { const wy = W().waterAt(a.pos.x, a.pos.z, W().heightAt(a.pos.x, a.pos.z)); if (wy != null) { a.mode = 'sit'; a.pos.y = wy; } } if (lead && k === 'goose') a.wing = lead; lead = lead || a; a.slot = i; } } }
    if (wetT <= 0) { wetT = 3 + R() * 4; let fish = 0, bank = 0, sick = 0; for (const a of LW) if (a.alive) { if (a.def.role === 'fish') { fish++; if (a.infected) sick++; } else if (a.def.zone === 'bank') bank++; }
      if (fish < 11) { const q = L.nearWater(P, 9, 34, 0.55); if (q) { const ill = fish - sick >= 5 || (E && E.moreIll && !E.moreIll(2)) || (sick < 6 && R() < 0.55), k = pick([['trout', 6], ['catfish', 3], ['pike', 2.4]]), kind = (ill ? 'infected_' : '') + k, m = min(11 - fish, ill ? 9 : 5 - (fish - sick), 1 + (R() * (Z.POIs.WILD_DEFS[kind].herd || 1) | 0)), flock = 'f' + (R() * 1e9 | 0), g = W().heightAt(q.x, q.z), wy = W().waterAt(q.x, q.z, g); for (let i = 0; i < m; i++) { const x = q.x + (R() - 0.5) * 1.6, z = q.z + (R() - 0.5) * 1.6; if (Wt().depthAt(x, z) < 0.4) continue; const a = spawn(kind, x, z); a.flock = flock; a.pos.y = (W().heightAt(x, z) + wy) / 2; } } }
      else if (bank < 2 || R() < 0.3) { /* the banks fill below */ }
      if (bank < 3 && R() < 0.5) { const q = L.nearWater(P, 22, 48, 0.6); if (q) { const well = !E || E.canSpawn('healthy'), can = E ? E.canSpawn('infected') : true, ill = can && (!well || R() < 0.45); if (ill || well) { const k = pick([['otter', 4], ['turtle', 4], ['alligator', (G && Z.Levels && Z.Levels.player ? 2 : 2)]]), kind = (ill ? 'infected_' : '') + k, b = k === 'alligator' ? q : L.bank(q), m = 1 + (R() * (Z.POIs.WILD_DEFS[kind].herd || 1) | 0); for (let i = 0; i < m; i++) { const a = spawn(kind, b.x + (R() - 0.5) * 1.5, b.z + (R() - 0.5) * 1.5); if (m > 1) a.pack = 'bank' + (b.x | 0); } } } } }
  };
})();
