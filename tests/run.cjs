// Runs every test, several at a time, each in its own process. `npm test` uses it.
//   node tests/run.cjs            all of them
//   node tests/run.cjs round4 save   only these
//   JOBS=2 node tests/run.cjs     how many at once (default: one per processor, at most 4)
// A failed test prints its whole output at the end; the exit code is the number of failures.
'use strict';
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const DIR = __dirname, SKIP = new Set(['harness', 'run', 'perf_walk', 'walk']);
// the slowest first, so the last one doesn't run on its own at the end
const SLOW = ['collapse', 'wounds', 'knock', 'walls', 'glass', 'rest', 'smoke', 'speed', 'spread', 'arcade', 'furniture', 'overgrow', 'animals', 'feel', 'cars', 'bodies', 'props', 'round11i', 'round11i2', 'round11j', 'round11k', 'round11h', 'round11h2', 'round11f', 'round11e', 'round11d', 'round11b', 'round11g', 'layout', 'round11c', 'camps', 'landmarks', 'round10b', 'sleepers', 'director'];
const all = fs.readdirSync(DIR).filter(f => f.endsWith('.cjs')).map(f => f.slice(0, -4)).filter(n => !SKIP.has(n));
const want = process.argv.slice(2);
const bad = want.filter(n => !all.includes(n)); if (bad.length) { console.error('no such test: ' + bad.join(', ')); process.exit(1); }
const rank = (n) => { const i = SLOW.indexOf(n); return i < 0 ? 99 : i; };
const queue = (want.length ? want : all).sort((a, b) => rank(a) - rank(b));
const jobs = Math.max(1, +process.env.JOBS || Math.min(4, os.cpus().length));
const failed = []; let running = 0, done = 0; const total = queue.length, t0 = Date.now();
function next() {
  while (running < jobs && queue.length) {
    const name = queue.shift(), t = Date.now(); let out = ''; running++;
    const p = spawn(process.execPath, [path.join(DIR, name + '.cjs')], { cwd: path.join(DIR, '..'), env: process.env });
    p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
    p.on('close', (code) => {
      running--; done++;
      console.log(`${code === 0 ? 'pass' : 'FAIL'}  ${name}  (${((Date.now() - t) / 1000).toFixed(0)} s, ${done} of ${total})`);
      if (code !== 0) failed.push({ name, out });
      next();
    });
  }
  if (!running && !queue.length) {
    for (const f of failed) console.log(`\n===== ${f.name} =====\n${f.out.slice(-6000)}`);
    console.log(failed.length ? `\nFAIL: ${failed.map(f => f.name).join(', ')}` : `\nAll ${total} tests pass (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
    process.exit(Math.min(failed.length, 100));
  }
}
next();
