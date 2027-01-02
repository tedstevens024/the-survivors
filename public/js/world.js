// World: endless chunk-streamed open world. Each run's seed picks a region theme (look, weather, time of day),
// a road grid, towns and cities, farm sites, woods and fields. Also sky, lights, collision and ray queries.
(() => {
  const Z = window.Z;
  const { clamp, lerp, smooth, fbm, rng, lc, N1, N2, N3 } = Z;
  const W = (Z.World = {});
  const CH = 40;        // chunk size in metres
  const HALF = 8;       // half size of a fenced farm site (16 x 16)
  const GATE_Z = 1.6;   // half width of a site gate
  const LOAD_R = 2;     // chunks loaded around the player (5 x 5)
  W.CH = CH; W.HALF = HALF; W.LOAD_R = LOAD_R;

  let SEED = 1;
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
  W.hash = hash;

  // ---------------------------------------------------------------- region themes
  const REGIONS = [
    { name: 'Heartland Plains', town: 0.35, forest: 0.35, site: 0.45, ground: [0.88, 0.90, 0.84], grass: [0.92, 0.98, 0.88], snow: 0, pine: 0.15, fog: 0.0095, weather: { clear: 4, fog: 2, rain: 2, storm: 1 }, styles: { clapboard: 3, brick: 2, concrete: 0.5 }, city: 0.3 },
    { name: 'Pine Hollow', town: 0.22, forest: 0.75, site: 0.35, ground: [0.76, 0.86, 0.76], grass: [0.72, 0.92, 0.68], snow: 0, pine: 0.85, fog: 0.0125, weather: { clear: 3, fog: 3, rain: 2, storm: 1 }, styles: { clapboard: 4, brick: 1, concrete: 0.3 }, city: 0.1 },
    { name: 'Rust Valley', town: 0.6, forest: 0.2, site: 0.35, ground: [0.88, 0.82, 0.74], grass: [0.96, 0.88, 0.66], snow: 0, pine: 0.1, fog: 0.009, weather: { clear: 4, fog: 2, rain: 2, storm: 1 }, styles: { clapboard: 1, brick: 3, concrete: 3 }, city: 0.8 },
    { name: 'Ashfall Basin', town: 0.4, forest: 0.25, site: 0.4, ground: [0.98, 0.78, 0.60], grass: [1.22, 0.88, 0.42], snow: 0, pine: 0.05, fog: 0.0125, weather: { ash: 4, clear: 3, storm: 1 }, styles: { clapboard: 2, brick: 2, concrete: 2 }, city: 0.4, haze: [1.35, 0.82, 0.52] },
    { name: 'Drowned Lowlands', town: 0.35, forest: 0.45, site: 0.4, ground: [0.64, 0.74, 0.68], grass: [0.68, 0.90, 0.72], snow: 0, pine: 0.3, fog: 0.015, weather: { clear: 2, fog: 3, rain: 4, storm: 1 }, styles: { clapboard: 3, brick: 2, concrete: 1 }, city: 0.3 },
    { name: 'Frozen Reach', town: 0.35, forest: 0.45, site: 0.4, ground: [0.92, 0.95, 0.98], grass: [0.84, 0.90, 0.96], snow: 0.85, pine: 0.75, fog: 0.012, weather: { snow: 4, clear: 3, fog: 2 }, styles: { clapboard: 3, brick: 2, concrete: 1 }, city: 0.3 },
  ];
  const wpick = (r, obj) => { let tot = 0; for (const k in obj) tot += obj[k]; let x = r() * tot; for (const k in obj) { x -= obj[k]; if (x <= 0) return k; } return Object.keys(obj)[0]; };
  W.wpick = wpick;
  W.makeTheme = (seed, forceRegion) => {
    const r = rng(seed ^ 0xabcdef);
    const reg = forceRegion != null ? REGIONS[forceRegion % REGIONS.length] : REGIONS[(r() * REGIONS.length) | 0];
    const th = { ...reg, seed };
    th.weatherSeq = []; for (let i = 0; i < 12; i++) th.weatherSeq.push(wpick(r, reg.weather));
    th.weather = th.weatherSeq[0];
    th.startTod = [0.29, 0.34, 0.66, 0.71, 0.38, 0.62][(r() * 6) | 0];
    th.townOff = r() * 100; th.forestOff = r() * 100;
    th.ewSpace = 4 + ((r() * 3) | 0); th.nsSpace = 5 + ((r() * 3) | 0);
    const a = r() * Math.PI * 2; th.townAt = [Math.round(Math.cos(a) * 3), Math.round(Math.sin(a) * 3)];
    if (th.townAt[0] === 1 && th.townAt[1] === 0) th.townAt = [3, 0];
    th.hasCity = r() < reg.city;
    return th;
  };
  W.REGIONS = REGIONS;

  // ---------------------------------------------------------------- deterministic chunk plan (cheap, cached)
  const SITE_TYPES = ['barn', 'graveyard', 'junkyard', 'orchard'];
  const infoCache = new Map(); let infoVer = 0;
  const imod = (a, m) => ((a % m) + m) % m;
  let planning = 0; // a block being planned never asks for its neighbours' ponds, so plans don't depend on the order they are made in
  function chunkInfo(cx, cz) {
    const k = cx * 65536 + cz;
    let inf = infoCache.get(k);
    if (inf) return inf;
    planning++;
    const th = W.theme, r = rng(hash(cx, cz, SEED));
    inf = { cx, cz, site: null, biome: 'field', roadEW: false, roadNS: false };
    const start = cx === 0 && cz === 0;
    const forcedSite = (cx === 1 && cz === 0) || (cx === -1 && cz === 1);
    const forcedPoi = (cx === -1 && cz === -1) || (cx === 0 && cz === -2) || (cx === -2 && cz === 0) || (cx === 0 && cz === -3);
    // towns: noise blobs plus one guaranteed cluster near spawn
    const tv = fbm(cx * 0.21 + th.townOff, cz * 0.21 - th.townOff, 3, N2);
    const tThresh = 0.66 - th.town * 0.2;
    const dTown = Math.hypot(cx - th.townAt[0], cz - th.townAt[1]);
    let town = (tv > tThresh || dTown < 1.3) && !start && !forcedSite && !forcedPoi;
    if (town) inf.biome = (th.hasCity && (tv > tThresh + 0.07 || dTown < 0.5)) ? 'city' : 'town';
    else {
      const fv = fbm(cx * 0.17 + th.forestOff, cz * 0.17, 3, N1);
      if (fv > 0.62 - th.forest * 0.2) inf.biome = 'forest';
    }
    if (town) { inf.roadEW = inf.roadNS = true; }
    else if (!start && !forcedSite && !forcedPoi) {
      inf.roadEW = imod(cz - 2, th.ewSpace) === 0;
      inf.roadNS = imod(cx - 3, th.nsSpace) === 0;
    }
    if (W.gen >= 14 && Z.Rail && Z.Rail.row(cz)) Z.Rail.mark(inf); // round 11j: the railway runs here in place of a street
    // round 10b, phase 4 (world generator 4): some blocks are held by a faction (camps.js); from the block's own hash
    if (town && W.gen >= 4 && Z.Camps) inf.camp = Z.Camps.pick(cx, cz, hash(cx, cz, SEED ^ 0x6a3c1));
    // round 11b (world generator 5): four zones by how dense the town is here, from a downtown core through a
    // medium city (suburbs, strip malls, arterials) and small towns (a Main Street) out to the country, and the
    // kind of each road. A road's kind comes from its own line, so it stays the same from block to block.
    if (W.gen >= 5) {
      const d = town ? clamp((tv - tThresh) / 0.2 + (dTown < 1.3 ? 0.35 * (1.3 - dTown) : 0), 0, 1) : 0;
      inf.density = d;
      inf.zone = !town ? 'country' : th.hasCity ? ((tv > tThresh + 0.12 || dTown < 0.5) ? 'bigcity' : tv > tThresh + 0.025 || dTown < 1.3 ? 'city' : 'smalltown') : 'smalltown';
      const tx = th.townAt[0], tz = th.townAt[1];
      if (inf.zone === 'smalltown') { inf.mainEW = !inf.rail && imod(cz - tz, 3) === 0; inf.mainNS = !inf.mainEW && imod(cx - tx, 5) === 0; }
      if (inf.zone === 'city') { inf.mainEW = !inf.rail && imod(cz - tz, 2) === 0; inf.mainNS = imod(cx - tx, 3) === 0; }
      if (inf.zone === 'bigcity') { inf.mainEW = !inf.rail; inf.mainNS = true; }
      // country roads: some lines are paved two-lane roads, the rest gravel
      inf.ewKind = town ? 'paved' : (hash(cz, 77, SEED ^ 0x11b5) % 3 === 0 ? 'paved' : 'gravel');
      inf.nsKind = town ? 'paved' : (hash(cx, 91, SEED ^ 0x11b5) % 3 === 0 ? 'paved' : 'gravel');
    }
    const roads = inf.roadEW || inf.roadNS || inf.rail;
    if (!start && !town && !roads && !forcedPoi && (forcedSite || r() < th.site)) {
      const ox = (r() - 0.5) * 8, oz = (r() - 0.5) * 8;
      let x = cx * CH + ox, z = cz * CH + oz;
      const rcx = W.riverCenterX(z);
      if (Math.abs(x - rcx) < 17) {
        if (forcedSite) x = rcx + (x >= rcx ? 19 : -19);
        else x = null;
      }
      if (x != null) {
        const type = forcedSite ? (cx === 1 ? 'barn' : 'graveyard') : SITE_TYPES[(r() * SITE_TYPES.length) | 0];
        const rotK = (r() * 4) | 0;
        inf.site = { x, z, type, theta: rotK * Math.PI / 2, base: rawH(x, z) };
      }
    }
    // round 11c (world generator 6): open country may hold a farmstead, a cabin, an abandoned homestead or a gas station
    if (W.gen >= 6 && !town && !start && !forcedSite && !forcedPoi && !inf.site && !inf.rail && Z.Country) inf.country = Z.Country.pick(inf, hash(cx, cz, SEED ^ 0x11c6), inf.biome === 'forest');
    // polish 6 (world generator 18): or one of the special places, with the ground levelled for it (landmarks.js)
    if (W.gen >= 18 && Z.Landmarks && !town && !start && !forcedSite && !inf.site && !inf.rail && !inf.country) inf.country = Z.Landmarks.pick(inf, hash(cx, cz, 918273), forcedPoi);
    // round 11h (world generator 12): the subway runs under this block's street, perhaps with a station
    if (W.gen >= 12 && Z.Under && (inf.zone === 'bigcity' || inf.zone === 'city')) { inf.subway = Z.Under.plan(inf); if (inf.subway === 'station') inf.camp = null; }
    if (inf.rail) { if (inf.subway === 'station') inf.subway = 'tunnel'; inf.camp = null; }
    // round 15 (world generator 16): a pond in some of the open blocks with no road (wild.js)
    if (W.gen >= 16 && Z.Wild && !town && !start && !forcedSite && !forcedPoi && !inf.site && !inf.rail && !inf.country && !roads) inf.pond = Z.Wild.pond(inf, hash(cx, cz, SEED ^ 0x16b0d), bigH);
    planning--;
    if (infoCache.size > 6000) (infoCache.clear(), infoVer++);
    infoCache.set(k, inf);
    if (inf.rail) Z.Rail.dress(inf);
    return inf;
  }
  W.chunkInfo = chunkInfo;
  // is this block part of a town? (from the noise alone, so it can be asked while a block next to it is being planned)
  W.townBlock = (cx, cz) => { const th = W.theme; return fbm(cx * 0.21 + th.townOff, cz * 0.21 - th.townOff, 3, N2) > 0.66 - th.town * 0.2 || Math.hypot(cx - th.townAt[0], cz - th.townAt[1]) < 1.3; };

  // ---------------------------------------------------------------- terrain height (layered ridges, rolling hills & micro-erosion)
  const bigH = (x, z) => (fbm(x * 0.0075 + 100, z * 0.0075 - 50, 4, N3) - 0.5) * 11.5 + (Z.ridge(x * 0.0055 + 23, z * 0.0055 + 17, 3, N2) - 0.45) * 5.2;
  const detailH = (x, z) => (fbm(x * 0.028 + 40, z * 0.028 + 40, 4, N1) - 0.5) * 2.9 + (fbm(x * 0.095 + 12, z * 0.095 - 9, 2, N2) - 0.5) * 0.52 + Math.sin(x * 0.09 + 1) * 0.14 + Math.cos(z * 0.07) * 0.16;
  function rawH(x, z) { return bigH(x, z) + detailH(x, z); }
  const rectDist = (x, z, cx, cz, h) => { const dx = Math.abs(x - cx) - h, dz = Math.abs(z - cz) - h; return dx <= 0 ? (dz <= 0 ? 0 : dz) : dz <= 0 ? dx : dx > 99 || dz > 99 ? 99 : Math.hypot(dx, dz); }; // (nothing asks beyond 12 m)
  W.flatH = bigH;
  // ---------------------------------------------------------------- procedural meandering river & water system
  // Flows ~22m East of spawn clearing (scenic & visible near start!) and meanders organically with the run seed further out
  W.riverCenterX = (z) => {
    const az = Math.abs(z);
    const m = smooth(8, 42, az);
    return 22.5 + Math.sin(z * 0.013) * 14 * m + Math.sin(z * 0.0055 + (SEED & 255) * 0.025) * 13 * m;
  };
  W.riverHalfW = (z) => 5.6 + Math.sin(z * 0.023 + 1.4) * 1.15;
  // round 15: a pond answers as a bend of still river would, so all that knows the river knows it too
  const pondOf = (x, z) => (W.gen < 16 || planning ? null : chunkInfo(Math.round(x / CH), Math.round(z / CH)).pond || null);
  W.pondOf = pondOf;
  W.riverInfo = (x, z) => {
    const p = pondOf(x, z); if (p) { const dist = Z.Wild.pondDist(p, x, z), carve = dist < p.hw + 5 ? smooth(p.hw + 5, p.hw * 0.45, dist) : 0; if (dist < p.hw + 14) return { cx: p.x, hw: p.hw, dist, waterY: p.y, carve, depth: carve * 2.15, inWater: dist < p.hw + 0.5, pond: p }; }
    const cx = W.riverCenterX(z);
    const hw = W.riverHalfW(z);
    const dist = Math.abs(x - cx);
    const bankW = hw + 5.0;
    const baseSurface = bigH(cx, z) - 0.55;
    const waterY = baseSurface - 0.45;
    const carve = dist < bankW ? smooth(bankW, hw * 0.45, dist) : 0;
    const depth = carve * 2.15;
    return { cx, hw, dist, waterY, carve, depth, inWater: dist < hw + 0.5 };
  };
  // Round 9: the water itself. The river surface reaches out to where the bank rises above it.
  W.WATER_REACH = 4.5;
  // swell on the surface at (x, z) and time t, the same sum of waves the water's vertex shader adds
  W.waveAt = (x, z, t, depth = 2) => (Math.sin(x * 0.9 + t * 2.2) + Math.cos(z * 0.7 - t * 1.8) + Math.sin(z * 0.31 - t * 1.1) * 0.8) * 0.045 * clamp(depth / 1.2, 0, 1);
  // the water surface height at (x, z), or null on dry ground; pass the ground height when you already have it
  W.waterAt = (x, z, ground) => {
    const rv = W.riverInfo(x, z);
    if (rv.dist > rv.hw + W.WATER_REACH) return null;
    const g = ground != null ? ground : heightAt(x, z);
    return g < rv.waterY ? rv.waterY : null;
  };
  // the river's current at (x, z) in m/s (downstream along the bed, fastest mid-river, still at the banks)
  W.flowAt = (x, z, out) => {
    const cx = W.riverCenterX(z), e = 0.5, dcx = (W.riverCenterX(z + e) - W.riverCenterX(z - e)) / (2 * e);
    const l = Math.hypot(dcx, 1), hw = W.riverHalfW(z), k = 0.75 * clamp(1 - Math.abs(x - cx) / (hw + 2), 0, 1);
    out.x = dcx / l * k; out.y = 0; out.z = 1 / l * k;
    return out;
  };

  // the nine blocks round one, looked up once (a step asks for the ground some hundred times, always near the last place)
  let nineX = NaN, nineZ = NaN, nineV = -1, nine = null; const NINES = new Map();
  const nineOf = (ccx, ccz) => {
    if (ccx === nineX && ccz === nineZ && nineV === infoVer) return nine; if (planning) return null;
    if (nineV !== infoVer || NINES.size > 4000) { NINES.clear(); nineV = infoVer; nineX = NaN; }
    const k = ccx * 65536 + ccz; let a = NINES.get(k);
    if (!a) { a = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const f = chunkInfo(ccx + i, ccz + j); if (f.biome === 'town' || f.biome === 'city' || f.roadEW || f.roadNS || f.rail || f.site || (f.country && f.country.pad)) a.push([f, (ccx + i) * CH, (ccz + j) * CH]); } if (nineV !== infoVer || planning) return a; NINES.set(k, a); }
    nineX = ccx; nineZ = ccz; nine = a; return a;
  };
  function heightAt(x, z) {
    const big = bigH(x, z);
    let h = big + detailH(x, z);
    const ccx = Math.round(x / CH), ccz = Math.round(z / CH);
    let fw = 0, site = null, sd = 99, railW = 0, railY = 0;
    const near = nineOf(ccx, ccz);
    for (let q = 0, nq = near ? near.length : 9; q < nq; q++) {
      const e = near && near[q], i = (q / 3 | 0) - 1, j = q % 3 - 1, inf = e ? e[0] : chunkInfo(ccx + i, ccz + j), mx = e ? e[1] : (ccx + i) * CH, mz = e ? e[2] : (ccz + j) * CH;
      if (inf.biome === 'town' || inf.biome === 'city') { const d = rectDist(x, z, mx, mz, CH / 2); if (d < 12) fw = Math.max(fw, smooth(12, 0, d)); }
      if (inf.roadEW && Math.abs(x - mx) <= CH / 2 + 0.01) fw = Math.max(fw, smooth(10, 4.5, Math.abs(z - mz)));
      if (inf.roadNS && Math.abs(z - mz) <= CH / 2 + 0.01) fw = Math.max(fw, smooth(10, 4.5, Math.abs(x - mx)));
      if (inf.rail && Math.abs(x - mx) <= CH / 2 + 0.01) { const wd = Z.Rail.wide(inf), f = smooth(wd + 6, wd, Math.abs(z - mz)); if (f > railW) { railW = f; railY = Z.Rail.y(x, mz); } }
      const pad = inf.country && inf.country.pad; if (pad) { const d = Math.hypot(Math.max(Math.abs(x - mx - pad[0]) - pad[2], 0), Math.max(Math.abs(z - mz - pad[1]) - pad[3], 0)); if (d < 8) fw = Math.max(fw, smooth(8, 0, d)); } // round 11j: a levelled yard
      const s = inf.site; if (s) { const d = rectDist(x, z, s.x, s.z, HALF + 2); if (d < sd) { sd = d; site = s; } }
    }
    if (fw > 0) h = lerp(h, big, fw);
    if (railW > 0) h = lerp(h, railY, railW); // round 11j: the line's own grade
    if (site && sd < 9) h = lerp(site.base, h, smooth(0, 9, sd));
    const ds = Math.hypot(x, z);
    if (ds < 14) h = lerp(rawH(0, 0), h, smooth(4, 14, ds));
    const pd = W.gen >= 16 ? pondOf(x, z) : null; if (pd) { const d = Z.Wild.pondDist(pd, x, z); if (d < pd.hw + 9) h = lerp(h, pd.y + 0.45, smooth(pd.hw + 9, pd.hw + 4.5, d)); } // round 15: a level shelf round a pond
    // Smoothly carve winding riverbed everywhere outside immediate spawn pad
    if (ds > 13.5 && (pd || Math.abs(x - W.riverCenterX(z)) < W.riverHalfW(z) + 5.0)) {
      const rv = W.riverInfo(x, z);
      if (rv.carve > 0.001) {
        const bankH = lerp(h, rv.waterY + 0.45, Math.min(1, rv.carve * 1.4));
        h = bankH - rv.depth;
      }
    }
    return h;
  }
  W.heightAt = heightAt;
  // the ground under feet at (x, y, z): the land, or the floor of the cellar, tunnel or stairwell they are in (underground.js)
  W.terrainAt = (x, z, y) => { const U = Z.Under; if (U && U.count) { const k = U.at(x, z, y); if (k) return k.y0; } return heightAt(x, z); };
  W.normalAt = (x, z, out) => { const e = 0.35; out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); return out; };

  // ---------------------------------------------------------------- geometry helpers
  function boxGeo(w, h, d, density = 1) {
    const g = Z.Geo.box(w, h, d);
    const uv = g.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] * density, uv.getY(i) * dims[f][1] * density); }
    g.userData.box = [w, h, d, density]; return g;
  }
  W.boxGeo = boxGeo;
  const std = o => new THREE.MeshStandardMaterial(o);
  W.std = std;
  const merge = gs => { const m = Z.Geo.merge(gs); if (m && gs[0].userData && gs[0].userData.painted) m.userData.painted = true; return m; }; // keeps its own colours when it is merged a second time
  W.merge = merge;
  function norm(g) {
    let n = g.index ? g.toNonIndexed() : g.clone();
    if (!n.attributes.normal) n.computeVertexNormals();
    if (!n.attributes.uv) n.setAttribute('uv', new Z.S.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    const painted = g.userData && g.userData.painted; // a car's shell carries its own colours, rust and dirt (carbody.js)
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(painted && (k === 'color' || k === 'aBody'))) n.deleteAttribute(k);
    n.clearGroups(); n.userData = painted ? { painted: true } : {};
    return n;
  }
  W.norm = norm;
  // Many placed shapes as one, straight into its final arrays (what cloning, unindexing, moving and merging each one
  // did, in a fraction of the time). parts: [{ g: shape, m: where it goes }]; swayH keeps each leaf's own height.
  // A generator: it can pause every few thousand corners.
  const _nm = new Z.M.Matrix3(), ID = new Z.M.Matrix4();
  function* fuseGen(parts, sway) {
    const g0 = parts[0].g, painted = !!(g0.userData && g0.userData.painted), hasC = painted && !!g0.attributes.color, hasB = painted && !!g0.attributes.aBody; let n = 0;
    for (const q of parts) { if (!q.g.attributes.normal) q.g = norm(q.g); n += q.g.index ? q.g.index.count : q.g.attributes.position.count; }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = hasC ? new Float32Array(n * 3).fill(1) : null, bod = hasB ? new Float32Array(n * 3) : null, sw = sway ? new Float32Array(n) : null; let v = 0, work = 0;
    for (const q of parts) {
      const g = q.g, P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv && g.attributes.uv.array, C = hasC && g.attributes.color ? g.attributes.color.array : null, B = hasB && g.attributes.aBody ? g.attributes.aBody.array : null, ix = g.index ? g.index.array : null, cnt = ix ? ix.length : g.attributes.position.count;
      const e = q.m.elements, f = _nm.getNormalMatrix(q.m).elements, a0 = e[0], a1 = e[1], a2 = e[2], b0 = e[4], b1 = e[5], b2 = e[6], c0 = e[8], c1 = e[9], c2 = e[10], tx = e[12], ty = e[13], tz = e[14];
      for (let i = 0; i < cnt; i++, v++) {
        const k = ix ? ix[i] : i, s = k * 3, t = v * 3, x = P[s], y = P[s + 1], z = P[s + 2], nx = N[s], ny = N[s + 1], nz = N[s + 2];
        pos[t] = a0 * x + b0 * y + c0 * z + tx; pos[t + 1] = a1 * x + b1 * y + c1 * z + ty; pos[t + 2] = a2 * x + b2 * y + c2 * z + tz;
        const X = f[0] * nx + f[3] * ny + f[6] * nz, Y = f[1] * nx + f[4] * ny + f[7] * nz, Zz = f[2] * nx + f[5] * ny + f[8] * nz, l = 1 / (Math.sqrt(X * X + Y * Y + Zz * Zz) || 1); nor[t] = X * l; nor[t + 1] = Y * l; nor[t + 2] = Zz * l;
        if (U) { uv[v * 2] = U[k * 2]; uv[v * 2 + 1] = U[k * 2 + 1]; }
        if (C) { col[t] = C[s]; col[t + 1] = C[s + 1]; col[t + 2] = C[s + 2]; } if (B) { bod[t] = B[s]; bod[t + 1] = B[s + 1]; bod[t + 2] = B[s + 2]; }
        if (sw) sw[v] = y;
      }
      work += cnt; if (work > 9000) { work = 0; yield; }
    }
    const G = new Z.S.BufferGeometry(); G.setAttribute('position', new Z.S.BufferAttribute(pos, 3)); G.setAttribute('normal', new Z.S.BufferAttribute(nor, 3)); G.setAttribute('uv', new Z.S.BufferAttribute(uv, 2));
    if (hasC) G.setAttribute('color', new Z.S.BufferAttribute(col, 3)); if (hasB) G.setAttribute('aBody', new Z.S.BufferAttribute(bod, 3)); if (painted) G.userData.painted = true;
    if (sw) G.setAttribute('swayH', new Z.S.BufferAttribute(sw, 1));
    return G;
  }
  const fuse = (parts, sway) => { const it = fuseGen(parts, sway); let r = it.next(); while (!r.done) r = it.next(); return r.value; };
  W.fuse = fuse;
  // Bake every static mesh under `root` into one merged mesh per material (big draw-call saver).
  const _m = new Z.M.Matrix4();
  function* bake(root, keepRoots, parentInv, flats) {
    const buckets = new Map(), toDispose = new Set(), keepGeo = new Set(), keepSet = new Set(keepRoots);
    for (const k of keepRoots) k.traverse(o => { if (o.isMesh) keepGeo.add(o.geometry); });
    root.updateMatrixWorld(true);
    root.traverse(o => {
      if (o.isInstancedMesh || (!o.isMesh && !(flats && o.userData.flats))) return;
      for (let p = o; p; p = p.parent) if (keepSet.has(p)) return;
      if (flats) Z.Ground.gather(o, parentInv, flats); if (!o.isMesh) return;
      const key = o.material.uuid;
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, gs: [], shadow: o.castShadow });
      buckets.get(key).gs.push({ g: o.geometry, m: new Z.M.Matrix4().multiplyMatrices(parentInv, o.matrixWorld) });
      if (!keepGeo.has(o.geometry) && !o.geometry.userData.shared) toDispose.add(o.geometry);
    });
    const out = [];
    for (const { mat, gs, shadow } of buckets.values()) {
      const m = new Z.S.Mesh(yield* fuseGen(gs), mat); m.castShadow = shadow !== false; m.receiveShadow = true;
      out.push(m); yield;
    }
    toDispose.forEach(g => g.dispose());
    return out;
  }

  // Destructible trees, rocks, crates and bales are baked too (one draw per material per chunk instead of one per
  // prop), but each keeps its own object and its range in the baked meshes. When it's first hit its range is
  // collapsed and the object goes back into the chunk, so shaking, felling and breaking work as before. Leaves keep
  // the height they had in their own tree (swayH), so the canopy sways exactly as it did. W.bakeSleepers = false
  // turns this off.
  W.bakeSleepers = true;
  const SLEEP_KINDS = new Set(['tree', 'rock', 'crate', 'bale', 'log']);
  function canSleep(obj) {
    let ok = true;
    obj.traverse(o => { if (o === obj) return; if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material)) ok = false; });
    if (obj.isMesh && (obj.isInstancedMesh || Array.isArray(obj.material))) ok = false;
    return ok;
  }
  function* bakeSleepers(list, parentInv) {
    const buckets = new Map(), ranges = new Map();
    for (const s of list) {
      const rs = [];
      s.traverse(o => {
        if (!o.isMesh) return;
        const wind = !!o.material._canopyWind, m = new Z.M.Matrix4().multiplyMatrices(parentInv, o.matrixWorld);
        const key = o.material.uuid + (wind ? ':w' : '');
        if (!buckets.has(key)) buckets.set(key, { mat: o.material, gs: [], shadow: o.castShadow, n: 0, mesh: null, wind });
        const b = buckets.get(key), cnt = o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
        rs.push({ b, start: b.n, count: cnt });
        b.gs.push({ g: o.geometry, m }); b.n += cnt;
      });
      ranges.set(s, rs);
    }
    const meshes = [];
    for (const b of buckets.values()) {
      const m = new Z.S.Mesh(yield* fuseGen(b.gs, b.wind), b.mat); m.castShadow = b.shadow !== false; m.receiveShadow = true;
      m.userData.shadowByBounds = true; // pick the shadow cascade by the nearest point of the batch, not its origin
      b.gs = null; b.mesh = m; meshes.push(m); yield;
    }
    for (const rs of ranges.values()) for (const rg of rs) { rg.mesh = rg.b.mesh; delete rg.b; }
    return { meshes, ranges };
  }
  function collapseRange(rg) {
    const a = rg.mesh.geometry.attributes.position, p = a.array, s = rg.start * 3;
    for (let i = s + 3, e = (rg.start + rg.count) * 3; i < e; i += 3) { p[i] = p[s]; p[i + 1] = p[s + 1]; p[i + 2] = p[s + 2]; }
    a.needsUpdate = true;
  }
  W._collapseRange = collapseRange;

  // Round 13: how much light real surfaces give back. The painted textures were far darker than the things they stand for
  // (asphalt gave back 1.6% of the light, real asphalt about 9%; concrete 3%, really about 30%), so shadow sides went black
  // however bright the day. Each surface keeps its painted detail and is scaled so its average matches the real one.
  const REFLECT = {
    ground: [0.105, 0.112, 0.056], barn: [0.17, 0.058, 0.038], wood: [0.22, 0.155, 0.10], siding: [0.46, 0.43, 0.36], sidingB: [0.27, 0.325, 0.34], ceiling: [0.52, 0.49, 0.42], crate: [0.25, 0.18, 0.11], bark: [0.115, 0.088, 0.062], rock: [0.150, 0.143, 0.127],
    hay: [0.38, 0.28, 0.115], barrelA: [0.15, 0.062, 0.03], barrelB: [0.19, 0.075, 0.03], truck: [0.065, 0.095, 0.125], roof: [0.17, 0.105, 0.085], iron: [0.055, 0.058, 0.062], steel: [0.36, 0.37, 0.385], rubber: [0.022, 0.022, 0.022],
    soil: [0.09, 0.064, 0.042], rag: [0.15, 0.115, 0.08], hat: [0.09, 0.065, 0.045], lampOff: [0.05, 0.047, 0.036], asphalt: [0.085, 0.086, 0.089], sidewalk: [0.27, 0.26, 0.24], brick: [0.205, 0.108, 0.078], concrete: [0.30, 0.29, 0.27],
    plaster0: [0.46, 0.42, 0.32], plaster1: [0.34, 0.40, 0.35], plaster2: [0.46, 0.33, 0.28], cars0: [0.20, 0.022, 0.016], cars1: [0.52, 0.49, 0.44], cars2: [0.026, 0.028, 0.032], cars3: [0.066, 0.095, 0.042], cars4: [0.095, 0.05, 0.03],
    tile: [0.42, 0.41, 0.38], metro: [0.52, 0.50, 0.45], terrazzo: [0.30, 0.28, 0.25], carpet: [0.14, 0.052, 0.044], floor: [0.20, 0.125, 0.072], fabric: [0.13, 0.068, 0.046], fabricB: [0.066, 0.082, 0.105], burnt: [0.024, 0.021, 0.019],
    gravel: [0.235, 0.205, 0.165], crack: [0.024, 0.022, 0.019], rust: [0.175, 0.083, 0.046], dumpster: [0.05, 0.125, 0.068], pole: [0.125, 0.088, 0.058], signal: [0.05, 0.05, 0.036],
  };
  W.REFLECT = REFLECT;
  const meanOf = (t) => { // the average light a texture gives back (linear)
    if (!t || !t.image) return [1, 1, 1]; if (t._mean) return t._mean; let m = null;
    try { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(t.image, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data, s = [0, 0, 0]; let a = 0; for (let i = 0; i < d.length; i += 4) { const w = d[i + 3] / 255; a += w; for (let k = 0; k < 3; k++) s[k] += Math.pow(d[i + k] / 255, 2.2) * w; } if (a > 1) m = s.map(v => v / a); } catch (e) { m = null; }
    return (t._mean = m && m[0] + m[1] + m[2] > 1e-4 ? m : [0, 0, 0]);
  };
  W.meanOf = meanOf;
  W.trueColours = (M) => {
    const fix = (name, m) => { const want = REFLECT[name]; if (!want || !m || !m.color) return; const a = meanOf(m.map), c = m.color; if (a[0] + a[1] + a[2] <= 0) return; if (name === 'barn' || name === 'roof' || name === 'barrelA' || name === 'barrelB') { const l = (q) => q[0] * 0.3 + q[1] * 0.6 + q[2] * 0.1, g = clamp(l(want) / Math.max(1e-4, l([a[0] * c.r, a[1] * c.g, a[2] * c.b])), 0.4, 14); m._gain = [g, g, g]; return; } m._gain = [0, 1, 2].map(k => clamp(want[k] / Math.max(1e-4, a[k] * [c.r, c.g, c.b][k]), 0.4, 14)); };
    // a texture used elsewhere with a tint of its own (painted brick, a cellar's concrete) is scaled the same way
    for (const k of ['asphalt', 'sidewalk', 'brick', 'concrete', 'wood', 'plaster0', 'plaster1', 'plaster2', 'tile', 'metro', 'terrazzo', 'carpet', 'rag', 'rock', 'barn', 'crate', 'hay']) { const t = W.T && W.T[k], a = meanOf(t); if (t && a[0] + a[1] + a[2] > 0) t._gain = REFLECT[k].map((v, i) => clamp(v / Math.max(1e-4, a[i]), 0.4, 14)); }
    for (const k of Object.keys(M)) if (Array.isArray(M[k])) M[k].forEach((m, i) => fix(k + i, m)); else fix(k, M[k]);
  };

  // ---------------------------------------------------------------- static scene (built once per page)
  W.buildStatic = (scene, T, quality) => {
    W.scene = scene; W.T = T;
    W.time = { value: 0 };
    const M = (W.M = {});
    M.ground = std({ map: T.ground, normalMap: T.groundN, normalScale: new Z.M.Vector2(1.25, 1.25), roughness: 0.94, vertexColors: true, _terrainSplat: true, _rockMap: T.rock, _rockNormal: T.rockN });
    M.barn = std({ map: T.barn, normalMap: T.barnN, roughness: 0.9, _pom: 0.010, _wear: 1 });
    M.wood = std({ map: T.wood, normalMap: T.woodN, roughness: 0.88, _pom: 0.006 });
    M.siding = std({ map: T.clap || T.wood, normalMap: T.clapN || T.woodN, roughness: 0.86, color: lc(0xe6dfcb), _pom: 0.012, _wear: 10 });
    M.sidingB = std({ map: T.clap || T.wood, normalMap: T.clapN || T.woodN, roughness: 0.86, color: lc(0xa9bcc2), _pom: 0.012, _wear: 10 });
    M.crate = std({ map: T.crate, normalMap: T.crateN, roughness: 0.9, _pom: 0.02 });
    M.bark = std({ map: T.bark, normalMap: T.barkN, normalScale: new Z.M.Vector2(1.3, 1.3), roughness: 0.94, _pom: 0.026 });
    M.rock = std({ map: T.rock, normalMap: T.rockN, normalScale: new Z.M.Vector2(1.35, 1.35), roughness: 0.91, _pom: 0.028 }); M.rock._wear = 7; // 7: weathered like 1, with moss where rain sits
    M.hay = std({ map: T.hay, normalMap: T.hayN, roughness: 1 });
    M.needles = std({ color: lc(0x9fb898), roughness: 0.82, map: T.pine || T.hay, normalMap: T.pineN || T.hayN, alphaTest: 0.34, side: THREE.DoubleSide, _canopyWind: true });
    M.leaves = std({ color: lc(0x9eb884), roughness: 0.80, map: T.leaf || T.pine, normalMap: T.leafN || T.pineN, alphaTest: 0.36, side: THREE.DoubleSide, _canopyWind: true });
    const metal = (m, n, rm) => std({ map: m, normalMap: n, roughnessMap: rm, metalnessMap: rm, metalness: 1, roughness: 1, envMapIntensity: 0.55 });
    M.barrelA = metal(T.barrelA, T.barrelAN, T.barrelARM); M.barrelB = metal(T.barrelB, T.barrelBN, T.barrelBRM);
    M.truck = metal(T.truck, T.truckN, T.truckRM);
    M.cars = ['carRed', 'carWhite', 'carBlack', 'carGreen', 'carBurnt'].map(k => metal(T[k], T[k + 'N'], T[k + 'RM']));
    // car paint as it came from the factory (the shader lays sun, rust, chips and dirt over it), everything on a car that is not paint, and its glass
    M.paints = [0x7a1512, 0xb9b6ac, 0x15181c, 0x1d3a5c, 0x274a33, 0x8f8b82, 0x6d5a34, 0x3c6f77].map(c => { const m = std({ color: lc(c), vertexColors: true, roughness: 0.42, metalness: 0, envMapIntensity: 1.0 }); m._body = 7; return m; });
    M.paintArmy = M.paints[4].clone(); M.paintArmy.color = lc(0x4a5038); M.paintArmy.roughness = 0.8; M.paintArmy._body = 7; M.paintQuad = M.paints[0].clone(); M.paintQuad.color = lc(0xa8420f); M.paintQuad._body = 7;
    M.carTrim = std({ vertexColors: true, roughness: 0.74, envMapIntensity: 0.9 }); M.carTrim._body = 8;
    M.carGlass = std({ color: lc(0x141a1b), roughness: 0.07, metalness: 0.1, envMapIntensity: 1.5, transparent: true, opacity: 0.50, depthWrite: false });
    M.roof = metal(T.roof, T.roofN, T.roofRM); M.roof.side = THREE.DoubleSide;
    M.iron = std({ color: lc(0x1d1f22), roughness: 0.55, metalness: 0.9, envMapIntensity: 0.8 });
    M.pane = std({ color: lc(0x8fa39c), roughness: 0.06, metalness: 0.0, envMapIntensity: 1.1, transparent: true, opacity: 0.20, depthWrite: false }); // dusty glass indoors (polish 3)
    M.steel = std({ color: lc(0x6a6d70), roughness: 0.45, metalness: 0.85, envMapIntensity: 0.8 });
    M.rubber = std({ color: lc(0x141414), roughness: 0.85 });
    M.glass = std({ color: lc(0x0b1012), roughness: 0.08, metalness: 0.2, envMapIntensity: 1.2 });
    M.soil = std({ color: lc(0x4a3a2a), roughness: 1 }); M.soil._wear = 5; M.rut = std({ color: lc(0x5a4a38), roughness: 1 }); M.rut._wear = 6; // turned earth, and the wheel ruts in a gravel road (polish 3)
    M.rag = std({ map: T.rag, roughness: 1 });
    M.hat = std({ color: lc(0x2a2018), roughness: 1 });
    M.tubeGlass = new THREE.MeshBasicMaterial({ color: new Z.M.Color(2.6, 3.0, 3.3) }); M.tubeOff = std({ color: lc(0x9a9a92), roughness: 0.5 });
    M.lampGlass = new THREE.MeshBasicMaterial({ color: new Z.M.Color(4.5, 2.6, 1.1) });
    M.lampOff = std({ color: lc(0x222018), roughness: 0.3 });
    M.ember = new THREE.MeshBasicMaterial({ color: new Z.M.Color(5, 1.4, 0.3) });
    M.debris = std({ map: T.debris, normalMap: T.debrisN, normalScale: new Z.M.Vector2(1.3, 1.3), roughness: 0.97 });
    M.asphalt = std({ map: T.asphalt, normalMap: T.asphaltN, roughness: 0.9, _pom: 0.02 }); M.asphalt._wear = 2;
    M.sidewalk = std({ map: T.sidewalk, normalMap: T.sidewalkN, roughness: 0.9, _pom: 0.006 }); M.sidewalk._wear = 4;
    M.brick = std({ map: T.brick, normalMap: T.brickN, roughness: 0.9, _pom: 0.010, _wear: 8 });
    M.concrete = std({ map: T.concrete, normalMap: T.concreteN, roughness: 0.92, _pom: 0.006, _wear: 9 });
    M.plaster = [0, 1, 2].map(k => std({ map: T['plaster' + k], normalMap: T['plaster' + k + 'N'], roughness: 0.95 }));
    M.tile = std({ map: T.tile, normalMap: T.tileN, roughness: 0.6 });
    M.metro = std({ map: T.metro, normalMap: T.metroN, roughness: 0.38 }); M.terrazzo = std({ map: T.terrazzo, normalMap: T.terrazzoN, roughness: 0.55 });
    M.carpet = std({ map: T.carpet, normalMap: T.carpetN, roughness: 1 });
    M.floor = std({ map: T.floor || T.wood, normalMap: T.floorN || T.woodN, roughness: 0.62, color: lc(0xe8ddd0) });
    M.ceiling = std({ map: T.ceil || T.concrete, normalMap: T.ceilN || T.concreteN, roughness: 0.95 });
    M.paint = std({ color: lc(0xb8a040), roughness: 0.8 }); M.paint._wear = 3;
    M.fabric = std({ map: T.weave || T.rag, normalMap: T.weaveN || null, roughness: 1, color: lc(0x9a7460) }); // (the old cloth had blood on it wherever it hung: awnings, tents, curtains)
    M.fabricB = std({ map: T.weave || T.rag, normalMap: T.weaveN || null, roughness: 1, color: lc(0x64788c) });
    M.burnt = std({ color: lc(0x141210), roughness: 1 });
    // round 11b: white road paint, gravel and dirt, standing water, rusted steel, utility pole wood
    M.paintW = std({ color: lc(0xc9c6bc), roughness: 0.78 }); M.road = std({ color: lc(0xc9c6bc), roughness: 0.8 }); M.road._wear = 3;
    M.gravel = std({ map: T.asphalt, normalMap: T.asphaltN, normalScale: new Z.M.Vector2(1.8, 1.8), color: lc(0xb8a88e), roughness: 1, _pom: 0.03 });
    M.wear = std({ map: T.wear, transparent: true, depthWrite: false, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); // round 15: stains (buildings.js)
    // round 15: ivy (small leaves from the woods' picture) and moss
    M.ivy = std({ color: lc(0xc4d0b0), map: T.foliage || T.leaf, normalMap: T.foliageN || T.leafN, alphaTest: 0.4, roughness: 0.78, side: THREE.DoubleSide });
    M.moss = std({ map: T.gMoss, normalMap: T.gMossN, roughness: 1, color: lc(0xd8e4c0) });
    M.crack = std({ color: lc(0x16130f), roughness: 1 });
    M.puddle = std({ color: lc(0x1c1a14), roughness: 0.07, metalness: 0.0, envMapIntensity: 0.75, transparent: true, opacity: 0.55, depthWrite: false }); // still water: the road shows through, the sky lies on top
    M.rust = std({ color: lc(0x5a3220), roughness: 0.82, metalness: 0.35 });
    M.dumpster = std({ color: lc(0x2c4a34), roughness: 0.6, metalness: 0.55 });
    M.pole = std({ map: T.wood, normalMap: T.woodN, color: lc(0x6a5440), roughness: 0.95 });
    M.signal = std({ color: lc(0x2a2a1e), roughness: 0.5, metalness: 0.4 });

    W.trueColours(M);

    W.waterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: W.time,
        uSunDir: { value: new Z.M.Vector3(0.4, 0.6, 0.5).normalize() },
        uSunCol: { value: new Z.M.Color(1.0, 0.85, 0.65) },
        uSkyCol: { value: new Z.M.Color(0.35, 0.52, 0.72) },
        uHorizonCol: { value: new Z.M.Color(0.75, 0.58, 0.45) },
        uFogCol: { value: new Z.M.Color(0.4, 0.45, 0.5) },
        uFogDensity: { value: 0.012 },
        uRain: { value: 0 }, uPhase: { value: 0 },
        // Round 9: up to 8 ripple rings (x, z, start time, strength) from things moving in or falling into the water
        uRip: { value: new Float32Array(32) },
      },
      // Round 9: each vertex carries the water depth there (aDepth, metres from the surface down to the riverbed),
      // so the shallows, foam and the soft edge follow the real shoreline instead of a fixed strip
      vertexShader: `varying vec3 vWp; varying float vShore; varying float vDepth; attribute float aDepth; uniform float uTime;
        void main(){
          vDepth = aDepth;
          vShore = clamp(1.0 - aDepth / 1.6, 0.0, 1.0);
          vec3 p = position;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          // the same swell as W.waveAt, so floating things bob with the surface you see
          wp.y += (sin(wp.x * 0.9 + uTime * 2.2) + cos(wp.z * 0.7 - uTime * 1.8) + sin(wp.z * 0.31 - uTime * 1.1) * 0.8) * 0.045 * clamp(aDepth / 1.2, 0.0, 1.0);
          vWp = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `varying vec3 vWp; varying float vShore; varying float vDepth;
        uniform float uTime, uFogDensity, uRain, uPhase; uniform float uRip[32]; uniform vec3 uSunDir, uSunCol, uSkyCol, uHorizonCol, uFogCol;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
        // Overhaul 10: layered waves that run downstream (faster mid-river), rain rings, sky and sun reflection
        // that fade with the viewing angle, deep and shallow colour, light through the shallows, foam streaks.
        vec2 flowDir(float z){ float m = smoothstep(8.0, 42.0, abs(z));
          float dcx = cos(z * 0.013) * 0.182 * m + cos(z * 0.0055 + uPhase) * 0.0715 * m; return normalize(vec2(dcx, 1.0)); }
        float waves(vec2 q, float sp){
          float t = uTime * sp;
          return vn(q * vec2(0.35, 0.55) - vec2(0.0, t * 0.9)) * 0.5
               + vn(q * vec2(1.1, 1.4) - vec2(t * 0.1, t * 1.6)) * 0.28
               + vn(q * 2.9 + vec2(t * 0.35, -t * 2.2)) * 0.14
               + vn(q * 6.5 + vec2(uTime * 0.5, -uTime * 0.4)) * 0.08; }
        void main(){
          vec2 f = flowDir(vWp.z), sd = vec2(-f.y, f.x);
          vec2 q = vec2(dot(vWp.xz, sd), dot(vWp.xz, f));
          float sp = 1.0 - vShore * 0.55;
          float e = 0.07, h0 = waves(q, sp);
          float ha = waves(q + vec2(e, 0.0), sp) - h0, hb = waves(q + vec2(0.0, e), sp) - h0;
          vec2 g = (ha * sd + hb * f) / e;
          vec3 N = normalize(vec3(-g.x * 0.16, 1.0, -g.y * 0.16));
          vec3 V = normalize(cameraPosition - vWp);
          float d = length(vWp - cameraPosition);
          if (uRain > 0.02 && d < 40.0) {
            vec2 c = vWp.xz * 1.6, cell = floor(c), fr = fract(c) - 0.5;
            float ph = fract(uTime * 1.3 + h2(cell) * 7.0), dr = length(fr);
            float ring = sin((dr - ph * 0.5) * 42.0) * exp(-abs(dr - ph * 0.5) * 16.0) * (1.0 - ph);
            N = normalize(N + vec3(fr.x, 0.0, fr.y) / max(dr, 0.001) * ring * 0.22 * min(1.0, uRain * 1.4) * (1.0 - smoothstep(20.0, 40.0, d)));
          }
          // ripple rings spreading from where things move in or fall into the water
          float ripFoam = 0.0;
          for (int i = 0; i < 8; i++) {
            float st = uRip[i * 4 + 3];
            if (st <= 0.0) continue;
            float age = uTime - uRip[i * 4 + 2];
            if (age < 0.0 || age > 3.0) continue;
            vec2 dv = vWp.xz - vec2(uRip[i * 4], uRip[i * 4 + 1]);
            float dr = length(dv), rad = 0.25 + age * 1.7, x = dr - rad;
            float w = exp(-x * x * 9.0) * exp(-age * 1.3) * st;
            N = normalize(N + vec3(dv.x, 0.0, dv.y) / max(dr, 0.01) * cos(x * 14.0) * w * 0.55);
            ripFoam += w * smoothstep(0.6, 0.0, age) * 0.6;
          }
          float nv = max(dot(N, V), 0.0);
          float fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          vec3 L = normalize(uSunDir);
          vec3 refl = mix(uHorizonCol, uSkyCol, pow(clamp(R.y, 0.0, 1.0), 0.55));
          refl = mix(mix(uHorizonCol, vec3(0.05, 0.075, 0.035) * (0.25 + dot(uSkyCol, vec3(0.5))), 0.72), refl, smoothstep(0.02, 0.16, R.y)); // the far bank and its trees
          float sdot = max(dot(R, L), 0.0);
          vec3 glint = uSunCol * (pow(sdot, 900.0) * 9.0 + pow(sdot, 90.0) * 0.6 + pow(sdot, 12.0) * 0.05);
          float amb = clamp(dot(uSkyCol, vec3(0.333)) * 1.7, 0.06, 1.3);
          vec3 deepCol = vec3(0.022, 0.07, 0.08), shallowCol = vec3(0.07, 0.15, 0.12);
          vec3 waterCol = mix(deepCol, shallowCol, vShore) * (0.55 + amb * 0.55);
          float sunUp = clamp(L.y * 3.0, 0.0, 1.0);
          float caust = pow(vn(q * 2.6 + vec2(uTime * 0.3, -uTime * 0.8)) * vn(q * 3.7 - vec2(uTime * 0.25, uTime * 0.5)), 2.0);
          waterCol += uSunCol * caust * vShore * sunUp * 0.12;
          vec3 col = mix(waterCol, refl, fres) + glint;
          float foam = smoothstep(0.62, 0.96, vShore + sin(vWp.z * 1.8 - uTime * 3.0 + h0 * 5.0) * 0.16);
          float streak = smoothstep(0.74, 0.92, vn(q * vec2(2.4, 0.3) - vec2(0.0, uTime * 1.3 * sp))) * smoothstep(0.35, 0.8, vShore) * 0.6;
          foam = max(foam, streak);
          // lapping foam right at the waterline, and the ripple crests
          foam = max(foam, smoothstep(0.22, 0.03, vDepth) * (0.55 + 0.45 * sin(vWp.x * 3.1 + vWp.z * 2.3 - uTime * 2.4)));
          foam = max(foam, clamp(ripFoam, 0.0, 1.0));
          col = mix(col, vec3(0.74, 0.80, 0.82) * max(0.08, amb * 0.75), foam * 0.58);
          float fogF = 1.0 - exp(-uFogDensity * 0.25 * d); // Round 8: same light haze as the rest of the world
          col = mix(col, uFogCol, clamp(fogF, 0.0, 1.0));
          // Output LINEAR HDR so post.js bloom, SSR, ACES tone-mapping & sRGB gamma handle sun glints cleanly!
          // fade out over the last few centimetres so the water meets the bank softly instead of along a hard line
          float edge = smoothstep(-0.02, 0.18, vDepth);
          gl_FragColor = vec4(max(col, vec3(0.0)), clamp(mix(0.86, 0.5, vShore) + foam * 0.28 + fres * 0.14, 0.35, 0.97) * edge);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }); W.waterMat.light = true;
    // round 15: a pond's water: the same surface with no current, less foam, a greener deep
    W.pondMat = new THREE.ShaderMaterial({ uniforms: W.waterMat.uniforms, vertexShader: W.waterMat.vertexShader, fragmentShader: W.waterMat.fragmentShader.replace('float sp = 1.0 - vShore * 0.55;', 'float sp = 0.12;').replace('-g.x * 0.16, 1.0, -g.y * 0.16', '-g.x * 0.045, 1.0, -g.y * 0.045').replace('smoothstep(0.02, 0.16, R.y)', 'smoothstep(0.05, 0.42, R.y + (vn(q * vec2(0.5, 0.18)) - 0.5) * 0.12)') /* still water: small ripples, and the trees round it standing in it */.replace('smoothstep(0.62, 0.96, vShore', 'smoothstep(0.93, 1.12, vShore').replace('* smoothstep(0.35, 0.8, vShore) * 0.6;', '* 0.0;').replace('deepCol = vec3(0.022, 0.07, 0.08), shallowCol = vec3(0.07, 0.15, 0.12)', 'deepCol = vec3(0.022, 0.034, 0.018), shallowCol = vec3(0.070, 0.082, 0.038)'), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    W.pondMat.uniforms = W.waterMat.uniforms; W.pondMat.light = true;
    W.chunkSeg = quality.terrainSeg;

    // sky dome: day/night gradient, sun, moon, stars, clouds with weather cover, lightning, blood moon
    const sky = (W.sky = new Z.S.Mesh(Z.Geo.sphere(420, 48, 24), new THREE.RawShaderMaterial({
      uniforms: {
        uMoonDir: { value: new Z.M.Vector3(-0.42, 0.42, -0.8).normalize() }, uSunDir: { value: new Z.M.Vector3(0, 1, 0) },
        uTime: { value: 0 }, uFlash: { value: 0 }, uDay: { value: 0 }, uSet: { value: 0 }, uCover: { value: 0.3 },
        uHorizon: { value: new Z.M.Color() }, uZenith: { value: new Z.M.Color() }, uMoonCol: { value: new Z.M.Color(2.2, 2.3, 2.6) },
        uBlood: { value: 0 }, uHaze: { value: new Z.M.Color(1, 1, 1) },
        // physically based sky (overhaul 1) and lit, wind-driven clouds (overhaul 3)
        uPhys: { value: 0 }, uCloudOff: { value: new Z.M.Vector2() }, uSunLit: { value: new Z.M.Color(1, 1, 1) }, uAmbSky: { value: new Z.M.Color(0.2, 0.3, 0.5) },
      },
      vertexShader: `precision highp float;
attribute vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; varying vec3 vDir;
void main(){ vDir = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position,1.0); }`,
      fragmentShader: `precision highp float;
varying vec3 vDir; uniform vec3 uMoonDir, uSunDir, uHorizon, uZenith, uMoonCol, uHaze, uSunLit, uAmbSky; uniform float uTime, uFlash, uDay, uSet, uCover, uBlood, uPhys; uniform vec2 uCloudOff;
${Z.Atmo.GLSL}
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
 return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
void main(){
 vec3 d = normalize(vDir);
 float h = clamp(d.y, 0.0, 1.0);
 vec3 col = mix(uHorizon, uZenith, pow(h, 0.42));
 float sd = max(dot(d, uSunDir), 0.0), md = max(dot(d, uMoonDir), 0.0);
 if (uPhys > 0.5) {
  // Rayleigh + Mie single scattering; overcast skies lose the sun's colour and turn grey
  vec3 p = atmoSky(vec3(d.x, max(d.y, 0.0), d.z), uSunDir) * mix(vec3(1.0), uHaze, 0.5);
  float pl = dot(p, vec3(0.2126, 0.7152, 0.0722));
  col += mix(p, vec3(pl) * 0.62, uCover * 0.62) * (1.0 - uBlood * 0.9);
 } else {
 // sunset glow around the sun near the horizon
 col += vec3(1.4, 0.5, 0.18) * uHaze * pow(sd, 4.0) * exp(-h * 5.0) * uSet * 1.4;
 col += vec3(1.0, 0.8, 0.6) * pow(sd, 12.0) * 0.5 * uDay;
 }
 col += uMoonCol * 0.02 * pow(md, 6.0) * (1.0 - uDay);
 vec2 suv = vec2(atan(d.z, d.x) / 6.2831853, acos(clamp(d.y, -1.0, 1.0)) / 3.14159) * vec2(900.0, 450.0);
 vec2 id = floor(suv); vec2 f = fract(suv) - 0.5;
 float r = hash(id);
 float star = step(0.986, r) * smoothstep(0.32, 0.0, length(f - (vec2(hash(id + 1.3), hash(id + 2.1)) - 0.5) * 0.5));
 star *= (0.55 + 0.45 * sin(uTime * (2.0 + r * 4.0) + r * 60.0)) * smoothstep(0.04, 0.3, d.y) * (1.0 - uDay) * (1.0 - uCover * 0.8);
 vec2 cp = d.xz / (d.y + 0.14) * 1.3 + (uPhys > 0.5 ? uCloudOff : vec2(uTime * 0.012, uTime * 0.005));
 float cn = fbm(cp);
 float cLo = 0.62 - uCover * 0.45, cHi = 0.85 - uCover * 0.3;
 float c = smoothstep(cLo, cHi, cn) * smoothstep(0.0, 0.18, d.y);
 vec3 cloudNight = mix(vec3(0.012, 0.016, 0.022), vec3(0.09, 0.1, 0.13), pow(md, 4.0) * 0.8 + 0.2);
 vec3 cloudDay;
 if (uPhys > 0.5) {
  // light marched one step toward the sun: thick cloud in that direction means a dark belly,
  // thin cloud means a bright edge; forward scattering gives the silver lining near the sun
  vec2 toSun = normalize(uSunDir.xz + vec2(1e-4)) * 0.22;
  float dS = smoothstep(cLo, cHi, fbm(cp + toSun)) * 0.7 + smoothstep(cLo, cHi, fbm(cp + toSun * 2.2)) * 0.3;
  float beer = exp(-dS * 2.4) * 0.85 + 0.15;
  float silver = (pow(sd, 40.0) * 1.6 + pow(sd, 6.0) * 0.3) * (1.0 - c * 0.6);
  cloudDay = uAmbSky * (0.75 + 0.25 * (1.0 - c)) + uSunLit * (beer * 0.62 + silver) * (1.0 - uCover * 0.5);
  cloudDay = mix(cloudDay, vec3(dot(cloudDay, vec3(0.333))) * 0.8, uCover * 0.5);
 } else {
  cloudDay = mix(vec3(0.45, 0.46, 0.5), vec3(0.9, 0.9, 0.92), pow(sd, 3.0)) * (1.0 - uCover * 0.55);
 }
 vec3 cloudLit = mix(cloudNight, cloudDay, uDay);
 cloudLit += vec3(0.8, 0.3, 0.12) * uHaze * uSet * pow(sd, 2.0) * 0.8 * (1.0 - uPhys);
 cloudLit = mix(cloudLit, vec3(0.09, 0.01, 0.01), uBlood);
 // the moon: a little over two degrees across (larger than life, since it is the only light at night), with its dark seas
 float disc = smoothstep(0.99978, 0.99983, md);
 float surf = mix(0.3, 0.62, smoothstep(0.34, 0.62, fbm(d.xy * 95.0 + d.z * 40.0))) + 0.06 * fbm(d.xy * 420.0);
 col += star * vec3(0.9, 0.95, 1.1) * 1.6;
 col += uMoonCol * disc * surf * (1.0 - c * 0.85) * (1.0 - uDay * 0.7);
 col += uMoonCol * (pow(md, 900.0) * 0.4 + pow(md, 60.0) * 0.06) * (1.0 - uDay);
 // Round 7: the sun at its real size (well under a degree across, close to how it looks from the ground) with a
 // thin bright rim of glow, instead of a disc four times too wide
 col += vec3(24.0, 21.0, 16.0) * smoothstep(0.999984, 0.999991, sd) * (1.0 - c);
 col += vec3(1.0, 0.9, 0.75) * pow(sd, 9000.0) * 0.45 * uDay * (1.0 - c);
 col = mix(col, cloudLit, c * 0.92);
 col += uFlash * vec3(0.55, 0.6, 0.8) * (0.25 + c * 1.4);
 gl_FragColor = vec4(col, 1.0);
}`,
      side: THREE.BackSide, depthWrite: false, depthTest: false,
    })));
    sky.material.light = true; sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);

    // distant silhouettes: treeline and a ruined city skyline
    const tl = (W.treeline = new Z.S.Mesh(Z.Geo.cylinder(150, 150, 46, 64, 1, true), new THREE.MeshBasicMaterial({ map: T.treeline, transparent: true, color: new Z.M.Color(0.0025, 0.0035, 0.0045), fog: false, side: THREE.BackSide, depthWrite: false })));
    tl.renderOrder = -8; tl.frustumCulled = false; scene.add(tl);
    const skl = (W.skyline = new Z.S.Mesh(Z.Geo.cylinder(260, 260, 90, 64, 1, true), new THREE.MeshBasicMaterial({ map: T.skyline, transparent: true, color: new Z.M.Color(0.002, 0.0025, 0.003), fog: false, side: THREE.BackSide, depthWrite: false })));
    skl.renderOrder = -9; skl.frustumCulled = false; scene.add(skl);

    // lights
    W.hemi = new THREE.HemisphereLight(lc(0x5a78a8), lc(0x231e16), 0.45); scene.add(W.hemi);
    const moon = (W.moon = new THREE.DirectionalLight(lc(0xa9bcff), 0.75));
    moon.castShadow = quality.shadow > 0; if (quality.shadow > 0) moon.shadow.mapSize.set(quality.shadow, quality.shadow);
    const sc = moon.shadow.camera; sc.left = -36; sc.right = 36; sc.top = 36; sc.bottom = -36; sc.near = 1; sc.far = 220;
    moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.04;
    scene.add(moon, moon.target);
    W.lightDir = new Z.M.Vector3(-0.42, 0.42, -0.8).normalize();
    W.pool = [];
    for (let i = 0; i < quality.lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 14, 1.7); scene.add(l); W.pool.push(l); }

    // Round 13: tall wild grass as it is: a tuft of long thin blades that arch over, some gone to straw, a few seed heads.
    // (Before, fourteen wide wedges, which read as plastic up close.)
    const blades = [], br = rng(3);
    for (let b = 0; b < 26; b++) {
      const seed = b >= 23, h = seed ? 0.62 + br() * 0.26 : 0.2 + Math.pow(br(), 1.4) * 0.5, w = seed ? 0.0022 : 0.0042 + br() * 0.0042, a = br() * Math.PI * 2;
      const rad = Math.sqrt(br()) * 0.2, ox = Math.cos(a) * rad, oz = Math.sin(a) * rad;
      const dirA = a + (br() - 0.5) * 1.6, arch = seed ? 0.12 + br() * 0.2 : 0.25 + br() * 0.75;
      const ca = Math.cos(dirA), sa = Math.sin(dirA), pxv = -sa, pzv = ca, straw = seed || br() < 0.2, sh = 0.75 + br() * 0.5;
      const g = new Z.S.BufferGeometry(), segs = seed ? 2 : 3, verts = [], nrms = [], cs = [];
      const pt = (t, side) => { const bend = arch * t * t * h, hw = w * (1 - t * t * 0.9) * side; return [ox + ca * bend + pxv * hw, h * t - bend * 0.42 * t, oz + sa * bend + pzv * hw]; };
      const pushV = (p, t, side) => {
        verts.push(p[0], p[1], p[2]); nrms.push(ca * 0.3 + pxv * side * 0.35, 0.9, sa * 0.3 + pzv * side * 0.35);
        const k = Math.pow(t, 0.8); if (straw) cs.push(lerp(0.05, 0.36, k) * sh, lerp(0.045, 0.28, k) * sh, lerp(0.02, 0.135, k) * sh); else cs.push(lerp(0.026, 0.125, k) * sh, lerp(0.036, 0.165, k) * sh, lerp(0.013, 0.05, k) * sh);
      };
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs, t1 = (s + 1) / segs;
        if (s < segs - 1) { const a0 = pt(t0, -1), b0 = pt(t0, 1), a1 = pt(t1, -1), b1 = pt(t1, 1); pushV(a0, t0, -1); pushV(b0, t0, 1); pushV(a1, t1, -1); pushV(b0, t0, 1); pushV(b1, t1, 1); pushV(a1, t1, -1); }
        else { const a0 = pt(t0, -1), b0 = pt(t0, 1), tip = pt(1, 0); pushV(a0, t0, -1); pushV(b0, t0, 1); pushV(tip, 1, 0); }
      }
      if (seed) { // polish 3: a loose head of small spikelets on both sides of the stalk (two flat diamonds before, like gold leaf up close)
        for (let q = 0; q < 8; q++) { const t = 0.74 + q * 0.036, P = pt(Math.min(1, t), 0), sd = q % 2 ? 1 : -1, an = q * 2.4, ux = pxv * Math.cos(an) + ca * Math.sin(an), uz = pzv * Math.cos(an) + sa * Math.sin(an), L = 0.030 - q * 0.0018, o = L * 0.42 * sd;
          const n0 = cs.length; pushV([P[0] - ux * 0.0004, P[1], P[2] - uz * 0.0004], 0.8, 0); pushV([P[0] + ux * (o * 0.55 + 0.0016), P[1] + L * 0.55, P[2] + uz * (o * 0.55 + 0.0016)], 0.8, 0); pushV([P[0] + ux * o, P[1] + L, P[2] + uz * o], 1, 0); for (let k = n0; k < cs.length; k++) cs[k] *= 0.72; } }
      g.setAttribute('position', new Z.S.BufferAttribute(new Float32Array(verts), 3));
      g.setAttribute('normal', new Z.S.BufferAttribute(new Float32Array(nrms), 3));
      g.setAttribute('color', new Z.S.BufferAttribute(new Float32Array(cs), 3));
      blades.push(g);
    }
    W.grassGeo = merge(blades);
    { // the same tuft for further off: every other blade, twice as wide and with one bend less, a quarter of the corners
      const src = W.grassGeo.attributes, out = { position: [], normal: [], color: [] }; let at = 0;
      blades.forEach((g, b) => { const n = g.attributes.position.count, seed = b >= 23; if (b % 2 === 0) { const q = seed ? [0, 1, 6, 1, 7, 6, 6, 7, 8] : [0, 1, 12, 1, 13, 12, 12, 13, 14], P = src.position.array, put = (i, cx, cz) => { const k = (at + i) * 3; out.position.push(cx + (P[k] - cx) * 1.9, P[k + 1], cz + (P[k + 2] - cz) * 1.9); for (const a of ['normal', 'color']) out[a].push(src[a].array[k], src[a].array[k + 1], src[a].array[k + 2]); };
        const mid = (i, j) => [(P[(at + i) * 3] + P[(at + j) * 3]) / 2, (P[(at + i) * 3 + 2] + P[(at + j) * 3 + 2]) / 2], low = mid(0, 1), m1 = seed ? mid(6, 7) : mid(6, 7), hi = seed ? low : mid(12, 13);
        for (const i of q) { const c = i < 2 ? low : i === 14 || (seed && i === 8) ? [P[(at + i) * 3], P[(at + i) * 3 + 2]] : i < 12 ? m1 : hi; put(i, c[0], c[1]); } } at += n; });
      const g = W.grassFar = new Z.S.BufferGeometry(); for (const k in out) g.setAttribute(k, new Z.S.BufferAttribute(new Float32Array(out[k]), 3)); g.computeBoundingSphere(); g.userData.shared = true;
    }
    blades.forEach(g => g.dispose());
    W.grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.84 });
    buildClutter();
    W.grassMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = W.time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 gw = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float gh = position.y * position.y;
        transformed.x += (sin(uTime * 1.6 + gw.x * 0.31 + gw.z * 0.17) * 0.55 + sin(uTime * 3.7 + gw.x * 1.3) * 0.15) * gh * 0.9;
        transformed.z += cos(uTime * 1.2 + gw.z * 0.27) * 0.45 * gh * 0.9;`);
    };
  };

  // Overhaul 8: ground clutter (wild flowers and pebbles), built once and drawn instanced per chunk
  W.clutterOn = true;
  function buildClutter() {
    const cr = rng(77), fv = [], fn = [], fc = [];
    const tri = (A, B, C, n, cl) => { fv.push(...A, ...B, ...C); for (let i = 0; i < 3; i++) { fn.push(...n); fc.push(...cl); } };
    const PAL = [[0.85, 0.62, 0.05], [0.78, 0.78, 0.74], [0.36, 0.12, 0.6], [0.85, 0.28, 0.04], [0.16, 0.24, 0.78], [0.8, 0.16, 0.12]];
    for (let k = 0; k < 7; k++) {
      const a = cr() * 6.28, rad = Math.sqrt(cr()) * 0.32, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const h = 0.16 + cr() * 0.24, lx = (cr() - 0.5) * 0.08, lz = (cr() - 0.5) * 0.08, w = 0.007;
      const stem = [0.03, 0.09, 0.02], top = [x + lx, h, z + lz];
      tri([x - w, 0, z], [x + w, 0, z], top, [0.2, 0.95, 0], stem);
      tri([x, 0, z - w], [x, 0, z + w], top, [0, 0.95, 0.2], stem);
      const pc = PAL[(cr() * PAL.length) | 0], pr = 0.03 + cr() * 0.025, tilt = 0.25;
      const ctr = [top[0], top[1] + 0.008, top[2]], petals = 5 + ((cr() * 2) | 0);
      const P = (ang, rr) => [top[0] + Math.cos(ang) * rr, top[1] + Math.sin(ang) * rr * tilt, top[2] + Math.sin(ang) * rr];
      for (let i = 0; i < petals; i++) {
        const a0 = (i / petals) * 6.28, a1 = ((i + 0.5) / petals) * 6.28, a2 = ((i + 1) / petals) * 6.28;
        tri(ctr, P(a0, pr * 0.45), P(a1, pr), [0, 1, 0], pc);
        tri(ctr, P(a1, pr), P(a2, pr * 0.45), [0, 1, 0], pc);
      }
    }
    const mk = (v, n, c) => {
      const g = new Z.S.BufferGeometry();
      g.setAttribute('position', new Z.S.BufferAttribute(new Float32Array(v), 3));
      g.setAttribute('normal', new Z.S.BufferAttribute(new Float32Array(n), 3));
      g.setAttribute('color', new Z.S.BufferAttribute(new Float32Array(c), 3));
      return g;
    };
    W.flowerGeo = mk(fv, fn, fc);
    const pv = [], pn = [], pcl = [];
    for (let k = 0; k < 6; k++) {
      const a = cr() * 6.28, rad = Math.sqrt(cr()) * 0.45, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      const r0 = 0.025 + cr() * cr() * 0.08, hh = r0 * (0.45 + cr() * 0.35), g0 = 0.085 + cr() * 0.075;
      const cl = [g0 * (1.0 + cr() * 0.15), g0 * 0.96, g0 * (0.85 + cr() * 0.1)];
      const ring = []; for (let i = 0; i < 6; i++) { const t = (i / 6) * 6.28 + cr() * 0.4, rr = r0 * (0.75 + cr() * 0.5); ring.push([x + Math.cos(t) * rr, hh * 0.25, z + Math.sin(t) * rr]); }
      const T = [x + (cr() - 0.5) * r0 * 0.4, hh, z + (cr() - 0.5) * r0 * 0.4], B = [x, -hh * 0.4, z];
      const face = (A, Bv, C, up) => {
        const u = [Bv[0] - A[0], Bv[1] - A[1], Bv[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
        if ((up && n[1] < 0) || (!up && n[1] > 0)) n = n.map(q => -q);
        pv.push(...A, ...Bv, ...C); for (let i = 0; i < 3; i++) { pn.push(...n); pcl.push(...cl); }
      };
      for (let i = 0; i < 6; i++) { const r1 = ring[i], r2 = ring[(i + 1) % 6]; face(T, r2, r1, true); face(B, r1, r2, false); }
    }
    W.pebbleGeo = mk(pv, pn, pcl);
    W.flowerMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.72 }); W.flowerMat._grassWind = true;
    W.pebbleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }); W.pebbleMat._fadeClutter = true;
  }
  W.setClutter = (on) => {
    W.clutterOn = !!on;
    for (const c of W.chunks.values()) { if (c.flowers) c.flowers.visible = W.clutterOn; if (c.pebbles) c.pebbles.visible = W.clutterOn; }
    Z.Litter && Z.Litter.setOn(W.clutterOn);
  };

  // apply a run's theme to shared materials
  W.applyTheme = (th) => {
    W.theme = th;
    W.M.ground.color.setRGB(th.ground[0], th.ground[1], th.ground[2]);
    W.grassMat.color.setRGB(th.grass[0], th.grass[1], th.grass[2]);
    W.M.needles.color.copy(lc(0x9fb898)).lerp(new Z.M.Color(0.68, 0.76, 0.84), th.snow * 0.55);
    if (Z.Trees) Z.Trees.applyTheme(th);
    if (W.M.leaves) W.M.leaves.color.copy(lc(0x9eb884)).lerp(new Z.M.Color(0.66, 0.52, 0.32), th.snow * 0.35 + (th.haze ? 0.32 : 0));
    W.sky.material.uniforms.uHaze.value.setRGB(...(th.haze || [1, 1, 1]));
    W.skyline.visible = th.town > 0.3 || th.hasCity;
    W.skyline.rotation.y = (th.seed % 628) / 100;
  };

  // Day/night: tod 0=midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset. cover 0..1 clouds, blood 0..1
  const cH = new Z.M.Color(), cZ = new Z.M.Color(), tmpC = new Z.M.Color();
  const NH = new Z.M.Color(0.015, 0.028, 0.048), NZ = new Z.M.Color(0.0015, 0.0032, 0.009);
  const DH = new Z.M.Color(0.58, 0.68, 0.82), DZ = new Z.M.Color(0.06, 0.19, 0.54);
  const phH = [0, 0, 0], phZ = [0, 0, 0], phT = [0, 0, 0], ONE3 = [1, 1, 1];
  W.sunTint = new Z.M.Color(1, 1, 1); W.cloudOff = new Z.M.Vector2(); W.physSky = true;
  W.skyState = { sun: [0, 1, 0], night: [0, 0, 0], haze: [1, 1, 1], cover: 0, blood: 0, fogCap: 99 };
  const SH = new Z.M.Color(0.95, 0.42, 0.14), BH = new Z.M.Color(0.08, 0.008, 0.008), BZ = new Z.M.Color(0.008, 0.0008, 0.0012);
  W.setSky = (tod, blood, cover, fogDensity) => {
    const s = W.sky.material.uniforms, th = W.theme;
    const ang = (tod - 0.25) * Math.PI * 2;
    s.uSunDir.value.set(Math.cos(ang) * 0.85, Math.sin(ang), 0.35).normalize();
    s.uMoonDir.value.copy(s.uSunDir.value).multiplyScalar(-1); s.uMoonDir.value.y = Math.abs(s.uMoonDir.value.y) * 0.8 + 0.25; s.uMoonDir.value.normalize();
    const sunY = s.uSunDir.value.y;
    const day = smooth(-0.12, 0.2, sunY), set = smooth(-0.2, 0.04, sunY) * smooth(0.48, 0.06, sunY);
    s.uDay.value = day; s.uSet.value = set; s.uCover.value = cover; s.uBlood.value = blood;
    const dim = 1 - cover * 0.46;
    const phys = !!(W.physSky && Z.Atmo);
    s.uPhys.value = phys ? 1 : 0;
    if (phys) {
      // physically based sky: the shader adds scattering on top of a faint night gradient,
      // and the same model colours the fog, the light and the water here
      const sd = s.uSunDir.value, sx = sd.x, sy = sd.y, sz = sd.z;
      const ax = -sx, az = -sz, al = Math.hypot(ax, az) || 1, px = ax / al, pz = az / al;
      // horizon: away from the sun and both sides (the fog shader adds the glow toward the sun)
      phH[0] = phH[1] = phH[2] = 0;
      for (const [dx, dz] of [[px, pz], [-pz, px], [pz, -px]]) {
        const hl = Math.hypot(dx, dz, 0.05);
        Z.Atmo.sky(phT, dx / hl, 0.05 / hl, dz / hl, sx, sy, sz);
        phH[0] += phT[0] / 3; phH[1] += phT[1] / 3; phH[2] += phT[2] / 3;
      }
      Z.Atmo.sky(phZ, px * 0.6, 0.8, pz * 0.6, sx, sy, sz);
      const hz = th.haze || ONE3, bl = 1 - blood * 0.9;
      const grey = (c, k) => { const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; for (let i = 0; i < 3; i++) c[i] = lerp(c[i] * lerp(1, hz[i], 0.5), l * 0.62, k) * bl; };
      grey(phH, cover * 0.62); grey(phZ, cover * 0.62);
      // night and blood moon gradient underneath (fades as the sun comes up)
      const nk = 1 - day;
      cH.copy(NH).multiplyScalar(nk).lerp(BH, blood); cZ.copy(NZ).multiplyScalar(nk).lerp(BZ, blood);
      s.uHorizon.value.copy(cH); s.uZenith.value.copy(cZ);
      // Round 8: what the haze in the world shader needs to work out the horizon colour in any direction
      const ss = W.skyState;
      ss.sun[0] = sx; ss.sun[1] = sy; ss.sun[2] = sz;
      ss.night[0] = cH.r; ss.night[1] = cH.g; ss.night[2] = cH.b;
      ss.haze[0] = hz[0]; ss.haze[1] = hz[1]; ss.haze[2] = hz[2];
      ss.cover = cover; ss.blood = blood;
      // round 10c: the haze in the world may glow toward the sun, but no brighter than 1.8 times the horizon off to
      // the side, so at sunrise and sunset buildings and trees in the sun's direction no longer fade to white
      { const hl = Math.hypot(sx, sz) || 1, o = ss._o || (ss._o = [0, 0, 0]);
        Z.Atmo.sky(o, -sz / hl, 0.02, sx / hl, sx, sy, sz);
        ss.fogCap = Math.max(0.02, 1.8 * (0.2126 * o[0] * (1 + hz[0]) + 0.7152 * o[1] * (1 + hz[1]) + 0.0722 * o[2] * (1 + hz[2])) * 0.5); }
      cH.r += phH[0]; cH.g += phH[1]; cH.b += phH[2];
      cZ.r += phZ[0]; cZ.g += phZ[1]; cZ.b += phZ[2];
      // sunlight colour after its trip through the air (white at noon, orange-red at sunset)
      Z.Atmo.sunTransmittance(phT, Math.max(sy, 0.0));
      const tm = Math.max(phT[0], phT[1], phT[2], 1e-4);
      W.sunTint.setRGB(phT[0] / tm, Math.max(0.3, phT[1] / tm), Math.max(0.12, phT[2] / tm));
      const sunLvl = smooth(-0.1, 0.35, sy) * 1.25;
      s.uSunLit.value.copy(W.sunTint).multiplyScalar(sunLvl);
      s.uAmbSky.value.setRGB(phZ[0] * 1.7 + 0.03, phZ[1] * 1.7 + 0.03, phZ[2] * 1.7 + 0.035);
      // clouds drift with the wind
      W.cloudOff.x += (W.cloudDt || 0) * (0.004 + (W.windAmt || 0.3) * 0.022);
      W.cloudOff.y += (W.cloudDt || 0) * (0.0015 + (W.windAmt || 0.3) * 0.008);
      s.uCloudOff.value.copy(W.cloudOff);
    } else {
      cH.copy(NH).lerp(tmpC.copy(DH).multiplyScalar(dim), day).lerp(SH, set * 0.72);
      cZ.copy(NZ).lerp(tmpC.copy(DZ).multiplyScalar(dim * dim), day);
      if (th.haze) { cH.r *= lerp(1, th.haze[0], 0.5); cH.g *= lerp(1, th.haze[1], 0.5); cH.b *= lerp(1, th.haze[2], 0.5); }
      cH.lerp(BH, blood); cZ.lerp(BZ, blood);
      s.uHorizon.value.copy(cH); s.uZenith.value.copy(cZ);
    }
    s.uMoonCol.value.setRGB(lerp(2.4, 3.8, blood), lerp(2.6, 0.5, blood), lerp(3.1, 0.35, blood));
    // Round 8: with the physical sky the haze fades toward the horizon colour itself (the world shader works it out
    // per direction; this average is for the water and particles)
    if (W.scene.fog) { W.scene.fog.color.copy(cH).multiplyScalar(phys ? 0.95 : 0.68); W.scene.fog.density = fogDensity; }
    if (W.waterMat && W.waterMat.uniforms) {
      W.waterMat.uniforms.uSunDir.value.copy(W.lightDir);
      W.waterMat.uniforms.uSunCol.value.copy(W.moon.color).multiplyScalar(Math.min(1.6, W.moon.intensity * 0.45));
      W.waterMat.uniforms.uSkyCol.value.copy(cZ).multiplyScalar(1.35).addScalar(0.05);
      W.waterMat.uniforms.uHorizonCol.value.copy(cH).multiplyScalar(1.1);
      W.waterMat.uniforms.uFogCol.value.copy(cH).multiplyScalar(phys ? 0.95 : 0.68);
      W.waterMat.uniforms.uFogDensity.value = fogDensity;
    }
    // High-contrast AAA directional sun/moon lighting against deep cool-shadowed hemisphere bounce!
    const sunUp = sunY > -0.05;
    W.lightDir.copy(sunUp ? s.uSunDir.value : s.uMoonDir.value);
    if (sunUp && W.lightDir.y < 0.14) { W.lightDir.y = 0.14; W.lightDir.normalize(); }
    if (sunUp) {
      W.moon.color.setRGB(1.0, lerp(0.52, 0.94, smooth(0.0, 0.38, sunY)), lerp(0.24, 0.82, smooth(0.0, 0.38, sunY)));
      // physical sky: the light takes the colour of sunlight through the air, kept a touch warm
      if (phys) W.moon.color.lerp(W.sunTint, 0.75);
      W.moon.intensity = lerp(1.1, 4.35, smooth(-0.05, 0.32, sunY)) * (1 - cover * 0.42);
    } else {
      W.moon.color.copy(lc(0x98b4ff));
      W.moon.intensity = 1.05 * (1 - cover * 0.35);
    }
    if (blood > 0) W.moon.color.lerp(tmpC.setRGB(1, 0.28, 0.22), blood);
    // Storm Lightning Sky Flash Illumination!
    const lFlash = (Z.FX && Z.FX.flashAmt) || 0;
    if (lFlash > 0.01) {
      W.moon.color.lerp(tmpC.setRGB(0.85, 0.92, 1.0), lFlash * 0.85);
      W.moon.intensity += lFlash * 6.5;
      W.hemi.intensity += lFlash * 1.4;
    }
    // round 13: more of the sky's light reaches the shade, and it is paler (cloud, dust and lit ground all add to it)
    W.hemi.intensity = lerp(0.32, 1.02, day) * (1 - cover * 0.12) + lFlash * 1.4;
    W.hemi.color.copy(lc(0x4a6aa0)).lerp(tmpC.setRGB(0.62, 0.76, 0.98), day);
    if (phys) {
      // ambient light takes half its colour from the sky overhead (bluer at noon, warmer at dusk)
      const zm = Math.max(phZ[0], phZ[1], phZ[2], 1e-4);
      W.hemi.color.lerp(tmpC.setRGB(phZ[0] / zm * 0.98, phZ[1] / zm * 0.98, phZ[2] / zm * 0.98), 0.5 * day);
    }
    { const l = W.hemi.color.r * 0.3 + W.hemi.color.g * 0.5 + W.hemi.color.b * 0.2; W.hemi.color.lerp(tmpC.setRGB(l, l, l), 0.42 * day); }
    // light thrown back up by sunlit ground: more when the sun is high, in the sun's own colour
    { const up = clamp(W.lightDir.y, 0, 1) * (1 - cover * 0.5); W.hemi.groundColor.copy(lc(0x1b1610)).lerp(tmpC.setRGB(0.17 + 0.30 * up, 0.155 + 0.265 * up, 0.125 + 0.20 * up), day); }
    // round 11h: down below there is no sky; what is left is the lamps and your light
    const uk = (Z.Under && Z.Under.K) || 0;
    if (uk > 0.002) { const ss = W.skyState; ss.fogCap *= 1 - 0.985 * uk; for (let i = 0; i < 3; i++) ss.night[i] *= 1 - 0.9 * uk; W.hemi.intensity *= 1 - 0.9 * uk; W.moon.intensity *= 1 - uk; if (W.scene.fog) { W.scene.fog.color.multiplyScalar(1 - 0.97 * uk); W.scene.fog.density = lerp(W.scene.fog.density, 0.02, uk); } }
    const silo = 0.0025 + day * 0.12;
    W.treeline.material.color.copy(cH).multiplyScalar(0.22).addScalar(0.002 * (1 - day));
    W.skyline.material.color.copy(cH).multiplyScalar(0.42 + day * 0.1);
    if (Z.Farland && Z.Farland.tint) Z.Farland.tint(tmpC.copy(cH).multiplyScalar(phys ? 0.95 : 0.68));
    { const sl = Z.Game && Z.Game.renderer && Z.Game.renderer.skylight; if (sl) sl.least = lerp(0.2, 0.03, day); } // moonless rooms stay just readable
    W.dayness = day; W.exposure = lerp(1.02, 0.80, day);
    return silo;
  };

  // ---------------------------------------------------------------- collider spatial hash
  // Colliders:
  //   {t:'c', x, z, r, y0, y1, mat} circle cylinder
  //   {t:'b', x0,x1,z0,z1,y0,y1,mat} axis-aligned box
  //   {t:'obb', x, z, hx, hz, cos, sin, y0, y1, mat} rotated oriented box (local X = (cos,-sin), local Z = (sin,cos))
  //   {t:'f', x0..z1, y, [x,z,hx,hz,cos,sin]} floor slab top (walkable, supports optional OBB bounds!)
  //   {t:'r', x0..z1, axis, dir, ya, yb, mat} ramp / stairs (walkable + ray-hittable)
  const GRID = 4, PAD = 1.2;
  const grid = new Map();
  const gkey = (i, j) => i * 100003 + j;
  function colExtent(c) {
    if (c.t === 'c') return [c.x - c.r, c.x + c.r, c.z - c.r, c.z + c.r];
    if (c.t === 'obb' || (c.t === 'f' && c.hx != null)) {
      const ex = Math.abs(c.cos) * c.hx + Math.abs(c.sin) * c.hz;
      const ez = Math.abs(c.sin) * c.hx + Math.abs(c.cos) * c.hz;
      return [c.x - ex, c.x + ex, c.z - ez, c.z + ez];
    }
    return [c.x0, c.x1, c.z0, c.z1];
  }
  W.colExtent = colExtent;
  W.makeOBB = (x, z, w, d, yaw, y0, y1, mat = 'wood', extra = null) => {
    const cos = Math.cos(yaw), sin = Math.sin(yaw), hx = w * 0.5, hz = d * 0.5;
    const ex = Math.abs(cos) * hx + Math.abs(sin) * hz;
    const ez = Math.abs(sin) * hx + Math.abs(cos) * hz;
    const c = { t: 'obb', x, z, hx, hz, cos, sin, x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez, y0, y1, mat };
    if (extra) Object.assign(c, extra);
    return c;
  };
  W.addCol = (c, owner) => {
    const [x0, x1, z0, z1] = colExtent(c);
    const i0 = Math.floor((x0 - PAD) / GRID), i1 = Math.floor((x1 + PAD) / GRID), j0 = Math.floor((z0 - PAD) / GRID), j1 = Math.floor((z1 + PAD) / GRID);
    c._keys = []; W.solidSeen(x0, z0);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = gkey(i, j); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(c); c._keys.push(k); }
    if (owner) owner.push(c); if (Z.Debris) Z.Debris.solid(c, true);
    return c;
  };
  // round 13: walls and doors that come and go near you change how much daylight gets in (skylight.js)
  W.solidSeen = (x, z) => { if (Z.Turf) Z.Turf.changed(x, z); const s = Z.Game && Z.Game.renderer && Z.Game.renderer.skylight; if (s) s.changed(x, z); };
  W.removeCol = (c) => { if (!c._keys) return; { const e = colExtent(c); W.solidSeen(e[0], e[2]); } for (const k of c._keys) { const a = grid.get(k); if (!a) continue; const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); if (!a.length) grid.delete(k); } c._keys = null; if (Z.Debris) Z.Debris.solid(c, false); };
  const colsAt = (x, z) => grid.get(gkey(Math.floor(x / GRID), Math.floor(z / GRID)));
  W.colsAt = colsAt;
  W.forColsInRect = (x0, x1, z0, z1, fn) => {
    const seen = new Set();
    for (let i = Math.floor(x0 / GRID); i <= Math.floor(x1 / GRID); i++) for (let j = Math.floor(z0 / GRID); j <= Math.floor(z1 / GRID); j++) {
      const a = grid.get(gkey(i, j)); if (!a) continue; for (const c of a) if (!seen.has(c)) { seen.add(c); fn(c); }
    }
  };

  // ---------------------------------------------------------------- high-poly organic prop builders
  // Helper: 3D curved drooping frond card (3x3 subdivided mesh with botanical arch & V-cupping, zero flat billboard look!)
  function curvedFrond(w, len, droop, cup) {
    const g = Z.Geo.plane(w, len, 2, 3);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const t = (y + len * 0.5) / len; // 0 = stem base -> 1 = tip
      const xn = Math.abs(x) / Math.max(0.001, w * 0.5);
      const zCurve = -droop * t * t * len - cup * xn * xn * w;
      const taper = 1 - Math.max(0, t - 0.65) * 0.6;
      p.setXYZ(i, x * taper, t * len, zCurve);
      uv.setXY(i, (x / Math.max(0.001, w)) + 0.5, 1 - t);
    }
    g.computeVertexNormals();
    return g;
  }

  // the trees as they were until overhaul 9 was finished; worlds from generator 1 still settle them by their outline
  W.oldTree = (r, height) => {
    const g = new Z.S.Group();
    const barkParts = [], leafParts = [];
    const branch = (base, dir, len, rad, depth) => {
      const segs = Math.max(6, 12 - depth * 2);
      const bg = Z.Geo.cylinder(rad * 0.64, rad, len, segs, 4, true);
      const p = bg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), u = (y + len * 0.5) / len;
        const flare = (depth === 0 && u < 0.22) ? 1 + Math.pow(1 - u / 0.22, 2) * 0.55 : 1;
        p.setXYZ(i, p.getX(i) * flare + Math.sin(y * 2.6 + depth) * rad * 0.22, y, p.getZ(i) * flare + Math.cos(y * 2.1 + depth) * rad * 0.16);
      }
      bg.translate(0, len / 2, 0);
      const q = new Z.M.Quaternion().setFromUnitVectors(new Z.M.Vector3(0, 1, 0), dir);
      bg.applyMatrix4(new Z.M.Matrix4().compose(base, q, new Z.M.Vector3(1, 1, 1)));
      bg.computeVertexNormals();
      barkParts.push(norm(bg)); bg.dispose();
      const tip = base.clone().addScaledVector(dir, len);
      // Add lush multi-layered 3D leafy foliage clusters on outer branches (depth >= 2)!
      if (depth >= 2) {
        const cRad = (depth === 2 ? 1.45 : 1.15) * (0.75 + height * 0.05) * (0.85 + r() * 0.35);
        const nCards = depth === 2 ? 2 : 3;
        for (let k = 0; k < nCards; k++) {
          const f = curvedFrond(cRad, cRad * 0.95, 0.22, 0.16);
          f.translate(0, -cRad * 0.45, 0);
          const fq = new Z.M.Quaternion().setFromEuler(new Z.M.Euler(0.35 + (r() - 0.5) * 0.85, r() * 6.28, (r() - 0.5) * 0.7));
          const pos = tip.clone().add(new Z.M.Vector3((r() - 0.5) * 0.45, (r() - 0.5) * 0.35, (r() - 0.5) * 0.45));
          f.applyMatrix4(new Z.M.Matrix4().compose(pos, fq, new Z.M.Vector3(1, 1, 1)));
          leafParts.push(norm(f)); f.dispose();
        }
        // Overhaul 9: one more inner card per main cluster for a fuller crown; its angle comes from a hash of
        // its position, not from the chunk's random numbers, so trees stay where they were
        if (depth === 2) {
          const hh = (k) => { const v = Math.sin(tip.x * 12.9898 + tip.y * 78.233 + tip.z * 37.719 + k * 19.19) * 43758.5453; return v - Math.floor(v); };
          const f = curvedFrond(cRad * 0.85, cRad * 0.8, 0.3, 0.2);
          f.translate(0, -cRad * 0.55, 0);
          const fq = new Z.M.Quaternion().setFromEuler(new Z.M.Euler(-0.2 + hh(1) * 0.5, hh(2) * 6.28, (hh(3) - 0.5) * 0.6));
          f.applyMatrix4(new Z.M.Matrix4().compose(tip.clone().addScaledVector(dir, -len * 0.15), fq, new Z.M.Vector3(1, 1, 1)));
          leafParts.push(norm(f)); f.dispose();
        }
      }
      if (depth >= 3 || rad < 0.025) return;
      const n = depth === 0 ? 4 : 2 + (r() < 0.55 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * 6.28 + r() * 0.8;
        const spread = depth === 0 ? 0.65 + r() * 0.35 : 0.75 + r() * 0.45;
        const nd = dir.clone().add(new Z.M.Vector3(Math.cos(ang) * spread, 0.32 + r() * 0.38, Math.sin(ang) * spread)).normalize();
        branch(tip.clone().addScaledVector(dir, -len * (0.05 + r() * 0.28)), nd, len * (0.58 + r() * 0.18), rad * 0.62, depth + 1);
      }
    };
    const baseRad = 0.20 + height * 0.024;
    branch(new Z.M.Vector3(0, -0.35, 0), new Z.M.Vector3((r() - 0.5) * 0.14, 1, (r() - 0.5) * 0.14).normalize(), height * 0.38, baseRad, 0);
    // Surface root buttresses
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + r() * 0.55;
      const rg = Z.Geo.cylinder(0.04, baseRad * 0.48, 0.95, 7, 2);
      const q = new Z.M.Quaternion().setFromEuler(new Z.M.Euler(Math.sin(a) * 0.98, 0, -Math.cos(a) * 0.98));
      rg.applyMatrix4(new Z.M.Matrix4().compose(new Z.M.Vector3(Math.cos(a) * 0.32, 0.12, Math.sin(a) * 0.32), q, new Z.M.Vector3(1, 1, 1)));
      barkParts.push(norm(rg)); rg.dispose();
    }
    const barkM = new Z.S.Mesh(merge(barkParts), W.M.bark);
    barkParts.forEach(p => p.dispose()); barkM.castShadow = true; barkM.receiveShadow = true; g.add(barkM);
    if (leafParts.length && W.M.leaves) {
      const leafM = new Z.S.Mesh(merge(leafParts), W.M.leaves);
      leafParts.forEach(p => p.dispose()); leafM.castShadow = true; leafM.receiveShadow = true; g.add(leafM);
    }
    g.userData.col = { r: 0.38, h: height * 0.72, mat: 'wood' };
    g.userData.cullRadius = height * 0.68; g.userData.cullY = height * 0.45; g.userData.cullDist = 112;
    return g;
  };
  W.oldPine = (r, height) => {
    const g = new Z.S.Group();
    const barkParts = [], needleParts = [];
    // Sculpted high-poly curved conifer trunk (18 radial x 10 vertical rings) + 5 thick flared root buttresses
    const trunkG = Z.Geo.cylinder(0.055, 0.26, height * 0.95, 18, 10);
    const tp = trunkG.attributes.position, leanX = (r() - 0.5) * 0.14, leanZ = (r() - 0.5) * 0.14;
    for (let i = 0; i < tp.count; i++) {
      const y = tp.getY(i), u = (y + height * 0.475) / (height * 0.95);
      const flare = u < 0.16 ? 1 + Math.pow(1 - u / 0.16, 2) * 0.62 : 1;
      const knot = 1 + Math.sin(u * 38 + Math.atan2(tp.getZ(i), tp.getX(i)) * 3) * 0.04;
      tp.setXYZ(i, tp.getX(i) * flare * knot + leanX * u * u * height * 0.24, y + height * 0.475, tp.getZ(i) * flare * knot + leanZ * u * u * height * 0.24);
    }
    trunkG.computeVertexNormals();
    barkParts.push(norm(trunkG)); trunkG.dispose();
    for (let k = 0; k < 5; k++) {
      const a = k * 1.256 + r() * 0.45;
      const root = Z.Geo.cylinder(0.04, 0.115, 0.95, 7, 2);
      const q = new Z.M.Quaternion().setFromEuler(new Z.M.Euler(Math.sin(a) * 0.96, 0, -Math.cos(a) * 0.96));
      root.applyMatrix4(new Z.M.Matrix4().compose(new Z.M.Vector3(Math.cos(a) * 0.34, 0.16, Math.sin(a) * 0.34), q, new Z.M.Vector3(1, 1, 1)));
      barkParts.push(norm(root)); root.dispose();
    }
    // 26-34 individually radiating curved 3D pine boughs in golden-angle botanical whorls (ZERO pyramid cones!)
    const nBoughs = 26 + ((r() * 8) | 0);
    const baseAng = r() * 6.28;
    for (let i = 0; i < nBoughs; i++) {
      const t = i / (nBoughs - 1);
      const hY = height * (0.20 + t * 0.77);
      const tx = leanX * (0.2 + t * 0.75) * height * 0.24, tz = leanZ * (0.2 + t * 0.75) * height * 0.24;
      const ang = baseAng + i * 2.39996 + (r() - 0.5) * 0.28;
      const bLen = (Math.pow(1 - t * 0.88, 0.82) * height * 0.30 + 0.45) * (0.85 + r() * 0.3);
      const bWid = bLen * (0.68 + r() * 0.18);
      const pitchOut = lerp(1.38, 0.68, t) + (r() - 0.5) * 0.16;
      // Primary horizontal bough frond + secondary angled cross-frond for 3D volumetric fullness
      for (const rollOff of [0, (r() < 0.5 ? 0.52 : -0.52)]) {
        if (rollOff !== 0 && t > 0.72) continue;
        const fr = curvedFrond(bWid, bLen, lerp(0.32, 0.12, t), 0.15);
        const q = new Z.M.Quaternion().setFromEuler(new Z.M.Euler(pitchOut, ang, rollOff, 'YXZ'));
        fr.applyMatrix4(new Z.M.Matrix4().compose(new Z.M.Vector3(tx, hY, tz), q, new Z.M.Vector3(1, 1, 1)));
        needleParts.push(norm(fr)); fr.dispose();
      }
      // Subtle woody bough limb under major lower branches
      if (i % 3 === 0 && t < 0.65) {
        const limb = Z.Geo.cylinder(0.018, 0.048, bLen * 0.62, 6, 1);
        limb.translate(0, bLen * 0.31, 0);
        const q = new Z.M.Quaternion().setFromEuler(new Z.M.Euler(pitchOut + 0.1, ang, 0, 'YXZ'));
        limb.applyMatrix4(new Z.M.Matrix4().compose(new Z.M.Vector3(tx, hY - 0.04, tz), q, new Z.M.Vector3(1, 1, 1)));
        barkParts.push(norm(limb)); limb.dispose();
      }
    }
    // Crown leader sprig at exact tree apex
    for (let k = 0; k < 2; k++) {
      const top = curvedFrond(0.65, 1.05, 0.06, 0.10);
      const q = new Z.M.Quaternion().setFromEuler(new Z.M.Euler(0.12, k * 1.57 + r(), 0, 'YXZ'));
      top.applyMatrix4(new Z.M.Matrix4().compose(new Z.M.Vector3(leanX * height * 0.24, height * 0.90, leanZ * height * 0.24), q, new Z.M.Vector3(1, 1, 1)));
      needleParts.push(norm(top)); top.dispose();
    }
    const barkM = new Z.S.Mesh(merge(barkParts), W.M.bark);
    barkParts.forEach(p => p.dispose()); barkM.castShadow = true; barkM.receiveShadow = true; g.add(barkM);
    const needM = new Z.S.Mesh(merge(needleParts), W.M.needles);
    needleParts.forEach(p => p.dispose()); needM.castShadow = true; needM.receiveShadow = true; g.add(needM);
    g.userData.col = { r: 0.38, h: height, mat: 'wood' };
    g.userData.cullRadius = height * 0.68; g.userData.cullY = height * 0.48; g.userData.cullDist = 118;
    return g;
  };
  // round 9 (trees.js): the same random numbers, a tree from the library; addProp picks which one by where it stands
  const newTree = (coni) => (r, height) => {
    if (!Z.Trees || !Z.Trees.on || W.gen < 2) return coni ? W.oldPine(r, height) : W.oldTree(r, height);
    const n = coni ? Z.Trees.conifer(r) : Z.Trees.leafy(r, height), k = height * 7.31, g = Z.Trees.object(Z.Trees.pick(coni, k, k * 1.7), height, n);
    g.userData.tree.coni = coni; g.userData.tree.height = height; g.userData.tree.layout = n;
    g.userData.col = { r: 0.38, h: coni ? height : height * 0.72, mat: 'wood' }; g.userData.cullRadius = height * 0.75; g.userData.cullY = height * 0.45; g.userData.cullDist = 118; return g;
  };
  W.makeTree = newTree(false); W.makePine = newTree(true);
  // Woodland fern / bush undergrowth cluster (baked into static chunks for lush forest floors!)
  W.makeShrub = (r, scale = 1.0) => {
    const parts = [];
    const n = 7 + ((r() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r() * 0.45;
      const f = curvedFrond((0.55 + r() * 0.35) * scale, (0.75 + r() * 0.45) * scale, 0.42, 0.18);
      const q = new Z.M.Quaternion().setFromEuler(new Z.M.Euler(0.68 + r() * 0.48, a, (r() - 0.5) * 0.25, 'YXZ'));
      f.applyMatrix4(new Z.M.Matrix4().compose(new Z.M.Vector3(0, 0.02, 0), q, new Z.M.Vector3(1, 1, 1)));
      parts.push(norm(f)); f.dispose();
    }
    const m = new Z.S.Mesh(merge(parts), W.M.leaves || W.M.needles);
    parts.forEach(p => p.dispose());
    m.castShadow = false; m.receiveShadow = true;
    return m;
  };
  W.makeRock = (r, s) => Z.Rocks.boulder(r, s); // rocks.js
  W.makeRubble = (r, s, mat, pick) => Z.Rocks.rubble(r, s, mat, pick); // pick: chooses the material by one more draw
  // AAA Ribbed 55-Gallon Industrial Steel Drum (28-seg lathe with stamped rolling hoops, chimes & threaded lid bungs!)
  W.makeBarrel = (r) => {
    const g = new Z.S.Group();
    const drumPts = [
      [0.01, 0.0], [0.39, 0.0], [0.415, 0.03], [0.395, 0.06],
      [0.395, 0.38], [0.422, 0.41], [0.395, 0.44],
      [0.395, 0.78], [0.422, 0.81], [0.395, 0.84],
      [0.395, 1.16], [0.418, 1.20], [0.395, 1.22], [0.37, 1.19], [0.01, 1.19],
    ];
    const drum = Z.Geo.lathe(drumPts, 28); { const p = drum.attributes.position, u = drum.attributes.uv; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - 1.19) < 0.002) u.setXY(i, 0.5 + p.getX(i) * 0.5, 0.5 + p.getZ(i) * 0.5); } // the lid is cut from flat sheet, not drawn to a point
    const body = new Z.S.Mesh(drum, r() < 0.5 ? W.M.barrelA : W.M.barrelB);
    g.add(body);
    const b1 = new Z.S.Mesh(Z.Geo.cylinder(0.042, 0.045, 0.036, 14), W.M.iron); b1.position.set(0.16, 1.21, 0.04); g.add(b1);
    const b2 = new Z.S.Mesh(Z.Geo.cylinder(0.026, 0.028, 0.032, 12), W.M.iron); b2.position.set(-0.14, 1.21, -0.08); g.add(b2);
    mergeGroupByMat(g);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.userData.col = { r: 0.45, h: 1.25, mat: 'metal' };
    return g;
  };
  // AAA Reinforced Military Shipping Crate (recessed panel core + 12 beveled frame rails + 8 forged steel corner brackets!)
  const crates = new Map(); // one crate's shape for every ten centimetres of size, made once and scaled the last bit
  W.makeCrate = (size) => {
    const s = Math.max(0.2, Math.round(size * 10) / 10), g = new Z.S.Group(), had = crates.get(s), M0 = W.M.crate;
    const done = (L) => { const k = size / s; for (const [q, m, x, y, z] of L) { const o = new Z.S.Mesh(q, m); o.position.set(x * k, y * k, z * k); o.scale.setScalar(k); o.castShadow = o.receiveShadow = true; g.add(o); } g.userData.col = { w: size, d: size, r: size * 0.62, h: size, mat: 'wood' }; g.userData.cullRadius = size; g.userData.cullDist = 66; return g; };
    if (had && had.M0 === M0) return done(had);
    const core = new Z.S.Mesh(boxGeo(s * 0.90, s * 0.90, s * 0.90, 0.6), W.M.crate);
    g.add(core);
    const bar = s * 0.10, off = s * 0.45;
    for (const a of [-off, off]) for (const b of [-off, off]) {
      const rx = new Z.S.Mesh(Z.Geo.bevelBox(s, bar, bar, 0.014, 1), W.M.wood); rx.position.set(0, a, b); g.add(rx);
      const ry = new Z.S.Mesh(Z.Geo.bevelBox(bar, s, bar, 0.014, 1), W.M.wood); ry.position.set(a, 0, b); g.add(ry);
      const rz = new Z.S.Mesh(Z.Geo.bevelBox(bar, bar, s, 0.014, 1), W.M.wood); rz.position.set(a, b, 0); g.add(rz);
    }
    for (const sx of [-off, off]) for (const sy of [-off, off]) for (const sz of [-off, off]) {
      const br = new Z.S.Mesh(Z.Geo.bevelBox(bar * 1.18, bar * 1.18, bar * 1.18, 0.012, 1), W.M.iron);
      br.position.set(sx, sy, sz); g.add(br);
    }
    mergeGroupByMat(g);
    const L = g.children.map(o => { o.geometry.userData.shared = true; return [o.geometry, o.material, o.position.x, o.position.y, o.position.z]; }); L.M0 = M0; crates.set(s, L); for (const o of g.children.slice()) g.remove(o); return done(L);
  };
  // bales as a baler leaves them: square ones bulge between two tight strings, round ones are wound in layers with worn edges
  const baleGeo = {}; let twine = null;
  function bale(round, k) {
    const key = round + ':' + k; if (baleGeo[key]) return baleGeo[key]; const q = Z.rng(991 + k * 37 + (round ? 500 : 0)), h1 = q() * 50, nz = (a, b, c) => { const s = Math.sin(a * 5.3 + h1) * Math.sin(b * 6.1 + h1 * 1.7) * Math.sin(c * 5.7 + h1 * 0.6) + Math.sin(a * 13.1 - h1) * Math.sin(b * 11.7 + h1) * 0.5 + Math.sin(c * 17.3 + a * 9.1) * 0.3; return clamp(0.5 + s * 0.4, 0, 1); };
    const pos = [], uv = [], idx = [], P = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u, v); return pos.length / 3 - 1; };
    if (round) { // the axis lies along x, like the cylinder it stands in for
      const N = 22, prof = []; for (let i = 0; i <= 5; i++) prof.push([0.06 + i * 0.122, -0.7 + (i % 2 ? 0.014 : 0.0), 0]); prof.push([0.70, -0.665, 1]); for (let i = 0; i <= 5; i++) prof.push([0.72 - (i % 2 ? 0.004 : 0.0), -0.61 + i * 0.244, 1]); prof.push([0.70, 0.665, 1]); for (let i = 5; i >= 0; i--) prof.push([0.06 + i * 0.122, 0.7 - (i % 2 ? 0.014 : 0.0), 0]);
      prof.forEach(([r, x, side], a) => { for (let i = 0; i <= N; i++) { const t = (i % N) / N * 6.2832, d = nz(x * 1.6, Math.cos(t) * 1.4, Math.sin(t) * 1.4), rr = r - (side ? d * 0.022 : 0), xx = x - Math.sign(x) * (side ? 0 : d * 0.02), sag = Math.sin(t) < -0.86 && side ? 0.006 : 0; P(xx, Math.sin(t) * (rr - sag), Math.cos(t) * rr, side ? x : i / N * r * 6.28, side ? i / N * 4.5 : r + (x > 0 ? 0.5 : 0)); } if (a) for (let i = 0; i < N; i++) { const p0 = (a - 1) * (N + 1) + i, p1 = p0 + N + 1; idx.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1); } });
      for (const s of [-1, 1]) { const c = P(s * 0.695, 0, 0, 0, 0), b = s < 0 ? 0 : (prof.length - 1) * (N + 1); for (let i = 0; i < N; i++) if (s < 0) idx.push(c, b + i, b + i + 1); else idx.push(c, b + i + 1, b + i); }
    } else {
      const H = [0.65, 0.275, 0.30], bulge = (x) => { const s = Math.min(Math.abs(x - 0.29), Math.abs(x + 0.29)); return clamp(1 - s / 0.10, 0, 1); };
      for (const [ax, u, v, nu, nv] of [[0, 1, 2, 4, 4], [1, 2, 0, 4, 13], [2, 0, 1, 13, 4]]) for (const s of [-1, 1]) { const b = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const c = [0, 0, 0]; c[ax] = s * H[ax]; c[u] = (i / nu * 2 - 1) * H[u]; c[v] = (j / nv * 2 - 1) * H[v]; const e = [0, 1, 2].map(k => H[k] - Math.abs(c[k])), R = 0.035, o = c.slice(); for (let k = 0; k < 3; k++) { const others = [0, 1, 2].filter(m => m !== k), near = Math.min(...others.map(m => e[m])); if (e[k] < 1e-6) o[k] -= Math.sign(c[k]) * (Math.max(0, R - near) * 0.55 + nz(c[0] * 1.7, c[1] * 2.2, c[2] * 2.2) * 0.016 + (k ? bulge(c[0]) * bulge(c[0]) * 0.016 : 0)); } P(o[0], o[1], o[2], ax === 0 ? c[2] : c[0], ax === 1 ? c[2] : c[1]); }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i, d = a + nu + 1; if (s > 0) idx.push(a, a + 1, d, a + 1, d + 1, d); else idx.push(a, d, a + 1, a + 1, d, d + 1); } }
    }
    const g = new Z.S.BufferGeometry(); g.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    { const n = g.attributes.normal, seen = new Map(); for (let i = 0; i < n.count; i++) { const k = [0, 1, 2].map(m => pos[i * 3 + m].toFixed(4)).join(), a = seen.get(k); if (a) a.push(i); else seen.set(k, [i]); } for (const l of seen.values()) if (l.length > 1) { let x = 0, y = 0, z = 0; for (const i of l) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); } const m = Math.hypot(x, y, z) || 1; for (const i of l) n.setXYZ(i, x / m, y / m, z / m); } }
    return (baleGeo[key] = g);
  }
  W.makeBale = (r) => {
    const g = new Z.S.Group(); g.userData.cullRadius = 1.4; g.userData.cullDist = 66;
    const plain = W.plainBales, shape = (round, k) => plain ? (round ? Z.Geo.cylinder(0.72, 0.72, 1.4, 22).rotateZ(Math.PI / 2) : boxGeo(1.3, 0.55, 0.6, 1)) : bale(round, k); // (plain: the shapes the tests' old maps were counted with)
    const strings = (y, a) => { if (plain) return; twine = twine || { g: Z.Geo.merge([-0.29, 0.29].map(x => boxGeo(0.007, 0.522, 0.572, 1).translate(x, 0, 0))), m: std({ color: lc(0xb8642c), roughness: 0.7 }) }; const s = new Z.S.Mesh(twine.g, twine.m); s.position.y = y; s.rotation.y = a; s.userData.decor = true; g.add(s); };
    if (r() < 0.5) { const m = new Z.S.Mesh(shape(1, (g.id || 0) % 3), W.M.hay); m.position.y = 0.7; g.add(m); m.castShadow = true; g.userData.col = { w: 1.42, d: 1.42, r: 0.78, h: 1.4, mat: 'hay' }; return g; }
    const m = new Z.S.Mesh(shape(0, (g.id || 0) % 4), W.M.hay); m.position.y = 0.28; g.add(m); m.castShadow = true; strings(0.28, 0);
    if (r() < 0.5) { const m2 = new Z.S.Mesh(shape(0, ((g.id || 0) + 1) % 4), W.M.hay); m2.castShadow = true; m2.position.y = 0.83; m2.rotation.y = (r() - 0.5) * 0.4; g.add(m2); strings(0.83, m2.rotation.y); g.userData.col = { w: 1.32, d: 0.64, r: 0.75, h: 1.1, mat: 'hay' }; return g; }
    g.userData.col = { w: 1.32, d: 0.62, r: 0.75, h: 0.56, mat: 'hay' }; return g;
  };
  function mergeGroupByMat(g) {
    g.updateMatrixWorld(true); if (Z.Ground) Z.Ground.keep(g, g.children.filter(c => c.isMesh)); // (the tops you can stand on, ground.js)
    const buckets = new Map();
    for (const ch of g.children.slice()) {
      if (!ch.isMesh) continue;
      const key = ch.material.uuid;
      if (!buckets.has(key)) buckets.set(key, { mat: ch.material, gs: [] });
      buckets.get(key).gs.push({ g: ch.geometry, m: ch.matrix });
      g.remove(ch);
    }
    for (const { mat, gs } of buckets.values()) {
      const m = new Z.S.Mesh(fuse(gs), mat); m.castShadow = true; m.receiveShadow = true; g.add(m);
      for (const q of gs) if (!q.g.userData.shared) q.g.dispose();
    }
    return g;
  }
  W.mergeGroupByMat = mergeGroupByMat;
  // Wrecked cars (carbody.js): a sculpted shell bent by what happened to it, on wheels that may be flat or gone. The
  // random draws are the same ones, in the same order, as before round 13, so saved worlds keep everything in its place.
  const wreckOf = (g, model, paint, how, flats, M) => {
    const G = Z.CarBody.geos(model, 0.5, how), add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = mat !== M.carGlass; m.receiveShadow = true; g.add(m); return m; };
    for (const k of ['paint', 'trim', 'head', 'tail', 'glass']) if (G[k]) add(G[k], k === 'paint' ? paint : k === 'glass' ? M.carGlass : M.carTrim).userData.part = k;
    const P = Z.CarBody.MODELS[model]; let i = 0;
    for (const x of P.wx) for (const z of [P.wz, -P.wz]) { const f = flats[i++]; if (f === 0) continue; const w = add(Z.CarBody.wheel(model, how === 3, f < 1), M.carTrim, x, P.wr * (f < 1 ? 0.80 : 1), z - Math.sign(z) * 0.10); w.rotation.y = z < 0 ? Math.PI : 0; w.userData.wheel = 1; }
    g.userData.wreck = { model, how }; Z.CarBody.live.add(g);
  };
  W.makeTruck = (r) => {
    const g = new Z.S.Group(), q = r ? r() : 0.7;
    wreckOf(g, 'pickup', W.M.paints[(q * 997 | 0) % W.M.paints.length], [0, 1, 2, 2][(q * 7919 | 0) % 4], [1, q < 0.5 ? 0.8 : 1, 1, q > 0.8 ? 0.8 : 1], W.M);
    g.userData.cols = [[-2.4, 1.05], [-0.6, 1.05], [1.2, 1.05]]; g.userData.halfLen = 2.2; g.userData.halfWid = 0.9; g.userData.obb = { w: 5.75, d: 1.92, offX: -0.72, h: 1.95 }; g.userData.cullRadius = 4.2;
    return g;
  };
  W.makeCar = (r) => {
    const g = new Z.S.Group(), M = W.M, burnt = r() < 0.25, c = burnt ? 0.5 : r(), door = r(), flats = []; for (let i = 0; i < 4; i++) flats.push(r() < 0.4 ? 0.8 : 1);
    wreckOf(g, ['saloon', 'hatch', 'estate'][(door * 997 | 0) % 3], M.paints[(c * 997 | 0) % M.paints.length], burnt ? 3 : door < 0.35 ? 0 : door < 0.65 ? 1 : 2, flats, M);
    g.userData.cols = [[-1.4, 0.95], [0, 0.95], [1.4, 0.95]]; g.userData.halfLen = 1.6; g.userData.halfWid = 0.8; g.userData.obb = { w: 4.42, d: 1.80, offX: 0, h: 1.55 }; g.userData.cullRadius = 3.8;
    g.userData.burnt = burnt;
    return g;
  };
  // set one of those cars on fire long ago; take its wheels and leave it to rust on its blocks
  W.charCar = (car) => { const w = car.userData.wreck; if (!w || w.how === 3) return; const flats = [0, 0, 0, 0]; for (const c of car.children) if (c.userData.wheel) flats[(c.position.x > 0 ? 0 : 2) + (c.position.z > 0 ? 0 : 1)] = 0.8; for (const c of car.children.slice()) car.remove(c); wreckOf(car, w.model, W.M.paints[0], 3, flats, W.M); };
  W.stripCar = (car, r) => { for (let i = car.userData.burnt ? 4 : 5; i > 0; i--) r(); for (const c of car.children.slice()) if (c.userData.wheel) car.remove(c); };

  // ---------------------------------------------------------------- fenced farm sites (local frame, gate on +x side)
  function wallBox(cols, x0, x1, z0, z1, h = 2.5, mat = 'wood') { cols.push({ t: 'b', x0, x1, z0, z1, h, mat }); }
  function fenceWalls(cols, thick, h, mat) {
    const H = HALF;
    wallBox(cols, -H - thick, H + thick, -H - thick, -H + thick, h, mat);
    wallBox(cols, -H - thick, H + thick, H - thick, H + thick, h, mat);
    wallBox(cols, -H - thick, -H + thick, -H, H, h, mat);
    wallBox(cols, H - thick, H + thick, -H, -GATE_Z, h, mat);
    wallBox(cols, H - thick, H + thick, GATE_Z, H, h, mat);
  }
  const AREA = {};
  AREA.barn = function* (r) {
    const g = new Z.S.Group(), cols = [], M = W.M, H = HALF, WH = 4.8, PEAK = 7.4;
    const add = (geo, mat, x, y, z, ry = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; g.add(m); return m; };
    add(boxGeo(16.3, WH, 0.3, 0.33), M.barn, 0, WH / 2, -H);
    add(boxGeo(16.3, WH, 0.3, 0.33), M.barn, 0, WH / 2, H);
    add(boxGeo(0.3, WH, 16, 0.33), M.barn, -H, WH / 2, 0);
    add(boxGeo(0.3, WH, H - GATE_Z, 0.33), M.barn, H, WH / 2, -(H + GATE_Z) / 2);
    add(boxGeo(0.3, WH, H - GATE_Z, 0.33), M.barn, H, WH / 2, (H + GATE_Z) / 2);
    add(boxGeo(0.3, 1.4, GATE_Z * 2, 0.33), M.barn, H, WH - 0.7, 0);
    const tri = Z.Geo.path(); tri.moveTo(-H, 0); tri.lineTo(H, 0); tri.lineTo(0, PEAK - WH); tri.lineTo(-H, 0);
    const tg = Z.Geo.extrude(tri, { depth: 0.3, bevelEnabled: false }); tg.translate(0, 0, -0.15);
    const uvs = tg.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 0.33, uvs.getY(i) * 0.33);
    for (const x of [-H, H]) add(tg, M.barn, x, WH, 0, Math.PI / 2);
    const slope = Math.hypot(H, PEAK - WH), ang = Math.atan2(PEAK - WH, H);
    for (const s of [-1, 1]) { const rf = add(boxGeo(17.2, 0.08, slope + 0.7, 0.5), M.roof, 0, (WH + PEAK) / 2 + 0.08, s * (H / 2 + 0.1)); rf.rotation.x = s * ang; }
    for (let x = -6; x <= 6; x += 4) add(boxGeo(0.22, 0.28, 16, 0.5), M.wood, x, WH - 0.15, 0);
    const floor = new Z.S.Mesh(Z.Geo.plane(15.6, 15.6), M.soil); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.04; g.add(floor);
    for (let i = 0; i < 6; i++) { const b = W.makeBale(r); const x = -H + 1.3 + r() * 3, z = -H + 1.5 + i * 2.4; if (Math.abs(z) < 2) continue; b.position.set(x, 0, z); b.rotation.y = r() * 0.4; g.add(b); cols.push({ t: 'c', x, z, ...b.userData.col }); }
    yield;
    for (const z of [-4, 4]) { add(boxGeo(5, 1.3, 0.12, 0.5), M.wood, -1.5, 0.65, z); wallBox(cols, -4, 1, z - 0.15, z + 0.15, 1.3); }
    fenceWalls(cols, 0.2, WH, 'wood');
    const lantern = new Z.S.Group(); lantern.position.set(2, WH - 1.1, 0); // from the tie beam
    const glass = new Z.S.Mesh(Z.Geo.cylinder(0.12, 0.14, 0.28, 10), M.lampGlass); lantern.add(glass);
    const cap = new Z.S.Mesh(Z.Geo.cone(0.17, 0.14, 10), M.iron); cap.position.y = 0.2; lantern.add(cap);
    const rope = new Z.S.Mesh(Z.Geo.cylinder(0.01, 0.01, 0.9, 4), M.rubber); rope.position.y = 0.7; lantern.add(rope);
    g.add(lantern);
    const gate = new Z.S.Group(); gate.position.set(H + 0.2, 0, 0); g.add(gate);
    const boards = [];
    for (let i = 0; i < 6; i++) { const b = new Z.S.Mesh(boxGeo(0.06, 0.26, 3.8, 1), M.wood); b.position.set(0, 0.5 + i * 0.58, 0); b.rotation.x = (r() - 0.5) * 0.35; b.castShadow = true; gate.add(b); boards.push({ m: b, v: new Z.M.Vector3(2 + r() * 2, 2 + r() * 3, (r() - 0.5) * 4), s: (r() - 0.5) * 8 }); }
    return {
      group: g, cols, gate, lights: [{ x: 2, y: WH - 1.1, z: 0, color: 0xffa55a, i: 2.4, d: 16, flick: 0.15 }],
      slots: [{ x: -6.3, z: -1, rot: Math.PI / 2 }, { x: 4.5, z: -6.9, rot: 0 }, { x: 4.5, z: 6.9, rot: Math.PI }, { x: -2, z: 6.9, rot: Math.PI }],
      gateAnim: (t, dt) => { for (const b of boards) { if (!b.m.visible) continue; b.v.y -= 14 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.s * dt; if (b.m.position.y < -1) b.m.visible = false; } },
      gateLabel: 'Break open the barn door', gateMat: 'wood', inside: 'barn',
    };
  };
  AREA.graveyard = function* (r) {
    const g = new Z.S.Group(), cols = [], M = W.M, H = HALF;
    const postG = Z.Geo.cylinder(0.025, 0.025, 1.7, 5), tipG = Z.Geo.cone(0.05, 0.16, 5);
    const pts = [];
    for (let i = 0; i <= 26; i++) { const t = -H + i * (2 * H / 26); pts.push([t, -H], [t, H], [-H, t]); if (Math.abs(t) > GATE_Z) pts.push([H, t]); }
    for (const [x, z] of pts) { const p = new Z.S.Mesh(postG, M.iron); p.position.set(x, 0.85, z); p.castShadow = true; g.add(p); const t = new Z.S.Mesh(tipG, M.iron); t.position.set(x, 1.75, z); g.add(t); }
    const rail = (x, z, len, rot) => { for (const y of [0.25, 1.45]) { const m = new Z.S.Mesh(Z.Geo.box(len, 0.05, 0.04), M.iron); m.position.set(x, y, z); m.rotation.y = rot; m.castShadow = true; g.add(m); } };
    rail(0, -H, 2 * H, 0); rail(0, H, 2 * H, 0); rail(-H, 0, 2 * H, Math.PI / 2);
    rail(H, -(H + GATE_Z) / 2, H - GATE_Z, Math.PI / 2); rail(H, (H + GATE_Z) / 2, H - GATE_Z, Math.PI / 2);
    fenceWalls(cols, 0.15, 1.8, 'metal');
    for (const z of [-GATE_Z - 0.2, GATE_Z + 0.2]) { const p = new Z.S.Mesh(boxGeo(0.5, 2.1, 0.5, 1), M.rock); p.position.set(H, 1.05, z); p.castShadow = true; g.add(p); const c = new Z.S.Mesh(boxGeo(0.62, 0.14, 0.62, 1), M.rock); c.position.set(H, 2.17, z); g.add(c); }
    const shapes = [];
    { const s = Z.Geo.path(); s.moveTo(-0.32, 0); s.lineTo(-0.32, 0.75); s.absarc(0, 0.75, 0.32, Math.PI, 0, true); s.lineTo(0.32, 0); shapes.push(s); }
    { const s = Z.Geo.path(); const a = 0.09, b = 0.32; s.moveTo(-a, 0); s.lineTo(-a, 0.7); s.lineTo(-b, 0.7); s.lineTo(-b, 0.88); s.lineTo(-a, 0.88); s.lineTo(-a, 1.15); s.lineTo(a, 1.15); s.lineTo(a, 0.88); s.lineTo(b, 0.88); s.lineTo(b, 0.7); s.lineTo(a, 0.7); s.lineTo(a, 0); shapes.push(s); }
    { const s = Z.Geo.path(); s.moveTo(-0.35, 0); s.lineTo(-0.35, 0.6); s.quadraticCurveTo(0, 0.95, 0.35, 0.6); s.lineTo(0.35, 0); shapes.push(s); }
    const sg = shapes.map(s => { const e = Z.Geo.extrude(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 }); e.translate(0, 0, -0.08); const uv = e.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.6); return e; });
    const moundG = Z.Geo.sphere(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let row = -5; row <= 5; row += 2.5) for (let col = -2; col <= 3.5; col += 1.8) {
      if (r() < 0.2) continue;
      const x = col + (r() - 0.5) * 0.4, z = row + (r() - 0.5) * 0.4;
      if (x > 1.5 && Math.abs(z) < 2.6) continue;
      const m = new Z.S.Mesh(sg[(r() * sg.length) | 0], M.rock);
      m.position.set(x, -0.08, z); m.rotation.set((r() - 0.5) * 0.25, Math.PI / 2 + (r() - 0.5) * 0.3, (r() - 0.5) * 0.2);
      const s = 0.9 + r() * 0.4; m.scale.set(s, s, s); m.castShadow = true; g.add(m);
      cols.push({ t: 'c', x, z, r: 0.36, h: 1, mat: 'stone' });
      const mound = new Z.S.Mesh(moundG, M.soil); mound.scale.set(0.45, 0.12, 0.9); mound.position.set(x + 0.9, 0, z); g.add(mound);
    }
    yield;
    const crypt = new Z.S.Group(); crypt.position.set(-5.2, 0, 0); g.add(crypt);
    const cb = new Z.S.Mesh(boxGeo(3.2, 2.8, 3.6, 0.7), M.rock); cb.position.y = 1.4; crypt.add(cb);
    const roofS = Z.Geo.path(); roofS.moveTo(-2.1, 0); roofS.lineTo(2.1, 0); roofS.lineTo(0, 0.9); roofS.lineTo(-2.1, 0);
    const rgm = Z.Geo.extrude(roofS, { depth: 3.6, bevelEnabled: false }); rgm.translate(0, 0, -1.8); rgm.rotateY(Math.PI / 2);
    const rm = new Z.S.Mesh(rgm, M.rock); rm.position.y = 2.8; crypt.add(rm);
    for (const z of [-1.3, 1.3]) { const c = new Z.S.Mesh(Z.Geo.cylinder(0.16, 0.19, 2.8, 14), M.rock); c.position.set(1.85, 1.4, z); crypt.add(c); }
    const door = new Z.S.Mesh(boxGeo(0.06, 2, 1.3, 1), M.iron); door.position.set(1.62, 1.0, 0); crypt.add(door);
    crypt.traverse(m => { if (m.isMesh) m.castShadow = true; });
    wallBox(cols, -6.9, -3.35, -1.9, 1.9, 3.6, 'stone');
    yield;
    const t = W.makeTree(r, 7); t.position.set(2, -0.2, -6); g.add(t); cols.push({ t: 'c', x: 2, z: -6, ...t.userData.col });
    const gate = new Z.S.Group(); gate.position.set(H, 0, 0); g.add(gate);
    const leaves = [];
    for (const s of [-1, 1]) {
      const leaf = new Z.S.Group(); leaf.position.z = s * GATE_Z; gate.add(leaf);
      for (let i = 0; i < 7; i++) { const b = new Z.S.Mesh(postG, M.iron); b.position.set(0, 0.9, -s * (0.12 + i * 0.22)); leaf.add(b); }
      for (const y of [0.3, 1.5]) { const b = new Z.S.Mesh(Z.Geo.box(0.04, 0.05, GATE_Z), M.iron); b.position.set(0, y, -s * GATE_Z / 2); leaf.add(b); }
      leaf.traverse(m => { if (m.isMesh) m.castShadow = true; });
      leaves.push([leaf, s]);
    }
    const chain = new Z.S.Mesh(Z.Geo.torus(0.12, 0.025, 6, 12), M.iron); chain.position.set(0.03, 1.0, -1.44); chain.rotation.y = Math.PI / 2; leaves[1][0].add(chain); // still looped round the last bar of one leaf
    return {
      group: g, cols, gate, lights: [],
      slots: [{ x: -2.5, z: -6.9, rot: 0 }, { x: -2.5, z: 6.9, rot: Math.PI }, { x: 4.5, z: -6.9, rot: 0 }, { x: 4.5, z: 6.9, rot: Math.PI }],
      gateAnim: (t) => { chain.visible = false; for (const [leaf, s] of leaves) leaf.rotation.y = lerp(leaf.rotation.y, s * 1.7, Math.min(1, t * 3)); },
      gateLabel: 'Cut the chain on the graveyard gate', gateMat: 'metal', inside: 'graveyard',
    };
  };
  AREA.junkyard = function* (r) {
    const g = new Z.S.Group(), cols = [], M = W.M, H = HALF;
    const sheet = (x, z, len, rot) => {
      const n = Math.ceil(len / 1.2);
      for (let i = 0; i < n; i++) {
        const h = 2.4 + r() * 0.8, m = new Z.S.Mesh(boxGeo(len / n + 0.05, h, 0.05, 0.6), M.roof);
        const off = -len / 2 + (i + 0.5) * (len / n);
        m.position.set(x + Math.cos(rot) * off, h / 2 - 0.1, z - Math.sin(rot) * off); m.rotation.set((r() - 0.5) * 0.06, rot, (r() - 0.5) * 0.05);
        m.castShadow = true; g.add(m);
      }
    };
    sheet(0, -H, 2 * H, 0); sheet(0, H, 2 * H, 0); sheet(-H, 0, 2 * H, Math.PI / 2);
    sheet(H, -(H + GATE_Z) / 2, H - GATE_Z, Math.PI / 2); sheet(H, (H + GATE_Z) / 2, H - GATE_Z, Math.PI / 2);
    fenceWalls(cols, 0.2, 2.6, 'metal');
    for (const [x, z, ry] of [[-3.5, -4.2, 0.3], [-2.5, 3.8, 2.7]]) {
      const t = r() < 0.5 ? W.makeTruck(r) : W.makeCar(r);
      t.position.set(x, 0, z); t.rotation.y = ry; t.rotation.z = (r() - 0.5) * 0.08; g.add(t);
      const ob = t.userData.obb || { w: 4.4, d: 1.8, offX: 0, h: 1.8 };
      const cc = Math.cos(ry), ss = Math.sin(ry);
      cols.push({ t: 'obb', x: x + ob.offX * cc, z: z - ob.offX * ss, w: ob.w, d: ob.d, yaw: ry, h: ob.h, mat: 'metal' });
      yield;
    }
    const tyre = Z.Geo.torus(0.38, 0.15, 8, 18); tyre.rotateX(Math.PI / 2);
    for (const [x, z] of [[5, -5.5], [5.8, -4.2], [-6.5, 0.2]]) { const n = 2 + ((r() * 4) | 0); for (let k = 0; k < n; k++) { const m = new Z.S.Mesh(tyre, M.rubber); m.position.set(x + (r() - 0.5) * 0.1, 0.15 + k * 0.3, z + (r() - 0.5) * 0.1); m.castShadow = true; g.add(m); } cols.push({ t: 'c', x, z, r: 0.55, h: 0.3 * n, mat: 'rubber' }); }
    for (let i = 0; i < 5; i++) { const b = W.makeBarrel(r); const x = 2 + r() * 4, z = 2 + r() * 4.5; b.position.set(x, 0, z); g.add(b); cols.push({ t: 'c', x, z, ...b.userData.col }); }
    const gate = new Z.S.Group(); gate.position.set(H, 0, 0); g.add(gate);
    const gs = new Z.S.Mesh(boxGeo(0.05, 2.4, GATE_Z * 2, 0.6), M.roof); gs.position.y = 1.2; gs.castShadow = true; gate.add(gs);
    return {
      group: g, cols, gate, lights: [{ x: 5, y: 2.6, z: -5.5, color: 0xff7a3a, i: 1.2, d: 10, flick: 0.4 }],
      slots: [{ x: 0.5, z: -6.9, rot: 0 }, { x: 0.5, z: 6.9, rot: Math.PI }, { x: -6.9, z: -3.5, rot: Math.PI / 2 }, { x: 3.5, z: 0.5, rot: -Math.PI / 2 }],
      gateAnim: (t) => { gs.position.z = lerp(0, GATE_Z * 2.2, Math.min(1, t * 1.5)); },
      gateLabel: 'Slide open the junkyard gate', gateMat: 'metal', inside: 'junkyard',
    };
  };
  AREA.orchard = function* (r) {
    const g = new Z.S.Group(), cols = [], M = W.M, H = HALF;
    const rail = (x, z, len, rot) => {
      for (const y of [0.45, 0.95]) { const m = new Z.S.Mesh(boxGeo(len, 0.12, 0.08, 1), M.wood); m.position.set(x, y, z); m.rotation.set(0, rot, (r() - 0.5) * 0.04); m.castShadow = true; g.add(m); }
      const n = Math.max(1, Math.round(len / 2.2));
      for (let i = 0; i <= n; i++) { const off = -len / 2 + i * len / n, p = new Z.S.Mesh(boxGeo(0.14, 1.25, 0.14, 1), M.wood); p.position.set(x + Math.cos(rot) * off, 0.55, z - Math.sin(rot) * off); p.castShadow = true; g.add(p); }
    };
    rail(0, -H, 2 * H, 0); rail(0, H, 2 * H, 0); rail(-H, 0, 2 * H, Math.PI / 2);
    rail(H, -(H + GATE_Z) / 2, H - GATE_Z, Math.PI / 2); rail(H, (H + GATE_Z) / 2, H - GATE_Z, Math.PI / 2);
    fenceWalls(cols, 0.15, 1.2, 'wood');
    for (let x = -5.5; x <= 3; x += 3.2) for (let z = -5.5; z <= 5.5; z += 3.6) {
      if (r() < 0.15) continue; const tx = x + (r() - 0.5), tz = z + (r() - 0.5);
      const t = W.makeTree(r, 4.2 + r() * 1.8); t.position.set(tx, -0.2, tz); g.add(t); cols.push({ t: 'c', x: tx, z: tz, ...t.userData.col });
      yield;
    }
    const sc = new Z.S.Group(); sc.position.set(5, 0, -4.5); g.add(sc);
    const pole = new Z.S.Mesh(boxGeo(0.1, 2.4, 0.1, 1), M.wood); pole.position.y = 1.2; sc.add(pole);
    const arm = new Z.S.Mesh(boxGeo(0.08, 0.08, 1.6, 1), M.wood); arm.position.y = 1.85; sc.add(arm);
    const body = new Z.S.Mesh(Z.Geo.cylinder(0.26, 0.34, 0.75, 10), M.rag); body.position.y = 1.6; sc.add(body);
    const head = new Z.S.Mesh(Z.Geo.sphere(0.2, 12, 10), M.hay); head.position.y = 2.2; head.scale.y = 1.15; sc.add(head);
    const hat = new Z.S.Mesh(Z.Geo.cone(0.3, 0.32, 14), M.hat); hat.position.y = 2.45; sc.add(hat);
    const brim = new Z.S.Mesh(Z.Geo.cylinder(0.4, 0.4, 0.03, 18), M.hat); brim.position.y = 2.32; sc.add(brim);
    sc.traverse(m => { if (m.isMesh) m.castShadow = true; }); cols.push({ t: 'c', x: 5, z: -4.5, r: 0.3, h: 2.4, mat: 'wood' });
    for (let i = 0; i < 4; i++) { const b = W.makeBale(r); const x = 4 + r() * 2.5, z = 2.5 + r() * 3.5; b.position.set(x, 0, z); b.rotation.y = r() * 3; g.add(b); cols.push({ t: 'c', x, z, ...b.userData.col }); }
    const gate = new Z.S.Group(); gate.position.set(H, 0, -GATE_Z); g.add(gate);
    for (const y of [0.3, 0.7, 1.1]) { const b = new Z.S.Mesh(boxGeo(0.07, 0.14, GATE_Z * 2, 1), M.wood); b.position.set(0, y, GATE_Z); gate.add(b); }
    const diag = new Z.S.Mesh(boxGeo(0.07, 0.14, 3.6, 1), M.wood); diag.position.set(0, 0.7, GATE_Z); diag.rotation.x = 0.26; gate.add(diag);
    gate.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return {
      group: g, cols, gate, lights: [],
      slots: [{ x: 0.5, z: -6.9, rot: 0 }, { x: 0.5, z: 6.9, rot: Math.PI }, { x: -6.9, z: 0, rot: Math.PI / 2 }, { x: 5.5, z: -1.8, rot: -Math.PI / 2 }],
      gateAnim: (t) => { gate.rotation.y = lerp(gate.rotation.y, 1.9, Math.min(1, t * 2.5)); },
      gateLabel: 'Unlatch the orchard gate', gateMat: 'wood', inside: 'orchard',
    };
  };

  // ---------------------------------------------------------------- chunk streaming
  W.chunks = new Map();
  W.sites = [];
  W.buildings = [];
  W.emitters = [];
  W.fires = []; W.built = []; // (and the ladders you put up yourself)
  W.siteState = new Map();

  // World generator version. Saves remember the version their world was made with, so a save made before a change
  // to where things are placed still loads into the same world. 1: before round 10. 2: round 10 placement (props
  // rest on the slope they stand on, trees in groves, rocks in clusters, crates and cars by roads and yards).
  W.GEN = 18; W.gen = W.GEN; // 18 (polish 6): the special places in the country rebuilt; 17 (polish 2): queues of dead cars in the towns' streets; 16 (round 15): ponds, hedgerows, logs, farm gear, junk, ivy, churches, warehouses, loose chairs, worn rooms; // 3 (round 11a): building uses, lived-in rooms, loose things; 4 (round 10b): faction camps; 5 (round 11b): zones and roads; 6 (round 11c): the country; 7 (round 11c step 2): more of it, covered bridges; 8 (round 11d): the small town; 9 (round 11e): the medium city; 10 (round 11f): the big city; 11 (round 11g): street and yard props; 12 (round 11h): underground
  W.reset = (seed, gen = W.GEN) => {
    finishJob();
    SEED = seed; (infoCache.clear(), infoVer++); W.gen = gen; if (Z.Camps) Z.Camps.forget();
    W.riverPhase = (SEED & 255) * 0.025;
    if (W.waterMat && W.waterMat.uniforms.uPhase) W.waterMat.uniforms.uPhase.value = W.riverPhase;
    for (const c of W.chunks.values()) unloadChunk(c);
    W.chunks.clear(); W.sites = []; W.buildings = []; W.emitters = []; W.fires = []; W.built = []; W.siteState.clear(); grid.clear(); Z.Wounds && Z.Wounds.clear(); Z.Under && Z.Under.reset(); Z.High && Z.High.reset(); Z.Rail && Z.Rail.reset(); Z.Trees && Z.Trees.reset();
  };

  // road ribbon following the terrain (world coords in, local mesh out)
  function ribbon(x0, z0, x1, z1, width, yOff, mat, ox, oz, uvScale = 0.25) {
    const len = Math.hypot(x1 - x0, z1 - z0), segs = Math.max(1, Math.ceil(len / 2)), across = 3;
    const dx = (x1 - x0) / len, dz = (z1 - z0) / len, nx = -dz, nz = dx;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= segs; i++) for (let j = 0; j <= across; j++) {
      const t = i / segs * len, s = (j / across - 0.5) * width;
      const x = x0 + dx * t + nx * s, z = z0 + dz * t + nz * s;
      pos.push(x - ox, heightAt(x, z) + yOff, z - oz); uv.push(s * uvScale, t * uvScale);
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < across; j++) { const a = i * (across + 1) + j, b = a + across + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new Z.S.BufferGeometry();
    g.setAttribute('position', new Z.S.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Z.S.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    // make sure faces point up
    const m = new Z.S.Mesh(g, mat); m.receiveShadow = true;
    if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((v, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); g.computeVertexNormals(); }
    g.userData.strip = [(x0 + x1) / 2 - ox, (z0 + z1) / 2 - oz, len / 2, width / 2, dx, dz, yOff]; return m;
  }
  W.ribbon = ribbon;

  // Off-thread Web Worker Terrain Heightfield Refiner (eliminates streaming micro-stutter!)
  let tWorker = null, tJobId = 1;
  const tPending = new Map();
  W.initTerrainWorker = () => {
    if (tWorker || typeof Worker === 'undefined') return;
    try {
      tWorker = new Worker('/js/terrain_worker.js');
      tWorker.onmessage = (ev) => {
        const { id, pos, nrm, uv, col } = ev.data;
        const rec = tPending.get(id);
        if (!rec) return;
        tPending.delete(id);
        if (!rec.geo || !rec.geo.attributes || !rec.geo.attributes.position) return;
        rec.geo.setAttribute('position', new Z.S.BufferAttribute(pos, 3));
        rec.geo.setAttribute('normal', new Z.S.BufferAttribute(nrm, 3));
        rec.geo.setAttribute('uv', new Z.S.BufferAttribute(uv, 2));
        rec.geo.setAttribute('color', new Z.S.BufferAttribute(col, 3));
        if (rec.c && rec.c.cuts.length && Z.Under) Z.Under.cut(rec.geo, rec.c.cuts, rec.c.ox, rec.c.oz);
        rec.geo.computeBoundingSphere();
      };
      tWorker.onerror = () => { tWorker = null; };
    } catch (e) { tWorker = null; }
  };

  // buildChunk is a generator: each yield is a safe point where streaming can pause until the next frame
  function* buildChunkGen(cx, cz) {
    if (!tWorker) W.initTerrainWorker();
    const inf = chunkInfo(cx, cz), r = rng(hash(cx, cz, SEED) ^ 0x9e3779b9), th = W.theme;
    const ox = cx * CH, oz = cz * CH;
    const c = { cx, cz, key: cx + ',' + cz, biome: inf.biome, group: new Z.S.Group(), cols: [], site: null, slots: [], emitters: [], fires: [], dispose: [], loot: [], buildings: [], dyn: [], cuts: [], ox, oz };
    c.group.position.set(ox, 0, oz);
    if (W.gen >= 5) { c.zone = inf.zone; c.weeds = []; }
    // terrain (off-thread worker refinement for non-spawn chunks while immediate coarse mesh prevents pop-in!)
    const seg = W.chunkSeg, geo = Z.Geo.plane(CH, CH, seg, seg); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, nrm = geo.attributes.normal, uv = geo.attributes.uv, col = new Float32Array(pos.count * 3), n = new Z.M.Vector3();
    const urban = inf.biome === 'town' || inf.biome === 'city';
    if (tWorker && (Math.abs(cx) > 1 || Math.abs(cz) > 1)) {
      // Sample lightweight height buffer (with 1-cell border) & offload normal + fbm vertex-color math to Web Worker!
      const stride = seg + 3, step = CH / seg;
      const heights = new Float32Array(stride * stride);
      for (let iz = -1; iz <= seg + 1; iz++) {
        const wz = oz - CH * 0.5 + iz * step;
        for (let ix = -1; ix <= seg + 1; ix++) {
          const wx = ox - CH * 0.5 + ix * step;
          heights[(iz + 1) * stride + (ix + 1)] = heightAt(wx, wz);
        }
        if ((iz & 3) === 3) yield;
      }
      // Populate fast immediate positions so collision/rendering is instant on frame 0
      for (let i = 0; i < pos.count; i++) {
        const ix = i % (seg + 1), iz = (i / (seg + 1)) | 0;
        pos.setY(i, heights[(iz + 1) * stride + (ix + 1)]);
        nrm.setXYZ(i, 0, 1, 0);
        uv.setXY(i, (pos.getX(i) + ox) / 3.6, -(pos.getZ(i) + oz) / 3.6);
        col[i * 3] = 0.85; col[i * 3 + 1] = 0.85; col[i * 3 + 2] = 0.82;
      }
      const jid = tJobId++;
      tPending.set(jid, { geo, c }); c.tJob = jid;
      tWorker.postMessage({ id: jid, ox, oz, CH, seg, seed: SEED, urban, snow: th.snow || 0, heights }, [heights.buffer]);
    } else {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + ox, z = pos.getZ(i) + oz; pos.setY(i, heightAt(x, z));
        W.normalAt(x, z, n); nrm.setXYZ(i, n.x, n.y, n.z);
        uv.setXY(i, x / 3.6, -z / 3.6); // one ground tile every 3.6 m
        const m = fbm(x * 0.05, z * 0.05, 3, N2), slope = 1 - n.y;
        let tint = 0.72 + m * 0.5 - slope * 1.5;
        if (urban) tint *= 0.8;
        let rr = tint * (1.02 + (m - 0.5) * 0.2), gg = tint, bb = tint * 0.95;
        if (th.snow > 0) { const s = th.snow * smooth(0.25, 0.05, slope) * (0.75 + m * 0.4); rr = lerp(rr, 2.4, s); gg = lerp(gg, 2.45, s); bb = lerp(bb, 2.6, s); }
        col[i * 3] = rr; col[i * 3 + 1] = gg; col[i * 3 + 2] = bb;
      }
    }
    geo.setAttribute('color', new Z.S.BufferAttribute(col, 3));
    const ground = new Z.S.Mesh(geo, W.M.ground); ground.receiveShadow = true; c.group.add(ground); c.dispose.push(geo);
    yield;

    const statics = new Z.S.Group(); c.group.add(statics);
    const avoid = [];
    const keep = [];
    const sleepD = [];
    const sleep = []; // destructible trees, rocks, crates and bales: baked with the rest, woken into a live object when first hit
    c.keep = keep; c.late = [];
    const addCol = (cl) => W.addCol(cl, c.cols);
    c.addCol = addCol;
    // fenced farm site
    if (inf.site) {
      const s = inf.site, a = yield* AREA[s.type](r);
      const lx = s.x - ox, lz = s.z - oz;
      a.group.position.set(lx, s.base, lz); a.group.rotation.y = s.theta; statics.add(a.group);
      const cth = Math.cos(s.theta), sth = Math.sin(s.theta);
      const toW = (px, pz) => [s.x + px * cth + pz * sth, s.z - px * sth + pz * cth];
      const toL = (x, z) => { const dx = x - s.x, dz = z - s.z; return [dx * cth - dz * sth, dx * sth + dz * cth]; };
      const st = W.siteState.get(c.key) || { open: true, openT: 1 }; // sites start open: no paid gates
      const site = { key: c.key, type: s.type, x: s.x, z: s.z, base: s.base, toW, toL, state: st, label: a.gateLabel, gateMat: a.gateMat, gateAnim: a.gateAnim };
      for (const cl of a.cols) {
        if (cl.t === 'c') { const [x, z] = toW(cl.x, cl.z); addCol({ t: 'c', x, z, r: cl.r, y0: s.base - 0.3, y1: s.base + (cl.h || 2), mat: cl.mat }); }
        else if (cl.t === 'obb') { const [x, z] = toW(cl.x, cl.z); addCol(W.makeOBB(x, z, cl.w, cl.d, (cl.yaw || 0) + s.theta, s.base - 0.3, s.base + (cl.h || 2), cl.mat)); }
        else { const [ax, az] = toW(cl.x0, cl.z0), [bx, bz] = toW(cl.x1, cl.z1); addCol({ t: 'b', x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz), y0: s.base - 0.3, y1: s.base + (cl.h || 2.5), mat: cl.mat }); }
      }
      const [gx0, gz0] = toW(HALF - 0.3, -GATE_Z), [gx1, gz1] = toW(HALF + 0.3, GATE_Z);
      site.gateCol = addCol({ t: 'b', x0: Math.min(gx0, gx1), x1: Math.max(gx0, gx1), z0: Math.min(gz0, gz1), z1: Math.max(gz0, gz1), y0: s.base - 0.3, y1: s.base + 2.4, mat: a.gateMat, off: st.open });
      const [px, pz] = toW(HALF + 1.4, 0); site.gatePos = new Z.M.Vector3(px, s.base + 1.2, pz);
      site.portalOut = toW(HALF + 1.8, 0); site.portalIn = toW(HALF - 1.8, 0);
      site.gateGroup = a.gate;
      if (st.open) { for (let k = 0; k < 40; k++) a.gateAnim(1, 0.1); }
      for (const sl of a.slots) { const [x, z] = toW(sl.x, sl.z); c.slots.push({ x, z, y: s.base, rot: sl.rot + s.theta, site }); }
      for (const L of a.lights) { const [x, z] = toW(L.x, L.z); c.emitters.push({ x, y: s.base + L.y, z, color: new Z.M.Color(L.color), i: L.i, d: L.d, flick: L.flick }); }
      c.site = site;
      avoid.push([s.x, s.z, HALF * 1.45 + 2], [px, pz, 3]);
      keep.push(a.gate); site.keep = a.gate;
    }
    // roads (highways and town streets run along chunk centre lines)
    if (inf.roadEW) avoid.push(['ew', oz, urban ? 9 : 5.5]);
    if (inf.roadNS) avoid.push(['ns', ox, urban ? 9 : 5.5]);
    if (inf.rail) avoid.push(['ew', oz, urban ? 9 : 5.5]);
    const free = (x, z, rad) => {
      if (Math.hypot(x, z) < 5) return false;
      const rv = W.riverInfo(x, z);
      if (rv.dist < rv.hw + rad + 1.8) return false;
      for (const a of avoid) {
        if (a[0] === 'ew') { if (Math.abs(z - a[1]) < a[2] + rad) return false; continue; }
        if (a[0] === 'ns') { if (Math.abs(x - a[1]) < a[2] + rad) return false; continue; }
        if (Math.hypot(x - a[0], z - a[1]) < rad + a[2]) return false;
      }
      return true;
    };
    const G2 = W.gen >= 2;
    // how steep the ground is (rise over run) across a patch of radius d
    const slopeAt = (x, z, d = 1) => Math.hypot(heightAt(x + d, z) - heightAt(x - d, z), heightAt(x, z + d) - heightAt(x, z - d)) / (2 * d);
    // round 10 (generator 2): a spot must also be off building lots and roads' pavement, out of the river's shallow
    // flood water and not too steep for what goes there
    // a town block next door builds its houses right up to the shared edge (porches and steps can reach over it), so
    // keep a strip along that edge clear; this only reads the neighbours' kind, so it never depends on load order
    const nbUrban = G2 ? [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => { const b = chunkInfo(cx + i, cz + j).biome; return b === 'town' || b === 'city'; }) : null;
    const nearTown = (x, z, rad) => { const m = 4 + rad, hx = CH / 2 - m; return (nbUrban[0] && x - ox > hx) || (nbUrban[1] && ox - x > hx) || (nbUrban[2] && z - oz > hx) || (nbUrban[3] && oz - z > hx); };
    const fits = (x, z, rad, maxSlope) => free(x, z, rad) && (!G2 || (!Z.Town.covered(c, x, z) && !nearTown(x, z, rad) && W.waterAt(x, z) == null && slopeAt(x, z, Math.max(0.6, rad * 0.7)) < maxSlope));
    const spot = (rad, tries = 30, maxSlope = 0.45) => { for (let k = 0; k < tries; k++) { const x = ox + (r() - 0.5) * (CH - 2), z = oz + (r() - 0.5) * (CH - 2); if (fits(x, z, rad, maxSlope)) { avoid.push([x, z, rad]); return [x, z]; } } return null; };
    // near a point: a normal spread of `sigma` metres around (cx, cz), kept inside the chunk
    const gauss = () => { const u = Math.max(1e-6, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2831853 * v); };
    const spotNear = (cx0, cz0, sigma, rad, tries = 14, maxSlope = 0.45) => {
      for (let k = 0; k < tries; k++) {
        const x = clamp(cx0 + gauss() * sigma, ox - CH / 2 + 1, ox + CH / 2 - 1), z = clamp(cz0 + gauss() * sigma, oz - CH / 2 + 1, oz + CH / 2 - 1);
        if (fits(x, z, rad, maxSlope)) { avoid.push([x, z, rad]); return [x, z]; }
      }
      return null;
    };
    // Places where people left things (generator 2): road verges, outside a farm's gate, yard slots, a camp. Crates,
    // barrels, lamps and parked cars go by these instead of anywhere in the open.
    const anchors = [];
    const anchorSpot = (rad, d0, d1, tries = 16, maxSlope = 0.3, pick = null) => {
      const pool = pick ? anchors.filter(pick) : anchors;
      if (!pool.length) return null;
      for (let k = 0; k < tries; k++) {
        const a = pool[(r() * pool.length) | 0];
        let x, z, yaw;
        if (a.road) { // along the verge, beside the road and lined up with it
          const u = (r() - 0.5) * (CH - 6), side = r() < 0.5 ? -1 : 1, off = a.half + d0 + r() * (d1 - d0);
          x = a.x + a.dx * u - a.dz * side * off; z = a.z + a.dz * u + a.dx * side * off; yaw = a.yaw + (r() < 0.5 ? 0 : Math.PI);
        } else {
          const ang = r() * 6.2831853, d = d0 + r() * (d1 - d0);
          x = a.x + Math.cos(ang) * d; z = a.z + Math.sin(ang) * d; yaw = a.yaw;
        }
        if (Math.abs(x - ox) > CH / 2 - 1 || Math.abs(z - oz) > CH / 2 - 1) continue;
        if (fits(x, z, rad, maxSlope)) { avoid.push([x, z, rad]); return [x, z, yaw]; }
      }
      return null;
    };
    c.spot = spot; c.free = free; c.avoid = avoid; c.r = r; c.statics = statics; c.ox = ox; c.oz = oz;
    // Props sit on the ground they stand on: wide things (crates, bales, cars, rocks) are set by the lowest point under
    // their footprint so no corner hangs over a slope, and vehicles also pitch and roll to the ground under their wheels.
    const _pb = new Z.M.Box3();
    const addProp = (obj, x, z, colInfo, yOff = 0, how, destructKind) => {
      obj.position.x = 0; obj.position.z = 0; const y0 = obj.position.y; obj.position.y = 0; obj.updateMatrixWorld(true);
      const foot = obj.userData.foot; if (foot) { foot.rotation.copy(obj.rotation); foot.updateMatrixWorld(true); } // a new model that must stand exactly where the old one did
      _pb.setFromObject(foot || obj);
      const ex = Math.max(Math.abs(_pb.min.x), Math.abs(_pb.max.x)), ez = Math.max(Math.abs(_pb.min.z), Math.abs(_pb.max.z));
      let gy = heightAt(x, z);
      if (G2 && (how === 'tilt' || how === 'rest')) {
        // Round 10: rest on the slope. Pitch and roll to the ground under the footprint (limited for crates and
        // bales, freer for rocks and cars), then lower until no corner hangs in the air; a little of the base sinks in.
        const yaw = obj.rotation.y, cc = Math.cos(yaw), ss = Math.sin(yaw);
        let L = obj.userData.halfLen, Wd = obj.userData.halfWid;
        if (!L || !Wd) { obj.rotation.y = 0; obj.updateMatrixWorld(true); _pb.setFromObject(obj); obj.rotation.y = yaw; L = Math.max(-_pb.min.x, _pb.max.x) * 0.9; Wd = Math.max(-_pb.min.z, _pb.max.z) * 0.9; }
        const hf = heightAt(x + L * cc, z - L * ss), hb = heightAt(x - L * cc, z + L * ss), hl = heightAt(x + Wd * ss, z + Wd * cc), hr = heightAt(x - Wd * ss, z - Wd * cc);
        const lim = obj.userData.tiltLim || (how === 'tilt' ? 0.35 : 0.2);
        const rz = clamp(Math.atan2(hf - hb, 2 * L), -lim, lim) + (how === 'tilt' ? obj.rotation.z * 0.3 : 0), rx = clamp(-Math.atan2(hl - hr, 2 * Wd), -lim, lim);
        obj.rotation.order = 'YXZ'; obj.rotation.z = rz; obj.rotation.x = rx;
        const sz = Math.sin(rz) * L, sx = Math.sin(rx) * Wd;
        gy = Math.min(hf - sz, hb + sz, hl + sx, hr - sx) - (obj.userData.embed != null ? obj.userData.embed : 0.02);
      } else if (G2 && destructKind === 'tree') {
        // Round 10: a tree stands on the ground at its trunk, not at the lowest point under its crown (which buried
        // trunks metres deep on river banks); it sinks in just enough that the uphill side of the trunk has no gap
        const tr = 0.4;
        gy = Math.min(gy, heightAt(x + tr, z), heightAt(x - tr, z), heightAt(x, z + tr), heightAt(x, z - tr)) + 0.12;
      } else if (how === 'tilt') {
        const yaw = obj.rotation.y, cc = Math.cos(yaw), ss = Math.sin(yaw), L = obj.userData.halfLen || 1.6, Wd = obj.userData.halfWid || 0.8;
        const hf = heightAt(x + L * cc, z - L * ss), hb = heightAt(x - L * cc, z + L * ss), hl = heightAt(x + Wd * ss, z + Wd * cc), hr = heightAt(x - Wd * ss, z - Wd * cc);
        obj.rotation.order = 'YXZ'; obj.rotation.z = Math.atan2(hf - hb, 2 * L) + obj.rotation.z * 0.3; obj.rotation.x = -Math.atan2(hl - hr, 2 * Wd);
        gy = Math.min((hf + hb) / 2, (hl + hr) / 2) - 0.02;
      } else if (Math.max(ex, ez) > 0.45) {
        for (const [a, b] of [[_pb.min.x, _pb.min.z], [_pb.max.x, _pb.min.z], [_pb.min.x, _pb.max.z], [_pb.max.x, _pb.max.z]]) gy = Math.min(gy, heightAt(x + a, z + b));
        gy -= 0.02;
      } else gy -= 0.05;
      obj.position.x = x - ox; obj.position.z = z - oz; obj.position.y = y0 + gy + yOff; statics.add(obj);
      if (obj.userData.tree) Z.Trees.place(obj, x, z); // which tree of the library stands here
      let col = null, more = null;
      if (colInfo) {
        const cy = heightAt(x, z);
        if (colInfo.w && colInfo.d) {
          col = addCol(W.makeOBB(x, z, colInfo.w, colInfo.d, obj.rotation.y || 0, cy - 0.25, cy + colInfo.h, colInfo.mat));
        } else {
          col = addCol({ t: 'c', x, z, r: colInfo.r, y0: cy - 0.3, y1: cy + colInfo.h, mat: colInfo.mat });
          if (colInfo.more) { const cc = Math.cos(obj.rotation.y), ss = Math.sin(obj.rotation.y); more = colInfo.more.map(q => addCol({ t: 'c', x: x + q.x * cc + q.z * ss, z: z - q.x * ss + q.z * cc, r: q.r, y0: cy - 0.3, y1: cy + q.h, mat: colInfo.mat })); }
        }
      }
      if (destructKind && Z.Destruct && col) {
        const dk = typeof destructKind === 'object' ? destructKind : { kind: destructKind };
        const sleeps = W.bakeSleepers && SLEEP_KINDS.has(dk.kind) && canSleep(obj);
        (sleeps ? sleep : keep).push(obj);
        const d = Z.Destruct.register({
          kind: dk.kind || 'prop', name: dk.name, mat: colInfo.mat, x, y: gy, z,
          w: colInfo.w || (colInfo.r || 0.6) * 2, h: colInfo.h, d: colInfo.d || (colInfo.r || 0.6) * 2,
          yaw: obj.rotation.y || 0, mesh: obj, col, cols: more ? [col, ...more] : null, chunk: c, emitter: dk.emitter || null,
        });
        if (sleeps) obj.userData.sleepIdx = sleepD.push(d) - 1;
      }
      return col;
    };
    c.addProp = addProp;
    const addVehicle = (x, z, ry, forceState) => {
      // Three authentic post-apocalyptic vehicle states: ~35% totaled wreck (salvage), ~35% broken (needs repair), ~30% drivable!
      const roll = r();
      const old = forceState === 'dead', state = old ? 'wreck' : forceState || (roll < 0.35 ? 'wreck' : roll < 0.70 ? 'broken' : 'drivable');
      if (state !== 'wreck' && Z.Vehicles) {
        Z.Vehicles.spawn({ kind: r() < 0.45 ? 'truck' : 'sedan', state, x, z, yaw: ry, r, chunkKey: c.key });
        return;
      }
      const t = r() < 0.7 ? W.makeCar(r) : W.makeTruck(r);
      t.rotation.y = ry; t.rotation.z = (r() - 0.5) * 0.05; addProp(t, x, z, null, 0, 'tilt');
      keep.push(t); if (Z.Overgrow) Z.Overgrow.car(t, x, z, urban);
      const cc = Math.cos(ry), ss = Math.sin(ry), gy = heightAt(x, z);
      const ob = t.userData.obb || { w: 4.4, d: 1.8, offX: 0, h: 1.6 };
      const vCol = addCol(W.makeOBB(x + ob.offX * cc, z - ob.offX * ss, ob.w, ob.d, ry, gy - 0.25, gy + ob.h, 'metal'));
      if (Z.Destruct) Z.Destruct.register({ kind: 'wreck', name: t.userData.burnt ? 'Burnt Wreck (Salvage)' : 'Totaled Wreck (Salvage)', mat: 'metal', x: x + ob.offX * cc, y: gy, z: z - ob.offX * ss, w: ob.w, h: ob.h, d: ob.d, yaw: ry, mesh: t, cols: [vCol], chunk: c });
      if (t.userData.burnt && r() < 0.5 && !old) { // (one of a long dead queue burnt out years ago)
        const y = gy + 1.0; c.fires.push(new Z.M.Vector3(x, y, z)); c.emitters.push({ x, y: y + 0.4, z, color: new Z.M.Color(0xff6a20), i: 2.2, d: 12, flick: 0.6 }); }
    };
    c.addVehicle = addVehicle;
    yield;
    if (inf.roadEW || inf.roadNS) yield* Z.Town.roads(c, inf, urban);
    yield;
    if (inf.rail) yield* Z.Rail.build(c, inf, urban); // round 11j
    if (urban) yield* Z.Town.buildBlockGen(c, inf);
    else if (W.gen >= 6 && inf.country && Z.Country) yield* Z.Country.buildGen(c, inf);
    for (const f of c.late) { yield; f(); } c.late = null;
    if (W.gen >= 12 && inf.subway && Z.Under) yield* Z.Under.subway(c, inf);
    if (W.gen >= 11 && Z.StreetProps) yield* Z.StreetProps.build(c, inf, urban); // round 11g: street and yard props
    if (W.gen >= 16 && Z.Wild) yield* Z.Wild.build(c, inf, urban); // round 15
    if (urban && Z.Overgrow) yield* Z.Overgrow.build(c, inf); // polish 2: green over the streets and walls, only to look at
    yield;
    // Animated Reflective River Strip + Walkable/Drivable Road Bridges wherever this chunk intersects the river!
    const rX0 = W.riverCenterX(oz - CH * 0.5), rX1 = W.riverCenterX(oz), rX2 = W.riverCenterX(oz + CH * 0.5);
    const rMinX = Math.min(rX0, rX1, rX2) - 12, rMaxX = Math.max(rX0, rX1, rX2) + 12;
    // Round 9: every chunk the river crosses gets water (farm sites and the start area too, where the riverbed used
    // to be dry), wide enough to reach the real bank; the terrain hides the part over dry ground
    if (rMaxX > ox - CH * 0.5 && rMinX < ox + CH * 0.5) {
      const zSteps = 20, xSteps = 14;
      const wPos = [], wShore = [], wIdx = [];
      for (let iz = 0; iz <= zSteps; iz++) {
        const wz = oz - CH * 0.5 + (iz / zSteps) * CH;
        const rv = W.riverInfo(W.riverCenterX(wz), wz);
        const span = rv.hw + W.WATER_REACH;
        for (let ix = 0; ix <= xSteps; ix++) {
          const u = ix / xSteps;
          const wx = rv.cx + (u * 2 - 1) * span, gw = heightAt(wx, wz), edge = ix === 0 || ix === xSteps;
          // where low flat ground runs on past the reach, the edge of the sheet dips under the ground and fades out,
          // so there is no hard step of water hanging in the air
          const sink = edge && gw < rv.waterY;
          wPos.push(wx - ox, sink ? gw - 0.12 : rv.waterY, wz - oz);
          wShore.push(sink ? 0 : rv.waterY - gw);
        }
      }
      for (let iz = 0; iz < zSteps; iz++) {
        for (let ix = 0; ix < xSteps; ix++) {
          const a = iz * (xSteps + 1) + ix, b = a + xSteps + 1;
          wIdx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const wg = new Z.S.BufferGeometry();
      wg.setAttribute('position', new Z.S.Float32BufferAttribute(wPos, 3));
      wg.setAttribute('aDepth', new Z.S.Float32BufferAttribute(wShore, 1));
      wg.setIndex(wIdx);
      wg.computeVertexNormals();
      const wm = new Z.S.Mesh(wg, W.waterMat);
      wm.name = 'riverWater'; wm.renderOrder = 2; wm.receiveShadow = false; wm.castShadow = false;
      c.group.add(wm); c.dispose.push(wg);
      // If an East-West road crosses the river in this chunk, build a solid timber-and-steel river bridge!
      if (inf.roadEW && Math.abs(rX1 - ox) < CH * 0.48) {
        const rv = W.riverInfo(rX1, oz);
        const bLen = (rv.hw + 4.5) * 2, bWid = 8.4, deckY = rv.waterY + 1.35;
        const bx = rX1 - ox, bz = 0;
        const deck = new Z.S.Mesh(boxGeo(bLen, 0.34, bWid, 0.4), W.M.wood);
        deck.position.set(bx, deckY - 0.17, bz); deck.castShadow = true; deck.receiveShadow = true; statics.add(deck);
        for (const sz of [-bWid * 0.5 + 0.18, bWid * 0.5 - 0.18]) {
          const rail = new Z.S.Mesh(boxGeo(bLen, 0.95, 0.22, 0.5), W.M.concrete);
          rail.position.set(bx, deckY + 0.48, bz + sz); rail.castShadow = true; statics.add(rail);
          addCol({ t: 'b', x0: rX1 - bLen * 0.5, x1: rX1 + bLen * 0.5, z0: oz + sz - 0.15, z1: oz + sz + 0.15, y0: deckY, y1: deckY + 1.0, mat: 'concrete' });
        }
        for (const px of [-bLen * 0.34, 0, bLen * 0.34]) {
          for (const pz of [-bWid * 0.38, bWid * 0.38]) {
            const pier = new Z.S.Mesh(Z.Geo.cylinder(0.42, 0.52, 4.2, 10), W.M.concrete);
            pier.position.set(bx + px, deckY - 2.1, bz + pz); pier.castShadow = true; statics.add(pier);
          }
        }
        // round 11c, step 2 (world generator 7): out in the country, some bridges are covered: board walls with a
        // gap for light, posts, and a gable roof; open at both ends
        if (W.gen >= 7 && !urban && hash(cx, cz, SEED ^ 0xb41d) % 3 !== 0) {
          const g = new Z.S.Group(), M = W.M, wh = 3.2, y0 = deckY + 1.0;
          const addB = (geo, mat, x, y, z) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
          for (const sz of [-bWid * 0.5 + 0.12, bWid * 0.5 - 0.12]) {
            addB(boxGeo(bLen, 0.9, 0.1, 0.33), M.barn, bx, y0 + 0.45, bz + sz);
            addB(boxGeo(bLen, wh - 1.5, 0.1, 0.33), M.barn, bx, y0 + 1.5 + (wh - 1.5) / 2, bz + sz);
            for (let px = -bLen / 2; px <= bLen / 2 + 0.01; px += bLen / Math.max(2, Math.round(bLen / 3))) addB(boxGeo(0.22, wh + 1.0, 0.22, 0.5), M.wood, bx + px, deckY + (wh + 1.0) / 2, bz + sz);
            addCol({ t: 'b', x0: rX1 - bLen * 0.5, x1: rX1 + bLen * 0.5, z0: oz + sz - 0.1, z1: oz + sz + 0.1, y0: deckY, y1: deckY + wh + 1.0, mat: 'wood' });
          }
          const up = 1.6, half = bWid / 2 + 0.4, slope = Math.hypot(half, up), ang = Math.atan2(up, half);
          for (const s2 of [-1, 1]) { const rf = addB(boxGeo(bLen + 0.8, 0.08, slope + 0.1, 0.5), M.roof, bx, deckY + wh + 1.0 + up / 2, bz + s2 * half / 2); rf.rotation.x = s2 * ang; }
          for (const ex of [-bLen / 2, bLen / 2]) {
            const tri = Z.Geo.path(); tri.moveTo(-bWid / 2, 0); tri.lineTo(bWid / 2, 0); tri.lineTo(0, up); tri.lineTo(-bWid / 2, 0);
            const tg = Z.Geo.extrude(tri, { depth: 0.14, bevelEnabled: false }); tg.translate(0, 0, -0.07);
            const m = addB(tg, M.barn, bx + ex, deckY + wh + 1.0, bz); m.rotation.y = Math.PI / 2;
            addB(boxGeo(0.2, 0.3, bWid, 0.5), M.wood, bx + ex, deckY + wh + 0.85, bz);
          }
          mergeGroupByMat(g); g.userData.cullRadius = bLen / 2 + 4; statics.add(g);
          c.coveredBridge = { x: rX1, z: oz, len: bLen, deckY };
        }
        // Walkable/drivable bridge deck + smooth approach ramps on both banks
        addCol({ t: 'f', x0: rX1 - bLen * 0.5, x1: rX1 + bLen * 0.5, z0: oz - bWid * 0.5, z1: oz + bWid * 0.5, y: deckY });
        const bankL = heightAt(rX1 - bLen * 0.5 - 3.5, oz), bankR = heightAt(rX1 + bLen * 0.5 + 3.5, oz);
        const rL = new Z.S.Mesh(boxGeo(4.2, 0.28, bWid, 0.4), W.M.asphalt);
        rL.position.set(bx - bLen * 0.5 - 1.9, (bankL + deckY) * 0.5 - 0.1, bz); rL.rotation.z = Math.atan2(deckY - bankL, 4.0); statics.add(rL);
        const rR = new Z.S.Mesh(boxGeo(4.2, 0.28, bWid, 0.4), W.M.asphalt);
        rR.position.set(bx + bLen * 0.5 + 1.9, (bankR + deckY) * 0.5 - 0.1, bz); rR.rotation.z = Math.atan2(bankR - deckY, 4.0); statics.add(rR);
        addCol({ t: 'r', x0: rX1 - bLen * 0.5 - 4.0, x1: rX1 - bLen * 0.5, z0: oz - bWid * 0.5, z1: oz + bWid * 0.5, axis: 'x', dir: 1, ya: bankL, yb: deckY, mat: 'concrete' });
        addCol({ t: 'r', x0: rX1 + bLen * 0.5, x1: rX1 + bLen * 0.5 + 4.0, z0: oz - bWid * 0.5, z1: oz + bWid * 0.5, axis: 'x', dir: -1, ya: bankR, yb: deckY, mat: 'concrete' });
      }
    }
    yield;
    // Guarantee 1 operational vehicle AND 1 broken repairable vehicle near starting chunk (0,0)
    if (cx === 0 && cz === 0 && Z.Vehicles) {
      const p1 = spot(3.6, 50); if (p1) addVehicle(p1[0], p1[1], r() * 6.28, 'drivable');
      const p2 = spot(3.6, 50); if (p2) addVehicle(p2[0], p2[1], r() * 6.28, 'broken');
    }

    // yard slots for stations (decided by the stations module)
    const nYard = cx === 0 && cz === 0 ? 4 : urban ? 1 : 2;
    for (let i = 0; i < nYard; i++) {
      let p = null;
      if (cx === 0 && cz === 0) { const a = i * Math.PI / 2 + 0.6, d = 8 + r() * 4; p = [Math.cos(a) * d, Math.sin(a) * d]; avoid.push([p[0], p[1], 2.5]); }
      else p = spot(2.5);
      if (p) c.slots.push({ x: p[0], z: p[1], y: heightAt(p[0], p[1]), rot: r() * Math.PI * 2, site: null });
    }
    // a burning barrel (a camp) and a wooden lamp post at p
    const fireBarrel = (p) => { const b = W.makeBarrel(r); addProp(b, p[0], p[1], b.userData.col); const y = heightAt(p[0], p[1]) + 1.25; const coal = new Z.S.Mesh(Z.Geo.circle(0.36, 14), W.M.ember); coal.rotation.x = -Math.PI / 2; coal.position.set(p[0] - ox, y - 0.06, p[1] - oz); c.group.add(coal); c.dispose.push(coal.geometry); c.fires.push(new Z.M.Vector3(p[0], y, p[1])); c.emitters.push({ x: p[0], y: y + 0.5, z: p[1], color: new Z.M.Color(0xff7a2a), i: 2.6, d: 15, flick: 0.5 }); };
    const lampPost = (p) => { const lp = new Z.S.Group(); const pole = new Z.S.Mesh(boxGeo(0.16, 4.2, 0.16, 1), W.M.wood); pole.position.y = 2.1; lp.add(pole); const armm = new Z.S.Mesh(boxGeo(0.9, 0.1, 0.1, 1), W.M.wood); armm.position.set(0.4, 4.0, 0); lp.add(armm); const shade = new Z.S.Mesh(Z.Geo.cone(0.32, 0.22, 16, 1, true), W.M.iron); shade.position.set(0.8, 3.8, 0); lp.add(shade); const bulb = new Z.S.Mesh(Z.Geo.sphere(0.09, 10, 8), W.M.lampGlass); bulb.position.set(0.8, 3.7, 0); lp.add(bulb); lp.traverse(m => { if (m.isMesh) m.castShadow = true; }); W.mergeGroupByMat(lp); const em = { x: p[0] + 0.8, y: heightAt(p[0], p[1]) + 3.55, z: p[1], color: new Z.M.Color(0xffb066), i: 2.0, d: 18, flick: 0.04 }; c.emitters.push(em); addProp(lp, p[0], p[1], { r: 0.2, h: 4.2, mat: 'wood' }, 0, null, { kind: 'lamp', name: 'Wooden Lamp Post', emitter: em }); };
    // countryside props by biome
    const woods = inf.biome === 'forest' ? 1 : urban ? 0.1 : smooth(0.45, 0.7, fbm(ox * 0.006 + 7, oz * 0.006, 3, N2)) * 0.5;
    const nTrees = Math.round((urban ? 2 : 3) + woods * (inf.biome === 'forest' ? 18 : 10));
    if (!G2) {
      for (let i = 0; i < nTrees; i++) {
        const p = spot(1.2); if (!p) continue;
        const pine = r() < th.pine;
        const t = pine ? W.makePine(r, 7 + r() * 8) : W.makeTree(r, 5 + r() * 6);
        addProp(t, p[0], p[1], t.userData.col, -0.2, null, 'tree');
        yield;
      }
      yield;
      if (!urban) {
        if (r() < 0.5) { const p = spot(1.5); if (p) fireBarrel(p); }
        if (r() < 0.35 || (cx === 0 && cz === 0)) { const p = spot(1); if (p) lampPost(p); }
        if (r() < 0.35) { const p = spot(3.2); if (p) addVehicle(p[0], p[1], r() * 6); }
        for (let i = 0, n = (r() * 4) | 0; i < n; i++) {
          const p = spot(1.2); if (!p) continue;
          const k = 1 + ((r() * 3) | 0);
          const ry0 = r() * 1.5, s0 = 0.8 + r() * 0.5;
          let topY = 0;
          for (let j = 0; j < k; j++) {
            const s = j === 2 ? s0 * (0.7 + r() * 0.25) : j === 1 ? 0.75 + r() * 0.45 : s0;
            const cr = W.makeCrate(s);
            cr.rotation.y = ry0 + (r() - 0.5) * 0.12;
            if (j === 2) {
              // Top stacked crate gets its OWN rotated OBB collider & independent destructible registration!
              cr.position.set(p[0] - ox, topY + s / 2, p[1] - oz);
              statics.add(cr);
              const topCol = addCol(W.makeOBB(p[0], p[1], s, s, cr.rotation.y, topY, topY + s, 'wood'));
              if (Z.Destruct) {
                keep.push(cr);
                Z.Destruct.register({ kind: 'crate', mat: 'wood', x: p[0], y: topY, z: p[1], w: s, h: s, d: s, yaw: cr.rotation.y, mesh: cr, col: topCol, chunk: c });
              }
              continue;
            }
            cr.position.y = s / 2;
            const off = j === 1 ? (s0 + s) / 2 + 0.03 : 0;
            addProp(cr, p[0] + Math.cos(ry0) * off, p[1] - Math.sin(ry0) * off, { ...cr.userData.col, h: s }, 0, null, 'crate');
            if (j === 0) topY = cr.position.y + s / 2;
          }
        }
        for (let i = 0, n = (r() * 4) | 0; i < n; i++) { const p = spot(1.4); if (!p) continue; const b = W.makeBale(r); b.rotation.y = r() * 6; addProp(b, p[0], p[1], b.userData.col, 0, null, 'bale'); }
      }
      for (let i = 0, n = 1 + ((r() * (urban ? 2 : 5)) | 0); i < n; i++) { const p = spot(1.4); if (!p) continue; const m = W.makeRock(r, 0.4 + r() * 1.1); addProp(m, p[0], p[1], m.userData.col, 0, null, 'rock'); yield; }
    } else {
      // Round 10 (generator 2): things stand where people and nature would put them. Trees grow in groves, rocks
      // lie in clusters half bedded in the soil, crates and barrels sit by roads, gates and yards, cars are pulled
      // over on the verge, and bales lie in rows in open fields.
      const ROAD_HALF = urban ? 9 : 5.5;
      if (inf.roadEW) anchors.push({ road: true, x: ox, z: oz, dx: 1, dz: 0, half: ROAD_HALF, yaw: 0 });
      if (inf.roadNS) anchors.push({ road: true, x: ox, z: oz, dx: 0, dz: 1, half: ROAD_HALF, yaw: Math.PI / 2 });
      if (c.site && c.site.portalOut) {
        // just outside the farm's gate, past the space kept clear around the fence
        const s = c.site, gx = s.portalOut[0] - s.x, gz = s.portalOut[1] - s.z, gl = Math.hypot(gx, gz) || 1, d = HALF * 1.45 + 4.5;
        anchors.push({ x: s.x + gx / gl * d, z: s.z + gz / gl * d, yaw: Math.atan2(-gz, gx) });
      }
      for (const sl of c.slots) if (!sl.site) anchors.push({ x: sl.x, z: sl.z, yaw: sl.rot, slot: true });
      if (!anchors.length) { const p = spot(2.5, 30, 0.2); if (p) anchors.push({ x: p[0], z: p[1], yaw: r() * 6.28, camp: true }); }
      const notRoad = a => !a.road;
      // trees: one or two groves, most trees within a few metres of a grove's heart, a few scattered alone
      const groves = [];
      for (let g = 0, nG = woods > 0.6 ? 3 : 1 + (r() < 0.5 ? 1 : 0); g < nG; g++) groves.push([ox + (r() - 0.5) * (CH - 8), oz + (r() - 0.5) * (CH - 8), 3.5 + r() * 3]);
      // round 15 (generator 16): how wooded a spot is comes from the land's own noise there, not from its block, so a
      // wood thins out over some twenty metres instead of ending at a block's straight edge
      const fT = 0.62 - th.forest * 0.2, thick = W.gen >= 16 && !urban ? (x, z) => 0.1 + 0.9 * smooth(fT - 0.035, fT + 0.03, fbm(x / CH * 0.17 + th.forestOff, z / CH * 0.17, 3, N1)) : null;
      for (let i = 0; i < (thick ? Math.max(nTrees, 22) : nTrees); i++) {
        const gv = groves[i % groves.length];
        const p = r() < 0.75 ? (spotNear(gv[0], gv[1], gv[2], 1.2, 14, 0.6) || spot(1.2, 30, 0.6)) : spot(1.2, 30, 0.6);
        if (!p) continue;
        if (thick && r() > (inf.biome === 'forest' ? Math.max(0.35, thick(p[0], p[1])) : Math.max(nTrees / 22, thick(p[0], p[1])))) { avoid.pop(); continue; }
        const pine = r() < th.pine;
        const t = pine ? W.makePine(r, 7 + r() * 8) : W.makeTree(r, 5 + r() * 6);
        addProp(t, p[0], p[1], t.userData.col, -0.2, null, 'tree');
        yield;
      }
      yield;
      if (!urban) {
        // a burning barrel where people camped: by a road, a gate or a yard, on level ground
        if (r() < 0.5) { const p = anchorSpot(1.5, 2.5, 7, 16, 0.2); if (p) fireBarrel(p); }
        // lamp posts stand at the roadside or by a gate
        if (r() < 0.35 || (cx === 0 && cz === 0)) { const p = anchorSpot(1, 0.6, 1.8, 16, 0.35) || spot(1); if (p) lampPost(p); }
        // a car pulled over on the verge, lined up with the road; with no road, near the farm or yard on flat ground
        if (r() < 0.35) {
          const p = anchorSpot(1.6, 1.7, 3.2, 20, 0.16, a => a.road) || anchorSpot(1.6, 6, 12, 16, 0.16, notRoad) || spot(3.2, 30, 0.16);
          if (p) {
            const yaw = (p.length > 2 ? p[2] : r() * 6.28) + (r() - 0.5) * 0.12;
            avoid.push([p[0] + Math.cos(yaw) * 2, p[1] - Math.sin(yaw) * 2, 1.4], [p[0] - Math.cos(yaw) * 2, p[1] + Math.sin(yaw) * 2, 1.4]);
            addVehicle(p[0], p[1], yaw);
          }
        }
        // crate stacks by gates, yards and camps (and the odd one at a roadside)
        for (let i = 0, n = (r() * 4) | 0; i < n; i++) {
          const p = anchorSpot(1.2, 1.5, 5, 16, 0.25, r() < 0.8 ? notRoad : null) || anchorSpot(1.2, 1.5, 5, 16, 0.25);
          if (!p) continue;
          const k = 1 + ((r() * 3) | 0);
          const ry0 = p[2] + (r() - 0.5) * 0.5, s0 = 0.8 + r() * 0.5;
          let base = null;
          for (let j = 0; j < k; j++) {
            const s = j === 2 ? s0 * (0.7 + r() * 0.25) : j === 1 ? 0.75 + r() * 0.45 : s0;
            const cr = W.makeCrate(s);
            cr.rotation.y = ry0 + (r() - 0.5) * 0.12;
            if (j === 2) {
              // the top crate sits square on the bottom one, tipped with it
              cr.rotation.order = 'YXZ'; cr.rotation.set(base.rotation.x, cr.rotation.y, base.rotation.z, 'YXZ');
              const up = new Z.M.Vector3(0, 1, 0).applyQuaternion(base.quaternion);
              cr.position.set(base.position.x + up.x * (s0 + s) / 2, base.position.y + up.y * (s0 + s) / 2, base.position.z + up.z * (s0 + s) / 2);
              const wx = cr.position.x + ox, wz = cr.position.z + oz, y0 = cr.position.y - s / 2;
              statics.add(cr);
              const topCol = addCol(W.makeOBB(wx, wz, s, s, cr.rotation.y, y0, y0 + s, 'wood'));
              if (Z.Destruct) {
                keep.push(cr);
                Z.Destruct.register({ kind: 'crate', mat: 'wood', x: wx, y: y0, z: wz, w: s, h: s, d: s, yaw: cr.rotation.y, mesh: cr, col: topCol, chunk: c });
              }
              continue;
            }
            cr.position.y = s / 2; cr.userData.tiltLim = 0.15;
            const off = j === 1 ? (s0 + s) / 2 + 0.03 : 0;
            addProp(cr, p[0] + Math.cos(ry0) * off, p[1] - Math.sin(ry0) * off, { ...cr.userData.col, h: s }, 0, 'rest', 'crate');
            if (j === 0) base = cr;
          }
        }
        // bales lie in rows in open fields
        if (inf.biome === 'field' && r() < 0.6) {
          const p0 = spot(1.4, 30, 0.2);
          if (p0) {
            const ang = r() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang), n = 2 + ((r() * 4) | 0);
            avoid.pop();
            for (let i = 0; i < n; i++) {
              const x = p0[0] + ca * (i - (n - 1) / 2) * 1.7, z = p0[1] - sa * (i - (n - 1) / 2) * 1.7;
              if (!fits(x, z, 0.8, 0.22)) continue;
              avoid.push([x, z, 0.8]);
              const b = W.makeBale(r); b.rotation.y = ang + (r() - 0.5) * 0.2; b.userData.tiltLim = 0.15;
              addProp(b, x, z, b.userData.col, 0, 'rest', 'bale');
            }
          }
        }
      }
      // rocks: a cluster around one big stone, each bedded a fifth of its height into the soil and tipped with the slope
      {
        const n = 1 + ((r() * (urban ? 2 : 5)) | 0), cen = spot(1.4, 30, 0.7);
        if (cen) {
          avoid.pop();
          for (let i = 0; i < n; i++) {
            const big = i === 0, sz = big ? 0.8 + r() * 0.7 : 0.3 + r() * 0.5;
            const p = big ? (fits(cen[0], cen[1], 1.4, 0.7) ? (avoid.push([cen[0], cen[1], 1.4]), cen) : null) : spotNear(cen[0], cen[1], 2.5, sz * 0.9, 10, 0.7);
            if (!p) continue;
            const m = W.makeRock(r, sz);
            m.geometry.computeBoundingBox();
            const bb = m.geometry.boundingBox, hgt = bb.max.y - bb.min.y;
            m.userData.tiltLim = 0.4; m.userData.embed = 0;
            addProp(m, p[0], p[1], m.userData.col, -bb.min.y - 0.2 * hgt, 'rest', 'rock');
            yield;
          }
        }
      }
    }
    // Scatter realistic woodland ferns, bushes & field stones (baked into static chunk geometry = zero extra draw calls!)
    const nShrubs = Math.round((urban ? 3 : 10) + woods * 18);
    for (let i = 0; i < nShrubs; i++) {
      const sx = ox + (r() - 0.5) * (CH - 2), sz = oz + (r() - 0.5) * (CH - 2);
      if (!free(sx, sz, 0.5) || Z.Town.covered(c, sx, sz)) continue;
      const shS = 0.72 + r() * 0.75;
      if (Z.Trees && Z.Trees.on) { // round 9 (trees.js): a bush from the library, drawn with the woods
        const n = Z.Trees.shrub(r); (c.shrubs || (c.shrubs = [])).push(sx, sz, 0.85 * shS); (c.bushes || (c.bushes = [])).push({ x: sx, y: heightAt(sx, sz) - 0.04, z: sz, yaw: r() * 6.28, s: shS, v: Z.Trees.pickBush(sx, sz), tint: Z.Trees.tint(sx, sz), n });
        if (i % 6 === 5) yield; continue;
      }
      const sh = W.makeShrub(r, shS);
      (c.shrubs || (c.shrubs = [])).push(sx, sz, 0.85 * shS);
      sh.position.set(sx - ox, heightAt(sx, sz) - 0.04, sz - oz);
      sh.rotation.y = r() * 6.28;
      statics.add(sh);
      if (i % 6 === 5) yield;
    }
    // dynamic props (barrels you can knock over) are registered with the physics module
    // (generator 2: by roads, yards and camps, and only on fairly level ground)
    if (Z.Physics) for (let i = 0, n = (r() * (urban ? 4 : 3)) | 0; i < n; i++) { const p = G2 ? (anchorSpot(0.8, 1.2, 3.5) || spot(0.8, 30, 0.25)) : spot(0.8); if (p) c.dyn.push({ kind: r() < 0.25 ? 'gascan' : 'barrel', x: p[0], z: p[1], rot: r() * 6 }); }

    yield;
    // bake statics into per-material meshes (gates stay live)
    statics.updateMatrixWorld(true);
    c.group.updateMatrixWorld(true);
    const inv = new Z.M.Matrix4().copy(c.group.matrixWorld).invert();
    // trees that belong to a site (a yard's oak) go to the woods' batches too, not into the block's own meshes
    const still = [], extra = new Map(), more = (mat, n) => { if (n) extra.set(mat, (extra.get(mat) || 0) + n); };
    statics.traverse(o => { if (o.userData.tree && !sleep.includes(o) && !keep.includes(o)) still.push(o); });
    for (const o of still) { const t = o.userData.tree, p = o.getWorldPosition(new Z.M.Vector3()); Z.Trees.place(o, p.x, p.z); (c.trees || (c.trees = [])).push(Z.Trees.addItem(Z.Trees.itemOf(o))); more(W.M.bark, t.layout[0]); more(t.coni ? W.M.needles : W.M.leaves, t.layout[1]); o.parent.remove(o); }
    statics.traverse(o => { if (o.userData.wreck && !keep.includes(o)) keep.push(o); }); // cars share their shells, so they are cheaper left whole
    const flats = Z.Ground ? [] : null, baked = yield* bake(statics, keep.concat(sleep), inv, flats); if (flats) Z.Ground.store(c, flats);
    if (c.bushes) for (const b of c.bushes) { more(W.M.leaves || W.M.needles, b.n); (c.trees || (c.trees = [])).push(Z.Trees.addItem(b)); }
    for (const [mat, n] of extra) { // tests/layout.cjs still counts the corners these had when they were baked into the block
      let m = baked.find(q => q.material === mat); if (!m) { m = new Z.S.Mesh(new Z.S.BufferGeometry(), mat); m.visible = false; m.userData.layoutCount = n; baked.push(m); } else m.userData.layoutCount = n + m.geometry.attributes.position.count;
    }
    // trees sleep as instances in the woods' shared batches (trees.js) until they are hit
    const grown = sleep.filter(s => s.userData.tree);
    for (const s of grown) {
      const d = sleepD[s.userData.sleepIdx], it = Z.Trees.addItem(Z.Trees.itemOf(s)); (c.trees || (c.trees = [])).push(it);
      const wpos = new Z.M.Vector3(), wq = new Z.M.Quaternion(); s.getWorldPosition(wpos); s.getWorldQuaternion(wq);
      d.wake = () => { Z.Trees.dropItem(it); c.group.add(s); s.position.copy(wpos).sub(c.group.position); s.quaternion.copy(wq); s.updateMatrixWorld(true); };
      delete s.userData.sleepIdx;
    }
    if (grown.length) { const rest = sleep.filter(s => !s.userData.tree); sleep.length = 0; sleep.push(...rest); }
    if (sleep.length) {
      const sb = yield* bakeSleepers(sleep, inv);
      for (const m of sb.meshes) { c.group.add(m); c.dispose.push(m.geometry); }
      for (const s of sleep) {
        const d = sleepD[s.userData.sleepIdx], rs = sb.ranges.get(s);
        const wpos = new Z.M.Vector3(), wq = new Z.M.Quaternion(), ws = new Z.M.Vector3();
        s.getWorldPosition(wpos); s.getWorldQuaternion(wq); s.getWorldScale(ws);
        // on the first hit: hide this prop's part of the baked meshes and put the prop itself back in the chunk
        d.wake = () => {
          for (const rg of rs) collapseRange(rg);
          c.group.add(s);
          s.position.copy(wpos).sub(c.group.position); s.quaternion.copy(wq); s.scale.copy(ws);
          s.updateMatrixWorld(true);
        };
        delete s.userData.sleepIdx;
      }
    }
    for (const k of keep) {
      const wpos = new Z.M.Vector3(), wq = new Z.M.Quaternion(), ws = new Z.M.Vector3();
      k.getWorldPosition(wpos); k.getWorldQuaternion(wq); k.getWorldScale(ws);
      c.group.add(k);
      k.position.copy(wpos).sub(c.group.position); k.quaternion.copy(wq); k.scale.copy(ws);
    }
    c.group.remove(statics);
    for (const m of baked) { c.group.add(m); c.dispose.push(m.geometry); }
    if (c.cuts.length && Z.Under) { Z.Under.cut(geo, c.cuts, ox, oz); geo.computeBoundingSphere(); } // stairwells down through the ground
    c.group.userData.cullRadius = 46;
    c.group.userData.cullY = 8;
    if (c.tower) { c.group.userData.cullRadius = 46 + c.tower.TOP / 2; c.group.userData.cullY = 8 + c.tower.TOP / 2; } // round 11i: seen from its own roof too

    yield;
    // grass
    const gN = Math.round(Z.quality.grass * (urban ? 350 : 900 - woods * 300) * (1 - th.snow * 0.6));
    if (gN > 0) {
      const gm = new Z.S.InstancedMesh(W.grassGeo, W.grassMat, gN), o = new Z.S.Object3D(); let k = 0;
      for (let t = 0; t < gN * 3 && k < gN; t++) {
        const x = ox + (r() - 0.5) * CH, z = oz + (r() - 0.5) * CH;
        if (c.site) { const [lx, lz] = c.site.toL(x, z); const inside = Math.abs(lx) < HALF + 0.4 && Math.abs(lz) < HALF + 0.4; if (inside && (c.site.type === 'barn' || c.site.type === 'junkyard')) continue; }
        if (Z.Town.covered(c, x, z)) continue;
        if (W.riverInfo && W.riverInfo(x, z).inWater) continue;
        const cs = colsAt(x, z); let hit = false;
        if (cs) for (const cl of cs) {
          if (cl.off) continue;
          if (cl.t === 'c') { if (Math.hypot(x - cl.x, z - cl.z) < cl.r * 0.85) { hit = true; break; } }
          else if (cl.t === 'obb' || (cl.t === 'f' && cl.hx != null)) {
            const dx = x - cl.x, dz = z - cl.z;
            if (Math.abs(dx * cl.cos - dz * cl.sin) <= cl.hx && Math.abs(dx * cl.sin + dz * cl.cos) <= cl.hz) { hit = true; break; }
          } else if (x > cl.x0 && x < cl.x1 && z > cl.z0 && z < cl.z1) { hit = true; break; }
        }
        if (hit) continue;
        const patch = fbm(x * 0.08 + 3, z * 0.08, 3, N1);
        if (patch < 0.36 && r() < 0.85) continue;
        o.position.set(x - ox, heightAt(x, z) - 0.02, z - oz); o.rotation.set(0, r() * 6.28, 0);
        const s = 0.7 + r() * 0.7 + patch * 0.5; o.scale.set(s, s * (0.8 + r() * 0.5), s); o.updateMatrix(); gm.setMatrixAt(k++, o.matrix);
      }
      gm.count = k; gm.receiveShadow = true; gm.userData.layoutCount = 210; c.group.add(gm); c.grass = gm;
    }
    // round 11b: weeds pushing up through cracked roads and along kerbs (spots from Z.Town.roads)
    if (c.weeds && c.weeds.length && Z.quality.grass > 0) {
      const n = Math.min(c.weeds.length, Math.round(260 * Math.max(0.4, Z.quality.grass)));
      const wm = new Z.S.InstancedMesh(W.grassGeo, W.grassMat, n), o = new Z.S.Object3D();
      for (let k = 0; k < n; k++) {
        const [x, z, s, y] = c.weeds[k];
        o.position.set(x - ox, (y != null ? y : heightAt(x, z)) - 0.01, z - oz); o.rotation.set(0, (k * 2.39996) % 6.283, 0);
        o.scale.set(s, s * 0.9, s); o.updateMatrix(); wm.setMatrixAt(k, o.matrix);
      }
      wm.count = n; wm.receiveShadow = true; wm.userData.layoutCount = 210; c.group.add(wm); c.dispose.push(wm);
    }
    // Overhaul 8: flowers in the meadows and pebbles on bare ground, from their own random numbers
    // (nothing above takes a number less or more, so the world layout stays exactly the same)
    if (W.flowerGeo) {
      const cr = rng(hash(cx, cz, SEED) ^ 0x5eed0c1);
      const free = (x, z) => {
        if (c.site) { const [lx, lz] = c.site.toL(x, z); if (Math.abs(lx) < HALF + 0.4 && Math.abs(lz) < HALF + 0.4) return false; }
        if (Z.Town.covered(c, x, z)) return false;
        if (W.riverInfo) { const rv = W.riverInfo(x, z); if (rv.dist < rv.hw + 1.2) return false; }
        const cs = colsAt(x, z);
        if (cs) for (const cl of cs) {
          if (cl.off) continue;
          if (cl.t === 'c') { if (Math.hypot(x - cl.x, z - cl.z) < cl.r) return false; }
          else if (cl.t === 'obb' || (cl.t === 'f' && cl.hx != null)) { const dx = x - cl.x, dz = z - cl.z; if (Math.abs(dx * cl.cos - dz * cl.sin) <= cl.hx && Math.abs(dx * cl.sin + dz * cl.cos) <= cl.hz) return false; }
          else if (x > cl.x0 && x < cl.x1 && z > cl.z0 && z < cl.z1) return false;
        }
        return true;
      };
      const place = (geo, mat, n, test) => {
        if (n <= 0) return null;
        const im = new Z.S.InstancedMesh(geo, mat, n), o = new Z.S.Object3D(); let k = 0;
        for (let t = 0; t < n * 4 && k < n; t++) {
          const x = ox + (cr() - 0.5) * CH, z = oz + (cr() - 0.5) * CH, rs = cr(), ry = cr();
          if (!test(x, z) || !free(x, z)) continue;
          o.position.set(x - ox, heightAt(x, z) - 0.015, z - oz); o.rotation.set(0, ry * 6.28, 0);
          const sc = 0.75 + rs * 0.6; o.scale.set(sc, sc, sc); o.updateMatrix(); im.setMatrixAt(k++, o.matrix);
        }
        im.count = k; im.receiveShadow = true; im.visible = W.clutterOn; im.userData.decor = true; c.group.add(im);
        return im;
      };
      const q = Z.quality.grass || 0;
      c.flowers = place(W.flowerGeo, W.flowerMat, Math.round(q * (urban ? 12 : 70 - woods * 40) * (1 - th.snow)),
        (x, z) => fbm(x * 0.045 - 17, z * 0.045 + 9, 2, N2) > 0.52 && fbm(x * 0.08 + 3, z * 0.08, 3, N1) > 0.4);
      c.pebbles = place(W.pebbleGeo, W.pebbleMat, Math.round(q * (urban ? 40 : 90 + woods * 40)), () => cr() < 0.85);
      // Overhaul 16: loose cans, bottles and cardboard boxes in towns and round sites (litter.js makes them bodies)
      c.litter = [];
      const nl = Math.round((urban ? 16 : c.site ? 7 : cr() < 0.3 ? 2 : 0) * (q > 0 ? 1 : 0.5));
      for (let t = 0; t < nl * 4 && c.litter.length < nl; t++) {
        const x = ox + (cr() - 0.5) * CH, z = oz + (cr() - 0.5) * CH, kr = cr(), yaw = cr() * 6.28, lr = cr();
        if (!free(x, z)) continue;
        const kind = kr < 0.45 ? 0 : kr < 0.75 ? 1 : 2;
        c.litter.push({ x, z, kind, yaw, lie: lr < (kind === 0 ? 0.75 : 0.6) });
      }
    }
    return c;
  }

  function unloadChunk(c) {
    if (c.tJob) tPending.delete(c.tJob); // still waiting for its ground: forget it, or the whole block stays in memory
    if (Z.Batch) Z.Batch.forget(c);
    W.scene.remove(c.group);
    // crash fix: free the GPU buffers of everything the chunk drew (cars, crates, buildings and props kept live,
    // as well as the baked meshes); geometry marked shared stays
    Z.disposeObj(c.group);
    for (const g of c.dispose) g.dispose();
    for (const k of (c.site ? [c.site.keep] : [])) k.traverse(o => { if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    if (c.grass && c.grass.dispose) c.grass.dispose();
    if (c.flowers && c.flowers.dispose) c.flowers.dispose();
    if (c.pebbles && c.pebbles.dispose) c.pebbles.dispose();
    for (const cl of c.cols) W.removeCol(cl);
    if (c.trees) for (const it of c.trees) Z.Trees.dropItem(it);
    if (Z.Overgrow) Z.Overgrow.forget(c);
    if (c.caves && Z.Under) Z.Under.unloadChunk(c);
    if (c.tower && Z.High) Z.High.unloadChunk(c);
    if (c.site) { W.siteState.set(c.key, c.site.state); W.sites = W.sites.filter(s => s !== c.site); }
    if (c.buildings.length) W.buildings = W.buildings.filter(b => !c.buildings.includes(b));
    Z.Stations && Z.Stations.unloadChunk(c);
    Z.Physics && Z.Physics.unloadChunk(c);
    Z.Litter && Z.Litter.unloadChunk(c);
    Z.Harvest && Z.Harvest.unloadChunk(c);
    Z.Destruct && Z.Destruct.unloadChunk(c);
    Z.Vehicles && Z.Vehicles.unloadChunk(c);
    Z.POIs && Z.POIs.unloadChunk(c);
    Z.Campaign && Z.Campaign.unloadChunk && Z.Campaign.unloadChunk(c);
    Z.NPCs && Z.NPCs.unloadChunk && Z.NPCs.unloadChunk(c);
    W.emitters = W.emitters.filter(e => !c.emitters.includes(e));
    W.fires = W.fires.filter(f => !c.fires.includes(f));
  }

  // one chunk being built across frames (see W.stream's sliceMs)
  let job = null;
  function* chunkJob(cx, cz) {
    const c = yield* buildChunkGen(cx, cz);
    if (Z.Batch) yield* Z.Batch.join(c); // what never moves is joined into a few meshes before anyone sees it (batch.js)
    W.chunks.set(c.key, c); W.scene.add(c.group); if (Z.Turf) Z.Turf.chunkCame();
    yield;
    Z.POIs && Z.POIs.populateChunk && Z.POIs.populateChunk(c);
    yield;
    Z.NPCs && Z.NPCs.populateChunk && Z.NPCs.populateChunk(c);
    if (c.site) W.sites.push(c.site);
    if (c.tower && Z.High) Z.High.populateChunk(c);
    W.buildings.push(...c.buildings); if (Z.Map && Z.Map.learn) Z.Map.learn(c.buildings);
    W.emitters.push(...c.emitters.filter(e => !W.emitters.includes(e))); W.fires.push(...c.fires);
    yield;
    if (Z.Stations) yield* Z.Stations.populateChunkGen(c, rng(hash(cx, cz, SEED) ^ 0x51ed27));
    yield;
    Z.Physics && Z.Physics.populateChunk(c);
    Z.Litter && Z.Litter.populateChunk(c);
    Z.Wounds && Z.Wounds.populateChunk(c);
    return c;
  }
  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const finishJob = () => { if (!job) return; const g = job.gen; job = null; while (!g.next().done); };
  W.chunkJobKey = () => (job ? job.key : null);
  // Loads chunks around (px, pz), nearest first, at most `budget` per call. Without sliceMs each chunk is built
  // in one go (used while loading). With sliceMs a chunk is built in small steps and the call returns once it
  // has used about that many milliseconds, so walking into new ground never freezes a frame for long.
  W.stream = (px, pz, budget = 1, sliceMs, aheadX = 0, aheadZ = 0) => {
    const pcx = Math.round(px / CH), pcz = Math.round(pz / CH);
    if (sliceMs == null) finishJob();
    // a chunk whose build job is still filling it in stays until the job is done; it goes on a later call
    for (const [k, c] of W.chunks) if ((Math.abs(c.cx - pcx) > LOAD_R + 1 || Math.abs(c.cz - pcz) > LOAD_R + 1) && !(job && job.key === k)) { unloadChunk(c); W.chunks.delete(k); if (sliceMs != null && !(Math.abs(c.cx - pcx) > LOAD_R + 3 || Math.abs(c.cz - pcz) > LOAD_R + 3)) break; } // (one a frame while you walk)
    const want = [];
    for (let i = -LOAD_R; i <= LOAD_R; i++) for (let j = -LOAD_R; j <= LOAD_R; j++) { const k = (pcx + i) + ',' + (pcz + j); if (!W.chunks.has(k) && !(job && job.key === k)) want.push([pcx + i, pcz + j, aheadX || aheadZ ? Math.hypot((pcx + i) * CH - px - aheadX, (pcz + j) * CH - pz - aheadZ) + Math.max(Math.abs(i), Math.abs(j)) * CH * 0.6 : i * i + j * j]); } // what you are heading for comes first
    want.sort((a, b) => a[2] - b[2]);
    const t0 = nowMs();
    let built = 0, next = 0;
    while (built < budget) {
      if (!job) { if (next >= want.length) break; const [cx, cz] = want[next++]; job = { key: cx + ',' + cz, cx, cz, gen: chunkJob(cx, cz) }; }
      // the chunk you stand in is never left half built; its neighbours and a backlog get bigger slices
      const ring = Math.max(Math.abs(job.cx - pcx), Math.abs(job.cz - pcz));
      if (sliceMs == null || ring === 0) { finishJob(); built++; continue; }
      const slice = ring === 1 ? Math.max(sliceMs, 10) : want.length - next > 4 ? sliceMs * 1.3 : sliceMs;
      let done = false;
      const LOG = W.sliceLog; // (measuring only: how long each step between two pauses takes)
      do { const a = LOG ? nowMs() : 0; done = job.gen.next().done; if (LOG) LOG.push([nowMs() - a, job.key, (job.n = (job.n || 0) + 1)]); } while (!done && nowMs() - t0 < slice);
      if (!done) break;
      job = null; built++;
      if (nowMs() - t0 >= slice) break;
    }
    return want.length - next + (job ? 1 : 0);
  };
  W.chunkAt = (x, z) => W.chunks.get(Math.round(x / CH) + ',' + Math.round(z / CH));
  // Round 6: how well tall grass and bushes hide someone standing at (x, z), 0 (open) to 1 (deep in a bush).
  // Grass cover follows the same patches the grass is drawn in, but never the grass quality setting,
  // so zombies see you the same way on every graphics preset.
  W.coverAt = (x, z) => {
    const c = W.chunkAt(x, z);
    if (!c) return 0;
    let cov = 0;
    const sb = c.shrubs;
    if (sb) for (let i = 0; i < sb.length; i += 3) {
      const d = Math.hypot(x - sb[i], z - sb[i + 1]), rr = sb[i + 2];
      if (d < rr) cov = Math.max(cov, 1 - 0.35 * (d / rr));
    }
    if (cov >= 1 || c.biome === 'town' || c.biome === 'city') return cov;
    if (Z.Town.covered(c, x, z) || (W.riverInfo && W.riverInfo(x, z).inWater)) return cov;
    if (c.site && (c.site.type === 'barn' || c.site.type === 'junkyard')) {
      const [lx, lz] = c.site.toL(x, z);
      if (Math.abs(lx) < HALF + 0.4 && Math.abs(lz) < HALF + 0.4) return cov;
    }
    const snow = (W.theme && W.theme.snow) || 0;
    const patch = fbm(x * 0.08 + 3, z * 0.08, 3, N1);
    const g = smooth(0.42, 0.62, patch) * 0.65 * (1 - snow * 0.6);
    return Math.max(cov, g);
  };
  W.isLoaded = (x, z) => !!W.chunkAt(x, z);
  // round 11i: the ladder someone at p could take hold of ({x, z, y0, y1, nx, nz}: its foot, its top, the side you climb on)
  W.ladderAt = (p, reach = 0.75) => {
    let best = null, bd = reach;
    const look = (L) => { for (const l of L) {
      if (l.off || p.y < l.y0 - 0.5 || p.y > l.y1 + 0.4) continue;
      const d = Math.hypot(p.x - (l.x + l.nx * 0.38), p.z - (l.z + l.nz * 0.38)); if (d < bd) { bd = d; best = l; }
    } };
    for (const c of W.chunks.values()) if (c.ladders) look(c.ladders); look(W.built);
    return best;
  };
  // where a ladder you built lets you off: whatever floor lies at its top, straight on, behind you or to a side. Another ladder
  // standing on it is climbed on without stopping
  W.ladderTop = (l) => {
    for (const q of W.built) if (q !== l && Math.abs(q.y0 - l.y1) < 0.4 && Math.hypot(q.x - l.x, q.z - l.z) < 0.35) return { next: q };
    const y = l.y1 + 0.75; for (const [a, b] of [[-1, 0], [0, 1], [0, -1], [1, 0]]) for (const r of [0.72, 1.0]) { const cx = l.x + l.nx * (a > 0 ? 0.5 : 0), cz = l.z + l.nz * (a > 0 ? 0.5 : 0), x = cx + (l.nx * a + l.nz * b) * r, z = cz + (l.nz * a - l.nx * b) * r, g = W.groundAt(x, z, y); if (g > l.y1 - 0.5 && g < y + 0.1 && W.ceilingAt(x, z, g + 0.1) - g > 1.2) return { x, y: g, z }; }
    return null;
  };

  // ---------------------------------------------------------------- queries
  W.siteAt = (x, z) => { for (const s of W.sites) { const [lx, lz] = s.toL(x, z); if (Math.abs(lx) < HALF && Math.abs(lz) < HALF) return s; } return null; };
  W.buildingAt = (x, z) => { for (const b of W.buildings) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return b; return null; };
  // Point-in-footprint helper for AABBs & rotated OBBs / rotated floor slabs
  function inBoxXZ(c, x, z, pad = 0) {
    if (c.hx != null) {
      const dx = x - c.x, dz = z - c.z;
      return Math.abs(dx * c.cos - dz * c.sin) <= c.hx + pad && Math.abs(dx * c.sin + dz * c.cos) <= c.hz + pad;
    }
    return x >= c.x0 - pad && x <= c.x1 + pad && z >= c.z0 - pad && z <= c.z1 + pad;
  }
  // Walkable height under (x,z) for something whose feet are at y (terrain, floors, ramps, AND flat-topped crates/hoods/tables!)
  W.groundAt = (x, z, y) => {
    let g = heightAt(x, z); W.gcol = null; // gcol: what it was that holds you up, null on the land
    if (y === undefined) return g;
    if (Z.Under && Z.Under.count) { const k = Z.Under.at(x, z, y); if (k) g = k.y0; }
    const cs = colsAt(x, z);
    if (cs) for (const c of cs) {
      if (c.off) continue;
      if (c.t === 'f') {
        if (inBoxXZ(c, x, z) && c.y <= y + 0.55 && c.y > g) { g = c.y; W.gcol = c; }
      } else if (c.t === 'r') {
        if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) {
          let s = c.axis === 'x' ? (x - c.x0) / (c.x1 - c.x0) : (z - c.z0) / (c.z1 - c.z0); if (c.dir < 0) s = 1 - s;
          const top = c.ya + (c.yb - c.ya) * clamp(s, 0, 1); if (top <= y + 0.65 && top > g) { g = top; W.gcol = c; }
        }
      } else if (c.t === 'b' || c.t === 'obb') {
        // Allow standing/jumping cleanly onto crates, tables, counters, barriers, vehicle hoods, chests & low ledges!
        if (c.y1 <= y + 0.46 && c.y1 > g && c.y1 > c.y0 + 0.05 && inBoxXZ(c, x, z)) { g = c.y1; W.gcol = c; }
      } else if (c.t === 'c' && c.body && !c.body.small && c.y1 <= y + 0.46 && c.y1 > g && Math.hypot(x - c.x, z - c.z) < c.r) { g = c.y1; W.gcol = c; } // the top of a barrel (round 14)
    }
    return g;
  };
  // Ceiling above a point (for head bumps / jumping under floors & overhangs)
  W.ceilingAt = (x, z, y) => {
    let cy = Infinity; const cs = colsAt(x, z);
    if (cs) for (const c of cs) {
      if (c.off) continue;
      if (c.t === 'f' && inBoxXZ(c, x, z) && c.y - 0.25 > y + 0.2 && c.y - 0.25 < cy) cy = c.y - 0.25;
      else if ((c.t === 'b' || c.t === 'obb') && inBoxXZ(c, x, z) && c.y0 > y + 0.35 && c.y0 < cy) cy = c.y0;
    }
    return cy;
  };
  const overlapsY = (c, y, h, stepTol = 0.35) => y === undefined || !(c.y1 <= y + stepTol || c.y0 >= y + h);
  W.pushOut = (p, rad, y, h = 1.75, stepTol = 0.35) => {
    let hit = false;
    // 2 solver passes eliminate corner jitter where wall A pushes slightly into wall B
    for (let pass = 0; pass < 2; pass++) {
      const cs = colsAt(p.x, p.z); if (!cs) break;
      let passHit = false;
      for (const c of cs) {
        if (c.off || c.t === 'f' || c.t === 'r' || !overlapsY(c, y, h, stepTol)) continue;
        if (c.t === 'c') {
          const dx = p.x - c.x, dz = p.z - c.z, d2 = dx * dx + dz * dz, m = c.r + rad;
          if (d2 < m * m) {
            if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; }
            else { p.x = c.x + m; }
            hit = passHit = true;
          }
        } else if (c.t === 'obb') {
          const dx = p.x - c.x, dz = p.z - c.z;
          const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
          const clx = clamp(lx, -c.hx, c.hx), clz = clamp(lz, -c.hz, c.hz);
          const dlx = lx - clx, dlz = lz - clz, d2 = dlx * dlx + dlz * dlz;
          if (d2 < rad * rad) {
            let nlx = lx, nlz = lz;
            if (d2 > 1e-8) {
              const d = Math.sqrt(d2);
              nlx = clx + (dlx / d) * rad;
              nlz = clz + (dlz / d) * rad;
            } else {
              const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
              if (px < pz) nlx = (lx >= 0 ? 1 : -1) * (c.hx + rad);
              else nlz = (lz >= 0 ? 1 : -1) * (c.hz + rad);
            }
            p.x = c.x + nlx * c.cos + nlz * c.sin;
            p.z = c.z - nlx * c.sin + nlz * c.cos;
            hit = passHit = true;
          }
        } else {
          const cx = clamp(p.x, c.x0, c.x1), cz = clamp(p.z, c.z0, c.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
          if (d2 < rad * rad) {
            hit = passHit = true;
            if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + (dx / d) * rad; p.z = cz + (dz / d) * rad; }
            else { const l = p.x - c.x0, rr = c.x1 - p.x, b = p.z - c.z0, t = c.z1 - p.z, m = Math.min(l, rr, b, t); if (m === l) p.x = c.x0 - rad; else if (m === rr) p.x = c.x1 + rad; else if (m === b) p.z = c.z0 - rad; else p.z = c.z1 + rad; }
          }
        }
      }
      if (!passHit) break;
    }
    return hit;
  };
  W.blocked = (x, z, rad, y, h = 1.75, stepTol = 0.35) => {
    const cs = colsAt(x, z); if (!cs) return false;
    for (const c of cs) {
      if (c.off || c.t === 'f' || c.t === 'r' || !overlapsY(c, y, h, stepTol)) continue;
      if (c.t === 'c') { if (Math.hypot(x - c.x, z - c.z) < c.r + rad) return true; }
      else if (c.t === 'obb') {
        const dx = x - c.x, dz = z - c.z;
        const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
        const dlx = lx - clamp(lx, -c.hx, c.hx), dlz = lz - clamp(lz, -c.hz, c.hz);
        if (dlx * dlx + dlz * dlz < rad * rad) return true;
      } else {
        const cx = clamp(x, c.x0, c.x1), cz = clamp(z, c.z0, c.z1);
        const dx = x - cx, dz = z - cz;
        if (dx * dx + dz * dz < rad * rad) return true;
      }
    }
    return false;
  };

  // Ray against the world: terrain heightfield + circles + AABBs + rotated OBBs + floor slabs + ramps/stairs!
  // Returns {t, mat, normal, col}
  const _n = new Z.M.Vector3();
  W.ray = (o, d, maxD) => {
    let best = Infinity, mat = 'dirt', nx = 0, ny = 1, nz = 0, hitCol = null;
    let prev = 0;
    const under = Z.Under && Z.Under.count > 0; // cellars, tunnels and stairwells are open air inside the land
    for (let t = 0.35; t < maxD; t += 0.35 + t * 0.02) {
      const y = o.y + d.y * t;
      if (y < heightAt(o.x + d.x * t, o.z + d.z * t) && !(under && Z.Under.air(o.x + d.x * t, y, o.z + d.z * t))) {
        let a = prev, b = t;
        for (let i = 0; i < 7; i++) { const m = (a + b) / 2, my = o.y + d.y * m, mx = o.x + d.x * m, mz = o.z + d.z * m; if (my < heightAt(mx, mz) && !(under && Z.Under.air(mx, my, mz))) b = m; else a = m; }
        best = b; W.normalAt(o.x + d.x * b, o.z + d.z * b, _n); nx = _n.x; ny = _n.y; nz = _n.z; break;
      }
      prev = t;
    }
    const L = Math.min(maxD, best);
    const seen = new Set();
    // Walk grid cells along the ray (tight 0.35 * GRID stride guarantees no thin wall or corner cell is ever skipped!)
    const stride = GRID * 0.35;
    const steps = Math.ceil(L / stride) + 1;
    for (let s = 0; s <= steps; s++) {
      const tt = Math.min(s * stride, L), x = o.x + d.x * tt, z = o.z + d.z * tt;
      const cs = colsAt(x, z); if (!cs) continue;
      for (const cl of cs) {
        if (cl.off || seen.has(cl)) continue; seen.add(cl);
        let t = Infinity, cnx = 0, cny = 0, cnz = 0;
        if (cl.t === 'c') {
          const qx = o.x - cl.x, qz = o.z - cl.z, A = d.x * d.x + d.z * d.z;
          if (A > 1e-9) {
            const B = 2 * (qx * d.x + qz * d.z), C = qx * qx + qz * qz - cl.r * cl.r, D = B * B - 4 * A * C;
            if (D >= 0) {
              const t0 = (-B - Math.sqrt(D)) / (2 * A);
              if (t0 >= 0.02) {
                const y = o.y + d.y * t0;
                if (y >= cl.y0 && y <= cl.y1) { t = t0; cnx = (qx + d.x * t0) / cl.r; cnz = (qz + d.z * t0) / cl.r; }
              }
            }
          }
          // Also check flat top cap for shooting straight down at barrels/rocks/tanks
          if (t === Infinity && Math.abs(d.y) > 1e-6) {
            const capY = d.y < 0 ? cl.y1 : cl.y0;
            const tc = (capY - o.y) / d.y;
            if (tc >= 0.02 && tc < best) {
              const hx = o.x + d.x * tc - cl.x, hz = o.z + d.z * tc - cl.z;
              if (hx * hx + hz * hz <= cl.r * cl.r) { t = tc; cny = d.y < 0 ? 1 : -1; }
            }
          }
          if (t === Infinity) continue;
        } else if (cl.t === 'obb' || (cl.t === 'f' && cl.hx != null)) {
          const y0 = cl.t === 'f' ? cl.y - 0.25 : cl.y0, y1 = cl.t === 'f' ? cl.y : cl.y1;
          const qx = o.x - cl.x, qz = o.z - cl.z;
          const olx = qx * cl.cos - qz * cl.sin, olz = qx * cl.sin + qz * cl.cos;
          const dlx = d.x * cl.cos - d.z * cl.sin, dlz = d.x * cl.sin + d.z * cl.cos;
          let tmin = 0.02, tmax = Infinity, ax = 0, ok = true;
          const sl = [[olx, dlx, -cl.hx, cl.hx, 0], [o.y, d.y, y0, y1, 1], [olz, dlz, -cl.hz, cl.hz, 2]];
          for (const [oo, dd, lo, hi, axis] of sl) {
            if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) { ok = false; break; } continue; }
            let ta = (lo - oo) / dd, tb = (hi - oo) / dd; if (ta > tb) [ta, tb] = [tb, ta];
            if (ta > tmin) { tmin = ta; ax = axis; } if (tb < tmax) tmax = tb; if (tmin > tmax) { ok = false; break; }
          }
          if (!ok) continue;
          t = tmin;
          if (ax === 0) { const sgn = -Math.sign(dlx) || 1; cnx = sgn * cl.cos; cnz = -sgn * cl.sin; }
          else if (ax === 1) cny = -Math.sign(d.y) || 1;
          else { const sgn = -Math.sign(dlz) || 1; cnx = sgn * cl.sin; cnz = sgn * cl.cos; }
        } else if (cl.t === 'r') {
          // Exact ray intersection with solid staircase / door-step ramp wedge!
          const yMin = Math.min(cl.ya, cl.yb) - 0.28, yMax = Math.max(cl.ya, cl.yb) + 0.02;
          let tmin = 0.02, tmax = Infinity, ok = true;
          const sl = [[o.x, d.x, cl.x0, cl.x1], [o.y, d.y, yMin, yMax], [o.z, d.z, cl.z0, cl.z1]];
          for (const [oo, dd, lo, hi] of sl) {
            if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) { ok = false; break; } continue; }
            let ta = (lo - oo) / dd, tb = (hi - oo) / dd; if (ta > tb) [ta, tb] = [tb, ta];
            if (ta > tmin) tmin = ta; if (tb < tmax) tmax = tb; if (tmin > tmax) { ok = false; break; }
          }
          if (!ok || tmin >= best) continue;
          const span = Math.max(1e-4, cl.axis === 'x' ? (cl.x1 - cl.x0) : (cl.z1 - cl.z0));
          const slope = ((cl.yb - cl.ya) / span) * (cl.dir < 0 ? -1 : 1);
          const rampTop = (px, pz) => {
            let s = cl.axis === 'x' ? (px - cl.x0) / span : (pz - cl.z0) / span;
            if (cl.dir < 0) s = 1 - s;
            return cl.ya + (cl.yb - cl.ya) * clamp(s, 0, 1);
          };
          const h0x = o.x + d.x * tmin, h0y = o.y + d.y * tmin, h0z = o.z + d.z * tmin;
          if (h0y <= rampTop(h0x, h0z) + 0.02) {
            // Entered through the side/bottom solid mass of the stairs
            t = tmin;
            if (cl.axis === 'x') { cnx = -slope; cny = 1; } else { cnz = -slope; cny = 1; }
          } else {
            // Intersect with sloped top plane: y = baseRef + slope * coord
            const coord0 = cl.axis === 'x' ? o.x : o.z, dCoord = cl.axis === 'x' ? d.x : d.z;
            const ref = cl.axis === 'x' ? (cl.dir < 0 ? cl.x1 : cl.x0) : (cl.dir < 0 ? cl.z1 : cl.z0);
            const denom = d.y - slope * dCoord;
            if (Math.abs(denom) < 1e-7) continue;
            const tp = (cl.ya + slope * (coord0 - ref) - o.y) / denom;
            if (tp < tmin || tp > tmax) continue;
            t = tp;
            if (cl.axis === 'x') { cnx = -slope; cny = 1; } else { cnz = -slope; cny = 1; }
          }
        } else {
          const y0 = cl.t === 'f' ? cl.y - 0.25 : cl.y0, y1 = cl.t === 'f' ? cl.y : cl.y1;
          let tmin = 0.02, tmax = Infinity, ax = 0, ok = true;
          const sl = [[o.x, d.x, cl.x0, cl.x1, 0], [o.y, d.y, y0, y1, 1], [o.z, d.z, cl.z0, cl.z1, 2]];
          for (const [oo, dd, lo, hi, axis] of sl) {
            if (Math.abs(dd) < 1e-9) { if (oo < lo || oo > hi) { ok = false; break; } continue; }
            let ta = (lo - oo) / dd, tb = (hi - oo) / dd; if (ta > tb) [ta, tb] = [tb, ta];
            if (ta > tmin) { tmin = ta; ax = axis; } if (tb < tmax) tmax = tb; if (tmin > tmax) { ok = false; break; }
          }
          if (!ok) continue; t = tmin;
          if (ax === 0) cnx = -Math.sign(d.x) || 1; else if (ax === 1) cny = -Math.sign(d.y) || 1; else cnz = -Math.sign(d.z) || 1;
        }
        if (t < best) { best = t; mat = cl.mat || (cl.t === 'r' ? 'stone' : 'wood'); nx = cnx; ny = cny; nz = cnz; hitCol = cl; }
      }
    }
    return best < maxD ? { t: best, mat, normal: _n.set(nx, ny, nz).normalize(), col: hitCol } : null;
  };

  // assign pooled point lights to the nearest emitters
  const _tmp = [];
  W.updateLights = (px, pz, time, extra, py) => {
    _tmp.length = 0;
    const night = 1 - (W.dayness || 0) * 0.85;
    // Overhaul 12: rank lights by how much they light where you are (bright, wide and near first), not only by distance
    const score = (d, e) => d / Math.max(0.2, (e.i || 1) * (e.d || 10));
    for (const e of W.emitters) { const dy = py != null && Math.abs(e.y - py) > 3.5 ? (Math.abs(e.y - py) - 3.5) * 4 : 0, d = (e.x - px) ** 2 + (e.z - pz) ** 2 + dy * dy; if (d < 60 * 60) _tmp.push([d, e, score(d, e)]); }
    if (extra) for (const e of extra) { const d = (e.x - px) ** 2 + (e.z - pz) ** 2; _tmp.push([d, e, score(d, e)]); }
    _tmp.sort((a, b) => a[2] - b[2]);
    W.pool.forEach((l, i) => {
      const it = _tmp[i];
      if (!it) { l.intensity = 0; return; }
      const e = it[1];
      l.position.set(e.x, e.y, e.z); l.color.copy(e.color); l.distance = e.d;
      // fires flicker like flame (several uneven waves) and their light dances a little; lamps just shimmer
      const ph = e.x * 1.7 + e.z * 2.3;
      const fl = e.flick ? 1 - e.flick * (e.flick >= 0.3
        ? clamp(0.5 + 0.22 * Math.sin(time * 9.7 + ph) + 0.16 * Math.sin(time * 13.3 + ph * 1.3) + 0.12 * Math.sin(time * 23.1 + ph * 0.7) + 0.1 * Math.sin(time * 31.7 + ph * 2.1), 0, 1)
        : 0.5 + 0.5 * Math.sin(time * 17 + e.x) * Math.sin(time * 7.3 + e.z)) : 1;
      // an open fire lights a whole yard at night: the light comes from the middle of its flames, not from the embers
      const big = e.flick >= 0.3 && e.d >= 10, blaze = big ? 1 + 1.9 * (1 - (W.dayness || 0)) : 1; if (big) l.distance = e.d * 1.25;
      if (e.flick >= 0.3) l.position.set(e.x + Math.sin(time * 7.1 + ph) * 0.05, e.y + (big ? 0.5 : 0) + Math.sin(time * 11.3 + ph) * 0.06, e.z + Math.cos(time * 8.3 + ph) * 0.05);
      const dead = e.dead ? (Math.sin(time * 23 + e.x * 3) > 0.6 ? 1 : 0.05) : 1;
      l.intensity = e.i * blaze * fl * dead * clamp(1.5 - Math.sqrt(it[0]) / 40, 0, 1) * (e.always ? 1 : night);
    });
  };
})();
