// Checks for round 9 (water). The river reaches its real banks in every chunk it crosses, its surface swells
// with waves (only where it is deep), shows foam at the shoreline and rings where things move through it.
// You wade slower, swim when it is deep, dive with crouch, run out of breath under water and see and hear the
// world muffled down there. Barrels, gas cans, litter and bodies float and drift with the current; zombies wade.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };
const fin = (...a) => a.every(Number.isFinite);

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, P = G.P, WT = Z.Water, ZM = Z.Zombies, PH = Z.Physics, L = Z.Litter;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  ok(!(Z.Heli && Z.Heli.inCabin()), 'the run starts on the ground');
  G.god = true; // zombies find you while you float about; only the drowning check lets damage through

  // ---------------------------------------------------------------- the river surface
  const CH = 40;
  let crossed = 0, withWater = 0;
  for (const c of W.chunks.values()) {
    if (!c.group) continue;
    const ox = c.cx * CH, oz = c.cz * CH;
    let crosses = false;
    for (let z = oz - CH / 2; z <= oz + CH / 2; z += 5) if (Math.abs(W.riverCenterX(z) - ox) < CH / 2 + W.riverHalfW(z) - 1) crosses = true;
    if (!crosses) continue;
    crossed++;
    if (c.group.children.some(o => o.name === 'riverWater')) withWater++;
  }
  ok(crossed > 0 && withWater === crossed, `every loaded chunk the river crosses has water (${withWater} of ${crossed})`);
  // the drawn water reaches the real bank: at the outer edge of the mesh the ground is above the surface
  // (where flat land stays a little below the water past that reach, the sheet's edge dips into the ground instead)
  let gap = 0, flood = 0, n = 0;
  for (let z = -60; z <= 60; z += 6) {
    const rv = W.riverInfo(W.riverCenterX(z), z);
    for (const s of [-1, 1]) {
      // walk out from the middle until the ground rises above the water: that is the shoreline
      let d = 0; while (d < rv.hw + 10 && W.heightAt(rv.cx + s * d, z) < rv.waterY) d += 0.1;
      n++;
      if (d > rv.hw + W.WATER_REACH) { if (rv.waterY - W.heightAt(rv.cx + s * (rv.hw + W.WATER_REACH), z) < 0.35) flood++; else gap++; }
    }
  }
  ok(gap === 0, `the water surface reaches the shoreline on both banks (${n - gap - flood} of ${n} places, ${flood} on low flat ground where it fades into it)`);
  const mid = (() => { for (let z = -40; z <= 60; z += 2) { const x = W.riverCenterX(z), g = W.heightAt(x, z), w = W.waterAt(x, z); if (w != null && w - g > 1.5) return { x, z, g, w }; } return null; })();
  ok(!!mid, `there is swimming depth near the start (${mid ? (mid.w - mid.g).toFixed(2) : 0} m deep)`);
  ok(W.waterAt(mid.x + 60, mid.z) === null, 'there is no water away from the river');
  const fl = W.flowAt(mid.x, mid.z, { x: 0, y: 0, z: 0 }), sp = Math.hypot(fl.x, fl.z);
  ok(sp > 0.5 && sp <= 0.76 && fl.z > 0, `the current runs downstream, fastest in the middle (${sp.toFixed(2)} m/s)`);
  const bank = W.flowAt(mid.x + W.riverHalfW(mid.z) + 2.5, mid.z, { x: 0, y: 0, z: 0 });
  ok(Math.hypot(bank.x, bank.z) < 0.05, 'and is still at the bank');
  ok(Math.abs(W.waveAt(mid.x, mid.z, 3, 0.05)) < 0.003 && Math.abs(W.waveAt(mid.x, mid.z, 3, 2)) <= 0.13, 'waves swell in deep water and fade out in the shallows');

  // ---------------------------------------------------------------- the player
  const keep = (x, z) => () => { P.pos.x = x; P.pos.z = z; };
  // wading: knee-deep water slows you down compared with dry ground
  const shallow = (() => { for (let z = -40; z <= 60; z += 1) { const rv = W.riverInfo(W.riverCenterX(z), z); for (let d = rv.hw - 3; d < rv.hw + 4; d += 0.1) { const x = rv.cx + d, g = W.heightAt(x, z); if (rv.waterY - g > 0.5 && rv.waterY - g < 0.75) return { x, z }; } } return null; })();
  ok(!!shallow, 'found knee-deep water');
  const walkSpeed = async (x, z) => {
    P.pos.set(x, W.groundAt(x, z, 99) + 0.02, z); P.vel.set(0, 0, 0); P.yaw = 0;
    G.test.keys.KeyW = true; let s = 0;
    await H.frames(40, undefined, (i) => { if (i >= 25) s += Math.hypot(P.vel.x, P.vel.z); P.pos.x = x; P.pos.z = z; });
    G.test.keys.KeyW = false; return s / 15;
  };
  const dry = await walkSpeed(mid.x + 40, mid.z);
  const wet = await walkSpeed(shallow.x, shallow.z);
  ok(P.inWater && !P.swimming, `knee-deep water counts as wading, not swimming (${P.waterDepth.toFixed(2)} m)`);
  ok(wet < dry * 0.85 && wet > dry * 0.3, `wading is slower than walking (${wet.toFixed(2)} vs ${dry.toFixed(2)} m/s)`);

  // jumping into deep water: a splash, then you swim with your head above the surface
  const rip0 = WT.count || 0;
  P.pos.set(mid.x, mid.w + 2.5, mid.z); P.vel.set(0, 0, 0);
  await H.frames(90);
  ok((WT.count || 0) > rip0, 'falling in makes rings on the water');
  ok(P.swimming, `deep water means swimming (${P.waterDepth.toFixed(2)} m)`);
  const eye = P.pos.y + P.h - 0.12, wNow = W.waterAt(P.pos.x, P.pos.z);
  ok(!P.underwater && eye > wNow && eye < wNow + 0.5, `you float with your head just out of the water (eyes ${(eye - wNow).toFixed(2)} m up)`);
  ok(P.pos.z > mid.z + 0.3, `the current carries you downstream (${(P.pos.z - mid.z).toFixed(2)} m)`);
  // no shooting while swimming
  const w = G.weapon(), mag = w && w.mag;
  G.test.fire(); await H.frames(3);
  ok(!w || w.mag === mag, 'you cannot fire while swimming');

  // diving: hold crouch to go under; breath runs out, then you start to drown; coming up refills it
  const hold = keep(mid.x, mid.z);
  P.crouchWant = true;
  await H.frames(120, undefined, hold);
  ok(P.underwater, 'holding crouch dives under the surface');
  ok(G.post.grade.uniforms.uUnder.value > 0.8, 'the screen goes murky blue under water');
  const b0 = P.breath;
  await H.frames(300, undefined, hold);
  ok(P.breath < b0 - 0.12, `you hold your breath (${b0.toFixed(2)} to ${P.breath.toFixed(2)} in 5 s)`);
  P.breath = 0.01; G.god = false; const hp0 = P.hp;
  // only the water may hurt you here: zombies, animals and people from the places near the start are kept away
  const quiet = () => {
    for (const z of ZM.list.slice()) ZM.remove(z, ZM.list.indexOf(z));
    if (Z.POIs) for (const a of Z.POIs.wildlife) if (a.alive && Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < 80) a.alive = false;
    if (Z.NPCs) for (const u of Z.NPCs.units) if (u.alive && Math.hypot(u.pos.x - P.pos.x, u.pos.z - P.pos.z) < 80) { u.alive = false; u.hp = 0; }
  };
  await H.frames(60, undefined, (i) => { hold(i); quiet(); });

  ok(P.breath === 0 && P.hp < hp0 - 5, `out of breath you drown (${hp0.toFixed(0)} to ${P.hp.toFixed(0)} hp)`);
  P.crouchWant = false; P.hp = P.maxHp; G.god = true;
  await H.frames(300, undefined, hold);
  ok(!P.underwater && P.breath > 0.9, `you float back up and get your breath back (${P.breath.toFixed(2)})`);
  ok(G.post.grade.uniforms.uUnder.value < 0.1, 'and the screen clears');

  // ---------------------------------------------------------------- things in the water
  // (the zombies that came for you while you swam are cleared away first, so nothing lands on them)
  for (const z of ZM.list.slice()) ZM.remove(z, ZM.list.indexOf(z));
  P.pos.set(mid.x + 30, W.groundAt(mid.x + 30, mid.z, 99), mid.z); P.vel.set(0, 0, 0);
  // a barrel or gas can floats, tips onto its side and drifts
  const body = PH.bodies.find(b => !b.gone);
  ok(!!body, `there are physics props to test with (${PH.bodies.length})`);
  if (body) {
    body.pos.set(mid.x, mid.w + 1.5, mid.z); body.vel.set(0, 0, 0); body.sleep = 0;
    const z0 = body.pos.z;
    await H.frames(240);
    const wy = W.waterAt(body.pos.x, body.pos.z, W.heightAt(body.pos.x, body.pos.z)), gy = W.heightAt(body.pos.x, body.pos.z);
    ok(wy != null && body.pos.y > gy + 0.2 && body.pos.y < wy && body.pos.y > wy - body.r * 2, `a ${body.kind} floats at the surface (${(body.pos.y - (wy || 0)).toFixed(2)} m from it, ground ${(gy - (wy || 0)).toFixed(2)})`);
    ok(body.down, 'it tips over onto its side');
    ok(body.pos.z > z0 + 1, `and drifts downstream (${(body.pos.z - z0).toFixed(2)} m in 4 s)`);
  }
  // litter bobs on top
  const can = L.list.find(b => b.kind === 0) || L.list[0];
  ok(!!can, `there is litter to test with (${L.list.length})`);
  if (can) {
    // (away from the gas can, so it can't land on it)
    can.p.set(W.riverCenterX(mid.z - 8) + 1.5, mid.w + 0.6, mid.z - 8); can.v.set(0, 0, 0); can.w.set(0, 0, 0); can.sleep = 0; can.rest = 0;
    const z0 = can.p.z;
    await H.frames(240);
    const wy = W.waterAt(can.p.x, can.p.z);
    ok(wy != null && Math.abs(can.p.y - wy) < can.k.rad * 1.5, `a ${can.k.id} floats (${(can.p.y - (wy || 0)).toFixed(3)} m from the surface)`);
    ok(can.p.z > z0 + 1, `and drifts downstream (${(can.p.z - z0).toFixed(2)} m)`);
  }
  // a zombie wades slowly and its body floats once it dies
  P.pos.set(mid.x + 30, W.groundAt(mid.x + 30, mid.z, 99), mid.z);
  const zb = ZM.spawn('walker', mid.x, mid.z, {});
  zb.hp = zb.maxHp = 1e6;
  await H.frames(30);
  ok(zb.wDep > 0.8, `a zombie in the river stands deep in it (${(zb.wDep || 0).toFixed(2)} m)`);
  const zb2 = ZM.spawn('walker', mid.x + 34, mid.z + 4, {}); zb2.hp = zb2.maxHp = 1e6;
  let sWet = 0, sDry = 0;
  await H.frames(60, undefined, (i) => {
    zb.pos.x = mid.x; zb.pos.z = mid.z; zb2.pos.x = mid.x + 34; zb2.pos.z = mid.z + 4;
    if (i >= 30) { sWet += Math.hypot(zb.vel.x, zb.vel.z); sDry += Math.hypot(zb2.vel.x, zb2.vel.z); }
  });
  ok(sDry > 0 && sWet < sDry * 0.7, `zombies wade slower than they walk (${(sWet / 30).toFixed(2)} vs ${(sDry / 30).toFixed(2)} m/s)`);
  ZM.remove(zb2, ZM.list.indexOf(zb2));
  const nc = ZM.corpses.length;
  ZM.kill(zb, new Z.M.Vector3(0, 0, 0), zb.pos.clone());
  const rd = ZM.corpses[ZM.corpses.length - 1];
  ok(ZM.corpses.length > nc && !!rd, 'the zombie dies into a ragdoll');
  if (rd) {
    const z0 = rd.pts[0].p.z;
    await H.frames(300);
    const chest = rd.pts[1].p, wy = W.waterAt(chest.x, chest.z), gy = W.heightAt(chest.x, chest.z);
    ok(wy != null && chest.y > gy + 0.3 && Math.abs(chest.y - wy) < 0.35, `its body floats (chest ${(chest.y - (wy || 0)).toFixed(2)} m from the surface, ground ${(gy - (wy || 0)).toFixed(2)})`);
    ok(rd.pts[0].p.z > z0 + 0.5, `and drifts downstream (${(rd.pts[0].p.z - z0).toFixed(2)} m)`);
  }

  ok(H.errors.length === 0, `no script errors (${H.errors.slice(0, 3).join(' | ')})`);
  console.log(fails ? `FAIL round9 (${fails})` : 'PASS round9');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); console.log('FAIL round9'); process.exit(1); });
