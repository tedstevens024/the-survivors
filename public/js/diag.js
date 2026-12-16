// Crash diagnostics. A small log kept in localStorage that survives the tab closing or reloading, so a crash that
// gives no error on screen (the browser or graphics driver killing the page) still leaves a trail:
//  - a heartbeat every 10 seconds with what the game was doing and how much memory it held,
//  - script errors and rejected promises,
//  - the graphics context being lost or restored,
//  - whether the last session ended cleanly (closing the tab or quitting) or was cut off.
// Z.Diag.text() returns the whole log as text (Settings has a button that copies it).
// If the graphics context is lost mid-run, the game saves (Survival) and reloads into the same save.
(() => {
  const Z = (window.Z = window.Z || {});
  const KEY = 'survivors.diag', RESUME = 'survivors.resume', KEEP = 6, EVENTS = 40;
  const D = (Z.Diag = {});
  let log = { sessions: [] };
  try { log = JSON.parse(localStorage.getItem(KEY) || '') || log; } catch (e) { /* first run or unreadable: start fresh */ }
  if (!Array.isArray(log.sessions)) log.sessions = [];
  // the session before this one never said goodbye: it was cut off
  const prev = log.sessions[log.sessions.length - 1];
  D.lastCrash = prev && !prev.end ? prev : null;
  if (D.lastCrash) D.lastCrash.end = 'cut off (no clean exit)';
  const cur = { start: new Date().toISOString(), ua: navigator.userAgent, end: null, beat: null, events: [] };
  log.sessions.push(cur);
  while (log.sessions.length > KEEP) log.sessions.shift();

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(log)); } catch (e) { /* storage full or blocked */ } };
  D.event = (kind, msg) => {
    cur.events.push({ t: new Date().toISOString(), kind, msg: String(msg || '').slice(0, 600) });
    if (cur.events.length > EVENTS) cur.events.splice(0, cur.events.length - EVENTS);
    save();
  };

  // what the game is doing right now (all optional: works before the game has started)
  D.snapshot = () => {
    const G = Z.Game, W = Z.World, r = G && G.renderer, s = {};
    try {
      s.state = G && G.state;
      if (performance.memory) s.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576), s.heapLimitMB = Math.round(performance.memory.jsHeapSizeLimit / 1048576);
      if (r && r.gpuStats) s.gpu = r.gpuStats();
      if (r && r.info) s.draws = r.info.render.calls;
      if (W && W.chunks) s.chunks = W.chunks.size;
      if (W && W.scene) s.sceneObjects = W.scene.children.length;
      if (Z.Zombies) s.zombies = Z.Zombies.list.length;
      if (Z.NPCs) s.npcs = Z.NPCs.units.length;
      if (Z.Physics) s.bodies = Z.Physics.bodies.length;
      if (G && G.P) s.pos = [Math.round(G.P.pos.x), Math.round(G.P.pos.y), Math.round(G.P.pos.z)];
      if (G && G.fps) s.fps = Math.round(G.fps);
      if (Z.Settings && Z.Settings.data) s.preset = Z.Settings.data.preset;
      if (r && r.domElement) s.res = [r.domElement.width, r.domElement.height];
    } catch (e) { s.err = String(e); }
    return s;
  };
  const beat = () => { cur.beat = { t: new Date().toISOString(), ...D.snapshot() }; save(); };
  setInterval(beat, 10000);

  window.addEventListener('error', (e) => D.event('error', (e.error && e.error.stack) || (e.message + ' @' + e.filename + ':' + e.lineno)));
  window.addEventListener('unhandledrejection', (e) => D.event('promise', (e.reason && e.reason.stack) || e.reason));
  // closing the tab, reloading or quitting is a clean end
  const bye = () => { if (!cur.end) { beat(); cur.end = 'clean'; save(); } };
  window.addEventListener('pagehide', bye);
  window.addEventListener('beforeunload', bye);

  // Graphics context lost (the driver reset, or the GPU ran out of memory): keep the run, reload into it.
  D.watchCanvas = (canvas) => {
    if (!canvas || !canvas.addEventListener) return;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      D.event('gl-lost', JSON.stringify(D.snapshot()));
      const G = Z.Game;
      let slot = null;
      try { if (G && G.isSurvival && G.isSurvival() && G.state === 'play') { const res = G.saveSurvival(G.activeSaveSlot || 0, true); if (res && res.ok !== false) slot = G.activeSaveSlot || 0; } } catch (err) { D.event('error', 'save on context loss: ' + err); }
      try { if (slot != null) sessionStorage.setItem(RESUME, String(slot)); } catch (err) { /* ignore */ }
      if (G && G.banner) G.banner('Graphics restarted', slot != null ? 'Your game was saved and is reloading' : 'Reloading');
      cur.end = 'reloaded after the graphics context was lost'; save();
      setTimeout(() => D.reload(), 1500);
    }, false);
    canvas.addEventListener('webglcontextrestored', () => D.event('gl-restored', ''), false);
  };
  D.reload = () => location.reload();
  // after a reload caused by a lost context, go straight back into the saved run
  D.resumeSlot = () => { try { const v = sessionStorage.getItem(RESUME); sessionStorage.removeItem(RESUME); return v == null ? null : +v; } catch (e) { return null; } };

  D.text = () => log.sessions.map((s, i) => [
    `Session ${i + 1}: started ${s.start}, ended: ${s.end || 'running now'}`,
    s.beat ? `  last heartbeat ${s.beat.t}: ${JSON.stringify(Object.assign({}, s.beat, { t: undefined }))}` : '  no heartbeat',
    ...s.events.map(ev => `  ${ev.t} ${ev.kind}: ${ev.msg}`),
  ].join('\n')).join('\n\n') + '\n\n' + (log.sessions[0] ? 'Browser: ' + log.sessions[log.sessions.length - 1].ua : '');
  D.clear = () => { log.sessions = [cur]; cur.events = []; save(); };
  save();
})();
