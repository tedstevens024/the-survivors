# The Survivors: review (2026-12-14)

Repo: tedstevens024/the-survivors, commit dd4e55b (the only commit).

## What it is

A first-person zombie survival game in the browser, on a hand-written WebGL2 engine with no third-party engine and no runtime libraries. 33 classic `<script>` modules in `public/js/` share one global namespace (`window.Z`), about 1.5 MB of JavaScript in all. There are two modes:

- **Survival:** a helicopter drops you at dawn with one pistol. You scavenge broken guns, use a trader open only by day, follow a story campaign, deal with hunger, thirst, infection and blood moons, and build a base.
- **Arcade:** a hideout hub, wall-buys, perk machines, mystery caches and timed extraction raids.

The code grew out of Hold the Yard. The engine files (math, scene, geo, post) still carry Hold the Yard's "engine step E1 to E4" headers. Opus and Gemini then piled a lot on top: vehicles, a helicopter, destruction, structural building, an ecosystem of hordes, wildlife and factions, a nemesis system, NPCs, a campaign, a map and settings.

## How I tested it

No real browser or GPU was available in my workspace, because browser downloads are switched off there. So I built a headless harness instead. It runs the real game scripts in jsdom, with stand-ins for WebGL2, canvas 2D, Web Audio and the terrain Web Worker. It drives frames with fake time, injects keyboard and mouse input, and records:

- script errors
- every WebGL uniform that gets NaN or Infinity
- draw calls and triangles per frame
- GPU objects created and deleted
- CPU time per frame

I booted to the title, then played Survival and Arcade for 3 minutes each: walking, sprinting, shooting, aiming, reloading, melee, opening every menu, travelling far to stream new terrain, night and a 40-zombie horde, plus a long soak.

What this can't tell you: whether the shaders compile on a real GPU, how it looks, or real GPU frame times. All timings below are CPU only, on a 2.1 GHz server core, so a gaming PC will be faster. The relative sizes still hold.

## What works well

- **No crashes.** It boots and runs both modes with zero script errors. `node --check` passes on all 33 modules, and ESLint finds no undefined names.
- **No GPU memory leaks.** GPU objects stay flat over a long soak, and chunks stream in and out cleanly.
- **The engine is real and self-contained.** It has PBR shading, cascaded shadows, skinning, instancing and post effects, with no CDN dependencies.
- **The terrain worker is sound.** Heights come from the main thread, so collision and visuals match. I checked whether worker results reach the GPU after a chunk is first drawn, and they do.
- **There's a lot of game in it.** Both modes have real loops, and the systems talk to each other: noise, heat, hordes and the director.

## The most important problems

1. **The opening swarms you.** In Survival I stood still at the landing zone on day 1, which the pacing system labels "calm". There were 27 zombies within 20 seconds, including 11 runners, and they did about 670 damage in the next 30 seconds. Arcade is similar: 580 damage by 40 seconds. Two spawners stack with no shared budget: the director (minimum cap 14, fast fill under 10 zombies) and the ecosystem's migrating hordes, which can turn up right on the drop zone. The director's own comment says "Zombies ALWAYS dominate the world from minute 1".
2. **Long hitches.** 536 frames in 90 seconds took over 60 ms, and the worst took about 0.8 to 1 s.
   - `Zombies.spawn` costs 50 to 550 ms, because it builds a fresh skinned mesh for every zombie.
   - `World.stream` costs 80 to 250 ms whenever a chunk is built, all at once on the main thread.
   - `Zombies.updateNav` costs about 19 s over 90 s of play.
3. **Too many draw calls.** About 1,200 mesh draws per frame in the main pass, 2,100 including shadows, and up to 4,700 at night or with a horde. Almost all of them are single, unmerged static props. Rendering alone takes about 20 ms of CPU per frame before the GPU does anything.
4. **Slow first load.** Painting the procedural textures takes about 45 s in my harness, maybe 15 to 25 s on a fast desktop, with a frozen loading bar. Nearly all of that is per-pixel value noise in JavaScript, redone on every launch.
5. **A broken camera frame at the start of every run.** On the first player frame, `G.strafeRoll` is read before it's set (game.js:1671), so the camera gets a NaN rotation. That draws one garbage frame as you step off the helicopter, or at the start of an Arcade run.
6. **It still says Hold the Yard.** The page title, loading screen, title menu, launcher window and `Start Game.bat` all say Hold the Yard. So does GAME_SUMMARY_AND_NOTES.md. The launcher looks for "Hold the Yard" on port 5173 to detect a running server.
7. **No tests, and the docs oversell.** There's no automated test of any kind. The notes read like marketing ("AAA", "100%", "zero stutter!"), and some claims don't hold: there is stutter and the load is slow. That makes it hard for the next session, human or AI, to know what's actually true.
8. **Structure.** game.js is 2,477 lines and zombie.js about 2,070, in one global namespace. There's no module boundary to test against, and there are 47 unused variables.

## Fix plan, in order

1. **Quick fixes plus a safety net.** Fix the camera NaN. Rename everything visible to The Survivors. Add a Survival landing grace period, so day 1 really is calm, and give both spawners one shared budget. Add the headless harness to the repo as `npm test`, so every change gets checked.
2. **Hitches.** Pool and reuse zombie meshes instead of building one per spawn. Spread chunk building over several frames with a time budget. Make the nav update incremental.
3. **Draw calls.** Merge each chunk's static props by material, cull shadow casters harder, and check the instanced paths.
4. **Load time.** Speed up the noise, then cache the generated textures in the browser (IndexedDB) so only the first launch pays for them.
5. **Later.** Split game.js and zombie.js into smaller modules. Trim the notes to what's verified. Then move on to new features and upgrades.
