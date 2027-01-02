// How each of the dead fights (the owner, 2027-01-01: every zombie at least five attacks of its own, each doing its own
// damage). MOVES lists them by type: which motion it is made of, how hard it hits against that type's own strength, how long
// it winds up (so you can read it and step away), when it lands, and what it does to you: a shove, a grip that holds you, a
// blow to the legs. The motions are two poses each, drawn back and gone through, mirrored for either arm; zombie.js plays
// them over the walk and asks here what to do next and whether a blow landed.
(() => {
  'use strict';
  const Z = window.Z, { clamp, angDiff } = Z, { min, max, hypot, sin, cos, atan2, random, PI } = Math, AT = (Z.Attacks = {});
  const ez = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  // ---------------------------------------------------------------- the motions
  // S: the striking arm, O: the other one: x lifts it forward (minus), o takes it outward, f bends the elbow (minus).
  // fold: bow; tw: the shoulders turned back (minus) or through; nk, hd: neck and head; dy: sink; dz: reach forward; T, K: thigh
  // and knee of the striking side, P, Q of the other. both: both arms alike. Each: [drawn back, gone through]
  const M = {
    rake: [{ Sx: -2.15, So: 1.0, Sf: -1.25, Ox: -0.9, Of: -0.7, fold: -0.12, tw: -0.34 }, { Sx: -1.5, So: -0.55, Sf: -0.35, Ox: -1.05, Of: -1.1, fold: 0.24, tw: 0.42, T: -0.35, K: 0.4 }],
    hook: [{ Sx: -1.45, So: 1.35, Sf: -0.9, Ox: -0.7, Of: -0.9, tw: -0.62, dy: -0.03 }, { Sx: -1.5, So: -0.75, Sf: -0.5, Ox: -0.4, Oo: 0.4, Of: -0.8, tw: 0.66, fold: 0.1, T: -0.3, K: 0.35 }],
    back: [{ Sx: -1.35, So: -0.85, Sf: -1.45, Ox: -0.5, Of: -0.6, tw: 0.58 }, { Sx: -1.45, So: 1.25, Sf: -0.12, Ox: -0.3, Oo: 0.5, tw: -0.62, fold: 0.06 }],
    hammer: [{ both: 1, Sx: -2.8, So: 0.3, Sf: -0.95, fold: -0.34, T: 0.1 }, { both: 1, Sx: -1.4, So: -0.12, Sf: -0.18, fold: 0.5, dy: -0.10, T: -0.4, K: 0.5 }],
    upper: [{ Sx: 0.45, So: 0.3, Sf: -1.3, Ox: -0.8, Of: -1.2, fold: 0.28, tw: -0.45, dy: -0.13, T: -0.4, K: 0.7, P: -0.3, Q: 0.6 }, { Sx: -2.25, So: -0.1, Sf: -1.15, Ox: -0.3, Oo: 0.3, fold: -0.18, tw: 0.44 }],
    jab: [{ Sx: -0.5, So: 0.2, Sf: -2.05, Ox: -0.9, Of: -1.2, tw: -0.5 }, { Sx: -1.58, So: -0.05, Sf: -0.05, Ox: -0.3, Of: -1.4, tw: 0.55, fold: 0.16, T: -0.45, K: 0.45, dz: 0.06 }],
    shove: [{ both: 1, Sx: -0.95, So: 0.12, Sf: -1.95, fold: -0.12 }, { both: 1, Sx: -1.52, So: 0.05, Sf: -0.08, fold: 0.28, T: -0.45, K: 0.5, dz: 0.1 }],
    bite: [{ both: 1, Sx: -1.25, So: 0.75, Sf: -0.5, fold: -0.16, nk: -0.18, hd: -0.3 }, { both: 1, Sx: -1.5, So: 0.05, Sf: -1.0, fold: 0.38, nk: 0.34, hd: 0.12, dz: 0.08 }],
    lowbite: [{ both: 1, Sx: -1.0, So: 0.5, Sf: -0.4, fold: 0.3, nk: -0.5, dy: -0.2, T: -0.6, K: 1.0, P: -0.5, Q: 0.9 }, { both: 1, Sx: -0.9, So: 0.0, Sf: -0.9, fold: 0.85, nk: -0.15, hd: 0.1, dy: -0.34, T: -0.9, K: 1.4, P: -0.6, Q: 1.2 }],
    butt: [{ both: 1, Sx: -0.6, So: 0.3, Sf: -0.6, fold: -0.36, nk: -0.34, hd: -0.3 }, { both: 1, Sx: -0.25, So: 0.45, Sf: -0.7, fold: 0.52, nk: 0.42, hd: 0.25, dz: 0.1, T: -0.3, K: 0.4 }],
    kick: [{ T: 0.4, K: 1.0, Ox: -0.7, Oo: 0.4, Sx: 0.3, tw: -0.25, fold: 0.1 }, { T: -1.4, K: 0.1, Ox: 0.2, Oo: 0.6, Sx: -0.5, So: 0.5, tw: 0.22, fold: -0.32 }],
    stomp: [{ T: -1.45, K: 1.5, both: 1, Sx: -0.4, So: 0.8, Sf: -0.6, fold: -0.12 }, { T: -0.35, K: 0.25, both: 1, Sx: -0.2, So: 0.5, Sf: -0.4, fold: 0.34, dy: -0.07 }],
    low: [{ Sx: -0.9, So: 0.95, Sf: -0.6, Ox: -0.6, Of: -0.6, fold: 0.5, tw: -0.4, dy: -0.26, T: -0.7, K: 1.1, P: -0.5, Q: 0.9 }, { Sx: -0.75, So: -0.6, Sf: -0.1, Ox: 0.2, fold: 0.8, tw: 0.45, dy: -0.32, T: -0.9, K: 1.3, P: -0.4, Q: 1.0 }],
    ram: [{ Sx: -0.3, So: 0.1, Sf: -1.5, Ox: 0.3, Oo: 0.3, fold: 0.12, tw: -0.55, dy: -0.08, T: -0.3, K: 0.6 }, { Sx: -0.25, So: -0.1, Sf: -1.7, Ox: 0.5, Oo: 0.4, fold: 0.4, tw: 0.75, dy: -0.14, dz: 0.22, T: -0.6, K: 0.7, P: 0.3, Q: 0.3 }],
    belly: [{ both: 1, Sx: -0.3, So: 0.9, Sf: -0.5, fold: -0.38, dz: -0.08 }, { both: 1, Sx: -0.9, So: 1.0, Sf: -0.6, fold: -0.06, dz: 0.32, T: -0.5, K: 0.5 }],
    leap: [{ both: 1, Sx: 0.35, So: 0.4, Sf: -0.9, fold: 0.58, dy: -0.34, T: -0.95, K: 1.55, P: -0.6, Q: 1.4, hd: -0.4 }, { both: 1, Sx: -1.95, So: 0.35, Sf: -0.2, fold: 0.18, T: -0.3, K: 0.8, P: 0.55, Q: 0.6, dy: 0.05 }],
    spew: [{ both: 1, Sx: -0.2, So: 0.55, Sf: -0.6, fold: -0.38, nk: -0.3, hd: -0.45 }, { both: 1, Sx: 0.1, So: 0.5, Sf: -0.9, fold: 0.48, nk: 0.3, hd: 0.05, dz: 0.05 }],
    shriek: [{ both: 1, Sx: -0.5, So: 0.5, Sf: -1.5, fold: 0.3, hd: 0.3 }, { both: 1, Sx: -0.5, So: 1.35, Sf: -0.5, fold: -0.3, nk: -0.25, hd: -0.35 }],
    hug: [{ both: 1, Sx: -1.35, So: 1.15, Sf: -0.35, fold: -0.14 }, { both: 1, Sx: -1.45, So: -0.35, Sf: -1.15, fold: 0.34, nk: 0.15, dz: 0.1 }],
    lift: [{ Sx: -1.0, So: 0.4, Sf: -1.0, Ox: -0.5, Of: -0.8, tw: -0.4, fold: 0.15 }, { Sx: -2.0, So: 0.0, Sf: -0.25, Ox: -0.6, Of: -1.4, tw: 0.2, fold: -0.2 }],
    arise: [{ both: 1, Sx: -0.6, So: 0.4, Sf: -1.6, fold: 0.3 }, { both: 1, Sx: -2.1, So: 0.25, Sf: -0.15, fold: -0.35, nk: -0.3 }],
  };
  AT.MOTIONS = M;

  // ---------------------------------------------------------------- who does what
  // id: [motion, damage, { w: how often, wind, hit (seconds), dur, cd (rest after), near, far (metres from it), n and gap (blows in a
  // row), bite (how well the infection gets in), low (goes for the legs), push, up, hold (seconds), pull, daze, tire, area (all round,
  // metres), step (how much it walks on), dash (leaps, metres), acid, arm: 1 right, -1 left }]
  const MV = {
    walker: { swipe: ['rake', 0.85, { w: 3 }], overhand: ['hammer', 1.2, { wind: 0.5, hit: 0.72, dur: 1.15 }], grabbite: ['bite', 1.35, { bite: 2, hold: 0.7, wind: 0.5, hit: 0.75, dur: 1.3, cd: 1.1, w: 0.8 }], shove: ['shove', 0.5, { push: 4, wind: 0.28, hit: 0.42 }], stumblein: ['belly', 1.0, { step: 1.6, far: 1.9, push: 2, wind: 0.45, hit: 0.75, dur: 1.2 }] },
    runner: { flurry: ['rake', 0.42, { n: 3, gap: 0.24, wind: 0.2, hit: 0.3, dur: 1.0, w: 2 }], tackle: ['leap', 1.3, { near: 1.9, far: 3.7, dash: 3.0, push: 5, wind: 0.34, hit: 0.72, dur: 1.15, cd: 1.3, w: 3 }], slash: ['hook', 0.9, { step: 0.9, wind: 0.24, hit: 0.38, dur: 0.75, w: 2 }], shin: ['low', 0.7, { low: 1, wind: 0.3, hit: 0.45 }], snap: ['bite', 1.05, { bite: 1.7, wind: 0.26, hit: 0.42, dur: 0.85 }] },
    screamer: { blast: ['shriek', 0.3, { area: 3.2, far: 3.0, daze: 1, tire: 25, wind: 0.55, hit: 0.8, dur: 1.4, cd: 1.6, w: 1.4 }], claws: ['rake', 0.5, { n: 2, gap: 0.26, wind: 0.24, hit: 0.36, dur: 0.95, w: 2 }], throat: ['bite', 1.6, { bite: 1.8, wind: 0.55, hit: 0.8, dur: 1.25 }], butt: ['butt', 0.9, { daze: 0.6, wind: 0.34, hit: 0.5 }], clutch: ['hug', 0.7, { hold: 1.0, wind: 0.4, hit: 0.58, dur: 1.2 }] },
    stalker: { pounce: ['leap', 1.45, { near: 2.0, far: 4.4, dash: 3.8, push: 4, wind: 0.42, hit: 0.84, dur: 1.3, cd: 1.5, w: 3 }], twin: ['hook', 0.6, { n: 2, gap: 0.22, wind: 0.22, hit: 0.34, dur: 0.85, w: 2 }], hamstring: ['low', 0.75, { low: 1.6, wind: 0.28, hit: 0.42 }], throat: ['bite', 1.65, { bite: 1.6, hold: 0.6, wind: 0.5, hit: 0.74, dur: 1.3, w: 0.8 }], gut: ['upper', 1.0, { wind: 0.3, hit: 0.44, dur: 0.85 }] },
    spitter: { mouthful: ['spew', 0.6, { far: 2.2, acid: 1, wind: 0.42, hit: 0.62, dur: 1.1, w: 2 }], swipe: ['rake', 0.75, { w: 2 }], retch: ['spew', 0.32, { n: 3, gap: 0.2, acid: 1, far: 1.9, wind: 0.5, hit: 0.66, dur: 1.5, cd: 1.3 }], gnaw: ['bite', 1.35, { bite: 1.8, wind: 0.48, hit: 0.72, dur: 1.15 }], palm: ['shove', 0.45, { push: 5, wind: 0.26, hit: 0.4 }] },
    riot: { shield: ['shove', 0.8, { push: 6, daze: 0.5, wind: 0.34, hit: 0.5, w: 2 }], baton: ['hook', 1.1, { arm: 1, wind: 0.42, hit: 0.6, dur: 1.05, w: 2 }], downward: ['rake', 1.4, { arm: 1, wind: 0.6, hit: 0.82, dur: 1.3 }], boot: ['stomp', 0.9, { low: 1.2, wind: 0.42, hit: 0.6 }], visor: ['butt', 0.7, { daze: 0.8, wind: 0.32, hit: 0.48 }] },
    drowned: { dragdown: ['hug', 1.25, { hold: 1.2, wind: 0.6, hit: 0.85, dur: 1.6, cd: 1.2 }], slap: ['hook', 0.8, { wind: 0.46, hit: 0.64, dur: 1.1, w: 2.5 }], bilge: ['spew', 0.4, { far: 2.3, tire: 20, wind: 0.5, hit: 0.7, dur: 1.25 }], sodden: ['bite', 1.4, { bite: 1.7, wind: 0.56, hit: 0.8, dur: 1.3 }], fallon: ['belly', 1.05, { step: 1.4, far: 1.9, push: 3, wind: 0.5, hit: 0.8, dur: 1.3 }] },
    crawler: { ankle: ['rake', 0.75, { low: 1, w: 3 }], ankbite: ['bite', 1.3, { low: 1.2, bite: 2, wind: 0.42, hit: 0.64, dur: 1.1 }], rear: ['hammer', 1.05, { wind: 0.5, hit: 0.7, dur: 1.15 }], trip: ['hook', 0.5, { low: 2.2, tire: 20, hold: 0.5, wind: 0.34, hit: 0.5 }], scrabble: ['rake', 0.45, { n: 2, gap: 0.28, low: 0.6, wind: 0.22, hit: 0.36, dur: 1.0, w: 1.6 }] },
    climber: { hooks: ['rake', 0.8, { wind: 0.26, hit: 0.4, w: 2 }], drop: ['leap', 1.4, { near: 1.9, far: 4.0, dash: 3.4, push: 3, wind: 0.36, hit: 0.76, dur: 1.2, cd: 1.3, w: 2.5 }], cling: ['hug', 0.55, { n: 2, gap: 0.45, hold: 1.1, bite: 1.5, wind: 0.36, hit: 0.54, dur: 1.5, cd: 1.1 }], kickoff: ['kick', 0.95, { push: 7, wind: 0.3, hit: 0.46 }], reelin: ['lift', 0.65, { pull: 5, far: 2.1, wind: 0.34, hit: 0.5 }] },
    bloater: { belly: ['belly', 1.1, { push: 7, step: 0.8, wind: 0.48, hit: 0.7, dur: 1.2, w: 2 }], belch: ['spew', 0.5, { area: 2.6, far: 2.4, acid: 1, tire: 15, wind: 0.55, hit: 0.78, dur: 1.4 }], slab: ['hook', 0.85, { wind: 0.44, hit: 0.62, dur: 1.1, w: 2 }], smother: ['hug', 1.3, { hold: 1.1, wind: 0.6, hit: 0.85, dur: 1.6, cd: 1.2 }], rot: ['bite', 0.95, { bite: 2.2, wind: 0.46, hit: 0.68, dur: 1.15 }] },
    demolisher: { hookp: ['hook', 0.8, { push: 3, wind: 0.36, hit: 0.52, w: 2 }], sledge: ['hammer', 1.25, { daze: 0.6, wind: 0.6, hit: 0.84, dur: 1.35 }], shoulder: ['ram', 1.0, { step: 2.0, far: 2.4, push: 9, wind: 0.4, hit: 0.66, dur: 1.2 }], bootp: ['kick', 0.7, { push: 7, low: 0.8, wind: 0.34, hit: 0.5 }], pound: ['hammer', 1.4, { area: 2.8, far: 2.4, daze: 1, up: 2.5, wind: 0.75, hit: 1.0, dur: 1.6, cd: 1.4, w: 0.8 }] },
    brute: { haymaker: ['hook', 1.05, { push: 5, wind: 0.52, hit: 0.74, dur: 1.2, w: 2 }], backhand: ['back', 0.75, { push: 6, wind: 0.34, hit: 0.5, dur: 0.95, w: 1.6 }], hammer: ['hammer', 1.4, { daze: 0.8, wind: 0.68, hit: 0.94, dur: 1.5, cd: 1.1 }], stomp: ['stomp', 0.9, { area: 2.3, far: 2.0, low: 1.4, up: 2, wind: 0.5, hit: 0.7, dur: 1.2 }], ram: ['ram', 1.2, { step: 2.2, far: 2.9, push: 10, wind: 0.46, hit: 0.76, dur: 1.4, cd: 1.2 }] },
    juggernaut: { lefthook: ['hook', 0.85, { push: 5, wind: 0.48, hit: 0.68, dur: 1.15, w: 2 }], anvil: ['hammer', 1.35, { daze: 1, wind: 0.72, hit: 0.98, dur: 1.6, cd: 1.2 }], tremor: ['stomp', 0.95, { area: 3.0, far: 2.6, low: 1.2, up: 3, daze: 0.6, wind: 0.6, hit: 0.84, dur: 1.4 }], plough: ['ram', 1.1, { step: 2.4, far: 3.2, push: 12, wind: 0.5, hit: 0.82, dur: 1.5, cd: 1.2 }], crush: ['hug', 1.5, { hold: 1.3, wind: 0.75, hit: 1.02, dur: 1.9, cd: 1.5, w: 0.8 }] },
    boss: { sweep: ['back', 0.8, { area: 2.9, far: 2.6, push: 7, wind: 0.46, hit: 0.66, dur: 1.1, w: 2 }], anvil: ['hammer', 1.25, { daze: 1, wind: 0.66, hit: 0.9, dur: 1.45 }], quake: ['stomp', 0.9, { area: 3.6, far: 3.2, up: 3.5, daze: 0.8, wind: 0.62, hit: 0.86, dur: 1.5 }], crush: ['hug', 1.45, { hold: 1.2, bite: 1.5, wind: 0.74, hit: 1.0, dur: 1.9, cd: 1.4, w: 0.8 }], hook: ['hook', 1.05, { push: 6, wind: 0.5, hit: 0.7, dur: 1.2, w: 2 }] },
    apex: { scythe: ['rake', 0.85, { push: 4, wind: 0.42, hit: 0.6, dur: 1.05, w: 2 }], rising: ['upper', 1.05, { up: 5, push: 4, wind: 0.5, hit: 0.7, dur: 1.2 }], quake: ['hammer', 1.2, { area: 3.8, far: 3.3, up: 4, daze: 1, wind: 0.7, hit: 0.96, dur: 1.6 }], maul: ['hug', 1.5, { hold: 1.3, bite: 1.8, wind: 0.72, hit: 1.0, dur: 1.9, cd: 1.4, w: 0.8 }], boot: ['kick', 0.7, { push: 11, wind: 0.36, hit: 0.54, dur: 1.0 }], twin: ['hook', 0.55, { n: 2, gap: 0.3, push: 3, wind: 0.34, hit: 0.5, dur: 1.2 }] },
  };
  const LEGS = new Set(['kick', 'stomp', 'leap']), TWO = new Set(['hammer', 'shove', 'hug', 'arise']), D0 = { w: 1, wind: 0.32, hit: 0.48, dur: 0.95, cd: 0.75, near: 0, far: 0, n: 1, gap: 0, bite: 1, low: 0, push: 0, up: 0, hold: 0, pull: 0, daze: 0, tire: 0, area: 0, step: 0, dash: 0, acid: 0, arm: 0 };
  for (const k in MV) for (const id in MV[k]) { const [motion, dmg, o] = MV[k][id]; MV[k][id] = Object.assign({ id, motion, dmg, legs: LEGS.has(motion), two: TWO.has(motion) || motion.endsWith('bite'), A: M[motion][0], H: M[motion][1] }, D0, o); }
  AT.MOVES = MV; AT.of = (type) => MV[type] || MV.walker;

  // ---------------------------------------------------------------- choosing one
  AT.reach = (zb, mv) => mv.far || zb.base.reach;
  // the next attack from here, or null. d: metres to you
  AT.pick = (zb, d, dy) => {
    if (Math.abs(dy) > 1.1) return null; const pv = Z.Game && Z.Game.P, away = !!pv && d > 0.2 && ((pv.pos.x - zb.pos.x) * pv.vel.x + (pv.pos.z - zb.pos.z) * pv.vel.z) / d > 1.4; /* backing off */ const L = MV[zb.type] || MV.walker, s = zb.spec, no = (s.missingL ? 1 : 0) + (s.missingR ? 1 : 0); let sum = 0; const C = [];
    for (const id in L) { const m = L[id]; if (d > AT.reach(zb, m) || d < m.near) continue; if (s.legless && zb.type !== 'crawler' && (m.legs || m.step || m.motion === 'ram')) continue; if (no === 2 && !(/bite|butt|kick|stomp|spew|shriek|belly/.test(m.motion))) continue; if (no === 1 && m.two && m.motion !== 'bite') continue; if (m.dash && !zb.hasLos) continue; const w = m.w * (zb.mv0 === id ? 0.25 : 1) * (away && (m.step || m.dash) ? 2.2 : 1); sum += w; C.push([w, m]); }
    if (!C.length) return null; let q = random() * sum; for (const [w, m] of C) if ((q -= w) <= 0) return m; return C[C.length - 1][1];
  };
  AT.start = (zb, mv) => {
    const s = zb.spec, slow = zb.slow > 0 ? 1.25 : 1; zb.mv = mv; zb.mv0 = mv.id; zb.mvT = 0; zb.mvN = 0; zb.mvK = slow; zb.mvS = mv.arm || (s.missingR ? -1 : s.missingL ? 1 : random() < 0.5 ? 1 : -1); zb.attackT = mv.dur * slow; zb.atkCd = (mv.dur + mv.cd * (0.8 + random() * 0.5)) * slow; zb.pendingAtk = null; zb.dash = null;
  };
  // how far through it is: a drawn back, h gone through. Each of several blows has its own
  const PH = { a: 0, h: 0, side: 1 };
  AT.phase = (zb) => {
    const m = zb.mv, t = zb.mvT / zb.mvK; PH.a = PH.h = 0; PH.side = zb.mvS; let k = 0, w0 = 0, wind = m.wind, hit = m.hit, end = m.dur; if (m.n > 1) { k = clamp(Math.floor((t - m.hit) / m.gap) + 1, 0, m.n - 1); if (t < m.hit) k = 0; if (k) { w0 = m.hit + (k - 1) * m.gap; wind = w0 + m.gap * 0.45; hit = w0 + m.gap; } if (k < m.n - 1) end = hit + m.gap * 0.5; if (k & 1 && !m.two) PH.side = -zb.mvS; }
    const top = w0 + (wind - w0) * 0.8; if (t < top) { PH.a = ez((t - w0) / (top - w0)); if (k) PH.h = 1 - PH.a; } else if (t < wind) PH.a = 1; else if (t < hit) { const u = (t - wind) / (hit - wind); PH.a = 1 - ez(u); PH.h = u * u * (2.2 - 1.2 * u); } else { const keep = m.hold ? Math.min(m.hold * 0.7, end - hit - 0.2) : 0.07; PH.h = 1 - ez((t - hit - keep) / max(0.12, end - hit - keep)); } return PH;
  };

  // ---------------------------------------------------------------- the blow
  AT.cancel = (zb) => { zb.mv = null; zb.dash = null; const P = Z.Game && Z.Game.P; if (P && P.heldBy === zb) { P.heldBy = null; P.heldT = 0; } };
  const dirP = new Z.M.Vector3(), spray = new Z.M.Vector3(), GREEN = new Z.M.Color(0.55, 0.85, 0.18);
  AT.lands = (zb, m, P) => { const dx = P.pos.x - zb.pos.x, dz = P.pos.z - zb.pos.z, d = hypot(dx, dz), dy = P.pos.y - zb.pos.y; if (Math.abs(dy) > (m.area ? 0.9 : 1.6)) return false; if (m.area) return d < m.area && P.onGround !== false; if (d > max(zb.base.reach, m.dash ? 1.5 : m.far && !m.step ? m.far : 0) + 0.42) return false; return d < 0.7 || Math.abs(angDiff(zb.yaw, atan2(dx, dz))) < 1.15; };
  AT.strike = (zb, m, P, game) => {
    if (!game || !game.hurtPlayer || P.dead || (Z.Vehicles && Z.Vehicles.active)) return false; if (m.area && Z.FX && Z.FX.dirtBurst && m.motion !== 'shriek' && m.motion !== 'spew') { Z.FX.dirtBurst(zb.pos, 1); if (Z.Audio && Z.Audio.thud) Z.Audio.thud(zb.pos, 0.9); if (game.shake) game.shake(0.3); }
    if (m.acid && Z.FX && Z.FX.sparkle) { const H = zb.dims ? zb.dims.H * 0.82 : 1.5; for (let i = 0; i < 5; i++) Z.FX.sparkle(spray.set(zb.pos.x + sin(zb.yaw) * (0.3 + i * 0.28), zb.pos.y + H - i * 0.14, zb.pos.z + cos(zb.yaw) * (0.3 + i * 0.28)), GREEN, 3); if (Z.Audio && Z.Audio.spit) Z.Audio.spit(zb.pos); } if (!AT.lands(zb, m, P)) return false; const hp = P.hp, dmg = Z.Levels.blow(zb, zb.base.dmg * m.dmg * zb.atk), low = m.low || zb.type === 'crawler' || zb.spec.legless;
    game.hurtPlayer(dmg, zb.pos, m.acid ? 'acid' : m.motion === 'shriek' ? 'blast' : low ? 'low' : undefined, { o: zb, bite: m.bite, name: m.id }); if (P.hp >= hp && !P.dead) return !!game.god; // dodged, or behind a shield
    const d = hypot(P.pos.x - zb.pos.x, P.pos.z - zb.pos.z) || 1, x = (P.pos.x - zb.pos.x) / d, z = (P.pos.z - zb.pos.z) / d; dirP.set(x, 0, z); if (m.push) { P.vel.x += x * m.push; P.vel.z += z * m.push; } if (m.pull && d > 0.9) { P.vel.x -= x * m.pull; P.vel.z -= z * m.pull; } if (m.up) P.vel.y = max(P.vel.y, m.up);
    if (m.hold) { P.heldBy = zb; P.heldT = m.hold; } if (m.low > 1 && Z.Ill) Z.Ill.knock('leg', 6 * m.low); if (m.tire) P.stamina = max(0, P.stamina - m.tire); if (m.daze && game.shake) { game.shake(0.35 + 0.5 * m.daze); P.dazeT = max(P.dazeT || 0, 0.5 * m.daze); } return true;
  };
  // a step of it, called each frame while attackT runs. Returns how much it may walk
  AT.step = (zb, dt, P, game) => {
    const m = zb.mv; if (!m) return 0.15; if (!(zb.attackT > 0) || zb.stumbleT > 0 || zb.knockdownT > 0) { AT.cancel(zb); return 1; } const was = zb.mvT / zb.mvK; zb.mvT += dt; const t = zb.mvT / zb.mvK;
    if (t < m.wind + 0.05) { const a = atan2(P.pos.x - zb.pos.x, P.pos.z - zb.pos.z); zb.yaw += angDiff(zb.yaw, a) * min(1, dt * 7); } // it keeps its eyes on you until the blow starts, not after
    if (m.dash && was < m.wind && t >= m.wind) { const dx = P.pos.x - zb.pos.x, dz = P.pos.z - zb.pos.z, d = hypot(dx, dz) || 1, far = min(m.dash, max(0.4, d - 0.75)); zb.dash = { x: dx / d, z: dz / d, v: far / (m.hit - m.wind) / zb.mvK, t: (m.hit - m.wind) * zb.mvK }; if (Z.Audio && Z.Audio.swing) Z.Audio.swing && Z.Audio.rustle && Z.Audio.rustle(zb.pos); }
    if (zb.dash) { const q = zb.dash; q.t -= dt; if (q.t <= 0) zb.dash = null; else if (Z.Contact && Z.Contact.move) Z.Contact.move(zb.pos, q.x * q.v * dt, q.z * q.v * dt, 0.32, zb.pos.y + 0.1, 1.3); }
    for (let k = zb.mvN; k < m.n; k++) { const at = m.hit + k * m.gap; if (t < at) break; zb.mvN = k + 1; if (was < at || k === zb.mvN - 1) { const hit = AT.strike(zb, m, P, game); if (hit && Z.AI && Z.AI.learn) Z.AI.learn.credit(zb, 0.4); } }
    return m.step && t > m.wind * 0.6 && t < m.hit ? m.step : m.dash ? 0 : t < m.wind && hypot(P.pos.x - zb.pos.x, P.pos.z - zb.pos.z) > 1.0 ? 0.62 : 0.15; // it keeps coming while it draws back, so walking slowly backwards is not enough; a quick step is
  };

  // ---------------------------------------------------------------- playing it: over the walk, before the flinches
  // L: [lx, ly, lz, lf, rx, ry, rz, rf], the arms as the walk has them
  AT.arms = (zb, L) => {
    const p = AT.phase(zb), a = p.a, h = p.h, q = 1 - max(a, h), m = zb.mv, A = m.A, H = m.H, R = p.side > 0, mix = (k) => (A[k] || 0) * a + (H[k] || 0) * h, both = A.both || H.both;
    const s = R ? 4 : 0, o = R ? 0 : 4, out = R ? -1 : 1; for (let i = 0; i < 8; i++) L[i] *= q; L[s] += mix('Sx'); L[s + 2] += mix('So') * out; L[s + 3] += mix('Sf'); L[o] += mix(both ? 'Sx' : 'Ox'); L[o + 2] -= mix(both ? 'So' : 'Oo') * out; L[o + 3] += mix(both ? 'Sf' : 'Of'); return p;
  };
  AT.body = (zb, b, B, m0) => {
    const p = PH, a = p.a, h = p.h, m = zb.mv, A = m.A, H = m.H, mix = (k) => (A[k] || 0) * a + (H[k] || 0) * h, R = p.side > 0 ? 1 : -1, fold = mix('fold'), tw = mix('tw') * R, legs = zb.spec.legless;
    b[B.spine].rotation.x += fold * 0.55; b[B.spine].rotation.y += tw * 0.5; b[B.chest].rotation.x += fold * 0.45; b[B.chest].rotation.y += tw * 0.75; b[B.neck].rotation.x += mix('nk') - fold * 0.45; b[B.head].rotation.x += mix('hd') - fold * 0.15; b[B.head].rotation.y -= tw * 0.8; if (legs) return;
    const k = m.legs ? 1 : clamp(1 - m0 * 1.6, 0, 1), T = mix('T') * k, K = mix('K') * k, P = mix('P') * k, Q = mix('Q') * k; b[R > 0 ? B.rTh : B.lTh].rotation.x += T; b[R > 0 ? B.rSh : B.lSh].rotation.x += K; b[R > 0 ? B.lTh : B.rTh].rotation.x += P; b[R > 0 ? B.lSh : B.rSh].rotation.x += Q; b[B.root].position.y += mix('dy') * k; const dz = mix('dz'); b[B.root].position.z += dz; if (m.dash && zb.dash) b[B.root].position.y += 0.35 * sin(PI * clamp(1 - zb.dash.t / (m.hit - m.wind), 0, 1));
  };
})();
