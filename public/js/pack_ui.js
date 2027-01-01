// The Survival menu on Tab: what you carry, what you can make, what you have learned. Three tabs you can click. Every thing
// has its picture, and says what it is, how to use it and what it is for when the mouse is on it. Things can be dragged,
// split, sorted, dropped on the ground and put on the quick keys 4 to 9. Chests, trunks and stations open in here too.
// Arcade keeps its own short menu (ui.js).
(() => {
  const Z = window.Z, G = Z.Game, UI = Z.UI, X = UI._in, PU = (Z.PackUI = {}), I = Z.Items, C = Z.Craft, PR = Z.Prog;
  const { el, esc, click } = X, ITEM = (id) => PR.ITEMS[id];
  const css = `
.pk ::-webkit-scrollbar { width: 9px; height: 9px; } .pk ::-webkit-scrollbar-track { background: rgba(0,0,0,.25); } .pk ::-webkit-scrollbar-thumb { background: rgba(255,200,120,.28); } .pk ::-webkit-scrollbar-thumb:hover { background: rgba(255,200,120,.5); }
@media (max-height: 800px) { .pk-m > .pk-slots { width: 82%; } }
.modal.pk { align-items: stretch; justify-content: center; padding: 3vh 0; }
.modal.pk .mbox { width: min(1240px, 96vw); max-width: none; max-height: none; height: 100%; padding: 0; display: flex; flex-direction: column; overflow: hidden; }
.pk-top { display: flex; align-items: stretch; border-bottom: 1px solid var(--line); background: rgba(0,0,0,.3); }
.pk-top button.tab { padding: 14px 26px 12px; font-size: 19px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--dim); background: none; border: none; border-bottom: 3px solid transparent; }
.pk-top button.tab:hover { color: var(--ink); } .pk-top button.tab.on { color: var(--ink); border-bottom-color: var(--amber); background: linear-gradient(0deg, rgba(255,182,72,.12), transparent); }
.pk-top button.tab i { font-style: normal; font-size: 12px; letter-spacing: .04em; color: var(--dim); margin-left: 8px; border: 1px solid var(--line); padding: 1px 5px; }
.pk-top button.tab b { display: inline-block; min-width: 20px; margin-left: 8px; padding: 1px 6px; font-size: 13px; color: #1a0d04; background: var(--amber); }
.pk-top .sp { flex: 1; } .pk-top .kg { align-self: center; width: 230px; margin-right: 16px; font-size: 14px; color: var(--dim); } .pk-top .kg b { color: var(--ink); } .pk-top .kg.over b { color: var(--red); }
.pk-bar { height: 5px; background: rgba(255,255,255,.1); margin-top: 4px; } .pk-bar i { display: block; height: 100%; background: var(--amber); } .over .pk-bar i, .pk-bar.bad i { background: var(--red); }
.pk-top .mx { align-self: center; margin-right: 14px; }
.pk-body { flex: 1; display: flex; gap: 14px; padding: 14px 16px; min-height: 0; }
.pk-body > div { min-height: 0; overflow: auto; } .pk-l { width: 262px; flex: none; } .pk-m { flex: 1; } .pk-r { width: 300px; flex: none; }
.pk-foot { padding: 7px 16px; font-size: 14px; color: var(--dim); border-top: 1px solid var(--line); background: rgba(0,0,0,.3); } .pk-foot b { color: var(--amber); font-weight: 700; }
.pk h4 { font-size: 13px; letter-spacing: .18em; color: var(--amber); margin: 12px 0 6px; text-transform: uppercase; } .pk h4:first-child { margin-top: 0; } .pk h4 small { letter-spacing: .02em; text-transform: none; margin-left: 6px; }
.pk-slots { display: grid; gap: 4px; }
.pk-s { position: relative; aspect-ratio: 1; min-width: 0; background: rgba(0,0,0,.38); border: 1px solid rgba(255,255,255,.09); user-select: none; }
.pk-s.it { cursor: grab; background: linear-gradient(160deg, rgba(74,66,54,.62), rgba(26,23,20,.85)); } .pk-s.it.t1 { background: linear-gradient(160deg, rgba(46,86,64,.6), rgba(20,28,23,.88)); } .pk-s.it.t2 { background: linear-gradient(160deg, rgba(44,66,112,.6), rgba(18,22,34,.88)); } .pk-s.it.t3 { background: linear-gradient(160deg, rgba(126,76,24,.66), rgba(38,22,10,.9)); }
.pk-s.it:hover { border-color: rgba(255,182,72,.7); } .pk-s.sel { border-color: var(--amber); box-shadow: inset 0 0 0 1px var(--amber); } .pk-s.dim { opacity: .22; } .pk-s.to { border-color: var(--green); background: rgba(80,170,110,.22); } .pk-s.gone img { opacity: .3; }
.pk-s img { position: absolute; inset: 3px; width: calc(100% - 6px); height: calc(100% - 6px); object-fit: contain; pointer-events: none; }
.pk-s .n { position: absolute; right: 4px; bottom: 1px; font-size: 15px; font-weight: 700; text-shadow: 0 1px 2px #000, 0 0 3px #000; pointer-events: none; } .pk-s .k { position: absolute; left: 4px; top: 1px; font-size: 13px; color: var(--amber); font-weight: 700; pointer-events: none; }
.pk-s .bad { position: absolute; left: 4px; bottom: 2px; font-size: 11px; color: #ff9a8a; font-weight: 700; } .pk-s .new { position: absolute; right: 5px; top: 5px; width: 6px; height: 6px; background: var(--amber); transform: rotate(45deg); }
.pk-s .dur { position: absolute; left: 4px; right: 4px; bottom: 3px; height: 3px; background: rgba(0,0,0,.6); } .pk-s .dur i { display: block; height: 100%; background: var(--green); }
.pk-tools { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; flex-wrap: wrap; } .pk-tools input { flex: 1; min-width: 110px; padding: 6px 10px; font: 500 15px var(--f); color: var(--ink); background: rgba(0,0,0,.4); border: 1px solid var(--line); outline: none; } .pk-tools input:focus { border-color: var(--amber); }
.pk-chip { padding: 4px 9px; font-size: 14px; color: var(--dim); background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.1); } .pk-chip:hover { color: var(--ink); } .pk-chip.on { color: #1a0d04; background: var(--amber); border-color: var(--amber); font-weight: 700; } .pk-chip.lit { color: var(--ink); border-color: var(--green); } .pk-chip.lit.on { color: #1a0d04; }
.pk-need { margin-bottom: 7px; font-size: 14px; color: var(--dim); } .pk-need span { float: right; color: var(--ink); font-weight: 700; }
.pk-gun { position: relative; height: 84px; margin-bottom: 6px; background: linear-gradient(160deg, rgba(74,66,54,.45), rgba(20,18,16,.85)); border: 1px solid rgba(255,255,255,.1); padding: 5px 8px; cursor: grab; } .pk-gun.on { border-color: var(--amber); } .pk-gun.none { display: flex; align-items: center; justify-content: center; color: var(--dim); cursor: default; font-size: 14px; } .pk-gun.to { border-color: var(--green); }
.pk-gun img { position: absolute; right: 4px; top: 12px; width: 165px; height: 66px; object-fit: contain; pointer-events: none; } .pk-gun b { display: block; font-size: 15px; position: relative; } .pk-gun small { position: absolute; left: 8px; bottom: 5px; font-size: 14px; color: var(--ink); } .pk-gun .kk { color: var(--amber); margin-right: 5px; } .pk-gun button { position: absolute; right: 6px; bottom: 5px; padding: 2px 8px; font-size: 13px; }
.pk-card { background: rgba(0,0,0,.28); border: 1px solid var(--line); padding: 12px; } .pk-card .pic { height: 150px; background: radial-gradient(ellipse at 50% 62%, rgba(110,92,68,.5), rgba(10,9,8,.2) 72%); display: flex; align-items: center; justify-content: center; } .pk-card .pic img { max-width: 100%; max-height: 100%; }
.pk-card h3 { font-size: 23px; margin-top: 8px; line-height: 1.05; } .pk-card .meta { color: var(--dim); font-size: 14px; margin: 2px 0 8px; } .pk-card p { margin: 0 0 7px; font-size: 15px; line-height: 1.32; } .pk-card p label, .pk-tip p label { color: var(--amber); font-weight: 700; margin-right: 6px; font-size: 13px; letter-spacing: .04em; }
.pk-act { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; } .pk-act button.go { background: var(--amber); color: #1a0d04; border-color: var(--amber); }
.pk-wear { margin: 7px 0 4px; } .pk-wear small { color: var(--dim); } .pk-wear i { display: block; height: 3px; background: rgba(255,255,255,.12); margin: 3px 0 7px; } .pk-wear u { display: block; height: 100%; background: var(--amber); } .pk-chip.off { opacity: .5; }
.pk-used { display: flex; flex-wrap: wrap; gap: 4px; } .pk-used div { width: 38px; height: 38px; background: rgba(0,0,0,.35); border: 1px solid rgba(255,255,255,.1); display: flex; align-items: center; justify-content: center; } .pk-used img { width: 34px; height: 34px; object-fit: contain; } .pk-used div.w { width: auto; padding: 0 7px; font-size: 13px; color: var(--dim); height: 24px; }
.pk-tip { position: fixed; z-index: 90; width: 290px; padding: 10px 12px; background: rgba(18,15,12,.97); border: 1px solid var(--line); border-top: 2px solid var(--amber); box-shadow: 0 14px 40px rgba(0,0,0,.7); pointer-events: none; font-family: var(--f); } .pk-tip .hd { display: flex; gap: 10px; align-items: center; margin-bottom: 6px; } .pk-tip .hd img { width: 58px; height: 58px; object-fit: contain; background: rgba(255,255,255,.05); } .pk-tip b { font-size: 18px; line-height: 1.05; } .pk-tip small { display: block; } .pk-tip p { margin: 0 0 5px; font-size: 14px; line-height: 1.3; } .pk-tip em { font-style: normal; color: var(--dim); font-size: 13px; }
.pk-ghost { position: fixed; z-index: 95; width: 58px; height: 58px; pointer-events: none; transform: translate(-50%, -50%); filter: drop-shadow(0 8px 10px rgba(0,0,0,.7)); } .pk-ghost img { width: 100%; height: 100%; object-fit: contain; }
.pk-rec { display: flex; align-items: center; gap: 10px; padding: 4px 10px 4px 5px; margin-bottom: 4px; border: 1px solid rgba(255,255,255,.08); background: rgba(0,0,0,.25); cursor: pointer; } .pk-rec:hover { border-color: rgba(255,182,72,.6); } .pk-rec.sel { border-color: var(--amber); background: rgba(255,182,72,.09); } .pk-rec.no { opacity: .56; } .pk-rec img { width: 44px; height: 44px; object-fit: contain; flex: none; } .pk-rec b { font-size: 17px; } .pk-rec small { display: block; font-size: 13px; } .pk-rec .c { margin-left: auto; text-align: right; font-size: 14px; color: var(--dim); white-space: nowrap; } .pk-rec .c b { color: var(--green); }
.pk-ing { display: flex; align-items: center; gap: 9px; margin-bottom: 4px; font-size: 15px; } .pk-ing img { width: 34px; height: 34px; object-fit: contain; background: rgba(255,255,255,.04); } .pk-ing span { margin-left: auto; font-weight: 700; color: var(--green); } .pk-ing.miss span { color: #ff8a7a; }
.pk-qty { display: flex; gap: 5px; align-items: center; margin: 10px 0 8px; } .pk-qty b { min-width: 42px; text-align: center; font-size: 20px; }
.pk-why { color: #ffb99a; font-size: 14px; min-height: 18px; }
.pk-queue { display: flex; gap: 6px; min-height: 58px; } .pk-queue .q { position: relative; width: 56px; height: 56px; border: 1px solid var(--line); background: rgba(0,0,0,.35); cursor: pointer; } .pk-queue .q img { width: 100%; height: 100%; object-fit: contain; } .pk-queue .q .n { position: absolute; right: 3px; bottom: 5px; font-weight: 700; text-shadow: 0 1px 2px #000; } .pk-queue .q i { position: absolute; left: 0; bottom: 0; height: 4px; background: var(--amber); } .pk-queue .q:hover { border-color: var(--red); }
.pk .tree { gap: 12px; overflow: visible; } .pk .branch { flex: 1 1 0; width: auto; min-width: 0; } .pk .trow { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; } .pk .node { flex: 1 1 calc(50% - 4px); width: auto; min-width: 0; margin: 0; padding: 5px 6px; box-sizing: border-box; } .pk .node b { font-size: 13.5px; letter-spacing: 0; line-height: 1.08; overflow-wrap: break-word; } .pk-gun img { filter: brightness(1.9) contrast(1.05); }
#quickbar { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); display: none; gap: 4px; z-index: 11; pointer-events: none; } #quickbar div { position: relative; width: 46px; height: 46px; background: rgba(12,10,8,.55); border: 1px solid rgba(255,255,255,.14); } #quickbar img { position: absolute; inset: 3px; width: 40px; height: 40px; object-fit: contain; } #quickbar b { position: absolute; left: 3px; top: 0; font-size: 12px; color: var(--amber); } #quickbar s { position: absolute; right: 3px; bottom: 0; font-size: 13px; font-weight: 700; text-decoration: none; text-shadow: 0 1px 2px #000; } #quickbar div.out img { opacity: .28; } #quickbar div.hit { border-color: var(--amber); }`;
  { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }

  // ---------------------------------------------------------------- pictures: each drawn once, a few a frame, and kept
  const PIC = {}, wait = new Map(), BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; let pv = null;
  function shoot(id) {
    const d = ITEM(id); if (!d && !I.SHAPES[id]) return BLANK; if (d && d.gun) return UI.gunIcon(d.gun, null);
    if (!pv) { const c = document.createElement('canvas'); c.width = c.height = 144; pv = new UI.Preview(c); pv.auto = false; pv.cam.fov = 22; }
    const v = I.view(id); pv.yaw = v[0]; pv.pitch = v[1]; pv.set(I.model(id), 0.92); pv.render(0); const u = pv.canvas.toDataURL(); pv.set(null); return u;
  }
  // the picture now if it is there, or as soon as it is drawn
  const pic = PU.pic = (id, img) => { if (PIC[id]) { img.src = PIC[id]; return img; } img.src = BLANK; const L = wait.get(id); if (L) L.push(img); else wait.set(id, [img]); if (!PU.raf && !PU.tab) later(); return img; };
  const image = (id, parent) => pic(id, el('img', '', null, parent));
  // what is on screen comes first, the rest of the pictures are drawn ahead while you play
  const work = (ms) => { const t0 = performance.now(); const Q = [...wait].sort((a, b) => (b[1].length > 0) - (a[1].length > 0)); for (const [id, L] of Q) { wait.delete(id); let u = BLANK; try { u = shoot(id); } catch (e) { console.warn('picture', id, e); } PIC[id] = u; for (const i of L) i.src = u; if (performance.now() - t0 > ms) break; } };
  const later = () => { if (PU.lateT) return; PU.lateT = setTimeout(() => { PU.lateT = 0; work(3); if (wait.size) later(); }, 40); };

  PU.warm = () => { for (const id in PR.ITEMS) if (!PIC[id] && !wait.has(id) && !ITEM(id).gun) wait.set(id, []); for (const r of Object.values(C.byId)) { const id = C.pic(r); if (!PIC[id] && !wait.has(id) && !/^g:/.test(id)) wait.set(id, []); } if (wait.size && !PU.raf) later(); };

  // ---------------------------------------------------------------- guns as things: what is loaded, fitted and spare stays with them
  I.fromGun = (w) => ({ id: 'g:' + w.base.id, att: Object.assign({}, w.att || {}), tier: w.tier || 0, broken: !!w.broken, fir: !!w.fir, insured: !!w.insured, mag: Math.round(w.mag), res: Math.round(w.reserve), n: 1 });
  I.toGun = (it) => { const w = Z.Guns.make(ITEM(it.id).gun, it.tier || 0); w.att = Object.assign({}, it.att || {}); w.fir = !!it.fir; w.insured = !!it.insured; w.broken = !!it.broken; Z.Attach.apply(w); return w; };
  const load = (w, it) => { if (w.broken) { w.mag = 0; w.reserve = 0; } else if (it.mag != null) { w.mag = Math.min(it.mag, w.magSize); w.reserve = it.res || 0; } else if (it.ammoFrac != null) { w.mag = Math.round(w.magSize * it.ammoFrac); w.reserve = 0; } else { w.mag = w.magSize; w.reserve = Math.round(w.magSize * w.def.mags * 0.5); } };
  // a gun from a grid into slot `i`; the one there goes back where the first came from
  function equip(it, grid, i) {
    const slots = G.mods.gunSlots; if (i == null) { i = G.guns.findIndex((g, k) => !g && k < slots); if (i < 0) i = G.slot; } if (i >= slots) return false;
    const old = G.guns[i], at = [it.x, it.y]; grid.remove(it); if (old) { const o = I.fromGun(old); if (grid.put(o, 1, at)) I.drop(o.id, 1, G.P.pos, o); }
    const w = I.toGun(it), s = G.slot; G.giveGun(w, true); // (its slot is free now, or it takes the one in hand)
    const j = G.guns.indexOf(w); if (j !== i) { const q = G.guns[i]; G.guns[i] = w; G.guns[j] = q && q !== old ? q : null; } if (old && G.guns.includes(old)) G.guns[G.guns.indexOf(old)] = null; if (G.dropped) { const k = G.dropped.indexOf(old); if (k >= 0) G.dropped.splice(k, 1); }
    load(w, it); G.slot = i; G.refreshGun(); Z.Audio.pickup(); return s >= 0;
  }
  function stow(i, grid = G.pack, at = null) { const w = G.guns[i]; if (!w) return false; if (grid.room('g:' + w.base.id) < 1) { G.msg('No room in there'); Z.Audio.deny(); return false; } grid.put(I.fromGun(w), 1, at); G.guns[i] = null; if (G.slot === i) { const k = G.guns.findIndex(Boolean); if (k >= 0) G.slot = k; G.refreshGun(); } return true; }
  PU.equip = equip; PU.stow = stow;

  // ---------------------------------------------------------------- moving things about
  const usable = (id) => { const d = ITEM(id); return !!(d && (d.gun || d.food || d.drink || d.heal || d.bandage || d.splint || d.cure || id === 'antib' || id === 'serum' || d.tool)); };
  PU.usable = usable;
  function use(it, grid = G.pack) { const d = ITEM(it.id); if (d.gun) return equip(it, grid); if (d.tool && G.holdTool) return G.holdTool(it.id); if (grid !== G.pack) { move(it, grid, G.pack); return true; } return G.useItem(it); }
  // so many of a pile from one grid into another; what does not fit stays
  function move(it, from, to, n = it.n || 1, at = null) {
    if (from === to && !at) return 0; const o = at && to.items.find(q => q !== it && q.x === at[0] && q.y === at[1]), all = n >= (it.n || 1);
    if (from === to && all && !o) { it.x = at[0]; it.y = at[1]; return n; }
    if (o && all && !(o.id === it.id && I.stack(it.id) > 1)) { // they change places
      if (from === to) { const x = it.x, y = it.y; it.x = o.x; it.y = o.y; o.x = x; o.y = y; return n; } from.remove(it); to.remove(o); const x = it.x, y = it.y; from.items.push(Object.assign(o, { x, y })); to.items.push(Object.assign(it, { x: at[0], y: at[1] })); return n;
    }
    const left = to.put(at ? Object.assign({}, it) : it, n, at), k = n - left; if (k) from.take(it, k); if (left && k < n) { G.msg(to === G.pack ? 'No room in your backpack' : 'It is full'); if (!k) Z.Audio.deny(); } return k;
  }
  PU.move = move;
  const split = (it, grid) => { const n = (it.n || 1) >> 1; if (!n) return; for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) if (!grid.items.some(q => q.x === x && q.y === y)) { it.n -= n; grid.items.push(Object.assign({}, it, { x, y, n, uid: Math.random().toString(36).slice(2) })); return; } G.msg('No free square to split it into'); };
  const dropIt = (it, grid, n = it.n || 1) => { const c = Object.assign({}, it); grid.take(it, n); I.drop(it.id, n, G.P.pos, c); };
  // put away: everything of a kind that already lies in the chest
  const matching = (to) => { let k = 0; for (const it of G.pack.items.slice()) if (I.stack(it.id) > 1 && to.items.some(q => q.id === it.id)) k += move(it, G.pack, to); G.msg(k ? `Put away ${k}` : 'Nothing in there matches what you carry'); };

  // ---------------------------------------------------------------- things on the ground
  I.drops = [];
  I.drop = (id, n, pos, src) => {
    if (!ITEM(id) || n < 1) return null; const W = Z.World, a = Math.random() * 6.28, r = 0.5 + Math.random() * 0.35, P = G.P; let x = pos.x + (pos === P.pos ? -Math.sin(P.yaw) * 0.9 : 0) + Math.cos(a) * r * 0.5, z = pos.z + (pos === P.pos ? -Math.cos(P.yaw) * 0.9 : 0) + Math.sin(a) * r * 0.5; const y = W.groundAt(x, z, pos.y + 0.3); if (y > pos.y + 0.9 || y < pos.y - 2.5) { x = pos.x; z = pos.z; }
    const near = I.drops.find(d => d.id === id && I.stack(id) > 1 && Math.hypot(d.x - x, d.z - z) < 0.9 && Math.abs(d.y - pos.y) < 1.2); if (near) { near.n += n; return near; }
    const c = src ? Object.assign({}, src) : { id, fir: true }; delete c.x; delete c.y; delete c.uid; const d = { id, n, it: c, x, y: Math.max(y > pos.y + 0.9 || y < pos.y - 2.5 ? pos.y : y, pos.y - 2.5), z, yaw: Math.random() * 6.28, vy: 0 }; shapeOf(d); I.drops.push(d); if (I.drops.length > 80) I.pick(I.drops[0], true); return d;
  };
  function shapeOf(d) { try { const m = I.model(d.id), g = new Z.S.Group(); g.add(m); if (ITEM(d.id).gun) { m.rotation.z = Math.PI / 2; m.position.y = 0.05; } g.position.set(d.x, d.y, d.z); g.rotation.y = d.yaw; g.userData.cullDist = 45; g.userData.cullRadius = 0.6; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); Z.World.scene.add(g); d.g = g; } catch (e) { d.g = null; console.warn('drop', d.id, e); } }
  const gone = (d) => { if (d.g) { Z.World.scene.remove(d.g); d.g.traverse(o => { if (o.geometry && o.geometry.dispose && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose(); }); d.g = null; } };
  I.pick = (d, away) => { if (!away) { const left = G.pack.put(d.it, d.n); if (left === d.n) { G.msg('No room in your backpack'); Z.Audio.deny(); return false; } G.msg(`Took ${ITEM(d.id).name}${d.n - left > 1 ? ' x' + (d.n - left) : ''}`); Z.Audio.pickup(); d.n = left; if (left) return true; } gone(d); const i = I.drops.indexOf(d); if (i >= 0) I.drops.splice(i, 1); return true; };
  I.nearDrop = (P) => { let b = null, bd = 1.9; for (const d of I.drops) { const x = d.x - P.pos.x, z = d.z - P.pos.z, l = Math.hypot(x, z); if (l > bd || Math.abs(d.y - P.pos.y) > 1.6) continue; if (l > 0.5 && (x * -Math.sin(P.yaw) + z * -Math.cos(P.yaw)) / l < 0.3) continue; b = d; bd = l; } return b; };
  let dropT = 0; I.tick = (dt) => { if (!I.drops.length) return; dropT -= dt; const look = dropT < 0; if (look) dropT = 0.4; const P = G.P.pos; for (const d of I.drops) { if (!d.g) continue; if (look && Math.hypot(d.x - P.x, d.z - P.z) < 60) d.low = Z.World.groundAt(d.x, d.z, d.y - 0.34); if (d.low < d.y - 0.03) { d.vy = Math.min(16, d.vy + 9.8 * dt); d.y = Math.max(d.low, d.y - d.vy * dt); d.g.position.y = d.y; } else d.vy = 0; } };
  I.clearDrops = () => { for (const d of I.drops) gone(d); I.drops.length = 0; };
  I.saveDrops = () => I.drops.map(d => ({ n: d.n, it: d.it, x: +d.x.toFixed(2), y: +d.y.toFixed(2), z: +d.z.toFixed(2), yaw: +d.yaw.toFixed(2) })); I.loadDrops = (L) => { I.clearDrops(); for (const q of L || []) if (q.it && ITEM(q.it.id)) { const d = Object.assign({ id: q.it.id, vy: 0 }, q); shapeOf(d); I.drops.push(d); } };

  // ---------------------------------------------------------------- quick keys 4 to 9
  PU.quick = new Array(6).fill(null); let bar = null, barT = 0, hit = [0, 0, 0, 0, 0, 0];
  PU.press = (i) => { const id = PU.quick[i]; if (!id) return false; const it = G.pack.items.find(q => q.id === id); if (!it) { G.msg(`No ${ITEM(id).name} left`); Z.Audio.deny(); return true; } use(it); hit[i] = 1; barT = 0; return true; };
  PU.hud = (dt) => {
    const on = C.on() && G.state === 'play' && !(G.build && G.build.on) && !(Z.Vehicles && Z.Vehicles.active) && !G.P.dead && PU.quick.some(Boolean); if (!on) { if (bar && bar.style.display !== 'none') bar.style.display = 'none'; return; } if ((barT -= dt) > 0) return; barT = 0.25;
    if (!bar) { bar = el('div', '', null, document.body); bar.id = 'quickbar'; for (let i = 0; i < 6; i++) { const d = el('div', '', `<b>${i + 4}</b>`, bar); d.im = el('img', '', null, d); d.nn = el('s', '', '', d); } } bar.style.display = 'flex';
    for (let i = 0; i < 6; i++) { const d = bar.children[i], id = PU.quick[i], n = id ? G.pack.count(id) : 0; if (d.id_ !== id) { d.id_ = id; d.im.style.display = id ? '' : 'none'; if (id) pic(id, d.im); } const t = id && n ? String(n) : ''; if (d.nn.textContent !== t) d.nn.textContent = t; d.className = (id && !n ? 'out' : '') + (hit[i] ? ' hit' : ''); hit[i] = 0; }
  };

  // ---------------------------------------------------------------- the menu
  const S = { tab: 'pack', cat: 'all', find: '', sel: null, box: null, rcat: 'all', rfind: '', now: false, rec: null, qty: 1, st: null, node: null }; PU.state = S;
  const TABS = [['pack', 'Inventory', 'Tab'], ['craft', 'Crafting', ''], ['skill', 'Skills & perks', 'K']];
  PU.TABS = TABS; PU.extra = {};
  let root = null, body = null, tip = null, ghost = null, drag = null, seen = new Set(), last = 0;
  PU.open = (tab = 'pack', o = {}) => {
    S.tab = tab; S.box = o.box || null; S.sel = null; S.find = S.rfind = ''; S.st = o.st || null; if (o.st) { S.rcat = 'all'; S.now = false; S.rec = null; } S.qty = 1;
    X.openModal('pk', (box) => { root = box; box.classList.add('pk'); PU.tab = tab; draw(); }); last = performance.now(); if (!PU.raf) PU.raf = requestAnimationFrame(loop);
  };
  PU.close = () => X.closeModal(); PU.isOpen = () => X.name() === 'pk';
  PU.key = (e) => { const typing = document.activeElement && document.activeElement.tagName === 'INPUT'; if (e.code === 'Escape' || e.code === 'Tab') { e.preventDefault(); PU.close(); return true; } if (typing) return true; if (e.code === 'KeyK') { if (S.tab === 'skill') PU.close(); else { S.tab = 'skill'; draw(); } return true; }
    const n = /^Digit([4-9])$/.exec(e.code); if (n && S.tab === 'pack' && (over || S.sel)) { const id = (over || S.sel).id; if (usable(id)) { const i = n[1] - 4; for (let k = 0; k < 6; k++) if (PU.quick[k] === id) PU.quick[k] = null; PU.quick[i] = id; click(); draw(); } else G.msg('Only things you can use go on a quick key'); return true; }
    if (e.code === 'KeyG' && over && S.tab === 'pack') { dropIt(over, overG); over = null; draw(); return true; } return true; };
  // while it is open: pictures, and what is being made goes on
  const loop = (t) => { if (!PU.isOpen()) { PU.raf = 0; PU.tab = null; hideTip(); endDrag(); if (wait.size) later(); return; } PU.raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (t - last) / 1000); last = t; work(7); const n = C.queue.length, a = C.queue[0], k = a && a.n; C.tick(dt); if (C.queue.length !== n || (C.queue[0] && C.queue[0].n !== k)) { if (!drag) draw(); } else if (S.tab === 'craft') progress(); };
  function draw() {
    const keep = body ? [...body.children].map(c => c.scrollTop) : []; const f = document.activeElement && document.activeElement.tagName === 'INPUT' && root.contains(document.activeElement) ? [document.activeElement.selectionStart] : null; const same = PU.tab === S.tab; PU.tab = S.tab; hideTip(); root.innerHTML = '';
    const top = el('div', 'pk-top', null, root), R = G.run; for (const [id, name, k] of TABS) { const b = el('button', 'tab' + (S.tab === id ? ' on' : ''), `${name}${k ? `<i>${k}</i>` : ''}${id === 'skill' && R && R.tree.points ? `<b>${R.tree.points}</b>` : ''}`, top); b.onclick = () => { click(); if (S.tab !== id) { S.tab = id; S.sel = null; draw(); } }; }
    el('div', 'sp', null, top); const kg = G.carriedKg(), cap = G.carryCap(); el('div', 'kg' + (kg > cap ? ' over' : ''), `Weight <b>${kg.toFixed(1)}</b> of ${cap.toFixed(0)} kg${kg > cap ? ', too heavy' : ''}<div class="pk-bar"><i style="width:${Math.min(100, kg / cap * 100)}%"></i></div>`, top); const x = el('button', 'mx', '✕', top); x.title = 'Close'; x.onclick = () => { click(); PU.close(); };
    body = el('div', 'pk-body', null, root); const foot = el('div', 'pk-foot', null, root); (PU.extra[S.tab] || (S.tab === 'pack' ? packTab : S.tab === 'craft' ? craftTab : skillTab))(body, foot);
    if (same) [...body.children].forEach((c, i) => { if (keep[i]) c.scrollTop = keep[i]; }); if (f) { const i = root.querySelector('input'); if (i) { i.focus(); i.setSelectionRange(f[0], f[0]); } }
  }
  PU.draw = draw;

  // ---- one square
  let over = null, overG = null;
  function square(it, grid, x, y, parent, o = {}) {
    const d = it && ITEM(it.id), hide = it && ((S.cat !== 'all' && I.cat(it.id) !== S.cat) || (S.find && !d.name.toLowerCase().includes(S.find.toLowerCase()))), s = el('div', 'pk-s' + (it ? ` it t${d.tier || 0}` : '') + (it && S.sel === it ? ' sel' : '') + (hide && !o.plain ? ' dim' : ''), null, parent); s._at = { grid, x, y, it }; if (!it) return s;
    const im = el('img', '', null, s); if (d.gun) im.src = UI.gunIcon(d.gun, it.att); else pic(it.id, im); if ((it.n || 1) > 1) el('span', 'n', it.n, s); if (it.broken) el('span', 'bad', 'BROKEN', s); if (d.dur) el('div', 'dur', `<i style="width:${Math.round(100 * (it.dur == null ? 1 : it.dur / d.dur))}%"></i>`, s);
    s.onmouseenter = (e) => { over = it; overG = grid; if (!drag) showTip(it, e); }; s.onmousemove = (e) => { if (tip) placeTip(e); }; s.onmouseleave = () => { if (over === it) over = null; hideTip(); };
    s.oncontextmenu = (e) => { e.preventDefault(); hideTip(); if (S.box) move(it, grid, grid === S.box.grid ? G.pack : S.box.grid); else if (usable(it.id)) use(it, grid); else { S.sel = it; } Z.Audio.uiClick && click(); draw(); };
    s.onmousedown = (e) => { if (e.button !== 0) return; e.preventDefault(); if (e.shiftKey) { move(it, grid, S.box ? (grid === S.box.grid ? G.pack : S.box.grid) : grid === G.pack ? G.box : G.pack); click(); draw(); return; } if (e.ctrlKey || e.metaKey) { split(it, grid); click(); draw(); return; } drag = { it, grid, x: e.clientX, y: e.clientY, s, on: false }; };
    s.ondblclick = () => { if (!usable(it.id) || S.box) return; use(it, grid); draw(); }; return s;
  }
  const squares = (grid, w, parent, o) => { const g = el('div', 'pk-slots', null, parent); g.style.gridTemplateColumns = `repeat(${w}, 1fr)`; const at = new Map(); for (const it of grid.items) at.set(it.x + ',' + it.y, it); for (let y = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++) square(at.get(x + ',' + y), grid, x, y, g, o); return g; };

  // ---- dragging
  const target = (e) => { let n = document.elementFromPoint(e.clientX, e.clientY); while (n && n !== root && !n._at) n = n.parentElement; return n && n._at ? n : null; };
  let lit = null; const light = (n) => { if (lit === n) return; if (lit) lit.classList.remove('to'); lit = n; if (n) n.classList.add('to'); };
  const endDrag = () => { if (ghost) { ghost.remove(); ghost = null; } light(null); drag = null; };
  addEventListener('mousemove', (e) => { if (!drag) return; if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; drag.on = true; hideTip(); drag.s.classList.add('gone'); ghost = el('div', 'pk-ghost', null, document.body); const im = el('img', '', null, ghost), d = ITEM(drag.it.id); if (d.gun) im.src = UI.gunIcon(d.gun, drag.it.att); else pic(drag.it.id, im); } ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; const n = target(e); light(n && n !== drag.s ? n : null); });
  addEventListener('mouseup', (e) => {
    if (!drag) return; const q = drag, n = q.on && target(e), out = q.on && root && !root.contains(document.elementFromPoint(e.clientX, e.clientY)); endDrag(); if (!PU.isOpen()) return; if (!q.on) { if (q.gun != null) { S.sel = null; } else S.sel = S.sel === q.it ? null : q.it; click(); draw(); return; }
    if (out) { if (q.gun != null) { const w = G.guns[q.gun]; G.guns[q.gun] = null; I.drop('g:' + w.base.id, 1, G.P.pos, I.fromGun(w)); const k = G.guns.findIndex(Boolean); if (k >= 0) G.slot = k; G.refreshGun(); } else dropIt(q.it, q.grid); click(); draw(); return; }
    if (n) { const a = n._at; if (a.quick != null) { if (q.gun == null && usable(q.it.id)) { for (let k = 0; k < 6; k++) if (PU.quick[k] === q.it.id) PU.quick[k] = null; PU.quick[a.quick] = q.it.id; } else G.msg('Only things you can use go on a quick key'); }
      else if (a.gun != null) { if (q.gun != null) { const t = G.guns[a.gun]; G.guns[a.gun] = G.guns[q.gun]; G.guns[q.gun] = t; G.refreshGun(); } else if (ITEM(q.it.id).gun) equip(q.it, q.grid, a.gun); else if (ITEM(q.it.id).att) { if (G.guns[a.gun]) { if (!G.fitFromPack(G.guns[a.gun], q.it)) G.msg('That does not fit this gun'); } } else G.msg('Only guns and gun parts go there'); }
      else if (a.grid) { if (q.gun != null) { const o = a.it; if (o && ITEM(o.id).gun) equip(o, a.grid, q.gun); else stow(q.gun, a.grid, o ? null : [a.x, a.y]); } else move(q.it, q.grid, a.grid, q.it.n || 1, [a.x, a.y]); } click(); }
    draw();
  });

  // ---- the words
  const words = (id) => { const [a, b, c] = I.text(id), d = ITEM(id); return { a, b, c, d }; };
  const hoard = (it) => { const d = ITEM(it.id), L = [I.catName(it.id)]; if ((it.n || 1) > 1) L.push(`${it.n} of ${I.stack(it.id)} on a pile`); L.push(`${(I.kg(it.id) * (it.n || 1)).toFixed(I.kg(it.id) < 0.1 ? 2 : 1)} kg`); if (d.gun) { const g = Z.Guns.byId[d.gun]; L.push(it.broken ? 'broken' : `${it.mag != null ? it.mag + it.res : 0} rounds with it`); if (it.att && Object.keys(it.att).length) L.push(`${Object.keys(it.att).length} parts fitted`); void g; } return L.join(' · '); };
  const gives = (d) => { const L = []; if (d.food) L.push(`Food +${d.food}`); if (d.drink) L.push(`Water +${d.drink}`); if (d.heal) L.push(`Health +${d.heal}`); if (d.bandage) L.push('Stops bleeding'); if (d.splint) L.push('Sets broken bones'); return L.join(' · '); };
  function showTip(it, e) { hideTip(); const w = words(it.id); tip = el('div', 'pk-tip', null, document.body); const h = el('div', 'hd', null, tip), im = el('img', '', null, h); if (w.d.gun) im.src = UI.gunIcon(w.d.gun, it.att); else pic(it.id, im); el('div', '', `<b>${esc(w.d.name)}</b><small>${esc(hoard(it))}</small>`, h); const g = gives(w.d); if (g) el('p', '', `<span style="color:var(--green)">${g}</span>`, tip); if (w.a) el('p', '', esc(w.a), tip); if (w.b) el('p', '', `<label>How</label>${esc(w.b)}`, tip); if (w.c) el('p', '', `<label>For</label>${esc(w.c)}`, tip); placeTip(e); }
  const placeTip = (e) => { if (!tip) return; const w = tip.offsetWidth, h = tip.offsetHeight; let x = e.clientX + 18, y = e.clientY + 14; if (x + w > innerWidth - 8) x = e.clientX - w - 14; if (y + h > innerHeight - 8) y = Math.max(8, innerHeight - h - 8); tip.style.left = x + 'px'; tip.style.top = y + 'px'; };
  const hideTip = () => { if (tip) { tip.remove(); tip = null; } };
  const go = (name, fn, cls, parent) => { const b = el('button', 'sm' + (cls ? ' ' + cls : ''), name, parent); b.onclick = () => { click(); fn(); draw(); }; return b; };

  // ---------------------------------------------------------------- tab 1: what you carry
  function packTab(b, foot) {
    const L = el('div', 'pk-l', null, b), M = el('div', 'pk-m', null, b), Rr = el('div', 'pk-r', null, b), P = G.P;
    if (S.box) { // a chest, a trunk
      const q = S.box; el('h4', '', `${esc(q.title || 'Storage chest')} <small>${q.grid.items.length} of ${q.grid.w * q.grid.h} squares used</small>`, L); squares(q.grid, 5 > q.grid.w ? q.grid.w : 5, L, { plain: false }); const a = el('div', 'pk-act', null, L);
      go('Take all', () => { for (const it of q.grid.items.slice()) if (!move(it, q.grid, G.pack)) break; Z.Audio.pickup(); }, '', a); go('Put away matching', () => matching(q.grid), '', a).title = 'Puts in everything of a kind that is already in here'; go('Sort', () => q.grid.sort(), '', a);
    } else {
      el('h4', '', 'You', L); const need = (n, v, m, t, bad) => el('div', 'pk-need', `${n}<span>${t}</span><div class="pk-bar${bad ? ' bad' : ''}"><i style="width:${Math.max(0, Math.min(100, v / m * 100))}%"></i></div>`, L);
      need('Health', P.hp, P.maxHp, `${Math.ceil(P.hp)} / ${Math.round(P.maxHp)}`, P.hp < P.maxHp * 0.35); need('Food', P.hunger, 100, `${Math.round(P.hunger)}%`, P.hunger < 25); need('Water', P.thirst, 100, `${Math.round(P.thirst)}%`, P.thirst < 25); if (P.infect > 0) need('Infection', P.infect, 100, `${Math.round(P.infect)}%, take antibiotics`, true);
      const ill = [P.bleed ? 'Bleeding: use a bandage' : '', P.leg || P.arm ? 'Broken bone: use a splint' : ''].filter(Boolean); if (ill.length) el('div', 'pk-why', ill.join('<br>'), L);
      el('h4', '', 'Weapons <small>drag a gun here</small>', L);
      for (let i = 0; i < G.mods.gunSlots; i++) { const w = G.guns[i], g = el('div', 'pk-gun' + (w ? (i === G.slot ? ' on' : '') : ' none'), w ? `<b><span class="kk">${i + 1}</span>${esc(w.name)}</b><small>${w.broken ? '<span style="color:#ff9a8a">Broken</span>' : `${w.mag} / ${Math.floor(w.reserve)}`}</small>` : `Free slot ${i + 1}`, L); g._at = { gun: i }; if (!w) continue; const im = el('img', '', null, g); im.src = UI.gunIcon(w.base.id, w.att); g.insertBefore(im, g.firstChild);
        const m = el('button', 'sm', w.broken ? 'Repair' : 'Modify', g); m.onmousedown = (e) => e.stopPropagation(); m.onclick = () => { click(); if (w.broken) { G.repairGun(w, false); draw(); } else X.benchMenu(() => PU.open('pack')); }; m.title = w.broken ? 'Needs a repair kit, a toolkit, or 2 scrap and 1 gun part' : 'Fit sights, barrels, stocks and magazines from your backpack';
        g.oncontextmenu = (e) => { e.preventDefault(); stow(i); draw(); }; g.onmousedown = (e) => { if (e.button !== 0) return; e.preventDefault(); drag = { it: I.fromGun(w), grid: null, gun: i, x: e.clientX, y: e.clientY, s: g, on: false }; }; g.title = 'Right click puts it in your backpack'; }
      el('h4', '', 'Hand tool <small>V swings it, M changes it</small>', L); const t = el('div', 'pk-used', null, L); for (const q of Z.Guns.MELEE_TOOLS || []) { const c = el('button', 'pk-chip' + (G.meleeTool === q.id ? ' on' : ''), esc(q.name), t); c.onclick = () => { G.meleeTool = q.id; click(); draw(); }; }
      if (Z.ToolCare) { const id = G.meleeTool, TC = Z.ToolCare, q = TC.can(id), v = Math.round(TC.of(id) * 100), w = el('div', 'pk-wear', `<small>${v}% sharp${v < 35 ? ', bites badly' : ''}</small><i><u style="width:${v}%${v < 35 ? ';background:#ff6a4a' : ''}"></u></i>`, L);
        if (v < 100) { const m = el('button', 'pk-chip' + (q.ok ? '' : ' off'), q.done ? 'The rest needs a workbench' : `Mend to ${Math.round(q.to * 100)}%: ${Object.entries(q.need).map(([k, n]) => `${n} ${ITEM(k).name.toLowerCase()}`).join(', ')}`, w); m.onclick = () => { if (TC.mend(id)) draw(); else Z.Audio && Z.Audio.deny && Z.Audio.deny(); }; } }
      el('div', 'pk-need', `Pipe bombs<span>${G.grenades || 0}</span>`, L).style.marginTop = '12px'; el('div', 'pk-need', `Fire bottles<span>${G.fireGrens || 0}</span>`, L);
    }
    const tb = el('div', 'pk-tools', null, M), inp = el('input', '', null, tb); inp.placeholder = 'Search your things'; inp.value = S.find; inp.oninput = () => { S.find = inp.value; draw(); }; go('Sort', () => G.pack.sort(), '', tb).title = 'Piles up what belongs together and puts it in order';
    const tc = el('div', 'pk-tools', null, M); for (const [id, name] of I.CATS) { if (id !== 'all' && !G.pack.items.some(q => I.cat(q.id) === id) && S.cat !== id) continue; const c = el('button', 'pk-chip' + (S.cat === id ? ' on' : ''), name, tc); c.onclick = () => { S.cat = id; click(); draw(); }; }
    el('h4', '', `Backpack <small>${G.pack.items.length} of ${G.pack.w * G.pack.h} squares used</small>`, M); squares(G.pack, G.pack.w, M);
    const two = el('div', '', null, M); two.style.cssText = 'display:flex;gap:16px;'; const qa = el('div', '', '<h4>Quick keys <small>drag here, or point at a thing and press 4 to 9</small></h4>', two), ba = el('div', '', '<h4>Lockbox <small>kept if you die</small></h4>', two); qa.style.flex = '6'; ba.style.flex = '4';
    const qg = el('div', 'pk-slots', null, qa); qg.style.gridTemplateColumns = 'repeat(6, 1fr)'; for (let i = 0; i < 6; i++) { const id = PU.quick[i], n = id ? G.pack.count(id) : 0, s = el('div', 'pk-s' + (id ? ' it' : '') + (id && !n ? ' dim' : ''), `<span class="k">${i + 4}</span>`, qg); s._at = { quick: i }; if (id) { s.insertBefore(image(id, null), s.firstChild); if (n > 1) el('span', 'n', n, s); s.title = `${ITEM(id).name}: right click takes it off`; s.oncontextmenu = (e) => { e.preventDefault(); PU.quick[i] = null; draw(); }; } }
    squares(G.box, G.box.w, ba);
    card(Rr); foot.innerHTML = S.box ? '<b>Right click</b> or <b>Shift + click</b> moves a pile across · <b>Ctrl + click</b> splits it · drag it where you want it' : '<b>Right click</b> uses or equips · <b>Shift + click</b> to the lockbox · <b>Ctrl + click</b> splits · <b>G</b> or drag it out of the window to drop it';
  }
  // what is picked out, in full
  function card(p) {
    let it = S.sel, grid = it && [G.pack, G.box, S.box && S.box.grid].find(g => g && g.items.includes(it)); if (!grid) { S.sel = it = null; }
    if (!it) { el('div', 'pk-card', '<p style="color:var(--dim)">Point at a thing to see what it is, how to use it and what it is for. Click it to keep it here.</p>', p); recentUses(p); return; }
    const w = words(it.id), c = el('div', 'pk-card', null, p), pc = el('div', 'pic', null, c); if (w.d.gun) el('img', '', null, pc).src = UI.gunIcon(w.d.gun, it.att); else image(it.id, pc); el('h3', '', esc(w.d.name), c); el('div', 'meta', esc(hoard(it)), c); const g = gives(w.d); if (g) el('p', '', `<span style="color:var(--green)">${g}</span>`, c); if (w.a) el('p', '', esc(w.a), c); if (w.b) el('p', '', `<label>How</label>${esc(w.b)}`, c); if (w.c) el('p', '', `<label>For</label>${esc(w.c)}`, c);
    const a = el('div', 'pk-act', null, c); if (usable(it.id)) go(w.d.gun ? 'Equip' : w.d.drink && !w.d.food ? 'Drink' : w.d.food ? 'Eat' : w.d.tool ? 'Hold' : 'Use', () => use(it, grid), 'go', a); if ((it.n || 1) > 1) go('Split', () => split(it, grid), '', a); if (grid === G.pack && !S.box) go('To lockbox', () => move(it, grid, G.box), '', a); if (grid === G.box) go('To backpack', () => move(it, grid, G.pack), '', a); if (S.box) go(grid === S.box.grid ? 'Take' : 'Put away', () => move(it, grid, grid === S.box.grid ? G.pack : S.box.grid), '', a); if ((it.n || 1) > 1) go('Drop one', () => dropIt(it, grid, 1), '', a); go('Drop', () => { dropIt(it, grid); S.sel = null; }, 'danger', a);
    if (w.d.gun) { const q = C.LIST.find(r => r.gun === w.d.gun); if (q) made(q, c); return; }
    const U = C.usesOf(it.id); if (U.length) { el('h4', '', 'Goes into', c); const u = el('div', 'pk-used', null, c); for (const q of U.slice(0, 24)) { const d = el('div', q.r ? '' : 'w', q.r ? null : esc(q.name), u); d.title = q.name + (q.d ? ' (build mode, B)' : ''); if (q.r) { image(q.pic, d); d.style.cursor = 'pointer'; d.onclick = () => { S.tab = 'craft'; S.rec = q.r; S.rcat = 'all'; S.now = false; S.rfind = ''; S.st = null; click(); draw(); }; } } if (U.length > 24) el('small', '', `and ${U.length - 24} more`, c); }
    const mk = C.makes(it.id); if (mk.length) made(mk[0], c);
  }
  const made = (r, c) => { el('h4', '', 'Can be made', c); const b = el('button', 'sm', `${esc(r.name)}${r.st ? ` · ${C.STATIONS[r.st].name}` : ' · by hand'}`, c); b.onclick = () => { S.tab = 'craft'; S.rec = r; S.rcat = 'all'; S.now = false; S.rfind = ''; S.st = null; click(); draw(); }; };
  // nothing picked out: what you could make right now
  function recentUses(p) { const S0 = C.stores(), L = C.LIST.filter(r => r.cat !== 'apart' && C.most(r, S0) > 0 && C.near(r.st)).slice(0, 8); if (!L.length) return; el('h4', '', 'You could make now', p); for (const r of L) row(r, p, S0); }

  // ---------------------------------------------------------------- tab 2: making things
  function row(r, p, S0) { const n = C.most(r, S0), near = C.near(r.st), d = el('div', 'pk-rec' + (S.rec === r && S.tab === 'craft' ? ' sel' : '') + (n && near ? '' : ' no'), null, p); image(C.pic(r), d); el('div', '', `<b>${esc(r.name)}${r.n > 1 && r.item ? ` <span style="color:var(--dim)">x${r.n}</span>` : ''}</b><small>${r.st ? C.STATIONS[r.st].name : 'By hand'}</small>`, d); el('div', 'c', n ? near ? `<b>${n}</b> can be made` : 'Go to the station' : 'Something missing', d); d.onclick = () => { S.tab = 'craft'; S.rec = r; S.qty = 1; click(); draw(); }; d.ondblclick = () => { if (C.add(r, 1)) { click(); draw(); } }; return d; }
  function craftTab(b, foot) {
    const L = el('div', 'pk-l', null, b), M = el('div', 'pk-m', null, b), Rr = el('div', 'pk-r', null, b), S0 = C.stores();
    el('h4', '', 'What to make', L); for (const [id, name] of C.CATS) { const n = C.LIST.filter(r => (id === 'all' || r.cat === id) && C.most(r, S0) > 0 && C.near(r.st)).length, c = el('button', 'pk-chip' + (S.rcat === id && !S.st ? ' on' : ''), `${name}${n ? ` <span style="float:right">${n}</span>` : ''}`, L); c.style.cssText = 'display:block;width:100%;text-align:left;margin-bottom:4px;padding:7px 10px;font-size:15px'; c.onclick = () => { S.rcat = id; S.st = null; click(); draw(); }; }
    el('h4', '', 'Stations <small>lit when one is near you</small>', L); for (const id in C.STATIONS) { const st = C.STATIONS[id], near = C.near(id), c = el('button', 'pk-chip' + (near ? ' lit' : '') + (S.st === id ? ' on' : ''), `${st.name}<small style="display:block;color:inherit;opacity:.75">${near ? 'Near you' : 'Build one with B'}</small>`, L); c.title = st.what; c.style.cssText = 'display:block;width:100%;text-align:left;margin-bottom:4px;padding:5px 10px'; c.onclick = () => { S.st = S.st === id ? null : id; click(); draw(); }; }
    const boxes = S0.length - 1; if (boxes > 0) el('small', '', `Uses what lies in ${boxes} chest${boxes > 1 ? 's' : ''} near you as well.`, L);
    const tb = el('div', 'pk-tools', null, M), inp = el('input', '', null, tb); inp.placeholder = 'Search for something to make, or for what goes into it'; inp.value = S.rfind; inp.oninput = () => { S.rfind = inp.value; draw(); }; const nw = el('button', 'pk-chip' + (S.now ? ' on' : ''), 'Can make now', tb); nw.onclick = () => { S.now = !S.now; click(); draw(); };
    const q = S.rfind.trim().toLowerCase(), list = C.LIST.filter(r => (S.st ? r.st === S.st : S.rcat === 'all' || r.cat === S.rcat) && (!q || r.name.toLowerCase().includes(q) || Object.keys(r.need).some(k => ITEM(k).name.toLowerCase().includes(q)))).map(r => [r, C.most(r, S0) > 0, !!C.near(r.st)]).filter(a => !S.now || (a[1] && a[2])); list.sort((a, c) => (c[1] && c[2]) - (a[1] && a[2]) || c[1] - a[1]);
    if (S.st) el('div', 'sub', C.STATIONS[S.st].what, M); if (!list.length) el('p', 'sub', S.now ? 'Nothing at the moment. Turn off "Can make now" to see what is missing.' : 'Nothing goes by that name.', M); for (const a of list) row(a[0], M, S0); if (!S.rec || !list.some(a => a[0] === S.rec)) { if (!S.rec || !C.byId[S.rec.id]) S.rec = list[0] && list[0][0]; }
    recipe(Rr, S0); foot.innerHTML = '<b>Double click</b> makes one · click something in the queue to take it out and get its parts back · it goes on while you play, as long as you stay near the station';
  }
  function recipe(p, S0) {
    const r = S.rec; if (r) {
      const c = el('div', 'pk-card', null, p), pc = el('div', 'pic', null, c), most = C.most(r, S0); image(C.pic(r), pc); el('h3', '', esc(r.name), c); el('div', 'meta', `${r.st ? C.STATIONS[r.st].name : 'By hand'} · ${r.t} s${r.item ? ` · makes ${r.n}` : ''}`, c); const t = r.item ? I.text(r.item) : r.gun ? I.text('g:' + r.gun) : null; if (r.desc) el('p', '', esc(r.desc), c); else if (t) { el('p', '', esc(t[0]), c); if (t[2]) el('p', '', `<label>For</label>${esc(t[2])}`, c); } if (r.also) el('p', '', `<label>And</label>${Object.entries(r.also).map(([k, n]) => `${n} ${esc(ITEM(k).name)}`).join(', ')}`, c);
      S.qty = Math.max(1, Math.min(S.qty, Math.max(1, Math.min(50, most)))); el('h4', '', 'Takes', c); for (const k in r.need) { const have = C.count(k, S0), n = r.need[k] * S.qty, d = el('div', 'pk-ing' + (have < n ? ' miss' : ''), null, c); image(k, d); el('div', '', esc(ITEM(k).name), d); el('span', '', `${have} / ${n}`, d); d.title = I.text(k)[1] || ''; }
      const qy = el('div', 'pk-qty', null, c); go('−', () => { S.qty = Math.max(1, S.qty - 1); }, '', qy); el('b', '', S.qty, qy); go('+', () => { S.qty = Math.min(Math.max(1, most), S.qty + 1); }, '', qy); go('Most', () => { S.qty = Math.max(1, Math.min(50, most)); }, '', qy);
      const ok = C.can(r, S.qty); el('div', 'pk-why', ok.ok ? '' : esc(ok.why), c); const mk = el('button', 'big primary' + (ok.ok ? '' : ' off'), r.cat === 'apart' ? 'Take apart' : r.st ? C.STATIONS[r.st].verb : 'Make', c); mk.style.cssText = 'width:100%;font-size:20px;padding:9px'; mk.onclick = () => { if (C.add(r, S.qty)) { click(); S.qty = 1; } draw(); };
    }
    el('h4', '', 'In the making', p); const Q = el('div', 'pk-queue', null, p); if (!C.queue.length) el('small', '', 'Nothing yet.', Q); C.queue.forEach((q, i) => { const d = el('div', 'q', null, Q); image(C.pic(q.r), d); if (q.n > 1) el('span', 'n', q.n, d); el('i', '', null, d); d.title = `${q.r.name}${q.wait ? ': waits until you are back at the station' : ''}. Click to take it out`; d.onclick = () => { C.cancel(i); click(); draw(); }; }); el('small', 'pk-qt', '', p); progress();
  }
  const progress = () => { const q = C.queue[0], d = root && root.querySelector('.pk-queue .q i'); if (!q || !d) return; d.style.width = Math.min(100, q.t / q.r.t * 100) + '%'; const s = root.querySelector('.pk-qt'); if (s) { const t = q.wait ? `Waits: stand at the ${C.STATIONS[q.r.st].name.toLowerCase()}` : `${q.r.name}: ${Math.ceil(q.r.t - q.t)} s`; if (s.textContent !== t) s.textContent = t; } };

  // ---------------------------------------------------------------- tab 3: what you have learned
  function skillTab(b, foot) {
    const R = G.run, M = el('div', 'pk-m', null, b), Rr = el('div', 'pk-r', null, b), T = R.tree; el('div', 'sub', `Level ${T.level} · ${T.points} point${T.points === 1 ? '' : 's'} to spend`, M); const w = el('div', 'tree', null, M);
    const show = (n) => { S.node = n; Rr.innerHTML = ''; side(); };
    for (const br of PR.BRANCHES) { const c = el('div', 'branch', `<h3 style="color:${br.color}">${br.name}</h3><small>${PR.branchSpent(T, br.id)} spent</small>`, w); c.style.setProperty('--c', br.color);
      for (let tier = 1; tier <= 5; tier++) { const rw = el('div', 'trow', null, c); for (const n of PR.NODES.filter(n => n.br === br.id && n.tier === tier).sort((x, y) => x.col - y.col)) { const r = T.skills[n.id] || 0, can = PR.canBuy(T, n), d = el('div', `node ${r ? 'has' : ''} ${r >= n.ranks ? 'max' : ''} ${can ? 'can' : ''} ${n.capstone ? 'cap' : ''}`, `<b>${esc(n.name)}</b><span>${r}/${n.ranks}</span>`, rw); d.onmouseenter = () => show(n); d.onclick = () => { if (PR.buy(T, n)) { Z.Audio.buy(); G.recomputeMods(); S.node = n; draw(); } else Z.Audio.deny(); }; } } }
    function side() {
      const n = S.node, c = el('div', 'pk-card', null, Rr); if (n) { const r = T.skills[n.id] || 0, br = PR.BRANCHES.find(q => q.id === n.br), cost = PR.nodeCost(n, r); el('h3', '', esc(n.name), c); el('div', 'meta', `${br.name} · rank ${r} of ${n.ranks}`, c); el('p', '', esc(n.desc), c); if (r < n.ranks) { el('p', '', `<label>Costs</label>${cost} point${cost > 1 ? 's' : ''}`, c); if (n.req.length) el('p', '', `<label>Needs</label>${n.req.map(id => esc(PR.byId[id].name)).join(' or ')}`, c); if (n.tier === 5) el('p', '', '<label>Needs</label>8 points in this branch', c); if (!PR.canBuy(T, n)) el('div', 'pk-why', T.points < cost ? 'Not enough points yet: you earn one each level' : 'Learn what comes before it first', c); } else el('p', '', 'Learned in full.', c); } else el('p', '', 'Point at a skill to see what it does. Click it to learn it. You earn a point each level, by fighting, searching and making things.', c);
      el('h4', '', 'Perks', Rr); const k = el('div', 'pk-card', null, Rr); if (R.pendingBoons > 0) { const g = el('button', 'sm go', `Choose a perk (${R.pendingBoons})`, k); g.onclick = () => { click(); G.onMenu('boon'); }; } if (!R.boons.length) el('p', '', 'Each level also lets you choose one of three perks, with N. They stay with you.', k).style.marginTop = '6px'; const cnt = {}; for (const q of R.boons) (cnt[q.id || q.name] = cnt[q.id || q.name] || [q, 0])[1]++; for (const key in cnt) { const [q, m] = cnt[key]; el('p', '', `<label>${esc(q.name)}${m > 1 ? ' x' + m : ''}</label>${esc(q.desc)}`, k); }
    }
    side(); foot.innerHTML = '<b>K</b> opens this from the game · <b>N</b> chooses a perk when one is ready';
  }

  // ---------------------------------------------------------------- saving, and a new world
  PU.save = () => ({ quick: PU.quick.slice(), drops: I.saveDrops(), craft: C.save() });
  PU.load = (s) => { PU.quick = new Array(6).fill(null).map((_, i) => (s && s.quick && ITEM(s.quick[i]) ? s.quick[i] : null)); I.loadDrops(s && s.drops); C.load(s && s.craft); if (!s) PU.quick = ['bandage', 'pills', 'water', 'cans', null, null]; };
  PU.clear = () => { I.clearDrops(); C.clear(); PU.load(null); };
  PU.hide = () => { if (bar && bar.style.display !== 'none') bar.style.display = 'none'; };
  let warmT = 6; PU.tick = (dt) => { if (warmT > 0 && (warmT -= dt) <= 0) PU.warm(); C.tick(dt); I.tick(dt); PU.hud(dt); };
})();
