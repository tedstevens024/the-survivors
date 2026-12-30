// Nothing hangs in the air, and what is solid is as big as it looks.
// 1. Blocks of land of every kind are cut into small cubes; whatever cannot be reached from the ground by touching cubes
//    floats. Leaves, papers and the like are let off; so is loose stone in cellars and tunnels.
// 2. Every breakable and loose thing: rests on what is under it, isn't buried, fills its collider, isn't inside another one
//    and doesn't stand in a doorway. Run: node tests/rest.cjs   (SEED=5, or AT=cx,cz;cx,cz for single blocks)
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  BAD  ') + m); if (!c) bad++; };
(async () => {
  const H = makeHarness({ seed: 3 }); await H.boot(); const Z = H.Z, W = Z.World, G = Z.Game, CH = W.CH; Z.Batch.on = false; G.setMode({ id: 'survival' });
  let st = 7; H.w.Math.random = () => { st = (st * 1664525 + 1013904223) >>> 0; return st / 4294967296; };
  const S = 0.075, v = new Z.M.Vector3();
  const spotsOf = (seed, n) => { const want = {}, L = []; for (let i = 0; i < 4000 && L.length < n; i++) { const a = i * 2.4 + seed, r = Math.sqrt(i) * 0.9, x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), f = W.chunkInfo(x, z), k = f.site ? 'site ' + f.site.type : (f.zone || '') + ' ' + f.biome; if (!want[k]) { want[k] = 1; L.push([x, z, k]); } } return L; };
  // ---- 1
  const floats = (cx, cz) => {
    const c = W.chunks.get(cx + ',' + cz); W.scene.updateMatrixWorld(true); const x0 = cx * CH - 24, z0 = cz * CH - 24, y0 = -30, NX = 48 / S | 0;
    const BITS = 24, cap = 1 << BITS, mask = cap - 1, K = new Float64Array(cap).fill(-1), V = new Int32Array(cap); const slot = (k) => { let h = Math.imul(k % 4294967296 | 0, 0x9E3779B1) >>> (32 - BITS); while (K[h] !== -1 && K[h] !== k) h = (h + 1) & mask; return h; };
    const par = [0], out = new Set(), info = [null], find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }, uni = (a, b) => { a = find(a); b = find(b); if (a !== b) { if (a < b) par[b] = a; else par[a] = b; } };
    const dot = (id, X, Y, Q) => { if (X < 0.1 || Q < 0.1 || X > 47.8 || Q > 47.8 || Y < 0 || Y > 119) { if (id) out.add(id); return; } const k = ((Y / S | 0) * NX + (X / S | 0)) * NX + (Q / S | 0), h = slot(k); if (K[h] === -1) { K[h] = k; V[h] = id; } else if (V[h] !== id) uni(V[h], id); };
    const tri = (id, ax, ay, az, bx, by, bz, dx, dy, dz) => {
      const lx = Math.min(ax, bx, dx), hx = Math.max(ax, bx, dx), lz = Math.min(az, bz, dz), hz = Math.max(az, bz, dz); if (hx < 0.1 || hz < 0.1 || lx > 47.8 || lz > 47.8) { if (id) out.add(id); return; }
      const la = Math.hypot(bx - ax, by - ay, bz - az), lb = Math.hypot(dx - ax, dy - ay, dz - az), lc = Math.hypot(bx - dx, by - dy, bz - dz), l = Math.max(la, lb, lc);
      if (l > 3) { if (l === la) { const x = (ax + bx) / 2, y = (ay + by) / 2, z = (az + bz) / 2; tri(id, ax, ay, az, x, y, z, dx, dy, dz); tri(id, x, y, z, bx, by, bz, dx, dy, dz); } else if (l === lb) { const x = (ax + dx) / 2, y = (ay + dy) / 2, z = (az + dz) / 2; tri(id, ax, ay, az, bx, by, bz, x, y, z); tri(id, x, y, z, bx, by, bz, dx, dy, dz); } else { const x = (dx + bx) / 2, y = (dy + by) / 2, z = (dz + bz) / 2; tri(id, ax, ay, az, x, y, z, dx, dy, dz); tri(id, ax, ay, az, bx, by, bz, x, y, z); } return; }
      const e = S * 0.8, nu = Math.max(1, Math.ceil(la / e)), nw = Math.max(1, Math.ceil(lb / e)), nc = Math.ceil(lc / e);
      for (let u = 0; u <= nu; u++) { const s = u / nu, N = Math.max(1, Math.ceil(nw * (1 - s))); for (let w = 0; w <= N; w++) { const t = w / N * (1 - s); dot(id, ax + (bx - ax) * s + (dx - ax) * t, ay + (by - ay) * s + (dy - ay) * t, az + (bz - az) * s + (dz - az) * t); } }
      for (let i = 1; i < nc; i++) { const t = i / nc; dot(id, bx + (dx - bx) * t, by + (dy - by) * t, bz + (dz - bz) * t); }
    };
    W.scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isPoints || o.isLine || o.isSprite || o.userData.batch) return; let q = o; while (q.parent) { if (q === (G.vmGroup || 0)) return; q = q.parent; }
      const g = o.geometry, p = g && g.attributes.position, mt = Array.isArray(o.material) ? o.material[0] : o.material; if (!p || !p.count || !mt || mt.visible === false || mt.isShaderMaterial) return;
      const e = o.matrixWorld.elements; if (!g.boundingSphere) g.computeBoundingSphere(); { const b = g.boundingSphere.center, R = g.boundingSphere.radius * 1.8; if (Math.abs(e[0] * b.x + e[4] * b.y + e[8] * b.z + e[12] - x0 - 24) > 24 + R || Math.abs(e[2] * b.x + e[6] * b.y + e[10] * b.z + e[14] - z0 - 24) > 24 + R) return; }
      const n = p.count, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); P[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12] - x0; P[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] - y0; P[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] - z0; }
      const gm = mt === W.M.ground, ix = g.index ? g.index.array : null, m = Math.min(ix ? ix.length : n, g.drawRange && g.drawRange.count < 1e9 ? g.drawRange.start + g.drawRange.count : 1e12), wid = new Int32Array(n), up = [], wm = new Map(), f2 = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; }, sh = new Map();
      const mat = mt.name || Object.keys(W.M).find(k => W.M[k] === mt) || (mt.color ? '#' + mt.color.getHexString() : '?');
      if (!gm) { for (let i = 0; i < n; i++) { const k = (Math.round((P[i * 3] + 100) * 500) * 131072 + Math.round((P[i * 3 + 2] + 100) * 500)) * 131072 + Math.round((P[i * 3 + 1] + 50) * 500); let w = wm.get(k); if (w === undefined) { w = up.length; up.push(w); wm.set(k, w); } wid[i] = w; } for (let i = 0; i < m; i += 3) { const a = f2(wid[ix ? ix[i] : i]), b = f2(wid[ix ? ix[i + 1] : i + 1]), d = f2(wid[ix ? ix[i + 2] : i + 2]); up[b] = a; up[f2(d)] = f2(a); } }
      for (let i = 0; i < m; i += 3) { const a = (ix ? ix[i] : i) * 3, b = (ix ? ix[i + 1] : i + 1) * 3, d = (ix ? ix[i + 2] : i + 2) * 3; let id = 0;
        if (!gm) { const r = f2(wid[a / 3]); id = sh.get(r); if (id === undefined) { id = par.length; par.push(id); info.push({ n: mat, b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }); sh.set(r, id); } const B = info[id].b; for (const w of [a, b, d]) for (let j = 0; j < 3; j++) { B[j] = Math.min(B[j], P[w + j]); B[j + 3] = Math.max(B[j + 3], P[w + j]); } }
        tri(id, P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[d], P[d + 1], P[d + 2]); }
    });
    for (const id of out) uni(id, 0);
    const nb = []; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const d of [-1, 0, 1]) if (a > 0 || (a === 0 && (b > 0 || (b === 0 && d > 0)))) nb.push((a * NX + b) * NX + d);
    for (let h = 0; h < cap; h++) if (K[h] !== -1) for (const q of nb) { const g = slot(K[h] + q); if (K[g] !== -1 && V[g] !== V[h]) uni(V[g], V[h]); }
    const cs = new Map(); for (let i = 1; i < par.length; i++) { const r = find(i); if (r === 0) continue; let q = cs.get(r); if (!q) cs.set(r, q = { b: info[i].b.slice(), n: new Set() }); for (let j = 0; j < 3; j++) { q.b[j] = Math.min(q.b[j], info[i].b[j]); q.b[j + 3] = Math.max(q.b[j + 3], info[i].b[j + 3]); } q.n.add(info[i].n); }
    const L = []; for (const q of cs.values()) { const b = q.b, x = (b[0] + b[3]) / 2 + x0, z = (b[2] + b[5]) / 2 + z0, y = b[1] + y0, big = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]); if (Math.abs(x - cx * CH) > 20.5 || Math.abs(z - cz * CH) > 20.5 || big < 0.4 || y < W.heightAt(x, z) - 1.5) continue; if (q.n.size === 1 && q.n.has('#dee6be')) continue; /* leaves off a wall */ if (Math.hypot(x, z) < 0.5 && y < 0) continue; /* your own hands, put away */ L.push(`${[...q.n].slice(0, 3).join('+')} ${(b[3] - b[0]).toFixed(1)}x${(b[4] - b[1]).toFixed(1)}x${(b[5] - b[2]).toFixed(1)} at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`); }
    void c; return L;
  };
  // ---- 2
  const inC = (q, x, z, p) => { if (q.t === 'c') return Math.hypot(x - q.x, z - q.z) < q.r + p; if (q.t === 'obb') { const dx = x - q.x, dz = z - q.z; return Math.abs(dx * q.cos - dz * q.sin) < q.hx + p && Math.abs(dx * q.sin + dz * q.cos) < q.hz + p; } return x > q.x0 - p && x < q.x1 + p && z > q.z0 - p && z < q.z1 + p; };
  const tally = { n: 0, floats: [], sunk: [], shape: [], inside: [], door: [] };
  const things = (cx, cz) => {
    const c = W.chunks.get(cx + ',' + cz), L = [], E = []; for (const d of c.destructs || []) if (!/^wall|window|roof|floor|door|glass/i.test(d.kind)) L.push([d.kind + ' ' + d.name, d.meshes, d.cols]); for (const b of c.bodies || []) L.push([b.kind, [b.mesh], [b.col]]);
    for (const [k, ms, cols] of L) {
      const P = []; for (const m of ms) m && m.traverse(o => { const p = o.geometry && o.geometry.attributes && o.geometry.attributes.position; if (!p || o.isSprite) return; for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z); } }); if (P.length < 9) continue; tally.n++;
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
      const w = `${k} at ${((x0 + x1) / 2).toFixed(1)},${y0.toFixed(1)},${((z0 + z1) / 2).toFixed(1)}`, cl = cols.filter(q => q && !q.off); for (const q of cl) q.off = true; let gap = 1e9; for (let i = 0; i < P.length; i += 3) if (P[i + 1] < y0 + Math.max(0.35, (y1 - y0) * 0.3)) gap = Math.min(gap, P[i + 1] - W.groundAt(P[i], P[i + 2], P[i + 1] < y0 + 0.2 ? y0 : P[i + 1])); for (const q of cl) q.off = false;
      if (gap > 0.1) tally.floats.push(w + ' ' + gap.toFixed(2)); if (/crate|bale|rock|wreck|dumpster/.test(k) && y1 > W.heightAt((x0 + x1) / 2, (z0 + z1) / 2) - 0.1 && W.heightAt((x0 + x1) / 2, (z0 + z1) / 2) - y0 > (y1 - y0) * 0.6 && !/furniture/.test(k)) tally.sunk.push(w);
      if (cl.length && !/tree|lamp|sign|log|wreck/i.test(k)) { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const q of cl) { const e = q.t === 'c' ? [q.x - q.r, q.x + q.r, q.z - q.r, q.z + q.r] : [q.x0, q.x1, q.z0, q.z1]; a0 = Math.min(a0, e[0]); a1 = Math.max(a1, e[1]); b0 = Math.min(b0, e[2]); b1 = Math.max(b1, e[3]); } const over = Math.max(x0 - a0, a1 - x1, z0 - b0, b1 - z1), under = Math.max(a0 - x0, x1 - a1, b0 - z0, z1 - b1), big = Math.max(x1 - x0, z1 - z0); if (over > 0.15 + big * 0.06 || under > 0.15 + big * 0.14) tally.shape.push(`${w} ${over.toFixed(2)}/${under.toFixed(2)}`); }
      E.push([w, x0, x1, y0, y1, z0, z1, cl]);
    }
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const A = E[i], B = E[j], u0 = Math.max(A[1], B[1]), u1 = Math.min(A[2], B[2]), q0 = Math.max(A[5], B[5]), q1 = Math.min(A[6], B[6]); if (u0 > u1 || q0 > q1) continue; let hit = 0; for (const a of A[7]) for (const b of B[7]) if (Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.1) for (let s = 0; s < 12; s++) for (let t = 0; t < 12; t++) { const x = u0 + (u1 - u0) * (s + 0.5) / 12, z = q0 + (q1 - q0) * (t + 0.5) / 12; if (inC(a, x, z, -0.05) && inC(b, x, z, -0.05)) hit++; } if (hit / 144 * (u1 - u0) * (q1 - q0) > 0.06) tally.inside.push(A[0] + ' + ' + B[0]); }
    for (const b of c.buildings || []) for (const d of b.doors || []) if (d.inside) { const x = (d.x + d.inside[0]) / 2, z = (d.z + d.inside[1]) / 2; for (const e of E) for (const q of e[7]) if (q.y1 > (b.base || 0) + 0.45 && q.y0 < (b.base || 0) + 1.6 && inC(q, x, z, 0.2)) { tally.door.push(e[0]); break; } }
  };
  let blocks = 0; const air = [];
  for (const seed of process.env.SEED ? [+process.env.SEED] : [5, 11]) { G.newWorld(seed, true); for (const [cx, cz, k] of process.env.AT ? process.env.AT.split(';').map(s => s.split(',').map(Number)) : spotsOf(seed, 9)) { W.stream(cx * CH, cz * CH, 9); blocks++; Z.POIs && Z.POIs.clear(); Z.NPCs && Z.NPCs.clear(); Z.Zombies.clear(); for (const s of floats(cx, cz)) air.push(`seed ${seed} ${k || ''}: ${s}`); things(cx, cz); } }
  const show = (L) => (L.length ? ': ' + L.slice(0, 12).join(' | ') : '');
  const big = air.filter(q => Math.max(...q.match(/([\d.]+)x([\d.]+)x([\d.]+) at/).slice(1).map(Number)) > 0.65); // (a brick or two balanced on the edge of a broken floor is let off)
  ok(big.length <= Math.ceil(blocks / 4.5) && air.length <= blocks / 2, `${blocks} blocks: ${air.length} parts hang in the air${show(air)}`);
  ok(tally.floats.length <= tally.n * 0.004, `${tally.n} things: ${tally.floats.length} stand on nothing${show(tally.floats)}`);
  ok(!tally.sunk.length, `${tally.sunk.length} buried${show(tally.sunk)}`);
  ok(tally.shape.length <= tally.n * 0.02, `${tally.shape.length} whose solid shape is not what you see${show(tally.shape)}`);
  ok(tally.inside.length <= tally.n * 0.004, `${tally.inside.length} inside one another${show(tally.inside)}`);
  ok(!tally.door.length, `${tally.door.length} in a doorway${show(tally.door)}`);
  ok(!H.errors.length, 'no errors' + show(H.errors)); console.log(bad ? `FAIL (${bad})` : 'PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
