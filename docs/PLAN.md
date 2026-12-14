# The Survivors: plan and handoff

Kept up to date by whoever works on the game next. Newest status first.

## Status (2026-12-14)

The full review is in `docs/REVIEW.md`. Steps 1 and 2 are done. Each tested step is pushed to `survivors-fixes` and then merged into `main` (the owner asked for that on 2026-12-14).

## How to test

```bash
npm install
npm test
```

`npm test` takes about 4 minutes. It boots the real game headlessly in jsdom, with fake WebGL2, canvas, audio and worker, then plays Survival and Arcade. It fails on:

- script errors
- NaN camera or uniform data
- a swarm during the landing grace period

It prints CPU time and draw calls per frame. It can't compile shaders or show pixels, so check visuals in a real browser with `npm run dev`.

## Done

**Step 1: quick fixes and a safety net**

- **Camera:** fixed one broken frame (NaN camera roll) at the start of every run. `G.strafeRoll` was read before it was set.
- **Name:** renamed what players see to The Survivors: page title, loading screen, title menu, launcher and `Start Game.bat`. The localStorage keys stay `hty_*`, so existing saves still load.
- **Landing grace period:** set by `G.GRACE`, 120 s in Survival and 45 s in Arcade. During it:
  - the director caps zombies at 8 in Survival and 12 in Arcade
  - nothing spawns near you
  - no director hordes come
  - new arrivals wander as walkers instead of hunting you
  - ecosystem hordes don't take physical form
  - predators ignore you
- **One shared zombie budget:** ecosystem hordes now respect the director's cap (`G.spawnCap` + 6).
- **Tests:** added `tests/harness.cjs` and `tests/smoke.cjs`.

Result: standing still at the Survival drop zone, the first zombie now reaches you after about 50 s instead of 17 s. Damage in the first minute fell from about 670 to about 30.

**Step 2: hitches**

- **Zombie bodies are reused.** Building a body (sculpt, paint, merge) took 50 to 100 ms per spawn. `zombie.js` now keeps 8 prebuilt bodies per type (`protoFor`, `ZM.instance`). Each spawn gets its own bones, skeleton and materials, and shares the prototype's geometry. Shared geometry is never disposed (`mesh.userData.sharedGeo`). `ZM.warmOne()` fills the cache one body at a time: every frame on the title screen, then every 0.3 s during the landing grace period. NPC humanoids use the same cache, so their bodies no longer leak.
- **New ground loads in slices.** `buildChunk` is now a generator (`buildChunkGen`) that yields between stages: terrain, roads, town block, river, each tree and rock, shrubs, baking and grass. `W.stream(px, pz, budget, sliceMs)` steps it for about `sliceMs` a frame (the game passes 6). The chunk you stand in is always built at once, its neighbours get 20 ms slices, and a backlog gets 1.5 times the slice. Without `sliceMs` (loading screens) chunks build in one go as before. `W.reset` finishes any half-built chunk first.
- **Nav field is cheaper.** `updateNav` called the terrain noise for every blocked cell. A world-anchored height cache (`navHeight`) cut it from 30 to 60 ms to 4 to 7 ms. `ZM.resetNavCache()` runs on a new seed.
- **Tests:** the harness now flags binding a deleted buffer or VAO, and `stats()` counts frames over 100 ms.

Result in a 100 s sprint test (`tests/walk.cjs`, Survival, seed 12345, headless): frames over 100 ms after the first 40 s went from 154 to 26. Average CPU per frame went from 19.7 to 16.4 ms.

What's left: one generator step can still be long when a town block is built (`Town.buildBlock` runs in one piece), and a missing neighbour chunk is built in 20 ms slices, so a fast vehicle can still cause a stutter. Splitting `buildBlock` and caching tree, rock and gun geometry (`W.makeRock`, `W.makeTree`, `GN.build`) are the next wins there.

## Next, in order

3. **Draw calls:** about 1,200 mesh draws per frame in the main pass. Merge each chunk's static props by material, and cull shadow casters harder. Skinned meshes are never frustum culled (`engine_gl.js`, the cull test returns true for `isSkinnedMesh`), so every zombie and NPC is drawn even behind you.
4. **Load time:** texture painting takes about 45 s headless. Speed up the noise in `util.js`, and cache the results in IndexedDB.
5. **Tidy-up**
   - double deletes of GPU buffers and VAOs when a run ends (harmless)
   - `Z.disposeObj` is called in several modules but never defined, so those meshes are never disposed
   - 47 unused variables
   - split `game.js` and `zombie.js`
   - trim `GAME_SUMMARY_AND_NOTES.md` to what's verified
