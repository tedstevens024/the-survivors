// ============================================================================
// PILLAR 3: HAND-CRAFTED OUTBREAK STORY POIs & HUNTABLE WILDLIFE
// - 6 Signature POIs: Subterranean Bio-Lab Bunker, Police Armory, Hospital Wing,
//   Highway Gas Station, Firehouse, and Crashed Military Convoy (complete with
//   flickering lab/emergency lights, locked HELIOS Keycard Vaults & Intel Terminals)
// - Huntable HD 3D Wildlife: Whitetail Deer & Feral Wolves (drop Raw Meat & Cloth)
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp, damp, lc, angDiff } = Z;
  const POIs = (Z.POIs = {
    list: [],
    terminals: [],
    vaults: [],
    wildlife: [],
    loreFound: 0,
  });

  const LORE_FILES = [
    { title: 'Log 1: the first one', body: 'The power dropped for eleven seconds and the doors on level two did what doors do without power. It is a fungus, and it was in the air before anyone had a mask on.' },
    { title: 'Log 2: the red nights', body: 'Every seventh night the moon comes up red and they run. We do not know why. We have stopped asking and started nailing things shut.' },
    { title: 'Log 3: the living', body: 'Men with guns walked through the outer fence today and took the keycards off our dead. Whoever leads them can open the vault now. We cannot.' },
    { title: 'Log 4: the last trucks', body: 'The serum went out with the second convoy, towards the bridge on the highway. They called in once. If you are reading this, go and look.' },
  ];
  POIs.LORE_FILES = LORE_FILES;

  const POI_DEFS = {
    bunker: { name: 'HELIOS Bio-Lab Bunker', tag: 'BUNKER', color: '#ff4a3a', w: 14, d: 16, h: 4.0, lightCol: 0x30ff88 },
    police: { name: 'Precinct 4 Police Armory', tag: 'POLICE', color: '#58a8ff', w: 14, d: 12, h: 4.2, lightCol: 0x3a88ff },
    hospital: { name: 'Mercy Field Hospital', tag: 'HOSPITAL', color: '#ff7090', w: 16, d: 12, h: 4.4, lightCol: 0xd8f0ff },
    gas: { name: 'Route 9 Gas Station', tag: 'GAS', color: '#ffb648', w: 14, d: 10, h: 4.5, lightCol: 0xffc060 },
    firehouse: { name: 'Station 7 Firehouse', tag: 'FIREHOUSE', color: '#ff6432', w: 14, d: 12, h: 4.8, lightCol: 0xff7040 },
    convoy: { name: 'Crashed Military Convoy', tag: 'CONVOY', color: '#98d868', w: 14, d: 14, h: 3.0, lightCol: 0xff5a20 },
  };
  POIs.DEFS = POI_DEFS;

  const _v = new Z.M.Vector3();

  // Build one hand-crafted enterable Landmark POI inside chunk `c`
  POIs.populateChunk = (c) => {
    const W = Z.World, M = W.M;
    if (!c || c.site || (c.cx === 0 && c.cz === 0) || c.biome === 'town' || c.biome === 'city') return;
    if (W.gen >= 18 && Z.Landmarks) { Z.Landmarks.register(c, POIs, LORE_FILES); return; } // polish 6: built with the block (landmarks.js)
    // Project HELIOS Finale Landmark: Extraction Radio Tower Alpha guaranteed at (0, -3) -> (0, -120)!
    if (c.cx === 0 && c.cz === -3 && Z.Campaign && Z.Campaign.buildRadioTower) {
      Z.Campaign.buildRadioTower(c);
      return;
    }
    // Guarantee Subterranean Outbreak Bio-Lab Bunker at (-1, -1) ~56m from spawn!
    let kind = null;
    if (c.cx === -1 && c.cz === -1) kind = 'bunker';
    else if (c.cx === 0 && c.cz === -2) kind = 'convoy';
    else if (c.cx === -2 && c.cz === 0) kind = 'gas';
    else {
      const h = W.hash(c.cx, c.cz, 918273);
      // round 11h (world generator 12): never on top of a farm, a cabin or anything else already on this block
      if ((h % 13) === 0 && !(W.gen >= 12 && c.country) && !c.railKit) {
        const ks = ['police', 'hospital', 'gas', 'firehouse', 'convoy', 'bunker'];
        kind = ks[(h >>> 4) % ks.length];
      }
    }
    if (!kind) return;
    const def = POI_DEFS[kind];
    const x = c.ox, z = c.oz;
    if (W.riverInfo && W.riverInfo(x, z).dist < 16) return;
    const baseY = W.heightAt(x, z);
    const g = new Z.S.Group();
    g.position.set(x, baseY, z);
    const cols = [];
    const addBox = (w, h, d, mat, lx, ly, lz, colMat = null) => {
      const m = new Z.S.Mesh(W.boxGeo(w, h, d, 0.5), mat);
      m.position.set(lx, ly, lz); m.castShadow = true; m.receiveShadow = true;
      g.add(m);
      if (colMat) {
        const cl = W.addCol({ t: 'b', x0: x + lx - w / 2, x1: x + lx + w / 2, z0: z + lz - d / 2, z1: z + lz + d / 2, y0: baseY + ly - h / 2, y1: baseY + ly + h / 2, mat: colMat }, c.cols);
        cols.push(cl);
      }
      return m;
    };

    const termMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.35, 2.8, 1.4), toneMapped: false });
    const vaultMat = new THREE.MeshStandardMaterial({ color: lc(0x3a424c), roughness: 0.35, metalness: 0.85 });
    const warnMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(3.5, 0.35, 0.2), toneMapped: false });
    const bioMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.3, 3.2, 0.9), toneMapped: false });

    // Concrete foundation slab
    addBox(def.w + 1, 0.36, def.d + 1, M.concrete, 0, 0.06, 0);
    W.addCol({ t: 'f', x0: x - def.w * 0.5, x1: x + def.w * 0.5, z0: z - def.d * 0.5, z1: z + def.d * 0.5, y: baseY + 0.24 }, c.cols);

    if (kind === 'convoy') {
      // Crashed Military Convoy: sandbag bunkers, military cargo container, supply crates & smoking armored wreck!
      for (const [sx, sz, sw, sd] of [[-5, -4, 4.5, 0.7], [5, -4, 4.5, 0.7], [-5, 4, 4.5, 0.7], [5, 4, 4.5, 0.7]]) {
        addBox(sw, 1.15, sd, M.rock, sx, 0.72, sz, 'stone');
      }
      addBox(6.2, 2.6, 2.5, M.roof, -2.5, 1.54, 0, 'metal'); // military ISO cargo container
      if (Z.Vehicles) Z.Vehicles.spawn({ kind: 'humvee', state: 'broken', x: x + 3.6, z: z + 0.5, yaw: 0.45, chunkKey: c.key });
      c.fires.push(new Z.M.Vector3(x - 4.5, baseY + 1.0, z + 3.2));
      c.emitters.push({ x: x - 4.5, y: baseY + 1.8, z: z + 3.2, color: new Z.M.Color(def.lightCol), i: 2.8, d: 18, flick: 0.45 });
    } else if (kind === 'gas') {
      // Highway Gas Station: iconic overhead pump canopy, 3 fuel islands, mini-mart store with enterable doorway!
      addBox(12.5, 0.45, 7.0, M.roof, 0, 4.3, 2.0); // overhead canopy
      for (const px of [-4.5, 4.5]) for (const pz of [-0.5, 4.5]) addBox(0.36, 4.2, 0.36, M.steel, px, 2.2, pz, 'metal');
      for (const px of [-2.4, 0, 2.4]) addBox(0.72, 1.65, 0.65, M.barn, px, 1.05, 2.0, 'metal'); // fuel pumps
      // Convenience store room behind canopy
      addBox(12.0, 3.6, 0.3, M.brick, 0, 2.0, -4.8, 'stone');
      addBox(0.3, 3.6, 4.2, M.brick, -6.0, 2.0, -2.7, 'stone');
      addBox(0.3, 3.6, 4.2, M.brick, 6.0, 2.0, -2.7, 'stone');
      addBox(4.2, 3.6, 0.3, M.brick, -3.9, 2.0, -0.6, 'stone');
      addBox(4.2, 3.6, 0.3, M.brick, 3.9, 2.0, -0.6, 'stone');
      addBox(12.4, 0.3, 4.6, M.concrete, 0, 3.9, -2.7);
      c.emitters.push({ x, y: baseY + 3.8, z: z + 2.0, color: new Z.M.Color(def.lightCol), i: 2.6, d: 22, flick: 0.12 });
    } else {
      // Enterable Reinforced Facility (HELIOS Bio-Lab Bunker / Police Armory / Hospital / Firehouse)
      const hw = def.w * 0.5, hd = def.d * 0.5, wh = def.h;
      const wallM = kind === 'bunker' ? M.concrete : kind === 'hospital' ? M.plaster[0] : M.brick;
      // Back & side walls
      addBox(def.w, wh, 0.45, wallM, 0, wh * 0.5 + 0.24, -hd, 'stone');
      addBox(0.45, wh, def.d, wallM, -hw, wh * 0.5 + 0.24, 0, 'stone');
      addBox(0.45, wh, def.d, wallM, hw, wh * 0.5 + 0.24, 0, 'stone');
      // Front wall with wide 3.2m enterable double-doorway + blast header
      const segW = (def.w - 3.2) * 0.5;
      addBox(segW, wh, 0.45, wallM, -(1.6 + segW * 0.5), wh * 0.5 + 0.24, hd, 'stone');
      addBox(segW, wh, 0.45, wallM, (1.6 + segW * 0.5), wh * 0.5 + 0.24, hd, 'stone');
      addBox(3.4, wh - 2.6, 0.5, M.iron, 0, 2.6 + (wh - 2.6) * 0.5 + 0.24, hd, 'metal');
      // Heavy roof deck + glowing exterior warning beacon
      addBox(def.w + 0.6, 0.42, def.d + 0.6, M.concrete, 0, wh + 0.42, 0);
      addBox(0.32, 0.32, 0.32, warnMat, 0, wh + 0.8, hd + 0.2);
      // Interior Bio-Lab Containment Pods (glowing emerald cryo-tubes!) for the Outbreak Bunker
      if (kind === 'bunker') {
        for (const px of [-3.6, 0, 3.6]) {
          const pod = new Z.S.Mesh(Z.Geo.cylinder(0.55, 0.55, 2.3, 14), bioMat);
          pod.position.set(px, 1.55, -hd + 2.4); g.add(pod);
          addBox(1.3, 0.35, 1.3, M.iron, px, 0.4, -hd + 2.4, 'metal');
          addBox(1.3, 0.35, 1.3, M.iron, px, 2.8, -hd + 2.4);
        }
        // Bunker blast ramp descending slightly at entrance
        addBox(3.6, 0.24, 2.6, M.concrete, 0, 0.14, hd + 1.3);
        // Project HELIOS Campaign Fixtures inside Bunker (Power Relay + Synthesis Bench)
        if (Z.Campaign && Z.Campaign.registerBunkerFixtures) Z.Campaign.registerBunkerFixtures(c, x, baseY, z, g, addBox);
        // Spawn a parked quad or armoured truck right outside the Bio-Lab!
        if (Z.Vehicles) Z.Vehicles.spawn({ kind: 'atv', state: 'drivable', x: x + hw + 3.5, z: z + hd + 1.5, yaw: 1.2, chunkKey: c.key });
      }
      // Flickering interior fluorescent/emergency light
      c.emitters.push({ x, y: baseY + wh - 0.35, z, color: new Z.M.Color(def.lightCol), i: 2.8, d: 20, flick: 0.22 });
    }

    // 1. Interactive Outbreak Intel Terminal inside every POI
    const tx = kind === 'convoy' ? 1.2 : -def.w * 0.28;
    const tz = kind === 'convoy' ? -2.2 : -def.d * 0.24;
    addBox(0.95, 1.15, 0.65, M.iron, tx, 0.82, tz, 'metal');
    const scr = new Z.S.Mesh(Z.Geo.box(0.74, 0.48, 0.08), termMat);
    scr.position.set(tx, 1.52, tz); g.add(scr);
    const loreIdx = Math.abs((c.cx * 7 + c.cz * 13) | 0) % LORE_FILES.length;
    const term = {
      id: `term_${c.key}`, kind, name: def.name, chunkKey: c.key,
      pos: new Z.M.Vector3(x + tx, baseY + 1.3, z + tz),
      lore: LORE_FILES[loreIdx], read: false, screen: scr,
    };
    POIs.terminals.push(term);

    // 2. Locked HELIOS Keycard High-Tier Vault inside every POI!
    const vx = kind === 'convoy' ? -1.8 : def.w * 0.28;
    const vz = kind === 'convoy' ? 2.6 : -def.d * 0.24;
    addBox(1.5, 1.85, 0.95, vaultMat, vx, 1.15, vz, 'metal');
    const led = new Z.S.Mesh(Z.Geo.box(0.22, 0.14, 0.12), warnMat);
    led.position.set(vx, 1.65, vz + 0.48); g.add(led);
    const vault = {
      id: `vault_${c.key}`, kind, name: `${def.name} Vault`, chunkKey: c.key,
      pos: new Z.M.Vector3(x + vx, baseY + 1.15, z + vz),
      opened: false, led,
    };
    POIs.vaults.push(vault);

    // Bake static geometry cleanly for low draw calls
    W.mergeGroupByMat && W.mergeGroupByMat(g);
    g.userData.cullRadius = Math.max(def.w, def.d) * 0.95;
    W.scene.add(g);
    const poi = { id: `poi_${c.key}`, kind, name: def.name, tag: def.tag, color: def.color, x, y: baseY, z, group: g, chunkKey: c.key };
    POIs.list.push(poi);
  };

  POIs.unloadChunk = (c) => {
    const W = Z.World;
    for (let i = POIs.list.length - 1; i >= 0; i--) {
      if (POIs.list[i].chunkKey === c.key) { W.scene.remove(POIs.list[i].group); Z.disposeObj && Z.disposeObj(POIs.list[i].group); POIs.list.splice(i, 1); }
    }
    POIs.terminals = POIs.terminals.filter(t => t.chunkKey !== c.key);
    POIs.vaults = POIs.vaults.filter(v => v.chunkKey !== c.key);
  };

  POIs.nearestInteract = (P) => {
    for (const tm of POIs.terminals) {
      if (tm.read) continue;
      if (Math.hypot(tm.pos.x - P.pos.x, tm.pos.z - P.pos.z) < 2.8 && Math.abs(tm.pos.y - P.pos.y) < 2.2) {
        return { kind: 'terminal', term: tm, hold: 1.0, text: "Hold F to read the log" };
      }
    }
    for (const vt of POIs.vaults) {
      if (vt.opened) continue;
      if (Math.hypot(vt.pos.x - P.pos.x, vt.pos.z - P.pos.z) < 2.8 && Math.abs(vt.pos.y - P.pos.y) < 2.2) {
        return { kind: 'vault', vault: vt, hold: 1.3, text: `Hold F to unlock ${vt.name} (takes a HELIOS keycard)` };
      }
    }
    return null;
  };

  POIs.useTerminal = (tm, G) => {
    if (!tm || tm.read) return;
    tm.read = true;
    POIs.loreFound++;
    G.credits = (G.credits || 0) + 320;
    G.addXP && G.addXP(120);
    G.questProgress && G.questProgress('loot', 2);
    Z.Audio && Z.Audio.radio && Z.Audio.radio();
    G.banner(tm.lore.title, tm.lore.body, 5.0);
    G.msg(`You read the log (${POIs.loreFound} of ${LORE_FILES.length}). Somebody will pay for this: +320 Cr`);
    // Also drop a HELIOS Keycard in the first discovered bunker terminal if player doesn't have one!
    if (tm.kind === 'bunker' && G.pack && !G.pack.items.some(i => i.id === 'keycard')) {
      G.pack.place('keycard');
      G.msg('There was a HELIOS keycard in the desk.');
    }
    if (Z.Campaign && Z.Campaign.onTerminalRead) Z.Campaign.onTerminalRead(tm, G);
  };

  POIs.openVault = (vt, G) => {
    if (!vt || vt.opened) return false;
    const card = G.pack && G.pack.items.find(it => it.id === 'keycard');
    if (!card) {
      Z.Audio && Z.Audio.deny && Z.Audio.deny();
      G.msg('Locked. A HELIOS keycard opens it: look in the lab, in supply drops, and on raiders who lead.');
      return false;
    }
    G.pack.take(card);
    vt.opened = true;
    if (vt.led && vt.led.material) vt.led.material = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.3, 3.2, 0.8), toneMapped: false });
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    // High-tier Military Vault loot: rare gun + optics/attachments + Serum + Forged Iron!
    const rarePool = Z.Guns.DEFS.filter(d => d.rarity >= 2);
    const pickDef = rarePool[(Math.random() * rarePool.length) | 0] || Z.Guns.DEFS[0];
    if (G.scavengeGun) G.scavengeGun(pickDef, false);
    for (const id of ['serum', 'medkit', 'forgediron', 'gunpowder']) G.pack && G.pack.place(id);
    G.credits = (G.credits || 0) + 450;
    G.addXP && G.addXP(180);
    G.banner('The vault is open', `${pickDef.name}, serum and army gear (+450 Cr)`, 3.5);
    if (Z.Campaign && Z.Campaign.onVaultOpened) Z.Campaign.onVaultOpened(vt, G);
    return true;
  };

  // ============================================================================
  // SPLIT WILDLIFE ECOSYSTEM: HEALTHY VS. INFECTED + LIVE DYNAMIC INFECTION
  // - Healthy ('wildlife_healthy'): Whitetail Deer, Cottontail Rabbit, Wild Boar,
  //   Timber Wolf, Grizzly Bear (prey flees gunfire/zombies; predators hunt prey
  //   and can convert LIVE into Infected variants when mauled by zombies!)
  // - Infected ('wildlife_infected'): Infected Wolf, Infected Bear, Infected Raven
  //   (hyper-aggressive mutated predators attacking humans AND healthy wildlife!)
  // ============================================================================
  const WILD_DEFS = {
    deer:           { name: 'Whitetail Deer',    hp: 75,  spd: 7.4, dmg: 0,  infected: false, role: 'prey',     rad: 0.68, h: 1.00, meat: 2, pelt: 1 },
    rabbit:         { name: 'Cottontail Rabbit', hp: 30,  spd: 8.2, dmg: 0,  infected: false, role: 'prey',     rad: 0.36, h: 0.32, meat: 1, pelt: 1 },
    boar:           { name: 'Wild Boar',         hp: 115, spd: 6.4, dmg: 13, infected: false, role: 'defend',   rad: 0.56, h: 0.58, meat: 2, pelt: 1 },
    wolf:           { name: 'Timber Wolf',       hp: 105, spd: 6.4, dmg: 10, infected: false, role: 'predator', rad: 0.54, h: 0.64, meat: 1, pelt: 1, infectsTo: 'infected_wolf' },
    bear:           { name: 'Grizzly Bear',      hp: 260, spd: 5.5, dmg: 26, infected: false, role: 'predator', rad: 0.88, h: 1.15, meat: 3, pelt: 2, infectsTo: 'infected_bear' },
    infected_wolf:  { name: 'Infected Wolf',     hp: 125, spd: 7.1, dmg: 13, infected: true,  role: 'infected', rad: 0.56, h: 0.64, meat: 0, pelt: 0 },
    infected_bear:  { name: 'Infected Bear',     hp: 340, spd: 5.9, dmg: 32, infected: true,  role: 'infected', rad: 0.92, h: 1.20, meat: 0, pelt: 0 },
    infected_raven: { name: 'Infected Raven',    hp: 45,  spd: 8.8, dmg: 7, infected: true,  role: 'flyer',    rad: 0.48, h: 0.35, meat: 0, pelt: 0 },
  };
  // Overhaul V1: ten land animals, four birds and six in the water, every one of them healthy or infected. zone: where one
  // lives (country, town, any, bank, water); herd: how many keep together; ill: how it goes for you once it is infected.
  const more = (kind, name, hp, spd, dmg, role, rad, h, meat, pelt, o = {}, ill = {}) => {
    WILD_DEFS[kind] = Object.assign({ name, hp, spd, dmg, infected: false, role, rad, h, meat, pelt, infectsTo: 'infected_' + kind }, o); if (WILD_DEFS['infected_' + kind]) return;
    WILD_DEFS['infected_' + kind] = Object.assign({ name: 'Infected ' + (ill.name || name), hp: Math.round(hp * 1.2 + 12), spd: +(spd * 1.03).toFixed(2), dmg: Math.max(5, Math.round(dmg * 1.25)), infected: true, role: role === 'bird' ? 'flyer' : role === 'fish' ? 'fish' : 'infected', rad, h, meat: 0, pelt: 0, zone: o.zone, herd: o.herd, tier: o.tier }, ill);
  };
  more('deer', 'Whitetail Deer', 75, 7.4, 0, 'prey', 0.68, 1.00, 2, 1, { herd: 3 }, { name: 'Deer', dmg: 13 }); more('rabbit', 'Cottontail Rabbit', 30, 8.2, 0, 'prey', 0.36, 0.32, 1, 1, { herd: 2 }, { name: 'Rabbit', dmg: 5, spd: 7.4, herd: 4 }); more('boar', 'Wild Boar', 115, 6.4, 13, 'defend', 0.56, 0.58, 2, 1, { herd: 2 }, { name: 'Boar' });
  more('fox', 'Red Fox', 48, 7.4, 5, 'prey', 0.36, 0.38, 1, 1, {}, { dmg: 8 }); more('dog', 'Stray Dog', 78, 6.9, 8, 'defend', 0.48, 0.56, 1, 0, { herd: 2, zone: 'town' }, { name: 'Dog', dmg: 11, herd: 3 });
  more('moose', 'Bull Moose', 330, 6.4, 24, 'defend', 0.98, 1.75, 4, 2, { zone: 'country', tier: 2 }, { name: 'Moose' }); more('cow', 'Cow', 240, 5.0, 0, 'prey', 0.90, 1.30, 5, 2, { herd: 3, zone: 'country' }, { dmg: 18, spd: 4.7 }); more('goat', 'Goat', 70, 6.6, 8, 'defend', 0.45, 0.72, 2, 1, { herd: 3, zone: 'country' }, {});
  more('raven', 'Raven', 26, 8.0, 0, 'bird', 0.48, 0.35, 0, 0, { herd: 3 }); more('vulture', 'Turkey Vulture', 46, 7.4, 0, 'bird', 0.62, 0.55, 1, 0, { herd: 2 }, { name: 'Vulture', dmg: 11 }); more('owl', 'Great Horned Owl', 36, 7.0, 0, 'bird', 0.50, 0.45, 0, 0, { night: true }, { name: 'Owl', dmg: 9 }); more('goose', 'Wild Goose', 40, 7.6, 0, 'bird', 0.55, 0.60, 2, 0, { herd: 5, zone: 'water' }, { name: 'Goose', dmg: 8, herd: 3 });
  more('trout', 'Brook Trout', 18, 2.6, 0, 'fish', 0.30, 0.20, 1, 0, { herd: 5, zone: 'water' }, { name: 'Trout', dmg: 5, herd: 4 }); more('catfish', 'Channel Catfish', 55, 1.9, 0, 'fish', 0.42, 0.30, 2, 0, { zone: 'water' }, { name: 'Catfish', dmg: 11 }); more('pike', 'Northern Pike', 50, 3.6, 7, 'fish', 0.42, 0.28, 2, 0, { zone: 'water' }, { name: 'Pike', dmg: 13 });
  more('turtle', 'Snapping Turtle', 130, 1.2, 12, 'defend', 0.42, 0.35, 1, 0, { zone: 'bank' }, { dmg: 16, spd: 1.8 }); more('otter', 'River Otter', 45, 4.6, 0, 'prey', 0.36, 0.34, 1, 1, { herd: 2, zone: 'bank' }, { name: 'Otter', dmg: 7, herd: 3 }); more('alligator', 'Alligator', 250, 4.8, 26, 'predator', 0.85, 0.45, 3, 2, { zone: 'bank', tier: 2 }, {});
  POIs.WILD_DEFS = WILD_DEFS;

  function buildAnimalMesh(kind) {
    if (Z.Beasts && Z.Beasts.on && Z.T) return Z.Beasts.make(kind); // sculpted, furred, on real legs (animals.js)
    const W = Z.World;
    const g = new Z.S.Group();
    const bodyGrp = new Z.S.Group();
    g.add(bodyGrp);
    const isInf = kind.startsWith('infected_');
    const baseKind = isInf ? kind.replace('infected_', '') : kind;

    const coatHex = {
      deer: 0x7c5838, rabbit: 0x8a7968, boar: 0x3b312a,
      wolf: isInf ? 0x363d34 : 0x4a4d52,
      bear: isInf ? 0x32362a : 0x4b3422,
      raven: 0x16181c,
    }[baseKind] || 0x555555;
    const bellyHex = {
      deer: 0xd4c6a8, rabbit: 0xded6c8, boar: 0x5c4f44,
      wolf: isInf ? 0x583834 : 0x88847c,
      bear: isInf ? 0x5c342e : 0x6a4b34,
      raven: 0x262a2e,
    }[baseKind] || 0x888888;
    const coat = new THREE.MeshStandardMaterial({ color: lc(coatHex), roughness: isInf ? 0.68 : 0.88, metalness: 0.02 });
    const belly = new THREE.MeshStandardMaterial({ color: lc(bellyHex), roughness: 0.90 });
    const dark = new THREE.MeshStandardMaterial({ color: lc(0x201c1a), roughness: 0.72 });
    const boneM = new THREE.MeshStandardMaterial({ color: lc(0xc8baa0), roughness: 0.65 });
    const noseM = new THREE.MeshStandardMaterial({ color: lc(isInf ? 0x421412 : 0x141212), roughness: 0.28, metalness: 0.1 });
    const eyeM = isInf
      ? new THREE.MeshBasicMaterial({ color: new Z.M.Color(1.4, 0.35, 0.18), toneMapped: false })
      : baseKind === 'wolf' || baseKind === 'bear'
        ? new THREE.MeshBasicMaterial({ color: new Z.M.Color(1.6, 1.15, 0.30), toneMapped: false })
        : new THREE.MeshStandardMaterial({ color: lc(0x161210), roughness: 0.08, metalness: 0.25 });

    const addPart = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new Z.S.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
      m.castShadow = true; m.receiveShadow = true;
      bodyGrp.add(m);
      return m;
    };

    const legs = [];
    const wings = [];

    if (baseKind === 'raven') {
      // Airborne Infected Raven: aerodynamic lathe torso, hooked beak, tail fan & 2 articulated flapping wings!
      const torsoG = Z.Geo.lathe([[0.02, -0.26], [0.09, -0.14], [0.13, 0.04], [0.10, 0.18], [0.04, 0.26]], 18);
      torsoG.rotateX(Math.PI / 2);
      addPart(torsoG, coat, 0, 0, 0);
      addPart(Z.Geo.sphere(0.082, 16, 12), coat, 0, 0.06, 0.24);
      addPart(Z.Geo.cone(0.032, 0.14, 12), dark, 0, 0.04, 0.36, Math.PI / 2 + 0.15);
      for (const s of [-1, 1]) addPart(Z.Geo.sphere(0.016, 10, 8), eyeM, s * 0.056, 0.08, 0.27);
      addPart(Z.Geo.bevelBox(0.24, 0.018, 0.26, 0.005, 1), coat, 0, -0.02, -0.34, 0.12);
      W.mergeGroupByMat && W.mergeGroupByMat(bodyGrp);
      for (const s of [-1, 1]) {
        const wp = new Z.S.Group(); wp.position.set(s * 0.10, 0.04, 0.04);
        const w1 = new Z.S.Mesh(Z.Geo.bevelBox(0.56, 0.024, 0.24, 0.008, 2), coat); w1.position.set(s * 0.28, 0, -0.02);
        const w2 = new Z.S.Mesh(Z.Geo.bevelBox(0.38, 0.016, 0.16, 0.005, 1), belly); w2.position.set(s * 0.62, 0, -0.06); w2.rotation.y = s * -0.24;
        wp.add(w1, w2); g.add(wp); wings.push(wp);
      }
      g.userData.cullRadius = 1.2;
      return { g, legs, wings };
    }

    if (baseKind === 'deer') {
      const torsoG = Z.Geo.lathe([[0.04, -0.64], [0.18, -0.54], [0.25, -0.34], [0.22, -0.06], [0.25, 0.22], [0.27, 0.44], [0.20, 0.60], [0.05, 0.68]], 24);
      torsoG.rotateX(Math.PI / 2);
      addPart(torsoG, coat, 0, 1.05, 0, 0, 0, 0, 0.94, 1.08, 1.0);
      addPart(Z.Geo.sphere(0.22, 18, 12), belly, 0, 0.92, 0.04, 0, 0, 0, 0.85, 0.72, 2.35);
      for (const s of [-1, 1]) {
        addPart(Z.Geo.sphere(0.16, 16, 12), coat, s * 0.15, 1.04, 0.40, 0, 0, 0, 0.78, 1.24, 1.18);
        addPart(Z.Geo.sphere(0.18, 16, 12), coat, s * 0.16, 1.06, -0.40, 0, 0, 0, 0.82, 1.32, 1.24);
      }
      const neckG = Z.Geo.lathe([[0.16, 0], [0.145, 0.16], [0.12, 0.34], [0.102, 0.50], [0.095, 0.60]], 20);
      addPart(neckG, coat, 0, 1.12, 0.46, 0.46, 0, 0, 0.88, 1.0, 1.05);
      addPart(Z.Geo.cylinder(0.065, 0.095, 0.46, 16), belly, 0, 1.32, 0.61, 0.46, 0, 0);
      addPart(Z.Geo.sphere(0.125, 22, 16), coat, 0, 1.66, 0.72, 0, 0, 0, 0.88, 0.95, 1.15);
      const snoutG = Z.Geo.lathe([[0.095, 0], [0.075, 0.10], [0.056, 0.21], [0.042, 0.27], [0.012, 0.29]], 18);
      snoutG.rotateX(Math.PI / 2);
      addPart(snoutG, coat, 0, 1.61, 0.80, 0.18, 0, 0, 0.92, 0.85, 1.0);
      addPart(Z.Geo.sphere(0.036, 14, 10), noseM, 0, 1.57, 1.07, 0, 0, 0, 1.1, 0.85, 0.8);
      for (const s of [-1, 1]) {
        addPart(Z.Geo.sphere(0.052, 14, 10), coat, s * 0.13, 1.76, 0.65, -0.35, s * 0.4, s * -0.65, 0.42, 1.65, 0.75);
        addPart(Z.Geo.sphere(0.022, 12, 10), eyeM, s * 0.092, 1.68, 0.80);
        addPart(Z.Geo.cylinder(0.016, 0.024, 0.28, 12), boneM, s * 0.08, 1.84, 0.68, -0.32, 0, s * -0.45);
        addPart(Z.Geo.cylinder(0.011, 0.016, 0.34, 12), boneM, s * 0.20, 1.98, 0.73, 0.38, 0, s * -0.32);
        addPart(Z.Geo.cylinder(0.006, 0.011, 0.24, 10), boneM, s * 0.25, 2.09, 0.86, 0.82, 0, s * 0.12);
        addPart(Z.Geo.cylinder(0.005, 0.010, 0.16, 10), boneM, s * 0.13, 1.93, 0.78, 0.55, 0, s * -0.08);
        addPart(Z.Geo.cylinder(0.005, 0.010, 0.22, 10), boneM, s * 0.24, 2.08, 0.74, -0.10, 0, s * -0.18);
      }
      addPart(Z.Geo.sphere(0.068, 14, 10), belly, 0, 1.08, -0.64, -0.45, 0, 0, 0.72, 1.85, 0.58);
    } else if (baseKind === 'rabbit') {
      // Sculpted Cottontail Rabbit: plump oval body, tall upright ears, bright cotton puff tail!
      addPart(Z.Geo.sphere(0.155, 20, 14), coat, 0, 0.20, 0, 0, 0, 0, 0.88, 0.92, 1.38);
      addPart(Z.Geo.sphere(0.092, 18, 12), coat, 0, 0.31, 0.21, 0, 0, 0, 0.92, 0.94, 1.15);
      addPart(Z.Geo.sphere(0.022, 10, 8), noseM, 0, 0.30, 0.31);
      addPart(Z.Geo.sphere(0.056, 14, 10), belly, 0, 0.20, -0.22); // cotton tail
      for (const s of [-1, 1]) {
        addPart(Z.Geo.sphere(0.032, 12, 10), coat, s * 0.048, 0.48, 0.17, -0.22, 0, s * -0.15, 0.55, 3.2, 0.85);
        addPart(Z.Geo.sphere(0.014, 10, 8), eyeM, s * 0.065, 0.33, 0.25);
      }
    } else if (baseKind === 'boar') {
      // Sculpted Wild Boar: heavy barrel ribcage, bristled mane ridge, flat snout & curved ivory tusks!
      const torsoG = Z.Geo.lathe([[0.05, -0.48], [0.22, -0.36], [0.26, -0.10], [0.30, 0.20], [0.25, 0.42], [0.06, 0.52]], 22);
      torsoG.rotateX(Math.PI / 2);
      addPart(torsoG, coat, 0, 0.58, 0, 0, 0, 0, 0.92, 1.08, 1.0);
      addPart(Z.Geo.bevelBox(0.08, 0.14, 0.72, 0.025, 2), dark, 0, 0.88, 0.05); // bristled spine crest
      addPart(Z.Geo.sphere(0.16, 18, 14), coat, 0, 0.62, 0.52, 0, 0, 0, 0.95, 0.95, 1.15);
      addPart(Z.Geo.cylinder(0.075, 0.11, 0.22, 16), belly, 0, 0.56, 0.68, Math.PI / 2 + 0.1);
      addPart(Z.Geo.cylinder(0.068, 0.068, 0.04, 16), noseM, 0, 0.55, 0.79, Math.PI / 2);
      for (const s of [-1, 1]) {
        addPart(Z.Geo.cone(0.022, 0.16, 10), boneM, s * 0.095, 0.56, 0.68, -0.55, 0, s * -0.65); // curved ivory tusks
        addPart(Z.Geo.cone(0.044, 0.11, 10), coat, s * 0.11, 0.76, 0.46, 0.2, 0, s * -0.35);
        addPart(Z.Geo.sphere(0.018, 10, 8), eyeM, s * 0.11, 0.65, 0.60);
      }
    } else if (baseKind === 'bear') {
      // Towering Grizzly Bear / Scarred Infected Bear (~4,000+ tris!)
      const torsoG = Z.Geo.lathe([[0.08, -0.84], [0.34, -0.68], [0.42, -0.30], [0.46, 0.18], [0.48, 0.52], [0.32, 0.78], [0.08, 0.88]], 24);
      torsoG.rotateX(Math.PI / 2);
      addPart(torsoG, coat, 0, 1.08, 0, 0, 0, 0, 0.95, 1.06, 1.0);
      addPart(Z.Geo.sphere(0.36, 18, 14), coat, 0, 1.38, 0.42, 0, 0, 0, 0.95, 0.78, 1.15); // heavy shoulder hump
      for (const s of [-1, 1]) {
        addPart(Z.Geo.sphere(0.28, 16, 12), coat, s * 0.24, 1.06, 0.48, 0, 0, 0, 0.86, 1.24, 1.16);
        addPart(Z.Geo.sphere(0.28, 16, 12), coat, s * 0.24, 1.06, -0.50, 0, 0, 0, 0.86, 1.26, 1.18);
      }
      addPart(Z.Geo.sphere(0.24, 22, 16), coat, 0, 1.24, 0.88, 0, 0, 0, 1.05, 0.95, 1.12);
      const muzG = Z.Geo.lathe([[0.15, 0], [0.12, 0.12], [0.092, 0.26], [0.04, 0.32]], 18);
      muzG.rotateX(Math.PI / 2);
      addPart(muzG, belly, 0, 1.16, 1.02, 0.08, 0, 0);
      addPart(Z.Geo.sphere(0.056, 14, 10), noseM, 0, 1.16, 1.34);
      for (const s of [-1, 1]) {
        addPart(Z.Geo.sphere(0.068, 12, 10), coat, s * 0.17, 1.44, 0.82, 0, 0, 0, 0.9, 0.9, 0.45);
        addPart(Z.Geo.sphere(0.028, 12, 10), eyeM, s * 0.12, 1.28, 1.06);
      }
      if (isInf) {
        // Exposed necrotic bone ridges & bloodied flank scars on Infected Bear
        for (let r = 0; r < 3; r++) addPart(Z.Geo.torus(0.32, 0.022, 8, 16, Math.PI * 0.5), boneM, 0.14, 1.12, -0.15 + r * 0.22, 0, Math.PI / 2);
      }
    } else {
      // Timber Wolf / Infected Wolf
      const torsoG = Z.Geo.lathe([[0.04, -0.54], [0.15, -0.44], [0.19, -0.26], [0.16, -0.02], [0.22, 0.22], [0.24, 0.40], [0.16, 0.54], [0.05, 0.60]], 24);
      torsoG.rotateX(Math.PI / 2);
      addPart(torsoG, coat, 0, 0.66, 0, 0, 0, 0, 0.90, 1.06, 1.0);
      addPart(Z.Geo.sphere(0.18, 16, 12), belly, 0, 0.56, 0.05, 0, 0, 0, 0.82, 0.70, 2.25);
      const ruffG = Z.Geo.lathe([[0.21, 0], [0.23, 0.12], [0.19, 0.26], [0.13, 0.36]], 20);
      addPart(ruffG, coat, 0, 0.66, 0.36, 0.85, 0, 0, 0.96, 1.0, 1.08);
      for (const s of [-1, 1]) {
        addPart(Z.Geo.sphere(0.13, 14, 10), coat, s * 0.13, 0.66, 0.32, 0, 0, 0, 0.78, 1.18, 1.15);
        addPart(Z.Geo.sphere(0.14, 14, 10), coat, s * 0.13, 0.66, -0.34, 0, 0, 0, 0.82, 1.24, 1.18);
      }
      addPart(Z.Geo.sphere(0.135, 22, 16), coat, 0, 0.86, 0.62, 0, 0, 0, 1.02, 0.92, 1.12);
      const muzG = Z.Geo.lathe([[0.088, 0], [0.072, 0.09], [0.054, 0.20], [0.040, 0.25], [0.012, 0.27]], 18);
      muzG.rotateX(Math.PI / 2);
      addPart(muzG, belly, 0, 0.82, 0.72, 0.08, 0, 0, 0.92, 0.82, 1.0);
      addPart(Z.Geo.sphere(0.034, 14, 10), noseM, 0, 0.82, 0.98, 0, 0, 0, 1.15, 0.82, 0.85);
      for (const s of [-1, 1]) {
        addPart(Z.Geo.cone(0.044, 0.13, 14), coat, s * 0.085, 0.99, 0.58, 0.15, 0, s * -0.18);
        addPart(Z.Geo.sphere(0.020, 12, 10), eyeM, s * 0.074, 0.89, 0.74);
      }
      const tailG = Z.Geo.lathe([[0.042, 0], [0.078, 0.14], [0.092, 0.30], [0.068, 0.44], [0.015, 0.56]], 18);
      addPart(tailG, coat, 0, 0.62, -0.52, -2.05, 0, 0);
      if (isInf) {
        for (let r = 0; r < 2; r++) addPart(Z.Geo.torus(0.17, 0.014, 6, 14, Math.PI * 0.5), boneM, 0.06, 0.68, -0.08 + r * 0.18, 0, Math.PI / 2);
      }
    }

    W.mergeGroupByMat && W.mergeGroupByMat(bodyGrp);

    // 4 Articulated Sculpted 2-Segment Legs
    const legH = baseKind === 'deer' ? 0.88 : baseKind === 'bear' ? 0.82 : baseKind === 'rabbit' ? 0.18 : baseKind === 'boar' ? 0.42 : 0.52;
    const legR = baseKind === 'bear' ? 0.11 : baseKind === 'rabbit' ? 0.025 : baseKind === 'boar' ? 0.045 : 0.042;
    const lx0 = baseKind === 'bear' ? 0.28 : baseKind === 'rabbit' ? 0.08 : baseKind === 'boar' ? 0.16 : baseKind === 'deer' ? 0.17 : 0.14;
    const lz0 = baseKind === 'bear' ? 0.52 : baseKind === 'rabbit' ? 0.12 : baseKind === 'boar' ? 0.30 : baseKind === 'deer' ? 0.40 : 0.34;
    for (const [lx, lz] of [[-lx0, lz0], [lx0, lz0], [-lx0, -lz0], [lx0, -lz0]]) {
      const piv = new Z.S.Group(); piv.position.set(lx, legH, lz);
      const upG = Z.Geo.cylinder(legR * 0.95, legR * 1.45, legH * 0.52, 12, 2); upG.translate(0, -legH * 0.26, 0);
      const knG = Z.Geo.sphere(legR * 1.0, 10, 8); knG.translate(0, -legH * 0.50, 0);
      const loG = Z.Geo.cylinder(legR * 0.68, legR * 0.88, legH * 0.48, 12, 2); loG.translate(0, -legH * 0.74, 0);
      const ftG = baseKind === 'deer' || baseKind === 'boar'
        ? Z.Geo.cylinder(legR * 0.75, legR * 0.95, Math.min(0.08, legH * 0.16), 12)
        : Z.Geo.sphere(legR * 1.15, 12, 8);
      if (baseKind === 'deer' || baseKind === 'boar') ftG.translate(0, -legH + 0.032, 0.012);
      else { ftG.scale(1.0, 0.65, 1.35); ftG.translate(0, -legH + legR * 0.65, legR * 0.5); }
      const legBody = new Z.S.Mesh(W.merge([W.norm(upG), W.norm(knG), W.norm(loG)]), coat); legBody.castShadow = true;
      const hoof = new Z.S.Mesh(ftG, dark); hoof.castShadow = true;
      upG.dispose(); knG.dispose(); loG.dispose();
      piv.add(legBody, hoof); g.add(piv); legs.push(piv);
    }
    g.userData.cullRadius = baseKind === 'bear' ? 2.4 : baseKind === 'rabbit' ? 0.8 : 1.8;
    return { g, legs, wings };
  }

  // round 10b: an animal's bite or charge on something other than you; true if it landed
  function wildHit(a, tg) {
    const dir = _v.set(Math.sin(a.yaw), 0, Math.cos(a.yaw));
    if (tg.def) { if (!POIs.wildlife.includes(tg)) return false; POIs.damageTarget({ kind: 'wildlife', target: tg, point: tg.pos.clone() }, a.def.dmg * 2 * a.atk, dir, null, a.faction, a); return true; }
    if (Z.Zombies && Z.Zombies.list.includes(tg)) { const G = Z.Game; if (G && G.damageZombie) { G.damageZombie(tg, a.def.dmg * 1.45 * a.atk, dir, 'melee'); return true; } return false; }
    if (Z.NPCs && Z.NPCs.damageUnit && tg.faction) { Z.NPCs.damageUnit(tg, a.def.dmg * 1.2 * a.atk, dir, { G: null, srcFaction: a.faction }); return true; }
    return false;
  }

  // An attack has parts you can see and answer. It runs in and stops short, gathers itself (a wolf crouches, a bear rears
  // up, a boar scrapes the ground), then goes: a leap, a blow or a rush along a line it chose as it left, so a step aside
  // makes it miss. The teeth close when the head is furthest out. Then it breaks away and circles before it comes again.
  // A good hit while it gathers or leaps throws it off. It never stands inside you, and two never bite at the same moment.
  const MOVES = {
    wolf: { from: 2.75, wind: 0.42, go: 0.44, jaws: 0.33, reach: 1.15, act: 'leap', off: [1.1, 1.9], ring: 3.5, far: 3.3 },
    bear: { from: 1.75, wind: 0.62, go: 0.42, jaws: 0.18, reach: 1.45, act: 'maul', off: [1.0, 1.6], ring: 3.0, far: 1.4 },
    boar: { from: 4.2, wind: 0.5, go: 0.85, jaws: 0, reach: 0.8, act: 'rush', off: [1.3, 2.0], ring: 5.5, far: 7 },
  };
  Object.assign(MOVES, {
    fox: { from: 1.9, wind: 0.32, go: 0.34, jaws: 0.25, reach: 0.95, act: 'leap', off: [1.2, 2.2], ring: 3.4, far: 2.4 }, rabbit: { from: 1.5, wind: 0.26, go: 0.32, jaws: 0.24, reach: 0.8, act: 'leap', off: [1.0, 2.0], ring: 2.6, far: 1.8 }, otter: { from: 1.5, wind: 0.30, go: 0.32, jaws: 0.24, reach: 0.85, act: 'leap', off: [1.0, 1.8], ring: 2.6, far: 1.9 },
    moose: { from: 6.0, wind: 0.75, go: 1.05, jaws: 0, reach: 1.15, act: 'rush', off: [1.8, 2.8], ring: 7.5, far: 10 }, deer: { from: 4.4, wind: 0.5, go: 0.85, jaws: 0, reach: 0.9, act: 'rush', off: [1.3, 2.1], ring: 5.5, far: 7.5 }, goat: { from: 3.8, wind: 0.42, go: 0.7, jaws: 0, reach: 0.75, act: 'rush', off: [1.2, 2.0], ring: 4.6, far: 6 }, cow: { from: 3.6, wind: 0.7, go: 0.9, jaws: 0, reach: 1.0, act: 'rush', off: [1.6, 2.6], ring: 5, far: 5.5 },
    alligator: { from: 2.6, wind: 0.55, go: 0.42, jaws: 0.18, reach: 1.35, act: 'snap', off: [1.4, 2.2], ring: 3.4, far: 2.8 }, turtle: { from: 1.0, wind: 0.5, go: 0.26, jaws: 0.12, reach: 0.95, act: 'snap', off: [1.2, 2.0], ring: 1.6, far: 0.5 },
  });
  const move = (a) => MOVES[a.kind.replace('infected_', '')] || MOVES.wolf, GAP = 0.8; // seconds between bites on you
  const under = (a, tg) => a.wet && a.wet.swim && tg.pos.y < a.pos.y ? Math.min(1.4, a.wet.dep) : 0; // from the surface it reaches whoever is in the water below
  const inReach = (a, tg, d) => Math.hypot(tg.pos.x - a.pos.x, tg.pos.z - a.pos.z) < a.def.rad + d && Math.abs(tg.pos.y - a.pos.y) < (a.def.role === 'flyer' ? 3 : 1.1 + a.def.h * 0.5 + under(a, tg));
  const act = (a, k, d) => { if (a.rig) a.rig.act = { k, t: 0, d }; };
  function closeJaws(a, dt, P, G, inCar) {
    const j = a.jaws; if (!j) return; if (j.t0 == null) j.t0 = j.t; j.t -= dt; const tg = j.tg; if (j.bite != null && j.t <= j.t0 - j.bite) { j.bite = null; if (a.rig) Z.Beasts.bite(a); } if (j.t > 0) return;
    if (j.hold && (j.hold -= dt) > 0 && !(inReach(a, tg, 0.75))) return; // a rush hits whatever it reaches on the way
    a.jaws = null; if (Z.Audio && Z.Audio.jaws) Z.Audio.jaws(a.pos, a.def.rad);
    if (tg.dead || tg.alive === false || !inReach(a, tg, j.reach || 1.6)) return;
    if (tg === P) { if (inCar || !G || !G.hurtPlayer) return; G.hurtPlayer(Math.min(70, a.def.dmg * a.atk), a.pos, 'claw', { o: a, bite: 1.25, clean: !a.infected }); } else if (!wildHit(a, tg)) return;
    if (a.rig) a.rig.shake = 0.38; Z.AI.learn.credit(a, j.learn);
  }
  // something between it and what it is after: the bigger ones go at it with their weight and claws, and what it is made of
  // decides the rest (grit.js). A pack at the same spot is through sooner.
  const SMALL = new Set(['rabbit', 'fox', 'otter', 'turtle', 'beaver']), _be = new Z.M.Vector3(), _bd = new Z.M.Vector3();
  function breakIn(a, dt, held) {
    a.bashW = held ? (a.bashW || 0) + dt : Math.max(0, (a.bashW || 0) - dt * 1.5); a.bashT = (a.bashT || 0) - dt; if (a.bashW < 0.7 || a.bashT > 0 || a.state !== 'attack' || a.jaws || !a.def.dmg || SMALL.has(a.kind.replace('infected_', ''))) return;
    a.bashT = 1.1 + Math.random() * 0.3; _be.set(a.pos.x, a.pos.y + Math.max(0.5, a.def.h * 0.55), a.pos.z); const by = Z.Grit.beast(a.kind), yaw = a.tgt && a.tgt.pos ? Math.atan2(a.tgt.pos.x - a.pos.x, a.tgt.pos.z - a.pos.z) : a.hd; let hit = null; for (const y of [a.hd, yaw]) { _bd.set(Math.sin(y), 0, Math.cos(y)); hit = Z.World.ray(_be, _bd, a.def.rad + 1.1); if (hit && Z.Grit.breaks(hit.col, by)) break; hit = null; }
    if (!hit) return; let n = 0; for (const o of POIs.wildlife) if (o !== a && o.alive && o.state === 'attack' && Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z) < 2.2) n++;
    if (a.rig) act(a, a.def.rad > 0.6 ? 'maul' : 'leap', 0.5); a.broke = (a.broke || 0) + 1; Z.Grit.hit(hit, a.def.dmg * a.atk * 1.5 * Z.Grit.crowd(n), by, _be.clone().addScaledVector(_bd, hit.t || a.def.rad + 0.5), _bd.clone(), { wide: true });
  }
  // one frame of attacking `tg`; gives the speed it wants and turns it
  POIs.struckAt = -9;
  function attack(a, tg, dt, P, inCar, learn) {
    const M = move(a), dx = tg.pos.x - a.pos.x, dz = tg.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 0.01, to = Math.atan2(dx, dz), now = Z.AI.now; let s = a.at; if (!s || s.tg !== tg) s = a.at = { m: 'in', t: 0, tg };
    s.t += dt; a.state = 'attack'; const top = a.def.spd;
    if (s.m === 'wind') {
      a.yaw = to; if (s.t < M.wind) return 0; // chosen now: where it goes
      s.m = 'go'; s.t = 0; s.yaw = to; s.v = clamp(d - (a.def.rad + 0.42), 0.25, M.far) / M.go; if (M.act === 'rush') s.v = Math.max(s.v, top * 1.15); act(a, M.act, M.go); a.jaws = { tg, t: M.jaws, bite: M.act === 'leap' ? M.jaws - 0.2 : 0, reach: M.reach, learn, hold: M.act === 'rush' ? M.go : 0 }; if (tg === P) POIs.struckAt = now;
    }
    if (s.m === 'go') {
      if (s.t < M.go) { a.yaw = a.hd = s.yaw; a.v = s.v; return s.v; }
      s.m = 'off'; s.t = 0; s.for = M.off[0] + Math.random() * (M.off[1] - M.off[0]); s.side = Math.random() < 0.5 ? 1 : -1; a.atkCd = 0.3; Z.AI.director.release(a); // the next one's turn
    }
    if (s.m === 'off') {
      if (s.t > s.for) { s.m = 'in'; s.t = 0; } else { // round to one side at a distance, side on
        const r = M.ring + a.def.rad * 0.3, an = Math.atan2(-dx, -dz) + s.side * (d < r - 0.5 ? 0.55 : 0.75), sx = tg.pos.x + Math.sin(an) * r - a.pos.x, sz = tg.pos.z + Math.cos(an) * r - a.pos.z; a.yaw = Math.atan2(sx, sz); return top * (d < r - 0.6 ? 0.62 : 0.4);
      }
    }
    a.yaw = to; const wait = tg === P && (inCar || now - POIs.struckAt < GAP), level = Math.abs(tg.pos.y - a.pos.y) < 1.1 + a.def.h * 0.5 + under(a, tg);
    if (d < a.def.rad + M.from) {
      if (wait || !level || a.atkCd > 0) { s.m = 'off'; s.t = 0; s.for = 0.5; s.side = s.side || (a.aiId & 1 ? 1 : -1); return top * 0.4; }
      if (tg === P) POIs.struckAt = now - GAP + M.wind + 0.15; // (nobody else starts while this one gathers itself)
      s.m = 'wind'; s.t = 0; act(a, M.act === 'maul' ? 'rear' : M.act === 'rush' ? 'scrape' : 'crouch', M.wind); if (Z.Audio && Z.Audio.growl) Z.Audio.growl(a.pos, a.def.rad, a.infected); return 0;
    }
    return top;
  }
  // a hit that hurts throws it off its attack
  function thrown(a, dmg, region) {
    if (!a.rig || a.rig.m.bird || a.rig.m.fish) return; const big = dmg > a.maxHp * (region === 'head' ? 0.08 : 0.13); if (!big) return; const s = a.at;
    if (s && (s.m === 'wind' || s.m === 'go') && (!/bear|moose|cow|alligator/.test(a.kind) || dmg > a.maxHp * 0.2)) { a.jaws = null; s.m = 'off'; s.t = 0; s.for = 0.9 + Math.random() * 0.5; s.side = Math.random() < 0.5 ? 1 : -1; a.v = 0; }
    if (!a.rig.act || a.rig.act.k !== 'flinch' || a.rig.act.t > 0.2) { act(a, 'flinch', 0.42); a.rig.act.side = Math.random() < 0.5 ? 1 : -1; if (Z.Audio && Z.Audio.yelp) Z.Audio.yelp(a.pos, a.def.rad, a.infected); }
  }
  // the raven comes down at you, strikes as it passes, climbs away and wheels round
  function swoop(a, tg, dt, P, inCar) {
    const dx = tg.pos.x - a.pos.x, dz = tg.pos.z - a.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), s = a.at && a.at.tg === tg ? a.at : (a.at = { m: 'in', t: 0, tg }); s.t += dt; a.state = 'attack';
    if (s.m === 'off') { a.wAlt = 4.8; a.yaw = s.yaw; if (s.t > s.for) { s.m = 'in'; s.t = 0; } return a.def.spd; }
    a.yaw = to; a.wAlt = clamp(1.3 + (d - 2) * 0.42, 1.3, 5);
    if (d < 1.7 && a.atkCd <= 0) { s.m = 'off'; s.t = 0; s.for = 1.1 + Math.random() * 0.8; s.yaw = to + (Math.random() - 0.5) * 0.5; a.atkCd = 1; const can = !(tg === P && (inCar || Z.AI.now - POIs.struckAt < 0.5)); if (can) { if (tg === P) POIs.struckAt = Z.AI.now; if (a.rig) Z.Beasts.bite(a); a.jaws = { tg, t: 0.05, learn: 0.3, hold: 0 }; } }
    return a.def.spd;
  }

  POIs.attackStep = attack;
  POIs.spawnWildlife = (kind, x, z) => {
    const W = Z.World;
    const def = WILD_DEFS[kind] || WILD_DEFS.deer;
    const built = buildAnimalMesh(kind);
    const baseY = W.heightAt(x, z);
    const y = def.role === 'flyer' ? baseY + 5.2 : baseY;
    built.g.position.set(x, y, z);
    W.scene.add(built.g);
    const a = {
      kind, def, name: def.name,
      infected: !!def.infected,
      faction: def.infected ? 'wildlife_infected' : 'wildlife_healthy',
      mesh: built.g, legs: built.legs, wings: built.wings, rig: built.rig || null,
      pos: new Z.M.Vector3(x, y, z),
      yaw: Math.random() * 6.28, hp: def.hp, maxHp: def.hp,
      alive: true, state: def.infected ? 'prowl' : 'graze',
      turningT: 0, fleeX: 0, fleeZ: 0, heatPos: null, heatT: 0,
      phase: Math.random() * 6, timer: 2 + Math.random() * 4, atkCd: 0, alt: def.role === 'flyer' ? 5.2 : 0,
      homeX: x, homeZ: z, goal: null, // round 10b: where it lives, and what its brain chose
    };
    if (a.rig && a.rig.sz !== 1) { const k = a.rig.sz; a.hp = a.maxHp = Math.round(def.hp * k * k); a.sz = k; } // a big one takes more
    Z.Levels.give(a, 'beast', a.maxHp);
    Z.AI && Z.AI.id(a);
    POIs.wildlife.push(a);
    return a;
  };

  // Dynamic Live Infection Transition: converts a mauled healthy Wolf or Bear into an Infected variant!
  POIs.beginInfection = (a, G = null) => {
    if (!a || !a.alive || a.infected || a.turningT > 0 || !a.def || !a.def.infectsTo) return false;
    a.turningT = 4.5;
    a.state = 'turning';
    a.hp = Math.max(12, a.hp);
    const g = G || Z.Game;
    if (g && g.msg && g.P && Math.hypot(g.P.pos.x - a.pos.x, g.P.pos.z - a.pos.z) < 48) {
      g.msg(`A wounded ${a.name} is convulsing — turning into an Infected predator!`);
    }
    return true;
  };

  function completeInfection(a) {
    const W = Z.World;
    const nextKind = a.def && a.def.infectsTo;
    if (!nextKind || !WILD_DEFS[nextKind]) return;
    const def = WILD_DEFS[nextKind]; if (a.rig && Z.Beasts) Z.Beasts.like = { sz: a.rig.sz || 1, c: a.rig.coat || 0 }; // still the same animal
    if (W && W.scene) W.scene.remove(a.mesh);
    Z.disposeObj && Z.disposeObj(a.mesh);
    const built = buildAnimalMesh(nextKind);
    built.g.position.copy(a.pos); built.g.rotation.y = a.yaw;
    if (W && W.scene) W.scene.add(built.g);
    a.kind = nextKind; a.def = def; a.name = def.name;
    a.infected = true; a.faction = 'wildlife_infected';
    a.mesh = built.g; a.legs = built.legs; a.wings = built.wings; a.rig = built.rig || null;
    Z.Levels.give(a, 'beast', def.hp, a.level); // the level it had, in a new body
    a.turningT = 0; a.state = 'attack';
    a.goal = null; a.aiEp = null; a.tgt = null; a.pack = null; Z.AI && Z.AI.director.release(a); // a new animal, a new mind
    Z.FX && Z.FX.blood && Z.FX.blood(a.pos.clone().setY(a.pos.y + 0.6), _v.set(0, 1, 0), 2.0, true);
    Z.Audio && Z.Audio.zombieAlert && Z.Audio.zombieAlert(a.pos, 'hunt', 77);
  }

  // Global Heat Response: healthy prey scatters from gunfire; infected wildlife converges to hunt!
  POIs.notifyHeat = (pos, radius = 32, intensity = 1.0) => {
    if (!pos) return;
    for (const a of POIs.wildlife) {
      if (!a.alive || a.turningT > 0) continue;
      const d = Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z);
      if (d > radius) continue;
      if (!a.infected) {
        if (a.def.role === 'prey' || a.def.role === 'defend') {
          a.state = 'flee'; a.timer = 5.5; a.fleeX = pos.x; a.fleeZ = pos.z;
          Z.AI && Z.AI.know(a, 'scare', { x: pos.x, z: pos.z }, 5.5);
        }
      } else {
        a.heatPos = a.heatPos || new Z.M.Vector3();
        a.heatPos.set(pos.x, pos.y || 0, pos.z);
        a.heatT = 12;
      }
    }
  };

  POIs.rayHit = (origin, dir, maxD) => {
    let best = null, bd = maxD;
    for (const a of POIs.wildlife) {
      if (!a.alive) continue;
      if (a.rig) { const h = Z.Beasts.hit(a, origin, dir, bd); if (h) { bd = h.t; best = { kind: 'wildlife', target: a, t: h.t, region: h.region, point: origin.clone().addScaledVector(dir, h.t) }; } continue; }
      const cx = a.pos.x - origin.x, cy = a.pos.y + (a.def ? a.def.h : 0.7) - origin.y, cz = a.pos.z - origin.z;
      const t = cx * dir.x + cy * dir.y + cz * dir.z;
      if (t < 0 || t > bd) continue;
      const d2 = cx * cx + cy * cy + cz * cz - t * t;
      const rad = a.def ? a.def.rad : 0.56;
      if (d2 < rad * rad) { bd = t; best = { kind: 'wildlife', target: a, t, point: origin.clone().addScaledVector(dir, t) }; }
    }
    return best;
  };

  POIs.damageTarget = (hit, dmg, dir, G, srcFaction = 'player', src = null) => {
    const obj = hit && hit.target;
    if (!obj || !obj.alive) return;
    if (hit.region) dmg *= hit.region === 'head' ? 2 : hit.region === 'neck' ? 1.35 : hit.region === 'leg' ? 0.7 : 1; // where it was hit counts now
    obj.hp -= dmg;
    if (hit.kind === 'wildlife') {
      if (obj.hp > 0) thrown(obj, dmg, hit.region);
      // round 10b: the animal remembers being hurt and by whom, and learns that whatever it was doing cost it
      if (Z.AI) {
        const by = src || (srcFaction === 'player' && Z.Game ? Z.Game.P : null);
        Z.AI.know(obj, 'hurt', true, 6);
        if (by && by !== obj) Z.AI.know(obj, 'hurtBy', by, 8);
        Z.AI.learn.credit(obj, obj.hp <= 0 ? -1 : -Math.min(0.6, dmg / Math.max(1, obj.maxHp)));
      }
      Z.FX && Z.FX.blood && Z.FX.blood(hit.point || obj.pos, dir || _v.set(0, 1, 0), 1.2);
      Z.Audio && Z.Audio.flesh && Z.Audio.flesh(hit.point || obj.pos, false);
      // Dynamic Infection Check: healthy Wolf or Bear mauled near-lethal by Zombies triggers live Infection Transition!
      if (!obj.infected && obj.def && obj.def.infectsTo && srcFaction === 'zombies' && obj.hp <= obj.maxHp * 0.35 && obj.turningT <= 0) {
        POIs.beginInfection(obj, G);
        return;
      }
      if (obj.turningT <= 0) {
        if (obj.def.role === 'prey') { obj.state = 'flee'; obj.timer = 5.0; }
        else obj.state = 'attack';
      }
      if (obj.hp <= 0) {
        obj.alive = false;
        if (!(obj.rig && Z.Beasts.fall(obj, dir))) { Z.World && Z.World.scene && Z.World.scene.remove(obj.mesh); Z.disposeObj && Z.disposeObj(obj.mesh); } // it falls and lies there
        Z.FX && Z.FX.bloodPool && Z.FX.bloodPool(obj.pos);
        const lies = Z.Harvest && Z.Harvest.fell(obj); // Survival: you go there and skin it
        if (!lies && G && G.pack && !obj.infected && obj.def.meat + obj.def.pelt > 0) {
          for (let i = 0; i < obj.def.meat; i++) G.pack.place('rawmeat');
          for (let i = 0; i < (obj.def.pelt || 0); i++) if (Math.random() < 0.85) G.pack.place('cloth');
        }
        if (G) {
          G.addXP && G.addXP(obj.infected ? 55 : 35);
          G.msg && G.msg(lies ? `${obj.name} down. ${obj.infected ? 'Its bones and fat are still of use' : 'Go and skin it'}` : obj.infected
            ? `Eliminated ${obj.name}! (Tainted carcass — inedible)`
            : `Hunted ${obj.name}!${obj.def.meat ? ` Harvested Raw Meat${obj.def.pelt ? ' & Pelt' : ''}` : ''}`);
        }
      }
    }
  };

  let wildSpawnT = 3;
  POIs.update = (dt, P, G, t) => {
    const W = Z.World;
    const ZL = (Z.Zombies && Z.Zombies.list) || [];
    const NL = (Z.NPCs && Z.NPCs.units) || [];
    // Respect strict 80/15/5 wildlife population budget (~15% of active world!)
    wildSpawnT -= dt;
    // what is infected and what isn't: infected animals are the second most common thing after the dead, healthy ones are rarer
    const E = Z.Eco, sick = E ? E.canSpawn('infected') : POIs.wildlife.length < 5, well = E ? E.canSpawn('healthy') : POIs.wildlife.length < 5;
    if (Z.Beasts) { Z.Beasts.update(dt, P); if (wildSpawnT <= 0 && !Z.Beasts.all && typeof process === 'undefined') { Z.Beasts.all = !Z.Beasts.warm(3); wildSpawnT = 0.05; } } // still sculpting the first animals
    if (wildSpawnT <= 0 && (sick || well)) {
      wildSpawnT = sick ? 5 + Math.random() * 4 : 9 + Math.random() * 7;
      const ill = sick && (!well || Math.random() < 0.72), ang = Math.random() * 6.28, d = ill ? 38 + Math.random() * 26 : 26 + Math.random() * 28;
      const sx = P.pos.x + Math.cos(ang) * d, sz = P.pos.z + Math.sin(ang) * d;
      if ((!W.riverInfo || !W.riverInfo(sx, sz).inWater) && !(Z.Water && Z.Water.deeper(sx, sz, 0.05))) {
        const sp = Z.WildLife.pick(ill, sx, sz, Z.Levels ? Z.Levels.yours() : 1), herd = WILD_DEFS[sp].herd || (/wolf/.test(sp) ? 3 : 1);
        const lead = POIs.spawnWildlife(sp, sx, sz);
        // round 10b: wolves run in packs of two or three that share one target, if the world has room for them
        if (herd > 1) { // (and deer, cows and goats in small herds, stray dogs in twos)
          if (WILD_DEFS[sp].role !== 'prey') lead.pack = 'pack' + lead.aiId;
          const more = 1 + (Math.random() * (herd - 1) | 0), room = ill ? 'infected' : 'healthy';
          for (let k = 0; k < more && (!E || E.canSpawn(room)); k++) {
            const px = sx + (Math.random() - 0.5) * 5, pz = sz + (Math.random() - 0.5) * 5;
            if (Z.Water && Z.Water.deeper(px, pz, 0.05)) continue;
            const o = POIs.spawnWildlife(sp, px, pz); if (lead.pack) o.pack = lead.pack;
          }
        }
      }
    }

    if (Z.Water && W.waterAt) Z.WildLife.spawn(dt, P, G, E);
    for (let i = POIs.wildlife.length - 1; i >= 0; i--) {
      const a = POIs.wildlife[i];
      if (!a.alive) { POIs.wildlife.splice(i, 1); continue; }
      const dxP = P.pos.x - a.pos.x, dzP = P.pos.z - a.pos.z, distP = Math.hypot(dxP, dzP);
      // nothing stays for ever: after a few minutes it moves on while you aren't looking, and something else comes by
      if ((a.about = (a.about || 0) + dt) > (a.stay || (a.stay = 80 + Math.random() * 130)) && distP > 24 && a.state !== 'attack' && !(a.turningT > 0) && (distP > 62 || (dxP * Math.sin(P.yaw) + dzP * Math.cos(P.yaw)) / distP < 0.2)) { W.scene.remove(a.mesh); Z.disposeObj && Z.disposeObj(a.mesh); POIs.wildlife.splice(i, 1); continue; }
      if (distP > 98) { W.scene.remove(a.mesh); Z.disposeObj && Z.disposeObj(a.mesh); POIs.wildlife.splice(i, 1); continue; }
      a.atkCd = Math.max(0, a.atkCd - dt);
      a.timer -= dt;
      a.heatT = Math.max(0, (a.heatT || 0) - dt);

      // Dynamic Live Infection Convulsion -> Mutation into Infected Predator!
      if (a.turningT > 0) {
        a.turningT -= dt;
        a.mesh.rotation.set(Math.sin(t * 24) * 0.25, a.yaw, 1.15 + Math.sin(t * 18) * 0.2);
        if (Math.random() < dt * 5 && Z.FX && Z.FX.blood) Z.FX.blood(a.pos.clone().setY(a.pos.y + 0.4), _v.set(0, 1, 0), 0.7);
        if (a.turningT <= 0) completeInfection(a);
        continue;
      }

      let spd = 1.5;
      const role = a.def.role;
      // Round 10b: one brain for every animal (ai/ai_core.js, profiles in ai/ai_profiles.js). Senses run a few
      // times a second and write what the animal knows; the profile's goals are scored from that; the code below
      // only carries the chosen goal out (steering, speed, attacks), every frame.
      const AI = Z.AI, prof = AI.profiles[a.kind] || AI.profiles[role === 'prey' ? 'deer' : role === 'defend' ? 'boar' : role === 'flyer' ? 'infected_raven' : a.infected ? 'infected_wolf' : 'wolf'];
      const homeD = Math.hypot(a.pos.x - a.homeX, a.pos.z - a.homeZ);
      const inCar = !!(Z.Vehicles && Z.Vehicles.active);
      closeJaws(a, dt, P, G, inCar);
      if (role === 'bird') { Z.WildLife.bird(a, dt, P, G, t, distP); continue; } if (role === 'fish') { Z.WildLife.fish(a, dt, P, G, t, distP); continue; }
      if (Math.random() < dt * 0.02 && distP < 50 && a.state !== 'attack' && Z.Audio && Z.Audio.call) Z.Audio.call(a.pos, a.kind, 0.6);
      const lurk = a.kind === 'alligator' ? Z.WildLife.lurk(a, dt, P, G, t, distP) : undefined; if (lurk !== undefined) { spd = lurk == null ? attack(a, a.tgt, dt, P, inCar, 0.3) : lurk; } else
      if (role === 'prey' || role === 'defend') {
        if (AI.due(a, distP, dt)) {
          // the nearest threat: you, zombies, infected animals and healthy predators
          let threatX = P.pos.x, threatZ = P.pos.z, threatD = P.dead ? 999 : distP, friends = 0, foes = 0;
          const near = (x, z) => { const d = Math.hypot(x - a.pos.x, z - a.pos.z); if (d < 25) foes++; return d; };
          for (const zb of ZL) { if (!zb.alive) continue; const d = near(zb.pos.x, zb.pos.z); if (d < threatD) { threatD = d; threatX = zb.pos.x; threatZ = zb.pos.z; } }
          for (const o of POIs.wildlife) {
            if (!o.alive || o === a) continue;
            if (o.kind === a.kind && !o.infected) { if (Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z) < 25) friends++; continue; }
            if (!o.infected && o.def.role !== 'predator' || o.def.role === 'fish') continue;
            const d = near(o.pos.x, o.pos.z); if (d < threatD) { threatD = d; threatX = o.pos.x; threatZ = o.pos.z; }
          }
          const comfort = role === 'prey' ? 15 : 10;
          let danger = clamp(1 - (threatD - comfort * 0.5) / (comfort * 1.5), 0, 1);
          // gunfire close by, the herd bolting, a scare from loud fighting
          if (((G && G.noise) || 0) > 0.35 && distP < 36 && danger < 0.85) { danger = 0.85; threatX = P.pos.x; threatZ = P.pos.z; }
          const al = AI.director.heard(a, a.kind, a.pos.x, a.pos.z);
          if (al && danger < 0.75) { danger = 0.75; threatX = al.x; threatZ = al.z; }
          const sc = AI.fact(a, 'scare');
          if (sc && danger < 0.9) { danger = 0.9; threatX = sc.x; threatZ = sc.z; }
          const by = AI.fact(a, 'hurtBy'), byPos = by && by.pos && by.alive !== false && !by.dead ? by.pos : null;
          const ctx = { hp: a.hp / a.maxHp, danger, hurt: AI.conf(a, 'hurt'), targetD: byPos ? Math.hypot(byPos.x - a.pos.x, byPos.z - a.pos.z) : undefined, homeD, friends, foes };
          const was = a.goal;
          AI.decide(a, prof, ctx);
          if (a.goal === 'flee' && !a.forceGoal) {
            a.fleeX = threatX; a.fleeZ = threatZ;
            if (was !== 'flee') AI.director.alarm(a.kind, a.pos.x, a.pos.z, 22, a); // the rest of the herd bolts too
          }
        }
        if (a.goal === 'flee') {
          a.state = 'flee'; spd = a.def.spd;
          a.yaw = Math.atan2(a.pos.x - a.fleeX, a.pos.z - a.fleeZ);
        } else if (a.goal === 'charge') {
          // a hurt boar turns on whatever hurt it
          const by = AI.fact(a, 'hurtBy');
          if (by && by.pos) {
            a.state = 'attack'; spd = a.def.spd;
            spd = attack(a, by, dt, P, inCar, 0.35);
          }
        } else if (a.goal === 'home') {
          a.state = 'graze'; spd = a.def.spd * 0.35;
          a.yaw = Math.atan2(a.homeX - a.pos.x, a.homeZ - a.pos.z);
        } else {
          a.state = 'graze';
          if (a.timer <= 0) { a.stroll = !a.stroll; if (a.stroll) a.yaw += (Math.random() - 0.5) * 2.2; a.timer = a.stroll ? 2 + Math.random() * 3 : 4 + Math.random() * 6; } // it feeds where it stands, then moves on a little
          spd = a.stroll ? 0.9 : 0;
        }
      } else {
        // Predators (healthy wolves and bears, and every infected animal). Infected ones attack you, people and
        // healthy animals; healthy ones hunt prey and fight off zombies that come close.
        if (AI.due(a, distP, dt)) {
          let bestObj = null, bestD = a.infected ? 28 : 20, friends = 0, foes = 0;
          const graceP = !!(G && G.inGrace && G.inGrace()); // predators leave a freshly landed player alone
          // you can't see an animal behind you: a healthy wolf or bear notices you from 14 m, or from 30 m when it is
          // behind you and can creep up; infected ones come for you from 28 m either way
          let unseenP = 0;
          if (distP > 0.1) { const fx = -Math.sin(P.yaw || 0), fz = -Math.cos(P.yaw || 0); unseenP = clamp(0.35 - (fx * (a.pos.x - P.pos.x) + fz * (a.pos.z - P.pos.z)) / distP, 0, 1); }
          const still = P.crouch > 0.5 ? 0.6 : 1; // keep low and they may pass you by
          const pRange = a.infected ? 25 * still : unseenP > 0.3 ? 30 : 14;
          if (!graceP && !P.dead && distP < pRange) { bestObj = P; bestD = distP; }
          if (a.infected) {
            for (const u of NL) { if (!u.alive) continue; const d = Math.hypot(u.pos.x - a.pos.x, u.pos.z - a.pos.z); if (d < bestD) { bestObj = u; bestD = d; } }
          } else {
            for (const zb of ZL) { if (!zb.alive) continue; const d = Math.hypot(zb.pos.x - a.pos.x, zb.pos.z - a.pos.z); if (d < 25) foes++; if (d < 10 && d < bestD) { bestObj = zb; bestD = d; } }
          }
          for (const o of POIs.wildlife) {
            if (!o.alive || o === a) continue;
            const d = Math.hypot(o.pos.x - a.pos.x, o.pos.z - a.pos.z);
            if (o.kind === a.kind && d < 25) friends++;
            if (o.infected || o.def.role === 'predator' || o.def.role === 'flyer' || o.def.role === 'fish' || o.def.role === 'bird') continue;
            if (d < bestD) { bestObj = o; bestD = d; }
          }
          // whatever hurt it becomes its target while it is close
          const by = AI.fact(a, 'hurtBy');
          if (by && by.pos && by.alive !== false && !by.dead && !(by === P && graceP)) { const d = Math.hypot(by.pos.x - a.pos.x, by.pos.z - a.pos.z); if (d < 30) { bestObj = by; bestD = d; } }
          // a pack shares one target
          if (a.pack) { const pt = AI.director.packTarget(a.pack, bestObj); if (pt && pt.pos) { bestObj = pt; bestD = Math.hypot(pt.pos.x - a.pos.x, pt.pos.z - a.pos.z); } }
          a.tgt = bestObj;
          // you can't see an animal behind you
          const unseen = bestObj === P ? unseenP : 0.6;
          const ctx = { hp: a.hp / a.maxHp, targetD: bestObj ? bestD : undefined, unseen, heat: a.heatT > 0 && a.heatPos ? a.heatT / 12 : 0, homeD, friends, foes };
          AI.decide(a, prof, ctx);
          if (a.goal === 'retreat' && !a.forceGoal && bestObj) { a.fleeX = bestObj.pos.x; a.fleeZ = bestObj.pos.z; }
          if (a.goal !== 'hunt') AI.director.release(a);
        }
        const tg = a.tgt && a.tgt.alive !== false && !a.tgt.dead && a.tgt.pos ? a.tgt : null;
        if ((a.goal === 'hunt' || a.goal === 'stalk') && tg) {
          const dx = tg.pos.x - a.pos.x, dz = tg.pos.z - a.pos.z, d = Math.hypot(dx, dz);
          a.yaw = Math.atan2(dx, dz);
          if (a.goal === 'stalk') { a.state = 'stalk'; spd = a.def.spd * 0.45; }
          else if ((a.at && a.at.tg === tg && a.at.m === 'off') || AI.director.token(tg, a, tg === P ? 2 : 3)) { // (while it breaks away its turn is somebody else's)
            a.state = 'attack'; spd = a.def.spd;
            spd = role === 'flyer' ? swoop(a, tg, dt, P, inCar) : attack(a, tg, dt, P, inCar, 0.3);
          } else {
            a.at = null; a.wAlt = null;
            // others already have it: circle at a distance on its own side, waiting for an opening
            a.state = 'attack';
            const ang = AI.director.slot(tg, a, POIs.wildlife.filter(o => o.tgt === tg)), r = 5 + a.def.rad;
            const sx = tg.pos.x + Math.sin(ang) * r - a.pos.x, sz = tg.pos.z + Math.cos(ang) * r - a.pos.z;
            a.yaw = Math.atan2(sx, sz); spd = Math.hypot(sx, sz) > 1 ? a.def.spd * 0.6 : 0;
          }
        } else if (a.goal === 'retreat') {
          a.state = 'flee'; spd = a.def.spd * 0.85;
          a.yaw = Math.atan2(a.pos.x - a.fleeX, a.pos.z - a.fleeZ);
        } else if (a.goal === 'investigate' && a.heatPos) {
          // drawn toward loud gunfire and explosions
          a.state = 'investigate_heat'; spd = a.def.spd * 0.85;
          a.yaw = Math.atan2(a.heatPos.x - a.pos.x, a.heatPos.z - a.pos.z);
        } else if (a.goal === 'home') {
          a.state = 'prowl'; spd = a.def.spd * 0.4;
          a.yaw = Math.atan2(a.homeX - a.pos.x, a.homeZ - a.pos.z);
        } else {
          a.state = 'prowl';
          if (a.timer <= 0) { a.yaw += (Math.random() - 0.5) * 2.4; a.timer = 2.5 + Math.random() * 3; }
        }
      }
      if (role !== 'flyer' && Z.Water) {
        // Water: rabbits never go in; the rest keep out of deep water while grazing or prowling,
        // but deer, boar, wolves and bears swim across when fleeing or chasing.
        const hurry = a.state === 'flee' || a.state === 'attack';
        const avoid = a.kind === 'rabbit' ? 0.08 : hurry ? null : a.def.h * 0.6;
        if (avoid != null && a.def.zone !== 'bank') {
          // look ahead every few frames; a turn it finds holds for half a second on top of whatever
          // heading the animal wants (fleeing resets its heading every frame)
          if ((a.wChk = (a.wChk || 0) + 1) % 4 === 0) {
            const Wt = Z.Water, here = Wt.depthAt(a.pos.x, a.pos.z), ahead = 1.2 + spd * 0.45;
            const wet = (yw) => Wt.deeper(a.pos.x + Math.sin(yw) * ahead, a.pos.z + Math.cos(yw) * ahead, Math.max(avoid, here + 0.02));
            a.wOff = 0;
            if (here > avoid) {
              // already out of its depth with no reason to be there: head for the nearest shallows
              a.wOff = angDiff(a.yaw, Wt.shoreYaw(a.pos.x, a.pos.z, 6)); a.wOffT = 0.5;
            } else if (wet(a.yaw)) {
              const side = (a.wSide = a.wSide || (Math.random() < 0.5 ? 1 : -1));
              a.wOff = Math.PI;
              for (const off of [0.8, 1.6, 2.4]) {
                if (!wet(a.yaw + off * side)) { a.wOff = off * side; break; }
                if (!wet(a.yaw - off * side)) { a.wOff = -off * side; break; }
              }
              a.wOffT = 0.5;
            } else if (Math.random() < 0.05) a.wSide = 0;
          }
          if ((a.wOffT = (a.wOffT || 0) - dt) > 0 && a.wOff) {
            a.yaw += a.wOff;
            // a grazer or prowler keeps its new heading; a fleeing animal gets its heading back next frame
            if (a.state !== 'flee' && a.state !== 'attack') { a.wOff = 0; a.timer = Math.max(a.timer, 1.5); }
          }
        }
        spd *= a.wet ? a.wet.k : 1;
      }
      // it turns and gets up to speed like something with weight, and slows down to turn sharply
      if (a.hd == null) { a.hd = a.yaw; a.v = spd; }
      const dy = angDiff(a.hd, a.yaw), quick = a.state === 'flee' || a.state === 'attack', tr = (role === 'flyer' ? 3.4 : quick ? 7.5 : 3.0) * dt; a.hd += clamp(dy * (1 - Math.exp(-(quick ? 12 : 5) * dt)), -tr, tr);
      const wantV = spd * (role === 'flyer' ? 1 : clamp(1.15 - Math.abs(dy) * 0.45, 0.35, 1)); a.v += clamp(wantV - a.v, -14 * dt, (quick ? 12 : 4) * dt);
      a.pos.x += Math.sin(a.hd) * a.v * dt;
      a.pos.z += Math.cos(a.hd) * a.v * dt;
      if (role === 'flyer') {
        // Airborne Infected Raven: circles & swoops dynamically above terrain/targets!
        const groundY = W.heightAt(a.pos.x, a.pos.z);
        const wantAlt = a.state === 'attack' ? (a.wAlt != null ? a.wAlt : 4.2) : 5.2 + Math.sin(t * 1.8 + a.phase) * 1.2;
        a.alt = damp(a.alt, wantAlt, 3.5, dt);
        a.pos.y = groundY + a.alt;
        if (a.rig) { Z.Beasts.fly(a, a.hd, a.v, dt, { attack: a.state === 'attack' }); continue; }
        a.mesh.position.copy(a.pos); a.mesh.rotation.set(a.state === 'attack' ? 0.22 : 0, a.yaw, 0);
        a.phase += dt * 11;
        const flap = Math.sin(a.phase) * 0.65;
        if (a.wings && a.wings.length >= 2) { a.wings[0].rotation.z = flap; a.wings[1].rotation.z = -flap; }
      } else {
        { // bodies keep apart: an animal never stands in you, in what it attacks or in its own pack
          const tg = a.tgt && a.tgt !== P && a.tgt.pos && a.state === 'attack' ? a.tgt : null; const apart = (o, min) => { const x = a.pos.x - o.x, z = a.pos.z - o.z, d2 = x * x + z * z; if (d2 >= min * min || Math.abs(o.y - a.pos.y) > 1.3) return; const d = Math.sqrt(d2), k = d > 0.01 ? (min - d) / d : 0; if (k) { a.pos.x += x * k; a.pos.z += z * k; } else a.pos.x += min; };
          if (distP < 4 && !inCar && !P.dead) apart(P.pos, a.def.rad + (a.def.dmg ? 0.46 : 0.3)); if (tg) apart(tg.pos, a.def.rad + 0.35); if (distP < 30) for (const o of POIs.wildlife) if (o !== a && o.alive && o.def.role !== 'flyer' && o.def.role !== 'bird' && o.def.role !== 'fish') apart(o.pos, (a.def.rad + o.def.rad) * 0.62);
        }
        { const x0 = a.pos.x, z0 = a.pos.z; W.pushOut(a.pos, a.def.rad * 0.8, a.pos.y, 1.0); if (a.state === 'attack' || a.bashW) breakIn(a, dt, Math.hypot(a.pos.x - x0, a.pos.z - z0) > Math.max(0.004, a.v * dt * 0.4)); }
        const gy = W.heightAt(a.pos.x, a.pos.z), hh = a.def.h;
        const wet = Z.Water ? Z.Water.creature(a, gy, dt, { h: hh, swimAt: hh * 0.85, float: hh * 0.62, swimK: a.kind === 'rabbit' ? 0.3 : 0.42, wadeK: 0.5, size: a.def.rad, near: distP < 30, speed: spd }) : null;
        const swim = !!(wet && wet.swim);
        if (!swim) a.pos.y = gy;
        if (a.rig) { const lk = a.tgt && a.tgt.pos && a.state !== 'flee' ? angDiff(a.hd, Math.atan2(a.tgt.pos.x - a.pos.x, a.tgt.pos.z - a.pos.z)) : 0; Z.Beasts.pose(a, a.hd, a.v, dt, { swim, graze: a.state === 'graze' && !a.stroll && !swim, stalk: a.state === 'stalk', attack: a.state === 'attack', look: lk }); continue; }
        a.mesh.position.copy(a.pos); a.mesh.rotation.set(swim ? -0.12 : 0, a.yaw, 0);
        // paddling legs churn faster and shorter than a walk
        a.phase += dt * (swim ? 9 : spd * (a.kind === 'rabbit' ? 4.2 : 2.8));
        const sw = Math.sin(a.phase) * (swim ? 0.55 : clamp(spd / 4, 0.2, 0.88));
        if (a.legs.length >= 4) {
          a.legs[0].rotation.x = sw; a.legs[1].rotation.x = -sw; a.legs[2].rotation.x = -sw; a.legs[3].rotation.x = sw;
        }
      }
    }
  };

  POIs.clear = () => {
    const W = Z.World;
    for (const p of POIs.list) { W && W.scene && W.scene.remove(p.group); Z.disposeObj && Z.disposeObj(p.group); }
    for (const a of POIs.wildlife) { W && W.scene && W.scene.remove(a.mesh); Z.disposeObj && Z.disposeObj(a.mesh); } if (Z.Beasts) Z.Beasts.clear();
    POIs.list.length = 0; POIs.terminals.length = 0; POIs.vaults.length = 0; POIs.wildlife.length = 0;
  };
})();
