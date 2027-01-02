// Zombie bodies: every body is generated from a seed (proportions, face, skin, decay, clothing, wounds,
// missing limbs, hair, posture), sculpted by human.js and dress.js, and rigged on an 18-bone skeleton. Making one
// takes a while, so a few prototypes per type are made once, a little each quiet frame, and shared (ZM.instance).
// Loaded before zombie.js, which adds spawning, animation, AI, navigation and ragdolls to Z.Zombies.
(() => {
  const Z = window.Z;
  const { rng, lc } = Z, HU = Z.Human;
  const ZM = (Z.Zombies = { list: [], corpses: [] });

  const B = { root: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, lUA: 6, lFA: 7, lH: 8, rUA: 9, rFA: 10, rH: 11, lTh: 12, lSh: 13, lF: 14, rTh: 15, rSh: 16, rF: 17 };
  ZM.B = B;
  const NB = 18;

  // ---------------------------------------------------------------- shared materials
  let eyeMat = null;
  ZM.init = (scene, T) => {
    ZM.scene = scene; ZM.T = T;
    eyeMat = new THREE.MeshBasicMaterial({ vertexColors: true, skinning: true });
    ZM.eyeMat = eyeMat;
  };

  // ---------------------------------------------------------------- the generator
  const SKIN_TONES = [0xcba78d, 0xad8468, 0x8d6650, 0x604334, 0xdab99f, 0x9e7c62, 0x704f3f];
  const DECAY = [0x7a8a6a, 0x6a7a74, 0x8a8a7a, 0x5a6a5a, 0x7a6a5a];
  const HAIR = [0x1a1410, 0x3a2a1a, 0x6a5030, 0x8a8478, 0x2a2420, 0xa08050, 0x4a1a10];
  const TOPS = ['plaidR', 'plaidB', 'shirtW', 'tee', 'teeR', 'jacket', 'overall', 'rag', null, 'hoodie'];
  const BOTTOMS = ['denim', 'khaki', 'overall', 'rag', 'denim', 'tee'];

  function genSpec(type, r) {
    const s = { type };
    const big = type === 'brute' || type === 'juggernaut' || type === 'boss' || type === 'demolisher' || type === 'apex';
    if (type === 'riot') { const q = genSpec('walker', r); q.type = type; q.height = 1.78 + r() * 0.12; q.bulk = 1.16; q.shoulder = 0.162 * Math.pow(1.16, 0.9); q.belly = 0.9; q.top = 'jacket'; q.bottom = 'khaki'; q.shoes = true; q.cap = null; q.missingL = q.missingR = null; q.armsUp = 0.5; q.lean = 0.18; q.jawMissing = false; return q; } // an officer in full riot kit
    if (type === 'drowned') { const q = genSpec('walker', r); q.type = type; q.skin = lc(0x8a9a8a).lerp(lc([0x5c7468, 0x8c9490, 0x6a7a78][(r() * 3) | 0]), 0.5 + r() * 0.4); q.bulk *= 1.06; q.belly = 1.35 + r() * 0.35; q.shoes = r() < 0.25; q.cap = null; q.hairLong = r() < 0.6; q.hair = q.hair || lc(0x1a1a14); q.top = r() < 0.4 ? null : 'rag'; q.eyes = new Z.M.Color(0.72, 0.86, 0.80); q.jawOpen = 0.30; q.blood *= 0.35; q.lean = 0.42; q.armsUp = 1.1; q.limp = 0.3; return q; } // out of the water, swollen and washed pale
    const thin = type === 'runner' || type === 'climber' || type === 'screamer' || type === 'stalker';
    s.height = (type === 'apex' ? 2.85 : type === 'boss' ? 2.55 : type === 'juggernaut' ? 2.26 : big ? 2.05 : type === 'climber' || type === 'stalker' ? 1.56 : type === 'screamer' ? 1.74 : 1.62) + r() * 0.26 + (thin ? 0.04 : 0);
    s.bulk = (type === 'juggernaut' ? 1.58 : big ? 1.45 : type === 'screamer' ? 0.72 : thin ? 0.78 : type === 'spitter' ? 0.88 : 0.9 + r() * 0.28) * (type === 'apex' ? 1.38 : type === 'boss' ? 1.25 : 1);
    s.belly = type === 'bloater' ? 2.02 + r() * 0.36 : type === 'spitter' ? 1.28 + r() * 0.2 : r() < 0.3 ? 1.15 + r() * 0.25 : 0.9 + r() * 0.15;
    s.shoulder = 0.162 * Math.pow(s.bulk, 0.9) + r() * 0.018;
    s.hip = 0.1 * (0.9 + s.bulk * 0.2);
    s.legFrac = 0.47 + r() * 0.04;
    s.armFrac = type === 'stalker' ? 0.48 + r() * 0.04 : 0.415 + r() * 0.03;
    s.headScale = 0.96 + r() * 0.08;
    s.neckLen = type === 'screamer' ? 0.13 + r() * 0.04 : 0.038 + r() * 0.025;
    s.skin = lc(SKIN_TONES[(r() * SKIN_TONES.length) | 0]).lerp(lc(DECAY[(r() * DECAY.length) | 0]), 0.35 + r() * 0.5);
    if (type === 'stalker') s.skin.lerp(lc(0x7c847c), 0.65); // pale cave/shadow-adapted skin
    if (type === 'spitter') s.skin.lerp(lc(0x6c7c48), 0.45); // jaundiced bile-stained pallor
    s.skinMap = ['skinA', 'skinB', 'skinC'][(r() * 3) | 0];
    s.decay = r();
    s.blood = type === 'screamer' ? 0.85 : r();
    s.hair = r() < 0.75 ? lc(HAIR[(r() * HAIR.length) | 0]) : null;
    s.hairLong = type === 'screamer' ? r() < 0.65 : r() < 0.3;
    s.top = TOPS[(r() * TOPS.length) | 0];
    if ((type === 'bloater' || type === 'spitter') && r() < 0.65) s.top = null;
    if (type === 'stalker') s.top = 'rag';
    s.topColor = new Z.M.Color().setHSL(r(), 0.15 + r() * 0.3, type === 'stalker' ? 0.14 : 0.3 + r() * 0.4);
    s.longSleeve = r() < 0.45;
    s.bottom = BOTTOMS[(r() * BOTTOMS.length) | 0];
    s.bottomColor = new Z.M.Color().setHSL(r(), 0.1 + r() * 0.2, type === 'stalker' ? 0.14 : 0.3 + r() * 0.3);
    s.shoes = type === 'stalker' ? false : r() < 0.7;
    s.cap = (type === 'screamer' || type === 'stalker' || type === 'spitter') ? null : r() < 0.18 ? ['cap', 'cap', 'hard', 'beanie'][(r() * 4) | 0] : null;
    // Grounded realistic biological eyes (pale cloudy cataract / bloodshot / subtle nocturnal tapetum glint — no cartoon neon!)
    s.eyes = r() < 0.18 ? new Z.M.Color(0.85, 0.28, 0.18) : r() < 0.55 ? new Z.M.Color(0.74, 0.72, 0.56) : new Z.M.Color(0.45, 0.48, 0.42);
    if (type === 'boss' || type === 'juggernaut' || type === 'apex') s.eyes = new Z.M.Color(1.35, 0.42, 0.16);
    if (type === 'spitter') s.eyes = new Z.M.Color(0.85, 1.05, 0.32);
    s.missingL = (type === 'stalker' || type === 'climber' || type === 'juggernaut') ? null : r() < 0.12 ? (r() < 0.5 ? 'arm' : 'fore') : null;
    s.missingR = !s.missingL && (type === 'stalker' || type === 'climber' || type === 'juggernaut') ? null : !s.missingL && r() < 0.1 ? (r() < 0.5 ? 'arm' : 'fore') : null;
    s.legless = type === 'crawler';
    s.jawOpen = type === 'screamer' ? 0.46 : type === 'spitter' ? 0.32 : r() * 0.25;
    s.jawMissing = (type === 'screamer' || type === 'spitter') ? false : r() < 0.06;
    s.ribsOut = type === 'screamer' ? true : r() < 0.25;
    // posture and gait
    s.lean = 0.1 + r() * 0.35 + (type === 'runner' || type === 'stalker' ? 0.28 : type === 'spitter' ? 0.38 : 0);
    s.headTilt = (r() - 0.5) * 0.7;
    s.headLoll = r() * 0.35;
    s.armsUp = type === 'stalker' ? 0.85 : r() < 0.45 ? 0.6 + r() * 0.9 : r() * 0.35;
    s.armAsym = (r() - 0.5) * 0.8;
    s.limp = (type === 'runner' || type === 'stalker' || type === 'climber') ? 0 : r() < 0.35 ? (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.45) : 0;
    s.stride = 0.55 + r() * 0.35;
    s.jerk = type === 'screamer' ? 0.85 : r() * 0.6;
    const isHuman = type === 'player' || type === 'raider' || type === 'ally' || type === 'militia';
    if (isHuman) { // clean, upright, anatomically athletic human rig (player, raider, survivor/ally, or HELIOS militia)
      s.height = type === 'ally' || type === 'militia' ? 1.80 : 1.78; s.bulk = type === 'raider' || type === 'militia' ? 1.05 : 1.0; s.belly = 0.82; s.shoulder = 0.172; s.armFrac = 0.415; s.legFrac = 0.485;
      s.skin = lc(SKIN_TONES[(r() * SKIN_TONES.length) | 0]);
      s.decay = type === 'raider' ? 0.12 : 0; s.blood = type === 'raider' ? 0.18 : 0; s.skinMap = 'skinL';
      s.missingL = s.missingR = null; s.ribsOut = false; s.jawOpen = 0; s.jawMissing = false; s.legless = false;
      s.top = 'jacket'; s.longSleeve = true; s.bottom = 'khaki'; s.shoes = true;
      s.lean = 0; s.headTilt = 0; s.headLoll = 0; s.armsUp = 0; s.armAsym = 0; s.limp = 0; s.stride = 0.72; s.jerk = 0;
      s.hair = s.hair || new Z.M.Color(0.06, 0.045, 0.03);
      if (type === 'player') {
        s.topColor = new Z.M.Color(0.16, 0.2, 0.14); s.bottomColor = new Z.M.Color(0.18, 0.17, 0.15);
        s.cap = null; s.eyes = new Z.M.Color(0.1, 0.08, 0.06);
        const L = Z.playerLook; // chosen in the hideout's character screen
        if (L) { if (L.skin != null) s.skin = lc(SKIN_TONES[L.skin % SKIN_TONES.length]); if (L.top) s.top = L.top; if (L.topColor != null) s.topColor = lc(L.topColor); if (L.bottom) s.bottom = L.bottom; if (L.bottomColor != null) s.bottomColor = lc(L.bottomColor); if (L.cap) s.cap = L.cap; if (L.build != null) { s.bulk = 0.9 + L.build * 0.1; s.height = 1.72 + L.build * 0.04; } }
      } else if (type === 'ally') {
        s.topColor = new Z.M.Color(0.18, 0.30, 0.24); s.bottomColor = new Z.M.Color(0.20, 0.22, 0.18);
        s.cap = 'tactical'; s.eyes = new Z.M.Color(0.12, 0.14, 0.16);
      } else if (type === 'militia') {
        s.topColor = new Z.M.Color(0.12, 0.14, 0.18); s.bottomColor = new Z.M.Color(0.11, 0.12, 0.15);
        s.cap = 'militia_helm'; s.eyes = new Z.M.Color(0.14, 0.14, 0.12);
      } else { // raider
        s.topColor = new Z.M.Color(0.28, 0.17, 0.14); s.bottomColor = new Z.M.Color(0.16, 0.15, 0.14);
        s.cap = 'raider_helm'; s.eyes = new Z.M.Color(0.14, 0.10, 0.08);
      }
    }
    return s;
  }


  // ---- who they were: build, face, hair and what they had on
  const hx = (h) => { const c = lc(h); return [c.r, c.g, c.b]; };
  const FABRIC = { flannelR: { map: 'w_plaidR' }, flannelB: { map: 'w_plaidB' }, flannelG: { map: 'w_plaidG' }, cotton: { map: 'w_jersey' }, oxford: { map: 'w_twill' }, canvas: { map: 'w_canvas' }, denim: { map: 'w_denim' }, fleece: { map: 'w_fleece' }, leather: { map: 'w_leather', rough: 0.52 } };
  const pick = (r, a) => a[(r() * a.length) | 0];
  const DYE = { tee: [0x2d2f33, 0x5a231e, 0x8d8a80, 0x39463a, 0x27384e, 0xa39a84, 0x6d5a36, 0x4b2c43], shirt: [0xb9b6aa, 0x8fa0b4, 0x6d7a68, 0xa38f74], jacket: [0x3b3a30, 0x4a3524, 0x272b30, 0x55513f, 0x3d4a52], hoodie: [0x3a3c40, 0x5d6066, 0x4c2320, 0x2c3a4c, 0x474a34], denim: [0x51678a, 0x3a4860, 0x6f7f95, 0x2b303b], pants: [0x6b5f45, 0x4c4a40, 0x33322f, 0x7a7160, 0x4a4030], shoe: [0x1d1814, 0x3b2718, 0x2a2a2c, 0x5a4a38, 0x6e6a62] };
  function wardrobe(s, type, r, human) {
    const wear = { head: null, face: null, eyes: null, kit: [], gloves: null }, dead = !human, torn = dead ? 0.10 + r() * 0.42 * (0.4 + s.decay * 0.6) : 0;
    const top = (cut, fabric, dye, o) => Object.assign({ cut, fabric, dye, tear: dead && r() < 0.8 ? torn : 0 }, o), old = { tee: 'tee', teeR: 'tee', rag: 'tank' };
    const legs = (fabric, dye, o) => Object.assign({ fabric, dye, tear: dead && r() < 0.7 ? torn * 0.9 : 0, leg: 0.975 }, o);
    const T = s.top;
    if (T === null) wear.top = s.fem ? top('tank', 'cotton', pick(r, DYE.tee)) : null;
    else if (T === 'plaidR' || T === 'plaidB') wear.top = top('shirt', T === 'plaidR' ? 'flannelR' : r() < 0.5 ? 'flannelB' : 'flannelG', 0xffffff, r() < 0.3 ? { sleeve: 0.5 } : {});
    else if (T === 'shirtW') wear.top = top('shirt', 'oxford', pick(r, DYE.shirt)); else if (T === 'jacket') wear.top = r() < 0.4 && !human ? top('hoodie', 'fleece', pick(r, DYE.hoodie)) : top('jacket', r() < 0.35 ? 'leather' : 'canvas', pick(r, DYE.jacket));
    else if (T === 'overall') wear.top = top('coverall', 'canvas', pick(r, [0x3a4a5e, 0x55513f, 0x6b4a2c])); else if (T === 'hoodie') wear.top = top('hoodie', 'fleece', pick(r, DYE.hoodie)); else wear.top = top(old[T] || 'tee', 'cotton', T === 'teeR' ? 0x6a2620 : pick(r, DYE.tee));
    const Bt = s.bottom;
    if (T === 'overall') wear.bottom = legs('canvas', wear.top.dye); else if (Bt === 'denim' || Bt === 'overall') wear.bottom = legs('denim', pick(r, DYE.denim)); else if (Bt === 'tee') wear.bottom = legs(r() < 0.5 ? 'denim' : 'canvas', pick(r, DYE.pants), { leg: 0.47 + r() * 0.08, loose: 1 }); else wear.bottom = legs('canvas', pick(r, DYE.pants), r() < 0.35 ? { cargo: 1 } : {});
    wear.shoes = s.shoes ? (r() < 0.5 ? 'shoe' : 'boot') : 'bare'; wear.shoeCol = hx(pick(r, DYE.shoe)); if (wear.shoes === 'shoe' && r() < 0.6) wear.sole = [0.42, 0.40, 0.36];
    if (type === 'riot') { const nv = pick(r, [0x22262c, 0x2a2c26, 0x26262a]); wear.top = { cut: 'combat', fabric: 'canvas', dye: nv, tear: torn * 0.5 }; wear.bottom = { fabric: 'canvas', dye: nv, leg: 0.975, cargo: 1, tear: torn * 0.5 }; wear.shoes = 'boot'; wear.shoeCol = hx(0x18181a); wear.kit = [{ kind: 'vest', col: hx(0x17181b) }, { kind: 'pads', col: hx(0x1c1d20), col2: hx(0x26282c), metal: 1 }, { kind: 'knees', col: hx(0x1c1d20) }, { kind: 'belt', col: hx(0x141416) }]; wear.head = { kind: 'riot', col: hx(0x23262c), strap: hx(0x101316) }; wear.gloves = hx(0x1a1a1c); return wear; }
    if (type === 'drowned') { const c2 = pick(r, [0x4a5a4a, 0x5a5a48, 0x3a4a50]); if (wear.top) { wear.top.dye = c2; wear.top.fabric = 'cotton'; wear.top.tear = 0.35 + r() * 0.3; } wear.bottom.dye = 0x3a4440; wear.bottom.tear = 0.3 + r() * 0.3; }
    if (s.cap === 'cap') wear.head = { kind: 'cap', col: hx(pick(r, [0x2a3a4e, 0x6a2620, 0x3a3f30, 0x77705c, 0x222222])), cloth: 1 }; else if (s.cap === 'hard') wear.head = { kind: 'hard', col: hx(pick(r, [0xc9a227, 0xb9b6aa, 0xa84a1c])) }; else if (s.cap === 'beanie') wear.head = { kind: 'beanie', col: hx(pick(r, DYE.hoodie)), cloth: 1 };
    return wear;
  }
  // living people dress for what they are: survivors in what they could find, raiders to frighten, the militia alike
  function outfit(s, type, r) {
    const w = s.wear, tan = hx(0x7a6a4a), olive = hx(0x4a4d36), black = hx(0x26262a), coyote = hx(0x6a553a), grey = hx(0x3c4248); w.shoes = 'boot'; w.sole = null; w.shoeCol = hx(pick(r, [0x2a2018, 0x4a3520, 0x1c1c1e]));
    if (type === 'militia') {
      const c = pick(r, [0x4b4f45, 0x474c50, 0x565240]); w.top = { cut: 'combat', fabric: 'canvas', dye: c }; w.bottom = { fabric: 'canvas', dye: c, leg: 0.975, cargo: 1, loose: 0.9 };
      w.kit = [{ kind: 'vest', col: grey }, { kind: 'belt', col: black }, { kind: 'knees', col: black }]; if (r() < 0.4) w.kit.push({ kind: 'pack', col: grey });
      w.head = { kind: 'helmet', col: hx(0x3e433c), strap: black }; w.gloves = black; if (r() < 0.6) w.face = { kind: 'balaclava', col: black, cloth: 1 }; if (r() < 0.55) w.eyes = { kind: 'goggles', col: black };
    } else if (type === 'raider') {
      w.top = pick(r, [{ cut: 'jacket', fabric: 'leather', dye: 0x3a2a20 }, { cut: 'jacket', fabric: 'leather', dye: 0x232323 }, { cut: 'hoodie', fabric: 'fleece', dye: 0x33302e }, { cut: 'tank', fabric: 'cotton', dye: 0x55504a }, { cut: 'jacket', fabric: 'canvas', dye: 0x4a3f2e }]); w.top = Object.assign({ tear: 0.06 }, w.top);
      w.bottom = Object.assign({ leg: 0.975, tear: 0.08 }, r() < 0.5 ? { fabric: 'denim', dye: 0x3a4048 } : { fabric: 'canvas', dye: 0x3a342a, cargo: 1 });
      w.kit = [r() < 0.45 ? { kind: 'plate', col: hx(0x5a4a3e), col2: hx(0x6a3a20), metal: 1 } : { kind: 'rig', col: coyote }, { kind: 'belt', col: hx(0x2e2218) }]; if (r() < 0.6) w.kit.push({ kind: 'pads', col: hx(0x4a423c), col2: hx(0x6a3a20), metal: 1 }); if (r() < 0.35) w.kit.push({ kind: 'knees', col: black }); if (r() < 0.3) w.kit.push({ kind: 'pack', col: coyote });
      const f = r(); if (f < 0.34) w.face = { kind: 'balaclava', col: black, cloth: 1 }; else if (f < 0.7) w.face = { kind: 'bandana', col: hx(pick(r, [0x5a1f1a, 0x2a2a2c, 0x5c5648])), cloth: 1 }; if (r() < 0.4) w.eyes = { kind: 'goggles', col: hx(0x3a2c1e) }; if (r() < 0.3 && !(w.face && w.face.kind === 'balaclava')) w.head = { kind: 'helmet', col: hx(0x4a453a), strap: black }; w.gloves = r() < 0.6 ? hx(0x2e241c) : null;
      s.grime = 0.45; s.blood = 0.18;
    } else if (type === 'ally') {
      w.top = pick(r, [{ cut: 'shirt', fabric: 'flannelR', dye: 0xffffff }, { cut: 'shirt', fabric: 'flannelB', dye: 0xffffff }, { cut: 'shirt', fabric: 'flannelG', dye: 0xffffff }, { cut: 'jacket', fabric: 'canvas', dye: 0x5a5138 }, { cut: 'jacket', fabric: 'canvas', dye: 0x46505a }, { cut: 'hoodie', fabric: 'fleece', dye: 0x4a5058 }, { cut: 'tee', fabric: 'cotton', dye: 0x5a6250 }]);
      w.bottom = Object.assign({ leg: 0.975 }, r() < 0.55 ? { fabric: 'denim', dye: pick(r, DYE.denim) } : { fabric: 'canvas', dye: pick(r, DYE.pants), cargo: r() < 0.5 ? 1 : 0 });
      w.kit = [{ kind: 'belt', col: hx(0x3a2a1c) }]; if (r() < 0.6) w.kit.push({ kind: 'rig', col: pick(r, [olive, coyote, tan]) }); if (r() < 0.75) w.kit.push({ kind: 'pack', col: pick(r, [olive, coyote, grey, hx(0x5a2a20)]), big: r() < 0.5 }); if (r() < 0.3) w.kit.push({ kind: 'knees', col: black });
      const h = r(); w.head = h < 0.22 ? { kind: 'cap', col: hx(pick(r, [0x3a4a5e, 0x4a4d36, 0x6a2620])), cloth: 1 } : h < 0.42 ? { kind: 'beanie', col: hx(pick(r, DYE.hoodie)), cloth: 1 } : null; if (r() < 0.3) w.face = { kind: 'shemagh', col: pick(r, [tan, olive, hx(0x8a7a5a)]), cloth: 1 }; w.gloves = r() < 0.4 ? hx(0x3a3024) : null; s.grime = 0.22;
    } else { // you
      const L = Z.playerLook, dye = (c) => c ? '#' + c.getHexString() : 0xffffff; s.fine = 0.62; /* the body you see from closest of all */ w.kit = [{ kind: 'belt', col: hx(0x2e2a20), big: 1 }]; w.gloves = hx(0x26241f); s.grime = 0.15;
      const top = { plaidR: ['shirt', 'flannelR'], plaidB: ['shirt', 'flannelB'], shirtW: ['shirt', 'oxford'], tee: ['tee', 'cotton'], teeR: ['tee', 'cotton'], jacket: ['jacket', 'canvas'], overall: ['coverall', 'canvas'], rag: ['tank', 'cotton'], hoodie: ['hoodie', 'fleece'] }[s.top] || ['jacket', 'canvas'], bot = { denim: 'denim', overall: 'denim' }[s.bottom] || 'canvas';
      const soft = (c) => c.clone().lerp(new Z.M.Color(0.3, 0.3, 0.28), 0.25); w.top = { cut: top[0], fabric: top[1], color: /flannel/.test(top[1]) ? new Z.M.Color(1, 1, 1).lerp(s.topColor, L && L.topColor != null ? 0.5 : 0) : soft(s.topColor) }; w.bottom = { fabric: bot, color: soft(s.bottomColor), leg: 0.975, cargo: bot === 'canvas' ? 1 : 0 };
    }
  }
  const LIVE = { player: 1, raider: 1, ally: 1, militia: 1 };
  function person(s, type, r) { // the numbers human.js and dress.js work from
    const human = !!LIVE[type], heavy = type === 'brute' || type === 'juggernaut' || type === 'boss' || type === 'demolisher' || type === 'apex';
    s.dead = !human; s.fem = type === 'player' ? !!(Z.playerLook && Z.playerLook.fem) : heavy ? false : type === 'screamer' ? r() < 0.75 : r() < (type === 'militia' ? 0.2 : 0.4);
    if (s.fem) { s.height *= 0.95; s.shoulder *= 0.88; } s.faceId = (r() * (s.fem ? 4 : 6)) | 0; if (type === 'player') s.faceId = Z.playerLook && Z.playerLook.face != null ? Z.playerLook.face : 2;
    s.hairKind = !s.hair ? 'bald' : s.fem ? pick(r, ['long', 'tail', 'long', 'short', 'messy']) : pick(r, ['buzz', 'crop', 'short', 'messy', 'short']); if (s.hairLong && !s.fem && r() < 0.5) s.hairKind = 'long'; if (type === 'player') s.hairKind = 'short';
    s.beard = !s.fem && r() < (type === 'player' ? 0 : 0.35); s.stubble = s.fem ? 0 : 0.35 + r() * 0.65;
    if (s.dead && r() < 0.25) s.hairKind = 'bald';
    s.grime = human ? 0.2 : 0.35 + r() * 0.5; s.wasted = human || heavy ? 1 : type === 'bloater' ? 1 : type === 'runner' || type === 'stalker' || type === 'climber' || type === 'screamer' ? 0.97 : 1 - r() * 0.13;
    s.iris = human ? hx(pick(r, [0x4a2f1a, 0x5a3a20, 0x3a5a6a, 0x4a5a3a, 0x2a1a10])) : [s.eyes.r * 0.55, s.eyes.g * 0.55, s.eyes.b * 0.5]; s.pupil = human ? [0.004, 0.004, 0.004] : [0.10, 0.10, 0.085]; s.white = human ? [0.62, 0.57, 0.52] : r() < 0.4 ? [0.42, 0.20, 0.13] : [0.50, 0.46, 0.33];
    s.wear = wardrobe(s, type, r, human); if (human) outfit(s, type, r);
    s.cuts = {}; if (s.missingL) s.cuts.armL = s.missingL === 'arm' ? 0.10 : 0.40; if (s.missingR) s.cuts.armR = s.missingR === 'arm' ? 0.10 : 0.40; if (s.legless) s.cuts.legs = 0.20;
    s.handPose = human ? (type === 'player' ? 'rest' : 'grip') : 'claw';
  }
  const STEEL = [0.30, 0.27, 0.24], RUST = [0.20, 0.085, 0.035];
  // the ones that are more than a dead man: growths, armour and what they carry
  function extras(s, type) {
    if (!(type === 'brute' || type === 'juggernaut' || type === 'boss' || type === 'apex' || type === 'demolisher' || type === 'spitter' || type === 'bloater' || type === 'screamer')) return null;
    if (type === 'brute' || type === 'juggernaut' || type === 'boss' || type === 'apex') { s.wear.kit.push({ kind: 'plate', col: STEEL, col2: RUST, metal: 1 }, { kind: 'pads', col: STEEL, col2: RUST, metal: 1 }); if (type !== 'brute') s.wear.kit.push({ kind: 'knees', col: STEEL, metal: 1 }); }
    return function* ({ o, S, list, B, J, D, weigh, r, bloodAt }) {
      const { U, g, Y0, LT } = o, chest = Y0 + LT * 0.72, fz = 0.115 * g;
      const blobs = function* (group, pts, rgb, h, lump) { // a cluster of growths: pts are [x, y, z, radius]
        const f = (x, y, z) => { let d = 1; for (const p of pts) d = S.smin(d, Math.sqrt((x - p[0]) * (x - p[0]) + (y - p[1]) * (y - p[1]) + (z - p[2]) * (z - p[2])) - p[3], 0.03); return d - lump * S.noise(x * 44, y * 44, z * 44); };
        const b = [9, 9, 9, -9, -9, -9]; for (const p of pts) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], p[i] - p[3] - 0.03); b[i + 3] = Math.max(b[i + 3], p[i] + p[3] + 0.03); }
        list.push({ group, near: [{ m: yield* S.nets(f, b, h) }], far: [{ m: yield* S.nets(f, b, h * 2) }], weigh, tint: (x, y, z, a, c, e, out) => { const v = 1 - Math.abs(S.noise(x * 38, y * 38, z * 38)), k = 0.72 + 0.45 * S.noise(x * 20, y * 20, z * 20 + 4) - 0.5 * Math.pow(v, 8); out[0] = rgb[0] * k; out[1] = rgb[1] * k; out[2] = rgb[2] * k; out[3] = group === 'glow' ? 0 : bloodAt(x, y, z) * 0.5; out[4] = 0; out[5] = 0; } });
      };
      if (type === 'spitter') { yield* blobs('skin', [[0, J.head[1] - 0.075, 0.075, 0.062 * g], [0.03, J.head[1] - 0.125, 0.085, 0.048 * g], [-0.035, J.head[1] - 0.14, 0.08, 0.05 * g], [0.055, chest + 0.02, fz + 0.01, 0.04], [-0.06, chest - 0.03, fz + 0.012, 0.045], [0.01, chest - 0.07, fz + 0.015, 0.035]], [1.25, 1.35, 0.42], 0.0105, 0.004); }
      if (type === 'bloater') { const p = []; for (let i = 0; i < 16; i++) { const a = (r() - 0.5) * 3.4, y = Y0 + LT * (0.02 + r() * 0.75), T = o.T(y), w = 0.150 * g, be = Math.max(0, s.belly - 0.88) * 0.13 * Math.exp(-Math.pow((T - 0.30) / 0.20, 2)) * U; p.push([Math.sin(a) * (w + be * 0.35), y, Math.cos(a) * (0.100 * g + (Math.cos(a) > 0 ? be : 0)), 0.018 + r() * 0.028]); } yield* blobs('skin', p, [1.30, 1.05, 0.40], 0.0110, 0.003); }
      if (type === 'juggernaut' || type === 'apex') { const c = type === 'apex' ? [3.6, 0.95, 0.16] : [1.6, 0.42, 0.12], sx = J.sh[0], sy = J.sh[1]; for (const k of [1, -1]) yield* blobs('glow', [[k * (sx + 0.03 * g), sy + 0.085 * g, 0.03, 0.045 * g], [k * (sx + 0.075 * g), sy + 0.055 * g, 0.045, 0.032 * g], [k * (sx - 0.02), sy + 0.10 * g, 0.0, 0.03 * g]], c, 0.0125, 0.005); yield* blobs('glow', [[0, Y0 + LT * 0.62, fz + 0.035 * g, 0.055 * g], [0.045 * g, Y0 + LT * 0.56, fz + 0.03 * g, 0.035 * g], [-0.05 * g, Y0 + LT * 0.67, fz + 0.03 * g, 0.03 * g]], c, 0.0125, 0.005); }
      if (type === 'boss' || type === 'apex' || type === 'juggernaut') { const bars = []; for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 0.30 * g, y = Y0 + LT * (0.62 + r() * 0.3); bars.push([x, y, -0.02, x + (r() - 0.5) * 0.25, y + 0.16 + r() * 0.22, -0.20 * g - r() * 0.14]); } const f = (x, y, z) => { let d = 1; for (const b of bars) d = Math.min(d, S.cap(x, y, z, b[0], b[1], b[2], b[3], b[4], b[5], 0.0125, 0.0115) - 0.002 * Math.sin((x + y - z) * 260)); return d; }; const bx = [-0.45 * g, Y0 + LT * 0.4, -0.45 * g, 0.45 * g, Y0 + LT * 1.75, 0.03]; const tint = (x, y, z, a, b, c, out) => { const n = 1 + 0.4 * S.noise(x * 30, y * 30, z * 30); out[0] = RUST[0] * n; out[1] = RUST[1] * n; out[2] = RUST[2] * n; out[3] = bloodAt(x, y, z) * 0.6; out[4] = 0.4; out[5] = 2; }; list.push({ group: 'gear', near: [{ m: yield* S.nets(f, bx, 0.0115) }], far: [{ m: yield* S.nets(f, bx, 0.02) }], weigh: (x, y, z, W) => { W.fill(0); W[B.chest] = 1; }, tint }); }
      if (type === 'demolisher') {
        const f = (x, y, z) => { const b = o.trunk(x, y, z, 1, 0.012, 0.012); let d = 1; for (let i = -1; i <= 1; i++) for (let j = 0; j < 2; j++) d = Math.min(d, S.box(x - i * 0.085 * g, y - Y0 - LT * (0.42 + j * 0.24), b - 0.030, 0.036 * g, 0.052 * g, 0.026, 0.006)); d = Math.min(d, Math.max(Math.abs(b - 0.006) - 0.005, Math.min(Math.abs(o.T(y) - 0.42), Math.abs(o.T(y) - 0.66)) * LT - 0.017)); return Math.min(d, S.box(x, y - Y0 - LT * 0.54, b - 0.066, 0.034, 0.024, 0.012, 0.004)); };
        const b = [-0.24 * g, Y0 + LT * 0.24, -0.20 * g, 0.24 * g, Y0 + LT * 0.84, 0.30 * g], tint = (x, y, z, a, c, e, out) => { const b1 = o.trunk(x, y, z, 1, 0.012, 0.012), st = b1 < 0.013; const c1 = st ? [0.03, 0.03, 0.03] : b1 > 0.058 ? [0.02, 0.022, 0.025] : [0.36, 0.30, 0.20]; const n = 1 + 0.12 * S.noise(x * 40, y * 40, z * 40); out[0] = c1[0] * n; out[1] = c1[1] * n; out[2] = c1[2] * n; out[3] = bloodAt(x, y, z) * 0.5; out[4] = 0.3; out[5] = 0; };
        list.push({ group: 'gear', near: [{ m: yield* S.nets(f, b, 0.011) }], far: [{ m: yield* S.nets(f, b, 0.023) }], weigh, tint }); yield* blobs('glow', [[0.018, Y0 + LT * 0.56, 0.108 * g + 0.096, 0.008]], [0.25, 3.4, 0.45], 0.005, 0);
      }
    };
  }

  // the numbers: the same seed always gives the same person, here and in the background worker
  function plan(type, seed) {
    const who = Z.Kinds && Z.Kinds.K[type] ? type : null; if (who) type = Z.Kinds.K[who].base; const r = rng(seed), s = genSpec(type, r); person(s, type, r); if (who) { Z.Kinds.dress(who, s, r, hx, pick); s.shoulder *= Math.pow(Z.Kinds.K[who].bulk, 0.6); }
    const isHuman = !!LIVE[type], H = s.height, legLen = H * s.legFrac, thighL = legLen * 0.52, shinL = legLen * 0.48, torsoL = H * 0.3, spineL = torsoL * 0.45, chestL = torsoL * 0.55, armL = H * s.armFrac, uaL = armL * 0.47, faL = armL * 0.385, hs = s.headScale * (type === 'boss' ? 1.15 : 1) * H / 1.78;
    const D = { H, thighL, shinL, uaL, faL, spineL, chestL, hs, shX: s.shoulder, hipX: s.hip, torsoL: 0.08 + spineL + chestL, neckL: s.neckLen + 0.04, rootY: s.legless ? 0.22 : legLen, palm: isHuman ? 0.9 : 0.35 };
    const J = (D.J = HU.joints(D)); s.hurt = [];
    if (!isHuman) { const n = (r() * 3.2 * (0.5 + s.blood * 0.5)) | 0, U = H / 1.75, g = U * Math.pow(s.bulk, 0.85) * s.wasted; if (s.ribsOut) s.hurt.push([0.085 * g * (r() < 0.5 ? 1 : -1), D.rootY + D.torsoL * (0.52 + r() * 0.15), 0.10 * g, 0.045 + r() * 0.025]); if (type === 'screamer') s.hurt.push([0, J.head[1] - 0.085, 0.055, 0.030]); for (let i = 0; i < n; i++) { const a = r() * 6.28, y = D.rootY + D.torsoL * (0.1 + r() * 0.8); s.hurt.push([Math.sin(a) * 0.145 * g, y, Math.cos(a) * 0.105 * g, 0.022 + r() * 0.03]); } if (r() < 0.5) { const k = r() < 0.5 ? 1 : -1, t = 0.15 + r() * 0.6; s.hurt.push([k * (D.shX + Math.sin(HU.LEAN) * armL * 0.85 * t), J.sh[1] - Math.cos(HU.LEAN) * armL * 0.85 * t, 0.03, 0.020 + r() * 0.015]); } }
    return { s, D, r, legLen };
  }
  // the whole figure in the sculpting pose, before it is given bones and cloth
  function* figure(type, seed) { const q = plan(type, seed); q.s.extra = Z.Kinds && Z.Kinds.K[type] ? null : extras(q.s, type); q.P = yield* HU.pieces(q.s, q.D, B, q.r); return q; }
  ZM.figure = figure; ZM.sculpted = (type, seed) => { const q = Z.Sculpt.run(figure(type, seed)); return { near: HU.gather(q.P, 'near', NB + 30), far: HU.gather(q.P, 'far', NB) }; };
  // made: the finished shapes when a worker already sculpted them
  function making(type, seed, made) {
    made = made || ZM.sculpted(type, seed); const { s, D, legLen } = plan(type, seed), T = ZM.T, { H, thighL, shinL, uaL, faL, spineL, chestL, hs } = D;
    // the skeleton: at rest the arms hang, but the body is sculpted with them held out
    const bones = []; for (let i = 0; i < NB; i++) bones.push(new Z.S.Bone());
    const link = (child, parent, x, y, z) => { bones[parent].add(bones[child]); bones[child].position.set(x, y, z); };
    bones[B.root].position.set(0, D.rootY, 0);
    link(B.spine, B.root, 0, 0.08, 0); link(B.chest, B.spine, 0, spineL, 0); link(B.neck, B.chest, 0, chestL, 0); link(B.head, B.neck, 0, D.neckL, 0.02); link(B.jaw, B.head, 0, 0.045 * hs, 0.004);
    for (const [k, ua, fa, ha, th, sh, ft] of [[1, B.lUA, B.lFA, B.lH, B.lTh, B.lSh, B.lF], [-1, B.rUA, B.rFA, B.rH, B.rTh, B.rSh, B.rF]]) { link(ua, B.chest, k * s.shoulder, chestL * 0.82, 0); link(fa, ua, 0, -uaL, 0); link(ha, fa, 0, -faL, 0); link(th, B.root, k * s.hip, -0.02, 0); link(sh, th, 0, -thighL, 0); link(ft, sh, 0, -shinL, 0); bones[ua].rotation.set(0, 0, k * HU.LEAN); bones[th].rotation.set(0, 0, k * HU.SPREAD); }
    bones[B.root].updateMatrixWorld(true); const inv = bones.map(b => new Z.M.Matrix4().copy(b.matrixWorld).invert()); for (const i of [B.lUA, B.rUA, B.lTh, B.rTh]) bones[i].rotation.set(0, 0, 0); bones[B.root].updateMatrixWorld(true);
    const geo = (G) => { const g = new Z.S.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new Z.S.BufferAttribute(a, k)); A('position', G.pos, 3); A('normal', G.nor, 3); A('uv', G.uv, 2); A('color', G.col, 3); A('aBody', G.body, 3); A('skinIndex', G.si, 4); A('skinWeight', G.sw, 4); g.setIndex(new Z.S.BufferAttribute(G.index, 1)); G.groups.forEach(([n, a, c], i) => g.addGroup(a, c, i)); g.computeBoundingSphere(); g.userData.groups = G.groups.map(q => q[0]); return g; };
    const near = geo(made.near), far = geo(made.far);
    // the cloth and skin they are made of
    const std = (o) => { const kind = o._body; delete o._body; const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, skinning: true, metalness: 0 }, o)); m._body = kind; return m; };
    const skinMat = std({ _body: s.dead ? 2 : 1, map: T.w_skin, normalMap: T.w_skinN, normalScale: new Z.M.Vector2(s.dead ? 1.5 : 0.8, s.dead ? 1.5 : 0.8), color: s.skin.clone(), roughness: s.dead ? 0.52 : 0.50 });
    const cloth = (w) => { const F = w ? FABRIC[w.fabric] : FABRIC.cotton, c = !w ? new Z.M.Color(1, 1, 1) : w.color ? w.color.clone() : lc(w.dye); return std({ _body: 3, map: T[F.map], normalMap: T[F.map + 'N'], normalScale: new Z.M.Vector2(1, 1), color: c, roughness: F.rough || 0.9 }); };
    const topMat = cloth(s.wear.top), botMat = cloth(s.wear.bottom), eyesLit = std({ _body: 5, color: 0xffffff, roughness: 0.16 }); if (s.dead) eyesLit.emissive.setRGB(0.035, 0.030, 0.018);
    const hairMat = std({ _body: 4, map: T.w_hair, normalMap: T.w_hairN, color: s.hair ? s.hair.clone() : lc(0x2a2018), roughness: 0.55 }), gearMat = std({ _body: 6, map: T.w_canvas, normalMap: T.w_canvasN, color: 0xffffff, roughness: 0.85 });
    const matFor = { skin: skinMat, top: topMat, bottom: botMat, eyes: eyesLit, hair: hairMat, gear: gearMat, glow: eyeMat }, mats = near.userData.groups.map(k => matFor[k]);
    if (far.userData.groups.length !== near.userData.groups.length) { const g = near.userData.groups, f = far.groups.map((q, i) => [far.userData.groups[i], q]); far.groups = []; g.forEach((n, i) => { const q = f.find(e => e[0] === n); far.addGroup(q ? q[1].start : 0, q ? q[1].count : 0, i); }); }
    const mesh = new Z.S.SkinnedMesh(near, mats), skeleton = Z.Hands.give(new Z.S.Skeleton(bones, inv), s, D, B.lH, B.rH, s.handPose); mesh.add(bones[B.root]); mesh.bind(skeleton, new Z.M.Matrix4());
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.near = near; mesh.userData.far = far;
    return { mesh, bones, skeleton, spec: s, dims: { legLen, thighL, shinL, uaL, faL, spineL, chestL, H, hs }, rest: bones.map(b => b.quaternion.clone()), mats: [skinMat, topMat, botMat] };
  }
  const buildZombie = (type, seed) => making(type, seed);
  // the cloth of your own sleeves and your skin, for the arms you see (weapons.js)
  ZM.ownCloth = () => { const s = plan('player', 4242).s, w = s.wear.top, F = FABRIC[w.fabric], T = ZM.T, m = (o, k) => { const q = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, metalness: 0 }, o)); q._body = k; return q; };
    return { sleeve: m({ map: T[F.map], normalMap: T[F.map + 'N'], color: w.color.clone(), roughness: F.rough || 0.9 }, 3), glove: m({ map: T.w_canvas, normalMap: T.w_canvasN, color: 0xffffff, roughness: 0.82 }, 6), skin: m({ map: T.w_skin, normalMap: T.w_skinN, color: s.skin.clone(), roughness: 0.5 }, 1), nail: new THREE.MeshStandardMaterial({ vertexColors: true, color: s.skin.clone().lerp(new Z.M.Color(0.72, 0.46, 0.38), 0.45), roughness: 0.27, metalness: 0 }) }; };
  ZM.build = buildZombie; ZM.genSpec = genSpec; ZM.person = person;
  // far away a body is drawn with a tenth of the points
  ZM.detail = (mesh, d) => { const u = mesh.userData; if (!u.far) return; const g = mesh.geometry === u.near ? (d > 17 ? u.far : u.near) : (d < 15 ? u.near : u.far); if (g !== mesh.geometry) mesh.geometry = g; if (mesh.skeleton.fingers) mesh.skeleton.fingers.near = g === u.near; };

  ZM.details = (cam) => {
    const p = cam.position, go = (o, q) => { if (o && o.userData.far) ZM.detail(o, Math.hypot(q.x - p.x, q.y + 1 - p.y, q.z - p.z) * (cam.fov ? Math.min(1, cam.fov / 70) : 1) * soon); }, soon = Z.quality && Z.quality.grass < 0.6 ? 2.2 : Z.quality && Z.quality.grass < 0.9 ? 1.25 : 1;
    for (const z of ZM.list) go(z.mesh, z.pos); for (const c of ZM.corpses) if (c.mesh && c.zb) go(c.mesh, c.zb.pos);
    if (Z.NPCs) for (const u of Z.NPCs.units) go(u.skinnedMesh, u.pos);
  };

  // ---- shared bodies: each type keeps a few, and every spawn reuses one with its own bones and materials. Sculpting
  // one takes a while, so background workers do it from the moment the game starts (body_worker.js). Until a body asked
  // for is ready, another of its kind stands in; only the very first of a kind may have to be made on the spot.
  const VARIANTS = 6, many = (type) => (Z.Kinds && Z.Kinds.K[type] ? 3 : VARIANTS);
  const _protos = new Map();
  const protoSeed = (v, type) => { let s = 7919 * (v + 1) + 13; if (Z.Kinds && Z.Kinds.K[type]) s += 104729 * (Z.Kinds.ids.indexOf(type) + 1); return s; }; // (no two kinds share a face)
  const store = (key, p) => { for (const g of [p.mesh.userData.near, p.mesh.userData.far]) g.userData.shared = true; _protos.set(key, p); return p; }; // Z.disposeObj skips shared geometry
  function protoFor(type, v) {
    const p = _protos.get(type + ':' + v) || take(type, v); if (p) return p;
    const N = many(type); for (let i = 1; i < N; i++) { const q = _protos.get(type + ':' + ((v + i) % N)) || take(type, (v + i) % N); if (q) return q; }
    if (N < VARIANTS && crew) for (const o of Z.Kinds.of[Z.Kinds.K[type].side]) for (let i = 0; i < N; i++) { const q = _protos.get(o + ':' + i) || take(o, i); if (q) return q; } // someone else of their side, sooner than a wait
    if (N === VARIANTS && crew && crew.length) { // the workers are still at it: another of the dead stands in this once, sooner than the game standing still
      if (todo) { const i = todo.findIndex(j => j[0] === type); if (i > 0) todo.unshift(todo.splice(i, 1)[0]); }
      for (const o of WARM) if (!(Z.Kinds && Z.Kinds.K[o])) for (let i = 0; i < 2; i++) { const q = _protos.get(o + ':' + i) || take(o, i); if (q) return q; }
    }
    return store(type + ':' + v, buildZombie(type, protoSeed(v, type)));
  }
  ZM.prime = (type, v = 0) => { const k = type + ':' + v; return !!(_protos.get(k) || take(type, v) || store(k, buildZombie(type, protoSeed(v, type)))); }; // made now, whatever it takes (pictures and tests)
  function instanceOf(p) {
    const bones = p.bones.map(() => new Z.S.Bone());
    p.bones.forEach((pb, i) => {
      const b = bones[i]; b.position.copy(pb.position); b.quaternion.copy(pb.quaternion); b.scale.copy(pb.scale);
      const pi = p.bones.indexOf(pb.parent); if (pi >= 0) bones[pi].add(b);
    });
    const cloned = new Map();
    const cl = (m) => { if (!m || m === eyeMat) return m; let c = cloned.get(m); if (!c) { c = m.clone(); cloned.set(m, c); } return c; };
    const mats = Array.isArray(p.mesh.material) ? p.mesh.material.map(cl) : cl(p.mesh.material);
    const mesh = new Z.S.SkinnedMesh(p.mesh.userData.near, mats);
    mesh.add(bones[B.root]);
    const skeleton = new Z.S.Skeleton(bones, p.skeleton.boneInverses.map(m => m.clone())); Z.Hands.giveAgain(skeleton, p.skeleton.fingers);
    mesh.bind(skeleton, p.mesh.bindMatrix);
    // culled against a widened bind-pose sphere (see engine_gl _inFrustum), so zombies behind you aren't drawn
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = true;
    mesh.userData.sharedGeo = true; mesh.userData.near = p.mesh.userData.near; mesh.userData.far = p.mesh.userData.far;
    return { mesh, bones, skeleton, fingers: skeleton.fingers, spec: Object.assign({}, p.spec), dims: p.dims, rest: p.rest.map(q => q.clone()), mats: p.mats.map(cl), variant: p };
  }
  // another of the same body, stood up straight, whatever the first one is doing
  ZM.clone = (built) => { const c = instanceOf(Object.assign({}, built, { rest: built.rest })); c.bones.forEach((b, i) => { b.scale.set(1, 1, 1); b.quaternion.copy(built.rest[i]); }); return c; };
  ZM.instance = (type, seed) => instanceOf(protoFor(type, ((seed >>> 0) % many(type))));
  const PEOPLE = Z.Kinds ? Z.Kinds.ids : ['raider', 'ally', 'militia'], WARM = ['walker', 'runner', 'raider_gunner', 'ally_hunter', 'militia_trooper', 'crawler', 'brute', 'screamer', 'spitter', 'stalker', 'bloater', 'climber', 'drowned', 'riot', 'juggernaut', 'demolisher', 'boss', 'apex']; for (const k of PEOPLE) if (!WARM.includes(k)) WARM.push(k);
  const _made = new Map(); let todo = null, crew = null; // shapes back from the workers, still without bones and materials
  const take = (type, v) => { const key = type + ':' + v, m = _made.get(key); if (!m) return null; _made.delete(key); return store(key, making(type, protoSeed(v, type), m)); };
  ZM.startSculpting = () => {
    if (crew || typeof Worker !== 'function') return; crew = []; todo = []; for (let v = 0; v < VARIANTS; v++) for (const t of WARM) if (v < 2 || (v < many(t) && WARM.indexOf(t) < 14)) todo.push([t, v]);
    const feed = (w) => { let j; do j = todo.shift(); while (j && _protos.has(j[0] + ':' + j[1])); if (!j) { w.terminate(); crew.splice(crew.indexOf(w), 1); return; } w.job = j; w.postMessage({ type: j[0], seed: protoSeed(j[1], j[0]) }); };
    const n = Math.max(1, Math.min(3, ((navigator && navigator.hardwareConcurrency) || 4) - 2));
    for (let i = 0; i < n; i++) { let w; try { w = new Worker('/js/body_worker.js'); } catch (e) { break; } crew.push(w); w.onmessage = (ev) => { const [t, v] = w.job; if (ev.data.near && !_protos.has(t + ':' + v)) _made.set(t + ':' + v, ev.data); else if (ev.data.error) console.warn('body worker', ev.data.error); feed(w); }; w.onerror = () => { const k = crew.indexOf(w); if (k >= 0) crew.splice(k, 1); try { w.terminate(); } catch (e) { /* gone */ } }; feed(w); }
  };
  // turn one finished shape into a body; false once every common one is there
  ZM.warmOne = () => {
    for (const key of _made.keys()) { const [t, v] = key.split(':'); take(t, +v); return true; }
    if (crew && crew.length) return true;
    for (let v = 0; v < 2; v++) for (const t of WARM) if (!_protos.has(t + ':' + v)) { if (crew) return false; protoFor(t, v); return true; } // no workers here: a few by hand
    return false;
  };
  // is this one's own body there, or would somebody else stand in? Asking moves it to the front
  ZM.bodyReady = (type, seed) => { const v = (seed >>> 0) % many(type), k = type + ':' + v; if (_protos.has(k) || _made.has(k) || !crew || !crew.length) return true; if (todo) { const i = todo.findIndex(j => j[0] === type && j[1] === v); if (i > 0) todo.unshift(todo.splice(i, 1)[0]); } return false; };
  ZM.protoCount = () => _protos.size;
  ZM.isShared = (geo) => { for (const p of _protos.values()) if (p.mesh.userData.near === geo || p.mesh.userData.far === geo) return true; return false; };
  ZM.SKIN_TONES = SKIN_TONES; ZM.TOPS = TOPS; ZM.BOTTOMS = BOTTOMS;
})();
