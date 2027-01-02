// HUD, in-raid menus and the hideout hub. Plain DOM over the WebGL canvas.
(() => {
  const Z = window.Z;
  const UI = (Z.UI = {});
  const G = Z.Game;
  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
  const fmtT = (t) => { t = Math.max(0, Math.floor(t)); const m = Math.floor(t / 60), s = t % 60; return `${m}:${s < 10 ? '0' : ''}${s}`; };
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PR = () => Z.Prog, sv = () => Z.Prog.save_;
  const click = () => Z.Audio.uiClick && Z.Audio.uiClick();

  // ---------------------------------------------------------------- loading screen
  UI.loading = (text, k) => {
    const L = $('#loading'); if (!L) return;
    $('.ld-text', L).textContent = text; $('.ld-bar i', L).style.width = Math.round(k * 100) + '%';
    if (k >= 1) setTimeout(() => L.classList.add('gone'), 300);
  };

  // ---------------------------------------------------------------- 3D preview for the gunsmith, character and item icons
  // One shared WebGL renderer draws every preview, then the picture is copied into the visible 2D canvas.
  // (A renderer per canvas would leak GPU contexts every time a menu redraws.)
  let shared = null;
  function sharedR() {
    if (shared) return shared;
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
    const scene = new Z.S.Scene(); scene.environment = Z.makeEnv(r);
    const key = new THREE.DirectionalLight(0xfff0dd, 2.4); key.position.set(2, 3, 2); scene.add(key);
    const rim = new THREE.DirectionalLight(0x88aaff, 1.6); rim.position.set(-3, 1, -2); scene.add(rim);
    scene.add(new THREE.HemisphereLight(0x8090a0, 0x201810, 0.7));
    const holder = new Z.S.Group(); scene.add(holder);
    return (shared = { r, scene, holder });
  }
  function disposeTree(o) { o.traverse(x => { if (x.geometry && !x.geometry.userData.shared) x.geometry.dispose(); if (x.skeleton) x.skeleton.dispose(); }); }
  class Preview {
    constructor(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.cam = new Z.S.PerspectiveCamera(30, 1, 0.01, 50);
      this.obj = null; this.auto = true; this.drag = null; this.yaw = -0.5; this.pitch = 0.15; this.zoom = 1;
      canvas.addEventListener('mousedown', e => { this.drag = [e.clientX, e.clientY]; this.auto = false; });
      canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoom = Math.max(0.55, Math.min(1.65, (this.zoom || 1) + Math.sign(e.deltaY) * 0.08)); }, { passive: false });
      addEventListener('mouseup', () => { this.drag = null; });
      addEventListener('mousemove', e => { if (!this.drag) return; this.yaw += (e.clientX - this.drag[0]) * 0.01; this.pitch = Math.max(-0.8, Math.min(0.8, this.pitch + (e.clientY - this.drag[1]) * 0.01)); this.drag = [e.clientX, e.clientY]; });
    }
    set(obj, fit = 1) {
      if (this.obj) disposeTree(this.obj);
      this.obj = obj; if (!obj) return;
      const box = new Z.M.Box3().setFromObject(obj), c = box.getCenter(new Z.M.Vector3()), size = box.getSize(new Z.M.Vector3());
      obj.position.sub(c);
      this.radius = Math.max(size.x, size.y, size.z) * 0.62 * fit;
    }
    render(dt = 0.016) {
      const cw = this.canvas.clientWidth | 0, w = cw || this.canvas.width, h = this.canvas.clientHeight | 0 || this.canvas.height; if (!w || !h || !this.obj) return;
      const S = sharedR(), pr = cw ? Math.min(2, devicePixelRatio || 1) : 1 /* (not on the page: its own size, or it would grow each time) */, W = Math.round(w * pr), Hh = Math.round(h * pr);
      if (this.canvas.width !== W || this.canvas.height !== Hh) { this.canvas.width = W; this.canvas.height = Hh; }
      const sz = S.r.getSize(new Z.M.Vector2());
      if (sz.x !== W || sz.y !== Hh) S.r.setSize(W, Hh, false);
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
      if (this.auto) this.yaw += dt * 0.35;
      const d = ((this.radius || 1) * (this.zoom || 1)) / Math.tan(this.cam.fov * Math.PI / 360);
      this.cam.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * d, Math.sin(this.pitch) * d, Math.cos(this.yaw) * Math.cos(this.pitch) * d);
      this.cam.lookAt(0, 0, 0);
      S.holder.add(this.obj); S.r.render(S.scene, this.cam); S.holder.remove(this.obj);
      this.ctx.clearRect(0, 0, W, Hh); this.ctx.drawImage(S.r.domElement, 0, 0);
    }
  }
  UI.Preview = Preview;
  // gun icons drawn once with an offscreen renderer and cached as images
  const iconCache = {};
  let iconPrev = null;
  UI.gunIcon = (defId, att) => {
    const key = defId + '|' + (att ? Object.values(att).sort().join(',') : '');
    if (iconCache[key]) return iconCache[key];
    if (!iconPrev) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; iconPrev = new Preview(c); iconPrev.auto = false; iconPrev.cam.fov = 18; }
    const w = Z.Guns.make(defId); w.att = Object.assign({}, att || {}); Z.Attach.apply(w);
    const g = Z.Guns.build(w.def, 0).group;
    iconPrev.set(g, 0.78); iconPrev.yaw = Math.PI / 2 + 0.0001; iconPrev.pitch = 0.02;
    iconPrev.render(0);
    const url = iconPrev.canvas.toDataURL(); iconPrev.set(null); return (iconCache[key] = url);
  };
  // a flat side-on silhouette of a gun (alpha = gun), used to trace chalked wall-buys
  UI.gunSilhouette = (defId) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const pv = new Preview(c); pv.auto = false; pv.cam.fov = 12;
    const g = Z.Guns.build(Z.Guns.byId[defId], 0).group;
    const bs = new Z.M.Box3().setFromObject(g).getSize(new Z.M.Vector3()); c.len = Math.max(bs.y, bs.z);
    pv.set(g, 0.7); pv.yaw = Math.PI / 2 + 0.0001; pv.pitch = 0; pv.render(0); pv.set(null);
    return c;
  };
  const CAT_GLYPH = { food: '🥫', drink: '💧', heal: '✚', mat: '⚙', att: '⌖', val: '◆' };
  const offerPic = (d, id) => (d.att || !Z.PackUI ? `<span class="glyph">${itemGlyph(d)}</span>` : `<img data-pic="${id}">`), fillPics = (r) => r.querySelectorAll('img[data-pic]').forEach(i => Z.PackUI.pic(i.dataset.pic, i));
  function itemGlyph(d) { if (d.att) return CAT_GLYPH.att; if (d.heal || d.bandage || d.splint) return CAT_GLYPH.heal; if (d.drink) return CAT_GLYPH.drink; if (d.food) return CAT_GLYPH.food; if (d.mat) return CAT_GLYPH.mat; return CAT_GLYPH.val; }

  // ---------------------------------------------------------------- item grid (stash, backpack, lockbox)
  const CELL = 46;
  function gridView(grid, opts = {}) {
    const cell = opts.cell || (grid.slots ? 54 : CELL);
    const wrap = el('div', 'grid');
    wrap.style.width = grid.w * cell + 'px'; wrap.style.height = grid.h * cell + 'px';
    wrap.style.backgroundSize = `${cell}px ${cell}px`;
    for (const it of grid.items) {
      const d = PR().ITEMS[it.id]; if (!d) continue;
      const [w, h] = grid.size(it);
      const t = el('div', 'item r' + (d.tier || 0) + (d.gun ? ' gun' : '') + (d.att ? ' att' : ''), null, wrap);
      t.style.left = it.x * cell + 'px'; t.style.top = it.y * cell + 'px'; t.style.width = w * cell - 2 + 'px'; t.style.height = h * cell - 2 + 'px';
      if (d.gun) { const img = el('img', 'gimg', null, t); img.src = UI.gunIcon(d.gun, it.att); if (it.rot) img.classList.add('rot'); }
      else if (Z.PackUI && !d.att) Z.PackUI.pic(it.id, el('img', 'gimg', null, t)); else el('div', 'glyph', itemGlyph(d), t);
      if (!grid.slots) el('div', 'nm', esc(d.name), t); else if ((it.n || 1) > 1) el('div', 'nm', it.n, t).style.cssText = 'text-align:right;font-size:14px;font-weight:700';
      const tags = [];
      if (it.fir) tags.push('<b class="fir" title="Found in raid">★</b>');
      if (it.insured) tags.push('<b class="ins" title="Insured">⛨</b>');
      if (it.att && Object.keys(it.att).length) tags.push(`<b class="mods">+${Object.keys(it.att).length}</b>`);
      if (tags.length) el('div', 'tags', tags.join(''), t);
      t.title = itemTip(it);
      t.onclick = (e) => { e.stopPropagation(); click(); opts.onClick && opts.onClick(it, e); };
      t.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); opts.onQuick && opts.onQuick(it, e); };
    }
    return wrap;
  }
  function itemTip(it) {
    const d = PR().ITEMS[it.id], L = [d.name];
    if (d.att) { const a = Z.Attach.byId[d.att]; L.push(`${Z.Attach.SLOTS.find(s => s.id === a.slot).name}: ${a.desc}`); }
    if (d.gun) { const g = Z.Guns.byId[d.gun]; L.push(`${g.label} · ${g.mode} · ${g.dmg | 0} dmg · ${g.rpm} rpm`); if (it.att) for (const k in it.att) L.push(' + ' + PR().ITEMS[it.att[k]].name); }
    if (d.food) L.push(`Food +${d.food}`); if (d.drink) L.push(`Water +${d.drink}`); if (d.heal) L.push(`Heals ${d.heal}`); if (d.bandage) L.push('Stops bleeding'); if (d.splint) L.push('Fixes a broken leg'); if (d.mat) L.push('Building and crafting material');
    L.push(`${d.kg} kg · worth ${d.v}${it.fir ? ' · found in raid' : ''}${it.insured ? ' · insured' : ''}`);
    return L.join('\n');
  }
  // a small action menu at the mouse
  function actions(e, list) {
    closeActions();
    const m = el('div', 'actions', null, document.body);
    m.style.left = Math.min(innerWidth - 220, e.clientX + 6) + 'px'; m.style.top = Math.min(innerHeight - list.length * 34 - 10, e.clientY + 6) + 'px';
    for (const [label, fn, off] of list) { const b = el('button', off ? 'off' : '', label, m); b.onclick = (ev) => { ev.stopPropagation(); closeActions(); if (!off) { click(); fn(); } }; }
    setTimeout(() => addEventListener('click', closeActions, { once: true }), 0);
  }
  function closeActions() { document.querySelectorAll('.actions').forEach(a => a.remove()); }

  // ---------------------------------------------------------------- HUD
  let hud, compass, cctx, arcs, actx;
  const H = {};
  function buildHud() {
    hud = el('div', '', null, document.body); hud.id = 'hud';
    hud.innerHTML = `
      <div class="h-tl"><div class="h-timer">0:00</div><div class="h-threat"></div><div class="h-clock"></div><div class="h-attn"><b>ATTENTION</b><i><s></s></i></div><div class="h-region"></div><div class="h-limit"></div></div>
      <canvas class="h-compass" width="720" height="46"></canvas>
      <div class="h-tr"><div class="h-exfils"></div><div class="h-event"></div><div class="h-guide"></div></div>
      <div class="h-boss"><div class="nm">HULK</div><div class="bar"><i></i></div></div>
      <div class="h-banner"><div class="t"></div><div class="s"></div></div>
      <div class="h-feed"></div>
      <div class="h-bl">
        <div class="h-perks"></div>
        <div class="h-points"><span class="v">0</span><div class="gains"></div></div>
        <div class="h-level"><span class="lv">1</span><div class="xp"><i></i></div><span class="sp"></span></div>
        <div class="h-vitals">
          <div class="vb hp"><div class="bar"><i></i><em></em></div></div>
          <div class="vb st"><div class="bar"><i></i></div></div>
          <div class="needs"><div class="nd hu"><svg viewBox="0 0 16 16"><path d="M4 1v5a2 2 0 0 0 1.3 1.9V15h1.4V7.9A2 2 0 0 0 8 6V1H7v4H6.4V1h-.8v4H5V1zM11.6 1C10 1.6 9.6 4 9.8 6.6c.1 1 .5 1.7 1.1 1.9V15h1.4V1z"/></svg><div class="bar"><i></i></div></div><div class="nd th"><svg viewBox="0 0 16 16"><path d="M8 1C5.6 4.4 3.6 7 3.6 9.9a4.4 4.4 0 0 0 8.8 0C12.4 7 10.4 4.4 8 1z"/></svg><div class="bar"><i></i></div></div></div>
          <div class="status"></div>
        </div>
      </div>
      <div class="h-br"><div class="h-gname"></div><div class="h-atts"></div><div class="h-ammo"><span class="mag">0</span><span class="res">/ 0</span></div><div class="h-mode"></div><div class="h-gren"></div><div class="h-wt"></div></div>
      <div class="h-cross"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><div class="dot"></div><span class="lvl"></span></div>
      <div class="h-hit"><i></i><i></i><i></i><i></i></div>
      <div class="h-prompt"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" class="bg"/><circle cx="20" cy="20" r="16" class="fg"/></svg><span></span></div>
      <canvas class="h-arcs"></canvas>
      <div class="h-scope"><div class="ret"></div></div>
      <div class="h-build"></div>
      <div class="h-destr"><div class="dn"><span></span><em></em></div><div class="db"><i></i></div><div class="dy"></div></div>
      <div class="h-veh"><div class="vspd"><span>0</span><small>MPH</small></div><div class="vbars"><label>FUEL <em class="vft">100%</em></label><div class="bar vf"><i></i></div><label>CONDITION <em class="vht">100%</em></label><div class="bar vh"><i></i></div></div><div class="vmeta"><b></b><span class="vkeys"></span></div></div>
      <div class="h-reload"><i></i></div>
      <div class="h-perf"></div>`;
    compass = $('.h-compass', hud); cctx = compass.getContext('2d');
    arcs = $('.h-arcs', hud); actx = arcs.getContext('2d');
    for (const k of ['timer', 'threat', 'clock', 'attn', 'region', 'limit', 'exfils', 'event', 'banner', 'feed', 'perks', 'points', 'level', 'gname', 'atts', 'ammo', 'mode', 'gren', 'wt', 'cross', 'hit', 'prompt', 'scope', 'build', 'destr', 'veh', 'boss', 'reload', 'perf', 'guide']) H[k] = $('.h-' + k, hud);
    H.status = $('.status', hud);
    // Pre-cache every HUD child element once (0 querySelector calls during 60Hz gameplay!)
    H.lvl = $('.lvl', H.cross); H.crossT = $('.t', H.cross); H.crossB = $('.b', H.cross); H.crossL = $('.l', H.cross); H.crossR = $('.r', H.cross);
    H.promptSpan = $('span', H.prompt); H.promptFg = $('.fg', H.prompt);
    H.attnS = $('s', H.attn);
    H.bossNm = $('.nm', H.boss); H.bossBar = $('i', H.boss);
    H.ptsV = $('.v', H.points); H.ptsGains = $('.gains', H.points);
    H.lv = $('.lv', H.level); H.xpBar = $('.xp i', H.level); H.sp = $('.sp', H.level);
    H.hpBox = $('.hp', hud); H.hpBar = $('.hp i', hud); H.ill = el('b', 'illbar', null, H.hpBar.parentNode); H.sick = el('div', '', null, document.body); H.sick.id = 'sick'; H.dark = el('div', '', null, document.body); H.dark.id = 'dark'; H.hpEm = $('.hp em', hud);
    H.stBox = $('.st', hud); H.stBar = $('.st i', hud);
    H.huBox = $('.hu', hud); H.huBar = $('.hu i', hud);
    H.thBox = $('.th', hud); H.thBar = $('.th i', hud);
    H.mag = $('.mag', H.ammo); H.res = $('.res', H.ammo);
    H.destrNm = $('.dn span', H.destr); H.destrEm = $('.dn em', H.destr); H.destrBar = $('.db i', H.destr); H.destrY = $('.dy', H.destr);
    H.vehSpd = $('.vspd span', H.veh); H.vehFt = $('.vft', H.veh); H.vehFBar = $('.vf i', H.veh);
    H.vehHt = $('.vht', H.veh); H.vehHBar = $('.vh i', H.veh); H.vehMeta = $('.vmeta b', H.veh); H.vehKeys = $('.vkeys', H.veh);
    H.bannerT = $('.t', H.banner); H.bannerS = $('.s', H.banner);
    compassGrad = cctx.createLinearGradient(0, 0, compass.width, 0);
    compassGrad.addColorStop(0, 'rgba(0,0,0,0)'); compassGrad.addColorStop(0.15, 'rgba(0,0,0,0.45)');
    compassGrad.addColorStop(0.85, 'rgba(0,0,0,0.45)'); compassGrad.addColorStop(1, 'rgba(0,0,0,0)');
    hud.style.display = 'none';
  }
  // what isn't needed right now steps back: shown while `need` holds and for a moment after
  const shy = (node, need, hold = 3) => { if (!node) return; const now = performance.now(); if (need) node._till = now + hold * 1000; const on = !!need || now < (node._till || 0); if (node._on !== on) { node._on = on; node.classList.toggle('off', !on); } };
  const was = {}, moved = (k, v) => { const c = was[k] !== undefined && was[k] !== v; was[k] = v; return c; };
  const setHTML = (node, html) => { if (node && node._lh !== html) { node._lh = html; node.innerHTML = html; } };
  let compassGrad = null;
  let bannerT = 0, lastPoints = 0, hurtArcs = [];
  UI.banner = (t, s, dur) => { H.bannerT.textContent = t; H.bannerS.textContent = s || ''; H.banner.classList.remove('show'); void H.banner.offsetWidth; H.banner.classList.add('show'); bannerT = dur || 2.5; };
  UI.feed = (text) => { const f = el('div', 'fl', esc(text), H.feed); setTimeout(() => f.classList.add('out'), 4200); setTimeout(() => f.remove(), 5000); while (H.feed.children.length > 6) H.feed.firstChild.remove(); };
  UI.toast = (text) => { const t = el('div', 'toast', esc(text), document.body); setTimeout(() => t.classList.add('out'), 3600); setTimeout(() => t.remove(), 4300); };
  function pointsGain(v) { const g = el('div', 'g', '+' + v, H.ptsGains); setTimeout(() => g.remove(), 900); }
  function drawCompass() {
    const P = G.P, w = compass.width, h = compass.height, yaw = -P.yaw; // 0 = north (-z)
    cctx.clearRect(0, 0, w, h);
    const fovPx = w / (Math.PI * 0.9);
    cctx.fillStyle = compassGrad; cctx.fillRect(0, 8, w, 22);
    cctx.textAlign = 'center'; cctx.font = '600 12px "Barlow Condensed", sans-serif';
    for (let deg = 0; deg < 360; deg += 15) {
      let a = deg * Math.PI / 180 - yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
      const x = w / 2 + a * fovPx; if (x < 0 || x > w) continue;
      const k = 1 - Math.abs(a) / (Math.PI * 0.45);
      cctx.globalAlpha = Math.max(0, k);
      const card = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[deg];
      if (card) { cctx.fillStyle = '#f2e6c8'; cctx.font = '700 15px "Barlow Condensed", sans-serif'; cctx.fillText(card, x, 25); cctx.font = '600 12px "Barlow Condensed", sans-serif'; }
      else { cctx.fillStyle = 'rgba(242,230,200,0.7)'; cctx.fillRect(x - 0.5, 11, 1, deg % 45 ? 5 : 8); if (deg % 45 === 0) cctx.fillText(deg, x, 28); }
    }
    cctx.globalAlpha = 1;
    const usedLabelX = [];
    const mark = (wx, wz, color, label) => {
      const dx = wx - P.pos.x, dz = wz - P.pos.z, ang = Math.atan2(dx, -dz);
      let a = ang - yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
      const x = Math.max(8, Math.min(w - 8, w / 2 + a * fovPx));
      cctx.fillStyle = color; cctx.beginPath(); cctx.moveTo(x, 2); cctx.lineTo(x - 5, 10); cctx.lineTo(x, 7); cctx.lineTo(x + 5, 10); cctx.closePath(); cctx.fill();
      if (label && Math.abs(a) < 0.52 && !usedLabelX.some(ux => Math.abs(ux - x) < 74)) {
        usedLabelX.push(x);
        cctx.font = '600 11px "Barlow Condensed", sans-serif';
        const tw = cctx.measureText(label).width + 10;
        cctx.fillStyle = 'rgba(10,12,15,0.68)';
        cctx.fillRect(x - tw * 0.5, 32, tw, 13);
        cctx.fillStyle = color;
        cctx.fillText(label, x, 42);
      }
    };
    const R = G.run;
    if (R && R.exfils) for (const ex of R.exfils) if (ex.open && !ex.closed) mark(ex.x, ex.z, ex.hex, `${ex.name.toUpperCase()} ${Math.round(ex.dist || 0)}m`);
    if (Z.Stations && Z.Stations.traders && Z.Stations.traders.length && G.isSurvival && G.isSurvival()) {
      let best = null, bd = 1e9;
      for (const tr of Z.Stations.traders) { const d = Math.hypot(tr.pos.x - P.pos.x, tr.pos.z - P.pos.z); if (d < bd) { bd = d; best = tr; } }
      if (best && bd < 320) mark(best.pos.x, best.pos.z, Z.Stations.isTraderOpen() ? '#ffb648' : '#a86a42', `TRADER ${Math.round(bd)}m`);
    }
    if (Z.POIs && Z.POIs.list) {
      for (const p of Z.POIs.list) {
        const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z);
        if (d < 220) mark(p.x, p.z, p.color, `${p.tag} ${Math.round(d)}m`);
      }
    }
    if (Z.Campaign && Z.Campaign.active) {
      const ca = Z.Campaign.current();
      if (ca && ca.target) {
        const cd = Math.hypot(ca.target.x - P.pos.x, ca.target.z - P.pos.z);
        mark(ca.target.x, ca.target.z, ca.target.color || '#38f098', `${ca.target.tag} ${Math.round(cd)}m`);
      }
    }
    if (Z.Map && Z.Map.waypoints) {
      for (const wp of Z.Map.waypoints) {
        const wd = Math.hypot(wp.x - P.pos.x, wp.z - P.pos.z);
        mark(wp.x, wp.z, wp.color, `${wp.label} ${Math.round(wd)}m`);
      }
    }
    if (Z.NPCs && Z.NPCs.allies) {
      for (const al of Z.NPCs.allies) {
        if (!al.alive) continue;
        const ad = Math.hypot(al.pos.x - P.pos.x, al.pos.z - P.pos.z);
        if (ad < 120) mark(al.pos.x, al.pos.z, '#44e8ff', al.recruited ? `${al.name.toUpperCase()} ${Math.round(ad)}m` : `SOS ${Math.round(ad)}m`);
      }
    }
    if (R && R.boss && R.boss.alive) mark(R.boss.pos.x, R.boss.pos.z, '#ff3030', R.boss.type === 'apex' ? 'APEX WARDEN' : 'HULK');
    if (R && R.event && R.event.center && R.event.label === 'drop') mark(R.event.center.x, R.event.center.z, '#7fd0ff', 'DROP');
    cctx.fillStyle = '#ffcf6a'; cctx.fillRect(w / 2 - 1, 10, 2, 6);
  }
  function drawArcs(dt) {
    if (!hurtArcs.length && !arcs._dirty) return;
    const w = innerWidth, h = innerHeight;
    if (arcs.width !== w || arcs.height !== h) { arcs.width = w; arcs.height = h; }
    actx.clearRect(0, 0, w, h); arcs._dirty = hurtArcs.length > 0;
    for (let i = hurtArcs.length - 1; i >= 0; i--) {
      const a = hurtArcs[i]; a.t -= dt; if (a.t <= 0) { hurtArcs.splice(i, 1); continue; }
      const rel = a.ang - G.P.yaw - Math.PI; // screen angle
      const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.22;
      actx.strokeStyle = `rgba(220,30,20,${Math.min(1, a.t) * 0.8})`; actx.lineWidth = 10; actx.lineCap = 'round';
      actx.beginPath(); const s = -rel - Math.PI / 2; actx.arc(cx, cy, r, s - 0.3, s + 0.3); actx.stroke();
    }
  }
  // the level of what you are aiming at, white near your own, amber and red above it, grey well below
  function aimTag() {
    const o = !G.build.on && Z.Levels.aimed(G.camera), t = o ? 'LV ' + o.level : ''; if (H.lvl.textContent !== t) H.lvl.textContent = t; if (!o) return;
    const d = o.level - G.run.tree.level, k = d >= 6 ? 'lvl deadly' : d >= 3 ? 'lvl strong' : d <= -4 ? 'lvl weak' : 'lvl'; if (H.lvl.className !== k) H.lvl.className = k;
  }
  function updateHud(dt, full) {
    const P = G.P, R = G.run; if (!R) return;
    const w = G.weapon();
    // crosshair follows spread; hidden while aiming down sights
    const driving = !!(Z.Vehicles && Z.Vehicles.active);
    const inHeli = !!(Z.Heli && Z.Heli.inCabin && Z.Heli.inCabin());
    const vm = G.test.vm();
    const sp = G.spreadNow() * innerHeight * 0.9 + 6;
    const ads = vm.ads;
    H.cross.style.opacity = (driving || inHeli) ? 0 : G.build.on ? 0.3 : String(Math.max(0, 1 - ads * 1.6));
    const spR = Math.round(sp * 2) * 0.5;
    if (H._lastSp !== spR) {
      H._lastSp = spR;
      H.crossT.style.transform = `translate(0px,${-spR}px)`;
      H.crossB.style.transform = `translate(0px,${spR}px)`;
      H.crossL.style.transform = `translate(${-spR}px,0px)`;
      H.crossR.style.transform = `translate(${spR}px,0px)`;
    }
    H.hit.style.opacity = G.hitmark > 0 ? Math.min(1, G.hitmark * 6) : 0; H.hit.classList.toggle('kill', !!G.hitmarkKill);
    // prompt
    if (G.prompt) { H.prompt.style.display = 'flex'; H.promptSpan.textContent = useKey(G.prompt); H.promptFg.style.strokeDashoffset = String(100.5 * (1 - Math.min(1, Math.max(0, G.holdK || 0)))); } else H.prompt.style.display = 'none';
    // reload bar
    banner(dt);
    drawArcs(dt);
    if (!full) return;
    aimTag();
    drawCompass();
    const surv = G.isSurvival && G.isSurvival();
    H.timer.textContent = surv ? `Day ${R.day}` : fmtT(R.t); const t0 = R !== was.run ? ((was.run = R), (was.t0 = performance.now())) : was.t0, early = performance.now() - t0 < 14000;
    setHTML(H.threat, 'DANGER ' + '<i class="on"></i>'.repeat(G.threat || 1) + '<i></i>'.repeat(10 - (G.threat || 1)));
    H.region.textContent = (surv ? 'SURVIVAL · ' : G.scav ? 'SCAVENGER RUN · ' : 'ARCADE · ') + G.theme.name.toUpperCase();
    // day and night clock, blood moon warning, trader hours, quiet zone
    const dayNow = (Z.World.dayness || 0) > 0.5;
    let clk;
    if (surv) {
      const tOpen = Z.Stations && Z.Stations.isTraderOpen && Z.Stations.isTraderOpen();
      clk = G.timeClock24 ? G.timeClock24() : '06:30'; const tr = Z.Stations && Z.Stations.traders && Z.Stations.traders.some(q => Math.hypot(q.pos.x - P.pos.x, q.pos.z - P.pos.z) < 90); if (tr) clk += tOpen ? ' · TRADER OPEN UNTIL 22:00' : ' · TRADER OPENS AT 06:00';
      if (R.bloodTonight) clk = `${G.timeClock24()} · BLOOD MOON TONIGHT`;
      else if (!dayNow) clk += ' · NIGHT';
    } else {
      clk = dayNow ? `DAY ${R.day} · NIGHT IN ${fmtT(G.untilTod(0.72))}` : `NIGHT · DAWN IN ${fmtT(G.untilTod(0.25))}`;
      if (R.bloodTonight) clk = `BLOOD MOON IN ${fmtT(G.untilTod(0.79))}`;
    }
    if (G.inQuietZone()) clk += ' · BASE QUIET ZONE';
    H.clock.textContent = clk; H.clock.classList.toggle('warn', !!R.bloodTonight || !dayNow);
    shy(H.region, early, 1); shy(H.limit, !surv || early, 1); const at = G.attention || 0; shy(H.attn, at > 6); H.attnS.style.width = at + '%'; H.attn.classList.toggle('hot', at > 55);
    if (surv) {
      H.limit.textContent = R.mode.bloodEvery > 1 ? `BLOOD MOON EVERY ${R.mode.bloodEvery} NIGHTS` : 'BLOOD MOON EVERY NIGHT';
      H.limit.classList.remove('warn');
      // Top-right tracker: Project HELIOS Campaign Act + Outbreak Quests & Bounties!
      let campHtml = '';
      if (Z.Campaign && Z.Campaign.active) {
        const ca = Z.Campaign.current();
        if (ca) {
          const distStr = ca.target ? ` · ${Math.round(Math.hypot(ca.target.x - P.pos.x, ca.target.z - P.pos.z))}m` : '';
          const siegeStr = Z.Campaign.siegeActive ? ` · SIEGE ${Math.ceil(Z.Campaign.siegeT)}s` : '';
          campHtml = `<div class="ex open" style="border-left:3px solid ${(ca.target && ca.target.color) || '#38f098'};padding-left:6px;"><i style="background:${(ca.target && ca.target.color) || '#38f098'}"></i><b>${esc(ca.code)}: ${esc(ca.title)}</b><span>${siegeStr || distStr || 'COMPLETE'}</span></div>`;
        }
      }
      const qs = (G.quests && G.quests.active) || [];
      setHTML(H.exfils, campHtml
        + qs.map(q => `<div class="ex open"><i style="background:${q.done ? '#5fe08a' : q.story ? '#ffb648' : '#6fb8ff'}"></i>${esc(q.title)}<span>${q.done ? 'CLAIM AT TRADER (+' + q.reward + ' Cr)' : q.prog + '/' + q.need + ' · +' + q.reward + ' Cr'}</span></div>`).join('')
        + (R.exfils || []).filter(ex => ex.open && !ex.closed).map(ex => `<div class="ex open"><i style="background:${ex.hex}"></i>${ex.name}<span>optional exfil · ${Math.round(ex.dist || 0)}m</span></div>`).join(''));
    } else {
      const left = G.RAID_LIMIT - R.t; H.limit.textContent = `ZONE CLOSES ${fmtT(left)}`; H.limit.classList.toggle('warn', left < 300);
      setHTML(H.exfils, (R.exfils || []).map(ex => `<div class="ex ${ex.closed ? 'closed' : ex.open ? 'open' : ''}"><i style="background:${ex.hex}"></i>${ex.name}<span>${G.exfilState(ex)}${ex.open && !ex.closed ? ' · ' + Math.round(ex.dist || 0) + 'm' : ''}</span></div>`).join(''));
    }
    const e = R.event;
    H.event.textContent = e ? ({ horde: e.label === 'drop' ? 'SUPPLY DROP' : 'HORDE', bloodmoon: 'BLOOD MOON HORDE', fog: 'FOG', siege: e.started ? 'SIEGE' : 'SIEGE IN ' + Math.ceil(e.t - e.dur) + 's' }[e.type] + ' · ' + Math.ceil(Math.min(e.t, e.dur)) + 's') : '';
    // boss (Hulk OR Project HELIOS Apex Warden)
    if (R.boss && R.boss.alive) {
      H.boss.style.display = 'block';
      H.bossNm.textContent = R.boss.type === 'apex' ? 'APEX WARDEN' : 'HULK';
      H.bossBar.style.width = Math.max(0, R.boss.hp / R.boss.maxHp * 100) + '%';
    } else H.boss.style.display = 'none';
    // points (Arcade) OR Credits (Survival quests/bounties!)
    const pv = Math.round(surv ? (G.credits || 0) : G.points);
    H.ptsV.textContent = surv ? `${pv.toLocaleString()} CR` : pv.toLocaleString();
    if (pv !== lastPoints) { H.points.classList.remove('bump'); void H.points.offsetWidth; H.points.classList.add('bump'); lastPoints = pv; }
    H.perks.style.display = surv ? 'none' : 'flex';
    if (!surv) setHTML(H.perks, [...G.perks].map(id => { const p = Z.Stations.perkById[id]; const c = '#' + ((p.color || 0xffffff) >>> 0).toString(16).padStart(6, '0'); return `<div class="perk" style="--c:${c}" title="${esc(p.name)}: ${esc(p.desc)}">${p.glyph || p.name[0]}</div>`; }).join('') + (G.perks.size < G.perkSlots ? '<div class="perk empty"></div>'.repeat(G.perkSlots - G.perks.size) : ''));
    shy(H.points, !surv || moved('cr', pv) || (Z.UI.modal && /trad/.test(Z.UI.modal)), 6);
    const tr = R.tree; shy(H.level, !surv || moved('xp', Math.round(tr.xp)) || tr.points || R.pendingBoons, 6);
    H.lv.textContent = tr.level; H.xpBar.style.width = (tr.xp / PR().levelXP(tr.level) * 100) + '%';
    H.sp.textContent = (tr.points ? `${tr.points} SKILL POINT${tr.points > 1 ? 'S' : ''} [K]` : '') + (R.pendingBoons ? `  ·  BOON READY [N]` : '');
    // vitals
    const base = P.baseHp || P.maxHp, ill = P.infect || 0; H.hpBar.style.width = Math.max(0, Math.min(100, P.hp / base * 100)) + '%'; H.hpEm.textContent = Math.ceil(P.hp);
    if (H.ill._w !== ill) { H.ill._w = ill; H.ill.style.width = Math.min(100, ill) + '%'; } const sick = ill >= 100 ? 0.75 + 0.25 * Math.sin(performance.now() / 260) : Math.max(0, (ill - 15) / 130), sk = sick.toFixed(2); if (H.sick._o !== sk) { H.sick._o = sk; H.sick.style.opacity = sk; }
    H.hpBox.classList.toggle('low', P.hp < P.maxHp * 0.3);
    // round 9: while you hold your breath the stamina bar shows how much air you have left, in blue
    const air = P.underwater || (P.breath != null && P.breath < 0.995);
    H.stBar.style.width = (air ? P.breath * 100 : P.stamina) + '%'; H.stBox.classList.toggle('ex', !air && P.exhausted);
    H.stBar.style.background = air ? (P.breath < 0.25 ? '#e0574a' : '#4aa8e0') : '';
    shy(H.stBox, air || P.stamina < 97 || P.exhausted, 1.5); H.huBar.style.width = P.hunger + '%'; H.thBar.style.width = P.thirst + '%';
    H.huBox.classList.toggle('low', P.hunger < 20); H.thBox.classList.toggle('low', P.thirst < 20);
    const st = [];
    if (P.bleed) st.push(`<span class="bad">BLEEDING ×${P.bleed}</span>`);
    if (P.infect >= 100) { const q = Math.max(0, Math.ceil(P.turnT == null ? 300 : P.turnT)); st.push(`<span class="bad big">TURNING IN ${(q / 60) | 0}:${String(q % 60).padStart(2, '0')}</span><span class="warn">ANTIBIOTICS OR SERUM [X]</span>`); } else if (P.infect > 0) st.push(`<span class="ill">INFECTED ${Math.ceil(P.infect)}%</span><span class="warn">${G.pack && G.pack.items.some(q => q.id === 'antib' || q.id === 'poultice' || q.id === 'serum') ? 'TREAT IT [X]' : 'POULTICE: 3 HERBS + CLOTH'}</span>`);
    if (P.leg) st.push('<span class="bad">BROKEN LEG</span><span class="warn">SPLINT [X]</span>'); else if (P.limp > 0) st.push('<span class="bad">HURT LEG</span>');
    if (P.arm) st.push('<span class="bad">BROKEN ARM</span><span class="warn">SPLINT [X]</span>'); else if (P.bone && P.bone.arm < 50) st.push('<span class="warn">SORE ARM</span>');
    if (G.overweight > 0) st.push(`<span class="warn">OVERWEIGHT</span>`);
    if (P.hunger <= 0) st.push('<span class="bad">STARVING</span>'); if (P.thirst <= 0) st.push('<span class="bad">DEHYDRATED</span>');
    if (P.temp != null && P.temp < 35.6) st.push(`<span class="warn">CHILLED ${P.temp.toFixed(1)}°C</span>`);
    if (Z.Base && Z.Base.bedroll) st.push('<span class="pw">BEDROLL SET</span>');
    if (G.comfort) st.push('<span class="pw">COMFORT</span>');
    if (G.flashlight) st.push('<span class="pw">LIGHT ON</span>');
    if (Z.Zombies && Z.Zombies.playerConceal > 0.3) st.push('<span class="pw">HIDDEN</span>');
    if (Z.Structural && Z.Structural.showOverlay) st.push('<span class="pw">STABILITY VIEW</span>');
    for (const k in R.power) if (R.power[k] > 0) st.push(`<span class="pw">${Z.Stations.POWERS[k].name.toUpperCase()} ${Math.ceil(R.power[k])}</span>`);
    setHTML(H.status, st.join(''));
    // weapon
    if (w) {
      H.gname.textContent = w.name + (w.broken ? ' [BROKEN]' : '');
      H.atts.textContent = w.broken ? 'REPAIR IN PACK [TAB] OR TRADER OUTPOST' : Object.values(w.att || {}).map(id => PR().ITEMS[id].name).join(' · ');
      H.mag.textContent = w.broken ? '✕' : w.mag; H.res.textContent = w.broken ? 'BROKEN' : '/ ' + Math.floor(w.reserve);
      H.ammo.classList.toggle('low', !!w.broken || w.mag <= Math.ceil(w.magSize * 0.25));
      H.mode.textContent = w.broken ? 'JAMMED · NEEDS REPAIR' : (w.def.mode.toUpperCase() + (w.def.variant && w.def.variant !== 'Standard' ? ' · ' + w.def.variant.toUpperCase() : '') + (w.def.suppressed ? ' · SUPPRESSED' : ''));
    }
    setHTML(H.gren, `<b>◉</b> ${G.grenades}` + (G.fireGrens ? `  <b class="fire">◉</b> ${G.fireGrens}` : ''));
    const kg = G.carriedKg(), cap = G.carryCap(); shy(H.wt, kg > cap * 0.72 || moved('kg', Math.round(kg * 10)), 3); if (w) shy(H.mode, w.broken || moved('gun', w.def.id + w.def.mode), 4);
    H.wt.textContent = `${kg.toFixed(1)} / ${cap} KG`; H.wt.classList.toggle('warn', kg > cap); H.wt.classList.toggle('full', kg > cap * 0.75 && kg <= cap);
    // build bar
    if (Z.BuildUI) Z.BuildUI.hud();
    if (G.build.on && !(Z.Builder && Z.Builder.on())) {
      const have = G.have();
      const ps = Z.Structural && Z.Structural.powerStats;
      const stabPct = Math.round((G.build.predStability != null ? G.build.predStability : 1) * 100);
      const gridInfo = ps && ps.generators ? ` · GRID ${ps.load}/${ps.capacity}W (${ps.connected} wired)` : '';
      const statusTxt = G.build.ok
        ? `<b style="color:#6dff9b">SNAP: ${esc(G.build.snapKind || 'Ground')} (stands ${stabPct}%)</b>`
        : `<b style="color:#ff6a5a">${esc(G.build.reason || 'Blocked')}</b>`;
      H.build.style.display = 'flex';
      setHTML(H.build, Z.Base.DEFS.map(d => { const pay = Z.Base.payable(d, have); const need = pay || d.need; return `<div class="bd ${G.build.def === d ? 'sel' : ''} ${pay ? '' : 'no'}"><b>${d.key}</b><span>${d.name}</span><small>${Object.entries(need).map(([k, n]) => `${have[k] || 0}/${n} ${PR().ITEMS[k].name}`).join(', ')}</small></div>`; }).join('') + `<div class="bhint">${statusTxt} · LMB place · R / wheel rotate · MMB/Bksp demolish (50% refund) · H overlay · U upgrade${gridInfo} · RMB/B exit</div>`);
    } else H.build.style.display = 'none';
    // target destruction / harvest integrity bar (only visible briefly on impact)
    const dh = Z.Destruct && Z.Destruct.lastHit;
    if (dh && H.destr) {
      H.destr.style.display = 'block';
      H.destrNm.textContent = dh.name;
      H.destrEm.textContent = `${dh.hp} / ${dh.maxHp}`;
      H.destrBar.style.width = Math.max(0, Math.min(100, dh.hp / dh.maxHp * 100)) + '%';
      H.destrY.textContent = dh.yieldText || '';
    } else if (H.destr) H.destr.style.display = 'none';
    // Drivable Vehicle HUD strip (only visible while driving)
    const veh = Z.Vehicles && Z.Vehicles.active;
    if (veh && H.veh) {
      H.veh.style.display = 'flex';
      H.vehSpd.textContent = Math.round(Math.abs(veh.speed) * 2.237);
      const fp = Math.round(veh.fuel / veh.maxFuel * 100), hp = Math.round(veh.hp / veh.maxHp * 100);
      H.vehFt.textContent = fp + '%'; H.vehFBar.style.width = fp + '%';
      H.vehHt.textContent = hp + '%'; H.vehHBar.style.width = hp + '%';
      H.vehMeta.textContent = `${veh.name.toUpperCase()} · ${veh.lights ? 'LIGHTS ON' : 'LIGHTS OFF'}`; const vk = `C ${Z.Vehicles.camMode ? 'outside view' : veh.kind === 'atv' ? 'first person view' : 'cabin view'} · Mouse look round · Space handbrake · L lights · H horn · F get out`; if (H.vehKeys.textContent !== vk) H.vehKeys.textContent = vk;
    } else if (H.veh) H.veh.style.display = 'none';
    if (G.showPerf && H.perf) {
      H.perf.style.display = 'block'; H.perf.style.whiteSpace = 'pre-line';
      if ((H.perfT = (H.perfT || 0) - 1) <= 0) { H.perfT = 5; H.perf.textContent = Z.Perf.line(); }
    } else if (H.perf) H.perf.style.display = 'none';
    setHTML(H.guide, Z.Guide && !veh ? Z.Guide.html(0.1) : '');
  }
  function banner(dt) { if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) H.banner.classList.remove('show'); } }

  // ---------------------------------------------------------------- modal menus in a raid
  let modal = null, modalName = null;
  function openModal(name, build) {
    closeModal(true);
    modalName = name;
    modal = el('div', 'modal ' + name, null, document.body);
    const box = el('div', 'mbox', null, modal);
    build(box);
    if (G.state === 'play') G.state = 'menu';
    G.clearInput();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  function closeModal(silent) {
    if (!modal) return;
    modal.remove(); modal = null; modalName = null; stopPreview();
    if (!silent && (G.state === 'menu' || G.state === 'paused')) { G.state = 'play'; G.lock(); }
  }
  UI.closeModal = () => closeModal();
  const header = (box, title, sub) => { const h = el('div', 'mh', `<h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}`, box); const x = el('button', 'mx', '✕', h); x.onclick = () => { click(); closeModal(); }; return h; };
  UI._in = { el, esc, click, openModal, closeModal, header, name: () => modalName, benchMenu: (b) => benchMenu(b) }; // for the Survival menu (pack_ui.js)

  function fmtSavedAt(ts) {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  function saveSlotModal(onBack) {
    openModal('pause', box => {
      header(box, 'Save Survival World', 'Choose one of 3 Survival save slots (saves world seed, Day/time, base, chests, bedroll, weapons & quests)');
      const slots = PR().listSurvivalSaves();
      const wrap = el('div', 'col', null, box);
      for (let i = 0; i < PR().SURV_SLOTS; i++) {
        const s = slots[i];
        const active = (G.activeSaveSlot || 0) === i;
        const info = s
          ? `Day ${s.day} (${s.clock || '06:30'}) · ${esc(s.regionName)} · ${s.credits || 0} Cr · ${(s.structures || []).length} built · ${fmtSavedAt(s.savedAt)}`
          : 'Empty Slot';
        const btn = el('button', 'big' + (active ? ' primary' : ''), `Save to Slot ${i + 1}${active ? ' (Active)' : ''} — ${info}`, wrap);
        btn.onclick = () => {
          click();
          const res = G.saveSurvival(i, false);
          if (res && res.ok) { UI.toast(`Saved Survival World to Slot ${i + 1}`); saveSlotModal(onBack); }
        };
      }
      const bk = el('button', 'big', 'Back', wrap);
      bk.onclick = () => { click(); onBack ? onBack() : pauseMenu(); };
    });
  }

  // the words on screen name the key you chose for "use", if it is no longer F
  const useKey = (t) => { const k = Z.Settings && Z.Settings.keyCode ? Z.Settings.keyCode('use') : 'KeyF'; return k === 'KeyF' ? t : String(t).replace(/\b(Hold|Press|press|hold|with) F\b|\[F\]/g, (m, w) => (w ? w + ' ' : '') + Z.Settings.prettyKey(k)); };

  // Death & Respawn Choice Modal (NEVER forces player back to Main Menu!)
  function respawnMenu() {
    openModal('over', box => {
      G.state = 'menu';
      const R = G.run || {};
      const br = Z.Base && Z.Base.bedroll && Z.Base.list.includes(Z.Base.bedroll) ? Z.Base.bedroll : null;
      const brDist = br ? Math.round(Math.hypot(br.x - G.P.pos.x, br.z - G.P.pos.z)) : 0;
      const sp = R.spawnPos || { x: 0, z: 0 };
      const spDist = Math.round(Math.hypot(sp.x - G.P.pos.x, sp.z - G.P.pos.z));

      el('div', 'ov-head bad', `<h1>YOU DIED</h1><p>Day ${R.day || 1} in ${esc(G.theme ? G.theme.name : 'the valley')}. Everything you built and carry is still yours</p>`, box);
      el('div', 'ov-stats', [
        ['Day', R.day || 1],
        ['Kills', R.kills || 0],
        ['Credits', (G.credits || 0).toLocaleString()],
        ['Built', Z.Base ? Z.Base.list.length : 0],
        ['Bedroll', br ? `${brDist} m away` : 'None'],
      ].map(([k, v]) => `<div><label>${k}</label><b>${v}</b></div>`).join(''), box);

      const col = el('div', 'col', null, box);
      col.style.marginTop = '14px';
      const bBed = el('button', 'big ' + (br ? 'primary' : 'off'), br
        ? `Wake up at your bedroll, ${brDist} m away`
        : 'No bedroll yet: place one with B', col);
      bBed.onclick = () => {
        if (!br) { Z.Audio && Z.Audio.deny && Z.Audio.deny(); return; }
        click();
        closeModal(true);
        G.respawnSurvival('bedroll');
        G.lock();
      };

      const bStart = el('button', 'big ' + (!br ? 'primary' : ''), `Start from where you landed, ${spDist} m away`, col);
      bStart.onclick = () => {
        click();
        closeModal(true);
        G.respawnSurvival('start');
        G.lock();
      };

      const bMenu = el('button', 'big', 'Save and quit to the front page', col);
      bMenu.onclick = () => {
        click();
        // Respawn player safely at bedroll or starting zone before saving so loading resumes alive!
        G.respawnSurvival(br ? 'bedroll' : 'start');
        closeModal(true);
        G.exitSurvivalToMenu(true);
      };
    });
  }

  function pauseMenu() {
    openModal('pause', box => {
      G.state = 'paused';
      el('h1', 'logo small', 'THE SURVIVORS', box);
      const R = G.run;
      const surv = G.isSurvival && G.isSurvival();
      el('p', 'sub', surv
        ? `Day ${R.day}, ${G.timeClock24 ? G.timeClock24() : '06:30'} · ${G.theme.name} · ${R.kills} kills · save ${(G.activeSaveSlot || 0) + 1}`
        : `${G.theme.name} · ${fmtT(R.t)} survived · ${R.kills} kills`, box);
      const b = el('div', 'col', null, box);
      const btn = (t, fn, cls) => { const x = el('button', 'big ' + (cls || ''), t, b); x.onclick = () => { click(); fn(); }; };
      btn('Resume', () => closeModal());
      if (surv) {
        btn('Save', () => {
          const res = G.saveSurvival(G.activeSaveSlot || 0, false);
          if (res && res.ok) UI.toast(`Saved: day ${R.day}, save ${(G.activeSaveSlot || 0) + 1}`);
        }, 'primary');
        btn('Save somewhere else', () => saveSlotModal(pauseMenu));
      }
      btn('Map', () => { closeModal(true); if (Z.Map) Z.Map.toggle(true); });
      btn(surv ? 'Inventory & crafting' : 'Backpack', () => (surv ? G.onMenu('inventory') : inventory()));
      btn('Skills & perks', () => (surv ? G.onMenu('tree') : treeMenu()));
      btn('Settings', () => { closeModal(true); if (Z.Settings) Z.Settings.toggle(true); });
      btn('Controls', () => openModal('controls', bx => { header(bx, 'Controls'); el('div', 'controls', CONTROLS, bx); el('button', 'big', 'Back', bx).onclick = () => pauseMenu(); }));
      if (surv) {
        btn('Save and quit to the front page', () => { closeModal(true); G.exitSurvivalToMenu(true); UI.toast('Saved.'); });
      } else {
        btn(G.scav ? 'Leave the scavenger run' : 'Give up the raid (lose your gear)', () => { if (confirm('Give up this raid? Everything you carry except the lockbox and insured guns will be lost.')) { closeModal(true); G.abandon(); } }, 'danger');
      }
    });
  }
  const CONTROLS = `<table>
    <tr><td>W A S D</td><td>Move</td><td>Shift</td><td>Sprint</td></tr>
    <tr><td>Mouse</td><td>Look</td><td>Space</td><td>Jump, climb over</td></tr>
    <tr><td>Left mouse</td><td>Fire</td><td>Right mouse</td><td>Aim</td></tr>
    <tr><td>R</td><td>Reload</td><td>1 2 3 or wheel</td><td>Switch guns</td></tr>
    <tr><td>C or Ctrl</td><td>Crouch, or slide while sprinting</td><td>Q / E</td><td>Lean</td></tr>
    <tr><td>F</td><td>Use, search, mend, drive (hold)</td><td>V</td><td>Swing your tool: fight, chop, mine</td></tr>
    <tr><td>G</td><td>Grenade</td><td>M</td><td>Change tool</td></tr>
    <tr><td>X</td><td>Patch yourself up</td><td>Z</td><td>Eat or drink</td></tr>
    <tr><td>Tab</td><td>What you carry, crafting, skills</td><td>4 to 9</td><td>Your quick keys (Survival)</td></tr>
    <tr><td>K</td><td>Skills</td><td>N</td><td>Choose a perk when one is ready</td></tr>
    <tr><td>B</td><td>Build (the keys show at the foot)</td><td>H</td><td>Show how firmly it stands</td></tr>
    <tr><td>P</td><td>Map</td><td>I / L</td><td>Look at your gun / flashlight</td></tr>
    <tr><td>Driving</td><td>C view, H horn, L lights, F get out, Space handbrake</td><td>F3</td><td>Speed readout</td></tr>
    <tr><td>Esc</td><td>Pause</td><td></td><td></td></tr></table>`;

  function boonMenu() {
    const R = G.run; if (!R || R.pendingBoons <= 0) return;
    const picks = PR().rollBoons(G.mods, 3);
    openModal('boon', box => {
      el('h2', 'center', `LEVEL ${R.tree.level} · CHOOSE A BOON`, box);
      el('p', 'center sub', 'Boons last until the end of this raid', box);
      const row = el('div', 'cards', null, box);
      picks.forEach((b, i) => {
        const c = el('div', 'card r' + b.r, `<div class="rar">${['Common', 'Uncommon', 'Rare', 'Legendary'][b.r]}</div><h3>${esc(b.name)}</h3><p>${esc(b.desc)}</p><div class="key">${i + 1}</div>`, row);
        c.style.animationDelay = i * 0.08 + 's';
        c.onclick = () => { click(); take(b); };
      });
      const take = (b) => { R.boons.push(b); if (b.fx.length > 1) b.fx(G.mods, G); R.pendingBoons--; G.boonShown = false; G.recomputeMods(); Z.Audio.powerup(); UI.feed(`Boon: ${b.name}`); if (R.pendingBoons > 0) boonMenu(); else closeModal(); };
      modal.onkeydown = null;
      UI.menuKey = (e) => { const n = +e.key; if (n >= 1 && n <= 3) take(picks[n - 1]); };
    });
  }

  function treeMenu() {
    const R = G.run; if (!R) return;
    openModal('tree', box => {
      const draw = () => {
        box.innerHTML = '';
        header(box, `Skill Tree · Level ${R.tree.level}`, `${R.tree.points} point${R.tree.points === 1 ? '' : 's'} to spend · this tree resets when the raid ends`);
        const wrap = el('div', 'tree', null, box);
        for (const br of PR().BRANCHES) {
          const col = el('div', 'branch', `<h3 style="color:${br.color}">${br.name}</h3><small>${PR().branchSpent(R.tree, br.id)} spent</small>`, wrap);
          col.style.setProperty('--c', br.color);
          for (let tier = 1; tier <= 5; tier++) {
            const row = el('div', 'trow', null, col);
            for (const n of PR().NODES.filter(n => n.br === br.id && n.tier === tier).sort((a, b) => a.col - b.col)) {
              const r = R.tree.skills[n.id] || 0, can = PR().canBuy(R.tree, n);
              const d = el('div', `node ${r ? 'has' : ''} ${r >= n.ranks ? 'max' : ''} ${can ? 'can' : ''} ${n.capstone ? 'cap' : ''}`, `<b>${esc(n.name)}</b><span>${r}/${n.ranks}</span>`, row);
              d.title = `${n.name}\n${n.desc}\nCost ${PR().nodeCost(n)} point${PR().nodeCost(n) > 1 ? 's' : ''}${n.req.length ? '\nNeeds: ' + n.req.map(id => PR().byId[id].name).join(' or ') : ''}${n.tier === 5 ? '\nNeeds 8 points in this branch' : ''}`;
              d.onclick = () => { if (PR().buy(R.tree, n)) { Z.Audio.buy(); G.recomputeMods(); draw(); } else Z.Audio.deny(); };
            }
          }
        }
      };
      draw();
    });
  }

  function inventory() {
    openModal('inv', box => {
      const draw = () => {
        box.innerHTML = '';
        header(box, 'Backpack', `${G.carriedKg().toFixed(1)} of ${G.carryCap()} kg · left click an item for options, right click to use`);
        const cols = el('div', 'invcols', null, box);
        const left = el('div', 'pane', '<h4>BACKPACK</h4>', cols);
        left.appendChild(gridView(G.pack, { onClick: (it, e) => actions(e, itemActions(it, 'pack')), onQuick: (it) => { G.useItem(it); draw(); } }));
        const bx = el('div', 'pane', '<h4>LOCKBOX <small>kept even if you die</small></h4>', cols);
        bx.appendChild(gridView(G.box, { onClick: (it, e) => actions(e, itemActions(it, 'box')) }));
        el('h4', '', 'GUNS', bx);
        for (const w of G.guns) if (w) {
          const gr = el('div', 'gunrow', `<img src="${UI.gunIcon(w.base.id, w.att)}"><div><b>${esc(w.name)}${w.broken ? ' <span style="color:var(--red)">[BROKEN]</span>' : ''}</b><small>${w.def.label} · ${w.broken ? 'needs repair' : `${w.mag}/${Math.floor(w.reserve)}`} · ${Object.keys(w.att || {}).length} parts${w.insured ? ' · insured' : ''}${w.fir ? ' · ★' : ''}</small></div>`, bx);
          const mb = el('button', 'sm', 'Modify', gr);
          mb.title = 'Open interactive 3D Gunsmith Workbench (drag to orbit, scroll to zoom, fit attachments)';
          mb.onclick = () => { click(); benchMenu(); };
          if (w.broken) {
            const rb = el('button', 'sm', 'Repair', gr);
            rb.title = 'Repair with 1 Repair Kit, 1 Tool Kit, or 2 Scrap + 1 Gun Parts';
            rb.onclick = () => { if (G.repairGun(w, false)) draw(); };
          }
        }
        el('h4', '', 'HAND TOOL <small>V swings it, M changes it</small>', bx);
        const mrow = el('div', 'row', null, bx);
        for (const t of (Z.Guns.MELEE_TOOLS || [])) {
          const b = el('button', G.meleeTool === t.id ? 'sm on' : 'sm', esc(t.name), mrow);
          b.onclick = () => { G.meleeTool = t.id; click(); draw(); };
        }
        const cr = el('div', 'pane craft', `<h4>CRAFTING <small>${Z.Base.RECIPES.length} recipes</small></h4>`, cols);
        const have = G.have();
        const sortedRecs = Z.Base.RECIPES.slice().sort((a, b) => {
          const ao = G.canCraft ? (G.canCraft(a).ok ? 1 : 0) : (Object.keys(a.need).every(k => (have[k] || 0) >= a.need[k]) ? 1 : 0);
          const bo = G.canCraft ? (G.canCraft(b).ok ? 1 : 0) : (Object.keys(b.need).every(k => (have[k] || 0) >= b.need[k]) ? 1 : 0);
          return bo - ao;
        });
        for (const rc of sortedRecs) {
          const chk = G.canCraft ? G.canCraft(rc) : { ok: Object.keys(rc.need).every(k => (have[k] || 0) >= rc.need[k]), reason: '' };
          const hasMats = Object.keys(rc.need).every(k => (have[k] || 0) >= rc.need[k]);
          const r = el('div', 'recipe ' + (chk.ok ? 'ok' : ''), `<b>${esc(rc.name)}${chk.ok ? ' <span style="color:#6dff9b;font-size:11px">can make</span>' : hasMats && chk.reason ? ` <span style="color:#ffb648;font-size:11px">(${esc(chk.reason)})</span>` : ''}</b><small>${esc(rc.desc)}</small><em>${Object.entries(rc.need).map(([k, n]) => `<span class="${(have[k] || 0) >= n ? 'h' : ''}">${PR().ITEMS[k].name} ${have[k] || 0}/${n}</span>`).join(' · ')}</em>`, cr);
          r.onclick = () => { if (G.craft(rc)) draw(); };
        }
        el('h4', '', 'BUILDING', cr);
        el('p', 'sub', 'Press B to build: point where it goes, R turns it, Backspace takes it down for half of what it took, U makes it stronger.', cr);
      };
      const itemActions = (it, where) => {
        const d = PR().ITEMS[it.id], list = [];
        if (where === 'pack' && d.gun) list.push([it.broken ? 'Equip (BROKEN)' : 'Equip weapon', () => { G.useItem(it); draw(); }]);
        if (where === 'pack' && (d.food || d.drink || d.heal || d.bandage || d.splint)) list.push(['Use', () => { G.useItem(it); draw(); }]);
        if (where === 'pack') list.push(['Move to lockbox', () => { const n = G.box.place(it.id); if (n) { const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); G.pack.remove(it); } else G.msg('Lockbox is full'); draw(); }]);
        if (where === 'box') list.push(['Move to backpack', () => { const n = G.pack.place(it.id); if (n) { const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); G.box.remove(it); } draw(); }]);
        list.push(['Drop', () => { (where === 'pack' ? G.pack : G.box).remove(it); draw(); }]);
        return list;
      };
      draw();
    });
  }

  // gunsmith panel: used at a bench in a raid (parts from the backpack) and in the hideout (parts from the stash)
  let prev = null, prevRAF = 0;
  function ensurePreview(canvas) { if (!prev || prev.canvas !== canvas) { if (prev) prev.set(null); prev = new Preview(canvas); } let last = performance.now(); const loop = (t) => { prevRAF = requestAnimationFrame(loop); prev.render(Math.min(0.05, (t - last) / 1000)); last = t; }; cancelAnimationFrame(prevRAF); prevRAF = requestAnimationFrame(loop); return prev; }
  function stopPreview() { cancelAnimationFrame(prevRAF); prevRAF = 0; }
  function statBars(baseDef, def) {
    const rows = [
      ['Damage', d => d.dmg * (d.pellets || 1), 0, 300, 1], ['Fire rate', d => d.rpm, 0, 1200, 1], ['Range', d => d.range, 0, 150, 1],
      ['Recoil', d => d.recoil[0], 0, 6, -1], ['Hip spread', d => d.spread[0], 0, 0.08, -1], ['Aim spread', d => d.spread[1], 0, 0.02, -1],
      ['Aim speed', d => d.ads || 0.2, 0, 0.5, -1], ['Reload', d => d.reload, 0, 5, -1], ['Magazine', d => d.mag, 0, 120, 1],
    ];
    return '<div class="stats">' + rows.map(([n, f, lo, hi, dir]) => {
      const a = f(baseDef), b = f(def), ka = Math.min(1, (a - lo) / (hi - lo)), kb = Math.min(1, (b - lo) / (hi - lo));
      const better = (b - a) * dir > 1e-6, worse = (b - a) * dir < -1e-6;
      return `<div class="stat"><label>${n}</label><div class="sb"><i style="width:${Math.min(ka, kb) * 100}%"></i><b class="${better ? 'up' : worse ? 'dn' : ''}" style="left:${Math.min(ka, kb) * 100}%;width:${Math.abs(kb - ka) * 100}%"></b></div><span class="${better ? 'up' : worse ? 'dn' : ''}">${b < 5 ? (+b.toFixed(b < 0.1 ? 3 : 2)) : Math.round(b)}</span></div>`;
    }).join('') + '</div>';
  }
  // src: { guns: [{name, base, def, att, setLabel}], parts(): [{it, a}], fit(gunIdx, it), strip(gunIdx, slot), after() }
  function gunsmith(box, src) {
    let gi = 0;
    const draw = () => {
      box.querySelector('.gs') && box.querySelector('.gs').remove();
      const gs = el('div', 'gs', null, box);
      const guns = src.guns();
      if (!guns.length) { el('p', 'sub', 'No guns to work on. Equip or carry one first.', gs); return; }
      gi = Math.min(gi, guns.length - 1);
      const g = guns[gi];
      const tabs = el('div', 'gtabs', null, gs);
      guns.forEach((x, i) => { const t = el('button', i === gi ? 'on' : '', esc(x.name), tabs); t.onclick = () => { gi = i; click(); draw(); }; });
      const body = el('div', 'gbody', null, gs);
      const left = el('div', 'gview', null, body);
      const cv = el('canvas', 'gcv', null, left);
      el('div', 'gtitle', `<b>${esc(g.name)}</b><span>${g.base.label} · ${g.def.mode}${g.def.suppressed ? ' · suppressed' : ''}</span>`, left);
      left.insertAdjacentHTML('beforeend', statBars(g.base, g.def));
      const pv = ensurePreview(cv);
      const mesh = Z.Guns.build(g.def, g.tier || 0).group; mesh.rotation.y = Math.PI / 2;
      pv.set(mesh, 0.75);
      const right = el('div', 'gslots', null, body);
      const parts = src.parts();
      for (const sl of Z.Attach.SLOTS) {
        const cur = g.att[sl.id];
        const fits = parts.filter(p => p.a.slot === sl.id && Z.Attach.fits(p.a, g.base));
        const row = el('div', 'slot' + (cur ? ' has' : ''), `<label>${sl.name}</label><div class="cur">${cur ? esc(Z.Attach.byId[cur].name) : '<i>empty</i>'}</div>`, right);
        if (cur) { const x = el('button', 'sm', 'Remove', row); x.onclick = () => { click(); src.strip(gi, sl.id); draw(); }; row.title = Z.Attach.byId[cur].desc; }
        const opts = el('div', 'opts', null, row);
        if (!fits.length) el('small', 'none', 'No parts found for this slot', opts);
        for (const p of fits) { const o = el('button', 'part r' + p.a.rare, `${esc(p.a.name)}${p.it.fir ? ' ★' : ''}`, opts); o.title = p.a.desc; o.onclick = () => { click(); src.fit(gi, p.it); draw(); }; }
      }
      src.after && src.after();
    };
    draw();
  }
  function benchMenu(back) {
    openModal('bench', box => {
      header(box, 'Gunsmith Bench', 'Fit parts from your backpack. Parts you take off go back into the backpack.'); if (typeof back === 'function') { const b = el('button', 'sm', 'Back to your things', box); b.style.marginBottom = '10px'; b.onclick = () => { click(); back(); }; }
      gunsmith(box, {
        guns: () => G.guns.filter(Boolean).map(w => ({ name: w.name, base: w.base, def: w.def, att: w.att, tier: w.tier, w })),
        parts: () => G.pack.items.filter(it => PR().ITEMS[it.id].att).map(it => ({ it, a: Z.Attach.byId[PR().ITEMS[it.id].att] })),
        fit: (i, it) => G.fitFromPack(G.guns.filter(Boolean)[i], it),
        strip: (i, slot) => G.stripToPack(G.guns.filter(Boolean)[i], slot),
      });
    });
  }

  // Survival Storage Chest Modal (Backpack <-> Base Storage Chest)
  function stationMenu(st) {
    if (!st || !st.def) return;
    const stId = st.def.id;
    const names = { fire: 'Campfire Cooking & Boiling', forge: 'Smelting Forge & Anvil', chem: 'Field Chemistry Station' };
    const subs = {
      fire: 'Cook hunted Raw Meat into high-HP Campfire Stew or boil Murky River Water into clean Water.',
      forge: 'Smelt Scrap & Stone into Forged Iron Ingots and bulk Steel Nails.',
      chem: 'Synthesize Smokeless Gunpowder, Bulk Ammo, Military Serum, Antibiotics & Bio-Fuel.',
    };
    openModal('inv', box => {
      const draw = () => {
        box.innerHTML = '';
        header(box, names[stId] || st.def.name, subs[stId] || 'Station Crafting');
        const have = G.have();
        const pane = el('div', 'pane craft', `<h4>${esc((names[stId] || 'STATION').toUpperCase())} RECIPES</h4>`, box);
        const list = Z.Base.RECIPES.filter(r => r.station === stId || (stId === 'chem' && r.id === 'antib') || (stId === 'forge' && (r.id === 'nails' || r.id === 'scrapstone')) || (stId === 'fire' && r.id === 'water'));
        for (const rc of list) {
          const chk = G.canCraft ? G.canCraft(rc) : { ok: Object.keys(rc.need).every(k => (have[k] || 0) >= rc.need[k]), reason: '' };
          const r = el('div', 'recipe ' + (chk.ok ? 'ok' : ''), `<b>${esc(rc.name)}${chk.ok ? ' <span style="color:#6dff9b;font-size:11px">can make</span>' : ''}</b><small>${esc(rc.desc)}</small><em>${Object.entries(rc.need).map(([k, n]) => `<span class="${(have[k] || 0) >= n ? 'h' : ''}">${PR().ITEMS[k].name} ${have[k] || 0}/${n}</span>`).join(' · ')}</em>`, pane);
          r.onclick = () => { if (G.craft(rc)) draw(); };
        }
      };
      draw();
    });
  }

  function chestMenu(st) {
    if (!st || !st.grid) return;
    const label = st.title || 'Base Storage Chest';
    openModal('inv', box => {
      const draw = () => {
        box.innerHTML = '';
        header(box, label, 'Left-click or right-click items to transfer between your Backpack and Container');
        const cols = el('div', 'invcols', null, box);
        const L = el('div', 'pane', `<h4>BACKPACK <small>${G.carriedKg().toFixed(1)} / ${G.carryCap()} kg</small></h4>`, cols);
        const move = (it, from, to, msg) => {
          const n = to.place(it.id);
          if (n) { const keep = { x: n.x, y: n.y, rot: n.rot, uid: n.uid }; Object.assign(n, it, keep); from.remove(it); Z.Audio && Z.Audio.pickup && Z.Audio.pickup(); draw(); }
          else { G.msg(msg); Z.Audio && Z.Audio.deny && Z.Audio.deny(); }
        };
        L.appendChild(gridView(G.pack, { onClick: (it) => move(it, G.pack, st.grid, 'Container is full'), onQuick: (it) => move(it, G.pack, st.grid, 'Container is full') }));
        const R = el('div', 'pane', `<h4>${esc(label.toUpperCase())} <small>${st.grid.items.length} items</small></h4>`, cols);
        R.appendChild(gridView(st.grid, { onClick: (it) => move(it, st.grid, G.pack, 'Backpack is full'), onQuick: (it) => move(it, st.grid, G.pack, 'Backpack is full') }));
      };
      draw();
    });
  }

  // Daytime-Only Trader Outpost Modal (Outbreak Quests, Bounties, Shop, Gun Repair & Selling!)
  function traderMenu() {
    openModal('inv', box => {
      const draw = () => {
        box.innerHTML = '';
        header(box, `Trader Outpost · ${G.timeClock24 ? G.timeClock24() : '06:30'}`, `Credits: ${(G.credits || 0).toLocaleString()} Cr · Open daily 06:00–22:00 (shuttered at night)`);
        const cols = el('div', 'invcols', null, box);

        // Col 1: Outbreak Story Quests & Repeatable Bounties
        const qCol = el('div', 'pane craft', `<h4>OUTBREAK QUESTS &amp; BOUNTIES</h4>`, cols);
        const qs = G.quests || { active: [], board: [] };
        for (const q of qs.active) {
          const row = el('div', 'recipe ' + (q.done ? 'ok' : ''), `<b>${q.story ? '★ ' : ''}${esc(q.title)}</b><small>${esc(q.desc)}</small><em><span class="${q.done ? 'h' : ''}">${q.prog}/${q.need}</span> · +${q.reward} Cr</em>`, qCol);
          if (q.done) {
            const btn = el('button', 'sm', `Claim +${q.reward} Cr`, row);
            btn.style.marginTop = '4px';
            btn.onclick = (e) => { e.stopPropagation(); click(); if (G.claimQuest(q)) draw(); };
          }
        }
        el('h4', '', 'AVAILABLE BOUNTIES', qCol);
        for (const b of qs.board) {
          const row = el('div', 'recipe ok', `<b>${esc(b.title)}</b><small>${esc(b.desc)}</small><em>Reward: +${b.reward} Cr · +${b.xp} XP</em>`, qCol);
          row.onclick = () => { click(); if (G.acceptBounty(b)) draw(); };
        }

        // Col 2: Trader Supplies, Ammo & Weapon Repair Counter
        const sCol = el('div', 'pane craft', `<h4>TRADER STOCK <small>${(G.credits || 0).toLocaleString()} Cr</small></h4>`, cols);
        const brokenGuns = G.guns.filter(w => w && w.broken);
        if (brokenGuns.length) {
          el('h4', '', 'REPAIR BROKEN WEAPONS', sCol);
          for (const w of brokenGuns) {
            const can = (G.credits || 0) >= 120;
            const r = el('div', 'recipe ' + (can ? 'ok' : ''), `<b>Repair ${esc(w.name)}</b><small>Restores broken scavenged firearm</small><em>120 Cr</em>`, sCol);
            r.onclick = () => { if (G.repairGun(w, true)) draw(); };
          }
        }
        for (const o of (G.traderStock || [])) {
          const can = (G.credits || 0) >= o.price;
          const r = el('div', 'recipe ' + (can ? 'ok' : ''), `<b>${esc(o.name)}</b><small>${esc(o.desc)}</small><em><span class="${can ? 'h' : ''}">${o.price} Cr</span></em>`, sCol);
          r.onclick = () => { if (G.buyTrader(o)) draw(); };
        }

        // Col 3: Sell Loot From Backpack for Credits
        const bCol = el('div', 'pane', `<h4>SELL FROM BACKPACK <small>click item to sell for Credits</small></h4>`, cols);
        bCol.appendChild(gridView(G.pack, { onClick: (it) => { if (G.sellTrader(it)) draw(); }, onQuick: (it) => { if (G.sellTrader(it)) draw(); } }));
      };
      draw();
    });
  }

  function overMenu() {
    const s = G.lastSummary;
    stopPreview();
    hud.style.display = 'none';
    openModal('over', box => {
      el('div', 'ov-head ' + (s.extracted ? 'ok' : 'bad'), `<h1>${s.extracted ? 'EXTRACTED' : s.how === 'mia' ? 'MISSING IN ACTION' : 'KILLED IN ACTION'}</h1><p>${esc(s.region)} · ${s.extracted ? 'via ' + esc(s.how) : esc(s.how === 'mia' ? 'the zone closed' : s.how)}</p>`, box);
      el('div', 'ov-stats', [['Time', fmtT(s.time)], ['Kills', s.kills], ['Headshots', s.heads], ['Level', s.level], ['Points earned', Math.round(s.earned).toLocaleString()], ['Defences built', s.built], ['Hulks', s.bosses], ['Scrap', '+' + s.scrap]].map(([k, v]) => `<div><label>${k}</label><b>${v}</b></div>`).join(''), box);
      const cols = el('div', 'ov-cols', null, box);
      el('div', 'pane', `<h4>BROUGHT HOME</h4><p>${s.kept.length ? s.kept.map(esc).join(', ') : 'Nothing'}</p>`, cols);
      el('div', 'pane', `<h4>LOST</h4><p>${s.lost.length ? s.lost.map(esc).join(', ') : 'Nothing'}</p>${s.returned.length ? `<h4>INSURED</h4><p>${s.returned.map(esc).join(', ')} will come back to your stash.</p>` : ''}`, cols);
      if (s.contracts) el('div', 'pane', `<h4>CONTRACTS DONE</h4><p>${s.contracts.map(esc).join(', ')}</p>`, cols);
      const b = el('button', 'big primary', 'Back to the Hideout', box);
      b.onclick = () => { click(); closeModal(true); G.run = null; G.state = 'title'; G.newWorld((Math.random() * 1e9) | 0, true); openHub('deploy'); };
    });
  }

  // The infection won: you watched yourself get up again, and this game is over. The save from before the last five minutes is still there
  function turnedMenu() {
    stopPreview(); hud.style.display = 'none'; const s = G.turned || {}, slot = G.activeSaveSlot || 0, R = G.run;
    openModal('over', box => { G.state = 'menu'; el('div', 'ov-head bad', `<h1>YOU TURNED</h1><p>The infection took you on day ${s.day || 1}. Somebody will meet you out there one day, and it will not be you</p>`, box);
      el('div', 'ov-stats', [['Days', s.day || 1], ['Time', fmtT(s.time || 0)], ['Kills', s.kills || 0], ['Built', Z.Base ? Z.Base.list.length : 0]].map(([k, v]) => `<div><label>${k}</label><b>${v}</b></div>`).join(''), box); el('p', 'sub', 'About half of the infected carry it. It gets in once the same one has hit you more than three times, so break away in time, and keep a poultice or antibiotics on you.', box);
      const col = el('div', 'col', null, box); col.style.marginTop = '14px'; const has = !!PR().listSurvivalSaves()[slot], go = (f) => () => { click(); closeModal(true); G.exitSurvivalToMenu(false); f && f(); };
      if (has) el('button', 'big primary', 'Go back to your last save', col).onclick = go(() => loadSurvivalSave(slot)); el('button', 'big' + (has ? '' : ' primary'), 'Front page', col).onclick = go(); void R;
    });
  }

  // ---------------------------------------------------------------- settings
  function settingsPanel(box) {
    const s = sv().settings;
    const row = (label, html) => el('div', 'srow', `<label>${label}</label>${html}`, box);
    const rng = (key, min, max, step, label, fmt) => {
      const r = row(label, `<input type="range" min="${min}" max="${max}" step="${step}" value="${s[key]}"><span>${fmt(s[key])}</span>`);
      const i = $('input', r); i.oninput = () => { s[key] = +i.value; $('span', r).textContent = fmt(s[key]); apply(); };
    };
    const apply = () => { Z.Audio.setVolume(s.vol, s.music); PR().save(); if (G.camera && G.state !== 'title') G.camera.fov = s.fov; };
    rng('sens', 0.2, 3, 0.05, 'Mouse sensitivity', v => v.toFixed(2));
    rng('fov', 60, 105, 1, 'Field of view', v => v + '°');
    rng('vol', 0, 1, 0.05, 'Master volume', v => Math.round(v * 100) + '%');
    rng('music', 0, 1, 0.05, 'Music', v => Math.round(v * 100) + '%');
    const q = row('Graphics', `<select>${['auto', 'low', 'medium', 'high'].map(x => `<option ${s.quality === x ? 'selected' : ''}>${x}</option>`).join('')}</select><small>Takes effect after a reload</small>`);
    $('select', q).onchange = (e) => { s.quality = e.target.value; apply(); };
    const inv = row('Invert mouse', `<input type="checkbox" ${s.invert ? 'checked' : ''}>`);
    $('input', inv).onchange = (e) => { s.invert = e.target.checked; apply(); };
    if (G.state === 'title') {
      const rst = row('Profile Save', `<button class="sm danger">Reset Save &amp; Fresh Starter Kit</button>`);
      $('button', rst).onclick = () => {
        click();
        PR().reset();
        starterKit();
        drawHub();
        UI.toast('Profile reset with fresh starter kit (Tallow 9, Vesper 9, Halberd A3 CQB).');
      };
    }
  }

  // ---------------------------------------------------------------- the hideout hub
  let hub = null, hubTab = 'front', zoneSeed = 0, zoneTheme = null;
  // Everything that belongs to Arcade sits behind its own door; the front page stays short.
  const TABS = [['deploy', 'Raid'], ['loadout', 'Stash & loadout'], ['gunsmith', 'Gunsmith'], ['traders', 'Traders'], ['board', 'Swap board'], ['contracts', 'Contracts'], ['hideout', 'Hideout']];
  const PAGES = { survival: 'Survival', character: 'Your character', records: 'Records', settings: 'Settings', controls: 'Controls' };
  function openHub(tab) {
    if (tab) hubTab = tab;
    if (!hub) { hub = el('div', '', null, document.body); hub.id = 'hub'; }
    hub.style.display = 'flex'; hud.style.display = 'none'; const qb = $('#quickbar'); if (qb) qb.style.display = 'none';
    starterKit();
    Z.Hub.claimInsurance();
    drawHub();
  }
  UI.openHub = openHub;
  // a first-time player gets a small kit so the stash, rig and gunsmith have something in them
  function starterKit() {
    const s = sv(); if (s.seeded) return; s.seeded = 1;
    const Hb = Z.Hub;
    const pistol = Hb.toStash({ id: 'g:tallow-9' }); if (pistol) Hb.equipGun(pistol);
    const smg = Hb.toStash({ id: 'g:vesper-9' }); if (smg) Hb.equipGun(smg);
    Hb.toStash({ id: 'g:halberd-a3-cqb' });
    for (const id of ['a_pin', 'a_hush', 'a_vgrip', 'a_ext', 'bandage', 'bandage', 'water', 'cans']) Hb.toStash({ id });
    s.scrap += 450; PR().save();
    Hb.news('You start with a pistol, a submachine gun, a rifle and some parts. Put them together at the Gunsmith, then go in.');
  }
  function drawHub() {
    stopPreview();
    const s = sv();
    hub.innerHTML = '';
    const arcade = TABS.some(t => t[0] === hubTab);
    if (arcade || hubTab === 'survival') { const id = arcade ? 'arcade' : 'survival'; if (G.getMode().id !== id) G.setMode({ id }); }
    hub.classList.toggle('front', hubTab === 'front');
    if (hubTab === 'front') return tFront(el('div', 'hub-body front', null, hub));
    const go = (id) => { click(); hubTab = id; drawHub(); };
    const top = el('div', 'hub-top', null, hub);
    const back = el('button', 'hub-back', 'Back', top); back.title = 'Esc'; back.onclick = () => go('front');
    el('div', 'logo', arcade ? 'ARCADE' : esc(PAGES[hubTab].toUpperCase()), top);
    const nav = el('div', 'hub-nav', null, top);
    if (arcade) {
      for (const [id, name] of TABS) { const b = el('button', id === hubTab ? 'on' : '', name, nav); b.onclick = () => go(id); }
      el('div', 'hub-wallet', `<span>SCRAP</span><b>${s.scrap.toLocaleString()}</b>`, top);
    }
    const body = el('div', 'hub-body ' + (hubTab === 'deploy' ? 'raid' : hubTab), null, hub);
    ({ deploy: tDeploy, survival: tSurvival, loadout: tLoadout, gunsmith: tGunsmith, traders: tTraders, board: tBoard, contracts: tContracts, character: tCharacter, hideout: tHideout, records: tRecords,
      controls: (b) => el('div', 'controls', CONTROLS, b),
      settings: (b) => { const fb = el('button', 'big', 'All graphics, sound and key settings', b); fb.style.marginBottom = '12px'; fb.onclick = () => { click(); if (Z.Settings) Z.Settings.toggle(true); }; settingsPanel(b); } })[hubTab](body);
    if (arcade) { const news = el('div', 'hub-news', null, hub); news.innerHTML = Z.Hub.newsList.slice(0, 3).map(n => `<span>${esc(n.t)}</span>`).join('') || '<span>Find parts, take contracts, and come home alive.</span>'; }
  }
  // The first thing anyone sees: the place itself, the name, and a short list of doors.
  function tFront(b) {
    const col = el('div', 'fcol', null, b);
    el('div', 'logo', 'THE SURVIVORS', col);
    const list = el('div', 'flist', null, col);
    const item = (name, sub, fn, cls) => { const x = el('button', 'fitem' + (cls ? ' ' + cls : ''), `<b>${name}</b>${sub ? `<small>${sub}</small>` : ''}`, list); x.onclick = () => { click(); fn(); }; return x; };
    const page = (id) => () => { hubTab = id; drawHub(); };
    const last = PR().latestSurvivalSlot ? PR().latestSurvivalSlot() : null;
    if (last) item('Continue', `Day ${last.data.day} in ${esc(last.data.regionName)}, ${last.data.clock || '06:30'}`, () => loadSurvivalSave(last.slot), 'lead');
    item('Survival', last ? 'Start again somewhere new, or load a save' : 'Alone in what is left of the world. Start here', page('survival'), last ? '' : 'lead');
    item('Arcade', 'Only you and the dead. Get in, get rich, get out', page('deploy'));
    item('Your character', '', page('character'), 'low'); item('Records', '', page('records'), 'low'); item('Settings', '', page('settings'), 'low'); item('Controls', '', page('controls'), 'low');
    if (location.protocol === 'app:') item('Quit', '', () => window.close(), 'low');
    const first = $('.fitem', list); if (first) first.focus({ preventScroll: true });
  }
  // Up and down walk the front page, and Esc steps back to it from any other page.
  addEventListener('keydown', (e) => {
    if (!hub || hub.style.display === 'none' || modalName || G.state !== 'title' || (Z.Settings && Z.Settings.open)) return;
    if (e.code === 'Escape' && hubTab !== 'front') { e.preventDefault(); hubTab = 'front'; drawHub(); return; }
    if (hubTab !== 'front' || (e.code !== 'ArrowDown' && e.code !== 'ArrowUp')) return;
    const L = [...hub.querySelectorAll('.fitem')], at = L.indexOf(document.activeElement); e.preventDefault();
    L[(at + (e.code === 'ArrowDown' ? 1 : L.length - 1) + (at < 0 && e.code === 'ArrowUp' ? 1 : 0)) % L.length].focus();
  });
  function zoneHead(L) {
    if (!zoneSeed) { zoneSeed = (Math.random() * 1e9) | 0; zoneTheme = Z.World.makeTheme(zoneSeed); }
    const t = zoneTheme.startTod, when = t < 0.2 || t > 0.85 ? 'at night' : t < 0.32 ? 'at dawn' : t < 0.68 ? 'by day' : 'at dusk', surv = G.getMode().ruleset === 'survival';
    el('div', 'zone', `<small>WHERE</small><h1>${esc(zoneTheme.name)}</h1><p>${zoneTheme.hasCity ? (zoneTheme.townAt ? 'City blocks, small towns and open country.' : 'City blocks and open country.') : zoneTheme.townAt ? 'Small towns and open country.' : 'Open country.'} You arrive ${surv ? 'at dawn' : when}, ${esc(zoneTheme.weather)}.</p>`, L);
    const rr = el('button', 'sm', 'Somewhere else', L); rr.onclick = () => { click(); zoneSeed = 0; drawHub(); };
  }
  function tSurvival(b) {
    const z = el('div', 'deploy', null, b), L = el('div', 'dz', null, z), m = G.getMode();
    zoneHead(L);
    modePanel(L);
    el('div', 'rules', `<h4>HOW IT WORKS</h4><ul>
      <li><b>You land at dawn</b> with a pistol, a little food, and a question to answer: what started it?</li>
      <li><b>Everything is found or made.</b> Most guns out there are broken or nearly empty. Tab shows what you carry and what you can make of it.</li>
      <li><b>A home to hold.</b> Cut and dig with V, build with B, mend cars with F. Plant a flag, and people who trust you can live there.</li>
      <li><b>Nights get worse.</b> ${m.bloodEvery === 1 ? 'The Blood Moon rises every night.' : `The Blood Moon rises every ${m.bloodEvery} nights.`}</li></ul>`, L);
    const R = el('div', 'dr', null, z), saves = PR().listSurvivalSaves ? PR().listSurvivalSaves() : [null, null, null], full = saves.every(Boolean);
    const go = el('button', 'big primary', 'Start new survival', R), ask = el('div', 'full', null, R);
    // three saves and no more: with all of them in use, you choose what goes
    go.onclick = () => { click(); if (!full) return deploy(false); ask.innerHTML = '<h4>ALL THREE SAVES ARE IN USE</h4><p class="sub">Choose the one this new game may replace.</p>'; saves.forEach((d, i) => { const x = el('button', 'sm danger', `Replace save ${i + 1}: day ${d.day}, ${esc(d.regionName)}`, ask); x.onclick = () => { click(); deploy(false, i); }; }); };
    el('h4', '', 'SAVES', R);
    saves.forEach((d, i) => {
      const row = el('div', 'save' + (d ? '' : ' none'), d ? `<div><b>Day ${d.day}, ${esc(d.regionName)}</b><small>${d.clock || '06:30'} · ${d.credits || 0} credits · ${(d.structures || []).length} built · ${fmtSavedAt(d.savedAt)}</small></div>` : '<div><small>Empty</small></div>', R);
      if (!d) return;
      const lb = el('button', 'sm on', 'Load', row); lb.onclick = () => { click(); loadSurvivalSave(i); };
      const db = el('button', 'sm danger', 'Delete', row); db.onclick = () => { click(); if (confirm(`Delete save ${i + 1}, day ${d.day} in ${d.regionName}?`)) { PR().deleteSurvivalSlot(i); drawHub(); } };
    });
    el('p', 'sub', 'The game saves itself as you play. Click the game to look around, and press Esc to pause.', R);
  }
  function tDeploy(b) {
    const s = sv(), lo = s.loadout;
    const z = el('div', 'deploy', null, b);
    const L = el('div', 'dz', null, z);
    zoneHead(L);
    modePanel(L);
    el('div', 'rules', `<h4>HOW IT WORKS</h4><ul>
      <li><b>Only you and the dead.</b> No other people. Zombies come for you, and so do infected animals.</li>
      <li><b>Points buy everything:</b> guns chalked on the walls, 8 perk machines, caches, the forge and power-ups.</li>
      <li><b>Three ways out:</b> the radio pickup, the toll gate (2000 points) and the storm drain (20 kg at most).</li>
      <li><b>What you carry out is yours.</b> Die, and it stays there.</li></ul>`, L);
    const R = el('div', 'dr', null, z);
    el('h4', '', 'YOUR KIT', R);
    const kit = el('div', 'kit', null, R);
    const gunCard = (it, label) => { const c = el('div', 'kc', `<small>${label}</small>`, kit); if (it) { c.insertAdjacentHTML('beforeend', `<img src="${UI.gunIcon(PR().ITEMS[it.id].gun, it.att)}"><b>${esc(PR().ITEMS[it.id].name)}</b><span>${Object.keys(it.att || {}).length} parts${it.insured ? ' · insured' : ''}</span>`); } else c.insertAdjacentHTML('beforeend', '<i>empty</i>'); };
    gunCard(lo.primary, 'PRIMARY'); gunCard(lo.side, 'SIDEARM');
    el('p', 'sub', `Backpack: ${lo.pack.length} items · Lockbox: ${lo.box.length} items${!lo.primary && !lo.side ? ' · You will get a basic pistol' : ''}`, R);
    const go = el('button', 'big primary', 'Start the raid', R);
    go.onclick = () => { click(); deploy(false); };

    const scav = el('button', 'big', Z.Hub.scavReady() ? 'Go in with nothing (free random kit, nothing at risk)' : `Go in with nothing · ready in ${fmtT((s.scavAt - Date.now()) / 1000)}`, R);
    if (!Z.Hub.scavReady()) scav.classList.add('off');
    scav.onclick = () => { if (!Z.Hub.scavReady()) return Z.Audio.deny(); click(); Z.Hub.useScav(); deploy(true); };
    el('p', 'sub', 'Click the game to look around, and press Esc to pause.', R);
  }
  function modePanel(parent) {
    const m = G.getMode(), box = el('div', 'modes', '<h4>HOW HARD</h4>', parent);
    if (m.id === 'survival') {
      const brow = el('div', 'mrow', null, box);
      brow.style.marginBottom = '6px'; el('span', 'mlab', 'Blood Moon', brow);
      for (const n of [7, 3, 2, 1]) {
        const b = el('button', 'sm' + (m.bloodEvery === n ? ' on' : ''), n === 1 ? 'Every night' : `Every ${n} nights`, brow);
        b.onclick = () => { click(); G.setMode({ id: 'survival', density: m.density, escalation: m.escalation, bloodEvery: n }); drawHub(); };
      }
    } else if (G.ARCADE_PRESETS) {
      const prow = el('div', 'mrow', null, box);
      prow.style.marginBottom = '6px';
      for (const pid of Object.keys(G.ARCADE_PRESETS)) {
        const pr = G.ARCADE_PRESETS[pid];
        const b = el('button', 'sm' + (m.preset === pid ? ' on' : ''), pr.name, prow);
        b.onclick = () => { click(); G.setMode({ id: 'arcade', preset: pid, density: pr.density, escalation: pr.escalation, bloodEvery: pr.bloodEvery }); drawHub(); };
      }
    }
    const slider = (key, label, hint) => {
      const w = el('label', 'msl', `<span>${label}</span>`, box);
      const r = el('input', '', null, w); r.type = 'range'; r.min = 0.25; r.max = 2; r.step = 0.05; r.value = m[key];
      const v = el('em', '', '', w); const show = () => { v.textContent = Math.round(r.value * 100) + '%'; }; show();
      r.oninput = show; r.onchange = () => { const cur = G.getMode(); G.setMode({ id: cur.id, preset: cur.preset, density: cur.density, escalation: cur.escalation, bloodEvery: cur.bloodEvery, [key]: +r.value }); drawHub(); };
      w.title = hint;
    };
    slider('density', 'How many dead', 'How many dead are about at once');
    slider('escalation', 'How fast it gets worse', 'How fast the world gets harder');
    el('p', 'mdesc', m.id === 'survival' ? `You learn ${Math.round(m.reward * 100)}% as fast` : `Points and XP: ${Math.round(m.reward * 100)}%`, box);
  }
  function deploy(scav, saveSlot) {
    hub.style.display = 'none'; stopPreview();
    UI.loading('Getting there', 0.5); $('#loading').classList.remove('gone');
    setTimeout(() => {
      Z.playerLook = sv().look; G.rebuildBody && G.rebuildBody();
      Z.Guns.warm(); if (Z.Warm && typeof process === 'undefined') Z.Warm.step(2500);
      G.startRun(saveSlot == null ? { seed: zoneSeed, scav } : { seed: zoneSeed, scav, saveSlot });
      zoneSeed = 0;
      G.warmUp && G.warmUp();
      hud.style.display = 'block';
      UI.loading('Ready', 1);
      G.lock();
    }, 60);
  }
  function loadSurvivalSave(slotIdx) {
    hub.style.display = 'none'; stopPreview();
    UI.loading('Back to where you were', 0.5); $('#loading').classList.remove('gone');
    setTimeout(() => {
      Z.playerLook = sv().look; G.rebuildBody && G.rebuildBody();
      Z.Guns.warm(); if (Z.Warm && typeof process === 'undefined') Z.Warm.step(2500);
      const ok = G.loadSurvival(slotIdx);
      if (!ok) {
        UI.loading('Ready', 1);
        openHub('survival');
        UI.toast('That save could not be opened. Nothing in it was changed.');
        return;
      }
      G.warmUp && G.warmUp();
      hud.style.display = 'block';
      UI.loading('Ready', 1);
      G.lock();
    }, 60);
  }
  function tLoadout(b) {
    const s = sv(), lo = s.loadout, Hb = Z.Hub;
    const cols = el('div', 'lcols', null, b);
    const st = el('div', 'pane', null, cols);
    const sg = Hb.stashGrid();
    el('h4', '', `STASH <small>${sg.items.length} items · worth ${sg.value().toLocaleString()} · click for options, right click to quick-move</small>`, st);
    st.appendChild(gridView(sg, { onClick: (it, e) => actions(e, stashActions(it)), onQuick: (it) => { const d = PR().ITEMS[it.id]; if (d.gun) Hb.equipGun(it); else if (!Hb.moveTo(it, 'stash', 'pack')) Hb.news('Backpack is full'); save(); } }));
    const rig = el('div', 'pane rig', '<h4>RIG</h4>', cols);
    for (const [slot, label] of [['primary', 'PRIMARY'], ['side', 'SIDEARM']]) {
      const it = lo[slot], c = el('div', 'kc wide', `<small>${label}</small>`, rig);
      if (it) { c.insertAdjacentHTML('beforeend', `<img src="${UI.gunIcon(PR().ITEMS[it.id].gun, it.att)}"><b>${esc(PR().ITEMS[it.id].name)}</b><span>${Object.values(it.att || {}).map(id => PR().ITEMS[id].name).join(', ') || 'no parts'}${it.insured ? ' · insured' : ''}</span>`); c.onclick = (e) => actions(e, [['Unequip', () => { Hb.unequip(slot); save(); }], ['Open in gunsmith', () => { hubTab = 'gunsmith'; drawHub(); }], [it.insured ? 'Insured' : `Insure (${Hb.insureCost(it)} scrap)`, () => { if (!Hb.insure(it)) Z.Audio.deny(); save(); }, it.insured]]); }
      else c.insertAdjacentHTML('beforeend', '<i>empty: pick a gun in the stash</i>');
    }
    el('h4', '', `BACKPACK <small>goes into the raid, lost if you die</small>`, rig);
    rig.appendChild(gridView(Hb.packGrid(), { onClick: (it, e) => actions(e, [['Move to stash', () => { Hb.moveTo(it, 'pack', 'stash') || Hb.news('Stash is full'); save(); }], ['Move to lockbox', () => { Hb.moveTo(it, 'pack', 'box') || Hb.news('Lockbox is full'); save(); }]]), onQuick: (it) => { Hb.moveTo(it, 'pack', 'stash'); save(); } }));
    el('h4', '', `LOCKBOX <small>2×2 · always comes home</small>`, rig);
    rig.appendChild(gridView(Hb.boxGrid(), { onClick: (it, e) => actions(e, [['Move to stash', () => { Hb.moveTo(it, 'box', 'stash') || Hb.news('Stash is full'); save(); }]]), onQuick: (it) => { Hb.moveTo(it, 'box', 'stash'); save(); } }));
    function stashActions(it) {
      const d = PR().ITEMS[it.id], list = [];
      if (d.gun) { list.push(['Equip', () => { Hb.equipGun(it); save(); }]); list.push([it.insured ? 'Insured' : `Insure (${Hb.insureCost(it)} scrap)`, () => { if (!Hb.insure(it)) Z.Audio.deny(); save(); }, it.insured]); }
      else { list.push(['Move to backpack', () => { Hb.moveTo(it, 'stash', 'pack') || Hb.news('Backpack is full'); save(); }]); list.push(['Move to lockbox', () => { Hb.moveTo(it, 'stash', 'box') || Hb.news('Lockbox is full'); save(); }]); }
      list.push([`Sell (${Hb.sellPrice(it)} scrap)`, () => { s.stash.splice(s.stash.indexOf(it), 1); s.scrap += Hb.sellPrice(it); Z.Audio.buy(); save(); }]);
      return list;
    }
  }
  const save = () => { PR().save(); drawHub(); };
  function tGunsmith(b) {
    const s = sv(), Hb = Z.Hub;
    el('h2', '', 'Gunsmith', b);
    el('p', 'sub', 'Fit attachments from your stash to the guns on your rig or in the stash. Parts are only found in raids, bought from Tin, or earned from contracts.', b);
    const gunItems = () => [s.loadout.primary, s.loadout.side].filter(Boolean).concat(s.stash.filter(it => PR().ITEMS[it.id].gun));
    gunsmith(b, {
      guns: () => gunItems().map(it => { const w = Hb.defOf(it); return { name: PR().ITEMS[it.id].name + (it === s.loadout.primary || it === s.loadout.side ? ' (rig)' : ''), base: w.base, def: w.def, att: it.att || {}, tier: it.tier || 0, it }; }),
      parts: () => s.stash.filter(it => PR().ITEMS[it.id].att).map(it => ({ it, a: Z.Attach.byId[PR().ITEMS[it.id].att] })),
      fit: (i, part) => { Hb.fitItem(gunItems()[i], part); PR().save(); $('.hub-wallet b').textContent = s.scrap.toLocaleString(); },
      strip: (i, slot) => { Hb.stripItem(gunItems()[i], slot); PR().save(); },
    });
  }
  function tTraders(b) {
    const s = sv(), Hb = Z.Hub;
    const row = el('div', 'traders', null, b);
    for (const t of Hb.TRADERS) {
      const L = Hb.repLevel(t.id), rep = (s.rep || {})[t.id] || 0, next = Hb.REP_LEVELS[L] || null;
      const c = el('div', 'trader', `<div class="tt" style="--c:${t.color}"><div class="por">${t.name.split(' ').map(x => x[0]).join('')}</div><div><h3>${t.name}</h3><small>${t.role} · Level ${L}${next ? ` · ${rep}/${next} rep` : ' · max'}</small><p>${t.blurb}</p></div></div>`, row);
      const list = el('div', 'stock', null, c);
      for (const o of Hb.stock(t.id)) {
        const d = PR().ITEMS[o.id]; if (!d) continue;
        const r = el('div', 'offer r' + (d.tier || 0), `${d.gun ? `<img src="${UI.gunIcon(d.gun)}">` : offerPic(d, o.id)}<b>${esc(d.name)}</b><em>${o.price}</em>`, list); fillPics(r);
        r.title = itemTip({ id: o.id });
        r.onclick = () => { if (s.scrap < o.price) return Z.Audio.deny(); if (!Hb.toStash({ id: o.id, fir: false })) return Hb.news('Stash is full'); s.scrap -= o.price; Hb.addRep(t.id, 1); Z.Audio.buy(); save(); };
      }
    }
    el('p', 'sub', 'Bought items are not marked found-in-raid and sell for less. Buying from a trader slowly raises your standing with them.', b);
  }
  function tBoard(b) {
    const s = sv(), Hb = Z.Hub;
    el('h2', '', 'Swap Board', b);
    el('p', 'sub', 'Offers and prices change after every raid. Sell from your stash on the right.', b);
    const cols = el('div', 'lcols', null, b);
    const L = el('div', 'pane', '<h4>OFFERS</h4>', cols);
    s.bought = s.bought || {};
    for (const o of Hb.board()) {
      const key = s.stats.runs + ':' + o.key; const d = PR().ITEMS[o.id];
      const r = el('div', 'offer r' + (d.tier || 0) + (s.bought[key] ? ' sold' : ''), `${d.gun ? `<img src="${UI.gunIcon(d.gun)}">` : offerPic(d, o.id)}<b>${esc(d.name)}</b><em>${s.bought[key] ? 'SOLD' : o.price}</em>`, L); fillPics(r);
      r.title = itemTip({ id: o.id });
      r.onclick = () => { if (s.bought[key] || s.scrap < o.price) return Z.Audio.deny(); if (!Hb.toStash({ id: o.id })) return Hb.news('Stash is full'); s.scrap -= o.price; s.bought[key] = 1; Z.Audio.buy(); save(); };
    }
    const R = el('div', 'pane', '<h4>SELL FROM STASH <small>found-in-raid items sell for more</small></h4>', cols);
    R.appendChild(gridView(Hb.stashGrid(), { onClick: (it) => { s.stash.splice(s.stash.indexOf(it), 1); s.scrap += Hb.sellPrice(it); Z.Audio.buy(); save(); } }));
  }
  function tContracts(b) {
    const Hb = Z.Hub;
    el('h2', '', 'Contracts', b);
    el('p', 'sub', 'Finish them in a raid (or hand over found-in-raid items) for scrap, parts and trader standing.', b);
    const list = el('div', 'contracts', null, b);
    for (const c of Hb.active()) {
      const t = Hb.TRADERS.find(t => t.id === c.by);
      const r = el('div', 'contract', `<div class="by" style="color:${t.color}">${t.name}</div><h3>${c.name}</h3><p>${c.text}</p><div class="rw">Reward: ${c.reward.scrap} scrap · +${c.reward.rep} standing${c.reward.item ? ' · ' + PR().ITEMS[c.reward.item].name : ''}</div>`, list);
      if (c.kind === 'deliver') { const btn = el('button', 'sm' + (Hb.canDeliver(c) ? '' : ' off'), 'Hand over', r); btn.onclick = () => { if (Hb.deliver(c)) { Z.Audio.buy(); drawHub(); } else Z.Audio.deny(); }; }
    }
    if (!Hb.active().length) el('p', '', 'Every contract is done. Well played.', list);
  }
  function tCharacter(b) {
    const s = sv(), L = s.look;
    const cols = el('div', 'charcols', null, b);
    const v = el('div', 'cview', null, cols);
    const cv = el('canvas', 'ccv', null, v);
    const pv = ensurePreview(cv);
    const show = () => { Z.playerLook = L; const body = Z.Zombies.build('player', 4242); pv.set(body.mesh, 1.2); pv.pitch = 0.08; pv.yaw = 0.5; };
    show();
    const f = el('div', 'cform', null, cols);
    const nm = el('div', 'srow', `<label>Name</label><input type="text" maxlength="18" value="${esc(L.name)}">`, f);
    $('input', nm).oninput = (e) => { L.name = e.target.value; PR().save(); };
    const pick = (label, key, values, fmt) => {
      const r = el('div', 'srow', `<label>${label}</label><div class="sw"></div>`, f);
      values.forEach(val => { const x = el('button', 'swb' + (L[key] === val ? ' on' : ''), fmt(val), $('.sw', r)); x.onclick = () => { click(); L[key] = val; PR().save(); drawHub(); }; });
    };
    const swatch = (c) => `<i style="background:#${new Z.M.Color(c).getHexString()}"></i>`;
    pick('Skin tone', 'skin', Z.Zombies.SKIN_TONES.map((_, i) => i), i => swatch(Z.Zombies.SKIN_TONES[i]));
    pick('Top', 'top', ['jacket', 'tee', 'shirtW', 'plaidR', 'plaidB', 'overall'], x => ({ jacket: 'Jacket', tee: 'Tee', shirtW: 'Shirt', plaidR: 'Red plaid', plaidB: 'Blue plaid', overall: 'Overalls' }[x]));
    pick('Top colour', 'topColor', [0x29331f, 0x3a2a1c, 0x1d2633, 0x4a4a48, 0x5c1e1a, 0x2e2e2e, 0x6b5a3a], swatch);
    pick('Trousers', 'bottom', ['denim', 'khaki', 'overall'], x => ({ denim: 'Denim', khaki: 'Work trousers', overall: 'Overalls' }[x]));
    pick('Trouser colour', 'bottomColor', [0x2b2a26, 0x24304a, 0x4a4030, 0x30302c, 0x3a3226], swatch);
    pick('Build', 'build', [0, 1, 2], x => ['Lean', 'Average', 'Heavy'][x]);
    el('p', 'sub', 'This is you in both modes, when you look down and from behind the wheel.', f);
  }
  function tHideout(b) {
    const s = sv();
    el('h2', '', 'Hideout', b);
    el('p', 'sub', 'Spend scrap on lasting upgrades. Scrap comes from extracting, selling and contracts.', b);
    const list = el('div', 'ups', null, b);
    for (const u of PR().UPGRADES) {
      const lv = s.up[u.id] || 0, cost = u.levels[lv];
      const r = el('div', 'up', `<h3>${u.name}</h3><div class="lv">${'<i class="on"></i>'.repeat(lv)}${'<i></i>'.repeat(u.levels.length - lv)}</div><p>Now: ${u.desc(lv)}</p>${cost ? `<p class="nx">Next: ${u.desc(lv + 1)}</p>` : '<p class="nx">Fully built</p>'}`, list);
      if (cost) { const btn = el('button', 'sm' + (s.scrap >= cost ? '' : ' off'), `Build · ${cost} scrap`, r); btn.onclick = () => { if (s.scrap < cost) return Z.Audio.deny(); s.scrap -= cost; s.up[u.id] = lv + 1; Z.Audio.levelUp(); save(); }; }
    }
  }
  function tRecords(b) {
    const s = sv(), st = s.stats;
    el('div', 'ov-stats', [['Raids', st.runs], ['Extracted', st.extracts], ['Died', st.deaths], ['Survival rate', st.runs ? Math.round(st.extracts / Math.max(1, st.extracts + st.deaths) * 100) + '%' : '-'], ['Kills', st.kills], ['Longest raid', fmtT(st.best)], ['Best haul', st.bestValue]].map(([k, v]) => `<div><label>${k}</label><b>${v}</b></div>`).join(''), b);
    el('h4', '', 'RECENT RAIDS', b);
    el('div', 'raids', (s.raids || []).slice().reverse().map(r => `<div class="${r.ex ? 'ok' : 'bad'}"><b>${r.ex ? 'Extracted' : 'Lost'}</b><span>${esc(r.region)}${r.scav ? ' · scav' : ''}</span><span>${fmtT(r.time)}</span><span>${r.kills} kills</span><span>${r.value} value</span></div>`).join('') || '<p class="sub">No raids yet.</p>', b);
    const rs = el('button', 'sm danger', 'Wipe all progress', b);
    rs.onclick = () => { if (confirm('Delete your stash, scrap, upgrades and records?')) { PR().reset(); G.save = PR().save_; drawHub(); } };
  }

  // ---------------------------------------------------------------- wiring
  UI.init = () => {
    buildHud();
    G.onBanner = UI.banner; G.onMsg = UI.feed; G.onPoints = (v) => { if (v > 0) pointsGain(v); };
    G.onHurtDir = (ang) => hurtArcs.push({ ang, t: 1.2 });
    G.onLevel = () => {}; G.onBoonReady = () => { UI.feed('Boon ready: press N to choose'); };
    G.onHud = updateHud;
    G.onBuildMode = () => {};
    G.onMenu = (name, arg) => {
      const pk = Z.PackUI && G.isSurvival && G.isSurvival(); if (pk && name === 'inventory') { if (modalName === 'pk') closeModal(); else Z.PackUI.open('pack'); return; } if (pk && name === 'tree') { Z.PackUI.open('skill'); return; } if (pk && name === 'chest' && arg && arg.grid) { if (!arg.grid.slots) arg.grid.toSlots(); Z.PackUI.open('pack', { box: { grid: arg.grid, title: arg.title } }); return; } if (pk && name === 'station' && arg) { Z.PackUI.open('craft', { st: arg.def.craft || arg.def.id }); return; }
      if (name === 'pause') pauseMenu(); else if (name === 'inventory') { if (modalName === 'inv') closeModal(); else inventory(); }
      else if (name === 'tree') { if (modalName === 'tree') closeModal(); else treeMenu(); }
      else if (name === 'boon') boonMenu(); else if (name === 'bench') benchMenu(); else if (name === 'trader') traderMenu(arg); else if (name === 'chest') chestMenu(arg); else if (name === 'station') stationMenu(arg); else if (name === 'respawn') { respawnMenu(); modalName = 'respawn'; } else if (name === 'over') overMenu(); else if (name === 'turned') turnedMenu();
    };
    G.onTurn = (on, T) => { hud.style.display = on ? 'none' : 'block'; const qb = $('#quickbar'); if (qb) qb.style.visibility = on ? 'hidden' : ''; H.sick.style.opacity = H.sick._o = on ? Math.max(0, 1 - (T ? T.t : 0) / 3).toFixed(2) : '0'; H.dark.style.opacity = on && T ? T.fade.toFixed(2) : '0'; };
    G.onKeyMenu = (e) => {
      if (!modal) return;
      if (UI.menuKey && modalName === 'boon') { UI.menuKey(e); return; }
      if (modalName === 'pk') { Z.PackUI.key(e); return; }
      if (modalName === 'bk') { Z.BuildUI.key(e); return; }
      if (e.code === 'Escape' || (e.code === 'Tab' && modalName === 'inv') || (e.code === 'KeyK' && modalName === 'tree')) { e.preventDefault(); if (modalName === 'over' || modalName === 'respawn') return; closeModal(); }
    };
    addEventListener('keydown', (e) => { if (e.code === 'Tab') e.preventDefault(); });
  };
  // Tactical Radio Mission Briefing Banner (Project HELIOS Comms)
  let radioEl = null, radioTimer = null;
  UI.showRadio = (callsign, title, body, dur = 6.2) => {
    if (typeof document === 'undefined') return;
    if (!radioEl) {
      radioEl = document.createElement('div');
      radioEl.id = 'helios-radio';
      radioEl.style.cssText = 'position:fixed;left:22px;top:172px;z-index:28;max-width:390px;background:linear-gradient(90deg,rgba(10,22,18,0.92),rgba(8,14,18,0.84));border:1px solid rgba(68,240,162,0.52);border-left:4px solid #44f0a2;padding:10px 14px;color:#e8f4ee;font-family:var(--f);pointer-events:none;transition:opacity 0.35s ease;box-shadow:0 12px 32px rgba(0,0,0,0.55);';
      document.body.appendChild(radioEl);
    }
    radioEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;font-size:11px;letter-spacing:.24em;color:#52f0a8;margin-bottom:3px;">
        <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#52f0a8;box-shadow:0 0 8px #52f0a8;"></span>
        ${esc(callsign.toUpperCase())}
      </div>
      <div style="font-size:16px;font-weight:700;letter-spacing:.06em;color:#ffdc88;margin-bottom:3px;">${esc(title)}</div>
      <div style="font-size:14px;line-height:1.35;color:#d6e4dc;">${esc(body)}</div>`;
    radioEl.style.opacity = '1';
    if (radioTimer) clearTimeout(radioTimer);
    radioTimer = setTimeout(() => { if (radioEl) radioEl.style.opacity = '0'; }, Math.max(2500, dur * 1000));
  };

  // Project HELIOS Finale Victory Debrief Modal (with Continue Endless Survival option!)
  UI.showCampaignVictory = (Gref) => {
    openModal('over', box => {
      G.state = 'menu';
      const R = G.run || {};
      el('div', 'ov-head ok', `<h1>IT IS OVER</h1><p>The counteragent is in the air, and you got out alive</p>`, box);
      el('div', 'ov-stats', [
        ['Days', R.day || 1],
        ['Dead put down', R.kills || 0],
        ['Headshots', R.heads || 0],
        ['Raiders', Z.NPCs ? Z.NPCs.raidersKilled : 0],
        ['Logs read', `${Z.POIs ? Z.POIs.loreFound : 0}/4`],
        ['Credits', ((G.credits || 0)).toLocaleString() + ' Cr'],
      ].map(([k, v]) => `<div><label>${k}</label><b>${v}</b></div>`).join(''), box);
      el('p', 'sub', 'From the helicopter you can see the whole valley. It will take years to clear, and somebody has to be down there when it is. Your home, your people and everything you built are still where you left them.', box);
      const col = el('div', 'col', null, box); col.style.marginTop = '14px';
      const bCont = el('button', 'big primary', 'Go back down and carry on', col);
      bCont.onclick = () => { click(); closeModal(true); G.state = 'play'; G.lock(); G.saveSurvival(G.activeSaveSlot || 0, true); };
      const bExit = el('button', 'big', 'Save and quit to the front page', col);
      bExit.onclick = () => { click(); closeModal(true); G.exitSurvivalToMenu(true); };
    });
  };
  UI.showTitle = () => openHub('front');
  UI.hubTab = () => hubTab;
})();
