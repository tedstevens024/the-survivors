# The Survivors

A 3D first-person post-apocalyptic open-world zombie survival game built **100% from scratch** on a custom raw **WebGL2 PBR rendering engine** and a custom **procedural Web Audio DSP synthesizer** — no ready-made engine, library or downloaded asset anywhere.

## Quick Start

### Option 0: Download and play (Windows, nothing to install)
Every change merged into `main` is built by GitHub into a Windows app on the [Releases page](https://github.com/tedstevens024/the-survivors/releases/latest). Download `TheSurvivors-portable.exe` and run it, or download the `.zip`, unzip it and run `The Survivors.exe`. Saves and settings are kept between versions. Windows may warn about an unknown publisher the first time (the app isn't code-signed): choose **More info**, then **Run anyway**. If the game ever crashes, the reason is written to `%APPDATA%\the-survivors\crash.log`, and Settings in the game has a **Copy crash log** button.

### Desktop app from the source (Electron)
```bash
npm install
npm run desktop      # runs the game in its own window (F11 full screen, Ctrl+Shift+I developer tools)
npm run dist:win     # builds the Windows portable .exe and .zip into release/
```
The desktop app gives the game a 4 GB memory limit, asks for the fast graphics card and reloads by itself if the page or the graphics process crashes. The browser version below still works the same.

### Option 1: One-Click Launcher (Windows)
Double-click `Start Game.bat` (or run `node launch.cjs`). It starts a zero-dependency local HTTP server on `127.0.0.1` and opens the game in your browser.

### Option 2: Vite Dev Server / Production Build
```bash
npm install
npm run dev      # Dev server at http://127.0.0.1:5173/
npm run check    # Syntax-checks every module in public/js/
npm run build    # Builds production bundle into dist/
```

### Automated play-test
```bash
npm test         # Checks the texture workers, that every shader compiles (with glslangValidator, where installed), that the sky model behaves like a real sky and the sky, fog and exposure settings switch cleanly, that TAA never leaves its camera nudge behind and dynamic resolution steps down and back up, that ground detail stays out of the river and rain, wind, wetness and lights behave, that zombie poses blend, hits flinch and settle, ragdolls hold their shape, spray patterns and gun springs behave and litter falls, rests, gets kicked and thrown, that impacts and wounds behave and the motion blur, depth of field and lens switches work, that grass and bushes hide you, packs fan out around you and a hurt arm shakes your aim, that the sun is a realistic size with a tight glow, that distant land reaches the horizon with the near chunks cut out of it and the haze stays light, that the river reaches its banks and you wade, swim, dive, run out of breath and float back up while barrels, litter and bodies float and drift and zombies wade, that seeds build the same world, that saves load back, that the trader and quests work, that building mode places and demolishes pieces, that keys and mouse buttons do what they should, that game modes, pacing, events and the blood moon behave, that copied gun shapes match fresh builds and that baked trees, rocks and crates still wake, fall and break, then boots the game headlessly and plays Survival + Arcade with seeded random numbers, so a failure can be replayed with `SMOKE_SEED=n node tests/smoke.cjs` (about 10 minutes)
npm run perf     # Walks a straight line for 90 s and counts long frames while the world streams in
```
See [`docs/PLAN.md`](docs/PLAN.md) for the current plan and handoff notes, and [`docs/REVIEW.md`](docs/REVIEW.md) for the code review.

## Two ways to play
1. **Survival:** you land at dawn with a pistol, a little food and a question: what started it? Everything else is found, gathered or made. Cut timber, dig clay and ore, hunt, grow food; build in wood, stone, concrete and steel; make tools, guns and medicine at six stations. Tools wear and can be mended. People remember what you do: win enough trust and they travel with you, or live and work in the place you claim with a flag. Traders open from 06:00 to 22:00. Every few nights the moon comes up red. There is a story in six parts to follow, or not. Three saves.
2. **Arcade:** only you and the dead, with infected animals among them. Points buy guns from the walls, perks, caches and the forge; get out by radio pickup, toll gate or storm drain with what you carry. Between raids there is a stash, a gunsmith, traders and contracts.

## Architecture & Module Map (`public/js/`)

The engine and gameplay modules live in `public/js/` and are loaded in order by `index.html`:

| Layer | Files | Responsibilities |
|---|---|---|
| **Custom Raw WebGL2 PBR Engine** | `math.js`, `scene.js`, `engine_gl.js`, `geo.js`, `textures.js`, `tex_worker.js`, `post.js`, `atmo.js`, `util.js` | Physically based sky (Rayleigh + Mie + ozone single scattering) driving fog, sun and ambient colour, height fog with dawn mist, eye adaptation from a non-blocking brightness readback, Cook-Torrance GGX PBR, 2-Cascade CSM + real-time flashlight shadows, 1024×1024 height-packed POM, SSR, SSAO, God Rays, Anamorphic Bloom, TAA (8-sample Halton jitter, reprojection, YCoCg colour clipping) with FXAA fallback, dynamic resolution, contact-hardening soft shadows, flowing river shader with Fresnel, glints, caustics and rain rings, wetness and puddles, world wind, instanced ground detail, up to 24 ranked point lights, Low/Medium/High/Ultra presets, 18-bone GPU skinning, instancing, frustum + 3-tier LOD culling, `renderQuad` fast-path, full GPU resource disposal (`Z.disposeObj`) |
| **Procedural World & Destruction** | `world.js`, `farland.js`, `terrain_worker.js`, `buildings.js`, `destruct.js`, `pois.js` | Chunk-streamed infinite open world (off-thread Web Worker terrain) with distant land, woods and towns drawn out to about 640 m, meandering rivers you can wade, swim and dive in (waves, ripples, buoyancy and current, `water.js`) & bridges, 100%-enterable multi-story buildings, wall breaching & cascading collapses, Story POIs (HELIOS Bio-Lab, Bravo Convoy, Gas Station, Hospital, Police, Firehouse, Radio Tower) |
| **Base Building & Physics** | `physics.js`, `litter.js`, `structural.js`, `base.js`, `vehicles.js`, `heli.js` | True ballistic drop/penetration/ricochet, material support & collapse solver (`Wood → Stone → Concrete → Steel`), 22 buildable structures & traps (`1–9, 0, -, =, [, ], \, F1–F2, F5–F9`), 3D sagging power cables, drivable vehicles with 1st-person cockpits, trunk storage & roadkill ragdolls, and loose cans, bottles and boxes that roll, get kicked and are thrown by blasts |
| **4-Layer Zombie AI** | `zombie_body.js`, `zombie.js` | Seeded body generation and shared body prototypes (`zombie_body.js`); active Ragdoll + terrain-conforming 2-bone foot IK, locational leg crippling/crawlers, knockdown & push-up recovery, zero-omniscience sensory perception & cover prediction, Utility AI brain, 6 coordinated archetypes (`screamer`, `stalker`, `runner`, `bloater`, `juggernaut`, `spitter`) |
| **Living world: balance of the dead, animals and people, factions, rivals** | `ecosystem.js`, `nemesis.js`, `npcs.js`, `pois.js` | 80/15/5 Zombies/Wildlife/Humans threat budget, Global Acoustic/Heat field, 5 off-screen migrating hordes, 3-tier human faction reputation (`Hostile Raiders -100`, `Cautious Survivors 0`, `HELIOS Militia -25`), Shadow-of-Mordor Human Nemesis hierarchy (`Grunts → Lieutenants → Warlords`) with persistent memory, 3D bone-attached visual scars/adaptations, Sworn Allies, Blood-Feud betrayals, Nemesis Zombification, and Split Healthy vs. Infected Wildlife with live viral conversion |
| **Survival: things, building, people** | `items.js`, `craft.js`, `harvest.js`, `pack_ui.js`, `pieces.js`, `builder.js`, `build_ui.js`, `toolcare.js`, `trust.js`, `company.js`, `settle.js`, `settle_ui.js`, `people.js`, `guide.js` | Every item with its shape, picture, words and use; recipes with stations, time and a queue; what grows and lies about; the pack; building pieces that snap to each other and carry weight; tools that wear; what people think of you; companions; your settlement with its jobs, needs and attacks; camp life; the first steps |
| **How people live, what hits and what holds** | `roam.js`, `deeds.js`, `errands.js`, `drivers.js`, `attacks.js`, `ill.js`, `grit.js`, `ground.js`, `selfbody.js`, `sound_dsp.js`, `sound_bank.js`, `sound_worker.js` | Homes outside the camps; people build, mend, drive, break in, hunt, trade, scout and see to their hurt; five or more attacks for every kind of zombie; infection and broken limbs; how hard each material is for each tool; what lies underfoot and how it sounds; your own feet and body; all sounds worked out in code |
| **Weapons, Progression, Audio & UI** | `weapons.js`, `attach.js`, `progression.js`, `stations.js`, `campaign.js`, `audio.js`, `fx.js`, `map.js`, `settings.js`, `hub.js`, `game.js`, `game_trader.js`, `game_build.js`, `game_input.js`, `game_director.js`, `game_save.js`, `ui.js` | 156 procedural firearms + 5 3D melee tools, 3D interactive weapon mod workbench, 26 crafting recipes, zero-asset procedural Web Audio DSP (3 room-size convolution reverbs + 4-stem adaptive music), `[P]` Tactical World Map & waypoints, `[F4]` Faction & Nemesis Hierarchy Overlay, full Settings & 22-action Keybind Remapper |

## Controls
- `W A S D`, `Shift`, `Space`, `C` or `Ctrl`, `Q` / `E`: move, sprint, jump or climb, crouch or slide, lean
- Left and right mouse, `R`, `1` `2` `3`, `G`: fire, aim, reload, change guns, grenade
- `V` / `M`: swing your tool (fight, chop, mine) / change tool
- `F` (hold): use, search, gather, talk, drive, mend
- `B`: build (Survival: the whole catalogue; `T` material, `R` turn, `H` shows how firmly it stands)
- `Tab` / `K`: inventory, crafting, settlement, skills and perks; `4` to `9`: your quick keys
- `P`: map. `X`: patch yourself up. `Z`: eat or drink. `L`: flashlight
- Driving: `C` view from inside or behind, `H` horn, `L` lights, `Space` handbrake
- `F3`: speed readout (`F8` copies the report)

Every key can be changed in Settings.

See [`GAME_SUMMARY_AND_NOTES.md`](GAME_SUMMARY_AND_NOTES.md) for the complete architecture log and refinement history.
