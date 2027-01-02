# The Survivors: plan and handoff

Kept up to date by whoever works on the game next. Newest status first.

## Status (2026-12-26)

The full review is in `docs/REVIEW.md`. Steps 1 to 16 are done, and all five rounds of the 20-overhaul list (2026-12-14 to 12-15). The owner then chose tougher zombie senses and injuries (round 6, 2026-12-15), and round 7 shrank the sun and its glare. Round 8 (2026-12-16) fixed the white wall on the horizon and the sun glare from the owner's six screenshots. Round 9 (2026-12-16) made the water real: waves, shoreline, ripples, wading, swimming, diving and things that float. Round 9b fixed the silent crash (graphics memory leaking while travelling) and added a crash log. Round 9c made water reach every creature, and the desktop app (Electron) now builds ready-to-play Windows downloads on GitHub Releases. Round 10 placed things where they would really be. Round 10c (2026-12-23) fixed the desktop picture the owner reported (the 3D view not filling the window, white haze toward a low sun, ghosted outlines) and went out as download v1.0.3. Round 10b phases 1 to 3 (2026-12-23) put animals, people and zombies on one shared brain with learning. Round 11a steps 1 to 3 (2026-12-23, world generator 3) gave buildings a purpose (house, apartment, store, office, police station, firehouse, courthouse), furnished and lived-in rooms, and physical small things you can kick, knock over and pick up. Round 10b phase 4 (2026-12-23, world generator 4) added faction camps: about one town block in ten is held by raiders, survivors or the militia, sized by how many people live there, each with its own walls, gate, tents or containers, cook fire and watchtower. Round 11b (2026-12-23, generator 5) split towns into four zones (downtown, medium city, small town, country) with streets to match: downtown signals, zebra crossings and back alleys; Main Street parking and shops; homes on side streets; paved or gravel country roads; cracks, weeds, puddles and utility poles everywhere. Round 11c step 1 (generator 6) filled open country with farmsteads, cabins, abandoned homesteads and gas stations; step 2 (generator 7) added climbable fire lookouts, ranger stations, bunkers, greenhouses, smokehouses, sawmills, substations, piers with boathouses and covered bridges. Round 11d (generator 8) gave small towns their own buildings: general stores, diners, taverns, barbers, print shops, sporting goods, a town hall, Victorian and boarding houses, water towers, rail depots with grain elevators, and trailer parks. Round 11e (generator 9) gave the medium city groceries, hardware stores, auto shops, libraries, vet clinics, schools and rec centres along its arterials, colonial, ranch, duplex and garden-apartment homes, and strip malls, motels, self storage and gas stations. Round 11f (generator 10) gave downtown bodegas, department stores, banks, pharmacies, laundromats, pawn shops, fast food, hospitals, brownstones, housing projects and lofts, and parking garages and construction sites. Round 11g (generator 11) put street furniture on the sidewalks (hydrants, trash cans, newspaper boxes, benches, mailboxes, parking meters, bus shelters), scaffolding on some downtown fronts, yard things at homes and mailboxes, mile markers and culverts along country roads. Round 12 step 1 (2026-12-24) matched zombie and people steps to ground speed and went out as download v1.0.7. The rest of round 12 (2026-12-24) went out as download v1.0.8, and round 6 was play-checked, tuned and finished right after it. Next (owner, 2026-12-23: "dont skip any parts"): everything left out earlier (overhaul 9's layered branches and flat far trees, subway stations, rail lines, junkyards in towns, faction camps from the building kit, and whatever else `docs/WORLDGEN_SPEC.md` has that the game doesn't), then 13 and 14. The owner chose (2026-12-16) to stay code-only for graphics: no model files, push code-built detail as far as it goes. Each tested step is pushed to `survivors-fixes` and then merged into `main` (the owner asked for that on 2026-12-14). Round 13 (2026-12-26, v1.0.14) redid the graphics in code only, and round 14 (2026-12-26) the collisions.

## Handoff (2026-12-24, for the next session)

The owner switched the project to a newer model and asked for the work to be saved and carried on from here. Everything below is the state at the handoff.

**Where things are**
- Repo `tedstevens024/the-survivors`. Working branch `survivors-fixes`; `main` is at `81dbbc4` (all of round 12), released as download v1.0.8.
- Every push to `main` runs the Desktop build workflow, which publishes a GitHub Release `v1.0.N` with the Windows download. Check it with `gh api repos/tedstevens024/the-survivors/releases --jq '.[0].tag_name'`.
- The owner's standing choice (2026-12-14): merge each tested step into `main`. Push to `survivors-fixes` first, run the tests, then fast-forward `main`.
- Tools that are not in the repo, kept in the project folder `/mnt/project-files/the-survivors/handoff-tools/`: `probe.cjs` (desktop-app screenshot probe; copy to `electron/probe.cjs`, it is git-ignored), `probe_eval*.js` (where to stand for each kind of place), `eslint.config.mjs` (the lint setup).

**Rounds 12 and 6** are done, see their sections.

**Rounds 13 and 14**: see their sections below (graphics, code-only; collisions).
- Also open from round 11: rebuild the faction camps from the building kit; subway stations need an underground the terrain doesn't have yet.

**How to test, build and release**
- `npm install`, then `npm test` (`tests/run.cjs`, every test, four at a time, about 27 minutes; name tests to run only those). One test: `node tests/<name>.cjs`.
- World layout: `tests/layout.expected.txt` holds one hash per world generator (now 11 lines, generators 1 to 11). Never change a released generator's line. New world code is gated on `Wd.gen >= N`; bump `W.GEN` in `public/js/world.js` for a new one and record its line with `UPDATE_LAYOUT=1 node tests/layout.cjs`.
- Desktop look check: `SURVIVORS_SELFTEST=1 PROBE_OUT=<dir> PROBE_CASES=a,b PROBE_EVAL_FILE=<file> PROBE_SETTLE=9000 xvfb-run -a ./node_modules/.bin/electron electron/probe.cjs --no-sandbox`.
- Release: fast-forward `main` and push; the workflow builds and publishes the next `v1.0.N`.

**The owner's standing choices for the game**
- Claude is lead with full permission to fix and upgrade (2026-12-14); merge each tested step into `main`.
- Aim high: a big-budget console feel in graphics, realism, detail, physics and animation, with tougher zombie senses and injuries.
- Graphics stay code-only: no model files, no glTF loader (2026-12-16). Reference screenshots are a quality bar for mood only; no real brands, logos or copied designs (shop signs are blank boards).
- The desktop app (Electron) is the way they play and test; each release is a ready-to-play download.
- Water affects everything: player, zombies, animals and people.
- Report as each round lands, short and plain, and be honest that a browser-built game is not a big-studio game.

## How to test

```bash
npm install
npm test
```

`npm test` takes about 27 minutes on four cores. First `tests/textures.cjs` checks that textures painted in background workers match the ones painted on the main thread. Then `tests/layout.cjs` checks that seed 11 still builds exactly the same world, in one go and in streaming slices (saves keep only the seed, so a changed layout would move old saves into a different world; `UPDATE_LAYOUT=1` rewrites the expected hash, only for a change meant to move things). Then `tests/save.cjs` saves a Survival run to a slot, loads it back and checks it matches, then respawns and saves and exits. Then `tests/smoke.cjs` boots the real game headlessly in jsdom, with fake WebGL2, canvas, audio and worker, then plays Survival and Arcade. It fails on:

- script errors
- NaN camera or uniform data
- a swarm during the landing grace period (more than 3 zombies within 12 m, or more than 2 reaching you)
- a GPU buffer or vertex array deleted twice

It prints CPU time and draw calls per frame. `npm run perf` (`tests/perf_walk.cjs`) moves the player in a straight line for 90 s and counts long frames, with chunk streaming given a real clock. It can't compile shaders or show pixels, so check visuals in a real browser with `npm run dev`.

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

- **Zombie bodies are reused.** Building a body (sculpt, paint, merge) took 50 to 100 ms per spawn. `zombie.js` now keeps 8 prebuilt bodies per type (`protoFor`, `ZM.instance`). Each spawn gets its own bones, skeleton and materials, and shares the prototype's geometry. Shared geometry is never disposed (`mesh.userData.sharedGeo`, and `geometry.userData.shared` for `Z.disposeObj`). `ZM.warmOne()` fills the cache one body at a time: every frame on the title screen, then every 0.3 s during the landing grace period. NPC humanoids use the same cache.
- **New ground loads in slices.** `buildChunk` is now a generator (`buildChunkGen`) that yields between stages: terrain, roads, town block, river, each tree and rock, shrubs, baking and grass. `W.stream(px, pz, budget, sliceMs)` steps it for about `sliceMs` a frame (the game passes 6). The chunk you stand in is always built at once, its neighbours get 20 ms slices, and a backlog gets 1.5 times the slice. Without `sliceMs` (loading screens) chunks build in one go as before. `W.reset` finishes any half-built chunk first.
- **Nav field is cheaper.** `updateNav` called the terrain noise for every blocked cell. A world-anchored height cache (`navHeight`) cut it from 30 to 60 ms to 4 to 7 ms. `ZM.resetNavCache()` runs on a new seed.
- **Tests:** the harness now flags binding a deleted buffer or VAO, and `stats()` counts frames over 100 ms.

Result in a 100 s sprint test (`tests/walk.cjs`, Survival, seed 12345, headless): frames over 100 ms after the first 40 s went from 154 to 26. Average CPU per frame went from 19.7 to 16.4 ms.

What's left: one generator step can still be long when a town block is built (`Town.buildBlock` runs in one piece), and a missing neighbour chunk is built in 20 ms slices, so a fast vehicle can still cause a stutter. Splitting `buildBlock` and caching tree, rock and gun geometry (`W.makeRock`, `W.makeTree`, `GN.build`) are the next wins there.

**Step 3: fewer draw calls**

- **Zombies and NPCs are culled.** The renderer used to draw every skinned mesh, even behind you. `_inFrustum` in `engine_gl.js` now tests them against their bind-pose sphere, widened by half plus 0.6 m so poses and lunges stay inside. Zombie bodies from `ZM.instance` set `frustumCulled = true`. The player's own body still opts out.
- **Tiny far things are skipped.** `renderer.smallCull` (default 0.004) skips a mesh whose radius is under that fraction of its distance, about 8 px across at 1080p. Set it to 0 to turn it off.
- **Far shadows skip small casters.** Past 30 m, meshes under 0.75 m radius no longer cast into the far shadow cascade (`_worldRadius`).
- **Test fix:** the landing test now counts zombies that reach you (at most 2) instead of damage, because one wandering walker finding you early made it fail by chance.

Result in `npm test`: average draws per frame went from 1,327 to 968 in Survival and from 1,390 to 1,098 in Arcade. Peaks fell from about 2,400 to about 1,650.

What's left for draw calls: about 220 draws a frame are trees, rocks and crates kept as separate meshes so they can be destroyed, and about 50 are the arms and gun on the camera. Instancing trees by type would be the next big win.

**Step 4: faster loading**

The "45 s" from the review was mostly the test harness: in jsdom every lookup of a global such as `Math` is slow. Painting all 121 textures in plain V8 takes about 7 s on one core, and that is what players were waiting on.

- **Textures paint in parallel.** `js/tex_worker.js` loads `util.js` and `textures.js` in a background worker and runs one job per message. `Z.buildTextures` starts up to 6 workers (cores minus one), hands out the heaviest jobs first, and copies each returned bitmap onto a normal canvas, so the engine uploads it exactly as before. Any job a worker can't do (no OffscreenCanvas, an error, 20 s without a reply) is painted on the main thread as before. In a node test with real threads, 3 workers cut the painting from 6.5 s to 2.4 s.
- **Noise is quicker.** `makeNoise` reads one flat 256×256 table and wraps power-of-two periods with a mask. Output is unchanged: a hash of every painted pixel is identical before and after. `Math` functions used in the hot loops are kept in local variables, which made the headless boot 4 times faster (texture painting 40 s to 10 s).
- **Headless boot** went from about 50 s to 14 s, so `npm test` is faster too.
- **New test:** `tests/textures.cjs` paints every texture both ways in plain node and checks the keys, pixels and settings match, including when a worker job fails.

What's left: a texture cache (IndexedDB) would make the second load almost instant, but it would store about 80 MB, so it isn't worth it yet. Check the worker path in a real browser: the headless tests can't run OffscreenCanvas.

**Step 5: tidy-up**

- **No more double GPU deletes.** A geometry's dispose listener in `engine_gl.js` (`_getGeo`, and `_bindInstanced` for instanced meshes) now removes itself and clears its record. Before, a geometry that was disposed twice, or drawn again after a dispose, deleted the same buffers twice and piled up listeners (190 buffers and 59 vertex arrays per test run). `npm test` now fails if it happens again.
- **Unused code removed.** All 47 unused variables ESLint found are gone (unused helpers, scratch vectors, leftover locals such as `bloom`, `adsHeld`, `footPhase`), plus two unused noise generators in `terrain_worker.js`. Calls with side effects were kept. The only lint warnings left are four deliberate NaN checks in `math.js`.
- **`zombie.js` split in two.** Body generation and the shared body prototypes (about 640 lines) moved to `zombie_body.js`, loaded just before `zombie.js`. `zombie.js` (about 1,490 lines) keeps spawning, animation, AI, navigation, hit tests and ragdolls. Nothing in the rest of the file used the body code's locals, so the split only moved code.
- **Docs.** `README.md` lists 35 modules and the new files. `GAME_SUMMARY_AND_NOTES.md` now opens with a note that its test files and figures come from earlier sessions and were not re-checked; its history is kept as it was.

To lint: `npx eslint public/js` with a flat config that sets `sourceType: 'script'`, the browser and worker globals, and `Z` and `THREE` as globals.

**Step 6: town blocks build in small steps**

- **Measured first.** Timing each world-building call during a 100 s sprint showed the worst single stall was `Town.buildBlock`: up to 182 ms headless, over 20 ms in 18 of 19 calls. Trees came next (up to 56 ms), then rocks, guns and pines.
- **`Town.buildBlockGen`** is now a generator that pauses after each lot, after each furnished room, after each floor and before the roof shell, and chunk streaming runs it with `yield*`. It calls the chunk's random number generator in exactly the same order as before, so every seed still builds the same town. `Town.buildBlock` still builds a block in one go.
- **Found a test blind spot.** The harness's clock stands still within a frame, so streaming's time slices never ran headless: each call built a whole chunk. `tests/walk.cjs` (step 2) ran that way; its numbers still compare runs, but `npm run perf` is now the better streaming test. The harness has `withRealClock` and a `realStreamClock` option for this.
- **Result** (`npm run perf`, headless, 623 m in a straight line, old and new run side by side): frames over 100 ms went from 20 to 12, and the longest frame from 182 to 153 ms. No neighbouring chunk was ever missing. Another run of the same pair gave 15 to 3, so the runs are noisy, but every run went down.
- **New tests:** `tests/layout.cjs` (above), whose expected hash came from the code before this step. A deliberate extra random call in a town lot made it fail, as it should.

What's left in streaming, biggest first (headless ms, a browser is several times faster): the fenced farm sites (up to 93 ms in one go), the physics setup for a chunk (47), a parking lot, rubble lot or park (47), single rocks (45) and the terrain mesh (40).

**Step 7: farm sites, empty lots and stations build in small steps**

- **The four farm sites** (`AREA.barn`, `graveyard`, `junkyard`, `orchard` in `world.js`) are generators now, pausing after each orchard tree, each junkyard car, the bales, the headstones and the crypt. The parking lot, rubble lot and park in `buildings.js` pause after each car, rock and tree. `Stations.populateChunkGen` pauses after each station, wall-buy and world gun; `Stations.populateChunk` still does a chunk in one go.
- **Fix:** a chunk that's still being filled in is no longer unloaded halfway (that could leave stations or bodies behind if you moved fast enough); it's unloaded on a later call once its build is done.
- **Same world:** `tests/layout.cjs` passes against the same hash as before step 6.
- **Result** (`npm run perf`, three runs of step 6 and step 7 side by side): longest frame 113, 140, 185 ms before and 104, 122, 112 ms after; frames over 100 ms 1, 5, 17 before and 1, 3, 3 after; frames over 50 ms 89, 98, 112 before and 75, 97, 81 after.
- **Ruled out: caching tree and rock shapes.** Each tree and rock draws its shape from the chunk's random numbers, so reusing shapes would change every later random call and move things in every existing save.

**Step 8: save and load split out of `game.js`**

- **`game_save.js`** (about 260 lines, loaded right after `game.js`) now holds `saveSurvival`, `loadSurvival`, `respawnSurvival` and `exitSurvivalToMenu`. `game.js` went from 2,487 to about 2,240 lines.
- **Small interface:** `game.js` gives the new file `G._in`, which reads and sets the run (`R`), resets the weapon timers, and passes on six helpers (`recomputeMods`, `applyGunMods`, `initSurvivalQuests`, `refreshTraderStock`, `setupExfils` and the build state). The moved code is otherwise unchanged: with those names put back it is identical to the old section line for line.
- **New test:** `tests/save.cjs` (in `npm test`). It passed on the code before the split and after it.

**Step 9: the trader, quests and bounties split out of `game.js`**

- **`game_trader.js`** (about 180 lines, loaded after `game.js`) now holds the story mission chain, the bounty board, trader stock, buying and selling, and picking up and repairing world guns. `game.js` went from about 2,240 to about 2,075 lines.
- **Interface:** the new file adds `initSurvivalQuests` and `refreshTraderStock` to `G._in`, where `game.js` and `game_save.js` call them. The moved code is identical to the old section line for line.
- **New test:** `tests/trader.cjs` (in `npm test`) claims a story mission, takes and claims a bounty, buys and sells at the trader, and picks up and repairs a broken gun. It passed on the code before the split and after it.

**Step 10: each gun shape is built once and reused**

- **`Guns.build`** in `weapons.js` now builds each look (gun, tier, finish, attachments) once and keeps it as a template. Every call gets its own copy of the template's objects, with its own moving parts, muzzle, ejection port and scope eyepiece, sharing the template's shapes and materials. At most 160 templates are kept, oldest out first. `Guns.buildFresh` still builds from scratch.
- **Speed:** headless, a fresh build takes about 4.5 ms on average (up to about 30 ms for the biggest guns); a copy takes about 0.25 ms. This helps wall-buys and world guns while new ground loads, the mystery box spin (22 guns) and the menu pictures.
- **Shared shapes are marked** (`geometry.userData.shared`, the same mark the world already uses), and the menu preview no longer frees them when it throws a copy away.
- **Same look:** `tests/guns.cjs` (in `npm test`) checks all 156 guns at tiers 0 and 1: the copy matches a fresh build object for object (positions, rotations, shapes, materials, sight data), moving parts point into their own copy, and two copies share shapes but no objects. A gun with an attachment gets its own template.
- **Checked:** draw counts are the same within run-to-run noise (two seeded runs each way overlapped).

**Step 11: trees, rocks, crates and bales drawn in shared batches**

- **What changed** (`world.js`, `bakeSleepers`): destructible trees, rocks, crates and bales used to stay as their own objects (two draws per tree, plus shadows). They're now baked into a few meshes per chunk like the other props. Each keeps its own object and its range in the batch. On its first hit (`Destruct.damage` calls `d.wake`) the range is collapsed and the object goes back into the chunk where it stood, so shaking, felling and breaking work as before.
- **Wind:** leaves carry their height in their own tree (`swayH`, a new vertex attribute in `engine_gl.js`), so the canopy sways exactly as before. Meshes without it read a constant and use their own height as before.
- **Shadows:** a batch picks its shadow cascade by its nearest edge (`userData.shadowByBounds`), so trees near you keep sharp shadows.
- **Same world:** the layout test now wakes every baked prop and sorts each chunk's list before hashing (the baked batches are left out). Its new expected hash was made from the step 10 code, and step 11 matches it whole and in slices. `W.bakeSleepers = false` turns baking off.
- **New test:** `tests/sleepers.cjs` (in `npm test`).
- **Result:** seeded headless runs, baking on vs off: draws 602 vs 650 and 564 vs 600 early in a run; in the full smoke test Survival averaged 724 draws (about 1,000 before) and Arcade 782 (about 1,060). Triangles drawn go up about 15% because a batch draws whole when its chunk is on screen. The walking test: average frame 15.1 vs 16.3 ms and 13.6 vs 17.8 ms, with the same number of long frames.
- **Checked:** one smoke run had 3 zombies reach the player in the landing grace period, one more than the test allows. Fourteen seeded grace runs, seven with baking and seven without, had a zombie reach the player in two runs each way, so it's the smoke test's existing randomness, not this step. Seeding the smoke test (below) would make such a failure repeatable.

**Step 12: building mode split out of `game.js`**

- **`game_build.js`** (about 105 lines, loaded after `game_trader.js`) now holds turning building mode on and off, choosing a piece, the ghost that follows the crosshair (raycast, socket snap, stability colour), placing and demolishing. `game.js` went from about 2,075 to about 1,980 lines.
- **Interface:** the build state stays in `game.js` as `G.build`, because the frame loop and the key handling read it too. The new file adds `updateBuild` to `G._in`, and `game.js` calls it each frame. The moved code reads the scene and camera as `G.scene` and `G.camera` and the run as `I.R`; with those names put back it is identical to the old section line for line.
- **New test:** `tests/build.cjs` (in `npm test`) waits for the helicopter drop, turns building mode on, checks the ghost and the "Not enough materials" refusal, places a foundation deck (materials used up, counted as built), turns it with R, demolishes it and turns building mode off. It passed on the code before the split and after it.

**Step 13: the smoke test is repeatable**

- **Seeded random numbers:** `makeHarness({ seed })` swaps the game's `Math.random` for a seeded generator before any script loads. The game clock in the harness already only moves between frames, so a seed fixes the whole run.
- **Smoke test:** uses seed 1 unless `SMOKE_SEED` says otherwise (`SMOKE_SEED=random` picks one). It prints the seed at the start, and on a failure it prints the line to replay it.
- **Checked:** two runs on seed 1, side by side, gave the same output line for line, including draws (770 and 823) and triangles; only the CPU timings differ. Seeds 2 to 5 all pass. Seed 3 is the closest to the grace limit: in Arcade one zombie reached the player and did 71 damage, inside the limit.
- **Use for speed work:** draw and triangle counts on a fixed seed are now exact, so a change can be compared without the run-to-run noise steps 10 and 11 had to average out.

**Step 14: the walking test is seeded**

- `npm run perf` now uses seed 1 (or `SEED=n`), so zombies and loot match run to run. Streaming still runs on a real clock, so frame times vary a little. First seeded run: 623 m, 47 frames over 50 ms, none over 100 ms, average 12.6 ms.

**Step 15: keyboard and mouse handling split out of `game.js`**

- **`game_input.js`** (about 130 lines, loaded after `game_build.js`) now holds the key handler (play, building, driving and the helicopter drop), mouse look, firing and aiming, the scroll wheel, mouse capture and clearing input. `game.js` went from about 1,980 to about 1,860 lines.
- **Interface:** `game.js` adds `keys`, `mouse`, the viewmodel, `surfaceAt` and `tryJump` to `G._in`, and calls the new file's `bindInput` at boot. `kh` (held-key checks for movement) stays in `game.js`. The moved code reads the camera and renderer as `G.camera` and `G.renderer`; with those names put back it is identical to the old section line for line.
- **New test:** `tests/input.cjs` (in `npm test`) drives the game with real key and mouse events: held keys, the flashlight and laser, crouch, the melee tool, the backpack and pause menus, building mode keys, mouse look, aiming, firing and clearing input. It passed on the code before the split and after it.

**Step 16: the run director and pacing split out of `game.js`**

- **`game_director.js`** (about 260 lines, loaded after `game_input.js`) now holds the spawn mix and spawn spots, screamer calls, game modes and Arcade presets, the pacing phases, day and night, the blood moon, the quiet zone round a base, the attention meter, timed events and bosses. `game.js` went from about 1,860 to about 1,610 lines.
- **Interface:** the new file adds `director` to `G._in`, and `game.js` calls it each frame. The moved code reads the run as `I.R`; with that name put back it is identical to the old section line for line.
- **Same play:** with the same seed, zombie positions every 5 seconds over 30 seconds of Survival match the code before the split exactly, and the seeded smoke test's draw counts match.
- **New test:** `tests/director.cjs` (in `npm test`) checks modes and presets (old saves, clamped sliders), the grace spawn cap, a horde event ending in relief, dusk and the scheduled blood moon, and the quiet zone round a four-piece base. Its output is the same line for line before and after the split.

## The overhaul: 20 big upgrades (asked for on 2026-12-14)

The owner played the game after step 16 and asked for 20 big engine and gameplay overhauls, aiming for the look and feel of a big-budget console game: graphics, realism, detail, physics and animation.

**What this can and can't reach.** A game like that is built by a large team with artist-made models, photo-scanned materials and motion-captured animation. This game draws everything from code at load time, in a browser, so it won't match that asset quality. What it can reach is the *rendering and simulation* side of that era: physically based sky and light, soft stable shadows, temporal anti-aliasing, dense ground cover, weather, many dynamic lights, blended procedural animation, ragdolls and physics props. That's the target.

**How each upgrade is made safe.**

- Each one lands as its own tested step on `main`, like steps 1 to 16.
- Every heavy graphics feature gets its own switch in Settings, on by default, so if something looks wrong it can be turned off without losing the rest.
- `tests/shaders.cjs` compiles every shader with `glslangValidator`, so a shader typo fails a test instead of giving a black screen. The headless tests can't *see* the picture, so each round still needs a look in a real browser.
- Nothing changes where things are in the world: new visuals take their random numbers from their own generators, so saves and `tests/layout.cjs` stay the same.

**The 20, in order (biggest visible wins first):**

1. **Physically based sky:** Rayleigh and Mie scattering for the sky, the sun's colour and the ambient light, so dawn, noon, sunset and twilight come from one model instead of hand-picked colours.
2. **Aerial perspective and height fog:** fog that is thicker in hollows and thinner up high, coloured by the same sky model, glowing toward the sun.
3. **Lit cloud layer:** clouds shaded by the sun with bright edges and dark bellies, drifting with the wind, and their shadows sweeping over the ground.
4. **Real eye adaptation:** exposure follows the measured brightness of the picture (stepping out of a dark house into daylight), with a filmic curve tuned for day and night.
5. **Dynamic resolution and an Ultra preset:** the render scale follows frame time so the heavier features below keep the frame rate steady.
6. **Temporal anti-aliasing (TAA):** jittered frames blended over time for clean edges on grass, wires, fences and gun details, replacing the blurrier FXAA where it runs.
7. **Stable, softer shadows:** cascades snapped to texels so they stop shimmering when you move, a third cascade for distance, and contact shadows for small detail.
8. **Ground detail:** large-scale colour and height variation on the terrain to hide texture tiling, and denser grass, flowers and pebbles that fade out smoothly with distance.
9. **Trees and foliage:** fuller procedural trees with layered branches and leaf cards that glow when the sun is behind them, and flat far-distance stand-ins for forests.
10. **Water:** rivers with layered waves, reflections that fade with viewing angle, depth colour, foam at the banks and wet ground along the edges.
11. **Rain and wind:** rain streaks and splashes, puddles that fill during rain and dry after, gusts that ripple through grass and trees.
12. **Night lighting:** many more dynamic lights (muzzle flashes, fires, lamps, burning wrecks) at once, with flicker, so night fights are lit by the action.
13. **Zombie animation:** blended walk, limp, run and crawl cycles with upper-body reaching and smooth turns, instead of single fixed cycles.
14. **Hit reactions and ragdolls:** shots push zombies in the direction of the hit and make the struck limb flinch; on death the body blends from its last pose into the ragdoll.
15. **First-person feel:** spring-based gun sway and inertia, a recoil pattern for each gun, smoother aiming and sprint transitions, and hands that move through reloads.
16. **Physics props:** boxes, barrels, cans and bottles that tumble, stack, and are thrown by explosions and nudged by bullets.
17. **Impacts and wounds:** effects and marks that match the surface (splinters on wood, dust on concrete, sparks on metal), and wounds that stay on zombies where they were hit.
18. **Zombie senses:** sight that depends on light and cover, sound that carries, searching where you were last seen, and groups that spread out.
19. **Player body:** carried weight slowing you, injuries to arms and legs affecting aim and movement, breathing and heartbeat when hurt.
20. **Camera effects:** motion blur from camera movement, depth of field when aiming down sights and in menus, and lens effects when hurt, each with its own switch.

**Rounds:** 1 to 4 first (sky, fog, clouds, exposure), then 5 to 7, then 8 to 12, then 13 to 16, then 17 to 20. Each round ends with a short report saying what to look for in the game.

### Round 1 (overhauls 1 to 4): sky, fog, clouds, eye adaptation (done 2026-12-14)

- **1. Physically based sky.** New `atmo.js`: Rayleigh, Mie and ozone single scattering with the Kasten-Young air mass (no ray marching, no lookup tables). The same numbers run in JavaScript and in the sky shader. JavaScript uses them for the fog colour, the sun's colour (white at noon, orange-red at sunset), the ambient light's colour and the water's sky colours. The sun's brightness is matched so the noon sky is about as bright as the old hand-picked one. The night and blood moon gradients sit underneath and fade as the sun rises.
- **2. Height fog and aerial perspective.** The fog now thickens in hollows below the ground you stand on and thins up hills, blue light fades a little faster than red with distance, and sunlit haze glows in the sun's colour. Morning mist pools in low ground on calm dawns (fog up to about twice as thick there, never more).
- **3. Lit clouds.** Each cloud pixel looks twice toward the sun: thick cloud that way gives a dark belly, thin cloud a bright edge, and there is a silver lining near the sun. Clouds and their shadows on the ground now drift with the wind.
- **4. Eye adaptation.** `post.js` shrinks each 4th frame to 32 x 18 brightness samples and reads them back through a pixel buffer and a fence, so the GPU never stalls. `game.js` steers exposure toward a target brightness (lower at night), between -0.32 and +0.44 stops; eyes adjust to bright light faster than to the dark. At night, dim areas lose colour and turn slightly blue, as rod vision does. This replaces the old fixed +24% indoors.
- Two new settings, both on: **Physically Based Sky & Height Fog** and **Eye Adaptation**. Off brings back the old sky and exposure exactly.
- Tests: `tests/atmo.cjs` checks the sky model (blue overhead, pale horizon, orange low sun, blue overhead at dusk, dark at night) and plays a day with the settings on and off. `tests/shaders.cjs` compiles every shader.
- Engine fix found on the way: object ids came from `Math.random`, so adding any material or render target changed the game's random numbers and every seeded test run. Ids now come from a counter. With that fix, a seeded Survival run plays identically before and after round 1 (same player and zombie positions), so the round changes only the picture.
- Not checked: how it looks. The headless browser draws nothing, so the colours were matched by numbers, not by eye.

### Round 2 (overhauls 5 to 7): steady frame rate, TAA, softer shadows (done 2026-12-15)

- **5. Dynamic resolution and quality presets.** `post.js` watches real frame times in 1.5 s windows. Above about 19.6 ms a frame (under ~51 fps) the 3D picture drops 10% in size, down to 60% at most; below 17.6 ms it climbs back, but only 8 s after the last slow spell, so it doesn't flicker up and down. The menus and HUD stay sharp because only the 3D scene shrinks. Pauses and tab switches (frames over 250 ms) are ignored. New **Quality Preset** buttons: Low, Medium, High, Ultra. Ultra adds 4096 shadow maps.
- **6. Temporal anti-aliasing.** The camera is nudged by a fraction of a pixel each frame (8 Halton positions) and each frame is blended with the last ones, moved to where they now sit on screen using the depth buffer and last frame's camera. Old colours outside the 3 x 3 colour range around each pixel are clipped (YCoCg), which stops ghosting. Things within 0.7 m of the camera (your gun and arms) aren't moved, and the blend speeds up when things move fast. FXAA is skipped while TAA is on, and the final sharpen is a little stronger to keep detail.
- **7. Softer, steadier shadows.** On High and Ultra, shadows are now sharp where an object touches the ground and soften as they stretch away from it (a blocker search sets the blur width, 1 to 7 texels). The blur pattern turns each frame so TAA smooths it into a clean edge instead of a fixed grain.
- Two new settings, both on: **Temporal Anti-Aliasing (TAA)** and **Dynamic Resolution**.
- Tests: `tests/taa.cjs` checks the camera nudge never stays on the game's camera, the 8 positions cycle, the history buffers follow the scene size, dynamic resolution steps down and back up with made-up frame times and never below 60%, the shadow and preset settings, and FXAA switching. A seeded Survival run still plays identically to round 1, so this round changes only the picture.
- Not checked: how it looks and the real frame rate. The headless browser draws nothing and has no GPU, so ghosting and shadow softness need a look in a real browser.

### Round 3 (overhauls 8 to 12): ground, trees, water, rain and wind, night lights (done 2026-12-15)

- **8. Ground detail.** Each chunk scatters small flowers and pebbles (two instanced meshes, a few hundred per chunk) away from roads, buildings, the river and anything solid. They fade into the ground between about 16 and 26 m, and grass now shrinks away with distance too (52 to 72 m on High and Ultra, 40 to 58 m below) instead of popping. New setting **Ground Detail** (off on the Low preset). They use their own random numbers, so the world layout is unchanged.
- **9. Trees and foliage.** Each leaf cluster gets one more card, so crowns look fuller, and leaf colour now varies across the land. Leaves glow more when the sun is low behind them. (Layered branch models and flat far stand-ins came later, in the new trees of overhaul 9, `trees.js`.)
- **10. Water.** New river shader: four wave layers that flow along the river's direction, Fresnel reflection (more mirror-like at low angles), a sun glint, caustic light on the shallows, foam streaks, depth colour that follows the time of day, and rain rings on the surface. River banks look wet and darker.
- **11. Rain and wind.** The ground gets wet slowly in rain (about 40 s to soak), stays wet after it stops and dries over a few minutes, faster by day. Wet ground is darker and shinier, puddles form in dips, and rain ripples show only while it rains. Rain throws small splashes where it lands. One wind blows across the world, changing direction slowly and gusting; grass, flowers and leaves sway with it, harder in storms.
- **12. Night lighting.** The renderer now handles up to 24 nearby lights (16 on High, 10 on Medium, 6 on Low), picking the brightest and nearest that are on screen instead of the first ones found. Fires flicker with a mix of four rhythms and their light moves slightly, so shadows dance. Muzzle flashes and other effect lights go up from 3 to 6.
- Tests: `tests/world3.cjs` checks clutter counts and that none sits in the river, that the Ground Detail toggle hides it, wind and grass fade values, that wetness builds slowly, stays and dries, that rain splashes grow with rain without touching the game's shared random numbers, the light ranking (a big far fire beats small near lamps) and the flicker range. A seeded Survival run plays identically to round 2.
- The layout fingerprint in `tests/layout.expected.txt` changed: trees now sit about 2 mm lower, because their bigger crown widens the box used to settle them on slopes. Colliders, loot, buildings and every other prop are where they were, so saves are unaffected.
- Not checked: how it looks and the frame rate on a real GPU. Draw calls in the headless run went up about 4% (742 to 768 in Survival) from the ground detail.

### Round 4 (overhauls 13 to 16): zombie animation, hit reactions and ragdolls, gun feel, physics litter (done 2026-12-15)

- **13. Zombie animation.** Poses no longer snap: falling, getting up, perching, climbing and waking blend from the pose before over 0.14 to 0.32 s. The gait is one smooth value from shamble to run, driven by a smoothed speed, so a runner speeds up through a jog instead of switching, and starts and stops ease in. Zombies lean into turns.
- **14. Hit reactions and ragdolls.** Every hit bends the part that was struck away from the shot (six springy zones: torso, head, each arm, each leg), and the torso takes a share of limb hits. Leg hits make the body dip. Head shots snap the head back. Ragdolls hold the pose at death for about half a second and then go limp, instead of collapsing at the shot, and new limits stop a body folding through itself (head into feet, legs crossing, arms collapsing into the chest).
- **15. First-person feel.** The gun moves on springs: recoil punches back and settles with a small overshoot, it rolls a little with each shot, and it lags behind your aim and your sideways and up and down movement. Each gun has a fixed spray pattern (the same every time for that gun, different between guns): the first shots climb almost straight, then it drifts side to side. This replaces the old random sideways kick, which averaged about the same size, so sprays can now be learned. Aiming down sights eases in and out instead of moving at a constant rate.
- **16. Physics litter.** New `js/litter.js`: cans, bottles and cardboard boxes lie in streets, yards and sites (about 16 per town chunk, fewer in the country). Each is a small rigid body, so cans roll and lie on their side, boxes land on a face, and they come to rest. Walking into them kicks them, zombies do too, bullets knock them about without being stopped, and blasts throw them. They clink, ping or thud by material. Three draw calls for all litter; the Ground Detail setting hides it.
- Sounds and effects now use their own random numbers. Before, a sound or a spark drew from the game's shared random numbers, so a corpse landing a little differently (a thud) changed what zombies decided next. With that fixed, a seeded Survival run of round 4 plays exactly like main on seeds 1 and 2.
- Tests: `tests/round4.cjs` checks the pose blend on a fall, the gait rising smoothly, flinches by zone that settle, a real head hit, ragdolls that keep their shape and don't fold, spray patterns (range, the same per gun, different between guns, average size), the gun's spring settling, and litter (resting on the ground, landing flat, coming to rest, a blast, a bullet, a kick, no shared random numbers, the setting, unloading). The layout fingerprint is unchanged.
- Not checked: how it looks and feels in a real browser. Overhaul 15 asked for hands through reloads; the reload hand animation was already there, so this round only adds the springs to it.

### Round 5 (overhauls 17 to 20): impacts and wounds, zombie senses, player body, camera effects (done 2026-12-15)

- **17. Impacts and wounds.** Bullets throw out what the surface is made of: splinters from wood, a dust cloud that hangs off stone and concrete, a hot flash where metal is struck (on top of the sparks), clods from dirt and grass, puffs from snow, straw from hay. Every shot that hits a zombie leaves a small wet wound where it hit. Wounds are kept in the space of the bone that was hit, so they move with the limb, stay on the corpse, and go with a severed part (up to 10 per zombie, all drawn as one instanced mesh, within 70 m).
- **18. Zombie senses.** Already in the game before this round: sight cones that shrink in the dark and when you crouch without a light, a flashlight beam that gives you away, line-of-sight checks against walls, hearing with loudness and distance, memory of where you were last seen and searching there with a lead on your movement, and packs passing on where you are. Nothing was changed this round, because making them sharper (cover in grass and bushes hiding you, groups spreading out to surround you) would make the game noticeably harder. That is a choice for the owner.
- **19. Player body.** Also already there: carried weight slowing you and stopping sprints, a broken leg that stops sprinting, bleeding, infection, and a heartbeat and heavy breathing when hurt or tired. Left as it is for the same reason: injured arms shaking your aim, or weight slowing you more, would change how the game plays.
- **20. Camera effects, each with its own switch** (Settings, Graphics):
  - **Motion Blur:** blur from the camera's own movement and turning. Each pixel is put back where the camera saw it in the last frame, using depth and the two view-projection matrices, and the colour is smeared along that path. The shutter is half of what the camera moves in 1/60 s at any frame rate, and the gun stays sharp. Off on the Low and Medium presets.
  - **Depth of Field:** aiming focuses on what is under the sights; the view's edges and everything well behind the target soften. The world blurs behind menus (inventory, crafting, pause, game over).
  - **Lens Effects:** colour fringes toward the edges (more when hurt, after a blast and at speed) and a doubled, swimming image when badly hurt. The red damage edge stays on even with this off, because it tells you where hits come from.
- Tests: `tests/round5.cjs` checks that impacts on every surface draw none of the game's shared random numbers, that a shot leaves a wound where the bullet hit, that it moves with the bone, that wounds are capped and stay on the corpse, that the three switches reach the shader, the presets, the motion blur shutter and matrices, and that menus blur the world and clear again. The layout fingerprint is unchanged, and a seeded Survival run plays exactly like round 4.
- Not checked: how it looks in a real browser. Motion blur and depth of field add up to 14 texture reads per pixel where they are active.

### Round 6: tougher zombie senses and injuries (first half 2026-12-15, finished 2026-12-24; the owner chose "Make them tougher")

- **Cover.** `World.coverAt(x, z)` says how well you are hidden: bushes (their spots are now recorded per chunk) hide you fully, tall grass patches partly. Grass cover follows the noise the grass is planted by, not the grass quality setting, so every preset plays the same. In cover, zombies see you from a shorter distance, take longer to make you out and sense you up close later. Crouching without a light counts about twice as much as standing. Shooting or other noise cancels the cover at once. **HIDDEN** shows in the status line when it is working.
- **Packs surround you.** Every half second, when three or more zombies chase you in the open (not in or around buildings, not in a car), they are given evenly spread places on a ring around you in the order they already stand. Each one walks around you toward its place and only then closes in, so they come from several sides instead of one line. Spitters and screamers keep their own ranges. No random numbers are drawn for this.
- **Hurt arm.** A zombie hit of 8 or more has a 15% chance to hurt an arm. Spread is 1.6 times wider (more when aiming down sights) and the aim trembles in a smooth, hand-like way. **HURT ARM** shows in the status line. A splint or a medkit fixes it, quick heal [X] reaches for them, and saves keep it (older saves load without it).
- Tests: `tests/round6.cjs` checks bush and grass cover, that cover ignores the grass setting, that crouching hides you better and noise gives you away, that a zombie notices you about three times slower in cover, that a pack fans out around you in an open field, and the hurt arm's spread, tremble, HUD, save and load, splint and medkit. The world layout fingerprint is unchanged. Seeded runs no longer match round 5 move for move, because zombies now move and notice you differently.
- **Play-check and second half (2026-12-24).** Checked in the desktop app and measured in the harness, then tuned:
  - **Packs.** Measured first: slow walkers circled about 12 m out and most never arrived within 22 s, and one leaving the ring made the others swap sides. `placeRing` now gives the near places to the slow ones and the far side to the fast ones, keeps places until the pack changes, spirals them in to about 7 m while they swing round, and lets each circle only as far as its legs are good for before it comes straight in. A swing blocked by something solid is given up for the path field. Now all of them arrive: five runners in 6 to 8 s over about 280 degrees, five walkers in 16 to 20 s over about 160 to 180. They also press up against you instead of standing inside you.
  - **Hiding shakes off a chase.** Before, a chasing zombie steered to where you really were for 7 s after losing sight of you, and any wounded zombie knew where you were for ever. Now, crouched in cover and out of sight, they go to where they last saw you and search. Moving through cover makes you easier to see.
  - **Searching.** Each one takes its own direction from the end of the trail, looks into bushes on the way, stops to look round and works outward.
  - **Sound.** Walls dull a sound that starts inside a building, and rain hides some of it.
  - **Hurt arm:** also slower reloads and aiming, weaker melee, and a gun that sags and trembles. **Hurt leg** (new, from crawlers, low swipes and bad landings): a limp in the view, slower walking and sprinting, tiring faster; it wears off in 90 s or is fixed by a bandage, splint or medkit. **Weight:** from half your limit up you walk up to 10% slower and tire up to 35% faster (the weight turns amber at 75%). Badly hurt, you breathe hard even standing still.
  - Fix on the way: drowning rolled for bleeding and hurt arms every frame.
  - Test `tests/round6b.cjs`. What only the owner can judge: whether the difficulty feels right.

### Round 7: the sun was too big and too bright (2026-12-15, from the owner's screenshot)

The sun and its glow covered about a third of the screen and washed out the sky around it. Four things added up:
- The sun disc was about 4 degrees across; the real sun is about half a degree. It is now about 0.75 degrees across, slightly bigger than real so it still reads at 1080p, with a thin rim of glow. Its brightness went from 30 to 24.
- The bloom's bright pass took the disc at full strength, so it spread a huge halo. Very bright pixels are now capped at 4 before blurring (fires and muzzle flashes still bloom).
- The haze's forward glow (Mie scattering) kept the sky above the bloom threshold out to 10 to 15 degrees from the sun. The sky now shows 45% of it (`Atmo.MIE_SKY`, used by the sky shader and the fog and light colours alike, so they still match).
- The bright cloud edge near the sun reached out about 25 degrees; it is now tight around the sun with a faint wide part.
- Tests: `tests/round7.cjs` checks the disc size, the narrow cloud edge, the sky glow near the sun at 15 and 45 degrees up, and the bloom cap.
- Not checked: the look in a real browser.

### Round 8: white wall on the horizon, sun glare, washed-out trees (2026-12-16, from six screenshots)

Cause: only the 5 x 5 chunks around you (about 100 m) exist, so the fog was made thick (exp-squared, 79% at 100 m) to hide where the world ends. The fog colour and the horizon sky both sat above the bloom threshold, and the god rays and the fog's sun glow added more, so everything past about 60 m melted into a bright white wall.
- **Distant land** (`public/js/farland.js`): a coarse terrain grid from the same height function out to 640 m (20 m spacing to 320 m, then 40 m), low-poly pines and leafy trees where the woods are, house and tower blocks where the towns and cities are, and the river. It is rebuilt in 2.5 ms slices when you walk more than 80 m from its centre. The main shader cuts a hole in it with one bit per finished near chunk (`uFarHole`, `uFarMask`), so the two never overlap; half-built chunks and leftovers outside the 5 x 5 are hidden while the distant land shows there. Setting: Graphics, Distant Land (on in every preset).
- **Haze**: light, Beer-Lambert, coloured from the sky in that direction (`atmoSky` in the main shader) and greyed by cloud cover; 25% at 100 m and 57% at 300 m on a clear day in the foggiest region, reaching full only at the far end of the view. The fog's own sun glow is gone (the sky already has it). With Distant Land off the haze closes in at about 150 m to hide the chunk edge.
- **Glow**: bloom threshold 0.92 to 0.97 with a soft knee, strength 0.32 to 0.24, horizontal flare cut by more than half. Sun shafts now only appear where the light is partly blocked, never over open sky.
- **Sun**: disc about 0.56 degrees across (the real size), its tight halo and the sky's bright patch around it smaller (`MIE_SKY` 0.45 to 0.3).
- The dark band below the horizon (screenshot 2) was the painted treeline ring; it and the skyline ring are hidden when the distant land is on.
- The watch face on the left wrist was an unlit neon-green disc; it is now dark glass with a faint glow.
- Tests: `tests/round8.cjs`.
- Not checked: the look in a real browser, the frame rate cost of the distant land on a weak GPU, the gun and hand placement in the screenshots (no change made), the overpass and river look (round 9).

### Round 9: water (done 2026-12-16; owner: "hella janky, no real fluid or water physics")

- One surface for everything: `W.waterAt(x, z)` (surface height or null), `W.waveAt` (the swell, which fades out in the shallows) and `W.flowAt` (the current, 0.75 m/s mid-river, still at the banks). The drawn water uses the same wave formula, so what floats matches what you see.
- Looks: the water sheet now reaches the real bank in every chunk the river crosses (it stopped about 1.5 m short before, and the farm site by the start had a dry riverbed); where flat land runs on below the water level, the sheet's edge dips into the ground and fades instead of hanging in the air. Waves only where it's deep, foam along the shoreline, soft edges, and up to 8 ripple rings at once (`public/js/water.js`) from splashes, wading, swimming and zombies. The distant river uses the same depth data.
- You: wading slows you by depth and stops sprinting past 0.8 m; past chest depth you swim (2.2 m/s, 3.3 with sprint, uses stamina, no shooting, gun lowered), the current carries you, crouch dives and jump comes up. Under water the screen goes murky blue and wobbly, sound is muffled, and the stamina bar turns into a breath bar: about 30 s of air, then 10 hp a second until you surface; it refills in about 4 s.
- Things: barrels and gas cans float, tip onto their side and drift (fixed on the way: a lying gas can used to climb its own collider); cans, bottles and boxes bob on top and drift; dead bodies float low, chest up, and drift until they catch on the bank; zombies wade at under half speed when chest deep.
- Tests: `tests/round9.cjs` (35 checks).

### Round 9b: the silent crash (owner, 2026-12-16: "it just backs out of the suddenly with no crash log at all")

- Cause: graphics memory grew about 3x for every minute of travel. When a chunk unloaded, its cars, trucks, crates, merged buildings and props left the scene without giving their GPU buffers back, and so did station props (tool boxes, benches, gun safes, wall guns), thrown and exploded objects, rockets, the gunship and the build ghost. On a long trip the browser's GPU process ran out of memory and closed the tab, which shows no error.
- Fix: every one of those is now disposed when it leaves the world, and the renderer gives back the buffers of anything not drawn for two minutes (it uploads them again if that thing is ever drawn again). Detail, draw distance, water and physics are unchanged.
- Crash log (`public/js/diag.js`): a heartbeat every 10 s (state, memory, GPU objects, chunks, zombies, NPCs, position, fps, preset), script errors and how each session ended, kept in local storage across reloads. Settings has a Copy crash log button, and the game says so on the next start after a session that was cut off.
- If the graphics context is lost anyway (driver reset), the run is saved and the page reloads straight back into it.
- Tests: `tests/crash.cjs`.

### The desktop app and downloads (owner, 2026-12-16: "lets just go with electron so we dont have any limitations or mem issues any more", and to download it ready to play with no building)

- `electron/main.cjs`: the game in its own window, served from inside the app at app://survivors (so local storage, saves and settings stay put between launches and versions). 4 GB JS memory limit, the fast graphics card, no GPU blocklist, no throttling in the background. If the page or the GPU process dies, the reason goes to `crash.log` in the app's data folder (`%APPDATA%\the-survivors` on Windows) and the window reloads, and the game's own crash log resumes the run.
- `npm run desktop` runs it, `npm run dist:win` builds a portable .exe and a .zip into `release/`.
- `.github/workflows/desktop.yml`: on every push to main, GitHub builds the Windows app and publishes a release (v1.0.N) with both files; the newest is marked Latest and only the 5 newest are kept. The repository is public, so anyone can download these.
- Self-test: `SURVIVORS_SELFTEST=<seconds> npm run desktop` (with `xvfb-run` on Linux) plays a Survival run in real Chromium, hops 160 m every 10 s, and reports GL errors, lost context, memory and graphics use; `SURVIVORS_SHOT=<folder>` saves screenshots. Its first run found a real engine bug the headless tests couldn't: the distant trees and houses were never drawn in a browser (their colour buffers were sized for 0 instances, so Chromium dropped each draw). Fixed in `scene.js`, and the renderer now never draws more instances than its buffers hold.

### Round 9c: water for every creature (owner, 2026-12-16: "the animals and zombies and npcs ... right now they act like it doesnt even exist")

- `water.js`: `Z.Water.creature(o, ground, dt, opts)` is one shared rule for anything that walks: it slows the creature by how deep it stands (`o.wet.k`), floats it with its head out once it is out of its depth (`o.wet.swim`, with a little hysteresis so it doesn't flicker), splashes when it runs in and leaves ripples as it moves. `depthAt`, `deeper`, `shoreYaw` (the way to the nearest shallows) and `dryNear` (a dry spot to spawn on) help creatures decide.
- Zombies wade, then flounder along swimming (their own pose: tipped forward, clawing, kicking); wanderers turn away from deep water; roaming and sleeping zombies never spawn mid-river. Chasing zombies still follow you in.
- People wade slower and swim breaststroke with the rifle slung (no shooting while swimming). Strangers stop at chest depth; companions follow you in.
- Animals: rabbits never go in; deer, boar, wolves and bears keep out of deep water while grazing or prowling but swim across when fleeing or chasing, with paddling legs. Ravens fly over.
- `tests/round9c.cjs` checks all of it.

### Round 11a, as built (2026-12-23, world generator 3)

- Step 1, physical props (`physics.js` SMALL, `buildings.js` scatterSmall): bottles, cans, jars, mugs, books and boxes on tables, desks, counters, shelves and crates and on the floor (more in ruins), from their own random stream. Each is a loose body on the barrel code: asleep until disturbed, kicked when walked into, dropped when the furniture under it breaks (`Physics.wakeNear` from `destruct.js`), thrown by bullets and blasts (horizontal speed capped at 7 m/s), and the useful ones picked up with F (canned food, soda, water, jerky, nails, scrap).
- Step 2, building uses (`buildings.js` ROOMS): house, apartment, store, office, police (front counter, locked holding cells, lockers, armory), firehouse (engine bay with a wide door and hose reels, bunks), courthouse (courtroom, records, columns). Chosen from the building's own random stream; generator 1 and 2 worlds don't consume it, so they are unchanged.
- Step 3, lived-in rooms (`buildings.js` decorate): fittings by room, skirting boards broken at doorways, ceiling lights, pictures and curtains kept off windows and doors, rubbish and paper in ruins. Decor is baked with the chunk, so it costs geometry, not draw calls.
- Checks: `tests/round11a.cjs` (and a third line in `tests/layout.expected.txt`).
- Left over from 11a, all built since: basements (11h), elevators (11i), fire escapes (11f), hospital wards, classrooms and garages (11f, 11i, 11j); churches, warehouses, wear by room and loose chairs and stools (round 15).

### Round 10b: one AI for every creature (owner, 2026-12-16, with a written spec)

The owner asked for a unified, data-driven 4-layer AI for every NPC type (townsfolk, tactical humans, bosses, wildlife, zombies), a learning system for NPCs and companions like the zombies', zombies upgraded with the same traits, and animation and graphics work on companions and NPCs. Their spec asks for the layout and schemas to be proposed before the full build.

What exists today: zombies have senses (sight cone, flashlight, crouch stealth, hearing, memory decay), a utility scorer (flank, stage, siege, role tactics), roles and horde shrieks. Humans (`npcs.js`) and wildlife (`pois.js`) are hand-written state code. Nothing learns over time except the Nemesis scars. The new learning below is real and shared by all.

Files (`public/js/ai/`), all code-only:
- `ai_board.js`: the per-creature Blackboard (facts with decay: seen targets, last known threat, sounds, blood trail, health, stamina, needs, fear, aggression, cover node, home anchor, group role) and sensors (sight with occlusion, hearing from the existing sound events, damage memory, needs and schedule timers). Sensors only write facts.
- `ai_utility.js`: response curves (linear, power, logistic, inverse, step) and the scorer, with a bonus for the current goal and a minimum hold time so goals don't flicker.
- `ai_exec.js`: a small behaviour tree / state runner for multi-step goals (find cover, sprint, crouch, peek, shoot; stalk, circle, pounce; shamble, lunge, grab). It outputs move, face, speed mode and stance requests only; steering, pathing and animation stay in their own code.
- `ai_director.js`: attack tokens for humans, horde alert spread, surround angles and crowd bashing for zombies, pack roles and herd panic and territory leashes for wildlife, daily routines for faction members at their camps.
- `ai_learn.js`: learning. Each archetype keeps a small table of how well each goal paid off in each kind of situation (reward from damage dealt, damage taken, surviving, keeping the target), nudged after each fight and capped, so creatures drift toward what works against this player. Saved with the run.
- `ai_profiles.js`: the data. At least: faction member, companion, raider and militia (tactical ranged), boss, wolf and bear (pack predator), deer and rabbit (herd prey), shambler, runner and feral zombies.
- `ai_debug.js`: F6 overlay with each creature's goal, top 3 scores, alert state and group link.
- Thinking runs 4 to 10 times a second, staggered, slower with distance (8 Hz near, 4 Hz mid, 1 Hz far); movement and animation still run every frame.

Integration: zombie senses, body, IK and ragdoll stay. Their senses write into the Blackboard and their current scorer becomes the shambler and runner profiles first, checked against today's behaviour in a test, then they gain the new traits (frenzy sprints, surround, smarter investigating, learning). Humans and wildlife move onto the same brain one archetype at a time. NPC animation and looks in the same round: idle weight shifts, cover crouch and peek, reloads, sprint, swim, sit and sleep for schedules, hit reactions and ragdolls like zombies, and more detailed faces and clothes.

The owner approved this on 2026-12-16 with changes, in their words: "we could add survivors not townsfolk that stay with the different factions we have , every factions having a different number of survivors that live with them , and the size of the factions camp be based on the amount of people apart of it , lets really overhaul the faction sites as well make them looks more modern broken down kind of ruins that you would see in a zombie ran world".
- No townsfolk. Instead each faction (raiders, survivors, HELIOS militia) has its own home camps with a population of its own (each faction a different size), and the "townsfolk" profile becomes a faction-member profile: guards, scavengers, cooks, medics and lookouts with daily routines (work, eat, socialise, sleep, stand watch) that drop into fleeing, hiding or fighting by faction when danger comes.
- Today there are no real faction sites: single units stand at the bio-lab, the gas station, the convoy and on rare roads. The new camps are laid out from their head count: a few people get a fortified ruin (a gutted shop or house with a barricaded yard), more get a block of ruined buildings with walls of cars, scrap and sandbags, watchtowers, tents and tarps, cook fires, generators and lights; each faction with its own look (raiders: spikes, burnt cars, graffiti; survivors: patched, gardens, water tanks; militia: fences, floodlights, containers, checkpoints).
- Modern ruins, code-only: broken concrete with exposed rebar, collapsed floors and roofs, shattered glass, rusted cars and shipping containers, chain-link and razor wire, overgrowth, scorch marks, rubble piles.
- Old saves: camps only appear in new worlds (the world version stored in each save, as in round 10), so an old save keeps its layout. Faction members are saved with the run.
- World layout and old saves stay as they are.

What was built (2026-12-23), smaller than the file list above: `ai/ai_core.js` holds the blackboard, curves, utility scorer, thinking rate, director and learning in one file; `ai/ai_profiles.js` the data; `ai/ai_debug.js` the F6 readout. Checks in `tests/round10b.cjs`.
- Phase 1, animals (`pois.js`): deer and rabbits graze, flee the nearest threat (you, zombies, infected or healthy predators, gunfire) and bolt as a herd; a hurt boar turns on whatever hurt it; wolves spawn in packs of two or three sharing one target, at most two bite you at once and the rest circle; a healthy wolf behind you creeps up from 30 m (14 m if you face it); a badly hurt wolf backs off; infected animals go to loud fighting. Animals remember who hurt them.
- Phase 2, people (`npcs.js`): raiders, survivors, militia and companions fight, fall back to cover (crouched, 9 m further off) when hurt, and break and run without shooting when badly hurt and outnumbered; companions never run.
- Phase 3, zombies (`zombie.js`): their existing tactic scorer (assault, flank, siege, spit, ...) now adds what each kind has learned; bites reward the tactic, damage and death punish it.
- Learning is per archetype and situation (health band, distance band, outnumbered or not), capped at 0.25, saved with the run (`ai` in the save), reset for a new world.
- Phase 4, faction camps (built, `public/js/camps.js`, generator 4): Z.Camps.pick gives a town block a camp from its own hash (about 1 in 10, none near spawn). Head counts: raiders 5 to 12, survivors 3 to 9, militia 7 to 14; 1 to 4 lots by size. Camp buildings are one storey at the back of the lot; the yard has the faction's walls with a gate toward the street and a claimed lane to the door, a cook fire, tents (raiders, survivors) or containers (militia), a watchtower from 6 people, garden beds and a water tank (survivors), sandbags and floodlights (militia), a burnt car (raiders). People spawn at c.campSpots with u.camp set. Test: `tests/camps.cjs`.
- Left over from this round, built in round 15: camp daily routines and saving camp state, NPC animations (idle, cover peek, reloads, sit and sleep), the boss profile.

### Round 10: realistic object placement (done 2026-12-16)

- World generator version 2 (`W.GEN`; saves now store `gen`, and a save without one loads with version 1, so worlds made before round 10 stay exactly as they were; `tests/layout.cjs` locks one hash per version).
- Crates, bales, cars and rocks rest on the slope they stand on (pitched and rolled to the ground under their footprint, then lowered until no corner hangs); stacked crates sit square on the one below; rocks are bedded a fifth of their height into the soil.
- Trees stand on their trunks (no more trunks buried metres deep on river banks) and grow in groves of a few metres across with meadows between.
- Crates, burning barrels, lamp posts, loose barrels and cars go by roads, farm gates, yards and camps; cars are pulled over on the verge lined up with the road; bales lie in rows in fields; rocks lie in clusters.
- Nothing goes in the water, on a road, on a building lot, on steep ground, or in the strip along a town block next door (whose houses reach over the shared edge).
- `tests/round10.cjs` checks all of it around five places.
- Left over, built in round 15: fallen logs at forest edges, farm gear by barns, junk around buildings.

### Round 11: world generation overhaul

- Biomes from moisture and temperature noise that blend across chunk borders instead of one biome per chunk; hills and valleys with real shapes; lakes and ponds along the river.
- A road network that links towns, follows the land and crosses the river on bridges; towns laid out in streets and blocks; field edges, fences and hedgerows; forest edges with undergrowth.
- The distant land follows the same rules.
- Existing saves keep the old generator (a generator version is stored in the save), so nothing moves in them.
- Leftovers from round 10: fallen logs at forest edges, farm gear by barns, junk around buildings.

Buildings, inside and out (owner, 2026-12-16, with five reference photos of abandoned, overgrown modern cities):
- Every building different every time, built from rules and the seed: footprint, floors, roof, facade rhythm, materials, wear, damage.
- Building types with their own plans and contents: houses, apartment blocks, stores of several kinds, and city service buildings (courthouse, fire station with engine bays and a pole, police station with cells and a front desk, and similar).
- Interiors furnished room by room as if placed by hand: kitchens, bedrooms, bathrooms, offices, shop floors and stockrooms, each with fitting furniture and clutter, lived-in and then abandoned (overturned chairs, papers, broken glass, mould).
- Ruined city streets: weathered towers with vines and moss, cracked roads with grass and weeds, rows of rusted abandoned cars, standing water, fallen street lights and overhead wires, litter and debris, broken windows; soft natural light, no heavy haze.
- The photos set the mood and level of detail only: no real brands, logos, signs or layouts from them. Everything stays code-only.
- Faction camps (round 10b, phase 4) use the same building kit as modern ruins.
- A new generator version again, so existing saves keep their layout.

The owner's full spec (2026-12-16), word for word, is in `docs/WORLDGEN_SPEC.md`: four density zones, about 70 building kinds with room-by-room interiors, zone street props, weighted spawn tables, and checks on doors, stairs and collisions. It replaces the bullet list above where they differ. Split into tested sub-rounds, each behind its own generator version so saves never move:

- **11a, the building kit.** A room-grammar engine: a floor plan grows from the front door (rooms, hallways, doorways, stairwells, elevator shafts, fire escapes, basements), walls with real door and window holes, floors and ceilings per storey, roofs. Every building enterable. Furniture placed per room type by rules (against walls, facing the room, never in doorways or on stairs), then clutter and wear. Checks: every room reachable from the door, a clear path through every doorway and up every stair, nothing overlapping.
  Owner (2026-12-16): props inside must be detailed, realistic and physical, not set dressing. Each piece of furniture gets a real collision shape (blocks walking, stops or slows bullets by material); small items (bottles, cans, chairs, boxes, books) are loose bodies that can be knocked over, pushed and picked up. They sleep until something disturbs them, so a full building costs nothing to simulate until you walk in. Round 14 finishes the physics side (stacking, tipping, bullet penetration by material).
- **11b, zones and roads.** A density field over the map (city cores fading to suburbs, small towns and wilderness), a road network to match (downtown grid with alleys, wide suburban arterials and parking lots, a Main Street, gravel and dirt roads), lots cut along the roads, weighted spawn tables per zone (commercial on main roads and corners, homes on side streets, outbuildings around farmhouses). The ruined-city look from the photos: cracked roads with weeds, standing water, rusted cars, fallen lines.
- 11b built (`buildings.js` roads5, alleys; `world.js` chunkInfo zone, mainEW/mainNS, ewKind/nsKind; test `tests/round11b.cjs`).
- 11c step 1 built (`public/js/country.js`, generator 6): Z.Country.pick gives about a third of open country blocks a farm (farmhouse from the kit, barn with big door, stalls and loft, silo, coop, pole barn, gravel drive, split-rail fence), cabin (kit, use 'cabin', woodpile, outhouse), abandoned homestead (kit, ruin 2, well, wreck, weeds) or gas station at a paved crossroads (canopy, pumps, sign, store from the kit). Test `tests/round11c.cjs`. Step 2 built (generator 7, same file; covered bridges in `world.js`; test `tests/round11c2.cjs`): lookout (switchback ramps to a glassed cab), ranger station (kit, use 'ranger'), bunker (concrete room under a mound), greenhouse, smokehouse, sawmill, substation (fenced, gate), pier and boathouse on river blocks, covered bridges on two in three country road crossings. Barns get a walkable floor and door ramps from generator 7.
- **11c, Country.** Farmhouse, cabin, bunker, abandoned homestead, barn, pole barn, greenhouse, coop, silo, smokehouse, rural gas station, lookout tower, ranger station, sawmill, substation, covered bridge, pier, boathouse.
- 11d built (generator 8): new kit uses in `buildings.js` (diner, tavern, barber, printshop, sporting, general, townhall, depot, boarding, victorian) with rooms diner, bar, barber, press, hall, waiting and their furniture; shop boards and a barber pole; Victorian corner towers. `public/js/smalltown.js`: S.plan picks a block landmark (water tower 1 in 12, depot with grain elevator, spur and boxcar 1 in 12, trailer park 1 in 12 on outer side-street blocks). Test `tests/round11d.cjs`. Left over from the 11d list, built in 11j: the junkyard and rail lines across the map.
- **11d, Small town.** Victorian house, trailer park, boarding house, general store, diner, tavern, sporting goods, barber, print shop, grain elevator, rail depot and yard, fire hall and town hall, water tower, junkyard.
- 11e built (generator 9): kit uses colonial (portico, shutters), ranch (long and low), duplex (second front door), garden, grocery (aisles), hardware (racks), autoshop (bay door, car on a two-post lift you walk under), library (stacks), vetclinic (exam), school (classroom), recenter (gym). `public/js/citymid.js`: CM.plan gives about 4 in 10 arterial blocks a strip mall, motel, self-storage yard or gas station; row() builds walk-in units. Test `tests/round11e.cjs`.
- **11e, Medium city.** Colonial and ranch houses, garden apartments, duplexes, grocery, hardware store, strip mall units, auto shop, gas station, self storage, motel, school, rec center, library, vet clinic.
- 11f built (generator 10): kit uses bodega, department (clothes rails, mannequins), bank (teller counter behind glass, vault door, front columns), pharmacy, laundromat (rows of machines), pawn (glass cases), fastfood, hospital (wards of beds, entrance canopy, cross board), brownstone (cornice, lintels, stoop railings), projects (floor bands, roof tank), loft (fire escape). `public/js/citybig.js`: CB.plan gives about 2 in 7 downtown blocks a parking garage (three decks, two ramps, cars on each level) or a construction site (fence, steel frame with a plank deck and ramp, tower crane, materials). Left out for now: subway stations (the terrain has no underground yet). Test `tests/round11f.cjs`.
- **11f, Big city.** High-rises (10 to 30 floors, the upper floors simplified until you go up), brownstones, housing projects, lofts, bodega, department store, bank, pharmacy, laundromat, pawn shop, fast food, hospital, police precinct, fire station, subway station, parking garage, construction site.
- 11g built (generator 11): `public/js/streetprops.js`, run after the block or country build from its own random stream. Sidewalk props by zone (physical, registered with Destruct), bus shelters with glass you can break through, scaffolding with plank decks, yard grills, bins, swing sets, clotheslines, propane tanks, dog houses, cars on blocks, country mailboxes at the gates, mile markers and culverts. (The faction camps were rebuilt from the building kit in 11k.) Test `tests/round11g.cjs`.
- **11g, street and yard props** for every zone, and the faction camps rebuilt from the same kit as modern ruins.

Frame rate is checked in every sub-round: interiors and far floors are built only near the player, and repeated furniture is batched.

### Round 11, second half: what the spec has and the game didn't (compared item by item, 2026-12-24)

The owner (2026-12-23): "dont skip any parts". Every line of `docs/WORLDGEN_SPEC.md` was checked against the code. Anything not listed here was already built. `[ ]` is still to build, `[x]` is built.

**11h, underground (generator 12).** Built 2026-12-24, download v1.0.10 (`underground.js`, tests `round11h`, `round11h2`). The terrain was solid everywhere, so nothing below ground existed.
- [x] The ground can be cut open: rooms and stairs below ground for the player, zombies, people, bullets and loose things
- [x] Basements: brownstone basement flats, bodega and general store cellars, hospital morgue, library archives, colonial, Victorian (with storm doors) and farmhouse (root cellar) basements
- [x] Subway: lines under downtown, stations with street stairs, turnstiles, ticket booth, two platforms, tunnels between stations, maintenance rooms, abandoned trains
- [x] Prepper bunker underground: hatch, stairs, generator room, food shelves, bunk room, solar panels on top

**11i, the city's missing parts (generator 13).** Built 2026-12-24 (`highrise.js`, `interiors.js`, `yards.js`, tests `round11i`, `round11i2`). Rooms in a building with a cellar now always join up with its hall (generator 12 on).
- [x] High-rise apartments, 10 to 30 floors: lobby with a security desk, elevator shafts, stairwells, flats, a penthouse
- [x] Elevators and freight elevators you can open and climb, stairs out onto roofs, a hospital helipad
- [x] Fire escapes you can climb (projects, lofts, tall brick buildings)
- [x] Projects: several blocks round a courtyard, shared hallways, boarded-up flats
- [x] Shops: ATM lobby and manager's office (bank), prescription counter (pharmacy), dry cleaner's garment racks, walk-in freezer and fryers (fast food, diner), escalator, cosmetics counters and loading dock (department store), window bars and a locked back office (pawn), back alley doors (bodega, tavern)
- [x] Hospital operating theatre and ER bay; police evidence room, dispatch and garage; fire station truck
- [x] Medium city: attached two-car garages, carports, back sheds, patios; garden apartments round a pool; produce and meat counters; garden center and forklift; strip mall trades (nail salon, dojo, pizza, smoke shop, insurance, dry cleaner); oil pit and waiting room; walk-in cooler, tank hatches and car wash; storage office and gate; motel ice machine and laundry in an L or U shape
- [x] School lockers, gym, cafeteria, science lab; rec centre weight room and locker rooms; library computers and study rooms; vet grooming tubs

**11j, small towns, rail and country (generator 14).**
- [x] Rail lines that cross the map, with level crossings and bridges, a depot, freight cars, a switch tower, loading platforms and a rail yard
- [x] Junkyards at the edge of towns: stacked crushed cars, guard shack, office trailer, scrap piles, a crane
- [x] Water treatment plant: fenced pumps, tanks, catwalks
- [x] General store with a post counter and hardware corner; tavern dartboard; locked gun racks and fishing gear; paper store at the print shop; feed warehouse and truck scale at the elevator; siren tower and volunteer fire bay at the town hall
- [x] Wrap-around porches and detached garages (Victorian, farmhouse), double-wide trailers
- [x] Farmhouse mudroom and wood stove; A-frame cabins with a loft bed, fireplace, gun cabinet and deck; homesteads with a fallen-in roof and a rusted tractor; barn hayloft you can climb to and a tack room; welding station; nursery tables and pipes
- [x] Rural gas station with bait coolers and the owner's rooms; campground (bathhouse, pavilions, RV pads, fire pits); sawmill conveyor and sawdust; radio tower with its shack
- Built 2026-12-24 (generator 14). `public/js/rail.js` (the line, its row, kinds of block, stock), `public/js/rural.js` (salvage yard, water works, campground, radio mast, double-wide, A-frame, tractor; levelled yards through `plan.pad`), `public/js/ruralkit.js` (porch, garage, mudroom, siren, barn loft and tack room, nursery, conveyor, shop corners in `U.rooms`), hooks in `country.js`, `buildings.js` (`lotCtx.wrap`, `mud`, `fallen`; the town hall's `motor` bay), `smalltown.js`. Test `tests/round11j.cjs` walks every way in and checks every ladder.

**11k, faction camps from the building kit (generator 15).**
- [x] Modern broken-down ruins sized by head count: one to four real buildings of two or three floors, breached walls patched with scrap, roof lookouts, rooms people live in, scrap walls across the street with gates between the buildings, plank bridges from roof to roof, a yard with a fire, bench, water and stores
- Built 2026-12-26: `public/js/campsite.js` (`Z.Camps.shape`, `ROOMS`, `site`), hooks `camp15` in `buildings.js`, posts people hold (`u.hold`) in `npcs.js`. A camp's street has no wrecks, barriers or utility poles. Older saves keep the tent camps. Test `tests/round11k.cjs` walks from the gate to every door and up to every roof.

**Overhaul 9 leftovers.** Built 2026-12-26 (`public/js/trees.js`, `foliage` and `barks` in `textures.js`, tests `tests/trees.cjs`).
- [x] Layered branch models: a library of 16 trees (oak, maple, birch, pine, spruce, dead) and 5 bushes, grown limb by limb with sprays of painted leaves; drawn in instanced batches (`Z.Trees.update`): full build near, light build further out. Wind bends the whole tree, swings each limb and flutters the leaves; leaves cast the shadow of what is painted on them.
- [x] Flat far stand-ins: each tree is photographed from 8 sides and 2 heights while loading; those pictures stand in past about 78 m and for all of `farland.js`'s woods.
- Worlds don't move: `makeTree`, `makePine` and the bushes still use the old random numbers (`Z.Trees.leafy`, `conifer`, `shrub`), and `userData.layoutCount` tells `tests/layout.cjs` how many corners the old shape had. Generator 1 keeps the old trees (it settles them by their outline).

**Checks for all of it:** every room reachable, doors and stairs clear, sightlines and collisions, no two buildings alike side by side, frame rate.


### Round 12: animation overhaul

- Step 1 built: zombies and people now step at the rate their bodies really cover the ground (a planted foot stays put; the walker's feet slid about 30% of a step before), and a zombie turning on the spot shuffles its feet. Weapon sway, inertia and spring recoil were already in from round 4. Test `tests/round12.cjs`.

- Steps 2 to 5 built (2026-12-24, download v1.0.8):
  - **Step 2, feet.** New `public/js/gait.js`: a planted-foot controller with leg IK for zombies and people. A planted foot slides 0.004 m/s (was up to 0.7), and soles stand on the ground (they sank up to 26 cm on slopes).
  - **Step 3, hits.** `ZM.hitReact` springs stack on the walk: twist, bend, arm drop and shove by body part, for zombies and people.
  - **Step 4, falls.** A knocked-down zombie is a live ragdoll (`zb.rag`), then blends from the pose it lies in into a get-up from its front or back. Fix: dead bodies vanished from some angles because their mesh origin stayed at 0,0,0.
  - **Step 5, first person** (`weapons.js`). The off hand carries the magazine to and from the vest, loads shells one at a time and works the slide only when the gun ran dry; aiming is a critically damped spring; forearms point at low elbows.
  - Tests `tests/round12b.cjs`; `npm test` now runs `tests/run.cjs`, which runs every test several at a time (all 36 pass in about 27 minutes) and takes test names as arguments.
  - Look tool: `handoff-tools/look/` (copy `anim.cjs` to `electron/anim.cjs`); `G._cam = [x, y, z, tx, ty, tz]` puts the camera anywhere.

- Zombies and the player body: blended walk and run cycles matched to ground speed (no foot sliding), feet placed on slopes and steps, turning in place, layered hit reactions, smoother transitions into and out of ragdoll.
- First person: weapon sway and inertia, hands that stay on the gun through reloads, smoother aim in and out.

### Round 13: graphics overhaul (owner, 2026-12-16: reference screenshots of hand-made AAA games)

The owner sent four screenshots of shipped games as a quality bar: clean, well-sculpted, hand-made looking world and characters, warm dusty light, long views over rocky land. They are a bar only: every design stays original (no characters, outfits, logos or layouts from them).

What the current code-built geometry can reach (everything here is made in code, from boxes, cylinders and procedural textures):
- Bodies: zombies and people with more shape (shoulders, hands, faces with brows and jaws, torn clothing layers), skin and cloth textures painted in code with wounds and dirt, smooth-shaded joints. They will still read as stylised, not sculpted.
- World: rock outcrops and mesas made from noise-shaped meshes, cracked dry ground and dust textures, ruined walls with broken edges, better trees (cut-out leaf cards), a large-scale ground texture so it doesn't tile, contact shadows, warm colour grading per region, light through haze.
- Long views: the distant land from round 8 can carry mesas, hills and landmarks out to 640 m and more.

What needs real 3D model files (made in a tool like Blender or bought from an asset store) to truly match those screenshots:
- Sculpted characters and creatures with detailed faces, muscles and clothing folds, with matching skeletons and animations.
- Detailed guns and hands in first person, vehicles, and hand-built buildings and props with baked texture detail.
- The engine can be taught to load a standard model format (glTF) without any outside library; the models themselves would have to be made or bought. Not started: the owner decides.

**The owner's choice (2026-12-16): stay code-only.** In their words: "keep pushing the limits of whats possible and lets make something people didnt think was possible without 3D models". So no model files and no glTF loader. Everything is generated in code, and the aim is detail people wouldn't expect without models:
- Characters: build bodies from many smooth, shaped pieces (lathe and swept profiles for limbs, a sculpted head mesh from a deformed sphere with a jaw, brows, nose, eye sockets and ears), with skinning weights so joints bend smoothly, and layered clothing meshes that hang and tear. Paint skin, cloth, dirt, blood and wear into textures in code at high resolution, with normal maps for pores, seams and folds.
- World: rocks, cliffs and mesas from noise-carved meshes with detail normal maps; ground textures blended by slope, height and wetness; ruined buildings with chipped edges, exposed brick and rebar; trees with real branch meshes plus leaf cards; grass and debris scattered by rules.
- Light and surface: better shadows near the camera, ambient occlusion and contact shadows, wet and dusty materials, and colour grading per area and time of day.
- Each step is tested against frame rate as well as looks, so a phone or older laptop can switch the heavy parts down.

**Built 2026-12-26 (download v1.0.14), all in code, no model files.** Tests `tests/round13.cjs`; `tests/old/shapes.cjs` keeps the old cars and boulders so `layout` can still prove that saved worlds don't move (it also sets `W.plainBreaks` and `W.M.ceiling = null`).
- **13a, light** (`post.js`, `skylight.js`, `world.js`): the scene is linear light in 16-bit targets with one film curve; `W.REFLECT` and `trueColours` give every surface its real brightness; a grid of open sky round the player lets daylight in through windows.
- **13b, ground, walls, rooms** (`turf.js`, `textures.js`, `engine_gl.js`): layered ground, turf blade by blade, walls painted at true size, wear by `mat._wear` (1 walls and rock, 2 roads: repairs, sealed cracks, oil, loose stones that never repeat).
- **13c, bodies** (`sculpt.js`, `human.js`, `dress.js`, `zombie_body.js`, `body_worker.js`): shapes are distance functions skinned by `Z.Sculpt.nets`; faces, hands, muscle, cloth with folds, kit; near and far mesh (`ZM.details`); made in background workers. Shader kinds by `mat._body` (1 to 6 bodies, 7 car paint, 8 car trim) with the per-point `aBody`.
- **13d, first person** (`weapons.js`, `npcs.js`): sculpted arms and gloves, guns with real outlines and worn finishes, people hold rifles in two hands.
- **13e, vehicles** (`carbody.js`): saloon, hatchback, estate, pickup, army truck, quad bike and wheels as one shell each with hollow cabins, glass, seats; `CB.crash` bends wrecks; `CB.update` swaps detail by distance; `W.makeCar`, `makeTruck`, `charCar`, `stripCar` keep the old random draws.
- **13f, world** (`rocks.js`, `farland.js`): boulders, rubble, torn edges on broken walls, towers and houses with windows, hills on the horizon, lamps that light their rooms, severed limbs that are the zombie's own (`cutPart` in `zombie.js`).
- **13g, load:** settings Sky Light, Contact Shading, Turf; on the auto setting `G.adapt` draws smaller first, then sheds turf, sky light and contact shading, and takes them back at most twice.

### Round 14: realistic collisions (owner, 2026-12-16)

- Player and zombies: swept capsule against boxes and terrain so nothing passes through at speed, step-up and slope limits, zombies pushing each other and the player instead of overlapping.
- Ragdolls, litter and thrown objects: proper contacts with friction and bounce, resting without jitter.
- Vehicles: crashes push and damage both sides; bullets go through thin materials and stop in thick ones.

Built (2026-12-26), in `public/js/contact.js` (`Z.Contact`), tested by `tests/round14.cjs`:

- **Moving:** `move` goes in steps shorter than the body is thick and slides along what it meets; the zombies and people use it, the player has the same with its own speed handling. `slip`: bare ground steeper than about 50 degrees can't be climbed and slides you down.
- **Crowds:** `crowd` (called from `game.js` after the zombies) parts everyone who overlaps, the light one giving way more, evens out their speeds, pushes you at most 1.7 m/s, and a sprint into a light zombie makes it stumble. About 0.01 ms a frame for 16 of them.
- **Bodies:** `pile` lays the later body on the earlier one; `nudge` lets walkers and cars shove the dead; they sleep once no joint has moved a centimetre in a third of a second (`rd.still`), and what lay on a body that goes is woken (`stirNear`).
- **Loose things:** barrels, cans and small props share a blow by weight, stand on each other and come down when the one below goes (`physics.js`); litter knocks litter (`litter.js`); grenades bounce off bodies and push barrels. Lying barrels now go to sleep (they never did, because `tiltV` was left over).
- **Cars:** eight points round the car; `blow` is one impulse with turning and scrape, so a glancing hit slides by, a corner swings the car, and two cars share it by weight. `VH.dent` leaves the front or side pushed in until it is mended (`CB.geos(name, fine, 4 or 5)`). Wrecks are shoved, with their collider and fire (`VH.skids`); after the chunk unloads they are back where the world put them. People are knocked down as zombies are.
- **Bullets:** `pierce` takes off force by the metres of stuff along the shot and what it is (`DENSE`); cars, crates and cupboards count as their two skins, an engine block as nine centimetres of steel.

### Round 15: what the older notes left open (found 2026-12-26)

The check behind "every line is built" covered `docs/WORLDGEN_SPEC.md` only. Reading every "Still to do" and "Not done yet" in this file against the code found these never built. All are built now (1.0.16).

- [x] Camp daily routines by role: guard, lookout, cook, medic, scavenger; work, eat, socialise, sleep, stand watch; dropped when danger comes (round 10b). `public/js/people.js`: `Z.Routine`, with `Z.Path` for finding the way on foot; places come from `campsite.js` and `camps.js` (`c.campPlaces`).
- [x] People's animations: idle weight shifts, sit, sleep, cook and work, reload, sprint, peek from cover; they fall as ragdolls instead of vanishing (round 10b). `Z.Pose`.
- [x] Camps keep their state: who died stays dead after you leave and in saves (round 10b). `NPCs.campDead`.
- [x] Real cover: people go to something solid between them and the enemy, crouch, lean out to shoot, reload behind it (round 10b). `Z.Cover`.
- [x] Zombies: frenzy sprints when you bleed close by, and crowds that break a door faster together (round 10b).
- [x] Bosses with a profile of their own (round 10b): `AI.profiles.boss` and `.apex`. A roar and a straight charge you can step out of, reeling when they hit a wall; they rally the dead when hurt, throw rubble at you when you stand out of reach, and rage near the end.
- [x] Generator 16, `public/js/wild.js`: fallen logs and undergrowth at forest edges, farm gear by barns, junk against walls, hedgerows, field fences and gates, ponds (they answer through `W.riverInfo`, so all the water rules hold in them), ivy on old towers (rounds 10 and 11).
- [x] Generator 16: woods thin out by the land's own noise instead of ending at a block's edge (round 11). Kept as it was: a block still has one biome for what is built on it; the ground cover and the trees blend across.
- [x] Generator 16, `public/js/halls.js`: churches (small towns, the city, alone in the country with a graveyard) and warehouses (round 11a).
- [x] Generator 16: chairs and stools as loose bodies (`PH.SMALL`); wall and floor wear by room (`wear` in `buildings.js`, the `wear` sheet in `textures.js`) (round 11a).

Tests: `tests/round15.cjs` (people, bosses, frenzy), `tests/round15b.cjs` (the new world parts). Generators 1 to 15 build exactly what they did (`tests/layout.cjs`).

## The polish rounds (owner, 2026-12-26)

"i only want you to fine tune and super polish the gameplay , graphics , physics , animations , and models , props and assets". No new features, places or systems. Weakest first, from pictures of the running game; each round is tested, compared before and after, checked for drawing cost, merged and released.

- [x] **Before the polish** (asked the same day): Arcade is only the dead and animals (`G.noPeople`, `tests/arcade.cjs`); Survival spreads people out, most to least: zombies, infected animals, people and healthy animals (`Camps.SPREAD`, `NPCs.loner`, `tests/spread.cjs`). v1.0.17.
- [x] **P1, rooms** (`furniture.js`, `tests/furniture.cjs`): every piece was a few plain boxes and every building wore the same torn wallpaper. `Z.Furn.dress` swaps the shape inside the same bounds; `Z.Furn.finish(use)` picks walls, floors and ceilings; other box props get eased edges.
- [x] **P2, streets** (`overgrow.js`, `tests/overgrow.cjs`): the owner's five world pictures of Dec 16 show overgrown streets and rows of dead cars; ours were clean and empty (found unfinished). Green is only to look at and shows in old saves too; the cars are generator 17. Roads, painted lines and pavements age in the shader (`_wear` 2, 3, 4). Cars draw in three levels (`carbody.js`, `CB.level`), with one merged stand-in for the shadow.
- [x] **P3, props and models:** sandbags that read as boulders, barn paint like camouflage, the brown strip along dirt roads, shop shutters streaked with blood, checkout counters and other `interiors.js` pieces still made of boxes, plain warehouse and farm surfaces, pine bark outlines, white pebbles, the too-blue pond, headstones; then zombies, people, animals, guns and hands close up.
  - Built for v1.0.20: filled sandbags, clean cloth, worn dirt roads, darker mossy boulders, half-buried ground stones, still ponds, truer metal and skin; sculpted animals with fur, planted feet, falls and carcasses (`animals.js`, `Z.Beasts`, `tests/animals.cjs`); hits land limb by limb; recoil, steps, jump and trigger grace (`tests/feel.cjs`).
  - Built for v1.0.21: street props and fallen logs (`streetprops.js`, `wild.js`, `tests/props.cjs`), fire engine, vault door, framed glass, tills, dummies, drinks machines, press and hose reels (`interiors.js`, `furniture.js`), moss only on rocks (`_wear` 7).
  - Built for v1.0.22: gun steel without repeating flecks, seated rear sights and rails on classic receivers, straw bales with strings (`W.makeBale`), tin roofs at true scale, calmer weatherboard and barn paint, one gain for all colours on two-coloured textures (`trueColours`), surfaces that come back empty from a texture worker are painted again (`Z.texRedo`), a shade per 40 m block for brick, concrete and siding (`_wear` 8, 9, 10 in `engine_gl.js`).
  - Built for v1.0.22: loot lies on what is under it (`restOn` in `buildings.js`, `L.rest`), small things with nothing under them are left out (`d.none`), framed whiteboards never across a doorway.
  - Built for v1.0.23 (world generator 18, `landmarks.js`, `tests/landmarks.cjs`): the special places in the country were bare boxes with trees growing in them. Police, hospital, fire and gas stations now come from the town building kit; the bunker has a guard room and a laboratory, the convoy a container and sandbags, and the radio tower stands on a deck clear of the river. `pois.js` keeps the old ones for older worlds. Lids of drums are flat (`W.makeBarrel`).
- [x] **P4, animations:** first person (sprint, reload, melee, landing), zombies (attacks, climbing, hits), people, animals.
  - Built for v1.0.21: posed swings and throws (`GN.SWINGS`, `startThrow`), four zombie attacks (`attackPhase`), `tests/bodies.cjs`.
  - Built for v1.0.22: climbing by handholds (`climbPose`, `limbTo`, `Z.Base.gap`), crouched people aim level. Looked over and fine: sprint, reloads, people walking, strafing, aiming.
  - Built for v1.0.23: an animal's bite lands when its head is furthest out (`lunge`, `closeJaws` in `pois.js`), so it can be dodged, and never through a floor.
- [x] **P5, physics:** thrown things, ragdolls, cars. (Doors that open would be a new feature, so they are left out.)
  - Built for v1.0.21: throws that tumble, bottles that break, ragdolls the same at any frame rate.
  - Built for v1.0.22: cars grip by the ground under them (`tyres`), understeer, slide outwards, roll on, handbrake turns (`tests/cars.cjs`).
- [x] **P6, gameplay:** gun feel, stamina, loot, day and night difficulty, very dark nights.
  - Built: recoil, buffers, sprint (1.0.20 and 1.0.21), flashlight that reaches (1.0.21), loot that lies on things, and in Survival the strength of the dead levels off (`G.growth`; 1.0.22). Measured for 1.0.23 with a player who keeps moving and shooting, 20 minutes in: about 1.5 times as many zombies near you at night as by day, and he lives through both.

## Where it stands (2027-01-01)

Released: destruction (1.0.27), creatures, driving and rubble (1.0.28), destruction by weight (1.0.29), the Tab menu, items, stations and building (1.0.30), trust, company, settlements and living camps (1.0.31), and the round over the whole game (1.0.32). Nothing new starts until the owner says so.

**The round over the whole game.** A front page that leads to Survival (three saves, asks before one is replaced) or Arcade (stash, loadout, contracts); `guide.js` first steps; `toolcare.js` tools that wear and are mended; the map as a folded paper map that learns what you have seen; every item and recipe with a picture of its own; speech and menus in plain words; keys given another job in Settings leave their old one; zombies who search spread out; sitting birds are drawn. `tests/front.cjs` plays the first minutes, and checks that every station and piece can be reached from what you find outside.

**Destruction, second round (owner, 2026-12-30: "almost mimics real life").** `rigid.js` is a solver for boxes with weight, spin and friction, run in a worker (`rigid_worker.js`, `rigid_do.js`); `debris.js` draws every loose piece with one bone each from shared lists; `load.js` works out what each part of a wall carries, and what carries too much cracks, leans and gives way; `fracture.js` holds the patterns, what falls, and how a piece breaks where it strikes. Wooden walls are boards on a frame: two thin skins with uprights between, which come down as strips, single boards and uprights (`sheets`, `studs`, `splinter`). Brick doesn't hang together in strips under three courses (`thin`). A blast thins out fast (`F.hit`): a grenade opens a hole in brick.

**Items, crafting, stations, building.** `items.js` (what each thing is, how to use it, what for; `C.usesOf` counts its uses), `pack_ui.js` (the Tab menu: inventory, crafting, skills, settlement; pictures are drawn by the game itself), `craft.js` (recipes, stations, time, queue), `harvest.js` (what you gather and with what), `pieces.js` (every building piece in four materials, its snap points and cost), `builder.js` (placing, undo, repair, ladders), `build_ui.js` (the catalogue). Survival only.

**Trust and company.** `trust.js`: everybody you meet has a book from 0 to 100; helping, gifts, trading and rescues raise it, theft and harm lower it, and at 60 they say yes. `company.js`: what somebody does who walks with you and you stand still. One companion at a time.

**Settlements.** `settle.js`: a flag claims the land round it (28, 40 or 55 m); everyone who lives there has needs, a mood with its reasons, skills, friends and the jobs you order; an hour of their lives is worked out with numbers, and bodies only exist near you. Places to sit, sleep, cook and work come from the pieces you built. Attacks are real when you are near and numbers when you are not; nobody dies in one attack unless already hurt. `settle_ui.js` is its tab.

**Camps.** `people.js`: guards walk a round outside and change posts, others work, haul, search the ground outside, garden, cook, wash, eat, talk and sleep by the hour.

Waiting on the owner: how 1.0.32 plays, and the speed report (F3, then F8) once their graphics card is free.

## After 1.0.32: the owner's list of 2027-01-01, in order
- [x] **Lag and sound dropouts** (1.0.33). The game waited for the graphics card and kept every street it had left in memory (`CarBody.live` held each wreck's whole block). The sound engine drowned in big fights; rebuilt (sound_dsp.js, sound_bank.js, sound_worker.js, audio.js).
- [x] **Sound polish, people outside camps alive** (1.0.33).
- [x] **Infection and limbs by the owner's rules** (js/ill.js, tests/ill.cjs): only carriers (half the dead, half the infected animals), only after more than 3 hits from one of them, climbs only on hits, takes maximum health with it; at 100% five minutes, then you turn. Antibiotics take 50 off, a poultice 12, a serum all.
- [x] **At least five attacks for every zombie** (js/attacks.js, 76 moves, tests/attacks.cjs).
- [x] **Materials by strength and tool** (js/grit.js, tests/grit.cjs), for people, the dead and animals alike.
- [x] **Reloads part by part** (`A.plan` in audio.js, the `r_*` sounds, played by the hands in weapons.js; tests/foley.cjs). Before: three sounds, two of them late.
- [x] **Steps by surface** (js/ground.js, tests/steps.cjs): while a block is built every flat top you could stand on is written down with its material; 18 surfaces. Before: indoors was always stone, a town always concrete, and a 90 Hz thump made up most of every step.
- [x] **Your own feet and body** (js/selfbody.js): the same planted feet as everybody else (gait.js), on the top you see; steps are heard when that foot lands; finer jacket, no pouches; a whole shadow.
- [x] **Balance**: measured with a player who reloads, misses and tires (a minute in a small town, a town, and a big city at night): blows, acid and blasts still cost, infection climbs slowly.
- [x] **Living world**: people build and mend homes (js/deeds.js), drive (js/drivers.js), break in with tools, hide from hordes, raid other homes (`home_raid`); they see to their hurt, make bandages, tools and rounds, hunt, trade with the next place, look one over before a raid, and carry home wood, water and finds (js/errands.js, tests/errands.cjs); half of those the dead kill get up again as themselves (js/ill.js). Whole days watched in camps of survivors and raiders.
- [x] Leftovers: a floor no longer reaches metres past its last wall unless something on another side holds it too; wall cracks are left out where they would be thinner than a dot of the screen; the HELIOS lab's direction was put right in 1.0.32.
- [ ] 60 fps on the owner's PC unconfirmed (wait for their word); five tiny props slightly off.

## Building, crafting and inventory (owner, 2026-12-29)

What the owner asked for: building and crafting as deep and as good to use as the best survival and base-building games, with real menus, stations you can find, far more pieces and options, and no bugs. The Tab key opens one menu with tabs for inventory, crafting, and skills and perks; building stays on B. Every item has a picture, a description when you hover over it (what it is, how to use it, what it is for) and a real use. Survival only: Arcade keeps what it has. The game has its own identity: no other game is named anywhere in it.

**What there is today (played through and read, 2026-12-30)**

| | Today | Gap |
|---|---|---|
| Finding stations | Furnace and chemistry table exist, on the F8 and F9 keys at the far end of the build bar; F6 opens a debug view instead of the dart launcher | They have to be the first things you see. No workbench at all |
| Station rules | "Forge" and "campfire" recipes can be crafted anywhere, because nothing checks for the station | Stations have to matter |
| Stations at work | You click, it is done | Fuel, slots, time, output you come back for |
| Recipes | 27, one flat list | Groups, search, amounts, a queue, better ones as you level |
| Pieces | 22: 2 walls, 2 floors, 1 pillar, no door, window, stairs, roof or furniture | About 80, in four materials |
| Placing | Snaps to fixed offsets for each pair of pieces, so new pieces never line up, and quarter turns only | Every piece has its own snap points; turn by 15, 45 or 90 degrees; free placing; height |
| Editing | Demolish, upgrade | Also repair, pick a piece like the one you look at, undo, move |
| Menu | A bar with 22 keys | A catalogue with pictures, groups, search, costs, and nine favourites |
| Items | 41 without guns and gun parts; one square each, never stacked; a coloured square with an emoji | Stacks, pictures, descriptions, sorting, splitting |
| Items with no use but selling | 7 of 41: gold watch, jewelry pouch, silver bars, military optic, field radio, encrypted drive, archive reel | See below |
| Dropping | A dropped item is gone | It lies on the ground |

**What the seven get to do** (nothing stops existing, so old saves keep everything): silver and jewelry melt down to silver for electronics and for silver-tipped bolts; the watch gives parts for timed charges and motion sensors; the optic goes into turrets and scopes; the radio becomes a base radio that calls the trader and warns of hordes; the drive and the reel teach recipes when you study them at a workbench or a projector.

**Rounds**
1. *Inventory:* the Tab menu with its three tabs, a picture and a description for each item, stacks, sorting, splitting, dropping, quick slots; the build and craft bugs above; other games' names out of the whole game.
2. *Stations and crafting:* hand crafting for the basics; campfire, workbench, furnace, anvil, chemistry table, sewing table, water collector, drying rack and garden beds that really work over time; recipe groups, search, amounts, a queue; tools from stone to steel that wear and can be mended.
3. *Building:* the pieces, their snap points, the catalogue, the four materials, doors, windows, stairs, roofs, beams, furniture, lights; repair, pick, undo, free placing.
4. *Everything together:* one large round of play, fixes and improvements in both modes, then a version for the owner to test. Then wait for the owner.

Checks in every round: old saves load with everything in them, Arcade is unchanged, frame time is no worse.

## Next, in order

The polish rounds above come first.

1. **Play it on a real graphics card.** Everything here was checked in headless tests and in pictures from a software renderer, so the frame rate at each quality setting, and how driving and crowds feel, still need a real play-through.
2. **Keep splitting `game.js`** if it helps: extraction, interaction (hold F) and the weapons section are the biggest pieces left.

## Requested 2026-12-27/28 (in this order)

- [x] **D1 Dog attacks.** Cause: a hunting animal ran to your exact position and stayed inside you (mean 0.26 m), so you looked straight down and had to turn 825 deg/s, and it bit 43 times a minute. Now: crouch, leap, jaws, break away, circle (`MOVES`, `attack` in pois.js; `play` in animals.js). Bites can be dodged, a good hit throws it off, pack mates take turns, bodies never overlap. Bears rear up and swing, boars lower the head and rush, ravens swoop. Measured in tests/animals.cjs ("attacks").
- [ ] **F1 Performance (first big part done, in 1.0.23; waits for the owner's own readout).** What never moves is joined into a few hundred meshes (js/batch.js), everything that builds land pauses, GL commands per frame 40,700 to 10,200-12,700, own work per frame about half. Readout: F3 shows, F8 copies, Settings > Performance > COPY REPORT. Easy 60+ fps at max graphics, 1080p, RTX 3060 Ti (8 GB) / Ryzen 9 16 core / 32 GB. The user sees it choppy and slow everywhere on that card. Copyable readout first (chip, resolution, scale, fps, slowest frames, CPU/GPU ms), then the worst costs first. Don't quietly turn effects down.
- [x] **L1 Levels (js/levels.js, tests/levels.cjs, in 1.0.23).** Every creature and person has a level; attack power and base health rolled in a range set by the level; all levels mixed; the mix rises with the player's level. Must replace `G.growth`/`zombieDmgMul`/`hpMul`, not stack on them. Old saves and Arcade.
- [ ] **H1 Hands.** Sculpted hands with a real finger skeleton for the player (first person and body) and everybody else, infected too; fingers closed round guns, tools, bombs, wheel, food; reloads, swings, throws. Check every weapon by picture. Then a short performance check again.

### Paused by the owner, 2026-12-28 ("stop for now"): where each piece stands
Released: 1.0.23 (main, 59faf5a). Nothing after it is pushed or released. Resume only on the owner's word. Order of what is left:

1. **F1 Speed: built, not fully tested, local commits on `survivors-fixes`.** Owner's readout from 1.0.23: 36.8 fps average, 11.8 in the slowest 1%, script 20.2 ms, card 12.1 ms. Built since: one vertex buffer per block with a depth pass first (batch.js, engine_gl.js `uSlab`), plants near you as one set per shape with thin tufts past 25 m (`B.pool`), far cars as three pieces (carbody.js `lump`), land built in the time a frame has to spare (game.js, `Perf.restMs`), cached bevelled boxes and crates, `G.warmUp` behind the loading screen, a clearer report (perf.js: first 15 s apart, long frames as the browser saw them, quality by name). Checked: tests/speed.cjs passes; joined and separate pictures match in four places apart from plants still loading in. In the test street GL calls a frame went from 6,386 to 3,988 (measured before the last changes). Not done: the full test run (stopped before any test finished), pictures at night, in build mode and with walls broken, cellars, a look at `warmUp` in a real browser, the crash shapes built by a timer in vehicles.js. Then release as 1.0.24 and ask the owner for a new readout. The speed on a real card is not known.
2. **P1 Floating props, placement, collision: not started.** A check over many seeds, kinds of building and slopes that lists every prop not resting on something, sunk, overlapping or blocking a doorway; fix the rules at the cause; keep the check as a test; collision shapes that match what is seen; old saves keep their maps.
3. **H1 Hands: built on branch `hands` (f2c7b54), not merged.** Grips on guns, tools, wheel, food, bandages; car clocks. Left: run tests/hands.cjs and tests/bodies.cjs again after their last fixes, merge onto the speed work, full test run, before and after pictures, a short speed check (people near you carry full guns now).
4. **X1 Destruction: not started.** First look at what breaks today and write the plan here. Breaking by material where it is hit and by weapon strength, parts fall without support and what rests on them falls too, debris that settles with limits, dust and sound, holes to see, shoot and walk through, saved, works with cover, paths and base building, inside the frame budget.
5. **V1 Variety: not started.** 10 land, 4 flying, 6 water animals, each healthy and infected; 15 kinds of zombies; 15 kinds of people (raiders, survivors); individuals keep looking different. First count what exists toward each total and report that list.

### Resumed 2026-12-29
**P1, props (built 2026-12-29).** `tests/rest.cjs` finds what hangs in the air (land cut into 7.5 cm cubes; whatever the ground can't reach by touching cubes) and what is sunk, doubled, blocking a door or solid in another shape than it looks. The causes it found, all fixed at the rule that placed them: pictures on side walls stood half a metre off the wall; rubble, posts, signs and bricks beside a building stood at the height of its floor instead of the ground outside; open dumpster lids, fallen pump screens, crane weights, bench and hall lamps, garage doors, gutters, fire escape rails and roof units had nothing holding them; boulders were solid as one circle (now three), and a tipped chair or barrel was solid where it had stood (and jumped by half its length when touched). Positions in old worlds stay the same; only heights and hangers changed, so old saves get the fixes too.

**X1, destruction: how it is today.** A wall panel (up to 3.85 m by a floor) has one health number. At zero the whole panel vanishes, random boxes fly off and are deleted after some 10 s, and a frame of random stubs stays. Bullets, a sledge and a rocket differ only in the number. Window frames, sills, pictures, curtains, shelves and lamps on the wall belong to other meshes and stay in the air. A floor is one slab for the whole building. Nothing is saved: a reload repairs it all.

What will be built, in rounds, each tested and released:
- **X1a Walls break where they are hit (js/fracture.js).** Each panel gets a pattern of cells for its material: bricks in groups along the courses, concrete in uneven slabs, boards along the grain, plaster on studs. Cells take damage from where and how hard the panel is hit (bullets chip and go through, a sledge knocks a cell or two out, a blast opens a hole as big as its force). A cell that goes leaves a hole you can see, shoot and, if it is big enough, climb through; the solid shape is what is left. Cells that no longer connect to the floor, the ceiling or the next wall fall as one piece.
- **X1b What falls behaves.** Pieces with weight that turn, hit, break again and come to rest on the floor and on each other; at rest they are drawn as one mesh and stay. A limit on how many move and how many stay. Dust, sound and splinters by material. What hung on or stood against the broken part (frames, pictures, shelves, lamps, vines) comes down with it.
- **X1c Buildings hold themselves up.** Floors and roofs in bays that rest on the walls under them; a bay with too little left sags, creaks, and comes down with what is on it. Load moves to the next wall.
- **X1d Glass, metal, wood, props.** Panes crack, then fall as shards from the frame; metal bends and tears; furniture and crates break into their own boards; street props bend and snap.
- **X1e It lasts.** Holes and fallen floors are saved and come back on loading and when you walk away and return; zombies, people and cover use the holes; base walls use the same rules.
- Budget: under 2 ms in a frame with a blast on the reference PC, nothing while nothing breaks.

## After the test of 1.0.34 (released as 1.0.35)

- **Zombies that vanished while attacking:** the lunge moved the hips a little every frame and was never taken back, so the body slid away from the zombie (up to 25 m in a minute). The hips start each frame over the spot the zombie stands on. `tests/present.cjs` watches a crowd in the street and in a house.
- **Black patches after a break:** the burnt mark of an explosion stood upright in the air (a helper vector was used twice); it lies on the ground now, tilted with it, and only where there is ground under all of it. The picture is no longer wiped after it was drawn when the game changes its size on a slow computer. Broken pieces have no corner without a direction; loose pieces don't count as solid blocks for the sky's light; the shaders refuse a colour that is no number. `tests/blackbox.cjs`.
- **Sound with distance** (`audio.js`): half as loud each time it is twice as far, duller through the air, late by the speed of sound, muffled behind walls (less so round a corner), through the head model from its own place (26 voices), with the first bounces of the ground or the room, and more of the place than of the thing from afar. Your own steps, shells and hands sound from where they are on you.
- **Loops that never played:** engines, wind, rain, night, rooms, fires, the helicopter and the score's drone start from silence, and since 1.0.33 a check against sounds too faint to hear refused them. They play again, and the test listens for them.
- The round towers of Victorian houses have sash windows that follow the wall, in place of a black slab.
