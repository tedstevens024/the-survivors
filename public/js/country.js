// Round 11c (world generator 6): the country. Open country blocks may hold a farmstead (farmhouse, barn, silo,
// chicken coop, pole barn, a gravel drive and a split-rail fence), a cabin in the woods with its woodpile and
// outhouse, an abandoned homestead going back to the weeds, or a rural gas station at a crossroads. Houses, cabins
// and the station's store are built with the town building kit (rooms, doors, stairs, furniture); barns, silos,
// coops, pole barns and the fuel canopy are built here, every one with real collision and a way in.
(() => {
  const Z = window.Z;
  const C = (Z.Country = {});
  const W = () => Z.World;

  // ---------------------------------------------------------------- the plan, from the block's own hash
  // kinds by where the block is: a crossroads, beside one road, or off the road, in woods or open fields
  C.KINDS = ['farm', 'cabin', 'homestead', 'gas'];
  C.pick = (inf, hv, forest) => {
    if (hv % 100 >= 36) return null;
    const r = Z.rng((hv ^ 0x3c6ef372) | 0), wpick = W().wpick;
    const both = inf.roadEW && inf.roadNS, one = inf.roadEW !== inf.roadNS;
    const paved = (inf.roadEW && inf.ewKind === 'paved') || (inf.roadNS && inf.nsKind === 'paved');
    let kind;
    if (both) kind = paved && r() < 0.65 ? 'gas' : 'homestead';
    else if (one) kind = wpick(r, forest ? { cabin: 2.5, homestead: 1, farm: 0.4 } : { farm: 3, homestead: 1.6, cabin: 0.4 });
    else kind = wpick(r, forest ? { cabin: 3, homestead: 1 } : { homestead: 2, farm: 0.8, cabin: 0.5 });
    const axis = inf.roadEW ? 'ew' : inf.roadNS ? 'ns' : (r() < 0.5 ? 'ew' : 'ns');
    return { kind, axis, side: r() < 0.5 ? -1 : 1, q: [r() < 0.5 ? -1 : 1, r() < 0.5 ? -1 : 1], road: !!(inf.roadEW || inf.roadNS), cross: both };
  };

  // ---------------------------------------------------------------- a local frame for a structure
  // theta is a quarter turn, so boxes in the frame stay boxes in the world; local -z is the front
  function frame(c, x, z, theta, hw, hd) {
    const Wd = W(), cth = Math.cos(theta), sth = Math.sin(theta);
    const toW = (lx, lz) => [x + lx * cth + lz * sth, z - lx * sth + lz * cth];
    let hi = -Infinity, lo = Infinity;
    for (let i = 0; i <= 4; i++) for (let k = 0; k <= 4; k++) { const [wx, wz] = toW((i / 4 - 0.5) * 2 * hw, (k / 4 - 0.5) * 2 * hd), h = Wd.heightAt(wx, wz); hi = Math.max(hi, h); lo = Math.min(lo, h); }
    const base = hi + 0.06, g = new Z.S.Group();
    g.position.set(x - c.ox, base, z - c.oz); g.rotation.y = theta;
    const add = (geo, mat, lx, ly, lz, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(lx, ly, lz); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const box = (w, h, d, mat, lx, ly, lz, uv = 0.33) => add(Wd.boxGeo(w, h, d, uv), mat, lx, ly, lz);
    const colBox = (lx0, lx1, lz0, lz1, y0, y1, mat) => {
      const [ax, az] = toW(lx0, lz0), [bx, bz] = toW(lx1, lz1);
      return c.addCol({ t: 'b', x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), y0: base + y0, y1: base + y1, mat });
    };
    const colCirc = (lx, lz, r, y0, y1, mat) => { const [wx, wz] = toW(lx, lz); return c.addCol({ t: 'c', x: wx, z: wz, r, y0: base + y0, y1: base + y1, mat }); };
    const cover = (lx0, lx1, lz0, lz1) => { const [ax, az] = toW(lx0, lz0), [bx, bz] = toW(lx1, lz1); c.cover.push([Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz)]); };
    const done = (cull) => { g.traverse(o => { if (o.isMesh) o.castShadow = true; }); Wd.mergeGroupByMat(g); g.userData.cullRadius = cull; c.statics.add(g); };
    // a footing under the whole footprint, down into the lowest ground, so nothing floats on a slope
    const footing = (w, d, mat = Wd.M.concrete) => { const dep = base - lo + 0.25; if (dep > 0.12) box(w, dep, d, mat, 0, 0.04 - dep / 2, 0, 0.3); };
    return { g, toW, base, lo, add, box, colBox, colCirc, cover, done, footing };
  }

  // a gable roof over w x d, eaves at height h, ridge rise up, along local z
  function gableRoof(f, w, d, h, up, mat, over = 0.4) {
    const half = w / 2 + over, slope = Math.hypot(half, up), ang = Math.atan2(up, half);
    for (const s of [-1, 1]) { const m = f.add(W().boxGeo(slope + 0.15, 0.08, d + over * 2, 0.5), mat, s * half / 2, h + up / 2 + 0.04, 0); m.rotation.z = -s * ang; }
  }
  function gableEnds(f, w, h, up, mat, zs) {
    const tri = Z.Geo.path(); tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, up); tri.lineTo(-w / 2, 0);
    const tg = Z.Geo.extrude(tri, { depth: 0.22, bevelEnabled: false }); tg.translate(0, 0, -0.11);
    const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.33, uv.getY(i) * 0.33);
    for (const z of zs) f.add(tg, mat, 0, h, z);
  }

  // ---------------------------------------------------------------- barn: a big door in front, a small one behind,
  // stalls down one side, hay bales and a loft over the back
  function* barn(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 9.4, d = 13, h = 4.6, up = 2.9, t = 0.22, DW = 4.2, DH = 3.9;
    const f = frame(c, x, z, theta, w / 2 + 0.4, d / 2 + 0.4);
    const mat = M.barn, hw = w / 2, hd = d / 2;
    f.footing(w + 0.2, d + 0.2);
    // side walls
    for (const s of [-1, 1]) { f.box(t, h, d, mat, s * hw, h / 2, 0); f.colBox(s * hw - t / 2, s * hw + t / 2, -hd, hd, -0.2, h, 'wood'); }
    // front wall with the big door opening, back wall with a small door
    const seg = (hw - DW / 2);
    for (const s of [-1, 1]) { f.box(seg, h, t, mat, s * (DW / 2 + seg / 2), h / 2, -hd); f.colBox(s * DW / 2, s * hw, -hd - t / 2, -hd + t / 2, -0.2, h, 'wood'); }
    f.box(DW, h - DH, t, mat, 0, DH + (h - DH) / 2, -hd);
    const bseg = hw - 0.7;
    for (const s of [-1, 1]) { f.box(bseg, h, t, mat, s * (0.7 + bseg / 2), h / 2, hd); f.colBox(s * 0.7, s * hw, hd - t / 2, hd + t / 2, -0.2, h, 'wood'); }
    f.box(1.4, h - 2.2, t, mat, 0, 2.2 + (h - 2.2) / 2, hd);
    gableEnds(f, w + t, h, up, mat, [-hd, hd]);
    gableRoof(f, w, d, h, up, M.roof);
    // the big sliding doors, one pushed open, one hanging off its track
    f.box(DW / 2 + 0.2, DH, 0.08, M.wood, -DW / 2 - DW / 4 + 0.1, DH / 2, -hd - 0.2);
    const hang = f.box(DW / 2, DH - 0.3, 0.08, M.wood, DW / 2 + 0.9, DH / 2 - 0.1, -hd - 0.25); hang.rotation.z = -0.12;
    f.colBox(DW / 2 + 0.1, DW / 2 + 1.9, -hd - 0.35, -hd - 0.15, 0, DH - 0.4, 'wood');
    // floor, stalls, bales, the loft
    const fl = new Z.S.Mesh(Z.Geo.plane(w - 0.3, d - 0.3), M.soil); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.03; f.g.add(fl);
    f.cover(-hw - 0.4, hw + 0.4, -hd - 0.6, hd + 0.4);
    for (let i = 0; i < 3; i++) {
      const sz = -hd + 3.0 + i * 2.6;
      f.box(2.6, 1.3, 0.1, M.wood, -hw + 1.4, 0.65, sz); f.colBox(-hw, -hw + 2.7, sz - 0.08, sz + 0.08, 0, 1.3, 'wood');
    }
    for (let i = 0; i < 5; i++) {
      const b = Wd.makeBale(r), lx = hw - 1.2 - (i % 2) * 1.4, lz = -1 + Math.floor(i / 2) * 2.0 + r() * 0.3;
      b.position.set(lx, 0, lz); b.rotation.y = (r() - 0.5) * 0.3; f.g.add(b); f.colCirc(lx, lz, (b.userData.col && b.userData.col.r) || 0.8, 0, 1.1, 'wood');
    }
    const loft = f.box(w - 0.5, 0.14, 4.2, M.wood, 0, 3.15, hd - 2.3);
    loft.receiveShadow = true;
    for (const s of [-1, 1]) { f.box(0.18, 3.1, 0.18, M.wood, s * (hw - 1.6), 1.55, hd - 4.4); f.colCirc(s * (hw - 1.6), hd - 4.4, 0.14, 0, 3.1, 'wood'); }
    for (let k = 0; k < 4; k++) { const rg = f.box(0.06, 0.06, 0.62, M.wood, -hw + 1.0, 0.4 + k * 0.7, hd - 4.5); rg.rotation.x = 0; } // ladder rungs up to the loft
    f.box(0.06, 3.2, 0.06, M.wood, -hw + 0.72, 1.6, hd - 4.5); f.box(0.06, 3.2, 0.06, M.wood, -hw + 1.28, 1.6, hd - 4.5);
    const [lx, lz] = f.toW(0.5, 0); c.emitters.push({ x: lx, y: f.base + h - 1.0, z: lz, color: new Z.M.Color(0xffa55a), i: 2.0, d: 14, flick: 0.15, dead: r() < 0.5 });
    f.done(12);
    const [dx, dz] = f.toW(0, -hd - 1.4); const [ix, iz] = f.toW(0, -hd + 1.4);
    const rec = { kind: 'barn', x, z, theta, base: f.base, hw, hd, doors: [{ x: dx, z: dz, inside: [ix, iz] }] };
    const [kx, kz] = f.toW(-1.2, 1.5); c.loot.push({ x: kx, z: kz, y: null, tier: 1 });
    yield;
    return rec;
  }

  // grain silo: corrugated steel drum, domed cap, a caged ladder up the side
  function silo(c, x, z, r) {
    const Wd = W(), M = Wd.M, rad = 2.1, h = 10.5 + r() * 2.5, f = frame(c, x, z, 0, rad, rad);
    f.add(Z.Geo.cylinder(rad, rad, h, 18, 1, true), M.roof, 0, h / 2, 0);
    f.add(Z.Geo.sphere(rad * 1.02, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.steel, 0, h, 0).scale.y = 0.45;
    { const dep = f.base - f.lo + 0.6; f.add(Z.Geo.cylinder(rad + 0.08, rad + 0.1, dep, 18), M.concrete, 0, 0.4 - dep / 2, 0); }
    for (const s of [-0.22, 0.22]) f.add(Z.Geo.cylinder(0.025, 0.025, h, 4), M.iron, s, h / 2, -rad - 0.18);
    for (let y = 0.6; y < h; y += 0.42) f.add(Wd.boxGeo(0.44, 0.03, 0.03, 1), M.iron, 0, y, -rad - 0.18);
    f.colCirc(0, 0, rad + 0.05, -0.2, h + 0.8, 'metal');
    c.avoid.push([x, z, rad + 1]);
    f.done(h);
    return { kind: 'silo', x, z, h };
  }

  // chicken coop with a wire run
  function coop(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, f = frame(c, x, z, theta, 2.8, 2.0);
    f.box(2.6, 1.7, 2.0, M.sidingB, -1.1, 0.85 + 0.25, 0);
    { const dep = f.base - f.lo + 0.35; for (const lx of [-2.3, 0.1]) for (const lz of [-0.9, 0.9]) f.box(0.08, dep, 0.08, M.wood, lx, 0.25 - dep / 2, lz); }
    const rf = f.box(3.0, 0.07, 2.4, M.roof, -1.1, 2.12, 0); rf.rotation.x = 0.18;
    for (const lx of [-2.3, 0.1]) for (const lz of [-0.9, 0.9]) f.box(0.08, 0.25, 0.08, M.wood, lx, 0.12, lz);
    f.box(0.5, 0.7, 0.05, M.wood, -0.4, 0.75, -1.02); // pop hole door
    f.colBox(-2.4, 0.2, -1.0, 1.0, 0, 2.0, 'wood');
    // the run: posts and chicken wire (thin rails)
    for (const [lx, lz] of [[0.3, -1.0], [2.6, -1.0], [2.6, 1.0], [0.3, 1.0]]) f.box(0.07, 1.4, 0.07, M.wood, lx, 0.7, lz);
    for (let y = 0.2; y < 1.4; y += 0.22) { f.box(2.3, 0.012, 0.012, M.iron, 1.45, y, -1.0); f.box(2.3, 0.012, 0.012, M.iron, 1.45, y, 1.0); f.box(0.012, 0.012, 2.0, M.iron, 2.6, y, 0); }
    f.colBox(0.25, 2.65, -1.05, -0.95, 0, 1.4, 'metal'); f.colBox(0.25, 2.65, 0.95, 1.05, 0, 1.4, 'metal'); f.colBox(2.55, 2.65, -1.0, 1.0, 0, 1.4, 'metal');
    c.avoid.push([x, z, 3.2]);
    f.done(3.5);
    return { kind: 'coop', x, z };
  }

  // pole barn: posts and a sloped steel roof, open on the long side; a truck and bales under it
  function* poleBarn(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 12, d = 7.5, hF = 4.4, hB = 3.7, f = frame(c, x, z, theta, w / 2, d / 2);
    for (let i = 0; i <= 3; i++) for (const s of [-1, 1]) {
      const lx = -w / 2 + i * (w / 3), lz = s * d / 2, hh = s < 0 ? hF : hB;
      const dep = f.base - f.lo + 0.3; f.box(0.2, hh + dep, 0.2, M.wood, lx, (hh - dep) / 2, lz); f.colCirc(lx, lz, 0.15, -dep, hh, 'wood');
    }
    const rf = f.box(w + 0.8, 0.07, d + 0.9, M.roof, 0, (hF + hB) / 2 + 0.1, 0); rf.rotation.x = Math.atan2(hF - hB, d);
    f.box(0.12, 3.6, d, M.barn, w / 2, 1.8, 0); f.colBox(w / 2 - 0.08, w / 2 + 0.08, -d / 2, d / 2, 0, 3.6, 'wood'); // one closed end
    f.cover(-w / 2, w / 2, -d / 2, d / 2);
    f.done(8);
    const [vx, vz] = f.toW(-1.8, 0.2);
    if (r() < 0.75) { c.addVehicle(vx, vz, theta + Math.PI / 2 + (r() - 0.5) * 0.2, r() < 0.5 ? 'wreck' : undefined); c.avoid.push([vx, vz, 3]); }
    for (let i = 0; i < 3; i++) { const [bx, bz] = f.toW(3.4 + (i % 2) * 1.3, -1.6 + i * 1.5); const b = Wd.makeBale(r); c.addProp(b, bx, bz, b.userData.col, 0, 'rest', 'bale'); }
    c.loot.push({ x: vx, z: vz, y: null, tier: 1 });
    yield;
    return { kind: 'polebarn', x, z };
  }

  // split-rail fence from a to b (world), skipping gaps [{at, half}] measured along it
  function railFence(c, x0, z0, x1, z1, gaps, r) {
    const Wd = W(), M = Wd.M, L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    const g = new Z.S.Group(), yaw = Math.atan2(-dz, dx);
    const inGap = (t) => gaps.some(q => Math.abs(t - q.at) < q.half);
    for (let t = 0; t < L - 0.1; t += 2.6) {
      const t1 = Math.min(L, t + 2.6); if (inGap(t) || inGap(t1) || inGap((t + t1) / 2)) continue;
      const x = x0 + dx * t, z = z0 + dz * t, y = Wd.heightAt(x, z);
      const post = new Z.S.Mesh(Z.Geo.cylinder(0.07, 0.08, 1.3, 6), M.wood); post.position.set(x - c.ox, y + 0.55, z - c.oz); post.rotation.z = (r() - 0.5) * 0.1; g.add(post);
      const mx = x0 + dx * (t + t1) / 2, mz = z0 + dz * (t + t1) / 2, my = Wd.heightAt(mx, mz);
      if (r() < 0.12) continue; // a fallen section
      for (const hy of [0.45, 0.95]) {
        const rail = new Z.S.Mesh(Z.Geo.cylinder(0.05, 0.05, t1 - t + 0.2, 5), M.wood);
        rail.rotation.set(0, yaw, Math.PI / 2); rail.position.set(mx - c.ox, my + hy + (r() - 0.5) * 0.06, mz - c.oz); g.add(rail);
      }
      c.addCol(Wd.makeOBB(mx, mz, t1 - t, 0.14, yaw, my - 0.2, my + 1.1, 'wood'));
    }
    if (g.children.length) { g.traverse(o => { if (o.isMesh) o.castShadow = true; }); Wd.mergeGroupByMat(g); g.userData.cullRadius = L / 2 + 2; c.statics.add(g); }
  }

  function woodpile(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, f = frame(c, x, z, theta, 1.3, 0.5);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - (row > 2 ? 1 : 0); i++) {
      const lg = f.add(Z.Geo.cylinder(0.11, 0.11, 0.9, 7), M.bark, -1.0 + i * 0.4 + (row % 2) * 0.2, 0.12 + row * 0.21, 0, Math.PI / 2, 0, 0); lg.rotation.x = Math.PI / 2;
    }
    f.colBox(-1.25, 1.25, -0.48, 0.48, 0, 0.95, 'wood');
    f.done(1.6);
  }
  function outhouse(c, x, z, theta) {
    const Wd = W(), M = Wd.M, f = frame(c, x, z, theta, 0.7, 0.7);
    for (const s of [-1, 1]) { f.box(0.06, 2.1, 1.3, M.barn, s * 0.62, 1.05, 0); f.colBox(s * 0.62 - 0.05, s * 0.62 + 0.05, -0.65, 0.65, 0, 2.1, 'wood'); }
    f.box(1.3, 2.1, 0.06, M.barn, 0, 1.05, 0.62); f.colBox(-0.65, 0.65, 0.57, 0.67, 0, 2.1, 'wood');
    const dr = f.box(0.7, 1.85, 0.05, M.wood, 0.3, 0.95, -0.85); dr.rotation.y = -1.2; // door hanging open
    f.box(0.3, 0.1, 0.06, M.burnt, 0, 1.75, -0.64); // the moon cut
    f.box(1.0, 0.5, 0.8, M.wood, 0, 0.25, 0.2);
    const rf = f.box(1.6, 0.06, 1.6, M.roof, 0, 2.2, 0); rf.rotation.x = -0.15;
    f.done(2);
  }
  function well(c, x, z) {
    const Wd = W(), M = Wd.M, f = frame(c, x, z, 0, 1, 1);
    f.add(Z.Geo.cylinder(0.85, 0.9, 0.8, 14, 1, true), M.brick, 0, 0.4, 0);
    f.add(Z.Geo.circle(0.82, 14), M.burnt, 0, 0.3, 0, -Math.PI / 2);
    for (const s of [-1, 1]) f.box(0.1, 1.8, 0.1, M.wood, s * 0.8, 0.9, 0);
    const rf = f.box(2.0, 0.06, 1.2, M.wood, 0, 1.95, 0); rf.rotation.x = 0.1;
    f.colCirc(0, 0, 0.92, 0, 0.8, 'stone');
    f.done(2);
  }

  // fuel canopy with pump islands and a tall price sign
  function canopy(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 9.5, d = 6.4, h = 4.4, f = frame(c, x, z, theta, w / 2, d / 2);
    for (const lx of [-w / 2 + 0.6, w / 2 - 0.6]) for (const lz of [-d / 2 + 0.6, d / 2 - 0.6]) { f.box(0.32, h, 0.32, M.steel, lx, h / 2, lz); f.colBox(lx - 0.17, lx + 0.17, lz - 0.17, lz + 0.17, 0, h, 'metal'); }
    f.box(w + 0.4, 0.55, d + 0.4, M.concrete, 0, h + 0.28, 0);
    f.box(w + 0.42, 0.18, d + 0.42, M.paintW, 0, h + 0.1, 0);
    if (r() < 0.3) { const sag = f.box(2.6, 0.5, 2.0, M.concrete, w / 2 - 1.1, h - 0.4, d / 2 - 0.9); sag.rotation.z = 0.35; } // a corner come down
    for (const lx of [-2.1, 2.1]) {
      f.box(0.9, 0.18, 3.6, M.concrete, lx, 0.09, 0); f.colBox(lx - 0.45, lx + 0.45, -1.8, 1.8, 0, 0.18, 'stone');
      for (const lz of [-0.9, 0.9]) {
        const tip = r() < 0.18, p = f.box(0.55, 1.55, 0.42, M.cars[(r() * 3) | 0], lx, 0.95, lz);
        if (tip) { p.rotation.x = 1.35; p.position.y = 0.45; p.position.z = lz + 0.6; } else f.colBox(lx - 0.3, lx + 0.3, lz - 0.23, lz + 0.23, 0, 1.7, 'metal');
        f.box(0.56, 0.3, 0.43, M.glass, lx, 1.4, lz);
        const hose = f.add(Z.Geo.cylinder(0.025, 0.025, 1.0, 4), M.rubber, lx + 0.32, 0.8, lz); hose.rotation.z = 0.5;
      }
    }
    f.footing(w + 4, d + 6);
    f.cover(-w / 2 - 2, w / 2 + 2, -d / 2 - 3, d / 2 + 3);
    f.done(8);
    return { kind: 'canopy', x, z };
  }
  function priceSign(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, f = frame(c, x, z, theta, 0.4, 0.4);
    f.box(0.25, 6.5, 0.25, M.steel, 0, 3.25, 0);
    f.box(2.2, 2.0, 0.3, M.paintW, 0, 6.4, 0);
    for (let k = 0; k < 3; k++) f.box(1.8, 0.32, 0.32, M.burnt, 0, 6.85 - k * 0.48, 0);
    const pan = f.box(2.0, 0.9, 0.05, M.glass, 0.6, 5.0, -0.2); pan.rotation.z = r() < 0.5 ? 0.6 : 0;
    f.colCirc(0, 0, 0.18, 0, 6.5, 'metal');
    f.done(7);
  }

  // ---------------------------------------------------------------- the block builders
  // positions are in a road frame: along the road and across it (side +1 or -1), turned into world coordinates
  C.buildGen = function* (c, inf) {
    const Wd = W(), T = Z.Town, r = c.r, plan = inf.country; if (!plan || !T || !T.building) return;
    const ox = c.ox, oz = c.oz, ew = plan.axis === 'ew', s = plan.side;
    c.cover = c.cover || []; c.weeds = c.weeds || []; c.country = { kind: plan.kind, parts: [] };
    const P = (along, across) => ew ? [ox + along, oz + across] : [ox + across, oz + along];
    // a building facing the road: theta so its front (local -z) points back across, toward the road
    const faceTheta = (sd) => ew ? (sd > 0 ? 0 : Math.PI) : (sd > 0 ? Math.PI / 2 : -Math.PI / 2);
    const nearRiver = (x, z, m) => Wd.riverInfo && Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + m;
    const kit = function* (x, z, theta, Wb, Db, floors, style, use, ruin) {
      T.setLot({ zone: 'country', front: 'country', use, ruin });
      const b = yield* T.building(c, x, z, theta, Wb, Db, floors, style, r, false);
      T.setLot(null);
      c.buildings.push(b); c.avoid.push([x, z, Math.max(Wb, Db) * 0.72]); c.country.parts.push(use);
      for (const d of b.doors || []) c.avoid.push([d.x, d.z, 2.2]); // nothing left parked across a door
      return b;
    };
    const part = (k) => c.country.parts.push(k);
    const drive = (along, a0, a1, w = 3) => { const [x0, z0] = P(along, a0), [x1, z1] = P(along, a1); c.statics.add(Wd.ribbon(x0, z0, x1, z1, w, 0.035, Wd.M.gravel, ox, oz, 0.3)); c.cover.push([Math.min(x0, x1) - w / 2, Math.max(x0, x1) + w / 2, Math.min(z0, z1) - w / 2, Math.max(z0, z1) + w / 2]); for (let k = 0; k < 6; k++) { const t = r(); c.weeds.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.3 + r() * 0.25]); } };
    const off = plan.road ? 0 : -6; // off the road, the yard sits nearer the middle of the block
    if (plan.kind === 'farm') {
      const hx = -8, hz = s * (13 + off);
      const [fx, fz] = P(hx, hz);
      if (!nearRiver(fx, fz, 9)) {
        yield* kit(fx, fz, faceTheta(s), 8.4 + r() * 0.8, 9.0 + r() * 1.0, 2, 'clapboard', 'house', r() < 0.25 ? 1 : 0);
        if (plan.road) drive(hx + 3.3, s * 3.6, s * (8.0 + off));
      }
      const [bx, bz] = P(9, s * (13.4 + off));
      if (!nearRiver(bx, bz, 10)) { const b = yield* barn(c, bx, bz, faceTheta(s), r); c.buildings.push(Object.assign(b, { use: 'barn' })); c.avoid.push([bx, bz, 8], [b.doors[0].x, b.doors[0].z, 3]); part('barn'); if (plan.road) drive(9, s * 3.6, s * (6.4 + off), 4.2); }
      const [sx, sz] = P(17.2, s * (9.2 + off));
      if (!nearRiver(sx, sz, 5)) { c.country.silos = [silo(c, sx, sz, r)]; part('silo'); }
      const [cx2, cz2] = P(-17, s * (8.6 + off));
      if (!nearRiver(cx2, cz2, 5)) { coop(c, cx2, cz2, faceTheta(s), r); part('coop'); }
      yield;
      // the pole barn across the road (or behind the yard)
      const [px, pz] = P(5, -s * (11.5 - (plan.road ? 0 : 0)));
      if (!nearRiver(px, pz, 9) && c.free(px, pz, 6.5)) { yield* poleBarn(c, px, pz, faceTheta(-s), r); c.avoid.push([px, pz, 7]); part('polebarn'); }
      if (plan.road) { const [a0x, a0z] = P(-20, s * 6.0), [a1x, a1z] = P(20, s * 6.0); railFence(c, a0x, a0z, a1x, a1z, [{ at: 20 + hx + 3.3, half: 2.2 }, { at: 29, half: 2.8 }], r); part('fence'); }
    } else if (plan.kind === 'cabin') {
      const along = (r() - 0.5) * 10, ac = s * (12.5 + off * 0.6), [x, z] = P(along, ac);
      if (!nearRiver(x, z, 8)) {
        yield* kit(x, z, faceTheta(s), 6.4 + r() * 0.8, 7.0 + r() * 0.8, 1, 'clapboard', 'cabin', r() < 0.3 ? 1 : 0);
        const [wx, wz] = P(along + 5.2, ac - s * 0.5); if (!nearRiver(wx, wz, 2)) { woodpile(c, wx, wz, faceTheta(s) + Math.PI / 2, r); part('woodpile'); }
        const [hx2, hz2] = P(along - 6.0, ac + s * 3.5); if (!nearRiver(hx2, hz2, 2)) { outhouse(c, hx2, hz2, faceTheta(s)); part('outhouse'); }
        c.avoid.push([wx, wz, 1.6], [hx2, hz2, 1.4]);
        if (plan.road) drive(along, s * 3.6, s * (ac * s - 3.9), 2.4);
      }
    } else if (plan.kind === 'homestead') {
      // at a crossroads the homestead takes one corner, clear of both roads
      const along = plan.cross ? plan.q[0] * 12.6 : (r() - 0.5) * 8, ac = s * (12.5 + off * 0.5), [x, z] = P(along, ac);
      if (!nearRiver(x, z, 8)) {
        yield* kit(x, z, faceTheta(s), 7.8 + r() * 1.0, 8.4 + r() * 1.2, 1 + (r() < 0.5 ? 1 : 0), 'clapboard', 'house', 2);
        const [wx, wz] = plan.cross ? P(along - plan.q[0] * 2.5, ac + s * 6.3) : P(along - 8.5, ac + s * 2.0);
        if (!nearRiver(wx, wz, 3) && c.free(wx, wz, 1.2)) { well(c, wx, wz); c.avoid.push([wx, wz, 1.4]); part('well'); }
        const [vx, vz] = P(along + 8.5, ac - s * 1.5); if (!plan.cross && c.free(vx, vz, 3)) { c.addVehicle(vx, vz, faceTheta(s) + 0.4 + r() * 0.6, 'wreck'); c.avoid.push([vx, vz, 3]); part('wreck'); }
        // the yard going back to the weeds, the old fence half down
        for (let k = 0; k < 40; k++) { const [gx, gz] = P(along + (r() - 0.5) * 18, ac + (r() - 0.5) * 12); c.weeds.push([gx, gz, 0.45 + r() * 0.45]); }
        if (plan.road && !plan.cross) { const [a0x, a0z] = P(along - 11, s * 6.2), [a1x, a1z] = P(along + 11, s * 6.2); railFence(c, a0x, a0z, a1x, a1z, [{ at: 11, half: 1.8 }, { at: 4 + r() * 6, half: 1.5 }], r); part('fence'); }
      }
    } else if (plan.kind === 'gas') {
      const [qx, qz] = plan.q, cx = ox + qx * 12, cz = oz + qz * 9.2;
      if (!nearRiver(cx, cz, 12)) {
        // forecourt, canopy and pumps facing the east-west road, the store behind
        c.statics.add(Wd.ribbon(ox + qx * 4.4, oz + qz * 9.6, ox + qx * 19.6, oz + qz * 9.6, 10.6, 0.03, Wd.M.asphalt, ox, oz, 0.18));
        c.cover.push([Math.min(ox + qx * 4.4, ox + qx * 19.6), Math.max(ox + qx * 4.4, ox + qx * 19.6), oz + Math.min(qz * 4.3, qz * 14.9), oz + Math.max(qz * 4.3, qz * 14.9)]);
        canopy(c, cx, cz, qz > 0 ? 0 : Math.PI, r); part('canopy');
        c.avoid.push([cx, cz, 6.5]);
        const sx = ox + qx * 12, sz = oz + qz * 16.4;
        yield* kit(sx, sz, qz > 0 ? 0 : Math.PI, 9.0, 6.6, 1, r() < 0.5 ? 'brick' : 'concrete', 'store', r() < 0.3 ? 1 : 0);
        priceSign(c, ox + qx * 5.6, oz + qz * 5.8, qz > 0 ? 0 : Math.PI, r); part('sign'); c.avoid.push([ox + qx * 5.6, oz + qz * 5.8, 1]);
        for (let k = 0; k < 2; k++) { const px = cx + (r() - 0.5) * 7, pz = cz + qz * (2.5 + r() * 1.5); if (c.free(px, pz, 2.6)) { c.addVehicle(px, pz, Math.PI / 2 + (r() - 0.5) * 0.5); c.avoid.push([px, pz, 2.8]); } }
        for (let k = 0; k < 18; k++) c.weeds.push([cx + (r() - 0.5) * 14, cz + (r() - 0.5) * 9, 0.25 + r() * 0.25]);
      }
    }
    yield;
  };
})();
