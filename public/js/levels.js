// Every living and dead thing has a level: zombies, infected and healthy animals, raiders, militia and survivors. The
// level sets a range, and each one rolls its own health and its own strength of attack inside it, so two level 5 walkers
// are not the same. All levels are out there at once; which are common follows your own level. This is the only thing
// that makes a single enemy stronger: the clock only changes how many come (game_director.js).
(() => {
  const LV = (Z.Levels = { pin: 0 }); // pin: tests hold everything at one level, right in the middle of its range
  // How much a level is worth: `a` more with each level at first, levelling off toward `top` times the first level's.
  // Arcade has no ceiling, because a raid ends.
  const CURVE = {
    dead: { hp: [0.34, 3.5], atk: [0.155, 2.2] }, beast: { hp: [0.34, 3.5], atk: [0.155, 2.2] },
    human: { hp: [0.13, 2.2], atk: [0.06, 1.6] }, // bullets already hurt; what a veteran has more of is armour and nerve
  };
  const SPREAD = 0.2; // one of the same level can be this much weaker or stronger than its middle
  const surv = () => !Z.Game || !Z.Game.isSurvival || Z.Game.isSurvival();
  const curve = (L, [a, top]) => (surv() ? 1 + (top - 1) * (1 - Math.exp(-(L - 1) * a / (top - 1))) : 1 + (L - 1) * a);
  LV.hpAt = (kind, L) => curve(L, CURVE[kind].hp); LV.atkAt = (kind, L) => curve(L, CURVE[kind].atk);
  LV.range = (kind, L) => { const h = LV.hpAt(kind, L), a = LV.atkAt(kind, L); return { hp: [h * (1 - SPREAD), h * (1 + SPREAD)], atk: [a * (1 - SPREAD), a * (1 + SPREAD)] }; };

  // the level the world goes by: yours, reached a little sooner or later with the escalation slider
  LV.yours = () => { const R = Z.Game && Z.Game.run; return R && R.tree ? Math.max(1, R.tree.level | 0) : 1; };
  LV.world = () => { const R = Z.Game && Z.Game.run, M = R && R.mode, e = M && M.escalation ? M.escalation / (surv() ? 0.75 : 1) : 1; return 1 + (LV.yours() - 1) * (0.5 + 0.5 * e); };
  // Most are a little under your level, one in six is any level from the first up, one in ten is above you.
  LV.roll = (w = LV.world(), r = Math.random) => {
    if (LV.pin) return LV.pin; const k = r();
    if (k < 0.16) return 1 + Math.floor(r() * w);
    if (k < 0.26) { const q = r(); return Math.round(w) + 1 + Math.floor(q * q * (3 + w * 0.25)); }
    const g = (r() + r() + r() - 1.5) * 1.6; return Math.max(1, Math.round(w * 0.85 + g * (0.7 + w * 0.2)));
  };
  const lot = () => (LV.pin ? 1 : 1 - SPREAD + Math.random() * SPREAD * 2);
  // Gives `o` a level and its own luck inside it. o.base0: health at level 1.
  LV.give = (o, kind, hp0, L = LV.roll()) => { o.lvKind = kind; o.hp0 = hp0; o.luckHp = lot(); o.luckAtk = lot(); o.level = L; work(o); o.hp = o.maxHp; return o; };
  const work = (o) => { o.maxHp = Math.round(o.hp0 * LV.hpAt(o.lvKind, o.level) * o.luckHp); o.atk = LV.atkAt(o.lvKind, o.level) * o.luckAtk; };
  // the same one, a level up: what it has lost stays lost
  LV.lift = (o, L) => { const k = o.hp / Math.max(1, o.maxHp); o.level = L; work(o); o.hp = Math.max(1, Math.round(o.maxHp * k)); };
  LV.saved = (o) => ({ level: o.level, luckHp: o.luckHp, luckAtk: o.luckAtk });
  LV.load = (o, s) => { if (!s || !s.level) return; o.level = s.level; o.luckHp = s.luckHp || 1; o.luckAtk = s.luckAtk || 1; const hp = o.hp; work(o); o.hp = Math.min(hp, o.maxHp); };

  const living = () => [...((Z.NPCs && Z.NPCs.units) || []).filter(u => u.alive && !u.nemesisId), ...((Z.POIs && Z.POIs.wildlife) || []).filter(a => a.alive)].filter(o => o.lvKind);
  // You went up: about half of the living round you do too, up to a few levels above yours (new arrivals follow anyway).
  LV.rise = () => { if (LV.pin) return; const w = LV.world(); for (const o of living()) if (o.level < w + 3 && Math.random() < 0.5) LV.lift(o, o.level + 1); };
  // a game has just begun or been loaded: the first blocks were peopled before anyone knew your level
  LV.settle = () => { for (const o of living()) if (!o.recruited) { const hurt = o.hp / o.maxHp; LV.give(o, o.lvKind, o.hp0); o.hp = Math.max(1, Math.round(o.maxHp * hurt)); } };
  // No single blow from an ordinary enemy takes you from full health to nothing (a Hulk's still can).
  LV.blow = (z, dmg) => (surv() && !z.base.heavy ? Math.min(dmg, 70) : surv() && z.type !== 'boss' && z.type !== 'apex' ? Math.min(dmg, 88) : dmg);

  // What you are aiming at, for the small tag under the crosshair: the nearest living or dead thing within 45 m of a line
  const _e = new Z.M.Vector3(), _d = new Z.M.Vector3();
  LV.aimed = (cam) => {
    cam.getWorldPosition(_e); cam.getWorldDirection(_d); let best = null, bd = 45;
    const look = (o, h, r) => { const x = o.pos.x - _e.x, z = o.pos.z - _e.z, t = x * _d.x + z * _d.z, flat = _d.x * _d.x + _d.z * _d.z; if (t < 0.3 || flat < 0.02) return; const s = t / flat, dx = x - _d.x * s, dz = z - _d.z * s, dist = s; if (dist > bd || dx * dx + dz * dz > r * r) return; const y = _e.y + _d.y * s - o.pos.y; if (y < -0.25 || y > h + 0.25) return; best = o; bd = dist; };
    for (const z of (Z.Zombies && Z.Zombies.list) || []) if (z.alive && z.level && z.state !== 'dormant') look(z, (z.dims && z.dims.H) || 1.8, 0.45);
    for (const a of (Z.POIs && Z.POIs.wildlife) || []) if (a.alive && a.level) look(a, a.def.h + 0.3, a.def.rad + 0.1);
    for (const u of (Z.NPCs && Z.NPCs.units) || []) if (u.alive && u.level) look(u, 1.85, 0.45);
    if (best) { const hit = Z.World.ray(_e, _d, bd - 0.6); if (hit) return null; } return best;
  };
})();
