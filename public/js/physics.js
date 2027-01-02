// Custom physics: knock-over props (barrels topple, then roll), gas cans that burst, bullets with drop and
// penetration, explosions with falloff that throw props, corpses and the player. No engine, so it stays cheap
// while the world streams in and out.
(() => {
  const Z = window.Z;
  const { clamp } = Z;
  const PH = (Z.Physics = { bodies: [], shots: [] });
  const G = 9.81;
  const _v = new Z.M.Vector3(), _a = new Z.M.Vector3(), _b = new Z.M.Vector3(), _q = new Z.M.Quaternion(), UP = new Z.M.Vector3(0, 1, 0);

  // ---------------------------------------------------------------- props
  let gasMat = null, gasGeo = null, capGeo = null;
  function makeGasCan() {
    const W = Z.World;
    if (!gasMat) {
      gasMat = new THREE.MeshStandardMaterial({ color: 0x9a1a12, roughness: 0.45, metalness: 0.2, map: W.M.barrelA.map, normalMap: W.M.barrelA.normalMap });
      gasGeo = Z.Geo.box(0.34, 0.42, 0.2); gasGeo.translate(0, 0.21, 0); gasGeo.userData.shared = true;
      capGeo = Z.Geo.cylinder(0.03, 0.03, 0.08, 8); capGeo.rotateZ(0.6); capGeo.translate(0.12, 0.46, 0); capGeo.userData.shared = true;
    }
    const g = new Z.S.Group();
    const a = new Z.S.Mesh(gasGeo, gasMat), b = new Z.S.Mesh(capGeo, W.M.iron);
    a.castShadow = true; g.add(a, b);
    return g;
  }
  // Round 11a: small loose things inside buildings (bottles, cans, books, boxes, jars). They use the same body as
  // barrels: they sleep until something disturbs them, then tip, fall off tables, roll and settle. Walking into them
  // shoves them, bullets and blasts throw them, and the ones worth having can be picked up (hold F).
  const SMALL = {
    bottle: { h: 0.27, r: 0.04, mass: 0.45, mat: 'metal', items: [['water', 0.3]] },
    can: { h: 0.12, r: 0.037, mass: 0.4, mat: 'metal', items: [['cans', 0.45], ['soda', 0.2]] },
    book: { h: 0.23, r: 0.075, mass: 0.6, mat: 'wood', box: [0.16, 0.23, 0.04], items: [] },
    box: { h: 0.32, r: 0.19, mass: 3, mat: 'wood', box: [0.38, 0.32, 0.3], items: [['nails', 0.2], ['scrap', 0.3]] },
    jar: { h: 0.16, r: 0.05, mass: 0.5, mat: 'metal', items: [['jerky', 0.25]] },
    mug: { h: 0.1, r: 0.045, mass: 0.3, mat: 'stone', items: [] },
    // round 15 (world generator 16): chairs and stools; `flat` ones settle on a side and don't roll, `hp` ones break up
    chair: { h: 0.93, r: 0.23, mass: 5, mat: 'wood', items: [], flat: true, hp: 45, far: 34, parts: () => [[[0.42, 0.04, 0.42], 0, 0.46, 0], [[0.42, 0.45, 0.04], 0, 0.7, -0.19], [[0.035, 0.45, 0.035], -0.18, 0.22, -0.18], [[0.035, 0.45, 0.035], 0.18, 0.22, -0.18], [[0.035, 0.45, 0.035], -0.18, 0.22, 0.18], [[0.035, 0.45, 0.035], 0.18, 0.22, 0.18], [[0.36, 0.025, 0.02], 0, 0.2, 0.18], [[0.02, 0.025, 0.36], 0.18, 0.26, 0]] },
    stool: { h: 0.77, r: 0.2, mass: 6, mat: 'metal', items: [], hp: 90, far: 34 },
  };
  PH.SMALL = SMALL;
  const smallGeo = {};
  function makeSmall(kind, rr, v = 0) {
    const W = Z.World, M = W.M, d = SMALL[kind];
    const own = Z.Furn && Z.Furn.loose(kind, v); // polish 1
    if (own) { if (kind === 'book') rr(); /* the draw its colour took: what things hold must not change */ const g = new Z.S.Group(); for (const [q, mt] of own) { const m = new Z.S.Mesh(q, mt); m.castShadow = kind === 'box'; m.receiveShadow = true; g.add(m); } g.userData.cullDist = d.far || (kind === 'box' ? 40 : 22); return g; }
    if (kind === 'chair' || kind === 'stool') {
      if (!smallGeo[kind]) { const at = (g, x, y, z) => { g.translate(x, y, z); return g; }, C = Z.Geo.cylinder; smallGeo[kind] = kind === 'chair' ? [[W.merge(d.parts().map(([s, x, y, z]) => at(W.boxGeo(...s, 1), x, y, z))), 'wood']] : [[at(C(0.18, 0.18, 0.07, 12), 0, 0.74, 0), 'fabric'], [W.merge([at(C(0.035, 0.035, 0.7, 6), 0, 0.36, 0), at(C(0.2, 0.22, 0.03, 12), 0, 0.02, 0)]), 'steel']]; for (const [q] of smallGeo[kind]) q.userData.shared = true; }
      const g = new Z.S.Group(); for (const [geo, mt] of smallGeo[kind]) { const m = new Z.S.Mesh(geo, M[mt]); m.castShadow = false; m.receiveShadow = true; g.add(m); } g.userData.cullDist = d.far; return g;
    }
    if (!smallGeo[kind]) {
      const geo = d.box ? Z.Geo.box(d.box[0], d.box[1], d.box[2]) : Z.Geo.cylinder(d.r, d.r, d.h, kind === 'can' ? 10 : 8);
      geo.translate(0, d.h / 2, 0); geo.userData.shared = true; smallGeo[kind] = geo;
      if (kind === 'bottle') { const n = Z.Geo.cylinder(0.014, 0.022, 0.07, 6); n.translate(0, d.h + 0.03, 0); n.userData.shared = true; smallGeo.neck = n; }
    }
    const mat = kind === 'bottle' || kind === 'jar' ? M.glass : kind === 'can' ? M.steel : kind === 'book' ? (rr() < 0.5 ? M.fabric : M.fabricB) : kind === 'box' ? M.crate : M.tile;
    const g = new Z.S.Group();
    const m = new Z.S.Mesh(smallGeo[kind], mat); m.castShadow = kind === 'box'; m.receiveShadow = true; g.add(m);
    if (kind === 'bottle') g.add(new Z.S.Mesh(smallGeo.neck, mat));
    g.userData.cullDist = kind === 'box' ? 40 : 22; // small things aren't drawn from far away
    return g;
  }
  // the solid shape of a loose thing where it is now: upright a cylinder, lying down a box along it
  const solidOf = (b) => {
    if (b.down) {
      const cos = Math.cos(b.yaw), sin = Math.sin(b.yaw), hx = b.h * 0.5, hz = b.r;
      const ex = Math.abs(cos) * hx + Math.abs(sin) * hz, ez = Math.abs(sin) * hx + Math.abs(cos) * hz;
      b.col.t = 'obb'; b.col.x = b.pos.x; b.col.z = b.pos.z; b.col.hx = hx; b.col.hz = hz; b.col.cos = cos; b.col.sin = sin;
      b.col.x0 = b.pos.x - ex; b.col.x1 = b.pos.x + ex; b.col.z0 = b.pos.z - ez; b.col.z1 = b.pos.z + ez;
      b.col.y0 = b.pos.y; b.col.y1 = b.pos.y + b.r * 2;
    } else {
      b.col.t = 'c'; b.col.x = b.pos.x; b.col.z = b.pos.z; b.col.r = b.r; b.col.y0 = b.pos.y; b.col.y1 = b.pos.y + b.h;
    }
    return b.col;
  };
  PH.populateChunk = (c) => {
    c.bodies = [];
    PH.addLoose(c, c.dyn);
  };
  PH.addLoose = (c, list) => { // also for a tower floor furnished later (round 11i)
    const W = Z.World; if (!c.bodies) c.bodies = [];
    for (const d of list) {
      const gas = d.kind === 'gascan', sm = SMALL[d.kind];
      const rr = Z.rng((d.x * 73 + d.z * 31 + (d.y || 0) * 17) | 0);
      const mesh = sm ? makeSmall(d.kind, rr, Math.abs((d.x * 37 + d.z * 91) | 0)) : gas ? makeGasCan() : W.makeBarrel(rr);
      // a small thing on a table or shelf rests on that surface, not on the floor under it
      const y = d.y != null ? W.groundAt(d.x, d.z, d.y + 0.05) : W.groundAt(d.x, d.z);
      const b = {
        kind: d.kind, mesh, pos: new Z.M.Vector3(d.x, y, d.z), vel: new Z.M.Vector3(), yaw: d.rot,
        tilt: 0, tiltV: 0, tiltDir: 0, down: false, roll: 0, rollV: 0, h: sm ? sm.h : gas ? 0.42 : 1.22, r: sm ? sm.r : gas ? 0.2 : 0.4,
        mass: sm ? sm.mass : gas ? 8 : 40, hp: gas ? 25 : 1e9, chunk: c, sleep: sm ? 9 : 0, gone: false,
      };
      if (sm && sm.hp) { b.hp = sm.hp; if (sm.flat) b.flat = true; } // (only on chairs and stools, so the rest stay as they were)
      if (sm) b.small = true; // (only on small things, so barrels and gas cans stay exactly as before)
      if (sm) {
        // what it holds, if anything, is decided once where it was placed
        let x = rr(); b.item = null;
        for (const [it, p] of sm.items) { if (x < p) { b.item = it; break; } x -= p; }
        if (d.down) { b.down = true; b.tilt = Math.PI / 2; b.yaw = d.rot; }
      }
      if (d.none) continue; // nothing under it (after the draws above, so what the others hold stays the same)
      mesh.position.copy(b.pos); mesh.rotation.y = b.yaw;
      if (b.down) { mesh.rotation.set(0, b.yaw, Math.PI / 2); mesh.position.y += b.r; b.pos.x -= Math.cos(b.yaw) * b.h * 0.5; b.pos.z += Math.sin(b.yaw) * b.h * 0.5; } // (its place is the middle of it, as after a fall)
      b.col = { t: 'c', x: d.x, z: d.z, r: b.r, y0: y, y1: y + b.h, mat: sm ? sm.mat : 'metal', body: b }; W.addCol(b.down ? solidOf(b) : b.col, c.cols);
      if (sm && Z.Batch) Z.Batch.shelve(c, mesh, b.pos.x, b.pos.y, b.pos.z); else W.scene.add(mesh);
      c.bodies.push(b); PH.bodies.push(b);
    }
  };
  PH.unloadChunk = (c) => {
    if (!c.bodies) return;
    for (const b of c.bodies) { Z.World.scene.remove(b.mesh); Z.disposeObj(b.mesh); b.gone = true; }
    PH.bodies = PH.bodies.filter(b => b.chunk !== c);
  };
  // push a prop at a point (world) with an impulse (N*s)
  PH.impulse = (b, imp, point) => {
    if (b.gone) return;
    b.vel.addScaledVector(imp, 1 / b.mass);
    b.vel.y = Math.min(b.vel.y, 6);
    if (b.small) { const hs = Math.hypot(b.vel.x, b.vel.z); if (hs > 7) { b.vel.x *= 7 / hs; b.vel.z *= 7 / hs; } } // a can flies, but not across the street
    const hgt = point ? clamp(point.y - b.pos.y, 0, b.h) : b.h * 0.6;
    if (!b.down) {
      // torque from the horizontal part applied above the base tips it over
      const hor = Math.hypot(imp.x, imp.z);
      if (hor > 1e-3) {
        const dir = Math.atan2(imp.x, imp.z);
        if (b.tilt < 0.02) b.tiltDir = dir; else b.tiltDir += Z.angDiff(b.tiltDir, dir) * 0.3;
        b.tiltV += hor * hgt / (b.mass * b.h * b.h * 0.4);
      }
    } else b.rollV += (imp.x * Math.cos(b.yaw) - imp.z * Math.sin(b.yaw)) / b.mass * 2;
    b.sleep = 0;
  };
  PH.damage = (b, dmg, point) => {
    if (b.small && SMALL[b.kind].hp && !b.gone) { // a chair or a stool breaks up
      b.hp -= dmg; if (b.hp > 0) return; b.gone = true; const W = Z.World, p = b.pos.clone(); p.y += b.down ? b.r : b.h * 0.5; W.scene.remove(b.mesh); Z.disposeObj(b.mesh); W.removeCol(b.col); b.chunk.bodies = b.chunk.bodies.filter(o => o !== b);
      if (Z.FX && Z.FX.impact) for (const n of [[0, 1, 0], [0.7, 0.5, 0.2], [-0.6, 0.6, -0.3]]) Z.FX.impact(p, _b.set(n[0], n[1], n[2]).normalize(), SMALL[b.kind].mat, null, true);
      if (Z.Litter && Z.Litter.spill) Z.Litter.spill(p, SMALL[b.kind].mat, 5); Z.Audio && Z.Audio.impact && Z.Audio.impact(p, SMALL[b.kind].mat); return;
    }
    if (b.kind !== 'gascan' || b.gone) return;
    b.hp -= dmg;
    if (b.hp <= 0) { b.gone = true; Z.World.scene.remove(b.mesh); Z.disposeObj(b.mesh); Z.World.removeCol(b.col); PH.explode(b.pos.clone().add(_v.set(0, 0.3, 0)), 5.5, 260, { fire: true, src: 'gas' }); }
  };

  const tq = new Z.M.Quaternion(), yq = new Z.M.Quaternion(), ax = new Z.M.Vector3();
  function updateBodies(dt, P) {
    const W = Z.World;
    for (const b of PH.bodies) {
      if (b.gone) continue;
      // the player shoves props by walking into them
      if (P) {
        const dx = b.pos.x - P.pos.x, dz = b.pos.z - P.pos.z, d = Math.hypot(dx, dz);
        if (d < b.r + 0.45 && Math.abs(P.pos.y - b.pos.y) < (b.small ? 0.5 : 1.2) && d > 1e-3) { const s = Math.hypot(P.vel.x, P.vel.z), k = b.small ? b.mass * 1.6 : 6; if (s > 0.5) PH.impulse(b, _v.set(dx / d * s * k, b.small ? s * k * 0.15 : 0, dz / d * s * k), null); }
      }
      if (b.sleep > 1.5) continue;
      if (b.mesh.parent !== W.scene) W.scene.add(b.mesh); // off its shelf (batch.js)
      // gravity and ground contact
      b.col.off = true; const gy = W.groundAt(b.pos.x, b.pos.z, b.pos.y + 0.3); b.col.off = false; // not its own top
      b.vel.y -= G * dt;
      // Round 9: in the river a barrel or a gas can floats (empty drums high, cans a bit lower), tips onto its side,
      // is slowed by the water and drifts with the current; it settles once it reaches still water by the bank
      const wy = W.waterAt ? W.waterAt(b.pos.x, b.pos.z, gy) : null;
      if (wy != null && b.pos.y < wy && Z.Water) {
        const ht = b.down ? b.r * 2 : b.h, sub = Z.Water.submerged(b.pos.y, ht, wy);
        if (!b.wet && b.vel.y < -1.5) Z.Water.splash(b.pos, wy, -b.vel.y, b.kind === 'gascan' ? 0.4 : 0.9);
        b.wet = true;
        b.vel.y += Z.Water.lift(b.pos.y, ht, wy + W.waveAt(b.pos.x, b.pos.z, W.time.value, wy - gy) * 0.6, b.kind === 'gascan' ? 0.55 : 0.4, G) * dt;
        W.flowAt(b.pos.x, b.pos.z, _a);
        const k = Math.min(1, dt * 1.6 * sub);
        b.vel.x += (_a.x - b.vel.x) * k; b.vel.z += (_a.z - b.vel.z) * k; b.vel.y *= 1 - Math.min(1, dt * 2.5 * sub);
        if (!b.down && sub > 0.3) { const crit = Math.atan2(b.r, b.h * 0.5); if (b.tilt < crit) { b.tilt = crit + 0.02; b.tiltV = Math.max(b.tiltV, 0.5); b.tiltDir = Math.atan2(-_a.z, _a.x); } }
        if (b.down) b.rollV *= 1 - Math.min(1, dt * 1.5);
        if (sub > 0.05) b.sleep = 0;
      } else b.wet = false;
      b.pos.addScaledVector(b.vel, dt);
      if (b.pos.y <= gy) { b.pos.y = gy; if (b.vel.y < -2) { Z.Audio && Z.Audio.thud(b.pos, b.kind === 'gascan' ? 0.4 : 0.9); } b.vel.y = Math.max(0, -b.vel.y * 0.25); b.vel.x *= Math.pow(b.down ? (b.flat ? 0.01 : 0.4) : 0.05, dt); b.vel.z *= Math.pow(b.down ? (b.flat ? 0.01 : 0.4) : 0.05, dt); }
      // tip over: an inverted pendulum that falls once past its balance angle
      if (!b.down) {
        const crit = Math.atan2(b.r, b.h * 0.5);
        if (b.tilt > 0 || b.tiltV > 0) {
          const acc = b.tilt > crit ? 12 * Math.sin(b.tilt) : -14 * Math.sin(Math.max(0, crit - b.tilt)) * 0.6;
          b.tiltV += acc * dt; b.tiltV *= Math.pow(0.6, dt);
          b.tilt += b.tiltV * dt;
          if (b.tilt <= 0) { b.tilt = 0; b.tiltV = Math.abs(b.tiltV) > 0.4 ? -b.tiltV * 0.3 : 0; }
          if (b.tilt >= Math.PI / 2) { b.tilt = Math.PI / 2; b.down = true; b.roll = b.flat ? b.yaw - b.tiltDir - Math.PI / 2 : b.roll; b.yaw = b.tiltDir + Math.PI / 2; b.rollV = b.tiltV * 0.3 * (Math.random() < 0.5 ? -1 : 1); b.tiltV = 0; Z.Audio && Z.Audio.thud(b.pos, b.kind === 'gascan' ? 0.5 : 1.2); }
        }
      } else {
        // lying: roll along its side, slowing on the ground
        if (b.flat) { const q = Math.round(b.roll / (Math.PI / 2)) * Math.PI / 2; b.roll = Z.damp(b.roll, q, 9, dt); b.rollV *= Math.pow(0.002, dt); if (Math.abs(b.rollV) < 0.03) b.rollV = 0; } else b.roll += b.rollV * dt / b.r;
        b.rollV *= Math.pow(0.35, dt);
        b.pos.x += Math.cos(b.yaw) * b.rollV * dt; b.pos.z -= Math.sin(b.yaw) * b.rollV * dt;
      }
      // two loose things that meet share the blow by weight, and the second one tips, rolls or slides off with its part
      for (const o of PH.bodies) {
        if (o === b || o.gone || Math.abs(o.pos.x - b.pos.x) > 1.7 || Math.abs(o.pos.z - b.pos.z) > 1.7 || b.pos.y > o.col.y1 - 0.04 || b.pos.y + (b.down ? b.r * 2 : b.h) < o.col.y0 + 0.02) continue;
        const A = Z.Contact.away(o.col, b.pos.x, b.pos.z, b.r); if (A.d <= 0) continue;
        const ax0 = A.x, az0 = A.z, rx = b.vel.x + (b.down ? Math.cos(b.yaw) * b.rollV : 0) - o.vel.x, rz = b.vel.z - (b.down ? Math.sin(b.yaw) * b.rollV : 0) - o.vel.z, vn = rx * ax0 + rz * az0, sh = o.mass / (o.mass + b.mass);
        b.pos.x += ax0 * A.d * sh; b.pos.z += az0 * A.d * sh;
        if (vn < -0.15) {
          const j = -1.25 * vn / (1 / b.mass + 1 / o.mass), hy = Math.min(b.pos.y + (b.down ? b.r : b.h * 0.7), o.col.y1);
          b.vel.x += ax0 * j / b.mass; b.vel.z += az0 * j / b.mass; if (b.down) b.rollV += (ax0 * Math.cos(b.yaw) - az0 * Math.sin(b.yaw)) * j / b.mass * 0.7;
          PH.impulse(o, _a.set(-ax0 * j, 0, -az0 * j), _b.set(o.pos.x, hy, o.pos.z));
          if (vn < -1.5) Z.Audio && Z.Audio.impact && Z.Audio.impact(b.pos, 'metal');
        }
      }
      // keep out of walls and other colliders
      b.col.off = true; const hit = W.pushOut(b.pos, b.r, b.pos.y, b.down ? b.r * 2 : b.h, 0.05); b.col.off = false;
      if (hit) { b.vel.x *= -0.3; b.vel.z *= -0.3; b.rollV *= -0.4; }
      // collider follows the body (switches to exact rotated OBB covering full length when knocked over!)
      const top0 = b.col.y1, stirred = b.tiltV || Math.hypot(b.pos.x - b.col.x, b.pos.z - b.col.z) > 1e-3; W.removeCol(b.col);
      W.addCol(solidOf(b));
      // what stood on it finds out
      if (stirred) for (const o of PH.bodies) if (o !== b && o.sleep > 0 && Math.abs(o.pos.y - top0) < 0.08 && Math.abs(o.pos.x - b.pos.x) < b.r + 0.7 && Math.abs(o.pos.z - b.pos.z) < b.r + 0.7) o.sleep = 0;
      // pose (mesh origin is the bottom centre of the prop)
      if (!b.down) {
        ax.set(Math.cos(b.tiltDir), 0, -Math.sin(b.tiltDir));
        tq.setFromAxisAngle(ax, b.tilt); yq.setFromAxisAngle(UP, b.yaw);
        b.mesh.quaternion.copy(tq).multiply(yq);
        b.mesh.position.set(b.pos.x, b.pos.y + Math.sin(b.tilt) * b.r, b.pos.z);
      } else {
        yq.setFromAxisAngle(UP, b.yaw); tq.setFromAxisAngle(ax.set(0, 0, 1), Math.PI / 2); _q.setFromAxisAngle(ax.set(0, 1, 0), b.roll);
        b.mesh.quaternion.copy(yq).multiply(tq).multiply(_q);
        _v.set(0, 1, 0).applyQuaternion(b.mesh.quaternion);
        b.mesh.position.set(b.pos.x, b.pos.y + b.r, b.pos.z).addScaledVector(_v, -b.h * 0.5);
      }
      const moving = b.vel.lengthSq() + b.tiltV * b.tiltV + b.rollV * b.rollV;
      if (moving < 0.002 && (b.tilt === 0 || b.down)) b.sleep += dt; else b.sleep = 0;
      if (b.sleep > 1.5 && Z.Batch) { b.mesh.updateMatrixWorld(true); Z.Batch.shelve(W.chunkAt(b.pos.x, b.pos.z) === b.chunk ? b.chunk : null, b.mesh, b.pos.x, b.pos.y, b.pos.z); } // at rest: back on a shelf
    }
  }

  // ---------------------------------------------------------------- explosions
  PH.explode = (pos, radius, dmg, opts = {}) => {
    const game = Z.Game;
    Z.FX && Z.FX.explosion(pos, radius, opts);
    Z.Audio && Z.Audio.boom(pos, radius);
    // zombies
    if (Z.Zombies) for (const zb of Z.Zombies.list.slice()) {
      const d = zb.pos.distanceTo(pos); if (d > radius) continue;
      const k = 1 - d / radius;
      const imp = _a.subVectors(zb.pos, pos).setY(0).normalize().multiplyScalar(9 * k).setY(5 * k + 2);
      if (game) game.damageZombie(zb, dmg * (0.3 + k * 0.7), null, opts.src === 'player' ? 'blast' : 'blast', imp.clone().multiplyScalar(1.4), pos);
      if (opts.fire && zb.alive) zb.burn = Math.max(zb.burn, 3 * k);
    }
    // corpses get thrown
    if (Z.Zombies) for (const rd of Z.Zombies.corpses) { const d = rd.pts[0].p.distanceTo(pos); if (d < radius * 1.2) Z.Zombies.explodeCorpse(rd, _a.subVectors(rd.pts[0].p, pos).normalize().multiplyScalar(8 * (1 - d / (radius * 1.2))).setY(6)); }
    Z.Litter && Z.Litter.explode(pos, radius);
    // props
    for (const b of PH.bodies) {
      if (b.gone) continue;
      const d = b.pos.distanceTo(pos); if (d > radius * 1.3) continue;
      const k = 1 - d / (radius * 1.3);
      PH.impulse(b, _a.subVectors(b.pos, pos).normalize().multiplyScalar(b.mass * 9 * k).setY(b.mass * 4 * k), pos);
      if (b.kind === 'gascan') setTimeout(() => PH.damage(b, 100), 120 + Math.random() * 200); else if (b.small && SMALL[b.kind].hp) PH.damage(b, dmg * k * 0.6);
    }
    // environment destruction, player base fortifications & vehicle blast damage
    if (Z.Destruct) Z.Destruct.explode(pos, radius, dmg);
    if (Z.Base && Z.Base.list) {
      const srcMul = opts.src === 'player' ? 0.35 : 1.0;
      const tierRes = [1.15, 0.72, 0.44, 0.24];
      for (const s of Z.Base.list.slice()) {
        const d = Math.hypot(s.x - pos.x, s.z - pos.z);
        if (d > radius * 1.35 || Math.abs((s.y + (s.def.h || 1) * 0.5) - pos.y) > radius + 2.5) continue;
        const k = clamp(1 - d / (radius * 1.35), 0.15, 1);
        Z.Base.damage(s, dmg * k * srcMul * (tierRes[s.tier || 0] || 0.7));
      }
    }
    if (Z.Vehicles) {
      for (const v of Z.Vehicles.list.slice()) {
        if (!v.alive) continue;
        const d = v.pos.distanceTo(pos); if (d > radius * 1.4) continue;
        Z.Vehicles.damage(v, dmg * (1 - d / (radius * 1.4)) * 0.9);
      }
    }
    if (Z.NPCs && Z.NPCs.units) {
      for (const r of Z.NPCs.units.slice()) {
        if (!r.alive) continue;
        const d = r.pos.distanceTo(pos); if (d > radius * 1.3) continue;
        Z.NPCs.damageUnit(r, dmg * (1 - d / (radius * 1.3)), _a.subVectors(r.pos, pos).normalize(), {
          head: false, kind: opts.fire ? 'fire' : 'blast', point: r.pos.clone(), G: game, srcFaction: opts.src || 'player',
        });
      }
    }
    // the player (Upgrade #12 shockwave refraction ring + Upgrade #15 concussion audio ducking!)
    if (game && game.P && !game.P.dead) {
      const d = game.P.pos.distanceTo(pos);
      if (d < radius * 2.6) {
        const wk = clamp(1 - d / (radius * 2.6), 0.14, 1.0);
        game.blastWave = Math.max(game.blastWave || 0, wk);
      }
      if (d < radius * 1.25 && Z.Audio && Z.Audio.concussion) {
        Z.Audio.concussion(clamp(1 - d / (radius * 1.25), 0.2, 1.0));
      }
      if (d < radius) { const k = 1 - d / radius; game.hurtPlayer(dmg * 0.35 * k * (opts.src === 'player' ? 0.5 : 1), pos, 'blast'); game.P.vel.addScaledVector(_a.subVectors(game.P.pos, pos).normalize(), 7 * k); game.shake(0.8 * k); }
      else if (d < radius * 4) game.shake(0.3 * (1 - d / (radius * 4)));
    }
    if (game) game.noise = Math.max(game.noise || 0, 1);
    if (Z.Eco && Z.Eco.emitHeat) Z.Eco.emitHeat(pos, Math.max(54, radius * 11), 1.85, 'explosion', opts.src || 'player');
    else if (Z.Zombies && Z.Zombies.notifySound) Z.Zombies.notifySound(pos, Math.max(45, radius * 10), 1.4);
  };

  // ---------------------------------------------------------------- bullets: drop, travel time, penetration
  // A shot is simulated as short segments each frame. It is tested against zombies first, then the world.
  // Thin materials (wood, glass, plaster, cloth) are shot through with reduced damage; metal and stone stop it.
  const PEN = { glass: 0.95, wood: 0.55, plaster: 0.6, cloth: 0.85, flesh: 0.6, metal: 0.15, stone: 0, brick: 0, concrete: 0, dirt: 0, asphalt: 0 };
  PH.PEN = PEN;
  PH.fire = (o, dir, w, opts = {}) => {
    PH.shots.push({ pos: o.clone(), vel: dir.clone().multiplyScalar(w.vel), dmg: w.dmg * (opts.dmgMul || 1), pen: w.pen, range: w.range, travelled: 0, hitSet: new Set(), w, tracer: opts.tracer, life: 3, falloff: w.falloff, first: true, kind: w.kind });
  };
  const seg = new Z.M.Vector3(), dirN = new Z.M.Vector3(), _from = new Z.M.Vector3(), _hp = new Z.M.Vector3(), _refl = new Z.M.Vector3();
  const _ricCol = new Z.M.Color(1.0, 0.85, 0.42);
  function updateShots(dt) {
    const W = Z.World, game = Z.Game;
    for (let i = PH.shots.length - 1; i >= 0; i--) {
      const s = PH.shots[i];
      s.life -= dt;
      const sub = s.first ? 2 : 1; s.first = false;
      let alive = s.life > 0 && s.dmg > 2;
      for (let k = 0; k < sub && alive; k++) {
        const h = dt / sub;
        s.vel.y -= G * h * (s.w.dropMul || 1);
        seg.copy(s.vel).multiplyScalar(h);
        let len = seg.length(); if (len < 1e-6) { alive = false; break; }
        dirN.copy(seg).divideScalar(len);
        _from.copy(s.pos);
        // zombies along the segment (can hit several when penetrating)
        let zt = Infinity, zh = null;
        if (Z.Zombies) { zh = Z.Zombies.rayHit(_from, dirN, len, s.hitSet); if (zh) zt = zh.t; }
        let pt = Infinity, ph = null;
        if (Z.POIs && Z.POIs.rayHit) { ph = Z.POIs.rayHit(_from, dirN, len); if (ph) pt = ph.t; }
        let nt = Infinity, nh = null;
        if (Z.NPCs && Z.NPCs.rayHit) { nh = Z.NPCs.rayHit(_from, dirN, len); if (nh) nt = nh.t; }
        const wh = W.ray(_from, dirN, len);
        const wt = wh ? wh.t : Infinity;
        if (Z.Litter && Z.Litter.list.length) Z.Litter.ray(_from, dirN, Math.min(len, wt, zt), s.w.force || 30, s.litHit || (s.litHit = new Set()));
        if (nh && nt < zt && nt < pt && nt < wt) {
          nh.kind = (s.w && s.w.kind === 'fire') ? 'fire' : (nh.region === 'head' ? 'head' : 'bullet');
          Z.NPCs.damageRaider(nh, s.dmg, dirN, game);
          alive = false; s.pos.copy(nh.point); break;
        }
        if (ph && pt < zt && pt < wt) {
          Z.POIs.damageTarget(ph, s.dmg, dirN, game);
          alive = false; s.pos.copy(ph.point); break;
        }
        if (zh && zt < wt) {
          s.hitSet.add(zh.zb);
          const falloff = s.travelled + zt > s.range ? clamp(1 - (s.travelled + zt - s.range) / (s.range * 1.5), s.w.minFall || 0.35, 1) : 1;
          game && game.hitZombie(zh, s.dmg * falloff, dirN, s);
          s.dmg *= (s.pen > 0 ? PEN.flesh * Math.min(1, s.pen) : 0);
          if (s.pen <= 0) { alive = false; s.pos.addScaledVector(dirN, zt); break; }
          s.pen -= 0.5;
          // continue from just past the hit this frame
          s.pos.addScaledVector(dirN, zt + 0.25); s.travelled += zt + 0.25;
          k--; if (s.hitSet.size > 6) alive = false; continue;
        }
        if (wh) {
          _hp.copy(_from).addScaledVector(dirN, wt);
          const mat = wh.mat;
          if (wh.col && wh.col.debris && Z.Frac) Z.Frac.shot(wh.col.debris, s.dmg, _hp, dirN);
          if (wh.col && wh.col.body) { const b = wh.col.body; PH.impulse(b, _v.copy(dirN).multiplyScalar(s.w.force || 30), _hp); PH.damage(b, s.dmg, _hp); }
          if (wh.col && wh.col.destruct && Z.Destruct) Z.Destruct.damage(wh.col.destruct, s.dmg, _hp, dirN, { player: !(s.w && s.w.turret), by: Z.Grit.gun(s.w) }); else if (wh.col && mat === 'glass' && Z.Glass && Z.Glass.hit(wh.col, _hp, dirN)); else if (wh.col && Z.Frac && Z.Frac.loose(wh.col)) Z.Frac.knock(wh.col, s.dmg * Z.Grit.k(Z.Grit.matOf(mat), Z.Grit.gun(s.w)), _hp, dirN, {}); else if (wh.col && wh.col.bit && Z.Destruct) Z.Destruct.hitBit(wh.col.bit, s.dmg, _hp, dirN, { player: !(s.w && s.w.turret), by: Z.Grit.gun(s.w) });
          if (wh.col && wh.col.vehicle && Z.Vehicles) Z.Vehicles.damage(wh.col.vehicle, s.dmg * 0.55);
          Z.FX && Z.FX.impact(_hp, wh.normal, mat, s.w);
          Z.Audio && Z.Audio.impact(_hp, mat);
          // True Ballistic Ricochet on shallow grazing angles against steel / concrete / stone / brick
          const incidence = Math.abs(dirN.dot(wh.normal));
          if (!s.ricocheted && (mat === 'metal' || mat === 'concrete' || mat === 'stone' || mat === 'brick') && incidence < 0.38 && s.dmg > 14) {
            s.ricocheted = true;
            _refl.copy(dirN).addScaledVector(wh.normal, -2 * dirN.dot(wh.normal)).normalize();
            const spd = s.vel.length() * 0.62;
            s.vel.copy(_refl).multiplyScalar(spd);
            s.dmg *= 0.48;
            s.pos.copy(_hp).addScaledVector(wh.normal, 0.04);
            s.travelled += wt;
            s.tracer = true;
            Z.FX && Z.FX.sparkle && Z.FX.sparkle(_hp, _ricCol, 6);
            Z.Audio && Z.Audio.ricochet && Z.Audio.ricochet(_hp);
            continue;
          }
          // Round 14: how much comes out the other side goes by what it is made of and how much of it lies along the shot
          const th = Z.Contact.pierce(wh.col, mat, _from.copy(_hp), dirN, s.pen);
          if (th.keep > 0.06 && (s.thru = (s.thru || 0) + 1) < 14) {
            const out = th.len + 0.02; s.dmg *= th.keep; s.pen *= th.keep; s.vel.multiplyScalar(0.55 + 0.45 * th.keep);
            s.pos.copy(_hp).addScaledVector(dirN, out); s.travelled += wt + out;
            Z.FX && Z.FX.impact(s.pos, _v.copy(dirN), mat, s.w, true);
            k--; if (s.dmg <= 2) alive = false; continue;
          }
          alive = false; s.pos.copy(_hp); break;
        }
        s.pos.add(seg); s.travelled += len;
        if (s.travelled > s.range * 4) alive = false;
      }
      if (s.tracer) Z.FX && Z.FX.tracer(s, alive);
      if (!alive) PH.shots.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------- thrown objects (grenades)
  PH.throwables = [];
  PH.throw = (pos, vel, fuse, onBoom, o = {}) => {
    const m = Z.Guns.thrownModel(o.kind || 'pipe'); Z.World.scene.add(m); m.position.copy(pos);
    const sp = Math.hypot(vel.x, vel.z) || 1; // it tumbles end over end the way it was thrown
    const t = { pos: pos.clone(), vel: vel.clone(), fuse, onBoom, m, breaks: o.breaks, w: new Z.M.Vector3(-vel.z / sp * -9, (Math.random() - 0.5) * 5, -vel.x / sp * 9), q: new Z.M.Quaternion(), still: 0 };
    PH.throwables.push(t); return t;
  };
  const _dq = new Z.M.Quaternion(), _ax = new Z.M.Vector3();
  // turning: free in the air; on the ground it takes the spin of rolling and falls flat on its side
  function spinThrown(t, dt, onGround) {
    if (onGround) {
      const f = 1 - Math.exp(-14 * dt), R = 0.027; _ax.set(0, 1, 0).applyQuaternion(t.q);
      t.w.x += (clamp(t.vel.z / R, -26, 26) - t.w.x) * f; t.w.z += (clamp(-t.vel.x / R, -26, 26) - t.w.z) * f; t.w.y *= 1 - f;
      // a pipe rolls about its own length only: the rest of the spin turns it across the way it goes, and it lies down
      const l = Math.hypot(_ax.x, _ax.z); if (l > 1e-3) { const hx = _ax.x / l, hz = _ax.z / l, along = t.w.x * hx + t.w.z * hz; t.w.x = along * hx; t.w.z = along * hz; const tip = _ax.y * 9; t.w.x += -hz * -tip; t.w.z += -hx * tip; }
    }
    const s = t.w.length(); if (s > 1e-3) { _dq.setFromAxisAngle(_ax.copy(t.w).divideScalar(s), s * dt); t.q.premultiply(_dq).normalize(); }
    t.m.quaternion.copy(t.q);
  }
  function updateThrown(dt) {
    const W = Z.World;
    for (let i = PH.throwables.length - 1; i >= 0; i--) {
      const t = PH.throwables[i];
      t.fuse -= dt; t.vel.y -= G * dt;
      // Continuous ray-swept bounce so fast grenades NEVER tunnel through thin 0.26m walls or stairs!
      const step = _v.copy(t.vel).multiplyScalar(dt);
      const len = step.length();
      if (len > 1e-4) {
        const dir = _a.copy(step).divideScalar(len);
        const hit = W.ray(t.pos, dir, len + 0.06);
        if (hit && hit.t <= len + 0.06) {
          const hitDist = Math.max(0, hit.t - 0.06);
          t.pos.addScaledVector(dir, hitDist);
          const vn = t.vel.dot(hit.normal);
          if (vn < -1 && hit.col && hit.col.body) PH.impulse(hit.col.body, _b.copy(hit.normal).multiplyScalar(vn * 0.6), t.pos);
          if (t.breaks && vn < -3) t.fuse = 0; // a bottle doesn't bounce
          if (vn < 0) {
            t.w.multiplyScalar(0.5).add(_ax.set((Math.random() - 0.5), (Math.random() - 0.5) * 0.5, (Math.random() - 0.5)).multiplyScalar(-vn * 1.6));
            const bounce = hit.normal.y > 0.65 ? 0.36 : 0.48;
            t.vel.addScaledVector(hit.normal, -(1 + bounce) * vn);
            if (hit.normal.y > 0.65) { t.vel.x *= 0.68; t.vel.z *= 0.68; }
            else { t.vel.multiplyScalar(0.75); }
            if (Math.abs(vn) > 1.2) Z.Audio && Z.Audio.thud(t.pos, 0.28);
          }
          t.pos.addScaledVector(hit.normal, 0.02);
        } else {
          t.pos.add(step);
        }
      }
      // off a body that is standing there, or a barrel, which gets its share of the knock
      if (t.hitT > 0) t.hitT -= dt; else if (Z.Zombies) for (const zb of Z.Zombies.list) {
        const ex = t.pos.x - zb.pos.x, ez = t.pos.z - zb.pos.z, d = Math.hypot(ex, ez), h = t.pos.y - zb.pos.y; if (d > (zb.base.heavy ? 0.55 : 0.36) || h < 0 || h > 1.85) continue;
        const nx = d > 1e-3 ? ex / d : 1, nz = d > 1e-3 ? ez / d : 0, vn = t.vel.x * nx + t.vel.z * nz; if (vn >= 0) continue;
        t.vel.x -= 1.25 * vn * nx; t.vel.z -= 1.25 * vn * nz; t.vel.x *= 0.7; t.vel.z *= 0.7; t.hitT = 0.08; Z.Audio && Z.Audio.thud(t.pos, 0.3); break;
      }
      const gy = W.groundAt(t.pos.x, t.pos.z, t.pos.y + 0.15);
      if (t.pos.y < gy + 0.06) {
        t.pos.y = gy + 0.06;
        if (t.breaks && t.vel.y < -3) t.fuse = 0;
        const hard = t.vel.y < -0.8; if (hard) { Z.Audio && Z.Audio.thud(t.pos, 0.24); t.w.multiplyScalar(0.6).add(_ax.set((Math.random() - 0.5), (Math.random() - 0.5) * 0.5, (Math.random() - 0.5)).multiplyScalar(-t.vel.y * 1.6)); }
        t.vel.y = hard ? Math.abs(t.vel.y) * 0.34 : 0;
        if (hard) { t.vel.x *= 0.66; t.vel.z *= 0.66; } else { // rolling: it slows by itself and runs down a slope
          const e = 0.25, sx = (W.groundAt(t.pos.x + e, t.pos.z, t.pos.y + 0.2) - W.groundAt(t.pos.x - e, t.pos.z, t.pos.y + 0.2)) / (2 * e), sz = (W.groundAt(t.pos.x, t.pos.z + e, t.pos.y + 0.2) - W.groundAt(t.pos.x, t.pos.z - e, t.pos.y + 0.2)) / (2 * e);
          if (Math.abs(sx) < 1.2 && Math.abs(sz) < 1.2) { t.vel.x -= sx * 5 * dt; t.vel.z -= sz * 5 * dt; } const k = Math.exp(-2.6 * dt); t.vel.x *= k; t.vel.z *= k; if (Math.hypot(sx, sz) < 0.12 && Math.hypot(t.vel.x, t.vel.z) < 0.12) t.vel.x = t.vel.z = 0;
        }
        t.low = true;
      } else if (t.pos.y > gy + 0.09) t.low = false;
      if (W.pushOut(t.pos, 0.06, t.pos.y - 0.06, 0.12, 0.0)) { t.vel.x *= -0.35; t.vel.z *= -0.35; }
      t.m.position.copy(t.pos); if (t.low) t.m.position.y -= 0.03; spinThrown(t, dt, t.low);
      if (t.fuse <= 0) { W.scene.remove(t.m); PH.throwables.splice(i, 1); t.onBoom(t.pos); }
    }
  }

  // wake every sleeping thing in a column (the table under it broke, a blast went off next to it)
  PH.wakeNear = (x, z, r, y0 = -1e9, y1 = 1e9) => {
    if (Z.Stations && Z.Stations.wakeNear) Z.Stations.wakeNear(x, z, r, y0, y1);
    for (const b of PH.bodies) if (!b.gone && Math.abs(b.pos.x - x) < r && Math.abs(b.pos.z - z) < r && b.pos.y >= y0 - 0.1 && b.pos.y <= y1) { b.sleep = 0; b.vel.y = Math.max(b.vel.y, 0.05); }
  };
  // the nearest small thing worth taking, in front of you and within reach
  PH.nearestPickup = (P) => {
    let best = null, bd = 1.7;
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), eye = P.pos.y + 1.5;
    for (const b of PH.bodies) {
      if (b.gone || !b.small || !b.item) continue;
      const dx = b.pos.x - P.pos.x, dz = b.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > bd || b.pos.y > eye + 0.3 || b.pos.y < P.pos.y - 0.6) continue;
      if (d > 0.4 && (dx * fx + dz * fz) / d < 0.35) continue;
      best = b; bd = d;
    }
    return best;
  };
  PH.take = (b) => {
    if (!b || b.gone) return null;
    b.gone = true; Z.World.scene.remove(b.mesh); Z.disposeObj(b.mesh); Z.World.removeCol(b.col);
    const it = b.item; b.item = null; return it;
  };

  PH.update = (dt, P) => { updateBodies(dt, P); updateShots(dt); updateThrown(dt); Z.Litter && Z.Litter.update(dt, P); };
  PH.clear = () => { PH.shots.length = 0; for (const t of PH.throwables) Z.World.scene.remove(t.m); PH.throwables.length = 0; };
})();
