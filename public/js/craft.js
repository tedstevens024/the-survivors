// Making things in Survival: what can be made, out of what, where and how long it takes. Some things you make with your
// hands, the rest at a station that stands near you. Several can be lined up; they are made one after the other while you go
// on playing, as long as you stay near the station. What lies in chests close by counts as yours.
// Arcade keeps its own short list (base.js).
(() => {
  const Z = window.Z, C = (Z.Craft = {}), PR = Z.Prog;
  C.CATS = [['all', 'All'], ['basic', 'Basics'], ['tool', 'Tools & weapons'], ['ammo', 'Ammunition'], ['med', 'Medicine'], ['food', 'Food & drink'], ['part', 'Materials'], ['apart', 'Take apart']];
  C.STATIONS = {
    fire: { name: 'Campfire', verb: 'Cook', what: 'Cooks meat, fish, soup and tea, and boils river water.' },
    work: { name: 'Workbench', verb: 'Work', what: 'Tools, weapons, ammunition and most parts.' },
    forge: { name: 'Furnace', verb: 'Smelt', what: 'Smelts ore and scrap, bakes brick and glass.' },
    anvil: { name: 'Anvil', verb: 'Forge', what: 'Beats hot iron and steel into pipes, springs and nails.' },
    chem: { name: 'Chemistry Table', verb: 'Mix', what: 'Powder, medicine, fuel, oil, plastic and rubber.' },
    sew: { name: 'Sewing Table', verb: 'Sew', what: 'Cloth, rope and leather work.' },
  };
  // [id, what comes out, how many, what goes in, station, seconds, group, extra]
  const L = [
    // with your hands
    ['planks', 'planks', 3, 'log:1', '', 2, 'basic'], ['sticks', 'stick', 5, 'log:1', '', 2, 'basic'], ['rope', 'rope', 1, 'fiber:6', '', 3, 'basic'], ['cloth', 'cloth', 1, 'fiber:8', '', 3, 'basic'],
    ['bandage', 'bandage', 1, 'cloth:2', '', 2, 'med'], ['splint', 'splint', 1, 'stick:2 cloth:1', '', 2, 'med'], ['poultice', 'poultice', 1, 'herbs:3 cloth:1', '', 3, 'med'],
    ['arrows', '', 0, 'stick:4 feather:4 scrap:1', '', 5, 'ammo', { name: 'Arrows', arrows: 12, desc: 'Twelve arrows for the bow in your hand.' }],
    ['molotov', '', 0, 'fuel:1 cloth:1', '', 2, 'ammo', { name: 'Fire Bottles', grenade: 2, fire: 1, desc: 'Two bottles that burst into flame. Throw them with G.' }],
    ['stonesplit', 'stone', 2, 'brick:3', '', 2, 'basic', { name: 'Broken Brick' }], ['seedp', 'seedpotato', 3, 'potato:1', '', 1, 'basic'], ['seedc', 'seedcorn', 4, 'corn:1', '', 1, 'basic'],
    // campfire
    ['boil', 'water', 1, 'dirtywater:1', 'fire', 6, 'food'], ['roast', 'roast', 1, 'rawmeat:1', 'fire', 10, 'food'], ['stew', 'cookedmeat', 1, 'rawmeat:1 water:1', 'fire', 14, 'food'], ['grillfish', 'grillfish', 1, 'rawfish:1', 'fire', 8, 'food'],
    ['soup', 'soup', 1, 'potato:1 corn:1 mushroom:2 water:1', 'fire', 14, 'food'], ['mushsoup', 'soup', 1, 'mushroom:5 fat:1 water:1', 'fire', 14, 'food', { name: 'Mushroom Soup' }], ['cornbread', 'cornbread', 1, 'corn:3 fat:1', 'fire', 12, 'food'], ['tea', 'tea', 1, 'herbs:2 water:1', 'fire', 6, 'food'],
    ['charcoal', 'coal', 2, 'log:1', 'fire', 12, 'part', { name: 'Charcoal' }],
    // workbench
    ['nails', 'nails', 3, 'scrap:1', 'work', 4, 'part'], ['repairkit', 'repairkit', 1, 'scrap:2 rubber:1 tape:1', 'work', 6, 'tool'], ['tools', 'tools', 1, 'forgediron:2 leather:1 pipe:1', 'work', 10, 'tool'],
    ['bow', '', 0, 'planks:2 rope:1 wire:1', 'work', 10, 'tool', { gun: 'thornback' }], ['pipeshot', '', 0, 'pipe:2 parts:1 planks:1 nails:1', 'work', 14, 'tool', { gun: 'sawback' }], ['nailgun', '', 0, 'scrap:3 spring:2 parts:1 wire:1', 'work', 14, 'tool', { gun: 'rivet-driver' }],
    ['pipebomb', '', 0, 'pipe:1 gunpowder:1 wire:1', 'work', 6, 'ammo', { name: 'Pipe Bomb', grenade: 1, desc: 'One more bomb that opens walls. Throw it with G.' }], ['scrapbomb', '', 0, 'scrap:3 wire:1', 'work', 6, 'ammo', { name: 'Scrap Bomb', grenade: 1, desc: 'A crude bomb made of what you have. Throw it with G.' }],
    ['ammo', '', 0, 'scrap:2 parts:1', 'work', 8, 'ammo', { name: 'Hand-loaded Rounds', ammo: 0.6, desc: 'Fills the spare rounds of the gun in your hand by a bit more than half.' }], ['turretammo', '', 0, 'scrap:2 nails:1', 'work', 6, 'ammo', { name: 'Turret Belt', turretAmmo: 250, desc: '250 rounds for the nearest turret that needs them.' }],
    ['parts', 'parts', 1, 'forgediron:1 spring:1 oil:1', 'work', 8, 'part'], ['tape', 'tape', 2, 'cloth:1 resin:2', 'work', 4, 'part'], ['bulb', 'bulb', 2, 'glass:1 wire:1', 'work', 5, 'part'], ['motor', 'motor', 1, 'wire:3 forgediron:1 contacts:1', 'work', 10, 'part'],
    ['board', 'board', 1, 'plastic:1 wire:1 contacts:1', 'work', 8, 'part'], ['batt', 'batt', 1, 'scrap:1 plastic:1 contacts:1', 'work', 6, 'part'], ['mortar', 'mortar', 2, 'stone:2 sand:1 clay:1', 'work', 4, 'part'], ['compost', 'compost', 2, 'fiber:6 bone:1', 'work', 6, 'part'],
    // furnace
    ['iron', 'forgediron', 1, 'ironore:2 coal:1', 'forge', 8, 'part'], ['ironscrap', 'forgediron', 1, 'scrap:3 coal:1', 'forge', 10, 'part', { name: 'Forged Iron from Scrap' }], ['steel', 'steel', 1, 'forgediron:2 coal:2', 'forge', 16, 'part'], ['glass', 'glass', 1, 'sand:3 coal:1', 'forge', 8, 'part'], ['brick', 'brick', 4, 'clay:3 coal:1', 'forge', 10, 'part'],
    ['contacts', 'contacts', 6, 'silver:1', 'forge', 8, 'part'], ['contactsj', 'contacts', 3, 'jewel:1', 'forge', 6, 'part', { name: 'Silver Contacts from Jewelry' }],
    // anvil
    ['nailsbulk', 'nails', 12, 'forgediron:1', 'anvil', 6, 'part', { name: 'Forged Nails' }], ['pipe', 'pipe', 2, 'forgediron:1', 'anvil', 6, 'part'], ['spring', 'spring', 4, 'steel:1', 'anvil', 6, 'part'], ['springi', 'spring', 2, 'forgediron:1', 'anvil', 6, 'part', { name: 'Iron Springs' }], ['wire', 'wire', 4, 'forgediron:1', 'anvil', 6, 'part'],
    // chemistry
    ['powder', 'gunpowder', 2, 'coal:2 stone:1 fuel:1', 'chem', 10, 'ammo'], ['chemammo', '', 0, 'gunpowder:1 forgediron:1', 'chem', 12, 'ammo', { name: 'Pressed Rounds', ammo: 1.5, desc: 'Fills the spare rounds of the gun in your hand well past full.' }],
    ['antib', 'antib', 1, 'pills:1 water:1 herbs:2', 'chem', 12, 'med'], ['medkit', 'medkit', 1, 'bandage:2 poultice:1 pills:1', 'chem', 10, 'med'], ['serum', 'serum', 1, 'antib:1 pills:1 water:1', 'chem', 20, 'med'], ['counteragent', 'counteragent', 1, 'biosample:1 water:1', 'chem', 25, 'med'],
    ['fuel', 'fuel', 1, 'corn:4 water:1', 'chem', 12, 'part'], ['fuelw', 'fuel', 1, 'log:3 resin:2', 'chem', 14, 'part', { name: 'Wood Spirit Fuel' }], ['oil', 'oil', 1, 'fat:3', 'chem', 8, 'part'], ['plastic', 'plastic', 3, 'oil:1 resin:1', 'chem', 8, 'part'], ['rubber', 'rubber', 2, 'resin:3', 'chem', 8, 'part'],
    // sewing
    ['clothbulk', 'cloth', 3, 'fiber:16', 'sew', 6, 'part', { name: 'Woven Cloth' }], ['ropebulk', 'rope', 3, 'fiber:12', 'sew', 6, 'part', { name: 'Twisted Rope' }], ['bandbulk', 'bandage', 4, 'cloth:4 herbs:1', 'sew', 6, 'med', { name: 'Clean Bandages' }],
    ['studydrive', '', 0, 'drive:1', 'work', 20, 'apart', { name: 'Study a Data Drive', sp: 1, desc: 'What the files hold teaches you something: 1 skill point.' }], ['studyreel', '', 0, 'reel:1', 'work', 30, 'apart', { name: 'Study a Film Reel', sp: 2, desc: 'What the lab footage shows teaches you a lot: 2 skill points.' }],
    // what you find is made of something
    ['xwatch', 'spring', 2, 'watch:1', 'work', 4, 'apart', { name: 'Take Apart a Gold Watch', also: { contacts: 2 } }], ['xoptic', 'glass', 1, 'optic:1', 'work', 5, 'apart', { name: 'Take Apart an Optic', also: { contacts: 1, parts: 1 } }],
    ['xradio', 'board', 1, 'radio:1', 'work', 6, 'apart', { name: 'Take Apart a Field Radio', also: { batt: 1, wire: 2, plastic: 1 } }], ['xtools', 'forgediron', 1, 'tools:1', 'work', 5, 'apart', { name: 'Take Apart a Toolkit', also: { parts: 1, leather: 1 } }], ['xkit', 'scrap', 2, 'repairkit:1', 'work', 3, 'apart', { name: 'Take Apart a Repair Kit', also: { tape: 1 } }],
  ];
  const parse = (s) => { const o = {}; for (const q of s.split(' ')) { const [k, n] = q.split(':'); o[k] = +n; } return o; };
  C.LIST = L.map(([id, item, n, need, st, t, cat, x]) => Object.assign({ id, item, n, need: parse(need), st, t, cat }, x || {}));
  for (const r of C.LIST) { if (r.gun) { const g = Z.Guns && Z.Guns.byId && Z.Guns.byId[r.gun]; r.name = r.name || (g ? g.name : r.gun); } r.name = r.name || (PR.ITEMS[r.item] ? PR.ITEMS[r.item].name : r.id); }
  C.byId = {}; for (const r of C.LIST) C.byId[r.id] = r;
  C.pic = (r) => r.item || (r.gun ? 'g:' + r.gun : r.arrows ? 'x_arrows' : r.fire ? 'x_firebottle' : r.id === 'scrapbomb' ? 'x_scrapbomb' : r.grenade ? 'x_pipebomb' : r.turretAmmo ? 'x_belt' : r.ammo ? (r.ammo > 1 ? 'x_pressed' : 'x_rounds') : r.id === 'studydrive' ? 'drive' : r.id === 'studyreel' ? 'reel' : 'gunpowder');
  C.on = () => !!(Z.Game && Z.Game.isSurvival && Z.Game.isSurvival());

  // ---- where things are kept: your pack, then the chests close by
  const NEAR = 9;
  C.stores = () => { const G = Z.Game, P = G.P.pos, o = [G.pack]; if (C.on()) for (const s of Z.Base.list) if (s.grid && s.grid.slots && Math.hypot(s.x - P.x, s.z - P.z) < NEAR && Math.abs((s.y || 0) - P.y) < 5) o.push(s.grid); return o; };
  C.count = (id, S = C.stores()) => { let n = 0; for (const g of S) n += g.count(id); return n; };
  C.spend = (need, S = C.stores()) => { for (const k in need) { let left = need[k]; for (const g of S) for (const it of g.items.filter(q => q.id === k)) { if (!left) break; const m = Math.min(left, it.n || 1); g.take(it, m); left -= m; } } };
  // the nearest station of a kind that you can reach
  C.near = (st) => { if (!st) return true; const P = Z.Game.P.pos; let b = null, bd = 5.5; for (const s of Z.Base.list) if (s.def.craft === st || s.def.id === st) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; b = s; } } return b; };
  C.most = (r, S = C.stores()) => { let m = 99; for (const k in r.need) m = Math.min(m, Math.floor(C.count(k, S) / r.need[k])); return m; };
  // can it be made now? { ok, why }
  C.can = (r, n = 1) => {
    const S = C.stores(); if (C.most(r, S) < n) return { ok: false, why: 'Something is missing', miss: true }; if (r.st && !C.near(r.st)) return { ok: false, why: `Stand at a ${C.STATIONS[r.st].name}`, st: true };
    const G = Z.Game; if (r.ammo) { const w = G.weapon(); if (!w) return { ok: false, why: 'Hold the gun you want rounds for' }; if (w.broken) return { ok: false, why: `Repair ${w.name} first` }; }
    if (r.arrows) { const w = G.weapon(); if (!w || w.def.id !== 'thornback') return { ok: false, why: 'Hold the bow you want arrows for' }; }
    if (r.turretAmmo && !turret()) return { ok: false, why: 'No turret near you needs rounds' }; if (r.item && G.pack.room(r.item) < r.n * n) return { ok: false, why: 'No room in your backpack' }; return { ok: true };
  };
  const turret = () => { const P = Z.Game.P.pos; return Z.Base.list.find(s => s.def.id === 'turret' && Math.hypot(s.x - P.x, s.z - P.z) < 28 && (s.ammo || 0) < 600); };

  // ---- the line of work. What goes in is taken when it is put in the line, and given back if you take it out again
  C.queue = [];
  C.add = (r, n = 1) => {
    const G = Z.Game, q = C.can(r, n); if (!q.ok) { Z.Audio && Z.Audio.deny && Z.Audio.deny(); G.msg(q.why); return false; } if (C.queue.length >= 8) { G.msg('Finish some of what you started first'); return false; }
    const need = {}; for (const k in r.need) need[k] = r.need[k] * n; C.spend(need); const last = C.queue[C.queue.length - 1]; if (last && last.r === r) last.n += n; else C.queue.push({ r, n, t: 0 }); return true;
  };
  C.cancel = (i) => { const q = C.queue[i]; if (!q) return; C.queue.splice(i, 1); for (const k in q.r.need) C.give(k, q.r.need[k] * q.n); };
  // into the pack, or onto the ground by your feet if it is full
  C.give = (id, n) => { const G = Z.Game, left = G.pack.slots ? G.pack.put({ id, fir: true }, n) : (() => { let l = n; while (l && G.pack.place(id)) l--; return l; })(); if (left && Z.Items.drop) Z.Items.drop(id, left, G.P.pos); return left; };
  const finish = (r) => {
    const G = Z.Game; if (r.item) { C.give(r.item, r.n); Z.Campaign && Z.Campaign.onCraftItem && Z.Campaign.onCraftItem(r.item, G); } if (r.also) for (const k in r.also) C.give(k, r.also[k]);
    if (r.gun) { const s = G.guns.findIndex((x, k) => !x && k < G.mods.gunSlots); if (s >= 0) G.giveGun(Z.Guns.make(r.gun)); else C.give('g:' + r.gun, 1); }
    if (r.grenade) { if (r.fire) G.fireGrens += r.grenade; else G.grenades += r.grenade; } if (r.ammo) { const w = G.weapon(); if (w && !w.broken) w.reserve += Math.round(w.magSize * w.def.mags * r.ammo); } if (r.arrows) { const w = G.guns.find(g => g && g.def.id === 'thornback'); if (w) w.reserve += r.arrows; } if (r.sp && G.run && G.run.tree) { G.run.tree.points += r.sp; G.msg(`${r.sp} skill point${r.sp > 1 ? 's' : ''} to spend`); } if (r.turretAmmo) { const t = turret(); if (t) t.ammo = Math.min(900, (t.ammo || 0) + r.turretAmmo); }
    G.addXP && G.addXP(3 + Math.round(r.t * 0.6)); G.questProgress && G.questProgress('craft', 1); Z.Audio && Z.Audio.pickup && Z.Audio.pickup(); C.onDone && C.onDone(r);
  };
  C.speed = (r) => 1;
  C.tick = (dt) => { const q = C.queue[0]; if (!q) return; q.wait = q.r.st && !C.near(q.r.st); if (q.wait) return; q.t += dt * C.speed(q.r); while (C.queue[0] === q && q.t >= q.r.t) { q.t -= q.r.t; q.n--; finish(q.r); if (q.n <= 0) C.queue.shift(); } };
  C.clear = () => { C.queue.length = 0; };
  C.save = () => C.queue.map(q => [q.r.id, q.n, +q.t.toFixed(1)]); C.load = (L) => { C.queue = (L || []).filter(q => C.byId[q[0]]).map(q => ({ r: C.byId[q[0]], n: q[1], t: q[2] || 0 })); };

  // ---- what each thing goes into, for its description
  const WORLD = { keycard: 'A sealed HELIOS vault', counteragent: 'The last mission', hide: 'Leather, on a drying rack', seedpotato: 'Potatoes, in a garden bed', seedcorn: 'Corn, in a garden bed', compost: 'Garden beds, for faster growth', fuel: 'Vehicles and generators', repairkit: 'Broken-down cars and guns' };
  let uses = null; C.usesOf = (id) => { if (!uses) { uses = {}; const add = (k, x) => { (uses[k] = uses[k] || []).push(x); }; for (const r of C.LIST) for (const k in r.need) add(k, { r, name: r.name, pic: C.pic(r) }); for (const d of Z.Base.DEFS) for (const N of [d.need, d.alt]) if (N) for (const k in N) if (!(uses[k] || []).some(u => u.d === d)) add(k, { d, name: d.name }); if (Z.Pieces) for (const d of Z.Pieces.LIST) for (let t = d.tierMin || 0; t < (d.need ? (d.tierMin || 0) + 1 : 4); t++) { const N = Z.Pieces.need(d, t); for (const k in N) if (!(uses[k] || []).some(u => u.p === d)) add(k, { p: d, name: d.name }); } for (const k in WORLD) add(k, { name: WORLD[k], world: true }); } return uses[id] || []; };
  C.forget = () => { uses = null; };
  C.makes = (id) => C.LIST.filter(r => r.item === id || (r.also && r.also[id]));
})();
