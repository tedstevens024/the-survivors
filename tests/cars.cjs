// Checks for how cars drive: they grip by the ground under them and worse in the wet, run wide when a bend is taken too fast
// and slide outwards, roll on when you let go, turn on the handbrake, and do the same at any frame rate.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 3 }); await H.boot(); const Z = H.Z, G = Z.Game, W = Z.World, VH = Z.Vehicles; G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242, skipHeli: true }); await H.frames(10);
  let zone = 'city', wet = 0; const ci = W.chunkInfo; W.heightAt = W.groundAt = W.terrainAt = () => 50; W.colsAt = () => null; W.waterAt = () => null; W.chunkInfo = (a, b) => Object.assign({}, ci(a, b), { zone, roadEW: false, roadNS: false }); G.state = 'play';
  const v = VH.spawn({ kind: 'sedan', state: 'drivable', x: 520, z: 520, yaw: 0, r: () => 0.4, chunkKey: 'test' }); v.fuel = 1e5; VH.active = v;
  const set = (s) => { v.pos.set(520, 50, 520); v.yaw = v.steer = v.yawV = v.latVel = v.spin = 0; v.speed = s; v._ci = null; v.onGround = true; }, run = (keys, sec, fps, f) => { for (let i = 0; i < sec * fps; i++) { G.wetAcc = wet; VH.update(1 / fps, keys, G, 100 + i / fps); f && f(i / fps); } };
  const measure = (fps) => { const o = {}; set(0); run({ KeyW: 1 }, 6, fps, t => { if (!o.up && v.speed > 16.7) o.up = t; }); set(16.7); run({}, 12, fps); o.roll = v.pos.x - 520; o.end = Math.abs(v.speed); set(16.7); o.stop = 9; run({ KeyS: 1 }, 5, fps, t => { if (o.stop === 9 && v.speed <= 0.4) o.stop = t; });
    const bend = (s) => { set(s); let y = 0; run({ KeyA: 1 }, 1.5, fps, t => { v.speed = Math.max(v.speed, s); if (t < 1) y = v.yaw; }); return s / ((v.yaw - y) / 0.5); }; o.r4 = bend(4); o.r20 = bend(20); set(20); let out = 0; run({ KeyA: 1 }, 1, fps, () => { out = Math.max(out, v.latVel); }); o.out = out; set(14); run({ KeyA: 1, Space: 1 }, 1, fps); o.hand = v.yaw * 57.3; return o; };
  const show = (o) => Object.entries(o).map(([k, x]) => k + ' ' + x.toFixed(1)).join(', ');
  const A = measure(60), a = measure(30), b = measure(144); console.log('    tar, dry:', show(A)); wet = 1; const R = measure(60); console.log('    tar, wet:', show(R)); wet = 0; zone = 'country'; const D = measure(60); console.log('    dirt:    ', show(D));
  ok(A.up > 1.2 && A.up < 4, `0 to 60 km/h in ${A.up.toFixed(1)} s`); ok(A.stop > 1 && A.stop < 2.6, `and back to nothing in ${A.stop.toFixed(1)} s`); ok(A.roll > 18 && A.roll < 60 && A.end < 0.05, `it rolls on ${A.roll.toFixed(0)} m when you let go, and stops`);
  ok(A.r4 > 3.5 && A.r4 < 7, `at walking pace it turns in ${A.r4.toFixed(1)} m`); ok(A.r20 > 25 && A.r20 < 70, `at 72 km/h in ${A.r20.toFixed(0)} m`); ok(A.out > 0.15, `and slides outwards, not into the bend (${A.out.toFixed(1)} m/s)`); ok(A.hand > 45 && A.hand < 130, `the handbrake brings the tail round (${A.hand.toFixed(0)} degrees in a second)`);
  ok(R.stop > A.stop && R.r20 > A.r20 && D.r20 > A.r20 && D.up > A.up, 'wet tar and dirt hold less');
  ok(['up', 'roll', 'stop', 'r4', 'r20', 'hand'].every(k => Math.abs(a[k] / A[k] - 1) < 0.14 && Math.abs(b[k] / A[k] - 1) < 0.14), 'the same at 30, 60 and 144 frames a second');
  VH.active = null; ok(!H.errors || !H.errors.length, 'no script errors'); console.log(fails ? `${fails} FAILED` : 'All car checks pass'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
