// Round 11j (world generator 14): more places out in the country and at the edge of town. A salvage yard with stacks of
// crushed cars, a press and a crane you can climb; a water works with pumps, open tanks and a catwalk; a campground with
// a bathhouse, a pavilion and campers; a radio mast with its shack; double-wide trailers; A-frame cabins with a loft; a
// rusted tractor, and what goes on farmhouses, barns and sheds. Each stands on its own footing and has real collision.
(() => {
  const Z = window.Z;
  const U = (Z.Rural = {});
  const W = () => Z.World, F = (...a) => Z.Country.frame(...a), IM = () => Z.Interiors.mats();
  const C = (a, b, h, n = 10, open = false) => Z.Geo.cylinder(a, b, h, n, 1, open), PI = Math.PI;
  U.KINDS = ['junkyard', 'waterworks', 'campground', 'radio', 'doublewide'];

  // ---------------------------------------------------------------- pieces shared by all of them
  // the yard's own coordinates: x along the road, z away from it, turned into the world; at() sets a building's frame in it
  const yard = (c, x, z, theta) => { const ct = Math.cos(theta), st = Math.sin(theta), toW = (a, b) => [x + a * ct + b * st, z - a * st + b * ct]; return { x, z, theta, toW, at: (a, b, hw, hd, turn = 0) => F(c, ...toW(a, b), theta + turn, hw, hd), keep: (a, b, r) => c.avoid.push([...toW(a, b), r]) }; };
  // a wall along x (at z = k) or z (at x = k), from height y up, with openings [{a, b, y0, y1}] measured from y
  function wall(f, axis, k, a0, a1, y, h, mat, ops = [], cm = 'wood', t = 0.12) {
    const put = (a, b, y0, y1) => { if (b - a < 0.03 || y1 - y0 < 0.03) return; const m = (a + b) / 2, my = y + (y0 + y1) / 2; if (axis === 'x') { f.box(b - a, y1 - y0, t, mat, m, my, k); if (y0 < 1.9) f.colBox(a, b, k - t / 2, k + t / 2, y + y0 - (y0 ? 0 : 0.2), y + y1, cm); } else { f.box(t, y1 - y0, b - a, mat, k, my, m); if (y0 < 1.9) f.colBox(k - t / 2, k + t / 2, a, b, y + y0 - (y0 ? 0 : 0.2), y + y1, cm); } };
    let cur = a0; for (const o of ops.slice().sort((p, q) => p.a - q.a)) { put(cur, o.a, 0, h); put(o.a, o.b, 0, o.y0 || 0); put(o.a, o.b, o.y1, h); cur = o.b; if (o.pane) { const m = (o.a + o.b) / 2, my = y + (o.y0 + o.y1) / 2, hh = o.y1 - o.y0, G = W().M.glass; if (axis === 'x') { f.box(o.b - o.a, hh, 0.02, G, m, my, k).castShadow = false; f.box(0.04, hh, 0.05, W().M.paintW, m, my, k); f.colBox(o.a, o.b, k - 0.03, k + 0.03, y + o.y0, y + o.y1, 'glass'); } else { f.box(0.02, hh, o.b - o.a, G, k, my, m).castShadow = false; f.box(0.05, hh, 0.04, W().M.paintW, k, my, m); f.colBox(k - 0.03, k + 0.03, o.a, o.b, y + o.y0, y + o.y1, 'glass'); } } }
    put(cur, a1, 0, h);
  }
  const win = (a, b, y0 = 1.0, y1 = 1.9, pane = true) => ({ a, b, y0, y1, pane }), door = (a, b, y1 = 2.05) => ({ a, b, y1 });
  const loot = (c, f, lx, lz, y, tier = 1) => { const [x, z] = f.toW(lx, lz); c.loot.push({ x, z, y: f.base + y, tier }); };
  const lamp = (c, f, lx, ly, lz, i, d, r, color = 0xffb066) => { const [x, z] = f.toW(lx, lz); c.emitters.push({ x, y: f.base + ly, z, color: new Z.M.Color(color), i, d, flick: 0.12, dead: r() < 0.5 }); };
  const slab = (f, x0, x1, z0, z1, y, mat, col = 'stone') => { f.box(x1 - x0, 0.1, z1 - z0, mat, (x0 + x1) / 2, y - 0.05, (z0 + z1) / 2); f.floorCol(x0, x1, z0, z1, y).mat = col; };
  const solid = (f, w, h, d, mat, lx, y, lz, cm = 'wood', uv = 0.6) => { const m = f.box(w, h, d, mat, lx, y + h / 2, lz, uv); f.colBox(lx - w / 2, lx + w / 2, lz - d / 2, lz + d / 2, y, y + h, cm); return m; };
  // a ladder on a frame's face: at (lx, lz), facing out along (nx, nz), from y0 to y1, letting you off at (ex, ez) on height ey
  function ladder(c, f, lx, lz, nx, nz, y0, y1, ex, ez, ey, mat) {
    const M = W().M; mat = mat || M.steel; const side = nz ? [1, 0] : [0, 1];
    for (const s of [-0.24, 0.24]) f.box(0.05, y1 - y0 + 0.9, 0.05, mat, lx + side[0] * s, (y0 + y1 + 0.9) / 2, lz + side[1] * s); for (let y = y0 + 0.3; y < y1 + 0.05; y += 0.3) f.box(side[0] ? 0.46 : 0.035, 0.035, side[1] ? 0.46 : 0.035, mat, lx, y, lz);
    const [x, z] = f.toW(lx, lz), [qx, qz] = f.toW(lx + nx, lz + nz), [wx, wz] = f.toW(ex, ez), l = { x, z, nx: qx - x, nz: qz - z, y0: f.base + y0, y1: f.base + y1, ex: wx, ez: wz, ey: f.base + ey }; (c.ladders || (c.ladders = [])).push(l); return l;
  }
  // a rail with posts between two points at height y; col: it stops you
  function rail(f, x0, z0, x1, z1, y, mat, col = true, h = 1.05) {
    const L = Math.hypot(x1 - x0, z1 - z0), ax = Math.abs(x1 - x0) > Math.abs(z1 - z0); if (L < 0.15) return; const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    for (const k of [h, h * 0.52]) f.box(ax ? L : 0.045, 0.045, ax ? 0.045 : L, mat, mx, y + k, mz); const n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i <= n; i++) f.box(0.05, h, 0.05, mat, x0 + (x1 - x0) * i / n, y + h / 2, z0 + (z1 - z0) * i / n);
    if (col) f.colBox(Math.min(x0, x1) - 0.04, Math.max(x0, x1) + 0.04, Math.min(z0, z1) - 0.04, Math.max(z0, z1) + 0.04, y, y + h, 'metal');
  }
  // a fence round a yard that follows the ground. runs: [x0, z0, x1, z1] in the yard's coordinates; kind 'chain' or 'sheet'
  function* fence(c, Y, runs, kind, r, h = 2.3) {
    const Wd = W(), M = Wd.M, g = new Z.S.Group(); g.position.set(Y.x - c.ox, 0, Y.z - c.oz);
    const put = (geo, mat, x, y, z) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x - Y.x, y, z - Y.z); m.receiveShadow = true; m.castShadow = mat !== IM().chain; g.add(m); return m; };
    for (const [a, b, e, d] of runs) {
      const [x0, z0] = Y.toW(a, b), [x1, z1] = Y.toW(e, d), L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / (kind === 'sheet' ? 1.25 : 2.4))), ax = Math.abs(x1 - x0) > Math.abs(z1 - z0), s = L / n;
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, gy = Wd.heightAt(x, z); if (kind !== 'sheet' || i % 2 === 0) put(Wd.boxGeo(0.07, h + 0.4, 0.07, 1), kind === 'sheet' ? M.wood : M.steel, x, gy + (h - 0.1) / 2, z); }
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * (i + 0.5) / n, z = z0 + (z1 - z0) * (i + 0.5) / n, ga = Wd.heightAt(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n), gb = Wd.heightAt(x0 + (x1 - x0) * (i + 1) / n, z0 + (z1 - z0) * (i + 1) / n), gy = Math.min(ga, gb), top = Math.max(ga, gb) + h;
        if (kind === 'sheet') { const hh = top - gy + 0.05 + (r() - 0.5) * 0.3, m = put(Wd.boxGeo(ax ? s + 0.06 : 0.04, hh, ax ? 0.04 : s + 0.06, 0.6), [M.roof, M.rust, M.roof, M.steel, M.rust][(r() * 5) | 0], x, gy + hh / 2 - 0.05, z); if (ax) m.rotation.z = (r() - 0.5) * 0.05; else m.rotation.x = (r() - 0.5) * 0.05; }
        else { const m = put(Wd.boxGeo(ax ? s : 0.015, h - 0.1, ax ? 0.015 : s, 2.4), IM().chain, x, (ga + gb) / 2 + h / 2, z), sl = Math.atan2(gb - ga, s) * Math.sign(ax ? x1 - x0 : z1 - z0); void sl; const t = put(Wd.boxGeo(ax ? s : 0.045, 0.045, ax ? 0.045 : s, 1), M.steel, x, (ga + gb) / 2 + h, z); void m; void t; for (let k = 0; k < 2; k++) put(Wd.boxGeo(ax ? s : 0.015, 0.015, ax ? 0.015 : s, 1), M.iron, x, (ga + gb) / 2 + h + 0.12 + k * 0.12, z); }
        c.addCol({ t: 'b', x0: Math.min(x - (ax ? s / 2 : 0.05), x + (ax ? s / 2 : 0.05)), x1: x + (ax ? s / 2 : 0.05), z0: z - (ax ? 0.05 : s / 2), z1: z + (ax ? 0.05 : s / 2), y0: gy - 0.2, y1: top + (kind === 'sheet' ? 0 : 0.25), mat: 'metal' });
      }
      yield;
    }
    Wd.mergeGroupByMat(g); g.userData.cullRadius = 24; c.statics.add(g);
  }
  // a gate leaf swung open at the end of a run
  const leaf = (f, lx, lz, L, turn, chain = true) => { const M = W().M, g = new Z.S.Group(), mk = (geo, m, x, y) => { const q = new Z.S.Mesh(geo, m); q.position.set(x, y, 0); g.add(q); }; if (chain) mk(W().boxGeo(L, 1.95, 0.015, 2.4), IM().chain, L / 2, 1.1); else mk(W().boxGeo(L, 1.9, 0.04, 0.6), M.roof, L / 2, 1.1); for (const y of [0.12, 2.1]) mk(W().boxGeo(L, 0.05, 0.05, 1), M.steel, L / 2, y); for (const x of [0, L]) mk(W().boxGeo(0.05, 2.0, 0.05, 1), M.steel, x, 1.1); g.position.set(lx, 0, lz); g.rotation.y = turn; f.g.add(g); };
  const lane = (c, Y, x0, z0, x1, z1, w, mat, uv = 0.3) => { const [a, b] = Y.toW(x0, z0), [e, d] = Y.toW(x1, z1); c.statics.add(W().ribbon(a, b, e, d, w, 0.035, mat, c.ox, c.oz, uv)); c.cover.push([Math.min(a, e) - w / 2, Math.max(a, e) + w / 2, Math.min(b, d) - w / 2, Math.max(b, d) + w / 2]); };
  const tyre = (f, lx, y, lz, tilt = 0) => { const m = f.add(Z.Geo.torus(0.3, 0.11, 8, 14), W().M.rubber, lx, y, lz); m.rotation.x = PI / 2 + tilt; return m; };
  const drum = (f, lx, lz, mat, y = 0) => { f.add(C(0.29, 0.29, 0.88, 14), mat, lx, y + 0.44, lz); for (const k of [0.28, 0.6]) f.add(Z.Geo.torus(0.292, 0.015, 5, 16), mat, lx, y + k, lz, PI / 2); f.colCirc(lx, lz, 0.3, y, y + 0.88, 'metal'); };
  // a box on wheels or blocks that you can go into: a site office or a camper. Its long side with the door faces local -z
  function van(c, f, o, r) {
    const Wd = W(), M = Wd.M, { L, D, h = 2.35, y = 0.55, mat, dx = 0, wins = [], back = [], ends = [] } = o, hw = L / 2, hd = D / 2;
    slab(f, -hw, hw, -hd, hd, y, M.wood, 'wood'); f.box(L, 0.16, D, M.iron, 0, y - 0.18, 0); f.box(L - 0.1, 0.03, D - 0.1, M.tile, 0, y - 0.005, 0);
    wall(f, 'x', -hd, -hw, hw, y, h, mat, [door(dx - 0.45, dx + 0.45), ...wins]); wall(f, 'x', hd, -hw, hw, y, h, mat, back); for (const s of [-1, 1]) wall(f, 'z', s * hw, -hd, hd, y, h, mat, ends[s < 0 ? 0 : 1] || []);
    f.box(L + 0.16, 0.12, D + 0.16, o.roof || M.paintW, 0, y + h + 0.05, 0); if (o.stripe) f.box(L + 0.01, 0.22, D + 0.14, o.stripe, 0, y + 0.55, 0).scale.set(1, 1, 0.985);
    f.colBox(-hw, hw, -hd, hd, y + h, y + h + 0.12, 'metal'); f.box(0.86, 2.0, 0.05, M.paintW, dx - 0.45 - 0.4, y + 1.02, -hd - 0.12).rotation.y = 0.12; // the door swung back flat on the wall
    f.ramp(dx, 1.0, -hd, -1, y); const dep = f.base - f.lo + 0.3; if (o.wheels) { for (const s of [-1, 1]) for (const k of [-0.42, 0.42]) { const m = f.add(C(0.36, 0.36, 0.22, 16), M.rubber, k + L * 0.08, 0.3, s * (hd - 0.05)); m.rotation.x = PI / 2; f.add(C(0.2, 0.2, 0.24, 10), M.steel, k + L * 0.08, 0.3, s * (hd - 0.05), PI / 2); } f.box(1.3, 0.08, 0.1, M.iron, hw + 0.6, y - 0.18, 0); f.box(0.08, 0.5, 0.08, M.iron, hw + 1.1, 0.12, 0); }
    else for (const a of [-hw + 0.5, 0, hw - 0.5]) for (const s of [-1, 1]) f.box(0.4, y + dep, 0.4, M.concrete, a, (y - dep) / 2 - 0.1, s * (hd - 0.3)); f.colBox(-hw, hw, -hd, hd, -0.2, y - 0.1, 'metal'); void r;
    return { in: f.toW(dx, -hd + 0.7), out: f.toW(dx, -hd - 3.4), floor: f.base + y };
  }

  // ---------------------------------------------------------------- the salvage yard
  function crushed(f, lx, y, lz, r) { // a car pressed flat: 0.62 m high
    const M = W().M, m = M.cars[(r() * M.cars.length) | 0], t = (r() - 0.5) * 0.05; f.box(3.9, 0.3, 1.66, m, lx, y + 0.17, lz).rotation.y = t; f.box(3.3, 0.17, 1.52, r() < 0.4 ? M.rust : m, lx + (r() - 0.5) * 0.4, y + 0.43, lz).rotation.y = -t; f.box(1.7, 0.07, 1.44, M.iron, lx - 0.1, y + 0.53, lz); f.box(1.5, 0.05, 1.3, M.glass, lx, y + 0.575, lz);
    for (const s of [-1, 1]) { f.box(0.14, 0.12, 1.5, M.steel, lx + s * 1.98, y + 0.2, lz).rotation.y = (r() - 0.5) * 0.3; for (const k of [-1.25, 1.25]) f.add(C(0.26, 0.26, 0.1, 10), M.rubber, lx + k, y + 0.18, lz + s * 0.82, PI / 2 + (r() - 0.5) * 0.3); f.box(0.5, 0.2, 0.05, m, lx + (r() - 0.5) * 2, y + 0.3, lz + s * 0.86).rotation.z = (r() - 0.5) * 0.6; }
  }
  const stack = (f, lx, lz, n, r) => { for (let k = 0; k < n; k++) crushed(f, lx + (r() - 0.5) * 0.16, k * 0.62, lz + (r() - 0.5) * 0.12, r); f.colBox(lx - 1.95, lx + 1.95, lz - 0.83, lz + 0.83, -0.3, n * 0.62, 'metal'); };
  function heap(f, lx, lz, rad, h, r, n = 34) { // a pile of scrap: a low cone under bent sheets, pipes, drums and wheels
    const M = W().M; f.add(C(rad * 0.25, rad, h * 0.8, 9), M.rust, lx, h * 0.4 - 0.1, lz); const ms = [M.rust, M.steel, M.iron, M.rust, M.cars[0], M.cars[2], M.roof];
    for (let i = 0; i < n; i++) { const a = r() * PI * 2, q = Math.sqrt(r()), y = h * 0.82 * (1 - q) + 0.06, x = lx + Math.cos(a) * rad * q, z = lz + Math.sin(a) * rad * q, k = r(), m = ms[(r() * ms.length) | 0]; let e; if (k < 0.45) e = f.box(0.4 + r() * 0.9, 0.05 + r() * 0.12, 0.3 + r() * 0.6, m, x, y, z); else if (k < 0.7) e = f.add(C(0.04, 0.04, 0.8 + r() * 1.3, 6), m, x, y, z); else if (k < 0.82) e = tyre(f, x, y, z); else if (k < 0.92) e = f.add(C(0.25, 0.25, 0.7, 10), m, x, y, z); else e = f.box(0.5, 0.5, 0.5, M.paintW, x, y, z); e.rotation.set(r() * 1.2, r() * 6, r() * 1.2); }
    f.colCirc(lx, lz, rad * 0.88, -0.2, h * 0.3, 'metal'); f.colCirc(lx, lz, rad * 0.55, h * 0.3, h * 0.62, 'metal');
  }
  function crane(c, f, r) { // a tower crane on a lattice mast; a ladder up its front to the cab platform
    const M = W().M, m = IM().yellow, H = 8.4, s = 0.62; f.box(2.6, 0.5, 2.6, M.concrete, 0, 0.1, 0); f.colBox(-1.3, 1.3, -0.75, 1.3, -0.5, 0.35, 'stone'); f.box(1.2, 0.36, 0.5, M.concrete, 0, 0.0, -1.5);
    for (const a of [-s, s]) for (const b of [-s, s]) f.box(0.13, H + 2.9, 0.13, m, a, (H + 2.9) / 2, b); f.colBox(-s, s, -s, s, 0, H - 0.1, 'metal');
    for (let y = 0.5, k = 0; y < H + 1.4; y += 1.32, k++) for (const q of [-1, 1]) { f.box(2 * s, 0.07, 0.07, m, 0, y, q * s); f.box(0.07, 0.07, 2 * s, m, q * s, y, 0); const l = Math.hypot(2 * s, 1.32), an = Math.atan2(1.32, 2 * s) * (k % 2 ? 1 : -1); f.box(l, 0.05, 0.05, m, 0, y + 0.66, q * s).rotation.z = an; f.box(0.05, 0.05, l, m, q * s, y + 0.66, 0).rotation.x = an; }
    slab(f, -1.5, 1.5, -0.72, 1.9, H, M.steel, 'metal'); rail(f, -1.5, 1.9, 1.5, 1.9, H, m); for (const q of [-1, 1]) { rail(f, q * 1.5, -0.72, q * 1.5, 1.9, H, m); rail(f, q * 1.5, -0.72, q * 0.42, -0.72, H, m); }
    // the cab: a glazed box on the platform's right, open at the back
    f.box(0.9, 0.95, 0.06, m, 1.0, H + 0.48, -0.55); f.box(0.9, 0.85, 0.02, M.glass, 1.0, H + 1.4, -0.55); f.box(1.0, 0.07, 1.3, m, 1.0, H + 1.88, 0.0); f.box(0.4, 0.45, 0.4, M.iron, 1.05, H + 0.28, 0.15); f.box(0.4, 0.5, 0.08, M.iron, 1.05, H + 0.72, 0.36); f.box(0.25, 0.75, 0.25, M.iron, 0.75, H + 0.38, -0.32);
    const top = new Z.S.Group(), ad = (geo, mt, x, y, z, rx = 0, ry = 0, rz = 0) => { const q = new Z.S.Mesh(geo, mt); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); top.add(q); }, bx = (a, b, d) => W().boxGeo(a, b, d, 0.5), J = 10.5, y0 = H + 2.9;
    ad(C(0.7, 0.7, 0.35, 16), M.iron, 0, y0 + 0.1, 0); for (const q of [-0.35, 0.35]) ad(bx(J + 4, 0.1, 0.1), m, (J - 4) / 2, y0 + 0.35, q); ad(bx(J + 3, 0.1, 0.1), m, (J - 3) / 2, y0 + 1.15, 0); for (let x = -3.6, k = 0; x < J - 0.4; x += 0.95, k++) for (const q of [-1, 1]) ad(bx(0.05, 1.05, 0.05), m, x + 0.45, y0 + 0.75, q * 0.18, q * -0.38, 0, k % 2 ? 0.75 : -0.75);
    ad(bx(1.4, 1.2, 1.0), M.concrete, -3.3, y0 - 0.2, 0); ad(bx(0.1, 2.4, 0.1), m, 0, y0 + 1.9, 0); for (const [e, w] of [[J - 1, 1], [-3.4, 1]]) ad(C(0.02, 0.02, Math.hypot(e, 1.9), 4), M.iron, e / 2, y0 + 2.1, 0, 0, 0, Math.atan2(-1.9, e) * w + PI / 2);
    const mx = J - 2.2; for (const q of [-0.15, 0.15]) ad(C(0.02, 0.02, y0 - 4.6, 4), M.iron, mx + q, (y0 + 0.3 + 4.6) / 2 + 0.1, 0); ad(C(0.75, 0.75, 0.35, 18), M.iron, mx, 4.45, 0); for (let i = 0; i < 7; i++) ad(bx(0.3 + r() * 0.5, 0.08, 0.3), [M.rust, M.steel][i % 2], mx + (r() - 0.5) * 0.9, 4.22 - r() * 0.2, (r() - 0.5) * 0.9, r(), r() * 3, r());
    top.rotation.y = r() * PI * 2; f.g.add(top); lamp(c, f, 0, H + 1.7, 1.0, 1.5, 8, r);
    loot(c, f, -0.9, 1.4, H + 0.05, 3); return ladder(c, f, 0, -0.78, 0, -1, 0.05, H - 0.05, 0, -0.1, H, m);
  }
  U.junkyard = function* (c, Y, r) {
    const Wd = W(), M = Wd.M, X = 17.6, Z0 = -6.4, Z1 = 6.9, out = { kind: 'junkyard', ways: [], ladders: [], stacks: 0 };
    lane(c, Y, -13, -9.4, -13, 1.2, 4.4, M.gravel); lane(c, Y, -16.5, 0.0, 17, 0.0, 3.2, M.soil, 0.2); // the way in and the lane between the rows
    yield* fence(c, Y, [[-X, Z0, -15.6, Z0], [-10.4, Z0, X, Z0], [-X, Z0, -X, Z1], [X, Z0, X, 2.4], [X, 4.0, X, Z1], [-X, Z1, X, Z1]], 'sheet', r); // one sheet is gone at the back corner
    { const f = Y.at(-13, Z0, 2.6, 0.4); leaf(f, -2.5, -0.1, 2.4, 1.9, false); leaf(f, 2.5, -0.1, 2.4, PI - 1.75, false); for (const s of [-1, 1]) { f.box(0.18, 4.4, 0.18, M.pole, s * 2.62, 2.1, 0); f.colBox(s * 2.62 - 0.1, s * 2.62 + 0.1, -0.1, 0.1, -0.3, 4.3, 'wood'); } f.box(5.5, 0.9, 0.08, M.rust, 0, 3.8, 0); Z.Yards.sign(f, 'AUTO SALVAGE', 0, 3.8, -0.08, 4.8, 0.7, IM().yellow, PI); f.done(6); }
    { // the guard's shack by the gate
      const f = Y.at(-6.1, -4.9, 1.2, 1.2), m = M.siding; f.footing(2.4, 2.4); slab(f, -1.2, 1.2, -1.2, 1.2, 0.08, M.wood, 'wood'); wall(f, 'z', -1.15, -1.15, 1.15, 0.08, 2.3, m, [win(-0.7, 0.7)]); wall(f, 'z', 1.15, -1.15, 1.15, 0.08, 2.3, m); wall(f, 'x', -1.15, -1.15, 1.15, 0.08, 2.3, m, [win(-0.6, 0.6)]); wall(f, 'x', 1.15, -1.15, 1.15, 0.08, 2.3, m, [door(-0.45, 0.45)]);
      f.box(2.8, 0.1, 2.8, M.roof, 0, 2.46, 0); solid(f, 0.5, 0.85, 1.4, M.wood, -0.85, 0.08, -0.3); f.box(0.3, 0.24, 0.3, M.iron, -0.85, 1.05, -0.6); f.box(0.05, 0.6, 0.8, M.wood, 1.05, 1.5, 0.1); for (let k = 0; k < 8; k++) f.box(0.02, 0.09, 0.04, M.steel, 1.0, 1.62 - (k % 2) * 0.22, -0.2 + (k >> 1) * 0.2); loot(c, f, -0.85, 0.15, 0.95, 1); f.ramp(0, 0.9, 1.2, 1, 0.08); f.cover(-1.2, 1.2, -1.2, 1.2); f.done(3); Y.keep(-6.1, -4.9, 1.9);
      out.ways.push({ name: 'guard shack', pts: [f.toW(0, 3.0), f.toW(0, 0.3)] });
    }
    { // the office, a trailer on blocks across from the gate
      const f = Y.at(-12.6, 4.9, 3.6, 1.4), I = IM(), v = van(c, f, { L: 7, D: 2.7, mat: M.siding, dx: 1.6, wins: [win(-2.6, -1.0), win(2.5, 3.2)], back: [win(-2.4, -1.4)], ends: [[win(-0.5, 0.5)], []] }, r), y = 0.55;
      solid(f, 1.5, 0.76, 0.7, M.wood, -2.3, y, -0.2); f.box(0.45, 0.32, 0.05, M.iron, -2.4, y + 1.0, -0.3); f.box(0.36, 0.24, 0.02, I.screen, -2.4, y + 1.0, -0.27); f.box(0.45, 0.08, 0.45, M.iron, -2.3, y + 0.45, 0.5); f.box(0.45, 0.5, 0.07, M.iron, -2.3, y + 0.75, 0.72); f.colBox(-2.5, -2.1, 0.3, 0.75, y, y + 0.9, 'metal');
      for (let k = 0; k < 3; k++) solid(f, 0.46, 1.3, 0.55, M.steel, -0.9 + k * 0.48, y, 0.98, 'metal'); solid(f, 1.7, 0.42, 0.75, M.fabricA || M.rust, 2.4, y, 0.9); f.box(1.7, 0.45, 0.2, M.fabricA || M.rust, 2.4, y + 0.6, 1.2); f.box(1.2, 0.8, 0.03, M.wood, 0.4, y + 1.5, 1.25); for (let k = 0; k < 6; k++) f.box(0.16, 0.2, 0.01, k % 2 ? I.yellow : M.paintW, -0.05 + (k % 3) * 0.4, y + 1.35 + (k > 2 ? 0.3 : 0), 1.23);
      loot(c, f, -2.0, -0.2, y + 0.8, 2); loot(c, f, 2.4, 0.8, y + 0.5, 1); lamp(c, f, 0, y + 2.1, 0, 1.6, 7, r); f.cover(-3.6, 3.6, -1.5, 1.5); f.done(6); Y.keep(-12.6, 4.6, 4.2); Y.keep(-11, 1.6, 1.4); out.ways.push({ name: 'office', pts: [v.out, v.in], floor: v.floor });
    }
    yield;
    // rows of pressed cars: along the back wall and by the road side; low ones beside high ones, so you can climb
    const put = (a, b, n) => { const f = Y.at(a, b, 2.0, 0.9); stack(f, 0, 0, n, r); f.done(4); Y.keep(a, b, 2.3); out.stacks++; };
    const ns = [2, 4, 5, 3, 1]; for (let i = 0; i < 5; i++) put(-5.2 + i * 4.15 + (r() - 0.5) * 0.2, 5.6, Math.max(1, ns[(i + ((r() * 5) | 0)) % 5])), yield;
    for (const [a, n] of [[-1.6, 3], [14.9, 4]]) put(a, -5.1, n + ((r() * 2) | 0) - 1); put(14.8, 2.7, 1); yield;
    { // the press: a frame with a ram, a car half flattened in it
      const f = Y.at(9.4, -4.4, 2.8, 1.3); f.footing(5.2, 2.4); solid(f, 5.2, 0.45, 2.4, M.iron, 0, 0, 0, 'metal'); for (const a of [-2.4, 2.4]) for (const b of [-1.05, 1.05]) f.box(0.28, 3.1, 0.28, IM().yellow, a, 1.75, b); f.box(5.3, 0.4, 2.5, IM().yellow, 0, 3.4, 0); f.box(4.5, 0.25, 2.0, M.iron, 0, 1.65, 0); for (const a of [-1.3, 1.3]) { f.add(C(0.2, 0.2, 1.0, 12), M.iron, a, 2.75, 0); f.add(C(0.11, 0.11, 1.1, 10), M.steel, a, 2.2, 0); }
      crushed(f, 0, 0.45, 0, r); f.box(3.4, 0.4, 1.5, M.cars[1], 0, 1.25, 0); f.colBox(-2.6, 2.6, -1.2, 1.2, 0.4, 3.6, 'metal'); solid(f, 0.6, 1.3, 0.45, IM().yellow, -3.2, 0, 0.6, 'metal'); for (let k = 0; k < 3; k++) f.add(C(0.035, 0.035, 0.05, 8), [IM().red, IM().green, M.iron][k], -3.36 + k * 0.16, 1.05, 0.84, PI / 2); f.done(5); Y.keep(9.4, -4.4, 3.4);
    }
    yield; { const f = Y.at(4.0, -4.3, 1.5, 1.8); out.ladders.push(crane(c, f, r)); f.done(14); Y.keep(4.0, -4.4, 2.6); out.crane = f.toW(0, 0); }
    yield; { const f = Y.at(9.0, 2.6, 1.9, 1.5); heap(f, 0, 0, 1.55, 1.7, r); f.done(4); Y.keep(9.0, 2.6, 2.0); } { const f = Y.at(-0.6, 2.9, 1.5, 1.2); heap(f, 0, 0, 1.25, 1.2, r, 24); f.done(4); Y.keep(-0.6, 2.9, 1.6); }
    { const f = Y.at(-16.4, 0.9, 0.9, 1.4); for (let k = 0; k < 3; k++) for (let i = 0; i < 4 + (k % 2) * 2; i++) tyre(f, 0, 0.11 + i * 0.22, -0.9 + k * 0.8, (r() - 0.5) * 0.08); f.colBox(-0.4, 0.4, -1.3, 1.1, -0.2, 0.95, 'rubber'); f.done(3); Y.keep(-16.4, 0.9, 1.5); }
    { const f = Y.at(-3.5, -4.2, 0.8, 0.8); drum(f, -0.35, 0, M.rust); drum(f, 0.35, 0.1, IM().blue); f.done(2); Y.keep(-3.5, -4.2, 0.9); }
    for (const [a, b, t] of [[4.4, 2.7, 0.15], [-6.9, 2.5, 0.1]]) { const [x, z] = Y.toW(a, b); c.addVehicle(x, z, Y.theta + t, 'wreck'); Y.keep(a, b, 2.6); }
    for (const [a, b] of [[12.4, 0.6], [1.6, 0.9], [-15.6, 2.9]]) { const [x, z] = Y.toW(a, b); c.loot.push({ x, z, y: null, tier: 2 }); } for (let k = 0; k < 40; k++) c.weeds.push([...Y.toW((r() - 0.5) * 34, Z0 + r() * 13), 0.2 + r() * 0.4]);
    out.ways.push({ name: 'lane', pts: [Y.toW(-13, -9), Y.toW(-13, -0.2), Y.toW(0, -0.1), Y.toW(16.2, 0)] }); { const [a, b] = Y.toW(-X, Z0 - 0.3), [e, d] = Y.toW(X, Z1); c.cover.push([Math.min(a, e), Math.max(a, e), Math.min(b, d), Math.max(b, d)]); } yield; return out;
  };

  // ---------------------------------------------------------------- the water works
  U.waterworks = function* (c, Y, r) {
    const Wd = W(), M = Wd.M, I = IM(), X = 17.6, Z0 = -6.4, Z1 = 6.9, out = { kind: 'waterworks', ways: [], ladders: [] };
    lane(c, Y, -13, -9.4, -13, -1.2, 4.0, M.gravel); lane(c, Y, -16, -2.2, 16.5, -2.2, 3.0, M.gravel);
    yield* fence(c, Y, [[-X, Z0, -15.1, Z0], [-10.9, Z0, X, Z0], [-X, Z0, -X, Z1], [X, Z0, X, Z1], [-X, Z1, X, Z1]], 'chain', r);
    { const f = Y.at(-13, Z0, 2.1, 0.4); leaf(f, -2.1, 0.1, 2.0, -1.3); leaf(f, 2.1, 0.1, 2.0, PI + 1.0); Z.Yards.sign(f, 'WATER WORKS', 4.4, 1.6, -0.1, 2.6, 0.55, I.blue, PI); f.done(5); }
    { // the pump house: three pumps on their beds, pipes through the back wall, a board of switches
      const w = 7.4, d = 5.4, h = 3.3, f = Y.at(-13.2, 3.4, w / 2, d / 2), hw = w / 2, hd = d / 2, y = 0.08, m = M.brick; f.footing(w + 0.1, d + 0.1); slab(f, -hw, hw, -hd, hd, y, M.concrete);
      wall(f, 'x', -hd, -hw, hw, y, h, m, [{ a: 0.7, b: 2.7, y1: 2.5 }, win(-2.9, -0.7, 1.4, 2.4)], 'stone', 0.24); wall(f, 'x', hd, -hw, hw, y, h, m, [win(-2.6, -0.6, 1.8, 2.5), win(0.8, 2.6, 1.8, 2.5)], 'stone', 0.24); for (const s of [-1, 1]) wall(f, 'z', s * hw, -hd, hd, y, h, m, s > 0 ? [door(-2.0, -1.1)] : [], 'stone', 0.24);
      f.box(w + 0.5, 0.22, d + 0.5, M.concrete, 0, y + h + 0.1, 0); f.box(0.06, 2.4, 1.95, M.steel, 0.68, y + 1.22, -hd - 1.0); f.box(1.95, 2.4, 0.06, M.steel, 3.72, y + 1.22, -hd - 0.2);
      for (let i = 0; i < 3; i++) { const px = -2.6 + i * 1.75; solid(f, 0.95, 0.3, 2.1, M.concrete, px, y, 1.1, 'stone'); f.add(C(0.33, 0.33, 0.95, 16), I.blue, px, y + 0.68, 0.7, PI / 2); f.add(C(0.24, 0.24, 0.12, 12), M.iron, px, y + 0.68, 0.15, PI / 2); f.add(C(0.42, 0.42, 0.42, 18), I.green, px, y + 0.7, 1.6, PI / 2); f.add(C(0.13, 0.13, 1.6, 10), M.steel, px, y + 1.6, 1.6); f.add(Z.Geo.torus(0.17, 0.025, 6, 16), I.red, px + 0.2, y + 1.7, 1.6, 0, PI / 2); f.colBox(px - 0.44, px + 0.44, 0.1, 2.05, y + 0.3, y + 1.15, 'metal'); }
      f.add(C(0.17, 0.17, 5.2, 12), M.steel, -0.6, y + 2.42, 1.6, 0, 0, PI / 2); solid(f, 0.35, 1.9, 2.0, M.steel, -hw + 0.32, y, -1.4, 'metal'); for (let k = 0; k < 12; k++) f.box(0.02, 0.07, 0.07, [I.red, I.green, I.yellow][k % 3], -hw + 0.51, y + 1.2 + ((k / 4) | 0) * 0.2, -2.1 + (k % 4) * 0.35); for (let k = 0; k < 3; k++) f.add(C(0.13, 0.13, 0.03, 14), M.paintW, -hw + 0.51, y + 1.68, -2.0 + k * 0.45, 0, 0, PI / 2);
      solid(f, 1.3, 0.8, 0.6, M.wood, 1.9 + 0.9, y, hd - 0.55); f.box(0.35, 0.18, 0.2, I.red, 2.6, y + 0.9, hd - 0.5); loot(c, f, 3.0, hd - 0.55, y + 0.85, 2); loot(c, f, -1.7, -1.7, y + 0.02, 1); lamp(c, f, 0, y + 2.9, 0, 2.0, 9, r); f.ramp(1.7, 2.0, -hd, -1, y); f.cover(-hw, hw, -hd, hd); f.done(8); Y.keep(-13.2, 3.4, 4.8);
      out.ways.push({ name: 'pump house', pts: [f.toW(1.7, -hd - 2.6), f.toW(1.7, -hd + 1.2), f.toW(2.6, -hd + 1.15), f.toW(hw + 1.0, -1.55)] });
    }
    yield;
    // two open round tanks with a catwalk across them, stairs at one end and a covered tank at the other
    const f = Y.at(2.6, 1.6, 9.4, 4.2), DY = 2.35, R = 3.75, A = [-4.7, 4.3];
    for (const a of A) {
      f.add(C(R, R + 0.05, 1.5 + (f.base - f.lo), 36, true), M.concrete, a, 0.75 - (f.base - f.lo) / 2, 0); f.add(C(R - 0.3, R - 0.3, 1.0, 36, true), M.concrete, a, 1.0, 0).scale.set(-1, 1, 1); f.add(Z.Geo.torus(R - 0.15, 0.16, 6, 40), M.concrete, a, 1.47, 0, PI / 2);
      f.add(Z.Geo.circle(R - 0.3, 36), I.sludge, a, 1.18, 0, -PI / 2).castShadow = false; f.add(C(0.3, 0.3, 2.2, 12), M.concrete, a, 1.1, 0); for (const s of [-1, 1]) f.box(0.08, 0.3, R - 0.6, M.rust, a, 1.25, s * R / 2); f.add(C(0.55, 0.55, 0.5, 14), I.green, a, DY + 0.45, 0.0).scale.set(1, 0.6, 1);
      for (let k = 0; k < 16; k++) { const t = (k + 0.5) / 16 * PI * 2, [x, z] = f.toW(a + Math.cos(t) * (R - 0.15), Math.sin(t) * (R - 0.15)); c.addCol(Wd.makeOBB(x, z, 0.36, 2 * PI * R / 16 + 0.05, f.theta - t, f.base - 0.3, f.base + 1.5, 'stone')); }
      for (const [p, q] of [[0.68, 0.68], [0.9, 0.36], [0.36, 0.9]]) f.floorCol(a - R * p, a + R * p, -R * q, R * q, 0.95).mat = 'stone'; f.colCirc(a, 0, 0.32, 0, DY - 0.1, 'stone');
    }
    const x0 = -9.6, x1 = 9.55; slab(f, x0, x1, -0.6, 0.6, DY, M.steel, 'metal'); for (const s of [-1, 1]) f.box(x1 - x0, 0.2, 0.08, M.iron, (x0 + x1) / 2, DY - 0.18, s * 0.6); for (const a of [-9.3, -0.2, 8.6]) for (const s of [-0.5, 0.5]) { f.box(0.12, DY, 0.12, M.iron, a, DY / 2 - 0.1, s); f.colBox(a - 0.07, a + 0.07, s - 0.07, s + 0.07, -0.2, DY - 0.1, 'metal'); }
    rail(f, x0, 0.6, x1, 0.6, DY, I.yellow); rail(f, x0 + 1.15, -0.6, x1, -0.6, DY, I.yellow); rail(f, x0, -0.6, x0, 0.6, DY, I.yellow);
    { const L = 3.7, gy = Wd.heightAt(...f.toW(x0 + 0.57, -0.6 - L)) - f.base, n = 11; for (let k = 0; k < n; k++) f.box(1.05, 0.04, 0.3, M.steel, x0 + 0.57, gy + (DY - gy) * (k + 0.6) / n, -0.6 - L + (k + 0.6) * L / n); for (const s of [0.02, 1.12]) { const m = f.box(0.05, 0.16, Math.hypot(L, DY - gy), M.iron, x0 + s, (DY + gy) / 2 - 0.06, -0.6 - L / 2); m.rotation.x = -Math.atan2(DY - gy, L); const q = f.box(0.045, 0.045, Math.hypot(L, DY - gy), I.yellow, x0 + s, (DY + gy) / 2 + 0.98, -0.6 - L / 2); q.rotation.x = -Math.atan2(DY - gy, L); for (const t of [0.05, 0.5, 0.95]) f.box(0.045, 1.0, 0.045, I.yellow, x0 + s, gy + (DY - gy) * t + 0.5, -0.6 - L * (1 - t)); }
      const [ax, az] = f.toW(x0 + 0.04, -0.6), [ex, ez] = f.toW(x0 + 1.1, -0.6 - L), axis = Math.abs(Math.cos(f.theta)) > 0.5 ? 'z' : 'x', dir = (axis === 'x' ? ax - ex : az - ez) > 0 ? 1 : -1; c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis, dir, ya: f.base + gy, yb: f.base + DY, mat: 'metal' });
      out.ways.push({ name: 'catwalk', pts: [f.toW(x0 + 0.57, -0.6 - L - 1.2), f.toW(x0 + 0.57, 0), f.toW(0, 0), f.toW(x1 - 0.5, 0)], floor: f.base + DY }); }
    { // the covered tank: a ladder from the end of the catwalk up to its lid
      const tx = 12.05, TR = 2.4, H = 5.3; f.add(C(TR, TR, H + 0.4, 28), M.paintW, tx, H / 2 - 0.2, 0); for (let k = 0; k < 4; k++) f.add(Z.Geo.torus(TR + 0.01, 0.03, 5, 30), M.steel, tx, 0.7 + k * 1.4, 0, PI / 2); f.colCirc(tx, 0, TR, -0.4, H, 'metal'); f.floorCol(tx - 1.68, tx + 1.68, -1.68, 1.68, H + 0.02).mat = 'metal'; f.add(C(0.4, 0.4, 0.2, 14), M.steel, tx + 0.6, H + 0.1, 0.5);
      rail(f, tx - 1.68, -1.68, tx + 1.68, -1.68, H, I.yellow); rail(f, tx - 1.68, 1.68, tx + 1.68, 1.68, H, I.yellow); rail(f, tx + 1.68, -1.68, tx + 1.68, 1.68, H, I.yellow); rail(f, tx - 1.68, -1.68, tx - 1.68, -0.45, H, I.yellow); rail(f, tx - 1.68, 0.45, tx - 1.68, 1.68, H, I.yellow); f.floorCol(tx - TR - 0.05, tx - 1.6, -0.42, 0.42, H + 0.02);
      out.ladders.push(ladder(c, f, tx - TR - 0.06, 0, -1, 0, DY + 0.03, H - 0.03, tx - 1.2, 0, H + 0.02)); loot(c, f, tx + 0.9, -0.8, H + 0.05, 3);
    }
    f.cover(-9.6, 14.5, -4.2, 4.2); f.done(16); Y.keep(-2.1, 1.6, 4.4); Y.keep(6.9, 1.6, 4.4); Y.keep(14.6, 1.6, 3); Y.keep(-7.2, -0.8, 2.2); yield;
    { // pipes along the back, with wheels, and the dosing tanks by the lane
      const g = Y.at(1.5, 6.15, 9, 0.4); for (const q of [-0.18, 0.18]) g.add(C(0.13, 0.13, 20.5, 10), q > 0 ? I.blue : M.steel, 0, 0.42, q, 0, 0, PI / 2); for (let k = 0; k < 7; k++) g.box(0.16, 0.5, 0.75, M.concrete, -9 + k * 3, 0.1, 0); for (const k of [-6, 0, 6]) { g.add(C(0.03, 0.03, 0.5, 6), M.iron, k, 0.75, 0.18); g.add(Z.Geo.torus(0.2, 0.025, 6, 16), I.red, k, 1.0, 0.18, PI / 2); } g.colBox(-10.2, 10.2, -0.32, 0.32, -0.3, 0.56, 'metal'); g.done(12);
      const t = Y.at(3.5, -5.1, 3.4, 0.9); for (let k = 0; k < 3; k++) { const a = -2.4 + k * 2.4; t.add(C(0.5, 0.5, 1.7, 16), [M.paintW, I.yellow, M.paintW][k], a, 0.95, 0, 0, 0, PI / 2); for (const s of [-1, 1]) { t.add(Z.Geo.sphere(0.5, 14, 8), [M.paintW, I.yellow, M.paintW][k], a + s * 0.85, 0.95, 0).scale.set(0.45, 1, 1); t.box(0.14, 0.7, 0.8, M.concrete, a + s * 0.55, 0.3, 0); } t.colBox(a - 1.05, a + 1.05, -0.5, 0.5, -0.2, 1.45, 'metal'); } t.done(5); Y.keep(3.5, -5.1, 3.6);
      const e = Y.at(-4.4, -5.1, 1.2, 0.7); solid(e, 2.2, 1.3, 1.0, I.green, 0, 0, 0, 'metal'); e.box(1.2, 0.7, 0.03, M.iron, 0.2, 0.7, -0.51); e.add(C(0.06, 0.06, 0.6, 8), M.iron, 0.8, 1.6, 0.2); e.done(3); Y.keep(-4.4, -5.1, 1.7); { const [x, z] = Y.toW(11.5, -4.7); c.addVehicle(x, z, Y.theta + 0.05); Y.keep(11.5, -4.7, 3); }
    }
    for (const [a, b] of [[15.6, -3.2], [-8.4, -3.6]]) { const [x, z] = Y.toW(a, b); c.loot.push({ x, z, y: null, tier: 2 }); } for (let k = 0; k < 24; k++) c.weeds.push([...Y.toW((r() - 0.5) * 34, Z0 + r() * 13), 0.2 + r() * 0.35]);
    out.ways.push({ name: 'gate', pts: [Y.toW(-13, -9), Y.toW(-13, -2.4), Y.toW(-9.5, -2.2), Y.toW(8.0, -2.55)] }); yield; return out;
  };

  // ---------------------------------------------------------------- the campground
  const firepit = (f, r) => { const M = W().M; for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2, m = f.box(0.3, 0.22, 0.24, M.concrete, Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55); m.rotation.y = -a + r() * 0.3; } f.add(C(0.45, 0.45, 0.06, 12), M.burnt, 0, 0.02, 0); for (let k = 0; k < 4; k++) f.add(C(0.05, 0.05, 0.7, 6), M.burnt, 0, 0.16, 0, 1.2, k * 0.9, 0); f.colCirc(0, 0, 0.62, -0.1, 0.2, 'stone'); for (const [a, b, t] of [[0, 1.7, PI / 2], [-1.75, 0, 0], [1.75, 0.2, 0.15]]) { const l = f.add(C(0.2, 0.2, 1.5, 9), M.bark, a, 0.18, b, PI / 2); l.rotation.set(PI / 2, 0, t); if (t > 1) f.colBox(a - 0.75, a + 0.75, b - 0.2, b + 0.2, -0.1, 0.38, 'wood'); else f.colBox(a - 0.2, a + 0.2, b - 0.75, b + 0.75, -0.1, 0.38, 'wood'); } };
  const picnic = (f, lx, lz) => { const M = W().M; f.box(1.8, 0.06, 0.8, M.wood, lx, 0.76, lz); for (const s of [-1, 1]) { f.box(1.8, 0.05, 0.28, M.wood, lx, 0.44, lz + s * 0.75); f.box(0.08, 0.76, 0.08, M.wood, lx + s * 0.65, 0.38, lz); f.box(0.08, 0.06, 1.6, M.wood, lx + s * 0.65, 0.4, lz); } f.colBox(lx - 0.9, lx + 0.9, lz - 0.4, lz + 0.4, 0, 0.79, 'wood'); for (const s of [-1, 1]) f.colBox(lx - 0.9, lx + 0.9, lz + s * 0.75 - 0.14, lz + s * 0.75 + 0.14, 0, 0.46, 'wood'); };
  function tent(c, f, r, mat) { // a ridge tent, open in front, a bag and a lantern inside
    const M = W().M, w = 2.4, d = 2.8, h = 1.75, sl = Math.hypot(w / 2, h), an = Math.atan2(h, w / 2); for (const s of [-1, 1]) f.box(sl, 0.025, d, mat, s * w / 4, h / 2, 0).rotation.z = -s * an; const p = Z.Geo.path(); p.moveTo(-w / 2, 0); p.lineTo(w / 2, 0); p.lineTo(0, h); p.lineTo(-w / 2, 0); f.add(Z.Geo.extrude(p, { depth: 0.02, bevelEnabled: false }), mat, 0, 0, d / 2 - 0.02); f.box(w, 0.03, d, M.fabricB, 0, 0.02, 0); for (const s of [-1, 1]) { f.box(0.4, 1.0, 0.02, mat, s * 0.78, 0.5, -d / 2 - 0.02).rotation.z = s * 0.5; f.add(C(0.02, 0.02, h, 6), M.steel, 0, h / 2, s * (d / 2 - 0.05)); }
    f.box(0.7, 0.12, 1.8, IM().blue, -0.45, 0.1, 0.3); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) f.colBox(Math.min(s * (w / 2 - k * 0.32), s * (w / 2 - (k + 1) * 0.32)), Math.max(s * (w / 2 - k * 0.32), s * (w / 2 - (k + 1) * 0.32)), -d / 2, d / 2, k * 0.44 - (k ? 0 : 0.1), k * 0.44 + 0.46, 'cloth'); f.colBox(-w / 2, w / 2, d / 2 - 0.05, d / 2 + 0.05, 0, 1.4, 'cloth'); if (r() < 0.6) loot(c, f, 0.4, 0.4, 0.05, 1); f.cover(-1.2, 1.2, -1.4, 1.4);
  }
  U.campground = function* (c, Y, r) {
    const Wd = W(), M = Wd.M, I = IM(), out = { kind: 'campground', ways: [], ladders: [] }; lane(c, Y, 0, -9.4, 0, -0.6, 3.4, M.gravel); lane(c, Y, -16.5, -1.0, 17, -1.0, 3.0, M.gravel);
    { const f = Y.at(-3.0, -6.4, 1.6, 0.3); for (const s of [-1.3, 1.3]) { f.box(0.2, 2.0, 0.2, M.bark, s, 0.8, 0); f.colCirc(s, 0, 0.14, -0.2, 1.8, 'wood'); } f.box(3.0, 0.85, 0.1, M.wood, 0, 1.45, 0); Z.Yards.sign(f, 'PINE HOLLOW CAMP', 0, 1.45, -0.07, 2.7, 0.55, M.wood, PI); f.done(3); Y.keep(-3, -6.4, 1.7); }
    { // the bathhouse: two sides, each with stalls, basins and a shower
      const w = 7.6, d = 4.6, h = 2.6, y = 0.08, f = Y.at(-12.4, 4.2, w / 2, d / 2), hw = w / 2, hd = d / 2, m = M.siding; f.footing(w + 0.1, d + 0.1); slab(f, -hw, hw, -hd, hd, y, M.tile || M.concrete);
      wall(f, 'x', -hd, -hw, hw, y, h, m, [door(-2.0, -1.1), door(1.1, 2.0)]); wall(f, 'x', hd, -hw, hw, y, h, m, [win(-2.6, -1.4, 1.8, 2.3), win(1.4, 2.6, 1.8, 2.3)]); for (const s of [-1, 1]) wall(f, 'z', s * hw, -hd, hd, y, h, m); wall(f, 'z', 0, -hd, hd, y, h, M.paintW);
      for (const s of [-1, 1]) {
        for (let k = 0; k < 2; k++) { const a = s * (0.65 + k * 1.05), b = hd - 0.45; f.box(0.4, 0.4, 0.5, M.paintW, a, y + 0.2, b); f.box(0.42, 0.4, 0.18, M.paintW, a, y + 0.6, b + 0.28); f.colBox(a - 0.21, a + 0.21, b - 0.25, b + 0.38, y, y + 0.8, 'stone'); f.box(0.04, 1.6, 1.4, I.green, s * (1.2 + k * 1.05), y + 1.05, hd - 0.75); f.colBox(s * (1.2 + k * 1.05) - 0.03, s * (1.2 + k * 1.05) + 0.03, hd - 1.45, hd - 0.06, y, y + 1.85, 'metal'); f.box(0.75, 1.5, 0.03, I.green, a + 0.3 * s, y + 1.05, hd - 1.75).rotation.y = s * (0.6 + k * 0.5); }
        f.box(0.03, 2.0, 1.0, I.bag, s * 2.35, y + 1.05, hd - 0.95).castShadow = false; f.add(C(0.02, 0.02, 0.5, 6), M.steel, s * (hw - 0.3), y + 2.0, hd - 0.6, 0, 0, PI / 2); f.add(C(0.09, 0.07, 0.05, 10), M.steel, s * (hw - 0.55), y + 1.96, hd - 0.6);
        solid(f, 0.5, 0.82, 1.5, M.paintW, s * (hw - 0.34), y, -0.9, 'stone'); f.box(0.02, 0.6, 1.4, M.glass, s * (hw - 0.08), y + 1.5, -0.9); loot(c, f, s * (hw - 0.34), -0.6, y + 0.85, 1); f.ramp(s * 1.55, 0.9, -hd, -1, y); out.ways.push({ name: 'bathhouse', pts: [f.toW(s * 1.55, -hd - 2.4), f.toW(s * 1.55, -0.4)] });
      }
      f.box(0.5, 0.35, 0.05, M.paintW, -0.75, 1.75, -hd - 0.08); f.box(0.5, 0.35, 0.05, M.paintW, 0.75, 1.75, -hd - 0.08); Z.Yards.gable(f, w, d, y + h, 1.0, M.roof, m, 0.5); lamp(c, f, 0, 2.4, -hd - 0.4, 1.6, 8, r); f.cover(-hw, hw, -hd, hd); f.done(7); Y.keep(-12.4, 3.8, 4.8);
    }
    yield;
    { // the pavilion: posts, a roof, two tables and a grill
      const w = 7.0, d = 4.8, h = 2.7, f = Y.at(-3.2, 4.4, w / 2, d / 2); f.footing(w, d); slab(f, -w / 2, w / 2, -d / 2, d / 2, 0.06, M.concrete); for (const [a, b] of [[-3.3, -2.2], [3.3, -2.2], [-3.3, 2.2], [0, 2.2], [3.3, 2.2]]) { f.box(0.18, h, 0.18, M.wood, a, h / 2, b); f.colBox(a - 0.1, a + 0.1, b - 0.1, b + 0.1, 0, h, 'wood'); } for (const b of [-2.2, 2.2]) f.box(w, 0.22, 0.16, M.wood, 0, h, b); Z.Yards.gable(f, w, d, h + 0.1, 1.2, M.roof, M.wood, 0.5); picnic(f, -1.7, 0.2); picnic(f, 1.6, 0.1); f.box(0.5, 0.3, 0.4, M.iron, 0, 0.95, 1.6); f.box(0.08, 0.85, 0.08, M.iron, 0, 0.45, 1.6); f.colBox(-0.27, 0.27, 1.38, 1.82, 0, 1.15, 'metal'); loot(c, f, 1.6, 0.1, 0.82, 1); f.cover(-w / 2, w / 2, -d / 2, d / 2); f.done(7); Y.keep(-3.2, 4.4, 4.6); out.ways.push({ name: 'pavilion', pts: [f.toW(0, -4.2), f.toW(0, 1.0)] });
    }
    // campers on their pads, with a post for power and water
    for (const [a, st] of [[5.6, I.blue], [13.6, I.orange]]) {
      lane(c, Y, a, 2.6, a, 6.4, 6.6, M.gravel); const f = Y.at(a, 5.0, 3.1, 1.2), y = 0.6, v = van(c, f, { L: 6.0, D: 2.35, h: 2.15, y, mat: M.paintW, stripe: st, dx: 0.2, wheels: true, wins: [win(-2.4, -1.2), win(1.4, 2.4)], back: [win(-1.6, -0.4)], ends: [[win(-0.6, 0.6)], []] }, r);
      solid(f, 1.3, 0.45, 2.0, M.fabricB, -2.25, y, 0.02, 'cloth'); f.box(0.5, 0.12, 0.7, M.paintW, -2.5, y + 0.5, 0.5); solid(f, 1.5, 0.9, 0.55, M.wood, -0.3, y, 0.82); f.box(0.45, 0.04, 0.4, M.steel, -0.6, y + 0.92, 0.8); solid(f, 0.6, 1.5, 0.55, M.steel, 0.95, y, 0.82, 'metal'); solid(f, 0.7, 0.7, 0.9, M.wood, 2.1, y, 0.1); for (const s of [-1, 1]) solid(f, 0.7, 0.42, 0.4, M.fabricA || M.fabricB, 2.1, y, 0.1 + s * 0.8 - (s > 0 ? 0.0 : 0.05), 'cloth');
      f.add(C(0.02, 0.02, 2.4, 6), M.steel, -2.4, 1.6, -3.0).castShadow = true; f.add(C(0.02, 0.02, 2.4, 6), M.steel, -0.4, 1.6, -3.0); f.box(2.4, 0.03, 1.95, st, -1.4, y + 2.1, -2.15).rotation.x = -0.12; f.box(0.2, 1.0, 0.16, M.steel, 3.6, 0.5, -1.4); f.colBox(3.5, 3.7, -1.5, -1.3, 0, 1.0, 'metal');
      loot(c, f, -0.1, 0.8, y + 0.95, 2); loot(c, f, 2.1, 0.1, y + 0.72, 1); lamp(c, f, 0.3, y + 1.9, 0, 1.4, 6, r); f.cover(-3, 3, -1.2, 1.2); f.done(6); Y.keep(a, 4.6, 4.0); out.ways.push({ name: 'camper', pts: [v.out, v.in], floor: v.floor });
    }
    yield; for (const [a, b] of [[-7.6, -4.6], [6.2, -4.7]]) { const f = Y.at(a, b, 1.9, 1.5); firepit(f, r); f.done(3); Y.keep(a, b, 2.2); }
    for (const [a, b, t, m] of [[-13.6, -4.7, PI, I.orange], [11.0, -5.0, PI, I.green], [15.6, -4.8, PI, I.blue]]) { const f = Y.at(a, b, 1.2, 1.5, t); tent(c, f, r, m); f.done(3); Y.keep(a, b, 2.0); }
    { const f = Y.at(2.8, -4.6, 0.5, 0.5); drum(f, 0, 0, I.green); f.box(0.12, 1.0, 0.12, M.wood, 0.9, 0.5, 0); f.box(0.06, 0.06, 0.25, M.steel, 0.9, 0.85, -0.12); f.colBox(0.82, 0.98, -0.08, 0.08, 0, 1.0, 'wood'); f.done(2); Y.keep(3.0, -4.6, 1.2); } { const [x, z] = Y.toW(-17.0, 2.0); if (r() < 0.6) { c.addVehicle(x, z, Y.theta + PI / 2, 'broken'); Y.keep(-17, 2, 2.6); } }
    out.ways.push({ name: 'lane', pts: [Y.toW(0, -9), Y.toW(0, -1.0), Y.toW(15, -1.0)] }); yield; return out;
  };

  // ---------------------------------------------------------------- the radio mast
  U.radio = function* (c, Y, r) {
    const Wd = W(), M = Wd.M, I = IM(), out = { kind: 'radio', ways: [], ladders: [] };
    yield* fence(c, Y, [[-7.6, -5, -5.2, -5], [-1.8, -5, 8, -5], [-7.6, -5, -7.6, 5], [8, -5, 8, 5], [-7.6, 5, 8, 5]], 'chain', r); { const f = Y.at(-3.5, -5, 1.8, 0.4); leaf(f, -1.7, 0.1, 1.6, -1.2); leaf(f, 1.7, 0.1, 1.6, PI + 1.1); f.done(3); }
    { // the shack: racks of sets, a desk with a microphone, a cot
      const w = 4.8, d = 3.8, h = 2.6, y = 0.08, f = Y.at(-3.9, 2.2, w / 2, d / 2), hw = w / 2, hd = d / 2; f.footing(w + 0.1, d + 0.1); slab(f, -hw, hw, -hd, hd, y, M.concrete); wall(f, 'x', -hd, -hw, hw, y, h, M.concrete, [door(0.5, 1.45), win(-1.8, -0.5)], 'stone', 0.2); wall(f, 'x', hd, -hw, hw, y, h, M.concrete, [], 'stone', 0.2); wall(f, 'z', -hw, -hd, hd, y, h, M.concrete, [], 'stone', 0.2); wall(f, 'z', hw, -hd, hd, y, h, M.concrete, [win(-0.4, 0.6)], 'stone', 0.2); f.box(w + 0.5, 0.18, d + 0.5, M.concrete, 0, y + h + 0.09, 0); f.colBox(-hw, hw, -hd, hd, y + h, y + h + 0.18, 'stone');
      for (let k = 0; k < 3; k++) { const a = -1.9 + k * 0.72; solid(f, 0.66, 1.95, 0.55, M.iron, a, y, hd - 0.42, 'metal'); for (let q = 0; q < 5; q++) { f.box(0.58, 0.3, 0.02, q % 2 ? M.steel : I.plate, a, y + 0.3 + q * 0.35, hd - 0.7); for (let e = 0; e < 4; e++) f.box(0.03, 0.03, 0.02, [I.red, I.green, I.yellow][(q + e) % 3], a - 0.2 + e * 0.1, y + 0.36 + q * 0.35, hd - 0.715); } }
      solid(f, 1.5, 0.76, 0.65, M.wood, -1.45, y, -hd + 0.5); f.box(0.55, 0.35, 0.35, I.plate, -1.7, y + 0.95, -hd + 0.42); f.box(0.5, 0.2, 0.01, I.screen, -1.7, y + 0.98, -hd + 0.61); f.add(C(0.015, 0.015, 0.3, 6), M.steel, -1.1, y + 0.9, -hd + 0.55, 0.5); f.add(Z.Geo.sphere(0.045, 8, 6), M.iron, -1.1, y + 1.05, -hd + 0.62); solid(f, 0.75, 0.4, 1.8, M.fabricB, hw - 0.52, y, 0.75, 'cloth'); f.box(1.4, 0.9, 0.02, M.paintW, 0.6, y + 1.6, hd - 0.12);
      loot(c, f, -1.0, -hd + 0.45, y + 0.8, 2); loot(c, f, 0.7, hd - 0.6, y + 0.02, 2); lamp(c, f, 0, y + 2.3, 0, 1.8, 8, r); f.ramp(0.97, 0.95, -hd, -1, y); f.cover(-hw, hw, -hd, hd); f.done(5); Y.keep(-3.9, 2.2, 3.4); out.ways.push({ name: 'shack', pts: [f.toW(0.97, -hd - 2.2), f.toW(0.97, 0)] });
    }
    yield;
    { // the mast: four legs drawing in, red and white by turns, dishes, wires to the ground, a ladder to the first landing
      const f = Y.at(3.6, 0.8, 1.4, 1.4), H = 27, P = 9.6, at = (y) => 0.85 - 0.62 * y / H, seg = 1.5; f.box(3.0, 0.5, 3.0, M.concrete, 0, 0.0, 0); f.colBox(-1.5, 1.5, -1.5, 1.5, -0.5, 0.25, 'stone');
      for (let y = 0, k = 0; y < H - 0.01; y += seg, k++) { const m = ((y / 4.5) | 0) % 2 ? M.paintW : I.red, a = at(y), b = at(y + seg), t = Math.atan2(a - b, seg); for (const p of [-1, 1]) for (const q of [-1, 1]) f.box(0.1, seg + 0.02, 0.1, m, p * (a + b) / 2, y + seg / 2 + 0.2, q * (a + b) / 2).rotation.set(-q * t, 0, p * t); for (const p of [-1, 1]) { f.box(2 * a, 0.05, 0.05, m, 0, y + 0.2, p * a); f.box(0.05, 0.05, 2 * a, m, p * a, y + 0.2, 0); const l = Math.hypot(a + b, seg), an = Math.atan2(seg, a + b) * (k % 2 ? 1 : -1); f.box(l, 0.04, 0.04, m, 0, y + seg / 2 + 0.2, p * (a + b) / 2).rotation.z = an; f.box(0.04, 0.04, l, m, p * (a + b) / 2, y + seg / 2 + 0.2, 0).rotation.x = an; } }
      f.colBox(-0.72, 0.72, -0.72, 0.72, 0, P - 0.1, 'metal'); slab(f, -1.35, 1.35, -0.85, 1.5, P, M.steel, 'metal'); f.colBox(-0.6, 0.6, -0.1, 0.6, P, P + 3, 'metal'); rail(f, -1.35, 1.5, 1.35, 1.5, P, I.yellow); for (const s of [-1, 1]) { rail(f, s * 1.35, -0.85, s * 1.35, 1.5, P, I.yellow); rail(f, s * 1.35, -0.85, s * 0.42, -0.85, P, I.yellow); }
      out.ladders.push(ladder(c, f, 0, -0.93, 0, -1, 0.28, P - 0.05, 0, -0.45, P)); f.box(1.0, 0.5, 0.35, M.steel, 0, 0.0, -1.55); loot(c, f, 0.95, 1.0, P + 0.05, 3);
      for (const [y, a] of [[14, 0.6], [16.5, 2.4], [19, 4.4]]) { const k = at(y) + 0.45, d = f.add(Z.Geo.sphere(0.6, 16, 6, 0, PI * 2, 0, PI / 2), M.paintW, Math.sin(a) * k, y, Math.cos(a) * k); d.rotation.set(PI / 2, 0, -a, 'YXZ'); d.scale.y = 0.4; } f.add(C(0.03, 0.05, 4.5, 6), M.paintW, 0, H + 2.4, 0); for (const y of [H + 0.3, 13.5]) f.add(Z.Geo.sphere(0.16, 10, 8), I.red, 0.3, y + 0.2, 0.3); { const [x, z] = f.toW(0, 0); c.emitters.push({ x, y: f.base + H + 0.6, z, color: new Z.M.Color(0xff2a1a), i: 3.0, d: 16, flick: 0.9, dead: false }); }
      for (const [gx, gz] of [[-10, -5.6], [3.6, 5.3], [10.5, -5.6], [-3.0, 5.8]]) { const [wx, wz] = f.toW(gx, gz), gy = Wd.heightAt(wx, wz) - f.base, top = 21, L = Math.hypot(gx, gz, top - gy), m = f.add(C(0.02, 0.02, L, 4), M.iron, gx / 2, (top + gy) / 2, gz / 2); m.quaternion.setFromUnitVectors(new Z.M.Vector3(0, 1, 0), new Z.M.Vector3(-gx, top - gy, -gz).normalize()); f.box(0.5, 0.7, 0.5, M.concrete, gx, gy + 0.1, gz); f.colBox(gx - 0.25, gx + 0.25, gz - 0.25, gz + 0.25, gy - 0.3, gy + 0.45, 'stone'); }
      f.done(30); Y.keep(3.6, 0.8, 2.4); }
    { const e = Y.at(3.4, 3.9, 1.1, 0.6); solid(e, 2.0, 1.2, 0.9, I.green, 0, 0, 0, 'metal'); e.box(1.1, 0.6, 0.03, M.iron, 0, 0.65, -0.46); e.done(3); Y.keep(3.4, 3.9, 1.5); } for (let k = 0; k < 14; k++) c.weeds.push([...Y.toW(-7 + r() * 14, -4.5 + r() * 9), 0.2 + r() * 0.35]);
    out.ways.push({ name: 'gate', pts: [Y.toW(-3.5, -7.5), Y.toW(-3.5, -2.0), Y.toW(3.6, -2.6)] }); yield; return out;
  };

  // ---------------------------------------------------------------- a double-wide trailer: a living room and kitchen, a hall, two bedrooms, a bath
  U.doublewide = function* (c, Y, a, b, r) {
    const Wd = W(), M = Wd.M, I = IM(), L = 12.6, D = 6.8, h = 2.45, y = 0.6, f = Y.at(a, b, L / 2, D / 2), hw = L / 2, hd = D / 2, m = [M.siding, M.sidingB, M.paintW][(r() * 3) | 0], out = { ways: [] }, dep = f.base - f.lo + 0.3;
    slab(f, -hw, hw, -hd, hd, y, M.wood, 'wood'); f.box(L, 0.2, D, M.iron, 0, y - 0.2, 0); f.colBox(-hw, hw, -hd, hd, -dep, y - 0.12, 'wood'); for (const s of [-1, 1]) { f.box(L - 0.1, y + dep, 0.04, M.roof, 0, (y - dep) / 2 - 0.1, s * (hd - 0.06)); f.box(0.04, y + dep, D - 0.1, M.roof, s * (hw - 0.06), (y - dep) / 2 - 0.1, 0); }
    wall(f, 'x', -hd, -hw, hw, y, h, m, [door(-2.0, -1.05), win(-5.2, -3.2), win(0, 0.9), win(3.2, 4.8)]); wall(f, 'x', hd, -hw, hw, y, h, m, [door(-0.6, 0.3), win(-4.8, -3.4, 1.15), win(2.2, 2.9, 1.4), win(4.4, 5.6)]); wall(f, 'z', -hw, -hd, hd, y, h, m, [win(-1.2, 0.6)]); wall(f, 'z', hw, -hd, hd, y, h, m, [win(-2.4, -1.2)]);
    const w = M.paintW; wall(f, 'z', 1.25, -hd, hd, y, h, w, [door(0.05, 1.0)], 'wood', 0.1); wall(f, 'x', 0.0, 1.25, hw, y, h, w, [door(2.0, 2.9)], 'wood', 0.1); wall(f, 'x', 1.08, 1.25, hw, y, h, w, [door(1.9, 2.75), door(4.0, 4.9)], 'wood', 0.1); wall(f, 'z', 3.5, 1.08, hd, y, h, w, [], 'wood', 0.1);
    f.box(L, 0.08, D, M.paintW, 0, y + h + 0.04, 0); { const up = 0.95, half = hd + 0.35, sl = Math.hypot(half, up), an = Math.atan2(up, half); for (const s of [-1, 1]) f.box(L + 0.7, 0.08, sl + 0.05, M.roof, 0, y + h + 0.1 + up / 2, s * half / 2).rotation.x = s * an; const p = Z.Geo.path(); p.moveTo(-hd, 0); p.lineTo(hd, 0); p.lineTo(0, up * hd / half); p.lineTo(-hd, 0); const g = Z.Geo.extrude(p, { depth: 0.1, bevelEnabled: false }); for (const s of [-1, 1]) f.add(g, m, s * hw - 0.05, y + h + 0.06, 0, 0, PI / 2); f.colBox(-hw, hw, -hd, hd, y + h, y + h + 0.5, 'metal'); }
    yield; // living room and kitchen
    solid(f, 2.1, 0.42, 0.85, M.fabricA || I.blue, -4.6, y, -hd + 0.6, 'cloth'); f.box(2.1, 0.5, 0.22, M.fabricA || I.blue, -4.6, y + 0.62, -hd + 0.28); solid(f, 1.0, 0.4, 0.55, M.wood, -4.6, y, -1.2); solid(f, 1.3, 0.5, 0.45, M.wood, -hw + 0.4 + 0.4, y, 0.85); f.box(1.0, 0.6, 0.12, I.plate, -hw + 0.8, y + 0.85, 0.85); f.box(2.6, 0.02, 1.9, M.fabricB, -4.0, y + 0.012, -1.4);
    solid(f, 3.4, 0.88, 0.62, M.wood, -4.0, y, hd - 0.38); f.box(3.45, 0.05, 0.66, M.concrete, -4.0, y + 0.9, hd - 0.38); f.box(0.6, 0.03, 0.42, M.steel, -4.1, y + 0.93, hd - 0.38); for (const q of [-5.4, -2.6]) f.box(0.95, 0.65, 0.34, M.wood, q, y + 1.85, hd - 0.24); solid(f, 0.72, 1.72, 0.7, M.paintW, -1.85, y, hd - 0.42, 'metal'); solid(f, 0.62, 0.9, 0.62, M.steel, -hw + 0.4, y, hd - 0.42, 'metal'); solid(f, 1.2, 0.74, 0.8, M.wood, -1.9, y, 0.9); for (const s of [-1, 1]) { f.box(0.42, 0.06, 0.42, M.wood, -1.9 + s * 0.9, y + 0.45, 0.9); f.box(0.05, 0.9, 0.42, M.wood, -1.9 + s * 1.1, y + 0.45, 0.9); }
    // bedrooms and bath
    const bed = (x, z, ww, dir) => { solid(f, ww, 0.42, 1.95, M.wood, x, y, z); f.box(ww - 0.06, 0.18, 1.9, M.paintW, x, y + 0.5, z); f.box(ww, 0.1, 1.25, I.blue, x, y + 0.6, z - dir * 0.3); f.box(ww - 0.3, 0.12, 0.4, M.paintW, x, y + 0.65, z + dir * 0.7); f.box(ww + 0.1, 0.9, 0.06, M.wood, x, y + 0.6, z + dir * 0.98); };
    bed(5.0, -2.2, 1.5, -1); solid(f, 1.1, 0.8, 0.45, M.wood, 1.95, y, -hd + 0.35); solid(f, 0.55, 1.9, 1.0, M.wood, hw - 0.36, y, -0.62); bed(5.6, 2.3, 1.0, 1); solid(f, 0.9, 0.75, 0.42, M.wood, 4.05, y, hd - 0.3); solid(f, 0.4, 0.4, 0.5, M.paintW, 1.6, y, hd - 0.62, 'stone'); f.box(0.42, 0.42, 0.18, M.paintW, 1.6, y + 0.62, hd - 0.2); solid(f, 0.7, 0.5, 1.5, M.paintW, 3.08, y, hd - 0.85, 'stone'); solid(f, 0.45, 0.8, 0.4, M.wood, 2.35, y, hd - 0.28);
    loot(c, f, -1.9, 0.9, y + 0.77); loot(c, f, -3.4, hd - 0.4, y + 0.95); loot(c, f, 1.95, -hd + 0.35, y + 0.85, 2); loot(c, f, 4.0, hd - 0.3, y + 0.8); loot(c, f, 2.35, hd - 0.28, y + 0.85); lamp(c, f, -3, y + 2.2, 0, 1.8, 8, r);
    // the deck in front with its steps, a step at the back
    const dx = -1.5, dz = -hd - 0.95; f.box(3.4, 0.08, 1.8, M.wood, dx, y - 0.05, dz); f.floorCol(dx - 1.7, dx + 1.7, -hd - 1.85, -hd, y - 0.01); f.colBox(dx - 1.7, dx + 1.7, -hd - 1.8, -hd, -dep, y - 0.12, 'wood'); f.box(3.4, y + dep - 0.1, 0.04, M.wood, dx, (y - dep) / 2 - 0.05, -hd - 1.82); rail(f, dx - 1.7, -hd - 0.05, dx - 1.7, -hd - 1.85, y, M.wood); rail(f, dx + 1.7, -hd - 0.05, dx + 1.7, -hd - 1.85, y, M.wood); rail(f, dx + 0.55, -hd - 1.85, dx + 1.7, -hd - 1.85, y, M.wood); rail(f, dx - 1.7, -hd - 1.85, dx - 0.55, -hd - 1.85, y, M.wood);
    f.ramp(dx, 1.0, -hd - 1.85, -1, y - 0.01); f.ramp(-0.15, 0.9, hd, 1, y); f.cover(-hw, hw, -hd - 1.85, hd); f.done(9); c.avoid.push([...Y.toW(a, b), 6.2], [...f.toW(dx, -hd - 3), 2]);
    out.ways.push({ name: 'double-wide', pts: [f.toW(dx, -hd - 4.6), f.toW(dx, -0.6), f.toW(0.5, 0.52), f.toW(2.4, 0.52), f.toW(2.4, -1.0)], floor: f.base + y }, { name: 'double-wide bath', pts: [f.toW(0.5, 0.52), f.toW(2.3, 0.52), f.toW(2.3, 1.9)], start: f.base + y, floor: f.base + y }, { name: 'double-wide bedroom', pts: [f.toW(0.5, 0.52), f.toW(4.45, 0.52), f.toW(4.45, 1.9)], start: f.base + y, floor: f.base + y }, { name: 'double-wide back door', pts: [f.toW(-0.15, hd + 3.2), f.toW(-0.15, 1.8)], floor: f.base + y });
    out.x = f.toW(0, 0)[0]; out.z = f.toW(0, 0)[1]; yield; return out;
  };

  // ---------------------------------------------------------------- an A-frame cabin: roof to the ground, a deck, a hearth, a gun cabinet, a bed up in the loft
  U.aframe = function* (c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, I = IM(), B = 3.7, D = 8.0, H = 7.1, y = 0.4, f = F(c, x, z, theta, B, D / 2 + 1.2), hd = D / 2, at = (q) => B * (1 - (q - 0) / H), dep = f.base - f.lo + 0.3, LY = y + 2.45, lz = 0.35, out = { ways: [], ladders: [] };
    f.box(2 * B - 0.3, y + dep, D, M.concrete, 0, (y - dep) / 2 - 0.05, 0); slab(f, -B + 0.2, B - 0.2, -hd, hd, y, M.wood, 'wood');
    const sl = Math.hypot(B + 0.25, H + 0.4), an = Math.atan2(H + 0.4, B + 0.25); for (const s of [-1, 1]) { f.box(sl, 0.12, D + 1.4, M.roof, s * (B + 0.2) / 2, (H + 0.3) / 2 - 0.05, -0.2).rotation.z = -s * an; f.box(sl - 0.4, 0.04, D - 0.1, M.wood, s * (B - 0.02) / 2, (H - 0.1) / 2, 0).rotation.z = -s * an; }
    for (const s of [-1, 1]) for (let k = 0; k < 8; k++) { const y0 = y + k * 0.6, xi = at(y0 + 0.6) - 0.06, xo = at(y0) + 0.2; f.colBox(Math.min(s * xi, s * xo), Math.max(s * xi, s * xo), -hd, hd, k ? y0 : -0.2, y0 + 0.62, 'wood'); }
    // the gable ends: boards in strips under the slope; glass either side of the door in front and above it
    const gab = (z0, ops) => { for (let k = 0; k < 26; k++) { const a = -B + 0.1 + (k + 0.5) * (2 * B - 0.2) / 26, top = H * (1 - Math.abs(a) / B) - 0.02; if (top < y + 0.1) continue; let segs = [[y, top]]; for (const o of ops) if (a > o.a && a < o.b) segs = segs.flatMap(([p, q]) => [[p, Math.min(q, o.y0)], [Math.max(p, o.y1), q]].filter(([p2, q2]) => q2 - p2 > 0.03)); for (const [p, q] of segs) f.box((2 * B - 0.2) / 26 + 0.01, q - p, 0.12, M.wood, a, (p + q) / 2, z0, 0.6); } };
    const O = [{ a: -0.52, b: 0.52, y0: y, y1: y + 2.1 }, { a: -2.05, b: -0.9, y0: y + 0.55, y1: y + 1.95 }, { a: 0.9, b: 2.05, y0: y + 0.55, y1: y + 1.95 }, { a: -1.05, b: 1.05, y0: y + 2.75, y1: y + 4.1 }]; gab(-hd, O); gab(hd, [{ a: -0.6, b: 0.6, y0: y + 3.0, y1: y + 4.2 }]);
    for (const o of O.slice(1)) { f.box(o.b - o.a, o.y1 - o.y0, 0.02, M.glass, (o.a + o.b) / 2, (o.y0 + o.y1) / 2, -hd).castShadow = false; f.box(0.05, o.y1 - o.y0, 0.06, M.wood, (o.a + o.b) / 2, (o.y0 + o.y1) / 2, -hd); } f.box(1.2, 1.2, 0.02, M.glass, 0, y + 3.6, hd).castShadow = false;
    for (const s of [-1, 1]) f.colBox(Math.min(s * 0.5, s * B), Math.max(s * 0.5, s * B), -hd - 0.07, -hd + 0.07, -0.2, y + 3, 'wood'); f.colBox(-B, B, hd - 0.07, hd + 0.07, -0.2, y + 5, 'wood'); f.colBox(-0.5, 0.5, -hd - 0.07, -hd + 0.07, y + 2.1, y + 3, 'wood'); f.box(0.95, 2.05, 0.05, M.barn, -0.5, y + 1.03, -hd + 0.47).rotation.y = PI / 2 - 0.12;
    // the hearth: a stone breast up through the roof beside the ridge, logs and a mantel
    const cx = 1.0; f.box(1.5, 1.5, 0.6, M.brick, cx, y + 0.75, hd - 0.4); f.box(0.75, 7.2, 0.55, M.brick, cx, y + 3.6, hd - 0.38); f.box(0.8, 0.7, 0.05, M.burnt, cx, y + 0.42, hd - 0.71); f.box(1.7, 0.09, 0.35, M.wood, cx, y + 1.45, hd - 0.75); f.box(1.7, 0.08, 0.5, M.concrete, cx, y + 0.04, hd - 0.9); f.colBox(cx - 0.75, cx + 0.75, hd - 0.7, hd, y, y + 2.4, 'stone'); f.colBox(cx - 0.4, cx + 0.4, hd - 0.66, hd, y + 2.4, y + 7, 'stone'); for (let k = 0; k < 3; k++) f.add(C(0.06, 0.06, 0.6, 7), M.bark, cx, y + 0.17 + (k === 2 ? 0.11 : 0), hd - 0.78 + (k % 2) * 0.12, 0, 0, PI / 2);
    // the gun cabinet: glass doors, long guns stood in it; kitchen shelf, table, a couch
    const gx = -1.35; f.box(1.1, 1.85, 0.42, M.wood, gx, y + 0.93, hd - 0.32); f.box(0.96, 1.35, 0.03, M.glass, gx, y + 1.05, hd - 0.54); for (let k = 0; k < 4; k++) { f.box(0.035, 1.1, 0.05, M.iron, gx - 0.33 + k * 0.22, y + 1.0, hd - 0.535 + 0.0); f.box(0.05, 0.36, 0.06, M.wood, gx - 0.33 + k * 0.22, y + 0.6, hd - 0.535); } f.colBox(gx - 0.55, gx + 0.55, hd - 0.55, hd, y, y + 1.86, 'wood'); loot(c, f, gx, hd - 0.85, y + 0.02, 3);
    solid(f, 0.8, 0.42, 1.9, M.fabricA || I.green, 2.0 - 0.1, y, -1.1, 'cloth'); f.box(0.2, 0.45, 1.9, M.fabricA || I.green, 2.25, y + 0.6, -1.1); f.box(1.9, 0.02, 1.6, I.red, 0.4, y + 0.012, -1.0); solid(f, 0.6, 0.86, 1.7, M.wood, -2.2 + 0.1, y, -2.5); f.box(0.64, 0.05, 1.75, M.concrete, -2.1, y + 0.89, -2.5); f.box(0.4, 0.03, 0.5, M.steel, -2.1, y + 0.92, -2.4); loot(c, f, -2.1, -2.9, y + 0.93);
    // the loft over the back half, with a rail, a bed under the ridge and a ladder
    const lw = at(LY) - 0.1; slab(f, -lw - 0.3, lw + 0.3, lz, hd, LY, M.wood, 'wood'); f.box(2 * lw + 0.7, 0.22, 0.16, M.wood, 0, LY - 0.18, lz + 0.05); const qx = -0.95; rail(f, -lw, lz + 0.05, qx - 0.35, lz + 0.05, LY, M.wood); rail(f, qx + 0.35, lz + 0.05, lw, lz + 0.05, LY, M.wood);
    solid(f, 1.0, 0.34, 1.9, M.wood, 0.9 - 0.3, LY, 2.1 - 0.1); f.box(0.96, 0.18, 1.85, M.paintW, 0.6, LY + 0.42, 2.0); f.box(1.02, 0.09, 1.3, I.blue, 0.6, LY + 0.53, 1.75); f.box(0.7, 0.12, 0.35, M.paintW, 0.6, LY + 0.56, 2.7); loot(c, f, -0.6, 2.6, LY + 0.02, 2); lamp(c, f, 0, LY - 0.4, 0.2, 1.8, 8, r);
    out.ladders.push(ladder(c, f, qx, lz - 0.08, 0, -1, y + 0.02, LY - 0.04, qx, lz + 0.6, LY, M.wood));
    // the deck in front, with a bench and split logs
    f.box(6.4, 0.1, 2.4, M.wood, 0, y - 0.05, -hd - 1.25); f.floorCol(-3.2, 3.2, -hd - 2.45, -hd, y); f.colBox(-3.2, 3.2, -hd - 2.4, -hd, -dep, y - 0.12, 'wood'); f.box(6.4, y + dep - 0.1, 0.05, M.wood, 0, (y - dep) / 2 - 0.05, -hd - 2.42); for (const s of [-1, 1]) { rail(f, s * 3.2, -hd - 2.45, s * 3.2, -hd - 0.2, y, M.wood); rail(f, s * 3.2, -hd - 2.45, s * 0.7, -hd - 2.45, y, M.wood); } solid(f, 1.4, 0.42, 0.42, M.wood, 2.1, y, -hd - 0.75); f.ramp(0, 1.3, -hd - 2.45, -1, y);
    f.cover(-B, B, -hd - 2.45, hd); f.done(9); c.avoid.push([x, z, 5.6], [...f.toW(0, -hd - 3.6), 2]); yield;
    out.ways.push({ name: 'A-frame', pts: [f.toW(0, -hd - 5.4), f.toW(0, -hd - 1.4), f.toW(0, -hd + 1.2), f.toW(qx, -0.4)], floor: f.base + y }); out.loft = { x: f.toW(qx, lz + 0.8)[0], z: f.toW(qx, lz + 0.8)[1], y: f.base + LY }; return out;
  };

  // ---------------------------------------------------------------- a rusted tractor, gone down on one tyre
  U.tractor = (c, x, z, theta, r) => {
    const M = W().M, f = F(c, x, z, theta, 1.7, 1.0), m = M.rust, wh = (a, b, R, w, flat) => { f.add(C(R, R, w, 20), M.rubber, a, R - (flat ? 0.18 : 0.02), b, PI / 2).scale.set(1, 1, flat ? 0.8 : 1); f.add(C(R * 0.52, R * 0.52, w + 0.03, 14), IM().yellow, a, R - (flat ? 0.18 : 0.02), b, PI / 2); for (let k = 0; k < 14; k++) { const t = k / 14 * PI * 2; f.box(0.07, 0.09, w + 0.02, M.rubber, a + Math.cos(t) * R, R - (flat ? 0.18 : 0.02) + Math.sin(t) * R * (flat ? 0.8 : 1), b).rotation.z = t; } };
    f.box(1.9, 0.55, 0.62, m, 0.75, 1.05, 0); f.box(1.7, 0.16, 0.5, IM().red, 0.8, 1.4, 0); f.box(0.06, 0.5, 0.56, M.iron, 1.72, 1.05, 0); for (let k = 0; k < 5; k++) f.box(0.03, 0.42, 0.03, M.steel, 1.76, 1.05, -0.2 + k * 0.1); f.box(1.1, 0.5, 0.5, M.iron, -0.5, 0.8, 0); f.add(C(0.045, 0.045, 0.8, 8), M.iron, 1.0, 1.85, 0.12); f.box(0.45, 0.08, 0.45, M.iron, -0.75, 1.32, 0); f.box(0.08, 0.35, 0.45, M.iron, -0.98, 1.48, 0); f.add(Z.Geo.torus(0.2, 0.02, 6, 16), M.iron, -0.28, 1.62, 0, 0, PI / 2, 0.6); f.add(C(0.02, 0.02, 0.55, 6), M.steel, -0.14, 1.45, 0, 0, 0, -0.5);
    for (const s of [-1, 1]) { wh(-0.75, s * 0.72, 0.78, 0.36, s > 0); wh(1.35, s * 0.55, 0.38, 0.2, false); f.box(0.95, 0.05, 0.36, IM().red, -0.75, 1.62, s * 0.7); } f.colBox(-1.5, 1.8, -0.55, 0.55, -0.1, 1.45, 'metal'); f.colBox(-1.5, 0.02, -0.92, 0.92, -0.1, 1.62, 'metal'); f.done(3); c.avoid.push([x, z, 2.4]); for (let k = 0; k < 10; k++) c.weeds.push([x + (r() - 0.5) * 3.6, z + (r() - 0.5) * 3.6, 0.5 + r() * 0.5]); return { x, z };
  };
  U.yard = yard; U.wall = wall; U.ladder = ladder; U.rail = rail; U.slab = slab; U.solid = solid; U.win = win; U.door = door; U.loot = loot; U.lamp = lamp; U.firepit = firepit; U.van = van;
})();
