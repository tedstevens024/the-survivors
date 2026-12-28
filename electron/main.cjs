'use strict';
// The Survivors as a desktop app (Electron). The game files are served from inside the app on a private
// app://survivors address, so saves and settings (local storage) stay in one place between launches.
// It gives the game a much larger memory limit than a browser tab and asks for the fast graphics card.
// If the game's page or the graphics process ever crashes, the reason is written to crash.log in the
// app's data folder and the game window reloads.
const { app, BrowserWindow, protocol, net, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');

// ---- memory and graphics: keep the game fast and stop the GPU from being blocklisted or throttled
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-gpu-process-crash-limit');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// map app://survivors/<path> to the game's files: index.html at the top, everything else from public/
function resolveFile(urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]).replace(/^\/+/, '');
  if (!rel) rel = 'index.html';
  for (const base of [ROOT, PUB]) {
    const f = path.normalize(path.join(base, rel));
    if (!f.startsWith(base + path.sep) && f !== base) continue; // nothing outside the game folder
    try { if (fs.statSync(f).isFile()) return f; } catch (e) { /* try the next folder */ }
  }
  return null;
}

function logCrash(kind, details) {
  try {
    const line = `${new Date().toISOString()} ${kind}: ${JSON.stringify(details)}\n`;
    fs.appendFileSync(path.join(app.getPath('userData'), 'crash.log'), line);
  } catch (e) { /* the log is best effort */ }
}

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 540,
    backgroundColor: '#000000', title: 'The Survivors', show: false, autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.loadURL('app://survivors/index.html?v=' + encodeURIComponent(app.getVersion())); // the performance report names the version

  // keys a game window needs: F11 full screen, Ctrl+Shift+I developer tools (to read errors)
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.control && input.shift && input.key.toLowerCase() === 'i') { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
  // links the game opens go to the normal browser, never inside the game window
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://survivors/')) e.preventDefault(); });

  // a crashed or killed page: write down why and load the game again (the game's own log resumes the run)
  win.webContents.on('render-process-gone', (e, d) => {
    logCrash('page', d);
    if (d.reason !== 'clean-exit') setTimeout(() => { if (win && !win.isDestroyed()) win.reload(); }, 800);
  });
  win.webContents.on('unresponsive', () => logCrash('unresponsive', {}));
  win.on('closed', () => { win = null; });
}

// A check that the desktop app runs the game, used when building it:
//   SURVIVORS_SELFTEST=<seconds> npm run desktop
// loads the game, waits for the title screen, starts a Survival run, travels around for that many seconds
// (default 15), reports errors, memory and graphics use, and quits. SURVIVORS_SHOT=<folder> also saves a
// picture of the screen every 20 seconds.
function selfTest() {
  const errs = [], secs = Math.max(15, +process.env.SURVIVORS_SELFTEST || 15), shots = process.env.SURVIVORS_SHOT;
  win.webContents.on('console-message', (e) => { const lvl = e.level; if (lvl === 'error' || lvl === 3) errs.push(String(e.message).slice(0, 300)); });
  win.webContents.on('render-process-gone', (e, d) => { errs.push('page gone: ' + d.reason); });
  const ask = (js) => win.webContents.executeJavaScript(js).catch((err) => 'ERR ' + err.message);
  const t0 = Date.now();
  const poll = async () => {
    const st = await ask('window.Z && Z.Game && Z.Game.state');
    if (st !== 'title' && Date.now() - t0 < 90000) { setTimeout(poll, 1000); return; }
    const samples = [];
    if (st === 'title') {
      await ask(`(() => { const G = Z.Game; G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 }); G.god = true; return 1; })()`);
      for (let t = 0; t < secs; t += 5) {
        await new Promise(r => setTimeout(r, 5000));
        // hop to a new spot every 10 s so chunks keep loading and unloading
        const s = await ask(`(() => { const G = Z.Game, P = G.P, W = Z.World;
          if (${t} % 10 === 5 && !(Z.Heli && Z.Heli.inCabin())) { const a = ${t} * 0.7; P.pos.x += Math.cos(a) * 160; P.pos.z += Math.sin(a) * 160; P.pos.y = W.groundAt(P.pos.x, P.pos.z, 99) + 0.1; P.vel.set(0, 0, 0); }
          const r = G.renderer; return { t: ${t + 5}, state: G.state, fps: Math.round(G.fps || 0), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
            gpu: r.gpuStats(), chunks: W.chunks.size, glErr: r.gl.getError(), lost: r.gl.isContextLost() }; })()`);
        samples.push(s);
        if (shots && (t + 5) % 20 === 0) { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(shots, 'shot-' + (t + 5) + '.png'), img.toPNG()); }
      }
    }
    const last = samples[samples.length - 1] || {};
    const okRun = st === 'title' && last.state === 'play' && !last.lost && !errs.length && samples.every(x => !x.glErr);
    console.log('SELFTEST ' + JSON.stringify({ ok: okRun, title: st, origin: await ask('location.origin'), heapLimitMB: await ask('performance.memory && Math.round(performance.memory.jsHeapSizeLimit / 1048576)'), samples, errors: errs.slice(0, 8) }));
    app.exit(okRun ? 0 : 1);
  };
  win.webContents.once('did-finish-load', () => setTimeout(poll, 1000));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('child-process-gone', (e, d) => logCrash('process', d));
  app.whenReady().then(() => {
    protocol.handle('app', (req) => {
      const u = new URL(req.url);
      const f = u.host === 'survivors' ? resolveFile(u.pathname) : null;
      if (!f) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(f).toString());
    });
    createWindow();
    if (process.env.SURVIVORS_SELFTEST) selfTest();
  });
  app.on('window-all-closed', () => app.quit());
}
