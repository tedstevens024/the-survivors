// Checks for the animals (animals.js): every kind is built whole; at any speed and on slopes a foot that is down stays
// where it was put and no leg is pulled longer than it is; shots are tested against the body as it stands; a killed animal
// falls on its side, lies there and goes in the end; nothing is left behind when the world is cleared.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 4 }); await H.boot(); const Z = H.Z, W = Z.World, BE = Z.Beasts, PO = Z.POIs, V = Z.M.Vector3; Z.Game.newWorld(5, true);
  const kinds = Object.keys(PO.WILD_DEFS); let bad = 0, big = 0; const tri = [];
  for (const k of kinds) { const m = BE.kind(k); tri.push(k + ' ' + Math.round(m.tri[0] / 100) / 10 + 'k/' + Math.round(m.tri[1] / 100) / 10 + 'k'); for (const g of [m.near, m.far]) { for (const n of ['position', 'normal', 'uv', 'color', 'aBody', 'skinWeight']) for (const v of g.attributes[n].array) if (!isFinite(v)) bad++; const w = g.attributes.skinWeight.array; for (let i = 0; i < w.length; i += 4) if (Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 1) > 0.01) bad++; } if (m.tri[0] > 34000 || m.tri[1] > 8000) big++; }
  ok(!bad && !big, `all ${kinds.length} kinds are whole and light enough: ${tri.join(', ')}`);
  // feet, on level ground and on a hill
  const P = Z.Game.P, X0 = P.pos.x + 40, Z0 = P.pos.z; let slide = 0, slideK = '', reach = 0, reachK = '', n = 0, over = 0; const v3 = new V();
  for (const k of kinds) { if (k.includes('raven')) continue; for (const hill of [0, 0.25]) for (const spd of [0.9, 2.4, PO.WILD_DEFS[k].spd]) {
    const a = PO.spawnWildlife(k, X0, Z0), r = a.rig, gr = (x, z) => 50 + hill * (z - Z0) + 0.05 * Math.sin(x * 2) * (hill ? 1 : 0), yaw = 0.35; a.pos.set(X0, 50, Z0); const was = [null, null, null, null]; const D = r.m.legs.map(l => l.b + 3);
    for (let i = 0; i < 260; i++) { a.pos.x += Math.sin(yaw) * spd / 60; a.pos.z += Math.cos(yaw) * spd / 60; a.pos.y = gr(a.pos.x, a.pos.z); BE.pose(a, yaw, spd, 1 / 60, { ground: gr }); if (i < 100) continue; a.mesh.updateMatrixWorld(true);
      r.feet.forEach((f, q) => { if (f.sw >= 0) { was[q] = null; return; } r.bones[D[q]].getWorldPosition(v3); const e = Math.hypot(v3.x - f.x, v3.z - f.z) / r.m.L, ey = Math.abs(v3.y - f.y - r.m.legs[q].hD) / r.m.L; n++; if (e > 0.07 || ey > 0.07) over++; if (Math.max(e, ey) > reach) { reach = Math.max(e, ey); reachK = `${k} at ${spd} m/s${hill ? ' uphill' : ''}`; } if (was[q]) { const s = Math.hypot(f.x - was[q][0], f.z - was[q][1]); if (s > slide) { slide = s; slideK = k; } } was[q] = [f.x, f.z]; }); }
    a.alive = false; W.scene.remove(a.mesh); PO.wildlife.length = 0; } }
  ok(slide < 0.005, `a foot that is down stays put: ${(slide * 1000).toFixed(1)} mm at most ${slideK}`); ok(over / n < 0.03, `legs reach their feet: ${(100 * over / n).toFixed(1)}% of ${n} looks are more than 7% of the leg off, worst ${(reach * 100).toFixed(0)}% (${reachK})`);
  // bites: the teeth close a moment after the lunge begins, so a step back or a ledge saves you
  { const G = Z.Game, was = G.hurtPlayer; let bites = 0; G.hurtPlayer = (d, s, k) => { if (k === 'claw') bites++; }; const Y0 = P.pos.y, PX = P.pos.x, PZ = P.pos.z;
    const go = (up, back) => { PO.wildlife.length = 0; P.pos.set(PX, W.heightAt(PX, PZ) + up, PZ); P.dead = false; const a = PO.spawnWildlife('infected_wolf', PX + 1.2, PZ); bites = 0; let began = -1, landed = -1, bend = 0;
      for (let i = 0; i < 150 && landed < 0; i++) { P.pos.y = W.heightAt(PX, PZ) + up; if (a.jaws && began < 0) { began = i; if (back) P.pos.x -= 4; } PO.update(1 / 60, P, G, i / 60); if (bites && landed < 0) { landed = i; bend = a.rig.biteT; } if (back && began >= 0 && i > began + 30) break; }
      const r = { began, landed, bend }; a.alive = false; W.scene.remove(a.mesh); PO.wildlife.length = 0; return r; };
    const flat = go(0), dodge = go(0, true), roof = go(3); P.pos.set(PX, Y0, PZ); G.hurtPlayer = was;
    ok(flat.began >= 0 && flat.landed - flat.began >= 11 && flat.landed - flat.began <= 16 && Math.abs(flat.bend - 0.225) < 0.04, `a bite lands ${flat.landed - flat.began} frames after the lunge starts, with the head furthest out (${flat.bend && flat.bend.toFixed(2)} s)`);
    ok(dodge.began >= 0 && dodge.landed < 0, 'step back in time and it bites air'); ok(roof.landed < 0, 'nothing bites you through a floor or up on a roof'); }
  // shots
  const hit = (a, o, t) => { const d = new V(t[0] - o[0], t[1] - o[1], t[2] - o[2]).normalize(); return PO.rayHit(new V(...o), d, 40); };
  { const a = PO.spawnWildlife('deer', X0, Z0); a.pos.set(X0, 50, Z0); const gr = () => 50; for (let i = 0; i < 90; i++) BE.pose(a, 0, 0, 1 / 60, { ground: gr }); a.mesh.updateMatrixWorld(true); const hd = new V(); a.rig.bones[BE.B.head].getWorldPosition(hd);
    const S = (y, z) => hit(a, [X0 + 12, 50 + y, Z0 + z], [X0, 50 + y, Z0 + z]), body = S(0.82, 0.1), head = hit(a, [X0 + 12, hd.y - 0.04, hd.z + 0.17], [X0, hd.y - 0.04, hd.z + 0.17]), legs = S(0.30, 0), above = S(1.25, -0.3), lg = S(0.25, a.rig.m.legs[0].z + 0.01);
    ok(body && body.region === 'torso' && head && head.region === 'head' && lg && lg.region === 'leg', `a shot at the body, head and leg of a deer lands there (${body && body.region}, ${head && head.region}, ${lg && lg.region})`); ok(!legs && !above, 'shots between its legs and over its back miss'); ok(Math.abs(body.t - 12) < 0.35, 'the hit is on its skin');
    const h0 = a.hp; PO.damageTarget(head, 20, new V(-1, 0, 0), Z.Game); const h1 = a.hp; PO.damageTarget(lg, 20, new V(-1, 0, 0), Z.Game); ok(h0 - h1 > 30 && h1 - a.hp < 20, `the head counts for more and a leg for less (${h0 - h1}, ${h1 - a.hp})`); a.alive = false; W.scene.remove(a.mesh); PO.wildlife.length = 0; }
  // falling
  let still = 0, low = 0, shown = 0, gone = 0; for (const k of kinds) { const a = PO.spawnWildlife(k, P.pos.x + 9, P.pos.z + 3), y0 = a.pos.y; if (a.rig.m.bird) BE.fly(a, 0.4, 5, 1 / 60, {}); else for (let i = 0; i < 30; i++) BE.pose(a, 0.4, 2, 1 / 60); PO.damageTarget({ kind: 'wildlife', target: a, point: a.pos.clone() }, 9999, new V(1, 0, 0), null); void y0; const f = BE.fallen[BE.fallen.length - 1]; if (!f || f.a !== a) continue; for (let i = 0; i < 320; i++) BE.update(1 / 60, P); if (W.scene.children.includes(a.mesh)) shown++; if (!f.rest) console.log('       not at rest:', k, f.t.toFixed(1), f.w, f.vx.toFixed(3), f.vz.toFixed(3), f.hit); if (f.rest || W.waterAt(a.pos.x, a.pos.z, a.pos.y) != null) still++; a.mesh.updateMatrixWorld(true); a.rig.bones[0].getWorldPosition(v3); if (v3.y - a.pos.y < a.rig.m.L * 0.45) low++; for (let i = 0; i < 1600; i++) BE.update(0.1, P); if (!W.scene.children.includes(a.mesh) && !BE.fallen.length) gone++; PO.wildlife.length = 0; }
  ok(shown === kinds.length && low === kinds.length && still === kinds.length, `a killed animal falls and lies there (${shown} stay, ${low} on the ground, ${still} still, of ${kinds.length})`); ok(gone === kinds.length, 'and is gone some minutes later');
  { const a = PO.spawnWildlife('wolf', P.pos.x + 9, P.pos.z + 3); PO.damageTarget({ kind: 'wildlife', target: a, point: a.pos.clone() }, 9999, new V(1, 0, 0), null); PO.clear(); ok(!BE.fallen.length && !W.scene.children.includes(a.mesh), 'nothing left after the world is cleared'); }
  console.log(fails ? `${fails} FAILED` : 'All animal checks pass'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
