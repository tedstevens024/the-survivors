# The Survivors: plan and handoff

Kept up to date by whoever works on the game next. Newest status first.

## Status (2026-12-14)

The full review is in `docs/REVIEW.md`. Step 1 is done on branch `survivors-fixes`.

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

## Next, in order

2. **Hitches**
   - `Zombies.spawn` builds a new skinned mesh per zombie, which takes 50 to 550 ms. Pool and reuse meshes.
   - `World.stream` builds a whole chunk in one frame, which takes 80 to 250 ms. Spread the work over frames with a time budget.
   - `Zombies.updateNav` is heavy. Make it incremental.
3. **Draw calls:** about 1,200 mesh draws per frame in the main pass. Merge each chunk's static props by material, and cull shadow casters harder.
4. **Load time:** texture painting takes about 45 s headless. Speed up the noise in `util.js`, and cache the results in IndexedDB.
5. **Tidy-up**
   - double deletes of GPU buffers and VAOs when a run ends (harmless)
   - 47 unused variables
   - split `game.js` and `zombie.js`
   - trim `GAME_SUMMARY_AND_NOTES.md` to what's verified
