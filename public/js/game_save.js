// Survival saves: save to a slot, load a slot, respawn after death (bedroll or start) and save and exit to the menu.
// Split out of game.js; the run state (R) and a few helpers stay in game.js and are reached through G._in.
(() => {
  const Z = window.Z;
  const { clamp } = Z;
  const G = Z.Game, I = G._in, P = G.P;
  G.saveSurvival = (slotIdx = G.activeSaveSlot || 0, silent = false) => {
    if (!I.R || !G.isSurvival()) return { ok: false, reason: 'Not in Survival Mode' };
    const PR = Z.Prog;
    const idx = Math.max(0, Math.min((PR.SURV_SLOTS || 3) - 1, slotIdx | 0));
    G.activeSaveSlot = idx;
    const structures = (Z.Base && Z.Base.list || []).map(s => ({
      id: s.def.id, x: s.x, y: s.y, z: s.z, yaw: s.yaw,
      hp: Math.round(s.hp), maxHp: Math.round(s.maxHp), tier: s.tier || 0,
      ammo: s.ammo || 0, fuel: s.fuel || 0, more: Z.Builder ? Z.Builder.saveOf(s) : null,
      isBedroll: Z.Base.bedroll === s,
      chestSlots: !!(s.grid && s.grid.slots), chestSize: s.grid ? [s.grid.w, s.grid.h] : null,
      chestItems: s.grid ? s.grid.items.map(it => Object.assign({}, it)) : null,
    }));
    const guns = G.guns.map(w => w ? {
      id: w.base.id, tier: w.tier || 0, mag: w.mag, reserve: Math.floor(w.reserve || 0),
      att: Object.assign({}, w.att || {}), broken: !!w.broken, fir: !!w.fir, insured: !!w.insured,
    } : null);
    const snap = {
      v: 1,
      savedAt: Date.now(),
      seed: I.R.seed,
      gen: Z.World.gen, // world generator version (saves from before round 10 have none: version 1)
      regionName: G.theme ? G.theme.name : 'Survival Zone',
      mode: Object.assign({}, I.R.mode),
      day: I.R.day || 1,
      nightN: I.R.nightN || 0,
      bloodTonight: !!I.R.bloodTonight,
      tod: G.tod || 0.27,
      clock: G.timeClock24 ? G.timeClock24() : '06:30',
      t: I.R.t || 0,
      weather: I.R.weather || 'clear',
      weatherIdx: I.R.weatherIdx || 0,
      kills: I.R.kills || 0,
      heads: I.R.heads || 0,
      deaths: I.R.deaths || 0,
      bossesKilled: I.R.bossesKilled || 0,
      structuresBuilt: I.R.structuresBuilt || 0,
      credits: G.credits || 0,
      wounds: Z.Wounds ? Z.Wounds.save() : null,
      grenades: G.grenades || 0,
      fireGrens: G.fireGrens || 0,
      flashlight: !!G.flashlight,
      spawnPos: I.R.spawnPos ? Object.assign({}, I.R.spawnPos) : { x: P.pos.x, y: P.pos.y, z: P.pos.z },
      hasBedroll: !!(Z.Base && Z.Base.bedroll && Z.Base.list.includes(Z.Base.bedroll)),
      player: {
        x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw, pitch: P.pitch,
        hp: P.dead ? Math.round(P.maxHp * 0.75) : P.hp, maxHp: P.maxHp,
        stamina: P.stamina, hunger: P.hunger, thirst: P.thirst,
        temp: P.temp, infect: P.infect || 0, ill: Z.Ill.save(), bleed: P.bleed || 0, leg: !!P.leg, arm: !!P.arm, limp: Math.round(P.limp || 0),
      },
      tree: JSON.parse(JSON.stringify(I.R.tree)),
      boonIds: (I.R.boons || []).map(b => b.id),
      pendingBoons: I.R.pendingBoons || 0,
      slot: G.slot || 0,
      guns,
      pack: { w: G.pack.w, h: G.pack.h, slots: true, items: G.pack.items.map(it => Object.assign({}, it)) },
      box: { w: G.box.w, h: G.box.h, slots: true, items: G.box.items.map(it => Object.assign({}, it)) },
      trust: Z.Trust ? Z.Trust.save() : null, home: Z.Settle ? Z.Settle.save() : null, guide: Z.Guide ? Z.Guide.save() : null, tools: Z.ToolCare ? Z.ToolCare.save() : null, // what people think of you, and who lives with you
      deeds: Z.Deeds ? Z.Deeds.save() : null, // what people out there have put up (deeds.js)
      land: Z.Harvest ? Z.Harvest.save() : null, // what you picked and broke out there, and when
      menu: Z.PackUI ? Z.PackUI.save() : null, // what is on the quick keys, lying on the ground and in the making
      quests: G.quests ? JSON.parse(JSON.stringify(G.quests)) : null,
      traderStock: G.traderStock ? JSON.parse(JSON.stringify(G.traderStock)) : null,
      structures,
      campaign: Z.Campaign ? Z.Campaign.serialize() : null,
      npcs: Z.NPCs ? Z.NPCs.serialize() : null,
      eco: Z.Eco ? Z.Eco.serialize() : null,
      nemesis: Z.Nemesis ? Z.Nemesis.serialize() : null,
      ai: Z.AI ? Z.AI.serialize() : null, // what each kind of creature has learned about this player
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
    const th = G.newWorld(snap.seed, false, snap.gen || 1);
    const W = Z.World; if (Z.Wounds) Z.Wounds.load(snap.wounds);
    // Stream chunks around the saved player position so terrain & structures load solidly before placing!
    const px = snap.player ? snap.player.x : 0, pz = snap.player ? snap.player.z : 0;
    let guard = 0;
    while (W.stream(px, pz, 2) > 0 && guard < 35) guard++; if (Z.Wounds) Z.Wounds.rush();

    const boons = (snap.boonIds || []).map(id => PR.BOONS.find(b => b.id === id)).filter(Boolean);
    I.R = G.run = {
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
    G.pack = new PR.Grid(snap.pack.w || 8, snap.pack.h || 5, (snap.pack.items || []).map(it => Object.assign({}, it)), !!snap.pack.slots); if (!snap.pack.slots) G.pack.toSlots(8, 5); // (an older save: every thing gets its square, like goes onto like)
    G.box = new PR.Grid(snap.box.w || 2, snap.box.h || 2, (snap.box.items || []).map(it => Object.assign({}, it)), !!snap.box.slots); if (!snap.box.slots) G.box.toSlots(4, 1);
    G.guns = [null, null, null];
    G.slot = snap.slot || 0;
    I.recomputeMods();
    // Restore exact weapons, attachments, ammo & broken status
    for (let i = 0; i < (snap.guns || []).length && i < 3; i++) {
      const sg = snap.guns[i];
      if (!sg || !Z.Guns.byId[sg.id]) continue;
      const w = Z.Guns.make(sg.id, sg.tier || 0);
      w.att = Object.assign({}, sg.att || {});
      w.broken = !!sg.broken; w.fir = !!sg.fir; w.insured = !!sg.insured;
      Z.Attach.apply(w);
      I.applyGunMods(w);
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

    // Rebuild all saved base structures, material tiers, storage chests & bedrolls!
    if (snap.structures && snap.structures.length && Z.Base) {
      let savedBedroll = null;
      for (const sd of snap.structures) {
        const def = Z.Base.byId[sd.id];
        if (!def) continue;
        const placed = Z.Base.place(def, sd.x, sd.z, sd.yaw || 0, sd.y, { load: true, tier: sd.tier || 0, v: sd.more ? sd.more.v : undefined }); placed.onWorld = sd.more ? !!sd.more.on : null;
        placed.tier = sd.tier || 0;
        placed.maxHp = sd.maxHp || placed.maxHp;
        placed.hp = Math.min(placed.maxHp, sd.hp || placed.maxHp);
        placed.ammo = sd.ammo || 0;
        placed.fuel = sd.fuel || 0;
        if (def.surv && sd.more) Z.Builder.loadOf(placed, sd.more);
        if (placed.tier > 0 && Z.Structural && !def.surv) {
          const tMat = Z.Structural.getTierMat(placed.tier);
          placed.mesh.traverse(o => { if (o.isMesh && !o.userData.noTierSwap) o.material = tMat; });
        }
        if (placed.grid && sd.chestItems) {
          placed.grid.items = sd.chestItems.map(it => Object.assign({}, it)); if (sd.chestSize) [placed.grid.w, placed.grid.h] = sd.chestSize; placed.grid.slots = !!sd.chestSlots; if (!sd.chestSlots) placed.grid.toSlots();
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
    P.baseHp = 100 + G.mods.hpBonus; P.infect = sp.infect || 0; P.maxHp = Z.Ill.maxFor(P.baseHp);
    P.hp = Math.min(P.maxHp, Math.max(15, sp.hp || P.maxHp));
    P.stamina = sp.stamina != null ? sp.stamina : 100;
    P.hunger = sp.hunger != null ? sp.hunger : 80;
    P.thirst = sp.thirst != null ? sp.thirst : 80;
    P.temp = sp.temp != null ? sp.temp : 37.0;
    P.infect = sp.infect || 0; Z.Ill.load(sp.ill); if (!sp.ill && P.infect >= 100) P.infect = 95; P.bleed = sp.bleed || 0; P.leg = !!sp.leg; P.arm = !!sp.arm; P.limp = sp.limp || 0;
    P.dead = false; P.crouch = 0; P.lean = 0; P.slideT = 0; P.lastHurt = -99; P.vault = null; P.recoilP = P.recoilY = 0;
    I.resetWeaponTimers();

    G.tod = snap.tod != null ? snap.tod : 0.27;
    if (snap.quests) G.quests = JSON.parse(JSON.stringify(snap.quests)); else I.initSurvivalQuests();
    if (snap.traderStock) G.traderStock = JSON.parse(JSON.stringify(snap.traderStock)); else I.refreshTraderStock();
    if (Z.Campaign) { Z.Campaign.reset(true); if (snap.campaign) Z.Campaign.restore(snap.campaign); }
    if (Z.Eco && snap.eco) Z.Eco.restore(snap.eco);
    if (Z.AI && snap.ai) Z.AI.restore(snap.ai);
    if (Z.Nemesis && snap.nemesis) Z.Nemesis.restore(snap.nemesis);
    if (Z.NPCs && snap.npcs) Z.NPCs.restore(snap.npcs);
    Z.Levels.settle(); if (Z.PackUI) Z.PackUI.load(snap.menu);
    if (Z.Map) Z.Map.restore(snap.waypoints || []); if (Z.Deeds) Z.Deeds.load(snap.deeds);
    if (Z.Harvest) Z.Harvest.load(snap.land);
    if (Z.Trust) Z.Trust.load(snap.trust); if (Z.Settle) Z.Settle.load(snap.home); if (Z.Guide) Z.Guide.load(snap.guide); if (Z.ToolCare) Z.ToolCare.load(snap.tools);
    I.setupExfils();

    G.state = 'play';
    G.preview = false;
    Z.Audio.init(); Z.Audio.setVolume(G.save.settings.vol, G.save.settings.music);
    Z.Audio && Z.Audio.powerup && Z.Audio.powerup();
    G.banner(`DAY ${I.R.day} · ${th.name.toUpperCase()}`, `${G.timeClock24()}`, 3.8);
    G.onRunStart && G.onRunStart();
    return true;
  };

  // Respawn: choose your Bedroll OR the Starting Drop Zone — never kicks you to Main Menu!
  G.respawnSurvival = (where = 'start') => {
    if (!I.R || !G.isSurvival()) return false;
    const W = Z.World;
    let tx, ty, tz, label;
    const br = Z.Base && Z.Base.bedroll && Z.Base.list.includes(Z.Base.bedroll) ? Z.Base.bedroll : null;
    if (where === 'bedroll' && br) {
      tx = br.x; ty = br.y + 0.26; tz = br.z;
      label = 'RESPAWNED ON BEDROLL';
    } else {
      const sp = I.R.spawnPos || { x: 0, y: W.groundAt(0, 0), z: 0 };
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
    Z.Ill.fresh(); G.recomputeMods(); P.hp = Math.round(P.maxHp * 0.75); P.stamina = 100;
    P.hunger = Math.max(P.hunger, 70); P.thirst = Math.max(P.thirst, 70);
    P.dead = false;
    P.crouch = 0; P.slideT = 0; P.lastHurt = I.R.t || 0;
    G.hurtFlash = 0; G.lowHp = 0;
    G.state = 'play';
    G.saveSurvival(G.activeSaveSlot || 0, true);
    Z.Audio && Z.Audio.powerup && Z.Audio.powerup();
    G.banner(label, `Day ${I.R.day} · Base, chests, quests & gear remain intact`, 3.8);
    return true;
  };

  G.exitSurvivalToMenu = (saveFirst = true) => {
    if (saveFirst && I.R && G.isSurvival()) G.saveSurvival(G.activeSaveSlot || 0, true);
    if (Z.Vehicles && Z.Vehicles.active) Z.Vehicles.exit(G);
    if (I.build.on) G.toggleBuild(false);
    I.R = G.run = null;
    G.state = 'title';
    G.newWorld((Math.random() * 1e9) | 0, true);
    Z.UI && Z.UI.openHub && Z.UI.openHub('front');
  };
})();
