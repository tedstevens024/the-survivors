// Checks for the crash fix (round 9b). The game used to grow its graphics memory as you travelled (chunks, cars,
// crates, buildings and station props were dropped from the scene without giving their GPU buffers back), until the
// browser's GPU process gave up and the tab closed with no error. Now:
//  - unloading a chunk frees what it drew, and travelling far and coming back leaves memory where it started,
//  - anything not drawn for two minutes gives its buffers back (and uploads again if it is ever drawn again),
//  - a crash log in localStorage survives a reload, with heartbeats, errors and how the last session ended,
//  - a lost graphics context saves the run and reloads straight back into it.
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');

let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) fails++; };

(async () => {
  const H = makeHarness({ seed: 3 }); await H.boot();
  const Z = H.Z, THREE = H.w.THREE, G = Z.Game, W = Z.World, P = G.P, D = Z.Diag, R = G.renderer, w = H.w;
  ok(!!D && typeof D.snapshot === 'function', 'the crash log is loaded');
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.god = true;

  // ---------------------------------------------------------------- travelling does not grow memory
  const home = { x: P.pos.x, z: P.pos.z };
  const go = async (x, z) => { for (let i = 0; i < 14; i++) { P.pos.x = x; P.pos.z = z; P.pos.y = W.groundAt(x, z, 99) + 0.05; P.vel.set(0, 0, 0); await H.frames(20); } };
  // what is kept for a while in case you turn back (the far shapes of cars, guns that were lying about) goes after two
  // minutes out of use; count what stays after that
  const settled = async () => { await H.frames(3); const t = R._now; R._now += R.GEO_IDLE_MS + 1000; R._touchAt = -1e9; await H.frames(0); for (const rec of R._geoLive) if (rec.used > t - 500) rec.used = R._now; R._sweepGeo(); R._now = t; await H.frames(3); return H.liveCounts(); };
  await go(home.x + 1, home.z);
  const base = await settled();
  for (let lap = 0; lap < 2; lap++) {
    await go(home.x + 420, home.z + 60);
    await go(home.x - 300, home.z - 380);
    await go(home.x + 1, home.z);
  }
  const peak = H.liveCounts(), back = await settled(); console.log(`  (before the idle ones went: ${peak.buffer} buffers)`);
  const grow = (k) => (back[k] - base[k]) / Math.max(1, base[k]);
  base.buffers = base.buffer; base.vaos = base.vertexArray; back.buffers = back.buffer; back.vaos = back.vertexArray;
  ok(grow('buffers') < 0.25 && grow('vaos') < 0.25,
    `after two long trips and back, GPU buffers ${base.buffers} -> ${back.buffers}, VAOs ${base.vaos} -> ${back.vaos} (was about 3x before the fix)`);

  // ---------------------------------------------------------------- idle geometry gives its buffers back
  const geo = Z.Geo.bevelBox(1, 1, 1);
  const mesh = new Z.S.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x884422 }));
  { const c = G.cam, d = new Z.M.Vector3(); c.getWorldDirection(d); mesh.position.copy(c.position).addScaledVector(d, 3); mesh.frustumCulled = false; } W.scene.add(mesh);
  await H.frames(3);
  const rec = R._geoCache.get(geo);
  ok(rec && !rec.freed && R._geoLive.has(rec), 'a drawn geometry has GPU buffers');
  W.scene.remove(mesh);
  const freedBefore = R.gpuStats().freed;
  R._now += R.GEO_IDLE_MS + 1000; R._sweepGeo();
  ok(rec.freed && !R._geoLive.has(rec) && R.gpuStats().freed > freedBefore, 'after two idle minutes its buffers are freed');
  W.scene.add(mesh); await H.frames(3);
  const rec2 = R._geoCache.get(geo);
  ok(rec2 && !rec2.freed && R._geoLive.has(rec2) && H.errors.length === 0, 'drawn again later, it uploads again without errors');
  // something just out of view (behind you) keeps its buffers, so turning around costs nothing
  { const c = G.cam, d = new Z.M.Vector3(); c.getWorldDirection(d); mesh.position.copy(c.position).addScaledVector(d, -6); mesh.frustumCulled = true; }
  await H.frames(2);
  const rb = R._geoCache.get(geo); rb.used = -1e9; R._touchAt = -1e9;
  await H.frames(1);
  ok(rb.used > 0, 'a mesh behind the camera is still marked as in use');
  R._sweepGeo();
  ok(!rb.freed, 'so the idle sweep leaves it alone');
  W.scene.remove(mesh); Z.disposeObj(mesh);

  // ---------------------------------------------------------------- instanced draws stay inside their buffers
  // (found by running the game in real Chromium: the distant trees and houses asked for colours that were never
  // allocated, so the browser dropped those draws every frame with "vertex buffer is not big enough")
  let instBad = 0, instN = 0;
  W.scene.traverse((o) => { if (!o.isInstancedMesh) return; instN++; const m = o.instanceMatrix.array.length / 16, c = o.instanceColor ? o.instanceColor.array.length / 3 : Infinity; if (o.count > m || o.count > c) instBad++; });
  ok(instN > 0 && instBad === 0, `every instanced mesh has matrices and colours for all it draws (${instN} meshes)`);

  // ---------------------------------------------------------------- the crash log
  const snap = D.snapshot();
  ok(snap.state === 'play' && Number.isFinite(snap.zombies) && Number.isFinite(snap.npcs) && Number.isFinite(snap.chunks) && snap.gpu && Array.isArray(snap.pos),
    `a heartbeat records what the game was doing (${JSON.stringify(snap).slice(0, 140)})`);
  D.event('test', 'hello');
  const stored = JSON.parse(w.localStorage.getItem('survivors.diag'));
  ok(stored && stored.sessions.length >= 1 && stored.sessions[stored.sessions.length - 1].events.some(e => e.kind === 'test'), 'the log is kept in local storage, so it survives a reload');
  ok(/Session 1/.test(D.text()) && /test: hello/.test(D.text()), 'Settings can copy it out as text');

  // ---------------------------------------------------------------- losing the graphics context
  let reloaded = 0; D.reload = () => { reloaded++; };
  const ev = new w.Event('webglcontextlost', { cancelable: true });
  R.domElement.dispatchEvent(ev);
  ok(ev.defaultPrevented, 'a lost context is caught (the page asks for it back)');
  await H.frames(100);
  ok(reloaded === 1, 'and the game reloads');
  const slot = w.sessionStorage.getItem('survivors.resume');
  ok(slot != null, `the run was saved first (slot ${slot})`);
  ok(JSON.parse(w.localStorage.getItem('survivors.diag')).sessions.slice(-1)[0].events.some(e => e.kind === 'gl-lost'), 'and the loss is written to the crash log');

  // the next page load picks the run back up
  const ls = {}, ss = {};
  for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); ls[k] = w.localStorage.getItem(k); }
  for (let i = 0; i < w.sessionStorage.length; i++) { const k = w.sessionStorage.key(i); ss[k] = w.sessionStorage.getItem(k); }
  const H2 = makeHarness({ seed: 3, storage: { local: ls, session: ss } });
  await H2.boot();
  await H2.frames(60);
  const G2 = H2.Z.Game;
  ok(G2.state === 'play' && G2.isSurvival(), `after the reload the run continues from its save (state ${G2.state})`);
  ok(H2.Z.Diag.lastCrash === null, 'the reload counts as a recovery, not an unexpected end');

  const errs = H.errors.concat(H2.errors);
  ok(errs.length === 0, 'no script errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(fails ? `\n${fails} FAILED` : '\nall crash checks passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
