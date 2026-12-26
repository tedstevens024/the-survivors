// Overhaul 16: loose physics litter (cans, bottles, cardboard boxes) that tumbles, rolls, settles and gets
// kicked by feet, nudged by bullets and thrown by explosions. Each piece is a small rigid body (position,
// orientation, linear and angular velocity, a box inertia tensor) that collides with the ground through a
// handful of contact points, so cans roll on their side and boxes land on a face. Pieces are drawn through
// one instanced mesh per kind, so a street full of litter costs three draw calls.
// Nothing here touches the game's shared random numbers or the world's colliders: where litter lies comes
// from the chunk's own generator (world.js), and spin comes from a small hash.
(() => {
  const Z = window.Z;
  const { clamp } = Z;
  const L = (Z.Litter = { list: [], on: true });
  const CAP = 700, G = 9.81;
  const _v = new Z.M.Vector3(), _r = new Z.M.Vector3(), _n = new Z.M.Vector3(0, 1, 0), _t = new Z.M.Vector3(), _c = new Z.M.Vector3();
  const _j = new Z.M.Vector3(), _q = new Z.M.Quaternion(), _m = new Z.M.Matrix4(), _s = new Z.M.Vector3(1, 1, 1);
  let hseed = 0x2545f491;
  const hrand = () => { hseed = Math.imul(hseed ^ (hseed >>> 15), 0x2c1b3c6d); hseed = (hseed + 0x6d2b79f5) | 0; return ((hseed ^ (hseed >>> 14)) >>> 0) / 4294967296; };

  // shapes: half extents (for inertia and walls), mass, contact points in local space, surface for sounds
  function ring(r, y, n, out) { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return out; }
  const KINDS = [
    { id: 'can', he: [0.033, 0.06, 0.033], m: 0.05, pts: ring(0.033, 0.06, 8, ring(0.033, -0.06, 8, [])), mat: 'metal', bounce: 0.3, mu: 0.45 },
    { id: 'bottle', he: [0.038, 0.14, 0.038], m: 0.35, pts: ring(0.014, 0.14, 4, ring(0.036, 0.02, 6, ring(0.037, -0.14, 8, []))), mat: 'glass', bounce: 0.25, mu: 0.35 },
    { id: 'box', he: [0.17, 0.12, 0.13], m: 0.6, pts: [], mat: 'cardboard', bounce: 0.12, mu: 0.75 },
  ];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) KINDS[2].pts.push([sx * 0.17, sy * 0.12, sz * 0.13]);
  for (const k of KINDS) {
    const [x, y, z] = k.he.map(v => v * 2);
    // inverse inertia of a solid box with those sides (diagonal, in the body's own frame)
    k.invI = [12 / (k.m * (y * y + z * z)), 12 / (k.m * (x * x + z * z)), 12 / (k.m * (x * x + y * y))];
    k.rad = Math.max(...k.he);
  }

  let meshes = null;
  function build() {
    const W = Z.World;
    const canGeo = Z.Geo.cylinder(0.033, 0.033, 0.12, 12, 1);
    // bottle: a lathe profile (base, body, shoulder, neck, lip), centred on its middle
    const bGeo = Z.Geo.lathe([[0.0, -0.14], [0.034, -0.14], [0.037, -0.13], [0.037, 0.03], [0.03, 0.07], [0.015, 0.095], [0.013, 0.13], [0.015, 0.135], [0.015, 0.14], [0.0, 0.14]], 12);
    const boxGeo = Z.Geo.box(0.34, 0.24, 0.26);
    const canMat = new THREE.MeshStandardMaterial({ color: 0x8c3a2a, roughness: 0.35, metalness: 0.85, map: W.M.barrelA && W.M.barrelA.map });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x2d5a2a, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.82 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x9c7a50, roughness: 0.92, metalness: 0 });
    canMat.name = 'litterCan'; glassMat.name = 'litterGlass'; boxMat.name = 'litterBox';
    meshes = [[canGeo, canMat], [bGeo, glassMat], [boxGeo, boxMat]].map(([g, m]) => {
      const im = new Z.S.InstancedMesh(g, m, CAP); im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
      im.userData.decor = true; W.scene.add(im); return im;
    });
  }

  // ---------------------------------------------------------------- spawning (positions come from the chunk)
  L.populateChunk = (c) => {
    if (!c.litter || !c.litter.length) return;
    if (!meshes) build();
    const W = Z.World;
    c.litterBodies = [];
    for (const d of c.litter) {
      if (L.list.length >= CAP * 3) break;
      const k = KINDS[d.kind];
      const b = { k, kind: d.kind, chunk: c, p: new Z.M.Vector3(), q: new Z.M.Quaternion(), v: new Z.M.Vector3(), w: new Z.M.Vector3(), sleep: 1, rest: 0, clinkT: 0, gone: false };
      const gy = W.groundAt(d.x, d.z);
      const lie = d.kind !== 2 && d.lie;
      // standing up, or lying on its side (cans and bottles), turned to the chunk's angle
      _q.setFromAxisAngle(_v.set(0, 1, 0), d.yaw);
      if (lie) { b.q.setFromAxisAngle(_v.set(0, 0, 1), Math.PI / 2); b.q.premultiply(_q); b.p.set(d.x, gy + k.he[0], d.z); }
      else { b.q.copy(_q); b.p.set(d.x, gy + k.he[1], d.z); }
      L.list.push(b); c.litterBodies.push(b);
    }
    L.dirty = true;
  };
  L.unloadChunk = (c) => {
    if (!c.litterBodies) return;
    for (const b of c.litterBodies) b.gone = true;
    L.list = L.list.filter(b => !b.gone); c.litterBodies = null; L.dirty = true;
  };
  L.clear = () => { L.list.length = 0; L.dirty = true; };
  L.setOn = (on) => { L.on = !!on; if (meshes) for (const m of meshes) m.visible = L.on; };

  // ---------------------------------------------------------------- forces
  const wake = (b) => { b.sleep = 0; b.rest = 0; };
  // push at a world point with an impulse (N*s)
  L.impulse = (b, imp, point) => {
    wake(b);
    b.v.addScaledVector(imp, 1 / b.k.m);
    if (point) { _r.subVectors(point, b.p); _t.crossVectors(_r, imp); applyInvI(b, _t, _t); b.w.add(_t); }
    if (b.v.lengthSq() > 400) b.v.setLength(20);
    if (b.w.lengthSq() > 900) b.w.setLength(30);
  };
  // world inverse inertia times a vector: R * diag(invI) * R^T * x
  const _qi = new Z.M.Quaternion();
  function applyInvI(b, x, out) {
    _qi.copy(b.q).invert(); out.copy(x).applyQuaternion(_qi);
    out.x *= b.k.invI[0]; out.y *= b.k.invI[1]; out.z *= b.k.invI[2];
    return out.applyQuaternion(b.q);
  }
  L.explode = (pos, radius) => {
    for (const b of L.list) {
      const d = b.p.distanceTo(pos); if (d > radius * 1.6) continue;
      const k = 1 - d / (radius * 1.6);
      _j.subVectors(b.p, pos).setY(0); if (_j.lengthSq() < 1e-6) _j.set(1, 0, 0); _j.normalize().multiplyScalar(7 * k).setY(5 * k + 1);
      _c.set(b.p.x + (hrand() - 0.5) * b.k.rad, b.p.y + (hrand() - 0.5) * b.k.rad, b.p.z + (hrand() - 0.5) * b.k.rad);
      L.impulse(b, _j.multiplyScalar(b.k.m), _c);
    }
  };
  // a bullet segment: nudge whatever it passes through (it keeps flying; litter never stops a bullet)
  L.ray = (o, dir, len, force, hitSet) => {
    for (const b of L.list) {
      if (hitSet && hitSet.has(b)) continue;
      _v.subVectors(b.p, o); const t = _v.dot(dir); if (t < 0 || t > len) continue;
      const r = b.k.rad * 1.1; if (_v.lengthSq() - t * t > r * r) continue;
      if (hitSet) hitSet.add(b);
      _c.copy(o).addScaledVector(dir, t);
      L.impulse(b, _j.copy(dir).multiplyScalar(Math.min(3, force * 0.02)).setY(Math.min(3, force * 0.02) * 0.4), _c);
      Z.FX && Z.FX.impact && Z.FX.impact(_c, _v.copy(dir).negate(), b.k.mat === 'cardboard' ? 'wood' : b.k.mat, null);
      clink(b, 1);
    }
  };

  function clink(b, k) {
    if (b.clinkT > 0 || !Z.Audio || !Z.Audio.clink) return;
    const G0 = Z.Game; if (G0 && G0.P && G0.P.pos.distanceToSquared(b.p) > 22 * 22) return;
    b.clinkT = 0.12; Z.Audio.clink(b.p, b.k.mat, clamp(k, 0.15, 1));
  }

  // ---------------------------------------------------------------- simulation
  // how each kind floats: a fraction of its size under water (empty cans and bottles high, wet cardboard lower)
  const DENS = { can: 0.35, bottle: 0.5, box: 0.6 };
  function step(b, h) {
    const W = Z.World, k = b.k;
    b.v.y -= G * h;
    // Round 9: in the river pieces bob on the surface, are slowed by the water and drift with the current
    b.floating = false;
    const wyW = W.waterAt ? W.waterAt(b.p.x, b.p.z) : null;
    if (wyW != null && b.p.y - k.rad < wyW && Z.Water) {
      const sub = Z.Water.submerged(b.p.y - k.rad, k.rad * 2, wyW);
      if (!b.wet && b.v.y < -2) Z.Water.splash(b.p, wyW, -b.v.y, 0.25);
      b.wet = true; b.floating = sub > 0.02;
      b.v.y += Z.Water.lift(b.p.y - k.rad, k.rad * 2, wyW + W.waveAt(b.p.x, b.p.z, W.time.value) * 0.6, DENS[k.id], G) * h;
      W.flowAt(b.p.x, b.p.z, _c);
      const dr = Math.min(1, h * 2 * sub);
      b.v.x += (_c.x - b.v.x) * dr; b.v.z += (_c.z - b.v.z) * dr; b.v.y *= 1 - Math.min(1, h * 7 * sub);
      b.w.multiplyScalar(1 - Math.min(1, h * 2 * sub));
    } else b.wet = false;
    b.p.addScaledVector(b.v, h);
    // orientation: q += 0.5 * (0, w) * q * h
    const wx = b.w.x, wy = b.w.y, wz = b.w.z, q = b.q;
    const qx = q.x, qy = q.y, qz = q.z, qw = q.w, hh = 0.5 * h;
    q.x += hh * (wx * qw + wy * qz - wz * qy); q.y += hh * (wy * qw + wz * qx - wx * qz);
    q.z += hh * (wz * qw + wx * qy - wy * qx); q.w += hh * (-wx * qx - wy * qy - wz * qz); q.normalize();
    // ground contacts: sequential impulses at every point under the ground
    let pen = 0, contacts = 0, hardest = 0, touching = false;
    const gy0 = W.groundAt(b.p.x, b.p.z, b.p.y + 0.3);
    for (let it = 0; it < 2; it++) {
      for (const lp of k.pts) {
        _r.set(lp[0], lp[1], lp[2]).applyQuaternion(b.q);
        const py = b.p.y + _r.y;
        const d = gy0 - py; if (d <= 0) continue;
        if (it === 0) { contacts++; if (d > pen) pen = d; }
        // velocity of that point
        _c.crossVectors(b.w, _r).add(b.v);
        const vn = _c.y;
        if (vn < 0) {
          if (it === 0 && -vn > hardest) hardest = -vn;
          // normal impulse
          _t.crossVectors(_r, _n); applyInvI(b, _t, _t); _j.crossVectors(_t, _r);
          const e = -vn > 1.2 ? k.bounce : 0;
          const jn = -(1 + e) * vn / (1 / k.m + _n.dot(_j));
          b.v.y += jn / k.m; _t.crossVectors(_r, _n).multiplyScalar(jn); applyInvI(b, _t, _t); b.w.add(_t);
          // friction against the sliding part, at most mu times the normal impulse
          _c.crossVectors(b.w, _r).add(b.v); _c.y = 0;
          const vt = _c.length();
          if (vt > 1e-4) {
            _c.divideScalar(vt);
            _t.crossVectors(_r, _c); applyInvI(b, _t, _t); _j.crossVectors(_t, _r);
            const jt = Math.min(vt / (1 / k.m + _c.dot(_j)), k.mu * jn);
            b.v.addScaledVector(_c, -jt / k.m); _t.crossVectors(_r, _c).multiplyScalar(-jt); applyInvI(b, _t, _t); b.w.add(_t);
          }
        }
      }
    }
    if (pen > 0) b.p.y += pen * 0.9;
    if (contacts) {
      b.w.multiplyScalar(1 - Math.min(1, h * (k.id === 'can' ? 0.6 : 2.5))); b.v.x *= 1 - Math.min(1, h * 0.4); b.v.z *= 1 - Math.min(1, h * 0.4);
      // rolling resistance and a little dry drag, so pieces stop on gentle slopes instead of rocking or creeping forever
      const ws = b.w.length(), rr = (k.id === 'box' ? 20 : 12) * h;
      if (ws <= rr) b.w.set(0, 0, 0); else b.w.multiplyScalar(1 - rr / ws);
      const vs = Math.hypot(b.v.x, b.v.z), fr = 0.5 * h;
      if (vs <= fr) { b.v.x = 0; b.v.z = 0; } else { b.v.x *= 1 - fr / vs; b.v.z *= 1 - fr / vs; }
    }
    if (hardest > 1.0) clink(b, hardest / 5);
    // walls, crates, cars
    _t.copy(b.p);
    if (W.pushOut(b.p, k.rad * 0.8, b.p.y - k.rad, k.rad * 2, 0.02)) {
      _t.subVectors(b.p, _t).setY(0);
      if (_t.lengthSq() > 1e-8) { _t.normalize(); const vn = b.v.dot(_t); if (vn < 0) { b.v.addScaledVector(_t, -vn * (1 + k.bounce)); if (-vn > 1) clink(b, -vn / 5); } }
    }
    // piece against piece: the lighter one gives way more, and one lying still is woken by the knock
    for (const o of L.list) {
      if (o === b || o.gone) continue; const R = (k.rad + o.k.rad) * 0.72, dx = b.p.x - o.p.x; if (dx > R || dx < -R) continue; const dz = b.p.z - o.p.z; if (dz > R || dz < -R) continue; const dy = b.p.y - o.p.y, d = Math.hypot(dx, dy, dz); if (d >= R || d < 1e-5) continue;
      const nx = dx / d, ny = dy / d, nz = dz / d, vn = (b.v.x - o.v.x) * nx + (b.v.y - o.v.y) * ny + (b.v.z - o.v.z) * nz, sh = o.k.m / (o.k.m + k.m); touching = true;
      b.p.x += nx * (R - d) * sh * 0.6; b.p.y += ny * (R - d) * sh * 0.6; b.p.z += nz * (R - d) * sh * 0.6;
      if (vn < 0) { const jn = -(1 + (vn < -1 ? k.bounce : 0)) * vn / (1 / k.m + 1 / o.k.m); b.v.x += nx * jn / k.m; b.v.y += ny * jn / k.m; b.v.z += nz * jn / k.m; if (vn < -0.25) { wake(o); o.v.x -= nx * jn / o.k.m; o.v.y -= ny * jn / o.k.m; o.v.z -= nz * jn / o.k.m; if (vn < -0.8) clink(b, -vn / 5); } }
    }
    // sleep once it has stopped
    if ((contacts || touching || (b.floating && b.v.lengthSq() < 0.004)) && b.v.lengthSq() < 0.012 && b.w.lengthSq() < 0.2) { b.rest += h; if (b.rest > 0.4) { b.sleep = 1; b.v.set(0, 0, 0); b.w.set(0, 0, 0); } }
    else b.rest = 0;
    if (b.p.y < gy0 - 2) { b.p.y = gy0 + k.he[1]; b.v.set(0, 0, 0); b.w.set(0, 0, 0); }
  }

  // feet: the player and nearby zombies kick litter they walk into
  function kick(b, px, pz, vx, vz, r) {
    const dx = b.p.x - px, dz = b.p.z - pz, d2 = dx * dx + dz * dz, s2 = vx * vx + vz * vz;
    if (d2 > r * r || s2 < 0.3) return;
    const d = Math.sqrt(d2) || 1e-3, s = Math.sqrt(s2);
    // mostly along the walker's motion, partly away from the foot, with a little lift and an off-centre hit for spin
    _j.set(vx / s * 0.7 + dx / d * 0.5, 0.35 + hrand() * 0.3, vz / s * 0.7 + dz / d * 0.5).multiplyScalar(Math.min(4, s * 0.9) * b.k.m);
    _c.set(b.p.x + (hrand() - 0.5) * b.k.rad, b.p.y - b.k.he[1] * 0.5, b.p.z + (hrand() - 0.5) * b.k.rad);
    L.impulse(b, _j, _c);
  }

  L.update = (dt, P) => {
    if (!L.list.length) return;
    const h = Math.min(dt, 1 / 30), sub = h > 1 / 50 ? 2 : 1;
    const zl = Z.Zombies ? Z.Zombies.list : [];
    let moved = false;
    for (const b of L.list) {
      b.clinkT = Math.max(0, b.clinkT - dt);
      if (P) {
        const dx = b.p.x - P.pos.x, dz = b.p.z - P.pos.z;
        if (dx * dx + dz * dz < 30 * 30) {
          if (Math.abs(P.pos.y - b.p.y) < 0.6) kick(b, P.pos.x, P.pos.z, P.vel.x, P.vel.z, 0.42 + b.k.rad);
          for (const zb of zl) if (zb.alive && Math.abs(zb.pos.y - b.p.y) < 0.6) kick(b, zb.pos.x, zb.pos.z, zb.vel.x, zb.vel.z, 0.32 + b.k.rad);
        }
      }
      if (b.sleep) continue;
      for (let i = 0; i < sub; i++) step(b, h / sub);
      moved = true;
    }
    if (moved || L.dirty) upload();
  };

  function upload() {
    L.dirty = false;
    if (!meshes) return;
    const n = [0, 0, 0];
    for (const b of L.list) {
      const i = b.kind, im = meshes[i]; if (n[i] >= CAP) continue;
      _m.compose(b.p, b.q, _s); im.setMatrixAt(n[i]++, _m);
    }
    for (let i = 0; i < 3; i++) { meshes[i].count = n[i]; meshes[i].instanceMatrix.needsUpdate = true; meshes[i].visible = L.on; }
  }
  L.KINDS = KINDS;
})();
