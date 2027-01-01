// What you swing wears: every blow that lands takes a little off the edge, stone and steel more than wood and flesh.
// A tool is as good as new down to a third of its condition, then bites less and less, but never stops working.
// Mending at a workbench makes it new again; with a stone in your hand, anywhere, it gets half way. Survival only.
(() => {
  const Z = window.Z, T = (Z.ToolCare = {}), G = () => Z.Game, LOW = 0.35;
  T.cond = {};
  T.NEED = { axe: { stone: 1, scrap: 1 }, sledge: { planks: 1, nails: 1 }, machete: { stone: 1, cloth: 1 }, crowbar: { scrap: 2 }, knife: { stone: 1 } };
  const on = () => { const g = G(); return !!(g && g.run && g.isSurvival && g.isSurvival()); };
  T.of = (id) => { const c = T.cond[id]; return c == null ? 1 : c; };
  T.bite = (id) => { const c = T.of(id); return c >= LOW ? 1 : 0.45 + 0.55 * c / LOW; };
  // the tool as it is today
  T.now = (t) => { const k = on() ? T.bite(t.id) : 1; return k === 1 ? t : Object.assign({}, t, { dmg: t.dmg * k, harvest: t.harvest * k, sever: t.sever * k }); };
  T.used = (id, hard) => {
    if (!on()) return; const a = T.of(id), b = T.cond[id] = Math.max(0, a - (hard ? 0.005 : 0.0025)), t = Z.Guns.meleeById[id], n = t ? t.name.toLowerCase() : 'tool';
    if (a >= LOW && b < LOW) G().msg(`Your ${n} is getting worn. Mend it in your pack (Tab)`); else if (a > 0 && b === 0) G().msg(`Your ${n} is worn out. It still works, but badly`);
  };
  T.can = (id) => { const C = Z.Craft, bench = !!C.near('work'), to = bench ? 1 : 0.5, need = T.NEED[id] || { scrap: 1 }; return { bench, to, need, ok: T.of(id) < to - 0.005 && Object.keys(need).every(k => C.count(k) >= need[k]), done: T.of(id) >= to - 0.005 }; };
  T.mend = (id) => { const q = T.can(id); if (!q.ok) return false; Z.Craft.spend(q.need); T.cond[id] = q.to; if (Z.Audio && Z.Audio.repair) Z.Audio.repair(); else if (Z.Audio && Z.Audio.pickup) Z.Audio.pickup(); return true; };
  T.reset = () => { T.cond = {}; }; T.save = () => Object.assign({}, T.cond);
  T.load = (d) => { T.cond = {}; if (d) for (const k in d) if (Number.isFinite(d[k])) T.cond[k] = Math.max(0, Math.min(1, d[k])); };
})();
