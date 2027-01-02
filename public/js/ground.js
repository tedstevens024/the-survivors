// What is under a foot, exactly (the owner, 2027-01-01: steps must sound and stand right on every surface and every change
// of level). While a block is built, every flat top in it that somebody could stand on (floorboards, tiles, rugs, stair
// treads, paving, road) is written down with what it is made of. Ask Z.Ground.at(x, z, y) and it says how high the top you
// SEE is there and what it is, which is what feet, footsteps, dropped magazines and spent cases go by.
(() => {
  'use strict';
  const Z = window.Z, GD = (Z.Ground = {}), { abs, min, max, floor, hypot } = Math, W = () => Z.World;
  // ---- what each material of the world is to walk on
  const WALK = { asphalt: 'asphalt', sidewalk: 'concrete', concrete: 'concrete', brick: 'stone', rock: 'stone', gravel: 'gravel', tile: 'tile', metro: 'tile', terrazzo: 'tile', carpet: 'carpet', fabric: 'carpet', fabricB: 'carpet', rag: 'carpet', rubber: 'lino', soil: 'dirt', hay: 'hay', moss: 'grass', ground: 'dirt', plaster: 'concrete', ceiling: 'concrete', debris: 'rubble', glass: 'glass', pane: 'glass', roof: 'metal', crack: '', wear: '', ivy: '', puddle: '', lampGlass: '', lampOff: '', ember: '', tubeGlass: '', paint: '' }, // ('': only lies on something else)
    METAL = /^(steel|iron|rust|dumpster|barrel|truck|cars|paints|paintArmy|carTrim|pole|signal)/, MAP = [[/lino/, 'lino'], [/weave|rug|carpet/, 'carpet'], [/terrazzo|tile|metro/, 'tile'], [/wood|floor|plank|parquet/, 'wood'], [/asphalt/, 'asphalt'], [/concrete|paint|plaster/, 'concrete'], [/steel|metal|rust|iron/, 'metal']];
  let NAMES = null, count = -1;
  const names = () => { const M = W().M || {}, k = Object.keys(M); if (NAMES && count === k.length) return NAMES; count = k.length; NAMES = new Map(); for (const n of k) { const m = M[n], w = WALK[n.replace(/\d+$/, '')] || (METAL.test(n) ? 'metal' : null); for (const q of Array.isArray(m) ? m : [m]) if (q && q.uuid && !NAMES.has(q.uuid)) NAMES.set(q.uuid, w == null ? 'wood' : w); } return NAMES; };
  // a maker of materials can say so itself (mat._walk); otherwise its name in the world's list tells
  GD.nameOf = (mat) => { if (!mat) return null; if (mat._walk) return mat._walk; const n = names().get(mat.uuid); if (n != null) return n; if (mat.metalness > 0.5) return 'metal'; return null; };
  GD.fromMap = (map) => { for (const [re, w] of MAP) if (re.test(map)) return w; return null; };

  // ---- writing the flat tops down. One is 9 numbers: middle x, top y, middle z, half sizes along and across, which way it
  // lies (x and z of its long axis), what it is, and whether y is a height above the land
  const KINDS = ['wood', 'concrete', 'asphalt', 'stone', 'tile', 'lino', 'carpet', 'metal', 'gravel', 'dirt', 'grass', 'hay', 'glass', 'rubble', 'snow', 'mud', 'leaves', 'water'], ID = new Map(KINDS.map((k, i) => [k, i])), STEP = 9;
  GD.KINDS = KINDS;
  const one = (o, e, out) => {
    const u = o.geometry && o.geometry.userData; if (!u) return; const b = u.box, r = u.strip; if (!b && !r) return;
    const n = GD.nameOf(o.material); if (n === '') return; const id = n ? ID.get(n) : -1; if (id === undefined) return;
    if (r) { if (n === 'wood' && o.material !== W().M.wood) return; /* a painted line on the road */ out.push(r[0] + e[12], r[6], r[1] + e[14], r[2], r[3], r[4], r[5], id, 1); return; }
    const sx = hypot(e[0], e[1], e[2]), sy = hypot(e[4], e[5], e[6]), sz = hypot(e[8], e[9], e[10]); if (abs(e[5]) < 0.9985 * sy) return; const w = b[0] * sx, d = b[2] * sz; if (min(w, d) < 0.17 || max(w, d) < 0.42) return;
    out.push(e[12], e[13] + b[1] * sy / 2, e[14], w / 2, d / 2, e[0] / sx, e[2] / sx, id, 0);
  };
  // the shapes of a group that is about to become one: kept on the group, in its own space
  GD.keep = (g, kids) => { const out = g.userData.flats || []; for (const o of kids) one(o, o.matrix.elements, out); if (out.length) g.userData.flats = out; };
  GD.move = (F, e, out) => { // a group's list, turned and put where the group stands
    const sy = hypot(e[4], e[5], e[6]) || 1; if (abs(e[5]) < 0.9985 * sy) return; const s = hypot(e[0], e[1], e[2]) || 1, ux = e[0] / s, uz = e[2] / s;
    for (let i = 0; i < F.length; i += STEP) { const x = F[i], z = F[i + 2], ax = F[i + 5], az = F[i + 6], rel = F[i + 8]; out.push(e[0] * x + e[8] * z + e[12], rel ? F[i + 1] : e[5] * F[i + 1] + e[13], e[2] * x + e[10] * z + e[14], F[i + 3] * s, F[i + 4] * s, ax * ux - az * uz, ax * uz + az * ux, F[i + 7], rel); }
  };
  const _m = Z.M && new Z.M.Matrix4();
  GD.gather = (o, inv, out) => { const F = o.userData.flats; if (o.isMesh) one(o, _m.multiplyMatrices(inv, o.matrixWorld).elements, out); if (F) GD.move(F, _m.multiplyMatrices(inv, o.matrixWorld).elements, out); };
  GD.store = (c, out) => { if (!out.length) return; const x = c.group.position.x, z = c.group.position.z, y = c.group.position.y; for (let i = 0; i < out.length; i += STEP) { out[i] += x; out[i + 2] += z; if (!out[i + 8]) out[i + 1] += y; } const f = new Float32Array(out); c.flats = c.flats ? cat(c.flats, f) : f; c.flatGrid = null; };
  const cat = (a, b) => { const r = new Float32Array(a.length + b.length); r.set(a); r.set(b, a.length); return r; };

  // ---- asking. The squares of a block are only sorted into a grid once somebody walks there
  const CELL = 2, gridOf = (c) => {
    if (c.flatGrid) return c.flatGrid; const G = (c.flatGrid = new Map()), F = c.flats, H = W().CH / 2 + 2, ox = c.ox, oz = c.oz;
    for (let i = 0; i < F.length; i += STEP) { const ax = abs(F[i + 5]), az = abs(F[i + 6]), rx = F[i + 3] * ax + F[i + 4] * az, rz = F[i + 3] * az + F[i + 4] * ax, x0 = floor(max(F[i] - rx, ox - H) / CELL), x1 = floor(min(F[i] + rx, ox + H) / CELL), z0 = floor(max(F[i + 2] - rz, oz - H) / CELL), z1 = floor(min(F[i + 2] + rz, oz + H) / CELL); for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) { const k = a * 4096 + b; let g = G.get(k); if (!g) G.set(k, (g = [])); g.push(i); } }
    return G;
  };
  const hit = { top: 0, id: -1 };
  // the highest drawn top between lo and hi at this spot
  function topAt(x, z, lo, hi, land) {
    const w = W(), c = w.chunkAt(x, z); hit.id = -2; if (!c || !c.flats) return false; const g = gridOf(c).get(floor(x / CELL) * 4096 + floor(z / CELL)); if (!g) return false; const F = c.flats; let best = -1e9;
    for (const i of g) { const t = F[i + 8] ? land + F[i + 1] : F[i + 1]; if (t < lo || t > hi || t <= best) continue; const dx = x - F[i], dz = z - F[i + 2]; if (abs(dx * F[i + 5] + dz * F[i + 6]) > F[i + 3] || abs(dz * F[i + 5] - dx * F[i + 6]) > F[i + 4]) continue; best = t; hit.top = t; hit.id = F[i + 7]; }
    return best > -1e9;
  }
  GD.topAt = (x, z, lo, hi) => (topAt(x, z, lo, hi, W().heightAt(x, z)) ? { y: hit.top, mat: KINDS[hit.id] || null } : null);

  // bare land: grass, fallen leaves, earth, moss, by the same map the ground is painted from (turf.js)
  const D = [0, 0, 0, 0], SOLID = { stone: 'stone', wood: 'wood', metal: 'metal', concrete: 'concrete', brick: 'stone', plaster: 'concrete', tile: 'tile', hay: 'hay', cloth: 'carpet', carpet: 'carpet', dirt: 'dirt', gravel: 'gravel', glass: 'glass', rock: 'stone', rubber: 'lino', grass: 'grass', asphalt: 'asphalt' };
  GD.land = (x, z, rain = 0) => {
    const w = W(), th = w.theme; if (th && th.snow > 0.5) return 'snow'; if (w.slopeRock && w.slopeRock(x, z)) return 'stone';
    if (Z.Turf && Z.Turf.cellAt && Z.Turf.cellAt(x, z, D, 0)) { const a = 0.42 + D[1] * 0.75, b = D[2] * 1.25, c = D[3] * 1.2; if (b > a && b > c) return rain > 0.4 ? 'dirt' : 'leaves'; if (c > a) return rain > 0.3 ? 'mud' : 'dirt'; }
    return 'grass';
  };
  const out = { y: 0, g: 0, mat: 'grass', col: null };
  // y: where the feet are now. up: how far above them a step may reach
  GD.at = (x, z, y, rain = 0, up = 0) => {
    const w = W(), g = w.groundAt(x, z, y + up), c = w.gcol, U = Z.Under && Z.Under.count ? Z.Under.at(x, z, y) : null, land = w.heightAt(x, z); out.g = out.y = g; out.col = c; let m = null;
    if (c && c.rubble) { out.mat = 'rubble'; return out; }
    if (c && c.struct) { const s = c.struct; out.mat = s.tier >= 3 ? 'metal' : s.tier >= 1 ? 'stone' : 'wood'; return out; }
    const ramp = c && c.t === 'r', found = topAt(x, z, g - (ramp ? 0.24 : 0.07), g + (ramp ? 0.24 : c ? 0.09 : 0.17), land);
    if (found) { out.y = hit.top; m = KINDS[hit.id] || null; }
    if (!m) m = c ? c.walk || SOLID[c.mat] || 'concrete' : U ? 'concrete' : null;
    if (!m) m = GD.land(x, z, rain); else if (w.theme && w.theme.snow > 0.5 && !c && !U) m = 'snow';
    out.mat = m; return out;
  };
  // how far up or down a foot may look for something to stand on
  GD.foot = (x, z, py) => { const r = GD.at(x, z, py, 0, 0.08); return r.y; };
})();
