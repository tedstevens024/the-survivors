// Towns and cities: streets with sidewalks and markings, wrecks and street props, and procedurally generated
// buildings you can walk into: rooms, doorways, windows, stairs between floors, furniture, lights and loot spots.
(() => {
  const Z = window.Z;
  const { clamp, lc } = Z;
  const T = (Z.Town = {});
  const W = () => Z.World;

  // ---------------------------------------------------------------- streets
  T.roads = function* (c, inf, urban) {
    if (W().gen >= 5) { yield* roads5(c, inf, urban); return; }
    const Wd = W(), M = Wd.M, r = c.r, ox = c.ox, oz = c.oz, CH = Wd.CH, H = CH / 2;
    c.cover = c.cover || [];
    const strips = [];
    if (inf.roadEW) strips.push('ew');
    if (inf.roadNS) strips.push('ns');
    for (const s of strips) {
      const ew = s === 'ew', yo = ew ? 0.04 : 0.045;
      const A = (a, b) => ew ? [ox + a, oz + b] : [ox + b, oz + a];
      const seg = (a0, a1, b, w, y, mat, uv) => { const [x0, z0] = A(a0, b), [x1, z1] = A(a1, b); const m = Wd.ribbon(x0, z0, x1, z1, w, y, mat, ox, oz, uv); c.statics.add(m); };
      seg(-H, H, 0, 7.2, yo, M.asphalt, 0.18);
      c.cover.push(ew ? [ox - H, ox + H, oz - 4, oz + 4] : [ox - 4, ox + 4, oz - H, oz + H]);
      // centre line dashes, skipped through the crossing
      for (let a = -H + 1; a < H - 1; a += 4) {
        if (strips.length === 2 && Math.abs(a + 1) < 5) continue;
        seg(a, a + 2, 0, 0.14, yo + 0.012, M.paint, 1);
      }
      if (urban) {
        for (const side of [-1, 1]) {
          // sidewalk with a curb, skipped where the other street crosses
          const spans = strips.length === 2 ? [[-H, -3.6], [3.6, H]] : [[-H, H]];
          for (const [a0, a1] of spans) seg(a0, a1, side * 4.85, 2.5, 0.07, M.sidewalk, 0.25);
          c.cover.push(ew ? [ox - H, ox + H, oz + side * 4.85 - 1.3, oz + side * 4.85 + 1.3] : [ox + side * 4.85 - 1.3, ox + side * 4.85 + 1.3, oz - H, oz + H]);
          // street lamps along the sidewalk (destructible by vehicles, gunfire & explosions!)
          for (let a = -H + 6 + r() * 4; a < H - 2; a += 14 + r() * 6) {
            if (strips.length === 2 && Math.abs(a) < 7) continue;
            const [x, z] = A(a, side * 5.7);
            if (Wd.riverInfo && Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + 7.0) continue;
            const lamp = streetLamp(side * (ew ? 1 : -1), ew);
            Wd.mergeGroupByMat(lamp);
            lamp.userData.cullRadius = 4.2;
            let em = null;
            if (r() < 0.55) {
              const [lx, lz] = A(a, side * 4.3);
              em = { x: lx, y: Wd.heightAt(x, z) + 5.6, z: lz, color: new Z.M.Color(r() < 0.5 ? 0xffc278 : 0xd8e4ff), i: 2.6, d: 20, flick: 0.05, dead: r() < 0.3 };
              c.emitters.push(em);
            }
            c.addProp(lamp, x, z, { r: 0.16, h: 6, mat: 'metal' }, 0, null, { kind: 'lamp', name: 'Street Lamp', emitter: em });
          }
        }
      } else {
        // gravel shoulders and edge lines on the open road
        for (const side of [-1, 1]) { seg(-H, H, side * 3.4, 0.12, yo + 0.012, M.sidewalk, 1); }
      }
      // wrecks and road junk
      const nCars = urban ? (r() * 3) | 0 : (r() < 0.45 ? 1 + ((r() * 2) | 0) : 0);
      for (let i = 0; i < nCars; i++) {
        const a = (r() - 0.5) * (CH - 10), b = (r() < 0.5 ? -1 : 1) * (1.6 + r() * 0.6);
        if (strips.length === 2 && Math.abs(a) < 6) continue;
        const [x, z] = A(a, b);
        if (Wd.riverInfo && Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + 7.5) continue;
        if (!c.free(x, z, 3)) continue; // no wreck parked inside another
        c.addVehicle(x, z, (ew ? 0 : Math.PI / 2) + (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.7);
        c.avoid.push([x, z, 3]);
      }
      if (r() < (urban ? 0.5 : 0.25)) {
        // concrete barriers / sandbag line across part of the road (exact rotated OBB + destructible!)
        const a = (r() - 0.5) * (CH - 14);
        if (!(strips.length === 2 && Math.abs(a) < 6)) for (let k = -1; k <= 1; k++) {
          if (r() < 0.3) continue;
          const [x, z] = A(a + (r() - 0.5) * 0.6, k * 2.2);
          if (Wd.riverInfo && Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + 7.5) continue;
          const bar = barrier(r);
          Wd.mergeGroupByMat(bar);
          bar.userData.cullRadius = 1.6;
          bar.rotation.y = (ew ? Math.PI / 2 : 0) + (r() - 0.5) * 0.4;
          c.addProp(bar, x, z, { w: 0.64, d: 1.94, h: 0.85, mat: 'stone' }, 0, null, { kind: 'barrier', name: 'Road Barrier' });
        }
      }
    }
  };

  // ---------------------------------------------------------------- round 11b (world generator 5): zoned streets
  // The same street plan (a road along each chunk centre line), dressed by zone: downtown streets with double yellow
  // lines, zebra crossings, stop lines and traffic signals; a medium city's arterials; a small town's Main Street
  // with angled parking; paved two-lane country roads with edge lines, or gravel ones with wheel ruts. Everything
  // is worn: cracks with weeds in them, standing water in the gutters, wrecks, and wooden utility poles with sagging
  // lines (some leaning, some down across the road) outside the downtown core.
  function drape(c, x, z, rx, rz, rot, yOff, mat) {
    const Wd = W(), segs = 16, pos = [], uv = [], idx = [], cs = Math.cos(rot), sn = Math.sin(rot);
    pos.push(x - c.ox, Wd.heightAt(x, z) + yOff, z - c.oz); uv.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = i / segs * Math.PI * 2, wob = 1 + Math.sin(a * 3 + x) * 0.12 + Math.cos(a * 5 + z) * 0.08;
      const lx = Math.cos(a) * rx * wob, lz = Math.sin(a) * rz * wob, px = x + lx * cs - lz * sn, pz = z + lx * sn + lz * cs;
      pos.push(px - c.ox, Wd.heightAt(px, pz) + yOff, pz - c.oz); uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
      if (i) idx.push(0, i + 1, i);
    }
    const g = new Z.S.BufferGeometry();
    g.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((v, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); g.computeVertexNormals(); }
    const m = new Z.S.Mesh(g, mat); m.receiveShadow = true; c.statics.add(m);
    return m;
  }
  T.drape = drape;
  const _up = () => new Z.M.Vector3(0, 1, 0);
  // a thin rod from a to b (world points), for wires and rails
  function rod(g, c, a, b, rad, mat) {
    const d = new Z.M.Vector3().subVectors(b, a), L = d.length(); if (L < 1e-3) return;
    const m = new Z.S.Mesh(Z.Geo.cylinder(rad, rad, L, 4), mat);
    m.position.set((a.x + b.x) / 2 - c.ox, (a.y + b.y) / 2, (a.z + b.z) / 2 - c.oz);
    m.quaternion.setFromUnitVectors(_up(), d.multiplyScalar(1 / L)); g.add(m);
  }

  function* roads5(c, inf, urban) {
    const Wd = W(), M = Wd.M, r = c.r, ox = c.ox, oz = c.oz, CH = Wd.CH, H = CH / 2, zone = inf.zone || 'country';
    c.cover = c.cover || []; c.weeds = c.weeds || [];
    const strips = [];
    if (inf.roadEW) strips.push('ew');
    if (inf.roadNS) strips.push('ns');
    const both = strips.length === 2;
    const nearRiver = (x, z, m) => Wd.riverInfo && Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + m;
    const wet = Wd.theme.name === 'Drowned Lowlands' ? 2 : Wd.theme.snow > 0.5 ? 0.5 : 1;
    c.roadKit = { crossings: 0, zebras: 0, signals: 0, poles: 0, leaning: 0, down: 0, wires: 0, cracks: 0, puddles: 0, bays: 0, gravel: 0, doubleLine: 0 };
    const kit = c.roadKit;
    for (const s of strips) {
      yield;
      const ew = s === 'ew', yo = ew ? 0.04 : 0.045;
      const kind = urban ? 'paved' : (ew ? inf.ewKind : inf.nsKind) || 'paved';
      const main = urban && (ew ? inf.mainEW : inf.mainNS);
      const A = (a, b) => ew ? [ox + a, oz + b] : [ox + b, oz + a];
      const seg = (a0, a1, b, w, y, mat, uv) => { const [x0, z0] = A(a0, b), [x1, z1] = A(a1, b); const m = Wd.ribbon(x0, z0, x1, z1, w, y, mat, ox, oz, uv); c.statics.add(m); return m; };
      const skipX = (a, m) => (both || inf.rail) && Math.abs(a) < m;
      if (kind === 'gravel') {
        kit.gravel++;
        seg(-H, H, 0, 6.0, yo, M.gravel, 0.32);
        for (const sd of [-1, 1]) seg(-H, H, sd * 1.0, 0.7, yo + 0.006, M.rut || M.soil, 0.5);
        c.cover.push(ew ? [ox - H, ox + H, oz - 3.2, oz + 3.2] : [ox - 3.2, ox + 3.2, oz - H, oz + H]);
        // grass down the crown between the ruts and on the shoulders
        for (let a = -H; a < H; a += 0.9 + r() * 1.4) { const [x, z] = A(a, (r() - 0.5) * 0.9); c.weeds.push([x, z, 0.28 + r() * 0.25]); }
        for (let a = -H; a < H; a += 1.2 + r() * 2) { const [x, z] = A(a, (r() < 0.5 ? -1 : 1) * (2.6 + r() * 0.5)); c.weeds.push([x, z, 0.35 + r() * 0.3]); }
      } else {
        seg(-H, H, 0, 7.2, yo, M.asphalt, 0.18);
        c.cover.push(ew ? [ox - H, ox + H, oz - 4, oz + 4] : [ox - 4, ox + 4, oz - H, oz + H]);
        if (main || zone === 'bigcity') {
          // double yellow centre line, broken only through the crossing
          kit.doubleLine++;
          const spans = both ? [[-H, -7.4], [7.4, H]] : [[-H, H]];
          for (const [a0, a1] of spans) for (const sd of [-1, 1]) seg(a0, a1, sd * 0.13, 0.1, yo + 0.012, M.paint, 1);
        } else {
          for (let a = -H + 1; a < H - 1; a += 4) { if (skipX(a + 1, 5)) continue; seg(a, a + 2, 0, 0.14, yo + 0.012, M.paint, 1); }
        }
        if (!urban) for (const sd of [-1, 1]) seg(-H, H, sd * 3.3, 0.12, yo + 0.012, (M.road || M.paintW), 1);
        if (urban && both) {
          // zebra crossings and stop lines on each arm of the crossing
          kit.crossings++;
          for (const sg of [-1, 1]) {
            for (let b = -3.0; b <= 3.01; b += 0.75) seg(sg * 4.1, sg * 6.3, b, 0.42, yo + 0.013, (M.road || M.paintW), 1);
            seg(sg * 6.8, sg * 7.15, sg * 1.75, 3.3, yo + 0.013, (M.road || M.paintW), 1);
            kit.zebras++;
          }
        }
        if (main && zone === 'smalltown') {
          // Main Street: angled parking bays along both kerbs, with a few cars left in them
          for (const sd of [-1, 1]) for (let a = -H + 2.5; a < H - 2; a += 3.0) {
            if (skipX(a, 8.5)) continue;
            const [x0, z0] = A(a, sd * 3.55), [x1, z1] = A(a - 1.15, sd * 1.55);
            c.statics.add(Wd.ribbon(x0, z0, x1, z1, 0.1, yo + 0.013, (M.road || M.paintW), ox, oz, 1)); kit.bays++;
            if (r() < 0.22 && !skipX(a, 11) && !(Wd.gen >= 15 && inf.camp)) {
              const [px, pz] = A(a + 0.9, sd * 2.4);
              if (!nearRiver(px, pz, 8) && c.free(px, pz, 2.4)) {
                const yaw = (ew ? 0 : Math.PI / 2) + sd * (ew ? 1 : -1) * 0.52 + (r() < 0.5 ? 0 : Math.PI);
                c.addVehicle(px, pz, yaw); c.avoid.push([px, pz, 2.6]);
              }
            }
          }
        }
      }
      yield;
      if (urban) {
        for (const side of [-1, 1]) {
          const spans = both ? [[-H, -3.6], [3.6, H]] : [[-H, H]];
          for (const [a0, a1] of spans) seg(a0, a1, side * 4.85, 2.5, 0.07, M.sidewalk, 0.25);
          c.cover.push(ew ? [ox - H, ox + H, oz + side * 4.85 - 1.3, oz + side * 4.85 + 1.3] : [ox + side * 4.85 - 1.3, ox + side * 4.85 + 1.3, oz - H, oz + H]);
          // weeds where the kerb meets the road and in the sidewalk's broken joints
          for (let a = -H + r() * 3; a < H; a += 1.5 + r() * 3.5) { if (skipX(a, 4)) continue; const [x, z] = A(a, side * (3.62 + r() * 0.08)); c.weeds.push([x, z, 0.3 + r() * 0.3]); }
          for (let a = -H + r() * 6; a < H; a += 5 + r() * 8) { if (skipX(a, 4)) continue; const [x, z] = A(a, side * (4.0 + r() * 1.9)); c.weeds.push([x, z, 0.25 + r() * 0.2, Wd.heightAt(x, z) + 0.07]); }
          if (zone === 'bigcity' || side === (ew ? 1 : -1) || zone === 'smalltown') {
            for (let a = -H + 6 + r() * 4; a < H - 2; a += 14 + r() * 6) {
              if (skipX(a, 7) || Math.abs(Math.abs(a) - 10) < 1.4) continue; // clear of the crossing and the utility poles
              const [x, z] = A(a, side * 5.7);
              if (nearRiver(x, z, 7)) continue;
              const lamp = streetLamp(side * (ew ? 1 : -1), ew);
              Wd.mergeGroupByMat(lamp); lamp.userData.cullRadius = 4.2;
              let em = null;
              if (r() < 0.5) { const [lx, lz] = A(a, side * 4.3); em = { x: lx, y: Wd.heightAt(x, z) + 5.6, z: lz, color: new Z.M.Color(r() < 0.5 ? 0xffc278 : 0xd8e4ff), i: 2.6, d: 20, flick: 0.05, dead: r() < 0.35 }; c.emitters.push(em); }
              c.addProp(lamp, x, z, { r: 0.16, h: 6, mat: 'metal' }, 0, null, { kind: 'lamp', name: 'Street Lamp', emitter: em });
            }
          }
        }
      }
      yield;
      // cracks across the surface, with weeds coming up through them
      if (kind !== 'gravel') {
        const nCr = urban ? 5 + ((r() * 5) | 0) : 2 + ((r() * 3) | 0);
        for (let i = 0; i < nCr; i++) {
          let a = (r() - 0.5) * (CH - 3), b = (r() - 0.5) * 6.2, h = r() * 6.283;
          const parts = 3 + ((r() * 4) | 0);
          for (let k = 0; k < parts; k++) {
            const L = 0.5 + r() * 1.1; h += (r() - 0.5) * 1.3;
            const a2 = clamp(a + Math.cos(h) * L, -H + 0.2, H - 0.2), b2 = clamp(b + Math.sin(h) * L, -3.4, 3.4);
            const [x0, z0] = A(a, b), [x1, z1] = A(a2, b2);
            const cw = 0.04 + r() * 0.05;
            if (Math.hypot(x1 - x0, z1 - z0) > 0.05) c.statics.add(Wd.ribbon(x0, z0, x1, z1, cw, yo + 0.008, M.crack, ox, oz, 1)); // (a piece squeezed to nothing at the kerb is left out)
            if (r() < 0.45) c.weeds.push([x1, z1, 0.22 + r() * 0.22]);
            a = a2; b = b2;
          }
          kit.cracks++;
        }
        // standing water in the gutters and in sunken patches
        const nP = Math.round((urban ? (r() * 3.2) : (r() < 0.35 ? 1 : 0)) * wet);
        for (let i = 0; i < nP; i++) {
          const a = (r() - 0.5) * (CH - 6), b = (r() < 0.5 ? -1 : 1) * (1.6 + r() * 1.6);
          const [x, z] = A(a, b); if (nearRiver(x, z, 6)) continue;
          drape(c, x, z, 0.6 + r() * 1.3, 0.4 + r() * 0.6, (ew ? 0 : Math.PI / 2) + (r() - 0.5) * 0.6, yo + 0.016, M.puddle); kit.puddles++;
        }
      }
      yield;
      // wrecks and road junk
      const nCars = urban ? ((r() * 3) | 0) + (zone === 'bigcity' ? 1 : 0) : (r() < 0.4 ? 1 + ((r() * 2) | 0) : 0);
      for (let i = 0; i < nCars; i++) {
        const a = (r() - 0.5) * (CH - 10), b = (r() < 0.5 ? -1 : 1) * (1.6 + r() * 0.6);
        if (skipX(a, 7) || (Wd.gen >= 15 && inf.camp)) continue; // round 11k: a camp's street is its yard
        const [x, z] = A(a, b);
        if (nearRiver(x, z, 7.5) || !c.free(x, z, 3)) continue;
        c.addVehicle(x, z, (ew ? 0 : Math.PI / 2) + (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.7);
        c.avoid.push([x, z, 3]);
      }
      // polish 2 (generator 17): the cars of the people who tried to get out, nose to tail where the street jammed
      if (Wd.gen >= 17 && urban && !inf.camp) {
        const jam = Z.fbm(ox * 0.011 + 7, oz * 0.011 + 3, 2, Z.N1) + (zone === 'bigcity' ? 0.10 : zone === 'city' ? 0.03 : -0.08), clear = (x, z) => c.avoid.every(a => typeof a[0] === 'string' || Math.hypot(x - a[0], z - a[1]) > a[2] + 1.65); // (c.free counts the road itself as taken)
        for (const sd of [-1, 1]) { if (r() > 0.25 + jam * 0.9) continue; const n = 1 + Math.round(r() * (1.5 + jam * 4)), way = (ew ? 0 : Math.PI / 2) + (sd > 0 ? 0 : Math.PI); let a = -H + 4 + r() * 16; for (let i = 0; i < n && a < H - 3; i++, a += 5.4 + r() * r() * 7) { const [x, z] = A(a, sd * (1.75 + (r() - 0.5) * 0.7)); if (skipX(a, 6.4) || nearRiver(x, z, 7.5) || !clear(x, z)) continue; c.addVehicle(x, z, way + (r() < 0.12 ? 1.2 : (r() - 0.5) * 0.22), 'dead'); c.avoid.push([x, z, 1.65]); kit.jam = (kit.jam || 0) + 1; } }
      }
      if (r() < (urban ? 0.45 : 0.2)) {
        const a = (r() - 0.5) * (CH - 14);
        if (!skipX(a, 7) && !(Wd.gen >= 15 && inf.camp)) for (let k = -1; k <= 1; k++) {
          if (r() < 0.3) continue;
          const [x, z] = A(a + (r() - 0.5) * 0.6, k * 2.2);
          if (nearRiver(x, z, 7.5)) continue;
          const bar = barrier(r); Wd.mergeGroupByMat(bar); bar.userData.cullRadius = 1.6;
          bar.rotation.y = (ew ? Math.PI / 2 : 0) + (r() - 0.5) * 0.4;
          c.addProp(bar, x, z, { w: 0.64, d: 1.94, h: 0.85, mat: 'stone' }, 0, null, { kind: 'barrier', name: 'Road Barrier' });
        }
      }
    }
    yield;
    if (zone !== 'bigcity') for (const s of strips) utilityLine(c, s, inf, urban);
    if (both && urban && (zone === 'bigcity' || (inf.mainEW && inf.mainNS))) signals(c);
  }

  // Wooden utility poles every 20 m along one side of a road (the same side along the whole line, so the lines meet
  // from block to block), three wires sagging between them. Each pole's state comes from where it stands: most are
  // upright, some lean, and some are down across the road with their lines on the ground.
  function utilityLine(c, s, inf, urban) {
    const Wd = W(), M = Wd.M, ew = s === 'ew', line = ew ? c.cz : c.cx, seed = (Wd.theme.seed ^ 0x9013) | 0;
    const side = (Wd.hash(line, ew ? 3 : 5, seed) & 1) ? 1 : -1;
    const base = ew ? c.ox : c.oz, cross = ew ? c.oz : c.ox, CH = Wd.CH;
    const P = (along, across) => ew ? [along, cross + across] : [cross + across, along];
    const nearRiver = (x, z, m) => Wd.riverInfo && Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + m;
    const state = (p) => {
      const h = Wd.hash(Math.round(p), line * 2 + (ew ? 1 : 0), seed), k = h % 100;
      return { lean: k < 13 ? ((h >>> 8) & 1 ? 1 : -1) * (0.16 + ((h >>> 10) % 100) / 100 * 0.2) : 0, down: k >= 13 && k < 18, tr: ((h >>> 12) % 4) === 0 };
    };
    // does a pole stand at along-coordinate p? Its chunk must have this road, outside the downtown core, away from water
    const exists = (p) => {
      const ci = Math.round((p) / CH), inf2 = ew ? W().chunkInfo(ci, c.cz) : W().chunkInfo(c.cx, ci);
      const ur2 = inf2.biome === 'town' || inf2.biome === 'city';
      if (!(ew ? inf2.roadEW : inf2.roadNS) || inf2.zone === 'bigcity' || !!inf2.site) return false; if (Wd.gen >= 15 && inf2.camp) return false; // a camp has cut its poles down for timber
      const bb = side * (ur2 ? 6.05 : 4.7), [x, z] = P(p, bb);
      return !nearRiver(x, z, 4);
    };
    const bOf = (p) => { const ci = Math.round(p / CH), inf2 = ew ? W().chunkInfo(ci, c.cz) : W().chunkInfo(c.cx, ci); return side * ((inf2.biome === 'town' || inf2.biome === 'city') ? 6.05 : 4.7); };
    // where a pole's three wires hang from (world points)
    const tops = (p) => {
      const st = state(p), bb = bOf(p), [x, z] = P(p, bb), gy = Wd.heightAt(x, z);
      return [-0.75, 0, 0.75].map(o => {
        if (st.down) { const [wx, wz] = P(p + o, bb - side * 8.0); return new Z.M.Vector3(wx, Wd.heightAt(wx, wz) + 0.1, wz); }
        const [wx, wz] = P(p + o, bb + side * 8.08 * Math.sin(st.lean)); return new Z.M.Vector3(wx, gy - 0.3 + 8.08 * Math.cos(st.lean) + 0.1, wz);
      });
    };
    const g = new Z.S.Group(), kit = c.roadKit;
    // the two poles in this chunk, at 10 m either side of the centre line
    for (const p of [base - 10, base + 10]) {
      if (!exists(p)) continue;
      const st = state(p), bb = bOf(p), [x, z] = P(p, bb), gy = Wd.heightAt(x, z);
      const pole = new Z.S.Group();
      const shaft = new Z.S.Mesh(Z.Geo.cylinder(0.12, 0.16, 8.4, 7), M.pole); shaft.position.y = 4.2; pole.add(shaft);
      // the cross-arm runs along the road (x for an east-west road, z for a north-south one)
      const arm = new Z.S.Mesh(ew ? W().boxGeo(1.9, 0.1, 0.1, 1) : W().boxGeo(0.1, 0.1, 1.9, 1), M.pole); arm.position.y = 7.95; pole.add(arm);
      for (const o of [-0.75, 0, 0.75]) { const ins = new Z.S.Mesh(Z.Geo.cylinder(0.035, 0.05, 0.16, 6), M.signal); ins.position.set(ew ? o : 0, 8.08, ew ? 0 : o); pole.add(ins); }
      if (st.tr) { const tr = new Z.S.Mesh(Z.Geo.cylinder(0.24, 0.24, 0.75, 9), M.steel); tr.position.set(ew ? 0 : side * 0.3, 6.9, ew ? side * 0.3 : 0); pole.add(tr); }
      pole.traverse(o => { if (o.isMesh) o.castShadow = true; });
      if (st.down) { // fallen across the road, away from its own side
        if (ew) pole.rotation.x = -side * Math.PI / 2 * 0.97; else pole.rotation.z = side * Math.PI / 2 * 0.97;
        pole.position.set(x - c.ox, gy + 0.16, z - c.oz);
        const [mx, mz] = P(p, bb - side * 4.2);
        c.addCol(Wd.makeOBB(mx, mz, ew ? 0.35 : 8.4, ew ? 8.4 : 0.35, 0, gy - 0.2, gy + 0.36, 'wood'));
        kit.down++;
      } else {
        if (ew) pole.rotation.x = st.lean * side; else pole.rotation.z = -st.lean * side;
        pole.position.set(x - c.ox, gy - 0.3, z - c.oz);
        c.addCol({ t: 'c', x, z, r: 0.17, y0: gy - 0.3, y1: gy + 8.0, mat: 'wood' });
        if (st.lean) kit.leaning++;
      }
      Wd.mergeGroupByMat(pole); pole.userData.cullRadius = 6; c.statics.add(pole);
      c.avoid.push([x, z, 1.0]); kit.poles++;
    }
    // wires: each span from a pole at p to the next at p + 20 is a sagging curve; this chunk draws the part of it
    // that lies inside the chunk, so neighbouring chunks join up
    for (const p of [base - 30, base - 10, base + 10]) {
      if (!exists(p) || !exists(p + 20)) continue;
      const t0 = Math.max(0, (base - CH / 2 - p) / 20), t1 = Math.min(1, (base + CH / 2 - p) / 20);
      if (t1 <= t0) continue;
      const A0 = tops(p), A1 = tops(p + 20), sag = (state(p).down || state(p + 20).down) ? 0.2 : 0.75;
      for (let w = 0; w < 3; w++) {
        const at = (t) => { const v = new Z.M.Vector3().lerpVectors(A0[w], A1[w], t); v.y -= sag * 4 * t * (1 - t); const gy = Wd.heightAt(v.x, v.z) + 0.04; if (v.y < gy) v.y = gy; return v; };
        const n = Math.max(2, Math.round((t1 - t0) * 10));
        let prev = at(t0);
        for (let i = 1; i <= n; i++) { const cur = at(t0 + (t1 - t0) * i / n); rod(g, c, prev, cur, 0.013, M.iron); prev = cur; }
        kit.wires++;
      }
    }
    if (g.children.length) { Wd.mergeGroupByMat(g); g.userData.cullRadius = 30; c.statics.add(g); }
  }

  // Traffic signals on two corners of a downtown crossing, dark since the power went; now and then one is knocked
  // askew.
  function signals(c) {
    const Wd = W(), M = Wd.M, r = c.r;
    for (const [sx, sz] of [[1, 1], [-1, -1]]) {
      const x = c.ox + sx * 5.55, z = c.oz + sz * 5.55, gy = Wd.heightAt(x, z) + 0.07;
      const g = new Z.S.Group();
      const post = new Z.S.Mesh(Z.Geo.cylinder(0.09, 0.12, 5.6, 8), M.signal); post.position.y = 2.8; g.add(post);
      const arm = new Z.S.Mesh(Z.Geo.cylinder(0.06, 0.07, 4.6, 6), M.signal); arm.rotation.z = Math.PI / 2; arm.position.set(-2.3, 5.4, 0); g.add(arm);
      for (const ax of [-1.6, -3.9]) {
        const head = new Z.S.Mesh(W().boxGeo(0.34, 0.95, 0.3, 1), M.signal); head.position.set(ax, 4.95, 0); g.add(head);
        for (let k = 0; k < 3; k++) { const lens = new Z.S.Mesh(Z.Geo.cylinder(0.1, 0.1, 0.04, 10), M.lampOff); lens.rotation.x = Math.PI / 2; lens.position.set(ax, 5.25 - k * 0.3, -0.17); g.add(lens); }
      }
      const ped = new Z.S.Mesh(W().boxGeo(0.3, 0.32, 0.22, 1), M.signal); ped.position.set(0.2, 2.6, 0); g.add(ped);
      g.traverse(o => { if (o.isMesh) o.castShadow = true; });
      Wd.mergeGroupByMat(g); g.userData.cullRadius = 6;
      // the arm reaches out over the road that runs along x when sx = sz, rotated a quarter turn for the other corner
      g.rotation.y = sx > 0 ? 0 : Math.PI / 2; // one arm over each street
      if (r() < 0.2) g.rotation.z = (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.3);
      g.position.set(x - c.ox, gy - 0.05, z - c.oz); c.statics.add(g);
      c.addCol({ t: 'c', x, z, r: 0.16, y0: gy - 0.2, y1: gy + 5.6, mat: 'metal' });
      c.avoid.push([x, z, 1.0]); c.roadKit.signals++;
    }
  }

  function streetLamp(side, ew) {
    const M = W().M, g = new Z.S.Group();
    const pole = new Z.S.Mesh(Z.Geo.cylinder(0.07, 0.11, 6, 8), M.iron); pole.position.y = 3; g.add(pole);
    const arm = new Z.S.Mesh(W().boxGeo(1.4, 0.08, 0.08, 1), M.iron); arm.position.set(-0.7, 5.95, 0); g.add(arm);
    const head = new Z.S.Mesh(W().boxGeo(0.55, 0.14, 0.28, 1), M.iron); head.position.set(-1.35, 5.85, 0); g.add(head);
    g.rotation.y = ew ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? 0 : Math.PI);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  T.barrier = (r) => barrier(r);
  let bagFoot = null; // the footprint of the old heap
  function barrier(r) {
    const M = W().M, g = new Z.S.Group();
    if (r() < 0.5) {
      const s = Z.Geo.path(); s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(0.12, 0.3); s.lineTo(0.09, 0.82); s.lineTo(-0.09, 0.82); s.lineTo(-0.12, 0.3); s.lineTo(-0.3, 0);
      const e = Z.Geo.extrude(s, { depth: 1.9, bevelEnabled: false }); e.translate(0, 0, -0.95);
      const m = new Z.S.Mesh(e, M.concrete); m.castShadow = true; g.add(m);
    } else {
      const heap = (fn) => { for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) fn(row, i); };
      const old = (to) => heap((row, i) => { const b = new Z.S.Mesh(Z.Geo.sphere(0.28, 8, 6), M.rag); b.scale.set(1.25, 0.55, 0.8); b.position.set(0, 0.15 + row * 0.27, -0.8 + i * 0.55 + row * 0.27); b.castShadow = true; to.add(b); });
      if (Z.Furn && Z.Furn.loose('sandbag', 0)) { // polish 3: filled sacks, not boulders, standing where the old heap stood
        heap((row, i) => { for (const [q, mt] of Z.Furn.loose('sandbag', row * 5 + i * 3)) { const b = new Z.S.Mesh(q, mt); b.rotation.set(0, Math.PI / 2 + ((row * 7 + i * 5) % 5 - 2) * 0.05, 0); b.position.set(0, row * 0.265, -0.8 + i * 0.55 + row * 0.27); b.castShadow = true; g.add(b); } });
        if (!bagFoot) { bagFoot = new Z.S.Group(); old(bagFoot); W().mergeGroupByMat(bagFoot); } g.userData.foot = bagFoot;
      } else old(g);
    }
    return g;
  }

  T.covered = (c, x, z) => {
    if (!c.cover) return false;
    for (const q of c.cover) if (x > q[0] && x < q[1] && z > q[2] && z < q[3]) return true;
    return false;
  };

  // ---------------------------------------------------------------- city block: one lot per quadrant
  // A generator: each yield is a safe point where chunk streaming may pause until the next frame. The calls to r()
  // happen in exactly the same order as a one-go build, so a seed always gives the same town.
  T.buildBlockGen = function* (c, inf) {
    const Wd = W(), r = c.r, ox = c.ox, oz = c.oz, th = Wd.theme;
    c.cover = c.cover || [];
    const city = inf.biome === 'city';
    // round 10b, phase 4 (world generator 4): a faction camp takes one, two or all four lots, by its head count
    const camp = Wd.gen >= 4 && inf.camp && Z.Camps ? inf.camp : null;
    const camp15 = Wd.gen >= 15 && camp && Z.Camps.site ? { list: [], floors: {} } : null; // round 11k: one to four real buildings with a walled street between them
    const campLots = camp15 ? Z.Camps.buildingsFor(camp.heads) : camp ? Z.Camps.lotsFor(camp.heads) : 0;
    const sr = camp ? Z.rng((Wd.hash(c.cx, c.cz, 0x6a3c1) ^ 0x2b7) | 0) : null;
    if (camp) c.camp = { faction: camp.faction, heads: camp.heads, lots: campLots, x: ox, z: oz };
    // the camp takes the first lots that are clear of the river
    const nearRiver = (x, z) => Wd.riverInfo && Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + 12.5;
    const campSet = new Set();
    if (camp) for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (campSet.size < campLots && !nearRiver(ox + sx * 13, oz + sz * 13)) campSet.add(sx + ',' + sz);
    if (camp && !campSet.size) c.camp = null;
    // round 11b (world generator 5): the zone decides what stands on each lot; downtown blocks keep an alley round
    // their outer edge
    const G5 = Wd.gen >= 5, zone = G5 ? inf.zone : null;
    if (zone === 'bigcity') yield* alleys(c, inf, r);
    // round 11d (world generator 8): a small-town landmark on some blocks
    const land = (Wd.gen >= 10 && Z.CityBig && Z.CityBig.plan(c, inf)) || (Wd.gen >= 9 && Z.CityMid && Z.CityMid.plan(c, inf)) || (Wd.gen >= 8 && Z.SmallTown ? Z.SmallTown.plan(c, inf) : null); // round 11e: the medium city's strips
    if (land) c.landmark = { kind: land.kind, parts: [] };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      // lot spans 6.3 .. 19.7 from the centre lines on both axes
      const lx0 = 6.4, lx1 = zone === 'bigcity' ? 17.4 : 19.6;
      const roll = r();
      const cxL = ox + sx * (lx0 + lx1) / 2, czL = oz + sz * (lx0 + lx1) / 2;
      const inCamp = campSet.has(sx + ',' + sz);
      if (nearRiver(cxL, czL)) continue;
      const buildP = !G5 ? (city ? 0.9 : 0.72) : zone === 'bigcity' ? 0.92 : zone === 'city' ? 0.84 : 0.76;
      const lm = land && !inCamp ? land.lots[sx + ',' + sz] : null;
      if (lm && lm !== 'depot') {
        const faceX = inf.rail ? lm !== 'elevator' && lm !== 'feed' : inf.mainNS && !inf.mainEW ? true : !inf.mainEW && !inf.mainNS ? (Wd.hash(c.cx, c.cz, 77) & 1) === 1 : false;
        const theta = faceX ? (sx > 0 ? Math.PI / 2 : -Math.PI / 2) : (sz > 0 ? 0 : Math.PI);
        if (lm === 'church' || lm === 'warehouse') c.landmark.parts.push(yield* Z.Halls[lm](c, cxL, czL, land.along ? (land.along === 'ns' ? (sx > 0 ? Math.PI / 2 : -Math.PI / 2) : (sz > 0 ? 0 : Math.PI)) : theta, r)); // round 15
        else if (Z.CityBig && Z.CityBig[lm]) {
          // round 11f: downtown landmarks fill their lot, the front toward the street
          const pt = yield* Z.CityBig[lm](c, cxL, czL, theta, r); c.landmark.parts.push(pt);
          if (lm === 'highrise') { c.buildings.push(pt); c.avoid.push([cxL, czL, 8]); }
        } else if (Z.CityMid && Z.CityMid[lm]) {
          // round 11e: set back from the arterial by its own depth, its front toward it
          const fX = land.along === 'ns', th5 = fX ? (sx > 0 ? Math.PI / 2 : -Math.PI / 2) : (sz > 0 ? 0 : Math.PI), back = Wd.gen >= 13 && lm !== 'strip' && lm !== 'gas' ? 13 : { strip: 12.8, motel: 12.8, storage: 12.7, gas: 9.9 }[lm];
          const px = fX ? ox + sx * back : cxL, pz = fX ? czL : oz + sz * back;
          c.landmark.parts.push(yield* Z.CityMid[lm](c, px, pz, th5, r));
        } else if (lm === 'tower') c.landmark.parts.push(yield* Z.SmallTown.waterTower(c, cxL, czL, r));
        else if (lm === 'feed') c.landmark.parts.push(yield* Z.SmallTown.feed(c, cxL, czL, theta, r)); // round 11j
        else if (lm === 'elevator') c.landmark.parts.push(yield* Z.SmallTown.grainElevator(c, cxL, czL, theta, r));
        else if (lm === 'trailers') { const tl = yield* Z.SmallTown.trailerLot(c, cxL, czL, faceX, sx, sz, r); c.landmark.parts.push(...tl); }
        yield;
        continue;
      }
      const proj = !inCamp && !lm && zone === 'bigcity' && Z.Yards && Z.Yards.projects(c.cx, c.cz, sx, sz); // round 11i
      if (inCamp || lm === 'depot' || proj || roll < buildP) {
        // face the nearest road: either toward the NS street (-sx) or EW street (-sz)
        let faceX = r() < 0.5;
        let style = Wd.wpick(r, city ? { brick: th.styles.brick, concrete: th.styles.concrete * 1.5 + 1 } : th.styles);
        const maxW = lx1 - lx0 - 0.8;
        let Wb = Math.min(maxW, (style === 'clapboard' ? 8.5 : 9.5) + r() * 3.5), Db = Math.min(maxW, 11 + r() * 2.2);
        let floors = style === 'clapboard' ? 1 + (r() < 0.55 ? 1 : 0) : city ? 2 + ((r() * 3) | 0) : 1 + ((r() * 2) | 0);
        let along5 = null, front = null;
        if (G5 && !inCamp) {
          // which street the lot faces: a main street or arterial if the block has one, else either
          const mEW = !!inf.mainEW, mNS = !!inf.mainNS;
          if (mEW !== mNS) faceX = mNS; // faceX faces the north-south street
          if (inf.rail) faceX = true; // round 11j: the railway is behind or beside, never in front
          front = zone === 'bigcity' || (faceX ? mNS : mEW) ? 'main' : 'side';
          const sty = th.styles;
          if (zone === 'bigcity') {
            style = Wd.wpick(r, { brick: sty.brick + 1, concrete: sty.concrete * 1.5 + 1.5 });
            floors = 3 + ((r() * 3) | 0); Wb = Math.min(maxW, 9 + r() * 1.6); Db = Math.min(maxW, 9.4 + r() * 1.4); along5 = 0.2;
          } else if (front === 'main') {
            style = Wd.wpick(r, zone === 'smalltown' ? { brick: 3, clapboard: 1 } : { brick: sty.brick + 0.5, concrete: sty.concrete + 1 });
            floors = zone === 'smalltown' ? (style === 'brick' ? 2 : 1 + (r() < 0.4 ? 1 : 0)) : 1 + (r() < 0.45 ? 1 : 0);
            Wb = Math.min(maxW, 10 + r() * 2.2); Db = Math.min(maxW, 10.5 + r() * 1.8); along5 = zone === 'smalltown' ? 0.25 : 0.6;
          } else {
            // homes on the side streets: a front yard, a porch or stoop, a driveway in the medium city
            style = Wd.wpick(r, { clapboard: sty.clapboard + 1.5, brick: sty.brick * 0.6 });
            floors = 1 + (r() < 0.5 ? 1 : 0); Wb = 7.6 + r() * 1.0; Db = 8.2 + r() * 1.6; along5 = 2.4 + r() * 0.6;
            if (Wd.gen >= 9 && zone === 'city' && floors === 1 && r() < 0.6) { Wb = Math.min(maxW, 9.8 + r() * 1.0); Db = 8.0 + r() * 0.6; } // a long, low ranch house
          }
        }
        if (proj) { style = 'concrete'; floors = 5; Wb = 9.6; Db = 8.7; along5 = 0.2; }
        const yd = Wd.gen >= 13 && Z.Yards && !inCamp && front === 'side' && zone === 'city' ? Z.Yards.plan(c, sx, sz, Wb) : null;
        // round 11j: small-town homes: a porch round two sides, a one-car garage of its own at the back of the lot
        const th14 = Wd.gen >= 14 && Z.Rural && !inCamp && !lm && front === 'side' && zone === 'smalltown' ? Z.rng(Wd.hash(c.cx * 2 + (sx > 0 ? 1 : 0), c.cz * 2 + (sz > 0 ? 1 : 0), 0x1147) | 0) : null, h14 = th14 ? { garage: th14() < 0.62, wrap: th14() < 0.6, vic: th14() < 0.55 } : null;
        if (h14) { if (h14.wrap || h14.garage) { style = 'clapboard'; Db = Math.min(Db, 9.0); } if (h14.vic && h14.wrap) floors = 2; if (h14.garage) Wb = h14.wrap ? 6.9 : 7.6; else if (h14.wrap) Wb = Math.min(Wb, 8.4); h14.lat = 6.7 + Wb / 2; along5 = h14.wrap ? 2.9 : along5; }
        if (yd && yd.kind !== 'drive') { Wb = yd.Wb; Db = yd.Db; along5 = yd.along; }
        // a camp's building is smaller and stands at the back of the lot, leaving a yard toward the street
        if (inCamp) { Wb = Math.min(Wb, 7.4 + sr() * 1.2); Db = 6.2 + sr() * 0.8; } // one storey, so it needs no stairwell
        let sh = null; if (inCamp && camp15) { sh = Z.Camps.shape(camp, sr, camp15.floors[sx]); camp15.floors[sx] = sh.floors; Wb = sh.Wb; Db = sh.Db; floors = sh.floors; style = sh.style; faceX = false; }
        // theta so that local -z (front) points at the street
        let theta;
        if (faceX) theta = sx > 0 ? Math.PI / 2 : -Math.PI / 2; else theta = sz > 0 ? 0 : Math.PI;
        // push the building toward the street with a small setback
        const along = sh ? sh.along : inCamp ? lx1 - lx0 - 0.9 - Db : along5 != null ? along5 : 0.6;
        let bx = cxL, bz = czL;
        const depthHalf = Db / 2;
        if (faceX) bx = ox + sx * (lx0 + along + depthHalf); else bz = oz + sz * (lx0 + along + depthHalf);
        if (h14 && (h14.wrap || h14.garage)) { if (faceX) bz = oz + sz * h14.lat; else bx = ox + sx * h14.lat; }
        if (yd && yd.lat) { if (faceX) bz = oz + sz * yd.lat; else bx = ox + sx * yd.lat; }
        if (inf.rail && lm === 'depot') { faceX = false; front = 'main'; theta = sz > 0 ? 0 : Math.PI; bx = cxL; bz = oz + sz * (7.4 + Math.min(maxW, 9.5) / 2); } // the station faces the line
        if (lm === 'depot') { style = 'brick'; floors = 1; Wb = Math.min(maxW, 10.5); Db = Math.min(maxW, 9.5); along5 = 0.6; }
        campBuild = inCamp; lotCtx = front ? { zone, front, use: lm === 'depot' ? 'depot' : proj ? 'projects' : h14 && h14.vic && floors > 1 && style === 'clapboard' ? 'victorian' : undefined } : sh ? { zone, front: 'camp', use: sh.use } : null;
        const outer = faceX ? -Math.sin(theta) * sz : Math.cos(theta) * sx; // the building's own +x, away from the crossing or toward it
        if (h14 && h14.wrap && lotCtx) lotCtx.wrap = outer > 0 ? 1 : -1;
        const b = yield* building(c, bx, bz, theta, Wb, Db, inCamp && !sh ? 1 : floors, style, r, city);
        campBuild = false; lotCtx = null;
        if (lm === 'depot') { b.use = b.use || 'depot'; c.landmark.parts.push(b); }
        if (h14 && h14.garage) { const la = 19.75 - 1.95, dp = 13.6 + 2.8, [gx, gz] = faceX ? [ox + sx * dp, oz + sz * la] : [ox + sx * la, oz + sz * dp]; b.garage = Z.Rural.garage(c, gx, gz, theta, 3.8, 5.6, r, b.outMat); const [ax, az] = faceX ? [ox + sx * 6.1, oz + sz * la] : [ox + sx * la, oz + sz * 6.1], [ex, ez] = faceX ? [ox + sx * 13.6, oz + sz * la] : [ox + sx * la, oz + sz * 13.6]; c.statics.add(Wd.ribbon(ax, az, ex, ez, 2.7, 0.035, Wd.M.gravel, ox, oz, 0.3)); c.cover.push([Math.min(ax, ex) - 1.4, Math.max(ax, ex) + 1.4, Math.min(az, ez) - 1.4, Math.max(az, ez) + 1.4]); }
        if (yd) yield* Z.Yards.home(c, b, yd, (a, dp) => faceX ? [ox + sx * dp, oz + sz * a] : [ox + sx * a, oz + sz * dp], theta);
        if (proj) yield* Z.Yards.court(c, sx, sz);
        if (front === 'side' && zone === 'city' && !(yd && yd.kind !== 'drive')) {
          // a driveway from the street up the side of the house
          const lat = Wb / 2 + 1.25, a0 = lx0 - 0.3, a1 = lx0 + along + Db * 0.7;
          const [x0, z0] = faceX ? [ox + sx * a0, (bz) + sz * lat] : [(bx) + sx * lat, oz + sz * a0];
          const [x1, z1] = faceX ? [ox + sx * a1, (bz) + sz * lat] : [(bx) + sx * lat, oz + sz * a1];
          c.statics.add(Wd.ribbon(x0, z0, x1, z1, 2.3, 0.035, Wd.M.concrete, ox, oz, 0.25));
          c.cover.push([Math.min(x0, x1) - 1.2, Math.max(x0, x1) + 1.2, Math.min(z0, z1) - 1.2, Math.max(z0, z1) + 1.2]);
          for (let k = 0; k < 4; k++) { const t = r(); c.weeds.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.25 + r() * 0.2]); }
        }
        c.buildings.push(b);
        c.avoid.push([bx, bz, Math.max(Wb, Db) * 0.72]);
        if (sh) { b.camp = camp.faction; camp15.list.push({ b, sx, sz, cx: (lx0 + lx1) / 2 }); }
        else if (inCamp) {
          b.camp = camp.faction;
          const lot = { x0: ox + Math.min(sx * lx0, sx * lx1), x1: ox + Math.max(sx * lx0, sx * lx1), z0: oz + Math.min(sz * lx0, sz * lx1), z1: oz + Math.max(sz * lx0, sz * lx1), fx: faceX ? -sx : 0, fz: faceX ? 0 : -sz };
          const lit = c.emitters.length, burn = c.fires.length; yield* Z.Camps.yard(c, lot, b, camp, sr); if (!Z.Camps.lived(c.cx, c.cz)) { c.emitters.length = lit; c.fires.length = burn; }
        }
      } else if (G5) {
        const kind = r(), pk = zone === 'bigcity' ? 0.5 : zone === 'city' ? 0.6 : 0.25, rb = zone === 'smalltown' ? 0.55 : 0.85;
        if (kind < pk) yield* parkingLot(c, cxL, czL, r);
        else if (kind < rb) yield* rubbleLot(c, cxL, czL, r);
        else yield* park(c, cxL, czL, r);
      } else {
        const kind = r();
        if (kind < 0.4) yield* parkingLot(c, cxL, czL, r);
        else if (kind < 0.7) yield* rubbleLot(c, cxL, czL, r);
        else yield* park(c, cxL, czL, r);
      }
      yield;
    }
    if (camp15 && camp15.list.length) { const lit = c.emitters.length, burn = c.fires.length; yield* Z.Camps.site(c, camp, camp15.list, sr); if (!Z.Camps.lived(c.cx, c.cz)) { c.emitters.length = lit; c.fires.length = burn; } } // given up: cold and dark
  };
  // round 11c: the building kit for the country's houses, cabins and stores (country.js)
  T.building = (...a) => building(...a);
  T.setLot = (ctx) => { lotCtx = ctx; };
  T.buildBlock = (c, inf) => { const g = T.buildBlockGen(c, inf); while (!g.next().done); };

  // Round 11b: a downtown block's back alley, round its outer edge: cracked concrete, dumpsters and pallets against
  // the back walls, puddles and weeds, the lane down the middle kept clear.
  function* alleys(c, inf, r) {
    const Wd = W(), M = Wd.M, ox = c.ox, oz = c.oz, H = Wd.CH / 2, mid = 18.8;
    const nearRiver = (x, z) => Wd.riverInfo && Wd.riverInfo(x, z).dist < Wd.riverInfo(x, z).hw + 8;
    c.alleys = [];
    const tl = Wd.gen >= 13 && Z.CityBig && Z.CityBig.plan(c, inf), tw = tl && tl.kind === 'highrise' ? Object.keys(tl.lots)[0].split(',').map(Number) : null; // round 11i
    for (const [ew, sg] of [[true, -1], [true, 1], [false, -1], [false, 1]]) {
      const A = (a, b) => ew ? [ox + a, oz + sg * b] : [ox + sg * b, oz + a];
      const [x0, z0] = A(-H, mid), [x1, z1] = A(H, mid);
      if (nearRiver((x0 + x1) / 2, (z0 + z1) / 2) || nearRiver(x0, z0) || nearRiver(x1, z1)) continue;
      // the paving stops short of the street at each end (the sidewalk runs there)
      const [p0x, p0z] = A(-H + 6.2, mid), [p1x, p1z] = A(-6.2, mid), [q0x, q0z] = A(6.2, mid), [q1x, q1z] = A(H - 6.2, mid);
      c.statics.add(Wd.ribbon(p0x, p0z, p1x, p1z, 2.5, 0.03, M.concrete, ox, oz, 0.3));
      c.statics.add(Wd.ribbon(q0x, q0z, q1x, q1z, 2.5, 0.03, M.concrete, ox, oz, 0.3));
      c.cover.push(ew ? [ox - H, ox + H, oz + sg * mid - 1.3, oz + sg * mid + 1.3] : [ox + sg * mid - 1.3, ox + sg * mid + 1.3, oz - H, oz + H]);
      c.alleys.push({ ew, at: ew ? oz + sg * mid : ox + sg * mid, half: 1.25 });
      for (const half of [-1, 1]) {
        // dumpsters and pallets stand against the back of the lot, leaving the lane free
        const n = (r() * 2.4) | 0;
        for (let i = 0; i < n; i++) {
          const a = half * (8.5 + r() * 8), [x, z] = A(a, 17.95);
          if (!c.free(x, z, 1.1)) continue;
          if (tw && Math.sign(x - ox) === tw[0] && Math.sign(z - oz) === tw[1]) continue; // clear of a tower's back door
          if (r() < 0.65) {
            const g = dumpster(r); Wd.mergeGroupByMat(g); g.userData.cullRadius = 2;
            g.rotation.y = ew ? (sg > 0 ? Math.PI : 0) : (sg > 0 ? -Math.PI / 2 : Math.PI / 2);
            c.addProp(g, x, z, { w: 1.9, d: 1.05, h: 1.3, mat: 'metal' }, 0, null, { kind: 'dumpster', name: 'Dumpster' });
          } else {
            const g = pallets(r); Wd.mergeGroupByMat(g); g.userData.cullRadius = 1.4; g.rotation.y = r() * 0.4;
            c.addProp(g, x, z, { w: 1.25, d: 1.25, h: 0.6, mat: 'wood' }, 0, null, { kind: 'crate', name: 'Pallets' });
          }
          c.avoid.push([x, z, 1.4]);
          yield;
        }
        if (r() < 0.6) { const a = half * (8 + r() * 9), [x, z] = A(a, mid + (r() - 0.5) * 1.2); drape(c, x, z, 0.5 + r() * 0.7, 0.35 + r() * 0.4, ew ? 0 : Math.PI / 2, 0.045, M.puddle); }
        for (let k = 0; k < 6; k++) { const [x, z] = A(half * (7 + r() * 12), mid + (r() < 0.5 ? -1 : 1) * (1.0 + r() * 0.2)); c.weeds.push([x, z, 0.3 + r() * 0.3]); }
      }
    }
  }
  function dumpster(r) {
    const M = W().M, g = new Z.S.Group();
    const body = new Z.S.Mesh(Z.Geo.bevelBox(1.85, 1.05, 1.0, 0.03, 2), M.dumpster); body.position.y = 0.62; g.add(body);
    const lid = new Z.S.Mesh(W().boxGeo(1.9, 0.05, 1.05, 1), M.rubber); lid.position.set(0, 1.17, 0); if (r() < 0.5) { lid.rotation.x = -1.92; lid.position.set(0, 1.62, -0.7); } g.add(lid); // thrown open, it leans back on its hinge along the rear edge
    for (const s of [-0.8, 0.8]) for (const t of [-0.4, 0.4]) { const w = new Z.S.Mesh(Z.Geo.cylinder(0.06, 0.06, 0.05, 8), M.rubber); w.rotation.x = Math.PI / 2; w.position.set(s, 0.07, t); g.add(w); }
    const bag = new Z.S.Mesh(Z.Geo.sphere(0.32, 8, 6), M.rubber); bag.scale.set(1, 0.7, 1); bag.position.set(0.5 + r() * 0.3, 0.2, 0.7); g.add(bag);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function pallets(r) {
    const M = W().M, g = new Z.S.Group(), n = 2 + ((r() * 4) | 0);
    for (let k = 0; k < n; k++) {
      const y = 0.07 + k * 0.145, ry = (r() - 0.5) * 0.25;
      for (let i = 0; i < 5; i++) { const sl = new Z.S.Mesh(W().boxGeo(1.2, 0.02, 0.14, 1), M.wood); sl.position.set(0, y + 0.06, -0.5 + i * 0.25); sl.rotation.y = ry; g.add(sl); }
      for (const t of [-0.5, 0, 0.5]) { const bl = new Z.S.Mesh(W().boxGeo(1.2, 0.1, 0.1, 1), M.wood); bl.position.set(0, y, t); bl.rotation.y = ry; g.add(bl); }
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function* parkingLot(c, x, z, r) {
    const Wd = W(), M = Wd.M;
    const m = Wd.ribbon(x - 6, z, x + 6, z, 12.5, 0.03, M.asphalt, c.ox, c.oz, 0.18); c.statics.add(m);
    c.cover.push([x - 6.5, x + 6.5, z - 6.3, z + 6.3]);
    for (let i = -2; i <= 2; i++) { const s = Wd.ribbon(x + i * 2.6, z - 5, x + i * 2.6, z - 2, 0.1, 0.045, M.paint, c.ox, c.oz, 1); c.statics.add(s); }
    const n = 1 + ((r() * 3) | 0);
    const stalls = []; for (let k = 0; k < 4; k++) for (const row of [0, 6]) stalls.push([k, row]);
    for (let i = 0; i < n; i++) { const [k, row] = stalls.splice((r() * stalls.length) | 0, 1)[0]; const px = x + (k - 1.5) * 2.6, pz = z - 3.5 + row; c.addVehicle(px, pz, Math.PI / 2 + (r() - 0.5) * 0.12 + (r() < 0.5 ? Math.PI : 0)); yield; } // one car per stall, parked square
    c.loot.push({ x: x + (r() - 0.5) * 8, z: z + (r() - 0.5) * 8, y: null, tier: 0 });
  }
  function* rubbleLot(c, x, z, r) {
    const Wd = W(), M = Wd.M, g = new Z.S.Group();
    const base = Wd.heightAt(x, z);
    // collapsed building: broken wall stubs, slabs and heaps of debris
    const slab = new Z.S.Mesh(Wd.boxGeo(11, 0.4, 11, 0.3), M.concrete); slab.position.set(0, 0.1, 0); g.add(slab);
    for (let i = 0; i < 4; i++) {
      const L = 3 + r() * 6, h = 1 + r() * 4, w = new Z.S.Mesh(Wd.boxGeo(L, h, 0.3, 0.5), r() < 0.5 ? M.brick : M.concrete);
      const a = (i % 2) ? 0 : Math.PI / 2, d = 5.2;
      const lean = (r() - 0.5) * 0.15; w.position.set(i === 0 ? d : i === 2 ? -d : (r() - 0.5) * 4, h / 2 * Math.cos(lean) - L / 2 * Math.abs(Math.sin(lean)) + 0.28, i === 1 ? d : i === 3 ? -d : (r() - 0.5) * 4); w.rotation.y = a; w.rotation.z = lean; // both feet on or in the slab
      g.add(w);
      const cx = x + w.position.x, cz = z + w.position.z, hx = a ? 0.25 : L / 2, hz = a ? L / 2 : 0.25;
      c.addCol({ t: 'b', x0: cx - hx, x1: cx + hx, z0: cz - hz, z1: cz + hz, y0: base - 0.3, y1: base + h, mat: 'stone' });
    }
    for (let i = 0; i < 6; i++) {
      const s = 0.6 + r() * 1.4, rk = Wd.makeRubble(r, s, null, (q) => q < 0.5 ? M.concrete : M.brick);
      const px = (r() - 0.5) * 8, pz = (r() - 0.5) * 8; rk.position.set(px, 0.1, pz); g.add(rk);
      c.addCol({ t: 'c', x: x + px, z: z + pz, r: rk.userData.col.r * 0.9, y0: base - 0.3, y1: base + rk.userData.col.h, mat: 'stone' });
      yield;
    }
    for (let i = 0; i < 5; i++) { const len = 2 + r() * 2, tilt = r() * 0.45, bar = new Z.S.Mesh(Z.Geo.cylinder(0.02, 0.02, len, 4), M.iron); bar.position.set((r() - 0.5) * 8, 0.3 + len / 2 * Math.sin(tilt) - 0.12, (r() - 0.5) * 8); bar.rotation.set(0, r() * 6, Math.PI / 2 - tilt); g.add(bar); } // rebar lying on or sticking out of the slab, one end buried
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    g.position.set(x - c.ox, base - 0.1, z - c.oz); c.statics.add(g);
    c.cover.push([x - 5.5, x + 5.5, z - 5.5, z + 5.5]);
    c.loot.push({ x: x + (r() - 0.5) * 6, z: z + (r() - 0.5) * 6, y: null, tier: 1 });
  }
  function* park(c, x, z, r) {
    const Wd = W(), M = Wd.M;
    for (let i = 0; i < 3; i++) { const px = x + (r() - 0.5) * 9, pz = z + (r() - 0.5) * 9; if (!c.free(px, pz, 1.5)) continue; const t = r() < Wd.theme.pine ? Wd.makePine(r, 6 + r() * 5) : Wd.makeTree(r, 5 + r() * 5); c.addProp(t, px, pz, t.userData.col, -0.2, null, 'tree'); c.avoid.push([px, pz, 1.5]); yield; }
    for (let i = 0; i < 2; i++) {
      const g = new Z.S.Group();
      const seat = new Z.S.Mesh(Wd.boxGeo(1.8, 0.06, 0.45, 1), M.wood); seat.position.y = 0.45; g.add(seat);
      const back = new Z.S.Mesh(Wd.boxGeo(1.8, 0.4, 0.05, 1), M.wood); back.position.set(0, 0.75, -0.22); g.add(back);
      for (const s of [-0.8, 0.8]) { const l = new Z.S.Mesh(Wd.boxGeo(0.06, 0.45, 0.45, 1), M.iron); l.position.set(s, 0.22, 0); g.add(l); }
      g.traverse(o => { if (o.isMesh) o.castShadow = true; });
      Wd.mergeGroupByMat(g);
      g.userData.cullRadius = 1.4;
      g.rotation.y = r() * 6; const px = x + (r() - 0.5) * 8, pz = z + (r() - 0.5) * 8;
      c.addProp(g, px, pz, { w: 1.82, d: 0.48, h: 0.9, mat: 'wood' }, 0, null, { kind: 'furniture', name: 'Park Bench' });
    }
  }

  // ---------------------------------------------------------------- the building generator
  const STYLE = {
    clapboard: { out: 'siding', FH: 3.0, roof: 'gable' },
    brick: { out: 'brick', FH: 3.2, roof: 'flat' },
    concrete: { out: 'concrete', FH: 3.4, roof: 'flat' },
  };
  const FURN_NAMES = {
    sofa: ['Sofa', 'wood', 65], table: ['Wooden Table', 'wood', 48], tv: ['TV & Stand', 'wood', 42],
    shelf: ['Storage Shelf', 'metal', 72], chair: ['Wooden Chair', 'wood', 28], counter: ['Counter', 'wood', 78],
    fridge: ['Steel Fridge', 'metal', 95], desk: ['Office Desk', 'wood', 62], cabinet: ['Filing Cabinet', 'metal', 68],
    bed: ['Bed Frame', 'wood', 70], wardrobe: ['Wardrobe', 'wood', 74], nightstand: ['Nightstand', 'wood', 36],
    stove: ['Stove', 'metal', 90], toilet: ['Toilet', 'stone', 45], basin: ['Wash Basin', 'stone', 40], armchair: ['Armchair', 'wood', 55], dresser: ['Dresser', 'wood', 60], freezer: ['Chest Freezer', 'metal', 95], plant: ['Potted Plant', 'stone', 20],
    locker: ['Steel Locker', 'metal', 80], bench: ['Wooden Bench', 'wood', 50], bunk: ['Bunk Bed', 'metal', 85], cage: ['Holding Cell', 'metal', 420],
    judge: ["Judge's Bench", 'wood', 140], reel: ['Hose Reel', 'metal', 60], rack: ['Equipment Rack', 'metal', 75],
    forklift: ['Forklift', 'metal', 300],
    tub: ['Porcelain Tub', 'stone', 110], crate: ['Storage Crate', 'wood', 52],
    booth: ['Diner Booth', 'wood', 80], stool: ['Bar Stool', 'metal', 25], barber: ['Barber Chair', 'metal', 70], press: ['Printing Press', 'metal', 260], podium: ['Podium', 'wood', 45], bar: ['Bar Counter', 'wood', 110],
  };
  const WT = 0.26; // wall thickness
  const _bb = new Z.M.Box3();

  // round 11a: which small loose things each kind of room holds, and what they can stand on
  const SMALL_BY_ROOM = {
    kitchen: ['bottle', 'can', 'can', 'jar', 'mug', 'mug'], living: ['book', 'book', 'mug', 'bottle', 'can'],
    office: ['book', 'book', 'mug', 'box'], bedroom: ['book', 'mug', 'bottle'], bath: ['bottle', 'jar'],
    storage: ['box', 'box', 'can', 'jar', 'bottle'], shop: ['can', 'can', 'bottle', 'jar', 'can', 'box'],
  };
  const SURFACE = { table: 1, counter: 1, desk: 1, nightstand: 1, shelf: 1, cabinet: 1, crate: 1, judge: 1 };
  Object.assign(SMALL_BY_ROOM, {
    reception: ['mug', 'book', 'bottle'], meeting: ['mug', 'bottle', 'book'], records: ['book', 'book', 'box'],
    armory: ['box', 'box', 'can'], lockers: ['bottle', 'can'], bunks: ['book', 'mug', 'bottle'], cells: ['bottle', 'can'],
    bay: ['box', 'can', 'bottle'], courtroom: ['book', 'book', 'mug'],
  });
  // Round 11a, step 2 (world generator 3): what a building is for, and the rooms on each of its floors (the last list
  // repeats for higher floors). The architecture is the same kit; the use decides rooms, furniture and the front.
  const ROOMS = {
    house: [['living', 'kitchen', 'bath'], ['bedroom', 'bedroom', 'bath']],
    apartment: [['living', 'kitchen', 'bedroom', 'bath']],
    store: [['shop'], ['storage', 'office', 'storage']],
    office: [['reception', 'office', 'meeting'], ['office', 'meeting', 'office', 'storage']],
    police: [['reception', 'cells', 'lockers'], ['office', 'armory', 'office']],
    firehouse: [['bay'], ['bunks', 'kitchen', 'lockers']],
    courthouse: [['courtroom'], ['office', 'records', 'office']],
    cabin: [['living', 'kitchen', 'bedroom']], // round 11c
    ranger: [['reception', 'office', 'storage'], ['office', 'bunks']], // round 11c, step 2
    // round 11d (world generator 8): the small town's own buildings
    diner: [['diner'], ['storage', 'bedroom']], tavern: [['bar'], ['bedroom', 'bedroom', 'bath']], barber: [['barber'], ['bedroom', 'bath']],
    printshop: [['press'], ['storage', 'office']], sporting: [['shop'], ['storage', 'office']], general: [['shop'], ['storage', 'bedroom']],
    townhall: [['hall'], ['meeting', 'records', 'office']], depot: [['waiting'], ['office', 'storage']],
    boarding: [['living', 'kitchen', 'bath'], ['bedroom', 'bedroom', 'bedroom', 'bath']], victorian: [['living', 'kitchen', 'bath'], ['bedroom', 'bedroom', 'bath']],
    // round 11e (world generator 9): the medium city's homes, shops and services
    colonial: [['living', 'kitchen', 'bath'], ['bedroom', 'bedroom', 'bath']], ranch: [['living', 'kitchen', 'bedroom', 'bath']],
    duplex: [['living', 'kitchen', 'bath'], ['bedroom', 'bedroom', 'bath']], garden: [['living', 'kitchen', 'bedroom', 'bath']],
    grocery: [['aisles'], ['storage', 'office']], hardware: [['racks'], ['storage', 'office']], autoshop: [['garage'], ['office', 'storage']],
    library: [['stacks'], ['stacks', 'office']], vetclinic: [['reception', 'exam', 'exam'], ['office', 'storage']],
    school: [['classroom', 'classroom', 'office'], ['classroom', 'classroom', 'classroom']], recenter: [['gym'], ['meeting', 'office']],
    bait: [['shop'], ['living', 'bedroom', 'bath']], // round 11j: a country gas station's store, the owner's rooms above
    // round 11f (world generator 10): downtown
    brownstone: [['living', 'kitchen', 'bath'], ['bedroom', 'bedroom', 'bath']], projects: [['living', 'kitchen', 'bedroom', 'bath']], loft: [['living', 'kitchen', 'bedroom']],
    bodega: [['shop'], ['storage', 'bedroom']], department: [['dept'], ['dept'], ['storage', 'office']], bank: [['bank'], ['office', 'meeting', 'records']],
    pharmacy: [['aisles'], ['storage', 'office']], laundromat: [['laundry'], ['bedroom', 'bath']], pawn: [['pawn'], ['storage', 'office']],
    fastfood: [['diner'], ['storage', 'office']], drycleaner: [['cleaner'], ['storage', 'office']], hospital: [['reception', 'ward', 'ward'], ['ward', 'ward', 'office']],
  };
  T.USES = Object.keys(ROOMS);
  // round 11d: uses with a shop front and one open ground-floor room, and the room that floor is
  const SHOP8 = { store: 'shop', bait: 'shop', diner: 'diner', tavern: 'bar', barber: 'barber', printshop: 'press', sporting: 'shop', general: 'shop', grocery: 'aisles', hardware: 'racks', bodega: 'shop', department: 'dept', pharmacy: 'aisles', laundromat: 'laundry', pawn: 'pawn', fastfood: 'diner', drycleaner: 'cleaner' };
  const HALL8 = new Set(['firehouse', 'courthouse', 'townhall', 'depot', 'autoshop', 'library', 'recenter', 'bank']);
  let policeMat = null, fireMat = null;
  // round 11h (world generator 12): which buildings have a cellar, and what it is for
  const BASEMENTS = { brownstone: 'flat', bodega: 'store', general: 'store', department: 'store', tavern: 'cellar', hospital: 'morgue', library: 'archive', courthouse: 'archive', colonial: 'cellar', victorian: 'cellar', boarding: 'cellar', apartment: 'store' };
  let lotCtx = null; // round 11b: the zone and street a lot's building is for, while it is made
  let campBuild = false; // set while a camp's building is made (camps.js clears its yard itself)
  // round 11a, step 3: a few plain materials for fittings (ceramic, black plastic, picture canvases)
  let fitMats = null;
  const FM = () => fitMats || (fitMats = {
    white: new THREE.MeshStandardMaterial({ color: lc(0xe6e3dc), roughness: 0.25 }),
    black: new THREE.MeshStandardMaterial({ color: lc(0x141518), roughness: 0.4 }),
    leaf: new THREE.MeshStandardMaterial({ color: lc(0x4a4a28), roughness: 0.9 }),
    art: [0x6d4b3a, 0x34566b, 0x7a6a3c, 0x4f5f4a, 0x6a3a44].map(c => new THREE.MeshStandardMaterial({ color: lc(c), roughness: 0.85 })),
  });
  T.kit = function* (c, x, z, theta, Wb, Db, floors, use, r) { // round 11i: the helpers without the building
    const was = lotCtx; lotCtx = { kit: true, zone: 'bigcity', front: 'main', use, ruin: 0 };
    try { return yield* building(c, x, z, theta, Wb, Db, floors, 'brick', r, true); } finally { lotCtx = was; }
  };
  function* building(c, bx, bz, theta, Wb, Db, floors, style, r, city) {
    const Wd = W(), M = Wd.M, S = STYLE[style], FH = S.FH;
    let g = new Z.S.Group();
    // the ground floor sits above the highest ground under the footprint, so the terrain never pokes through a floor;
    // a concrete foundation fills down to the lowest ground and steps lead up to the doors
    const cth0 = Math.cos(theta), sth0 = Math.sin(theta);
    let hiG = -Infinity, loG = Infinity;
    for (let i = 0; i <= 4; i++) for (let k = 0; k <= 4; k++) { const lx = (i / 4 - 0.5) * (Wb + 0.4), lz = (k / 4 - 0.5) * (Db + 0.4), h = Wd.heightAt(bx + lx * cth0 + lz * sth0, bz - lx * sth0 + lz * cth0); hiG = Math.max(hiG, h); loG = Math.min(loG, h); }
    const base = hiG + 0.18;
    g.position.set(bx - c.ox, base, bz - c.oz); g.rotation.y = theta;
    const cth = Math.cos(theta), sth = Math.sin(theta);
    const toW = (lx, lz) => [bx + lx * cth + lz * sth, bz - lx * sth + lz * cth];
    const toL = (x, z) => { const dx = x - bx, dz = z - bz; return [dx * cth - dz * sth, dx * sth + dz * cth]; };
    const outMat = S.out === 'siding' ? (r() < 0.5 ? M.siding : M.sidingB) : M[S.out];
    const inMats = M.plaster;
    let ruin = r() < 0.55 ? (r() < 0.4 ? 2 : 1) : 0;
    const camp15 = campBuild && Wd.gen >= 15; if (camp15) ruin = 1;
    if (Wd.gen >= 6 && lotCtx && lotCtx.ruin != null) ruin = lotCtx.ruin; // round 11c: the country chooses (an abandoned homestead is a ruin)
    const hw = Wb / 2, hd = Db / 2;
    let porch = false, backDoorG = null;
    const rec = { x0: 0, x1: 0, z0: 0, z1: 0, base, floors, FH, toW, toL, theta, style, stairs: [], doors: [], wallSpots: [], rooms: [], key: c.key, hw, hd, ruin };
    Object.defineProperty(rec, 'outMat', { value: outMat }); Object.defineProperty(rec, 'holes', { value: [] }); /* windows, doors and breaches in the outside walls, for what climbs them (overgrow.js) */ if (camp15) rec.breaches = []; // round 11k: holes for the camp to close
    { const [ax, az] = toW(-hw, -hd), [bx2, bz2] = toW(hw, hd); rec.x0 = Math.min(ax, bx2); rec.x1 = Math.max(ax, bx2); rec.z0 = Math.min(az, bz2); rec.z1 = Math.max(az, bz2); }
    // round 11a, step 2 (world generator 3): what the building is for, from its own random stream
    const G3 = Wd.gen >= 3;
    let use = null;
    if (G3) {
      const ur = Z.rng(((bx * 7349) ^ (bz * 1291) ^ (floors * 97)) | 0);
      use = style === 'clapboard' ? Wd.wpick(ur, { house: 8, store: 1 })
        : city ? Wd.wpick(ur, { office: 3, apartment: 3, store: 2, police: 0.9, firehouse: 0.7, courthouse: 0.7 })
          : Wd.wpick(ur, { store: 4, apartment: 3, house: 1, police: 1, firehouse: 1 });
      if (Wd.gen >= 5 && lotCtx) {
        // round 11b: weighted by zone and by the street the building faces
        const z = lotCtx.zone, main = lotCtx.front === 'main';
        let tab = z === 'bigcity' ? { office: 4, apartment: 4, store: 3, police: 0.6, firehouse: 0.5, courthouse: 0.6 }
          : main ? (z === 'smalltown' ? { store: 6, office: 1, apartment: 1, police: 0.5, firehouse: 0.5, courthouse: 0.4 } : { store: 5, office: 2, apartment: 1, police: 0.6, firehouse: 0.6, courthouse: 0.3 })
            : { house: 10, apartment: z === 'city' ? 1.2 : 0.4 };
        if (Wd.gen >= 8 && z === 'smalltown') tab = main ? { store: 2, general: 1.4, diner: 1.4, tavern: 1.2, barber: 0.9, printshop: 0.6, sporting: 0.9, office: 0.8, apartment: 0.8, police: 0.5, firehouse: 0.5, townhall: 0.5 } : { house: 6, victorian: style === 'clapboard' && floors > 1 ? 3 : 0, boarding: floors > 1 ? 1 : 0, apartment: 0.4 };
        if (Wd.gen >= 8 && z === 'city' && main) tab = { store: 4, diner: 1, barber: 0.6, sporting: 0.8, office: 2, apartment: 1, police: 0.6, firehouse: 0.6, courthouse: 0.3 };
        if (Wd.gen >= 10 && z === 'bigcity') tab = { office: 3, apartment: 1.6, store: 0.8, bodega: 1, department: 0.5, bank: 0.7, pharmacy: 0.8, laundromat: 0.7, pawn: 0.6, fastfood: 0.9, hospital: Wb >= 10 ? 0.4 : 0, police: 0.5, firehouse: 0.4, brownstone: floors <= 4 ? 1.2 : 0, projects: floors >= 4 ? 0.7 : 0, loft: 0.8 };
        if (Wd.gen >= 9 && z === 'city') tab = main ? { store: 2, grocery: 1.2, hardware: 1, autoshop: 0.9, library: 0.5, vetclinic: 0.6, school: 0.4, recenter: 0.4, diner: 0.8, office: 1.4, police: 0.5, firehouse: 0.5 }
          : { house: 3, colonial: floors > 1 ? 2 : 0, ranch: floors === 1 ? 3 : 0.5, duplex: 1.5, garden: 1 };
        if (Wd.gen >= 13 && (z === 'bigcity' || (z === 'city' && main))) tab.drycleaner = 0.5; // round 11i
        use = Wd.wpick(ur, tab); rec.front = lotCtx.front; rec.zone = z;
        if (Wd.gen >= 6 && lotCtx.use) use = lotCtx.use; // round 11c: a country building knows what it is
      }
      if ((use === 'courthouse' || use === 'firehouse' || use === 'townhall' || use === 'autoshop' || use === 'recenter' || use === 'school' || use === 'bank') && Wb < 9) use = 'office';
      rec.use = use;
    }
    const fin = Z.Furn ? Z.Furn.finish(use || (style === 'clapboard' ? 'house' : city ? 'office' : 'store'), (bx * 5813) ^ (bz * 977)) : null; // polish 1: walls, floors and ceilings that suit the use
    const IN = Wd.gen >= 13 && Z.Interiors && (!campBuild || camp15) ? Z.Interiors : null; if (IN) rec.planned = {};
    c.cover.push([rec.x0 - 0.3, rec.x1 + 0.3, rec.z0 - 0.3, rec.z1 + 0.3]);

    const add = (geo, mat, x, y, z, ry = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    const colBox = (lx0, lx1, lz0, lz1, y0, y1, mat) => {
      const [ax, az] = toW(lx0, lz0), [bx2, bz2] = toW(lx1, lz1);
      return c.addCol({ t: 'b', x0: Math.min(ax, bx2), x1: Math.max(ax, bx2), z0: Math.min(az, bz2), z1: Math.max(az, bz2), y0: base + y0, y1: base + y1, mat });
    };
    const colFloor = (lx0, lx1, lz0, lz1, y) => {
      const [ax, az] = toW(lx0, lz0), [bx2, bz2] = toW(lx1, lz1);
      return c.addCol({ t: 'f', x0: Math.min(ax, bx2), x1: Math.max(ax, bx2), z0: Math.min(az, bz2), z1: Math.max(az, bz2), y: base + y, mat: 'stone' });
    };
    const matName = (m) => (m === M.brick || m === M.concrete ? 'stone' : 'wood');
    // round 11i: a tower (highrise.js) borrows this building's helpers and furnishes its floors with them, one at a time
    // and long after the block was built
    if (lotCtx && lotCtx.kit) {
      return {
        rec, base, lo: loG, toW, colBox, colFloor, FH, doorSteps, lootAt, FM,
        colCirc: (lx, lz, rad, y0, y1, mat) => { const [x, z] = toW(lx, lz); return c.addCol({ t: 'c', x, z, r: rad, y0: base + y0, y1: base + y1, mat }); },
        furnish: (grp2, rng, x0, x1, z0, z1, y, f, keep, kind) => { const g0 = g, r0 = r; g = grp2; r = rng; try { furnishRoom(x0, x1, z0, z1, y, f, 0, false, keep, kind); } finally { g = g0; r = r0; } },
        steps: (grp2, fn) => { const g0 = g; g = grp2; try { fn(); } finally { g = g0; } },
        // loose things and loot from a floor furnished late: hand them on once it is done
        capture: () => { const d0 = c.dyn.length, l0 = c.loot.length; return { finish: (tag) => { const dyn = c.dyn.splice(d0), loot = c.loot.splice(l0); if (Z.Physics) Z.Physics.addLoose(c, dyn); if (Z.Stations) Z.Stations.addFloorLoot(c, loot, tag); } }; },
        g,
      };
    }

    // A straight wall along local x (axis 'x', at z = k) or local z (axis 'z', at x = k), from a0 to a1,
    // with openings [{a, b, y0, y1}] cut out. Two skins: outside material on one face, plaster inside.
    const storey = (geo, v0) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) { const f = (i / 4) | 0; if (f !== 2 && f !== 3) uv.setY(i, uv.getY(i) + v0); } return geo; }, skinGeo = (m, w, h, d, dens, v0) => m._storey ? storey(Wd.boxGeo(w, h, d, 1 / FH), v0 / FH) : Wd.boxGeo(w, h, d, dens); // polish 1: a picture one storey high, from the floor up
    function wall(axis, k, a0, a1, y0, h, openings, mOut, mIn, outSign, holeChance = 0) {
      const ops = openings.slice().sort((p, q) => p.a - q.a);
      const pieces = [];
      let cur = a0;
      if (!rec.gaps) Object.defineProperty(rec, 'gaps', { value: [] }); for (const o of ops) rec.gaps.push([axis, k, o.a, o.b, y0 + o.y0, y0 + o.y1]); if (!rec.runs) Object.defineProperty(rec, 'runs', { value: [] }); rec.runs.push([axis, k, a0, a1, y0]);
      if (mOut !== mIn) for (const o of ops) rec.holes.push({ ax: axis, s: Math.sign(k), a: o.a, b: o.b, y0: y0 + o.y0, y1: y0 + o.y1, door: !o.win });
      for (const o of ops) { if (o.a > cur) pieces.push([cur, o.a, 0, h]); if (o.y0 > 0.01) pieces.push([o.a, o.b, 0, o.y0]); if (o.y1 < h - 0.01) pieces.push([o.a, o.b, o.y1, h]); cur = Math.max(cur, o.b); }
      if (cur < a1) pieces.push([cur, a1, 0, h]);
      for (const [p0, p1, q0, q1] of pieces) {
        const Ltot = p1 - p0, H2 = q1 - q0; if (Ltot < 0.02 || H2 < 0.02) continue;
        if (holeChance && r() < holeChance && Ltot > 0.6) { broken(axis, k, p0, p1, q0, q1, y0, mOut, mIn, outSign); if (rec.breaches && mOut !== mIn && H2 > 1.2) rec.breaches.push({ axis, k, p0, p1, y0: y0 + q0, y1: y0 + q1, sign: outSign, f: Math.round(y0 / FH) }); continue; } // ruined: a smashed-through section
        // localized breaching: BOTH exterior load-bearing walls (~3.85m bays) AND interior room partitions are 100% breachable!
        // Interior partitions use distance culling (cullDist: 48) so FPS stays sky-high while room-to-room wall breaching works everywhere!
        const isInterior = mOut === mIn;
        const makeLive = !!(Z.Destruct && c.keep && H2 > 1.05);
        const nBay = makeLive ? (isInterior ? 1 : Math.max(1, Math.round(Ltot / 3.85))) : 1;
        const bayL = Ltot / nBay;
        for (let bi = 0; bi < nBay; bi++) {
          const bp0 = p0 + bi * bayL, bp1 = bp0 + bayL, L = bayL;
          const mid = (bp0 + bp1) / 2, ym = y0 + (q0 + q1) / 2;
          const skins = isInterior ? [[mOut, 0, WT]] : [[mOut, outSign * WT / 4, WT / 2], [mIn, -outSign * WT / 4, WT / 2]];
          const panel = makeLive ? new Z.S.Group() : null;
          if (panel) {
            if (axis === 'x') panel.position.set(mid, ym, k); else panel.position.set(k, ym, mid);
            panel.userData.cullRadius = Math.max(L, H2) * 0.72;
            panel.userData.noFarShadow = true;
            if (isInterior) panel.userData.cullDist = 22;
            else panel.userData.lodMax = 45; // 3-Tier Building LOD: swap 80 breachable wall panels to 1-draw LOD shell beyond 45m!
            g.add(panel);
            c.keep.push(panel);
          }
          for (let si = 0; si < skins.length; si++) {
            const [m, off, th] = skins[si];
            const dens = m === M.brick ? 0.5 : m === M.concrete ? 0.33 : 0.45;
            if (panel) {
              const geo = axis === 'x' ? skinGeo(m, L, H2, th, dens, q0) : skinGeo(m, th, H2, L, dens, q0);
              const mesh = new Z.S.Mesh(geo, m);
              mesh.position.set(axis === 'x' ? 0 : off, 0, axis === 'x' ? off : 0);
              // Only outer skin casts near sun shadow; inner plaster skin skips drawing beyond 24m!
              mesh.castShadow = !isInterior && si === 0;
              mesh.receiveShadow = true;
              mesh.userData.noFarShadow = true;
              if (!isInterior && si === 1) mesh.userData.cullDist = 24;
              panel.add(mesh);
            } else {
              const geo = axis === 'x' ? skinGeo(m, L, H2, th, dens, q0) : skinGeo(m, th, H2, L, dens, q0);
              if (axis === 'x') add(geo, m, mid, ym, k + off);
              else add(geo, m, k + off, ym, mid);
            }
          }
          const col = axis === 'x'
            ? colBox(bp0, bp1, k - WT / 2, k + WT / 2, y0 + q0, y0 + q1, matName(mOut))
            : colBox(k - WT / 2, k + WT / 2, bp0, bp1, y0 + q0, y0 + q1, matName(mOut));
          if (!panel && col && Z.Frac && c.keep && L > 0.2 && H2 > 0.08) { // the low bits of wall over and under windows and doors: part of the block's joined shapes until something near them breaks (fracture.js)
            const [wx, wz] = axis === 'x' ? toW(mid, k) : toW(k, mid), yaw = theta + (axis === 'z' ? Math.PI / 2 : 0); if (!rec.bits) Object.defineProperty(rec, 'bits', { value: [] });
            const bit = { x: wx, y: base + y0 + q0, z: wz, w: L, h: H2, col, f: Math.round(y0 / FH), lift: q0 > 0.3, chunk: c, theta, skins, make: () => skins.map(([m, off, th]) => { const dn = m === M.brick ? 0.5 : m === M.concrete ? 0.33 : 0.45, me = new Z.S.Mesh(axis === 'x' ? skinGeo(m, L, H2, th, dn, q0) : skinGeo(m, th, H2, L, dn, q0), m); me.position.set(axis === 'x' ? 0 : off, 0, axis === 'x' ? off : 0); me.castShadow = me.receiveShadow = true; return me; }),
              reg: { kind: isInterior ? 'wallInterior' : (mOut === M.concrete ? 'wallConcrete' : mOut === M.brick ? 'wallBrick' : 'wallWood'), mat: matName(mOut), visualMat: mOut, loadBearing: false, building: rec, d: WT, yaw } };
            rec.bits.push(bit); Object.defineProperty(col, 'bit', { value: bit, writable: true });
          }
          if (panel && col) {
            const [wx, wz] = axis === 'x' ? toW(mid, k) : toW(k, mid);
            const wKind = isInterior ? 'wallInterior' : (mOut === M.concrete ? 'wallConcrete' : mOut === M.brick ? 'wallBrick' : 'wallWood');
            const wallYaw = theta + (axis === 'z' ? Math.PI / 2 : 0);
            Z.Destruct.register({
              kind: wKind, mat: matName(mOut), visualMat: mOut, loadBearing: !isInterior,
              floor: Math.round(y0 / FH), building: rec,
              x: wx, y: base + y0 + q0, z: wz, w: L, h: H2, d: WT, yaw: wallYaw,
              mesh: panel, col, chunk: c,
            });
          }
        }
        // full-height ground-floor outside wall panels: spots for chalked wall-buys
        if (y0 === 0 && mOut === outMat && q0 < 0.01 && q1 > h - 0.01 && Ltot >= 1.3) {
          const mid = (p0 + p1) / 2;
          if (axis === 'x') rec.wallSpots.push({ lx: mid, lz: k + outSign * (WT / 2 + 0.015), nx: 0, nz: outSign, L: Ltot });
          else rec.wallSpots.push({ lx: k + outSign * (WT / 2 + 0.015), lz: mid, nx: outSign, nz: 0, L: Ltot });
        }
      }
      // Architectural exterior window sills, stone/timber lintel headers & vertical jamb frames (baked into chunk statics!)
      if (mOut === outMat && ops.length) {
        const trimM = style === 'clapboard' ? M.wood : M.concrete;
        const frameM = style === 'clapboard' ? M.wood : M.iron;
        const proj = outSign * (WT * 0.5 + 0.045);
        for (const o of ops) {
          const omid = (o.a + o.b) * 0.5, ow = o.b - o.a, oh = o.y1 - o.y0;
          if (o.win) {
            // Protruding window sill + stone/timber lintel + side jambs + central mullion cross
            if (axis === 'x') {
              add(Wd.boxGeo(ow + 0.22, 0.09, 0.14, 0.8), trimM, omid, y0 + o.y0 - 0.04, k + proj);
              add(Wd.boxGeo(ow + 0.24, 0.12, 0.12, 0.8), trimM, omid, y0 + o.y1 + 0.05, k + proj * 0.85);
              add(Wd.boxGeo(0.06, oh, WT + 0.05, 1), frameM, o.a + 0.03, y0 + (o.y0 + o.y1) * 0.5, k);
              add(Wd.boxGeo(0.06, oh, WT + 0.05, 1), frameM, o.b - 0.03, y0 + (o.y0 + o.y1) * 0.5, k);
              if (ow < 2.2) add(Wd.boxGeo(ow - 0.08, 0.04, 0.05, 1), frameM, omid, y0 + (o.y0 + o.y1) * 0.52, k);
            } else {
              add(Wd.boxGeo(0.14, 0.09, ow + 0.22, 0.8), trimM, k + proj, y0 + o.y0 - 0.04, omid);
              add(Wd.boxGeo(0.12, 0.12, ow + 0.24, 0.8), trimM, k + proj * 0.85, y0 + o.y1 + 0.05, omid);
              add(Wd.boxGeo(WT + 0.05, oh, 0.06, 1), frameM, k, y0 + (o.y0 + o.y1) * 0.5, o.a + 0.03);
              add(Wd.boxGeo(WT + 0.05, oh, 0.06, 1), frameM, k, y0 + (o.y0 + o.y1) * 0.5, o.b - 0.03);
              if (ow < 2.2) add(Wd.boxGeo(0.05, 0.04, ow - 0.08, 1), frameM, k, y0 + (o.y0 + o.y1) * 0.52, omid);
            }
          } else {
            // Exterior doorway casing & transom header
            if (axis === 'x') {
              add(Wd.boxGeo(ow + 0.24, 0.14, 0.14, 0.8), trimM, omid, y0 + o.y1 + 0.06, k + proj * 0.85);
              add(Wd.boxGeo(0.08, oh, WT + 0.06, 1), frameM, o.a + 0.04, y0 + oh * 0.5, k);
              add(Wd.boxGeo(0.08, oh, WT + 0.06, 1), frameM, o.b - 0.04, y0 + oh * 0.5, k);
            } else {
              add(Wd.boxGeo(0.14, 0.14, ow + 0.24, 0.8), trimM, k + proj * 0.85, y0 + o.y1 + 0.06, omid);
              add(Wd.boxGeo(WT + 0.06, oh, 0.08, 1), frameM, k, y0 + oh * 0.5, o.a + 0.04);
              add(Wd.boxGeo(WT + 0.06, oh, 0.08, 1), frameM, k, y0 + oh * 0.5, o.b - 0.04);
            }
          }
        }
      }
    }
    // A smashed section of wall: a jagged stub along the bottom, ragged ends that meet the whole wall on each side,
    // the lintel band left hanging over the gap on tall pieces, and broken chunks of the wall heaped on both sides.
    function broken(axis, k, p0, p1, q0, q1, y0, mOut, mIn, outSign) {
      const L = p1 - p0, H2 = q1 - q0, n = Math.max(3, Math.round(L / 0.22));
      const cw = L / n, skins = mOut === mIn ? [[mOut, 0, WT]] : [[mOut, outSign * WT / 4, WT / 2], [mIn, -outSign * WT / 4, WT / 2]];
      const band = H2 > 1.6 && r() < 0.7 ? 0.25 + r() * 0.3 : 0;
      let h = H2 * (0.15 + r() * 0.3); const torn = []; rec.gaps.push([axis, k, p0, p1, y0 + q0 + H2 * 0.3, y0 + q1]); if (mOut !== mIn) rec.holes.push({ ax: axis, s: Math.sign(k), a: p0, b: p1, y0: y0 + q0 + H2 * 0.3, y1: y0 + q1, door: true });
      for (let i = 0; i < n; i++) {
        const edge = Math.min(i, n - 1 - i);               // the ends stay tall so the break reads as torn, not cut
        h = clamp(h + (r() - 0.5) * H2 * 0.25, Math.min(H2, 0.25), Math.max(H2 * 0.55, Math.min(H2, 0.25)));
        const hc = edge === 0 ? H2 * (0.6 + r() * 0.35) : edge === 1 ? Math.max(h, H2 * (0.3 + r() * 0.3)) : h;
        const a = p0 + i * cw, m = a + cw / 2, ym = y0 + q0 + hc / 2; torn.push([a, cw, hc]);
        for (const [mat, off, th] of skins) {
          const tw = th * (0.7 + r() * 0.3); // a slightly thinner, crumbled skin at the break
          if (axis === 'x') add(skinGeo(mat, cw + 0.005, hc, tw, 0.5, q0), mat, m, ym, k + off);
          else add(skinGeo(mat, tw, hc, cw + 0.005, 0.5, q0), mat, k + off, ym, m);
        }
        if (axis === 'x') colBox(a, a + cw, k - WT / 2, k + WT / 2, y0 + q0, y0 + q0 + hc, matName(mOut));
        else colBox(k - WT / 2, k + WT / 2, a, a + cw, y0 + q0, y0 + q0 + hc, matName(mOut));
      }
      if (band) {
        const mid = (p0 + p1) / 2, ym = y0 + q1 - band / 2;
        for (const [mat, off, th] of skins) {
          if (axis === 'x') add(skinGeo(mat, L, band, th, 0.5, q1 - band), mat, mid, ym, k + off);
          else add(skinGeo(mat, th, band, L, 0.5, q1 - band), mat, k + off, ym, mid);
        }
        // a few torn pieces hanging from the lintel
        for (let i = 0; i < 3; i++) { const a = p0 + (0.15 + r() * 0.7) * L, hh = 0.1 + r() * 0.35; if (axis === 'x') add(Wd.boxGeo(0.12 + r() * 0.2, hh, WT * 0.8, 0.5), mOut, a, ym - band / 2 - hh / 2, k); else add(Wd.boxGeo(WT * 0.8, hh, 0.12 + r() * 0.2, 0.5), mOut, k, ym - band / 2 - hh / 2, a); }
        if (axis === 'x') colBox(p0, p1, k - WT / 2, k + WT / 2, y0 + q1 - band, y0 + q1, matName(mOut));
        else colBox(k - WT / 2, k + WT / 2, p0, p1, y0 + q1 - band, y0 + q1, matName(mOut));
      }
      // loose bricks, splintered boards or bent bars along the break (rocks.js); no colliders, no draws from the world's numbers
      if (!Wd.plainBreaks) for (const o of Z.Rocks.tornWall(mOut, torn, WT, band ? H2 - band : null, ((bx + p0) * 131.7 + (bz + k) * 977.3 + y0 * 57) | 0)) { const h = new Z.S.Group(); h.position.set(axis === 'x' ? 0 : k, y0 + q0, axis === 'x' ? k : 0); h.rotation.y = axis === 'x' ? 0 : -Math.PI / 2; h.add(o); g.add(h); }
      // debris from the missing wall, lying on the floor on both sides
      const dm = mOut === M.brick ? M.brick : M.concrete;
      for (let i = 0, nd = 4 + ((r() * 4) | 0); i < nd; i++) {
        // inside the debris lands on this floor; outside only at street level (upper-floor debris fell to the ground)
        const out = y0 === 0 && r() < 0.5, sx = 0.12 + r() * 0.3, sy = 0.06 + r() * 0.14, sz = 0.1 + r() * 0.25;
        const side = (out ? outSign : -outSign) * (WT / 2 + 0.1 + r() * 0.6);
        const a = p0 + 0.1 + r() * (L - 0.2), rot = r() * 3;
        const yy = (out ? Math.min(-0.05, Wd.heightAt(...(axis === 'x' ? toW(a, k + side) : toW(k + side, a))) - base) : y0 + 0.06) + sy / 2 - 0.01; // (out there it lies on the ground, not at the height of the floor)
        const m = axis === 'x' ? add(Wd.boxGeo(sx, sy, sz, 1), i % 3 ? dm : mIn, a, yy, k + side, rot) : add(Wd.boxGeo(sx, sy, sz, 1), i % 3 ? dm : mIn, k + side, yy, a, rot);
        m.rotation.x = (r() - 0.5) * 0.3; m.rotation.z = (r() - 0.5) * 0.3; m.position.y -= 0.02; m.userData.debris = true;
        if (multi && y0 > 0.5 && !Wd.plainBreaks && m.position.x > hx0 - 0.1 && m.position.z > zr0 - 0.1 && m.position.z < zr1 + 0.1) g.remove(m); // (over the stairs it fell on down)
      }
    }
    function slab(lx0, lx1, lz0, lz1, y, topMat, ceilMat, floorIdx = 0) {
      const under = M.ceiling && !(ceilMat === M.wood || ceilMat === M.crate) ? (fin ? fin.ceiling : M.ceiling) : ceilMat; // what you see looking up
      const w = lx1 - lx0, d = lz1 - lz0, cx = (lx0 + lx1) / 2, cz = (lz0 + lz1) / 2;
      if (w < 0.05 || d < 0.05) return;
      const fCol = colFloor(lx0, lx1, lz0, lz1, y); if (Z.Ground) fCol.walk = Z.Ground.nameOf(topMat);
      if (floorIdx > 0 && Z.Destruct && c.keep) {
        const sg = new Z.S.Group();
        sg.position.set(cx, y, cz);
        const top = new Z.S.Mesh(Wd.boxGeo(w, 0.05, d, 0.5), topMat); top.position.y = -0.025; top.castShadow = true; top.receiveShadow = true;
        const bot = new Z.S.Mesh(Wd.boxGeo(w, 0.2, d, 0.3), under); bot.position.y = -0.15; bot.castShadow = false; bot.receiveShadow = true;
        sg.add(top, bot);
        sg.userData.cullRadius = Math.hypot(w, d) * 0.55;
        g.add(sg); c.keep.push(sg);
        const [wx, wz] = toW(cx, cz);
        Z.Destruct.register({
          kind: 'roof', name: floorIdx >= floors ? 'Roof Slab' : 'Upper Floor',
          mat: ceilMat === M.concrete ? 'stone' : 'wood', visualMat: topMat,
          floor: floorIdx, building: rec, x: wx, y: base + y - 0.15, z: wz, w, h: 0.26, d,
          mesh: sg, col: fCol, chunk: c,
        });
      } else {
        add(Wd.boxGeo(w, 0.05, d, 0.5), topMat, cx, y - 0.025, cz);
        add(Wd.boxGeo(w, 0.2, d, 0.3), under, cx, y - 0.15, cz);
      }
    }
    // round 11i: sheets of ply screwed over the windows of empty flats
    function boardUp(ops, k, y) {
      const q = Z.rng(((bx * 977) ^ (bz * 3331) ^ (y * 57) ^ (k > 0 ? 9 : 0)) | 0);
      for (const o of ops) if (o.win && q() < 0.3) { const m = add(Wd.boxGeo(o.b - o.a + 0.16, o.y1 - o.y0 + 0.16, 0.04, 0.7), M.crate, (o.a + o.b) / 2, y + (o.y0 + o.y1) / 2, k); m.castShadow = false; colBox(o.a, o.b, k - 0.03, k + 0.03, y + o.y0, y + o.y1, 'wood'); rec.boarded = (rec.boarded || 0) + 1; }
    }
    function windowsFor(a0, a1, doorList) {
      const ops = [];
      const n = Math.floor((a1 - a0) / 2.6);
      for (let i = 0; i < n; i++) {
        const cpos = a0 + (i + 0.5) * (a1 - a0) / n;
        if (doorList.some(d => Math.abs(d - cpos) < 1.5)) continue;
        ops.push({ a: cpos - 0.6, b: cpos + 0.6, y0: 0.9, y1: 2.15, win: true });
      }
      return ops;
    }

    if (G3 && (use === 'police' || use === 'firehouse')) {
      // round 11a: a coloured band across the front at the top of the ground floor
      if (!policeMat) { policeMat = new THREE.MeshStandardMaterial({ color: lc(0x1d3f8a), roughness: 0.55 }); fireMat = new THREE.MeshStandardMaterial({ color: lc(0x9a1d16), roughness: 0.5 }); }
      add(Wd.boxGeo(Wb + 0.04, 0.32, 0.04, 1), use === 'police' ? policeMat : fireMat, 0, Math.min(2.75, FH - 0.3), -hd - 0.03);
    }
    if (G3 && use === 'courthouse') {
      // a portico: columns along the front under a slab, wide steps between them
      const nCol = 4, span = Wb - 1.6;
      for (let i = 0; i < nCol; i++) {
        const lx = -span / 2 + (i / (nCol - 1)) * span;
        if (Math.abs(lx - (hw - WT - 1.4)) < 1.1) continue; // keep the door clear
        add(Z.Geo.cylinder(0.24, 0.28, FH + 1.0, 14), M.concrete, lx, (FH + 1.0) / 2 - 0.8, -hd - 0.5);
        const [cx2, cz2] = toW(lx, -hd - 0.5);
        c.addCol({ t: 'c', x: cx2, z: cz2, r: 0.28, y0: base - 0.8, y1: base + FH + 0.2, mat: 'stone' });
      }
      add(Wd.boxGeo(Wb + 0.4, 0.35, 1.2, 0.33), M.concrete, 0, FH + 0.35, -hd - 0.55);
    }
    // round 11h (world generator 12): a cellar, for the kinds of building that had one
    let bsm = null;
    if (Wd.gen >= 12 && Z.Under && !campBuild && Db >= 8.4 && Wb >= 6.6 && ruin < 3) {
      const farm = use === 'house' && c.country && c.country.kind === 'farm', bk = farm ? 'root' : BASEMENTS[use];
      const br = Z.rng(((bx * 5413) ^ (bz * 8737) ^ 0x11b) | 0), rv = Wd.riverInfo(bx, bz);
      if (bk && rv.dist > rv.hw + Math.max(hw, hd) + 5 && br() < (use === 'colonial' || use === 'apartment' ? 0.6 : 1)) bsm = { kind: bk, r: br, storm: use === 'victorian' || farm, BH: 2.95 };
    }
    // foundation plinth hides any slope under the building (with solid concrete box collider so nothing clips underneath!)
    // round 11i: an auto shop's oil pit, let into the floor of its bay: the foundation goes round it
    const pit = Wd.gen >= 13 && Z.Interiors && Z.Under && !campBuild && !bsm && use === 'autoshop' && Db >= 8 ? (() => { const m = (-hw + 0.61 + Math.min((hw - 0.26 - 1.4) - 1.0, -hw + 4.3)) / 2; return [m - 0.45, m + 0.45, -2.6, Math.min(3.6, hd - 1.3)]; })() : null;
    if (pit) {
      rec.pit = pit; const D = 1.35, lo = Math.min(-D, loG - base) - 0.5, [px0, px1, pz0, pz1] = pit, K = Z.Under.kit(c, 'pit');
      for (const [a, b, p, q] of [[-hw - 0.1, px0, -hd - 0.1, hd + 0.1], [px1, hw + 0.1, -hd - 0.1, hd + 0.1], [px0, px1, -hd - 0.1, pz0], [px0, px1, pz1, hd + 0.1]]) { add(Wd.boxGeo(b - a, -0.05 - lo, q - p, 0.33), M.concrete, (a + b) / 2, (lo - 0.05) / 2, (p + q) / 2); colBox(a, b, p, q, lo, 0.02, 'stone'); }
      const [ax, az] = toW(px0, pz0), [ex, ez] = toW(px1, pz1), x0 = Math.min(ax, ex), x1 = Math.max(ax, ex), z0 = Math.min(az, ez), z1 = Math.max(az, ez);
      c.cuts.push([x0, x1, z0, z1]); K.cave(x0, x1, z0, z1, base - D, base + 0.06, true); K.box(x0, x1, base - D - 0.2, base - D, z0, z1, M.concrete, 0.4); K.floor(x0, x1, z0, z1, base - D);
      const zAx = Math.abs(cth) > 0.5, mid = (px0 + px1) / 2, [ka, kb] = toW(mid, pz1), [fa, fb] = toW(mid, pz1 - 1.75); K.stairs(zAx ? 'z' : 'x', zAx ? ka : kb, px1 - px0, zAx ? kb : ka, zAx ? fb : fa, base + 0.06, base - D, M.concrete, { foot: base - D - 0.05, walled: true });
      const nd = (lx, lz, yy, e) => { const [x, z] = toW(lx, lz); return K.node(x, base + yy, z, e); }; K.link(nd(mid, pz1 + 0.6, 0.06, true), nd(mid, pz1 - 2.1, -D), nd(mid, pz0 + 0.4, -D));
      K.mesh(Z.Geo.cylinder(0.24, 0.3, 0.4, 12), M.rubber, ...((q) => [q[0], base - D + 0.2, q[1]])(toW(mid, pz0 + 0.4))); { const [lx, lz] = toW(mid, 0); K.loot(lx, base - D + 0.05, lz, 1); }
      const [mx, mz] = toW(0, 0); K.done({ near: [[mx, mz, 15]] });
    }
    if (!bsm && !pit) { const ph = base - loG + 0.5; add(Wd.boxGeo(Wb + 0.2, ph, Db + 0.2, 0.33), M.concrete, 0, -0.05 - ph / 2, 0); colBox(-hw - 0.1, hw + 0.1, -hd - 0.1, hd + 0.1, -0.05 - ph, 0.02, 'stone'); }
    // steps from the ground up to a door sill: concrete treads and a ramp collider, when the drop is more than a step
    // Steps from the ground up to a sill at local height top0 on the wall face at local z = out * from:
    // concrete treads down to the ground plus a ramp collider, when the drop is more than one step.
    function doorSteps(lx, out, width, from = hd, top0 = 0.06) {
      const g0 = Math.min(Wd.heightAt(...toW(lx, out * (from + 0.3))), Wd.heightAt(...toW(lx, out * (from + 1.2))));
      const drop = base + top0 - g0;
      if (drop < 0.22) return;
      const n = Math.ceil(drop / 0.18), tread = 0.3, len = n * tread, bot = top0 - drop - 0.3;
      for (let i = 0; i < n; i++) { const tt = top0 - drop * (i + 1) / (n + 1); add(Wd.boxGeo(width, tt - bot, tread + 0.01, 0.6), M.concrete, lx, (tt + bot) / 2, out * (from + tread * (i + 0.5))); }
      const [ax, az] = toW(lx - width / 2, out * from), [ex, ez] = toW(lx + width / 2, out * (from + len));
      const axis = Math.abs(Math.cos(theta)) > 0.5 ? 'z' : 'x';
      const [hx2, hz2] = toW(lx, out * from), [lx2, lz2] = toW(lx, out * (from + len));
      const dir = (axis === 'x' ? hx2 - lx2 : hz2 - lz2) > 0 ? 1 : -1;
      c.addCol({ t: 'r', x0: Math.min(ax, ex), x1: Math.max(ax, ex), z0: Math.min(az, ez), z1: Math.max(az, ez), axis, dir, ya: base + top0 - drop * n / (n + 1), yb: base + top0 });
    }
    // stair hall strip on the +x side; rooms on the -x side
    const multi = floors > 1;
    const hx0 = hw - WT - 2.8, hx1 = hw - WT;       // hall/stair strip
    const zs = hd - WT - 8.2;                         // stairwell start
    const zr0 = zs + 1.4, zr1 = zs + 6.8;             // ramp section
    const xm = hx0 + 1.4;                             // lane divider
    const frontDoorX = (hx0 + hx1) / 2;
    if (bsm) basement();
    const duplex2 = Wd.gen >= 9 && use === 'duplex' && Wb > 7.2 ? -hw + WT + 1.0 : null;
    if (Wd.gen >= 9 && use === 'colonial') {
      // round 11e: a columned portico over the front door
      for (const sd of [-1, 1]) { add(Z.Geo.cylinder(0.14, 0.17, 2.9, 12), M.paintW, frontDoorX + sd * 1.05, 1.45, -hd - 1.25); const [qx, qz] = toW(frontDoorX + sd * 1.05, -hd - 1.25); c.addCol({ t: 'c', x: qx, z: qz, r: 0.17, y0: base - 0.3, y1: base + 2.9, mat: 'wood' }); }
      add(Wd.boxGeo(2.8, 0.25, 1.7, 1), M.paintW, frontDoorX, 3.0, -hd - 0.8);
      const ped = Z.Geo.path(); ped.moveTo(-1.4, 0); ped.lineTo(1.4, 0); ped.lineTo(0, 0.7); ped.lineTo(-1.4, 0);
      const pg = Z.Geo.extrude(ped, { depth: 0.12, bevelEnabled: false }); add(pg, M.paintW, frontDoorX, 3.12, -hd - 1.6);
      for (const sd of [-1, 1]) add(Wd.boxGeo(0.7, 1.2, 0.05, 1), M.wood, sd * (hw - 0.9), FH + 1.5, -hd - 0.05); // shutters, upstairs
    }
    if (Wd.gen >= 8 && SHOP8[use] && use !== 'store') {
      // round 11d: a painted board over the shop front and a blade sign out over the sidewalk (no names: blank boards)
      const sm = M.cars[(Math.abs((bx * 13 + bz * 7) | 0)) % 4], sy = Math.min(FH - 0.25, 2.85);
      add(Wd.boxGeo(Math.min(Wb - 1.2, 6.5), 0.5, 0.08, 1), sm, 0, sy, -hd - 0.06);
      add(Wd.boxGeo(Math.min(Wb - 1.4, 6.2), 0.3, 0.02, 1), M.paintW, 0, sy, -hd - 0.11);
      add(Wd.boxGeo(0.06, 0.06, 1.0, 1), M.iron, hw - 0.5, sy + 0.45, -hd - 0.5);
      add(Wd.boxGeo(0.05, 0.6, 0.8, 1), sm, hw - 0.5, sy + 0.05, -hd - 0.62);
      if (use === 'barber') { const pole = add(Z.Geo.cylinder(0.08, 0.08, 0.8, 10), M.paintW, frontDoorX + 0.95, 1.8, -hd - 0.12); pole.castShadow = false; add(Z.Geo.cylinder(0.085, 0.085, 0.12, 10), M.cars[0], frontDoorX + 0.95, 1.8, -hd - 0.12); }
    }
    if (Wd.gen >= 8 && use === 'victorian') {
      // round 11d: a round corner tower with a candle-snuffer roof on the side of a Victorian house
      const wp = lotCtx && lotCtx.wrap, tb = wp ? 2.85 : 0, th2 = FH * floors + 0.8, tx = (wp || 1) * (hw + (wp ? 0.8 : 0.95)), tz = -hd + 1.5; // (over a porch that wraps round, it stands on the porch roof)
      add(Z.Geo.cylinder(1.0, 1.0, th2 - tb, 14), outMat, tx, (tb + th2) / 2, tz);
      add(Z.Geo.cone(1.25, 2.2, 14), M.roof, tx, th2 + 1.1, tz);
      for (let k = wp ? 1 : 0; k < floors; k++) for (const q of [-1, 0, 1]) { // three sash windows, each on its own flat side of the tower, in a painted frame
        const s = wp || 1, a = q * Math.PI / 7, at = (d) => [tx + s * Math.cos(a) * d, tz + Math.sin(a) * d], put = (w, h, t, m, d, y) => { const [x, z] = at(d), o = add(Wd.boxGeo(t, h, w, 1), m, x, y, z); o.rotation.y = -a * s; o.castShadow = false; }, y = FH * k + 1.6; put(0.4, 1.2, 0.04, M.paintW, 0.972, y); put(0.3, 0.5, 0.05, M.glass, 0.975, y + 0.28); put(0.3, 0.5, 0.05, M.glass, 0.975, y - 0.28); put(0.44, 0.06, 0.12, M.paintW, 0.985, y - 0.62); }
      const [twx, twz] = toW(tx, tz); c.addCol({ t: 'c', x: twx, z: twz, r: 1.0, y0: base + (tb || -0.3), y1: base + th2, mat: 'wood' });
      add(Wd.boxGeo(Wb + 0.3, 0.12, 0.12, 1), M.paintW, 0, FH * floors - 0.1, -hd - 0.08); // a painted trim board under the eaves
    }
    if (Wd.gen >= 10 && (use === 'brownstone' || use === 'projects' || use === 'loft' || use === 'hospital' || use === 'bank')) {
      // round 11f: the outsides of downtown buildings
      const top = FH * floors;
      if (use === 'brownstone') {
        // a heavy cornice, stone lintels over the upper windows, iron railings either side of the front steps
        add(Wd.boxGeo(Wb + 0.5, 0.35, 0.45, 1), M.concrete, 0, top - 0.2, -hd - 0.18);
        for (let k = 1; k < floors; k++) add(Wd.boxGeo(Wb - 0.6, 0.1, 0.12, 1), M.concrete, 0, FH * k + 2.25, -hd - 0.07);
        for (const sd of [-1, 1]) add(Wd.boxGeo(0.04, 0.9, 1.0, 1), M.iron, frontDoorX + sd * 0.8, 0.5, -hd - 0.6);
      } else if (use === 'projects') {
        // plain concrete bands at each floor and a rooftop water tank
        for (let k = 1; k <= floors; k++) add(Wd.boxGeo(Wb + 0.12, 0.18, Db + 0.12, 1), M.concrete, 0, FH * k - 0.05, 0);
        add(Z.Geo.cylinder(1.0, 1.0, 1.8, 12), M.wood, hw - 1.6, top + 1.25, hd - 1.6);
        for (const a of [0, 1, 2, 3]) add(Wd.boxGeo(0.1, 0.4, 0.1, 1), M.iron, hw - 1.6 + (a & 1 ? 0.6 : -0.6), top + 0.2, hd - 1.6 + (a & 2 ? 0.6 : -0.6));
      } else if (use === 'loft' && Wd.gen < 13) {
        // a steel fire escape down the front, landing at each upper floor
        for (let k = 1; k < floors; k++) {
          add(Wd.boxGeo(2.6, 0.05, 0.9, 1), M.iron, -hw + 2.2, FH * k + 0.05, -hd - 0.5);
          add(Wd.boxGeo(2.6, 0.9, 0.03, 1), M.iron, -hw + 2.2, FH * k + 0.5, -hd - 0.94);
          const st = add(Wd.boxGeo(0.6, 0.04, Math.hypot(FH, 2.2), 1), M.iron, -hw + 2.2, FH * k - FH / 2 + 0.05, -hd - 0.5); st.rotation.set(0, Math.PI / 2, Math.atan2(FH, 2.2) * (k & 1 ? 1 : -1));
        }
      } else if (use === 'hospital') {
        // a canopy over the entrance on two posts, a red cross board above it
        add(Wd.boxGeo(3.4, 0.18, 2.2, 1), M.concrete, frontDoorX, 2.75, -hd - 1.1);
        for (const sd of [-1, 1]) { add(Wd.boxGeo(0.16, 2.7, 0.16, 1), M.steel, frontDoorX + sd * 1.5, 1.35, -hd - 2.0); const [px, pz] = toW(frontDoorX + sd * 1.5, -hd - 2.0); c.addCol({ t: 'c', x: px, z: pz, r: 0.12, y0: base - 0.2, y1: base + 2.7, mat: 'metal' }); }
        add(Wd.boxGeo(1.3, 1.3, 0.08, 1), M.paintW, 0, top - 1.0, -hd - 0.06);
        add(Wd.boxGeo(0.9, 0.28, 0.02, 1), M.cars[0], 0, top - 1.0, -hd - 0.11); add(Wd.boxGeo(0.28, 0.9, 0.02, 1), M.cars[0], 0, top - 1.0, -hd - 0.11);
      } else {
        // a bank: four columns across the front and a pediment band over them
        for (let k = 0; k < 4; k++) { const px = -hw + 1.0 + k * (Wb - 2.0) / 3; if (Math.abs(px - frontDoorX) < 1.0) continue; add(Z.Geo.cylinder(0.26, 0.3, FH - 0.2, 12), M.paintW, px, (FH - 0.2) / 2, -hd - 0.45); const [qx, qz] = toW(px, -hd - 0.45); c.addCol({ t: 'c', x: qx, z: qz, r: 0.3, y0: base - 0.2, y1: base + FH, mat: 'stone' }); }
        add(Wd.boxGeo(Wb + 0.2, 0.5, 0.9, 1), M.paintW, 0, FH - 0.05, -hd - 0.4);
      }
    }
    // round 11i (world generator 13): the stairs of a tall flat-roofed downtown building go on up to a hut on its roof, and
    // brick ones have a steel fire escape down the back into the alley, with a door onto it from every floor
    const roofUp = Wd.gen >= 13 && multi && S.roof === 'flat' && (rec.zone === 'bigcity' || camp15) && floors >= 2 && ruin < 2;
    const FE = (() => {
      if (!(Wd.gen >= 13 && S.roof === 'flat' && rec.zone === 'bigcity' && floors >= 3 && (style === 'brick' || use === 'projects' || use === 'loft' || use === 'apartment') && hw - WT - 2.8 + hw > 6.0)) return null;
      const xa = -hw + 0.45, xb = Math.min(xa + 6.0, hx0 - 0.15), at = (k) => (k & 1 ? xb - 0.55 : xa + 0.55); // the landing at floor k
      return { xa, xb, at, x0: xa + 1.1, x1: xb - 1.1 };
    })();
    if (FE) rec.escape = FE;
    // round 11i: the insides of shops and services come from interiors.js, some with their own way in: a police garage with
    // a bay door, an alley door behind a kitchen or a bar, a loading dock behind the big shops, an escalator, an oil pit
    const motor = !!IN && (use === 'police' || (use === 'townhall' && Wd.gen >= 14)) && floors > 1 && Db >= 10 && hx0 + hw > 5.6; if (motor) rec.motor = true;
    const dock = IN && (use === 'department' || use === 'grocery' || use === 'hardware') && hx0 + hw > 5.4 ? [hx0 - 2.7, hx0 - 0.6] : null;
    if (IN && use === 'department' && floors > 1 && hx0 + hw > 5.4) { const z1 = hd - WT - 1.7; rec.esc = { x0: -hw + WT + 0.12, x1: -hw + WT + 1.37, z0: z1 - 5.7, z1 }; }
    const floorMats = fin ? fin.floors : [M.floor, M.tile, M.carpet, M.floor], groundMat = fin ? fin.ground : M.tile;
    for (let f = 0; f < floors; f++) {
      const y = f * FH;
      const fm = floorMats[(r() * floorMats.length) | 0];
      // floor slab (with the stair hole on upper floors; upper slabs collapse with building!)
      if (f === 0 && bsm) { // the way down to the cellar, beside the stairs up
        const tm = city ? groundMat : fm;
        slab(-hw, xm, -hd, hd, y + 0.06, tm, M.concrete, f); slab(xm, hw, -hd, zr0, y + 0.06, tm, M.concrete, f); slab(xm, hw, zr1, hd, y + 0.06, tm, M.concrete, f); slab(hx1, hw, zr0, zr1, y + 0.06, tm, M.concrete, f);
        for (const yy of [0.55, 1.0]) { add(Wd.boxGeo(0.05, 0.05, zr1 - zr0, 1), M.wood, xm, y + 0.06 + yy, (zr0 + zr1) / 2); add(Wd.boxGeo(hx1 - xm, 0.05, 0.05, 1), M.wood, (xm + hx1) / 2, y + 0.06 + yy, zr1); }
        for (let k = 0; k <= 4; k++) add(Wd.boxGeo(0.06, 1.0, 0.06, 1), M.wood, xm, y + 0.56, zr0 + (zr1 - zr0) * k / 4);
        colBox(xm - 0.05, xm + 0.05, zr0, zr1, y + 0.06, y + 1.1, 'wood'); colBox(xm, hx1, zr1 - 0.05, zr1 + 0.05, y + 0.06, y + 1.1, 'wood');
      } else if (f === 0 && pit) { const tm = city ? groundMat : fm; slab(-hw, pit[0], -hd, hd, y + 0.06, tm, M.concrete, f); slab(pit[1], hw, -hd, hd, y + 0.06, tm, M.concrete, f); slab(pit[0], pit[1], -hd, pit[2], y + 0.06, tm, M.concrete, f); slab(pit[0], pit[1], pit[3], hd, y + 0.06, tm, M.concrete, f);
      } else if (f === 0 || !multi) slab(-hw, hw, -hd, hd, y + 0.06, f === 0 && city ? groundMat : fm, M.concrete, f);
      else {
        const E = f === 1 && rec.esc;
        if (E) { slab(-hw, E.x0, -hd, hd, y + 0.06, fm, M.concrete, f); slab(E.x1, hx0, -hd, hd, y + 0.06, fm, M.concrete, f); slab(E.x0, E.x1, -hd, E.z0, y + 0.06, fm, M.concrete, f); slab(E.x0, E.x1, E.z1, hd, y + 0.06, fm, M.concrete, f); }
        else slab(-hw, hx0, -hd, hd, y + 0.06, fm, M.concrete, f);
        slab(hx0, hw, -hd, zr0, y + 0.06, fm, M.concrete, f);
        slab(hx0, hw, zr1, hd, y + 0.06, fm, M.concrete, f);
        // railing between the two stair lanes
        if (Z.Furn && Z.Furn.on === false) add(Wd.boxGeo(0.06, 1.0, zr1 - zr0, 1), M.iron, xm, y + 0.56, (zr0 + zr1) / 2);
        else { // posts, a handrail and bars between them: wood in a house, iron anywhere else
          const wooden = style === 'clapboard' || !city, L = zr1 - zr0, B = [], put = (a, b, c2, x, yy, z) => { const q = Wd.boxGeo(a, b, c2, 1).clone(); q.translate(x, yy, z); B.push(q); }, t = wooden ? 0.032 : 0.016, n = Math.round(L / (wooden ? 0.15 : 0.13)), np = 3;
          put(wooden ? 0.075 : 0.045, wooden ? 0.05 : 0.03, L, 0, 0.47, 0); put(0.04, wooden ? 0.05 : 0.02, L, 0, -0.41, 0); for (let i = 0; i <= np; i++) { const w = wooden ? 0.085 : 0.045; put(w, 1.0, w, 0, 0, -L / 2 + 0.045 + (L - 0.09) * i / np); } for (let i = 1; i < n; i++) put(t, 0.88, t, 0, 0.03, -L / 2 + L * i / n);
          add(Z.Geo.merge(B), wooden ? M.wood : M.iron, xm, y + 0.56, (zr0 + zr1) / 2);
        }
        colBox(xm - 0.05, xm + 0.05, zr0, zr1, y + 0.06, y + 1.06, 'metal');
      }
      const inMat = (fin ? fin.walls : inMats)[(r() * 3) | 0];
      const hole = camp15 ? (f ? 0.2 : 0.16) : f > 0 && ruin ? (ruin === 2 ? 0.18 : 0.06) : 0;
      // exterior walls: front (z=-hd) has the door on the ground floor
      const doorFront = f === 0 ? [frontDoorX] : [];
      const frontOps = [...(f === 0 ? [{ a: frontDoorX - 0.6, b: frontDoorX + 0.6, y0: 0, y1: 2.25 }] : []), ...windowsFor(-hw + 0.5, hw - 0.5, doorFront)];
      if (f === 0 && (G3 ? (use === 'store' || (Wd.gen >= 8 && SHOP8[use])) : city && style !== 'clapboard')) { // shop front: wide window band
        frontOps.length = 0; frontOps.push({ a: frontDoorX - 0.6, b: frontDoorX + 0.6, y0: 0, y1: 2.25 }, { a: -hw + 0.8, b: frontDoorX - 1.2, y0: 0.6, y1: 2.5, win: true });
      }
      if (f === 0 && (use === 'firehouse' || (Wd.gen >= 9 && use === 'autoshop'))) { // an engine bay door beside the front door (a service bay at an auto shop)
        frontOps.length = 0; frontOps.push({ a: frontDoorX - 0.6, b: frontDoorX + 0.6, y0: 0, y1: 2.25 }, { a: -hw + 0.7, b: Math.min(frontDoorX - 1.0, -hw + 0.7 + 3.6), y0: 0, y1: Math.min(3.0, FH - 0.3) });
      }
      if (f === 0 && motor) { frontOps.length = 0; frontOps.push({ a: frontDoorX - 0.6, b: frontDoorX + 0.6, y0: 0, y1: 2.25 }, { a: -hw + 0.8, b: -hw + 3.9, y0: 0, y1: 2.6 }); }
      if (f === 0 && IN && use === 'pawn') for (const o of frontOps) if (o.win) { for (let bx3 = o.a + 0.08; bx3 < o.b; bx3 += 0.16) add(Z.Geo.cylinder(0.011, 0.011, o.y1 - o.y0, 5), M.iron, bx3, y + (o.y0 + o.y1) / 2, -hd - 0.05).castShadow = false; for (const q of [0.25, 0.75]) add(Wd.boxGeo(o.b - o.a, 0.04, 0.03, 1), M.iron, (o.a + o.b) / 2, y + o.y0 + (o.y1 - o.y0) * q, -hd - 0.05); colBox(o.a, o.b, -hd - 0.08, -hd - 0.02, y + o.y0, y + o.y1, 'metal'); rec.bars = true; }
      if (f === 0 && duplex2 != null) { // round 11e: a duplex has a second front door, into the other home
        for (let k = frontOps.length - 1; k >= 0; k--) if (frontOps[k].win && frontOps[k].b > duplex2 - 1.0 && frontOps[k].a < duplex2 + 1.0) frontOps.splice(k, 1);
        frontOps.push({ a: duplex2 - 0.6, b: duplex2 + 0.6, y0: 0, y1: 2.25 });
      }
      wall('x', -hd + WT / 2, -hw, hw, y, FH, frontOps, outMat, inMat, -1, hole);
      if (IN && use === 'projects') boardUp(frontOps, -hd - 0.03, y);
      let backDoor = f === 0 && r() < 0.5 ? -hw + 1.5 + r() * Math.max(0.5, hx0 - (-hw) - 3) : null;
      if (f === 0 && backDoor == null && lotCtx && lotCtx.mud) backDoor = -hw + 2.2;
      if (backDoor != null && bsm && bsm.storm && backDoor < -hw + 4) backDoor = -hw + 4 < hx0 - 1.5 ? -hw + 4 : null; // clear of the storm doors
      if (backDoor != null && FE && Math.abs(backDoor - (FE.xb + 0.35)) < 1.2) backDoor = -hw + 2.2; // clear of the fire escape's ladder
      if (IN && f === 0) {
        if (use === 'diner' || use === 'fastfood') backDoor = hx0 - 1.05; else if (use === 'pharmacy') backDoor = -hw + 1.5; else if (use === 'pawn' || use === 'bank' || dock) backDoor = null;
        else if (use === 'bodega' || use === 'tavern') backDoor = backDoor != null ? backDoor : -hw + 2.2;
      }
      const feX = FE && f >= 1 ? FE.at(f) : null;
      const backOps = [...(feX != null ? [{ a: feX - 0.45, b: feX + 0.45, y0: 0, y1: 2.05 }] : []), ...(backDoor != null ? [{ a: backDoor - 0.55, b: backDoor + 0.55, y0: 0, y1: 2.2 }] : []), ...(dock && f === 0 ? [{ a: dock[0], b: dock[1], y0: 0, y1: 2.5 }] : []), ...windowsFor(-hw + 0.5, hw - 0.5, [...(backDoor != null ? [backDoor] : []), ...(dock && f === 0 ? [dock[0] + 0.3, dock[1] - 0.3] : []), ...(feX != null ? [feX] : [])])];
      wall('x', hd - WT / 2, -hw, hw, y, FH, backOps, outMat, inMat, 1, hole);
      if (IN && use === 'projects') boardUp(backOps, hd + 0.03, y);
      wall('z', -hw + WT / 2, -hd + WT, hd - WT, y, FH, windowsFor(-hd + 0.5, hd - 0.5, []), outMat, inMat, -1, hole);
      wall('z', hw - WT / 2, -hd + WT, hd - WT, y, FH, windowsFor(-hd + 0.5, hd - 0.5, multi ? [zs + 1, zs + 3, zs + 5, zs + 7] : []), outMat, inMat, 1, hole);
      if (f === 0) {
        const [dx, dz] = toW(frontDoorX, -hd - 1.2); rec.doors.push({ x: dx, z: dz, inside: toW(frontDoorX, -hd + 1.2) });
        if (duplex2 != null) { const [qx, qz] = toW(duplex2, -hd - 1.2); rec.doors.push({ x: qx, z: qz, inside: toW(duplex2, -hd + 1.2), second: true }); }
        if (backDoor != null) { backDoorG = backDoor; const [ex, ez] = toW(backDoor, hd + 1.2); rec.doors.push({ x: ex, z: ez, inside: toW(backDoor, hd - 1.2) }); }
      }
      // rooms on the -x side, split along z. Every door is decided first, so the furniture can keep each doorway
      // clear and stay out from in front of windows.
      const rx0 = -hw + WT, rx1 = hx0;
      const shopFloor = G3 ? f === 0 && (use === 'store' || (Wd.gen >= 8 && !!SHOP8[use])) : f === 0 && city && style !== 'clapboard';
      const bigFloor = G3 && f === 0 && (use === 'firehouse' || use === 'courthouse' || (Wd.gen >= 8 && HALL8.has(use))) && !(motor && use === 'townhall'); // one hall-sized room
      const openFloor = shopFloor || bigFloor;
      let nRooms = openFloor ? 1 : 2 + ((r() * 2) | 0);
      if (IN && !openFloor) { const pl = IN.plan(use, f, floors, rec); if (pl) { nRooms = pl.length; rec.planned[f] = pl; } }
      const cuts = [-hd + WT];
      for (let i = 1; i < nRooms; i++) cuts.push(-hd + WT + (Db - 2 * WT) * (i / nRooms + (r() - 0.5) * 0.12));
      cuts.push(hd - WT);
      if (motor && f === 0) cuts[1] = -hd + WT + 5.4; // the car's length
      const through = (Wd.gen >= 13 && multi) || (Wd.gen >= 12 && f === 0 && !!bsm);
      const partitionOps = [], hallDoor = [], innerDoor = [null];
      for (let i = 0; i < nRooms; i++) {
        const z0 = cuts[i], z1 = cuts[i + 1], zc = (z0 + z1) / 2;
        // doorway into the hall strip, kept off the stair ramps (their side is walled in) so it always opens onto floor
        let dz = clamp(zc + (r() - 0.5) * (z1 - z0 - 2), z0 + 0.7, z1 - 0.7);
        if ((multi || bsm) && dz > zs - 0.25 && dz < zr1 + 0.6) dz = zs - 0.8 >= z0 + 0.6 ? Math.min(zs - 0.8, z1 - 0.6) : zr1 + 0.65 <= z1 - 0.55 ? zr1 + 0.65 : null;
        // a cellar's stairs and the ones going up fill the hall side to side, so the rooms are the way round them: a room
        // without a door gets one onto the landing at the stairs' foot, and the rooms open into each other
        if (dz == null && through && zr0 - 0.55 > z0 + 0.6 && zr0 - 0.55 < z1 + 0.4) dz = Math.min(zr0 - 0.55, z1 - 0.62);
        hallDoor.push(dz);
        if (dz != null && !openFloor) partitionOps.push({ a: dz - 0.5, b: dz + 0.5, y0: 0, y1: 2.15 });
        if (i > 0) {
          // a door between rooms; always there when this room has no door to the hall
          const want = dz == null || r() < 0.6 || through, a = clamp((rx0 + rx1) / 2 - 0.5 + (r() - 0.5) * 2, rx0 + 0.3, rx1 - 1.3);
          innerDoor.push(want ? { a, b: a + 1.0 } : null);
        }
      }
      // windows of this floor in room space, so tall furniture keeps clear of them
      const sideWins = windowsFor(-hd + 0.5, hd - 0.5, []);
      for (let i = 0; i < nRooms; i++) {
        const z0 = cuts[i], z1 = cuts[i + 1];
        if (i > 0) wall('x', z0, rx0, rx1, y, FH - 0.02, innerDoor[i] ? [{ ...innerDoor[i], y0: 0, y1: 2.15 }] : [], inMat, inMat, 1);
        // the room's inside faces
        const fx0 = rx0, fx1 = openFloor ? rx1 : rx1 - WT / 2, fz0 = i === 0 ? z0 : z0 + WT / 2, fz1 = i === nRooms - 1 ? z1 : z1 - WT / 2;
        const clear = [], wins = [];
        if (hallDoor[i] != null) clear.push({ x0: fx1 - 1.1, x1: fx1 + 0.5, z0: hallDoor[i] - 0.65, z1: hallDoor[i] + 0.65 });
        if (innerDoor[i]) clear.push({ x0: innerDoor[i].a - 0.15, x1: innerDoor[i].b + 0.15, z0: fz0 - 0.5, z1: fz0 + 1.1 });
        if (innerDoor[i + 1]) clear.push({ x0: innerDoor[i + 1].a - 0.15, x1: innerDoor[i + 1].b + 0.15, z0: fz1 - 1.1, z1: fz1 + 0.5 });
        if (f === 0 && i === nRooms - 1 && backDoor != null) clear.push({ x0: backDoor - 0.7, x1: backDoor + 0.7, z0: fz1 - 1.2, z1: fz1 + 0.5 });
        if (feX != null && i === nRooms - 1) clear.push({ x0: feX - 0.6, x1: feX + 0.6, z0: fz1 - 1.3, z1: fz1 + 0.5 });
        if (openFloor) clear.push({ x0: frontDoorX - 1.4, x1: frontDoorX + 1.4, z0: fz0 - 0.5, z1: fz0 + 1.6 });
        if (f === 0 && i === 0 && duplex2 != null) clear.push({ x0: duplex2 - 1.0, x1: duplex2 + 1.0, z0: fz0 - 0.5, z1: fz0 + 1.5 });
        for (const w of sideWins) if (w.b > fz0 && w.a < fz1) wins.push({ x0: fx0 - 0.5, x1: fx0 + 0.75, z0: w.a - 0.1, z1: w.b + 0.1 });
        if (i === 0) for (const w of frontOps) if (w.win) wins.push({ x0: w.a - 0.1, x1: w.b + 0.1, z0: fz0 - 0.5, z1: fz0 + 0.75 });
        if (i === nRooms - 1) for (const w of backOps) if (w.win) wins.push({ x0: w.a - 0.1, x1: w.b + 0.1, z0: fz1 - 0.75, z1: fz1 + 0.5 });
        const doorPts = [];
        if (hallDoor[i] != null && !openFloor) doorPts.push([hx0, hallDoor[i]]);
        if (innerDoor[i]) doorPts.push([(innerDoor[i].a + innerDoor[i].b) / 2, z0]);
        if (innerDoor[i + 1]) doorPts.push([(innerDoor[i + 1].a + innerDoor[i + 1].b) / 2, z1]);
        if (dock && f === 0) clear.push({ x0: dock[0] - 0.1, x1: dock[1] + 0.1, z0: fz1 - 1.6, z1: fz1 + 0.5 });
        if (motor && f === 0 && i === 0) clear.push({ x0: -hw + 0.6, x1: -hw + 4.1, z0: fz0 - 0.5, z1: fz0 + 5.0 });
        if (rec.esc && f < 2) clear.push({ x0: rec.esc.x0 - 0.2, x1: rec.esc.x1 + 0.1, z0: rec.esc.z0 - (f ? 0.1 : 1.3), z1: rec.esc.z1 + (f ? 1.4 : 0.1) });
        if (bigFloor && (use === 'firehouse' || use === 'autoshop') && !IN) clear.push({ x0: -hw, x1: Math.min(frontDoorX - 1.0, -hw + 4.3), z0: fz0 - 0.5, z1: fz1 - 1.6 }); // the engine's lane
        yield;
        furnishRoom(fx0, fx1, fz0, fz1, y + 0.06, f, i, shopFloor, { clear, wins, doorPts });
        yield;
      }
      // partition wall between rooms and the hall (the hall is open to the shop on a city ground floor)
      if (!(G3 ? openFloor : f === 0 && city && style !== 'clapboard')) wall('z', hx0, -hd + WT, hd - WT, y, FH - 0.02, mergeOps(partitionOps), inMat, inMat, 1);
      if (IN) IN.floor({ Wd, M, add, colBox, colFloor, c, rec, toW, base, y, f, use, floors, hw, hd, WT, hx0, hx1, zs, FH, dock, doorSteps, FM, r, bx, bz });
      // hall: a couple of things against the wall, maybe a light
      if (r() < 0.5) lootAt(frontDoorX + 0.6, -hd + 1.5 + r() * 2, y + 0.06, 0);
      if (r() < 0.35) lightAt(frontDoorX, -hd + 2.5, y + FH - 0.3, f);
      // stairs from this floor to the next
      if (multi && (f < floors - 1 || roofUp)) {
        const even = f % 2 === 0, lane0 = even ? hx0 : xm, lane1 = even ? xm : hx1;
        const steps = 14, len = zr1 - zr0;
        for (let s = 0; s < steps; s++) {
          const top = y + 0.06 + (s + 1) / steps * FH, zz = even ? zr0 + (s + 0.5) * len / steps : zr1 - (s + 0.5) * len / steps;
          add(Wd.boxGeo(lane1 - lane0, top - y, len / steps + 0.01, 0.6), M.concrete, (lane0 + lane1) / 2, (top + y) / 2, zz);
          add(Wd.boxGeo(lane1 - lane0, 0.03, len / steps * 0.4, 0.6), M.steel, (lane0 + lane1) / 2, top + 0.01, zz + (even ? -1 : 1) * len / steps * 0.3);
        }
        // ramp collider in world space
        const [lx, lz] = toW((lane0 + lane1) / 2, even ? zr0 : zr1), [hx, hz] = toW((lane0 + lane1) / 2, even ? zr1 : zr0);
        const [ax, az] = toW(lane0, zr0), [bx2, bz2] = toW(lane1, zr1);
        const axis = Math.abs(hx - lx) > Math.abs(hz - lz) ? 'x' : 'z';
        const dir = (axis === 'x' ? hx - lx : hz - lz) > 0 ? 1 : -1;
        c.addCol({ t: 'r', x0: Math.min(ax, bx2), x1: Math.max(ax, bx2), z0: Math.min(az, bz2), z1: Math.max(az, bz2), axis, dir, ya: base + y + 0.06, yb: base + y + FH + 0.06 });
        rec.stairs.push({ floor: f, bottom: [lx, lz], top: [hx, hz], y0: base + y, y1: base + y + FH });
        // a solid block under the high half of the lane stops walking into the stair from the side below (round 11i: it
        // stood under the low half, in the way of anyone walking up)
        colBox(lane0, lane1, zr0 + (even ? len * 0.5 : 0), zr1 - (even ? 0 : len * 0.5), y + 0.06, y + 0.06 + FH * 0.5 - 0.2, 'stone').stairBlock = true;
      }
      yield;
    }
    // roof (destructible & collapses when supporting walls fail!)
    const topY = floors * FH;
    const roofGrp = (Z.Destruct && c.keep) ? new Z.S.Group() : null;
    if (roofGrp) { roofGrp.position.set(0, topY, 0); g.add(roofGrp); c.keep.push(roofGrp); }
    const addRoof = (geo, mat, x, y, z, ry = 0) => {
      if (roofGrp) {
        const m = new Z.S.Mesh(geo, mat); m.position.set(x, y - topY, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; roofGrp.add(m); return m;
      }
      return add(geo, mat, x, y, z, ry);
    };
    // Corner architectural pilasters (quoins) + floor-level stringcourse cornice ledges (baked into chunk statics!)
    {
      const pilMat = style === 'clapboard' ? M.wood : M.concrete;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        add(Wd.boxGeo(0.24, topY + 0.14, 0.24, 0.7), pilMat, sx * (hw + 0.02), topY * 0.5, sz * (hd + 0.02));
      }
      for (let f = 1; f <= floors; f++) {
        const cy = f * FH;
        add(Wd.boxGeo(Wb + 0.24, 0.14, 0.14, 0.7), pilMat, 0, cy, -hd - 0.04);
        add(Wd.boxGeo(Wb + 0.24, 0.14, 0.14, 0.7), pilMat, 0, cy, hd + 0.04);
        add(Wd.boxGeo(0.14, 0.14, Db + 0.24, 0.7), pilMat, -hw - 0.04, cy, 0);
        add(Wd.boxGeo(0.14, 0.14, Db + 0.24, 0.7), pilMat, hw + 0.04, cy, 0);
      }
    }
    const roofCols = [];
    if (S.roof === 'flat') {
      if (!roofUp) slab(-hw, hw, -hd, hd, topY + 0.06, M.concrete, M.concrete, floors);
      else {
        // the roof round the last flight's hole, and the hut over it: its door faces the open roof
        const even = (floors - 1) % 2 === 0, l0 = even ? hx0 : xm, l1 = even ? xm : hx1, y0 = topY + 0.06, yh = 2.35, e0 = even ? zr0 : Math.max(-hd + 0.25, zr0 - 1.15), e1 = even ? Math.min(hd - 0.25, zr1 + 1.15) : zr1;
        slab(-hw, l0, -hd, hd, y0, M.concrete, M.concrete, floors); slab(l1, hw, -hd, hd, y0, M.concrete, M.concrete, floors); slab(l0, l1, -hd, zr0, y0, M.concrete, M.concrete, floors); slab(l0, l1, zr1, hd, y0, M.concrete, M.concrete, floors);
        const hut = (x0, x1, z0, z1, a = 0, b = yh) => { addRoof(Wd.boxGeo(x1 - x0, b - a, z1 - z0, 0.5), outMat, (x0 + x1) / 2, y0 + (a + b) / 2, (z0 + z1) / 2); if (!a) roofCols.push(colBox(x0, x1, z0, z1, y0, y0 + b, matName(outMat))); };
        const d0 = even ? zr1 + 0.1 : e0 + 0.1, d1 = even ? e1 - 0.1 : zr0 - 0.1; // the doorway, over the landing
        hut(l0 - 0.12, l0, even ? e0 : d1, even ? d0 : e1); hut(l0 - 0.12, l0, d0, d1, 2.1, yh); hut(l1, l1 + 0.12, e0, e1); hut(l0 - 0.12, l1 + 0.12, e0 - 0.12, e0); hut(l0 - 0.12, l1 + 0.12, e1, e1 + 0.12);
        addRoof(Wd.boxGeo(l1 - l0 + 0.5, 0.12, e1 - e0 + 0.5, 0.5), M.concrete, (l0 + l1) / 2, y0 + yh + 0.06, (e0 + e1) / 2); roofCols.push(colBox(l0 - 0.25, l1 + 0.25, e0 - 0.25, e1 + 0.25, y0 + yh, y0 + yh + 0.12, 'stone'));
        const leaf = addRoof(Wd.boxGeo(0.05, 2.05, 0.95, 1), M.steel, l0 - 0.35, y0 + 1.03, even ? d1 + 0.3 : d0 - 0.3, 0.9); leaf.castShadow = true;
        rec.roof = { door: toW(l0 - 0.7, (d0 + d1) / 2), y: base + y0, hut: [l0 - 0.3, l1 + 0.3, e0 - 0.3, e1 + 0.3] };
        if (use === 'hospital') { // a helipad: a raised deck, an H in a ring, edge lamps, a windsock
          const px = -hw + (l0 + hw) / 2, R = Math.min((l0 + hw) / 2 - 0.35, 3.0);
          rec.roof.pad = toW(px, 0);
          addRoof(Z.Geo.cylinder(R, R + 0.15, 0.25, 24), M.concrete, px, y0 + 0.125, 0); { const [wx, wz] = toW(px, 0); roofCols.push(c.addCol({ t: 'c', x: wx, z: wz, r: R, y0: base + y0 - 0.1, y1: base + y0 + 0.25, mat: 'stone' })); }
          roofCols.push(colFloor(px - R * 0.72, px + R * 0.72, -R * 0.72, R * 0.72, y0 + 0.25));
          for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; if (k % 3 !== 2) addRoof(Wd.boxGeo(0.16, 0.012, R * 0.24, 1), M.paint, px + Math.sin(a + 1.57) * (R - 0.3), y0 + 0.257, Math.cos(a + 1.57) * (R - 0.3), a); }
          for (const s of [-1, 1]) addRoof(Wd.boxGeo(0.28, 0.012, R * 1.0, 1), M.paintW, px + s * R * 0.3, y0 + 0.258, 0); addRoof(Wd.boxGeo(R * 0.6, 0.012, 0.28, 1), M.paintW, px, y0 + 0.259, 0);
          for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; addRoof(Z.Geo.cylinder(0.06, 0.08, 0.14, 8), k % 2 ? M.lampOff : M.lampGlass, px + Math.cos(a) * (R + 0.02), y0 + 0.3, Math.sin(a) * (R + 0.02)); }
          addRoof(Z.Geo.cylinder(0.03, 0.04, 2.6, 8), M.steel, -hw + 0.6, y0 + 1.3, hd - 0.6); const sock = addRoof(Z.Geo.cylinder(0.16, 0.08, 0.9, 10), M.cars[0], -hw + 1.05, y0 + 2.5, hd - 0.6); sock.rotation.z = Math.PI / 2 - 0.35;
        }
      }
      for (const [x0, x1, z0, z1] of [[-hw, hw, -hd, -hd + 0.25], [-hw, hw, hd - 0.25, hd], [-hw, -hw + 0.25, -hd, hd], [hw - 0.25, hw, -hd, hd]]) {
        addRoof(Wd.boxGeo(x1 - x0, 0.8, z1 - z0, 0.5), outMat, (x0 + x1) / 2, topY + 0.46, (z0 + z1) / 2);
        roofCols.push(colBox(x0, x1, z0, z1, topY + 0.06, topY + 0.88, matName(outMat)));
      }
      const onRoof = (x, z, m) => roofUp && (use === 'hospital' || (x > rec.roof.hut[0] - m && z > rec.roof.hut[2] - m && z < rec.roof.hut[3] + m)); // round 11i: nothing in the hut's way or on the helipad
      if (r() < 0.75 && !camp15) {
        let ax = (r() - 0.5) * (Wb - 3), az = (r() - 0.5) * (Db - 3), ay = r() * 3; if (onRoof(ax, az, 1.8)) { ax = -hw + 1.3; az = -hd + 1.4; ay = 0; }
        addRoof(Wd.boxGeo(1.45, 0.85, 1.05, 1), M.steel, ax, topY + 0.48, az, ay);
        addRoof(Z.Geo.cylinder(0.32, 0.32, 0.12, 14), M.iron, ax, topY + 0.96, az, ay);
        addRoof(Wd.boxGeo(0.45, 0.35, 1.1, 1), M.steel, ax + Math.cos(ay) * 0.8, topY + 0.35, az - Math.sin(ay) * 0.8, ay);
        const [awx, awz] = toW(ax, az);
        roofCols.push(c.addCol(Wd.makeOBB(awx, awz, 1.5, 1.1, theta + ay, base + topY + 0.06, base + topY + 1.04, 'metal')));
      }
      if (city && r() < 0.35 && !camp15) { // water tank on legs
        const tank = new Z.S.Group(); const body = new Z.S.Mesh(Z.Geo.cylinder(1.1, 1.1, 2, 16), M.wood); body.position.y = 2.4; tank.add(body);
        const cap = new Z.S.Mesh(Z.Geo.cone(1.2, 0.8, 16), M.roof); cap.position.y = 3.8; tank.add(cap);
        for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { const l = new Z.S.Mesh(Z.Geo.cylinder(0.05, 0.05, 1.4, 5), M.iron); l.position.set(a, 0.7, b); tank.add(l); }
        tank.position.set(-hw + 2, roofGrp ? 0 : topY, hd - 2); tank.traverse(o => { if (o.isMesh) o.castShadow = true; }); (roofGrp || g).add(tank);
        const [twx, twz] = toW(-hw + 2, hd - 2);
        roofCols.push(c.addCol({ t: 'c', x: twx, z: twz, r: 1.12, y0: base + topY, y1: base + topY + 4.2, mat: 'wood' }));
      }
      if (ruin === 2) for (let i = 0; i < 3; i++) { const rk = Wd.makeRubble(r, 0.5 + r() * 0.9, M.concrete); rk.position.set((r() - 0.5) * (Wb - 2), 0.1, (r() - 0.5) * (Db - 2)); g.add(rk); }
    } else {
      // gable roof with ridge along local z, eaves overhang, and a chimney
      const fall = lotCtx && lotCtx.fallen ? { x0: -hw + WT + 0.2, x1: Math.min(hx0 - 0.3, -hw + WT + 3.6), z0: -hd + WT + 0.7, z1: -hd * 0.08 } : null; // round 11j: the roof has come down over the front room
      if (fall) { slab(-hw, hw, -hd, fall.z0, topY + 0.06, M.wood, inMats[0], floors); slab(-hw, hw, fall.z1, hd, topY + 0.06, M.wood, inMats[0], floors); slab(-hw, fall.x0, fall.z0, fall.z1, topY + 0.06, M.wood, inMats[0], floors); slab(fall.x1, hw, fall.z0, fall.z1, topY + 0.06, M.wood, inMats[0], floors); rec.fallen = fall; }
      else slab(-hw, hw, -hd, hd, topY + 0.06, M.wood, inMats[0], floors);
      const rise = Wb * 0.36, slope = Math.hypot(hw + 0.4, rise), ang = Math.atan2(rise, hw + 0.4);
      for (const s of [-1, 1]) {
        if (fall && s < 0) {
          // what is left of this slope: the back half, a strip at the eaves, bare rafters, two of them snapped, and a sheet hanging in
          const zb = fall.z1 + 0.5, L = hd + 0.4 - zb; addRoof(Wd.boxGeo(slope, 0.1, L, 0.5), M.roof, -(hw + 0.4) / 2, topY + rise / 2 + 0.15, zb + L / 2).rotation.z = ang; addRoof(Wd.boxGeo(slope, 0.1, 0.9, 0.5), M.roof, -(hw + 0.4) / 2, topY + rise / 2 + 0.15, -hd + 0.05).rotation.z = ang;
          for (let q = -hd + 0.9, k = 0; q < zb; q += 0.62, k++) { const cut = k % 4 === 1 ? 0.45 : k % 4 === 3 ? 0.7 : 1, sl = slope * cut, m = addRoof(Wd.boxGeo(sl, 0.14, 0.07, 0.6), M.wood, -(hw + 0.4) + Math.cos(ang) * sl / 2, topY + 0.1 + Math.sin(ang) * sl / 2, q); m.rotation.z = ang; }
          const hs = addRoof(Wd.boxGeo(2.4, 0.06, 1.5, 0.5), M.roof, (fall.x0 + fall.x1) / 2 - 0.2, topY - 0.55, (fall.z0 + fall.z1) / 2); hs.rotation.set(0.25, 0.3, 0.85); const fy = topY - FH + 0.07;
          for (let k = 0; k < 9; k++) { const m = add(Wd.boxGeo(1.2 + r() * 1.4, 0.06, k % 3 ? 0.14 : 0.8, 0.6), k % 3 ? M.wood : M.roof, fall.x0 + 0.5 + r() * (fall.x1 - fall.x0 - 1.0), fy + 0.08 + k * 0.035, fall.z0 + 0.4 + r() * (fall.z1 - fall.z0 - 0.8), r() * 3); m.rotation.x = (r() - 0.5) * 0.25; } continue;
        }
        const rf = addRoof(Wd.boxGeo(slope, 0.1, Db + 0.8, 0.5), M.roof, s * (hw + 0.4) / 2, topY + rise / 2 + 0.15, 0); rf.rotation.z = -s * ang;
      }
      const tri = Z.Geo.path(); tri.moveTo(-hw, 0); tri.lineTo(hw, 0); tri.lineTo(0, rise); tri.lineTo(-hw, 0);
      const tg = Z.Geo.extrude(tri, { depth: WT, bevelEnabled: false });
      const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.45, uv.getY(i) * 0.45);
      for (const z of [-hd, hd - WT]) addRoof(tg, outMat, 0, topY + 0.06, z);
      addRoof(Wd.boxGeo(0.7, rise + 1.2, 0.7, 0.5), M.brick, -hw * 0.45, topY + rise * 0.6, hd * 0.3);
      // porch with posts, solid skirt collider, and a little roof
      if (lotCtx && lotCtx.wrap) { rec.porch = Z.Rural.porch({ add, colBox, colFloor, hw, hd, base, lo: loG, frontDoorX, doorSteps }, lotCtx.wrap); porch = true; // round 11j: all along the front and round one side
      } else if (r() < 0.7) {
        const pw = Math.min(Wb - 1, 5), pd = 1.8;
        add(Wd.boxGeo(pw, 0.12, pd, 0.5), M.wood, frontDoorX - pw / 2 + 1.2, 0.06, -hd - pd / 2);
        for (const px of [frontDoorX - pw + 1.4, frontDoorX + 1.0]) { add(Wd.boxGeo(0.12, 2.5, 0.12, 1), M.wood, px, 1.25, -hd - pd + 0.1); colBox(px - 0.08, px + 0.08, -hd - pd + 0.02, -hd - pd + 0.18, 0, 2.5, 'wood'); }
        const pr = add(Wd.boxGeo(pw + 0.3, 0.08, pd + 0.3, 0.5), M.roof, frontDoorX - pw / 2 + 1.2, 2.6, -hd - pd / 2); pr.rotation.x = -0.12;
        colFloor(frontDoorX - pw + 1.2, frontDoorX + 1.2, -hd - pd, -hd, 0.12);
        { const sk = base - loG + 0.2; add(Wd.boxGeo(pw - 0.1, sk, pd - 0.1, 0.8), M.wood, frontDoorX - pw / 2 + 1.2, 0.0 - sk / 2, -hd - pd / 2); colBox(frontDoorX - pw + 1.25, frontDoorX + 1.15, -hd - pd + 0.05, -hd, -sk, 0.04, 'wood'); } // skirt down to the ground
        porch = true; doorSteps(frontDoorX, -1, 1.2, hd + pd, 0.12);
      }
    }
    if (roofGrp) {
      // Merge parapet walls, HVAC, gables, chimney & water tank by material -> cuts roof draws from ~14 down to 2-3!
      Wd.mergeGroupByMat(roofGrp);
      roofGrp.userData.cullRadius = Math.hypot(Wb, Db) * 0.62;
      const [wx, wz] = toW(0, 0);
      Z.Destruct.register({
        kind: 'roof', name: S.roof === 'flat' ? 'Building Roof & Parapet' : 'Gable Roof',
        mat: S.roof === 'flat' ? 'stone' : 'wood', visualMat: S.roof === 'flat' ? outMat : M.roof,
        floor: floors, building: rec, x: wx, y: base + topY, z: wz, w: Wb, h: 1.6, d: Db,
        mesh: roofGrp, cols: roofCols, chunk: c,
      });
    }
    yield;
    // 60 FPS 3-Tier Building LOD: Single 1-Draw-Call Exterior Facade Shell rendered beyond 42m + casts far cascade shadows!
    if (Z.Destruct && c.keep) {
      const lodDens = outMat === M.brick ? 0.5 : outMat === M.concrete ? 0.33 : 0.45;
      const lodShell = new Z.S.Mesh(Wd.boxGeo(Wb - 0.08, topY, Db - 0.08, lodDens), outMat);
      lodShell.position.set(0, topY * 0.5, 0);
      lodShell.castShadow = true;
      lodShell.receiveShadow = true;
      lodShell.userData.cullRadius = Math.hypot(Wb, Db, topY) * 0.55;
      lodShell.userData.lodMin = 41;
      lodShell.userData.castFarOnly = true;
      g.add(lodShell); Object.defineProperty(rec, 'lodShell', { value: lodShell, writable: true }); // (fracture.js cuts the holes into it)
      c.keep.push(lodShell);
    }
    if (!porch) doorSteps(frontDoorX, -1, 1.4);
    if (duplex2 != null) doorSteps(duplex2, -1, 1.2);
    if (backDoorG != null && lotCtx && lotCtx.mud) { rec.mudroom = Z.Rural.mudroom({ add, colBox, colFloor, hd, base, lo: loG, doorSteps }, backDoorG, outMat); const bk = rec.doors[rec.doors.length - 1]; [bk.x, bk.z] = toW(backDoorG, hd + 3.3); } // round 11j
    else if (backDoorG != null) doorSteps(backDoorG, 1, 1.3);
    if (Wd.gen >= 14 && use === 'townhall' && Z.Rural) rec.siren = Z.Rural.siren({ add }, -hw * 0.45, hd * 0.35, topY, S.roof === 'flat' ? 2.8 : Wb * 0.36 + 2.6);
    // shop awning / sign board
    if (city && style !== 'clapboard') {
      const aw = add(Wd.boxGeo(Wb - 0.6, 0.06, 1.4, 0.5), r() < 0.5 ? M.fabric : M.fabricB, 0, 2.9, -hd - 0.7); aw.rotation.x = 0.25;
      add(Wd.boxGeo(Wb * 0.6, 0.7, 0.1, 0.4), M.wood, -hw * 0.2, 3.6, -hd - 0.08);
    }
    // fire escape balconies on tall brick buildings (walkable floor + solid outer railing!)
    if (FE) fireEscape();
    if (style === 'brick' && floors >= 3 && !FE) {
      for (let f = 1; f < floors; f++) {
        add(Wd.boxGeo(2.4, 0.06, 1.0, 1), M.iron, -hw - 0.55, f * FH + 0.1, 0, Math.PI / 2);
        add(Wd.boxGeo(0.04, 1.0, 1.0, 1), M.iron, -hw - 1.05, f * FH + 0.6, 0);
        colFloor(-hw - 1.05, -hw - 0.05, -1.2, 1.2, f * FH + 0.13);
        colBox(-hw - 1.08, -hw - 1.01, -1.2, 1.2, f * FH + 0.1, f * FH + 1.1, 'metal');
      }
    }
    // boarded-up windows on some ruined buildings (purely visual)
    if (ruin) for (let i = 0; i < 4; i++) {
      const side = r() < 0.5 ? -1 : 1, fx = (r() - 0.5) * (Wb - 2), fy = 1.1 + ((r() * floors) | 0) * FH;
      const up = r() * 0.8, turn = (r() - 0.5) * 0.4;
      // nailed across the nearest window of that floor, frame to frame; with none there, flat on the wall
      let hole = null; for (const q of rec.holes) if (!q.door && q.ax === 'x' && q.s === side && fy > q.y0 - 1.2 && fy < q.y1 && (!hole || Math.abs((q.a + q.b) / 2 - fx) < Math.abs((hole.a + hole.b) / 2 - fx))) hole = q;
      if (!hole && rec.holes.some(q => q.ax === 'x' && q.s === side && fx + 0.8 > q.a && fx - 0.8 < q.b && fy + up + 0.3 > q.y0 && fy + up - 0.3 < q.y1)) continue;
      const w = hole ? hole.b - hole.a + 0.3 : 1.4, p = add(Wd.boxGeo(w, 0.18, 0.04, 1), M.wood, hole ? (hole.a + hole.b) / 2 : fx, hole ? hole.y0 + 0.2 + up / 0.8 * Math.max(0.1, hole.y1 - hole.y0 - 0.4) : fy + up, side * (hd + 0.02)); p.rotation.z = hole ? turn * 0.4 : turn;
    }
    // rubble outside a ruined building
    if (ruin === 2) for (let i = 0; i < 3; i++) {
      const s = 0.5 + r() * 0.8, rk = Wd.makeRubble(r, s, outMat === M.brick ? M.brick : M.concrete);
      const px = (r() - 0.5) * Wb, pz = r() < 0.5 ? -hd - 1.4 - r() : hd + 1.4 + r();
      // (generator 3 on: never in front of the door, and none in a camp's swept yard)
      if (G3 && (campBuild || (rec.porch && pz < 0) || (rec.mudroom && pz > 0) || (pz < 0 && Math.abs(px - (hw - WT - 1.4)) < 1.8) || (pz > 0 && backDoorG != null && Math.abs(px - backDoorG) < 1.6) || (rec.storm && pz > 0 && px < -hw + 4))) continue;
      // it lies on the ground out there, which on a slope is well below the floor of the house
      const [wx, wz] = toW(px, pz), q = rk.userData.col.r * 0.7, low = Math.min(Wd.heightAt(wx, wz), Wd.heightAt(wx + q, wz), Wd.heightAt(wx - q, wz), Wd.heightAt(wx, wz + q), Wd.heightAt(wx, wz - q)) - base;
      rk.position.set(px, low + 0.02, pz); g.add(rk);
      c.addCol({ t: 'c', x: wx, z: wz, r: rk.userData.col.r * 0.9, y0: base + low - 0.4, y1: base + low + rk.userData.col.h - 0.1, mat: 'stone' });
    }
    c.statics.add(g);
    return rec;

    // ---------------------------------------------------------- helpers that close over this building
    // Round 11i: the fire escape: a landing at each upper floor by a door, flights between them in two lanes, a ladder down
    // to the alley and another up to the roof
    function fireEscape() {
      const { x0, x1, at } = FE, z0 = hd + 0.04, zm = hd + 0.76, z1 = hd + 1.48, I = M.iron, G = M.steel;
      const col = (a, b, p, q, y0, y1) => colBox(a, b, p, q, y0, y1, 'metal');
      for (let k = 1; k < floors; k++) {
        const y = k * FH + 0.06, xc = at(k), a = xc - 0.55, b = xc + 0.55, out = k & 1 ? b : a;
        add(Wd.boxGeo(1.1, 0.05, z1 - z0, 1), G, xc, y - 0.025, (z0 + z1) / 2); colFloor(a, b, z0 - 0.05, z1, y);
        for (const yy of [0.5, 1.0]) { add(Wd.boxGeo(1.1, 0.04, 0.04, 1), I, xc, y + yy, z1); { const q = k === 1 || k === floors - 1 ? zm : z0; add(Wd.boxGeo(0.04, 0.04, z1 - q, 1), I, out, y + yy, (q + z1) / 2); } }
        for (const [px, pz] of [[a, z1], [b, z1], [out, z0 + 0.02]]) add(Wd.boxGeo(0.04, 1.0, 0.04, 1), I, px, y + 0.5, pz);
        for (const s of [-1, 1]) { const br = add(Wd.boxGeo(0.05, 0.05, 1.5, 1), I, xc + s * 0.5, y - 0.55, hd + 0.6); br.rotation.x = -0.72; } // brackets back to the wall
        col(a, b, z1 - 0.03, z1 + 0.03, y, y + 1.02);
        const lad = k === 1 || k === floors - 1; col(out - 0.03, out + 0.03, lad ? zm : z0, z1, y, y + 1.02);
        if (k < floors - 1) {
          // the flight up to the next landing, in the outer lane from odd floors and the inner lane from even ones
          const odd = k & 1, lz0 = odd ? zm : z0, lz1 = odd ? z1 : zm, sx = odd ? x1 : x0, ex = odd ? x0 : x1, n = 14, L = ex - sx;
          for (let s = 0; s < n; s++) add(Wd.boxGeo(Math.abs(L) / n * 0.92, 0.03, lz1 - lz0 - 0.08, 1), G, sx + L * (s + 0.5) / n, y + FH * (s + 1) / n - 0.015, (lz0 + lz1) / 2);
          for (const zz of [lz0 + 0.04, lz1 - 0.04]) { const st = add(Wd.boxGeo(Math.hypot(L, FH), 0.16, 0.03, 1), I, (sx + ex) / 2, y + FH / 2, zz); st.rotation.z = Math.atan2(FH, L) + (L < 0 ? Math.PI : 0); const rl = add(Wd.boxGeo(Math.hypot(L, FH), 0.04, 0.03, 1), I, (sx + ex) / 2, y + FH / 2 + 0.95, zz); rl.rotation.z = st.rotation.z; for (const q of [0.06, 0.35, 0.65, 0.94]) add(Wd.boxGeo(0.03, 0.95, 0.03, 1), I, sx + L * q, y + FH * q + 0.475, zz); }
          const [p, q] = toW(Math.min(sx, ex), lz0), [u, v] = toW(Math.max(sx, ex), lz1), [lx, lz] = toW(sx, 0), [hx, hz] = toW(ex, 0), axis = Math.abs(hx - lx) > Math.abs(hz - lz) ? 'x' : 'z', dir = (axis === 'x' ? hx - lx : hz - lz) > 0 ? 1 : -1;
          c.addCol({ t: 'r', x0: Math.min(p, u), x1: Math.max(p, u), z0: Math.min(q, v), z1: Math.max(q, v), axis, dir, ya: base + y, yb: base + y + FH, mat: 'metal' });
          for (let s = 0; s < 4; s++) { const a1 = sx + L * s / 4, b1 = sx + L * (s + 1) / 4; col(Math.min(a1, b1), Math.max(a1, b1), z1 - 0.02, z1 + 0.04, y + FH * s / 4 + 0.1, y + FH * (s + 1) / 4 + 1.0); }
          rec.stairs.push({ floor: k, escape: true, bottom: [lx, lz], top: [hx, hz], y0: base + k * FH, y1: base + (k + 1) * FH });
        }
        const [dx, dz] = toW(xc, hd - 0.9); (FE.doors || (FE.doors = [])).push({ x: dx, z: dz, y: base + y, out: toW(xc, (z0 + z1) / 2) });
      }
      // ladders: from the alley to the first landing, and from the last one over the parapet
      const ladder = (lx, y0, y1, ex, ez, ey) => {
        for (const s of [-1, 1]) add(Wd.boxGeo(0.035, y1 - y0 + 0.5, 0.035, 1), I, lx + s * 0.2, (y0 + y1) / 2 + 0.25, hd + 0.1); for (let y = y0 + 0.25; y < y1 + 0.4; y += 0.3) add(Wd.boxGeo(0.4, 0.03, 0.03, 1), I, lx, y, hd + 0.1);
        const [x, z] = toW(lx, hd + 0.1), [qx, qz] = toW(lx, hd + 1.1), [wx, wz] = toW(ex, ez); (c.ladders || (c.ladders = [])).push({ x, z, nx: qx - x, nz: qz - z, y0: base + y0, y1: base + y1, ex: wx, ez: wz, ey: base + ey }); return [x, z];
      };
      const o1 = at(1) + 0.55 + 0.33, gy = Wd.heightAt(...toW(o1, hd + 0.5)) - base, lad = ladder(o1, gy, FH + 0.06, at(1) + 0.2, hd + 0.4, FH + 0.06); c.avoid.push([lad[0], lad[1], 1.1]);
      const kl = floors - 1, side = kl & 1 ? 1 : -1, o2 = at(kl) + side * 0.88; if (kl > 1) { ladder(o2, kl * FH + 0.06, topY + 0.88, o2, hd - 0.8, topY + 0.06); }
      else { ladder(at(1) - 0.88, FH + 0.06, topY + 0.88, at(1) - 0.88, hd - 0.8, topY + 0.06); }
      c.avoid.push([...toW((x0 + x1) / 2, hd + 0.8), 1.2]);
    }
    // Round 11h: the cellar: foundation walls down to a floor, stairs beside the ones going up, the rooms for what the
    // building is, a boiler, and for some houses storm doors out to the back yard.
    function basement() {
      const { BH, kind } = bsm, br = bsm.r, K = Z.Under.kit(c, 'cellar'), yF = base - BH, yC = base - 0.19, t = 0.3;
      const B = (lx0, lx1, lz0, lz1) => { const [ax, az] = toW(lx0, lz0), [ex, ez] = toW(lx1, lz1); return [Math.min(ax, ex), Math.max(ax, ex), Math.min(az, ez), Math.max(az, ez)]; };
      const S2 = (lx0, lx1, y0, y1, lz0, lz1, mat, cm, uv) => { const b = B(lx0, lx1, lz0, lz1); return K.solid(b[0], b[1], base + y0, base + y1, b[2], b[3], mat, cm, uv); };
      const wm = kind === 'morgue' ? M.tile : style === 'brick' || kind === 'root' ? M.brick : M.concrete, fm2 = kind === 'flat' ? M.floor : kind === 'morgue' ? M.tile : M.concrete;
      { const b = B(-hw + 0.02, hw - 0.02, -hd + 0.02, hd - 0.02); c.cuts.push(b); K.cave(b[0], b[1], b[2], b[3], yF, yC, false); K.box(b[0], b[1], yF - 0.2, yF, b[2], b[3], fm2, 0.4); K.floor(b[0], b[1], b[2], b[3], yF); }
      { const b = B(xm, hx1, zr0, zr1); K.cave(b[0], b[1], b[2], b[3], yF, base + 0.06, true); }
      // foundation walls, up to the sill all round (the storm doors open through the back one)
      const st0 = -hw + 1.2, st1 = st0 + 1.2, top = 0.02;
      S2(-hw - 0.02, hw + 0.02, -BH - 0.2, top, -hd - 0.02, -hd + t, wm); S2(-hw - 0.02, -hw + t, -BH - 0.2, top, -hd + t, hd - t, wm); S2(hw - t, hw + 0.02, -BH - 0.2, top, -hd + t, hd - t, wm);
      if (bsm.storm) { S2(-hw - 0.02, st0, -BH - 0.2, top, hd - t, hd + 0.02, wm); S2(st1, hw + 0.02, -BH - 0.2, top, hd - t, hd + 0.02, wm); S2(st0, st1, -0.5, top, hd - t, hd + 0.02, wm); }
      else S2(-hw - 0.02, hw + 0.02, -BH - 0.2, top, hd - t, hd + 0.02, wm);
      // the stairs down, in the lane beside the stairs up
      const zAxis = Math.abs(cth) > 0.5, [ka, kb] = toW((xm + hx1) / 2, zr0), [ea, eb] = toW((xm + hx1) / 2, zr1);
      K.stairs(zAxis ? 'z' : 'x', zAxis ? ka : kb, hx1 - xm, zAxis ? kb : ka, zAxis ? eb : ea, base + 0.06, yF, M.wood, { foot: yF - 0.05, walled: true });
      S2(xm - 0.12, xm, -BH, -0.19, zr0, zr1 - 0.15, wm, 'wood');
      const nd = (lx, lz, y, e) => { const [x, z] = toW(lx, lz); return K.node(x, base + y, z, e); };
      const n0 = nd((xm + hx1) / 2, zr0 - 0.6, 0.06, true), n1 = nd((xm + hx1) / 2, zr1 + 0.45, -BH), n2 = nd(xm - 0.75, zr1 + 0.4, -BH), n3 = nd(xm - 0.75, -hd + 1.2, -BH); K.link(n0, n1, n2, n3);
      const ix0 = -hw + t, iz0 = -hd + t, iz1 = hd - t, y0 = -BH;
      const lightB = (lx, lz, o) => { const [x, z] = toW(lx, lz); K.light(x, yC - 0.05, z, o); };
      if (kind === 'flat') {
        // a basement flat: two rooms off a passage beside the stairs
        const px = hx0, mid = (iz0 + iz1) / 2, gap = (z0, z1, d) => { S2(px - 0.06, px + 0.06, y0, -0.19, z0, d - 0.5, M.plaster[1], 'wood'); S2(px - 0.06, px + 0.06, y0 + 2.1, -0.19, d - 0.5, d + 0.5, M.plaster[1], 'wood'); S2(px - 0.06, px + 0.06, y0, -0.19, d + 0.5, z1, M.plaster[1], 'wood'); };
        const d1 = mid - 1.2, d2 = mid + 1.2; gap(iz0, mid, d1); gap(mid, iz1, d2); S2(ix0, px, y0, -0.19, mid - 0.06, mid + 0.06, M.plaster[1], 'wood');
        furnishRoom(ix0, px - 0.06, iz0, mid - 0.06, y0, 0, 0, false, { clear: [{ x0: px - 1.1, x1: px, z0: d1 - 0.6, z1: d1 + 0.6 }], wins: [], doorPts: [] }, 'living');
        furnishRoom(ix0, px - 0.06, mid + 0.06, iz1, y0, 0, 1, false, { clear: [{ x0: px - 1.1, x1: px, z0: d2 - 0.6, z1: d2 + 0.6 }], wins: [], doorPts: [] }, 'bedroom');
        const a = nd(px + 0.6, d1, y0), b = nd(px - 0.8, d1, y0), e = nd(px + 0.6, d2, y0), f = nd(px - 0.8, d2, y0); K.link(n2, e, f); K.link(e, a, b); K.link(a, n3);
        lightB((ix0 + px) / 2, d1, { i: 1.6, d: 8, dead: br() < 0.3 }); lightB((ix0 + px) / 2, d2, { i: 1.4, d: 8, off: br() < 0.4 });
        if (br() < 0.5) { const [x, z] = toW((ix0 + px) / 2, d1); K.spot(x, yF, z, 1); }
      } else {
        const x1 = xm - 0.16, clear = [{ x0: x1 - 1.4, x1: x1 + 0.4, z0: iz0 - 1, z1: iz1 + 1 }]; if (bsm.storm) clear.push({ x0: st0 - 0.2, x1: st1 + 0.2, z0: iz1 - 1.4, z1: iz1 + 1 });
        furnishRoom(ix0, x1, iz0, iz1, y0, 0, 0, false, { clear, wins: [], doorPts: [] }, kind === 'morgue' ? 'morgue' : kind === 'archive' ? 'records' : kind === 'store' ? 'storage' : 'cellar');
        // a spot in the middle of the room clear of the furniture, for the paths
        const pr = rec.rooms[rec.rooms.length - 1].props, openAt = (lx, lz) => !pr.some(o => lx > o.x0 - 0.45 && lx < o.x1 + 0.45 && lz > o.z0 - 0.45 && lz < o.z1 + 0.45);
        const lane = x1 - 0.7; let a = -1; for (const lz of [iz1 - 1.3, 0.8, -0.8, iz0 + 2, iz1 - 2.4]) for (const k of [0.45, 0.6, 0.3]) { const lx = ix0 + (x1 - ix0) * k; let free = a < 0; for (let q = lx; free && q < lane; q += 0.4) if (!openAt(q, lz)) free = false; if (free) { a = nd(lx, lz, y0); const b = nd(lane, lz, y0); K.link(n2, b, a); K.link(b, n3); } }
        lightB((ix0 + x1) / 2, iz0 + 2, { i: 1.5, d: 9, dead: br() < 0.4 }); lightB((ix0 + x1) / 2, iz1 - 2, { i: 1.3, d: 9, off: br() < 0.5 });
        const [sx, sz] = toW(ix0 + 1.6, 0); if (br() < 0.6) K.spot(sx, yF, sz, kind === 'morgue' ? 3 : 1);
      }
      // the boiler, its pipes along the ceiling
      { const [x, z] = toW(hw - t - 0.55, -hd + t + 0.6); K.mesh(Z.Geo.cylinder(0.38, 0.38, 1.7, 16), M.rust, x, yF + 0.95, z); c.addCol({ t: 'c', x, z, r: 0.4, y0: yF, y1: yF + 1.8, mat: 'metal' }); K.mesh(Z.Geo.cylinder(0.08, 0.08, yC - yF - 1.7, 8), M.steel, x, (yC + yF + 1.7) / 2, z);
        const b = B(-hw + 0.5, hw - 0.9, -hd + 0.55, -hd + 0.62); K.box(b[0], b[1], yC - 0.11, yC - 0.03, b[2], b[3], M.rust); }
      if (bsm.storm) {
        // storm doors: a stairwell of its own out to the yard, two sloping doors, one thrown open
        const run = 3.7, zo = hd + run, xc = (st0 + st1) / 2, [wx, wz] = toW(xc, zo + 0.3), gy = Wd.heightAt(wx, wz) + 0.04, [gx, gz] = toW(xc, hd), [ox2, oz2] = toW(xc, zo);
        const b = B(st0, st1, hd - t - 0.05, zo); K.cave(b[0], b[1], b[2], b[3], yF, gy, true); const cb = B(st0, st1, hd - 0.03, zo); c.cuts.push(cb); { const q = B(st0, st1, hd - t - 0.05, hd + 0.1); K.box(q[0], q[1], yF - 0.2, yF, q[2], q[3], M.concrete); }
        K.stairs(zAxis ? 'z' : 'x', zAxis ? gx : gz, st1 - st0, zAxis ? oz2 : ox2, zAxis ? gz : gx, gy, yF, M.concrete, { foot: yF - 0.05, walled: true });
        for (const s of [-1, 1]) { const q = B(s < 0 ? st0 - 0.2 : st1, s < 0 ? st0 : st1 + 0.2, hd, zo + 0.15); K.solid(q[0], q[1], yF - 0.2, gy + 0.16, q[2], q[3], M.concrete); }
        for (const s of [-1, 1]) { const dl = new Z.S.Group(), lf = new Z.S.Mesh(Wd.boxGeo(0.62, 0.06, 1.9, 1), M.wood); lf.position.set(0.31, 0, 0); dl.add(lf); const h2 = new Z.S.Mesh(Wd.boxGeo(0.05, 0.05, 0.3, 1), M.iron); h2.position.set(0.5, 0.06, 0); dl.add(h2); const [qx, qz] = toW(s < 0 ? st0 - 0.1 : st1 + 0.1, hd + 1.0); dl.position.set(qx - c.ox, gy + 0.2, qz - c.oz); dl.rotation.set(0, theta + (s < 0 ? 0 : Math.PI), s < 0 ? 2.3 : 1.9); K.g.add(dl); }
        const o0 = nd(xc, zo + 0.7, gy - base, true), o1 = nd(xc, hd - t - 0.7, y0); K.link(o0, o1, n2); const [ax, az] = toW(xc, hd + 2.0); c.avoid.push([ax, az, 2.8]); { const q = B(st0 - 0.3, st1 + 0.3, hd, zo + 0.6); c.cover.push(q); }
        rec.storm = { x: wx, z: wz };
      }
      const [mx, mz] = toW(0, 0); rec.cellar = { kind, yF, top: K.sys.nodes[n0], foot: K.sys.nodes[n1], room: K.sys.nodes[n3] };
      K.done({ near: [[mx, mz, 17]] });
    }
    function mergeOps(ops) { return ops.sort((a, b) => a.a - b.a).filter((o, i, arr) => i === 0 || o.a > arr[i - 1].b + 0.05); }
    function lootAt(lx, lz, y, tier, on) { const [x, z] = toW(lx, lz), L = { x, z, y: base + y, tier }; c.loot.push(L); if (on) { const h = restOn(on, lx, lz, y + 0.12); if (h != null && h < y && h > y - 1.3) Object.defineProperty(L, 'rest', { value: base + h + 0.004 }); } } // `rest`: where a bag really lies, only for the eye
    // the height of what is under a bag put down at (lx, lz): the belt beside the till, the shelf board, the seat
    var restObj, restTri, restN; // (var: a cellar is furnished before this line is reached) the triangles of the piece asked about last, those that face up only
    function restOn(obj, lx, lz, from) {
      if (restObj !== obj) {
        restObj = obj; restN = 0; const M4 = new Z.M.Matrix4(); obj.updateMatrix();
        obj.traverse(o => { const G0 = o.isMesh && !o.isInstancedMesh && o.geometry, pa = G0 && G0.attributes.position; if (!pa) return; M4.identity(); for (let n = o; n; n = n.parent) { n.updateMatrix(); M4.premultiply(n.matrix); if (n === obj) break; }
          const N = pa.count, S3 = pa.array, e = M4.elements, Q = new Float32Array(N * 3); for (let i = 0; i < N * 3; i += 3) { const a = S3[i], b = S3[i + 1], d = S3[i + 2]; Q[i] = e[0] * a + e[4] * b + e[8] * d + e[12]; Q[i + 1] = e[1] * a + e[5] * b + e[9] * d + e[13]; Q[i + 2] = e[2] * a + e[6] * b + e[10] * d + e[14]; }
          const I = G0.index && G0.index.array, T = I ? I.length : N; for (let t = 0; t < T; t += 3) { const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, d = (I ? I[t + 2] : t + 2) * 3, D = (Q[b + 2] - Q[d + 2]) * (Q[a] - Q[d]) + (Q[d] - Q[b]) * (Q[a + 2] - Q[d + 2]); if (D < 1e-6 && D > -1e-6) continue; if (!restTri || restN + 10 > restTri.length) { const big = new Float32Array(restTri ? restTri.length * 2 : 40000); if (restTri) big.set(restTri); restTri = big; } const R = restTri; R[restN] = Q[a]; R[restN + 1] = Q[a + 1]; R[restN + 2] = Q[a + 2]; R[restN + 3] = Q[b]; R[restN + 4] = Q[b + 1]; R[restN + 5] = Q[b + 2]; R[restN + 6] = Q[d]; R[restN + 7] = Q[d + 1]; R[restN + 8] = Q[d + 2]; R[restN + 9] = D; restN += 10; } });
      }
      let best = null; const R = restTri;
      for (let t = 0; t < restN; t += 10) {
        const ax = R[t] - lx, az = R[t + 2] - lz, bx = R[t + 3] - lx, bz = R[t + 5] - lz, dx = R[t + 6] - lx, dz = R[t + 8] - lz;
        if ((ax > 0.17 && bx > 0.17 && dx > 0.17) || (ax < -0.17 && bx < -0.17 && dx < -0.17) || (az > 0.17 && bz > 0.17 && dz > 0.17) || (az < -0.17 && bz < -0.17 && dz < -0.17)) continue;
        if (best != null && R[t + 1] <= best && R[t + 4] <= best && R[t + 7] <= best) continue; const D = R[t + 9];
        for (let k = 0; k < 5; k++) { const px = k ? (k & 1 ? 0.15 : -0.15) : 0, pz = k ? (k < 3 ? 0.1 : -0.1) : 0, p = ((bz - dz) * (px - dx) + (dx - bx) * (pz - dz)) / D, q = ((dz - az) * (px - dx) + (ax - dx) * (pz - dz)) / D; if (p < 0 || q < 0 || p + q > 1) continue; const h = p * R[t + 1] + q * R[t + 4] + (1 - p - q) * R[t + 7]; if (h <= from && (best == null || h > best)) best = h; }
      }
      return best;
    }
    function lightAt(lx, lz, y, f) {
      const [x, z] = toW(lx, lz);
      const on = r() < 0.6; add(Z.Geo.sphere(0.08, 8, 6), on ? M.lampGlass : M.lampOff, lx, y, lz);
      add(Z.Geo.cylinder(0.005, 0.005, 0.3, 3), M.rubber, lx, y + 0.17, lz);
      let hue = 0xffb46a; if (r() < 0.6) { hue = r() < 0.7 ? 0xffb46a : 0xcfe0ff; r(); } // the draws of old, so nothing after them moves
      if (on) c.emitters.push({ x, y: base + y - 0.1, z, color: new Z.M.Color(hue), i: 1.6, d: 9, flick: 0.08, always: true }); // a lamp that glows also lights the room
    }
    function colFurn(lx0, lx1, lz0, lz1, y0, h, mat = 'wood') { return colBox(lx0, lx1, lz0, lz1, y0, y0 + h, mat); }
    function furnishRoom(x0, x1, z0, z1, y, f, idx, shop, keep, force) {
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (w < 1.8 || d < 1.8) return;
      const kinds = shop ? ['shop'] : f === 0 ? ['living', 'kitchen', 'office', 'living'] : city ? ['office', 'bedroom', 'living', 'storage'] : ['bedroom', 'bedroom', 'bath', 'storage'];
      let kind = shop ? (Wd.gen >= 8 && SHOP8[use]) || 'shop' : kinds[(r() * kinds.length) | 0];
      if (G3 && !shop) { const fl = ROOMS[use] || (camp15 && Z.Camps.ROOMS[use]) || ROOMS.house, list = (rec.planned && rec.planned[f]) || fl[Math.min(f, fl.length - 1)]; kind = list[idx % list.length]; }
      if (force) kind = force; // round 11h: cellars
      const room = { x0, x1, z0, z1, y, f, kind, clear: keep.clear, wins: keep.wins, doorPts: keep.doorPts, props: [] };
      rec.rooms.push(room);
      const tossed = ruin ? 0.35 : 0.1; // chance a small piece is knocked over
      const over = (p, q, m = 0) => p.x0 < q.x1 + m && p.x1 > q.x0 - m && p.z0 < q.z1 + m && p.z1 > q.z0 - m;
      const slide = { on: false }; // round 11i: a laid-out room slides a piece along a little, never to its far side
      // Place a piece with its real bounds: it sits on the floor, stays inside the room's walls, keeps off every other
      // piece and out of doorways, and nothing tall stands in front of a window. If the spot is taken it tries the
      // mirrored spots, and if none works the piece is left out rather than clipped in.
      const place = (obj, lx, lz, ry, tag) => {
        obj.rotation.set(0, 0, 0); obj.position.set(0, 0, 0); obj.updateMatrixWorld(true);
        const tall = _bb.setFromObject(obj).max.y;
        const tip = tall < 1.2 && r() < tossed ? (r() < 0.5 ? 1 : -1) : 0;
        for (const [px, pz, pr] of slide.on ? [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35], [0.7, 0], [-0.7, 0]].map(q => [lx + q[0], lz + q[1], ry]) : [[lx, lz, ry], [lx, 2 * cz - lz, ry], [2 * cx - lx, lz, ry + Math.PI], [2 * cx - lx, 2 * cz - lz, ry + Math.PI]]) {
          for (const tp of tip ? [tip, 0] : [0]) {
            obj.position.set(px, y, pz); obj.rotation.set(0, pr, tp * Math.PI / 2); obj.updateMatrixWorld(true);
            _bb.setFromObject(obj); obj.position.y += y - _bb.min.y;
            const fp = { x0: _bb.min.x, x1: _bb.max.x, z0: _bb.min.z, z1: _bb.max.z, h: _bb.max.y - _bb.min.y };
            if (fp.x0 < x0 + 0.005 || fp.x1 > x1 - 0.005 || fp.z0 < z0 + 0.005 || fp.z1 > z1 - 0.005) continue;
            if (room.props.some(o => over(o, fp, 0.02)) || keep.clear.some(o => over(o, fp))) continue;
            if (fp.h > 0.95 && keep.wins.some(o => over(o, fp))) continue;
            fp.top = y + fp.h; fp.y = y; fp.tag = tag || ''; fp.tipped = !!tp; Object.defineProperty(fp, 'obj', { value: obj });
            room.props.push(fp);
            if (Wd.gen >= 16 && (tag === 'chair' || tag === 'stool')) { // round 15: a chair is a loose body: it slides, tips over and can be thrown about (physics.js)
              const [qx, qz] = toW((fp.x0 + fp.x1) / 2, (fp.z0 + fp.z1) / 2); c.dyn.push({ kind: tag, x: qx, z: qz, y: base + y + 0.01, rot: theta + pr, down: !!tp }); return fp;
            }
            obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
            const info = FURN_NAMES[tag] || ['Furniture', 'wood', 55];
            const fCol = colFurn(fp.x0 + 0.02, fp.x1 - 0.02, fp.z0 + 0.02, fp.z1 - 0.02, y, fp.h, info[1]);
            // Merge each furniture item into 1-2 draw calls + cull beyond 24m + skip outdoor sun shadow pass (huge FPS win while 100% destructible!)
            if (Z.Destruct && c.keep) {
              const dress = () => { if (!(Z.Furn && Z.Furn.dress(obj, bx + px, bz + pz, kind))) Wd.mergeGroupByMat(obj); obj.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }); };
              if (c.late) c.late.push(dress); else dress(); // (the finished model comes once the whole block stands, a piece at a time)
              obj.userData.cullRadius = Math.max(fp.x1 - fp.x0, fp.z1 - fp.z0, fp.h) * 0.85;
              obj.userData.cullDist = 24;
              g.add(obj);
              c.keep.push(obj);
              const [fwx, fwz] = toW((fp.x0 + fp.x1) * 0.5, (fp.z0 + fp.z1) * 0.5);
              Z.Destruct.register({
                kind: tag === 'crate' ? 'crate' : 'furniture', name: info[0], mat: info[1], hp: info[2],
                floor: f, building: rec, loadBearing: false,
                x: fwx, y: base + y, z: fwz, w: fp.x1 - fp.x0, h: fp.h, d: fp.z1 - fp.z0, yaw: theta + pr,
                mesh: obj, col: fCol, chunk: c,
              });
            } else {
              g.add(obj);
            }
            return fp;
          }
        }
        return null;
      };
      const lootOn = (fp, dy = 0) => { if (fp) lootAt((fp.x0 + fp.x1) / 2, (fp.z0 + fp.z1) / 2, fp.top + 0.02 + dy, fp.tier || 0, fp.obj); };
      const RX = IN && !force && (IN.has(kind) || (Wd.gen >= 14 && Z.Rural && Z.Rural.rooms[kind])) ? { ...IN.tools({ Wd, M, add, colBox, toW, base, c, rec, room, keep, over, g, r, f, FH, theta, inMat: fin ? fin.walls[0] : inMats[0], y }), Wd, M, r, rec, c, use, f, y, x0, x1, z0, z1, w, d, cx, cz, hw, hd, FH, hx1, frontDoorX, place, lootOn, lootAt, add, grp, fm: FM(), bx: (a, b, q) => Wd.boxGeo(a, b, q, 1), furn: { shelf, counter, chair, cabinet, desk, table, stool, booth, freezer, fridge, reel, locker, bench }, keep } : null;
      if (RX && Wd.gen >= 14 && Z.Rural && Z.Rural.rooms[kind]) { slide.on = true; Z.Rural.rooms[kind](RX); slide.on = false; } // round 11j: the corners that were missing
      if (RX && IN.has(kind)) {
        slide.on = true; IN.room(kind, RX); slide.on = false;
      } else {
      if (r() < 0.7) { const rug = new Z.S.Mesh(Wd.boxGeo(Math.min(2.4, w - 0.6), 0.015, Math.min(1.6, d - 0.6), 0.6), M.carpet); rug.position.set(cx, y + 0.01, cz); g.add(rug); if (fin) Z.Furn.rug(rug, bx + cx, bz + cz, fin); }
      if (kind === 'shop') {
        for (let i = 0; i < 3; i++) { const sx = x0 + 1.2 + i * (w - 2) / 2.5; if (sx > x1 - 0.8) break; const sh = place(shelf(Math.min(2.6, d - 2.2)), sx, cz + 0.5, Math.PI / 2, 'shelf'); if (sh) { sh.tier = 1; lootOn(sh, -0.75); } }
        const ct = place(counter(), x1 - 0.6, z0 + 1.6, Math.PI / 2, 'counter'); if (ct) { ct.tier = 1; lootOn(ct); }
      } else if (kind === 'living') {
        place(sofa(), x0 + 0.47, cz, Math.PI / 2, 'sofa');
        lootOn(place(table(1.1, 0.7, 0.45), x0 + 1.75, cz, Math.PI / 2, 'table'));
        if (r() < 0.8) place(tvStand(), x1 - 0.25, cz, -Math.PI / 2, 'tv');
        if (d > 3.2) place(shelf(1.2), cx, z1 - 0.25, Math.PI, 'shelf');
        if (r() < 0.6) place(chair(), x0 + 1.75, cz + 1.0, Math.PI, 'chair');
      } else if (kind === 'kitchen') {
        const cl = Math.min(2.6, d - 1.4), ct = place(counter(cl), x0 + 0.345, z0 + 0.1 + cl / 2, Math.PI / 2, 'counter');
        place(fridge(), x0 + 0.38, (ct ? ct.z1 : z0) + 0.42, Math.PI / 2, 'fridge');
        const tb = place(table(1.2, 0.8, 0.76), cx + 0.4, cz + 0.2, 0, 'table');
        if (tb) for (const s of [-1, 1]) place(chair(), (tb.x0 + tb.x1) / 2 + s * 0.85, (tb.z0 + tb.z1) / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2, 'chair');
        lootOn(tb); lootOn(ct);
      } else if (kind === 'office') {
        const dk = place(desk(), cx, cz - 0.3, 0, 'desk');
        if (dk) place(chair(), (dk.x0 + dk.x1) / 2, dk.z1 + 0.28, Math.PI, 'chair');
        place(cabinet(), x0 + 0.29, z0 + 0.3, Math.PI / 2, 'cabinet');
        if (d > 3.5) { const d2 = place(desk(), cx, z1 - 0.36, Math.PI, 'desk'); if (d2) place(chair(), (d2.x0 + d2.x1) / 2, d2.z0 - 0.28, 0, 'chair'); }
        if (dk) { dk.tier = 1; lootOn(dk); }
      } else if (kind === 'bedroom') {
        const bd = place(bed(), x0 + 1.07, z0 + 0.1 + 0.76, Math.PI / 2, 'bed');
        place(cabinet(1.0, 1.9), x1 - 0.29, z1 - 0.6, -Math.PI / 2, 'wardrobe');
        lootOn(place(table(0.5, 0.4, 0.55), x0 + 0.27, bd ? (bd.z0 < cz ? bd.z1 + 0.25 : bd.z0 - 0.25) : z0 + 0.3, 0, 'nightstand'));
      } else if (kind === 'bath') {
        const tub = new Z.S.Group(); const tb = new Z.S.Mesh(Wd.boxGeo(1.6, 0.55, 0.75, 1), M.tile); tb.position.y = 0.28; tub.add(tb);
        place(tub, x0 + 0.81, z0 + 0.39, 0, 'tub');
        lootOn(place(cabinet(0.6, 0.85), x1 - 0.29, cz, -Math.PI / 2, 'cabinet'));
      } else if (kind === 'reception') {
        // a front counter, a row of waiting chairs, a filing cabinet
        const ct = place(counter(Math.min(2.6, w - 1.4)), cx, z0 + 1.1, 0, 'counter'); if (ct) { ct.tier = 1; lootOn(ct); }
        for (let i = 0; i < 4; i++) place(chair(), x0 + 0.35, cz - 0.9 + i * 0.6, Math.PI / 2, 'chair');
        place(cabinet(), x1 - 0.3, z1 - 0.35, -Math.PI / 2, 'cabinet');
      } else if (kind === 'meeting') {
        const tb = place(table(Math.min(2.6, w - 1.8), 1.0, 0.76), cx, cz, 0, 'table');
        if (tb) for (let i = 0; i < 3; i++) for (const s of [-1, 1]) place(chair(), tb.x0 + 0.35 + i * (tb.x1 - tb.x0 - 0.7) / 2, s < 0 ? tb.z0 - 0.32 : tb.z1 + 0.32, s < 0 ? 0 : Math.PI, 'chair');
        if (tb) { tb.tier = 1; lootOn(tb); }
      } else if (kind === 'records' || kind === 'armory') {
        // rows of filing cabinets, or steel racks of boxed gear
        for (let i = 0; i < 5; i++) {
          const sx = x0 + 0.8 + i * 1.35; if (sx > x1 - 0.5) break;
          const it = kind === 'records' ? place(cabinet(0.5, 1.3), sx, z0 + 0.32, 0, 'cabinet') : place(shelf(Math.min(2.2, d - 1.8)), sx, cz, Math.PI / 2, 'shelf');
          if (it && i === 0) { it.tier = kind === 'armory' ? 2 : 1; lootOn(it); }
        }
        if (kind === 'records') place(desk(), cx, z1 - 0.5, Math.PI, 'desk');
      } else if (kind === 'lockers') {
        for (let i = 0; i < 7; i++) { const sx = x0 + 0.3 + i * 0.52; if (sx > x1 - 0.3) break; const lk = place(locker(), sx, z0 + 0.28, 0, 'locker'); if (lk && i === 2) lootOn(lk); }
        place(bench(Math.min(2.4, w - 1.2)), cx, cz + 0.4, 0, 'bench');
      } else if (kind === 'bunks') {
        for (let i = 0; i < 3; i++) { const bz = z0 + 1.1 + i * 2.25; if (bz > z1 - 1.0) break; const bk = place(bunk(), x0 + 1.0, bz, Math.PI / 2, 'bunk'); if (bk && i === 0) lootOn(bk); }
        place(locker(), x1 - 0.3, z0 + 0.4, -Math.PI / 2, 'locker');
        place(locker(), x1 - 0.3, z0 + 0.95, -Math.PI / 2, 'locker');
      } else if (kind === 'cells') {
        // locked holding cells along the far wall, a desk to watch them from
        for (let i = 0; i < 3; i++) { const sx = x0 + 1.05 + i * 2.15; if (sx > x1 - 1.0) break; place(cage(), sx, z1 - 1.05, 0, 'cage'); }
        const dk = place(desk(), cx, z0 + 0.6, 0, 'desk'); if (dk) { dk.tier = 1; lootOn(dk); }
      } else if (kind === 'bay') {
        // the engine bay: hose reels and gear racks along the walls, lockers, the floor kept clear for the engine
        for (let i = 0; i < 3; i++) place(reel(), x1 - 0.35, z0 + 1.0 + i * 1.3, -Math.PI / 2, 'reel');
        const rk = place(shelf(1.8), x1 - 0.3, z1 - 1.4, -Math.PI / 2, 'rack'); if (rk) { rk.tier = 1; lootOn(rk, -0.75); }
        for (let i = 0; i < 4; i++) place(locker(), x0 + 0.3 + i * 0.52, z1 - 0.28, Math.PI, 'locker');
        // painted lines where the engine parks
        for (const sx of [x0 + 0.5, Math.min(x1 - 1.2, x0 + 3.9)]) add(Wd.boxGeo(0.1, 0.012, d - 2.2, 1), M.paint, sx, y + 0.012, cz - 0.4);
      } else if (kind === 'courtroom') {
        // the judge's bench raised at the back, a witness chair beside it, rows of benches facing it
        const jb = place(judgeBench(Math.min(3.0, w - 2.2)), cx, z1 - 0.95, Math.PI, 'judge'); if (jb) { jb.tier = 2; lootOn(jb); }
        place(chair(), jb ? Math.min(x1 - 0.5, jb.x1 + 0.6) : x1 - 0.6, z1 - 1.0, Math.PI, 'chair');
        for (let i = 0; i < 5; i++) { const bz = z0 + 1.3 + i * 1.05; if (bz > z1 - 2.8) break; for (const sd of [-1, 1]) place(bench(Math.min(2.6, (w - 2.0) / 2)), cx + sd * ((w - 2.0) / 4 + 0.3), bz, Math.PI, 'bench'); }
      } else if (kind === 'diner') {
        // round 11d: a counter with stools down one side, booths under the front windows, tables between
        const cl = Math.min(4.2, d - 2.2), ct = place(counter(cl), x1 - 0.5, cz + 0.6, -Math.PI / 2, 'counter'); if (ct) { ct.tier = 1; lootOn(ct); }
        if (ct) for (let i = 0; i < 5; i++) { const sz = ct.z0 + 0.35 + i * (ct.z1 - ct.z0 - 0.7) / 4; place(stool(), ct.x0 - 0.42, sz, 0, 'stool'); }
        for (let i = 0; i < 3; i++) { const bz = z0 + 1.2 + i * 1.9; if (bz > z1 - 1.0) break; place(booth(), x0 + 0.95, bz, Math.PI / 2, 'booth'); }
        const tb = place(table(0.8, 0.8, 0.76), cx - 0.2, cz + 1.0, 0, 'table'); if (tb) for (const sd of [-1, 1]) place(chair(), (tb.x0 + tb.x1) / 2 + sd * 0.7, (tb.z0 + tb.z1) / 2, sd > 0 ? -Math.PI / 2 : Math.PI / 2, 'chair');
        place(fridge(), x1 - 0.4, z1 - 0.45, Math.PI, 'fridge');
      } else if (kind === 'bar') {
        // a long bar with stools and a back shelf of bottles, a few small tables, a pool table if there is room
        const bl = Math.min(4.4, d - 2.0), bc = place(barTop(bl), x1 - 1.3, cz, -Math.PI / 2, 'bar'); if (bc) { bc.tier = 1; lootOn(bc); }
        if (bc) for (let i = 0; i < 5; i++) place(stool(), bc.x0 - 0.42, bc.z0 + 0.4 + i * (bc.z1 - bc.z0 - 0.8) / 4, 0, 'stool');
        const sh = place(shelf(Math.min(2.6, d - 2.6)), x1 - 0.28, cz, -Math.PI / 2, 'shelf'); if (sh) { sh.tier = 1; lootOn(sh, -0.75); }
        for (let i = 0; i < 2; i++) { const tb = place(table(0.75, 0.75, 0.76), x0 + 1.2, z0 + 1.4 + i * 2.2, 0, 'table'); if (tb) { place(chair(), tb.x0 - 0.35, (tb.z0 + tb.z1) / 2, Math.PI / 2, 'chair'); place(chair(), tb.x1 + 0.35, (tb.z0 + tb.z1) / 2, -Math.PI / 2, 'chair'); } }
        if (w > 5.2) place(poolTable(), cx - 0.4, z1 - 1.4, 0, 'table');
      } else if (kind === 'barber') {
        // two chairs facing the mirror on the side wall, a bench to wait on by the window
        for (let i = 0; i < 2; i++) place(barberChair(), x0 + 1.15, cz - 0.8 + i * 1.6, -Math.PI / 2, 'barber');
        add(Wd.boxGeo(0.02, 1.0, Math.min(3.2, d - 1.6), 1), M.glass, x0 + 0.02, y + 1.45, cz).castShadow = false; // the mirror
        const ct = place(counter(Math.min(2.2, d - 2.4)), x0 + 0.33, cz, Math.PI / 2, 'counter'); if (ct) lootOn(ct);
        place(bench(Math.min(2.2, w - 1.6)), cx + 0.6, z0 + 0.4, 0, 'bench');
      } else if (kind === 'press') {
        // the press in the middle, type cases and paper on the benches round it
        const pr = place(pressMachine(), cx, cz, 0, 'press'); if (pr) { pr.tier = 1; lootOn(pr); }
        place(table(1.8, 0.7, 0.9), x0 + 0.4 + 0.35, cz, Math.PI / 2, 'table');
        place(cabinet(0.9, 1.1), x1 - 0.3, z0 + 0.7, -Math.PI / 2, 'cabinet');
        place(cabinet(0.9, 1.1), x1 - 0.3, z1 - 0.7, -Math.PI / 2, 'cabinet');
      } else if (kind === 'hall') {
        // a town meeting hall: a table and podium at the far end, rows of chairs facing them, a flag
        const tb = place(table(Math.min(3.0, w - 2.4), 0.9, 0.76), cx, z1 - 1.2, 0, 'table'); if (tb) { tb.tier = 1; lootOn(tb); }
        place(podium(), cx + Math.min(2.0, w / 2 - 0.8), z1 - 2.2, Math.PI, 'podium');
        for (let row = 0; row < 5; row++) { const rz = z0 + 1.4 + row * 1.0; if (rz > z1 - 3.0) break; for (let i = 0; i < 6; i++) { const rx = x0 + 0.9 + i * 0.75; if (rx > x1 - 0.7 || Math.abs(rx - cx) < 0.5) continue; place(chair(), rx, rz, 0, 'chair'); } }
      } else if (kind === 'waiting') {
        // a rail depot's waiting room: rows of benches and the ticket window
        const ct = place(counter(Math.min(2.6, w - 1.6)), cx, z1 - 0.5, Math.PI, 'counter'); if (ct) { ct.tier = 1; lootOn(ct); }
        for (let row = 0; row < 3; row++) { const rz = z0 + 1.5 + row * 1.5; if (rz > z1 - 2.0) break; for (const sd of [-1, 1]) place(bench(Math.min(2.4, (w - 2.2) / 2)), cx + sd * ((w - 2.2) / 4 + 0.35), rz, Math.PI, 'bench'); }
      } else if (kind === 'aisles') {
        // round 11e: a grocery: long aisles of shelving, freezers along the back wall, checkouts by the door
        for (let i = 0; i < 4; i++) { const sx = x0 + 1.6 + i * 1.9; if (sx > x1 - 1.6) break; const sh = place(shelf(Math.min(5.0, d - 4.6)), sx, cz + 0.9, Math.PI / 2, 'shelf'); if (sh && i % 2 === 0) { sh.tier = 1; lootOn(sh, -0.75); } }
        for (let i = 0; i < 3; i++) place(freezer(), x0 + 1.0 + i * 1.5, z1 - 0.45, Math.PI, 'freezer');
        for (let i = 0; i < 2; i++) { const ck = place(counter(1.4), x0 + 1.4 + i * 2.2, z0 + 1.6, 0, 'counter'); if (ck && i === 0) lootOn(ck); }
      } else if (kind === 'racks') {
        // a hardware store: steel racks of stock, a long counter, lumber stacked at the back
        for (let i = 0; i < 3; i++) { const sx = x0 + 1.5 + i * 2.0; if (sx > x1 - 1.5) break; const sh = place(shelf(Math.min(4.6, d - 4.4)), sx, cz + 0.7, Math.PI / 2, 'rack'); if (sh) { sh.tier = 1; if (i === 1) lootOn(sh, -0.75); } }
        const ct = place(counter(Math.min(3.0, w - 2.4)), cx, z0 + 1.5, 0, 'counter'); if (ct) lootOn(ct);
        for (let k = 0; k < 3; k++) place(table(2.4, 0.5, 0.3 + k * 0.12), x0 + 1.4, z1 - 0.4 - k * 0.6, 0, 'crate');
      } else if (kind === 'garage') {
        // an auto shop: a car up on a two-post lift in the bay, tool chests and a bench along the wall, tyres
        const lx1 = Math.min(frontDoorX - 1.0, -hw + 4.3), lmx = (x0 + lx1) / 2, lz = cz - 0.2;
        for (const sd of [-1, 1]) { add(Wd.boxGeo(0.3, 3.2, 0.3, 1), M.paint, lmx + sd * 1.75, y + 1.6, lz); colBox(lmx + sd * 1.75 - 0.16, lmx + sd * 1.75 + 0.16, lz - 0.16, lz + 0.16, y, y + 3.2, 'metal'); for (const dz of [-0.9, 0.9]) add(Wd.boxGeo(0.12, 0.08, 1.0, 1), M.steel, lmx + sd * 1.25, y + 1.25, lz + dz); }
        const car = Wd.makeCar(r); car.rotation.y = Math.PI / 2; car.position.set(lmx, y + 1.3, lz); car.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.add(car);
        colBox(lmx - 0.9, lmx + 0.9, lz - 2.2, lz + 2.2, y + 1.3, y + 2.9, 'metal'); // you can walk under it
        for (let i = 0; i < 3; i++) { const tc = place(cabinet(0.75, 1.1), x1 - 0.3, z0 + 0.9 + i * 0.9, -Math.PI / 2, 'cabinet'); if (tc && i === 1) { tc.tier = 1; lootOn(tc); } }
        place(table(2.2, 0.7, 0.9), x1 - 0.4, z1 - 1.6, -Math.PI / 2, 'table');
        for (let k = 0; k < 4; k++) add(Z.Geo.torus(0.3, 0.11, 8, 14), M.rubber, x1 - 0.5, y + 0.11 + k * 0.22, z1 - 0.45).rotation.x = Math.PI / 2;
      } else if (kind === 'stacks') {
        // a library: rows of bookcases, reading tables with chairs, the desk by the door
        for (let i = 0; i < 4; i++) { const sx = x0 + 1.2 + i * 1.7; if (sx > x1 - 1.2) break; const sh = place(shelf(Math.min(4.0, d - 4.4)), sx, cz + 1.0, Math.PI / 2, 'shelf'); if (sh && i === 0) lootOn(sh, -0.75); }
        const tb = place(table(1.6, 0.9, 0.76), cx, z0 + 1.7, 0, 'table'); if (tb) for (const sd of [-1, 1]) place(chair(), (tb.x0 + tb.x1) / 2 + sd * 0.4, tb.z1 + 0.32, Math.PI, 'chair');
        const dk = place(desk(), x1 - 1.0, z0 + 0.9, Math.PI, 'desk'); if (dk) { dk.tier = 1; lootOn(dk); }
      } else if (kind === 'exam') {
        // a vet's exam room: the steel table, a cabinet of supplies, kennels along the wall
        const et = grp([[Wd.boxGeo(1.2, 0.05, 0.6, 1), M.steel, 0, 0.9, 0], [Z.Geo.cylinder(0.06, 0.06, 0.88, 8), M.steel, 0, 0.44, 0], [Wd.boxGeo(0.5, 0.04, 0.4, 1), M.steel, 0, 0.02, 0]]);
        place(et, cx, cz, 0, 'table');
        const cb = place(cabinet(0.9, 1.8), x0 + 0.3, z0 + 0.7, Math.PI / 2, 'cabinet'); if (cb) { cb.tier = 2; lootOn(cb); }
        for (let i = 0; i < 3; i++) { const kz = z0 + 0.6 + i * 0.85; if (kz > z1 - 0.5) break; place(grp([[Wd.boxGeo(0.8, 0.7, 0.75, 1), M.iron, 0, 0.35, 0], [Wd.boxGeo(0.7, 0.6, 0.02, 1), M.glass, 0, 0.35, 0.38]]), x1 - 0.45, kz, -Math.PI / 2, 'cage'); }
      } else if (kind === 'classroom') {
        // a classroom: rows of desks facing the board, the teacher's desk
        add(Wd.boxGeo(Math.min(3.0, w - 1.2), 1.1, 0.03, 1), M.signal, cx, y + 1.5, z1 - 0.02).castShadow = false;
        const dk = place(desk(), cx, z1 - 1.0, Math.PI, 'desk'); if (dk) lootOn(dk);
        for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) { const px = x0 + 0.8 + i * 1.1, pz = z0 + 0.9 + row * 1.05; if (px > x1 - 0.6 || pz > z1 - 2.0) continue; const sd = place(table(0.6, 0.45, 0.7), px, pz, 0, 'table'); if (sd) place(chair(), (sd.x0 + sd.x1) / 2, sd.z0 - 0.3, 0, 'chair'); }
      } else if (kind === 'gym') {
        // a rec centre gym: a hoop at each end, bleachers down one side, court lines on the floor
        for (const sd of [-1, 1]) {
          const hz = sd < 0 ? z0 + 0.3 : z1 - 0.3;
          add(Wd.boxGeo(0.12, 3.0, 0.12, 1), M.steel, cx, y + 1.5, hz); colBox(cx - 0.08, cx + 0.08, hz - 0.08, hz + 0.08, y, y + 3.0, 'metal');
          add(Wd.boxGeo(1.6, 1.0, 0.05, 1), M.paintW, cx, y + 3.2, hz - sd * 0.35); add(Z.Geo.torus(0.23, 0.02, 6, 14), M.paint, cx, y + 2.9, hz - sd * 0.65).rotation.x = Math.PI / 2;
        }
        for (let k = 0; k < 3; k++) { add(Wd.boxGeo(0.6, 0.4 * (k + 1), Math.min(6, d - 3), 1), M.wood, x0 + 0.3 + k * 0.6, y + 0.2 * (k + 1), cz); colBox(x0 + k * 0.6, x0 + 0.6 + k * 0.6, cz - Math.min(3, d / 2 - 1.5), cz + Math.min(3, d / 2 - 1.5), y, y + 0.4 * (k + 1), 'wood'); }
        for (const lz of [cz, z0 + 1.2, z1 - 1.2]) add(Wd.boxGeo(Math.min(w - 3, 6), 0.012, 0.06, 1), M.paintW, cx + 0.8, y + 0.012, lz);
        const bl = place(cabinet(1.2, 0.9), x1 - 0.35, z0 + 1.0, -Math.PI / 2, 'crate'); if (bl) lootOn(bl);
      } else if (kind === 'dept') {
        // round 11f: a department store floor: clothes rails in rows, mannequins, a counter
        for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
          const px = x0 + 1.4 + i * 2.2, pz = z0 + 2.0 + row * 2.0; if (px > x1 - 1.2 || pz > z1 - 1.0) continue;
          const rail = grp([[Wd.boxGeo(1.4, 0.03, 0.03, 1), M.steel, 0, 1.45, 0], [Wd.boxGeo(0.03, 1.45, 0.4, 1), M.steel, -0.68, 0.72, 0], [Wd.boxGeo(0.03, 1.45, 0.4, 1), M.steel, 0.68, 0.72, 0], [Wd.boxGeo(1.3, 0.8, 0.35, 1), r() < 0.5 ? M.fabric : M.fabricB, 0, 0.95, 0]]);
          const rl = place(rail, px, pz, 0, 'rack'); if (rl && row === 1 && i === 1) { rl.tier = 1; lootOn(rl, -0.5); }
        }
        for (let k = 0; k < 2; k++) place(grp([[Z.Geo.cylinder(0.12, 0.15, 0.6, 8), M.paintW, 0, 1.3, 0], [Z.Geo.sphere(0.12, 8, 6), M.paintW, 0, 1.75, 0], [Z.Geo.cylinder(0.03, 0.03, 1.0, 6), M.steel, 0, 0.5, 0], [Z.Geo.cylinder(0.2, 0.2, 0.03, 10), M.steel, 0, 0.02, 0]], 'dummy'), x1 - 0.6, z0 + 1.2 + k * 1.0, 0, 'plant');
        const ct = place(counter(1.8), x1 - 0.6, z1 - 1.5, -Math.PI / 2, 'counter'); if (ct) lootOn(ct);
      } else if (kind === 'laundry') {
        // a laundromat: two rows of machines back to back, folding tables, chairs by the window
        for (let i = 0; i < 6; i++) { const px = x0 + 0.5 + i * 0.75; if (px > x1 - 0.5) break; for (const pz of [cz - 0.4, cz + 0.4]) place(grp([[Wd.boxGeo(0.68, 0.9, 0.68, 1), FM().white, 0, 0.45, 0], [Z.Geo.cylinder(0.22, 0.22, 0.02, 14), M.glass, 0, 0.5, pz < cz ? -0.35 : 0.35, Math.PI / 2, 0, 0]]), px, pz, 0, 'fridge'); }
        const tb = place(table(1.6, 0.7, 0.9), cx, z1 - 0.6, 0, 'table'); if (tb) lootOn(tb);
        for (let i = 0; i < 3; i++) place(chair(), x0 + 0.6 + i * 0.6, z0 + 0.5, 0, 'chair');
      } else if (kind === 'pawn') {
        // a pawn shop: glass display cases in an L, guitars and tools on the wall racks, the counter
        for (let i = 0; i < 3; i++) { const cs = place(grp([[Wd.boxGeo(1.4, 0.75, 0.55, 1), M.wood, 0, 0.375, 0], [Wd.boxGeo(1.4, 0.3, 0.55, 1), M.glass, 0, 0.9, 0]]), x0 + 1.0 + i * 1.5, cz + 0.6, 0, 'counter'); if (cs && i === 1) { cs.tier = 2; lootOn(cs); } }
        for (let i = 0; i < 2; i++) { const sh = place(shelf(Math.min(2.4, d - 2.6)), x1 - 0.28, z0 + 1.6 + i * 2.6, -Math.PI / 2, 'shelf'); if (sh && i === 0) lootOn(sh, -0.75); }
      } else if (kind === 'bank') {
        // a bank hall: the teller counter behind glass across the room, desks, the vault door in the back wall
        const tl = Math.min(w - 1.6, 5.0);
        const tc = place(grp([[Wd.boxGeo(tl, 1.1, 0.6, 1), M.wood, 0, 0.55, 0], [Wd.boxGeo(tl, 0.9, 0.03, 1), M.glass, 0, 1.55, 0]]), cx, cz + 0.8, 0, 'counter'); if (tc) { tc.tier = 1; lootOn(tc); }
        for (const sd of [-1, 1]) { const dk = place(desk(), cx + sd * Math.min(2.2, w / 2 - 1.0), z0 + 1.4, 0, 'desk'); if (dk) place(chair(), (dk.x0 + dk.x1) / 2, dk.z1 + 0.28, Math.PI, 'chair'); }
        add(Z.Geo.cylinder(0.9, 0.9, 0.25, 20), M.steel, cx, y + 1.1, z1 - 0.15).rotation.x = Math.PI / 2;
        add(Wd.boxGeo(0.12, 0.6, 0.12, 1), M.iron, cx + 0.5, y + 1.1, z1 - 0.32);
        const [vx, vz] = toW(cx, z1 - 0.6); lootAt(cx, z1 - 0.7, y + 0.05, 2); void vx; void vz;
      } else if (kind === 'cellar') {
        // round 11h: a cellar: shelves of jars, barrels on their sides, a workbench, sacks and boxes
        for (let i = 0; i < 3; i++) { const sz = z0 + 1.3 + i * 2.5; if (sz > z1 - 1.0) break; const sh = place(shelf(Math.min(2.1, d - 1)), x0 + 0.28, sz, Math.PI / 2, 'shelf'); if (sh) { sh.tier = 1; if (i !== 1) lootOn(sh, -0.75); } }
        const wb = place(table(1.8, 0.7, 0.9), cx - 0.3, z1 - 0.42, 0, 'table'); if (wb) { wb.tier = 1; lootOn(wb); }
        for (let i = 0; i < 2; i++) place(grp([[Z.Geo.cylinder(0.33, 0.33, 0.9, 14), M.barn, 0, 0.45, 0], [Z.Geo.torus(0.335, 0.02, 6, 16), M.iron, 0, 0.45, 0]]), cx - 0.2 + i * 0.75, z0 + 0.45, 0, 'crate');
      } else if (kind === 'morgue') {
        // round 11h: a hospital's morgue: a wall of drawers, some pulled out, two steel tables, a sink
        for (let i = 0; i < 4; i++) { const sx = x0 + 0.55 + i * 0.95; if (sx > x1 - 0.5) break; const dr2 = place(grp([[Wd.boxGeo(0.9, 2.1, 0.7, 1), M.steel, 0, 1.05, 0], ...[0, 1, 2].flatMap(k => [[Wd.boxGeo(0.8, 0.6, 0.04, 1), FM().white, 0, 0.38 + k * 0.67, 0.36], [Wd.boxGeo(0.22, 0.03, 0.04, 1), M.iron, 0, 0.42 + k * 0.67, 0.4]])]), sx, z0 + 0.42, 0, 'locker'); if (dr2 && i === 1) { dr2.tier = 2; } }
        for (const sd of [-1, 1]) { const tb = place(grp([[Wd.boxGeo(0.8, 0.05, 2.0, 1), M.steel, 0, 0.86, 0], [Wd.boxGeo(0.5, 0.8, 0.5, 1), M.steel, 0, 0.42, 0], ...(sd < 0 ? [[Wd.boxGeo(0.5, 0.26, 1.7, 1), M.fabricB, 0, 1.0, 0]] : [])]), cx + sd * 0.9, cz + 0.6, 0, 'table'); if (tb && sd > 0) { tb.tier = 2; lootOn(tb); } }
        const sk = place(counter(1.6), x0 + 0.35, z1 - 1.2, Math.PI / 2, 'counter'); if (sk) { sk.tier = 2; lootOn(sk); }
      } else if (kind === 'ward') {
        // a hospital ward: beds along both walls, curtains between them, drip stands
        for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
          const bz = z0 + 1.2 + i * 1.6; if (bz > z1 - 0.9) continue;
          const bdx = sd < 0 ? x0 + 1.05 : x1 - 1.05;
          const bd = place(grp([[Wd.boxGeo(0.95, 0.12, 2.0, 1), M.paintW, 0, 0.62, 0], [Wd.boxGeo(0.9, 0.12, 1.9, 1), M.fabricB, 0, 0.72, 0], [Wd.boxGeo(0.95, 0.6, 0.05, 1), M.steel, 0, 0.9, -0.98], [Wd.boxGeo(0.04, 0.6, 0.04, 1), M.steel, -0.44, 0.3, 0.9], [Wd.boxGeo(0.04, 0.6, 0.04, 1), M.steel, 0.44, 0.3, 0.9], [Wd.boxGeo(0.04, 0.6, 0.04, 1), M.steel, -0.44, 0.3, -0.9], [Wd.boxGeo(0.04, 0.6, 0.04, 1), M.steel, 0.44, 0.3, -0.9]]), bdx, bz, sd < 0 ? Math.PI / 2 : -Math.PI / 2, 'bed');
          if (bd && i === 0) { bd.tier = 2; lootOn(bd); }
        }
        place(cabinet(0.9, 1.8), cx, z1 - 0.3, Math.PI, 'cabinet');
      } else {
        // storage: crates stacked against the walls, never floating or sunk
        for (let i = 0; i < 6; i++) {
          const sz = 0.5 + r() * 0.35, cr = Wd.makeCrate(sz), gg = new Z.S.Group(); cr.position.y = sz / 2; gg.add(cr);
          const along = r() < 0.5, px = along ? x0 + sz / 2 + 0.02 + r() * 0.2 : x0 + 0.5 + r() * (w - 1), pz = along ? z0 + 0.5 + r() * (d - 1) : (r() < 0.5 ? z0 + sz / 2 + 0.03 : z1 - sz / 2 - 0.03);
          const fp = place(gg, px, pz, (r() - 0.5) * 0.2, 'crate');
          if (fp && r() < 0.4 && !(fp.h + sz * 0.9 > 0.95 && keep.wins.some(o => over(o, fp)))) {
            const s2 = sz * (0.6 + r() * 0.3), c2 = Wd.makeCrate(s2);
            const cx2 = (fp.x0 + fp.x1) / 2, cz2 = (fp.z0 + fp.z1) / 2;
            c2.position.set(cx2, fp.top + s2 / 2, cz2); c2.rotation.y = (r() - 0.5) * 0.4; c2.castShadow = false; c2.receiveShadow = true;
            c2.userData.cullRadius = s2 * 0.9; c2.userData.cullDist = 24;
            g.add(c2);
            const c2Col = colFurn(cx2 - s2 * 0.48, cx2 + s2 * 0.48, cz2 - s2 * 0.48, cz2 + s2 * 0.48, fp.top, s2, 'wood');
            if (Z.Destruct && c.keep) {
              c.keep.push(c2);
              const [wx2, wz2] = toW(cx2, cz2);
              Z.Destruct.register({ kind: 'crate', name: 'Stacked Crate', mat: 'wood', hp: 46, floor: f, building: rec, loadBearing: false, x: wx2, y: base + fp.top, z: wz2, w: s2, h: s2, d: s2, yaw: theta + c2.rotation.y, mesh: c2, col: c2Col, chunk: c });
            }
            fp.top += s2; fp.h += s2;
          }
          if (i === 0 && fp) { fp.tier = 1; lootOn(fp); }
        }
      }
      }
      // round 11a (world generator 3): small loose things on the surfaces and the floor
      if (Wd.gen >= 3) { decorate(room, kind, x0, x1, z0, z1, y, keep, over, place); scatterSmall(room, kind, x0, x1, z0, z1, y, keep, over); if (Wd.gen >= 16) wear(room, kind, x0, x1, z0, z1, y, keep, over); }
      if (r() < 0.5) lightAt(cx, cz, y + FH - 0.4, f);
      // debris and blood stains on the floor
      if (ruin && r() < 0.6) for (let t = 0; t < 6; t++) {
        const px = x0 + 0.5 + r() * (w - 1), pz = z0 + 0.5 + r() * (d - 1), fp = { x0: px - 0.45, x1: px + 0.45, z0: pz - 0.45, z1: pz + 0.45 };
        if (room.props.some(o => over(o, fp)) || keep.clear.some(o => over(o, fp))) continue;
        for (let i = 0; i < 5; i++) { const a = r() * 6.28, rr = r() * 0.35, sy = 0.05 + r() * 0.12, m = add(Wd.boxGeo(0.1 + r() * 0.25, sy, 0.1 + r() * 0.2, 1), r() < 0.7 ? M.concrete : inMats[0], px + Math.cos(a) * rr, y + sy / 2 - 0.01, pz + Math.sin(a) * rr, r() * 3); m.userData.debris = true; }
        fp.h = 0.15; fp.top = y + 0.15; fp.y = y; fp.tag = 'debris'; room.props.push(fp); break;
      }
    }
    // Round 11a: what people left lying about, by room: bottles, cans, jars and mugs in kitchens, books and mugs on
    // desks and tables, boxes in storerooms, stock on shop shelves. Each is a loose body (physics.js): it sleeps until
    // something disturbs it. It draws from its own random stream, so the rest of the building comes out the same.
    // Round 11a, step 3 (world generator 3): what makes a room look lived in, from its own random stream. Fittings by
    // room (stove and wall cupboards, toilet and basin, armchair and lamp, dresser, freezer, monitors on desks), then
    // skirting boards broken at the doorways, a ceiling light, pictures and curtains that keep clear of windows and doors,
    // and in ruins, rubbish bags and loose paper.
    function decorate(room, kind, x0, x1, z0, z1, y, keep, over, place) {
      const fm = FM(), [wx0, wz0] = toW(x0, z0);
      const dr = Z.rng(((wx0 * 31337) ^ (wz0 * 7919) ^ ((base + y) * 613)) | 0);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, Hc = FH - 0.08;
      const free = (fp) => !keep.clear.some(o => over(o, fp)) && !room.props.some(o => over(o, fp, 0.02));
      const shape = (k, args, sx, sy, sz, ry = 0, rz = 0) => !!(Z.Furn && Z.Furn.set(g, k, args, sx, sy, sz, ry, rz, bx + x0, bz + z0)); // polish 1
      const deco = (geo, mat, x, yy, z, ry = 0) => { const m = add(geo, mat, x, yy, z, ry); m.castShadow = false; return m; };
      if (fin && fin.kind === 'home' && (kind === 'kitchen' || kind === 'bath')) deco(Wd.boxGeo(w - 0.02, 0.01, d - 0.02, 0.5), kind === 'bath' || Math.abs(Math.floor(wx0 * 3 + wz0 * 7)) % 5 < 2 ? fin.check : fin.wet, cx, y + 0.002, cz).castShadow = false;
      // fittings
      if (kind === 'kitchen') {
        place(stove(), x0 + 0.33, z1 - 1.2, Math.PI / 2, 'stove');
        // wall cupboards above head height along the side wall, away from windows
        for (let zz = z0 + 0.6; zz < z1 - 0.6; zz += 0.62) { const fp = { x0: x0, x1: x0 + 0.4, z0: zz - 0.3, z1: zz + 0.3 }; if (keep.wins.some(o => over(o, fp)) || keep.clear.some(o => over(o, fp))) continue; if (!shape('cupboard', [], x0 + 0.18, y + 1.75, zz, Math.PI / 2)) deco(Wd.boxGeo(0.34, 0.6, 0.58, 1), M.wood, x0 + 0.18, y + 1.75, zz); }
      } else if (kind === 'bath') {
        place(toilet(), x1 - 0.36, z1 - 0.45, -Math.PI / 2, 'toilet');
        const bs = place(basin(), cx, z1 - 0.28, Math.PI, 'basin');
        if (bs) deco(Wd.boxGeo(0.5, 0.65, 0.02, 1), M.glass, (bs.x0 + bs.x1) / 2, y + 1.5, z1 - 0.02);
      } else if (kind === 'living') {
        place(armchair(), x1 - 0.55, z0 + 0.55, -Math.PI * 0.75, 'armchair');
        if (dr() < 0.7) place(plant(), x0 + 0.3, z0 + 0.3, 0, 'plant');
      } else if (kind === 'bedroom') {
        place(dresser(), cx, z0 + 0.3, 0, 'dresser');
        if (dr() < 0.6) place(plant(), x1 - 0.3, z0 + 0.3, 0, 'plant');
      } else if (kind === 'office' || kind === 'reception' || kind === 'records') {
        for (const fp of room.props) if (fp.tag === 'desk' || (kind === 'reception' && fp.tag === 'counter')) {
          const mx = (fp.x0 + fp.x1) / 2 + (dr() - 0.5) * 0.3, mz = (fp.z0 + fp.z1) / 2;
          const turn = (dr() - 0.5) * 0.5; if (fp.tag === 'desk' && Z.Furn && Z.Furn.on) continue; // polish 1: the desk's own model has its screen or typewriter
          deco(Wd.boxGeo(0.5, 0.32, 0.04, 1), fm.black, mx, fp.top + 0.26, mz, turn);
          deco(Wd.boxGeo(0.12, 0.1, 0.12, 1), fm.black, mx, fp.top + 0.05, mz);
          deco(Wd.boxGeo(0.42, 0.015, 0.14, 1), fm.black, mx, fp.top + 0.01, mz + 0.18);
        }
        if (kind === 'office' && w > 2.6) { const fp = { x0: cx - 0.9, x1: cx + 0.9, z0: z1 - 0.4, z1: z1 }; const nice = Z.Furn && Z.Furn.on; if (!keep.wins.some(o => over(o, fp)) && !(nice && keep.clear.some(o => over(o, fp)))) { deco(Wd.boxGeo(1.6, 0.9, 0.02, 1), fm.white, cx, y + 1.45, z1 - 0.02); if (nice) { const al = M.steel, zf = z1 - 0.034; for (const s2 of [-1, 1]) { deco(Wd.boxGeo(1.66, 0.03, 0.028, 1), al, cx, y + 1.45 + s2 * 0.45, zf); deco(Wd.boxGeo(0.03, 0.9, 0.028, 1), al, cx + s2 * 0.815, y + 1.45, zf); } deco(Wd.boxGeo(0.7, 0.014, 0.07, 1), al, cx - 0.2, y + 0.995, z1 - 0.055); const S2 = (k) => ((Math.sin((cx + 7.3) * 12.9 + (z1 + y) * 78.2 + k * 37.7) * 43758.5) % 1 + 1) % 1; for (let k = 0; k < 6; k++) { const L2 = 0.25 + S2(k) * 0.75; if (S2(k + 20) < 0.8) deco(Wd.boxGeo(L2, 0.012, 0.004, 1), k % 3 === 2 ? fm.red || fm.black : fm.black, cx - 0.68 + L2 / 2, y + 1.76 - k * 0.105, z1 - 0.031); } } } }
      } else if (kind === 'shop') {
        place(freezer(), x0 + 0.5, z1 - 0.5, 0, 'freezer');
      }
      // skirting boards: each wall in short pieces, joined into runs, skipped across doorways and openings
      const skirt = (axis, k, a0, a1, inward) => {
        let run = null;
        const flush = () => { if (run && run[1] - run[0] > 0.15) { const L = run[1] - run[0], m = (run[0] + run[1]) / 2; if (axis === 'x') deco(Wd.boxGeo(L, 0.1, 0.02, 1), M.wood, m, y + 0.05, k + inward * 0.01); else deco(Wd.boxGeo(0.02, 0.1, L, 1), M.wood, k + inward * 0.01, y + 0.05, m); } run = null; };
        for (let a = a0; a < a1 - 1e-3; a += 0.25) {
          const b = Math.min(a1, a + 0.25);
          const fp = axis === 'x' ? { x0: a, x1: b, z0: k - 0.05, z1: k + 0.05 } : { x0: k - 0.05, x1: k + 0.05, z0: a, z1: b };
          if (keep.clear.some(o => over(o, fp))) { flush(); continue; }
          if (run) run[1] = b; else run = [a, b];
        }
        flush();
      };
      if (kind !== 'shop' && kind !== 'bay' && kind !== 'courtroom' && !(IN && IN.has(kind))) { skirt('x', z0, x0, x1, 1); skirt('x', z1, x0, x1, -1); skirt('z', x0, z0, z1, 1); skirt('z', x1, z0, z1, -1); }
      // a ceiling light (some still glowing)
      { const on = dr() < (Wd.tubesLit || 0.14); deco(Wd.boxGeo(0.55, 0.05, 0.55, 1), on ? M.tubeGlass : M.tubeOff, cx, y + Hc - 0.03, cz); if (on) { const [ex, ez] = toW(cx, cz); c.emitters.push({ x: ex, y: base + y + Hc - 0.35, z: ez, color: new Z.M.Color(0xd6e6ff), i: 1.5, d: 8, flick: 0.14, always: true }); } }
      // pictures on walls with no window or door behind them
      const nPic = kind === 'living' || kind === 'bedroom' || kind === 'reception' || kind === 'courtroom' ? 1 + ((dr() * 2) | 0) : dr() < 0.3 ? 1 : 0;
      for (let i = 0; i < nPic; i++) {
        const side = (dr() * 4) | 0;
        let px, pz, ry;
        if (side === 0) { px = x0 + 0.6 + dr() * Math.max(0.1, w - 1.2); pz = z0 + 0.02; ry = 0; }
        else if (side === 1) { px = x0 + 0.6 + dr() * Math.max(0.1, w - 1.2); pz = z1 - 0.02; ry = Math.PI; }
        else if (side === 2) { px = x0 + 0.02; pz = z0 + 0.6 + dr() * Math.max(0.1, d - 1.2); ry = Math.PI / 2; }
        else { px = x1 - 0.02; pz = z0 + 0.6 + dr() * Math.max(0.1, d - 1.2); ry = -Math.PI / 2; }
        const onX = px; px = Math.min(x1 - 0.5, Math.max(x0 + 0.5, px)); // (half a metre in: where the look round for windows and furniture is made)
        const fp = { x0: px - 0.45, x1: px + 0.45, z0: pz - 0.45, z1: pz + 0.45 };
        if (keep.wins.some(o => over(o, fp)) || keep.clear.some(o => over(o, fp)) || room.props.some(o => over(o, fp) && o.top > y + 1.1)) continue;
        if (side > 1) px = onX; // but it hangs on the wall
        const pw = 0.45 + dr() * 0.4, ph = 0.35 + dr() * 0.3, tilt = ruin && dr() < 0.4 ? (dr() - 0.5) * 0.5 : 0;
        const pic = (dr() * fm.art.length) | 0; if (shape('frame', [Math.round(pw * 10) / 10, Math.round(ph * 10) / 10, pic], px, y + 1.5, pz, ry, tilt)) continue;
        const fr = deco(Wd.boxGeo(pw + 0.06, ph + 0.06, 0.03, 1), M.wood, px, y + 1.5, pz, ry); fr.rotation.z = tilt;
        const cv = deco(Wd.boxGeo(pw, ph, 0.035, 1), fm.art[pic], px, y + 1.5, pz, ry); cv.rotation.z = tilt;
      }
      // curtains either side of some windows
      for (const wn of keep.wins) {
        if (dr() < 0.45) continue;
        const alongZ = (wn.z1 - wn.z0) > (wn.x1 - wn.x0), mat = dr() < 0.5 ? M.fabric : M.fabricB, hgt = ruin && dr() < 0.5 ? 1.1 : 1.9;
        for (const e of [0, 1]) {
          if (alongZ) { const zz = e ? wn.z1 + 0.05 : wn.z0 - 0.05, xx = Math.abs(wn.x0 - x0) < Math.abs(wn.x1 - x1) ? x0 + 0.07 : x1 - 0.07; if (zz < z0 + 0.1 || zz > z1 - 0.1) continue; if (!shape('curtain', [hgt], xx, y + 2.35, zz, xx < cx ? Math.PI / 2 : -Math.PI / 2)) deco(Wd.boxGeo(0.04, hgt, 0.32, 1), mat, xx, y + 2.35 - hgt / 2, zz); }
          else { const xx = e ? wn.x1 + 0.05 : wn.x0 - 0.05, zz = Math.abs(wn.z0 - z0) < Math.abs(wn.z1 - z1) ? z0 + 0.07 : z1 - 0.07; if (xx < x0 + 0.1 || xx > x1 - 0.1) continue; if (!shape('curtain', [hgt], xx, y + 2.35, zz, zz < cz ? 0 : Math.PI)) deco(Wd.boxGeo(0.32, hgt, 0.04, 1), mat, xx, y + 2.35 - hgt / 2, zz); }
        }
      }
      // rubbish bags and loose paper in ruins
      if (ruin) for (let i = 0; i < 6; i++) {
        const px = x0 + 0.3 + dr() * (w - 0.6), pz = z0 + 0.3 + dr() * (d - 0.6), fp = { x0: px - 0.3, x1: px + 0.3, z0: pz - 0.3, z1: pz + 0.3 };
        if (!free(fp)) continue;
        if (dr() < 0.35) shape('bag', [], px, y, pz, px * 9) || deco(Z.Geo.sphere(0.24, 8, 6), fm.black, px, y + 0.16, pz).scale.set(1, 0.75, 0.9);
        else for (let k = 0; k < 3; k++) deco(Wd.boxGeo(0.21, 0.004, 0.29, 1), fm.white, px + (dr() - 0.5) * 0.5, y + 0.004 + k * 0.001, pz + (dr() - 0.5) * 0.5, dr() * 6.28);
      }
    }
    // Round 15 (world generator 16): how each kind of room wears. Damp and mould creep down bathroom and cellar walls,
    // grease and soot hang over a kitchen's stove, oil soaks a garage floor, feet scuff a path from the door, paint
    // lifts off old walls, rain rings the ceiling under the roof, and dirt gathers along every skirting board.
    // One mesh a room; the pictures are cells of one sheet (textures.js, 'wear').
    function wear(room, kind, x0, x1, z0, z1, y, keep, over) {
      if (!M.wear) return; const [wx0, wz0] = toW(x0, z0), q = Z.rng(((wx0 * 12289) ^ (wz0 * 40961) ^ ((base + y) * 769)) | 0), H = FH - 0.09, w = x1 - x0, d = z1 - z0, pos = [], nor = [], uv = [], idx = [], old = ruin ? 1.6 : 1;
      const quad = (cell, P, U, V, N, fl) => { const cx = cell % 4, cy = (cell / 4) | 0, i0 = pos.length / 3; for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { pos.push(P[0] + U[0] * a + V[0] * b, P[1] + U[1] * a + V[1] * b, P[2] + U[2] * a + V[2] * b); nor.push(...N); uv.push((cx + 0.5 + a * (fl ? -0.96 : 0.96)) / 4, 1 - (cy + 0.5 - b * 0.96) / 2); } const cr = (U[1] * V[2] - U[2] * V[1]) * N[0] + (U[2] * V[0] - U[0] * V[2]) * N[1] + (U[0] * V[1] - U[1] * V[0]) * N[2]; if (cr > 0) idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2); else idx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3); };
      const walls = [['x', z0, 1], ['x', z1, -1], ['z', x0, 1], ['z', x1, -1]], G = 0.012;
      // a patch on a wall: s which wall, t where along it (0..1), its middle height and size; none over a doorway or a window
      const onWall = (cell, s, t, my, sw, sh) => { const [ax, k, o] = walls[s], L = ax === 'x' ? w : d; sw = Math.min(sw, L - 0.1); const m = (ax === 'x' ? x0 : z0) + sw / 2 + 0.05 + t * (L - sw - 0.1), a = m - sw / 2, b = m + sw / 2, fp = ax === 'x' ? { x0: a, x1: b, z0: k - 0.25, z1: k + 0.25 } : { x0: k - 0.25, x1: k + 0.25, z0: a, z1: b }; if (keep.clear.some(p => over(p, fp)) || (my + sh / 2 > 0.7 && keep.wins.some(p => over(p, fp)))) return false; my = Math.min(H - sh / 2, Math.max(sh / 2 + 0.01, my)); if (rec.runs && !rec.runs.some(p => p[0] === ax && Math.abs(p[1] - k) < 0.4 && p[2] < a + 0.15 && p[3] > b - 0.15 && Math.abs(p[4] - y) < 0.4) || rec.gaps && rec.gaps.some(p => p[0] === ax && Math.abs(p[1] - k) < 0.5 && b > p[2] + 0.05 && a < p[3] - 0.05 && y + my + sh / 2 > p[4] + 0.05 && y + my - sh / 2 < p[5] - 0.05)) { q(); return false; } quad(cell, ax === 'x' ? [m, y + my, k + o * G] : [k + o * G, y + my, m], ax === 'x' ? [sw, 0, 0] : [0, 0, sw], [0, sh, 0], ax === 'x' ? [0, 0, o] : [o, 0, 0], q() < 0.5); return true; };
      const onFlat = (cell, x, z, a, b, turn, up) => { a = Math.min(a, w - 0.1); b = Math.min(b, d - 0.1); const c1 = Math.cos(turn), s1 = Math.sin(turn), ex = (Math.abs(a * c1) + Math.abs(b * s1)) / 2, ez = (Math.abs(a * s1) + Math.abs(b * c1)) / 2; if (ex * 2 > w || ez * 2 > d) return; x = Math.min(x1 - ex, Math.max(x0 + ex, x)); z = Math.min(z1 - ez, Math.max(z0 + ez, z)); quad(cell, [x, y + (up ? H - 0.012 : 0.012 + q() * 0.004), z], [a * c1, 0, -a * s1], [b * s1, 0, b * c1], [0, up ? -1 : 1, 0], q() < 0.5); };
      const some = (n) => { const k = n * old; return Math.floor(k) + (q() < k % 1 ? 1 : 0); }, wet = kind === 'bath' || kind === 'lockers' || room.y < -0.5, cook = kind === 'kitchen' || kind === 'cafeteria' || /diner|tavern|bait/.test(kind), oily = ['bay', 'motor', 'vbay', 'garage', 'workshop', 'storage'].includes(kind), top = room.f === floors - 1;
      for (let s = 0; s < 4; s++) { const L = s < 2 ? w : d, n = Math.max(1, Math.round(L / 1.5)); for (let i = 0; i < n; i++) if (q() < 0.8) onWall(7, s, n > 1 ? i / (n - 1) : 0.5, 0.2, L / n + 0.04, 0.4 + q() * 0.25); } // dirt along the skirting
      for (let i = some(wet ? 3.2 : top ? 0.5 : 0.2); i > 0; i--) onWall(0, (q() * 4) | 0, q() < 0.5 ? q() * 0.12 : 1 - q() * 0.12, q() < 0.7 ? H - 0.5 : 0.5, 0.9 + q() * 0.9, 0.9 + q() * 0.7);
      for (let i = some(wet ? 1.6 : top ? 1.3 : 0.4); i > 0; i--) onWall(1, (q() * 4) | 0, q(), H - 0.8, 0.6 + q() * 0.7, 1.5 + q() * 0.7);
      if (cook) { const st = room.props.filter(p => ['stove', 'counter', 'range', 'fryer'].includes(p.tag)); for (const p of st.slice(0, 3)) { const px = (p.x0 + p.x1) / 2, pz = (p.z0 + p.z1) / 2, ds = [pz - z0, z1 - pz, px - x0, x1 - px], s = ds.indexOf(Math.min(...ds)), L = s < 2 ? w : d; onWall(2, s, ((s < 2 ? px - x0 : pz - z0) - 0.7) / Math.max(0.2, L - 1.5), 1.55, 1.4, 1.3); } if (!st.length) onWall(2, (q() * 4) | 0, q(), 1.5, 1.4, 1.3); onFlat(4, x0 + q() * w, z0 + q() * d, 0.7, 0.6, q() * 6, false); }
      if (oily) for (let i = some(1.8); i > 0; i--) { const s = 0.7 + q() * 1.0; onFlat(4, x0 + q() * w, z0 + q() * d, s, s * 0.9, q() * 6, false); }
      if (!wet) for (let i = some(kind === 'living' || kind === 'bedroom' ? 1.3 : 0.7); i > 0; i--) onWall(6, (q() * 4) | 0, q(), 0.6 + q() * (H - 1.0), 0.7 + q() * 0.7, 0.7 + q() * 0.6);
      for (const p of keep.clear.slice(0, 2)) { const px = (p.x0 + p.x1) / 2, pz = (p.z0 + p.z1) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = Math.min(2.6, Math.hypot(cx - px, cz - pz) + 0.5); if (L > 0.9) onFlat(3, (px * 1.2 + cx * 0.8) / 2, (pz * 1.2 + cz * 0.8) / 2, 0.95, L, Math.atan2(cx - px, cz - pz), false); } // feet, in from the door
      if (top || q() < 0.25) for (let i = some(top ? 1.4 : 0.6); i > 0; i--) { const s = 0.8 + q() * 0.9; onFlat(5, x0 + q() * w, z0 + q() * d, s, s, q() * 6, true); }
      if (!idx.length) return; const g2 = new Z.S.BufferGeometry(); g2.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); g2.setAttribute('normal', new Z.S.Float32BufferAttribute(nor, 3)); g2.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2)); g2.setIndex(idx);
      const m = add(g2, M.wear, 0, 0, 0); m.castShadow = false; m.userData.wear = idx.length / 6; rec.wear = (rec.wear || 0) + idx.length / 6;
    }
    function scatterSmall(room, kind, x0, x1, z0, z1, y, keep, over) {
      const pool = SMALL_BY_ROOM[kind] || SMALL_BY_ROOM.living, PHS = Z.Physics && Z.Physics.SMALL;
      if (!PHS) return;
      const [wx0, wz0] = toW(x0, z0);
      const sr = Z.rng(((wx0 * 92821) ^ (wz0 * 68917) ^ ((base + y) * 4241)) | 0);
      const placed = [];
      const put = (kindS, lx, lz, ly, down) => {
        if (placed.some(p => Math.hypot(p[0] - lx, p[1] - lz) < 0.13 && Math.abs(p[2] - ly) < 0.3)) return false;
        placed.push([lx, lz, ly]);
        const [wx, wz] = toW(lx, lz);
        c.dyn.push({ kind: kindS, x: wx, z: wz, y: base + ly, rot: theta + sr() * 6.28, down: !!down });
        return true;
      };
      let n = 0;
      for (const fp of room.props) {
        if (!SURFACE[fp.tag] || fp.tipped || n > 10) continue;
        // a shelf holds things on each of its boards; everything else on its top
        const levels = fp.tag === 'shelf' ? [0.18, 0.68, 1.18, 1.68].filter(l => y + l < fp.top - 0.05) : [fp.top - y];
        for (const lv of levels) {
          const k = fp.tag === 'shelf' ? 2 + ((sr() * 3) | 0) : 1 + ((sr() * (fp.tag === 'crate' ? 1.5 : 3)) | 0);
          for (let i = 0; i < k; i++) {
            const it = pool[(sr() * pool.length) | 0], sz = PHS[it].r + 0.05;
            if (it === 'box' && fp.tag !== 'crate' && fp.tag !== 'shelf') continue;
            if (fp.x1 - fp.x0 < sz * 2 || fp.z1 - fp.z0 < sz * 2) continue;
            const lx = fp.x0 + sz + sr() * (fp.x1 - fp.x0 - sz * 2), lz = fp.z0 + sz + sr() * (fp.z1 - fp.z0 - sz * 2);
            if (put(it, lx, lz, y + lv + 0.01, it !== 'box' && sr() < (ruin ? 0.35 : 0.08))) { n++; if (fp.obj && Z.Furn && Z.Furn.on) { const h = restOn(fp.obj, lx, lz, y + lv + 0.09); if (h == null || h < y + lv - 0.055) Object.defineProperty(c.dyn[c.dyn.length - 1], 'none', { value: true }); } } // beside a screen or a till there is nothing under it at that height: left out rather than hung in the air
          }
        }
      }
      // on the floor: more in a ruin, kept out of doorways and from under furniture
      const nf = ruin ? 2 + ((sr() * 4) | 0) : (sr() < 0.4 ? 1 : 0);
      for (let i = 0; i < nf; i++) {
        const it = pool[(sr() * pool.length) | 0], sz = PHS[it].r + 0.05;
        const lx = x0 + 0.3 + sr() * (x1 - x0 - 0.6), lz = z0 + 0.3 + sr() * (z1 - z0 - 0.6);
        const fp = { x0: lx - sz, x1: lx + sz, z0: lz - sz, z1: lz + sz };
        if (room.props.some(o => over(o, fp)) || keep.clear.some(o => over(o, fp))) continue;
        put(it, lx, lz, y + 0.01, it !== 'box' && sr() < 0.7);
      }
    }
    // ---------------------------------------------------------- furniture pieces (local, origin on the floor)
    function grp(parts, f, ...a) { const G = new Z.S.Group(); for (const [geo, mat, x, y, z, rx = 0, ry = 0, rz = 0] of parts) { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); G.add(m); } if (f) G.userData.f = [f, a]; return G; }
    function table(w, d, h) { const legs = []; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) legs.push([Wd.boxGeo(0.05, h - 0.04, 0.05, 1), M.wood, a * (w / 2 - 0.06), (h - 0.04) / 2, b * (d / 2 - 0.06)]); return grp([[Wd.boxGeo(w, 0.04, d, 1), M.wood, 0, h - 0.02, 0], ...legs], 'table', w, d, h); }
    function chair() { const parts = [[Wd.boxGeo(0.42, 0.04, 0.42, 1), M.wood, 0, 0.46, 0], [Wd.boxGeo(0.42, 0.45, 0.04, 1), M.wood, 0, 0.7, -0.19]]; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push([Wd.boxGeo(0.035, 0.45, 0.035, 1), M.wood, a * 0.18, 0.22, b * 0.18]); return grp(parts, 'chair'); }
    function sofa() { const m = r() < 0.5 ? M.fabric : M.fabricB; return grp([[Wd.boxGeo(2.0, 0.42, 0.9, 1), m, 0, 0.21, 0], [Wd.boxGeo(2.0, 0.5, 0.2, 1), m, 0, 0.62, -0.35, -0.1], [Wd.boxGeo(0.2, 0.25, 0.9, 1), m, -0.9, 0.52, 0], [Wd.boxGeo(0.2, 0.25, 0.9, 1), m, 0.9, 0.52, 0], [Wd.boxGeo(0.85, 0.12, 0.7, 1), m, -0.45, 0.48, 0.05], [Wd.boxGeo(0.85, 0.12, 0.7, 1), m, 0.45, 0.48, 0.05]], 'sofa', 2); }
    function bed() { return grp([[Wd.boxGeo(1.5, 0.3, 2.05, 1), M.wood, 0, 0.15, 0], [Wd.boxGeo(1.45, 0.22, 1.95, 1), M.fabric, 0, 0.41, 0], [Wd.boxGeo(0.6, 0.12, 0.35, 1), M.fabricB, -0.35, 0.58, -0.75], [Wd.boxGeo(1.5, 0.8, 0.06, 1), M.wood, 0, 0.5, -1.02]], 'bed'); }
    function shelf(L) { const parts = []; for (let i = 0; i < 4; i++) { parts.push([Wd.boxGeo(L, 0.03, 0.45, 1), M.steel, 0, 0.15 + i * 0.5, 0]); for (let k = 0; k < 3; k++) if (r() < 0.7) parts.push([Wd.boxGeo(0.25 + r() * 0.2, 0.2 + r() * 0.15, 0.25, 1), r() < 0.5 ? M.crate : M.paint, -L / 2 + 0.3 + r() * (L - 0.6), 0.28 + i * 0.5, 0]); } parts.push([Wd.boxGeo(0.04, 1.8, 0.45, 1), M.steel, -L / 2, 0.9, 0], [Wd.boxGeo(0.04, 1.8, 0.45, 1), M.steel, L / 2, 0.9, 0]); return grp(parts, 'shelf', L); }
    function counter(L = 2.0) { return grp([[Wd.boxGeo(L, 0.9, 0.6, 1), M.wood, 0, 0.45, 0], [Wd.boxGeo(L + 0.05, 0.05, 0.66, 1), M.tile, 0, 0.93, 0]], 'counter', L); }
    function fridge() { return grp([[Wd.boxGeo(0.72, 1.8, 0.72, 1), M.steel, 0, 0.9, 0], [Wd.boxGeo(0.03, 0.4, 0.03, 1), M.iron, 0.3, 1.2, 0.37]], 'fridge'); }
    function tvStand() { return grp([[Wd.boxGeo(1.2, 0.5, 0.45, 1), M.wood, 0, 0.25, 0], [Wd.boxGeo(0.9, 0.55, 0.08, 1), M.glass, 0, 0.8, 0]], 'tv'); }
    function stove() { const f = FM(); const parts = [[Wd.boxGeo(0.6, 0.88, 0.6, 1), f.white, 0, 0.44, 0], [Wd.boxGeo(0.6, 0.02, 0.6, 1), f.black, 0, 0.89, 0], [Wd.boxGeo(0.5, 0.35, 0.02, 1), f.black, 0, 0.45, 0.3]]; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push([Z.Geo.cylinder(0.09, 0.09, 0.02, 10), f.black, a * 0.14, 0.91, b * 0.14]); return grp(parts, 'stove'); }
    function toilet() { const f = FM(); return grp([[Z.Geo.cylinder(0.2, 0.16, 0.4, 12), f.white, 0, 0.2, 0.08], [Wd.boxGeo(0.42, 0.38, 0.18, 1), f.white, 0, 0.6, -0.2], [Z.Geo.cylinder(0.21, 0.21, 0.03, 12), f.white, 0, 0.415, 0.08]], 'toilet'); }
    function basin() { const f = FM(); return grp([[Z.Geo.cylinder(0.08, 0.1, 0.8, 10), f.white, 0, 0.4, 0], [Wd.boxGeo(0.55, 0.14, 0.42, 1), f.white, 0, 0.86, 0], [Wd.boxGeo(0.03, 0.12, 0.03, 1), M.steel, 0, 0.98, -0.15]], 'basin'); }
    function armchair() { const m = r() < 0.5 ? M.fabric : M.fabricB; return grp([[Wd.boxGeo(0.85, 0.42, 0.8, 1), m, 0, 0.21, 0], [Wd.boxGeo(0.85, 0.5, 0.18, 1), m, 0, 0.65, -0.31], [Wd.boxGeo(0.16, 0.25, 0.8, 1), m, -0.35, 0.52, 0], [Wd.boxGeo(0.16, 0.25, 0.8, 1), m, 0.35, 0.52, 0]], 'sofa', 0.85); }
    function dresser() { return grp([[Wd.boxGeo(1.1, 0.85, 0.45, 1), M.wood, 0, 0.425, 0], [Wd.boxGeo(1.0, 0.01, 0.02, 1), M.iron, 0, 0.3, 0.23], [Wd.boxGeo(1.0, 0.01, 0.02, 1), M.iron, 0, 0.58, 0.23]], 'dresser'); }
    function freezer() { const f = FM(); return grp([[Wd.boxGeo(1.3, 0.85, 0.7, 1), f.white, 0, 0.425, 0], [Wd.boxGeo(1.25, 0.03, 0.66, 1), M.glass, 0, 0.86, 0]], 'freezer'); }
    function plant() { const f = FM(); return grp([[Z.Geo.cylinder(0.17, 0.13, 0.32, 10), M.concrete, 0, 0.16, 0], [Z.Geo.sphere(0.26, 8, 6), f.leaf, 0, 0.55, 0]], 'plant'); }
    function locker() { return grp([[Wd.boxGeo(0.48, 1.85, 0.5, 1), M.steel, 0, 0.925, 0], [Wd.boxGeo(0.44, 0.012, 0.02, 1), M.iron, 0, 1.6, 0.26], [Wd.boxGeo(0.44, 0.012, 0.02, 1), M.iron, 0, 1.5, 0.26], [Wd.boxGeo(0.03, 0.2, 0.03, 1), M.iron, 0.16, 1.05, 0.26]], 'locker'); }
    function bench(L) { return grp([[Wd.boxGeo(L, 0.06, 0.4, 1), M.wood, 0, 0.45, 0], [Wd.boxGeo(0.06, 0.42, 0.36, 1), M.wood, -L / 2 + 0.1, 0.21, 0], [Wd.boxGeo(0.06, 0.42, 0.36, 1), M.wood, L / 2 - 0.1, 0.21, 0], [Wd.boxGeo(L, 0.42, 0.05, 1), M.wood, 0, 0.72, -0.18]], 'bench', L); }
    function bunk() { const parts = [[Wd.boxGeo(0.95, 0.16, 2.0, 1), M.fabric, 0, 0.42, 0], [Wd.boxGeo(0.95, 0.16, 2.0, 1), M.fabricB, 0, 1.5, 0], [Wd.boxGeo(0.95, 0.04, 2.0, 1), M.steel, 0, 0.32, 0], [Wd.boxGeo(0.95, 0.04, 2.0, 1), M.steel, 0, 1.4, 0]]; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push([Wd.boxGeo(0.05, 1.85, 0.05, 1), M.steel, a * 0.45, 0.925, b * 0.97]); return grp(parts, 'bunk'); }
    function cage() { const parts = [[Wd.boxGeo(1.9, 0.06, 1.9, 1), M.iron, 0, 2.3, 0], [Wd.boxGeo(1.9, 0.06, 0.06, 1), M.iron, 0, 1.15, -0.92], [Wd.boxGeo(0.8, 0.18, 1.8, 1), M.steel, -0.5, 0.45, 0]]; for (let i = 0; i <= 10; i++) { const a = -0.92 + i * 0.184; parts.push([Wd.boxGeo(0.025, 2.3, 0.025, 1), M.iron, a, 1.15, -0.93]); parts.push([Wd.boxGeo(0.025, 2.3, 0.025, 1), M.iron, -0.93, 1.15, a]); parts.push([Wd.boxGeo(0.025, 2.3, 0.025, 1), M.iron, 0.93, 1.15, a]); } return grp(parts); }
    function reel() { const d2 = Z.Geo.cylinder(0.34, 0.34, 0.22, 14); return grp([[Wd.boxGeo(0.5, 1.0, 0.1, 1), M.steel, 0, 0.5, -0.2], [d2, M.paint, 0, 0.75, 0, Math.PI / 2, 0, 0], [Z.Geo.cylinder(0.2, 0.2, 0.26, 12), M.rubber, 0, 0.75, 0, Math.PI / 2, 0, 0]], 'reel'); }
    function judgeBench(L) { return grp([[Wd.boxGeo(L + 0.6, 0.3, 1.5, 1), M.wood, 0, 0.15, 0], [Wd.boxGeo(L, 1.15, 0.12, 1), M.wood, 0, 0.88, 0.55], [Wd.boxGeo(L + 0.1, 0.05, 0.6, 1), M.wood, 0, 1.47, 0.35]]); }
    function desk() { return grp([[Wd.boxGeo(1.4, 0.04, 0.7, 1), M.wood, 0, 0.74, 0], [Wd.boxGeo(0.4, 0.72, 0.66, 1), M.steel, 0.48, 0.36, 0], [Wd.boxGeo(0.04, 0.72, 0.66, 1), M.wood, -0.68, 0.36, 0], [Wd.boxGeo(0.45, 0.32, 0.3, 1), M.rubber, -0.2, 0.92, -0.1]], 'desk'); }
    // round 11d pieces
    function stool() { return grp([[Z.Geo.cylinder(0.18, 0.18, 0.07, 12), M.fabric, 0, 0.74, 0], [Z.Geo.cylinder(0.035, 0.035, 0.7, 6), M.steel, 0, 0.36, 0], [Z.Geo.cylinder(0.2, 0.22, 0.03, 12), M.steel, 0, 0.02, 0]], 'stool'); }
    function booth() { const m = r() < 0.5 ? M.fabric : M.fabricB; return grp([[Wd.boxGeo(1.2, 0.45, 0.5, 1), m, 0, 0.22, -0.55], [Wd.boxGeo(1.2, 0.6, 0.12, 1), m, 0, 0.75, -0.75], [Wd.boxGeo(1.2, 0.45, 0.5, 1), m, 0, 0.22, 0.55], [Wd.boxGeo(1.2, 0.6, 0.12, 1), m, 0, 0.75, 0.75], [Wd.boxGeo(1.1, 0.04, 0.6, 1), M.tile, 0, 0.74, 0], [Z.Geo.cylinder(0.05, 0.05, 0.72, 6), M.steel, 0, 0.36, 0]], 'booth'); }
    function barTop(L) { return grp([[Wd.boxGeo(L, 1.0, 0.65, 1), M.wood, 0, 0.5, 0], [Wd.boxGeo(L + 0.1, 0.06, 0.75, 1), M.wood, 0, 1.03, 0], [Wd.boxGeo(L, 0.04, 0.04, 1), M.steel, 0, 0.2, 0.36]], 'bar', L); }
    function poolTable() { return grp([[Wd.boxGeo(2.2, 0.18, 1.2, 1), M.wood, 0, 0.72, 0], [Wd.boxGeo(2.0, 0.02, 1.0, 1), M.fabricB, 0, 0.82, 0], [Wd.boxGeo(1.6, 0.62, 0.7, 1), M.wood, 0, 0.31, 0]], 'pool'); }
    function barberChair() { return grp([[Z.Geo.cylinder(0.25, 0.3, 0.12, 12), M.steel, 0, 0.06, 0], [Z.Geo.cylinder(0.07, 0.07, 0.35, 8), M.steel, 0, 0.3, 0], [Wd.boxGeo(0.55, 0.14, 0.55, 1), M.rubber, 0, 0.52, 0], [Wd.boxGeo(0.55, 0.7, 0.12, 1), M.rubber, 0, 0.92, -0.24], [Wd.boxGeo(0.08, 0.2, 0.5, 1), M.steel, -0.3, 0.7, 0], [Wd.boxGeo(0.08, 0.2, 0.5, 1), M.steel, 0.3, 0.7, 0], [Wd.boxGeo(0.4, 0.04, 0.25, 1), M.steel, 0, 0.18, 0.38]], 'barber'); }
    function pressMachine() { return grp([[Wd.boxGeo(1.4, 1.1, 0.9, 1), M.iron, 0, 0.55, 0], [Z.Geo.cylinder(0.22, 0.22, 1.0, 14), M.steel, 0, 1.25, 0, 0, 0, Math.PI / 2], [Z.Geo.cylinder(0.4, 0.4, 0.06, 16), M.iron, 0.75, 0.9, 0, 0, 0, Math.PI / 2], [Wd.boxGeo(0.9, 0.04, 0.6, 1), M.paintW, -0.1, 1.12, 0.1]], 'press'); }
    function podium() { return grp([[Wd.boxGeo(0.6, 1.1, 0.45, 1), M.wood, 0, 0.55, 0], [Wd.boxGeo(0.66, 0.05, 0.5, 1), M.wood, 0, 1.12, 0.03, -0.25]]); }
    function cabinet(w = 0.5, h = 1.3) { const st = r() < 0.5; return grp([[Wd.boxGeo(w, h, 0.55, 1), st ? M.steel : M.wood, 0, h / 2, 0], [Wd.boxGeo(w * 0.9, 0.02, 0.02, 1), M.iron, 0, h * 0.7, 0.28]], 'cabinet', w, h, st); }
  }
})();
