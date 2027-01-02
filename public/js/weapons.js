// The gun maker: 52 original guns in 16 classes (3 or more variants each). Every gun is assembled from parts
// (receiver, barrel, handguard, stock, grip, magazine, sight, muzzle, rails, pump or bolt), finished in its own
// material, and has its own handling, recoil pattern, ballistics and synthesised sound.
(() => {
  const Z = window.Z;
  const { clamp, damp, rng, lc } = Z;
  const GN = (Z.Guns = {});

  // ---------------------------------------------------------------- class templates
  // dmg per bullet/pellet, rpm, mode, mag, reserve mags, reload s, vel m/s, pen, range m (full damage), spread rad (hip/ads), recoil [up, side], kg
  const CLASSES = {
    pistol: { label: 'Pistol', dmg: 34, rpm: 400, mode: 'semi', mag: 12, mags: 6, reload: 1.5, vel: 360, pen: 0.6, range: 25, spread: [0.014, 0.004], recoil: [1.3, 0.5], kg: 0.9, ads: 0.13, slot: 'side', look: { rec: [0.032, 0.05, 0.19], barrel: 0.03, stock: 'none', grip: 'pistol', mag: 'pistol', sight: 'iron', hand: 'pistol' }, snd: { pitch: 1.25, body: 0.5, crack: 0.6, tail: 0.5, mech: 'slide' } },
    revolver: { label: 'Revolver', dmg: 100, rpm: 160, mode: 'semi', mag: 6, mags: 6, reload: 2.7, reloadKind: 'speed', vel: 430, pen: 1.3, range: 35, spread: [0.016, 0.003], recoil: [4.2, 0.9], kg: 1.2, ads: 0.16, slot: 'side', look: { rec: [0.04, 0.07, 0.15], barrel: 0.15, stock: 'none', grip: 'revolver', mag: 'cylinder', sight: 'iron', hand: 'pistol' }, snd: { pitch: 0.85, body: 1.0, crack: 0.9, tail: 0.9, mech: 'hammer' } },
    mpistol: { label: 'Machine pistol', dmg: 24, rpm: 1050, mode: 'auto', mag: 20, mags: 6, reload: 1.6, vel: 340, pen: 0.4, range: 18, spread: [0.028, 0.012], recoil: [0.75, 0.85], kg: 1.3, ads: 0.15, slot: 'side', look: { rec: [0.036, 0.06, 0.24], barrel: 0.04, stock: 'wire', grip: 'pistol', mag: 'pistol', sight: 'iron', hand: 'pistol' }, snd: { pitch: 1.4, body: 0.4, crack: 0.5, tail: 0.4, mech: 'slide' } },
    smg: { label: 'SMG', dmg: 30, rpm: 820, mode: 'auto', mag: 30, mags: 5, reload: 2.0, vel: 390, pen: 0.6, range: 28, spread: [0.019, 0.006], recoil: [0.7, 0.45], kg: 2.8, ads: 0.2, slot: 'main', look: { rec: [0.045, 0.075, 0.34], barrel: 0.12, stock: 'fold', grip: 'pistol', mag: 'stick', sight: 'iron', hand: 'fore' }, snd: { pitch: 1.2, body: 0.55, crack: 0.55, tail: 0.6, mech: 'bolt' } },
    ar: { label: 'Assault rifle', dmg: 44, rpm: 720, mode: 'auto', mag: 30, mags: 5, reload: 2.3, vel: 870, pen: 1.4, range: 55, spread: [0.022, 0.003], recoil: [1.0, 0.5], kg: 3.4, ads: 0.25, slot: 'main', look: { rec: [0.05, 0.085, 0.42], barrel: 0.36, stock: 'fixed', grip: 'pistol', mag: 'curved', sight: 'dot', hand: 'fore' }, snd: { pitch: 1.0, body: 0.75, crack: 0.9, tail: 0.85, mech: 'bolt' } },
    battle: { label: 'Battle rifle', dmg: 72, rpm: 560, mode: 'auto', mag: 20, mags: 5, reload: 2.5, vel: 800, pen: 2.0, range: 70, spread: [0.026, 0.003], recoil: [1.9, 0.75], kg: 4.3, ads: 0.28, slot: 'main', look: { rec: [0.055, 0.09, 0.46], barrel: 0.44, stock: 'fixed', grip: 'pistol', mag: 'box', sight: 'holo', hand: 'fore' }, snd: { pitch: 0.82, body: 0.95, crack: 1.0, tail: 1.0, mech: 'bolt' } },
    carbine: { label: 'Carbine', dmg: 39, rpm: 770, mode: 'auto', mag: 30, mags: 5, reload: 2.1, vel: 720, pen: 1.2, range: 45, spread: [0.02, 0.004], recoil: [0.85, 0.45], kg: 2.9, ads: 0.22, slot: 'main', look: { rec: [0.048, 0.08, 0.36], barrel: 0.22, stock: 'skeleton', grip: 'pistol', mag: 'curved', sight: 'holo', hand: 'fore' }, snd: { pitch: 1.08, body: 0.7, crack: 0.8, tail: 0.75, mech: 'bolt' } },
    dmr: { label: 'Marksman rifle', dmg: 125, rpm: 320, mode: 'semi', mag: 10, mags: 5, reload: 2.5, vel: 920, pen: 2.3, range: 120, spread: [0.03, 0.0008], recoil: [2.4, 0.5], kg: 4.6, ads: 0.3, zoom: 2.6, slot: 'main', look: { rec: [0.052, 0.088, 0.46], barrel: 0.52, stock: 'fixed', grip: 'pistol', mag: 'box', sight: 'scope', hand: 'fore' }, snd: { pitch: 0.8, body: 1.0, crack: 1.1, tail: 1.1, mech: 'bolt' } },
    sniper: { label: 'Sniper rifle', dmg: 320, rpm: 48, mode: 'bolt', mag: 5, mags: 5, reload: 3.0, vel: 900, pen: 3.2, range: 250, spread: [0.05, 0.0003], recoil: [5.5, 0.6], kg: 6.2, ads: 0.36, zoom: 5, slot: 'main', look: { rec: [0.055, 0.085, 0.42], barrel: 0.68, stock: 'precision', grip: 'pistol', mag: 'box', sight: 'scope', hand: 'fore', bolt: true }, snd: { pitch: 0.65, body: 1.25, crack: 1.35, tail: 1.4, mech: 'boltAction' } },
    pump: { label: 'Pump shotgun', dmg: 30, pellets: 9, rpm: 72, mode: 'pump', mag: 6, mags: 6, reload: 0.55, reloadKind: 'shell', vel: 380, pen: 0.3, range: 12, spread: [0.065, 0.05], recoil: [4.5, 1.2], kg: 3.4, ads: 0.24, slot: 'main', look: { rec: [0.052, 0.08, 0.34], barrel: 0.5, stock: 'wood', grip: 'stock', mag: 'tube', sight: 'bead', hand: 'pump', pump: true }, snd: { pitch: 0.7, body: 1.4, crack: 0.7, tail: 1.1, mech: 'pump' } },
    autoshot: { label: 'Auto shotgun', dmg: 23, pellets: 8, rpm: 270, mode: 'semi', mag: 8, mags: 5, reload: 2.6, vel: 360, pen: 0.25, range: 11, spread: [0.075, 0.058], recoil: [3.2, 1.3], kg: 4.4, ads: 0.26, slot: 'main', look: { rec: [0.056, 0.095, 0.4], barrel: 0.4, stock: 'fixed', grip: 'pistol', mag: 'box', sight: 'holo', hand: 'fore' }, snd: { pitch: 0.75, body: 1.25, crack: 0.65, tail: 1.0, mech: 'bolt' } },
    breach: { label: 'Double barrel', dmg: 35, pellets: 10, rpm: 420, mode: 'semi', mag: 2, mags: 10, reload: 2.2, vel: 390, pen: 0.35, range: 13, spread: [0.07, 0.055], recoil: [5.5, 1.5], kg: 3.2, ads: 0.22, slot: 'main', look: { rec: [0.06, 0.07, 0.2], barrel: 0.5, stock: 'wood', grip: 'stock', mag: 'none', sight: 'bead', hand: 'fore', double: true }, snd: { pitch: 0.66, body: 1.5, crack: 0.75, tail: 1.2, mech: 'break' } },
    lmg: { label: 'Light machine gun', dmg: 46, rpm: 680, mode: 'auto', mag: 100, mags: 3, reload: 5.6, vel: 860, pen: 1.8, range: 70, spread: [0.035, 0.006], recoil: [1.15, 0.85], kg: 7.6, ads: 0.4, slot: 'main', look: { rec: [0.065, 0.1, 0.5], barrel: 0.5, stock: 'fixed', grip: 'pistol', mag: 'belt', sight: 'holo', hand: 'fore', bipod: true }, snd: { pitch: 0.9, body: 0.95, crack: 0.95, tail: 1.0, mech: 'bolt' } },
    launcher: { label: 'Launcher', dmg: 420, rpm: 60, mode: 'semi', mag: 1, mags: 8, reload: 2.6, vel: 42, pen: 0, range: 300, spread: [0.02, 0.006], recoil: [6, 1.0], kg: 3.0, ads: 0.24, slot: 'main', blast: 5.2, look: { rec: [0.06, 0.09, 0.3], barrel: 0.32, stock: 'fixed', grip: 'pistol', mag: 'none', sight: 'leaf', hand: 'fore', tube: 0.045 }, snd: { pitch: 0.6, body: 1.4, crack: 0.2, tail: 0.6, mech: 'break', thump: true } },
    lever: { label: 'Lever rifle', dmg: 88, rpm: 95, mode: 'lever', mag: 8, mags: 6, reload: 0.5, reloadKind: 'shell', vel: 620, pen: 1.6, range: 60, spread: [0.03, 0.0015], recoil: [2.6, 0.5], kg: 3.4, ads: 0.24, slot: 'main', look: { rec: [0.045, 0.085, 0.3], barrel: 0.5, stock: 'wood', grip: 'stock', mag: 'tube', sight: 'iron', hand: 'fore', lever: true }, snd: { pitch: 0.85, body: 1.0, crack: 1.0, tail: 1.05, mech: 'lever' } },
    special: { label: 'Special', dmg: 260, rpm: 45, mode: 'bolt', mag: 1, mags: 14, reload: 1.6, vel: 95, pen: 3, range: 60, spread: [0.02, 0.001], recoil: [1.0, 0.3], kg: 3.0, ads: 0.24, slot: 'main', look: { rec: [0.05, 0.07, 0.5], barrel: 0.1, stock: 'fixed', grip: 'pistol', mag: 'none', sight: 'dot', hand: 'fore', bow: true }, snd: { pitch: 1.0, body: 0.2, crack: 0.1, tail: 0.2, mech: 'string', bow: true }, dropMul: 1 },
  };
  GN.CLASSES = CLASSES;

  // ---------------------------------------------------------------- the 52 guns (names are original)
  // m: multiplier overrides on the class, l: look overrides, s: sound overrides, f: finish
  const V = [
    ['pistol', 'Tallow 9', { f: 'polymer' }],
    ['pistol', 'Warden P10', { m: { dmg: 1.15, mag: 10 / 12 }, f: 'gunmetal', l: { muzzle: 'comp' } }],
    ['pistol', 'Kestrel 40', { m: { dmg: 1.3, rpm: 0.85, mag: 13 / 12 }, f: 'tan', l: { sight: 'dot' } }],
    ['pistol', 'Bramble 45', { m: { dmg: 1.45, rpm: 0.8, mag: 8 / 12, recoil: 1.4 }, f: 'chrome', s: { pitch: 1.05, body: 0.75 } }],
    ['revolver', 'Cinder 357', { f: 'gunmetal' }],
    ['revolver', 'Old Mercy', { m: { dmg: 1.35, rpm: 0.8, recoil: 1.3 }, f: 'chrome', l: { barrel: 0.22 }, s: { pitch: 0.75 } }],
    ['revolver', 'Bulldog Six', { m: { dmg: 0.85, rpm: 1.3 }, f: 'wood', l: { barrel: 0.07 } }],
    ['mpistol', 'Hornet MP', { f: 'polymer' }],
    ['mpistol', 'Gnat 22', { m: { dmg: 0.75, rpm: 1.25, mag: 1.5, recoil: 0.6 }, f: 'olive', s: { pitch: 1.7, body: 0.25 } }],
    ['mpistol', 'Rattler', { m: { dmg: 1.2, rpm: 0.85, mag: 1.25 }, f: 'gunmetal', l: { mag: 'stick', stock: 'none' } }],
    ['smg', 'Vesper 9', { f: 'polymer' }],
    ['smg', 'Mule SMG', { m: { mag: 50 / 30, rpm: 0.9, kg: 1.2 }, f: 'olive', l: { mag: 'drum', stock: 'fixed' } }],
    ['smg', 'Pike 45', { m: { dmg: 1.35, rpm: 0.72, mag: 25 / 30, recoil: 1.3 }, f: 'tan', l: { sight: 'dot' }, s: { pitch: 1.0, body: 0.75 } }],
    ['smg', 'Whisper SD', { m: { dmg: 0.95, range: 0.8 }, f: 'gunmetal', l: { muzzle: 'can', sight: 'dot' }, s: { suppressed: true } }],
    ['ar', 'Halberd A3', { f: 'gunmetal' }],
    ['ar', 'Corsair 556', { m: { rpm: 1.15, dmg: 0.92 }, f: 'tan', l: { sight: 'holo', stock: 'skeleton' } }],
    ['ar', 'Fenwick AR', { m: { dmg: 1.1, rpm: 0.9, recoil: 1.1 }, f: 'wood', l: { sight: 'iron', mag: 'curved', handguard: 'wood' }, s: { pitch: 0.9 } }],
    ['ar', 'Talon 7', { m: { dmg: 1.2, rpm: 0.82, mag: 25 / 30 }, f: 'camo', l: { muzzle: 'brake', sight: 'scopeShort' } }],
    ['battle', 'Granite 308', { f: 'gunmetal' }],
    ['battle', 'Thresher', { m: { rpm: 1.2, recoil: 1.15 }, f: 'olive', l: { sight: 'dot', muzzle: 'brake' } }],
    ['battle', 'Longmarch', { m: { dmg: 1.15, rpm: 0.75, mode: 'semi', range: 1.3 }, f: 'wood', l: { stock: 'wood', handguard: 'wood', sight: 'scopeShort' }, s: { pitch: 0.75 } }],
    ['carbine', 'Juniper K', { f: 'polymer' }],
    ['carbine', 'Scout 300', { m: { dmg: 1.3, rpm: 0.8, range: 1.2 }, f: 'tan', l: { muzzle: 'can' }, s: { suppressed: true, pitch: 0.95 } }],
    ['carbine', 'Foxglove', { m: { rpm: 1.1, mag: 1, mode: 'burst' }, f: 'camo', l: { sight: 'dot', stock: 'fold' } }],
    ['dmr', 'Lantern M', { f: 'gunmetal' }],
    ['dmr', 'Ridgeline', { m: { dmg: 1.15, rpm: 0.85, mag: 0.8 }, f: 'wood', l: { stock: 'wood', handguard: 'wood' }, s: { pitch: 0.72 } }],
    ['dmr', 'Overwatch 7', { m: { dmg: 0.85, rpm: 1.3, mag: 1.5, zoom: 0.7 }, f: 'tan', l: { sight: 'scopeShort', mag: 'curved' } }],
    ['sniper', 'Heron 7', { f: 'olive' }],
    ['sniper', 'Quarry 338', { m: { dmg: 1.25, rpm: 0.85, pen: 1.2 }, f: 'gunmetal', l: { muzzle: 'brake', stock: 'skeleton' } }],
    ['sniper', 'Stillwater', { m: { dmg: 0.95 }, f: 'camo', l: { muzzle: 'can' }, s: { suppressed: true } }],
    ['sniper', 'Bastion 50', { m: { dmg: 1.8, rpm: 0.7, pen: 1.6, kg: 2.0, mode: 'semi', recoil: 1.5, mag: 1.4 }, f: 'tan', l: { muzzle: 'brake', barrel: 0.8, bipod: true, rec: [0.07, 0.1, 0.5] }, s: { pitch: 0.48, body: 1.6 } }],
    ['pump', 'Plowshare', { f: 'wood' }],
    ['pump', 'Breakwater 12', { m: { mag: 8 / 6, rpm: 1.1 }, f: 'polymer', l: { stock: 'fixed', grip: 'pistol', sight: 'dot' } }],
    ['pump', 'Ranch Hand', { m: { dmg: 1.2, pellets: 8 / 9, spread: 0.8 }, f: 'chrome', l: { barrel: 0.62 } }],
    ['autoshot', 'Tempest 12', { f: 'gunmetal' }],
    ['autoshot', 'Hailstorm', { m: { mode: 'auto', rpm: 1.2, mag: 20 / 8, kg: 1.3 }, f: 'olive', l: { mag: 'drum' } }],
    ['autoshot', 'Ironclad AS', { m: { dmg: 1.2, rpm: 0.85 }, f: 'tan', l: { stock: 'skeleton', muzzle: 'brake' } }],
    ['breach', 'Coachman', { f: 'wood' }],
    ['breach', 'Two Sisters', { m: { dmg: 1.2, spread: 0.85 }, f: 'chrome', l: { barrel: 0.6 }, s: { pitch: 0.6 } }],
    ['breach', 'Sawback', { m: { dmg: 1.15, spread: 1.4, range: 0.7, kg: 0.6 }, f: 'gunmetal', l: { barrel: 0.24, stock: 'none', grip: 'revolver', hand: 'pistol' } }],
    ['lmg', 'Anvil 249', { f: 'polymer' }],
    ['lmg', 'Millstone', { m: { dmg: 1.3, rpm: 0.8, mag: 0.75 }, f: 'olive', l: { mag: 'box', sight: 'iron' }, s: { pitch: 0.78 } }],
    ['lmg', 'Bulwark 7', { m: { rpm: 1.25, recoil: 1.2, mag: 1.5 }, f: 'tan', l: { mag: 'drum', sight: 'dot' } }],
    ['launcher', 'Mortice 40', { f: 'olive' }],
    ['launcher', 'Rook GL', { m: { vel: 1.4, dmg: 0.85, blast: 0.8 }, f: 'polymer', l: { sight: 'dot', stock: 'skeleton' } }],
    ['launcher', 'Hearth Drum', { m: { mag: 6, rpm: 2, dmg: 0.75, reload: 1.8 }, f: 'gunmetal', l: { mag: 'cylinder', tube: 0.05 } }],
    ['lever', 'Prairie 30', { f: 'wood' }],
    ['lever', 'Drover', { m: { dmg: 1.35, rpm: 0.85, mag: 6 / 8 }, f: 'chrome', l: { barrel: 0.6, sight: 'scopeShort' }, s: { pitch: 0.72 } }],
    ['lever', 'Copperhead', { m: { dmg: 0.8, rpm: 1.3, mag: 10 / 8 }, f: 'gunmetal', l: { barrel: 0.38 } }],
    ['special', 'Thornback', { f: 'camo' }],
    ['special', 'Hawthorn Repeater', { m: { dmg: 0.6, rpm: 3.5, mag: 6, mode: 'semi', reload: 2.2 }, f: 'wood' }],
    ['special', 'Rivet Driver', { m: { dmg: 0.11, rpm: 18, mag: 60, mags: 4 / 14, mode: 'auto', vel: 2.2, pen: 0.2, reload: 1.6, recoil: 0.5 }, f: 'tan', l: { bow: false, mag: 'drum', sight: 'iron', rec: [0.06, 0.1, 0.36], barrel: 0.08 }, s: { bow: false, mech: 'nail', pitch: 1.6, body: 0.3, crack: 0.2, tail: 0.15 } }],
  ];
  const FINISH_TINT = { polymer: [0.15, 0.15, 0.16], gunmetal: [0.2, 0.21, 0.23], tan: [0.55, 0.45, 0.32], olive: [0.27, 0.3, 0.2], camo: [0.36, 0.36, 0.26], chrome: [0.75, 0.75, 0.78], wood: [0.25, 0.22, 0.2] };
  const DEFS = [];
  const BASE_DEFS = [];
  function pushDef(cls, name, o, variant = 'Standard', baseId = null) {
    const C = CLASSES[cls], m = o.m || {};
    const d = { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, cls, label: C.label, finish: o.f || 'gunmetal', variant, baseId };
    for (const k of ['dmg', 'rpm', 'mag', 'mags', 'reload', 'vel', 'pen', 'range', 'kg', 'ads', 'zoom', 'blast', 'pellets', 'dropMul']) {
      if (C[k] == null && m[k] == null) continue;
      const base = C[k] == null ? 1 : C[k];
      d[k] = k === 'mag' && m[k] > 2 && C.mag === 1 ? m[k] : k === 'mag' ? Math.max(1, Math.round(base * (m[k] || 1))) : (k === 'pellets' ? Math.round(base * (m[k] || 1)) : base * (m[k] || 1));
    }
    if (cls === 'launcher' && m.mag) d.mag = m.mag;
    d.mode = m.mode || C.mode; d.reloadKind = C.reloadKind || 'mag'; d.slot = C.slot;
    d.spread = [C.spread[0] * (m.spread || 1), C.spread[1] * (m.spread || 1)];
    d.recoil = [C.recoil[0] * (m.recoil || 1), C.recoil[1] * (m.recoil || 1)];
    d.look = Object.assign({}, C.look, o.l || {});
    d.snd = Object.assign({}, C.snd, o.s || {});
    d.suppressed = !!d.snd.suppressed;
    d.falloff = 0.5; d.minFall = cls === 'pump' || cls === 'autoshot' || cls === 'breach' ? 0.15 : 0.4;
    d.force = d.dmg * (d.pellets || 1) * 0.6;
    d.projectile = cls === 'launcher' ? 'grenade' : d.look.bow ? 'bolt' : 'bullet';
    if (d.projectile === 'bolt') d.dropMul = 1;
    if (name.startsWith('Rivet Driver')) { d.dropMul = 1.2; }
    const sustained = d.dmg * (d.pellets || 1) * d.mag / (d.mag * 60 / d.rpm + (d.reloadKind === 'shell' ? d.reload * d.mag : d.reload));
    d.cost = Math.round(clamp(sustained * 2.2 + d.dmg * (d.pellets || 1) * 1.2 + (d.blast ? 600 : 0), 450, 3000) * 1.4 / 50) * 50;
    d.rarity = d.cost < 750 ? 0 : d.cost < 1050 ? 1 : d.cost < 1500 ? 2 : 3;
    d.seed = DEFS.length * 977 + 13;
    const r = rng(d.seed); d.pattern = []; let drift = 0;
    for (let i = 0; i < 40; i++) { drift = drift * 0.7 + (r() - 0.5 + (r() < 0.5 ? 0.15 : -0.15)); d.pattern.push(drift); }
    DEFS.push(d);
    return d;
  }
  const CQB_FINISH = { wood: 'olive', gunmetal: 'tan', polymer: 'tan', tan: 'olive', olive: 'polymer', camo: 'tan', chrome: 'gunmetal' };
  const HVY_FINISH = { wood: 'gunmetal', gunmetal: 'chrome', polymer: 'gunmetal', tan: 'camo', olive: 'gunmetal', camo: 'olive', chrome: 'gunmetal' };
  for (const [cls, name, o] of V) {
    const std = pushDef(cls, name, o, 'Standard', null);
    std.baseId = std.id;
    BASE_DEFS.push(std);
    const C = CLASSES[cls], om = o.m || {}, ol = o.l || {}, os = o.s || {};
    const baseBarrel = ol.barrel != null ? ol.barrel : C.look.barrel;
    // Variant 2: Tactical / CQB (shortened barrel, rapid ADS & RPM, compact stock/optics/laser)
    const cqbM = Object.assign({}, om, {
      dmg: (om.dmg || 1) * 0.94, rpm: (om.rpm || 1) * 1.12, ads: (om.ads || 1) * 0.80,
      reload: (om.reload || 1) * 0.90, spread: (om.spread || 1) * 0.84, kg: (om.kg || 1) * 0.88, range: (om.range || 1) * 0.86,
    });
    const cqbL = Object.assign({}, ol, {
      barrel: Math.max(0.03, baseBarrel * 0.78),
      sight: (ol.sight === 'scope' || C.look.sight === 'scope') ? 'scopeShort' : (cls === 'pump' || cls === 'breach' ? 'dot' : (ol.sight || C.look.sight) === 'iron' ? 'dot' : 'holo'),
      muzzle: ol.muzzle || (C.slot === 'side' ? 'comp' : 'can'),
      fgrip: C.look.hand === 'fore' && !C.look.pump && !C.look.bow ? 'angled' : undefined,
      laser: 'green',
    });
    const cqbS = Object.assign({}, os, { pitch: (os.pitch || C.snd.pitch) * 1.09, suppressed: cqbL.muzzle === 'can' });
    const cqb = pushDef(cls, name + ' CQB', { m: cqbM, l: cqbL, s: cqbS, f: CQB_FINISH[o.f || 'gunmetal'] || 'tan' }, 'Tactical', std.id);

    // Variant 3: Heavy / Marksman (extended heavy barrel, higher muzzle velocity, pen & damage, brake/optic)
    const hvyM = Object.assign({}, om, {
      dmg: (om.dmg || 1) * 1.16, rpm: (om.rpm || 1) * 0.88, vel: (om.vel || 1) * 1.16,
      pen: (om.pen || 1) * 1.25, range: (om.range || 1) * 1.28, recoil: (om.recoil || 1) * 0.92, kg: (om.kg || 1) * 1.16, ads: (om.ads || 1) * 1.12,
    });
    const hvyL = Object.assign({}, ol, {
      barrel: baseBarrel * 1.24,
      sight: (C.slot === 'side' || cls === 'pump' || cls === 'breach') ? 'dot' : (cls === 'sniper' || cls === 'dmr' ? 'scope' : 'scopeShort'),
      muzzle: ol.muzzle === 'can' ? 'can' : 'brake',
      fgrip: C.look.hand === 'fore' && !C.look.pump && !C.look.bow ? 'vertical' : undefined,
      bipod: ol.bipod || cls === 'dmr' || cls === 'battle' || cls === 'sniper' || cls === 'lmg',
    });
    const hvyS = Object.assign({}, os, { pitch: (os.pitch || C.snd.pitch) * 0.87, body: (os.body || C.snd.body) * 1.15, crack: (os.crack || C.snd.crack) * 1.12 });
    const hvy = pushDef(cls, name + ' Heavy', { m: hvyM, l: hvyL, s: hvyS, f: HVY_FINISH[o.f || 'gunmetal'] || 'gunmetal' }, 'Heavy', std.id);
    std.variants = [std.id, cqb.id, hvy.id];
    cqb.variants = std.variants;
    hvy.variants = std.variants;
  }
  GN.DEFS = DEFS;
  GN.BASE_DEFS = BASE_DEFS;
  GN.byId = Object.fromEntries(DEFS.map(d => [d.id, d]));
  GN.byClass = {}; for (const d of DEFS) (GN.byClass[d.cls] = GN.byClass[d.cls] || []).push(d);

  // weapon instance carried by the player
  GN.make = (id, tier = 0) => {
    const def = GN.byId[id];
    const w = { def, base: def, att: {}, tier, mag: 0, reserve: 0, name: def.name };
    GN.applyTier(w);
    w.mag = w.magSize; w.reserve = w.magSize * def.mags;
    return w;
  };
  GN.applyTier = (w) => {
    const d = w.def, t = w.tier;
    w.magSize = Math.round(d.mag * (t ? 1.5 : 1)) || 1;
    if (d.cls === 'breach') w.magSize = d.mag;
    w.dmg = d.dmg * (t ? 2.3 : 1) * (1 + (t > 1 ? 0.5 * (t - 1) : 0));
    w.name = t ? (t > 1 ? 'Forged ' + d.name + ' +' + (t - 1) : 'Forged ' + d.name) : d.name;
  };

  // ---------------------------------------------------------------- materials
  const mats = {};
  // each finish gives back as much light as the real thing (see trueColours in world.js): black polymer 5%, dark steel 20%
  const tone = (m, want) => { const W = Z.World, a = W && W.meanOf && m.map ? W.meanOf(m.map) : [1, 1, 1], c = [m.color.r, m.color.g, m.color.b]; if (a[0] + a[1] + a[2] > 0) m._gain = [0, 1, 2].map(i => clamp(want[i] / Math.max(1e-4, a[i] * c[i]), 0.2, 16)); m.vertexColors = true; return m; };
  const TONE = { polymer: [0.050, 0.051, 0.054], gunmetal: [0.135, 0.134, 0.137], tan: [0.30, 0.225, 0.14], olive: [0.092, 0.100, 0.060], camo: [0.13, 0.125, 0.075], chrome: [0.62, 0.63, 0.65], wood: [0.150, 0.074, 0.036] };
  function finishMat(f, tier) {
    const key = f + ':' + tier;
    if (mats[key]) return mats[key];
    const T = Z.T;
    let m;
    if (f === 'wood') m = new THREE.MeshStandardMaterial({ map: T.wood, normalMap: T.woodN, normalScale: new Z.M.Vector2(1.35, 1.35), color: lc(0x8e5c36), roughness: 0.44, metalness: 0.04, envMapIntensity: 0.9 });
    else if (f === 'chrome') m = new THREE.MeshStandardMaterial({ map: T.gunmetal, normalMap: T.gunmetalN, normalScale: new Z.M.Vector2(1.25, 1.25), color: new Z.M.Color(0.78, 0.765, 0.745), roughness: 0.20, metalness: 0.98, envMapIntensity: 1.55 });
    else if (f === 'gunmetal') m = new THREE.MeshStandardMaterial({ map: T.gunmetal, normalMap: T.gunmetalN, normalScale: new Z.M.Vector2(1.35, 1.35), color: new Z.M.Color(0.47, 0.465, 0.46), roughness: 0.47, metalness: 0.94, envMapIntensity: 1.35 });
    else { const t = FINISH_TINT[f]; m = new THREE.MeshStandardMaterial({ map: T.polymer, normalMap: T.polymerN, normalScale: new Z.M.Vector2(0.95, 0.95), color: new Z.M.Color(t[0] * 1.95, t[1] * 1.95, t[2] * 1.95), roughness: 0.58, metalness: 0.14, envMapIntensity: 0.85 }); if (f === 'camo') m.map = T.camo || T.polymer; }
    if (TONE[f]) tone(m, TONE[f]);
    if (tier) { m.emissive = new Z.M.Color(0.28, 0.08, 0.55); m.emissiveIntensity = 0.16; m.color.lerp(new Z.M.Color(0.36, 0.25, 0.48), 0.28); }
    return (mats[key] = m);
  }
  function metalMat() { if (!mats.metal) { mats.metal = new THREE.MeshStandardMaterial({ map: Z.T.gunmetal, normalMap: Z.T.gunmetalN, normalScale: new Z.M.Vector2(1.3, 1.3), color: new Z.M.Color(0.42, 0.415, 0.41), roughness: 0.40, metalness: 0.96, envMapIntensity: 1.45 }); tone(mats.metal, [0.165, 0.163, 0.165]); } return mats.metal; }
  function darkMat() { if (!mats.dark) { mats.dark = new THREE.MeshStandardMaterial({ map: Z.T.polymer, normalMap: Z.T.polymerN, normalScale: new Z.M.Vector2(1.1, 1.1), color: new Z.M.Color(0.14, 0.15, 0.17), roughness: 0.64, metalness: 0.20, envMapIntensity: 0.8 }); tone(mats.dark, [0.043, 0.044, 0.047]); } return mats.dark; }
  function boltSteelMat() { if (!mats.boltSteel) mats.boltSteel = new THREE.MeshStandardMaterial({ map: Z.T.gunmetal, normalMap: Z.T.gunmetalN, color: new Z.M.Color(0.90, 0.885, 0.865), roughness: 0.18, metalness: 0.99, envMapIntensity: 1.6 }); return mats.boltSteel; }
  function brassMat() { if (!mats.brass) mats.brass = new THREE.MeshStandardMaterial({ color: lc(0xc8a04a), roughness: 0.3, metalness: 1 }); return mats.brass; }
  function glassMat() { if (!mats.glass) mats.glass = new THREE.MeshStandardMaterial({ color: 0x428894, roughness: 0.02, metalness: 0.74, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 1.4 }); return mats.glass; }
  function glowMat(c) { const k = 'glow' + c; if (!mats[k]) mats[k] = new THREE.MeshBasicMaterial({ color: new Z.M.Color(c).multiplyScalar(4), toneMapped: false }); return mats[k]; }
  function flashLensOnMat() { if (!mats.flOn) mats.flOn = new THREE.MeshBasicMaterial({ color: new Z.M.Color(4.5, 4.7, 5.2), toneMapped: false }); return mats.flOn; }
  function flashLensOffMat() { if (!mats.flOff) mats.flOff = new THREE.MeshStandardMaterial({ color: 0x35424c, roughness: 0.08, metalness: 0.8 }); return mats.flOff; }
  GN.mats = { metalMat, brassMat };
  // ---------------------------------------------------------------- magnified optics (Pass 29: BDC Mil-Rad Rangefinder Reticle)
  GN.scopeRT = null;
  function scopeReticle() {
    if (mats.reticleTex) return mats.reticleTex;
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), m = N / 2;
    g.strokeStyle = 'rgba(8,8,10,0.96)'; g.lineCap = 'butt';
    // Heavy outer duplex stadia bars
    g.lineWidth = 8;
    for (const [x0, y0, x1, y1] of [[0, m, m - 84, m], [N, m, m + 84, m], [m, N, m, m + 92]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    // Precision fine hairlines
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(m - 84, m); g.lineTo(m + 84, m); g.moveTo(m, 46); g.lineTo(m, m + 92); g.stroke();
    // Mil-rad windage hashes & BDC bullet-drop ladder
    g.lineWidth = 1.6;
    for (let i = 1; i <= 4; i++) {
      const off = i * 18;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(m + s * off, m - (i % 2 ? 4 : 7)); g.lineTo(m + s * off, m + (i % 2 ? 4 : 7)); g.stroke(); }
      const bdcW = 6 + i * 4;
      g.beginPath(); g.moveTo(m - bdcW, m + off); g.lineTo(m + bdcW, m + off); g.stroke();
    }
    // Illuminated central tactical reticle ring & crimson dot
    g.strokeStyle = 'rgba(255,60,35,0.85)'; g.lineWidth = 1.8;
    g.beginPath(); g.arc(m, m, 11, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,55,35,0.98)'; g.beginPath(); g.arc(m, m, 2.5, 0, 7); g.fill();
    // Subtle optical scope shadow + beveled eyepiece vignette
    const gr = g.createRadialGradient(m, m, m * 0.76, m, m, m);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.72, 'rgba(0,0,0,0.72)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = gr; g.fillRect(0, 0, N, N);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return (mats.reticleTex = t);
  }
  function scopeLensMat() {
    if (mats.scopeLens) return mats.scopeLens;
    mats.scopeLens = new THREE.ShaderMaterial({
      uniforms: { uView: { value: null }, uRet: { value: scopeReticle() }, uOn: { value: 0 }, uOff: { value: new Z.M.Vector2() }, uExp: { value: 0 }, tEye: { value: null }, uEyeOn: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D uView; uniform sampler2D uRet; uniform float uOn, uExp; uniform vec2 uOff; varying vec2 vUv; ${Z.Post.EYE}
        void main(){
          vec3 col = uOn > 0.5 ? texture2D(uView, vUv).rgb : vec3(0.02);
          vec4 ret = texture2D(uRet, vUv);
          col = mix(col, ret.rgb, ret.a);
          // eye off-axis: the shadow ring slides over the picture
          float d = length(vUv - 0.5 + uOff * 0.5);
          col *= 1.0 - smoothstep(0.3, 0.5, d) * clamp(length(uOff) * 10.0, 0.0, 1.0);
          // round 13: the view through the scope is a finished picture; put back as light it comes out looking the same
          if (uExp > 0.0) { col = min(col, vec3(0.985)); col = pow(col, vec3(2.2)); col = col * (0.62 + 0.9 * col * col) / (uExp * eye()); }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    return mats.scopeLens;
  }
  GN.scopeLensMat = scopeLensMat;

  // ---------------------------------------------------------------- the part builder (gun local space: -Z forward, +Y up, origin at the grip)
  // AAA chamfered firearm parts: larger receivers/stocks/handguards/optics auto-bevel, barrels & suppressors use >= 22 smooth radial segments!
  const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mn = Math.min(w, h, d);
    const g = mn >= 0.014 ? Z.Geo.bevelBox(w, h, d, Math.min(0.0042, mn * 0.16), 2) : Z.Geo.box(w, h, d);
    if (rx || ry || rz) g.applyMatrix4(new Z.M.Matrix4().makeRotationFromEuler(new Z.M.Euler(rx, ry, rz)));
    g.translate(x, y, z);
    g.userData.edge = 1; return g;
  };
  const cyl = (r0, r1, len, x, y, z, seg = 22) => {
    const g = Z.Geo.cylinder(r1, r0, len, Math.max(seg, 20));
    g.rotateX(-Math.PI / 2); g.translate(x, y, z - len / 2);
    return g;
  }; // along -Z from z
  const bevel = (g) => { g.computeVertexNormals(); return g; };
  // a part cut from plate: an outline seen from the side, [z, y, corner radius], as thick as w, its edges broken by bv
  const slab = (pts, w, bv = 0.003, x = 0, r0 = 0.003) => {
    const p = Z.Geo.path(), n = pts.length; let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += -a[0] * b[1] + b[0] * a[1]; } const Q = (area > 0 ? pts : pts.slice().reverse()).map(q => [-q[0], q[1], q[2] === undefined ? r0 : q[2]]);
    for (let i = 0; i < n; i++) {
      const c = Q[i], a = Q[(i + n - 1) % n], b = Q[(i + 1) % n], la = Math.hypot(a[0] - c[0], a[1] - c[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]), r = Math.min(c[2], la * 0.45, lb * 0.45), p0 = [c[0] + (a[0] - c[0]) / la * r, c[1] + (a[1] - c[1]) / la * r], p1 = [c[0] + (b[0] - c[0]) / lb * r, c[1] + (b[1] - c[1]) / lb * r];
      if (!i) { p.moveTo(p0[0], p0[1]); slab.p0 = p0; } else p.lineTo(p0[0], p0[1]); if (r > 0.0006) p.quadraticCurveTo(c[0], c[1], p1[0], p1[1]);
    }
    p.lineTo(slab.p0[0], slab.p0[1]); bv = Math.min(bv, w * 0.45);
    const g = Z.Geo.extrude(p, { depth: w - bv * 2, curveSegments: 5, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: bv > 0.006 ? 4 : 2 }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 19, u.getY(i) * 19);
    g.rotateY(Math.PI / 2); g.translate(x - (w - bv * 2) / 2, 0, 0); g.userData.soft = bv > 0.006; g.userData.edge = 1; return g;
  };
  // where a part's edges are broken the finish has rubbed off: brighter, unevenly (a colour for every corner)
  const worn = (g, k) => {
    const n = g.attributes.normal, N = n.array, P = g.attributes.position.array, c = new Float32Array(n.count * 3);
    for (let i = 0; i < c.length; i += 3) {
      const x = Math.abs(N[i]), y = Math.abs(N[i + 1]), z = Math.abs(N[i + 2]), hi = x > y ? (x > z ? x : z) : y > z ? y : z, lo = x < y ? (x < z ? x : z) : y < z ? y : z, a1 = x + y + z - hi - lo;
      const e = k && a1 > 0.3 && hi < 0.94 ? k * (0.35 + 1.1 * Math.abs(Math.sin(P[i + 2] * 61 + P[i + 1] * 97 + P[i] * 400))) : 0; c[i] = c[i + 1] = c[i + 2] = 0.94 + 0.06 * Math.sin(P[i + 2] * 37 + P[i + 1] * 53) + e;
    }
    g.setAttribute('color', new Z.S.BufferAttribute(c, 3)); return g;
  };
  // shade the broken edges of a rounded part smoothly across the bend, flat on the flats
  const smoothOver = (g) => { const p = g.attributes.position, n = g.attributes.normal, m = new Map(), PA = p.array, key = (i) => (Math.round(PA[i * 3] * 20000) + 65536) * 17179869184 + (Math.round(PA[i * 3 + 1] * 20000) + 65536) * 131072 + Math.round(PA[i * 3 + 2] * 20000) + 65536; for (let i = 0; i < p.count; i++) { const k = key(i); let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(i); }
    const src = n.array.slice(); for (const l of m.values()) for (const i of l) { let x = 0, y = 0, z = 0; for (const j of l) { const d = src[i * 3] * src[j * 3] + src[i * 3 + 1] * src[j * 3 + 1] + src[i * 3 + 2] * src[j * 3 + 2]; if (d > 0.72) { x += src[j * 3]; y += src[j * 3 + 1]; z += src[j * 3 + 2]; } } const q = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / q, y / q, z / q); } };
  // an eight-sided tube along -Z from z
  const octo = (R, len, y, z, sy = 1) => { const c = Z.Geo.cylinder(R, R, len, 8); c.rotateY(Math.PI / 8); c.rotateX(-Math.PI / 2); c.scale(1, sy, 1); c.translate(0, y, z - len / 2); return c.toNonIndexed(); };
  const buildFresh = (def, tier = 0) => {
    const L = def.look;
    const parts = { main: [], metal: [], dark: [], brass: [], glass: [] };
    const fin = finishMat(def.finish, tier), metal = metalMat(), dark = darkMat();
    const accentPolymer = def.finish === 'wood' || def.finish === 'chrome';
    const P = (k, g) => { const u = g.userData || {}, q = bevel(g); worn(q, u.edge ? (k === 'dark' ? 0.55 : L.handguard === 'wood' && k === 'main' ? 0.25 : 1) : 0); if (u.soft) smoothOver(q); parts[k].push(q); };
    const [rw0, rh, rl] = L.rec, classic = def.finish === 'wood' || !!L.lever || !!L.double || L.stock === 'wood';
    // recTop is the real top of the receiver (slide top on handguns), so rails and sights sit on it, not inside it
    const handgun = L.grip === 'revolver' || L.hand === 'pistol' && L.stock === 'none' && L.mag === 'pistol';
    const rw = handgun ? rw0 : rw0 * (def.cls === 'lmg' || def.cls === 'launcher' ? 0.86 : 0.74);
    const recTop = handgun ? 0.06 + rh * 0.77 : 0.06 + rh * 0.995, guardR = Math.max(0.0205, Math.min(0.0245, rh * 0.275)), boreY = handgun ? 0.06 + rh * 0.25 : L.bow ? 0.06 + rh * 0.25 : classic || L.pump ? 0.06 + rh * 0.66 : recTop - guardR * 0.95;
    const recF = -rl * 0.72, recB = rl * 0.28;
    const g = new Z.S.Group();
    const moving = {};
    // receiver: upper and lower halves with an ejection port and a charging handle
    if (handgun) {
      // Sculpted AAA handgun: stippled polymer lower frame with under-barrel Picatinny rail + beveled steel slide + recessed barrel hood + rear/front serrations!
      P('dark', box(rw * 0.96, rh * 0.42, rl * 0.98, 0, 0.06 + rh * 0.08, (recF + recB) / 2));
      for (let ri = 0; ri < 3; ri++) P('dark', box(rw * 0.78, 0.005, 0.008, 0, 0.06 - rh * 0.14, recF + 0.02 + ri * 0.015)); // dustcover picatinny slots
      P('metal', box(0.006, 0.012, 0.026, -rw * 0.51, 0.06 + rh * 0.24, recB - 0.055)); // slide stop lever
      P('metal', box(0.005, 0.010, 0.014, -rw * 0.51, 0.06 + rh * 0.10, recF + 0.06)); // takedown latch
      const slide = new Z.S.Group(); moving.slide = slide;
      const sg = [
        box(rw * 1.01, rh * 0.36, rl * 1.02, 0, 0.06 + rh * 0.46, (recF + recB) / 2),
        // Angled top slide bevel crown (catches crisp metallic specular highlights along BOTH edges!)
        box(rw * 0.76, rh * 0.15, rl * 1.01, 0, 0.06 + rh * 0.69, (recF + recB) / 2),
        box(rw * 0.18, rh * 0.16, rl * 1.01, -rw * 0.42, 0.06 + rh * 0.65, (recF + recB) / 2, 0, 0, -0.58),
        box(rw * 0.18, rh * 0.16, rl * 1.01, rw * 0.42, 0.06 + rh * 0.65, (recF + recB) / 2, 0, 0, 0.58),
      ];
      // Crisp rear + forward tactical grip serrations
      for (let i = 0; i < 6; i++) sg.push(box(rw * 1.05, rh * 0.32, 0.0036, 0, 0.06 + rh * 0.48, recB - 0.014 - i * 0.0085));
      for (let i = 0; i < 4; i++) sg.push(box(rw * 1.05, rh * 0.28, 0.0034, 0, 0.06 + rh * 0.48, recF + 0.020 + i * 0.0085));
      const slideMat = def.finish === 'polymer' || def.finish === 'tan' || def.finish === 'olive' ? metal : fin;
      const sm = new Z.S.Mesh(Z.Geo.merge(sg.map(x => (x.index ? x.toNonIndexed() : x))), slideMat);
      sm.castShadow = true; slide.add(sm);
      // Brushed chrome barrel hood visible inside recessed ejection port
      const hood = new Z.S.Mesh(box(rw * 0.62, rh * 0.18, rl * 0.22, rw * 0.18, 0.06 + rh * 0.66, (recF + recB) * 0.5 + 0.005), boltSteelMat());
      slide.add(hood);
      const extBar = new Z.S.Mesh(box(0.004, 0.007, 0.032, rw * 0.51, 0.06 + rh * 0.56, (recF + recB) * 0.5 + 0.03), dark);
      slide.add(extBar);
      g.add(slide);
      P('dark', box(rw * 0.3, 0.008, rl * 0.12, 0, 0.06 + rh * 0.3, recF + 0.03));
    } else {
      const yM = 0.06 + rh * 0.48, mz = recF * 0.45, uF = classic || L.bow ? recF : Math.max(recF, mz - 0.050), pm = accentPolymer ? 'metal' : 'main';
      if (classic) { // one block of steel with a rounded back, thinning into the wrist of the stock
        P('metal', slab([[recF, 0.052, 0.004], [recF, recTop, 0.012], [recB - 0.05, recTop, 0.02], [recB + 0.012, 0.06 + rh * 0.62, 0.012], [recB + 0.004, 0.050, 0.008], [recB - 0.06, 0.044, 0.01]], rw * 0.92, 0.0055));
        P('metal', slab([[recF + 0.03, 0.06 + rh * 0.12], [recF + 0.03, 0.06 + rh * 0.42], [recB - 0.05, 0.06 + rh * 0.42], [recB - 0.05, 0.06 + rh * 0.12]], rw * 0.96, 0.001)); // the flat of the side plate
        for (const [z, y] of [[recB - 0.03, 0.06 + rh * 0.3], [recF + 0.045, 0.06 + rh * 0.2], [recB - 0.075, 0.056]]) P('dark', Z.Geo.cylinder(0.0036, 0.0036, rw * 0.985, 14).rotateZ(Math.PI / 2).translate(0, y, z)); // screws
      } else {
        // upper: flat-topped, sloped at the back, with a raised rib over the bolt, forward assist and case deflector
        P(pm, slab([[uF, yM - 0.001], [uF, recTop, 0.004], [recB - 0.012, recTop, 0.006], [recB, recTop - 0.014, 0.005], [recB, yM - 0.001]], rw * 0.80, 0.0055));
        P(pm, slab([[uF + 0.012, 0.06 + rh * 0.56, 0.004], [uF + 0.02, 0.06 + rh * 0.80, 0.006], [recB - 0.02, 0.06 + rh * 0.80, 0.006], [recB - 0.012, 0.06 + rh * 0.56, 0.004]], rw * 0.92, 0.003));
        P('dark', Z.Geo.cylinder(0.0062, 0.0068, 0.026, 14).rotateX(Math.PI / 2).rotateY(0.45).translate(rw * 0.50, 0.06 + rh * 0.70, recB - 0.035)); P('metal', Z.Geo.cylinder(0.0052, 0.0052, 0.005, 14).rotateX(Math.PI / 2).rotateY(0.45).translate(rw * 0.57, 0.06 + rh * 0.70, recB - 0.022));
        // lower: magazine well with a flared mouth, trigger housing, and the step up to the stock
        P('main', slab([[recB, yM, 0.002], [recB, 0.06 + rh * 0.18, 0.008], [recB - 0.028, 0.052, 0.010], [mz + 0.043, 0.049, 0.010], [mz + 0.036, 0.06 - rh * 0.30, 0.004], [mz - 0.034, 0.06 - rh * 0.38, 0.004], [mz - 0.042, 0.06 + rh * 0.10, 0.010], [mz - 0.046, yM, 0.002]], rw * 0.76, 0.0045));
        P('main', slab([[mz + 0.040, 0.06 - rh * 0.14, 0.003], [mz + 0.038, 0.06 - rh * 0.32, 0.003], [mz - 0.036, 0.06 - rh * 0.40, 0.003], [mz - 0.039, 0.06 - rh * 0.20, 0.003]], rw * 0.87, 0.003));
        for (let i = 0; i < 5; i++) P('dark', box(rw * 0.79, 0.0022, 0.0035, 0, 0.06 - rh * 0.16 + i * 0.0085, mz - 0.0385)); // grip lines at the front of the well
        P('dark', box(0.0022, rh * 0.19, 0.058, rw * 0.455, 0.06 + rh * 0.68, recF * 0.25)); // ejection port
        P('dark', box(0.0030, 0.0035, 0.060, rw * 0.462, 0.06 + rh * 0.565, recF * 0.25)); // its hinge
        P('dark', Z.Geo.cylinder(0.0052, 0.0052, rw * 0.84, 16).rotateZ(Math.PI / 2).translate(0, 0.06 + rh * 0.36, recB - 0.052)); P('dark', box(0.0030, 0.0045, 0.022, -rw * 0.43, 0.06 + rh * 0.36, recB - 0.060, 0.35)); // selector
        for (const [z, y, r] of [[recB - 0.014, 0.06 + rh * 0.36, 0.0034], [mz - 0.034, 0.06 + rh * 0.34, 0.0034], [recB - 0.080, 0.06 + rh * 0.16, 0.0024], [recB - 0.055, 0.06 + rh * 0.12, 0.0024]]) P('metal', Z.Geo.cylinder(r, r, rw * 0.795, 12).rotateZ(Math.PI / 2).translate(0, y, z)); // pins
        P('dark', box(rw * 0.90, 0.0085, 0.012, 0, 0.06 + rh * 0.24, mz + 0.030)); P('dark', slab([[mz + 0.052, 0.06 + rh * 0.34], [mz + 0.052, 0.06 + rh * 0.16], [mz + 0.040, 0.06 + rh * 0.10], [mz + 0.040, 0.06 + rh * 0.30]], 0.004, 0.001, -rw * 0.40)); // magazine catch, bolt release
      }
      // Reciprocating polished steel bolt carrier inside ejection port + chambered brass hint
      const carrier = new Z.S.Mesh(classic ? box(0.004, rh * 0.20, 0.055, rw * 0.452, 0.06 + rh * 0.68, recF * 0.25) : box(0.0016, rh * 0.15, 0.052, rw * 0.4625, 0.06 + rh * 0.68, recF * 0.25), boltSteelMat());
      g.add(carrier); moving.carrier = carrier;
      if (!classic) P(pm, slab([[recF * 0.25 + 0.034, 0.06 + rh * 0.55], [recF * 0.25 + 0.034, 0.06 + rh * 0.78], [recF * 0.25 + 0.052, 0.06 + rh * 0.72], [recF * 0.25 + 0.052, 0.06 + rh * 0.55]], 0.010, 0.002, rw * 0.46)); // case deflector
      if (!classic) { P('dark', slab([[recB - 0.03, recTop - 0.0035, 0.001], [recB - 0.03, recTop - 0.012, 0.001], [recB + 0.006, recTop - 0.012, 0.002], [recB + 0.006, recTop - 0.0035, 0.002]], 0.013, 0.001)); P('dark', box(0.040, 0.0075, 0.0085, 0, recTop - 0.008, recB + 0.0035)); P('dark', box(0.012, 0.009, 0.020, -0.017, recTop - 0.008, recB - 0.004)); } // charging handle
      // Picatinny top rail with crisp individual cross-slots
      const railEnd = classic || L.bow ? recF + rl * 0.35 : recF - (L.hand !== 'pistol' && L.barrel > 0.1 && !L.pump ? Math.min(L.barrel * 0.7, 0.3) - 0.012 : -0.01), rb0 = classic ? recB - 0.040 : recB, rn = Math.floor((rb0 - 0.014 - railEnd) / 0.0100);
      if (!classic || L.sight !== 'bead' && L.sight !== 'leaf') { for (let i = 0; i < rn; i++) P('dark', box(0.0212, 0.0058, 0.0055, 0, recTop + 0.0092, rb0 - 0.018 - i * 0.0100)); P('dark', box(0.0165, 0.0070, rb0 - 0.013 - railEnd, 0, recTop + 0.0030, (rb0 - 0.013 + railEnd) / 2)); }
    }
    const uFront = Math.max(recF, recF * 0.45 - 0.050);
    // barrel(s) + gas block / barrel nut detail
    const barrelLen = L.barrel, bR = L.tube || (def.cls === 'pump' || def.cls === 'breach' || def.cls === 'autoshot' ? 0.014 : def.cls === 'sniper' ? 0.011 : 0.009);
    const muzzleZ = recF - barrelLen;
    if (L.double) { P('metal', cyl(bR, bR, barrelLen + rl * 0.6, -bR * 1.05, boreY, recF + rl * 0.6)); P('metal', cyl(bR, bR, barrelLen + rl * 0.6, bR * 1.05, boreY, recF + rl * 0.6)); P('main', box(bR * 4.2, 0.012, barrelLen * 0.5, 0, boreY - bR - 0.004, recF - 0.02 - barrelLen * 0.25)); }
    else if (!L.bow) {
      P('metal', cyl(bR, bR * 0.94, barrelLen + 0.02, 0, boreY, recF + 0.02, 16));
      if (barrelLen > 0.18 && !handgun) {
        P('dark', cyl(bR * 1.65, bR * 1.55, 0.028, 0, boreY, uFront + 0.005, 20)); // barrel nut collar
        P('dark', box(bR * 2.2, bR * 2.8, 0.026, 0, boreY + bR * 0.55, recF - barrelLen * 0.68)); // low-profile gas block
        P('metal', cyl(0.0032, 0.0032, barrelLen * 0.66, 0, boreY + bR * 1.45, recF, 6)); // stainless gas tube
      }
    }
    // handguard / fore-end
    if (!L.bow && barrelLen > 0.1 && L.hand !== 'pistol') {
      const hgL = Math.min(barrelLen * 0.7, 0.3);
      const hm = L.handguard === 'wood' ? 'main' : accentPolymer && def.finish !== 'wood' ? 'dark' : 'main';
      if (L.pump) { const pump = new Z.S.Group(); moving.pump = pump; const pg = new Z.S.Mesh(cyl(bR * 2.3, bR * 2.3, hgL * 0.6, 0, boreY - bR * 1.6, 0), def.finish === 'chrome' ? dark : fin); pg.position.z = recF - 0.04; pump.add(pg); for (let i = 0; i < 6; i++) { const rg = new Z.S.Mesh(cyl(bR * 2.45, bR * 2.45, 0.006, 0, boreY - bR * 1.6, recF - 0.06 - i * hgL * 0.09), dark); pump.add(rg); } g.add(pump); }
      else if (L.handguard === 'wood' || def.finish === 'wood') { const g0 = recF + 0.004, g1 = recF - hgL; P('main', slab([[g0, boreY + 0.004, 0.006], [g0, boreY - rh * 0.40, 0.010], [g0 - hgL * 0.5, boreY - rh * 0.46, 0.05], [g1, boreY - rh * 0.26, 0.012], [g1, boreY + 0.002, 0.006]], Math.max(0.036, rw * 1.02), 0.0125)); P('metal', cyl(bR * 1.9, bR * 1.9, 0.010, 0, boreY, g1 + 0.004)); P('metal', slab([[g1 + 0.004, boreY + 0.006], [g1 + 0.004, boreY - rh * 0.28], [g1 - 0.006, boreY - rh * 0.26], [g1 - 0.006, boreY + 0.006]], Math.max(0.030, rw * 0.9), 0.004)); }
      else { // a slim eight-sided guard with rows of slots, running from the receiver out over the barrel
        const h0 = uFront, h1 = recF - hgL, len = h0 - h1, Rg = guardR, yg = boreY; P(hm, octo(Rg, len, yg, h0)); P('dark', octo(Rg * 0.90, 0.004, yg, h1)); P('metal', octo(Rg * 1.03, 0.012, yg, h0 + 0.004));
        const n = Math.max(1, Math.floor((len - 0.03) / 0.044)), ap = Rg * 0.9239; for (let i = 0; i < n; i++) { const z = h0 - 0.034 - i * 0.044; for (const s of [-1, 1]) { P('dark', box(0.0012, 0.0078, 0.032, s * ap, yg, z)); P('dark', box(0.0078, 0.0012, 0.032, s * ap * 0.7071, yg - ap * 0.7071, z, 0, 0, s * Math.PI / 4)); } P('dark', box(0.0078, 0.0012, 0.032, 0, yg - ap, z)); }
        for (const s of [-1, 1]) P('metal', Z.Geo.cylinder(0.003, 0.003, 0.0025, 12).rotateZ(Math.PI / 2).translate(s * ap, yg, h0 - 0.010));
      }
      if (L.mag === 'tube') P('metal', cyl(bR * 0.85, bR * 0.85, barrelLen * 0.8, 0, boreY - bR * 2.2, recF));
    }
    // crossbow limbs and string
    if (L.bow) {
      P('main', box(rw * 1.2, rh * 0.5, 0.4, 0, boreY, recF - 0.2));
      for (const s of [-1, 1]) { P('dark', box(0.32, 0.02, 0.03, s * 0.16, boreY + 0.01, recF - 0.38, 0, s * 0.35, 0)); P('metal', cyl(0.015, 0.015, 0.03, s * 0.31, boreY + 0.01, recF - 0.3)); }
      const str = new Z.S.Group(); moving.string = str;
      for (const s of [-1, 1]) { const sg = new Z.S.Mesh(box(0.003, 0.003, 0.36, s * 0.155, boreY + 0.015, recF - 0.3, 0, -s * 1.08, 0), glowMat(0x222222)); str.add(sg); }
      g.add(str);
      const boltM = new Z.S.Mesh(cyl(0.005, 0.005, 0.42, 0, boreY + 0.02, recF + 0.02, 6), metal); g.add(boltM); moving.arrow = boltM;
    }
    // stock
    const sY = 0.06 + rh * 0.35;
    const pad = (z, y0, y1, w) => { P('dark', slab([[z, y1, 0.004], [z + 0.014, y1 - 0.004, 0.006], [z + 0.012, (y0 + y1) / 2, 0.03], [z + 0.014, y0 + 0.004, 0.006], [z, y0, 0.004]], w, 0.005)); for (let i = 0; i < 6; i++) P('dark', box(w * 0.86, 0.0022, 0.004, 0, y0 + (y1 - y0) * (0.16 + i * 0.135), z + 0.0125)); };
    const tubeS = (len) => { P('dark', cyl(0.0150, 0.0150, len, 0, sY + 0.004, recB + len)); P('dark', cyl(0.0185, 0.0185, 0.010, 0, sY + 0.004, recB + 0.012)); }, sk = accentPolymer ? 'dark' : 'main';
    switch (L.stock) {
      case 'fixed': // a sliding carbine stock on its tube
        tubeS(0.17); P(sk, slab([[recB + 0.062, sY + 0.024, 0.008], [recB + 0.236, sY + 0.026, 0.006], [recB + 0.240, sY - 0.088, 0.008], [recB + 0.212, sY - 0.090, 0.010], [recB + 0.158, sY - 0.034, 0.030], [recB + 0.070, sY - 0.020, 0.010]], 0.036, 0.0075));
        for (const s of [-1, 1]) { P('dark', slab([[recB + 0.180, sY - 0.018, 0.004], [recB + 0.222, sY - 0.018, 0.004], [recB + 0.222, sY - 0.066, 0.006]], 0.0016, 0.0004, s * 0.0180)); P(sk, slab([[recB + 0.095, sY + 0.012], [recB + 0.225, sY + 0.012], [recB + 0.225, sY + 0.002], [recB + 0.095, sY + 0.002]], 0.004, 0.0015, s * 0.0185)); }
        P('dark', slab([[recB + 0.082, sY - 0.018], [recB + 0.140, sY - 0.030], [recB + 0.142, sY - 0.036], [recB + 0.084, sY - 0.026]], 0.016, 0.002)); pad(recB + 0.239, sY - 0.090, sY + 0.026, 0.034); break;
      case 'skeleton': tubeS(0.11); P('dark', slab([[recB + 0.02, sY + 0.018, 0.006], [recB + 0.245, sY + 0.022, 0.006], [recB + 0.248, sY - 0.002, 0.006], [recB + 0.02, sY - 0.004, 0.006]], 0.026, 0.005)); P('dark', slab([[recB + 0.05, sY - 0.002, 0.004], [recB + 0.075, sY - 0.002, 0.004], [recB + 0.246, sY - 0.074, 0.006], [recB + 0.246, sY - 0.092, 0.006], [recB + 0.225, sY - 0.090, 0.006]], 0.018, 0.004)); pad(recB + 0.244, sY - 0.094, sY + 0.024, 0.032); break;
      case 'fold': for (const s of [-1, 1]) { P('metal', cyl(0.0042, 0.0042, 0.25, s * rw * 0.36, sY + 0.014, recB + 0.25)); P('metal', cyl(0.0042, 0.0042, 0.235, s * rw * 0.36, sY - 0.020, recB + 0.235)); } P('dark', slab([[recB - 0.002, sY + 0.026, 0.004], [recB + 0.020, sY + 0.022, 0.004], [recB + 0.020, sY - 0.030, 0.004], [recB - 0.002, sY - 0.034, 0.004]], rw * 0.94, 0.003)); P('dark', slab([[recB + 0.225, sY + 0.026, 0.006], [recB + 0.240, sY + 0.026, 0.004], [recB + 0.240, sY - 0.070, 0.006], [recB + 0.222, sY - 0.070, 0.006]], rw * 0.94, 0.003)); pad(recB + 0.239, sY - 0.070, sY + 0.026, rw * 0.9); break;
      case 'wire': P('metal', cyl(0.0036, 0.0036, 0.18, 0, sY + rh * 0.2, recB + 0.18)); P('metal', cyl(0.0036, 0.0036, 0.16, 0, sY - rh * 0.3, recB + 0.16)); P('metal', slab([[recB + 0.170, sY + rh * 0.26], [recB + 0.180, sY + rh * 0.26], [recB + 0.180, sY - rh * 0.62], [recB + 0.170, sY - rh * 0.62]], 0.022, 0.003)); break;
      case 'wood': P('main', slab([[recB - 0.014, 0.06 + rh * 0.60, 0.010], [recB + 0.040, 0.06 + rh * 0.36, 0.030], [recB + 0.100, 0.06 + rh * 0.52, 0.030], [recB + 0.305, 0.06 + rh * 0.34, 0.008], [recB + 0.302, -0.060, 0.010], [recB + 0.270, -0.062, 0.020], [recB + 0.105, 0.006, 0.040], [recB + 0.040, 0.020, 0.030], [recB - 0.020, 0.046, 0.010]], 0.040, 0.0150)); pad(recB + 0.301, -0.062, 0.06 + rh * 0.35, 0.036); break;
      case 'precision': P(sk, slab([[recB - 0.004, sY + 0.018, 0.004], [recB + 0.292, sY + 0.020, 0.006], [recB + 0.294, sY - 0.098, 0.010], [recB + 0.245, sY - 0.102, 0.014], [recB + 0.215, sY - 0.056, 0.020], [recB + 0.110, sY - 0.030, 0.030], [recB - 0.004, sY - 0.026, 0.006]], 0.040, 0.0095)); P('dark', slab([[recB + 0.085, sY + 0.018, 0.004], [recB + 0.095, sY + 0.040, 0.008], [recB + 0.225, sY + 0.040, 0.008], [recB + 0.235, sY + 0.018, 0.004]], 0.034, 0.0100)); for (const z of [0.115, 0.205]) P('metal', Z.Geo.cylinder(0.0045, 0.0045, 0.043, 14).rotateZ(Math.PI / 2).translate(0, sY + 0.004, recB + z)); pad(recB + 0.293, sY - 0.102, sY + 0.021, 0.038); break;
    }
    // pistol grip + trigger guard + trigger
    if (L.grip === 'pistol') { const w = handgun ? rw * 0.90 : 0.0285, k = accentPolymer ? 'dark' : 'main'; P(k, slab([[recB - 0.056, 0.058, 0.004], [recB - 0.012, 0.058, 0.004], [recB + 0.006, 0.040, 0.012], [recB + 0.004, 0.020, 0.020], [recB + 0.020, -0.044, 0.010], [recB + 0.016, -0.056, 0.004], [recB - 0.026, -0.056, 0.004], [recB - 0.031, -0.030, 0.020], [recB - 0.042, 0.010, 0.020], [recB - 0.050, 0.038, 0.010]], w, 0.0085));
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) P('dark', box(0.0012, 0.0030, 0.026, s * w * 0.495, 0.018 - i * 0.0078, recB - 0.024 + i * 0.0026, 0.30)); P('dark', slab([[recB + 0.018, -0.052], [recB + 0.018, -0.0595], [recB - 0.027, -0.0595], [recB - 0.027, -0.052]], w * 0.98, 0.002)); }
    else if (L.grip === 'revolver') { P('main', slab([[recB - 0.050, 0.056, 0.006], [recB - 0.004, 0.064, 0.012], [recB + 0.010, 0.040, 0.012], [recB + 0.004, 0.016, 0.020], [recB + 0.034, -0.044, 0.012], [recB + 0.022, -0.056, 0.008], [recB - 0.012, -0.054, 0.008], [recB - 0.026, -0.010, 0.020], [recB - 0.040, 0.030, 0.010]], rw * 0.92, 0.0125)); P('metal', Z.Geo.cylinder(0.004, 0.004, rw * 0.95, 14).rotateZ(Math.PI / 2).translate(0, 0.002, recB - 0.004)); }
    else if (!classic) P('main', slab([[recB - 0.040, 0.060], [recB + 0.02, 0.060], [recB + 0.045, 0.004, 0.012], [recB + 0.010, -0.004, 0.012], [recB - 0.030, 0.040, 0.012]], 0.030, 0.009));
    { const z0 = recB - 0.050, z1 = recB - 0.118, y0 = classic ? 0.046 : 0.050; for (const q of [[[z1, y0 + 0.004], [z1 + 0.003, y0 + 0.004], [z1 + 0.014, 0.0205], [z1 + 0.012, 0.0175]], [[z1 + 0.011, 0.0208], [z0 - 0.004, 0.0188], [z0 - 0.004, 0.0158], [z1 + 0.011, 0.0175]], [[z0 - 0.007, 0.0188], [z0 + 0.010, 0.034], [z0 + 0.013, 0.031], [z0 - 0.006, 0.0158]]]) P(classic || handgun ? 'metal' : 'dark', slab(q, 0.0115, 0.0010, 0, 0.0008)); }
    P('metal', slab([[recB - 0.078, 0.056, 0.001], [recB - 0.071, 0.056, 0.001], [recB - 0.073, 0.040, 0.010], [recB - 0.078, 0.0265, 0.002], [recB - 0.082, 0.0275, 0.002], [recB - 0.0785, 0.041, 0.010]], 0.0065, 0.0016)); // trigger
    // magazine
    const magG = new Z.S.Group(); moving.mag = magG;
    const magZ = L.hand === 'pistol' && L.grip !== 'revolver' && L.stock === 'none' ? recB - 0.03 : recF * 0.45;
    let magMesh = null;
    // a magazine: at(i) gives middle z, height and half depth from the top (0) to the floor plate (1); pressed ribs run round it
    const magOf = (at, w, n, mat) => {
      const F0 = [], B0 = []; for (let i = 0; i <= 8; i++) { const [z, y, h] = at(i / 8), [z2, y2] = at(Math.min(1, i / 8 + 0.02)), [z1, y1] = at(Math.max(0, i / 8 - 0.02)), a = Math.atan2(z2 - z1, y1 - y2); F0.push([z - h * Math.cos(a), y - h * Math.sin(a), 0.002]); B0.push([z + h * Math.cos(a), y + h * Math.sin(a), 0.002]); }
      const gs = [slab(F0.concat(B0.slice().reverse()), w, 0.0035)]; const tilt = (i) => { const [z2, y2] = at(Math.min(1, i + 0.02)), [z1, y1] = at(Math.max(0, i - 0.02)); return Math.atan2(z2 - z1, y1 - y2); };
      for (let i = 0; i < n; i++) { const q = 0.36 + 0.56 * i / Math.max(1, n - 1), [z, y, h] = at(q); gs.push(box(w * 1.045, 0.0030, h * 1.5, 0, y, z, -tilt(q))); } { const [z, y, h] = at(1); gs.push(box(w * 1.14, 0.0085, h * 2.12, 0, y, z, -tilt(1))); }
      const list = gs.map(x => worn(bevel(x.index ? x.toNonIndexed() : x), 0.5)); for (const x of list) for (const a of Object.keys(x.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) x.deleteAttribute(a); return new Z.S.Mesh(Z.Geo.merge(list), mat);
    };
    switch (L.mag) {
      case 'pistol': magMesh = new Z.S.Mesh(box(rw * 0.7, 0.1, 0.03, 0, -0.01, magZ, 0.32), dark); magMesh.position.set(0, 0, 0); break;
      case 'stick': magMesh = magOf((i) => [magZ + i * i * 0.012 - 0.002, 0.058 - i * 0.172, 0.0165], 0.0215, 8, dark); break;
      case 'curved': magMesh = magOf((i) => [magZ - i * i * 0.040 - i * 0.004, 0.060 - i * 0.186, 0.0300 - i * 0.0010], 0.0235, 10, def.finish === 'wood' ? metal : dark); break;
      case 'box': magMesh = magOf((i) => [magZ - i * 0.010, 0.058 - i * 0.118, 0.0350], 0.0260, 6, dark); break;
      case 'drum': { const dg = Z.Geo.cylinder(0.075, 0.075, rw * 1.6, 18); dg.rotateZ(Math.PI / 2); dg.translate(0, -0.06, magZ); magMesh = new Z.S.Mesh(dg, dark); break; }
      case 'belt': { const bx = new Z.S.Mesh(box(rw * 1.3, 0.12, 0.12, -rw * 0.6, -0.01, magZ + 0.02), def.finish === 'olive' ? fin : dark); magG.add(bx); const bl = []; for (let i = 0; i < 7; i++) bl.push(cyl(0.005, 0.005, 0.05, -rw * 0.1 + i * 0.006, boreY + 0.02, magZ + 0.05 - i * 0.012, 6).toNonIndexed()); magMesh = new Z.S.Mesh(Z.Geo.merge(bl), brassMat()); break; }
      case 'cylinder': { const cg = Z.Geo.cylinder(rh * 0.42, rh * 0.42, rl * 0.42, 6); cg.rotateX(Math.PI / 2); cg.translate(0, boreY - 0.005, recF * 0.25); magMesh = new Z.S.Mesh(cg, def.cls === 'launcher' ? dark : metal); break; }
      case 'tube': case 'none': default: magMesh = null;
    }
    if (magMesh) { magMesh.castShadow = true; magG.add(magMesh); }
    g.add(magG);
    // sights. Every gun gets a complete sight picture on one straight line (sightY) along the bore axis:
    // irons (rear notch + front post with dots), bead and rib, rear leaf, or an optic seated on the rail.
    // ads.z is where the eye sits for that sight (gun space), so the viewmodel can put the line on the camera axis.
    const optic = L.sight === 'dot' || L.sight === 'holo' || L.sight === 'scope' || L.sight === 'scopeShort';
    const railTop = handgun ? recTop : recTop + 0.012;
    const bt = boreY + bR;
    let sightY, scope = null, adsZ, aimZ;
    const sZ = Math.min(recF * 0.15, recB - 0.12);
    const tagged = (geo, mat, tag) => { const m = new Z.S.Mesh(geo, mat); m.userData.sight = tag; m.castShadow = true; g.add(m); return m; };
    if (!optic) {
      const kind = L.sight === 'bead' ? 'bead' : L.sight === 'leaf' ? 'leaf' : 'iron';
      const H = handgun ? 0.0065 : kind === 'bead' ? 0.005 : kind === 'leaf' ? 0.02 : 0.016;
      const lineY = railTop + H;
      const rearZ = handgun ? recB - 0.012 : kind === 'leaf' ? recB - rl * 0.35 : classic ? recB - 0.062 : recB - 0.035, noRail = classic && kind !== 'iron', foot = noRail ? recTop - 0.004 : railTop;
      const frontZ = handgun && L.grip !== 'revolver' ? recF + 0.009 : muzzleZ + (L.muzzle ? 0.035 : 0.022);
      // rear: base block, two ears and a U notch the line runs through
      const nb = lineY - (handgun ? 0.0028 : 0.0035), earTop = lineY + (handgun ? 0.0022 : 0.0035), gap = handgun ? 0.0032 : 0.0036, ew = handgun ? 0.0065 : 0.008;
      const rd = kind === 'leaf' ? 0.004 : handgun ? 0.007 : 0.01;
      if (nb - foot > 0.0005) P('dark', box(gap * 2 + ew * 2, nb - foot, rd, 0, (nb + foot) / 2, rearZ));
      if (noRail) P('dark', slab([[rearZ - 0.021, recTop - 0.003], [rearZ - 0.019, recTop + 0.0035, 0.002], [rearZ + 0.010, recTop + 0.0035, 0.002], [rearZ + 0.012, recTop - 0.003]], gap * 2 + ew * 2 - 0.002, 0.001)); // the base it is screwed down on
      for (const sx of [-1, 1]) P('dark', box(ew, earTop - nb, rd, sx * (gap + ew / 2), (earTop + nb) / 2, rearZ));
      if (!handgun && kind === 'iron') for (const sx of [-1, 1]) P('dark', box(0.003, earTop - nb + 0.004, rd, sx * (gap + ew + 0.002), (earTop + nb + 0.004) / 2, rearZ)); // protective wings
      if (kind !== 'bead') for (const sx of [-1, 1]) tagged(Z.Geo.circle(0.00145, 10).translate(sx * (gap + ew / 2), lineY - 0.0007, rearZ + rd / 2 + 0.0004), glowMat(0x28ff5c), 'rearDot');
      // front: tower from the barrel (or slide) up to a thin post; the post tip is the aim point
      const postTip = lineY + 0.0012;
      if (kind === 'bead') {
        // vent rib along the barrel at line height, brass bead at the muzzle end
        const ribY = lineY - 0.0035, ribL = Math.max(0.05, recF - frontZ);
        P('metal', box(0.008, 0.003, ribL, 0, ribY, frontZ + ribL / 2));
        for (let i = 0; i < 6; i++) P('metal', box(0.005, Math.max(0.002, ribY - bt), 0.008, 0, (ribY + bt) / 2, frontZ + (i + 0.5) * ribL / 6));
        tagged(Z.Geo.sphere(0.0034, 10, 8).translate(0, lineY - 0.001, frontZ), brassMat(), 'front');
        tagged(Z.Geo.sphere(0.0018, 8, 6).translate(0, ribY + 0.002, frontZ + ribL * 0.5), metalMat(), 'mid');
        sightY = lineY + 0.0008; aimZ = frontZ;
      } else {
        const towerTop = lineY - 0.004, base = handgun && L.grip !== 'revolver' ? recTop : bt - 0.003;
        if (towerTop - base > 0.001) {
          P('dark', box(0.011, towerTop - base, 0.012, 0, (towerTop + base) / 2, frontZ));
          if (!handgun) for (const sx of [-1, 1]) P('dark', box(0.0025, lineY + 0.003 - towerTop, 0.01, sx * 0.0068, (lineY + 0.003 + towerTop) / 2, frontZ)); // hooded ears
        }
        tagged(box(handgun ? 0.0032 : 0.0028, postTip - towerTop, 0.004, 0, (postTip + towerTop) / 2, frontZ), dark, 'front');
        tagged(Z.Geo.circle(0.00155, 10).translate(0, lineY - 0.0003, frontZ + 0.0022), glowMat(0xff7c18), 'frontDot');
        sightY = lineY + 0.0006; aimZ = frontZ;
      }
      adsZ = rearZ + (handgun ? 0.34 : kind === 'leaf' ? 0.3 : classic ? 0.227 : 0.2);
    } else {
      // rail mount under every optic
      const mL = L.sight === 'scope' ? 0.16 : 0.06;
      P('dark', box(0.024, 0.008, mL, 0, railTop + 0.004, sZ));
      if (L.sight === 'dot') {
        const cy = railTop + 0.008 + 0.019;
        P('dark', box(0.026, 0.008, 0.05, 0, railTop + 0.012, sZ));
        const ring = Z.Geo.torus(0.016, 0.0035, 8, 20); ring.translate(0, cy, sZ); P('dark', ring);
        const hood = Z.Geo.cylinder(0.0175, 0.0175, 0.022, 20, 1, true); hood.rotateX(Math.PI / 2); hood.translate(0, cy, sZ + 0.011); P('dark', hood);
        tagged(Z.Geo.circle(0.0148, 20).translate(0, cy, sZ - 0.0005), glassMat(), 'lens').renderOrder = 3;
        tagged(Z.Geo.circle(0.00085, 10).translate(0, cy, sZ + 0.0005), glowMat(0xff2a2a), 'reticle').renderOrder = 4;
        sightY = cy; aimZ = sZ; adsZ = sZ + (handgun ? 0.34 : 0.22);
      } else if (L.sight === 'holo') {
        const cy = railTop + 0.012 + 0.017;
        P('dark', box(0.044, 0.012, 0.075, 0, railTop + 0.012, sZ + 0.005));
        for (const sx of [-1, 1]) P('dark', box(0.0045, 0.038, 0.055, sx * 0.0215, cy, sZ));
        P('dark', box(0.048, 0.0045, 0.055, 0, cy + 0.0195, sZ));
        tagged(Z.Geo.plane(0.038, 0.034).translate(0, cy, sZ - 0.012), glassMat(), 'lens').renderOrder = 3;
        tagged(Z.Geo.ring(0.0032, 0.0040, 24).translate(0, cy, sZ - 0.0115), glowMat(0xff3322), 'reticle').renderOrder = 4;
        tagged(Z.Geo.circle(0.0006, 8).translate(0, cy, sZ - 0.0114), glowMat(0xff3322), 'reticle').renderOrder = 4;
        sightY = cy; aimZ = sZ; adsZ = sZ + (handgun ? 0.36 : 0.24);
      } else {
        const long = L.sight === 'scope', len = long ? 0.3 : 0.2, rr = long ? 0.019 : 0.016, ob = rr * (long ? 1.55 : 1.35);
        const cy = railTop + 0.008 + ob + 0.004;
        // rings, tube, objective bell, turrets, eyepiece
        for (const zz of [sZ - len * 0.22, sZ + len * 0.22]) { P('dark', box(0.014, cy - railTop - rr, 0.016, 0, (cy - rr + railTop) / 2, zz)); const rg = Z.Geo.torus(rr + 0.002, 0.0025, 6, 18); rg.translate(0, cy, zz); P('dark', rg); }
        P('dark', cyl(rr, rr, len, 0, cy, sZ + len / 2, 20));
        P('dark', cyl(ob, rr, 0.06, 0, cy, sZ - len / 2 + 0.06, 20));
        P('dark', cyl(rr * 1.3, rr * 1.3, 0.05, 0, cy, sZ + len / 2 + 0.05, 20));
        P('dark', cyl(0.008, 0.008, 0.016, 0, cy + rr + 0.008, sZ + 0.008).rotateX(0)); P('dark', box(0.016, 0.016, 0.016, 0, cy + rr + 0.004, sZ));
        P('dark', box(0.016, 0.016, 0.016, rr + 0.004, cy, sZ));
        tagged(Z.Geo.circle(ob * 0.92, 20).translate(0, cy, sZ - len / 2 - 0.001).rotateY(0), glassMat(), 'objective');
        // the eyepiece lens shows the magnified picture (filled by a render-to-texture camera in game.js)
        const ocZ = sZ + len / 2 + 0.05 + 0.001, ocR = rr * 1.18;
        const oc = tagged(Z.Geo.circle(ocR, 32).translate(0, cy, ocZ), new THREE.MeshBasicMaterial({ color: 0x050607, toneMapped: false }), 'ocular');
        oc.renderOrder = 3;
        sightY = cy; aimZ = ocZ; adsZ = ocZ + (long ? 0.085 : 0.08);
        scope = { zoom: def.zoom || (long ? 6 : 2.5), ocular: oc, ocR, ocZ };
      }
    }
    // Pass 27: Rail-mounted tactical LED flashlight housing (lens lights up when [L] Flashlight is ON!)
    if (!L.bow) {
      const flX = handgun ? 0 : -rw * 0.66;
      const flY = handgun ? 0.06 - rh * 0.24 : boreY - 0.006;
      const flZ = handgun ? recF + 0.045 : Math.max(recF - 0.12, muzzleZ + 0.07);
      P('dark', cyl(0.009, 0.010, 0.058, flX, flY, flZ + 0.02, 10));
      P('metal', cyl(0.011, 0.010, 0.014, flX, flY, flZ - 0.036, 10)); // crenellated bezel
      const flLens = new Z.S.Mesh(Z.Geo.circle(0.0085, 10).rotateY(Math.PI).translate(flX, flY, flZ - 0.051), flashLensOffMat());
      g.add(flLens); moving.flLens = flLens;
    }
    // muzzle devices (with suppressor baffle rings & flash-hider prongs)
    switch (L.muzzle) {
      case 'can':
        P('dark', cyl(bR * 2.5, bR * 2.5, 0.165, 0, boreY, muzzleZ + 0.01, 16));
        for (let i = 0; i < 4; i++) P('metal', cyl(bR * 2.65, bR * 2.65, 0.008, 0, boreY, muzzleZ - 0.02 - i * 0.036, 14));
        break;
      case 'brake':
        P('metal', cyl(bR * 1.9, bR * 1.9, 0.065, 0, boreY, muzzleZ + 0.005, 12));
        for (const s of [-1, 1]) for (let k = 0; k < 2; k++) P('dark', box(0.005, bR * 1.5, 0.011, s * bR * 1.95, boreY, muzzleZ - 0.016 - k * 0.022));
        break;
      case 'comp': P('metal', cyl(bR * 1.55, bR * 1.55, 0.034, 0, boreY, muzzleZ + 0.005, 12)); break;
      default:
        if (!L.double && !L.bow && barrelLen > 0.1) {
          P('metal', cyl(bR * 1.35, bR * 1.35, 0.036, 0, boreY, muzzleZ + 0.01, 10));
          for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; P('dark', box(0.003, 0.005, 0.02, Math.cos(a) * bR * 1.3, boreY + Math.sin(a) * bR * 1.3, muzzleZ - 0.018)); }
        }
    }
    const muzzleEnd = muzzleZ - (L.muzzle === 'can' ? 0.15 : L.muzzle === 'brake' ? 0.055 : 0.01);
    // bipod, bolt handle, lever, hammer
    if (L.fgrip === 'vertical') { const gy = boreY - bR - 0.055, gz = Math.max(recF - 0.12, muzzleZ + 0.1); P('dark', Z.Geo.lathe([[0.0005, -0.050], [0.0150, -0.050], [0.0178, -0.044], [0.0180, -0.036], [0.0160, -0.022], [0.0172, -0.008], [0.0162, 0.006], [0.0175, 0.022], [0.0190, 0.040], [0.0190, 0.046]], 20).translate(0, gy, gz)); for (let i = 0; i < 5; i++) P('dark', Z.Geo.torus(0.0168, 0.0012, 6, 20).rotateX(Math.PI / 2).translate(0, gy - 0.030 + i * 0.012, gz)); }
    if (L.fgrip === 'angled') { P('dark', box(0.022, 0.035, 0.07, 0, boreY - bR - 0.025, Math.max(recF - 0.1, muzzleZ + 0.1), 0.5)); }
    if (L.laser) {
      const lz = Math.max(recF - 0.06, muzzleZ + 0.06), lx = 0.024;
      P('dark', box(0.016, 0.022, 0.06, lx, boreY - 0.004, lz));
      const beamMat = new THREE.MeshBasicMaterial({ color: L.laser === 'green' ? 0x30ff60 : 0xff2020, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const beam = new Z.S.Mesh(Z.Geo.cylinder(0.0012, 0.0012, 6, 4, 1, true).rotateX(Math.PI / 2).translate(lx, boreY - 0.004, lz - 0.03 - 3), beamMat);
      beam.userData.laser = true; g.add(beam);
      const dotM = new Z.S.Mesh(Z.Geo.sphere(0.0035, 6, 4).translate(lx, boreY - 0.004, lz - 0.031), new THREE.MeshBasicMaterial({ color: L.laser === 'green' ? 0x60ff80 : 0xff4040, toneMapped: false }));
      g.add(dotM);
    }
    if (L.bipod) for (const s of [-1, 1]) P('metal', box(0.008, 0.008, 0.2, s * 0.02, boreY - bR - 0.006, muzzleZ + 0.18, -0.12, s * 0.1));
    if (L.bolt) { const bolt = new Z.S.Group(); moving.bolt = bolt; const bh = new Z.S.Mesh(box(0.06, 0.008, 0.008, 0.04, boreY + 0.01, recB - 0.08), metal); const knob = new Z.S.Mesh(Z.Geo.sphere(0.011, 10, 8).translate(0.075, boreY + 0.01, recB - 0.08), metal); bolt.add(bh, knob); bolt.userData.pivot = new Z.M.Vector3(0, boreY, recB - 0.08); g.add(bolt); }
    if (L.lever) { const lev = new Z.S.Group(); moving.lever = lev; const lg = new Z.S.Mesh(Z.Geo.torus(0.035, 0.005, 4, 12, Math.PI * 1.4).rotateY(Math.PI / 2).translate(0, -0.02, recB - 0.06), metal); lev.add(lg); g.add(lev); }
    if (L.grip === 'revolver') P('metal', box(0.006, 0.016, 0.012, 0, recTop - 0.011, recB + 0.004, -0.4)); // hammer spur sits under the sight line
    // merge static parts per material
    const matFor = { main: fin, metal, dark, brass: brassMat(), glass: glassMat() };
    for (const k of Object.keys(parts)) if (parts[k].length) {
      const mg = Z.Geo.merge(parts[k].map(x => (x.index ? x.toNonIndexed() : x)).map(x => { for (const a of Object.keys(x.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(a)) x.deleteAttribute(a); return x; }));
      const m = new Z.S.Mesh(mg, matFor[k]); m.castShadow = true; g.add(m);
    }
    const muzzle = new Z.S.Object3D(); muzzle.position.set(0, boreY, muzzleEnd); g.add(muzzle);
    const eject = new Z.S.Object3D(); eject.position.set(rw * 0.55, 0.06 + rh * 0.62, recF * 0.25); g.add(eject);
    // hand positions (for the arms)
    const handR = new Z.M.Vector3(0, 0.0, recB - 0.035);
    const handL = L.hand === 'pistol' ? new Z.M.Vector3(-0.012, -0.02, recB - 0.02) : new Z.M.Vector3(0, boreY - (classic || L.pump ? 0.035 : 0.030), L.pump ? recF - 0.08 : Math.max(recF - 0.12, muzzleZ + 0.06));
    // where the off hand holds the magazine (its lower half), and the part it pulls to chamber a round; for shotguns
    // and lever guns, the loading port under the receiver
    let magGrip = null;
    if (magMesh && !['cylinder'].includes(L.mag)) {
      magMesh.geometry.computeBoundingBox(); const bb = magMesh.parent.children[0].geometry; bb.computeBoundingBox(); const q = bb.boundingBox;
      magGrip = new Z.M.Vector3((q.min.x + q.max.x) / 2, q.min.y + Math.min(0.04, (q.max.y - q.min.y) * 0.35), (q.min.z + q.max.z) / 2);
    }
    const rackP = handgun ? new Z.M.Vector3(0, 0.06 + rh * 0.8, recB - 0.04) : new Z.M.Vector3(rw * 0.5, 0.06 + rh * 0.75, recB - 0.05);
    const loadP = L.mag === 'cylinder' ? new Z.M.Vector3(-0.03, boreY - 0.02, recF * 0.25) : new Z.M.Vector3(0, 0.06 - rh * 0.5 - 0.02, recF * 0.35);
    return { holds: {}, look: L, cls: def.cls, foreZ: Math.max(recF - 0.12, muzzleZ + 0.1), magGrip, rackP, loadP, group: g, moving, muzzle, eject, sightY, adsZ, aimZ, boreY, scope, handR, handL, recB, recF, muzzleZ: muzzleEnd, length: recB + 0.3 - muzzleEnd };
  };

  // Building a gun's shape takes up to about 30 ms, and the same gun is built again for every wall-buy, world gun,
  // mystery box spin and menu picture. So each look is built once and kept as a template; every call gets its own
  // copy of the template's objects, sharing the template's shapes and materials. The shapes are marked shared so
  // code that throws a copy away doesn't free shapes that other copies still draw.
  const buildCache = new Map();
  const BUILD_CACHE_MAX = 160;
  const buildKey = (def, tier) => def.id + '|' + tier + '|' + def.cls + '|' + (def.finish || '') + '|' + (def.zoom || '') + '|' + JSON.stringify(def.look);
  function copyBuilt(t) {
    const group = t.group.clone();
    const map = new Map(), a = [], b = [];
    t.group.traverse((o) => a.push(o)); group.traverse((o) => b.push(o));
    for (let i = 0; i < a.length; i++) map.set(a[i], b[i]);
    const moving = {};
    for (const k in t.moving) moving[k] = map.get(t.moving[k]);
    const scope = t.scope ? Object.assign({}, t.scope, { ocular: map.get(t.scope.ocular) }) : null;
    return Object.assign({}, t, { group, moving, scope, muzzle: map.get(t.muzzle), eject: map.get(t.eject), handR: t.handR.clone(), handL: t.handL.clone() });
  }
  GN.build = (def, tier = 0) => {
    const key = buildKey(def, tier);
    let t = buildCache.get(key);
    if (t) { buildCache.delete(key); buildCache.set(key, t); } // most recently used goes last
    else {
      t = buildFresh(def, tier);
      t.group.traverse((o) => { if (o.geometry) o.geometry.userData.shared = true; });
      buildCache.set(key, t);
      if (buildCache.size > BUILD_CACHE_MAX) {
        // free the oldest model's GPU buffers as it leaves the cache (any copy still in use simply uploads again)
        const oldKey = buildCache.keys().next().value, old = buildCache.get(oldKey);
        buildCache.delete(oldKey);
        if (old && old.group) old.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      }
    }
    return copyBuilt(t);
  };
  GN.buildFresh = buildFresh;
  // while a game loads: every gun you can find on the ground is made once, so none is modelled in the middle of a step
  GN.warm = () => { for (const d of DEFS) if (!buildCache.has(buildKey(d, 0))) GN.build(d, 0); };
  GN.buildCacheSize = () => buildCache.size;

  // ---------------------------------------------------------------- how a gun is held
  // Every hold is worked out from the gun's own shape (hands.js): the palm is laid on it and each finger closes until it
  // touches. Kept with the gun's shape, so each gun is worked out once, a few thousandths of a second per picture.
  const shapesOf = (root, only) => { // meshes under root with where they are in root's space
    const out = [], I = new Z.M.Matrix4(); (function go(o, m, skip) { for (const c of o.children) { if (c.userData.laser || c.isSprite || (only && !only(c))) continue; c.updateMatrix(); const q = new Z.M.Matrix4().multiplyMatrices(m, c.matrix); if (c.isMesh && c.geometry && c.geometry.attributes.position) out.push({ geometry: c.geometry, m: q }); go(c, q); } })(root, I); return out;
  };
  GN.shapesOf = shapesOf;
  const HK = 'R L mag rack bolt shell'.split(' ');
  // the frame each hand takes on a gun: where, which way the fingers and the thumb's side point
  function gripPlan(g) {
    const HD = Z.Hands, L = g.look, rB = g.recB, V = (a) => [a.x, a.y, a.z], P = {}, stocky = L.grip !== 'pistol' && L.grip !== 'revolver', pistol = L.hand === 'pistol';
    P.R = stocky ? { at: [0.021, 0.050, rB + 0.004], thumbSide: [0, 0.70, -0.71], fingers: [0.12, -0.70, -0.70] } : { at: [0.0145, 0.004, rB - 0.014], thumbSide: [0, 0.969, L.grip === 'revolver' ? -0.30 : -0.247], fingers: [0.34, -0.10, -0.94] };
    P.R.trigger = [0.001, 0.0375, rB - 0.0865];
    if (pistol) P.L = { at: [-0.016, -0.012, rB - 0.026], thumbSide: [0, 0.90, -0.42], fingers: [-0.30, -0.36, -0.88], left: true, over: true };
    else if (L.fgrip === 'vertical') P.L = { at: [-0.012, g.boreY - 0.084, g.foreZ + 0.006], thumbSide: [0, 1, -0.05], fingers: [-0.25, 0, -0.97], left: true };
    else if (g.cls === 'special' && !L.bow) P.L = { at: [0, g.boreY - 0.055, g.handL.z + 0.02], thumbSide: [-0.45, 0, -0.89], fingers: [0.89, 0.08, -0.45], left: true };
    else if (L.fgrip === 'angled' && !L.pump && Math.abs(g.foreZ - g.handL.z) < 0.09) P.L = { at: [-0.012, g.boreY - 0.066, g.foreZ + 0.01], thumbSide: [-0.60, 0.35, -0.71], fingers: [0.62, -0.36, -0.70], left: true }; // round the angled grip
    else P.L = { at: [-0.010, g.boreY - 0.050, g.handL.z + (L.pump ? 0.02 : g.cls === 'special' ? 0.0 : L.fgrip === 'angled' ? 0.098 : 0.075)], thumbSide: [-0.60, 0.35, -0.71], fingers: [0.62, -0.36, -0.70], left: true }; // from below and the left, the thumb along the side
    if (g.magGrip) P.mag = L.mag === 'pistol' ? { at: [0, g.magGrip.y - 0.03, g.magGrip.z + 0.01], thumbSide: [-0.45, 0.10, -0.89], fingers: [0.89, 0.05, -0.45], left: true, only: 'mag' } : { at: [-0.012, g.magGrip.y + 0.012, g.magGrip.z + 0.012], thumbSide: [0.05, 0.98, -0.20], fingers: [-0.30, -0.18, -0.94], left: true, only: 'mag' };
    P.rack = { at: V(g.rackP), thumbSide: [0.15, -0.25, 0.95], fingers: [0.93, 0.30, -0.10], left: true, loose: HD.POSES.pinch, pinch: true };
    if (g.moving.bolt) P.bolt = { at: [0.075, g.boreY + 0.01, rB - 0.08], thumbSide: [0.20, 0.97, 0.10], fingers: [-0.35, 0.05, -0.93], loose: HD.POSES.pinch, pinch: true };
    P.shell = { at: V(g.loadP), thumbSide: [-0.75, 0.25, -0.60], fingers: [0.60, 0.45, -0.66], left: true, loose: HD.POSES.pinch, pinch: true };
    return P;
  }
  GN.gripPlan = gripPlan;
  const asHold = (h, plan) => { h.off = h.p.clone().sub(h.at); return h; };
  // hands that are ready at once: a plain closed hand in the right place, until the worked-out one takes over
  GN.holdsOf = (g) => {
    const H = g.holds; if (H.plan) return H; const HD = Z.Hands, P = gripPlan(g); H.plan = P;
    for (const k of HK) if (P[k]) { const o = Object.assign({ tris: new Float64Array(0) }, P[k]); if (o.pinch) o.palm = HD.pinchPoint(o.loose); else o.lift = 0.02; o.loose = o.loose || HD.POSES.grip; H[k] = asHold(HD.hold(o)); }
    H.job = (function* () {
      const all = shapesOf(g.group), at = new Z.M.Vector3();
      for (const k of ['R', 'L', 'mag']) {
        const o = P[k]; if (!o) continue; let list = all; if (o.only) list = shapesOf(g.group, (c) => { for (let q = c; q; q = q.parent) if (q === g.moving.mag) return true; return false; });
        at.fromArray(o.at); if (o.over && H.R) { const m = S0().run(HD.mesh(0.0062)), b = HD.bake(m, H.R.pose), q = new Z.S.BufferGeometry(), sc = H.R.sc, ps = new Float32Array(b.pos.length); for (let i = 0; i < ps.length; i++) ps[i] = b.pos[i] * sc; q.setAttribute('position', new Z.S.BufferAttribute(ps, 3)); q.setIndex(new Z.S.BufferAttribute(new Uint32Array(m.idx), 1)); list = list.concat([{ geometry: q, m: H.R.m }]); yield; }
        const tris = HD.triangles(list, at, 0.13); yield; const h = yield* HD.holding(Object.assign({ tris }, o)); h.tris = tris; H[k] = asHold(h); H.v = (H.v || 0) + 1;
      }
    })(); return H;
  };
  const S0 = () => Z.Sculpt;
  // goes on with it for a few thousandths of a second; true when done
  GN.workHolds = (g, ms = 2.5) => { const H = GN.holdsOf(g); if (!H.job) return true; const t = performance.now(); do { if (H.job.next().done) { H.job = null; return true; } } while (performance.now() - t < ms); return false; };

  // ---------------------------------------------------------------- your own arms: sculpted once (dress.js), dressed in what you wear
  let armMats = null; const armShapes = {}, handShapes = {};
  function buildArm(side) {
    const sh = armShapes[side] || (armShapes[side] = Z.Human.ownArm(side)), M = armMats || (armMats = Z.Zombies.ownCloth()), arm = new Z.S.Group();
    for (const k of ['sleeve', 'skin']) { sh[k].userData.shared = true; const m = new Z.S.Mesh(sh[k], M[k]); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; m.userData.part = k; arm.add(m); }
    if (side < 0) { // a watch on the left wrist
      const add = (g, m) => { g.translate(-0.0265, 0.003, 0.008); const q = new Z.S.Mesh(g, m); q.castShadow = false; q.frustumCulled = false; arm.add(q); return q; };
      const band = Z.Geo.cylinder(0.0292, 0.0292, 0.019, 28, 2, true); band.rotateX(Math.PI / 2); band.translate(0, -0.004, 0.047); add(band, darkMat());
      const dial = Z.Geo.cylinder(0.0155, 0.0165, 0.009, 28); dial.translate(0, 0.0275, 0.047); add(dial, metalMat());
      const bezel = Z.Geo.torus(0.0142, 0.0019, 10, 28); bezel.rotateX(Math.PI / 2); bezel.translate(0, 0.0322, 0.047); add(bezel, darkMat());
      const face = Z.Geo.circle(0.0126, 24); face.rotateX(-Math.PI / 2); face.translate(0, 0.0324, 0.047); add(face, new THREE.MeshStandardMaterial({ color: 0x14181c, roughness: 0.18, metalness: 0.1, emissive: 0x0c2a1c, emissiveIntensity: 0.35 }));
    }
    // the hand: glove, bare fingers and nails, all on one skeleton of forearm, hand and fifteen finger joints
    const HD = Z.Hands, hs = handShapes[side] || (handShapes[side] = HD.ownHand(side)), hand = new Z.S.Bone(); arm.add(hand); arm.side = side; arm.hand = hand; arm.pose = Float32Array.from(HD.POSES.rest);
    const sk = new Z.S.Skeleton([arm, hand], [HD.handToArm(side), new Z.M.Matrix4()]); sk.fingers = Object.assign({ base: 2, hands: [Object.assign({ bone: 1, pose: arm.pose }, HD.frame(new Z.M.Matrix4().elements, HD.OWN, side < 0))] }); sk.init();
    for (const [k, m] of [['glove', M.glove], ['skin', M.skin], ['nail', M.nail]]) { const q = new Z.S.SkinnedMesh(hs[k], m); q.bind(sk, new Z.M.Matrix4()); q.castShadow = q.receiveShadow = false; q.frustumCulled = false; q.userData.part = k === 'skin' ? 'fingers' : k; arm.add(q); }
    return arm;
  }
  // new clothes: the arms change with them
  GN.dressArms = () => { if (!armMats) return; const M = Z.Zombies.ownCloth(); for (const k in armMats) { armMats[k].color.copy(M[k].color); armMats[k].map = M[k].map; armMats[k].normalMap = M[k].normalMap; armMats[k].roughness = M[k].roughness; armMats[k].id = M[k].id; } };
  GN.buildArm = buildArm;
  GN.armMats = () => armMats;

  // ---------------------------------------------------------------- Pillar 2: Visible 3D First-Person Melee & Harvest Tools
  const MELEE_TOOLS = [
    { id: 'axe', name: 'Fire Axe', dmg: 165, harvest: 85, cd: 0.72, woodMul: 1.85, stoneMul: 1.0, metalMul: 0.9, sever: 0.52, reach: 2.45 },
    { id: 'sledge', name: 'Sledgehammer', dmg: 210, harvest: 105, cd: 0.88, woodMul: 1.35, stoneMul: 1.95, metalMul: 1.45, sever: 0.35, reach: 2.55 },
    { id: 'machete', name: 'Machete', dmg: 145, harvest: 62, cd: 0.54, woodMul: 1.25, stoneMul: 0.65, metalMul: 0.75, sever: 0.68, reach: 2.35 },
    { id: 'crowbar', name: 'Crowbar', dmg: 135, harvest: 78, cd: 0.62, woodMul: 1.2, stoneMul: 1.25, metalMul: 1.95, sever: 0.25, reach: 2.35 },
    { id: 'knife', name: 'Knife', dmg: 115, harvest: 48, cd: 0.44, woodMul: 0.85, stoneMul: 0.5, metalMul: 0.6, sever: 0.45, reach: 2.15 },
  ];
  GN.MELEE_TOOLS = MELEE_TOOLS;
  GN.meleeById = Object.fromEntries(MELEE_TOOLS.map(t => [t.id, t]));
  function buildMeleeTool(id) {
    const g = new Z.S.Group();
    const steel = metalMat(), dark = darkMat();
    const chrome = new THREE.MeshStandardMaterial({ color: new Z.M.Color(0.84, 0.87, 0.90), roughness: 0.16, metalness: 0.96, envMapIntensity: 1.5 });
    const hickory = new THREE.MeshStandardMaterial({ map: Z.T.wood, normalMap: Z.T.woodN, color: new Z.M.Color(0.58, 0.36, 0.18), roughness: 0.68 });
    const redPaint = new THREE.MeshStandardMaterial({ color: new Z.M.Color(0.62, 0.08, 0.07), roughness: 0.38, metalness: 0.38 });
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.frustumCulled = false; g.add(m); return m;
    };
    if (id === 'axe') {
      // Sculpted ergonomic curved hickory handle + textured rubber grip + extruded curved fire-axe head + honed chrome blade + spike pick!
      const hLathe = Z.Geo.lathe([[0.017, -0.10], [0.022, -0.04], [0.017, 0.08], [0.016, 0.28], [0.019, 0.48], [0.021, 0.58]], 22);
      add(hLathe, hickory, 0, 0, 0, 0, 0, 0, 0.78, 1, 1.18);
      for (let gi = 0; gi < 5; gi++) add(Z.Geo.torus(0.019, 0.0045, 8, 18), dark, 0, -0.05 + gi * 0.032, 0, Math.PI / 2, 0, 0, 0.85, 1.18, 1);
      add(Z.Geo.bevelBox(0.032, 0.035, 0.055, 0.006, 2), steel, 0, 0.45, 0); // steel overstrike collar
      const cheekP = Z.Geo.path(); cheekP.moveTo(0.035, -0.048).lineTo(-0.075, -0.068).quadraticCurveTo(-0.092, 0, -0.075, 0.068).lineTo(0.035, 0.048).lineTo(0.035, -0.048);
      const cheekG = Z.Geo.extrude(cheekP, { depth: 0.026, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2 });
      cheekG.rotateY(Math.PI / 2); cheekG.translate(-0.013, 0.515, 0);
      add(cheekG, redPaint);
      const bitP = Z.Geo.path(); bitP.moveTo(-0.070, -0.066).lineTo(-0.132, -0.082).quadraticCurveTo(-0.155, 0, -0.132, 0.082).lineTo(-0.070, 0.066).lineTo(-0.070, -0.066);
      const bitG = Z.Geo.extrude(bitP, { depth: 0.006, curveSegments: 12, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
      bitG.rotateY(Math.PI / 2); bitG.translate(-0.003, 0.515, 0);
      add(bitG, chrome);
      add(Z.Geo.cone(0.019, 0.088, 16), steel, 0, 0.515, -0.076, -Math.PI / 2 - 0.12, 0, 0); // the pick at the back of the head
    } else if (id === 'sledge') {
      // Ergonomic shock-damped fiberglass/hickory shaft + ribbed grip + heavy chamfered octagonal forged steel sledge head!
      const sLathe = Z.Geo.lathe([[0.019, -0.08], [0.023, 0.0], [0.018, 0.16], [0.017, 0.42], [0.022, 0.56]], 22);
      add(sLathe, hickory, 0, 0, 0, 0, 0, 0, 0.85, 1, 1.12);
      for (let gi = 0; gi < 6; gi++) add(Z.Geo.torus(0.021, 0.0045, 8, 18), dark, 0, -0.04 + gi * 0.032, 0, Math.PI / 2);
      add(Z.Geo.cylinder(0.026, 0.023, 0.07, 18), dark, 0, 0.50, 0); // shock guard collar
      const headLathe = Z.Geo.lathe([[0.036, -0.115], [0.052, -0.095], [0.056, -0.04], [0.056, 0.04], [0.052, 0.095], [0.036, 0.115]], 12);
      headLathe.rotateX(Math.PI / 2);
      add(headLathe, steel, 0, 0.575, 0);
      for (const sz of [-0.116, 0.116]) add(Z.Geo.cylinder(0.038, 0.046, 0.018, 16), chrome, 0, 0.575, sz, Math.PI / 2);
    } else if (id === 'machete') {
      // Contoured finger-grooved handle + crossguard + extruded curved-belly kukri/machete blade + honed chrome edge!
      const mGrip = Z.Geo.lathe([[0.016, -0.04], [0.020, 0.0], [0.016, 0.04], [0.019, 0.08], [0.016, 0.12]], 20);
      add(mGrip, dark, 0, 0, 0, 0, 0, 0, 0.78, 1, 1.24);
      add(Z.Geo.bevelBox(0.028, 0.016, 0.058, 0.004, 2), steel, 0, 0.125, -0.006);
      const blP = Z.Geo.path();
      blP.moveTo(0.018, 0.13).lineTo(-0.022, 0.13).quadraticCurveTo(-0.042, 0.34, -0.056, 0.48)
        .quadraticCurveTo(-0.042, 0.58, 0.016, 0.62).quadraticCurveTo(0.022, 0.36, 0.018, 0.13);
      const blG = Z.Geo.extrude(blP, { depth: 0.005, curveSegments: 12, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.002, bevelSegments: 2 });
      blG.rotateY(Math.PI / 2); blG.translate(-0.0025, 0, 0);
      add(blG, steel);
      const edP = Z.Geo.path();
      edP.moveTo(-0.022, 0.13).lineTo(-0.032, 0.14).quadraticCurveTo(-0.052, 0.34, -0.064, 0.48)
        .quadraticCurveTo(-0.048, 0.59, 0.014, 0.625).lineTo(-0.042, 0.52).quadraticCurveTo(-0.034, 0.34, -0.022, 0.13);
      const edG = Z.Geo.extrude(edP, { depth: 0.0025, curveSegments: 12, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1 });
      edG.rotateY(Math.PI / 2); edG.translate(-0.0012, 0, 0);
      add(edG, chrome);
    } else if (id === 'crowbar') {
      // Heavy octagonal forged red steel crowbar + smooth 22-seg gooseneck claw + split nail-puller prongs + beveled pry tip!
      add(Z.Geo.cylinder(0.013, 0.013, 0.58, 8), redPaint, 0, 0.24, 0);
      add(Z.Geo.torus(0.058, 0.012, 12, 24, Math.PI * 0.96), redPaint, 0, 0.53, -0.058, 0, Math.PI / 2, 0);
      for (const sx of [-0.010, 0.010]) add(Z.Geo.bevelBox(0.009, 0.012, 0.064, 0.002, 2), chrome, sx, 0.47, -0.122, 0.38, 0, 0);
      add(Z.Geo.bevelBox(0.028, 0.058, 0.011, 0.002, 2), chrome, 0, -0.06, -0.014, 0.38, 0, 0);
    } else {
      // The knife: stacked leather grooved grip + steel pommel + oval guard + extruded Bowie clip-point blade!
      const kGrip = Z.Geo.lathe([[0.015, -0.03], [0.018, 0.0], [0.016, 0.02], [0.018, 0.04], [0.016, 0.06], [0.018, 0.08], [0.015, 0.10]], 20);
      add(kGrip, dark, 0, 0, 0, 0, 0, 0, 0.80, 1, 1.20);
      add(Z.Geo.cylinder(0.017, 0.019, 0.018, 18), steel, 0, -0.038, 0); // steel pommel cap
      add(Z.Geo.bevelBox(0.038, 0.012, 0.052, 0.003, 2), steel, 0, 0.106, 0);
      const knP = Z.Geo.path();
      knP.moveTo(0.015, 0.11).lineTo(-0.020, 0.11).lineTo(-0.022, 0.26).quadraticCurveTo(-0.018, 0.33, 0.006, 0.37)
        .lineTo(0.016, 0.29).lineTo(0.015, 0.11);
      const knG = Z.Geo.extrude(knP, { depth: 0.004, curveSegments: 10, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0015, bevelSegments: 2 });
      knG.rotateY(Math.PI / 2); knG.translate(-0.002, 0, 0);
      add(knG, chrome);
    }
    return g;
  }
  GN.buildMeleeTool = buildMeleeTool;

  // Overhaul 15: a spray pattern per gun, made from its name: the first shots climb nearly straight, then the
  // muzzle drifts to one side and back in a slow wave with a small left-right flutter. Same gun, same pattern,
  // so it can be learned. Values run from -0.5 to 0.5 like the old random side kick, with a similar average size.
  GN.recoilPat = (def, n) => {
    if (def.pattern) return def.pattern[n % def.pattern.length];
    const id = def.id || def.label || 'gun';
    let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    const ph = ((h >>> 8) & 255) / 255 * 6.28, side = (h & 1) ? 1 : -1, rate = 0.3 + ((h >>> 16) & 255) / 255 * 0.35;
    const ramp = Math.min(1, n / 4);
    return clamp(side * (Math.sin(n * rate + ph) * 0.38 + 0.12) * (0.25 + 0.75 * ramp) + (n % 2 ? 0.07 : -0.07), -0.5, 0.5);
  };
  // springs: x moves toward target with stiffness K and damping C (slightly bouncy below C = 2*sqrt(K))
  const spring = (o, kx, kv, target, K, C, dt) => {
    const n = Math.min(4, Math.max(1, Math.ceil(dt * 120))), h = dt / n;
    for (let i = 0; i < n; i++) { o[kv] += ((target - o[kx]) * K - o[kv] * C) * h; o[kx] += o[kv] * h; }
  };

  // ---------------------------------------------------------------- viewmodel controller
  const _t1 = new Z.M.Vector3(), _t2 = new Z.M.Vector3(), _px = new Z.M.Vector3(), _py = new Z.M.Vector3(), _pz = new Z.M.Vector3(), _pm = new Z.M.Matrix4(), _pe = new Z.M.Euler(), _pq = new Z.M.Quaternion();
  // Puts an arm in place: the hand exactly where its hold says (wrist p, turned q), the forearm from the wrist toward the
  // elbow, rolled with the hand. A wrist only bends so far; past that the elbow swings out instead.
  const lerpN = (a, b, t) => a + (b - a) * t;
  const _ge = new Z.M.Vector3(), _hy = new Z.M.Vector3(), _hx = new Z.M.Vector3(), _hz = new Z.M.Vector3(), BEND = 1.15;
  function placeArm(arm, p, q, elbow) {
    const s = arm.side; _pz.subVectors(elbow, p).normalize(); _hy.set(0, 1, 0).applyQuaternion(q);
    const c = clamp(_pz.dot(_hy), -1, 1), a = Math.acos(c); if (a > BEND) { _ge.copy(_pz).addScaledVector(_hy, -c); if (_ge.lengthSq() < 1e-6) _ge.set(0, -1, 0).addScaledVector(_hy, _hy.y); _ge.normalize(); _pz.copy(_hy).multiplyScalar(Math.cos(BEND)).addScaledVector(_ge, Math.sin(BEND)); }
    _hx.set(s, 0, 0).applyQuaternion(q); _hz.set(0, 0, s).applyQuaternion(q); // thumb side, and the side the arm's own x points to
    _py.crossVectors(_pz, _hz).add(_hx.addScaledVector(_pz, -_hx.dot(_pz))); _py.addScaledVector(_pz, -_py.dot(_pz)); if (_py.lengthSq() < 1e-6) _py.set(0, 1, 0); _py.normalize(); _px.crossVectors(_py, _pz);
    _pm.makeBasis(_px, _py, _pz); arm.quaternion.setFromRotationMatrix(_pm); arm.position.copy(p).sub(_ge.set(s * 0.0275, 0.002, 0.052).applyQuaternion(arm.quaternion));
    arm.hand.quaternion.copy(arm.quaternion).conjugate().multiply(q); arm.hand.position.set(s * 0.0275, 0.002, 0.052);
  }
  GN.placeArm = placeArm;
  // a hand on a round handle slides about it rather than folding its wrist: turns the hold about the axis through `c`
  const _ra = new Z.M.Vector3(), _rb = new Z.M.Vector3(), _rq = new Z.M.Quaternion();
  function rollGrip(p, q, c, axis, elbow) {
    _ra.set(0, 1, 0).applyQuaternion(q); _ra.addScaledVector(axis, -_ra.dot(axis)); _rb.subVectors(elbow, p).normalize(); _rb.addScaledVector(axis, -_rb.dot(axis)); if (_ra.lengthSq() < 0.01 || _rb.lengthSq() < 0.01) return;
    const wt = Math.min(1, _rb.length() * 1.6); _ra.normalize(); _rb.normalize(); let a = Math.atan2(_px.crossVectors(_ra, _rb).dot(axis), _ra.dot(_rb)); a = Math.sign(a) * Math.max(0, Math.abs(a) - 0.55) * wt; if (Math.abs(a) < 0.001) return;
    _rq.setFromAxisAngle(axis, a); p.sub(c).applyQuaternion(_rq).add(c); q.premultiply(_rq);
  }
  // hands on the tools, the bombs and a window sill, worked out like the grips of guns
  const toolHolds = {};
  GN.toolHold = (id) => {
    let H = toolHolds[id]; if (H) return H; const HD = Z.Hands, used = USES[id], thrown = id === 'bomb' || id === 'fire' || !!used, S = thrown ? null : swingFor(id), g = used ? GN.useModel(id) : thrown ? GN.thrownModel(id) : buildMeleeTool(id), all = shapesOf(g); H = toolHolds[id] = {};
    const way = id === 'crowbar' ? -1 : 1; // its claw is on the other side
    const solve = (at, left) => { const o = { at, thumbSide: [0, 1, 0], fingers: thrown ? [0, 0, -1] : [(left ? -0.25 : 0.25) * way, 0, 0.97 * way], left, tris: HD.triangles(all, new Z.M.Vector3(...at), 0.12) }; const h = asHold(HD.hold(o)); h.tris = o.tris; return h; };
    if (thrown) H.L = solve(used ? [-USE_R[used] * 0.7, used === 'tin' ? -0.030 : used === 'can' ? -0.026 : -0.006, 0] : [-0.018, -0.012, 0], true); else { H.R = solve([-0.016 * way, S.grip, 0], false); if (S.two) H.L = solve([0.016 * way, S.low, 0], true); } return H;
  };
  // hands on a steering wheel or a quad's handlebars (vehicles.js: forward is x, the driver's right z), in the wheel's own
  // space: a hand either side just above the middle, palms from behind, fingers round the rim
  GN.wheelGrip = (kind) => (k) => {
    if (kind === 'atv') return { at: [-0.016, 0.042, k * 0.365], thumbSide: [0, 0, -k], fingers: [0.93, 0.36, 0] };
    const c = Math.cos(0.38), n = Math.sin(0.38), R = 0.175, q = [0, n, k * c]; return { at: [-0.0096, R * n + 0.0128 * n, k * (R * c + 0.0128 * c)], thumbSide: [0, c, -k * n], fingers: [0.80, 0.6 * q[1], 0.6 * q[2]] };
  };
  GN.wheelHold = (kind, pivot) => {
    let H = toolHolds['w' + kind]; if (H) return H; const HD = Z.Hands, all = shapesOf(pivot), G = GN.wheelGrip(kind); H = toolHolds['w' + kind] = {};
    for (const k of [1, -1]) { const o = G(k); o.left = k < 0; o.tris = HD.triangles(all, new Z.M.Vector3(...o.at), 0.13); const h = asHold(HD.hold(o)); h.tris = o.tris; H[k > 0 ? 'R' : 'L'] = h; }
    return H;
  };
  // what you eat, drink and patch yourself up with, in the hand for the moment it takes
  const useGeo = {}; const USES = { water: 'bottle', dirtywater: 'bottle', soda: 'can', cans: 'tin', cookedmeat: 'tin', jerky: 'pack', rawmeat: 'pack', pills: 'tub', antib: 'tub', bandage: 'roll', medkit: 'roll', splint: 'roll', serum: 'shot' };
  const useMat = (c, r = 0.5, m = 0) => new THREE.MeshStandardMaterial({ color: new Z.M.Color(c).convertSRGBToLinear ? new Z.M.Color(c).convertSRGBToLinear() : new Z.M.Color(c), roughness: r, metalness: m });
  GN.useModel = (id) => {
    const kind = USES[id]; if (!kind) return null; const Q = Z.Geo, col = id === 'cans' ? '#a83a2a' : Z.Prog && Z.Prog.ITEMS[id] ? Z.Prog.ITEMS[id].color : '#b0a890';
    const L = useGeo[id] || (useGeo[id] = { bottle: () => [[Q.lathe([[0, -0.10], [0.030, -0.10], [0.033, -0.094], [0.033, -0.04], [0.0305, -0.03], [0.033, -0.02], [0.033, 0.045], [0.026, 0.068], [0.013, 0.085], [0.013, 0.098]], 24), useMat(col, 0.12)], [Q.cylinder(0.0105, 0.0105, 0.002, 18).translate(0, 0.098, 0), useMat('#1c2a30', 0.3)], [Q.cylinder(0.0336, 0.0336, 0.045, 24, 1, true).translate(0, 0.015, 0), useMat('#d8d4c4', 0.7)]],
      can: () => [[Q.lathe([[0, -0.058], [0.026, -0.058], [0.0325, -0.050], [0.0325, 0.048], [0.027, 0.057], [0.026, 0.055], [0, 0.055]], 24), useMat(col, 0.28, 0.6)], [Q.cylinder(0.0255, 0.0255, 0.0016, 22).translate(0, 0.0555, 0), useMat('#c0c2c4', 0.3, 0.85)], [Q.cylinder(0.008, 0.008, 0.0012, 12).translate(0.011, 0.0565, 0), useMat('#101010', 0.8)]], tin: () => [[Q.lathe([[0, -0.052], [0.0365, -0.052], [0.0375, -0.050], [0.0365, -0.047], [0.0365, 0.047], [0.0375, 0.050], [0.036, 0.052], [0.035, 0.034], [0, 0.034]], 26), useMat('#a8a8a4', 0.3, 0.8)], [Q.cylinder(0.0352, 0.0352, 0.002, 24).translate(0, 0.036, 0), useMat('#6a3416', 0.35)], [Q.cylinder(0.0369, 0.0369, 0.078, 26, 1, true), useMat(col, 0.75)]],
      pack: () => [[Q.bevelBox(0.028, 0.115, 0.075, 0.009, 2), useMat(col, 0.45)]], tub: () => [[Q.cylinder(0.0215, 0.0215, 0.058, 22), useMat('#d8862c', 0.25)], [Q.cylinder(0.0235, 0.0235, 0.017, 22).translate(0, 0.036, 0), useMat('#f0f0ee', 0.5)], [Q.cylinder(0.0219, 0.0219, 0.030, 22, 1, true).translate(0, -0.004, 0), useMat('#f4f2ea', 0.8)]],
      roll: () => [[Q.cylinder(0.027, 0.027, 0.062, 24), useMat('#e6e0d0', 0.95)], [Q.cylinder(0.009, 0.009, 0.064, 12), useMat('#b8b0a0', 0.95)]], shot: () => [[Q.cylinder(0.011, 0.011, 0.085, 18), useMat(col, 0.15)], [Q.cylinder(0.0016, 0.0016, 0.035, 8).translate(0, 0.06, 0), useMat('#d0d4d8', 0.2, 0.9)], [Q.cylinder(0.013, 0.013, 0.006, 18).translate(0, -0.058, 0), useMat('#d0d4d8', 0.4)]] }[kind]());
    const g = new Z.S.Group(); g.userData.kind = kind; for (const [q, m] of L) { q.userData.shared = true; const o = new Z.S.Mesh(q, m); o.frustumCulled = false; o.castShadow = false; o.userData.noFlash = true; g.add(o); } return g;
  };
  const USE_R = { bottle: 0.033, can: 0.0325, tin: 0.0369, pack: 0.014, tub: 0.022, roll: 0.027, shot: 0.011 };
  const MOUTH = [{ t: 0.00, p: [-0.24, -0.62, -0.30], d: [0.05, 0.97, -0.10] }, { t: 0.28, p: [-0.080, -0.165, -0.36], d: [0.22, 0.88, 0.40] }, { t: 0.46, p: [-0.045, -0.125, -0.27], d: [0.14, -0.22, 0.96], slow: 1 }, { t: 0.70, p: [-0.045, -0.120, -0.265], d: [0.14, -0.34, 0.93], slow: 1 }, { t: 1.00, p: [-0.24, -0.64, -0.30], d: [0.05, 0.97, -0.10] }],
    WRAP = [{ t: 0.00, p: [-0.24, -0.62, -0.30], d: [0.10, 0.95, -0.20] }, { t: 0.26, p: [0.030, -0.215, -0.40], d: [0.55, 0.30, 0.78], slow: 1 }, { t: 0.78, p: [0.055, -0.225, -0.37], d: [0.55, 0.30, 0.78], slow: 1 }, { t: 1.00, p: [-0.24, -0.64, -0.30], d: [0.10, 0.95, -0.20] }];
  // Polish: swings are posed, not spun. Each key: time (0 to 1), where the leading hand is, which way the handle points
  // and which way the edge faces, in the view's own space. The blow lands at MELEE_HIT, when the damage is done.
  // `slow` marks the top of the wind-up, where the weight hangs for a moment before it comes down.
  const MELEE_HIT = 0.34;
  const SWINGS = {
    heavy: { two: true, grip: 0.17, low: -0.035, keys: [
      { t: 0.00, p: [0.20, -0.74, -0.28], d: [0.16, 0.55, -0.80], e: [-0.2, -0.6, -0.7] },
      { t: 0.20, p: [0.25, 0.015, -0.33], d: [0.50, 0.80, 0.18], e: [-0.45, 0.10, -0.90], slow: 1 },
      { t: 0.34, p: [0.055, -0.135, -0.52], d: [-0.10, 0.42, -0.90], e: [-0.42, -0.86, -0.28] },
      { t: 0.47, p: [-0.12, -0.27, -0.49], d: [-0.52, -0.42, -0.74], e: [-0.50, -0.62, 0.60] },
      { t: 0.66, p: [-0.15, -0.42, -0.40], d: [-0.62, -0.34, -0.70], e: [-0.50, -0.62, 0.60], slow: 1 },
      { t: 1.00, p: [-0.02, -1.05, -0.28], d: [-0.30, 0.10, -0.95], e: [-0.2, -0.8, -0.4] }],
      back: [{ t: 0.50, p: [0.13, -0.075, -0.42], d: [0.14, 0.72, -0.68], e: [-0.35, -0.60, -0.72] }, { t: 0.70, p: [0.15, -0.20, -0.36], d: [0.14, 0.72, -0.68], e: [-0.35, -0.60, -0.72] }] },
    slash: { grip: 0.03, keys: [
      { t: 0.00, p: [0.22, -0.66, -0.28], d: [0.10, 0.60, -0.79], e: [-0.5, -0.6, -0.5] },
      { t: 0.19, p: [0.31, 0.03, -0.34], d: [0.62, 0.74, 0.02], e: [-0.62, 0.40, -0.66], slow: 1 },
      { t: 0.34, p: [0.075, -0.115, -0.50], d: [-0.12, 0.46, -0.88], e: [-0.80, -0.58, -0.16] },
      { t: 0.46, p: [-0.15, -0.23, -0.45], d: [-0.80, -0.14, -0.58], e: [-0.52, -0.55, 0.65] },
      { t: 0.62, p: [-0.19, -0.33, -0.36], d: [-0.90, -0.20, -0.36], e: [-0.40, -0.45, 0.80], slow: 1 },
      { t: 1.00, p: [0.02, -0.98, -0.28], d: [-0.40, 0.10, -0.90], e: [-0.6, -0.6, -0.3] }],
      back: [{ t: 0.50, p: [0.17, -0.06, -0.42], d: [0.30, 0.66, -0.69], e: [-0.60, -0.35, -0.70] }, { t: 0.70, p: [0.19, -0.20, -0.36], d: [0.30, 0.66, -0.69], e: [-0.60, -0.35, -0.70] }] },
    stab: { grip: 0.035, keys: [
      { t: 0.00, p: [0.20, -0.58, -0.28], d: [0.05, 0.40, -0.90], e: [-0.4, -0.8, -0.3] },
      { t: 0.18, p: [0.27, -0.10, -0.27], d: [0.18, 0.42, -0.89], e: [-0.65, -0.65, -0.38], slow: 1 },
      { t: 0.34, p: [0.06, -0.12, -0.56], d: [-0.24, 0.32, -0.92], e: [-0.80, -0.55, 0.05] },
      { t: 0.45, p: [-0.06, -0.15, -0.55], d: [-0.52, 0.02, -0.85], e: [-0.72, -0.50, 0.45] },
      { t: 0.60, p: [-0.09, -0.24, -0.42], d: [-0.62, 0.06, -0.78], e: [-0.66, -0.52, 0.50], slow: 1 },
      { t: 1.00, p: [0.06, -0.82, -0.26], d: [-0.05, 0.45, -0.89], e: [-0.5, -0.7, -0.3] }],
      back: [{ t: 0.50, p: [0.13, -0.11, -0.44], d: [0.06, 0.40, -0.91], e: [-0.70, -0.60, -0.3] }, { t: 0.70, p: [0.16, -0.22, -0.36], d: [0.06, 0.40, -0.91], e: [-0.70, -0.60, -0.3] }] },
  };
  const swingFor = (id) => id === 'axe' || id === 'sledge' ? SWINGS.heavy : id === 'knife' ? SWINGS.stab : SWINGS.slash;
  // one smooth curve through the keys (it speeds up and slows down with them and never stops dead in between)
  function swingAt(keys, f, k, out) {
    let i = 0; while (i < keys.length - 2 && k > keys[i + 1].t) i++;
    const A = keys[i], B = keys[i + 1], h = B.t - A.t, u = clamp((k - A.t) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    const tan = (j, c) => { const K = keys[j], a = keys[j - 1], b = keys[j + 1]; if (!a || !b || K.slow) return a && b ? 0.12 * (b[f][c] - a[f][c]) / (b.t - a.t) : 0; return (b[f][c] - a[f][c]) / (b.t - a.t); };
    const at = (c) => A[f][c] * (2 * u3 - 3 * u2 + 1) + B[f][c] * (3 * u2 - 2 * u3) + h * (tan(i, c) * (u3 - 2 * u2 + u) + tan(i + 1, c) * (u3 - u2));
    return out.set(at(0), at(1), at(2));
  }
  // Polish: what you throw is a thing you can see: a taped pipe bomb with a fuse, or a bottle with a rag in its neck
  const thrownGeo = {}; let bottleMat = null;
  GN.thrownModel = (kind) => {
    const M = Z.World.M, L = thrownGeo[kind] || (thrownGeo[kind] = kind === 'fire' ? [
      [Z.Geo.lathe([[0.0, -0.105], [0.034, -0.105], [0.037, -0.095], [0.037, 0.03], [0.030, 0.062], [0.0145, 0.085], [0.0135, 0.125], [0.017, 0.128], [0.017, 0.137], [0.011, 0.137]], 20), bottleMat || (bottleMat = new THREE.MeshStandardMaterial({ color: new Z.M.Color(0.055, 0.095, 0.04), roughness: 0.12, metalness: 0.1, envMapIntensity: 1.3 }))],
      [Z.Geo.cylinder(0.012, 0.008, 0.05, 8), M.fabric], [Z.Geo.box(0.022, 0.055, 0.008), M.fabric]] : [
      [Z.Geo.cylinder(0.021, 0.021, 0.15, 18), M.iron], [Z.Geo.cylinder(0.027, 0.027, 0.032, 8), M.iron], [Z.Geo.cylinder(0.027, 0.027, 0.032, 8), M.iron],
      [Z.Geo.cylinder(0.0232, 0.0232, 0.05, 18, 1, true), M.fabricB || M.fabric], [Z.Geo.cylinder(0.003, 0.003, 0.05, 6), M.fabric]]);
    const at = kind === 'fire' ? [[0, 0], [0, 0.145], [0.012, 0.172, 0.5]] : [[0, 0], [0, 0.076], [0, -0.076], [0, 0.005], [0.008, 0.112, 0.3]];
    const g = new Z.S.Group(); L.forEach(([q, mt], i) => { q.userData.shared = true; const m = new Z.S.Mesh(q, mt); m.position.set(at[i][0], at[i][1], 0); m.rotation.z = -(at[i][2] || 0); m.castShadow = true; g.add(m); }); return g;
  };
  const THROW_HIT = 0.44, THROW = [ // the off hand: up behind the ear, over the top, let go, down across
    { t: 0.00, p: [-0.24, -0.62, -0.28], d: [0.10, 0.80, -0.60] },
    { t: 0.24, p: [-0.31, 0.035, -0.27], d: [-0.10, 0.80, 0.60], slow: 1 },
    { t: 0.44, p: [-0.11, 0.035, -0.62], d: [0.02, 0.80, -0.60] },
    { t: 0.60, p: [0.00, -0.23, -0.55], d: [0.20, 0.10, -0.97] },
    { t: 1.00, p: [-0.14, -0.66, -0.30], d: [0.10, 0.40, -0.90] }];
  GN.THROW_HIT = THROW_HIT;
  GN.SWINGS = SWINGS; GN.swingAt = swingAt; GN.MELEE_HIT = MELEE_HIT;
  GN.meleeTime = (tool) => clamp((tool.cd || 0.6) * 0.86, 0.38, 0.74);
  GN.Viewmodel = class {
    constructor(scene, camera) {
      this.scene = scene; this.camera = camera;
      this.root = new Z.S.Group(); camera.add(this.root);
      this.holder = new Z.S.Group(); this.root.add(this.holder);
      this.meleeHolder = new Z.S.Group(); this.meleeHolder.visible = false; this.root.add(this.meleeHolder);
      this.meleeCache = {}; this.meleeId = 'axe'; this.meleeT = 0; this.meleeDur = 0.48; this.hitstopT = 0;
      this.armR = buildArm(1); this.armL = buildArm(-1);
      this.root.add(this.armR, this.armL); this.lq = null; this.lo = new Z.M.Vector3(); this.pullT = 0;
      this.kick = 0; this.kickRot = 0; this.side = 0; this.ads = 0; this.swayX = 0; this.swayY = 0; this.reloadT = 0; this.reloadDur = 1; this.magDropped = false; this.cycleT = 0; this.swap = 0; this.sprint = 0; this.inspectT = 0; this.heat = 0; this.wallPull = 0;
      this.kickV = 0; this.kickRotV = 0; this.sideV = 0; this.roll = 0; this.rollV = 0; this.swayXV = 0; this.swayYV = 0;
      this.flash = new Z.S.Sprite(new THREE.SpriteMaterial({ map: Z.T.flash, color: 0xffd8a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
      this.flash.visible = false; this.flash.renderOrder = 10;
      this.light = new THREE.PointLight(0xffb060, 0, 12, 2);
      // Live world-projected Tactical Laser Sight (visible volumetric beam + crisp red/green dot on targets/walls!)
      const lBeamGeo = Z.Geo.cylinder(0.0014, 0.0018, 1, 6, 1, true); lBeamGeo.rotateX(Math.PI / 2); lBeamGeo.translate(0, 0, 0.5);
      this.laserMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(3.2, 0.25, 0.18), transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      this.laserBeam = new Z.S.Mesh(lBeamGeo, this.laserMat);
      this.laserBeam.visible = false; this.laserBeam.frustumCulled = false; this.laserBeam.renderOrder = 9;
      this.laserDot = new Z.S.Sprite(new THREE.SpriteMaterial({ map: Z.T.soft, color: new Z.M.Color(6.0, 0.45, 0.25), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
      this.laserDot.visible = false; this.laserDot.frustumCulled = false; this.laserDot.renderOrder = 10;
      scene.add(this.laserBeam, this.laserDot);
      this.casings = [];
      this.droppedMags = [];
      this.casingGeo = Z.Geo.cylinder(0.0035, 0.0035, 0.018, 6); this.casingGeo.rotateZ(Math.PI / 2);
      this.magDropGeo = Z.Geo.box(0.022, 0.11, 0.042);
    }
    startMelee(id, dur = 0.48) {
      this.meleeId = id || this.meleeId || 'axe';
      if (!this.meleeCache[this.meleeId]) this.meleeCache[this.meleeId] = buildMeleeTool(this.meleeId);
      if (this.meleeMesh !== this.meleeCache[this.meleeId]) {
        if (this.meleeMesh) this.meleeHolder.remove(this.meleeMesh);
        this.meleeMesh = this.meleeCache[this.meleeId]; this.meleeMesh.traverse(o => { if (o.isMesh) o.userData.noFlash = true; });
        this.meleeHolder.add(this.meleeMesh);
      }
      this.meleeDur = dur; this.meleeT = dur; this.inspectT = 0; const S = swingFor(this.meleeId); this.swing = S; this.swingKeys = S.keys;
    }
    startThrow(kind, dur) { this.throwT = this.throwDur = dur; this.throwKind = kind; this.inspectT = 0; this.reloadT = 0; const C = this.throwCache || (this.throwCache = {}); if (this.throwMesh) this.root.remove(this.throwMesh); this.throwMesh = C[kind]; if (!this.throwMesh) { this.throwMesh = C[kind] = GN.thrownModel(kind); this.throwMesh.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } }); } this.root.add(this.throwMesh); }
    // something to eat, drink or bind a wound with: up to the mouth or over to the arm, and away again
    startUse(id) { if (this.reloadT > 0 || this.throwT > 0 || this.meleeT > 0) return; const C = this.useCache || (this.useCache = {}), m = C[id] || (C[id] = GN.useModel(id)); if (!m) return; if (this.useMesh) this.root.remove(this.useMesh); this.useMesh = m; this.useId = id; this.root.add(m); this.useWrap = m.userData.kind === 'roll' || m.userData.kind === 'shot'; this.useT = this.useDur = this.useWrap ? 1.35 : 1.15; this.inspectT = 0; }
    // at the wheel: no gun, both hands on the rim, and they go with it as far as wrists do
    drive(dt, v) {
      const W = v.wheelPivot; this.holder.visible = this.meleeHolder.visible = false; if (this.shellMesh) this.shellMesh.visible = false; if (this.throwMesh) this.throwMesh.visible = false; if (this.useMesh) this.useMesh.visible = false; this.useT = 0; this.flash.visible = false; this.light.intensity = 0; this.laserBeam.visible = this.laserDot.visible = false;
      this.armR.visible = this.armL.visible = !!W; if (!W || !W.parent) return; const H = GN.wheelHold(v.kind === 'atv' ? 'atv' : 'car', W), atv = v.kind === 'atv'; W.parent.updateWorldMatrix(true, false); this.root.updateWorldMatrix(true, false);
      const a = atv ? W.rotation.y : 1.15 * Math.tanh(W.rotation.x / 1.15), M = this._dm || (this._dm = new Z.M.Matrix4()), Q = this._dq || (this._dq = new Z.M.Quaternion()), O = this._do || (this._do = new Z.M.Vector3(1, 1, 1)), hq = this._dh || (this._dh = new Z.M.Quaternion()), hp = this._hp || (this._hp = new Z.M.Vector3());
      _pe.set(atv ? W.rotation.x : a, atv ? a : W.rotation.y, W.rotation.z); Q.setFromEuler(_pe); M.compose(W.position, Q, O).premultiply(W.parent.matrixWorld).premultiply(_pm.copy(this.root.matrixWorld).invert()); Q.setFromRotationMatrix(M);
      const sh = Z.Driver.shifting(v), kn = sh > 0 ? Z.Driver.knob().own : null;
      for (const [arm, h, k] of [[this.armR, H.R, 1], [this.armL, H.L, -1]]) { hp.copy(h.p).applyMatrix4(M); hq.copy(Q).multiply(h.q); if (kn && k > 0) { const K = v.cabin, car = this._dc || (this._dc = new Z.M.Matrix4()), kp = _t2.set(...K.knob), cq = this._dr || (this._dr = new Z.M.Quaternion()); K.lever.updateMatrix(); kp.applyMatrix4(K.lever.matrix).add(kn.p); car.copy(this.root.matrixWorld).invert().multiply(W.parent.matrixWorld); kp.applyMatrix4(car); cq.setFromRotationMatrix(car).multiply(kn.q); hp.lerp(kp, sh); hq.slerp(cq, sh); } Z.Hands.ease(arm.pose, kn && k > 0 && sh > 0.4 ? kn.pose : h.pose, 1 - Math.exp(-dt * 20)); placeArm(arm, hp, hq, _t1.set(k * 0.36, -0.62, 0.02)); }
      this.lh = null; this.lq = null;
    }
    // the blow met something that does not give: the tool springs back instead of going through
    meleeBounce() { if (this.meleeT > 0 && this.swing) { const K = this.swing.keys; this.swingKeys = [...K.slice(0, 3), ...this.swing.back, K[K.length - 1]]; } }
    triggerHitstop(dur = 0.045) { this.hitstopT = Math.max(this.hitstopT || 0, dur); }
    dropEmptyMag() {
      const m = new Z.S.Mesh(this.magDropGeo, darkMat());
      const wp = this.gun && this.gun.moving && this.gun.moving.mag ? this.gun.moving.mag.getWorldPosition(new Z.M.Vector3()) : this.camera.getWorldPosition(new Z.M.Vector3());
      m.position.copy(wp);
      this.scene.add(m);
      const fwd = this.camera.getWorldDirection(new Z.M.Vector3());
      this.droppedMags.push({ m, v: new Z.M.Vector3(fwd.x * 0.6 + (Math.random() - 0.5) * 0.5, -0.4, fwd.z * 0.6 + (Math.random() - 0.5) * 0.5), r: new Z.M.Vector3(5 + Math.random() * 6, 4 + Math.random() * 5, 6), t: 0, bounced: false });
      if (this.droppedMags.length > 10) { const old = this.droppedMags.shift(); this.scene.remove(old.m); }
    }
    setGun(w) {
      if (this.gun) { this.holder.remove(this.gun.group); }
      this.w = w;
      const key = w.def.id + ':' + w.tier + ':' + (w.def.attKey || '');
      this.cache = this.cache || {};
      this.gun = this.cache[key] || (this.cache[key] = GN.build(w.def, w.tier));
      this.holder.add(this.gun.group);
      this.gun.group.add(this.flash); this.flash.position.copy(this.gun.muzzle.position).add(new Z.M.Vector3(0, 0, -0.06));
      this.gun.muzzle.add(this.light);
      this.gun.group.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.userData.noFlash = true; } }); // the light is on the gun: it throws no shadow in its own beam
      this.swap = 1;
      // hip and ADS placement: in ADS the sight line sits on the camera axis
      const pistol = w.def.look.hand === 'pistol';
      this.hip = new Z.M.Vector3(pistol ? 0.13 : 0.135, pistol ? -0.15 : -0.195, pistol ? -0.35 : -0.20 - this.gun.recB);
      this.hipYaw = pistol ? 0.03 : 0.045; this.lh = null; this.reload = null; GN.holdsOf(this.gun);
      // ADS: the gun's sight line on the camera axis, the eye at the sight's own eye relief
      this.adsPos = new Z.M.Vector3(0, -this.gun.sightY, -this.gun.adsZ);
      if (this.gun.scope) this.gun.scope.ocular.material = scopeLensMat();
    }
    fire(recoilScale = 1, pat = 0) {
      const d = this.w.def;
      // a punch into the springs: back, muzzle up, sideways and a roll that follow the gun's spray pattern
      this.kickV += 0.035 * Math.min(2.5, d.recoil[0]) * recoilScale * (d.look.hand === 'pistol' ? 1.2 : 1) * 24;
      this.kickRotV += 0.06 * Math.min(3, d.recoil[0]) * recoilScale * 20;
      this.sideV += pat * 0.02 * d.recoil[1] * 20;
      this.rollV += pat * 0.08 * Math.min(2, d.recoil[1]) * recoilScale * 18;
      this.flashT = d.suppressed ? 0.03 : 0.05;
      this.flash.material.rotation = Math.random() * 6.28;
      const s = (d.suppressed ? 0.12 : 0.22) * (0.8 + Math.random() * 0.5) * (d.cls === 'pump' || d.cls === 'breach' || d.cls === 'sniper' ? 1.6 : 1);
      this.flash.scale.set(s, s, s);
      this.inspectT = 0; this.pullT = 0.11;
      this.heat = Math.min(1, (this.heat || 0) + 0.16);
      if (this.gun.moving.slide) this.slideT = 0.07;
      if (this.gun.moving.carrier) this.carrierT = 0.065;
      if (d.mode === 'auto' || d.mode === 'semi' || d.mode === 'burst') if (d.projectile === 'bullet' && d.cls !== 'revolver' && d.cls !== 'breach') this.eject();
    }
    eject() {
      const m = new Z.S.Mesh(this.casingGeo, GN.mats.brassMat());
      const p = this.gun.eject.getWorldPosition(new Z.M.Vector3());
      this.root.worldToLocal(p); m.position.copy(p);
      this.root.add(m);
      this.casings.push({ m, v: new Z.M.Vector3(0.9 + Math.random() * 0.6, 0.9 + Math.random() * 0.5, 0.2 + Math.random() * 0.3), r: new Z.M.Vector3(Math.random() * 20, Math.random() * 20, 0), t: 0 });
      if (this.casings.length > 14) { const c = this.casings.shift(); this.root.remove(c.m); }
    }
    startReload(dur) { this.reloadT = dur; this.reloadDur = dur; this.magDropped = false; this.seated = false; this.inspectT = 0; this.reloadEmpty = !!(this.w && this.w.mag === 0); const A = Z.Audio; this.plan = A && A.plan && this.w ? A.plan(this.w.def, this.reloadEmpty, this.w.def.reloadKind === 'shell') : null; this.planAt = 0; }
    startInspect() { if (this.reloadT <= 0 && this.cycleT <= 0) this.inspectT = 3.2; }
    cycle(dur) { this.cycleT = dur; this.cycleDur = dur; }
    update(dt, st) {
      const g = this.gun; if (!g) return;
      if (st.ads || st.sprint) this.inspectT = 0;
      this.heat = Math.max(0, (this.heat || 0) - dt * 0.22);
      if (this.heat > 0.35 && Math.random() < dt * this.heat * 5 && Z.FX && Z.FX.muzzleSmoke) {
        Z.FX.muzzleSmoke(g.muzzle.getWorldPosition(new Z.M.Vector3()), new Z.M.Vector3(0, 0.35, 0));
      }
      if (g.moving.flLens) g.moving.flLens.material = st.flashlight ? flashLensOnMat() : flashLensOffMat();
      // round 12: aiming starts gently, moves fast and settles without a jerk at either end (a critically damped spring
      // that is 95% there after the gun's own aiming time)
      { const T = Math.max(0.05, this.w.def.ads * (st.adsMul || 1)), w = 4.75 / T, to = st.ads ? 1 : 0; const n = Math.max(1, Math.ceil(dt * w * 4)), h = dt / n;
        for (let i = 0; i < n; i++) { this.adsV = (this.adsV || 0) + ((to - this.ads) * w * w - 2 * w * (this.adsV || 0)) * h; this.ads += this.adsV * h; }
        if (Math.abs(to - this.ads) < 0.002 && Math.abs(this.adsV) < 0.02) { this.ads = to; this.adsV = 0; } this.ads = clamp(this.ads, 0, 1); }
      this.sprint = damp(this.sprint, st.sprint ? 1 : 0, 9, dt);
      // Upgrade #17: True Barrel-to-Wall Proximity Retraction (prevents gun barrels clipping into walls/pillars!)
      this.wallPull = damp(this.wallPull || 0, st.wallPull || 0, 14, dt);
      const wp = this.wallPull;
      this.swap = Math.max(0, this.swap - dt * 3.2);
      // Overhaul 15: recoil and sway run on springs, so the gun punches back, overshoots a touch and settles,
      // and it lags behind turns, strafing and jumps (inertia) instead of sliding back at a fixed rate
      spring(this, 'kick', 'kickV', 0, 260, 22, dt); spring(this, 'kickRot', 'kickRotV', 0, 200, 18, dt);
      spring(this, 'side', 'sideV', 0, 180, 16, dt); spring(this, 'roll', 'rollV', 0, 160, 14, dt);
      spring(this, 'swayX', 'swayXV', clamp(-st.lookDX * 0.0009 - (st.latV || 0) * 0.0035, -0.05, 0.05), 110, 11, dt);
      spring(this, 'swayY', 'swayYV', clamp(st.lookDY * 0.0009 + clamp(st.vy || 0, -8, 8) * 0.0035, -0.05, 0.05), 110, 11, dt);
      const a = this.ads * (1 - wp * 0.75), arc = 4 * a * (1 - a), sp = this.sprint * (1 - a);
      const bobA = st.bob * (1 - a * 0.85);
      const pos = this.hip.clone().lerp(this.adsPos, a);
      const bT = st.breathT || 0;
      const spPumpX = Math.sin(st.bobPhase) * 0.036 * sp;
      const spPumpY = -Math.abs(Math.cos(st.bobPhase)) * 0.028 * sp;
      // Energetic Tactical Sprint canted posture + figure-8 momentum pump!
      pos.x += Math.sin(st.bobPhase) * 0.013 * bobA + this.swayX * (1 - a * 0.9) + this.side - sp * 0.075 + spPumpX - wp * 0.045 + Math.sin(bT * 0.85) * 0.0022 * (1 - a * 0.8);
      pos.y += -Math.abs(Math.cos(st.bobPhase)) * 0.013 * bobA - this.swayY * (1 - a * 0.9) + sp * 0.015 + spPumpY - wp * 0.058 - this.swap * 0.3 + Math.sin(bT * 1.7) * 0.0028 * (1 - a * 0.8) + st.landDip * 0.048;
      pos.z += this.kick * (1 - a * 0.4) + sp * 0.04 + wp * 0.165;
      // Round 6: a hurt arm can't carry the front of the gun: it sags, trembles and dips when you hurry
      if (st.hurt > 0.01) { const h = st.hurt; this.hurtT = (this.hurtT || 0) + dt; const q = this.hurtT; pos.y -= h * (0.012 + 0.004 * Math.sin(q * 9.1) * Math.sin(q * 2.3)) * (1 - a * 0.85); pos.x += h * 0.003 * Math.sin(q * 7.7 + 1) * (1 - a * 0.85); }
      // aimed in, the gun stays square to the eye (sway and roll fade out) so the sights line up
      const steady = 1 - a * 0.95;
      let rx = this.kickRot * (1 - a * 0.5) + this.swayY * 2.2 * steady + this.swap * -0.8 + sp * 0.28 + wp * 0.36 - (st.hurt || 0) * (0.05 + 0.02 * Math.sin((this.hurtT || 0) * 6.3)) * (1 - a);
      let ry = this.swayX * 2.8 * steady + sp * 0.78 + wp * 0.55 + (this.hipYaw || 0) * (1 - a) * (1 - sp);
      // on the way up to the eye the gun swings in a shallow arc and cants a little
      if (this.w.def.look.hand !== 'pistol') rx += 0.055 * (1 - a) * (1 - sp); // the stock sits down by the shoulder, out of view
      pos.y -= arc * 0.012; pos.x += arc * 0.006; pos.z += arc * 0.012;
      let rz = (Math.sin(st.bobPhase) * 0.024 * bobA + sp * 0.48 + st.lean * -0.25 + (st.strafe || 0) * -0.09) * steady + wp * 0.22 + this.roll * (1 - a * 0.7) - this.swayX * 1.4 * steady - arc * 0.07;
      // Pass 28: Smooth Weapon Inspect [I] choreography (tilt across viewport to admire receiver, rails & bolt)
      if (this.inspectT > 0) {
        this.inspectT = Math.max(0, this.inspectT - dt);
        const u = 1 - this.inspectT / 3.2;
        const env = Math.sin(Math.min(1, u * 4.5) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - u) * 4.5) * Math.PI * 0.5);
        const turn = Math.sin(u * Math.PI * 2) * 0.42;
        pos.x -= 0.085 * env; pos.y += 0.025 * env; pos.z += 0.035 * env;
        ry += (0.82 + turn * 0.4) * env; rz += (0.55 - turn * 0.65) * env; rx += 0.14 * env;
      }
      // round 12: reloads. The off hand goes to the magazine, takes it out, fetches a full one from the vest and pushes
      // it home, then works the slide or charging handle if the gun ran dry. The magazine rides in the hand, so hand
      // and gun never part except when they should. All in the gun's own space; the way there and back is eased.
      let rackK = 0, magOut = 0, magShow = true;
      const LH = this._lt || (this._lt = new Z.M.Vector3()), Hd = GN.holdsOf(g), PS = Z.Hands.POSES, grip = Hd.mag ? Hd.mag.at : g.loadP, seg = (k, k0, k1) => { const u = clamp((k - k0) / (k1 - k0), 0, 1); return u * u * (3 - 2 * u); };
      GN.workHolds(g); LH.copy(Hd.L.at); let tight = 0, hA = Hd.L, hB = Hd.L, hk = 0; // the off hand is between hold A and hold B
      const reloading = this.reloadT > 0;
      this.tilt = damp(this.tilt || 0, reloading && this.reloadT > 0.22 ? 1 : 0, reloading ? 9 : 8, dt);
      if (reloading) {
        this.reloadT -= dt;
        const k = 1 - clamp(this.reloadT / Math.max(0.1, this.reloadDur), 0, 1); while (this.plan && this.planAt < this.plan.length && k >= this.plan[this.planAt][0]) { const q = this.plan[this.planAt++]; Z.Audio.part(q[1], this.w.def, q[2]); } // each part is heard as the hand does it
        // the vest, low and left of the view, in the gun's space (from where the gun was last frame)
        const pouch = this._po || (this._po = new Z.M.Vector3()); pouch.set(-0.13, -0.44, -0.20); this.root.localToWorld(pouch); this.holder.worldToLocal(pouch);
        const bez = (u, A, M, C) => { const v = 1 - u; LH.set(v * v * A.x + 2 * u * v * M.x + u * u * C.x, v * v * A.y + 2 * u * v * M.y + u * u * C.y, v * v * A.z + 2 * u * v * M.z + u * u * C.z); };
        const below = this._be || (this._be = new Z.M.Vector3()); below.set(grip.x - 0.02, grip.y - 0.17, grip.z + 0.03);
        if (this.w.def.reloadKind === 'shell') { // one shell a time: from the vest to the port, thumbed in
          if (k < 0.5) bez(seg(k, 0, 0.5), pouch, below, g.loadP); else if (k < 0.64) { LH.copy(g.loadP); LH.z -= 0.03 * seg(k, 0.5, 0.64); } else bez(seg(k, 0.64, 1), g.loadP, below, pouch);
          this.shellK = k < 0.62 ? 1 : 0; tight = 0.5; hA = hB = Hd.shell;
        } else {
          const S = Hd.L.at, rack = this.reloadEmpty && g.rackP, M = Hd.mag || Hd.shell;
          const kI = 0.655; // the game plays the click of the magazine seating here
          if (k < 0.1) { LH.copy(S).lerp(grip, seg(k, 0, 0.1)); hB = M; hk = seg(k, 0, 0.1); }
          else if (k < 0.36) hA = hB = M, bez(seg(k, 0.1, 0.36), grip, below, pouch);
          else if (k < kI) hA = hB = M, bez(seg(k, 0.4, kI), pouch, below, grip);
          else if (rack && k < 0.69) hA = hB = M, LH.copy(grip);
          else if (rack) { hA = k < 0.81 ? M : Hd.rack; hB = k < 0.81 ? Hd.rack : Hd.L; hk = k < 0.81 ? seg(k, 0.69, 0.80) : seg(k, 0.89, 1.0); rackK = Math.sin(Math.PI * clamp((k - 0.81) / 0.08, 0, 1)); LH.copy(k < 0.81 ? grip : S).lerp(g.rackP, k < 0.81 ? seg(k, 0.69, 0.81) : 1 - seg(k, 0.88, 1.0)); LH.z += rackK * 0.045; }
          else { LH.copy(grip).lerp(S, seg(k, 0.72, 0.95)); hA = M; hk = seg(k, 0.72, 0.95); }
          tight = k > 0.09 && k < 0.72 ? 1 : 0.4;
          if (g.magGrip) {
            if (k >= 0.1 && k < kI) magOut = 1;
            if (k > 0.27 && k < 0.42) magShow = false;
          }
          if (k > 0.24 && !this.magDropped) { this.magDropped = true; if (g.magGrip) this.dropEmptyMag(); }
          if (k > kI && !this.seated) { this.seated = true; this.kickV -= 0.5; this.kickRotV += 0.9; this.rollV -= 0.6; } // the bump of it going home
        }
      } else this.shellK = 0;
      {
        const T = this.tilt, sh = this.w.def.reloadKind === 'shell';
        // brought up and in, muzzle raised, the underside turned toward the off hand so you see what it does
        pos.y += T * (sh ? 0.045 : 0.05); pos.x -= T * 0.035; pos.z -= T * (this.w.def.look.hand === 'pistol' ? 0.03 : 0.08);
        rz -= T * (sh ? 0.55 : 0.42); rx += T * (sh ? 0.2 : 0.3); ry += T * (sh ? 0.16 : 0.2);
        if (rackK) { rx += rackK * 0.06; pos.z += rackK * 0.008; }
        if (this.w.def.cls === 'breach' || (this.w.def.cls === 'launcher' && !g.moving.mag.children.length)) rx -= T * 0.5;
      }
      // the hand has weight: it follows its path closely when it holds the magazine and trails a little otherwise
      if (!this.lh) this.lh = LH.clone(); else { const f = 1 - Math.exp(-dt * (reloading ? 22 + tight * 60 : 16)); this.lh.lerp(LH, f); }
      { // which way it is turned and how its fingers are closed go the same way; between two holds it opens
        const f = this.lq ? 1 - Math.exp(-dt * (reloading ? 30 : 16)) : 1, fp = this.lq ? 1 - Math.exp(-dt * 26) : 1; if (!this.lq) this.lq = new Z.M.Quaternion(); _pq.copy(hA.q).slerp(hB.q, hk); this.lq.slerp(_pq, f); this.lo.lerp(_t1.copy(hA.off).lerp(hB.off, hk), f);
        const P = this._lp || (this._lp = new Float32Array(20)), gap = 4 * hk * (1 - hk) * 0.75; Z.Hands.mix(P, hA.pose, hB.pose, hk); if (gap > 0.01) Z.Hands.mix(P, P, PS.open, gap); Z.Hands.ease(this.armL.pose, P, fp);
      }
      const mg = g.moving.mag;
      if (magOut) { mg.position.set(this.lh.x - grip.x, this.lh.y - grip.y, this.lh.z - grip.z); mg.rotation.x = clamp(-mg.position.y * 1.6, 0, 0.5) * 0.6; } else { mg.position.set(0, 0, 0); mg.rotation.x = 0; }
      mg.visible = magShow;
      // pump / bolt / lever cycling
      if (this.cycleT > 0) {
        this.cycleT -= dt; const k = 1 - clamp(this.cycleT / this.cycleDur, 0, 1), s2 = Math.sin(k * Math.PI);
        if (g.moving.pump) g.moving.pump.position.z = s2 * 0.08;
        if (g.moving.bolt) { const th = -Math.min(1, s2 * 2) * 1.1, by = g.boreY; g.moving.bolt.rotation.z = th; g.moving.bolt.position.set(by * Math.sin(th), by - by * Math.cos(th), Math.max(0, s2 * 2 - 1) * 0.08); rz += s2 * 0.12; }
        if (g.moving.lever) g.moving.lever.rotation.x = s2 * 0.9;
        if (g.moving.string) g.moving.string.scale.z = 1 - s2 * 0.2;
        rx += s2 * 0.08;
      } else { if (g.moving.pump) g.moving.pump.position.z = 0; if (g.moving.bolt) { g.moving.bolt.rotation.z = 0; g.moving.bolt.position.set(0, 0, 0); } if (g.moving.lever) g.moving.lever.rotation.x = 0; }
      if (g.moving.arrow) g.moving.arrow.visible = this.w.mag > 0 && this.reloadT <= 0;
      if (g.moving.slide) { this.slideT = Math.max(0, (this.slideT || 0) - dt); g.moving.slide.position.z = Math.max(this.slideT > 0 ? 0.032 : (this.w.mag === 0 && rackK < 0.1) ? 0.032 : 0, rackK * 0.038); }
      if (g.moving.carrier) { this.carrierT = Math.max(0, (this.carrierT || 0) - dt); g.moving.carrier.position.z = Math.max(this.carrierT > 0 ? 0.048 * (this.carrierT / 0.065) : 0, rackK * 0.052); }

      // Pillar 2: Visible 3D First-Person Melee Tool Swing Arc + Hitstop Freeze-Frame!
      let meleeActive = false;
      if (this.hitstopT > 0) {
        this.hitstopT = Math.max(0, this.hitstopT - dt);
        meleeActive = this.meleeT > 0;
      } else if (this.meleeT > 0) {
        this.meleeT = Math.max(0, this.meleeT - dt);
        meleeActive = this.meleeT > 0;
      }
      if (meleeActive) {
        const mk = 1 - clamp(this.meleeT / Math.max(0.1, this.meleeDur), 0, 1);
        const gunDip = Math.sin(Math.min(1, mk * 4) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - mk) * 3.5) * Math.PI * 0.5);
        pos.y -= 0.36 * gunDip; pos.x += 0.12 * gunDip; rx -= 0.75 * gunDip;
        const S = this.swing, D = this._md || (this._md = new Z.M.Vector3()), E = this._me || (this._me = new Z.M.Vector3()), H = this._mh || (this._mh = new Z.M.Vector3());
        swingAt(this.swingKeys, 'p', mk, H); swingAt(this.swingKeys, 'd', mk, D).normalize(); swingAt(this.swingKeys, 'e', mk, E);
        E.addScaledVector(D, -E.dot(D)).normalize(); if (this.meleeId === 'crowbar') E.multiplyScalar(-1); // its claw is on the other side
        _px.crossVectors(D, E); _pm.makeBasis(_px, D, E);
        this.meleeHolder.visible = true;
        this.meleeHolder.quaternion.setFromRotationMatrix(_pm); this.meleeHolder.position.copy(H).addScaledVector(D, -S.grip);
      } else {
        this.meleeHolder.visible = false;
      }

      // a throw: the gun drops aside in one hand while the other does the throwing
      let thK = -1;
      if (this.throwT > 0) { this.throwT = Math.max(0, this.throwT - dt); if (this.throwT > 0) { thK = 1 - this.throwT / this.throwDur; const e = seg(thK, 0, 0.2) * (1 - seg(thK, 0.62, 1)); pos.y -= 0.075 * e; pos.x += 0.05 * e; pos.z += 0.03 * e; rx -= 0.16 * e; rz -= 0.22 * e; ry += 0.10 * e; } }
      if (this.throwMesh) this.throwMesh.visible = thK >= 0 && thK < THROW_HIT;
      let usK = -1; if (this.useT > 0) { this.useT = meleeActive || reloading || thK >= 0 || a > 0.5 ? 0 : Math.max(0, this.useT - dt); if (this.useT > 0) { usK = 1 - this.useT / this.useDur; const e = seg(usK, 0, 0.18) * (1 - seg(usK, 0.75, 1)); pos.y -= 0.05 * e; pos.x += 0.035 * e; rx -= 0.10 * e; rz -= (this.useWrap ? -0.35 : 0.16) * e; } }
      if (this.useMesh) this.useMesh.visible = usK >= 0;
      // Pillar 2: Visible Left-Hand Fence/Window Vaulting Animation!
      const vk = st.vaultK || 0;
      if (vk > 0.001) {
        const ve = Math.sin(vk * Math.PI);
        pos.x += 0.11 * ve; pos.y -= 0.12 * ve; rz -= 0.45 * ve; rx -= 0.25 * ve;
      }

      this.holder.position.copy(pos); this.holder.rotation.set(rx, ry, rz);
      this.holder.visible = true; this.armR.visible = this.armL.visible = true;
      // arms follow the hand anchors (or melee tool handle / vaulting hand!)
      this.holder.updateMatrixWorld(true);
      const hr = this._hr || (this._hr = new Z.M.Vector3()), hl = this._hl || (this._hl = new Z.M.Vector3()), hq = this._hq || (this._hq = this.holder.quaternion.clone()), rq = this._rq || (this._rq = new Z.M.Quaternion()), lq2 = this._lq2 || (this._lq2 = new Z.M.Quaternion()), RP = this._rp || (this._rp = new Float32Array(20)), HD = Z.Hands;
      hq.setFromEuler(this.holder.rotation); hr.copy(Hd.R.p); rq.copy(Hd.R.q); RP.set(Hd.R.pose); hl.copy(this.lh).add(this.lo);
      { // the first finger: on the trigger, pulls as the gun fires, and lies along the frame when you run or load
        this.pullT = Math.max(0, (this.pullT || 0) - dt); const off = this.offT = damp(this.offT || 0, sp > 0.3 || reloading || this.inspectT > 0 || this.cycleT > 0.12 ? 1 : 0, 14, dt), pull = this.pullT > 0 ? 1 : 0; this.pull = damp(this.pull || 0, pull, 40, dt);
        RP[1] += this.pull * 0.05 * (1 - off); RP[2] += this.pull * 0.13 * (1 - off); RP[3] += this.pull * 0.08; if (off > 0.01) { RP[0] = lerpN(RP[0], RP[0] + 0.05, off); RP[1] = lerpN(RP[1], Math.max(-0.05, RP[1] - 0.45), off); RP[2] = lerpN(RP[2], 0.16, off); RP[3] = lerpN(RP[3], 0.10, off); }
      }
      if (this.cycleT > 0) { // the hand that works the action stays on it
        const ck = 1 - clamp(this.cycleT / this.cycleDur, 0, 1), on = seg(ck, 0, 0.18) * (1 - seg(ck, 0.82, 1));
        if (g.moving.pump) hl.z += g.moving.pump.position.z;
        if (g.moving.bolt) { const bp = g.moving.bolt.position, th = g.moving.bolt.rotation.z, kx = 0.075, ky = g.boreY + 0.01, B = Hd.bolt; _t1.set(kx * Math.cos(th) - ky * Math.sin(th) + bp.x, kx * Math.sin(th) + ky * Math.cos(th) + bp.y, g.recB - 0.08 + bp.z).add(B.off); hr.lerp(_t1, on); rq.slerp(B.q, on); HD.mix(RP, RP, B.pose, on); }
        if (g.moving.lever) { const la = g.moving.lever.rotation.x; hr.y -= la * 0.035; hr.z -= la * 0.05; }
      }
      this.holder.localToWorld(hr); this.root.worldToLocal(hr); this.holder.localToWorld(hl); this.root.worldToLocal(hl); rq.premultiply(hq); lq2.copy(hq).multiply(this.lq);
      // a shell in the off hand
      if (this.shellK > 0 && !this.shellMesh) { const sg = Z.Geo.cylinder(0.0085, 0.0085, 0.05, 12); this.shellMesh = new Z.S.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x8a1c14, roughness: 0.55 })); const bs = new Z.S.Mesh(Z.Geo.cylinder(0.0092, 0.0092, 0.014, 12).translate(0, -0.024, 0), GN.mats.brassMat()); this.shellMesh.add(bs); this.shellMesh.frustumCulled = bs.frustumCulled = false; this.root.add(this.shellMesh); }
      if (this.shellMesh) { this.shellMesh.visible = this.shellK > 0 && this.w.def.cls === 'pump'; this.shellMesh.position.copy(this.lh); this.holder.localToWorld(this.shellMesh.position); this.root.worldToLocal(this.shellMesh.position); this.shellMesh.rotation.set(-Math.PI / 2 + rx, 0, rz * 0.5); }
      // forearms run from the hand back to elbows held low at the sides, so they never cross the view
      if (meleeActive) {
        const T = GN.toolHold(this.meleeId), mh = this.meleeHolder; hr.copy(T.R.p).applyQuaternion(mh.quaternion).add(mh.position); rq.copy(mh.quaternion).multiply(T.R.q); RP.set(T.R.pose); _t1.set(0.30, -0.42, 0.62).multiplyScalar(0.30).add(hr); rollGrip(hr, rq, mh.position, this._md, _t1); placeArm(this.armR, hr, rq, _t1);
        HD.ease(this.armR.pose, RP, 1);
        if (this.swing.two) { hl.copy(T.L.p).applyQuaternion(mh.quaternion).add(mh.position); lq2.copy(mh.quaternion).multiply(T.L.q); this.armL.pose.set(T.L.pose); rollGrip(hl, lq2, mh.position, this._md, _t1.set(-0.42, -0.50, 0.55).multiplyScalar(0.30).add(hl)); }
      } else { HD.ease(this.armR.pose, RP, 1 - Math.exp(-dt * 40)); placeArm(this.armR, hr, rq, _t1.set(0.27 + sp * 0.05, -0.40 - sp * 0.04, 0.02 + this.kick)); }
      if (vk > 0.001) { // the flat of the hand on the sill
        const ve = Math.sin(vk * Math.PI); hl.set(-0.20 + ve * 0.06, -0.10 + ve * 0.05 - vk * 0.10, -0.27 - ve * 0.18); lq2.setFromRotationMatrix(_pm.makeBasis(_px.set(-0.97, 0, 0.24), _py.set(0.24, 0.10, 0.96).normalize(), _pz.crossVectors(_px, _py).normalize())); HD.ease(this.armL.pose, PS.flat, 1 - Math.exp(-dt * 30)); placeArm(this.armL, hl, lq2, _t1.set(-0.30, -0.45, 0.05));
      } else if (thK >= 0) {
        const H = this._mh || (this._mh = new Z.M.Vector3()), D = this._md || (this._md = new Z.M.Vector3()), tm = this.throwMesh, T = GN.toolHold(this.throwKind === 'fire' ? 'fire' : 'bomb'); swingAt(THROW, 'p', thK, H); swingAt(THROW, 'd', thK, D).normalize();
        // the thing stands along D, turned so the fingers wrap over it from behind
        _pz.set(0, 0, 1).addScaledVector(D, -D.z); if (_pz.lengthSq() < 0.02) _pz.set(0, 1, 0).addScaledVector(D, -D.y); _pz.normalize(); _px.crossVectors(D, _pz); tm.quaternion.setFromRotationMatrix(_pm.makeBasis(_px, D, _pz)); tm.position.copy(H).addScaledVector(D, 0.012);
        hl.copy(T.L.p).applyQuaternion(tm.quaternion).add(tm.position); lq2.copy(tm.quaternion).multiply(T.L.q); const go = seg(thK, THROW_HIT - 0.03, THROW_HIT + 0.05); HD.mix(this.armL.pose, T.L.pose, PS.open, go); placeArm(this.armL, hl, lq2, _t1.set(-0.30, -0.80, 0.55).multiplyScalar(0.3).add(hl));
      } else if (usK >= 0) {
        const H = this._mh || (this._mh = new Z.M.Vector3()), D = this._md || (this._md = new Z.M.Vector3()), um = this.useMesh, T = GN.toolHold(this.useId), K = this.useWrap ? WRAP : MOUTH; swingAt(K, 'p', usK, H); swingAt(K, 'd', usK, D).normalize();
        if (this.useWrap) { const w = seg(usK, 0.24, 0.32) * (1 - seg(usK, 0.74, 0.82)), q = (usK - 0.26) * 34; H.x += Math.cos(q) * 0.035 * w; H.y += Math.sin(q) * 0.040 * w; } else if (usK > 0.46 && usK < 0.72) H.y += Math.sin((usK - 0.46) * 72) * 0.004; // swallowing
        _pz.set(0, 0.35, 1).addScaledVector(D, -(D.z + D.y * 0.35)); if (_pz.lengthSq() < 0.02) _pz.set(0, 1, 0).addScaledVector(D, -D.y); _pz.normalize(); _px.crossVectors(D, _pz); um.quaternion.setFromRotationMatrix(_pm.makeBasis(_px, D, _pz)); um.position.copy(H);
        hl.copy(T.L.p).applyQuaternion(um.quaternion).add(H); lq2.copy(um.quaternion).multiply(T.L.q); _t1.set(-0.34, -0.62, 0.10); rollGrip(hl, lq2, H, D, _t1); HD.ease(this.armL.pose, T.L.pose, 1 - Math.exp(-dt * 30)); placeArm(this.armL, hl, lq2, _t1);
      } else placeArm(this.armL, hl, lq2, meleeActive && this.swing.two ? _t1.set(-0.42, -0.50, 0.55).multiplyScalar(0.30).add(hl) : _t1.set(-0.24, -0.52, -0.06));
      // muzzle flash (brighter punch illuminating gun slide & surroundings!)
      this.flashT = Math.max(0, (this.flashT || 0) - dt);
      this.flash.visible = this.flashT > 0; this.light.intensity = this.flashT > 0 ? (this.w.def.suppressed ? 1.0 : 6.2) : 0;
      // Live world-projected Tactical Laser Sight beam + glowing target dot!
      const showLaser = !!(st.laser && !meleeActive && vk <= 0.01 && this.root.visible && this.reloadT <= 0 && this.swap <= 0.15 && !this.w.def.look.bow && this.sprint < 0.65);
      if (this.laserBeam && this.laserDot) {
        if (showLaser && Z.World && Z.World.ray) {
          const isGreen = this.w.def.look.laser === 'green';
          if (isGreen) { this.laserMat.color.setRGB(0.35, 3.6, 0.75); this.laserDot.material.color.setRGB(0.6, 6.2, 1.4); }
          else { this.laserMat.color.setRGB(3.6, 0.22, 0.16); this.laserDot.material.color.setRGB(6.5, 0.42, 0.25); }
          const org = g.muzzle.getWorldPosition(new Z.M.Vector3());
          const camPos = this.camera.getWorldPosition(new Z.M.Vector3());
          const aimDir = this.camera.getWorldDirection(new Z.M.Vector3());
          const maxD = 65;
          let hitD = maxD, hitPt = null;
          const wh = Z.World.ray(camPos, aimDir, maxD);
          if (wh && wh.t < hitD) { hitD = wh.t; hitPt = camPos.clone().addScaledVector(aimDir, wh.t - 0.03); }
          if (Z.Zombies && Z.Zombies.rayHit) {
            const zh = Z.Zombies.rayHit(camPos, aimDir, hitD);
            if (zh && zh.t < hitD) { hitD = zh.t; hitPt = zh.point.clone().addScaledVector(aimDir, -0.03); }
          }
          const endPt = hitPt || camPos.clone().addScaledVector(aimDir, maxD);
          const beamLen = Math.max(0.05, org.distanceTo(endPt));
          this.laserBeam.position.copy(org);
          this.laserBeam.lookAt(endPt);
          this.laserBeam.scale.set(1, 1, beamLen);
          this.laserBeam.visible = beamLen > 0.2;
          if (hitPt) {
            const dotS = clamp(0.055 + hitD * 0.006, 0.055, 0.34);
            this.laserDot.position.copy(hitPt);
            this.laserDot.scale.set(dotS, dotS, 1);
            this.laserDot.visible = true;
          } else {
            this.laserDot.visible = false;
          }
        } else {
          this.laserBeam.visible = false;
          this.laserDot.visible = false;
        }
      }
      // Upgrade #18: Ejected 3D brass casings with floor bounce physics + sustained barrel heat mirage smoke!
      for (let i = this.casings.length - 1; i >= 0; i--) {
        const c = this.casings[i]; c.t += dt; c.v.y -= 7.5 * dt;
        c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += c.r.x * dt; c.m.rotation.y += c.r.y * dt;
        if (c.m.position.y < -1.18 && c.v.y < 0) {
          c.m.position.y = -1.18; c.v.y = Math.abs(c.v.y) * 0.38; c.v.x *= 0.58; c.v.z *= 0.58; c.r.multiplyScalar(0.65);
          if (!c.clinked && Z.Audio && Z.Audio.casingClink) { c.clinked = true; Z.Audio.casingClink(st.surface || Z.Audio.under || 'concrete'); }
        }
        if (c.t > 1.05) { this.root.remove(c.m); this.casings.splice(i, 1); }
      }
      // Physical world-space dropped empty magazines bouncing on the floor!
      if (this.droppedMags && this.droppedMags.length) {
        const W = Z.World;
        for (let i = this.droppedMags.length - 1; i >= 0; i--) {
          const dm = this.droppedMags[i]; dm.t += dt; dm.v.y -= 13.5 * dt;
          dm.m.position.addScaledVector(dm.v, dt);
          dm.m.rotation.x += dm.r.x * dt; dm.m.rotation.y += dm.r.y * dt; dm.m.rotation.z += dm.r.z * dt;
          const gy = W && W.groundAt ? W.groundAt(dm.m.position.x, dm.m.position.z, dm.m.position.y + 0.5) + 0.03 : 0;
          if (dm.m.position.y < gy && dm.v.y < 0) {
            dm.m.position.y = gy; dm.v.y = Math.abs(dm.v.y) * 0.32; dm.v.x *= 0.52; dm.v.z *= 0.52; dm.r.multiplyScalar(0.45);
            if (!dm.bounced) { dm.bounced = true; Z.Audio && Z.Audio.magDrop && Z.Audio.magDrop(dm.m.position, Z.Ground ? Z.Ground.at(dm.m.position.x, dm.m.position.z, dm.m.position.y).mat : 'concrete'); }
          }
          if (dm.t > 12) { this.scene.remove(dm.m); this.droppedMags.splice(i, 1); }
        }
      }
    }
  };
})();
