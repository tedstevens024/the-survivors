// Round 15 (world generator 16): what grows over and what gets left behind. Ponds in quiet fields and woods, with
// reeds, cattails and lily pads; fallen logs and thick undergrowth where the woods begin; hedgerows and old rail
// fences between fields; farm gear round the barns; junk against the walls of houses and shops; ivy climbing old
// towers. A pond is water like the river's: W.riverInfo, W.waterAt and W.heightAt answer for it, so everything that
// swims, floats, wades, splashes or keeps out of the river does the same here. All of it draws from its own random
// numbers, so older worlds stay as they were.
(() => {
  const Z = window.Z;
  const WD = (Z.Wild = {});
  const W = () => Z.World, PI = Math.PI, { clamp, lerp, smooth } = Z;
  const C = (a, b, h, n = 12) => Z.Geo.cylinder(a, b, h, n), B = (...a) => W().boxGeo(...a, 1);
  const grp = (parts) => { const g = new Z.S.Group(); for (const [geo, mat, x, y, z, rx = 0, ry = 0, rz = 0] of parts) { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); } return g; };
  let mats = null;
  WD.mats = () => mats || (mats = {
    moss: W().std({ color: Z.lc(0x46521f), roughness: 1, normalMap: Z.T.gMossN || null }), lily: W().std({ color: Z.lc(0x3a5226), roughness: 0.38, side: THREE.DoubleSide }), cat: W().std({ color: Z.lc(0x4a2f1b), roughness: 0.95 }), stem: W().std({ color: Z.lc(0x6f7a3c), roughness: 0.9 }),
    white: W().std({ color: Z.lc(0xc9c8c0), roughness: 0.45 }), bag: W().std({ color: Z.lc(0x15171a), roughness: 0.42 }), tarp: W().std({ color: Z.lc(0x2c4f78), roughness: 0.7 }), red: W().std({ color: Z.lc(0x8e2a1d), roughness: 0.75 }), bloom: W().std({ color: Z.lc(0xe6dfe0), roughness: 0.8 }),
  });

  // ---------------------------------------------------------------- ponds
  // which open, roadless block holds one: only where the land is fairly level and the river is far off
  WD.pond = (inf, hv, flat) => {
    if (hv % 100 >= (inf.biome === 'forest' ? 24 : 32)) return null;
    const r = Z.rng((hv ^ 0x90d5eed) | 0), CH = W().CH, x = inf.cx * CH + (r() - 0.5) * 6, z = inf.cz * CH + (r() - 0.5) * 6, hw = 4.1 + r() * 1.5;
    if (Math.abs(x - W().riverCenterX(z)) < 44) return null;
    let lo = 1e9, hi = -1e9; for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2, h = flat(x + Math.cos(a) * 13, z + Math.sin(a) * 13); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 2.6) return null;
    return { x, z, hw, y: (lo + hi) / 2 - 0.5, a: r() * 6.28, b: r() * 6.28 };
  };
  WD.pondDist = (p, x, z) => { const dx = x - p.x, dz = z - p.z, a = Math.atan2(dz, dx); return Math.hypot(dx, dz) / (1 + 0.1 * Math.sin(2 * a + p.a) + 0.05 * Math.sin(3 * a + p.b)); };
  function* pond(c, p, r) {
    const Wd = W(), M = Wd.M, X = WD.mats(), ox = c.ox, oz = c.oz, nA = 40, R = [0, 0.35, 0.62, 0.82, 1], reach = p.hw + Wd.WATER_REACH, pos = [], dep = [], idx = [];
    const at = (a, d) => { const k = d * (1 + 0.1 * Math.sin(2 * a + p.a) + 0.05 * Math.sin(3 * a + p.b)); return [p.x + Math.cos(a) * k, p.z + Math.sin(a) * k]; };
    for (const q of R) for (let i = 0; i < nA; i++) { const [x, z] = at(i / nA * PI * 2, q * reach), g = Wd.heightAt(x, z), sink = q === 1 && g < p.y; pos.push(x - ox, sink ? g - 0.12 : p.y, z - oz); dep.push(sink ? 0 : p.y - g); }
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < nA; i++) { const a = j * nA + i, b = j * nA + (i + 1) % nA; idx.push(a, b, a + nA, b, b + nA, a + nA); }
    const g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); g.setAttribute('aDepth', new Z.S.Float32BufferAttribute(dep, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new Z.S.Mesh(g, Wd.pondMat || Wd.waterMat); m.name = 'pondWater'; m.renderOrder = 2; m.castShadow = m.receiveShadow = false; c.group.add(m); c.dispose.push(g);
    c.pond = p; yield;
    // reeds in clumps along the shallows, cattails standing in them, lily pads where the water is still
    const parts = []; let cat = 0;
    for (let k = 0; k < 9; k++) {
      const a0 = r() * 6.28; for (let i = 0; i < 16; i++) { const [x, z] = at(a0 + (r() - 0.5) * 0.5, p.hw + 0.8 + r() * 2.2), h = Wd.heightAt(x, z), d = p.y - h; if (d > 0.75 || d < -0.35) continue; c.weeds.push([x, z, 1.5 + r() * 1.3, h]);
        if (r() < 0.32) { const H = 1.35 + r() * 0.7, tx = (r() - 0.5) * 0.16, tz = (r() - 0.5) * 0.16; parts.push([C(0.008, 0.012, H, 4), X.stem, x - ox, h + H / 2, z - oz, tz, 0, -tx], [C(0.017, 0.019, 0.16, 7), X.cat, x - ox + tx * H * 0.42, h + H * 0.92, z - oz + tz * H * 0.42, tz, 0, -tx]); cat++; } }
    }
    let pads = 0; for (let k = 0; k < 5; k++) { const [cx, cz] = at(r() * 6.28, p.hw * (0.75 + r() * 0.45)); for (let i = 0; i < 9; i++) { const x = cx + (r() - 0.5) * 2.4, z = cz + (r() - 0.5) * 2.4, d = p.y - Wd.heightAt(x, z); if (d < 0.25 || d > 1.7) continue; const q = 0.12 + r() * 0.12; parts.push([Z.Geo.circle(q, 11, 0.3, PI * 2 - 0.5), X.lily, x - ox, p.y + 0.035 + r() * 0.02, z - oz, -PI / 2, 0, r() * 6.28]); if (r() < 0.12) parts.push([Z.Geo.cone(0.05, 0.07, 7), X.bloom, x - ox, p.y + 0.09, z - oz]); pads++; } }
    const G = grp(parts); G.traverse(o => { if (o.isMesh) o.castShadow = false; }); Wd.mergeGroupByMat(G); c.statics.add(G);
    const [lx, lz] = at(r() * 6.28, p.hw + 1.9); log(c, lx, lz, r, 3.2 + r() * 1.6, 0.2 + r() * 0.08, p.y - 0.12); // a drowned log, one end up the bank
    if (r() < 0.45) landing(c, p, at, r);
    c.wild.pond = { x: p.x, z: p.z, hw: p.hw, y: p.y, cattails: cat, pads };
  }
  // a short plank landing out over the water
  function landing(c, p, at, r) {
    const Wd = W(), M = Wd.M, q = (r() * 4) | 0, theta = q * PI / 2, dx = -Math.sin(theta), dz = -Math.cos(theta), a = Math.atan2(dz, dx), [x0, z0] = at(a, p.hw + 3.3), [x1, z1] = at(a, p.hw * 0.55), L = Math.hypot(x1 - x0, z1 - z0), y = p.y + 0.32, g = [], ex = Math.abs(dx) > 0.5, w = 0.6;
    const n = Math.floor(L / 0.24); for (let k = 0; k < n; k++) { if (r() < 0.08) continue; const t = (k + 0.5) / n; g.push([B(ex ? 0.2 : w * 2, 0.045, ex ? w * 2 : 0.2), M.wood, lerp(x0, x1, t) - c.ox, y - 0.022, lerp(z0, z1, t) - c.oz, 0, (r() - 0.5) * 0.05]); }
    for (const t of [0.12, 0.55, 0.98]) for (const s of [-1, 1]) { const px = lerp(x0, x1, t) + (ex ? 0 : s * w), pz = lerp(z0, z1, t) + (ex ? s * w : 0), h = Wd.heightAt(px, pz), H = y - h + (t > 0.9 ? 0.75 : 0.1) + 0.4; g.push([C(0.06, 0.07, H, 7), M.wood, px - c.ox, h - 0.4 + H / 2, pz - c.oz]); }
    for (const s of [-1, 1]) g.push([B(ex ? L : 0.07, 0.12, ex ? 0.07 : L), M.wood, (x0 + x1) / 2 - c.ox + (ex ? 0 : s * w * 0.8), y - 0.1, (z0 + z1) / 2 - c.oz + (ex ? s * w * 0.8 : 0)]);
    const G = grp(g); Wd.mergeGroupByMat(G); c.statics.add(G);
    const X0 = Math.min(x0, x1) - (ex ? 0 : w), X1 = Math.max(x0, x1) + (ex ? 0 : w), Z0 = Math.min(z0, z1) - (ex ? w : 0), Z1 = Math.max(z0, z1) + (ex ? w : 0); c.addCol({ t: 'f', x0: X0, x1: X1, z0: Z0, z1: Z1, y, mat: 'wood' });
    c.cover = c.cover || []; c.cover.push([X0, X1, Z0, Z1]); c.wild.landing = { x: x1, z: z1, y, foot: [x0, z0] };
  }

  // ---------------------------------------------------------------- fallen logs
  // lying along local x: a bark trunk that thins toward the top, cut or torn ends, snapped branches, moss on its back
  WD.oldLog = (r, L, R) => {
    const M = W().M, g = [], yaw0 = r(), torn = yaw0 < 0.55, seg = 4; let x = -L / 2, yaw = 0, z = 0;
    for (let k = 0; k < seg; k++) { const ra = R * (1 - k * 0.09), rb = R * (1 - (k + 1) * 0.09), l = L / seg, ge = C(rb, ra, l + 0.02, 11); g.push([ge, M.bark, x + l / 2, R * 0.93 - k * R * 0.045, z, 0, 0, -PI / 2]); x += l; }
    const end = R * (1 - seg * 0.09); g.push([C(end * 0.94, end * 0.94, 0.02, 11), M.wood, L / 2 + 0.005, R * 0.8, 0, 0, 0, -PI / 2]);
    if (torn) { // the root plate, torn out of the ground with it
      g.push([C(R * 2.1, R * 1.2, R * 0.8, 9), M.soil, -L / 2 - R * 0.3, R * 1.5, 0, 0, 0, PI / 2]); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.28 + r() * 0.5, l = R * (1.6 + r() * 1.3); g.push([C(0.015, 0.05, l, 5), M.bark, -L / 2 - R * 0.6, R * 1.5 + Math.sin(a) * (R * 1.2 + l * 0.35), Math.cos(a) * (R * 1.2 + l * 0.35), Math.PI / 2 - a, 0, 0.35]); }
    } else g.push([C(R * 0.95, R * 0.95, 0.02, 11), M.wood, -L / 2 - 0.005, R * 0.93, 0, 0, 0, -PI / 2]);
    for (let k = 0, n = 3 + ((r() * 4) | 0); k < n; k++) { const a = (r() - 0.5) * 2.4, l = 0.25 + r() * 0.7, px = -L * 0.2 + r() * L * 0.62; g.push([C(0.018, 0.045, l, 6), M.bark, px + l * 0.12, R * 0.9 + Math.cos(a) * (R * 0.8 + l * 0.42), Math.sin(a) * (R * 0.8 + l * 0.42), a, 0, -0.3]); }
    if (M.moss) for (let k = 0; k < 5; k++) { const l = 0.35 + r() * 0.8, px = clamp((r() - 0.5) * (L - 0.6), -L / 2 + l / 2 + 0.05, L / 2 - l / 2 - 0.05), rr = R * (1 - (px / L + 0.5) * 0.3) + 0.02; g.push([Z.Geo.cylinder(rr, rr, l, 8, 1, true, PI / 2 - 0.75 - r() * 0.4, 1.3 + r() * 0.5), M.moss, px, R * (0.93 - (px / L + 0.5) * 0.15), 0, 0, 0, PI / 2]); }
    if (M.moss) for (let k = 0; k < 3; k++) if (r() < 0.6) { const px = (r() - 0.5) * L * 0.7; g.push([C(0.09, 0.06, 0.025, 9), WD.mats().cat, px, R * (0.7 + r() * 0.4), R * 0.9, 0.2, 0, 0]); } // bracket fungus
    const G = grp(g); W().mergeGroupByMat(G); G.userData.halfLen = L / 2; G.userData.halfWid = R; G.userData.tiltLim = 0.4; G.userData.embed = R * 0.22; G.userData.cullRadius = L * 0.6; G.userData.torn = torn; G.userData.seed = (yaw0 * 1e6) | 0; return G;
  };
  WD.on = true;
  // the same number of random numbers as oldLog takes, without building it: what stands where must not change
  const dryLog = (r, L, R) => {
    const yaw0 = r(), torn = yaw0 < 0.55; if (torn) for (let k = 0; k < 16; k++) r(); for (let k = 0, n = 3 + ((r() * 4) | 0); k < n; k++) { r(); r(); r(); }
    if (W().M.moss) { for (let k = 0; k < 20; k++) r(); for (let k = 0; k < 3; k++) if (r() < 0.6) { r(); r(); } }
    return { userData: { halfLen: L / 2, halfWid: R, tiltLim: 0.4, embed: R * 0.22, cullRadius: L * 0.6, torn, seed: (yaw0 * 1e6) | 0 } };
  };
  // Polish 3: one trunk with its bends, lumps and flare, bark that runs along it, moss that has grown over its back in
  // soft patches, a root plate with real roots and earth in it, and torn or sawn ends. Same length, same thickness.
  WD.makeLog = (r, L, R) => {
    if (!WD.on) return WD.oldLog(r, L, R); const plain = dryLog(r, L, R);
    const M = W().M, q = Z.rng((Math.round(L * 7919) ^ Math.round(R * 104729) ^ plain.userData.seed) | 0), torn = plain.userData.torn, g = [], p1 = q() * 6.28, p2 = q() * 6.28, bend = (q() - 0.5) * 0.22 * R + 0.0, tau = PI * 2;
    const rad = (u, a) => R * (1 - u * 0.34) * (1 + 0.055 * Math.sin(2 * a + p1 + u * 3) + 0.03 * Math.sin(5 * a + p2 - u * 7) + 0.035 * Math.sin(u * 17 + p1) * Math.sin(a + p2) + (torn ? 0.42 * Math.pow(1 - smooth(0, 0.16, u), 2) : 0));
    const mid = (u) => [(-0.5 + u) * L, R * 0.93 - u * R * 0.16 + Math.sin(u * PI) * bend * 0.5, Math.sin(u * PI * 1.5 + p2) * bend];
    const skin = (u0, u1, a0, a1, nu, na, off) => { const pos = [], uv = [], idx = []; for (let i = 0; i <= nu; i++) for (let k = 0; k <= na; k++) { const fu = i / nu, fa = k / na, u = lerp(u0, u1, fu), a = lerp(a0, a1, fa), c = mid(u), d = rad(u, a) + off(fu, fa); pos.push(c[0], c[1] + Math.cos(a) * d, c[2] + Math.sin(a) * d); uv.push(a / tau * 2, u * L / 1.3); }
      const w = na + 1; for (let i = 0; i < nu; i++) for (let k = 0; k < na; k++) { const a = i * w + k, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); } const ge = new Z.S.BufferGeometry(); ge.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals();
      if (a1 - a0 > 6.28) { const n = ge.attributes.normal; for (let i = 0; i <= nu; i++) { const a = i * w, b = a + na, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } } return ge; };
    g.push([skin(0, 1, 0, tau, 18, 18, () => 0), M.bark, 0, 0, 0]);
    const cap = (u, sgn, rough) => { const c = mid(u), n = 18, pos = [c[0] + sgn * 0.004, c[1], c[2]], uv = [0.5, 0.5], idx = []; for (const f of [0.55, 1]) for (let k = 0; k < n; k++) { const a = k / n * tau, d = rad(u, a) * f * (f === 1 ? 1.002 : 1); pos.push(c[0] + sgn * (f === 1 ? 0 : 0.004) + sgn * rough * (q() - 0.25) * (f === 1 ? 0.6 : 1.6), c[1] + Math.cos(a) * d, c[2] + Math.sin(a) * d); uv.push(0.5 + Math.cos(a) * f * 0.22, 0.5 + Math.sin(a) * f * 0.22); }
      const T = (a, b, d) => (sgn > 0 ? idx.push(a, b, d) : idx.push(a, d, b)); for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; T(0, 1 + k, 1 + k1); T(1 + k, 1 + n + k, 1 + n + k1); T(1 + k, 1 + n + k1, 1 + k1); } const ge = new Z.S.BufferGeometry(); ge.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals(); return ge; };
    g.push([cap(1, 1, q() < 0.5 ? 0.09 : 0), M.wood, 0, 0, 0]); if (!torn) g.push([cap(0, -1, 0), M.wood, 0, 0, 0]);
    const limb = (x0, y0, z0, dx, dy, dz, len, r0, r1, sag, mt) => { const n = 5, m = 7, pos = [], uv = [], idx = []; const D = new Z.M.Vector3(dx, dy, dz).normalize(), U = new Z.M.Vector3(0.3, 1, 0.2).cross(D).normalize(), V = new Z.M.Vector3().crossVectors(D, U), w1 = (q() - 0.5) * 0.3, w2 = (q() - 0.5) * 0.3;
      for (let i = 0; i <= n; i++) { const t = i / n, l = t * len, cx = x0 + D.x * l + U.x * Math.sin(t * 3) * w1 * len, cy = y0 + D.y * l + U.y * Math.sin(t * 3) * w1 * len - sag * t * t * len, cz = z0 + D.z * l + V.z * Math.sin(t * 2.4) * w2 * len, d = lerp(r0, r1, Math.pow(t, 0.75)); for (let k = 0; k <= m; k++) { const a = k / m * tau; pos.push(cx + (U.x * Math.cos(a) + V.x * Math.sin(a)) * d, cy + (U.y * Math.cos(a) + V.y * Math.sin(a)) * d, cz + (U.z * Math.cos(a) + V.z * Math.sin(a)) * d); uv.push(k / m * 0.5, l / 1.3); } }
      for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = i * (m + 1) + k, b = a + 1, c = a + m + 1, d = c + 1; idx.push(a, b, c, b, d, c); } const ge = new Z.S.BufferGeometry(); ge.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals(); g.push([ge, mt, 0, 0, 0]); };
    if (torn) { // the root plate: a ragged disc of earth on edge, roots through it, thick ones near the trunk
      const c = mid(0), n = 20, pos = [], idx = [], rr = []; for (let k = 0; k < n; k++) rr.push(R * (1.55 + 0.35 * Math.sin(k * 0.94 + p1) + q() * 0.75)); const ring = (x, f, dx) => { for (let k = 0; k < n; k++) { const a = k / n * tau, d = rr[k] * f; pos.push(c[0] + x * R + (q() - 0.5) * dx, Math.max(-0.02, c[1] + R * 0.35 + Math.cos(a) * d), c[2] + Math.sin(a) * d); } };
      ring(0.10, 0.5, 0.02); ring(-0.05, 0.92, 0.06); ring(-0.45, 1.0, 0.12); ring(-0.85, 0.72, 0.16); ring(-1.05, 0.3, 0.12); pos.push(c[0] - R * 1.05, c[1] + R * 0.35, c[2]); for (let i = 0; i < 4; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + (k + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); } for (let k = 0; k < n; k++) idx.push(4 * n + k, 5 * n, 4 * n + (k + 1) % n);
      const ge = new Z.S.BufferGeometry(); ge.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new Z.S.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 0), 2)); ge.setIndex(idx); ge.computeVertexNormals(); g.push([ge, M.soil, 0, 0, 0]);
      for (let k = 0; k < 11; k++) { const a = k / 11 * tau + q() * 0.4, ca = Math.cos(a), sa = Math.sin(a), y0 = c[1] + R * 0.3 + ca * R * 0.7, big = q(); if (y0 < 0.02 && ca < 0) continue; limb(c[0] - R * (0.1 + q() * 0.3), y0, c[2] + sa * R * 0.7, -0.25 - q() * 0.5, ca, sa, R * (1.3 + big * 1.4), 0.03 + big * 0.045, 0.006, 0.12 * q(), M.bark); }
    }
    for (let k = 0, n = 3 + ((q() * 4) | 0); k < n; k++) { const u = 0.28 + q() * 0.62, a = (q() - 0.5) * 2.5, c = mid(u), d = rad(u, a) * 0.85, len = 0.16 + q() * q() * 0.9, r0 = 0.028 + q() * 0.03; limb(c[0], c[1] + Math.cos(a) * d, c[2] + Math.sin(a) * d, 0.55 + q() * 0.5, Math.cos(a), Math.sin(a), len, r0, len > 0.45 ? 0.008 : r0 * 0.62, 0.05, M.bark); }
    // moss: thickest along the top, gone at its own edges (it dives under the bark there instead of ending in a step)
    if (M.moss) for (let k = 0, n = 3 + ((q() * 3) | 0); k < n; k++) { const l = (0.22 + q() * 0.26), u0 = clamp(q() * (1 - l), 0.02, 0.97 - l), wd = 0.75 + q() * 0.55, a0 = (q() - 0.5) * 0.7, s1 = q() * 6.28, s2 = q() * 6.28; g.push([skin(u0, u0 + l, a0 - wd, a0 + wd, 12, 12, (fu, fa) => { const x = fu * 2 - 1, y = fa * 2 - 1, e = 1 - Math.pow(Math.abs(x), 2.4) - Math.pow(Math.abs(y), 2.4) + 0.22 * Math.sin(fu * 9 + s1) * Math.sin(fa * 7 + s2); return clamp(e, -0.6, 1) * 0.03 - 0.004; }), WD.mats().moss, 0, 0, 0]); }
    for (let k = 0; k < 4; k++) if (q() < 0.7) { const u = 0.15 + q() * 0.6, sd = q() < 0.5 ? 1 : -1, a = sd * (1.25 + q() * 0.4), c = mid(u), d = rad(u, a); for (let v = 0; v < 2 + ((q() * 2) | 0); v++) { const w = 0.045 + q() * 0.05; g.push([Z.Geo.lathe([[0, 0.012], [w * 0.7, 0.010], [w, 0], [w * 0.8, -0.012], [0, -0.022]], 10), WD.mats().cat, c[0] + (v - 1) * 0.075, c[1] + Math.cos(a) * d + v * 0.028, c[2] + Math.sin(a) * d, 0.12 * sd, 0, 0]); } } // bracket fungus on its flank
    const G = grp(g); W().mergeGroupByMat(G); Object.assign(G.userData, plain.userData); return G;
  };
  function log(c, x, z, r, L, R, floorY) {
    const g = WD.makeLog(r, L, R); g.rotation.y = r() * 6.28;
    if (floorY != null) { g.rotation.order = 'YXZ'; g.rotation.z = 0.12; g.position.set(x - c.ox, Math.max(W().heightAt(x, z), floorY - R), z - c.oz); c.statics.add(g); c.addCol(W().makeOBB(x, z, L * 0.94, R * 1.7, g.rotation.y, g.position.y - 0.3, g.position.y + R * 1.8, 'wood')); return g; }
    c.addProp(g, x, z, { w: L * 0.96, d: R * 1.75, h: R * 1.7, mat: 'wood' }, 0, 'rest', { kind: 'log', name: 'Fallen Log' }); c.avoid.push([x, z, L * 0.4]);
    (c.wild.logs || (c.wild.logs = [])).push({ x, z, L, R, yaw: g.rotation.y }); return g;
  }

  // ---------------------------------------------------------------- hedgerows and field edges
  // The line between two blocks belongs to the block west or north of it, so both sides agree what stands there.
  const edgeOf = (cx, cz, ew) => {
    const Wd = W(); if (Wd.gen < 16) return null; const a = Wd.chunkInfo(cx, cz), b = Wd.chunkInfo(cx + (ew ? 0 : 1), cz + (ew ? 1 : 0)); if (a.biome !== 'field' || b.biome !== 'field' || (!a.cx && !a.cz) || (!b.cx && !b.cz)) return null;
    const h = Wd.hash(cx * 2 + (ew ? 1 : 0), cz, (Wd.theme.seed ^ 0x4ed6e) | 0) % 100; return h < 30 ? 'hedge' : h < 46 ? 'fence' : null;
  };
  WD.edge = edgeOf;
  function* edges(c, inf, r) {
    const Wd = W(), CH = Wd.CH;
    for (const ew of [false, true]) {
      const kind = edgeOf(c.cx, c.cz, ew); if (!kind) continue;
      const k0 = CH / 2 - 1.3, P = (t) => ew ? [c.ox + t, c.oz + k0] : [c.ox + k0, c.oz + t], gate = (r() - 0.5) * 22;
      const ok = (t, rad) => { const [x, z] = P(t); return Math.abs(t - gate) > 2.0 + rad && c.free(x, z, rad) && !Z.Town.covered(c, x, z) && Wd.waterAt(x, z) == null; };
      if (kind === 'fence') { for (let t = -CH / 2 + 0.3; t < CH / 2 - 2.7; t += 2.6) if (ok(t, 0.3) && ok(t + 2.6, 0.3) && r() < 0.86) { const [x0, z0] = P(t), [x1, z1] = P(t + 2.6); Z.Country.railFence(c, x0, z0, x1, z1, [], r); c.wild.fence = (c.wild.fence || 0) + 1; } }
      else {
        let from = null, last = 0; const runs = [];
        for (let t = -CH / 2 + 0.5; t <= CH / 2 - 0.3; t += 0.62) {
          if (!ok(t, 0.5) || r() < 0.02) { if (from != null && last - from > 1) runs.push([from, last]); from = null; continue; }
          if (from == null) from = t; last = t;
          const [x0, z0] = P(t), x = x0 + (r() - 0.5) * 0.4, z = z0 + (r() - 0.5) * 0.4, s = 1.45 + r() * 0.55;
          c.bushes.push({ x, y: Wd.heightAt(x, z) - 0.05, z, yaw: r() * 6.28, s, v: 16 + (r() < 0.86 ? (r() * 2) | 0 : 4), tint: Z.Trees.tint(x, z), n: 0 }); c.shrubs.push(x, z, 0.95);
        }
        if (from != null && last - from > 1) runs.push([from, last]);
        for (const [a, b] of runs) { const [x0, z0] = P(a), [x1, z1] = P(b); (c.hedges || (c.hedges = [])).push([Math.min(x0, x1) - 0.55, Math.max(x0, x1) + 0.55, Math.min(z0, z1) - 0.55, Math.max(z0, z1) + 0.55]); }
      }
      // a field gate in the gap, off its latch
      const [gx, gz] = P(gate); if (c.free(gx, gz, 1.6) && !Z.Town.covered(c, gx, gz) && Wd.waterAt(gx, gz) == null) {
        const M = Wd.M, yaw = ew ? 0 : -PI / 2, open = 0.5 + r() * 0.9, g = [], y = Wd.heightAt(gx, gz); for (const s of [-1, 1]) g.push([C(0.09, 0.1, 1.7, 8), M.wood, s * 1.75, 0.6, 0]);
        const gt = []; for (const hy of [0.3, 0.55, 0.8, 1.05, 1.3]) gt.push([B(3.1, 0.07, 0.035), M.wood, 1.6, hy, 0]); for (const px of [0.08, 3.12]) gt.push([B(0.08, 1.2, 0.05), M.wood, px, 0.78, 0]); gt.push([B(3.25, 0.07, 0.03), M.wood, 1.6, 0.8, 0.035, 0, 0, 0.31]);
        const G = grp(g), T = grp(gt); T.position.set(-1.7, 0, 0); T.rotation.y = open; T.rotation.z = -0.03; G.add(T); G.rotation.y = yaw; G.position.set(gx - c.ox, y, gz - c.oz); Wd.mergeGroupByMat(G); c.statics.add(G);
        const cs = Math.cos(yaw), sn = Math.sin(yaw), at = (lx, lz) => [gx + lx * cs + lz * sn, gz - lx * sn + lz * cs]; for (const s of [-1, 1]) { const [x, z] = at(s * 1.75, 0); c.addCol({ t: 'c', x, z, r: 0.11, y0: y - 0.4, y1: y + 1.45, mat: 'wood' }); }
        const [mx, mz] = at(-1.7 + Math.cos(open) * 1.6, -Math.sin(open) * 1.6); c.addCol(Wd.makeOBB(mx, mz, 3.1, 0.12, yaw + open, y - 0.1, y + 1.4, 'wood')); c.avoid.push([gx, gz, 2.2]); c.wild.gates = (c.wild.gates || 0) + 1;
      }
      c.wild[kind] = c.wild[kind] || 1; yield;
    }
  }
  // how much a hedge holds back whoever pushes through it at (x, z): 0 none, 1 all the way in
  WD.hedgeAt = (x, z) => {
    const Wd = W(); if (Wd.gen < 16) return 0; const c = Wd.chunkAt ? Wd.chunkAt(x, z) : Wd.chunks.get(Math.round(x / Wd.CH) + ',' + Math.round(z / Wd.CH)); if (!c || !c.hedges) return 0;
    for (const h of c.hedges) if (x > h[0] && x < h[1] && z > h[2] && z < h[3]) return clamp(Math.min(x - h[0], h[1] - x, z - h[2], h[3] - z) / 0.35, 0, 1);
    return 0;
  };

  // ---------------------------------------------------------------- farm gear and junk
  const wheel = (M, x, y, z, R, w, spokes) => { const o = [[Z.Geo.torus(R, 0.035, 6, 18), M.rust, x, y, z]]; for (let k = 0; k < (spokes || 4); k++) o.push([B(R * 1.95, 0.03, 0.03), M.rust, x, y, z, 0, 0, k * PI / (spokes || 4)]); o.push([C(0.06, 0.06, w || 0.12, 8), M.iron, x, y, z, PI / 2]); return o; };
  const tyre = (M, x, y, z, rx = 0, ry = 0, R = 0.33) => [Z.Geo.torus(R * 0.74, R * 0.3, 8, 16), M.rubber, x, y, z, rx, ry, 0];
  const GEAR = {
    plough: [{ w: 2.3, d: 1.0, h: 0.95, mat: 'metal' }, 'Old Plough', (M) => [[B(2.3, 0.09, 0.09), M.rust, 0, 0.7, 0], [B(0.9, 0.07, 0.07), M.rust, 0.9, 0.7, 0, 0, 0.5], ...[-0.8, -0.2, 0.4].flatMap(x => [[B(0.07, 0.6, 0.05), M.iron, x, 0.42, 0.05, 0, 0, 0.25], [B(0.5, 0.26, 0.03), M.rust, x - 0.08, 0.16, 0.12, 0.35, 0.6, 0.2]]), ...wheel(M, 1.05, 0.32, -0.3, 0.3)]],
    rake: [{ w: 1.0, d: 2.7, h: 1.05, mat: 'metal' }, 'Hay Rake', (M) => [[C(0.035, 0.035, 2.6, 8), M.rust, 0, 0.62, 0, PI / 2], ...wheel(M, 0, 0.6, -1.3, 0.58, 0.14, 6), ...wheel(M, 0, 0.6, 1.3, 0.58, 0.14, 6), ...Array.from({ length: 13 }, (_, i) => [Z.Geo.torus(0.42, 0.012, 5, 10, PI * 0.85), M.rust, -0.3, 0.46, -1.1 + i * 0.18, 0, 0, 1.75]), [B(1.6, 0.06, 0.06), M.wood, 0.85, 0.5, 0, 0, 0, -0.25], [B(0.32, 0.03, 0.32), M.iron, 0.2, 0.95, 0]]],
    disc: [{ w: 1.5, d: 2.3, h: 0.75, mat: 'metal' }, 'Disc Harrow', (M) => [[B(0.08, 0.08, 2.1), M.rust, -0.3, 0.58, 0], [B(0.08, 0.08, 2.1), M.rust, 0.4, 0.58, 0], ...[-0.8, 0, 0.8].map(z => [B(0.9, 0.06, 0.06), M.rust, 0.05, 0.6, z]), ...Array.from({ length: 14 }, (_, i) => [Z.Geo.cone(0.26, 0.05, 14), M.iron, i < 7 ? -0.3 : 0.4, 0.26, -0.95 + (i % 7) * 0.31, PI / 2, 0, i < 7 ? 0.2 : -0.2]), [B(1.1, 0.07, 0.07), M.rust, 1.05, 0.5, 0, 0, 0, -0.2]]],
    trough: [{ w: 1.9, d: 0.75, h: 0.6, mat: 'metal' }, 'Water Trough', (M) => [[B(1.9, 0.05, 0.7), M.steel, 0, 0.14, 0], [B(1.9, 0.48, 0.04), M.steel, 0, 0.36, 0.35], [B(1.9, 0.48, 0.04), M.steel, 0, 0.36, -0.35], [B(0.04, 0.48, 0.7), M.steel, 0.94, 0.36, 0], [B(0.04, 0.48, 0.7), M.steel, -0.94, 0.36, 0], [B(1.82, 0.02, 0.64), M.puddle, 0, 0.44, 0], [B(0.12, 0.12, 0.8), M.wood, 0.7, 0.06, 0], [B(0.12, 0.12, 0.8), M.wood, -0.7, 0.06, 0]]],
    cans: [{ w: 1.1, d: 0.75, h: 0.8, mat: 'metal' }, 'Milk Cans', (M) => [[-0.33, 0.1, 0], [0.12, -0.12, 0], [0.42, 0.22, 1]].flatMap(([x, z, down]) => down ? [[C(0.17, 0.17, 0.5, 14), M.steel, x, 0.17, z, PI / 2, 0, 0.6], [C(0.11, 0.16, 0.12, 14), M.steel, x - 0.17, 0.17, z + 0.25, PI / 2, 0, 0.6]] : [[C(0.17, 0.17, 0.5, 14), M.steel, x, 0.25, z], [C(0.1, 0.17, 0.12, 14), M.steel, x, 0.56, z], [C(0.13, 0.13, 0.07, 14), M.steel, x, 0.66, z]])],
    wagon: [{ w: 3.4, d: 1.7, h: 1.15, mat: 'wood' }, 'Hay Wagon', (M) => [[B(3.3, 0.09, 1.6), M.wood, 0, 0.86, 0], [B(3.1, 0.1, 0.12), M.wood, 0, 0.76, 0.45], [B(3.1, 0.1, 0.12), M.wood, 0, 0.76, -0.45], ...[-1.1, 1.1].flatMap(x => [...wheel(M, x, 0.42, 0.86, 0.4, 0.14, 5), ...wheel(M, x, 0.42, -0.86, 0.4, 0.14, 5), [B(0.09, 0.09, 1.7), M.iron, x, 0.42, 0]]), ...[0, 1, 2, 3].map(k => [B(0.05, 1.0, 0.05), M.wood, -1.6, 1.35, -0.7 + k * 0.46]), [B(0.05, 0.08, 1.5), M.wood, -1.6, 1.7, 0], [B(1.5, 0.07, 0.07), M.wood, 2.25, 0.45, 0, 0, 0, -0.3], [B(0.9, 0.4, 0.5), M.hay, 0.5, 1.1, 0.2, 0, 0.3], [B(0.9, 0.4, 0.5), M.hay, -0.6, 1.1, -0.35, 0, -0.15]]],
    fuel: [{ w: 1.7, d: 1.0, h: 2.2, mat: 'metal' }, 'Farm Fuel Tank', (M) => [[C(0.42, 0.42, 1.5, 16), M.rust, 0, 1.7, 0, 0, 0, PI / 2], [Z.Geo.sphere(0.42, 12, 8), M.rust, 0.72, 1.7, 0], [Z.Geo.sphere(0.42, 12, 8), M.rust, -0.72, 1.7, 0], ...[[-0.6, -0.36], [0.6, -0.36], [-0.6, 0.36], [0.6, 0.36]].map(([x, z]) => [B(0.07, 1.5, 0.07), M.steel, x, 0.72, z, z * 0.12, 0, x * 0.1]), [B(1.2, 0.05, 0.05), M.steel, 0, 0.6, 0.38, 0, 0, 0.5], [C(0.015, 0.015, 1.1, 5), M.rubber, 0.78, 0.8, 0.1, 0.1]]],
    round: [{ r: 0.72, h: 1.4, mat: 'wood' }, 'Round Bale', (M) => [[C(0.72, 0.72, 1.2, 20), M.hay, 0, 0.7, 0, PI / 2], [Z.Geo.torus(0.36, 0.02, 5, 18), M.hay, 0, 0.7, 0.605], [Z.Geo.torus(0.55, 0.02, 5, 20), M.hay, 0, 0.7, 0.605]]],
    barrow: [{ w: 1.3, d: 0.65, h: 0.65, mat: 'metal' }, 'Wheelbarrow', (M) => [[B(0.8, 0.04, 0.55), M.rust, 0, 0.36, 0], [B(0.8, 0.26, 0.03), M.rust, 0, 0.5, 0.28, 0.25], [B(0.8, 0.26, 0.03), M.rust, 0, 0.5, -0.28, -0.25], [B(0.03, 0.26, 0.56), M.rust, 0.42, 0.5, 0, 0, 0, -0.3], tyre(M, 0.62, 0.18, 0, 0, 0, 0.18), ...[-0.22, 0.22].flatMap(z => [[B(1.5, 0.04, 0.04), M.wood, -0.1, 0.32, z, 0, 0, -0.08], [B(0.04, 0.32, 0.04), M.iron, -0.35, 0.16, z]])]],
  };
  const JUNK = {
    tyres: [{ r: 0.42, h: 0.85, mat: 'wood' }, 'Tyre Stack', (M, r) => [0, 1, 2, 3].map(k => tyre(M, (r() - 0.5) * 0.1, 0.11 + k * 0.2, (r() - 0.5) * 0.1, PI / 2, 0, 0.36)).concat([tyre(M, 0.42, 0.33, 0.1, 0.1, 1.4, 0.33)])],
    washer: [{ w: 0.65, d: 0.65, h: 0.9, mat: 'metal' }, 'Washing Machine', (M) => { const X = WD.mats(); return [[B(0.6, 0.85, 0.6), X.white, 0, 0.43, 0], [Z.Geo.torus(0.19, 0.03, 8, 20), M.steel, 0, 0.45, -0.31], [Z.Geo.circle(0.18, 18), M.iron, 0, 0.45, -0.312, 0, PI], [B(0.56, 0.1, 0.02), M.iron, 0, 0.78, -0.305], [B(0.2, 0.12, 0.01), M.rust, 0.18, 0.1, -0.303]]; }],
    fridge: [{ w: 1.65, d: 0.68, h: 0.62, mat: 'metal' }, 'Dead Fridge', (M) => { const X = WD.mats(); return [[B(1.6, 0.56, 0.62), X.white, 0, 0.28, 0], [B(1.05, 0.05, 0.62), X.white, -0.24, 0.72, -0.28, 1.0], [B(0.98, 0.02, 0.54), M.iron, -0.24, 0.565, 0], [B(0.46, 0.05, 0.62), X.white, 0.56, 0.59, 0], [B(0.3, 0.03, 0.03), M.steel, 0.55, 0.63, 0.24]]; }],
    pallets: [{ w: 1.25, d: 1.1, h: 0.65, mat: 'wood' }, 'Pallets', (M, r) => Array.from({ length: 4 }, (_, k) => k).flatMap(k => { const q = (r() - 0.5) * 0.14, y = 0.07 + k * 0.15; return [...[0, 1, 2, 3, 4].map(i => [B(1.2, 0.022, 0.13), M.wood, 0, y + 0.055, -0.46 + i * 0.23, 0, q]), ...[-0.5, 0, 0.5].map(x => [B(0.09, 0.09, 1.02), M.wood, x, y, 0, 0, q])]; })],
    bags: [{ r: 0.65, h: 0.6, mat: 'wood' }, 'Rubbish Bags', (M, r) => Array.from({ length: 6 }, (_, k) => { const a = k * 1.1, d = k ? 0.38 : 0; const g = Z.Geo.sphere(0.3 + r() * 0.06, 9, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = 1 + Math.sin(p.getX(i) * 23 + k) * Math.cos(p.getZ(i) * 19) * 0.09; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.78, p.getZ(i) * f); } g.computeVertexNormals(); return [g, k % 4 === 3 ? WD.mats().white : WD.mats().bag, Math.cos(a) * d, 0.21 + (k === 5 ? 0.3 : 0), Math.sin(a) * d]; })],
    mattress: [{ w: 1.5, d: 0.6, h: 1.25, mat: 'wood' }, 'Old Mattress', (M) => [[B(1.45, 1.35, 0.2), M.fabricB, 0, 0.64, 0.05, 0.24], [B(1.46, 0.03, 0.21), M.fabric, 0, 0.7, 0.05, 0.24], [B(0.45, 0.35, 0.01), M.rag || M.fabric, 0.3, 0.8, -0.03, 0.24]]],
    scrap: [{ r: 0.85, h: 0.6, mat: 'metal' }, 'Scrap Heap', (M, r) => [...Array.from({ length: 13 }, () => { const a = r() * 6.28, d = r() * 0.55; return [B(0.25 + r() * 0.75, 0.03 + r() * 0.05, 0.1 + r() * 0.3), [M.rust, M.steel, M.iron, M.wood, M.roof][(r() * 5) | 0], Math.cos(a) * d, 0.08 + (0.6 - d) * r() * 0.75, Math.sin(a) * d, (r() - 0.5) * 0.9, r() * 3, (r() - 0.5) * 0.9]; }), [C(0.05, 0.05, 1.1, 8), M.rust, 0.1, 0.35, 0.1, 1.2, 0.4], [C(0.24, 0.24, 0.12, 14), M.iron, -0.35, 0.16, 0.35, 0.5], tyre(M, 0.45, 0.13, -0.3, 1.4)]],
    planks: [{ w: 1.6, d: 0.5, h: 1.4, mat: 'wood' }, 'Leaning Planks', (M, r) => [...Array.from({ length: 6 }, (_, k) => [B(0.17, 2.0 + r() * 0.5, 0.035), M.wood, -0.6 + k * 0.23, 0.98, 0.02 + r() * 0.05, 0.22, 0, (r() - 0.5) * 0.16]), [B(1.3, 0.9, 0.03), M.roof, 0.1, 0.45, -0.16, 0.3]]],
    cart: [{ w: 0.95, d: 0.6, h: 0.95, mat: 'metal' }, 'Shopping Cart', (M) => [...[0.45, 0.6, 0.75, 0.9].flatMap(y => [[B(0.86, 0.012, 0.012), M.steel, 0, y, 0.25], [B(0.86, 0.012, 0.012), M.steel, 0, y, -0.25], [B(0.012, 0.012, 0.5), M.steel, 0.43, y, 0], [B(0.012, 0.012, 0.5), M.steel, -0.43, y, 0]]), ...Array.from({ length: 9 }, (_, i) => [B(0.01, 0.01, 0.5), M.steel, -0.4 + i * 0.1, 0.45, 0]), ...Array.from({ length: 9 }, (_, i) => [B(0.01, 0.48, 0.01), M.steel, -0.4 + i * 0.1, 0.67, (i % 2 ? 1 : -1) * 0.25]), [B(0.03, 0.03, 0.52), WD.mats().red, -0.52, 0.98, 0], ...[[-0.35, 0.2], [-0.35, -0.2], [0.35, 0.2], [0.35, -0.2]].map(([x, z]) => [C(0.055, 0.055, 0.03, 10), M.rubber, x, 0.06, z, PI / 2]), ...[-0.2, 0.2].flatMap(z => [[B(0.8, 0.02, 0.02), M.steel, 0, 0.16, z], [B(0.02, 0.35, 0.02), M.steel, -0.36, 0.3, z, 0, 0, 0.2]])]],
    boat: [{ w: 3.3, d: 1.35, h: 0.75, mat: 'metal' }, 'Upturned Boat', (M) => { const h = Z.Geo.sphere(1, 16, 8, 0, PI * 2, 0, PI / 2); h.scale(1.65, 0.62, 0.66); return [[h, M.sidingB, 0, 0.12, 0], [B(2.9, 0.05, 0.05), M.wood, 0, 0.75, 0], [B(0.12, 0.24, 1.2), M.wood, 0.8, 0.1, 0], [B(0.12, 0.24, 1.2), M.wood, -0.8, 0.1, 0]]; }],
  };
  WD.GEAR = GEAR; WD.JUNK = JUNK;
  const HOMEY = ['tyres', 'washer', 'fridge', 'pallets', 'bags', 'mattress', 'scrap', 'planks', 'barrow'], SHOPS = ['pallets', 'bags', 'bags', 'cart', 'planks', 'tyres'], RUSTIC = ['scrap', 'tyres', 'planks', 'boat', 'fridge', 'pallets', 'barrow'];
  function dropper(c, r) {
    const Wd = W(), M = Wd.M, probe = new Z.M.Vector3();
    const clear = (x, z, rad) => { if (!c.free(x, z, rad * 0.8) || Wd.buildingAt(x, z) || Wd.waterAt(x, z) != null || Math.abs(x - c.ox) > 19 || Math.abs(z - c.oz) > 19) return false; const y = Wd.heightAt(x, z) + 0.12; probe.set(x, y, z); Wd.pushOut(probe, rad, y + 0.05, 1.6, 0.35); return Math.hypot(probe.x - x, probe.z - z) < 0.02; };
    // right up against a wall: only what really stands there counts, felt out along the thing's own footprint
    const snug = (x, z, yaw, ci) => {
      const w = ci.w || ci.r * 2, d = ci.d || ci.r * 2, cs = Math.cos(yaw), sn = Math.sin(yaw), inf = Wd.chunkInfo(c.cx, c.cz); if (Math.abs(x - c.ox) > 19 || Math.abs(z - c.oz) > 19 || (inf.roadEW && Math.abs(z - c.oz) < 6.4) || (inf.roadNS && Math.abs(x - c.ox) < 6.4) || (inf.rail && Math.abs(z - c.oz) < 7)) return false;
      const y0 = Wd.heightAt(x, z); for (const [a, b] of [[0, 0], [-0.5, 0], [0.5, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const lx = a * w, lz = b * d, px = x + lx * cs + lz * sn, pz = z - lx * sn + lz * cs, y = Wd.heightAt(px, pz); if (Math.abs(y - y0) > 0.35 || Wd.waterAt(px, pz) != null || Wd.groundAt(px, pz, y + 1.2) > y + 0.2) return false; probe.set(px, y + 0.1, pz); Wd.pushOut(probe, 0.16, y + 0.12, 1.5, 0.1); if (Math.hypot(probe.x - px, probe.z - pz) > 0.01) return false; }
      return true;
    };
    const put = (tab, kind, x, z, yaw) => {
      const [ci, name, make] = tab[kind] || GEAR[kind], g = grp(make(M, r)); Wd.mergeGroupByMat(g); g.rotation.y = yaw; g.userData.cullRadius = ci.w ? Math.hypot(ci.w, ci.d) * 0.6 : 1; g.userData.cullDist = 70; g.userData.tiltLim = 0.22;
      c.addProp(g, x, z, ci, 0, 'rest', { kind: 'prop', name }); c.avoid.push([x, z, ci.w ? ci.w / 2 : ci.r]); (c.wild.items || (c.wild.items = [])).push({ kind, x, z });
    };
    return { clear, put, snug };
  }
  const size = (tab, k) => { const ci = (tab[k] || GEAR[k])[0]; return ci.w ? Math.hypot(ci.w, ci.d) / 2 : ci.r; };
  function* gear(c, r) { // round the barns and pole barns
    const D = dropper(c, r), kinds = Object.keys(GEAR);
    for (const b of c.buildings) {
      if (b.use !== 'barn' || (b.key && b.key !== c.key)) continue; const x0 = b.x != null ? b.x : (b.x0 + b.x1) / 2, z0 = b.z != null ? b.z : (b.z0 + b.z1) / 2;
      for (let k = 0, n = 4 + ((r() * 3) | 0); k < n; k++) for (let t = 0; t < 26; t++) { const kind = kinds[(r() * kinds.length) | 0], a = r() * 6.28, d = 8.6 + r() * 5.5, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d; if (!D.clear(x, z, size(GEAR, kind) + 0.35)) continue; D.put(GEAR, kind, x, z, r() * 6.28); for (let i = 0; i < 5; i++) c.weeds.push([x + (r() - 0.5) * 2.4, z + (r() - 0.5) * 2.4, 0.5 + r() * 0.5]); break; }
      yield;
    }
  }
  function* junk(c, inf, urban, r) { // against the walls, clear of doors
    const D = dropper(c, r); if (inf.camp) return;
    for (const b of c.buildings) {
      if (b.key !== c.key || !b.toW || !b.hw || b.tower || b.use === 'barn') continue; const home = ['house', 'colonial', 'ranch', 'duplex', 'victorian', 'boarding', 'cabin'].includes(b.use), pool = home || !urban ? (urban ? HOMEY : RUSTIC.concat(HOMEY)) : SHOPS;
      if (r() < (home || !urban ? 0.25 : 0.4)) continue;
      for (let k = 0, n = 1 + ((r() * 3) | 0); k < n; k++) for (let t = 0; t < 8; t++) {
        const kind = pool[(r() * pool.length) | 0], [ci] = JUNK[kind] || GEAR[kind], dep = (ci.d || ci.r * 2) / 2 + 0.28, side = (r() * 3) | 0, u = (r() - 0.5) * 1.5; // the back wall or either side; the thing's back to it
        const [lx, lz, ry] = side === 0 ? [u * b.hw, b.hd + dep, PI] : side === 1 ? [b.hw + dep, u * b.hd, -PI / 2] : [-b.hw - dep, u * b.hd, PI / 2], [x, z] = b.toW(lx, lz);
        if ((b.doors || []).some(d => Math.hypot(d.x - x, d.z - z) < 2.4) || !D.snug(x, z, b.theta + ry, ci)) continue; D.put(JUNK, kind, x, z, b.theta + ry + (r() - 0.5) * 0.1); break;
      }
      yield;
    }
  }

  // ---------------------------------------------------------------- ivy
  // surf(u, v) gives the point and outward normal u metres along and v metres up; runners climb it and leaves hang off them
  WD.ivy = (c, surf, len, h, r, dens = 1, skip = null, round = false) => {
    const M = W().M; if (!M.ivy) return 0; const pos = [], nor = [], uv = [], idx = [], stems = [], ox = c.ox, oz = c.oz;
    const leafAt = (q, s) => {
      const { x, y, z, nx, nz } = q, a = -PI / 2 + (r() - 0.5) * 2.6, tx = -nz, tz = nx, ca = Math.cos(a), sa = Math.sin(a), lift = 0.12 + r() * 0.3, out = 0.03 + r() * 0.07, i0 = pos.length / 3, cell = r() < 0.8 ? 7 : 5, cx = cell % 4, cy = (cell / 4) | 0;
      for (const [p, t] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) { const w = -sa * p * s, e = ca * p * s, L = t * s, o = out + t * lift * s; pos.push(x + tx * (ca * L + w) + nx * o - ox, y + sa * L + e, z + tz * (ca * L + w) + nz * o - oz); const l = 1.16; nor.push(nx / l, 0.55 / l, nz / l); uv.push((cx + 0.5 + p * 0.97) / 4, 1 - (cy + 1 - (0.012 + t * 0.976)) / 4); } idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    };
    const n = Math.max(1, Math.round(len * 1.5 * dens)); let leaves = 0;
    for (let k = 0; k < n; k++) {
      let u = r() * len, v = 0, a = PI / 2, top = h * (0.35 + 0.65 * Math.pow(r(), 0.7)), prev = null;
      for (let g = 0; g < 80 && v < top; g++) {
        const q = surf(round ? u : clamp(u, 0.05, len - 0.05), v); if (skip && skip(u, v)) { a = PI / 2; u += (r() < 0.5 ? -1 : 1) * 0.3; v += 0.1; prev = null; continue; }
        if (prev && g % 2 === 0) { stems.push([prev, q]); prev = q; } else if (!prev) prev = q;
        const thin = 1 - v / top; for (let i = 0, m = 1 + (r() < 0.35 + thin * 0.5 ? 1 : 0); i < m; i++) { const uu = u + (r() - 0.5) * 0.4, qq = surf(round ? uu : clamp(uu, 0.02, len - 0.02), v + (r() - 0.5) * 0.2); if (skip && skip(uu, v)) continue; leafAt(qq, 0.3 + r() * 0.26 * (0.6 + thin)); leaves++; }
        a += (r() - 0.5) * 0.8 + (PI / 2 - a) * 0.25; u += Math.cos(a) * 0.2; v += Math.max(0.05, Math.sin(a) * 0.2);
      }
    }
    if (!idx.length) return 0;
    const G = new Z.S.BufferGeometry(); G.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new Z.S.Float32BufferAttribute(nor, 3)); G.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2)); G.setIndex(idx);
    const m = new Z.S.Mesh(G, M.ivy); m.castShadow = false; m.receiveShadow = true; const g = new Z.S.Group(); g.add(m); const _d = new Z.M.Vector3(), _u = new Z.M.Vector3(0, 1, 0);
    for (const [a, b] of stems) { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz); if (L < 0.05) continue; const s = new Z.S.Mesh(C(0.011, 0.014, L, 4), M.bark); s.position.set((a.x + b.x) / 2 + a.nx * 0.015 - ox, (a.y + b.y) / 2, (a.z + b.z) / 2 + a.nz * 0.015 - oz); s.quaternion.setFromUnitVectors(_u, _d.set(dx / L, dy / L, dz / L)); s.castShadow = false; g.add(s); }
    W().mergeGroupByMat(g); c.statics.add(g); c.wild.ivy = (c.wild.ivy || 0) + leaves; return leaves;
  };
  // a flat wall from (ax, az) to (bx, bz) as seen from outside (its outside to the left of the way a to b is wrong: pass n)
  WD.ivyWall = (c, ax, az, bx, bz, nx, nz, y0, h, r, dens, skip) => { const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L; return WD.ivy(c, (u, v) => ({ x: ax + dx * u, y: y0 + v, z: az + dz * u, nx, nz }), L, h, r, dens, skip); };
  // on a frame's wall, in its own coordinates; side: 'x' a wall across z = k, 'z' a wall across x = k
  WD.ivyFrame = (c, f, side, k, a, b, out, y0, h, r, dens, skip) => { const p = side === 'x' ? f.toW(a, k) : f.toW(k, a), q = side === 'x' ? f.toW(b, k) : f.toW(k, b), o = side === 'x' ? f.toW(a, k + out) : f.toW(k + out, a); return WD.ivyWall(c, p[0], p[1], q[0], q[1], o[0] - p[0], o[1] - p[1], f.base + y0, h, r, dens, skip); };
  WD.ivyRound = (c, x, z, R, y0, h, r, dens, arc = PI * 2) => { const a0 = r() * 6.28; return WD.ivy(c, (u, v) => { const a = a0 + u / R, k = typeof R === 'number' ? R : 1; return { x: x + Math.cos(a) * k, y: y0 + v, z: z + Math.sin(a) * k, nx: Math.cos(a), nz: Math.sin(a) }; }, R * arc, h, r, dens, null, true); };
  function* overgrow(c, r) {
    const Wd = W(), L = c.landmark;
    if (L) for (const p of L.parts) {
      if (!p) continue;
      if (p.kind === 'tower') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (r() < 0.7) { yield; WD.ivyRound(c, p.x + sx * 2.52, p.z + sz * 2.52, 0.24, Wd.heightAt(p.x + sx * 2.6, p.z + sz * 2.6) - 0.1, 1.6 + r() * 2.4, r, 2.2); } }
      if (p.kind === 'elevator' && p.bins) for (const [x, z, R] of p.bins) if (r() < 0.75) { yield; WD.ivyRound(c, x, z, R + 0.02, Wd.heightAt(x, z) - 0.1, 5 + r() * 6, r, 1.0, 1.6 + r() * 2); }
      yield;
    }
    const T = c.tower && c.tower.rec; if (T && T.hw && T.toW) { const f = { toW: T.toW, base: Math.min(...[[-1, -1], [1, 1], [-1, 1], [1, -1]].map(([a, b]) => { const [x, z] = T.toW(a * T.hw, b * T.hd); return Wd.heightAt(x, z); })) }, near = (side, k, u0) => (u, v) => v < 3.2 && (T.doors || []).some(d => { const [x, z] = side === 'x' ? T.toW(u0 + u, k) : T.toW(k, u0 + u); return Math.hypot(d.x - x, d.z - z) < 2.6; });
      for (const [side, k, a, out] of [['x', T.hd, T.hw, 1], ['z', T.hw, T.hd, 1], ['z', -T.hw, T.hd, -1]]) if (r() < 0.75) { const s = -a + r() * a * 0.8, e = Math.min(a, s + 3 + r() * 5); WD.ivyFrame(c, f, side, k + out * 0.13, s, e, out, -0.1, 8 + r() * 9, r, 1, near(side, k, s)); yield; } }
    if (c.country && c.country.tower && c.country.tower.legs) for (const [x, z] of c.country.tower.legs) if (r() < 0.6) { yield; WD.ivyRound(c, x, z, 0.16, Wd.heightAt(x, z) - 0.1, 1.5 + r() * 2.2, r, 2.4); }
    if (c.country && c.country.silos) for (const s of c.country.silos) if (s && s.x != null && s.r) WD.ivyRound(c, s.x, s.z, s.r + 0.03, Wd.heightAt(s.x, s.z) - 0.1, 3 + r() * 3.5, r, 1.1, 2 + r() * 2.5);
  }

  // ---------------------------------------------------------------- the edge of the woods
  function* woodsEdge(c, inf, r) {
    const Wd = W(), CH = Wd.CH, wood = inf.biome === 'forest', nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([i, j]) => { const b = Wd.chunkInfo(c.cx + i, c.cz + j).biome; return wood ? b !== 'forest' : b === 'forest'; });
    if (!nb.length && !wood) return; if (!inf.cx && !inf.cz) return;
    const fits = (x, z, rad) => c.free(x, z, rad) && !Z.Town.covered(c, x, z) && Wd.waterAt(x, z) == null;
    // logs: along the edge, and now and then one deep in the woods
    for (let k = 0, n = nb.length ? 1 + ((r() * 3) | 0) : r() < 0.6 ? 1 : 0; k < n; k++) for (let t = 0; t < 14; t++) {
      const e = nb.length ? nb[(r() * nb.length) | 0] : null, d = wood ? 6 + r() * 10 : 14 + r() * 4, s = (r() - 0.5) * 32, x = e ? c.ox + (e[0] ? e[0] * d : s) : c.ox + (r() - 0.5) * 32, z = e ? c.oz + (e[1] ? e[1] * d : s) : c.oz + (r() - 0.5) * 32, L = 3 + r() * 3.4;
      if (!fits(x, z, L * 0.42)) continue; log(c, x, z, r, L, 0.17 + r() * 0.17); yield; break;
    }
    yield;
    // undergrowth: thickest right at the edge
    let n = 0; for (const e of nb) for (let k = 0; k < (wood ? 26 : 15); k++) {
      const d = 20 - Math.pow(r(), 1.7) * (wood ? 11 : 5) - 0.4, s = (r() - 0.5) * 39, x = c.ox + (e[0] ? e[0] * d : s), z = c.oz + (e[1] ? e[1] * d : s); if (!fits(x, z, 0.4)) continue; const q = 0.55 + r() * 0.75;
      c.bushes.push({ x, y: Wd.heightAt(x, z) - 0.05, z, yaw: r() * 6.28, s: q, v: 16 + ((r() * 5) | 0), tint: Z.Trees.tint(x, z), n: 0 }); if (q > 0.7) c.shrubs.push(x, z, 0.85 * q); for (let i = 0; i < 2; i++) c.weeds.push([x + (r() - 0.5) * 1.4, z + (r() - 0.5) * 1.4, 0.8 + r() * 0.7]); n++;
    }
    c.wild.undergrowth = n;
  }

  // ---------------------------------------------------------------- everything for one block
  WD.build = function* (c, inf, urban) {
    const Wd = W(); if (Wd.gen < 16) return;
    const r = Z.rng(Wd.hash(c.cx, c.cz, (Wd.theme.seed ^ 0x16a11d) | 0) | 0); c.wild = c.wild || {}; c.weeds = c.weeds || []; c.bushes = c.bushes || []; c.shrubs = c.shrubs || [];
    if (inf.pond) yield* pond(c, inf.pond, r);
    if (!urban && Z.Trees && Z.Trees.on) { yield* edges(c, inf, r); yield* woodsEdge(c, inf, r); }
    if (Z.Destruct) { if (!urban) yield* gear(c, r); yield* junk(c, inf, urban, r); }
    yield; yield* overgrow(c, r);
  };
})();
