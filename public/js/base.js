// Survival, Valheim/7DTD structural base-building, and powered tower defence.
// Crafting recipes turn looted materials into supplies; build mode places modular structures
// (plank barricades, walkable foundations, fortress walls, spike strips, comfort campfires,
// tripwire mines, auto-turrets, diesel generators with 3D power cables, electric wire fences,
// spinning blade traps, and floodlights) governed by Z.Structural load-bearing physics.
(() => {
  const Z = window.Z;
  const { clamp, lc } = Z;
  const BS = (Z.Base = { list: [] });
  const _v = new Z.M.Vector3(), _d = new Z.M.Vector3();

  // ---------------------------------------------------------------- crafting (7DTD x Rust x Minecraft survival & engineering)
  BS.RECIPES = [
    { id: 'bandage', name: 'Bandage', need: { cloth: 2 }, give: { item: 'bandage' }, desc: 'Stops bleeding' },
    { id: 'splint', name: 'Splint', need: { planks: 1, cloth: 1 }, give: { item: 'splint' }, desc: 'Fixes a broken leg' },
    { id: 'antib', name: 'Antibiotics', need: { pills: 1, water: 1, cloth: 1 }, give: { item: 'antib' }, desc: 'Cures zombie infection & heals 40' },
    { id: 'medkit', name: 'Medkit', need: { cloth: 2, pills: 1 }, give: { item: 'medkit' }, desc: 'Heals 75 and stops bleeding' },
    { id: 'water', name: 'Purified Water', need: { planks: 1, cloth: 1 }, give: { item: 'water' }, desc: 'Boil & filter clean drinking water' },
    { id: 'bow', name: 'Thornback Bow', need: { planks: 2, wire: 1, cloth: 1 }, give: { gun: 'thornback' }, desc: 'Craft a silent hunting crossbow' },
    { id: 'pipeshot', name: 'Sawback Shotgun', need: { scrap: 3, parts: 1, nails: 1 }, give: { gun: 'sawback' }, desc: 'Craft a double-barrel scrap shotgun' },
    { id: 'nailgun', name: 'Rivet Nailgun', need: { scrap: 3, nails: 2, wire: 1 }, give: { gun: 'rivet-driver' }, desc: 'Craft a rapid scrap nailgun' },
    { id: 'pipe', name: 'Pipe Bomb', need: { scrap: 2, wire: 1 }, give: { grenade: 1 }, desc: '+1 breaching grenade' },
    { id: 'molotov', name: 'Fire Bottle', need: { fuel: 1, cloth: 1 }, give: { grenade: 2, fire: 1 }, desc: '+2 fire grenades' },
    { id: 'ammo', name: 'Hand-loaded Ammo', need: { parts: 1, scrap: 1 }, give: { ammo: 0.6 }, desc: 'Refills 60% of your gun\'s spare ammo' },
    { id: 'planks', name: 'Salvaged Planks', need: { scrap: 1, nails: 1 }, give: { item: 'planks', n: 2 }, desc: '2 planks for building' },
    { id: 'nails', name: 'Forged Nails', need: { scrap: 1 }, give: { item: 'nails', n: 2 }, desc: '2 boxes of nails from scrap' },
    { id: 'scrapstone', name: 'Smelted Scrap', need: { stone: 2 }, give: { item: 'scrap', n: 2 }, desc: 'Refine mined stone ore into 2 scrap metal' },
    { id: 'repairkit', name: 'Vehicle Repair Kit', need: { scrap: 2, wire: 1 }, give: { item: 'repairkit' }, desc: 'Repairs broken-down cars & trucks' },
    { id: 'fuel', name: 'Bio-Distilled Fuel', need: { planks: 2, cloth: 1 }, give: { item: 'fuel' }, desc: 'Fuel can for vehicles, generators & fire', station: 'chem' },
    { id: 'turretammo', name: 'Turret Ammo Reload', need: { scrap: 2, nails: 1 }, give: { turretAmmo: 250 }, desc: 'Reloads +250 rounds to nearby turrets' },
    // Pillar 4: Station-Specific Campfire, Smelting Forge & Chemistry Recipes!
    { id: 'stew', name: 'Cook Meat Stew', need: { rawmeat: 1, water: 1 }, give: { item: 'cookedmeat' }, desc: '+65 Food, +20 Water, +22 HP (Campfire)', station: 'fire' },
    { id: 'roastmeat', name: 'Roast Meat', need: { rawmeat: 1 }, give: { item: 'cookedmeat' }, desc: 'Cook hunted meat over a fire (Campfire)', station: 'fire' },
    { id: 'boilwater', name: 'Boil River Water', need: { dirtywater: 1 }, give: { item: 'water' }, desc: 'Purify murky river water (Campfire)', station: 'fire' },
    { id: 'smeltiron', name: 'Smelt Forged Iron', need: { scrap: 2, stone: 1 }, give: { item: 'forgediron' }, desc: 'Smelt heavy Forged Iron Ingot (Forge)', station: 'forge' },
    { id: 'forgenails', name: 'Smelt Bulk Nails', need: { forgediron: 1 }, give: { item: 'nails', n: 4 }, desc: 'Forge 4 boxes of steel nails (Forge)', station: 'forge' },
    { id: 'gunpowder', name: 'Synthesize Powder', need: { stone: 2, fuel: 1 }, give: { item: 'gunpowder', n: 2 }, desc: '2x Smokeless Gunpowder (Chemistry)', station: 'chem' },
    { id: 'chemammo', name: 'Press Bulk Ammo', need: { gunpowder: 1, forgediron: 1 }, give: { ammo: 1.5 }, desc: 'Refills +150% reserve ammo (Chemistry)', station: 'chem' },
    { id: 'chemserum', name: 'Synthesize Serum', need: { antib: 1, pills: 1, water: 1 }, give: { item: 'serum' }, desc: 'Military full-heal & cure Serum (Chemistry)', station: 'chem' },
    { id: 'counteragent', name: 'HELIOS Counter-Agent', need: { biosample: 1, water: 1 }, give: { item: 'counteragent' }, desc: 'Project HELIOS Act IV Cure Serum (Chemistry)', station: 'chem' },
  ];

  // ---------------------------------------------------------------- defences & base pieces
  // w, d: footprint (m); h: height; hp; block: zombies path around it; trap: triggers on walkover;
  // upgradable: supports Wood -> Cobblestone -> Reinforced Concrete -> Forged Steel [U];
  // powerGen / powerNeed: connects via visible 3D hanging catenary cables in Z.Structural.
  BS.DEFS = [
    { id: 'plank', name: 'Plank Barricade', key: '1', w: 2.4, d: 0.3, h: 1.5, hp: 380, tier: 0, upgradable: true, need: { planks: 2, nails: 1 }, alt: { planks: 3 }, block: true, desc: 'Upgradable low wall [U]; zombies claw through it' },
    { id: 'foundation', name: 'Foundation Deck', key: '2', w: 2.6, d: 2.6, h: 0.35, hp: 620, tier: 0, upgradable: true, walkable: true, need: { planks: 2, nails: 1 }, alt: { planks: 3 }, block: false, desc: 'Grounded blue-support deck; snap adjacent decks' },
    { id: 'pillar', name: 'Support Pillar', key: '3', w: 0.42, d: 0.42, h: 2.35, hp: 680, tier: 0, upgradable: true, pillar: true, need: { planks: 2, nails: 1 }, alt: { stone: 2 }, block: true, desc: 'Valheim load-bearing column; boosts upper spans' },
    { id: 'roof', name: 'Upper Floor', key: '4', w: 2.6, d: 2.6, h: 0.24, hp: 460, tier: 0, upgradable: true, walkable: true, elevated: true, need: { planks: 2, nails: 1 }, alt: { planks: 3 }, block: false, desc: 'Snaps atop pillars/walls or cantilevers off roofs' },
    { id: 'sheet', name: 'Fortress Wall', key: '5', w: 2.4, d: 0.28, h: 2.35, hp: 1000, tier: 1, upgradable: true, need: { scrap: 3, nails: 1 }, alt: { stone: 2, planks: 1 }, block: true, desc: 'Tall stone/steel load-bearing wall' },
    { id: 'spikes', name: 'Spike Strip', key: '6', w: 2.0, d: 1.2, h: 0.3, hp: 90, need: { planks: 1, scrap: 2 }, trap: true, desc: 'Cuts and slows zombies that cross it' },
    { id: 'fire', name: 'Campfire Pit', key: '7', w: 1.6, d: 1.6, h: 0.35, hp: 80, need: { fuel: 1, scrap: 1 }, alt: { planks: 2, cloth: 1 }, trap: true, comfort: true, desc: 'Comfort warmth & stamina buff; ignites zombies' },
    { id: 'mine', name: 'Tripwire Mine', key: '8', w: 0.6, d: 0.6, h: 0.2, hp: 1, need: { wire: 1, scrap: 1, fuel: 1 }, alt: { wire: 1, scrap: 2, batt: 1 }, trap: true, desc: 'Blows up when a zombie trips it' },
    { id: 'turret', name: 'Auto Turret', key: '9', w: 0.9, d: 0.9, h: 1.3, hp: 440, powerNeed: 20, need: { parts: 2, board: 1, scrap: 2 }, alt: { parts: 1, batt: 2, wire: 2, scrap: 3 }, block: true, desc: '24m sentry, 300 rds (+25% ROF when grid-powered)' },
    { id: 'generator', name: 'Generator', key: '0', w: 1.1, d: 0.85, h: 1.0, hp: 520, powerGen: 100, need: { scrap: 3, wire: 1, fuel: 1 }, alt: { scrap: 4, batt: 2 }, block: true, desc: '100W power grid: runs 3D cables to traps & turrets' },
    { id: 'efence', name: 'Electric Fence', key: '-', w: 2.4, d: 0.35, h: 1.65, hp: 460, powerNeed: 15, need: { wire: 2, scrap: 2 }, alt: { wire: 1, batt: 1, scrap: 2 }, block: true, desc: 'High-voltage wire shocks & stuns wired zombies' },
    { id: 'blade', name: 'Blade Trap', key: '=', w: 1.8, d: 1.8, h: 0.72, hp: 380, powerNeed: 20, need: { scrap: 3, parts: 1 }, alt: { scrap: 4, wire: 1 }, trap: true, desc: 'Spinning steel rotors slice hordes (+2x powered)' },
    { id: 'light', name: 'Floodlight', key: '[', w: 0.6, d: 0.6, h: 2.6, hp: 160, powerNeed: 10, need: { batt: 1, wire: 1, scrap: 1 }, block: true, desc: 'Blinding beam slows zombies; boosted on power grid' },
    { id: 'bedroll', name: 'Bedroll', key: ']', w: 1.0, d: 2.0, h: 0.18, hp: 120, need: { cloth: 2, planks: 1 }, alt: { planks: 2 }, block: false, utility: true, desc: '7DTD/Rust spawn claim: respawn at base in Survival' },
    { id: 'chest', name: 'Storage Chest', key: '\\', w: 1.2, d: 0.72, h: 0.65, hp: 320, need: { planks: 2, nails: 1 }, alt: { planks: 3 }, block: true, utility: true, desc: 'Hold F to stash loot, ammo & materials at your base' },
    // Pillar 4: Advanced Power Grid, Automated Traps, Drawbridge & Interactive Crafting Stations!
    { id: 'battery', name: 'Solar Battery Bank', key: 'F1', w: 1.2, d: 0.9, h: 1.25, hp: 420, powerGen: 80, need: { batt: 2, wire: 2, scrap: 2 }, alt: { scrap: 4, wire: 2 }, block: true, desc: '80W silent solar-battery bank powering wired defenses' },
    { id: 'pswitch', name: 'Power Switch', key: 'F2', w: 0.45, d: 0.35, h: 1.35, hp: 220, need: { wire: 1, scrap: 1 }, block: true, utility: true, desc: 'Hold F to toggle power circuit ON/OFF for traps within 14m' },
    { id: 'flamejet', name: 'Flame Jet Trap', key: 'F5', w: 1.0, d: 1.0, h: 0.85, hp: 360, powerNeed: 18, need: { fuel: 1, scrap: 3, wire: 1 }, alt: { scrap: 4, wire: 1 }, block: true, desc: 'Blasts a 5m roaring fire jet at zombies in front!' },
    { id: 'darttrap', name: 'Dart Launcher', key: 'F6', w: 0.85, d: 0.95, h: 0.95, hp: 340, powerNeed: 15, need: { parts: 1, nails: 2, scrap: 2 }, alt: { scrap: 3, nails: 2 }, block: true, desc: 'Shreds kill-corridors with rapid high-velocity steel darts' },
    { id: 'drawbridge', name: 'Motor Drawbridge', key: 'F7', w: 2.8, d: 3.2, h: 0.28, hp: 1450, tier: 2, upgradable: true, powerNeed: 12, need: { scrap: 4, planks: 3, wire: 1 }, alt: { planks: 4, scrap: 3 }, walkable: true, utility: true, desc: 'Hold F to raise/lower armored bridge (blocks zombies when raised!)' },
    { id: 'forge', name: 'Smelting Forge', key: 'F8', w: 1.3, d: 1.1, h: 1.45, hp: 620, need: { stone: 4, scrap: 2 }, alt: { stone: 3, planks: 2 }, block: true, utility: true, station: 'forge', desc: 'Hold F to smelt Forged Iron Ingots & bulk steel nails' },
    { id: 'chem', name: 'Chemistry Station', key: 'F9', w: 1.4, d: 0.85, h: 1.15, hp: 340, need: { scrap: 3, wire: 1, water: 1 }, alt: { scrap: 3, planks: 2 }, block: true, utility: true, station: 'chem', desc: 'Hold F to synthesize Gunpowder, Bulk Ammo, Serum & Bio-Fuel' },
  ];
  BS.byId = Object.fromEntries(BS.DEFS.map(d => [d.id, d]));
  BS.payable = (def, have) => { for (const need of [def.need, def.alt].filter(Boolean)) if (Object.keys(need).every(k => (have[k] || 0) >= need[k])) return need; return null; };

  // ---------------------------------------------------------------- meshes
  let M = null;
  function mats() {
    if (M) return M;
    const W = Z.World, T = Z.T;
    M = {
      plank: W.M.wood,
      sheet: new THREE.MeshStandardMaterial({ map: T.truck, normalMap: T.truckN, roughnessMap: T.truckRM, metalnessMap: T.truckRM, metalness: 1, roughness: 1, color: new Z.M.Color(0.76, 0.76, 0.73), envMapIntensity: 0.7 }),
      iron: W.M.iron, steel: W.M.steel || W.M.iron,
      genBody: new THREE.MeshStandardMaterial({ map: T.truck, normalMap: T.truckN, color: lc(0xc98a22), roughness: 0.5, metalness: 0.65 }),
      spike: new THREE.MeshStandardMaterial({ color: 0x76726c, metalness: 0.92, roughness: 0.38 }),
      ember: W.M.ember,
      lamp: new THREE.MeshBasicMaterial({ color: new Z.M.Color(4, 3.6, 3), toneMapped: false }),
      arc: new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.6, 2.6, 4.2), toneMapped: false }),
      arcOff: new THREE.MeshStandardMaterial({ color: 0x555c64, metalness: 0.85, roughness: 0.45 }),
      ghostOk: new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.34, depthWrite: false }),
      ghostBad: new THREE.MeshBasicMaterial({ color: 0xff4030, transparent: true, opacity: 0.34, depthWrite: false }),
      red: new THREE.MeshBasicMaterial({ color: new Z.M.Color(3, 0.2, 0.1), toneMapped: false }),
      green: new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.4, 3.2, 0.9), toneMapped: false }),
    };
    return M;
  }
  const box = (w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0, noSwap = false) => {
    const o = new Z.S.Mesh(Z.World.boxGeo(w, h, d, 1), m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    o.castShadow = true; o.receiveShadow = true;
    if (noSwap) o.userData.noTierSwap = true;
    return o;
  };
  BS.buildMesh = (def) => {
    const m = mats(), g = new Z.S.Group(), r = Math.random;
    switch (def.id) {
      case 'plank': {
        g.add(box(0.14, 1.6, 0.14, m.plank, -1.1, 0.8, 0), box(0.14, 1.6, 0.14, m.plank, 1.1, 0.8, 0));
        for (let i = 0; i < 4; i++) g.add(box(2.4 + r() * 0.18, 0.24, 0.06, m.plank, (r() - 0.5) * 0.08, 0.25 + i * 0.34, 0.09, 0, 0, (r() - 0.5) * 0.09));
        g.add(box(2.6, 0.16, 0.06, m.plank, 0, 0.75, 0.14, 0, 0, 0.5));
        break;
      }
      case 'foundation': {
        // Heavy joist timber deck with deep slope-grounding corner pilings and steel tie brackets
        g.add(box(2.6, 0.16, 2.6, m.plank, 0, 0.27, 0));
        for (const sx of [-1.15, 1.15]) for (const sz of [-1.15, 1.15]) g.add(box(0.22, 1.45, 0.22, m.plank, sx, -0.40, sz));
        for (const sz of [-0.85, 0, 0.85]) g.add(box(2.54, 0.12, 0.12, m.plank, 0, 0.14, sz));
        for (const sx of [-1.26, 1.26]) g.add(box(0.06, 0.12, 2.62, m.iron, sx, 0.28, 0, 0, 0, 0, true));
        break;
      }
      case 'pillar': {
        // Valheim load-bearing structural column with iron base shoe, capital collar & diagonal knee braces
        g.add(box(0.26, 2.35, 0.26, m.plank, 0, 1.175, 0));
        g.add(box(0.42, 0.12, 0.42, m.iron, 0, 0.06, 0, 0, 0, 0, true));
        g.add(box(0.42, 0.12, 0.42, m.iron, 0, 2.29, 0, 0, 0, 0, true));
        g.add(box(0.32, 0.07, 0.32, m.iron, 0, 1.18, 0, 0, 0, 0, true));
        for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          g.add(box(0.09, 0.52, 0.09, m.plank, Math.cos(a) * 0.18, 2.02, Math.sin(a) * 0.18, Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65));
        }
        break;
      }
      case 'roof': {
        // Walkable elevated Valheim upper floor / roof deck with exposed ceiling joists and steel edge tie-straps
        g.add(box(2.6, 0.12, 2.6, m.plank, 0, 0.18, 0));
        for (const sz of [-1.05, -0.35, 0.35, 1.05]) g.add(box(2.56, 0.10, 0.11, m.plank, 0, 0.07, sz));
        for (const sx of [-1.27, 1.27]) g.add(box(0.05, 0.14, 2.62, m.iron, sx, 0.16, 0, 0, 0, 0, true));
        break;
      }
      case 'sheet': {
        for (let i = 0; i < 3; i++) g.add(box(0.85, 2.35, 0.06, m.sheet, -0.8 + i * 0.8, 1.175 + (r() - 0.5) * 0.03, (i % 2) * 0.05, 0, 0, (r() - 0.5) * 0.025));
        g.add(box(2.5, 0.12, 0.12, m.plank, 0, 0.4, -0.09), box(2.5, 0.12, 0.12, m.plank, 0, 1.95, -0.09));
        for (const sx of [-1.14, 1.14]) g.add(box(0.14, 2.38, 0.18, m.iron, sx, 1.19, -0.02, 0, 0, 0, true));
        break;
      }
      case 'spikes': {
        g.add(box(2.0, 0.07, 1.1, m.plank, 0, 0.035, 0));
        const cone = Z.Geo.cone(0.038, 0.30, 5); cone.translate(0, 0.15, 0);
        const inst = new Z.S.InstancedMesh(cone, m.spike, 40); const o = new Z.S.Object3D();
        for (let i = 0; i < 40; i++) { o.position.set(-0.9 + (i % 10) * 0.2 + r() * 0.05, 0.05, -0.45 + Math.floor(i / 10) * 0.3 + r() * 0.05); o.rotation.set((r() - 0.5) * 0.45, 0, (r() - 0.5) * 0.45); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); }
        inst.castShadow = true; g.add(inst);
        break;
      }
      case 'fire': {
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; g.add(box(0.28, 0.2, 0.22, Z.World.M.rock || m.iron, Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72, 0, a, 0)); }
        for (let i = 0; i < 6; i++) g.add(box(0.92, 0.085, 0.085, m.plank, 0, 0.1 + i * 0.03, 0, 0, i * 1.05, 0.18));
        const coal = new Z.S.Mesh(Z.Geo.circle(0.56, 16), m.ember); coal.rotation.x = -Math.PI / 2; coal.position.y = 0.05; g.add(coal);
        break;
      }
      case 'mine': {
        const can = new Z.S.Mesh(Z.Geo.cylinder(0.11, 0.13, 0.16, 12), m.iron); can.position.y = 0.08; can.castShadow = true; g.add(can);
        g.add(box(0.035, 0.035, 0.035, m.red, 0, 0.18, 0, 0, 0, 0, true));
        const wire = new Z.S.Mesh(Z.Geo.cylinder(0.004, 0.004, 1.7, 4), new THREE.MeshBasicMaterial({ color: 0xaaaaaa })); wire.rotation.z = Math.PI / 2; wire.position.y = 0.12; g.add(wire);
        break;
      }
      case 'turret': {
        for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28; const leg = box(0.055, 0.78, 0.055, m.iron, Math.cos(a) * 0.25, 0.35, Math.sin(a) * 0.25); leg.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); g.add(leg); }
        const head = new Z.S.Group(); head.position.y = 0.82; g.add(head);
        head.add(box(0.38, 0.26, 0.52, m.sheet, 0, 0.05, 0), box(0.26, 0.14, 0.14, m.iron, 0.25, 0.02, 0.05), box(0.16, 0.18, 0.20, Z.World.M.crate, -0.27, 0.0, 0.05));
        const barrel = new Z.S.Mesh(Z.Geo.cylinder(0.025, 0.03, 0.68, 10), m.iron); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.07, -0.52); barrel.castShadow = true; head.add(barrel);
        const shroud = new Z.S.Mesh(Z.Geo.cylinder(0.044, 0.044, 0.26, 10), m.sheet); shroud.rotation.x = Math.PI / 2; shroud.position.set(0, 0.07, -0.35); head.add(shroud);
        const eye = box(0.055, 0.055, 0.02, m.red, 0.11, 0.17, -0.27, 0, 0, 0, true); head.add(eye);
        g.userData.head = head; g.userData.eye = eye;
        g.userData.muzzle = new Z.S.Object3D(); g.userData.muzzle.position.set(0, 0.07, -0.88); head.add(g.userData.muzzle);
        break;
      }
      case 'generator': {
        // Skid frame + yellow industrial diesel block + radiator grille + exhaust stack + glowing power terminal
        g.add(box(1.06, 0.08, 0.82, m.iron, 0, 0.04, 0, 0, 0, 0, true));
        g.add(box(0.92, 0.56, 0.62, m.genBody, 0, 0.38, 0, 0, 0, 0, true));
        g.add(box(0.84, 0.14, 0.54, m.iron, 0, 0.72, 0, 0, 0, 0, true)); // fuel tank top
        const exh = new Z.S.Mesh(Z.Geo.cylinder(0.04, 0.045, 0.58, 10), m.iron); exh.position.set(0.32, 0.88, -0.18); exh.castShadow = true; g.add(exh);
        const term = new Z.S.Mesh(Z.Geo.cylinder(0.05, 0.05, 0.28, 10), m.steel); term.position.set(-0.34, 0.84, 0.14); g.add(term);
        const led = box(0.08, 0.06, 0.03, m.green, -0.24, 0.56, 0.32, 0, 0, 0, true); g.add(led);
        // Roll cage bars
        for (const sx of [-0.5, 0.5]) for (const sz of [-0.36, 0.36]) g.add(box(0.045, 0.82, 0.045, m.iron, sx, 0.45, sz, 0, 0, 0, true));
        g.add(box(1.04, 0.045, 0.045, m.iron, 0, 0.86, 0.36, 0, 0, 0, true), box(1.04, 0.045, 0.045, m.iron, 0, 0.86, -0.36, 0, 0, 0, true));
        break;
      }
      case 'efence': {
        // Two steel insulator pylons with 4 taut high-voltage wires between them
        for (const sx of [-1.14, 1.14]) {
          g.add(box(0.11, 1.65, 0.11, m.iron, sx, 0.825, 0, 0, 0, 0, true));
          g.add(box(0.28, 0.06, 0.28, m.iron, sx, 0.03, 0, 0, 0, 0, true));
          const cap = new Z.S.Mesh(Z.Geo.sphere(0.065, 8, 6), m.arc); cap.position.set(sx, 1.68, 0); cap.userData.noTierSwap = true; g.add(cap);
        }
        const wires = [];
        for (let i = 0; i < 4; i++) {
          const w = new Z.S.Mesh(Z.Geo.cylinder(0.011, 0.011, 2.26, 6), m.arcOff);
          w.rotation.z = Math.PI / 2; w.position.set(0, 0.35 + i * 0.36, 0);
          w.userData.noTierSwap = true; g.add(w); wires.push(w);
        }
        g.userData.wires = wires;
        break;
      }
      case 'blade': {
        // Armored drive hub + 4 rotating serrated steel chopper blades
        g.add(box(0.75, 0.14, 0.75, m.iron, 0, 0.07, 0, 0, 0, 0, true));
        const hub = new Z.S.Mesh(Z.Geo.cylinder(0.22, 0.26, 0.54, 12), m.sheet); hub.position.y = 0.38; hub.castShadow = true; g.add(hub);
        const rotor = new Z.S.Group(); rotor.position.y = 0.56; g.add(rotor);
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          const bl = box(0.82, 0.035, 0.14, m.spike, Math.cos(a) * 0.44, 0, Math.sin(a) * 0.44, 0, -a, 0, true);
          rotor.add(bl);
        }
        const cap = new Z.S.Mesh(Z.Geo.cylinder(0.14, 0.14, 0.12, 10), m.red); cap.position.y = 0.08; rotor.add(cap);
        g.userData.rotor = rotor;
        break;
      }
      case 'light': {
        g.add(box(0.08, 2.5, 0.08, m.iron, 0, 1.25, 0), box(0.5, 0.05, 0.5, m.iron, 0, 0.03, 0));
        const lamp = box(0.44, 0.32, 0.20, m.sheet, 0, 2.5, -0.1, -0.5, 0, 0); g.add(lamp);
        const glass = box(0.38, 0.25, 0.02, m.lamp, 0, 2.46, -0.21, -0.5, 0, 0, true); g.add(glass);
        g.add(box(0.22, 0.15, 0.14, Z.World.M.crate, 0, 0.12, 0.2));
        break;
      }
      case 'bedroll': {
        // Rolled canvas military sleeping mat + olive wool blanket & pillow
        const padMat = new THREE.MeshStandardMaterial({ map: Z.T.rag, color: new Z.M.Color(0.28, 0.36, 0.24), roughness: 0.92 });
        const pilMat = new THREE.MeshStandardMaterial({ map: Z.T.rag, color: new Z.M.Color(0.76, 0.72, 0.62), roughness: 0.94 });
        g.add(box(0.96, 0.09, 1.92, padMat, 0, 0.045, 0, 0, 0, 0, true));
        g.add(box(0.88, 0.06, 1.35, Z.World.M.fabric || padMat, 0, 0.11, 0.22, 0, 0, 0, true));
        g.add(box(0.68, 0.13, 0.36, pilMat, 0, 0.14, -0.72, 0, 0, 0, true));
        break;
      }
      case 'chest': {
        // Reinforced timber & forged-iron storage chest (7DTD / Valheim / Minecraft style!)
        g.add(box(1.18, 0.52, 0.68, m.plank, 0, 0.26, 0));
        g.add(box(1.22, 0.12, 0.72, m.plank, 0, 0.58, 0));
        for (const sx of [-0.46, 0.46]) g.add(box(0.08, 0.64, 0.74, m.iron, sx, 0.32, 0, 0, 0, 0, true));
        g.add(box(0.14, 0.16, 0.05, m.steel, 0, 0.52, 0.36, 0, 0, 0, true)); // padlock clasp
        break;
      }
      case 'battery': {
        // Tilted photovoltaic solar panel + twin industrial battery banks + green charge LED
        const solarMat = new THREE.MeshStandardMaterial({ color: lc(0x162b4c), roughness: 0.16, metalness: 0.65 });
        g.add(box(1.1, 0.52, 0.72, m.iron, 0, 0.26, 0, 0, 0, 0, true));
        g.add(box(0.14, 0.65, 0.14, m.steel, 0, 0.76, 0, 0, 0, 0, true));
        g.add(box(1.24, 0.06, 0.92, solarMat, 0, 1.15, 0, 0.38, 0, 0, true));
        g.add(box(0.10, 0.06, 0.03, m.green, 0, 0.40, 0.37, 0, 0, 0, true));
        break;
      }
      case 'pswitch': {
        // Industrial breaker pylon with live flip lever & glowing green/red status lamp
        g.add(box(0.16, 1.25, 0.16, m.iron, 0, 0.625, 0, 0, 0, 0, true));
        g.add(box(0.36, 0.44, 0.24, m.sheet, 0, 1.05, 0.05, 0, 0, 0, true));
        const led = box(0.09, 0.09, 0.04, m.green, 0, 1.20, 0.18, 0, 0, 0, true); g.add(led);
        const lever = box(0.05, 0.22, 0.05, m.red, 0.12, 1.02, 0.18, 0.5, 0, 0, true); g.add(lever);
        g.userData.led = led; g.userData.lever = lever;
        break;
      }
      case 'flamejet': {
        // Armored propane fuel tank + pressurized bronze burner manifold + twin igniter nozzles
        g.add(box(0.92, 0.16, 0.92, m.iron, 0, 0.08, 0, 0, 0, 0, true));
        const tank = new Z.S.Mesh(Z.Geo.cylinder(0.24, 0.24, 0.66, 12), new THREE.MeshStandardMaterial({ color: lc(0xa8261a), roughness: 0.42, metalness: 0.4 }));
        tank.position.set(0, 0.46, 0.18); tank.castShadow = true; g.add(tank);
        const noz = new Z.S.Mesh(Z.Geo.cylinder(0.06, 0.08, 0.55, 10), m.steel); noz.rotation.x = Math.PI / 2; noz.position.set(0, 0.62, -0.32); g.add(noz);
        g.add(box(0.06, 0.06, 0.04, m.ember, 0, 0.62, -0.60, 0, 0, 0, true));
        break;
      }
      case 'darttrap': {
        // Twin-barrel pneumatic steel dart box launcher
        g.add(box(0.78, 0.72, 0.84, m.sheet, 0, 0.48, 0, 0, 0, 0, true));
        for (const sx of [-0.16, 0.16]) {
          const bbl = new Z.S.Mesh(Z.Geo.cylinder(0.04, 0.04, 0.46, 8), m.iron); bbl.rotation.x = Math.PI / 2; bbl.position.set(sx, 0.62, -0.48); g.add(bbl);
        }
        g.add(box(0.08, 0.06, 0.03, m.red, 0, 0.78, -0.43, 0, 0, 0, true));
        break;
      }
      case 'drawbridge': {
        // Heavy motorized reinforced steel drawbridge pivoting from back hinge (-Z edge -> +Z span)
        const hinge = new Z.S.Group(); hinge.position.set(0, 0.14, -1.55); g.add(hinge);
        const leaf = box(2.75, 0.22, 3.15, m.sheet, 0, 0, 1.55); hinge.add(leaf);
        for (const sx of [-1.28, 1.28]) hinge.add(box(0.14, 0.36, 3.15, m.iron, sx, 0.14, 1.55, 0, 0, 0, true));
        for (const sx of [-1.42, 1.42]) g.add(box(0.22, 2.55, 0.26, m.iron, sx, 1.28, -1.55, 0, 0, 0, true));
        g.add(box(3.05, 0.22, 0.26, m.iron, 0, 2.55, -1.55, 0, 0, 0, true));
        g.userData.hinge = hinge;
        break;
      }
      case 'forge': {
        // Glowing brick & stone 7DTD Smelting Forge with chimney flue, bellows & molten hearth!
        const brickM = Z.World.M.brick || Z.World.M.rock || m.iron;
        g.add(box(1.24, 0.92, 1.02, brickM, 0, 0.46, 0));
        g.add(box(0.56, 0.98, 0.56, brickM, 0, 1.38, -0.18)); // chimney stack
        g.add(box(0.62, 0.42, 0.12, m.ember, 0, 0.44, 0.48, 0, 0, 0, true)); // glowing molten hearth opening
        g.add(box(0.46, 0.24, 0.28, m.iron, 0.55, 0.12, 0.35, 0, 0, 0, true)); // anvil block
        break;
      }
      case 'chem': {
        // Stainless-steel field Chemistry Station with glowing flasks, condenser coils & reagent rack!
        const flaskG = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.3, 2.6, 1.8), toneMapped: false });
        const flaskA = new THREE.MeshBasicMaterial({ color: new Z.M.Color(2.8, 1.6, 0.3), toneMapped: false });
        g.add(box(1.36, 0.10, 0.78, m.steel, 0, 0.88, 0, 0, 0, 0, true));
        for (const sx of [-0.60, 0.60]) for (const sz of [-0.32, 0.32]) g.add(box(0.08, 0.88, 0.08, m.iron, sx, 0.44, sz, 0, 0, 0, true));
        const f1 = new Z.S.Mesh(Z.Geo.cone(0.11, 0.28, 10), flaskG); f1.position.set(-0.32, 1.06, 0); g.add(f1);
        const f2 = new Z.S.Mesh(Z.Geo.sphere(0.11, 10, 8), flaskA); f2.position.set(0.08, 1.04, 0.08); g.add(f2);
        const f3 = new Z.S.Mesh(Z.Geo.cylinder(0.07, 0.09, 0.26, 10), m.steel); f3.position.set(0.42, 1.06, -0.05); g.add(f3);
        break;
      }
    }
    return g;
  };

  // ---------------------------------------------------------------- placing and removing
  BS.place = (def, x, z, yaw, y, o) => {
    if (def.surv) return Z.Builder.put(def, x, z, yaw, y, o); // the pieces of Survival (builder.js)
    const W = Z.World, g = BS.buildMesh(def);
    const gy = y != null ? y : W.groundAt(x, z, 50);
    g.position.set(x, gy, z); g.rotation.y = yaw; W.scene.add(g);
    const s = {
      def, x, z, y: gy, yaw, hp: def.hp, maxHp: def.hp, tier: def.tier || 0, stability: 1.0, grounded: true,
      powered: false, mesh: g, col: null, floorCol: null, t: 0,
      ammo: def.id === 'turret' ? 300 : 0, fuel: def.id === 'fire' ? 120 : 0, cd: 0, light: null,
    };
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const c = Math.abs(cosY), sn = Math.abs(sinY);
    const hx = (def.w * c + def.d * sn) / 2, hz = (def.w * sn + def.d * c) / 2;
    if (def.walkable) {
      // Walkable foundation / upper floor deck: exact rotated OBB floor slab so diagonal decks have pixel-tight walkable edges & raycasts!
      s.col = { t: 'f', x, z, hx: def.w * 0.5, hz: def.d * 0.5, cos: cosY, sin: sinY, x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y: gy + def.h, y0: gy, y1: gy + def.h, mat: 'wood', struct: s, floor: true };
      W.addCol(s.col);
    } else if (def.block) {
      const sMat = def.id === 'sheet' || def.id === 'efence' || def.id === 'turret' || def.id === 'light' || def.id === 'generator' ? 'metal' : 'wood';
      if (def.id === 'turret' || def.id === 'light') {
        s.col = { t: 'c', x, z, r: Math.max(def.w, def.d) * 0.44, y0: gy, y1: gy + def.h, mat: sMat, struct: s };
      } else {
        // Exact rotated OBB for walls, pillars, storage chests, generators & electric fences at ANY yaw angle!
        s.col = W.makeOBB
          ? W.makeOBB(x, z, def.w, def.d, yaw, gy, gy + def.h, sMat, { struct: s })
          : { t: 'obb', x, z, hx: def.w * 0.5, hz: def.d * 0.5, cos: cosY, sin: sinY, x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y0: gy, y1: gy + def.h, mat: sMat, struct: s };
      }
      if (s.col) W.addCol(s.col);
    }
    if (Z.Zombies && Z.Zombies.invalidateNav) Z.Zombies.invalidateNav();
    if (def.id === 'light') { s.emitter = { x, y: gy + 2.5, z, color: new Z.M.Color(1, 0.92, 0.8), i: 3.4, d: 24, always: true }; W.emitters.push(s.emitter); }
    if (def.id === 'fire') { s.fireSpot = { x, y: gy + 0.2, z, r: 0.65 }; W.fires.push(s.fireSpot); s.emitter = { x, y: gy + 0.6, z, color: new Z.M.Color(1, 0.52, 0.2), i: 2.5, d: 12, flick: 0.5, always: true }; W.emitters.push(s.emitter); }
    if (def.id === 'generator' || def.id === 'battery') { s.emitter = { x, y: gy + 0.95, z, color: new Z.M.Color(0.3, 0.9, 1.0), i: 1.4, d: 8, always: true }; W.emitters.push(s.emitter); }
    if (def.id === 'forge') { s.emitter = { x, y: gy + 0.65, z, color: new Z.M.Color(1.0, 0.42, 0.14), i: 2.8, d: 13, flick: 0.4, always: true }; W.emitters.push(s.emitter); }
    if (def.id === 'pswitch') { s.switchOn = true; }
    if (def.id === 'drawbridge') { s.raised = false; s.bridgeAng = 0; }
    if (def.id === 'chest' && Z.Prog && Z.Prog.Grid) { s.grid = new Z.Prog.Grid(8, 5, [], !!(Z.Game && Z.Game.isSurvival && Z.Game.isSurvival())); }
    if (def.id === 'bedroll') { BS.bedroll = s; }
    BS.list.push(s); if (Z.Builder) Z.Builder.touch();
    if (Z.Structural && !(o && o.load)) {
      Z.Structural.recompute();
      if (!s.grounded && s.stability < 0.32 && Z.Audio && Z.Audio.creak) {
        Z.Audio.creak(g.position);
      }
    }
    Z.Audio && Z.Audio.thud(g.position, 1);
    Z.FX && Z.FX.dirtBurst(g.position, 0.5);
    return s;
  };
  BS.remove = (s, broken) => {
    const W = Z.World;
    if (Z.Builder) { if (s.def.surv || s.grid && s.grid.slots) Z.Builder.gone(s); if (Z.Structural.part) Z.Structural.part(s); }
    W.scene.remove(s.mesh);
    Z.disposeObj && Z.disposeObj(s.mesh);
    if (s.col) W.removeCol(s.col);
    if (s.cols) s.cols.forEach(c => W.removeCol(c));
    if (s.emitter) { const i = W.emitters.indexOf(s.emitter); if (i >= 0) W.emitters.splice(i, 1); }
    if (s.fireSpot) { const i = W.fires.indexOf(s.fireSpot); if (i >= 0) W.fires.splice(i, 1); }
    if (BS.bedroll === s) BS.bedroll = BS.list.find(o => o !== s && (o.def.id === 'bedroll' || o.def.bed)) || null;
    const i = BS.list.indexOf(s); if (i >= 0) BS.list.splice(i, 1); if (Z.Builder) Z.Builder.touch();
    if (broken) {
      if (Z.Structural) Z.Structural.spawnDebris(s);
      if (Z.FX) { Z.FX.dirtBurst(s.mesh.position, 1.2); Z.FX.impact(_v.copy(s.mesh.position).setY(s.y + 0.6), _d.set(0, 1, 0), s.tier >= 3 || s.def.id === 'sheet' ? 'metal' : 'wood', {}); }
    }
    if (Z.Structural) Z.Structural.recompute();
    if (Z.Zombies && Z.Zombies.invalidateNav) Z.Zombies.invalidateNav();
  };
  BS.damage = (s, dmg) => {
    if (!BS.list.includes(s)) return;
    s.hp -= dmg; s.hitT = 0.15; if (s.pools) Z.Builder.redraw(s);
    const matSnd = s.tier >= 3 || s.def.id === 'sheet' || s.def.id === 'turret' || s.def.id === 'generator' ? 'metal' : s.tier >= 1 ? 'concrete' : 'wood';
    Z.Audio && Z.Audio.impact(_v.set(s.x, s.y + 1, s.z), matSnd);
    if (s.hp <= 0) BS.remove(s, true);
  };
  // how far a point is from the face of a structure, and which way that face looks
  const _gap = { d: 0, nx: 0, nz: 0 };
  BS.gap = (p, s) => {
    const dx = p.x - s.x, dz = p.z - s.z, c = Math.cos(s.yaw), n = Math.sin(s.yaw), a = dx * c - dz * n, b = dx * n + dz * c, qa = clamp(a, -s.def.w / 2, s.def.w / 2), qb = clamp(b, -s.def.d / 2, s.def.d / 2), ea = a - qa, eb = b - qb, d = Math.hypot(ea, eb);
    _gap.d = d; const u = d > 1e-4 ? ea / d : 0, v = d > 1e-4 ? eb / d : (b < 0 ? -1 : 1); _gap.nx = u * c + v * n; _gap.nz = -u * n + v * c; return _gap;
  };
  BS.near = (zb) => {
    let best = null, bd = 1e9;
    for (const s of BS.list) {
      if (s.def.surv ? !Z.Builder.stops(s) : !s.def.block) continue;
      const dx = zb.pos.x - s.x, dz = zb.pos.z - s.z;
      const ux = Math.cos(s.yaw), uz = -Math.sin(s.yaw);
      const along = clamp(dx * ux + dz * uz, -s.def.w / 2, s.def.w / 2);
      const d = Math.hypot(dx - ux * along, dz - uz * along) - s.def.d / 2;
      if (d < 0.9 && d < bd && Math.abs(zb.pos.y - s.y) < 1.6) { bd = d; best = s; }
    }
    return best;
  };
  // Valheim Hammer Demolish / Salvage: removes player-built structure and refunds 50% of its materials!
  BS.demolish = (s, game) => {
    if (!s || !BS.list.includes(s)) return false;
    const refunded = [];
    if (game && game.pack && Z.Prog && s.def && s.def.need) {
      for (const [k, n] of Object.entries(s.def.need)) {
        const give = Math.max(1, Math.floor(n * 0.5));
        for (let i = 0; i < give; i++) {
          if (game.pack.place(k)) refunded.push(Z.Prog.ITEMS[k] ? Z.Prog.ITEMS[k].name : k);
        }
      }
    }
    const nm = s.def.name;
    const pt = new Z.M.Vector3(s.x, s.y + 0.5, s.z);
    BS.remove(s, false);
    Z.Audio && Z.Audio.thud && Z.Audio.thud(pt, 0.9);
    Z.FX && Z.FX.dirtBurst && Z.FX.dirtBurst(pt, 0.6);
    if (game && game.msg) game.msg(`Demolished ${nm}${refunded.length ? ' (refunded ' + refunded.join(', ') + ')' : ''}`);
    return true;
  };

  const isWallDef = (d) => !!(d && (d.id === 'plank' || d.id === 'sheet' || d.id === 'efence'));
  const normAng = (a) => { let x = a % (Math.PI * 2); if (x < 0) x += Math.PI * 2; return x; };

  // True Valheim Socket / Edge / Corner / Multi-Story Snap Solver:
  // Returns { x, y, z, yaw, snapped, snapKind }
  BS.snapPos = (def, x, z, yaw, P, aimY, hitStruct) => {
    const W = Z.World;
    const baseY = aimY != null ? aimY : W.groundAt(x, z, P.pos.y + 0.9);
    let sx = x, sz = z, sy = W.groundAt(x, z, Math.max(P.pos.y + 0.9, baseY + 0.4));
    let sYaw = yaw, snapped = false, snapKind = 'Ground';
    let bestScore = 1e9;

    const toLocal = (s, px, pz) => {
      const dx = px - s.x, dz = pz - s.z;
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      return [dx * c - dz * sn, dx * sn + dz * c];
    };
    const toWorld = (s, lx, lz) => {
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      return [s.x + lx * c + lz * sn, s.z - lx * sn + lz * c];
    };

    // 1. FOUNDATION: snap flush edge-to-edge on 2.6m rotated grid of any nearby foundation
    if (def.id === 'foundation') {
      for (const s of BS.list) {
        if (s.def.id !== 'foundation') continue;
        const [lx, lz] = toLocal(s, x, z);
        const d = Math.hypot(lx, lz);
        if (d > 4.2 || d < 0.75) continue;
        const edge = Math.abs(lx) >= Math.abs(lz) ? [Math.sign(lx) * 2.6, 0] : [0, Math.sign(lz) * 2.6];
        const [wx, wz] = toWorld(s, edge[0], edge[1]);
        const score = Math.hypot(wx - x, wz - z) - (hitStruct === s ? 0.55 : 0);
        if (score < bestScore) {
          bestScore = score; sx = wx; sz = wz; sy = s.y; sYaw = s.yaw;
          snapped = true; snapKind = 'Foundation Grid';
        }
      }
      if (!snapped) { sy = W.heightAt ? W.heightAt(sx, sz) : sy; }
      return { x: sx, y: sy, z: sz, yaw: sYaw, snapped, snapKind };
    }

    // 2. WALLS (Plank Barricade, Fortress Wall, Electric Fence):
    //    - Stack vertically atop existing wall
    //    - Snap flush onto any of the 4 edges of a Foundation or Upper Floor (auto-aligns yaw!)
    //    - Snap end-to-end flush beside an existing wall
    if (isWallDef(def)) {
      for (const s of BS.list) {
        if (s.def.walkable) {
          const [lx, lz] = toLocal(s, x, z);
          if (Math.abs(lx) <= 2.05 && Math.abs(lz) <= 2.05) {
            const edges = [
              [0, -1.24, s.yaw],
              [0, 1.24, s.yaw],
              [-1.24, 0, s.yaw + Math.PI / 2],
              [1.24, 0, s.yaw + Math.PI / 2],
            ];
            for (const [ex, ez, eyaw] of edges) {
              const [wx, wz] = toWorld(s, ex, ez);
              const dist3 = Math.hypot(wx - x, wz - z) + Math.abs((s.y + s.def.h) - baseY) * 0.45 - (hitStruct === s ? 0.4 : 0);
              if (dist3 < 1.55 && dist3 < bestScore) {
                bestScore = dist3; sx = wx; sz = wz; sy = s.y + s.def.h; sYaw = eyaw;
                snapped = true; snapKind = s.def.id === 'roof' ? 'Upper Floor Edge' : 'Foundation Edge';
              }
            }
          }
        } else if (isWallDef(s.def)) {
          const [lx, lz] = toLocal(s, x, z);
          const dH = Math.hypot(lx, lz);
          // Stack vertically on top of wall when aiming toward upper half
          if (dH < 1.05 && baseY > s.y + s.def.h * 0.55 && (s.y + s.def.h - P.pos.y) < 4.5) {
            const score = dH * 0.8 - (hitStruct === s ? 0.45 : 0);
            if (score < bestScore) {
              bestScore = score; sx = s.x; sz = s.z; sy = s.y + s.def.h; sYaw = s.yaw;
              snapped = true; snapKind = 'Wall Stack';
            }
          }
          // End-to-end horizontal extension along wall line
          if (Math.abs(lz) < 0.85 && Math.abs(lx) > 1.05 && Math.abs(lx) < 3.4) {
            const [wx, wz] = toWorld(s, Math.sign(lx) * 2.42, 0);
            const score = Math.hypot(wx - x, wz - z) + Math.abs(s.y - baseY) * 0.35;
            if (score < 1.45 && score < bestScore) {
              bestScore = score; sx = wx; sz = wz; sy = s.y; sYaw = s.yaw;
              snapped = true; snapKind = 'Wall Line';
            }
          }
        }
      }
      return { x: sx, y: sy, z: sz, yaw: sYaw, snapped, snapKind };
    }

    // 3. SUPPORT PILLAR: stack atop existing Pillar OR snap onto exact 4 corners / center of any Foundation or Upper Floor!
    if (def.id === 'pillar') {
      for (const s of BS.list) {
        if (s.def.pillar) {
          const d = Math.hypot(x - s.x, z - s.z);
          if (d < 1.05 && (s.y + s.def.h - P.pos.y) < 4.8 && (baseY > s.y + 0.65 || hitStruct === s)) {
            const score = d * 0.65 - (hitStruct === s ? 0.5 : 0);
            if (score < bestScore) {
              bestScore = score; sx = s.x; sz = s.z; sy = s.y + s.def.h; sYaw = s.yaw;
              snapped = true; snapKind = 'Pillar Stack';
            }
          }
        } else if (s.def.walkable) {
          const [lx, lz] = toLocal(s, x, z);
          if (Math.abs(lx) <= 2.0 && Math.abs(lz) <= 2.0) {
            const sockets = [[-1.22, -1.22], [1.22, -1.22], [-1.22, 1.22], [1.22, 1.22], [0, 0]];
            for (const [cx, cz] of sockets) {
              const [wx, wz] = toWorld(s, cx, cz);
              const score = Math.hypot(wx - x, wz - z) + Math.abs((s.y + s.def.h) - baseY) * 0.45 - (hitStruct === s ? 0.35 : 0);
              if (score < 1.35 && score < bestScore) {
                bestScore = score; sx = wx; sz = wz; sy = s.y + s.def.h; sYaw = s.yaw;
                snapped = true; snapKind = (cx === 0 && cz === 0) ? 'Deck Center' : 'Deck Corner';
              }
            }
          }
        }
      }
      return { x: sx, y: sy, z: sz, yaw: sYaw, snapped, snapKind };
    }

    // 4. UPPER FLOOR / ROOF:
    //    - Cantilever edge-to-edge off adjacent Upper Floor (2.6m grid)
    //    - Grid-align flush over the Foundation below when snapping atop a Corner Pillar or Edge Wall!
    if (def.id === 'roof') {
      for (const s of BS.list) {
        if (s.def.id === 'roof') {
          const [lx, lz] = toLocal(s, x, z);
          const d = Math.hypot(lx, lz);
          if (d > 0.9 && d < 4.2) {
            const edge = Math.abs(lx) >= Math.abs(lz) ? [Math.sign(lx) * 2.6, 0] : [0, Math.sign(lz) * 2.6];
            const [wx, wz] = toWorld(s, edge[0], edge[1]);
            const score = Math.hypot(wx - x, wz - z) - (hitStruct === s ? 0.5 : 0);
            if (score < bestScore) {
              bestScore = score; sx = wx; sz = wz; sy = s.y; sYaw = s.yaw;
              snapped = true; snapKind = 'Roof Cantilever';
            }
          }
        } else if (s.def.pillar || isWallDef(s.def)) {
          const d = Math.hypot(x - s.x, z - s.z);
          if (d < 2.65) {
            const topY = s.y + s.def.h;
            // Check if this pillar or wall rests on a Foundation / Upper Floor — align flush to that deck's grid!
            let deck = null, bestDeckD = 2.15;
            for (const dk of BS.list) {
              if (!dk.def.walkable) continue;
              if (Math.abs((dk.y + dk.def.h) - s.y) < 0.35) {
                const dd = Math.hypot(dk.x - s.x, dk.z - s.z);
                if (dd < bestDeckD) { bestDeckD = dd; deck = dk; }
              }
            }
            const candX = deck ? deck.x : s.x;
            const candZ = deck ? deck.z : s.z;
            const candYaw = deck ? deck.yaw : s.yaw;
            const score = Math.hypot(candX - x, candZ - z) * 0.75 + Math.abs(topY - baseY) * 0.25 - (hitStruct === s ? 0.55 : 0);
            if (score < bestScore) {
              bestScore = score; sx = candX; sz = candZ; sy = topY; sYaw = candYaw;
              snapped = true; snapKind = deck ? 'Grid Over Support' : (s.def.pillar ? 'Pillar Top' : 'Wall Top');
            }
          }
        }
      }
      return { x: sx, y: sy, z: sz, yaw: sYaw, snapped, snapKind };
    }

    // 5. UTILITY & DEFENCE PIECES (Turret, Generator, Chest, Bedroll, Campfire, Blade, Floodlight, Spikes, Mine):
    //    Snap cleanly onto any Foundation or Upper Floor surface the player is aiming over!
    for (const s of BS.list) {
      if (!s.def.walkable) continue;
      const [lx, lz] = toLocal(s, x, z);
      if (Math.abs(lx) <= s.def.w * 0.48 && Math.abs(lz) <= s.def.d * 0.48) {
        const deckTop = s.y + s.def.h;
        const score = Math.abs(deckTop - baseY) - (hitStruct === s ? 0.6 : 0);
        if (score < bestScore) {
          bestScore = score; sy = deckTop; snapped = true;
          snapKind = s.def.id === 'roof' ? 'On Upper Floor' : 'On Foundation';
        }
      }
    }
    return { x: sx, y: sy, z: sz, yaw: sYaw, snapped, snapKind };
  };

  // World-only obstacle check (ignores player-built structures & walkable floors so snapping never false-fails!)
  function worldObstacleAt(x, z, rad, y0, h) {
    const W = Z.World;
    if (!W || !W.colsAt) return false;
    const cs = W.colsAt(x, z);
    if (!cs) return false;
    for (const c of cs) {
      if (c.off || c.struct || c.t === 'f' || c.t === 'r') continue;
      if (c.y1 < y0 + 0.15 || c.y0 > y0 + h) continue;
      if (c.t === 'c') {
        if (Math.hypot(x - c.x, z - c.z) < c.r + rad) return true;
      } else if (x > c.x0 - rad && x < c.x1 + rad && z > c.z0 - rad && z < c.z1 + rad) {
        return true;
      }
    }
    return false;
  }

  // Detailed placement check returning { ok, reason } — zero silent rejections, zero self-overlap bugs!
  BS.checkPlace = (def, x, z, yaw, P, yOverride) => {
    const W = Z.World;
    const y = yOverride != null ? yOverride : W.groundAt(x, z, P.pos.y + 0.9);
    const maxDy = (def.elevated || def.pillar) ? 5.4 : 3.4;
    if (Math.abs(y - P.pos.y) > maxDy) return { ok: false, reason: 'Too high or too far away' };
    if (Math.hypot(P.pos.x - x, P.pos.z - z) > 8.2) return { ok: false, reason: 'Out of build reach' };

    // Check against natural terrain obstacles (trees, boulders, buildings, cars) — NOT player structures!
    if (!def.elevated) {
      const n = Math.max(1, Math.ceil(def.w / 0.85));
      for (let i = 0; i <= n; i++) {
        const k = (i / n - 0.5) * def.w * 0.78;
        const px = x + Math.cos(yaw) * k, pz = z - Math.sin(yaw) * k;
        if (worldObstacleAt(px, pz, def.walkable ? 0.14 : 0.12, y + 0.22, Math.min(def.h, 1.4))) {
          return { ok: false, reason: 'Blocked by obstacle' };
        }
      }
    }

    // Don't trap player inside a solid non-walkable wall/turret
    if (def.block && !def.walkable && Math.hypot(P.pos.x - x, P.pos.z - z) < 0.52 && Math.abs(P.pos.y - y) < 1.35) {
      return { ok: false, reason: 'Too close to you' };
    }

    // Role-aware duplicate/overlap guard against existing player-built structures
    const wallNew = isWallDef(def);
    for (const s of BS.list) {
      const horiz = Math.hypot(s.x - x, s.z - z);
      const dy = Math.abs(s.y - y);
      // 1. Deck vs Deck (allow adjacent 2.6m decks & stacked 2.35m upper floors)
      if (def.walkable && s.def.walkable) {
        if (horiz < 2.05 && dy < 0.65) return { ok: false, reason: 'Already a floor here' };
        continue;
      }
      // 2. Deck vs anything else sitting on top of it or supporting it below -> always allowed!
      if (def.walkable || s.def.walkable) continue;
      // 3. Pillar vs Wall -> allowed (pillars sit at wall corners!)
      if ((def.pillar && isWallDef(s.def)) || (wallNew && s.def.pillar)) continue;
      // 4. Pillar vs Pillar (allow vertical stacking, block exact same pillar slot)
      if (def.pillar && s.def.pillar) {
        if (horiz < 0.34 && dy < 1.85) return { ok: false, reason: 'Already a pillar here' };
        continue;
      }
      // 5. Wall vs Wall (allow perpendicular 90-degree corners & vertical stacking, block duplicate parallel wall)
      if (wallNew && isWallDef(s.def)) {
        const da = Math.abs(Math.sin(normAng(yaw - s.yaw)));
        if (da < 0.25 && horiz < 1.05 && dy < 1.15) return { ok: false, reason: 'Already a wall here' };
        continue;
      }
      // 6. General utility/trap/defense collision
      const minSep = (def.trap && s.def.trap) ? 0.72 : 0.45;
      if (horiz < minSep && dy < 0.75) return { ok: false, reason: `Overlaps ${s.def.name}` };
    }
    return { ok: true, reason: '' };
  };
  BS.canPlace = (def, x, z, yaw, P, yOverride) => BS.checkPlace(def, x, z, yaw, P, yOverride).ok;

  // ---------------------------------------------------------------- per frame: traps, turrets, blades, electric fence, generators
  BS.update = (dt, game, t) => {
    const ZM = Z.Zombies, PH = Z.Physics, m = mats();
    if (Z.Structural) Z.Structural.update(dt);
    let nearFire = false; if (Z.Builder && game && game.isSurvival && game.isSurvival()) Z.Builder.update(dt, t); if (Z.Harvest && game && game.P) Z.Harvest.update(dt, game.P);
    for (let i = BS.list.length - 1; i >= 0; i--) {
      const s = BS.list[i];
      if (s.def.comfort && s.def.surv && s.fuel > 0 && game && game.P && Math.hypot(game.P.pos.x - s.x, game.P.pos.z - s.z) < 6.5) nearFire = true;
      if (s.pools) { if (s.hitT > 0) s.hitT -= dt; continue; }
      if (s.hitT > 0) { s.hitT -= dt; s.mesh.position.x = s.x + (Math.random() - 0.5) * 0.04; } else s.mesh.position.x = s.x;
      const id = s.def.id;

      // Generator subtle vibration & exhaust puffs
      if (id === 'generator') {
        s.mesh.position.y = s.y + Math.sin(t * 48) * 0.004;
        if (Math.random() < dt * 4 && Z.FX && Z.FX.muzzleSmoke) {
          Z.FX.muzzleSmoke(_v.set(s.x + 0.3, s.y + 1.15, s.z - 0.18), _d.set(0, 1, 0));
        }
      }

      // Campfire comfort aura check for player
      if (id === 'fire' && game && game.P && Math.hypot(game.P.pos.x - s.x, game.P.pos.z - s.z) < 6.5) {
        nearFire = true;
      }

      // Electric Fence high-voltage arc & shock
      if (id === 'efence') {
        const wires = s.mesh.userData.wires;
        if (wires) {
          const wMat = s.powered ? m.arc : m.arcOff;
          for (const w of wires) if (w.material !== wMat) w.material = wMat;
        }
        const ux = Math.cos(s.yaw), uz = -Math.sin(s.yaw);
        if (s.powered && Math.random() < dt * 2.4 && Z.FX && Z.FX.electricArc) {
          const h = 0.4 + Math.random() * 1.1;
          Z.FX.electricArc(_vA.set(s.x - ux * 1.1, s.y + h, s.z - uz * 1.1), _vB.set(s.x + ux * 1.1, s.y + h, s.z + uz * 1.1));
        }
        const dps = s.powered ? 92 : 24;
        for (const zb of ZM.list) {
          if (!zb.alive || zb.rise > 0) continue;
          const dx = zb.pos.x - s.x, dz = zb.pos.z - s.z;
          const a = dx * ux + dz * uz, b = -dx * uz + dz * ux;
          if (Math.abs(a) < s.def.w * 0.55 && Math.abs(b) < 0.72 && Math.abs(zb.pos.y - s.y) < 1.5) {
            game.damageZombie(zb, dps * dt, null, 'trap');
            zb.slow = Math.max(zb.slow || 0, s.powered ? 0.78 : 0.35);
            if (Math.random() < dt * (s.powered ? 10 : 2)) {
              Z.FX && Z.FX.sparkle && Z.FX.sparkle(_v.copy(zb.pos).setY(zb.pos.y + 1.0), _arcCol, 4);
              Z.Audio && Z.Audio.electric && Z.Audio.electric(_v.set(s.x, s.y + 1, s.z));
            }
          }
        }
      }

      // Spinning Blade Trap rotor animation & slicing
      if (id === 'blade') {
        const spin = s.powered ? 18 : 6.5;
        if (s.mesh.userData.rotor) s.mesh.userData.rotor.rotation.y += dt * spin;
        const dps = s.powered ? 145 : 55;
        for (const zb of ZM.list) {
          if (!zb.alive || zb.rise > 0) continue;
          const d = Math.hypot(zb.pos.x - s.x, zb.pos.z - s.z);
          if (d < 1.05 && Math.abs(zb.pos.y - s.y) < 1.2) {
            game.damageZombie(zb, dps * dt, null, 'trap');
            zb.slow = Math.max(zb.slow || 0, 0.55);
            s.hp -= dt * 5;
            if (Math.random() < dt * 7) {
              Z.FX && Z.FX.blood(_v.copy(zb.pos).setY(zb.pos.y + 0.6), _d.set(0, 1, 0), 0.75);
              Z.FX && Z.FX.sparkle && Z.FX.sparkle(_v.set(s.x, s.y + 0.58, s.z), _bladeCol, 2);
            }
          }
        }
        if (s.hp <= 0) { BS.remove(s, true); continue; }
      }

      if (s.def.trap && id !== 'blade') {
        const ux = Math.cos(s.yaw), uz = -Math.sin(s.yaw);
        for (const zb of ZM.list) {
          if (!zb.alive || zb.rise > 0) continue;
          const dx = zb.pos.x - s.x, dz = zb.pos.z - s.z;
          const a = dx * ux + dz * uz, b = -dx * uz + dz * ux;
          if (Math.abs(a) > s.def.w / 2 + 0.2 || Math.abs(b) > s.def.d / 2 + 0.2 || Math.abs(zb.pos.y - s.y) > 1) continue;
          if (id === 'spikes') { game.damageZombie(zb, 55 * dt, null, 'trap'); zb.slow = 0.6; s.hp -= dt * 4; if (Math.random() < dt * 4) Z.FX.blood(_v.copy(zb.pos).setY(zb.pos.y + 0.3), _d.set(0, 1, 0), 0.4); }
          else if (id === 'fire') { if (zb.burn <= 0) Z.Audio.scream && Math.random() < 0.3 && Z.Audio.scream(zb.pos); zb.burn = Math.max(zb.burn, 4); zb.slow = 0.3; }
          else if (id === 'mine') { s.hp = 0; PH.explode(_v.set(s.x, s.y + 0.3, s.z), 5 * (game.mods.blastRadius || 1), 300 * (game.mods.blastMul || 1), { src: 'mine' }); break; }
        }
        if (id === 'fire') { s.fuel -= dt; if (Math.random() < dt * 14) Z.FX.fireBurst(_v.set(s.x + (Math.random() - 0.5) * 0.8, s.y + 0.15, s.z + (Math.random() - 0.5) * 0.8), 1); if (s.fuel <= 0) s.hp = 0; }
        if (s.hp <= 0) { BS.remove(s, id !== 'mine'); continue; }
      }

      if (id === 'turret' && s.ammo > 0) {
        if (s.mesh.userData.eye) s.mesh.userData.eye.material = s.powered ? m.green : m.red;
        s.cd -= dt; s.scan = (s.scan || 0) - dt;
        if (s.scan <= 0) {
          s.scan = 0.22; s.target = null; let bd = s.powered ? 28 : 24;
          const eye = _v.set(s.x, s.y + 0.9, s.z);
          for (const zb of ZM.list) {
            if (!zb.alive || zb.rise > 0.5) continue;
            const d = Math.hypot(zb.pos.x - s.x, zb.pos.z - s.z); if (d > bd) continue;
            _d.set(zb.pos.x - eye.x, zb.pos.y + zb.dims.H * 0.6 - eye.y, zb.pos.z - eye.z); const L = _d.length(); _d.divideScalar(L);
            const h = Z.World.ray(eye, _d, L - 0.4); if (h && !(h.col && h.col.struct)) continue;
            bd = d; s.target = zb;
          }
        }
        const head = s.mesh.userData.head;
        if (s.target && s.target.alive) {
          const zb = s.target, want = Math.atan2(-(zb.pos.x - s.x), -(zb.pos.z - s.z)) - s.yaw;
          head.rotation.y += Z.angDiff(head.rotation.y, want) * Math.min(1, dt * (s.powered ? 13 : 10));
          if (s.cd <= 0 && Math.abs(Z.angDiff(head.rotation.y, want)) < 0.15) {
            s.cd = s.powered ? 0.15 : 0.2; s.ammo--;
            const mz = s.mesh.userData.muzzle.getWorldPosition(_vA);
            const dir = _vB.set(zb.pos.x - mz.x, zb.pos.y + zb.dims.H * 0.55 - mz.y, zb.pos.z - mz.z).normalize();
            dir.x += (Math.random() - 0.5) * 0.025; dir.y += (Math.random() - 0.5) * 0.025; dir.normalize();
            PH.fire(mz, dir, BS.turretGun, { tracer: true, turret: true });
            Z.FX.muzzleSmoke(mz, dir); Z.FX.impact && Z.FX.sparkle(mz, BS.flashCol, 2);
            Z.Audio.gunshot(BS.turretGun.def, mz, 0);
            game.noise = Math.max(game.noise, 0.5);
          }
        } else head.rotation.y += dt * 0.6 * Math.sin(t * 0.4 + s.x);
      }

      if (id === 'light') {
        if (s.emitter) { s.emitter.i = s.powered ? 4.8 : 3.2; s.emitter.d = s.powered ? 30 : 22; }
        const rad = s.powered ? 12 : 9;
        for (const zb of ZM.list) if (zb.alive && Math.hypot(zb.pos.x - s.x, zb.pos.z - s.z) < rad) zb.slow = Math.max(zb.slow, s.powered ? 0.32 : 0.2);
      }

      // Pillar 4: Power Switch visual indicator + Flame Jet Trap + Dart Launcher + Motorized Drawbridge!
      if (id === 'pswitch') {
        if (s.mesh.userData.led) s.mesh.userData.led.material = s.switchOn !== false ? m.green : m.red;
        if (s.mesh.userData.lever) s.mesh.userData.lever.rotation.x = s.switchOn !== false ? 0.5 : -0.5;
      }
      if (id === 'flamejet') {
        s.cd -= dt;
        const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
        let hasTarget = false;
        for (const zb of ZM.list) {
          if (!zb.alive || zb.rise > 0) continue;
          const dx = zb.pos.x - s.x, dz = zb.pos.z - s.z;
          const along = dx * fx + dz * fz, side = Math.abs(-dx * fz + dz * fx);
          if (along > 0.2 && along < 5.4 && side < 1.35 && Math.abs(zb.pos.y - s.y) < 1.8) {
            hasTarget = true;
            game.damageZombie(zb, (s.powered ? 135 : 48) * dt, null, 'fire');
            zb.burn = Math.max(zb.burn || 0, 5.5);
          }
        }
        if (hasTarget && s.cd <= 0 && Z.FX && Z.FX.fireBurst) {
          s.cd = 0.08;
          for (let fk = 1; fk <= 4; fk++) Z.FX.fireBurst(_v.set(s.x + fx * fk * 1.15, s.y + 0.62, s.z + fz * fk * 1.15), s.powered ? 1.5 : 0.8);
          if (Math.random() < 0.25 && Z.Audio && Z.Audio.impact) Z.Audio.impact(_v.set(s.x, s.y + 0.6, s.z), 'fire');
        }
      }
      if (id === 'darttrap') {
        s.cd -= dt;
        const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
        if (s.cd <= 0) {
          let best = null, bd = 11.5;
          for (const zb of ZM.list) {
            if (!zb.alive || zb.rise > 0) continue;
            const dx = zb.pos.x - s.x, dz = zb.pos.z - s.z;
            const along = dx * fx + dz * fz, side = Math.abs(-dx * fz + dz * fx);
            if (along > 0.3 && along < bd && side < 0.95 && Math.abs(zb.pos.y - s.y) < 1.6) { bd = along; best = zb; }
          }
          if (best) {
            s.cd = s.powered ? 0.16 : 0.34;
            const org = _vA.set(s.x + fx * 0.55, s.y + 0.65, s.z + fz * 0.55);
            const dir = _vB.set(fx, 0, fz);
            PH.fire(org, dir, s.powered ? BS.dartGunPow : BS.dartGunLow, { tracer: true, turret: true });
            Z.Audio && Z.Audio.impact && Z.Audio.impact(org, 'metal');
          }
        }
      }
      if (id === 'drawbridge') {
        const wantAng = s.raised ? -Math.PI * 0.47 : 0;
        s.bridgeAng = Z.damp(s.bridgeAng || 0, wantAng, 5.5, dt);
        if (s.mesh.userData.hinge) s.mesh.userData.hinge.rotation.x = s.bridgeAng;
        if (s.col) {
          s.col.t = s.raised ? 'obb' : 'f';
          s.col.y1 = s.raised ? s.y + 3.0 : s.y + s.def.h;
        }
      }
      if (id === 'forge' && Math.random() < dt * 6 && Z.FX && Z.FX.fireBurst) {
        Z.FX.fireBurst(_v.set(s.x, s.y + 0.48, s.z + 0.42), 0.45);
      }
    }
    if (game) game.comfort = nearFire;
  };
  const _vA = new Z.M.Vector3(), _vB = new Z.M.Vector3();
  const _arcCol = new Z.M.Color(0.4, 0.85, 1.0), _bladeCol = new Z.M.Color(1, 0.8, 0.3);
  BS.flashCol = new Z.M.Color(1, 0.7, 0.3);
  BS.init = () => {
    const def = Z.Guns.byClass.lmg[0];
    BS.turretGun = { turret: true, def, vel: 700, dmg: 26, pen: 0.85, range: 44, dropMul: 1, force: 26, minFall: 0.5, kind: 'bullet' };
    BS.dartGunPow = { def, vel: 120, dmg: 58, pen: 1.5, range: 14, dropMul: 0.2, force: 18, minFall: 0.7, kind: 'bullet' };
    BS.dartGunLow = { def, vel: 120, dmg: 34, pen: 1.5, range: 14, dropMul: 0.2, force: 18, minFall: 0.7, kind: 'bullet' };
  };
  BS.clear = () => {
    for (const s of BS.list.slice()) BS.remove(s);
    BS.bedroll = null; if (Z.Builder) Z.Builder.clear(); if (Z.Harvest) Z.Harvest.clear();
    if (Z.Structural) Z.Structural.clear();
  };
})();
