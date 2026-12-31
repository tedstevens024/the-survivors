// Company (Survival): the one who walks with you. They keep up without treading on your heels, find their own way round
// what stands between you, and when you stop they do not freeze: they look about, stretch, warm their hands, sit down
// where there is a seat, go through what lies around, keep watch behind you, and say something now and then.
(() => {
  'use strict';
  const Z = window.Z, { angDiff } = Z, G = Z.Game, { sin, cos, min, max, hypot, atan2, random, PI } = Math, V = Z.M.Vector3;
  const CO = (Z.Company = {}); const W = () => Z.World, _d = new V(), _o = new V();
  const SAY = {
    calm: ['Quiet. I do not trust quiet.', 'You ever think about what you will do first, after?', 'My boots have more holes than boot.', 'I counted the windows. Old habit.', 'If we find coffee, it is mine.', 'Birds are back. That has to mean something.'],
    night: ['I hate this part of the day.', 'Stay close to the light.', 'They hear better in the dark. I swear they do.'], rain: ['At least the rain covers our noise.', 'I am soaked to the bone.', 'Water is water. Put a barrel out.'],
    hurt: ['You are bleeding. Sit down.', 'Let me look at that.', 'You will not get far like that.'], home: ['Good to have walls.', 'Someone should fix that roof.', 'It almost looks like a home.'], hungry: ['When did you last eat?', 'I would trade my hat for a hot meal.'],
  };
  const speak = (u, P) => { if ((u.sayT = u.sayT == null ? 50 + random() * 60 : u.sayT) > 0) return; u.sayT = 95 + random() * 120; const wx = G._in && G._in.R && G._in.R.wx, k = P.hp < P.maxHp * 0.45 ? 'hurt' : P.hunger != null && P.hunger < 25 ? 'hungry' : wx && wx.rain > 0.4 ? 'rain' : (W().dayness || 0) < 0.3 ? 'night' : Z.Base && Z.Base.list.some(s => hypot(s.x - u.pos.x, s.z - u.pos.z) < 10) ? 'home' : 'calm', L = SAY[k]; let s = L[(random() * L.length) | 0]; if (s === u.said) s = L[(L.indexOf(s) + 1) % L.length]; u.said = s; G.msg(`${u.name}: "${s}"`); };
  // a place for it near you: a fire, a seat, open ground to one side
  const spot = (u, P, r0, r1) => { for (let i = 0; i < 9; i++) { const a = random() * 6.28, r = r0 + random() * (r1 - r0), x = P.pos.x + cos(a) * r, z = P.pos.z + sin(a) * r, y = Z.Path.stand(x, z, u.pos.y); if (y == null || (Z.Water && Z.Water.depthAt(x, z) > 0.3 && y < W().heightAt(x, z) + 0.3)) continue; const q = { x, y, z }; if (Z.Path.straight(u.pos, q)) return q; } return null; };
  const fire = (u) => { for (const f of W().fires) if (hypot(f.x - u.pos.x, f.z - u.pos.z) < 7 && Math.abs(f.y - u.pos.y) < 1.2 && (f.r || 0.5) > 0.3) { const a = atan2(u.pos.z - f.z, u.pos.x - f.x) + (random() - 0.5), x = f.x + cos(a) * 1.15, z = f.z + sin(a) * 1.15, y = Z.Path.stand(x, z, u.pos.y); if (y != null && Z.Path.straight(u.pos, { x, y, z })) return { x, y, z, face: [f.x, f.z] }; } return null; };
  const seat = (u, P) => { const L = Z.Settle && Z.Settle.seats ? Z.Settle.seats(u.pos.x, u.pos.z, 8) : []; for (const q of L) if (Math.abs(q.y - u.pos.y) < 0.8 && hypot(q.x - P.pos.x, q.z - P.pos.z) > 0.8 && Z.Path.straight(u.pos, { x: q.ax != null ? q.ax : q.x, y: q.y, z: q.az != null ? q.az : q.z })) return q; return null; };
  const ACTS = [['look', 3], ['scan', 2], ['fold', 2], ['wander', 3.2], ['rummage', 1.6], ['stretch', 0.8], ['warm', 3], ['sit', 2.6], ['watch', 2]];
  function begin(u, P) {
    const L = u.life || (u.life = {}), cold = (P.temp != null && P.temp < 36.4) || (W().dayness || 0) < 0.35; let s = 0; const w = ACTS.map(([k, n]) => { const v = k === L.was ? n * 0.15 : k === 'warm' && cold ? n * 2 : n; s += v; return [k, v]; }); let q = random() * s, act = 'look'; for (const [k, v] of w) if ((q -= v) <= 0) { act = k; break; }
    L.at = null; L.way = null; L.fix = null; L.pose = null; L.face = null; L.t = 5 + random() * 8; if (act === 'warm') { const f = fire(u); if (f) { L.at = f; L.face = f.face; L.pose = 'warm'; L.t += 8; } else act = 'fold'; }
    if (act === 'sit') { const f = seat(u, P); if (f) { L.seat = f; L.at = { x: f.ax != null ? f.ax : f.x, y: f.y, z: f.az != null ? f.az : f.z }; L.pose = 'sit'; L.t += 14; } else act = 'wander'; } if (act !== 'sit') L.seat = null;
    if (act === 'wander' || act === 'rummage') { const f = spot(u, P, 2.2, 6); if (f) L.at = f; if (act === 'rummage') L.pose = 'kneel'; } if (act === 'scan') L.pose = 'scan'; if (act === 'fold') L.pose = 'fold'; if (act === 'stretch') { L.pose = 'stretch'; L.t = 3.2; }
    if (act === 'look' || act === 'watch' || act === 'scan' || act === 'wander') { const a = act === 'watch' ? atan2(u.pos.x - P.pos.x, u.pos.z - P.pos.z) : random() * 6.28; L.face = [u.pos.x + sin(a) * 9, u.pos.z + cos(a) * 9]; if (L.at) L.face = [L.at.x + sin(a) * 9, L.at.z + cos(a) * 9]; } L.act = L.was = act; L.t0 = L.t;
  }
  const stop = CO.stop = (u) => { const L = u.life; if (L && L.act) { if (u.fix) { const f = u.fix; u.fix = null; if (f.ax != null) { u.pos.x = f.ax; u.pos.z = f.az; } } u.poseName = null; L.act = null; L.way = null; L.at = null; } };
  // returns how fast they walk, or null when they should simply follow
  CO.step = (u, dt, P, gx, gz, gDist) => {
    const L = u.life || (u.life = {}), mv = hypot(P.vel.x, P.vel.z); u.sayT = (u.sayT == null ? 40 + random() * 60 : u.sayT) - dt; L.still = mv > 0.7 ? 0 : (L.still || 0) + dt; const dP = hypot(P.pos.x - u.pos.x, P.pos.z - u.pos.z);
    if (L.still > 2.2 && dP < 11 && Math.abs(P.pos.y - u.pos.y) < 1.4) { // you stand still: they get on with something
      if (!L.act || (L.t -= dt) <= 0) { if (L.act) stop(u); begin(u, P); } speak(u, P); const q = L.at; if (q) { const d = hypot(q.x - u.pos.x, q.z - u.pos.z); if (d > 0.22 && !u.fix) { const st = min(1.35 * dt, d); u.pos.x += (q.x - u.pos.x) / d * st; u.pos.z += (q.z - u.pos.z) / d * st; u.yaw += angDiff(u.yaw, atan2(q.x - u.pos.x, q.z - u.pos.z)) * min(1, dt * 6); u.poseName = null; if (L.last != null && L.last - d < 0.3 * dt) { L.stuck = (L.stuck || 0) + dt; if (L.stuck > 1) { L.at = null; L.pose = null; L.stuck = 0; L.seat = null; } } else L.stuck = 0; L.last = d; return 1.35; } L.at = null; L.last = null; if (L.seat) { u.fix = L.seat; u.poseH = L.seat.h; } }
      if (u.fix) { const f = u.fix, k = 1 - Math.exp(-dt * 5); u.pos.x += (f.x - u.pos.x) * k; u.pos.z += (f.z - u.pos.z) * k; u.yaw += angDiff(u.yaw, f.yaw) * min(1, dt * 5); } else if (L.face) u.yaw += angDiff(u.yaw, atan2(L.face[0] - u.pos.x, L.face[1] - u.pos.z)) * min(1, dt * 2.6);
      u.poseName = L.pose; return 0;
    }
    if (L.act) stop(u); u.poseName = null;
    // on the move: they start a little after you, hold a loose place to one side, and walk, jog or run as it takes
    if (gDist < (L.going ? 1.3 : 3.2) && dP < 7) { L.going = false; L.way = L.req = null; return 0; } L.going = true; const spd = gDist > 13 ? 6.2 : gDist > 6.5 ? 4.6 : max(1.5, min(3.4, mv > 0.5 ? mv + 0.4 : 1.7));
    if (L.way) { const p = L.way[0]; if (!p || hypot(P.pos.x - L.wx, P.pos.z - L.wz) > 7) L.way = null; else { const d = hypot(p.x - u.pos.x, p.z - u.pos.z); if (d < 0.25) L.way.shift(); else { const st = min(spd * dt, d); u.pos.x += (p.x - u.pos.x) / d * st; u.pos.z += (p.z - u.pos.z) / d * st; u.yaw += angDiff(u.yaw, atan2(p.x - u.pos.x, p.z - u.pos.z)) * min(1, dt * 8); } return spd; } }
    if (L.req) { if (L.req.state === 'done') { L.way = L.req.pts.slice(); L.wx = P.pos.x; L.wz = P.pos.z; L.req = null; } else if (L.req.state === 'fail') { L.req = null; L.blockT = -6; } }
    const ex = gx - u.pos.x, ez = gz - u.pos.z, d = hypot(ex, ez) || 1; u.pos.x += ex / d * spd * dt; u.pos.z += ez / d * spd * dt; u.yaw += angDiff(u.yaw, atan2(ex, ez)) * min(1, dt * 8);
    // held up by a wall or a car: ask for a way round
    const got = L.px != null ? hypot(u.pos.x - spd * dt * ex / d - L.px, u.pos.z - spd * dt * ez / d - L.pz) : spd * dt; L.px = u.pos.x - ex / d * spd * dt; L.pz = u.pos.z - ez / d * spd * dt; L.blockT = (L.blockT || 0) + (got < spd * dt * 0.35 ? dt : -dt * 2); if (L.blockT < 0 && L.blockT > -5) L.blockT = 0; if (L.blockT > 0.45 && !L.req) { L.blockT = 0; L.req = Z.Path.request(u.pos, P.pos); } return spd;
  };
  void _d; void _o; void PI;
})();
