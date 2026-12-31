// Input test: starts Survival and drives the game through real key and mouse events: held keys, the flashlight and
// laser toggles, crouch, the melee tool cycle, the backpack and pause menus, building mode keys (on, pick a piece, turn,
// off), mouse look, aiming and firing, and clearing input. Fails on any script error. Run: node tests/input.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness({ seed: 1 }); await H.boot();
  const Z = H.Z, G = Z.Game, w = H.w;
  const fails = [], check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fails.push(what); };
  G.noLock = true; G.setMode({ id: 'survival' }); G.startRun({ seed: 4242 });
  for (let i = 0; i < 20 && (i < 2 || (Z.Heli && Z.Heli.inCabin())); i++) await H.frames(60);
  check(!(Z.Heli && Z.Heli.inCabin()) && G.state === 'play', 'the player is on the ground and playing');
  const P = G.P, keys = G.test.keys, mouse = G.test.mouse, b = G.build;
  const mouseEv = (type, props) => { const e = new w.MouseEvent(type, { bubbles: true, button: props.button || 0, deltaY: props.deltaY }); for (const k in props) Object.defineProperty(e, k, { value: props[k] }); w.dispatchEvent(e); };
  const menus = []; const onMenu0 = G.onMenu; G.onMenu = (m) => menus.push(m);
  // held keys
  H.key('KeyW', true);
  check(keys.KeyW === true, 'a held key is tracked');
  H.key('KeyW', false);
  check(keys.KeyW === false, 'releasing it clears it');
  // toggles
  const fl = !!G.flashlight; H.tap('KeyL');
  check(!!G.flashlight === !fl, 'L toggles the flashlight');
  const ls = !!G.laserOn; H.tap('KeyT');
  check(!!G.laserOn === !ls, 'T toggles the laser');
  const cw = !!P.crouchWant; H.tap('KeyC');
  check(!!P.crouchWant === !cw, 'C toggles crouch');
  H.tap('KeyC');
  const mt = G.meleeTool; H.tap('KeyM');
  check((Z.Guns.MELEE_TOOLS || []).length < 2 || G.meleeTool !== mt, 'M cycles the melee tool (' + mt + ' to ' + G.meleeTool + ')');
  // menus
  H.tap('Tab');
  check(menus[menus.length - 1] === 'inventory', 'Tab opens the backpack');
  H.tap('Escape');
  check(menus[menus.length - 1] === 'pause', 'Escape opens the pause menu');
  // building mode keys
  H.tap('KeyB');
  check(b.on, 'B turns building mode on');
  const S = Z.Builder.S || Z.Builder.state; check(Z.BuildUI.isOpen(), 'and shows the pieces in pictures'); H.tap('Escape'); check(!Z.BuildUI.isOpen() && b.on, 'Escape closes those and keeps building'); G.state = 'play';
  H.tap('Digit2');
  check(S.def && S.def.id === S.hot[1], '2 picks what is on the second key (' + (S.def && S.def.id) + ')');
  const y0 = S.yaw; H.tap('KeyR');
  check(Math.abs(Math.abs(Math.atan2(Math.sin(S.yaw - y0), Math.cos(S.yaw - y0))) - Math.PI / 2) < 1e-6, 'R turns the piece a quarter turn');
  const n = menus.length; H.tap('Escape');
  check(!b.on && menus.length === n, 'Escape leaves building mode without opening the pause menu');
  // mouse
  mouse.dx = 0; mouseEv('mousemove', { movementX: 12, movementY: -5 });
  check(mouse.dx === 12 && mouse.dy === -5, 'mouse movement is collected for looking');
  mouseEv('mousedown', { button: 2 });
  check(mouse.r === true, 'right button aims');
  mouseEv('mouseup', { button: 2 });
  check(mouse.r === false, 'releasing it stops aiming');
  mouseEv('mousedown', { button: 0 });
  check(mouse.l === true && mouse.lPressed === true, 'left button fires');
  mouseEv('mouseup', { button: 0 });
  check(mouse.l === false, 'releasing it stops firing');
  H.key('KeyA', true); G.clearInput();
  check(!keys.KeyA && !mouse.l && !mouse.r, 'clearing input releases every key and button');
  // nothing reacts to play keys while a menu is open
  G.state = 'menu'; const fl2 = !!G.flashlight; H.tap('KeyL'); G.state = 'play';
  check(!!G.flashlight === fl2, 'play keys do nothing while a menu is open');
  G.onMenu = onMenu0;
  await H.frames(30);
  check(H.errors.length === 0, 'no script errors (' + H.errors.length + ')' + (H.errors.length ? '\n' + H.errors.slice(0, 3).join('\n') : ''));
  console.log(fails.length ? '\nFAIL input' : '\nPASS input');
  process.exit(fails.length ? 1 : 0);
})();
