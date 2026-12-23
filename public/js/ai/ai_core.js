// One brain for every creature (round 10b). Four layers, all data-driven:
//  1. Blackboard: what a creature knows. Senses write facts (a seen target, a sound, being hurt, an alarm from its
//     herd); each fact fades over its own time, so a creature forgets what it hasn't seen again.
//  2. Utility: every goal in a creature's profile is scored from its facts through response curves; the best goal
//     wins, with a bonus for the goal it already has and a minimum hold time, so it doesn't flicker between two.
//  3. Executor: each module (pois.js for animals, npcs.js for people, zombie.js for zombies) turns the chosen goal
//     into steering, speed and stance. Steering, pathing and animation stay in their own code.
//  4. Director: attack tokens (only so many attackers at once on one target), surround slots, herd and horde
//     alarms, pack targets and territory leashes.
// Learning: each archetype keeps a small table of how well each goal paid off in each kind of situation (rewarded by
// damage dealt and kills, punished by damage taken and death), nudged after every fight and capped, so creatures
// drift toward what works against this player. The table is saved with the run.
// Thinking is staggered and slows with distance (8 times a second close by, 4 mid, 1 far); moving and animating
// still happen every frame.
(() => {
  const Z = window.Z, AI = (Z.AI = Z.AI || {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  AI.stats = { thinks: 0 };

  // ---------------------------------------------------------------- response curves
  // A curve maps an input already scaled to 0..1 onto a score of 0..1.
  AI.curve = (c, x) => {
    x = clamp(x, 0, 1);
    switch (c && c.t) {
      case 'pow': return Math.pow(x, c.k != null ? c.k : 2);
      case 'logi': { const k = c.k != null ? c.k : 10, m = c.m != null ? c.m : 0.5; return 1 / (1 + Math.exp(-k * (x - m))); }
      case 'inv': return 1 - (c.k != null ? Math.pow(x, c.k) : x);
      case 'step': return x >= (c.at != null ? c.at : 0.5) ? 1 : 0;
      case 'bell': { const m = c.m != null ? c.m : 0.5, w = c.w != null ? c.w : 0.25; return Math.exp(-((x - m) * (x - m)) / (2 * w * w)); }
      default: return clamp((c && c.m != null ? c.m : 1) * x + (c && c.b != null ? c.b : 0), 0, 1); // linear
    }
  };

  // ---------------------------------------------------------------- blackboard
  AI.board = (o) => o.bb || (o.bb = { f: Object.create(null) });
  // a fact holds a value and a confidence that fades to nothing over `ttl` seconds
  AI.know = (o, key, val = true, ttl = 5, now = AI.now) => {
    const f = AI.board(o).f; const e = f[key] || (f[key] = {});
    e.v = val; e.t = now; e.ttl = ttl;
  };
  AI.conf = (o, key, now = AI.now) => {
    const e = o.bb && o.bb.f[key]; if (!e) return 0;
    return e.ttl <= 0 ? 1 : clamp(1 - (now - e.t) / e.ttl, 0, 1);
  };
  AI.fact = (o, key, now = AI.now) => (AI.conf(o, key, now) > 0 ? o.bb.f[key].v : undefined);
  AI.forget = (o, key) => { if (o.bb) delete o.bb.f[key]; };
  AI.now = 0;
  AI.tick = (dt) => { AI.now += dt; AI.director.prune(AI.now); };

  // ---------------------------------------------------------------- thinking rate
  // true when it is time for this creature to think again; the first think is spread out so a crowd doesn't
  // all think on the same frame
  AI.HZ = (dist) => (dist < 30 ? 8 : dist < 70 ? 4 : 1);
  AI.due = (o, dist, dt) => {
    if (o._aiT == null) o._aiT = Math.random() / AI.HZ(dist);
    o._aiT -= dt;
    if (o._aiT > 0) return false;
    o._aiT += 1 / AI.HZ(dist);
    if (o._aiT < 0) o._aiT = 0;
    AI.stats.thinks++;
    return true;
  };

  // ---------------------------------------------------------------- utility scoring
  // A consideration reads one input from ctx, scales it between lo and hi, and passes it through a curve. A goal's
  // score is its weight times the product of its considerations (with the usual make-up factor so goals with more
  // considerations aren't punished for it), plus what the archetype has learned, plus the bonus for the current goal.
  const considerationScore = (cons, ctx) => {
    let s = 1, n = 0;
    for (const c of cons) {
      const raw = typeof c.in === 'function' ? c.in(ctx) : ctx[c.in];
      if (raw == null) { s = 0; break; }
      const lo = c.lo != null ? c.lo : 0, hi = c.hi != null ? c.hi : 1;
      const v = AI.curve(c.curve, (raw - lo) / ((hi - lo) || 1));
      s *= v; n++;
      if (s <= 0) break;
    }
    if (n > 1 && s > 0) { const mod = 1 - 1 / n; s += (1 - s) * mod * s; }
    return s;
  };
  AI.decide = (o, prof, ctx) => {
    const now = AI.now;
    if (o.forceGoal) { o.goal = o.forceGoal; o.goalAt = now; return o.goal; }
    const sit = AI.situation(ctx), arch = prof.id, held = now - (o.goalAt || -99);
    let best = null, bestS = -Infinity;
    const scores = o.aiScores || (o.aiScores = {});
    for (const g of prof.goals) {
      if (g.when && !g.when(ctx, o)) { scores[g.id] = 0; continue; }
      let s = (g.w != null ? g.w : 1) * considerationScore(g.cons || [], ctx);
      if (s > 0) s += AI.learn.bias(arch, sit, g.id) * (prof.learnW != null ? prof.learnW : 1);
      if (g.id === o.goal) s += prof.inertia != null ? prof.inertia : 0.1;
      scores[g.id] = s;
      if (s > bestS) { bestS = s; best = g.id; }
    }
    // keep the current goal for its minimum hold time unless something scores far above it (an emergency)
    if (o.goal && best !== o.goal && held < (prof.hold || 0.6) && scores[o.goal] > 0 && bestS < scores[o.goal] + 0.35) best = o.goal;
    if (best !== o.goal) { o.goal = best; o.goalAt = now; AI.learn.episode(o, arch, sit, best); }
    o.aiSit = sit;
    return best;
  };
  // the three best goals, for the debug overlay
  AI.top = (o, n = 3) => Object.entries(o.aiScores || {}).sort((a, b) => b[1] - a[1]).slice(0, n);

  // what kind of situation the creature is in: its health, how close the fight is and whether its side outnumbers
  AI.situation = (ctx) => {
    const hp = ctx.hp == null ? 1 : ctx.hp, d = ctx.targetD == null ? 99 : ctx.targetD;
    return (hp > 0.66 ? 'H' : hp > 0.33 ? 'M' : 'L') + (d < 6 ? 'n' : d < 20 ? 'm' : 'f') + ((ctx.friends || 0) > (ctx.foes || 1) ? '+' : '-');
  };

  // ---------------------------------------------------------------- learning
  const L = (AI.learn = { tables: Object.create(null), LR: 0.18, CAP: 0.25 });
  L.bias = (arch, sit, goal) => { const t = L.tables[arch]; const e = t && t[sit + '|' + goal]; return e ? e.v : 0; };
  // remember the last few goals a creature took (and in what situation) so a reward can be shared among them
  L.episode = (o, arch, sit, goal) => {
    const ep = o.aiEp || (o.aiEp = []);
    ep.push({ arch, sit, goal, t: AI.now });
    if (ep.length > 4) ep.shift();
  };
  // a reward of -1..1 nudges the recent goals' values, most for the newest; values stay within +-CAP
  L.credit = (o, r) => {
    const ep = o.aiEp; if (!ep || !ep.length) return;
    r = clamp(r, -1, 1);
    for (let i = ep.length - 1, k = 1; i >= 0; i--, k *= 0.5) {
      const e = ep[i];
      if (AI.now - e.t > 30) continue;
      const t = L.tables[e.arch] || (L.tables[e.arch] = Object.create(null));
      const key = e.sit + '|' + e.goal, cell = t[key] || (t[key] = { v: 0, n: 0 });
      cell.v = clamp(cell.v + L.LR * k * (r * L.CAP - cell.v), -L.CAP, L.CAP);
      cell.n++;
    }
  };
  L.reset = () => { L.tables = Object.create(null); };
  AI.serialize = () => JSON.parse(JSON.stringify({ learn: L.tables }));
  AI.restore = (d) => { L.reset(); if (d && d.learn) for (const a in d.learn) { L.tables[a] = Object.create(null); for (const k in d.learn[a]) { const c = d.learn[a][k]; L.tables[a][k] = { v: clamp(+c.v || 0, -L.CAP, L.CAP), n: c.n | 0 }; } } };

  // ---------------------------------------------------------------- director
  const D = (AI.director = { tokens: new Map(), alarms: [], packs: new Map() });
  // attack tokens: at most `max` attackers on one target at once; a token lasts `ttl` seconds unless renewed
  D.token = (target, o, max = 2, ttl = 2.5) => {
    let s = D.tokens.get(target); if (!s) D.tokens.set(target, (s = new Map()));
    if (s.has(o)) { s.set(o, AI.now + ttl); return true; }
    if (s.size >= max) return false;
    s.set(o, AI.now + ttl); return true;
  };
  D.release = (o) => { for (const s of D.tokens.values()) s.delete(o); };
  D.holders = (target) => { const s = D.tokens.get(target); return s ? s.size : 0; };
  // surround: spread the creatures attacking one target evenly around it; this creature's angle (radians)
  D.slot = (target, o, members) => {
    const list = members.filter(m => m.alive !== false).sort((a, b) => (a.aiId || 0) - (b.aiId || 0));
    const i = Math.max(0, list.indexOf(o)), n = Math.max(1, list.length);
    return (target.aiSlotBase || 0) + (i / n) * Math.PI * 2;
  };
  // an alarm (a deer that bolts, a scream, a gunshot heard by a camp) that others of its group pick up
  D.alarm = (group, x, z, r, from, kind = 'alarm') => { D.alarms.push({ group, x, z, r, from, kind, t: AI.now }); if (D.alarms.length > 64) D.alarms.shift(); };
  D.heard = (o, group, x, z, maxAge = 1.5) => {
    for (let i = D.alarms.length - 1; i >= 0; i--) {
      const a = D.alarms[i];
      if (AI.now - a.t > maxAge) break;
      if (a.group === group && a.from !== o && Math.hypot(a.x - x, a.z - z) < a.r) return a;
    }
    return null;
  };
  // a pack shares one target: the first member to choose one sets it, the rest follow it while it lasts
  D.packTarget = (pack, cand, ttl = 4) => {
    const p = D.packs.get(pack);
    if (p && p.until > AI.now && p.target && p.target.alive !== false && !p.target.dead) { if (cand === p.target || !cand) p.until = AI.now + ttl; return p.target; }
    if (cand) D.packs.set(pack, { target: cand, until: AI.now + ttl });
    return cand;
  };
  D.prune = (now) => {
    for (const [t, s] of D.tokens) { for (const [o, until] of s) if (until < now || o.alive === false) s.delete(o); if (!s.size) D.tokens.delete(t); }
    for (const [k, p] of D.packs) if (p.until < now) D.packs.delete(k);
  };
  D.reset = () => { D.tokens.clear(); D.alarms.length = 0; D.packs.clear(); };
  AI.reset = () => { D.reset(); L.reset(); AI.stats.thinks = 0; };

  let nextId = 1;
  AI.id = (o) => o.aiId || (o.aiId = nextId++);
})();
