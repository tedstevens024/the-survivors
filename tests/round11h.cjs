// Checks for round 11h (world generator 12): underground. Cellars under some buildings, subway stations and tunnels
// under downtown, and prepper bunkers. Checks that the ground is really open there (feet, bullets, the drawn land),
// that every way through can be walked both ways, that nobody on top falls in, that zombies come down after you and up
// again, that it is dark below, and that older generators have none of it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
const PART = process.env.PART11H || 'a'; // a: every way through; b: bunkers and farms, light, the dead (round11h2.cjs)
let fails = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, W = Z.World, U = Z.Under, ZM = Z.Zombies, V = Z.M.Vector3, CH = W.CH;
  ok(W.GEN >= 12 && !!U, `the world generator is version 12 or later (${W.GEN})`);
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.onMenu = () => {}; G.onBoonReady = () => {};
  // a seed with a good downtown
  let seed = 0, best = 0;
  for (let s = 1; s < 60 && best < 4; s++) { G.newWorld(s, true, 12); if (!W.theme.hasCity) continue; let n = 0; for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) if (W.chunkInfo(x, z).subway === 'station') n++; if (n > best) { best = n; seed = s; } }
  G.newWorld(seed, true, 12);
  const P = G.P;
  // walk from node to node the way the player moves: small steps, walls push back, the ground carries you
  const walk = (a, b, tag) => {
    const p = new V(a[0], W.groundAt(a[0], a[2], a[1] + 0.3), a[2]), step = 0.12; let stuck = 0;
    for (let i = 0; i < 700; i++) {
      const dx = b[0] - p.x, dz = b[2] - p.z, d = Math.hypot(dx, dz); if (d < 0.3) return Math.abs(p.y - b[1]) < 0.7 ? '' : `${tag}: arrives at the wrong height (${p.y.toFixed(1)} not ${b[1].toFixed(1)})`;
      const ox = p.x, oz = p.z; p.x += dx / d * Math.min(step, d); p.z += dz / d * Math.min(step, d); W.pushOut(p, 0.32, p.y, 1.7);
      const g = W.groundAt(p.x, p.z, p.y); if (g < p.y - 0.9) return `${tag}: falls ${(p.y - g).toFixed(1)} m`; p.y = g;
      if (W.ceilingAt(p.x, p.z, p.y) - p.y < 1.15) return `${tag}: ceiling too low (${(W.ceilingAt(p.x, p.z, p.y) - p.y).toFixed(2)})`;
      if (Math.hypot(p.x - ox, p.z - oz) < step * 0.2) { if (++stuck > 12) return `${tag}: stuck at ${(p.x - W.chunkAt(p.x, p.z).ox).toFixed(1)}, ${(p.z - W.chunkAt(p.x, p.z).oz).toFixed(1)}, y ${p.y.toFixed(1)}`; } else stuck = 0;
    }
    return `${tag}: never arrives`;
  };
  const checkSys = (s, c) => { const bad = []; for (const [a, b] of s.links) for (const [p, q] of [[a, b], [b, a]]) { const m = walk(s.nodes[p], s.nodes[q], `${s.name} ${c.key} ${p}>${q}`); if (m) bad.push(m); } return bad; };
  const lots = { subway: 0, cellar: 0, bunker: 0 }, bad = []; let ways = 0, stations = [], cellars = [], kinds = {};
  const see = (cx, cz) => { W.stream(cx * CH, cz * CH, 99); for (const c of W.chunks.values()) { if (c.seen11h) continue; c.seen11h = true; for (const s of c.underSys || []) { lots[s.name]++; ways += s.links.length * 2; bad.push(...checkSys(s, c)); } if (c.landmark && c.landmark.station) stations.push({ c, st: c.landmark.station, key: c.key }); for (const b of c.buildings) if (b.cellar) { cellars.push({ b, c }); kinds[b.cellar.kind] = (kinds[b.cellar.kind] || 0) + 1; } } };

  console.log(`\nthe subway (seed ${seed}):`);
  const st = []; for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) if (W.chunkInfo(x, z).subway === 'station') st.push([x, z]);
  for (const [x, z] of st.slice(0, PART === 'a' ? 5 : 1)) see(x, z);
  ok(PART === 'b' || (lots.subway >= 6 && stations.length >= 3), `${stations.length} stations and ${lots.subway - stations.length} stretches of tunnel`);
  console.log('\ncellars:');
  ok(PART === 'b' || lots.cellar >= 5, `${lots.cellar} cellars (${JSON.stringify(kinds)})`);
  ok(!bad.length, `every way through can be walked both ways (${ways} walked)`); for (const m of bad.slice(0, 14)) console.log('       ' + m);

  console.log('\nthe ground is open, and only there:');
  const S = stations[stations.length - 1]; see(+S.key.split(',')[0], +S.key.split(',')[1]);
  const c = W.chunks.get(S.key), sta = c.landmark.station;
  ok(Math.abs(W.groundAt(sta.x + 0.5, sta.z, W.heightAt(sta.x + 0.5, sta.z) + 0.4) - W.heightAt(sta.x + 0.5, sta.z)) < 0.3, 'the street above a station is still solid');
  ok(Math.abs(W.groundAt(sta.platform[0], sta.platform[2], sta.yP + 0.2) - sta.yP) < 0.05, `the platform is ${(W.heightAt(sta.x, sta.z) - sta.yP).toFixed(1)} m down`);
  const eye = new V(sta.platform[0], sta.yP + 1.5, sta.platform[2]);
  const along = W.ray(eye, new V(0, 0, 1), 60), up = W.ray(new V(sta.x + 0.5, W.heightAt(sta.x + 0.5, sta.z) + 1.6, sta.z), new V(0, -1, 0), 10);
  ok(!along || along.t > 4, `you can see and shoot along the platform (${along ? along.t.toFixed(1) + ' m' : 'nothing in the way for 60 m'})`);
  ok(up && up.t < 2.2, 'a shot at the street still hits the street');
  // the drawn land: a hole over the stairs, none elsewhere
  const geo = c.group.children.find(m => m.geometry && m.geometry.userData.fullIndex).geometry, pos = geo.attributes.position, idx = geo.index.array || geo.index;
  const covers = (x, z) => { x -= c.ox; z -= c.oz; for (let i = 0; i < idx.length; i += 3) { const [a, b, d] = [idx[i], idx[i + 1], idx[i + 2]], ax = pos.getX(a), az = pos.getZ(a), bx = pos.getX(b), bz = pos.getZ(b), dx = pos.getX(d), dz = pos.getZ(d); const s1 = (bx - ax) * (z - az) - (bz - az) * (x - ax), s2 = (dx - bx) * (z - bz) - (dz - bz) * (x - bx), s3 = (ax - dx) * (z - dz) - (az - dz) * (x - dx); if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) return true; } return false; };
  let miss = 0, area = 0; for (let i = 0; i < 400; i++) { const x = c.ox - 19.9 + (i % 20) * 2.09, z = c.oz - 19.9 + ((i / 20) | 0) * 2.09, inCut = c.cuts.some(q => x > q[0] && x < q[1] && z > q[2] && z < q[3]); if (inCut) area++; if (covers(x, z) === inCut) miss++; }
  ok(area > 0 && miss === 0, `the land is drawn everywhere but over the openings (${area} of 400 spots open, ${miss} wrong)`);
  ok([...W.chunks.values()].every(k => k.group.children.length > 0), 'all blocks drawn');

  if (PART === 'b') {
  console.log('\ndown there:');
  let hold = null; const keep = () => { P.hp = 100; P.dead = false; P.bleed = 0; if (G.state === 'menu') G.state = 'play'; G.GRACE = 0; if (hold) { P.pos.set(hold[0], hold[1], hold[2]); P.vel.set(0, 0, 0); } };
  const wipe = () => { for (const z of ZM.list.slice()) ZM.remove(z, ZM.list.indexOf(z)); };
  G.hurtPlayer = () => {}; hold = sta.platform; for (let i = 0; i < 3; i++) await H.frames(40, undefined, keep);
  ok(U.inside && U.K > 0.9, `it is dark below (${U.K.toFixed(2)}, sky light ${W.hemi.intensity.toFixed(3)})`);
  ok(Math.abs(P.pos.y - sta.yP) < 0.3 && !P.inWater, 'you stay on the platform');
  ok(ZM.list.some(z => z.under), `the dead are there (${ZM.list.filter(z => z.under).length})`);
  // one from the street comes down, then you go up and it follows
  const chase = async (from, to, secs) => { wipe(); hold = to; await H.frames(8, undefined, keep); const z = ZM.spawn('runner', from[0], from[2], { y: from[1] }); z.hp = z.maxHp = 1e6; z.spec.limp = 0; z.pos.y = from[1]; let near = 99, lo = 99; for (let i = 0; i < secs * 60 && near > 2.2; i++) { await H.frames(1, undefined, () => { keep(); for (const q of ZM.list.slice()) if (q !== z) ZM.remove(q, ZM.list.indexOf(q)); z.state = 'chase'; z.memoryT = 20; z.hp = 1e6; }); near = Math.min(near, Math.hypot(z.pos.x - to[0], z.pos.y - to[1], z.pos.z - to[2])); lo = Math.min(lo, z.pos.y); } return { near, z }; };
  const top = sta.top, up2 = [top[0] + Math.sign(top[0] - sta.x) * 1, W.groundAt(top[0], top[2], top[1] + 0.3), top[2]];
  const d1 = await chase(up2, sta.platform, 32); ok(d1.near < 2.3, `a runner follows you from the street to the platform (came within ${d1.near.toFixed(1)} m, y ${d1.z.pos.y.toFixed(1)}, ${(d1.z.pos.x - sta.x).toFixed(1)}, ${(d1.z.pos.z - sta.z).toFixed(1)})`);
  const d2 = await chase(sta.platform, up2, 32); ok(d2.near < 2.3, `and back up to the street (came within ${d2.near.toFixed(1)} m, y ${d2.z.pos.y.toFixed(1)}, ${(d2.z.pos.x - sta.x).toFixed(1)}, ${(d2.z.pos.z - sta.z).toFixed(1)})`);
  { wipe(); hold = sta.platform; const cp = Z.NPCs.spawnUnit('survivors', up2[0], up2[2], { recruited: true }); cp.order = 'follow'; cp.pos.y = up2[1]; let near = 99, jump = 0, ly = cp.pos.y;
    for (let i = 0; i < 26 * 60 && near > 3.4; i++) { await H.frames(1, undefined, () => { keep(); wipe(); }); jump = Math.max(jump, Math.abs(cp.pos.y - ly)); ly = cp.pos.y; near = Math.min(near, Math.hypot(cp.pos.x - hold[0], cp.pos.y - hold[1], cp.pos.z - hold[2])); }
    ok(near <= 3.4 && jump < 1.4, `a companion comes down the stairs after you (came within ${near.toFixed(1)} m, biggest step ${jump.toFixed(2)} m)`); const k = Z.NPCs.units.indexOf(cp); if (k >= 0) { W.scene.remove(cp.mesh); Z.NPCs.units.splice(k, 1); } }
  const cel = cellars.find(q => W.chunks.has(q.c.key) && q.b.doors[0]); if (cel) { const q = cel.b.cellar; const d3 = await chase([q.top[0], q.top[1], q.top[2]], q.room, 14); ok(d3.near < 2.3, `one comes down a cellar's stairs (${d3.near.toFixed(1)} m)`); }

  console.log('\nbunkers:');
  let bk = null; for (let s = 1; s < 12 && !bk; s++) { G.newWorld(s, true, 12); for (let x = -9; x <= 9 && !bk; x++) for (let z = -9; z <= 9 && !bk; z++) { const i = W.chunkInfo(x, z); if (i.country && i.country.kind === 'bunker') bk = [x, z]; } }
  const n0 = bad.length; if (bk) see(bk[0], bk[1]);
  ok(lots.bunker > 0 && bad.length === n0, `a bunker can be walked down into and through (${lots.bunker})`); for (const m of bad.slice(n0, n0 + 8)) console.log('       ' + m);
  // a farm's cellar with storm doors
  let farm = null; for (let s = 1; s < 8 && !farm; s++) { G.newWorld(s, true, 12); for (let x = -9; x <= 9 && !farm; x++) for (let z = -9; z <= 9 && !farm; z++) { const i = W.chunkInfo(x, z); if (i.country && i.country.kind === 'farm') { const b0 = bad.length; see(x, z); const k = W.chunks.get(x + ',' + z); if (k && k.buildings.some(b => b.storm)) farm = bad.length === b0 ? 'ok' : bad.slice(b0, b0 + 5).join('\n       '); } } }
  ok(farm === 'ok', `a farmhouse has a root cellar with storm doors to the yard${farm === 'ok' ? '' : ': ' + farm}`);

  }
  G.newWorld(seed, true, 11); W.stream(st[0][0] * CH, st[0][1] * CH, 99);
  ok(U.count === 0 && !W.chunkInfo(st[0][0], st[0][1]).subway, 'older saves have nothing underground');
  ok(H.errors.length === 0, 'no errors' + (H.errors.length ? ': ' + H.errors.slice(0, 3).join(' | ') : ''));
  console.log(fails ? `\nFAIL (${fails})` : '\nPASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
