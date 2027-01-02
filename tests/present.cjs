// A zombie or animal that is alive and in front of you can be seen, where it is: nothing slides off its own spot, jumps,
// sinks, drops out of the picture or leaves the game without being killed, least of all in the middle of an attack.
// Run: node tests/present.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
(async () => {
  const H = makeHarness({ seed: 3 }); await H.boot(); const Z = H.Z, W = Z.World, G = Z.Game, P = G.P, ZM = Z.Zombies, B = ZM.B, R = G.renderer, V = Z.M.Vector3; G.noLock = true;
  G.setMode({ id: 'survival' }); G.startRun({ seed: 4242, skipHeli: true }); G.god = true; G.warmUp(); await H.frames(20);
  const TYPES = Object.keys(ZM.TYPES).filter(k => !/demolisher|bloater/.test(k)), hip = new V(), v = new V(), fr = [];
  // where: a street, and the ground floor of a house
  const home = W.buildings.filter(b => !b.ruin && b.x1 - b.x0 > 8 && b.z1 - b.z0 > 8).sort((a, b) => Math.hypot(a.x0, a.z0) - Math.hypot(b.x0, b.z0))[0];
  for (const [name, x, z] of [['in the street', P.pos.x, P.pos.z], ['in a house', (home.x0 + home.x1) / 2, (home.z0 + home.z1) / 2]]) {
    P.pos.set(x, W.heightAt(x, z), z); W.stream(x, z, 99); P.pos.y = W.groundAt(x, z, W.heightAt(x, z) + 1.2); await H.frames(5);
    for (let i = ZM.list.length - 1; i >= 0; i--) ZM.remove(ZM.list[i], i);
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, d = 3 + (i % 6) * 2; const q = ZM.spawn(TYPES[i % TYPES.length], x + Math.cos(a) * d, z + Math.sin(a) * d); if (q) { q.state = 'chase'; q.aware = 1; } }
    const last = new Map(), worst = { off: [0, ''], jump: [0, ''], y: [0, ''] }, gone = [], unseen = new Map(); let hid = 0, swings = 0, drawn = 0; const note = (k, d, zb) => { if (d > worst[k][0]) worst[k] = [d, `${zb.type}${zb.mv ? '.' + zb.mv.id : ''} ${zb.state}`]; };
    for (let f = 0; f < 60 * (+process.env.SEC || 9); f++) {
      P.yaw = f * 0.012; P.pitch = -0.1; await H.frames(1); const now = new Set(ZM.list), C = G.camera;
      for (const [q, e] of last) if (!now.has(q)) { if (!q.dead && q.hp > 0 && Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z) < 60) gone.push(`${q.type} ${q.state}`); last.delete(q); }
      for (const q of ZM.list) {
        if (q.dead) continue; if (q.mv) swings++; if (!q.mesh.visible || !q.mesh.parent) hid++;
        q.bones[B.root].getWorldPosition(hip); note('off', Math.hypot(hip.x - q.pos.x, hip.z - q.pos.z), q); const l = last.get(q); if (l) note('jump', Math.hypot(hip.x - l.x, hip.y - l.y, hip.z - l.z), q);
        last.set(q, { x: hip.x, y: hip.y, z: hip.z }); note('y', Math.max(q.pos.y - hip.y, 0), q);
        v.copy(hip).project(C); const on = v.z > -1 && v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95; if (on) { drawn++; if (!R._opaque.some(o => o === q.mesh || o.mesh === q.mesh || o.obj === q.mesh || o.o === q.mesh)) unseen.set(q.type + (q.mv ? '.' + q.mv.id : ''), (unseen.get(q.type + (q.mv ? '.' + q.mv.id : '')) || 0) + 1); }
      }
    }
    const say = (k) => `${worst[k][0].toFixed(2)} m, ${worst[k][1]}`; console.log(name + ` (${ZM.list.length} zombies, ${swings} frames of attacks):`);
    ok(swings > 100, 'they attack'); ok(worst.off[0] < 0.9, `each is seen where it is (${say('off')})`); ok(worst.jump[0] < 0.75, `none jumps from one frame to the next (${say('jump')})`); ok(worst.y[0] < 0.4, `none sinks into the ground (${say('y')})`);
    ok(!hid, `none is switched off (${hid})`); ok(!gone.length, `none leaves without dying (${gone.slice(0, 6).join(', ')})`); ok(drawn > 200 && !unseen.size, `all ${drawn} in the picture are drawn (${[...unseen].slice(0, 6).map(e => e.join(' x')).join(', ')})`);
  }
  ok(!H.errors.length, 'no errors ' + H.errors.slice(0, 2).join(' | ').slice(0, 400)); console.log(bad ? `FAIL (${bad})` : 'PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
