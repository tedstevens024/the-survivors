// Trader and quest test: starts Survival and checks the story quest chain, the bounty board, buying and selling at the
// trader, picking up a world gun and repairing a broken one. Fails on any script error. Run: node tests/trader.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot();
  const Z = H.Z, G = Z.Game;
  const fails = [], check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails.push(what); };
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  await H.frames(120);
  check(G.quests && G.quests.active.length === 1 && G.quests.active[0].id === 'story1', 'the first story mission is active');
  check(G.quests.board.length === 4, 'the bounty board has 4 bounties (' + G.quests.board.length + ')');
  check(Array.isArray(G.traderStock) && G.traderStock.length >= 13, 'the trader has stock (' + (G.traderStock || []).length + ' offers)');
  // story chain: 3 loots finish mission 1, claiming it pays out and starts mission 2
  G.questProgress('loot', 3);
  const s1 = G.quests.active.find((q) => q.id === 'story1');
  check(s1 && s1.done, 'three loots finish the first story mission');
  const cr0 = G.credits || 0;
  check(G.claimQuest(s1) === true, 'claims the first story mission');
  check((G.credits || 0) === cr0 + 350, 'claiming pays 350 credits (' + (G.credits - cr0) + ')');
  check(G.quests.active[0] && G.quests.active[0].id === 'story2', 'the second story mission starts');
  // bounties
  const b = G.quests.board.find((x) => x.id === 'b_head');
  check(G.acceptBounty(b) === true, 'accepts the headshot bounty');
  check(G.quests.active.some((q) => q.id === 'b_head') && !G.quests.board.includes(b), 'the bounty moves from the board to the active list');
  G.questProgress('head', 5);
  const bh = G.quests.active.find((q) => q.id === 'b_head');
  check(bh && bh.done && G.claimQuest(bh), 'five headshots finish the bounty and it can be claimed');
  check(G.quests.board.some((x) => x.id === 'b_head'), 'a fresh copy of the bounty goes back on the board');
  // buying and selling
  G.credits = 1000;
  const water = G.traderStock.find((o) => o.id === 'water');
  check(G.buyTrader(water) === true && G.credits < 1000, 'buys a water bottle (' + (1000 - G.credits) + ' credits)');
  const item = G.pack.items ? G.pack.items.find((it) => it.id === 'water') : null;
  if (item) {
    const cr1 = G.credits;
    check(G.sellTrader(item) === true && G.credits > cr1, 'sells it back (+' + (G.credits - cr1) + ')');
  } else check(G.have().water >= 1, 'the water bottle is in the backpack');
  G.credits = 5;
  check(G.buyTrader(water) === false, 'cannot buy without enough credits');
  // world guns and repair
  const def = Z.Guns.DEFS.find((d) => d.rarity <= 2);
  G.pickupWorldGun(def, true, 0);
  const picked = G.guns.find((w) => w && w.base && w.base.id === def.id && w.broken);
  check(!!picked || (G.pack.items || []).some((it) => it.id === 'g:' + def.id), 'picks up a broken ' + def.name);
  if (picked) {
    G.credits = 500;
    check(G.repairGun(picked, true) === true && !picked.broken && G.credits === 380, 'repairs it at the trader for 120 credits');
  }
  await H.frames(60);
  check(H.errors.length === 0, 'no script errors (' + H.errors.length + ')' + (H.errors.length ? '\n' + H.errors.slice(0, 3).join('\n') : ''));
  console.log(fails.length ? '\nFAIL trader' : '\nPASS trader');
  process.exit(fails.length ? 1 : 0);
})();
