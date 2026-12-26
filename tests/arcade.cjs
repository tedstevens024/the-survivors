// Arcade is only about the dead (the owner, 2026-12-26: "make the arcade mode only about zombies ... no npc survivors
// running around , animals and infected animals are fine to keep"). An Arcade run never puts a person in the world:
// not in the camps, not at the places people hold in Survival, not through events, rivals or friends, and no message
// speaks of them. Survival keeps everyone, also right after an Arcade run.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 7 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, NP = Z.NPCs, P = G.P; G.noLock = true;
  const said = [], msg = G.msg, banner = G.banner;
  G.msg = (t, ...a) => { said.push(String(t)); return msg.call(G, t, ...a); };
  G.banner = (t, s, ...a) => { said.push(t + ' ' + (s || '')); return banner.call(G, t, s, ...a); };
  let most = 0; const people = () => { const n = NP.units.length; most = Math.max(most, n); return n; };
  const alive = () => { P.hp = Math.max(P.hp, 100); P.dead = false; };
  const camp = () => { for (let R = 1; R < 40; R++) for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) if (Math.max(Math.abs(x), Math.abs(z)) === R && W.chunkInfo(x, z).camp) return [x, z]; };
  const visit = (cx, cz) => { W.stream(cx * W.CH, cz * W.CH, 99); people(); };

  console.log('arcade:');
  G.setMode({ id: 'arcade', preset: 'standard' }); G.startRun({ seed: 12345 });
  ok(!G.isSurvival() && G.noPeople(), 'an Arcade run is on');
  for (const [x, z] of [[-1, 0], [-1, -1], [0, -3], [-2, 0], [0, -2]]) visit(x, z);
  const k = camp(); visit(...k);
  const c = [...W.chunks.values()].find(q => q.cx === k[0] && q.cz === k[1]);
  ok(c && c.camp && c.buildings.length, `the camp's buildings still stand (block ${k.join()})`);
  ok(people() === 0, 'nobody lives in the camp or at the places people hold in Survival');
  ok(NP.spawnUnit('raiders', 5, 5, {}) === null && NP.spawnAlly(5, 5) === null && !Z.Nemesis.summonSwornAlly(P, G), 'nothing can bring a person in');
  NP.restore({ raidersKilled: 0, allies: [{ id: 'a', name: 'B', x: 3, z: 3, hp: 100, order: 'follow' }] });
  ok(people() === 0, 'nor can a saved companion');
  W.stream(0, 0, 99); P.pos.set(0, W.groundAt(0, 0, 50), 0);
  for (const e of ['survivor_siege', 'raider_ambush', 'militia_patrol']) ok(!Z.Eco.triggerEvent(e, P, G, { x: 30, z: 30 }), `no ${e.replace('_', ' ')}`);
  // eight minutes, with the clocks that bring people in Survival run fast
  const kinds = new Set(), trig = Z.Eco.triggerEvent; Z.Eco.triggerEvent = (kd, ...a) => { const e = trig(kd, ...a); if (e) kinds.add(kd); return e; };
  let beasts = 0, dead = 0;
  await H.frames(60 * 100, undefined, (i) => {
    alive(); people(); dead = Math.max(dead, Z.Zombies.list.length); beasts = Math.max(beasts, Z.POIs.wildlife.length);
    if (i % 600 === 599) { Z.Nemesis._huntCd = 0; Z.Nemesis._struggleCd = 0; Z.Nemesis._reinfCd = 0; Z.Eco._eventCd = 0; Z.Eco.events.length = 0; if (i > 1200) P.hp = P.maxHp * 0.4; for (const z of Z.Zombies.list.slice(12)) z.hp = 0; }
    if (i === 3000) G.run.t += 60;
  });
  ok(most === 0, `no person in the whole run (${most})`);
  ok(dead > 5 && beasts > 0, `zombies and animals are there (up to ${dead} and ${beasts})`);
  ok([...kinds].every(q => q === 'dead_pack' || q === 'predator_hunt') && kinds.size, `events are packs of dead and animals (${[...kinds].join(', ')})`);
  const bad = said.filter(t => /raider|survivors?\b|militia|vance|sworn|power struggle|warlord|\brep\b/i.test(t));
  ok(!bad.length, `no message speaks of people${bad.length ? ': ' + bad.slice(0, 4).join(' | ') : ''}`);
  H.tap('KeyP'); await H.frames(20, undefined, alive);
  const map = Z.Map._infoEl ? Z.Map._infoEl.textContent : '';
  ok(map && !/Survivors|Militia|Allies|Trader|Nemesis/.test(map), 'the map says nothing of factions, friends or traders');
  H.tap('KeyP'); await H.frames(5, undefined, alive);
  G.endRun(true, 'Radio Pickup'); await H.frames(10);
  ok(G.state !== 'play' && G.lastSummary && G.lastSummary.extracted, 'the run ends and pays out');

  console.log('\nsurvival, right after:');
  G.setMode({ id: 'survival' }); G.startRun({ seed: 12345, skipHeli: true });
  visit(-1, 0); let lc = null; for (let R = 5; R < 40 && !lc; R++) for (let x = -R; x <= R && !lc; x++) for (let z = -R; z <= R; z++) if (Math.max(Math.abs(x), Math.abs(z)) === R && W.chunkInfo(x, z).camp && Z.Camps.lived(x, z)) { lc = [x, z]; break; }
  visit(...lc);
  ok(NP.units.some(u => u.name === 'Cpl. Vance') && NP.units.filter(u => u.camp).length > 2, `people are back (${NP.units.length})`);
  const rep = H.report(); ok(rep.errorCount === 0, `no script errors (${rep.errorCount}) ${rep.errors.slice(0, 3).join(' ')}`);
  console.log(fails ? `\n${fails} FAILED` : '\nall checks passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
