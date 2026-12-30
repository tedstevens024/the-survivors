// The hideout between raids: traders with reputation, a swap board with moving prices, contracts,
// gun insurance, scavenger runs and the gear rules. All of it is saved in the same save file.
(() => {
  const Z = window.Z;
  const H = (Z.Hub = {});
  const PR = () => Z.Prog;
  const sv = () => Z.Prog.save_;

  // ---------------------------------------------------------------- traders
  H.TRADERS = [
    { id: 'tin', name: 'Tin Halloran', role: 'Armorer', color: '#d9a441', blurb: 'Guns, parts and the ammo to feed them.', sells: 'guns' },
    { id: 'odette', name: 'Odette Vance', role: 'Field Medic', color: '#d9534a', blurb: 'Bandages, food, water and medicine.', sells: 'med' },
    { id: 'gus', name: 'Gus Mabry', role: 'Salvager', color: '#4fb38a', blurb: 'Building materials, tools and odd electronics.', sells: 'mats' },
  ];
  H.REP_LEVELS = [0, 30, 90, 200];
  H.repLevel = (tid) => { const r = (sv().rep || {})[tid] || 0; let l = 1; for (let i = 1; i < H.REP_LEVELS.length; i++) if (r >= H.REP_LEVELS[i]) l = i + 1; return l; };
  H.addRep = (tid, n) => { const s = sv(); s.rep = s.rep || {}; s.rep[tid] = (s.rep[tid] || 0) + n; };
  // what each trader has on the shelf at their reputation level
  H.stock = (tid) => {
    const P = PR(), L = H.repLevel(tid), out = [];
    if (tid === 'tin') {
      for (const d of Z.Guns.DEFS) {
        const vReq = d.variant === 'Heavy' ? 3 : d.variant === 'Tactical' ? 2 : 1;
        if (d.rarity < L && L >= vReq) out.push({ id: 'g:' + d.id, price: Math.round(d.cost * 0.9 * (d.rarity + 1) * 0.55 + 120) });
      }
      for (const a of Z.Attach.LIST) if (a.rare < L) out.push({ id: a.id, price: [140, 260, 480, 800][a.rare] });
      out.push({ id: 'parts', price: 160 }, { id: 'optic', price: 260 });
    } else if (tid === 'odette') {
      const meds = [['bandage', 40], ['water', 30], ['cans', 35], ['jerky', 30], ['splint', 70], ['pills', 90], ['medkit', 220], ['antib', 260], ['serum', 600]];
      meds.forEach(([id, p], i) => { if (P.ITEMS[id] && i < 4 + L * 2) out.push({ id, price: p }); });
    } else {
      const mats = [['planks', 25], ['nails', 20], ['scrap', 25], ['cloth', 20], ['wire', 40], ['fuel', 60], ['batt', 70], ['board', 140], ['tools', 180], ['parts', 150]];
      mats.forEach(([id, p], i) => { if (P.ITEMS[id] && i < 5 + L * 2) out.push({ id, price: p }); });
    }
    return out;
  };
  // the swap board: a handful of offers that change after every raid, prices drift with "demand"
  H.priceK = (id) => { const s = sv(), seed = ((s.stats.runs || 0) * 7919 + [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) >>> 0; return 0.75 + ((seed % 1000) / 1000) * 0.6; };
  H.sellPrice = (it) => { const d = PR().ITEMS[it.id]; let v = d.v * H.priceK(it.id) * (it.fir ? 1 : 0.55) * (Z.Game.mods ? Z.Game.mods.sellMul : 1); if (it.att) v += Object.values(it.att).reduce((a, id) => a + PR().ITEMS[id].v * 0.5, 0); return Math.max(1, Math.round(v * 0.6)); };
  H.board = () => {
    const s = sv(), ids = Object.keys(PR().ITEMS).filter(id => !PR().ITEMS[id].surv).filter(id => !id.startsWith('g:') || PR().ITEMS[id].tier <= 2);
    let seed = (s.stats.runs || 0) * 104729 + 17; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const out = [];
    for (let i = 0; i < 10; i++) { const id = ids[(r() * ids.length) | 0]; out.push({ id, price: Math.round(PR().ITEMS[id].v * (0.9 + r() * 0.8)), key: 'b' + i }); }
    return out;
  };

  // ---------------------------------------------------------------- contracts
  // kinds: kill (zombies in one raid), head (headshot kills in one raid), extract (extract via a named exfil),
  // build (defences in one raid), deliver (hand over found-in-raid items), survive (minutes in one raid), boss
  const C = [
    { id: 'c1', by: 'tin', name: 'Thin the Herd', kind: 'kill', n: 40, reward: { scrap: 300, rep: 12 }, text: 'Kill 40 zombies in one raid' },
    { id: 'c2', by: 'tin', name: 'Clean Shots', kind: 'head', n: 15, reward: { scrap: 350, rep: 12, item: 'a_pin' }, text: 'Get 15 headshot kills in one raid' },
    { id: 'c3', by: 'gus', name: 'Hold the Line', kind: 'build', n: 4, reward: { scrap: 250, rep: 12, item: 'tools' }, text: 'Build 4 defences in one raid and extract' },
    { id: 'c4', by: 'odette', name: 'Supply Run', kind: 'deliver', item: 'cans', n: 3, reward: { scrap: 200, rep: 14, item: 'medkit' }, text: 'Hand over 3 found-in-raid canned food' },
    { id: 'c5', by: 'gus', name: 'Down the Drain', kind: 'extract', via: 'Storm Drain', reward: { scrap: 300, rep: 15 }, text: 'Extract through the Storm Drain' },
    { id: 'c6', by: 'odette', name: 'Long Night', kind: 'survive', n: 12, reward: { scrap: 400, rep: 15 }, text: 'Stay alive 12 minutes in one raid and extract' },
    { id: 'c7', by: 'tin', name: 'Big Game', kind: 'boss', n: 1, reward: { scrap: 900, rep: 30, item: 'a_long' }, text: 'Kill a Hulk' },
    { id: 'c8', by: 'gus', name: 'Wires and Boards', kind: 'deliver', item: 'board', n: 2, reward: { scrap: 350, rep: 18, item: 'a_hush' }, text: 'Hand over 2 found-in-raid circuit boards' },
    { id: 'c9', by: 'odette', name: 'Paying the Toll', kind: 'extract', via: 'Toll Gate', reward: { scrap: 250, rep: 10 }, text: 'Extract through the Toll Gate' },
    { id: 'c10', by: 'tin', name: 'Massacre', kind: 'kill', n: 120, reward: { scrap: 1200, rep: 40, item: 'a_drum' }, text: 'Kill 120 zombies in one raid' },
    { id: 'c11', by: 'gus', name: 'Fortress', kind: 'build', n: 10, reward: { scrap: 900, rep: 35 }, text: 'Build 10 defences in one raid and extract' },
    { id: 'c12', by: 'odette', name: 'Valuables', kind: 'deliver', item: 'jewel', n: 1, reward: { scrap: 600, rep: 25, item: 'serum' }, text: 'Hand over a found-in-raid jewellery box' },
  ];
  H.CONTRACTS = C;
  H.active = () => { const s = sv(); s.done = s.done || []; const out = []; for (const t of H.TRADERS) { const mine = C.filter(c => c.by === t.id && !s.done.includes(c.id)); out.push(...mine.slice(0, 2)); } return out; };
  const fits = (c, sum) => {
    if (c.kind === 'kill') return sum.kills >= c.n;
    if (c.kind === 'head') return sum.heads >= c.n;
    if (c.kind === 'build') return sum.extracted && sum.built >= c.n;
    if (c.kind === 'extract') return sum.extracted && sum.how === c.via;
    if (c.kind === 'survive') return sum.extracted && sum.time >= c.n * 60;
    if (c.kind === 'boss') return sum.bosses >= c.n;
    return false;
  };
  H.complete = (c) => {
    const s = sv(), P = PR();
    s.done = s.done || []; if (s.done.includes(c.id)) return;
    s.done.push(c.id); s.scrap += c.reward.scrap || 0; H.addRep(c.by, c.reward.rep || 0);
    if (c.reward.item) H.toStash({ id: c.reward.item, fir: true });
    H.news(`Contract done: ${c.name} (+${c.reward.scrap} scrap${c.reward.item ? ', ' + P.ITEMS[c.reward.item].name : ''})`);
  };
  H.canDeliver = (c) => c.kind === 'deliver' && (sv().stash || []).filter(it => it.id === c.item && it.fir).length >= c.n;
  H.deliver = (c) => { if (!H.canDeliver(c)) return false; let n = c.n; const st = sv().stash; for (let i = st.length - 1; i >= 0 && n > 0; i--) if (st[i].id === c.item && st[i].fir) { st.splice(i, 1); n--; } H.complete(c); PR().save(); return true; };
  H.onRunEnd = (sum) => { for (const c of H.active()) if (c.kind !== 'deliver' && fits(c, sum)) { H.complete(c); sum.contracts = (sum.contracts || []).concat([c.name]); } };

  // ---------------------------------------------------------------- stash helpers
  H.stashGrid = () => { const s = sv(), [w, h] = PR().stashSize((s.up || {}).stash || 0); return new (PR().Grid)(w, h, s.stash); };
  H.toStash = (it) => { const g = H.stashGrid(), n = g.place(it.id); if (!n) return null; const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); sv().stash = g.items; return n; };
  H.packGrid = () => { const s = sv(), [w, h] = PR().packSize((s.up || {}).pack || 0); return new (PR().Grid)(w, h, s.loadout.pack); };
  H.boxGrid = () => new (PR().Grid)(2, 2, sv().loadout.box);
  H.moveTo = (it, from, to) => { // from/to: 'stash' | 'pack' | 'box'
    const g = to === 'stash' ? H.stashGrid() : to === 'pack' ? H.packGrid() : H.boxGrid();
    const n = g.place(it.id); if (!n) return false;
    const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep);
    const src = from === 'stash' ? sv().stash : from === 'pack' ? sv().loadout.pack : sv().loadout.box;
    const i = src.indexOf(it); if (i >= 0) src.splice(i, 1);
    if (to === 'stash') sv().stash = g.items; else if (to === 'pack') sv().loadout.pack = g.items; else sv().loadout.box = g.items;
    return true;
  };
  H.equipGun = (it) => { // a gun item from the stash onto the rig
    const s = sv(), d = Z.Guns.byId[PR().ITEMS[it.id].gun], slot = d.slot === 'side' ? 'side' : 'primary';
    const old = s.loadout[slot];
    const i = s.stash.indexOf(it); if (i >= 0) s.stash.splice(i, 1);
    s.loadout[slot] = it;
    if (old && !H.toStash(old)) { s.scrap += H.sellPrice(old); H.news(`No room in the stash: sold ${PR().ITEMS[old.id].name}`); }
    return true;
  };
  H.unequip = (slot) => { const s = sv(), it = s.loadout[slot]; if (!it) return; if (H.toStash(it)) s.loadout[slot] = null; else H.news('Stash is full'); };
  H.insureCost = (it) => Math.round(PR().ITEMS[it.id].v * 0.18 + 30);
  H.insure = (it) => { const c = H.insureCost(it); if (sv().scrap < c || it.insured) return false; sv().scrap -= c; it.insured = true; return true; };
  // returned insurance arrives when you open the hideout
  H.claimInsurance = () => { const s = sv(), q = s.insuranceQueue || []; const got = []; s.insuranceQueue = []; for (const gi of q) { if (H.toStash(gi)) got.push(PR().ITEMS[gi.id].name); } if (got.length) H.news('Insurance returned: ' + got.join(', ') + ' (without parts)'); return got; };
  // scavenger runs: free random kit, every 6 minutes
  H.SCAV_WAIT = 6 * 60 * 1000;
  H.scavReady = () => Date.now() >= (sv().scavAt || 0);
  H.useScav = () => { sv().scavAt = Date.now() + H.SCAV_WAIT; };
  // news lines for the hub's ticker
  H.newsList = [];
  H.news = (t) => { H.newsList.unshift({ t, at: Date.now() }); H.newsList.length = Math.min(H.newsList.length, 8); Z.UI && Z.UI.toast && Z.UI.toast(t); };
  // gun preset: fit an attachment from the stash onto a stashed or equipped gun item
  H.fitItem = (gunIt, attIt) => {
    const P = PR(), a = Z.Attach.byId[P.ITEMS[attIt.id].att], d = Z.Guns.byId[P.ITEMS[gunIt.id].gun];
    if (!a || !Z.Attach.fits(a, d)) return false;
    gunIt.att = gunIt.att || {};
    const old = gunIt.att[a.slot];
    const s = sv(), i = s.stash.indexOf(attIt); if (i >= 0) s.stash.splice(i, 1);
    gunIt.att[a.slot] = a.id;
    if (old && !H.toStash({ id: old, fir: true })) { s.scrap += Math.round(P.ITEMS[old].v * 0.3); H.news('No room for the old part: sold it'); }
    return true;
  };
  H.stripItem = (gunIt, slot) => { const id = gunIt.att && gunIt.att[slot]; if (!id) return false; if (!H.toStash({ id, fir: true })) { H.news('Stash is full'); return false; } delete gunIt.att[slot]; return true; };
  // the effective def of a gun item (for the gunsmith's stats and preview)
  H.defOf = (gunIt) => { const w = Z.Guns.make(PR().ITEMS[gunIt.id].gun, gunIt.tier || 0); w.att = Object.assign({}, gunIt.att || {}); Z.Attach.apply(w); return w; };
})();
