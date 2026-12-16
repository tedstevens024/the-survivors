# The Survivors

A 3D first-person post-apocalyptic open-world zombie survival game built **100% from scratch** on a custom raw **WebGL2 PBR rendering engine** and a custom **procedural Web Audio DSP synthesizer** — zero prebuilt game engines (no Three.js, Unity, Unreal, Godot, Cannon, Rapier, or Howler) and zero external runtime CDNs.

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
npm run check    # Syntax-checks all 42 modules in public/js/
npm run build    # Builds production bundle into dist/
```

### Automated play-test
```bash
npm test         # Checks the texture workers, that every shader compiles (with glslangValidator, where installed), that the sky model behaves like a real sky and the sky, fog and exposure settings switch cleanly, that TAA never leaves its camera nudge behind and dynamic resolution steps down and back up, that ground detail stays out of the river and rain, wind, wetness and lights behave, that zombie poses blend, hits flinch and settle, ragdolls hold their shape, spray patterns and gun springs behave and litter falls, rests, gets kicked and thrown, that impacts and wounds behave and the motion blur, depth of field and lens switches work, that grass and bushes hide you, packs fan out around you and a hurt arm shakes your aim, that the sun is a realistic size with a tight glow, that distant land reaches the horizon with the near chunks cut out of it and the haze stays light, that the river reaches its banks and you wade, swim, dive, run out of breath and float back up while barrels, litter and bodies float and drift and zombies wade, that seeds build the same world, that saves load back, that the trader and quests work, that building mode places and demolishes pieces, that keys and mouse buttons do what they should, that game modes, pacing, events and the blood moon behave, that copied gun shapes match fresh builds and that baked trees, rocks and crates still wake, fall and break, then boots the game headlessly and plays Survival + Arcade with seeded random numbers, so a failure can be replayed with `SMOKE_SEED=n node tests/smoke.cjs` (about 10 minutes)
npm run perf     # Walks a straight line for 90 s and counts long frames while the world streams in
```
See [`docs/PLAN.md`](docs/PLAN.md) for the current plan and handoff notes, and [`docs/REVIEW.md`](docs/REVIEW.md) for the code review.

## Two Game Modes
1. **Survival Mode (`7 Days to Die × Valheim × DayZ × Rust`):** Dawn helicopter insertion (`Operation: Blackroot`), 156 scavenged world weapons (broken or low-ammo), daytime-only Trader Outpost (`06:00–22:00`), Quest/Bounty Credits, 5-Act Project HELIOS Story Campaign & Rescue Gunship Finale, 7-day Blood Moon cycles, Bedroll respawns, 3-slot Survival Save/Load, survival vitals (hunger, thirst, temperature, bleeding, broken legs, infection), and Valheim-style structural base building & power grids.
2. **Arcade Mode (`CoD Zombies × Extraction Shooter`):** Hideout Hub, wall-buys, Perk Machines, Mystery Caches, Pack-a-Punch Forge, Points, and 45-minute extraction raids.

## Architecture & Module Map (`public/js/`)

All 41 engine and gameplay modules live in `public/js/` and are loaded in order by `index.html`:

| Layer | Files | Responsibilities |
|---|---|---|
| **Custom Raw WebGL2 PBR Engine** | `math.js`, `scene.js`, `engine_gl.js`, `geo.js`, `textures.js`, `tex_worker.js`, `post.js`, `atmo.js`, `util.js` | Physically based sky (Rayleigh + Mie + ozone single scattering) driving fog, sun and ambient colour, height fog with dawn mist, eye adaptation from a non-blocking brightness readback, Cook-Torrance GGX PBR, 2-Cascade CSM + real-time flashlight shadows, 1024×1024 height-packed POM, SSR, SSAO, God Rays, Anamorphic Bloom, TAA (8-sample Halton jitter, reprojection, YCoCg colour clipping) with FXAA fallback, dynamic resolution, contact-hardening soft shadows, flowing river shader with Fresnel, glints, caustics and rain rings, wetness and puddles, world wind, instanced ground detail, up to 24 ranked point lights, Low/Medium/High/Ultra presets, 18-bone GPU skinning, instancing, frustum + 3-tier LOD culling, `renderQuad` fast-path, full GPU resource disposal (`Z.disposeObj`) |
| **Procedural World & Destruction** | `world.js`, `farland.js`, `terrain_worker.js`, `buildings.js`, `destruct.js`, `pois.js` | Chunk-streamed infinite open world (off-thread Web Worker terrain) with distant land, woods and towns drawn out to about 640 m, meandering rivers you can wade, swim and dive in (waves, ripples, buoyancy and current, `water.js`) & bridges, 100%-enterable multi-story buildings, Battlefield-style wall breaching & cascading collapses, Story POIs (HELIOS Bio-Lab, Bravo Convoy, Gas Station, Hospital, Police, Firehouse, Radio Tower) |
| **Base Building & Physics** | `physics.js`, `litter.js`, `structural.js`, `base.js`, `vehicles.js`, `heli.js` | True ballistic drop/penetration/ricochet, Valheim material support & collapse solver (`Wood → Stone → Concrete → Steel`), 22 buildable structures & traps (`1–9, 0, -, =, [, ], \, F1–F2, F5–F9`), 3D sagging power cables, drivable vehicles with 1st-person cockpits, trunk storage & roadkill ragdolls, and loose cans, bottles and boxes that roll, get kicked and are thrown by blasts |
| **4-Layer Zombie AI** | `zombie_body.js`, `zombie.js` | Seeded body generation and shared body prototypes (`zombie_body.js`); active Ragdoll + terrain-conforming 2-bone foot IK, locational leg crippling/crawlers, knockdown & push-up recovery, zero-omniscience sensory perception & cover prediction, Utility AI brain, 6 coordinated archetypes (`screamer`, `stalker`, `runner`, `bloater`, `juggernaut`, `spitter`) |
| **80/15/5 Ecosystem, Factions & Human Nemesis System** | `ecosystem.js`, `nemesis.js`, `npcs.js`, `pois.js` | 80/15/5 Zombies/Wildlife/Humans threat budget, Global Acoustic/Heat field, 5 off-screen migrating hordes, 3-tier human faction reputation (`Hostile Raiders -100`, `Cautious Survivors 0`, `HELIOS Militia -25`), Shadow-of-Mordor Human Nemesis hierarchy (`Grunts → Lieutenants → Warlords`) with persistent memory, 3D bone-attached visual scars/adaptations, Sworn Allies, Blood-Feud betrayals, Nemesis Zombification, and Split Healthy vs. Infected Wildlife with live viral conversion |
| **Weapons, Progression, Audio & UI** | `weapons.js`, `attach.js`, `progression.js`, `stations.js`, `campaign.js`, `audio.js`, `fx.js`, `map.js`, `settings.js`, `hub.js`, `game.js`, `game_trader.js`, `game_build.js`, `game_input.js`, `game_director.js`, `game_save.js`, `ui.js` | 156 procedural firearms + 5 3D melee tools, 3D interactive weapon mod workbench, 26 crafting recipes, zero-asset procedural Web Audio DSP (3 room-size convolution reverbs + 4-stem adaptive music), `[P]` Tactical World Map & waypoints, `[F4]` Faction & Nemesis Hierarchy Overlay, full Settings & 22-action Keybind Remapper |

## Key Controls
- `W A S D` / `Shift` / `Space` / `C` / `Q E`: Move, sprint, jump/vault, crouch/slide, lean (in deep water: swim, swim faster, come up, dive)
- `LMB` / `RMB` / `R` / `1–3` / `V` / `M`: Fire, ADS, reload, swap guns, 3D melee/harvest, cycle melee tools
- `F` (Hold): Interact, scavenge, trade, drive/repair vehicles, companion orders, extract
- `B` / `H` / `U`: Valheim Build Mode (`F5–F9` advanced traps/stations), Stability Overlay, Upgrade Tier
- `Tab` / `K` / `P` (or `N`): Backpack & 3D Mod Workbench, Skill Tree, Tactical World Map
- `F3` / `F4`: WebGL2 Performance Telemetry / Faction, Nemesis Hierarchy & Ecosystem Debug Overlay

See [`GAME_SUMMARY_AND_NOTES.md`](GAME_SUMMARY_AND_NOTES.md) for the complete architecture log and refinement history.
