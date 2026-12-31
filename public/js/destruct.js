// ============================================================================
// BATTLEFIELD x THE FINALS x 7 DAYS TO DIE DESTRUCTION & HARVESTING ENGINE
// - Sub-panel localized wall breaching (blow tactical holes anywhere in buildings!)
// - Real-time load-bearing building structural graph: destroying ground-floor
//   supports triggers audible creaks, ceiling dust rain, and staggered cascading
//   upper-floor & roof collapse that crushes zombies caught inside!
// - Material-accurate fractured wall slabs + masonry rubble + billowing
//   Battlefield-style demolition dust plumes + physically falling felled trees.
// - 7 Days to Die resource harvesting on hits & destruction (Wood, Stone, Scrap,
//   Nails, Wire, Gun Parts, Fuel).
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp } = Z;
  const DS = (Z.Destruct = {
    list: [],
    shaking: [],
    falling: [],
    slabs: [],
    scars: [],
    collapseWave: [],
    lastHit: null,
  });

  const HP_BY_KIND = {
    tree: 150, log: 170,
    rock: 210,
    crate: 72,
    bale: 55,
    wreck: 230,
    wallWood: 165,
    wallInterior: 105,
    wallBrick: 280,
    wallConcrete: 360,
    roof: 220,
    fence: 100,
    barrier: 145,
    lamp: 75,
    furniture: 55,
    prop: 95,
  };

  const LABEL_BY_KIND = {
    tree: 'Timber Tree',
    rock: 'Boulder',
    crate: 'Supply Crate',
    bale: 'Hay Bale',
    wreck: 'Wrecked Vehicle',
    wallWood: 'Timber Wall',
    wallInterior: 'Interior Partition Wall',
    wallBrick: 'Brick Wall',
    wallConcrete: 'Concrete Wall',
    roof: 'Roof Structure',
    fence: 'Perimeter Fence',
    barrier: 'Road Barrier',
    lamp: 'Street Lamp',
    furniture: 'Furniture',
    prop: 'World Structure',
  };

  const LOOT_BY_KIND = {
    tree: ['planks', 'planks', 'planks'], log: ['planks', 'planks', 'nails'],
    rock: ['stone', 'stone', 'scrap'],
    crate: ['planks', 'nails', 'scrap', 'cloth'],
    bale: ['cloth', 'planks'],
    wreck: ['scrap', 'scrap', 'wire', 'parts', 'fuel'],
    wallWood: ['planks', 'nails', 'planks'],
    wallInterior: ['planks', 'nails', 'stone'],
    wallBrick: ['stone', 'stone', 'scrap'],
    wallConcrete: ['stone', 'scrap', 'wire'],
    roof: ['planks', 'scrap', 'nails'],
    fence: ['planks', 'scrap', 'nails'],
    barrier: ['stone', 'scrap', 'cloth'],
    lamp: ['scrap', 'wire'],
    furniture: ['planks', 'cloth', 'nails', 'scrap'],
    prop: ['planks', 'scrap'],
  };

  DS.register = (opts) => {
    const kind = opts.kind || 'prop';
    const maxHp = opts.hp || HP_BY_KIND[kind] || 120;
    const meshes = opts.meshes || (opts.mesh ? [opts.mesh] : []);
    // Capture the real PBR material of the primary mesh so fractured slabs match brick/wood/concrete!
    let visualMat = opts.visualMat || null;
    if (!visualMat && meshes[0]) {
      meshes[0].traverse(o => { if (!visualMat && o.isMesh && o.material && !Array.isArray(o.material)) visualMat = o.material; });
    }
    const d = {
      kind,
      name: opts.name || LABEL_BY_KIND[kind] || 'Structure',
      mat: opts.mat || (kind === 'rock' || kind === 'wallBrick' || kind === 'wallConcrete' ? 'stone' : kind === 'wreck' ? 'metal' : 'wood'),
      visualMat,
      hp: maxHp,
      maxHp,
      x: opts.x,
      at0: [opts.x, opts.y, opts.z],
      y: opts.y,
      z: opts.z,
      w: opts.w || 1.2,
      h: opts.h || 2.0,
      d: opts.d || 0.6,
      yaw: opts.yaw || 0,
      floor: opts.floor != null ? opts.floor : 0,
      building: opts.building || null,
      loadBearing: opts.loadBearing !== undefined ? !!opts.loadBearing : (kind === 'wallWood' || kind === 'wallBrick' || kind === 'wallConcrete'),
      emitter: opts.emitter || null,
      meshes,
      cols: opts.cols || (opts.col ? [opts.col] : []),
      chunk: opts.chunk || null,
      alive: true,
      collapsing: false,
      harvestStep: 0,
      crackStep: 0,
      hitShake: 0,
      basePositions: null,
    };
    for (const c of d.cols) {
      if (c) c.destruct = d;
    }
    DS.list.push(d);
    if (d.chunk) {
      d.chunk.destructs = d.chunk.destructs || [];
      d.chunk.destructs.push(d);
    }
    if (d.building) {
      d.building.destructWalls = d.building.destructWalls || [];
      d.building.destructWalls.push(d);
    }
    return d;
  };

  DS.unloadChunk = (c) => {
    if (!c) return; if (Z.Wounds) Z.Wounds.unloadChunk(c); if (Z.Frac) Z.Frac.unloadChunk(c); if (Z.Glass) Z.Glass.unloadChunk(c);
    const W = Z.World;
    if (c.destructs) {
      for (const d of c.destructs) d.alive = false;
      DS.list = DS.list.filter(d => d.chunk !== c && d.alive);
      c.destructs = null;
    }
    if (c.breachScars) {
      for (const sc of c.breachScars) {
        if (W && W.scene) W.scene.remove(sc);
        sc.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
        const idx = DS.scars.indexOf(sc);
        if (idx >= 0) DS.scars.splice(idx, 1);
      }
      c.breachScars = null;
    }
  };

  function registerScar(grp, chunk) {
    const W = Z.World;
    if (!W || !W.scene) return;
    W.scene.add(grp);
    DS.scars.push(grp);
    if (chunk) {
      chunk.breachScars = chunk.breachScars || [];
      chunk.breachScars.push(grp);
    }
    while (DS.scars.length > 72) {
      const old = DS.scars.shift();
      W.scene.remove(old);
      old.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    }
  }

  // Persistent Battlefield / THE FINALS jagged breach edges + bent exposed rebar / splintered studs + rubble lip!
  function spawnBreachFrame(d) {
    const W = Z.World, M = W && W.M;
    if (!W || !M || !d.kind.startsWith('wall')) return;
    const grp = new Z.S.Group();
    grp.position.set(d.x, d.y, d.z);
    grp.rotation.y = d.yaw || 0;
    const mat = d.visualMat || (d.kind === 'wallBrick' ? M.brick : d.kind === 'wallConcrete' ? M.concrete : M.wood);
    const isWood = d.kind === 'wallWood';
    const hw = Math.max(0.45, d.w * 0.5), h = Math.max(1.2, d.h), th = Math.max(0.22, d.d);

    // 1. Stepped jagged torn masonry / timber side jamb stubs (leaves center 100% open & walkable!)
    for (const side of [-1, 1]) {
      const nTeeth = 4 + ((Math.random() * 2) | 0);
      const segH = h / nTeeth;
      for (let i = 0; i < nTeeth; i++) {
        const stubW = 0.14 + Math.random() * 0.24;
        const stubH = segH * (0.82 + Math.random() * 0.28);
        const m = new Z.S.Mesh(W.boxGeo(stubW, stubH, th * (0.85 + Math.random() * 0.25), 0.55), mat);
        m.position.set(side * (hw - stubW * 0.45), (i + 0.5) * segH, (Math.random() - 0.5) * 0.04);
        m.rotation.set((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.14);
        m.castShadow = true; m.receiveShadow = true;
        grp.add(m);
      }
      // 2. Exposed bent rusted rebar rods (concrete/brick) or snapped jagged 2x4 wall studs (wood)!
      const nBars = 3 + ((Math.random() * 2) | 0);
      for (let k = 0; k < nBars; k++) {
        const len = 0.28 + Math.random() * 0.44;
        const bar = isWood
          ? new Z.S.Mesh(W.boxGeo(len, 0.065, 0.055, 1), M.wood)
          : new Z.S.Mesh(Z.Geo.cylinder(0.014, 0.016, len, 6), M.iron);
        if (!isWood) bar.rotation.z = Math.PI / 2;
        bar.position.set(side * (hw - len * 0.42), 0.28 + (k + 0.5) / nBars * (h - 0.55), (Math.random() - 0.5) * th * 0.55);
        bar.rotation.y = (Math.random() - 0.5) * 0.65;
        bar.rotation.x = (Math.random() - 0.5) * 0.45;
        bar.castShadow = true;
        grp.add(bar);
      }
    }
    // 3. Torn hanging ceiling lintel lip + protruding vertical top rebar
    const topStubs = Math.max(3, Math.round(d.w / 0.55));
    for (let i = 0; i < topStubs; i++) {
      const lx = -hw + (i + 0.5) * (d.w / topStubs);
      const lh = 0.12 + Math.random() * 0.26;
      const m = new Z.S.Mesh(W.boxGeo(d.w / topStubs * 0.92, lh, th * 0.88, 0.55), mat);
      m.position.set(lx, h - lh * 0.48, 0);
      m.rotation.z = (Math.random() - 0.5) * 0.16;
      m.castShadow = true; m.receiveShadow = true;
      grp.add(m);
    }
    // 4. Low ground rubble & shattered brick/splinter pile along the breach threshold
    const rubMat = isWood ? M.wood : (d.kind === 'wallBrick' ? M.brick : M.concrete);
    const nRub = 7 + ((Math.random() * 5) | 0);
    for (let i = 0; i < nRub; i++) {
      const rw = 0.14 + Math.random() * 0.28, rh = 0.07 + Math.random() * 0.14, rd = 0.12 + Math.random() * 0.24;
      const rm = new Z.S.Mesh(W.boxGeo(rw, rh, rd, 0.8), i % 3 === 0 ? M.concrete : rubMat);
      rm.position.set((Math.random() - 0.5) * d.w * 0.95, rh * 0.42, (Math.random() - 0.5) * 1.15);
      rm.rotation.set((Math.random() - 0.5) * 0.45, Math.random() * 6.28, (Math.random() - 0.5) * 0.45);
      rm.castShadow = true; rm.receiveShadow = true;
      grp.add(rm);
    }
    // Merge all ~35 breach jambs, rebar rods & rubble chunks into 2-3 batched meshes (massive FPS win!)
    if (W.mergeGroupByMat) W.mergeGroupByMat(grp);
    grp.userData.cullRadius = Math.max(d.w, d.h) * 0.9;
    registerScar(grp, d.chunk);
  }

  // Persistent jagged wood-grain stump left behind when a tree is felled!
  function spawnTreeStump(d) {
    const W = Z.World, M = W && W.M;
    if (!W || !M) return;
    const grp = new Z.S.Group();
    const gy = W.terrainAt ? W.terrainAt(d.x, d.z, d.y) : d.y;
    grp.position.set(d.x, gy - 0.04, d.z);
    const r0 = 0.24 + Math.random() * 0.08, sh = 0.48 + Math.random() * 0.22;
    const barkCyl = new Z.S.Mesh(Z.Geo.cylinder(r0 * 0.88, r0 * 1.18, sh, 14, 2), M.bark);
    barkCyl.position.y = sh * 0.5; barkCyl.castShadow = true; barkCyl.receiveShadow = true;
    grp.add(barkCyl);
    // Bright cut inner heartwood cap
    const cutCap = new Z.S.Mesh(Z.Geo.cylinder(r0 * 0.82, r0 * 0.85, 0.04, 14), M.wood);
    cutCap.position.y = sh + 0.01; cutCap.rotation.z = (Math.random() - 0.5) * 0.14;
    grp.add(cutCap);
    // 3 jagged splintered timber spikes sticking up from the felling break
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + Math.random() * 0.8;
      const spH = 0.18 + Math.random() * 0.26;
      const sp = new Z.S.Mesh(Z.Geo.cone(0.055, spH, 5), M.wood);
      sp.position.set(Math.cos(a) * r0 * 0.42, sh + spH * 0.42, Math.sin(a) * r0 * 0.42);
      sp.rotation.set((Math.random() - 0.5) * 0.25, a, (Math.random() - 0.5) * 0.25);
      sp.castShadow = true;
      grp.add(sp);
    }
    if (W.mergeGroupByMat) W.mergeGroupByMat(grp);
    grp.userData.cullRadius = 1.4;
    registerScar(grp, d.chunk);
  }

  // Visible 3D Structural Fracture Fissures stamped directly onto weakened walls (at 50% & 25% HP!)
  function spawnWallCracks(d, stage) {
    const W = Z.World, M = W && W.M, panel = d.meshes && d.meshes[0];
    if (!W || !M || !panel || !d.kind.startsWith('wall')) return;
    // Detect which local axis the panel spans along (X or Z) from its first child mesh bounds
    let alongX = true;
    const ch0 = panel.children && panel.children[0];
    if (ch0 && ch0.geometry && ch0.geometry.attributes && ch0.geometry.attributes.position) {
      ch0.geometry.computeBoundingBox && ch0.geometry.computeBoundingBox();
      const bb = ch0.geometry.boundingBox;
      if (bb && (bb.max.z - bb.min.z) > (bb.max.x - bb.min.x)) alongX = false;
    }
    const span = Math.min(2.6, Math.max(0.7, d.w * 0.72));
    const hgt = Math.min(2.4, Math.max(0.7, d.h * 0.72));
    const th = Math.max(0.24, d.d || 0.26) + 0.03;
    const crackMat = M.burnt || M.iron;
    const nCracks = stage >= 3 ? 5 : 3;
    for (let i = 0; i < nCracks; i++) {
      const len = 0.45 + Math.random() * (span * 0.55);
      const thick = 0.032 + Math.random() * 0.036;
      const geo = alongX ? Z.Geo.box(len, thick, th) : Z.Geo.box(th, thick, len);
      const m = new Z.S.Mesh(geo, crackMat);
      const offAlong = (Math.random() - 0.5) * span * 0.55;
      const offY = (Math.random() - 0.5) * hgt * 0.55;
      m.position.set(alongX ? offAlong : 0, offY, alongX ? 0 : offAlong);
      if (alongX) m.rotation.z = (Math.random() - 0.5) * 2.4;
      else m.rotation.x = (Math.random() - 0.5) * 2.4;
      panel.add(m);
    }
    // Stage 3 (critical <25% HP): add exposed interior stud / rebar peeking out through the fracture!
    if (stage >= 3) {
      const barMat = d.kind === 'wallWood' || d.kind === 'wallInterior' ? M.wood : M.iron;
      for (let k = 0; k < 2; k++) {
        const len = 0.35 + Math.random() * 0.45;
        const bar = new Z.S.Mesh(alongX ? Z.Geo.box(len, 0.045, th + 0.04) : Z.Geo.box(th + 0.04, 0.045, len), barMat);
        bar.position.set((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.5);
        if (alongX) bar.rotation.z = (Math.random() - 0.5) * 0.9;
        else bar.rotation.x = (Math.random() - 0.5) * 0.9;
        panel.add(bar);
      }
    }
  }

  // Progressive 3D spalling chunks knocked loose BEFORE a wall breaches (at 75%, 50%, 25% HP!)
  function spawnSpallBurst(d, pt, nrm, count = 4) {
    const W = Z.World, ST = Z.Structural;
    if (!W || !W.scene || !ST) return;
    const mat = d.visualMat || W.M.concrete;
    for (let i = 0; i < count; i++) {
      const cw = 0.08 + Math.random() * 0.14, ch = 0.06 + Math.random() * 0.12, cd = 0.07 + Math.random() * 0.12;
      const m = new Z.S.Mesh(Z.Geo.box(cw, ch, cd), mat);
      m.castShadow = true; m.receiveShadow = true;
      m.position.set(pt.x + (Math.random() - 0.5) * 0.45, pt.y + (Math.random() - 0.5) * 0.45, pt.z + (Math.random() - 0.5) * 0.45);
      m.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      W.scene.add(m);
      ST.debris.push({
        mesh: m,
        vel: new Z.M.Vector3(nrm.x * (2.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 3.2, 1.4 + Math.random() * 3.2, nrm.z * (2.5 + Math.random() * 3.5) + (Math.random() - 0.5) * 3.2),
        rot: new Z.M.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
        life: 4.5 + Math.random() * 2.0,
        halfH: ch * 0.5,
      });
    }
    while (ST.debris.length > 72) {
      const old = ST.debris.shift();
      W.scene.remove(old.mesh);
      old.mesh.geometry && old.mesh.geometry.dispose();
    }
  }

  function giveHarvest(d, game, count = 1, isFinal = false) {
    if (!game || !game.pack || !Z.Prog) return '';
    if (Z.Harvest && Z.Harvest.active()) { if (game.addXP) game.addXP(isFinal ? 20 : 6); return Z.Harvest.broke(d, count, isFinal); } // Survival has its own list of what comes out of things
    const pool = LOOT_BY_KIND[d.kind] || ['scrap'];
    const got = [];
    for (let i = 0; i < count; i++) {
      const id = pool[(Math.random() * pool.length) | 0];
      if (!Z.Prog.ITEMS[id]) continue;
      const placed = game.pack.place(id);
      if (placed) {
        placed.fir = true;
        got.push(Z.Prog.ITEMS[id].name);
      } else {
        game.addPoints && game.addPoints(20);
        got.push(game.isSurvival && game.isSurvival() ? '20 Cr' : '20 pts');
      }
    }
    if (got.length && game.addXP) game.addXP(isFinal ? 20 : 6);
    return got.length ? '+' + got.join(', ') : '';
  }

  // Battlefield / THE FINALS Fracture Engine: spawns large material-matched falling wall slabs
  // + jagged masonry chunks + rolling volumetric demolition dust plume!
  function spawnFractureBreach(d, hitDir, isCascade = false) {
    const W = Z.World, ST = Z.Structural;
    if (!W || !W.scene) return;
    const tierIdx = d.mat === 'metal' ? 3 : d.mat === 'concrete' ? 2 : d.mat === 'stone' ? 1 : 0;
    const mat = d.visualMat || (ST ? ST.getTierMat(tierIdx) : W.M.concrete);
    const isWall = d.kind.startsWith('wall') || d.kind === 'roof';

    // 1. Large jagged fractured structural slabs (real architectural chunks that tumble & shatter!)
    const slabCount = isWall ? (isCascade ? 4 : 5) : d.kind === 'rock' ? 4 : 3;
    for (let i = 0; i < slabCount; i++) {
      const sw = clamp((0.35 + Math.random() * 0.55) * Math.min(2.2, d.w), 0.28, 1.35);
      const sh = clamp((0.28 + Math.random() * 0.45) * Math.min(2.4, d.h), 0.22, 1.05);
      const sd = clamp(Math.max(0.18, d.d * (0.75 + Math.random() * 0.4)), 0.16, 0.55);
      const mesh = new Z.S.Mesh(W.boxGeo(sw, sh, sd, 0.55), mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      const sx = d.x + (Math.random() - 0.5) * Math.min(2.2, d.w * 0.72);
      const sy = d.y + 0.3 + Math.random() * Math.min(2.4, d.h * 0.75);
      const sz = d.z + (Math.random() - 0.5) * Math.min(2.2, Math.max(0.5, d.d) * 0.72);
      mesh.position.set(sx, sy, sz);
      mesh.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6.28, (Math.random() - 0.5) * 0.5);
      W.scene.add(mesh);
      const push = isCascade ? 1.8 : 5.4;
      const vx = (hitDir ? hitDir.x * (push + Math.random() * 3.5) : 0) + (Math.random() - 0.5) * 4.5;
      const vy = isCascade ? (-1.2 + Math.random() * 1.4) : (1.8 + Math.random() * 4.2);
      const vz = (hitDir ? hitDir.z * (push + Math.random() * 3.5) : 0) + (Math.random() - 0.5) * 4.5;
      DS.slabs.push({
        mesh,
        vel: new Z.M.Vector3(vx, vy, vz),
        rot: new Z.M.Vector3((Math.random() - 0.5) * 6.5, (Math.random() - 0.5) * 6.5, (Math.random() - 0.5) * 6.5),
        halfH: Math.min(sw, sh, sd) * 0.5,
        bounces: 0,
        life: 8.5 + Math.random() * 3.5,
        mat: d.mat,
      });
    }
    while (DS.slabs.length > 42) {
      const old = DS.slabs.shift();
      W.scene.remove(old.mesh);
      old.mesh.geometry && old.mesh.geometry.dispose();
    }

    // 2. Smaller masonry bricks, timber splinters & scrap debris chunks
    if (ST) {
      const smallN = isWall ? 8 : 5;
      for (let i = 0; i < smallN; i++) {
        const cw = 0.12 + Math.random() * 0.24, ch = 0.08 + Math.random() * 0.18, cd = 0.10 + Math.random() * 0.22;
        const m = new Z.S.Mesh(Z.Geo.box(cw, ch, cd), mat);
        m.castShadow = true; m.receiveShadow = true;
        m.position.set(d.x + (Math.random() - 0.5) * 1.4, d.y + 0.3 + Math.random() * Math.min(2.2, d.h), d.z + (Math.random() - 0.5) * 1.4);
        m.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
        W.scene.add(m);
        ST.debris.push({
          mesh: m,
          vel: new Z.M.Vector3((hitDir ? hitDir.x * 6 : 0) + (Math.random() - 0.5) * 6.5, 2.2 + Math.random() * 5.2, (hitDir ? hitDir.z * 6 : 0) + (Math.random() - 0.5) * 6.5),
          rot: new Z.M.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
          life: 6.5 + Math.random() * 2.5,
          halfH: ch * 0.5,
        });
      }
      while (ST.debris.length > 64) {
        const old = ST.debris.shift();
        W.scene.remove(old.mesh);
        old.mesh.geometry && old.mesh.geometry.dispose();
      }
    }

    // 3. Rolling Battlefield / THE FINALS volumetric demolition dust wall plume!
    const center = new Z.M.Vector3(d.x, d.y + Math.min(1.4, d.h * 0.5), d.z);
    if (Z.FX && Z.FX.demolitionPlume) {
      Z.FX.demolitionPlume(center, hitDir, d.mat, isWall ? 1.4 : 0.9);
    } else if (Z.FX && Z.FX.dirtBurst) {
      Z.FX.dirtBurst(center, isWall ? 1.8 : 1.1);
    }
  }

  // Crush zombies caught inside a collapsing building wall / roof section!
  function crushZombiesAt(pos, radius, dmg) {
    if (!Z.Zombies || !Z.Game) return;
    for (const zb of Z.Zombies.list.slice()) {
      if (!zb.alive) continue;
      if (Math.hypot(zb.pos.x - pos.x, zb.pos.z - pos.z) < radius && Math.abs(zb.pos.y - pos.y) < 3.5) {
        const imp = new Z.M.Vector3((zb.pos.x - pos.x) * 2, -4, (zb.pos.z - pos.z) * 2);
        Z.Game.damageZombie(zb, dmg, null, 'blast', imp, zb.pos);
      }
    }
  }

  // Check building structural integrity after a load-bearing wall panel is destroyed!
  function checkBuildingCollapse(d) {
    const b = d.building; if (Z.Load && Z.Frac && d.frac) { Z.Load.touch(b); return; } // the load on what is left says what comes down (load.js)
    if (!b || !b.destructWalls || !d.loadBearing) return;
    const f = d.floor || 0;
    const sameFloor = b.destructWalls.filter(w => w.floor === f && w.loadBearing);
    const aliveSame = sameFloor.filter(w => w.alive);
    const ratio = sameFloor.length ? aliveSame.length / sameFloor.length : 1;

    // 1. Direct localized overhead cantilever failure: any upper wall/floor directly above this gap
    // that no longer has any surviving load-bearing wall within 3.4m below it begins cascading collapse!
    const upper = b.destructWalls.filter(w => w.alive && !w.collapsing && w.floor > f && (w.loadBearing || w.kind === 'roof') && !(Z.Frac && Z.Frac.prepare(w))); // (walls and floors look after themselves: fracture.js)
    let triggeredAny = false;
    for (const u of upper) {
      const hasSupport = aliveSame.some(s => Math.hypot(s.x - u.x, s.z - u.z) < 3.4);
      if (!hasSupport || ratio < 0.42) {
        u.collapsing = true;
        triggeredAny = true;
        const delay = 0.35 + (u.floor - f - 1) * 0.38 + Math.random() * 0.48;
        DS.collapseWave.push({ d: u, t: delay, dustT: 0.08 });
      }
    }

    // 2. Total catastrophic building collapse (Battlefield Levolution!): if >58% of ground-floor
    // load-bearing walls are blown out, bring down the remaining upper floors, roof & interior rooms!
    if (f === 0 && ratio < 0.42 && !b._catastrophic) {
      b._catastrophic = true;
      triggeredAny = true;
      for (const w of b.destructWalls) {
        if (!w.alive || w.collapsing) continue;
        if (w.floor > 0 || w.kind === 'roof' || Math.random() < 0.65) {
          w.collapsing = true;
          DS.collapseWave.push({ d: w, t: 0.45 + w.floor * 0.36 + Math.random() * 0.65, dustT: 0.06 });
        }
      }
      if (Z.Game && Z.Game.banner) Z.Game.banner('BUILDING COLLAPSING', 'Structural failure — clear the rubble!', 2.6);
    }

    if (triggeredAny) {
      const pt = new Z.M.Vector3(d.x, d.y + 2.5, d.z);
      Z.Audio && Z.Audio.creak && Z.Audio.creak(pt);
      Z.Zombies && Z.Zombies.notifySound && Z.Zombies.notifySound(pt, 54, 1.25);
      if (Z.FX && Z.FX.demolitionPlume) Z.FX.demolitionPlume(pt, null, d.mat, 1.0);
      if (Z.FX && Z.FX.smokePlume) Z.FX.smokePlume(pt, 22, 1.35);
      if (Z.Game && Z.Game.P && Math.hypot(Z.Game.P.pos.x - d.x, Z.Game.P.pos.z - d.z) < 28) {
        Z.Game.shake(0.55);
      }
    }
  }

  // Destruction X1: a wall breaks where it is hit (fracture.js). What it stands comes from its cells; once less than a third
  // is left the rest comes down, and only then does the storey above miss it.
  function breakWall(d, dmg, at, dir, o) {
    const F = Z.Frac, fr = d.frac, game = Z.Game, pt = at || new Z.M.Vector3(d.x, d.y + Math.min(1.4, d.h * 0.5), d.z);
    if (Z.Batch) Z.Batch.wake(d.meshes);
    const eff = dmg * (o.harvest ? 1.5 : o.vehicle ? 2.4 : o.blast ? 2.0 : 0.72), before = fr.left; let gone = 0;
    if (!o.cascade) {
      const nrm = dir ? dir.clone().negate() : new Z.M.Vector3(0, 1, 0); if (!o.blast) { if (Z.FX && Z.FX.impact) Z.FX.impact(pt, nrm, d.mat, { dmg: eff }); if (Z.Audio && Z.Audio.impact) Z.Audio.impact(pt, d.mat); }
      // a shot works on the piece it meets; fists, tools, cars and blasts on all within their reach, for what the whole wall used to stand
      const wide = o.blast || o.vehicle || o.harvest || o.wide; gone = F.hit(d, pt, wide ? eff * fr.unit * (o.harvest ? 1.35 : 1) : eff, { dir, blast: o.blast, vehicle: o.vehicle, r: o.blast ? o.r || 3 : o.vehicle ? 1.15 : o.harvest ? 0.42 : o.wide ? 0.62 : 0.05 });
    }
    d.hp = o.cascade ? 0 : d.maxHp * fr.health(); const done = o.cascade || fr.left === 0 || fr.keep < (fr.flat ? 0.06 : Z.Load && d.building ? 0.12 : 0.34); let text = '';
    const lost = 1 - (fr.keep == null ? 1 : fr.keep), step = Math.floor(lost * 4); if (step > d.harvestStep && !done && (o.harvest || o.player)) { const n = step - d.harvestStep; d.harvestStep = step; text = giveHarvest(d, game, n, false); if (text && Z.Audio && Z.Audio.pickup) Z.Audio.pickup(); }
    if (done) {
      d.alive = false; d.hp = 0; F.fell(d, dir); for (const c of d.cols) if (c) Z.World.removeCol(c); 
      if (Z.Zombies && Z.Zombies.invalidateNav) Z.Zombies.invalidateNav(); if (Z.Physics && Z.Physics.wakeNear) Z.Physics.wakeNear(d.x, d.z, Math.max(d.w || 1, d.d || 1) * 0.75 + 0.3, d.y, (d.y || 0) + (d.h || 3) + 0.5);
      if (o.harvest || o.player || o.vehicle || o.blast) { const y = giveHarvest(d, game, 1, true); if (y) text = y; if (game && game.questProgress) game.questProgress('salvage', 1); }
      if (d.loadBearing) checkBuildingCollapse(d); if (Z.Audio && Z.Audio.collapse) Z.Audio.collapse(pt); if (Z.FX && Z.FX.demolitionPlume) Z.FX.demolitionPlume(new Z.M.Vector3(d.x, d.y + Math.min(1.4, d.h * 0.5), d.z), dir, d.mat, 1.2);
      if (game && game.P) { const l = Math.hypot(game.P.pos.x - d.x, game.P.pos.z - d.z); if (l < 22) game.shake((o.cascade ? 0.55 : 0.32) * (1 - l / 22)); } if (game && game.msg && (o.harvest || o.player) && !o.cascade) game.msg(`Breached ${d.name}${text ? ' (' + text + ')' : ''}`);
    }
    if (!o.cascade) DS.lastHit = { name: d.name, hp: Math.ceil(d.hp), maxHp: d.maxHp, mat: d.mat, t: 2.4, yieldText: text }; return true;
  }

  // gone since an earlier visit (wounds.js)
  DS.vanish = (d) => { if (!d.alive) return; if (d.wake) { const wake = d.wake; d.wake = null; wake(); } if (Z.Batch) Z.Batch.wake(d.meshes); d.alive = false; d.hp = 0; for (const c of d.cols) if (c) Z.World.removeCol(c); if (d.emitter) { d.emitter.i = 0; d.emitter.dead = true; } for (const m of d.meshes) if (m && m.parent) { m.parent.remove(m); Z.disposeObj && Z.disposeObj(m); } if (Z.Physics && Z.Physics.wakeNear) Z.Physics.wakeNear(d.x, d.z, Math.max(d.w || 1, d.d || 1) * 0.75 + 0.3, d.y, (d.y || 0) + (d.h || 3) + 0.5); };

  DS.damage = (d, dmg, hitPoint, hitDir, opts = {}) => {
    if (!d || !d.alive) return false;
    if (d.wake) { const wake = d.wake; d.wake = null; wake(); } // a baked prop becomes a live object on its first hit
    if (Z.Frac && (d.kind.startsWith('wall') || d.kind === 'roof') && Z.Frac.prepare(d)) return breakWall(d, dmg, hitPoint, hitDir, opts);
    const game = Z.Game, W = Z.World;
    const effDmg = dmg * (opts.harvest ? 1.5 : opts.vehicle ? 2.4 : opts.blast ? 2.0 : opts.cascade ? 99 : 0.72);
    d.hp = Math.max(0, d.hp - effDmg);
    if (d.hitShake <= 0) DS.shaking.push(d);
    d.hitShake = 0.16;

    if (Z.Batch) Z.Batch.wake(d.meshes);
    if (!d.basePositions) {
      d.basePositions = d.meshes.map(m => m ? m.position.clone() : null);
    }

    const pt = hitPoint || new Z.M.Vector3(d.x, d.y + Math.min(1.4, d.h * 0.5), d.z);
    const nrm = hitDir ? hitDir.clone().negate() : new Z.M.Vector3(0, 1, 0);
    if (!opts.cascade) {
      if (Z.FX && Z.FX.impact) Z.FX.impact(pt, nrm, d.mat, { dmg: effDmg });
      if (Z.Audio && Z.Audio.impact) Z.Audio.impact(pt, d.mat);
    }

    // Progressive visible structural cracking, scorch decals & flying 3D spalling chunks at 75%, 50%, 25% HP!
    const fracLost = 1 - d.hp / d.maxHp;
    const wantCrack = Math.floor(fracLost * 4);
    const wantHarvest = Math.floor(fracLost * 3);
    if (wantCrack > d.crackStep && d.hp > 0) {
      d.crackStep = wantCrack;
      if (d.kind.startsWith('wall')) {
        if (Z.FX && Z.FX.decal) Z.FX.decal(pt, nrm, 'scorch', 0.42 + wantCrack * 0.22);
        if (Z.FX && Z.FX.demolitionPlume) Z.FX.demolitionPlume(pt, nrm, d.mat, 0.42);
        if (Z.Audio && Z.Audio.creak) Z.Audio.creak(pt);
        if (wantCrack >= 2) spawnWallCracks(d, wantCrack);
      }
      spawnSpallBurst(d, pt, nrm, d.kind.startsWith('wall') ? 4 : 3);
    }

    // Progressive 7 Days to Die harvesting every 33% damage dealt
    let yieldText = '';
    if (wantHarvest > d.harvestStep && d.hp > 0 && (opts.harvest || opts.player)) {
      const nGive = wantHarvest - d.harvestStep;
      d.harvestStep = wantHarvest;
      yieldText = giveHarvest(d, game, nGive, false);
      if (yieldText && Z.Audio && Z.Audio.pickup) Z.Audio.pickup();
    }

    if (d.hp <= 0) {
      d.alive = false;
      for (const c of d.cols) if (c) W.removeCol(c);
      if (d.building && Z.Overgrow) Z.Overgrow.cut(d); // the leaves on a wall go with it
      // Immediately invalidate zombie flow field so infected surge dynamically through freshly blasted breaches!
      if (Z.Zombies && Z.Zombies.invalidateNav) Z.Zombies.invalidateNav();

      const bonusCount = (d.kind === 'tree' || d.kind === 'rock' || d.kind === 'wreck') ? 2 : 1;
      if (opts.harvest || opts.player || opts.vehicle || opts.blast) {
        const finalYield = giveHarvest(d, game, bonusCount, true);
        if (finalYield) yieldText = finalYield;
        if (game && game.questProgress) game.questProgress('salvage', 1);
      }

      if ((d.kind === 'tree' || d.kind === 'lamp') && d.meshes[0]) {
        const fallObj = d.meshes[0];
        const fallDir = hitDir ? Math.atan2(hitDir.x, hitDir.z) : Math.random() * 6.28;
        if (d.kind === 'tree') spawnTreeStump(d);
        if (d.kind === 'lamp') {
          if (d.emitter) { d.emitter.i = 0; d.emitter.dead = true; }
          Z.FX && Z.FX.sparkle && Z.FX.sparkle(new Z.M.Vector3(d.x, d.y + 3.2, d.z), new Z.M.Color(0.65, 0.88, 1.0), 14);
        }
        DS.falling.push({
          obj: fallObj, parent: fallObj.parent,
          axisX: Math.cos(fallDir), axisZ: -Math.sin(fallDir),
          ang: 0, vel: d.kind === 'lamp' ? 1.15 : 0.45, life: 2.8, crashed: false,
          wx: d.x, wy: d.y, wz: d.z,
        });
        if (Z.Audio && Z.Audio.collapse) Z.Audio.collapse(pt);
      } else {
        const apart = Z.Frac && d.kind !== 'wreck' && Z.Frac.burst(d, hitDir, opts.blast ? 4.5 : opts.vehicle ? 5 : 1.8);
        for (const m of d.meshes) if (m && m.parent) { m.parent.remove(m); Z.disposeObj && Z.disposeObj(m); }
        // round 11a: whatever stood on it (bottles on a table, cans on a shelf) falls
        if (Z.Physics && Z.Physics.wakeNear) Z.Physics.wakeNear(d.x, d.z, Math.max(d.w || 1, d.d || 1) * 0.75 + 0.3, d.y, (d.y || 0) + (d.h || 3) + 0.5);
        if (d.kind.startsWith('wall') && !opts.cascade) spawnBreachFrame(d);
        if (!apart) spawnFractureBreach(d, hitDir, !!opts.cascade); else if (Z.FX && Z.FX.demolitionPlume) Z.FX.demolitionPlume(new Z.M.Vector3(d.x, d.y + Math.min(0.8, d.h * 0.5), d.z), hitDir, d.mat, d.kind === 'rock' || d.kind === 'barrier' ? 0.7 : 0.4);
        if (d.kind.startsWith('wall') || d.kind === 'roof') {
          crushZombiesAt(pt, 3.6, opts.cascade ? 480 : 180);
          if (d.loadBearing) checkBuildingCollapse(d);
        }
        if (Z.Audio && Z.Audio.collapse) Z.Audio.collapse(pt);
        if (game && game.P) {
          const dist = Math.hypot(game.P.pos.x - d.x, game.P.pos.z - d.z);
          if (dist < 22) game.shake((opts.cascade ? 0.55 : d.kind === 'furniture' ? 0.14 : 0.32) * (1 - dist / 22));
        }
      }
      if (game && game.msg && (opts.harvest || opts.player) && !opts.cascade) {
        game.msg(`${d.kind === 'furniture' || d.kind === 'crate' ? 'Shattered' : 'Breached'} ${d.name}${yieldText ? ' (' + yieldText + ')' : ''}`);
      }
    }

    if (!opts.cascade) {
      DS.lastHit = {
        name: d.name,
        hp: Math.ceil(d.hp),
        maxHp: d.maxHp,
        mat: d.mat,
        t: 2.4,
        yieldText,
      };
    }
    return true;
  };

  // walls feel a blast nearest first, a few milliseconds of them a frame, so a big one doesn't stop the picture
  const WAVE = DS.wave = [], wave = () => { const t0 = performance.now(); let n = 0; while (WAVE.length && (n < 1 || performance.now() - t0 < 4)) { const [d, dmg, p, r] = WAVE.shift(); if (!d.alive) continue; n++; DS.damage(d, dmg, p, null, { blast: true, player: true, r }); } };

  // a bit of wall over or under a window: it can break from now on, and takes this blow as soon as it can
  DS.hitBit = (bit, dmg, at, dir, o) => { const p = at && at.clone(), v = dir && dir.clone(); Z.Frac.wakeBit(bit, (d) => DS.damage(d, dmg, p, v, o)); return true; };

  const _bd = new Z.M.Vector3();
  DS.explode = (pos, radius, dmg) => {
    const dir = new Z.M.Vector3();
    for (const d of DS.list.slice()) {
      if (!d.alive) continue;
      const dist = Math.hypot(d.x - pos.x, d.z - pos.z);
      if (Z.Frac && (d.kind.startsWith('wall') || d.kind === 'roof') && dist < radius * 1.32 + Math.max(d.w, d.kind === 'roof' ? d.d : 0) * 0.71 && pos.y > d.y - radius && pos.y < d.y + d.h + radius && Z.Frac.reach(d, pos) < radius * 1.1 && Z.Frac.prepare(d)) { WAVE.push([d, dmg * (d.kind === 'wallInterior' ? 2.35 : d.kind === 'roof' ? 1.2 : 1.75), pos.clone(), radius * 1.32, Z.Frac.reach(d, pos)]); continue; } // by how far each part of it is
      if (dist > radius * 1.32 || Math.abs((d.y + d.h * 0.5) - pos.y) > radius + 3.2) continue;
      const k = clamp(1 - dist / (radius * 1.32), 0.18, 1);
      const shockMul = (d.kind === 'furniture' || d.kind === 'crate' || d.kind === 'wallInterior' || d.kind === 'barrier' || d.kind === 'lamp') ? 2.35 : 1.75;
      dir.set(d.x - pos.x, 0.32, d.z - pos.z).normalize();
      DS.damage(d, dmg * k * shockMul, new Z.M.Vector3(d.x, d.y + Math.min(0.9, d.h * 0.5), d.z), dir, { blast: true, player: true });
    }
    if (Z.Frac && Z.World) { const seen = new Set(); const R2 = radius * 1.6; if (Z.Glass) Z.World.forColsInRect(pos.x - R2, pos.x + R2, pos.z - R2, pos.z + R2, (c) => { if (c.y0 < pos.y + R2 && c.y1 > pos.y - R2 && Z.Frac && Z.Frac.loose(c)) { const kx = Math.max(c.x0 - pos.x, 0, pos.x - c.x1) || 0, kz = Math.max(c.z0 - pos.z, 0, pos.z - c.z1) || 0, far = c.t === 'c' ? Math.hypot(c.x - pos.x, c.z - pos.z) : Math.hypot(kx, kz); if (far < radius) Z.Frac.knock(c, dmg * 1.8 * (1 - far / radius * 0.8), null, _bd.set((c.x != null ? c.x : (c.x0 + c.x1) / 2) - pos.x, 0, (c.z != null ? c.z : (c.z0 + c.z1) / 2) - pos.z).normalize(), { blast: true }); } if (c.mat === 'glass' && c.y0 < pos.y + R2 && c.y1 > pos.y - R2) Z.Glass.hit(c, pos, _bd.set((c.x0 + c.x1) / 2 - pos.x, 0, (c.z0 + c.z1) / 2 - pos.z).normalize(), { blast: true }); }); Z.World.forColsInRect(pos.x - radius, pos.x + radius, pos.z - radius, pos.z + radius, (c) => { if (c.bit && !seen.has(c.bit)) { seen.add(c.bit); const t = c.bit; if (Math.hypot(t.x - pos.x, Math.max(t.y - pos.y, 0, pos.y - t.y - t.h), t.z - pos.z) < radius * 1.1 + t.w * 0.4) DS.hitBit(t, dmg * 1.75, pos, null, { blast: true, player: true, r: radius * 1.32 }); } }); }
    if (Z.Debris) Z.Debris.blast(pos, radius * 1.7, dmg * 1.1); // what lies about flies too
    WAVE.sort((a, b) => a[4] - b[4]); wave();
  };

  DS.harvestSwing = (eye, fwd, dmg = 58, tool = null) => {
    const W = Z.World;
    const h = W.ray(eye, fwd, (tool && tool.reach ? tool.reach + 0.45 : 2.85));
    if (!h || !h.col) return false;
    const pt = eye.clone().addScaledVector(fwd, h.t);
    if (h.col.node && Z.Harvest) return Z.Harvest.strike(h.col.node, dmg * (tool ? tool.stoneMul || 1 : 1), pt, fwd); // an outcrop of ore or coal
    if (h.col.mat === 'glass' && Z.Glass && Z.Glass.hit(h.col, pt, fwd)) return true;
    if (h.col.debris && Z.Frac) { Z.Frac.shot(h.col.debris, dmg * 1.4, pt, fwd); Z.Audio && Z.Audio.impact && Z.Audio.impact(pt, h.col.mat); return true; }
    if (h.col.bit && Z.Frac) return DS.hitBit(h.col.bit, dmg * (!tool ? 1 : tool.stoneMul || 1), pt, fwd, { harvest: true, player: true });
    if (Z.Frac && Z.Frac.loose(h.col)) { const m = h.col.mat, tMul = !tool ? 1 : m === 'wood' ? (tool.woodMul || 1) : m === 'metal' ? (tool.metalMul || 1) : (tool.stoneMul || 1); return Z.Frac.knock(h.col, dmg * 1.5 * tMul, pt, fwd, { harvest: true }); }
    if (h.col.destruct && h.col.destruct.alive) {
      const m = h.col.destruct.mat;
      const tMul = !tool ? 1 : (m === 'wood' || m === 'hay') ? (tool.woodMul || 1) : (m === 'metal') ? (tool.metalMul || 1) : (tool.stoneMul || 1);
      return DS.damage(h.col.destruct, dmg * tMul, pt, fwd, { harvest: true, player: true });
    }
    return false;
  };

  DS.update = (dt) => {
    const W = Z.World; if (Z.Frac) { if (WAVE.length) wave(); Z.Frac.update(dt); Z.Frac.settle(dt); if (Z.Load) Z.Load.update(dt); if (Z.Glass) Z.Glass.update(dt); if (Z.Wounds) Z.Wounds.update(dt); }
    if (DS.lastHit) {
      DS.lastHit.t -= dt;
      if (DS.lastHit.t <= 0) DS.lastHit = null;
    }

    // Staggered cascading structural collapse wave (THE FINALS / Battlefield Levolution!)
    // Emits falling ceiling plaster dust & rubble warning chips BEFORE each slab crashes down!
    let falls = 0; for (let i = DS.collapseWave.length - 1; i >= 0; i--) {
      const q = DS.collapseWave[i];
      q.t -= dt;
      q.dustT = (q.dustT || 0) - dt;
      if (q.t > 0 && q.dustT <= 0 && q.d && q.d.alive) {
        q.dustT = 0.18 + Math.random() * 0.16;
        const dp = new Z.M.Vector3(q.d.x + (Math.random() - 0.5) * Math.min(2.4, q.d.w * 0.7), q.d.y + 0.1, q.d.z + (Math.random() - 0.5) * Math.min(2.4, q.d.d * 0.7));
        spawnSpallBurst(q.d, dp, new Z.M.Vector3(0, -1, 0), 2);
        if (Z.FX && Z.FX.demolitionPlume) Z.FX.demolitionPlume(dp, new Z.M.Vector3(0, -1, 0), q.d.mat, 0.36);
      }
      if (q.t <= 0 && falls < 1) {
        falls++; DS.collapseWave.splice(i, 1);
        if (q.d && q.d.alive) {
          DS.damage(q.d, 99999, null, new Z.M.Vector3((Math.random() - 0.5) * 0.4, -1, (Math.random() - 0.5) * 0.4), { cascade: true });
        }
      }
    }

    // O(1) hit tremor on ONLY actively shaking panels (zero per-frame scan over thousands of static city walls!)
    for (let i = DS.shaking.length - 1; i >= 0; i--) {
      const d = DS.shaking[i];
      if (!d.alive || d.hitShake <= 0) {
        if (d.alive && d.basePositions) for (let k = 0; k < d.meshes.length; k++) if (d.meshes[k] && d.basePositions[k]) d.meshes[k].position.copy(d.basePositions[k]);
        DS.shaking.splice(i, 1);
        continue;
      }
      d.hitShake = Math.max(0, d.hitShake - dt);
      if (d.basePositions) {
        const amp = d.hitShake * 0.24;
        for (let k = 0; k < d.meshes.length; k++) {
          const m = d.meshes[k], bp = d.basePositions[k];
          if (!m || !bp) continue;
          if (d.hitShake > 0) m.position.set(bp.x + (Math.random() - 0.5) * amp, bp.y, bp.z + (Math.random() - 0.5) * amp);
          else m.position.copy(bp);
        }
      }
      if (d.hitShake <= 0) DS.shaking.splice(i, 1);
    }

    // Large fractured rigid-body architectural slabs with bouncing impact plumes & thuds
    for (let i = DS.slabs.length - 1; i >= 0; i--) {
      const s = DS.slabs[i];
      s.life -= dt;
      s.vel.y -= 19.5 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rot.x * dt;
      s.mesh.rotation.y += s.rot.y * dt;
      s.mesh.rotation.z += s.rot.z * dt;
      const gy = W ? W.groundAt(s.mesh.position.x, s.mesh.position.z, s.mesh.position.y + 0.6) : 0;
      if (s.mesh.position.y < gy + s.halfH) {
        const hitSpd = -s.vel.y;
        s.mesh.position.y = gy + s.halfH;
        s.vel.y = Math.abs(s.vel.y) * 0.22;
        s.vel.x *= 0.55; s.vel.z *= 0.55;
        s.rot.multiplyScalar(0.5);
        if (hitSpd > 3.2 && s.bounces < 2) {
          s.bounces++;
          if (Z.FX && Z.FX.dirtBurst) Z.FX.dirtBurst(s.mesh.position, 0.65);
          if (Z.Audio && Z.Audio.thud) Z.Audio.thud(s.mesh.position, 0.95);
          crushZombiesAt(s.mesh.position, 1.5, 110);
          // Secondary slab shatter on hard high-speed impact (Battlefield / THE FINALS crumbling physics!)
          if (hitSpd > 5.2 && !s.shattered && Z.Structural) {
            s.shattered = true;
            s.mesh.scale.multiplyScalar(0.62);
            s.halfH *= 0.62;
            const mat = s.mesh.material;
            for (let k = 0; k < 4; k++) {
              const cw = 0.11 + Math.random() * 0.16, ch = 0.08 + Math.random() * 0.12, cd = 0.10 + Math.random() * 0.15;
              const fm = new Z.S.Mesh(Z.Geo.box(cw, ch, cd), mat);
              fm.castShadow = true; fm.receiveShadow = true;
              fm.position.copy(s.mesh.position).add(new Z.M.Vector3((Math.random() - 0.5) * 0.35, 0.15, (Math.random() - 0.5) * 0.35));
              W.scene.add(fm);
              Z.Structural.debris.push({
                mesh: fm,
                vel: new Z.M.Vector3((Math.random() - 0.5) * 5.2, 1.8 + Math.random() * 3.4, (Math.random() - 0.5) * 5.2),
                rot: new Z.M.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
                life: 5.5 + Math.random() * 2.5,
                halfH: ch * 0.5,
              });
            }
            if (Z.FX && Z.FX.demolitionPlume) Z.FX.demolitionPlume(s.mesh.position, null, s.mat, 0.55);
          }
        }
        if (s.vel.y < 0.4) { s.vel.set(0, 0, 0); s.rot.set(0, 0, 0); }
      }
      if (s.life <= 0) {
        W && W.scene && W.scene.remove(s.mesh);
        s.mesh.geometry && s.mesh.geometry.dispose();
        DS.slabs.splice(i, 1);
      }
    }

    // Physically tipping & crashing felled trees
    for (let i = DS.falling.length - 1; i >= 0; i--) {
      const f = DS.falling[i];
      f.life -= dt;
      if (!f.crashed) {
        f.vel += 2.9 * dt;
        f.ang += f.vel * dt;
        if (f.ang >= 1.48) {
          f.ang = 1.48; f.crashed = true;
          const pt = new Z.M.Vector3(f.wx, f.wy + 0.5, f.wz);
          Z.FX && Z.FX.dirtBurst && Z.FX.dirtBurst(pt, 1.5);
          Z.Audio && Z.Audio.thud && Z.Audio.thud(pt, 2.0);
          crushZombiesAt(pt, 3.0, 140);
          if (Z.Game && Z.Game.P && Math.hypot(Z.Game.P.pos.x - f.wx, Z.Game.P.pos.z - f.wz) < 18) Z.Game.shake(0.30);
        }
        f.obj.rotation.x = f.axisX * f.ang;
        f.obj.rotation.z = f.axisZ * f.ang;
      } else if (f.life < 0.8) {
        f.obj.position.y -= dt * 1.4;
      }
      if (f.life <= 0) {
        if (f.parent) f.parent.remove(f.obj);
        Z.disposeObj && Z.disposeObj(f.obj);
        DS.falling.splice(i, 1);
      }
    }
  };

  DS.clear = () => {
    const W = Z.World; if (Z.Frac) Z.Frac.clear(); if (Z.Glass) Z.Glass.clear();
    for (const f of DS.falling) { if (f.parent) f.parent.remove(f.obj); Z.disposeObj && Z.disposeObj(f.obj); }
    for (const s of DS.slabs) { W && W.scene && W.scene.remove(s.mesh); s.mesh.geometry && s.mesh.geometry.dispose(); }
    for (const sc of DS.scars) {
      W && W.scene && W.scene.remove(sc);
      sc.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    }
    DS.falling.length = 0;
    DS.slabs.length = 0;
    DS.scars.length = 0;
    DS.collapseWave.length = 0; WAVE.length = 0;
    DS.shaking.length = 0;
    DS.list.length = 0;
    DS.lastHit = null;
  };
})();
