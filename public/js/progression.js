// Per run: XP levels, skill points and a 60-node skill tree, plus a pick of 1 of 3 boons each level (all reset every run).
// Kept between runs (localStorage): scrap, the stash, hideout upgrades, blueprints and stats.
(() => {
  const Z = window.Z;
  const PR = (Z.Prog = {});
  const KEY = 'hold-the-yard-save-v1';

  // ---------------------------------------------------------------- the skill tree: 5 branches, tiers 1-5, multi-rank nodes, capstones
  // fx(m, r): add the node's effect at rank r into the modifier object m
  const N = [];
  const node = (id, br, tier, col, name, ranks, desc, req, fx, capstone) => N.push({ id, br, tier, col, name, ranks, desc, req: req || [], fx, capstone: !!capstone });
  // Gunnery
  node('g_dmg', 'gun', 1, 0, 'Steady Hands', 5, '+4% weapon damage per rank', null, (m, r) => m.dmgMul += 0.04 * r);
  node('g_rel', 'gun', 1, 1, 'Fast Fingers', 3, '6% faster reloads per rank', null, (m, r) => m.reloadMul *= Math.pow(0.94, r));
  node('g_head', 'gun', 2, 0, 'Brain Surgeon', 3, '+12% headshot damage per rank', ['g_dmg'], (m, r) => m.headMul += 0.12 * r);
  node('g_rec', 'gun', 2, 1, 'Recoil Control', 3, '10% less recoil per rank', ['g_rel'], (m, r) => m.recoilMul *= Math.pow(0.9, r));
  node('g_ammo', 'gun', 2, 2, 'Deep Pockets', 3, '+15% reserve ammo per rank', ['g_rel'], (m, r) => m.ammoMul += 0.15 * r);
  node('g_ads', 'gun', 3, 0, 'Snap Aim', 2, '15% faster aiming per rank', ['g_head'], (m, r) => m.adsMul *= Math.pow(0.85, r));
  node('g_pen', 'gun', 3, 1, 'Armor Piercer', 2, 'Bullets punch through one more target per rank', ['g_rec'], (m, r) => m.penBonus += 0.6 * r);
  node('g_mag', 'gun', 3, 2, 'Extended Mags', 2, '+10% magazine size per rank', ['g_ammo'], (m, r) => m.magMul += 0.1 * r);
  node('g_crit', 'gun', 4, 0, 'Lucky Round', 3, '4% chance per rank for a shot to deal triple damage', ['g_ads', 'g_pen'], (m, r) => m.critChance += 0.04 * r);
  node('g_rpm', 'gun', 4, 1, 'Trigger Discipline', 2, '+6% fire rate per rank', ['g_pen', 'g_mag'], (m, r) => m.rpmMul += 0.06 * r);
  node('g_cap', 'gun', 5, 1, 'Gunsmith Legend', 1, 'Start every run with a forged sidearm and +15% damage', ['g_crit', 'g_rpm'], (m) => { m.dmgMul += 0.15; m.startForged = 1; }, true);
  node('g_spread', 'gun', 4, 2, 'Tight Groupings', 2, '15% tighter hip-fire per rank', ['g_mag'], (m, r) => m.spreadMul *= Math.pow(0.85, r));
  // Survival
  node('s_hp', 'sur', 1, 0, 'Thick Skin', 5, '+10 max health per rank', null, (m, r) => m.hpBonus += 10 * r);
  node('s_regen', 'sur', 1, 1, 'Quick Clotting', 3, 'Health comes back 20% sooner per rank', null, (m, r) => m.regenDelay *= Math.pow(0.8, r));
  node('s_armor', 'sur', 2, 0, 'Padded Jacket', 3, 'Take 5% less damage per rank', ['s_hp'], (m, r) => m.armor += 0.05 * r);
  node('s_rate', 'sur', 2, 1, 'Second Wind', 3, 'Heal 25% faster per rank', ['s_regen'], (m, r) => m.regenMul += 0.25 * r);
  node('s_med', 'sur', 2, 2, 'Field Medic', 2, 'Medical items heal 30% more per rank', ['s_regen'], (m, r) => m.medMul += 0.3 * r);
  node('s_blast', 'sur', 3, 0, 'Blast Shield', 2, 'Take 30% less damage from explosions per rank', ['s_armor'], (m, r) => m.blastResist += 0.3 * r);
  node('s_steal', 'sur', 3, 1, 'Vampire Tithe', 3, 'Heal 1 health per kill per rank', ['s_rate'], (m, r) => m.lifesteal += r);
  node('s_grab', 'sur', 3, 2, 'Slippery', 2, 'Zombies deal 8% less melee damage per rank', ['s_med'], (m, r) => m.armor += 0.04 * r);
  node('s_last', 'sur', 4, 0, 'Last Stand', 1, 'Once per run, survive a killing blow with 1 health', ['s_blast', 's_steal'], (m) => m.lastStand = 1);
  node('s_hp2', 'sur', 4, 1, 'Iron Constitution', 3, '+15 max health per rank', ['s_steal'], (m, r) => m.hpBonus += 15 * r);
  node('s_ember', 'sur', 4, 2, 'Burning Blood', 2, '10% chance per rank to set an attacker on fire', ['s_grab'], (m, r) => m.thorns += 0.1 * r);
  node('s_cap', 'sur', 5, 1, 'Unkillable', 1, 'Start with Lazarus Knot and +25 max health', ['s_last', 's_hp2'], (m) => { m.hpBonus += 25; m.startLazarus = 1; }, true);
  // Scavenging
  node('c_pts', 'sca', 1, 0, 'Bounty Hunter', 5, '+5% points per rank', null, (m, r) => m.pointsMul += 0.05 * r);
  node('c_start', 'sca', 1, 1, 'Nest Egg', 3, 'Start runs with 250 more points per rank', null, (m, r) => m.startPoints += 250 * r);
  node('c_loot', 'sca', 2, 0, 'Keen Eye', 3, 'Find 15% more loot per rank', ['c_pts'], (m, r) => m.lootMul += 0.15 * r);
  node('c_drop', 'sca', 2, 1, 'Lucky Charm', 3, 'Power-ups drop 20% more often per rank', ['c_start'], (m, r) => m.dropMul += 0.2 * r);
  node('c_carry', 'sca', 2, 2, 'Pack Mule', 3, 'Carry 4 kg more per rank before slowing', ['c_start'], (m, r) => m.carryKg += 4 * r);
  node('c_crate', 'sca', 3, 0, 'Cache Whisperer', 3, 'Rare guns come out of caches more often', ['c_loot'], (m, r) => m.crateLuck += 0.25 * r);
  node('c_disc', 'sca', 3, 1, 'Haggler', 3, 'Everything costs 5% less per rank', ['c_drop'], (m, r) => m.priceMul *= Math.pow(0.95, r));
  node('c_sell', 'sca', 3, 2, 'Fence', 2, 'Stash items sell for 15% more scrap per rank', ['c_carry'], (m, r) => m.sellMul += 0.15 * r);
  node('c_xp', 'sca', 4, 0, 'Fast Learner', 3, '+10% XP per rank', ['c_crate', 'c_disc'], (m, r) => m.xpMul += 0.1 * r);
  node('c_forged', 'sca', 4, 1, 'Blessed Cache', 2, '6% chance per rank that a cache gun comes forged', ['c_crate'], (m, r) => m.crateForged += 0.06 * r);
  node('c_keep', 'sca', 4, 2, 'Secure Pouch', 2, 'Keep 1 backpack item per rank when you die', ['c_sell'], (m, r) => m.keepOnDeath += r);
  node('c_cap', 'sca', 5, 1, 'Kingpin', 1, 'Double points for the first 2 minutes of each run', ['c_xp', 'c_forged'], (m) => m.kingpin = 1, true);
  // Mobility
  node('m_spd', 'mob', 1, 0, 'Light Step', 3, '+3% move speed per rank', null, (m, r) => m.moveMul += 0.03 * r);
  node('m_sta', 'mob', 1, 1, 'Long Lungs', 3, '+25% stamina per rank', null, (m, r) => m.staminaMul += 0.25 * r);
  node('m_spr', 'mob', 2, 0, 'Sprinter', 3, '+5% sprint speed per rank', ['m_spd'], (m, r) => m.sprintMul += 0.05 * r);
  node('m_jump', 'mob', 2, 1, 'Spring Heels', 2, '+10% jump height per rank', ['m_sta'], (m, r) => m.jumpMul += 0.1 * r);
  node('m_crouch', 'mob', 2, 2, 'Low Profile', 2, 'Crouch-walk 20% faster per rank', ['m_sta'], (m, r) => m.crouchMul += 0.2 * r);
  node('m_swap', 'mob', 3, 0, 'Quick Swap', 2, 'Switch weapons 30% faster per rank', ['m_spr'], (m, r) => m.swapMul *= Math.pow(0.7, r));
  node('m_fire', 'mob', 3, 1, 'Run and Gun', 2, 'Fire sooner after sprinting', ['m_jump'], (m, r) => m.sprintOut *= Math.pow(0.6, r));
  node('m_extract', 'mob', 3, 2, 'Exit Planner', 3, 'Extract 15% faster per rank', ['m_crouch'], (m, r) => m.extractMul *= Math.pow(0.85, r));
  node('m_fall', 'mob', 4, 0, 'Cat Landing', 1, 'No damage from falls', ['m_swap'], (m) => m.noFall = 1);
  node('m_dodge', 'mob', 4, 1, 'Slip Away', 3, '5% chance per rank to dodge a hit', ['m_fire', 'm_extract'], (m, r) => m.dodge += 0.05 * r);
  node('m_wep', 'mob', 4, 2, 'Third Holster', 1, 'Carry a third gun', ['m_extract'], (m) => m.gunSlots += 1);
  node('m_cap', 'mob', 5, 1, 'Ghost', 1, 'Start with Fleetfoot; zombies notice you 30% later', ['m_dodge', 'm_fall'], (m) => { m.startFleet = 1; m.stealth += 0.3; }, true);
  // Machines (perks, explosives, the forge)
  node('x_slot', 'mac', 1, 0, 'Iron Stomach', 2, '+1 perk slot per rank', null, (m, r) => m.perkSlots += r);
  node('x_gren', 'mac', 1, 1, 'Grenadier', 3, '+1 grenade per rank', null, (m, r) => m.grenadeMax += r);
  node('x_perk', 'mac', 2, 0, 'Loyal Customer', 3, 'Perks cost 8% less per rank', ['x_slot'], (m, r) => m.perkDiscount *= Math.pow(0.92, r));
  node('x_blast', 'mac', 2, 1, 'Demolitions', 3, '+15% explosive damage per rank', ['x_gren'], (m, r) => m.blastMul += 0.15 * r);
  node('x_melee', 'mac', 2, 2, 'Heavy Hands', 3, '+30% melee damage per rank', ['x_gren'], (m, r) => m.meleeMul += 0.3 * r);
  node('x_forge', 'mac', 3, 0, 'Apprentice Smith', 2, 'Forging costs 15% less per rank', ['x_perk'], (m, r) => m.forgeDiscount *= Math.pow(0.85, r));
  node('x_radius', 'mac', 3, 1, 'Wide Blast', 2, '+15% explosion radius per rank', ['x_blast'], (m, r) => m.blastRadius += 0.15 * r);
  node('x_power', 'mac', 3, 2, 'Overtime', 3, 'Power-ups last 20% longer per rank', ['x_melee'], (m, r) => m.powerTime += 0.2 * r);
  node('x_slot2', 'mac', 4, 0, 'Bottomless', 1, '+1 more perk slot', ['x_forge', 'x_radius'], (m) => m.perkSlots += 1);
  node('x_regen', 'mac', 4, 1, 'Recharge', 2, 'Grenades come back over time', ['x_radius'], (m, r) => m.grenadeRegen += r);
  node('x_boon', 'mac', 4, 2, 'Fortune', 2, 'Boon picks show rarer choices', ['x_power'], (m, r) => m.boonLuck += 0.15 * r);
  node('x_cap', 'mac', 5, 1, 'Patch Press Royalty', 1, 'Start every run with a random perk', ['x_slot2', 'x_regen'], (m) => m.startPerk = 1, true);
  PR.NODES = N; PR.byId = Object.fromEntries(N.map(n => [n.id, n]));
  PR.BRANCHES = [{ id: 'gun', name: 'Gunnery', color: '#e0a040' }, { id: 'sur', name: 'Survival', color: '#d94a3a' }, { id: 'sca', name: 'Scavenging', color: '#3fbf8f' }, { id: 'mob', name: 'Mobility', color: '#4aa0e0' }, { id: 'mac', name: 'Machines', color: '#b070e0' }];
  PR.nodeCost = (n, rank) => (n.capstone ? 3 : n.tier >= 4 ? 2 : 1);

  // ---------------------------------------------------------------- in-run boons
  PR.BOONS = [
    { id: 'hollow', name: 'Hollow Points', r: 0, desc: '+12% damage', fx: m => m.dmgMul += 0.12 },
    { id: 'quick', name: 'Greased Mags', r: 0, desc: '15% faster reloads', fx: m => m.reloadMul *= 0.85 },
    { id: 'tough', name: 'Scar Tissue', r: 0, desc: '+20 max health', fx: m => m.hpBonus += 20 },
    { id: 'legs', name: 'Second Legs', r: 0, desc: '+6% move speed', fx: m => m.moveMul += 0.06 },
    { id: 'coin', name: 'Coin Purse', r: 0, desc: '+10% points', fx: m => m.pointsMul += 0.1 },
    { id: 'ammo', name: 'Ammo Belt', r: 0, desc: '+25% reserve ammo', fx: m => m.ammoMul += 0.25 },
    { id: 'aim', name: 'Hawk Eyes', r: 0, desc: '+15% headshot damage', fx: m => m.headMul += 0.15 },
    { id: 'pack', name: 'Strong Back', r: 0, desc: 'Carry 5 kg more', fx: m => m.carryKg += 5 },
    { id: 'blood', name: 'Blood Pact', r: 1, desc: 'Heal 2 health per kill', fx: m => m.lifesteal += 2 },
    { id: 'fire', name: 'Incendiary Rounds', r: 1, desc: '10% chance to set targets on fire', fx: m => m.igniteChance += 0.1 },
    { id: 'crit', name: 'Loaded Dice', r: 1, desc: '6% chance for triple damage', fx: m => m.critChance += 0.06 },
    { id: 'rpm', name: 'Hair Trigger', r: 1, desc: '+10% fire rate', fx: m => m.rpmMul += 0.1 },
    { id: 'gren', name: 'Bandolier', r: 1, desc: '+2 grenades and they refill over time', fx: m => { m.grenadeMax += 2; m.grenadeRegen += 1; } },
    { id: 'armor', name: 'Scrap Plating', r: 1, desc: 'Take 10% less damage', fx: m => m.armor += 0.1 },
    { id: 'pen', name: 'Tungsten Cores', r: 1, desc: 'Bullets pierce one more target', fx: m => m.penBonus += 0.6 },
    { id: 'luck', name: 'Horseshoe', r: 1, desc: 'Power-ups drop 35% more often', fx: m => m.dropMul += 0.35 },
    { id: 'chain', name: 'Shock Rounds', r: 2, desc: 'Kills arc lightning to 2 nearby zombies', fx: m => m.chain += 2 },
    { id: 'boom', name: 'Volatile Corpses', r: 2, desc: '15% of kills explode', fx: m => m.corpseBoom += 0.15 },
    { id: 'slot', name: 'Extra Stomach', r: 2, desc: '+1 perk slot', fx: m => m.perkSlots += 1 },
    { id: 'vamp', name: 'Red Harvest', r: 2, desc: 'Headshot kills heal 8', fx: m => m.headHeal += 8 },
    { id: 'rush', name: 'Adrenaline', r: 2, desc: 'Kills give a short burst of speed', fx: m => m.rush += 1 },
    { id: 'mag', name: 'Bottomless Mag', r: 2, desc: '20% chance a shot uses no ammo', fx: m => m.freeShot += 0.2 },
    { id: 'reap', name: "Reaper's Tithe", r: 3, desc: 'Every 25th kill drops a power-up', fx: m => m.tithe = 25 },
    { id: 'god', name: 'Forged Fortune', r: 3, desc: 'Your current gun becomes forged', fx: (m, g) => g && g.forgeCurrent() },
  ];
  PR.rollBoons = (mods, n = 3) => {
    const luck = mods.boonLuck || 0, out = [], pool = PR.BOONS.slice();
    while (out.length < n && pool.length) {
      const w = pool.map(b => [1, 0.55 + luck, 0.25 + luck, 0.08 + luck * 0.5][b.r]);
      let s = w.reduce((a, b) => a + b, 0), x = Math.random() * s, i = 0;
      for (; i < pool.length; i++) { x -= w[i]; if (x <= 0) break; }
      out.push(pool.splice(Math.min(i, pool.length - 1), 1)[0]);
    }
    return out;
  };

  // ---------------------------------------------------------------- loot items (grid size w x h, weight kg, value in scrap)
  PR.ITEMS = {
    scrap: { name: 'Scrap Metal', w: 1, h: 1, kg: 1.0, v: 15, tier: 0, color: '#8a8478', mat: 1 },
    stone: { name: 'Stone', w: 1, h: 1, kg: 1.2, v: 10, tier: 0, color: '#8c8a82', mat: 1 },
    planks: { name: 'Planks', w: 2, h: 1, kg: 1.4, v: 8, tier: 0, color: '#9a7048', mat: 1 },
    nails: { name: 'Box of Nails', w: 1, h: 1, kg: 0.5, v: 12, tier: 0, color: '#9098a0', mat: 1 },
    repairkit: { name: 'Vehicle Repair Kit', w: 2, h: 1, kg: 1.6, v: 130, tier: 1, color: '#d49a3a', mat: 1 },
    water: { name: 'Water Bottle', w: 1, h: 2, kg: 0.6, v: 14, tier: 0, color: '#60a8e0', drink: 45 },
    soda: { name: 'Flat Soda', w: 1, h: 1, kg: 0.4, v: 10, tier: 0, color: '#d05050', drink: 25, food: 5 },
    jerky: { name: 'Jerky', w: 1, h: 1, kg: 0.2, v: 16, tier: 0, color: '#8a4a2a', food: 30, drink: -5 },
    bandage: { name: 'Bandage', w: 1, h: 1, kg: 0.1, v: 18, tier: 0, color: '#f0ece0', bandage: 1, heal: 8 },
    splint: { name: 'Splint', w: 1, h: 2, kg: 0.5, v: 25, tier: 1, color: '#c0a070', splint: 1 },
    wire: { name: 'Copper Wire', w: 1, h: 1, kg: 0.6, v: 25, tier: 0, color: '#c07040' },
    cans: { name: 'Canned Food', w: 1, h: 1, kg: 0.5, v: 20, tier: 0, color: '#b0a060', food: 40, drink: 5 },
    batt: { name: 'Batteries', w: 1, h: 1, kg: 0.4, v: 30, tier: 0, color: '#60a0a0' },
    pills: { name: 'Painkillers', w: 1, h: 1, kg: 0.1, v: 35, tier: 0, color: '#e0e0e0', heal: 25 },
    cloth: { name: 'Clean Cloth', w: 1, h: 1, kg: 0.3, v: 18, tier: 0, color: '#c8c0b0' },
    medkit: { name: 'Medkit', w: 2, h: 1, kg: 0.8, v: 60, tier: 1, color: '#d04040', heal: 75, bandage: 1 },
    board: { name: 'Circuit Board', w: 2, h: 1, kg: 0.4, v: 70, tier: 1, color: '#40a050' },
    parts: { name: 'Gun Parts', w: 2, h: 1, kg: 1.5, v: 90, tier: 1, color: '#606870' },
    radio: { name: 'Field Radio', w: 1, h: 2, kg: 1.2, v: 120, tier: 1, color: '#506040' },
    antib: { name: 'Antibiotics', w: 1, h: 1, kg: 0.1, v: 90, tier: 1, color: '#80c0ff', heal: 40 },
    tools: { name: 'Tool Kit', w: 2, h: 2, kg: 3.0, v: 110, tier: 1, color: '#c03030' },
    fuel: { name: 'Fuel Can', w: 2, h: 3, kg: 6.0, v: 140, tier: 1, color: '#a02018' },
    watch: { name: 'Gold Watch', w: 1, h: 1, kg: 0.1, v: 160, tier: 2, color: '#e0c050' },
    jewel: { name: 'Jewelry Pouch', w: 1, h: 1, kg: 0.2, v: 220, tier: 2, color: '#d070d0' },
    optic: { name: 'Military Optic', w: 2, h: 1, kg: 0.7, v: 260, tier: 2, color: '#304050' },
    silver: { name: 'Silver Bars', w: 2, h: 1, kg: 4.0, v: 300, tier: 2, color: '#c0c8d0' },
    drive: { name: 'Encrypted Drive', w: 1, h: 1, kg: 0.05, v: 350, tier: 3, color: '#40e0ff' },
    reel: { name: 'Archive Reel', w: 2, h: 2, kg: 1.5, v: 500, tier: 3, color: '#ffb040' },
    serum: { name: 'Unmarked Serum', w: 1, h: 2, kg: 0.3, v: 420, tier: 3, color: '#80ff80', heal: 100 },
    rawmeat: { name: 'Raw Meat', w: 1, h: 1, kg: 0.5, v: 24, tier: 0, color: '#b43c3c', food: 12 },
    cookedmeat: { name: 'Campfire Stew', w: 1, h: 1, kg: 0.45, v: 65, tier: 1, color: '#d87832', food: 65, drink: 20, heal: 22 },
    dirtywater: { name: 'Murky River Water', w: 1, h: 2, kg: 0.6, v: 5, tier: 0, color: '#5a7866', drink: 18 },
    keycard: { name: 'HELIOS Keycard', w: 1, h: 1, kg: 0.05, v: 280, tier: 2, color: '#ff5242' },
    forgediron: { name: 'Forged Iron Ingot', w: 1, h: 1, kg: 1.5, v: 75, tier: 1, color: '#9ca8b8', mat: 1 },
    gunpowder: { name: 'Smokeless Powder', w: 1, h: 1, kg: 0.4, v: 55, tier: 1, color: '#645c52', mat: 1 },
    biosample: { name: 'HELIOS Bio-Sample', w: 1, h: 2, kg: 0.35, v: 650, tier: 3, color: '#42d8ff' },
    counteragent: { name: 'HELIOS Counter-Agent', w: 1, h: 2, kg: 0.4, v: 1200, tier: 3, color: '#3aff9c' },
  };
  PR.rollItem = (tier, luck = 0) => {
    const ids = Object.keys(PR.ITEMS);
    const w = ids.map(id => {
      const it = PR.ITEMS[id], t = it.tier;
      let wt = t > tier + 1 ? 0 : t === tier + 1 ? 0.15 + luck * 0.2 : t === tier ? 1 : 0.6;
      if (it.surv && !(Z.Game && Z.Game.isSurvival && Z.Game.isSurvival())) wt = 0; if (it.surv && it.cat === 'raw') wt = 0;
      if (it.gun) wt *= 0.16; // keep loot balanced with 156 weapon variants registered
      return wt;
    });
    let s = w.reduce((a, b) => a + b, 0), x = Math.random() * s;
    for (let i = 0; i < ids.length; i++) { x -= w[i]; if (x <= 0) return ids[i]; }
    return 'scrap';
  };

  // ---------------------------------------------------------------- grid inventory helpers
  // Two kinds. In the hideout and in Arcade things take up squares by their size. In Survival (`slots`) every thing takes one
  // square and the same things lie on one pile: `n` says how many there are.
  PR.Grid = class {
    constructor(w, h, items = [], slots = false) { this.w = w; this.h = h; this.items = items; this.slots = slots; }
    size(it) { if (this.slots) return [1, 1]; const d = PR.ITEMS[it.id]; return it.rot ? [d.h, d.w] : [d.w, d.h]; }
    occupied(x, y, w, h, skip) { if (x < 0 || y < 0 || x + w > this.w || y + h > this.h) return true; for (const it of this.items) { if (it === skip) continue; const [iw, ih] = this.size(it); if (x < it.x + iw && x + w > it.x && y < it.y + ih && y + h > it.y) return true; } return false; }
    pile(id) { const m = Z.Items.stack(id); return m > 1 ? this.items.find(it => it.id === id && (it.n || 1) < m && !it.broken && !it.att) : null; }
    place(id) {
      if (this.slots) { const p = this.pile(id); if (p) { p.n = (p.n || 1) + 1; return p; } }
      const d = PR.ITEMS[id]; for (const rot of this.slots ? [0] : [0, 1]) { const w = this.slots ? 1 : rot ? d.h : d.w, h = this.slots ? 1 : rot ? d.w : d.h; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.occupied(x, y, w, h)) { const it = { id, x, y, rot, uid: Math.random().toString(36).slice(2) }; this.items.push(it); return it; } } return null;
    }
    remove(it) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); }
    take(it, n = 1) { if ((it.n || 1) > n) it.n -= n; else this.remove(it); } // so many of a pile
    count(id) { let n = 0; for (const it of this.items) if (it.id === id) n += it.n || 1; return n; }
    // (Survival) room for so many more of one kind
    room(id) { const m = Z.Items.stack(id); let r = (this.w * this.h - this.items.length) * m; if (m > 1) for (const it of this.items) if (it.id === id) r += m - (it.n || 1); return r; }
    // (Survival) put a pile in: onto the same things first, then into a free square. Returns how many did not fit.
    put(src, n = src.n || 1, at = null) {
      const m = Z.Items.stack(src.id), plain = m > 1; let left = n;
      if (at) { const o = this.items.find(q => q.x === at[0] && q.y === at[1]); if (o ? plain && o.id === src.id : true) { if (o) { const k = Math.min(left, m - (o.n || 1)); o.n = (o.n || 1) + k; left -= k; } else { const k = Math.min(left, m); this.items.push(Object.assign({}, src, { x: at[0], y: at[1], rot: 0, n: k, uid: Math.random().toString(36).slice(2) })); left -= k; } } }
      if (plain) for (const o of this.items) { if (!left) break; if (o.id === src.id && (o.n || 1) < m) { const k = Math.min(left, m - (o.n || 1)); o.n = (o.n || 1) + k; left -= k; } }
      for (let y = 0; y < this.h && left; y++) for (let x = 0; x < this.w && left; x++) if (!this.items.some(q => q.x === x && q.y === y)) { const k = Math.min(left, m); this.items.push(Object.assign({}, src, { x, y, rot: 0, n: k, uid: Math.random().toString(36).slice(2) })); left -= k; }
      return left;
    }
    // a grid from an older save: one square for each thing, then like onto like
    toSlots(w = this.w, h = this.h) { const L = this.items; this.w = Math.max(this.w, w); this.h = Math.max(this.h, h); this.slots = true; this.items = []; for (const it of L) if (this.put(it)) { this.h++; this.put(it); } return this; }
    sort() { const L = this.items, O = Z.Items.CATS.map(c => c[0]); this.items = []; L.sort((a, b) => O.indexOf(Z.Items.cat(a.id)) - O.indexOf(Z.Items.cat(b.id)) || PR.ITEMS[a.id].name.localeCompare(PR.ITEMS[b.id].name) || (b.n || 1) - (a.n || 1)); for (const it of L) this.put(it); }
    kg() { return this.items.reduce((a, it) => a + (this.slots ? Z.Items.kg(it.id) : PR.ITEMS[it.id].kg) * (it.n || 1), 0); }
    value() { return this.items.reduce((a, it) => a + PR.ITEMS[it.id].v * (it.n || 1), 0); }
  };

  // ---------------------------------------------------------------- hideout upgrades bought with scrap
  PR.UPGRADES = [
    { id: 'pack', name: 'Bigger Backpack', levels: [400, 900, 1800, 3200], desc: l => `Backpack ${[6, 7, 8, 9, 10][l]}x${[4, 5, 5, 6, 6][l]}` },
    { id: 'stash', name: 'Stash Shelves', levels: [300, 800, 1600], desc: l => `Stash ${[8, 10, 12, 14][l]}x${[6, 8, 9, 10][l]}` },
    { id: 'kit', name: 'Starter Kit', levels: [500, 1200], desc: l => ['Start with a pistol', 'Start with a pistol and painkillers', 'Start with a pistol, painkillers and a medkit'][l] },
    { id: 'points', name: 'Points Stash', levels: [600, 1500, 3000], desc: l => `Start with ${500 + l * 500} points` },
    { id: 'armory', name: 'Armory Locker', levels: [1000, 2500], desc: l => ['Pick a starting pistol', 'Pick a starting SMG or pistol', 'Pick any rarity-1 gun to start with'][l] },
  ];
  PR.packSize = (l) => [[6, 4], [7, 5], [8, 5], [9, 6], [10, 6]][l];
  PR.stashSize = (l) => [[8, 6], [10, 8], [12, 9], [14, 10]][l];

  // ---------------------------------------------------------------- the save
  const fresh = () => ({ v: 1, scrap: 0, stash: [], up: {}, start: 'tallow-9', loadout: { primary: null, side: null, pack: [], box: [] }, look: { name: 'Survivor', skin: 1, top: 'jacket', topColor: 0x29331f, bottom: 'denim', bottomColor: 0x2b2a26, cap: null, build: 1 }, raids: [], stats: { runs: 0, extracts: 0, deaths: 0, kills: 0, best: 0, bestValue: 0 }, settings: { sens: 1, fov: 80, vol: 0.8, music: 0.45, quality: 'auto', invert: false } });
  // guns as stash items: 'g:<id>' with a size by class
  PR.registerGuns = () => {
    for (const d of Z.Guns.DEFS) {
      const side = d.slot === 'side', big = ['sniper', 'lmg', 'launcher', 'dmr', 'battle'].includes(d.cls);
      PR.ITEMS['g:' + d.id] = { name: d.name, w: side ? 2 : big ? 5 : d.cls === 'smg' ? 3 : 4, h: side ? 1 : 2, kg: d.kg || 3, v: Math.round(d.cost * 0.6), tier: d.rarity, color: '#c9a25a', gun: d.id };
    }
  };
  PR.load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); PR.save_ = s && s.v === 1 ? Object.assign(fresh(), s) : fresh(); } catch (e) { PR.save_ = fresh(); } return PR.save_; };
  PR.save = () => { try { localStorage.setItem(KEY, JSON.stringify(PR.save_)); } catch (e) {} };
  PR.reset = () => { PR.save_ = fresh(); PR.save(); };

  // ---------------------------------------------------------------- Survival World Save Slots (3 slots in localStorage)
  const SURV_KEY = 'hty_surv_saves_v1';
  PR.SURV_SLOTS = 3;
  PR.listSurvivalSaves = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(SURV_KEY));
      if (Array.isArray(raw)) {
        const out = [null, null, null];
        for (let i = 0; i < PR.SURV_SLOTS; i++) if (raw[i] && raw[i].v === 1) out[i] = raw[i];
        return out;
      }
    } catch (e) {}
    return [null, null, null];
  };
  PR.saveSurvivalSlot = (slotIdx, snap) => {
    const idx = Math.max(0, Math.min(PR.SURV_SLOTS - 1, slotIdx | 0));
    const slots = PR.listSurvivalSaves();
    let maxTs = 0;
    for (const s of slots) if (s && s.savedAt > maxTs) maxTs = s.savedAt;
    if (snap) snap.savedAt = Math.max(snap.savedAt || Date.now(), maxTs + 1);
    slots[idx] = snap;
    try {
      localStorage.setItem(SURV_KEY, JSON.stringify(slots));
      return { ok: true, slot: idx };
    } catch (e) {
      return { ok: false, slot: idx, err: String(e) };
    }
  };
  PR.deleteSurvivalSlot = (slotIdx) => {
    const idx = Math.max(0, Math.min(PR.SURV_SLOTS - 1, slotIdx | 0));
    const slots = PR.listSurvivalSaves();
    slots[idx] = null;
    try { localStorage.setItem(SURV_KEY, JSON.stringify(slots)); return true; } catch (e) { return false; }
  };
  PR.latestSurvivalSlot = () => {
    const slots = PR.listSurvivalSaves();
    let best = null;
    for (let i = 0; i < slots.length; i++) {
      if (slots[i] && (!best || (slots[i].savedAt || 0) > (best.data.savedAt || 0))) {
        best = { slot: i, data: slots[i] };
      }
    }
    return best;
  };
  // The level and the skill tree belong to one run (the user's call: they reset every run).
  // A run state R = {level, xp, points, skills}; each level gives 1 skill point and a pick of 1 of 3 boons.
  PR.newRunTree = () => ({ level: 1, xp: 0, points: 1, skills: {} });
  PR.levelXP = (lv) => Math.round(130 * Math.pow(lv, 1.3));
  PR.addRunXP = (R, xp) => { R.xp += Math.round(xp); let ups = 0; while (R.xp >= PR.levelXP(R.level)) { R.xp -= PR.levelXP(R.level); R.level++; R.points += 1 + (R.level % 5 === 0 ? 1 : 0); ups++; } return ups; };
  PR.branchSpent = (R, br) => N.filter(x => x.br === br).reduce((a, x) => a + (R.skills[x.id] || 0), 0);
  PR.canBuy = (R, n) => {
    const r = R.skills[n.id] || 0;
    if (r >= n.ranks || R.points < PR.nodeCost(n, r)) return false;
    // a node opens when any one of its prerequisites has a rank; tier 5 also needs 8 points spent in its branch
    if (n.req.length && !n.req.some(q => (R.skills[q] || 0) > 0)) return false;
    if (n.tier === 5 && PR.branchSpent(R, n.br) < 8) return false;
    return true;
  };
  PR.buy = (R, n) => { if (!PR.canBuy(R, n)) return false; R.points -= PR.nodeCost(n, R.skills[n.id] || 0); R.skills[n.id] = (R.skills[n.id] || 0) + 1; return true; };
  // modifiers from the tree (the game adds boons on top)
  PR.baseMods = () => ({ dmgMul: 1, headMul: 1, reloadMul: 1, recoilMul: 1, ammoMul: 1, adsMul: 1, penBonus: 0, magMul: 1, critChance: 0, rpmMul: 1, spreadMul: 1, hpBonus: 0, regenDelay: 1, armor: 0, regenMul: 1, medMul: 1, blastResist: 0, lifesteal: 0, lastStand: 0, thorns: 0, pointsMul: 1, startPoints: 0, lootMul: 1, dropMul: 1, carryKg: 0, crateLuck: 0, priceMul: 1, sellMul: 1, xpMul: 1, crateForged: 0, keepOnDeath: 0, kingpin: 0, moveMul: 1, staminaMul: 1, sprintMul: 1, jumpMul: 1, crouchMul: 1, swapMul: 1, sprintOut: 1, extractMul: 1, noFall: 0, dodge: 0, gunSlots: 2, startFleet: 0, stealth: 0, perkSlots: 4, grenadeMax: 2, perkDiscount: 1, blastMul: 1, meleeMul: 1, forgeDiscount: 1, blastRadius: 1, powerTime: 1, grenadeRegen: 0, boonLuck: 0, startPerk: 0, startForged: 0, startLazarus: 0, igniteChance: 0, chain: 0, corpseBoom: 0, headHeal: 0, rush: 0, freeShot: 0, tithe: 0 });
  PR.treeMods = (R) => { const m = PR.baseMods(); for (const id in R.skills) { const n = PR.byId[id]; if (n && R.skills[id] > 0) n.fx(m, R.skills[id]); } return m; };
})();
