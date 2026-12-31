// Checks for you at the wheel: a whole body in every vehicle, hands on what it steers with and feet on the pedals while it
// turns, a head under the roof, a view from the cabin that C switches and the game remembers, a door that opens and shuts
// without losing any of the car, and getting in and out where there is room.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 3 }); await H.boot(); const Z = H.Z, G = Z.Game, W = Z.World, VH = Z.Vehicles, DR = Z.Driver, CN = Z.Cabin, B = Z.Zombies.B, V = Z.M.Vector3; G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242, skipHeli: true }); await H.frames(8);
  W.heightAt = W.groundAt = W.terrainAt = () => 50; W.colsAt = () => null; W.waterAt = () => null; W.blocked = () => false; const cam = G.camera, dt = 1 / 60; let i = 0;
  const step = (n, keys = {}) => { for (let k = 0; k < n; k++) { VH.update(dt, keys, G, i * dt); VH.updateCamera(cam, dt); i++; } };
  for (const kind of ['sedan', 'truck', 'humvee', 'atv']) {
    const v = VH.spawn({ kind, state: 'drivable', x: 520 + i, z: 520, yaw: 0.7, r: () => 0.4, chunkKey: 'test' }); v.fuel = 1e5; G.save.settings.cabView = 0; VH.enter(v, G); step(30); const f = DR.figure(), S = DR.seat(v);
    ok(f && f.mesh.parent === v.chassis && f.mesh.visible && f.bones[B.head].scale.x === 1 && f.bones[B.lUA].scale.x === 1, `${kind}: the whole driver is there from outside`);
    // hands: how far the palm is from where it should lie, straight on and at full lock
    const local = (bone) => { v.mesh.updateMatrixWorld(true); return new V().setFromMatrixPosition(f.bones[bone].matrixWorld).applyMatrix4(new Z.M.Matrix4().copy(v.chassis.matrixWorld).invert()); };
    let worst = 0, foot = 0; for (const st of [0, 1, -1]) { for (let k = 0; k < 40; k++) { v.speed = 6; step(1, st > 0 ? { KeyA: 1 } : st < 0 ? { KeyD: 1 } : {}); } const P = f.pivot; for (const [b, h] of [[B.lH, f.holds.L], [B.rH, f.holds.R]]) { const want = h.off.clone().add(h.at).applyQuaternion(P.quaternion).add(P.position).applyMatrix4(f.bones[B.chest].matrixWorld), at = new V().setFromMatrixPosition(f.bones[b].matrixWorld); worst = Math.max(worst, want.distanceTo(at)); } for (const [b, q] of [[B.lF, S.feet[0]], [B.rF, S.feet[1]]]) foot = Math.max(foot, local(b).distanceTo(new V(...q))); }
    ok(worst < 0.02, `${kind}: both hands stay on it at full lock (${(worst * 100).toFixed(1)} cm off)`); ok(foot < 0.16, `${kind}: both feet are where the pedals or pegs are (${(foot * 100).toFixed(1)} cm)`);
    if (S.P) { const h = local(B.head), top = h.y + 0.16; ok(top < S.P.roof, `${kind}: the head is under the roof (${((S.P.roof - top) * 100).toFixed(0)} cm to spare)`); const e = DR.eye(v, new V()); ok(e.y > S.P.belt + 0.2 && e.y < S.P.roof - 0.1 && e.distanceTo(new V(h.x, h.y + 0.09, h.z)) < 0.22, `${kind}: the view from the cabin is from about where the head is`); }
    VH.toggleCam(); step(2); ok(VH.camMode === 1 && f.bones[B.head].scale.x < 0.01 && f.bones[B.lUA].scale.x < 0.01 && f.bones[B.lTh].scale.x === 1 && (() => { const k = Z.Prog.save_, r = Z.Prog.load().settings.cabView; Z.Prog.save_ = k; return r === 1; })(), `${kind}: from inside you see your legs, not your own head, and it is remembered`);
    const p = cam.position.clone().applyMatrix4(new Z.M.Matrix4().copy(v.chassis.matrixWorld).invert()); ok(Math.abs(p.x - S.hip[0]) < 0.6 && Math.abs(p.z - S.hip[2]) < 0.12, `${kind}: the eye is in the seat`);
    // the needles say what the car does
    if (v.cabin && v.cabin.P) { v.speed = 13.41; CN.update(v, dt, G); const a = v.cabin.needles.speed.rotation.x; ok(Math.abs(a - (-2.2 + 30 / 80 * 4.4)) < 0.03, `${kind}: 30 miles an hour reads 30`); }
    VH.exit(G); ok(!f.mesh.parent && !VH.active, `${kind}: and nobody is left at the wheel`); VH.enter(v, G); ok(VH.camMode === 1, `${kind}: the next time it starts in the view you left`); VH.exit(G);
  }
  // the door: the two parts of the shell are the whole shell
  const area = (g) => { let s = 0; const P = g.attributes.position.array, I = g.index.array, a = new V(), b = new V(), c = new V(); for (let t = 0; t < I.length; t += 3) { a.fromArray(P, I[t] * 3); b.fromArray(P, I[t + 1] * 3); c.fromArray(P, I[t + 2] * 3); s += b.sub(a).cross(c.sub(a)).length() / 2; } return s; };
  for (const m of ['saloon', 'hatch', 'estate', 'pickup', 'truck4']) { const t0 = Date.now(), S = Z.CarBody.split(m), ms = Date.now() - t0, G0 = Z.CarBody.geos(m, 1), r = ['paint', 'trim', 'glass'].map(k => (area(S.rest[k]) + (S.door[k] ? area(S.door[k]) : 0)) / area(G0[k])), d = area(S.door.paint); ok(r.every(x => Math.abs(x - 1) < 0.002) && d > 0.9 && d < 5 && S.door.glass && S.lining, `${m}: the door comes out of the shell and nothing is lost (${d.toFixed(1)} m2 of door, ${ms} ms)`); }
  // getting in and out
  for (const kind of ['sedan', 'atv']) for (const cab of [0, 1]) {
    const v = VH.spawn({ kind, state: 'drivable', x: 620 + i, z: 520, yaw: 1.9, r: () => 0.4, chunkKey: 'test' }); v.fuel = 1e5; G.save.settings.cabView = cab; VH.board(v, G); ok(!!v._seq, `${kind}: they climb in`); let door = 0, jump = 0, last = null, secs = 0; const x0 = v.pos.x, f = DR.figure();
    while (v._seq && secs < 4) { step(1, { KeyW: 1 }); secs += dt; if (v.cabin && v.cabin.door) door = Math.max(door, -v.cabin.door.rotation.y); const h = new V().setFromMatrixPosition((v.mesh.updateMatrixWorld(true), f.bones[B.root].matrixWorld)); if (last) jump = Math.max(jump, h.distanceTo(last)); last = h; }
    ok(secs < 2 && jump < 0.10 && (kind === 'atv' ? !door : door > 1), `${kind}: in ${secs.toFixed(1)} s, smoothly (${(jump * 100).toFixed(1)} cm a frame at most)${kind === 'atv' ? '' : ', through an open door'}`); ok(!v.cabin || !v.cabin.door, `${kind}: the door is shut again`); ok(Math.abs(v.pos.x - x0) < 0.6, `${kind}: it does not drive off before they sit`);
    G.test.mouse.dx = 300; step(1); ok(G.test.mouse.dx === 0 && DR.look.yaw !== 0, `${kind}: the mouse looks round, and none of it is saved up for later`);
    v.speed = 0; v.latVel = 0; VH.leave(G); let n = 0; while (VH.active && n++ < 240) step(1); const P = G.P.pos, side = Math.hypot(P.x - v.pos.x, P.z - v.pos.z); ok(!VH.active && !v._seq && !f.mesh.parent && side > 0.7 && side < 1.9, `${kind}: out again, stood beside it (${side.toFixed(2)} m)`);
    v.speed = 9; VH.enter(v, G); VH.leave(G); ok(!VH.active, `${kind}: out of a moving one at once`); v.speed = 0;
  }
  ok(!H.errors || !H.errors.length, 'no script errors' + (H.errors && H.errors.length ? ': ' + H.errors[0] : '')); console.log(fails ? `${fails} FAILED` : 'All driving checks pass'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
