// The mixing desk. Every sound in the game is made ahead by a background worker (sound_worker.js, sound_bank.js) and only
// played here, which costs next to nothing: a player, a volume and a direction each. So a big fight can't drown the part of
// the game that makes sound any more. This file decides who is heard: a fixed number of voices, the near and the important
// first; the nearest through a model of the human head; one room's echo at a time; a limiter at the end of it all.
// A watchman looks twice a second whether sound really comes out, and puts it right if not.
(() => {
  'use strict';
  const Z = window.Z, { min, max, abs, exp, sqrt, floor, sin, cos, atan2, hypot, PI } = Math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), fin = (v, d) => (typeof v === 'number' && v - v === 0 ? v : d);
  // own random numbers: sounds are cosmetic, so they never draw from (and shift) the game's shared Math.random
  let fseed = 0x5a0d1e; const frand = () => { fseed = (fseed + 0x6d2b79f5) | 0; let x = Math.imul(fseed ^ (fseed >>> 15), 1 | fseed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const rr = (a, b) => a + (b - a) * frand();
  const A = (Z.Audio = { ready: false, vol: 0.8, musicVol: 0.45, zone: 'outdoor', verbAmt: 1 });
  let ctx = null, N = null, worker = null, paused = false;
  const now = () => ctx.currentTime;

  // ---------------------------------------------------------------- the desk: everything between a sound and the ears
  const VOICES = 60, HEADS = 26; // voices at once, and how many of those go through the head model
  // The first bounces off the ground and the walls, which reach each ear a little apart: they are what tells you that a
  // sound is out there, and not between your ears. Few and far between outdoors, many and close together in a room
  function bounces(inside) {
    const SR = ctx.sampleRate, b = ctx.createBuffer(2, floor(SR * 0.07), SR), ch = [0, 1].map(() => new Float32Array(floor(SR * 0.07))), B = inside ? [[3.1, 0.50, 0.2], [5.3, 0.46, -1.2], [7.9, 0.42, 1.3], [10.7, 0.36, -0.5], [14.1, 0.33, 2.4], [18.6, 0.29, -2.2], [23.9, 0.24, 0.9], [30.2, 0.20, -1.5], [38.0, 0.16, 1.7], [47.0, 0.12, -0.8]] : [[3.4, 0.40, 0.1], [11.8, 0.16, -1.4], [19.3, 0.13, 1.2], [31.0, 0.09, -2.3], [44.0, 0.07, 2.0]];
    for (const [ms, g, a] of B) for (const e of [0, 1]) { // how long the head makes one ear wait, and how much it takes off the top there
      const toward = sin(a) * (e ? 1 : -1), at = (ms + 0.33 * (1 - toward)) / 1000 * SR, soft = (inside ? 2.2 : 3) + (1 - toward) * 2.6, n = floor(soft * 4), k = g * (0.78 + 0.22 * toward) / soft; for (let i = 0; i < n; i++) { const j = floor(at) + i; if (j < ch[e].length) ch[e][j] += k * exp(-i / soft); } }
    ch.forEach((d, c) => (b.copyToChannel ? b.copyToChannel(d, c) : b.getChannelData(c).set(d))); return b;
  }
  function wire() {
    const g = (v) => { const q = ctx.createGain(); q.gain.value = v; return q; }, n = {};
    n.out = g(0.92); n.out.connect(ctx.destination);
    // nothing leaves louder than the speakers can play: a fast limiter, then a curve that rounds what slips through
    const clip = ctx.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 1.5, a = abs(x); c[i] = a < 0.8 ? x : (x < 0 ? -1 : 1) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)); } clip.curve = c;
    const pre = g(1 / 1.5), lim = ctx.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09; lim.connect(pre); pre.connect(clip); clip.connect(n.out);
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -11; glue.knee.value = 12; glue.ratio.value = 1.6; /* (gently: pressed any harder, the far comes out as loud as the near) */ glue.attack.value = 0.012; glue.release.value = 0.2; glue.connect(lim);
    n.master = g(A.vol); n.master.connect(glue); n.tap = ctx.createAnalyser(); n.tap.fftSize = 256; clip.connect(n.tap);
    n.sfxLp = ctx.createBiquadFilter(); n.sfxLp.type = 'lowpass'; n.sfxLp.frequency.value = 20000; n.sfxLp.Q.value = 0.6; n.sfxLp.connect(n.master); // a blast in the ears, a closed cab, under water
    n.sfx = g(1); n.sfx.connect(n.sfxLp); n.ui = g(0.9); n.ui.connect(n.master); n.amb = g(0.75); n.ambDuck = g(1); n.amb.connect(n.ambDuck); n.ambDuck.connect(n.sfxLp);
    n.music = g(A.musicVol); n.musDuck = g(1); n.music.connect(n.musDuck); n.musDuck.connect(n.master);
    n.verbIn = g(1); n.verbOut = g(1); n.verbOut.connect(n.sfxLp); n.early = {}; for (const k of ['out', 'in']) { const i = g(1), c = ctx.createConvolver(); c.normalize = false; c.buffer = bounces(k === 'in'); i.connect(c); c.connect(n.sfxLp); n.early[k] = i; } n.room = null; n.roomKind = ''; n.listener = ctx.listener;
    return n;
  }
  function open() {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
    try { ctx = new C({ latencyHint: 0.03, sampleRate: 48000 }); } catch (e) { // (the rate the sounds are made at: nothing has to be converted as it plays)
      try { ctx = new C(); } catch (q) { ctx = null; return false; } }
    if (typeof ctx.sampleRate !== 'number') { ctx = null; return false; } // (a stand-in, as in the tests: nothing to play on)
    N = wire(); A.setVolume(A.vol, A.musicVol);
    return true;
  }
  A.init = () => {
    if (ctx) { if (ctx.state !== 'running' && !paused && ctx.resume) ctx.resume(); return; }
    if (!open()) return; A.ready = true; hire(); watch.start();
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => { watch.check = 4; });
  };
  A.setVolume = (v, m) => { A.vol = fin(v, 0.8); A.musicVol = fin(m, 0.45); if (N) { N.master.gain.value = A.vol; N.music.gain.value = A.vol > 0.001 ? min(4, 0.8 * A.musicVol / A.vol) : 0; } };
  A.suspend = (on) => { paused = !!on; if (ctx) on ? ctx.suspend() : ctx.resume(); };

  // ---------------------------------------------------------------- the sounds themselves, as the worker hands them over
  const bank = new Map(), inbox = []; A.bank = bank; // name -> takes (the sound card's own buffers)
  function hire() {
    if (worker || typeof Worker !== 'function') return;
    try { worker = new Worker('/js/sound_worker.js'); } catch (e) { return; }
    worker.onmessage = (e) => { const m = e.data; if (m.name) inbox.push(m); else if (m.error) console.warn('sound:', m.error); else if (m.done) A.complete = true; };
    worker.onerror = (e) => console.warn('sound worker:', e.message || 'stopped'); worker.postMessage({ go: true }); for (const q of want) worker.postMessage(q); want.length = 0;
  }
  const want = []; const ask = (q) => (worker ? worker.postMessage(q) : want.push(q));
  const fitTo = (d, k) => { const n = floor(d.length / k), o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * k, j = floor(p), t = p - j; o[i] = (d[j] || 0) * (1 - t) + (d[j + 1] || 0) * t; } return o; };
  A.take = (m) => { if (m.name.startsWith('ir_') && m.rate !== ctx.sampleRate) { m.ch = m.ch.map(d => fitTo(d, m.rate / ctx.sampleRate)); m.rate = ctx.sampleRate; } const b = ctx.createBuffer(m.ch.length, m.ch[0].length, m.rate); m.ch.forEach((d, c) => (b.copyToChannel ? b.copyToChannel(d, c) : b.getChannelData(c).set(d))); let L = bank.get(m.name); if (!L) bank.set(m.name, (L = [])); L[m.i] = b; if (m.name.startsWith('ir_')) irs(m.name); };
  const unpack = () => { let left = 90000; while (inbox.length && left > 0) { const m = inbox.shift(); left -= m.ch.length * m.ch[0].length; A.take(m); } }; // a little each time, never a pile in one frame
  const last = new Map(); // a take is never played twice running
  const pickTake = (name) => { const L = bank.get(name); if (!L) return null; let n = 0; for (const b of L) if (b) n++; if (!n) return null; let i = (frand() * L.length) | 0; if (n > 1 && i === last.get(name)) i = (i + 1) % L.length; for (let k = 0; k < L.length && !L[i]; k++) i = (i + 1) % L.length; last.set(name, i); return L[i]; };

  // ---------------------------------------------------------------- voices
  const live = []; let limit = VOICES, heads = 0; A.live = live; const stat = (A.stat = { played: 0, dropped: 0, stolen: 0, rebuilt: 0, peak: 0, slow: 0 });
  const ear = { x: 0, y: 0, z: 0, fx: 0, fz: -1 }, _o = new Z.M.Vector3(), _d = new Z.M.Vector3();
  const free = (v) => { if (v.gone) return; v.gone = true; const i = live.indexOf(v); if (i >= 0) live.splice(i, 1); if (v.head) heads--; v.src.onended = null; for (const n of v.nodes) try { n.disconnect(); } catch (e) { /* already */ } };
  const hush = (v, t = 0.012) => { if (v.gone || v.ending) return; v.ending = true; try { const a = now(); v.g.gain.cancelScheduledValues(a); v.g.gain.setTargetAtTime(0, a, t / 3); v.src.stop(a + t * 2); } catch (e) { free(v); } };
  // is there a wall between? Asked once for each place and a third of a second, and no more than a few times a frame
  const walls = new Map(); let rays = 0;
  A.forgetWalls = () => walls.clear(); // (for the tests)
  const behind = (x, y, z, d) => {
    if (d < 1.6 || d > 120 || !Z.World || !Z.World.ray) return 0; const k = ((x / 2) | 0) + ',' + ((y / 2) | 0) + ',' + ((z / 2) | 0), t = performance.now(), w = walls.get(k); if (w && t - w.t < 330) return w.on; if (rays >= 6) return w ? w.on : 0; rays++;
    // straight at it; and if something is in the way, over the top of that: what can go round a corner or a fence is only half hushed
    const see = (ax, ay, az, bx, by, bz) => { const l = hypot(bx - ax, by - ay, bz - az); if (l < 0.8) return true; _o.set(ax, ay, az); _d.set((bx - ax) / l, (by - ay) / l, (bz - az) / l); const h = Z.World.ray(_o, _d, l - 0.55); return !(h && h.t < l - 0.55); };
    let on = 0; try { if (!see(ear.x, ear.y, ear.z, x, y, z)) { const up = 1.5 + d * 0.06, mx = (x + ear.x) / 2, mz = (z + ear.z) / 2, my = max(y, ear.y) + up; on = see(ear.x, ear.y, ear.z, mx, my, mz) && see(x, y + 0.2, z, mx, my, mz) ? 0.45 : 1; } } catch (e) { on = 0; } if (walls.size > 200) walls.clear(); walls.set(k, { t, on }); return on;
  };
  const side = (x, z, d) => { const dx = (x - ear.x) / max(d, 0.001), dz = (z - ear.z) / max(d, 0.001), rx = -ear.fz, rz = ear.fx; return clamp((dx * rx + dz * rz) * min(1, d / 1.2), -1, 1); };
  // How loud at a distance: half as loud each time it is twice as far, as in the open air; the quiet sounds (small `near`) are
  // lost in everything else a little sooner. What a room or a street gives back of it fades far more slowly, so the further off
  // a thing is, the more you hear of the place and the less of the thing. And the air itself takes the top away.
  const fall = (d, ref) => (d <= ref ? 1 : Math.pow(ref / d, ref < 4 ? 1.22 : 1.04)), wash = (d, ref) => (d <= ref ? 1 : Math.pow(ref / d, A.zone === 'outdoor' ? 0.85 : 0.5)), air = (d) => max(700, 21000 * exp(-max(0, d - 2) / 46));
  const veil = (oc, open) => { const q = open ? oc * 0.5 : oc; return [1 - 0.55 * q, q < 0.05 ? 22000 : q < 0.5 ? 4200 : q < 0.9 ? 2400 : 850]; }; // behind a wall: how much is left, and up to how high
  const often = new Map();
  // Play a sound. o: pos, g (loudness), rate, near (metres at which it starts to fade, 2.5), verb (how much room), rank (0..3, how
  // much it matters), at (seconds from now), loop, bus, lp (dulled to this many hertz), pan, gap (least ms between two), most (at once),
  // on ([right, up, ahead] in metres: something you carry or do yourself, which turns with you)
  const carry = (v) => { const [r, u, f] = v.on, rx = -ear.fz, rz = ear.fx; v.x = ear.x + rx * r + ear.fx * f; v.y = ear.y + u; v.z = ear.z + rz * r + ear.fz * f; };
  const seat = (p, x, y, z, k) => { if (!p.positionX) p.setPosition(x, y, z); else if (k) { glide(p.positionX, x, k); glide(p.positionY, y, k); glide(p.positionZ, z, k); } else { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } };
  function play(name, o = {}) {
    if (!A.ready || !ctx || paused) return null; const b = typeof name === 'string' ? pickTake(name) : name; if (!b) return null;
    const key = o.group || name; if (o.gap || o.most) { const t = performance.now(), q = often.get(key) || -1e9; if (o.gap && t - q < o.gap) { stat.dropped++; return null; } if (o.most) { let n = 0, old = null; for (const v of live) if (v.key === key && !v.ending) { n++; if (!old || v.t0 < old.t0) old = v; } if (n >= o.most) { if (o.keep) { stat.dropped++; return null; } hush(old, 0.03); } } often.set(key, t); }
    let g = clamp(fin(o.g, 1), 0, 4), d = 0, x = 0, y = 0, z = 0, lp = o.lp || 0, pan = o.pan || 0; const P = o.pos, ok = P && fin(P.x, null) !== null && fin(P.y, null) !== null && fin(P.z, null) !== null, near = o.near || 2.5; if (P && !ok) return null;
    let oc = 0, back = 1; const mine = !!o.on && !ok; if (mine) { const q = { on: o.on }; carry(q); x = q.x; y = q.y; z = q.z; d = hypot(x - ear.x, y - ear.y, z - ear.z); }
    if (ok) { x = P.x; y = P.y; z = P.z; d = hypot(x - ear.x, y - ear.y, z - ear.z); const f = fall(d, near); oc = behind(x, y, z, d); const q = veil(oc, o.open); g *= f * q[0]; lp = min(lp || 22000, air(d), q[1]); back = min(9, wash(d, near) / max(0.001, f) * (1 + oc * 0.5)); }
    if (g < 0.006 && !o.loop) return null; /* (a loop starts from silence and is turned up) */ const score = g * (1 + 2.2 * (o.rank || 0)); let wait = o.at || 0; if (ok && !o.loop && d > 8) wait += min(0.9, (d - 8) / 343); // sound takes its time: you see it first
    if (live.length >= limit) { let low = null, ls = score; for (const v of live) if (!v.loop && !v.ending) { const s = v.score * (1 - 0.6 * clamp((now() - v.t0) / v.dur, 0, 1)); if (s < ls) { ls = s; low = v; } } if (!low) { stat.dropped++; return null; } stat.stolen++; hush(low, 0.008); if (live.length > limit + 10) free(low); }
    try {
      const t = now() + wait, src = ctx.createBufferSource(), G = ctx.createGain(), nodes = [src, G], v = { key, src, g: G, nodes, score, t0: t, loop: !!o.loop, x, y, z, near, base: clamp(fin(o.g, 1), 0, 4), ok, gone: false, ending: false, pan: null, d, on: mine ? o.on : null, open: !!o.open, oc, n: (stat.played * 2) % 16, cut: o.lp || 22000 };
      src.buffer = b; const rate = clamp(fin(o.rate, 1), 0.2, 4); src.playbackRate.value = rate; v.dur = b.duration / rate; v.rate = rate; src.connect(G); let tail = G; if ((lp && lp < 18000) || (ok && (o.loop || v.dur > 0.6))) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = clamp(lp, 200, 20000); tail.connect(f); tail = f; nodes.push(f); v.lp = f; } G.gain.value = g;
      const bus = N[o.bus || 'sfx'];
      const room = ok && b.numberOfChannels > 1 && d < 6; // (something big right beside you is all around you)
      if (((ok && d > 0.5 && !room) || mine) && heads < HEADS && limit > 24) { const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0; p.refDistance = 1; p.maxDistance = 10000; try { p.channelCount = 1; } catch (e) { /* as it is */ } seat(p, x, y, z); tail.connect(p); p.connect(bus); nodes.push(p); v.head = p; heads++; }
      else if ((ok && d > 0.5 && !room) || pan || mine) { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) { p.pan.value = ok || mine ? side(x, z, d) * 0.85 : pan; tail.connect(p); p.connect(bus); nodes.push(p); if (ok || mine) v.pan = p; } else tail.connect(bus); } else tail.connect(bus);
      if ((ok || mine || o.early) && N.early && bus === N.sfx) { const e = ctx.createGain(), q = A.zone === 'outdoor' || A.zone === 'underwater' ? 'out' : 'in'; e.gain.value = (q === 'in' ? 0.55 : 0.4) * min(1.6, sqrt(back)); tail.connect(e); e.connect(N.early[q]); nodes.push(e); }
      const wet = (o.verb == null ? 0.18 : o.verb) * A.verbAmt; if (wet > 0.01) { const s = ctx.createGain(); s.gain.value = wet * back; tail.connect(s); s.connect(N.verbIn); nodes.push(s); }
      if (o.loop) { src.loop = true; src.start(t, rr(0, b.duration * 0.9)); } else { src.start(t, o.from || 0); } src.onended = () => free(v); live.push(v); stat.played++; if (live.length > stat.peak) stat.peak = live.length; return v;
    } catch (e) { A.fault = e.message; return null; }
  }
  A.play = play;
  const glide = (p, v, k) => { if (v - v === 0) p.setTargetAtTime(v, now(), k); };
  // loud things push the quiet ones back for a moment
  const duck = (amt, hold) => { if (!ctx || !A.ready || !N) return; const t = now(); for (const [n, k] of [[N.ambDuck, 1], [N.musDuck, 0.7]]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(1 - amt * k, t, 0.012); n.gain.setTargetAtTime(1, t + hold, 0.35); } };

  // ---------------------------------------------------------------- where you are
  const ROOMK = { outdoor: 0.5, street: 0.62, room: 0.72, bunker: 0.95, cabin: 0.22, underwater: 0.5 }, IRS = { outdoor: 'ir_field', street: 'ir_street', room: 'ir_room', cabin: 'ir_room', bunker: 'ir_bunker', underwater: 'ir_bunker' };
  function irs(name) { if (N && name === 'ir_' + N.roomKind && !N.room) setRoom(N.roomKind); }
  function setRoom(kind) {
    const L = bank.get('ir_' + kind), old = N.room; N.roomKind = kind; if (!L || !L[0]) { N.room = null; if (old) retire(old); return; }
    const c = ctx.createConvolver(); c.normalize = false; c.buffer = L[0]; const i = ctx.createGain(), q = ctx.createGain(); q.gain.value = 0; q.gain.setTargetAtTime(1, now(), 0.12); N.verbIn.connect(i); i.connect(c); c.connect(q); q.connect(N.verbOut); N.room = { i, c, q }; if (old) retire(old);
  }
  const retire = (r) => { glide(r.q.gain, 0, 0.12); const n = N; setTimeout(() => { try { n.verbIn.disconnect(r.i); r.i.disconnect(); r.c.disconnect(); r.q.disconnect(); } catch (e) { /* already */ } }, 900); };
  let deafT = 0, _cam = new Z.M.Vector3(), _f = new Z.M.Vector3(), _u = new Z.M.Vector3(), turn = 0, urban = false, urbanT = 0;
  A.updateListener = (cam, indoors, zone = null) => {
    if (!A.ready) return; rays = 0; unpack(); cam.getWorldPosition(_cam); _f.set(0, 0, -1).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    { const q = _cam.x + _cam.y + _cam.z + _f.x + _f.y + _f.z + _u.x + _u.y + _u.z; if (q - q !== 0) return; }
    ear.x = _cam.x; ear.y = _cam.y; ear.z = _cam.z; { const l = hypot(_f.x, _f.z) || 1; ear.fx = _f.x / l; ear.fz = _f.z / l; }
    const L = N.listener; if (L.positionX) { L.positionX.value = _cam.x; L.positionY.value = _cam.y; L.positionZ.value = _cam.z; L.forwardX.value = _f.x; L.forwardY.value = _f.y; L.forwardZ.value = _f.z; L.upX.value = _u.x; L.upY.value = _u.y; L.upZ.value = _u.z; } else if (L.setPosition) { L.setPosition(_cam.x, _cam.y, _cam.z); L.setOrientation(_f.x, _f.y, _f.z, _u.x, _u.y, _u.z); }
    // what goes on sounding stays where it is as you turn and walk, and is hushed when it goes behind a wall
    if (++turn % 2 === 0) for (const v of live) if ((v.ok || v.on) && !v.ending) {
      if (v.on) { carry(v); if (v.head) seat(v.head, v.x, v.y, v.z, 0.01); continue; } const d = hypot(v.x - ear.x, v.y - ear.y, v.z - ear.z); if (v.pan) glide(v.pan.pan, side(v.x, v.z, d) * 0.85, 0.03); if (v.loop && v.head) seat(v.head, v.x, v.y, v.z, 0.03);
      if (v.dur > 0.6 || v.loop) { if ((turn + v.n) % 16 < 2) v.oc = behind(v.x, v.y, v.z, d); const q = veil(v.oc, v.open); glide(v.g.gain, v.base * (v.k == null ? 1 : v.k) * fall(d, v.near) * q[0], 0.08); if (v.lp) glide(v.lp.frequency, clamp(min(v.cut, air(d), q[1]), 200, 20000), 0.1); } }
    if ((urbanT -= 1) <= 0) { urbanT = 40; const c = Z.World && Z.World.chunkAt && Z.World.chunkAt(ear.x, ear.z); urban = !!c && (c.biome === 'town' || c.biome === 'city'); }
    const z = zone || (indoors ? 'room' : 'outdoor'); A.zone = z; A.verbAmt = z === 'outdoor' && urban ? ROOMK.street : ROOMK[z] == null ? 0.5 : ROOMK[z];
    const k = (z === 'outdoor' && urban ? IRS.street : IRS[z] || 'ir_field').slice(3); if (k !== N.roomKind || !N.room) setRoom(k);
    if (now() > deafT) glide(N.sfxLp.frequency, z === 'cabin' ? 3400 : z === 'underwater' ? 420 : 20000, 0.12);
  };
  // a blast too near: everything dull and far away, and a thin ringing that fades
  A.concussion = (k = 0.7) => {
    if (!A.ready) return; const t = now(), a = clamp(fin(k, 0.7), 0.15, 1), f = N.sfxLp.frequency; deafT = t + 1.6 + a * 1.4; f.cancelScheduledValues(t); f.setValueAtTime(max(380, 1200 - a * 760), t); f.exponentialRampToValueAtTime(20000, deafT);
    play('tinnitus', { g: 0.10 * a, bus: 'ui', verb: 0, rank: 2, most: 1, keep: true }); play('hurt', { g: 0.5 * a, rate: 0.6, bus: 'ui', verb: 0 });
  };

  // ---------------------------------------------------------------- guns
  const gunKey = (s, sup) => 'gun:' + [s.pitch, s.body, s.crack, s.mech, s.thump ? 1 : 0, s.bow ? 1 : 0, sup ? 1 : 0].join('/');
  const specOf = (def) => { const s = (def && def.snd) || {}; const pitch = s.pitch != null ? s.pitch : s.f ? clamp(s.f / 220, 0.45, 2.2) : 1; return { pitch: fin(pitch, 1), body: fin(s.body, fin(s.punch, 0.9)), crack: fin(s.crack, fin(s.punch, 0.9)), tail: fin(s.tail, 0.6), mech: s.mech, thump: !!s.thump, bow: !!s.bow, sup: !!(def && def.suppressed) }; };
  const asked = new Set(); const shotOf = (def) => { const q = specOf(def), k = gunKey(q, q.sup); if (!asked.has(k)) { asked.add(k); ask({ gun: k, q, n: 4 }); } return [k, q]; };
  A.warmGun = (def) => { if (A.ready && def) shotOf(def); };
  const anyGun = (q) => { let best = null, bs = 1e9; for (const k of bank.keys()) if (k.startsWith('gun:')) { const a = k.slice(4).split('/'); const s = abs(a[0] - q.pitch) * 2 + abs(a[1] - q.body) + ((a[6] === '1') !== q.sup ? 9 : 0); if (s < bs) { bs = s; best = k; } } return best; };
  let lastRoll = null;
  A.gunshot = (def, pos, tier = 0) => {
    if (!A.ready) return; let [k, q] = shotOf(def); if (!bank.get(k)) k = anyGun(q) || 'nail'; const own = !pos, rate = rr(0.975, 1.025), out = A.zone === 'outdoor', size = q.body > 1.1 || q.pitch < 0.7 ? 'L' : q.body > 0.6 ? 'M' : 'S';
    if (q.bow) { play(k, { pos, g: own ? 0.8 : 0.9, rate, near: 3, verb: 0.15, rank: 2 }); return; }
    const d = own ? 0 : hypot(pos.x - ear.x, pos.y - ear.y, pos.z - ear.z), loud = (q.sup ? 0.5 : 0.82 + 0.2 * min(1.3, q.body));
    if (d > 85 && !q.sup) { play('farShot', { pos, g: 0.9 * (0.7 + 0.5 * q.body), rate: rr(0.9, 1.1) * clamp(q.pitch, 0.75, 1.25), near: 26, verb: 0, rank: 1, far: true, open: true, group: 'far', gap: 45, most: 5 }); return; }
    play(k, { pos, g: own ? loud : loud * 1.25, rate, near: q.sup ? 5 : 11, verb: q.sup ? 0.10 : out ? 0.16 : 0.42, rank: own ? 3 : 2, far: true, early: true, group: own ? 'own' : 'shot', most: own ? 5 : 7 });
    if (!q.sup && (out || !own)) { const s = { pos, g: (own ? 0.34 : 0.42) * clamp(q.tail, 0.3, 1.4), rate: rr(0.94, 1.06), near: 20, verb: 0, rank: 1, far: true, open: true, at: 0.012, group: own ? 'roll' : 'rollO', most: own ? 2 : 3 }; const v = play((urban && out ? 'rollStreet' : 'rollField') + size, s); if (own) { if (lastRoll && !lastRoll.gone && lastRoll !== v) hush(lastRoll, 0.22); lastRoll = v; } }
    if (tier) play('electric', { pos, g: 0.10, rate: 1.5, verb: 0.05 }); if (own && !q.sup) duck(0.45, 0.10);
  };
  const MECH = { pump: 'pump', lever: 'lever', boltAction: 'boltAction', string: 'string', break: 'breakOpen' };
  A.cycle = (def, t0 = 0) => { const k = def && def.snd && MECH[def.snd.mech]; if (k && k !== 'breakOpen') play(k, { g: 0.6, at: t0, on: [0.08, -0.25, 0.42], verb: 0.08, rank: 1, rate: rr(0.97, 1.03) }); };
  A.reload = (def, phase) => {
    if (phase !== 'empty') { A.part(phase === 'out' ? 'r_draw' : phase === 'in' ? 'r_seat' : phase === 'rack' ? 'r_home' : 'r_tube', def, 0.9); return; } const m = def && def.snd && def.snd.mech, p = clamp(fin(specOf(def).pitch, 1), 0.7, 1.35), rate = (0.8 + 0.2 * p) * rr(0.97, 1.03), o = { g: 0.42, verb: 0.08, rank: 1, rate };
    play(phase === 'out' ? (m === 'break' ? 'breakOpen' : 'magOut') : phase === 'in' ? 'magIn' : phase === 'shell' ? 'shell' : phase === 'rack' ? MECH[m] || 'rack' : 'empty', phase === 'empty' ? { g: 0.4, verb: 0.05, rank: 1 } : o);
  };
  // what the hands do and when, as parts of the whole reload (0 to 1, in step with the hands in weapons.js): [when, what, how loud].
  // empty: the gun ran dry, so it has to be charged at the end
  A.plan = (def, empty, one) => {
    const s = (def && def.snd) || {}, c = def && def.cls, L = (def && def.look) || {};
    if (one) return [[0.06, 'r_pouch', 0.34], [0.49, 'r_tube', 1]];
    if (s.bow || L.bow) return [[0.05, 'r_quiver', 0.9], [0.38, 'r_grip', 0.5], [0.64, 'r_nock', 1]];
    if (c === 'revolver') return [[0.05, 'r_cylopen', 1], [0.17, 'r_eject', 1], [0.22, 'cases', 1], [0.37, 'r_pouch', 0.8], [0.62, 'r_speed', 1], [0.86, 'r_cylshut', 1]];
    if (c === 'breach') return [[0.05, 'r_breakopen', 1], [0.16, 'r_eject', 0.5], [0.20, 'cases', 1], [0.35, 'r_pouch', 0.8], [0.55, 'r_chamber', 1], [0.64, 'r_chamber', 1], [0.88, 'r_breakshut', 1]];
    if (c === 'launcher') return [[0.05, 'r_breakopen', 1], [0.34, 'r_pouch', 0.9], [0.56, 'r_shellbig', 1], [0.88, 'r_breakshut', 1], [0.95, 'r_grip', 0.7]];
    if (c === 'lmg') return [[0.03, 'r_cover', 1], [0.11, 'r_out', 1], [0.34, 'r_pouch', 0.8], [0.52, 'r_belt', 0.55], [0.645, 'r_box', 1], [0.70, 'r_belt', 1], [empty ? 0.775 : 0.84, 'r_covershut', 1], ...(empty ? [[0.815, 'r_back', 1], [0.868, 'r_home', 1]] : []), [0.96, 'r_grip', 0.6]];
    return [[0.02, 'r_grip', 0.5], [0.075, 'r_release', 1], [0.10, 'r_out', 1], [0.335, 'r_pouch', 0.9], [0.585, 'r_touch', 0.9], [0.648, 'r_seat', 1], ...(empty ? [[0.805, 'r_back', 1], [0.862, 'r_home', 1]] : []), [empty ? 0.965 : 0.93, 'r_grip', 0.8]];
  };
  const SIZE = { pistol: 1.16, mpistol: 1.12, revolver: 1.06, smg: 1.05, carbine: 1.0, ar: 0.97, battle: 0.91, dmr: 0.93, sniper: 0.88, autoshot: 0.9, lmg: 0.84, launcher: 0.86, special: 0.95 };
  A.part = (name, def, k = 1, pos) => { // smaller guns have smaller, higher parts; the off hand works on the left
    if (name === 'cases') { const n = min(6, (def && (def.mag || def.magSize)) || 2); for (let i = 0; i < n; i++) play(caseOn(A.under || 'concrete'), { g: 0.24, rate: rr(0.86, 1.02), at: 0.28 + i * rr(0.02, 0.05), on: [rr(-0.3, 0.2), -1.6, rr(0.2, 0.5)], verb: 0.14, group: 'case', most: 6, keep: true }); return; }
    const f = (SIZE[def && def.cls] || 1) * rr(0.975, 1.025), heavy = /home|shut|back/.test(name); return play(name, pos ? { pos, g: 0.5 * k, rate: f, near: 2.4, verb: 0.15, group: 'theirs', most: 5 } : { g: (heavy ? 0.52 : 0.45) * k, rate: f, on: name === 'r_pouch' ? [-0.2, -0.75, 0.12] : [name === 'r_home' || name === 'r_back' ? 0.1 : -0.06, -0.34, 0.42], verb: 0.10, rank: 1.4, group: 'hands', most: 6 });
  };
  const MAG = { wood: 'magWood', carpet: 'magSoft', grass: 'magSoft', dirt: 'magSoft', mud: 'magSoft', leaves: 'magSoft', hay: 'magSoft', snow: 'magSoft', water: 'caseWater' }; A.magDrop = (pos, surf) => play(MAG[surf] || 'magHard', { pos, g: 0.55, rate: rr(0.94, 1.08), near: 2, verb: 0.16, group: 'mag', gap: 60, most: 3, keep: true });
  const caseOn = (surf) => surf === 'water' ? 'caseWater' : SOFT[surf] ? 'caseSoft' : surf === 'wood' || surf === 'carpet' || surf === 'lino' ? 'caseWood' : 'caseHard';
  A.click = (pos) => play('magIn', { pos, g: 0.5, verb: 0.1 });
  const SOFT = { grass: 1, dirt: 1, snow: 1, mud: 1, sand: 1, leaves: 1, hay: 1 }; A.casingClink = (surf = 'concrete') => play(caseOn(surf), { g: 0.26, rate: rr(0.92, 1.1) * (surf === 'metal' ? 1.12 : 1), on: [rr(0.5, 1.1), -1.6, rr(-0.1, 0.5)], verb: 0.14, group: 'case', gap: 35, most: 4, keep: true });

  // ---------------------------------------------------------------- hits, and things that break
  const HIT = { metal: 'hitMetal', glass: 'hitGlass', wood: 'hitWood', dirt: 'hitDirt', sand: 'hitDirt', grass: 'hitDirt', brick: 'hitStone', concrete: 'hitStone', stone: 'hitStone', asphalt: 'hitStone', tile: 'hitStone', plaster: 'hitPlaster', cloth: 'hitCloth', fabric: 'hitCloth', rubber: 'hitCloth', carpet: 'hitCloth', water: 'hitWater', flesh: 'flesh' };
  A.impact = (pos, mat) => play(mat === 'fire' ? 'bile' : HIT[mat] || 'hitStone', { pos, g: mat === 'fire' ? 0.3 : 0.62, rate: rr(0.9, 1.12), near: 3.2, verb: 0.2, group: 'hit', gap: 22, most: 9 });
  A.clink = (pos, mat, k = 0.5) => play(mat === 'metal' ? 'tink' : mat === 'glass' ? 'clinkGlass' : 'card', { pos, g: 0.18 + 0.4 * k, rate: rr(0.9, 1.15), verb: 0.16, group: 'clink', gap: 45, most: 4, keep: true });
  A.shatter = (pos, k = 1) => play('shatter', { pos, g: 0.85 * k, rate: rr(0.92, 1.1), near: 4, verb: 0.3, rank: 1, far: true, group: 'glass', gap: 60, most: 3 });
  A.flesh = (pos, head) => play(head ? 'skull' : 'flesh', { pos, g: head ? 0.95 : 0.8, rate: rr(0.9, 1.12), near: 3.4, verb: 0.1, rank: 1, group: 'flesh', gap: 25, most: 5 });
  A.thud = (pos, k = 1) => play('thud', { pos, g: 0.6 * sqrt(max(0.05, fin(k, 1))), rate: clamp(1.15 / Math.pow(max(0.1, fin(k, 1)), 0.18), 0.7, 1.5) * rr(0.94, 1.06), near: 3, verb: 0.12, group: 'thud', gap: 25, most: 5 });
  A.swing = (k = 1) => play('swing', { g: 0.42 * k, rate: rr(0.88, 1.12), on: [rr(-0.3, 0.4), -0.1, 0.7], verb: 0.06 });
  A.ricochet = (pos) => play('ricochet', { pos, g: 0.5, rate: rr(0.85, 1.2), near: 3.5, verb: 0.3, group: 'ric', gap: 70, most: 2 });
  A.whiz = (pos) => play('whiz', { pos, g: 0.75, rate: rr(0.9, 1.12), near: 3, verb: 0.1, rank: 1, group: 'whiz', gap: 40, most: 3 });
  const STUFF = { wood: 'fallWood', metal: 'fallMetal' };
  A.debris = (pos, mat, E) => { const e = max(0, fin(E, 200)), z = e > 3200 ? 2 : e > 420 ? 1 : 0, k = min(1.5, Math.pow(e / 900, 0.3)); if (mat === 'glass') return play('hitGlass', { pos, g: 0.3 + 0.3 * k, rate: rr(0.85, 1.1), verb: 0.2, group: 'debris', gap: 28, most: 9 }); return play((STUFF[mat] || 'fallStone') + z, { pos, g: 0.22 + 0.5 * k, rate: rr(0.86, 1.14), near: 2.5 + 2 * z, verb: 0.16 + 0.06 * z, rank: z * 0.4, far: z > 1, group: 'debris' + z, gap: z ? 30 : 42, most: [5, 6, 4][z] }); };
  A.rumble = (pos, k = 1, dur = 3) => { const v = play('rumble', { pos, g: 0.75 + 0.45 * k, rate: clamp(6 / max(2.2, fin(dur, 3) * 1.5), 0.85, 1.5), near: 14, verb: 0.2, rank: 2, far: true, open: true, group: 'rumble', gap: 250, most: 2 }); duck(0.3, min(3, dur * 0.6)); return v; };
  A.crack = (pos, mat, k = 1) => { if (mat === 'metal') play('groanMetal', { pos, g: 0.55 * k, rate: rr(0.8, 1.15), near: 4, verb: 0.3, group: 'strain', gap: 200, most: 2 }); return play(mat === 'wood' ? 'crackWood' : mat === 'metal' ? 'fallMetal1' : 'crackStone', { pos, g: 0.9 * k, rate: rr(0.86, 1.12), near: 5, verb: 0.28, rank: 1, far: true, group: 'crack', gap: 50, most: 4 }); };
  A.collapse = (pos) => { play('collapse', { pos, g: 1.25, rate: rr(0.9, 1.08), near: 12, verb: 0.2, rank: 3, far: true, open: true, group: 'collapse', gap: 160, most: 3 }); if (A.ready) duck(0.4, 1.2); };
  A.creak = (pos, k = 1) => play('creakWood', { pos, g: 0.5 * fin(k, 1), rate: rr(0.85, 1.15), near: 3, verb: 0.3, group: 'creak', gap: 90, most: 3 });
  A.hinge = (pos) => play('hinge', { pos, g: 0.4, rate: rr(0.85, 1.15), verb: 0.25 });
  A.electric = (pos) => play('electric', { pos, g: 0.5, rate: rr(0.9, 1.12), verb: 0.1, group: 'zap', gap: 60, most: 3 });
  A.boom = (pos, r = 5) => { if (!A.ready) return; const z = r > 5.5 ? 2 : r > 2.2 ? 1 : 0; play('boom' + z, { pos, g: [1.0, 1.5, 1.9][z], rate: rr(0.94, 1.06), near: [9, 16, 24][z], verb: 0.22, rank: 3, far: true, open: true, group: 'boom', gap: 60, most: 4 }); duck(0.65, 0.7); };
  A.thunder = (delay = 0.4, k = 1) => { let t = fin(delay, 0.4), g = fin(k, 1); if (t > 5) { g = clamp(1.15 - t / 1900, 0.3, 1); t = min(4, t / 343); } play(t < 0.7 ? 'thunderNear' : 'thunderFar', { g: 0.95 * clamp(g, 0.2, 1.2), rate: rr(0.88, 1.08), at: max(0.03, t), pan: rr(-0.5, 0.5), verb: 0.1, rank: 2, bus: 'amb', group: 'thunder', most: 2 }); };

  // ---------------------------------------------------------------- the dead
  const BIG = /boss|brute|jugg|demol|hulk|apex/, WET = /drown|bloat|spit/, THIN = /runner|crawl|stalk|climb/;
  const who = (type, seed) => (BIG.test(type) ? 'brute' : WET.test(type) ? 'wet' : THIN.test(type) ? 'thin' : type === 'screamer' ? 'woman' : ['man', 'woman', 'man', 'thin', 'woman', 'wet'][abs(seed | 0) % 6]);
  const own = (seed) => 0.88 + ((abs(seed | 0) * 37) % 100) / 400; // everyone keeps their own pitch
  const mouth = (p, type = '') => (p ? { x: p.x, y: p.y + (/crawl/.test(type) ? 0.35 : /drown/.test(type) ? 0.9 : BIG.test(type) ? 1.9 : 1.55), z: p.z } : p); // (where they stand is where their feet are)
  const throat = (kind, pos, type, seed, o) => { const w = who(type || '', seed); return play(kind + '_' + w, Object.assign({ pos: mouth(pos, type), rate: own(seed) * rr(0.96, 1.04), near: w === 'brute' ? 5 : 3, verb: 0.24, group: 'dead' + kind, gap: 60, most: 5 }, o)); };
  A.groan = (pos, type, seed = 1) => throat('groan', pos, type, seed, { g: 0.72, keep: true });
  A.attackCry = (pos, type, seed = 1, k = 1) => throat('attack', pos, type, seed, { g: 0.95 * k, rank: 1.5, most: 4 });
  A.painCry = (pos, type, seed = 1) => throat('pain', pos, type, seed, { g: 0.7, gap: 110, most: 3, keep: true });
  A.deathCry = (pos, type, seed = 1) => frand() < 0.35 ? null : throat('death', pos, type, seed, { g: 0.8, rank: 0.6, gap: 90, most: 3 });
  A.zombieAlert = (pos, state, seed = 1, type = '') => { if (state === 'investigate') { play('sniff', { pos, g: 0.5, rate: own(seed), verb: 0.15, group: 'sniff', gap: 200, most: 2 }); throat('groan', pos, type, seed, { g: 0.45, keep: true, at: 0.35 }); } else throat('alert', pos, type, seed, { g: 1.0, rank: 1.2, most: 4 }); };
  A.scream = (pos) => play('scream', { pos: mouth(pos), g: 1.05, rate: rr(0.85, 1.1), near: 7, verb: 0.35, rank: 1.5, far: true, group: 'scream', gap: 150, most: 2 });
  A.screamerShriek = (pos) => { if (!A.ready) return; play('shriek', { pos: mouth(pos), g: 1.35, rate: rr(0.93, 1.06), near: 13, verb: 0.5, rank: 3, far: true, open: true, group: 'shriek', gap: 200, most: 2 }); duck(0.4, 0.8); };
  A.spitterCharge = (pos) => play('retch', { pos: mouth(pos), g: 0.95, rate: rr(0.92, 1.08), near: 4, verb: 0.2, rank: 2 }); A.bileSplash = (pos) => play('bile', { pos, g: 0.9, rate: rr(0.9, 1.1), near: 4, verb: 0.2, rank: 1 });
  A.juggernautRoar = (pos) => { if (!A.ready) return; play('roar', { pos: mouth(pos, 'brute'), g: 1.5, rate: rr(0.92, 1.06), near: 12, verb: 0.45, rank: 3, far: true, open: true, group: 'roar', gap: 300, most: 2 }); duck(0.45, 1.0); };
  // ---------------------------------------------------------------- beasts
  const CALL = { bear: 0.95, cow: 0.9, moose: 0.95, alligator: 1, boar: 0.8, dog: 0.95, wolf: 0.9, fox: 0.7, deer: 0.7, goat: 0.75, raven: 0.75, vulture: 0.6, owl: 0.7, goose: 0.8, otter: 0.5, turtle: 0.4 }, sick = (k) => (k ? 0.76 : 1);
  A.call = (pos, kind, k = 0.7) => { const b = String(kind).replace('infected_', ''), s = b !== kind; if (!CALL[b]) return; play('call_' + b, { pos, g: CALL[b] * k * 1.25, rate: sick(s) * rr(0.93, 1.08), near: 6, verb: 0.35, far: true, group: 'call', gap: 120, most: 4 }); if (s) play('groan_wet', { pos, g: 0.35 * k, rate: 1.25, near: 5, verb: 0.2 }); };
  A.birdCall = A.call;
  A.growl = (pos, size = 0.5, ill) => play(size > 0.8 ? 'growlBig' : 'growl', { pos, g: 0.95, rate: (ill ? 0.84 : 1) * rr(0.93, 1.07), near: 4, verb: 0.22, rank: 1.5, group: 'growl', gap: 90, most: 4 });
  A.jaws = (pos, size = 0.5) => play('jaws', { pos, g: 0.9, rate: (size > 0.8 ? 0.72 : 1) * rr(0.93, 1.08), near: 3.5, verb: 0.1, rank: 1.5 });
  A.yelp = (pos, size = 0.5, ill) => play(size > 0.8 ? 'growl' : 'yelp', { pos, g: 0.85, rate: (size > 0.8 ? 0.8 : 1) * (ill ? 0.72 : 1) * rr(0.9, 1.1), near: 4, verb: 0.25, rank: 1, group: 'yelp', gap: 90, most: 3 });
  A.wings = (pos, size = 0.4) => play('wings', { pos, g: 0.5, rate: (1.25 - 0.5 * clamp(size, 0, 1)) * rr(0.94, 1.06), near: 3, verb: 0.12 });

  // ---------------------------------------------------------------- your own body
  const GROUND = { grass: 'grass', dirt: 'dirt', mud: 'mud', wood: 'wood', metal: 'metal', asphalt: 'asphalt', concrete: 'concrete', stone: 'stone', rock: 'stone', brick: 'stone', snow: 'snow', tile: 'tile', carpet: 'carpet', cloth: 'carpet', water: 'water', gravel: 'gravel', sand: 'dirt', plaster: 'concrete', glass: 'glass', leaves: 'leaves', lino: 'lino', hay: 'hay', rubble: 'rubble' }; let foot = 1;
  // k: how hard it comes down (1 a brisk walk), side: which foot, -1 left and 1 right
  A.step = (surf, run, pos, wet = 0, k = 1, side = 0) => {
    if (!A.ready) return; const s = GROUND[surf] || 'dirt', mine = !pos || hypot(pos.x - ear.x, pos.z - ear.z) < 1.1, rate = rr(0.94, 1.07) * (run ? 1.03 : 0.98) * (k < 0.4 ? 1.06 : 1); foot = side || -foot;
    const o = mine ? { g: (run ? 0.46 : 0.35) * k, rate, on: [foot * 0.14, -1.62, 0.12], verb: 0.14, rank: 1.2, group: 'mine', most: 4 } : { pos, g: 0.55 * k, rate, near: 2.2, verb: 0.14, group: 'step', gap: 30, most: 7, keep: true };
    play('step_' + s, o); if (wet > 0.35 && s !== 'water' && s !== 'snow') play('wetStep', Object.assign({}, o, { g: o.g * clamp(wet, 0, 1) * 0.8, group: 'wet' })); if (mine && run) play('gear', { g: 0.5, rate: rr(0.9, 1.12), on: [-foot * 0.16, -0.75, 0.1], verb: 0.05, group: 'gear', most: 2 });
  };
  A.spit = (pos) => play('retch', { pos: mouth(pos), g: 0.6, rate: rr(1.18, 1.34), near: 3.5, verb: 0.12, rank: 1.5, group: 'spit', gap: 120, most: 3 });
  A.playerDown = () => { play('death_man', { g: 0.9, rate: rr(0.94, 1.0), verb: 0.06, rank: 4 }); play('thud', { g: 0.7, rate: 0.95, at: 0.55, verb: 0.1, rank: 3 }); play('gear', { g: 0.9, rate: 0.85, at: 0.5, verb: 0.05 }); };
  A.landing = (k) => { play('thud', { g: 0.44 * k, rate: 1.15, on: [0, -1.6, 0.1], verb: 0.08, rank: 1 }); play('gear', { g: 0.9 * k, rate: 0.9, verb: 0.05 }); };
  A.rustle = (pos) => play('rustle', { pos, g: 0.6, rate: rr(0.9, 1.15), verb: 0.08 });
  A.hurt = () => { play('hurt', { g: 0.85, rate: rr(0.92, 1.08), verb: 0.04, rank: 3, group: 'hurt', gap: 60, most: 2 }); play('breathOut', { g: 0.5, rate: rr(1.3, 1.5), at: 0.05, verb: 0.03, rank: 1, group: 'gasp', gap: 500, most: 1, keep: true }); };
  let inhale = false; A.breath = (k = 0.5) => { inhale = !inhale; play(inhale ? 'breathIn' : 'breathOut', { g: 0.22 + 0.5 * clamp(fin(k, 0.5), 0, 1), rate: rr(0.94, 1.08) * (1 + 0.15 * k), verb: 0.02, rank: 1, group: 'breath', most: 2 }); };
  A.heartbeat = (k) => play('heart', { g: 0.5 * clamp(fin(k, 0.5), 0, 1.2), verb: 0, rank: 2, bus: 'ui', group: 'heart', most: 2 });
  A.hitmark = (kill, head) => { play('hitmark', { g: 0.32, rate: head ? 1.28 : 1, bus: 'ui', verb: 0, rank: 2, group: 'mark', gap: 20, most: 3 }); if (kill) play('killmark', { g: 0.5, bus: 'ui', verb: 0, rank: 2, at: 0.02 }); };
  // ---------------------------------------------------------------- the interface
  const ui = (name, g, o) => () => play(name, Object.assign({ g, bus: 'ui', verb: 0, rank: 2, gap: 30, most: 3 }, o));
  A.uiClick = ui('uiClick', 0.55); A.uiHover = ui('uiHover', 0.5); A.buy = ui('buy', 0.55); A.deny = ui('deny', 0.6); A.levelUp = ui('levelUp', 0.75); A.powerup = ui('powerup', 0.75); A.crate = ui('crate', 0.7); A.alarm = ui('alarm', 0.45); A.repair = ui('repair', 0.6);
  A.pickup = () => play('pickup', { g: 0.7, rate: rr(0.9, 1.12), bus: 'ui', verb: 0, rank: 2, gap: 40, most: 3 });
  A.radio = ui('radio', 0.5); A.radioBlip = ui('radioBlip', 0.45);
  A.radioVoice = (dur = 1.6) => { if (!A.ready) return; const o = { bus: 'ui', verb: 0, rank: 2 }; play('radioOpen', { ...o, g: 0.4 }); let t = 0.12; const end = clamp(fin(dur, 1.6), 0.6, 9); while (t < end) { play('radioTalk', { ...o, g: 0.5, at: t, rate: rr(0.97, 1.05) }); t += 1.28; } play('radioClose', { ...o, g: 0.4, at: t + 0.05 }); };
  // every perk machine plays a tune of its own: an old music box
  A.jingle = (seed, pos) => {
    if (!A.ready) return; const r = Z.rng(seed), S = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15], n = 12 + ((r() * 6) | 0), step = 0.15 + r() * 0.06, root = Math.pow(2, ((r() * 7) | 0) / 12 - 0.5); let k = (r() * 4) | 0;
    for (let i = 0; i <= n; i++) { k = clamp(k + ((r() * 5) | 0) - 2, 0, 9); const note = i === n ? 12 : S[k]; if (i < n && r() < 0.12) continue; play('m_bell', { pos, g: 0.34, rate: root * Math.pow(2, note / 12), at: i * step, near: 3, verb: 0.3, group: 'box' }); if (i % 2 === 0) play('m_bell', { pos, g: 0.2, rate: root * 0.5 * (k > 6 ? 1.335 : 1), at: i * step, near: 3, verb: 0.2, group: 'box' }); }
  };

  // ---------------------------------------------------------------- things that go on sounding
  // beds: name -> {v, k}; a loop runs while it is wanted, and is let go a moment after it has faded
  const beds = new Map(); A.beds = beds;
  const bed = (name, g, o = {}) => { let b = beds.get(name); if (!b) { if (!(g > 0.004)) return null; beds.set(name, (b = { v: null, g: 0, quiet: 0 })); } b.g = g; if (!b.v || b.v.gone) { if (!(g > 0.004)) { beds.delete(name); return null; } const v = play(o.take || name, Object.assign({ g: 0.0036, loop: true, verb: 0, rank: 3, bus: 'amb' }, o, { loop: true })); if (!v) return null; b.v = v; b.rate = v.rate; } b.v.k = o.pos ? 1 : null; b.v.base = g; if (!b.v.ok) glide(b.v.g.gain, g, o.ease || 0.5); if (o.rate && abs(o.rate - b.rate) > 0.002) { glide(b.v.src.playbackRate, o.rate, 0.07); b.rate = o.rate; } if (g <= 0.004) { if (++b.quiet > 40) { hush(b.v, 0.2); beds.delete(name); } } else b.quiet = 0; return b.v; };
  const endBed = (name, t = 0.25) => { const b = beds.get(name); if (b) { if (b.v) hush(b.v, t); beds.delete(name); } };
  let birdT = 2, fireT = 0, fireAt = null, snowy = 0;
  A.weather = (dt, s) => {
    if (!A.ready) return; const out = A.zone === 'outdoor', wet = clamp(fin(s.rain, 0), 0, 1.3), wind = clamp(fin(s.wind, 0), 0, 1.5), night = clamp(fin(s.night, 0), 0, 1), in1 = out ? 1 : 0.28, under = A.zone === 'underwater'; snowy = (Z.World && Z.World.theme && Z.World.theme.snow) || 0;
    bed('windLoop', under ? 0 : (0.10 + 0.55 * wind) * (out ? 1 : 0.4), { lp: 0, ease: 1 }); bed('leavesLoop', out && !urban ? (0.05 + 0.42 * wind) * (1 - 0.8 * snowy) : 0, { ease: 1 });
    bed('rainLoop', under ? 0 : wet * (out ? 0.75 : 0.12), { ease: 0.8 }); bed('roofLoop', !out && !under && A.zone !== 'bunker' ? wet * 0.85 : 0, { ease: 0.5 });
    bed('nightLoop', max(0, night - 0.35) * (1 - min(1, wet * 1.4)) * (1 - snowy) * in1 * (A.zone === 'bunker' ? 0 : 0.85), { ease: 1.5 }); bed('roomLoop', A.zone === 'room' ? 0.4 : 0, { ease: 0.5 }); bed('bunkerLoop', A.zone === 'bunker' ? 0.9 : 0, { ease: 0.5 }); bed('underLoop', under ? 1 : 0, { ease: 0.15 });
    if ((birdT -= dt) <= 0) { birdT = rr(1.6, 7); if (s.day > 0.45 && wet < 0.3 && snowy < 0.5 && A.zone !== 'bunker' && !under) { const a = frand() * 6.283, d = rr(9, 30); play('bird', { pos: { x: ear.x + cos(a) * d, y: ear.y + rr(3, 9), z: ear.z + sin(a) * d }, g: 0.55 * (out ? 1 : 0.4), near: 7, rate: rr(0.9, 1.1), verb: 0.3, open: true, group: 'birds', most: 3, keep: true }); } else if (night > 0.7 && wet < 0.3 && frand() < 0.05) { const a = frand() * 6.283; play('call_owl', { pos: { x: ear.x + cos(a) * 40, y: ear.y + 8, z: ear.z + sin(a) * 40 }, g: 0.7, near: 12, verb: 0.3, open: true }); } }
    if ((fireT -= dt) <= 0) { fireT = 0.4; let best = null, bd = 15; const F = (Z.World && Z.World.fires) || []; for (const f of F) { const d = hypot(f.x - ear.x, f.y - ear.y, f.z - ear.z); if (d < bd) { bd = d; best = f; } } if (best !== fireAt) { endBed('fireLoop'); fireAt = best; } if (best) bed('fireLoop', 0.65, { pos: best, near: 2.4, bus: 'sfx', verb: 0.1 }); }
  };
  // the front page: wind over an empty field, and the score at its quietest
  A.title = (dt, cam) => { if (!A.ready) { if (!ctx && !A.tried) { A.tried = true; A.init(); } return; } if (cam) A.updateListener(cam, false); A.weather(dt, { wind: 0.35, rain: 0, night: 0.55, day: 0 }); A.music(dt, 0, 90, 0); for (const k of ['eng0', 'eng1', 'eng2', 'eng3', 'roadLoop', 'heliLoop']) if (beds.size && beds.has(k)) endBed(k); };
  // engines: four recordings at four speeds, each turned a little faster or slower and faded into the next
  let eng = null; const REV = { car: [820, 1700, 3000, 4700], truck: [620, 1150, 1900, 2900] };
  A.engineStart = (truck) => { if (!A.ready) return; A.engineStop(true); eng = { k: truck ? 'truck' : 'car', rpm: 0, t: now() + 0.55, on: false }; play('starter', { g: 0.6, rate: truck ? 0.82 : 1, verb: 0.08, rank: 2 }); };
  A.engineUpdate = (spdK, thr) => {
    if (!eng || !A.ready) return; if (now() < eng.t) return; const R = REV[eng.k], a = clamp(abs(fin(spdK, 0)), 0, 1.25), th = clamp(fin(thr, 0), 0, 1), to = R[0] + (R[3] * 1.06 - R[0]) * min(1.08, a) + th * 130; if (!eng.on) { eng.on = true; eng.rpm = R[0] * 1.9; } eng.rpm += (to - eng.rpm) * 0.16; const r = eng.rpm;
    for (let i = 0; i < 4; i++) { const lo = i ? R[i - 1] : 0, hi = i < 3 ? R[i + 1] : 1e9; let w = r < R[i] ? (i ? (r - lo) / (R[i] - lo) : 1) : i < 3 ? (hi - r) / (hi - R[i]) : 1; w = sqrt(clamp(w, 0, 1)); bed('eng' + i, w * (0.24 + 0.20 * th + 0.08 * a), { take: 'eng_' + eng.k + i, bus: 'sfx', rate: clamp(r / R[i], 0.5, 2), ease: 0.05, verb: 0.03 }); }
    bed('roadLoop', 0.5 * clamp(a - 0.12, 0, 1), { bus: 'sfx', rate: 0.7 + 0.6 * a, ease: 0.2 });
  };
  A.engineStop = (quiet) => { if (!eng) return; eng = null; for (let i = 0; i < 4; i++) endBed('eng' + i, 0.3); endBed('roadLoop', 0.4); if (!quiet) play('engineOff', { g: 0.5, verb: 0.05 }); };
  // a car that somebody else drives past you: two of the same recordings, where it is
  let carOn = false, carD = 0, carT = 0, carV = 0; A.carAt = (p, spdK, thr, truck) => { if (!A.ready) return; carOn = true; const d1 = hypot(p.x - ear.x, p.y - ear.y, p.z - ear.z), t1 = now(), sp = t1 - carT > 0.005 && t1 - carT < 0.3 ? clamp((d1 - carD) / (t1 - carT), -45, 45) : 0; carV += (sp - carV) * 0.12; const k = truck ? 'truck' : 'car', a = clamp(fin(spdK, 0), 0, 1), r = REV[k][0] + (REV[k][2] - REV[k][0]) * min(1, a * 1.5) + fin(thr, 0) * 220, m = clamp((r - REV[k][0]) / (REV[k][1] - REV[k][0]), 0, 1); for (const [i, w] of [[0, 1 - m], [1, m]]) { const v = bed('npcEng' + i, sqrt(w) * (0.5 + 0.35 * fin(thr, 0)), { take: 'eng_' + k + i, pos: p, near: 6.5, bus: 'sfx', rate: clamp(r / REV[k][i] * 343 / (343 + carV), 0.5, 2), ease: 0.12 }); if (v) { v.x = p.x; v.y = p.y + 0.8; v.z = p.z; } } carD = d1; carT = t1; };
  A.carGone = () => { if (!carOn) return; carOn = false; endBed('npcEng0', 0.5); endBed('npcEng1', 0.5); };
  A.skid = (k = 1) => play('skid', { g: 0.5 * k, rate: rr(0.9, 1.1), verb: 0.15, group: 'skid', gap: 500, most: 1, keep: true });
  A.horn = (truck, pos) => play(truck ? 'hornTruck' : 'hornCar', { pos, g: pos ? 1 : 0.6, near: 9, verb: 0.3, rank: 2, group: 'horn', most: 1 });
  let heli = false; A.heliStart = () => { heli = A.ready; }; A.heliUpdate = (vol = 0.5, pitch = 1, pos = null) => { if (!heli) return; if (pos) { bed('heliLoop', 0, { bus: 'sfx' }); const v = bed('heliFar', 1.2, { take: 'heliLoop', pos, near: 16, bus: 'sfx', rate: 0.82 + 0.2 * clamp(fin(pitch, 1), 0.4, 1.6), ease: 0.15, verb: 0.2, open: true }); if (v) { v.x = pos.x; v.y = pos.y; v.z = pos.z; } return; } bed('heliLoop', clamp(fin(vol, 0.5), 0, 0.75) * 1.3, { bus: 'sfx', rate: 0.82 + 0.2 * clamp(fin(pitch, 1), 0.4, 1.6), ease: 0.15, verb: 0.08 }); }; A.heliStop = () => { heli = false; endBed('heliLoop', 0.8); endBed('heliFar', 0.8); };

  // ---------------------------------------------------------------- the score: written as you play, from recorded instruments. Calm: a low
  // drone, slow chords, a few piano notes. Danger: cellos and drums, more of them the worse it gets. Notes are set down a little ahead
  // of time on the sound card's own clock, so the beat stays steady whatever the picture does.
  const mus = (A.score = { k: 0, blood: 0, step: 0, next: 0, was: 0, rise: 0 }), PROG = [0, 0, -4, -4, 3, 3, -2, -2], MIN = [0, 3, 7, 10, 12, 15], OST = [0, 0, 3, 0, 7, 0, 3, -2]; const semi = (n) => Math.pow(2, n / 12);
  const note = (name, g, n, at, o) => play(name, Object.assign({ g, rate: semi(n), at: max(0, at - now()), bus: 'music', verb: 0, rank: 2, group: 'score' }, o));
  A.music = (dt, intensity, bpm = 96, moon = 0) => {
    if (!A.ready) return; mus.k += (clamp(fin(intensity, 0), 0, 1) - mus.k) * min(1, dt * (intensity > mus.k ? 0.9 : 0.22)); mus.blood += (clamp(fin(moon, 0), 0, 1) - mus.blood) * min(1, dt * 0.45); const k = mus.k, bl = mus.blood;
    bed('m_drone', 0.30 + 0.30 * k + 0.25 * bl, { bus: 'music', ease: 1 }); const t = now(); if (mus.next < t - 0.5) mus.next = t + 0.05; if (k > 0.55 && mus.was <= 0.55) { note('m_braam', 0.42, 0, t); note('m_taiko', 0.7, -2, t); } mus.was = k;
    while (mus.next < t + 0.14) {
      const at = mus.next, beat = 60 / (72 + k * 52 + bl * 14), s = mus.step % 16, bar = (mus.step / 16) | 0, root = PROG[bar % 8], calm = clamp(1 - k * 1.9, 0, 1); mus.next += beat / 4 * (k < 0.16 ? 1.5 : 1); mus.step++; const hum = rr(-0.006, 0.006);
      if (s === 0 && bar % 2 === 0) { const g = 0.20 + 0.10 * k; note('m_pad', g, root, at); note('m_pad', g * 0.75, root + 3, at + 0.05); note('m_pad', g * 0.7, root + 7, at + 0.1); }
      if (calm > 0.15 && (s === 0 || s === 6 || s === 10 || s === 13) && frand() < 0.34) { note('m_piano', 0.42 * calm * rr(0.55, 1), root + MIN[(frand() * 6) | 0] + (frand() < 0.3 ? 12 : 0), at + hum * 3, { pan: rr(-0.3, 0.3) }); if (frand() < 0.2) note('m_bell', 0.10 * calm, root + 12 + MIN[(frand() * 4) | 0], at + beat * 0.5); }
      if (k > 0.14 && s % 2 === 0) { const g = clamp((k - 0.14) * 1.5, 0, 0.55); note('m_cello', g * (s % 8 === 0 ? 1 : 0.72) * rr(0.85, 1), root + OST[(s / 2) % 8], at + hum); if (k > 0.6) note('m_cello', g * 0.5, root + 12 + OST[(s / 2 + 3) % 8], at + hum); }
      if ((k > 0.22 || bl > 0.3) && (s === 0 || (s === 10 && k > 0.35) || (s === 7 && k > 0.7))) note('m_taiko', clamp(0.35 + k * 0.5 + bl * 0.2, 0, 1) * (s ? 0.75 : 1), s === 7 ? 2 : 0, at);
      if (k > 0.4 && (s === 3 || s === 6 || s === 11 || s === 14)) note('m_tom', 0.55 * k * rr(0.7, 1), [0, 2, -3, 4][(s >> 2) & 3], at + hum, { pan: [-0.35, 0.1, 0.35, -0.1][(s >> 2) & 3] });
      if (k > 0.5 && (s === 4 || s === 12)) note('m_snare', 0.55 * k, 0, at); if (k > 0.3 && s % 2 === 1) note('m_shaker', 0.35 * k, rr(-1, 1), at + hum, { pan: 0.25 });
      if (bl > 0.25 && s === 0) { note('m_metal', 0.30 * bl, -3 + ((bar % 3) | 0) * 2, at); if (bar % 4 === 0) note('m_braam', 0.34 * bl, root, at); }
    }
  };

  // ---------------------------------------------------------------- the watchman. Twice a second: is the clock of the sound card running, and
  // as fast as ours? Is what comes out a number? Sound that stands still is started again, or built anew from scratch.
  // (a browser keeps sound shut until the first click or key: that is not a fault, and is waited for)
  const watch = { ever: false, check: 0, t: 0, c: 0, still: 0, bad: 0, buf: null, timer: null };
  const rebuild = (why) => { stat.rebuilt++; stat.why = why; const old = ctx; for (const v of live.slice()) free(v); live.length = 0; heads = 0; beds.clear(); fireAt = null; deafT = 0; try { if (old) { old.onstatechange = null; old.close && old.close().catch(() => {}); } } catch (e) { /* gone */ } ctx = null; N = null; if (!open()) { A.ready = false; return; } watch.still = watch.bad = 0; watch.t = 0; mus.next = 0; if (eng) { eng.t = 0; } if (ctx.state !== 'running' && ctx.resume) ctx.resume(); A.setVolume(A.vol, A.musicVol); };
  A.rebuild = rebuild;
  watch.look = () => {
    if (!ctx || paused) { watch.t = 0; return; } if (ctx.state === 'closed') { rebuild('closed'); return; }
    if (ctx.state !== 'running') { watch.still++; if (ctx.resume) { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } if (watch.still > 6 && watch.ever) rebuild('would not start'); return; } watch.ever = true;
    const t = performance.now() / 1000, c = ctx.currentTime; if (watch.t && t - watch.t > 0.2 && t - watch.t < 3) { const r = (c - watch.c) / (t - watch.t); A.pace = r; if (r < 0.02) { if (++watch.still >= 4) { rebuild('stood still'); return; } } else watch.still = 0; if (r < 0.93) { stat.slow++; limit = max(12, floor(limit * 0.7)); } else if (limit < VOICES) limit++; } watch.t = t; watch.c = c; // behind its own time: fewer voices until it has caught up
    if (!watch.buf) watch.buf = new Float32Array(256); try { N.tap.getFloatTimeDomainData(watch.buf); } catch (e) { return; } let m = 0; for (let i = 0; i < 256; i += 3) m += abs(watch.buf[i]); if (m - m !== 0) { rebuild('not a number'); return; } A.level = m / 86;
    for (const v of live.slice()) if (!v.loop && c > v.t0 + v.dur + 1) free(v); // one whose end was never told
    if (watch.check) watch.check--;
  };
  watch.start = () => { if (!watch.timer && typeof setInterval === 'function') watch.timer = setInterval(() => { try { watch.look(); if (ctx && inbox.length) unpack(); } catch (e) { A.fault = e.message; } }, 500); };
  A.watch = watch.look; A.report = () => (!ctx ? 'no sound' : `${ctx.state}, ${live.length} voices (most ${stat.peak}, limit ${limit}), ${stat.played} played, ${stat.dropped} left out, ${stat.stolen} cut short, behind ${stat.slow} times, restarted ${stat.rebuilt} times${stat.why ? ' (' + stat.why + ')' : ''}${A.fault ? ', ' + A.fault : ''}`);
  Object.defineProperty(A, 'ctx', { get: () => ctx }); Object.defineProperty(A, 'desk', { get: () => N });
})();
