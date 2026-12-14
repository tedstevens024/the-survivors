// Hitch test: sprints through Survival for 100 s and counts long frames. Run: node tests/walk.cjs
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot();
  const Z = H.Z, G = Z.Game, P = G.P;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 12345 });
  const frames = []; let warmDoneAt = null;
  await H.frames(60 * 100, undefined, (i) => {
    P.hp = 100; P.dead = false;
    if (i === 60) { H.key('KeyW', true); H.key('ShiftLeft', true); }
    if (i % 600 === 300) H.mouse('mousemove', 0, 260, 0); // turn now and then so new ground keeps loading
    if (G.warmDone && warmDoneAt == null) warmDoneAt = i;
    frames.push(H.frameTimes[H.frameTimes.length - 1]);
  });
  const late = frames.slice(60 * 40);
  const cnt = (a, ms) => a.filter(x => x > ms).length;
  console.log(JSON.stringify({ all: { over50: cnt(frames, 50), over100: cnt(frames, 100), max: Math.round(Math.max(...frames)) }, after40s: { over50: cnt(late, 50), over100: cnt(late, 100), max: Math.round(Math.max(...late)) }, warmDoneAt, dist: Math.round(Math.hypot(P.pos.x, P.pos.z)), chunks: Z.World.chunks.size, stats: H.stats() }));
  process.exit(0);
})();
