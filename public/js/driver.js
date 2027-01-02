// The driver: your own body at the wheel, in every vehicle, seen from behind and from inside. It is the same figure you see
// when you look down on foot, sat on the real seat, feet on the pedals and hands closed round the wheel or handlebars
// (hands.js). Also the head you look out of in the cabin view, the gears, and the free look round while you drive.
// In the vehicle's own space +X is forward, +Y up and +Z the right hand side.
(() => {
  const Z = window.Z, DR = (Z.Driver = {}), V = Z.M.Vector3, Q = Z.M.Quaternion, M4 = Z.M.Matrix4, { clamp, lerp, damp } = Z;
  const DOWN = new V(0, -1, 0), X = new V(1, 0, 0), Y = new V(0, 1, 0);
  const _a = new V(), _b = new V(), _c = new V(), _d = new V(), _e = new V(), _q = new Q(), _q2 = new Q(), _q3 = new Q(), _m = new M4(), _m2 = new M4(), _s = new V(1, 1, 1);
  let fig = null; // { mesh, bones, dims, fingers, at }: made the first time you get into something

  const ease = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

  // where they sit: the hips, how far they lean back (under 0) or forward, both feet and what they steer with
  DR.seat = (v) => {
    if (v._seat) return v._seat;
    if (v.kind === 'atv') return (v._seat = { hip: [-0.27, 1.10, 0], lean: 0.34, feet: [[0.02, 0.45, -0.32], [0.02, 0.45, 0.32]], toe: 0.02, apart: 0.55, atv: true, roof: 9 });
    const P = Z.CarBody.MODELS[v.mesh.userData.wreck.model], z = -0.385, px = P.fw[0] - (P.bed ? 0.36 : 0.34), py = P.floor + 0.135;
    return (v._seat = { hip: [P.seat[0] + (P.bed ? 0.085 : -0.055), P.seatY + 0.185, z], lean: P.bed || P.army ? -0.16 : -0.27, feet: [[px - 0.05, py - 0.02, z - 0.15], [px, py + 0.01, z + 0.12]], toe: -0.62, apart: 0.12, roof: Math.min(P.roof - 0.065, P.belt + 0.575), P });
  };

  // hands on the wheel or the bars, sized for this body, in the wheel's own space (as rifles are held, npcs.js)
  const HOLDS = {};
  const holdsOn = (kind, pivot, sc) => {
    const key = kind + sc.toFixed(3); let H = HOLDS[key]; if (H) return H; const HD = Z.Hands, all = Z.Guns.shapesOf(pivot), G = Z.Guns.wheelGrip(kind); H = HOLDS[key] = {};
    for (const k of [1, -1]) {
      const o = Object.assign({ sc }, G(k)); o.left = k < 0; o.tris = HD.triangles(all, new V(...o.at), 0.13); const h = HD.hold(o), e = h.m.elements;
      H[k > 0 ? 'R' : 'L'] = { at: h.at.clone(), off: h.p.clone().sub(h.at), f: new V(-e[4], -e[5], -e[6]), b: new V(e[8], e[9], e[10]), pose: h.pose, sc, e: kind === 'atv' ? [k * -0.85, -0.45, -0.35] : [k * -0.62, -0.95, -0.10] };
    }
    return H;
  };

  // the right hand leaves the wheel for the gear lever while they change gear: how much of it is there, and how it lies on the knob
  DR.shifting = (v) => { const K = v.cabin; if (!K || !K.lever || !(v.shiftT > 0) || v._seq) return 0; const p = 1 - v.shiftT / 0.62; return ease(0, 0.28, p) * (1 - ease(0.66, 1, p)); };
  let KNOB = null; DR.knob = () => { if (!KNOB) { const HD = Z.Hands, mk = (sc) => HD.hold({ sc, at: [0, 0.018, 0], thumbSide: [0.10, 0.12, -1], fingers: [0.86, -0.50, 0.08], tris: new Float64Array(0), loose: HD.POSES.grip, lift: 0.014 }); KNOB = { own: mk(HD.OWN), mk }; } return KNOB; };

  function figure() {
    if (fig) return fig; const own = Z.Game && Z.Game._in && Z.Game._in.body ? Z.Game._in.body() : null, b = own ? Z.Zombies.clone(own) : Z.Zombies.build('player', 4242), F = b.skeleton.fingers, h = F.hands, e = h[0].H;
    b.mesh.frustumCulled = false; b.mesh.castShadow = true; b.mesh.receiveShadow = true;
    fig = { mesh: b.mesh, bones: b.bones, dims: b.dims, fingers: { L: h[0].pose, R: h[1].pose, size: Math.hypot(e[1], e[5], e[9]), all: F }, pivot: new Z.S.Object3D(), t: 0, headY: 0, headP: 0, in: 0 };
    return fig;
  }
  DR.reset = () => { if (fig && fig.mesh.parent) fig.mesh.parent.remove(fig.mesh); fig = null; };
  DR.figure = () => fig;

  // two bones reach for a point: thigh and shin. All in the space the upper one hangs in
  function reach(up, low, L1, L2, to, pole) {
    const S = up.position; _d.subVectors(to, S); const far = (L1 + L2) * 0.997; let q = _d.length() || 1e-4; if (q > far) q = far; _d.normalize();
    _e.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize(); const a = clamp((L1 * L1 - L2 * L2 + q * q) / (2 * q), -L1, L1);
    _c.copy(_e).multiplyScalar(Math.sqrt(Math.max(0, L1 * L1 - a * a))).addScaledVector(_d, a); // the knee, from the hip
    up.quaternion.setFromUnitVectors(DOWN, _b.copy(_c).normalize()); _b.copy(_d).multiplyScalar(q).sub(_c).normalize(); _q.setFromUnitVectors(DOWN, _b); _q2.copy(up.quaternion).invert(); low.quaternion.multiplyQuaternions(_q2, _q);
  }

  const HEAD = [];
  DR.show = (v) => { const f = figure(); if (f.mesh.parent !== v.chassis) v.chassis.add(f.mesh); f.v = v; f.mesh.visible = true; return f; };
  DR.hide = () => { if (fig) { if (fig.mesh.parent) fig.mesh.parent.remove(fig.mesh); fig.v = null; } };

  // ---- getting in and out. `u` runs from 0, stood beside it, to 1, sat at the wheel; getting out is the same thing backwards
  DR.stance = (v, S = DR.seat(v)) => S.atv ? [S.hip[0] + 0.10, -0.80] : [S.hip[0] + 0.12, -(S.P.half + 0.46) * (S.sg || 1)]; // where they stand to get in, across from the wheel
  DR.doorAt = (u) => ease(0.02, 0.24, u) - ease(0.74, 0.95, u);
  const _o = new V(), _r = [new V(), new V()], legs = (f, S, u, b0) => { // where the hips and feet are on the way
    const atv = S.atv, st = DR.stance(f.v, S), d = f.dims, b = ease(0.16, 0.74, u); f.way = b; f.hipOut = [st[0], d.legLen - 0.035, st[1]]; void b0;
    const ky = ease(0, atv ? 0.7 : 0.85, b), kz = atv ? ease(0.10, 1, b) : ease(0.05, 0.85, b); _o.set(lerp(st[0], S.hip[0], b), lerp(f.hipOut[1], S.hip[1], ky) + (atv ? 0.20 * Math.sin(Math.PI * b) : 0), lerp(st[1], S.hip[2], kz));
    const out = [[st[0] - 0.03, 0.095, st[1] - 0.09], [st[0] + 0.06, 0.095, st[1] + 0.11]], t = atv ? [ease(0.0, 0.35, b), ease(0.30, 0.95, b)] : [ease(0.48, 0.95, b), ease(0.02, 0.50, b)];
    for (let n = 0; n < 2; n++) { const a = out[n], F = S.feet[n], k = t[n], arc = Math.sin(Math.PI * k); _r[n].set(lerp(a[0], F[0], k) - (atv && n ? arc * 0.62 : 0), lerp(a[1], F[1], k) + arc * (atv ? (n ? 0.86 : 0.10) : 0.26), lerp(a[2], F[2], k)); }
    return t;
  };

  // ---- every frame, once the vehicle has moved. `inside`: seen from their own eyes, so no head and no arms (those are
  // the arms you always see, weapons.js)
  // the other seats: beside the driver, and behind on the bench of the closed ones
  DR.place = (v, n) => { const S = DR.seat(v); if (!n || S.atv) return S; const L = v._seats || (v._seats = []); if (L[n]) return L[n]; const k = n === 2 ? -1 : 1, x = n > 1 ? -0.92 : 0; return (L[n] = Object.assign({}, S, { sg: -k, hip: [S.hip[0] + x, S.hip[1], -S.hip[2] * k], feet: [[S.feet[0][0] + x * 0.9 - 0.06, S.feet[0][1], -S.hip[2] * k - 0.13], [S.feet[1][0] + x * 0.9 - 0.06, S.feet[1][1], -S.hip[2] * k + 0.13]], rider: true })); };
  // somebody else at the wheel, or beside it (drivers.js): a figure of theirs, made once for each of them
  DR.figureOf = (u) => u._drv || (u._drv = { mesh: u.mesh, bones: u.bones, dims: u.dims, fingers: u.fingers, pivot: new Z.S.Object3D(), t: Math.random() * 9, headY: 0, headP: 0, in: 0 });
  DR.pose = (v, dt, inside, u = 1, who = null) => {
    if (who) who.v = v; const f = who || DR.show(v), S = (who && who.S) || DR.seat(v), lap = !!S.rider, B = Z.Zombies.B, going = u < 1, w = going ? legs(f, S, u) : null, wb = going ? f.way : 1, noArms = lap || (inside && !(going && wb < 0.93)), b = f.bones, d = f.dims, side = clamp((v.yawV || 0) * v.speed / 9, -1, 1), push = v._push || 0;
    f.t += dt; f.lean = damp(f.lean || 0, side, 5, dt); f.fore = damp(f.fore || 0, clamp(push, -1, 1), 5, dt);
    const shake = Math.min(1, Math.abs(v.speed) / 14) * 0.004, bump = Math.sin(f.t * 23) * shake + Math.sin(f.t * 37 + 1) * shake * 0.6;
    if (going) f.mesh.position.set(_o.x, 0, _o.z); else f.mesh.position.set(S.hip[0], 0, S.hip[2]); const yaw = Math.PI / 2 - (S.sg || 1) * (going ? (S.atv ? 0.55 : 0.95) * (1 - ease(0.42, 0.98, wb)) : 0); f.mesh.rotation.set(0, yaw, 0);
    // the hips sit still; the back gives with the car: into the seat on the gas, forward on the brakes, out in a bend
    const duck = going ? Math.sin(Math.PI * Math.min(1, wb * 1.05)) * (S.atv ? 0.35 : 0.50) : 0, L = S.lean * wb, gx = duck * 0.5 + f.fore * (S.atv ? -0.06 : -0.045), rz = f.lean * (S.atv ? 0.20 : -0.07);
    b[B.root].position.set(0, (going ? _o.y : S.hip[1]) + bump * 0.4, 0); b[B.root].rotation.set(L * 0.8 + duck * 0.45, 0, S.atv ? rz * 0.4 : 0);
    b[B.spine].rotation.set(L * 0.25 + gx, 0, rz * 0.5); const tw = v.wheelPivot && S.atv ? v.wheelPivot.rotation.y * 0.55 : 0; b[B.chest].rotation.set((S.atv ? 0.12 : 0.12) + gx, tw, rz * 0.5);
    // the head stays level and looks where they are going, or where you look
    const back = v.speed < -0.6 && !inside ? 1 : 0; f.turn = damp(f.turn || 0, inside ? 0 : clamp((v.steer || 0) * 0.9 + (DR.look.yaw || 0) * 0.6, -1.0, 1.0) + back * 1.0, 6, dt);
    const lift = -(L * 1.05 + 0.12) - (gx - duck * 0.5) * 2 - duck * 0.25; b[B.neck].rotation.set(lift * 0.55, f.turn * 0.4 - tw * 0.8, -rz * 0.4); b[B.head].rotation.set(lift * 0.45 + bump * 2, f.turn * 0.6, -rz * 0.3); b[B.jaw].rotation.set(0, 0, 0);
    HEAD.length = 0; HEAD.push(B.neck, B.head, B.jaw, B.lUA, B.rUA); for (let i = 0; i < 5; i++) { const k = (i < 3 ? inside : noArms && !lap) ? 0.0001 : 1, q = b[HEAD[i]]; if (q.scale.x !== k) q.scale.setScalar(k); }
    // feet: the right one goes from the brake to the gas and presses it, the left rests by the clutch
    _q3.copy(b[B.root].quaternion).invert();
    f.gas = damp(f.gas || 0, push > 0.05 ? 1 : 0, 9, dt); f.brk = damp(f.brk || 0, v.braking || push < -0.05 ? 1 : 0, 9, dt); f.clu = damp(f.clu || 0, v.shiftT > 0 ? 1 : 0, 14, dt);
    for (let n = 0; n < 2; n++) {
      const F = S.feet[n], s = n ? -1 : 1, th = b[n ? B.rTh : B.lTh], sh = b[n ? B.rSh : B.lSh], ft = b[n ? B.rF : B.lF]; let fx = F[0], fy = F[1], fz = F[2], toe = S.toe;
      if (!S.atv) { if (n) { fz -= f.brk * 0.10; fx += f.gas * 0.018 - f.brk * 0.004; toe += f.gas * 0.16 + f.brk * 0.08; } else { fz += f.clu * 0.05; fx += f.clu * 0.05; toe += f.clu * 0.12; } }
      if (going) { fx = _r[n].x; fy = _r[n].y; fz = _r[n].z; toe *= w[n]; } { const ux = fx - f.mesh.position.x, uz = fz - f.mesh.position.z, c0 = Math.cos(yaw), s0 = Math.sin(yaw); _a.set(ux * c0 - uz * s0, fy - b[B.root].position.y, ux * s0 + uz * c0).applyQuaternion(_q3); } // as the hips see it
      _c.set(s * S.apart, S.atv ? 0.55 : 1, S.atv ? 0.8 : 0.55); reach(th, sh, d.thighL, d.shinL, _a, _s.copy(_c).normalize());
      _q.copy(b[B.root].quaternion).multiply(th.quaternion).multiply(sh.quaternion).invert(); _q2.setFromAxisAngle(X, -(-toe)); _q3.setFromAxisAngle(Y, s * (S.atv ? 0.18 : 0.14)); ft.quaternion.copy(_q).multiply(_q3).multiply(_q2); _q3.copy(b[B.root].quaternion).invert();
    }
    _s.set(1, 1, 1);
    if (lap) for (const s of [1, -1]) { const k = going ? wb : 1, sw = Math.sin(f.t * 0.7 + s) * 0.03; b[s > 0 ? B.lUA : B.rUA].rotation.set(-0.42 * k + sw, 0, s * 0.10); b[s > 0 ? B.lFA : B.rFA].rotation.set(-0.95 * k, 0, -s * 0.22 * k); b[s > 0 ? B.lH : B.rH].rotation.set(0, 0, 0); }
    // hands: where the wheel is now, in the chest's own space. Past a quarter turn they feed it through instead of crossing
    const W = v.wheelPivot; if (!noArms && W && f.fingers.all.near !== false) {
      const atv = !!S.atv, H = holdsOn(atv ? 'atv' : 'car', W, f.fingers.size); v.chassis.updateWorldMatrix(true, false); f.mesh.updateMatrixWorld(true);
      const a = atv ? W.rotation.y : 1.15 * Math.tanh(W.rotation.x / 1.15); _q.setFromEuler(new Z.M.Euler(atv ? W.rotation.x : a, atv ? a : W.rotation.y, W.rotation.z)); _m.compose(W.position, _q, _s).premultiply(v.chassis.matrixWorld).premultiply(_m2.copy(b[B.chest].matrixWorld).invert());
      _m.decompose(f.pivot.position, f.pivot.quaternion, _b); f.riflePivot = f.pivot; f.holds = H; const sh = DR.shifting(v); if (sh > 0) { // the knob, as the wheel sees it
        const kh = f.knob || (f.knob = (() => { const h = DR.knob().mk(f.fingers.size), e = h.m.elements; return { at: h.at.clone(), off: h.p.clone().sub(h.at), f: new V(-e[4], -e[5], -e[6]), b: new V(e[8], e[9], e[10]), pose: h.pose }; })()), Kb = v.cabin, inv = _q3.copy(W.quaternion).setFromEuler(new Z.M.Euler(a, W.rotation.y, W.rotation.z)).invert(); Kb.lever.updateMatrix(); _a.set(...Kb.knob).applyMatrix4(Kb.lever.matrix).sub(W.position).applyQuaternion(inv);
        const R = H.R, mix = (x, y, m) => x.clone().lerp(y.clone().applyQuaternion(inv), m), S1 = { at: R.at.clone().add(R.off).lerp(kh.off.clone().add(kh.at).applyQuaternion(inv).add(_a), sh), off: new V(), f: mix(R.f, kh.f, sh).normalize(), b: mix(R.b, kh.b, sh).normalize(), pose: sh > 0.5 ? kh.pose : R.pose, sc: R.sc, e: R.e }; f.holds = { L: H.L, R: S1 };
      } Z.NPCs.holdRifle(f, b, B, d);
      const e = 1 - Math.exp(-dt * 18); Z.Hands.ease(f.fingers.R, f.holds.R.pose, e); Z.Hands.ease(f.fingers.L, H.L.pose, e);
      if (going) for (const s of [1, -1]) { // the arms swing, find the wheel, and the left one pulls the door to on the way
        const ua = b[s > 0 ? B.lUA : B.rUA], fa = b[s > 0 ? B.lFA : B.rFA], hb = b[s > 0 ? B.lH : B.rH], k = s > 0 ? ease(0.90, 1, u) : ease(0.30, 0.85, wb), pull = s > 0 && !atv ? ease(0.60, 0.74, u) * (1 - ease(0.88, 0.98, u)) : 0, grab = s > 0 && !atv ? ease(0, 0.08, u) * (1 - ease(0.12, 0.26, u)) : 0;
        _q.setFromEuler(new Z.M.Euler(-0.25 - pull * 0.75 - grab * 0.9 - duck * 0.5, 0, s * (0.10 + pull * 0.62))); ua.quaternion.slerp(_q, 1 - k); _q.setFromEuler(new Z.M.Euler(-0.45 - pull * 0.35 - grab * 0.3 - duck * 0.4, 0, 0)); fa.quaternion.slerp(_q, 1 - k); hb.quaternion.slerp(_q2.set(0, 0, 0, 1), 1 - k); if (k < 0.6) Z.Hands.ease(s > 0 ? f.fingers.L : f.fingers.R, Z.Hands.POSES[pull > 0.4 || grab > 0.4 ? 'grip' : 'rest'], 1);
      }
    }
    return f;
  };

  // the eye they look out of, in the vehicle's space
  DR.eye = (v, out) => {
    const S = DR.seat(v), d = figure().dims, up = d.spineL + d.chestL + 0.08, L = S.lean, h = 0.145 * d.hs + 0.075; // up the back, then neck and head
    out.set(S.hip[0] + Math.sin(L) * up * 0.92 + 0.115, S.hip[1] + Math.cos(L) * up + h, S.hip[2]); out.y = Math.min(out.y, S.roof - 0.165); return out;
  };

  // the eye while they get in: wherever the head is just now, in the world
  DR.headAt = (out) => { const f = fig, B = Z.Zombies.B, b = f.bones[B.head]; f.mesh.updateMatrixWorld(true); out.set(0, 0, 0).applyMatrix4(f.bones[B.neck].matrixWorld); const e = f.mesh.matrixWorld.elements; out.y += 0.165 * f.dims.hs + 0.05; out.x += e[8] * 0.10; out.z += e[10] * 0.10; void b; return out; };

  // ---- looking round with the mouse while you drive, from inside and from behind. It swings back by itself once you
  // have left the mouse alone for a moment and the wheels are turning
  DR.look = { yaw: 0, pitch: 0, idle: 9 };
  DR.steerLook = (dx, dy, dt, v, inside) => {
    const L = DR.look; if (dx || dy) { L.yaw -= dx; L.pitch -= dy; L.idle = 0; } else L.idle += dt;
    if (L.idle > 1.6 && v && Math.abs(v.speed) > 1.5) { const k = 1 - Math.exp(-dt * 3.2); L.yaw -= L.yaw * k; L.pitch -= L.pitch * k; }
    if (inside) { L.yaw = clamp(L.yaw, -2.5, 2.5); L.pitch = clamp(L.pitch, -1.05, 0.75); } else { if (L.yaw > Math.PI) L.yaw -= Math.PI * 2; if (L.yaw < -Math.PI) L.yaw += Math.PI * 2; L.pitch = clamp(L.pitch, -0.9, 0.35); }
  };
})();
