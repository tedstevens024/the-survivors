// ============================================================================
// FULL GRAPHICS, AUDIO & CONTROLS SETTINGS MENU + KEYBIND REMAPPER
// Persisted to localStorage; applies live without restarting!
// ============================================================================
(() => {
  'use strict';
  const Z = window.Z;
  const STORE_KEY = 'deadzone_settings_v2';

  const DEFAULT_KEYS = {
    forward: 'KeyW',
    back: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    sprint: 'ShiftLeft',
    crouch: 'KeyC',
    jump: 'Space',
    reload: 'KeyR',
    use: 'KeyF',
    map: 'KeyP',
    mapAlt: 'KeyN',
    build: 'KeyB',
    melee: 'KeyV',
    meleeCycle: 'KeyM',
    flashlight: 'KeyL',
    laser: 'KeyT',
    pack: 'Tab',
    skills: 'KeyK',
    trunk: 'KeyJ',
    stability: 'KeyH',
    upgrade: 'KeyU',
    grenade: 'KeyG',
    inspect: 'KeyI',
  };

  const KEY_LABELS = {
    forward: 'Move Forward',
    back: 'Move Backward',
    left: 'Strafe Left',
    right: 'Strafe Right',
    sprint: 'Sprint / Boost',
    crouch: 'Crouch / Slide / Vehicle Cam',
    jump: 'Jump / Vault / Handbrake',
    reload: 'Reload Weapon',
    use: 'Interact / Loot / Drive / Orders',
    map: 'Tactical World Map (PDA)',
    build: 'Toggle Build Mode',
    melee: 'Swing 3D Melee Tool',
    meleeCycle: 'Cycle 3D Melee Tool',
    flashlight: 'Tactical Flashlight / Headlights',
    laser: 'Tactical Laser Sight',
    pack: 'Backpack & 3D Workbench',
    skills: 'In-Run Skill Tree',
    trunk: 'Vehicle Trunk Storage',
    stability: 'Structural Stability Overlay',
    upgrade: 'Upgrade Structure Tier',
    grenade: 'Throw Grenade',
    inspect: 'Inspect Weapon',
  };

  function defaults() {
    return {
      // Graphics
      fov: 80,
      renderScale: 1.0,
      shadows: 'high', // 'off' | 'low' | 'high'
      csm: true,
      pom: true,
      ssao: true,
      skyLight: true,
      turf: true,
      ssr: true,
      godRays: true,
      firstSteps: true,
      motionBlur: true,
      dof: true,
      lensFx: true,
      bloom: true,
      fxaa: true,
      taa: true,
      dynRes: true,
      groundDetail: true,
      flashShadow: true,
      physSky: true,
      farLand: true,
      autoExposure: true,
      // Audio
      masterVol: 0.82,
      sfxVol: 0.85,
      musicVol: 0.45,
      radioVol: 0.85,
      // Controls
      sens: 1.0,
      invertY: false,
      adsToggle: false,
      keys: { ...DEFAULT_KEYS },
    };
  }

  const S = (Z.Settings = {
    data: defaults(),
    open: false,
    _tab: 'graphics',
    _rebindAct: null,
    _el: null,
    DEFAULT_KEYS,
    KEY_LABELS,
  });

  S.load = () => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = defaults();
        S.data = Object.assign(def, parsed, { keys: Object.assign({}, DEFAULT_KEYS, parsed.keys || {}) });
      }
    } catch (e) {}
    return S.data;
  };

  S.save = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S.data)); } catch (e) {}
  };

  S.resetDefaults = () => {
    S.data = defaults();
    S.save();
    S.apply();
    if (S.open) renderModal();
  };

  S.keyCode = (action) => (S.data.keys && S.data.keys[action]) || DEFAULT_KEYS[action];
  S.keyMatches = (action, code) => {
    if (!code) return false;
    if (code === S.keyCode(action)) return true;
    if (action === 'map' && code === (S.data.keys.mapAlt || 'KeyN')) return true;
    if (action === 'sprint' && code === 'ShiftRight') return true;
    return false;
  };
  S.prettyKey = (code) => {
    if (!code) return '—';
    return code.replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', 'L-SHIFT').replace('Space', 'SPACE').replace('Tab', 'TAB');
  };

  S.apply = () => {
    const d = S.data, G = Z.Game;
    if (G && G.save && G.save.settings) {
      G.save.settings.fov = d.fov;
      G.save.settings.sens = d.sens;
      G.save.settings.invert = d.invertY;
      G.save.settings.vol = d.masterVol * d.sfxVol;
      G.save.settings.music = d.masterVol * d.musicVol;
    }
    if (G && G.cam) {
      G.cam.fov = d.fov;
      G.cam.updateProjectionMatrix();
    }
    if (G && G.renderer) {
      const r = G.renderer;
      r.shadowMap.enabled = d.shadows !== 'off';
      r._csmEnabled = !!d.csm;
      r._pomEnabled = !!d.pom;
      r._flashShadowEnabled = !!d.flashShadow;
      r._softShadows = d.shadows === 'high' || d.shadows === 'ultra';
      if (Z.World && Z.World.moon && Z.World.moon.shadow) {
        const sz = d.shadows === 'low' ? 1024 : d.shadows === 'ultra' ? 4096 : 2048;
        Z.World.moon.shadow.mapSize.set(sz, sz);
      }
      const pr = Math.min(window.devicePixelRatio || 1, 2) * clampNum(d.renderScale, 0.7, 1.0);
      r.setPixelRatio(pr);
      if (G.resize) G.resize(); else if (G.post) G.post.setSize(window.innerWidth, window.innerHeight);
    }
    { // the sky's light and the short grass; the game may leave either out for a while when the frame rate sinks (game.js, adapt)
      const sl = G && G.renderer && G.renderer.skylight, on = d.skyLight !== false && !G.noSky; if (sl && sl.on !== on) { sl.on = on; if (on && G.primeLight) G.primeLight(); }
      if (Z.Turf && Z.Turf.setOn) Z.Turf.setOn(d.turf !== false && !(G && G.noTurf));
    }
    if (Z.World) Z.World.physSky = !!d.physSky;
    if (Z.Farland) Z.Farland.on = d.farLand !== false;
    if (Z.World && Z.World.setClutter) Z.World.setClutter(d.groundDetail !== false);
    if (G && G.post) {
      G.post.bloomOn = !!d.bloom;
      G.post.autoExp = !!d.autoExposure;
      G.post.taaOn = !!d.taa;
      if (G.post.dyn) G.post.dyn.on = !!d.dynRes;
      const u = G.post.grade && G.post.grade.uniforms;
      if (u) {
        if (u.uFxaaOn) u.uFxaaOn.value = d.fxaa && !d.taa ? 1 : 0; // TAA already smooths edges
        if (u.uSsaoOn) u.uSsaoOn.value = d.ssao && !(Z.Game && Z.Game.noAO) ? 1 : 0;
        if (u.uSsrOn) u.uSsrOn.value = d.ssr ? 1 : 0;
        if (u.uGodRaysOn) u.uGodRaysOn.value = d.godRays ? 1 : 0;
        if (u.uMotionOn) u.uMotionOn.value = d.motionBlur ? 1 : 0;
        if (u.uDofOn) u.uDofOn.value = d.dof ? 1 : 0;
        if (u.uLensOn) u.uLensOn.value = d.lensFx ? 1 : 0;
      }
    }
    if (Z.Audio && Z.Audio.setVolume) {
      Z.Audio.setVolume(d.masterVol * d.sfxVol, d.masterVol * d.musicVol);
    }
  };

  function clampNum(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // Overhaul 5: one-click quality presets (Ultra: 4096 shadow maps and everything on)
  const PRESETS = {
    low: { motionBlur: false, dof: false, lensFx: true, groundDetail: false, renderScale: 0.8, shadows: 'low', csm: false, pom: false, ssao: false, skyLight: false, turf: false, ssr: false, godRays: false, bloom: true, fxaa: true, taa: false, dynRes: true, flashShadow: false, physSky: true, autoExposure: true, farLand: true },
    medium: { motionBlur: false, dof: true, lensFx: true, groundDetail: true, renderScale: 0.9, shadows: 'low', csm: true, pom: false, ssao: true, skyLight: true, turf: true, ssr: false, godRays: true, bloom: true, fxaa: false, taa: true, dynRes: true, flashShadow: false, physSky: true, autoExposure: true, farLand: true },
    high: { motionBlur: true, dof: true, lensFx: true, groundDetail: true, renderScale: 1.0, shadows: 'high', csm: true, pom: true, ssao: true, skyLight: true, turf: true, ssr: true, godRays: true, bloom: true, fxaa: false, taa: true, dynRes: true, flashShadow: true, physSky: true, autoExposure: true, farLand: true },
    ultra: { motionBlur: true, dof: true, lensFx: true, groundDetail: true, renderScale: 1.0, shadows: 'ultra', csm: true, pom: true, ssao: true, skyLight: true, turf: true, ssr: true, godRays: true, bloom: true, fxaa: false, taa: true, dynRes: true, flashShadow: true, physSky: true, autoExposure: true, farLand: true },
  };
  S.PRESETS = PRESETS;
  S.presetName = () => Object.keys(PRESETS).reverse().find(n => Object.keys(PRESETS[n]).every(k => S.data[k] === PRESETS[n][k])) || 'your own settings'; // which of them is on now
  S.applyPreset = (name) => {
    const p = PRESETS[name]; if (!p) return;
    Object.assign(S.data, p); S.save(); S.apply(); if (S.open) renderModal();
  };

  function ensureModal() {
    if (S._el || typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.id = 'dz-settings-modal';
    el.style.cssText = 'position:fixed;inset:0;z-index:48;display:none;align-items:center;justify-content:center;background:rgba(5,7,10,0.84);backdrop-filter:blur(7px);font-family:"Barlow Condensed",sans-serif;color:#ebe4d6;';
    document.body.appendChild(el);
    S._el = el;

    window.addEventListener('keydown', (e) => {
      if (!S.open || !S._rebindAct) return;
      e.preventDefault(); e.stopPropagation();
      if (e.code === 'Escape') { S._rebindAct = null; renderModal(); return; }
      const act = S._rebindAct;
      // Clear duplicate binding if another action held this key
      for (const k in S.data.keys) if (k !== act && S.data.keys[k] === e.code) S.data.keys[k] = '';
      S.data.keys[act] = e.code;
      S._rebindAct = null;
      S.save();
      S.apply();
      renderModal();
    }, true);
  }

  function renderModal() {
    if (!S._el) return;
    const d = S.data, tab = S._tab;
    const tabBtn = (id, label) => `<button data-tab="${id}" style="padding:8px 18px;background:${tab === id ? 'rgba(255,182,72,0.22)' : 'rgba(255,255,255,0.04)'};border:1px solid ${tab === id ? 'rgba(255,182,72,0.8)' : 'rgba(255,255,255,0.12)'};color:${tab === id ? '#ffd894' : '#b8b4aa'};cursor:pointer;font:700 15px 'Barlow Condensed',sans-serif;letter-spacing:.14em;text-transform:uppercase;">${label}</button>`;
    const sliderRow = (id, label, min, max, step, val, fmt) => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.07);">
        <span style="font-size:16px;">${label}</span>
        <div style="display:flex;align-items:center;gap:12px;">
          <input type="range" data-num="${id}" min="${min}" max="${max}" step="${step}" value="${val}" style="width:200px;accent-color:#ffb648;">
          <b style="width:52px;text-align:right;color:#ffd078;">${fmt(val)}</b>
        </div>
      </div>`;
    const toggleRow = (id, label, val, note = '') => `
      <label style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.07);cursor:pointer;">
        <div><div style="font-size:16px;">${label}</div>${note ? `<div style="font-size:12px;color:#8e9692;">${note}</div>` : ''}</div>
        <input type="checkbox" data-bool="${id}" ${val ? 'checked' : ''} style="width:18px;height:18px;accent-color:#52e8a8;cursor:pointer;">
      </label>`;

    let body = '';
    if (tab === 'graphics') {
      body = `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.07);">
          <span style="font-size:16px;">Quality Preset</span>
          <div style="display:flex;gap:6px;">
            ${Object.keys(PRESETS).map(q => `<button data-preset="${q}" style="padding:4px 12px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.15);color:#fff;cursor:pointer;text-transform:uppercase;font:600 13px 'Barlow Condensed',sans-serif;">${q}</button>`).join('')}
          </div>
        </div>
        ${sliderRow('fov', 'Field of View (FOV)', 60, 110, 1, d.fov, v => v + '°')}
        ${sliderRow('renderScale', 'Resolution Scale', 0.75, 1.0, 0.05, d.renderScale, v => Math.round(v * 100) + '%')}
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.07);">
          <span style="font-size:16px;">Shadow Map Quality</span>
          <div style="display:flex;gap:6px;">
            ${['off', 'low', 'high', 'ultra'].map(q => `<button data-sh="${q}" style="padding:4px 12px;background:${d.shadows === q ? 'rgba(255,182,72,0.24)' : 'rgba(255,255,255,0.05)'};border:1px solid ${d.shadows === q ? '#ffb648' : 'rgba(255,255,255,0.15)'};color:#fff;cursor:pointer;text-transform:uppercase;font:600 13px 'Barlow Condensed',sans-serif;">${q}</button>`).join('')}
          </div>
        </div>
        ${toggleRow('csm', '2-Cascade Shadow Maps (CSM)', d.csm, 'Razor-sharp near shadows + distant landscape shadows')}
        ${toggleRow('taa', 'Temporal Anti-Aliasing (TAA)', d.taa, 'Clean, steady edges on grass, wires and fences (FXAA is skipped while on)')}
        ${toggleRow('dynRes', 'Dynamic Resolution', d.dynRes, 'Lowers the 3D resolution a little when the frame rate drops below about 50')}
        ${toggleRow('groundDetail', 'Ground Detail', d.groundDetail, 'Wild flowers and pebbles on the ground')}
        ${toggleRow('turf', 'Turf', d.turf, 'Short grass that covers lawns and fields blade by blade')}
        ${toggleRow('flashShadow', 'Real-Time Flashlight Shadows', d.flashShadow, 'Dynamic perspective spotlight shadows inside bunkers & night')}
        ${toggleRow('pom', 'Parallax Occlusion Mapping (POM)', d.pom, '3D micro-relief on 1024px brick mortar, asphalt & bark')}
        ${toggleRow('skyLight', 'Sky Light', d.skyLight, 'Daylight finds its way in through windows and doors, and fades deeper inside')}
        ${toggleRow('ssao', 'Contact Shading (GTAO)', d.ssao, 'Soft shade in corners, folds and where things touch the ground')}
        ${toggleRow('ssr', 'Screen-Space Reflections (SSR)', d.ssr, 'Reflective wet roads, puddles & flowing river water')}
        ${toggleRow('physSky', 'Physically Based Sky & Height Fog', d.physSky, 'Real sky colours from scattering, lit clouds, mist in low ground')}
        ${toggleRow('farLand', 'Distant Land', d.farLand, 'Hills, woods and towns drawn out to about 640 m instead of fog')}
        ${toggleRow('autoExposure', 'Eye Adaptation', d.autoExposure, 'Exposure follows how bright the view is; colour fades in the dark')}
        ${toggleRow('godRays', 'Volumetric Sun God Rays', d.godRays, 'Crepuscular light shafts through trees & buildings')}
        ${toggleRow('motionBlur', 'Motion Blur', d.motionBlur, 'Blur from turning and moving the camera (the gun stays sharp)')}
        ${toggleRow('firstSteps', 'First Steps', d.firstSteps !== false, 'Survival: what to do next, one line at a time, until you know your way')}
        ${toggleRow('dof', 'Depth of Field', d.dof, 'Aiming focuses on the target and softens what is behind it; menus blur the world')}
        ${toggleRow('lensFx', 'Lens Effects', d.lensFx, 'Colour fringes at the edges, and a blurred double image when badly hurt')}
        ${toggleRow('bloom', 'Anamorphic Cinema Bloom & Lens Dirt', d.bloom, 'Horizontal flares on headlights, fire & muzzle flashes')}
        ${toggleRow('fxaa', 'FXAA 3.11 Edge Anti-Aliasing', d.fxaa, 'Smooths polygon edges on weapons, foliage & architecture')}`;
    } else if (tab === 'audio') {
      body = `
        ${sliderRow('masterVol', 'Master Volume', 0, 1, 0.02, d.masterVol, v => Math.round(v * 100) + '%')}
        ${sliderRow('sfxVol', 'SFX / Gunshots / Foley', 0, 1, 0.02, d.sfxVol, v => Math.round(v * 100) + '%')}
        ${sliderRow('musicVol', '4-Stem Adaptive Music', 0, 1, 0.02, d.musicVol, v => Math.round(v * 100) + '%')}
        ${sliderRow('radioVol', 'Tactical Radio Comms', 0, 1, 0.02, d.radioVol, v => Math.round(v * 100) + '%')}
        <div style="margin-top:12px;padding:10px 12px;background:rgba(82,232,168,0.08);border:1px solid rgba(82,232,168,0.28);font-size:14px;color:#bde8d6;">
          100% Procedural Web Audio DSP: Room-size Convolution Reverb (Outdoor / Indoor / Bio-Lab Bunker), closed Vehicle Cabin muffle, supersonic bullet cracks & material-tuned brass casing clinks.
        </div>`;
    } else if (tab === 'perf') {
      body = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;padding:4px 0 10px;">
          <span style="font-size:15px;color:#b8b4aa;">How fast the game has been running, and what the slowest frames were busy with. Play for a minute or two first, then copy it.</span>
          <button data-act="perfcopy" style="flex:none;padding:8px 18px;background:rgba(82,232,168,0.18);border:1px solid rgba(82,232,168,0.6);color:#d6fff0;cursor:pointer;font:700 15px 'Barlow Condensed',sans-serif;letter-spacing:.1em;">COPY REPORT</button>
        </div>
        <pre id="perf-text" style="margin:0;padding:12px;max-height:46vh;overflow:auto;background:rgba(0,0,0,0.35);border:1px solid rgba(255,255,255,0.1);font:13px/1.45 Consolas,Menlo,monospace;color:#dfe6e2;white-space:pre-wrap;user-select:text;"></pre>`;
    } else {
      body = `
        ${sliderRow('sens', 'Mouse Sensitivity', 0.2, 3.0, 0.05, d.sens, v => v.toFixed(2) + 'x')}
        ${toggleRow('invertY', 'Invert Look Y-Axis', d.invertY)}
        ${toggleRow('adsToggle', 'Toggle Aim Down Sights (instead of Hold)', d.adsToggle)}
        <div style="font-size:12px;letter-spacing:.22em;color:#ffd068;margin:10px 0 6px;">KEYBIND REMAPPER — CLICK ANY BIND AND PRESS NEW KEY</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;max-height:280px;overflow:auto;padding-right:4px;">
          ${Object.keys(KEY_LABELS).map(act => {
            const waiting = S._rebindAct === act;
            return `<div style="display:flex;align-items:center;justify-content:space-between;padding:5px 8px;background:rgba(255,255,255,0.03);border:1px solid ${waiting ? '#52e8a8' : 'rgba(255,255,255,0.08)'};">
              <span style="font-size:14px;">${KEY_LABELS[act]}</span>
              <button data-rebind="${act}" style="min-width:78px;padding:3px 8px;background:${waiting ? 'rgba(82,232,168,0.28)' : 'rgba(255,182,72,0.14)'};border:1px solid ${waiting ? '#52e8a8' : 'rgba(255,182,72,0.45)'};color:#fff;cursor:pointer;font:700 13px monospace;">${waiting ? 'PRESS KEY...' : S.prettyKey(S.keyCode(act))}</button>
            </div>`;
          }).join('')}
        </div>`;
    }

    S._el.innerHTML = `
      <div style="width:min(760px,94vw);max-height:90vh;overflow:auto;background:linear-gradient(180deg,rgba(18,22,27,0.98),rgba(11,13,17,0.99));border:1px solid rgba(255,182,72,0.42);box-shadow:0 24px 64px rgba(0,0,0,0.8);padding:18px 22px;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:10px;">
          <div>
            <div style="font-size:11px;letter-spacing:.28em;color:#ffb648;">CUSTOM WEBGL2 ENGINE CONFIGURATION</div>
            <div style="font-size:26px;font-weight:700;letter-spacing:.08em;">SETTINGS & KEYBINDS</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button data-act="crashlog" style="padding:7px 13px;margin-right:8px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.25);color:#ddd;cursor:pointer;font:600 13px 'Barlow Condensed',sans-serif;letter-spacing:.1em;">COPY CRASH LOG</button>
            <button data-act="reset" style="padding:7px 13px;background:rgba(255,90,70,0.14);border:1px solid rgba(255,90,70,0.48);color:#ffb4aa;cursor:pointer;font:600 13px 'Barlow Condensed',sans-serif;letter-spacing:.1em;">RESET DEFAULTS</button>
            <button data-act="close" style="padding:7px 16px;background:rgba(255,182,72,0.22);border:1px solid rgba(255,182,72,0.7);color:#ffe0a4;cursor:pointer;font:700 14px 'Barlow Condensed',sans-serif;letter-spacing:.12em;">APPLY & CLOSE</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;">
          ${tabBtn('graphics', 'Graphics & Shaders')}
          ${tabBtn('audio', 'Procedural Audio')}
          ${tabBtn('controls', 'Controls & Keybinds')}
          ${tabBtn('perf', 'Performance')}
        </div>
        <div>${body}</div>
      </div>`;

    S._el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S._tab = b.getAttribute('data-tab'); S._rebindAct = null; renderModal(); });
    S._el.querySelectorAll('[data-act="close"]').forEach(b => b.onclick = () => S.toggle(false));
    S._el.querySelectorAll('[data-act="reset"]').forEach(b => b.onclick = () => S.resetDefaults());
    S._el.querySelectorAll('[data-act="crashlog"]').forEach(b => b.onclick = () => {
      const txt = Z.Diag ? Z.Diag.text() : 'no log';
      const done = () => { b.textContent = 'COPIED'; setTimeout(() => { b.textContent = 'COPY CRASH LOG'; }, 1500); };
      try { navigator.clipboard.writeText(txt).then(done, () => { prompt('Crash log', txt); }); } catch (e) { prompt('Crash log', txt); }
    });
    { const pt = S._el.querySelector('#perf-text'); if (pt && Z.Perf) pt.textContent = Z.Perf.text(); }
    S._el.querySelectorAll('[data-act="perfcopy"]').forEach(b => b.onclick = () => Z.Perf.copy(ok => { b.textContent = ok ? 'COPIED' : 'SELECT THE TEXT AND PRESS CTRL+C'; setTimeout(() => { b.textContent = 'COPY REPORT'; }, 2500); }));
    S._el.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => S.applyPreset(b.getAttribute('data-preset')));
    S._el.querySelectorAll('[data-sh]').forEach(b => b.onclick = () => { S.data.shadows = b.getAttribute('data-sh'); S.save(); S.apply(); renderModal(); });
    S._el.querySelectorAll('[data-num]').forEach(inp => {
      inp.oninput = () => {
        const k = inp.getAttribute('data-num');
        S.data[k] = parseFloat(inp.value);
        S.save(); S.apply();
        const b = inp.parentElement && inp.parentElement.querySelector('b');
        if (b) b.textContent = k === 'fov' ? S.data[k] + '°' : k === 'sens' ? S.data[k].toFixed(2) + 'x' : Math.round(S.data[k] * 100) + '%';
      };
    });
    S._el.querySelectorAll('[data-bool]').forEach(inp => {
      inp.onchange = () => { S.data[inp.getAttribute('data-bool')] = inp.checked; S.save(); S.apply(); };
    });
    S._el.querySelectorAll('[data-rebind]').forEach(b => {
      b.onclick = () => { S._rebindAct = b.getAttribute('data-rebind'); renderModal(); };
    });
  }

  S.toggle = (force = !S.open) => {
    ensureModal();
    S.open = !!force;
    S._rebindAct = null;
    if (S._el) S._el.style.display = S.open ? 'flex' : 'none';
    if (S.open) {
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
      renderModal();
    }
    if (Z.Game && Z.Game.onOverlayToggle) Z.Game.onOverlayToggle(S.open);
  };

  S.load();
})();
