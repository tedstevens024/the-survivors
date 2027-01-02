// ============================================================================
// SURVIVAL MODE HELICOPTER INSERTION CINEMATIC (OPERATION: BLACKROOT)
// 3D military tactical transport helicopter with spinning main & tail rotors,
// nav beacons, descent flare over the drop zone, first-person soldier drop-off
// with radio briefing, and live 3D fly-away across the sky!
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp, lerp, smooth } = Z;
  const H = (Z.Heli = {
    active: false,
    phase: 'idle', // 'descent' | 'hover' | 'depart' | 'idle'
    t: 0,
    mesh: null,
    mainRotor: null,
    tailRotor: null,
    dropPos: new Z.M.Vector3(),
    pos: new Z.M.Vector3(),
    yaw: 0,
    onTouchdown: null,
  });

  function buildChopper() {
    const W = Z.World, M = W.M;
    const g = new Z.S.Group();
    const hullMat = new THREE.MeshStandardMaterial({ map: Z.T.truck, normalMap: Z.T.truckN, color: new Z.M.Color(0.20, 0.23, 0.18), roughness: 0.56, metalness: 0.62 });
    const darkMat = M.iron;
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0d151d, roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.72 });
    const redMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(4.0, 0.3, 0.2), toneMapped: false });
    const grnMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.3, 4.0, 0.5), toneMapped: false });
    const lampMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(4.5, 4.3, 3.6), toneMapped: false });

    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = g) => {
      const m = new Z.S.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // Main fuselage & troop bay (+Z = forward nose, -Z = tail boom)
    add(W.boxGeo(2.35, 1.85, 5.4, 0.4), hullMat, 0, 1.45, 0);                 // cabin hull
    add(W.boxGeo(2.10, 1.20, 2.0, 0.4), hullMat, 0, 1.20, 3.45, 0.16, 0, 0);  // armored nose
    add(W.boxGeo(1.96, 0.85, 1.35, 0.4), glassMat, 0, 1.85, 3.05, 0.48, 0, 0);// cockpit canopy
    add(W.boxGeo(1.65, 0.65, 2.75, 0.4), hullMat, 0, 2.65, -0.35);            // twin-turbine cowling
    for (const sx of [-0.62, 0.62]) {
      const exh = Z.Geo.cylinder(0.22, 0.24, 1.1, 10); exh.rotateX(Math.PI / 2);
      add(exh, darkMat, sx, 2.65, -1.9);                                      // exhaust nozzles
      // Landing skids & struts
      const skid = Z.Geo.cylinder(0.065, 0.065, 5.2, 8); skid.rotateX(Math.PI / 2);
      add(skid, darkMat, sx * 2.15, 0.12, 0.25);
      for (const sz of [-1.25, 1.45]) add(W.boxGeo(0.09, 0.72, 0.09, 1), darkMat, sx * 1.9, 0.48, sz, 0, 0, sx * 0.28);
    }
    // Tail boom, horizontal stabilizer & vertical tail fin
    add(W.boxGeo(0.62, 0.68, 6.2, 0.4), hullMat, 0, 1.85, -5.6, -0.05, 0, 0);
    add(W.boxGeo(0.22, 1.85, 1.15, 0.4), hullMat, 0, 2.60, -8.55, -0.25, 0, 0);
    add(W.boxGeo(2.65, 0.12, 0.62, 0.4), hullMat, 0, 1.78, -6.95);

    // Searchlight & nav beacons
    add(Z.Geo.sphere(0.18, 10, 8), lampMat, 0, 0.48, 3.85);
    add(Z.Geo.sphere(0.10, 8, 6), redMat, -1.25, 1.75, 0.2);
    add(Z.Geo.sphere(0.10, 8, 6), grnMat, 1.25, 1.75, 0.2);
    add(Z.Geo.sphere(0.12, 8, 6), redMat, 0, 3.55, -8.7);

    // Main 4-blade rotor assembly
    const mast = Z.Geo.cylinder(0.14, 0.18, 0.75, 10);
    add(mast, darkMat, 0, 3.25, 0.1);
    const mainRotor = new Z.S.Group();
    mainRotor.position.set(0, 3.58, 0.1);
    g.add(mainRotor);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const b = new Z.S.Mesh(W.boxGeo(0.32, 0.04, 5.4, 0.5), darkMat);
      b.position.set(Math.sin(a) * 2.75, 0, Math.cos(a) * 2.75);
      b.rotation.y = a;
      mainRotor.add(b);
    }

    // Tail 2-blade rotor
    const tailRotor = new Z.S.Group();
    tailRotor.position.set(0.24, 3.05, -8.65);
    g.add(tailRotor);
    for (let i = 0; i < 2; i++) {
      const tb = new Z.S.Mesh(W.boxGeo(0.04, 1.65, 0.16, 0.5), darkMat);
      tb.rotation.x = i * Math.PI / 2;
      tailRotor.add(tb);
    }

    return { g, mainRotor, tailRotor };
  }

  H.startDrop = (dropX, dropZ, yaw, onTouchdown) => {
    H.clear();
    const W = Z.World;
    const built = buildChopper();
    H.mesh = built.g;
    H.mainRotor = built.mainRotor;
    H.tailRotor = built.tailRotor;
    const gy = W.groundAt(dropX, dropZ);
    H.dropPos.set(dropX, gy, dropZ);
    H.yaw = yaw || 0;
    H.active = true;
    H.phase = 'descent';
    H.t = 0;
    H.onTouchdown = onTouchdown || null;
    H.pos.set(dropX - Math.sin(H.yaw) * 32, gy + 24, dropZ - Math.cos(H.yaw) * 32);
    H.mesh.position.copy(H.pos);
    H.mesh.rotation.set(0.18, H.yaw, 0);
    W.scene.add(H.mesh);
    Z.Audio && Z.Audio.heliStart && Z.Audio.heliStart();
  };

  H.skipDrop = () => {
    if (!H.active || (H.phase !== 'descent' && H.phase !== 'hover')) return;
    H.phase = 'depart';
    H.t = 0;
    H.pos.set(H.dropPos.x, H.dropPos.y + 3.2, H.dropPos.z);
    if (H.onTouchdown) { const fn = H.onTouchdown; H.onTouchdown = null; fn(); }
  };

  H.inCabin = () => H.active && (H.phase === 'descent' || H.phase === 'hover');

  H.update = (dt, camera, P, game) => {
    if (!H.active || !H.mesh) return;
    H.t += dt;
    H.mainRotor.rotation.y += dt * 36;
    H.tailRotor.rotation.x += dt * 52;
    const sn = Math.sin(H.yaw), cs = Math.cos(H.yaw);

    if (H.phase === 'descent') {
      const k = smooth(0, 1, clamp(H.t / 3.8, 0, 1));
      H.pos.x = lerp(H.dropPos.x - sn * 32, H.dropPos.x, k);
      H.pos.z = lerp(H.dropPos.z - cs * 32, H.dropPos.z, k);
      H.pos.y = lerp(H.dropPos.y + 24, H.dropPos.y + 2.4, k);
      // Realistic approach flare pitch-up near landing
      const flare = Math.sin(k * Math.PI) * -0.22 + (1 - k) * 0.16;
      H.mesh.position.copy(H.pos);
      H.mesh.rotation.set(flare, H.yaw, Math.sin(H.t * 2.1) * 0.04);

      if (H.t > 2.0 && Math.random() < dt * 16 && Z.FX && Z.FX.dirtBurst) {
        Z.FX.dirtBurst(new Z.M.Vector3(H.dropPos.x + (Math.random() - 0.5) * 6, H.dropPos.y + 0.1, H.dropPos.z + (Math.random() - 0.5) * 6), 0.7);
      }
      Z.Audio && Z.Audio.heliUpdate && Z.Audio.heliUpdate(0.58, 1.05);

      // Keep soldier positioned in open troop bay overlooking the drop zone
      if (camera && P) {
        const vib = Math.sin(H.t * 54) * 0.014;
        camera.position.set(H.pos.x + cs * 1.18, H.pos.y + 1.38 + vib, H.pos.z - sn * 1.18);
        camera.lookAt(H.dropPos.x + cs * 10 + sn * 6, H.dropPos.y + 1.4, H.dropPos.z - sn * 10 + cs * 6);
        camera.updateMatrixWorld(true);
      }
      if (H.t >= 3.8) {
        H.phase = 'hover';
        H.t = 0;
        Z.Audio && Z.Audio.radio && Z.Audio.radio();
        if (game && game.msg) game.msg('Pilot: "This is as close as I get. Good luck down there."');
      }
    } else if (H.phase === 'hover') {
      const k = smooth(0, 1, clamp(H.t / 1.4, 0, 1));
      H.pos.set(H.dropPos.x, H.dropPos.y + 2.4 + Math.sin(H.t * 4) * 0.08, H.dropPos.z);
      H.mesh.position.copy(H.pos);
      H.mesh.rotation.set(-0.04, H.yaw, Math.sin(H.t * 3) * 0.03);
      if (Math.random() < dt * 20 && Z.FX && Z.FX.dirtBurst) {
        Z.FX.dirtBurst(new Z.M.Vector3(H.dropPos.x + (Math.random() - 0.5) * 5, H.dropPos.y + 0.1, H.dropPos.z + (Math.random() - 0.5) * 5), 0.55);
      }
      Z.Audio && Z.Audio.heliUpdate && Z.Audio.heliUpdate(0.62, 1.12);
      // Smoothly step/rappel from open troop bay down onto dropPos!
      if (camera && P) {
        const gx = lerp(H.pos.x + cs * 1.35, H.dropPos.x + cs * 2.2, k);
        const gz = lerp(H.pos.z - sn * 1.35, H.dropPos.z - sn * 2.2, k);
        const gy = lerp(H.pos.y + 1.35, H.dropPos.y + 1.65, k);
        camera.position.set(gx, gy, gz);
        camera.lookAt(H.dropPos.x + cs * 12, H.dropPos.y + 1.5, H.dropPos.z - sn * 12);
        camera.updateMatrixWorld(true);
        P.pos.set(gx, H.dropPos.y, gz);
      }
      if (H.t >= 1.4) {
        H.phase = 'depart';
        H.t = 0;
        if (P) {
          P.pos.set(H.dropPos.x + cs * 2.2, Z.World.groundAt(H.dropPos.x + cs * 2.2, H.dropPos.z - sn * 2.2), H.dropPos.z - sn * 2.2);
          P.yaw = Math.atan2(-cs, sn);
          P.pitch = 0;
        }
        if (Z.Audio && Z.Audio.step) Z.Audio.step('grass', true, P ? P.pos : H.dropPos);
        if (H.onTouchdown) { const fn = H.onTouchdown; H.onTouchdown = null; fn(); }
      }
    } else if (H.phase === 'depart') {
      // Helicopter climbs, banks nose-down, and flies off across the horizon!
      const k = clamp(H.t / 11.0, 0, 1);
      const speed = lerp(2.0, 44.0, k * k);
      H.pos.x += sn * speed * dt;
      H.pos.z += cs * speed * dt;
      H.pos.y += lerp(4.8, 12.0, k) * dt;
      H.mesh.position.copy(H.pos);
      H.mesh.rotation.set(lerp(0.0, 0.28, Math.min(1, H.t / 2.2)), H.yaw, lerp(0, -0.18, Math.min(1, H.t / 3.0)));
      const d = P ? H.pos.distanceTo(P.pos) : 50;
      Z.Audio && Z.Audio.heliUpdate && Z.Audio.heliUpdate(clamp(1 - d / 160, 0, 0.65), 1.2, H.pos); // (out there now, and heard from there)
      if (H.t >= 11.5) H.clear();
    }
  };

  H.clear = () => {
    if (H.mesh && Z.World && Z.World.scene) {
      Z.World.scene.remove(H.mesh);
      H.mesh.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    }
    H.mesh = null; H.mainRotor = null; H.tailRotor = null;
    H.active = false; H.phase = 'idle'; H.t = 0; H.onTouchdown = null;
    Z.Audio && Z.Audio.heliStop && Z.Audio.heliStop();
  };
})();
