// Keyboard and mouse: the key bindings in play, building, driving and the helicopter drop, mouse look, firing and
// aiming, the scroll wheel and mouse capture. Split out of game.js; game.js calls bindInput through G._in when it boots.
(() => {
  const Z = window.Z;
  const G = Z.Game, I = G._in, P = G.P;
  const build = G.build, keys = I.keys, mouse = I.mouse;
  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3();
  const km = (act, code) => Z.Settings ? Z.Settings.keyMatches(act, code) : false;
  G.onOverlayToggle = (isOpen) => {
    if (isOpen && G.state === 'play') G.state = 'menu';
    else if (!isOpen && G.state === 'menu' && !(Z.Map && Z.Map.open) && !(Z.Settings && Z.Settings.open)) G.state = 'play';
  };
  function bindInput() {
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      keys[e.code] = true;
      // Close Tactical Map / Settings modals cleanly with Escape or their toggle key
      if (Z.Settings && Z.Settings.open) {
        if (e.code === 'Escape' && !Z.Settings._rebindAct) { Z.Settings.toggle(false); }
        return;
      }
      if (Z.Map && Z.Map.open) {
        if (e.code === 'Escape' || km('map', e.code) || e.code === 'KeyP' || e.code === 'KeyN') {
          e.preventDefault(); Z.Map.toggle(false);
        }
        return;
      }
      if (G.state !== 'play') { G.onKeyMenu && G.onKeyMenu(e); return; }
      if (km('pack', e.code) || e.code === 'Tab') { e.preventDefault(); G.onMenu && G.onMenu('inventory'); return; }
      if (e.code === 'Escape') { if (build.on) { G.toggleBuild(false); return; } G.onMenu && G.onMenu('pause'); return; }
      if (km('map', e.code) || e.code === 'KeyP') {
        if (e.code === 'KeyN' && I.R && I.R.pendingBoons > 0) { G.onMenu && G.onMenu('boon'); return; }
        e.preventDefault(); if (Z.Map) Z.Map.toggle(true); return;
      }
      if (e.code === 'F3') { e.preventDefault(); G.showPerf = Z.Perf.show = !G.showPerf; return; }
      if (e.code === 'F8' && G.showPerf) { e.preventDefault(); Z.Perf.copy(ok => G.msg(ok ? 'Performance report copied: paste it anywhere' : 'Could not copy: open Settings, Performance')); return; }
      if (e.code === 'F4' && !build.on) { e.preventDefault(); Z.Eco && Z.Eco.toggleDebug && Z.Eco.toggleDebug(); return; }
      if (e.code === 'F6' && !build.on) { e.preventDefault(); Z.AI && Z.AI.toggleDebug && Z.AI.toggleDebug(); return; }
      // Helicopter insertion fast-drop with Space
      if (Z.Heli && Z.Heli.inCabin()) {
        if (e.code === 'Space') { Z.Heli.skipDrop(); }
        return;
      }
      // Active vehicle driving keybinds (WASD + Space handled smoothly in Z.Vehicles.update)
      if (Z.Vehicles && Z.Vehicles.active) {
        if (km('use', e.code) || e.code === 'KeyF') { Z.Vehicles.leave(G); return; }
        if (km('flashlight', e.code) || e.code === 'KeyL') { Z.Vehicles.toggleLights(); return; }
        if (km('crouch', e.code) || e.code === 'KeyC') { Z.Vehicles.toggleCam(); return; }
        if (e.code === 'KeyH') { Z.Vehicles.honk(G); return; }
        return;
      }
      if (km('trunk', e.code) || e.code === 'KeyJ') { if (Z.Vehicles && Z.Vehicles.openNearestTrunk && Z.Vehicles.openNearestTrunk(P, G)) return; }
      if (km('skills', e.code) || e.code === 'KeyK') { G.onMenu && G.onMenu('tree'); return; }
      if (km('build', e.code) || e.code === 'KeyB') { if (Z.BuildUI && G.isSurvival()) { if (build.on || !Z.BuildUI.seen) { Z.BuildUI.seen = true; if (!build.on) G.toggleBuild(true); Z.BuildUI.open(); } else G.toggleBuild(true); return; } G.toggleBuild(); return; }
      if (build.on && Z.Builder && G.isSurvival() && Z.Builder.key(e)) return;
      if (km('inspect', e.code) || e.code === 'KeyI') { if (I.vm && I.vm.startInspect) I.vm.startInspect(); return; }
      if (km('flashlight', e.code) || e.code === 'KeyL') { G.flashlight = !G.flashlight; Z.Audio && Z.Audio.reload && Z.Audio.reload(G.weapon() ? G.weapon().def : { snd: {} }, 'empty'); G.msg(G.flashlight ? 'Tactical flashlight ON (Shadow Casting)' : 'Tactical flashlight OFF'); return; }
      if (km('laser', e.code) || e.code === 'KeyT') { G.laserOn = !G.laserOn; Z.Audio && Z.Audio.reload && Z.Audio.reload(G.weapon() ? G.weapon().def : { snd: {} }, 'empty'); G.msg(G.laserOn ? 'Tactical laser sight ON' : 'Tactical laser sight OFF'); return; }
      if (km('meleeCycle', e.code) || e.code === 'KeyM') {
        const list = Z.Guns.MELEE_TOOLS || [];
        if (list.length) {
          const idx = (list.findIndex(t => t.id === G.meleeTool) + 1) % list.length;
          G.meleeTool = list[idx].id;
          Z.Audio && Z.Audio.pickup && Z.Audio.pickup();
          G.msg(`Melee/Harvest Tool: ${list[idx].name} [V to swing]`);
        }
        return;
      }
      if (km('stability', e.code) || e.code === 'KeyH') { if (Z.Structural) { Z.Structural.showOverlay = !Z.Structural.showOverlay; Z.Structural.recompute(); G.msg(Z.Structural.showOverlay ? 'Valheim structural stability overlay ON' : 'Structural stability overlay OFF'); } return; }
      if (km('upgrade', e.code) || e.code === 'KeyU') {
        if (Z.Builder && G.isSurvival()) { const h = Z.World.ray(G.camera.getWorldPosition(_v), G.camera.getWorldDirection(_v2), 6.5), s = h && h.col && h.col.struct; if (s && s.def.surv) { if (!Z.Builder.upgrade(s)) { if (!s.def.upgradable || s.def.cls === 'prop') G.msg('This can\'t be made any stronger'); else if (s.tier >= 3) G.msg('That is already steel'); } return; } }
        if (Z.Structural && Z.Base.list.length) {
          const eye = G.camera.getWorldPosition(_v), fwd = G.camera.getWorldDirection(_v2);
          const h = Z.World.ray(eye, fwd, 6.5);
          let best = (h && h.col && h.col.struct && Z.Structural.canUpgrade(h.col.struct)) ? h.col.struct : null;
          if (!best) {
            let bd = 4.2;
            for (const s of Z.Base.list) { const d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z); if (d < bd && Z.Structural.canUpgrade(s)) { bd = d; best = s; } }
          }
          if (best) Z.Structural.upgrade(best, G); else G.msg('Look at a Wood, Stone, or Concrete structure to upgrade [U]');
        }
        return;
      }
      if (build.on && (/^Digit[0-9]$/.test(e.code) || /^F[1-9]$/.test(e.code) || e.code === 'Minus' || e.code === 'Equal' || e.code === 'BracketLeft' || e.code === 'BracketRight' || e.code === 'Backslash')) {
        if (e.code === 'F3' || e.code === 'F4') return;
        e.preventDefault();
        const fMap = { F1: 15, F2: 16, F5: 17, F6: 18, F7: 19, F8: 20, F9: 21 };
        const idx = fMap[e.code] != null ? fMap[e.code] : e.code === 'Backslash' ? 14 : e.code === 'BracketRight' ? 13 : e.code === 'BracketLeft' ? 12 : e.code === 'Equal' ? 11 : e.code === 'Minus' ? 10 : e.code === 'Digit0' ? 9 : (+e.code.slice(5) - 1);
        if (Z.Base.DEFS[idx]) G.selectBuild(Z.Base.DEFS[idx]);
        return;
      }
      if (build.on && (km('reload', e.code) || e.code === 'KeyR')) { build.yaw += Math.PI / 2; build.manualYawOff += Math.PI / 2; return; }
      if (build.on && (e.code === 'Backspace' || e.code === 'Delete')) { e.preventDefault(); G.demolishBuild(); return; }
      if (km('reload', e.code) || e.code === 'KeyR') G.reload();
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') G.swap(+e.code.slice(5) - 1);
      if (/^Digit[4-9]$/.test(e.code) && Z.PackUI && G.isSurvival()) { Z.PackUI.press(+e.code.slice(5) - 4); return; }
      if (km('melee', e.code) || e.code === 'KeyV') G.melee();
      if (km('grenade', e.code) || e.code === 'KeyG') G.throwGrenade();
      if (e.code === 'KeyX') G.quickHeal();
      if (e.code === 'KeyZ') G.quickEat();
      if (km('crouch', e.code) || e.code === 'KeyC' || e.code === 'ControlLeft') {
        if (P.sprinting && P.onGround && P.slideT <= 0 && P.stamina >= 14) {
          P.slideT = 0.56; P.crouchWant = true; P.stamina = Math.max(0, P.stamina - 14);
          P.slideDir.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
          Z.Audio && Z.Audio.step && Z.Audio.step(I.surfaceAt(), true, P.pos);
          Z.FX && Z.FX.dirtBurst && Z.FX.dirtBurst(P.pos, 0.55);
        } else P.crouchWant = !P.crouchWant;
      }
      if (km('jump', e.code) || e.code === 'Space') I.tryJump();
    });
    addEventListener('keyup', (e) => { keys[e.code] = false; });
    addEventListener('mousemove', (e) => { if (document.pointerLockElement || G.noLock) { mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0; } });
    addEventListener('mousedown', (e) => {
      if (G.state !== 'play') return;
      if (!document.pointerLockElement && !G.noLock) { G.lock(); return; }
      if (e.button === 0) { mouse.l = true; mouse.lPressed = true; if (build.on) G.placeBuild(); }
      if (e.button === 1) { if (build.on) { e.preventDefault(); G.demolishBuild(); } }
      if (e.button === 2) {
        if (build.on) G.toggleBuild(false);
        else if (Z.Settings && Z.Settings.data.adsToggle) mouse.r = !mouse.r;
        else mouse.r = true;
      }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) mouse.l = false; if (e.button === 2 && !(Z.Settings && Z.Settings.data.adsToggle)) mouse.r = false; });
    addEventListener('wheel', (e) => { if (G.state !== 'play') return; if (build.on && Z.Builder && Z.Builder.on()) { Z.Builder.spin(Math.sign(e.deltaY)); return; } if (build.on) { const d = Math.sign(e.deltaY); build.yaw += d * Math.PI / 12; build.manualYawOff += d * Math.PI / 2; return; } const n = G.guns.filter(Boolean).length; if (n > 1) G.swap((G.slot + (e.deltaY > 0 ? 1 : -1) + G.mods.gunSlots) % G.mods.gunSlots); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.state === 'play' && !G.noLock) G.onMenu && G.onMenu('pause'); });
  }
  // some embeds refuse mouse capture: fall back to free-mouse look plus arrow-key look so the game stays playable
  const lockFail = () => { if (G.noLock) return; G.noLock = true; G.msg && G.msg('Mouse capture is blocked here: look with the mouse inside the window or the arrow keys'); };
  document.addEventListener('pointerlockerror', lockFail);
  G.lock = () => { try { const p = G.renderer.domElement.requestPointerLock(); if (p && p.catch) p.catch(lockFail); } catch (e) { lockFail(); } };
  G.clearInput = () => { for (const k in keys) keys[k] = false; mouse.l = mouse.r = false; };

  I.bindInput = bindInput;
})();
