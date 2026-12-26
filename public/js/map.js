// ============================================================================
// TACTICAL WORLD MAP / PDA ([P] / [N]) — LIVE TOPOGRAPHIC SATELLITE VIEW,
// CUSTOM CLICK-TO-DROP COMPASS WAYPOINTS, BASE POWER GRID & VEHICLE TRACKER
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const { clamp } = Z;

  const WP_COLORS = ['#38e8ff', '#ffcf48', '#ff64a8', '#78ff64', '#ff8844'];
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
      label: label || `WP-${id}`,
      color: color || WP_COLORS[(id - 1) % WP_COLORS.length],
    };
    MAP.waypoints.push(wp);
    if (MAP.waypoints.length > 8) MAP.waypoints.shift();
    if (Z.Audio && Z.Audio.pickup) Z.Audio.pickup();
    if (Z.Game && Z.Game.msg) Z.Game.msg(`Waypoint ${wp.label} pinned at (${wp.x}, ${wp.z})`);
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
    wrap.style.cssText = 'position:fixed;inset:0;z-index:42;display:none;align-items:center;justify-content:center;background:rgba(6,9,12,0.82);backdrop-filter:blur(6px);font-family:"Barlow Condensed",sans-serif;color:#ebe4d6;';
    wrap.innerHTML = `
      <div style="width:min(1080px,95vw);background:linear-gradient(180deg,rgba(16,21,26,0.97),rgba(10,13,17,0.98));border:1px solid rgba(110,190,150,0.38);box-shadow:0 24px 64px rgba(0,0,0,0.75);padding:16px 18px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:8px;">
          <div>
            <div style="font-size:11px;letter-spacing:.28em;color:#52e8a8;text-transform:uppercase;">HELIOS TACTICAL FIELD PDA · SATELLITE TOPOGRAPHY</div>
            <div style="font-size:24px;font-weight:700;letter-spacing:.08em;">SECTOR WORLD MAP & BASE COMMAND</div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button data-act="center" style="padding:6px 12px;background:rgba(82,232,168,0.14);border:1px solid rgba(82,232,168,0.45);color:#aef8d8;cursor:pointer;font:600 13px 'Barlow Condensed',sans-serif;letter-spacing:.1em;">CENTER ON ME</button>
            <button data-act="zoomin" style="padding:6px 11px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.18);color:#fff;cursor:pointer;font:700 14px monospace;">+</button>
            <button data-act="zoomout" style="padding:6px 11px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.18);color:#fff;cursor:pointer;font:700 14px monospace;">-</button>
            <button data-act="clearwp" style="padding:6px 12px;background:rgba(255,90,70,0.14);border:1px solid rgba(255,90,70,0.45);color:#ffb4aa;cursor:pointer;font:600 13px 'Barlow Condensed',sans-serif;letter-spacing:.1em;">CLEAR PINS</button>
            <button data-act="close" style="padding:6px 14px;background:rgba(255,182,72,0.18);border:1px solid rgba(255,182,72,0.6);color:#ffd89a;cursor:pointer;font:700 14px 'Barlow Condensed',sans-serif;letter-spacing:.12em;">CLOSE [P / ESC]</button>
          </div>
        </div>
        <div style="display:flex;gap:14px;align-items:stretch;">
          <div style="flex:1;position:relative;border:1px solid rgba(110,190,150,0.28);background:#091014;overflow:hidden;">
            <canvas id="tac-map-cv" width="740" height="500" style="display:block;width:100%;height:auto;cursor:crosshair;"></canvas>
            <div id="tac-map-coords" style="position:absolute;left:10px;bottom:8px;padding:3px 8px;background:rgba(6,10,14,0.78);border:1px solid rgba(255,255,255,0.12);font-size:12px;letter-spacing:.12em;color:#b8d4c8;">LMB Click: Drop Waypoint · Drag: Pan · Wheel: Zoom · RMB: Delete Pin</div>
          </div>
          <div style="width:275px;flex:none;display:flex;flex-direction:column;gap:10px;font-size:14px;">
            <div id="tac-map-info" style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);padding:10px 12px;line-height:1.45;"></div>
            <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);padding:10px 12px;flex:1;overflow:auto;max-height:225px;">
              <div style="font-size:11px;letter-spacing:.22em;color:#ffd068;margin-bottom:6px;">CUSTOM COMPASS WAYPOINTS</div>
              <div id="tac-map-wplist" style="display:flex;flex-direction:column;gap:5px;"></div>
            </div>
            <div style="background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.09);padding:8px 12px;font-size:12px;color:#b2bab4;line-height:1.5;">
              <div><span style="color:#4aa8ff;">■</span> River &nbsp;<span style="color:#d4b884;">■</span> Bridges &nbsp;<span style="color:#888c92;">■</span> Roads/Towns</div>
              <div><span style="color:#38f098;">▲</span> Story POI &nbsp;<span style="color:#ffb648;">◆</span> Trader &nbsp;<span style="color:#ff4838;">◎</span> Campaign</div>
              <div><span style="color:#58d8ff;">●</span> Power Grid &nbsp;<span style="color:#a4ff68;">▣</span> Vehicles <span id="tac-map-people"> &nbsp;<span style="color:#ff5454;">◆</span> Raiders</span></div>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    MAP._el = wrap;
    MAP._cv = wrap.querySelector('#tac-map-cv');
    MAP._ctx = MAP._cv.getContext('2d');
    MAP._infoEl = wrap.querySelector('#tac-map-info');
    MAP._wpListEl = wrap.querySelector('#tac-map-wplist');
    const coordsEl = wrap.querySelector('#tac-map-coords');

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
      if (coordsEl && sx >= 0 && sx <= cv.width && sy >= 0 && sy <= cv.height) {
        coordsEl.textContent = `GRID (${Math.round(wx)}m, ${Math.round(wz)}m) · Zoom ${MAP.zoom.toFixed(1)}x · LMB: Drop Pin · Drag: Pan · RMB: Remove Pin`;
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

  MAP.render = () => {
    if (!MAP._ctx || !Z.World) return;
    const ctx = MAP._ctx, cw = MAP._cv.width, ch = MAP._cv.height;
    const W = Z.World, P = Z.Game && Z.Game.P;
    const s = pxPerM();
    ctx.fillStyle = '#0c1518';
    ctx.fillRect(0, 0, cw, ch);

    // 1. Topographic elevation & biome relief grid (fast 10px cells)
    const step = 10;
    for (let sy = 0; sy < ch; sy += step) {
      for (let sx = 0; sx < cw; sx += step) {
        const [wx, wz] = screenToWorld(sx + step * 0.5, sy + step * 0.5, cw, ch);
        const rv = W.riverInfo ? W.riverInfo(wx, wz) : null;
        if (rv && rv.dist < rv.hw + 0.6) {
          ctx.fillStyle = rv.dist < rv.hw * 0.65 ? '#1c5c8c' : '#2b78a8';
        } else {
          const h = W.heightAt ? W.heightAt(wx, wz) : 0;
          const cx = Math.round(wx / W.CH), cz = Math.round(wz / W.CH);
          const inf = W.chunkInfo ? W.chunkInfo(cx, cz) : null;
          const shade = clamp(Math.round((h + 6) * 4.5), 0, 52);
          if (inf && (inf.biome === 'city' || inf.biome === 'town')) {
            ctx.fillStyle = `rgb(${38 + (shade >> 1)},${41 + (shade >> 1)},${45 + (shade >> 1)})`;
          } else if (inf && inf.biome === 'forest') {
            ctx.fillStyle = `rgb(${22 + (shade >> 1)},${44 + shade},${28 + (shade >> 1)})`;
          } else {
            ctx.fillStyle = `rgb(${30 + (shade >> 1)},${50 + shade},${32 + (shade >> 1)})`;
          }
          // Subtle contour lines every 2.5m elevation
          if (Math.abs(((h % 2.5) + 2.5) % 2.5) < 0.16) {
            ctx.fillStyle = 'rgba(220,235,210,0.08)';
          }
        }
        ctx.fillRect(sx, sy, step, step);
      }
    }

    // 2. Road grid & bridges across visible chunks
    const minCx = Math.floor((MAP.panX - cw * 0.5 / s) / W.CH) - 1;
    const maxCx = Math.ceil((MAP.panX + cw * 0.5 / s) / W.CH) + 1;
    const minCz = Math.floor((MAP.panZ - ch * 0.5 / s) / W.CH) - 1;
    const maxCz = Math.ceil((MAP.panZ + ch * 0.5 / s) / W.CH) + 1;
    ctx.strokeStyle = 'rgba(130,136,144,0.62)';
    ctx.lineWidth = Math.max(2, 6 * s * 0.12);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const inf = W.chunkInfo ? W.chunkInfo(cx, cz) : null;
        if (!inf) continue;
        const ox = cx * W.CH, oz = cz * W.CH;
        if (inf.roadEW) {
          const [x0, y0] = worldToScreen(ox - W.CH * 0.5, oz, cw, ch);
          const [x1, y1] = worldToScreen(ox + W.CH * 0.5, oz, cw, ch);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          // Bridge highlight over river crossing
          const rX = W.riverCenterX ? W.riverCenterX(oz) : 9999;
          if (Math.abs(rX - ox) < W.CH * 0.48) {
            const [bx, by] = worldToScreen(rX, oz, cw, ch);
            ctx.fillStyle = '#d4b884';
            ctx.fillRect(bx - 8 * MAP.zoom, by - 3 * MAP.zoom, 16 * MAP.zoom, 6 * MAP.zoom);
          }
        }
        if (inf.rail) { // round 11j: the railway, a dark line with ties across it
          const [x0, y0] = worldToScreen(ox - W.CH * 0.5, oz, cw, ch), [x1, y1] = worldToScreen(ox + W.CH * 0.5, oz, cw, ch);
          ctx.save(); ctx.strokeStyle = 'rgba(205,170,120,0.85)'; ctx.lineWidth = Math.max(1, 1.6 * MAP.zoom); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
          ctx.lineWidth = Math.max(1, 1.2 * MAP.zoom); const n = 6, h = Math.max(2, 4 * MAP.zoom); ctx.beginPath(); for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * (k + 0.5) / n; ctx.moveTo(x, y0 - h); ctx.lineTo(x, y0 + h); } ctx.stroke(); ctx.restore();
        }
        if (inf.roadNS) {
          const [x0, y0] = worldToScreen(ox, oz - W.CH * 0.5, cw, ch);
          const [x1, y1] = worldToScreen(ox, oz + W.CH * 0.5, cw, ch);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
      }
    }

    // 3. Tactical coordinate grid lines (every 40m)
    ctx.strokeStyle = 'rgba(130,210,175,0.11)';
    ctx.lineWidth = 1;
    for (let gx = Math.floor((MAP.panX - cw / s) / 40) * 40; gx <= MAP.panX + cw / s; gx += 40) {
      const [sx] = worldToScreen(gx, 0, cw, ch);
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, ch); ctx.stroke();
    }
    for (let gz = Math.floor((MAP.panZ - ch / s) / 40) * 40; gz <= MAP.panZ + ch / s; gz += 40) {
      const [, sy] = worldToScreen(0, gz, cw, ch);
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(cw, sy); ctx.stroke();
    }

    // 4. Base Structures, Power Grid Coverage Rings & Bedroll
    if (Z.Base && Z.Base.list) {
      for (const st of Z.Base.list) {
        const [sx, sy] = worldToScreen(st.x, st.z, cw, ch);
        if (st.def.powerGen > 0) {
          ctx.beginPath();
          ctx.arc(sx, sy, 16 * s, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(60,210,255,0.10)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(60,210,255,0.45)';
          ctx.stroke();
        }
        ctx.fillStyle = st.def.id === 'bedroll' ? '#48ff98' : st.def.id === 'turret' ? '#ffcf58' : '#b8d0e0';
        ctx.fillRect(sx - 2.5, sy - 2.5, 5, 5);
        if (st.def.id === 'bedroll') {
          ctx.font = '700 11px "Barlow Condensed", sans-serif';
          ctx.fillText('BEDROLL', sx + 6, sy + 4);
        }
      }
    }

    // 5. Parked / Drivable Vehicles
    if (Z.Vehicles && Z.Vehicles.list) {
      for (const v of Z.Vehicles.list) {
        if (!v.alive) continue;
        const [sx, sy] = worldToScreen(v.pos.x, v.pos.z, cw, ch);
        ctx.fillStyle = v.state === 'drivable' ? '#a4ff68' : '#e8a248';
        ctx.fillRect(sx - 4, sy - 3, 8, 6);
        ctx.font = '600 10px "Barlow Condensed", sans-serif';
        ctx.fillText((v.kind || 'VEH').toUpperCase(), sx + 6, sy + 3);
      }
    }

    // 6. Guaranteed + Discovered Story POIs & Radio Tower
    const knownPois = [
      { x: -40, z: -40, tag: 'HELIOS BIO-LAB', color: '#38f098' },
      { x: 0, z: -80, tag: 'BRAVO CONVOY', color: '#98d868' },
      { x: -80, z: 0, tag: 'ROUTE 9 GAS', color: '#ffb648' },
      { x: 0, z: -120, tag: 'RADIO TOWER', color: '#ff4838' },
    ];
    if (Z.POIs && Z.POIs.list) {
      for (const p of Z.POIs.list) {
        if (!knownPois.some(k => Math.hypot(k.x - p.x, k.z - p.z) < 12)) {
          knownPois.push({ x: p.x, z: p.z, tag: p.tag, color: p.color });
        }
      }
    }
    for (const p of knownPois) {
      const [sx, sy] = worldToScreen(p.x, p.z, cw, ch);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx - 5.5, sy + 5); ctx.lineTo(sx + 5.5, sy + 5); ctx.closePath(); ctx.fill();
      ctx.font = '700 11px "Barlow Condensed", sans-serif';
      ctx.fillText(p.tag, sx + 8, sy + 4);
    }

    // 7. Trader Outposts
    if (Z.Stations && Z.Stations.traders) {
      const open = Z.Stations.isTraderOpen ? Z.Stations.isTraderOpen() : true;
      for (const tr of Z.Stations.traders) {
        const [sx, sy] = worldToScreen(tr.pos.x, tr.pos.z, cw, ch);
        ctx.fillStyle = open ? '#ffb648' : '#a86a42';
        ctx.beginPath(); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 6, sy); ctx.lineTo(sx, sy + 6); ctx.lineTo(sx - 6, sy); ctx.closePath(); ctx.fill();
        ctx.font = '700 11px "Barlow Condensed", sans-serif';
        ctx.fillText(open ? 'TRADER (OPEN)' : 'TRADER (CLOSED)', sx + 8, sy + 4);
      }
    }

    // 8. Active Campaign Objective Ring
    if (Z.Campaign && Z.Campaign.active) {
      const act = Z.Campaign.current();
      if (act && act.target) {
        const [sx, sy] = worldToScreen(act.target.x, act.target.z, cw, ch);
        ctx.strokeStyle = act.target.color || '#ff4838';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sx, sy, 13, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(sx, sy, 19, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // 9. Three-Tier Human Factions + Migrating Zombie Hordes + Global Heat Rings
    if (Z.Eco) {
      // Global acoustic heat pulses
      for (const h of (Z.Eco.heatSources || [])) {
        const [sx, sy] = worldToScreen(h.x, h.z, cw, ch);
        ctx.strokeStyle = 'rgba(255,176,72,0.36)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(sx, sy, Math.max(6, h.radius * s), 0, Math.PI * 2); ctx.stroke();
      }
      // Off-screen migrating zombie hordes
      for (const hr of (Z.Eco.hordes || [])) {
        const [sx, sy] = worldToScreen(hr.x, hr.z, cw, ch);
        ctx.fillStyle = hr.state === 'drawn_to_heat' ? 'rgba(255,95,45,0.28)' : 'rgba(220,42,42,0.22)';
        ctx.strokeStyle = hr.state === 'materialized' ? '#ff3838' : '#ff7b4a'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff9884'; ctx.font = '700 10px "Barlow Condensed", sans-serif';
        ctx.fillText(`${hr.id} (${hr.size}z)`, sx + 12, sy + 3);
      }
    }
    if (Z.NPCs) {
      for (const r of (Z.NPCs.raiders || [])) {
        if (!r.alive) continue;
        const [sx, sy] = worldToScreen(r.pos.x, r.pos.z, cw, ch);
        ctx.fillStyle = r.nemesisId ? '#ff2a55' : '#ff4444';
        ctx.beginPath(); ctx.arc(sx, sy, r.nemesisId ? 6 : 4, 0, Math.PI * 2); ctx.fill();
        if (r.nemesisId) {
          ctx.strokeStyle = '#ffd070'; ctx.lineWidth = 1.6; ctx.stroke();
          ctx.font = '700 10px "Barlow Condensed", sans-serif';
          ctx.fillText(r.name.toUpperCase(), sx + 8, sy + 3);
        }
      }
      for (const m of (Z.NPCs.militia || [])) {
        if (!m.alive) continue;
        const [sx, sy] = worldToScreen(m.pos.x, m.pos.z, cw, ch);
        ctx.fillStyle = '#f2b84b';
        ctx.beginPath(); ctx.arc(sx, sy, m.nemesisId ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.font = '700 10px "Barlow Condensed", sans-serif';
        ctx.fillText(m.nemesisId ? m.name.toUpperCase() : 'MILITIA', sx + 7, sy + 3);
      }
      for (const al of (Z.NPCs.allies || [])) {
        if (!al.alive) continue;
        const [sx, sy] = worldToScreen(al.pos.x, al.pos.z, cw, ch);
        const prof = al.nemesisId && Z.Nemesis ? Z.Nemesis.get(al.nemesisId) : null;
        ctx.fillStyle = (prof && prof.relationTag === 'BLOOD_FEUD') ? '#ff2a85' : (al.recruited ? '#44e8ff' : '#52e09b');
        ctx.beginPath(); ctx.arc(sx, sy, al.nemesisId ? 6 : 5, 0, Math.PI * 2); ctx.fill();
        ctx.font = '700 10px "Barlow Condensed", sans-serif';
        ctx.fillText((prof && prof.relationTag === 'BLOOD_FEUD') ? `FEUD: ${al.name.toUpperCase()}` : (al.recruited ? al.name.toUpperCase() : (al.rescueTarget ? 'SOS SURVIVOR' : 'SURVIVOR')), sx + 7, sy + 3);
      }
    }
    // Zombified Named Nemeses roaming with the horde!
    if (Z.Zombies && Z.Zombies.list) {
      for (const zb of Z.Zombies.list) {
        if (!zb.alive || !zb.nemesisId) continue;
        const [sx, sy] = worldToScreen(zb.pos.x, zb.pos.z, cw, ch);
        ctx.fillStyle = '#99ff33'; ctx.strokeStyle = '#ff3838'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(sx, sy, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = '700 10px "Barlow Condensed", sans-serif';
        ctx.fillText(zb.nemesisName || '☠ INFECTED NEMESIS', sx + 9, sy + 3);
      }
    }

    // 10. Custom Waypoints
    for (const wp of MAP.waypoints) {
      const [sx, sy] = worldToScreen(wp.x, wp.z, cw, ch);
      ctx.strokeStyle = wp.color; ctx.fillStyle = wp.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(sx, sy, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.font = '700 12px "Barlow Condensed", sans-serif';
      ctx.fillText(wp.label, sx + 9, sy + 4);
    }

    // 11. Player Position + Facing Cone
    if (P) {
      const [px, py] = worldToScreen(P.pos.x, P.pos.z, cw, ch);
      const fwdAng = -P.yaw - Math.PI * 0.5;
      ctx.fillStyle = 'rgba(255,220,120,0.18)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, 34, fwdAng - 0.45, fwdAng + 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffcf58'; ctx.lineWidth = 2; ctx.stroke();
    }

    // Side status panel & Waypoint list
    if (MAP._infoEl) {
      const act = Z.Campaign && Z.Campaign.active ? Z.Campaign.current() : null;
      const ps = Z.Structural ? Z.Structural.powerStats : { generators: 0, capacity: 0, load: 0 };
      const allies = Z.NPCs ? Z.NPCs.allies.filter(a => a.alive && a.recruited) : [];
      const tOpen = Z.Stations && Z.Stations.isTraderOpen ? Z.Stations.isTraderOpen() : true;
      const nobody = !!(Z.NPCs && Z.NPCs.none && Z.NPCs.none());
      const ecoBlock = Z.Eco && !nobody ? (() => {
        const c = Z.Eco.getCounts();
        const nm = Z.Nemesis ? (() => {
          const all = Z.Nemesis.list();
          const alliesN = all.filter(p => p.relationTag === 'SWORN_ALLY' && p.status === 'active').length;
          const feudN = all.filter(p => p.relationTag === 'BLOOD_FEUD' && (p.status === 'active' || p.status === 'escaped')).length;
          const zomN = all.filter(p => p.status === 'zombified').length;
          return `<div><b>Nemesis Ranks:</b> ${all.filter(p => p.status === 'active' || p.status === 'escaped').length} Active · ${alliesN} Sworn · ${feudN} Feud · ${zomN} ☠ Infected</div>`;
        })() : '';
        return `<div style="margin-top:6px;padding-top:5px;border-top:1px solid rgba(255,255,255,0.1);">
          <div><b>World Ratio:</b> Z ${c.pct.zombies}% · W ${c.pct.wildlife}% · H ${c.pct.humans}% <span style="opacity:.65">[F4 Hierarchy]</span></div>
          <div><b>Survivors:</b> ${Z.Eco.getRep('survivors')} (${Z.Eco.getStance('survivors')}) · <b>Militia:</b> ${Z.Eco.getRep('militia')} (${Z.Eco.getStance('militia')})</div>${nm}
        </div>`;
      })() : '';
      MAP._infoEl.innerHTML = `
        <div style="font-size:11px;letter-spacing:.22em;color:#52e8a8;margin-bottom:4px;">MISSION & BASE COMMAND</div>
        ${act ? `<div><b style="color:#ffd068;">${act.code}:</b> ${act.title}</div><div style="font-size:12px;color:#b8c2bc;margin-bottom:6px;">${act.desc}</div>` : '<div><b>Arcade Mode</b> — Survive & Extract</div>'}
        ${nobody ? '' : `<div><b>Trader Outpost:</b> <span style="color:${tOpen ? '#78ff98' : '#ff8a64'};">${tOpen ? 'OPEN (06:00-22:00)' : 'CLOSED (Reopens 06:00)'}</span></div>`}
        <div><b>Power Grid:</b> ${ps.generators} Gen · ${ps.load}/${ps.capacity}W</div>
        <div><b>Bedroll Spawn:</b> ${Z.Base && Z.Base.bedroll ? '<span style="color:#78ff98;">ACTIVE</span>' : '<span style="color:#aaa;">None placed</span>'}</div>
        ${nobody ? '' : `<div><b>Squad Allies:</b> ${allies.length ? allies.map(a => `${a.name} (${a.order.toUpperCase()})`).join(', ') : 'None recruited'}</div>`}${ecoBlock}`;
      if (MAP._legendPeople) MAP._legendPeople.style.display = nobody ? 'none' : '';
    }
    if (MAP._wpListEl) {
      MAP._wpListEl.innerHTML = MAP.waypoints.length
        ? MAP.waypoints.map(w => {
          const dist = P ? Math.round(Math.hypot(w.x - P.pos.x, w.z - P.pos.z)) : 0;
          return `<div style="display:flex;align-items:center;justify-content:space-between;background:rgba(255,255,255,0.04);padding:4px 7px;border-left:3px solid ${w.color};">
            <span><b style="color:${w.color};">${w.label}</b> (${w.x}, ${w.z}) · ${dist}m</span>
            <button data-rm="${w.id}" style="background:none;border:none;color:#ff8478;cursor:pointer;font:700 13px sans-serif;">×</button>
          </div>`;
        }).join('')
        : '<div style="color:#86908a;font-size:13px;">Click anywhere on the map to pin a custom compass waypoint.</div>';
      MAP._wpListEl.querySelectorAll('[data-rm]').forEach(btn => {
        btn.onclick = () => MAP.removeWaypoint(parseInt(btn.getAttribute('data-rm'), 10));
      });
    }
  };
})();
