// Gun attachments: found as loot, carried in the backpack, kept in the stash when you extract,
// fitted at a gunsmith bench. Each attachment changes the gun's stats and its look.
// A fitted gun gets an effective def (w.def) derived from its base def (w.base), so every other system
// (shooting, the viewmodel, audio) uses the changed numbers without knowing about attachments.
(() => {
  const Z = window.Z;
  const AT = (Z.Attach = {});
  AT.SLOTS = [
    { id: 'optic', name: 'Optic' }, { id: 'muzzle', name: 'Muzzle' }, { id: 'barrel', name: 'Barrel' }, { id: 'under', name: 'Underbarrel' },
    { id: 'stock', name: 'Stock' }, { id: 'mag', name: 'Magazine' }, { id: 'laser', name: 'Laser' },
  ];
  const LONG = ['smg', 'ar', 'battle', 'carbine', 'dmr', 'sniper', 'lmg', 'pump', 'autoshot', 'lever'];
  const RIFLE = ['ar', 'battle', 'carbine', 'dmr', 'sniper', 'lmg'];
  const MAGGUN = ['pistol', 'mpistol', 'smg', 'ar', 'battle', 'carbine', 'dmr', 'sniper', 'lmg', 'autoshot'];
  const ANY = null;
  // m: stat changes. spread/recoil/ads/reload/range/vel/dmg/mag are multipliers; side = side-recoil multiplier.
  // l: look overrides passed to the gun builder. rare: 0..3
  AT.LIST = [
    // optics
    { id: 'a_pin', slot: 'optic', name: 'Pinprick Reflex', fit: ANY, rare: 0, m: { ads: 0.97, adsSpread: 0.85 }, l: { sight: 'dot' }, desc: 'Small red-dot sight' },
    { id: 'a_halo', slot: 'optic', name: 'Halo Window', fit: ANY, rare: 1, m: { ads: 0.98, adsSpread: 0.8 }, l: { sight: 'holo' }, desc: 'Wide holographic window' },
    { id: 'a_owl', slot: 'optic', name: 'Owl 2.5x', fit: LONG, rare: 1, m: { ads: 1.1, adsSpread: 0.7, zoom: 2.5 }, l: { sight: 'scopeShort' }, desc: 'Mid-range scope, 2.5x' },
    { id: 'a_long', slot: 'optic', name: 'Longsight 6x', fit: RIFLE, rare: 2, m: { ads: 1.25, adsSpread: 0.55, zoom: 6 }, l: { sight: 'scope' }, desc: 'Long scope, 6x' },
    // muzzles
    { id: 'a_hush', slot: 'muzzle', name: 'Hush Can', fit: MAGGUN, rare: 2, m: { range: 0.9, vel: 0.95, suppressed: 1, ads: 1.05 }, l: { muzzle: 'can' }, desc: 'Suppressor: far quieter, zombies hear less' },
    { id: 'a_claw', slot: 'muzzle', name: 'Clawbrake', fit: MAGGUN, rare: 1, m: { recoil: 0.85, loud: 1 }, l: { muzzle: 'brake' }, desc: '15% less kick, louder' },
    { id: 'a_flat', slot: 'muzzle', name: 'Flat Compensator', fit: MAGGUN, rare: 0, m: { side: 0.75 }, l: { muzzle: 'comp' }, desc: '25% less sideways drift' },
    { id: 'a_choke', slot: 'muzzle', name: 'Tight Choke', fit: ['pump', 'autoshot', 'breach'], rare: 0, m: { spread: 0.72, range: 1.2 }, l: { muzzle: 'comp' }, desc: 'Shotgun pellets spread 28% less' },
    // barrels
    { id: 'a_longb', slot: 'barrel', name: 'Long Barrel', fit: LONG, rare: 1, m: { range: 1.25, vel: 1.15, ads: 1.08, dmg: 1.05 }, l: { barrelMul: 1.3 }, desc: 'More range and velocity, slower to aim' },
    { id: 'a_stub', slot: 'barrel', name: 'Stub Barrel', fit: LONG, rare: 0, m: { range: 0.82, ads: 0.88, hipSpread: 0.88 }, l: { barrelMul: 0.7 }, desc: 'Quick handling, less range' },
    { id: 'a_heavy', slot: 'barrel', name: 'Heavy Fluted Barrel', fit: RIFLE, rare: 2, m: { dmg: 1.08, recoil: 0.92, ads: 1.06 }, l: { barrelMul: 1.1 }, desc: '+8% damage, steadier, heavier' },
    // underbarrel
    { id: 'a_vgrip', slot: 'under', name: 'Upright Grip', fit: LONG, rare: 0, m: { recoil: 0.88 }, l: { fgrip: 'vertical' }, desc: '12% less kick' },
    { id: 'a_agrip', slot: 'under', name: 'Slant Grip', fit: LONG, rare: 0, m: { ads: 0.9 }, l: { fgrip: 'angled' }, desc: 'Aim 10% faster' },
    { id: 'a_bipod', slot: 'under', name: 'Fold Bipod', fit: ['dmr', 'sniper', 'lmg', 'battle'], rare: 1, m: { crouchRecoil: 0.6 }, l: { bipod: true }, desc: '40% less kick while crouched' },
    // stocks
    { id: 'a_pad', slot: 'stock', name: 'Padded Stock', fit: LONG, rare: 0, m: { recoil: 0.88, ads: 1.03 }, l: { stock: 'fixed' }, desc: '12% less kick' },
    { id: 'a_skel', slot: 'stock', name: 'Skeleton Stock', fit: LONG, rare: 1, m: { ads: 0.9, move: 1.03 }, l: { stock: 'skeleton' }, desc: 'Lighter: aim faster, move faster' },
    { id: 'a_prec', slot: 'stock', name: 'Marksman Stock', fit: RIFLE, rare: 2, m: { recoil: 0.8, ads: 1.08, adsSpread: 0.85 }, l: { stock: 'precision' }, desc: '20% less kick, tighter aim' },
    { id: 'a_brace', slot: 'stock', name: 'Pistol Brace', fit: ['pistol', 'mpistol'], rare: 1, m: { recoil: 0.75, ads: 1.05 }, l: { stock: 'wire' }, desc: 'Steadies a handgun' },
    // magazines
    { id: 'a_ext', slot: 'mag', name: 'Extended Mag', fit: MAGGUN, rare: 0, m: { mag: 1.5, reload: 1.1 }, l: {}, desc: '+50% rounds, slower reload' },
    { id: 'a_drum', slot: 'mag', name: 'Drum Mag', fit: ['smg', 'ar', 'lmg', 'autoshot'], rare: 2, m: { mag: 2.2, reload: 1.3, ads: 1.12 }, l: { mag: 'drum' }, desc: 'Huge capacity, slow and heavy' },
    { id: 'a_quick', slot: 'mag', name: 'Quick-Pull Mag', fit: MAGGUN, rare: 1, m: { reload: 0.75 }, l: {}, desc: 'Reload 25% faster' },
    { id: 'a_loader', slot: 'mag', name: 'Speed Loader Strip', fit: ['revolver', 'pump', 'lever', 'breach'], rare: 0, m: { reload: 0.7 }, l: {}, desc: 'Load rounds 30% faster' },
    // lasers
    { id: 'a_redl', slot: 'laser', name: 'Red Line Laser', fit: ANY, rare: 0, m: { hipSpread: 0.75 }, l: { laser: 'red' }, desc: 'Hip-fire spread 25% tighter' },
    { id: 'a_ir', slot: 'laser', name: 'Steady Beam', fit: ANY, rare: 2, m: { hipSpread: 0.7, ads: 0.95 }, l: { laser: 'green' }, desc: 'Hip-fire 30% tighter, quicker aim' },
  ];
  AT.byId = Object.fromEntries(AT.LIST.map(a => [a.id, a]));
  AT.fits = (a, def) => !a.fit || a.fit.includes(def.cls);

  // register attachments as loot items so they live in the backpack and stash grids
  AT.register = () => {
    const PR = Z.Prog;
    for (const a of AT.LIST) PR.ITEMS[a.id] = { name: a.name, w: a.slot === 'optic' && a.l.sight === 'scope' ? 3 : a.slot === 'barrel' || a.slot === 'stock' ? 3 : a.slot === 'mag' && a.id === 'a_drum' ? 2 : 2, h: 1, kg: a.slot === 'barrel' ? 0.6 : a.slot === 'stock' ? 0.5 : 0.25, v: [90, 160, 280, 420][a.rare], tier: a.rare, color: '#7fb0d8', att: a.id };
  };
  AT.roll = (tier, luck = 0) => {
    const pool = AT.LIST.filter(a => a.rare <= tier + 1);
    const w = pool.map(a => [1, 0.6 + luck, 0.3 + luck, 0.12 + luck][a.rare]);
    let s = w.reduce((x, y) => x + y, 0), x = Math.random() * s;
    for (let i = 0; i < pool.length; i++) { x -= w[i]; if (x <= 0) return pool[i].id; }
    return pool[0].id;
  };

  // build the effective def of a gun from its base def and its fitted attachments
  AT.apply = (w) => {
    const b = w.base || (w.base = w.def);
    w.att = w.att || {};
    const ids = AT.SLOTS.map(s => w.att[s.id]).filter(Boolean);
    if (!ids.length) { w.def = b; Z.Guns.applyTier(w); return; }
    const d = Object.assign({}, b);
    d.look = Object.assign({}, b.look);
    d.spread = b.spread.slice(); d.recoil = b.recoil.slice();
    let hip = 1, adsS = 1;
    for (const id of ids) {
      const a = AT.byId[id], m = a.m;
      if (m.spread) { hip *= m.spread; adsS *= m.spread; }
      if (m.hipSpread) hip *= m.hipSpread;
      if (m.adsSpread) adsS *= m.adsSpread;
      if (m.recoil) { d.recoil[0] *= m.recoil; d.recoil[1] *= m.recoil; }
      if (m.side) d.recoil[1] *= m.side;
      if (m.ads) d.ads = (d.ads || 0.2) * m.ads;
      if (m.reload) d.reload *= m.reload;
      if (m.range) d.range *= m.range;
      if (m.vel) d.vel *= m.vel;
      if (m.dmg) d.dmg *= m.dmg;
      if (m.mag && d.cls !== 'breach') d.mag = Math.max(1, Math.round(b.mag * m.mag));
      if (m.zoom) d.zoom = m.zoom;
      if (m.suppressed) { d.suppressed = true; d.snd = Object.assign({}, d.snd, { suppressed: true }); }
      if (m.crouchRecoil) d.crouchRecoil = m.crouchRecoil;
      if (m.move) d.moveMul = m.move;
      for (const k in a.l) { if (k === 'barrelMul') d.look.barrel = b.look.barrel * a.l.barrelMul; else d.look[k] = a.l[k]; }
    }
    d.spread = [b.spread[0] * hip, b.spread[1] * adsS];
    d.attKey = ids.slice().sort().join(',');
    d.kg = (b.kg || 3) + ids.length * 0.25;
    w.def = d;
    Z.Guns.applyTier(w);
  };
  // fit an attachment item from the backpack onto a gun; returns the item that came off, if any
  AT.fit = (w, attId) => {
    const a = AT.byId[attId]; if (!a || !AT.fits(a, w.base || w.def)) return false;
    w.att = w.att || {};
    const old = w.att[a.slot] || null;
    w.att[a.slot] = attId;
    AT.apply(w);
    return { old };
  };
  AT.remove = (w, slot) => { const id = w.att && w.att[slot]; if (!id) return null; delete w.att[slot]; AT.apply(w); return id; };
  AT.statLine = (def) => ({
    dmg: def.dmg * (def.pellets || 1), rpm: def.rpm, range: def.range, recoil: def.recoil[0], hip: def.spread[0], ads: def.ads || 0.2, reload: def.reload, mag: def.mag,
  });
})();
