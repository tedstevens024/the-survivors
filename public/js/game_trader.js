// Survival trader, story quests and bounties: the quest chain, the bounty board, trader stock, buying and selling,
// picking up and repairing world guns. Split out of game.js; game.js and game_save.js reach the two setup helpers through G._in.
(() => {
  const Z = window.Z;
  const { clamp } = Z;
  const G = Z.Game, I = G._in;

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

  I.initSurvivalQuests = initSurvivalQuests;
  I.refreshTraderStock = refreshTraderStock;
})();
