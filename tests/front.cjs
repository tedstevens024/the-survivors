// The front page and the first steps: a short list of doors, each opening its own page; three saves, and none written
// over without asking; the first steps tick off as they happen, in any order, and stay with the save.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot(); const Z = H.Z, G = Z.Game, UI = Z.UI, D = H.w.document, PR = Z.Prog, wait = (ms) => new Promise(r => setTimeout(r, ms)); let fails = 0; const ok = (c, t) => { console.log((c ? '  ok   ' : '  FAIL ') + t); if (!c) fails++; };
  G.noLock = true; H.w.confirm = () => true;
  const hub = () => D.getElementById('hub'), btns = () => [...hub().querySelectorAll('button')], press = (re) => { const b = btns().find(x => re.test(x.textContent)); if (!b) return false; b.click(); return true; }, key = (code) => D.dispatchEvent(new H.w.KeyboardEvent('keydown', { code, bubbles: true }));

  console.log('the front page:');
  UI.showTitle(); const names = btns().map(b => b.querySelector('b').textContent); ok(names[0] === 'Survival' && names.includes('Arcade') && names.length <= 8, `no save yet: ${names.join(', ')}`);
  for (const [re, tab] of [[/^Survival/, 'survival'], [/^Arcade/, 'deploy'], [/^Your character/, 'character'], [/^Records/, 'records'], [/^Settings/, 'settings'], [/^Controls/, 'controls']]) { const a = press(re), t = UI.hubTab(), full = hub().textContent.length > 60; key('Escape'); ok(a && t === tab && full && UI.hubTab() === 'front', `${tab} opens, and Esc comes back`); }
  press(/^Arcade/); ok(G.getMode().id === 'arcade', 'the Arcade door sets Arcade'); let tabs = 0; for (const t of ['Stash', 'Gunsmith', 'Traders', 'Swap', 'Contracts', 'Hideout', 'Raid']) if (press(new RegExp('^' + t))) tabs++; ok(tabs === 7 && !/undefined|NaN/.test(hub().textContent), 'all seven Arcade pages draw'); press(/^Back/);
  press(/^Survival/); ok(G.getMode().id === 'survival', 'the Survival door sets Survival'); ok(press(/^Somewhere else/) && press(/^Every 3 nights/) && G.getMode().bloodEvery === 3, 'another place, and the Blood Moon every 3 nights'); press(/^Every 7 nights/);

  console.log('\nsaves:');
  const arc = JSON.stringify(PR.save_.loadout), st0 = PR.save_.stash.length; ok(!!PR.save_.loadout.primary && press(/^Start new survival/i), 'start'); for (let i = 0; i < 40 && G.state !== 'play'; i++) await wait(50); await H.frames(20);
  ok(G.state === 'play' && G.isSurvival() && G.activeSaveSlot === 0, 'the first game belongs to the first save'); ok(JSON.stringify(PR.save_.loadout) === arc && PR.save_.stash.length === st0 && G.guns[0].def.id === 'tallow-9', 'a pistol to start with, and the Arcade loadout stays as it was');
  const R0 = G.run; G.run.day = 5; G.god = true; G.exitSurvivalToMenu(true); ok(UI.hubTab() === 'front' && btns()[0].textContent.startsWith('Continue') && /Day 5/.test(btns()[0].textContent), `out to the front page: ${btns()[0].textContent}`);
  for (let i = 1; i < 3; i++) { G.startRun({ seed: 100 + i, skipHeli: true }); await H.frames(5); ok(G.activeSaveSlot === i, `game ${i + 1} goes into save ${i + 1}`); G.exitSurvivalToMenu(true); }
  press(/^Survival/); press(/^Start new survival/i); await wait(150); ok(G.state === 'title' && btns().filter(b => /^Replace save/.test(b.textContent)).length === 3, 'all three in use: it asks which one to replace, and starts nothing'); const keep = [0, 2].map(i => JSON.stringify(PR.listSurvivalSaves()[i]));
  press(/^Replace save 2/); for (let i = 0; i < 40 && G.state !== 'play'; i++) await wait(50); await H.frames(5); ok(G.state === 'play' && G.activeSaveSlot === 1 && [0, 2].every((i, k) => JSON.stringify(PR.listSurvivalSaves()[i]) === keep[k]), 'only the one you chose is replaced');

  console.log('\nthe first steps:');
  const U = Z.Guide, P = G.pack, give = (id, n) => { const d = PR.ITEMS[id]; for (let k = 0; k < n; k++) P.place(id); }, tick = async (n = 12) => { for (let i = 0; i < n; i++) U.html(0.4); };
  await tick(); ok(U.now() && U.now().id === 'gather' && /FIRST STEPS 1 OF 9/.test(U.html(1)), `starts with: ${U.now() && U.now().t}`);
  give('stick', 6); give('stone', 6); await tick(); ok(U.now().id === 'fire', `then: ${U.now().t}`);
  U.made({ st: 'fire' }); await tick(); ok(U.now().id === 'fire', 'cooking early counts later'); const sv = JSON.parse(JSON.stringify(U.save())); U.reset(); U.load(sv); await tick(); ok(U.now().id === 'fire' && sv.done.includes('cook'), 'kept with the save'); U.load(null); ok(!U.save().done.includes('cook'), 'an older save starts from what is there');
  const all = U.STEPS.map(s => s.id); ok(U.STEPS.every(s => s.t && s.how && (s.ok || s.of)) && new Set(all).size === all.length, 'every step says what to do and how'); U.load({ done: all }); ok(U.html(1) === '' && !U.now(), 'nothing left to say at the end');
  console.log('\ntools and pictures:');
  const T = Z.ToolCare, axe = Z.Guns.meleeById.axe; ok(T.of('axe') === 1 && T.now(axe) === axe, 'a new axe is as good as it gets'); for (let i = 0; i < 140; i++) T.used('axe', true); const k = T.of('axe'); ok(k < 0.35 && T.now(axe).harvest < axe.harvest, `140 blows at hard things: ${Math.round(k * 100)}% left, and it bites less`); for (let i = 0; i < 200; i++) T.used('axe', true); ok(T.of('axe') === 0 && T.now(axe).harvest > axe.harvest * 0.4, 'worn out it still works');
  G.pack.items.length = 0; ok(!T.can('axe').ok && !T.mend('axe'), 'mending takes something'); give('stone', 4); give('scrap', 4); ok(T.mend('axe') && T.of('axe') === 0.5 && !T.mend('axe'), 'with a stone in the hand it gets half way'); ok(JSON.stringify(T.save()) === '{"axe":0.5}', 'kept with the save'); T.load(null); ok(T.of('axe') === 1, 'an older save has new tools');
  const pics = Object.values(Z.Craft.byId).map(r => [r.name, Z.Craft.pic(r)]), none = pics.filter(([, id]) => !(PR.ITEMS[id] || Z.Items.SHAPES[id])), flat = Object.keys(PR.ITEMS).filter(id => { const d = PR.ITEMS[id]; return !d.gun && !d.tool && !d.att && !Z.Items.SHAPES[d.shape || id]; }); ok(!none.length && !flat.length, `${pics.length} recipes and every item have a picture of their own ${none.concat(flat).slice(0, 8).join(' | ')}`); const shared = {}; for (const r of Object.values(Z.Craft.byId)) if (!r.item) (shared[Z.Craft.pic(r)] = shared[Z.Craft.pic(r)] || []).push(r.name); ok(Object.values(shared).every(L => new Set(L).size === 1), `nothing borrows another's: ${JSON.stringify(Object.fromEntries(Object.entries(shared).filter(([, L]) => L.length > 1)))}`);
  G.exitSurvivalToMenu(false); G.setMode({ id: 'arcade' }); G.startRun({ seed: 5, skipHeli: true }); U.reset(); ok(U.html(1) === '', 'none of it in Arcade');
  ok(!H.errors.length, `no script errors ${H.errors.slice(0, 3).join(' | ')}`); console.log(fails ? `\n${fails} FAILED` : '\nall good'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });
