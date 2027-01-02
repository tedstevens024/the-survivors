// ============================================================================
// DRIVABLE VEHICLES — Full 3D Vehicle Physics, Collisions & Condition States
// States: 'wreck' (salvage only), 'broken' (needs repair with Scrap+Parts or
// Repair Kit), 'drivable' (enter with [F], WASD drive, Space drift, C cam,
// L headlights, H horn). Full collisions against terrain, zombies, props,
// destructible buildings/trees, and player structures.
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp, lerp, damp } = Z;
  const VH = (Z.Vehicles = {
    list: [],
    active: null,   // currently driven vehicle (or null when on foot)
    camMode: 0,     // 0 = 3rd-person chase cam, 1 = 1st-person driver cab
    camPos: new Z.M.Vector3(),
    camYaw: 0,
  });

  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3(), _cq = new Z.M.Quaternion(), _cl = new Z.M.Quaternion(), _ce = new Z.M.Euler(), _up = new Z.M.Vector3(0, 1, 0);

  let lampOnMat = null, brakeOnMat = null, tailOnMat = null;
  function getLampMats() {
    if (!lampOnMat) {
      lampOnMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(4.5, 4.4, 3.8), toneMapped: false });
      brakeOnMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(4.0, 0.25, 0.12), toneMapped: false });
      tailOnMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(1.4, 0.12, 0.08), toneMapped: false });
    }
    return { lampOnMat, brakeOnMat, tailOnMat };
  }

  // Build an articulated high-poly vehicle with beveled body lines, wheel-arch flares,
  // slatted radiator grille, rollbars, side mirrors, cab interior/steering wheel, and
  // 28-segment torus-sidewall tires with 6-spoke metallic alloy rims. Local +X is forward.
  function buildVehicleMesh(kind, state, r, q) {
    const W = Z.World, M = W.M;
    const root = new Z.S.Group();
    const chassis = new Z.S.Group();
    root.add(chassis);
    const box = (w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0, bev = 0.032) => {
      const useBev = bev > 0 && Math.min(w, h, d) > 0.085 && m !== M.glass;
      const geo = useBev ? Z.Geo.bevelBox(w, h, d, bev, 2) : W.boxGeo(w, h, d, 0.6);
      const o = new Z.S.Mesh(geo, m);
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
      o.castShadow = true; o.receiveShadow = true;
      chassis.add(o);
      return o;
    };
    const addMesh = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const o = new Z.S.Mesh(geo, m);
      o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
      o.castShadow = true; o.receiveShadow = true;
      chassis.add(o);
      return o;
    };

    const isTruck = kind === 'truck', isHumvee = kind === 'humvee', isAtv = kind === 'atv';
    // the shell comes from carbody.js; a car that needs repair looks it until it has been
    const CB = Z.CarBody, pick = isTruck || isHumvee || isAtv ? q : r(), model = isTruck ? 'pickup' : isHumvee ? 'truck4' : ['saloon', 'hatch', 'estate'][(pick * 997 | 0) % 3], P = CB.MODELS[model];
    const paint = isHumvee ? M.paintArmy : isAtv ? M.paintQuad : M.paints[(pick * 7919 | 0) % M.paints.length];
    const heads = [], tails = [];
    let wheelPivot = null, speedNeedle = null, fuelNeedle = null, wipers = [], turretPivot = null, turretMuzzle = null;
    const liveParts = new Set();
    const part = (geo, mat, name) => { const o = new Z.S.Mesh(geo, mat); o.castShadow = mat !== M.carGlass; o.receiveShadow = true; o.userData.part = name; chassis.add(o); liveParts.add(o); return o; };
    const shell = () => { const G = CB.geos(model, 1, state === 'broken' ? 2 : -1); part(G.paint, paint, 'paint'); part(G.trim, M.carTrim, 'trim'); part(G.glass, M.carGlass, 'glass'); heads.push(part(G.head, M.carTrim, 'head')); tails.push(part(G.tail, M.carTrim, 'tail')); };
    const needleMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(3.2, 0.45, 0.18), toneMapped: false });
    const buildCockpit = (swX, swY, swZ, wiperX, wiperY) => {
      // the wheel turns on its column, tipped away from the driver at the top; the clocks and the rest are in cabin.js
      wheelPivot = new Z.S.Group(); wheelPivot.position.set(swX, swY, swZ); wheelPivot.rotation.set(0, 0, -0.42); Z.Cabin.wheel(wheelPivot);
      chassis.add(wheelPivot); liveParts.add(wheelPivot);
      if (wiperX != null) {
        const lean = new Z.S.Group(); lean.position.set(wiperX, wiperY, 0); lean.rotation.z = Math.atan2(P.fw[0] - P.fw[1], P.roof - P.belt); chassis.add(lean); liveParts.add(lean); // they lie on the screen
        for (const wz of [0.10, -0.52]) {
          const wp = new Z.S.Group(); wp.position.set(0, 0, wz);
          const arm = new Z.S.Mesh(Z.Geo.box(0.015, 0.44, 0.018), M.iron); arm.position.y = 0.22;
          wp.add(arm); lean.add(wp); wipers.push(wp);
        }
      }
    };

    if (isHumvee) {
      // the army truck: slab sides, a slanted back, sliders, armour on the arches
      shell();
      for (const sz of [-0.98, 0.98]) box(2.30, 0.10, 0.16, M.iron, 0, 0.52, sz * 1.04, 0, 0, 0, 0.02);
      // Roof snorkel air intake + rear swing-mounted spare tire + heavy brushguard bullbar + winch drum
      addMesh(Z.Geo.cylinder(0.055, 0.062, 0.95, 16), M.iron, 0.62, 1.70, -1.06);
      addMesh(Z.Geo.cylinder(0.09, 0.06, 0.16, 16), M.iron, 0.62, 2.20, -1.06);
      const spareT = Z.Geo.torus(0.36, 0.13, 12, 24); spareT.rotateY(Math.PI / 2);
      addMesh(spareT, M.rubber, -2.44, 1.04, 0);
      addMesh(Z.Geo.cylinder(0.24, 0.24, 0.16, 18), M.steel, -2.44, 1.04, 0, 0, 0, Math.PI / 2);
      // Heavy tubular brushguard bumper + front recovery winch + tow shackles + 7-slot grille
      box(0.30, 0.34, 2.18, M.iron, 2.46, 0.72, 0, 0, 0, 0, 0.03);
      addMesh(Z.Geo.cylinder(0.11, 0.11, 0.52, 18), M.steel, 2.44, 0.96, 0, Math.PI / 2); // winch drum
      for (const sz of [-0.62, 0.62]) {
        addMesh(Z.Geo.cylinder(0.036, 0.036, 0.58, 14), M.iron, 2.52, 1.02, sz);
        addMesh(Z.Geo.torus(0.055, 0.018, 8, 14), M.steel, 2.60, 0.72, sz, 0, Math.PI / 2);
      }
      addMesh(Z.Geo.cylinder(0.034, 0.034, 1.32, 14), M.iron, 2.52, 1.28, 0, Math.PI / 2);
      // Armored Roof Turret Cupola + High-Detail .50-Cal M2 Browning HMG + Gunshield!
      addMesh(Z.Geo.cylinder(0.48, 0.56, 0.28, 24), M.iron, -0.45, 2.18, 0);
      addMesh(Z.Geo.torus(0.50, 0.045, 10, 24), M.steel, -0.45, 2.31, 0, Math.PI / 2);
      turretPivot = new Z.S.Group(); turretPivot.position.set(-0.45, 2.46, 0);
      turretPivot.add(new Z.S.Mesh(Z.Geo.bevelBox(0.58, 0.18, 0.18, 0.02, 2), M.iron));
      const bbl = new Z.S.Mesh(Z.Geo.cylinder(0.026, 0.034, 1.18, 18), M.steel); bbl.rotation.z = Math.PI / 2; bbl.position.set(0.76, 0.03, 0);
      const shroud = new Z.S.Mesh(Z.Geo.cylinder(0.048, 0.052, 0.36, 18), M.iron); shroud.rotation.z = Math.PI / 2; shroud.position.set(0.42, 0.03, 0);
      const ammoBox = new Z.S.Mesh(Z.Geo.bevelBox(0.24, 0.20, 0.14, 0.015, 2), paint); ammoBox.position.set(0.04, -0.02, -0.18);
      const shield = new Z.S.Mesh(Z.Geo.bevelBox(0.06, 0.44, 0.66, 0.015, 2), paint); shield.position.set(0.32, 0.10, 0);
      turretPivot.add(bbl, shroud, ammoBox, shield);
      turretMuzzle = new Z.S.Object3D(); turretMuzzle.position.set(1.38, 0.03, 0); turretPivot.add(turretMuzzle);
      chassis.add(turretPivot); liveParts.add(turretPivot);
      buildCockpit(Z.Cabin.hubX(P), P.belt + 0.055, Z.Cabin.DZ, P.fw[0] + 0.02, P.belt + 0.06);
    } else if (isAtv) {
      const Q = CB.quad(); part(Q.paint, paint, 'q1'); part(Q.trim, M.carTrim, 'q2');
      // Live turning handlebars + grips + handguards
      wheelPivot = new Z.S.Group(); wheelPivot.position.set(0.32, 1.08, 0);
      Z.Cabin.bars(wheelPivot);
      chassis.add(wheelPivot); liveParts.add(wheelPivot);
      const pod = new Z.S.Group(); pod.position.set(0.36, 1.115, 0); pod.rotation.z = -0.55; const cup = new Z.S.Mesh(Z.Geo.cylinder(0.066, 0.055, 0.05, 28), M.rubber); cup.rotation.z = Math.PI / 2; cup.position.x = 0.026; pod.add(cup); // the clock sits in a cup, tipped back at the rider
      const spDial = new Z.S.Mesh(Z.Geo.circle(0.06, 32), Z.Cabin.plates().pod); spDial.rotation.y = -Math.PI / 2; pod.add(spDial);
      chassis.add(pod); liveParts.add(pod);
      speedNeedle = new Z.S.Group(); speedNeedle.position.set(-0.008, 0, 0);
      const sn = new Z.S.Mesh(Z.Geo.box(0.006, 0.048, 0.007), needleMat); sn.position.y = 0.02; speedNeedle.add(sn);
      pod.add(speedNeedle);
      for (const sz of [-0.13, 0.13]) heads.push(addMesh(Z.Geo.sphere(0.062, 14, 10), M.lampOff, 0.93, 0.87, sz));
      tails.push(box(0.04, 0.05, 0.26, M.lampOff, -0.90, 0.80, 0, 0, 0, 0, 0));
    } else if (isTruck) {
      shell();
      buildCockpit(Z.Cabin.hubX(P), P.belt + 0.055, Z.Cabin.DZ, P.fw[0] + 0.015, P.belt + 0.05);
      const tyre = Z.Geo.torus(0.30, 0.12, 12, 28); addMesh(tyre, M.rubber, -2.95, 0.90, 0.15, Math.PI / 2); // the spare, thrown in the bed
      const top = Z.Geo.cylinder(0.036, 0.036, 1.52, 16); top.rotateX(Math.PI / 2); addMesh(top, M.iron, -1.30, 2.02, 0); // roll bar with work lamps
      for (const sz of [-0.76, 0.76]) { addMesh(Z.Geo.cylinder(0.036, 0.036, 0.80, 14), M.iron, -1.30, 1.63, sz); addMesh(Z.Geo.cylinder(0.030, 0.030, 1.02, 14), M.iron, -1.62, 1.60, sz, 0, 0, -0.68); }
      for (const sz of [-0.42, 0.42]) { addMesh(Z.Geo.cylinder(0.085, 0.060, 0.09, 18), M.iron, -1.28, 2.13, sz, 0, 0, -Math.PI / 2); addMesh(Z.Geo.cylinder(0.076, 0.076, 0.012, 18), M.steel, -1.232, 2.13, sz, 0, 0, Math.PI / 2); }
    } else {
      shell();
      buildCockpit(Z.Cabin.hubX(P), P.belt + 0.055, Z.Cabin.DZ, P.fw[0] + 0.015, P.belt + 0.05);
      addMesh(Z.Geo.cylinder(0.003, 0.004, 0.55, 6), M.iron, 0.62, P.belt + 0.20, -0.74, 0.1, 0, 0.5); // aerial
    }

    // Bake static chassis pieces by material (keeps headlights/taillights live for dynamic switching!)
    // Cuts vehicle draw calls by ~5x (60 -> ~12 draws) while keeping 100% of our sculpted high-poly geometry!
    const liveLamps = new Set([...heads, ...tails, ...liveParts]);
    const buckets = new Map();
    chassis.updateMatrixWorld(true);
    const toRemove = [];
    for (const ch of chassis.children) {
      if (!ch.isMesh || liveLamps.has(ch)) continue;
      const g = W.norm(ch.geometry);
      g.applyMatrix4(ch.matrix);
      const key = ch.material.uuid;
      if (!buckets.has(key)) buckets.set(key, { mat: ch.material, gs: [] });
      buckets.get(key).gs.push(g);
      toRemove.push(ch);
    }
    for (const ch of toRemove) { chassis.remove(ch); ch.geometry && !ch.geometry.userData.shared && ch.geometry.dispose(); }
    for (const { mat, gs } of buckets.values()) {
      const m = new Z.S.Mesh(W.merge(gs), mat); m.castShadow = true; m.receiveShadow = true;
      gs.forEach(g => g.dispose()); chassis.add(m);
    }

    const wR = isAtv ? 0.32 : P.wr, wheelG = CB.wheel(isAtv ? 'atv' : model, false, state === 'broken');
    const coords = []; for (const x of isAtv ? [0.72, -0.72] : P.wx) for (const z of [1, -1]) coords.push([x, z * (isAtv ? 0.56 : P.wz - 0.10), x > 0]);

    const wheels = [];
    for (const [wx, wz, front] of coords) {
      const piv = new Z.S.Group(); piv.position.set(wx, wR, wz);
      const spin = new Z.S.Group();
      const w = new Z.S.Mesh(wheelG, M.carTrim); w.castShadow = true; w.receiveShadow = true; w.rotation.y = wz < 0 ? Math.PI : 0; w.userData.wheel = 1;
      spin.add(w); piv.add(spin); root.add(piv);
      wheels.push({ piv, spin, front, r: wR });
    }
    root.userData.cullRadius = isAtv ? 2.8 : 4.6;
    if (!isAtv) { root.userData.wreck = { model, how: state === 'broken' ? 2 : -1, fine: 1, root: chassis }; CB.live.add(root); }

    return { root, chassis, wheels, heads, tails, wR, wheelPivot, speedNeedle, fuelNeedle, wipers, turretPivot, turretMuzzle };
  }

  // Spawn a vehicle in the world ('drivable' or 'broken' — wrecks stay in world.js/destruct.js)
  VH.spawn = (opts) => {
    const W = Z.World;
    const kind = opts.kind || (Math.random() < 0.35 ? 'truck' : Math.random() < 0.65 ? 'sedan' : Math.random() < 0.85 ? 'atv' : 'humvee');
    const state = opts.state || 'drivable'; // 'drivable' | 'broken'
    const r = opts.r || Math.random;
    const built = buildVehicleMesh(kind, state, r, Math.abs(Math.sin(opts.x * 12.9898 + opts.z * 78.233) * 43758.5453) % 1);
    const gy = W.heightAt(opts.x, opts.z);
    const isTruck = kind === 'truck', isHumvee = kind === 'humvee', isAtv = kind === 'atv';
    const trunkGrid = Z.Prog && Z.Prog.Grid ? new Z.Prog.Grid(isAtv ? 4 : 6, isAtv ? 3 : 5, [], !!(Z.Game && Z.Game.isSurvival && Z.Game.isSurvival())) : null;
    if (trunkGrid && Math.random() < 0.65) {
      trunkGrid.place(isHumvee ? 'medkit' : 'scrap');
      if (Math.random() < 0.45) trunkGrid.place(isHumvee ? 'parts' : 'fuel');
    }

    const v = {
      id: 'veh_' + (VH.list.length + 1) + '_' + ((Math.random() * 1e5) | 0),
      kind,
      name: isHumvee ? 'Armoured Truck (.50 gun)' : isAtv ? 'Tactical Off-Road ATV' : isTruck ? '4x4 Pickup Truck' : 'Survivor Sedan',
      state, // 'broken' -> repair -> 'drivable'
      mesh: built.root,
      chassis: built.chassis,
      wheels: built.wheels,
      heads: built.heads,
      tails: built.tails,
      wR: built.wR,
      wheelPivot: built.wheelPivot,
      speedNeedle: built.speedNeedle,
      fuelNeedle: built.fuelNeedle,
      wipers: built.wipers || [],
      turretPivot: built.turretPivot,
      turretMuzzle: built.turretMuzzle,
      turretCd: 0,
      trunk: trunkGrid,
      pos: new Z.M.Vector3(opts.x, gy, opts.z),
      vel: new Z.M.Vector3(),
      yaw: opts.yaw || 0,
      pitch: 0,
      roll: 0,
      speed: 0,      // forward speed (+X in local frame)
      latVel: 0,     // sideways slide speed
      steer: 0,      // current front wheel angle
      wheelRot: 0,
      suspPitch: 0,
      suspRoll: 0,
      onGround: true,
      lights: false,
      braking: false,
      fuel: state === 'drivable' ? (65 + Math.random() * 35) : (40 + Math.random() * 30),
      maxFuel: 100,
      hp: isHumvee ? (state === 'drivable' ? 1650 : 480) : isAtv ? (state === 'drivable' ? 360 : 140) : isTruck ? (state === 'drivable' ? 900 : 280) : (state === 'drivable' ? 620 : 210),
      maxHp: isHumvee ? 1650 : isAtv ? 360 : isTruck ? 900 : 620,
      topSpeed: isAtv ? 34 : isHumvee ? 22 : isTruck ? 24 : 29,
      accel: isAtv ? 22.0 : isHumvee ? 13.5 : isTruck ? 14.5 : 17.5,
      mass: isHumvee ? 3400 : isAtv ? 420 : isTruck ? 2200 : 1450,
      halfLen: isAtv ? 1.05 : isHumvee ? 2.40 : isTruck ? 2.25 : 2.05,
      halfWid: isAtv ? 0.62 : isHumvee ? 1.08 : isTruck ? 0.92 : 0.86,
      colW: isAtv ? 2.15 : isHumvee ? 4.95 : isTruck ? 5.65 : 4.42,
      colD: isAtv ? 1.32 : isHumvee ? 2.20 : isTruck ? 1.92 : 1.80,
      colOffX: isTruck ? -0.68 : 0.0,
      colH: isAtv ? 1.25 : isHumvee ? 2.35 : isTruck ? 1.92 : 1.52,
      chunkKey: opts.chunkKey || null,
      cols: [],
      smokeT: 0,
      hornCd: 0,
      headLight: null,
      alive: true,
    };

    v.mesh.position.copy(v.pos);
    v.mesh.rotation.order = 'YXZ';
    v.mesh.rotation.y = v.yaw;
    W.scene.add(v.mesh);

    // Register 1 exact rotated OBB collider matching the vehicle's true chassis silhouette (zero corner gaps or phantom spheres!)
    const obb = W.makeOBB(v.pos.x, v.pos.z, v.colW, v.colD, v.yaw, v.pos.y - 0.05, v.pos.y + v.colH, 'metal', { vehicle: v });
    W.addCol(obb);
    v.cols.push(obb);
    syncColliders(v);
    alignToTerrain(v, 1);

    VH.list.push(v); v.mesh.userData.veh = v;
    return v;
  };

  // ---- Round 14: blows between cars. How hard a car is to turn, the shape a hard one leaves, and wrecks that get shoved
  const turnMass = (m, hl, hw) => m * (hl * hl + hw * hw) / 3;
  // the panel that took it stays pushed in until the car is mended (n: the way it was pushed)
  VH.dent = (v, nx, nz, hit) => {
    const w = v.mesh.userData.wreck; if (hit < 7 || !w || w.how >= 0) return;
    const f = -(nx * Math.cos(v.yaw) - nz * Math.sin(v.yaw)), how = f > 0.6 ? 4 : Math.abs(f) < 0.6 ? 5 : -1; if (how < 0) return;
    const G = Z.CarBody.geos(w.model, 1, (w.how = how)); v.mesh.userData.far = false; v.mesh.traverse(o => { if (o.userData.part && G[o.userData.part]) o.geometry = G[o.userData.part]; });
  };
  VH.skids = new Set();
  const skidOf = (d) => d.skid || (d.skid = { d, x: 0, z: 0, w: 0, m: d.w > 4.7 ? 1900 : 1300, i: turnMass(1300, d.w / 2, d.d / 2) });
  function updateSkids(dt) {
    const W = Z.World;
    for (const s of VH.skids) {
      const d = s.d, c = d.cols[0], g = d.meshes[0], sp = Math.hypot(s.x, s.z);
      if (!d.alive || !c || !g || !g.parent || (sp < 0.12 && Math.abs(s.w) < 0.05)) { s.x = s.z = s.w = 0; VH.skids.delete(s); continue; }
      const k = Math.max(0, 1 - 7.5 * dt / Math.max(sp, 1e-3)); s.x *= k; s.z *= k; s.w = damp(s.w, 0, 3.5, dt); // dragged on its rims
      const ox = d.x, oz = d.z, yaw0 = g.rotation.y; W.removeCol(c); let nx = d.x + s.x * dt, nz = d.z + s.z * dt; const yaw = yaw0 + s.w * dt, cc = Math.cos(yaw), ss = Math.sin(yaw);
      // it stops against whatever stands behind it
      for (const e of [-0.72, 0, 0.72]) { const p = { x: nx + cc * e * c.hx, z: nz - ss * e * c.hx }, x0 = p.x, z0 = p.z; if (W.pushOut(p, c.hz * 0.9, d.y + 0.2, 1, 0.1)) { const ex = p.x - x0, ez = p.z - z0, l = Math.hypot(ex, ez); if (l > 1e-4) { nx += ex; nz += ez; const vn = (s.x * ex + s.z * ez) / l; if (vn < 0) { s.x -= ex / l * vn; s.z -= ez / l * vn; } s.w *= 0.6; } } }
      const gy = W.heightAt(nx, nz), dy = gy - d.y, off = (g.userData.obb && g.userData.obb.offX) || 0; // the wreck turns about the middle of its box
      const fires = d.chunk && d.chunk.fires, mv = (q) => { if (Math.hypot(q.x - ox, q.z - oz) < 1.6) { q.x += nx - ox; q.y += dy; q.z += nz - oz; } }; if (fires) { fires.forEach(mv); d.chunk.emitters.forEach(mv); }
      g.position.x += nx - ox - off * (cc - Math.cos(yaw0)); g.position.z += nz - oz + off * (ss - Math.sin(yaw0)); g.position.y += dy; g.rotation.y = yaw; if (d.basePositions) d.basePositions = null;
      d.x = nx; d.z = nz; d.y = gy; d.yaw = yaw; c.x = nx; c.z = nz; c.cos = cc; c.sin = ss; c.y0 += dy; c.y1 += dy; const ex = Math.abs(cc) * c.hx + Math.abs(ss) * c.hz, ez = Math.abs(ss) * c.hx + Math.abs(cc) * c.hz; c.x0 = nx - ex; c.x1 = nx + ex; c.z0 = nz - ez; c.z1 = nz + ez; W.addCol(c);
    }
  }

  function syncColliders(v) {
    const W = Z.World;
    const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
    for (const c of v.cols) {
      W.removeCol(c);
      c.x = v.pos.x + v.colOffX * cc;
      c.z = v.pos.z - v.colOffX * ss;
      c.cos = cc;
      c.sin = ss;
      const ex = Math.abs(cc) * c.hx + Math.abs(ss) * c.hz;
      const ez = Math.abs(ss) * c.hx + Math.abs(cc) * c.hz;
      c.x0 = c.x - ex; c.x1 = c.x + ex; c.z0 = c.z - ez; c.z1 = c.z + ez;
      c.y0 = v.pos.y - 0.05;
      c.y1 = v.pos.y + v.colH;
      c.off = !v.alive;
      if (v.alive) W.addCol(c);
    }
  }

  // how the tyres hold where the car is: tar, dirt and grass, snow, all of it worse in the wet
  const HOLD = { mu: 0.85, soft: false };
  function tyres(v, game) {
    const W = Z.World, wet = clamp((game && game.wetAcc) || 0, 0, 1), th = W.theme || {}; let tar = true;
    if (W.chunkInfo && !(Z.Under && Z.Under.inside)) { const X = Math.round(v.pos.x / W.CH), Y = Math.round(v.pos.z / W.CH), i = v._ci && v._cx === X && v._cz === Y ? v._ci : (v._cx = X, v._cz = Y, v._ci = W.chunkInfo(X, Y)); const dx = Math.abs(v.pos.x - X * W.CH), dz = Math.abs(v.pos.z - Y * W.CH); tar = !!i && (i.zone === 'city' || i.zone === 'bigcity' || (i.roadEW && dz < 5 && i.ewKind !== 'gravel') || (i.roadNS && dx < 5 && i.nsKind !== 'gravel')); }
    const own = v.kind === 'atv' || v.kind === 'humvee' ? 0.10 : 0; HOLD.soft = !tar; HOLD.mu = (tar ? 0.95 - wet * 0.22 : 0.72 - wet * 0.17 + own) * (th.snow > 0.5 ? 0.66 : 1); return HOLD;
  }
  function alignToTerrain(v, k) {
    const W = Z.World;
    const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
    const L = v.halfLen * 0.72, Wd = v.halfWid * 0.85;
    const hf = W.heightAt(v.pos.x + L * cc, v.pos.z - L * ss);
    const hb = W.heightAt(v.pos.x - L * cc, v.pos.z + L * ss);
    const hl = W.heightAt(v.pos.x + Wd * ss, v.pos.z + Wd * cc);
    const hr = W.heightAt(v.pos.x - Wd * ss, v.pos.z - Wd * cc);
    const targetPitch = Math.atan2(hf - hb, 2 * L);
    const targetRoll = -Math.atan2(hl - hr, 2 * Wd);
    v.pitch = lerp(v.pitch, targetPitch, k);
    v.roll = lerp(v.roll, targetRoll, k);
    return Math.max((hf + hb) * 0.5, (hl + hr) * 0.5);
  }

  VH.unloadChunk = (c) => {
    if (!c) return;
    for (let i = VH.list.length - 1; i >= 0; i--) {
      const v = VH.list[i];
      if (v === VH.active || v.chunkKey !== c.key) continue;
      // Don't despawn a vehicle the player drove away from its original chunk
      if (Math.hypot(v.pos.x - c.ox, v.pos.z - c.oz) > 60) continue;
      removeVehicle(v, i);
    }
  };

  VH.remove = (v) => removeVehicle(v);
  VH.taken = (v) => !!(v.crew && v.crew.crew.some(u => u.alive && u.in > 0)); // somebody is sitting in it
  function removeVehicle(v, idx) {
    const W = Z.World;
    v.alive = false;
    for (const c of v.cols) W.removeCol(c);
    W.scene.remove(v.mesh);
    Z.disposeObj && Z.disposeObj(v.mesh);
    if (v.headLight) { W.scene.remove(v.headLight); v.headLight = null; }
    const i = idx != null ? idx : VH.list.indexOf(v);
    if (i >= 0) VH.list.splice(i, 1);
  }

  // Spawn a persistent smoking blackened wreck + flying detached tires when a vehicle detonates!
  function spawnDestroyedWreck(v) {
    const W = Z.World, DS = Z.Destruct;
    if (!W || !W.scene) return;
    const r = Z.rng(((v.pos.x * 91 + v.pos.z * 53) | 0) ^ 0x1357);
    const wreck = v.kind === 'truck' ? W.makeTruck(r) : W.makeCar(r);
    W.charCar(wreck, 'all');
    wreck.position.copy(v.pos);
    wreck.rotation.order = 'YXZ';
    wreck.rotation.set(v.roll, v.yaw, v.pitch);
    W.scene.add(wreck);
    const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
    const cx = v.pos.x + v.colOffX * cc, cz = v.pos.z - v.colOffX * ss;
    const col = W.addCol(W.makeOBB(cx, cz, v.colW, v.colD, v.yaw, v.pos.y - 0.1, v.pos.y + v.colH * 0.9, 'metal'));
    if (DS) {
      DS.register({
        kind: 'wreck', name: `Charred ${v.name} Wreck (Salvage)`, mat: 'metal', visualMat: W.M.burnt,
        x: cx, y: v.pos.y, z: cz, w: v.colW, h: v.colH, d: v.colD, yaw: v.yaw,
        mesh: wreck, col, chunk: W.chunkAt ? W.chunkAt(cx, cz) : null,
      });
      // Launch 3 spinning rubber tires & hood steel chunks into the sky!
      for (let i = 0; i < 3; i++) {
        const isTire = i < 2;
        const g = isTire ? Z.Geo.cylinder(0.38, 0.38, 0.26, 14) : W.boxGeo(1.1, 0.12, 0.95, 0.6);
        const m = new Z.S.Mesh(g, isTire ? W.M.rubber : W.M.burnt);
        m.castShadow = true; m.receiveShadow = true;
        m.position.set(v.pos.x + (Math.random() - 0.5) * 2.0, v.pos.y + 1.1, v.pos.z + (Math.random() - 0.5) * 2.0);
        W.scene.add(m);
        DS.slabs.push({
          mesh: m,
          vel: new Z.M.Vector3((Math.random() - 0.5) * 11, 5.5 + Math.random() * 5.5, (Math.random() - 0.5) * 11),
          rot: new Z.M.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
          halfH: isTire ? 0.32 : 0.15, bounces: 0, life: 10, mat: 'metal',
        });
      }
    }
    const fireSpot = new Z.M.Vector3(v.pos.x + cc * 1.1, v.pos.y + 0.95, v.pos.z - ss * 1.1);
    W.fires && W.fires.push(fireSpot);
    W.emitters && W.emitters.push({ x: fireSpot.x, y: fireSpot.y + 0.4, z: fireSpot.z, color: new Z.M.Color(0xff5e18), i: 2.5, d: 13, flick: 0.55, always: true });
  }

  // Damage vehicle hull (gunfire, explosions, collisions)
  VH.damage = (v, dmg) => {
    if (!v || !v.alive) return;
    v.hp = Math.max(0, v.hp - dmg);
    if (v.hp <= 0) {
      if (VH.active === v) VH.exit(Z.Game);
      const boomPos = v.pos.clone().setY(v.pos.y + 0.8);
      v.state = 'wreck';
      removeVehicle(v);
      spawnDestroyedWreck(v);
      Z.Physics && Z.Physics.explode && Z.Physics.explode(boomPos, 7.5, 380, { fire: true, src: 'vehicle' });
    }
  };

  // Repair a broken-down or damaged vehicle
  VH.repair = (v, game) => {
    if (!v || !v.alive) return false;
    const have = game.have();
    const hasKit = (have.repairkit || 0) >= 1;
    const hasMats = (have.scrap || 0) >= 3 && ((have.parts || 0) >= 1 || (have.wire || 0) >= 1);
    const surv = game.isSurvival && game.isSurvival();
    if (hasKit) {
      game.consume({ repairkit: 1 });
    } else if (hasMats) {
      game.consume({ scrap: 3, [(have.parts || 0) >= 1 ? 'parts' : 'wire']: 1 });
    } else if (!surv && game.points >= game.price(500)) {
      game.spend(500);
    } else {
      game.msg(surv ? 'Need 1 Repair Kit, or 3 Scrap + 1 Gun Parts/Wire' : 'Need 1 Repair Kit, or 3 Scrap + 1 Gun Parts/Wire, or 500 pts');
      Z.Audio && Z.Audio.deny();
      return false;
    }
    v.state = 'drivable';
    { // straightened out, glass back in, tyres pumped up
      const w = v.mesh.userData.wreck, CB = Z.CarBody, G = w && CB.geos(w.model, 1, (w.how = -1)); if (w) v.mesh.userData.far = false;
      v.mesh.traverse(o => { if (G && o.userData.part && G[o.userData.part]) o.geometry = G[o.userData.part]; if (o.userData.wheel) o.geometry = CB.wheel(w ? w.model : 'atv'); });
    }
    v.hp = Math.min(v.maxHp, Math.max(v.hp + v.maxHp * 0.55, v.maxHp * 0.85));
    v.fuel = Math.max(v.fuel, 65);
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    Z.Audio && Z.Audio.impact && Z.Audio.impact(v.pos, 'metal');
    Z.FX && Z.FX.sparkle && Z.FX.sparkle(v.pos.clone().setY(v.pos.y + 1.1), new Z.M.Color(1, 0.82, 0.35), 10);
    game.addXP && game.addXP(45);
    game.msg(`${v.name} runs again. Hold F to drive.`);
    return true;
  };

  // Refuel vehicle using Fuel Can from backpack
  VH.refuel = (v, game) => {
    const it = game.pack.items.find(x => x.id === 'fuel');
    if (!it) { game.msg('Need a Fuel Can to refuel'); Z.Audio && Z.Audio.deny(); return false; }
    game.pack.take(it);
    v.fuel = Math.min(v.maxFuel, v.fuel + 60);
    Z.Audio && Z.Audio.pickup();
    game.msg(`Refueled ${v.name} (${Math.round(v.fuel)}%)`);
    return true;
  };

  // Find interactable vehicle near player
  VH.nearestInteract = (P) => {
    if (VH.active) return null;
    let best = null, bd = 4.2;
    for (const v of VH.list) {
      if (!v.alive || (v.crew && VH.taken(v))) continue;
      const d = Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z);
      if (d < bd) { bd = d; best = v; }
    }
    if (!best) return null;
    if (best.state === 'broken') {
      const surv = Z.Game && Z.Game.isSurvival && Z.Game.isSurvival();
      return { veh: best, kind: 'repair', hold: 1.8, text: surv ? `Hold F to repair ${best.name} [Repair Kit · or 3 Scrap + Parts/Wire]` : `Hold F to repair ${best.name} [Repair Kit · or 3 Scrap + Parts/Wire · or 500 pts]` };
    }
    if (best.fuel < 5) {
      return { veh: best, kind: 'refuel', hold: 1.4, text: `Hold F to refuel ${best.name} [Fuel Can] · [J] Trunk` };
    }
    return { veh: best, kind: 'enter', hold: 0.45, text: `Hold F to drive ${best.name} (Fuel ${Math.round(best.fuel)}% · Hull ${Math.round(best.hp / best.maxHp * 100)}%) · [J] Trunk (${best.trunk ? best.trunk.items.length : 0})` };
  };
  VH.openNearestTrunk = (P, game) => {
    if (VH.active) return false;
    for (const v of VH.list) {
      if (!v.alive || !v.trunk) continue;
      if (Math.hypot(v.pos.x - P.pos.x, v.pos.z - P.pos.z) < 4.5) {
        game.onMenu && game.onMenu('chest', { grid: v.trunk, title: `${v.name} Trunk Storage` });
        return true;
      }
    }
    return false;
  };

  VH.enter = (v, game) => {
    if (!v || !v.alive || v.state !== 'drivable' || VH.active || VH.taken(v)) return;
    VH.active = v;
    VH.camYaw = v.yaw; Object.assign(Z.Driver.look, { yaw: 0, pitch: 0, idle: 9 }); { const M = game.test && game.test.mouse; if (M) M.dx = M.dy = 0; }
    { const w = v.mesh.userData.wreck; if (w && w.how < 0) for (const h of [4, 5]) setTimeout(() => { if (v.alive) Z.CarBody.geos(w.model, 1, h); }, 300 * h); } // its dents, ready before they are needed
    v.lights = (Z.World.dayness || 0) < 0.55;
    if (game.build && game.build.on) game.toggleBuild(false);
    // Snap chase camera cleanly behind vehicle
    const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
    VH.camPos.set(v.pos.x - cc * 6.4, v.pos.y + 3.0, v.pos.z + ss * 6.4);
    { const o = game.save && game.save.settings; if (o && o.cabView != null) VH.camMode = o.cabView ? 1 : 0; } v._seq = null;
    Z.Audio && Z.Audio.engineStart && Z.Audio.engineStart(v.kind === 'truck');
    game.msg(`${v.name} · Press C for the ${VH.camMode ? 'outside' : v.kind === 'atv' ? 'first person' : 'cabin'} view`);
  };

  // getting in and out as you see it: the door opens, they climb in, pull it shut and start her up (driver.js). A moving car,
  // or one with no room beside the door, is left the quick way
  const beside = (v) => { const st = Z.Driver.stance(v), c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [v.pos.x + c * st[0] + s * st[1], v.pos.z - s * st[0] + c * st[1]]; };
  const roomBeside = (v) => { const W = Z.World, [x, z] = beside(v), y = W.groundAt(x, z, v.pos.y + 1.0); for (const c of v.cols || []) c.off = true; const no = W.blocked(x, z, 0.34, y + 0.05, 1.6, 0.3); for (const c of v.cols || []) c.off = false; return !no && Math.abs(y - v.pos.y) < 0.45; };
  VH.board = (v, game) => {
    const cam = game.camera, from = cam ? { p: cam.position.clone(), q: cam.quaternion.clone() } : null; VH.enter(v, game); if (VH.active !== v) return;
    if (Math.abs(v.speed) > 1 || !roomBeside(v)) return; Z.Audio.engineStop && Z.Audio.engineStop(); v._seq = { t: 0, dur: v.kind === 'atv' ? 1.0 : 1.75, out: false, from, said: 0 };
  };
  VH.leave = (game) => {
    const v = VH.active; if (!v || (v._seq && v._seq.out)) return; if (v._seq || Math.abs(v.speed) > 2.2 || !roomBeside(v)) return VH.exit(game);
    Z.Audio.engineStop && Z.Audio.engineStop(); v._seq = { t: 0, dur: v.kind === 'atv' ? 0.8 : 1.35, out: true, said: 0 };
  };
  const seqStep = (v, dt, game) => { // how far in they are: 1 is sat at the wheel
    const q = v._seq; if (!q) return 1; q.t += dt; const u = clamp(q.t / q.dur, 0, 1), at = q.out ? 1 - u : u, A = Z.Audio, atv = v.kind === 'atv', shut = q.out ? 0.02 : 0.95, open = q.out ? 0.90 : 0.06;
    if (!atv && q.said < 1 && u > (q.out ? 0.05 : 0.03)) { q.said = 1; A.clink && A.clink(v.pos, 'metal', 0.35); } if (!atv && q.said < 2 && u > (q.out ? 0.93 : 0.94)) { q.said = 2; A.thud && A.thud(v.pos, 0.9); A.clink && A.clink(v.pos, 'metal', 0.25); } void shut; void open;
    if (!q.out && !q.run && u > 0.9) { q.run = true; A.engineStart && A.engineStart(v.kind === 'truck'); }
    Z.Cabin.door(v, atv ? 0 : Z.Driver.doorAt(at)); if (u >= 1) { if (q.out) { const [x, z] = beside(v), W = Z.World, P = game.P, look = Z.Driver.look.yaw; VH.exit(game); P.pos.set(x, W.groundAt(x, z, v.pos.y + 1.0), z); P.yaw = v.yaw - Math.PI / 2 + (VH.camMode ? look * 0.5 : 0); return 0; } v._seq = null; return 1; } return at;
  };

  VH.atWheel = () => { const v = VH.active, q = v && v._seq; return !!v && VH.camMode === 1 && (!q || (Z.Driver.figure() && Z.Driver.figure().way >= 0.93)); }; // your own arms are on the wheel

  VH.exit = (game) => {
    const v = VH.active;
    if (!v) return;
    VH.active = null;
    const W = Z.World, P = game.P;
    const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
    // Multi-angle safe exit search so the player NEVER spawns trapped inside a wall, rock, or neighboring vehicle!
    const candidates = [
      [v.pos.x - ss * 2.15, v.pos.z - cc * 2.15], // driver side
      [v.pos.x + ss * 2.15, v.pos.z + cc * 2.15], // passenger side
      [v.pos.x - ss * 2.2 - cc * 1.4, v.pos.z - cc * 2.2 + ss * 1.4], // rear left
      [v.pos.x + ss * 2.2 - cc * 1.4, v.pos.z + cc * 2.2 + ss * 1.4], // rear right
      [v.pos.x - cc * (v.halfLen + 1.8), v.pos.z + ss * (v.halfLen + 1.8)], // behind bumper
      [v.pos.x + cc * (v.halfLen + 1.8), v.pos.z - ss * (v.halfLen + 1.8)], // front hood
    ];
    let ex = candidates[0][0], ez = candidates[0][1], ey = W.groundAt(ex, ez, v.pos.y + 1.0), found = false;
    for (const [cx, cz] of candidates) {
      const gy = W.groundAt(cx, cz, v.pos.y + 1.2);
      if (!W.blocked(cx, cz, 0.42, gy + 0.05, 1.65, 0.25)) { ex = cx; ez = cz; ey = gy; found = true; break; }
    }
    if (!found) {
      // Ultimate safe fallback: step out directly onto the vehicle's roof!
      ex = v.pos.x; ez = v.pos.z; ey = v.pos.y + v.colH + 0.15;
    }
    P.pos.set(ex, ey, ez);
    P.vel.set(0, 0, 0);
    P.yaw = v.yaw - Math.PI / 2;
    P.pitch = 0;
    v._seq = null; if (v.cabin) Z.Cabin.door(v, 0); Z.Driver.hide();
    Z.Audio && Z.Audio.engineStop && Z.Audio.engineStop();
    
  };

  VH.toggleLights = () => {
    if (!VH.active) return;
    VH.active.lights = !VH.active.lights;
    Z.Audio && Z.Audio.reload && Z.Audio.reload({ snd: {} }, 'empty');
  };
  VH.toggleCam = () => { VH.camMode = VH.camMode ? 0 : 1; Object.assign(Z.Driver.look, { yaw: 0, pitch: 0, idle: 9 }); if (VH.active) { const v = VH.active; VH.camYaw = v.yaw; } const G = Z.Game; if (G && G.save && G.save.settings) { G.save.settings.cabView = VH.camMode; Z.Prog.save(); } }; // kept for the next time you drive
  VH.honk = (game) => {
    const v = VH.active;
    if (!v || v.hornCd > 0) return;
    v.hornCd = 0.65;
    Z.Audio && Z.Audio.horn && Z.Audio.horn(v.kind === 'truck');
    Z.Zombies && Z.Zombies.notifySound && Z.Zombies.notifySound(v.pos, 58, 1.2);
    if (game) game.noise = Math.max(game.noise || 0, 0.95);
  };

  // the gearbox: five forward and reverse, or none on the quad. It only says how the engine sounds, where the needle
  // stands and when the lever moves; the pull of the engine is worked out in VH.update
  const GEAR = [0, 0.17, 0.35, 0.56, 0.78, 1.02];
  function gears(v, throttle, dt) {
    const k = Math.abs(v.speed) / v.topSpeed; let g = v.gear == null ? 1 : v.gear; v.shiftT = Math.max(0, (v.shiftT || 0) - dt);
    if (v.speed < -0.2) g = -1; else if (g < 1) g = 1; else if (g < 5 && k > GEAR[g] * 0.97) g++; else if (g > 1 && k < GEAR[g - 1] * 0.80) g--;
    if (g !== v.gear) { if (v.gear != null) v.shiftT = 0.62; v.gear = g; }
    const lo = g > 0 ? GEAR[g - 1] * 0.55 : 0, hi = g > 0 ? GEAR[g] : 0.36, f = clamp((k - lo) / (hi - lo), 0, 1), want = Math.abs(v.speed) < 0.4 ? (throttle ? 0.35 : 0) : 0.12 + f * 0.88;
    v.rpm = damp(v.rpm || 0, want * (v.shiftT > 0.22 && v.shiftT < 0.5 ? 0.6 : 1), 9, dt); // 0 ticking over, 1 as fast as it goes
  }

  // Per-frame physics simulation for all vehicles + active driver input + collisions
  VH.update = (dt, keys, game, t) => {
    const W = Z.World, LM = getLampMats(); if (Z.Drivers && game && game.P) Z.Drivers.update(dt, game.P, game); // other people's cars (drivers.js)
    if (VH.skids.size) updateSkids(dt);
    if (game && game.P) Z.Cabin.near(VH.list, game.P.pos, VH.active);

    for (let vi = VH.list.length - 1; vi >= 0; vi--) {
      const v = VH.list[vi];
      if (!v.alive) continue;
      v.hornCd = Math.max(0, v.hornCd - dt);
      const driven = VH.active === v;

      // Broken or heavily damaged engine smoke
      if (v.state === 'broken' || v.hp < v.maxHp * 0.45) {
        v.smokeT -= dt;
        if (v.smokeT <= 0 && Z.FX && Z.FX.muzzleSmoke) {
          v.smokeT = v.state === 'broken' ? 0.22 : 0.12;
          const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
          Z.FX.muzzleSmoke(_v.set(v.pos.x + cc * 1.4, v.pos.y + 1.15, v.pos.z - ss * 1.4), _v2.set(0, 1.2, 0));
        }
      }

      let throttle = 0, steerIn = 0, handbrake = false;
      if (driven && game.state === 'play') {
        const down = (act, def) => keys[Z.Settings && Z.Settings.keyCode ? Z.Settings.keyCode(act) : def] ? 1 : 0;
        throttle = down('forward', 'KeyW') - down('back', 'KeyS');
        steerIn = down('left', 'KeyA') - down('right', 'KeyD');
        handbrake = !!down('jump', 'Space');
        if (v.fuel <= 0) throttle = 0;
        if (v._seq) { if (v._seq.out || v._seq.t < v._seq.dur * 0.9) throttle = 0; if (v._seq.out) handbrake = true; }
      }

      if (v.ai && !driven) { throttle = v.ai.t; steerIn = v.ai.s; handbrake = v.ai.h; }
      // Skip sleeping parked vehicles to keep CPU overhead near zero
      if (!driven && !(v.ai && (throttle || steerIn)) && Math.abs(v.speed) < 0.05 && Math.abs(v.latVel) < 0.05 && Math.abs(v.spin || 0) < 0.02 && v.onGround) {
        continue;
      }

      if (Z.Wild && Math.abs(v.speed) > 1) { const hk = Z.Wild.hedgeAt(v.pos.x, v.pos.z); if (hk > 0) v.speed *= Math.pow(0.35, dt * hk); } // round 15: ploughing through a hedge
      const hold = tyres(v, game);
      // Engine force, braking, aerodynamic drag & rolling resistance
      v.braking = (driven || !!v.ai) && ((throttle < 0 && v.speed > 0.5) || (throttle > 0 && v.speed < -0.5) || handbrake);
      if (throttle > 0) {
        const effAccel = v.speed < 0 ? Math.min(v.accel * 2.2, hold.mu * 11) : Math.min(v.accel, hold.mu * 11.5) * clamp(1.15 - v.speed / v.topSpeed, 0.12, 1);
        v.speed += effAccel * dt;
        v.fuel = Math.max(0, v.fuel - dt * 0.42);
      } else if (throttle < 0) {
        if (v.speed > 0.4) v.speed = Math.max(0, v.speed - Math.min(v.accel * 2.1, hold.mu * 11) * dt);
        else { v.speed = Math.max(-v.topSpeed * 0.36, v.speed - v.accel * 0.72 * dt); v.fuel = Math.max(0, v.fuel - dt * 0.32); }
      } else { // rolling out of gear: the tyres and the engine drag, more on soft ground
        v.speed = damp(v.speed, 0, v.onGround ? 0.34 : 0.05, dt); if (v.onGround) { const k = dt * (hold.soft ? 1.9 : 1.1); v.speed = Math.abs(v.speed) <= k ? 0 : v.speed - Math.sign(v.speed) * k; }
      }
      if (handbrake && v.onGround) v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), hold.mu * 5.2 * dt);

      // Steering. The front wheels set how fast it would turn, the tyres how fast it can: too much speed for the bend and it
      // runs wide. Turning leaves the car moving the way it was going, and the tyres pull that sideways slide in, so with the
      // handbrake on, in the wet or on dirt, the tail comes round
      const pace = clamp(Math.abs(v.speed) / v.topSpeed, 0, 1), maxSteer = handbrake ? 0.5 : lerp(0.52, 0.15, pace);
      v.steer = damp(v.steer, steerIn * maxSteer, steerIn ? 7 : 10, dt);
      const y0 = v.yaw; let want = 0;
      if (v.onGround && Math.abs(v.speed) > 0.05) { const most = hold.mu * 9.8 * (handbrake ? 2.7 : 1.08) / Math.max(1.5, Math.abs(v.speed)); want = clamp(v.speed * Math.tan(v.steer) / (v.halfLen * 1.32), -most, most); }
      v.yawV = v.onGround ? damp(v.yawV || 0, want, handbrake ? 5 : 11, dt) : damp(v.yawV || 0, 0, 0.3, dt); if (Math.abs(v.yawV) < 1e-4) v.yawV = 0;
      v.yaw += v.yawV * dt;
      { const e = v.yaw - y0, ce = Math.cos(e), se = Math.sin(e), f = v.speed, l = v.latVel; v.speed = f * ce - l * se; v.latVel = f * se + l * ce; }
      if (v.onGround) {
        const pull = hold.mu * (handbrake ? 0.5 : 1) * 9.8 * dt, slide = Math.abs(v.latVel); v.latVel = slide <= pull ? 0 : v.latVel - Math.sign(v.latVel) * pull; v.slide = Math.max(0, slide - pull);
        if (v.slide > 0.7 && driven && Math.random() < dt * 14 && Z.FX && Z.FX.dirtBurst) {
          const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
          Z.FX.dirtBurst(_v.set(v.pos.x - cc * 1.5, v.pos.y + 0.1, v.pos.z + ss * 1.5), 0.35);
        }
      } else v.slide = 0;

      // what a blow off the centre set turning, until the tyres hold it
      if (v.spin) { v.yaw += v.spin * dt; v.spin = damp(v.spin, 0, v.onGround ? 3.2 : 0.4, dt); if (Math.abs(v.spin) < 0.01) v.spin = 0; }

      // Convert local forward + lateral velocities to world displacement (sub-stepped so speeding cars NEVER tunnel walls!)
      const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
      let vx = cc * v.speed + ss * v.latVel;
      let vz = -ss * v.speed + cc * v.latVel;
      const subN = Math.max(1, Math.min(16, Math.ceil(Math.hypot(vx, vz) * dt / 0.3)));

      // Vertical gravity + terrain ground follow + airtime jumps
      v.vel.y -= 20 * dt;
      v.pos.y += v.vel.y * dt;

      // 1. In short steps, eight points round the car against everything solid. What it runs into square stops it, what it
      // only clips lets it slide by, and a corner that catches swings it round (Contact.blow).
      for (const c of v.cols) c.off = true;
      const absSpd = Math.hypot(v.speed, v.latVel);
      const probeR = 0.46;
      const fx = v.colOffX + v.colW * 0.5 - probeR * 0.65;
      const bx = v.colOffX - v.colW * 0.5 + probeR * 0.65;
      const sw = v.colD * 0.5 - probeR * 0.6;
      const localProbes = [[fx, 0], [fx, sw], [fx, -sw], [bx, 0], [bx, sw], [bx, -sw], [v.colOffX, sw], [v.colOffX, -sw]];
      const me = { x: vx, z: vz, w: v.spin || 0, m: v.mass, i: turnMass(v.mass, v.halfLen, v.halfWid) };
      let hardest = 0, struck = false;
      const smashed = (k) => { me.x *= k; me.z *= k; struck = true; };
      for (let sub = 0; sub < subN; sub++) {
        v.pos.x += me.x * dt / subN;
        v.pos.z += me.z * dt / subN;
        for (const [lx, lz] of localProbes) {
          let px = v.pos.x + lx * cc + lz * ss;
          let pz = v.pos.z - lx * ss + lz * cc;
          const list = W.colsAt(px, pz);
          if (!list) continue;
          for (const col of list.slice()) { // (what breaks takes itself off the list)
            if (col.off || col.t === 'f' || col.t === 'r' || col.vehicle === v) continue;
            if (v.pos.y + v.colH < col.y0 || v.pos.y + 0.18 > col.y1) continue;
            const A = Z.Contact.away(col, px, pz, probeR); if (A.d <= 0) continue;
            const nx = A.x, nz = A.z, deep = Math.min(A.d, 0.6), rx = px - nx * probeR - v.pos.x, rz = pz - nz * probeR - v.pos.z;
            const into = -((me.x + me.w * rz) * nx + (me.z - me.w * rx) * nz);
            const impactPt = _v.set(px - nx * probeR, v.pos.y + 0.75, pz - nz * probeR);
            const impactDir = _v2.set(me.x, 0.2, me.z);
            if (impactDir.lengthSq() > 0.05) impactDir.normalize(); else impactDir.set(cc, 0, -ss);

            // barrels and cans are knocked away, for a little of the car's speed
            if (col.body && Z.Physics) {
              if (into <= 0) continue;
              Z.Physics.impulse(col.body, impactDir.clone().multiplyScalar(Math.max(120, absSpd * 36)), impactPt);
              Z.Physics.damage(col.body, absSpd * 10, impactPt);
              me.x -= me.x * Math.min(0.3, col.body.mass / me.m); me.z -= me.z * Math.min(0.3, col.body.mass / me.m); struck = true;
              continue;
            }
            // loose rubble: what is light flies off, what is heavy stops it; small stuff it rolls over
            if (col.debris && Z.Debris) {
              const b = col.debris; if (into <= 0.05 || b.gone) continue; const part = b.m / (b.m + me.m * 0.5);
              if (part < 0.55) { Z.Debris.ready(px - 2, px + 2, pz - 2, pz + 2); const j = Math.min(b.m, me.m * 0.5) * into * 0.9; Z.Debris.push(b, new Z.M.Vector3(-nx * j + impactDir.x * j * 0.2, j * 0.22, -nz * j + impactDir.z * j * 0.2), impactPt.clone()); if (into > 4 && Z.Frac && Z.Frac.shot) Z.Frac.shot(b, into * 14, impactPt.clone(), impactDir.clone()); me.x += nx * into * part; me.z += nz * into * part; struck = true; if (into > 3 && part > 0.08) { VH.dent(v, nx, nz, into * Math.min(1, part * 2.5)); VH.damage(v, into * part * 6); if (!v.alive) break; if (driven) game.shake(Math.min(0.4, into * part * 0.12)); } continue; }
            }
            // trees, crates, fences and walls give if it is hit hard enough
            const wreck = col.destruct && col.destruct.alive && col.destruct.kind === 'wreck';
            if (col.destruct && col.destruct.alive && into > 3 && absSpd > 3.6 && Z.Destruct) {
              Z.Destruct.damage(col.destruct, wreck ? into * 3 : absSpd * (v.kind === 'truck' ? 28 : 20), impactPt, impactDir, { vehicle: true, player: driven, by: 'vehicle' });
              if (!col.destruct.alive) {
                smashed((col.destruct.kind === 'furniture' || col.destruct.kind === 'lamp' || col.destruct.kind === 'crate') ? 0.90 : 0.72);
                VH.damage(v, Math.min(42, absSpd * 1.25) * (v.ai ? 0.4 : 1)); if (!v.alive) break;
                if (driven) game.shake(0.26);
                continue;
              }
            }
            if (into > 2.5 && absSpd > 3 && Z.Glass && Z.Glass.hit(col, impactPt, impactDir)) { smashed(0.95); continue; }
            if (into > 3 && absSpd > 3.6 && Z.Frac && Z.Frac.loose(col)) { Z.Frac.knock(col, absSpd * (v.kind === 'truck' ? 42 : 32), impactPt, impactDir, { vehicle: true }); if (!(col.hp0 > 0)) { smashed(0.78); VH.damage(v, Math.min(20, absSpd * 0.6)); if (!v.alive) break; if (driven) game.shake(0.2); continue; } }
            if (col.bit && into > 3 && absSpd > 3.6 && Z.Destruct) Z.Destruct.hitBit(col.bit, absSpd * 24, impactPt, impactDir, { vehicle: true, player: driven, by: 'vehicle' });
            if (col.struct && into > 4 && absSpd > 4.6 && Z.Base) {
              Z.Base.damage(col.struct, absSpd * 24);
              if (col.struct.hp <= 0) { smashed(0.68); continue; }
            }
            // another car, or a wreck, takes its share by weight and is pushed or spun away
            const other = col.vehicle && col.vehicle.alive ? col.vehicle : null, d = other ? null : wreck ? skidOf(col.destruct) : null, ob = other || d;
            let hit, B = null;
            if (other) { const oc = Math.cos(other.yaw), os = Math.sin(other.yaw); B = { x: oc * other.speed + os * other.latVel, z: -os * other.speed + oc * other.latVel, w: other.spin || 0, m: other.mass, i: turnMass(other.mass, other.halfLen, other.halfWid) }; } else if (d) B = d;
            const share = B ? B.m / (B.m + me.m) : 1; v.pos.x += nx * (deep * share + 0.003); v.pos.z += nz * (deep * share + 0.003); px = v.pos.x + lx * cc + lz * ss; pz = v.pos.z - lx * ss + lz * cc;
            hit = Z.Contact.blow(me, rx, rz, B, ob ? impactPt.x - (other ? other.pos.x : d.d.x) : 0, ob ? impactPt.z - (other ? other.pos.z : d.d.z) : 0, nx, nz, B ? 0.12 : 0.2, 0.3);
            if (!hit) continue;
            struck = true;
            if (other) { const oc = Math.cos(other.yaw), os = Math.sin(other.yaw); other.speed = B.x * oc - B.z * os; other.latVel = B.x * os + B.z * oc; other.spin = clamp(B.w, -5, 5); if (hit > 3) { VH.damage(other, hit * 4.5); VH.dent(other, -nx, -nz, hit); } }
            else if (d) VH.skids.add(d);
            if (hit > 3 && hit > hardest) {
              hardest = hit;
              Z.Audio && Z.Audio.impact && Z.Audio.impact(impactPt, 'metal');
              Z.FX && Z.FX.sparkle && Z.FX.sparkle(impactPt, new Z.M.Color(1, 0.78, 0.35), 9);
              if (driven) game.shake(clamp(hit * 0.045, 0.15, 0.8));
              VH.dent(v, nx, nz, hit); VH.damage(v, hit * (B ? 3.2 : 4.2) * (v.ai ? 0.4 : 1)); if (!v.alive) break;
            }
          }
          if (!v.alive) break;
        }
        if (!v.alive) break;
      }
      if (!v.alive) continue;
      if (struck) { vx = me.x; vz = me.z; v.speed = vx * cc - vz * ss; v.latVel = vx * ss + vz * cc; v.spin = clamp(me.w, -5, 5); }

      const gy = alignToTerrain(v, v.onGround ? Math.min(1, dt * 11) : dt * 2.5);
      if (v.pos.y <= gy + 0.04) {
        if (!v.onGround && v.vel.y < -5) {
          Z.Audio && Z.Audio.thud && Z.Audio.thud(v.pos, 1.4);
          if (driven) game.shake(clamp(-v.vel.y * 0.04, 0.08, 0.45));
          v.suspPitch -= 0.08;
        }
        v.pos.y = gy;
        v.vel.y = 0;
        // Next-Gen Dynamic Tire Tread Tracks stamped on dirt/mud/snow/asphalt while rolling or drifting!
        v._trackDist = (v._trackDist || 0) + Math.abs(v.speed) * dt;
        if (v._trackDist > 0.72 && Math.abs(v.speed) > 1.2 && Z.FX && Z.FX.tireTrack) {
          v._trackDist = 0;
          Z.FX.tireTrack(v.pos, v.yaw + Math.PI * 0.5, v.halfWid * 0.92);
        }
        v.onGround = true;
      } else {
        v.onGround = false;
      }
      syncColliders(v);

      // 2. High-Impact Zombie Roadkill Collisions!
      if (absSpd > 2.8 && Z.Zombies) {
        for (const zb of Z.Zombies.list.slice()) {
          if (!zb.alive || zb.rise > 0.6) continue;
          const dx = zb.pos.x - v.pos.x, dz = zb.pos.z - v.pos.z;
          const along = dx * cc - dz * ss;
          const side = dx * ss + dz * cc;
          if (Math.abs(along) < v.halfLen + 0.45 && Math.abs(side) < v.halfWid + 0.45 && Math.abs(zb.pos.y - v.pos.y) < 1.6) {
            const hitDir = _v.set(vx, 0, vz).normalize();
            const imp = hitDir.clone().multiplyScalar(clamp(absSpd * 1.15, 6, 22)).setY(clamp(absSpd * 0.35, 3, 9));
            Z.FX && Z.FX.blood && Z.FX.blood(zb.pos.clone().setY(zb.pos.y + 0.9), hitDir, 2.2, true);
            Z.Audio && Z.Audio.flesh && Z.Audio.flesh(zb.pos, absSpd > 9);
            Z.Audio && Z.Audio.thud && Z.Audio.thud(zb.pos, 1.2);
            game && game.damageZombie(zb, absSpd * 34, hitDir, 'vehicle', imp, zb.pos);
            v.speed *= 0.94;
            VH.damage(v, 5);
            if (driven) game.shake(0.18);
          }
        }
      }

      // people are knocked down the same way, and the dead are dragged along
      if (absSpd > 2.8 && Z.NPCs && Z.NPCs.units) for (const u of Z.NPCs.units.slice()) {
        if (!u.alive || (u.carT || 0) > t || !u.pos || u.in > 0) continue; const dx = u.pos.x - v.pos.x, dz = u.pos.z - v.pos.z;
        if (Math.abs(dx * cc - dz * ss) > v.halfLen + 0.4 || Math.abs(dx * ss + dz * cc) > v.halfWid + 0.35 || Math.abs(u.pos.y - v.pos.y) > 1.6) continue;
        u.carT = t + 0.6; const dir = new Z.M.Vector3(vx, 0, vz).normalize(); Z.Audio && Z.Audio.thud && Z.Audio.thud(u.pos, 1.1);
        Z.NPCs.damageUnit(u, absSpd * 16, dir, { head: false, kind: 'vehicle', point: u.pos.clone().setY(u.pos.y + 0.9), G: game, srcFaction: driven ? 'player' : 'none' }); v.speed *= 0.95;
      }
      if (absSpd > 1 && Z.Zombies && Z.Zombies.corpses) for (const rd of Z.Zombies.corpses) {
        if (rd.fade || rd.pts[0].p.distanceToSquared(v.pos) > 14) continue;
        for (const e of [0.75, -0.75]) for (const sd of [0.6, -0.6]) Z.Contact.nudge(rd, v.pos.x + cc * e * v.halfLen + ss * sd * v.halfWid, v.pos.z - ss * e * v.halfLen + cc * sd * v.halfWid, v.pos.y, vx, vz, 0.6, 0.22, dt);
      }

      // 3. Suspension dynamics, animated wheels, live 1st-person cockpit steering/gauges/wipers & armoured truck .50-cal roof turret!
      const accelKick = throttle * 0.045 - (v.braking ? 0.065 : 0);
      v.suspPitch = damp(v.suspPitch, accelKick, 8, dt);
      v.suspRoll = damp(v.suspRoll, -clamp((v.yawV || 0) * v.speed / 9, -1, 1) * 0.075, 7, dt);
      v.chassis.rotation.set(v.suspRoll, 0, v.suspPitch);
      v.wheelRot -= (v.speed / v.wR) * dt;
      for (const w of v.wheels) {
        if (w.front) w.piv.rotation.y = v.steer;
        w.spin.rotation.z = v.wheelRot;
      }
      if (v.wheelPivot) {
        if (v.kind === 'atv') v.wheelPivot.rotation.y = v.steer * 0.85;
        else v.wheelPivot.rotation.x = -v.steer * 2.6;
      }
      if (v.speedNeedle) v.speedNeedle.rotation.x = -2.2 + clamp(absSpd * 2.237 / 60, 0, 1) * 4.4; // miles an hour, clockwise
      if (v.fuelNeedle) v.fuelNeedle.rotation.x = -1.3 + clamp(v.fuel / v.maxFuel, 0, 1) * 2.6;
      const raining = game && game.run && game.run.wx && game.run.wx.rain > 0.1;
      for (const wp of v.wipers) {
        wp.rotation.x = damp(wp.rotation.x, raining ? -0.55 - Math.cos((v.wipeT = (v.wipeT || 0) + dt / v.wipers.length) * 4.2) * 0.82 : -1.40, 14, dt);
      }
      // Armoured truck roof .50-Cal Turret: auto-tracks closest zombie ahead OR fires bursts on LMB/Space!
      if (v.turretPivot && driven) {
        v.turretCd = Math.max(0, (v.turretCd || 0) - dt);
        let bestZ = null, bd = 48;
        if (Z.Zombies) {
          for (const zb of Z.Zombies.list) {
            if (!zb.alive) continue;
            const d = Math.hypot(zb.pos.x - v.pos.x, zb.pos.z - v.pos.z);
            if (d < bd) { bd = d; bestZ = zb; }
          }
        }
        const wantYaw = bestZ ? (Math.atan2(-(bestZ.pos.z - v.pos.z), bestZ.pos.x - v.pos.x) - v.yaw) : 0;
        v.turretPivot.rotation.y += Z.angDiff(v.turretPivot.rotation.y, wantYaw) * Math.min(1, dt * 8);
        const fireTurret = (game.test && game.test.mouse && game.test.mouse.l) || (bestZ && bd < 32);
        if (fireTurret && v.turretCd <= 0 && v.turretMuzzle) {
          v.turretCd = 0.14;
          v.mesh.updateMatrixWorld(true);
          const mp = v.turretMuzzle.getWorldPosition(new Z.M.Vector3());
          const ay = v.yaw + v.turretPivot.rotation.y;
          const dir = bestZ ? bestZ.pos.clone().setY(bestZ.pos.y + 1.1).sub(mp).normalize() : new Z.M.Vector3(Math.cos(ay), -0.05, -Math.sin(ay)).normalize();
          Z.FX && Z.FX.sparkle && Z.FX.sparkle(mp, new Z.M.Color(3.5, 2.2, 0.8), 3);
          Z.Audio && Z.Audio.gunshot && Z.Audio.gunshot({ snd: { f: 110, tail: 0.3, punch: 1.4 } }, mp);
          if (bestZ && game.damageZombie) {
            Z.FX && Z.FX.blood && Z.FX.blood(bestZ.pos.clone().setY(bestZ.pos.y + 1.1), dir, 1.3);
            game.damageZombie(bestZ, 125, dir, 'turret', dir.clone().multiplyScalar(8), bestZ.pos);
          }
        }
      }

      const off = v.kind === 'atv' ? W.M.lampOff : W.M.carTrim, hMat = v.lights ? LM.lampOnMat : off;
      const tMat = v.braking ? LM.brakeOnMat : v.lights ? LM.tailOnMat : off;
      for (const h of v.heads) if (h.material !== hMat) h.material = hMat;
      for (const tl of v.tails) if (tl.material !== tMat) tl.material = tMat;

      v.mesh.position.copy(v.pos);
      v.mesh.rotation.set(v.roll, v.yaw, v.pitch);

      // Keep player synced inside driver seat + feed engine sound & road noise
      if (driven && game.P) {
        game.P.pos.set(v.pos.x, v.pos.y + 0.25, v.pos.z);
        game.P.vel.set(vx, v.vel.y, vz);
        game.P.yaw = v.yaw - Math.PI / 2;
        game.noise = Math.max(game.noise || 0, 0.35 + clamp(absSpd / 20, 0, 0.55));
        gears(v, throttle, dt); v._push = v.braking ? -1 : v.speed < -0.3 ? -Math.abs(throttle) * 0.5 : Math.max(0, throttle);
        if (!v._seq || v._seq.run) Z.Audio && Z.Audio.engineUpdate && Z.Audio.engineUpdate(v.rpm, Math.abs(throttle) * (v.shiftT > 0.22 && v.shiftT < 0.5 ? 0.1 : 1));
        const M = game.test && game.test.mouse, st = game.save && game.save.settings; if (M) { const sens = 0.0022 * ((st && st.sens) || 1), iv = st && st.invert ? -1 : 1; Z.Driver.steerLook(M.dx * sens, M.dy * sens * iv, dt, v, VH.camMode === 1); M.dx = M.dy = 0; }
        v._ax = damp(v._ax || 0, dt > 0 ? (v.speed - (v._was || 0)) / dt : 0, 12, dt); v._was = v.speed; v._hand = handbrake;
        const at = seqStep(v, dt, game); if (VH.active === v) { Z.Driver.pose(v, dt, VH.camMode === 1, at); Z.Cabin.update(v, dt, game); }
      }
    }
  };

  // Drive camera smoothly when inside a vehicle (3rd-person chase or 1st-person driver cab)
  VH.updateCamera = (camera, dt) => {
    const v = VH.active;
    if (!v) return false;
    const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
    const DR = Z.Driver, L = DR.look;
    if (VH.camMode === 1) { // from the driver's own eyes: the head sits in the car, so it leans and shakes with it, but holds itself a little steadier
      const e = DR.eye(v, _v), G = Z.Game, calm = G && G.opt && G.opt.reduceMotion, sway = calm ? 0 : 1, sd = clamp((v.yawV || 0) * v.speed / 9, -1, 1), k = Math.min(1, Math.abs(v.speed) / 16);
      VH.eyeSway = damp(VH.eyeSway || 0, sd, 4, dt); VH.eyePush = damp(VH.eyePush || 0, v._push || 0, 4, dt); VH.eyeT = (VH.eyeT || 0) + dt;
      e.x += (-0.022 * VH.eyePush - (L.yaw ? Math.sin(Math.min(1.2, Math.abs(L.yaw))) * -0.03 : 0)) * 1; e.z += sway * -0.028 * VH.eyeSway - Math.sin(L.yaw) * 0.07; e.y += sway * k * (Math.sin(VH.eyeT * 21) * 0.0011 + Math.sin(VH.eyeT * 34 + 1) * 0.0008);
      v.chassis.updateWorldMatrix(true, false); camera.position.copy(e).applyMatrix4(v.chassis.matrixWorld);
      v.chassis.getWorldQuaternion(_cq); _cl.setFromAxisAngle(_up, v.yaw); _cq.slerp(_cl, calm ? 0.8 : 0.35);
      VH.eyeTurn = damp(VH.eyeTurn || 0, v.steer * 0.30, 4, dt); _ce.set((v.kind === 'humvee' ? -0.135 : v.kind === 'atv' ? -0.30 : -0.095) + L.pitch, -Math.PI / 2 + L.yaw + VH.eyeTurn, 0, 'YXZ'); camera.quaternion.copy(_cq).multiply(_cl.setFromEuler(_ce));
    } else { // behind it, on a spring; the mouse swings it round
      VH.camYaw += Z.angDiff(VH.camYaw, v.yaw) * Math.min(1, dt * 6.5);
      const big = v.kind === 'humvee' ? 1.18 : v.kind === 'truck' ? 1.10 : v.kind === 'atv' ? 0.74 : 0.95, a = VH.camYaw + L.yaw, cy = Math.cos(a), sy = Math.sin(a), R = 6.4 * big, up = Math.max(0.5, 2.25 * big - L.pitch * 5.2), tx = v.pos.x + cc * 0.9, ty = v.pos.y + 1.25 * big, tz = v.pos.z - ss * 0.9;
      const wantX = v.pos.x - cy * R, wantZ = v.pos.z + sy * R, wantY = Math.max(v.pos.y + up, Z.World.heightAt(wantX, wantZ) + 0.7), m = 1 - Math.exp(-dt * (L.idle < 0.4 ? 22 : 10));
      VH.camPos.x += (wantX - VH.camPos.x) * m; VH.camPos.y += (wantY - VH.camPos.y) * m; VH.camPos.z += (wantZ - VH.camPos.z) * m; camera.position.copy(VH.camPos);
      _v.set(tx, ty, tz); _v2.copy(VH.camPos).sub(_v); const far = _v2.length(); _v2.multiplyScalar(1 / far); for (const c of v.cols || []) c.off = true; const h = Z.World.ray(_v, _v2, far + 0.3); for (const c of v.cols || []) c.off = false; // a wall between you and the car: come in front of it
      if (h && h.t < far + 0.3) camera.position.copy(_v).addScaledVector(_v2, Math.max(1.6, h.t - 0.3));
      camera.lookAt(v.pos.x + cc * 2.4 * Math.cos(L.yaw), v.pos.y + 1.25 * big, v.pos.z - ss * 2.4 * Math.cos(L.yaw));
    }
    if (v._seq) { // getting in or out: from their eyes as they climb, or from where you stood back to behind the car
      const q = v._seq, u = clamp(q.t / q.dur, 0, 1), k = q.out ? 1 - u : u, sm = (a, b, x) => { const y = clamp((x - a) / (b - a), 0, 1); return y * y * (3 - 2 * y); };
      if (VH.camMode === 1) { Z.Driver.headAt(_v); const n = sm(0.72, 0.98, k); camera.position.lerpVectors(_v, _v2.copy(camera.position), n); const f = Z.Driver.figure(); _ce.set(-0.30 * Math.sin(Math.PI * f.way), (f.mesh.rotation.y - Math.PI / 2) * 0.85, 0, 'YXZ'); camera.quaternion.multiply(_cl.setFromEuler(_ce)); }
      if (!q.out && q.from) { const n = sm(0, VH.camMode ? 0.42 : 0.45, u); camera.position.lerpVectors(q.from.p, _v2.copy(camera.position), n); _cq.copy(camera.quaternion); camera.quaternion.copy(q.from.q).slerp(_cq, n); }
    }
    camera.fov = damp(camera.fov, 76 + clamp(Math.abs(v.speed) * 0.48, 0, 14), 7, dt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return true;
  };

  VH.clear = () => {
    VH.active = null; VH.skids.clear(); Z.Driver && Z.Driver.reset();
    Z.Audio && Z.Audio.engineStop && Z.Audio.engineStop();
    for (let i = VH.list.length - 1; i >= 0; i--) removeVehicle(VH.list[i], i);
  };
})();
