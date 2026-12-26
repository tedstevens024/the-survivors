// The data side of the shared brain: one profile per archetype. Each goal lists its considerations (an input from
// the creature's situation, the range that input is scaled over, and the response curve), and a weight. Tuning a
// creature means editing numbers here, not code.
//
// Inputs every executor provides (missing ones make a goal score 0):
//   hp       0..1 health
//   danger   0..1 how threatened it feels (nearest threat's distance against its comfort range, an alarm from its
//            group, gunfire close by)
//   targetD  metres to its chosen target (undefined with none)
//   hurt     0..1 how recently it was hurt
//   homeD    metres from its home (spawn point, camp or den)
//   heat     0..1 how recently loud fighting was heard (infected animals are drawn to it)
//   unseen   0..1 how unlikely its target is to see it coming (1 = the target is looking away)
//   friends, foes  counts close by (for the learning table's situation)
(() => {
  const Z = window.Z, AI = Z.AI;
  const P = (AI.profiles = AI.profiles || {});
  const lin = { t: 'lin' }, inv = { t: 'inv' };

  // ---------------------------------------------------------------- wildlife
  const prey = (id, extra = {}) => ({
    id, inertia: 0.08, hold: 0.8, learnW: 0.4,
    goals: [
      { id: 'graze', w: 0.35, cons: [{ in: 'danger', curve: inv }] },
      { id: 'flee', w: 1, cons: [{ in: 'danger', curve: { t: 'logi', k: 12, m: extra.nerve || 0.35 } }] },
      { id: 'home', w: 0.6, cons: [{ in: 'homeD', lo: 40, hi: 90, curve: { t: 'pow', k: 2 } }] },
      ...(extra.goals || []),
    ],
  });
  P.deer = prey('deer');
  P.rabbit = prey('rabbit', { nerve: 0.25 });
  // a boar grazes and flees like a deer but turns on whatever hurt it when it is close
  P.boar = prey('boar', {
    nerve: 0.45,
    goals: [{ id: 'charge', w: 1.6, cons: [{ in: 'hurt', curve: lin }, { in: 'targetD', lo: 0, hi: 16, curve: inv }] }],
  });

  const predator = (id, o = {}) => ({
    id, inertia: 0.1, hold: 0.9, learnW: 1,
    goals: [
      { id: 'prowl', w: 0.3, cons: [] },
      { id: 'hunt', w: 1, cons: [{ in: 'targetD', lo: 0, hi: o.range || 20, curve: { t: 'inv', k: 0.6 } }, { in: 'hp', curve: { t: 'logi', k: 10, m: 0.3 } }] },
      // creep up on a target that hasn't noticed it, then rush in once close (hunt takes over)
      ...(o.stalk ? [{ id: 'stalk', w: 0.9, cons: [{ in: 'targetD', lo: 0, hi: 34, curve: { t: 'bell', m: 0.62, w: 0.2 } }, { in: 'unseen', curve: lin }] }] : []),
      // a badly hurt healthy animal backs off from a fight
      ...(o.retreat ? [{ id: 'retreat', w: 1.25, cons: [{ in: 'hp', curve: { t: 'logi', k: -14, m: 0.3 } }, { in: 'targetD', lo: 0, hi: 18, curve: inv }] }] : []),
      ...(o.heat ? [{ id: 'investigate', w: 0.7, cons: [{ in: 'heat', curve: lin }] }] : []),
      { id: 'home', w: 0.75, cons: [{ in: 'homeD', lo: o.leash || 60, hi: (o.leash || 60) + 50, curve: { t: 'pow', k: 2 } }] },
    ],
  });
  P.wolf = predator('wolf', { stalk: true, retreat: true, range: 20, leash: 70 });
  P.bear = predator('bear', { retreat: true, range: 16, leash: 55 });
  P.infected_wolf = predator('infected_wolf', { range: 28, heat: true, leash: 120 });
  P.infected_bear = predator('infected_bear', { range: 28, heat: true, leash: 120 });
  P.infected_raven = predator('infected_raven', { range: 28, heat: true, leash: 140 });

  // ---------------------------------------------------------------- bosses (round 15)
  // What the Hulk and the Apex can do besides walk up and hit you (zombie.js scores these against their other
  // tactics, with the same learning). charge: a roar, then a straight run at where you stood; step aside and it runs
  // on, and a wall or a trunk stops it dead and leaves it open. rally: at these parts of its health it roars, and the
  // dead near by come in a frenzy. up: how far above it you must be before it throws rubble at you. rage: under this
  // much health it moves faster and rests less.
  P.boss = { id: 'boss', charge: { near: 7, far: 27, wind: 1.0, run: 1.7, speed: 9.4, cd: 10, dmg: 44, stun: 2.0 }, rally: [0.65, 0.32], rallyR: 42, up: 2.0, rage: { hp: 0.3, speed: 1.18, cd: 0.6 } };
  P.apex = { id: 'apex', charge: { near: 8, far: 30, wind: 0.85, run: 1.9, speed: 10.2, cd: 12, dmg: 56, stun: 1.7 }, rally: [0.7, 0.4, 0.15], rallyR: 50, up: 0, rage: { hp: 0.35, speed: 1.15, cd: 0.6 } };

  // ---------------------------------------------------------------- people (round 10b, phase 2)
  // fight whatever pickTarget chose; when hurt and still in it, fall back to cover (crouched, further off); when
  // badly hurt and outnumbered, break and run; otherwise patrol, and head home when far from it
  //   outnumbered  0..1 how many more foes than friends are close by
  const person = (id, o = {}) => ({
    id, inertia: 0.12, hold: 1.0, learnW: 0.8,
    goals: [
      { id: 'patrol', w: 0.3, cons: [] },
      { id: 'fight', w: 1, cons: [{ in: 'targetD', lo: 0, hi: o.range || 46, curve: { t: 'inv', k: 2 } }, { in: 'hp', curve: { t: 'logi', k: 12, m: o.nerve || 0.3 } }] },
      { id: 'cover', w: 1.2, cons: [{ in: 'hurt', curve: lin }, { in: 'targetD', lo: 0, hi: o.range || 46, curve: { t: 'inv', k: 2 } }, { in: 'hp', curve: { t: 'bell', m: 0.45, w: 0.22 } }] },
      ...(o.noFlee ? [] : [{ id: 'flee', w: 1.3, cons: [{ in: 'hp', curve: { t: 'logi', k: -14, m: o.breakAt || 0.25 } }, { in: 'outnumbered', curve: { t: 'logi', k: 8, m: 0.25 } }, { in: 'targetD', lo: 0, hi: 32, curve: inv }] }]),
      { id: 'home', w: 0.6, cons: [{ in: 'homeD', lo: 30, hi: 80, curve: { t: 'pow', k: 2 } }] },
    ],
  });
  P.raiders = person('raiders', { nerve: 0.25, breakAt: 0.28 });
  P.survivors = person('survivors', { nerve: 0.35, breakAt: 0.32 });
  P.militia = person('militia', { nerve: 0.15, breakAt: 0.15, range: 52 });
  // companions stay with you: they never run off, they fight or take cover while following
  P.companion = person('companion', { nerve: 0.2, noFlee: true, range: 40 });
})();
