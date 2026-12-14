'use strict';
// Zero-dependency standalone local launcher for The Survivors (Raw WebGL2 PBR Engine)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const PUB = path.join(ROOT, 'public');
const SERVE_DIST = fs.existsSync(path.join(DIST, 'index.html'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
};

function resolveFile(urlPath) {
  let clean = decodeURIComponent(urlPath.split('?')[0]);
  if (clean === '/' || clean === '') clean = '/index.html';
  const rel = clean.replace(/^\/+/, '');
  if (rel.includes('..')) return null;

  const candidates = SERVE_DIST
    ? [path.join(DIST, rel), path.join(PUB, rel), path.join(ROOT, rel)]
    : [path.join(ROOT, rel), path.join(PUB, rel)];

  for (const f of candidates) {
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  return null;
}

function openBrowser(url) {
  if (process.argv.includes('--no-open')) return;
  const cmd = process.platform === 'win32'
    ? `start "" "${url}"`
    : process.platform === 'darwin'
      ? `open "${url}"`
      : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

function startServer(port) {
  const server = http.createServer((req, res) => {
    const file = resolveFile(req.url || '/');
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(file).pipe(res);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && port < 5190) {
      startServer(port + 1);
    } else {
      console.error('Failed to start server:', err.message);
      process.exit(1);
    }
  });

  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}/`;
    console.log('');
    console.log('  ======================================================');
    console.log('    THE SURVIVORS — Custom Raw WebGL2 PBR Engine');
    console.log('  ======================================================');
    console.log(`    Game URL : ${url}`);
    console.log(`    Source   : ${SERVE_DIST ? 'Production build (dist/)' : 'Live workspace'}`);
    console.log('    Controls : WASD move | RMB ADS | B Valheim build | H stability');
    console.log('               U upgrade | V melee/harvest | F use/drive | P map | F3 stats | F4 factions');
    console.log('');
    console.log('    Keep this window open while playing.');
    console.log('    Close this window or press Ctrl+C to stop the game.');
    console.log('  ======================================================');
    console.log('');
    openBrowser(url);
  });
}

// Check if port 5173 is already serving the game; if so, just open it directly!
if (process.argv.includes('--port')) {
  const p = parseInt(process.argv[process.argv.indexOf('--port') + 1], 10) || 5174;
  startServer(p);
} else {
  const probe = http.get('http://127.0.0.1:5173/', (res) => {
    let body = '';
    res.on('data', (d) => { if (body.length < 4096) body += d.toString(); });
    res.on('end', () => {
      if (res.statusCode === 200 && (body.includes('The Survivors') || body.includes('Hold the Yard'))) {
        console.log('Game server is already running at http://127.0.0.1:5173/ — opening browser...');
        openBrowser('http://127.0.0.1:5173/');
      } else {
        startServer(5174);
      }
    });
  });
  probe.on('error', () => startServer(5173));
  probe.setTimeout(600, () => { probe.destroy(); startServer(5173); });
}
