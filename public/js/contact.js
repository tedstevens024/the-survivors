// Round 14: how solid things meet. Moving without passing through anything however fast, the push of bodies against each
// other by weight, slopes too steep to stand on, bodies and loose things that rest on one another, how a car glances
// off or stops dead and turns as it does, and how much wall a bullet has to go through.
(() => {
  const Z = window.Z, C = (Z.Contact = {}), W = () => Z.World;
  const hypot = Math.hypot, min = Math.min, max = Math.max, clamp = (v, a, b) => max(a, min(b, v));

  // ---- moving: in steps shorter than the body is thick, pushed out of what it meets after each, so nothing is skipped.
  // Returns true on contact; C.n is then the way it was pushed (x, z).
  C.n = { x: 0, z: 0 };
  C.move = (p, dx, dz, rad, y, h = 1.6, stepTol = 0.35) => {
    const w = W(), d = hypot(dx, dz), n = max(1, min(24, Math.ceil(d / max(0.04, rad * 0.55)))); let hit = false, nx = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      p.x += dx / n; p.z += dz / n; const bx = p.x, bz = p.z;
      if (w.pushOut(p, rad, y, h, stepTol)) { hit = true; const ex = p.x - bx, ez = p.z - bz, l = hypot(ex, ez); if (l > 1e-6) { nx += ex / l; nz += ez / l; const into = (dx * ex + dz * ez) / l; if (into < 0) { dx -= ex / l * into; dz -= ez / l * into; } } } // slide along what is left
    }
    const l = hypot(nx, nz) || 1; C.n.x = nx / l; C.n.z = nz / l; return hit;
  };

  // ---- slopes. Bare ground steeper than about 50 degrees can't be stood on: feet slip, and walking up it fails.
  const STEEP = 0.64, N = new Z.M.Vector3();
  C.slope = (x, z, y) => { const w = W(), h = w.heightAt(x, z); if (Math.abs(h - y) > 0.12) return null; w.normalAt(x, z, N); return N.y < STEEP ? N : null; }; // null on floors, steps and in the air
  C.slip = (pos, vel, dt) => { const n = C.slope(pos.x, pos.z, pos.y); if (!n) return false; const l = hypot(n.x, n.z) || 1, gx = n.x / l, gz = n.z / l, up = vel.x * gx + vel.z * gz; if (up < 0) { vel.x -= gx * up; vel.z -= gz * up; } const a = 14 * (STEEP + 0.12 - n.y) / STEEP * dt * 4; vel.x += gx * a; vel.z += gz * a; return true; };

  // ---- crowds: everyone is a disc with a weight. Two passes part any that overlap, the light one giving way more; a wall
  // behind somebody holds them. The player is pushed by a crowd too, but never faster than they could step back.
  const KG = { player: 85, zombie: 75, heavy: 190, boss: 420, npc: 82 }, grid = new Map(), LIST = [];
  C.KG = KG;
  C.crowd = (dt, P, zombies, people, opts = {}) => {
    const w = W(); LIST.length = 0; grid.clear();
    for (const z of zombies) if (z.alive && !z.climbing && !(z.rag) && !(z.rise > 0.6)) LIST.push({ o: z, p: z.pos, r: z.base.heavy ? 0.5 : 0.32, m: z.type === 'boss' || z.type === 'apex' ? KG.boss : z.base.heavy ? KG.heavy : KG.zombie, k: 0, sx: 0, sz: 0 });
    if (people) for (const u of people) if (u.alive !== false && !u.down && u.pos) LIST.push({ o: u, p: u.pos, r: 0.34, m: u.fix ? 1e6 : KG.npc, k: 1, sx: 0, sz: 0 }); // (someone sitting or asleep stays put)
    let me = null; if (P && !P.dead && !opts.driving) { me = { o: P, p: P.pos, r: 0.34, m: KG.player * (P.crouch > 0.5 ? 1.25 : 1), k: 2, sx: 0, sz: 0 }; LIST.push(me); }
    if (LIST.length < 2) return 0;
    const key = (x, z) => Math.floor(x / 1.2) * 73856093 ^ Math.floor(z / 1.2) * 19349663; let met = 0;
    for (const a of LIST) { const k = key(a.p.x, a.p.z); let g = grid.get(k); if (!g) grid.set(k, (g = [])); g.push(a); a.x0 = a.p.x; a.z0 = a.p.z; }
    for (let pass = 0; pass < 2; pass++) { for (const a of LIST) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const g = grid.get(key(a.x0 + i * 1.2, a.z0 + j * 1.2)); if (!g) continue;
      for (const b of g) { if (b === a) continue;
        if (a.k > b.k || (a.k === b.k && a.p.x + a.p.z * 1.37 > b.p.x + b.p.z * 1.37)) continue; // each pair once
        const dy = a.p.y - b.p.y; if (dy > 1.4 || dy < -1.4) continue; let dx = b.p.x - a.p.x, dz = b.p.z - a.p.z, d = hypot(dx, dz); const R = a.r + b.r; if (d >= R) continue;
        if (d < 1e-4) { dx = Math.sin(a.x0 * 91.7 + b.z0 * 37.1); dz = Math.cos(a.x0 * 91.7 + b.z0 * 37.1); d = hypot(dx, dz) || 1; } dx /= d; dz /= d; if (!pass) met++;
        const over = min(R - (d === 1 ? 0 : d), 0.25) * 0.55, wa = b.m / (a.m + b.m), wb = 1 - wa; a.sx -= dx * over * wa; a.sz -= dz * over * wa; b.sx += dx * over * wb; b.sz += dz * over * wb;
        if (pass === 1) continue; // speeds even out along the line between them
        const va = a.o.vel, vb = b.o.vel; if (va && vb) { const vn = (vb.x - va.x) * dx + (vb.z - va.z) * dz; if (vn < 0) { const j2 = -vn / (1 / a.m + 1 / b.m) * 0.7; va.x -= dx * j2 / a.m; va.z -= dz * j2 / a.m; vb.x += dx * j2 / b.m; vb.z += dz * j2 / b.m; if (b.k === 2 && a.k === 0 && P.sprinting && a.m < 100 && -vn > 4.5) { a.o.stumbleT = max(a.o.stumbleT || 0, 0.6); a.o.shoved = 0.3; } } }
      }
    }
      for (const a of LIST) { if (a.m > 1e5) { a.sx = a.sz = 0; continue; } const lim = (a.k === 2 ? 1.7 : 3.2) * dt, l = hypot(a.sx, a.sz); if (l > 1e-6) { const s = min(1, lim / l); C.move(a.p, a.sx * s, a.sz * s, a.r, a.p.y, 1.5); a.sx = a.sz = 0; } }
    }
    return met;
  };

  // ---- limp bodies: where two lie in the same place the later one lies on top. Points are balls of the thickness of
  // that part of a body; a body at rest is only moved if something heavy lands on it.
  const THICK = [0.13, 0.15, 0.11, 0.09, 0.06, 0.05, 0.09, 0.06, 0.05, 0.10, 0.07, 0.06, 0.10, 0.07, 0.06];
  C.THICK = THICK;
  C.pile = (rd, others) => {
    const A = rd.pts, ax = A[0].p.x, ay = A[0].p.y, az = A[0].p.z; let met = 0;
    for (const o of others) { if (o === rd || !o.pts || o.fade || o.t < rd.t) continue; const B = o.pts, bx = B[0].p.x - ax, bz = B[0].p.z - az; if (bx * bx + bz * bz > 4.4 || Math.abs(B[0].p.y - ay) > 1.6) continue; const still = o.sleep > 1.2;
      for (let i = 0; i < A.length; i++) { const p = A[i].p, po = A[i].o; for (let j = 0; j < B.length; j++) {
        const q = B[j].p, qo = B[j].o, R = (THICK[i] + THICK[j]) * 0.9, dx = p.x - q.x, dy = p.y - q.y, dz = p.z - q.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R) continue; met++;
        // apart, more upward than sideways, so one ends on top; both keep the speed they had, less what went into the blow
        const d = Math.sqrt(d2) || 1e-4, over = R - d, w = still ? 0.8 : 0.4, ny = max(dy / d, -0.3) + 0.6, l = hypot(dx / d, ny, dz / d) || 1, mx = dx / d / l * over * w, my = ny / l * over * w, mz = dz / d / l * over * w;
        p.x += mx; p.y += my; p.z += mz; po.x += mx * 0.9; po.y += my * 0.9; po.z += mz * 0.9; if (po.y > p.y) po.y += (p.y - po.y) * 0.6; po.x += (p.x - po.x) * 0.5; po.z += (p.z - po.z) * 0.5;
        if (!still) { q.x -= mx; q.z -= mz; qo.x -= mx * 0.9; qo.z -= mz * 0.9; } } } }
    return met;
  };
  // someone walks, or a car drives, through a body on the ground: it gives and is shoved along
  C.nudge = (rd, x, z, y, vx, vz, r, k = 0.35, dt = 1 / 60) => { let any = false; dt = rd.h || dt; for (const q of rd.pts) { const dx = q.p.x - x, dz = q.p.z - z, d = hypot(dx, dz); if (d > r || q.p.y - y > 0.7 || q.p.y - y < -0.4) continue; const s = hypot(vx, vz), f = (1 - d / r) * k; if (s < 0.4) continue; q.o.x -= (vx * f + (d > 0.01 ? dx / d : 0) * s * f * 0.4) * dt; q.o.z -= (vz * f + (d > 0.01 ? dz / d : 0) * s * f * 0.4) * dt; any = true; } if (any) rd.sleep = 0; return any; };

  // ---- cars. The way out of what was hit, seen from a point px, pz: unit vector and depth
  C.away = (col, px, pz, r) => {
    let dx, dz, d; const O = C._o; if (col.t === 'c') { dx = px - col.x; dz = pz - col.z; d = hypot(dx, dz) || 1e-4; O.x = dx / d; O.z = dz / d; O.d = col.r + r - d; return O; }
    if (col.t === 'obb') { const ex = px - col.x, ez = pz - col.z, lx = ex * col.cos - ez * col.sin, lz = ex * col.sin + ez * col.cos, qx = clamp(lx, -col.hx, col.hx), qz = clamp(lz, -col.hz, col.hz); dx = lx - qx; dz = lz - qz; d = hypot(dx, dz); if (d < 1e-4) { const a = col.hx - Math.abs(lx), b = col.hz - Math.abs(lz); if (a < b) { dx = Math.sign(lx) || 1; dz = 0; d = -a; } else { dx = 0; dz = Math.sign(lz) || 1; d = -b; } } else { dx /= d; dz /= d; } O.x = dx * col.cos + dz * col.sin; O.z = -dx * col.sin + dz * col.cos; O.d = r - d; return O; }
    const qx = clamp(px, col.x0, col.x1), qz = clamp(pz, col.z0, col.z1); dx = px - qx; dz = pz - qz; d = hypot(dx, dz); if (d < 1e-4) { const a = px - col.x0, b = col.x1 - px, c = pz - col.z0, e = col.z1 - pz, m = min(a, b, c, e); O.x = m === a ? -1 : m === b ? 1 : 0; O.z = m === c ? -1 : m === e ? 1 : 0; if (O.x) O.z = 0; O.d = r + m; return O; } O.x = dx / d; O.z = dz / d; O.d = r - d; return O;
  };
  C._o = { x: 0, z: 0, d: 0 };
  // One blow at a point (rx, rz from the car's middle) along n: speed into it is lost or thrown back, speed along it is
  // kept but for the scrape, and a blow off the centre turns the car. b: the other car, or null for something that stands.
  // Bodies: { x, z (velocity), w (turning), m (weight), i (resistance to turning) }. Returns how hard it was, in m/s.
  C.blow = (a, rx, rz, b, sx, sz, nx, nz, bounce = 0.16, scrape = 0.35) => {
    // turning w is about +y with x forward and z to the right of it: the velocity of a point is v + w * (rz, -rx)
    const vx = a.x + a.w * rz - (b ? b.x + b.w * sz : 0), vz = a.z - a.w * rx - (b ? b.z - b.w * sx : 0), vn = vx * nx + vz * nz; if (vn >= 0) return 0;
    const ra = rz * nx - rx * nz, rb = b ? sz * nx - sx * nz : 0, inv = 1 / a.m + ra * ra / a.i + (b ? 1 / b.m + rb * rb / b.i : 0), j = -(1 + bounce) * vn / inv; const push = (o, r, j2, x, z, s) => { o.x += s * x * j2 / o.m; o.z += s * z * j2 / o.m; o.w += s * r * j2 / o.i; };
    push(a, ra, j, nx, nz, 1); if (b) push(b, rb, j, nx, nz, -1);
    const tx = -nz, tz = nx, vt = vx * tx + vz * tz, ta = rz * tx - rx * tz, tb = b ? sz * tx - sx * tz : 0, inv2 = 1 / a.m + ta * ta / a.i + (b ? 1 / b.m + tb * tb / b.i : 0), jt = clamp(-vt / inv2, -scrape * j, scrape * j); push(a, ta, jt, tx, tz, 1); if (b) push(b, tb, jt, tx, tz, -1);
    return -vn;
  };

  // ---- bullets. How much a shot loses in a metre of each stuff, against a power of one; and how thick a thing really is
  // along the shot. Things that are hollow (cars, crates, cupboards) count as their two skins.
  const DENSE = { glass: 2, cloth: 0.8, plaster: 2.4, wood: 5, flesh: 3, dirt: 9, stone: 13, brick: 12, concrete: 14, asphalt: 14, metal: 55 };
  C.DENSE = DENSE;
  const slab = (o, d, lo, hi, T) => { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) T[1] = -1; return; } let a = (lo - o) / d, b = (hi - o) / d; if (a > b) { const c = a; a = b; b = c; } if (a > T[0]) T[0] = a; if (b < T[1]) T[1] = b; }, T2 = [0, 0];
  // metres from where a shot enters a collider to where it leaves it
  C.through = (col, o, d) => {
    if (!col) return 9; T2[0] = 0; T2[1] = 40; const y0 = col.t === 'f' ? col.y - 0.25 : col.t === 'r' ? min(col.ya, col.yb) - 0.28 : col.y0, y1 = col.t === 'f' ? col.y : col.t === 'r' ? max(col.ya, col.yb) : col.y1; slab(o.y, d.y, y0, y1, T2);
    if (col.t === 'c') { const x = o.x - col.x, z = o.z - col.z, a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z, c = x * x + z * z - col.r * col.r, D = b * b - a * c; if (a > 1e-9 && D > 0) { const s = Math.sqrt(D); T2[0] = max(T2[0], (-b - s) / a); T2[1] = min(T2[1], (-b + s) / a); } }
    else if (col.hx != null) { const x = o.x - col.x, z = o.z - col.z; slab(x * col.cos - z * col.sin, d.x * col.cos - d.z * col.sin, -col.hx, col.hx, T2); slab(x * col.sin + z * col.cos, d.x * col.sin + d.z * col.cos, -col.hz, col.hz, T2); }
    else { slab(o.x, d.x, col.x0, col.x1, T2); slab(o.z, d.z, col.z0, col.z1, T2); }
    return max(0.01, T2[1] - max(0, T2[0]));
  };
  // what is left of a shot of power `pen` after a collider: { keep: 0..1, len: metres to the far side }
  const OUT = { keep: 0, len: 0 };
  C.pierce = (col, mat, o, d, pen) => {
    const len = OUT.len = C.through(col, o, d), k = col && col.destruct && col.destruct.kind; let m = mat, t = len;
    if (col && col.vehicle) { const v = col.vehicle, x = o.x + d.x * len * 0.5 - v.pos.x, z = o.z + d.z * len * 0.5 - v.pos.z, f = x * Math.cos(v.yaw) - z * Math.sin(v.yaw), eng = f > v.halfLen * 0.45 && o.y - v.pos.y < 1.0; m = 'metal'; t = eng ? 0.09 : v.kind === 'humvee' ? 0.045 : 0.014; } // two sheets of steel, or the engine
    else if (k === 'wreck') { m = 'metal'; t = 0.014; } else if (col && col.body) { m = 'metal'; t = 0.006; }
    else if (k === 'crate') { m = 'wood'; t = 0.06; } else if (k === 'furniture') { m = 'wood'; t = min(len, 0.07); } else if (k === 'wallInterior') { m = 'plaster'; t = min(len, 0.16); } else if (m === 'metal') t = min(len, 0.03); else if (m === 'glass') t = min(len, 0.02); else if (m === 'wood' && len < 0.45) t = min(len, 0.16); // boards on studs
    const loss = (DENSE[m] != null ? DENSE[m] : 8) * t / max(0.05, pen); OUT.keep = pen > 0 ? max(0, 1 - loss * 0.62) : 0; return OUT;
  };
})();
