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

  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3();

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
  function buildVehicleMesh(kind, state, r) {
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
    const paint = isHumvee
      ? new THREE.MeshStandardMaterial({ color: new Z.M.Color(0.24, 0.27, 0.19), roughness: 0.68, metalness: 0.26 })
      : isAtv
        ? new THREE.MeshStandardMaterial({ color: new Z.M.Color(0.68, 0.26, 0.08), roughness: 0.36, metalness: 0.34 })
        : isTruck ? M.truck : M.cars[(r() * 4) | 0];
    const heads = [], tails = [];
    let wheelPivot = null, speedNeedle = null, fuelNeedle = null, wipers = [], turretPivot = null, turretMuzzle = null;
    const liveParts = new Set();
    const dialMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.18, 0.55, 0.36), toneMapped: false });
    const needleMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(3.2, 0.45, 0.18), toneMapped: false });
    const buildCockpit = (swX, swY, swZ, dashX, dashY, dashZ, wiperX, wiperY) => {
      // Live articulated steering wheel pivot (24-seg rim + central airbag boss + 3 spokes)
      wheelPivot = new Z.S.Group();
      wheelPivot.position.set(swX, swY, swZ);
      wheelPivot.rotation.set(0, 0, 0.42);
      const rimG = Z.Geo.torus(0.165, 0.023, 12, 24); rimG.rotateY(Math.PI / 2);
      wheelPivot.add(new Z.S.Mesh(rimG, M.rubber));
      const boss = new Z.S.Mesh(Z.Geo.cylinder(0.052, 0.058, 0.05, 16), M.iron); boss.rotation.z = Math.PI / 2;
      wheelPivot.add(boss);
      wheelPivot.add(new Z.S.Mesh(Z.Geo.bevelBox(0.032, 0.036, 0.30, 0.008, 1), M.iron));
      wheelPivot.add(new Z.S.Mesh(Z.Geo.bevelBox(0.032, 0.15, 0.036, 0.008, 1), M.iron).translateY(-0.07));
      chassis.add(wheelPivot); liveParts.add(wheelPivot);
      // Glowing Instrument Cluster (Speedometer & Fuel Gauge with live rotating needles!)
      const spDial = new Z.S.Mesh(Z.Geo.circle(0.068, 22), dialMat);
      spDial.rotation.y = -Math.PI / 2; spDial.position.set(dashX, dashY, dashZ + 0.08);
      chassis.add(spDial); liveParts.add(spDial);
      speedNeedle = new Z.S.Group(); speedNeedle.position.set(dashX - 0.008, dashY, dashZ + 0.08);
      const sn = new Z.S.Mesh(Z.Geo.box(0.006, 0.055, 0.008), needleMat); sn.position.y = 0.024;
      speedNeedle.add(sn); chassis.add(speedNeedle); liveParts.add(speedNeedle);
      const flDial = new Z.S.Mesh(Z.Geo.circle(0.052, 18), dialMat);
      flDial.rotation.y = -Math.PI / 2; flDial.position.set(dashX, dashY, dashZ - 0.07);
      chassis.add(flDial); liveParts.add(flDial);
      fuelNeedle = new Z.S.Group(); fuelNeedle.position.set(dashX - 0.008, dashY, dashZ - 0.07);
      const fn = new Z.S.Mesh(Z.Geo.box(0.006, 0.042, 0.007), needleMat); fn.position.y = 0.018;
      fuelNeedle.add(fn); chassis.add(fuelNeedle); liveParts.add(fuelNeedle);
      if (wiperX != null) {
        for (const wz of [0.36, -0.22]) {
          const wp = new Z.S.Group(); wp.position.set(wiperX, wiperY, wz);
          const arm = new Z.S.Mesh(Z.Geo.box(0.015, 0.44, 0.018), M.iron); arm.position.y = 0.22;
          wp.add(arm); chassis.add(wp); liveParts.add(wp); wipers.push(wp);
        }
      }
    };

    if (isHumvee) {
      // AAA Sculpted Slant-Back Armored HMMWV (beveled extruded profile, wheel arches, snorkel, winch, spare wheel & .50-cal turret)
      const hullProf = Z.Geo.path();
      hullProf.moveTo(-2.38, 0.56).lineTo(2.34, 0.56).lineTo(2.38, 1.24).lineTo(0.62, 1.38)
        .lineTo(0.32, 2.04).lineTo(-1.24, 2.04).lineTo(-2.34, 1.44).lineTo(-2.38, 0.56);
      const hullG = Z.Geo.extrude(hullProf, { depth: 1.96, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 3 });
      hullG.translate(0, 0, -0.98);
      addMesh(hullG, paint, 0, 0, 0);
      // Hood louver grille + raised armored hood scoop + side running boards + wheel-arch armor flares
      box(0.92, 0.09, 1.15, M.iron, 1.44, 1.37, 0, 0, 0, -0.08, 0.018);
      for (const sz of [-0.98, 0.98]) {
        box(2.55, 0.10, 0.18, M.iron, 0, 0.52, sz * 1.07, 0, 0, 0, 0.02); // side rock sliders
        box(1.92, 0.36, 0.04, M.glass, -0.58, 1.66, sz * 1.06, 0, 0, 0, 0); // armored side glass
        box(0.10, 0.16, 0.24, M.iron, 0.52, 1.52, sz * 1.16, 0, 0, 0, 0.016); // side mirrors
        for (const wx of [1.62, -1.62]) {
          addMesh(Z.Geo.torus(0.56, 0.072, 12, 24, Math.PI), M.iron, wx, 0.52, sz * 1.05);
        }
      }
      box(0.04, 0.48, 1.66, M.glass, 0.49, 1.68, 0, 0, 0, -0.34, 0); // split armored windshield
      box(0.07, 0.52, 0.08, paint, 0.50, 1.68, 0, 0, 0, -0.34, 0.012); // center windshield mullion
      // Roof snorkel air intake + rear swing-mounted spare tire + heavy brushguard bullbar + winch drum
      addMesh(Z.Geo.cylinder(0.055, 0.062, 0.95, 16), M.iron, 0.56, 1.72, -1.04);
      addMesh(Z.Geo.cylinder(0.09, 0.06, 0.16, 16), M.iron, 0.56, 2.22, -1.04);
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
      for (let gi = -3; gi <= 3; gi++) box(0.05, 0.34, 0.08, M.iron, 2.40, 1.04, gi * 0.16, 0, 0, 0, 0.012);
      for (const sz of [-0.74, 0.74]) {
        addMesh(Z.Geo.cylinder(0.125, 0.135, 0.10, 18), M.iron, 2.38, 1.08, sz, 0, 0, Math.PI / 2);
        heads.push(addMesh(Z.Geo.cylinder(0.105, 0.105, 0.06, 18), M.lampOff, 2.42, 1.08, sz, 0, 0, Math.PI / 2));
        tails.push(box(0.08, 0.18, 0.24, M.lampOff, -2.40, 1.04, sz, 0, 0, 0, 0));
      }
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
      box(0.34, 0.28, 1.72, M.iron, 0.24, 1.32, 0, 0, 0, 0, 0.02);
      buildCockpit(0.04, 1.46, 0.48, 0.16, 1.42, 0.48, 0.48, 1.38);
    } else if (isAtv) {
      // AAA Sculpted Off-Road 4x4 Tactical Quad Bike (contoured mudguards, V-twin engine, coilovers, dual exhaust, tubular racks!)
      const atvProf = Z.Geo.path();
      atvProf.moveTo(-1.02, 0.56).lineTo(-0.96, 0.88).lineTo(-0.46, 0.90).lineTo(-0.34, 0.72)
        .lineTo(0.28, 0.72).lineTo(0.44, 0.96).lineTo(0.98, 0.92).lineTo(1.04, 0.66)
        .lineTo(0.60, 0.52).lineTo(-0.60, 0.52).lineTo(-1.02, 0.56);
      const atvG = Z.Geo.extrude(atvProf, { depth: 0.92, bevelEnabled: true, bevelThickness: 0.055, bevelSize: 0.05, bevelSegments: 3 });
      atvG.translate(0, 0, -0.46);
      addMesh(atvG, paint, 0, 0, 0);
      // Contoured leather saddle seat + tank bolster
      const seat = Z.Geo.bevelBox(0.76, 0.22, 0.44, 0.06, 3);
      addMesh(seat, M.soil, -0.26, 0.96, 0);
      // Visible V-twin engine block + cooling fins + dual chrome exhaust mufflers + 4 coilover shock springs!
      box(0.56, 0.34, 0.46, M.iron, 0.0, 0.48, 0, 0, 0, 0, 0.03);
      for (const sz of [-0.22, 0.22]) {
        addMesh(Z.Geo.cylinder(0.045, 0.052, 0.64, 16), M.steel, -0.64, 0.54, sz, 0, 0, Math.PI / 2 - 0.14);
      }
      for (const [sx, sz] of [[0.68, 0.44], [0.68, -0.44], [-0.68, 0.44], [-0.68, -0.44]]) {
        addMesh(Z.Geo.cylinder(0.022, 0.022, 0.34, 12), M.steel, sx, 0.48, sz, sz > 0 ? -0.28 : 0.28);
        for (let ci = 0; ci < 4; ci++) addMesh(Z.Geo.torus(0.042, 0.011, 8, 14), paint, sx, 0.38 + ci * 0.055, sz, Math.PI / 2);
      }
      // Tubular front/rear steel cargo racks + bullbar bumper
      for (const rx of [0.72, -0.78]) {
        box(0.56, 0.045, 0.88, M.iron, rx, 1.00, 0, 0, 0, 0, 0.012);
        for (const sz of [-0.42, 0.42]) addMesh(Z.Geo.cylinder(0.020, 0.020, 0.56, 12), M.iron, rx, 1.04, sz, 0, 0, Math.PI / 2);
      }
      addMesh(Z.Geo.cylinder(0.028, 0.028, 0.92, 14), M.iron, 1.06, 0.72, 0, Math.PI / 2);
      // Live turning handlebars + grips + handguards
      wheelPivot = new Z.S.Group(); wheelPivot.position.set(0.32, 1.08, 0);
      const hb = new Z.S.Mesh(Z.Geo.cylinder(0.022, 0.022, 0.84, 16), M.steel); hb.rotation.x = Math.PI / 2;
      wheelPivot.add(hb);
      for (const gz of [-0.36, 0.36]) {
        const gr = new Z.S.Mesh(Z.Geo.cylinder(0.030, 0.030, 0.16, 16), M.rubber); gr.rotation.x = Math.PI / 2; gr.position.z = gz;
        wheelPivot.add(gr);
      }
      chassis.add(wheelPivot); liveParts.add(wheelPivot);
      const spDial = new Z.S.Mesh(Z.Geo.circle(0.06, 18), dialMat); spDial.rotation.set(0, -Math.PI / 2, 0.4); spDial.position.set(0.36, 1.10, 0);
      chassis.add(spDial); liveParts.add(spDial);
      speedNeedle = new Z.S.Group(); speedNeedle.position.set(0.35, 1.10, 0);
      const sn = new Z.S.Mesh(Z.Geo.box(0.006, 0.048, 0.007), needleMat); sn.position.y = 0.02; speedNeedle.add(sn);
      chassis.add(speedNeedle); liveParts.add(speedNeedle);
      heads.push(box(0.08, 0.14, 0.34, M.lampOff, 1.02, 0.84, 0, 0, 0, 0, 0));
      tails.push(box(0.07, 0.10, 0.28, M.lampOff, -1.02, 0.82, 0, 0, 0, 0, 0));
    } else if (isTruck) {
      // AAA Sculpted 4x4 Pickup Truck (beveled panels, curved fenders, exhaust, LED roof lightbar, bed spare tire & bullbar)
      box(1.96, 0.62, 1.72, paint, 1.16, 0.88, 0, 0, 0, 0, 0.055);
      box(1.88, 0.16, 1.64, paint, 1.14, 1.21, 0, 0, 0, -0.055, 0.045);
      box(1.38, 0.09, 0.94, paint, 1.06, 1.28, 0, 0, 0, -0.045, 0.028);
      box(1.50, 0.72, 1.80, paint, -0.28, 0.96, 0, 0, 0, 0, 0.05);
      box(1.26, 0.12, 1.68, paint, -0.34, 1.89, 0, 0, 0, 0, 0.04);
      box(1.16, 0.07, 1.50, paint, -0.34, 1.95, 0, 0, 0, 0, 0.025);
      for (const sz of [-0.84, 0.84]) {
        box(0.10, 0.68, 0.10, paint, 0.34, 1.56, sz, 0, 0, 0.28, 0.02);
        box(0.14, 0.64, 0.10, paint, -0.96, 1.56, sz, 0, 0, 0, 0.02);
        box(0.11, 0.17, 0.24, M.iron, 0.34, 1.40, sz * 1.16, 0, 0, 0, 0.022);
        box(1.42, 0.08, 0.16, M.iron, -0.30, 0.48, sz * 1.10, 0, 0, 0, 0.018); // side running board step
        for (const wx of [1.32, -2.35]) {
          addMesh(Z.Geo.torus(0.52, 0.072, 12, 24, Math.PI), M.iron, wx, 0.45, sz * 1.05);
        }
      }
      box(0.03, 0.60, 1.54, M.glass, 0.40, 1.58, 0, 0, 0, -0.27, 0);
      box(0.03, 0.54, 1.50, M.glass, -1.01, 1.58, 0, 0, 0, 0, 0);
      box(1.02, 0.50, 0.03, M.glass, -0.32, 1.58, 0.89, 0, 0, 0, 0);
      box(1.02, 0.50, 0.03, M.glass, -0.32, 1.58, -0.89, 0, 0, 0, 0);
      box(0.32, 0.26, 1.52, M.iron, 0.26, 1.22, 0, 0, 0, 0, 0.025);
      box(0.45, 0.56, 1.48, M.soil, -0.62, 1.18, 0, 0, 0, 0, 0.04);
      buildCockpit(0.04, 1.36, 0.42, 0.14, 1.34, 0.42, 0.40, 1.30);
      // Cargo bed + spare tire inside bed + chrome exhaust tailpipe + tubular rollbar + roof floodlights
      box(2.58, 0.14, 1.84, paint, -2.30, 0.72, 0, 0, 0, 0, 0.025);
      box(2.58, 0.56, 0.12, paint, -2.30, 1.04, 0.89, 0, 0, 0, 0.025);
      box(2.58, 0.56, 0.12, paint, -2.30, 1.04, -0.89, 0, 0, 0, 0.025);
      box(2.58, 0.06, 0.14, M.iron, -2.30, 1.33, 0.89, 0, 0, 0, 0.015);
      box(2.58, 0.06, 0.14, M.iron, -2.30, 1.33, -0.89, 0, 0, 0, 0.015);
      box(0.12, 0.55, 1.84, paint, -3.56, 1.04, 0, 0, 0, 0, 0.025);
      addMesh(Z.Geo.torus(0.32, 0.11, 10, 22), M.rubber, -2.70, 0.90, 0, Math.PI / 2); // spare tire in truck bed
      addMesh(Z.Geo.cylinder(0.042, 0.042, 0.65, 16), M.steel, -3.45, 0.44, -0.68, 0, 0, Math.PI / 2); // chrome exhaust
      const rbTop = Z.Geo.cylinder(0.048, 0.048, 1.66, 18); rbTop.rotateX(Math.PI / 2);
      addMesh(rbTop, M.iron, -1.24, 1.94, 0);
      for (const sz of [-0.82, 0.82]) {
        addMesh(Z.Geo.cylinder(0.048, 0.048, 0.84, 16), M.iron, -1.24, 1.52, sz);
        addMesh(Z.Geo.cylinder(0.042, 0.042, 1.18, 16), M.iron, -1.78, 1.56, sz, 0, 0, 0.72);
      }
      // Roof auxiliary off-road spotlamp pods on rollbar
      for (const sz of [-0.42, 0, 0.42]) {
        addMesh(Z.Geo.cylinder(0.085, 0.065, 0.10, 16), M.iron, -1.22, 2.06, sz, 0, 0, Math.PI / 2);
      }
      box(0.26, 0.28, 1.96, M.iron, 2.20, 0.66, 0, 0, 0, 0, 0.032);
      addMesh(Z.Geo.cylinder(0.034, 0.034, 1.24, 16), M.iron, 2.24, 1.12, 0, Math.PI / 2);
      for (const sz of [-0.58, 0.58]) addMesh(Z.Geo.cylinder(0.034, 0.034, 0.44, 16), M.steel, 2.24, 0.88, sz);
      for (let gi = 0; gi < 4; gi++) box(0.04, 0.045, 1.02, M.steel, 2.15, 0.84 + gi * 0.095, 0, 0, 0, 0, 0.01);
      box(0.18, 0.20, 1.88, M.iron, -3.64, 0.62, 0, 0, 0, 0, 0.025);
      for (const sz of [-0.66, 0.66]) {
        heads.push(box(0.08, 0.16, 0.30, M.lampOff, 2.15, 1.02, sz, 0, 0, 0, 0));
        tails.push(box(0.07, 0.18, 0.22, M.lampOff, -3.62, 0.96, sz, 0, 0, 0, 0));
      }
      for (const sz of [-0.64, 0.64]) box(1.12, 0.045, 0.045, M.iron, -0.34, 2.00, sz, 0, 0, 0, 0.01);
      for (const rx of [-0.82, -0.34, 0.14]) box(0.045, 0.035, 1.32, M.iron, rx, 2.01, 0, 0, 0, 0, 0.01);
    } else {
      // AAA Sculpted Survivor Sedan — smooth multi-curve aerodynamic extruded body, beveled bumpers, dual exhaust & flares
      const bodyProf = Z.Geo.path();
      bodyProf.moveTo(-2.12, 0.34).lineTo(2.14, 0.34).quadraticCurveTo(2.22, 0.62, 2.06, 0.82)
        .quadraticCurveTo(1.52, 0.96, 0.88, 0.96).lineTo(0.32, 1.52).lineTo(-0.92, 1.52)
        .lineTo(-1.42, 0.96).quadraticCurveTo(-1.88, 0.95, -2.14, 0.86).lineTo(-2.12, 0.34);
      const bodyG = Z.Geo.extrude(bodyProf, { depth: 1.62, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.085, bevelSize: 0.07, bevelSegments: 3 });
      bodyG.translate(0, 0, -0.81);
      addMesh(bodyG, paint, 0, 0, 0);
      // Windshield, rear glass & side windows
      box(0.03, 0.58, 1.44, M.glass, 0.60, 1.24, 0, 0, 0, -0.78, 0);
      box(0.03, 0.52, 1.42, M.glass, -1.16, 1.24, 0, 0, 0, 0.72, 0);
      box(1.82, 0.44, 0.03, M.glass, -0.26, 1.24, 0.88, 0, 0, 0, 0);
      box(1.82, 0.44, 0.03, M.glass, -0.26, 1.24, -0.88, 0, 0, 0, 0);
      // Aerodynamic side mirrors, door trim strips, 24-seg wheel flares, dual chrome exhausts & shark-fin antenna
      for (const sz of [-0.86, 0.86]) {
        box(0.11, 0.13, 0.22, M.iron, 0.56, 1.04, sz * 1.12, 0, 0, 0, 0.025);
        box(2.05, 0.055, 0.045, M.iron, -0.05, 0.60, sz * 1.07, 0, 0, 0, 0.012);
        for (const wx of [1.32, -1.32]) {
          addMesh(Z.Geo.torus(0.43, 0.056, 12, 24, Math.PI), M.iron, wx, 0.37, sz * 1.04);
        }
      }
      for (const sz of [-0.52, 0.52]) addMesh(Z.Geo.cylinder(0.034, 0.034, 0.26, 14), M.steel, -2.16, 0.34, sz, 0, 0, Math.PI / 2);
      box(0.16, 0.09, 0.03, M.iron, -0.82, 1.62, 0, 0, 0, 0.35, 0.008); // roof shark-fin
      box(0.28, 0.22, 1.44, M.iron, 0.42, 0.94, 0, 0, 0, 0, 0.02);
      buildCockpit(0.22, 1.04, 0.38, 0.31, 1.02, 0.38, 0.54, 1.00);
      box(0.16, 0.22, 1.78, M.steel, 2.22, 0.46, 0, 0, 0, 0, 0.035);
      box(0.16, 0.22, 1.78, M.steel, -2.20, 0.46, 0, 0, 0, 0, 0.035);
      for (let gi = 0; gi < 3; gi++) box(0.04, 0.035, 0.94, M.iron, 2.20, 0.66 + gi * 0.065, 0, 0, 0, 0, 0.01);
      for (const sz of [-0.60, 0.60]) {
        heads.push(box(0.08, 0.14, 0.28, M.lampOff, 2.18, 0.74, sz, 0, 0, 0, 0));
        tails.push(box(0.07, 0.14, 0.30, M.lampOff, -2.19, 0.74, sz, 0, 0, 0, 0));
      }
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

    // AAA 32-segment deep-profile wheels + recessed 6-spoke alloy rims + ventilated brake disc rotor & lug nuts
    const wR = isHumvee ? 0.50 : isTruck ? 0.44 : isAtv ? 0.32 : 0.36;
    const wW = isHumvee ? 0.34 : isTruck ? 0.30 : isAtv ? 0.24 : 0.24;
    const makeWheelGeos = (sgn) => {
      const rubParts = [], metParts = [];
      const treadG = Z.Geo.cylinder(wR, wR, wW * 0.72, 32, 2); treadG.rotateX(Math.PI / 2); rubParts.push(W.norm(treadG)); treadG.dispose();
      const sOut = Z.Geo.torus(wR - wW * 0.22, wW * 0.22, 12, 32); sOut.translate(0, 0, sgn * wW * 0.26); rubParts.push(W.norm(sOut)); sOut.dispose();
      const sIn = Z.Geo.torus(wR - wW * 0.22, wW * 0.22, 12, 32); sIn.translate(0, 0, -sgn * wW * 0.26); rubParts.push(W.norm(sIn)); sIn.dispose();
      const rim = Z.Geo.torus(wR * 0.57, 0.030, 10, 28); rim.translate(0, 0, sgn * wW * 0.44); metParts.push(W.norm(rim)); rim.dispose();
      const rotor = Z.Geo.cylinder(wR * 0.46, wR * 0.46, 0.032, 24); rotor.rotateX(Math.PI / 2); rotor.translate(0, 0, sgn * wW * 0.14); metParts.push(W.norm(rotor)); rotor.dispose();
      const hub = Z.Geo.cylinder(wR * 0.22, wR * 0.25, wW * 0.58, 18); hub.rotateX(Math.PI / 2); metParts.push(W.norm(hub)); hub.dispose();
      for (let sp = 0; sp < 6; sp++) {
        const ang = sp * Math.PI / 3;
        const sm = Z.Geo.bevelBox(wR * 0.46, 0.044, 0.038, 0.008, 1);
        sm.translate(wR * 0.30, 0, 0); sm.rotateZ(ang); sm.translate(0, 0, sgn * wW * 0.40);
        metParts.push(W.norm(sm)); sm.dispose();
        const lug = Z.Geo.cylinder(0.015, 0.015, 0.035, 8); lug.rotateX(Math.PI / 2);
        lug.translate(Math.cos(ang) * wR * 0.14, Math.sin(ang) * wR * 0.14, sgn * wW * 0.48);
        metParts.push(W.norm(lug)); lug.dispose();
      }
      const rg = W.merge(rubParts), mg = W.merge(metParts);
      rubParts.forEach(p => p.dispose()); metParts.forEach(p => p.dispose());
      return [rg, mg];
    };
    const [wRubPos, wMetPos] = makeWheelGeos(1);
    const [wRubNeg, wMetNeg] = makeWheelGeos(-1);
    const coords = isHumvee
      ? [[1.62, 1.04, true], [1.62, -1.04, true], [-1.62, 1.04, false], [-1.62, -1.04, false]]
      : isAtv
        ? [[0.72, 0.58, true], [0.72, -0.58, true], [-0.72, 0.58, false], [-0.72, -0.58, false]]
        : isTruck
          ? [[1.32, 0.90, true], [1.32, -0.90, true], [-2.35, 0.90, false], [-2.35, -0.90, false]]
          : [[1.32, 0.86, true], [1.32, -0.86, true], [-1.32, 0.86, false], [-1.32, -0.86, false]];

    const wheels = [];
    for (const [wx, wz, front] of coords) {
      const piv = new Z.S.Group(); piv.position.set(wx, wR, wz);
      const spin = new Z.S.Group();
      const tire = new Z.S.Mesh(wz >= 0 ? wRubPos : wRubNeg, M.rubber); tire.castShadow = true;
      const rim = new Z.S.Mesh(wz >= 0 ? wMetPos : wMetNeg, M.steel);
      spin.add(tire, rim); piv.add(spin); root.add(piv);
      wheels.push({ piv, spin, front, r: wR });
    }
    root.userData.cullRadius = isAtv ? 2.8 : 4.6;

    return { root, chassis, wheels, heads, tails, wR, wheelPivot, speedNeedle, fuelNeedle, wipers, turretPivot, turretMuzzle };
  }

  // Spawn a vehicle in the world ('drivable' or 'broken' — wrecks stay in world.js/destruct.js)
  VH.spawn = (opts) => {
    const W = Z.World;
    const kind = opts.kind || (Math.random() < 0.35 ? 'truck' : Math.random() < 0.65 ? 'sedan' : Math.random() < 0.85 ? 'atv' : 'humvee');
    const state = opts.state || 'drivable'; // 'drivable' | 'broken'
    const r = opts.r || Math.random;
    const built = buildVehicleMesh(kind, state, r);
    const gy = W.heightAt(opts.x, opts.z);
    const isTruck = kind === 'truck', isHumvee = kind === 'humvee', isAtv = kind === 'atv';
    const trunkGrid = Z.Prog && Z.Prog.Grid ? new Z.Prog.Grid(isAtv ? 4 : 6, isAtv ? 3 : 5) : null;
    if (trunkGrid && Math.random() < 0.65) {
      trunkGrid.place(isHumvee ? 'medkit' : 'scrap');
      if (Math.random() < 0.45) trunkGrid.place(isHumvee ? 'parts' : 'fuel');
    }

    const v = {
      id: 'veh_' + (VH.list.length + 1) + '_' + ((Math.random() * 1e5) | 0),
      kind,
      name: isHumvee ? 'Armored Humvee (.50 MG)' : isAtv ? 'Tactical Off-Road ATV' : isTruck ? '4x4 Pickup Truck' : 'Survivor Sedan',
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

    VH.list.push(v);
    return v;
  };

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
    const W = Z.World;
    for (let i = VH.list.length - 1; i >= 0; i--) {
      const v = VH.list[i];
      if (v === VH.active || v.chunkKey !== c.key) continue;
      // Don't despawn a vehicle the player drove away from its original chunk
      if (Math.hypot(v.pos.x - c.ox, v.pos.z - c.oz) > 60) continue;
      removeVehicle(v, i);
    }
  };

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
    wreck.traverse(o => { if (o.isMesh) o.material = W.M.burnt; });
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
    v.hp = Math.min(v.maxHp, Math.max(v.hp + v.maxHp * 0.55, v.maxHp * 0.85));
    v.fuel = Math.max(v.fuel, 65);
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    Z.Audio && Z.Audio.impact && Z.Audio.impact(v.pos, 'metal');
    Z.FX && Z.FX.sparkle && Z.FX.sparkle(v.pos.clone().setY(v.pos.y + 1.1), new Z.M.Color(1, 0.82, 0.35), 10);
    game.addXP && game.addXP(45);
    game.msg(`${v.name} repaired! Hold F to drive.`);
    return true;
  };

  // Refuel vehicle using Fuel Can from backpack
  VH.refuel = (v, game) => {
    const it = game.pack.items.find(x => x.id === 'fuel');
    if (!it) { game.msg('Need a Fuel Can to refuel'); Z.Audio && Z.Audio.deny(); return false; }
    game.pack.remove(it);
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
      if (!v.alive) continue;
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
    if (!v || !v.alive || v.state !== 'drivable' || VH.active) return;
    VH.active = v;
    VH.camYaw = v.yaw;
    v.lights = (Z.World.dayness || 0) < 0.55;
    if (game.build && game.build.on) game.toggleBuild(false);
    // Snap chase camera cleanly behind vehicle
    const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
    VH.camPos.set(v.pos.x - cc * 6.4, v.pos.y + 3.0, v.pos.z + ss * 6.4);
    Z.Audio && Z.Audio.engineStart && Z.Audio.engineStart(v.kind === 'truck');
    game.msg(`Driving ${v.name} · WASD drive · Space drift · L lights · C cam · H horn · F exit`);
  };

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
    Z.Audio && Z.Audio.engineStop && Z.Audio.engineStop();
    game.msg(`Exited ${v.name}`);
  };

  VH.toggleLights = () => {
    if (!VH.active) return;
    VH.active.lights = !VH.active.lights;
    Z.Audio && Z.Audio.reload && Z.Audio.reload({ snd: {} }, 'empty');
  };
  VH.toggleCam = () => { VH.camMode = VH.camMode ? 0 : 1; };
  VH.honk = (game) => {
    const v = VH.active;
    if (!v || v.hornCd > 0) return;
    v.hornCd = 0.65;
    Z.Audio && Z.Audio.horn && Z.Audio.horn(v.kind === 'truck');
    Z.Zombies && Z.Zombies.notifySound && Z.Zombies.notifySound(v.pos, 58, 1.2);
    if (game) game.noise = Math.max(game.noise || 0, 0.95);
  };

  // Per-frame physics simulation for all vehicles + active driver input + collisions
  VH.update = (dt, keys, game, t) => {
    const W = Z.World, LM = getLampMats();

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
        throttle = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
        steerIn = (keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0);
        handbrake = !!keys.Space;
        if (v.fuel <= 0) throttle = 0;
      }

      // Skip sleeping parked vehicles to keep CPU overhead near zero
      if (!driven && Math.abs(v.speed) < 0.05 && Math.abs(v.latVel) < 0.05 && v.onGround) {
        continue;
      }

      // Engine force, braking, aerodynamic drag & rolling resistance
      v.braking = driven && ((throttle < 0 && v.speed > 0.5) || (throttle > 0 && v.speed < -0.5) || handbrake);
      if (throttle > 0) {
        const effAccel = v.speed < 0 ? v.accel * 2.2 : v.accel * clamp(1 - v.speed / v.topSpeed, 0.12, 1);
        v.speed += effAccel * dt;
        v.fuel = Math.max(0, v.fuel - dt * 0.42);
      } else if (throttle < 0) {
        if (v.speed > 0.4) v.speed -= v.accel * 2.1 * dt;
        else { v.speed = Math.max(-v.topSpeed * 0.36, v.speed - v.accel * 0.72 * dt); v.fuel = Math.max(0, v.fuel - dt * 0.32); }
      } else {
        v.speed = damp(v.speed, 0, v.onGround ? 1.8 : 0.25, dt);
      }
      if (handbrake && v.onGround) {
        v.speed = damp(v.speed, 0, 2.8, dt);
      }

      // Ackermann speed-sensitive steering + handbrake drift oversteer
      const maxSteer = lerp(0.58, 0.24, clamp(Math.abs(v.speed) / v.topSpeed, 0, 1));
      v.steer = damp(v.steer, steerIn * maxSteer, 9, dt);
      if (v.onGround && Math.abs(v.speed) > 0.15) {
        const dirSign = v.speed >= 0 ? 1 : -1;
        const turnRate = (v.steer * clamp(Math.abs(v.speed) / 4.2, 0.1, 1.55) * (handbrake ? 1.55 : 1.0)) * dirSign;
        v.yaw += turnRate * dt;
        // Lateral drift momentum kick on sharp turns / handbrake
        const grip = handbrake ? 2.4 : 7.5;
        v.latVel += (-turnRate * v.speed * (handbrake ? 0.48 : 0.16)) * dt;
        v.latVel = damp(v.latVel, 0, grip, dt);
        if (handbrake && Math.abs(v.speed) > 7 && Math.random() < dt * 14 && Z.FX && Z.FX.dirtBurst) {
          const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
          Z.FX.dirtBurst(_v.set(v.pos.x - cc * 1.5, v.pos.y + 0.1, v.pos.z + ss * 1.5), 0.35);
        }
      } else {
        v.latVel = damp(v.latVel, 0, 1.5, dt);
      }

      // Convert local forward + lateral velocities to world displacement (sub-stepped so speeding cars NEVER tunnel walls!)
      const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
      const vx = cc * v.speed + ss * v.latVel;
      const vz = -ss * v.speed + cc * v.latVel;
      const stepDx = vx * dt, stepDz = vz * dt;
      const stepDist = Math.hypot(stepDx, stepDz);
      const subN = Math.max(1, Math.min(6, Math.ceil(stepDist / 0.35)));

      // Vertical gravity + terrain ground follow + airtime jumps
      v.vel.y -= 20 * dt;
      v.pos.y += v.vel.y * dt;

      // 1. Sub-stepped 6-point OBB bumper/corner collisions with World, Destructibles, Player Structures & Other Vehicles!
      for (const c of v.cols) c.off = true;
      const absSpd = Math.abs(v.speed);
      const probeR = 0.46;
      const fx = v.colOffX + v.colW * 0.5 - probeR * 0.65;
      const bx = v.colOffX - v.colW * 0.5 + probeR * 0.65;
      const sw = v.colD * 0.5 - probeR * 0.6;
      const localProbes = [[fx, 0], [fx, sw], [fx, -sw], [bx, 0], [bx, sw], [bx, -sw]];
      let crashed = false;
      for (let sub = 0; sub < subN && !crashed; sub++) {
        const prevX = v.pos.x, prevZ = v.pos.z;
        v.pos.x += stepDx / subN;
        v.pos.z += stepDz / subN;
        for (const [lx, lz] of localProbes) {
          const px = v.pos.x + lx * cc + lz * ss;
          const pz = v.pos.z - lx * ss + lz * cc;
          const list = W.colsAt(px, pz);
          if (!list) continue;
          for (const col of list) {
            if (col.off || col.t === 'f' || col.t === 'r' || col.vehicle === v) continue;
            if (v.pos.y + v.colH < col.y0 || v.pos.y + 0.18 > col.y1) continue;
            let hit = false;
            if (col.t === 'c') {
              if (Math.hypot(px - col.x, pz - col.z) < col.r + probeR) hit = true;
            } else if (col.t === 'obb') {
              const dx = px - col.x, dz = pz - col.z;
              const olx = dx * col.cos - dz * col.sin, olz = dx * col.sin + dz * col.cos;
              const dlx = olx - clamp(olx, -col.hx, col.hx), dlz = olz - clamp(olz, -col.hz, col.hz);
              if (dlx * dlx + dlz * dlz < probeR * probeR) hit = true;
            } else if (col.t === 'b') {
              const cx = clamp(px, col.x0, col.x1), cz = clamp(pz, col.z0, col.z1);
              if (Math.hypot(px - cx, pz - cz) < probeR) hit = true;
            }
            if (!hit) continue;

            const impactPt = _v.set(px, v.pos.y + 0.75, pz);
            const impactDir = _v2.set(vx, 0.2, vz);
            if (impactDir.lengthSq() > 1e-4) impactDir.normalize(); else impactDir.set(cc, 0, -ss);

            // Vehicle-to-Vehicle collision: transfer real momentum, wake parked car, spark & crunch!
            if (col.vehicle && col.vehicle.alive) {
              const other = col.vehicle;
              const relSpd = Math.hypot(vx - Math.cos(other.yaw) * other.speed, vz + Math.sin(other.yaw) * other.speed);
              const massRatio = v.mass / (v.mass + other.mass);
              const oc = Math.cos(other.yaw), os = Math.sin(other.yaw);
              const pushAlong = (vx * oc - vz * os) * massRatio * 0.95;
              const pushLat = (vx * os + vz * oc) * massRatio * 0.55;
              other.speed += pushAlong;
              other.latVel += pushLat;
              other.onGround = true;
              if (relSpd > 3.0) {
                VH.damage(other, relSpd * 4.5);
                VH.damage(v, relSpd * 3.2);
                Z.Audio && Z.Audio.impact && Z.Audio.impact(impactPt, 'metal');
                Z.FX && Z.FX.sparkle && Z.FX.sparkle(impactPt, new Z.M.Color(1, 0.8, 0.35), 10);
                if (driven) game.shake(clamp(relSpd * 0.04, 0.14, 0.7));
              }
              v.pos.x = prevX; v.pos.z = prevZ;
              v.speed *= -0.18;
              v.latVel *= 0.35;
              crashed = true;
              break;
            }

            // Kinetic smash through physics barrels/gas cans, destructible trees/crates/lamps/barriers/walls, and structures!
            if (col.body && Z.Physics) {
              Z.Physics.impulse(col.body, impactDir.clone().multiplyScalar(Math.max(120, absSpd * 36)), impactPt);
              Z.Physics.damage(col.body, absSpd * 10, impactPt);
              continue;
            }
            if (col.destruct && col.destruct.alive && absSpd > 3.6 && Z.Destruct) {
              const smashDmg = absSpd * (v.kind === 'truck' ? 28 : 20);
              Z.Destruct.damage(col.destruct, smashDmg, impactPt, impactDir, { vehicle: true, player: driven });
              if (!col.destruct.alive) {
                v.speed *= (col.destruct.kind === 'furniture' || col.destruct.kind === 'lamp' || col.destruct.kind === 'crate') ? 0.90 : 0.72;
                VH.damage(v, Math.min(42, absSpd * 1.25));
                if (driven) game.shake(0.26);
                continue;
              }
            }
            if (col.struct && absSpd > 4.6 && Z.Base) {
              Z.Base.damage(col.struct, absSpd * 24);
              if (col.struct.hp <= 0) { v.speed *= 0.68; continue; }
            }
            v.pos.x = prevX; v.pos.z = prevZ;
            if (absSpd > 3.5) {
              VH.damage(v, absSpd * 4.2);
              Z.Audio && Z.Audio.impact && Z.Audio.impact(impactPt, 'metal');
              Z.FX && Z.FX.sparkle && Z.FX.sparkle(impactPt, new Z.M.Color(1, 0.78, 0.35), 8);
              if (driven) game.shake(clamp(absSpd * 0.045, 0.15, 0.8));
            }
            v.speed = -v.speed * 0.28;
            v.latVel *= 0.3;
            crashed = true;
            break;
          }
          if (crashed) break;
        }
      }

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

      // 3. Suspension dynamics, animated wheels, live 1st-person cockpit steering/gauges/wipers & Humvee .50-cal roof turret!
      const accelKick = throttle * 0.045 - (v.braking ? 0.065 : 0);
      v.suspPitch = damp(v.suspPitch, accelKick, 8, dt);
      v.suspRoll = damp(v.suspRoll, -v.steer * clamp(v.speed / 14, -1, 1) * 0.09, 8, dt);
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
      if (v.speedNeedle) v.speedNeedle.rotation.x = 1.9 - clamp(absSpd / Math.max(1, v.topSpeed), 0, 1) * 3.8;
      if (v.fuelNeedle) v.fuelNeedle.rotation.x = 1.6 - clamp(v.fuel / v.maxFuel, 0, 1) * 3.2;
      const raining = game && game.run && game.run.wx && game.run.wx.rain > 0.1;
      for (const wp of v.wipers) {
        wp.rotation.x = raining ? Math.sin(t * 4.5) * 0.65 - 0.15 : -0.78;
      }
      // Armored Humvee Roof .50-Cal Turret: auto-tracks closest zombie ahead OR fires bursts on LMB/Space!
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

      const hMat = v.lights ? LM.lampOnMat : W.M.lampOff;
      const tMat = v.braking ? LM.brakeOnMat : v.lights ? LM.tailOnMat : W.M.lampOff;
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
        Z.Audio && Z.Audio.engineUpdate && Z.Audio.engineUpdate(absSpd / v.topSpeed, Math.abs(throttle));
      }
    }
  };

  // Drive camera smoothly when inside a vehicle (3rd-person chase or 1st-person driver cab)
  VH.updateCamera = (camera, dt) => {
    const v = VH.active;
    if (!v) return false;
    const cc = Math.cos(v.yaw), ss = Math.sin(v.yaw);
    if (VH.camMode === 1) {
      // True 1st-Person Driver Cockpit View (sees live turning steering wheel, glowing gauges & animated wipers!)
      const seatFwd = v.kind === 'atv' ? -0.18 : v.kind === 'humvee' ? -0.22 : v.kind === 'truck' ? -0.28 : -0.08;
      const seatSide = v.kind === 'atv' ? 0 : v.kind === 'humvee' ? 0.48 : v.kind === 'truck' ? 0.42 : 0.38;
      const seatH = v.kind === 'atv' ? 1.44 : v.kind === 'humvee' ? 1.72 : v.kind === 'truck' ? 1.60 : 1.28;
      const cabX = v.pos.x + cc * seatFwd + ss * seatSide;
      const cabZ = v.pos.z - ss * seatFwd + cc * seatSide;
      camera.position.set(cabX, v.pos.y + seatH, cabZ);
      camera.lookAt(v.pos.x + cc * 24 + ss * seatSide * 0.4, v.pos.y + seatH - 0.14 + Math.sin(v.pitch) * 16, v.pos.z - ss * 24 + cc * seatSide * 0.4);
    } else {
      // Smooth spring-damped 3rd-person chase camera
      VH.camYaw += Z.angDiff(VH.camYaw, v.yaw) * Math.min(1, dt * 6.5);
      const cy = Math.cos(VH.camYaw), sy = Math.sin(VH.camYaw);
      const wantX = v.pos.x - cy * 6.6;
      const wantZ = v.pos.z + sy * 6.6;
      const groundAtCam = Z.World.heightAt(wantX, wantZ);
      const wantY = Math.max(v.pos.y + 2.9, groundAtCam + 1.4);
      VH.camPos.x = damp(VH.camPos.x, wantX, 10, dt);
      VH.camPos.y = damp(VH.camPos.y, wantY, 10, dt);
      VH.camPos.z = damp(VH.camPos.z, wantZ, 10, dt);
      camera.position.copy(VH.camPos);
      camera.lookAt(v.pos.x + cc * 3.0, v.pos.y + 1.35, v.pos.z - ss * 3.0);
    }
    camera.fov = damp(camera.fov, 76 + clamp(Math.abs(v.speed) * 0.48, 0, 14), 7, dt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return true;
  };

  VH.clear = () => {
    VH.active = null;
    Z.Audio && Z.Audio.engineStop && Z.Audio.engineStop();
    for (let i = VH.list.length - 1; i >= 0; i--) removeVehicle(VH.list[i], i);
  };
})();
