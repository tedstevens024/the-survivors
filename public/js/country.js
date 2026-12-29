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
  C.KINDS7 = ['farm', 'cabin', 'homestead', 'gas', 'lookout', 'ranger', 'bunker', 'greenhouse', 'sawmill', 'substation', 'pier'];
  C.pick = (inf, hv, forest) => {
    const g14 = W().gen >= 14 && Z.Rural, TB = W().townBlock, cx0 = inf.cx, cz0 = inf.cz, near = g14 && (TB(cx0 + 1, cz0) || TB(cx0 - 1, cz0) || TB(cx0, cz0 + 1) || TB(cx0, cz0 - 1)); // generator 14: the edge of town
    if (hv % 100 >= (near ? 56 : g14 ? 40 : 36)) return null;
    const r = Z.rng((hv ^ 0x3c6ef372) | 0), wpick = W().wpick;
    const both = inf.roadEW && inf.roadNS, one = inf.roadEW !== inf.roadNS;
    const paved = (inf.roadEW && inf.ewKind === 'paved') || (inf.roadNS && inf.nsKind === 'paved');
    let kind;
    if (both) kind = paved && r() < 0.65 ? 'gas' : 'homestead';
    else if (one) kind = wpick(r, forest ? { cabin: 2.5, homestead: 1, farm: 0.4 } : { farm: 3, homestead: 1.6, cabin: 0.4 });
    else kind = wpick(r, forest ? { cabin: 3, homestead: 1 } : { homestead: 2, farm: 0.8, cabin: 0.5 });
    if (W().gen >= 7) {
      // generator 7: a wider pool; a river block with no road gets a pier and boathouse most of the time
      const CHk = W().CH, rx = W().riverCenterX(inf.cz * CHk), river = Math.abs(inf.cx * CHk - rx) < 14;
      if (both) kind = paved && r() < 0.65 ? 'gas' : 'homestead';
      else if (river && !one && Math.hypot(inf.cx, inf.cz) > 3.5 && r() < 0.7) kind = 'pier'; // the river by the start stays open
      else if (one) kind = wpick(r, forest ? { cabin: 2.5, homestead: 1, farm: 0.4, ranger: 1.2, sawmill: 0.8 } : { farm: 3, homestead: 1.6, cabin: 0.4, substation: 0.6, sawmill: 0.3 });
      else kind = wpick(r, forest ? { cabin: 3, homestead: 1, lookout: 1.2, bunker: 0.8 } : { homestead: 2, farm: 0.8, cabin: 0.5, lookout: 0.4, greenhouse: 0.6 });
      if (kind === 'pier') return { kind, axis: 'ew', side: inf.cx * CHk >= rx ? 1 : -1, dz: (r() - 0.5) * 16, road: false, cross: false };
    }
    if (g14 && !both) {
      // generator 14: salvage yards, water works and double-wides at the edge of town, campgrounds in the woods, radio masts off the road
      const wide = Math.abs(inf.cx * W().CH - W().riverCenterX(inf.cz * W().CH)) > 38;
      const w = one ? near ? { junkyard: 2.2, waterworks: 1.7, doublewide: 1.8, farm: 1, homestead: 0.6, substation: 0.5, cabin: 0.2 } : forest ? { cabin: 2.5, campground: 1.7, homestead: 0.9, farm: 0.4, ranger: 1.1, sawmill: 0.9, doublewide: 0.4 } : { farm: 3, homestead: 1.5, doublewide: 1, cabin: 0.4, substation: 0.6, sawmill: 0.4, waterworks: 0.4, junkyard: 0.4 } : forest ? { cabin: 3, homestead: 1, lookout: 1.2, bunker: 0.8, radio: 1 } : { homestead: 1.8, farm: 0.8, cabin: 0.5, lookout: 0.4, greenhouse: 0.6, radio: 0.8 };
      if (!wide) for (const k of ['junkyard', 'waterworks', 'campground', 'radio']) delete w[k];
      kind = wpick(r, w);
    }
    if (W().gen >= 16 && !both && kind !== 'pier' && r() < (one ? 0.1 : 0.05) && Math.abs(inf.cx * W().CH - W().riverCenterX(inf.cz * W().CH)) > 38) kind = 'church'; // round 15: alone in the country, with its graveyard
    const axis = inf.roadEW ? 'ew' : inf.roadNS ? 'ns' : (r() < 0.5 ? 'ew' : 'ns');
    if (g14 && Z.Rural.KINDS.includes(kind)) {
      const s = r() < 0.5 ? -1 : 1, ac = s * (kind === 'radio' ? 3 : kind === 'doublewide' ? 13.4 : 12.8), h = kind === 'radio' ? [10, 7] : kind === 'doublewide' ? [9, 6] : [18, 7.2], ew = axis === 'ew';
      return { kind, axis, side: s, q: [1, 1], road: one, cross: false, ac, pad: ew ? [0, ac, h[0], h[1]] : [ac, 0, h[1], h[0]] };
    }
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
    // a walkable floor, and a ramp from the ground up to a sill on the front (out = -1) or back (out = 1) face
    const floorCol = (lx0, lx1, lz0, lz1, y) => { const [ax, az] = toW(lx0, lz0), [bx, bz] = toW(lx1, lz1); return c.addCol({ t: 'f', x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), y: base + y, mat: 'wood' }); };
    const ramp = (lx, width, faceZ, out, y = 0.03) => {
      const [gx, gz] = toW(lx, faceZ + out * 1.4), drop = base + y - Wd.heightAt(gx, gz);
      if (drop < 0.2) return;
      const len = Math.max(1.0, drop / 0.3);
      box(width, 0.12, len + 0.1, Wd.M.wood, lx, y - drop / 2, faceZ + out * len / 2).rotation.x = out * Math.atan2(drop, len);
      const [ax, az] = toW(lx - width / 2, faceZ), [ex, ez] = toW(lx + width / 2, faceZ + out * len);
      const axis = Math.abs(Math.cos(theta)) > 0.5 ? 'z' : 'x', [hx, hz] = toW(lx, faceZ), [kx, kz] = toW(lx, faceZ + out * len);
      const dir = (axis === 'x' ? hx - kx : hz - kz) > 0 ? 1 : -1;
      c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis, dir, ya: base + y - drop, yb: base + y });
    };
    // how far below the frame's zero the ground is at a point beside the structure: what stands out there reaches down to it
    const down = (lx, lz) => { const [wx, wz] = toW(lx, lz); return Math.max(0, base - Wd.heightAt(wx, wz) + 0.12); };
    return { g, toW, base, lo, down, add, box, colBox, colCirc, cover, done, footing, floorCol, ramp, theta };
  }

  C.frame = frame; // round 11d: shared with smalltown.js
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
    if (Wd.gen >= 7) { f.floorCol(-hw, hw, -hd, hd, 0.03); f.ramp(0, DW - 0.4, -hd, -1); f.ramp(0, 1.2, hd, 1); } // generator 7: the floor is walked on, with ramps at the doors
    for (let i = 0; i < 3; i++) {
      const sz = -hd + 3.0 + i * 2.6;
      f.box(2.6, 1.3, 0.1, M.wood, -hw + 1.4, 0.65, sz); f.colBox(-hw, -hw + 2.7, sz - 0.08, sz + 0.08, 0, 1.3, 'wood');
    }
    for (let i = 0; i < 5; i++) {
      const b = Wd.makeBale(r), lx = hw - 1.2 - (i % 2) * 1.4, lz = -1 + Math.floor(i / 2) * 2.0 + r() * 0.3;
      b.position.set(lx, 0, lz); b.rotation.y = (r() - 0.5) * 0.3; f.g.add(b); f.colCirc(lx, lz, (b.userData.col && b.userData.col.r) || 0.8, 0, 1.1, 'wood');
    }
    let G = null; if (Wd.gen >= 14 && Z.Rural) G = Z.Rural.barn(c, f, r, hw, hd); // round 11j
    const loft = f.box(w - 0.5, 0.14, 4.2, M.wood, 0, 3.15, hd - 2.3);
    loft.receiveShadow = true;
    for (const s of [-1, 1]) { f.box(0.18, 3.1, 0.18, M.wood, s * (hw - 1.6), 1.55, hd - 4.4); f.colCirc(s * (hw - 1.6), hd - 4.4, 0.14, 0, 3.1, 'wood'); }
    if (!G) for (let k = 0; k < 4; k++) { const rg = f.box(0.06, 0.06, 0.62, M.wood, -hw + 1.0, 0.4 + k * 0.7, hd - 4.5); rg.rotation.x = 0; } // ladder rungs up to the loft
    if (!G) { f.box(0.06, 3.2, 0.06, M.wood, -hw + 0.72, 1.6, hd - 4.5); f.box(0.06, 3.2, 0.06, M.wood, -hw + 1.28, 1.6, hd - 4.5); }
    const [lx, lz] = f.toW(0.5, 0); c.emitters.push({ x: lx, y: f.base + h - 1.0, z: lz, color: new Z.M.Color(0xffa55a), i: 2.0, d: 14, flick: 0.15, dead: r() < 0.5 });
    f.done(12);
    const [dx, dz] = f.toW(0, -hd - 1.4); const [ix, iz] = f.toW(0, -hd + 1.4);
    const rec = { kind: 'barn', x, z, theta, base: f.base, hw, hd, doors: [{ x: dx, z: dz, inside: [ix, iz] }] }; if (G) { rec.loft = G; (c.country.extra || (c.country.extra = [])).push(G); }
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
    f.colCirc(0, 0, rad + 0.05, -0.2, Wd.gen >= 14 ? h - 0.05 : h + 0.8, 'metal');
    if (Wd.gen >= 14 && Z.Rural) { // round 11j: climb to a railed landing at the foot of the cap
      const p = -rad - 0.18; f.box(1.7, 0.08, 1.15, M.steel, 0, h, p + 0.85); f.floorCol(-0.85, 0.85, p + 0.3, 1.2, h + 0.04).mat = 'metal'; for (const s of [-1, 1]) Z.Rural.rail(f, s * 0.85, p + 0.3, s * 0.85, p + 1.4, h + 0.04, M.steel); f.colCirc(0, 0.35, 1.45, h + 0.04, h + 0.9, 'metal');
      const l = Z.Rural.tankLadder(c, f, 0, p, 0, -1, 0.1, h, 0, p + 0.62, h + 0.04); (c.country && (c.country.extra || (c.country.extra = [])).push({ ladders: [l] })); Z.Rural.loot(c, f, 0.5, p + 1.0, h + 0.08, 2);
    }
    c.avoid.push([x, z, rad + 1]);
    f.done(h);
    return { kind: 'silo', x, z, h, r: rad };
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
        if (tip) { p.rotation.x = 1.35; p.position.y = 0.4; p.position.z = lz + 0.6; f.colBox(lx - 0.28, lx + 0.28, lz - 0.2, lz + 0.6 + 0.8, 0, 0.68, 'metal'); } else f.colBox(lx - 0.3, lx + 0.3, lz - 0.23, lz + 0.23, 0, 1.7, 'metal');
        const face = f.box(0.56, 0.3, 0.43, M.glass, lx, 1.4, lz);
        const hose = f.add(Z.Geo.cylinder(0.025, 0.025, 1.0, 4), M.rubber, lx + 0.32, 0.8, lz); hose.rotation.z = 0.5;
        if (tip) { const sn = Math.sin(1.35), cs = Math.cos(1.35); face.rotation.x = 1.35; face.position.set(lx, 0.4 + 0.45 * cs, lz + 0.6 + 0.45 * sn); hose.rotation.set(Math.PI / 2, 0, 0.5); hose.position.set(lx + 0.5, 0.21, lz + 0.5); } // its face goes down with it, and the hose lies beside it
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

  // ---------------------------------------------------------------- round 11c, step 2 (world generator 7)
  // A fire lookout: four braced legs, switchback stairs you can climb, and a glassed cab on top.
  function* lookout(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, H = 8.4, S = 2.0, f = frame(c, x, z, theta, 3.4, 3.4);
    for (const lx of [-S, S]) for (const lz of [-S, S]) { f.box(0.22, H + 0.2, 0.22, M.pole, lx, H / 2, lz); f.colCirc(lx, lz, 0.16, -0.3, H, 'wood'); }
    for (let k = 1; k < 4; k++) { const y = k * H / 4; for (const s of [-1, 1]) { f.box(2 * S, 0.1, 0.1, M.pole, 0, y, s * S); f.box(0.1, 0.1, 2 * S, M.pole, s * S, y, 0); } }
    { const dep = f.base - f.lo + 0.3; for (const lx of [-S, S]) for (const lz of [-S, S]) f.box(0.5, dep, 0.5, M.concrete, lx, -dep / 2 + 0.05, lz); }
    // stairs: four flights round the outside of the legs, each rising a quarter of the height, with landings
    const rise = H / 4, run = 2 * S + 0.6, w = 1.0;
    for (let i = 0; i < 4; i++) {
      const y0 = i * rise, y1 = (i + 1) * rise;
      // flight i runs along the side at local x = -S - 0.6 (i 0), z = S + 0.6 (1), x = S + 0.6 (2), z = -S - 0.6 (3)
      const sx = [-(S + 0.6), 0, S + 0.6, 0][i], sz = [0, S + 0.6, 0, -(S + 0.6)][i];
      const along = i % 2 === 0 ? 'z' : 'x', sign = [1, 1, -1, -1][i];
      const ln = Math.hypot(run, rise), ang = Math.atan2(rise, run);
      const st = f.box(along === 'z' ? w : ln, 0.1, along === 'z' ? ln : w, M.wood, sx, (y0 + y1) / 2, sz);
      if (along === 'z') st.rotation.x = -sign * ang; else st.rotation.z = sign * ang;
      for (let k = 0; k < 9; k++) { const t = (k + 0.5) / 9, ty = y0 + rise * t + 0.06, tp = (t - 0.5) * run * sign; f.box(along === 'z' ? w : 0.3, 0.05, along === 'z' ? 0.3 : w, M.wood, along === 'z' ? sx : tp, ty, along === 'z' ? tp : sz); }
      const [ax, az] = f.toW(along === 'z' ? sx - w / 2 : -run / 2, along === 'z' ? -run / 2 : sz - w / 2), [bx, bz] = f.toW(along === 'z' ? sx + w / 2 : run / 2, along === 'z' ? run / 2 : sz + w / 2);
      const [lx0, lz0] = f.toW(along === 'z' ? sx : -sign * run / 2, along === 'z' ? -sign * run / 2 : sz), [lx1, lz1] = f.toW(along === 'z' ? sx : sign * run / 2, along === 'z' ? sign * run / 2 : sz);
      const axis = Math.abs(lx1 - lx0) > Math.abs(lz1 - lz0) ? 'x' : 'z', dir = (axis === 'x' ? lx1 - lx0 : lz1 - lz0) > 0 ? 1 : -1;
      c.addCol({ t: 'r', x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), axis, dir, ya: f.base + y0 + 0.08, yb: f.base + y1 + 0.08, mat: 'wood' });
      // the corner landing at the top of the flight
      const cx = [-(S + 0.6), S + 0.6, S + 0.6, -(S + 0.6)][i], cz = [S + 0.6, S + 0.6, -(S + 0.6), -(S + 0.6)][i];
      if (i < 3) { f.box(w + 0.2, 0.1, w + 0.2, M.wood, cx, y1 + 0.03, cz); f.floorCol(cx - 0.6, cx + 0.6, cz - 0.6, cz + 0.6, y1 + 0.08); }
      for (let k = 0; k <= 2; k++) f.box(along === 'z' ? 0.05 : 0.05, 1.0, 0.05, M.pole, along === 'z' ? sx + Math.sign(sx || 1) * 0.55 : (k - 1) * run / 2, y0 + rise * (k / 2) + 0.55, along === 'z' ? (k - 1) * run / 2 : sz + Math.sign(sz || 1) * 0.55);
    }
    // the cab: a floor round the top, rails, windows on every side, a door from the last landing
    // the deck round the cab, open over the last flight so you come up through it
    const E = S + 1.2;
    f.box(2 * E, 0.16, E + S + 0.1, M.wood, 0, H + 0.08, (E - (S + 0.1)) / 2);
    f.box(E - (S - 0.2), 0.16, 1.1, M.wood, -(E + S - 0.2) / 2, H + 0.08, -(S + 0.65));
    f.floorCol(-E, E, -(S + 0.1), E, H + 0.16); f.floorCol(-E, -(S - 0.2), -E, -(S + 0.1), H + 0.16);
    const cw = 2 * S + 0.2, chh = 2.3;
    for (const s2 of [-1, 1]) {
      f.box(cw, 1.0, 0.1, M.siding, 0, H + 0.66, s2 * cw / 2); f.box(0.1, 1.0, cw, M.siding, s2 * cw / 2, H + 0.66, 0);
      f.box(cw, chh - 1.0, 0.03, M.glass, 0, H + 1.16 + (chh - 1.0) / 2, s2 * cw / 2); f.box(0.03, chh - 1.0, cw, M.glass, s2 * cw / 2, H + 1.16 + (chh - 1.0) / 2, 0);
      f.colBox(-cw / 2, cw / 2, s2 * cw / 2 - 0.06, s2 * cw / 2 + 0.06, H + 0.16, H + chh, 'wood');
    }
    for (const s2 of [-1, 1]) f.colBox(s2 * cw / 2 - 0.06, s2 * cw / 2 + 0.06, -cw / 2 + (s2 < 0 ? 1.0 : 0), cw / 2, H + 0.16, H + chh, 'wood'); // a door gap on the -x side
    const rf = f.add(Z.Geo.cone(cw * 0.85, 1.1, 4), M.roof, 0, H + chh + 0.7, 0); rf.rotation.y = Math.PI / 4;
    for (const s2 of [-1, 1]) { f.box(2 * S + 2.4, 1.0, 0.05, M.pole, 0, H + 0.7, s2 * (S + 1.2)); f.box(0.05, 1.0, 2 * S + 2.4, M.pole, s2 * (S + 1.2), H + 0.7, 0); }
    for (const s2 of [-1, 1]) { f.colBox(-S - 1.2, S + 1.2, s2 * (S + 1.2) - 0.04, s2 * (S + 1.2) + 0.04, H + 0.16, H + 1.2, 'wood'); f.colBox(s2 * (S + 1.2) - 0.04, s2 * (S + 1.2) + 0.04, -S - 1.2, S + 1.2, H + 0.16, H + 1.2, 'wood'); }
    // the fire finder table and a map on it
    f.box(0.8, 1.0, 0.8, M.wood, 0, H + 0.66, 0); f.colBox(-0.4, 0.4, -0.4, 0.4, H + 0.16, H + 1.16, 'wood');
    f.box(0.9, 0.02, 0.9, M.paintW, 0, H + 1.17, 0);
    const [lx, lz] = f.toW(0.6, 0.6); c.loot.push({ x: lx, z: lz, y: f.base + H + 0.2, tier: 2 });
    c.avoid.push([x, z, 5]);
    f.done(H + 3);
    yield;
    return { kind: 'lookout', x, z, theta, top: f.base + H + 0.16, foot: f.toW(-(S + 0.6), -run / 2 - 0.6), legs: [[-S, -S], [S, -S], [-S, S], [S, S]].map(([a, b]) => f.toW(a, b)) };
  }

  // a bunker dug into a mound: concrete room with a steel door frame, earth heaped over the back and sides
  function* bunker(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 6.0, d = 7.5, h = 2.5, t = 0.35, f = frame(c, x, z, theta, w / 2 + 2, d / 2 + 2);
    f.footing(w + 0.4, d + 0.4);
    const hw = w / 2, hd = d / 2;
    for (const s2 of [-1, 1]) { f.box(t, h, d, M.concrete, s2 * hw, h / 2, 0); f.colBox(s2 * hw - t / 2, s2 * hw + t / 2, -hd, hd, -0.2, h, 'stone'); }
    f.box(w, h, t, M.concrete, 0, h / 2, hd); f.colBox(-hw, hw, hd - t / 2, hd + t / 2, -0.2, h, 'stone');
    for (const s2 of [-1, 1]) { f.box(hw - 0.6, h, t, M.concrete, s2 * (0.6 + (hw - 0.6) / 2), h / 2, -hd); f.colBox(s2 * 0.6, s2 * hw, -hd - t / 2, -hd + t / 2, -0.2, h, 'stone'); }
    f.box(1.2, h - 2.05, t, M.concrete, 0, 2.05 + (h - 2.05) / 2, -hd);
    f.box(w + 0.7, 0.4, d + 0.7, M.concrete, 0, h + 0.2, 0);
    // earth over the roof and banked against the back and sides, grass on it
    const mound = f.add(Z.Geo.sphere(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.soil, 0, h - 0.3, 1.0); mound.scale.set(w * 0.75, 1.4, d * 0.72);
    for (const s2 of [-1, 1]) { const bm = f.add(Z.Geo.cylinder(1.8, 1.8, d + 1.5, 10, 1, false, 0, Math.PI), M.soil, s2 * (hw + 0.2), 0, 0.6); bm.rotation.set(Math.PI / 2, 0, s2 * Math.PI / 2); }
    const steel = f.box(1.3, 2.1, 0.08, M.steel, -0.9, 1.05, -hd - 0.35); steel.rotation.y = 0.9; // the blast door stands open
    f.box(1.4, 0.12, 0.5, M.steel, 0, 2.1, -hd - 0.05);
    f.cover(-hw - 1, hw + 1, -hd - 1, hd + 2);
    f.box(w - 0.4, 0.04, d - 0.4, M.concrete, 0, 0.03, 0); f.floorCol(-hw, hw, -hd, hd, 0.06); f.ramp(0, 1.1, -hd, -1, 0.06);
    // inside: bunks, shelves of tins, a table, a radio
    for (const lz of [-0.8, 1.6]) { f.box(1.9, 0.1, 0.8, M.steel, -hw + 1.15, 0.5, lz); f.box(1.9, 0.1, 0.8, M.steel, -hw + 1.15, 1.45, lz); f.box(1.8, 0.12, 0.7, M.fabricB, -hw + 1.15, 0.6, lz); f.colBox(-hw, -hw + 2.1, lz - 0.42, lz + 0.42, 0, 1.6, 'metal'); }
    f.box(0.5, 1.9, 2.4, M.steel, hw - 0.45, 0.95, 1.4); f.colBox(hw - 0.7, hw, 0.2, 2.6, 0, 1.9, 'metal');
    for (let k = 0; k < 4; k++) f.box(0.42, 0.04, 2.3, M.iron, hw - 0.45, 0.35 + k * 0.45, 1.4);
    f.box(1.2, 0.75, 0.8, M.wood, 1.1, 0.38, -1.8); f.colBox(0.5, 1.7, -2.2, -1.4, 0, 0.75, 'wood');
    f.box(0.4, 0.22, 0.25, M.signal, 1.2, 0.86, -1.8);
    const [ex, ez] = f.toW(0, 0.5); c.emitters.push({ x: ex, y: f.base + h - 0.3, z: ez, color: new Z.M.Color(0xfff0d0), i: 1.4, d: 7, flick: 0.3, dead: r() < 0.5 });
    const [kx, kz] = f.toW(1.0, 2.6); c.loot.push({ x: kx, z: kz, y: null, tier: 2 });
    c.avoid.push([x, z, Math.max(w, d) * 0.8]);
    f.done(8);
    const [dx, dz] = f.toW(0, -hd - 1.3), [ix, iz] = f.toW(0, -hd + 1.3);
    yield;
    return { kind: 'bunker', x, z, theta, base: f.base, hw, hd, doors: [{ x: dx, z: dz, inside: [ix, iz] }] };
  }

  // a glasshouse with raised beds, half its panes gone
  function greenhouse(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 4.4, d = 8, h = 2.2, up = 1.1, f = frame(c, x, z, theta, w / 2, d / 2), hw = w / 2, hd = d / 2;
    f.footing(w + 0.2, d + 0.2, M.brick);
    for (let k = 0; k <= 4; k++) { const lz = -hd + k * d / 4; for (const s2 of [-1, 1]) f.box(0.06, h, 0.06, M.steel, s2 * hw, h / 2, lz); }
    for (const s2 of [-1, 1]) {
      for (let k = 0; k < 4; k++) if (r() < 0.6) f.box(0.02, h - 0.1, d / 4 - 0.1, M.glass, s2 * hw, h / 2, -hd + (k + 0.5) * d / 4);
      f.colBox(s2 * hw - 0.05, s2 * hw + 0.05, -hd, hd, 0, h, 'metal');
      const rf = f.box(Math.hypot(hw, up) + 0.1, 0.02, d, M.glass, s2 * hw / 2, h + up / 2, 0); rf.rotation.z = -s2 * Math.atan2(up, hw);
    }
    f.box(w, h, 0.02, M.glass, 0, h / 2, hd); f.colBox(-hw, hw, hd - 0.05, hd + 0.05, 0, h, 'metal');
    for (const s2 of [-1, 1]) { f.box(hw - 0.55, h, 0.02, M.glass, s2 * (0.55 + (hw - 0.55) / 2), h / 2, -hd); f.colBox(s2 * 0.55, s2 * hw, -hd - 0.05, -hd + 0.05, 0, h, 'metal'); }
    if (Wd.gen >= 14 && Z.Rural) Z.Rural.nursery(c, f, r, hw, hd, h); // round 11j: tables of seedlings under the pipes
    else for (const s2 of [-1, 1]) {
      f.box(1.1, 0.5, d - 1.6, M.wood, s2 * (hw - 0.75), 0.25, 0.4); f.colBox(s2 * (hw - 0.2), s2 * (hw - 1.3), -hd + 1.2, hd - 0.4, 0, 0.5, 'wood');
      f.box(1.0, 0.06, d - 1.7, M.soil, s2 * (hw - 0.75), 0.5, 0.4);
      for (let k = 0; k < 5; k++) { const sh = Wd.makeShrub(r, 0.35 + r() * 0.25); sh.position.set(s2 * (hw - 0.75), 0.52, -hd + 1.8 + k * 1.2); f.g.add(sh); }
    }
    f.cover(-hw, hw, -hd, hd);
    c.avoid.push([x, z, 4.6]);
    f.done(5);
    return { kind: 'greenhouse', x, z };
  }

  // a smokehouse: a small brick hut with a chimney and hooks inside
  function smokehouse(c, x, z, theta) {
    const Wd = W(), M = Wd.M, w = 2.6, d = 2.6, h = 2.4, f = frame(c, x, z, theta, w / 2, d / 2), hw = w / 2, hd = d / 2;
    f.footing(w, d);
    for (const s2 of [-1, 1]) { f.box(0.25, h, d, M.brick, s2 * hw, h / 2, 0); f.colBox(s2 * hw - 0.13, s2 * hw + 0.13, -hd, hd, 0, h, 'stone'); }
    f.box(w, h, 0.25, M.brick, 0, h / 2, hd); f.colBox(-hw, hw, hd - 0.13, hd + 0.13, 0, h, 'stone');
    for (const s2 of [-1, 1]) { f.box(hw - 0.5, h, 0.25, M.brick, s2 * (0.5 + (hw - 0.5) / 2), h / 2, -hd); f.colBox(s2 * 0.5, s2 * hw, -hd - 0.13, -hd + 0.13, 0, h, 'stone'); }
    f.box(1.0, h - 1.9, 0.25, M.brick, 0, 1.9 + (h - 1.9) / 2, -hd);
    const rf = f.box(w + 0.5, 0.08, d + 0.5, M.roof, 0, h + 0.2, 0); rf.rotation.x = 0.2;
    f.box(0.5, 1.4, 0.5, M.brick, hw - 0.5, h + 0.6, hd - 0.5);
    for (let k = 0; k < 4; k++) f.box(0.02, 0.4, 0.02, M.iron, -0.6 + k * 0.4, h - 0.3, 0.3);
    f.box(0.9, 0.06, 0.9, M.burnt, 0, 0.04, 0.2);
    f.done(3);
    c.avoid.push([x, z, 2]);
    return { kind: 'smokehouse', x, z };
  }

  // a sawmill: an open shed over a saw bench, a log deck, and stacked lumber
  function* sawmill(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 10, d = 6.5, hF = 4.6, hB = 4.0, f = frame(c, x, z, theta, w / 2 + 3, d / 2 + 2);
    for (let i = 0; i <= 3; i++) for (const s2 of [-1, 1]) { const lx = -w / 2 + i * w / 3, lz = s2 * d / 2, hh = s2 < 0 ? hF : hB, dep = f.base - f.lo + 0.3; f.box(0.22, hh + dep, 0.22, M.pole, lx, (hh - dep) / 2, lz); f.colCirc(lx, lz, 0.16, -dep, hh, 'wood'); }
    const rf = f.box(w + 0.8, 0.07, d + 0.9, M.roof, 0, (hF + hB) / 2 + 0.1, 0); rf.rotation.x = Math.atan2(hF - hB, d);
    // the saw bench: a long carriage, the blade, a log on it half cut
    f.box(7.5, 0.8, 1.0, M.wood, 0, 0.4, 0); f.colBox(-3.75, 3.75, -0.5, 0.5, 0, 0.85, 'wood');
    f.add(Z.Geo.cylinder(0.7, 0.7, 0.03, 24), M.steel, 0.6, 1.0, -0.3, Math.PI / 2, 0, 0);
    f.box(0.5, 1.2, 0.5, M.rust, 0.6, 0.6, -0.9); f.colBox(0.35, 0.85, -1.15, -0.65, 0, 1.2, 'metal');
    f.add(Z.Geo.cylinder(0.32, 0.36, 4.5, 10), M.bark, -1.8, 1.15, 0, 0, 0, Math.PI / 2);
    // log deck beside the shed, lumber stacks under it
    for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) {
      const rr = 0.3 + r() * 0.06; f.add(Z.Geo.cylinder(rr, rr, 5.5, 10), M.bark, w / 2 + 1.8, 0.32 + row * 0.56, -1.6 + i * 0.66 + row * 0.33, Math.PI / 2, 0, 0).rotation.set(Math.PI / 2, 0, 0);
    }
    f.colBox(w / 2 + 1.4, w / 2 + 2.2, -1.9, 1.9, 0, 1.6, 'wood');
    for (const lz of [-2.2, 2.0]) for (let k = 0; k < 6; k++) { const bd = f.box(3.6, 0.05, 0.16, M.wood, -2.5, 0.08 + k * 0.07, lz + (k % 2) * 0.18); bd.receiveShadow = true; }
    for (const lz of [-2.2, 2.0]) f.colBox(-4.3, -0.7, lz - 0.2, lz + 0.4, 0, 0.5, 'wood');
    if (Wd.gen >= 14 && Z.Rural) { Z.Rural.conveyor(f, w, d, r); c.avoid.push([...f.toW(-8.2, 0.9), 2.4]); }
    f.cover(-w / 2, w / 2 + 3, -d / 2, d / 2);
    f.done(9);
    const [lx, lz] = f.toW(3.5, 1.8); c.loot.push({ x: lx, z: lz, y: null, tier: 1 });
    c.avoid.push([x, z, 7.5]);
    yield;
    return { kind: 'sawmill', x, z };
  }

  // an electrical substation: a chain-link compound with a gate, transformers, a steel gantry, warning signs
  function* substation(c, x, z, theta, r) {
    const Wd = W(), M = Wd.M, w = 12, d = 9, fh = 2.4, f = frame(c, x, z, theta, w / 2, d / 2), hw = w / 2, hd = d / 2;
    const gravel = f.box(w, 0.05, d, M.gravel, 0, 0.0, 0); gravel.receiveShadow = true;
    f.cover(-hw, hw, -hd, hd);
    // fence: posts every 2 m, mesh panels, barbed wire on top; a 3 m gate gap in front
    const panel = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      const p = f.box(alongX ? L : 0.02, fh, alongX ? 0.02 : L, M.iron, mx, fh / 2, mz); p.material = M.iron;
      for (let k = 0; k < 3; k++) f.box(alongX ? L : 0.02, 0.02, alongX ? 0.02 : L, M.steel, mx, fh + 0.12 + k * 0.12, mz);
      f.colBox(Math.min(x0, x1) - 0.05, Math.max(x0, x1) + 0.05, Math.min(z0, z1) - 0.05, Math.max(z0, z1) + 0.05, 0, fh + 0.4, 'metal');
    };
    panel(-hw, hd, hw, hd); panel(-hw, -hd, -hw, hd); panel(hw, -hd, hw, hd); panel(-hw, -hd, -1.5, -hd); panel(1.5, -hd, hw, -hd);
    for (let lx = -hw; lx <= hw + 0.01; lx += 2) for (const lz of [-hd, hd]) f.box(0.07, fh + 0.4, 0.07, M.steel, lx, (fh + 0.4) / 2, lz);
    const gate = f.box(1.5, fh, 0.03, M.iron, 2.2, fh / 2, -hd - 0.6); gate.rotation.y = -0.6; // swung open
    // transformers with cooling fins and bushings
    for (const lx of [-3.2, 0.6]) {
      f.box(2.0, 2.0, 1.6, M.dumpster, lx, 1.0 + 0.15, 1.5); f.colBox(lx - 1.1, lx + 1.1, 0.6, 2.4, 0, 2.2, 'metal');
      for (let k = 0; k < 5; k++) f.box(0.04, 1.4, 0.5, M.steel, lx - 1.05, 1.1, 1.0 + k * 0.25);
      for (let k = 0; k < 3; k++) f.add(Z.Geo.cylinder(0.08, 0.12, 0.7, 8), M.paintW, lx - 0.6 + k * 0.6, 2.55, 1.5);
      f.box(2.2, 0.3, 1.8, M.concrete, lx, 0.15, 1.5);
    }
    // the gantry the lines come in on
    for (const lx of [-4.8, 4.8]) { f.box(0.25, 7, 0.25, M.steel, lx, 3.5, -1.2); f.colCirc(lx, -1.2, 0.18, 0, 7, 'metal'); }
    f.box(9.9, 0.3, 0.3, M.steel, 0, 6.8, -1.2);
    for (const lx of [-3, 0, 3]) f.add(Z.Geo.cylinder(0.07, 0.1, 0.8, 8), M.paintW, lx, 6.3, -1.2);
    f.box(0.6, 0.45, 0.02, M.paint, -2.5, 1.5, -hd - 0.03); // a warning sign on the fence
    f.box(1.6, 1.6, 1.0, M.concrete, 4.3, 0.8, 2.8); f.colBox(3.5, 5.1, 2.3, 3.3, 0, 1.6, 'stone');
    f.done(8);
    c.avoid.push([x, z, 8]);
    const [dx, dz] = f.toW(0, -hd - 1.2), [ix, iz] = f.toW(0, -hd + 1.2);
    yield;
    return { kind: 'substation', x, z, theta, base: f.base, doors: [{ x: dx, z: dz, inside: [ix, iz] }] };
  }

  // a ranger station's flagpole and notice board
  function flagpole(c, x, z) {
    const Wd = W(), M = Wd.M, f = frame(c, x, z, 0, 0.3, 0.3);
    f.box(0.1, 7.5, 0.1, M.steel, 0, 3.75, 0); f.colCirc(0, 0, 0.1, 0, 7.5, 'metal');
    const fl = f.box(1.4, 0.8, 0.01, M.fabricB, 0.72, 6.9, 0); fl.rotation.y = 0.3;
    f.done(8);
  }
  function noticeBoard(c, x, z, theta) {
    const Wd = W(), M = Wd.M, f = frame(c, x, z, theta, 1, 0.3);
    for (const s2 of [-0.9, 0.9]) f.box(0.12, 2.0, 0.12, M.wood, s2, 1.0, 0);
    f.box(2.0, 1.1, 0.08, M.wood, 0, 1.4, 0); f.box(1.8, 0.9, 0.02, M.paintW, 0, 1.4, -0.05);
    const rf = f.box(2.4, 0.06, 0.6, M.roof, 0, 2.05, 0); rf.rotation.x = 0.25;
    f.colBox(-1.0, 1.0, -0.1, 0.1, 0, 2.0, 'wood');
    f.done(2.5);
  }

  // a pier out from the bank and a boathouse at its foot, half over the water, with a rowboat
  function* waterside(c, r, plan) {
    const Wd = W(), M = Wd.M, oz = c.oz + plan.dz, rv = Wd.riverInfo(Wd.riverCenterX(oz), oz), rx = rv.cx, s = plan.side;
    const bankX = rx + s * (rv.hw + 1.6), deckY = rv.waterY + 0.55, len = rv.hw * 0.75 + 2.5, x0 = bankX + s * 1.0, x1 = bankX - s * (len - 1.0);
    const g = new Z.S.Group();
    const add = (geo, mat, x, y, z, rx2 = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x - c.ox, y, z - c.oz); m.rotation.set(rx2, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const xm = (x0 + x1) / 2, L = Math.abs(x1 - x0);
    add(Wd.boxGeo(L, 0.12, 1.8, 0.4), M.wood, xm, deckY, oz);
    for (let k = 0; k <= Math.floor(L / 2); k++) for (const dz of [-0.85, 0.85]) { const px = Math.min(x0, x1) + k * 2, gy = Math.min(rv.waterY - 1.2, Wd.heightAt(px, oz + dz)); add(Z.Geo.cylinder(0.1, 0.12, deckY - gy + 0.2, 6), M.pole, px, (deckY + gy) / 2, oz + dz); }
    c.addCol({ t: 'f', x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: oz - 0.9, z1: oz + 0.9, y: deckY + 0.06, mat: 'wood' });
    // a ramp from the bank up to the deck
    const gB = Wd.heightAt(x0 + s * 2.0, oz);
    if (deckY > gB + 0.1) { const rlen = 2.0; add(Wd.boxGeo(rlen + 0.1, 0.1, 1.6, 0.4), M.wood, x0 + s * rlen / 2, (deckY + gB) / 2, oz, 0, 0, s * Math.atan2(deckY - gB, rlen)); c.addCol({ t: 'r', x0: Math.min(x0, x0 + s * rlen), x1: Math.max(x0, x0 + s * rlen), z0: oz - 0.8, z1: oz + 0.8, axis: 'x', dir: s > 0 ? -1 : 1, ya: gB, yb: deckY + 0.06, mat: 'wood' }); }
    // the boathouse beside the pier: three walls, the water side open, a boat inside
    const bz = oz + 3.2, bw = 4.4, bd = 6.5, bx = bankX - s * 1.4, by = deckY - 0.05, wh = 2.6;
    for (const dz of [-bw / 2, bw / 2]) { add(Wd.boxGeo(bd, wh, 0.15, 0.33), M.barn, bx, by + wh / 2, bz + dz); c.addCol({ t: 'b', x0: bx - bd / 2, x1: bx + bd / 2, z0: bz + dz - 0.08, z1: bz + dz + 0.08, y0: by - 1, y1: by + wh, mat: 'wood' }); }
    add(Wd.boxGeo(0.15, wh, bw, 0.33), M.barn, bx + s * bd / 2, by + wh / 2, bz);
    c.addCol({ t: 'b', x0: bx + s * bd / 2 - 0.08, x1: bx + s * bd / 2 + 0.08, z0: bz - bw / 2, z1: bz + bw / 2, y0: by - 1, y1: by + wh, mat: 'wood' });
    for (const dz of [-1, 1]) { add(Wd.boxGeo(bd + 0.6, 0.07, bw / 2 + 0.5, 0.5), M.roof, bx, by + wh + 0.55, bz + dz * (bw / 4 + 0.1), dz * 0.42, 0, 0); }
    // a walkway along one side inside, and a rowboat on the water
    add(Wd.boxGeo(bd, 0.1, 1.0, 0.4), M.wood, bx, deckY, bz - bw / 2 + 0.6);
    c.addCol({ t: 'f', x0: bx - bd / 2, x1: bx + bd / 2, z0: bz - bw / 2 + 0.1, z1: bz - bw / 2 + 1.1, y: deckY + 0.06, mat: 'wood' });
    const boat = new Z.S.Group();
    const hull = new Z.S.Mesh(Z.Geo.sphere(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.sidingB); hull.scale.set(1.9, 0.45, 0.7); boat.add(hull);
    for (const k of [-0.5, 0.4]) { const seat = new Z.S.Mesh(Wd.boxGeo(0.2, 0.04, 1.2, 1), M.wood); seat.position.set(k, -0.1, 0); boat.add(seat); }
    const oar = new Z.S.Mesh(Z.Geo.cylinder(0.025, 0.025, 2.2, 5), M.wood); oar.position.set(0.2, 0.05, 0.3); oar.rotation.set(0, 0.3, Math.PI / 2); boat.add(oar);
    boat.position.set(bx - s * 0.6 - c.ox, rv.waterY + 0.12, bz + 0.6 - c.oz); boat.rotation.z = r() < 0.3 ? 0.25 : 0; boat.traverse(o => { if (o.isMesh) o.castShadow = true; }); c.statics.add(boat);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; }); Wd.mergeGroupByMat(g); g.userData.cullRadius = 14; c.statics.add(g);
    c.cover.push([Math.min(bx - bd / 2, x0, x1) - 1, Math.max(bx + bd / 2, x0, x1) + 1, oz - 1, bz + bw / 2 + 1]);
    c.avoid.push([xm, oz, L / 2 + 1], [bx, bz, 4.5]);
    c.loot.push({ x: bx + s * 1.5, z: bz - bw / 2 + 0.6, y: deckY + 0.1, tier: 1 });
    yield;
    return { kind: 'pier', x: xm, z: oz, deckY, x0, x1, boathouse: { x: bx, z: bz } };
  }

  C.railFence = railFence; C.canopy = canopy; C.priceSign = priceSign; // round 11e: gas stations in the medium city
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
    const kit = function* (x, z, theta, Wb, Db, floors, style, use, ruin, more) {
      T.setLot({ zone: 'country', front: 'country', use, ruin, ...(Wd.gen >= 14 && Z.Rural ? more : null) });
      const b = yield* T.building(c, x, z, theta, Wb, Db, floors, style, r, false);
      T.setLot(null);
      c.buildings.push(b); c.avoid.push([x, z, Math.max(Wb, Db) * 0.72]); c.country.parts.push(use);
      for (const d of b.doors || []) c.avoid.push([d.x, d.z, 2.2]); // nothing left parked across a door
      return b;
    };
    const part = (k) => c.country.parts.push(k), M14 = () => (r() < 0.5 ? Wd.M.siding : Wd.M.barn);
    const drive = (along, a0, a1, w = 3) => { const [x0, z0] = P(along, a0), [x1, z1] = P(along, a1); c.statics.add(Wd.ribbon(x0, z0, x1, z1, w, 0.035, Wd.M.gravel, ox, oz, 0.3)); c.cover.push([Math.min(x0, x1) - w / 2, Math.max(x0, x1) + w / 2, Math.min(z0, z1) - w / 2, Math.max(z0, z1) + w / 2]); for (let k = 0; k < 6; k++) { const t = r(); c.weeds.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.3 + r() * 0.25]); } };
    if (plan.poi) { yield* Z.Landmarks.build(c, inf, { P, kit, faceTheta, part }); yield; return; } // polish 6
    const off = plan.road ? 0 : -6; // off the road, the yard sits nearer the middle of the block
    if (Wd.gen >= 14 && plan.pad) { // round 11j: the places in rural.js, laid out in the yard's own coordinates
      const U = Z.Rural, [yx, yz] = P(0, plan.ac), Y = U.yard(c, yx, yz, faceTheta(s)); let o;
      if (plan.kind === 'doublewide') {
        o = yield* U.doublewide(c, Y, 0, 0.6, r); if (plan.road) drive((ew ? 1 : 1) * 8.2, s * 3.6, s * 13, 3.2); { const [vx, vz] = P(8.2, s * 11.5); if (r() < 0.75) { c.addVehicle(vx, vz, faceTheta(s) + Math.PI / 2, r() < 0.5 ? 'broken' : undefined); c.avoid.push([vx, vz, 3]); } } { const [wx, wz] = P(-9.5, s * 16.5); if (r() < 0.7) { woodpile(c, wx, wz, faceTheta(s), r); c.avoid.push([wx, wz, 1.6]); } }
        for (let k = 0; k < 16; k++) { const [gx, gz] = P((r() - 0.5) * 22, s * (6 + r() * 13)); c.weeds.push([gx, gz, 0.25 + r() * 0.35]); }
      } else o = yield* U[plan.kind](c, Y, r);
      c.country.place = o; part(plan.kind);
    } else if (plan.kind === 'farm') {
      const hx = -8, hz = s * (13 + off);
      const [fx, fz] = P(hx, hz);
      if (!nearRiver(fx, fz, 9)) {
        yield* kit(fx, fz, faceTheta(s), 8.4 + r() * 0.8, Wd.gen >= 14 ? 8.8 + r() * 0.5 : 9.0 + r() * 1.0, 2, 'clapboard', 'house', r() < 0.25 ? 1 : 0, { wrap: (ew ? s > 0 : s < 0) ? -1 : 1, mud: true });
        if (plan.road) drive(hx + 3.3, s * 3.6, s * (8.0 + off));
      }
      const [bx, bz] = P(9, s * (13.4 + off));
      if (!nearRiver(bx, bz, 10)) { const b = yield* barn(c, bx, bz, faceTheta(s), r); c.buildings.push(Object.assign(b, { use: 'barn' })); c.avoid.push([bx, bz, 8], [b.doors[0].x, b.doors[0].z, 3]); part('barn'); if (Wd.gen >= 14 && Z.Rural && !nearRiver(fx, fz, 9)) { const [gx, gz] = P(0.35, s * (16.4 + off)); c.country.garage = Z.Rural.garage(c, gx, gz, faceTheta(s), 5.4, 5.8, r, M14(c)); part('garage'); if (plan.road) drive(0.35, s * 3.6, s * 13.4, 3); } if (plan.road) drive(9, s * 3.6, s * (6.4 + off), 4.2); }
      const [sx, sz] = P(17.2, s * (9.2 + off));
      if (!nearRiver(sx, sz, 5)) { c.country.silos = [silo(c, sx, sz, r)]; part('silo'); }
      const [cx2, cz2] = P(-17, s * (8.6 + off));
      if (!nearRiver(cx2, cz2, 5)) { coop(c, cx2, cz2, faceTheta(s), r); part('coop'); }
      if (Wd.gen >= 7) { const [gx, gz] = P(-17, s * (15 + off)); if (!nearRiver(gx, gz, 6) && r() < 0.6) { greenhouse(c, gx, gz, faceTheta(s), r); part('greenhouse'); } }
      yield;
      // the pole barn across the road (or behind the yard)
      const [px, pz] = P(5, -s * (11.5 - (plan.road ? 0 : 0)));
      if (!nearRiver(px, pz, 9) && c.free(px, pz, 6.5)) { yield* poleBarn(c, px, pz, faceTheta(-s), r); c.avoid.push([px, pz, 7]); part('polebarn'); }
      if (plan.road) { const [a0x, a0z] = P(-20, s * 6.0), [a1x, a1z] = P(20, s * 6.0); railFence(c, a0x, a0z, a1x, a1z, [{ at: 20 + hx + 3.3, half: 2.2 }, { at: 29, half: 2.8 }], r); part('fence'); }
    } else if (plan.kind === 'cabin') {
      const along = (r() - 0.5) * 10, ac = s * (12.5 + off * 0.6), [x, z] = P(along, ac), A = Wd.gen >= 14 && r() < 0.5; // generator 14: half of them are A-frames
      if (!nearRiver(x, z, 8)) {
        if (A) { c.country.place = yield* Z.Rural.aframe(c, x, z, faceTheta(s), r); part('aframe'); } else
        yield* kit(x, z, faceTheta(s), 6.4 + r() * 0.8, 7.0 + r() * 0.8, 1, 'clapboard', 'cabin', r() < 0.3 ? 1 : 0);
        const [wx, wz] = P(along + 5.2, ac - s * 0.5); if (!nearRiver(wx, wz, 2)) { woodpile(c, wx, wz, faceTheta(s) + Math.PI / 2, r); part('woodpile'); }
        const [hx2, hz2] = P(along - 6.0, ac + s * 3.5); if (!nearRiver(hx2, hz2, 2)) { outhouse(c, hx2, hz2, faceTheta(s)); part('outhouse'); }
        c.avoid.push([wx, wz, 1.6], [hx2, hz2, 1.4]);
        if (Wd.gen >= 7 && r() < 0.35) { const [kx, kz] = P(along + 5.5, ac + s * 3.6); if (!nearRiver(kx, kz, 3)) { smokehouse(c, kx, kz, faceTheta(s)); part('smokehouse'); } }
        if (plan.road) drive(along, s * 3.6, s * (ac * s - 3.9), 2.4);
      }
    } else if (plan.kind === 'homestead') {
      // at a crossroads the homestead takes one corner, clear of both roads
      const along = plan.cross ? plan.q[0] * 12.6 : (r() - 0.5) * 8, ac = s * (12.5 + off * 0.5), [x, z] = P(along, ac);
      if (!nearRiver(x, z, 8)) {
        const hb = yield* kit(x, z, faceTheta(s), 7.8 + r() * 1.0, 8.4 + r() * 1.2, 1 + (r() < 0.5 ? 1 : 0), 'clapboard', 'house', 2, { fallen: true });
        const [wx, wz] = plan.cross ? P(along - plan.q[0] * 2.5, ac + s * 6.3) : P(along - 8.5, ac + s * 2.0);
        if (!nearRiver(wx, wz, 3) && c.free(wx, wz, 1.2)) { well(c, wx, wz); c.avoid.push([wx, wz, 1.4]); part('well'); }
        const T14 = Wd.gen >= 14 && Z.Rural, [vx, vz] = P(along + (T14 ? 9.4 : 8.5), ac - s * (T14 ? 3.0 : 1.5)); if (!plan.cross && c.free(vx, vz, T14 ? 1.7 : 3)) { if (Wd.gen >= 14 && Z.Rural) { Z.Rural.tractor(c, vx, vz, faceTheta(s) + 0.4 + r() * 0.6, r); part('tractor'); } else c.addVehicle(vx, vz, faceTheta(s) + 0.4 + r() * 0.6, 'wreck'); c.avoid.push([vx, vz, 3]); part('wreck'); }
        if (Wd.gen >= 7 && !plan.cross) { const [kx, kz] = P(along + hb.hw + 2.1, ac + s * (hb.hd - 1.3)); if (!nearRiver(kx, kz, 3)) { smokehouse(c, kx, kz, faceTheta(s)); part('smokehouse'); } }
        // the yard going back to the weeds, the old fence half down
        for (let k = 0; k < 40; k++) { const [gx, gz] = P(along + (r() - 0.5) * 18, ac + (r() - 0.5) * 12); c.weeds.push([gx, gz, 0.45 + r() * 0.45]); }
        if (plan.road && !plan.cross) { const [a0x, a0z] = P(along - 11, s * 6.2), [a1x, a1z] = P(along + 11, s * 6.2); railFence(c, a0x, a0z, a1x, a1z, [{ at: 11, half: 1.8 }, { at: 4 + r() * 6, half: 1.5 }], r); part('fence'); }
      }
    } else if (plan.kind === 'church') {
      const [x, z] = P(-3.5, s * 12.9), ch = yield* Z.Halls.church(c, x, z, faceTheta(s), r); c.country.place = ch; part('church'); if (plan.road) drive(-3.5, s * 3.6, s * 6.0, 2.2);
      const [gx, gz] = P(9.8, s * 13.6); c.country.graves = Z.Halls.graves(c, gx, gz, faceTheta(s), r, 4, 6); part('graveyard');
      const [a0x, a0z] = P(3.6, s * 8.6), [a1x, a1z] = P(16.4, s * 8.6), [b1x, b1z] = P(16.4, s * 18.6); railFence(c, a0x, a0z, a1x, a1z, [{ at: 2.5, half: 1.4 }], r); railFence(c, a1x, a1z, b1x, b1z, [], r);
    } else if (plan.kind === 'lookout') {
      const [x, z] = P((r() - 0.5) * 10, (r() - 0.5) * 10);
      if (!nearRiver(x, z, 8)) { c.country.tower = yield* lookout(c, x, z, faceTheta(s), r); part('lookout'); }
    } else if (plan.kind === 'bunker') {
      const [x, z] = P((r() - 0.5) * 10, s * (6 + r() * 4));
      if (!nearRiver(x, z, 8)) { const b = Wd.gen >= 12 && Z.Under ? yield* Z.Under.bunker(c, x, z, faceTheta(s), r) : yield* bunker(c, x, z, faceTheta(s), r); c.buildings.push(Object.assign(b, { use: 'bunker' })); c.avoid.push([b.doors[0].x, b.doors[0].z, 2.4]); part('bunker'); }
    } else if (plan.kind === 'greenhouse') {
      const [x, z] = P((r() - 0.5) * 10, s * (8 + r() * 4));
      if (!nearRiver(x, z, 6)) { greenhouse(c, x, z, faceTheta(s), r); part('greenhouse'); const [kx, kz] = P(0, s * 2); if (!nearRiver(kx, kz, 3) && c.free(kx, kz, 1.6)) { smokehouse(c, kx, kz, faceTheta(s)); part('smokehouse'); } }
    } else if (plan.kind === 'ranger') {
      const along = (r() - 0.5) * 6, ac = s * 13, [x, z] = P(along, ac);
      if (!nearRiver(x, z, 9)) {
        yield* kit(x, z, faceTheta(s), 9.0 + r() * 0.8, 7.6 + r() * 0.8, 1, 'clapboard', 'ranger', r() < 0.3 ? 1 : 0);
        const [fx, fz] = P(along + 6.2, s * 7.4); flagpole(c, fx, fz); c.avoid.push([fx, fz, 0.8]); part('flagpole');
        const [nx, nz] = P(along - 5.5, s * 7.2); noticeBoard(c, nx, nz, faceTheta(s)); c.avoid.push([nx, nz, 1.3]); part('notice');
        drive(along + 2.0, s * 3.6, s * 8.6, 3);
        const [vx, vz] = P(along + 8.5, s * 11); if (c.free(vx, vz, 3)) { c.addVehicle(vx, vz, faceTheta(s) + Math.PI / 2, 'broken'); c.avoid.push([vx, vz, 3]); }
      }
    } else if (plan.kind === 'sawmill') {
      const [x, z] = P((r() - 0.5) * 6 - 2, s * 13);
      if (!nearRiver(x, z, 10)) { yield* sawmill(c, x, z, faceTheta(s), r); part('sawmill'); if (plan.road) drive(0, s * 3.6, s * 9.5, 4); }
    } else if (plan.kind === 'substation') {
      const [x, z] = P((r() - 0.5) * 8, s * 11.5);
      if (!nearRiver(x, z, 9)) { const b = yield* substation(c, x, z, faceTheta(s), r); c.country.compound = b; part('substation'); drive(ew ? x - ox : z - oz, s * 3.6, s * 7, 3); }
    } else if (plan.kind === 'pier') {
      c.country.pier = yield* waterside(c, r, plan); part('pier'); part('boathouse');
    } else if (plan.kind === 'gas') {
      const [qx, qz] = plan.q, cx = ox + qx * 12, cz = oz + qz * 9.2;
      if (!nearRiver(cx, cz, 12)) {
        // forecourt, canopy and pumps facing the east-west road, the store behind
        c.statics.add(Wd.ribbon(ox + qx * 4.4, oz + qz * 9.6, ox + qx * 19.6, oz + qz * 9.6, 10.6, 0.03, Wd.M.asphalt, ox, oz, 0.18));
        c.cover.push([Math.min(ox + qx * 4.4, ox + qx * 19.6), Math.max(ox + qx * 4.4, ox + qx * 19.6), oz + Math.min(qz * 4.3, qz * 14.9), oz + Math.max(qz * 4.3, qz * 14.9)]);
        canopy(c, cx, cz, qz > 0 ? 0 : Math.PI, r); part('canopy');
        c.avoid.push([cx, cz, 6.5]);
        const sx = ox + qx * 12, sz = oz + qz * 16.4;
        yield* kit(sx, sz, qz > 0 ? 0 : Math.PI, 9.0, Wd.gen >= 14 ? 7.6 : 6.6, Wd.gen >= 14 ? 2 : 1, r() < 0.5 ? 'brick' : 'concrete', Wd.gen >= 14 ? 'bait' : 'store', r() < 0.3 ? 1 : 0);
        priceSign(c, ox + qx * 5.6, oz + qz * 5.8, qz > 0 ? 0 : Math.PI, r); part('sign'); c.avoid.push([ox + qx * 5.6, oz + qz * 5.8, 1]);
        for (let k = 0; k < 2; k++) { const px = cx + (r() - 0.5) * 7, pz = cz + qz * (2.5 + r() * 1.5); if (c.free(px, pz, 2.6)) { c.addVehicle(px, pz, Math.PI / 2 + (r() - 0.5) * 0.5); c.avoid.push([px, pz, 2.8]); } }
        for (let k = 0; k < 18; k++) c.weeds.push([cx + (r() - 0.5) * 14, cz + (r() - 0.5) * 9, 0.25 + r() * 0.25]);
      }
    }
    yield;
  };
})();
