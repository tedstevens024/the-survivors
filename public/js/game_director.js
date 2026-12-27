// The run director and pacing: what spawns where and when (zombie mix, spawn spots, screamer calls), game modes and
// Arcade presets, calm/build-up/peak/relief phases, day and night, the blood moon, the quiet zone round a base, the
// attention meter, timed events and bosses. Split out of game.js; game.js calls director through G._in each frame.
(() => {
  const Z = window.Z;
  const { clamp, lerp } = Z;
  const G = Z.Game, I = G._in, P = G.P;

  // ---------------------------------------------------------------- the run director: spawns, ecosystem archetypes, events, bosses
  const SPAWN_W = (t) => ({
    walker: 10,
    runner: t > 60 ? 2.4 + t / 115 : 0.8,
    screamer: t > 75 ? 0.75 + t / 340 : 0,
    stalker: t > 85 ? 0.85 + t / 310 : 0,
    spitter: t > 110 ? 0.85 + t / 320 : 0,
    crawler: 1.4,
    climber: t > 110 ? 0.9 + t / 260 : 0,
    bloater: t > 140 ? 1.0 + t / 290 : 0,
    demolisher: t > 200 ? 0.5 + t / 360 : 0,
    brute: t > 210 ? 0.55 + t / 500 : 0,
    juggernaut: t > 260 ? 0.45 + t / 520 : 0,
  });
  G.onScreamerAlert = (screamPos, playerPos) => {
    if (!I.R || !Z.Zombies) return;
    const cap = Z.quality ? Z.quality.maxZ : 32;
    G.msg && G.msg('A Screamer shrieked — nearby infected are converging!');
    let added = 0;
    for (let i = 0; i < 3 && Z.Zombies.list.length < cap; i++) {
      const sp = spawnSpot(22, 38, playerPos || P.pos);
      if (sp) {
        const zb = G.spawnZombie(i === 0 ? 'runner' : 'walker', sp[0], sp[1], { wander: false });
        if (zb) { zb.lastSeen.copy(playerPos || P.pos); zb.memoryT = 16; added++; }
      }
    }
    return added;
  };
  function pickType(t) { const w = SPAWN_W(t); let s = 0; for (const k in w) s += w[k]; let x = Math.random() * s; for (const k in w) { x -= w[k]; if (x <= 0) return k; } return 'walker'; }
  function spawnSpot(minD, maxD, center = P.pos, avoid = null) {
    const W = Z.World;
    for (let i = 0; i < 14; i++) {
      // prefer spots behind or beside the player
      const a = P.yaw + Math.PI + (Math.random() - 0.5) * (i < 7 ? 3.2 : 6.28), d = minD + Math.random() * (maxD - minD);
      const x = center.x - Math.sin(a) * d * (i % 2 ? 1 : -1) * 0 + Math.sin(a + Math.PI) * d, z = center.z + Math.cos(a + Math.PI) * d;
      if (!W.isLoaded(x, z)) continue;
      const y = W.heightAt(x, z);
      if (W.blocked(x, z, 0.5, y, 1.6) || W.buildingAt(x, z)) continue;
      if (avoid && Math.hypot(x - avoid.x, z - avoid.z) < avoid.r + 25) continue; // nothing new appears around a fortified base
      return [x, z];
    }
    return null;
  }
  // How much stronger the dead are after t seconds. Arcade keeps climbing until you fall. Survival has no end, so there it
  // starts out just as steep and levels off: their hits at a little over twice, their health at three and a half times.
  // (Without that, an hour into a save every bite killed at full health and a walker took ten times the bullets.)
  G.growth = (t, per, top) => (G.isSurvival() ? 1 + (top - 1) * (1 - Math.exp(-t / per / (top - 1))) : 1 + t / per);
  G.spawnZombie = (type, x, z, opts = {}) => {
    const t = I.R ? I.R.t : 0;
    const zb = Z.Zombies.spawn(type, x, z, { hpMul: G.growth(t, 420, 3.5) * (opts.hpMul || 1), spdMul: opts.spdMul || 1, wander: opts.wander, rise: opts.rise });
    if (opts.dir != null) { zb.wanderDir = opts.dir; }
    return zb;
  };
  // ---------------------------------------------------------------- pacing: modes, phases, day and night, attention
  // Modes are picked on the hub. Density scales how many dead are about, escalation how fast
  // the run gets harder. The run breathes: calm, build-up, peak and relief phases, quiet days,
  // dangerous nights, a scheduled blood moon, a quiet zone round a fortified base, and an
  // attention meter fed by noise and light.
  const MODES = {
    survival: {
      name: 'Survival',
      sub: '7DTD × Valheim × Minecraft × DayZ × Rust',
      ruleset: 'survival',
      density: 0.85, escalation: 0.75, bloodEvery: 7,
      desc: 'Pure open-world survival: NO wall-buys, NO perk machines, NO CoD power-up drops, NO raid timer. Scavenge gun safes & cabinets, chop/mine resources, craft weapons & storage chests, place a bedroll, engineer Valheim forts, survive the 7-day Blood Moon!',
    },
    arcade: {
      name: 'Arcade',
      sub: 'Only you and the dead',
      ruleset: 'arcade',
      density: 1.0, escalation: 1.0, bloodEvery: 2,
      desc: 'All-out zombie shooter: nobody else is left alive. Chalked wall-buys, perk machines, mystery caches, the forge, power-up drops, points and 45-minute extraction raids, with full destruction, drivable vehicles, building, wild animals and infected ones.',
    },
  };
  const ARCADE_PRESETS = {
    explorer: { name: 'Explorer', density: 0.5, escalation: 0.6, bloodEvery: 3 },
    standard: { name: 'Standard', density: 1.0, escalation: 1.0, bloodEvery: 2 },
    hardcore: { name: 'Hardcore', density: 1.5, escalation: 1.5, bloodEvery: 1 },
  };
  G.MODES = MODES;
  G.ARCADE_PRESETS = ARCADE_PRESETS;
  G.getMode = () => {
    let m = null; try { m = JSON.parse(localStorage.getItem('hty_mode') || 'null'); } catch (e) { m = null; }
    // Migrate legacy explorer/standard/hardcore saves cleanly to Arcade; default fresh players to Survival!
    if (!m) m = { id: 'survival' };
    if (ARCADE_PRESETS[m.id]) m = Object.assign({ preset: m.id }, ARCADE_PRESETS[m.id], m, { id: 'arcade' });
    if (!MODES[m.id]) m = { id: 'survival' };
    const b = MODES[m.id];
    const preset = m.id === 'arcade' ? (ARCADE_PRESETS[m.preset] ? m.preset : 'standard') : null;
    const pb = preset ? ARCADE_PRESETS[preset] : b;
    const density = clamp(m.density != null ? +m.density : pb.density, 0.25, 2);
    const escalation = clamp(m.escalation != null ? +m.escalation : pb.escalation, 0.25, 2);
    const bloodEvery = clamp(m.bloodEvery != null ? (+m.bloodEvery | 0) : pb.bloodEvery, 1, 7);
    return { id: m.id, name: b.name, sub: b.sub, ruleset: b.ruleset, preset, density, escalation, bloodEvery, reward: clamp(0.6 + density * 0.2 + escalation * 0.2, 0.6, 1.4) };
  };
  G.setMode = (m) => { try { localStorage.setItem('hty_mode', JSON.stringify(m)); } catch (e) { /* private mode */ } };
  const DUSK = 0.72, FULLDARK = 0.79, DAWN = 0.25;
  G.untilTod = (target) => ((target - G.tod + 1) % 1) * 960; // seconds until the clock reaches target
  // the base: the densest cluster of four or more player structures
  function findBase() {
    const L = Z.Base.list; if (L.length < 4) return null;
    let best = null, bn = 0;
    for (const s of L) { let n = 0; for (const o of L) if ((o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 324) n++; if (n > bn) { bn = n; best = s; } }
    if (bn < 4) return null;
    let cx = 0, cz = 0, lights = 0; const mem = L.filter(o => (o.x - best.x) ** 2 + (o.z - best.z) ** 2 < 324);
    for (const o of mem) { cx += o.x; cz += o.z; if (o.def.id === 'light') lights++; }
    cx /= mem.length; cz /= mem.length;
    let r = 0; for (const o of mem) r = Math.max(r, Math.hypot(o.x - cx, o.z - cz));
    return { x: cx, z: cz, r: Math.max(12, r + 6), n: mem.length, lights };
  }
  G.baseZone = () => (I.R && I.R.base) || null;
  G.inQuietZone = () => { const bz = I.R && I.R.base; return !!bz && Math.hypot(P.pos.x - bz.x, P.pos.z - bz.z) < bz.r; };
  const PHASE_T = { calm: [50, 80], build: [40, 60], peak: [30, 45], relief: [20, 30] };
  function setPhase(name, mul = 1) { const p = I.R.pace, [a, b] = PHASE_T[name]; p.phase = name; p.t = (a + Math.random() * (b - a)) * mul; p.len = p.t; p.high = 0; G.onPhase && G.onPhase(name); }
  G.pacePush = (n) => { if (I.R && I.R.pace) I.R.pace.int = clamp(I.R.pace.int + n, 0, 100); };
  function updatePace(dt, night, quiet) {
    const p = I.R.pace, M = I.R.mode, bigEvent = I.R.event && (I.R.event.type === 'bloodmoon' || I.R.event.type === 'siege' || I.R.event.type === 'horde');
    // intensity: zombies on you, damage taken and kills push it up; it settles on its own
    let close = 0; for (const zb of Z.Zombies.list) if (zb.alive && zb.state === 'chase' && (zb.pos.x - P.pos.x) ** 2 + (zb.pos.z - P.pos.z) ** 2 < 225) close++;
    p.int = clamp(p.int + close * dt * 1.6 - dt * 4, 0, 100);
    if (bigEvent) { if (p.phase !== 'peak') setPhase('peak'); p.t = Math.max(p.t, 5); return; } // an event is a peak until it ends
    p.t -= dt;
    if (p.phase === 'calm' && p.t <= 0) setPhase('build', 1 / Math.sqrt(M.escalation));
    else if (p.phase === 'build' && (p.t <= 0 || p.int > 75)) {
      setPhase('peak');
      // random events only start at a peak, after their own cooldown
      if (I.R.nextEvent <= 0 && !I.R.bloodTonight) { I.R.nextEvent = (95 + Math.random() * 50) / M.escalation; const opts = ['horde', 'fog', 'drop', 'siege']; G.startEvent(opts[(Math.random() * opts.length) | 0]); }
    } else if (p.phase === 'peak') { if (p.int > 85) p.high += dt; if (p.t <= 0 || p.high > 20) setPhase('relief'); }
    else if (p.phase === 'relief' && p.t <= 0 && (p.int < 40 || p.t < -40)) setPhase('calm', (night > 0.5 ? 0.6 : 1.2) * (quiet ? 1.7 : 1) / Math.sqrt(M.escalation));
  }
  function phaseMul() {
    const p = I.R.pace;
    if (p.phase === 'calm') return 0.35;
    if (p.phase === 'build') return 0.5 + 0.5 * (1 - p.t / Math.max(1, p.len));
    if (p.phase === 'peak') return 1.1;
    return 0;
  }
  function updateClock() {
    // count dusks; warn about a blood moon at dusk, start it at full dark
    const tod = G.tod, prev = I.R.lastTod == null ? tod : I.R.lastTod; I.R.lastTod = tod;
    const crossed = (x) => prev !== tod && (prev < tod ? prev < x && tod >= x : prev < x || tod >= x);
    if (crossed(DAWN)) {
      I.R.day++;
      if (G.isSurvival()) {
        G._in.refreshTraderStock();
        G.banner(`Day ${I.R.day} · 06:00`, 'Trader Outpost is now OPEN · New supplies in stock', 3.4);
      } else if (I.R.day > 1) G.banner(`Day ${I.R.day}`, 'The dead slow down in the light', 3);
    }
    if (G.isSurvival() && crossed(0.91)) {
      G.msg('21:50 — Trader Outpost shuttered for the night! Reopens at 06:00 dawn.');
    }
    if (crossed(DUSK)) {
      I.R.nightN++;
      if (I.R.nightN % I.R.mode.bloodEvery === 0) { I.R.bloodTonight = true; G.banner('Blood moon tonight', 'The horde comes at full dark. Get somewhere you can hold', 5); Z.Audio.radio(); }
      else G.banner('Night is falling', 'More of them, and faster', 3);
    }
    if (I.R.bloodTonight && crossed(FULLDARK)) { I.R.bloodTonight = false; G.startEvent('bloodmoon'); }
  }
  function updateAttention(dt, night) {
    const wx = I.R.wx;
    const muffle = 1 - Math.min(0.5, wx.rain * 0.4 + wx.storm * 0.2); // rain and storms cover your noise
    let gain = G.noise * 14 * muffle;
    // lights at night: floodlights at the base, and fires
    if (night > 0.4) { let lit = 0; for (const s of Z.Base.list) if (s.def.id === 'light' && (s.x - P.pos.x) ** 2 + (s.z - P.pos.z) ** 2 < 2500) lit++; gain += Math.min(4, lit) * 0.9 * night; }
    if (I.R.event && I.R.event.type === 'fog') gain *= 0.7;
    I.R.attn = clamp(I.R.attn + gain * dt - dt * (2.5 + I.R.attn * 0.03), 0, 100);
    G.attention = I.R.attn;
    I.R.attnT -= dt;
    if (I.R.attn > 70 && I.R.attnT <= 0 && !(I.R.event && I.R.event.type === 'bloodmoon')) {
      // too loud: a pack comes straight for you
      I.R.attnT = 60; I.R.attn -= 30;
      const sp = spawnSpot(40, 60); if (sp) { const n = Math.round((4 + Math.floor(I.R.te / 120)) * I.R.mode.density) + 2; for (let i = 0; i < n; i++) G.spawnZombie(pickType(I.R.te), sp[0] + (Math.random() - 0.5) * 6, sp[1] + (Math.random() - 0.5) * 6); G.banner('Something heard that', 'A pack is coming your way', 2.5); }
    }
  }
  function director(dt) {
    const t = I.R.t, ZL = Z.Zombies.list, M = I.R.mode;
    const te = I.R.te = t * M.escalation; // difficulty follows escalated time
    I.R.baseT -= dt; if (I.R.baseT <= 0) { I.R.baseT = 1; I.R.base = findBase(); }
    const quiet = G.inQuietZone();
    const day = Z.World.dayness || 0, night = 1 - day;
    updateClock();
    updatePace(dt, night, quiet);
    updateAttention(dt, night);
    const e = I.R.event, bigEvent = e && (e.type === 'bloodmoon' || e.type === 'siege');
    G.threat = Math.min(10, 1 + Math.floor(te / 90));
    G.zombieSpeedMul = (1 + Math.min(0.35, te / 1500)) * (0.88 + night * 0.2) + (e && e.type === 'bloodmoon' ? 0.2 : 0);
    G.zombieDmgMul = G.growth(te, 700, 2.2);
    const dayMul = lerp(0.62, 1.32, night); // fewer by day: with people further off nobody else thins them out for you
    const phase = I.R.pace.phase;
    // Core 80/15/5 World Balance: Zombies ALWAYS dominate the post-apocalyptic world from minute 1!
    let cap = Math.max(night > 0.5 ? 14 : 11, (14 + te / 12) * M.density * phaseMul() * dayMul * (quiet && !bigEvent ? 0.72 : 1) + I.R.attn * 0.14);
    if (e && e.type !== 'fog') cap += 14 * M.density;
    if (I.R.extract) cap += 12 * M.density;
    G.spawnWant = cap; // before the hardware limit
    const grace = G.inGrace();
    if (grace && !bigEvent) cap = Math.min(cap, G.isSurvival() ? 8 : 12);
    cap = Math.min(Z.quality.maxZ, Math.round(cap));
    G.spawnCap = cap;
    // nothing new during relief unless something is forcing it (still maintain minimum undead presence)
    const relief = phase === 'relief' && !e && !I.R.extract && ZL.length >= 10;
    I.R.spawnT -= dt;
    if (I.R.spawnT <= 0 && ZL.length < cap && !relief) {
      const fastFill = ZL.length < 10 ? 0.45 : 1.0;
      I.R.spawnT = Math.max(0.28, (2.1 - te / 260) * fastFill) * (night > 0.5 ? 0.7 : 1.05) / Math.sqrt(M.density) * (I.R.attn > 40 ? 0.75 : 1);
      // days are mostly far wanderers; nights and peaks bring them close
      const near = !grace && Math.random() < (phase === 'peak' ? 0.6 : 0.12 + night * 0.4);
      const sp = spawnSpot(near ? 18 : 30, near ? 30 : 55, P.pos, bigEvent ? null : I.R.base);
      const rise = near && (night > 0.5 || phase === 'peak') && !(quiet && !bigEvent) && Math.random() < 0.7;
      // during the landing grace period new arrivals are slow wanderers, not hunters sent straight at the player
      let type = pickType(te); if (grace && type === 'runner') type = 'walker';
      if (sp) G.spawnZombie(type, sp[0], sp[1], { rise, wander: grace || (!near && Math.random() < (night > 0.5 ? 0.55 : 0.9)) });
    }
    // wandering hordes cross the land; by day they pass by unless they notice you
    I.R.hordeT -= dt;
    if (I.R.hordeT <= 0 && !grace) {
      I.R.hordeT = (70 + Math.random() * 50) / M.escalation * (day > 0.5 ? 1.5 : 1);
      const sp = relief ? null : spawnSpot(55, 75, P.pos, I.R.base);
      if (sp && ZL.length < cap + 8) { const dir = Math.atan2(P.pos.z - sp[1], P.pos.x - sp[0]) + (Math.random() - 0.5) * (day > 0.5 ? 1.6 : 0.8); const n = Math.round((6 + Math.floor(te / 90)) * M.density * (day > 0.5 ? 0.6 : 1)); for (let i = 0; i < n; i++) G.spawnZombie(pickType(te), sp[0] + (Math.random() - 0.5) * 7, sp[1] + (Math.random() - 0.5) * 7, { wander: true, dir }); }
    }
    // timed events
    I.R.nextEvent -= dt;
    if (e) {
      e.t -= dt;
      if (e.type === 'horde' || e.type === 'siege' || e.type === 'bloodmoon') {
        e.waveT -= dt;
        if (e.t < e.dur && e.waveT <= 0 && ZL.length < cap + 10) {
          e.waveT = (e.type === 'siege' ? 1.0 : e.type === 'bloodmoon' ? 0.9 : 1.6) / Math.sqrt(M.density);
          const sp = spawnSpot(24, 42, e.center || P.pos); if (sp) G.spawnZombie(pickType(te + 60), sp[0], sp[1], { rise: Math.random() < (e.type === 'bloodmoon' ? 0.5 : 0.3) });
        }
      }
      if (e.type === 'siege' && !e.started && e.t < e.dur) { e.started = true; Z.Audio.alarm(); G.banner('The siege is here', 'Hold your ground', 3); }
      if (e.t <= 0) {
        if (e.type === 'siege' || e.type === 'horde' || e.type === 'bloodmoon') {
          const big = e.type === 'horde' ? 400 : e.type === 'siege' ? 800 : 1200;
          if (!G.isSurvival()) G.addPoints(big);
          if (e.type === 'bloodmoon') G.questProgress('bloodmoon', 1);
          G.banner({ siege: 'Siege survived', horde: 'Horde survived', bloodmoon: 'You lived through the blood moon' }[e.type], '', 3); G.addXP(big / 4);
        }
        I.R.event = null; setPhase('relief', e.type === 'bloodmoon' ? 1.6 : 1);
      }
    }
    // bosses only show up once things are building
    I.R.nextBoss -= dt;
    if (I.R.nextBoss <= 0 && (phase === 'build' || phase === 'peak')) { I.R.nextBoss = (240 + Math.random() * 60) / M.escalation; const sp = spawnSpot(30, 45, P.pos, I.R.base); if (sp) { I.R.boss = G.spawnZombie('boss', sp[0], sp[1], { hpMul: 1 + I.R.bossesKilled * 0.5 }); Z.Audio.scream(I.R.boss.pos); G.banner('A Hulk is coming', 'Big, fast, angry', 3.5); for (let i = 0; i < 6; i++) G.spawnZombie('runner', sp[0] + (Math.random() - 0.5) * 6, sp[1] + (Math.random() - 0.5) * 6); } }
    if (I.R.boss && !I.R.boss.alive) I.R.boss = null;
  }
  G.startEvent = (type) => {
    const e = { type, t: 60, dur: 60, waveT: 0 };
    if (type === 'horde') { e.t = e.dur = 50; G.banner('Horde incoming', 'They heard you', 3); Z.Audio.alarm(); }
    if (type === 'bloodmoon') { e.t = e.dur = 150; e.center = I.R.base && G.inQuietZone() ? new Z.M.Vector3(I.R.base.x, 0, I.R.base.z) : null; G.banner('Blood Moon', 'The horde is here. Faster dead, 1.5x points', 4); Z.Audio.alarm(); }
    if (type === 'fog') { e.t = e.dur = 70; G.banner('The fog rolls in', 'Stay close to the light', 3); }
    if (type === 'drop') { e.t = e.dur = 60; const a = Math.random() * 6.28; const pos = new Z.M.Vector3(P.pos.x + Math.cos(a) * 35, 0, P.pos.z + Math.sin(a) * 35); e.drop = Z.Stations.spawnDrop(pos); e.center = pos; G.banner('Supply drop', 'Weapons and loot. The dead want it too', 3.5); e.type = 'horde'; e.label = 'drop'; e.t = e.dur = 45; e.waveT = 6; }
    if (type === 'siege') { e.t = 115; e.dur = 75; e.center = I.R.base ? new Z.M.Vector3(I.R.base.x, 0, I.R.base.z) : P.pos.clone(); G.banner('A siege is coming in 40 seconds', I.R.base ? 'They are heading for your base' : 'Build walls, traps and turrets [B]', 4.5); Z.Audio.radio(); }
    I.R.event = e;
  };

  I.director = director;
})();
