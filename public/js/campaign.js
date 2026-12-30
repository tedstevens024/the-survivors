// ============================================================================
// PROJECT HELIOS — 5-ACT OUTBREAK STORY CAMPAIGN, RADIO BRIEFINGS,
// EXTRACTION RADIO TOWER, APEX WARDEN FINAL SIEGE & RESCUE GUNSHIP FINALE
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp, damp, lc } = Z;

  const ACTS = [
    {
      id: 0, code: 'ACT I', title: 'LOCATE HELIOS BIO-LAB',
      desc: 'Infiltrate the HELIOS Bio-Lab Bunker SW (-40, -40) and access the Intel Terminal [F].',
      target: { x: -40, z: -40, tag: 'HELIOS LAB', color: '#38f098' },
      radio: ['OVERLORD-6', 'DROP CONFIRMED — FIND PATIENT ZERO', 'Soldier, satellite sweeps trace the spore origin to HELIOS Bio-Lab 56m southwest. Breach the bunker and pull the terminal logs.'],
    },
    {
      id: 1, code: 'ACT II', title: 'RESTORE BUNKER POWER',
      desc: 'Activate the Bio-Lab Power Relay [F] (needs Wire/Battery) OR place a Generator/Solar Bank within 20m.',
      target: { x: -40, z: -40, tag: 'LAB POWER', color: '#ffd048' },
      radio: ['DR. VANCE (HELIOS)', 'AUXILIARY POWER REQUIRED', 'Sublevel telemetry is dark. Flip the Bio-Lab Auxiliary Relay or wire a Generator outside so we can triangulate the Bravo Convoy bio-sample.'],
    },
    {
      id: 2, code: 'ACT III', title: 'RECOVER BIO-SAMPLE VIAL',
      desc: 'Loot the Patient-Zero Bio-Sample from the Crashed Military Convoy (0, -80) or any HELIOS Keycard Vault.',
      target: { x: 0, z: -80, tag: 'CONVOY SAMPLE', color: '#58b8ff' },
      radio: ['OVERLORD-6', 'BRAVO CONVOY SIGNAL ACQUIRED', 'Power is online! We picked up Bravo Convoy\'s distress beacon 80m north of drop. Watch for armed raiders and recover the sealed Bio-Sample Vial.'],
    },
    {
      id: 3, code: 'ACT IV', title: 'SYNTHESIZE COUNTER-AGENT',
      desc: 'Synthesize the HELIOS Counter-Agent Serum at the Bio-Lab Synthesis Bench [F] or a Chemistry Station [B -> F8].',
      target: { x: -40, z: -40, tag: 'SYNTHESIS', color: '#4cffb0' },
      radio: ['DR. VANCE (HELIOS)', 'BIO-SAMPLE SECURED', 'Outstanding work! Bring that vial back to the Bio-Lab Synthesis Bench — or your own Chemistry Station — to stabilize the Counter-Agent Serum.'],
    },
    {
      id: 4, code: 'ACT V', title: 'RADIO TOWER SIEGE & APEX WARDEN',
      desc: 'Reach the HELIOS Radio Tower (0, -120), trigger the Broadcast Console [F], and destroy the APEX WARDEN!',
      target: { x: 0, z: -120, tag: 'RADIO TOWER', color: '#ff4838' },
      radio: ['OVERLORD-6', 'COUNTER-AGENT READY — CALL EXTRACTION', 'Head north to Extraction Radio Tower Alpha (0, -120) and transmit the cure telemetry. Expect heavy resistance — thermal scans show an Apex Bio-Mech nearby!'],
    },
    {
      id: 5, code: 'FINALE', title: 'BOARD RESCUE GUNSHIP',
      desc: 'Apex Warden neutralized! Hold [F] at the green extraction flare by the Rescue Gunship at Radio Tower Alpha.',
      target: { x: 0, z: -120, tag: 'GUNSHIP EXFIL', color: '#42ff88' },
      radio: ['VANGUARD-1 (GUNSHIP)', 'APEX DOWN — COMING IN HOT', 'Target eliminated! We are touching down on the Radio Tower helipad now. Get to the green flare and board for extraction!'],
    },
    {
      id: 6, code: 'COMPLETE', title: 'PROJECT HELIOS NEUTRALIZED',
      desc: 'Counter-Agent transmitted. Endless Survival active — expand your base and conquer Blood Moons.',
      target: null,
      radio: ['OVERLORD-6', 'MISSION ACCOMPLISHED', 'The Counter-Agent broadcast is spreading across the sector. You can extract anytime or remain in the field to fortify and survive.'],
    },
  ];

  const CM = (Z.Campaign = {
    ACTS,
    act: 0,
    active: false,
    completed: false,
    bunkerPowered: false,
    hasSample: false,
    hasSerum: false,
    siegeActive: false,
    siegeT: 0,
    siegeWaveT: 0,
    apexSpawned: false,
    apexKilled: false,
    apexRef: null,
    gunshipReady: false,
    gunshipY: 36,
    gunshipMesh: null,
    tower: null,
    bunkerFixtures: [],
    milestones: [],
    radioQueue: [],
    radioActive: null,
  });

  CM.current = () => ACTS[clamp(CM.act, 0, ACTS.length - 1)];

  CM.reset = (isSurvival = true) => {
    CM.act = 0;
    CM.active = !!isSurvival;
    CM.completed = false;
    CM.bunkerPowered = false;
    CM.hasSample = false;
    CM.hasSerum = false;
    CM.siegeActive = false;
    CM.siegeT = 0;
    CM.siegeWaveT = 0;
    CM.apexSpawned = false;
    CM.apexKilled = false;
    CM.apexRef = null;
    CM.gunshipReady = false;
    CM.gunshipY = 36;
    if (CM.gunshipMesh && Z.World && Z.World.scene) {
      Z.World.scene.remove(CM.gunshipMesh); Z.disposeObj(CM.gunshipMesh);
    }
    CM.gunshipMesh = null;
    CM.tower = null;
    CM.bunkerFixtures.length = 0;
    CM.milestones = [];
    CM.radioQueue.length = 0;
    CM.radioActive = null;
  };

  CM.startIntro = () => {
    if (!CM.active) return;
    const a = ACTS[CM.act];
    if (a && a.radio) CM.queueRadio(a.radio[0], a.radio[1], a.radio[2], 6.5);
  };

  CM.queueRadio = (callsign, title, body, dur = 6.2) => {
    CM.radioQueue.push({ callsign, title, body, dur });
    if (!CM.radioActive) nextRadio();
  };

  function nextRadio() {
    if (!CM.radioQueue.length) { CM.radioActive = null; return; }
    const msg = CM.radioQueue.shift();
    CM.radioActive = { ...msg, t: msg.dur };
    if (Z.Audio && Z.Audio.radioVoice) Z.Audio.radioVoice(Math.min(2.6, 1.0 + msg.body.length * 0.012));
    else if (Z.Audio && Z.Audio.radio) Z.Audio.radio();
    if (Z.UI && Z.UI.showRadio) Z.UI.showRadio(msg.callsign, msg.title, msg.body, msg.dur);
  }

  CM.advance = (nextAct, G, bonusCr = 350, bonusXp = 180) => {
    if (!CM.active || nextAct <= CM.act) return false;
    CM.act = clamp(nextAct, 0, ACTS.length - 1);
    const a = ACTS[CM.act];
    CM.milestones.push({ act: CM.act, title: a.title, day: (G && G.run && G.run.day) || 1 });
    if (G) {
      G.credits = (G.credits || 0) + bonusCr;
      G.addXP && G.addXP(bonusXp);
      G.banner && G.banner(`${a.code}: ${a.title}`, a.desc, 4.5);
      if (Z.Eco) Z.Eco.addRep('militia', 22, `Project HELIOS ${a.code}`, G);
    }
    if (a.radio) CM.queueRadio(a.radio[0], a.radio[1], a.radio[2], 6.8);
    if (CM.act === 5) spawnRescueGunship();
    if (CM.act === 6) CM.completed = true;
    return true;
  };

  // Hooks called by POIs, Base crafting, and Combat
  CM.onTerminalRead = (tm, G) => {
    if (!CM.active) return;
    if (CM.act === 0 && tm && tm.kind === 'bunker') {
      CM.advance(1, G, 380, 200);
    } else if (CM.act === 2 && tm && (tm.kind === 'convoy' || tm.kind === 'hospital' || tm.kind === 'police')) {
      CM.grantBioSample(G);
    }
  };

  CM.onVaultOpened = (vt, G) => {
    if (!CM.active) return;
    if (CM.act <= 2 && !CM.hasSample) {
      CM.grantBioSample(G);
    }
  };

  CM.grantBioSample = (G) => {
    if (CM.hasSample) return;
    CM.hasSample = true;
    if (G && G.pack && !G.pack.items.some(i => i.id === 'biosample')) {
      G.pack.place('biosample');
    }
    if (CM.act <= 2) CM.advance(3, G, 450, 220);
  };

  CM.onCraftItem = (itemId, G) => {
    if (!CM.active) return;
    if (itemId === 'counteragent') {
      CM.hasSerum = true;
      if (CM.act <= 3) CM.advance(4, G, 520, 260);
    }
  };

  CM.onApexKilled = (G) => {
    if (!CM.active) return;
    CM.apexKilled = true;
    CM.apexRef = null;
    CM.siegeActive = false;
    CM.gunshipReady = true;
    CM.advance(5, G, 1200, 600);
  };

  // Register Bunker Auxiliary Power Relay & Synthesis Bench inside (-1,-1) Bio-Lab
  CM.registerBunkerFixtures = (c, x, baseY, z, g, addBox) => {
    const pwrMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(3.6, 2.4, 0.3), toneMapped: false });
    const synMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.3, 3.4, 2.2), toneMapped: false });
    const M = Z.World.M;
    // Auxiliary Power Relay Panel (left wall)
    addBox(0.75, 1.45, 0.45, M.iron, -5.8, 0.96, 1.5, 'metal');
    const pLed = new Z.S.Mesh(Z.Geo.box(0.45, 0.24, 0.1), pwrMat);
    pLed.position.set(-5.8, 1.48, 1.75); g.add(pLed);
    // Lab Counter-Agent Synthesis Bench (right wall)
    addBox(1.6, 0.96, 0.85, M.steel, 5.2, 0.72, 1.5, 'metal');
    const sTube = new Z.S.Mesh(Z.Geo.cylinder(0.14, 0.14, 0.56, 10), synMat);
    sTube.position.set(5.2, 1.46, 1.5); g.add(sTube);
    CM.bunkerFixtures = CM.bunkerFixtures.filter(f => f.chunkKey !== c.key);
    CM.bunkerFixtures.push(
      { kind: 'bunker_power', chunkKey: c.key, pos: new Z.M.Vector3(x - 5.8, baseY + 1.2, z + 1.5), led: pLed },
      { kind: 'bunker_synth', chunkKey: c.key, pos: new Z.M.Vector3(x + 5.2, baseY + 1.2, z + 1.5), tube: sTube }
    );
  };

  // Build Signature Landmark: HELIOS Extraction Radio Tower Alpha at chunk (0, -3) -> (0, -120)
  CM.buildRadioTower = (c) => {
    const W = Z.World, M = W.M;
    const x = c.ox, z = c.oz;
    const baseY = W.heightAt(x, z);
    const g = new Z.S.Group();
    g.position.set(x, baseY, z);
    const addBox = (w, h, d, mat, lx, ly, lz, colMat = null) => {
      const m = new Z.S.Mesh(W.boxGeo(w, h, d, 0.5), mat);
      m.position.set(lx, ly, lz); m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      if (colMat) W.addCol({ t: 'b', x0: x + lx - w / 2, x1: x + lx + w / 2, z0: z + lz - d / 2, z1: z + lz + d / 2, y0: baseY + ly - h / 2, y1: baseY + ly + h / 2, mat: colMat }, c.cols);
      return m;
    };
    const redBeacon = new THREE.MeshBasicMaterial({ color: new Z.M.Color(5.0, 0.35, 0.2), toneMapped: false });
    const consoleGlow = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.35, 2.8, 3.6), toneMapped: false });
    const padPaint = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.88, 0.72, 0.24) });

    // Concrete compound slab + Helipad
    addBox(16, 0.34, 16, M.concrete, 0, 0.08, 0);
    W.addCol({ t: 'f', x0: x - 8, x1: x + 8, z0: z - 8, z1: z + 8, y: baseY + 0.25 }, c.cols);
    // Painted "H" helipad markings on the front apron (+Z)
    addBox(0.36, 0.04, 3.8, padPaint, -1.5, 0.27, 4.2);
    addBox(0.36, 0.04, 3.8, padPaint, 1.5, 0.27, 4.2);
    addBox(3.0, 0.04, 0.36, padPaint, 0, 0.27, 4.2);

    // 26m Towering Steel Lattice Radio Mast (-Z rear)
    for (const sx of [-1.4, 1.4]) for (const sz of [-1.4, 1.4]) {
      const leg = new Z.S.Mesh(Z.Geo.cylinder(0.08, 0.16, 26, 8), M.iron);
      leg.position.set(sx * 0.65, 13.2, -3.5 + sz * 0.65);
      leg.rotation.z = sx * 0.032; leg.rotation.x = -sz * 0.032;
      leg.castShadow = true; g.add(leg);
    }
    for (let h = 3; h <= 24; h += 3.5) {
      const span = 2.6 - h * 0.068;
      addBox(span, 0.12, 0.12, M.steel, 0, h, -3.5 - span * 0.45);
      addBox(span, 0.12, 0.12, M.steel, 0, h, -3.5 + span * 0.45);
      addBox(0.12, 0.12, span, M.steel, -span * 0.45, h, -3.5);
      addBox(0.12, 0.12, span, M.steel, span * 0.45, h, -3.5);
    }
    // Dish + glowing red aviation warning strobe at 26.5m!
    const dish = new Z.S.Mesh(Z.Geo.cylinder(1.3, 0.3, 0.55, 14), M.steel);
    dish.position.set(0, 21.5, -2.2); dish.rotation.x = Math.PI * 0.38; g.add(dish);
    const beacon = new Z.S.Mesh(Z.Geo.sphere(0.34, 10, 8), redBeacon);
    beacon.position.set(0, 26.5, -3.5); g.add(beacon);

    // Reinforced Broadcast Control Console beside the mast
    addBox(2.2, 1.15, 0.9, M.iron, -3.6, 0.82, -0.5, 'metal');
    const scr = new Z.S.Mesh(Z.Geo.box(1.4, 0.52, 0.12), consoleGlow);
    scr.position.set(-3.6, 1.62, -0.35); g.add(scr);

    // Defensive perimeter concrete barriers around compound corners
    for (const sx of [-6.8, 6.8]) {
      addBox(0.55, 1.15, 5.2, M.concrete, sx, 0.82, -3.2, 'stone');
      addBox(0.55, 1.15, 4.2, M.concrete, sx, 0.82, 4.8, 'stone');
    }
    c.emitters.push({ x, y: baseY + 6.5, z: z - 2.0, color: new Z.M.Color(0xff4228), i: 3.2, d: 28, flick: 0.35, always: true });
    c.emitters.push({ x, y: baseY + 26.5, z: z - 3.5, color: new Z.M.Color(0xff2018), i: 4.0, d: 34, flick: 0.8, always: true });

    W.mergeGroupByMat && W.mergeGroupByMat(g);
    g.userData.cullRadius = 28;
    W.scene.add(g);
    CM.tower = {
      chunkKey: c.key, x, y: baseY, z, group: g,
      consolePos: new Z.M.Vector3(x - 3.6, baseY + 1.25, z - 0.5),
      padPos: new Z.M.Vector3(x, baseY + 0.35, z + 4.2),
    };
    if (Z.POIs && Z.POIs.list) {
      Z.POIs.list.push({ id: `poi_${c.key}`, kind: 'tower', name: 'HELIOS Extraction Radio Tower', tag: 'RADIO TOWER', color: '#ff4838', x, y: baseY, z, group: g, chunkKey: c.key });
    }
    if (CM.act === 5 && !CM.gunshipMesh) spawnRescueGunship();
  };

  // polish 6: the tower as landmarks.js builds it (world generator 18), on a deck that stands clear of the river
  CM.setTower = (t) => { CM.tower = t; if (CM.act === 5 && !CM.gunshipMesh) spawnRescueGunship(); };

  function spawnRescueGunship() {
    const W = Z.World;
    if (!W || !W.scene || CM.gunshipMesh) return;
    const g = new Z.S.Group();
    const hullGrp = new Z.S.Group();
    g.add(hullGrp);
    const olive = new THREE.MeshStandardMaterial({ color: lc(0x2d362a), roughness: 0.48, metalness: 0.48 });
    const dark = new THREE.MeshStandardMaterial({ color: lc(0x181c20), roughness: 0.36, metalness: 0.85 });
    const glass = new THREE.MeshStandardMaterial({ color: lc(0x142c3a), roughness: 0.10, metalness: 0.55 });
    const greenGlow = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.3, 4.2, 1.1), toneMapped: false });
    const redGlow = new THREE.MeshBasicMaterial({ color: new Z.M.Color(4.5, 0.35, 0.2), toneMapped: false });
    const addH = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true;
      hullGrp.add(m); return m;
    };

    // Sculpted UH-60 / Mi-24 Hybrid Military Rescue Gunship Fuselage (extruded side profile with 3-seg bevels!)
    const fProf = Z.Geo.path();
    fProf.moveTo(-3.4, 0.65).lineTo(2.4, 0.55).quadraticCurveTo(4.3, 0.65, 4.75, 1.15)
      .quadraticCurveTo(4.1, 1.95, 2.3, 2.35).lineTo(-2.4, 2.35).lineTo(-3.6, 1.75).lineTo(-3.4, 0.65);
    const fGeo = Z.Geo.extrude(fProf, { depth: 2.05, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.16, bevelSegments: 3 });
    fGeo.rotateY(-Math.PI / 2); fGeo.translate(1.025, 0, 0);
    addH(fGeo, olive, 0, 0, 0);
    // Multi-pane curved armored cockpit canopy + chin FLIR gimbal ball + 6-barrel chin gatling gun!
    const cano = Z.Geo.sphere(1.22, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55); cano.scale(0.86, 0.68, 1.48);
    addH(cano, glass, 0, 1.32, 3.05, 0.18, 0, 0);
    addH(Z.Geo.sphere(0.30, 18, 14), dark, 0, 0.62, 4.25); // FLIR sensor turret
    for (let bi = 0; bi < 6; bi++) {
      const a = bi * Math.PI / 3;
      addH(Z.Geo.cylinder(0.018, 0.018, 1.15, 10), dark, Math.cos(a) * 0.055, 0.42 + Math.sin(a) * 0.055, 4.15, Math.PI / 2);
    }
    // Twin Sculpted Turbine Engine Nacelles (22-seg lathe) + Air Intakes + Jet Exhaust Nozzles!
    const engLathe = Z.Geo.lathe([[0.18, -1.6], [0.36, -1.2], [0.46, -0.3], [0.48, 0.8], [0.38, 1.4], [0.28, 1.65]], 22);
    engLathe.rotateX(Math.PI / 2);
    for (const sx of [-0.88, 0.88]) {
      addH(engLathe.clone(), olive, sx, 2.24, -0.15);
      addH(Z.Geo.torus(0.30, 0.045, 10, 20), dark, sx, 2.24, 1.48);
      addH(Z.Geo.cylinder(0.24, 0.30, 0.48, 18), dark, sx, 2.24, -1.75, Math.PI / 2);
      // Stub weapons wings + 19-tube cylindrical rocket pods + angled armored skids
      addH(Z.Geo.bevelBox(1.85, 0.18, 0.86, 0.04, 2), olive, sx * 1.85, 1.48, 0.45, 0, 0, sx * -0.12);
      addH(Z.Geo.cylinder(0.24, 0.24, 1.48, 20), dark, sx * 2.55, 1.24, 0.65, Math.PI / 2);
      addH(Z.Geo.cylinder(0.085, 0.085, 5.2, 16), dark, sx * 1.42, 0.14, 0.55, Math.PI / 2);
      addH(Z.Geo.cylinder(0.055, 0.055, 0.92, 12), dark, sx * 1.24, 0.50, 1.55, 0, 0, sx * -0.36);
      addH(Z.Geo.cylinder(0.055, 0.055, 0.92, 12), dark, sx * 1.24, 0.50, -0.85, 0, 0, sx * -0.36);
    }
    // Tapered Sculpted Tail Boom + Swept Vertical Fin + Horizontal Stabilizers
    addH(Z.Geo.cylinder(0.26, 0.58, 5.6, 20), olive, 0, 1.78, -5.6, Math.PI / 2);
    const finP = Z.Geo.path(); finP.moveTo(0, 0).lineTo(1.35, 0).lineTo(0.85, 2.1).lineTo(-0.35, 2.1).lineTo(0, 0);
    const finG = Z.Geo.extrude(finP, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
    finG.rotateY(-Math.PI / 2); finG.translate(0.11, 1.55, -7.2);
    addH(finG, olive, 0, 0, 0);
    addH(Z.Geo.bevelBox(2.9, 0.12, 0.62, 0.03, 2), olive, 0, 1.72, -6.9);
    // Rotor Mast + Swashplate Hub + Navigation Beacons
    addH(Z.Geo.cylinder(0.24, 0.34, 0.68, 20), dark, 0, 2.58, 0.25);
    addH(Z.Geo.sphere(0.22, 14, 10), greenGlow, 0, 0.48, 2.4);
    addH(Z.Geo.sphere(0.14, 12, 8), redGlow, 0, 3.72, -8.1);
    W.mergeGroupByMat && W.mergeGroupByMat(hullGrp);

    // Articulated 4-Blade Swept Main Rotor + 4-Blade Tail Rotor
    const rotor = new Z.S.Group(); rotor.position.set(0, 2.94, 0.25);
    rotor.add(new Z.S.Mesh(Z.Geo.cylinder(0.32, 0.36, 0.20, 20), dark));
    for (let i = 0; i < 4; i++) {
      const b = new Z.S.Mesh(Z.Geo.bevelBox(5.4, 0.05, 0.36, 0.015, 2), dark);
      b.position.x = 2.75; const p = new Z.S.Group(); p.rotation.y = i * Math.PI / 2; p.add(b); rotor.add(p);
    }
    g.add(rotor);
    const tailR = new Z.S.Group(); tailR.position.set(0.32, 2.92, -8.15);
    tailR.add(new Z.S.Mesh(Z.Geo.cylinder(0.14, 0.14, 0.18, 16), dark).rotateZ(Math.PI / 2));
    for (let i = 0; i < 4; i++) {
      const tb = new Z.S.Mesh(Z.Geo.bevelBox(0.04, 0.96, 0.18, 0.01, 1), dark);
      tb.position.y = 0.48; const tp = new Z.S.Group(); tp.rotation.x = i * Math.PI / 2; tp.add(tb); tailR.add(tp);
    }
    g.add(tailR);
    g.userData = { rotor, tailR, cullRadius: 11 };

    const tx = CM.tower ? CM.tower.padPos.x : 0;
    const tz = CM.tower ? CM.tower.padPos.z : -115.8;
    const ty = CM.tower && CM.tower.deck ? CM.tower.padPos.y - 0.07 : W.heightAt(tx, tz) + 0.25;
    CM.gunshipY = 34;
    g.position.set(tx, ty + CM.gunshipY, tz);
    W.scene.add(g);
    CM.gunshipMesh = g;
  }

  CM.startFinalSiege = (G) => {
    if (CM.siegeActive || CM.act !== 4) return false;
    CM.siegeActive = true;
    CM.siegeT = 75;
    CM.siegeWaveT = 1.0;
    CM.apexSpawned = false;
    Z.Audio && Z.Audio.alarm && Z.Audio.alarm();
    G.banner && G.banner('FINAL RADIO TOWER SIEGE', 'Defend the broadcast — APEX WARDEN inbound!', 5.0);
    CM.queueRadio('OVERLORD-6', 'BROADCAST LIVE — HOLD THE TOWER', 'Counter-Agent uplink transmitting! Every infected in the valley is converging on your tower. Stand fast!', 6.0);
    return true;
  };

  CM.nearestInteract = (P) => {
    if (!CM.active) return null;
    // Bunker fixtures (Act 1 Power Relay & Act 3 Synthesis Bench)
    for (const f of CM.bunkerFixtures) {
      if (Math.hypot(f.pos.x - P.pos.x, f.pos.z - P.pos.z) > 2.9 || Math.abs(f.pos.y - P.pos.y) > 2.4) continue;
      if (f.kind === 'bunker_power' && CM.act === 1 && !CM.bunkerPowered) {
        return { kind: 'campaign_power', obj: f, hold: 1.4, text: 'Hold F to restore HELIOS Bio-Lab Auxiliary Power' };
      }
      if (f.kind === 'bunker_synth' && CM.act === 3 && !CM.hasSerum) {
        return { kind: 'campaign_synth', obj: f, hold: 1.6, text: 'Hold F to synthesize HELIOS Counter-Agent Serum' };
      }
    }
    // Extraction Radio Tower Console (Act 4) & Rescue Gunship Extraction (Act 5)
    if (CM.tower) {
      const cp = CM.tower.consolePos;
      if (CM.act === 4 && !CM.siegeActive && Math.hypot(cp.x - P.pos.x, cp.z - P.pos.z) < 3.4) {
        return { kind: 'campaign_tower', obj: CM.tower, hold: 1.5, text: 'Hold F to transmit Counter-Agent & trigger Final Siege!' };
      }
      const pp = CM.tower.padPos;
      if (CM.act === 5 && CM.gunshipReady && CM.gunshipY < 1.2 && Math.hypot(pp.x - P.pos.x, pp.z - P.pos.z) < 5.5) {
        return { kind: 'campaign_extract', obj: CM.tower, hold: 1.6, text: 'Hold F to board Rescue Gunship & Complete Project HELIOS!' };
      }
    }
    return null;
  };

  CM.interact = (cand, G) => {
    if (!cand) return false;
    if (cand.kind === 'campaign_power') {
      const have = G.have ? G.have() : {};
      if ((have.wire || 0) >= 1) G.consume({ wire: 1 });
      else if ((have.batt || 0) >= 1) G.consume({ batt: 1 });
      CM.bunkerPowered = true;
      if (cand.obj && cand.obj.led) cand.obj.led.material = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.3, 4.0, 1.4), toneMapped: false });
      Z.Audio && Z.Audio.powerup && Z.Audio.powerup();
      CM.advance(2, G, 400, 200);
      return true;
    }
    if (cand.kind === 'campaign_synth') {
      const sample = G.pack && G.pack.items.find(i => i.id === 'biosample');
      if (sample) G.pack.remove(sample);
      if (G.pack) G.pack.place('counteragent');
      CM.hasSerum = true;
      Z.Audio && Z.Audio.buy && Z.Audio.buy();
      CM.advance(4, G, 520, 260);
      return true;
    }
    if (cand.kind === 'campaign_tower') {
      return CM.startFinalSiege(G);
    }
    if (cand.kind === 'campaign_extract') {
      CM.advance(6, G, 2500, 1000);
      if (Z.UI && Z.UI.showCampaignVictory) Z.UI.showCampaignVictory(G);
      return true;
    }
    return false;
  };

  CM.update = (dt, P, G, t) => {
    if (!CM.active) return;
    // Tick radio banner timer
    if (CM.radioActive) {
      CM.radioActive.t -= dt;
      if (CM.radioActive.t <= 0) nextRadio();
    }
    // Act 1 auto-complete if player places a Generator or Solar Battery Bank within 22m of Bio-Lab!
    if (CM.act === 1 && !CM.bunkerPowered && Z.Base && Z.Base.list) {
      const nearGen = Z.Base.list.some(s => (s.def.powerGen > 0) && Math.hypot(s.x - (-40), s.z - (-40)) < 24);
      if (nearGen) {
        CM.bunkerPowered = true;
        Z.Audio && Z.Audio.powerup && Z.Audio.powerup();
        CM.advance(2, G, 450, 220);
      }
    }
    // Act 4 Final Radio Tower Siege & Apex Warden boss fight!
    if (CM.siegeActive && CM.act === 4) {
      CM.siegeT = Math.max(0, CM.siegeT - dt);
      CM.siegeWaveT -= dt;
      const center = CM.tower ? CM.tower.padPos : P.pos;
      if (CM.siegeWaveT <= 0 && Z.Zombies && Z.Zombies.list.length < (Z.quality ? Z.quality.maxZ : 32)) {
        CM.siegeWaveT = 3.2;
        const ang = Math.random() * 6.28, rad = 22 + Math.random() * 14;
        const sx = center.x + Math.cos(ang) * rad, sz = center.z + Math.sin(ang) * rad;
        const pool = ['runner', 'walker', 'screamer', 'stalker', 'spitter', 'climber', 'bloater', 'demolisher', 'riot', 'juggernaut'];
        const tp = pool[(Math.random() * pool.length) | 0];
        if (G.spawnZombie) G.spawnZombie(tp, sx, sz, { rise: true });
      }
      // Spawn APEX WARDEN boss 10 seconds into the broadcast!
      if (!CM.apexSpawned && CM.siegeT <= 65) {
        CM.apexSpawned = true;
        const sx = center.x + 24, sz = center.z - 16;
        if (G.spawnZombie) {
          const apex = G.spawnZombie('apex', sx, sz, { hpMul: 1.0 });
          CM.apexRef = apex;
          if (G.run) G.run.boss = apex;
          Z.Audio && Z.Audio.scream && Z.Audio.scream(apex.pos);
          G.banner && G.banner('APEX WARDEN DETECTED', 'Armored Bio-Mech Juggernaut — destroy it to clear the LZ!', 5.0);
        }
      }
      if (CM.apexSpawned && CM.apexRef && !CM.apexRef.alive && !CM.apexKilled) {
        CM.onApexKilled(G);
      }
    }
    // Act 5 Rescue Gunship animated descent + green extraction flare smoke!
    if (CM.act >= 5 && CM.gunshipMesh) {
      const g = CM.gunshipMesh;
      if (g.userData.rotor) g.userData.rotor.rotation.y += dt * 28;
      if (g.userData.tailR) g.userData.tailR.rotation.x += dt * 36;
      const targetY = CM.act === 5 ? 0 : 42;
      CM.gunshipY = damp(CM.gunshipY, targetY, CM.act === 5 ? 1.15 : 0.45, dt);
      const tx = CM.tower ? CM.tower.padPos.x : 0;
      const tz = CM.tower ? CM.tower.padPos.z : -115.8;
      const baseH = CM.tower && CM.tower.deck ? CM.tower.padPos.y - 0.07 : Z.World.heightAt(tx, tz) + 0.28;
      g.position.set(tx, baseH + CM.gunshipY + Math.sin(t * 2.5) * (CM.gunshipY > 1 ? 0.35 : 0.02), tz);
      if (CM.act === 5 && Math.random() < dt * 8 && Z.FX && Z.FX.sparkle) {
        Z.FX.sparkle(new Z.M.Vector3(tx + 2.8, baseH + 0.4, tz + 2.4), new Z.M.Color(0.3, 4.0, 1.0), 3);
      }
    }
  };

  CM.unloadChunk = (c) => {
    CM.bunkerFixtures = CM.bunkerFixtures.filter(f => f.chunkKey !== c.key);
    if (CM.tower && CM.tower.chunkKey === c.key) {
      Z.World && Z.World.scene && Z.World.scene.remove(CM.tower.group); Z.disposeObj(CM.tower.group);
      CM.tower = null;
    }
  };

  CM.serialize = () => ({
    act: CM.act,
    active: CM.active,
    completed: CM.completed,
    bunkerPowered: CM.bunkerPowered,
    hasSample: CM.hasSample,
    hasSerum: CM.hasSerum,
    apexKilled: CM.apexKilled,
    gunshipReady: CM.gunshipReady,
    milestones: CM.milestones.slice(),
  });

  CM.restore = (d) => {
    if (!d) return;
    CM.act = d.act || 0;
    CM.active = d.active !== false;
    CM.completed = !!d.completed;
    CM.bunkerPowered = !!d.bunkerPowered;
    CM.hasSample = !!d.hasSample;
    CM.hasSerum = !!d.hasSerum;
    CM.apexKilled = !!d.apexKilled;
    CM.gunshipReady = !!d.gunshipReady;
    CM.milestones = Array.isArray(d.milestones) ? d.milestones.slice() : [];
    if (CM.act === 5) spawnRescueGunship();
  };
})();
