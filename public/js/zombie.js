// Zombies: spawning, procedural animation, AI and flow-field navigation around the player, hit tests,
// and verlet ragdolls on death. Bodies are built in zombie_body.js, which is loaded first.
// Every zombie still gets its own bones, skeleton and materials.
(() => {
  const Z = window.Z;
  const { clamp, lerp, damp, angDiff, lc } = Z;
  const ZM = Z.Zombies; // created by zombie_body.js
  const B = ZM.B;
  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3(), _v3 = new Z.M.Vector3();

  // ---------------------------------------------------------------- types (Full Grounded Infected Ecosystem)
  const TYPES = {
    walker:     { hp: 110,  speed: 1.20, dmg: 22, pts: 60,   xp: 10,  reach: 1.25 },
    runner:     { hp: 82,   speed: 3.75, dmg: 16, pts: 85,   xp: 16,  reach: 1.20, flanker: true },
    screamer:   { hp: 75,   speed: 2.35, dmg: 12, pts: 140,  xp: 28,  reach: 1.15, scout: true },
    stalker:    { hp: 105,  speed: 3.45, dmg: 26, pts: 165,  xp: 34,  reach: 1.32, ambusher: true },
    spitter:    { hp: 95,   speed: 1.75, dmg: 15, pts: 155,  xp: 32,  reach: 1.20, ranged: true },
    riot:       { hp: 210,  speed: 1.45, dmg: 27, pts: 190,  xp: 38,  reach: 1.30, riot: true },
    drowned:    { hp: 135,  speed: 1.10, dmg: 24, pts: 130,  xp: 26,  reach: 1.35, drowned: true },
    crawler:    { hp: 70,   speed: 0.95, dmg: 14, pts: 70,   xp: 12,  reach: 1.00 },
    climber:    { hp: 95,   speed: 3.30, dmg: 18, pts: 140,  xp: 28,  reach: 1.25, climber: true },
    bloater:    { hp: 175,  speed: 1.15, dmg: 22, pts: 135,  xp: 28,  reach: 1.30, explode: true },
    demolisher: { hp: 480,  speed: 1.85, dmg: 44, pts: 340,  xp: 65,  reach: 1.60, demolisher: true },
    brute:      { hp: 520,  speed: 1.60, dmg: 38, pts: 220,  xp: 45,  reach: 1.60, heavy: true },
    juggernaut: { hp: 820,  speed: 1.72, dmg: 48, pts: 420,  xp: 90,  reach: 1.85, heavy: true, juggernaut: true },
    boss:       { hp: 5200, speed: 2.10, dmg: 60, pts: 2500, xp: 400, reach: 2.20, heavy: true },
    apex:       { hp: 7800, speed: 2.35, dmg: 74, pts: 4000, xp: 800, reach: 2.55, heavy: true, apex: true },
  };
  ZM.TYPES = TYPES;

  // ---------------------------------------------------------------- flow field navigation
  const NAV = { size: 96, cell: 1, ox: 0, oz: 0, dist: null, blocked: null, dir: null, t: 0, upper: null };
  ZM.NAV = NAV;
  ZM.invalidateNav = () => { NAV.t = 0; };
  // terrain height at a nav cell's centre, cached in a world-anchored ring (terrain never changes, and the
  // noise behind heightAt is the slow part of rebuilding the nav field)
  const HC = 128, hcVal = new Float32Array(HC * HC), hcKey = new Int32Array(HC * HC).fill(0x7fffffff);
  function navHeight(x, z) {
    const k = ((x & (HC - 1)) + (z & (HC - 1)) * HC), key = (x & 0xffff) | ((z & 0xffff) << 16);
    if (hcKey[k] === key) return hcVal[k];
    const h = Z.World.heightAt(x + 0.5, z + 0.5); hcKey[k] = key; hcVal[k] = h; return h;
  }
  ZM.resetNavCache = () => hcKey.fill(0x7fffffff);
  function rasterize(field, ox, oz, layerY, inBuilding) {
    const S = NAV.size, blocked = field.blocked;
    blocked.fill(0);
    const W = Z.World;
    W.forColsInRect(ox - 1, ox + S + 1, oz - 1, oz + S + 1, (c) => {
      if (c.off || c.t === 'f' || c.t === 'r') return;
      let x0, x1, z0, z1, pad = 0.35;
      if (c.t === 'c') { x0 = c.x - c.r - pad; x1 = c.x + c.r + pad; z0 = c.z - c.r - pad; z1 = c.z + c.r + pad; }
      else if (c.t === 'obb') {
        const ex = Math.abs(c.cos) * c.hx + Math.abs(c.sin) * c.hz;
        const ez = Math.abs(c.sin) * c.hx + Math.abs(c.cos) * c.hz;
        x0 = c.x - ex - pad; x1 = c.x + ex + pad; z0 = c.z - ez - pad; z1 = c.z + ez + pad;
      } else { x0 = c.x0 - pad; x1 = c.x1 + pad; z0 = c.z0 - pad; z1 = c.z1 + pad; }
      const i0 = Math.max(0, Math.floor(x0 - ox)), i1 = Math.min(S - 1, Math.floor(x1 - ox)), j0 = Math.max(0, Math.floor(z0 - oz)), j1 = Math.min(S - 1, Math.floor(z1 - oz));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const cx = ox + i + 0.5, cz = oz + j + 0.5;
        if (c.t === 'c' && Math.hypot(cx - c.x, cz - c.z) > c.r + pad + 0.5) continue;
        if (c.t === 'obb') {
          const dx = cx - c.x, dz = cz - c.z;
          const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
          if (Math.abs(lx) > c.hx + pad + 0.35 || Math.abs(lz) > c.hz + pad + 0.35) continue;
        }
        const ly = layerY == null ? navHeight(ox + i, oz + j) : layerY;
        if (c.y1 < ly + 0.35 || c.y0 > ly + 1.7) continue;
        blocked[i + j * S] = 1;
      }
    });
    if (Z.Frac) for (const w of Z.Frac.ways) { const i0 = w.x - ox, j0 = w.z - oz; if (i0 < 2 || j0 < 2 || i0 > S - 3 || j0 > S - 3) continue; for (let k = -1.4; k <= 1.41; k += 0.35) { const i = Math.floor(i0 + w.nx * k), j = Math.floor(j0 + w.nz * k); if (Math.abs((layerY == null ? navHeight(ox + i, oz + j) : layerY) - w.y) < 1.3) blocked[i + j * S] = 0; } } // through a hole in a wall
    if (inBuilding) { // upper floor: only cells inside the building footprint are walkable
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const cx = ox + i + 0.5, cz = oz + j + 0.5; if (!(cx > inBuilding.x0 && cx < inBuilding.x1 && cz > inBuilding.z0 && cz < inBuilding.z1)) blocked[i + j * S] = 1; }
    }
  }
  const _q = new Int32Array(NAV.size * NAV.size), _di = [1, -1, 0, 0, 1, 1, -1, -1], _dj = [0, 0, 1, -1, 1, -1, 1, -1];
  function bfs(field, sources) {
    const S = NAV.size, dist = field.dist, blocked = field.blocked;
    dist.fill(1e9);
    const q = _q; let h = 0, t = 0;
    for (const [i, j] of sources) { if (i < 0 || j < 0 || i >= S || j >= S) continue; const k = i + j * S; dist[k] = 0; q[t++] = k; blocked[k] = 0; }
    while (h < t) {
      const k = q[h++], i = k % S, j = (k / S) | 0, d = dist[k];
      for (let n = 0; n < 8; n++) {
        const di = _di[n], dj = _dj[n], w = n < 4 ? 1 : 1.41, ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= S || nj >= S) continue;
        const nk = ni + nj * S; if (blocked[nk]) continue;
        if (w > 1 && (blocked[i + di + j * S] || blocked[i + (j + dj) * S])) continue; // no corner cutting
        const nd = d + w; if (nd < dist[nk]) { dist[nk] = nd; q[t++] = nk; }
      }
    }
  }
  const mkField = () => ({ dist: new Float32Array(NAV.size * NAV.size), blocked: new Uint8Array(NAV.size * NAV.size), ox: 0, oz: 0, y: null, ok: false });
  NAV.ground = mkField(); NAV.upperF = mkField(); let spare = mkField(), rest = null;
  // The field is worked out over three frames when `later` is set (walls, then the way to you, then the floor you are on),
  // and only shown to the dead once each part is whole.
  ZM.navTick = () => { if (rest && rest.next().done) rest = null; };
  ZM.updateNav = (P, later) => { rest = navWork(P); if (later) ZM.navTick(); else { while (!rest.next().done); rest = null; } };
  function* navWork(P) {
    const W = Z.World, S = NAV.size;
    const ox = Math.floor(P.pos.x) - S / 2, oz = Math.floor(P.pos.z) - S / 2;
    const terrain = W.terrainAt(P.pos.x, P.pos.z, P.pos.y), below = Z.Under && Z.Under.entrance(P.pos), upstairs = !below && P.pos.y - terrain > 1.5;
    const b = upstairs ? W.buildingAt(P.pos.x, P.pos.z) : null;
    // ground layer: target the player, or the foot of the stairs of the building they climbed
    const g = spare; g.ox = ox; g.oz = oz;
    rasterize(g, ox, oz, null, null);
    let src = [[Math.floor(P.pos.x) - ox, Math.floor(P.pos.z) - oz]];
    if (below) src = [[Math.floor(below[0]) - ox, Math.floor(below[2]) - oz]]; // you are underground: make for the way down
    else if (b && b.stairs.length) { const st = b.stairs[0]; src = [[Math.floor(st.bottom[0]) - ox, Math.floor(st.bottom[1]) - oz]]; }
    else if (upstairs) { // on a roof, truck or something: aim at the spot under the player
      src = [[Math.floor(P.pos.x) - ox, Math.floor(P.pos.z) - oz]];
    }
    const px = P.pos.x, pz = P.pos.z, py = P.pos.y; yield;
    bfs(g, src); g.ok = true; spare = NAV.ground; NAV.ground = g;
    const u = NAV.upperF; if (!b) { u.ok = false; u.b = b; return; } yield;
    // upper layer: the player's own floor inside the building
    u.b = b; u.ox = ox; u.oz = oz; u.y = py;
    rasterize(u, ox, oz, py, b);
    bfs(u, [[Math.floor(px) - ox, Math.floor(pz) - oz]]); u.ok = true;
  }
  // steer direction from a field at (x,z): toward the lowest neighbouring distance
  function fieldDir(f, x, z, out) {
    const S = NAV.size, i = Math.floor(x) - f.ox, j = Math.floor(z) - f.oz;
    if (i < 1 || j < 1 || i >= S - 1 || j >= S - 1) return false;
    const here = f.dist[i + j * S];
    let best = here, bi = 0, bj = 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const k = i + di + (j + dj) * S, d = f.dist[k] + (di && dj ? 0.0 : 0);
      if (d < best) { best = d; bi = di; bj = dj; }
    }
    if (best >= 1e8) return false;
    if (!bi && !bj) return false;
    // smooth: blend with the gradient toward the cell centre
    out.set(bi, 0, bj).normalize();
    return true;
  }

  // ---------------------------------------------------------------- REALISTIC ZOMBIE AI SYSTEM
  // Layer 1: Active Ragdoll Balance, Terrain-Conforming 2-Bone Foot IK, Stumbling, Limb Crippling & Push-Up Recovery
  // Layer 2: Multi-Channel Sensory Perception (Sight Cones, Hearing, Memory Decay, Velocity Prediction — Zero Omniscience)
  // Layer 3: Utility AI Brain (Flanking, Pack Staging, Structural Weak-Point Siege Scoring, Archetype Tactics)
  // Layer 4: 6 Coordinated Grounded Infected Archetypes (Screamer, Stalker, Runner, Bloater, Juggernaut, Spitter)
  // ----------------------------------------------------------------
  const sepGrid = new Map();
  let zbNo = 0;                          // every zombie gets a number (which way it searches, its place in a pack)
  const PACK = (ZM.pack = {
    lastAlertT: -99,
    lastKnown: new Z.M.Vector3(),
    hasKnown: false,
    alertPulse: 0,
    spottersActive: 0,
    screamerCd: 0,
  });
  ZM.projectiles = [];
  ZM.acidPools = [];
  const _pVel = new Z.M.Vector3(), _pPrev = new Z.M.Vector3();
  let _pVelInit = false, _bileMat = null, _rubbleMat = null, _poolMat = null;

  function getHazMats() {
    if (!_bileMat) {
      _bileMat = new THREE.MeshStandardMaterial({ color: lc(0x7ca624), emissive: new Z.M.Color(0.28, 0.42, 0.06), roughness: 0.22, metalness: 0.08 });
      _rubbleMat = new THREE.MeshStandardMaterial({ color: lc(0x52504b), roughness: 0.94, metalness: 0.04 });
      _poolMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.55, 0.85, 0.14), transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide });
    }
  }

  // Layer 2: Acoustic Event Propagation (gunshots, breaking doors/glass, footsteps, vehicle engine, Raider fire, Screamer shrieks)
  ZM.notifySound = (pos, radius = 32, loudness = 1.0, kind = 'sound') => {
    if (!pos) return;
    const W = Z.World, bIn = W.buildingAt(pos.x, pos.z), wx = Z.Game && Z.Game.run && Z.Game.run.wx, rainK = 1 - 0.3 * clamp((wx && wx.rain) || 0, 0, 1);
    for (const zb of ZM.list) {
      if (!zb.alive || zb.rise > 0) continue;
      const d = Math.hypot(zb.pos.x - pos.x, zb.pos.z - pos.z);
      const earMul = zb.type === 'screamer' ? 1.35 : zb.type === 'stalker' ? 1.2 : 1.0;
      if (d > radius * earMul) continue;
      let heard = loudness * (1 - d / (radius * earMul)) * rainK;
      // Round 6: walls dull a sound, so a shot fired inside a house carries less far outside
      if (bIn !== W.buildingAt(zb.pos.x, zb.pos.z)) heard *= kind === 'shriek' ? 0.85 : 0.62;
      if (heard < 0.12) continue;
      const scatter = kind === 'shriek' ? 1.2 : clamp(d * 0.08, 0.8, 3.8);
      zb.investPos.set(pos.x + (Math.random() - 0.5) * scatter, pos.y, pos.z + (Math.random() - 0.5) * scatter);
      zb.lookAtPos.copy(pos);
      zb.lookT = 2.6;
      if (zb.state === 'dormant' || zb.state === 'wander' || zb.state === 'search') {
        const wakeHunt = (kind === 'shriek') || (heard > 0.62 && d < 16);
        zb.state = wakeHunt ? 'chase' : 'investigate';
        zb.alertLevel = wakeHunt ? 2 : 1;
        zb.alertState = wakeHunt ? 'HUNTING' : 'INVESTIGATING';
        zb.searchT = 6.5 + Math.random() * 4.5;
        zb.alertT = 0.55;
        if (wakeHunt) { zb.lastSeen.copy(pos); zb.memoryT = Math.max(zb.memoryT || 0, 12); }
        else if (Z.Audio && Z.Audio.zombieAlert && d < 26 && Math.random() < 0.35) Z.Audio.zombieAlert(zb.pos, 'investigate', zb.seed);
      } else if (zb.state === 'investigate') {
        if (heard > 0.68 && d < 14) { zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING'; zb.lastSeen.copy(pos); zb.memoryT = 11; }
        else zb.searchT = Math.max(zb.searchT, 6.5);
      } else if (zb.state === 'chase' && zb.memoryT < 7) {
        zb.lastSeen.copy(pos); zb.memoryT = Math.max(zb.memoryT, 10);
      }
    }
  };

  // Round 6: packs surround you. Zombies chasing you in the open are given places on a ring around you. If they all
  // come from one side, the slow ones take the near places and the fast ones the far side; if they are already spread
  // out, each keeps to the nearest place. A place is kept until the pack changes, so nobody swaps sides on the last
  // few steps. Each zombie only circles as far as its legs are good for (ringLeft, in radians), then comes straight in.
  const ringList = []; let ringT = 0, ringAge = 0, ringIds = '';
  const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const RING_R = 26;
  function placeRing(P, on) {
    ringList.length = 0;
    let ids = '';
    for (const zb of ZM.list) {
      let ok = on && zb.alive && zb.state === 'chase' && !zb.perched && !zb.spec.legless && zb.type !== 'spitter' && zb.type !== 'screamer' && zb.intent !== 'siege_weak';
      if (ok) {
        const dx = zb.pos.x - P.pos.x, dz = zb.pos.z - P.pos.z, d2 = dx * dx + dz * dz;
        ok = d2 < RING_R * RING_R && Math.abs(zb.pos.y - P.pos.y) < 2.2;
        zb._ang = Math.atan2(dx, dz); zb._rd = Math.sqrt(d2);
      }
      if (!ok) { if (zb.ringAng != null) { zb.ringAng = null; zb._ra = null; } if (!on || zb._rd > RING_R) zb.ringLeft = null; continue; }
      ringList.push(zb); ids += zb.no + ',';
    }
    const n = ringList.length;
    ZM.surrounding = n >= 3 ? n : 0;
    if (n < 3) { for (const zb of ringList) { zb.ringAng = null; zb._ra = null; } ringIds = ''; return; }
    if (ids === ringIds && ringAge < 6) return;
    // someone fell or left: the others keep their places until the next reshuffle
    if (ringAge < 6 && ringIds && ringList.every(z => z.ringAng != null)) return;
    ringIds = ids; ringAge = 0;
    const step = (Math.PI * 2) / n;
    ringList.sort((a, b) => a._ang - b._ang);
    let gap = 0, gapAt = 0;
    for (let k = 0; k < n; k++) { const g = ((ringList[(k + 1) % n]._ang - ringList[k]._ang) + Math.PI * 4) % (Math.PI * 2); if (g > gap) { gap = g; gapAt = k; } }
    if (gap > Math.PI * 0.9) {
      // all on one side: the middle of the pack is the front
      const axis = wrapPi(ringList[(gapAt + 1) % n]._ang + (Math.PI * 2 - gap) / 2);
      const slots = []; for (let k = 0; k < n; k++) slots.push(wrapPi((k % 2 ? 1 : -1) * Math.ceil(k / 2) * step));
      ringList.sort((a, b) => a.speed - b.speed || a._ang - b._ang);
      for (const zb of ringList) {
        const side = wrapPi(zb._ang - axis);
        let bi = 0, bs = 1e9;
        for (let k = 0; k < slots.length; k++) { const s = Math.abs(slots[k]) + (slots[k] * side < 0 && Math.abs(side) > 0.05 ? 0.9 : 0); if (s < bs) { bs = s; bi = k; } }
        zb.ringAng = wrapPi(axis + slots[bi]); slots.splice(bi, 1);
      }
    } else {
      // already round you: turn the evenly spaced ring so it sits as close as it can to where they are (the ones
      // that are nearly on you count most, they are not going to move)
      let sx = 0, sz = 0;
      for (let k = 0; k < n; k++) { const o = ringList[k]._ang - k * step, w = ringList[k]._rd < 5 ? 4 : 1; sx += Math.sin(o) * w; sz += Math.cos(o) * w; }
      const base = Math.atan2(sx, sz);
      for (let k = 0; k < n; k++) ringList[k].ringAng = wrapPi(base + k * step);
    }
    for (const zb of ringList) if (zb.ringLeft == null) zb.ringLeft = Math.PI * 1.1 * clamp(zb.speed / 3.4, 0.3, 1);
  }

  // Round 6: searching. Each zombie takes its own direction from the spot where the trail ended, looks into the bushes
  // on its way, stops to look round, and works outward, so a group combs the ground instead of milling about.
  function searchStep(zb, dt) {
    if (!zb.searchPt) { zb.searchPt = { x: zb.investPos.x, z: zb.investPos.z }; zb.searchN = 0; zb.searchWait = 0; zb.searchAge = Math.hypot(zb.investPos.x - zb.pos.x, zb.investPos.z - zb.pos.z) < 3.2 ? 7 : 0; } // already there: off on its own way at once, not all to the same spot first
    zb.searchAge += dt;
    const d = Math.hypot(zb.searchPt.x - zb.pos.x, zb.searchPt.z - zb.pos.z);
    if (zb.searchWait > 0) {
      zb.searchWait -= dt;
      const a = zb.yaw + Math.sin((zb.searchWait + zb.no) * 2.6) * 0.9;
      zb.lookAtPos.set(zb.pos.x + Math.sin(a) * 5, zb.pos.y, zb.pos.z + Math.cos(a) * 5); zb.lookT = 0.3;
      return;
    }
    if (d > 1.1 && zb.searchAge < 6) return;
    if (zb.searchN > 0 || d < 1.1) zb.searchWait = 0.7 + (zb.no % 3) * 0.35;
    const n = zb.searchN++; zb.searchAge = 0;
    const a = zb.no * 2.39996 + n * 0.9, r = 3.5 + n * 2.6;
    let x = zb.investPos.x + Math.sin(a) * r, z = zb.investPos.z + Math.cos(a) * r;
    // a bush close to that point is worth a look
    const c = Z.World.chunkAt(x, z), sb = c && c.shrubs; let bd = 4.5;
    if (sb) for (let i = 0; i < sb.length; i += 3) { const q = Math.hypot(sb[i] - x, sb[i + 1] - z); if (q < bd) { bd = q; zb.searchPt.x = sb[i]; zb.searchPt.z = sb[i + 1]; } }
    if (bd >= 4.5) { zb.searchPt.x = x; zb.searchPt.z = z; }
  }

  // Domino Pack Alert: calls nearby infected to converge on confirmed visual/acoustic contact
  function broadcastPackAlert(caller, targetPos, radius = 24, isShriek = false) {
    PACK.lastKnown.copy(targetPos);
    PACK.hasKnown = true;
    PACK.alertPulse = 1.0;
    for (const o of ZM.list) {
      if (!o.alive || o === caller || o.rise > 0) continue;
      if (Math.hypot(o.pos.x - caller.pos.x, o.pos.z - caller.pos.z) > radius) continue;
      o.lastSeen.copy(targetPos);
      o.memoryT = Math.max(o.memoryT || 0, isShriek ? 18 : 12);
      o.lookAtPos.copy(targetPos); o.lookT = 2.4;
      if (o.state !== 'chase') {
        o.state = 'chase';
        o.alertLevel = 2;
        o.alertState = 'HUNTING';
        o.alertT = 0.55;
        o.perched = false;
      }
    }
  }

  function assignRole(type) {
    if (type === 'screamer') return 'spotter';
    if (type === 'stalker') return 'ambusher';
    if (type === 'spitter') return 'artillery';
    if (type === 'juggernaut' || type === 'brute' || type === 'boss' || type === 'bloater' || type === 'demolisher' || type === 'apex') return 'breacher';
    if (type === 'runner') return 'flanker';
    if (type === 'crawler' || type === 'climber') return 'rusher';
    const roll = Math.random();
    if (roll < 0.34) return 'flanker';
    if (roll < 0.52) return 'breacher';
    return 'rusher';
  }

  // Layer 1 API: Locational Limb Damage (left/right leg crippling -> limp -> double-leg crawler collapse!)
  ZM.damageLimb = (zb, part, dmg) => {
    if (!zb || !zb.alive || zb.type === 'boss' || zb.type === 'apex') return;
    if (part === 'lTh' || part === 'lSh') {
      zb.legHpL = Math.max(0, zb.legHpL - dmg);
      const frac = 1 - zb.legHpL / Math.max(1, zb.legMaxHp);
      zb.spec.limp = clamp(Math.max(zb.spec.limp || 0, 0) + 0.35 + frac * 0.40, 0.35, 0.95);
      zb.speed = Math.max(0.72, zb.base.speed * (1 - frac * 0.42));
      if (dmg > 24) zb.stumbleT = Math.max(zb.stumbleT || 0, 0.48);
    } else if (part === 'rTh' || part === 'rSh') {
      zb.legHpR = Math.max(0, zb.legHpR - dmg);
      const frac = 1 - zb.legHpR / Math.max(1, zb.legMaxHp);
      zb.spec.limp = clamp(Math.min(zb.spec.limp || 0, 0) - 0.35 - frac * 0.40, -0.95, -0.35);
      zb.speed = Math.max(0.72, zb.base.speed * (1 - frac * 0.42));
      if (dmg > 24) zb.stumbleT = Math.max(zb.stumbleT || 0, 0.48);
    }
    // Both legs crippled -> collapses to desperate arm-pulling crawler!
    if (!zb.spec.legless && zb.type !== 'juggernaut' && zb.legHpL <= zb.legMaxHp * 0.2 && zb.legHpR <= zb.legMaxHp * 0.2) {
      zb.spec.legless = true;
      zb.speed = Math.min(zb.speed, 0.95);
      zb.stumbleT = 0.65;
    }
  };

  // Layer 1 API: Physical Knockback Knockdown & Ground Push-Up Recovery!
  const _kd = new Z.M.Vector3();
  ZM.knockdown = (zb, dir, strength = 1.0, point = null) => {
    if (!zb || !zb.alive || zb.spec.legless || zb.type === 'boss' || zb.type === 'apex') return false;
    if (zb.type === 'juggernaut' && strength < 1.5) { zb.stumbleT = Math.max(zb.stumbleT || 0, 0.45); return false; }
    if (zb.knockdownT > 0 || zb.getupT > 0) return false;
    zb.knockdownT = clamp(0.75 + strength * 0.35, 0.75, 1.45);
    zb.getupT = 0;
    zb.perched = false;
    zb.climbing = false;
    if (dir) {
      zb.vel.x += dir.x * (3.8 * strength);
      zb.vel.z += dir.z * (3.8 * strength);
      zb.hitDir.copy(dir);
    }
    // round 12: it goes down as a loose body, thrown by the blow, and gets up from however it landed
    if ((zb.lodD || 0) < 42 && !(zb.rise > 0) && !(zb.wet && zb.wet.swim)) {
      const heavy = zb.base && zb.base.heavy ? 0.6 : 1, k = 2.6 * strength * heavy;
      zb.rag = makeRag(zb, _kd.set(dir ? dir.x * k : 0, 0.9 * strength, dir ? dir.z * k : 0), point || null, 0.35);
    }
    if (Z.Audio && Z.Audio.thud) Z.Audio.thud(zb.pos, 0.45);
    return true;
  };

  // Layer 4: Spawn Corrosive Bile Projectile (Spitter) or Hurled Concrete Rubble (Juggernaut)
  function spawnProjectile(kind, origin, targetPos, speed, dmg, srcZb) {
    if (!ZM.scene) return;
    getHazMats();
    const dx = targetPos.x - origin.x, dy = targetPos.y - origin.y, dz = targetPos.z - origin.z;
    const hDist = Math.max(0.5, Math.hypot(dx, dz));
    const flightT = clamp(hDist / speed, 0.35, 2.2);
    const g = 14.5;
    const vx = dx / flightT, vz = dz / flightT, vy = (dy + 0.5 * g * flightT * flightT) / flightT;
    const mesh = kind === 'bile'
      ? new Z.S.Mesh(Z.Geo.sphere(0.16, 12, 10), _bileMat)
      : new Z.S.Mesh(Z.Geo.icosphere(0.32, 1), _rubbleMat);
    mesh.position.copy(origin); mesh.castShadow = true;
    ZM.scene.add(mesh);
    ZM.projectiles.push({
      kind, mesh, pos: origin.clone(), vel: new Z.M.Vector3(vx, vy, vz), dmg, life: 3.5, src: srcZb,
      rot: new Z.M.Vector3(3 + Math.random() * 5, 4 + Math.random() * 4, 2 + Math.random() * 5),
    });
    while (ZM.projectiles.length > 18) { const old = ZM.projectiles.shift(); ZM.scene.remove(old.mesh); old.mesh.geometry.dispose(); }
  }

  function spawnAcidPool(pos, radius = 2.25) {
    if (!ZM.scene) return;
    getHazMats();
    const g = Z.Geo.circle(radius, 20);
    g.rotateX(-Math.PI / 2);
    const m = new Z.S.Mesh(g, _poolMat);
    m.position.set(pos.x, pos.y + 0.05, pos.z);
    ZM.scene.add(m);
    ZM.acidPools.push({ mesh: m, pos: pos.clone(), r: radius, life: 7.5, maxLife: 7.5, tick: 0 });
    while (ZM.acidPools.length > 10) { const old = ZM.acidPools.shift(); ZM.scene.remove(old.mesh); old.mesh.geometry.dispose(); }
  }

  // Layer 3: Utility AI Decision Scorer (flanking, pack staging, structural weak-point siege, role tactics)
  function scoreUtility(zb, ctx) {
    const { dist, dy, hasLos, aimDot, alliesNear, alliesFront, weakStruct, hasFortification, buildingNear } = ctx;
    const scores = {
      assault: 0.38 + (dist < 4.5 ? 0.52 : dist < 10 ? 0.22 : 0) + (hasLos ? 0.14 : 0),
      flank: 0.0,
      pack_stage: 0.0,
      siege_weak: 0.0,
      shriek: 0.0,
      ambush: 0.0,
      spit: 0.0,
      breach: 0.0,
      slam: 0.0,
      hurl: 0.0,
      charge: 0.0,
    };
    // 1. Flanking & Blind-Spot Instinct: peel away when player aims at us OR front lane is already crowded!
    if (!zb.spec.legless && zb.type !== 'bloater' && dist > 4.2 && dist < 26 && Math.abs(dy) < 2.6) {
      let fs = (zb.role === 'flanker' || zb.type === 'runner' || zb.type === 'stalker') ? 0.44 : 0.16;
      if (aimDot > 0.90) fs += 0.34;        // inside player's crosshair sightline -> peel out!
      if (alliesFront >= 2) fs += 0.28;     // front lane congested -> circle wide around building/cover!
      if (buildingNear) fs += 0.14;         // use urban corners/windows for blind-spot approach
      scores.flank = fs;
      if (aimDot > 0.93 && (zb.type === 'runner' || zb.type === 'stalker')) scores.assault -= 0.30;
    }
    // 2. Pack Staging / Herd Surge: spread out & gather buddies before rushing fortified base walls
    if (hasFortification && zb.role !== 'breacher' && zb.type !== 'juggernaut' && zb.type !== 'boss' && zb.type !== 'apex' && dist > 6.0 && dist < 24 && alliesNear < 2 && !zb.packSurging) {
      scores.pack_stage = 0.82;
    }
    // 3. Structural Weak-Point Siege Scoring: prioritize doors, low-HP blocks, twig/wood walls, & load-bearing supports!
    if (weakStruct) {
      let ss = 0.30 + weakStruct.vuln * 0.42;
      if (zb.role === 'breacher' || zb.type === 'bloater' || zb.type === 'demolisher' || zb.type === 'juggernaut') ss += 0.34;
      if (!zb.navOk || zb.stuckT > 0.55) ss += 0.36;
      scores.siege_weak = ss;
    }
    // 4. Archetype Role Specialties
    if (zb.type === 'screamer' && hasLos && dist > 9 && dist < 30 && zb.howlCd <= 0) {
      scores.shriek = 0.96;
    }
    if (zb.type === 'stalker' && zb.perched) {
      scores.ambush = dist < 8.5 ? 0.0 : 1.0; // stay silently perched until prey walks underneath!
    }
    if (zb.type === 'spitter' && hasLos && dist > 8.5 && dist < 29 && zb.spitCd <= 0) {
      scores.spit = 0.92 + (dy > 1.2 ? 0.12 : 0); // loves flushing elevated defenders!
    }
    if (zb.type === 'bloater' && (weakStruct || dist < 5.5)) {
      scores.breach = 0.90;
    }
    if ((zb.type === 'juggernaut' || zb.type === 'apex') && hasLos) {
      if (dist < 6.4 && (zb.slamCd || 0) <= 0) scores.slam = 0.95;
      else if (dist >= 7.0 && dist < 23 && (zb.hurlCd || 0) <= 0) scores.hurl = 0.88;
    }
    // round 15: a boss's own tactics (ai_profiles.js): charge you in the open, throw rubble when you are out of reach
    const BP = (zb.type === 'boss' || zb.type === 'apex') && Z.AI && Z.AI.profiles[zb.type];
    if (BP && hasLos) {
      if (dist > BP.charge.near && dist < BP.charge.far && Math.abs(dy) < 2 && (zb.chargeCd || 0) <= 0) scores.charge = 0.93 + (aimDot > 0.9 ? 0.06 : 0);
      if (zb.type === 'boss' && dy > BP.up && dist < 26 && (zb.hurlCd || 0) <= 0) scores.hurl = 0.95;
    }

    // round 10b, phase 3: the shared brain's learning. Each kind of zombie keeps a table of which tactic paid off
    // in which situation (rewarded when it hurts you, punished when it is hurt or killed), saved with the run.
    const AI = Z.AI, arch = 'zombie_' + zb.type;
    const sit = AI ? AI.situation({ hp: zb.hp / Math.max(1, zb.maxHp), targetD: dist, friends: alliesNear, foes: 1 }) : '';
    if (AI) for (const k in scores) if (scores[k] > 0) scores[k] += AI.learn.bias(arch, sit, k) * 0.6;
    let best = 'assault', bestS = -1;
    for (const k in scores) { if (scores[k] > bestS) { bestS = scores[k]; best = k; } }
    if (AI && (best !== zb.intent || !zb.aiEp)) AI.learn.episode(zb, arch, sit, best);
    zb.intent = best;
    zb.utilityScores = scores;
    zb.goal = best; zb.aiScores = scores; zb.aiSit = sit; // what F6 shows
    return best;
  }
  ZM.scoreUtility = scoreUtility;

  // Evaluate best structural weak point near zombie (load-bearing pillars, wooden doors, damaged walls!)
  function findWeakStructure(zb, maxRange = 7.5) {
    const BList = Z.Base && Z.Base.list;
    if (!BList || !BList.length) return null;
    let best = null, bestScore = -1;
    for (const s of BList) {
      if (s.hp <= 0) continue;
      const d = Math.hypot(s.x - zb.pos.x, s.z - zb.pos.z);
      if (d > maxRange || Math.abs(s.y - zb.pos.y) > 2.6) continue;
      const id = (s.def && s.def.id) || '';
      const hpFrac = clamp(s.hp / Math.max(1, s.maxHp || 100), 0, 1);
      let vuln = (1 - hpFrac) * 0.45 + (1 - d / maxRange) * 0.35;
      if (id === 'door' || id === 'gate' || id === 'window') vuln += 0.42;           // doors & windows are weakest entries
      if (id === 'pillar' || id === 'foundation' || s.supportCount > 0) vuln += 0.34; // load-bearing supports!
      if ((s.tier || 0) === 0) vuln += 0.25;                                          // wood/twig structures over steel
      if (vuln > bestScore) { bestScore = vuln; best = { struct: s, dist: d, vuln: clamp(vuln, 0, 1.4) }; }
    }
    return best;
  }

  // Layer 1: Terrain-Conforming 2-Bone Foot IK & Slope/Rubble Probe (fast heightAt outdoors, full groundAt inside buildings!)
  function sampleFootIK(zb, W, dt) {
    const ik = zb.ik;
    const sY = Math.sin(zb.yaw), cY = Math.cos(zb.yaw);
    const rx = cY * 0.16, rz = -sY * 0.16;
    const fx = sY * 0.42, fz = cY * 0.42;
    const inBldg = zb.pos.y - W.heightAt(zb.pos.x, zb.pos.z) > 0.65 || !!(Z.Under && Z.Under.at(zb.pos.x, zb.pos.z, zb.pos.y));
    const probe = (px, pz) => inBldg ? W.groundAt(px, pz, zb.pos.y + 0.65) : W.heightAt(px, pz);
    const gL = probe(zb.pos.x + rx, zb.pos.z + rz);
    const gR = probe(zb.pos.x - rx, zb.pos.z - rz);
    const gF = probe(zb.pos.x + fx, zb.pos.z + fz);
    const gB = probe(zb.pos.x - fx, zb.pos.z - fz);
    const k = Math.min(1, (dt || 0.065) * 14);
    ik.lDelta = lerp(ik.lDelta, clamp(gL - zb.pos.y, -0.35, 0.38), k);
    ik.rDelta = lerp(ik.rDelta, clamp(gR - zb.pos.y, -0.35, 0.38), k);
    ik.slopePitch = lerp(ik.slopePitch, clamp(Math.atan2(gF - gB, 0.84), -0.58, 0.58), k);
    ik.slopeRoll = lerp(ik.slopeRoll, clamp(Math.atan2(gL - gR, 0.32), -0.42, 0.42), k);
    ik.pelvisDrop = lerp(ik.pelvisDrop, Math.min(0.26, Math.abs(gL - gR) * 0.48), k);
    ik.stepObstacle = Math.max(0, gF - zb.pos.y);
  }

  ZM.spawn = (type, x, z, opts = {}) => {
    const W = Z.World, seed = (Math.random() * 1e9) | 0;
    const t = TYPES[type] || TYPES.walker;
    const z0 = opts.body ? ZM.clone(opts.body) : ZM.instance(type, seed);
    const role = opts.role || assignRole(type);
    // roaming and sleeping zombies start on dry land (or in shallows), never floating mid-lake
    if (opts.wander && !opts.rise && !opts.lurk && Z.Water && Z.Water.dryNear) { const d = Z.Water.dryNear(x, z, 0.9, 24); if (d) { x = d.x; z = d.z; } }
    const bldg = W && W.buildingAt ? W.buildingAt(x, z) : null;
    const perched = type === 'stalker' && opts.y == null && (!!opts.perch || !!bldg) && !opts.rise;
    const dormant = perched || !!opts.lurk || (!!opts.wander && !opts.rise && (type === 'walker' || type === 'stalker') && Math.random() < 0.28);
    const lv = Z.Levels.give({}, 'dead', t.hp * (opts.hpMul || 1), opts.level || (type === 'boss' || type === 'apex' ? Math.max(Math.round(Z.Levels.world()), Z.Levels.roll()) : Z.Levels.roll())), maxHp = lv.maxHp;
    const legMax = maxHp * 0.34;
    const startY = perched && bldg ? W.groundAt(x, z, (bldg.y || W.heightAt(x, z)) + 0.5) + 2.55 : opts.y != null ? opts.y : W.heightAt(x, z);
    const weakpoints = (type === 'juggernaut' || type === 'apex') ? [
      { id: 'crown', bone: B.head, off: [0, 0.14, 0.04], rad: 0.22, hp: maxHp * 0.22, broken: false },
      { id: 'lNode', bone: B.lUA, off: [0.09, 0.08, 0.04], rad: 0.20, hp: maxHp * 0.18, broken: false },
      { id: 'rNode', bone: B.rUA, off: [-0.09, 0.08, 0.04], rad: 0.20, hp: maxHp * 0.18, broken: false },
      { id: 'core',  bone: B.chest, off: [0, 0.24, 0.22], rad: 0.20, hp: maxHp * 0.24, broken: false },
    ] : null;
    const zb = {
      type, role, ...z0, seed, alive: true, ...lv,
      legHpL: legMax, legHpR: legMax, legMaxHp: legMax, weakpoints,
      speed: t.speed * (opts.spdMul || 1) * (0.86 + Math.random() * 0.28) * (role === 'flanker' ? 1.08 : 1), base: t,
      pos: new Z.M.Vector3(x, startY, z), vel: new Z.M.Vector3(), yaw: Math.random() * 6.28, prevYaw: 0, phase: Math.random() * 10,
      state: dormant ? 'dormant' : opts.wander ? 'wander' : 'chase',
      alertLevel: dormant || opts.wander ? 0 : 2,
      alertState: dormant ? 'DORMANT' : opts.wander ? 'ROAMING' : 'HUNTING',
      intent: dormant ? 'ambush' : opts.wander ? 'roam' : 'assault',
      suspicion: 0,
      wanderT: 0, wanderDir: Math.random() * 6.28, attackT: 0, atkCd: 0.5 + Math.random(), stagger: 0, hitDir: new Z.M.Vector3(),
      rise: opts.rise ? 1 : 0, burn: 0, slow: 0, flash: 0, groanT: Math.random() * 6, stuckT: 0, lastPos: new Z.M.Vector3(x, 0, z),
      detour: 0, detourDir: 1, removed: { head: false }, floorY: null, sx: 0,
      // Layer 1: Active Ragdoll / Foot IK / Stumble / Knockdown / Climbing
      ik: { lDelta: 0, rDelta: 0, slopePitch: 0, slopeRoll: 0, pelvisDrop: 0, stepObstacle: 0 },
      stumbleT: 0, knockdownT: 0, getupT: 0, perched, climbing: false,
      // Layer 2 & 3: Sensory Perception, Target Velocity Prediction & Utility AI
      thinkT: Math.random() * 0.28, utilityScores: null, packSurging: false, weakTarget: null,
      no: ++zbNo, flankSide: Math.random() < 0.5 ? -1 : 1, ringAng: null, _ang: 0,
      flankShiftT: 4 + Math.random() * 5,
      hasLos: false, losT: Math.random() * 0.35, lostLosT: 0,
      lastSeen: new Z.M.Vector3(x, startY, z), lastTargetVel: new Z.M.Vector3(), memoryT: opts.wander || dormant ? 0 : 12,
      investPos: new Z.M.Vector3(x, startY, z), searchT: 0,
      lookAtPos: new Z.M.Vector3(x, startY, z), lookT: 0, headYaw: 0,
      alertT: 0, howlT: 0, howlCd: 3 + Math.random() * 5,
      spitT: 0, spitCd: 3 + Math.random() * 3, spitTarget: new Z.M.Vector3(),
      breachT: 0, slamCd: 3 + Math.random() * 2, hurlCd: 4 + Math.random() * 3, hurlT: 0,
      lungeT: 0, lungeCd: 2 + Math.random() * 3, lungeDir: new Z.M.Vector3(),
      evadeT: 0, evadeCd: 1.5 + Math.random() * 2.5, evadeDir: new Z.M.Vector3(),
      wallBashCd: 0,
    };
    zb.prevYaw = zb.yaw;
    zb.mesh.position.copy(zb.pos);
    if (zb.rise) zb.mesh.position.y -= zb.dims.H;
    ZM.scene.add(zb.mesh);
    ZM.list.push(zb);
    if (zb.rise && Z.FX) Z.FX.dirtBurst(zb.pos);
    return zb;
  };

  // ---------------------------------------------------------------- Layer 1: Active Ragdoll Procedural Locomotion & Terrain-Conforming IK
  const E = (b, x, y, z) => b.rotation.set(x, y, z);
  // Overhaul 13: poses blend into each other (falling, getting up, crouching, climbing, crawling) over a
  // fraction of a second instead of snapping, the gait slides smoothly between shamble and run with speed,
  // bodies lean into turns, and (overhaul 14) every hit kicks the struck body part with a spring that settles.
  const NB = 18;
  // a roaming zombie turns away from deep water ahead (one chasing you still wades and flounders in after you)
  function avoidDeep(zb) {
    const WT = Z.Water; if (!WT) return;
    if ((zb._deepT = (zb._deepT || 0) - 1) > 0) return; // look every few frames
    zb._deepT = 6;
    const ax = zb.pos.x + Math.cos(zb.wanderDir) * 3, az = zb.pos.z + Math.sin(zb.wanderDir) * 3;
    if (!WT.deeper(ax, az, 0.9)) return;
    // try turning either way, then back the way it came
    for (const turn of [1.2, -1.2, 2.4, -2.4, Math.PI]) {
      const d = zb.wanderDir + turn * (zb.flankSide || 1);
      if (!WT.deeper(zb.pos.x + Math.cos(d) * 3, zb.pos.z + Math.sin(d) * 3, 0.9)) { zb.wanderDir = d; zb.wanderT = Math.max(zb.wanderT, 2); return; }
    }
  }
  // how zombies take to deep water: chest deep they lose their footing and flounder along with their heads out
  const ZSWIM = { h: 1.75, swimAt: 1.3, float: 1.2, swimK: 0.32, wadeK: 0.55, size: 0.7, near: false };
  const ZSWIM_DROWNED = { h: 1.8, swimAt: 0.95, float: 1.42, swimK: 2.7, wadeK: -0.6, size: 0.8, near: false }; // at home in the water
  const ZSWIM_HEAVY = { h: 2.2, swimAt: 1.7, float: 1.55, swimK: 0.22, wadeK: 0.45, size: 1.1, near: false };
  function animate(zb, dt, moveAmt, t) {
    const b = zb.bones;
    // the hips start each frame over the spot the zombie stands on: what leans or lunges adds to that, and must never pile up from frame to frame
    b[B.root].position.x = b[B.root].position.z = 0;
    const swim = zb.wet && zb.wet.swim;
    const mode = zb.knockdownT > 0 ? 1 : zb.getupT > 0 ? 2 : swim ? 7 : zb.perched ? 3 : zb.climbing ? 4 : zb.state === 'dormant' ? 5 : zb.spec.legless ? 6 : 0;
    if (zb.poseMode !== undefined && mode !== zb.poseMode) {
      snapPose(zb); zb.blendDur = mode === 1 ? 0.16 : mode === 2 ? (zb.fromRag ? 0.34 : 0.14) : 0.32; zb.blendT = zb.blendDur; zb.fromRag = false;
    }
    zb.poseMode = mode;
    // how fast the body is turning (for leaning into turns)
    const yr = zb._lastYaw == null ? 0 : angDiff(zb._lastYaw, zb.yaw) / Math.max(dt, 1e-3);
    zb._lastYaw = zb.yaw;
    zb.turnK = (zb.turnK || 0) + (clamp(yr, -4, 4) - (zb.turnK || 0)) * Math.min(1, dt * 6);
    if (mode === 7) swimPose(zb, dt, moveAmt, t); else animatePose(zb, dt, moveAmt, t);
    if (zb.fl) applyFlinch(zb, dt);
    // round 12: the feet are planted in the world and the legs reach for them, whatever the body above is doing
    if (mode === 0 && !(zb.rise > 0) && !(zb.mv && zb.mv.legs && zb.attackT > 0) && (zb.lodD || 0) < 42) plantFeet(zb, dt); else Z.Gait.off(zb, b, B);
    if (zb.blendT > 0) {
      zb.blendT = Math.max(0, zb.blendT - dt);
      const u = 1 - zb.blendT / zb.blendDur, k = u * u * (3 - 2 * u), sn = zb.poseSnap, r = b[0].position;
      for (let i = 0; i < NB; i++) { _bq.set(sn[i * 4], sn[i * 4 + 1], sn[i * 4 + 2], sn[i * 4 + 3]).slerp(b[i].quaternion, k); b[i].quaternion.copy(_bq); }
      r.set(lerp(sn[NB * 4], r.x, k), lerp(sn[NB * 4 + 1], r.y, k), lerp(sn[NB * 4 + 2], r.z, k));
    }
    if (mode === 2) { armsBrace(zb, clamp((1 - zb.getupT / GETUP - 0.08) / 0.92, 0, 1), dt); armsSteady(zb, dt); } else if (zb.armQ) zb.armQ = null;
  }
  // getting up, an arm that lay the wrong way round comes over in a swing, never from one frame to the next
  const ARMS = [B.lUA, B.lFA, B.rUA, B.rFA];
  function armsSteady(zb, dt) {
    const b = zb.bones, q = zb.armQ || (zb.armQ = ARMS.map((n) => (zb.poseSnap ? new Z.M.Quaternion(zb.poseSnap[n * 4], zb.poseSnap[n * 4 + 1], zb.poseSnap[n * 4 + 2], zb.poseSnap[n * 4 + 3]) : b[n].quaternion.clone()))), lim = 13 * dt;
    ARMS.forEach((n, i) => { const c = b[n].quaternion, p = q[i], a = 2 * Math.acos(Math.min(1, Math.abs(p.x * c.x + p.y * c.y + p.z * c.z + p.w * c.w))); if (a > lim) { _bq.copy(p).slerp(c, lim / a); c.copy(_bq); } p.copy(c); });
  }
  // the ground under a hand or foot while getting up: the slope it lies on, not a table or a ledge beside it
  const upGround = (zb, x, z) => { const y0 = zb.mesh.position.y; if ((zb.lodD || 0) > 42) return y0; const g = Z.World.groundAt(x, z, y0 + 0.3); return Math.abs(g - y0) < 0.45 ? g : y0; };
  // getting up, the hands press on the ground: they never go through it, and while the arms carry weight they stay
  // where they were put down
  const _aS = new Z.M.Vector3(), _aE = new Z.M.Vector3(), _aH = new Z.M.Vector3(), _aD = new Z.M.Vector3(), _aP = new Z.M.Vector3(), _aF = new Z.M.Vector3(), _aH2 = new Z.M.Vector3();
  function armsBrace(zb, u, dt) {
    const b = zb.bones, y0 = zb.mesh.position.y, hold = clamp((u - 0.08) / 0.06, 0, 1) * clamp((0.6 - u) / 0.12, 0, 1);
    zb.mesh.updateMatrixWorld(true);
    // while it is still easing out of the way it lay, a foot or knee can dip under: lift the hips by that much
    let dip = 0; for (const bi of [B.lF, B.rF, B.lSh, B.rSh]) { const e = b[bi].matrixWorld.elements; dip = Math.max(dip, 0.045 - (e[13] - upGround(zb, e[12], e[14]))); }
    if (dip > 0) { b[B.root].position.y += Math.min(dip, 0.4); zb.mesh.updateMatrixWorld(true); }
    if (u < 0.1 || !zb.hand) zb.hand = null;
    const e = b[B.chest].matrixWorld.elements; _aF.set(e[8], e[9], e[10]);
    for (let i = 0; i < 2; i++) {
      if (zb.spec && (i ? zb.spec.missingR : zb.spec.missingL)) continue;
      const ua = b[i ? B.rUA : B.lUA], fa = b[i ? B.rFA : B.lFA];
      ua.getWorldPosition(_aS); fa.getWorldPosition(_aE); b[i ? B.rH : B.lH].getWorldPosition(_aH);
      const need = _aH.y < y0 + 0.05 || _aE.y < y0 + 0.05, hx = _aH.x, hy = _aH.y, hz = _aH.z;
      if (zb.hand && hold > 0) { _aH.x += (zb.hand[i * 2] - _aH.x) * hold; _aH.z += (zb.hand[i * 2 + 1] - _aH.z) * hold; _aH.y += (y0 + 0.05 - _aH.y) * hold; } else if (!need && !zb.armP) continue;
      if (_aH.y < y0 + 0.05) _aH.y = y0 + 0.05;
      // hands and elbows move at a hand's pace, not in one frame
      const ap = zb.armP || (zb.armP = new Float32Array(16)), o = i * 8, mv = dt * 5.5;
      if (!ap[o + 7]) { // it starts from the arm as it lies: where the hand is, which way the elbow points
        _aD.set(hx, hy, hz).sub(_aS).normalize(); _aP.subVectors(_aE, _aS); _aP.addScaledVector(_aD, -_aP.dot(_aD)); if (_aP.lengthSq() < 1e-5) _aP.set(0, 1, 0).addScaledVector(_aD, -_aD.y); _aP.normalize();
        ap[o] = hx; ap[o + 1] = hy; ap[o + 2] = hz; ap[o + 3] = _aP.x; ap[o + 4] = _aP.y; ap[o + 5] = _aP.z; ap[o + 7] = 1;
      }
      if (ap[o + 7]) { const dx = _aH.x - ap[o], dy = _aH.y - ap[o + 1], dz = _aH.z - ap[o + 2], l = Math.hypot(dx, dy, dz); if (l > mv) _aH.set(ap[o] + dx / l * mv, ap[o + 1] + dy / l * mv, ap[o + 2] + dz / l * mv); }
      // shoulder to hand with the elbow bent up and out
      const L1 = zb.dims.uaL, L2 = zb.dims.faL; _aD.subVectors(_aH, _aS); let q = _aD.length() || 1e-4; const m = (L1 + L2) * 0.995;
      if (q > m) { _aD.multiplyScalar(m / q); _aH.copy(_aS).add(_aD); if (_aH.y < y0 + 0.05) _aH.y = y0 + 0.05; q = m; }
      _aD.multiplyScalar(1 / _aD.length());
      _aP.subVectors(_aE, _aS); _aP.y += clamp(0.5 - (_aE.y - y0) * 1.5, 0.05, 0.5); _aP.addScaledVector(_aD, -_aP.dot(_aD)); if (_aP.lengthSq() < 1e-5) _aP.set(0, 1, 0).addScaledVector(_aD, -_aD.y); _aP.normalize();
      if (ap[o + 7]) { const k = Math.min(1, dt * 9); _aP.set(ap[o + 3] + (_aP.x - ap[o + 3]) * k, ap[o + 4] + (_aP.y - ap[o + 4]) * k, ap[o + 5] + (_aP.z - ap[o + 5]) * k); _aP.addScaledVector(_aD, -_aP.dot(_aD)); if (_aP.lengthSq() < 1e-6) _aP.set(0, 1, 0).addScaledVector(_aD, -_aD.y); _aP.normalize(); }
      const along = clamp((L1 * L1 - L2 * L2 + q * q) / (2 * q), -L1, L1), side = Math.sqrt(Math.max(0, L1 * L1 - along * along));
      _aE.copy(_aS).addScaledVector(_aD, along).addScaledVector(_aP, side);
      if (_aE.y < y0 + 0.05 && side > 0.01) { // through the ground: turn the elbow up round the arm just as far as it needs
        const uy = Math.sqrt(Math.max(1e-6, 1 - _aD.y * _aD.y)), c = clamp((y0 + 0.05 - _aS.y - _aD.y * along) / side / uy, -1, 1); _aH2.set(0, 1, 0).addScaledVector(_aD, -_aD.y).multiplyScalar(1 / uy);
        _aP.addScaledVector(_aH2, -_aP.dot(_aH2)); if (_aP.lengthSq() < 1e-6) _aP.crossVectors(_aD, _aH2); _aP.normalize().multiplyScalar(Math.sqrt(Math.max(0, 1 - c * c))).addScaledVector(_aH2, c);
        _aE.copy(_aS).addScaledVector(_aD, along).addScaledVector(_aP, side);
      }
      ap[o] = _aH.x; ap[o + 1] = _aH.y; ap[o + 2] = _aH.z; ap[o + 3] = _aP.x; ap[o + 4] = _aP.y; ap[o + 5] = _aP.z; ap[o + 7] = 1;
      setBoneWorld(ua, _aS.sub(_aE), _aF); setBoneWorld(fa, _aE.sub(_aH), _aF);
    }
    if (u >= 0.1 && u < 0.5 && !zb.hand) { // put down where they are now
      zb.hand = [0, 0, 0, 0];
      for (let i = 0; i < 2; i++) { b[i ? B.rH : B.lH].getWorldPosition(_aH); zb.hand[i * 2] = _aH.x; zb.hand[i * 2 + 1] = _aH.z; }
    }
  }
  // climbing: every limb holds on to a point of the wall and lets go only to reach for the next. All of it follows from
  // how high the body is, so nothing slides however fast it goes
  const RUNG = 0.40, CLIMB = 2.6, _cT = new Z.M.Vector3(), _cE = new Z.M.Vector3(), _cS = new Z.M.Vector3(), _cD = new Z.M.Vector3(), _cP = new Z.M.Vector3(), _cF = new Z.M.Vector3();
  function limbTo(up, lo, L1, L2, T, pole) { // shoulder to hand or hip to foot, the joint between them turned towards `pole`
    up.getWorldPosition(_cS); _cD.subVectors(T, _cS); let q = _cD.length() || 1e-4; const m = (L1 + L2) * 0.985; _cD.multiplyScalar(1 / q); if (q > m) q = m; q = Math.max(q, Math.abs(L1 - L2) + 0.05);
    const al = clamp((L1 * L1 - L2 * L2 + q * q) / (2 * q), -L1, L1), sd = Math.sqrt(Math.max(0, L1 * L1 - al * al)); _cP.copy(pole).addScaledVector(_cD, -pole.dot(_cD)); if (_cP.lengthSq() < 1e-6) _cP.set(0, 1, 0).addScaledVector(_cD, -_cD.y); _cP.normalize();
    _cE.copy(_cS).addScaledVector(_cD, al).addScaledVector(_cP, sd); T.copy(_cS).addScaledVector(_cD, q); _cP.copy(_cE); setBoneWorld(up, _cS.sub(_cE), _cF); setBoneWorld(lo, _cP.sub(T), _cF);
  }
  function climbPose(zb, dt, t) {
    const b = zb.bones, d = zb.dims, s = zb.spec, c = zb.cl || (zb.cl = { y: zb.pos.y, top: zb.pos.y + 2, z: 0.36, over: 0 }), h = zb.pos.y - c.y, ph = h / RUNG, sn = Math.sin(ph * Math.PI);
    const k = clamp(1 - (c.top - zb.pos.y) / 0.55, 0, 1), o = k * k * (3 - 2 * k); // 1: the lip is at the waist, the body folds over it
    b[B.root].position.y = d.legLen * (0.80 - 0.10 * o); E(b[B.root], -0.06 + 0.50 * o, sn * 0.10 * (1 - o), sn * 0.09 * (1 - o));
    E(b[B.spine], 0.10 + 0.28 * o, -sn * 0.10, -sn * 0.05); E(b[B.chest], 0.06 + 0.14 * o, -sn * 0.10, 0); E(b[B.neck], -0.38 - 0.30 * o, sn * 0.12, 0); E(b[B.head], -0.28 - 0.18 * o, sn * 0.10 + zb.headYaw * 0.3, s.headTilt * 0.4); E(b[B.jaw], 0.36 + 0.10 * Math.sin(t * 7 + zb.seed), 0, 0);
    if ((zb.lodD || 0) > 42) { E(b[B.lUA], -2.3 + sn * 0.4, 0, 0.2); E(b[B.rUA], -2.3 - sn * 0.4, 0, -0.2); E(b[B.lFA], -0.6, 0, 0); E(b[B.rFA], -0.6, 0, 0); E(b[B.lTh], -0.9 - sn * 0.4, 0, 0.2); E(b[B.rTh], -0.9 + sn * 0.4, 0, -0.2); E(b[B.lSh], 1.3, 0, 0); E(b[B.rSh], 1.3, 0, 0); return; }
    zb.mesh.updateMatrixWorld(true); const cy = Math.cos(zb.yaw), sy = Math.sin(zb.yaw), x0 = zb.mesh.position.x, y0 = zb.mesh.position.y, z0 = zb.mesh.position.z, lip = c.top - 0.08 - y0, sh = d.H * 0.80;
    const at = (x, y, z) => _cT.set(x0 + x * cy + z * sy, y0 + y, z0 - x * sy + z * cy);
    // where along its two rungs a limb is: held for three quarters of the way, then up to the next hold, off the wall
    const hold = (n) => { const f = ((n % 2) + 2) % 2; if (f < 1.5) return [-f * RUNG, 0]; const u = (f - 1.5) / 0.5, e = u * u * (3 - 2 * u); return [(-1.5 + 1.5 * e) * RUNG, Math.sin(u * Math.PI)]; };
    _cF.set(sy, 0, cy);
    for (let i = 0; i < 2; i++) {
      if (i ? s.missingR : s.missingL) { E(b[i ? B.rUA : B.lUA], -1.2 + sn * 0.3, 0, i ? -0.3 : 0.3); E(b[i ? B.rFA : B.lFA], -0.5, 0, 0); continue; }
      const sd = i ? -1 : 1, [y, off] = hold(ph + i); let hy = sh + 0.36 + y, hz = c.z - off * 0.10; if (hy > lip) { hz += Math.min(0.14, (hy - lip) * 0.6) * (1 - off); hy = lip + off * 0.06; }
      if (o > 0) hy = Math.max(hy + (lip - hy) * o, sh - 0.62); at(sd * (Math.abs(b[B.lUA].position.x) + 0.03), hy, hz + 0.10 * o); limbTo(b[i ? B.rUA : B.lUA], b[i ? B.rFA : B.lFA], d.uaL, d.faL, _cT, _cN.set(sd * cy * 0.8 - sy * 0.5, -0.6 + 1.1 * o, -sd * sy * 0.8 - cy * 0.5));
    }
    for (let i = 0; i < 2; i++) { // the foot opposite the hand
      const sd = i ? -1 : 1, [y, off] = hold(ph + 1 - i + 0.25); let fy = 0.42 + y, fz = c.z - 0.06 - off * 0.10; if (o > 0 && i === 0) { fy += (Math.min(lip + 0.10, d.legLen * 0.72) - fy) * o; fz += 0.10 * o; } // one knee comes up onto the top
      at(sd * (Math.abs(b[B.lTh].position.x) + 0.08), fy, fz); limbTo(b[i ? B.rTh : B.lTh], b[i ? B.rSh : B.lSh], d.thighL, d.shinL, _cT, _cN.set(sd * cy * 0.75 + sy, 0.35, -sd * sy * 0.75 + cy)); E(b[i ? B.rF : B.lF], 0.35 - 0.3 * off, 0, 0);
    }
  }
  const _cN = new Z.M.Vector3();
  // remember the pose a body is in now, to blend out of it
  const _bq = new Z.M.Quaternion();
  function snapPose(zb) {
    const sn = zb.poseSnap || (zb.poseSnap = new Float32Array(NB * 4 + 3)), b = zb.bones, r = b[0].position;
    for (let i = 0; i < NB; i++) { const q = b[i].quaternion; sn[i * 4] = q.x; sn[i * 4 + 1] = q.y; sn[i * 4 + 2] = q.z; sn[i * 4 + 3] = q.w; }
    sn[NB * 4] = r.x; sn[NB * 4 + 1] = r.y; sn[NB * 4 + 2] = r.z;
  }
  // what the feet need to know about this zombie (gait.js puts them down)
  const FEET = { dt: 0, phase: 0, cadence: 1, vx: 0, vz: 0, duty: 0.6, lift: 0.06, hipW: 0.1, limpL: 0, limpR: 0, low: 0, yawOut: 0.08, idleSplit: 0, dip: 0, wobble: 0 };
  function plantFeet(zb, dt) {
    const s = zb.spec, c = FEET, d = zb.dims, run = zb.gait || 0, cw = Math.cos(zb.phase), fl = zb.fl;
    const stumbleK = zb.stumbleT > 0 ? Math.sin(clamp(zb.stumbleT / 0.55, 0, 1) * Math.PI) : 0;
    c.dt = dt; c.phase = zb.phase; c.cadence = zb.cadence; c.vx = zb.gvx; c.vz = zb.gvz;
    c.limpL = s.limp > 0 ? Math.min(1, s.limp) : 0; c.limpR = s.limp < 0 ? Math.min(1, -s.limp) : 0;
    c.duty = Z.Gait.dutyFor(zb.gSpd || 0); c.lift = (zb.base.heavy ? 0.075 : 0.045) + run * 0.11 + s.stride * 0.02;
    c.hipW = Math.abs(zb.bones[B.lTh].position.x) * (1.15 - run * 0.45) + stumbleK * 0.05; c.yawOut = 0.1 + s.stride * 0.08;
    c.idleSplit = (s.stride - 0.72) * 0.35; c.wobble = stumbleK * 0.12;
    c.low = d.legLen * (0.05 + run * 0.05) + (zb.base.heavy ? 0.03 : 0);
    c.dip = stumbleK * 0.12 + (c.limpL * Math.max(0, -cw) + c.limpR * Math.max(0, cw)) * 0.05 * clamp(zb.moveK || 0, 0, 1)
      + (fl ? (Math.abs(fl[16]) + Math.abs(fl[20])) * 0.16 + Math.abs(fl[0]) * 0.04 : 0);
    c.land = Z.Self ? Z.Self.theirs : null; Z.Gait.step(zb, c, zb.pos, zb.yaw, zb.bones, B, d);
  }
  // floundering in deep water: tipped forward, clawing at the surface with alternating arms, legs kicking slowly
  function swimPose(zb, dt, moveAmt, t) {
    const b = zb.bones, s = zb.spec;
    zb.phase += dt * (2.6 + clamp(moveAmt, 0, 1) * 2.4) * (zb.base.heavy ? 0.7 : 1);
    const p = zb.phase, sw = Math.sin(p), cw = Math.cos(p), bob = Math.sin(t * 2.3 + zb.seed) * 0.04;
    b[B.root].position.y = zb.dims ? zb.dims.legLen - 0.05 + bob : 0.9;
    E(b[B.root], 0.75 + sw * 0.05, sw * 0.12, 0);
    E(b[B.spine], 0.1, 0, sw * 0.08); E(b[B.chest], 0.05, -sw * 0.1, 0);
    E(b[B.neck], -0.62, 0, 0); E(b[B.head], -0.35 + Math.sin(t * 5 + zb.seed) * 0.06, Math.sin(t * 1.7 + zb.seed) * 0.3, 0);
    E(b[B.jaw], 0.25 + Math.max(0, Math.sin(t * 3 + zb.seed)) * 0.3, 0, 0);
    // arms reach out and drag back through the water in turn
    if (!s.missingL) { E(b[B.lUA], -1.6 - sw * 0.9, 0.2, 0.35 + cw * 0.25); E(b[B.lFA], -0.4 - Math.max(0, cw) * 0.7, 0, 0); E(b[B.lH], 0.2, 0, 0); }
    if (!s.missingR) { E(b[B.rUA], -1.6 + sw * 0.9, -0.2, -0.35 + cw * 0.25); E(b[B.rFA], -0.4 - Math.max(0, -cw) * 0.7, 0, 0); E(b[B.rH], 0.2, 0, 0); }
    E(b[B.lTh], -0.35 + Math.sin(p * 1.4) * 0.35, 0, 0.12); E(b[B.rTh], -0.35 - Math.sin(p * 1.4) * 0.35, 0, -0.12);
    E(b[B.lSh], 0.5 + Math.max(0, Math.cos(p * 1.4)) * 0.4, 0, 0); E(b[B.rSh], 0.5 + Math.max(0, -Math.cos(p * 1.4)) * 0.4, 0, 0);
    E(b[B.lF], 0.4, 0, 0); E(b[B.rF], 0.4, 0, 0);
  }
  // hit reactions: six springy zones (torso, head, arms, legs), each bent away from where the shot came from, and
  // (round 12) the torso and head twist about the spine when the hit is off to one side. They are added on top of
  // whatever the body is doing, the hips are shoved, and the planted feet step to catch it. People use them too.
  const FK = 150, FC = 13, FZ = 6, FN = FZ * 4 + 6; // 6 zones of (bend, tilt, and their speeds), then twist, its speed, head twist, its speed, left and right arm going limp
  ZM.hitReact = (zb, region, part, dir, strength = 1, point = null) => {
    if (!zb || !zb.alive || !dir) return;
    if (zb.rag && point) { // already down: the shot moves the loose body where it struck
      for (const q of zb.rag.pts) { const n = 1 / (1 + q.p.distanceTo(point) * 6); if (n > 0.25) q.o.addScaledVector(dir, -n * 1.6 * strength / 60); }
      return;
    }
    const fl = zb.fl && zb.fl.length === FN ? zb.fl : (zb.fl = new Float32Array(FN));
    const c = Math.cos(zb.yaw), sn = Math.sin(zb.yaw);
    const lx = dir.x * c - dir.z * sn, lz = dir.x * sn + dir.z * c;
    const left = part ? part.charAt(0) === 'l' : false;
    const zone = region === 'head' ? 1 : region === 'arm' ? (left ? 2 : 3) : region === 'leg' ? (left ? 4 : 5) : 0;
    const heavy = zb.base && zb.base.heavy, k = clamp(strength, 0.1, 1.6) * (heavy ? 3.5 : 7);
    fl[zone * 4 + 2] += lz * k; fl[zone * 4 + 3] -= lx * k;
    if (zone !== 0) { fl[2] += lz * k * 0.35; fl[3] -= lx * k * 0.35; }
    // the turning force about the spine: how far off centre it struck, across the shot
    let ox = zone === 2 ? 0.2 : zone === 3 ? -0.2 : 0, oz = 0;
    if (point) { const dx = point.x - zb.pos.x, dz = point.z - zb.pos.z; ox = clamp(dx * c - dz * sn, -0.3, 0.3); oz = clamp(dx * sn + dz * c, -0.3, 0.3); }
    const tw = (oz * lx - ox * lz) * k * 4.5;
    if (zone === 1) fl[26 + 1] += tw * 1.4; else if (zone < 4) fl[24 + 1] += tw;
    if (zone === 2) fl[28] = Math.min(1, fl[28] + 0.5 * strength); if (zone === 3) fl[29] = Math.min(1, fl[29] + 0.5 * strength);
    // and the body is shoved a little; the feet step to keep under it
    if (zb.vel && !(zb.knockdownT > 0)) { const p = clamp(strength, 0, 1.6) * (heavy ? 0.35 : 1.0) * (zone === 0 ? 1 : 0.6); zb.vel.x += dir.x * p; zb.vel.z += dir.z * p; }
  };
  function applyFlinch(zb, dt) {
    const fl = zb.fl, b = zb.bones, n = dt > 1 / 50 ? 2 : 1, h = Math.min(dt, 1 / 20) / n;
    let any = false;
    for (let z = 0; z < FZ; z++) {
      const o = z * 4;
      for (let it = 0; it < n; it++) {
        fl[o + 2] += (-FK * fl[o] - FC * fl[o + 2]) * h; fl[o + 3] += (-FK * fl[o + 1] - FC * fl[o + 3]) * h;
        fl[o] = clamp(fl[o] + fl[o + 2] * h, -0.75, 0.75); fl[o + 1] = clamp(fl[o + 1] + fl[o + 3] * h, -0.75, 0.75);
      }
      if (Math.abs(fl[o]) + Math.abs(fl[o + 1]) + Math.abs(fl[o + 2]) + Math.abs(fl[o + 3]) > 1e-3) any = true;
      else fl[o] = fl[o + 1] = fl[o + 2] = fl[o + 3] = 0;
    }
    for (let o = 24; o < 28; o += 2) {
      for (let it = 0; it < n; it++) { fl[o + 1] += (-110 * fl[o] - 12 * fl[o + 1]) * h; fl[o] = clamp(fl[o] + fl[o + 1] * h, -0.8, 0.8); }
      if (Math.abs(fl[o]) + Math.abs(fl[o + 1]) > 1e-3) any = true; else fl[o] = fl[o + 1] = 0;
    }
    for (let o = 28; o < 30; o++) { fl[o] = Math.max(0, fl[o] - h * n * 1.1); if (fl[o] > 0) any = true; }
    if (!any) return;
    const R = (i) => b[i].rotation, tw = fl[24];
    // a shot arm drops and hangs for a moment before it comes back up
    for (let i = 0; i < 2; i++) {
      const w = fl[28 + i]; if (!w) continue;
      const k = w * w * (3 - 2 * w) * 0.8, u = i ? B.rUA : B.lUA, f = i ? B.rFA : B.lFA, sd = i ? -1 : 1;
      R(u).x += (0.12 - R(u).x) * k; R(u).z += (sd * 0.1 - R(u).z) * k; R(f).x += (-0.18 - R(f).x) * k;
    }
    R(B.spine).x += fl[0] * 0.55; R(B.chest).x += fl[0] * 0.45; R(B.neck).x -= fl[0] * 0.3; R(B.spine).z += fl[1] * 0.5; R(B.chest).z += fl[1] * 0.4;
    R(B.spine).y += tw * 0.5; R(B.chest).y += tw * 0.6; R(B.neck).y += fl[26] * 0.4 - tw * 0.45; R(B.head).y += fl[26] * 0.7 - tw * 0.3;
    R(B.neck).x += fl[4] * 0.5; R(B.head).x += fl[4] * 0.8; R(B.head).z += fl[5] * 0.6; R(B.neck).z += fl[5] * 0.3;
    // the arms lag behind a chest that is thrown about
    const lag = clamp((Math.abs(fl[2]) + Math.abs(fl[25])) * 0.03, 0, 0.35);
    R(B.lUA).x += fl[8] * 1.2 - fl[2] * 0.03; R(B.lUA).z += fl[9] * 0.8 + lag; R(B.lFA).x += fl[8] * 0.6;
    R(B.rUA).x += fl[12] * 1.2 - fl[2] * 0.03; R(B.rUA).z += fl[13] * 0.8 - lag; R(B.rFA).x += fl[12] * 0.6;
    R(B.lTh).x += fl[16] * 0.8; R(B.lSh).x += Math.abs(fl[16]) * 1.0; R(B.rTh).x += fl[20] * 0.8; R(B.rSh).x += Math.abs(fl[20]) * 1.0;
    if (zb.poseMode === 0) b[B.root].position.y -= (Math.abs(fl[16]) + Math.abs(fl[20])) * 0.06 + Math.abs(fl[0]) * 0.03;
  }
  ZM.applyFlinch = applyFlinch;

  // ---- getting up (round 12): from the back or from the front, whichever way it came to rest. Each row is a moment
  // (0 to 1) and the bend of: hips, spine, chest, neck, head, left hip, left knee, right hip, right knee,
  // left arm (swing, out), left elbow, right arm (swing, out), right elbow.
  const UP_BACK = [ // sit up on the hands, draw the feet in, push off
    [0.00, -1.50, 0.05, 0.05, 0.20, 0.10, -0.15, 0.35, -0.05, 0.20, -0.20, 0.50, -0.30, -0.30, -0.50, -0.30],
    [0.33, -1.00, 0.45, 0.35, 0.10, 0.10, -1.10, 1.60, -0.40, 0.70, 0.05, 0.45, -0.15, 0.10, -0.40, -0.20],
    [0.54, -0.20, 0.55, 0.40, -0.30, -0.20, -1.85, 2.10, -1.20, 2.10, -0.50, 0.30, -0.50, 0.30, -0.50, -0.40],
    [0.78, 0.35, 0.50, 0.30, -0.50, -0.30, -1.45, 1.65, -0.95, 1.60, -0.60, 0.20, -0.50, -0.35, -0.25, -0.50],
    [1.00, 0.06, 0.15, 0.10, -0.10, -0.05, -0.30, 0.45, -0.15, 0.40, -0.20, 0.12, -0.30, -0.20, -0.12, -0.30]];
  const UP_FRONT = [ // push up on the arms, one foot under, then the other
    [0.00, 1.50, -0.05, -0.10, -0.30, -0.20, 0.00, 0.15, 0.05, 0.30, -2.30, 0.50, -1.20, -2.10, -0.50, -1.30],
    [0.30, 1.15, -0.20, -0.15, -0.50, -0.40, 0.10, 0.50, -0.10, 0.80, -1.35, 0.20, -0.25, -1.35, -0.20, -0.25],
    [0.56, 1.00, 0.10, 0.10, -0.70, -0.40, -1.90, 1.90, -0.90, 1.50, -1.20, 0.15, -0.15, -1.20, -0.15, -0.15],
    [0.80, 0.55, 0.30, 0.20, -0.60, -0.30, -1.45, 1.60, -0.35, 1.05, -0.70, 0.20, -0.50, -0.30, -0.30, -0.50],
    [1.00, 0.06, 0.15, 0.10, -0.10, -0.05, -0.30, 0.45, -0.15, 0.40, -0.20, 0.12, -0.30, -0.20, -0.12, -0.30]];
  const _k = new Float32Array(16), GETUP = 1.3;
  const REST = [[B.root, 0.12], [B.neck, 0.11], [B.head, 0.10], [B.lSh, 0.06], [B.rSh, 0.06], [B.lF, 0.075], [B.rF, 0.075], [B.lH, 0.04], [B.rH, 0.04], [B.lFA, 0.05], [B.rFA, 0.05]];
  function getupPose(zb, u, t) {
    const T = zb.upFront ? UP_FRONT : UP_BACK, b = zb.bones;
    let i = 1; while (i < T.length - 1 && u > T[i][0]) i++;
    const A = T[i - 1], C = T[i], w0 = clamp((u - A[0]) / (C[0] - A[0]), 0, 1), w = w0 * w0 * (3 - 2 * w0);
    for (let k = 1; k < 16; k++) _k[k] = A[k] + (C[k] - A[k]) * w;
    const mir = zb.seed & 1, L = mir ? 3 : 0; // half of them lead with the other leg and arm
    // lying on a slope, the whole body lies along it
    const sn = Math.sin(zb.yaw) * 0.6, cs = Math.cos(zb.yaw) * 0.6, X = zb.mesh.position.x, Z0 = zb.mesh.position.z, sl = Math.atan((upGround(zb, X + sn, Z0 + cs) - upGround(zb, X - sn, Z0 - cs)) / 1.2) * clamp(Math.abs(_k[1]) / 1.2, 0, 1);
    E(b[B.root], _k[1] - sl, 0, Math.sin(Math.PI * Math.min(1, u * 1.2)) * (mir ? -0.1 : 0.1));
    E(b[B.spine], _k[2], 0, 0); E(b[B.chest], _k[3], 0, 0); E(b[B.neck], _k[4], 0, 0);
    E(b[B.head], _k[5], (zb.headYaw || 0) * 0.5 * u, Math.sin(t * 5 + zb.seed) * 0.05);
    const lT = mir ? 8 : 6, rT = mir ? 6 : 8;
    E(b[B.lTh], _k[lT], 0, 0.1 * (1 - u)); E(b[B.lSh], _k[lT + 1], 0, 0); E(b[B.rTh], _k[rT], 0, -0.1 * (1 - u)); E(b[B.rSh], _k[rT + 1], 0, 0);
    const lA = 10 + L, rA = 13 - L;
    E(b[B.lUA], _k[lA], 0, Math.abs(_k[lA + 1])); E(b[B.lFA], _k[lA + 2], 0, 0); E(b[B.rUA], _k[rA], 0, -Math.abs(_k[rA + 1])); E(b[B.rFA], _k[rA + 2], 0, 0);
    // soles flat once they carry weight, pointed while lying
    const flat = clamp((u - 0.25) / 0.2, 0, 1), lie = zb.upFront ? 0.9 : 0.35;
    E(b[B.lF], lerp(lie, clamp(-(_k[1] + _k[lT] + _k[lT + 1]), -0.7, 0.9), flat), 0, 0); E(b[B.rF], lerp(lie, clamp(-(_k[1] + _k[rT] + _k[rT + 1]), -0.7, 0.9), flat), 0, 0);
    E(b[B.lH], 0.15, 0, 0); E(b[B.rH], 0.15, 0, 0); E(b[B.jaw], 0.32, 0, 0);
    // rest on whatever is lowest: hips, back, hands, knees or feet, so it never floats or sinks
    b[B.root].position.set(0, 0, 0); zb.mesh.updateMatrixWorld(true);
    let up = 0.1; for (const [bi, r] of REST) { const y = b[bi].matrixWorld.elements[13] - zb.mesh.position.y; if (r - y > up) up = r - y; }
    b[B.root].position.y = up;
  }
  // Polish: four ways to come at you, each with a wind-up you can read, a blow that lands when it hurts (ATK_HIT of the
  // way through) and a slower way back: a rake with either hand, both hands down, and a grab with the teeth behind it.
  // k: how far through. Gives a (drawn back) and h (gone through), both 0 to 1, easing between them.
  const ATK_DUR = 0.55, ATK_HIT = 0.45, ez = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const AK = { kind: 0, a: 0, h: 0 }, ARM8 = new Float32Array(8);
  function attackPhase(zb) {
    AK.a = AK.h = 0; if (!(zb.attackT > 0)) { zb.atkSeen = 0; zb.mv = null; return AK; } if (zb.mv) { const p = Z.Attacks.phase(zb); AK.a = p.a; AK.h = p.h; AK.kind = /bite|hug/.test(zb.mv.motion) ? 3 : zb.mv.two ? 2 : p.side > 0 ? 0 : 1; return AK; }
    if (!zb.atkSeen || zb.attackT > zb.atkSeen + 0.02) { // a new one: not the same as last time, and never with an arm that is gone
      zb.atkDur = Math.max(ATK_DUR, zb.attackT); const s = zb.spec, w = zb.base.heavy ? [1, 1, 2.4, 0] : zb.type === 'runner' || zb.type === 'stalker' ? [1, 1, 0.3, 1.2] : [1, 1, 0.6, 0.9]; if (s.missingR) w[0] = w[2] = 0; if (s.missingL) w[1] = w[2] = 0; if (zb.atkKind != null) w[zb.atkKind] *= 0.35;
      let q = Math.random() * (w[0] + w[1] + w[2] + w[3]), i = 0; while (i < 3 && (q -= w[i]) > 0) i++; zb.atkKind = s.missingL && s.missingR ? 3 : i;
    }
    zb.atkSeen = zb.attackT; const k = 1 - zb.attackT / zb.atkDur, top = 0.2; AK.kind = zb.atkKind;
    if (k < top) AK.a = ez(k / top); else { AK.a = 1 - ez((k - top) / (ATK_HIT - top)); const u = clamp((k - top) / (ATK_HIT - top), 0, 1); AK.h = u < 1 ? u * u * (2.2 - 1.2 * u) : 1 - ez((k - ATK_HIT - 0.08) / (0.92 - ATK_HIT)); }
    return AK;
  }
  // the fingers of the dead: they curl and twitch by themselves, spread as they reach for you and close with the blow
  const _cp = new Float32Array(20), REACH = Z.Hands && Z.Hands.pose([0.12, -0.10, 0.62, 0.50], [0.02, -0.14, 0.70, 0.55], [-0.10, -0.08, 0.68, 0.52], [-0.24, 0.0, 0.60, 0.45], [-0.10, -0.15, 0.30, 0.45]), CLENCH = Z.Hands && Z.Hands.pose([0, 0.95, 1.30, 0.80], [0, 1.0, 1.38, 0.85], [0, 1.05, 1.35, 0.82], [0.02, 1.05, 1.25, 0.80], [0.60, 0.30, 0.55, 0.70]);
  function clawHands(zb, dt, t) {
    const F = zb.fingers; if (!F || F.near === false) return; const HD = Z.Hands, P = HD.POSES, hunt = zb.state === 'chase' ? 1 : zb.state === 'investigate' ? 0.4 : 0, on = zb.attackT > 0;
    for (let i = 0; i < 2; i++) {
      const mine = on && (AK.kind >= 2 || AK.kind === (i ? 0 : 1)), sd = zb.seed * 1.7 + i * 2.3; HD.mix(_cp, P.claw, REACH, mine ? Math.max(hunt * 0.6, AK.a) : hunt * 0.6); if (mine && AK.h > 0) HD.mix(_cp, _cp, CLENCH, AK.h);
      for (let f = 0; f < 5; f++) { const w = Math.sin(t * (0.9 + f * 0.17) + sd + f * 1.9) * 0.16, tw = Math.max(0, Math.sin(t * 2.3 + sd * 3 + f * 2.6) - 0.93) * 6; _cp[f * 4 + 1] += w * 0.8; _cp[f * 4 + 2] += w + tw; _cp[f * 4 + 3] += w * 0.5 + tw * 0.4; }
      HD.ease(F.hands[i].pose, _cp, 1 - Math.exp(-dt * (mine ? 28 : 7)));
    }
  }
  function animatePose(zb, dt, moveAmt, t) {
    const s = zb.spec, b = zb.bones, d = zb.dims, ik = zb.ik;
    // gait: one smooth value from shamble (0) to run (1), and a smoothed speed so starts and stops ease in
    const runType = zb.type === 'runner' || zb.type === 'stalker' || zb.type === 'boss';
    const mRaw = clamp(moveAmt, 0, 1.6);
    zb.moveK = zb.moveK == null ? mRaw : zb.moveK + (mRaw - zb.moveK) * Math.min(1, dt * 6);
    const gaitT = zb.lungeT > 0 ? 1 : runType ? clamp((zb.moveK - 0.25) / 0.5, 0, 1) : clamp((zb.moveK - 1.0) / 0.35, 0, 1) * 0.5;
    zb.gait = zb.gait == null ? gaitT : zb.gait + (gaitT - zb.gait) * Math.min(1, dt * 3.5);
    const run = zb.gait;
    const frantic = zb.lungeT > 0 ? 1.45 : zb.evadeT > 0 ? 1.25 : zb.stumbleT > 0 ? 1.35 : 1.0;
    const cyc = (4.8 + 4.0 * run) * (0.6 + Math.min(1.2, zb.moveK) * 0.5) * (zb.base.heavy ? 0.72 : 1);
    // round 12: the step rate follows how fast the body really moves over the ground, so planted feet don't slide.
    // A foot is planted for half a cycle (pi of phase) while the body passes over it by one step length.
    Z.Gait.track(zb, zb.pos, zb._at == null ? 0 : t - zb._at > 0.25 ? 0 : t - zb._at); zb._at = t;
    const m0 = clamp(zb.moveK, 0, 1);
    // turning on the spot takes small shuffling steps
    const turnStep = clamp(Math.abs(zb.turnK || 0) * 0.07, 0, 0.22) * (1 - m0);
    zb.stepLen = Z.Gait.stepFor(zb.gSpd, d.legLen, clamp(0.55 + s.stride * 0.62, 0.8, 1.2) * (zb.stumbleT > 0 ? 0.72 : 1));
    zb.strideNow = Math.asin(Math.min(0.9, zb.stepLen / (2 * d.legLen))) * clamp(zb.gSpd / 0.4, 0, 1) * m0 + turnStep; // the leg's swing, far away
    const oldRate = 1.2 + (cyc - 1.2) * clamp(zb.moveK / 0.1, 0, 1);
    const matched = clamp(Math.PI * (zb.gSpd || 0) / zb.stepLen, 1.2, 18) + turnStep * 14;
    const wMatch = s.legless ? 0 : clamp((zb.gSpd || 0) / 0.35, 0, 1);
    zb.cadence = frantic * (oldRate + (matched - oldRate) * Math.max(wMatch, turnStep > 0.02 ? 1 : 0));
    zb.phase += dt * zb.cadence;
    const p = zb.phase, sw = Math.sin(p), cw = Math.cos(p), m = Math.max(m0, turnStep * 2.5);
    const turnLean = clamp(zb.turnK || 0, -4, 4) * 0.045 * (0.4 + m);
    const jerk = s.jerk * Math.sin(t * 13 + zb.seed) * Math.sin(t * 7.1) * 0.12;
    const stag = zb.stagger;
    const hx = zb.hitDir.x, hz = zb.hitDir.z;
    const missingArmBias = (s.missingL ? 0.14 : 0) - (s.missingR ? 0.14 : 0);

    // 1A. Physical Knockback Knockdown Pose (sprawled flat on terrain/rubble!)
    if (zb.knockdownT > 0) {
      b[B.root].position.y = 0.18;
      E(b[B.root], -1.48, 0, 0.18 * Math.sin(zb.seed));
      E(b[B.spine], 0.18, 0, 0.12); E(b[B.chest], 0.12, 0, -0.08);
      E(b[B.neck], 0.35, 0, 0); E(b[B.head], 0.22, Math.sin(t * 6) * 0.18, 0.18);
      E(b[B.lTh], 0.15, 0, 0.25); E(b[B.rTh], -0.25, 0, -0.22);
      E(b[B.lSh], 0.45, 0, 0); E(b[B.rSh], 0.72, 0, 0);
      E(b[B.lUA], -0.45, 0, 0.75); E(b[B.rUA], -0.65, 0, -0.82);
      E(b[B.lFA], -0.45, 0, 0); E(b[B.rFA], -0.55, 0, 0);
      E(b[B.jaw], 0.42, 0, 0);
      return;
    }

    // 1B. Realistic 2-Stage Ground Push-Up Recovery (hands brace against ground -> knees tuck -> chest rises!)
    if (zb.getupT > 0) {
      getupPose(zb, clamp((1 - zb.getupT / GETUP - 0.08) / 0.92, 0, 1), t);
      return;
    }

    // 1C. Stalker Ceiling / Rafter Ambush Cling Pose (4 limbs splayed conforming to ceiling/rafters!)
    if (zb.perched) {
      b[B.root].position.y = 0.08;
      E(b[B.root], Math.PI * 0.85, 0, 0);
      E(b[B.spine], 0.32, 0, 0); E(b[B.chest], 0.25, 0, 0);
      E(b[B.neck], -0.75, 0, 0); E(b[B.head], -0.45, clamp(zb.headYaw, -1.0, 1.0), 0);
      E(b[B.lTh], -1.35, 0, 0.55); E(b[B.rTh], -1.35, 0, -0.55);
      E(b[B.lSh], 1.75, 0, 0); E(b[B.rSh], 1.75, 0, 0);
      E(b[B.lUA], -1.55, 0, 0.52); E(b[B.rUA], -1.55, 0, -0.52);
      E(b[B.lFA], -1.15, 0, 0); E(b[B.rFA], -1.15, 0, 0);
      E(b[B.jaw], 0.18, 0, 0);
      return;
    }

    // 1D. up a wall you built: hands and feet take hold in turn, stay put while the body rises past them, then haul it over
    if (zb.climbing) { climbPose(zb, dt, t); return; }

    // 1E. Dormant / Feeding Crouch Ambush Posture
    if (zb.state === 'dormant') {
      b[B.root].position.y = d.legLen * 0.52;
      E(b[B.root], 0.25, 0, 0);
      E(b[B.lTh], -1.25, 0, 0.14); E(b[B.rTh], -1.18, 0, -0.14);
      E(b[B.lSh], 1.75, 0, 0); E(b[B.rSh], 1.65, 0, 0);
      E(b[B.lF], -0.45, 0, 0); E(b[B.rF], -0.45, 0, 0);
      E(b[B.spine], 0.72 + Math.sin(t * 2.1 + zb.seed) * 0.05, 0, 0);
      E(b[B.chest], 0.45, 0, 0);
      E(b[B.neck], -0.45, 0, 0);
      E(b[B.head], -0.25 + Math.sin(t * 3.5 + zb.seed) * 0.06, zb.headYaw, s.headTilt * 0.6);
      E(b[B.lUA], -0.9 + Math.sin(t * 2.8) * 0.12, 0.15, 0.12); E(b[B.rUA], -0.85 - Math.sin(t * 2.8) * 0.12, -0.15, -0.12);
      E(b[B.lFA], -0.7, 0, 0); E(b[B.rFA], -0.7, 0, 0);
      E(b[B.jaw], 0.22 + Math.max(0, Math.sin(t * 4.5 + zb.seed)) * 0.25, 0, 0);
      return;
    }

    if (s.legless) {
      // Crawler: desperate terrain-conforming arm-dragging pull
      E(b[B.root], 1.25 - ik.slopePitch * 0.6, 0, ik.slopeRoll * 0.5);
      b[B.root].position.y = 0.22 + Math.abs(sw) * 0.04;
      E(b[B.spine], -0.25, 0, sw * 0.14); E(b[B.chest], -0.2, 0, 0); E(b[B.neck], -0.6, 0, 0);
      E(b[B.head], -0.3 + s.headTilt * 0.3, zb.headYaw * 0.7, s.headTilt);
      const A = attackPhase(zb), rt = A.kind !== 1 ? 1 : 0, lt = 1 - rt; // on the ground: one arm swings up and claws down while the other props it up
      E(b[B.lUA], -2.2 + sw * 0.75 * m - lt * (0.85 * A.a - 0.75 * A.h), 0, 0.35 + lt * 0.4 * A.a); E(b[B.lFA], -0.6 - Math.max(0, cw) * 0.85 * m - lt * 0.6 * A.a, 0, 0);
      E(b[B.rUA], -2.2 - sw * 0.75 * m - rt * (0.85 * A.a - 0.75 * A.h), 0, -0.35 - rt * 0.4 * A.a); E(b[B.rFA], -0.6 - Math.max(0, -cw) * 0.85 * m - rt * 0.6 * A.a, 0, 0);
      b[B.chest].rotation.x -= 0.32 * A.a - 0.1 * A.h; b[B.neck].rotation.x -= 0.15 * A.a; if (zb.mv) { const m2 = zb.mv; if (A.kind >= 2) { const k = A.kind === 3 ? 0.5 : 1; b[B.lUA].rotation.x -= (0.85 * A.a - 0.75 * A.h) * k * 0.9; b[B.rUA].rotation.x -= (0.85 * A.a - 0.75 * A.h) * k * 0.1; b[B.chest].rotation.x -= 0.25 * A.a; if (A.kind === 3) { b[B.neck].rotation.x += 0.45 * A.h - 0.2 * A.a; b[B.head].rotation.x += 0.2 * A.h; } } void m2; }
      E(b[B.lTh], 0.2, 0, 0.2); E(b[B.rTh], 0.2, 0, -0.2);
    } else {
      // 1F. Active Ragdoll Balance + Terrain-Conforming 2-Bone Foot IK + Limb-Damage Limp + Momentum Stumble!
      const stride = zb.strideNow; // round 12: matched to the step rate above
      const limpL = s.limp > 0 ? s.limp : 0, limpR = s.limp < 0 ? -s.limp : 0;
      // 2-Bone IK flexion lifts the uphill foot and plants the downhill foot cleanly on uneven rubble/slopes/stairs!
      const lLift = clamp(ik.lDelta + ik.pelvisDrop, 0, 0.42);
      const rLift = clamp(ik.rDelta + ik.pelvisDrop, 0, 0.42);
      const lIkHip = -lLift * 1.45, lIkKnee = lLift * 2.45;
      const rIkHip = -rLift * 1.45, rIkKnee = rLift * 2.45;
      const stumbleK = zb.stumbleT > 0 ? Math.sin(clamp(zb.stumbleT / 0.55, 0, 1) * Math.PI) : 0;

      const lsw = sw * stride * (1 - limpL * 0.58), rsw = -sw * stride * (1 - limpR * 0.58);
      E(b[B.lTh], -lsw - 0.05 + lIkHip + stag * 0.22 - stumbleK * 0.35, 0, 0.04 + limpL * 0.18 + stumbleK * 0.14);
      E(b[B.rTh], -rsw - 0.05 + rIkHip + stag * 0.22 + stumbleK * 0.25, 0, -0.04 - limpR * 0.18 - stumbleK * 0.14);
      E(b[B.lSh], Math.max(0, cw) * stride * 1.42 + 0.08 + lIkKnee + limpL * 0.34 + stumbleK * 0.45, 0, 0);
      E(b[B.rSh], Math.max(0, -cw) * stride * 1.42 + 0.08 + rIkKnee + limpR * 0.34, 0, 0);
      E(b[B.lF], -0.1 + lsw * 0.3 - ik.slopePitch * 0.7, 0, -ik.slopeRoll * 0.5);
      E(b[B.rF], -0.1 + rsw * 0.3 - ik.slopePitch * 0.7, 0, -ik.slopeRoll * 0.5);

      const bob = Math.abs(cw) * 0.055 * m * (1 + 0.6 * run) + Math.abs(s.limp) * Math.max(0, sw) * 0.055 + stumbleK * 0.14;
      b[B.root].position.y = d.legLen - 0.03 - bob - ik.pelvisDrop + (zb.base.heavy ? -0.03 : 0);

      // Readable Biological Posture Telegraphs (Howl/Shriek, Spitter Throat-Retch, Juggernaut Windup, Investigate Alert!)
      const howlK = zb.howlT > 0 ? Math.sin(clamp(zb.howlT / 1.25, 0, 1) * Math.PI) : 0;
      const spitK = zb.spitT > 0 ? Math.sin(clamp(zb.spitT / 0.85, 0, 1) * Math.PI) : 0;
      const hurlK = zb.hurlT > 0 ? Math.sin(clamp(zb.hurlT / 0.85, 0, 1) * Math.PI) : 0;
      const alertSnap = zb.alertT > 0 ? Math.sin(clamp(zb.alertT / 0.55, 0, 1) * Math.PI) : 0;
      const lungeK = zb.lungeT > 0 ? clamp(zb.lungeT / 0.45, 0, 1) : 0;
      const evadeLean = zb.evadeT > 0 ? zb.flankSide * 0.26 : 0;
      const comLean = clamp(ik.slopePitch * 0.45, -0.25, 0.32); // uphill lean forward / downhill lean back!
      const lean = s.lean + comLean + 0.28 * m * run + lungeK * 0.42 + stumbleK * 0.52 + spitK * 0.40 - howlK * 0.58 - hurlK * 0.38 + stag * -0.6;

      E(b[B.root], lungeK * 0.15 + stumbleK * 0.22, sw * 0.12 * m, s.limp * 0.09 + cw * 0.04 * m + evadeLean + ik.slopeRoll * 0.32 + missingArmBias * 0.35 + turnLean);
      E(b[B.spine], lean * 0.55 + jerk - hz * stag * 0.35, -sw * 0.16 * m + missingArmBias, -s.limp * 0.10 + hx * stag * 0.45 + evadeLean * 0.5);
      E(b[B.chest], lean * 0.45 - stag * 0.28 - howlK * 0.24 - alertSnap * 0.18, -sw * 0.1 * m + zb.headYaw * 0.18, jerk * 0.5 + hx * stag * 0.25);
      E(b[B.neck], -lean * 0.6 + s.headLoll * 0.5 - stag * 0.35 - howlK * 0.52 - spitK * 0.35, zb.headYaw * 0.35, 0);
      // Spitter throat-swell visual telegraph right before vomiting corrosive bile!
      if (zb.type === 'spitter') {
        const swell = 1 + spitK * 0.62;
        b[B.neck].scale.set(swell, 1 + spitK * 0.2, swell);
      }
      // Directional head-tracking + searching/investigating scan sweep
      const searchScan = (zb.state === 'search' || zb.state === 'investigate') ? Math.sin(t * 2.5 + zb.seed) * (zb.state === 'search' ? 0.78 : 0.35) : 0;
      E(b[B.head], -lean * 0.35 - howlK * 0.38 + Math.sin(t * 1.3 + zb.seed) * 0.08 + s.headLoll * 0.3,
        clamp(zb.headYaw * 0.68 + searchScan + Math.sin(t * 0.7 + zb.seed) * 0.12, -1.12, 1.12),
        s.headTilt + alertSnap * 0.22 + Math.sin(t * 2.1) * 0.05);

      // Arms: reaching on chase/lunge, spread wide on shriek/stumble balance, overhead heave on Juggernaut rubble hurl!
      const up = s.armsUp * (zb.state === 'chase' ? 1 : zb.state === 'investigate' ? 0.62 : 0.30) + 0.25 * run + lungeK * 0.85 + hurlK * 1.45;
      const A = attackPhase(zb), a = A.a, h = A.h, q = 1 - Math.max(a, h), K = A.kind, R = K === 0 ? 1 : K === 1 ? -1 : 0; // R: the raking side, right 1, left -1
      const free = s.armAsym * 0.3, wide = howlK * 0.58 + stumbleK * 0.78 + lungeK * 0.22;
      let lx = -up - sw * 0.25 * m * (1 - up * 0.5) + free + howlK * 0.45, rx = -up + sw * 0.25 * m * (1 - up * 0.5) - free + howlK * 0.45, lz = 0.12 + wide, rz = -0.12 - wide, lf = -0.25 - up * 0.2 + Math.sin(t * 3 + 1) * 0.08, rf = -0.3 - up * 0.2 + Math.sin(t * 3.4) * 0.08, ly = 0.1, ry = -0.1;
      if (zb.mv) { const L = ARM8; L[0] = lx; L[1] = ly; L[2] = lz; L[3] = lf; L[4] = rx; L[5] = ry; L[6] = rz; L[7] = rf; Z.Attacks.arms(zb, L); lx = L[0]; ly = L[1]; lz = L[2]; lf = L[3]; rx = L[4]; ry = L[5]; rz = L[6]; rf = L[7]; Z.Attacks.body(zb, b, B, m); }
      else if (a > 0 || h > 0) {
        if (R) { // one arm goes up and out behind the shoulder, then rakes down across; the other reaches to hold on
          const X = (x) => x * q - 2.15 * a - 1.50 * h, F = (f) => f * q - 1.25 * a - 0.35 * h;
          if (R > 0) { rx = X(rx); rz = rz * q - 1.0 * a + 0.55 * h; rf = F(rf); lx = lx * q - 0.9 * a - 1.05 * h; lf = lf * q - 0.7 * a - 1.1 * h; } else { lx = X(lx); lz = lz * q + 1.0 * a - 0.55 * h; lf = F(lf); rx = rx * q - 0.9 * a - 1.05 * h; rf = rf * q - 0.7 * a - 1.1 * h; }
        } else if (K === 2) { lx = lx * q - 2.75 * a - 1.42 * h; rx = rx * q - 2.85 * a - 1.36 * h; lz = lz * q + 0.30 * a - 0.12 * h; rz = rz * q - 0.30 * a + 0.12 * h; lf = lf * q - 0.95 * a - 0.18 * h; rf = rf * q - 0.95 * a - 0.18 * h; }
        else { lx = lx * q - 1.25 * a - 1.5 * h; rx = rx * q - 1.25 * a - 1.5 * h; lz = lz * q + 0.75 * a + 0.05 * h; rz = rz * q - 0.75 * a - 0.05 * h; lf = lf * q - 0.5 * a - 1.0 * h; rf = rf * q - 0.5 * a - 1.0 * h; ly = 0.1 + 0.3 * h; ry = -ly; } // open arms, then they close and the face comes in
        // the whole body does it: the shoulders wind up and unwind, the back arches and folds, the head drives in behind
        const tw = R * (-0.34 * a + 0.42 * h), fold = K === 2 ? -0.32 * a + 0.46 * h : K === 3 ? -0.16 * a + 0.36 * h : -0.12 * a + 0.24 * h;
        b[B.spine].rotation.x += fold * 0.55; b[B.spine].rotation.y += tw * 0.5; b[B.chest].rotation.x += fold * 0.45; b[B.chest].rotation.y += tw * 0.75; b[B.neck].rotation.x += -fold * 0.5 + (K === 3 ? -0.18 * a + 0.34 * h : 0); b[B.head].rotation.x += K === 3 ? -0.30 * a + 0.12 * h : -fold * 0.2; b[B.head].rotation.y -= tw * 0.8;
        // and the weight goes onto the front foot
        if (!(m > 0.35)) { const st = (R < 0 ? -1 : 1), g = 0.30 * h - 0.10 * a; b[st > 0 ? B.lTh : B.rTh].rotation.x -= g * 1.25; b[st > 0 ? B.lSh : B.rSh].rotation.x += g * 1.35; b[st > 0 ? B.rTh : B.lTh].rotation.x += g * 0.7; b[B.root].position.y -= 0.07 * h; }
      }
      E(b[B.lUA], lx, ly, lz); E(b[B.rUA], rx, ry, rz);
      E(b[B.lFA], lf, 0, 0); E(b[B.rFA], rf, 0, 0);
      // loose wrists that hang and sway, cock back with the wind-up and snap down with the blow
      const on = zb.attackT > 0 ? 1 : 0, wl = AK.kind === 0 ? 0.25 : 1, wr = AK.kind === 1 ? 0.25 : 1, sway = Math.sin(t * 1.3 + zb.seed) * 0.10; const bend = -0.75 * AK.a + 0.35 * AK.h;
      E(b[B.lH], 0.22 + sway + bend * wl * on, 0, 0.06); E(b[B.rH], 0.22 - sway * 0.8 + bend * wr * on, 0, -0.06);
    }
    clawHands(zb, dt, t);
    E(b[B.jaw], s.jawOpen + Math.max(0, Math.sin(t * 5 + zb.seed)) * 0.22 + 0.62 * (AK.kind === 3 ? AK.a + AK.h * 0.25 : Math.max(AK.a, AK.h)) * (zb.attackT > 0 ? 1 : 0) + (zb.howlT > 0 ? 0.78 : 0) + (zb.spitT > 0 ? 0.65 : 0) + (zb.lungeT > 0 ? 0.45 : 0), 0, 0);
  }

  // ---------------------------------------------------------------- per-frame update (All 4 realistic Systems!)
  const steer = new Z.M.Vector3(), tmp = new Z.M.Vector3(), tmp2 = new Z.M.Vector3(), pFwd = new Z.M.Vector3(), zEye = new Z.M.Vector3(), rayDir = new Z.M.Vector3();
  ZM.update = (dt, P, t, game) => {
    const W = Z.World;
    PACK.alertPulse = Math.max(0, PACK.alertPulse - dt * 0.5);
    PACK.screamerCd = Math.max(0, PACK.screamerCd - dt);
    const day = W.dayness || 0;
    const pSin = Math.sin(P.yaw), pCos = Math.cos(P.yaw);
    pFwd.set(-pSin, 0, -pCos).normalize();
    // Track player ground velocity smoothly for Layer-2 cover-break target prediction!
    if (!_pVelInit) { _pPrev.copy(P.pos); _pVel.set(0, 0, 0); _pVelInit = true; }
    else if (dt > 1e-4) {
      const iv = 1 / dt;
      _pVel.x = damp(_pVel.x, clamp((P.pos.x - _pPrev.x) * iv, -14, 14), 8, dt);
      _pVel.z = damp(_pVel.z, clamp((P.pos.z - _pPrev.z) * iv, -14, 14), 8, dt);
      _pPrev.copy(P.pos);
    }
    const activeVeh = Z.Vehicles && Z.Vehicles.active;
    const lightOn = !!(game && game.flashlight) || !!(activeVeh && activeVeh.lights);
    const bigEvent = !!(game && game.run && game.run.event && (game.run.event.type === 'bloodmoon' || game.run.event.type === 'siege'));
    // Round 6: tall grass and bushes hide you (crouching hides you much better); noise gives you away
    let pCover = 0;
    if (!activeVeh && W.coverAt && Math.abs(P.pos.y - W.groundAt(P.pos.x, P.pos.z, P.pos.y + 0.5)) < 0.6) {
      pCover = W.coverAt(P.pos.x, P.pos.z) * (1 - clamp(((game && game.noise) || 0) * 2.2, 0, 1));
    }
    const pHidden = P.crouch > 0.5 && !lightOn;
    const ringOpen = !activeVeh && !(Z.Under && Z.Under.inside) && !W.buildingAt(P.pos.x, P.pos.z);   // packs only fan out around you in the open
    const pMove = Math.hypot(_pVel.x, _pVel.z);
    // pushing through the leaves is easier to spot than sitting still in them
    const coverK = pCover * (pHidden ? 0.75 : 0.35) * (1 - 0.45 * clamp((pMove - 0.6) / 5, 0, 1));
    ZM.playerCover = pCover; ZM.playerConceal = coverK;

    // Spatial separation & pack density grid
    sepGrid.clear();
    let spotters = 0;
    for (const zb of ZM.list) {
      if (!zb.alive) continue;
      if ((zb.role === 'spotter' || zb.type === 'screamer') && zb.state === 'chase') spotters++;
      const k = Math.floor(zb.pos.x / 2) * 7919 + Math.floor(zb.pos.z / 2);
      let a = sepGrid.get(k); if (!a) sepGrid.set(k, (a = [])); a.push(zb);
    }
    PACK.spottersActive = spotters;

    // Round 6: packs surround you. Every half second, three or more zombies chasing you in the open
    // are given evenly spread places on a ring around you, in the order they already stand, so they
    // fan out and come at you from every side instead of queueing up in one line.
    ringT -= dt; ringAge += dt;
    if (ringT <= 0) { ringT = 0.5; placeRing(P, ringOpen && pMove < 4.6); }

    for (let idx = ZM.list.length - 1; idx >= 0; idx--) {
      const zb = ZM.list[idx];
      if (!zb.alive) continue;
      zb.flash = Math.max(0, zb.flash - dt * 6);
      zb.alertT = Math.max(0, zb.alertT - dt);
      zb.howlT = Math.max(0, zb.howlT - dt);
      zb.howlCd = Math.max(0, zb.howlCd - dt);
      zb.spitT = Math.max(0, zb.spitT - dt);
      zb.spitCd = Math.max(0, zb.spitCd - dt);
      zb.hurlT = Math.max(0, zb.hurlT - dt);
      zb.hurlCd = Math.max(0, zb.hurlCd - dt);
      zb.slamCd = Math.max(0, (zb.slamCd || 0) - dt);
      zb.lungeT = Math.max(0, zb.lungeT - dt);
      zb.lungeCd = Math.max(0, zb.lungeCd - dt);
      zb.evadeT = Math.max(0, zb.evadeT - dt);
      zb.evadeCd = Math.max(0, zb.evadeCd - dt);
      zb.stumbleT = Math.max(0, zb.stumbleT - dt);
      zb.wallBashCd = Math.max(0, zb.wallBashCd - dt);
      zb.lookT = Math.max(0, zb.lookT - dt);
      zb.wasClimb = zb.climbing; zb.climbing = false;

      // Subtle grounded biological visual cues (blood-flush on scream/rage, sickly olive pulse on Spitter charge, fire glow)
      const screamFlush = zb.howlT > 0 ? 0.22 : 0;
      const spitGlow = zb.spitT > 0 ? 0.25 : 0;
      zb.mats[0].emissive.setRGB(zb.flash * 0.55 + zb.burn * 0.42 + screamFlush, zb.flash * 0.1 + zb.burn * 0.16 + spitGlow, 0);
      if (zb.burn > 0) {
        zb.burn -= dt;
        game && game.damageZombie && game.damageZombie(zb, 20 * dt, null, 'fire');
        if (!zb.alive) continue;
        if (Math.random() < dt * 14 && Z.FX) Z.FX.fireBurst(zb.mesh.position.clone().add(tmp.set(0, zb.dims.H * 0.6, 0)), 1.0);
        if (Math.random() < dt * 2.4) {
          for (const o of ZM.list) { if (o !== zb && o.alive && !(o.burn > 0) && o.pos.distanceToSquared(zb.pos) < 2.25) o.burn = 4.5; }
        }
      }

      // Rising out of the ground
      if (zb.rise > 0) {
        zb.rise -= dt * 0.7;
        const k = clamp(zb.rise, 0, 1);
        zb.mesh.position.set(zb.pos.x, zb.pos.y - k * zb.dims.H * 0.95, zb.pos.z);
        zb.mesh.rotation.set(-k * 0.5, zb.yaw, 0);
        animate(zb, dt, 0, t);
        E(zb.bones[B.lUA], -2.6 + Math.sin(t * 6) * 0.3, 0, 0.3); E(zb.bones[B.rUA], -2.4 + Math.cos(t * 6) * 0.3, 0, -0.3);
        if (Math.random() < dt * 6 && Z.FX) Z.FX.dirtBurst(zb.pos, 0.4);
        continue;
      }

      // Layer 1: Active Knockdown Sliding -> Ground Push-Up Recovery State!
      if (zb.knockdownT > 0) {
        zb.knockdownT -= dt;
        if (zb.rag) {
          stepRag(zb.rag, dt); poseRag(zb.rag);
          const pl = zb.rag.pts[0].p; zb.poseMode = 1; zb.blendT = 0; zb._at = null;
          zb.pos.set(pl.x, W.groundAt(pl.x, pl.z, pl.y + 0.4), pl.z); zb.vel.set(0, 0, 0);
          if (zb.knockdownT <= 0) { endRag(zb); zb.getupT = GETUP; }
          continue;
        }
        zb.vel.x *= Math.exp(-5.5 * dt); zb.vel.z *= Math.exp(-5.5 * dt);
        zb.pos.x += zb.vel.x * dt; zb.pos.z += zb.vel.z * dt;
        W.pushOut(zb.pos, 0.36, zb.pos.y, 1.0);
        zb.pos.y = damp(zb.pos.y, W.groundAt(zb.pos.x, zb.pos.z, zb.pos.y + 0.5), 16, dt);
        zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
        animate(zb, dt, 0, t);
        if (zb.knockdownT <= 0) { zb.upFront = false; zb.getupT = GETUP; }
        continue;
      }
      if (zb.getupT > 0) {
        zb.getupT = Math.max(0, zb.getupT - dt);
        zb.vel.set(0, 0, 0);
        zb.pos.y = damp(zb.pos.y, W.groundAt(zb.pos.x, zb.pos.z, zb.pos.y + 0.5), 16, dt);
        zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
        animate(zb, dt, 0, t);
        continue;
      }

      const toP = tmp.set(P.pos.x - zb.pos.x, 0, P.pos.z - zb.pos.z), dist = toP.length();
      const dy = P.pos.y - zb.pos.y;
      zb.lodD = dist;
      if (dist > 105) { ZM.remove(zb, idx); continue; }

      // ---- LAYER 2: REALISTIC SENSORY PERCEPTION (Sight Cones + Flashlight + Crouch Stealth + Hearing + Memory Decay)
      zb.losT -= dt;
      if (zb.losT <= 0 && dist < 44) {
        zb.losT = 0.25 + Math.random() * 0.20;
        const zFwdX = Math.sin(zb.yaw), zFwdZ = Math.cos(zb.yaw);
        const toPX = dist > 1e-4 ? toP.x / dist : 0, toPZ = dist > 1e-4 ? toP.z / dist : 1;
        const facingDot = zFwdX * toPX + zFwdZ * toPZ;
        const inPlayerBeam = lightOn && ((-toPX * pFwd.x - toPZ * pFwd.z) > 0.85) && dist < 35;
        const stealthMul = (P.crouch > 0.5 && !lightOn) ? 0.50 : 1.0;
        const baseVis = (zb.type === 'screamer' || zb.role === 'spotter' ? 34 : zb.type === 'spitter' ? 30 : 24);
        const visRange = (baseVis * lerp(0.68, 1.15, day) + (inPlayerBeam ? 13 : 0)) * stealthMul * (1 - coverK);
        const coneLimit = zb.state === 'dormant' ? 0.45 : zb.state === 'investigate' || zb.state === 'search' ? -0.05 : -0.18;
        const inCone = (dist < 4.0 * (1 - coverK * 0.6)) || (facingDot > coneLimit && dist < visRange) || inPlayerBeam;
        if (inCone) {
          zEye.set(zb.pos.x, zb.pos.y + (zb.perched ? -0.35 : zb.dims.H * 0.82), zb.pos.z);
          rayDir.set(P.pos.x - zEye.x, (P.pos.y + P.h * 0.72) - zEye.y, P.pos.z - zEye.z);
          const rLen = rayDir.length();
          if (rLen > 0.4) {
            rayDir.divideScalar(rLen);
            const block = W.ray(zEye, rayDir, rLen - 0.45);
            zb.hasLos = !block || (block.col && (block.col.vehicle || block.col.struct));
          } else zb.hasLos = true;
        } else {
          zb.hasLos = false;
        }
      } else if (dist >= 44) {
        zb.hasLos = false;
      }

      // Stalker Ceiling/Corner Ambush Drop: silently stays hidden until prey walks underneath or shines flashlight directly up!
      if (zb.perched) {
        const beamHit = lightOn && dist < 14 && zb.hasLos;
        if ((dist < 7.2 && zb.hasLos) || beamHit || zb.hp < zb.maxHp || dist < 4.5) {
          zb.perched = false;
          zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING';
          zb.lastSeen.copy(P.pos); zb.memoryT = 14;
          zb.lungeT = 0.5; zb.lungeDir.copy(toP).normalize();
          Z.Audio && Z.Audio.zombieAlert && Z.Audio.zombieAlert(zb.pos, 'hunt', zb.seed, zb.type);
        } else {
          zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
          if (dist < 50) animate(zb, dt, 0, t);
          continue;
        }
      }

      // Gradual recognition & alert state machine (NO instant omniscient tracking from afar in darkness!)
      const loudDist = 9 + ((game && game.noise) || 0) * 38;
      const sensedClose = dist < (P.crouch > 0.5 ? 2.2 : 4.2) * (1 - coverK * 0.5) && Math.abs(dy) < 2.2;
      if (zb.hasLos) {
        const gainRate = (dist < 11 ? 4.5 : (P.crouch > 0.5 && !lightOn ? 1.15 : 2.6)) * (1 - coverK * 0.9);
        zb.suspicion = clamp(zb.suspicion + dt * gainRate, 0, 1);
        zb.lostLosT = 0;
      } else {
        zb.suspicion = Math.max(0, zb.suspicion - dt * 0.45);
        zb.lostLosT += dt;
      }

      const struck = zb.hp < (zb.seenHp == null ? zb.maxHp : zb.seenHp); zb.seenHp = zb.hp;
      // Round 6: hiding shakes off a chase. Crouched in cover, out of sight for a moment, they go to where they last
      // saw you and search there instead of walking up to you, and they give up sooner.
      const lost = zb.state === 'chase' && !zb.hasLos && !sensedClose && !bigEvent && coverK > 0.3 && zb.lostLosT > 0.8;
      if (lost) zb.memoryT = Math.min(zb.memoryT, 5);
      zb.lostYou = lost;
      if ((zb.hasLos && (zb.suspicion >= 0.85 || zb.state === 'chase')) || sensedClose || struck) {
        if (zb.state !== 'chase') {
          zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING';
          zb.alertT = 0.55;
          if (Z.Audio && Z.Audio.zombieAlert && dist < 28) Z.Audio.zombieAlert(zb.pos, 'hunt', zb.seed, zb.type);
          else if (Z.Audio && Z.Audio.groan && dist < 28) Z.Audio.groan(zb.pos, zb.type, zb.seed);
          if (zb.hasLos && dist < 20) broadcastPackAlert(zb, P.pos, zb.type === 'screamer' ? 32 : 12);
        }
        zb.lastSeen.copy(P.pos);
        zb.lastTargetVel.copy(_pVel);
        zb.memoryT = zb.type === 'screamer' || zb.role === 'spotter' ? 16 : 11;
      } else if (zb.hasLos && zb.suspicion > 0.25 && (zb.state === 'dormant' || zb.state === 'wander')) {
        // Caught a glimpse in the shadows -> enter INVESTIGATE cautiously!
        zb.state = 'investigate'; zb.alertLevel = 1; zb.alertState = 'INVESTIGATING';
        zb.investPos.copy(P.pos); zb.lookAtPos.copy(P.pos); zb.lookT = 2.4; zb.searchT = 6.5;
        if (Z.Audio && Z.Audio.zombieAlert && dist < 24) Z.Audio.zombieAlert(zb.pos, 'investigate', zb.seed);
      } else if (zb.state === 'dormant' || zb.state === 'wander') {
        if (dist < loudDist && ((game && game.noise) || 0) > 0.16) {
          zb.investPos.set(P.pos.x + (Math.random() - 0.5) * 3, P.pos.y, P.pos.z + (Math.random() - 0.5) * 3);
          zb.state = 'investigate'; zb.alertLevel = 1; zb.alertState = 'INVESTIGATING';
          zb.searchT = 6.5; zb.lookAtPos.copy(zb.investPos); zb.lookT = 2.2;
        } else if (zb.state === 'wander') {
          zb.alertLevel = 0; zb.alertState = 'ROAMING'; zb.intent = 'roam';
          zb.wanderT -= dt;
          if (zb.wanderT <= 0) { zb.wanderT = 3 + Math.random() * 5; zb.wanderDir += (Math.random() - 0.5) * 2.1; }
        }
      } else if (zb.state === 'chase') {
        zb.memoryT -= dt;
        const atSpot = lost && Math.hypot(zb.lastSeen.x - zb.pos.x, zb.lastSeen.z - zb.pos.z) < 1.8;
        if ((zb.memoryT <= 0 && !bigEvent && (dist > 13 || lost)) || atSpot) {
          zb.state = 'search'; zb.alertLevel = 1; zb.alertState = 'SEARCHING'; zb.intent = 'search';
          zb.searchT = 12 + (zb.no % 5); zb.searchPt = null; zb.suspicion = 0;
          // Target-tracking prediction around cover where survivor was heading!
          const leadT = clamp(zb.lostLosT, 0.4, 2.2);
          zb.investPos.set(zb.lastSeen.x + zb.lastTargetVel.x * leadT, zb.lastSeen.y, zb.lastSeen.z + zb.lastTargetVel.z * leadT);
        }
      } else if (zb.state === 'search') {
        zb.alertLevel = 1; zb.alertState = 'SEARCHING'; zb.intent = 'search';
        zb.searchT -= dt;
        if (zb.searchT <= 0) { zb.state = 'wander'; zb.alertLevel = 0; zb.alertState = 'ROAMING'; zb.intent = 'roam'; }
      }

      if (zb.state === 'dormant') {
        zb.alertLevel = 0; zb.alertState = 'DORMANT';
        zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
        if (dist < 62) animate(zb, dt, 0, t);
        continue;
      }

      // ---- LAYER 3: STAGGERED UTILITY AI DECISION BRAIN (runs every ~0.28s per zombie)
      zb.thinkT -= dt;
      const aimDot = dist > 0.1 ? (-toP.x * pFwd.x - toP.z * pFwd.z) / dist : 0;
      if (zb.state === 'chase' && zb.thinkT <= 0) {
        zb.thinkT = 0.26 + Math.random() * 0.14;
        // Count nearby pack members & front-lane congestion using the spatial grid (O(1) fast!)
        let alliesNear = 0, alliesFront = 0;
        const gx0 = Math.floor(zb.pos.x / 2), gz0 = Math.floor(zb.pos.z / 2);
        for (let ix = -2; ix <= 2; ix++) for (let iz = -2; iz <= 2; iz++) {
          const cell = sepGrid.get((gx0 + ix) * 7919 + gz0 + iz);
          if (!cell) continue;
          for (const o of cell) {
            if (o === zb || !o.alive) continue;
            const d2 = (o.pos.x - zb.pos.x) ** 2 + (o.pos.z - zb.pos.z) ** 2;
            if (d2 < 36) {
              alliesNear++;
              const od = Math.hypot(P.pos.x - o.pos.x, P.pos.z - o.pos.z);
              if (od < dist - 0.8) alliesFront++;
            }
          }
        }
        if (alliesNear >= 2) zb.packSurging = true;
        const weakStruct = findWeakStructure(zb, 8.0);
        zb.weakTarget = weakStruct ? weakStruct.struct : null;
        const hasFortification = !!(Z.Base && Z.Base.list && Z.Base.list.length >= 2 && (weakStruct || findWeakStructure(zb, 15)));
        const buildingNear = !!(W.buildingAt && W.buildingAt(zb.pos.x, zb.pos.z));
        scoreUtility(zb, { dist, dy, hasLos: zb.hasLos, aimDot, alliesNear, alliesFront, weakStruct, hasFortification, buildingNear });
      }

      // ---- LAYER 4: ARCHETYPE SPECIAL ABILITIES & TELEGRAPHED EXECUTION
      if (zb.attackT > (zb._a0 || 0) + 0.05 && dist < 30 && Z.Audio && Z.Audio.attackCry) Z.Audio.attackCry(zb.pos, zb.type, zb.seed); // it goes for you, or for what stands in its way
      zb.atkCd -= dt; zb._a0 = zb.attackT = Math.max(0, zb.attackT - dt); zb.stagger = Math.max(0, zb.stagger - dt * 3);
      let speed = zb.speed * (zb.slow > 0 ? 0.45 : 1) * ((game && game.zombieSpeedMul) || 1);
      // round 15, frenzy: blood in the air (yours, close by) sets a hunting one off in a mad rush for a few seconds
      zb.frenzyCd = Math.max(0, (zb.frenzyCd || 0) - dt); if (zb.frenzyT > 0) { zb.frenzyT -= dt; if (zb.stagger < 0.4) speed *= 1.38; }
      else if (zb.frenzyCd <= 0 && zb.state === 'chase' && !zb.base.heavy && zb.type !== 'crawler' && dist < 17 && (P.bleed > 0 || P.hp < 40) && !activeVeh) { zb.frenzyCd = 14 + zb.no % 9; if ((zb.no * 7 + (t | 0)) % 3 !== 0) { zb.frenzyT = 3.5 + (zb.no % 5) * 0.5; if (Z.Audio && Z.Audio.zombieAlert && dist < 24) Z.Audio.zombieAlert(zb.pos, 'hunt', zb.seed, zb.type); } }
      zb.slow = Math.max(0, zb.slow - dt);

      // 4A. SCREAMER / SPOTTER (Scout): locks sightline -> head-back high-decibel shriek -> alerts 55m + calls nearby pack -> retreats!
      if (zb.state === 'chase' && zb.intent === 'shriek' && zb.hasLos && dist > 8 && dist < 30 && zb.howlCd <= 0 && zb.howlT <= 0) {
        zb.howlT = 1.25;
        zb.howlCd = 14 + Math.random() * 6;
        broadcastPackAlert(zb, P.pos, 55, true);
        if (Z.Eco && Z.Eco.emitHeat) Z.Eco.emitHeat(zb.pos, 58, 1.5, 'shriek', 'zombies');
        else ZM.notifySound(zb.pos, 55, 1.5, 'shriek');
        Z.Audio && (Z.Audio.screamerShriek ? Z.Audio.screamerShriek(zb.pos) : Z.Audio.scream && Z.Audio.scream(zb.pos));
        if (PACK.screamerCd <= 0 && game && game.onScreamerAlert) {
          PACK.screamerCd = 22;
          game.onScreamerAlert(zb.pos, P.pos);
        }
      }

      // 4B. SPITTER (Ranged Artillery): 0.85s wet throat-swell telegraph -> launches parabolic corrosive bile glob with lead prediction!
      if (zb.state === 'chase' && zb.type === 'spitter' && zb.intent === 'spit' && zb.hasLos && zb.spitCd <= 0 && zb.spitT <= 0 && dist > 7.5 && dist < 30) {
        zb.spitT = 0.85;
        zb.spitCd = 5.2 + Math.random() * 2.5;
        zb.spitFired = false;
        const leadT = clamp(dist / 16, 0.35, 1.35);
        zb.spitTarget.set(P.pos.x + _pVel.x * leadT * 0.65, P.pos.y + 0.35, P.pos.z + _pVel.z * leadT * 0.65);
        Z.Audio && Z.Audio.spitterCharge && Z.Audio.spitterCharge(zb.pos);
      }
      if (zb.spitT > 0 && !zb.spitFired && zb.spitT < 0.25) {
        zb.spitFired = true;
        spawnProjectile('bile', zb.pos.clone().setY(zb.pos.y + zb.dims.H * 0.82), zb.spitTarget, 16.5, 18 * zb.atk, zb);
      }

      // 4C. JUGGERNAUT / APEX: Rips concrete rubble from ground & hurls it at cover (7..22m) OR Shockwave Slam (< 6.4m)!
      // round 15, bosses: roar and charge in a straight line; rally the dead when hurt; rage near the end
      const BP = (zb.type === 'boss' || zb.type === 'apex') && Z.AI && Z.AI.profiles[zb.type];
      if (BP) {
        const hpK = zb.hp / Math.max(1, zb.maxHp), rage = hpK < BP.rage.hp, CH = BP.charge; if (rage) speed *= BP.rage.speed;
        zb.chargeCd = Math.max(0, (zb.chargeCd == null ? 4 : zb.chargeCd) - dt); if (zb.stunT > 0) { zb.stunT -= dt; speed = 0; zb.stagger = Math.max(zb.stagger, 0.7); }
        if (zb.state === 'chase' && zb.intent === 'charge' && !zb.charge && zb.chargeCd <= 0 && !(zb.stunT > 0) && !P.dead) { zb.charge = { t: -CH.wind, hit: false, x: 0, z: 0, stop: 0 }; zb.chargeCd = CH.cd * (rage ? BP.rage.cd : 1); zb.howlT = CH.wind; Z.Audio && (Z.Audio.juggernautRoar ? Z.Audio.juggernautRoar(zb.pos) : Z.Audio.scream(zb.pos)); if (game && game.shake && dist < 30) game.shake(0.25); }
        if (zb.charge) {
          const ch = zb.charge, was = ch.t; ch.t += dt; if (was < 0 && ch.t >= 0) { const l = Math.hypot(P.pos.x - zb.pos.x, P.pos.z - zb.pos.z) || 1; ch.x = (P.pos.x - zb.pos.x) / l; ch.z = (P.pos.z - zb.pos.z) / l; } // where you stand when the roar ends is where it goes
          if (ch.t >= 0) {
            if (!ch.hit && !P.dead && dist < zb.base.reach * 0.85 && Math.abs(P.pos.y - zb.pos.y) < 2) { ch.hit = true; if (game && game.hurtPlayer) game.hurtPlayer(Z.Levels.blow(zb, CH.dmg * zb.atk), zb.pos, 'melee', { o: zb, bite: 0.6 }); P.vel.x += ch.x * 9; P.vel.z += ch.z * 9; P.vel.y = Math.max(P.vel.y, 3.5); if (game && game.shake) game.shake(0.8); }
            if (Z.NPCs) for (const u of Z.NPCs.units) if (u.alive && u.chargedBy !== ch && Math.hypot(u.pos.x - zb.pos.x, u.pos.z - zb.pos.z) < 1.5 && Math.abs(u.pos.y - zb.pos.y) < 2) { u.chargedBy = ch; Z.NPCs.damageUnit(u, CH.dmg * 1.5, new Z.M.Vector3(ch.x, 0.3, ch.z), { head: false, kind: 'melee', point: u.pos.clone().setY(u.pos.y + 1), G: game, srcFaction: 'zombies' }); }
            if (ch.t > CH.run) { zb.charge = null; }
          }
        }
        zb.rallied = zb.rallied || 0; if (zb.rallied < BP.rally.length && hpK < BP.rally[zb.rallied] && !zb.charge && zb.state === 'chase') {
          zb.rallied++; zb.howlT = 1.3; broadcastPackAlert(zb, P.pos, BP.rallyR, true); Z.Audio && Z.Audio.scream && Z.Audio.scream(zb.pos); if (game && game.shake && dist < 40) game.shake(0.3);
          for (const o of ZM.list) if (o !== zb && o.alive && !o.base.heavy && o.pos.distanceTo(zb.pos) < BP.rallyR) { o.frenzyT = 5 + (o.no % 4) * 0.6; o.frenzyCd = 20; }
        }
        if (zb.type === 'boss' && zb.state === 'chase' && zb.hasLos && zb.intent === 'hurl' && zb.hurlCd <= 0 && zb.hurlT <= 0) { zb.hurlT = 0.85; zb.hurlCd = 6 + Math.random() * 3; zb.hurlFired = false; Z.Audio && Z.Audio.juggernautRoar && Z.Audio.juggernautRoar(zb.pos); }
        if (zb.type === 'boss' && zb.hurlT > 0 && !zb.hurlFired && zb.hurlT < 0.24) { zb.hurlFired = true; spawnProjectile('rubble', zb.pos.clone().setY(zb.pos.y + zb.dims.H * 0.85), tmp2.set(P.pos.x + _pVel.x * 0.4, P.pos.y + 0.7, P.pos.z + _pVel.z * 0.4), 18.5, 28 * zb.atk, zb); }
      }
      if (zb.state === 'chase' && (zb.type === 'juggernaut' || zb.type === 'apex') && zb.hasLos) {
        if (zb.intent === 'slam' && dist < 6.4 && zb.slamCd <= 0) {
          zb.slamCd = zb.type === 'apex' ? 6.5 : 8.5; zb.attackT = 0.72;
          Z.FX && Z.FX.explosion && Z.FX.explosion(zb.pos.clone().setY(zb.pos.y + 0.35), zb.type === 'apex' ? 5.5 : 4.2);
          Z.Audio && (Z.Audio.juggernautRoar ? Z.Audio.juggernautRoar(zb.pos) : Z.Audio.boom && Z.Audio.boom(zb.pos, 1.3));
          if (game && game.shake) game.shake(Math.max(0.24, 0.85 - dist * 0.08));
          if (dist < 6.2 && game && game.hurtPlayer) game.hurtPlayer(Math.round((zb.type === 'apex' ? 32 : 24) * (1 - dist / 7.5)), zb.pos, 'blast');
        } else if (zb.intent === 'hurl' && dist >= 7.0 && dist < 23 && zb.hurlCd <= 0 && zb.hurlT <= 0) {
          zb.hurlT = 0.85; zb.hurlCd = 7.5 + Math.random() * 3.5; zb.hurlFired = false;
          Z.Audio && Z.Audio.juggernautRoar && Z.Audio.juggernautRoar(zb.pos);
        }
        if (zb.hurlT > 0 && !zb.hurlFired && zb.hurlT < 0.24) {
          zb.hurlFired = true;
          const leadT = clamp(dist / 18, 0.3, 1.2);
          const aimP = tmp2.set(P.pos.x + _pVel.x * leadT * 0.5, P.pos.y + 0.7, P.pos.z + _pVel.z * leadT * 0.5);
          spawnProjectile('rubble', zb.pos.clone().setY(zb.pos.y + zb.dims.H * 0.85), aimP, 18.5, 28 * zb.atk, zb);
        }
      }

      // 4D. BLOATER (Biological Breacher): swells & ruptures violently when pressed against fortifications or tight player cover!
      if (zb.type === 'bloater' && zb.state === 'chase' && ((dist < 2.2 && !P.dead && (zb.hp < zb.maxHp * 0.55 || (zb.closeT = (zb.closeT || 0) + dt) > 14)) || (zb.weakTarget && Math.hypot(zb.weakTarget.x - zb.pos.x, zb.weakTarget.z - zb.pos.z) < 2.0))) {
        if (!zb.breachT) { zb.breachT = 0.85; Z.Audio && Z.Audio.spitterCharge && Z.Audio.spitterCharge(zb.pos); }
      }
      if (zb.breachT > 0) {
        zb.breachT -= dt;
        const swell = 1 + (1 - zb.breachT / 0.85) * 0.24;
        zb.bones[B.spine].scale.set(swell, 1, swell);
        if (zb.breachT <= 0) {
          const bp = zb.pos.clone(); bp.y += 0.9;
          ZM.remove(zb, idx);
          Z.Physics && Z.Physics.explode && Z.Physics.explode(bp, 5.0, 185, { src: 'bloater' });
          spawnAcidPool(bp, 2.6);
          continue;
        }
      }

      // Crosshair Aim-Line Evasion: agile flankers/stalkers sense barrel lock & weave out of line of fire!
      if (zb.state === 'chase' && (zb.role === 'flanker' || zb.type === 'runner' || zb.type === 'stalker') && !zb.spec.legless && zb.hasLos && dist > 4.2 && dist < 19 && zb.evadeCd <= 0 && zb.evadeT <= 0 && zb.lungeT <= 0) {
        if (aimDot > 0.958) {
          zb.flankSide = -zb.flankSide;
          zb.evadeT = 0.48; zb.evadeCd = 2.4 + Math.random() * 2.0;
          zb.evadeDir.set(-toP.z * zb.flankSide, 0, toP.x * zb.flankSide).normalize();
        }
      }

      // Predatory Lunge Burst when closing into striking distance
      if (zb.state === 'chase' && !zb.spec.legless && !zb.base.heavy && zb.type !== 'bloater' && zb.type !== 'spitter' && zb.type !== 'screamer' && zb.hasLos && dist > 2.2 && dist < 4.2 && Math.abs(dy) < 1.0 && zb.lungeCd <= 0 && zb.lungeT <= 0 && zb.howlT <= 0 && !P.dead) {
        zb.lungeT = 0.44; zb.lungeCd = 3.4 + Math.random() * 3.0;
        zb.lungeDir.copy(toP).normalize();
        if (Z.Audio && Z.Audio.attackCry && Math.random() < 0.65) Z.Audio.attackCry(zb.pos, zb.type, zb.seed, 0.8);
      }

      // ---- FOUR-WAY ECOSYSTEM TARGET SCAN (Zombies also hunt closer Human Factions & Healthy Wildlife!)
      let altTgt = null, altD = Math.min(24, dist - 0.8);
      if (Z.NPCs && Z.NPCs.units) {
        for (const u of Z.NPCs.units) {
          if (!u.alive || u.down > 0 || (u.rescueTarget && !u.recruited)) continue;
          const du = Math.hypot(u.pos.x - zb.pos.x, u.pos.z - zb.pos.z);
          if (du < altD) { altD = du; altTgt = { kind: 'human', obj: u, pos: u.pos, dist: du }; }
        }
      }
      if (Z.POIs && Z.POIs.wildlife) {
        for (const a of Z.POIs.wildlife) {
          if (!a.alive || a.infected || a.turningT > 0 || a.def.role === 'fish' || (a.def.role === 'bird' && a.pos.y > zb.pos.y + 1.4)) continue;
          const da = Math.hypot(a.pos.x - zb.pos.x, a.pos.z - zb.pos.z);
          if (da < Math.min(16, altD)) { altD = da; altTgt = { kind: 'wildlife', obj: a, pos: a.pos, dist: da }; }
        }
      }
      if (altTgt && zb.state !== 'chase') {
        zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING'; zb.memoryT = 10;
      }

      // ---- STEERING (Flow Field + Utility Intent + Target Prediction + Flanking Curves + Pack Staging)
      steer.set(0, 0, 0);
      const terrain = W.terrainAt(zb.pos.x, zb.pos.z, zb.pos.y), upstairs = zb.pos.y - terrain > 1.5;

      if (zb.howlT > 0 || zb.spitT > 0 || zb.hurlT > 0) {
        speed *= 0.10;
        steer.copy(toP).normalize();
      } else if (altTgt) {
        // Systemic 4-Way Attack: chase closer Human Faction member or Healthy Wildlife!
        steer.set(altTgt.pos.x - zb.pos.x, 0, altTgt.pos.z - zb.pos.z);
        if (steer.lengthSq() > 0.01) steer.normalize();
        const reachAlt = zb.base.reach + 0.45;
        if (altTgt.dist < reachAlt && zb.atkCd <= 0) {
          zb.attackT = 0.55; zb.atkCd = 1.05 + Math.random() * 0.4;
          if (altTgt.kind === 'human' && Z.NPCs && Z.NPCs.damageUnit) {
            Z.NPCs.damageUnit(altTgt.obj, zb.base.dmg * 0.72 * zb.atk, steer.clone(), { G: game, srcFaction: 'zombies' });
          } else if (altTgt.kind === 'wildlife' && Z.POIs && Z.POIs.damageTarget) {
            Z.POIs.damageTarget({ kind: 'wildlife', target: altTgt.obj, point: altTgt.pos.clone() }, zb.base.dmg * 1.15 * zb.atk, steer.clone(), game, 'zombies', zb);
          }
        }
      } else if (zb.lungeT > 0) {
        speed *= 1.92;
        steer.copy(zb.lungeDir);
      } else if (zb.evadeT > 0) {
        speed *= 1.40;
        steer.copy(zb.evadeDir).addScaledVector(tmp2.copy(toP).normalize(), 0.45).normalize();
      } else if (zb.state === 'wander') {
        avoidDeep(zb);
        steer.set(Math.cos(zb.wanderDir), 0, Math.sin(zb.wanderDir));
        speed *= 0.42;
      } else if (zb.state === 'investigate') {
        const dxI = zb.investPos.x - zb.pos.x, dzI = zb.investPos.z - zb.pos.z, dI = Math.hypot(dxI, dzI);
        if (dI < 1.6) { zb.state = 'search'; zb.alertState = 'SEARCHING'; zb.searchT = 9 + Math.random() * 4; zb.searchPt = null; }
        else { steer.set(dxI / dI, 0, dzI / dI); speed *= 0.72; }
      } else if (zb.state === 'search') {
        searchStep(zb, dt);
        if (zb.searchWait > 0) { steer.set(0, 0, 0); speed *= 0.2; }
        else { steer.set(zb.searchPt.x - zb.pos.x, 0, zb.searchPt.z - zb.pos.z); if (steer.lengthSq() > 1e-6) steer.normalize(); speed *= 0.55; }
        avoidDeep(zb);
      } else if (zb.intent === 'siege_weak' && zb.weakTarget && zb.weakTarget.hp > 0) {
        steer.set(zb.weakTarget.x - zb.pos.x, 0, zb.weakTarget.z - zb.pos.z);
        if (steer.lengthSq() > 0.04) steer.normalize();
      } else if (zb.type === 'screamer' && zb.hasLos && dist < 13) {
        // Screamer retreats & circles wide after shrieking so it stays alive calling more infected!
        const perpX = -toP.z / Math.max(0.1, dist) * zb.flankSide, perpZ = toP.x / Math.max(0.1, dist) * zb.flankSide;
        steer.set(perpX * 0.65 - (toP.x / Math.max(0.1, dist)) * 0.75, 0, perpZ * 0.65 - (toP.z / Math.max(0.1, dist)) * 0.75).normalize();
        speed *= 1.1;
      } else if (zb.type === 'spitter' && zb.hasLos && dist < 13 && dist > 4.5) {
        // Spitter holds artillery range (13..24m) and strafes sideways
        const perpX = -toP.z / dist * zb.flankSide, perpZ = toP.x / dist * zb.flankSide;
        steer.set(perpX * 0.88 - (toP.x / dist) * 0.35, 0, perpZ * 0.88 - (toP.z / dist) * 0.35).normalize();
        speed *= 0.72;
      } else if (zb.intent === 'pack_stage' && dist > 6.5) {
        // Pack staging: circle laterally along base perimeter waiting for 2+ nearby infected before rushing together!
        const perpX = -toP.z / dist * zb.flankSide, perpZ = toP.x / dist * zb.flankSide;
        steer.set(perpX * 0.92 + (toP.x / dist) * 0.22, 0, perpZ * 0.92 + (toP.z / dist) * 0.22).normalize();
        speed *= 0.65;
      } else if (dist < 2.4 && Math.abs(dy) < 1.2) {
        steer.copy(toP).normalize();
      } else {
        // Chase steering: Flow Field + Velocity-Predicted Cover Tracking + Blind-Spot Flanking Arcs
        let ok = false;
        const u = NAV.upperF;
        const um = zb.um || (zb.um = {}), belowGo = Z.Under && Z.Under.any() && !zb.lostYou && Z.Under.steer(zb.pos, P.pos, um, steer, dt); // round 11h: down the stairs after you, or up out of a cellar
        if (belowGo) ok = true;
        else if (!zb.lostYou && (zb.hasLos || zb.memoryT > 4 || dist < 10)) {
          if (upstairs && u.ok && Math.abs(zb.pos.y - u.y) < 1.2) ok = fieldDir(u, zb.pos.x, zb.pos.z, steer);
          else if (!upstairs) ok = fieldDir(NAV.ground, zb.pos.x, zb.pos.z, steer);
          else {
            const b = W.buildingAt(zb.pos.x, zb.pos.z);
            if (b) {
              const up = dy > 0.8;
              const st = b.stairs.find(s2 => up ? Math.abs(s2.y0 - zb.pos.y) < 1.2 : Math.abs(s2.y1 - zb.pos.y) < 1.2);
              if (st) { const tgt = up ? st.bottom : st.top; steer.set(tgt[0] - zb.pos.x, 0, tgt[1] - zb.pos.z); if (steer.lengthSq() < 1.5) steer.set(st.top[0] - st.bottom[0], 0, st.top[1] - st.bottom[1]).multiplyScalar(up ? 1 : -1); steer.normalize(); ok = true; }
            }
          }
        } else {
          // Lost LOS around cover: track toward velocity-predicted intercept point!
          const leadT = clamp(zb.lostLosT, 0, zb.lostYou ? 0.6 : 2.0);
          const px = zb.lastSeen.x + zb.lastTargetVel.x * leadT;
          const pz = zb.lastSeen.z + zb.lastTargetVel.z * leadT;
          steer.set(px - zb.pos.x, 0, pz - zb.pos.z);
          if (steer.lengthSq() > 1.2) { steer.normalize(); ok = true; }
        }
        zb.navOk = ok;
        if (!ok) steer.copy(toP).normalize();
        if (dist < 6 && Math.abs(dy) < 1.0 && !zb.lostYou && !belowGo) steer.lerp(tmp2.copy(toP).normalize(), 0.5).normalize();

        // Round 6: take your place on the ring around the survivor, then close in from there
        const cur = Math.atan2(zb.pos.x - P.pos.x, zb.pos.z - P.pos.z);
        if (zb.ringAng != null && zb._ra != null) zb.ringLeft -= Math.abs(wrapPi(cur - zb._ra));
        zb._ra = zb.ringAng != null ? cur : null;
        if (zb.ringOff > 0) zb.ringOff -= dt;
        if (!belowGo && zb.ringAng != null && ringOpen && zb.ringLeft > 0 && !(zb.ringOff > 0) && dist > 4.6 && dist < RING_R && Math.abs(dy) < 2.2 && !upstairs && !W.buildingAt(zb.pos.x, zb.pos.z)) {
          const err = wrapPi(zb.ringAng - cur), k = clamp(Math.abs(err) / 0.6, 0, 1), sg = err >= 0 ? 1 : -1;
          const tx = Math.cos(cur) * sg, tz = -Math.sin(cur) * sg;
          // something solid in the way of the swing: give it up for a while and follow the path field instead
          zb.ringP = (zb.ringP || 0) - dt;
          if (k > 0.3 && zb.ringP <= 0) {
            zb.ringP = 0.4;
            tmp2.set(zb.pos.x + tx * 1.3, zb.pos.y, zb.pos.z + tz * 1.3); const qx = tmp2.x, qz = tmp2.z;
            W.pushOut(tmp2, 0.32, zb.pos.y + 0.1, 1.5);
            if (Math.hypot(tmp2.x - qx, tmp2.z - qz) > 0.12) zb.ringOff = 2.6;
          }
          // spiral in to about seven metres while it swings round, and close in once it is nearly in place
          const inK = (1 - k) * clamp((dist - 3.5) / 3, 0.35, 1) + k * (0.12 + 0.95 * clamp((dist - 6.5) / 7, 0, 1));
          const nav = 0.3 * (1 - 0.7 * k);
          steer.x = steer.x * nav + (toP.x / dist) * inK + tx * k * 1.05;
          steer.z = steer.z * nav + (toP.z / dist) * inK + tz * k * 1.05;
          steer.normalize();
        } else if (!belowGo && (zb.intent === 'flank' || zb.role === 'flanker') && dist > 4.6 && dist < 24 && Math.abs(dy) < 2.2) {
          zb.flankShiftT -= dt;
          if (zb.flankShiftT <= 0) { zb.flankShiftT = 4.2 + Math.random() * 4; if (Math.random() < 0.35) zb.flankSide = -zb.flankSide; }
          const perpX = -toP.z / dist * zb.flankSide, perpZ = toP.x / dist * zb.flankSide;
          const curve = clamp((dist - 4.6) / 9.5, 0.30, 0.78);
          steer.x += perpX * curve; steer.z += perpZ * curve;
          steer.normalize();
        }
      }

      // Oncoming Vehicle Dodge
      if (activeVeh && Math.abs(activeVeh.speed) > 6.5 && dist < 14 && !zb.spec.legless) {
        const vc = Math.cos(activeVeh.yaw), vs = Math.sin(activeVeh.yaw);
        const relX = zb.pos.x - activeVeh.pos.x, relZ = zb.pos.z - activeVeh.pos.z;
        const ahead = relX * vc - relZ * vs, side = relX * vs + relZ * vc;
        if (ahead > 1.5 && ahead < 13 && Math.abs(side) < 2.2) {
          const dodgeSign = side >= 0 ? 1 : -1;
          steer.x += vs * dodgeSign * 2.4; steer.z += vc * dodgeSign * 2.4;
          speed *= 1.35;
        }
      }

      // Detour when stuck
      if (zb.detour > 0) { zb.detour -= dt; steer.set(steer.x * Math.cos(1.2 * zb.detourDir) - steer.z * Math.sin(1.2 * zb.detourDir), 0, steer.x * Math.sin(1.2 * zb.detourDir) + steer.z * Math.cos(1.2 * zb.detourDir)); }

      // Pack Spread & Separation (prevents single-file conga-lining into player line of fire!)
      const gx = Math.floor(zb.pos.x / 2), gz = Math.floor(zb.pos.z / 2);
      const sepRad = zb.state === 'chase' && dist > 3.5 ? 1.18 : 0.82;
      const sepR2 = sepRad * sepRad;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const a = sepGrid.get((gx + i) * 7919 + gz + j); if (!a) continue;
        for (const o of a) {
          if (o === zb) continue;
          const ddx = zb.pos.x - o.pos.x, ddz = zb.pos.z - o.pos.z, d2 = ddx * ddx + ddz * ddz;
          if (d2 < sepR2 && d2 > 1e-6) { const k = (sepRad - Math.sqrt(d2)) * 2.25; steer.x += ddx * k; steer.z += ddz * k; }
        }
      }

      // Deterministic pause-safe pending melee impact (replaces setTimeout closures!)
      if (zb.pendingAtk) {
        zb.pendingAtk.t -= dt;
        if (zb.pendingAtk.t <= 0) {
          const pa = zb.pendingAtk; zb.pendingAtk = null;
          if (pa.kind === 'veh' && pa.veh && pa.veh.alive && Math.hypot(pa.veh.pos.x - zb.pos.x, pa.veh.pos.z - zb.pos.z) < 3.4) {
            Z.Vehicles.damage(pa.veh, pa.dmg);
            Z.Audio && Z.Audio.impact && Z.Audio.impact(pa.veh.pos, 'metal');
            if (game && game.shake) game.shake(0.14);
          } else if (pa.kind === 'struct' && pa.st && pa.st.hp > 0 && game && game.hurtStruct) {
            game.hurtStruct(pa.st, pa.dmg * Math.min(1.6, Z.Grit.built(pa.st, Z.Grit.dead(zb.type)) * 2), zb);
          } else if (pa.kind === 'wall' && pa.wh) {
            // the more of them throw themselves at it together, the sooner it gives; what it is made of decides the rest (grit.js)
            let crowd = 0; for (const o of ZM.list) if (o !== zb && o.alive && o.state === 'chase' && Math.abs(o.pos.y - zb.pos.y) < 1.5 && Math.hypot(o.pos.x - pa.pt.x, o.pos.z - pa.pt.z) < 1.9) crowd++;
            zb.bashers = crowd; Z.Grit.hit(pa.wh, pa.dmg * Z.Grit.crowd(crowd), Z.Grit.dead(zb.type), pa.pt, pa.dir, { wide: true });
          }
        }
      }

      // ---- MELEE, VEHICLE SWARM, STRUCTURAL WEAK-POINT SIEGE & DESTRUCTIBLE BREACHING
      const reach = zb.base.reach;
      // one of its own attacks (attacks.js): picked by how far you are, never the same twice running if it can help it
      if (zb.state === 'chase' && dist < 4.6 && zb.atkCd <= 0 && !(zb.attackT > 0) && !P.dead && !activeVeh && !(zb.howlT > 0) && !(zb.spitT > 0) && !(zb.hurlT > 0) && !zb.charge && !(zb.stumbleT > 0) && (!altTgt || altTgt.dist > dist)) { const mv = Z.Attacks.pick(zb, dist, dy); if (mv) Z.Attacks.start(zb, mv); }
      if (zb.state === 'chase' && activeVeh && Math.abs(activeVeh.speed) < 5.5 && dist < 2.9 && zb.atkCd <= 0) {
        zb.attackT = 0.55; zb.atkCd = 1.1 + Math.random() * 0.4;
        zb.pendingAtk = { t: 0.25, kind: 'veh', veh: activeVeh, dmg: zb.base.dmg * 0.9 * zb.atk };
      }
      // Demolisher C4 Countdown
      if (zb.type === 'demolisher' && zb.fuseT > 0) {
        zb.fuseT -= dt;
        const beepPulse = Math.sin(t * 28) > 0 ? 1.8 : 0.2;
        zb.mats[0].emissive.setRGB(beepPulse, 0.1, 0.05);
        if (zb.fuseT <= 0) {
          const bp = zb.pos.clone(); bp.y += 1.0;
          ZM.remove(zb, idx);
          Z.Physics && Z.Physics.explode && Z.Physics.explode(bp, 6.2, 420, { src: 'demolisher', fire: true });
          continue;
        }
      }
      // Player Fortification Siege (targets Utility AI's chosen weak point first, Climbers scale walls with 4-limb IK!)
      if (zb.state === 'chase' && zb.atkCd <= 0 && game && game.structNear && !(dist < reach && Math.abs(dy) < 1.1)) {
        const st = (zb.weakTarget && zb.weakTarget.hp > 0 && Math.hypot(zb.weakTarget.x - zb.pos.x, zb.weakTarget.z - zb.pos.z) < 2.1) ? zb.weakTarget : game.structNear(zb);
        if (st && (zb.type === 'climber' || zb.type === 'stalker')) {
          // it walks up to the wall, takes hold and pulls itself up arm over arm
          const g = Z.Base.gap(zb.pos, st), top = st.y + st.def.h + 0.1, up = zb.pos.y - st.y > 0.12;
          if (g.d < 0.5 || (up && g.d < 0.9)) {
            const c = zb.cl || (zb.cl = { y: 0, top: 0, z: 0.36 }); if (!zb.wasClimb) c.y = zb.pos.y; c.top = top; c.z = clamp(g.d, 0.26, 0.5); zb.climbing = true;
            zb.pos.y = Math.min(top, zb.pos.y + dt * CLIMB * (1 + 0.45 * Math.cos((zb.pos.y - c.y) / RUNG * 2 * Math.PI))); zb.vel.y = 0; zb.vy = 0;
            if (g.d > 0.05) zb.yaw += angDiff(zb.yaw, Math.atan2(-g.nx, -g.nz)) * Math.min(1, dt * 10);
          }
        } else if (st && zb.type === 'demolisher' && !zb.fuseT) {
          zb.fuseT = 2.4;
          Z.Audio && Z.Audio.alarm && Z.Audio.alarm();
          game.msg && game.msg('One of them is carrying a charge to your walls. Hit the head to stop it.');
        } else if (st && (zb.intent === 'siege_weak' || zb.role === 'breacher' || !zb.navOk || zb.detour > 0 || zb.stuckT > 0.7)) {
          zb.attackT = 0.55; zb.atkCd = 0.95 + Math.random() * 0.45; zb.yaw = Math.atan2(st.x - zb.pos.x, st.z - zb.pos.z);
          const breachMul = zb.base.heavy ? 2.8 : zb.role === 'breacher' ? 2.1 : 1.5;
          zb.pendingAtk = { t: 0.25, kind: 'struct', st, dmg: zb.base.dmg * breachMul * zb.atk };
        }
      }
      // Destructible World Walls / Doors / Windows Breaching
      if (zb.state === 'chase' && zb.wallBashCd <= 0 && zb.atkCd <= 0 && Z.Destruct && (zb.role === 'breacher' || zb.stuckT > 0.82) && dist > 2.2) {
        zb.wallBashCd = 0.75;
        zEye.set(zb.pos.x, zb.pos.y + 1.0, zb.pos.z);
        rayDir.set(Math.sin(zb.yaw), 0, Math.cos(zb.yaw));
        const wh = W.ray(zEye, rayDir, 1.55);
        if (wh && !wh.col?.struct && Z.Grit.breaks(wh.col, Z.Grit.dead(zb.type))) { // (concrete and steel they leave alone, unless they are big)
          zb.attackT = 0.55; zb.atkCd = 1.0;
          const bDmg = zb.atk * zb.base.dmg * (zb.type === 'boss' || zb.type === 'apex' ? 4.5 : zb.base.heavy ? 3.2 : 1.4);
          zb.pendingAtk = { t: 0.25, kind: 'wall', wh, dmg: bDmg, pt: zEye.clone().addScaledVector(rayDir, 1.0), dir: rayDir.clone() };
        }
      }

      // Movement integration + sub-stepped collision + terrain slope/obstacle stumble check
      const moving = zb.attackT > 0 ? (zb.mv ? Z.Attacks.step(zb, dt, P, game) : 0.15) : zb.stumbleT > 0 ? 0.55 : 1;
      if (steer.lengthSq() > 1e-6) steer.normalize();
      // Round 9: wading through the river slows them (knee deep a little, chest deep to under half speed)
      // and in deep water they flounder along at a crawl, head and shoulders out
      let wadeK = zb.wet ? zb.wet.k : 1; if (Z.Wild) { const hk = Z.Wild.hedgeAt(zb.pos.x, zb.pos.z); if (hk > 0) wadeK *= 1 - (zb.base.heavy ? 0.3 : 0.6) * hk; } // round 15: hedges hold them back
      const v = speed * moving * (1 - zb.stagger * 0.8) * wadeK;
      zb.vel.x = damp(zb.vel.x, steer.x * v, 8, dt); zb.vel.z = damp(zb.vel.z, steer.z * v, 8, dt);
      const run = zb.charge && zb.charge.t >= 0 ? zb.charge : null, bx0 = zb.pos.x, bz0 = zb.pos.z; if (run) { const CH = Z.AI.profiles[zb.type].charge, k = CH.speed * wadeK * Math.min(1, 0.35 + run.t * 2.4); zb.vel.x = run.x * k; zb.vel.z = run.z * k; } // round 15: a boss's charge runs straight
      const zRad = zb.base.heavy ? 0.5 : 0.32;
      if (!zb.climbing && !(zb.wet && zb.wet.swim)) Z.Contact.slip(zb.pos, zb.vel, dt);
      Z.Contact.move(zb.pos, zb.vel.x * dt, zb.vel.z * dt, zRad, zb.pos.y, 1.6);
      if (run && run.t > 0.2) { // it ran into something that doesn't give: dust, a crack in it, and a boss that stands there reeling
        const got = Math.hypot(zb.pos.x - bx0, zb.pos.z - bz0), want = Math.hypot(zb.vel.x, zb.vel.z) * dt; run.stop = got < want * 0.35 ? run.stop + dt : 0;
        if (run.stop > 0.05) {
          const CH = Z.AI.profiles[zb.type].charge, hx = zb.pos.x + run.x * 0.7, hz = zb.pos.z + run.z * 0.7; zb.charge = null; zb.stunT = CH.stun; zb.howlT = 0; zb.vel.set(0, 0, 0); zb.hp -= zb.maxHp * 0.012;
          if (Z.Destruct && Z.Destruct.explode) Z.Destruct.explode(tmp2.set(hx, zb.pos.y + 1, hz), 1.6, 130); if (Z.Base && Z.Base.list) for (const s of Z.Base.list.slice()) if (Math.hypot(s.x - hx, s.z - hz) < 1.6 && Math.abs(s.y - zb.pos.y) < 2.6) Z.Base.damage(s, 180);
          Z.FX && Z.FX.impact && Z.FX.impact(new Z.M.Vector3(hx, zb.pos.y + 1.2, hz), new Z.M.Vector3(-run.x, 0.2, -run.z), 'stone', null, true); Z.Audio && Z.Audio.boom && Z.Audio.boom(zb.pos, 1); if (game && game.shake && dist < 25) game.shake(0.4);
        }
      }
      // (that they press up against you and each other, and never stand inside one another, is Contact.crowd's)
      if (!zb.climbing && !(zb.wet && zb.wet.swim)) {
        const gy = W.groundAt(zb.pos.x, zb.pos.z, zb.pos.y);
        if (gy < zb.pos.y - 0.05) { zb.vy = (zb.vy || 0) - 20 * dt; zb.pos.y = Math.max(gy, zb.pos.y + zb.vy * dt); }
        else { zb.vy = 0; zb.pos.y = damp(zb.pos.y, gy, 18, dt); }
      }
      // how deep the water is where it stands, and rings on the surface as it pushes through (only close by,
      // so the few ripple slots go to what you can see)
      if (Z.Water && !zb.climbing) {
        const o = zb.base.drowned ? ZSWIM_DROWNED : zb.base.heavy ? ZSWIM_HEAVY : ZSWIM; o.near = dist < 30; if (zb.base.drowned) o.float = zb.state === 'dormant' ? 2.0 : 1.42; // lies under the surface until somebody comes
        const wet = Z.Water.creature(zb, W.terrainAt(zb.pos.x, zb.pos.z, zb.pos.y), dt, o);
        zb.wDep = wet.dep;
        if (wet.swim) zb.vy = 0;
      }

      // Layer 1: Staggered Terrain-Conforming Foot IK (every ~65ms with smooth damping) + Momentum Stumble!
      zb.ikT = (zb.ikT || 0) - dt;
      if (dist < 42 && !zb.spec.legless && zb.ikT <= 0) {
        zb.ikT = 0.065;
        sampleFootIK(zb, W, 0.065);
        const curSpd = Math.hypot(zb.vel.x, zb.vel.z);
        const turnRate = Math.abs(angDiff(zb.prevYaw || zb.yaw, zb.yaw)) / Math.max(0.01, dt);
        if (zb.stumbleT <= 0 && !zb.base.heavy && ((zb.ik.stepObstacle > 0.25 && curSpd > 2.3) || (turnRate > 4.2 && curSpd > 3.1 && Math.random() < 0.25))) {
          zb.stumbleT = 0.55;
        }
      }
      zb.prevYaw = zb.yaw;

      // Stuck detection & smooth detour escape
      zb.stuckT += dt;
      if (zb.stuckT > 1.0) {
        const moved = Math.hypot(zb.pos.x - zb.lastPos.x, zb.pos.z - zb.lastPos.z);
        if (moved < 0.35 && (zb.state === 'chase' || zb.state === 'investigate') && dist > 2) { zb.detour = 1.25; zb.detourDir = Math.random() < 0.5 ? -1 : 1; }
        zb.lastPos.copy(zb.pos); zb.stuckT = 0;
      }

      // Torso facing + independent cinematic head-tracking bone!
      const faceX = run ? run.x : (zb.state === 'chase' && dist < 3.5) || zb.howlT > 0 || zb.spitT > 0 || zb.hurlT > 0 ? toP.x : zb.vel.x;
      const faceZ = run ? run.z : (zb.state === 'chase' && dist < 3.5) || zb.howlT > 0 || zb.spitT > 0 || zb.hurlT > 0 ? toP.z : zb.vel.z;
      if (faceX * faceX + faceZ * faceZ > 1e-4) zb.yaw += angDiff(zb.yaw, Math.atan2(faceX, faceZ)) * Math.min(1, dt * (zb.mv && zb.mvT > zb.mv.wind * zb.mvK ? 1.2 : 6.5));
      let wantHeadYaw = 0;
      if (zb.hasLos || zb.state === 'chase') wantHeadYaw = clamp(angDiff(zb.yaw, Math.atan2(toP.x, toP.z)), -1.05, 1.05);
      else if (zb.lookT > 0) wantHeadYaw = clamp(angDiff(zb.yaw, Math.atan2(zb.lookAtPos.x - zb.pos.x, zb.lookAtPos.z - zb.pos.z)), -1.05, 1.05);
      zb.headYaw = damp(zb.headYaw || 0, wantHeadYaw, 8, dt);

      zb.mesh.position.copy(zb.pos);
      zb.mesh.rotation.set(0, zb.yaw, 0);
      const spd = Math.hypot(zb.vel.x, zb.vel.z) / Math.max(0.5, zb.speed);
      if (dist < 68) animate(zb, dt, spd, t);

      // Ambient Groans & Breathing
      zb.groanT -= dt;
      if (zb.groanT <= 0) { zb.groanT = (zb.state === 'chase' ? 2.6 : 4.8) + Math.random() * 6.5; if (dist < 30 && Z.Audio && zb.type !== 'stalker') Z.Audio.groan(zb.pos, zb.type, zb.seed); }
    }

    // ---- LAYER 4: UPDATE SPITTER CORROSIVE BILE & JUGGERNAUT RUBBLE PROJECTILES
    for (let i = ZM.projectiles.length - 1; i >= 0; i--) {
      const pr = ZM.projectiles[i];
      pr.life -= dt;
      pr.vel.y -= 14.5 * dt;
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);
      pr.mesh.rotation.x += pr.rot.x * dt; pr.mesh.rotation.y += pr.rot.y * dt;
      const gy = W.groundAt(pr.pos.x, pr.pos.z, pr.pos.y + 0.6);
      const hitP = Math.hypot(pr.pos.x - P.pos.x, pr.pos.z - P.pos.z) < 0.85 && Math.abs(pr.pos.y - (P.pos.y + 0.9)) < 1.0;
      const hitG = pr.pos.y <= gy + 0.1;
      if (hitP || hitG || pr.life <= 0) {
        if (pr.kind === 'bile') {
          Z.Audio && Z.Audio.bileSplash && Z.Audio.bileSplash(pr.pos);
          spawnAcidPool(tmp.set(pr.pos.x, gy, pr.pos.z), 2.3);
          if (hitP && game && game.hurtPlayer) game.hurtPlayer(pr.dmg, pr.pos, 'acid');
        } else {
          // Hurled concrete rubble impact: shatter debris, damage nearby fortifications & cover!
          Z.Audio && Z.Audio.impact && Z.Audio.impact(pr.pos, 'stone');
          Z.FX && Z.FX.dirtBurst && Z.FX.dirtBurst(pr.pos, 1.4);
          if (Math.hypot(pr.pos.x - P.pos.x, pr.pos.z - P.pos.z) < 2.2 && game && game.hurtPlayer) {
            game.hurtPlayer(pr.dmg, pr.pos, 'blast');
            game.shake && game.shake(0.35);
          }
          if (Z.Base && Z.Base.list && game && game.hurtStruct) {
            for (const s of Z.Base.list) if (s.hp > 0 && Math.hypot(s.x - pr.pos.x, s.z - pr.pos.z) < 2.6) game.hurtStruct(s, 75, pr.src);
          }
        }
        ZM.scene.remove(pr.mesh); pr.mesh.geometry.dispose();
        ZM.projectiles.splice(i, 1);
      }
    }

    // ---- UPDATE CORROSIVE ACID POOLS (flush players from cover & corrode wooden defenses!)
    for (let i = ZM.acidPools.length - 1; i >= 0; i--) {
      const ap = ZM.acidPools[i];
      ap.life -= dt; ap.tick -= dt;
      const sc = clamp(ap.life / 1.5, 0.1, 1);
      ap.mesh.scale.set(sc, 1, sc);
      if (ap.tick <= 0) {
        ap.tick = 0.45;
        if (Math.hypot(P.pos.x - ap.pos.x, P.pos.z - ap.pos.z) < ap.r && Math.abs(P.pos.y - ap.pos.y) < 1.2 && !(Z.Vehicles && Z.Vehicles.active)) {
          game && game.hurtPlayer && game.hurtPlayer(6, ap.pos, 'acid');
        }
        if (Z.Base && Z.Base.list && game && game.hurtStruct) {
          for (const s of Z.Base.list) if (s.hp > 0 && (s.tier || 0) <= 1 && Math.hypot(s.x - ap.pos.x, s.z - ap.pos.z) < ap.r + 0.6) game.hurtStruct(s, 14, null);
        }
      }
      if (ap.life <= 0) { ZM.scene.remove(ap.mesh); ap.mesh.geometry.dispose(); ZM.acidPools.splice(i, 1); }
    }

    ZM.updateRagdolls(dt);
    updateWounds(P && P.pos);
    // Update detached flying 3D gibs (heads/limbs arcing with gravity & blood trails!)
    if (ZM.gibs && ZM.gibs.length) {
      for (let i = ZM.gibs.length - 1; i >= 0; i--) {
        const gb = ZM.gibs[i]; gb.t += dt;
        gb.v.y -= 15.5 * dt;
        gb.m.position.addScaledVector(gb.v, dt);
        gb.m.rotation.x += gb.r.x * dt; gb.m.rotation.y += gb.r.y * dt; gb.m.rotation.z += gb.r.z * dt;
        const gy = W.groundAt(gb.m.position.x, gb.m.position.z, gb.m.position.y + 0.5) + 0.08;
        if (gb.m.position.y < gy && gb.v.y < 0) {
          gb.m.position.y = gy; gb.v.y = Math.abs(gb.v.y) * 0.28; gb.v.x *= 0.48; gb.v.z *= 0.48; gb.r.multiplyScalar(0.45);
          if (!gb.bounced) { gb.bounced = true; Z.FX && Z.FX.bloodPool && Z.FX.bloodPool(gb.m.position); Z.Audio && Z.Audio.thud && Z.Audio.thud(gb.m.position, 0.3); }
        }
        if (gb.t > 24) { ZM.scene.remove(gb.m); dropGib(gb.m); ZM.gibs.splice(i, 1); }
      }
    }
  };

  ZM.remove = (zb, idx) => {
    ZM.scene.remove(zb.mesh);
    if (!zb.mesh.userData.sharedGeo) zb.mesh.geometry.dispose();
    if (zb.mesh.skeleton) zb.mesh.skeleton.dispose();
    zb.mats.forEach(m => m.dispose());
    zb.alive = false; zb.pendingAtk = null;
    const i = idx != null ? idx : ZM.list.indexOf(zb); if (i >= 0) ZM.list.splice(i, 1);
  };
  ZM.clear = () => {
    for (const zb of ZM.list.slice()) ZM.remove(zb);
    for (const c of ZM.corpses.slice()) disposeCorpse(c); ZM.corpses.length = 0;
    for (const gb of ZM.gibs) { ZM.scene.remove(gb.m); dropGib(gb.m); } ZM.gibs.length = 0;
    for (const pr of ZM.projectiles) { ZM.scene.remove(pr.mesh); pr.mesh.geometry.dispose(); } ZM.projectiles.length = 0;
    for (const ap of ZM.acidPools) { ZM.scene.remove(ap.mesh); ap.mesh.geometry.dispose(); } ZM.acidPools.length = 0;
    _pVelInit = false;
  };

  // ---------------------------------------------------------------- hit tests (capsules + Juggernaut/Apex destructible weak points!)
  const CAPS = [
    ['head', B.head, null, 0.13, 'head'], ['torso', B.root, B.neck, 0.2, 'torso'],
    ['lUA', B.lUA, B.lFA, 0.07, 'arm'], ['lFA', B.lFA, B.lH, 0.06, 'arm'], ['rUA', B.rUA, B.rFA, 0.07, 'arm'], ['rFA', B.rFA, B.rH, 0.06, 'arm'],
    ['lTh', B.lTh, B.lSh, 0.09, 'leg'], ['lSh', B.lSh, B.lF, 0.07, 'leg'], ['rTh', B.rTh, B.rSh, 0.09, 'leg'], ['rSh', B.rSh, B.rF, 0.07, 'leg'],
  ];
  // Overhaul 17: wounds that stay where a zombie was shot. Each wound is kept in the space of the bone that
  // was hit, so it moves with the limb, stays on the corpse and goes with a severed part. All wounds are drawn
  // as one instanced mesh of small, wet, slightly raised marks, rebuilt each frame from the bones.
  const WCAP = 600, WPER = 10;
  const PART_BONE = {}; for (const c of CAPS) PART_BONE[c[0]] = c[1];
  let woundMesh = null;
  const _wm = new Z.M.Matrix4(), _wq = new Z.M.Quaternion(), _ws = new Z.M.Vector3(), _wz = new Z.M.Vector3(0, 0, 1), _wp = new Z.M.Vector3();
  ZM.addWound = (zb, part, point, dir, size = 1) => {
    const bi = PART_BONE[part]; if (bi == null || !zb.bones || !point || !dir) return;
    const bone = zb.bones[bi];
    zb.mesh.updateMatrixWorld(true);
    const n = _wp.copy(dir).negate(); if (n.lengthSq() < 1e-8) return; n.normalize();
    _wq.setFromUnitVectors(_wz, n);
    const r = Math.min(0.06, 0.028 + 0.012 * size);
    _wm.compose(_ws.copy(point).addScaledVector(n, -0.012), _wq, _wp.set(r, r, r * 0.38));
    const local = new Z.M.Matrix4().copy(bone.matrixWorld).invert().multiply(_wm);
    const list = zb.wounds || (zb.wounds = []);
    if (list.length >= WPER) list.shift();
    list.push({ bi, local });
  };
  function buildWounds() {
    const geo = Z.Geo.sphere(1, 8, 6);
    const mat = new THREE.MeshStandardMaterial({ color: 0x3d0606, roughness: 0.22, metalness: 0.0 });
    mat.name = 'zombieWound';
    woundMesh = new Z.S.InstancedMesh(geo, mat, WCAP); woundMesh.count = 0; woundMesh.frustumCulled = false; woundMesh.userData.decor = true;
    ZM.scene.add(woundMesh);
  }
  ZM.woundCount = () => (woundMesh ? woundMesh.count : 0);
  function updateWounds(camPos) {
    let n = 0;
    const put = (zb, mesh) => {
      if (!zb.wounds || !zb.wounds.length || !mesh || !mesh.visible || n >= WCAP) return;
      if (camPos && mesh.position.distanceToSquared(camPos) > 70 * 70) return;
      if (!woundMesh) buildWounds();
      mesh.updateMatrixWorld(true);
      for (const w of zb.wounds) { if (n >= WCAP) break; _wm.multiplyMatrices(zb.bones[w.bi].matrixWorld, w.local); woundMesh.setMatrixAt(n++, _wm); }
    };
    for (const zb of ZM.list) put(zb, zb.mesh);
    for (const c of ZM.corpses) put(c.zb, c.mesh);
    if (woundMesh) { woundMesh.count = n; if (n) woundMesh.instanceMatrix.needsUpdate = true; }
  }
  const pa = new Z.M.Vector3(), pb = new Z.M.Vector3();
  function raySegDist(o, d, a, b, out) {
    // closest distance between ray o+t d and segment ab; returns [dist, t]
    const u = d, v = _v2.subVectors(b, a), w = _v3.subVectors(o, a);
    const A = 1, Bv = u.dot(v), C = v.dot(v), D = u.dot(w), Ev = v.dot(w), den = A * C - Bv * Bv;
    let sc, tc;
    if (den < 1e-8) { sc = 0; tc = Ev / C; } else { sc = (Bv * Ev - C * D) / den; tc = (A * Ev - Bv * D) / den; }
    tc = clamp(tc, 0, 1); sc = Math.max(0, (tc * Bv - D) / A);
    out.copy(o).addScaledVector(u, sc);
    const cp = _v.copy(a).addScaledVector(v, tc);
    return [out.distanceTo(cp), sc];
  }
  ZM.raySeg = raySegDist;
  // the same rods on the bones of anybody who stands on this skeleton (raiders, survivors, militia: npcs.js)
  ZM.bodyHit = (u, o, d, maxD) => {
    const b = u.bones, H = u.dims.H, cx = u.pos.x - o.x, cy = u.pos.y + H * 0.5 - o.y, cz = u.pos.z - o.z, tc = cx * d.x + cy * d.y + cz * d.z; if (tc < -1 || tc > maxD + 2 || cx * cx + cy * cy + cz * cz - tc * tc > H * H * 0.55) return null;
    u.mesh.updateMatrixWorld(true); let best = null;
    for (const [name, b0, b1, rad0, region] of CAPS) {
      const rad = rad0 * (name === 'torso' ? 1.12 : 1.06); b[b0].getWorldPosition(pa); if (b1 != null) b[b1].getWorldPosition(pb); else { pb.copy(pa).add(_v.set(0, 0.16 * (u.dims.hs || 1), 0)); pa.y += 0.03; }
      const [dd, t] = raySegDist(o, d, pa, pb, hitP); if (dd < rad && t < maxD && (!best || t < best.t)) best = { t, region, part: name, point: hitP.clone() };
    }
    return best;
  };
  const hitP = new Z.M.Vector3();
  ZM.rayHit = (o, d, maxD, ignore) => {
    let best = null;
    for (const zb of ZM.list) {
      if (!zb.alive || zb.rise > 0.6 || (ignore && ignore.has(zb))) continue;
      // quick bounding sphere test
      const cx = zb.pos.x - o.x, cy = zb.pos.y + zb.dims.H * 0.5 - o.y, cz = zb.pos.z - o.z;
      const tc = cx * d.x + cy * d.y + cz * d.z; if (tc < 0 || tc > maxD + 2) continue;
      const perp2 = cx * cx + cy * cy + cz * cz - tc * tc; const rr = zb.dims.H * 0.72; if (perp2 > rr * rr) continue;
      zb.mesh.updateMatrixWorld(true);
      // Check destructible Juggernaut / Apex weak-point nodules first with exact sphere-surface hit distance!
      if (zb.weakpoints) {
        for (const wp of zb.weakpoints) {
          if (wp.broken) continue;
          zb.bones[wp.bone].getWorldPosition(pa);
          pa.x += wp.off[0]; pa.y += wp.off[1]; pa.z += wp.off[2];
          const wx = pa.x - o.x, wy = pa.y - o.y, wz = pa.z - o.z;
          const wt = wx * d.x + wy * d.y + wz * d.z;
          if (wt > -wp.rad && wt < maxD + wp.rad) {
            const wd2 = wx * wx + wy * wy + wz * wz - wt * wt;
            if (wd2 < wp.rad * wp.rad) {
              const hitT = Math.max(0.01, wt - Math.sqrt(Math.max(0, wp.rad * wp.rad - wd2)));
              if (hitT < maxD && (!best || hitT < best.t)) {
                best = { zb, t: hitT, region: 'weakpoint', part: wp.id, wp, point: o.clone().addScaledVector(d, hitT) };
              }
            }
          }
        }
      }
      for (const [name, b0, b1, rad0, region] of CAPS) {
        if (name === 'head' && zb.removed.head) continue;
        const rad = rad0 * (zb.base.heavy ? 1.45 : 1) * (name === 'torso' ? zb.spec.bulk * (zb.spec.belly > 1.3 ? 1.3 : 1) : 1);
        zb.bones[b0].getWorldPosition(pa);
        if (b1 != null) zb.bones[b1].getWorldPosition(pb); else { pb.copy(pa).add(_v.set(0, 0.16 * zb.dims.hs, 0)); pa.y += 0.03; }
        if (name === 'lUA' && zb.spec.missingL === 'arm' || name === 'rUA' && zb.spec.missingR === 'arm') continue;
        const [dd, t] = raySegDist(o, d, pa, pb, hitP);
        if (dd < rad && t < maxD && (!best || t < best.t)) best = { zb, t, region, part: name, point: hitP.clone() };
      }
    }
    return best;
  };

  // ---------------------------------------------------------------- dismemberment, detached flying 3D gibs and death
  ZM.gibs = [];
  // a torn end: lumps of flesh round a splintered bone, along +y, one unit across
  let torn = null, tornMat = null;
  function tornEnd(rad) {
    if (!torn) {
      const S = Z.Sculpt, r = S.run(S.nets((x, y, z) => { const n = S.noise(x * 2.6, y * 2.6, z * 2.6) * 0.20 + S.noise(x * 6, y * 6, z * 6) * 0.10; return S.smin(S.ell(x, y, z, 0.98, 0.42, 0.98) + n, S.cap(x, y, z, 0.08, 0, 0.05, 0.10, 0.62 + 0.14 * S.noise(x * 7, 1, z * 7), 0.02, 0.30, 0.24), 0.10); }, [-1.4, -0.7, -1.4, 1.4, 1.2, 1.4], 0.19)), c = new Float32Array(r.n * 3);
      for (let i = 0; i < r.n; i++) { const bone = Math.hypot(r.pos[i * 3] - 0.09, r.pos[i * 3 + 2] - 0.04) < 0.42 && r.pos[i * 3 + 1] > 0.36, k = (0.4 + 0.6 * r.ao[i]) * (0.75 + 0.5 * Math.abs(S.noise(r.pos[i * 3] * 5, 3, r.pos[i * 3 + 2] * 5))); c[i * 3] = bone ? 0.52 * k : 0.20 * k; c[i * 3 + 1] = bone ? 0.42 * k : 0.018 * k; c[i * 3 + 2] = bone ? 0.30 * k : 0.014 * k; }
      torn = new Z.S.BufferGeometry(); torn.setAttribute('position', new Z.S.BufferAttribute(r.pos, 3)); torn.setAttribute('normal', new Z.S.BufferAttribute(r.nor, 3)); torn.setAttribute('uv', new Z.S.BufferAttribute(new Float32Array(r.n * 2), 2)); torn.setAttribute('color', new Z.S.BufferAttribute(c, 3)); torn.setIndex(new Z.S.BufferAttribute(Uint16Array.from(r.idx), 1)); torn.userData.shared = true;
      tornMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26 });
    }
    const m = new Z.S.Mesh(torn, tornMat); m.scale.setScalar(rad); m.castShadow = true; return m;
  }
  const TEAR = { head: 0.062, lUA: 0.062, rUA: 0.062, lFA: 0.046, rFA: 0.046, lSh: 0.060, rSh: 0.060 };
  // the part itself comes off, with its own skin, sleeve or hair: every triangle that hangs on that bone or below it
  function cutPart(zb, bi) {
    const g = zb.mesh.geometry, P = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index; if (!P || !si || !sw || !ix || !zb.mesh.skeleton) return null;
    const bones = zb.bones, own = bones.map(q => { for (let p = q; p; p = p.parent) if (p === bones[bi]) return 1; return 0; }), inv = zb.mesh.skeleton.boneInverses && zb.mesh.skeleton.boneInverses[bi]; if (!inv) return null;
    const mats = Array.isArray(zb.mesh.material) ? zb.mesh.material : [zb.mesh.material], grp = g.groups && g.groups.length ? g.groups : [{ start: 0, count: ix.count, materialIndex: 0 }], map = new Map(), idx = [], src = [], groups = [];
    const mine = (v) => { let w = 0; for (let k = 0; k < 4; k++) if (own[si.array[v * 4 + k]]) w += sw.array[v * 4 + k]; return w > 0.5 * (sw.normalized && sw.array.BYTES_PER_ELEMENT < 4 ? (sw.array.BYTES_PER_ELEMENT === 1 ? 255 : 65535) : 1); };
    for (const q of grp) { const from = idx.length; for (let i = q.start; i < q.start + q.count; i += 3) { const a = ix.array[i], b = ix.array[i + 1], c = ix.array[i + 2]; if (!mine(a) || !mine(b) || !mine(c)) continue; for (const v of [a, b, c]) { let n = map.get(v); if (n === undefined) { n = src.length; map.set(v, n); src.push(v); } idx.push(n); } } if (idx.length > from) groups.push([from, idx.length - from, q.materialIndex || 0]); }
    if (idx.length < 60) return null;
    const out = new Z.S.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color', 'aBody']) { const A = g.attributes[k]; if (!A) continue; const w = A.itemSize, arr = new A.array.constructor(src.length * w); for (let i = 0; i < src.length; i++) for (let q = 0; q < w; q++) arr[i * w + q] = A.array[src[i] * w + q]; out.setAttribute(k, new Z.S.BufferAttribute(arr, w, A.normalized)); }
    out.setIndex(new Z.S.BufferAttribute(src.length > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), 1)); out.applyMatrix4(inv); for (const q of groups) out.addGroup(q[0], q[1], q[2]);
    const m = new Z.S.Mesh(out, mats.length > 1 ? mats : mats[0]); return m;
  }
  function spawnGib(pos, part, zb, m, quat, size) {
    if (!ZM.scene) return;
    if (!m) { m = tornEnd(0.09); }
    else { m.quaternion.copy(quat); m.scale.copy(size); const cap = tornEnd(TEAR[part] || 0.05); if (part !== 'head') cap.position.y = 0.01; else cap.rotation.x = Math.PI; m.add(cap); }
    m.position.copy(pos); m.castShadow = true;
    ZM.scene.add(m);
    const vel = new Z.M.Vector3((Math.random() - 0.5) * 4.2, 2.8 + Math.random() * 2.6, (Math.random() - 0.5) * 4.2);
    ZM.gibs.push({ m, v: vel, r: new Z.M.Vector3(6 + Math.random() * 8, 5 + Math.random() * 7, 4 + Math.random() * 6), t: 0, bounced: false });
    while (ZM.gibs.length > 24) { const old = ZM.gibs.shift(); ZM.scene.remove(old.m); dropGib(old.m); }
  }
  const dropGib = (m) => { if (m.geometry !== torn) m.geometry.dispose(); };
  ZM.sever = (zb, part) => {
    const s = zb.spec, b = zb.bones;
    let severed = null, boneIdx = -1;
    const at = { head: B.head, lFA: B.lFA, lUA: B.lUA, rFA: B.rFA, rUA: B.rUA, lSh: B.lSh, rSh: B.rSh }[part], piece = at != null ? cutPart(zb, at) : null, bq = new Z.M.Quaternion(), bs = new Z.M.Vector3(1, 1, 1);
    if (piece) { zb.mesh.updateMatrixWorld(true); b[at].getWorldQuaternion(bq); b[at].getWorldScale(bs); }
    if (part === 'head' && !zb.removed.head) { zb.removed.head = true; b[B.head].scale.setScalar(0.001); severed = 'head'; boneIdx = B.head; }
    else if ((part === 'lFA' || part === 'lUA') && !s.missingL) { s.missingL = part === 'lUA' ? 'arm' : 'fore'; boneIdx = part === 'lUA' ? B.lUA : B.lFA; b[boneIdx].scale.setScalar(0.001); severed = part; }
    else if ((part === 'rFA' || part === 'rUA') && !s.missingR) { s.missingR = part === 'rUA' ? 'arm' : 'fore'; boneIdx = part === 'rUA' ? B.rUA : B.rFA; b[boneIdx].scale.setScalar(0.001); severed = part; }
    else if ((part === 'lSh' || part === 'rSh') && !s.legless && zb.type !== 'boss') { boneIdx = part === 'lSh' ? B.lSh : B.rSh; b[boneIdx].scale.setScalar(0.001); s.legless = true; zb.type = 'crawler'; zb.speed *= 0.45; severed = part; }
    if (severed && boneIdx >= 0) {
      const gp = new Z.M.Vector3();
      zb.mesh.updateMatrixWorld(true);
      b[boneIdx].getWorldPosition(gp);
      spawnGib(gp, severed, zb, piece, bq, bs);
      const up = b[boneIdx].parent; if (up && up.add) { const cap = tornEnd(TEAR[severed] || 0.05); cap.position.copy(b[boneIdx].position); if (severed !== 'head') { cap.rotation.x = Math.PI; } up.add(cap); } // what is left behind
    } else if (piece) piece.geometry.dispose();
    return severed;
  };

  // ---------------------------------------------------------------- verlet ragdolls
  // particle indices: 0 pelvis, 1 chest, 2 head, 3 lShoulder, 4 lElbow, 5 lHand, 6 rShoulder, 7 rElbow, 8 rHand, 9 lHip, 10 lKnee, 11 lFoot, 12 rHip, 13 rKnee, 14 rFoot
  const RP = [B.root, B.neck, B.head, B.lUA, B.lFA, B.lH, B.rUA, B.rFA, B.rH, B.lTh, B.lSh, B.lF, B.rTh, B.rSh, B.rF];
  const RMIN = [[0, 2, 0.75], [2, 11, 0.55], [2, 14, 0.55], [11, 14, 0.45], [10, 13, 0.45], [5, 8, 0.3], [2, 5, 0.3], [2, 8, 0.3]];
  const RC = [[0, 1], [1, 2], [1, 3], [1, 6], [3, 6], [0, 9], [0, 12], [9, 12], [3, 9], [6, 12], [3, 12], [6, 9], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14], [0, 3], [0, 6], [2, 3], [2, 6]];
  // a loose body made from the pose it is in now. tone: how long (seconds) the muscles hold that pose
  function makeRag(zb, impulse, hitPoint, tone = 0.5) {
    zb.mesh.updateMatrixWorld(true);
    const pts = RP.map(bi => { const p = new Z.M.Vector3(); zb.bones[bi].getWorldPosition(p); return { p, o: p.clone(), m: 1 }; });
    pts[2].p.add(_v.set(0, 0.1 * zb.dims.hs, 0)); pts[2].o.copy(pts[2].p);
    // feet/hands use the end of their bone
    const cons = RC.map(([a, b]) => [a, b, pts[a].p.distanceTo(pts[b].p)]);
    if (zb.rag) zb.rag.pts.forEach((q, i) => { pts[i].o.sub(q.p).add(q.o); }); // it was already falling: keep how it moved
    const h0 = zb.rag ? zb.rag.h : 1 / 60; // speeds are kept as the way gone in one step of this length
    // initial velocity from the impulse, stronger near the hit
    for (const q of pts) {
      const near = hitPoint ? 1 / (1 + q.p.distanceTo(hitPoint) * 3) : 0.5;
      q.o.addScaledVector(impulse, -(0.35 + near * 0.9) * h0);
      q.o.addScaledVector(zb.vel, -h0);
    }
    // Overhaul 14: limits that stop the body folding through itself (head into feet, legs crossing, arms collapsing)
    for (const [a, b, f] of RMIN) cons.push([a, b, pts[a].p.distanceTo(pts[b].p) * f, true]);
    // the pose at death, relative to the pelvis: held for a moment, then let go (no instant rag at the shot)
    const pose = pts.map(q => q.p.clone().sub(pts[0].p));
    return { zb, pts, cons, pose, tone, h: h0, t: 0, sleep: 0, mesh: zb.mesh, bones: zb.bones, rest: zb.rest, fade: 0 };
  }
  // the ragdoll is over: work out which way it lies, and hand the body back to the animation in the same pose
  const _qi = new Z.M.Quaternion(), _pv = new Z.M.Vector3();
  function endRag(zb) {
    const P = zb.rag.pts, b = zb.bones, root = b[B.root];
    const hx = P[1].p.x - P[0].p.x, hz = P[1].p.z - P[0].p.z;
    _v.subVectors(P[3].p, P[6].p); _v2.subVectors(P[1].p, P[0].p); _v3.crossVectors(_v, _v2); // out of the chest
    zb.upFront = _v3.y < 0;
    if (hx * hx + hz * hz > 0.01) zb.yaw = zb.upFront ? Math.atan2(hx, hz) : Math.atan2(-hx, -hz);
    zb.prevYaw = zb._lastYaw = zb.yaw; zb.turnK = 0; zb.moveK = 0; zb.gait = 0;
    zb.mesh.updateMatrixWorld(true); root.getWorldPosition(_pv); root.getWorldQuaternion(_qi);
    zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
    const c = Math.cos(zb.yaw), s = Math.sin(zb.yaw), dx = _pv.x - zb.pos.x, dy = _pv.y - zb.pos.y, dz = _pv.z - zb.pos.z;
    root.position.set(dx * c - dz * s, dy, dx * s + dz * c);
    _bq.copy(zb.mesh.quaternion).invert().multiply(_qi); root.quaternion.copy(_bq);
    zb.armP = new Float32Array(16); zb.hand = null;
    for (let i = 0; i < 2; i++) { const h = P[i ? 8 : 5].p, e = P[i ? 7 : 4].p, a = P[i ? 6 : 3].p; _v.subVectors(e, a); _v2.subVectors(h, a).normalize(); _v.addScaledVector(_v2, -_v.dot(_v2)); if (_v.lengthSq() < 1e-5) _v.set(0, 1, 0); _v.normalize(); zb.armP.set([h.x, h.y, h.z, _v.x, _v.y, _v.z, 0, 1], i * 8); }
    zb.rag = null; zb.fromRag = true; zb.poseMode = 1;
  }
  ZM.kill = (zb, impulse, hitPoint) => {
    zb.alive = false; if (Z.Audio && Z.Audio.deathCry && zb.pos) Z.Audio.deathCry(zb.pos, zb.type, zb.seed);
    const i = ZM.list.indexOf(zb); if (i >= 0) ZM.list.splice(i, 1);
    const rd = makeRag(zb, impulse, hitPoint); zb.rag = null;
    ZM.corpses.push(rd);
    while (ZM.corpses.length > (Z.quality ? Z.quality.corpses : 18)) disposeCorpse(ZM.corpses[0]);
    return rd;
  };
  function disposeCorpse(c) {
    if (c.zb.gone) c.zb.gone(); // a person's rifle goes with them (people.js)
    ZM.scene.remove(c.mesh); if (!c.mesh.userData.sharedGeo) c.mesh.geometry.dispose(); c.zb.mats.forEach(m => m.dispose()); if (c.mesh.skeleton) c.mesh.skeleton.dispose();
    const i = ZM.corpses.indexOf(c); if (i >= 0) ZM.corpses.splice(i, 1);
    stirNear(c);
  }
  // what lay on a body that is gone, or sinking away, comes down
  function stirNear(c) { const p = c.pts[0].p; for (const o of ZM.corpses) if (o !== c && o.sleep > 0 && o.pts[0].p.distanceToSquared(p) < 5) o.sleep = 0; }
  ZM.explodeCorpse = (rd, impulse) => { for (const q of rd.pts) { q.o.addScaledVector(impulse, -rd.h * (0.6 + Math.random())); } rd.sleep = 0; };
    const qW = new Z.M.Quaternion(), qP = new Z.M.Quaternion(), mBasis = new Z.M.Matrix4();
  const xA = new Z.M.Vector3(), yA = new Z.M.Vector3(), zA = new Z.M.Vector3();
  function setBoneWorld(bone, yDir, fwdHint) {
    // build a world rotation whose local +Y points along yDir, with local +Z close to fwdHint
    yA.copy(yDir).normalize();
    zA.copy(fwdHint).addScaledVector(yA, -fwdHint.dot(yA)); if (zA.lengthSq() < 1e-6) zA.set(0, 0, 1).addScaledVector(yA, -yA.z); zA.normalize();
    xA.crossVectors(yA, zA).normalize();
    mBasis.makeBasis(xA, yA, zA); qW.setFromRotationMatrix(mBasis);
    bone.parent.getWorldQuaternion(qP); bone.quaternion.copy(qP.invert().multiply(qW));
    bone.updateMatrixWorld(true);
  }
  const _fl = new Z.M.Vector3();
  ZM.updateRagdolls = (dt) => {
    { // walking through the dead moves them
      const G = Z.Game, P = G && G.P; if (P && !(Z.Vehicles && Z.Vehicles.active)) for (const rd of ZM.corpses) if (!rd.fade && rd.pts[0].p.distanceToSquared(P.pos) < 4 && Z.Contact.nudge(rd, P.pos.x, P.pos.z, P.pos.y, P.vel.x, P.vel.z, 0.38, 0.3, dt)) stirNear(rd);
    }
    for (let ci = ZM.corpses.length - 1; ci >= 0; ci--) {
      const rd = ZM.corpses[ci];
      rd.t += dt;
      if (rd.t > 40) { if (!rd.fade) { rd.fade = 1e-3; stirNear(rd); } rd.fade += dt * 0.25; rd.mesh.position.y -= dt * 0.15; if (rd.fade > 1) { disposeCorpse(rd); continue; } }
      if (rd.sleep > 1.2) continue;
      stepRag(rd, dt); poseRag(rd);
    }
  };
  // Polish: a body falls the same way whatever the frame rate (it used to float down at 144 frames a second)
  function stepRag(rd, dt) { const n = Math.min(4, Math.max(1, Math.ceil(dt * 29))), h = Math.min(dt / n, 1 / 24); for (let i = 0; i < n; i++) ragStep(rd, h); }
  // knees only bend back and elbows only bend forward
  const HINGE = [[9, 10, 11, 1], [12, 13, 14, 1], [3, 4, 5, -1], [6, 7, 8, -1]];
  function hinges(P) {
    _v.subVectors(P[3].p, P[6].p); _v2.subVectors(P[1].p, P[0].p); _v3.crossVectors(_v, _v2); const l = _v3.length(); if (l < 1e-5) return; _v3.divideScalar(l);
    for (const [a, b, c, s] of HINGE) {
      const A = P[a].p, K = P[b].p, C = P[c].p, d = ((K.x - (A.x + C.x) / 2) * _v3.x + (K.y - (A.y + C.y) / 2) * _v3.y + (K.z - (A.z + C.z) / 2) * _v3.z) * s; if (d >= 0) continue;
      const k = -d * 0.35 * s; for (const [q, w] of [[P[b], 1], [P[a], -0.5], [P[c], -0.5]]) { const x = _v3.x * k * w, y = _v3.y * k * w, z = _v3.z * k * w; q.p.x += x; q.p.y += y; q.p.z += z; q.o.x += x; q.o.y += y; q.o.z += z; }
    }
  }
  function ragStep(rd, sdt) {
      const W = Z.World, g = -16 * sdt * sdt, f60 = sdt * 60, keep = sdt / rd.h, dt = sdt; rd.h = sdt;
      if (rd.zb.rag === rd) rd.t += dt;
      let motion = 0; const air = Math.pow(rd.motion < 6e-4 && rd.t > 1 ? 0.88 : 0.972, f60) * keep, airY = Math.pow(0.978, f60) * keep; // nearly still: let it settle
      for (const q of rd.pts) {
        const vx = (q.p.x - q.o.x) * air, vy = (q.p.y - q.o.y) * airY, vz = (q.p.z - q.o.z) * air;
        q.o.copy(q.p); q.p.x += vx; q.p.y += vy + g; q.p.z += vz;
        motion += vx * vx + vy * vy + vz * vz;
      }
      motion /= f60 * f60;
      // Round 9: bodies in the river float low (the chest and head a little higher than the legs), are slowed by
      // the water and drift downstream with the current until they catch on the bank
      if (W.waterAt) {
        const rv = W.riverInfo(rd.pts[0].p.x, rd.pts[0].p.z);
        if (rv.dist < rv.hw + W.WATER_REACH + 2) {
          for (let i = 0; i < rd.pts.length; i++) {
            const q = rd.pts[i], wy = W.waterAt(q.p.x, q.p.z);
            if (wy == null || q.p.y >= wy) continue;
            const sub = clamp((wy - q.p.y) / 0.25, 0, 1), dens = i <= 2 ? 0.75 : 0.96;
            if (!rd.wet && q.o.y - q.p.y > 0.05 && Z.Water) { rd.wet = true; Z.Water.splash(q.p, wy, (q.o.y - q.p.y) / sdt, 0.8); }
            q.p.y += sub * 16 / dens * sdt * sdt;
            W.flowAt(q.p.x, q.p.z, _fl);
            const dr = Math.min(1, sdt * 2.4 * sub), fx = q.p.x - q.o.x, fy = q.p.y - q.o.y, fz = q.p.z - q.o.z;
            q.o.x = q.p.x - (fx * (1 - dr) + _fl.x * sdt * dr); q.o.y = q.p.y - fy * (1 - dr); q.o.z = q.p.z - (fz * (1 - dr) + _fl.z * sdt * dr);
          }
        }
      }
      // muscle tone fading out over half a second: the body keeps its last pose and then goes limp
      if (rd.pose && rd.t < rd.tone) {
        const w = (1 - rd.t / rd.tone) * (1 - rd.t / rd.tone) * 0.22 * Math.min(2, f60), P0 = rd.pts[0].p;
        for (let i = 1; i < rd.pts.length; i++) {
          const q = rd.pts[i], tp = rd.pose[i];
          const ex = (P0.x + tp.x - q.p.x) * w, ey = (P0.y + tp.y - q.p.y) * w, ez = (P0.z + tp.z - q.p.z) * w;
          q.p.x += ex; q.p.y += ey; q.p.z += ez; q.o.x += ex; q.o.y += ey; q.o.z += ez;
        }
      }
      const rub = Math.pow(0.42, Math.max(0.35, Math.min(2, f60)));
      for (let it = 0, its = f60 < 0.7 ? 4 : 7; it < its; it++) {
        if (it & 1) hinges(rd.pts);
        for (const [a, b, L, lim] of rd.cons) {
          const A = rd.pts[a].p, Bp = rd.pts[b].p, dx = Bp.x - A.x, dy = Bp.y - A.y, dz = Bp.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          if (lim && d >= L) continue;
          const k = (d - L) / d * 0.5;
          A.x += dx * k; A.y += dy * k; A.z += dz * k; Bp.x -= dx * k; Bp.y -= dy * k; Bp.z -= dz * k;
        }
        for (const q of rd.pts) {
          const gy = W.groundAt(q.p.x, q.p.z, q.p.y + 0.3) + 0.05;
          if (q.p.y < gy) {
            const impactV = q.o.y - q.p.y;
            q.p.y = gy;
            const fx = q.p.x - q.o.x, fz = q.p.z - q.o.z;
            q.o.x = q.p.x - fx * rub; q.o.z = q.p.z - fz * rub;
            if (impactV > 0.08 * f60 && !rd._thudded) { rd._thudded = true; Z.Audio && Z.Audio.thud && Z.Audio.thud(q.p, 0.55); }
          }
          W.pushOut(q.p, 0.08, q.p.y - 0.2, 0.4);
        }
      }
      // limp bodies lie on each other, not in each other
      Z.Contact.pile(rd, ZM.corpses);
      // at rest: no joint has got anywhere in the last third of a second, whatever small trembling goes on in a heap
      rd.motion = motion; rd.markT = (rd.markT || 0) + dt;
      if (!rd.mark || rd.markT > 0.33) { let far = rd.mark ? 0 : 9; if (rd.mark) rd.pts.forEach((q, i) => { far = Math.max(far, q.p.distanceToSquared(rd.mark[i])); rd.mark[i].copy(q.p); }); else rd.mark = rd.pts.map(q => q.p.clone()); rd.still = far < 1.6e-4 * (1 + clamp(rd.t - 4, 0, 6)); /* the longer it has lain there, the less a slow creep keeps it awake */ rd.markT = 0; }
      if (motion < 1e-6 || (rd.still && rd.t > 1.5)) rd.sleep += dt; else rd.sleep = 0;
  }
  // drive bones from particles. The mesh itself sits at the hips, because the renderer decides whether to draw it,
  // and with which shadows, by where the mesh is (at 0, 0, 0 a body only showed while the map's centre was in view).
  function poseRag(rd) {
      const P = rd.pts, bones = rd.bones, mesh = rd.mesh;
      const pel = P[0].p, chest = P[1].p;
      const right = _v.subVectors(P[3].p, P[6].p).normalize(); // l shoulder - r shoulder (local +x is left)
      const spineDir = _v2.subVectors(chest, pel).normalize();
      const fwdV = new Z.M.Vector3().crossVectors(right, spineDir).normalize();
      mesh.position.copy(pel); mesh.rotation.set(0, 0, 0); mesh.updateMatrixWorld(true);
      bones[B.root].position.set(0, 0, 0);
      bones[B.root].quaternion.identity(); bones[B.root].updateMatrixWorld(true);
      setBoneWorld(bones[B.root], spineDir, fwdV);
      setBoneWorld(bones[B.spine], spineDir, fwdV);
      setBoneWorld(bones[B.chest], spineDir, fwdV);
      setBoneWorld(bones[B.neck], _v3.subVectors(P[2].p, chest), fwdV);
      bones[B.head].quaternion.identity(); bones[B.head].updateMatrixWorld(true);
      const limb = (bone, a, b) => { setBoneWorld(bones[bone], _v3.subVectors(P[a].p, P[b].p), fwdV); };
      limb(B.lUA, 3, 4); limb(B.lFA, 4, 5); limb(B.rUA, 6, 7); limb(B.rFA, 7, 8);
      limb(B.lTh, 9, 10); limb(B.lSh, 10, 11); limb(B.rTh, 12, 13); limb(B.rSh, 13, 14);
  }
})();
