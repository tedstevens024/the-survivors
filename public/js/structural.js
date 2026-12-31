// ============================================================================
// STRUCTURAL INTEGRITY, MATERIAL TIERS, COLLAPSE PHYSICS & 3D POWER GRID
// Valheim / 7 Days to Die style load-bearing stress solver + visible catenary
// 3D power cables linking Generators to powered defenses, traps & floodlights.
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp, lerp } = Z;
  const ST = (Z.Structural = {
    showOverlay: false,
    debris: [],
    cables: [],
    collapseQueue: [],
    powerStats: { generators: 0, capacity: 0, load: 0, connected: 0 },
  });

  // Authentic Valheim Structural Material Tiers:
  // Grounded pieces start at maxSupport (Blue). Vertical stacking loses vertLoss per step;
  // horizontal cantilevers lose horizLoss per span. Stone (Cobblestone) excels vertically
  // (1000 maxSupport) and transfers full support into wood/roofs resting on it, but snaps
  // horizontally without a pillar/arch beneath it — just like Valheim! Forged Steel (Iron-Reinforced)
  // transfers massive 1500 support across huge towers and wide bridges.
  ST.TIERS = [
    {
      id: 0, name: 'Wood', short: 'WOOD',
      hpMul: 1.0, maxSupport: 100, minSupport: 10, vertLoss: 0.125, horizLoss: 0.22,
      need: { planks: 2, nails: 1 }, ptsCost: 200,
      color: 0x9b7a54, rough: 0.85, metal: 0.04,
    },
    {
      id: 1, name: 'Cobblestone', short: 'STONE',
      hpMul: 2.2, maxSupport: 1000, minSupport: 100, vertLoss: 0.125, horizLoss: 1.0,
      need: { stone: 2 }, altNeed: { scrap: 3, planks: 1 }, ptsCost: 450,
      color: 0x7d7a73, rough: 0.92, metal: 0.06,
    },
    {
      id: 2, name: 'Reinforced Concrete', short: 'CONCRETE',
      hpMul: 3.7, maxSupport: 1200, minSupport: 80, vertLoss: 0.085, horizLoss: 0.20,
      need: { scrap: 4, wire: 1 }, ptsCost: 850,
      color: 0x8d9092, rough: 0.82, metal: 0.14,
    },
    {
      id: 3, name: 'Forged Steel', short: 'STEEL',
      hpMul: 6.0, maxSupport: 1500, minSupport: 20, vertLoss: 0.0625, horizLoss: 0.10,
      need: { scrap: 5, parts: 1 }, ptsCost: 1400,
      color: 0x5c6670, rough: 0.38, metal: 0.88,
    },
  ];

  let tierMats = null;
  let cableMatOn = null, cableMatOff = null, sparkMat = null;
  function getTierMat(tierIdx) {
    if (!tierMats) {
      const T = Z.T;
      tierMats = [
        new THREE.MeshStandardMaterial({ map: T.wood, normalMap: T.woodN, color: new Z.M.Color(0.95, 0.9, 0.82), roughness: 0.86, metalness: 0.02 }),
        new THREE.MeshStandardMaterial({ map: T.rock, normalMap: T.rockN, color: new Z.M.Color(0.86, 0.84, 0.78), roughness: 0.92, metalness: 0.05 }),
        new THREE.MeshStandardMaterial({ map: T.concrete, normalMap: T.concreteN, color: new Z.M.Color(0.88, 0.89, 0.90), roughness: 0.84, metalness: 0.12 }),
        new THREE.MeshStandardMaterial({ map: T.gunmetal, normalMap: T.gunmetalN, color: new Z.M.Color(0.76, 0.82, 0.88), roughness: 0.36, metalness: 0.88, envMapIntensity: 1.0 }),
      ];
      cableMatOn = new THREE.MeshStandardMaterial({ color: 0x22262c, emissive: new Z.M.Color(0.28, 0.72, 1.0), emissiveIntensity: 0.55, roughness: 0.55, metalness: 0.4 });
      cableMatOff = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.82, metalness: 0.15 });
      sparkMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(1.4, 2.8, 4.0), toneMapped: false });
    }
    return tierMats[clamp(tierIdx | 0, 0, 3)];
  }
  ST.getTierMat = getTierMat;

  // Smooth Valheim-authentic stability color ramp:
  // Grounded = Cyan-Blue -> Green -> Yellow-Green -> Amber Yellow -> Orange -> Deep Red (critical)
  ST.colorFor = (stability, grounded) => {
    if (grounded) return [0.16, 0.78, 1.0];
    const s = clamp(stability || 0, 0, 1);
    if (s >= 0.72) {
      const k = (s - 0.72) / 0.28;
      return [lerp(0.58, 0.18, k), lerp(0.95, 0.96, k), lerp(0.22, 0.38, k)];
    }
    if (s >= 0.42) {
      const k = (s - 0.42) / 0.30;
      return [lerp(1.0, 0.58, k), lerp(0.84, 0.95, k), lerp(0.14, 0.22, k)];
    }
    if (s >= 0.18) {
      const k = (s - 0.18) / 0.24;
      return [1.0, lerp(0.42, 0.84, k), lerp(0.08, 0.14, k)];
    }
    const k = s / 0.18;
    return [lerp(0.88, 1.0, k), lerp(0.08, 0.42, k), lerp(0.06, 0.08, k)];
  };

  ST.labelFor = (s) => {
    const pct = Math.round(clamp(s.stability || 0, 0, 1) * 100);
    const tName = ST.TIERS[clamp(s.tier || 0, 0, 3)].short;
    const state = s.grounded ? 'GROUNDED' : pct >= 72 ? 'SOLID' : pct >= 42 ? 'STRESSED' : pct >= 18 ? 'WEAK' : 'CRITICAL';
    return `${tName} · ${pct}% ${state}`;
  };

  function applyOverlayTag(s) {
    if (!s || !s.mesh) return;
    const col = ST.colorFor(s.stability, s.grounded);
    s.mesh.traverse(o => {
      if (o.isMesh || o.isInstancedMesh) {
        o.userData = o.userData || {};
        o.userData.stabilityOverlay = col;
      }
    });
  }

  // Evaluate Valheim support transferred from piece b -> piece a (in absolute support units)
  function transferSupport(aDef, aTierIdx, ax, ay, az, b) {
    if (!b || b.def.trap || (b.support || 0) <= 0) return 0;
    const tierA = ST.TIERS[clamp(aTierIdx || 0, 0, 3)];
    const aSpan = Math.max(aDef.w || 1, aDef.d || 1) * 0.5;
    const bSpan = Math.max(b.def.w || 1, b.def.d || 1) * 0.5;
    const horiz = Math.hypot(ax - b.x, az - b.z);
    const dy = ay - b.y;
    const bTop = b.y + (b.def.h || 1);

    // 1. Direct vertical load bearing (piece a rests directly atop piece b: foundation, pillar, or wall)
    if (dy >= 0.16 && Math.abs(ay - bTop) <= 0.65 && horiz <= Math.max(aSpan, bSpan) + 0.92) {
      // Valheim material cap: stone/steel columns transfer up to full wood maxSupport into wood above!
      const incoming = Math.min(tierA.maxSupport, b.support);
      // Dedicated Support Pillars & grounded Foundations lose less vertical load (like Core Wood / Iron Beams)
      const pillarMul = (b.def.pillar || aDef.pillar) ? 0.65 : 1.0;
      const heightSteps = clamp(dy / 2.2, 0.35, 1.25);
      return incoming * Math.max(0, 1 - tierA.vertLoss * heightSteps * pillarMul);
    }

    // 2. Horizontal span / cantilever from adjacent structure at matching elevation
    if (Math.abs(dy) <= 0.65 && horiz <= (aSpan + bSpan) + 0.85) {
      // Pure stone (Cobblestone) cannot cantilever horizontally without support below — exact Valheim rule!
      if (tierA.horizLoss >= 0.99) return 0;
      const incoming = Math.min(tierA.maxSupport, b.support);
      const spanScale = clamp(horiz / Math.max(1.5, aSpan + bSpan), 0.72, 1.38);
      // Load-bearing pillars/walls beside a slab share slightly better cantilever transfer
      const braceMul = b.def.pillar ? 0.80 : 1.0;
      return incoming * Math.max(0, 1 - tierA.horizLoss * spanScale * braceMul);
    }
    return 0;
  }

  function normStability(support, tierIdx, grounded) {
    if (grounded) return 1.0;
    const tier = ST.TIERS[clamp(tierIdx || 0, 0, 3)];
    if (support < tier.minSupport) return 0;
    return clamp((support - tier.minSupport) / Math.max(1, tier.maxSupport - tier.minSupport), 0.06, 0.99);
  }

  // ---------------------------------------------------------------- Survival: what touches what, piece by piece
  // Every piece knows its neighbours and how it meets them: 1 it rests on the other, 2 it hangs on to its side, 3 it is
  // fastened to it (a door in its frame, a lamp on a wall). Strength runs from the ground through those joints, and each
  // one takes some of it, by material and by how far it reaches out.
  const surv = () => !!(Z.Builder && Z.Game && Z.Game.isSurvival && Z.Game.isSurvival()), REACH_LOSS = [0.30, 0.62, 0.24, 0.14];
  const boxOf = (d) => { const c = d.on === 'ceil'; return [(d.w || 1) / 2, c ? -d.h : 0, c ? 0 : d.h || 1, (d.d || 0.3) / 2, d.sub === 'tri' ? d.d / 6 : 0]; };
  // do two of them meet, seen from above? (their outlines, a hand's breadth wider)
  function near2(a, A, b, B, m) {
    const ca = Math.cos(a.yaw), sa = Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = Math.sin(b.yaw), ax = a.x + A[4] * sa, az = a.z + A[4] * ca, bx = b.x + B[4] * sb, bz = b.z + B[4] * cb, dx = bx - ax, dz = bz - az;
    const c = Math.abs(ca * cb + sa * sb), n = Math.abs(ca * sb - sa * cb); if (Math.abs(dx * ca - dz * sa) > A[0] + B[0] * c + B[3] * n + m || Math.abs(dx * sa + dz * ca) > A[3] + B[0] * n + B[3] * c + m) return false; return !(Math.abs(dx * cb - dz * sb) > B[0] + A[0] * c + A[3] * n + m || Math.abs(dx * sb + dz * cb) > B[3] + A[0] * n + A[3] * c + m);
  }
  // how `a` meets `b` (0: not at all)
  function meets(a, b) {
    const d = a.def, e = b.def; if (b.fill === a || (d.cls === 'fill' && a.host === b)) return 3; if (e.cls === 'fill' || e.cls === 'wallprop' || e.cls === 'step' || e.trap || (d.trap && !d.cls)) return 0;
    const A = boxOf(d), B = boxOf(e), a0 = a.y + A[1], a1 = a.y + A[2], b0 = b.y + B[1], b1 = b.y + B[2]; if (a0 > b1 + 0.14 || b0 > a1 + 0.14 || !near2(a, A, b, B, 0.08)) return 0;
    const prop = d.cls === 'prop' || (!d.cls && !BUILT[d.id]), under = e.cls === 'prop' || (!e.cls && !BUILT[e.id]); if (d.cls === 'wallprop' || d.on) return under ? 0 : 3; if (prop) return a0 > b1 - 0.32 ? 1 : 0; if (under) return 0;
    if (!near2(a, A, b, B, -0.04)) return 2; // they only touch
    if (a0 > b1 - Math.min(0.32, (b1 - b0) * 0.45) || (d.cls === 'deck' && (e.cls === 'beam' || (e.cls === 'brace' && a0 > b0 + 1)) && a0 > b0 - 0.1)) return 1; return e.cls === 'brace' || d.cls === 'brace' ? 1 : 2;
  }
  const BUILT = { plank: 1, foundation: 1, pillar: 1, roof: 1, sheet: 1, efence: 1, drawbridge: 1 };
  function given(a, b, k) {
    if (!(b.support > 0)) return 0; const t = clamp(a.tier || 0, 0, 3), T = ST.TIERS[t]; if (!a.def.cls && !b.def.cls && !(a.def.trap)) return transferSupport(a.def, t, a.x, a.y, a.z, b); // the older pieces hold each other as they always did
    const inc = Math.min(T.maxSupport, b.support); if (k === 3) return inc * 0.98; if (k === 1) return inc * (1 - T.vertLoss * clamp(Math.abs(a.y - b.y) / 2.2, 0.35, 1.25) * (a.def.pillar || b.def.pillar ? 0.65 : 1)); return inc * (1 - Math.min(0.95, REACH_LOSS[t] * clamp(Math.hypot(a.x - b.x, a.z - b.z) / 2.6, 0.5, 1.45)));
  }
  const grounds = (s) => { const d = s.def, W = Z.World, up = s.y - (W && W.heightAt ? W.heightAt(s.x, s.z) : 0); return up <= (d.base ? 1.9 : d.id === 'foundation' ? 1.05 : 0.42) && !(d.on === 'wall' || d.on === 'ceil') || !!s.onWorld || (!d.cls && (d.trap || d.id === 'bedroll')); };
  const join2 = (s) => { s.nb = []; for (const q of Z.Builder.around(s.x, s.z, 4.7)) { if (q === s || !q.nb) continue; const k = meets(s, q), j = meets(q, s); if (k) s.nb.push([q, k]); if (j) q.nb.push([s, j]); } };
  ST.part = (s) => { if (!s.nb) return; for (const q of Z.Builder.around(s.x, s.z, 4.8)) if (q !== s && q.nb) q.nb = q.nb.filter(e => e[0] !== s); s.nb = null; };
  function flow(list) {
    for (const s of list) { if (s.tier == null) s.tier = s.def.tier || 0; if (s.onWorld == null) s.onWorld = Z.Builder.worldUnder(s); if (!s.nb) join2(s); }
    const back = new Map(), Q = []; for (const s of list) { s.grounded = grounds(s); s.support = s.grounded ? ST.TIERS[clamp(s.tier, 0, 3)].maxSupport : 0; if (s.grounded) Q.push(s); for (const [q, k] of s.nb) { let L = back.get(q); if (!L) back.set(q, L = []); L.push([s, k]); } }
    for (let i = 0; i < Q.length && i < 200000; i++) { const b = Q[i], L = back.get(b); if (L) for (const [a, k] of L) { if (a.grounded) continue; const v = given(a, b, k); if (v > a.support + 0.25) { a.support = v; Q.push(a); } } }
    for (const s of list) { const T = ST.TIERS[clamp(s.tier, 0, 3)], was = s.stability; s.stability = normStability(s.support, s.tier, s.grounded); if (s.mesh && !s.pools) applyOverlayTag(s); if (ST.showOverlay && Math.abs(was - s.stability) > 0.01) Z.Builder.redraw(s); if (!s.grounded && s.support < T.minSupport && !s._collapsing) { s._collapsing = true; if (Z.Audio && Z.Audio.creak) Z.Audio.creak(new Z.M.Vector3(s.x, s.y + 0.5, s.z)); ST.collapseQueue.push({ s, t: 0.14 + Math.random() * 0.28 }); } }
    ST.rebuildPower();
  }

  // Recompute structural support across every player-built structure
  ST.recompute = () => {
    const list = (Z.Base && Z.Base.list) || [];
    const W = Z.World;
    if (list.length && surv()) { flow(list); return; }
    if (!list.length) {
      ST.rebuildPower();
      return;
    }

    // 1. Seed grounded structures directly anchored to terrain (Blue = full maxSupport)
    // IMPORTANT: use raw terrain W.heightAt (NOT W.groundAt) so 2nd-story pieces resting on Upper Floors aren't falsely grounded!
    for (const s of list) {
      if (s.tier == null) s.tier = s.def.tier || 0;
      const tier = ST.TIERS[clamp(s.tier, 0, 3)];
      const ty = W && W.heightAt ? W.heightAt(s.x, s.z) : 0;
      // Foundations have 1.1m slope-grounding pilings; other pieces ground only when resting on terrain itself
      const groundTol = s.def.id === 'foundation' ? 1.05 : 0.42;
      const onTerrain = (s.y - ty) <= groundTol;
      const isGroundTouch = onTerrain || s.def.trap || s.def.id === 'fire' || s.def.id === 'bedroll';
      s.grounded = !!isGroundTouch;
      s.support = s.grounded ? tier.maxSupport : 0;
      s.stability = s.grounded ? 1.0 : 0.0;
    }

    // 2. Bellman-Ford Valheim support relaxation (supports multi-story towers, pillars, cantilevers & bridges)
    const maxIters = 18;
    for (let iter = 0; iter < maxIters; iter++) {
      let changed = false;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (a.grounded || a.def.trap) continue;
        let best = a.support;
        for (let j = 0; j < list.length; j++) {
          if (i === j) continue;
          const cand = transferSupport(a.def, a.tier, a.x, a.y, a.z, list[j]);
          if (cand > best) best = cand;
        }
        if (best > a.support + 0.25) {
          a.support = best;
          changed = true;
        }
      }
      if (!changed) break;
    }

    // 3. Normalize to 0..1 stability, paint Valheim overlay tints & collapse anything below minSupport!
    for (const s of list) {
      const tier = ST.TIERS[clamp(s.tier || 0, 0, 3)];
      s.stability = normStability(s.support, s.tier, s.grounded);
      applyOverlayTag(s);
      if (!s.grounded && s.support < tier.minSupport && !s._collapsing) {
        s._collapsing = true;
        if (Z.Audio && Z.Audio.creak) Z.Audio.creak(new Z.M.Vector3(s.x, s.y + 0.5, s.z));
        ST.collapseQueue.push({ s, t: 0.14 + Math.random() * 0.28 });
      }
    }

    ST.rebuildPower();
  };

  // Evaluate exact Valheim stability of a build ghost BEFORE placing it
  ST.predictStability = (def, x, y, z, t, aim) => {
    const W = Z.World;
    if (surv()) {
      const s = { def, x, y, z, yaw: (aim && aim.yaw) || 0, tier: t || 0 }, T = ST.TIERS[clamp(s.tier, 0, 3)]; if (def.cls === 'fill' && aim) s.host = aim.host; s.onWorld = Z.Builder.worldUnder(s) || !!(aim && aim.wall && !aim.host); if (grounds(s)) return { support: T.maxSupport, stability: 1, grounded: true, ok: true };
      let best = 0; for (const b of Z.Builder.around(x, z, 4.7)) { const k = meets(s, b); if (k) best = Math.max(best, given(s, b, k)); } return { support: best, stability: normStability(best, s.tier, false), grounded: false, ok: best >= T.minSupport };
    }
    const tierIdx = clamp(def.tier || 0, 0, 3);
    const tier = ST.TIERS[tierIdx];
    const ty = W && W.heightAt ? W.heightAt(x, z) : 0;
    const groundTol = def.id === 'foundation' ? 1.05 : 0.42;
    if ((y - ty) <= groundTol || def.trap || def.id === 'fire' || def.id === 'bedroll') {
      return { support: tier.maxSupport, stability: 1.0, grounded: true, ok: true };
    }
    const list = (Z.Base && Z.Base.list) || [];
    let best = 0;
    for (const b of list) {
      const cand = transferSupport(def, tierIdx, x, y, z, b);
      if (cand > best) best = cand;
    }
    const stab = normStability(best, tierIdx, false);
    return { support: best, stability: stab, grounded: false, ok: best >= tier.minSupport };
  };

  // Spawn tumbling rigid-body debris chunks on collapse / destruction
  ST.spawnDebris = (s) => {
    const W = Z.World;
    if (!W || !W.scene) return;
    const mat = getTierMat(s.tier || 0);
    const n = 5 + ((Math.random() * 3) | 0);
    const w = s.def.w || 1.2, h = s.def.h || 1.2, d = s.def.d || 0.4;
    for (let i = 0; i < n; i++) {
      const cw = 0.16 + Math.random() * Math.min(0.45, w * 0.35);
      const ch = 0.12 + Math.random() * Math.min(0.35, h * 0.3);
      const cd = 0.10 + Math.random() * Math.min(0.30, Math.max(0.25, d));
      const geo = Z.Geo.box(cw, ch, cd);
      const mesh = new Z.S.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const px = s.x + (Math.random() - 0.5) * w * 0.6;
      const py = s.y + 0.2 + Math.random() * h * 0.85;
      const pz = s.z + (Math.random() - 0.5) * Math.max(0.4, d) * 0.6;
      mesh.position.set(px, py, pz);
      mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      W.scene.add(mesh);
      ST.debris.push({
        mesh,
        vel: new Z.M.Vector3((Math.random() - 0.5) * 4.2, 1.4 + Math.random() * 3.6, (Math.random() - 0.5) * 4.2),
        rot: new Z.M.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8),
        life: 5.5 + Math.random() * 2.5,
        halfH: ch * 0.5,
      });
    }
    // Cap active debris to maintain high FPS
    while (ST.debris.length > 48) {
      const old = ST.debris.shift();
      W.scene.remove(old.mesh);
      old.mesh.geometry && old.mesh.geometry.dispose();
    }
    if (Z.Audio && Z.Audio.collapse) Z.Audio.collapse(new Z.M.Vector3(s.x, s.y + h * 0.5, s.z));
    else if (Z.Audio && Z.Audio.thud) Z.Audio.thud(new Z.M.Vector3(s.x, s.y, s.z), 1.8);
    if (Z.Game && Z.Game.P) {
      const dist = Math.hypot(Z.Game.P.pos.x - s.x, Z.Game.P.pos.z - s.z);
      if (dist < 18) Z.Game.shake(0.35 * (1 - dist / 18));
    }
  };

  // Block-by-block upgrade (Wood -> Cobblestone -> Reinforced Concrete -> Forged Steel)
  ST.canUpgrade = (s) => {
    if (!s || !s.def || !s.def.upgradable) return null;
    const nextTier = (s.tier || 0) + 1;
    if (nextTier >= ST.TIERS.length) return null;
    return ST.TIERS[nextTier];
  };

  ST.upgrade = (s, game) => {
    const next = ST.canUpgrade(s);
    if (!next) return false;
    const have = game.have();
    const canMat = Object.keys(next.need).every(k => (have[k] || 0) >= next.need[k]);
    const canAlt = next.altNeed && Object.keys(next.altNeed).every(k => (have[k] || 0) >= next.altNeed[k]);
    const surv = game.isSurvival && game.isSurvival();
    if (canMat) {
      game.consume(next.need);
    } else if (canAlt) {
      game.consume(next.altNeed);
    } else if (!surv && game.points >= game.price(next.ptsCost)) {
      game.spend(next.ptsCost);
    } else {
      const matTxt = Object.entries(next.need).map(([k, n]) => `${n} ${Z.Prog.ITEMS[k].name}`).join(', ');
      game.msg(surv ? `Need ${matTxt} to upgrade to ${next.name}` : `Need ${matTxt} or ${game.price(next.ptsCost)} pts to upgrade to ${next.name}`);
      Z.Audio && Z.Audio.deny();
      return false;
    }

    s.tier = next.id;
    const oldMax = s.maxHp;
    s.maxHp = Math.round(s.def.hp * next.hpMul);
    s.hp = Math.min(s.maxHp, s.hp + (s.maxHp - oldMax) + s.maxHp * 0.25);

    // Swap structural meshes to the upgraded tier PBR material + bolt visible steel reinforcement gussets on Tier 2/3
    const newMat = getTierMat(s.tier);
    s.mesh.traverse(o => {
      if (o.isMesh && !o.userData.noTierSwap) o.material = newMat;
    });
    if (s.tier >= 2 && !s._gussetsAdded) {
      s._gussetsAdded = true;
      const gMat = getTierMat(3);
      const hw = (s.def.w || 1.2) * 0.48, hh = (s.def.h || 1.2) * 0.5, hd = Math.max(0.14, (s.def.d || 0.3) * 0.55);
      for (const sx of [-hw, hw]) {
        const post = new Z.S.Mesh(Z.World.boxGeo(0.11, s.def.h || 1.2, hd, 1), gMat);
        post.position.set(sx, hh, 0); post.castShadow = true; post.userData.noTierSwap = true;
        s.mesh.add(post);
      }
      const cap = new Z.S.Mesh(Z.World.boxGeo((s.def.w || 1.2) + 0.06, 0.09, hd + 0.04, 1), gMat);
      cap.position.set(0, (s.def.h || 1.2) + 0.02, 0); cap.castShadow = true; cap.userData.noTierSwap = true;
      s.mesh.add(cap);
    }
    if (s.col) s.col.mat = s.tier >= 3 ? 'metal' : s.tier >= 1 ? 'concrete' : 'wood';
    if (s.cols) s.cols.forEach(c => { c.mat = s.tier >= 3 ? 'metal' : s.tier >= 1 ? 'concrete' : 'wood'; });

    ST.recompute();
    Z.FX && Z.FX.sparkle && Z.FX.sparkle(new Z.M.Vector3(s.x, s.y + (s.def.h || 1) * 0.5, s.z), new Z.M.Color(1.0, 0.82, 0.35), 8);
    Z.Audio && Z.Audio.impact && Z.Audio.impact(new Z.M.Vector3(s.x, s.y + 0.8, s.z), s.tier >= 3 ? 'metal' : 'concrete');
    Z.Audio && Z.Audio.buy && Z.Audio.buy();
    game.addXP && game.addXP(25);
    game.msg(`Upgraded ${s.def.name} to ${next.name} (${s.maxHp} HP)`);
    return true;
  };

  // Visible 3D hanging catenary power cables connecting Generators -> Powered Defenses
  function clearCables() {
    const W = Z.World;
    for (const c of ST.cables) {
      if (W && W.scene) W.scene.remove(c);
      c.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    }
    ST.cables.length = 0;
  }

  function buildCableMesh(p0, p1, powered) {
    getTierMat(0);
    const g = new Z.S.Group();
    const segs = 9;
    const dist = p0.distanceTo(p1);
    const sag = clamp(dist * 0.09, 0.14, 1.15);
    const geos = [];
    const a = new Z.M.Vector3(), b = new Z.M.Vector3(), mid = new Z.M.Vector3(), dir = new Z.M.Vector3();
    const up = new Z.M.Vector3(0, 1, 0), q = new Z.M.Quaternion(), m4 = new Z.M.Matrix4();

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      a.lerpVectors(p0, p1, t0); a.y -= Math.sin(t0 * Math.PI) * sag;
      b.lerpVectors(p0, p1, t1); b.y -= Math.sin(t1 * Math.PI) * sag;
      const len = a.distanceTo(b);
      if (len < 0.005) continue;
      mid.addVectors(a, b).multiplyScalar(0.5);
      dir.subVectors(b, a).normalize();
      q.setFromUnitVectors(up, dir);
      m4.compose(mid, q, new Z.M.Vector3(1, 1, 1));
      const cg = Z.Geo.cylinder(0.014, 0.014, len + 0.015, 6);
      cg.applyMatrix4(m4);
      geos.push(cg.index ? cg.toNonIndexed() : cg);
    }
    if (geos.length) {
      const merged = Z.Geo.merge(geos);
      const mesh = new Z.S.Mesh(merged, powered ? cableMatOn : cableMatOff);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      g.add(mesh);
    }
    // Glowing connector node at endpoint when energized
    if (powered) {
      const node = new Z.S.Mesh(Z.Geo.sphere(0.036, 8, 6), sparkMat);
      node.position.copy(p1);
      g.add(node);
    }
    return g;
  }

  ST.rebuildPower = () => {
    clearCables();
    const list = (Z.Base && Z.Base.list) || [];
    const W = Z.World;
    const gens = list.filter(s => (s.def.powerGen > 0) && s.hp > 0 && s.switchOn !== false);
    const switches = list.filter(s => s.def.id === 'pswitch' && s.hp > 0);
    const consumers = list.filter(s => s.def.powerNeed > 0 && s.hp > 0);
    let capacity = 0, load = 0, connected = 0;

    for (const g of gens) {
      g.powerLeft = g.def.powerGen || 100;
      capacity += g.powerLeft;
    }
    // Check if any switch within 14m of a consumer is toggled OFF (cuts downstream circuit!)
    const cutBySwitch = (c) => {
      for (const sw of switches) {
        if (sw.switchOn === false && Math.hypot(sw.x - c.x, sw.z - c.z) < 14) return sw;
      }
      return null;
    };
    for (const c of consumers) {
      c.powered = false;
      c.powerSource = null;
      const blocker = cutBySwitch(c);
      // Find nearest generator/battery within 24m that has remaining watts
      let bestG = null, bestD = 24;
      for (const g of gens) {
        if (g.powerLeft < c.def.powerNeed) continue;
        const d = Math.hypot(c.x - g.x, c.z - g.z);
        if (d < bestD) { bestD = d; bestG = g; }
      }
      if (bestG) {
        const active = !blocker;
        if (active) {
          bestG.powerLeft -= c.def.powerNeed;
          c.powered = true;
          c.powerSource = bestG;
          load += c.def.powerNeed;
          connected++;
        }
        if (W && W.scene) {
          // Route visible sagging 3D copper cable through nearby Power Switch if one sits between generator & consumer!
          const relay = blocker || switches.find(sw => Math.hypot(sw.x - c.x, sw.z - c.z) < 14);
          const p0 = new Z.M.Vector3(bestG.x, bestG.y + (bestG.def.h || 1.0) * 0.92, bestG.z);
          const p1 = new Z.M.Vector3(c.x, c.y + Math.min(2.3, (c.def.h || 1.0) * 0.85), c.z);
          if (relay) {
            const pm = new Z.M.Vector3(relay.x, relay.y + 1.15, relay.z);
            const cA = buildCableMesh(p0, pm, true);
            const cB = buildCableMesh(pm, p1, active);
            W.scene.add(cA, cB); ST.cables.push(cA, cB);
          } else {
            const cable = buildCableMesh(p0, p1, active);
            W.scene.add(cable);
            ST.cables.push(cable);
          }
        }
      }
    }
    ST.powerStats = { generators: gens.length, capacity, load, connected };
  };

  ST.update = (dt) => {
    const W = Z.World;
    // Process staggered cascading structural collapse queue
    for (let i = ST.collapseQueue.length - 1; i >= 0; i--) {
      const q = ST.collapseQueue[i];
      q.t -= dt;
      if (q.t <= 0) {
        ST.collapseQueue.splice(i, 1);
        if (Z.Base && Z.Base.list.includes(q.s)) {
          if (surv() && (q.s.grounded || q.s.support >= ST.TIERS[clamp(q.s.tier || 0, 0, 3)].minSupport)) { q.s._collapsing = false; continue; } // (held again since)
          Z.Base.remove(q.s, true);
        }
      }
    }
    // Simulate falling/tumbling structural debris chunks
    for (let i = ST.debris.length - 1; i >= 0; i--) {
      const d = ST.debris[i];
      d.life -= dt;
      d.vel.y -= 18 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.rot.x * dt;
      d.mesh.rotation.y += d.rot.y * dt;
      d.mesh.rotation.z += d.rot.z * dt;
      const gy = W ? W.groundAt(d.mesh.position.x, d.mesh.position.z, d.mesh.position.y + 0.5) : 0;
      if (d.mesh.position.y < gy + d.halfH) {
        d.mesh.position.y = gy + d.halfH;
        d.vel.y = Math.abs(d.vel.y) * 0.28;
        d.vel.x *= 0.62;
        d.vel.z *= 0.62;
        d.rot.multiplyScalar(0.65);
        if (d.vel.y < 0.35) { d.vel.set(0, 0, 0); d.rot.set(0, 0, 0); }
      }
      if (d.life <= 0) {
        W && W.scene && W.scene.remove(d.mesh);
        d.mesh.geometry && d.mesh.geometry.dispose();
        ST.debris.splice(i, 1);
      }
    }
  };

  ST.clear = () => {
    const W = Z.World;
    clearCables();
    for (const d of ST.debris) {
      W && W.scene && W.scene.remove(d.mesh);
      d.mesh.geometry && d.mesh.geometry.dispose();
    }
    ST.debris.length = 0;
    ST.collapseQueue.length = 0;
    ST.powerStats = { generators: 0, capacity: 0, load: 0, connected: 0 };
  };
})();
