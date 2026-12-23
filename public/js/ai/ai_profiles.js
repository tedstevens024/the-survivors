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
})();
