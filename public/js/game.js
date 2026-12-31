// The game: renderer and post effects, the player (full body, movement, shooting), the time-based run
// (spawner, events, bosses, day and night, weather), points, perks, boons, survival needs, building,
// extraction and the end-of-run summary. Menus and the HUD live in ui.js.
(() => {
  const Z = window.Z;
  const { clamp, lerp, damp, smooth } = Z;
  const G = (Z.Game = {});
  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3(), _v3 = new Z.M.Vector3(), _flow = new Z.M.Vector3();

  // ---------------------------------------------------------------- quality presets
  const QUALITY = {
    low: { scale: 0.75, shadow: 1024, grass: 0.45, lights: 6, terrainSeg: 40, corpses: 10, bloom: false, maxZ: 28, shadows: true },
    medium: { scale: 1.0, shadow: 1536, grass: 0.78, lights: 10, terrainSeg: 52, corpses: 16, bloom: true, maxZ: 38, shadows: true },
    high: { scale: 1.0, shadow: 2048, grass: 1.0, lights: 16, terrainSeg: 64, corpses: 22, bloom: true, maxZ: 48, shadows: true },
  };
  G.QUALITY = QUALITY;

  // ---------------------------------------------------------------- state
  const P = (G.P = { pos: new Z.M.Vector3(), vel: new Z.M.Vector3(), yaw: 0, pitch: 0, onGround: true, crouch: 0, crouchWant: false, lean: 0, stamina: 100, hp: 100, maxHp: 100, dead: false, h: 1.75, bob: 0, bobPhase: 0, landDip: 0, hunger: 100, thirst: 100, temp: 37.0, infect: 0, slideT: 0, slideDir: new Z.M.Vector3(), bleed: 0, leg: false, arm: false, lastHurt: -99, vault: null, sprinting: false, radius: 0.32, recoilP: 0, recoilY: 0, exhausted: false });
  G.points = 0; G.perks = new Set(); G.perkSlots = 4; G.mods = null; G.grenades = 2; G.maxGrenades = 2; G.fireGrens = 0;
  G.guns = [null, null, null]; G.slot = 0; G.meleeTool = 'axe'; G.noise = 0; G.zombieSpeedMul = 1; G.flashlight = false; G.comfort = false;
  G.activeRuleset = 'survival';
  // Landing grace: the first moments of a run stay calm so the player can get their bearings.
  // Survival: 2 minutes after touchdown; Arcade: 45 seconds. Both spawners (director and ecosystem hordes) respect it.
  G.GRACE = { survival: 120, arcade: 45 };
  G.inGrace = () => !!(R && G.state === 'play' && R.t < (G.isSurvival() ? G.GRACE.survival : G.GRACE.arcade));
  // Arcade is about the dead: no people live there or come by, only zombies and animals (the owner's choice, 2026-12-26)
  G.noPeople = () => G.activeRuleset === 'arcade';
  G.isSurvival = () => (R && R.mode ? R.mode.ruleset === 'survival' : G.activeRuleset === 'survival');
  G.state = 'boot'; // boot, title, loading, play, paused, menu, over
  let R = null; // the current run
  let renderer, scene, camera, composer, gradePass, vm, body, clock, T;
  const keys = {}, mouse = { l: false, r: false, dx: 0, dy: 0, lPressed: false };
  let shakeAmt = 0, hitmarkT = 0, hitmarkKill = false, fireCd = 0, trigT = 0, burstLeft = 0, reloadT = 0, reloadPhase = null, cycleT = 0, swapT = 0, meleeT = 0, meleeCd = 0, meleeBuf = 0, swingT = -1, swingD = 0.5, strike = null, throwT = 0, toss = null, holdT = 0, holdTarget = null, navT = 0, hudT = 0;
  const rockets = []; let pickNo = 0;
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
    // listen for size changes from the start: the desktop app maximizes its window while the game is still loading
    addEventListener('resize', onResize);
    G.renderer = renderer; Z.Perf.watch(renderer);
    if (Z.SkyLight) { renderer.skylight = new Z.SkyLight(renderer); renderer.skylight.on = G.qName !== 'low' && (!Z.Settings || Z.Settings.data.skyLight !== false); }
    // while the loading screen is still up: send every picture to the card and draw the place once in every direction, so
    // no shader is made and nothing large is sent for the first time in the middle of play
    G.warmUp = () => {
      if (!renderer || !renderer.gl || !scene) return; try {
        const W = Z.World; for (const o of [W.T, Z.Zombies && Z.Zombies.T]) for (const k in o || {}) { const t = o[k]; if (t && t.isTexture && t.image && !t._isRT) renderer._getTex(t); }
        scene.traverse(o => { const m = o.material; if (!m || Array.isArray(m)) return; if (m.isShaderMaterial) renderer._getCustomProg(m); else for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[k] && m[k].image) renderer._getTex(m[k]); });
        const q = camera.quaternion.clone(), p = camera.position.clone(), gl = renderer.gl; if (P) camera.position.set(P.pos.x, P.pos.y + 1.7, P.pos.z);
        for (let i = 0; i < 8; i++) { camera.rotation.set(0, i * Math.PI / 4, 0, 'YXZ'); camera.updateMatrixWorld(true); if (composer) composer.render(1 / 60); else renderer.render(scene, camera); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); camera.quaternion.copy(q); camera.position.copy(p); camera.updateMatrixWorld(true); // (reading a dot back waits until all of it is done)
      } catch (e) { console.warn('warm up:', e.message); }
      Z.Perf.reset();
    };
    G.primeLight = () => { const s = renderer.skylight; if (s && scene) { scene.updateMatrixWorld(false); const d = Z.World.lightDir; s.prime(scene, camera.position, d ? [d.x, d.y, d.z] : null); } };
    // log and recover if the browser drops the graphics context (the silent "backs out" crash)
    if (Z.Diag) Z.Diag.watchCanvas(renderer.domElement);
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
    Z.Zombies.init(scene, T); Z.Zombies.startSculpting(); Z.FX.init(scene, camera); Z.Base.init();
    vm = G.vm = new Z.Guns.Viewmodel(scene, camera);
    // post: our own chain (js/post.js): bloom and a grade (contrast, vignette, grain, damage and low-health colour)
    composer = new Z.Post(renderer, scene, camera, { bloom: Z.quality.bloom, strength: 0.24, radius: 0.5, threshold: 0.97 }); // round 8: only the sun and real highlights glow
    gradePass = composer.grade;
    G.post = composer; G.renderer = renderer; G.cam = camera;
    if (Z.Settings) Z.Settings.apply();
    // the survivor's own body for looking down
    G.rebuildBody();
    clock = new Z.M.Clock();
    onResize(); // catch any size change that happened while loading
    G._in.bindInput();
    G.state = 'title';
    // a world behind the title menu
    G.newWorld((Math.random() * 1e9) | 0, true);
    requestAnimationFrame(frame);
    G.onProgress && G.onProgress('Ready', 1);
    G.afterCrashCheck();
  };
  // after a lost graphics context we reload; pick the run back up from its auto-save,
  // and tell the player when the last session ended without a clean exit
  G.afterCrashCheck = () => {
    const D = Z.Diag; if (!D) return;
    const slot = D.resumeSlot();
    if (slot != null && G.loadSurvival) {
      setTimeout(() => {
        const r = G.loadSurvival(slot);
        if (r && r.ok === false) D.event('resume', 'resume failed: ' + (r.msg || r.reason || '?'));
        else if (G.banner) G.banner('Recovered', 'The graphics driver reset, so your run was saved and reloaded');
      }, 300);
    } else if (D.lastCrash && G.banner) {
      setTimeout(() => G.banner('Last session ended unexpectedly', 'A crash log was saved. Settings > Copy crash log'), 1200);
    }
  };
  // the survivor's own body (seen when looking down); rebuilt when the character look changes
  G.rebuildBody = () => {
    if (body) { scene.remove(body.mesh); body.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.skeleton) o.skeleton.dispose(); }); }
    Z.playerLook = G.save.look;
    body = Z.Zombies.build('player', 4242); Z.Guns.dressArms();
    body.mesh.traverse(o => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = true; } });
    const B = Z.Zombies.B;
    for (const bi of [B.neck, B.head, B.jaw, B.lUA, B.rUA]) body.bones[bi].scale.setScalar(0.0001);
    scene.add(body.mesh); Z.Driver && Z.Driver.reset();
  };
  // the 3D view always fills the window: the canvas, its drawing buffer, the post chain's buffers and the camera
  // all follow the window's size (and the pixel ratio from the settings)
  function onResize() {
    if (!renderer) return;
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    renderer.setSize(w, h);
    if (composer) composer.setSize(w, h);
    if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
  }
  G.resize = onResize;
  // a missed resize event (full screen, display scaling, a window moved to another monitor) is caught here
  G.checkSize = () => {
    if (!renderer) return false;
    const el = renderer.domElement, pr = renderer.getPixelRatio();
    const sz = renderer.getSize(new Z.M.Vector2());
    if (sz.x === innerWidth && sz.y === innerHeight && el.width === Math.max(1, Math.round(innerWidth * pr)) && el.height === Math.max(1, Math.round(innerHeight * pr))) return false;
    onResize(); return true;
  };
  G.setQualityScale = (s) => { renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * s); onResize(); };

  // ---------------------------------------------------------------- world and run setup
  G.newWorld = (seed, preview, gen) => {
    const W = Z.World;
    Z.Zombies.clear(); Z.Physics.clear(); Z.FX.clear(); Z.Stations.clear(); Z.Base.clear();
    Z.Destruct && Z.Destruct.clear(); Z.Vehicles && Z.Vehicles.clear(); Z.POIs && Z.POIs.clear(); Z.Heli && Z.Heli.clear(); Z.NPCs && Z.NPCs.clear();
    Z.Eco && Z.Eco.reset && Z.Eco.reset(); Z.Nemesis && Z.Nemesis.reset && Z.Nemesis.reset(); Z.AI && Z.AI.reset(); if (Z.PackUI) Z.PackUI.clear();
    if (preview) G.activeRuleset = G.getMode().ruleset || 'survival';
    for (const r of rockets) { scene.remove(r.m); Z.disposeObj(r.m); } rockets.length = 0;
    W.reset(seed, gen || W.GEN); Z.Zombies && Z.Zombies.resetNavCache && Z.Zombies.resetNavCache();
    const th = W.makeTheme(seed); W.applyTheme(th);
    G.theme = th;
    let n = 0; while (W.stream(0, 0, 1) > 0 && n < 40) n++;
    if (Z.Farland) { Z.Farland.reset(); Z.Farland.update(0, 0); } if (Z.Trees) Z.Trees.update(0, 0); if (Z.Turf) { Z.Turf.reset(); Z.Turf.build(scene); Z.Turf.prime(0, 0); } // distant land out to the horizon, built whole while loading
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
    G.pack = surv ? new PR.Grid(8, 5 + (up.pack || 0), [], true) : new PR.Grid(pw, ph);
    const kit = up.kit || 0;
    const lo = sv.loadout || (sv.loadout = { primary: null, side: null, pack: [], box: [] });
    G.scav = !!opts.scav;
    G.box = new PR.Grid(2, 2, G.scav ? [] : lo.box.map(it => Object.assign({}, it)));
    if (surv) G.box.toSlots(4, 1);
    // what you packed in the hideout comes with you (not found in raid)
    if (!G.scav) for (const it of lo.pack) { const n = G.pack.place(it.id); if (n && !surv) { const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); n.fir = false; } else if (n && PR.ITEMS[it.id].gun) { n.att = Object.assign({}, it.att || {}); n.tier = it.tier; } }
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
    P.ladder = null; P.hp = P.maxHp = 100 + m.hpBonus; P.stamina = 100; P.dead = false; P.crouch = 0; P.lean = 0; P.hunger = 85; P.thirst = 80; P.temp = 37.0; P.infect = 0; P.slideT = 0; P.bleed = 0; P.leg = false; P.arm = false; P.limp = 0; P.lastHurt = -99; P.vault = null; P.recoilP = P.recoilY = 0; P.breath = 1; P.swimming = P.inWater = P.underwater = false; P.waterDepth = 0;
    G.flashlight = false; G.comfort = false; if (Z.Structural) Z.Structural.showOverlay = false;
    reloadT = 0; cycleT = 0; fireCd = 0; meleeT = 0; swingT = -1; strike = null; meleeBuf = 0; throwT = 0; toss = null;
    G.state = 'play';
    G.preview = false;
    Z.Audio.init(); Z.Audio.setVolume(sv.settings.vol, sv.settings.music);
    sv.stats.runs++; Z.Prog.save();
    setupExfils();
    if (Z.Campaign) Z.Campaign.reset(surv);
    Z.Levels.settle();
    if (Z.Map) Z.Map.clearWaypoints();
    if (surv) {
      // Morning helicopter insertion (06:30 dawn) so the Trader Outpost is open on Day 1!
      G.tod = 0.27;
      G._in.initSurvivalQuests();
      G._in.refreshTraderStock();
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

  // Survival save, load, respawn and exit to menu live in game_save.js; it reaches this file's run state through G._in.

  // The trader, story quests and bounties live in game_trader.js; it adds initSurvivalQuests and refreshTraderStock to G._in.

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
    if (i < 0) { i = G.slot; const old = G.guns[i]; if (old && Z.PackUI && G.isSurvival()) { const o = Z.Items.fromGun(old); if (G.pack.put(o, 1)) { Z.Items.drop(o.id, 1, P.pos, o); G.msg(`Put ${old.name} down: no room in your backpack`); } else G.msg(`${old.name} went into your backpack`); } else if (old) { G.dropped.push(old); G.msg(`Dropped ${old.name}`); } } // the gun in hand is left behind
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
      G.banner(`Level ${R.tree.level}`, `Skill point ready [K] · choose a boon`, 3); Z.Levels.rise();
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
    if (surv && Z.Harvest && (st.kind === 'toolbox' || st.kind === 'medbox')) { const s = Z.Harvest.give(Z.Harvest.find(st.kind, st.tier || 0, G.mods.lootMul)); G.msg((st.kind === 'toolbox' ? 'Tool Cabinet: ' : 'Medical Crate: ') + s); Z.Audio.pickup(); G.addXP(21); G.questProgress('loot', 1); return; }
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
    if (surv && Z.Harvest) { const s = Z.Harvest.give(Z.Harvest.find('bag', st.tier || 0, G.mods.lootMul)); if (s) got.push(s); }
    const n = surv && Z.Harvest ? (Math.random() < 0.25 + (st.tier || 0) * 0.25 ? 1 : 0) : Math.max(1, Math.round((1 + (st.tier || 0) + Math.random() * (surv ? 2.2 : 1.6)) * G.mods.lootMul));
    for (let i = 0; i < n; i++) {
      // survival and building materials come up often; valuables & guns at higher tiers
      const id = !(surv && Z.Harvest) && Math.random() < (surv ? 0.55 : 0.45) ? ['planks', 'nails', 'stone', 'scrap', 'cloth', 'water', 'cans', 'jerky', 'wire', 'fuel', 'batt', 'antib'][(Math.random() * 12) | 0] : PR.rollItem(st.tier || 0, G.mods.lootMul - 1);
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
  const _vmR = new Z.M.Vector3();
  G.shake = (k) => { shakeAmt = Math.min(1.5, shakeAmt + k); };

  // ---------------------------------------------------------------- damage to zombies
  G.hitZombie = (zh, dmg, dir, s) => {
    const zb = zh.zb, m = G.mods, turret = s && s.w && s.w.turret;
    const isCritSpot = zh.region === 'head' || zh.region === 'weakpoint';
    let mul = zh.region === 'weakpoint' ? 2.65 : zh.region === 'head' ? 2.4 * m.headMul : zh.region === 'torso' ? 1 : zh.region === 'arm' ? 0.75 : 0.72;
    // Heavy Juggernaut armor absorbs non-weakpoint torso gunfire until weakpoints are shattered!
    if (zb.type === 'juggernaut' && zh.region === 'torso' && zb.weakpoints && zb.weakpoints.some(wp => !wp.broken)) mul *= 0.45;
    // Riot kit stops bullets from the front: the helmet until it has taken enough to split, the vest for good. Shoot the
    // legs, get round behind it, or use something that explodes.
    let clang = false; if (zb.type === 'riot' && dir) { const front = Math.sin(zb.yaw) * dir.x + Math.cos(zb.yaw) * dir.z < 0.2; if (zh.region === 'head' && !(zb.helmet <= 0)) { zb.helmet = (zb.helmet == null ? zb.maxHp * 0.42 : zb.helmet) - dmg; mul *= 0.16; clang = true; if (zb.helmet <= 0) { zb.stagger = 1; G.msg && G.msg('The riot helmet split — the head is open!'); } } else if (zh.region === 'torso') { mul *= front ? 0.34 : 0.62; clang = front; } }
    if (!turret && Math.random() < m.critChance) mul *= 3;
    const d = dmg * mul;
    if (clang) { Z.FX.impact && Z.FX.impact(zh.point, _v.copy(dir).negate(), 'metal'); Z.Audio.impact && Z.Audio.impact(zh.point, 'metal'); } else { Z.FX.blood(zh.point, dir, Math.min(2.6, d / 38), isCritSpot);
    Z.Audio.flesh(zh.point, isCritSpot); }
    if (zh.region !== 'weakpoint') Z.Zombies.addWound(zb, zh.part, zh.point, dir, Math.min(2, d / 50));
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
    // Overhaul 14: the struck body part flinches away from the shot
    Z.Zombies.hitReact && Z.Zombies.hitReact(zb, zh.region, zh.part, dir, Math.min(1.5, d / 40), zh.point);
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
      Z.Zombies.knockdown(zb, dir, clamp(d / 85, 0.85, 1.45), zh.point);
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
    Z.AI && Z.AI.learn.credit(zb, zb.hp <= 0 ? -1 : -Math.min(0.6, dmg / Math.max(1, zb.maxHp || 100))); // round 10b: its tactic cost it
    if (dir) { zb.hitDir.copy(dir); zb.stagger = Math.min(1, zb.stagger + dmg / (zb.base && zb.base.heavy ? 260 : 90)); }
    if ((kind === 'melee' || kind === 'blast') && Z.Zombies.hitReact) Z.Zombies.hitReact(zb, 'torso', null, dir || _v3.subVectors(zb.pos, P.pos).normalize(), Math.min(1.6, dmg / 50));
    if (zb.hp > 0 && (kind === 'blast' || (kind === 'melee' && dmg > 120)) && Z.Zombies.knockdown) {
      Z.Zombies.knockdown(zb, dir || _v3.subVectors(zb.pos, P.pos).normalize(), kind === 'blast' ? 1.35 : 1.0, pos || null);
    }
    if (zb.state !== 'chase') { zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING'; zb.perched = false; zb.memoryT = Math.max(zb.memoryT || 0, 12); }
    if (zb.hp <= 0) killZombie(zb, kind, imp || (dir ? _v3.copy(dir).multiplyScalar(4) : _v3.set(0, 2, 0)), pos || zb.pos);
  };
  function killZombie(zb, kind, imp, pos) {
    const head = kind === 'head', m = G.mods;
    Z.Zombies.kill(zb, imp.clone ? imp.clone() : imp, pos);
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
    if (kind !== 'blast' && kind !== 'fall' && kind !== 'starve' && kind !== 'drown') {
      // claws open wounds — and in Survival mode can cause 7DTD/DayZ Infection!
      if (Math.random() < 0.3) { P.bleed = Math.min(3, P.bleed + 1); G.msg('You are bleeding. Use a bandage [X]'); }
      // Round 6: a hard hit can hurt your arm, which shakes your aim until you splint it or use a medkit
      if (!P.arm && dmg >= 8 && Math.random() < 0.15) { P.arm = true; G.msg('Your arm is hurt: shaky aim, slow reloads, weak swings. Use a splint or medkit'); }
      // a crawler goes for your legs, and so does the odd low swipe
      if (!P.leg && !(P.limp > 0) && kind !== 'acid' && kind !== 'drown' && Math.random() < (kind === 'low' ? 0.3 : 0.05)) { P.limp = 90; G.msg('Your leg is hurt: you limp and tire faster. A splint, bandage or medkit fixes it'); }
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
  G.have = () => { const h = {}; for (const it of G.pack.items) h[it.id] = (h[it.id] || 0) + (it.n || 1); return h; };
  G.consume = (need) => { for (const k in need) for (let i = 0; i < need[k]; i++) { const it = G.pack.items.find(x => x.id === k); if (it) G.pack.take(it); } };
  G.carryCap = () => (G.pack && G.pack.slots ? 34 : 22) + G.mods.carryKg;
  G.useItem = (it) => {
    const d = Z.Prog.ITEMS[it.id], m = G.mods;
    if (d.gun && Z.PackUI && G.isSurvival()) return Z.PackUI.equip(it, G.pack);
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
    if (d.bandage) { P.bleed = 0; P.limp = 0; used = true; }
    if (it.id === 'antib' || it.id === 'serum') { if (P.infect > 0) { P.infect = 0; G.msg('Infection cured!'); } used = true; }
    if (d.splint) { if (!P.leg && !P.arm && !(P.limp > 0)) { G.msg('Your arms and legs are fine'); return false; } P.leg = false; P.arm = false; P.limp = 0; used = true; }
    if (it.id === 'medkit' && (P.arm || P.limp > 0)) { P.arm = false; P.limp = 0; used = true; }
    if (!used) { G.msg(`${d.name} is for trading or crafting`); return false; }
    if (vm && vm.startUse) vm.startUse(it.id);
    G.pack.take(it); Z.Audio.pickup(); G.msg(`Used ${d.name}`);
    return true;
  };
  G.dropItem = (it) => { G.pack.remove(it); };
  G.quickHeal = () => {
    const order = P.bleed ? ['bandage', 'medkit', 'serum'] : P.infect > 5 ? ['antib', 'serum'] : P.leg ? ['splint'] : P.arm ? ['splint', 'medkit'] : P.limp > 0 && P.hp >= P.maxHp - 5 ? ['bandage', 'splint', 'medkit'] : ['pills', 'medkit', 'antib', 'serum', 'bandage'];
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
      if (G.pack.slots) { const n = (it.n || 1) - (skip[it.id] || 0); if (skip[it.id]) skip[it.id] = Math.max(0, -n); if (n > 0) keep.push(Object.assign({}, it, { n })); continue; }
      if (skip[it.id] > 0) { skip[it.id]--; continue; }
      keep.push(Object.assign({}, it));
    }
    const sim = new Z.Prog.Grid(G.pack.w, G.pack.h, keep, G.pack.slots);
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
  // Toggling, the ghost, placing and demolishing live in game_build.js; it adds updateBuild to G._in.

  // ---------------------------------------------------------------- input
  const kh = (act, def) => {
    if (Z.Settings) {
      const c = Z.Settings.keyCode(act);
      if (c && keys[c]) return true;
      if (act === 'sprint' && keys.ShiftRight) return true;
      return false;
    }
    return !!keys[def];
  };
  // The key and mouse handlers live in game_input.js; it adds bindInput to G._in, called at boot.

  // ---------------------------------------------------------------- weapons
  G.swap = (i) => {
    if (i === G.slot || !G.guns[i] || i >= G.mods.gunSlots) return;
    G.slot = i; G.refreshGun(); Z.Audio.reload(G.weapon().def, 'out');
  };
  // Round 6: a hurt arm makes everything your hands do slower
  const armK = (k) => P.arm ? k : 1;
  G.reload = () => {
    const w = G.weapon(); if (!w || reloadT > 0 || w.mag >= w.magSize || w.reserve <= 0) return;
    const d = w.def, k = G.mods.reloadMul * armK(1.35);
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
        if (w.mag < w.magSize && w.reserve > 0) { reloadT = d.reload * G.mods.reloadMul * armK(1.35); vm.startReload(reloadT); }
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
    if (P.arm) s *= 1.6 + a * 0.6;   // Round 6: a hurt arm can't hold the gun steady, even aiming down sights
    return s;
  }
  G.spreadNow = () => { const w = G.weapon(); return w ? spreadNow(w) : 0; };
  function fireWeapon() {
    const w = G.weapon(); if (!w) return;
    const d = w.def, m = G.mods;
    if (w.broken) { Z.Audio.reload(d, 'empty'); fireCd = 0.35; G.msg(`${w.name} is BROKEN — repair in Pack [Tab] or at the Trader Outpost!`); return; }
    if (reloadT > 0) { if (d.reloadKind === 'shell' && w.mag > 0) reloadT = 0; else return; }
    if (cycleT > 0 || swapT > 0 || meleeT > 0 || throwT > THROW_D * 0.3 || fireCd > 0 || P.vault || P.ladder) return;
    if (P.sprinting || P.swimming || P.raiseT > 0) return; // no shooting while swimming, or before the gun is up after a sprint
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
    // Overhaul 15: each gun has its own learnable spray pattern, which starts over after a short pause
    const tNow = G.time || 0; if (tNow - (G._sprayT || -9) > 0.32) G._sprayN = 0; G._sprayT = tNow;
    const sprayN = (G._sprayN = (G._sprayN || 0) + 1) - 1;
    const pat = Z.Guns.recoilPat ? Z.Guns.recoilPat(d, sprayN) : (Math.random() - 0.5);
    const up = d.recoil[0] * 0.0075 * rk, side = d.recoil[1] * 0.006 * rk * pat;
    P.kickP = (P.kickP || 0) + up; P.kickY = (P.kickY || 0) - side; // the muzzle climbs over a few frames (updatePlayer), not in one jump
    vm.fire(rk, pat);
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
        scene.remove(r.m); Z.disposeObj(r.m); rockets.splice(i, 1); continue;
      }
      r.pos.add(step); r.m.position.copy(r.pos); r.m.lookAt(_v.copy(r.pos).add(r.vel));
      if (Math.random() < dt * 40) Z.FX.muzzleSmoke(r.pos, _v2.set(0, 0.2, 0));
    }
  }
  const THROW_D = 0.62;
  G.melee = () => {
    if (P.vault || P.ladder) return; if (meleeCd > 0) { if (meleeCd < 0.22) meleeBuf = 0.25; return; } // pressed a moment early still counts
    const tool = (Z.Guns.meleeById && Z.Guns.meleeById[G.meleeTool]) || { id: 'axe', name: 'Fire Axe', dmg: 165, harvest: 85, cd: 0.72, woodMul: 1.85, stoneMul: 1.0, metalMul: 0.9, sever: 0.52, reach: 2.45 };
    const dur = Z.Guns.meleeTime(tool); meleeT = Math.min(0.55, dur); meleeCd = tool.cd; meleeBuf = 0; reloadT = Math.min(reloadT, 0); swingT = 0; swingD = dur;
    if (vm && vm.startMelee) vm.startMelee(tool.id, dur);
    Z.Audio && Z.Audio.thud && Z.Audio.thud(P.pos, 0.25);
    // the damage is done when the blade gets there, in game time (a pause used to let it through)
    strike = () => {
      if (!R || P.dead) return;
      const eye = camera.getWorldPosition(new Z.M.Vector3()), fwd = camera.getWorldDirection(new Z.M.Vector3());
      let best = null, kind = '', bs = 1e9; const reach = tool.reach || 2.4, fl = Math.hypot(fwd.x, fwd.z) || 1;
      // whoever is nearest to where you look, the dead, animals and people alike (it only ever hit the dead)
      const tryOne = (o, k, wide, low) => {
        if (!o.alive) return; const dx = o.pos.x - eye.x, dz = o.pos.z - eye.z, dd = Math.hypot(dx, dz); if (dd > reach + wide || Math.abs(o.pos.y + 1 - eye.y) > (low ? 2.2 : 1.6)) return;
        const dot = dd > 0.01 ? (dx * fwd.x + dz * fwd.z) / (dd * fl) : 1; if (dot < 0.52) return; const s = dd + (1 - dot) * 2.2; if (s < bs) { bs = s; best = o; kind = k; }
      };
      for (const zb of Z.Zombies.list) tryOne(zb, 'z', 0, false);
      if (Z.POIs) for (const a of Z.POIs.wildlife) tryOne(a, 'a', a.def.rad * 0.5, true);
      if (Z.NPCs) for (const u of Z.NPCs.units) if (!u.recruited) tryOne(u, 'n', 0, false);
      if (best && kind !== 'z') {
        const dir = _v.set(best.pos.x - eye.x, 0.2, best.pos.z - eye.z).normalize().clone(), dmg = tool.dmg * G.mods.meleeMul * armK(0.7), pt = best.pos.clone().setY(best.pos.y + (kind === 'a' ? best.def.h * 0.8 : 1.25));
        if (vm && vm.triggerHitstop) vm.triggerHitstop(0.048); hitmarkT = 0.22; shakeAmt += tool.id === 'sledge' ? 0.32 : 0.22;
        if (kind === 'a') Z.POIs.damageTarget({ kind: 'wildlife', target: best, point: pt }, dmg, dir, G); else Z.NPCs.damageUnit(best, dmg, dir, { kind: 'melee', region: 'torso', point: pt, G, srcFaction: 'player' });
      } else if (best) {
        const dir = _v.set(best.pos.x - eye.x, 0.2, best.pos.z - eye.z).normalize();
        const hitP = best.pos.clone().setY(best.pos.y + best.dims.H * 0.74);
        Z.FX.blood(hitP, dir, 1.8, tool.sever > 0.45);
        Z.Audio.flesh(best.pos, tool.sever > 0.45);
        if (vm && vm.triggerHitstop) vm.triggerHitstop(0.048);
        best.stagger = 1; best.vel.addScaledVector(dir, tool.id === 'sledge' ? 6.5 : 4.2);
        if (Math.random() < (tool.sever || 0.35)) {
          const parts = ['lFA', 'rFA', 'lUA', 'rUA', 'head'];
          const sevPart = best.hp <= tool.dmg * G.mods.meleeMul * armK(0.7) ? 'head' : parts[(Math.random() * 4) | 0];
          Z.Zombies.sever(best, sevPart);
        }
        hitmarkT = 0.22;
        G.damageZombie(best, tool.dmg * G.mods.meleeMul * armK(0.7), dir, 'melee', dir.clone().multiplyScalar(tool.id === 'sledge' ? 11 : 7.5), hitP);
        shakeAmt += tool.id === 'sledge' ? 0.32 : 0.22;
      } else if (Z.Destruct && Z.Destruct.harvestSwing(eye, fwd, tool.harvest * G.mods.meleeMul, tool)) {
        if (vm && vm.triggerHitstop) { vm.triggerHitstop(0.038); vm.meleeBounce(); }
        shakeAmt += 0.14;
      } else {
        Z.Audio.thud(eye, 0.3);
      }
    };
  };
  function updateSwing(dt) {
    if (throwT > 0) { throwT -= dt; if (toss && throwT <= THROW_D * (1 - Z.Guns.THROW_HIT)) { const f = toss; toss = null; if (R && !P.dead) f(); } }
    if (meleeBuf > 0) { meleeBuf -= dt; if (meleeCd <= 0) G.melee(); }
    if (swingT < 0) return; swingT += dt; if (strike && swingT >= swingD * Z.Guns.MELEE_HIT) { const f = strike; strike = null; f(); } if (swingT >= swingD) swingT = -1;
  }
  // the shoulders go with the blow: a little up and back on the way there, down and across with it, then easy again
  const swingView = () => { if (swingT < 0) return 0; const k = clamp(swingT / swingD, 0, 1); return k < 0.2 ? Math.sin(k / 0.2 * Math.PI * 0.5) * 0.45 : k < 0.44 ? 0.45 - 1.45 * (0.5 - 0.5 * Math.cos((k - 0.2) / 0.24 * Math.PI)) : -Math.pow(1 - (k - 0.44) / 0.56, 2) * (1 + 2 * (k - 0.44) / 0.56); };
  G.throwGrenade = () => {
    if (throwT > 0 || P.vault || P.ladder || P.dead) return;
    const fire = G.grenades <= 0 && G.fireGrens > 0;
    if (G.grenades <= 0 && !fire) { G.msg('No grenades. Craft a pipe bomb [Tab]'); return; }
    if (fire) G.fireGrens--; else G.grenades--;
    throwT = THROW_D; reloadT = Math.min(reloadT, 0); if (vm && vm.startThrow) vm.startThrow(fire ? 'fire' : 'pipe', THROW_D);
    // it leaves the hand when the arm comes over
    toss = () => {
    const eye = camera.getWorldPosition(new Z.M.Vector3()), fwd = camera.getWorldDirection(new Z.M.Vector3());
    const vel = fwd.clone().multiplyScalar(15).add(_v.set(0, 3.5, 0)).add(P.vel);
    const m = G.mods;
    // from the hand, a little left of the eye, unless a wall is that close
    const off = _v.set(-0.12, 0.03, 0).applyQuaternion(camera.quaternion), at = Z.World.ray(eye, fwd, 0.65) ? eye.clone().addScaledVector(fwd, 0.1) : eye.clone().addScaledVector(fwd, 0.5).add(off);
    Z.Physics.throw(at, vel, fire ? 1.4 : 2.2, (p) => {
      if (fire) { for (const zb of Z.Zombies.list) if (zb.alive && zb.pos.distanceTo(p) < 5 * m.blastRadius) { zb.burn = 6; zb.state = 'chase'; } for (let i = 0; i < 25; i++) Z.FX.fireBurst(_v.set(p.x + (Math.random() - 0.5) * 4, p.y, p.z + (Math.random() - 0.5) * 4), 2); Z.Audio.boom(p, 2); Z.Physics.explode(p, 2.5, 40, { src: 'player' }); }
      else Z.Physics.explode(p, 6 * m.blastRadius, 320 * m.blastMul, { src: 'player' });
    }, { kind: fire ? 'fire' : 'pipe', breaks: fire });
    if (vm) { vm.kickV -= 0.7; vm.kickRotV -= 1.6; }
    };
  };

  // ---------------------------------------------------------------- movement
  function tryJump() {
    if (P.vault || P.dead) return;
    if (!P.onGround && !((P.airT || 0) < 0.10 && P.vel.y <= 0.2 && !P.swimming)) { P.jumpBuf = 0.13; return; } // pressed a moment too early: it counts when you land; a moment too late off a ledge still counts
    P.jumpBuf = 0;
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
    P.onGround = false; P.airT = 1; P.stamina = Math.max(0, P.stamina - 8);
  }
  function updatePlayer(dt) {
    const W = Z.World, m = G.mods;
    // look
    const sens = 0.0022 * (G.save.settings.sens || 1) * (1 - vm.ads * 0.45) / (camera.aimK || camera.zoomK || 1);
    { const kl = 900 * dt; if (keys.ArrowLeft) mouse.dx -= kl; if (keys.ArrowRight) mouse.dx += kl; if (keys.ArrowUp) mouse.dy -= kl * 0.6; if (keys.ArrowDown) mouse.dy += kl * 0.6; }
    P.yaw -= mouse.dx * sens; P.pitch -= mouse.dy * sens * (G.save.settings.invert ? -1 : 1);
    // polish: pulling down against the climb counts. What you have already brought back yourself is not taken off again
    { const dn = mouse.dy * sens * (G.save.settings.invert ? -1 : 1), sd = mouse.dx * sens; if (dn > 0 && P.recoilP > 0) P.recoilP = Math.max(0, P.recoilP - dn); if (sd * P.recoilY < 0) P.recoilY = Math.abs(sd) >= Math.abs(P.recoilY) ? 0 : P.recoilY + sd; }
    G.lookDX = mouse.dx; G.lookDY = mouse.dy; mouse.dx = mouse.dy = 0;
    if (P.kickP || P.kickY) { const kk = 1 - Math.exp(-dt * 48), kp = P.kickP * kk, ky = P.kickY * kk; P.pitch += kp; P.yaw += ky; P.recoilP += kp * 0.6; P.recoilY += ky * 0.4; P.kickP -= kp; P.kickY -= ky; if (Math.abs(P.kickP) + Math.abs(P.kickY) < 1e-5) P.kickP = P.kickY = 0; }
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
    // round 11i: ladders. Walk into one to take hold; look up or down and walk to climb, step sideways to get off, jump to let go
    P.ladderCd = Math.max(0, (P.ladderCd || 0) - dt);
    if (!P.ladder && P.ladderCd <= 0 && !P.swimming) {
      const l = W.ladderAt(P.pos, P.onGround ? 0.62 : 0.8);
      if (l) { const toward = -(-Math.sin(P.yaw) * l.nx + -Math.cos(P.yaw) * l.nz); if (P.onGround ? f > 0 && toward > 0.45 && P.pos.y < l.y1 - 0.6 : P.vel.y < 1) { P.ladder = l; P.ladderT = 0; P.vel.set(0, 0, 0); P.sprinting = false; } }
    }
    if (P.ladder) {
      const l = P.ladder; P.ladderT += dt; P.crouch = damp(P.crouch, 0, 10, dt); P.sprinting = false; P.onGround = false;
      const down = P.pitch < -0.5 ? -1 : 1, spd = (kh('sprint', 'ShiftLeft') && f > 0 && P.stamina > 5 ? 3.0 : 2.0) * (P.leg ? 0.55 : 1), was = P.pos.y;
      if (spd > 2.5) P.stamina = Math.max(0, P.stamina - dt * 9);
      P.pos.x = damp(P.pos.x, l.x + l.nx * 0.38, 12, dt); P.pos.z = damp(P.pos.z, l.z + l.nz * 0.38, 12, dt); P.vel.y = f * down * spd;
      const gy = W.groundAt(P.pos.x, P.pos.z, was), cy = W.ceilingAt(P.pos.x, P.pos.z, was); P.pos.y += P.vel.y * dt;
      if (P.pos.y + 1.75 > cy) P.pos.y = Math.max(was, cy - 1.75);
      P.bobPhase = (P.bobPhase || 0) + Math.abs(P.pos.y - was) * 2.6; if (Math.floor(was / 0.6) !== Math.floor(P.pos.y / 0.6)) Z.Audio.step('metal', false, P.pos, 0);
      const leave = (vx, vz, vy) => { P.ladder = null; P.ladderCd = 0.45; P.vel.set(vx, vy, vz); };
      if (P.pos.y <= gy + 0.02 && f * down <= 0 && P.ladderT > 0.2) { P.pos.y = gy; leave(0, 0, 0); P.onGround = true; }
      else if (keys.Space && P.ladderT > 0.25) leave(l.nx * 3, l.nz * 3, 1.5);
      else if (s && P.ladderT > 0.15) { const cs = Math.cos(P.yaw), sn = Math.sin(P.yaw); leave(cs * s * 3.2, -sn * s * 3.2, 0.6); }
      else if (l.own && P.pos.y >= l.y1 && f * down > 0) { const t = W.ladderTop(l); if (t && t.next) { P.ladder = t.next; P.pos.y = Math.max(P.pos.y, t.next.y0); } else if (t) { P.vault = { t: 0, dur: 0.55, from: P.pos.clone(), to: new Z.M.Vector3(t.x, t.y, t.z), peak: Math.max(P.pos.y, t.y) + 0.3 }; P.ladder = null; P.ladderCd = 0.6; } else P.pos.y = l.y1; }
      else if (P.pos.y >= l.y1 && f * down > 0) { if (l.ex != null) { P.vault = { t: 0, dur: 0.55, from: P.pos.clone(), to: new Z.M.Vector3(l.ex, l.ey, l.ez), peak: Math.max(P.pos.y, l.ey) + 0.35 }; P.ladder = null; P.ladderCd = 0.6; } else P.pos.y = l.y1; }
      P.bob = damp(P.bob, 0, 8, dt); P.lean = damp(P.lean, 0, 9, dt); P.waterDepth = 0; P.inWater = false;
      return;
    }
    // crouch (stay crouched if overhead ceiling/overhang blocks standing up)
    const headCeil = W.ceilingAt(P.pos.x, P.pos.z, P.pos.y);
    const mustCrouch = headCeil - P.pos.y < 1.78;
    P.crouch = damp(P.crouch, (P.crouchWant || mustCrouch) ? 1 : 0, 10, dt);
    // carrying weight
    const kg = carriedKg();
    const over = Math.max(0, kg - G.carryCap());
    G.overweight = over;
    // Round 6: a full pack is felt before it is too much. From half your limit up you walk a little slower and tire faster
    const load = clamp((kg / Math.max(1, G.carryCap()) - 0.5) / 0.5, 0, 1);
    G.load = load;
    const limp = P.limp > 0 && !P.leg ? 1 : 0;
    const wdep = P.waterDepth || 0; // how deep the water is at your feet (last frame), 0 on dry ground
    const trig = (mouse.l || trigT > 0) && !build.on && !!G.weapon(); // pulling the trigger stops the run and brings the gun up
    const wantSprint = kh('sprint', 'ShiftLeft') && f > 0 && !P.leg && P.crouch < 0.3 && !mouse.r && !trig && wdep < 0.8;
    const tireless = G.perks.has('fleetfoot');
    P.sprinting = wantSprint && (P.stamina > 0 || tireless) && !P.exhausted && over < 10;
    let speed = 4.2 * m.moveMul;
    if (P.sprinting) speed = 6.8 * m.moveMul * m.sprintMul;
    P.raiseT = P.sprinting ? 0.13 : Math.max(0, (P.raiseT || 0) - dt);
    if (P.crouch > 0.5) speed = 2.1 * m.crouchMul;
    if (f < 0) speed *= 0.85; // nobody runs backwards as fast as forwards
    if (vm.ads > 0.5) speed *= 0.6;
    if (P.leg) speed *= 0.6; else if (limp) speed *= P.sprinting ? 0.78 : 0.85;
    speed *= 1 - 0.1 * load;
    speed *= clamp(1 - over * 0.035, 0.45, 1);
    if (R.rushT > 0) speed *= 1.25;
    { const w = G.weapon(); if (w && w.def.moveMul) speed *= w.def.moveMul; }
    // Round 9: wading gets harder the deeper it is; swimming is slow, faster with sprint (costs more stamina)
    if (P.swimming) speed = (kh('sprint', 'ShiftLeft') && P.stamina > 5 && !P.exhausted ? 3.3 : 2.2) * m.moveMul * (P.leg ? 0.7 : 1);
    else if (wdep > 0.1) speed *= lerp(1, 0.42, smooth(0.15, 1.2, wdep));
    if (Z.Wild) { const hk = P.pos.y - W.heightAt(P.pos.x, P.pos.z) < 1.2 ? Z.Wild.hedgeAt(P.pos.x, P.pos.z) : 0; P.inHedge = hk; if (hk > 0) speed *= 1 - 0.62 * hk; } // round 15: pushing through a hedge
    // stamina (Campfire Comfort accelerates stamina recovery by +55%)
    const stamRec = (P.exhausted ? 12 : 22) * (G.comfort ? 1.55 : 1) * (1 - 0.25 * load);
    if (P.sprinting && !tireless) { P.stamina -= dt * 14 * (1 + 0.35 * load + 0.4 * limp) / m.staminaMul; if (P.stamina <= 0) { P.exhausted = true; } }
    else if (P.swimming && !tireless) { P.stamina -= dt * (kh('sprint', 'ShiftLeft') ? 14 : 3) / m.staminaMul; if (P.stamina <= 0) { P.stamina = 0; P.exhausted = true; } }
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
      const acc = P.swimming ? 2.6 : P.onGround ? 11 : 1.8;
      P.vel.x = damp(P.vel.x, wx * speed, acc, dt); P.vel.z = damp(P.vel.z, wz * speed, acc, dt);
    }
    if (!P.swimming) P.vel.y -= 20 * dt; // in deep water buoyancy takes over (below)
    if (P.onGround && !P.swimming && Z.Contact.slip(P.pos, P.vel, dt)) P.slideT = 0; // too steep to stand on (contact.js)
    // Anti-tunneling sub-stepped movement with smooth wall sliding
    const h = lerp(1.75, 1.15, P.crouch); P.h = h;
    const moveX = P.vel.x * dt, moveZ = P.vel.z * dt;
    const moveDist = Math.hypot(moveX, moveZ);
    const subSteps = Math.max(1, Math.min(24, Math.ceil(moveDist / 0.14)));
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
    const prevY = P.pos.y, wasG = P.onGround;
    P.pos.y += P.vel.y * dt;
    const gy = W.groundAt(P.pos.x, P.pos.z, prevY);
    const ceil = W.ceilingAt(P.pos.x, P.pos.z, prevY);
    if (P.pos.y + h > ceil && P.vel.y > 0) { P.vel.y = 0; P.pos.y = ceil - h; }
    // Round 9: water. Wade, swim at the surface, dive with crouch, come up with jump; the current carries you.
    {
      const wy = W.waterAt ? W.waterAt(P.pos.x, P.pos.z, gy) : null, wasIn = P.inWater, wasSwim = P.swimming;
      const subDepth = wy != null ? wy - P.pos.y : -1, tw = W.time.value;
      P.waterDepth = Math.max(0, subDepth);
      P.inWater = subDepth > 0.08;
      P.swimming = wy != null && wy - gy > 1.25 && (subDepth > 1.15 || (wasSwim && subDepth > 0.95));
      if (P.swimming) {
        const floatY = wy - 1.45 + W.waveAt(P.pos.x, P.pos.z, tw) * 0.8; // eyes just above the surface
        const dive = P.crouchWant && !keys.Space;
        if (dive) P.vel.y = damp(P.vel.y, -1.7, 3, dt);
        else if (keys.Space) P.vel.y = damp(P.vel.y, 1.9, 4, dt);
        else P.vel.y = damp(P.vel.y, clamp((floatY - P.pos.y) * 3.2, -2.5, 2.5), 4, dt);
        if (P.pos.y < gy) { P.pos.y = gy; P.vel.y = Math.max(0, P.vel.y); }
        W.flowAt(P.pos.x, P.pos.z, _flow); P.pos.x += _flow.x * dt; P.pos.z += _flow.z * dt;
        P.onGround = false;
      } else if (wasSwim && P.vel.y < 0) P.vel.y = 0;
      // under water: hold your breath (about 30 s), then you start to drown
      const eyeY = P.pos.y + h - 0.12;
      P.underwater = wy != null && eyeY < wy - 0.05;
      if (P.breath == null) P.breath = 1;
      if (P.underwater) { P.breath = Math.max(0, P.breath - dt / 30); if (P.breath <= 0) G.hurtPlayer(10 * dt, null, 'drown'); }
      else P.breath = Math.min(1, P.breath + dt / 4);
      // splashes going in, ripples while moving
      if (P.inWater && !wasIn && Z.Water) Z.Water.splash(P.pos, wy, Math.max(1.5, -P.vel.y), 1);
      if (P.inWater && Z.Water && Math.hypot(P.vel.x, P.vel.z) > 0.6 && Z.Water.ripple(P.pos.x, P.pos.z, P.swimming ? 0.55 : clamp(P.waterDepth, 0.2, 0.7), 'player', P.swimming ? 0.7 : 0.32) && P.swimming) Z.Audio.step('water', false, P.pos, 0); // swim strokes
    }
    if (P.pos.y <= gy || (P.onGround && P.vel.y <= 0 && P.pos.y - gy < 0.45 && !P.swimming)) {
      if (!P.onGround) {
        const vy = -P.vel.y;
        P.landDip = clamp(vy / 12, 0.1, 1);
        if (vy > 4) {
          Z.Audio.step(surfaceAt(), true, P.pos, R ? R.wx.rain : 0);
          if (P.inWater && Z.FX && Z.FX.waterSplash) Z.FX.waterSplash(P.pos, 1.2);
        }
        if (vy > 11.5 && !m.noFall && !P.inWater) { G.hurtPlayer((vy - 11.5) * 8, null, 'fall'); if (vy > 13.5) { P.leg = true; G.msg('Your leg is broken. Craft or use a splint'); } else if (!P.leg) { P.limp = 60; G.msg('You landed badly: you limp for a while'); } }
      }
      if (!P.swimming) { P.pos.y = gy; P.vel.y = 0; P.onGround = true; }
    } else if (!P.swimming) P.onGround = false;
    // polish: the view glides up and down stairs and kerbs instead of jumping with each one. Only what is steeper than a slope is held back
    const dyG = P.pos.y - prevY, roomG = Math.hypot(P.vel.x, P.vel.z) * dt * 0.62 + 0.006;
    if (P.onGround && wasG && Math.abs(dyG) > roomG && Math.abs(dyG) < 0.62) P.stepLag = clamp((P.stepLag || 0) - (dyG - Math.sign(dyG) * roomG), -0.45, 0.45);
    P.stepLag = damp(P.stepLag || 0, 0, 9, dt);
    P.airT = P.onGround ? 0 : (P.airT || 0) + dt;
    if (P.jumpBuf > 0) { P.jumpBuf -= dt; if (P.onGround && P.jumpBuf > 0) tryJump(); }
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
    if (P.pos.y < W.terrainAt(P.pos.x, P.pos.z, P.pos.y) - 5) P.pos.y = W.heightAt(P.pos.x, P.pos.z) + 1;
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
    if (Z.Under && Z.Under.inside) return 'stone';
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
    // Round 6: with a hurt or broken leg the view dips and tips on every second step
    G.limpK = damp(G.limpK || 0, P.leg ? 1 : P.limp > 0 ? 0.65 : 0, 4, dt);
    const lm = G.limpK * Math.min(1, P.bob * 1.5) * Math.pow(Math.max(0, Math.sin(P.bobPhase)), 2) * (1 - vm.ads * 0.6);
    camera.position.set(P.pos.x + cos * (lean + bobX), P.pos.y + eyeH + (P.stepLag || 0) + bobY - lm * 0.05 - P.landDip * 0.12 - Math.abs(P.lean) * 0.06, P.pos.z - sin * (lean + bobX));
    shakeAmt = damp(shakeAmt, 0, 5, dt);
    G.killKick = damp(G.killKick || 0, 0, 14, dt);
    const sh = shakeAmt * shakeAmt * 0.02;
    const slideRoll = P.slideT > 0 ? 0.14 * (P.slideT / 0.56) : 0;
    // Round 6: a hurt arm makes the aim tremble (smooth, so it reads as a shaking hand, not camera shake)
    G.armShake = damp(G.armShake || 0, P.arm && !P.dead ? 1 : 0, 3, dt);
    const tr = G.armShake * (0.005 + vm.ads * 0.005), tt = G.time || 0;
    const trP = tr * (Math.sin(tt * 7.3) * 0.6 + Math.sin(tt * 12.9 + 1.1) * 0.4), trY = tr * (Math.sin(tt * 5.1 + 2.3) * 0.6 + Math.sin(tt * 11.7) * 0.4);
    const swv = swingView() * (G.opt && G.opt.reduceMotion ? 0.3 : 1);
    camera.rotation.set(P.pitch + trP + swv * 0.016 + (Math.random() - 0.5) * sh, P.yaw + trY - swv * 0.010 + (Math.random() - 0.5) * sh, -swv * 0.020 - P.lean * 0.13 + Math.sin(P.bobPhase) * 0.006 * P.bob - (G.strafeRoll || 0) + slideRoll + lm * 0.022 + G.killKick * 0.018);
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
    // test hook: a camera anywhere, looking at a point (for checking animation from outside)
    if (G._cam) { const c = G._cam; camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); camera.updateMatrixWorld(true); }
    // test hook: a side camera to check the body pose from outside
    if (G._debugCam) { body.mesh.updateMatrixWorld(true); const s = G._debugCam; camera.position.set(P.pos.x + Math.cos(P.yaw) * s, P.pos.y + 1.2, P.pos.z - Math.sin(P.yaw) * s); camera.lookAt(P.pos.x, P.pos.y + 1.0, P.pos.z); camera.updateMatrixWorld(true); }
  }

  // The run director, modes and pacing (day and night, blood moon, attention, events, bosses) live in game_director.js;
  // it adds director to G._in.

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
    if (!target && Z.High && Z.High.count) { const hi = Z.High.nearestInteract(P); if (hi) target = { high: hi, text: hi.text, hold: hi.hold, key: hi.key, infoOnly: hi.hold > 90 }; }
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
    if (!target && Z.Items && Z.Items.drops && Z.Items.drops.length) { const d = Z.Items.nearDrop(P); if (d) target = { drop: d, text: `Hold F to pick up ${Z.Prog.ITEMS[d.id].name}${d.n > 1 ? ' x' + d.n : ''}`, hold: 0.22, key: d }; } // something you put down
    if (!target && Z.Physics && Z.Physics.nearestPickup) { // round 11a: a can, a bottle, a box of nails lying about
      const pb = Z.Physics.nearestPickup(P), it = pb && Z.Prog.ITEMS[pb.item];
      if (it) target = { pickup: pb, text: `Hold F to take ${it.name}`, hold: 0.25, key: 'pk:' + (pb.pickNo || (pb.pickNo = ++pickNo)) }; // by the thing itself: a can that rolls while you reach for it is still the same can
    }
    if (!target && Z.Vehicles) {
      const vi = Z.Vehicles.nearestInteract(P);
      if (vi) target = { veh: vi, text: vi.text, hold: vi.hold, key: 'veh:' + vi.veh.id + vi.kind };
    }
    if (!target && Z.Harvest && !build.on) { const q = Z.Harvest.interact(P); if (q) target = q.info ? { infoOnly: true, text: q.text, hold: 99, key: q.key } : { built: q, text: q.text, hold: q.hold, key: q.key }; }
    if (!target && Z.Builder && G.isSurvival() && !build.on) { const q = Z.Builder.interact(P); if (q) target = q.info ? { infoOnly: true, text: q.text, hold: 99, key: q.key } : { built: q, text: q.text, hold: q.hold, key: q.key }; }
    if (!target) { // open chest, claim bedroll, or repair/upgrade a nearby player structure
      for (const s of Z.Base.list) {
        if (Math.hypot(s.x - P.pos.x, s.z - P.pos.z) >= 2.6 || s.def.id === 'mine' || s.def.surv) continue;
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
        if (target.built) target.built.fn();
        else if (target.ex) doExtractInteract(target.ex);
        else if (target.high) Z.High.interact(target.high, G);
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
        else if (target.drop) Z.Items.pick(target.drop);
        else if (target.pickup) {
          const id = target.pickup.item;
          if (G.pack.place(id)) { Z.Physics.take(target.pickup); G.msg(`Took ${Z.Prog.ITEMS[id].name}`); Z.Audio && Z.Audio.pickup && Z.Audio.pickup(); }
          else { G.msg('No room in your pack'); Z.Audio && Z.Audio.deny && Z.Audio.deny(); }
        }
        else if (target.poi) {
          if (target.poi.kind === 'terminal') Z.POIs.useTerminal(target.poi.term, G);
          else if (target.poi.kind === 'vault') Z.POIs.openVault(target.poi.vault, G);
        }
        else if (target.veh) {
          if (target.veh.kind === 'repair') Z.Vehicles.repair(target.veh.veh, G);
          else if (target.veh.kind === 'refuel') Z.Vehicles.refuel(target.veh.veh, G);
          else if (target.veh.kind === 'enter') Z.Vehicles.board(target.veh.veh, G);
        }
        else if (target.repair) { const it = G.pack.items.find(x => x.id === target.need); if (it) { G.pack.take(it); target.repair.hp = Math.min(target.repair.maxHp, target.repair.hp + target.repair.maxHp * 0.5); Z.Audio.thud(P.pos, 0.6); } else { G.msg(`Need 1 ${Z.Prog.ITEMS[target.need].name}`); Z.Audio.deny(); } }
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
    // Round 6: badly hurt, you breathe hard and ragged even standing still
    else if (G.lowHp > 0.15 && !P.underwater && R.breathT <= 0) { R.breathT = 1.7 - G.lowHp * 0.6; Z.Audio.breath && Z.Audio.breath(0.3 + G.lowHp * 0.5); }
    if (P.limp > 0) P.limp = Math.max(0, P.limp - dt);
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
    W.cloudDt = dt; W.windAmt = x.wind != null ? x.wind : 0.3;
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
    const toStash = (it) => { if (PR.ITEMS[it.id].surv) { overflowScrap += Math.round(PR.ITEMS[it.id].v * 0.6) * (it.n || 1); return null; } if ((it.n || 1) > 1) { const one = Object.assign({}, it); delete one.n; for (let i = 0; i < it.n; i++) toStash(one); return null; } const n = stash.place(it.id); if (n) { const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); } else overflowScrap += Math.round(PR.ITEMS[it.id].v * 0.6); return n; };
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
    if (G.box.slots) { const b = new PR.Grid(2, 2); for (const it of G.box.items) for (let i = 0; i < (it.n || 1); i++) { const n = !PR.ITEMS[it.id].surv && b.place(it.id); if (n) { const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); delete n.n; } else toStash(Object.assign({}, it, { n: 1 })); } if (!G.scav) lo.box = b.items; } else lo.box = G.scav ? lo.box : G.box.items.map(it => Object.assign({}, it));
    const value = packItems.reduce((a, it) => a + PR.ITEMS[it.id].v * (it.n || 1), 0);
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
    if ((G._sizeChk = (G._sizeChk || 0) + 1) % 30 === 0) G.checkSize();
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 1 / 20), PF = Z.Perf;
    PF.begin(); G.step(dt); PF.end(rawDt * 1000, G.state === 'play');
    fpsAcc += rawDt; fpsN++; fpsT += rawDt;
    if (fpsT > 1) { G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsT = 0; adapt(); }
  }
  // adaptive quality: when the frame rate sinks, first draw a little smaller, then leave out one costly thing at a time;
  // with headroom to spare for a while, take them back in the opposite order. Only on the 'auto' setting.
  const STEPS = ['noTurf', 'noSky', 'noAO'], setStep = (i, off) => { G[STEPS[i]] = off; Z.Settings && Z.Settings.apply(); if (G.scaleK) G.setQualityScale(G.scaleK); }; // least missed first
  G.shed = 0;
  const adapt = (G.adapt = () => {
    if (G.save.settings.quality !== 'auto' || G.state !== 'play') return;
    G.scaleK = G.scaleK || Z.quality.scale; const card = Z.Perf.gpuMs;
    if (G.fps < 24 && !(card > 0 && card < 18)) { // (when the card has time to spare, drawing less would only look worse)
      adaptT = 0; if (G.scaleK > 0.80) { G.scaleK = Math.max(0.80, G.scaleK - 0.05); G.setQualityScale(G.scaleK); lowT = 0; }
      else if (++lowT > 2 && G.shed < STEPS.length) { lowT = 0; setStep(G.shed++, true); }
    } else if (G.fps > 42) {
      lowT = 0; adaptT++;
      if (G.shed && adaptT > 12 && G.shedBack < 2) { adaptT = 0; G.shedBack++; setStep(--G.shed, false); } // tried twice at most, so nothing flickers in and out
      else if (!G.shed && G.scaleK < 1 && adaptT > 2) { adaptT = 0; G.scaleK = Math.min(1, G.scaleK + 0.05); G.setQualityScale(G.scaleK); }
    } else { lowT = 0; adaptT = 0; }
  });
  let lowT = 0; G.shedBack = 0;
  G.step = (dt) => {
    const W = Z.World;
    const t = (G.time = (G.time || 0) + dt);
    if (G.state === 'title' || (G.state === 'over' && !R)) { if (Z.Zombies && Z.Zombies.warmOne && !G.warmDone) G.warmDone = !Z.Zombies.warmOne(); if (Z.Beasts && !Z.Beasts.all && Z.T) Z.Beasts.all = !Z.Beasts.warm(4); titleCam(dt, t); render(dt, t); return; }
    const live = G.state === 'play';
    if (live && R) {
      R.t += dt;
      // prebuild zombie bodies in small steps so spawns later cost almost nothing
      if (!G.warmDone && Z.Zombies && Z.Zombies.warmOne && (R.warmT = (R.warmT || 0) - dt) <= 0) { G.warmDone = !Z.Zombies.warmOne(); R.warmT = G.inGrace() ? 0.3 : 1.5; }
      for (const k in R.power) R.power[k] = Math.max(0, R.power[k] - dt);
      R.rushT = Math.max(0, R.rushT - dt);
      G.noise = Math.max(0, G.noise - dt * 1.5);
      fireCd -= dt; cycleT = Math.max(0, cycleT - dt); swapT = Math.max(0, swapT - dt); meleeT = Math.max(0, meleeT - dt); meleeCd = Math.max(0, meleeCd - dt); updateSwing(dt);
      const inHeli = !!(Z.Heli && Z.Heli.inCabin());
      const driving = !!(Z.Vehicles && Z.Vehicles.active);
      if (!driving && !inHeli) updatePlayer(dt);
      updateReload(dt);
      const w = G.weapon();
      if (w && !build.on && !driving && !inHeli && G.state === 'play') {
        const d = w.def;
        if (mouse.lPressed) trigT = 0.16; else trigT = Math.max(0, trigT - dt); // a click just before the gun is ready still fires it
        if (d.mode === 'auto' ? mouse.l || trigT > 0 : (trigT > 0 || burstLeft > 0)) { const n0 = R.shots || 0; fireWeapon(); if ((R.shots || 0) !== n0 || fireCd > 0.2) trigT = 0; }
        if (mouse.lPressed && reloadT > 0 && d.reloadKind === 'shell' && w.mag > 0) { reloadT = 0; fireWeapon(); }
      }
      mouse.lPressed = false;
      G._in.updateBuild();
      if (!driving && !inHeli) updateInteract(dt); else { G.prompt = ''; G.holdK = 0; }
      if (!inHeli) updateSurvival(dt);
      G._in.director(dt);
      updateExtraction(dt);
      Z.Perf.t('player'); { // build new ground in the time this frame has to spare: what a 60th of a second leaves after everything else
        const spare = 14 - (Z.Perf.restMs || 6), v = Z.Vehicles && Z.Vehicles.active, vx = v ? Math.cos(v.yaw) * v.speed : P.vel.x, vz = v ? -Math.sin(v.yaw) * v.speed : P.vel.z; W.stream(P.pos.x, P.pos.z, 1, clamp(spare, 3, 9), vx * 1.6, vz * 1.6); }
      Z.Perf.t('new ground'); if (Z.Turf) { // whoever stands in the grass near you presses it down
        const mv = G._movers || (G._movers = []); mv.length = 0; mv.push([P.pos.x, P.pos.z, 0.62]); const v = Z.Vehicles && Z.Vehicles.active; if (v && v.pos) mv.push([v.pos.x, v.pos.z, 2.2]);
        if (Z.Zombies && Z.Zombies.list) for (const z of Z.Zombies.list) { if (mv.length >= 8) break; if (z.pos && Math.hypot(z.pos.x - P.pos.x, z.pos.z - P.pos.z) < 14) mv.push([z.pos.x, z.pos.z, 0.55]); }
        Z.Turf.update(P.pos.x, P.pos.z, camera, mv);
      }
      Z.Trees && Z.Trees.update(P.pos.x, P.pos.z); // the woods, sorted by how much of each tree to draw
      Z.Batch && Z.Batch.look();
      Z.Farland && Z.Farland.update(P.pos.x, P.pos.z, 2.5); // distant land: rebuilt in 2.5 ms slices when you walk far
      Z.Perf.t('grass, trees, far land'); navT -= dt; if (navT <= 0) { navT = 0.4; Z.Zombies.updateNav(P, true); } else Z.Zombies.navTick();
      Z.Perf.t('paths'); Z.Heli && Z.Heli.update(dt, camera, P, G);
      Z.Vehicles && Z.Vehicles.update(dt, keys, G, t);
      if (Z.AI) { Z.AI.tick(dt); Z.AI.updateDebug(dt); } // round 10b: the shared brain's clock, director and F6 readout
      Z.Perf.t('vehicles'); Z.POIs && Z.POIs.update && Z.POIs.update(dt, P, G, t); Z.Perf.t('animals');
      Z.Campaign && Z.Campaign.update && Z.Campaign.update(dt, P, G, t);
      Z.NPCs && Z.NPCs.update && Z.NPCs.update(dt, P, G, t);
      Z.Perf.t('people'); Z.Eco && Z.Eco.update && Z.Eco.update(dt, P, G, t);
      Z.Nemesis && Z.Nemesis.update && Z.Nemesis.update(dt, P, G, t);
      // Real-time 3D Storm Sky Lightning Bolts illuminating the landscape + rolling thunder!
      if (R.wx && R.wx.storm > 0.3 && Math.random() < dt * 0.14 * R.wx.storm && Z.FX && Z.FX.lightningBolt) {
        const la = Math.random() * 6.28, ld = 38 + Math.random() * 55;
        Z.FX.lightningBolt(_v.set(P.pos.x + Math.cos(la) * ld, W.heightAt(P.pos.x + Math.cos(la) * ld, P.pos.z + Math.sin(la) * ld), P.pos.z + Math.sin(la) * ld));
      }
      Z.Perf.t('hordes'); Z.Zombies.details(camera); Z.CarBody.update(camera.position); Z.Zombies.update(dt, P, t, G);
      Z.Contact.crowd(dt, P, Z.Zombies.list, Z.NPCs && Z.NPCs.units, { driving: !!(Z.Vehicles && Z.Vehicles.active) || inHeli });
      Z.Perf.t('zombies'); Z.Physics.update(dt, P);
      Z.Destruct && Z.Destruct.update(dt);
      updateRockets(dt);
      Z.Perf.t('physics'); Z.Stations.update(dt, G, t);
      Z.Base.update(dt, G, t); if (Z.PackUI && G.isSurvival()) Z.PackUI.tick(dt);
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
    Z.Perf.t('base and things');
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
      const atWheel = drivingNow && Z.Vehicles.atWheel(); vm.root.visible = !G._hideVm && (!drivingNow || atWheel) && !heliNow;
      const vaultK = P.vault ? clamp(P.vault.t / Math.max(0.05, P.vault.dur), 0, 1) : 0;
      if (P.slideT > 0 && Math.random() < dt * 20 && Z.FX && Z.FX.dirtBurst) Z.FX.dirtBurst(P.pos, 0.22);
      _vmR.set(1, 0, 0).applyQuaternion(camera.quaternion); vm.update(dt, { latV: P.vel.x * _vmR.x + P.vel.z * _vmR.z, vy: P.vel.y, adsMul: G.mods.adsMul * armK(1.3), hurt: G.armShake || 0, ads: mouse.r && !P.sprinting && !P.swimming && reloadT <= 0 && !build.on && live, sprint: P.sprinting || P.swimming, lookDX: G.lookDX || 0, lookDY: G.lookDY || 0, bob: P.bob, bobPhase: P.bobPhase, breath: Math.sin(t * 1.6), breathT: t, flashlight: !!G.flashlight, laser: !!G.laserOn && live && !build.on && !drivingNow && !heliNow, strafe: strafeIn, landDip: P.landDip, lean: P.lean, wallPull, vaultK, surface: surfaceAt() });
    }
    if (Z.Vehicles && Z.Vehicles.active && vm.root.visible) vm.drive(dt, Z.Vehicles.active);
    Z.Perf.t('camera and hands'); render(dt, t); Z.Perf.t('drawing');
    hitmarkT = Math.max(0, hitmarkT - dt);
    G.hitmark = hitmarkT; G.hitmarkKill = hitmarkKill;
    G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - dt * 1.5);
    if (live) { hudT -= dt; G.onHud && G.onHud(dt, hudT <= 0); if (hudT <= 0) hudT = 0.1; Z.Perf.t('screen display'); }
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
    mat.uniforms.uView.value = scopeRT.texture; mat.uniforms.uOn.value = 1; if (mat.uniforms.uExp) mat.uniforms.uExp.value = G.post && G.post.hdr ? renderer.toneMappingExposure : 0;
    mat.uniforms.uOff.value.set(vm.swayX * 5 + vm.side * 4, -vm.swayY * 5 + vm.kick * 2).addScalar((1 - vm.ads) * 0.5);
  }
  G.renderScope = renderScope;
  function render(dt, t) {
    const W = Z.World;
    if (R && G.state !== 'title') { if (G.state === 'play') updateSky(dt); vm.root.visible = !G._hideVm && !(Z.Vehicles && Z.Vehicles.active && !Z.Vehicles.atWheel()) && !(Z.Heli && Z.Heli.inCabin()); if (vm.laserBeam && (!vm.root.visible || G.state !== 'play')) { vm.laserBeam.visible = false; vm.laserDot.visible = false; } }
    const cp = camera.position;
    W.moon.position.copy(cp).addScaledVector(W.lightDir, 90); W.moon.target.position.copy(cp); W.moon.target.updateMatrixWorld();
    W.sky.position.copy(cp); W.treeline.position.copy(cp); W.skyline.position.copy(cp);
    const extra = [];
    if (R && R.exfils) for (const ex of R.exfils) if (ex.open && !ex.closed) extra.push(ex.emitter);
    if (vm && vm.light && vm.light.intensity > 0) { /* muzzle light is its own point light */ }
    if (Z.Under) Z.Under.update(dt, cp, P, G);
    if (Z.High) Z.High.update(dt, cp, P, G);
    W.updateLights(cp.x, cp.z, t, extra, cp.y);
    const below = !!(Z.Under && Z.Under.K > 0.3), indoors = below || (!!W.buildingAt(cp.x, cp.z) && W.ceilingAt(cp.x, cp.z, cp.y - 0.5) < cp.y + 6);
    G.indoors = indoors;
    const x = R ? R.wx : { rain: 0, snow: 0, ash: 0, storm: 0, wind: 0.3 };
    const day = W.dayness || 0;
    Z.FX.weather(dt, t, { rain: x.rain, snow: x.snow, ash: x.ash, storm: x.storm, wind: x.wind, day, indoors }, cp);
    Z.FX.updateBirds(dt, t, cp, day);
    Z.FX.update(dt, scene.fog);
    if (G.state === 'play' || G.state === 'title') {
      const inBunker = below || Z.POIs && Z.POIs.list && Z.POIs.list.some(p => (p.kind === 'bunker' || p.kind === 'police' || p.kind === 'hospital' || p.kind === 'firehouse') && Math.hypot(p.x - cp.x, p.z - cp.z) < 9.5);
      const inCabin = !!(Z.Vehicles && Z.Vehicles.active && Z.Vehicles.camMode === 1 && Z.Vehicles.active.kind !== 'atv');
      const acZone = P.underwater ? 'underwater' : inCabin ? 'cabin' : inBunker ? 'bunker' : indoors ? 'room' : 'outdoor';
      Z.Audio.updateListener(camera, indoors, acZone);
      Z.Audio.weather(dt, { wind: x.wind, rain: x.rain + x.storm * 0.3, indoors: indoors || inBunker || inCabin, night: 1 - day, day });
      const intensity = R ? clamp(Z.Zombies.list.filter(z => z.alive && z.state === 'chase' && z.pos.distanceTo(P.pos) < 30).length / 14 + (R.event ? 0.3 : 0) + (R.boss ? 0.4 : 0), 0, 1) : 0.1;
      Z.Audio.music(dt, intensity, 90 + intensity * 40, R ? (R.blood || 0) : 0);
    }
    // Overhaul 11: the ground soaks up rain over about a minute and dries over a few minutes (faster by day),
    // so puddles grow while it rains and are still there for a while after it stops
    const rainNow = R ? clamp((R.wx.rain || 0) + (R.wx.storm || 0) * 0.45, 0, 1) : 0;
    if (!R || G.wetAcc == null || !Number.isFinite(G.wetAcc)) G.wetAcc = rainNow;
    else if (rainNow > G.wetAcc) G.wetAcc += (rainNow - G.wetAcc) * Math.min(1, dt / 40);
    else G.wetAcc = Math.max(rainNow, G.wetAcc - dt / (260 - day * 120));
    renderer._wetness = G.wetAcc; renderer._rainNow = indoors ? 0 : rainNow;
    if (W.waterMat && W.waterMat.uniforms.uRain) W.waterMat.uniforms.uRain.value = rainNow;
    // Overhaul 11: one wind for grass, flowers and trees; gusts come and go and roll across the land
    const wa = R && R.wx.wind != null ? R.wx.wind : 0.3;
    const wd = renderer._wind || (renderer._wind = { x: 0.8, z: 0.6, s: 0.3, g: 0 });
    const wang = 0.6 + Math.sin(W.time.value * 0.013) * 0.5 + (G.theme && G.theme.seed ? (G.theme.seed % 628) / 100 : 0);
    wd.x = Math.cos(wang); wd.z = Math.sin(wang); wd.s = wa;
    wd.g = clamp(wa * (0.4 + (0.5 + 0.3 * Math.sin(W.time.value * 0.37) + 0.2 * Math.sin(W.time.value * 0.91 + 1.3)) * 0.9), 0, 1.2);
    // Overhaul 8: grass shrinks into the ground far away instead of stopping at a hard edge
    renderer._grassFade = Z.quality.grass >= 0.9 ? [52, 72] : [40, 58];
    renderer._river = { phase: W.riverPhase || 0 };
    renderer._cloudCover = R ? clamp(R.wx.cover || 0.3, 0, 1) : 0.3;
    // Overhaul 2: height fog follows the ground under you; morning mist pools in low ground on calm dawns
    const at = renderer._atmo || (renderer._atmo = { on: false, baseY: 0, mist: 0 });
    at.on = !!W.physSky;
    if (at.on) {
      const gy = W.terrainAt(cp.x, cp.z, cp.y - 1);
      at.baseY = Number.isFinite(gy) ? damp(at.baseY || gy, gy, 0.6, dt) : at.baseY;
      const calm = 1 - clamp(R ? (R.wx.wind || 0) : 0.3, 0, 1);
      at.mist = smooth(0.19, 0.25, G.tod) * smooth(0.36, 0.29, G.tod) * (0.35 + calm * 0.65) * 0.28; // round 10c: lighter, it was washing whole streets out
      at.cx = W.cloudOff.x * 1.5; at.cz = W.cloudOff.y * 1.5;
      at.tr = W.sunTint.r; at.tg = W.sunTint.g; at.tb = W.sunTint.b;
      at.sky = W.skyState;
    }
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
    const post = G.post;
    if (post && post.autoExp && post.lum > 0) {
      // Overhaul 4: real eye adaptation. Steer exposure so the picture's measured brightness heads for a
      // target (lower at night, so nights stay dark). Eyes adjust to bright light fast and to the dark slowly.
      const target = lerp(0.17, 0.4, day) * (indoors ? 0.9 : 1);
      const err = Math.log2(target / post.lum);
      if (Math.abs(err) > 0.07) G.autoEv = clamp((G.autoEv || 0) + err * (err < 0 ? 2.2 : 0.75) * dt, -0.32, renderer.skylight && renderer.skylight.active && indoors ? lerp(0.44, 1.35, day) : 0.44); // round 13: rooms are truly darker than the street now, and eyes open up for them
      G.adaptExp = Math.pow(2, G.autoEv || 0);
    } else {
      // round 13: eyes open up indoors by how little daylight reaches you (skylight.js), less so at night
      const dim = renderer.skylight && renderer.skylight.active ? 2.1 : 1.24;
      G.adaptExp = damp(G.adaptExp || 1.0, (G.state === 'play' && indoors) ? lerp(1.3, dim, day) : 1.0, 1.35, dt);
      G.autoEv = Math.log2(G.adaptExp);
    }
    if (gradePass.uniforms.uNightVis) gradePass.uniforms.uNightVis.value = post && post.autoExp ? clamp(1 - day * 1.6, 0, 1) * (R && R.blood > 0.5 ? 0.4 : 1) : 0;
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
    // Overhaul 20: the world blurs behind menus (inventory, crafting, pause), and motion blur knows the frame time
    G.menuBlur = damp(G.menuBlur || 0, G.state === 'menu' || G.state === 'over' ? 1 : 0, 9, dt);
    if (gradePass.uniforms.uMenuBlur) gradePass.uniforms.uMenuBlur.value = G.menuBlur > 0.01 ? G.menuBlur : 0;
    if (post) post.frameDt = dt;
    if (gradePass.uniforms.uWetness) gradePass.uniforms.uWetness.value = renderer._wetness || 0;
    if (gradePass.uniforms.uUnder) gradePass.uniforms.uUnder.value = damp(gradePass.uniforms.uUnder.value, G.state === 'play' && P.underwater ? 1 : 0, 14, dt);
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
    Z.Perf.t('sky, weather, sound'); if (!G._skipDraw) {
      // Overhaul 5: dynamic resolution steps on real frame time
      const nowMs = performance.now(); composer.updateDynRes(nowMs - (G._lastFrameMs || nowMs)); G._lastFrameMs = nowMs;
      renderScope(); if (Z.Cabin) Z.Cabin.reflect(Z.Vehicles && Z.Vehicles.active, renderer, scene, G, vm); composer.render();
    }
  }

  // Run state and helpers that game_save.js needs (it is split out of this file)
  G._in = {
    get R() { return R; }, set R(v) { R = v; },
    resetWeaponTimers() { reloadT = 0; cycleT = 0; fireCd = 0; meleeT = 0; swingT = -1; strike = null; meleeBuf = 0; throwT = 0; toss = null; },
    recomputeMods, applyGunMods, setupExfils, build,
    keys, mouse, get vm() { return vm; }, body: () => body, surfaceAt, tryJump,
  };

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
