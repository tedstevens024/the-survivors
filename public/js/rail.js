// Round 11j (world generator 14): the railway. A single line runs east and west along one row of blocks every couple of
// dozen, close to the town: ballast, ties and rails that follow the land, a truss bridge over the river, level crossings
// with crossbucks and gates wherever a road meets it, the town's station with its platform, and out in the country
// sidings, freight cars you can climb into, a yard with a loading platform, a switch tower and a wreck.
(() => {
  const Z = window.Z;
  const R = (Z.Rail = {});
  const W = () => Z.World, F = (...a) => Z.Country.frame(...a), IM = () => Z.Interiors.mats();
  const { clamp, lerp, smooth } = Z;
  const B = (a, b, c, u = 1) => W().boxGeo(a, b, c, u), C = (a, b, h, n = 10) => Z.Geo.cylinder(a, b, h, n);
  const im = (a, m) => ((a % m) + m) % m;
  R.TOP = 0.36; // the top of the rails above the ground the line is laid on
  const BED = 0.22;

  // ---------------------------------------------------------------- where it runs
  // The row nearest the town that no street of its own runs along; never past the start or the places built by hand there.
  let plan = null;
  const thePlan = () => {
    const Wd = W(), th = Wd.theme; if (plan && plan.th === th) return plan;
    const tz = th.townAt[1], bad = (cz) => (cz >= -3 && cz <= 1) || im(cz - tz, 2) === 0 || im(cz - tz, 3) === 0 || im(cz - 2, th.ewSpace) === 0;
    let row = 5; for (let k = 1; k < 40; k++) { const a = im(Wd.hash(k, 3, th.seed ^ 0x7a11), 2) ? k : -k, hit = [tz + a, tz - a].find(q => !bad(q)); if (hit != null) { row = hit; break; } }
    return (plan = { th, row, kinds: new Map() });
  };
  R.reset = () => { plan = null; };
  R.EVERY = 26;
  R.row = (cz) => W().gen >= 14 && im(cz - thePlan().row, R.EVERY) === 0;
  // what a block of the line holds: the nearest town block to the middle of town is the station; the nearest open blocks
  // hold the yard, the switch tower with its siding, and a wreck; the rest go by their own hash
  R.kind = (inf) => {
    const P = thePlan(), Wd = W(), k = inf.cx + ',' + inf.cz; if (P.kinds.has(k)) return P.kinds.get(k);
    const tx = P.th.townAt[0], near = P.near && P.near[inf.cz]; let N = near;
    if (!N) { N = {}; (P.near || (P.near = {}))[inf.cz] = N; const open = [], town = []; for (let d = 0; d < 26; d++) for (const s of d ? [1, -1] : [1]) { const cx = tx + s * d, q = Wd.chunkInfo(cx, inf.cz); if (q.wet) continue; if (q.zone !== 'country') { if (q.zone !== 'bigcity') town.push(cx); } else if (!q.roadNS) open.push(cx); } N.station = town[0]; N.freight = town.find((q) => Math.abs(q - town[0]) > 1); [N.yard, N.tower, N.wreck] = [open[0], open.find(q => Math.abs(q - open[0]) > 1), open.filter(q => Math.abs(q - open[0]) > 2)[1]]; }
    const h = Wd.hash(inf.cx, inf.cz, P.th.seed ^ 0x7a12); let o = 'line';
    if (inf.zone !== 'country') o = inf.wet ? 'line' : inf.cx === N.station ? 'station' : inf.cx === N.freight ? 'freight' : 'line';
    else if (inf.wet || inf.roadNS) o = 'line';
    else if (inf.cx === N.yard) o = 'yard'; else if (inf.cx === N.tower) o = 'tower'; else if (inf.cx === N.wreck) o = 'wreck';
    else o = ['line', 'line', 'line', 'siding', 'siding', 'line', 'wreck', 'tower', 'line', 'yard', 'line'][h % 11];
    P.kinds.set(k, o); return o;
  };
  // called from chunkInfo while the block's plan is made: the line takes the place of an east-west road
  R.mark = (inf) => { const Wd = W(), x = inf.cx * Wd.CH, z = inf.cz * Wd.CH, rv = Wd.riverInfo(x, z); inf.rail = true; inf.roadEW = false; inf.mainEW = false; inf.wet = Math.abs(Wd.riverCenterX(z) - x) < Wd.CH / 2 + 17; void rv; };

  // what stands here and on which lot, worked out when first asked (it depends on the blocks along the row)
  R.dress = (inf) => {
    let k = null; Object.defineProperty(inf, 'railKind', { get: () => k || (k = R.kind(inf)) });
    Object.defineProperty(inf, 'railLot', { get: () => { if (inf.railKind !== 'station' && inf.railKind !== 'freight') return null; const h = W().hash(inf.cx, inf.cz, thePlan().th.seed ^ 0x7a14); return [h & 8 ? 1 : -1, h & 16 ? 1 : -1]; } });
  };

  // the height of the ground the line is laid on, at x along the row through z
  R.y = (x, z) => {
    const Wd = W(), cx = Wd.riverCenterX(z), half = Wd.riverHalfW(z) + 6, d = Math.abs(x - cx), g = Wd.flatH(x, z); if (d > half + 22) return g;
    const deck = Wd.flatH(cx, z) - 1.0 + 1.5; return lerp(g, deck, smooth(half + 22, half, d));
  };
  // how far out from the line the ground is levelled
  R.wide = (inf) => inf.railKind === 'yard' ? 13.5 : inf.railKind === 'tower' || inf.railKind === 'siding' || inf.railKind === 'wreck' ? 7.5 : 4.5;

  // ---------------------------------------------------------------- track
  // a run of track through the points of a path: off(a) is how far it stands to the side of the line at a metres along the
  // block. bed: draw the ballast (a bridge has none)
  function track(c, a0, a1, off, o = {}) {
    const Wd = W(), M = Wd.M, g = o.g || new Z.S.Group(), ox = c.ox, oz = c.oz, put = (geo, mat, x, y, z, ry, rz) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.order = 'YZX'; m.rotation.set(0, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const at = (a) => [a, R.y(ox + a, oz), off(a)], step = 2.5, n = Math.max(1, Math.round((a1 - a0) / step));
    for (let i = 0; i < n; i++) {
      const [xa, ya, za] = at(lerp(a0, a1, i / n)), [xb, yb, zb] = at(lerp(a0, a1, (i + 1) / n)), dx = xb - xa, dz = zb - za, L = Math.hypot(dx, dz), ry = -Math.atan2(dz, dx), rz = Math.atan2(yb - ya, L), mx = (xa + xb) / 2, my = (ya + yb) / 2, mz = (za + zb) / 2;
      if (o.bed !== false) { put(B(L + 0.05, 0.42, 2.7, 0.4), M.gravel, mx, my + BED - 0.21, mz, ry, rz); put(B(L + 0.05, 0.3, 3.6, 0.4), M.gravel, mx, my + BED - 0.26, mz, ry, rz);
        c.addCol({ t: 'r', x0: ox + xa, x1: ox + xb, z0: oz + mz - 1.55 - Math.abs(dz) / 2, z1: oz + mz + 1.55 + Math.abs(dz) / 2, axis: 'x', dir: yb >= ya ? 1 : -1, ya: Math.min(ya, yb) + BED, yb: Math.max(ya, yb) + BED, mat: 'stone' }); }
      const nx = -dz / L, nz = dx / L; for (const s of [-1, 1]) { put(B(L + 0.02, 0.13, 0.035), M.rust, mx + nx * s * 0.72, my + BED + 0.075, mz + nz * s * 0.72, ry, rz); put(B(L + 0.02, 0.035, 0.07), M.steel, mx + nx * s * 0.72, my + BED + 0.125, mz + nz * s * 0.72, ry, rz); put(B(L + 0.02, 0.02, 0.14), M.rust, mx + nx * s * 0.72, my + BED + 0.02, mz + nz * s * 0.72, ry, rz); }
    }
    const T = 0.62, r = o.r || (() => 0.5); for (let a = a0 + T / 2; a < a1; a += T) { const [x, y, z] = at(a), [x2, y2, z2] = at(a + 0.1); if (r() < 0.03) continue; put(B(0.23, 0.17, 2.45, 0.6), M.pole || M.wood, x, y + BED - 0.055 + r() * 0.015, z, -Math.atan2(z2 - z, x2 - x) + (r() - 0.5) * 0.05, Math.atan2(y2 - y, 0.1)); }
    if (!o.g) { Wd.mergeGroupByMat(g); g.userData.cullRadius = 24; c.statics.add(g); }
    c.railKit.track += a1 - a0; return g;
  }
  const line = () => 0;
  // a siding d metres to the side, leaving the line near a0 and coming back near a1
  const side = (d, a0, a1, L = 9) => (a) => d * smooth(a0, a0 + L, a) * smooth(a1, a1 - L, a);

  // ---------------------------------------------------------------- the river bridge
  function bridge(c, r) {
    const Wd = W(), M = Wd.M, cx = Wd.riverCenterX(c.oz), hw = Wd.riverHalfW(c.oz), half = hw + 6, H = Wd.CH / 2; if (Math.abs(cx - c.ox) > H + half) return null;
    const y = R.y(cx, c.oz) + BED, x0 = Math.max(cx - half, c.ox - H), x1 = Math.min(cx + half, c.ox + H), g = new Z.S.Group(), add = (geo, mat, x, yy, z, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x - c.ox, yy, z); m.rotation.z = rz; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const L = x1 - x0, m = (x0 + x1) / 2, TH = 3.6, BW = 2.45, n = Math.round(half * 2 / 3);
    for (const s of [-1, 1]) { add(B(L, 0.55, 0.3), M.iron, m, y - 0.35, s * 1.0); add(B(L, 0.3, 0.3), M.iron, m, y + 0.05, s * BW); add(B(L, 0.26, 0.3), M.iron, m, y + TH, s * BW); add(B(L, 0.05, 1.0, 0.6), M.wood, m, y + 0.1, s * 1.85); add(B(L, 0.05, 0.05), M.steel, m, y + 1.1, s * (BW - 0.18));
      for (let k = 0; k <= n; k++) { const px = cx - half + k * half * 2 / n; if (px >= x0 - 0.01 && px < x1 + (x1 >= cx + half - 0.02 ? 0.02 : -0.01)) add(B(0.2, TH, 0.24), M.iron, px, y + TH / 2, s * BW); if (k < n) { const qx = px + half / n; if (qx > x0 && qx < x1) { const d = Math.hypot(half * 2 / n, TH); add(B(0.12, d, 0.1), M.rust, qx, y + TH / 2, s * BW, (k % 2 ? 1 : -1) * Math.atan2(half * 2 / n, TH)); } } }
      c.addCol({ t: 'b', x0, x1, z0: c.oz + s * BW - 0.18, z1: c.oz + s * BW + 0.18, y0: y - 0.5, y1: y + 1.2, mat: 'metal' }); c.addCol({ t: 'b', x0, x1, z0: c.oz + s * BW - 0.18, z1: c.oz + s * BW + 0.18, y0: y + TH - 0.2, y1: y + TH + 0.15, mat: 'metal' }); }
    for (let k = 0; k <= n; k += 1) { const px = cx - half + k * half * 2 / n; if (px >= x0 && px < x1) { add(B(0.2, 0.2, BW * 2), M.iron, px, y + TH, 0); add(B(0.16, 0.3, BW * 2), M.iron, px, y - 0.2, 0); } }
    for (const px of [-half * 0.42, half * 0.42]) if (cx + px > x0 && cx + px < x1) { for (const s of [-1, 1]) add(C(0.5, 0.62, 5, 12), M.concrete, cx + px, y - 3.0, s * 1.5); add(B(1.3, 0.5, 4.6), M.concrete, cx + px, y - 0.75, 0); }
    for (const s of [-1, 1]) { const px = cx + s * (half + 0.2); if (px > x0 - 0.6 && px < x1 + 0.6) { add(B(0.9, 2.6, 5.6, 0.4), M.concrete, px, y - 1.55, 0); } }
    c.addCol({ t: 'f', x0, x1, z0: c.oz - BW, z1: c.oz + BW, y: y + 0.05, mat: 'wood' }); void r;
    Wd.mergeGroupByMat(g); g.position.z = 0; g.userData.cullRadius = half + 4; c.statics.add(g); return { x: cx, half, y };
  }

  // ---------------------------------------------------------------- a level crossing at the middle of the block
  function crossing(c, r, paved) {
    const Wd = W(), M = Wd.M, x = c.ox, z = c.oz, y = R.y(x, z), w = paved ? 7.4 : 6.2, top = y + R.TOP, g = new Z.S.Group(), IMt = IM(), add = (geo, mat, lx, yy, lz, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(lx, yy, lz); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    for (const [zc, d] of [[0, 1.26], [-1.15, 0.7], [1.15, 0.7]]) for (let k = 0; k < 4; k++) add(B(w / 4 - 0.03, 0.14, d, 0.7), M.wood, -w / 2 + (k + 0.5) * w / 4, top - 0.075, zc);
    c.addCol({ t: 'f', x0: x - w / 2, x1: x + w / 2, z0: z - 1.5, z1: z + 1.5, y: top, mat: 'wood' });
    const run = 3.6; for (const s of [-1, 1]) { const zz = s * (1.5 + run), gy = Wd.heightAt(x, z + zz) + 0.045, L = Math.hypot(run, top - gy); const m = add(B(w, 0.16, L + 0.05, 0.18), paved ? M.asphalt : M.gravel, 0, (top + gy) / 2 - 0.08, s * (1.5 + run / 2)); m.rotation.x = s * Math.atan2(top - gy, run); c.addCol({ t: 'r', x0: x - w / 2, x1: x + w / 2, z0: Math.min(z + s * 1.5, z + zz), z1: Math.max(z + s * 1.5, z + zz), axis: 'z', dir: -s, ya: gy, yb: top, mat: 'stone' });
      if (paved) add(B(w / 2 - 0.4, 0.012, 0.35), M.paintW, s * -(w / 4), Wd.heightAt(x, z + s * 7.2) + 0.065, s * 7.2);
      // the crossbuck, its lights, and the gate: up, or snapped off
      const px = -s * (w / 2 + 0.75), pz = s * 3.3, py = Wd.heightAt(x + px, z + pz) - 0.05, ry = s > 0 ? 0 : Math.PI, fz = s * 0.09; add(C(0.06, 0.07, 3.5, 10), M.paintW, px, py + 1.75, pz); for (const q of [-1, 1]) { const b = new Z.S.Mesh(Z.Geo.box(1.35, 0.24, 0.025), M.paintW); b.position.set(px, py + 3.05, pz + fz + q * 0.014); b.rotation.set(0, ry, q * 0.86); b.castShadow = true; g.add(b); const t = Z.Yards.sign({ g }, q > 0 ? 'RAILROAD' : 'CROSSING', px, py + 3.05, pz + fz + (q * 0.014 + 0.016 + (q > 0 ? 0.004 : 0.03)) * s, 1.2, 0.19, IMt.plate, ry); t.rotation.z = q * 0.86; }
      add(B(0.9, 0.06, 0.06), M.iron, px, py + 2.3, pz + fz); for (const q of [-1, 1]) { add(C(0.17, 0.17, 0.05, 14), M.iron, px + q * 0.36, py + 2.3, pz + fz * 1.4, Math.PI / 2); add(C(0.09, 0.09, 0.03, 12), IMt.red, px + q * 0.36, py + 2.3, pz + fz * 1.8, Math.PI / 2); }
      if (paved) { const up = r() < 0.6, len = up ? w / 2 + 0.7 : 0.7 + r(); add(B(0.4, 0.9, 0.35), M.steel, px, py + 0.6, pz - fz * 3); const arm = add(B(0.1, len, 0.06), M.paintW, px + (up ? 0 : s * len / 2), up ? py + 1.1 + len / 2 : py + 1.05, pz - fz * 3); if (up) arm.rotation.z = -s * 0.1; else arm.rotation.z = Math.PI / 2 + s * 0.12; for (let k = 0; k < len / 0.8 - 0.4 && up; k++) add(B(0.105, 0.3, 0.065), IMt.red, px + s * (k * 0.8 + 0.5) * 0.1, py + 1.5 + k * 0.8, pz - fz * 3).rotation.z = -s * 0.1; }
      c.addCol({ t: 'c', x: x + px, z: z + pz, r: 0.12, y0: py - 0.2, y1: py + 3.5, mat: 'metal' }); c.avoid.push([x + px, z + pz, 0.8]);
    }
    Wd.mergeGroupByMat(g); g.userData.cullRadius = 8; c.statics.add(g); c.railKit.crossings.push({ x, z, y: top });
  }

  // ---------------------------------------------------------------- rolling stock, standing on a track at (a, off)
  const wheels = (add, M, L) => { for (const bx of [-L / 2 + 1.5, L / 2 - 1.5]) { add(B(2.0, 0.34, 1.9), M.iron, bx, 0.6, 0); for (const wx of [-0.62, 0.62]) { add(C(0.06, 0.06, 1.6, 8), M.iron, bx + wx, 0.42, 0, Math.PI / 2); for (const s of [-1, 1]) { add(C(0.42, 0.42, 0.11, 18), M.steel, bx + wx, 0.42, s * 0.72, Math.PI / 2); add(C(0.47, 0.47, 0.03, 18), M.rust, bx + wx, 0.42, s * 0.665, Math.PI / 2); add(B(0.34, 0.3, 0.16), M.iron, bx + wx, 0.45, s * 0.92); } } for (const s of [-1, 1]) add(B(1.7, 0.16, 0.1), M.iron, bx, 0.62, s * 0.92); } for (const s of [-1, 1]) { add(B(0.5, 0.26, 0.24), M.iron, s * (L / 2 + 0.25), 0.82, 0); add(B(0.16, 0.34, 0.34), M.iron, s * (L / 2 + 0.5), 0.82, 0); } };
  function stock(c, a, off, kind, r, deck = 0) { // deck: a platform stands at its door, on that side
    const Wd = W(), M = Wd.M, x = c.ox + a, z = c.oz + off, I = IM(), L = { box: 10.4, hopper: 9.6, tank: 10, flat: 10.4, caboose: 8, loco: 12, gondola: 10 }[kind], ya = R.y(x - L / 2, c.oz), yb = R.y(x + L / 2, c.oz), y = (ya + yb) / 2 + R.TOP, g = new Z.S.Group(), hue = [M.rust, I.blue, I.green, I.boxcar, I.orange][(r() * 5) | 0], W2 = 1.42;
    const add = (geo, mat, lx, ly, lz, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(lx, ly, lz); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    g.position.set(x - c.ox, y, z - c.oz); g.rotation.set(0, 0, Math.atan2(yb - ya, L)); const col = (x0, x1, z0, z1, y0, y1, mat = 'metal') => c.addCol({ t: 'b', x0: x + x0, x1: x + x1, z0: z + z0, z1: z + z1, y0: y + y0, y1: y + y1, mat }), out = { kind, x, z, y, L };
    const ladder = (lx, s, h0, h1) => { for (const q of [-0.2, 0.2]) add(B(0.03, h1 - h0, 0.03), M.steel, lx + q, (h0 + h1) / 2, s * (W2 + 0.07)); for (let h = h0 + 0.15; h < h1; h += 0.36) add(B(0.4, 0.025, 0.025), M.steel, lx, h, s * (W2 + 0.07)); };
    wheels(add, M, L); add(B(L, 0.24, 1.0), M.iron, 0, 0.92, 0);
    if (kind === 'box') {
      const F1 = 1.1, H = 2.75, D = 1.15, os = deck || (off < 0 ? -1 : 1); add(B(L, 0.12, W2 * 2, 0.6), M.wood, 0, F1 - 0.06, 0); c.addCol({ t: 'f', x0: x - L / 2, x1: x + L / 2, z0: z - W2, z1: z + W2, y: y + F1, mat: 'wood' });
      for (const s of [-1, 1]) { add(B(0.07, H, W2 * 2), hue, s * L / 2, F1 + H / 2, 0); col(s * L / 2 - 0.08, s * L / 2 + 0.08, -W2, W2, 0.7, F1 + H); for (const [p, q] of [[-L / 2, -D], [D, L / 2]]) { add(B(q - p, H, 0.07), hue, (p + q) / 2, F1 + H / 2, s * W2); for (let k = p + 0.4; k < q; k += 0.8) add(B(0.08, H, 0.05), hue, k, F1 + H / 2, s * (W2 + 0.05)); col(p, q, s * W2 - 0.07, s * W2 + 0.07, 0.7, F1 + H); } add(B(L, 0.12, 0.12), hue, 0, F1 + H, s * W2); add(B(L, 0.14, 0.1), M.iron, 0, F1 - 0.05, s * (W2 + 0.03));
        const open = s === os; add(B(D * 2 + 0.1, H - 0.1, 0.05), hue, open ? D * 2 + 0.15 : 0, F1 + H / 2 - 0.05, s * (W2 + 0.11)); for (const k of [-0.7, 0, 0.7]) add(B(0.06, H - 0.2, 0.04), M.iron, (open ? D * 2 + 0.15 : 0) + k, F1 + H / 2 - 0.05, s * (W2 + 0.15)); add(B(L * 0.75, 0.05, 0.05), M.steel, 0.8, F1 + H - 0.02, s * (W2 + 0.12)); if (!open) col(-D, D, s * W2 - 0.07, s * W2 + 0.12, 0.7, F1 + H); ladder(s * -(L / 2 - 0.45), s, 0.7, F1 + H); }
      for (const s of [-1, 1]) add(B(L + 0.12, 0.07, W2 + 0.12), hue, 0, F1 + H + 0.1, s * (W2 / 2 + 0.03), s * 0.1); add(B(L - 0.3, 0.05, 0.5), M.wood, 0, F1 + H + 0.26, 0); col(-L / 2, L / 2, -W2, W2, F1 + H, F1 + H + 0.2);
      // crates inside, and a plank ramp up to the open door
      for (let k = 0; k < 3; k++) { const px = -L / 2 + 0.9 + k * 0.95, s = 0.6 + r() * 0.25; if (r() < 0.75) { add(B(s, s, s, 0.8), M.crate, px, F1 + s / 2, (r() - 0.5) * 1.2); } } c.loot.push({ x: x + L / 2 - 1.2, z, y: y + F1 + 0.05, tier: 1 }); if (r() < 0.5) c.loot.push({ x: x - L / 2 + 2.6, z: z + 0.6, y: y + F1 + 0.05, tier: 1 });
      if (deck) { out.way = [[x, z + os * (W2 + 1.6)], [x, z]]; out.deck = true; add(B(1.5, 0.05, 0.75), M.steel, 0, F1 + 0.03, os * (W2 + 0.2)); c.addCol({ t: 'f', x0: x - 0.75, x1: x + 0.75, z0: Math.min(z + os * W2, z + os * (W2 + 0.6)), z1: Math.max(z + os * W2, z + os * (W2 + 0.6)), y: y + F1, mat: 'metal' }); } else {
      const gz = z + os * (W2 + 3.0), gy = Wd.heightAt(x, gz), rise = y + F1 - gy, m = add(B(1.1, 0.07, Math.hypot(3.0, rise), 0.7), M.wood, 0, (F1 + (gy - y)) / 2, os * (W2 + 1.5)); m.rotation.x = os * Math.atan2(rise, 3.0); c.addCol({ t: 'r', x0: x - 0.55, x1: x + 0.55, z0: Math.min(gz, z + os * W2), z1: Math.max(gz, z + os * W2), axis: 'z', dir: -os, ya: gy, yb: y + F1, mat: 'wood' });
      out.way = [[x, gz + os * 0.6], [x, z]]; }
      out.floor = y + F1; out.inside = [x + L / 2 - 1.6, z];
    } else if (kind === 'hopper') {
      add(B(L - 0.6, 1.5, W2 * 2), hue, 0, 2.55, 0); for (const s of [-1, 1]) { const m = add(B(1.7, 1.5, W2 * 2 - 0.1), hue, s * (L / 2 - 1.3), 1.9, 0); m.rotation.z = -s * 0.7; add(B(0.08, 2.2, W2 * 2), M.iron, s * (L / 2 - 0.1), 2.1, 0); for (let k = -L / 2 + 0.8; k < L / 2 - 0.5; k += 0.9) add(B(0.09, 1.5, 0.08), hue, k, 2.55, s * (W2 + 0.03)); ladder(s * (L / 2 - 0.35), s, 0.8, 3.3); } for (const q of [-1.4, 1.4]) add(Z.Geo.cone(0.95, 1.0, 4), M.iron, q, 1.35, 0, Math.PI, Math.PI / 4); add(B(L - 0.9, 0.08, W2 * 2 - 0.3, 0.6), M.gravel, 0, 3.24, 0); col(-L / 2, L / 2, -W2, W2, 0.4, 3.3);
    } else if (kind === 'gondola') {
      add(B(L, 0.12, W2 * 2, 0.6), M.iron, 0, 1.1, 0); for (const s of [-1, 1]) { add(B(L, 1.2, 0.07), hue, 0, 1.75, s * W2); add(B(0.07, 1.2, W2 * 2), hue, s * L / 2, 1.75, 0); for (let k = -L / 2 + 0.5; k < L / 2; k += 1.0) add(B(0.08, 1.2, 0.08), hue, k, 1.75, s * (W2 + 0.05)); } for (let k = 0; k < 9; k++) add(B(0.8 + r(), 0.2 + r() * 0.35, 0.6 + r() * 0.8), r() < 0.6 ? M.rust : M.steel, (r() - 0.5) * (L - 2), 1.5 + r() * 0.6, (r() - 0.5) * 1.4, r(), r() * 3, r() * 0.6); col(-L / 2, L / 2, -W2, W2, 0.4, 2.35);
    } else if (kind === 'tank') {
      const t = add(C(1.25, 1.25, L - 1.0, 22), r() < 0.5 ? M.iron : M.paintW, 0, 2.3, 0); t.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const e = add(Z.Geo.sphere(1.25, 18, 10), t.material, s * (L / 2 - 0.5), 2.3, 0); e.scale.set(0.35, 1, 1); add(B(0.3, 0.5, 2.0), M.iron, s * (L / 2 - 1.3), 1.2, 0); add(B(L - 1.4, 0.04, 0.04), M.steel, 0, 3.0, s * 1.2); ladder(0.7, s, 0.9, 3.4); for (const q of [-2.4, 0, 2.4]) add(Z.Geo.torus(1.26, 0.03, 6, 24), M.steel, q, 2.3, 0, 0, Math.PI / 2); } add(C(0.42, 0.42, 0.4, 14), M.steel, 0, 3.65, 0); add(B(1.6, 0.05, 1.6), M.steel, 0, 3.52, 0); add(B(1.6, 0.5, 0.02), hue, 1.8, 2.3, 1.262); col(-L / 2, L / 2, -1.25, 1.25, 0.4, 3.5);
    } else if (kind === 'flat') {
      add(B(L, 0.16, W2 * 2, 0.6), M.wood, 0, 1.08, 0); const box = r() < 0.5; if (box) { const cc = [I.red, I.blue, I.green, I.orange][(r() * 4) | 0]; add(B(6.1, 2.55, 2.4), cc, -1.2, 2.44, 0); for (const s of [-1, 1]) for (let k = -4.1; k < 1.8; k += 0.3) add(B(0.12, 2.35, 0.05), cc, k, 2.44, s * 1.22); for (const q of [-0.6, 0.6]) add(B(0.04, 2.4, 1.1), M.steel, 1.87, 2.44, q); col(-4.25, 1.85, -1.2, 1.2, 1.1, 3.75); } else { for (let k = 0; k < 4; k++) for (let q = 0; q < 6 - k; q++) add(C(0.21, 0.23, 8.4, 9), M.bark || M.wood, 0, 1.4 + k * 0.38, -1.05 + k * 0.21 + q * 0.42, 0, 0, Math.PI / 2); for (const s of [-1, 1]) for (const q of [-3.4, 0, 3.4]) add(B(0.08, 1.7, 0.08), M.steel, q, 1.95, s * 1.36); col(-4.3, 4.3, -1.3, 1.3, 1.1, 2.7, 'wood'); } col(-L / 2, L / 2, -W2, W2, 0.4, 1.16); c.addCol({ t: 'f', x0: x - L / 2, x1: x + L / 2, z0: z - W2, z1: z + W2, y: y + 1.16, mat: 'wood' });
    } else if (kind === 'caboose') {
      const F1 = 1.1, H = 2.4, hl = L / 2 - 1.0, cm = I.red; add(B(L, 0.12, W2 * 2, 0.6), M.wood, 0, F1 - 0.06, 0); c.addCol({ t: 'f', x0: x - L / 2, x1: x + L / 2, z0: z - W2, z1: z + W2, y: y + F1, mat: 'wood' });
      for (const s of [-1, 1]) { for (const [p, q, h0, h1] of [[-hl, -1.8, 0, H], [-0.9, 0.9, 0, H], [1.8, hl, 0, H], [-1.8, -0.9, 0, 0.95], [0.9, 1.8, 0, 0.95], [-1.8, -0.9, 1.75, H], [0.9, 1.8, 1.75, H]]) { add(B(q - p, h1 - h0, 0.07), cm, (p + q) / 2, F1 + (h0 + h1) / 2, s * W2); if (!h0) col(p, q, s * W2 - 0.06, s * W2 + 0.06, 0.7, F1 + h1); } for (const q of [-1.35, 1.35]) add(B(0.9, 0.8, 0.02), M.glass, q, F1 + 1.35, s * W2);
        for (const e of [-1, 1]) { add(B(0.07, H, W2 - 0.42), cm, e * hl, F1 + H / 2, s * (0.42 + (W2 - 0.42) / 2)); col(e * hl - 0.06, e * hl + 0.06, s > 0 ? 0.42 : -W2, s > 0 ? W2 : -0.42, 0.7, F1 + H); add(B(0.04, 0.95, 0.04), I.yellow, e * (L / 2 - 0.06), F1 + 0.5, s * (W2 - 0.1)); } }
      for (const e of [-1, 1]) { add(B(0.07, 0.35, 0.86), cm, e * hl, F1 + H - 0.17, 0); add(B(0.04, 0.04, W2 * 2 - 0.2), I.yellow, e * (L / 2 - 0.06), F1 + 0.97, 0); for (let k = 0; k < 3; k++) add(B(0.55, 0.04, 0.3), M.steel, e * (L / 2 - 0.35), 0.3 + k * 0.3, -(W2 + 0.35 - k * 0.12)); }
      add(B(L, 0.08, W2 * 2 + 0.2), M.iron, 0, F1 + H + 0.04, 0); add(B(2.0, 0.75, 1.5), cm, 0, F1 + H + 0.42, 0); add(B(2.2, 0.07, 1.7), M.iron, 0, F1 + H + 0.83, 0); add(C(0.07, 0.07, 1.0, 8), M.iron, 1.9, F1 + H + 0.5, 0.7); col(-L / 2, L / 2, -W2, W2, F1 + H, F1 + H + 0.1);
      add(B(1.9, 0.45, 0.7), M.wood, -1.6, F1 + 0.23, -0.95); add(B(1.9, 0.12, 0.7), M.fabric, -1.6, F1 + 0.5, -0.95); col(-2.55, -0.65, -1.3, -0.6, F1, F1 + 0.55, 'wood'); add(C(0.25, 0.28, 0.75, 12), M.iron, 1.9, F1 + 0.38, 0.8); add(C(0.06, 0.06, 1.6, 8), M.iron, 1.9, F1 + 1.55, 0.8); col(1.6, 2.2, 0.5, 1.1, F1, F1 + 0.8); add(B(0.9, 0.05, 0.6), M.wood, 0.4, F1 + 0.75, 1.0); col(-0.05, 0.85, 0.7, 1.35, F1, F1 + 0.78, 'wood'); c.loot.push({ x: x + 0.4, z: z + 1.0, y: y + F1 + 0.82, tier: 2 });
      const sx = L / 2 - 0.4, gz = z - W2 - 2.6, gy = Wd.heightAt(x + sx, gz), rise = y + F1 - gy; { const m = add(B(0.75, 0.07, Math.hypot(2.6, rise), 0.7), M.wood, sx, (F1 + gy - y) / 2, -(W2 + 1.3)); m.rotation.x = -Math.atan2(rise, 2.6); } c.addCol({ t: 'r', x0: x + sx - 0.4, x1: x + sx + 0.4, z0: gz, z1: z - W2, axis: 'z', dir: 1, ya: gy, yb: y + F1, mat: 'wood' }); out.way = [[x + sx, gz - 0.5], [x + sx, z]]; out.floor = y + F1; out.inside = [x, z];
    } else { // a road-switcher diesel: long hood, cab, short hood, walkways and rails
      const cm = I.blue, F1 = 1.15; add(B(L, 0.3, 2.7), M.iron, 0, F1 - 0.15, 0); add(B(5.6, 1.9, 1.7), cm, -2.4, F1 + 0.95, 0); add(B(1.6, 1.3, 1.7), cm, 4.4, F1 + 0.65, 0); add(B(2.2, 2.5, 2.7), cm, 2.3, F1 + 1.25, 0); add(B(2.5, 0.12, 2.9), M.iron, 2.3, F1 + 2.55, 0); for (const s of [-1, 1]) { for (const q of [1.85, 2.8]) add(B(0.7, 0.75, 0.03), M.glass, q, F1 + 1.75, s * 1.36); add(B(0.03, 0.7, 0.9), M.glass, 3.42, F1 + 1.8, s * 0.65); add(B(0.03, 0.7, 0.7), M.glass, 1.19, F1 + 2.15, s * 0.8); for (let k = 0; k < 6; k++) add(B(0.75, 0.9, 0.03), M.iron, -4.7 + k * 0.92, F1 + 0.85, s * 0.86); add(B(L - 0.4, 0.04, 0.04), I.yellow, 0, F1 + 1.0, s * 1.33); for (let q = -L / 2 + 0.3; q < L / 2; q += 1.4) add(B(0.04, 1.0, 0.04), I.yellow, q, F1 + 0.5, s * 1.33); add(C(0.45, 0.45, 0.1, 18), M.iron, -4.4 + (s > 0 ? 1.4 : 0), F1 + 1.95, 0); for (const e of [-1, 1]) for (let k = 0; k < 3; k++) add(B(0.3, 0.05, 0.6), M.steel, e * (L / 2 - 0.1), 0.35 + k * 0.28, s * 1.0); } add(B(0.5, 0.5, 0.5), M.iron, -1.6, F1 + 2.1, 0); add(C(0.13, 0.13, 0.08, 12), M.lampOff, 5.22, F1 + 1.0, 0.18, 0, 0, Math.PI / 2); add(C(0.13, 0.13, 0.08, 12), M.lampOff, 5.22, F1 + 1.0, -0.18, 0, 0, Math.PI / 2); add(B(0.15, 0.7, 2.6), I.yellow, L / 2, 0.75, 0); add(B(0.15, 0.7, 2.6), I.yellow, -L / 2, 0.75, 0); add(C(0.4, 0.4, 2.4, 14), M.iron, 0, 0.62, 0, 0, 0, Math.PI / 2); col(-L / 2, L / 2, -1.36, 1.36, 0.2, F1 + 2.5); c.loot.push({ x: x + 2.3, z: z + 2.3, y: null, tier: 1 });
    }
    Wd.mergeGroupByMat(g); g.userData.cullRadius = L / 2 + 2; c.statics.add(g); c.avoid.push([x, z, L / 2]); c.railKit.stock.push(out); return out;
  }
  R.stock = stock;

  // ---------------------------------------------------------------- buildings by the line
  // a switch tower: a brick base, stairs up the outside to a glazed room with the lever frame and the track plan
  function tower(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, f = F(c, x, z, theta, 2.6, 2.6), w = 4.0, d = 3.6, h0 = 3.0, h1 = 2.5, hw = w / 2, hd = d / 2, I = IM(); f.footing(w + 0.2, d + 0.2);
    for (const s of [-1, 1]) { f.box(w, h0, 0.22, M.brick, 0, h0 / 2, s * hd); f.colBox(-hw, hw, s * hd - 0.11, s * hd + 0.11, -0.4, h0, 'stone'); f.box(0.22, h0, d, M.brick, s * hw, h0 / 2, 0); f.colBox(s * hw - 0.11, s * hw + 0.11, -hd, hd, -0.4, h0, 'stone'); } f.box(0.9, 0.7, 0.04, M.glass, 0, 1.8, -hd - 0.1);
    f.box(w + 0.5, 0.18, d + 0.5, M.wood, 0, h0 + 0.05, 0); f.floorCol(-hw - 0.2, hw + 0.2, -hd - 0.2, hd + 0.2, h0 + 0.14); const y = h0 + 0.14;
    const wallS = (axis, k, a, b, lo, hi) => { const L = b - a, m = (a + b) / 2; if (axis === 'x') { f.box(L, hi - lo, 0.12, M.siding, m, y + (lo + hi) / 2, k); if (lo < 1) f.colBox(a, b, k - 0.06, k + 0.06, y + lo - 0.1, y + hi, 'wood'); } else { f.box(0.12, hi - lo, L, M.siding, k, y + (lo + hi) / 2, m); if (lo < 1) f.colBox(k - 0.06, k + 0.06, a, b, y + lo - 0.1, y + hi, 'wood'); } };
    for (const k of [-hd, hd]) { wallS('x', k, -hw, hw, 0, 0.9); wallS('x', k, -hw, hw, 2.1, h1); f.box(w - 0.2, 1.2, 0.02, M.glass, 0, y + 1.5, k); f.colBox(-hw, hw, k - 0.03, k + 0.03, y + 0.9, y + 2.1, 'glass'); for (const q of [-hw, -0.65, 0.65, hw]) f.box(0.08, 1.2, 0.08, M.siding, q, y + 1.5, k); }
    wallS('z', -hw, -hd, hd, 0, 0.9); wallS('z', -hw, -hd, hd, 2.1, h1); f.box(0.02, 1.2, d - 0.2, M.glass, -hw, y + 1.5, 0); f.colBox(-hw - 0.03, -hw + 0.03, -hd, hd, y + 0.9, y + 2.1, 'glass'); wallS('z', hw, -hd, 0.5, 0, h1); wallS('z', hw, 1.45, hd, 0, h1); wallS('z', hw, 0.5, 1.45, 2.05, h1);
    f.box(w + 1.0, 0.1, d + 1.0, M.roof, 0, y + h1 + 0.05, 0); f.box(w + 0.4, 0.35, d + 0.4, M.roof, 0, y + h1 + 0.25, 0);
    // levers in a row at the front, the plan of the tracks over them, a chair and a stove
    f.box(2.8, 0.35, 0.4, M.iron, -0.2, y + 0.18, -hd + 0.45); f.colBox(-1.6, 1.2, -hd + 0.25, -hd + 0.65, y, y + 1.0, 'metal'); for (let k = 0; k < 12; k++) { const m = f.box(0.04, 1.1, 0.05, [I.red, I.blue, M.iron][k % 3], -1.45 + k * 0.23, y + 0.85, -hd + 0.45); m.rotation.x = k % 4 === 1 ? 0.35 : -0.12; f.box(0.05, 0.16, 0.06, M.steel, -1.45 + k * 0.23, y + 1.42, -hd + 0.45 + (k % 4 === 1 ? 0.2 : -0.07)); } f.box(2.4, 0.4, 0.05, M.paintW, -0.2, y + 2.27, -hd + 0.1); for (const [a, b, yy] of [[-1.3, 0.9, 2.2], [-0.8, 0.5, 2.32]]) f.box(b - a, 0.02, 0.01, M.iron, (a + b) / 2, y + yy, -hd + 0.13); f.box(0.45, 0.05, 0.45, M.wood, -1.2, y + 0.45, 0.5); f.box(0.45, 0.5, 0.05, M.wood, -1.2, y + 0.75, 0.72); for (const s of [-1, 1]) f.box(0.05, 0.45, 0.4, M.wood, -1.2 + s * 0.18, y + 0.22, 0.5); f.box(1.0, 0.8, 0.5, M.wood, -1.3, y + 0.4, hd - 0.35); f.colBox(-1.8, -0.8, hd - 0.6, hd - 0.1, y, y + 0.8, 'wood'); { const [lx, lz] = f.toW(-1.3, hd - 0.35); c.loot.push({ x: lx, z: lz, y: f.base + y + 0.85, tier: 2 }); }
    // the stairs up the side to a landing at the door
    f.box(1.1, 0.1, 1.5, M.wood, hw + 0.75, y - 0.05, 0.95); f.floorCol(hw + 0.1, hw + 1.3, 0.2, 1.7, y); for (const [px, pz] of [[hw + 1.2, 0.3], [hw + 1.2, 1.6]]) { f.box(0.1, y - f.lo + f.base, 0.1, M.wood, px, (y + f.lo - f.base) / 2, pz); } f.colBox(hw + 1.22, hw + 1.32, 0.2, 1.7, y, y + 1.0, 'wood'); f.box(0.06, 0.06, 1.5, M.wood, hw + 1.27, y + 1.0, 0.95); f.colBox(hw + 0.1, hw + 1.3, 1.66, 1.76, y, y + 1.0, 'wood'); f.box(1.2, 0.06, 0.06, M.wood, hw + 0.7, y + 1.0, 1.71);
    const run = 3.9, sx = hw + 0.72, z1 = 0.2, z0 = z1 - run, [gx, gz] = f.toW(sx, z0 - 0.2), gy = Wd.heightAt(gx, gz) - f.base, n = 14; for (let k = 0; k < n; k++) f.box(1.0, 0.05, run / n + 0.04, M.wood, sx, lerp(gy, y, (k + 1) / n) - 0.03, z0 + (k + 0.5) * run / n); for (const s of [-1, 1]) { const m = f.box(0.06, 0.25, Math.hypot(run, y - gy), M.wood, sx + s * 0.52, (gy + y) / 2 - 0.1, (z0 + z1) / 2); m.rotation.x = -Math.atan2(y - gy, run); const h = f.box(0.05, 0.05, Math.hypot(run, y - gy), M.wood, sx + s * 0.52, (gy + y) / 2 + 0.95, (z0 + z1) / 2); h.rotation.x = -Math.atan2(y - gy, run); }
    { const [ax, az] = f.toW(sx - 0.5, z0), [ex, ez] = f.toW(sx + 0.5, z1), [lx, lz] = f.toW(sx, z0), [hx, hz] = f.toW(sx, z1), axis = Math.abs(hx - lx) > Math.abs(hz - lz) ? 'x' : 'z', dir = (axis === 'x' ? hx - lx : hz - lz) > 0 ? 1 : -1; c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis, dir, ya: f.base + gy, yb: f.base + y, mat: 'wood' }); }
    Z.Yards.sign(f, R.name(), -0.2, h0 - 0.35, -hd - 0.13, 2.2, 0.4, I.plate); f.cover(-hw - 0.4, hw + 1.4, -hd - 0.4, hd + 0.4); f.done(7); c.avoid.push([x, z, 5]); void r;
    c.railKit.tower = { x, z, base: f.base, foot: f.toW(sx, z0 - 0.6), top: f.toW(sx, 0.95), room: f.toW(0.6, 0.97), y: f.base + y }; return f;
  }
  const NAMES = ['HOLLIS JUNCTION', 'DUNMORE', 'PIKE CREEK', 'ELDER VALLEY', 'MARSH END', 'CORDELL', 'TANNERY SIDING', 'WICKETT'];
  R.name = () => NAMES[W().hash(3, 7, W().theme.seed) % NAMES.length];
  // a loading platform beside a track: a concrete deck at the height of a freight car's floor, a roof, crates, a ramp
  function platform(c, x, z, side, L, r) {
    const Wd = W(), M = Wd.M, th = side > 0 ? 0 : Math.PI, f = F(c, x, z, th, L / 2, 1.8), I = IM(), h = R.y(x, c.oz) + R.TOP + 1.05 - f.base, hd = 1.75, lo = f.lo - f.base - 0.3; f.box(L, h - lo, hd * 2, M.concrete, 0, (h + lo) / 2, 0, 0.4); f.colBox(-L / 2, L / 2, -hd, hd, lo, h - 0.03, 'stone'); f.floorCol(-L / 2, L / 2, -hd, hd, h); f.box(L, 0.02, 0.18, I.yellow, 0, h + 0.012, -hd + 0.12); f.box(L, 0.22, 0.1, M.wood, 0, h - 0.18, -hd - 0.04);
    for (let k = 0; k <= 3; k++) { const px = -L / 2 + 0.4 + k * (L - 0.8) / 3; f.box(0.18, 3.0, 0.18, M.wood, px, h + 1.5, hd - 0.4); f.colBox(px - 0.1, px + 0.1, hd - 0.5, hd - 0.3, h, h + 3, 'wood'); const b = f.box(0.1, 1.2, 0.1, M.wood, px, h + 2.6, hd - 0.85); b.rotation.x = -0.8; } f.box(L + 0.6, 0.08, 3.6, M.roof, 0, h + 3.05, 0.1).rotation.x = -0.07;
    for (let k = 0; k < 5; k++) { const s = 0.65 + r() * 0.3, px = -L / 2 + 1.2 + k * (L - 2.4) / 4 + (r() - 0.5) * 0.5; if (r() < 0.25) continue; f.box(s, s, s, M.crate, px, h + s / 2, 0.55, 0.8).rotation.y = (r() - 0.5) * 0.4; f.colBox(px - s / 2, px + s / 2, 0.55 - s / 2, 0.55 + s / 2, h, h + s, 'wood'); if (r() < 0.4) f.box(s * 0.8, s * 0.7, s * 0.8, M.crate, px + 0.05, h + s + s * 0.35, 0.55, 0.8); } for (const px of [-L / 4, L / 4]) { const [lx, lz] = f.toW(px, -0.6); c.loot.push({ x: lx, z: lz, y: f.base + h + 0.04, tier: 1 }); }
    // the ramp up at one end
    const run = Math.max(3.2, h * 2.4), [gx, gz] = f.toW(L / 2 + run, 0), gy = Wd.heightAt(gx, gz) - f.base, m = f.box(Math.hypot(run, h - gy), 0.2, 2.2, M.concrete, L / 2 + run / 2, (h + gy) / 2 - 0.1, 0, 0.4); m.rotation.z = -Math.atan2(h - gy, run); { const [ax, az] = f.toW(L / 2, -1.1), [ex, ez] = f.toW(L / 2 + run, 1.1), [hx, hz] = f.toW(L / 2, 0), axis = 'x', dir = hx - gx > 0 ? 1 : -1; void hz; c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis, dir, ya: f.base + gy, yb: f.base + h, mat: 'stone' }); }
    f.cover(-L / 2, L / 2 + run, -hd, hd); f.done(8); c.avoid.push([x, z, L / 2 + 1]); c.railKit.platform = { x, z, y: f.base + h, foot: f.toW(L / 2 + run + 0.6, 0), top: f.toW(L / 2 - 0.8, -0.6) };
  }
  // the passenger platform in front of the town's station
  function halt(c, sx, sz, r) {
    const Wd = W(), M = Wd.M, x = c.ox + sx * 13, z = c.oz + sz * 3.7, f = F(c, x, z, sz > 0 ? 0 : Math.PI, 6.4, 1.7), I = IM(), h = Math.max(0.32, R.y(x, c.oz) + 0.5 - f.base), lo = f.lo - f.base - 0.3, L = 12.6, hd = 1.7; f.box(L, h - lo, hd * 2, M.concrete, 0, (h + lo) / 2, 0, 0.4); f.colBox(-L / 2, L / 2, -hd, hd, lo, h - 0.03, 'stone'); f.floorCol(-L / 2, L / 2, -hd, hd, h); f.box(L, 0.012, 0.3, I.yellow, 0, h + 0.008, -hd + 0.25);
    for (const px of [-4.6, 0, 4.6]) { f.box(0.16, 2.9, 0.16, I.green, px, h + 1.45, 0.7); f.colBox(px - 0.09, px + 0.09, 0.61, 0.79, h, h + 2.9, 'metal'); for (const s of [-1, 1]) { const b = f.box(0.08, 1.0, 0.08, I.green, px, h + 2.55, 0.7 + s * 0.35); b.rotation.x = s * 0.8; } } f.box(L - 1.4, 0.09, 3.2, M.roof, 0, h + 2.95, 0.2); f.box(L - 1.4, 0.25, 0.05, I.green, 0, h + 2.85, -1.4);
    for (const px of [-2.3, 2.3]) { f.box(1.8, 0.06, 0.45, M.wood, px, h + 0.46, 0.75); f.box(1.8, 0.4, 0.05, M.wood, px, h + 0.75, 0.98); for (const s of [-0.75, 0.75]) f.box(0.06, 0.46, 0.42, M.iron, px + s, h + 0.23, 0.75); f.colBox(px - 0.9, px + 0.9, 0.52, 1.0, h, h + 0.9, 'wood'); } Z.Yards.sign(f, R.name(), 0, h + 2.35, 0.6, 3.2, 0.5, I.green, Math.PI); f.box(0.7, 0.45, 0.45, M.fabricB, -4.0, h + 0.23, -0.2); f.box(0.5, 0.35, 0.35, M.fabric, -3.5, h + 0.18, 0.2); { const [lx, lz] = f.toW(-3.7, -0.4); c.loot.push({ x: lx, z: lz, y: f.base + h + 0.05, tier: 1 }); }
    for (const e of [-1, 1]) { const [qx, qz] = f.toW(e * (L / 2 + 1.0), 0), run = clamp((h - Wd.heightAt(qx, qz) + f.base) * 2.6, 1.0, 3.2), [gx, gz] = f.toW(e * (L / 2 + run), 0), gy = Wd.heightAt(gx, gz) - f.base; if (h - gy < 0.1) continue; const m = f.box(Math.hypot(run, h - gy), 0.12, 3.2, M.concrete, e * (L / 2 + run / 2), (h + gy) / 2 - 0.06, 0, 0.4); m.rotation.z = -e * Math.atan2(h - gy, run); const [ax, az] = f.toW(e * L / 2, -1.6), [ex, ez] = f.toW(e * (L / 2 + run), 1.6); c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis: 'x', dir: f.toW(e * L / 2, 0)[0] > gx ? 1 : -1, ya: f.base + gy, yb: f.base + h, mat: 'stone' }); }
    f.cover(-L / 2 - 1, L / 2 + 1, -hd, hd); f.done(8); c.railKit.station = { x, z, y: f.base + h, sx, sz }; void r;
  }

  // ---------------------------------------------------------------- a block of the line
  R.build = function* (c, inf, urban) {
    const Wd = W(), M = Wd.M, r = Z.rng(Wd.hash(c.cx, c.cz, Wd.theme.seed ^ 0x7a13) | 0), H = Wd.CH / 2, kind = inf.railKind; c.cover = c.cover || []; c.weeds = c.weeds || [];
    const kit = (c.railKit = { kind, track: 0, crossings: [], stock: [], bridge: null });
    // where the bridge is, the track has no ballast under it
    const bx = Wd.riverCenterX(c.oz) - c.ox, half = Wd.riverHalfW(c.oz) + 6, spans = []; if (bx - half < H && bx + half > -H) { const a = clamp(bx - half, -H, H), b = clamp(bx + half, -H, H); if (a > -H) spans.push([-H, a, true]); spans.push([a, b, false]); if (b < H) spans.push([b, H, true]); } else spans.push([-H, H, true]);
    for (const [a, b, bed] of spans) if (b - a > 0.3) track(c, a, b, line, { bed, r }); kit.bridge = bridge(c, r); yield;
    c.cover.push([c.ox - H, c.ox + H, c.oz - 2.2, c.oz + 2.2]); for (let k = 0; k < 26; k++) { const a = (r() - 0.5) * 2 * H; if (Math.abs(a - bx) < half) continue; c.weeds.push([c.ox + a, c.oz + (r() < 0.5 ? -1 : 1) * (1.5 + r() * 0.9), 0.25 + r() * 0.3]); }
    if (inf.roadNS && Wd.riverInfo(c.ox, c.oz).dist > half + 3) { crossing(c, r, urban || inf.nsKind === 'paved'); yield; }
    if (urban) {
      // a chain-link fence keeps the town off the line, holed here and there
      const g = new Z.S.Group(), I = IM(); for (const s of [-1, 1]) for (const [a0, a1] of [[-H, -8.2], [8.2, H]]) { if (inf.railKind === 'station' && inf.railLot && inf.railLot[1] === s && Math.sign(a0 + a1) === inf.railLot[0]) continue; for (let a = a0; a < a1 - 0.5; a += 2.95) { const b = Math.min(a1, a + 2.95), x = c.ox + (a + b) / 2, z = c.oz + s * 5.7; if (Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + 6) continue; const y = Wd.heightAt(x, z), p = new Z.S.Mesh(C(0.035, 0.035, 2.1, 7), M.steel); p.position.set(a, Wd.heightAt(c.ox + a, z) + 1.0, s * 5.7); g.add(p); if (r() < 0.16) continue; const m = new Z.S.Mesh(B(b - a, 1.85, 0.02, 2.4), I.chain); m.position.set((a + b) / 2, y + 0.98, s * 5.7); m.castShadow = false; g.add(m); const t = new Z.S.Mesh(B(b - a, 0.04, 0.04), M.steel); t.position.set((a + b) / 2, y + 1.92, s * 5.7); g.add(t); c.addCol({ t: 'b', x0: c.ox + a, x1: c.ox + b, z0: z - 0.05, z1: z + 0.05, y0: y - 0.3, y1: y + 1.95, mat: 'metal' }); } } Wd.mergeGroupByMat(g); g.userData.cullRadius = 24; c.statics.add(g);
      if (kind === 'station' && inf.railLot) halt(c, inf.railLot[0], inf.railLot[1], r); yield; return;
    }
    const cars = ['box', 'hopper', 'tank', 'flat', 'gondola', 'box'];
    if (kind === 'siding' || kind === 'tower') {
      const s = r() < 0.5 ? -1 : 1, off = side(s * 4.4, -H + 0.5, H - 0.5); track(c, -H + 0.5, H - 0.5, off, { r }); yield; const two = r() < 0.6; stock(c, two ? -5.4 : 0, s * 4.4, cars[(r() * 6) | 0], r); yield; if (two) { stock(c, 5.6, s * 4.4, r() < 0.25 ? 'caboose' : cars[(r() * 6) | 0], r); yield; }
      if (kind === 'tower') tower(c, c.ox + (r() - 0.5) * 12, c.oz - s * 6.6, s < 0 ? 0 : Math.PI, r); c.cover.push([c.ox - H, c.ox + H, Math.min(c.oz, c.oz + s * 6.2), Math.max(c.oz, c.oz + s * 6.2)]); for (let k = 0; k < 14; k++) c.weeds.push([c.ox + (r() - 0.5) * 34, c.oz + s * (2.3 + r() * 4.6), 0.3 + r() * 0.35]);
    } else if (kind === 'yard') {
      const s = r() < 0.5 ? -1 : 1; for (const d of [4.4, 8.8]) { track(c, -H + 0.5, H - 0.5, side(s * d, -H + 0.5, H - 0.5, 7 + d * 0.5), { r }); yield; } track(c, -H + 0.5, H - 0.5, side(-s * 4.4, -H + 0.5, H - 0.5), { r }); yield;
      const put = [['loco', 0, s * 4.4], ['box', -4.9, s * 8.8], ['caboose', 5.4, s * 8.8], ['box', -5.6, -s * 4.4, -s], [cars[(r() * 5) | 0], 5.8, -s * 4.4]]; for (const [k, a, o, dk] of put) { stock(c, a, o, k, r, dk); yield; }
      platform(c, c.ox - 2.5, c.oz - s * 7.9, -s, 12, r); yield; tower(c, c.ox + 13.5, c.oz + s * 12.6, s > 0 ? 0 : Math.PI, r); yield;
      { const f = F(c, c.ox - 12, c.oz + s * 13, s > 0 ? 0 : Math.PI, 3, 1.8); for (let k = 0; k < 12; k++) f.box(2.45, 0.17, 0.23, M.pole || M.wood, (k % 2) * 0.05, 0.1 + ((k / 4) | 0) * 0.18, -0.5 + (k % 4) * 0.27); f.colBox(-1.25, 1.25, -0.65, 0.5, -0.3, 0.6, 'wood'); for (let k = 0; k < 4; k++) f.box(5.0, 0.14, 0.07, M.rust, 0.6, 0.1, 0.95 + k * 0.16); f.done(4); c.avoid.push([c.ox - 12, c.oz + s * 13, 2.4]); }
      c.cover.push([c.ox - H, c.ox + H, c.oz - 11, c.oz + 11]); for (let k = 0; k < 40; k++) c.weeds.push([c.ox + (r() - 0.5) * 38, c.oz + (r() - 0.5) * 22, 0.25 + r() * 0.35]);
      for (const a of [-14, 14]) { const x = c.ox + a, z = c.oz + s * 11.2, y = Wd.heightAt(x, z), g = new Z.S.Group(), p = new Z.S.Mesh(C(0.1, 0.16, 9, 8), M.steel); p.position.y = 4.5; g.add(p); for (const q of [-0.5, 0.5]) { const l = new Z.S.Mesh(B(0.45, 0.35, 0.3), M.lampOff); l.position.set(q, 9, 0); g.add(l); } g.position.set(x - c.ox, y, z - c.oz); g.traverse(q => { q.castShadow = true; }); Wd.mergeGroupByMat(g); g.userData.cullRadius = 6; c.statics.add(g); c.addCol({ t: 'c', x, z, r: 0.17, y0: y - 0.3, y1: y + 9, mat: 'metal' }); c.avoid.push([x, z, 1]); }
    } else if (kind === 'wreck') {
      // cars off the rails: one on its wheels in the dirt, one on its side
      const s = r() < 0.5 ? -1 : 1, W2 = c.ox - 6; const a = stock(c, -6, s * 4.6, 'hopper', r); void a; void W2; { const g = new Z.S.Group(), L = 10.4, hue = IM().boxcar, x = c.ox + 6.5, z = c.oz + s * 5.6, y = Wd.heightAt(x, z), add = (geo, mat, lx, ly, lz) => { const m = new Z.S.Mesh(geo, mat); m.position.set(lx, ly, lz); m.castShadow = true; m.receiveShadow = true; g.add(m); }; add(B(L, 2.8, 2.84), hue, 0, 1.4, 0); for (let k = -L / 2 + 0.4; k < L / 2; k += 0.8) add(B(0.08, 0.05, 2.84), hue, k, 2.83, 0); add(B(L, 0.2, 1.0), M.iron, 0, 1.4, -s * 1.5); for (const bx of [-3.7, 3.7]) { add(B(2.0, 1.9, 0.34), M.iron, bx, 1.4, -s * 1.8); for (const wx of [-0.62, 0.62]) for (const q of [-1, 1]) add(C(0.45, 0.45, 0.11, 18), M.steel, bx + wx, 1.4 + q * 0.72, -s * 2.0); } g.position.set(x - c.ox, y - 0.15, z - c.oz); g.rotation.set(0.06, 0.12 * s, 0); Wd.mergeGroupByMat(g); g.userData.cullRadius = 7; c.statics.add(g); c.addCol(Wd.makeOBB(x, z, L, 2.84, 0.12 * s, y - 0.4, y + 2.75, 'metal')); c.avoid.push([x, z, 6]); kit.stock.push({ kind: 'box', x, z, y, L, down: true }); for (let k = 0; k < 7; k++) { const px = x + (r() - 0.5) * 12, pz = z + s * (2.4 + r() * 3.4); if (!c.free(px, pz, 0.5)) continue; const cr = Wd.makeCrate(0.6 + r() * 0.3); cr.position.y = 0.32; const gg = new Z.S.Group(); gg.add(cr); gg.rotation.y = r() * 3; c.addProp(gg, px, pz, { w: 0.7, d: 0.7, h: 0.7, mat: 'wood' }, 0, null, 'crate'); if (k < 2) c.loot.push({ x: px + 0.8, z: pz, y: null, tier: 1 }); } }
      yield;
    }
    yield;
  };
})();
