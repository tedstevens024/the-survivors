// All sound is synthesised at runtime with WebAudio: gunshots built from crack, body, thump and an echo tail
// shaped per gun, HRTF-positioned zombie voices, footsteps per surface, impacts, explosions, weather beds,
// a generated soundtrack that rises with the danger, and an original jingle for every perk machine.
(() => {
  const Z = window.Z;
  // own random numbers: sounds are cosmetic, so they never draw from (and shift) the game's shared Math.random
  let fseed = 0x5a0d1e;
  const frand = () => { fseed = (fseed + 0x6d2b79f5) | 0; let x = Math.imul(fseed ^ (fseed >>> 15), 1 | fseed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const A = (Z.Audio = { ready: false, vol: 0.8, musicVol: 0.45, zone: 'outdoor' });
  let ctx, master, sfx, sfxFilter, music, amb, verbOut, verbIn, verbSendOut, verbSendRoom, verbSendBunk, noiseBuf, pinkBuf, listener, driveCurve;
  const _v = new Z.M.Vector3(), _lPos = new Z.M.Vector3(), _oDir = new Z.M.Vector3();

  function makeImpulse(dur, decay, earlyTaps) {
    const len = Math.floor(ctx.sampleRate * dur), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (frand() * 2 - 1) * Math.pow(1 - t, decay) * (i < 320 ? i / 320 : 1);
      }
      if (earlyTaps) {
        for (const [ms, amp] of earlyTaps) {
          const idx = Math.floor((ms / 1000) * ctx.sampleRate) + (c * 29);
          if (idx < len) d[idx] += amp * (c ? -1 : 1);
        }
      }
    }
    return ir;
  }

  A.init = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Soft-clipping WaveShaper saturation curve for authentic punchy firearm crack
    driveCurve = new Float32Array(512);
    for (let i = 0; i < 512; i++) { const x = (i / 255.5) - 1; driveCurve[i] = Math.tanh(x * 2.8); }
    master = ctx.createGain(); master.gain.value = A.vol;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);
    // Master SFX concussion/cabin-muffle lowpass bus
    sfx = ctx.createGain();
    sfxFilter = ctx.createBiquadFilter(); sfxFilter.type = 'lowpass'; sfxFilter.frequency.value = 20000; sfxFilter.Q.value = 0.7;
    sfx.connect(sfxFilter); sfxFilter.connect(master);
    music = ctx.createGain(); music.gain.value = A.musicVol; music.connect(master);
    amb = ctx.createGain(); amb.gain.value = 0.6; amb.connect(master);
    // Pillar 5: 3 Room-Size Procedural Convolution Reverbs (Outdoor Open Field, Wood House Room, Concrete Bio-Lab Bunker!)
    const convOut = ctx.createConvolver(); convOut.buffer = makeImpulse(1.85, 3.8, [[45, 0.25], [95, 0.16]]);
    const convRoom = ctx.createConvolver(); convRoom.buffer = makeImpulse(0.95, 2.6, [[14, 0.45], [29, 0.34], [52, 0.22]]);
    const convBunk = ctx.createConvolver(); convBunk.buffer = makeImpulse(2.85, 2.1, [[18, 0.65], [38, 0.52], [74, 0.42], [118, 0.32]]);
    verbIn = ctx.createGain(); verbIn.gain.value = 0.55;
    verbSendOut = ctx.createGain(); verbSendOut.gain.value = 0.55;
    verbSendRoom = ctx.createGain(); verbSendRoom.gain.value = 0.0;
    verbSendBunk = ctx.createGain(); verbSendBunk.gain.value = 0.0;
    verbOut = ctx.createGain(); verbOut.gain.value = 0.62;
    verbIn.connect(verbSendOut); verbSendOut.connect(convOut); convOut.connect(verbOut);
    verbIn.connect(verbSendRoom); verbSendRoom.connect(convRoom); convRoom.connect(verbOut);
    verbIn.connect(verbSendBunk); verbSendBunk.connect(convBunk); convBunk.connect(verbOut);
    verbOut.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = frand() * 2 - 1; }
    pinkBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); { const d = pinkBuf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < d.length; i++) { const w = frand() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2) * 2.2; } }
    listener = ctx.listener;
    A.ready = true;
    startAmbience(); startMusic();
  };
  A.setVolume = (v, m) => { A.vol = v; A.musicVol = m; if (master) { master.gain.value = v; music.gain.value = m; } };
  A.suspend = (on) => { if (ctx) on ? ctx.suspend() : ctx.resume(); };

  // ---------------------------------------------------------------- helpers
  const now = () => ctx.currentTime;
  function noise(dur, t0 = now(), pink = false) { const s = ctx.createBufferSource(); s.buffer = pink ? pinkBuf : noiseBuf; s.loop = true; s.start(t0, frand() * 1.5); s.stop(t0 + dur + 0.05); return s; }
  function env(node, t0, a, peak, d, sustain = 0) { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain), t0 + a + d); node.connect(g); return g; }
  function filt(node, type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; node.connect(b); return b; }
  function osc(type, f0, f1, t0, dur) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur); o.start(t0); o.stop(t0 + dur + 0.05); return o; }
  // Positioned 3D output with Upgrade #13 Wall-Ray Acoustic Occlusion + #14 Air-Absorption Distance Filter!
  function out(pos, gain = 1, verb = 0.2) {
    const g = ctx.createGain();
    let effGain = gain;
    if (pos) {
      const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.5; p.maxDistance = 200; p.rolloffFactor = 1.1;
      if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
      const dx = pos.x - _lPos.x, dy = (pos.y || 0) - _lPos.y, dz = pos.z - _lPos.z;
      const dist = Math.hypot(dx, dy, dz);
      let occluded = false;
      if (dist > 2.4 && dist < 110 && Z.World && Z.World.ray) {
        _oDir.set(dx / dist, dy / dist, dz / dist);
        const h = Z.World.ray(_lPos, _oDir, dist - 0.55);
        if (h && h.t < dist - 0.55) occluded = true;
      }
      if (occluded || dist > 18) {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.65;
        const airFreq = dist > 18 ? Math.max(1900, 16000 - (dist - 18) * 115) : 16000;
        lp.frequency.value = occluded ? Math.min(760, airFreq) : airFreq;
        if (occluded) effGain *= 0.64;
        g.connect(lp); lp.connect(p);
      } else {
        g.connect(p);
      }
      p.connect(sfx);
    } else g.connect(sfx);
    g.gain.value = effGain;
    if (verb > 0) { const v = ctx.createGain(); v.gain.value = verb * A.verbAmt; g.connect(v); v.connect(verbIn); }
    return g;
  }
  // Upgrade #14: Realistic speed-of-sound propagation delay for distant blasts & collapses
  function speedDelay(pos) {
    if (!pos) return 0;
    const d = Math.hypot(pos.x - _lPos.x, (pos.y || 0) - _lPos.y, pos.z - _lPos.z);
    return d > 20 ? Math.min(0.42, (d - 14) / 343) : 0;
  }
  // Upgrade #15: Near-blast concussion / shellshock audio ducking + fading subtle tinnitus ring!
  let _concussEnd = 0;
  A.concussion = (k = 0.7) => {
    if (!A.ready || !sfxFilter) return;
    const t = now(), amt = Math.max(0.15, Math.min(1, k));
    _concussEnd = t + 1.6 + amt * 1.4;
    sfxFilter.frequency.cancelScheduledValues(t);
    sfxFilter.frequency.setValueAtTime(Math.max(360, 1100 - amt * 680), t);
    sfxFilter.frequency.exponentialRampToValueAtTime(20000, _concussEnd);
    const o = ctx.createGain(); o.gain.value = 0.032 * amt; o.connect(master);
    env(osc('sine', 3180, 3040, t, 1.8 + amt * 1.2), t, 0.06, 1.0, 1.7 + amt * 1.1).connect(o);
    env(osc('sine', 52, 26, t, 0.45), t, 0.005, 0.65 * amt, 0.4).connect(master);
  };
  A.verbAmt = 1;
  // Ring-buffer sound polyphony governor (zero setTimeout closures during intense combat!)
  const _sndTs = [];
  const allow = () => {
    if (!A.ready) return false;
    const tMs = performance.now();
    while (_sndTs.length && _sndTs[0] < tMs - 400) _sndTs.shift();
    if (_sndTs.length >= 40) return false;
    _sndTs.push(tMs);
    return true;
  };
  A.updateListener = (cam, indoors, zone = null) => {
    if (!A.ready) return;
    cam.getWorldPosition(_v); _lPos.copy(_v);
    const f = new Z.M.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), u = new Z.M.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    if (!isFinite(_v.x + _v.y + _v.z + f.x + f.y + f.z + u.x + u.y + u.z)) return;
    if (listener.positionX) { listener.positionX.value = _v.x; listener.positionY.value = _v.y; listener.positionZ.value = _v.z; listener.forwardX.value = f.x; listener.forwardY.value = f.y; listener.forwardZ.value = f.z; listener.upX.value = u.x; listener.upY.value = u.y; listener.upZ.value = u.z; }
    else { listener.setPosition(_v.x, _v.y, _v.z); listener.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
    const z = zone || (indoors ? 'room' : 'outdoor');
    A.zone = z;
    A.verbAmt = z === 'bunker' ? 2.1 : z === 'room' ? 1.45 : z === 'cabin' ? 0.35 : 0.85;
    const t = now();
    if (verbSendOut) {
      verbSendOut.gain.setTargetAtTime(z === 'outdoor' ? 0.62 : 0.04, t, 0.15);
      verbSendRoom.gain.setTargetAtTime(z === 'room' ? 0.85 : z === 'cabin' ? 0.25 : 0.02, t, 0.15);
      verbSendBunk.gain.setTargetAtTime(z === 'bunker' ? 1.15 : 0.0, t, 0.15);
    }
    // Authentic muffled bass inside closed vehicle cabins (while preserving concussion sweeps!)
    if (sfxFilter && t > _concussEnd) {
      sfxFilter.frequency.setTargetAtTime(z === 'cabin' ? 2600 : z === 'underwater' ? 480 : 20000, t, 0.12); // round 9: muffled under water
    }
  };

  // ---------------------------------------------------------------- guns (Pass 36: WaveShaper transient punch + indoor slapback)
  A.gunshot = (def, pos, tier = 0) => {
    if (!allow()) return;
    const s = (def && def.snd) || {}, t = now();
    const basePitch = s.pitch != null ? s.pitch : (s.f ? Math.max(0.45, Math.min(2.2, s.f / 220)) : 1.0);
    const p = basePitch * (0.96 + frand() * 0.08), sup = !!(def && def.suppressed);
    const crackV = s.crack != null ? s.crack : (s.punch != null ? s.punch : 0.9);
    const bodyV = s.body != null ? s.body : (s.punch != null ? s.punch : 0.9);
    const tailV = s.tail != null ? s.tail : 0.35;
    const o = out(pos, pos ? 1.6 : 0.92, sup ? 0.14 : 0.48 * tailV);
    const shaper = ctx.createWaveShaper(); shaper.curve = driveCurve; shaper.connect(o);
    if (s.bow) { // crossbow: a string snap and a whoosh
      env(filt(noise(0.2, t), 'bandpass', 1800, 2), t, 0.002, 0.5, 0.12).connect(o);
      env(osc('triangle', 220, 90, t, 0.15), t, 0.002, 0.4, 0.14).connect(o); return;
    }
    // crack: saturated supersonic snap
    env(filt(noise(0.065, t), 'highpass', sup ? 2600 : 1550 * p), t, 0.0006, (sup ? 0.15 : 1.05) * crackV, sup ? 0.028 : 0.048).connect(shaper);
    // body: saturated powder boom
    const body = filt(filt(noise(0.42, t, true), 'lowpass', (sup ? 950 : 2800) * p), 'peaking', 175 * p, 1.1);
    env(body, t, 0.0018, (sup ? 0.36 : 1.1) * bodyV, 0.13 + bodyV * 0.12).connect(shaper);
    // sub-bass punch: chest-thumping transient sine sweep
    env(osc('sine', 155 * p, 34, t, 0.26), t, 0.0015, (sup ? 0.42 : 1.08) * bodyV, 0.15 + bodyV * 0.08).connect(o);
    if (s.thump) env(osc('sine', 90, 30, t, 0.35), t, 0.005, 1.0, 0.3).connect(o);
    // Indoor early-reflection slapback echo when firing inside a building!
    if (!pos && !sup && A.verbAmt > 1.2) {
      env(filt(noise(0.18, t + 0.042, true), 'bandpass', 1100 * p, 0.8), t + 0.042, 0.004, 0.42 * bodyV, 0.15).connect(o);
    }
    // tail: low rumble rolling away + subtle delayed brass casing clink
    if (!sup) env(filt(noise(1.2, t + 0.02, true), 'lowpass', 520 * p), t + 0.02, 0.03, 0.25 * tailV, 0.55 + tailV * 0.5).connect(o);
    if (!pos && def && def.projectile === 'bullet' && def.cls !== 'revolver' && def.cls !== 'breach') {
      const ct = t + 0.36 + frand() * 0.14;
      const co = out(null, 0.16, 0.08);
      env(osc('sine', 4200 + frand() * 900, 3900, ct, 0.045), ct, 0.001, 0.5, 0.04).connect(co);
      env(osc('sine', 4800 + frand() * 700, 4400, ct + 0.075, 0.032), ct + 0.075, 0.001, 0.25, 0.03).connect(co);
    }
    if (tier) env(osc('sawtooth', 900, 1800, t, 0.12), t, 0.002, 0.08, 0.1).connect(o); // forged guns zap
    // mechanism
    mech(s.mech, t + 60 / def.rpm * 0.35, pos, s.mech === 'boltAction' || s.mech === 'pump' || s.mech === 'lever' ? 0 : 0.35);
  };
  function click(t, f, g, o, dur = 0.02, q = 6) { env(filt(noise(dur + 0.02, t), 'bandpass', f, q), t, 0.0008, g, dur).connect(o); }
  function mech(kind, t, pos, g = 1) {
    if (!g) return;
    const o = out(pos, g, 0.05);
    if (kind === 'slide' || kind === 'bolt') { click(t, 3200, 0.5, o); click(t + 0.03, 2200, 0.35, o); }
    else if (kind === 'hammer') click(t, 2600, 0.4, o);
    else if (kind === 'nail') click(t, 4500, 0.6, o, 0.01);
  }
  A.cycle = (def, t0 = 0) => { // pump, bolt or lever worked after a shot
    if (!A.ready) return; const t = now() + t0, o = out(null, 0.8, 0.05);
    const k = def.snd.mech;
    if (k === 'pump') { click(t, 1400, 0.8, o, 0.05, 3); click(t + 0.16, 1700, 0.9, o, 0.05, 3); }
    else if (k === 'boltAction') { click(t, 2500, 0.5, o); click(t + 0.12, 1500, 0.6, o, 0.04, 3); click(t + 0.32, 1800, 0.6, o, 0.04, 3); click(t + 0.45, 2800, 0.5, o); }
    else if (k === 'lever') { click(t, 1800, 0.6, o, 0.04, 3); click(t + 0.18, 2200, 0.7, o, 0.04, 3); }
    else if (k === 'string') { env(filt(noise(0.5, t), 'bandpass', 700, 3), t, 0.05, 0.3, 0.4).connect(o); click(t + 0.45, 2200, 0.5, o); }
  };
  A.reload = (def, phase) => {
    if (!A.ready) return; const t = now(), o = out(null, 0.7, 0.05);
    if (phase === 'out') { click(t, 1600, 0.6, o, 0.04, 2); env(filt(noise(0.2, t + 0.05), 'bandpass', 900, 1), t + 0.05, 0.01, 0.15, 0.15).connect(o); }
    else if (phase === 'in') { click(t, 1100, 0.9, o, 0.05, 2); click(t + 0.05, 2600, 0.5, o); }
    else if (phase === 'shell') { click(t, 900, 0.7, o, 0.05, 2); click(t + 0.06, 1900, 0.4, o); }
    else if (phase === 'rack') { click(t, 2000, 0.7, o, 0.04, 3); click(t + 0.12, 2800, 0.7, o); }
    else if (phase === 'empty') click(t, 3800, 0.4, o, 0.015);
  };
  // ---------------------------------------------------------------- world sounds
  A.impact = (pos, mat) => {
    if (!allow() || frand() < 0.3) return; const t = now(), o = out(pos, 0.5, 0.1);
    const f = { metal: 3500, glass: 5000, wood: 900, flesh: 400, dirt: 500, brick: 1200, concrete: 1400, asphalt: 1200, plaster: 1000 }[mat] || 1000;
    env(filt(noise(0.12, t), 'bandpass', f * (0.8 + frand() * 0.4), mat === 'metal' ? 8 : 1.5), t, 0.001, mat === 'metal' ? 0.6 : 0.4, mat === 'metal' ? 0.15 : 0.06).connect(o);
    if (mat === 'metal') env(osc('sine', 2400 + frand() * 1500, 2000, t, 0.3), t, 0.001, 0.08, 0.25).connect(o);
    if (mat === 'glass') for (let i = 0; i < 5; i++) env(osc('sine', 3000 + frand() * 5000, 3000, t + i * 0.03, 0.1), t + i * 0.03, 0.001, 0.05, 0.08).connect(o);
  };
  // Overhaul 16: litter knocking about (no noise buffer, so no shared random numbers): a tin tink, a glass clink or a cardboard tap
  A.clink = (pos, mat, k = 0.5) => {
    if (!allow()) return; const t = now(), o = out(pos, 0.32 * k, 0.08);
    if (mat === 'metal') { env(osc('triangle', 1900 + k * 600, 1500, t, 0.12), t, 0.001, 0.5, 0.11).connect(o); env(osc('sine', 3100, 2900, t, 0.08), t, 0.001, 0.25, 0.07).connect(o); }
    else if (mat === 'glass') { env(osc('sine', 3600 + k * 900, 3500, t, 0.14), t, 0.001, 0.45, 0.13).connect(o); env(osc('sine', 5200, 5100, t + 0.01, 0.08), t + 0.01, 0.001, 0.2, 0.07).connect(o); }
    else env(osc('sine', 180 + k * 60, 90, t, 0.07), t, 0.001, 0.7, 0.06).connect(o);
  };
  // a pane of glass goes: the crack, the sheet coming down, and the ring of the last bits on the floor
  A.shatter = (pos, k = 1) => { if (!allow()) return; const t = now() + speedDelay(pos), o = out(pos, 1.0 * k, 0.3); env(filt(noise(0.09, t), 'highpass', 2600), t, 0.001, 1.0, 0.07).connect(o); env(filt(noise(0.7, t + 0.03), 'bandpass', 5200, 0.8), t + 0.03, 0.02, 0.42, 0.6).connect(o); for (let i = 0; i < 11; i++) { const s = t + 0.04 + frand() * frand() * 0.95, f = 2300 + frand() * 5200; env(osc('sine', f, f * 0.985, s, 0.22), s, 0.001, 0.07 + frand() * 0.12, 0.05 + frand() * 0.16).connect(o); } };
  // animals: a growl before it goes for you, the snap of teeth, a yelp when it is hurt
  A.growl = (pos, size = 0.5, sick) => { if (!allow()) return; const t = now(), o = out(pos, 0.95, 0.25), lo = size > 0.8 ? 46 : 78, L = size > 0.8 ? 0.95 : 0.62; for (const k of [1, 1.51]) { const s = osc('sawtooth', lo * k * (sick ? 0.86 : 1), lo * k * 1.25, t, L), am = ctx.createGain(), lf = ctx.createOscillator(), lg = ctx.createGain(); lf.frequency.value = sick ? 19 : 27; lg.gain.value = 0.5; am.gain.value = 0.5; lf.connect(lg); lg.connect(am.gain); lf.start(t); lf.stop(t + L); filt(s, 'lowpass', 620, 1.5).connect(am); env(am, t, 0.09, 0.55 / k, L * 0.8).connect(o); } env(filt(noise(L, t), 'bandpass', sick ? 900 : 640, 2), t, 0.1, 0.35, L * 0.7).connect(o); };
  A.jaws = (pos, size = 0.5) => { if (!allow()) return; const t = now(), o = out(pos, 0.8, 0.1); env(filt(noise(0.07, t), 'bandpass', size > 0.8 ? 900 : 1900, 1.6), t, 0.002, 0.8, 0.05).connect(o); env(osc('triangle', 260, 90, t, 0.07), t, 0.002, 0.5, 0.06).connect(o); };
  // calls: every kind of animal has its own voice, and a cracked one once it is infected
  const VOICE = {
    raven: (t, o, s) => { for (const d of [0, 0.24, 0.47]) env(filt(osc('sawtooth', 620 * s, 470 * s, t + d, 0.16), 'bandpass', 1450 * s, 2.2), t + d, 0.012, 0.75, 0.13).connect(o); }, owl: (t, o, s) => { for (const [d, l] of [[0, 0.16], [0.30, 0.12], [0.46, 0.12], [0.80, 0.34]]) env(osc('sine', 345 * s, 318 * s, t + d, l), t + d, 0.03, 0.55, l).connect(o); },
    goose: (t, o, s) => { for (const d of [0, 0.32]) { env(filt(osc('sawtooth', 330 * s, 300 * s, t + d, 0.09), 'bandpass', 1050, 3), t + d, 0.008, 0.9, 0.08).connect(o); env(filt(osc('sawtooth', 520 * s, 400 * s, t + d + 0.09, 0.15), 'bandpass', 1350, 3), t + d + 0.09, 0.008, 0.9, 0.13).connect(o); } }, vulture: (t, o) => env(filt(noise(0.6, t), 'bandpass', 2300, 1.2), t, 0.08, 0.35, 0.45).connect(o),
    dog: (t, o, s) => { for (const d of [0, 0.26]) { env(filt(osc('sawtooth', 430 * s, 210 * s, t + d, 0.13), 'bandpass', 900 * s, 1.6), t + d, 0.004, 1, 0.11).connect(o); env(filt(noise(0.07, t + d), 'bandpass', 1300, 1), t + d, 0.003, 0.5, 0.06).connect(o); } }, fox: (t, o, s) => env(filt(osc('sawtooth', 900 * s, 520 * s, t, 0.42), 'bandpass', 1700, 2.5), t, 0.03, 0.6, 0.36).connect(o),
    cow: (t, o, s) => { const g = osc('sawtooth', 118 * s, 150 * s, t, 1.25); env(filt(g, 'lowpass', 620), t, 0.16, 0.85, 1.0).connect(o); env(filt(osc('sawtooth', 119 * s, 92 * s, t + 0.7, 0.7), 'lowpass', 460), t + 0.7, 0.08, 0.6, 0.6).connect(o); }, goat: (t, o, s) => { for (let i = 0; i < 6; i++) env(filt(osc('sawtooth', (420 - i * 9) * s, (400 - i * 9) * s, t + i * 0.085, 0.075), 'bandpass', 1250, 1.8), t + i * 0.085, 0.01, 0.7, 0.06).connect(o); },
    moose: (t, o, s) => env(filt(osc('sawtooth', 165 * s, 120 * s, t, 0.9), 'bandpass', 420, 1.3), t, 0.10, 0.9, 0.75).connect(o), deer: (t, o, s) => env(filt(osc('triangle', 520 * s, 330 * s, t, 0.3), 'bandpass', 800, 1.5), t, 0.03, 0.5, 0.25).connect(o), boar: (t, o, s) => { for (const d of [0, 0.18, 0.31]) env(filt(osc('sawtooth', 95 * s, 70 * s, t + d, 0.12), 'bandpass', 420, 1.4), t + d, 0.01, 0.8, 0.1).connect(o); },
    wolf: (t, o, s) => { env(osc('triangle', 330 * s, 560 * s, t, 0.7), t, 0.12, 0.4, 0.6).connect(o); env(osc('triangle', 560 * s, 380 * s, t + 0.7, 1.3), t + 0.7, 0.05, 0.4, 1.2).connect(o); }, bear: (t, o, s) => env(filt(osc('sawtooth', 82 * s, 58 * s, t, 0.9), 'lowpass', 520), t, 0.08, 1, 0.8).connect(o), otter: (t, o, s) => { for (const d of [0, 0.15, 0.27]) env(osc('sine', 2300 * s, 3000 * s, t + d, 0.09), t + d, 0.01, 0.25, 0.07).connect(o); },
    alligator: (t, o, s) => env(filt(osc('sawtooth', 44 * s, 36 * s, t, 1.3), 'lowpass', 260), t, 0.15, 1, 1.1).connect(o), turtle: (t, o) => env(filt(noise(0.3, t), 'highpass', 1800), t, 0.03, 0.2, 0.22).connect(o),
  };
  A.call = (pos, kind, k = 0.7) => { const base = kind.replace('infected_', ''), v = VOICE[base]; if (!v || !allow()) return; const sick = base !== kind, t = now() + speedDelay(pos), o = out(pos, k, 0.35); v(t, o, (sick ? 0.74 : 1) * (0.94 + frand() * 0.12)); if (sick) env(filt(noise(0.35, t), 'bandpass', 700, 2), t, 0.03, 0.35, 0.3).connect(o); };
  A.birdCall = A.call; A.wings = (pos, size = 0.4) => { if (!allow()) return; const t = now(), o = out(pos, 0.45, 0.12); for (let i = 0; i < 6; i++) env(filt(noise(0.09, t + i * 0.11), 'bandpass', 700 - size * 300, 0.9), t + i * 0.11, 0.02, 0.5 - i * 0.05, 0.07).connect(o); };
  A.yelp = (pos, size = 0.5, sick) => { if (!allow()) return; const t = now(), o = out(pos, 0.9, 0.25), f = size > 0.8 ? 210 : sick ? 430 : 720; env(filt(osc(sick ? 'sawtooth' : 'triangle', f * 1.5, f * 0.7, t, 0.24), 'bandpass', f * 2.2, 1.2), t, 0.012, 0.9, 0.2).connect(o); };
  A.flesh = (pos, head) => {
    if (!allow()) return; const t = now(), o = out(pos, 0.95, 0.06);
    env(filt(noise(0.16, t, true), 'lowpass', head ? 1850 : 720), t, 0.002, 0.92, 0.11).connect(o);
    env(osc('sine', 145, 58, t, 0.11), t, 0.001, 0.55, 0.09).connect(o);
    // Pass 36b: Visceral skull/bone crunch transient on headshots
    if (head) {
      env(filt(noise(0.08, t + 0.004), 'bandpass', 2400, 2.2), t + 0.004, 0.001, 0.85, 0.065).connect(o);
      env(filt(noise(0.06, t + 0.025), 'bandpass', 3600, 3.0), t + 0.025, 0.001, 0.55, 0.045).connect(o);
    }
  };
  A.breath = (k = 0.5) => { if (!allow()) return; const t = now(), o = out(null, 0.16 * k, 0.02); env(filt(noise(0.52, t, true), 'bandpass', 620, 1.6), t, 0.09, 0.65, 0.42).connect(o); };
  A.hitmark = (kill, head) => { if (!A.ready) return; const t = now(), o = out(null, 0.25, 0); env(osc('square', head ? 2400 : 1700, head ? 2300 : 1600, t, 0.04), t, 0.001, 0.4, 0.035).connect(filt(o, 'highpass', 800)); if (kill) env(osc('triangle', 600, 300, t + 0.02, 0.12), t + 0.02, 0.002, 0.5, 0.1).connect(o); };
  A.thud = (pos, k = 1) => { if (!allow()) return; const t = now(), o = out(pos, 0.6 * k, 0.1); env(osc('sine', 110 / Math.sqrt(k), 45, t, 0.2), t, 0.002, 0.8, 0.18).connect(o); env(filt(noise(0.15, t), 'bandpass', 1500, 4), t, 0.001, 0.3, 0.1).connect(o); };
  A.ricochet = (pos) => { if (!allow()) return; const t = now(), o = out(pos, 0.55, 0.18); const f0 = 2600 + frand() * 1400; env(osc('sine', f0, f0 * 0.38, t, 0.22), t, 0.002, 0.65, 0.2).connect(o); env(filt(noise(0.08, t), 'highpass', 3000), t, 0.001, 0.35, 0.06).connect(o); };
  // Pillar 5: Supersonic Bullet Whiz Crack (Doppler whip-snap when high-speed rounds pass close!)
  A.whiz = (pos) => {
    if (!allow()) return;
    const t = now(), o = out(pos, 0.72, 0.15);
    env(filt(noise(0.055, t), 'highpass', 3400), t, 0.0005, 0.95, 0.042).connect(o);
    env(osc('triangle', 2200, 420, t, 0.14), t, 0.001, 0.45, 0.12).connect(o);
    env(filt(noise(0.16, t + 0.015), 'bandpass', 1800, 1.4), t + 0.015, 0.01, 0.38, 0.13).connect(o);
  };
  // Pillar 5: Material-Tuned Brass Shell Casing Floor Clinks (concrete/metal ping vs wood tick vs grass thud vs water plink!)
  A.casingClink = (surf = 'concrete') => {
    if (!allow()) return;
    const t = now(), o = out(null, 0.22, 0.08);
    if (surf === 'water') {
      env(osc('sine', 780, 1380, t, 0.05), t, 0.002, 0.35, 0.045).connect(o);
      return;
    }
    if (surf === 'grass' || surf === 'dirt' || surf === 'snow' || surf === 'mud') {
      env(filt(noise(0.035, t, true), 'bandpass', 620, 1.5), t, 0.001, 0.28, 0.028).connect(o);
      return;
    }
    if (surf === 'wood' || surf === 'carpet') {
      env(osc('triangle', 1850 + frand() * 350, 1420, t, 0.038), t, 0.001, 0.42, 0.032).connect(o);
      env(osc('sine', 420, 290, t, 0.04), t, 0.001, 0.26, 0.035).connect(o);
      return;
    }
    // Hard concrete / asphalt / metal / tile: bright high-Q metallic brass double-bounce ping!
    const f1 = (surf === 'metal' ? 5400 : 4500) + frand() * 800;
    env(osc('sine', f1, f1 * 0.94, t, 0.055), t, 0.0008, 0.55, 0.048).connect(o);
    env(osc('sine', f1 * 1.18, f1 * 1.12, t + 0.068, 0.036), t + 0.068, 0.0008, 0.28, 0.030).connect(o);
  };
  // Something broken off strikes something: what it is made of, how much there was behind it (joules)
  A.debris = (pos, mat, E, v = 3) => {
    if (!allow()) return; const t = now(), k = Math.min(1.6, Math.pow(E / 900, 0.36)), o = out(pos, 0.22 + 0.62 * k, 0.12 + 0.16 * k), big = Math.min(1, E / 6000), r = 0.85 + frand() * 0.3;
    if (mat === 'metal') { const f = (420 + frand() * 700) / (0.6 + k * 0.7); for (const [m, a, d] of [[1, 0.5, 0.5], [2.76, 0.28, 0.32], [5.4, 0.16, 0.2]]) env(osc('sine', f * m, f * m * 0.99, t, d), t, 0.001, a, d).connect(o); env(filt(noise(0.1, t), 'bandpass', 3200, 2), t, 0.001, 0.5, 0.05).connect(o); return; }
    if (mat === 'wood') { const f = (330 / (0.55 + k)) * r; env(osc('triangle', f, f * 0.72, t, 0.16), t, 0.001, 0.8, 0.13).connect(o); env(filt(noise(0.12, t), 'bandpass', 900 * r, 3), t, 0.001, 0.6, 0.06).connect(o); if (E > 300) env(filt(noise(0.09, t + 0.02), 'highpass', 2300), t + 0.02, 0.001, 0.4, 0.05).connect(o); return; }
    env(osc('sine', (150 / (0.7 + k * 0.8)) * r, 38, t, 0.22 + 0.2 * big), t, 0.002, 0.75 * Math.min(1, k), 0.18 + 0.25 * big).connect(o); env(filt(noise(0.16, t), 'bandpass', (1500 / (0.7 + k * 0.6)) * r, 1.6), t, 0.001, 0.55, 0.07 + 0.08 * k).connect(o); // a knock and its grit
    if (E > 200) for (let i = 0; i < 2 + 3 * big; i++) { const u = t + 0.03 + frand() * (0.12 + 0.3 * big); env(filt(noise(0.05, u), 'bandpass', 1800 + frand() * 2200, 3), u, 0.001, 0.22, 0.03).connect(o); }
  };
  // a building comes down: a deep roll for as long as it lasts, with stones in it
  A.rumble = (pos, k = 1, dur = 3) => { if (!allow()) return; const t = now() + speedDelay(pos), o = out(pos, 1.1 + 0.6 * k, 0.6); env(filt(noise(dur, t, true), 'lowpass', 190), t, 0.25, 1.0, dur * 0.9).connect(o); env(filt(noise(dur * 0.8, t + 0.1), 'bandpass', 420, 0.8), t + 0.1, 0.2, 0.42, dur * 0.7).connect(o); env(osc('sine', 44, 26, t, dur), t, 0.15, 0.7, dur * 0.8).connect(o); };
  // it cracks somewhere inside before it goes
  A.crack = (pos, mat, k = 1) => { if (!allow()) return; const t = now(), o = out(pos, 0.7 * k, 0.3), n = 1 + (frand() * 3 | 0); for (let i = 0; i < n; i++) { const u = t + i * (0.04 + frand() * 0.09), f = mat === 'wood' ? 1300 : 2100; env(filt(noise(0.05, u), 'bandpass', f * (0.7 + frand() * 0.6), 1.2), u, 0.0006, 0.9, 0.028).connect(o); env(osc('sine', mat === 'wood' ? 240 : 120, 60, u, 0.08), u, 0.001, 0.5, 0.06).connect(o); } if (mat === 'metal') env(filt(osc('sawtooth', 160, 96, t, 0.9), 'bandpass', 700, 9), t, 0.1, 0.5, 0.8).connect(o); };
  A.collapse = (pos) => { if (!allow()) return; const t = now() + speedDelay(pos), o = out(pos, 1.5, 0.55); env(filt(noise(1.1, t, true), 'lowpass', 480), t, 0.01, 0.95, 0.95).connect(o); env(osc('sine', 78, 28, t, 0.65), t, 0.006, 0.9, 0.6).connect(o); for (let i = 0; i < 4; i++) { const tt = t + 0.06 + i * 0.09; env(filt(noise(0.14, tt), 'bandpass', 850 + i * 320, 2.5), tt, 0.002, 0.45, 0.11).connect(o); } };
  A.creak = (pos) => { if (!allow()) return; const t = now(), o = out(pos, 0.9, 0.35); env(filt(osc('sawtooth', 92, 54, t, 0.75), 'bandpass', 320, 5), t, 0.08, 0.7, 0.65).connect(o); env(filt(osc('sawtooth', 142, 118, t + 0.12, 0.55), 'bandpass', 620, 6), t + 0.12, 0.06, 0.45, 0.48).connect(o); };
  A.electric = (pos) => { if (!allow()) return; const t = now(), o = out(pos, 0.45, 0.08); env(filt(osc('sawtooth', 120, 118, t, 0.16), 'bandpass', 1900, 3), t, 0.002, 0.6, 0.14).connect(o); env(filt(noise(0.12, t), 'highpass', 3600), t, 0.001, 0.55, 0.1).connect(o); };
  // Synthesized drivable vehicle engine loop + dual-tone horn
  let eng = null;
  A.engineStart = (truck) => {
    if (!A.ready) return;
    A.engineStop();
    const t = now();
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'triangle';
    const base = truck ? 34 : 46;
    o1.frequency.setValueAtTime(base * 0.7, t); o1.frequency.exponentialRampToValueAtTime(base, t + 0.35);
    o2.frequency.setValueAtTime(base * 1.4, t); o2.frequency.exponentialRampToValueAtTime(base * 2.0, t + 0.35);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = truck ? 190 : 240; f.Q.value = 1.6;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.35);
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(sfx);
    o1.start(t); o2.start(t);
    eng = { o1, o2, f, g, base };
  };
  A.engineUpdate = (spdK, thr) => {
    if (!eng || !ctx) return;
    const t = now(), rpm = 1.0 + Math.min(1.6, Math.abs(spdK) * 1.35 + thr * 0.38);
    eng.o1.frequency.setTargetAtTime(eng.base * rpm, t, 0.08);
    eng.o2.frequency.setTargetAtTime(eng.base * 2.0 * rpm, t, 0.08);
    eng.f.frequency.setTargetAtTime(170 + rpm * 150 + thr * 90, t, 0.08);
    eng.g.gain.setTargetAtTime(0.12 + thr * 0.09 + Math.abs(spdK) * 0.05, t, 0.1);
  };
  A.engineStop = () => {
    if (!eng) return;
    try { const t = now(); eng.g.gain.setTargetAtTime(0.0001, t, 0.06); eng.o1.stop(t + 0.18); eng.o2.stop(t + 0.18); } catch (e) {}
    eng = null;
  };
  A.horn = (truck) => {
    if (!A.ready) return; const t = now(), o = out(null, 0.36, 0.25);
    const f1 = truck ? 260 : 390, f2 = truck ? 328 : 492;
    env(filt(osc('sawtooth', f1, f1, t, 0.42), 'bandpass', f1 * 2.2, 2.2), t, 0.015, 0.7, 0.38).connect(o);
    env(filt(osc('sawtooth', f2, f2, t, 0.42), 'bandpass', f2 * 2.2, 2.2), t, 0.015, 0.6, 0.38).connect(o);
  };
  A.boom = (pos, r = 5) => {
    if (!A.ready) return; const t = now() + speedDelay(pos), o = out(pos, 2.6, 0.9);
    env(filt(noise(2.2, t, true), 'lowpass', 1200), t, 0.005, 1.0, 1.8).connect(o);
    env(osc('sine', 80, 22, t, 1.2), t, 0.004, 1.0, 1.0).connect(o);
    env(filt(noise(0.3, t), 'highpass', 1200), t, 0.001, 0.7, 0.2).connect(o);
    for (let i = 0; i < 8; i++) { const tt = t + 0.3 + frand() * 1.2; env(filt(noise(0.1, tt), 'bandpass', 1500 + frand() * 3000, 4), tt, 0.001, 0.08, 0.06).connect(o); } // debris
  };
  A.thunder = (dist) => { if (!A.ready) return; const t = now() + dist / 340, o = out(null, 1.1 / (1 + dist / 600), 1.2); env(filt(noise(5, t, true), 'lowpass', 300 + 3000 / (1 + dist / 100)), t, 0.02 + dist / 4000, 1.0, 3.5).connect(o); env(osc('sine', 50, 25, t, 3), t, 0.05, 0.6, 2.5).connect(o); };
  // zombie voices: formant-filtered buzz, a little different per zombie
  A.groan = (pos, type, seed) => {
    if (!allow()) return;
    const t = now(), r = Z.rng(seed + ((t * 10) | 0)), boss = type === 'boss' || type === 'brute';
    const base = (boss ? 55 : type === 'runner' ? 120 : 85) * (0.8 + (seed % 100) / 250), dur = type === 'runner' ? 0.5 + r() * 0.4 : 0.9 + r() * 1.2;
    const o = out(pos, boss ? 1.4 : 0.9, 0.3);
    const src = osc('sawtooth', base * (1 + r() * 0.3), base * (0.7 + r() * 0.3), t, dur);
    const lfo = osc('sine', 5 + r() * 9, 5, t, dur); const lg = ctx.createGain(); lg.gain.value = base * 0.15; lfo.connect(lg); lg.connect(src.frequency);
    const mixG = ctx.createGain(); src.connect(mixG);
    const nz = filt(noise(dur, t), 'bandpass', 900, 1); const ng = ctx.createGain(); ng.gain.value = 0.35; nz.connect(ng); ng.connect(mixG);
    const f1 = filt(mixG, 'bandpass', 350 + r() * 400, 4), f2 = filt(mixG, 'bandpass', 900 + r() * 900, 6);
    const sum = ctx.createGain(); f1.connect(sum); f2.connect(sum);
    env(sum, t, 0.08, 0.8, dur).connect(o);
  };
  A.scream = (pos) => { if (!allow()) return; const t = now(), o = out(pos, 1.3, 0.4); const s = osc('sawtooth', 380, 220, t, 1.1); const f = filt(s, 'bandpass', 1400, 3); env(f, t, 0.03, 0.8, 1.0).connect(o); env(filt(noise(1, t), 'bandpass', 2500, 2), t, 0.03, 0.4, 0.9).connect(o); };
  // Grounded biological infected vocalizations & telegraphs (state shifts, Screamer shriek, Spitter bile, Juggernaut roar)
  A.zombieAlert = (pos, state, seed = 1) => {
    if (!allow()) return;
    const t = now(), r = Z.rng((seed | 0) + ((t * 10) | 0));
    if (state === 'investigate') {
      // Low inquisitive throat rasp / sniffing rattle when hearing a distant noise
      const o = out(pos, 0.72, 0.25);
      const s = osc('sawtooth', 78 + r() * 35, 62 + r() * 25, t, 0.48);
      env(filt(s, 'bandpass', 520 + r() * 240, 4.5), t, 0.04, 0.55, 0.42).connect(o);
      env(filt(noise(0.32, t), 'bandpass', 1650 + r() * 500, 3.2), t + 0.05, 0.03, 0.35, 0.24).connect(o);
    } else {
      // Sudden ragged predatory snarl/gasp when locking visual contact
      const o = out(pos, 1.15, 0.32);
      const s = osc('sawtooth', 145 + r() * 55, 92 + r() * 25, t, 0.55);
      env(filt(s, 'bandpass', 960 + r() * 320, 3.0), t, 0.02, 0.78, 0.50).connect(o);
      env(filt(noise(0.42, t), 'bandpass', 2100, 2.2), t, 0.015, 0.48, 0.38).connect(o);
    }
  };
  A.screamerShriek = (pos) => {
    if (!allow()) return;
    // Ruptured-vocal-cord high-decibel human shriek that carries far across the valley
    const t = now(), o = out(pos, 1.85, 0.75);
    const s1 = osc('sawtooth', 520, 890, t, 0.38);
    const s2 = osc('sawtooth', 880, 410, t + 0.35, 1.05);
    const lfo = osc('sine', 29, 18, t, 1.4); const lg = ctx.createGain(); lg.gain.value = 65; lfo.connect(lg); lg.connect(s2.frequency);
    env(filt(s1, 'bandpass', 1650, 2.8), t, 0.02, 0.9, 0.36).connect(o);
    env(filt(s2, 'bandpass', 1950, 2.4), t + 0.34, 0.04, 1.0, 1.02).connect(o);
    env(filt(noise(1.3, t), 'bandpass', 3100, 1.8), t + 0.05, 0.04, 0.55, 1.2).connect(o);
  };
  A.spitterCharge = (pos) => {
    if (!allow()) return;
    // Wet bubbling throat retch/gagging telegraph before corrosive bile launch
    const t = now(), o = out(pos, 1.1, 0.25);
    const s = osc('triangle', 120, 260, t, 0.55);
    const lfo = osc('sine', 16, 28, t, 0.55); const lg = ctx.createGain(); lg.gain.value = 48; lfo.connect(lg); lg.connect(s.frequency);
    env(filt(s, 'bandpass', 720, 3.8), t, 0.05, 0.72, 0.52).connect(o);
    env(filt(noise(0.5, t), 'bandpass', 1450, 2.5), t + 0.04, 0.05, 0.52, 0.44).connect(o);
  };
  A.bileSplash = (pos) => {
    if (!allow()) return;
    // Wet splat + high-frequency sizzling acid hiss
    const t = now(), o = out(pos, 1.15, 0.3);
    env(filt(noise(0.18, t, true), 'bandpass', 680, 1.2), t, 0.004, 0.85, 0.16).connect(o);
    env(filt(noise(1.1, t + 0.06), 'highpass', 3400), t + 0.06, 0.03, 0.45, 0.95).connect(o);
  };
  A.juggernautRoar = (pos) => {
    if (!allow()) return;
    // Massive sub-bass chest bellow before charge/slam/rubble throw
    const t = now(), o = out(pos, 1.8, 0.65);
    const s = osc('sawtooth', 78, 42, t, 1.25);
    env(filt(s, 'lowpass', 480), t, 0.05, 1.0, 1.18).connect(o);
    env(osc('sine', 58, 28, t, 1.1), t, 0.04, 0.88, 1.0).connect(o);
    env(filt(noise(0.95, t, true), 'bandpass', 420, 1.8), t + 0.04, 0.06, 0.62, 0.88).connect(o);
  };
  // Upgrade #16: Rich multi-layer surface footstep DSP (heel-toe transient, hollow wood, steel ring, puddle splash, snow crunch!)
  A.step = (surf, run, pos, wet = 0) => {
    if (!A.ready) return; const t = now(), o = out(pos, pos ? 0.42 : (run ? 0.34 : 0.20), 0.06);
    const f = { grass: 2400, dirt: 920, mud: 780, wood: 520, metal: 2100, asphalt: 1380, concrete: 1580, stone: 1520, snow: 1900, tile: 2300, carpet: 580 }[surf] || 1100;
    const jit = 0.86 + frand() * 0.28;
    // Heel strike + delayed toe push-off double transient
    env(filt(noise(0.11, t, surf !== 'grass' && surf !== 'snow'), 'bandpass', f * jit, surf === 'metal' ? 4.5 : 1.3), t, 0.003, 0.65, surf === 'grass' || surf === 'snow' ? 0.095 : 0.048).connect(o);
    env(filt(noise(0.08, t + 0.042, true), 'bandpass', f * 1.25 * jit, 1.6), t + 0.042, 0.004, 0.34, 0.045).connect(o);
    if (surf === 'wood' || surf === 'carpet') env(osc('sine', 96 * jit, 56, t, 0.09), t, 0.002, 0.48, 0.07).connect(o);
    if (surf === 'metal') env(osc('triangle', 680 * jit, 520, t, 0.11), t, 0.001, 0.22, 0.09).connect(o);
    if (surf === 'water') {
      env(filt(noise(0.20, t), 'bandpass', 1850 * jit, 0.9), t, 0.008, 0.62, 0.18).connect(o);
      env(osc('sine', 240 * jit, 110, t, 0.12), t, 0.004, 0.34, 0.10).connect(o);
      return;
    }
    if (surf === 'mud' || wet > 0.35) {
      // Wet rain-puddle splash transient!
      env(filt(noise(0.14, t + 0.01), 'bandpass', 2900 * jit, 1.1), t + 0.01, 0.006, 0.42 * Math.max(wet, surf === 'mud' ? 0.65 : 0), 0.12).connect(o);
    }
  };
  A.hurt = () => { if (!A.ready) return; const t = now(), o = out(null, 0.7, 0); env(filt(noise(0.3, t, true), 'lowpass', 600), t, 0.004, 0.9, 0.22).connect(o); env(osc('sine', 70, 40, t, 0.25), t, 0.002, 0.9, 0.2).connect(o); };
  A.heartbeat = (k) => { if (!A.ready) return; const t = now(), o = out(null, 0.5 * k, 0); for (const d of [0, 0.16]) env(osc('sine', 55, 40, t + d, 0.12), t + d, 0.005, 1, 0.1).connect(o); };
  // ---------------------------------------------------------------- interface and jingles
  const notes = (seq, step, type = 'triangle', g = 0.25, root = 220, dest) => {
    if (!A.ready) return;
    const t = now(); const o = dest || out(null, g, 0.3);
    seq.forEach((n, i) => { if (n == null) return; const f = root * Math.pow(2, n / 12), tt = t + i * step; env(osc(type, f, f, tt, step * 1.4), tt, 0.006, 0.6, step * 1.3).connect(o); });
  };
  A.buy = () => notes([0, 7, 12], 0.06, 'square', 0.12, 880);
  A.deny = () => notes([0, -1], 0.09, 'square', 0.12, 160);
  A.pickup = () => notes([0, 4, 7, 12], 0.05, 'triangle', 0.2, 660);
  A.levelUp = () => notes([0, 4, 7, 12, 16, 19, 24], 0.07, 'triangle', 0.25, 330);
  A.powerup = () => { notes([0, 7, 12, 7, 12, 19], 0.08, 'sawtooth', 0.12, 220); };
  A.crate = () => { if (!A.ready) return; const t = now(), o = out(null, 0.3, 0.6); for (let i = 0; i < 14; i++) { const f = 300 + frand() * 900; env(osc('sine', f, f, t + i * 0.12, 0.1), t + i * 0.12, 0.004, 0.4, 0.1).connect(o); } };
  A.alarm = () => notes([0, 5, 0, 5, 0, 5], 0.22, 'square', 0.14, 440);
  A.radio = () => { if (!A.ready) return; const t = now(), o = out(null, 0.35, 0.1); env(filt(noise(0.9, t), 'bandpass', 1600, 0.8), t, 0.02, 0.5, 0.8).connect(o); notes([0, 0, 12], 0.15, 'sine', 0.2, 1000); };
  // Tactical Military Radio Comms Voice Cadence (PTT squelch click + bandpass vocal formants + roger beep!)
  A.radioVoice = (dur = 1.6) => {
    if (!A.ready) return;
    const t = now(), o = out(null, 0.32, 0.08);
    // PTT squelch burst
    env(filt(noise(0.11, t), 'bandpass', 2200, 1.4), t, 0.004, 0.65, 0.09).connect(o);
    // Bandpass-filtered formant syllables simulating tactical radio speech
    const steps = Math.max(4, Math.min(12, Math.round(dur * 5)));
    for (let i = 0; i < steps; i++) {
      const st = t + 0.12 + i * 0.16;
      const f = 140 + ((i * 53) % 70);
      const fm = 900 + ((i * 211) % 950);
      env(filt(osc('sawtooth', f, f * 0.95, st, 0.13), 'bandpass', fm, 4.5), st, 0.012, 0.26, 0.11).connect(o);
    }
    // Classic tactical roger beep + tail squelch
    const endT = t + 0.14 + steps * 0.16;
    env(osc('sine', 1680, 1680, endT, 0.08), endT, 0.003, 0.28, 0.07).connect(o);
    env(filt(noise(0.09, endT + 0.08), 'bandpass', 2100, 1.2), endT + 0.08, 0.004, 0.48, 0.08).connect(o);
  };
  A.radioBlip = () => {
    if (!A.ready) return;
    const t = now(), o = out(null, 0.24, 0.05);
    env(filt(noise(0.06, t), 'bandpass', 2200, 1.5), t, 0.003, 0.55, 0.05).connect(o);
    env(osc('sine', 1320, 1580, t + 0.04, 0.09), t + 0.04, 0.004, 0.25, 0.08).connect(o);
  };
  // Dramatic Rolling Storm Thunder (near crack + rumbling sub-bass tail with speed-of-sound delay!)
  A.thunder = (delay = 0.4, intensity = 1.0) => {
    if (!A.ready) return;
    const t = now() + Math.max(0.05, delay), o = out(null, 0.88 * intensity, 0.65);
    env(filt(noise(0.55, t), 'bandpass', 520, 0.7), t, 0.008, 0.85, 0.45).connect(o);
    env(filt(noise(3.4, t + 0.08, true), 'lowpass', 210), t + 0.08, 0.08, 0.95, 3.1).connect(o);
    env(osc('sine', 62, 24, t + 0.04, 1.6), t + 0.04, 0.04, 0.72, 1.5).connect(o);
  };
  // every perk machine gets an original melody generated from its own seed
  A.jingle = (seed, pos) => {
    if (!A.ready) return; const r = Z.rng(seed), scale = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15];
    const len = 12 + ((r() * 6) | 0), seq = []; let n = (r() * 4) | 0;
    for (let i = 0; i < len; i++) { n = Math.max(0, Math.min(9, n + ((r() * 5) | 0) - 2)); seq.push(r() < 0.12 ? null : scale[n]); }
    seq.push(scale[0] + 12);
    const types = ['square', 'triangle', 'sawtooth'];
    notes(seq, 0.12 + r() * 0.06, types[(r() * 3) | 0], 0.18, 220 * Math.pow(2, ((r() * 7) | 0) / 12), out(pos, 0.5, 0.4));
    // bass line under it
    notes(seq.map((x, i) => i % 2 ? null : scale[0] - 12 + (x != null && x > 7 ? 5 : 0)), 0.12 + r() * 0.06, 'triangle', 0.25, 110, out(pos, 0.5, 0.2));
  };

  // ---------------------------------------------------------------- weather and ambience beds
  let windG, rainG, rainF, cricketG, birdT = 0;
  function startAmbience() {
    const w = ctx.createBufferSource(); w.buffer = pinkBuf; w.loop = true; w.start();
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 400; wf.Q.value = 0.6;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 250; lfo.connect(lg); lg.connect(wf.frequency); lfo.start();
    windG = ctx.createGain(); windG.gain.value = 0.15; w.connect(wf); wf.connect(windG); windG.connect(amb);
    const r = ctx.createBufferSource(); r.buffer = noiseBuf; r.loop = true; r.start();
    rainF = ctx.createBiquadFilter(); rainF.type = 'highpass'; rainF.frequency.value = 1200;
    rainG = ctx.createGain(); rainG.gain.value = 0; r.connect(rainF); rainF.connect(rainG); rainG.connect(amb);
    cricketG = ctx.createGain(); cricketG.gain.value = 0; cricketG.connect(amb);
    const c = ctx.createOscillator(); c.frequency.value = 4400; const am = ctx.createOscillator(); am.type = 'square'; am.frequency.value = 18; const amg = ctx.createGain(); amg.gain.value = 0.5; am.connect(amg);
    const cg = ctx.createGain(); cg.gain.value = 0; amg.connect(cg.gain); c.connect(cg); cg.connect(cricketG); c.start(); am.start();
    const slow = ctx.createOscillator(); slow.frequency.value = 0.6; const sg = ctx.createGain(); sg.gain.value = 0.5; slow.connect(sg); sg.connect(cg.gain); slow.start();
  }
  A.weather = (dt, s) => {
    if (!A.ready) return;
    const t = now();
    windG.gain.setTargetAtTime(0.08 + s.wind * 0.35, t, 1);
    rainG.gain.setTargetAtTime(s.rain * 0.25, t, 1); rainF.frequency.setTargetAtTime(s.indoors ? 500 : 1200, t, 0.5);
    cricketG.gain.setTargetAtTime(s.night * (1 - s.rain) * 0.012, t, 2);
    birdT -= dt;
    if (birdT <= 0 && s.day > 0.5 && s.rain < 0.3) { birdT = 2 + frand() * 7; const tt = now(), o = out(null, 0.06, 0.5), f = 2000 + frand() * 2500; for (let i = 0; i < 3 + frand() * 4; i++) env(osc('sine', f * (1 + frand() * 0.2), f * 0.8, tt + i * 0.11, 0.08), tt + i * 0.11, 0.005, 0.5, 0.07).connect(o); }
  };

  // ---------------------------------------------------------------- helicopter turbine & main rotor blade-slap synth
  let heliNode = null;
  A.heliStart = () => {
    if (!A.ready || heliNode) return;
    const t = now();
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 115; lp.Q.value = 1.4;
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 13.5;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.24;
    const slapG = ctx.createGain(); slapG.gain.value = 0.26;
    lfo.connect(lfoG); lfoG.connect(slapG.gain);
    const turb = ctx.createOscillator(); turb.type = 'sawtooth'; turb.frequency.value = 410;
    const tF = ctx.createBiquadFilter(); tF.type = 'bandpass'; tF.frequency.value = 620; tF.Q.value = 3.2;
    const tG = ctx.createGain(); tG.gain.value = 0.035;
    const masterG = ctx.createGain(); masterG.gain.setValueAtTime(0.01, t); masterG.gain.linearRampToValueAtTime(0.55, t + 0.6);
    n.connect(lp); lp.connect(slapG); slapG.connect(masterG);
    turb.connect(tF); tF.connect(tG); tG.connect(masterG);
    masterG.connect(sfx);
    n.start(t); lfo.start(t); turb.start(t);
    heliNode = { n, lfo, turb, masterG };
  };
  A.heliUpdate = (vol = 0.5, pitch = 1.0) => {
    if (!A.ready || !heliNode) return;
    const t = now();
    heliNode.masterG.gain.setTargetAtTime(Math.max(0, Math.min(0.75, vol)), t, 0.12);
    heliNode.lfo.frequency.setTargetAtTime(11 + pitch * 3.5, t, 0.15);
    heliNode.turb.frequency.setTargetAtTime(340 + pitch * 140, t, 0.15);
  };
  A.heliStop = () => {
    if (!heliNode) return;
    try { const t = now(); heliNode.masterG.gain.setTargetAtTime(0.0001, t, 0.2); setTimeout(() => { try { heliNode && heliNode.n.stop(); heliNode && heliNode.lfo.stop(); heliNode && heliNode.turb.stop(); } catch (e) {} heliNode = null; }, 500); } catch (e) { heliNode = null; }
  };

  // ---------------------------------------------------------------- Pillar 5: 4-Stem Adaptive Dynamic Soundtrack
  // Stems: 1. Exploration Atmospheric Pad | 2. Tension Sub Pulse | 3. Combat Percussion & Arp | 4. Blood Moon Industrial Bass
  let mus = null;
  function startMusic() {
    const d1 = ctx.createOscillator(), d2 = ctx.createOscillator(), d3 = ctx.createOscillator();
    d1.type = 'sawtooth'; d2.type = 'sawtooth'; d3.type = 'triangle';
    d1.frequency.value = 55; d2.frequency.value = 55.42; d3.frequency.value = 110 * 1.1892; // minor 3rd dark pad
    const df = ctx.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 210; df.Q.value = 2.6;
    const dg = ctx.createGain(); dg.gain.value = 0.16;
    d1.connect(df); d2.connect(df); d3.connect(df); df.connect(dg); dg.connect(music);
    d1.start(); d2.start(); d3.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06; const lg = ctx.createGain(); lg.gain.value = 135; lfo.connect(lg); lg.connect(df.frequency); lfo.start();
    mus = { df, dg, beat: 0, step: 0, intensity: 0, blood: 0, root: 55 };
  }
  const PROG = [0, 0, 3, 3, -2, -2, 1, 1];
  const ARP = [0, 3, 7, 10, 7, 3, 12, 7];
  A.music = (dt, intensity, bpm = 96, bloodMoon = 0) => {
    if (!A.ready || !mus) return;
    mus.intensity += (intensity - mus.intensity) * Math.min(1, dt * 0.65);
    mus.blood += (bloodMoon - mus.blood) * Math.min(1, dt * 0.45);
    const k = mus.intensity, bl = mus.blood, t = now();
    mus.dg.gain.setTargetAtTime(0.09 + k * 0.11 + bl * 0.08, t, 0.8);
    mus.df.frequency.setTargetAtTime(160 + k * 520 + bl * 420, t, 0.8);
    mus.beat -= dt;
    if (mus.beat <= 0) {
      const effBpm = bpm + k * 42 + bl * 26;
      const step = 60 / effBpm / 2; mus.beat += step; mus.step++;
      const bar = (mus.step / 16) | 0, root = mus.root * Math.pow(2, PROG[bar % 8] / 12), s = mus.step % 16;
      const o = ctx.createGain(); o.gain.value = 1; o.connect(music);
      // Stem 1 (Exploration Ambient Chimes)
      if (s === 0 && frand() < 0.65) {
        const f = root * 8 * Math.pow(2, [0, 3, 7, 10, 14][(frand() * 5) | 0] / 12);
        env(osc('sine', f, f * 0.996, t, 2.4), t, 0.35, 0.048, 2.0).connect(o);
      }
      // Stem 2 (Tension Heartbeat Kick & Palm-Muted Sub Pulse)
      if (k > 0.12 && (s % 4 === 0 || (bl > 0.3 && s % 2 === 0))) {
        env(osc('sine', 128 + bl * 24, 36, t, 0.2), t, 0.002, (0.55 * k + 0.35 * bl), 0.17).connect(o);
      }
      if (k > 0.20 && s % 2 === 0) {
        env(filt(osc('sawtooth', root * 2, root * 2, t, step), 'lowpass', 360 + k * 1450, 5.5), t, 0.005, 0.11 * k, step * 0.88).connect(o);
      }
      // Stem 3 (Combat Percussion Snare/Hats + Dark Arp Stabs)
      if (k > 0.34 && (s % 8 === 4)) env(filt(noise(0.18, t), 'bandpass', 1850, 0.9), t, 0.002, 0.36 * k, 0.13).connect(o);
      if (k > 0.42 && (s % 2 === 1)) env(filt(noise(0.05, t), 'highpass', 6500), t, 0.001, 0.09 * k, 0.04).connect(o);
      if (k > 0.52) {
        const af = root * 4 * Math.pow(2, ARP[s % 8] / 12);
        env(filt(osc('sawtooth', af, af, t, step * 0.9), 'lowpass', 1800), t, 0.008, 0.065 * k, step * 0.78).connect(o);
      }
      // Stem 4 (Blood Moon Industrial WaveShaper Growl & Brass Swells!)
      if (bl > 0.25 && (s === 0 || s === 6 || s === 10)) {
        const sh = ctx.createWaveShaper(); sh.curve = driveCurve; sh.connect(o);
        env(filt(osc('sawtooth', root, root * 0.98, t, 0.42), 'lowpass', 720, 4.0), t, 0.01, 0.22 * bl, 0.38).connect(sh);
      }
    }
  };
})();
