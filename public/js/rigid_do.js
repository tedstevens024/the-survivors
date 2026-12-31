// The orders debris.js gives, carried out on the rigid bodies: the same in the worker and in the page.
(function (root) {
  'use strict';
  root.rigidDo = (S) => {
    const stat = new Map(), J = []; // what stands still, by its number
    const O = {
      add: (o) => S.add(o), rem: (i) => S.remove(i), still: (id, d) => { if (!stat.has(id)) { stat.set(id, 1); S.block('s' + id, d); } }, unstill: (id, stir) => { if (stat.delete(id)) { if (stir) S.block('s' + id, []); else S.unblock('s' + id); if (stir) S.unblock('s' + id); } },
      land: (x, z, h) => S.land(x, z, h), unland: (x, z) => S.unland(x, z), push: (...a) => S.push(...a), stir: (...a) => S.stirBox(...a), join: (o) => S.join(o), wake: (i) => S.wake(i), set: (i, ...n) => { if (!S.on[i]) return; S.wake(i); for (let k = 0; k < 3; k++) { S.v[k][i] = n[k]; S.w[k][i] = n[k + 3]; } }, at: (i, x, y, z) => { S.p[0][i] = x; S.p[1][i] = y; S.p[2][i] = z; },
      blast: (x, y, z, r, p) => { for (const i of S.list) { const dx = S.p[0][i] - x, dy = S.p[1][i] + 0.25 - y, dz = S.p[2][i] - z, l = Math.hypot(dx, dy, dz) || 0.1; if (l > r) continue; const [a, b, c] = [S.half[0][i], S.half[1][i], S.half[2][i]], area = 4 * Math.max(a * b, b * c, a * c), k = p * area * (1 - l / r) * (1 - l / r); const j = Math.min(k, 16 / S.im[i]); S.push(i, dx / l * j, dy / l * j + j * 0.25, dz / l * j, S.p[0][i] + (b - c) * 0.3, S.p[1][i] + a * 0.2, S.p[2][i] + (a - b) * 0.3); } },
      clear: () => { S.clear(); stat.clear(); J.length = 0; },
    };
    // m: { n: number, dt, do: [[order, ...what]], act: people and cars }; gives { n, at: 14 numbers a piece, hits, slept, torn, ms }
    return (m) => {
      for (const q of m.do) O[q[0]](...q.slice(1)); if (!m.dt) return null; const w = S.w, v = S.v, p = S.p, r = S.q, hits = [], slept = [], torn = []; let ms = 0; const n = m.dt > 0.024 ? 2 : 1, h = Math.min(0.034, m.dt) / n;
      for (let k = 0; k < n; k++) { if (m.act) S.actors(m.act, m.act.length / 12); if (!S.step(h)) continue; ms += S.ms; for (const e of S.events) hits.push(e); for (const i of S.slept) slept.push(i); for (const t of S.torn) torn.push(t); }
      const L = []; for (const i of S.list) if (S.awake[i]) L.push(i); for (const i of slept) if (S.on[i] && !S.awake[i]) L.push(i); const at = new Float32Array(L.length * 14); L.forEach((i, k) => { const o = k * 14; at[o] = i; at[o + 1] = p[0][i]; at[o + 2] = p[1][i]; at[o + 3] = p[2][i]; at[o + 4] = r[0][i]; at[o + 5] = r[1][i]; at[o + 6] = r[2][i]; at[o + 7] = r[3][i]; at[o + 8] = v[0][i]; at[o + 9] = v[1][i]; at[o + 10] = v[2][i]; at[o + 11] = w[0][i]; at[o + 12] = w[1][i]; at[o + 13] = w[2][i]; });
      return { n: m.n, at, hits, slept: slept.filter(i => S.on[i] && !S.awake[i]), torn, ms, live: L.length - 0, still: stat.size };
    };
  };
})(typeof self !== 'undefined' ? self : globalThis);
