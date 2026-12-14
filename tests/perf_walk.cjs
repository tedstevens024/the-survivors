// Streaming test: moves the player in a straight line at sprint speed for 90 s of Survival (seed 12345) and counts
// long frames, with chunk streaming given a real clock so its time slices work as in a browser. Also reports any
// frame where a chunk next to the player was not built yet. Headless frames run several times slower than a
// browser, so compare runs with each other, not with 60 fps. The game's random numbers are seeded (SEED, default 1),
// so zombies and loot are the same each run; streaming's real clock still varies a little. Run: node tests/perf_walk.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness({ realStreamClock: true, seed: +(process.env.SEED || 1) }); await H.boot();
  const Z = H.Z, G = Z.Game, P = G.P, W = Z.World;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 12345 });
  const speed = +(process.env.SPEED || 7), CH = W.CH, secs = +(process.env.SECS || 90);
  const x0 = P.pos.x, z0 = P.pos.z, dir = [Math.cos(0.4), Math.sin(0.4)];
  let t = 0, missing = 0;
  H.resetStats();
  await H.frames(60 * secs, undefined, (i) => {
    P.hp = 100; P.dead = false;
    if (i < 60) return;
    t += 1 / 60;
    const x = x0 + dir[0] * speed * t, z = z0 + dir[1] * speed * t;
    P.pos.set(x, W.heightAt(x, z) + 1.0, z); P.vel.set(0, 0, 0);
    const cx = Math.round(x / CH), cz = Math.round(z / CH);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if ((a || b) && !W.chunks.has((cx + a) + ',' + (cz + b))) missing++;
  });
  const f = H.frameTimes.slice(1), s = f.slice().sort((a, b) => a - b), cnt = (ms) => f.filter((x) => x > ms).length;
  console.log(JSON.stringify({ metres: Math.round(speed * t), framesOver50ms: cnt(50), framesOver100ms: cnt(100), p99ms: Math.round(s[Math.floor(s.length * 0.99)]), maxMs: Math.round(s[s.length - 1]), avgMs: H.stats().cpuMsAvg, neighbourChunksMissing: missing, errors: H.errors.length }));
  process.exit(H.errors.length ? 1 : 0);
})();
