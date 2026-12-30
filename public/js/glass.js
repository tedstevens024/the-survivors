// Panes of glass: shop fronts, partitions, church windows, booths, train windows. A bullet, a blow, a blast or a car sends
// the whole pane down in splinters. A few teeth stay in the frame until the wall round them goes; the rest falls, rings,
// and lies on the floor. One mesh for all splinters, the oldest used again.
(function () {
  'use strict';
  const Z = window.Z, G = Z.Glass = { count: 0, broken: 0 }, CAP = 360, V3 = Z.M.Vector3, hypot = Math.hypot; let mesh = null, next = 0; const S = [], JOBS = []; let job = null;
  const _m = new Z.M.Matrix4(), _q = new Z.M.Quaternion(), _s = new V3(), _a = new V3(), ZERO = new Z.M.Matrix4().makeScale(0, 0, 0);
  const W = () => Z.World, hash = (a, b, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function build() {
    // a long three-sided splinter, one unit each way, with its thin edge
    const P = [[-0.5, -0.5], [0.5, -0.38], [0.08, 0.5]], t = 0.5, v = [], tri = (a, b, c) => v.push(...a, ...b, ...c), f = (p, z) => [p[0], p[1], z];
    tri(f(P[0], t), f(P[1], t), f(P[2], t)); tri(f(P[2], -t), f(P[1], -t), f(P[0], -t)); for (let i = 0; i < 3; i++) { const a = P[i], b = P[(i + 1) % 3]; tri(f(a, -t), f(b, -t), f(b, t)); tri(f(a, -t), f(b, t), f(a, t)); }
    const g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.BufferAttribute(new Float32Array(v), 3)); g.setAttribute('uv', new Z.S.BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals();
    const m = W().std({ color: Z.lc ? Z.lc(0xa9c4bb) : 0xa9c4bb, roughness: 0.07, metalness: 0.0, envMapIntensity: 1.5, transparent: true, opacity: 0.5, depthWrite: false }); m.name = 'splinters';
    mesh = new Z.S.InstancedMesh(g, m, CAP); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.decor = true; mesh.name = 'splinters'; W().scene.add(mesh);
  }
  const put = (s) => { mesh.setMatrixAt(s.i, _m.compose(s.p, s.q, _s.set(s.w, s.h, 0.006))); mesh.instanceMatrix.needsUpdate = true; };
  function shard(p, q, w, h) { if (!mesh || mesh.parent !== W().scene) build(); const i = next; next = (next + 1) % CAP; mesh.count = Math.max(mesh.count, i + 1); const s = S[i] = { i, p: p.clone(), q: q.clone(), w, h, v: new V3(), r: new V3(), t: 0, lies: false, tooth: false, n: 0 }; put(s); return s; }
  const floorAt = (s) => W().groundAt(s.p.x, s.p.z, s.p.y + 0.12);
  // the pane as it stood: its middle, the way along it, its size
  function frame(c) { if (c.t === 'obb') { const a = c.hx >= c.hz, along = a ? new V3(c.cos, 0, -c.sin) : new V3(c.sin, 0, c.cos); return { x: c.x, z: c.z, along, L: 2 * Math.max(c.hx, c.hz), T: 2 * Math.min(c.hx, c.hz) }; } const X = c.x1 - c.x0, K = c.z1 - c.z0, a = X >= K; return { x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, along: new V3(a ? 1 : 0, 0, a ? 0 : 1), L: Math.max(X, K), T: Math.min(X, K) }; }
  function burst(c, at, dir, blast) {
    const f = frame(c), H = c.y1 - c.y0, n = Math.min(blast ? 26 : 34, Math.max(8, Math.round(f.L * H * 11))), side = new V3(-f.along.z, 0, f.along.x), yaw = Math.atan2(-f.along.z, f.along.x), face = new Z.M.Quaternion().setFromAxisAngle(_a.set(0, 1, 0), yaw), k0 = (c.x0 * 31 | 0) + (c.z0 * 17 | 0);
    const push = dir ? side.dot(dir) : 0, p = new V3();
    // teeth along the sill and up the sides
    const box = f.T > 0.5; if (!box) for (let e = 0; e < 3; e++) { const len = e ? H : f.L, m = Math.min(9, Math.max(2, Math.round(len / 0.24))); for (let i = 0; i < m; i++) { if (hash(k0, i, e) < 0.5) continue; const u = (i + 0.2 + hash(k0, i, e + 4) * 0.6) / m, h = 0.05 + hash(k0, i, e + 8) * 0.17, w = 0.08 + hash(k0, i, e + 12) * 0.14, roll = e === 0 ? 0 : e === 1 ? -Math.PI / 2 : Math.PI / 2, a = e === 0 ? (u - 0.5) * f.L : (e === 1 ? -1 : 1) * (f.L / 2 - h / 2), y = e === 0 ? c.y0 + h / 2 : c.y0 + u * H; const s = shard(p.set(f.x + f.along.x * a, y, f.z + f.along.z * a), _q.copy(face).multiply(new Z.M.Quaternion().setFromAxisAngle(_a.set(0, 0, 1), roll)), w, h); s.tooth = true; s.lies = true; } }
    for (let i = 0; i < n; i++) { const u = hash(k0, i, 21) - 0.5, v = hash(k0, i, 22), a = box ? hash(k0, i, 30) * 6.28 : 0, near = at ? 1 / (0.5 + hypot(f.x + f.along.x * u * f.L - at.x, c.y0 + v * H - at.y, f.z + f.along.z * u * f.L - at.z)) : 1; p.set(f.x + f.along.x * u * f.L, c.y0 + v * H, f.z + f.along.z * u * f.L); if (box) p.set(f.x + Math.cos(a) * f.T / 2, c.y0 + v * H, f.z + Math.sin(a) * f.T / 2);
      const s = shard(p, _q.copy(face).multiply(new Z.M.Quaternion().setFromAxisAngle(_a.set(0, 0, 1), hash(k0, i, 23) * 6.28)), 0.05 + hash(k0, i, 24) * 0.17, 0.08 + hash(k0, i, 25) * 0.24), go = (push < 0 ? -1 : 1) * (dir ? 0.4 + near * 1.6 * (blast ? 3 : 1) : 0.3) * (0.5 + hash(k0, i, 26)); s.v.set(side.x * go + (hash(k0, i, 27) - 0.5) * 0.8, (hash(k0, i, 28) - 0.6) * 0.9 + (blast ? 1 : 0), side.z * go + (hash(k0, i, 29) - 0.5) * 0.8); s.r.set((hash(k0, i, 31) - 0.5) * 9, (hash(k0, i, 32) - 0.5) * 5, (hash(k0, i, 33) - 0.5) * 9); s.t = -hash(k0, i, 34) * 0.06; }
    p.set(f.x, (c.y0 + c.y1) / 2, f.z); if (Z.FX && Z.FX.glassSpray) Z.FX.glassSpray(p, f.along, f.L, H, push < 0 ? side.multiplyScalar(-1) : side, blast ? 1.6 : 1); if (Z.Audio && Z.Audio.shatter) Z.Audio.shatter(p, Math.min(1.3, 0.5 + f.L * H * 0.2)); if (Z.Zombies && Z.Zombies.noise && at) Z.Zombies.noise(p, 14);
  }
  // Is there glass drawn in this pane? Then it is cut out of the block's joined shapes, the solid goes and the splinters fly.
  const isGlass = (m) => m === W().M.glass || m === W().M.pane || (m.userData && m.userData.glass) || (m.roughness != null && m.roughness <= 0.2 && (m.metalness || 0) < 0.6);
  function* pane(j) {
    const F = Z.Frac, c = j.c, e = 0.09, ab = [c.x0 - e, c.y0 - e, c.z0 - e, c.x1 + e, c.y1 + e, c.z1 + e]; let cut = 0;
    for (const o of F.near(j.chunk, ab)) { if (!isGlass(o.material) || !o.parent) continue; const D = yield* F.shellsOf(o); if (D === 1) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox.clone().applyMatrix4(o.matrixWorld), x = (b.min.x + b.max.x) / 2, y = (b.min.y + b.max.y) / 2, z = (b.min.z + b.max.z) / 2; if (x > ab[0] && x < ab[3] && y > ab[1] && y < ab[4] && z > ab[2] && z < ab[5]) { o.visible = false; if (Z.Batch) Z.Batch.wake(o); cut++; } continue; }
      const B = D.box; for (let k = 0, i = 0; k < D.n; k++, i += 6) { if (D.dead[k]) continue; const x = (B[i] + B[i + 3]) / 2, y = (B[i + 1] + B[i + 4]) / 2, z = (B[i + 2] + B[i + 5]) / 2; if (x < ab[0] || x > ab[3] || y < ab[1] || y > ab[4] || z < ab[2] || z > ab[5]) continue; if (Z.Batch && Z.Batch.drop) Z.Batch.drop(o, D.tris.slice(D.at[k], D.at[k + 1])); D.dead[k] = 1; cut++; } }
    if (!cut) { c.tough = true; return; } if (c.off || !c._keys) return; W().removeCol(c); if (Z.Wounds) Z.Wounds.pane(j.chunk, c); const L = j.chunk.cols, i = L ? L.indexOf(c) : -1; if (i >= 0) L.splice(i, 1); G.broken++; if (!j.quiet) burst(c, j.at, j.dir, j.blast);
  }
  // a pane has been struck; true when it is one that breaks
  G.hit = (c, at, dir, o = {}) => {
    if (!c || c.mat !== 'glass' || c.tough || c.off || !c._keys || c.destruct || c.vehicle || c.body || c.struct || !Z.Frac) return false; if (c.t === 'c') { c.x0 = c.x - c.r; c.x1 = c.x + c.r; c.z0 = c.z - c.r; c.z1 = c.z + c.r; } if (JOBS.some(j => j.c === c) || (job && job.j.c === c)) return true;
    const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2; let k = W().chunkAt(x, z); if (!k || !k.cols || !k.cols.includes(c)) { k = null; for (const q of W().chunks.values()) if (q.cols && q.cols.includes(c)) { k = q; break; } } if (!k) return false; JOBS.push({ c, chunk: k, at: at && at.clone(), dir: dir && dir.clone(), blast: !!o.blast, quiet: !!o.quiet, key: k.key }); return true;
  };
  // the wall round them is gone: the teeth fall too
  G.loosen = (x, y, z, r, gone) => { for (const s of S) if (s && s.tooth && hypot(s.p.x - x, s.p.y - y, s.p.z - z) < r && (!gone || gone(s.p.x, s.p.y, s.p.z))) { s.tooth = false; s.lies = false; s.t = 0; s.r.set(2, 0, 3); } };
  G.update = (dt) => {
    const t0 = performance.now(); let n = 0; while ((job || JOBS.length) && performance.now() - t0 < 3 && n++ < 4000) { if (!job) { const j = JOBS.shift(); if (W().chunks.get(j.key) !== j.chunk) continue; job = pane(j); job.j = j; } if (job.next().done) job = null; }
    for (const s of S) { if (!s || s.lies) continue; s.t += dt; if (s.t < 0) continue; s.v.y -= 9.81 * dt; s.v.multiplyScalar(1 - 0.25 * dt); s.p.addScaledVector(s.v, dt); const w = s.r.length(); if (w > 0.01) s.q.premultiply(_q.setFromAxisAngle(_a.copy(s.r).multiplyScalar(1 / w), w * dt)); if (s.n % 3 === 0 || s.v.y * dt < -0.05) s.g = floorAt(s); s.n++;
      if (s.p.y < s.g + 0.012) { s.p.y = s.g + 0.008; if (s.v.y < -1.6 && !s.hop) { s.hop = 1; if (s.i % 6 === 0 && Z.Audio && Z.Audio.clink) Z.Audio.clink(s.p, 'glass', 0.35); s.v.set(s.v.x * 0.45, -s.v.y * 0.16, s.v.z * 0.45); } else { s.lies = true; s.q.setFromAxisAngle(_a.set(1, 0, 0), -Math.PI / 2); s.q.premultiply(_q.setFromAxisAngle(_a.set(0, 1, 0), hash(s.i, s.n) * 6.28)); s.p.y = s.g + 0.004 + (s.i % 5) * 0.001; } } else if (s.t > 8) s.lies = true; put(s); }
  };
  G.unloadChunk = (c) => { const h = W().CH / 2; for (let i = 0; i < S.length; i++) if (S[i] && Math.abs(S[i].p.x - c.cx * W().CH) <= h && Math.abs(S[i].p.z - c.cz * W().CH) <= h) { S[i] = null; mesh.setMatrixAt(i, ZERO); mesh.instanceMatrix.needsUpdate = true; } };
  G.clear = () => { JOBS.length = 0; job = null; S.length = 0; next = 0; if (mesh) { mesh.count = 0; } };
  Object.defineProperty(G, 'list', { get: () => S.filter(Boolean) });
})();
