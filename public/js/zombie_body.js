// Zombie bodies: every body is generated from a seed (proportions, face, skin, decay, clothing, wounds,
// missing limbs, hair, posture), sculpted, painted and rigged on an 18-bone skeleton. Building one costs
// 50 to 100 ms, so a few prototypes per type are built once and shared (ZM.instance).
// Loaded before zombie.js, which adds spawning, animation, AI, navigation and ragdolls to Z.Zombies.
(() => {
  const Z = window.Z;
  const { clamp, lerp, smooth, rng, fbm, N1, N2, N3, lc } = Z;
  const ZM = (Z.Zombies = { list: [], corpses: [] });

  const B = { root: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, lUA: 6, lFA: 7, lH: 8, rUA: 9, rFA: 10, rH: 11, lTh: 12, lSh: 13, lF: 14, rTh: 15, rSh: 16, rF: 17 };
  ZM.B = B;
  const NB = 18;
  const _v = new Z.M.Vector3();

  // ---------------------------------------------------------------- shared materials
  let eyeMat = null;
  ZM.init = (scene, T) => {
    ZM.scene = scene; ZM.T = T;
    eyeMat = new THREE.MeshBasicMaterial({ vertexColors: true, skinning: true });
    ZM.eyeMat = eyeMat;
  };

  // ---------------------------------------------------------------- geometry builders (bone-local space, then baked to bind space)
  // A tapered tube along -Y from 0 to -len. prof(t) -> [rx, rz] radius scales; noise makes every one lumpy in its own way.
  function tube(len, prof, seg, rings, r, ex = {}) {
    const g = Z.Geo.cylinder(1, 1, 1, seg, rings, false);
    g.translate(0, -0.5, 0);
    const p = g.attributes.position, nseed = r() * 100;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), zz = p.getZ(i), t = -y;
      const [rx, rz] = prof(t);
      const a = Math.atan2(zz, x);
      const lump = 1 + (fbm(a * 1.3 + nseed, t * 3 + nseed, 3, N1) - 0.5) * (ex.lump || 0.25);
      const flat = Math.abs(y + 0.5) > 0.499 ? 0.92 : 1; // slight cap shrink to hide seams
      p.setXYZ(i, x * rx * lump * flat + (ex.bendX || 0) * Math.sin(t * Math.PI), y * len, zz * rz * lump * flat + (ex.bendZ || 0) * Math.sin(t * Math.PI));
    }
    g.computeVertexNormals();
    return g;
  }
  function blob(rx, ry, rz, r, wseg = 14, hseg = 10, lump = 0.12) {
    const g = Z.Geo.sphere(1, wseg, hseg);
    const p = g.attributes.position, s = r() * 50;
    for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i); const n = 1 + (fbm(_v.x * 1.7 + s, _v.y * 1.7 + _v.z * 1.3, 3, N2) - 0.5) * lump; p.setXYZ(i, _v.x * rx * n, _v.y * ry * n, _v.z * rz * n); }
    g.computeVertexNormals();
    return g;
  }
  // colour every vertex of a geometry (vertex colours multiply the material colour)
  function paint(g, fn) {
    const p = g.attributes.position, c = new Float32Array(p.count * 3), o = [1, 1, 1];
    for (let i = 0; i < p.count; i++) { o[0] = o[1] = o[2] = 1; fn(p.getX(i), p.getY(i), p.getZ(i), o); c[i * 3] = o[0]; c[i * 3 + 1] = o[1]; c[i * 3 + 2] = o[2]; }
    g.setAttribute('color', new Z.S.BufferAttribute(c, 3));
    return g;
  }
  function prep(g) {
    let n = g.index ? g.toNonIndexed() : g;
    if (!n.attributes.color) paint(n, () => {});
    if (!n.attributes.uv) n.setAttribute('uv', new Z.S.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
    return n;
  }

  // ---------------------------------------------------------------- the generator
  const SKIN_TONES = [0xc89a7a, 0xa87858, 0x8a5a3e, 0x5e3a26, 0xd8b090, 0x9a7050, 0x6e4632];
  const DECAY = [0x7a8a6a, 0x6a7a74, 0x8a8a7a, 0x5a6a5a, 0x7a6a5a];
  const HAIR = [0x1a1410, 0x3a2a1a, 0x6a5030, 0x8a8478, 0x2a2420, 0xa08050, 0x4a1a10];
  const TOPS = ['plaidR', 'plaidB', 'shirtW', 'tee', 'teeR', 'jacket', 'overall', 'rag', null];
  const BOTTOMS = ['denim', 'khaki', 'overall', 'rag', 'denim', 'tee'];

  function genSpec(type, r) {
    const s = { type };
    const big = type === 'brute' || type === 'juggernaut' || type === 'boss' || type === 'demolisher' || type === 'apex';
    const thin = type === 'runner' || type === 'climber' || type === 'screamer' || type === 'stalker';
    s.height = (type === 'apex' ? 2.85 : type === 'boss' ? 2.55 : type === 'juggernaut' ? 2.26 : big ? 2.05 : type === 'climber' || type === 'stalker' ? 1.56 : type === 'screamer' ? 1.74 : 1.62) + r() * 0.26 + (thin ? 0.04 : 0);
    s.bulk = (type === 'juggernaut' ? 1.58 : big ? 1.45 : type === 'screamer' ? 0.72 : thin ? 0.78 : type === 'spitter' ? 0.88 : 0.9 + r() * 0.28) * (type === 'apex' ? 1.38 : type === 'boss' ? 1.25 : 1);
    s.belly = type === 'bloater' ? 2.02 + r() * 0.36 : type === 'spitter' ? 1.28 + r() * 0.2 : r() < 0.3 ? 1.15 + r() * 0.25 : 0.9 + r() * 0.15;
    s.shoulder = 0.19 * s.bulk + r() * 0.03;
    s.hip = 0.1 * (0.9 + s.bulk * 0.2);
    s.legFrac = 0.47 + r() * 0.04;
    s.armFrac = type === 'stalker' ? 0.48 + r() * 0.04 : 0.42 + r() * 0.05;
    s.headScale = 0.9 + r() * 0.22;
    s.neckLen = type === 'screamer' ? 0.13 + r() * 0.04 : 0.06 + r() * 0.06;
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
    s.cap = (type === 'screamer' || type === 'stalker' || type === 'spitter') ? null : r() < 0.18 ? (r() < 0.5 ? 'cap' : 'hard') : null;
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
      s.height = type === 'ally' || type === 'militia' ? 1.80 : 1.78; s.bulk = type === 'raider' || type === 'militia' ? 1.05 : 1.0; s.belly = 0.82; s.shoulder = 0.205;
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

  function buildZombie(type, seed) {
    const r = rng(seed), s = genSpec(type, r), T = ZM.T;
    const isHuman = type === 'player' || type === 'raider' || type === 'ally' || type === 'militia';
    const isHero = isHuman || type === 'juggernaut' || type === 'boss' || type === 'apex';
    const H = s.height, legLen = H * s.legFrac, thighL = legLen * 0.52, shinL = legLen * 0.48;
    const torsoL = H * 0.3, spineL = torsoL * 0.45, chestL = torsoL * 0.55;
    const armL = H * s.armFrac, uaL = armL * 0.47, faL = armL * 0.41;
    const hs = s.headScale * (type === 'boss' ? 1.15 : 1);
    // skeleton (rest pose)
    const bones = []; for (let i = 0; i < NB; i++) { const b = new Z.S.Bone(); bones.push(b); }
    const link = (child, parent, x, y, z) => { bones[parent].add(bones[child]); bones[child].position.set(x, y, z); };
    bones[B.root].position.set(0, s.legless ? 0.22 : legLen, 0);
    link(B.spine, B.root, 0, 0.08, 0); link(B.chest, B.spine, 0, spineL, 0); link(B.neck, B.chest, 0, chestL, 0.0);
    link(B.head, B.neck, 0, s.neckLen + 0.04, 0.02); link(B.jaw, B.head, 0, 0.02, 0.05);
    link(B.lUA, B.chest, s.shoulder, chestL * 0.82, 0); link(B.lFA, B.lUA, 0, -uaL, 0); link(B.lH, B.lFA, 0, -faL, 0);
    link(B.rUA, B.chest, -s.shoulder, chestL * 0.82, 0); link(B.rFA, B.rUA, 0, -uaL, 0); link(B.rH, B.rFA, 0, -faL, 0);
    link(B.lTh, B.root, s.hip, -0.02, 0); link(B.lSh, B.lTh, 0, -thighL, 0); link(B.lF, B.lSh, 0, -shinL, 0);
    link(B.rTh, B.root, -s.hip, -0.02, 0); link(B.rSh, B.rTh, 0, -thighL, 0); link(B.rF, B.rSh, 0, -shinL, 0);
    bones[B.root].updateMatrixWorld(true);

    const groups = { skin: [], top: [], bottom: [], eyes: [], gear: [] };
    const bw = s.bulk;
    const skinCol = (x, y, z, o, extra = 0) => {
      const n = fbm(x * 9 + seed % 97, y * 9 + z * 7, 3, N3);
      const bruise = smooth(0.62, 0.75, n) * s.decay;
      o[0] = 1 - bruise * 0.45; o[1] = 1 - bruise * 0.35; o[2] = 1 - bruise * 0.2;
      const bl = smooth(0.68, 0.8, fbm(x * 6 + 3, y * 6 - z * 4, 3, N1)) * s.blood;
      o[0] = lerp(o[0], 0.55, bl); o[1] = lerp(o[1], 0.06, bl); o[2] = lerp(o[2], 0.05, bl);
      if (extra) { o[0] *= 1 - extra; o[1] *= 1 - extra; o[2] *= 1 - extra; }
    };
    // part: geometry in bone-local space, assigned rigidly (or blended with a second bone)
    const part = (bucket, geo, bone, uvOff = true, fn = null) => {
      const g = prep(geo);
      if (fn) paint(g, fn);
      bones[bone].updateMatrixWorld(true);
      g.applyMatrix4(bones[bone].matrixWorld);
      const n = g.attributes.position.count, si = new Float32Array(n * 4), sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; }
      g.setAttribute('skinIndex', new Z.S.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new Z.S.BufferAttribute(sw, 4));
      if (uvOff) { const uv = g.attributes.uv, du = r(), dv = r(); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.5 + du, uv.getY(i) * 1.5 + dv); }
      groups[bucket].push(g);
      return g;
    };
    // ---- AAA HD anatomically sculpted legs (24x14 rings, quad/hamstring/calf/patella caps, treaded combat boots)
    for (const side of [1, -1]) {
      const th = side > 0 ? B.lTh : B.rTh, sh = side > 0 ? B.lSh : B.rSh, ft = side > 0 ? B.lF : B.rF;
      const thighR = 0.089 * bw, shinR = 0.063 * bw;
      if (s.legless) {
        part('skin', tube(0.13, t => [thighR * (1 - t * 0.3), thighR * 0.9], 18, 6, r), th, true, (x, y, z, o) => { skinCol(x, y, z, o); if (y < -0.08) { o[0] = 0.4; o[1] = 0.04; o[2] = 0.03; } });
        continue;
      }
      const thighG = tube(thighL, t => {
        const quad = 1 + Math.sin(clamp(t * 1.42, 0, Math.PI)) * 0.16;
        const k = lerp(1.06, 0.67, t) * quad;
        return [thighR * k, thighR * k * (1.08 + Math.sin(t * Math.PI) * 0.10)];
      }, isHero ? 22 : 18, isHero ? 12 : 9, r, { lump: isHuman ? 0.045 : 0.20 });
      const shinG = tube(shinL, t => {
        const calf = 1 + Math.sin(clamp((t - 0.05) * 2.4, 0, Math.PI)) * 0.34;
        const ankle = t > 0.76 ? lerp(1, 0.68, (t - 0.76) / 0.24) : 1;
        return [shinR * calf * ankle * lerp(0.98, 0.64, t), shinR * calf * ankle * lerp(1.10, 0.68, t)];
      }, isHero ? 22 : 18, isHero ? 12 : 9, r, { bendZ: -0.016, lump: isHuman ? 0.04 : 0.20 });
      const pantsOn = !!s.bottom && !(s.bottom === 'tee');
      part(pantsOn ? 'bottom' : 'skin', thighG, th, true, pantsOn ? null : skinCol);
      // Rounded patella / knee joint cap to eliminate silhouette pinching when running/crouching
      const kneeG = blob(shinR * 1.07, shinR * 1.04, shinR * 1.14, r, isHero ? 14 : 12, isHero ? 10 : 8, isHuman ? 0.025 : 0.10);
      part(pantsOn ? 'bottom' : 'skin', kneeG, sh, true, pantsOn ? null : skinCol);
      const shorts = pantsOn && !isHuman && r() < 0.15;
      part(pantsOn && !shorts ? 'bottom' : 'skin', shinG, sh, true, pantsOn && !shorts ? null : skinCol);
      // AAA Multi-part Lugged Combat Boot / Sculpted Foot
      if (isHuman || s.shoes) {
        const bootUpper = blob(0.062 * bw, 0.056, 0.146, r, isHero ? 18 : 14, isHero ? 12 : 10, isHuman ? 0.025 : 0.07); bootUpper.translate(0, -0.020, 0.064);
        part('skin', bootUpper, ft, true, (x, y, z, o) => { const sole = y < -0.052; o[0] = sole ? 0.05 : 0.16; o[1] = sole ? 0.05 : 0.13; o[2] = sole ? 0.05 : 0.10; });
        if (isHero) {
          const toeCap = blob(0.058 * bw, 0.040, 0.062, r, 12, 8, 0.02); toeCap.translate(0, -0.034, 0.156);
          part('gear', toeCap, ft, true);
          const soleG = Z.Geo.bevelBox(0.122 * bw, 0.028, 0.275, 0.008, 1); soleG.translate(0, -0.064, 0.062);
          part('gear', soleG, ft, true);
          const heelG = Z.Geo.bevelBox(0.114 * bw, 0.022, 0.082, 0.006, 1); heelG.translate(0, -0.072, -0.032);
          part('gear', heelG, ft, true);
          const cuff = Z.Geo.cylinder(0.062 * bw, 0.068 * bw, 0.115, 16, 2); cuff.translate(0, 0.036, 0.0);
          part('gear', cuff, ft, true);
        }
      } else {
        const fg = blob(0.058 * bw, 0.048, 0.138, r, 14, 10, 0.08); fg.translate(0, -0.028, 0.062);
        part('skin', fg, ft, true, skinCol);
      }
    }
    // ---- AAA HD anatomically sculpted pelvis / torso (32x16 rings: pectorals, obliques, clavicles, scapulae, spine furrow)
    {
      const ring = (t) => { // t 0 pelvis -> 1 shoulders
        const hips = 0.175 * bw, waist = 0.141 * bw * (s.belly > 1.3 ? s.belly * 0.8 : 1), chest = 0.202 * bw;
        const w = t < 0.35 ? lerp(hips, waist, t / 0.35) : lerp(waist, chest, smooth(0.35, 0.82, t)) * (t > 0.9 ? lerp(1, 0.72, (t - 0.9) / 0.1) : 1);
        const belly = Math.exp(-Math.pow((t - 0.35) / 0.18, 2)) * (s.belly - 0.9) * 0.125;
        const d = w * 0.64 + belly;
        return [w, d, belly];
      };
      const build = (y0, y1, t0, t1, bone, bucket, inflate, fn) => {
        const g = Z.Geo.cylinder(1, 1, 1, isHero ? 28 : 22, isHero ? 14 : 10, false); g.translate(0, 0.5, 0);
        const p = g.attributes.position, sd = r() * 10;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), zz = p.getZ(i), t = lerp(t0, t1, y);
          const [w, d, belly] = ring(t);
          const a = Math.atan2(zz, x);
          const lump = 1 + (fbm(a * 1.4 + sd, t * 4.5, 3, N2) - 0.5) * (isHuman ? 0.035 : 0.14);
          // Deep anatomical musculature: pectorals, sternum groove, ab/oblique contour, scapulae & spine furrow
          const pec = (zz > 0.22 && t > 0.60 && t < 0.92) ? Math.sin(clamp((t - 0.60) / 0.32, 0, 1) * Math.PI) * Math.sin(clamp(Math.abs(x) * 1.55, 0, 1) * Math.PI) * 0.15 : 0;
          const sternum = (zz > 0.58 && Math.abs(x) < 0.22 && t > 0.56 && t < 0.90) ? -0.065 * (1 - Math.abs(x) / 0.22) : 0;
          const lats = (zz < 0.1 && Math.abs(x) > 0.65 && t > 0.45 && t < 0.85) ? 0.08 * Math.sin(((t - 0.45) / 0.40) * Math.PI) : 0;
          const scap = (zz < -0.35 && Math.abs(x) > 0.24 && Math.abs(x) < 0.72 && t > 0.62 && t < 0.90) ? 0.065 * Math.sin(((t - 0.62) / 0.28) * Math.PI) : 0;
          const spineGroove = (zz < -0.52 && Math.abs(x) < 0.24) ? -0.085 * (1 - Math.abs(x) / 0.24) : 0;
          const clav = (t > 0.85 && t < 0.96 && zz > 0.1) ? 0.052 * Math.sin(((t - 0.85) / 0.11) * Math.PI) : 0;
          const front = zz > 0 ? 1 + belly * 3 + pec + sternum + clav : 1 + spineGroove + scap;
          p.setXYZ(i, x * w * inflate * lump * (1 + lats), lerp(y0, y1, y), zz * d * inflate * lump * front + (zz > 0 ? 0 : 0.01));
        }
        g.computeVertexNormals();
        part(bucket, g, bone, true, fn);
      };
      const topOn = !!s.top;
      const ribs = (x, y, z, o) => { skinCol(x, y, z, o); if (s.ribsOut && z > 0.04 && y > 0.04 && y < 0.2 && x > 0) { const rib = Math.abs(Math.sin(y * 70)); o[0] = lerp(0.55, 0.8, rib); o[1] = lerp(0.08, 0.72, rib); o[2] = lerp(0.06, 0.6, rib); } };
      build(-0.12, 0.08 + 0.02, 0, 0.18, B.root, s.bottom ? 'bottom' : 'skin', 1.02, s.bottom ? null : skinCol);
      build(0, spineL + 0.02, 0.18, 0.55, B.spine, topOn ? 'top' : 'skin', topOn ? 1.04 : 1, topOn ? null : ribs);
      build(0, chestL, 0.55, 1.0, B.chest, topOn ? 'top' : 'skin', topOn ? 1.05 : 1, topOn ? null : ribs);
      // Sculpted shirt/jacket collar ring around neck base
      if (topOn) {
        const collar = Z.Geo.torus(0.078 * bw, 0.022, 10, 20);
        collar.rotateX(Math.PI / 2); collar.translate(0, chestL * 0.97, 0.005);
        part('top', collar, B.chest, true);
      }
      if (topOn && s.ribsOut) build(0.02, chestL * 0.6, 0.55, 0.8, B.chest, 'skin', 0.98, ribs);
      // 3D curved protruding rib bones on decayed ribsOut zombies
      if (s.ribsOut && !isHuman) {
        for (let ri = 0; ri < 4; ri++) {
          const rg = Z.Geo.torus(0.115 * bw, 0.0085, 8, 16, Math.PI * 0.58);
          rg.rotateX(Math.PI / 2); rg.rotateY(-0.2); rg.translate(0.015, chestL * (0.18 + ri * 0.14), 0.025 * bw);
          part('skin', rg, B.chest, false, (x, y, z, o) => { o[0] = 1.18; o[1] = 1.08; o[2] = 0.88; });
        }
      }
    }
    // ---- AAA HD sculpted arms (22x12 rings, deltoid shoulder caps, elbows & 5 articulated curved fingers)
    for (const side of [1, -1]) {
      const ua = side > 0 ? B.lUA : B.rUA, fa = side > 0 ? B.lFA : B.rFA, hb = side > 0 ? B.lH : B.rH;
      const miss = side > 0 ? s.missingL : s.missingR;
      const sleeve = s.top && s.top !== 'overall';
      // Smooth deltoid shoulder cap connecting chest to upper arm
      const deltG = blob(0.070 * bw * (sleeve ? 1.12 : 1), 0.070 * bw, 0.068 * bw * (sleeve ? 1.12 : 1), r, 18, 14, isHuman ? 0.025 : 0.10);
      deltG.translate(0, -0.012, 0);
      part(sleeve ? 'top' : 'skin', deltG, ua, true, sleeve ? null : skinCol);
      if (miss === 'arm') { // a ragged stump at the shoulder
        part('skin', tube(0.09, t => [0.068 * bw * (1 - t * 0.4), 0.068 * bw], 16, 6, r), ua, true, (x, y, z, o) => { skinCol(x, y, z, o); if (y < -0.04) { o[0] = 0.45; o[1] = 0.05; o[2] = 0.04; } });
        continue;
      }
      const uaR = 0.055 * bw, faR = 0.045 * bw;
      part(sleeve ? 'top' : 'skin', tube(uaL, t => {
        const bicep = 1 + Math.sin(clamp(t * 1.15, 0, 1) * Math.PI) * 0.24;
        const k = bicep * lerp(1.03, 0.78, t);
        return [uaR * k * (sleeve ? 1.12 : 1), uaR * k * (sleeve ? 1.12 : 1.07)];
      }, isHero ? 20 : 16, isHero ? 10 : 8, r, { lump: isHuman ? 0.04 : 0.19 }), ua, true, sleeve ? null : skinCol);
      if (miss === 'fore') { part('skin', tube(0.08, t => [faR, faR], 14, 5, r), fa, true, (x, y, z, o) => { o[0] = 0.5; o[1] = 0.06; o[2] = 0.05; }); continue; }
      const elbowG = blob(faR * 1.06, faR * 0.98, faR * 1.04, r, 12, 8, 0.05);
      part(sleeve && s.longSleeve ? 'top' : 'skin', elbowG, fa, true, sleeve && s.longSleeve ? null : skinCol);
      part(sleeve && s.longSleeve ? 'top' : 'skin', tube(faL, t => {
        const brac = 1 + Math.sin(clamp(t * 2.2, 0, Math.PI)) * 0.18;
        const k = lerp(1.14, 0.68, t) * brac;
        return [faR * k, faR * k * 0.88];
      }, isHero ? 20 : 16, isHero ? 10 : 8, r, { lump: isHuman ? 0.04 : 0.19 }), fa, true, sleeve && s.longSleeve ? null : skinCol);
      // Tactical wrist cuff on soldiers/player
      if (isHuman) {
        const cuff = Z.Geo.torus(faR * 0.76, 0.011, 8, 16);
        cuff.rotateX(Math.PI / 2); cuff.translate(0, -faL * 0.95, 0);
        part('gear', cuff, fa, true);
      }
      // AAA HD sculpted hand with 5 articulated curved fingers & knuckles (tactical gloved on soldiers!)
      const hg = blob(0.046 * bw, 0.058, 0.024 * bw, r, 14, 10, 0.06); hg.translate(0, -0.05, 0);
      const fingers = [];
      for (let f = 0; f < 4; f++) {
        const flen = (f === 1 || f === 2 ? 0.078 : 0.066) + r() * 0.012;
        const fgeo = tube(flen, t => [0.0095 * (1 - t * 0.28), 0.0095 * (1 - t * 0.34)], isHero ? 8 : 7, isHero ? 5 : 4, r, { bendZ: 0.020 + r() * 0.015, lump: isHuman ? 0.04 : 0.08 });
        fgeo.translate((f - 1.5) * 0.0185, -0.098, 0);
        fingers.push(prep(fgeo));
      }
      const thumb = tube(0.062, t => [0.011 * (1 - t * 0.22), 0.011 * (1 - t * 0.25)], isHero ? 8 : 7, 4, r, { bendZ: 0.014, lump: isHuman ? 0.04 : 0.08 });
      thumb.rotateZ(side * 0.58); thumb.translate(side * 0.036, -0.042, 0.012); fingers.push(prep(thumb));
      const handG = Z.Geo.merge([prep(hg), ...fingers]);
      if (type === 'raider' || type === 'ally') {
        part('gear', handG, hb, true);
      } else {
        part('skin', handG, hb, true, (x, y, z, o) => { skinCol(x, y, z, o, 0.08); if (y < -0.13) { o[0] *= 0.55; o[1] *= 0.5; o[2] *= 0.45; } });
      }
    }
    // ---- AAA Tactical Kit for Player, Allies & Raiders: Beveled Plate Carrier, MOLLE, Mag Pouches, Radio, Holsters, Knee Pads!
    if (isHuman) {
      const bplate = (w, h, d, x, y, z, bone, rx = 0, bev = 0.012) => {
        const g = Z.Geo.bevelBox(w, h, d, bev, 2);
        if (rx) g.rotateX(rx);
        g.translate(x, y, z);
        part('gear', g, bone, true);
      };
      const cw = 0.195 * bw, cd = cw * 0.64;
      bplate(cw * 1.48, chestL * 0.78, 0.048, 0, chestL * 0.42, cd + 0.030, B.chest, 0, 0.016);      // curved beveled front SAPI plate
      bplate(cw * 1.44, chestL * 0.80, 0.044, 0, chestL * 0.45, -cd - 0.028, B.chest, 0, 0.015);     // back SAPI plate
      for (const sx of [-1, 1]) {
        bplate(0.038, chestL * 0.56, cd * 1.65, sx * cw * 1.0, chestL * 0.30, 0, B.chest, 0, 0.010); // side cummerbund
        bplate(0.062, 0.026, 0.22, sx * 0.082, chestL * 0.88, 0, B.chest, 0, 0.008);                 // padded shoulder straps
      }
      // 3D AR-15 / AK triple magazine pouches with retention bungee flaps
      for (const sx of [-0.088, 0, 0.088]) {
        bplate(0.072, 0.125, 0.052, sx, chestL * 0.22, cd + 0.076, B.chest, 0, 0.011);
        bplate(0.058, 0.024, 0.042, sx, chestL * 0.31, cd + 0.074, B.chest, 0, 0.006);
      }
      bplate(0.115, 0.072, 0.046, 0.072, chestL * 0.62, cd + 0.072, B.chest, 0, 0.010);              // admin/IFAK chest pouch
      // MOLLE chest webbing strips + tactical PTT PRC-152 radio + whip antenna
      for (let m = 0; m < 3; m++) bplate(cw * 1.44, 0.017, 0.014, 0, chestL * (0.48 + m * 0.11), cd + 0.056, B.chest, 0, 0.004);
      bplate(0.054, 0.105, 0.040, -0.115, chestL * 0.66, cd + 0.062, B.chest, 0, 0.008);
      { const ant = Z.Geo.cylinder(0.004, 0.005, 0.22, 10); ant.translate(-0.128, chestL * 0.84, cd + 0.058); part('gear', ant, B.chest, false); }
      // Tactical assault backpack on back for Raiders & Allies
      if (type !== 'player') {
        bplate(cw * 1.32, chestL * 0.84, 0.145, 0, chestL * 0.44, -cd - 0.115, B.chest, 0, 0.026);
        const bedroll = Z.Geo.cylinder(0.048, 0.048, cw * 1.38, 16);
        bedroll.rotateZ(Math.PI / 2); bedroll.translate(0, chestL * 0.90, -cd - 0.105);
        part('gear', bedroll, B.chest, true);
        // Sculpted ballistic shoulder pauldrons
        for (const side of [1, -1]) {
          const pa = Z.Geo.sphere(0.088 * bw, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
          pa.scale(1.12, 0.86, 1.04); pa.translate(side * 0.018, 0.008, 0);
          part('gear', pa, side > 0 ? B.lUA : B.rUA, true);
        }
      }
      // Battle belt + Cobra buckle + dump/med pouches + drop-leg rig
      { const g = Z.Geo.cylinder(1, 1, 0.060, 24, 2, true); g.scale(0.180 * bw, 1, 0.122 * bw); g.translate(0, 0.07, 0.005); part('gear', g, B.root, true); }
      bplate(0.066, 0.054, 0.024, 0, 0.07, 0.128 * bw, B.root, 0, 0.006);
      for (const sx of [-1, 1]) bplate(0.064, 0.095, 0.064, sx * 0.165 * bw, 0.04, 0.03, B.root, 0, 0.012);
      bplate(0.054, 0.165, 0.092, 0.094, -0.16, 0.0, B.lTh, 0, 0.012);
      bplate(0.054, 0.135, 0.084, -0.094, -0.17, 0.02, B.rTh, 0, 0.012);
      // Curved contoured hard-shell tactical knee pads + thigh straps
      for (const kb of [B.lSh, B.rSh]) {
        const kp = Z.Geo.sphere(0.066 * bw, 16, 10, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.25, Math.PI * 0.5);
        kp.scale(1.05, 1.32, 0.85); kp.translate(0, -0.04, 0.038 * bw);
        part('gear', kp, kb, true);
        const strap = Z.Geo.cylinder(0.068 * bw, 0.068 * bw, 0.030, 18); strap.translate(0, -0.04, 0);
        part('gear', strap, kb, false);
      }
    }
    // Pillar 4: Demolisher Bomber C4 Chest Charge Rig (sculpted dual blocks + detonator wires + glowing LED)
    if (type === 'demolisher') {
      const c4 = Z.Geo.bevelBox(0.25, 0.17, 0.10, 0.014, 2); c4.translate(0, chestL * 0.42, 0.185 * bw);
      part('gear', c4, B.chest, true);
      const bezel = Z.Geo.cylinder(0.048, 0.052, 0.035, 16); bezel.rotateX(Math.PI / 2); bezel.translate(0, chestL * 0.46, 0.232 * bw);
      part('gear', bezel, B.chest, true);
      const led = Z.Geo.sphere(0.036, 14, 10); led.translate(0, chestL * 0.46, 0.245 * bw);
      part('eyes', led, B.chest, false, (x, y, z, o) => { o[0] = 0.2; o[1] = 3.8; o[2] = 0.5; });
    }
    // Pass 30 + Project HELIOS: Armored Brute, Juggernaut, Boss & APEX WARDEN heavy sculpted plating + weak-point nodules!
    if (type === 'brute' || type === 'juggernaut' || type === 'boss' || type === 'apex') {
      const cw = 0.195 * bw, cd = cw * 0.64;
      for (const side of [1, -1]) {
        const ua = side > 0 ? B.lUA : B.rUA;
        const pa = Z.Geo.sphere(0.115 * bw, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.65); pa.scale(1.16, 0.86, 1.02); pa.translate(side * 0.025, 0.02, 0); part('gear', pa, ua, true);
        const sp = Z.Geo.cone(0.024, 0.17, 12); sp.rotateZ(-side * 0.55); sp.translate(side * 0.082 * bw, 0.06, 0); part('gear', sp, ua, false);
        if (type === 'apex' || type === 'juggernaut') {
          // Exposed inflamed biological/weakpoint nodule tucked at the upper shoulder joint
          const core = Z.Geo.sphere((type === 'juggernaut' ? 0.056 : 0.068) * bw, 16, 12); core.translate(side * 0.075 * bw, 0.075, 0.035);
          part('eyes', core, ua, false, (x, y, z, o) => {
            if (type === 'juggernaut') { o[0] = 1.65; o[1] = 0.48; o[2] = 0.20; }
            else { o[0] = 4.2; o[1] = 1.2; o[2] = 0.25; }
          });
        }
      }
      const plate = Z.Geo.bevelBox(cw * 1.40, chestL * 0.54, 0.055, 0.016, 2); plate.translate(0, chestL * 0.48, cd + 0.032); part('gear', plate, B.chest, true);
      if (type === 'boss' || type === 'apex' || type === 'juggernaut') {
        for (const sx of [-0.14, 0.14]) { const rb = Z.Geo.cylinder(0.015, 0.020, 0.44, 12); rb.rotateZ(sx * 2.2); rb.translate(sx * bw, chestL * 0.9, -0.04); part('gear', rb, B.chest, false); }
      }
      if (type === 'apex' || type === 'juggernaut') {
        const ringH = Z.Geo.torus(0.095, 0.020, 12, 22); ringH.translate(0, chestL * 0.52, cd + 0.072);
        part('gear', ringH, B.chest, true);
        const reactor = Z.Geo.sphere(0.082, 18, 14); reactor.scale(1.0, 1.0, 0.58); reactor.translate(0, chestL * 0.52, cd + 0.070);
        part('eyes', reactor, B.chest, false, (x, y, z, o) => {
          if (type === 'juggernaut') { o[0] = 1.85; o[1] = 0.52; o[2] = 0.18; }
          else { o[0] = 4.6; o[1] = 0.7; o[2] = 0.18; }
        });
      }
    }
    // Spitter: distended bulbous acidic throat sac + bile glands hanging beneath jaw & sternum!
    if (type === 'spitter') {
      const sac = blob(0.092 * bw, 0.082 * bw, 0.095 * bw, r, 18, 14, 0.16);
      sac.translate(0, -0.02, 0.075);
      part('eyes', sac, B.neck, false, (x, y, z, o) => { o[0] = 0.85; o[1] = 1.25; o[2] = 0.22; });
      for (let i = 0; i < 4; i++) {
        const gl = Z.Geo.sphere(0.028 + r() * 0.016, 12, 10);
        gl.translate((i - 1.5) * 0.055, chestL * (0.65 + (i % 2) * 0.16), 0.145 * bw);
        part('eyes', gl, B.chest, false, (x, y, z, o) => { o[0] = 0.78; o[1] = 1.15; o[2] = 0.18; });
      }
    }
    // Screamer: exposed ruptured crimson trachea & stretched vocal cords along gaunt neck!
    if (type === 'screamer') {
      const throat = Z.Geo.cylinder(0.044, 0.056, s.neckLen + 0.05, 16, 4);
      throat.translate(0, 0.01, 0.032);
      part('skin', throat, B.neck, false, (x, y, z, o) => { o[0] = 0.72; o[1] = 0.12; o[2] = 0.10; });
    }
    // ---- AAA HD sculpted neck, cranium, facial muscles, jaw & teeth (44x32 ultra-smooth head mesh!)
    part('skin', tube(s.neckLen + 0.06, t => [0.053 * bw * lerp(1.06, 0.90, t), 0.057 * lerp(1.05, 0.92, t)], 20, 8, r, { lump: isHuman ? 0.04 : 0.14 }), B.neck, true, skinCol);
    part('skin', (() => { const g = tube(s.neckLen + 0.06, t => [0.053 * bw * 0.9, 0.057], 20, 8, r, { lump: isHuman ? 0.04 : 0.14 }); g.rotateX(Math.PI); return g; })(), B.neck, true, skinCol);
    {
      const g = Z.Geo.sphere(1, isHero ? 38 : 30, isHero ? 26 : 22), p = g.attributes.position, sd = r() * 30;
      const isP = isHuman; const brow = isP ? 0.44 : 0.68 + r() * 0.55, cheek = 0.28 + r() * 0.48, sunken = isP ? 0.14 : 0.58 + r() * 0.65, longFace = 1.09 + r() * 0.14, nose = isP ? 0.52 : (r() < 0.20 ? 0 : 0.38 + r() * 0.55);
      for (let i = 0; i < p.count; i++) {
        _v.fromBufferAttribute(p, i);
        let { x, y, z } = _v;
        y *= longFace;
        if (y < -0.18) { x *= lerp(1, 0.75, smooth(-0.18, -1, y)); z *= lerp(1, 0.92, smooth(-0.18, -1, y)); } // sculpted tapered jaw line
        // Deep orbital eye sockets + subtle upper eyelid ridge
        for (const sx of [-0.36, 0.36]) {
          const d = Math.hypot(x - sx, y - 0.12, z - 0.9);
          if (d < 0.34) { const k = (1 - d / 0.34) * 0.22 * sunken; z -= k; }
          const lid = Math.hypot(x - sx, (y - 0.20) * 2.4, z - 0.92);
          if (lid < 0.22) z += (1 - lid / 0.22) * 0.032;
        }
        // Brow ridge, cheekbones, hollow sunken cheeks, nasal bridge + tip + nostril flare, lips & chin prominence
        if (z > 0.58 && y > 0.21 && y < 0.44) z += 0.066 * brow * Math.cos(clamp(Math.abs(x) * 1.4, 0, 1.4));
        if (z > 0.38 && Math.abs(x) > 0.42 && y > -0.14 && y < 0.13) { x *= 1 + 0.085 * cheek; z += 0.034 * cheek; }
        if (!isP && z > 0.2 && Math.abs(x) > 0.36 && y > -0.45 && y < -0.10) { x *= 0.91; z -= 0.048 * sunken; }
        if (nose && z > 0.76 && Math.abs(x) < 0.16 && y > -0.22 && y < 0.20) {
          const bridge = (0.16 - Math.abs(x)) * nose * (1 - Math.abs(y + 0.02) * 2.5);
          z += Math.max(0, bridge) * 1.15;
          if (y < -0.05 && Math.abs(x) > 0.05) x += Math.sign(x) * 0.028 * nose;
        }
        if (z > 0.72 && Math.abs(x) < 0.26 && y > -0.36 && y < -0.20) z += 0.038 * (1 - Math.abs(x) / 0.26); // upper lip ridge
        if (z > 0.66 && Math.abs(x) < 0.22 && y > -0.68 && y < -0.48) z += 0.042 * (1 - Math.abs(x) / 0.22); // chin shelf
        const lump = 1 + (fbm(x * 2.2 + sd, y * 2.2 + z * 2.2, 3, N1) - 0.5) * (isP ? 0.03 : 0.13);
        p.setXYZ(i, x * 0.105 * hs * lump, y * 0.12 * hs * lump + 0.1 * hs, z * 0.116 * hs * lump);
      }
      g.computeVertexNormals();
      const hairTop = s.hair ? 0.05 * hs + r() * 0.03 : 9;
      const skullPatch = !isP && r() < 0.22;
      part('skin', g, B.head, true, (x, y, z, o) => {
        skinCol(x, y, z, o);
        const ly = y, lz = z;
        if (s.hair && ly > hairTop + 0.07 * hs - (s.hairLong && lz < 0 ? 0.12 : 0) && !(lz > 0.07 && ly < 0.22 * hs)) {
          const strand = 0.78 + Math.sin(x * 460 + z * 340) * 0.22;
          o[0] = s.hair.r * 4 * strand; o[1] = s.hair.g * 4 * strand; o[2] = s.hair.b * 4 * strand;
          if (!isP && fbm(x * 30, z * 30, 2, N2) > 0.66) { skinCol(x, y, z, o); }
        }
        if (skullPatch && ly > 0.17 && x > 0.02 && lz > -0.02) { o[0] = 1.25; o[1] = 1.18; o[2] = 1.0; }
        for (const sx of [-0.038, 0.038]) if (Math.hypot(x - sx, ly - 0.115 * hs) < (isP ? 0.017 : 0.028) && lz > 0.06) { const k = isP ? 0.72 : 0.22; o[0] *= k; o[1] *= k * 0.92; o[2] *= k * 0.92; }
        if (!isP && lz > 0.08 && Math.abs(x) < 0.042 * hs && ly > 0.04 * hs && ly < 0.072 * hs) { o[0] *= 0.65; o[1] *= 0.16; o[2] *= 0.15; }
      });
      // High-poly eyeballs with crisp iris/pupil contrast
      for (const sx of [-0.038, 0.038]) {
        const eg = Z.Geo.sphere(0.0115 + r() * 0.003, 16, 12); eg.translate(sx * hs, 0.115 * hs, 0.096 * hs);
        const eye = prep(eg); paint(eye, (x, y, z, o) => { o[0] = s.eyes.r; o[1] = s.eyes.g; o[2] = s.eyes.b; });
        part('eyes', eye, B.head, false);
      }
      // Sculpted cupped ears
      for (const sx of [-1, 1]) if (r() < 0.85 || isP) { const eg = blob(0.013, 0.032, 0.024, r, 16, 10, 0.18); eg.translate(sx * 0.108 * hs, 0.1 * hs, -0.006); part('skin', eg, B.head, true, skinCol); }
      // High-poly Baseball Cap OR AAA FAST Ballistic Helmet + Comms Headset + NVG Shroud + Curved Tactical Visor!
      if (s.cap === 'tactical' || s.cap === 'raider_helm' || s.cap === 'militia_helm') {
        const isAllyHelm = s.cap === 'tactical', isMilHelm = s.cap === 'militia_helm';
        // Sculpted high-cut Ops-Core FAST ballistic shell (28x16 dome + curved nape guard)
        const shell = Z.Geo.sphere(0.126 * hs, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
        shell.scale(1.02, 0.92, 1.12); shell.translate(0, 0.145 * hs, -0.006);
        part('gear', shell, B.head, true);
        // Rear helmet counterweight pouch + front NVG shroud mount + side ARC accessory rails
        const shroud = Z.Geo.bevelBox(0.046 * hs, 0.056 * hs, 0.026 * hs, 0.006, 2);
        shroud.translate(0, 0.205 * hs, 0.132 * hs);
        part('gear', shroud, B.head, true);
        for (const sx of [-1, 1]) {
          const rail = Z.Geo.bevelBox(0.016 * hs, 0.022 * hs, 0.115 * hs, 0.004, 2);
          rail.translate(sx * 0.124 * hs, 0.162 * hs, 0.01 * hs);
          part('gear', rail, B.head, true);
          // Tactical Peltor ComTac earcups + boom mic
          const cup = Z.Geo.cylinder(0.036 * hs, 0.040 * hs, 0.032 * hs, 18);
          cup.rotateZ(Math.PI / 2); cup.translate(sx * 0.122 * hs, 0.102 * hs, -0.006);
          part('gear', cup, B.head, true);
        }
        // Tactical half-face balaclava / ballistic respirator mask on Raiders & Allies
        const mask = Z.Geo.sphere(0.110 * hs, 22, 14, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.52, Math.PI * 0.42);
        mask.scale(1.0, 0.95, 1.08); mask.translate(0, 0.088 * hs, 0.012 * hs);
        part('gear', mask, B.head, true);
        // Curved Tactical Ballistic Goggles with glowing HUD lens strip (cyan for Ally, crimson-amber for Raider)
        const visFrame = Z.Geo.cylinder(0.118 * hs, 0.118 * hs, 0.054 * hs, 24, 1, true, -0.68, 1.36);
        visFrame.translate(0, 0.118 * hs, 0.015 * hs);
        part('gear', visFrame, B.head, true);
        const visLens = Z.Geo.cylinder(0.121 * hs, 0.121 * hs, 0.036 * hs, 24, 1, true, -0.58, 1.16);
        visLens.translate(0, 0.118 * hs, 0.016 * hs);
        part('eyes', visLens, B.head, false, (x, y, z, o) => {
          if (isAllyHelm) { o[0] = 0.25; o[1] = 2.6; o[2] = 3.8; }
          else if (isMilHelm) { o[0] = 3.4; o[1] = 2.3; o[2] = 0.35; }
          else { o[0] = 3.8; o[1] = 0.35; o[2] = 0.18; }
        });
      } else if (s.cap) {
        const capG = Z.Geo.sphere(0.119 * hs, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2); capG.scale(1, 0.76, 1.06); capG.translate(0, 0.165 * hs, 0);
        part('top', capG, B.head, true);
        const brim = Z.Geo.cylinder(0.132 * hs, 0.132 * hs, 0.011, 24, 1, false, -0.95, 1.9); brim.translate(0, 0.17 * hs, 0.042); part('top', brim, B.head, true);
      }
    }
    // ---- high-poly articulated jaw with sculpted upper/lower teeth
    if (!s.jawMissing) {
      const jg = blob(0.072 * hs, 0.032 * hs, 0.072 * hs, r, 20, 12, isHuman ? 0.04 : 0.12); jg.translate(0, -0.035 * hs, 0.022 * hs);
      part('skin', jg, B.jaw, true, skinCol);
      for (let t = 0; t < 10; t++) {
        if (r() < 0.22 || isHuman) continue;
        const tg = Z.Geo.cone(0.0045, 0.013 + r() * 0.005, 8);
        const a = (t / 9 - 0.5) * 2.2;
        tg.translate(Math.sin(a) * 0.041 * hs, -0.011 * hs, 0.022 * hs + Math.cos(a) * 0.046 * hs);
        part('skin', tg, B.jaw, false, (x, y, z, o) => { o[0] = 1.28; o[1] = 1.14; o[2] = 0.74; });
      }
    } else {
      const tg = blob(0.042 * hs, 0.022, 0.042 * hs, r, 14, 10, 0.15); tg.translate(0, -0.01, 0.04 * hs); part('skin', tg, B.jaw, true, (x, y, z, o) => { o[0] = 0.45; o[1] = 0.05; o[2] = 0.04; });
    }
    // ---- bloater pustules glow
    if (type === 'bloater') for (let i = 0; i < 9; i++) {
      const pg = Z.Geo.sphere(0.02 + r() * 0.025, 10, 8); const a = r() * Math.PI * 2, y = r() * spineL;
      pg.translate(Math.cos(a) * 0.17 * bw * s.belly * 0.9, y, Math.abs(Math.sin(a)) * 0.2 * bw * s.belly * 0.9);
      const pp = prep(pg); paint(pp, (x, y, z, o) => { o[0] = 1.2; o[1] = 1.6; o[2] = 0.2; }); part('eyes', pp, B.spine, false);
    }

    // ---- assemble one skinned mesh with material groups
    const order = ['skin', 'top', 'bottom', 'eyes', 'gear'];
    const mats = [];
    const skinMat = new THREE.MeshStandardMaterial({ map: T[s.skinMap], normalMap: T[s.skinMap + 'N'], normalScale: new Z.M.Vector2(1.15, 1.15), color: s.skin.clone(), roughness: isHuman ? 0.65 : (0.46 + s.decay * 0.24), metalness: isHuman ? 0.0 : 0.06, vertexColors: true, skinning: true });
    const clothMat = (k, col) => { if (isHuman && T['c_' + k]) k = 'c_' + k; return new THREE.MeshStandardMaterial({ map: T[k] || T.rag, normalMap: T[(k || 'rag') + 'N'] || null, color: col, roughness: 0.92, vertexColors: false, skinning: true, alphaTest: 0.5, side: THREE.DoubleSide }); };
    const topMat = clothMat(s.top === 'jacket' ? 'jacket' : s.top, new Z.M.Color(1, 1, 1).lerp(s.topColor, isHuman ? 0.65 : 0.35).multiplyScalar(0.92 - s.decay * 0.25));
    const botMat = clothMat(s.bottom, new Z.M.Color(1, 1, 1).lerp(s.bottomColor, isHuman ? 0.55 : 0.25).multiplyScalar(0.88 - s.decay * 0.2));
    const gearMat = groups.gear.length ? (
      type === 'player'
        ? new THREE.MeshStandardMaterial({ map: T.c_khaki || T.rag, normalMap: T.c_khakiN || null, color: new Z.M.Color(0.62, 0.58, 0.44), roughness: 0.84, skinning: true })
        : type === 'ally'
          ? new THREE.MeshStandardMaterial({ map: T.c_khaki || T.rag, normalMap: T.c_khakiN || null, color: new Z.M.Color(0.28, 0.36, 0.32), roughness: 0.62, metalness: 0.24, skinning: true })
          : type === 'militia'
            ? new THREE.MeshStandardMaterial({ map: T.gunmetal || T.truck, normalMap: T.gunmetalN || T.truckN, color: new Z.M.Color(0.16, 0.18, 0.22), roughness: 0.38, metalness: 0.72, skinning: true })
          : type === 'raider'
            ? new THREE.MeshStandardMaterial({ map: T.gunmetal || T.truck, normalMap: T.gunmetalN || T.truckN, color: new Z.M.Color(0.22, 0.20, 0.20), roughness: 0.50, metalness: 0.55, skinning: true })
            : new THREE.MeshStandardMaterial({ map: T.truck || T.gunmetal, normalMap: T.truckN || T.gunmetalN, color: new Z.M.Color(0.42, 0.36, 0.32), roughness: 0.52, metalness: 0.82, skinning: true })
    ) : null;
    const matFor = { skin: skinMat, top: topMat, bottom: botMat, eyes: eyeMat, gear: gearMat };
    let start = 0;
    const parts = [];
    for (const k of order) {
      if (!groups[k].length) continue;
      const m = Z.Geo.merge(groups[k].map(g => { const c = g.clone(); if (k !== 'skin' && k !== 'eyes') c.deleteAttribute('color'); if (!c.attributes.color) paint(c, (x, y, z, o) => {}); return c; }));
      parts.push([k, m]);
    }
    const merged = Z.Geo.merge(parts.map(p => p[1]));
    for (const [k, m] of parts) { const n = m.attributes.position.count; merged.addGroup(start, n, mats.length); mats.push(matFor[k]); start += n; m.dispose(); }
    for (const k of order) for (const g of groups[k]) g.dispose();
    merged.computeBoundingSphere();
    const mesh = new Z.S.SkinnedMesh(merged, mats);
    const skeleton = new Z.S.Skeleton(bones);
    mesh.add(bones[B.root]);
    mesh.bind(skeleton);
    mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = false;
    const rest = bones.map(b => b.quaternion.clone());
    return { mesh, bones, skeleton, spec: s, dims: { legLen, thighL, shinL, uaL, faL, spineL, chestL, H, hs }, rest, mats: [skinMat, topMat, botMat] };
  }
  ZM.build = buildZombie;

  // ---- shared body prototypes: building a body (sculpt + paint + merge) costs 50-100 ms, so each
  // type keeps a few prebuilt bodies and every spawn reuses one: its own bones, skeleton and materials,
  // the prototype's geometry. The cache fills lazily, and warmOne() fills it during quiet frames.
  const VARIANTS = 8;
  const _protos = new Map();
  const protoSeed = (v) => 7919 * (v + 1) + 13;
  function protoFor(type, v) {
    const key = type + ':' + v;
    let p = _protos.get(key);
    if (!p) { p = buildZombie(type, protoSeed(v)); p.mesh.geometry.userData.shared = true; _protos.set(key, p); } // Z.disposeObj skips shared geometry
    return p;
  }
  function instanceOf(p) {
    const bones = p.bones.map(() => new Z.S.Bone());
    p.bones.forEach((pb, i) => {
      const b = bones[i]; b.position.copy(pb.position); b.quaternion.copy(pb.quaternion); b.scale.copy(pb.scale);
      const pi = p.bones.indexOf(pb.parent); if (pi >= 0) bones[pi].add(b);
    });
    const cloned = new Map();
    const cl = (m) => { if (!m || m === eyeMat) return m; let c = cloned.get(m); if (!c) { c = m.clone(); cloned.set(m, c); } return c; };
    const mats = Array.isArray(p.mesh.material) ? p.mesh.material.map(cl) : cl(p.mesh.material);
    const mesh = new Z.S.SkinnedMesh(p.mesh.geometry, mats);
    mesh.add(bones[B.root]);
    const skeleton = new Z.S.Skeleton(bones, p.skeleton.boneInverses.map(m => m.clone()));
    mesh.bind(skeleton, p.mesh.bindMatrix);
    // culled against a widened bind-pose sphere (see engine_gl _inFrustum), so zombies behind you aren't drawn
    mesh.castShadow = true; mesh.receiveShadow = false; mesh.frustumCulled = true;
    mesh.userData.sharedGeo = true;
    return { mesh, bones, skeleton, spec: Object.assign({}, p.spec), dims: p.dims, rest: p.rest.map(q => q.clone()), mats: p.mats.map(cl), variant: p };
  }
  ZM.instance = (type, seed) => instanceOf(protoFor(type, ((seed >>> 0) % VARIANTS)));
  // build one missing prototype for the most common types; call when a frame has room to spare
  const WARM = ['walker', 'runner', 'crawler', 'screamer', 'spitter', 'stalker', 'bloater', 'climber', 'brute', 'raider', 'ally', 'militia'];
  ZM.warmOne = () => {
    for (let v = 0; v < VARIANTS; v++) for (const type of WARM) if (!_protos.has(type + ':' + v)) { protoFor(type, v); return true; }
    return false;
  };
  ZM.protoCount = () => _protos.size;
  ZM.isShared = (geo) => { for (const p of _protos.values()) if (p.mesh.geometry === geo) return true; return false; };
  ZM.SKIN_TONES = SKIN_TONES; ZM.TOPS = TOPS; ZM.BOTTOMS = BOTTOMS;
})();
