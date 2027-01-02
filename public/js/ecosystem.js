// ============================================================================
// SYSTEMIC OPEN-WORLD AI ECOSYSTEM, FACTION REPUTATION, GLOBAL HEAT & HORDE MIGRATION
// 1. Core 80/15/5 Threat & Population Ratio (Zombies 80% / Wildlife 15% / Human Factions 5%)
// 2. Three-Tier Human Faction Reputation Manager (-100..+100):
//    - Hostile Raiders (Locked -100 Permanent Hostile)
//    - Cautious Survivors (Starts Neutral 0; warns armed/trespassing players; unlock trust)
//    - Secretive Militias / HELIOS Remnant (Starts Cold -25; shoots trespassers until proven)
// 3. Universal Four-Way Faction Hostility Matrix (Player, Zombies, Raiders, Survivors,
//    Militia, Healthy Wildlife, Infected Wildlife)
// 4. Global Acoustic/Heat Field & Off-Screen Nomadic Zombie Horde Migration
// 5. Emergent Open-World Encounters & Live [F4] Ecosystem Debug Overlay
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp, lerp } = Z;

  const Eco = (Z.Eco = {
    // Target world threat/population split: Zombies dominate the post-apocalypse!
    RATIO: { zombies: 0.80, wildlife: 0.15, humans: 0.05 },
    factions: {},
    heatSources: [],
    hordes: [],
    events: [],
    baseHeat: 0,
    debugOpen: false,
    _debugEl: null,
    _eventCd: 35,
    _hordeInit: false,
  });

  // ---------------------------------------------------------------- 1. FACTION REGISTRY & REPUTATION (-100 .. +100)
  const DEFAULT_FACTIONS = {
    raiders: {
      id: 'raiders',
      name: 'Hostile Raiders',
      tag: 'RAIDER',
      color: '#ff4a3a',
      rep: -100,
      locked: true,
      territory: 'Outlaw Roads & Convoy Wrecks',
      desc: 'Desperate bandits who shoot on sight, set road ambushes, and raid high-heat bases. Permanently hostile.',
    },
    survivors: {
      id: 'survivors',
      name: 'Cautious Survivors',
      tag: 'SURVIVOR',
      color: '#52e09b',
      rep: 0,
      locked: false,
      territory: 'Outpost Camps & Suburban Shelters',
      desc: 'Suspicious scavenger groups. Lower weapons near camps; rescue squads, clear nests & trade to earn backup & discounts.',
    },
    militia: {
      id: 'militia',
      name: 'HELIOS Militia',
      tag: 'MILITIA',
      color: '#f2b84b',
      rep: -25,
      locked: false,
      territory: 'Restricted Bio-Lab & Military Vaults',
      desc: 'Secretive military remnants guarding quarantine zones. Hostile to trespassers until you prove your value on HELIOS ops.',
    },
  };

  Eco.registerFaction = (def) => {
    Eco.factions[def.id] = Object.assign({ rep: 0, locked: false, color: '#ccc', tag: def.id.toUpperCase() }, def);
  };

  Eco.reset = () => {
    Eco.factions = {};
    for (const k of Object.keys(DEFAULT_FACTIONS)) Eco.registerFaction(Object.assign({}, DEFAULT_FACTIONS[k]));
    Eco.heatSources.length = 0;
    Eco.hordes.length = 0;
    Eco.events.length = 0;
    Eco.baseHeat = 0;
    Eco._eventCd = 28; Eco._peopleCd = 300;
    Eco._hordeInit = false;
    spawnInitialHordes();
  };

  Eco.getRep = (fid) => {
    const f = Eco.factions[fid];
    return f ? f.rep : 0;
  };

  Eco.setRep = (fid, val) => {
    const f = Eco.factions[fid];
    if (!f) return 0;
    if (f.locked) { f.rep = -100; return f.rep; }
    f.rep = clamp(Math.round(val), -100, 100);
    return f.rep;
  };

  const nobody = () => !!(Z.Game && Z.Game.noPeople && Z.Game.noPeople()); // Arcade: no factions, no people
  Eco.addRep = (fid, delta, reason = '', G = null) => {
    const f = Eco.factions[fid];
    if (!f || !delta || nobody()) return f ? f.rep : 0;
    if (f.locked) return f.rep;
    const before = f.rep;
    const beforeStance = Eco.getStance(fid);
    f.rep = clamp(Math.round(f.rep + delta), -100, 100);
    const afterStance = Eco.getStance(fid);
    const g = G || Z.Game;
    if (g && g.msg && Math.abs(f.rep - before) >= 1) {
      const sign = delta > 0 ? '+' : '';
      const txt = `${f.name} Rep ${sign}${f.rep - before} (${f.rep})${reason ? ' · ' + reason : ''}`;
      if (afterStance !== beforeStance) g.msg(`${txt} → Now ${afterStance}!`);
      else g.msg(txt);
    }
    return f.rep;
  };

  Eco.getStance = (fid) => {
    const f = Eco.factions[fid];
    if (!f) return 'NEUTRAL';
    if (f.locked || f.rep <= -45) return 'HOSTILE';
    if (fid === 'militia') {
      if (f.rep < 10) return 'COLD';
      if (f.rep < 45) return 'TOLERATED';
      return 'TRUSTED';
    }
    if (f.rep <= -20) return 'HOSTILE';
    if (f.rep < 25) return 'CAUTIOUS';
    if (f.rep < 60) return 'FRIENDLY';
    return 'ALLIED';
  };

  // Trader price multiplier earned from Cautious Survivors reputation
  Eco.tradeDiscount = () => {
    const rep = Eco.getRep('survivors');
    if (rep >= 60) return 0.75; // 25% off for Allied
    if (rep >= 25) return 0.85; // 15% off for Friendly
    if (rep <= -20) return 1.25;
    return 1.0;
  };

  // ---------------------------------------------------------------- 2. UNIVERSAL FOUR-WAY FACTION MATRIX
  // Actors: 'player', 'zombies', 'raiders', 'survivors', 'militia', 'wildlife_healthy', 'wildlife_infected'
  Eco.relation = (a, b) => {
    if (!a || !b || a === b) return 'allied';
    // Zombies & Infected Wildlife share the viral hive: never attack each other, attack all living things!
    const aInf = a === 'zombies' || a === 'wildlife_infected';
    const bInf = b === 'zombies' || b === 'wildlife_infected';
    if (aInf && bInf) return 'allied';
    if (aInf || bInf) return 'hostile';

    // Healthy wildlife never initiates hostility against humans (except cornered bears/boars handled locally), flees predators
    if (a === 'wildlife_healthy' || b === 'wildlife_healthy') return 'neutral';

    // Raiders are universally hostile to everyone else
    if (a === 'raiders' || b === 'raiders') return 'hostile';

    // Player vs Survivors / Militia driven dynamically by numeric faction reputation!
    if (a === 'player' || b === 'player') {
      const other = a === 'player' ? b : a;
      if (other === 'survivors') {
        const st = Eco.getStance('survivors');
        if (st === 'HOSTILE') return 'hostile';
        if (st === 'CAUTIOUS') return 'cautious';
        return 'allied';
      }
      if (other === 'militia') {
        const st = Eco.getStance('militia');
        if (st === 'HOSTILE' || st === 'COLD') return 'cautious'; // shoots trespassers / warns coldly
        if (st === 'TOLERATED') return 'neutral';
        return 'allied';
      }
    }

    // Survivors & Militia keep an uneasy truce against the undead and Raiders
    if ((a === 'survivors' && b === 'militia') || (a === 'militia' && b === 'survivors')) return 'neutral';
    return 'neutral';
  };

  Eco.isHostile = (a, b) => Eco.relation(a, b) === 'hostile';

  // ---------------------------------------------------------------- 3. CORE 80 / 15 / 5 POPULATION & THREAT BUDGET
  Eco.getCounts = () => {
    const zN = (Z.Zombies && Z.Zombies.list) ? Z.Zombies.list.filter(z => z.alive).length : 0;
    const wList = (Z.POIs && Z.POIs.wildlife) ? Z.POIs.wildlife.filter(a => a.alive && a.def.role !== 'bird' && a.def.role !== 'fish') : [];
    const wHealthy = wList.filter(a => !a.infected).length;
    const wInfected = wList.filter(a => a.infected).length;
    const wN = wList.length;
    const nList = (Z.NPCs && Z.NPCs.units) ? Z.NPCs.units.filter(u => u.alive) : [];
    const hNonRecruited = nList.filter(u => !u.recruited).length;
    const hAll = nList.length;
    const total = Math.max(1, zN + wN + hNonRecruited);
    const maxZ = (Z.quality && Z.quality.maxZ) || 34;
    // Strict 80/15/5 caps scaled from active zombie budget so humans ALWAYS remain ~5% (rare, intense!)
    const capZ = maxZ;
    const capW = clamp(Math.round(maxZ * (Eco.RATIO.wildlife / Eco.RATIO.zombies)), 4, 8);
    const capH = 2; // passing people; a camp's own come on top
    const G = Z.Game, grace = !!(G && G.inGrace && G.inGrace());
    const capI = grace ? 1 : clamp(Math.round(zN * 0.3), 2, Math.round(maxZ * 0.16)), capA = grace ? 3 : 2;
    return {
      zombies: zN, wildlife: wN, wildlifeHealthy: wHealthy, wildlifeInfected: wInfected,
      humans: hNonRecruited, humansTotal: hAll,
      grace, caps: { zombies: capZ, wildlife: capW, humans: capH, infected: capI, healthy: capA },
      pct: {
        zombies: Math.round((zN / total) * 100),
        wildlife: Math.round((wN / total) * 100),
        humans: Math.round((hNonRecruited / total) * 100),
      },
    };
  };

  // everything that lives, birds and fish too: is there room for one more healthy animal before they catch up with the infected?
  Eco.moreIll = (least) => { let ill = 0, well = 0; for (const a of (Z.POIs && Z.POIs.wildlife) || []) if (a.alive) { if (a.infected) ill++; else well++; } return well < Math.max(least, ill - 1); };
  Eco.canSpawn = (bucket) => {
    const c = Eco.getCounts();
    if (bucket === 'zombies') return c.zombies < c.caps.zombies;
    if (bucket === 'wildlife') return c.wildlife < c.caps.wildlife;
    // what is infected and what isn't (the owner, 2026-12-26): zombies most, then infected animals, then people and
    // healthy animals. Infected animals keep to about a third of the dead about; healthy ones are fewer still.
    if (bucket === 'infected') return c.wildlifeInfected < c.caps.infected;
    if (bucket === 'healthy') return c.wildlifeHealthy < c.caps.healthy && (c.grace || Eco.moreIll(1));
    if (bucket === 'humans') {
      // Never let ambient humans swamp the map when zombies are sparse!
      if (nobody() || c.humans >= c.caps.humans) return false;
      return true;
    }
    return true;
  };

  // ---------------------------------------------------------------- 4. GLOBAL NOISE & HEAT SYSTEM
  // Every gunshot, explosion, vehicle engine, active base generator & shriek emits acoustic heat
  // that attracts BOTH nearby 3D zombies/infected wildlife AND off-screen migrating hordes!
  Eco.emitHeat = (pos, radius = 34, intensity = 1.0, kind = 'gunshot', srcFaction = 'player') => {
    if (!pos) return;
    // Merge into existing nearby heat pulse if within 8m so combat zones accumulate heat realistically
    let merged = false;
    for (const h of Eco.heatSources) {
      if (Math.hypot(h.x - pos.x, h.z - pos.z) < 9) {
        h.x = lerp(h.x, pos.x, 0.45); h.z = lerp(h.z, pos.z, 0.45);
        h.radius = Math.max(h.radius, radius);
        h.intensity = clamp(h.intensity + intensity * 0.45, 0, 3.0);
        h.life = Math.max(h.life, kind === 'explosion' ? 18 : 11);
        h.kind = kind; h.srcFaction = srcFaction;
        merged = true;
        break;
      }
    }
    if (!merged) {
      Eco.heatSources.push({
        x: pos.x, y: pos.y || 0, z: pos.z,
        radius, intensity: clamp(intensity, 0.1, 3.0),
        life: kind === 'explosion' ? 18 : kind === 'generator' ? 6 : 11,
        maxLife: kind === 'explosion' ? 18 : 11,
        kind, srcFaction,
      });
      while (Eco.heatSources.length > 16) Eco.heatSources.shift();
    }

    // 1. Alert 3D Zombies directly
    if (Z.Zombies && Z.Zombies.notifySound) {
      Z.Zombies.notifySound(pos, radius, Math.min(1.6, intensity), kind);
    }
    // 2. Alert 3D Wildlife (healthy prey flees gunfire; infected wolves/bears/ravens charge commotion!)
    if (Z.POIs && Z.POIs.notifyHeat) {
      Z.POIs.notifyHeat(pos, radius, intensity, kind);
    }
    // 3. Pull the closest off-screen migrating Zombie Horde toward loud gunfights / explosions!
    if (intensity >= 0.72 && radius >= 28) {
      let nearH = null, nearD = 175;
      for (const h of Eco.hordes) {
        if (h.state === 'materialized') continue;
        const d = Math.hypot(h.x - pos.x, h.z - pos.z);
        if (d < nearD) { nearD = d; nearH = h; }
      }
      if (nearH) {
        nearH.targetX = pos.x; nearH.targetZ = pos.z;
        nearH.state = 'drawn_to_heat';
        nearH.heatT = 38;
      }
    }
  };

  // ---------------------------------------------------------------- 5. OFF-SCREEN MIGRATING ZOMBIE HORDES
  const HORDE_WAYPOINTS = [
    [-40, -40], [0, -80], [-80, 0], [0, -120], [80, -40], [60, 60],
    [-90, 70], [110, 10], [-110, -95], [40, -110], [0, 80],
  ];

  function buildHordeComposition(size, tier) {
    const out = [];
    for (let i = 0; i < size; i++) {
      const r = Math.random();
      if (tier >= 3 && i === 0) out.push('juggernaut');
      else if (tier >= 2 && r < 0.14) out.push('screamer');
      else if (tier >= 2 && r < 0.25) out.push('spitter');
      else if (tier >= 2 && r < 0.34) out.push('bloater');
      else if (tier >= 1 && r < 0.56) out.push('runner');
      else if (tier >= 1 && r < 0.65) out.push('stalker');
      else out.push('walker');
    }
    return out;
  }

  function spawnInitialHordes() {
    if (Eco._hordeInit) return;
    Eco._hordeInit = true;
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + 0.35;
      const dist = 78 + i * 26;
      const wp = HORDE_WAYPOINTS[(i * 2) % HORDE_WAYPOINTS.length];
      Eco.hordes.push({
        id: 'HORDE-' + (i + 1),
        x: Math.cos(ang) * dist,
        z: Math.sin(ang) * dist,
        targetX: wp[0], targetZ: wp[1],
        speed: 2.4 + (i % 3) * 0.45,
        size: 7 + (i % 4) * 2,
        tier: 1 + (i % 2),
        state: 'migrating', // 'migrating' | 'drawn_to_heat' | 'materialized'
        heatT: 0,
        members: [],
        cooldown: 0,
      });
    }
  }

  Eco.zoneDangerTier = (x, z, survivalT = 0) => {
    const dist = Math.hypot(x, z);
    const timeTier = Math.floor(survivalT / 240);
    const distTier = dist > 140 ? 2 : dist > 65 ? 1 : 0;
    const heatTier = Eco.baseHeat > 2.0 ? 1 : 0;
    return clamp(1 + timeTier + distTier + heatTier, 1, 4);
  };

  function updateHordes(dt, P, G) {
    const W = Z.World;
    const runT = (G && G.run && G.run.t) || 0;
    for (const h of Eco.hordes) {
      h.cooldown = Math.max(0, (h.cooldown || 0) - dt);
      const distP = Math.hypot(h.x - P.pos.x, h.z - P.pos.z);

      if (h.state === 'materialized') {
        // Track centroid of surviving spawned members
        let alive = 0, cx = 0, cz = 0;
        for (let i = h.members.length - 1; i >= 0; i--) {
          const zb = h.members[i];
          if (!zb || !zb.alive) { h.members.splice(i, 1); continue; }
          alive++; cx += zb.pos.x; cz += zb.pos.z;
        }
        if (alive === 0) {
          // Horde wiped out! Reform a fresh nomadic horde far away along the frontier
          const a = Math.random() * 6.28, d = 145 + Math.random() * 65;
          h.x = P.pos.x + Math.cos(a) * d; h.z = P.pos.z + Math.sin(a) * d;
          h.tier = Eco.zoneDangerTier(h.x, h.z, runT);
          h.size = clamp(6 + h.tier * 2 + Math.floor(Eco.baseHeat * 2), 6, 16);
          h.state = 'migrating'; h.cooldown = 35;
          const wp = HORDE_WAYPOINTS[(Math.random() * HORDE_WAYPOINTS.length) | 0];
          h.targetX = wp[0]; h.targetZ = wp[1];
          continue;
        }
        h.x = cx / alive; h.z = cz / alive;
        // If player leaves streaming bubble (> 96m), dematerialize cleanly back to off-screen macro horde!
        if (Math.hypot(h.x - P.pos.x, h.z - P.pos.z) > 96) {
          h.size = alive;
          for (const zb of h.members) if (zb.alive && Z.Zombies && Z.Zombies.remove) Z.Zombies.remove(zb);
          h.members.length = 0;
          h.state = 'migrating'; h.cooldown = 25;
        }
        continue;
      }

      // Off-screen migration steering
      if (h.state === 'drawn_to_heat') {
        h.heatT -= dt;
        if (h.heatT <= 0) h.state = 'migrating';
      }
      const dx = h.targetX - h.x, dz = h.targetZ - h.z, dGoal = Math.hypot(dx, dz);
      if (dGoal < 10) {
        const wp = HORDE_WAYPOINTS[(Math.random() * HORDE_WAYPOINTS.length) | 0];
        h.targetX = wp[0] + (Math.random() - 0.5) * 28;
        h.targetZ = wp[1] + (Math.random() - 0.5) * 28;
        h.state = 'migrating';
      } else {
        const spd = h.speed * (h.state === 'drawn_to_heat' ? 1.55 : 1.0);
        h.x += (dx / dGoal) * spd * dt;
        h.z += (dz / dGoal) * spd * dt;
      }

      // Enter streaming bubble (< 52m) -> Materialize into full 3D zombie horde!
      if (distP < 52 && h.cooldown <= 0 && W && W.isLoaded && W.isLoaded(h.x, h.z) && Z.Zombies && Z.Zombies.spawn) {
        const counts = Eco.getCounts();
        // One shared budget with the game's spawn director (G.spawnCap), and nothing during the landing grace period
        const inGrace = !!(G && G.inGrace && G.inGrace());
        const sharedCap = (G && G.spawnCap != null) ? Math.min(counts.caps.zombies, G.spawnCap + 6) : counts.caps.zombies;
        const avail = inGrace ? 0 : Math.max(0, sharedCap - counts.zombies);
        const toSpawn = inGrace ? 0 : Math.min(h.size, Math.max(3, avail));
        if (toSpawn >= 3) {
          h.tier = Eco.zoneDangerTier(h.x, h.z, runT);
          const comp = buildHordeComposition(toSpawn, h.tier);
          h.members.length = 0;
          const dirAngle = Math.atan2(h.targetX - h.x, h.targetZ - h.z);
          for (let i = 0; i < comp.length; i++) {
            const a = (i / comp.length) * 6.28 + Math.random() * 0.4;
            const r = 2 + Math.random() * 7.5;
            const sx = h.x + Math.cos(a) * r, sz = h.z + Math.sin(a) * r;
            if (W.riverInfo && W.riverInfo(sx, sz).inWater) continue;
            const zb = G && G.spawnZombie
              ? G.spawnZombie(comp[i], sx, sz, { wander: h.state !== 'drawn_to_heat', dir: dirAngle })
              : Z.Zombies.spawn(comp[i], sx, sz, { wander: h.state !== 'drawn_to_heat' });
            if (zb) {
              zb.hordeId = h.id;
              if (h.state === 'drawn_to_heat') {
                zb.state = 'investigate'; zb.alertLevel = 1; zb.alertState = 'INVESTIGATING';
                zb.investPos.set(h.targetX, W.heightAt(h.targetX, h.targetZ), h.targetZ);
                zb.searchT = 10;
              }
              h.members.push(zb);
            }
          }
          if (h.members.length > 0) {
            h.state = 'materialized';
            if (G && G.msg && distP < 54) {
              G.msg(h.state === 'drawn_to_heat'
                ? `A roaming zombie horde (${h.members.length}) was drawn to the gunfire nearby!`
                : `A migrating zombie horde (${h.members.length}) is crossing this sector!`);
            }
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------- 6. EMERGENT SYSTEMIC OPEN-WORLD ENCOUNTERS
  const PEOPLE = { survivor_siege: 1, raider_ambush: 1, militia_patrol: 1 };
  // somebody's home, or a survivors' camp, at the edge of what is about you: raiders like those too
  const victim = (P) => { const L = []; if (Z.Deeds) for (const S of Z.Deeds.sites.values()) { const d = Math.hypot(S.x - P.pos.x, S.z - P.pos.z), u = S.C && S.C.units.find(q => q.alive && q.faction === 'survivors' && !q.recruited); if (u && d > 30 && d < 105) L.push([S, u]); } const seen = L.filter(q => q[0].seen != null); /* looked over by one of theirs (errands.js) */ const M = seen.length ? seen : L; return M.length ? M[(Math.random() * M.length) | 0] : null; };
  Eco.triggerEvent = (kind, P, G, forcePos = null) => {
    const W = Z.World;
    if (!W || !P) return null;
    let ex, ez;
    if (forcePos) { ex = forcePos.x; ez = forcePos.z; }
    else {
      // people fight their own fights a good way off: you hear them, and going there is up to you
      const far = PEOPLE[kind], ang = Math.random() * 6.28, dist = far ? 68 + Math.random() * 20 : 36 + Math.random() * 18;
      ex = P.pos.x + Math.cos(ang) * dist; ez = P.pos.z + Math.sin(ang) * dist;
      if (far && Z.Camps && Z.Camps.near(Math.round(ex / W.CH), Math.round(ez / W.CH), 3)) return null; // a camp close by is company enough
      if (W.riverInfo && W.riverInfo(ex, ez).inWater) return null;
      if (W.isLoaded && !W.isLoaded(ex, ez)) return null;
    }
    const ev = { id: 'ev_' + Math.random().toString(36).slice(2, 7), kind, x: ex, z: ez, life: 75, resolved: false, actors: [], zombies: [] };
    if (kind === 'home_raid') { // they come on foot, spread out, go for whoever lives there, and break in if they have to
      const V = Z.NPCs && Eco.canSpawn('humans') ? victim(P) : null; if (!V) return null; const [S, u] = V; S.seen = null; const n = (S.heads || 1) > 3 ? 4 : 2 + (Math.random() * 2 | 0), a0 = Math.atan2(S.z - P.pos.z, S.x - P.pos.x) + (Math.random() - 0.5) * 1.6; ev.x = S.x; ev.z = S.z; ev.life = 110;
      for (let i = 0; i < n; i++) { const a = a0 + (i - n / 2) * 0.16, r = 34 + i * 1.5, x = S.x + Math.cos(a) * r, z = S.z + Math.sin(a) * r; if (W.isLoaded && !W.isLoaded(x, z) || (W.riverInfo && W.riverInfo(x, z).inWater) || Math.hypot(x - P.pos.x, z - P.pos.z) < 26) continue; const q = Z.NPCs.spawnUnit('raiders', x, z, { eventId: ev.id }); if (q) { q.hunt = { x: u.pos.x, z: u.pos.z, t: 95 }; q.newT = -60; ev.actors.push(q); } }
      if (!ev.actors.length) return null; ev.home = u; Eco.events.push(ev); if (G && G.msg && Math.hypot(S.x - P.pos.x, S.z - P.pos.z) < 75) G.msg(`Raiders are going for ${u.name || 'somebody'}'s place, not far from here.`); return ev;
    }
    const spawnZ = (tp, ox, oz) => {
      if (!Z.Zombies || !Z.Zombies.spawn) return null;
      const zb = (G && G.spawnZombie) ? G.spawnZombie(tp, ex + ox, ez + oz, { wander: false }) : Z.Zombies.spawn(tp, ex + ox, ez + oz, { wander: false });
      if (zb) { zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING'; ev.zombies.push(zb); }
      return zb;
    };

    if (kind === 'survivor_siege' && Z.NPCs && Z.NPCs.spawnUnit && Eco.canSpawn('humans')) {
      // A Survivor Nemesis Lieutenant (+ 1 scavenger) pinned down by 6 zombies — save them for +25 Rep & SWORN ALLY!
      const survLt = Z.Nemesis && Z.Nemesis.list(p => p.faction === 'survivors' && p.status === 'active' && !p.worldUnitId)[0];
      const lead = (survLt && Z.NPCs.spawnNemesis)
        ? Z.NPCs.spawnNemesis(survLt, ex - 2, ez, { eventId: ev.id, noSquad: true })
        : Z.NPCs.spawnUnit('survivors', ex - 2, ez, { eventId: ev.id });
      const s2 = Z.NPCs.spawnUnit('survivors', ex + 2.5, ez, { eventId: ev.id });
      if (lead) ev.actors.push(lead); if (s2) ev.actors.push(s2);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.28;
        spawnZ(i === 0 ? 'runner' : 'walker', Math.cos(a) * 11, Math.sin(a) * 11);
      }
      Eco.emitHeat({ x: ex, y: W.heightAt(ex, ez), z: ez }, 42, 1.1, 'gunshot', 'survivors');
      if (G && G.msg) G.msg(`${lead ? lead.name : 'Somebody'} is surrounded by the dead not far from here.`);
    } else if (kind === 'raider_ambush' && Z.NPCs && Z.NPCs.spawnUnit && Eco.canSpawn('humans')) {
      // A Raider Nemesis Lieutenant ambushing a Survivor scavenger — loud firefight draws zombies into a 4-way battle!
      const s1 = Z.NPCs.spawnUnit('survivors', ex - 4, ez, { eventId: ev.id });
      const raidLt = Z.Nemesis && Z.Nemesis.list(p => p.faction === 'raiders' && p.status === 'active' && !p.worldUnitId)[0];
      const r1 = (raidLt && Z.NPCs.spawnNemesis)
        ? Z.NPCs.spawnNemesis(raidLt, ex + 7, ez - 2, { eventId: ev.id, noSquad: true })
        : Z.NPCs.spawnUnit('raiders', ex + 7, ez - 2, { eventId: ev.id });
      const r2 = Z.NPCs.spawnUnit('raiders', ex + 8, ez + 3, { eventId: ev.id });
      if (s1) ev.actors.push(s1); if (r1) ev.actors.push(r1); if (r2) ev.actors.push(r2);
      for (let i = 0; i < 4; i++) spawnZ(i === 0 ? 'runner' : 'walker', Math.cos(i * 1.5) * 14, Math.sin(i * 1.5) * 14);
      Eco.emitHeat({ x: ex, y: W.heightAt(ex, ez), z: ez }, 48, 1.3, 'gunshot', 'raiders');
      if (G && G.msg) G.msg(`Shots nearby. ${r1 ? r1.name : 'Raiders'} caught some scavengers, and the dead have heard it.`);
    } else if (kind === 'dead_pack' && Eco.canSpawn('zombies')) {
      // Arcade: the same packs the people's fights would have drawn, without the people
      const n = 4 + (Math.random() * 3 | 0);
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; spawnZ(i ? 'walker' : Math.random() < 0.3 ? 'spitter' : 'runner', Math.cos(a) * 10, Math.sin(a) * 10); }
    } else if (kind === 'predator_hunt' && Z.POIs && Z.POIs.spawnWildlife && Eco.canSpawn('wildlife') && Eco.canSpawn('healthy')) {
      // Infected Wolves hunting Healthy Deer/Boar (or Healthy Wolf clashing with Zombies!)
      Z.POIs.spawnWildlife(Math.random() < 0.7 ? 'deer' : 'boar', ex - 3, ez);
      if (Eco.canSpawn('infected')) Z.POIs.spawnWildlife('infected_wolf', ex + 10, ez + 4);
      if (Eco.canSpawn('infected')) Z.POIs.spawnWildlife('infected_wolf', ex + 12, ez + 1);
      spawnZ('walker', -12, 7); spawnZ('walker', -8, 9);
    } else if (kind === 'militia_patrol' && Z.NPCs && Z.NPCs.spawnUnit && Eco.canSpawn('humans')) {
      const milLt = Z.Nemesis && Z.Nemesis.list(p => p.faction === 'militia' && p.status === 'active' && !p.worldUnitId)[0];
      const m1 = (milLt && Z.NPCs.spawnNemesis)
        ? Z.NPCs.spawnNemesis(milLt, ex - 2.5, ez, { eventId: ev.id, noSquad: true })
        : Z.NPCs.spawnUnit('militia', ex - 2.5, ez, { eventId: ev.id });
      const m2 = Z.NPCs.spawnUnit('militia', ex + 3, ez, { eventId: ev.id });
      if (m1) ev.actors.push(m1); if (m2) ev.actors.push(m2);
      for (let i = 0; i < 5; i++) spawnZ(i === 0 ? 'spitter' : 'walker', Math.cos(i * 1.2) * 13, Math.sin(i * 1.2) * 13);
      Eco.emitHeat({ x: ex, y: W.heightAt(ex, ez), z: ez }, 44, 1.1, 'gunshot', 'militia');
    } else {
      return null;
    }
    Eco.events.push(ev);
    return ev;
  };

  // ---------------------------------------------------------------- 7. MAIN PER-FRAME UPDATE
  let _genHeatT = 0;
  Eco.update = (dt, P, G, t) => {
    if (!Eco._hordeInit) spawnInitialHordes();
    // Decay global heat/acoustic pulses
    for (let i = Eco.heatSources.length - 1; i >= 0; i--) {
      const h = Eco.heatSources[i];
      h.life -= dt;
      h.intensity = Math.max(0, h.intensity - dt * 0.08);
      if (h.life <= 0 || h.intensity <= 0.04) Eco.heatSources.splice(i, 1);
    }

    // Compute Player Base Heat (generators, turrets, floodlights, campfires emit sustained acoustic/light heat!)
    _genHeatT -= dt;
    if (_genHeatT <= 0) {
      _genHeatT = 3.0;
      let bHeat = 0, gx = 0, gz = 0, gn = 0;
      if (Z.Base && Z.Base.list) {
        for (const s of Z.Base.list) {
          if (s.hp <= 0) continue;
          const id = s.def && s.def.id;
          if (id === 'generator') { bHeat += 0.95; gx += s.x; gz += s.z; gn++; }
          else if (id === 'battery') { bHeat += 0.30; gx += s.x; gz += s.z; gn++; }
          else if (id === 'light' || id === 'fire' || id === 'forge' || id === 'chem') { bHeat += 0.35; gx += s.x; gz += s.z; gn++; }
          else if (id === 'turret' || id === 'flamejet' || id === 'blade') { bHeat += 0.28; }
        }
      }
      Eco.baseHeat = clamp(bHeat, 0, 4.0);
      if (gn > 0 && Eco.baseHeat >= 0.85) {
        Eco.emitHeat({ x: gx / gn, y: P.pos.y, z: gz / gn }, 28 + Eco.baseHeat * 9, clamp(Eco.baseHeat * 0.35, 0.3, 1.2), 'generator', 'player');
      }
      // Vehicle engine noise while driving!
      const av = Z.Vehicles && Z.Vehicles.active;
      if (av && Math.abs(av.speed) > 2.5) {
        Eco.emitHeat(av.pos, 26 + Math.abs(av.speed) * 1.4, clamp(Math.abs(av.speed) / 14, 0.35, 1.25), 'engine', 'player');
      }
    }

    // Step off-screen migrating hordes
    updateHordes(dt, P, G);

    // Tick active emergent world events (award Survivors Rep if player rescues pinned-down squad!)
    for (let i = Eco.events.length - 1; i >= 0; i--) {
      const ev = Eco.events[i];
      ev.life -= dt;
      if (!ev.resolved && ev.kind === 'survivor_siege') {
        const aliveSurv = ev.actors.filter(a => a.alive).length;
        const aliveZ = ev.zombies.filter(z => z.alive).length;
        if (aliveSurv > 0 && aliveZ === 0 && Math.hypot(P.pos.x - ev.x, P.pos.z - ev.z) < 42) {
          ev.resolved = true;
          Eco.addRep('survivors', 25, 'Rescued Survivor Squad', G);
          const lead = ev.actors.find(a => a.alive);
          if (lead && Z.Nemesis) Z.Nemesis.markSwornAlly(lead, G);
          G && G.addXP && G.addXP(120);
        }
      }
      if (!ev.resolved && ev.kind === 'home_raid' && ev.home && !ev.actors.some(a => a.alive)) { ev.resolved = true; if (ev.home.alive && ev.actors.some(a => a.dmgTakenFromPlayer > 30)) { Eco.addRep('survivors', 15, 'Helped someone keep their home', G); if (Z.Trust && Z.Trust.add) Z.Trust.add(ev.home, 20, 'you kept their home safe'); G && G.addXP && G.addXP(90); } }
      if (ev.life <= 0 || ev.resolved) Eco.events.splice(i, 1);
    }

    // Periodically spawn a fresh organic emergent world encounter (every ~55-75s)
    Eco._eventCd -= dt; Eco._peopleCd = (Eco._peopleCd == null ? 300 : Eco._peopleCd) - dt;
    if (Eco._eventCd <= 0 && Eco.events.length < 2 && G && G.state === 'play') {
      Eco._eventCd = 55 + Math.random() * 25;
      const early = G.inGrace && G.inGrace();
      if (nobody()) Eco.triggerEvent(!early && Math.random() < 0.75 ? 'dead_pack' : 'predator_hunt', P, G);
      else if (Eco._peopleCd <= 0 && !early) { // other people's trouble: every eight to twelve minutes
        if (Eco.triggerEvent(['survivor_siege', 'raider_ambush', 'militia_patrol', 'home_raid', 'home_raid'][(Math.random() * 5) | 0], P, G)) Eco._peopleCd = 480 + Math.random() * 240;
      } else if (Math.random() < 0.6) Eco.triggerEvent('predator_hunt', P, G);
    }

    if (Eco.debugOpen) {
      Eco._dbgT = (Eco._dbgT || 0) - dt;
      if (Eco._dbgT <= 0) { Eco._dbgT = 0.25; Eco.renderDebug(P); }
    }
  };

  // ---------------------------------------------------------------- 8. [F4] LIVE ECOSYSTEM DEBUG OVERLAY
  Eco.toggleDebug = () => {
    Eco.debugOpen = !Eco.debugOpen;
    if (Eco._debugEl) Eco._debugEl.style.display = Eco.debugOpen ? 'block' : 'none';
    if (Eco.debugOpen && Z.Game && Z.Game.P) Eco.renderDebug(Z.Game.P);
  };

  Eco.renderDebug = (P) => {
    if (typeof document === 'undefined') return;
    if (!Eco._debugEl) {
      const el = document.createElement('div');
      el.id = 'eco-debug';
      el.style.cssText = 'position:fixed;right:14px;top:94px;width:392px;max-height:72vh;overflow-y:auto;padding:9px 11px;background:rgba(9,12,16,0.92);border:1px solid rgba(110,210,160,0.45);color:#d9e8dc;font:10.5px/1.38 Consolas,monospace;z-index:95;pointer-events:none;border-radius:5px;box-shadow:0 8px 28px rgba(0,0,0,0.65);';
      document.body.appendChild(el);
      Eco._debugEl = el;
    }
    Eco._debugEl.style.display = Eco.debugOpen ? 'block' : 'none';
    if (!Eco.debugOpen) return;

    const c = Eco.getCounts();
    const zStates = {};
    if (Z.Zombies && Z.Zombies.list) {
      for (const zb of Z.Zombies.list) {
        if (!zb.alive) continue;
        const st = zb.alertState || zb.state;
        zStates[st] = (zStates[st] || 0) + 1;
      }
    }
    const zStateStr = Object.entries(zStates).map(([k, v]) => `${k}:${v}`).join(' · ') || 'NONE';

    const facRows = Object.values(Eco.factions).map(f => {
      const st = Eco.getStance(f.id);
      const pct = Math.round(((f.rep + 100) / 200) * 100);
      return `<div style="display:flex;justify-content:space-between;margin-top:2px;"><span style="color:${f.color}">${f.name}</span><span>${f.rep >= 0 ? '+' : ''}${f.rep} [${st}]</span></div>`
        + `<div style="height:4px;background:rgba(255,255,255,0.1);margin:1px 0 3px;"><div style="width:${pct}%;height:100%;background:${f.color};"></div></div>`;
    }).join('');

    // Human Nemesis Hierarchy per Faction (Warlord -> Lieutenants, Scars, Immunities & Encounter Memory)
    const nemHtml = Z.Nemesis ? ['raiders', 'survivors', 'militia'].map(fid => {
      const f = Eco.factions[fid];
      const members = Z.Nemesis.list(p => p.faction === fid && p.status !== 'dead' && p.status !== 'put_down')
        .sort((a, b) => (b.rank === 'warlord' ? 100 : b.power) - (a.rank === 'warlord' ? 100 : a.power));
      const rows = members.slice(0, 4).map(p => {
        const tagCol = p.status === 'zombified' ? '#99ff33'
          : p.relationTag === 'BLOOD_FEUD' ? '#ff2a85'
          : p.relationTag === 'SWORN_ALLY' ? '#44ff99'
          : p.status === 'escaped' ? '#ffb84a' : '#dce6df';
        const badge = p.status === 'zombified' ? '☠ ZOMBIFIED'
          : p.relationTag === 'BLOOD_FEUD' ? 'BLOOD-FEUD'
          : p.relationTag === 'SWORN_ALLY' ? 'SWORN ALLY'
          : p.status.toUpperCase();
        const traits = (Z.Nemesis.getTraitDefs(p).map(x => x.name).concat(p.immunities || [])).slice(0, 3).join(', ');
        const mem = p.memory && p.memory[0] ? p.memory[0].detail : 'Active in sector';
        return `<div style="margin:2px 0 3px 6px;padding-left:6px;border-left:2px solid ${tagCol};">`
          + `<div><b style="color:${tagCol}">${p.rank === 'warlord' ? '★' : '▸'} ${p.fullName}</b> <span style="opacity:.8">P${p.power} [${badge}]</span></div>`
          + `<div style="opacity:.78;font-size:9.5px">Traits/Scars: ${traits || 'None'}${p.scars.length ? ` · Scars:${p.scars.length}` : ''}</div>`
          + `<div style="opacity:.68;font-size:9.5px">Mem: ${mem.slice(0, 62)}</div>`
          + `</div>`;
      }).join('') || '<div style="margin-left:8px;opacity:.55">No active officers</div>';
      return `<div style="margin-top:4px;color:${f ? f.color : '#fff'};font-weight:700">${f ? f.tag : fid.toUpperCase()} HIERARCHY (${members.length})</div>${rows}`;
    }).join('') : '';

    const heatRows = Eco.heatSources.slice(0, 3).map(h => {
      const d = P ? Math.round(Math.hypot(h.x - P.pos.x, h.z - P.pos.z)) : 0;
      return `<div>• ${h.kind.toUpperCase()} (${h.srcFaction}) r=${Math.round(h.radius)}m · I=${h.intensity.toFixed(1)} · ${d}m</div>`;
    }).join('') || '<div style="opacity:.6">• Quiet (no active heat spikes)</div>';

    const hordeRows = Eco.hordes.slice(0, 3).map(h => {
      const d = P ? Math.round(Math.hypot(h.x - P.pos.x, h.z - P.pos.z)) : 0;
      const col = h.state === 'materialized' ? '#ff5844' : h.state === 'drawn_to_heat' ? '#ffb84a' : '#8ab89a';
      return `<div style="color:${col}">• ${h.id}: ${h.size}z (T${h.tier}) · ${d}m · ${h.state.toUpperCase()}</div>`;
    }).join('');

    Eco._debugEl.innerHTML = `
      <div style="font-weight:700;color:#7cf2b4;letter-spacing:.12em;border-bottom:1px solid rgba(255,255,255,0.14);padding-bottom:4px;margin-bottom:5px;">FACTION, NEMESIS HIERARCHY &amp; ECOSYSTEM [F4]</div>
      <div><b>80/15/5 RATIO:</b> Z ${c.pct.zombies}% (${c.zombies}/${c.caps.zombies}) · W ${c.pct.wildlife}% (${c.wildlife}/${c.caps.wildlife}) · H ${c.pct.humans}% (${c.humans}/${c.caps.humans})</div>
      <div style="opacity:.85">Wildlife: Healthy ${c.wildlifeHealthy} · Infected ${c.wildlifeInfected} | Base Heat: ${Eco.baseHeat.toFixed(2)}</div>
      <div style="margin-top:4px;color:#9cc2ff"><b>FACTION REPUTATION (-100..+100):</b></div>
      ${facRows}
      <div style="margin-top:5px;border-top:1px solid rgba(255,255,255,0.12);padding-top:4px;color:#ffd070"><b>HUMAN NEMESIS HIERARCHY (GRUNTS → LT → WARLORD):</b></div>
      ${nemHtml}
      <div style="margin-top:5px;border-top:1px solid rgba(255,255,255,0.12);padding-top:4px;color:#ffb86c"><b>NOISE / HEAT RADII (${Eco.heatSources.length}) &amp; MIGRATING HORDES (${Eco.hordes.length}):</b></div>
      ${heatRows}
      ${hordeRows}
      <div style="margin-top:4px;color:#b8d8be"><b>ZOMBIE AI:</b> ${zStateStr}</div>
    `;
  };

  // ---------------------------------------------------------------- 9. SAVE / LOAD SERIALIZATION
  Eco.serialize = () => ({
    rep: Object.fromEntries(Object.entries(Eco.factions).map(([k, f]) => [k, f.rep])),
    hordes: Eco.hordes.map(h => ({ id: h.id, x: h.x, z: h.z, targetX: h.targetX, targetZ: h.targetZ, size: h.size, tier: h.tier, speed: h.speed })),
  });

  Eco.restore = (d) => {
    Eco.reset();
    if (!d) return;
    if (d.rep) for (const [k, v] of Object.entries(d.rep)) Eco.setRep(k, v);
    if (Array.isArray(d.hordes) && d.hordes.length) {
      Eco.hordes.length = 0;
      for (const h of d.hordes) Eco.hordes.push({ ...h, state: 'migrating', heatT: 0, members: [], cooldown: 5 });
    }
  };

  Eco.reset();
})();
