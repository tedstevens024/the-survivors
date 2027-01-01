// The sound workshop: everything the game's sounds are made with, as plain arithmetic on arrays of numbers. Nothing here
// touches the sound card, so it all runs in a background worker (sound_worker.js) before a sound is ever needed.
// A sound under construction is a Float32Array at SR samples a second.
(() => {
  'use strict';
  const root = typeof window !== 'undefined' ? window : self, Z = (root.Z = root.Z || {}), D = (Z.DSP = {}), SR = (D.SR = 48000), TAU = Math.PI * 2;
  const { sin, cos, exp, pow, abs, min, max, floor, sqrt, PI, tanh, random } = Math; void random;
  // random numbers of our own, so a sound comes out the same every time it is made
  D.rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const len = (D.len = (s) => max(1, floor(s * SR))), make = (D.make = (s) => new Float32Array(len(s)));
  const num = (v) => (typeof v === 'function' ? v : () => v);

  // ---- raw material
  D.white = (s, r) => { const b = make(s); for (let i = 0; i < b.length; i++) b[i] = r() * 2 - 1; return b; };
  D.pink = (s, r) => { const b = make(s); let a = 0, c = 0, d = 0, e = 0, f = 0, g = 0; for (let i = 0; i < b.length; i++) { const w = r() * 2 - 1; a = 0.99886 * a + w * 0.0555179; c = 0.99332 * c + w * 0.0750759; d = 0.969 * d + w * 0.153852; e = 0.8665 * e + w * 0.3104856; f = 0.55 * f + w * 0.5329522; g = -0.7616 * g - w * 0.016898; b[i] = (a + c + d + e + f + g + w * 0.5362) * 0.16; } return b; };
  D.brown = (s, r) => { const b = make(s); let a = 0; for (let i = 0; i < b.length; i++) { a = a * 0.9985 + (r() * 2 - 1) * 0.05; b[i] = a; } return b; };
  // a sine whose pitch may move: f is a number or a function of seconds
  D.sine = (s, f, ph = 0) => { const b = make(s), F = num(f); let p = ph, w = 0; for (let i = 0; i < b.length; i++) { if ((i & 15) === 0) w = (TAU * F(i / SR)) / SR; b[i] = sin(p); p += w; } return b; };
  // a saw without the harsh fold-back an ordinary one has (band-limited steps)
  D.saw = (s, f, ph = 0) => { const b = make(s), F = num(f); let p = ph % 1, dt = 0; for (let i = 0; i < b.length; i++) { if ((i & 15) === 0) dt = F(i / SR) / SR; let v = 2 * p - 1; if (p < dt) { const t = p / dt; v -= t + t - t * t - 1; } else if (p > 1 - dt) { const t = (p - 1) / dt; v -= t * t + t + t + 1; } b[i] = v; p += dt; if (p >= 1) p -= 1; } return b; };
  // a blast wave as a microphone near it hears one: up at once, falling through zero, a shallow pull, back to rest. td: seconds above zero
  D.blast = (s, td, k = 1.1) => { const b = make(s); for (let i = 0; i < b.length; i++) { const t = i / SR / td; b[i] = (1 - t) * exp(-k * t); } b[0] = 0.5; return b; };
  // what a struck thing rings with: [[hertz, strength, seconds to fade to a third], ...], each from rest (a hit, not a switch)
  D.ring = (s, M, r, hard = 1) => {
    const b = make(s), n = b.length; for (const [f, a, t] of M) { if (f <= 0 || f > SR * 0.45) continue; const q = exp(-1 / (t * SR)), c = 2 * q * cos((TAU * f) / SR), q2 = -q * q; let y1 = 0, y2 = 0, x = sin((TAU * f) / SR) * a * (r ? 0.75 + r() * 0.5 : 1), m = min(n, floor(t * SR * 9)); for (let i = 0; i < m; i++) { const y = c * y1 + q2 * y2 + x; x = 0; y2 = y1; y1 = y; b[i] += y; } }
    const soft = floor((SR * 0.0016) / max(0.05, hard)); if (soft > 2) for (let i = 0; i < soft && i < n; i++) b[i] *= 0.5 - 0.5 * cos((PI * i) / soft); return b;
  };

  // ---- shaping
  const co = (type, f, q, g = 0) => { f = max(8, min(SR * 0.47, f)); const w = (TAU * f) / SR, c = cos(w), al = sin(w) / (2 * q), A = pow(10, g / 40); let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else { const s = 2 * sqrt(A) * al, u = type === 'ls' ? 1 : -1; b0 = A * (A + 1 - u * (A - 1) * c + s); b1 = u * 2 * A * (A - 1 - u * (A + 1) * c); b2 = A * (A + 1 - u * (A - 1) * c - s); a0 = A + 1 + u * (A - 1) * c + s; a1 = -u * 2 * (A - 1 + u * (A + 1) * c); a2 = A + 1 + u * (A - 1) * c - s; }
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]; };
  // a filter, in place. f may move (a function of seconds). type: lp hp bp pk (bell, g in dB) ls hs (shelves)
  D.filt = (b, type, f, q = 0.707, g = 0) => { const mv = typeof f === 'function' || typeof q === 'function', F = num(f), Q = num(q); let [b0, b1, b2, a1, a2] = co(type, F(0), Q(0), g), x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < b.length; i++) { if (mv && (i & 31) === 0) [b0, b1, b2, a1, a2] = co(type, F(i / SR), Q(i / SR), g); const x = b[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2 + 1e-18; x2 = x1; x1 = x; y2 = y1; y1 = y; b[i] = y; } return b; };
  for (const t of ['lp', 'hp', 'bp', 'pk', 'ls', 'hs']) D[t] = (b, f, q, g) => D.filt(b, t, f, q, g);
  // steep: the same cut twice
  D.lp4 = (b, f) => D.lp(D.lp(b, f, 0.54), f, 1.31); D.hp4 = (b, f) => D.hp(D.hp(b, f, 0.54), f, 1.31);
  // up in a seconds, then away: falls to a third every d seconds; h: held that long first
  D.env = (b, a, d, h = 0) => { const n = b.length, A = max(1, a * SR), H = A + h * SR, k = exp(-1 / (d * SR)); let g = 1; for (let i = 0; i < n; i++) { if (i < A) b[i] *= sin((i / A) * PI / 2); else if (i > H) { g *= k; b[i] *= g; } } return b; };
  // a hill: rises for part p of its length, and falls
  D.hill = (b, p = 0.5, c = 1) => { const n = b.length, m = n * p; for (let i = 0; i < n; i++) { const t = i < m ? i / m : (n - i) / (n - m); b[i] *= pow(sin(t * PI / 2), 2 * c); } return b; };
  D.gain = (b, g) => { if (typeof g === 'function') { for (let i = 0; i < b.length; i++) b[i] *= g(i / SR); } else for (let i = 0; i < b.length; i++) b[i] *= g; return b; };
  D.drive = (b, k) => { const c = 1 / tanh(k); for (let i = 0; i < b.length; i++) b[i] = tanh(b[i] * k) * c; return b; };
  // ends that don't click
  D.fade = (b, a = 0.0005, z = 0.02) => { const n = b.length, A = min(n, floor(a * SR)), E = min(n, floor(z * SR)); for (let i = 0; i < A; i++) b[i] *= i / A; for (let i = 0; i < E; i++) b[n - 1 - i] *= i / E; return b; };
  D.peak = (b) => { let m = 0; for (let i = 0; i < b.length; i++) { const v = abs(b[i]); if (v > m) m = v; } return m; };
  D.norm = (b, p = 1) => { const m = D.peak(b); return m > 1e-9 ? D.gain(b, p / m) : b; };
  // the loudest stretch of 50 ms brought to r, and the very peaks rounded under 1: full without being harsh
  D.loud = (b, r = 0.3, top = 0.97) => { const w = floor(SR * 0.05); let s = 0, m = 0; for (let i = 0; i < b.length; i++) { s += b[i] * b[i]; if (i >= w) s -= b[i - w] * b[i - w]; if (s > m) m = s; } const v = sqrt(m / min(w, b.length)); if (!(v > 1e-9)) return b; const g = r / v; for (let i = 0; i < b.length; i++) { const x = b[i] * g, a = abs(x); b[i] = a < 0.7 ? x : (x < 0 ? -1 : 1) * (0.7 + (top - 0.7) * tanh((a - 0.7) / (top - 0.7))); } return b; };
  D.add = (to, b, at = 0, g = 1) => { const o = floor(at * SR), n = min(b.length, to.length - o); for (let i = max(0, -o); i < n; i++) to[o + i] += b[i] * g; return to; };
  D.mix = (s, ...L) => { const o = make(s); for (const [b, g = 1, at = 0] of L) D.add(o, b, at, g); return o; };
  D.cut = (b, a, z) => b.slice(floor(a * SR), floor(z * SR));
  // played slower or faster
  D.rate = (b, k) => { const n = floor(b.length / k), o = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * k, j = floor(p), t = p - j, a = b[j] || 0, c = b[j + 1] || 0; o[i] = a + (c - a) * t; } return o; };
  D.echo = (b, L) => { const o = b.slice(); for (const [t, g, f] of L) { const c = f ? D.lp(b.slice(), f) : b; D.add(o, c, t, g); } return o; };

  // ---- compound things
  // many tiny sounds strewn over s seconds: f(r) makes one, n of them, at(r) where (0..1), g(t) how strong there
  D.strew = (s, n, r, f, at = (q) => q(), g = () => 1) => { const o = make(s); for (let i = 0; i < n; i++) { const t = at(r); D.add(o, f(r, t), t * s, g(t) * (0.4 + r() * 0.6)); } return o; };
  // a speck of grit: a few thousandths of a second of filtered noise
  D.grain = (r, f, q, d) => { const b = D.white(d * 6 + 0.002, r); return D.env(D.bp(b, f, q), 0.0003, d); };
  // air moving in a room or a valley after a loud sound: four bands, high ones gone first. T: seconds for the lowest to fall to a third
  D.tail = (s, r, T, bright = 1, build = 0.01) => { const o = make(s); for (const [f, g, k] of [[110, 1.5, 1], [330, 1.1, 0.72], [950, 0.62 * bright, 0.45], [2600, 0.30 * bright, 0.27], [6500, 0.12 * bright, 0.15]]) D.add(o, D.env(D.bp(D.white(s, r), f, 0.7), build * (1.6 - k), T * k), 0, g); return o; };
  // two ears that hear the same kind of air but not the same air
  D.wide = (f) => [f(1), f(2)];
  // a seamless loop of s seconds from a longer stretch b: its end is blended into its start
  D.loop = (b, s) => { const n = len(s), x = min(b.length - n, floor(SR * 1.5)), o = b.slice(0, n); for (let i = 0; i < x; i++) { const t = i / x; o[i] = b[i] * sqrt(t) + b[n + i] * sqrt(1 - t); } return o; };

  // ---- throats
  // A voice: pulses from a pair of vocal cords (not a buzzing synthesizer: each pulse differs a little from the last), breath
  // through them, and a mouth that shapes both. o: f(t) pitch, rough 0..1, fry 0..1 (cords that skip), air 0..1, open (how
  // sharply the cords shut), mouth: [[t, F1, F2, F3], ...] in hertz over the sound's length 0..1, size: of the head
  D.voice = (s, r, o) => {
    const n = len(s), src = new Float32Array(n), F = num(o.f), rough = o.rough || 0, fry = o.fry || 0, air = o.air == null ? 0.2 : o.air, open = o.open || 0.6, size = o.size || 1; let p = 1, per = 1, a = 1, alt = 1, wob = 0, skip = false;
    for (let i = 0; i < n; i++) {
      if (p >= 1) { p -= 1; wob = wob * 0.75 + (r() * 2 - 1) * 0.25; const f = max(18, F(i / SR)) * (1 + rough * (0.16 * wob + 0.05 * (r() * 2 - 1))); per = SR / f; alt = -alt; skip = r() < fry * 0.42; a = (1 - rough * 0.45 * r()) * (alt > 0 ? 1 : 1 - rough * 0.55) * (skip ? 0.18 : 1); }
      const q = p / open; src[i] = q < 1 ? a * (q < 0.66 ? 0.5 - 0.5 * cos((PI * q) / 0.66) : cos(((q - 0.66) / 0.34) * PI / 2)) : 0; p += 1 / per;
    }
    for (let i = n - 1; i > 0; i--) src[i] = (src[i] - src[i - 1]) * 14; src[0] = 0; // what leaves the lips is the change in the flow
    if (air > 0) { const w = D.hp(D.white(s, r), 500); let e = 0; for (let i = 0; i < n; i++) { e = e * 0.995 + abs(src[i]) * 0.005; src[i] = src[i] * (1 - air * 0.5) + w[i] * air * (0.10 + 1.1 * e); } }
    const M = o.mouth || [[0, 500, 1400, 2500]], at = (k) => (t) => { const u = t / s; let j = 0; while (j < M.length - 2 && u > M[j + 1][0]) j++; const A = M[j], B = M[min(j + 1, M.length - 1)], v = B[0] > A[0] ? min(1, max(0, (u - A[0]) / (B[0] - A[0]))) : 0, e = v * v * (3 - 2 * v); return (A[k] + (B[k] - A[k]) * e) / size; };
    const out = new Float32Array(n), W = o.band || [7, 9, 10], G = o.lift || [1, 0.62, 0.34]; for (let k = 0; k < 3; k++) D.add(out, D.filt(src.slice(), 'bp', at(k + 1), W[k] * 0.72), 0, G[k] * 2.4);
    D.add(out, D.filt(src.slice(), 'bp', 3600 / size, 3), 0, 0.16); D.add(out, D.lp(src.slice(), 300 / size), 0, o.chest == null ? 0.35 : o.chest); return out;
  };
  // something that sticks and slips (a door, a beam under load): little knocks, closer and further apart, through a body. f(t): knocks a second
  D.stick = (s, r, f, body, soft = 0) => { const n = len(s), e = new Float32Array(n), F = num(f); let t = 0; while (t < n - 1) { const v = F(t / SR); if (v > 0.5) e[floor(t)] = (0.5 + 0.5 * r()) * (1 - soft * r()); t += (SR / max(4, v)) * (0.82 + 0.36 * r()); } const o = new Float32Array(n); for (const [q, g, k] of body) D.add(o, D.bp(e.slice(), q, k), 0, g * k); return o; };
  // bubbles: short rising tones
  D.bubble = (r, f, d = 0.03) => { const b = D.sine(d * 5, (t) => f * (1 + 9 * t * (0.5 + r()))); return D.env(b, 0.001, d); };
})();
