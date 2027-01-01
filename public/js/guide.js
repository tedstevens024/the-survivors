// First steps: what to do next, for somebody who has never played. One line at a time under the other goals, with the key
// that does it. A step ticks itself off when it has happened, whatever the order. Survival only; Settings turns it off.
(() => {
  const Z = window.Z, U = (Z.Guide = {}), G = () => Z.Game, cnt = (id) => (Z.Craft ? Z.Craft.count(id) : 0);
  const has = (f) => !!(Z.Base && Z.Base.list.some(s => s && s.def && f(s.def)));
  const seen = U.seen = new Set();
  U.STEPS = [
    { id: 'gather', t: 'Gather sticks and stones', how: 'Hold F at fallen branches and loose stones', of: () => [Math.min(6, cnt('stick')) + Math.min(6, cnt('stone')), 12] },
    { id: 'fire', t: 'Light a campfire', how: 'B opens building: Stations, Campfire', ok: () => has(d => /^fire/.test(d.id)) },
    { id: 'wood', t: 'Cut timber and saw it into planks', how: 'V swings your axe at a tree. Tab, Crafting, Planks', of: () => [Math.min(8, cnt('planks')), 8] },
    { id: 'cook', t: 'Cook food or boil water', how: 'Hold F at the campfire', ok: () => seen.has('cook') },
    { id: 'bed', t: 'Make a place to sleep', how: 'B: a bedroll or a bed. You wake up there if you die', ok: () => has(d => d.id === 'bedroll' || d.bed || d.id === 'cot') },
    { id: 'bench', t: 'Build a workbench', how: 'B: Stations, Workbench. Better tools and weapons start here', ok: () => has(d => d.id === 'workbench') },
    { id: 'door', t: 'Put walls and a door round you before night', how: 'B: Walls, then Doors & windows', ok: () => has(d => d.id === 'b_door') && Z.Base.list.filter(s => s.def && s.def.cat === 'wall').length >= 4 },
    { id: 'flag', t: 'Raise a flag and make this place yours', how: 'B: Settlement, Flag', ok: () => !!(Z.Settle && Z.Settle.list && Z.Settle.list.length) },
    { id: 'friend', t: 'Win somebody over', how: 'Help, talk to or give to survivors. At 60 trust they will join you', ok: () => !!((Z.Settle && Z.Settle.list.some(s => s.people.length)) || (Z.Trust && Z.Trust.companions && Z.Trust.companions().length)) },
  ];
  let done = new Set(), T = 0, html = '', flash = 0, last = null;
  U.reset = () => { done = new Set(); seen.clear(); T = 0; html = ''; flash = 0; last = null; };
  U.save = () => ({ done: [...done] }); U.load = (d) => { U.reset(); if (d && d.done) for (const id of d.done) done.add(id); else for (const s of U.STEPS) if (s.id !== 'cook' && ok(s)) done.add(s.id); };
  const ok = (s) => { if (s.ok) return s.ok(); const [a, b] = s.of(); return a >= b; };
  const on = () => { const g = G(); return !!(g && g.run && g.isSurvival && g.isSurvival() && !(Z.Settings && Z.Settings.data.firstSteps === false)); };
  U.now = () => (on() ? U.STEPS.find(s => !done.has(s.id)) || null : null);
  // ten times a second, from the screen over the game
  U.html = (dt = 0.1) => {
    if (!on()) return ''; flash = Math.max(0, flash - dt); if ((T -= dt) > 0) return html; T = 0.35;
    if (!flash) for (const s of U.STEPS) if (!done.has(s.id) && ok(s)) { done.add(s.id); const cur = last === s.id; if (cur) { flash = 2.2; if (Z.Audio && Z.Audio.pickup) Z.Audio.pickup(); html = `<div class="gd ok"><small>DONE</small><b>${s.t}</b></div>`; return html; } }
    if (flash) return html; const s = U.now(); last = s && s.id; if (!s) return (html = ''); const n = s.of && s.of();
    return (html = `<div class="gd"><small>FIRST STEPS ${done.size + 1} OF ${U.STEPS.length}</small><b>${s.t}${n ? ` <em>${n[0]}/${n[1]}</em>` : ''}</b><span>${s.how}</span></div>`);
  };
  if (Z.Craft) { const was = Z.Craft.onDone; Z.Craft.onDone = (r) => { if (was) was(r); U.made(r); }; }
  U.made = (r) => { if (r && r.st && /fire|stove|cook/.test(String(r.st))) seen.add('cook'); };
})();
