// How fast the game runs, and what a slow frame was busy with. Always counting (it costs next to nothing), shown with
// F3, and copied as plain text with F3 then F8, or from Settings > Performance. Nothing is sent anywhere.
//   Z.Perf.t('zombies')  : the script time since the last call goes to that name
//   Z.Perf.gpu('shadow') : from here on the card's time counts for that part (EXT_disjoint_timer_query_webgl2)
//   Z.Perf.gpuMs         : the card's time for a whole frame, or -1 where it can't be measured (post.js steers by it)
(() => {
  'use strict';
  const Z = (window.Z = window.Z || {}), now = () => performance.now();
  const PF = (Z.Perf = { gpuMs: -1, cpuMs: 0, restMs: 6, on: true, show: false });
  const SETTLE = 15; let settle = { t: 0, n: 0, sum: 0, worst: 0 }; // the first seconds after loading are counted apart: what is seen for the first time then says little about play
  // what the browser itself says about its long frames (Chrome's long-animation-frame entries): work of ours outside the frame, layout, waiting
  let longs = { n: 0, ours: 0, layout: 0, rest: 0, who: {} };
  try { new PerformanceObserver((L) => { if (settle.t < SETTLE) return; for (const e of L.getEntries()) { longs.n++; let s = 0; for (const q of e.scripts || []) { s += q.duration; const k = String(q.invoker || q.invokerType || '?').slice(0, 40); if (!/requestAnimationFrame|FrameRequest/.test(k)) longs.who[k] = (longs.who[k] || 0) + q.duration; } const lay = e.styleAndLayoutStart ? Math.max(0, e.startTime + e.duration - e.styleAndLayoutStart) : 0; longs.ours += s; longs.layout += lay; longs.rest += Math.max(0, e.duration - s - lay); } }).observe({ type: 'long-animation-frame', buffered: false }); } catch (e) { /* not there */ }
  const N = 3600, dt = new Float32Array(N), cpu = new Float32Array(N), gpu = new Float32Array(N); let n = 0; // the last few minutes of frames
  let acc = {}, last = 0, t0 = 0, sum = {}, frames = 0, notes = [], worst = [];
  PF.reset = () => { settle = { t: 0, n: 0, sum: 0, worst: 0 }; longs = { n: 0, ours: 0, layout: 0, rest: 0, who: {} }; n = 0; frames = 0; sum = {}; worst = []; notes = []; gsum = {}; gframes = 0; };
  PF.t = (name) => { const t = now(); acc[name] = (acc[name] || 0) + t - last; last = t; };
  PF.note = (s) => { if (notes.length < 6) notes.push(s); }; // something unusual this frame: a block finished, a shader made
  // --- the card's clock
  let gl = null, ext = null, open = null, pool = [], wait = [], gacc = null, gsum = {}, gframes = 0, asked = false;
  PF.watch = (r) => { gl = r.gl; try { ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch (e) { ext = null; } if (ext && typeof ext.TIME_ELAPSED_EXT !== 'number') ext = null; };
  const shut = () => { if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); gacc.q.push(open); open = null; } };
  PF.gpu = (name) => { if (!gacc) return; shut(); const q = pool.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); open = { q, name }; };
  const read = () => {
    while (wait.length) {
      const f = wait[0]; if (!gl.getQueryParameter(f.q[f.q.length - 1].q, gl.QUERY_RESULT_AVAILABLE)) { if (wait.length > 8) { for (const k of wait.shift().q) pool.push(k.q); continue; } return; }
      wait.shift(); const bad = gl.getParameter(ext.GPU_DISJOINT_EXT); let all = 0; const parts = {};
      for (const k of f.q) { const ms = gl.getQueryParameter(k.q, gl.QUERY_RESULT) / 1e6; pool.push(k.q); all += ms; parts[k.name] = (parts[k.name] || 0) + ms; }
      if (bad || !(all >= 0) || all > 2000) continue;
      gpu[f.i % N] = all; PF.gpuMs = PF.gpuMs < 0 ? all : PF.gpuMs + (all - PF.gpuMs) * 0.1; gframes++; for (const k in parts) gsum[k] = (gsum[k] || 0) + parts[k];
      const w = worst.find(q => q.i === f.i); if (w) w.gpu = all;
    }
  };
  // --- one frame. real: how long since the last one was shown
  PF.begin = () => { t0 = last = now(); acc = {}; if (ext) { read(); if (n % (PF.show ? 1 : 3) === 0 && wait.length < 6) { gacc = { i: n, q: [] }; } } };
  PF.end = (real, playing) => {
    const c = now() - t0; PF.t('other'); if (gacc) { shut(); if (gacc.q.length) wait.push(gacc); gacc = null; }
    if (!playing || !(real > 0) || real > 2000) { notes.length = 0; return; }
    PF.restMs += (c - (acc['new ground'] || 0) - PF.restMs) * 0.08;
    if (settle.t < SETTLE) { settle.t += real / 1000; settle.n++; settle.sum += real; settle.worst = Math.max(settle.worst, real); notes.length = 0; return; }
    const i = n % N; dt[i] = real; cpu[i] = c; if (!ext || n % (PF.show ? 1 : 3)) gpu[i] = 0; PF.cpuMs += (c - PF.cpuMs) * 0.1; frames++;
    for (const k in acc) sum[k] = (sum[k] || 0) + acc[k];
    if (real > 25 && (worst.length < 12 || real > worst[worst.length - 1].real)) { // the first seconds after loading don't count
      worst.push({ i: n, real, cpu: c, gpu: -1, at: now(), parts: Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 3), notes: notes.slice() }); worst.sort((a, b) => b.real - a.real); if (worst.length > 12) worst.pop();
    }
    notes.length = 0; n++;
  };
  const stats = (A, m, min = 0) => { const v = Array.from(A.subarray(0, m)).filter(x => x > min).sort((a, b) => a - b); if (!v.length) return null; const at = (p) => v[Math.min(v.length - 1, Math.floor(v.length * p))]; return { avg: v.reduce((a, b) => a + b, 0) / v.length, mid: at(0.5), p95: at(0.95), p99: at(0.99), max: v[v.length - 1], n: v.length }; };
  const f1 = (x) => (x == null || !isFinite(x) ? '?' : x.toFixed(1));
  PF.chip = () => { if (PF._chip || !gl) return PF._chip || 'not started'; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); PF._chip = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch (e) { PF._chip = 'hidden'; } return PF._chip; };
  PF.stats = () => { const m = Math.min(n, N); return { real: stats(dt, m), cpu: stats(cpu, m), gpu: stats(gpu, m, 0.001) }; };
  PF.version = () => { try { return new URLSearchParams(location.search).get('v') || 'browser'; } catch (e) { return '?'; } };
  PF.line = () => { // for the F3 display
    const s = PF.stats(), G = Z.Game, r = G.renderer; if (!s.real) return `measuring, starts ${SETTLE} s after loading...`;
    return `${Math.round(1000 / s.real.avg)} fps (slowest 1%: ${Math.round(1000 / s.real.p99)}) · script ${f1(s.cpu.avg)} ms · card ${s.gpu ? f1(s.gpu.avg) + ' ms' : 'not measurable'} · ${r._sceneCalls || 0} draws · ${r.domElement.width} x ${r.domElement.height} at ${Math.round((G.post && G.post.dyn ? G.post.dyn.scale : 1) * 100)}%\n${PF.chip()}\nF8 copies a full report (play a minute or two first)`;
  };
  PF.text = () => {
    const G = Z.Game, r = G && G.renderer, s = PF.stats(), d = (Z.Settings && Z.Settings.data) || {}, L = [], P = G && G.P;
    L.push(`The Survivors ${PF.version()}, performance report, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`);
    if (Z.Audio && Z.Audio.report) L.push('Sound: ' + Z.Audio.report());
    L.push(`Graphics chip in use: ${PF.chip()}`);
    L.push(`Processor threads: ${navigator.hardwareConcurrency || '?'}; screen ${screen.width} x ${screen.height}, scaling ${window.devicePixelRatio}`);
    if (r) L.push(`Picture: ${r.domElement.width} x ${r.domElement.height}; 3D view drawn at ${G.post ? G.post.w + ' x ' + G.post.hgt : '?'} (dynamic resolution ${d.dynRes ? 'on' : 'off'}, now ${Math.round((G.post && G.post.dyn ? G.post.dyn.scale : 1) * 100)}%, stepped ${G.post && G.post.dyn ? G.post.dyn.steps : 0} times)`);
    L.push(`Quality: ${Z.Settings && Z.Settings.presetName ? Z.Settings.presetName() : '?'}${G && G.save && G.save.settings && G.save.settings.quality === 'auto' ? ', world detail auto (' + G.qName + ')' : ', world detail ' + (G && G.qName)}, left out to keep up: ${G && G.shed ? G.shed : 'nothing'}; shadows ${d.shadows}; ${['csm', 'taa', 'ssao', 'ssr', 'skyLight', 'turf', 'pom', 'godRays', 'dof', 'motionBlur', 'flashShadow', 'farLand', 'bloom'].filter(k => d[k]).join(', ') || 'no extras'} on`);
    if (s.real) {
      L.push('', `Last ${s.real.n} frames (${Math.round(s.real.avg * s.real.n / 1000)} s of play):`);
      L.push(`  frame rate: ${f1(1000 / s.real.avg)} average, ${f1(1000 / s.real.p99)} in the slowest 1%`);
      const row = (name, q) => L.push(`  ${name}: ${q ? `${f1(q.avg)} ms average, ${f1(q.p95)} in the slowest 5%, ${f1(q.max)} worst` : 'not measurable here'}`);
      row('frame time', s.real); row('script (one processor core)', s.cpu); row('graphics card', s.gpu);
      const split = (o, m) => Object.entries(o).map(([k, v]) => [k, v / Math.max(1, m)]).sort((a, b) => b[1] - a[1]).filter(e => e[1] > 0.02).slice(0, 14).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ');
      L.push(`  script by part, ms: ${split(sum, frames)}`); if (gframes) L.push(`  card by part, ms: ${split(gsum, gframes)}`);
    }
    if (settle.n) L.push(`Right after loading (${Math.round(settle.t)} s, not counted above): ${f1(1000 * settle.n / settle.sum)} average, ${f1(settle.worst)} ms worst`);
    if (longs.n) L.push(`Long frames as the browser saw them: ${longs.n}; ${f1(longs.ours / longs.n)} ms of script, ${f1(longs.layout / longs.n)} ms of layout and drawing the page, ${f1(longs.rest / longs.n)} ms of waiting each${Object.keys(longs.who).length ? '; outside the frame: ' + Object.entries(longs.who).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => k + ' ' + f1(v)).join(', ') : ''}`);
    if (r) L.push(`Scene: ${r._sceneCalls || 0} draws (${r.info.render.runs || 0} joined pieces), ${r._sceneCulled || 0} skipped, ${r.gpuStats ? r.gpuStats().geometries : '?'} shapes on the card; ${Z.Zombies ? Z.Zombies.list.length : 0} zombies, ${Z.NPCs ? Z.NPCs.units.length : 0} people, ${Z.POIs && Z.POIs.wildlife ? Z.POIs.wildlife.length : 0} animals, ${Z.World && Z.World.chunks ? Z.World.chunks.size : 0} blocks`);
    if (P) L.push(`Where: ${Math.round(P.pos.x)}, ${Math.round(P.pos.z)}, time of day ${((G.tod || 0) * 24).toFixed(1)}, ${G.indoors ? 'indoors' : 'outdoors'}, rain ${f1(r && r._wetness)}`);
    if (performance.memory) L.push(`Memory: ${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB in use`);
    if (worst.length) { L.push('', 'Slowest frames:'); const t = now(); for (const w of worst) L.push(`  ${f1(w.real)} ms, ${Math.round((t - w.at) / 1000)} s ago: script ${f1(w.cpu)}${w.gpu >= 0 ? `, card ${f1(w.gpu)}` : ''}; ${w.parts.map(([k, v]) => `${k} ${f1(v)}`).join(', ')}${w.notes.length ? '; ' + w.notes.join(', ') : ''}`); }
    return L.join('\n');
  };
  PF.copy = (done) => {
    const txt = PF.text(), fall = () => { const a = document.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;left:-999px'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } a.remove(); done && done(ok); };
    try { navigator.clipboard.writeText(txt).then(() => done && done(true), fall); } catch (e) { fall(); }
    return txt;
  };
})();
