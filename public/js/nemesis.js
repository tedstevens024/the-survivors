// ============================================================================
// HUMAN NEMESIS SYSTEM (Shadow of Mordor-Inspired, Grounded Post-Apocalyptic)
// Applies to ALL non-zombie human NPCs across Raiders, Cautious Survivors & Militia:
//  1. Per-Faction Hierarchy: Grunts -> Lieutenants (3) -> Warlord/Commander (1)
//  2. Dynamic Live Promotion (kills player, survives fight, survives horde, rescued)
//  3. Off-Screen Power Struggles (duels, assassinations, warlord ascensions)
//  4. Persistent Encounter Memory, Visual & Mechanical Scars, Tactical Adaptations
//  5. Contextual Taunts & Radio/Voice Barks referencing past fights, weapons & betrayals
//  6. Cross-Faction Dynamics: Enemy Hunters/Traps/Base Raids, Sworn Allies, Blood-Feud Rivals
//  7. Zombie Apocalypse Twist: Killed by zombies -> Reanimates as Named Special Infected
//  8. Full JSON Save/Load Serialization & 3D Bone-Attached Scar/Armor Meshes
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp } = Z;

  const NM = (Z.Nemesis = {
    profiles: new Map(), // id -> NemesisProfile
    order: [],           // insertion/power order of ids
    traps: [],           // enemy nemesis ambush traps / trip-flares near player loot routes
    caches: [],          // sworn ally shared loot caches
    history: [],         // global world nemesis chronicle (last 24 events)
    pendingReanim: [],   // { id, x, y, z, timer, faction }
    _idSeq: 1,
    _struggleCd: 52,
    _reinfCd: 24,
    _huntCd: 40,
    _barkEl: null,
    _barkT: 0,
  });

  // ---------------------------------------------------------------- PROCEDURAL NAMING & TRAIT TABLES
  const FIRST_NAMES = [
    'Vance', 'Kira', 'Marcus', 'Elena', 'Reyes', 'Dante', 'Sloane', 'Cole', 'Hector', 'Nadia',
    'Gideon', 'Tessa', 'Kane', 'Mara', 'Victor', 'Caleb', 'Sora', 'Bram', 'Rhea', 'Darius',
    'Jax', 'Freya', 'Milo', 'Zara', 'Roman', 'claire', 'Owen', 'Vera', 'Knox', 'Iris',
  ].map(s => s[0].toUpperCase() + s.slice(1));

  const LAST_NAMES = [
    'Mercer', 'Voss', 'Callahan', 'Kowalski', 'Okafor', 'Cross', 'Valdez', 'Harlow',
    'Kestrel', 'Draper', 'Sato', 'Maddox', 'Graves', 'Thorne', 'Navarro', 'Stroud',
    'Hale', 'Keller', 'Vargas', 'Bauer', 'Corbin', 'Ramos', 'Sloan', 'Rook',
  ];

  const FACTION_TITLES = {
    raiders: {
      warlord: ['The Iron Warlord', 'Ash-King', 'The Road Butcher', 'King of Rust', 'The Bone-Broker'],
      lieutenant: ['Iron-Jaw', 'Burn-Bag', 'Skull-Cracker', 'Road-Reaper', 'Scrap-Fang', 'The Ambush', 'Chain-Breaker', 'Red-Mist'],
      prefix: { warlord: 'Warlord', lieutenant: 'Lt.' },
    },
    survivors: {
      warlord: ['The Watchtower', 'Old Guard', 'Shelter-Keeper', 'The Pathfinder', 'Iron-Lantern'],
      lieutenant: ['Dead-Eye', 'The Scavenger', 'Horde-Breaker', 'Trail-Runner', 'Wire-Rat', 'Shield-Bearer', 'Medic-Six', 'Quiet-Step'],
      prefix: { warlord: 'Cmdr.', lieutenant: 'Lead' },
    },
    militia: {
      warlord: ['HELIOS Actual', 'Zero-Protocol', 'The Quarantine', 'Black-Site One', 'Iron-Directive'],
      lieutenant: ['Vanguard', 'Clean-Sweep', 'Overwatch', 'Breach-Zero', 'Night-Sight', 'Red-Line', 'Echo-Lead', 'Lockdown'],
      prefix: { warlord: 'Col.', lieutenant: 'Capt.' },
    },
  };

  const COMBAT_TRAITS = [
    { id: 'flanker', name: 'Relentless Flanker', desc: 'Circles wide around cover to hit exposed flanks', speedMul: 1.18, flankBias: 1.5 },
    { id: 'heavy_suppress', name: 'Suppressive Fire', desc: 'Fires extended rifle bursts that pin targets down', fireCdMul: 0.72, dmgMul: 1.05 },
    { id: 'smoke_tactician', name: 'Smoke Tactician', desc: 'Pops blinding tactical smoke & repositions when wounded', smokeEscape: true },
    { id: 'trap_layer', name: 'Ambush Trapper', desc: 'Plants trip-flares & improvised mines on loot routes', laysTraps: true },
    { id: 'horde_slayer', name: 'Horde Slayer', desc: 'Deals +65% bonus damage to Zombies & Infected Wildlife', antiZombieMul: 1.65 },
    { id: 'iron_nerves', name: 'Iron Nerves', desc: '+30% HP pool and never panics when surrounded', hpMul: 1.30 },
    { id: 'sharpshooter', name: 'Deadeye Marksman', desc: 'High-accuracy long-range shots with tight spread', accMul: 0.5, rangeBonus: 14 },
  ];

  const WEAKNESSES = [
    { id: 'weak_fire', name: 'Fears Fire/Blast', desc: 'Takes +45% damage from fire & explosives', fireWeak: 1.45 },
    { id: 'weak_head', name: 'Exposed Dome', desc: 'No helmet yet — takes +35% headshot damage', headWeak: 1.35 },
    { id: 'weak_cqb', name: 'Poor Close-Quarters', desc: 'Panics & staggers when rushed within 6m', cqbWeak: true },
    { id: 'weak_horde', name: 'Overwhelmed by Swarms', desc: 'Suffers accuracy penalty when 3+ zombies close in', swarmWeak: true },
  ];

  const SCARS = {
    burn_mask: {
      id: 'burn_mask', name: 'Charred Respirator', adaptTrait: 'Flame-Adapted',
      desc: 'Wears sealed gas mask & scorched plate (-70% fire/blast damage)',
      fireResist: 0.70, removesWeak: 'weak_fire',
    },
    ballistic_helmet: {
      id: 'ballistic_helmet', name: 'Welded Riot Helmet', adaptTrait: 'Steel-Skulled',
      desc: 'Bolted titanium helmet & slit visor (-55% headshot damage)',
      headResist: 0.55, removesWeak: 'weak_head',
    },
    spiked_pauldrons: {
      id: 'spiked_pauldrons', name: 'Spiked CQB Rig', adaptTrait: 'Close-Quarters Counter',
      desc: 'Switched to heavy combat shotgun/flamer burst against rushers',
      loadout: 'shotgun', removesWeak: 'weak_cqb',
    },
    prosthetic_arm: {
      id: 'prosthetic_arm', name: 'Steel Prosthetic Arm', adaptTrait: 'Iron-Willed',
      desc: 'Rebuilt forearm actuator (+25% max HP & tighter weapon recoil)',
      hpBonus: 1.25, accMul: 0.75,
    },
    scar_bandage: {
      id: 'scar_bandage', name: 'Bloodied Eye Wrap', adaptTrait: 'Vengeful Grit',
      desc: 'Survived brutal wound (+20% damage against whoever scarred them)',
      dmgBonus: 1.20,
    },
  };
  NM.SCARS = SCARS;

  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function logChronicle(text, faction, kind = 'info') {
    NM.history.unshift({ t: Math.round((Z.Game && Z.Game.R && Z.Game.R.t) || 0), text, faction, kind });
    if (NM.history.length > 26) NM.history.length = 26;
  }

  // ---------------------------------------------------------------- PROFILE FACTORY & HIERARCHY
  function makeProfile(faction, rank, opts = {}) {
    const id = 'NM-' + (NM._idSeq++);
    const ft = FACTION_TITLES[faction] || FACTION_TITLES.raiders;
    const fname = opts.firstName || pick(FIRST_NAMES);
    const lname = opts.lastName || pick(LAST_NAMES);
    const title = opts.title || pick(rank === 'warlord' ? ft.warlord : ft.lieutenant);
    const prefix = ft.prefix[rank] || 'Lt.';
    const t1 = opts.trait1 || pick(COMBAT_TRAITS);
    const t2 = rank === 'warlord' ? pick(COMBAT_TRAITS.filter(x => x.id !== t1.id)) : null;
    const weak = opts.weakness || pick(WEAKNESSES);
    const power = opts.power != null ? opts.power : (rank === 'warlord' ? 12 + ((Math.random() * 5) | 0) : 5 + ((Math.random() * 5) | 0)) + (opts.power != null ? 0 : Math.floor((Z.Levels.world() - 1) * 0.4)); // they grow with you
    const baseHp = (faction === 'militia' ? 195 : faction === 'survivors' ? 165 : 155) + power * 12 + (rank === 'warlord' ? 95 : 0);
    const hpMul = (t1.hpMul || 1) * ((t2 && t2.hpMul) || 1);

    const prof = {
      id,
      faction,                 // 'raiders' | 'survivors' | 'militia'
      originalFaction: faction,
      rank,                    // 'lieutenant' | 'warlord'
      prefix,
      name: opts.name || `${fname} ${lname}`,
      title,
      fullName: `${prefix} ${opts.name || `${fname} ${lname}`} "${title}"`,
      power: clamp(power, 1, 20),
      status: 'active',        // 'active' | 'escaped' | 'zombified' | 'dead' | 'put_down'
      relationTag: faction === 'raiders' ? 'HOSTILE' : (opts.relationTag || 'NEUTRAL'), // 'HOSTILE' | 'NEUTRAL' | 'SWORN_ALLY' | 'BLOOD_FEUD'
      loyalty: faction === 'raiders' ? -100 : (opts.loyalty || 0),
      maxHp: Math.round(baseHp * hpMul),
      squadSize: rank === 'warlord' ? 2 : 1,
      weaponLoadout: opts.weaponLoadout || (faction === 'militia' ? 'rifle_tac' : rank === 'warlord' ? 'lmg' : 'rifle'),
      traits: t2 ? [t1.id, t2.id] : [t1.id],
      weaknesses: [weak.id],
      scars: [],               // array of SCARS ids
      immunities: [],          // human-readable adaptation labels
      memory: [],              // [{ t, tag, detail, weapon }]
      lastPlayerWeapon: '',
      killsPlayer: 0,
      killsZombies: 0,
      killsRivals: 0,
      encounters: 0,
      seed: (Math.random() * 999999) | 0,
      worldUnitId: null,       // linked live unit in Z.NPCs or Z.Zombies
      lastPos: opts.pos ? { x: opts.pos.x, z: opts.pos.z } : null,
      returnCd: 0,             // seconds before an escaped nemesis can re-enter the field
    };
    NM.profiles.set(id, prof);
    NM.order.push(id);
    return prof;
  }

  NM.get = (id) => NM.profiles.get(id) || null;
  NM.list = (filter) => {
    const out = [];
    for (const id of NM.order) {
      const p = NM.profiles.get(id);
      if (p && (!filter || filter(p))) out.push(p);
    }
    return out;
  };
  NM.byFaction = (fid) => NM.list(p => p.faction === fid && p.status !== 'dead' && p.status !== 'put_down');
  NM.getTraitDefs = (p) => (p.traits || []).map(id => COMBAT_TRAITS.find(t => t.id === id)).filter(Boolean);
  NM.getWeakDefs = (p) => (p.weaknesses || []).map(id => WEAKNESSES.find(w => w.id === id)).filter(Boolean);
  NM.getScarDefs = (p) => (p.scars || []).map(id => SCARS[id]).filter(Boolean);

  NM.addMemory = (prof, tag, detail, weapon = '') => {
    if (!prof) return;
    const t = Math.round((Z.Game && Z.Game.R && Z.Game.R.t) || 0);
    prof.memory.unshift({ t, tag, detail, weapon });
    if (prof.memory.length > 14) prof.memory.length = 14;
    if (weapon) prof.lastPlayerWeapon = weapon;
  };

  // ---------------------------------------------------------------- RESET & INITIAL HIERARCHY SEEDING
  NM.reset = () => {
    NM.profiles.clear();
    NM.order.length = 0;
    NM.traps.length = 0;
    NM.caches.length = 0;
    NM.history.length = 0;
    NM.pendingReanim.length = 0;
    NM._idSeq = 1;
    NM._struggleCd = 48;
    NM._reinfCd = 22;
    NM._huntCd = 420;
    // Seed each of the 3 human factions with 1 Warlord + 2 Lieutenants (leaving 1 open Lt slot for live grunt promotion!)
    for (const fid of ['raiders', 'survivors', 'militia']) {
      const wl = makeProfile(fid, 'warlord');
      NM.addMemory(wl, 'founded', `Took command of ${fid.toUpperCase()} sector`);
      for (let i = 0; i < 2; i++) {
        const lt = makeProfile(fid, 'lieutenant');
        NM.addMemory(lt, 'patrol', `Rose through the ${fid} ranks`);
      }
    }
    logChronicle('Faction hierarchies active across Raiders, Survivors & HELIOS Militia', 'system', 'init');
  };

  // ---------------------------------------------------------------- DYNAMIC GRUNT PROMOTION
  // Promotes any non-zombie human grunt into a named Nemesis Lieutenant!
  NM.promoteGrunt = (unit, reason = 'survived_fight', ctx = {}) => {
    if (!unit) return null;
    if (unit.nemesisId && NM.get(unit.nemesisId)) {
      const existing = NM.get(unit.nemesisId);
      existing.power = clamp(existing.power + 2, 1, 20);
      NM.addMemory(existing, reason, ctx.detail || reason.replace(/_/g, ' '), ctx.weapon || '');
      return existing;
    }
    const fid = unit.faction || 'raiders';
    const currentLts = NM.list(p => p.faction === fid && p.rank === 'lieutenant' && p.status !== 'dead' && p.status !== 'put_down');
    // If 3 Lt slots are already full, displace the lowest-power off-screen Lt
    if (currentLts.length >= 3) {
      currentLts.sort((a, b) => a.power - b.power);
      const displaced = currentLts.find(x => !x.worldUnitId) || currentLts[0];
      if (displaced) {
        displaced.status = 'dead';
        NM.addMemory(displaced, 'ousted', 'Replaced in faction ranks');
      }
    }
    const prof = makeProfile(fid, 'lieutenant', {
      name: unit.candidateName || undefined,
      power: reason === 'killed_player' ? 9 : reason === 'rescued_by_player' ? 7 : 6,
      relationTag: reason === 'rescued_by_player' ? 'SWORN_ALLY' : (fid === 'raiders' ? 'HOSTILE' : 'NEUTRAL'),
      loyalty: reason === 'rescued_by_player' ? 100 : (fid === 'raiders' ? -100 : 0),
      pos: unit.pos ? { x: unit.pos.x, z: unit.pos.z } : null,
    });
    const detailMap = {
      killed_player: `Struck down the player (${ctx.weapon || 'firefight'}) — promoted to Lieutenant!`,
      escaped_player: `Survived gunfight with player (${ctx.weapon || 'combat'}) and escaped`,
      survived_horde: `Outlasted a brutal zombie horde assault`,
      rescued_by_player: `Saved from death by the player — pledged as Sworn Ally!`,
    };
    NM.addMemory(prof, reason, ctx.detail || detailMap[reason] || reason, ctx.weapon || '');
    if (reason === 'killed_player') prof.killsPlayer++;
    unit.nemesisId = prof.id;
    unit.rank = prof.rank;
    unit.maxHp = prof.maxHp;
    unit.hp = Math.max(unit.hp, Math.round(prof.maxHp * 0.85));
    prof.worldUnitId = unit.id || null;
    if (unit.bones && NM.applyVisuals) NM.applyVisuals(unit, prof, false);

    logChronicle(`PROMOTED: ${prof.fullName} (${fid.toUpperCase()}) — ${detailMap[reason] || reason}`, fid, 'promote');
    const G = ctx.G || Z.Game;
    if (G && G.banner) {
      const sub = reason === 'rescued_by_player'
        ? `SWORN ALLY · Will reinforce you in combat & drop loot caches`
        : `NEW ${fid.toUpperCase()} LIEUTENANT · Power ${prof.power} · ${(NM.getTraitDefs(prof)[0] || {}).name || 'Veteran'}`;
      G.banner(`NEMESIS PROMOTED · ${prof.fullName}`, sub, 3.8);
    }
    NM.bark(prof, reason, ctx);
    return prof;
  };

  // ---------------------------------------------------------------- SCARS, ADAPTATIONS & CHEATING DEATH
  NM.applyScarAndAdapt = (prof, cause = 'gunfire', lastWeapon = '') => {
    if (!prof) return null;
    let scarId = 'scar_bandage';
    if (cause === 'fire' || cause === 'blast' || cause === 'molotov') scarId = 'burn_mask';
    else if (cause === 'head' || cause === 'sniper') scarId = 'ballistic_helmet';
    else if (cause === 'melee' || cause === 'shotgun' || cause === 'cqb') scarId = 'spiked_pauldrons';
    else if (prof.scars.includes('scar_bandage')) scarId = 'prosthetic_arm';

    if (!prof.scars.includes(scarId)) {
      prof.scars.push(scarId);
      const sc = SCARS[scarId];
      if (sc) {
        if (!prof.immunities.includes(sc.adaptTrait)) prof.immunities.push(sc.adaptTrait);
        if (sc.removesWeak) prof.weaknesses = prof.weaknesses.filter(w => w !== sc.removesWeak);
        if (sc.loadout) prof.weaponLoadout = sc.loadout;
        if (sc.hpBonus) prof.maxHp = Math.round(prof.maxHp * sc.hpBonus);
      }
      prof.power = clamp(prof.power + 2, 1, 20);
      const causeMem = cause === 'fire' || cause === 'blast' ? 'burned_by_fire'
        : cause === 'head' ? 'survived_headshot'
        : cause === 'melee' || cause === 'cqb' ? 'rushed_melee' : 'escaped_gunfight';
      NM.addMemory(prof, causeMem, `Scarred (${SCARS[scarId].name}) & adapted: ${SCARS[scarId].adaptTrait}`, lastWeapon);
      logChronicle(`ADAPTED: ${prof.fullName} returned with ${SCARS[scarId].name} (${SCARS[scarId].adaptTrait})`, prof.faction, 'scar');
    }
    return SCARS[scarId];
  };

  // Called when a Nemesis unit is defeated by Player or escapes
  // Returns { cheatedDeath: bool, scar } if they survive & slip away!
  NM.handleDefeatByPlayer = (unit, cause = 'gunfire', G = null, forceCheat = false) => {
    const prof = unit && unit.nemesisId ? NM.get(unit.nemesisId) : null;
    if (!prof) return { cheatedDeath: false, scar: null };
    const wName = (G && G.weapon && G.weapon() && G.weapon().def && G.weapon().def.name) || prof.lastPlayerWeapon || 'your rifle';
    prof.encounters++;
    // Decapitating headshots / heavy explosions prevent cheating death unless forced in test
    const lethalFinisher = (cause === 'head' && Math.random() < 0.72) || (cause === 'blast' && Math.random() < 0.65);
    const cheatRoll = forceCheat || (!lethalFinisher && prof.scars.length < 3 && Math.random() < 0.42);
    prof.worldUnitId = null;
    if (cheatRoll) {
      prof.status = 'escaped';
      prof.returnCd = 42;
      const scar = NM.applyScarAndAdapt(prof, cause, wName);
      NM.bark(prof, 'cheated_death', { weapon: wName, scar });
      return { cheatedDeath: true, scar };
    }
    prof.status = 'dead';
    NM.addMemory(prof, 'killed_by_player', `Eliminated by player using ${wName}`, wName);
    logChronicle(`SLAIN: ${prof.fullName} eliminated by player (${wName})`, prof.faction, 'kill');
    if (G && G.msg) G.msg(`NEMESIS SLAIN: ${prof.fullName}`);
    return { cheatedDeath: false, scar: null };
  };

  // Called when a Nemesis escapes mid-fight (smoke tactician / low HP withdrawal)
  NM.handleEscape = (unit, cause = 'gunfire', G = null) => {
    let prof = unit.nemesisId ? NM.get(unit.nemesisId) : null;
    const wName = (G && G.weapon && G.weapon() && G.weapon().def && G.weapon().def.name) || 'firearms';
    if (!prof) prof = NM.promoteGrunt(unit, 'escaped_player', { weapon: wName, G });
    if (!prof) return null;
    prof.status = 'escaped';
    prof.returnCd = 34;
    prof.worldUnitId = null;
    const scar = NM.applyScarAndAdapt(prof, cause, wName);
    NM.bark(prof, 'escape', { weapon: wName, scar });
    return prof;
  };

  // ---------------------------------------------------------------- CROSS-FACTION: SWORN ALLY & BETRAYAL
  NM.markSwornAlly = (unitOrProf, G = null) => {
    let prof = unitOrProf && unitOrProf.id && NM.get(unitOrProf.id) ? unitOrProf : null;
    if (!prof && unitOrProf && unitOrProf.pos) {
      prof = unitOrProf.nemesisId ? NM.get(unitOrProf.nemesisId)
        : NM.promoteGrunt(unitOrProf, 'rescued_by_player', { G });
    }
    if (!prof || prof.faction === 'raiders') return null;
    prof.relationTag = 'SWORN_ALLY';
    prof.loyalty = 100;
    NM.addMemory(prof, 'rescued_by_player', 'Swore loyalty after being rescued in combat');
    logChronicle(`SWORN ALLY: ${prof.fullName} pledged to reinforce the player!`, prof.faction, 'ally');
    NM.bark(prof, 'sworn_ally', {});
    return prof;
  };

  NM.triggerBetrayal = (unitOrProf, weaponName = '', G = null) => {
    let prof = unitOrProf && unitOrProf.id && NM.get(unitOrProf.id) ? unitOrProf : null;
    if (!prof && unitOrProf && unitOrProf.nemesisId) prof = NM.get(unitOrProf.nemesisId);
    if (!prof) {
      // Even a non-promoted friendly survivor shot in the back can ascend into a Blood-Feud Nemesis!
      if (unitOrProf && unitOrProf.faction && unitOrProf.faction !== 'raiders') {
        prof = NM.promoteGrunt(unitOrProf, 'betrayed_by_player', {
          detail: 'Shot in the back by the player — swore a Blood-Feud!',
          weapon: weaponName,
          G,
        });
      }
    }
    if (!prof || prof.relationTag === 'BLOOD_FEUD') return prof;
    const wasAlly = prof.relationTag === 'SWORN_ALLY' || (Z.Eco && Z.Eco.getRep(prof.faction) >= 10);
    prof.relationTag = 'BLOOD_FEUD';
    prof.loyalty = -100;
    prof.power = clamp(prof.power + 3, 1, 20);
    NM.addMemory(prof, 'betrayed_by_player', wasAlly ? 'BETRAYED by Sworn Ally — vowed eternal Blood-Feud!' : 'Attacked unprovoked — hunting the player', weaponName);
    logChronicle(`BLOOD-FEUD: ${prof.fullName} defected to hunt the player after betrayal!`, prof.faction, 'betrayal');
    if (G && G.banner) G.banner(`BLOOD-FEUD RIVAL · ${prof.fullName}`, 'Betrayed ally has defected and marked you for death!', 3.8);
    NM.bark(prof, 'betrayal', { weapon: weaponName });
    return prof;
  };

  // ---------------------------------------------------------------- ZOMBIE APOCALYPSE TWIST: ZOMBIFICATION!
  // If a named Nemesis is killed by zombies or infected wildlife (and not decapitated/burned),
  // they reanimate as a Named Special Infected wearing their faction armor, scars & loot!
  NM.onKilledByZombies = (unit, cause = 'bite', G = null, immediate = false) => {
    const prof = unit && unit.nemesisId ? NM.get(unit.nemesisId) : null;
    if (!prof) return false;
    prof.worldUnitId = null;
    if (cause === 'decap' || cause === 'fire' || cause === 'blast') {
      prof.status = 'dead';
      NM.addMemory(prof, 'killed_by_zombies', 'Torn apart & destroyed by the horde (no reanimation)');
      logChronicle(`FALLEN: ${prof.fullName} devoured by the horde`, prof.faction, 'zdeath');
      return false;
    }
    prof.status = 'zombified';
    NM.addMemory(prof, 'killed_by_zombies', 'Overrun by infected — corpse twitching with the virus...');
    const entry = {
      id: prof.id,
      x: unit.pos.x,
      y: unit.pos.y,
      z: unit.pos.z,
      timer: immediate ? 0 : 4.2,
      faction: prof.faction,
    };
    if (immediate) {
      return spawnZombifiedNemesis(entry, G || Z.Game);
    }
    NM.pendingReanim.push(entry);
    logChronicle(`TURNED: ${prof.fullName} fell to zombies — reanimating as Named Special Infected!`, prof.faction, 'zombify');
    if (G && G.msg) G.msg(`☠ ${prof.fullName} fell to the horde — body is reanimating!`);
    return true;
  };

  function spawnZombifiedNemesis(entry, G) {
    const prof = NM.get(entry.id);
    if (!prof || !Z.Zombies || !Z.Zombies.spawn) return null;
    const zType = prof.rank === 'warlord' ? 'juggernaut' : (prof.traits.includes('flanker') ? 'runner' : 'brute');
    const zb = Z.Zombies.spawn(zType, entry.x, entry.z, { rise: true });
    if (!zb) return null;
    zb.nemesisId = prof.id;
    zb.nemesisName = `☠ [INFECTED] ${prof.fullName}`;
    zb.nemesisFaction = prof.originalFaction || prof.faction;
    zb.maxHp = Math.round(Math.max(zb.maxHp, prof.maxHp * 1.45));
    zb.hp = zb.maxHp; zb.level = Math.max(zb.level, prof.power);
    // Transfer recognizable visual scars, helmet, gas mask, prosthetic & faction armor trim onto the undead body!
    NM.applyVisuals(zb, prof, true);
    prof.worldUnitId = 'ZB:' + prof.id;
    prof.lastPos = { x: entry.x, z: entry.z };
    NM.addMemory(prof, 'reanimated_infected', `Reanimated as Named ${zType.toUpperCase()} roaming with the horde`);
    logChronicle(`REANIMATED: ☠ ${prof.fullName} rose as a Named Infected ${zType.toUpperCase()}!`, 'zombies', 'zombify');
    if (G && G.banner) G.banner(`☠ NEMESIS REANIMATED`, `${prof.fullName} rose as a Named Infected ${zType.toUpperCase()} — claim their gear!`, 3.8);
    if (Z.Audio && Z.Audio.screamerShriek) Z.Audio.screamerShriek(zb.pos);
    return zb;
  }

  NM.onZombifiedNemesisKilled = (zb, G = null) => {
    if (!zb || !zb.nemesisId) return;
    const prof = NM.get(zb.nemesisId);
    if (!prof) return;
    prof.status = 'put_down';
    prof.worldUnitId = null;
    NM.addMemory(prof, 'put_down', 'Zombified form finally put to rest by the player');
    logChronicle(`PUT TO REST: ☠ ${prof.fullName} put down — Nemesis loot dropped`, 'zombies', 'kill');
    if (Z.Stations && Z.Stations.addLoot) {
      Z.Stations.addLoot(zb.pos.clone(), 2);
    }
    if (G && G.msg) G.msg(`☠ Put down Infected Nemesis ${prof.fullName} · Signature loot crate dropped!`);
  };

  // ---------------------------------------------------------------- CONTEXTUAL TAUNTS & BARK SYSTEM
  NM.bark = (prof, trigger = 'spotted', ctx = {}) => {
    if (!prof) return '';
    const wName = ctx.weapon || prof.lastPlayerWeapon || 'that rifle';
    const hasFireScar = prof.scars.includes('burn_mask');
    const hasHeadScar = prof.scars.includes('ballistic_helmet');
    const hasCqbScar = prof.scars.includes('spiked_pauldrons');
    const killedBefore = prof.killsPlayer > 0;
    const betrayed = prof.relationTag === 'BLOOD_FEUD';
    const allied = prof.relationTag === 'SWORN_ALLY';

    let line = '';
    if (trigger === 'betrayal') {
      line = `I trusted you against the dead and you shot me with ${wName}?! Blood for blood — you're a dead soldier!`;
    } else if (trigger === 'sworn_ally' || trigger === 'reinforce') {
      line = trigger === 'reinforce'
        ? `Hold your ground! You pulled me out of that horde — ${prof.prefix} ${prof.name} has your six!`
        : `You saved my hide back there. From here on out, ${prof.fullName} owes you a life.`;
    } else if (trigger === 'killed_player') {
      line = `Ha! They sent YOU into the Dead Zone? Remember my name when you wake up — ${prof.fullName}!`;
    } else if (trigger === 'cheated_death' || trigger === 'escape') {
      const scName = ctx.scar ? ctx.scar.name : 'scars';
      line = `Think ${wName} finished me?! I'm crawling out of this with ${scName} — next time I won't miss!`;
    } else if (trigger === 'horde_interrupt') {
      line = `Damn gunfire drew a horde! Drop the infected first before they tear us both apart!`;
    } else if (trigger === 'spotted_return') {
      if (betrayed) line = `Remember me, traitor?! Still gripping ${wName}? Time to settle our blood-feud!`;
      else if (hasFireScar) line = `Tried to roast me alive last time! Look at this respirator — your fire can't touch me now!`;
      else if (hasHeadScar) line = `Aiming for my skull with ${wName} again? Bolted half-inch titanium over it just for you!`;
      else if (hasCqbScar) line = `Thought you could rush me again? Brought a close-quarters equalizer this time!`;
      else if (killedBefore) line = `Back for round two? Put you in the dirt once — happy to do it again!`;
      else line = `${prof.fullName} remembers your face — and ${wName}. Let's finish what we started!`;
    } else if (trigger === 'trap_spring') {
      line = `Walked right into my trip-flare! ${prof.fullName} sends regards — and so does the horde!`;
    } else if (trigger === 'cache_drop') {
      line = `Left a marked supply stash nearby for you, friend. Stay alive out there.`;
    } else if (allied) {
      line = `Good to see you breathing! Keep your head low — the infected are thick tonight.`;
    } else if (prof.faction === 'militia') {
      line = `HELIOS restricted perimeter. Step back or ${prof.fullName} authorizes lethal force.`;
    } else {
      line = `Fresh gear walking right into my sights! ${prof.fullName} claims everything you're carrying!`;
    }

    showBarkUI(prof, line);
    if (Z.Audio && Z.Audio.radioBlip) Z.Audio.radioBlip();
    return line;
  };

  function showBarkUI(prof, line) {
    if (typeof document === 'undefined' || !document.body) return;
    if (!NM._barkEl) {
      const el = document.createElement('div');
      el.id = 'nemesis-bark';
      el.style.cssText = 'position:fixed;bottom:148px;left:50%;transform:translateX(-50%);z-index:115;'
        + 'max-width:560px;padding:10px 16px;background:rgba(10,12,16,0.92);border-left:4px solid #ff4a3a;'
        + 'border-radius:5px;box-shadow:0 8px 26px rgba(0,0,0,0.65);pointer-events:none;'
        + 'font-family:system-ui,-apple-system,sans-serif;color:#eef2f7;display:none;';
      document.body.appendChild(el);
      NM._barkEl = el;
    }
    const fCol = prof.relationTag === 'BLOOD_FEUD' ? '#ff2a85'
      : prof.relationTag === 'SWORN_ALLY' ? '#44ff99'
      : prof.faction === 'militia' ? '#f2b84b'
      : prof.faction === 'survivors' ? '#52e09b' : '#ff4a3a';
    const badge = prof.relationTag === 'BLOOD_FEUD' ? 'BLOOD-FEUD RIVAL'
      : prof.relationTag === 'SWORN_ALLY' ? 'SWORN ALLY'
      : `${prof.faction.toUpperCase()} ${prof.rank.toUpperCase()}`;
    const scarsTxt = prof.immunities.length ? ` · [${prof.immunities.join(' · ')}]` : '';
    NM._barkEl.style.borderLeftColor = fCol;
    NM._barkEl.innerHTML = `<div style="font-size:10px;letter-spacing:1.2px;font-weight:800;color:${fCol};margin-bottom:3px">`
      + `${badge} · ${prof.fullName} (PWR ${prof.power})${scarsTxt}</div>`
      + `<div style="font-size:13px;line-height:1.35;font-style:italic;color:#f4f7fb">"${line}"</div>`;
    NM._barkEl.style.display = 'block';
    NM._barkT = 5.4;
  }

  // ---------------------------------------------------------------- 3D BONE-ATTACHED VISUAL SCARS & RANK INSIGNIA
  // Attaches visible high-detail 3D meshes onto skeletal bones of Human Nemeses AND Zombified Nemeses!
  NM.applyVisuals = (zObj, prof, isUndead = false) => {
    if (!zObj || !zObj.bones || !prof || !Z.S || !Z.Geo || !Z.World || !Z.World.M) return;
    const B = Z.Zombies && Z.Zombies.B;
    if (!B) return;
    const M = Z.World.M;
    // Remove previous nemesis attachments if re-applying
    if (zObj._nmParts) {
      for (const p of zObj._nmParts) if (p.parent) p.parent.remove(p);
    }
    zObj._nmParts = [];
    const addPart = (boneIdx, mesh) => {
      const bone = zObj.bones[boneIdx];
      if (!bone) return;
      mesh.castShadow = true;
      bone.add(mesh);
      zObj._nmParts.push(mesh);
    };

    const accentHex = isUndead ? 0x99ff33
      : prof.relationTag === 'BLOOD_FEUD' ? 0xff1e78
      : prof.relationTag === 'SWORN_ALLY' ? 0x38ff8c
      : prof.faction === 'militia' ? 0xf2b84b
      : prof.faction === 'survivors' ? 0x4ad896 : 0xff3b2f;
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentHex, emissive: accentHex, emissiveIntensity: isUndead ? 1.4 : 0.85, roughness: 0.35, metalness: 0.5,
    });
    const steelMat = M.steel || new THREE.MeshStandardMaterial({ color: 0x5c6672, roughness: 0.35, metalness: 0.82 });
    const darkMat = M.charcoal || new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.72, metalness: 0.35 });

    // 1. Rank Pauldrons + Tactical Radio Antenna (distinguishes Lieutenants & Warlords at a glance!)
    const padSize = prof.rank === 'warlord' ? 0.14 : 0.105;
    for (const s of [-1, 1]) {
      const pdr = new Z.S.Mesh(Z.Geo.bevelBox(padSize, 0.08, padSize * 1.15, 0.015), prof.rank === 'warlord' ? steelMat : darkMat);
      pdr.position.set(s * 0.25, 0.17, 0);
      pdr.rotation.z = -s * 0.28;
      addPart(B.chest, pdr);
      const stripe = new Z.S.Mesh(Z.Geo.box(padSize * 0.9, 0.018, padSize * 1.18), accentMat);
      stripe.position.set(s * 0.255, 0.205, 0);
      addPart(B.chest, stripe);
    }
    if (prof.rank === 'warlord') {
      const ant = new Z.S.Mesh(Z.Geo.cylinder(0.006, 0.008, 0.42, 6), steelMat);
      ant.position.set(-0.14, 0.34, -0.14);
      addPart(B.chest, ant);
      const tip = new Z.S.Mesh(Z.Geo.sphere(0.022, 8, 6), accentMat);
      tip.position.set(-0.14, 0.56, -0.14);
      addPart(B.chest, tip);
    }

    // 2. Persistent Visual Scars & Tactical Adaptations
    if (prof.scars.includes('ballistic_helmet')) {
      const helm = new Z.S.Mesh(Z.Geo.sphere(0.145, 14, 10), steelMat);
      helm.position.set(0, 0.06, -0.005);
      helm.scale.set(1.04, 0.88, 1.08);
      addPart(B.head, helm);
      const visor = new Z.S.Mesh(Z.Geo.bevelBox(0.22, 0.055, 0.06, 0.01), accentMat);
      visor.position.set(0, 0.035, 0.125);
      addPart(B.head, visor);
    }
    if (prof.scars.includes('burn_mask')) {
      const mask = new Z.S.Mesh(Z.Geo.bevelBox(0.16, 0.12, 0.10, 0.02), darkMat);
      mask.position.set(0, -0.02, 0.105);
      addPart(B.head, mask);
      for (const s of [-1, 1]) {
        const canister = new Z.S.Mesh(Z.Geo.cylinder(0.036, 0.036, 0.065, 10), steelMat);
        canister.rotation.x = Math.PI / 2;
        canister.rotation.z = s * 0.45;
        canister.position.set(s * 0.085, -0.04, 0.135);
        addPart(B.head, canister);
      }
    }
    if (prof.scars.includes('scar_bandage')) {
      const wrap = new Z.S.Mesh(Z.Geo.cylinder(0.128, 0.126, 0.062, 12), new THREE.MeshStandardMaterial({ color: 0xcbc2b4, roughness: 0.9 }));
      wrap.position.set(0, 0.05, 0.0);
      wrap.rotation.z = 0.22;
      addPart(B.head, wrap);
    }
    if (prof.scars.includes('spiked_pauldrons')) {
      for (const s of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
          const spk = new Z.S.Mesh(Z.Geo.cone(0.022, 0.095, 6), steelMat);
          spk.position.set(s * (0.27 + k * 0.03), 0.24, (k - 0.5) * 0.07);
          spk.rotation.z = -s * 0.55;
          addPart(B.chest, spk);
        }
      }
    }
    if (prof.scars.includes('prosthetic_arm')) {
      const sleeve = new Z.S.Mesh(Z.Geo.cylinder(0.052, 0.044, 0.28, 10), steelMat);
      sleeve.position.set(0, -0.14, 0);
      addPart(B.rFA, sleeve);
      const piston = new Z.S.Mesh(Z.Geo.cylinder(0.012, 0.012, 0.24, 6), accentMat);
      piston.position.set(0.042, -0.13, 0.01);
      addPart(B.rFA, piston);
    }
  };

  // ---------------------------------------------------------------- DAMAGE MODIFIERS FROM TRAITS / SCARS / WEAKNESSES
  NM.modifyDamage = (prof, dmg, kind = 'bullet', region = 'torso', attackerFaction = 'player') => {
    if (!prof) return dmg;
    let out = dmg;
    const scars = NM.getScarDefs(prof);
    const weaks = NM.getWeakDefs(prof);
    // Scar resistances
    for (const sc of scars) {
      if ((kind === 'fire' || kind === 'blast') && sc.fireResist) out *= (1 - sc.fireResist);
      if (region === 'head' && sc.headResist) out *= (1 - sc.headResist);
    }
    // Weaknesses (still exploitable until adapted!)
    for (const wk of weaks) {
      if ((kind === 'fire' || kind === 'blast') && wk.fireWeak) out *= wk.fireWeak;
      if (region === 'head' && wk.headWeak) out *= wk.headWeak;
    }
    return out;
  };

  // ---------------------------------------------------------------- OFF-SCREEN POWER STRUGGLES
  NM.runPowerStruggle = (G = null) => {
    const fids = ['raiders', 'survivors', 'militia'];
    const fid = pick(fids);
    const active = NM.list(p => p.faction === fid && (p.status === 'active' || p.status === 'escaped'));
    const lts = active.filter(p => p.rank === 'lieutenant');
    const warlord = active.find(p => p.rank === 'warlord');

    // Case A: Warlord seat vacant -> strongest Lieutenant ascends!
    if (!warlord && lts.length > 0) {
      lts.sort((a, b) => b.power - a.power);
      const champ = lts[0];
      const ft = FACTION_TITLES[fid];
      champ.rank = 'warlord';
      champ.prefix = ft.prefix.warlord;
      champ.fullName = `${champ.prefix} ${champ.name} "${champ.title}"`;
      champ.power = clamp(champ.power + 3, 1, 20);
      champ.maxHp = Math.round(champ.maxHp * 1.25);
      champ.squadSize = 2;
      NM.addMemory(champ, 'warlord_ascension', `Claimed the vacant ${fid.toUpperCase()} Warlord/Commander seat!`);
      logChronicle(`ASCENDED: ${champ.fullName} rose to ${fid.toUpperCase()} Commander!`, fid, 'struggle');
      if (G && G.msg) G.msg(`⚔ Power Struggle: ${champ.fullName} seized ${fid.toUpperCase()} command!`);
      return { type: 'ascension', winner: champ };
    }

    // Case B: Two Lieutenants duel / ambush each other off-screen
    if (lts.length >= 2) {
      const a = lts[0], b = lts[1];
      const aWins = (a.power + Math.random() * 6) >= (b.power + Math.random() * 6);
      const winner = aWins ? a : b;
      const loser = aWins ? b : a;
      winner.power = clamp(winner.power + 2, 1, 20);
      winner.killsRivals++;
      if (Math.random() < 0.45 && loser.scars.length < 2) {
        NM.applyScarAndAdapt(loser, 'gunfire', 'rival ambush');
        NM.addMemory(winner, 'duel_won', `Besting rival ${loser.name} in faction power struggle`);
        NM.addMemory(loser, 'duel_survived', `Barely survived assassination attempt by ${winner.name}`);
        logChronicle(`POWER STRUGGLE: ${winner.name} scarred rival ${loser.name} (${fid.toUpperCase()})`, fid, 'struggle');
        return { type: 'duel_scar', winner, loser };
      } else {
        loser.status = 'dead';
        NM.addMemory(winner, 'executed_rival', `Assassinated rival ${loser.fullName} for rank`);
        NM.addMemory(loser, 'executed_by_rival', `Eliminated by ${winner.fullName}`);
        logChronicle(`ASSASSINATION: ${winner.fullName} eliminated rival ${loser.name} (${fid.toUpperCase()})`, fid, 'struggle');
        // Backfill rank with a fresh rising grunt
        const rookie = makeProfile(fid, 'lieutenant', { power: 4 });
        NM.addMemory(rookie, 'recruited', `Filled vacancy left by ${loser.name}`);
        return { type: 'assassination', winner, loser, rookie };
      }
    }

    // Case C: Backfill if fewer than 2 active Lts
    if (lts.length < 2) {
      const rookie = makeProfile(fid, 'lieutenant', { power: 5 });
      NM.addMemory(rookie, 'recruited', `Promoted from ${fid} ranks off-screen`);
      logChronicle(`RISING: ${rookie.fullName} promoted to ${fid.toUpperCase()} Lieutenant`, fid, 'promote');
      return { type: 'backfill', rookie };
    }
    return null;
  };

  // ---------------------------------------------------------------- TRAPS, SWORN ALLY REINFORCEMENTS & UPDATE LOOP
  NM.placeTrap = (prof, x, z) => {
    const y = Z.World ? Z.World.groundAt(x, z) : 0;
    NM.traps.push({ id: prof.id, ownerName: prof.fullName, x, y, z, radius: 3.2, life: 160, armed: true });
    if (NM.traps.length > 8) NM.traps.shift();
  };

  NM.summonSwornAlly = (P, G) => {
    const allies = NM.list(p => p.relationTag === 'SWORN_ALLY' && (p.status === 'active' || p.status === 'escaped') && !p.worldUnitId);
    if (!allies.length || !Z.NPCs || !Z.NPCs.spawnNemesis) return null;
    const prof = allies[0];
    const ang = Math.random() * Math.PI * 2;
    const u = Z.NPCs.spawnNemesis(prof, P.pos.x + Math.cos(ang) * 14, P.pos.z + Math.sin(ang) * 14, { recruited: true });
    if (u) {
      NM.bark(prof, 'reinforce', {});
      logChronicle(`REINFORCEMENT: Sworn Ally ${prof.fullName} arrived to back up the player!`, prof.faction, 'ally');
      // Also occasionally leave a marked supply cache
      if (Z.Stations && Z.Stations.addLoot && Math.random() < 0.5) {
        Z.Stations.addLoot(new Z.M.Vector3(u.pos.x + 1.5, u.pos.y, u.pos.z + 1.5), 2);
        NM.bark(prof, 'cache_drop', {});
      }
    }
    return u;
  };

  NM.update = (dt, P, G, t) => {
    if (!P) return;
    // Bark auto-hide
    if (NM._barkT > 0) {
      NM._barkT -= dt;
      if (NM._barkT <= 0 && NM._barkEl) NM._barkEl.style.display = 'none';
    }
    if (Z.NPCs && Z.NPCs.none && Z.NPCs.none()) return; // Arcade: no rivals, no struggles, no trip-flares
    // Escaped nemesis return cooldowns
    for (const p of NM.profiles.values()) {
      if (p.returnCd > 0) {
        p.returnCd -= dt;
        if (p.returnCd <= 0 && p.status === 'escaped') p.status = 'active';
      }
    }
    // Pending Zombification reanimations!
    for (let i = NM.pendingReanim.length - 1; i >= 0; i--) {
      const r = NM.pendingReanim[i];
      r.timer -= dt;
      if (r.timer <= 0) {
        NM.pendingReanim.splice(i, 1);
        spawnZombifiedNemesis(r, G);
      }
    }
    // Off-screen Faction Power Struggles
    NM._struggleCd -= dt;
    if (NM._struggleCd <= 0) {
      NM._struggleCd = 65 + Math.random() * 45;
      NM.runPowerStruggle(G);
    }
    // Enemy Nemesis Ambush Trip-Flares on player loot routes
    for (let i = NM.traps.length - 1; i >= 0; i--) {
      const tr = NM.traps[i];
      tr.life -= dt;
      if (tr.life <= 0) { NM.traps.splice(i, 1); continue; }
      if (tr.armed && Math.hypot(P.pos.x - tr.x, P.pos.z - tr.z) < tr.radius) {
        tr.armed = false;
        NM.traps.splice(i, 1);
        const prof = NM.get(tr.id);
        if (prof) NM.bark(prof, 'trap_spring', {});
        Z.FX && Z.FX.sparkle && Z.FX.sparkle(new Z.M.Vector3(tr.x, tr.y + 0.5, tr.z), new Z.M.Color(1, 0.25, 0.1), 16);
        // Trip-flare emits massive heat that pulls roaming zombies right to the ambush!
        if (Z.Eco && Z.Eco.emitHeat) Z.Eco.emitHeat({ x: tr.x, y: tr.y, z: tr.z }, 64, 2.0, 'flare_trap', 'raiders');
        if (G && G.msg) G.msg(`⚠ Triggered ${tr.ownerName}'s Ambush Trip-Flare — horde alerted!`);
      }
    }
    // Sworn Ally dynamic reinforcement when player is wounded or swarmed
    NM._reinfCd -= dt;
    if (NM._reinfCd <= 0 && P.hp > 0 && P.hp < P.maxHp * 0.45) {
      NM._reinfCd = 55;
      NM.summonSwornAlly(P, G);
    }
    // Enemy Nemesis / Blood-Feud Rival active hunt & base-heat raid (strictly respecting 80/15/5 cap!)
    NM._huntCd -= dt;
    if (NM._huntCd <= 0 && Z.Eco && Z.Eco.canSpawn('humans') && Z.NPCs && Z.NPCs.spawnNemesis) {
      NM._huntCd = 540 + Math.random() * 300; // a rival comes for you now and then, not every other minute
      const hunters = NM.list(p =>
        (p.relationTag === 'BLOOD_FEUD' || p.faction === 'raiders')
        && p.status === 'active' && !p.worldUnitId && p.returnCd <= 0
      );
      if (hunters.length) {
        // Prioritize Blood-Feud rivals first, then scarred returning raiders!
        hunters.sort((a, b) => (b.relationTag === 'BLOOD_FEUD' ? 10 : b.scars.length) - (a.relationTag === 'BLOOD_FEUD' ? 10 : a.scars.length));
        const hunter = hunters[0];
        const ang = Math.random() * Math.PI * 2;
        const dist = 66 + Math.random() * 18;
        const hx = P.pos.x + Math.cos(ang) * dist, hz = P.pos.z + Math.sin(ang) * dist;
        if (hunter.traits.includes('trap_layer')) {
          NM.placeTrap(hunter, P.pos.x + Math.cos(ang) * 18, P.pos.z + Math.sin(ang) * 18);
        }
        Z.NPCs.spawnNemesis(hunter, hx, hz);
      }
    }
  };

  // ---------------------------------------------------------------- JSON SERIALIZATION (SAVE / LOAD READY)
  NM.serialize = () => ({
    idSeq: NM._idSeq,
    order: NM.order.slice(),
    profiles: NM.list().map(p => Object.assign({}, p, {
      worldUnitId: null,
      traits: p.traits.slice(),
      weaknesses: p.weaknesses.slice(),
      scars: p.scars.slice(),
      immunities: p.immunities.slice(),
      memory: p.memory.map(m => Object.assign({}, m)),
    })),
    history: NM.history.slice(0, 16),
  });

  NM.restore = (data) => {
    if (!data || !Array.isArray(data.profiles)) return;
    NM.profiles.clear();
    NM.order.length = 0;
    NM.traps.length = 0;
    NM.pendingReanim.length = 0;
    NM._idSeq = data.idSeq || (data.profiles.length + 1);
    for (const p of data.profiles) {
      const copy = Object.assign({}, p, { worldUnitId: null });
      NM.profiles.set(copy.id, copy);
      NM.order.push(copy.id);
    }
    NM.history = Array.isArray(data.history) ? data.history.slice() : [];
  };

  NM.reset();
})();
