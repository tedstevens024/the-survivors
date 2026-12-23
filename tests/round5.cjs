// Checks for overhaul round 5 (impacts by surface, wounds that stay on zombies, camera effects).
// Plays a run and checks: each surface throws out its own debris without touching the game's shared random
// numbers, a shot leaves a wound that moves with the bone it hit and stays on the corpse, wounds per zombie
// are capped, the three camera switches (motion blur, depth of field, lens) reach the shader, motion blur
// gets a shutter from the frame time, and the world blurs behind menus and clears again.
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, ZM = Z.Zombies, B = ZM.B, V = Z.M.Vector3;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {};
  const keep = () => { G.P.hp = Math.max(G.P.hp, 100); G.P.dead = false; if (G.state === 'menu' && !G._testMenu) G.state = 'play'; };
  await H.frames(30, undefined, keep);
  const P = G.P;

  console.log('impacts:');
  let draws = 0; const mr = H.w.Math.random; H.w.Math.random = () => { draws++; return mr(); };
  const p0 = P.pos.clone().add(new V(2, 1, 2)), n0 = new V(0, 0, -1);
  for (const mat of ['wood', 'stone', 'concrete', 'metal', 'dirt', 'grass', 'snow', 'hay', 'glass']) Z.FX.impact(p0, n0, mat, { dmg: 40 });
  H.w.Math.random = mr;
  ok(draws === 0, `impacts on every surface draw no shared random numbers (${draws})`);
  await H.frames(30, undefined, keep);
  ok(H.errors.length === 0, 'and run without errors');

  console.log('\nwounds:');
  const zb = ZM.spawn('walker', P.pos.x + 5, P.pos.z + 5);
  await H.frames(10, undefined, keep);
  zb.hp = 1e6; zb.state = 'idle';
  zb.mesh.updateMatrixWorld(true);
  const chest = new V(); zb.bones[B.chest].getWorldPosition(chest);
  const eye = chest.clone().add(new V(0, 0.2, -4)), dir = chest.clone().sub(eye).normalize();
  const zh = ZM.rayHit(eye, dir, 10);
  ok(zh && zh.zb === zb, `a ray at the chest hits the zombie (${zh ? zh.part : 'missed'})`);
  if (zh) G.hitZombie(zh, 30, dir, null);
  ok(zb.wounds && zb.wounds.length === 1, 'the shot leaves one wound');
  await H.frames(2, undefined, keep);
  ok(ZM.woundCount() >= 1, `wounds are drawn (${ZM.woundCount()})`);
  const w = zb.wounds[0], wp = () => { zb.mesh.updateMatrixWorld(true); const m = new Z.M.Matrix4().multiplyMatrices(zb.bones[w.bi].matrixWorld, w.local); return new V().setFromMatrixPosition(m); };
  const bp = () => new V().setFromMatrixPosition(zb.bones[w.bi].matrixWorld);
  const d0 = wp().distanceTo(bp()), at0 = wp();
  // two frames of idle sway move a limb a few millimetres after the hit
  ok(at0.distanceTo(zh.point) < 0.08, `it sits where the bullet hit (${at0.distanceTo(zh.point).toFixed(3)} m away)`);
  zb.pos.x += 3; zb.state = 'chase';
  await H.frames(40, undefined, keep);
  ok(Math.abs(wp().distanceTo(bp()) - d0) < 0.003 && wp().distanceTo(at0) > 1, 'it moves with the bone it hit');
  for (let i = 0; i < 14; i++) { zb.mesh.updateMatrixWorld(true); const c = new V(); zb.bones[B.chest].getWorldPosition(c); const e = c.clone().add(new V(0.3 * Math.sin(i), 0.1, -4)), dd = c.clone().sub(e).normalize(); const h = ZM.rayHit(e, dd, 10); if (h) G.hitZombie(h, 10, dd, null); }
  ok(zb.wounds.length === 10, `wounds per zombie are capped at 10 (${zb.wounds.length})`);
  await H.frames(1, undefined, keep);
  const before = ZM.woundCount();
  ZM.kill(zb, new V(0, 1, 2), zb.pos.clone().setY(zb.pos.y + 1));
  await H.frames(30, undefined, keep);
  ok(ZM.woundCount() >= 10 && before >= 10, `they stay on the corpse (${ZM.woundCount()} drawn)`);

  console.log('\ncamera effects:');
  const U = G.post.grade.uniforms;
  ok(U.uMotionOn && U.uDofOn && U.uLensOn && U.uMbInvVP && U.uMbPrevVP && U.uMenuBlur, 'the grade has motion blur, depth of field, lens and menu blur inputs');
  const S = Z.Settings;
  for (const [k, u] of [['motionBlur', 'uMotionOn'], ['dof', 'uDofOn'], ['lensFx', 'uLensOn']]) {
    S.data[k] = false; S.apply(); const off = U[u].value;
    S.data[k] = true; S.apply(); const on = U[u].value;
    ok(off === 0 && on === 1, `the ${k} switch turns it off and on`);
  }
  ok(S.PRESETS.low.motionBlur === false && S.PRESETS.ultra.motionBlur === true && S.PRESETS.ultra.dof === true, 'presets: motion blur off on Low, on for Ultra');
  await H.frames(5, undefined, keep);
  ok(U.uMbScale.value > 0.2 && U.uMbScale.value <= 1, `motion blur has a shutter from the frame time (${U.uMbScale.value.toFixed(2)})`);
  const inv = U.uMbInvVP.value.elements, prev = U.uMbPrevVP.value.elements;
  ok(inv.every(Number.isFinite) && prev.every(Number.isFinite), 'its matrices are finite');
  G._testMenu = true; G.state = 'menu';
  await H.frames(30);
  const mb = U.uMenuBlur.value;
  G._testMenu = false; G.state = 'play';
  await H.frames(40, undefined, keep);
  ok(mb > 0.9 && U.uMenuBlur.value === 0, `the world blurs behind a menu (${mb.toFixed(2)}) and clears after (${U.uMenuBlur.value.toFixed(2)})`);

  ok(H.errors.length === 0, 'no errors' + (H.errors.length ? ': ' + H.errors.slice(0, 3).join(' | ') : ''));
  console.log(fails ? `\n${fails} round 5 check(s) failed` : '\nall round 5 checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
