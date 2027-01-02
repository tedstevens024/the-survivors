// What it takes to break things (the owner, 2027-01-01: every material its own strength, harder or easier by the tool, for
// people, the dead and animals alike). One table: how much of a blow each material feels from each way of hitting it. 1 is
// the right tool for the job; hardly anything means: find a better one. Everything that breaks something asks here.
(() => {
  'use strict';
  const Z = window.Z, { min, max } = Math, GR = (Z.Grit = {});
  //             hay   glass plaster wood  brick concrete rock  metal
  const MATS = ['hay', 'glass', 'plaster', 'wood', 'brick', 'concrete', 'rock', 'metal'], T = {
    hands:    [0.50, 1.00, 0.30, 0.10, 0.015, 0.004, 0.004, 0.015],
    knife:    [1.40, 1.00, 0.45, 0.16, 0.02, 0.010, 0.015, 0.03],
    machete:  [1.80, 1.00, 0.80, 0.75, 0.05, 0.02, 0.03, 0.08],
    axe:      [1.40, 1.30, 1.30, 1.85, 0.30, 0.11, 0.16, 0.30],
    crowbar:  [0.80, 1.50, 1.50, 1.25, 0.65, 0.24, 0.28, 1.60],
    sledge:   [0.80, 2.00, 2.00, 1.25, 1.85, 0.95, 1.50, 0.95],
    pick:     [0.70, 1.50, 1.30, 0.80, 1.60, 0.85, 1.95, 0.70],
    small:    [0.50, 1.00, 1.10, 0.55, 0.22, 0.08, 0.08, 0.16], // pistols and submachine guns
    rifle:    [0.60, 1.00, 1.50, 1.00, 0.55, 0.26, 0.24, 0.45],
    buck:     [0.90, 1.00, 1.70, 0.90, 0.32, 0.11, 0.10, 0.22],
    heavy:    [0.80, 1.00, 1.80, 1.30, 0.85, 0.50, 0.45, 0.80], // machine guns and the big rifles
    arrow:    [0.40, 1.00, 0.40, 0.12, 0.01, 0.00, 0.00, 0.01],
    blast:    [1.40, 1.50, 1.30, 1.20, 1.00, 0.72, 0.80, 0.80],
    vehicle:  [1.20, 1.50, 1.50, 1.30, 0.85, 0.42, 0.35, 0.90],
    claws:    [0.90, 1.00, 0.90, 0.50, 0.07, 0.00, 0.00, 0.03], // the dead, and the paws of a wolf or a big cat
    brutes:   [1.30, 1.50, 1.70, 1.35, 0.55, 0.13, 0.12, 0.35], // a brute, a juggernaut, a bear
    bosses:   [1.50, 1.50, 2.20, 1.90, 1.10, 0.45, 0.50, 0.80],
  };
  GR.TABLE = T; GR.MATS = MATS; GR.NAMES = { plaster: 'plaster', wood: 'wood', brick: 'brick', concrete: 'concrete', rock: 'rock', metal: 'metal', hay: 'hay', glass: 'glass' };
  // what a breakable thing is made of
  GR.of = (d) => { if (!d) return 'wood'; const k = d.kind || ''; if (k === 'wallConcrete' || k === 'barrier' && d.mat !== 'metal' && d.mat !== 'wood') return 'concrete'; if (k === 'wallBrick') return 'brick'; if (k === 'wallInterior') return 'plaster'; if (k === 'rock') return 'rock'; if (k === 'bale') return 'hay'; const m = d.mat; return m === 'metal' || m === 'hay' || m === 'glass' || m === 'concrete' || m === 'brick' || m === 'plaster' ? m : m === 'stone' ? 'brick' : 'wood'; };
  GR.matOf = (m) => (T.hands[MATS.indexOf(m)] != null ? m : m === 'stone' ? 'brick' : m === 'cloth' || m === 'leaf' ? 'hay' : m === 'dirt' ? 'rock' : 'wood');
  GR.k = (mat, by) => { const row = T[by]; if (!row) return 1; const i = MATS.indexOf(mat); return i < 0 ? 1 : row[i]; };
  // a wall is a great deal more of it than a chair: tools and hands need some work to get through one
  const WALL = { hands: 0.5, knife: 0.3, machete: 0.3, axe: 0.3, crowbar: 0.2, sledge: 0.19, pick: 0.19, claws: 0.5, brutes: 0.4, bosses: 0.8 };
  GR.on = (d, by) => GR.k(GR.of(d), by) * (WALL[by] && d && /^wall/.test(d.kind || '') ? WALL[by] : 1);
  // which row a gun, a tool or a creature is
  GR.gun = (w) => { const d = w && (w.def || w); if (!d) return 'small'; if (d.snd && d.snd.bow) return 'arrow'; if (d.look && d.look.bow) return 'arrow'; return { sniper: 'heavy', lmg: 'heavy', special: 'heavy', launcher: 'heavy', battle: 'rifle', ar: 'rifle', carbine: 'rifle', dmr: 'rifle', lever: 'rifle', pump: 'buck', autoshot: 'buck', breach: 'buck' }[d.cls] || 'small'; };
  GR.dead = (type) => (type === 'boss' || type === 'apex' ? 'bosses' : type === 'brute' || type === 'juggernaut' || type === 'demolisher' ? 'brutes' : 'claws');
  GR.beast = (kind) => (/bear|moose|bison|boar/.test(kind || '') ? 'brutes' : 'claws');
  // one blow at whatever a ray met, whoever gives it: your own building, a wall, a pane, a fence or a stack of crates.
  // Gives back what it struck, or null when there is nothing there that could ever break for them
  GR.breaks = (c, by) => !!c && !c.vehicle && !c.body && (c.struct ? c.struct.hp > 0 : c.destruct ? c.destruct.alive && !(by === 'claws' && c.destruct.kind === 'wreck') && GR.on(c.destruct, by) > 0.004 : c.bit ? true : c.mat === 'glass' ? true : !!(Z.Frac && Z.Frac.loose(c)) && GR.k(GR.matOf(c.mat), by) > 0.02);
  GR.hit = (h, dmg, by, at, dir, o = {}) => { const c = h && h.col; if (!GR.breaks(c, by)) return null;
    if (c.struct) { Z.Base.damage(c.struct, dmg * min(1.6, GR.built(c.struct, by) * 2)); return 'struct'; } if (c.mat === 'glass' && !c.destruct) { if (Z.Glass) Z.Glass.hit(c, at, dir); return 'glass'; }
    const q = Object.assign({ player: false, by }, o); if (c.bit) { Z.Destruct.hitBit(c.bit, dmg, at, dir, q); return 'bit'; } if (c.destruct) { Z.Destruct.damage(c.destruct, dmg, at, dir, q); return 'wall'; } Z.Frac.knock(c, dmg * GR.k(GR.matOf(c.mat), by) * 0.6, at, dir, {}); return 'loose'; };
  // many hands: each one more at the same wall makes every blow count for more
  GR.crowd = (n) => 1 + min(8, max(0, n)) * 0.15;
  // the best thing you could bring to it, for the word of advice
  GR.best = (mat) => ({ hay: 'a blade', glass: 'anything', plaster: 'a sledgehammer', wood: 'an axe', brick: 'a sledgehammer', concrete: 'a sledgehammer or explosives', rock: 'a sledgehammer', metal: 'a crowbar' })[mat] || 'a better tool';
  let told = 0; GR.advise = (mat, by) => { const k = GR.k(mat, by), t = performance.now(); if (k >= 0.2 || t - told < 9000 || !Z.Game || !Z.Game.msg) return; told = t; Z.Game.msg(`This is ${GR.NAMES[mat] || mat}. Bring ${GR.best(mat)}.`); };
  // the walls you built yourself, by what they are made of (0 wood, 1 and 2 stone and brick, 3 and up metal)
  GR.built = (s, by) => max(0.1, GR.k(s && s.tier >= 3 ? 'metal' : s && s.tier >= 1 ? 'brick' : 'wood', by));
})();
