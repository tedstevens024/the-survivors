// Levels: every living and dead thing has one, with its own roll of health and attack inside the level's range, all of
// them mixed, following yours (public/js/levels.js).
const { makeHarness } = require('./harness.cjs');
(async () => {
  const H = makeHarness({ seed: 11, levels: true }); const fails = []; const check = (ok, name) => { console.log((ok ? '  ok   ' : '  FAIL ') + name); if (!ok) fails.push(name); };
  await H.boot(); const Z = H.Z, G = Z.Game, LV = Z.Levels, P = G.P, W = Z.World; G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 }); await H.frames(400); G.god = true;
  const T = G.run.tree, mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const wave = (pl, n = 3000) => { T.level = pl; const L = []; for (let i = 0; i < n; i++) L.push(LV.roll()); return L; };
  for (const pl of [1, 8, 20]) {
    const L = wave(pl), hp = mean(L.map(l => LV.hpAt('dead', l))), at = mean(L.map(l => LV.atkAt('dead', l))), seen = new Set(L);
    console.log(`       your level ${pl}: enemies ${Math.min(...L)} to ${Math.max(...L)}, middle ${mean(L).toFixed(1)}; the dead have ${hp.toFixed(2)}x the health and hit ${at.toFixed(2)}x as hard as at level 1`);
    let all = true; for (let l = 1; l <= pl + 1; l++) if (!seen.has(l)) all = false; check(all, `at level ${pl} every level from 1 to ${pl + 1} is out there`);
    const over = L.filter(l => l > pl).length / L.length, near = L.filter(l => Math.abs(l - pl) <= Math.max(2, pl * 0.4)).length / L.length; check(over > 0.1 && over < 0.4 && near > 0.6, `most are near yours, some are above it (${(near * 100).toFixed(0)}% near, ${(over * 100).toFixed(0)}% above)`);
  }
  check(mean(wave(20)) > mean(wave(8)) + 6 && mean(wave(8)) > mean(wave(1)) + 3, 'they go up as you do');
  // the tag under the crosshair
  { for (const z of Z.Zombies.list.slice()) { z.alive = false; } Z.Zombies.list.length = 0; const f = new Z.M.Vector3(); let shown = ''; for (let a = 0; a < 8 && !shown; a++) { P.yaw = a * 0.785; P.pitch = 0; await H.frames(3); G.camera.getWorldDirection(f); const x = P.pos.x + f.x * 6, z = P.pos.z + f.z * 6, q = Z.Zombies.spawn('walker', x, z, { level: 12 }); q.state = 'chase'; q.speed = 0; await H.frames(8); const e = H.w.document.querySelector('.h-cross .lvl'); shown = e.textContent; if (!shown) { q.alive = false; Z.Zombies.list.length = 0; } } check(shown === 'LV 12', 'aiming at one shows its level (' + shown + ')'); }
  // one kind at one level: each its own, all inside the range
  T.level = 6; { const R = LV.range('dead', 5), zs = []; for (let i = 0; i < 24; i++) zs.push(Z.Zombies.spawn('walker', P.pos.x + 30 + i, P.pos.z + 30, { level: 5 }));
    check(zs.every(z => z.level === 5 && z.maxHp >= 110 * R.hp[0] - 1 && z.maxHp <= 110 * R.hp[1] + 1 && z.atk >= R.atk[0] && z.atk <= R.atk[1]), `24 walkers of level 5 all roll inside the level's range (health ${Math.min(...zs.map(z => z.maxHp))} to ${Math.max(...zs.map(z => z.maxHp))}, hits ${(22 * Math.min(...zs.map(z => z.atk))).toFixed(0)} to ${(22 * Math.max(...zs.map(z => z.atk))).toFixed(0)})`);
    check(new Set(zs.map(z => z.maxHp)).size > 12 && Math.abs(zs.filter(z => (z.luckHp > 1) === (z.luckAtk > 1)).length - 12) < 9, 'no two alike, and health and attack are rolled apart'); for (const z of zs) Z.Zombies.remove ? Z.Zombies.remove(z) : (z.alive = false); }
  // fair: what one blow can do, however long you play
  { T.level = 80; let worst = 0, brute = 0; for (let i = 0; i < 400; i++) for (const t of ['walker', 'runner', 'stalker', 'crawler', 'climber', 'bloater', 'brute', 'juggernaut']) { const z = { type: t, base: Z.Zombies.TYPES[t] }, a = LV.give({}, 'dead', 1), d = LV.blow(z, z.base.dmg * a.atk); if (z.base.heavy) brute = Math.max(brute, d); else worst = Math.max(worst, d); }
    check(worst <= 70 && brute < 100, `at level 80 no single hit in Survival kills you from full health (ordinary ${worst.toFixed(0)}, heavy ${brute.toFixed(0)})`); check(LV.hpAt('dead', 80) <= 3.5, 'and their health levels off at 3.5 times'); }
  { const was = G.isSurvival; G.isSurvival = () => false; check(LV.hpAt('dead', 30) > 9 && LV.atkAt('dead', 30) > 4, 'Arcade keeps climbing'); G.isSurvival = was; }
  // animals and people
  T.level = 5; const kinds = ['wolf', 'deer', 'bear', 'boar', 'infected_wolf', 'infected_bear', 'infected_raven', 'rabbit'], beasts = kinds.map((k, i) => (Z.POIs.spawnAnimal || Z.POIs.spawnWildlife)(k, P.pos.x + 40 + i * 3, P.pos.z - 30)).filter(Boolean), people = ['raiders', 'militia', 'survivors'].map((f, i) => Z.NPCs.spawnUnit(f, P.pos.x - 60 - i * 3, P.pos.z));
  check(beasts.length === 8 && beasts.every(a => a.level >= 1 && a.maxHp === Math.round(a.hp0 * LV.hpAt('beast', a.level) * a.luckHp) && a.hp0 > a.def.hp * 0.5 && a.hp0 < a.def.hp * 1.9 && a.hp === a.maxHp && a.atk > 0), 'every kind of animal has a level: ' + beasts.map(a => a.kind + ' ' + a.level).join(', '));
  check(people.every(u => u && u.level >= 1 && u.atk > 0 && u.hp === u.maxHp), 'so do raiders, militia and survivors: ' + people.map(u => u.level + ' (' + u.maxHp + ')').join(', '));
  check(Z.NPCs.units.every(u => u.level) && Z.POIs.wildlife.every(a => a.level) && Z.Zombies.list.every(z => z.level), 'nobody in the world is without one');
  { const a = beasts[0]; a.hp = a.maxHp / 2; LV.lift(a, a.level + 3); check(Math.abs(a.hp / a.maxHp - 0.5) < 0.02, 'one that goes up a level keeps its wounds'); const all = [...Z.POIs.wildlife, ...Z.NPCs.units.filter(u => !u.nemesisId)], sum = () => all.reduce((s, o) => s + o.level, 0), b = sum(); T.level = 6; G.addXP(Z.Prog.levelXP(6) * 1.7); const c = sum(); check(T.level >= 7 && c > b, `when you level up, some of those round you do too (${c - b} of ${all.length})`); }
  { const a = beasts[0], L = a.level; a.turningT = 0; Z.POIs.beginInfection(a, G); a.turningT = 0.01; P.pos.set(a.pos.x + 12, a.pos.y, a.pos.z); for (let i = 0; i < 60 && !a.infected; i++) await H.frames(2); check(a.infected && a.level === L, 'a wolf that turns keeps its level'); }
  { const p = Z.Nemesis.list()[0] || null; if (p && !p.worldUnitId) { const u = Z.NPCs.spawnNemesis(p, P.pos.x - 80, P.pos.z, { noSquad: true }); check(u.level === p.power && u.maxHp === p.maxHp, 'a named one goes by its power: ' + u.level); } }
  // saves
  { const u = Z.NPCs.spawnUnit('survivors', P.pos.x - 20, P.pos.z, { recruited: true, name: 'Pal' }); LV.lift(u, 9); u.hp = 100; const s = JSON.parse(JSON.stringify(Z.NPCs.serialize())); Z.NPCs.clear(); Z.NPCs.restore(s); const v = Z.NPCs.units.find(q => q.name === 'Pal'); check(v && v.level === 9 && v.maxHp === u.maxHp && v.hp === 100, 'a friend keeps its level in a save');
    for (const a of s.allies) { delete a.lv; a.hp = 240; } Z.NPCs.clear(); Z.NPCs.restore(s); const o = Z.NPCs.units.find(q => q.name === 'Pal'); check(o && o.level >= 1 && o.hp === 240 && o.maxHp >= 240, 'a friend from an older save is given one'); }
  check(H.errors.length === 0, 'no script errors' + (H.errors.length ? '\n' + H.errors.slice(0, 3).join('\n') : ''));
  console.log(fails.length ? '\nFAIL levels' : '\nPASS levels'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log(e.stack); process.exit(1); });
