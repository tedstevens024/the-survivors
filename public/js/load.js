// What stands, stands because something carries it. Every wall of a house carries the floors, roofs and walls above it down
// to the ground. When some of a wall is gone, what it carried leans on what is left beside it. A part that carries too much
// cracks, sheds dust and leans, and after a while gives way; then its load moves on to the next. So a house comes down from
// where it was hit, as far as it must, and a house that lost little stays. Worked out only when something has broken.
(() => {
  'use strict';
  const Z = window.Z, V3 = Z.M.Vector3, L = (Z.Load = { on: true, busy: new Map(), stats: { ms: 0, failed: 0 } }), { max, min, abs, hypot, round, floor, sin, cos } = Math, F = Z.Frac, clamp = Z.clamp;
  const hash = (a, b, c = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663) ^ (c * 83492791), 0x5bd1e995); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
  const STRIP = 0.45, G = 9.81, LIVE = 900, REACH = 4.6; // a metre of floor also carries furniture and people (N a square metre)
  // how much a square metre of it stands before it is crushed, in newtons; far less than a laboratory says, for old walls
  const HOLDS = { brick: 0.62e6, concrete: 1.15e6, wood: 0.42e6, plaster: 0.10e6 }, SPARE = 2.1; // whole, no wall of any house carries more than one part in 2.1 of what it could

  function build(b) { // the house as strips of wall that carry, once
    const W = [], fl = []; for (const d of b.destructWalls) { if (d.lift || d.wasBit) continue; if (d.kind === 'roof') { const c = d.cols[0] || (d.frac && d.frac.col0); fl.push(c && c.t === 'f' ? { d, y: c.y } : { d, y: d.y + 0.15, cap: true }); continue; } const weak = !d.loadBearing; if (weak && d.kind !== 'wallInterior') continue; const K = max(1, round(d.w / STRIP)), c = cos(d.yaw || 0), s = sin(d.yaw || 0), w = { d, K, y0: d.y, y1: d.y + d.h, S: [], weak }; for (let i = 0; i < K; i++) { const u = ((i + 0.5) / K - 0.5) * d.w; w.S.push({ w, i, x: d.x + u * c, z: d.z - u * s, load: 0, cap: 0, cap0: 0, u: 0, load0: 0 }); } W.push(w); }
    W.sort((p, q) => q.y1 - p.y1); fl.sort((p, q) => q.y - p.y); const lv = new Map(), at = (y) => { for (const [k, v] of lv) if (abs(k - y) < 0.55) return v; const v = { y, S: [] }; lv.set(y, v); return v; }; for (const w of W) at(w.y1).S.push(...w.S); const H = { b, W, fl, lv: [...lv.values()], base: 1 }; for (const w of W) w.base = 1;
    // a strip of wall over a window or a door stands on no floor: the walls beside the opening carry it
    const gr = Z.World.heightAt, has = (y) => H.lv.some(v => abs(v.y - y) < 0.6); for (const w of W) if (!w.weak && !has(w.y0) && w.y0 > gr(w.d.x, w.d.z) + 0.9) { w.side = []; for (const o of W) if (!o.weak && o !== w && o.y0 < w.y0 - 0.4 && o.y1 > w.y0 + 0.1 && hypot(o.d.x - w.d.x, o.d.z - w.d.z) < (o.d.w + w.d.w) / 2 + 1.2) w.side.push(...o.S); }
    run(H, true); // whole: from this comes how strong its walls must have been built
    for (const w of W) { let top = 0; for (const s of w.S) { s.load0 = s.load; if (s.cap0 > 0) top = max(top, s.load / s.cap0); } w.base = max(1, top * SPARE); H.base = max(H.base, w.base); } return H;
  }
  const kindOf = (d) => (d.frac ? d.frac.kind : d.kind === 'wallBrick' ? 'brick' : d.kind === 'wallConcrete' ? 'concrete' : d.kind === 'wallInterior' ? 'plaster' : 'wood'), thick = (d) => (d.frac ? d.frac.T : max(0.12, min(d.d || 0.2, d.w || 0.2)));
  // how much of each strip still stands: the thinnest row of it counts, and a lone pillar carries less than a wall
  function strength(H, w) {
    const d = w.d, fr = d.frac, T = thick(d), each = d.w / w.K, full = (HOLDS[kindOf(d)] || 0.4e6) * T * each; if (!d.alive) { for (const s of w.S) { s.cap = 0; s.cap0 = full; } return; } if (!fr || fr.left === fr.n) { for (const s of w.S) { s.cap0 = full; s.cap = full * w.base; } return; }
    const rows = max(3, round(fr.H / 0.3)), f = w.S.map((s) => { let least = 1; for (let r = 0; r < rows; r++) { let n = 0; for (let k = 0; k < 3; k++) { const U = (s.i + (k + 0.5) / 3) * each, c = fr.pat.at(fr.ax === 'z' ? fr.L - U : U, (r + 0.5) / rows * fr.H); if (c >= 0 && !fr.gone[c]) n += 0.45 + 0.55 * clamp(fr.hp[c] / (fr.hp0 ? fr.hp0[c] : 1e-9), 0, 1); } least = min(least, n / 3); } return least; });
    for (let i = 0; i < w.K;) { if (f[i] < 0.12) { w.S[i].cap = 0; w.S[i].cap0 = full; i++; continue; } let j = i; while (j < w.K && f[j] >= 0.12) j++; const wide = (j - i) * each, slim = i === 0 && j === w.K ? 1 : clamp(0.25 + wide / 1.5, 0.3, 1); for (let k = i; k < j; k++) { w.S[k].cap0 = full; w.S[k].cap = full * w.base * f[k] * slim; } i = j; }
  }
  // `N` newtons at x, z on that level: onto what stands right there, or shared by what stands nearest
  const SPAN = { brick: 2.6, concrete: 4.4, wood: 3.6, plaster: 1.6 }; // how far a wall can reach over a hole below it before it cracks down
  const near = []; function put(lv, x, z, N, wide, weak, only) {
    near.length = 0; let sum = 0, best = null, bd = 1e9; for (const s of lv.S) { if (!(s.cap > 0) || s.w.weak !== !!weak) continue; const d = hypot(s.x - x, s.z - z); if (d < bd) { bd = d; best = s; } if (d < REACH) near.push(s, d); } if (!weak && !only && bd > 3.2) return put(lv, x, z, N, wide, true) ? put(lv, x, z, N, wide, false, true) : 0; if (!best || (weak && bd > 2)) return N; /* (a partition only carries what no real wall can reach) */ if (!wide && bd < 0.3) { best.load += N; return 0; } if (!near.length) return N; if (wide && bd > 1.8) N *= 1 + ((bd - 1.8) / 1.7) ** 2; /* what hangs far out pries at the wall that holds it */
    L._far = bd; const lim = bd + 1.5; for (let i = 0; i < near.length; i += 2) if (near[i + 1] < lim) sum += 1 / (near[i + 1] + 0.35) ** 2; for (let i = 0; i < near.length; i += 2) if (near[i + 1] < lim) near[i].load += N / (near[i + 1] + 0.35) ** 2 / sum; return 0;
  }
  // a wall is one piece: where one part of it carries too much, the parts beside it take some over, as far as nothing is broken between them
  function share(w) {
    const S = w.S; let hot = false; for (const s of S) if (s.cap > 0 && s.load > s.cap * 0.7) { hot = true; break; } if (!hot || S.length < 2) return;
    for (let k = 0; k < 8; k++) for (let e = 0; e < S.length - 1; e++) { const i = k & 1 ? S.length - 2 - e : e, a = S[i], b = S[i + 1]; if (!(a.cap > 0 && b.cap > 0)) continue; const u = (a.load + b.load) / (a.cap + b.cap), d = (a.load - u * a.cap) * 0.5; if (max(a.load / a.cap, b.load / b.cap) < 0.7) continue; a.load -= d; b.load += d; }
  }
  function run(H, whole) {
    for (const w of H.W) { for (const s of w.S) s.load = s.hang = 0; strength(H, w); } const lvOf = (y) => { let b = null, bd = 0.6; for (const v of H.lv) { const d = abs(v.y - y); if (d < bd) { bd = d; b = v; } } return b; };
    const ev = []; for (const f of H.fl) if (f.d.alive) ev.push([f.y, 0, f]); for (const w of H.W) ev.push([w.y1 - (w.side ? 0.03 : 0.05), 1, w]); ev.sort((p, q) => q[0] - p[0]); // from the top down
    for (const [y, t, o] of ev) if (t === 0) { const d = o.d, fr = d.frac, lv = lvOf(y); if (!lv) continue; const dens = d.mat === 'stone' ? 2300 : 650, w = d.w || 3, l = d.d || 3; if (fr) { const kg = fr.T * dens * G + LIVE; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { const c = fr.pat.cells[i], p = F.where(fr, c.u, c.v); put(lv, p.x, p.z, c.area * kg, true); } } else { const n = max(2, round(w / 1.1)), m = max(2, round(l / 1.1)), c = cos(d.yaw || 0), s = sin(d.yaw || 0), N = w * l / n / m * (o.cap ? (d.mat === 'stone' ? 0.2 : 0.14) * dens * G + LIVE * 0.4 : 0.18 * dens * G + LIVE); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = ((i + 0.5) / n - 0.5) * w, e = ((j + 0.5) / m - 0.5) * l; put(lv, d.x + a * c + e * s, d.z - a * s + e * c, N, true); } } }
      else { if (!whole) share(o); const w = o, kg = w.d.h * thick(w.d) * (w.d.w / w.K) * (F.STUFF[kindOf(w.d)] || { dens: 1 }).dens * 1000 * G, lv = lvOf(w.y0); for (const s of w.S) if (s.cap > 0) { s.load += kg; if (w.side) { let b = null, bd = 1e9; for (const o of w.side) if (o.cap > 0) { const l = hypot(o.x - s.x, o.z - s.z); if (l < bd) { bd = l; b = o; } } if (b) b.load += s.load; s.hang = b ? (bd > 0.6 ? min(2.2, (bd / (SPAN[kindOf(w.d)] || 3)) ** 1.4) : 0) : 2.2; } else if (lv && lv.y < w.y1 - 0.6) { L._far = 0; const lost = put(lv, s.x, s.z, s.load, false); s.hang = lost ? 2.2 : w.weak ? 0 : L._far > 0.6 ? min(2.2, (L._far / (SPAN[kindOf(w.d)] || 3)) ** 1.4) : 0; } } }
    for (const w of H.W) for (const s of w.S) { if (whole) s.hang0 = s.hang; s.u = s.cap > 0 ? max(s.load / s.cap, s.hang > (s.hang0 || 0) + 0.15 ? s.hang : 0) : 0; }
  }

  const HOUSE = new WeakMap(); L.house = (b) => { let H = HOUSE.get(b); if (!H) HOUSE.set(b, H = build(b)); return H; };
  // something of this house has broken
  L.touch = (b) => { if (!L.on || !b || !b.destructWalls || b.destructWalls.length < 3) return; if (!HOUSE.has(b)) return; const q = L.busy.get(b); if (q) q.t = q.t > 0 ? min(q.t, 0.06) : 0.06; /* (worked out already: once more) */ else L.busy.set(b, { b, H: HOUSE.get(b), t: 0.06, W: new Map(), calm: 0, down: 0, at: null }); };
  L.before = (b) => { if (L.on && b && b.destructWalls && !HOUSE.has(b) && b.destructWalls.length >= 3 && b.destructWalls.some(d => d.loadBearing)) { const t0 = performance.now(); HOUSE.set(b, build(b)); L.whole = true; for (const d of b.destructWalls) if (d.kind === 'roof' && d.alive) { if (F.prepare(d)) F.unheld(d); else d.on0 = F.capOn(d); } L.whole = false; L.stats.first = performance.now() - t0; } }; // while it is still whole (and how far each floor reaches from what carries it)
  // a wall that is about to go, strip by strip
  function strain(q, w, dt) {
    let m = 0, k = 0; for (const s of w.S) if (s.u > m) { m = s.u; k = s.i; } let st = q.W.get(w); if (m < 0.5 || !w.d.alive) { if (st && !st.go) q.W.delete(w); return; } if (!st) q.W.set(w, st = { w, t: 0, go: 0, snd: 0, lean: 0, n: hash(round(w.d.x * 7), round(w.d.z * 7), 5) }); const d = w.d, over = m; st.u = m; st.t += dt; st.snd -= dt;
    const fr = F.prepare(d); if (!fr) { if (over > 1 && (st.go += dt * min(5, over)) > 0.5) { L.stats.failed++; q.t = 0.05; Z.Destruct.damage(d, 99999, null, null, { cascade: true }); } return; } const e = d.w / w.K; if (!fr.strain || fr.strain.length !== fr.n) fr.strain = new Float32Array(fr.n); let more = false; for (let i = 0; i < fr.n; i++) if (!fr.gone[i]) { const c = fr.pat.cells[i], s = w.S[clamp(floor((fr.ax === 'z' ? fr.L - c.u : c.u) / e), 0, w.K - 1)], v = clamp((s.u - 0.45) * 1.3, 0, 1); if (v > fr.strain[i] + 0.12) { fr.strain[i] = v; more = true; } } if (more) F.crackle(fr);
    if (st.snd <= 0) { st.snd = (0.35 + hash(round(st.t * 97), k, 3) * 1.4) / max(0.6, over); const s = w.S[k], p = new V3(s.x, d.y + d.h * (0.35 + hash(round(st.t * 31), k) * 0.6), s.z); if (Z.Audio && Z.Audio.crack) Z.Audio.crack(p, kindOf(d) === 'wood' ? 'wood' : 'stone', clamp(0.35 + over * 0.4, 0.3, 1.2)); if (Z.FX && Z.FX.trickle) Z.FX.trickle(p, fr.kind, clamp(over * 1.4, 0.6, 3)); }
    if (over > 0.8 && fr.meshes) { const want = clamp((over - 0.8) * 0.05, 0, 0.028) * (st.n < 0.5 ? -1 : 1); st.lean += (want - st.lean) * min(1, dt * 1.5); F.lean(fr, st.lean); }
    if (over > 1) { st.go += dt * clamp((over - 0.9) * 1.6, 0.25, 5); if (st.go > 0.55 + st.n * 0.7) { st.go = 0; const S = w.S.filter(s => s.u > max(0.9, over * 0.7)).map(s => s.i); L.stats.failed++; q.down++; if (!q.at) q.at = new V3(d.x, d.y, d.z); F.crush(d, S, w.K, st.lean < 0 ? -1 : 1, min(2.5, over), w.S[k].hang >= over); q.t = 0.05; } } else st.go = max(0, st.go - dt * 0.3);
  }
  L.update = (dt) => {
    if (!L.busy.size) return; const t0 = performance.now(); for (const [b, q] of L.busy) {
      if (q.t > 0 && (q.t -= dt) <= 0) { run(q.H); q.calm = 0; let any = false; for (const w of q.H.W) if (w.d.alive && w.S.some(s => s.u > 0.5)) { any = true; if (!q.W.has(w)) q.W.set(w, { w, t: 0, go: 0, snd: 0, lean: 0, n: hash(round(w.d.x * 7), round(w.d.z * 7), 5) }); } void any; }
      for (const w of [...q.W.keys()]) strain(q, w, dt); if (q.down > 2 && !q.said) { q.said = true; const p = q.at, up = b.destructWalls.filter(d => d.alive).length; if (up > 10) { Z.Audio && Z.Audio.rumble && Z.Audio.rumble(p, clamp(up / 40, 0.5, 1.6), 2.5 + up / 25); Z.Zombies && Z.Zombies.notifySound && Z.Zombies.notifySound(p, 54, 1.25); } }
      q.calm += dt; if (q.calm > 12 && ![...q.W.values()].some(s => s.u > 1)) L.busy.delete(b); if (performance.now() - t0 > 4) break; }
    L.stats.ms = performance.now() - t0;
  };
  L.clear = () => { L.busy.clear(); }; L.run = run;
})();
