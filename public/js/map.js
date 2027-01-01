// The map: a folded paper map of the land, with what you know drawn on it. Click sets a pin that shows on the compass.
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp } = Z;

  const WP_COLORS = ['#3a8fb0', '#e0a830', '#b04a78', '#5a9a48', '#d06a30'];
  const MAP = (Z.Map = {
    open: false,
    waypoints: [],
    panX: 0,
    panZ: 0,
    zoom: 1.0, // pixels per meter = 2.2 * zoom
    _nextId: 1,
    _el: null,
    _cv: null,
    _ctx: null,
    _infoEl: null,
    _wpListEl: null,
    _hoverWorld: null,
    _drag: null,
  });

  MAP.addWaypoint = (x, z, label = null, color = null) => {
    const id = MAP._nextId++;
    const wp = {
      id,
      x: Math.round(x),
      z: Math.round(z),
      label: label || `Pin ${id}`,
      color: color || WP_COLORS[(id - 1) % WP_COLORS.length],
    };
    MAP.waypoints.push(wp);
    if (MAP.waypoints.length > 8) MAP.waypoints.shift();
    if (Z.Audio && Z.Audio.pickup) Z.Audio.pickup();
    if (Z.Game && Z.Game.msg) Z.Game.msg(`${wp.label} is on your compass`);
    if (MAP.open) MAP.render();
    return wp;
  };

  MAP.removeWaypoint = (id) => {
    const i = MAP.waypoints.findIndex(w => w.id === id);
    if (i >= 0) {
      MAP.waypoints.splice(i, 1);
      if (MAP.open) MAP.render();
      return true;
    }
    return false;
  };

  MAP.clearWaypoints = () => {
    MAP.waypoints.length = 0;
    if (MAP.open) MAP.render();
  };

  MAP.serialize = () => MAP.waypoints.map(w => ({ id: w.id, x: w.x, z: w.z, label: w.label, color: w.color }));
  MAP.restore = (arr) => {
    MAP.waypoints = Array.isArray(arr) ? arr.map(w => ({ ...w })) : [];
    MAP._nextId = MAP.waypoints.reduce((m, w) => Math.max(m, (w.id || 0) + 1), 1);
  };

  function pxPerM() { return 2.15 * MAP.zoom; }

  function worldToScreen(wx, wz, cw, ch) {
    const s = pxPerM();
    return [cw * 0.5 + (wx - MAP.panX) * s, ch * 0.5 + (wz - MAP.panZ) * s];
  }

  function screenToWorld(sx, sy, cw, ch) {
    const s = pxPerM();
    return [MAP.panX + (sx - cw * 0.5) / s, MAP.panZ + (sy - ch * 0.5) / s];
  }

  function ensureDOM() {
    if (MAP._el || typeof document === 'undefined') return;
    const wrap = document.createElement('div');
    wrap.id = 'tac-map-modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:42;display:none;align-items:center;justify-content:center;background:rgba(8,6,4,.72);backdrop-filter:blur(6px);font-family:var(--f);color:#f1e8d2;';
    wrap.innerHTML = `
      <style>
        #tac-map-modal .mp { width:min(1180px,96vw); background:linear-gradient(180deg,#1b1612,#120f0c); border:1px solid rgba(255,214,150,.16); padding:16px 18px 18px; }
        .mp-h { display:flex; align-items:center; gap:8px; margin-bottom:12px; } .mp-h h2 { flex:1; font-size:30px; font-weight:600; margin:0; }
        .mp-h button { background:none; border:1px solid rgba(255,214,150,.2); color:#f1e8d2; font:600 16px var(--f); padding:6px 14px; cursor:pointer; } .mp-h button:hover { border-color:#ffb648; color:#ffb648; }
        .mp-b { display:flex; gap:16px; align-items:stretch; } .mp-m { flex:1; position:relative; min-width:0; } .mp-m canvas { display:block; width:100%; height:auto; cursor:crosshair; box-shadow:0 6px 22px rgba(0,0,0,.6); }
        .mp-m small { display:block; margin-top:7px; font-size:14px; color:rgba(241,232,210,.55); } .mp-s { width:270px; flex:none; font-size:16px; line-height:1.35; }
        .mp-s h4 { font-size:14px; color:#ffb648; font-weight:600; margin:0 0 2px; } .mp-s p { color:rgba(241,232,210,.66); font-size:15px; margin:3px 0 12px; } .mp-t { font-size:21px; font-weight:600; }
        .mp-r { display:flex; justify-content:space-between; gap:12px; padding:5px 0; border-top:1px solid rgba(255,255,255,.07); } .mp-r span { color:rgba(241,232,210,.6); } .mp-r b { font-weight:600; text-align:right; }
        .mp-p { margin-top:18px; } .mp-w { display:flex; align-items:center; gap:9px; padding:4px 0; } .mp-w i { width:11px; height:11px; border-radius:50%; } .mp-w span { flex:1; } .mp-w small { color:rgba(241,232,210,.55); margin-left:8px; } .mp-w button { background:none; border:none; color:#ff8a74; font-size:20px; cursor:pointer; padding:0 6px; }
      </style>
      <div class="mp">
        <div class="mp-h"><h2>Map</h2><button data-act="center">Find me</button><button data-act="zoomin">Closer</button><button data-act="zoomout">Further</button><button data-act="clearwp">Remove pins</button><button data-act="close">Close</button></div>
        <div class="mp-b">
          <div class="mp-m"><canvas id="tac-map-cv" width="860" height="560"></canvas><small id="tac-map-coords">Click to set a pin. Drag to move, scroll to zoom, right click a pin to remove it.</small></div>
          <div class="mp-s"><div id="tac-map-info"></div><div class="mp-p"><h4>Your pins</h4><div id="tac-map-wplist"></div></div><span id="tac-map-people" hidden></span></div>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    MAP._el = wrap;
    MAP._cv = wrap.querySelector('#tac-map-cv');
    MAP._ctx = MAP._cv.getContext('2d');
    MAP._infoEl = wrap.querySelector('#tac-map-info');
    MAP._wpListEl = wrap.querySelector('#tac-map-wplist');
    

    wrap.addEventListener('click', (e) => {
      const act = e.target && e.target.getAttribute && e.target.getAttribute('data-act');
      if (act === 'close') MAP.toggle(false);
      else if (act === 'center') {
        const P = Z.Game && Z.Game.P;
        if (P) { MAP.panX = P.pos.x; MAP.panZ = P.pos.z; MAP.zoom = 1.0; MAP.render(); }
      } else if (act === 'zoomin') { MAP.zoom = clamp(MAP.zoom * 1.28, 0.45, 3.8); MAP.render(); }
      else if (act === 'zoomout') { MAP.zoom = clamp(MAP.zoom / 1.28, 0.45, 3.8); MAP.render(); }
      else if (act === 'clearwp') MAP.clearWaypoints();
    });

    const cv = MAP._cv;
    const toCv = (e) => {
      const r = cv.getBoundingClientRect();
      return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)];
    };
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      MAP.zoom = clamp(MAP.zoom * (e.deltaY < 0 ? 1.18 : 1 / 1.18), 0.45, 3.8);
      MAP.render();
    }, { passive: false });
    cv.addEventListener('mousedown', (e) => {
      const [sx, sy] = toCv(e);
      if (e.button === 2) {
        const [wx, wz] = screenToWorld(sx, sy, cv.width, cv.height);
        const near = MAP.waypoints.find(w => Math.hypot(w.x - wx, w.z - wz) < 16 / MAP.zoom);
        if (near) MAP.removeWaypoint(near.id);
        return;
      }
      MAP._drag = { sx, sy, px: MAP.panX, pz: MAP.panZ, moved: false };
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!MAP.open) return;
      const [sx, sy] = toCv(e);
      const [wx, wz] = screenToWorld(sx, sy, cv.width, cv.height);
      if (MAP._drag) {
        const dx = sx - MAP._drag.sx, dy = sy - MAP._drag.sy;
        if (Math.hypot(dx, dy) > 5) MAP._drag.moved = true;
        if (MAP._drag.moved) {
          MAP.panX = MAP._drag.px - dx / pxPerM();
          MAP.panZ = MAP._drag.pz - dy / pxPerM();
          MAP.render();
        }
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (!MAP.open || !MAP._drag) return;
      const d = MAP._drag; MAP._drag = null;
      if (!d.moved && e.target === cv && e.button === 0) {
        const [sx, sy] = toCv(e);
        const [wx, wz] = screenToWorld(sx, sy, cv.width, cv.height);
        MAP.addWaypoint(wx, wz);
      }
    });
  }

  MAP.toggle = (force = !MAP.open) => {
    ensureDOM();
    MAP.open = !!force;
    if (MAP._el) MAP._el.style.display = MAP.open ? 'flex' : 'none';
    if (MAP.open) {
      const P = Z.Game && Z.Game.P;
      if (P) { MAP.panX = P.pos.x; MAP.panZ = P.pos.z; }
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
      MAP.render();
    }
    if (Z.Game && Z.Game.onOverlayToggle) Z.Game.onOverlayToggle(MAP.open);
  };

  // ---------------------------------------------------------------- the paper
  // A folded road map drawn in ink: relief, contours, woods, water, roads and rails come from the land itself. Houses
  // are drawn in once you have been near them. What moves is only there when you could know about it.
  const INK = '#3a2a1c', FONT = '"Barlow Condensed", Bahnschrift, "Arial Narrow", Arial, sans-serif', seen = (MAP.seen = new Map());
  MAP.forget = () => { seen.clear(); kindOf.clear(); paperKey = ''; };
  MAP.learn = (L) => { for (const b of L || []) if (b && b.x1 > b.x0) seen.set(Math.round(b.x0) + ',' + Math.round(b.z0), [b.x0, b.z0, b.x1, b.z1]); };
  const hash = (x, z) => { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); }, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let paper = null, paperKey = '', grain = null, small = null;
  const kindOf = new Map();
  const biome = (cx, cz) => { const k = cx + ',' + cz; let v = kindOf.get(k); if (v === undefined) { const inf = Z.World.chunkInfo ? Z.World.chunkInfo(cx, cz) : null; v = !inf ? 0 : inf.biome === 'forest' ? 1 : inf.biome === 'city' || inf.biome === 'town' ? 2 : 0; kindOf.set(k, v); } return v; };
  // how much wood, and how much town, is here: blocks run into each other instead of ending on a straight line
  const mix = [0, 0];
  const cover = (wx, wz) => { const C = Z.World.CH, u = wx / C + (hash(Math.round(wx / 9), Math.round(wz / 9)) - 0.5) * 0.10, v = wz / C + (hash(Math.round(wz / 9), Math.round(wx / 7)) - 0.5) * 0.10, x0 = Math.floor(u), z0 = Math.floor(v), fx = sm(0.25, 0.75, u - x0), fz = sm(0.25, 0.75, v - z0); mix[0] = mix[1] = 0; for (let i = 0; i < 4; i++) { const k = biome(x0 + (i & 1), z0 + (i >> 1)); if (k) mix[k - 1] += (i & 1 ? fx : 1 - fx) * (i >> 1 ? fz : 1 - fz); } return mix; };
  function iso(c, F, nx, ny, q, lv) { // the line along which a field has one value
    c.beginPath(); for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i, a = F[k] - lv, b = F[k + 1] - lv, d = F[k + nx] - lv, e = F[k + nx + 1] - lv, n = (a > 0 ? 1 : 0) + (b > 0 ? 1 : 0) + (d > 0 ? 1 : 0) + (e > 0 ? 1 : 0); if (n === 0 || n === 4) continue; let first = true; const P = (x, y) => { if (first) c.moveTo((i + x) * q, (j + y) * q); else c.lineTo((i + x) * q, (j + y) * q); first = !first; }; if (a > 0 !== b > 0) P(a / (a - b), 0); if (b > 0 !== e > 0) P(1, b / (b - e)); if (d > 0 !== e > 0) P(d / (d - e), 1); if (a > 0 !== d > 0) P(0, a / (a - d)); } c.stroke();
  }
  function drawPaper(cw, ch, s) {
    const W = Z.World, q = MAP._drag && MAP._drag.moved ? 14 : 7, key = [MAP.panX.toFixed(1), MAP.panZ.toFixed(1), MAP.zoom.toFixed(3), q, W.seed, seen.size].join('|'); if (paper && key === paperKey) return paper; paperKey = key;
    if (!paper) { paper = document.createElement('canvas'); paper.width = cw; paper.height = ch; small = document.createElement('canvas'); grain = document.createElement('canvas'); grain.width = grain.height = 160; const g = grain.getContext('2d'), D = g.createImageData(160, 160); for (let i = 0; i < 25600; i++) { const v = hash(i % 160, (i / 160) | 0) * 0.6 + hash((i % 160) >> 3, (i / 1280) | 0) * 0.4; D.data[i * 4] = D.data[i * 4 + 1] = 40; D.data[i * 4 + 2] = 20; D.data[i * 4 + 3] = v * 26; } g.putImageData(D, 0, 0); }
    const c = paper.getContext('2d'), nx = Math.ceil(cw / q) + 2, ny = Math.ceil(ch / q) + 2, H = new Float32Array(nx * ny), R = new Float32Array(nx * ny); small.width = nx; small.height = ny; const g = small.getContext('2d'), D = g.createImageData(nx, ny), A = D.data;
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) { const [x, z] = screenToWorld(i * q, j * q, cw, ch), rv = W.riverInfo ? W.riverInfo(x, z) : null; H[k] = W.heightAt ? W.heightAt(x, z) : 0; R[k] = rv ? rv.dist - rv.hw : 99; }
    const step = q / s; for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
      const [x, z] = screenToWorld(i * q, j * q, cw, ch), m = cover(x, z), up = i && j ? k - 1 - nx : k, lit = clamp(1 + (H[k] - H[up]) / step * 0.55, 0.80, 1.16), w = sm(1.2, -1.2, R[k]), f = m[0], t = m[1];
      let r = 224, gg = 209, b = 176; r += (176 - r) * f * 0.8; gg += (186 - gg) * f * 0.8; b += (138 - b) * f * 0.8; r += (205 - r) * t * 0.8; gg += (186 - gg) * t * 0.8; b += (160 - b) * t * 0.8; r *= lit; gg *= lit; b *= lit; r += (122 - r) * w; gg += (152 - gg) * w; b += (158 - b) * w; A[k * 4] = r; A[k * 4 + 1] = gg; A[k * 4 + 2] = b; A[k * 4 + 3] = 255;
    }
    g.putImageData(D, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(small, 0, 0, nx, ny, -q * 0.5, -q * 0.5, nx * q, ny * q);
    for (let y = 0; y < ch; y += 160) for (let x = 0; x < cw; x += 160) c.drawImage(grain, x, y);
    c.lineCap = c.lineJoin = 'round'; let lo = 1e9, hi = -1e9; for (const h of H) { if (h < lo) lo = h; if (h > hi) hi = h; } const gap = hi - lo > 26 ? 4 : 2; for (let l = Math.ceil(lo / gap) * gap; l < hi; l += gap) { const main = Math.round(l / gap) % 5 === 0; c.strokeStyle = main ? 'rgba(122,82,44,.42)' : 'rgba(122,82,44,.22)'; c.lineWidth = main ? 1.3 : 0.8; iso(c, H, nx, ny, q, l); }
    c.strokeStyle = 'rgba(52,80,92,.75)'; c.lineWidth = 1.4; iso(c, R, nx, ny, q, 0);
    // trees, a few strokes each, where the woods are
    const sp = MAP.zoom < 0.8 ? 16 : 9, [ax, az] = screenToWorld(0, 0, cw, ch), [bx, bz] = screenToWorld(cw, ch, cw, ch); c.strokeStyle = 'rgba(58,80,44,.62)'; c.lineWidth = 1; c.beginPath();
    for (let x = Math.floor(ax / sp); x <= bx / sp; x++) for (let z = Math.floor(az / sp); z <= bz / sp; z++) { const u = hash(x, z), v = hash(z + 9, x - 4), wx = (x + u * 0.8) * sp, wz = (z + v * 0.8) * sp, f = cover(wx, wz)[0]; if (u * 0.9 + 0.1 > f) continue; const rv = W.riverInfo ? W.riverInfo(wx, wz) : null; if (rv && rv.dist < rv.hw + 2) continue; const [X, Y] = worldToScreen(wx, wz, cw, ch), h = 3.2 + v * 2.4; c.moveTo(X - h * 0.5, Y); c.lineTo(X, Y - h * 1.5); c.lineTo(X + h * 0.5, Y); c.moveTo(X, Y); c.lineTo(X, Y + h * 0.4); }
    c.stroke();
    // roads and rails, block by block: a dark edge with the pale road on it
    const a0 = Math.floor(ax / W.CH) - 1, a1 = Math.ceil(bx / W.CH) + 1, b0 = Math.floor(az / W.CH) - 1, b1 = Math.ceil(bz / W.CH) + 1, half = W.CH * 0.5, road = [], rail = [], bridge = [];
    for (let cx = a0; cx <= a1; cx++) for (let cz = b0; cz <= b1; cz++) { const inf = W.chunkInfo ? W.chunkInfo(cx, cz) : null; if (!inf) continue; const ox = cx * W.CH, oz = cz * W.CH; if (inf.roadEW) { road.push([ox - half, oz, ox + half, oz]); const rx = W.riverCenterX ? W.riverCenterX(oz) : 1e9; if (Math.abs(rx - ox) < half) bridge.push([rx, oz]); } if (inf.roadNS) road.push([ox, oz - half, ox, oz + half]); if (inf.rail) rail.push([ox - half, oz, ox + half, oz]); }
    const lines = (L) => { c.beginPath(); for (const r of L) { const [x0, y0] = worldToScreen(r[0], r[1], cw, ch), [x1, y1] = worldToScreen(r[2], r[3], cw, ch); c.moveTo(x0, y0); c.lineTo(x1, y1); } c.stroke(); }, rw = Math.max(2.4, 6.4 * s * 0.55);
    c.lineCap = 'butt'; c.strokeStyle = 'rgba(74,54,36,.85)'; c.lineWidth = rw + 2; lines(road); c.strokeStyle = '#efe2c0'; c.lineWidth = rw; lines(road); c.strokeStyle = 'rgba(60,44,32,.9)'; c.lineWidth = 1.6; lines(rail); c.lineWidth = 1; c.beginPath(); for (const r of rail) for (let k = 0; k < 10; k++) { const [X, Y] = worldToScreen(r[0] + (r[2] - r[0]) * (k + 0.5) / 10, r[1], cw, ch); c.moveTo(X, Y - 3.5); c.lineTo(X, Y + 3.5); } c.stroke();
    c.strokeStyle = 'rgba(50,36,24,.95)'; c.lineWidth = 1.5; for (const [x, z] of bridge) { const [X, Y] = worldToScreen(x, z, cw, ch), L = 11 * s * 0.55 + 5, d = rw * 0.5 + 2.5; c.beginPath(); for (const e of [-1, 1]) { c.moveTo(X - L - 3, Y + e * (d + 3)); c.lineTo(X - L, Y + e * d); c.lineTo(X + L, Y + e * d); c.lineTo(X + L + 3, Y + e * (d + 3)); } c.stroke(); }
    c.fillStyle = 'rgba(92,66,46,.82)'; c.strokeStyle = 'rgba(48,32,20,.9)'; c.lineWidth = 0.9; for (const b of seen.values()) { const [x0, y0] = worldToScreen(b[0], b[1], cw, ch), [x1, y1] = worldToScreen(b[2], b[3], cw, ch); if (x1 < 0 || y1 < 0 || x0 > cw || y0 > ch) continue; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeRect(x0, y0, x1 - x0, y1 - y0); }
    // the folds
    for (const f of [0.25, 0.5, 0.75]) { const x = cw * f, L = c.createLinearGradient(x - 9, 0, x + 9, 0); L.addColorStop(0, 'rgba(60,36,16,0)'); L.addColorStop(0.48, 'rgba(60,36,16,.13)'); L.addColorStop(0.52, 'rgba(255,248,226,.20)'); L.addColorStop(1, 'rgba(255,248,226,0)'); c.fillStyle = L; c.fillRect(x - 9, 0, 18, ch); }
    { const y = ch * 0.5, L = c.createLinearGradient(0, y - 9, 0, y + 9); L.addColorStop(0, 'rgba(60,36,16,0)'); L.addColorStop(0.48, 'rgba(60,36,16,.12)'); L.addColorStop(0.52, 'rgba(255,248,226,.18)'); L.addColorStop(1, 'rgba(255,248,226,0)'); c.fillStyle = L; c.fillRect(0, y - 9, cw, 18); }
    const V = c.createRadialGradient(cw / 2, ch / 2, ch * 0.45, cw / 2, ch / 2, cw * 0.66); V.addColorStop(0, 'rgba(70,40,14,0)'); V.addColorStop(1, 'rgba(70,40,14,.30)'); c.fillStyle = V; c.fillRect(0, 0, cw, ch);
    return paper;
  }

  MAP.render = () => {
    if (!MAP._ctx || !Z.World) return;
    const ctx = MAP._ctx, cw = MAP._cv.width, ch = MAP._cv.height;
    const W = Z.World, P = Z.Game && Z.Game.P;
    const s = pxPerM();
    if (W.buildings) MAP.learn(W.buildings);
    ctx.globalAlpha = 1; ctx.drawImage(drawPaper(cw, ch, s), 0, 0);
    // words lie on the paper where there is room for them: what matters most is written first
    const taken = [], put = (x, y, text, size, color, bold) => {
      ctx.font = `${bold ? 700 : 600} ${size}px ${FONT}`; const w = ctx.measureText(text).width || text.length * size * 0.5; for (const [dx, dy] of [[9, size * 0.35], [-9 - w, size * 0.35], [-w / 2, -10], [-w / 2, size + 9]]) { const b = [x + dx - 2, y + dy - size * 0.85, x + dx + w + 2, y + dy + size * 0.2]; if (b[0] < 2 || b[2] > cw - 2 || b[1] < 2 || b[3] > ch - 2 || taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) continue; taken.push(b); ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(238,226,196,.88)'; ctx.strokeText(text, x + dx, y + dy); ctx.fillStyle = color; ctx.fillText(text, x + dx, y + dy); return; }
    };
    const spot = (x, y, r) => taken.push([x - r, y - r, x + r, y + r]), on = (x, y) => x > -20 && y > -20 && x < cw + 20 && y < ch + 20, dot = (x, y, r, c, rim = INK) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = rim; ctx.stroke(); spot(x, y, r); };
    const far = (o) => (P ? Math.hypot(o.x - P.pos.x, o.z - P.pos.z) : 1e9);

    // where the story goes: ringed twice in red pencil
    const act = Z.Campaign && Z.Campaign.active ? Z.Campaign.current() : null;
    if (act && act.target) { const [x, y] = worldToScreen(act.target.x, act.target.z, cw, ch); ctx.strokeStyle = 'rgba(168,34,22,.85)'; ctx.lineWidth = 2; for (const k of [0, 1]) { ctx.beginPath(); for (let i = 0; i <= 26; i++) { const a = i / 24 * Math.PI * 2 + k, r = 15 + k * 2 + Math.sin(a * 3 + k * 2) * 1.1; if (i) ctx.lineTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r); else ctx.moveTo(x + Math.cos(a) * r * 1.15, y + Math.sin(a) * r); } ctx.stroke(); } }

    // places
    const places = [{ x: -40, z: -40, t: 'HELIOS lab' }, { x: 0, z: -80, t: 'Crashed convoy' }, { x: -80, z: 0, t: 'Gas station' }, { x: 0, z: -120, t: 'Radio tower' }], nameOf = { BUNKER: 'HELIOS lab', POLICE: 'Police station', HOSPITAL: 'Hospital', GAS: 'Gas station', FIREHOUSE: 'Fire station', CONVOY: 'Crashed convoy' };
    if (Z.POIs && Z.POIs.list) for (const p of Z.POIs.list) if (!places.some(k => Math.hypot(k.x - p.x, k.z - p.z) < 12)) places.push({ x: p.x, z: p.z, t: nameOf[p.tag] || (p.tag ? p.tag[0] + p.tag.slice(1).toLowerCase() : 'Place') });
    for (const p of places) { const [x, y] = worldToScreen(p.x, p.z, cw, ch); if (!on(x, y)) continue; ctx.fillStyle = '#8c2a1c'; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 5.5, y + 4.5); ctx.lineTo(x - 5.5, y + 4.5); ctx.closePath(); ctx.fill(); ctx.stroke(); spot(x, y, 6); p.at = [x, y]; }
    const home = Z.Settle && Z.Settle.list ? Z.Settle.list : []; for (const h of home) { const [x, y] = worldToScreen(h.x, h.z, cw, ch); ctx.beginPath(); ctx.arc(x, y, (h.r || 40) * s, 0, Math.PI * 2); ctx.fillStyle = 'rgba(40,96,60,.13)'; ctx.fill(); ctx.setLineDash && ctx.setLineDash([6, 4]); ctx.strokeStyle = 'rgba(30,84,50,.8)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash && ctx.setLineDash([]); if (on(x, y)) { dot(x, y, 4.5, '#2c6a44'); h._at = [x, y]; } }
    if (Z.Stations && Z.Stations.traders) for (const t of Z.Stations.traders) { const [x, y] = worldToScreen(t.pos.x, t.pos.z, cw, ch); if (!on(x, y)) continue; ctx.fillStyle = '#c07a1c'; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y); ctx.lineTo(x, y + 6); ctx.lineTo(x - 6, y); ctx.closePath(); ctx.fill(); ctx.stroke(); spot(x, y, 6); t._at = [x, y]; }
    if (Z.Base && Z.Base.list) for (const b of Z.Base.list) { const [x, y] = worldToScreen(b.x, b.z, cw, ch); if (!on(x, y)) continue; if (b.def.powerGen > 0) { ctx.strokeStyle = 'rgba(30,90,130,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, 16 * s, 0, Math.PI * 2); ctx.stroke(); } const q = Math.max(2.5, 1.5 * s); ctx.fillStyle = b.def.id === 'bedroll' ? '#1f6a48' : 'rgba(44,58,72,.85)'; ctx.fillRect(x - q / 2, y - q / 2, q, q); }
    const bed = Z.Base && Z.Base.bedroll; if (bed) { const [x, y] = worldToScreen(bed.x, bed.z, cw, ch); if (on(x, y)) put(x, y, 'You sleep here', 13, '#1f5a3c'); }
    if (P) spot(...worldToScreen(P.pos.x, P.pos.z, cw, ch), 9);
    for (const p of places) if (p.at) put(p.at[0], p.at[1], p.t, 15, '#6c1e14', true);
    for (const h of home) if (h._at) put(h._at[0], h._at[1], h.name || 'Home', 16, '#1f5234', true);
    const open = Z.Stations && Z.Stations.isTraderOpen ? Z.Stations.isTraderOpen() : true; if (Z.Stations && Z.Stations.traders) for (const t of Z.Stations.traders) if (t._at) { put(t._at[0], t._at[1], open ? 'Trader' : 'Trader, closed', 13, '#74480e'); t._at = null; }
    if (Z.Vehicles && Z.Vehicles.list) for (const v of Z.Vehicles.list) { if (!v.alive || (far(v.pos) > 150 && !v.trunkUsed)) continue; const [x, y] = worldToScreen(v.pos.x, v.pos.z, cw, ch); if (!on(x, y)) continue; const good = v.state === 'drivable'; ctx.fillStyle = good ? '#2c5a78' : '#8a7a66'; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.fillRect(x - 4.5, y - 2.6, 9, 5.2); ctx.strokeRect(x - 4.5, y - 2.6, 9, 5.2); spot(x, y, 5); if (good ? MAP.zoom > 0.75 : MAP.zoom > 1.7) put(x, y, (v.kind || 'car').replace(/_/g, ' ').toLowerCase() + (good ? '' : ', broken'), 11, good ? '#24465e' : '#655843'); }

    // what moves: noise you heard, the dead where there are many, and people near enough to have been seen
    if (Z.Eco) {
      for (const h of Z.Eco.heatSources || []) { const [x, y] = worldToScreen(h.x, h.z, cw, ch); ctx.strokeStyle = 'rgba(170,90,20,.4)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, Math.max(6, h.radius * s), 0, Math.PI * 2); ctx.stroke(); }
      for (const h of Z.Eco.hordes || []) { const [x, y] = worldToScreen(h.x, h.z, cw, ch); if (!on(x, y)) continue; const r = 9 + Math.min(10, h.size * 0.5); ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip(); ctx.strokeStyle = 'rgba(150,26,18,.7)'; ctx.lineWidth = 1.1; ctx.beginPath(); for (let k = -r * 2; k < r * 2; k += 4) { ctx.moveTo(x + k, y - r); ctx.lineTo(x + k + r, y + r); } ctx.stroke(); ctx.restore(); spot(x, y, r); put(x, y, h.size > 14 ? 'a great many dead' : h.size > 8 ? 'many dead' : 'the dead', 12, '#8a1c12'); }
    }
    if (Z.NPCs) {
      for (const r of Z.NPCs.raiders || []) if (r.alive && far(r.pos) < 70) { const [x, y] = worldToScreen(r.pos.x, r.pos.z, cw, ch); dot(x, y, r.nemesisId ? 5 : 3.5, '#b02418'); put(x, y, r.nemesisId ? r.name : 'raider', 11, '#8a1c12'); }
      for (const m of Z.NPCs.militia || []) if (m.alive && far(m.pos) < 70) { const [x, y] = worldToScreen(m.pos.x, m.pos.z, cw, ch); dot(x, y, m.nemesisId ? 5 : 3.5, '#b88420'); put(x, y, m.nemesisId ? m.name : 'militia', 11, '#6c4a0c'); }
      for (const a of Z.NPCs.allies || []) if (a.alive && (a.recruited || a.rescueTarget || a.settler || far(a.pos) < 90)) { const [x, y] = worldToScreen(a.pos.x, a.pos.z, cw, ch); if (!on(x, y)) continue; const feud = a.nemesisId && Z.Nemesis && (Z.Nemesis.get(a.nemesisId) || {}).relationTag === 'BLOOD_FEUD'; dot(x, y, a.recruited && !a.settler ? 5 : 3.5, feud ? '#b02418' : a.recruited ? '#1f7a86' : '#3a7a4c'); put(x, y, a.rescueTarget ? `${a.name} needs help` : a.recruited || feud || (Z.Trust && Z.Trust.book && Z.Trust.book.has && Z.Trust.book.has(a.trustId)) ? a.name : 'somebody', 12, feud ? '#8a1c12' : '#1c4c54'); }
    }
    if (Z.Zombies && Z.Zombies.list) for (const q of Z.Zombies.list) if (q.alive && q.nemesisId) { const [x, y] = worldToScreen(q.pos.x, q.pos.z, cw, ch); dot(x, y, 5, '#5a6a20', '#8a1c12'); put(x, y, q.nemesisName || 'one you knew', 12, '#8a1c12'); }

    // your pins, and you
    for (const w of MAP.waypoints) { const [x, y] = worldToScreen(w.x, w.z, cw, ch); ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4, y - 11); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 5, y - 14, 4.6, 0, Math.PI * 2); ctx.fillStyle = w.color; ctx.fill(); ctx.lineWidth = 1; ctx.stroke(); put(x + 5, y - 14, w.label, 13, INK, true); }
    if (P) { const [x, y] = worldToScreen(P.pos.x, P.pos.z, cw, ch), a = -P.yaw - Math.PI * 0.5; ctx.fillStyle = 'rgba(176,30,20,.16)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 40, a - 0.5, a + 0.5); ctx.closePath(); ctx.fill(); ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fillStyle = '#b81e14'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = '#f4ead0'; ctx.stroke(); ctx.restore(); }
    // north, and how far a hundred metres is
    { const x = cw - 30, y = 34; ctx.strokeStyle = ctx.fillStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.lineTo(x + 6, y + 8); ctx.lineTo(x, y + 2); ctx.lineTo(x - 6, y + 8); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.lineTo(x + 6, y + 8); ctx.lineTo(x, y + 2); ctx.closePath(); ctx.fill(); ctx.font = `700 14px ${FONT}`; ctx.fillText('N', x - 4, y + 22); const L = 100 * s, X = cw - 18 - L, Y = ch - 16; ctx.fillRect(X, Y, L / 2, 4); ctx.strokeRect(X, Y, L, 4); ctx.fillText('100 m', X, Y - 5); }

    // beside the map: the story, your people, where you sleep
    if (MAP._infoEl) {
      const ps = Z.Structural ? Z.Structural.powerStats : { generators: 0, capacity: 0, load: 0 }, nobody = !!(Z.NPCs && Z.NPCs.none && Z.NPCs.none()), mates = Z.NPCs ? Z.NPCs.allies.filter(a => a.alive && a.recruited && !a.settler) : [], row = (k, v) => `<div class="mp-r"><span>${k}</span><b>${v}</b></div>`, feel = (f) => { const r = Z.Eco.getRep(f); return r >= 50 ? 'friendly' : r >= 15 ? 'warming to you' : r > -15 ? 'wary' : r > -50 ? 'cold' : 'they shoot first'; };
      MAP._infoEl.innerHTML = `${act ? `<h4>${act.code}</h4><div class="mp-t">${act.title}</div><p>${act.desc}</p>` : '<h4>Arcade</h4><p>Get what you can, and get out alive.</p>'}${nobody ? '' : row('Traders', open ? 'open until 22:00' : 'open at 06:00')}${ps.generators ? row('Power', `${ps.load} of ${ps.capacity} W used`) : ''}${nobody ? '' : row('You sleep', Z.Base && Z.Base.bedroll ? 'where your bedroll is' : 'nowhere yet')}${home.map(h => row(h.name, `${h.people.length} live there`)).join('')}${nobody ? '' : row('With you', mates.length ? mates.map(a => a.name).join(', ') : 'nobody')}${Z.Eco && !nobody ? row('Survivors', feel('survivors')) + row('Militia', feel('militia')) : ''}`;
      if (MAP._legendPeople) MAP._legendPeople.style.display = nobody ? 'none' : '';
    }
    if (MAP._wpListEl) {
      MAP._wpListEl.innerHTML = MAP.waypoints.length ? MAP.waypoints.map(w => `<div class="mp-w"><i style="background:${w.color}"></i><span>${w.label}<small>${P ? Math.round(far(w)) + ' m away' : ''}</small></span><button data-rm="${w.id}" title="Remove">×</button></div>`).join('') : '<p>Click the map to set one. It shows on your compass.</p>';
      MAP._wpListEl.querySelectorAll('[data-rm]').forEach(btn => { btn.onclick = () => MAP.removeWaypoint(parseInt(btn.getAttribute('data-rm'), 10)); });
    }
  };
})();
