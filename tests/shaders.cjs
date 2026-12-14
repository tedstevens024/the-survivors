// Shader test: boots the game, plays a little Survival by day and at night with the flashlight on, then compiles
// every shader the game handed to WebGL with glslangValidator (GLSL ES 3.00, or 1.00 where a shader has no #version line), so a typo in a shader fails here
// instead of showing a black screen in the browser. Skips with a note if glslangValidator isn't installed.
// Run: node tests/shaders.cjs
'use strict';
const { execFileSync, spawnSync } = require('child_process');
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  try { execFileSync('glslangValidator', ['--version'], { stdio: 'ignore' }); } catch (e) { console.log('SKIP shaders (glslangValidator not installed)'); process.exit(0); }
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game;
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  G.flashlight = true; G.laserOn = true; G.tod = 0.9; await H.frames(120);
  G.toggleBuild(true); await H.frames(10); G.toggleBuild(false);
  const fails = [];
  let n = 0;
  for (const src of H.shaderLog) {
    const stage = /gl_Position\s*=/.test(src) ? 'vert' : 'frag';
    const body = /^\s*#version/.test(src) ? src : '#version 100\n' + src; // no #version line means GLSL ES 1.00
    const r = spawnSync('glslangValidator', ['--stdin', '-S', stage], { input: body, encoding: 'utf8' });
    n++;
    if (r.status !== 0) {
      const first = (src.match(/\S[^\n]{0,80}/) || [''])[0];
      fails.push(stage + ' shader starting "' + first + '":\n' + (r.stdout || r.stderr).split('\n').filter((l) => /ERROR/.test(l)).slice(0, 6).join('\n'));
    }
  }
  console.log('  compiled ' + n + ' shaders, ' + fails.length + ' with errors');
  for (const f of fails) console.log('  FAIL ' + f);
  if (H.errors.length) console.log('  FAIL script errors:\n' + H.errors.slice(0, 3).join('\n'));
  const bad = fails.length || H.errors.length;
  console.log(bad ? '\nFAIL shaders' : '\nPASS shaders');
  process.exit(bad ? 1 : 0);
})();
