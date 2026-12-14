// The game: renderer and post effects, the player (full body, movement, shooting), the time-based run
// (spawner, events, bosses, day and night, weather), points, perks, boons, survival needs, building,
// extraction and the end-of-run summary. Menus and the HUD live in ui.js.
(() => {
  const Z = window.Z;
  const { clamp, lerp, damp, smooth, angDiff } = Z;
  const G = (Z.Game = {});
  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3(), _v3 = new Z.M.Vector3(), _q = new Z.M.Quaternion();

  // ---------------------------------------------------------------- quality presets
  const QUALITY = {
    low: { scale: 0.75, shadow: 1024, grass: 0.45, lights: 5, terrainSeg: 40, corpses: 10, bloom: false, maxZ: 28, shadows: true },
    medium: { scale: 1.0, shadow: 1536, grass: 0.78, lights: 7, terrainSeg: 52, corpses: 16, bloom: true, maxZ: 38, shadows: true },
    high: { scale: 1.0, shadow: 2048, grass: 1.0, lights: 9, terrainSeg: 64, corpses: 22, bloom: true, maxZ: 48, shadows: true },
  };
  G.QUALITY = QUALITY;

  // ---------------------------------------------------------------- state
  const P = (G.P = { pos: new Z.M.Vector3(), vel: new Z.M.Vector3(), yaw: 0, pitch: 0, onGround: true, crouch: 0, crouchWant: false, lean: 0, stamina: 100, hp: 100, maxHp: 100, dead: false, h: 1.75, bob: 0, bobPhase: 0, landDip: 0, hunger: 100, thirst: 100, temp: 37.0, infect: 0, slideT: 0, slideDir: new Z.M.Vector3(), bleed: 0, leg: false, lastHurt: -99, vault: null, sprinting: false, radius: 0.32, recoilP: 0, recoilY: 0, exhausted: false });
  G.points = 0; G.perks = new Set(); G.perkSlots = 4; G.mods = null; G.grenades = 2; G.maxGrenades = 2; G.fireGrens = 0;
  G.guns = [null, null, null]; G.slot = 0; G.meleeTool = 'axe'; G.noise = 0; G.zombieSpeedMul = 1; G.zombieDmgMul = 1; G.flashlight = false; G.comfort = false;
  G.activeRuleset = 'survival';
  // Landing grace: the first moments of a run stay calm so the player can get their bearings.
  // Survival: 2 minutes after touchdown; Arcade: 45 seconds. Both spawners (director and ecosystem hordes) respect it.
  G.GRACE = { survival: 120, arcade: 45 };
  G.inGrace = () => !!(R && G.state === 'play' && R.t < (G.isSurvival() ? G.GRACE.survival : G.GRACE.arcade));
  G.isSurvival = () => (R && R.mode ? R.mode.ruleset === 'survival' : G.activeRuleset === 'survival');
  G.state = 'boot'; // boot, title, loading, play, paused, menu, over
  let R = null; // the current run
  let renderer, scene, camera, composer, bloom, gradePass, vm, body, clock, T;
  const keys = {}, mouse = { l: false, r: false, dx: 0, dy: 0, lPressed: false };
  let shakeAmt = 0, hitmarkT = 0, hitmarkKill = false, fireCd = 0, burstLeft = 0, reloadT = 0, reloadPhase = null, cycleT = 0, swapT = 0, meleeT = 0, meleeCd = 0, holdT = 0, holdTarget = null, adsHeld = false, lastFootT = 0, footPhase = 0, navT = 0, hudT = 0;
  const rockets = [];
  G.rockets = rockets;

  // ---------------------------------------------------------------- boot
  G.boot = async (opts = {}) => {
    G.save = Z.Prog.load();
    Z.Prog.registerGuns(); Z.Attach.register();
    Z.playerLook = G.save.look;
    const qName = opts.quality || (G.save.settings.quality === 'auto' ? 'medium' : G.save.settings.quality);
    G.qName = qName; Z.quality = Object.assign({}, QUALITY[qName]);
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * Z.quality.scale);
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.domElement.id = 'gl';
    document.body.prepend(renderer.domElement);
    G.renderer = renderer;
    scene = new Z.S.Scene(); scene.fog = new Z.S.FogExp2(0x000000, 0.02);
    camera = new Z.S.PerspectiveCamera(G.save.settings.fov || 80, innerWidth / innerHeight, 0.03, 650);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    G.scene = scene; G.camera = camera;
    G.onProgress && G.onProgress('Painting textures', 0.1);
    T = await Z.buildTextures();
    G.onProgress && G.onProgress('Building the world', 0.6);
    await new Promise(r => setTimeout(r, 0));
    Z.World.buildStatic(scene, T, Z.quality);
    scene.environment = Z.makeEnv(renderer);
    Z.Zombies.init(scene, T); Z.FX.init(scene, camera); Z.Base.init();
    vm = new Z.Guns.Viewmodel(scene, camera);
    // post: our own chain (js/post.js): bloom and a grade (contrast, vignette, grain, damage and low-health colour)
    composer = new Z.Post(renderer, scene, camera, { bloom: Z.quality.bloom, strength: 0.32, radius: 0.55, threshold: 0.92 });
    gradePass = composer.grade; bloom = composer;
    G.post = composer; G.renderer = renderer; G.cam = camera;
    if (Z.Settings) Z.Settings.apply();
    // the survivor's own body for looking down
    G.rebuildBody();
    clock = new Z.M.Clock();
    addEventListener('resize', onResize);
    bindInput();
    G.state = 'title';
    // a world behind the title menu
    G.newWorld((Math.random() * 1e9) | 0, true);
    requestAnimationFrame(frame);
    G.onProgress && G.onProgress('Ready', 1);
  };
  // the survivor's own body (seen when looking down); rebuilt when the character look changes
  G.rebuildBody = () => {
    if (body) { scene.remove(body.mesh); body.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.skeleton) o.skeleton.dispose(); }); }
    Z.playerLook = G.save.look;
    body = Z.Zombies.build('player', 4242);
    body.mesh.traverse(o => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = true; } });
    const B = Z.Zombies.B;
    for (const bi of [B.neck, B.head, B.jaw, B.lUA, B.rUA]) body.bones[bi].scale.setScalar(0.0001);
    scene.add(body.mesh);
  };
  function onResize() {
    renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  }
  G.setQualityScale = (s) => { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * s); composer.setSize(innerWidth, innerHeight); };

  // ---------------------------------------------------------------- world and run setup
  G.newWorld = (seed, preview) => {
    const W = Z.World;
    Z.Zombies.clear(); Z.Physics.clear(); Z.FX.clear(); Z.Stations.clear(); Z.Base.clear();
    Z.Destruct && Z.Destruct.clear(); Z.Vehicles && Z.Vehicles.clear(); Z.POIs && Z.POIs.clear(); Z.Heli && Z.Heli.clear(); Z.NPCs && Z.NPCs.clear();
    Z.Eco && Z.Eco.reset && Z.Eco.reset(); Z.Nemesis && Z.Nemesis.reset && Z.Nemesis.reset();
    if (preview) G.activeRuleset = G.getMode().ruleset || 'survival';
    for (const r of rockets) scene.remove(r.m); rockets.length = 0;
    W.reset(seed); Z.Zombies && Z.Zombies.resetNavCache && Z.Zombies.resetNavCache();
    const th = W.makeTheme(seed); W.applyTheme(th);
    G.theme = th;
    let n = 0; while (W.stream(0, 0, 1) > 0 && n < 40) n++;
    G.tod = th.startTod;
    G.preview = !!preview;
    return th;
  };
  // a free spot near (x,z) where the player fits
  function freeSpot(x, z) {
    const W = Z.World;
    for (let r = 0; r < 30; r += 0.7) for (let a = 0; a < 6.28; a += 0.5) {
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = W.groundAt(px, pz);
      if (!W.blocked(px, pz, 0.5, y, 1.8) && !W.buildingAt(px, pz)) return [px, pz];
    }
    return [x, z];
  }
  G.startRun = (opts = {}) => {
    const mode = opts.mode || G.getMode();
    G.activeRuleset = mode.ruleset || 'survival';
    const surv = G.activeRuleset === 'survival';
    const seed = (Z.UI && Z.UI._forceSeed) || opts.seed || ((Math.random() * 1e9) | 0); // tests can pin the seed (it wins over the hub pick)
    const th = G.newWorld(seed);
    const PR = Z.Prog, sv = G.save;
    R = G.run = {
      seed, theme: th, t: 0, tree: PR.newRunTree(), boons: [], kills: 0, heads: 0, earned: 0, bossesKilled: 0,
      pendingBoons: 0, nextEvent: surv ? 160 + Math.random() * 60 : 60 + Math.random() * 30, event: null, eventT: 0, nextBoss: surv ? 520 : 270, boss: null,
      spawnT: 0, hordeT: surv ? 75 : 40, weatherT: 0, weatherIdx: 0, weather: th.weather, wx: { rain: 0, snow: 0, ash: 0, storm: 0, fog: th.fog, cover: 0.3, wind: 0.3 },
      extract: null, nextExtract: 140, extracted: false, power: {}, titheN: 0, lastStandUsed: false, kingpinT: 120, blood: 0, msgs: [], rushT: 0,
      lootValue: 0, structuresBuilt: 0, deaths: 0, spawnPos: null, autosaveT: 90,
      mode, pace: { phase: 'calm', t: surv ? 70 : 45, len: surv ? 70 : 45, int: 0, high: 0 }, attn: 0, attnT: 30, te: 0, base: null, baseT: 0, day: 1, nightN: 0, bloodTonight: false, lastTod: null,
    };
    if (opts.saveSlot != null) {
      G.activeSaveSlot = opts.saveSlot;
    } else if (surv && PR.listSurvivalSaves) {
      const empty = PR.listSurvivalSaves().findIndex(s => !s);
      G.activeSaveSlot = empty >= 0 ? empty : 0;
    } else {
      G.activeSaveSlot = 0;
    }
    // the backpack and what the hideout gives at the start
    const up = sv.up || {};
    const [pw, ph] = PR.packSize(up.pack || 0);
    G.pack = new PR.Grid(pw, ph);
    const kit = up.kit || 0;
    const lo = sv.loadout || (sv.loadout = { primary: null, side: null, pack: [], box: [] });
    G.scav = !!opts.scav;
    G.box = new PR.Grid(2, 2, G.scav ? [] : lo.box.map(it => Object.assign({}, it)));
    // what you packed in the hideout comes with you (not found in raid)
    if (!G.scav) for (const it of lo.pack) { const n = G.pack.place(it.id); if (n) { const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); n.fir = false; } }
    // a free ration + starter construction bundle (Survival drops you as a soldier with basic field gear!)
    const starterItems = surv
      ? ['water', 'cans', 'bandage', 'planks', 'planks', 'nails', 'scrap', 'scrap', 'cloth', 'cloth']
      : ['planks', 'planks', 'planks', 'nails', 'nails', 'stone', 'stone', 'scrap', 'scrap', 'scrap', 'wire', 'water', 'cans', 'bandage'];
    for (const id of starterItems) G.pack.place(id);
    if (kit >= 1) G.pack.place('pills');
    if (kit >= 2) G.pack.place('medkit');
    G.perks = new Set(); G.guns = [null, null, null]; G.slot = 0; G.dropped = [];
    recomputeMods();
    const m = G.mods;
    G.points = surv ? 0 : (500 + m.startPoints + (up.points || 0) * 500);
    G.credits = 0; // 7DTD Survival currency earned strictly via Outbreak Quests, Bounties & Trader sales!
    G.grenades = G.maxGrenades = surv ? 1 : m.grenadeMax; G.fireGrens = 0;
    const mkFromItem = (it) => { const w = Z.Guns.make(PR.ITEMS[it.id].gun, it.tier || 0); w.att = Object.assign({}, it.att || {}); w.insured = !!it.insured; w.fromStash = true; w.fir = !!it.fir; if (it.broken) w.broken = true; Z.Attach.apply(w); return w; };
    if (G.scav) {
      const pool = Z.Guns.DEFS.filter(d => d.rarity <= 1);
      const w = Z.Guns.make(pool[(Math.random() * pool.length) | 0].id); w.fromStash = true;
      for (const sl of ['optic', 'muzzle', 'laser']) if (Math.random() < 0.35) { const a = Z.Attach.LIST.filter(a => a.slot === sl && a.rare === 0 && Z.Attach.fits(a, w.def)); if (a.length) w.att[sl] = a[0].id; }
      Z.Attach.apply(w); G.giveGun(w, true);
    } else if (surv) {
      // Soldier helicopter drop-off: deploy with ONE standard firearm & limited field ammo
      const chosen = lo.primary || lo.side;
      if (chosen) { const w = mkFromItem(chosen); G.giveGun(w, true); w.reserve = Math.min(w.reserve, w.magSize * 2); }
      else { const w = Z.Guns.make('tallow-9', 0); w.fromStash = true; G.giveGun(w, true); w.reserve = w.magSize * 2; }
    } else {
      if (lo.side) G.giveGun(mkFromItem(lo.side), true);
      if (lo.primary) G.giveGun(mkFromItem(lo.primary), true);
      if (!lo.side && !lo.primary) {
        const startId = (sv.start && Z.Guns.byId[sv.start]) ? sv.start : 'tallow-9';
        const w = Z.Guns.make(startId, m.startForged ? 1 : 0); w.fromStash = true; G.giveGun(w, true);
      }
    }
    if (!G.scav) { lo.primary = lo.side = null; lo.pack = []; lo.box = []; } // the gear is now in the raid
    if (!surv) {
      if (m.startLazarus) G.perks.add('lazarus');
      if (m.startFleet) G.perks.add('fleetfoot');
      if (m.startPerk) G.perks.add(Z.Stations.PERKS[(Math.random() * 8) | 0].id);
    }
    // the player
    const [sx, sz] = freeSpot(0, 0);
    const sy = Z.World.groundAt(sx, sz);
    R.spawnPos = { x: sx, y: sy, z: sz };
    P.pos.set(sx, sy, sz); P.vel.set(0, 0, 0); P.yaw = Math.random() * 6.28; P.pitch = 0;
    P.hp = P.maxHp = 100 + m.hpBonus; P.stamina = 100; P.dead = false; P.crouch = 0; P.lean = 0; P.hunger = 85; P.thirst = 80; P.temp = 37.0; P.infect = 0; P.slideT = 0; P.bleed = 0; P.leg = false; P.lastHurt = -99; P.vault = null; P.recoilP = P.recoilY = 0;
    G.flashlight = false; G.comfort = false; if (Z.Structural) Z.Structural.showOverlay = false;
    reloadT = 0; cycleT = 0; fireCd = 0; meleeT = 0;
    G.state = 'play';
    G.preview = false;
    Z.Audio.init(); Z.Audio.setVolume(sv.settings.vol, sv.settings.music);
    sv.stats.runs++; Z.Prog.save();
    setupExfils();
    if (Z.Campaign) Z.Campaign.reset(surv);
    if (Z.Map) Z.Map.clearWaypoints();
    if (surv) {
      // Morning helicopter insertion (06:30 dawn) so the Trader Outpost is open on Day 1!
      G.tod = 0.27;
      initSurvivalQuests();
      refreshTraderStock();
      if (Z.Heli && !opts.skipHeli) {
        Z.Heli.startDrop(sx, sz, Math.random() * 6.28, () => {
          R.spawnPos = { x: P.pos.x, y: P.pos.y, z: P.pos.z };
          G.banner('PROJECT HELIOS: DEPLOYED', 'Investigate the Bio-Lab SW (-40, -40) · Press [P] for Tactical Map', 4.2);
          G.msg('Scavenge guns & loot, harvest [V], rescue Cpl. Vance NW, open Tactical Map [P], survive Night ' + mode.bloodEvery + ' Blood Moon!');
          if (Z.Campaign) Z.Campaign.startIntro();
          G.saveSurvival(G.activeSaveSlot || 0, true);
        });
        G.banner('HELICOPTER INSERTION', 'SOLDIER DEPLOYMENT · Press Space to fast-drop', 3.4);
      } else {
        G.banner(th.name, `SURVIVAL · ${weatherName(th.weather)} · 06:30`, 4);
        if (Z.Campaign) Z.Campaign.startIntro();
      }
    } else {
      G.banner(th.name, `ARCADE · ${weatherName(th.weather)} · ${timeName(G.tod)}`, 4);
      G.msg('Arcade Mode: buy wall guns & perks, spin caches, build defences [B], and reach an exfil.');
    }
    G.onRunStart && G.onRunStart();
  };
  const weatherName = (w) => ({ clear: 'Clear skies', fog: 'Fog', rain: 'Rain', storm: 'Thunderstorm', ash: 'Ashfall', snow: 'Snow' }[w] || w);
  const timeName = (t) => t < 0.2 || t > 0.85 ? 'Night' : t < 0.32 ? 'Dawn' : t < 0.68 ? 'Day' : 'Dusk';
  G.timeClock24 = () => {
    const mins = Math.floor(((G.tod || 0) % 1) * 24 * 60);
    const hh = Math.floor(mins / 60) % 24, mm = mins % 60;
    return `${hh < 10 ? '0' : ''}${hh}:${mm < 10 ? '0' : ''}${mm}`;
  };

  // ---------------------------------------------------------------- Survival Save / Load & 7DTD Respawn System
  G.saveSurvival = (slotIdx = G.activeSaveSlot || 0, silent = false) => {
    if (!R || !G.isSurvival()) return { ok: false, reason: 'Not in Survival Mode' };
    const PR = Z.Prog;
    const idx = Math.max(0, Math.min((PR.SURV_SLOTS || 3) - 1, slotIdx | 0));
    G.activeSaveSlot = idx;
    const structures = (Z.Base && Z.Base.list || []).map(s => ({
      id: s.def.id, x: s.x, y: s.y, z: s.z, yaw: s.yaw,
      hp: Math.round(s.hp), maxHp: Math.round(s.maxHp), tier: s.tier || 0,
      ammo: s.ammo || 0, fuel: s.fuel || 0,
      isBedroll: Z.Base.bedroll === s,
      chestItems: s.grid ? s.grid.items.map(it => Object.assign({}, it)) : null,
    }));
    const guns = G.guns.map(w => w ? {
      id: w.base.id, tier: w.tier || 0, mag: w.mag, reserve: Math.floor(w.reserve || 0),
      att: Object.assign({}, w.att || {}), broken: !!w.broken, fir: !!w.fir, insured: !!w.insured,
    } : null);
    const snap = {
      v: 1,
      savedAt: Date.now(),
      seed: R.seed,
      regionName: G.theme ? G.theme.name : 'Survival Zone',
      mode: Object.assign({}, R.mode),
      day: R.day || 1,
      nightN: R.nightN || 0,
      bloodTonight: !!R.bloodTonight,
      tod: G.tod || 0.27,
      clock: G.timeClock24 ? G.timeClock24() : '06:30',
      t: R.t || 0,
      weather: R.weather || 'clear',
      weatherIdx: R.weatherIdx || 0,
      kills: R.kills || 0,
      heads: R.heads || 0,
      deaths: R.deaths || 0,
      bossesKilled: R.bossesKilled || 0,
      structuresBuilt: R.structuresBuilt || 0,
      credits: G.credits || 0,
      grenades: G.grenades || 0,
      fireGrens: G.fireGrens || 0,
      flashlight: !!G.flashlight,
      spawnPos: R.spawnPos ? Object.assign({}, R.spawnPos) : { x: P.pos.x, y: P.pos.y, z: P.pos.z },
      hasBedroll: !!(Z.Base && Z.Base.bedroll && Z.Base.list.includes(Z.Base.bedroll)),
      player: {
        x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch,
        hp: P.dead ? Math.round(P.maxHp * 0.75) : P.hp, maxHp: P.maxHp,
        stamina: P.stamina, hunger: P.hunger, thirst: P.thirst,
        temp: P.temp, infect: P.infect || 0, bleed: P.bleed || 0, leg: !!P.leg,
      },
      tree: JSON.parse(JSON.stringify(R.tree)),
      boonIds: (R.boons || []).map(b => b.id),
      pendingBoons: R.pendingBoons || 0,
      slot: G.slot || 0,
      guns,
      pack: { w: G.pack.w, h: G.pack.h, items: G.pack.items.map(it => Object.assign({}, it)) },
      box: { w: G.box.w, h: G.box.h, items: G.box.items.map(it => Object.assign({}, it)) },
      quests: G.quests ? JSON.parse(JSON.stringify(G.quests)) : null,
      traderStock: G.traderStock ? JSON.parse(JSON.stringify(G.traderStock)) : null,
      structures,
      campaign: Z.Campaign ? Z.Campaign.serialize() : null,
      npcs: Z.NPCs ? Z.NPCs.serialize() : null,
      eco: Z.Eco ? Z.Eco.serialize() : null,
      nemesis: Z.Nemesis ? Z.Nemesis.serialize() : null,
      waypoints: Z.Map ? Z.Map.serialize() : [],
    };
    const res = PR.saveSurvivalSlot(idx, snap);
    if (res.ok) {
      if (!silent) {
        Z.Audio && Z.Audio.buy && Z.Audio.buy();
        G.msg(`Survival game saved to Slot ${idx + 1} (Day ${snap.day} · ${snap.clock})`);
      }
    } else if (!silent) {
      Z.Audio && Z.Audio.deny && Z.Audio.deny();
      G.msg('Failed to save game: storage full');
    }
    return res;
  };

  G.loadSurvival = (slotIdx) => {
    const PR = Z.Prog;
    const slots = PR.listSurvivalSaves();
    const snap = slots[slotIdx];
    if (!snap || snap.v !== 1) return false;
    const mode = Object.assign({}, G.MODES.survival, snap.mode || {}, { id: 'survival', ruleset: 'survival' });
    G.setMode(mode);
    G.activeRuleset = 'survival';
    G.activeSaveSlot = slotIdx;
    const th = G.newWorld(snap.seed);
    const W = Z.World;
    // Stream chunks around the saved player position so terrain & structures load solidly before placing!
    const px = snap.player ? snap.player.x : 0, pz = snap.player ? snap.player.z : 0;
    let guard = 0;
    while (W.stream(px, pz, 2) > 0 && guard < 35) guard++;

    const boons = (snap.boonIds || []).map(id => PR.BOONS.find(b => b.id === id)).filter(Boolean);
    R = G.run = {
      seed: snap.seed, theme: th, t: snap.t || 0,
      tree: snap.tree ? JSON.parse(JSON.stringify(snap.tree)) : PR.newRunTree(),
      boons, kills: snap.kills || 0, heads: snap.heads || 0, earned: 0, bossesKilled: snap.bossesKilled || 0,
      pendingBoons: snap.pendingBoons || 0, nextEvent: (snap.t || 0) + 140, event: null, eventT: 0,
      nextBoss: (snap.t || 0) + 480, boss: null, spawnT: 0, hordeT: 75,
      weatherT: 0, weatherIdx: snap.weatherIdx || 0, weather: snap.weather || th.weather,
      wx: { rain: 0, snow: 0, ash: 0, storm: 0, fog: th.fog, cover: 0.3, wind: 0.3 },
      extract: null, nextExtract: 140, extracted: false, power: {}, titheN: 0, lastStandUsed: false,
      kingpinT: 0, blood: 0, msgs: [], rushT: 0, lootValue: 0,
      structuresBuilt: snap.structuresBuilt || 0, deaths: snap.deaths || 0,
      spawnPos: snap.spawnPos ? Object.assign({}, snap.spawnPos) : { x: px, y: W.groundAt(px, pz), z: pz },
      autosaveT: 90,
      mode, pace: { phase: 'calm', t: 70, len: 70, int: 0, high: 0 },
      attn: 0, attnT: 30, te: 0, base: null, baseT: 0,
      day: snap.day || 1, nightN: snap.nightN || 0, bloodTonight: !!snap.bloodTonight, lastTod: null,
    };
    G.scav = false;
    G.perks = new Set(); G.dropped = [];
    G.pack = new PR.Grid(snap.pack.w || 8, snap.pack.h || 5, (snap.pack.items || []).map(it => Object.assign({}, it)));
    G.box = new PR.Grid(snap.box.w || 2, snap.box.h || 2, (snap.box.items || []).map(it => Object.assign({}, it)));
    G.guns = [null, null, null];
    G.slot = snap.slot || 0;
    recomputeMods();
    // Restore exact weapons, attachments, ammo & broken status
    for (let i = 0; i < (snap.guns || []).length && i < 3; i++) {
      const sg = snap.guns[i];
      if (!sg || !Z.Guns.byId[sg.id]) continue;
      const w = Z.Guns.make(sg.id, sg.tier || 0);
      w.att = Object.assign({}, sg.att || {});
      w.broken = !!sg.broken; w.fir = !!sg.fir; w.insured = !!sg.insured;
      Z.Attach.apply(w);
      applyGunMods(w);
      w.mag = clamp(sg.mag || 0, 0, w.magSize);
      w.reserve = Math.max(0, sg.reserve || 0);
      G.guns[i] = w;
    }
    if (!G.guns[G.slot]) G.slot = Math.max(0, G.guns.findIndex(Boolean));
    if (!G.guns[G.slot]) { const w = Z.Guns.make('tallow-9', 0); G.guns[0] = w; G.slot = 0; }
    G.refreshGun();

    G.points = 0;
    G.credits = snap.credits || 0;
    G.grenades = snap.grenades != null ? snap.grenades : 1;
    G.fireGrens = snap.fireGrens || 0;
    G.flashlight = !!snap.flashlight;
    G.comfort = false;
    if (Z.Structural) Z.Structural.showOverlay = false;

    // Rebuild all saved Valheim base structures, material tiers, storage chests & bedrolls!
    if (snap.structures && snap.structures.length && Z.Base) {
      let savedBedroll = null;
      for (const sd of snap.structures) {
        const def = Z.Base.byId[sd.id];
        if (!def) continue;
        const placed = Z.Base.place(def, sd.x, sd.z, sd.yaw || 0, sd.y);
        placed.tier = sd.tier || 0;
        placed.maxHp = sd.maxHp || placed.maxHp;
        placed.hp = Math.min(placed.maxHp, sd.hp || placed.maxHp);
        placed.ammo = sd.ammo || 0;
        placed.fuel = sd.fuel || 0;
        if (placed.tier > 0 && Z.Structural) {
          const tMat = Z.Structural.getTierMat(placed.tier);
          placed.mesh.traverse(o => { if (o.isMesh && !o.userData.noTierSwap) o.material = tMat; });
        }
        if (placed.grid && sd.chestItems) {
          placed.grid.items = sd.chestItems.map(it => Object.assign({}, it));
        }
        if (sd.isBedroll) savedBedroll = placed;
      }
      if (savedBedroll) Z.Base.bedroll = savedBedroll;
      if (Z.Structural) Z.Structural.recompute();
    }

    // Restore player position & vitals cleanly (standing on terrain or saved floor deck!)
    const sp = snap.player || { x: 0, y: 0, z: 0 };
    const safeY = Math.max(sp.y || 0, W.groundAt(sp.x || 0, sp.z || 0, (sp.y || 0) + 0.6));
    P.pos.set(sp.x || 0, safeY, sp.z || 0);
    P.vel.set(0, 0, 0);
    P.yaw = sp.yaw || 0; P.pitch = sp.pitch || 0;
    P.maxHp = sp.maxHp || (100 + G.mods.hpBonus);
    P.hp = clamp(sp.hp || P.maxHp, 15, P.maxHp);
    P.stamina = sp.stamina != null ? sp.stamina : 100;
    P.hunger = sp.hunger != null ? sp.hunger : 80;
    P.thirst = sp.thirst != null ? sp.thirst : 80;
    P.temp = sp.temp != null ? sp.temp : 37.0;
    P.infect = sp.infect || 0; P.bleed = sp.bleed || 0; P.leg = !!sp.leg;
    P.dead = false; P.crouch = 0; P.lean = 0; P.slideT = 0; P.lastHurt = -99; P.vault = null; P.recoilP = P.recoilY = 0;
    reloadT = 0; cycleT = 0; fireCd = 0; meleeT = 0;

    G.tod = snap.tod != null ? snap.tod : 0.27;
    if (snap.quests) G.quests = JSON.parse(JSON.stringify(snap.quests)); else initSurvivalQuests();
    if (snap.traderStock) G.traderStock = JSON.parse(JSON.stringify(snap.traderStock)); else refreshTraderStock();
    if (Z.Campaign) { Z.Campaign.reset(true); if (snap.campaign) Z.Campaign.restore(snap.campaign); }
    if (Z.Eco && snap.eco) Z.Eco.restore(snap.eco);
    if (Z.Nemesis && snap.nemesis) Z.Nemesis.restore(snap.nemesis);
    if (Z.NPCs && snap.npcs) Z.NPCs.restore(snap.npcs);
    if (Z.Map) Z.Map.restore(snap.waypoints || []);
    setupExfils();

    G.state = 'play';
    G.preview = false;
    Z.Audio.init(); Z.Audio.setVolume(G.save.settings.vol, G.save.settings.music);
    Z.Audio && Z.Audio.powerup && Z.Audio.powerup();
    G.banner(`DAY ${R.day} · ${th.name.toUpperCase()}`, `Loaded Slot ${slotIdx + 1} · ${G.timeClock24()} · ${Z.Base.list.length} base pieces intact`, 3.8);
    G.onRunStart && G.onRunStart();
    return true;
  };

  // Authentic 7 Days to Die Respawn: choose your Bedroll OR the Starting Drop Zone — never kicks you to Main Menu!
  G.respawnSurvival = (where = 'start') => {
    if (!R || !G.isSurvival()) return false;
    const W = Z.World;
    let tx, ty, tz, label;
    const br = Z.Base && Z.Base.bedroll && Z.Base.list.includes(Z.Base.bedroll) ? Z.Base.bedroll : null;
    if (where === 'bedroll' && br) {
      tx = br.x; ty = br.y + 0.26; tz = br.z;
      label = 'RESPAWNED ON BEDROLL';
    } else {
      const sp = R.spawnPos || { x: 0, y: W.groundAt(0, 0), z: 0 };
      tx = sp.x; tz = sp.z; ty = W.groundAt(tx, tz, (sp.y || 0) + 1.0) + 0.12;
      label = 'RESPAWNED AT STARTING ZONE';
    }
    let guard = 0;
    while (W.stream(tx, tz, 2) > 0 && guard < 20) guard++;
    // Push back / clear zombies right on top of the respawn point so player isn't spawn-camped
    if (Z.Zombies && Z.Zombies.list) {
      for (const zb of Z.Zombies.list) {
        if (!zb.alive) continue;
        const dx = zb.pos.x - tx, dz = zb.pos.z - tz, d = Math.hypot(dx, dz);
        if (d < 18) {
          const ang = d > 0.1 ? Math.atan2(dz, dx) : Math.random() * 6.28;
          zb.pos.x = tx + Math.cos(ang) * 24;
          zb.pos.z = tz + Math.sin(ang) * 24;
          zb.pos.y = W.groundAt(zb.pos.x, zb.pos.z);
          zb.state = 'wander';
        }
      }
    }
    P.pos.set(tx, ty, tz); P.vel.set(0, 0, 0);
    P.hp = Math.round(P.maxHp * 0.75); P.stamina = 100;
    P.hunger = Math.max(P.hunger, 70); P.thirst = Math.max(P.thirst, 70);
    P.bleed = 0; P.leg = false; P.infect = 0; P.dead = false;
    P.crouch = 0; P.slideT = 0; P.lastHurt = R.t || 0;
    G.hurtFlash = 0; G.lowHp = 0;
    G.state = 'play';
    G.saveSurvival(G.activeSaveSlot || 0, true);
    Z.Audio && Z.Audio.powerup && Z.Audio.powerup();
    G.banner(label, `Day ${R.day} · Base, chests, quests & gear remain intact`, 3.8);
    return true;
  };

  G.exitSurvivalToMenu = (saveFirst = true) => {
    if (saveFirst && R && G.isSurvival()) G.saveSurvival(G.activeSaveSlot || 0, true);
    if (Z.Vehicles && Z.Vehicles.active) Z.Vehicles.exit(G);
    if (build.on) G.toggleBuild(false);
    R = G.run = null;
    G.state = 'title';
    G.newWorld((Math.random() * 1e9) | 0, true);
    Z.UI && Z.UI.openHub && Z.UI.openHub('deploy');
  };
  const STORY_CHAIN = [
    { id: 'story1', story: true, title: 'Signal in the Ash', desc: 'Investigate the outbreak: scavenge 3 crates, safes, or world guns for CDC intel', kind: 'loot', need: 3, reward: 350, xp: 140, reveal: 'INTEL RECOVERED: The pathogen leaked from a subterranean military biolab ("Project Blackroot").' },
    { id: 'story2', story: true, title: 'Pathogen Samples', desc: 'Neutralize 10 infected in the quarantine zone to analyze mutation strains', kind: 'kill', need: 10, reward: 550, xp: 200, reveal: 'LAB REPORT: Airborne spores bonded with adrenaline receptors — explaining nighttime frenzy & pack coordination.' },
    { id: 'story3', story: true, title: 'Forward Operating Base', desc: 'Build 4 Valheim base pieces [B] to establish a quarantine outpost', kind: 'build', need: 4, reward: 650, xp: 240, reveal: 'COMMAND UPLINK: Outpost online. Brace for the Blood Moon surge and track down the Apex Strain.' },
    { id: 'story4', story: true, title: 'Patient Zero: The Hulk', desc: 'Eliminate a Hulk Alpha boss OR survive a Blood Moon siege to expose the outbreak source', kind: 'apex', need: 1, reward: 1500, xp: 500, reveal: 'OUTBREAK SOLVED: Blackroot bioweapon telemetry uploaded to Command! Keep surviving or extract at Radio Pickup.' },
  ];
  const BOUNTY_POOL = [
    { id: 'b_clear', title: 'Bounty: Cull the Pack', desc: 'Eliminate 8 zombies around the sector', kind: 'kill', need: 8, reward: 260, xp: 90 },
    { id: 'b_head', title: 'Bounty: Clean Shots', desc: 'Score 5 zombie headshots', kind: 'head', need: 5, reward: 300, xp: 110 },
    { id: 'b_salv', title: 'Bounty: Demolition Salvage', desc: 'Harvest or breach 4 trees, rocks, wrecks, or walls [V]', kind: 'salvage', need: 4, reward: 240, xp: 85 },
    { id: 'b_loot', title: 'Bounty: Supply Sweep', desc: 'Scavenge 3 containers or world guns', kind: 'loot', need: 3, reward: 250, xp: 90 },
  ];
  function initSurvivalQuests() {
    G.quests = {
      storyIdx: 0,
      active: [Object.assign({ prog: 0, done: false, claimed: false }, STORY_CHAIN[0])],
      board: BOUNTY_POOL.map(b => Object.assign({ prog: 0, done: false, claimed: false }, b)),
      completed: [],
    };
  }
  G.questProgress = (kind, n = 1) => {
    if (!G.isSurvival() || !G.quests) return;
    for (const q of G.quests.active) {
      if (q.done) continue;
      if (q.kind === kind || (q.kind === 'apex' && (kind === 'boss' || kind === 'bloodmoon'))) {
        q.prog = Math.min(q.need, q.prog + n);
        if (q.prog >= q.need) {
          q.done = true;
          Z.Audio && Z.Audio.levelUp && Z.Audio.levelUp();
          G.banner('QUEST READY TO CLAIM', `${q.title} · Return to Trader Outpost (06:00–22:00) for +${q.reward} Cr`, 3.6);
          G.msg(`Quest complete: "${q.title}" — claim +${q.reward} Credits at the Trader Outpost!`);
        }
      }
    }
  };
  G.claimQuest = (q) => {
    if (!q || !q.done || q.claimed || !G.quests) return false;
    q.claimed = true;
    G.credits = (G.credits || 0) + q.reward;
    G.addXP(q.xp || 100);
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    G.quests.completed.push(q.id);
    G.quests.active = G.quests.active.filter(x => x !== q);
    if (q.reveal) G.banner(q.title.toUpperCase(), q.reveal, 4.8);
    if (G.isSurvival()) G.saveSurvival(G.activeSaveSlot || 0, true);
    if (q.story) {
      G.quests.storyIdx++;
      if (STORY_CHAIN[G.quests.storyIdx]) {
        const nxt = Object.assign({ prog: 0, done: false, claimed: false }, STORY_CHAIN[G.quests.storyIdx]);
        G.quests.active.unshift(nxt);
        G.msg(`New Story Mission: ${nxt.title} — ${nxt.desc}`);
      }
    } else {
      // Refresh bounty board copy so repeatable 7DTD bounties stay available
      const tmpl = BOUNTY_POOL.find(b => b.id === q.id);
      if (tmpl) G.quests.board.push(Object.assign({ prog: 0, done: false, claimed: false }, tmpl));
    }
    return true;
  };
  G.acceptBounty = (b) => {
    if (!G.quests || !b) return false;
    if (G.quests.active.some(x => x.id === b.id)) { G.msg('Already tracking that bounty'); return false; }
    G.quests.board = G.quests.board.filter(x => x !== b);
    G.quests.active.push(Object.assign({ prog: 0, done: false, claimed: false }, b));
    Z.Audio && Z.Audio.uiClick && Z.Audio.uiClick();
    G.msg(`Accepted: ${b.title} (${b.desc})`);
    return true;
  };
  function refreshTraderStock() {
    const stock = [
      { id: 'ammo_box', name: 'Ammo Resupply Crate', desc: 'Refills +2 magazines for every carried gun', price: 110, ammo: 2 },
      { id: 'repairkit', name: 'Repair Kit', desc: 'Repairs broken weapons & broken-down vehicles', price: 140, item: 'repairkit' },
      { id: 'antib', name: 'Antibiotics', desc: 'Cures zombie infection & heals 40 HP', price: 120, item: 'antib' },
      { id: 'medkit', name: 'Field Medkit', desc: 'Heals 75 HP & stops bleeding', price: 130, item: 'medkit' },
      { id: 'water', name: 'Water Bottle', desc: '+45 Hydration', price: 40, item: 'water' },
      { id: 'cans', name: 'Canned Rations', desc: '+40 Food', price: 45, item: 'cans' },
      { id: 'fuel', name: 'Fuel Can', desc: 'Refuels vehicles & generators', price: 150, item: 'fuel' },
      { id: 'parts', name: 'Gun Parts', desc: 'Used to repair broken weapons & craft guns', price: 115, item: 'parts' },
      { id: 'scrap', name: 'Scrap Metal', desc: 'Base building, upgrading & crafting', price: 35, item: 'scrap' },
      { id: 'stone', name: 'Cut Stone', desc: 'Valheim Cobblestone vertical fortifications', price: 30, item: 'stone' },
      { id: 'wire', name: 'Copper Wire', desc: 'Power grid, mines & bow crafting', price: 50, item: 'wire' },
      { id: 'board', name: 'Circuit Board', desc: 'Auto-turret electronics', price: 160, item: 'board' },
    ];
    // Add 2 random optics/attachments + 1 random working firearm to daily Trader stock!
    for (let i = 0; i < 2; i++) {
      const aid = Z.Attach.roll(1, 0.3);
      const it = Z.Prog.ITEMS[aid];
      if (it) stock.push({ id: aid, name: it.name, desc: 'Weapon attachment', price: Math.round(it.v * 1.4), item: aid });
    }
    const gPool = Z.Guns.DEFS.filter(d => d.rarity <= 2);
    const gd = gPool[(Math.random() * gPool.length) | 0];
    if (gd) stock.push({ id: 'g:' + gd.id, name: gd.name + ' (Serviced)', desc: `${gd.label} · working condition`, price: Math.round(gd.cost * 0.65), gun: gd.id });
    G.traderStock = stock;
  }
  G.openTrader = (st) => { G.onMenu && G.onMenu('trader', st); };
  G.buyTrader = (offer) => {
    const disc = Z.Eco && Z.Eco.tradeDiscount ? Z.Eco.tradeDiscount() : 1.0;
    const cost = Math.max(10, Math.round(offer.price * disc));
    if ((G.credits || 0) < cost) { Z.Audio && Z.Audio.deny(); G.msg('Not enough Credits — finish Quests & Bounties!'); return false; }
    if (offer.ammo) {
      let any = false;
      for (const w of G.guns) if (w) { w.reserve += Math.round(w.magSize * offer.ammo); any = true; }
      if (!any) { G.msg('No equipped weapon to load ammo for'); return false; }
    } else if (offer.gun) {
      const w = Z.Guns.make(offer.gun, 0);
      w.reserve = w.magSize * 2;
      G.giveGun(w);
    } else if (offer.item) {
      const placed = G.pack.place(offer.item);
      if (!placed) { G.msg('Backpack full!'); Z.Audio && Z.Audio.deny(); return false; }
    }
    G.credits -= cost;
    if (Z.Eco) Z.Eco.addRep('survivors', 6, 'Traded supplies', G);
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    G.msg(`Bought ${offer.name} (-${cost} Cr${disc < 1 ? ` · ${Math.round((1 - disc) * 100)}% Ally Discount` : ''})`);
    return true;
  };
  G.sellTrader = (it) => {
    const d = Z.Prog.ITEMS[it.id]; if (!d) return false;
    const val = Math.max(10, Math.round(d.v * (it.broken ? 0.45 : 0.85)));
    G.pack.remove(it);
    G.credits = (G.credits || 0) + val;
    if (Z.Eco) Z.Eco.addRep('survivors', 3, 'Sold salvage', G);
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    G.msg(`Sold ${d.name} (+${val} Cr)`);
    return true;
  };
  G.pickupWorldGun = (def, broken, ammoFrac) => {
    const w = Z.Guns.make(def.id, 0);
    w.fir = true;
    w.broken = !!broken;
    w.mag = broken ? 0 : Math.round(w.magSize * clamp(ammoFrac || 0, 0, 1));
    w.reserve = 0;
    const freeSlot = G.guns.findIndex((g, k) => !g && k < G.mods.gunSlots);
    if (freeSlot >= 0) {
      G.guns[freeSlot] = w; G.slot = freeSlot; G.refreshGun();
    } else {
      const gi = G.pack.place('g:' + def.id);
      if (gi) { gi.fir = true; gi.broken = !!broken; gi.ammoFrac = ammoFrac || 0; }
      else { G.guns[G.slot] = w; G.refreshGun(); }
    }
    Z.Audio && Z.Audio.pickup && Z.Audio.pickup();
    G.addXP(18);
    G.questProgress('loot', 1);
    G.msg(broken
      ? `Scavenged ${def.name} (BROKEN — repair in Pack [Tab] or at Trader)`
      : `Scavenged ${def.name} (${w.mag} rds loaded, 0 reserve — find or craft ammo!)`);
  };
  G.repairGun = (w, useCredits = false) => {
    if (!w || !w.broken) return false;
    if (useCredits) {
      if ((G.credits || 0) < 120) { Z.Audio && Z.Audio.deny(); G.msg('Need 120 Credits to repair at Trader'); return false; }
      G.credits -= 120;
    } else {
      const h = G.have();
      if ((h.repairkit || 0) >= 1) G.consume({ repairkit: 1 });
      else if ((h.tools || 0) >= 1) G.consume({ tools: 1 });
      else if ((h.scrap || 0) >= 2 && (h.parts || 0) >= 1) G.consume({ scrap: 2, parts: 1 });
      else { Z.Audio && Z.Audio.deny(); G.msg('Need 1 Repair Kit, 1 Tool Kit, or 2 Scrap + 1 Gun Parts to repair'); return false; }
    }
    w.broken = false;
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    Z.Audio && Z.Audio.reload && Z.Audio.reload(w.def, 'rack');
    G.addXP(30);
    G.msg(`Repaired ${w.name}! Load ammo [R] or craft/buy rounds.`);
    return true;
  };

  // modifiers: the run's skill tree, then boons, then perks
  function recomputeMods() {
    const PR = Z.Prog;
    const m = PR.treeMods(R.tree);
    for (const b of R.boons) b.fx(m, null);
    if (G.perks.has('quickdraw')) { m.reloadMul *= 0.5; m.adsMul *= 0.7; }
    if (G.perks.has('hailfire')) { m.rpmMul *= 1.3; m.dmgMul *= 1.2; }
    if (G.perks.has('deadeye')) m.headMul += 0.6;
    if (G.perks.has('fleetfoot')) m.moveMul += 0.15;
    if (G.perks.has('scavenger')) { m.pointsMul += 0.25; m.dropMul += 0.3; m.lootMul += 0.2; }
    if (G.perks.has('ironbark')) m.armor = 1 - (1 - m.armor) * 0.5;
    m.armor = Math.min(m.armor, 0.85);
    G.mods = m;
    G.perkSlots = m.perkSlots;
    const oldMax = P.maxHp;
    P.maxHp = 100 + m.hpBonus; if (P.maxHp > oldMax) P.hp += P.maxHp - oldMax;
    G.maxGrenades = m.grenadeMax;
    for (const w of G.guns) if (w) applyGunMods(w);
  }
  G.recomputeMods = () => R && recomputeMods();
  function applyGunMods(w) {
    const base = Math.round(w.def.mag * (w.tier ? 1.5 : 1)) || 1;
    w.magSize = w.def.cls === 'breach' ? w.def.mag : Math.max(1, Math.round(base * G.mods.magMul));
  }

  // ---------------------------------------------------------------- the station/game contract
  G.price = (c) => Math.round(c * G.mods.priceMul / 10) * 10;
  G.spend = (c) => { const p = G.price(c); if (G.points < p) { G.msg('Not enough points'); return false; } G.points -= p; return true; };
  G.addPoints = (n, pos) => {
    let k = G.mods.pointsMul * (R.power.double > 0 ? 2 : 1) * (R.t < 120 && G.mods.kingpin ? 2 : 1) * (R.event && R.event.type === 'bloodmoon' ? 1.5 : 1) * (R.mode ? R.mode.reward : 1);
    const v = Math.round(n * k); G.points += v; R.earned += v; G.onPoints && G.onPoints(v);
  };
  G.addPerk = (id) => { G.perks.add(id); recomputeMods(); const p = Z.Stations.perkById[id]; G.banner(p.name, p.desc, 3); G.addXP(60); };
  G.findGun = (id) => G.guns.find(w => w && w.def.id === id);
  G.weapon = () => G.guns[G.slot];
  G.giveGun = (w, quiet) => {
    if (!w.fromStash) w.fir = true;
    if (w.att && Object.keys(w.att).length) Z.Attach.apply(w);
    applyGunMods(w);
    w.reserve = Math.round(w.magSize * w.def.mags * G.mods.ammoMul); w.mag = w.magSize;
    const slots = G.mods.gunSlots;
    let i = G.guns.findIndex((g, k) => !g && k < slots);
    if (i < 0) { i = G.slot; const old = G.guns[i]; if (old) { G.dropped.push(old); G.msg(`Dropped ${old.name}`); } } // the gun in hand is left behind
    G.guns[i] = w; G.slot = i; G.refreshGun();
    if (!quiet) G.banner(w.name, `${w.def.label} · ${w.def.mode}`, 2);
  };
  G.refreshGun = () => { const w = G.weapon(); if (w) { applyGunMods(w); vm.setGun(w); } reloadT = 0; cycleT = 0; swapT = 0.35 * G.mods.swapMul; };
  G.forgeCurrent = () => { const w = G.weapon(); if (!w || w.tier >= 3) return; w.tier++; Z.Guns.applyTier(w); w.mag = w.magSize; G.refreshGun(); };
  G.addXP = (x) => {
    const ups = Z.Prog.addRunXP(R.tree, x * G.mods.xpMul * (R.mode ? R.mode.reward : 1));
    if (ups > 0) {
      R.pendingBoons += ups;
      Z.Audio.levelUp();
      G.banner(`Level ${R.tree.level}`, `Skill point ready [K] · choose a boon`, 3);
      G.onLevel && G.onLevel();
    }
  };
  G.banner = (title, sub, dur = 2.5) => G.onBanner && G.onBanner(title, sub, dur);
  G.msg = (text) => G.onMsg && G.onMsg(text);
  G.lootFrom = (st) => {
    const PR = Z.Prog, surv = G.isSurvival();
    const got = [];
    // 7DTD / DayZ specialized world containers: Gun Safe, Tool Cabinet, Medical Crate
    if (st.kind === 'gunsafe') {
      const tier = st.tier || 1;
      const pool = Z.Guns.DEFS.filter(d => d.rarity <= Math.min(3, tier + 1));
      const def = pool[(Math.random() * pool.length) | 0];
      const broken = surv && Math.random() < 0.35;
      const ammoFrac = broken ? 0 : (surv ? (0.15 + Math.random() * 0.35) : 1.0);
      const w = Z.Guns.make(def.id, !surv && Math.random() < 0.15 ? 1 : 0);
      w.fir = true; w.broken = broken;
      if (surv) { w.mag = broken ? 0 : Math.round(w.magSize * ammoFrac); w.reserve = broken ? 0 : Math.round(w.magSize * 0.5); }
      const freeSlot = G.guns.findIndex((g, k) => !g && k < G.mods.gunSlots);
      if (freeSlot >= 0) {
        G.guns[freeSlot] = w; G.slot = freeSlot; G.refreshGun();
        got.push(def.name + (broken ? ' (BROKEN)' : ' (low ammo)'));
      } else {
        const gi = G.pack.place('g:' + def.id);
        if (gi) { gi.fir = true; gi.broken = broken; gi.ammoFrac = ammoFrac; got.push(def.name + (broken ? ' (BROKEN)' : '')); }
        else { G.guns[G.slot] = w; G.refreshGun(); got.push(def.name + ' (swapped)'); }
      }
      for (const gw of G.guns) if (gw && !gw.broken) gw.reserve += Math.round(gw.magSize * (surv ? 0.8 : 1.8));
      got.push('Ammo');
      const aid = Z.Attach.roll(tier, G.mods.lootMul - 1), ait = G.pack.place(aid);
      if (ait) { ait.fir = true; got.push(PR.ITEMS[aid].name); }
      G.msg('Gun Safe: ' + got.join(', ')); Z.Audio.crate(); G.addXP(35); G.questProgress('loot', 1);
      return;
    }
    if (st.kind === 'toolbox') {
      const tPool = ['scrap', 'parts', 'wire', 'nails', 'tools', 'repairkit', 'fuel', 'batt', 'board', 'stone'];
      const n = 3 + ((Math.random() * 2) | 0);
      for (let i = 0; i < n; i++) {
        const id = tPool[(Math.random() * tPool.length) | 0];
        const it = G.pack.place(id); if (it) { it.fir = true; got.push(PR.ITEMS[id].name); }
      }
      if (got.length) { G.msg('Tool Cabinet: ' + got.join(', ')); Z.Audio.pickup(); }
      G.addXP(22); G.questProgress('loot', 1); return;
    }
    if (st.kind === 'medbox') {
      const mPool = ['antib', 'medkit', 'bandage', 'splint', 'pills', 'water', 'cans', 'jerky', 'cloth'];
      const n = 3 + ((Math.random() * 2) | 0);
      for (let i = 0; i < n; i++) {
        const id = mPool[(Math.random() * mPool.length) | 0];
        const it = G.pack.place(id); if (it) { it.fir = true; got.push(PR.ITEMS[id].name); }
      }
      if (got.length) { G.msg('Medical Crate: ' + got.join(', ')); Z.Audio.pickup(); }
      G.addXP(20); G.questProgress('loot', 1); return;
    }
    const n = Math.max(1, Math.round((1 + (st.tier || 0) + Math.random() * (surv ? 2.2 : 1.6)) * G.mods.lootMul));
    for (let i = 0; i < n; i++) {
      // survival and building materials come up often; valuables & guns at higher tiers
      const id = Math.random() < (surv ? 0.55 : 0.45) ? ['planks', 'nails', 'stone', 'scrap', 'cloth', 'water', 'cans', 'jerky', 'wire', 'fuel', 'batt', 'antib'][(Math.random() * 12) | 0] : PR.rollItem(st.tier || 0, G.mods.lootMul - 1);
      const it = G.pack.place(id);
      if (it) { it.fir = true; got.push(PR.ITEMS[id].name); } else { G.msg('Backpack full'); break; }
    }
    if (surv && Math.random() < 0.35) { const w = G.weapon(); if (w) { w.reserve += Math.max(4, Math.round(w.magSize * 0.9)); got.push('Ammo'); } }
    if (surv && (st.tier || 0) >= 1 && Math.random() < 0.16) {
      const pool = Z.Guns.DEFS.filter(d => d.rarity <= (st.tier || 1));
      const def = pool[(Math.random() * pool.length) | 0];
      const gi = G.pack.place('g:' + def.id); if (gi) { gi.fir = true; got.push(def.name); }
    }
    if (Math.random() < 0.18 + (st.tier || 0) * 0.12) { const aid = Z.Attach.roll(st.tier || 0, G.mods.lootMul - 1), it = G.pack.place(aid); if (it) { it.fir = true; got.push(PR.ITEMS[aid].name); } }
    if (!surv && Math.random() < 0.3 + (st.tier || 0) * 0.2) { G.points += 100 + (st.tier || 0) * 150; got.push(`${100 + (st.tier || 0) * 150} points`); }
    if (Math.random() < 0.22) { G.grenades = Math.min(G.maxGrenades, G.grenades + 1); got.push('a grenade'); }
    if (got.length) { G.msg('Found: ' + got.join(', ')); Z.Audio.pickup(); }
    G.addXP(10 + (st.tier || 0) * 10);
    G.questProgress('loot', 1);
  };
  G.openDrop = (st) => {
    Z.Audio.crate();
    const w = Z.Guns.DEFS.filter(d => d.rarity >= 2)[(Math.random() * Z.Guns.DEFS.filter(d => d.rarity >= 2).length) | 0];
    G.giveGun(Z.Guns.make(w.id, Math.random() < 0.25 ? 1 : 0));
    G.lootFrom({ tier: 2 });
    for (const g of G.guns) if (g) g.reserve = Math.round(g.magSize * g.def.mags * G.mods.ammoMul);
    G.grenades = G.maxGrenades;
  };
  G.applyPower = (type) => {
    const S = Z.Stations, p = S.POWERS[type], dur = 25 * G.mods.powerTime;
    G.banner(p.name, '', 2); Z.Audio.powerup();
    if (type === 'reload') { for (const w of G.guns) if (w) { w.mag = w.magSize; w.reserve = Math.round(w.magSize * w.def.mags * G.mods.ammoMul); } G.grenades = G.maxGrenades; }
    else if (type === 'double') R.power.double = dur;
    else if (type === 'reaper') R.power.reaper = dur;
    else if (type === 'shock') { for (const zb of Z.Zombies.list.slice()) if (zb.alive && zb.pos.distanceTo(P.pos) < 25) G.damageZombie(zb, 99999, _v.subVectors(zb.pos, P.pos).normalize(), 'shock', _v2.copy(_v).multiplyScalar(6).setY(3), zb.pos); Z.FX.explosion(P.pos.clone().setY(P.pos.y + 1), 3, { color: new Z.M.Color(0.4, 0.7, 1) }); }
    else if (type === 'salvage') { for (let i = 0; i < 3; i++) { const it = G.pack.place(Z.Prog.rollItem(2, 0.5)); if (it) it.fir = true; } G.addPoints(400); }
  };
  G.shake = (k) => { shakeAmt = Math.min(1.5, shakeAmt + k); };

  // ---------------------------------------------------------------- damage to zombies
  G.hitZombie = (zh, dmg, dir, s) => {
    const zb = zh.zb, m = G.mods, turret = s && s.w && s.w.turret;
    const isCritSpot = zh.region === 'head' || zh.region === 'weakpoint';
    let mul = zh.region === 'weakpoint' ? 2.65 : zh.region === 'head' ? 2.4 * m.headMul : zh.region === 'torso' ? 1 : zh.region === 'arm' ? 0.75 : 0.72;
    // Heavy Juggernaut armor absorbs non-weakpoint torso gunfire until weakpoints are shattered!
    if (zb.type === 'juggernaut' && zh.region === 'torso' && zb.weakpoints && zb.weakpoints.some(wp => !wp.broken)) mul *= 0.45;
    if (!turret && Math.random() < m.critChance) mul *= 3;
    const d = dmg * mul;
    Z.FX.blood(zh.point, dir, Math.min(2.6, d / 38), isCritSpot);
    Z.Audio.flesh(zh.point, isCritSpot);
    if (!turret) { hitmarkT = 0.18; hitmarkKill = false; Z.Audio.hitmark(false, isCritSpot); if (!G.isSurvival()) G.addPoints(10); }
    // Destructible Juggernaut / Apex weak-point nodules shatter under concentrated fire!
    if (zh.region === 'weakpoint' && zh.wp && !zh.wp.broken) {
      zh.wp.hp -= d;
      if (zh.wp.hp <= 0) {
        zh.wp.broken = true;
        zb.stagger = 1.0; zb.stumbleT = 0.75;
        Z.FX.blood(zh.point, dir, 3.4, true);
        Z.Audio && Z.Audio.impact && Z.Audio.impact(zh.point, 'metal');
        G.msg && G.msg(`WEAK POINT SHATTERED on ${zb.type.toUpperCase()}!`);
      }
    }
    // Layer 1: Realistic locational limb damage -> asymmetric limping -> double-leg collapse to crawler!
    if (zh.region === 'leg' && Z.Zombies.damageLimb) {
      Z.Zombies.damageLimb(zb, zh.part, d);
    }
    if (d > 42 && zh.region !== 'torso' && zh.region !== 'weakpoint' && (zh.region !== 'head' || zb.hp - d <= 0) && Math.random() < (zh.region === 'head' ? 0.7 : zh.region === 'leg' ? 0.55 : 0.35)) {
      const cut = Z.Zombies.sever(zb, zh.part);
      if (cut) { Z.FX.blood(zh.point, dir, 3, true); }
    }
    // Layer 1: Heavy non-lethal ballistic knockback sends infected sprawling -> realistic push-up recovery!
    if (zb.hp - d > 0 && d > 58 && dir && Z.Zombies.knockdown && Math.random() < (d > 95 ? 0.65 : 0.32)) {
      Z.Zombies.knockdown(zb, dir, clamp(d / 85, 0.85, 1.45));
    }
    if (!turret && Math.random() < m.igniteChance) zb.burn = 4;
    // Pillar 4: Shooting a Demolisher's glowing chest C4 pack primes its breach charge early!
    if (zb.type === 'demolisher' && zh.region === 'torso' && zb.hp - d > 0) {
      if (!zb.fuseT) G.msg('DEMOLISHER C4 ARMED — SHOOT THE HEAD OR FALL BACK!');
      zb.fuseT = zb.fuseT > 0 ? Math.min(zb.fuseT, 1.4) : 1.8;
      Z.Audio && Z.Audio.deny && Z.Audio.deny();
    }
    G.damageZombie(zb, d, dir, turret ? 'turret' : isCritSpot ? 'head' : 'bullet', _v.copy(dir).multiplyScalar(Math.min(14, 2 + d / 15)), zh.point);
  };
  G.damageZombie = (zb, dmg, dir, kind, imp, pos) => {
    if (!zb.alive) return;
    if (R && R.power.reaper > 0 && kind !== 'fire') dmg = zb.hp + 1;
    zb.hp -= dmg; zb.flash = 1;
    if (dir) { zb.hitDir.copy(dir); zb.stagger = Math.min(1, zb.stagger + dmg / (zb.base && zb.base.heavy ? 260 : 90)); }
    if (zb.hp > 0 && (kind === 'blast' || (kind === 'melee' && dmg > 120)) && Z.Zombies.knockdown) {
      Z.Zombies.knockdown(zb, dir || _v3.subVectors(zb.pos, P.pos).normalize(), kind === 'blast' ? 1.35 : 1.0);
    }
    if (zb.state !== 'chase') { zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING'; zb.perched = false; zb.memoryT = Math.max(zb.memoryT || 0, 12); }
    if (zb.hp <= 0) killZombie(zb, kind, imp || (dir ? _v3.copy(dir).multiplyScalar(4) : _v3.set(0, 2, 0)), pos || zb.pos);
  };
  function killZombie(zb, kind, imp, pos) {
    const head = kind === 'head', m = G.mods;
    const rd = Z.Zombies.kill(zb, imp.clone ? imp.clone() : imp, pos);
    Z.FX.bloodPool(zb.pos);
    if (!R) return;
    R.kills++; if (head) R.heads++; G.pacePush(2);
    const surv = G.isSurvival();
    const base = zb.base.pts;
    if (kind !== 'turret' && kind !== 'trap') {
      hitmarkT = 0.3; hitmarkKill = true; Z.Audio.hitmark(true, head);
      // Upgrade #20: Crisp micro kill-confirm camera FOV/roll punch on headshots & lethal impacts
      G.killKick = Math.min(1, (G.killKick || 0) + (head ? 0.95 : 0.45));
    }
    if (!surv) G.addPoints(kind === 'melee' ? 130 : base + (head ? 50 : 0) * (kind === 'turret' ? 0.5 : 1));
    G.addXP(zb.base.xp);
    G.questProgress('kill', 1);
    if (head) G.questProgress('head', 1);
    if (zb.type === 'boss') G.questProgress('boss', 1);
    if (m.lifesteal) P.hp = Math.min(P.maxHp, P.hp + m.lifesteal);
    if (head && m.headHeal) P.hp = Math.min(P.maxHp, P.hp + m.headHeal);
    if (m.rush) R.rushT = 2;
    // shock chains to nearby zombies
    if (m.chain && kind !== 'chain') { let n = m.chain; for (const o of Z.Zombies.list) { if (n <= 0) break; if (o.alive && o.pos.distanceTo(zb.pos) < 7) { n--; Z.FX.beam(o.pos, new Z.M.Color(0.4, 0.7, 1)); G.damageZombie(o, 90, null, 'chain'); } } }
    if (m.corpseBoom && Math.random() < m.corpseBoom) { const runRef = R, bp = zb.pos.clone().setY(zb.pos.y + 0.5); setTimeout(() => { if (R === runRef && G.state === 'play') Z.Physics.explode(bp, 4, 160, { src: 'player' }); }, 300); }
    if (zb.type === 'bloater') Z.Physics.explode(zb.pos.clone().setY(zb.pos.y + 0.8), 4.5, 120, { src: 'bloater' });
    if (zb.type === 'demolisher') {
      if (head) { zb.fuseT = 0; G.msg('Demolisher C4 disarmed!'); }
      else if (zb.fuseT > 0) {
        const bp = zb.pos.clone().setY(zb.pos.y + 1.0);
        Z.Physics.explode(bp, 5.8, 230, { src: 'demolisher' });
        Z.FX && Z.FX.smokePlume && Z.FX.smokePlume(bp, 14, 1.35);
      }
    }
    // drops: Arcade drops CoD power-ups + loot; Survival drops ZERO arcade power-ups — only realistic 7DTD physical loot bags!
    R.titheN++;
    const dropK = 0.022 * m.dropMul;
    if (!surv && (Math.random() < dropK || (m.tithe && R.titheN % m.tithe === 0))) Z.Stations.spawnPower(zb.pos.clone().setY(zb.pos.y), Object.keys(Z.Stations.POWERS)[(Math.random() * 5) | 0]);
    else if (Math.random() < (surv ? 0.12 : 0.08) * m.lootMul || zb.type === 'brute') Z.Stations.addLoot(zb.pos.clone().setY(Z.World.groundAt(zb.pos.x, zb.pos.z, zb.pos.y + 0.5)), zb.type === 'brute' ? 1 : 0);
    if (zb.type === 'boss') { R.bossesKilled++; R.boss = null; G.banner('The Hulk is down', surv ? 'Rare loot & supply crate' : '+1500 points · rare loot', 4); if (!surv) G.addPoints(1500); Z.Stations.addLoot(zb.pos.clone(), 2); Z.Stations.spawnDrop(zb.pos.clone().add(_v.set(4, 0, 0))); }
    if (zb.type === 'apex') { R.bossesKilled++; R.boss = null; Z.Stations.addLoot(zb.pos.clone(), 3); if (Z.Campaign) Z.Campaign.onApexKilled(G); }
    if (zb.nemesisId && Z.Nemesis && Z.Nemesis.onZombifiedNemesisKilled) Z.Nemesis.onZombifiedNemesisKilled(zb, G);
    // Clearing infected near Cautious Survivors or HELIOS Militia builds real faction trust!
    if (Z.Eco && kind !== 'turret' && kind !== 'trap') {
      if (Z.NPCs && Z.NPCs.allies && Z.NPCs.allies.some(a => a.alive && Math.hypot(a.pos.x - zb.pos.x, a.pos.z - zb.pos.z) < 34)) {
        Z.Eco.addRep('survivors', zb.base && zb.base.heavy ? 8 : 3, 'Cleared infected near Survivors', G);
      }
      if (zb.type === 'juggernaut' || zb.type === 'boss' || zb.type === 'apex') {
        Z.Eco.addRep('militia', 16, `Eliminated ${zb.type.toUpperCase()} threat`, G);
      } else if (Z.NPCs && Z.NPCs.militia && Z.NPCs.militia.some(m => m.alive && Math.hypot(m.pos.x - zb.pos.x, m.pos.z - zb.pos.z) < 38)) {
        Z.Eco.addRep('militia', 4, 'Defended HELIOS perimeter', G);
      }
    }
    if (Z.Zombies.list.length < 4) Z.FX.scatterBirds();
  }

  // ---------------------------------------------------------------- damage to the player
  G.hurtPlayer = (dmg, src, kind) => {
    if (P.dead || G.god || (Z.Heli && Z.Heli.inCabin())) return;
    const m = G.mods;
    if (kind === 'blast') { if (G.perks.has('ember')) return; dmg *= 1 - m.blastResist; }
    else if (Math.random() < m.dodge) { G.msg('Dodged'); return; }
    dmg *= 1 - m.armor;
    P.hp -= dmg; P.lastHurt = R ? R.t : 0; G.pacePush(dmg * 1.2);
    shakeAmt = Math.min(1.5, shakeAmt + 0.25 + dmg / 60);
    Z.Audio.hurt();
    G.hurtFlash = Math.min(1, (G.hurtFlash || 0) + dmg / 40);
    if (src && src.x !== undefined) {
      const worldAng = Math.atan2(src.x - P.pos.x, src.z - P.pos.z);
      G.hurtDir = Z.angDiff(P.yaw + Math.PI, worldAng);
      G.onHurtDir && G.onHurtDir(worldAng);
    }
    if (kind !== 'blast' && kind !== 'fall' && kind !== 'starve') {
      // claws open wounds — and in Survival mode can cause 7DTD/DayZ Infection!
      if (Math.random() < 0.3) { P.bleed = Math.min(3, P.bleed + 1); G.msg('You are bleeding. Use a bandage [X]'); }
      if (G.isSurvival() && Math.random() < 0.18) { P.infect = clamp((P.infect || 0) + 12, 0, 100); G.msg('Wound infected! Take Antibiotics [X] or craft them [Tab]'); }
      if (src && (G.perks.has('ember') || Math.random() < m.thorns)) for (const zb of Z.Zombies.list) if (zb.alive && zb.pos.distanceTo(src) < 0.5) zb.burn = 4;
    }
    if (P.hp <= 0) {
      if (m.lastStand && !R.lastStandUsed) { R.lastStandUsed = true; P.hp = 1; G.banner('Last Stand', 'Not today', 2); return; }
      if (G.perks.has('lazarus')) {
        G.perks.delete('lazarus'); recomputeMods(); P.hp = P.maxHp * 0.5; P.bleed = 0;
        G.banner('Lazarus Knot', 'You got back up', 3);
        G.applyPower('shock');
        return;
      }
      // Authentic 7 Days to Die Survival Death: NEVER kicks you back to main menu!
      // Opens Respawn Choice modal: Spawn on your Bedroll OR back at the Starting Drop Zone.
      if (G.isSurvival()) {
        if (Z.Vehicles && Z.Vehicles.active) Z.Vehicles.exit(G);
        if (build.on) G.toggleBuild(false);
        P.hp = 0; P.dead = true; P.vel.set(0, 0, 0);
        R.deaths = (R.deaths || 0) + 1;
        G.save.stats.deaths++; Z.Prog.save();
        G.onMenu && G.onMenu('respawn');
        return;
      }
      P.hp = 0; P.dead = true; G.endRun(false);
    }
  };

  // ---------------------------------------------------------------- defences (the zombie hook)
  G.structNear = (zb) => Z.Base.near(zb);
  G.hurtStruct = (st, dmg) => Z.Base.damage(st, dmg);

  // ---------------------------------------------------------------- inventory helpers
  G.have = () => { const h = {}; for (const it of G.pack.items) h[it.id] = (h[it.id] || 0) + 1; return h; };
  G.consume = (need) => { for (const k in need) for (let i = 0; i < need[k]; i++) { const it = G.pack.items.find(x => x.id === k); if (it) G.pack.remove(it); } };
  G.carryCap = () => 22 + G.mods.carryKg;
  G.useItem = (it) => {
    const d = Z.Prog.ITEMS[it.id], m = G.mods;
    if (d.gun) {
      const w = Z.Guns.make(d.gun, it.tier || 0);
      w.att = Object.assign({}, it.att || {}); w.fir = !!it.fir; w.insured = !!it.insured;
      w.broken = !!it.broken;
      Z.Attach.apply(w);
      G.pack.remove(it);
      G.giveGun(w);
      if (w.broken) { w.mag = 0; w.reserve = 0; }
      else if (it.ammoFrac != null) { w.mag = Math.round(w.magSize * it.ammoFrac); w.reserve = 0; }
      Z.Audio.pickup();
      return true;
    }
    let used = false;
    if (d.food) { P.hunger = clamp(P.hunger + d.food, 0, 100); used = true; }
    if (d.drink) { P.thirst = clamp(P.thirst + d.drink, 0, 100); used = true; }
    if (d.heal) { P.hp = Math.min(P.maxHp, P.hp + d.heal * m.medMul); used = true; }
    if (d.bandage) { P.bleed = 0; used = true; }
    if (it.id === 'antib' || it.id === 'serum') { if (P.infect > 0) { P.infect = 0; G.msg('Infection cured!'); } used = true; }
    if (d.splint) { if (!P.leg) { G.msg('Your legs are fine'); return false; } P.leg = false; used = true; }
    if (!used) { G.msg(`${d.name} is for trading or crafting`); return false; }
    G.pack.remove(it); Z.Audio.pickup(); G.msg(`Used ${d.name}`);
    return true;
  };
  G.dropItem = (it) => { G.pack.remove(it); };
  G.quickHeal = () => {
    const order = P.bleed ? ['bandage', 'medkit', 'serum'] : P.infect > 5 ? ['antib', 'serum'] : P.leg ? ['splint'] : ['pills', 'medkit', 'antib', 'serum', 'bandage'];
    for (const id of order) { const it = G.pack.items.find(x => x.id === id); if (it) return G.useItem(it); }
    G.msg(P.bleed ? 'No bandages. Craft one from 2 cloth [Tab]' : P.infect > 5 ? 'No antibiotics. Craft from Painkillers + Water + Cloth [Tab]' : 'Nothing to heal with');
  };
  G.quickEat = () => {
    const wantDrink = P.thirst < P.hunger;
    const pick = (key) => G.pack.items.filter(x => Z.Prog.ITEMS[x.id][key] > 0).sort((a, b) => Z.Prog.ITEMS[b.id][key] - Z.Prog.ITEMS[a.id][key])[0];
    const it = pick(wantDrink ? 'drink' : 'food') || pick(wantDrink ? 'food' : 'drink');
    if (it) G.useItem(it); else G.msg('No food or water. Search houses and bags');
  };
  // Pre-check whether G.pack can fit `addIds` AFTER removing `need` ingredients (prevents ever losing mats on full pack!)
  function canFitAfterConsume(need, addIds) {
    if (!addIds || !addIds.length) return true;
    const skip = Object.assign({}, need || {});
    const keep = [];
    for (const it of G.pack.items) {
      if (skip[it.id] > 0) { skip[it.id]--; continue; }
      keep.push(Object.assign({}, it));
    }
    const sim = new Z.Prog.Grid(G.pack.w, G.pack.h, keep);
    for (const id of addIds) {
      if (!sim.place(id)) return false;
    }
    return true;
  }
  G.canCraft = (rc) => {
    const h = G.have();
    if (!Object.keys(rc.need).every(k => (h[k] || 0) >= rc.need[k])) return { ok: false, reason: 'Not enough materials' };
    const g = rc.give;
    if (g.ammo) {
      const w = G.weapon();
      if (!w) return { ok: false, reason: 'No weapon equipped' };
      if (w.broken) return { ok: false, reason: `Repair ${w.name} before crafting ammo` };
    }
    if (g.turretAmmo) {
      const nearNeed = Z.Base.list.some(s => s.def.id === 'turret' && Math.hypot(s.x - P.pos.x, s.z - P.pos.z) < 28 && (s.ammo || 0) < 600);
      if (!nearNeed) return { ok: false, reason: 'No turret within 28m needs ammo' };
    }
    if (g.item) {
      const addIds = Array.from({ length: g.n || 1 }, () => g.item);
      if (!canFitAfterConsume(rc.need, addIds)) return { ok: false, reason: 'Not enough backpack space' };
    }
    if (g.gun) {
      const freeSlot = G.guns.findIndex((x, k) => !x && k < G.mods.gunSlots);
      if (freeSlot < 0 && !canFitAfterConsume(rc.need, ['g:' + g.gun])) {
        return { ok: false, reason: 'Weapon slots & backpack full' };
      }
    }
    return { ok: true, reason: '' };
  };
  G.craft = (rc) => {
    const chk = G.canCraft(rc);
    if (!chk.ok) { Z.Audio && Z.Audio.deny && Z.Audio.deny(); G.msg(chk.reason); return false; }
    G.consume(rc.need);
    const g = rc.give;
    if (g.item) {
      for (let i = 0; i < (g.n || 1); i++) {
        const it = G.pack.place(g.item);
        if (it) it.fir = true;
      }
      if (Z.Campaign && Z.Campaign.onCraftItem) Z.Campaign.onCraftItem(g.item, G);
    }
    if (g.gun && Z.Guns && Z.Guns.byId[g.gun]) {
      const freeSlot = G.guns.findIndex((x, k) => !x && k < G.mods.gunSlots);
      if (freeSlot >= 0) G.giveGun(Z.Guns.make(g.gun));
      else { const gi = G.pack.place('g:' + g.gun); if (gi) gi.fir = true; else G.giveGun(Z.Guns.make(g.gun)); }
    }
    if (g.grenade) { if (g.fire) G.fireGrens += g.grenade; else G.grenades += g.grenade; }
    if (g.ammo) { const w = G.weapon(); if (w) w.reserve += Math.round(w.magSize * w.def.mags * g.ammo); }
    if (g.turretAmmo) {
      let n = 0;
      for (const s of Z.Base.list) {
        if (s.def.id === 'turret' && Math.hypot(s.x - P.pos.x, s.z - P.pos.z) < 28 && (s.ammo || 0) < 600) {
          s.ammo = Math.min(600, (s.ammo || 0) + g.turretAmmo); n++;
        }
      }
      G.msg(`Reloaded ${n} turret${n === 1 ? '' : 's'} (+${g.turretAmmo} rds)`);
    } else {
      G.msg(`Crafted ${rc.name}`);
    }
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    G.addXP && G.addXP(12);
    return true;
  };

  // ---------------------------------------------------------------- gunsmith bench in a raid: fit attachments from the backpack
  G.openBench = () => { G.onMenu && G.onMenu('bench'); };
  G.fitFromPack = (w, it) => {
    const res = Z.Attach.fit(w, Z.Prog.ITEMS[it.id].att);
    if (!res) return false;
    G.pack.remove(it);
    if (res.old) { const back = G.pack.place(res.old); if (back) back.fir = true; else G.msg('No room for the old part: it was left on the bench'); }
    applyGunMods(w); w.mag = Math.min(w.mag, w.magSize); if (G.weapon() === w) G.refreshGun();
    Z.Audio.reload(w.def, 'in');
    return true;
  };
  G.stripToPack = (w, slot) => {
    const id = w.att && w.att[slot]; if (!id) return false;
    const it = G.pack.place(id); if (!it) { G.msg('Backpack full'); return false; }
    it.fir = true; Z.Attach.remove(w, slot); applyGunMods(w); w.mag = Math.min(w.mag, w.magSize); if (G.weapon() === w) G.refreshGun();
    return true;
  };

  // ---------------------------------------------------------------- building mode (3D crosshair raycast + Valheim socket snap)
  const build = (G.build = { on: false, def: null, ghost: null, yaw: 0, manualYawOff: 0, placeYaw: 0, ok: false, x: 0, y: 0, z: 0, reason: '', snapKind: 'Ground', aimStruct: null });
  G.toggleBuild = (on = !build.on) => {
    build.on = on;
    if (!on && build.ghost) { scene.remove(build.ghost); build.ghost = null; }
    if (on && !build.def) G.selectBuild(Z.Base.DEFS[0]);
    G.onBuildMode && G.onBuildMode(on);
  };
  G.selectBuild = (def) => {
    build.def = def;
    build.manualYawOff = 0;
    if (build.ghost) scene.remove(build.ghost);
    const g = Z.Base.buildMesh(def);
    g.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.material = Z.Base.ghostMat || (Z.Base.ghostMat = new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.35, depthWrite: false })); o.castShadow = false; } });
    build.ghost = g; scene.add(g);
    build.yaw = Math.round(P.yaw / (Math.PI / 2)) * (Math.PI / 2);
    build.placeYaw = build.yaw;
    G.onBuildMode && G.onBuildMode(true);
  };
  function updateBuild() {
    if (!build.on || !build.ghost) return;
    const d = build.def, W = Z.World;
    // True 3D crosshair raycast so build ghost goes EXACTLY where the player looks (ground, foundation edge, pillar top, 2nd story!)
    const eye = camera.getWorldPosition(_v);
    const fwd = camera.getWorldDirection(_v2);
    const rayHit = W.ray(eye, fwd, 7.6);
    let rawX, rawY, rawZ, hitStruct = null;
    if (rayHit && rayHit.t >= 0.85) {
      const t = clamp(rayHit.t, 1.35, 6.8);
      rawX = eye.x + fwd.x * t;
      rawY = eye.y + fwd.y * t;
      rawZ = eye.z + fwd.z * t;
      hitStruct = (rayHit.col && rayHit.col.struct) || null;
    } else {
      const defDist = (d.id === 'foundation' || d.id === 'roof') ? 3.8 : d.block ? 3.2 : 2.8;
      rawX = eye.x + fwd.x * defDist;
      rawZ = eye.z + fwd.z * defDist;
      rawY = clamp(eye.y + fwd.y * defDist, P.pos.y - 1.5, P.pos.y + 4.2);
    }
    build.aimStruct = hitStruct;

    const snap = Z.Base.snapPos(d, rawX, rawZ, build.yaw, P, rawY, hitStruct);
    const x = snap.x, y = snap.y, z = snap.z;
    // When snapped to a deck edge/grid, keep alignment crisp to 90-deg turns (R); free ground placement rotates freely!
    const snapTurn = Math.round(build.manualYawOff / (Math.PI / 2)) * (Math.PI / 2);
    const pYaw = snap.snapped ? (snap.yaw + snapTurn) : build.yaw;
    build.x = x; build.y = y; build.z = z; build.placeYaw = pYaw;
    build.snapKind = snap.snapKind || 'Ground';
    build.ghost.position.set(x, y, z); build.ghost.rotation.y = pYaw;

    const pay = Z.Base.payable(d, G.have());
    const pred = Z.Structural ? Z.Structural.predictStability(d, x, y, z) : { stability: 1, grounded: true, ok: true };
    const chk = Z.Base.checkPlace(d, x, z, pYaw, P, y);
    build.predStability = pred.stability; build.predGrounded = pred.grounded;
    if (!pay) { build.ok = false; build.reason = 'Not enough materials'; }
    else if (pred.ok === false || pred.stability < 0.05) { build.ok = false; build.reason = 'Unstable — add a Support Pillar'; }
    else if (!chk.ok) { build.ok = false; build.reason = chk.reason; }
    else { build.ok = true; build.reason = ''; }

    if (!build.ok) Z.Base.ghostMat.color.set(0xff4030);
    else if (Z.Structural) {
      const c = Z.Structural.colorFor(pred.stability, pred.grounded);
      Z.Base.ghostMat.color.setRGB(c[0], c[1], c[2]);
    } else Z.Base.ghostMat.color.set(0x40ff80);
  }
  G.placeBuild = () => {
    const d = build.def; if (!d) return;
    updateBuild();
    const pay = Z.Base.payable(d, G.have());
    if (!pay) { G.msg('Not enough materials'); Z.Audio && Z.Audio.deny && Z.Audio.deny(); return false; }
    if (!build.ok) { G.msg(build.reason || "Can't build there"); Z.Audio && Z.Audio.deny && Z.Audio.deny(); return false; }
    G.consume(pay);
    Z.Base.place(d, build.x, build.z, build.placeYaw, build.y);
    R.structuresBuilt++; G.addXP(15);
    G.questProgress('build', 1);
    if (d.id === 'bedroll' && G.isSurvival()) {
      G.msg('Bedroll placed! You can now choose to respawn here if you die.');
      G.saveSurvival(G.activeSaveSlot || 0, true);
    }
    return true;
  };
  G.demolishBuild = () => {
    if (!build.on) return false;
    const eye = camera.getWorldPosition(_v), fwd = camera.getWorldDirection(_v2);
    const h = Z.World.ray(eye, fwd, 7.6);
    let target = (h && h.col && h.col.struct) || build.aimStruct;
    if (!target) {
      // Fallback: nearest player-built structure within 3.2m of crosshair point
      let bd = 2.2;
      for (const s of Z.Base.list) {
        const d = Math.hypot(s.x - build.x, s.z - build.z) + Math.abs(s.y - build.y) * 0.5;
        if (d < bd) { bd = d; target = s; }
      }
    }
    if (!target) { G.msg('Aim at a built piece and press Backspace / Middle-Click to demolish'); Z.Audio && Z.Audio.deny && Z.Audio.deny(); return false; }
    return Z.Base.demolish(target, G);
  };

  // ---------------------------------------------------------------- input
  const km = (act, code) => Z.Settings ? Z.Settings.keyMatches(act, code) : false;
  const kh = (act, def) => {
    if (Z.Settings) {
      const c = Z.Settings.keyCode(act);
      if (c && keys[c]) return true;
      if (act === 'sprint' && keys.ShiftRight) return true;
      return false;
    }
    return !!keys[def];
  };
  G.onOverlayToggle = (isOpen) => {
    if (isOpen && G.state === 'play') G.state = 'menu';
    else if (!isOpen && G.state === 'menu' && !(Z.Map && Z.Map.open) && !(Z.Settings && Z.Settings.open)) G.state = 'play';
  };
  function bindInput() {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      keys[e.code] = true;
      // Close Tactical Map / Settings modals cleanly with Escape or their toggle key
      if (Z.Settings && Z.Settings.open) {
        if (e.code === 'Escape' && !Z.Settings._rebindAct) { Z.Settings.toggle(false); }
        return;
      }
      if (Z.Map && Z.Map.open) {
        if (e.code === 'Escape' || km('map', e.code) || e.code === 'KeyP' || e.code === 'KeyN') {
          e.preventDefault(); Z.Map.toggle(false);
        }
        return;
      }
      if (G.state !== 'play') { G.onKeyMenu && G.onKeyMenu(e); return; }
      if (km('pack', e.code) || e.code === 'Tab') { e.preventDefault(); G.onMenu && G.onMenu('inventory'); return; }
      if (e.code === 'Escape') { if (build.on) { G.toggleBuild(false); return; } G.onMenu && G.onMenu('pause'); return; }
      if (km('map', e.code) || e.code === 'KeyP') {
        if (e.code === 'KeyN' && R && R.pendingBoons > 0) { G.onMenu && G.onMenu('boon'); return; }
        e.preventDefault(); if (Z.Map) Z.Map.toggle(true); return;
      }
      if (e.code === 'F3') { e.preventDefault(); G.showPerf = !G.showPerf; return; }
      if (e.code === 'F4') { e.preventDefault(); Z.Eco && Z.Eco.toggleDebug && Z.Eco.toggleDebug(); return; }
      // Helicopter insertion fast-drop with Space
      if (Z.Heli && Z.Heli.inCabin()) {
        if (e.code === 'Space') { Z.Heli.skipDrop(); }
        return;
      }
      // Active vehicle driving keybinds (WASD + Space handled smoothly in Z.Vehicles.update)
      if (Z.Vehicles && Z.Vehicles.active) {
        if (km('use', e.code) || e.code === 'KeyF') { Z.Vehicles.exit(G); return; }
        if (km('flashlight', e.code) || e.code === 'KeyL') { Z.Vehicles.toggleLights(); return; }
        if (km('crouch', e.code) || e.code === 'KeyC') { Z.Vehicles.toggleCam(); return; }
        if (e.code === 'KeyH') { Z.Vehicles.honk(G); return; }
        return;
      }
      if (km('trunk', e.code) || e.code === 'KeyJ') { if (Z.Vehicles && Z.Vehicles.openNearestTrunk && Z.Vehicles.openNearestTrunk(P, G)) return; }
      if (km('skills', e.code) || e.code === 'KeyK') { G.onMenu && G.onMenu('tree'); return; }
      if (km('build', e.code) || e.code === 'KeyB') { G.toggleBuild(); return; }
      if (km('inspect', e.code) || e.code === 'KeyI') { if (vm && vm.startInspect) vm.startInspect(); return; }
      if (km('flashlight', e.code) || e.code === 'KeyL') { G.flashlight = !G.flashlight; Z.Audio && Z.Audio.reload && Z.Audio.reload(G.weapon() ? G.weapon().def : { snd: {} }, 'empty'); G.msg(G.flashlight ? 'Tactical flashlight ON (Shadow Casting)' : 'Tactical flashlight OFF'); return; }
      if (km('laser', e.code) || e.code === 'KeyT') { G.laserOn = !G.laserOn; Z.Audio && Z.Audio.reload && Z.Audio.reload(G.weapon() ? G.weapon().def : { snd: {} }, 'empty'); G.msg(G.laserOn ? 'Tactical laser sight ON' : 'Tactical laser sight OFF'); return; }
      if (km('meleeCycle', e.code) || e.code === 'KeyM') {
        const list = Z.Guns.MELEE_TOOLS || [];
        if (list.length) {
          const idx = (list.findIndex(t => t.id === G.meleeTool) + 1) % list.length;
          G.meleeTool = list[idx].id;
          Z.Audio && Z.Audio.pickup && Z.Audio.pickup();
          G.msg(`Melee/Harvest Tool: ${list[idx].name} [V to swing]`);
        }
        return;
      }
      if (km('stability', e.code) || e.code === 'KeyH') { if (Z.Structural) { Z.Structural.showOverlay = !Z.Structural.showOverlay; Z.Structural.recompute(); G.msg(Z.Structural.showOverlay ? 'Valheim structural stability overlay ON' : 'Structural stability overlay OFF'); } return; }
      if (km('upgrade', e.code) || e.code === 'KeyU') {
        if (Z.Structural && Z.Base.list.length) {
          const eye = camera.getWorldPosition(_v), fwd = camera.getWorldDirection(_v2);
          const h = Z.World.ray(eye, fwd, 6.5);
          let best = (h && h.col && h.col.struct && Z.Structural.canUpgrade(h.col.struct)) ? h.col.struct : null;
          if (!best) {
            let bd = 4.2;
            for (const s of Z.Base.list) { const d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z); if (d < bd && Z.Structural.canUpgrade(s)) { bd = d; best = s; } }
          }
          if (best) Z.Structural.upgrade(best, G); else G.msg('Look at a Wood, Stone, or Concrete structure to upgrade [U]');
        }
        return;
      }
      if (build.on && (/^Digit[0-9]$/.test(e.code) || /^F[1-9]$/.test(e.code) || e.code === 'Minus' || e.code === 'Equal' || e.code === 'BracketLeft' || e.code === 'BracketRight' || e.code === 'Backslash')) {
        if (e.code === 'F3' || e.code === 'F4') return;
        e.preventDefault();
        const fMap = { F1: 15, F2: 16, F5: 17, F6: 18, F7: 19, F8: 20, F9: 21 };
        const idx = fMap[e.code] != null ? fMap[e.code] : e.code === 'Backslash' ? 14 : e.code === 'BracketRight' ? 13 : e.code === 'BracketLeft' ? 12 : e.code === 'Equal' ? 11 : e.code === 'Minus' ? 10 : e.code === 'Digit0' ? 9 : (+e.code.slice(5) - 1);
        if (Z.Base.DEFS[idx]) G.selectBuild(Z.Base.DEFS[idx]);
        return;
      }
      if (build.on && (km('reload', e.code) || e.code === 'KeyR')) { build.yaw += Math.PI / 2; build.manualYawOff += Math.PI / 2; return; }
      if (build.on && (e.code === 'Backspace' || e.code === 'Delete')) { e.preventDefault(); G.demolishBuild(); return; }
      if (km('reload', e.code) || e.code === 'KeyR') G.reload();
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') G.swap(+e.code.slice(5) - 1);
      if (km('melee', e.code) || e.code === 'KeyV') G.melee();
      if (km('grenade', e.code) || e.code === 'KeyG') G.throwGrenade();
      if (e.code === 'KeyX') G.quickHeal();
      if (e.code === 'KeyZ') G.quickEat();
      if (km('crouch', e.code) || e.code === 'KeyC' || e.code === 'ControlLeft') {
        if (P.sprinting && P.onGround && P.slideT <= 0 && P.stamina >= 14) {
          P.slideT = 0.56; P.crouchWant = true; P.stamina = Math.max(0, P.stamina - 14);
          P.slideDir.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
          Z.Audio && Z.Audio.step && Z.Audio.step(surfaceAt(), true, P.pos);
          Z.FX && Z.FX.dirtBurst && Z.FX.dirtBurst(P.pos, 0.55);
        } else P.crouchWant = !P.crouchWant;
      }
      if (km('jump', e.code) || e.code === 'Space') tryJump();
    });
    addEventListener('keyup', (e) => { keys[e.code] = false; });
    addEventListener('mousemove', (e) => { if (document.pointerLockElement || G.noLock) { mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0; } });
    addEventListener('mousedown', (e) => {
      if (G.state !== 'play') return;
      if (!document.pointerLockElement && !G.noLock) { G.lock(); return; }
      if (e.button === 0) { mouse.l = true; mouse.lPressed = true; if (build.on) G.placeBuild(); }
      if (e.button === 1) { if (build.on) { e.preventDefault(); G.demolishBuild(); } }
      if (e.button === 2) {
        if (build.on) G.toggleBuild(false);
        else if (Z.Settings && Z.Settings.data.adsToggle) mouse.r = !mouse.r;
        else mouse.r = true;
      }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2 && !(Z.Settings && Z.Settings.data.adsToggle)) mouse.r = false; });
    addEventListener('wheel', (e) => { if (G.state !== 'play') return; if (build.on) { const d = Math.sign(e.deltaY); build.yaw += d * Math.PI / 12; build.manualYawOff += d * Math.PI / 2; return; } const n = G.guns.filter(Boolean).length; if (n > 1) G.swap((G.slot + (e.deltaY > 0 ? 1 : -1) + G.mods.gunSlots) % G.mods.gunSlots); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.state === 'play' && !G.noLock) G.onMenu && G.onMenu('pause'); });
  }
  // some embeds refuse mouse capture: fall back to free-mouse look plus arrow-key look so the game stays playable
  const lockFail = () => { if (G.noLock) return; G.noLock = true; G.msg && G.msg('Mouse capture is blocked here: look with the mouse inside the window or the arrow keys'); };
  document.addEventListener('pointerlockerror', lockFail);
  G.lock = () => { try { const p = renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(lockFail); } catch (e) { lockFail(); } };
  G.clearInput = () => { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; };

  // ---------------------------------------------------------------- weapons
  G.swap = (i) => {
    if (i === G.slot || !G.guns[i] || i >= G.mods.gunSlots) return;
    G.slot = i; G.refreshGun(); Z.Audio.reload(G.weapon().def, 'out');
  };
  G.reload = () => {
    const w = G.weapon(); if (!w || reloadT > 0 || w.mag >= w.magSize || w.reserve <= 0) return;
    const d = w.def, k = G.mods.reloadMul;
    if (d.reloadKind === 'shell') { reloadPhase = 'shell'; reloadT = d.reload * k; }
    else { reloadPhase = 'mag'; reloadT = d.reload * k * (w.mag === 0 ? 1.15 : 1); }
    vm.startReload(reloadT * (reloadPhase === 'shell' ? 1 : 1));
    Z.Audio.reload(d, 'out');
    G.reloadTotal = reloadT; G.reloadMid = false;
  };
  function updateReload(dt) {
    if (reloadT <= 0) return;
    const w = G.weapon(), d = w.def;
    reloadT -= dt;
    if (reloadPhase === 'mag' && !G.reloadMid && reloadT < G.reloadTotal * 0.35) { G.reloadMid = true; Z.Audio.reload(d, 'in'); }
    if (reloadT <= 0) {
      if (reloadPhase === 'shell') {
        w.mag++; w.reserve--; Z.Audio.reload(d, 'shell');
        if (w.mag < w.magSize && w.reserve > 0) { reloadT = d.reload * G.mods.reloadMul; vm.startReload(reloadT); }
        else if (d.mode === 'pump' || d.mode === 'lever') { Z.Audio.reload(d, 'rack'); vm.cycle(0.35); }
      } else {
        const need = w.magSize - w.mag, n = Math.min(need, w.reserve);
        const wasEmpty = w.mag === 0;
        w.mag += n; w.reserve -= n;
        if (wasEmpty) Z.Audio.reload(d, 'rack');
      }
    }
  }
  function spreadNow(w) {
    const d = w.def, a = vm.ads;
    let s = lerp(d.spread[0], d.spread[1], a) * G.mods.spreadMul;
    const hs = Math.hypot(P.vel.x, P.vel.z);
    s *= 1 + hs * 0.12 * (1 - a * 0.7) + (P.onGround ? 0 : 1.5) - P.crouch * 0.2 + (P.sprinting ? 1.5 : 0);
    return s;
  }
  G.spreadNow = () => { const w = G.weapon(); return w ? spreadNow(w) : 0; };
  function fireWeapon() {
    const w = G.weapon(); if (!w) return;
    const d = w.def, m = G.mods;
    if (w.broken) { Z.Audio.reload(d, 'empty'); fireCd = 0.35; G.msg(`${w.name} is BROKEN — repair in Pack [Tab] or at the Trader Outpost!`); return; }
    if (reloadT > 0) { if (d.reloadKind === 'shell' && w.mag > 0) reloadT = 0; else return; }
    if (cycleT > 0 || swapT > 0 || meleeT > 0 || fireCd > 0 || P.vault) return;
    if (P.sprinting) return;
    if (w.mag <= 0) { Z.Audio.reload(d, 'empty'); fireCd = 0.25; if (w.reserve > 0) G.reload(); return; }
    if (!(Math.random() < m.freeShot)) w.mag--;
    fireCd = 60 / (d.rpm * m.rpmMul);
    const eye = camera.getWorldPosition(_v);
    const fwd = camera.getWorldDirection(_v2);
    const spread = spreadNow(w);
    const pellets = d.pellets || 1;
    const dmg = w.dmg * m.dmgMul;
    R.shots = (R.shots || 0) + 1;
    for (let i = 0; i < pellets; i++) {
      const dir = fwd.clone();
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * spread;
      const right = _v3.set(1, 0, 0).applyQuaternion(camera.quaternion);
      const up = new Z.M.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
      if (d.projectile === 'grenade') { launchRocket(eye.clone().addScaledVector(fwd, 0.6), dir, d, w); continue; }
      Z.Physics.fire(eye.clone().addScaledVector(fwd, 0.25), dir, { def: d, vel: d.vel, dmg, pen: d.pen + m.penBonus, range: d.range, dropMul: d.dropMul || (d.projectile === 'bolt' ? 4 : 1), force: dmg * 0.4, minFall: 0.35, kind: d.projectile || 'bullet' }, { tracer: (d.mode === 'auto' && R.shots % 3 === 0) || d.projectile === 'bolt' });
    }
    // recoil: a kick the camera partly recovers from
    const ads = vm.ads, rk = m.recoilMul * (1 - ads * 0.3) * (1 - P.crouch * 0.25) * (P.crouch > 0.5 && d.crouchRecoil ? d.crouchRecoil : 1);
    const pat = d.pattern ? d.pattern[(R.shots - 1) % d.pattern.length] : (Math.random() - 0.5);
    const up = d.recoil[0] * 0.0075 * rk, side = d.recoil[1] * 0.006 * rk * pat;
    P.pitch += up; P.yaw -= side; P.recoilP += up * 0.6; P.recoilY -= side * 0.4;
    vm.fire(rk);
    Z.Audio.gunshot(d, null, w.tier);
    Z.FX.muzzleSmoke(vm.gun.muzzle.getWorldPosition(_v3), fwd);
    G.noise = Math.max(G.noise, d.suppressed ? 0.25 : 1);
    if (Z.Eco && Z.Eco.emitHeat) Z.Eco.emitHeat(P.pos, d.suppressed ? 16 : 54, d.suppressed ? 0.45 : 1.15, 'gunshot', 'player');
    else Z.Zombies && Z.Zombies.notifySound && Z.Zombies.notifySound(P.pos, d.suppressed ? 16 : 52, d.suppressed ? 0.45 : 1.05);
    shakeAmt = Math.min(1.5, shakeAmt + d.recoil[0] * 0.03);
    if (d.mode === 'bolt' || d.mode === 'pump' || d.mode === 'lever') { const runRef = R; cycleT = Math.max(0.3, 60 / d.rpm * 0.85) * (d.mode === 'bolt' ? 1 : 0.9); vm.cycle(cycleT); setTimeout(() => { if (R === runRef && G.state === 'play') Z.Audio.cycle(d); }, 120); if (d.projectile === 'bullet') setTimeout(() => { if (R === runRef && G.state === 'play') vm.eject(); }, 200); }
    if (d.mode === 'burst' && burstLeft <= 0) burstLeft = 2; else if (d.mode === 'burst') burstLeft--;
    if (Math.random() < 0.3) Z.FX.scatterBirds();
    if (w.mag === 0 && w.reserve > 0 && d.mode !== 'bolt') { const runRef = R; setTimeout(() => { if (R === runRef && G.state === 'play' && G.weapon() === w && w.mag === 0) G.reload(); }, 220); }
  }
  // grenade launcher and other explosive rounds fly as visible projectiles and burst on impact
  function launchRocket(pos, dir, d, w) {
    const m = new Z.S.Mesh(Z.Geo.cylinder(0.025, 0.03, 0.12, 8), Z.World.M.steel || Z.World.M.iron);
    m.rotation.x = Math.PI / 2; const g = new Z.S.Group(); g.add(m); g.position.copy(pos); scene.add(g);
    rockets.push({ m: g, pos: pos.clone(), vel: dir.clone().multiplyScalar(d.vel), d, dmg: w.dmg * G.mods.blastMul * G.mods.dmgMul, t: 0 });
  }
  function updateRockets(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]; r.t += dt;
      r.vel.y -= 9.8 * 0.35 * dt;
      const step = r.vel.clone().multiplyScalar(dt), L = step.length(), dn = step.clone().divideScalar(L);
      const wh = Z.World.ray(r.pos, dn, L), zh = Z.Zombies.rayHit(r.pos, dn, L);
      let hit = null;
      if (wh) hit = r.pos.clone().addScaledVector(dn, wh.t);
      if (zh && (!wh || zh.t < wh.t)) hit = zh.point.clone();
      if (hit || r.t > 6) {
        const p = hit || r.pos;
        Z.Physics.explode(p, (r.d.blast || 5) * G.mods.blastRadius, r.dmg, { src: 'player', fire: r.d.id === 'hearth-drum' });
        scene.remove(r.m); rockets.splice(i, 1); continue;
      }
      r.pos.add(step); r.m.position.copy(r.pos); r.m.lookAt(_v.copy(r.pos).add(r.vel));
      if (Math.random() < dt * 40) Z.FX.muzzleSmoke(r.pos, _v2.set(0, 0.2, 0));
    }
  }
  G.melee = () => {
    if (meleeCd > 0 || P.vault) return;
    const tool = (Z.Guns.meleeById && Z.Guns.meleeById[G.meleeTool]) || { id: 'axe', name: 'Fire Axe', dmg: 165, harvest: 85, cd: 0.72, woodMul: 1.85, stoneMul: 1.0, metalMul: 0.9, sever: 0.52, reach: 2.45 };
    meleeT = 0.48; meleeCd = tool.cd; reloadT = Math.min(reloadT, 0);
    if (vm && vm.startMelee) vm.startMelee(tool.id, 0.48);
    Z.Audio && Z.Audio.thud && Z.Audio.thud(P.pos, 0.25);
    setTimeout(() => {
      if (!R || P.dead) return;
      const eye = camera.getWorldPosition(new Z.M.Vector3()), fwd = camera.getWorldDirection(new Z.M.Vector3());
      let best = null, bd = tool.reach || 2.4;
      for (const zb of Z.Zombies.list) {
        if (!zb.alive) continue;
        const to = _v.set(zb.pos.x - eye.x, 0, zb.pos.z - eye.z), dd = to.length();
        if (dd > bd || Math.abs(zb.pos.y + 1 - eye.y) > 1.6) continue;
        if (to.normalize().dot(_v2.set(fwd.x, 0, fwd.z).normalize()) < 0.52) continue;
        bd = dd; best = zb;
      }
      if (best) {
        const dir = _v.set(best.pos.x - eye.x, 0.2, best.pos.z - eye.z).normalize();
        const hitP = best.pos.clone().setY(best.pos.y + best.dims.H * 0.74);
        Z.FX.blood(hitP, dir, 1.8, tool.sever > 0.45);
        Z.Audio.flesh(best.pos, tool.sever > 0.45);
        if (vm && vm.triggerHitstop) vm.triggerHitstop(0.048);
        best.stagger = 1; best.vel.addScaledVector(dir, tool.id === 'sledge' ? 6.5 : 4.2);
        if (Math.random() < (tool.sever || 0.35)) {
          const parts = ['lFA', 'rFA', 'lUA', 'rUA', 'head'];
          const sevPart = best.hp <= tool.dmg * G.mods.meleeMul ? 'head' : parts[(Math.random() * 4) | 0];
          Z.Zombies.sever(best, sevPart);
        }
        hitmarkT = 0.22;
        G.damageZombie(best, tool.dmg * G.mods.meleeMul, dir, 'melee', dir.clone().multiplyScalar(tool.id === 'sledge' ? 11 : 7.5), hitP);
        shakeAmt += tool.id === 'sledge' ? 0.32 : 0.22;
      } else if (Z.Destruct && Z.Destruct.harvestSwing(eye, fwd, tool.harvest * G.mods.meleeMul, tool)) {
        if (vm && vm.triggerHitstop) vm.triggerHitstop(0.038);
        shakeAmt += 0.14;
      } else {
        Z.Audio.thud(eye, 0.3);
      }
    }, 150);
  };
  G.throwGrenade = () => {
    const fire = G.grenades <= 0 && G.fireGrens > 0;
    if (G.grenades <= 0 && !fire) { G.msg('No grenades. Craft a pipe bomb [Tab]'); return; }
    if (fire) G.fireGrens--; else G.grenades--;
    const eye = camera.getWorldPosition(new Z.M.Vector3()), fwd = camera.getWorldDirection(new Z.M.Vector3());
    const vel = fwd.clone().multiplyScalar(15).add(_v.set(0, 3.5, 0)).add(P.vel);
    const m = G.mods;
    Z.Physics.throw(eye.addScaledVector(fwd, 0.5), vel, fire ? 1.4 : 2.2, (p) => {
      if (fire) { for (const zb of Z.Zombies.list) if (zb.alive && zb.pos.distanceTo(p) < 5 * m.blastRadius) { zb.burn = 6; zb.state = 'chase'; } for (let i = 0; i < 25; i++) Z.FX.fireBurst(_v.set(p.x + (Math.random() - 0.5) * 4, p.y, p.z + (Math.random() - 0.5) * 4), 2); Z.Audio.boom(p, 2); Z.Physics.explode(p, 2.5, 40, { src: 'player' }); }
      else Z.Physics.explode(p, 6 * m.blastRadius, 320 * m.blastMul, { src: 'player' });
    });
    vm.kick -= 0.1; vm.kickRot -= 0.3;
  };

  // ---------------------------------------------------------------- movement
  function tryJump() {
    if (P.vault || !P.onGround || P.dead) return;
    // vault over something waist-high in front, else jump
    const W = Z.World, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
    const ax = P.pos.x + fx * 0.75, az = P.pos.z + fz * 0.75;
    if (W.blocked(ax, az, 0.2, P.pos.y + 0.15, 0.7) && !W.blocked(ax, az, 0.2, P.pos.y + 1.3, 0.5)) {
      for (const far of [1.5, 1.9, 2.3]) {
        const bx = P.pos.x + fx * far, bz = P.pos.z + fz * far, by = W.groundAt(bx, bz, P.pos.y + 1.4);
        if (!W.blocked(bx, bz, 0.34, by, 1.7) && Math.abs(by - P.pos.y) < 1.4) { P.vault = { t: 0, dur: 0.5, from: P.pos.clone(), to: new Z.M.Vector3(bx, by, bz), peak: Math.max(P.pos.y, by) + 1.05 }; Z.Audio.step('wood', true, P.pos); return; }
      }
    }
    if (P.leg) { P.vel.y = 3.5; } else P.vel.y = 6.2 * G.mods.jumpMul;
    P.onGround = false; P.stamina = Math.max(0, P.stamina - 8);
  }
  function updatePlayer(dt) {
    const W = Z.World, m = G.mods;
    // look
    const sens = 0.0022 * (G.save.settings.sens || 1) * (1 - vm.ads * 0.45) / (camera.aimK || camera.zoomK || 1);
    { const kl = 900 * dt; if (keys.ArrowLeft) mouse.dx -= kl; if (keys.ArrowRight) mouse.dx += kl; if (keys.ArrowUp) mouse.dy -= kl * 0.6; if (keys.ArrowDown) mouse.dy += kl * 0.6; }
    P.yaw -= mouse.dx * sens; P.pitch -= mouse.dy * sens * (G.save.settings.invert ? -1 : 1);
    G.lookDX = mouse.dx; G.lookDY = mouse.dy; mouse.dx = mouse.dy = 0;
    // recoil recovery
    const rec = Math.min(1, dt * 5); P.pitch -= P.recoilP * rec; P.recoilP -= P.recoilP * rec; P.yaw -= P.recoilY * rec; P.recoilY -= P.recoilY * rec;
    P.pitch = clamp(P.pitch, -1.5, 1.5);
    // vaulting takes over
    if (P.vault) {
      const v = P.vault; v.t += dt; const k = clamp(v.t / v.dur, 0, 1);
      P.pos.x = lerp(v.from.x, v.to.x, smooth(0, 1, k)); P.pos.z = lerp(v.from.z, v.to.z, smooth(0, 1, k));
      P.pos.y = k < 0.5 ? lerp(v.from.y, v.peak, smooth(0, 1, k * 2)) : lerp(v.peak, v.to.y, smooth(0, 1, (k - 0.5) * 2));
      if (k >= 1) { P.vault = null; P.vel.set(0, 0, 0); P.landDip = 0.5; }
      return;
    }
    const f = (kh('forward', 'KeyW') ? 1 : 0) - (kh('back', 'KeyS') ? 1 : 0), s = (kh('right', 'KeyD') ? 1 : 0) - (kh('left', 'KeyA') ? 1 : 0);
    // crouch (stay crouched if overhead ceiling/overhang blocks standing up)
    const headCeil = W.ceilingAt(P.pos.x, P.pos.z, P.pos.y);
    const mustCrouch = headCeil - P.pos.y < 1.78;
    P.crouch = damp(P.crouch, (P.crouchWant || mustCrouch) ? 1 : 0, 10, dt);
    // carrying weight
    const kg = carriedKg();
    const over = Math.max(0, kg - G.carryCap());
    G.overweight = over;
    const wantSprint = kh('sprint', 'ShiftLeft') && f > 0 && !P.leg && P.crouch < 0.3 && !mouse.r;
    const tireless = G.perks.has('fleetfoot');
    P.sprinting = wantSprint && (P.stamina > 0 || tireless) && !P.exhausted && over < 10;
    let speed = 4.2 * m.moveMul;
    if (P.sprinting) speed = 6.8 * m.moveMul * m.sprintMul;
    if (P.crouch > 0.5) speed = 2.1 * m.crouchMul;
    if (vm.ads > 0.5) speed *= 0.6;
    if (P.leg) speed *= 0.6;
    speed *= clamp(1 - over * 0.035, 0.45, 1);
    if (R.rushT > 0) speed *= 1.25;
    { const w = G.weapon(); if (w && w.def.moveMul) speed *= w.def.moveMul; }
    // stamina (Campfire Comfort accelerates stamina recovery by +55%)
    const stamRec = (P.exhausted ? 12 : 22) * (G.comfort ? 1.55 : 1);
    if (P.sprinting && !tireless) { P.stamina -= dt * 17 / m.staminaMul; if (P.stamina <= 0) { P.exhausted = true; } }
    else P.stamina = Math.min(100, P.stamina + dt * stamRec);
    if (P.exhausted && P.stamina > 35) P.exhausted = false;
    // input to velocity (or tactical slide momentum)
    const sin = Math.sin(P.yaw), cos = Math.cos(P.yaw);
    if (P.slideT > 0) {
      P.slideT = Math.max(0, P.slideT - dt);
      const slideSpd = 9.4 * (0.35 + 0.65 * (P.slideT / 0.56)) * m.moveMul;
      P.vel.x = damp(P.vel.x, P.slideDir.x * slideSpd, 10, dt);
      P.vel.z = damp(P.vel.z, P.slideDir.z * slideSpd, 10, dt);
    } else {
      let wx = -sin * f + cos * s, wz = -cos * f - sin * s; const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
      const acc = P.onGround ? 11 : 1.8;
      P.vel.x = damp(P.vel.x, wx * speed, acc, dt); P.vel.z = damp(P.vel.z, wz * speed, acc, dt);
    }
    P.vel.y -= 20 * dt;
    // Anti-tunneling sub-stepped movement with smooth wall sliding
    const h = lerp(1.75, 1.15, P.crouch); P.h = h;
    const moveX = P.vel.x * dt, moveZ = P.vel.z * dt;
    const moveDist = Math.hypot(moveX, moveZ);
    const subSteps = Math.max(1, Math.min(8, Math.ceil(moveDist / 0.14)));
    const sxStep = moveX / subSteps, szStep = moveZ / subSteps;
    for (let st = 0; st < subSteps; st++) {
      const bx = P.pos.x, bz = P.pos.z;
      P.pos.x += sxStep; P.pos.z += szStep;
      if (W.pushOut(P.pos, P.radius, P.pos.y, h)) {
        // Project velocity smoothly along contact wall normal to prevent corner snagging
        const rx = P.pos.x - (bx + sxStep), rz = P.pos.z - (bz + szStep);
        const rl = Math.hypot(rx, rz);
        if (rl > 1e-5) {
          const nx = rx / rl, nz = rz / rl;
          const vn = P.vel.x * nx + P.vel.z * nz;
          if (vn < 0) { P.vel.x -= nx * vn; P.vel.z -= nz * vn; }
        }
      }
    }
    // lean (blocked by walls)
    const leanWant = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
    let lw = leanWant;
    if (lw) { const lx = P.pos.x + cos * lw * 0.45, lz = P.pos.z - sin * lw * 0.45; if (W.blocked(lx, lz, 0.15, P.pos.y + 1.2, 0.4)) lw = 0; }
    P.lean = damp(P.lean, lw, 9, dt);
    const prevY = P.pos.y;
    P.pos.y += P.vel.y * dt;
    const gy = W.groundAt(P.pos.x, P.pos.z, prevY);
    const ceil = W.ceilingAt(P.pos.x, P.pos.z, prevY);
    if (P.pos.y + h > ceil && P.vel.y > 0) { P.vel.y = 0; P.pos.y = ceil - h; }
    // River wading & buoyant swimming physics
    const rvP = W.riverInfo ? W.riverInfo(P.pos.x, P.pos.z) : null;
    const subDepth = (rvP && rvP.inWater) ? (rvP.waterY - P.pos.y) : -1;
    P.inWater = subDepth > 0.08;
    P.swimming = subDepth > 0.92;
    if (P.swimming) {
      const floatY = rvP.waterY - 0.95;
      if (P.pos.y < floatY) { P.pos.y = damp(P.pos.y, floatY, 7, dt); P.vel.y = Math.max(0, P.vel.y); }
      P.vel.x *= Math.pow(0.84, dt * 10); P.vel.z *= Math.pow(0.84, dt * 10);
      if (keys.Space) P.vel.y = Math.max(P.vel.y, 2.2);
      P.onGround = true;
    } else if (P.inWater) {
      P.vel.x *= Math.pow(0.92, dt * 10); P.vel.z *= Math.pow(0.92, dt * 10);
    }
    if (P.pos.y <= gy || (P.onGround && P.vel.y <= 0 && P.pos.y - gy < 0.45 && !P.swimming)) {
      if (!P.onGround) {
        const vy = -P.vel.y;
        P.landDip = clamp(vy / 12, 0.1, 1);
        if (vy > 4) {
          Z.Audio.step(surfaceAt(), true, P.pos, R ? R.wx.rain : 0);
          if (P.inWater && Z.FX && Z.FX.waterSplash) Z.FX.waterSplash(P.pos, 1.2);
        }
        if (vy > 11.5 && !m.noFall && !P.inWater) { G.hurtPlayer((vy - 11.5) * 8, null, 'fall'); if (vy > 13.5) { P.leg = true; G.msg('Your leg is broken. Craft or use a splint'); } }
      }
      if (!P.swimming) { P.pos.y = gy; P.vel.y = 0; P.onGround = true; }
    } else if (!P.swimming) P.onGround = false;
    // head bob and footsteps
    const hs = Math.hypot(P.vel.x, P.vel.z);
    P.bob = damp(P.bob, P.onGround ? clamp(hs / 5, 0, 1.4) : 0, 8, dt);
    const prevPhase = P.bobPhase;
    P.bobPhase += dt * hs * (P.sprinting ? 1.75 : 2.1);
    if (Math.floor(prevPhase / Math.PI) !== Math.floor(P.bobPhase / Math.PI) && P.onGround && hs > 1) {
      const surf = P.inWater ? 'water' : surfaceAt();
      Z.Audio.step(surf, P.sprinting, P.pos, G.indoors ? 0 : (R ? R.wx.rain : 0));
      if (P.inWater && Z.FX && Z.FX.waterSplash) Z.FX.waterSplash(P.pos, P.sprinting ? 0.9 : 0.5);
      else if (!G.indoors && (surf === 'mud' || surf === 'snow' || surf === 'grass') && Z.FX && Z.FX.footprint) {
        Z.FX.footprint(P.pos, P.yaw, (Math.floor(P.bobPhase / Math.PI) & 1) === 0, surf === 'snow');
      }
      if (P.crouch < 0.5) G.noise = Math.max(G.noise, P.sprinting ? 0.25 : 0.1);
    }
    P.landDip = damp(P.landDip, 0, 6, dt);
    // fell off the world? put them back
    if (P.pos.y < W.heightAt(P.pos.x, P.pos.z) - 5) P.pos.y = W.heightAt(P.pos.x, P.pos.z) + 1;
  }
  function surfaceAt() {
    const W = Z.World;
    // Upgrade #16: Exact surface detection underfoot (metal cars/roofs/fire-escapes, stone stairs, wood decks, snow, wet mud!)
    const cs = W.colsAt(P.pos.x, P.pos.z);
    if (cs) {
      for (const c of cs) {
        if (c.off) continue;
        const top = c.t === 'f' ? c.y : c.t === 'r' ? Math.max(c.ya, c.yb) : c.y1;
        if (Math.abs(top - P.pos.y) < 0.35 && c.mat) return c.mat;
      }
    }
    if (P.pos.y - W.heightAt(P.pos.x, P.pos.z) > 0.25) return 'wood';
    const th = W.theme; if (th && th.snow > 0.5) return 'snow';
    const c = W.chunkAt(P.pos.x, P.pos.z);
    if (c && (c.biome === 'town' || c.biome === 'city')) return 'concrete';
    return R && R.wx.rain > 0.3 ? 'mud' : 'grass';
  }

  // ---------------------------------------------------------------- camera and body
  function updateCamera(dt, t) {
    if (Z.Heli && Z.Heli.inCabin()) {
      if (body && body.mesh) body.mesh.visible = false;
      return;
    }
    if (Z.Vehicles && Z.Vehicles.active) {
      Z.Vehicles.updateCamera(camera, dt);
      if (body && body.mesh) body.mesh.visible = false;
      return;
    }
    const eyeH = P.h - 0.1;
    const sin = Math.sin(P.yaw), cos = Math.cos(P.yaw);
    const bobY = Math.sin(P.bobPhase * 2) * 0.035 * P.bob * (1 - vm.ads * 0.8), bobX = Math.cos(P.bobPhase) * 0.025 * P.bob * (1 - vm.ads * 0.8);
    const lean = P.lean * 0.38;
    camera.position.set(P.pos.x + cos * (lean + bobX), P.pos.y + eyeH + bobY - P.landDip * 0.12 - Math.abs(P.lean) * 0.06, P.pos.z - sin * (lean + bobX));
    shakeAmt = damp(shakeAmt, 0, 5, dt);
    G.killKick = damp(G.killKick || 0, 0, 14, dt);
    const sh = shakeAmt * shakeAmt * 0.02;
    const slideRoll = P.slideT > 0 ? 0.14 * (P.slideT / 0.56) : 0;
    camera.rotation.set(P.pitch + (Math.random() - 0.5) * sh, P.yaw + (Math.random() - 0.5) * sh, -P.lean * 0.13 + Math.sin(P.bobPhase) * 0.006 * P.bob - (G.strafeRoll || 0) + slideRoll + G.killKick * 0.018);
    G.strafeRoll = damp(G.strafeRoll || 0, ((keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0)) * 0.012, 6, dt);
    // aim zoom
    const w = G.weapon();
    // the main view only zooms a little; a magnified scope shows its own picture in the eyepiece
    const sg = w ? w.def.look.sight : '', scoped = sg === 'scope' || sg === 'scopeShort';
    const zoom = w ? (scoped ? 1.12 : sg === 'dot' || sg === 'holo' ? 1.25 : 1.15) : 1;
    camera.zoomK = lerp(1, zoom, vm.ads);
    camera.aimK = scoped && vm.gun && vm.gun.scope ? lerp(1, vm.gun.scope.zoom, vm.ads * vm.ads) : camera.zoomK;
    const baseFov = (G.save.settings.fov || 80) * (P.sprinting ? 1.06 : P.slideT > 0 ? 1.09 : 1) + G.killKick * 2.2;
    camera.fov = damp(camera.fov, baseFov / camera.zoomK, 14, dt);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    // True First-Person body: carefully anchored beneath eye so looking down clearly shows plate carrier, mag pouches, belt, knees & boots
    const B = Z.Zombies.B, b = body.bones, d = body.dims;
    const down = clamp(-P.pitch / 1.35, 0, 1), dk = down * down * (3 - 2 * down);
    const back = lerp(0.26, 0.22, dk) + P.crouch * 0.04;
    body.mesh.position.set(P.pos.x + sin * back, P.pos.y - P.crouch * 0.04, P.pos.z + cos * back);
    body.mesh.rotation.set(0, P.yaw + Math.PI, 0);
    const hs = Math.hypot(P.vel.x, P.vel.z), ph = P.bobPhase, sw = Math.sin(ph), cw = Math.cos(ph), str = clamp(hs / 5, 0, 1.2) * 0.78;
    const fwdMove = -(P.vel.x * -sin + P.vel.z * -cos) < 0 ? -1 : 1;
    const cr = P.crouch;
    b[B.root].position.y = d.legLen - 0.03 - cr * 0.48 - Math.abs(cw) * 0.03 * str;
    b[B.root].rotation.set(P.slideT > 0 ? -0.45 * (P.slideT / 0.56) : 0, 0, 0);
    b[B.spine].rotation.set(lerp(0.10 + cr * 0.34 + (P.sprinting ? 0.16 : 0), -0.28 + cr * 0.26, dk), 0, -P.lean * 0.24);
    b[B.chest].rotation.set(lerp(clamp(-P.pitch * 0.18, -0.25, 0.2), -0.18, dk), 0, 0);
    const fw = dk * 0.30; // legs, knee pads & boots visibly stepped forward beneath chest rig when looking down
    b[B.lTh].rotation.set(-sw * str * fwdMove - cr * 1.22 - fw, 0, 0.06); b[B.rTh].rotation.set(sw * str * fwdMove - cr * 1.22 - fw, 0, -0.06);
    b[B.lSh].rotation.set(Math.max(0, cw) * str * 1.3 + cr * 1.95, 0, 0); b[B.rSh].rotation.set(Math.max(0, -cw) * str * 1.3 + cr * 1.95, 0, 0);
    b[B.lF].rotation.set(-cr * 0.65, 0, 0); b[B.rF].rotation.set(-cr * 0.65, 0, 0);
    if (P.slideT > 0) { b[B.lTh].rotation.x = -1.35; b[B.lSh].rotation.x = 0.25; b[B.rTh].rotation.x = -0.7; b[B.rSh].rotation.x = 1.65; }
    if (P.vault) { b[B.lTh].rotation.x = -1.2; b[B.rTh].rotation.x = -0.4; b[B.lSh].rotation.x = 1.4; }
    if (!P.onGround && !P.vault) { b[B.lTh].rotation.x = -0.5; b[B.lSh].rotation.x = 0.9; b[B.rTh].rotation.x = 0.1; b[B.rSh].rotation.x = 0.4; }
    body.mesh.visible = G.state === 'play' || G.state === 'paused' || G.state === 'menu';
    // test hook: a side camera to check the body pose from outside
    if (G._debugCam) { body.mesh.updateMatrixWorld(true); const s = G._debugCam; camera.position.set(P.pos.x + Math.cos(P.yaw) * s, P.pos.y + 1.2, P.pos.z - Math.sin(P.yaw) * s); camera.lookAt(P.pos.x, P.pos.y + 1.0, P.pos.z); camera.updateMatrixWorld(true); }
  }

  // ---------------------------------------------------------------- the run director: spawns, ecosystem archetypes, events, bosses
  const SPAWN_W = (t) => ({
    walker: 10,
    runner: t > 60 ? 2.4 + t / 115 : 0.8,
    screamer: t > 75 ? 0.75 + t / 340 : 0,
    stalker: t > 85 ? 0.85 + t / 310 : 0,
    spitter: t > 110 ? 0.85 + t / 320 : 0,
    crawler: 1.4,
    climber: t > 110 ? 0.9 + t / 260 : 0,
    bloater: t > 140 ? 1.0 + t / 290 : 0,
    demolisher: t > 200 ? 0.5 + t / 360 : 0,
    brute: t > 210 ? 0.55 + t / 500 : 0,
    juggernaut: t > 260 ? 0.45 + t / 520 : 0,
  });
  G.onScreamerAlert = (screamPos, playerPos) => {
    if (!R || !Z.Zombies) return;
    const cap = Z.quality ? Z.quality.maxZ : 32;
    G.msg && G.msg('A Screamer shrieked — nearby infected are converging!');
    let added = 0;
    for (let i = 0; i < 3 && Z.Zombies.list.length < cap; i++) {
      const sp = spawnSpot(22, 38, playerPos || P.pos);
      if (sp) {
        const zb = G.spawnZombie(i === 0 ? 'runner' : 'walker', sp[0], sp[1], { wander: false });
        if (zb) { zb.lastSeen.copy(playerPos || P.pos); zb.memoryT = 16; added++; }
      }
    }
    return added;
  };
  function pickType(t) { const w = SPAWN_W(t); let s = 0; for (const k in w) s += w[k]; let x = Math.random() * s; for (const k in w) { x -= w[k]; if (x <= 0) return k; } return 'walker'; }
  function spawnSpot(minD, maxD, center = P.pos, avoid = null) {
    const W = Z.World;
    for (let i = 0; i < 14; i++) {
      // prefer spots behind or beside the player
      const a = P.yaw + Math.PI + (Math.random() - 0.5) * (i < 7 ? 3.2 : 6.28), d = minD + Math.random() * (maxD - minD);
      const x = center.x - Math.sin(a) * d * (i % 2 ? 1 : -1) * 0 + Math.sin(a + Math.PI) * d, z = center.z + Math.cos(a + Math.PI) * d;
      if (!W.isLoaded(x, z)) continue;
      const y = W.heightAt(x, z);
      if (W.blocked(x, z, 0.5, y, 1.6) || W.buildingAt(x, z)) continue;
      if (avoid && Math.hypot(x - avoid.x, z - avoid.z) < avoid.r + 25) continue; // nothing new appears around a fortified base
      return [x, z];
    }
    return null;
  }
  G.spawnZombie = (type, x, z, opts = {}) => {
    const t = R ? R.t : 0;
    const zb = Z.Zombies.spawn(type, x, z, { hpMul: (1 + t / 420) * (opts.hpMul || 1), spdMul: opts.spdMul || 1, wander: opts.wander, rise: opts.rise });
    if (opts.dir != null) { zb.wanderDir = opts.dir; }
    return zb;
  };
  // ---------------------------------------------------------------- pacing: modes, phases, day and night, attention
  // Modes are picked on the hub. Density scales how many dead are about, escalation how fast
  // the run gets harder. The run breathes: calm, build-up, peak and relief phases, quiet days,
  // dangerous nights, a scheduled blood moon, a quiet zone round a fortified base, and an
  // attention meter fed by noise and light.
  const MODES = {
    survival: {
      name: 'Survival',
      sub: '7DTD × Valheim × Minecraft × DayZ × Rust',
      ruleset: 'survival',
      density: 0.85, escalation: 0.75, bloodEvery: 7,
      desc: 'Pure open-world survival: NO wall-buys, NO perk machines, NO CoD power-up drops, NO raid timer. Scavenge gun safes & cabinets, chop/mine resources, craft weapons & storage chests, place a bedroll, engineer Valheim forts, survive the 7-day Blood Moon!',
    },
    arcade: {
      name: 'Arcade',
      sub: 'CoD Zombies × Extraction Shooter',
      ruleset: 'arcade',
      density: 1.0, escalation: 1.0, bloodEvery: 2,
      desc: 'All-out action zombie shooter: chalked wall-buys, Perk Machines, Mystery Scavenger Caches, Pack-a-Punch Forge, power-up drops, points, and 45-min extraction raids — with full destruction, drivable vehicles, Valheim building & ARC Raiders AI!',
    },
  };
  const ARCADE_PRESETS = {
    explorer: { name: 'Explorer', density: 0.5, escalation: 0.6, bloodEvery: 3 },
    standard: { name: 'Standard', density: 1.0, escalation: 1.0, bloodEvery: 2 },
    hardcore: { name: 'Hardcore', density: 1.5, escalation: 1.5, bloodEvery: 1 },
  };
  G.MODES = MODES;
  G.ARCADE_PRESETS = ARCADE_PRESETS;
  G.getMode = () => {
    let m = null; try { m = JSON.parse(localStorage.getItem('hty_mode') || 'null'); } catch (e) { m = null; }
    // Migrate legacy explorer/standard/hardcore saves cleanly to Arcade; default fresh players to Survival!
    if (!m) m = { id: 'survival' };
    if (ARCADE_PRESETS[m.id]) m = Object.assign({ preset: m.id }, ARCADE_PRESETS[m.id], m, { id: 'arcade' });
    if (!MODES[m.id]) m = { id: 'survival' };
    const b = MODES[m.id];
    const preset = m.id === 'arcade' ? (ARCADE_PRESETS[m.preset] ? m.preset : 'standard') : null;
    const pb = preset ? ARCADE_PRESETS[preset] : b;
    const density = clamp(m.density != null ? +m.density : pb.density, 0.25, 2);
    const escalation = clamp(m.escalation != null ? +m.escalation : pb.escalation, 0.25, 2);
    const bloodEvery = clamp(m.bloodEvery != null ? (+m.bloodEvery | 0) : pb.bloodEvery, 1, 7);
    return { id: m.id, name: b.name, sub: b.sub, ruleset: b.ruleset, preset, density, escalation, bloodEvery, reward: clamp(0.6 + density * 0.2 + escalation * 0.2, 0.6, 1.4) };
  };
  G.setMode = (m) => { try { localStorage.setItem('hty_mode', JSON.stringify(m)); } catch (e) { /* private mode */ } };
  const DUSK = 0.72, FULLDARK = 0.79, DAWN = 0.25;
  G.untilTod = (target) => ((target - G.tod + 1) % 1) * 960; // seconds until the clock reaches target
  // the base: the densest cluster of four or more player structures
  function findBase() {
    const L = Z.Base.list; if (L.length < 4) return null;
    let best = null, bn = 0;
    for (const s of L) { let n = 0; for (const o of L) if ((o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 324) n++; if (n > bn) { bn = n; best = s; } }
    if (bn < 4) return null;
    let cx = 0, cz = 0, lights = 0; const mem = L.filter(o => (o.x - best.x) ** 2 + (o.z - best.z) ** 2 < 324);
    for (const o of mem) { cx += o.x; cz += o.z; if (o.def.id === 'light') lights++; }
    cx /= mem.length; cz /= mem.length;
    let r = 0; for (const o of mem) r = Math.max(r, Math.hypot(o.x - cx, o.z - cz));
    return { x: cx, z: cz, r: Math.max(12, r + 6), n: mem.length, lights };
  }
  G.baseZone = () => (R && R.base) || null;
  G.inQuietZone = () => { const bz = R && R.base; return !!bz && Math.hypot(P.pos.x - bz.x, P.pos.z - bz.z) < bz.r; };
  const PHASE_T = { calm: [50, 80], build: [40, 60], peak: [30, 45], relief: [20, 30] };
  function setPhase(name, mul = 1) { const p = R.pace, [a, b] = PHASE_T[name]; p.phase = name; p.t = (a + Math.random() * (b - a)) * mul; p.len = p.t; p.high = 0; G.onPhase && G.onPhase(name); }
  G.pacePush = (n) => { if (R && R.pace) R.pace.int = clamp(R.pace.int + n, 0, 100); };
  function updatePace(dt, night, quiet) {
    const p = R.pace, M = R.mode, bigEvent = R.event && (R.event.type === 'bloodmoon' || R.event.type === 'siege' || R.event.type === 'horde');
    // intensity: zombies on you, damage taken and kills push it up; it settles on its own
    let close = 0; for (const zb of Z.Zombies.list) if (zb.alive && zb.state === 'chase' && (zb.pos.x - P.pos.x) ** 2 + (zb.pos.z - P.pos.z) ** 2 < 225) close++;
    p.int = clamp(p.int + close * dt * 1.6 - dt * 4, 0, 100);
    if (bigEvent) { if (p.phase !== 'peak') setPhase('peak'); p.t = Math.max(p.t, 5); return; } // an event is a peak until it ends
    p.t -= dt;
    if (p.phase === 'calm' && p.t <= 0) setPhase('build', 1 / Math.sqrt(M.escalation));
    else if (p.phase === 'build' && (p.t <= 0 || p.int > 75)) {
      setPhase('peak');
      // random events only start at a peak, after their own cooldown
      if (R.nextEvent <= 0 && !R.bloodTonight) { R.nextEvent = (95 + Math.random() * 50) / M.escalation; const opts = ['horde', 'fog', 'drop', 'siege']; G.startEvent(opts[(Math.random() * opts.length) | 0]); }
    } else if (p.phase === 'peak') { if (p.int > 85) p.high += dt; if (p.t <= 0 || p.high > 20) setPhase('relief'); }
    else if (p.phase === 'relief' && p.t <= 0 && (p.int < 40 || p.t < -40)) setPhase('calm', (night > 0.5 ? 0.6 : 1.2) * (quiet ? 1.7 : 1) / Math.sqrt(M.escalation));
  }
  function phaseMul() {
    const p = R.pace;
    if (p.phase === 'calm') return 0.35;
    if (p.phase === 'build') return 0.5 + 0.5 * (1 - p.t / Math.max(1, p.len));
    if (p.phase === 'peak') return 1.1;
    return 0;
  }
  function updateClock() {
    // count dusks; warn about a blood moon at dusk, start it at full dark
    const tod = G.tod, prev = R.lastTod == null ? tod : R.lastTod; R.lastTod = tod;
    const crossed = (x) => prev !== tod && (prev < tod ? prev < x && tod >= x : prev < x || tod >= x);
    if (crossed(DAWN)) {
      R.day++;
      if (G.isSurvival()) {
        refreshTraderStock();
        G.banner(`Day ${R.day} · 06:00`, 'Trader Outpost is now OPEN · New supplies in stock', 3.4);
      } else if (R.day > 1) G.banner(`Day ${R.day}`, 'The dead slow down in the light', 3);
    }
    if (G.isSurvival() && crossed(0.91)) {
      G.msg('21:50 — Trader Outpost shuttered for the night! Reopens at 06:00 dawn.');
    }
    if (crossed(DUSK)) {
      R.nightN++;
      if (R.nightN % R.mode.bloodEvery === 0) { R.bloodTonight = true; G.banner('Blood moon tonight', 'The horde comes at full dark. Get somewhere you can hold', 5); Z.Audio.radio(); }
      else G.banner('Night is falling', 'More of them, and faster', 3);
    }
    if (R.bloodTonight && crossed(FULLDARK)) { R.bloodTonight = false; G.startEvent('bloodmoon'); }
  }
  function updateAttention(dt, night) {
    const wx = R.wx, bz = R.base;
    const muffle = 1 - Math.min(0.5, wx.rain * 0.4 + wx.storm * 0.2); // rain and storms cover your noise
    let gain = G.noise * 14 * muffle;
    // lights at night: floodlights at the base, and fires
    if (night > 0.4) { let lit = 0; for (const s of Z.Base.list) if (s.def.id === 'light' && (s.x - P.pos.x) ** 2 + (s.z - P.pos.z) ** 2 < 2500) lit++; gain += Math.min(4, lit) * 0.9 * night; }
    if (R.event && R.event.type === 'fog') gain *= 0.7;
    R.attn = clamp(R.attn + gain * dt - dt * (2.5 + R.attn * 0.03), 0, 100);
    G.attention = R.attn;
    R.attnT -= dt;
    if (R.attn > 70 && R.attnT <= 0 && !(R.event && R.event.type === 'bloodmoon')) {
      // too loud: a pack comes straight for you
      R.attnT = 60; R.attn -= 30;
      const sp = spawnSpot(40, 60); if (sp) { const n = Math.round((4 + Math.floor(R.te / 120)) * R.mode.density) + 2; for (let i = 0; i < n; i++) G.spawnZombie(pickType(R.te), sp[0] + (Math.random() - 0.5) * 6, sp[1] + (Math.random() - 0.5) * 6); G.banner('Something heard that', 'A pack is coming your way', 2.5); }
    }
  }
  function director(dt) {
    const t = R.t, ZL = Z.Zombies.list, M = R.mode;
    const te = R.te = t * M.escalation; // difficulty follows escalated time
    R.baseT -= dt; if (R.baseT <= 0) { R.baseT = 1; R.base = findBase(); }
    const quiet = G.inQuietZone();
    const day = Z.World.dayness || 0, night = 1 - day;
    updateClock();
    updatePace(dt, night, quiet);
    updateAttention(dt, night);
    const e = R.event, bigEvent = e && (e.type === 'bloodmoon' || e.type === 'siege');
    G.threat = Math.min(10, 1 + Math.floor(te / 90));
    G.zombieSpeedMul = (1 + Math.min(0.35, te / 1500)) * (0.88 + night * 0.2) + (e && e.type === 'bloodmoon' ? 0.2 : 0);
    G.zombieDmgMul = 1 + te / 700;
    const dayMul = lerp(0.75, 1.38, night);
    const phase = R.pace.phase;
    // Core 80/15/5 World Balance: Zombies ALWAYS dominate the post-apocalyptic world from minute 1!
    let cap = Math.max(14, (14 + te / 12) * M.density * phaseMul() * dayMul * (quiet && !bigEvent ? 0.72 : 1) + R.attn * 0.14);
    if (e && e.type !== 'fog') cap += 14 * M.density;
    if (R.extract) cap += 12 * M.density;
    G.spawnWant = cap; // before the hardware limit
    const grace = G.inGrace();
    if (grace && !bigEvent) cap = Math.min(cap, G.isSurvival() ? 8 : 12);
    cap = Math.min(Z.quality.maxZ, Math.round(cap));
    G.spawnCap = cap;
    // nothing new during relief unless something is forcing it (still maintain minimum undead presence)
    const relief = phase === 'relief' && !e && !R.extract && ZL.length >= 10;
    R.spawnT -= dt;
    if (R.spawnT <= 0 && ZL.length < cap && !relief) {
      const fastFill = ZL.length < 10 ? 0.45 : 1.0;
      R.spawnT = Math.max(0.28, (2.1 - te / 260) * fastFill) * (night > 0.5 ? 0.7 : 1.05) / Math.sqrt(M.density) * (R.attn > 40 ? 0.75 : 1);
      // days are mostly far wanderers; nights and peaks bring them close
      const near = !grace && Math.random() < (phase === 'peak' ? 0.6 : 0.2 + night * 0.35);
      const sp = spawnSpot(near ? 18 : 30, near ? 30 : 55, P.pos, bigEvent ? null : R.base);
      const rise = near && (night > 0.5 || phase === 'peak') && !(quiet && !bigEvent) && Math.random() < 0.7;
      // during the landing grace period new arrivals are slow wanderers, not hunters sent straight at the player
      let type = pickType(te); if (grace && type === 'runner') type = 'walker';
      if (sp) G.spawnZombie(type, sp[0], sp[1], { rise, wander: grace || (!near && Math.random() < (night > 0.5 ? 0.5 : 0.8)) });
    }
    // wandering hordes cross the land; by day they pass by unless they notice you
    R.hordeT -= dt;
    if (R.hordeT <= 0 && !grace) {
      R.hordeT = (70 + Math.random() * 50) / M.escalation * (day > 0.5 ? 1.5 : 1);
      const sp = relief ? null : spawnSpot(55, 75, P.pos, R.base);
      if (sp && ZL.length < cap + 8) { const dir = Math.atan2(P.pos.z - sp[1], P.pos.x - sp[0]) + (Math.random() - 0.5) * (day > 0.5 ? 1.6 : 0.8); const n = Math.round((6 + Math.floor(te / 90)) * M.density * (day > 0.5 ? 0.6 : 1)); for (let i = 0; i < n; i++) G.spawnZombie(pickType(te), sp[0] + (Math.random() - 0.5) * 7, sp[1] + (Math.random() - 0.5) * 7, { wander: true, dir }); }
    }
    // timed events
    R.nextEvent -= dt;
    if (e) {
      e.t -= dt;
      if (e.type === 'horde' || e.type === 'siege' || e.type === 'bloodmoon') {
        e.waveT -= dt;
        if (e.t < e.dur && e.waveT <= 0 && ZL.length < cap + 10) {
          e.waveT = (e.type === 'siege' ? 1.0 : e.type === 'bloodmoon' ? 0.9 : 1.6) / Math.sqrt(M.density);
          const sp = spawnSpot(24, 42, e.center || P.pos); if (sp) G.spawnZombie(pickType(te + 60), sp[0], sp[1], { rise: Math.random() < (e.type === 'bloodmoon' ? 0.5 : 0.3) });
        }
      }
      if (e.type === 'siege' && !e.started && e.t < e.dur) { e.started = true; Z.Audio.alarm(); G.banner('The siege is here', 'Hold your ground', 3); }
      if (e.t <= 0) {
        if (e.type === 'siege' || e.type === 'horde' || e.type === 'bloodmoon') {
          const big = e.type === 'horde' ? 400 : e.type === 'siege' ? 800 : 1200;
          if (!G.isSurvival()) G.addPoints(big);
          if (e.type === 'bloodmoon') G.questProgress('bloodmoon', 1);
          G.banner({ siege: 'Siege survived', horde: 'Horde survived', bloodmoon: 'You lived through the blood moon' }[e.type], '', 3); G.addXP(big / 4);
        }
        R.event = null; setPhase('relief', e.type === 'bloodmoon' ? 1.6 : 1);
      }
    }
    // bosses only show up once things are building
    R.nextBoss -= dt;
    if (R.nextBoss <= 0 && (phase === 'build' || phase === 'peak')) { R.nextBoss = (240 + Math.random() * 60) / M.escalation; const sp = spawnSpot(30, 45, P.pos, R.base); if (sp) { R.boss = G.spawnZombie('boss', sp[0], sp[1], { hpMul: 1 + R.bossesKilled * 0.5 }); Z.Audio.scream(R.boss.pos); G.banner('A Hulk is coming', 'Big, fast, angry', 3.5); for (let i = 0; i < 6; i++) G.spawnZombie('runner', sp[0] + (Math.random() - 0.5) * 6, sp[1] + (Math.random() - 0.5) * 6); } }
    if (R.boss && !R.boss.alive) R.boss = null;
  }
  G.startEvent = (type) => {
    const e = { type, t: 60, dur: 60, waveT: 0 };
    if (type === 'horde') { e.t = e.dur = 50; G.banner('Horde incoming', 'They heard you', 3); Z.Audio.alarm(); }
    if (type === 'bloodmoon') { e.t = e.dur = 150; e.center = R.base && G.inQuietZone() ? new Z.M.Vector3(R.base.x, 0, R.base.z) : null; G.banner('Blood Moon', 'The horde is here. Faster dead, 1.5x points', 4); Z.Audio.alarm(); }
    if (type === 'fog') { e.t = e.dur = 70; G.banner('The fog rolls in', 'Stay close to the light', 3); }
    if (type === 'drop') { e.t = e.dur = 60; const a = Math.random() * 6.28; const pos = new Z.M.Vector3(P.pos.x + Math.cos(a) * 35, 0, P.pos.z + Math.sin(a) * 35); e.drop = Z.Stations.spawnDrop(pos); e.center = pos; G.banner('Supply drop', 'Weapons and loot. The dead want it too', 3.5); e.type = 'horde'; e.label = 'drop'; e.t = e.dur = 45; e.waveT = 6; }
    if (type === 'siege') { e.t = 115; e.dur = 75; e.center = R.base ? new Z.M.Vector3(R.base.x, 0, R.base.z) : P.pos.clone(); G.banner('A siege is coming in 40 seconds', R.base ? 'They are heading for your base' : 'Build walls, traps and turrets [B]', 4.5); Z.Audio.radio(); }
    R.event = e;
  };

  // ---------------------------------------------------------------- extraction
  // Three ways out each raid, each with its own rule:
  //  - Radio Pickup: opens after a while, radio in, hold out near the flare, then leave. Repeats.
  //  - Toll Gate: always open after 1 minute, costs points to pass.
  //  - Storm Drain: open from the start but only until minute 7, and only if you carry 20 kg or less.
  // The raid itself ends at 45 minutes: anyone still inside is lost.
  G.RAID_LIMIT = 45 * 60;
  const EXFIL_TYPES = {
    radio: { name: 'Radio Pickup', color: new Z.M.Color(1, 0.15, 0.1), hex: '#ff4a3a' },
    toll: { name: 'Toll Gate', color: new Z.M.Color(1, 0.75, 0.15), hex: '#ffc040' },
    drain: { name: 'Storm Drain', color: new Z.M.Color(0.25, 1, 0.45), hex: '#50ff80' },
  };
  G.EXFIL_TYPES = EXFIL_TYPES;
  function placeExfil(type, a, d) {
    const W = Z.World;
    const x = P.pos.x + Math.cos(a) * d, z = P.pos.z + Math.sin(a) * d;
    const T = EXFIL_TYPES[type];
    return { type, name: T.name, hex: T.hex, x, z, y: 0, open: false, closed: false, holding: false, holdT: 0, ready: false, flareT: 0, emitter: { x, y: W.heightAt(x, z) + 2, z, color: T.color, i: 4, d: 25, flick: 0.4, always: true } };
  }
  function setupExfils() {
    const a0 = Math.random() * 6.28;
    if (G.isSurvival()) {
      // Endless Survival: NO forced 45-min closing timer and NO paid Toll Gate — optional Radio Extraction remains if you choose to bank loot to Hideout!
      R.exfils = [placeExfil('radio', a0, 210 + Math.random() * 80)];
      R.exfils[0].openAt = 180; R.exfils[0].closeAt = 0; // stays open endlessly
    } else {
      R.exfils = [placeExfil('radio', a0, 170 + Math.random() * 60), placeExfil('toll', a0 + 2.1, 140 + Math.random() * 60), placeExfil('drain', a0 + 4.2, 110 + Math.random() * 50)];
      R.exfils[0].openAt = 140; R.exfils[0].closeAt = 140 + 150;
      R.exfils[1].openAt = 60; R.exfils[1].cost = 2000;
      R.exfils[2].openAt = 0; R.exfils[2].closeAt = 420; R.exfils[2].maxKg = 20;
    }
    R.extract = null;
  }
  G.exfilState = (ex) => ex.closed ? 'closed' : R.t < ex.openAt ? 'opens in ' + Math.ceil(ex.openAt - R.t) + 's' : ex.ready ? 'ready' : ex.holding ? 'holding ' + Math.ceil(ex.holdT) + 's' : ex.closeAt ? 'closes in ' + Math.ceil(ex.closeAt - R.t) + 's' : 'open';
  function updateExtraction(dt) {
    const W = Z.World;
    if (!G.isSurvival() && R.t > G.RAID_LIMIT) { G.banner('Out of time', 'The zone closed with you inside', 4); P.dead = true; G.endRun(false, 'mia'); return; }
    for (const ex of R.exfils) {
      ex.y = W.heightAt(ex.x, ex.z); ex.emitter.y = ex.y + 2;
      const d = Math.hypot(P.pos.x - ex.x, P.pos.z - ex.z); ex.dist = d;
      if (ex.closed) continue;
      if (!ex.open && R.t >= ex.openAt) { ex.open = true; G.banner(`${ex.name} is open`, `${Math.round(d)} m · follow the flare`, 3.5); Z.Audio.radio(); }
      if (!ex.open) continue;
      ex.flareT -= dt;
      if (ex.flareT <= 0 && d < 300) { ex.flareT = 0.05; Z.FX.beam(_v.set(ex.x, ex.y, ex.z), ex.emitter.color); }
      if (ex.type === 'radio') {
        if (ex.holding) {
          ex.holdT -= dt;
          if (d > 18) { ex.away = (ex.away || 0) + dt; if (ex.away > 6) { ex.holding = false; G.banner('You left the pickup zone', 'Pickup called off. Radio again', 3); } } else ex.away = 0;
          if (ex.holdT <= 0) { ex.holding = false; ex.ready = true; ex.closeAt = R.t + 40; G.banner('Pickup is here', 'Get in the circle and hold F · 40 s', 4); Z.Audio.radio(); }
        }
        if (ex.closeAt && R.t > ex.closeAt && !ex.holding) {
          // missed it: a new pickup opens somewhere else later
          G.banner(`${ex.name} closed`, 'Another will open soon', 3);
          Object.assign(ex, placeExfil('radio', Math.random() * 6.28, 150 + Math.random() * 80), { openAt: R.t + 60 + Math.random() * 50 });
          ex.closeAt = ex.openAt + 150;
        }
      } else if (ex.closeAt && R.t > ex.closeAt) { ex.closed = true; G.banner(`${ex.name} has closed`, '', 2.5); }
    }
    R.extract = R.exfils.find(e => e.holding) || null;
  }
  G.extractInteract = () => {
    if (!R || !R.exfils) return null;
    for (const ex of R.exfils) {
      if (!ex.open || ex.closed || ex.dist > 4) continue;
      if (ex.type === 'radio') {
        if (ex.ready) return { ex, kind: 'exfil', text: 'Hold F to extract with your gear', hold: 1.2 };
        if (!ex.holding) return { ex, kind: 'radio', text: 'Hold F to radio for pickup (then hold out 50 s)', hold: 1.0 };
      }
      if (ex.type === 'toll') return { ex, kind: 'toll', text: `Hold F to pay the toll and extract [${G.price(ex.cost)} points]`, hold: 2.0 };
      if (ex.type === 'drain') {
        const kg = carriedKg();
        return { ex, kind: 'drain', text: kg > ex.maxKg ? `Too heavy to fit through (${kg.toFixed(1)} of ${ex.maxKg} kg). Drop something` : 'Hold F to crawl out through the drain', hold: 3.5, blocked: kg > ex.maxKg };
      }
    }
    return null;
  };
  function carriedKg() { return G.pack.kg() + G.box.kg() + G.guns.reduce((a, w) => a + (w ? w.def.kg || 3 : 0), 0); }
  G.carriedKg = carriedKg;
  function doExtractInteract(t) {
    const ex = t.ex;
    if (t.kind === 'radio') { ex.holding = true; ex.holdT = 50 * G.mods.extractMul; G.banner('Pickup inbound', `Hold out for ${Math.round(ex.holdT)} seconds near the flare`, 3.5); Z.Audio.radio(); Z.Audio.alarm(); }
    if (t.kind === 'exfil') G.endRun(true, ex.name);
    if (t.kind === 'toll') { if (G.spend(ex.cost)) G.endRun(true, ex.name); else Z.Audio.deny(); }
    if (t.kind === 'drain') { if (t.blocked) { Z.Audio.deny(); return; } ex.closed = true; G.endRun(true, ex.name); }
  }

  // ---------------------------------------------------------------- interaction (hold F)
  function updateInteract(dt) {
    let target = null;
    const ex = G.extractInteract();
    if (ex) target = { ex, text: ex.text, hold: ex.hold, key: 'ex:' + ex.kind + ex.ex.type };
    if (!target) {
      const st = Z.Stations.nearest(P.pos, _v.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)));
      if (st) { const text = Z.Stations.prompt(st, G); if (text) target = { st, text, hold: Z.Stations.holdTime(st), key: st.id || st }; }
    }
    if (!target && Z.Campaign && Z.Campaign.nearestInteract) {
      const ci = Z.Campaign.nearestInteract(P);
      if (ci) target = { campaign: ci, text: ci.text, hold: ci.hold, key: 'cmp:' + ci.kind };
    }
    if (!target && Z.NPCs && Z.NPCs.nearestInteract) {
      const ni = Z.NPCs.nearestInteract(P);
      if (ni) target = { npc: ni, text: ni.text, hold: ni.hold, key: 'npc:' + ni.ally.id + ni.kind };
    }
    if (!target && Z.POIs && Z.POIs.nearestInteract) {
      const pi = Z.POIs.nearestInteract(P);
      if (pi) target = { poi: pi, text: pi.text, hold: pi.hold, key: 'poi:' + pi.kind + (pi.term ? pi.term.id : pi.vault.id) };
    }
    if (!target && Z.Vehicles) {
      const vi = Z.Vehicles.nearestInteract(P);
      if (vi) target = { veh: vi, text: vi.text, hold: vi.hold, key: 'veh:' + vi.veh.id + vi.kind };
    }
    if (!target) { // open chest, claim bedroll, or repair/upgrade a nearby player structure
      for (const s of Z.Base.list) {
        if (Math.hypot(s.x - P.pos.x, s.z - P.pos.z) >= 2.6 || s.def.id === 'mine') continue;
        if (s.def.id === 'chest') {
          target = { chest: s, text: `Hold F to open Storage Chest (${s.grid ? s.grid.items.length : 0} items)`, hold: 0.35, key: 'chest:' + s.x + s.z };
          break;
        }
        if (s.def.id === 'bedroll') {
          target = { bedroll: s, text: Z.Base.bedroll === s ? 'Active Respawn Bedroll (Hold F to re-claim)' : 'Hold F to claim Respawn Bedroll', hold: 0.45, key: 'bed:' + s.x + s.z };
          break;
        }
        if (s.def.id === 'pswitch') {
          target = { pswitch: s, text: `Hold F to toggle Power Switch (${s.switchOn !== false ? 'CIRCUIT ON' : 'CIRCUIT OFF'})`, hold: 0.3, key: 'sw:' + s.x + s.z };
          break;
        }
        if (s.def.id === 'drawbridge') {
          target = { drawbridge: s, text: `Hold F to ${s.raised ? 'LOWER' : 'RAISE'} Motorized Drawbridge`, hold: 0.35, key: 'br:' + s.x + s.z };
          break;
        }
        if (s.def.id === 'fire' || s.def.id === 'forge' || s.def.id === 'chem') {
          const stTitle = s.def.id === 'fire' ? 'Campfire Cooking' : s.def.id === 'forge' ? 'Smelting Forge' : 'Chemistry Station';
          target = { craftStation: s, text: `Hold F to use ${stTitle}`, hold: 0.35, key: 'st:' + s.def.id + s.x + s.z };
          break;
        }
        const stabTxt = Z.Structural ? ` · ${Z.Structural.labelFor(s)}` : '';
        const nextTier = Z.Structural ? Z.Structural.canUpgrade(s) : null;
        if (s.hp < s.maxHp * 0.95) {
          const need = s.def.id === 'plank' ? 'planks' : 'scrap';
          target = { repair: s, text: `Hold F to repair ${s.def.name} (${Math.round(s.hp / s.maxHp * 100)}%${stabTxt})${nextTier ? ` · [U] Upgrade -> ${nextTier.short}` : ''}`, hold: 1.2, key: s, need };
          break;
        } else if (nextTier) {
          target = { infoOnly: true, text: `${s.def.name} (${stabTxt.slice(3)}) · Press U to upgrade -> ${nextTier.name}`, hold: 99, key: 'upg:' + s.x + s.z };
          break;
        }
      }
    }
    if (!target && P.inWater) {
      target = { collectWater: true, text: 'Hold F to fill canteen with Murky River Water (boil at Campfire)', hold: 0.7, key: 'river:water' };
    }
    G.prompt = target ? target.text : '';
    if (target && (kh('use', 'KeyF') || keys.KeyF) && !build.on) {
      if (holdTarget !== target.key) { holdTarget = target.key; holdT = 0; }
      holdT += dt;
      G.holdK = holdT / target.hold;
      if (holdT >= target.hold) {
        holdT = -1e9; // wait for release
        if (target.ex) doExtractInteract(target.ex);
        else if (target.campaign) Z.Campaign.interact(target.campaign, G);
        else if (target.npc) Z.NPCs.interact(target.npc, G);
        else if (target.st) Z.Stations.use(target.st, G);
        else if (target.chest) G.onMenu && G.onMenu('chest', target.chest);
        else if (target.bedroll) { Z.Base.bedroll = target.bedroll; Z.Audio && Z.Audio.pickup && Z.Audio.pickup(); G.msg('Respawn Bedroll claimed!'); }
        else if (target.pswitch) {
          target.pswitch.switchOn = target.pswitch.switchOn === false ? true : false;
          Z.Structural && Z.Structural.rebuildPower && Z.Structural.rebuildPower();
          Z.Audio && Z.Audio.reload && Z.Audio.reload({ snd: {} }, 'empty');
          G.msg(`Power Circuit ${target.pswitch.switchOn ? 'ENERGIZED' : 'CUT OFF'}`);
        }
        else if (target.drawbridge) {
          target.drawbridge.raised = !target.drawbridge.raised;
          Z.Audio && Z.Audio.creak && Z.Audio.creak(P.pos);
          G.msg(`Drawbridge ${target.drawbridge.raised ? 'RAISED (defenses sealed)' : 'LOWERED (open for passage)'}`);
        }
        else if (target.craftStation) { G.onMenu && G.onMenu('station', target.craftStation); }
        else if (target.collectWater) {
          if (G.pack.place('dirtywater')) { Z.Audio && Z.Audio.pickup(); G.msg('Filled canteen with Murky River Water — boil at a Campfire [F]'); }
          else { Z.Audio && Z.Audio.deny(); G.msg('Backpack full'); }
        }
        else if (target.poi) {
          if (target.poi.kind === 'terminal') Z.POIs.useTerminal(target.poi.term, G);
          else if (target.poi.kind === 'vault') Z.POIs.openVault(target.poi.vault, G);
        }
        else if (target.veh) {
          if (target.veh.kind === 'repair') Z.Vehicles.repair(target.veh.veh, G);
          else if (target.veh.kind === 'refuel') Z.Vehicles.refuel(target.veh.veh, G);
          else if (target.veh.kind === 'enter') Z.Vehicles.enter(target.veh.veh, G);
        }
        else if (target.repair) { const it = G.pack.items.find(x => x.id === target.need); if (it) { G.pack.remove(it); target.repair.hp = Math.min(target.repair.maxHp, target.repair.hp + target.repair.maxHp * 0.5); Z.Audio.thud(P.pos, 0.6); } else { G.msg(`Need 1 ${Z.Prog.ITEMS[target.need].name}`); Z.Audio.deny(); } }
      }
    } else { holdT = 0; holdTarget = null; G.holdK = 0; }
  }

  // ---------------------------------------------------------------- survival needs
  function updateSurvival(dt) {
    const m = G.mods;
    P.hunger -= dt * (100 / 900) * (P.sprinting ? 1.7 : 1);
    P.thirst -= dt * (100 / 600) * (P.sprinting ? 1.6 : 1) * (G.theme.haze ? 1.3 : 1);
    P.hunger = Math.max(0, P.hunger); P.thirst = Math.max(0, P.thirst);
    if (P.hunger <= 0 || P.thirst <= 0) { R.starveT = (R.starveT || 0) + dt; if (R.starveT > 2) { R.starveT = 0; G.hurtPlayer(1.5, null, 'starve'); } }
    if (P.bleed > 0) { P.hp -= dt * 1.1 * P.bleed; R.bleedT = (R.bleedT || 0) - dt; if (R.bleedT <= 0) { R.bleedT = 0.5; Z.FX.blood(_v.copy(P.pos).setY(P.pos.y + 0.9), _v2.set(0, -1, 0), 0.3); } if (P.hp <= 0) { P.hp = 0.1; G.hurtPlayer(1, null, 'starve'); } }
    // 7DTD / DayZ progressive wound infection (Survival Mode)
    if (P.infect > 0) {
      P.infect = clamp(P.infect + dt * 0.28, 0, 100);
      if (P.infect > 25) P.stamina = Math.max(0, P.stamina - dt * 1.8);
      if (P.infect >= 100) { P.hp = 0.1; G.hurtPlayer(2, null, 'starve'); }
    }
    // Body temperature & weather exposure (warmed indoors or near a campfire)
    const cold = (!G.indoors && !G.comfort) ? ((R.wx.snow || 0) * 0.08 + (R.wx.rain || 0) * 0.035 + (1 - (Z.World.dayness || 0)) * 0.02) : 0;
    const targetTemp = G.comfort ? 37.5 : G.indoors ? 37.0 : 37.0 - cold * 18;
    P.temp = lerp(P.temp != null ? P.temp : 37.0, targetTemp, dt * (G.comfort ? 0.35 : 0.05));
    // health comes back when fed, watered and not bleeding (accelerated near campfire comfort)
    const fed = P.hunger > 20 && P.thirst > 20;
    if (fed && !P.bleed && R.t - P.lastHurt > 4.5 * m.regenDelay && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + dt * 9 * m.regenMul * (G.comfort ? 1.45 : 1));
    // heartbeat when low & heavy breathing when exhausted
    G.lowHp = clamp(1 - P.hp / (P.maxHp * 0.4), 0, 1);
    R.beatT = (R.beatT || 0) - dt; if (G.lowHp > 0 && R.beatT <= 0) { R.beatT = 0.9 - G.lowHp * 0.35; Z.Audio.heartbeat(G.lowHp); }
    R.breathT = (R.breathT || 0) - dt;
    if ((P.exhausted || P.stamina < 25) && R.breathT <= 0) { R.breathT = 1.15; Z.Audio.breath && Z.Audio.breath(1 - P.stamina / 40); }
    if (m.grenadeRegen) { R.grenT = (R.grenT || 0) + dt * m.grenadeRegen; if (R.grenT > 45) { R.grenT = 0; G.grenades = Math.min(G.maxGrenades, G.grenades + 1); } }
  }

  // ---------------------------------------------------------------- sky and weather over time
  function updateSky(dt) {
    const W = Z.World, th = G.theme;
    G.tod = (G.tod + dt / 960) % 1;
    if (R) {
      R.weatherT -= dt;
      if (R.weatherT <= 0) { R.weatherT = 120 + Math.random() * 80; R.weatherIdx = (R.weatherIdx + 1) % th.weatherSeq.length; R.weather = th.weatherSeq[R.weatherIdx]; }
      const w = R.weather, x = R.wx, k = Math.min(1, dt * 0.08);
      const tgt = { rain: w === 'rain' ? 0.8 : w === 'storm' ? 1 : 0, snow: w === 'snow' ? 1 : 0, ash: w === 'ash' ? 1 : 0, storm: w === 'storm' ? 1 : 0, fog: th.fog * (w === 'fog' ? 2.6 : w === 'storm' || w === 'rain' ? 1.4 : 1), cover: w === 'clear' ? 0.2 : w === 'fog' ? 0.6 : 0.85, wind: w === 'storm' ? 1 : w === 'clear' ? 0.25 : 0.5 };
      if (R.event && R.event.type === 'fog') tgt.fog *= 2.8;
      for (const key in tgt) x[key] = lerp(x[key], tgt[key], k);
      R.blood = damp(R.blood, R.event && R.event.type === 'bloodmoon' ? 1 : 0, 0.5, dt);
    }
    const x = R ? R.wx : { fog: th.fog, cover: 0.3 };
    const silo = W.setSky(G.tod, R ? R.blood : 0, x.cover, x.fog);
    W.time.value += dt;
    return silo;
  }

  // ---------------------------------------------------------------- end of run
  // Extract: everything you carry goes home (guns back on your rig, the backpack into the stash).
  // Die (or run out of time): the backpack and guns are lost, except the lockbox and insured guns.
  G.endRun = (extracted, how) => {
    if (G.state === 'over') return;
    const sv = G.save, PR = Z.Prog;
    const lo = sv.loadout;
    const [sw, sh] = PR.stashSize((sv.up || {}).stash || 0);
    const stash = new PR.Grid(sw, sh, sv.stash || []);
    let overflowScrap = 0;
    const toStash = (it) => { const n = stash.place(it.id); if (n) { const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); } else overflowScrap += Math.round(PR.ITEMS[it.id].v * 0.6); return n; };
    const gunItem = (w) => ({ id: 'g:' + w.base.id, tier: w.tier, att: Object.assign({}, w.att), insured: !!w.insured, fir: !!w.fir });
    const packItems = G.pack.items.slice(), guns = G.guns.filter(Boolean);
    let kept = [], lost = [], returned = [];
    if (G.scav && !extracted) { lost = packItems.map(i => PR.ITEMS[i.id].name); }
    else if (extracted) {
      for (const it of packItems) toStash(it);
      kept = packItems.map(i => PR.ITEMS[i.id].name);
      // guns go back on your rig: first long gun as primary, first sidearm as sidearm, the rest to the stash
      for (const w of guns) {
        const gi = gunItem(w), side = w.base.slot === 'side';
        if (side && !lo.side) lo.side = gi; else if (!side && !lo.primary) lo.primary = gi; else toStash(gi);
        kept.push(w.name);
      }
    } else {
      // death: lose what you carried, but keep a few items if the skill tree says so
      const keepN = G.mods.keepOnDeath || 0;
      const sorted = packItems.slice().sort((a, b) => PR.ITEMS[b.id].v - PR.ITEMS[a.id].v);
      sorted.forEach((it, i) => { if (i < keepN) { toStash(it); kept.push(PR.ITEMS[it.id].name); } else lost.push(PR.ITEMS[it.id].name); });
      for (const w of guns.concat(G.dropped || [])) {
        if (w.insured && !G.scav) { const gi = gunItem(w); gi.att = {}; gi.insured = false; gi.fir = false; sv.insuranceQueue = (sv.insuranceQueue || []).concat([gi]); returned.push(w.name); }
        else if (!G.scav) lost.push(w.name);
      }
    }
    // the lockbox always comes home
    lo.box = G.scav ? lo.box : G.box.items.map(it => Object.assign({}, it));
    const value = packItems.reduce((a, it) => a + PR.ITEMS[it.id].v, 0);
    const runScrap = Math.round((extracted ? R.earned / 40 : R.earned / 160) + R.kills * (extracted ? 2 : 0.5));
    sv.stash = stash.items; sv.scrap += overflowScrap + runScrap;
    sv.stats.kills += R.kills; sv.stats.best = Math.max(sv.stats.best, R.t);
    if (extracted) sv.stats.extracts++; else sv.stats.deaths++;
    if (extracted) sv.stats.bestValue = Math.max(sv.stats.bestValue, value);
    G.lastSummary = { extracted, how: how || (extracted ? 'Extracted' : 'Killed'), scav: G.scav, time: R.t, kills: R.kills, heads: R.heads, level: R.tree.level, earned: R.earned, kept, lost, returned, scrap: runScrap + overflowScrap, value, bosses: R.bossesKilled, built: R.structuresBuilt, region: G.theme.name, fir: extracted ? packItems.filter(i => i.fir).map(i => i.id) : [] };
    sv.raids = (sv.raids || []).concat([{ t: Date.now(), ex: extracted, time: Math.round(R.t), kills: R.kills, value, region: G.theme.name, scav: G.scav }]).slice(-20);
    Z.Hub && Z.Hub.onRunEnd && Z.Hub.onRunEnd(G.lastSummary, R);
    PR.save();
    G.state = 'over';
    if (Z.Vehicles && Z.Vehicles.active) Z.Vehicles.exit(G);
    if (build.on) G.toggleBuild(false);
    if (document.pointerLockElement) document.exitPointerLock();
    G.onMenu && G.onMenu('over');
  };
  G.abandon = () => { P.dead = true; G.endRun(false, 'Gave up'); };

  // ---------------------------------------------------------------- frame
  let fpsAcc = 0, fpsN = 0, fpsT = 0, adaptT = 0;
  G.fps = 60;
  function frame() {
    requestAnimationFrame(frame);
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 1 / 20);
    G.step(dt);
    fpsAcc += rawDt; fpsN++; fpsT += rawDt;
    if (fpsT > 1) { G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT = 0; adapt(); }
  }
  // adaptive quality: lower the render scale when the frame rate sinks, raise it when there's headroom
  function adapt() {
    if (G.save.settings.quality !== 'auto' || G.state !== 'play') return;
    G.scaleK = G.scaleK || Z.quality.scale;
    if (G.fps < 22 && G.scaleK > 0.85) { G.scaleK = Math.max(0.85, G.scaleK - 0.05); G.setQualityScale(G.scaleK); }
    else if (G.fps > 40 && G.scaleK < 1) { adaptT++; if (adaptT > 2) { adaptT = 0; G.scaleK = Math.min(1, G.scaleK + 0.05); G.setQualityScale(G.scaleK); } }
  }
  G.step = (dt) => {
    const W = Z.World;
    const t = (G.time = (G.time || 0) + dt);
    if (G.state === 'title' || (G.state === 'over' && !R)) { if (Z.Zombies && Z.Zombies.warmOne && !G.warmDone) G.warmDone = !Z.Zombies.warmOne(); titleCam(dt, t); render(dt, t); return; }
    const live = G.state === 'play';
    if (live && R) {
      R.t += dt;
      // prebuild zombie bodies in small steps so spawns later cost almost nothing
      if (!G.warmDone && Z.Zombies && Z.Zombies.warmOne && (R.warmT = (R.warmT || 0) - dt) <= 0) { G.warmDone = !Z.Zombies.warmOne(); R.warmT = G.inGrace() ? 0.3 : 1.5; }
      for (const k in R.power) R.power[k] = Math.max(0, R.power[k] - dt);
      R.rushT = Math.max(0, R.rushT - dt);
      G.noise = Math.max(0, G.noise - dt * 1.5);
      fireCd -= dt; cycleT = Math.max(0, cycleT - dt); swapT = Math.max(0, swapT - dt); meleeT = Math.max(0, meleeT - dt); meleeCd = Math.max(0, meleeCd - dt);
      const inHeli = !!(Z.Heli && Z.Heli.inCabin());
      const driving = !!(Z.Vehicles && Z.Vehicles.active);
      if (!driving && !inHeli) updatePlayer(dt);
      updateReload(dt);
      const w = G.weapon();
      if (w && !build.on && !driving && !inHeli && G.state === 'play') {
        const d = w.def;
        if (d.mode === 'auto' ? mouse.l : (mouse.lPressed || burstLeft > 0)) fireWeapon();
        if (mouse.lPressed && reloadT > 0 && d.reloadKind === 'shell' && w.mag > 0) { reloadT = 0; fireWeapon(); }
      }
      mouse.lPressed = false;
      updateBuild();
      if (!driving && !inHeli) updateInteract(dt); else { G.prompt = ''; G.holdK = 0; }
      if (!inHeli) updateSurvival(dt);
      director(dt);
      updateExtraction(dt);
      W.stream(P.pos.x, P.pos.z, 1, 6); // build new ground in slices of about 6 ms a frame
      navT -= dt; if (navT <= 0) { navT = 0.4; Z.Zombies.updateNav(P); }
      Z.Heli && Z.Heli.update(dt, camera, P, G);
      Z.Vehicles && Z.Vehicles.update(dt, keys, G, t);
      Z.POIs && Z.POIs.update && Z.POIs.update(dt, P, G, t);
      Z.Campaign && Z.Campaign.update && Z.Campaign.update(dt, P, G, t);
      Z.NPCs && Z.NPCs.update && Z.NPCs.update(dt, P, G, t);
      Z.Eco && Z.Eco.update && Z.Eco.update(dt, P, G, t);
      Z.Nemesis && Z.Nemesis.update && Z.Nemesis.update(dt, P, G, t);
      // Real-time 3D Storm Sky Lightning Bolts illuminating the landscape + rolling thunder!
      if (R.wx && R.wx.storm > 0.3 && Math.random() < dt * 0.14 * R.wx.storm && Z.FX && Z.FX.lightningBolt) {
        const la = Math.random() * 6.28, ld = 38 + Math.random() * 55;
        Z.FX.lightningBolt(_v.set(P.pos.x + Math.cos(la) * ld, W.heightAt(P.pos.x + Math.cos(la) * ld, P.pos.z + Math.sin(la) * ld), P.pos.z + Math.sin(la) * ld));
      }
      Z.Zombies.update(dt, P, t, G);
      Z.Physics.update(dt, P);
      Z.Destruct && Z.Destruct.update(dt);
      updateRockets(dt);
      Z.Stations.update(dt, G, t);
      Z.Base.update(dt, G, t);
      // Periodic 90s Survival Mode autosave (skipped while flying in insertion helicopter or dead)
      if (G.isSurvival() && !inHeli && !P.dead) {
        R.autosaveT = (R.autosaveT != null ? R.autosaveT : 90) - dt;
        if (R.autosaveT <= 0) {
          R.autosaveT = 90;
          G.saveSurvival(G.activeSaveSlot || 0, true);
          G.msg(`Autosaved Survival World (Slot ${(G.activeSaveSlot || 0) + 1})`);
        }
      }
      if (R.pendingBoons > 0 && !G.boonShown) { G.boonShown = true; G.onBoonReady && G.onBoonReady(); }
    } else if (G.state === 'paused' || G.state === 'menu') {
      // world is frozen while a menu is open
    }
    if (R && G.state !== 'title') {
      updateCamera(dt, t);
      camera.updateMatrixWorld(true);
      const drivingNow = !!(Z.Vehicles && Z.Vehicles.active), heliNow = !!(Z.Heli && Z.Heli.inCabin());
      // Upgrade #17: Cast short forward ray so gun barrel retracts smoothly when pressed against a wall!
      let wallPull = 0;
      if (live && !build.on && !drivingNow && !heliNow) {
        const eye = camera.getWorldPosition(_v), fwd = camera.getWorldDirection(_v2);
        const wh = W.ray(eye, fwd, 0.92);
        if (wh && wh.t < 0.92) wallPull = clamp((0.92 - wh.t) / 0.52, 0, 1);
      }
      if (G.laserOn === undefined) G.laserOn = true;
      const strafeIn = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      vm.root.visible = !G._hideVm && !drivingNow && !heliNow;
      const vaultK = P.vault ? clamp(P.vault.t / Math.max(0.05, P.vault.dur), 0, 1) : 0;
      if (P.slideT > 0 && Math.random() < dt * 20 && Z.FX && Z.FX.dirtBurst) Z.FX.dirtBurst(P.pos, 0.22);
      vm.update(dt, { adsMul: G.mods.adsMul, ads: mouse.r && !P.sprinting && reloadT <= 0 && !build.on && live, sprint: P.sprinting, lookDX: G.lookDX || 0, lookDY: G.lookDY || 0, bob: P.bob, bobPhase: P.bobPhase, breath: Math.sin(t * 1.6), breathT: t, flashlight: !!G.flashlight, laser: !!G.laserOn && live && !build.on && !drivingNow && !heliNow, strafe: strafeIn, landDip: P.landDip, lean: P.lean, wallPull, vaultK, surface: surfaceAt() });
    }
    render(dt, t);
    hitmarkT = Math.max(0, hitmarkT - dt);
    G.hitmark = hitmarkT; G.hitmarkKill = hitmarkKill;
    G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - dt * 1.5);
    if (live) { hudT -= dt; G.onHud && G.onHud(dt, hudT <= 0); if (hudT <= 0) hudT = 0.1; }
  };
  function titleCam(dt, t) {
    const W = Z.World;
    const a = t * 0.03, r = 26;
    camera.position.set(Math.cos(a) * r, W.heightAt(Math.cos(a) * r, Math.sin(a) * r) + 6 + Math.sin(t * 0.1) * 2, Math.sin(a) * r);
    camera.lookAt(0, W.heightAt(0, 0) + 2, 0);
    camera.fov = 60; camera.updateProjectionMatrix();
    body.mesh.visible = false; vm.root.visible = false;
    if (vm && vm.laserBeam) { vm.laserBeam.visible = false; vm.laserDot.visible = false; }
    G.tod = (G.tod + dt / 600) % 1;
    W.setSky(G.tod, 0, 0.3, G.theme.fog);
    W.time.value += dt;
    navT -= dt;
  }
  // magnified optics: draw the world through a narrow camera into the eyepiece texture while aiming
  let scopeRT = null, scopeCam = null;
  const _sq = new Z.M.Quaternion(), _sp = new Z.M.Vector3();
  function renderScope() {
    const sc = vm && vm.gun && vm.gun.scope, mat = Z.Guns.scopeLensMat();
    if (!sc || !R || vm.ads < 0.3 || G.state === 'title') { mat.uniforms.uOn.value = 0; return; }
    if (!scopeRT) { const n = Z.quality.scale < 0.8 ? 384 : 640; scopeRT = new THREE.WebGLRenderTarget(n, n); scopeCam = new Z.S.PerspectiveCamera(10, 1, 0.25, 650); }
    const eye = Math.max(0.03, vm.gun.adsZ - sc.ocZ), half = Math.atan(sc.ocR / eye);
    scopeCam.fov = 2 * Math.atan(Math.tan(half) / sc.zoom) * 180 / Math.PI; scopeCam.updateProjectionMatrix();
    camera.getWorldPosition(_sp); camera.getWorldQuaternion(_sq);
    scopeCam.position.copy(_sp); scopeCam.quaternion.copy(_sq); scopeCam.updateMatrixWorld(true);
    const vv = vm.root.visible, bv = body && body.mesh.visible;
    vm.root.visible = false; if (body) body.mesh.visible = false;
    renderer.setRenderTarget(scopeRT); renderer.render(scene, scopeCam); renderer.setRenderTarget(null);
    vm.root.visible = vv; if (body) body.mesh.visible = bv;
    mat.uniforms.uView.value = scopeRT.texture; mat.uniforms.uOn.value = 1;
    mat.uniforms.uOff.value.set(vm.swayX * 5 + vm.side * 4, -vm.swayY * 5 + vm.kick * 2).addScalar((1 - vm.ads) * 0.5);
  }
  G.renderScope = renderScope;
  function render(dt, t) {
    const W = Z.World;
    if (R && G.state !== 'title') { if (G.state === 'play') updateSky(dt); vm.root.visible = !G._hideVm && !(Z.Vehicles && Z.Vehicles.active) && !(Z.Heli && Z.Heli.inCabin()); if (vm.laserBeam && (!vm.root.visible || G.state !== 'play')) { vm.laserBeam.visible = false; vm.laserDot.visible = false; } }
    const cp = camera.position;
    W.moon.position.copy(cp).addScaledVector(W.lightDir, 90); W.moon.target.position.copy(cp); W.moon.target.updateMatrixWorld();
    W.sky.position.copy(cp); W.treeline.position.copy(cp); W.skyline.position.copy(cp);
    const extra = [];
    if (R && R.exfils) for (const ex of R.exfils) if (ex.open && !ex.closed) extra.push(ex.emitter);
    if (vm && vm.light && vm.light.intensity > 0) { /* muzzle light is its own point light */ }
    W.updateLights(cp.x, cp.z, t, extra);
    const indoors = !!W.buildingAt(cp.x, cp.z) && W.ceilingAt(cp.x, cp.z, cp.y - 0.5) < cp.y + 6;
    G.indoors = indoors;
    const x = R ? R.wx : { rain: 0, snow: 0, ash: 0, storm: 0, wind: 0.3 };
    const day = W.dayness || 0;
    Z.FX.weather(dt, t, { rain: x.rain, snow: x.snow, ash: x.ash, storm: x.storm, wind: x.wind, day, indoors }, cp);
    Z.FX.updateBirds(dt, t, cp, day);
    Z.FX.update(dt, scene.fog);
    if (G.state === 'play' || G.state === 'title') {
      const inBunker = Z.POIs && Z.POIs.list && Z.POIs.list.some(p => (p.kind === 'bunker' || p.kind === 'police' || p.kind === 'hospital' || p.kind === 'firehouse') && Math.hypot(p.x - cp.x, p.z - cp.z) < 9.5);
      const inCabin = !!(Z.Vehicles && Z.Vehicles.active && Z.Vehicles.camMode === 1 && Z.Vehicles.active.kind !== 'atv');
      const acZone = inCabin ? 'cabin' : inBunker ? 'bunker' : indoors ? 'room' : 'outdoor';
      Z.Audio.updateListener(camera, indoors, acZone);
      Z.Audio.weather(dt, { wind: x.wind, rain: x.rain + x.storm * 0.3, indoors: indoors || inBunker || inCabin, night: 1 - day, day });
      const intensity = R ? clamp(Z.Zombies.list.filter(z => z.alive && z.state === 'chase' && z.pos.distanceTo(P.pos) < 30).length / 14 + (R.event ? 0.3 : 0) + (R.boss ? 0.4 : 0), 0, 1) : 0.1;
      Z.Audio.music(dt, intensity, 90 + intensity * 40, R ? (R.blood || 0) : 0);
    }
    renderer._wetness = R ? clamp((R.wx.rain || 0) + (R.wx.storm || 0) * 0.45, 0, 1) : 0;
    renderer._cloudCover = R ? clamp(R.wx.cover || 0.3, 0, 1) : 0.3;
    const actV = Z.Vehicles && Z.Vehicles.active;
    renderer._flashlightOn = !!G.flashlight && !actV && G.state === 'play';
    // Upgrade #5: True Twin-Beam Automotive Headlights anchored to active vehicle bumper!
    renderer._headlightOn = !!(actV && actV.lights) && G.state === 'play';
    if (renderer._headlightOn) {
      const vc = Math.cos(actV.yaw), vs = Math.sin(actV.yaw);
      if (!renderer._vehPos) { renderer._vehPos = new Z.M.Vector3(); renderer._vehDir = new Z.M.Vector3(); renderer._vehRight = new Z.M.Vector3(); }
      renderer._vehPos.set(actV.pos.x + vc * (actV.halfLen + 0.1), actV.pos.y + 0.92, actV.pos.z - vs * (actV.halfLen + 0.1));
      renderer._vehDir.set(vc, -0.06 + Math.sin(actV.pitch || 0) * 0.85, -vs).normalize();
      renderer._vehRight.set(vs, 0, vc);
    }
    // Upgrade #11: Dynamic HDR Auto-Exposure Eye Adaptation (smoothly brightens dark interiors & recovers outdoors!)
    G.adaptExp = damp(G.adaptExp || 1.0, (G.state === 'play' && indoors) ? 1.24 : 1.0, 1.35, dt);
    renderer.toneMappingExposure = W.exposure * 1.34 * G.adaptExp * (1 + (Z.FX.lightning || 0) * 2);
    // Upgrade #10, #12, #20: Raindrops on lens, blast shockwave refraction ring, sprint/slide/driving speed streaks & directional hurt vignette!
    const wantRainLens = (!indoors && G.state === 'play' && R) ? clamp(R.wx.rain + R.wx.storm * 0.4, 0, 1) : 0;
    G.rainLens = damp(G.rainLens || 0, wantRainLens, wantRainLens > (G.rainLens || 0) ? 0.9 : 2.8, dt);
    G.blastWave = Math.max(0, (G.blastWave || 0) - dt * 2.6);
    const wantSpeedK = actV ? clamp((Math.abs(actV.speed) - 10) / 18, 0, 1) : P.slideT > 0 ? 0.95 : P.sprinting ? 0.42 : 0;
    G.speedK = damp(G.speedK || 0, G.state === 'play' ? wantSpeedK : 0, 7, dt);
    gradePass.uniforms.uTime.value = t % 100;
    gradePass.uniforms.uHurt.value = G.hurtFlash || 0;
    gradePass.uniforms.uLow.value = G.lowHp || 0;
    gradePass.uniforms.uBlood.value = R ? R.blood : 0;
    gradePass.uniforms.uFlash.value = (Z.FX.lightning || 0) * 0.3;
    if (gradePass.uniforms.uRainLens) gradePass.uniforms.uRainLens.value = G.rainLens;
    if (gradePass.uniforms.uBlastWave) gradePass.uniforms.uBlastWave.value = G.blastWave;
    if (gradePass.uniforms.uSpeedK) gradePass.uniforms.uSpeedK.value = G.speedK;
    if (gradePass.uniforms.uHurtDir) gradePass.uniforms.uHurtDir.value = G.hurtDir || 0;
    if (gradePass.uniforms.uAds) gradePass.uniforms.uAds.value = (vm && G.state === 'play') ? (vm.ads || 0) : 0;
    if (gradePass.uniforms.uWetness) gradePass.uniforms.uWetness.value = renderer._wetness || 0;
    if (gradePass.uniforms.uNearWater && W.riverInfo) {
      const rvp = W.riverInfo(cp.x, cp.z);
      gradePass.uniforms.uNearWater.value = clamp(1 - Math.max(0, rvp.dist - rvp.hw) / 22, 0, 1);
    }
    // Project directional sun/moon into screen-space for real hardware-depth volumetric God Rays!
    if (gradePass.uniforms.uSunPos && W.lightDir) {
      const sunWorld = _v.copy(cp).addScaledVector(W.lightDir, 200);
      const fwd = camera.getWorldDirection(_v2);
      const facing = W.lightDir.dot(fwd);
      if (facing > 0.15) {
        sunWorld.project(camera);
        gradePass.uniforms.uSunPos.value.set(sunWorld.x * 0.5 + 0.5, sunWorld.y * 0.5 + 0.5);
        const vis = clamp((facing - 0.15) / 0.65, 0, 1) * (1 - (x.cover || 0) * 0.45) * (indoors ? 0.55 : 1.0);
        gradePass.uniforms.uSunVis.value = vis * (day > 0.15 ? 1.0 : 0.42);
        if (gradePass.uniforms.uSunCol && W.moon) gradePass.uniforms.uSunCol.value.copy(W.moon.color);
      } else {
        gradePass.uniforms.uSunVis.value = 0;
      }
    }
    if (!G._skipDraw) { renderScope(); composer.render(); }
  }

  // test hooks for the headless runner
  G.test = {
    keys, mouse,
    setLook: (yaw, pitch) => { P.yaw = yaw; P.pitch = pitch; },
    fire: () => { mouse.lPressed = true; },
    stepN: (n, dt = 1 / 30, draw = false) => { G._skipDraw = !draw; try { for (let i = 0; i < n; i++) G.step(dt); } finally { G._skipDraw = false; } },
    run: () => R,
    vm: () => vm,
  };
})();
