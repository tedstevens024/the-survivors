// Zombies: every one is generated when it spawns (body proportions, face, skin, decay, clothing, wounds,
// missing limbs, hair, posture, gait), rigged on an 18-bone skeleton, animated procedurally, steered by a
// flow field around the player, and turned into a verlet ragdoll on death.
(() => {
  const Z = window.Z;
  const { clamp, lerp, smooth, rand, damp, angDiff, rng, fbm, N1, N2, N3, lc } = Z;
  const ZM = (Z.Zombies = { list: [], corpses: [] });
  const B = { root: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, lUA: 6, lFA: 7, lH: 8, rUA: 9, rFA: 10, rH: 11, lTh: 12, lSh: 13, lF: 14, rTh: 15, rSh: 16, rF: 17 };
  ZM.B = B;
  const NB = 18;
  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3(), _v3 = new Z.M.Vector3(), _q = new Z.M.Quaternion(), _m4 = new Z.M.Matrix4();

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
    const armL = H * s.armFrac, uaL = armL * 0.47, faL = armL * 0.41, handL = armL * 0.17;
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
    const geos = [], mats = [];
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
    const final = new Z.S.BufferGeometry();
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

  // ---------------------------------------------------------------- types (Full Grounded Infected Ecosystem)
  const TYPES = {
    walker:     { hp: 110,  speed: 1.20, dmg: 22, pts: 60,   xp: 10,  reach: 1.25 },
    runner:     { hp: 82,   speed: 3.75, dmg: 16, pts: 85,   xp: 16,  reach: 1.20, flanker: true },
    screamer:   { hp: 75,   speed: 2.35, dmg: 12, pts: 140,  xp: 28,  reach: 1.15, scout: true },
    stalker:    { hp: 105,  speed: 3.45, dmg: 26, pts: 165,  xp: 34,  reach: 1.32, ambusher: true },
    spitter:    { hp: 95,   speed: 1.75, dmg: 15, pts: 155,  xp: 32,  reach: 1.20, ranged: true },
    crawler:    { hp: 70,   speed: 0.95, dmg: 14, pts: 70,   xp: 12,  reach: 1.00 },
    climber:    { hp: 95,   speed: 3.30, dmg: 18, pts: 140,  xp: 28,  reach: 1.25, climber: true },
    bloater:    { hp: 175,  speed: 1.15, dmg: 22, pts: 135,  xp: 28,  reach: 1.30, explode: true },
    demolisher: { hp: 480,  speed: 1.85, dmg: 44, pts: 340,  xp: 65,  reach: 1.60, demolisher: true },
    brute:      { hp: 520,  speed: 1.60, dmg: 38, pts: 220,  xp: 45,  reach: 1.60, heavy: true },
    juggernaut: { hp: 820,  speed: 1.72, dmg: 48, pts: 420,  xp: 90,  reach: 1.85, heavy: true, juggernaut: true },
    boss:       { hp: 5200, speed: 2.10, dmg: 60, pts: 2500, xp: 400, reach: 2.20, heavy: true },
    apex:       { hp: 7800, speed: 2.35, dmg: 74, pts: 4000, xp: 800, reach: 2.55, heavy: true, apex: true },
  };
  ZM.TYPES = TYPES;

  // ---------------------------------------------------------------- flow field navigation
  const NAV = { size: 96, cell: 1, ox: 0, oz: 0, dist: null, blocked: null, dir: null, t: 0, upper: null };
  ZM.NAV = NAV;
  ZM.invalidateNav = () => { NAV.t = 0; };
  // terrain height at a nav cell's centre, cached in a world-anchored ring (terrain never changes, and the
  // noise behind heightAt is the slow part of rebuilding the nav field)
  const HC = 128, hcVal = new Float32Array(HC * HC), hcKey = new Int32Array(HC * HC).fill(0x7fffffff);
  function navHeight(x, z) {
    const k = ((x & (HC - 1)) + (z & (HC - 1)) * HC), key = (x & 0xffff) | ((z & 0xffff) << 16);
    if (hcKey[k] === key) return hcVal[k];
    const h = Z.World.heightAt(x + 0.5, z + 0.5); hcKey[k] = key; hcVal[k] = h; return h;
  }
  ZM.resetNavCache = () => hcKey.fill(0x7fffffff);
  function rasterize(field, ox, oz, layerY, inBuilding) {
    const S = NAV.size, blocked = field.blocked;
    blocked.fill(0);
    const W = Z.World;
    W.forColsInRect(ox - 1, ox + S + 1, oz - 1, oz + S + 1, (c) => {
      if (c.off || c.t === 'f' || c.t === 'r') return;
      let x0, x1, z0, z1, pad = 0.35;
      if (c.t === 'c') { x0 = c.x - c.r - pad; x1 = c.x + c.r + pad; z0 = c.z - c.r - pad; z1 = c.z + c.r + pad; }
      else if (c.t === 'obb') {
        const ex = Math.abs(c.cos) * c.hx + Math.abs(c.sin) * c.hz;
        const ez = Math.abs(c.sin) * c.hx + Math.abs(c.cos) * c.hz;
        x0 = c.x - ex - pad; x1 = c.x + ex + pad; z0 = c.z - ez - pad; z1 = c.z + ez + pad;
      } else { x0 = c.x0 - pad; x1 = c.x1 + pad; z0 = c.z0 - pad; z1 = c.z1 + pad; }
      const i0 = Math.max(0, Math.floor(x0 - ox)), i1 = Math.min(S - 1, Math.floor(x1 - ox)), j0 = Math.max(0, Math.floor(z0 - oz)), j1 = Math.min(S - 1, Math.floor(z1 - oz));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const cx = ox + i + 0.5, cz = oz + j + 0.5;
        if (c.t === 'c' && Math.hypot(cx - c.x, cz - c.z) > c.r + pad + 0.5) continue;
        if (c.t === 'obb') {
          const dx = cx - c.x, dz = cz - c.z;
          const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
          if (Math.abs(lx) > c.hx + pad + 0.35 || Math.abs(lz) > c.hz + pad + 0.35) continue;
        }
        const ly = layerY == null ? navHeight(ox + i, oz + j) : layerY;
        if (c.y1 < ly + 0.35 || c.y0 > ly + 1.7) continue;
        blocked[i + j * S] = 1;
      }
    });
    if (inBuilding) { // upper floor: only cells inside the building footprint are walkable
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { const cx = ox + i + 0.5, cz = oz + j + 0.5; if (!(cx > inBuilding.x0 && cx < inBuilding.x1 && cz > inBuilding.z0 && cz < inBuilding.z1)) blocked[i + j * S] = 1; }
    }
  }
  function bfs(field, sources) {
    const S = NAV.size, dist = field.dist, blocked = field.blocked;
    dist.fill(1e9);
    const q = new Int32Array(S * S); let h = 0, t = 0;
    for (const [i, j] of sources) { if (i < 0 || j < 0 || i >= S || j >= S) continue; const k = i + j * S; dist[k] = 0; q[t++] = k; blocked[k] = 0; }
    const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]];
    while (h < t) {
      const k = q[h++], i = k % S, j = (k / S) | 0, d = dist[k];
      for (const [di, dj, w] of nb) {
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= S || nj >= S) continue;
        const nk = ni + nj * S; if (blocked[nk]) continue;
        if (w > 1 && (blocked[i + di + j * S] || blocked[i + (j + dj) * S])) continue; // no corner cutting
        const nd = d + w; if (nd < dist[nk]) { dist[nk] = nd; q[t++] = nk; }
      }
    }
  }
  const mkField = () => ({ dist: new Float32Array(NAV.size * NAV.size), blocked: new Uint8Array(NAV.size * NAV.size), ox: 0, oz: 0, y: null, ok: false });
  NAV.ground = mkField(); NAV.upperF = mkField();
  ZM.updateNav = (P) => {
    const W = Z.World, S = NAV.size;
    const ox = Math.floor(P.pos.x) - S / 2, oz = Math.floor(P.pos.z) - S / 2;
    const terrain = W.heightAt(P.pos.x, P.pos.z), upstairs = P.pos.y - terrain > 1.5;
    const b = upstairs ? W.buildingAt(P.pos.x, P.pos.z) : null;
    // ground layer: target the player, or the foot of the stairs of the building they climbed
    const g = NAV.ground; g.ox = ox; g.oz = oz;
    rasterize(g, ox, oz, null, null);
    let src = [[Math.floor(P.pos.x) - ox, Math.floor(P.pos.z) - oz]];
    if (b && b.stairs.length) { const st = b.stairs[0]; src = [[Math.floor(st.bottom[0]) - ox, Math.floor(st.bottom[1]) - oz]]; }
    else if (upstairs) { // on a roof, truck or something: aim at the spot under the player
      src = [[Math.floor(P.pos.x) - ox, Math.floor(P.pos.z) - oz]];
    }
    bfs(g, src); g.ok = true;
    // upper layer: the player's own floor inside the building
    const u = NAV.upperF; u.ok = false; u.b = b;
    if (b) {
      u.ox = ox; u.oz = oz; u.y = P.pos.y;
      rasterize(u, ox, oz, P.pos.y, b);
      bfs(u, [[Math.floor(P.pos.x) - ox, Math.floor(P.pos.z) - oz]]); u.ok = true;
    }
  };
  // steer direction from a field at (x,z): toward the lowest neighbouring distance
  function fieldDir(f, x, z, out) {
    const S = NAV.size, i = Math.floor(x) - f.ox, j = Math.floor(z) - f.oz;
    if (i < 1 || j < 1 || i >= S - 1 || j >= S - 1) return false;
    const here = f.dist[i + j * S];
    let best = here, bi = 0, bj = 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const k = i + di + (j + dj) * S, d = f.dist[k] + (di && dj ? 0.0 : 0);
      if (d < best) { best = d; bi = di; bj = dj; }
    }
    if (best >= 1e8) return false;
    if (!bi && !bj) return false;
    // smooth: blend with the gradient toward the cell centre
    out.set(bi, 0, bj).normalize();
    return true;
  }

  // ---------------------------------------------------------------- ARC RAIDERS-INSPIRED REALISTIC ZOMBIE AI SYSTEM
  // Layer 1: Active Ragdoll Balance, Terrain-Conforming 2-Bone Foot IK, Stumbling, Limb Crippling & Push-Up Recovery
  // Layer 2: Multi-Channel Sensory Perception (Sight Cones, Hearing, Memory Decay, Velocity Prediction — Zero Omniscience)
  // Layer 3: Utility AI Brain (Flanking, Pack Staging, Structural Weak-Point Siege Scoring, Archetype Tactics)
  // Layer 4: 6 Coordinated Grounded Infected Archetypes (Screamer, Stalker, Runner, Bloater, Juggernaut, Spitter)
  // ----------------------------------------------------------------
  const sepGrid = new Map();
  const PACK = (ZM.pack = {
    lastAlertT: -99,
    lastKnown: new Z.M.Vector3(),
    hasKnown: false,
    alertPulse: 0,
    spottersActive: 0,
    screamerCd: 0,
  });
  ZM.projectiles = [];
  ZM.acidPools = [];
  const _pVel = new Z.M.Vector3(), _pPrev = new Z.M.Vector3();
  let _pVelInit = false, _bileMat = null, _rubbleMat = null, _poolMat = null;

  function getHazMats() {
    if (!_bileMat) {
      _bileMat = new THREE.MeshStandardMaterial({ color: lc(0x7ca624), emissive: new Z.M.Color(0.28, 0.42, 0.06), roughness: 0.22, metalness: 0.08 });
      _rubbleMat = new THREE.MeshStandardMaterial({ color: lc(0x52504b), roughness: 0.94, metalness: 0.04 });
      _poolMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.55, 0.85, 0.14), transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide });
    }
  }

  // Layer 2: Acoustic Event Propagation (gunshots, breaking doors/glass, footsteps, vehicle engine, Raider fire, Screamer shrieks)
  ZM.notifySound = (pos, radius = 32, loudness = 1.0, kind = 'sound') => {
    if (!pos) return;
    for (const zb of ZM.list) {
      if (!zb.alive || zb.rise > 0) continue;
      const d = Math.hypot(zb.pos.x - pos.x, zb.pos.z - pos.z);
      const earMul = zb.type === 'screamer' ? 1.35 : zb.type === 'stalker' ? 1.2 : 1.0;
      if (d > radius * earMul) continue;
      const heard = loudness * (1 - d / (radius * earMul));
      if (heard < 0.12) continue;
      const scatter = kind === 'shriek' ? 1.2 : clamp(d * 0.08, 0.8, 3.8);
      zb.investPos.set(pos.x + (Math.random() - 0.5) * scatter, pos.y, pos.z + (Math.random() - 0.5) * scatter);
      zb.lookAtPos.copy(pos);
      zb.lookT = 2.6;
      if (zb.state === 'dormant' || zb.state === 'wander' || zb.state === 'search') {
        const wakeHunt = (kind === 'shriek') || (heard > 0.62 && d < 16);
        zb.state = wakeHunt ? 'chase' : 'investigate';
        zb.alertLevel = wakeHunt ? 2 : 1;
        zb.alertState = wakeHunt ? 'HUNTING' : 'INVESTIGATING';
        zb.searchT = 6.5 + Math.random() * 4.5;
        zb.alertT = 0.55;
        if (wakeHunt) { zb.lastSeen.copy(pos); zb.memoryT = Math.max(zb.memoryT || 0, 12); }
        else if (Z.Audio && Z.Audio.zombieAlert && d < 26 && Math.random() < 0.35) Z.Audio.zombieAlert(zb.pos, 'investigate', zb.seed);
      } else if (zb.state === 'investigate') {
        if (heard > 0.68 && d < 14) { zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING'; zb.lastSeen.copy(pos); zb.memoryT = 11; }
        else zb.searchT = Math.max(zb.searchT, 6.5);
      } else if (zb.state === 'chase' && zb.memoryT < 7) {
        zb.lastSeen.copy(pos); zb.memoryT = Math.max(zb.memoryT, 10);
      }
    }
  };

  // Domino Pack Alert: calls nearby infected to converge on confirmed visual/acoustic contact
  function broadcastPackAlert(caller, targetPos, radius = 24, isShriek = false) {
    PACK.lastKnown.copy(targetPos);
    PACK.hasKnown = true;
    PACK.alertPulse = 1.0;
    for (const o of ZM.list) {
      if (!o.alive || o === caller || o.rise > 0) continue;
      if (Math.hypot(o.pos.x - caller.pos.x, o.pos.z - caller.pos.z) > radius) continue;
      o.lastSeen.copy(targetPos);
      o.memoryT = Math.max(o.memoryT || 0, isShriek ? 18 : 12);
      o.lookAtPos.copy(targetPos); o.lookT = 2.4;
      if (o.state !== 'chase') {
        o.state = 'chase';
        o.alertLevel = 2;
        o.alertState = 'HUNTING';
        o.alertT = 0.55;
        o.perched = false;
      }
    }
  }

  function assignRole(type) {
    if (type === 'screamer') return 'spotter';
    if (type === 'stalker') return 'ambusher';
    if (type === 'spitter') return 'artillery';
    if (type === 'juggernaut' || type === 'brute' || type === 'boss' || type === 'bloater' || type === 'demolisher' || type === 'apex') return 'breacher';
    if (type === 'runner') return 'flanker';
    if (type === 'crawler' || type === 'climber') return 'rusher';
    const roll = Math.random();
    if (roll < 0.34) return 'flanker';
    if (roll < 0.52) return 'breacher';
    return 'rusher';
  }

  // Layer 1 API: Locational Limb Damage (left/right leg crippling -> limp -> double-leg crawler collapse!)
  ZM.damageLimb = (zb, part, dmg) => {
    if (!zb || !zb.alive || zb.type === 'boss' || zb.type === 'apex') return;
    if (part === 'lTh' || part === 'lSh') {
      zb.legHpL = Math.max(0, zb.legHpL - dmg);
      const frac = 1 - zb.legHpL / Math.max(1, zb.legMaxHp);
      zb.spec.limp = clamp(Math.max(zb.spec.limp || 0, 0) + 0.35 + frac * 0.40, 0.35, 0.95);
      zb.speed = Math.max(0.72, zb.base.speed * (1 - frac * 0.42));
      if (dmg > 24) zb.stumbleT = Math.max(zb.stumbleT || 0, 0.48);
    } else if (part === 'rTh' || part === 'rSh') {
      zb.legHpR = Math.max(0, zb.legHpR - dmg);
      const frac = 1 - zb.legHpR / Math.max(1, zb.legMaxHp);
      zb.spec.limp = clamp(Math.min(zb.spec.limp || 0, 0) - 0.35 - frac * 0.40, -0.95, -0.35);
      zb.speed = Math.max(0.72, zb.base.speed * (1 - frac * 0.42));
      if (dmg > 24) zb.stumbleT = Math.max(zb.stumbleT || 0, 0.48);
    }
    // Both legs crippled -> collapses to desperate arm-pulling crawler!
    if (!zb.spec.legless && zb.type !== 'juggernaut' && zb.legHpL <= zb.legMaxHp * 0.2 && zb.legHpR <= zb.legMaxHp * 0.2) {
      zb.spec.legless = true;
      zb.speed = Math.min(zb.speed, 0.95);
      zb.stumbleT = 0.65;
    }
  };

  // Layer 1 API: Physical Knockback Knockdown & Ground Push-Up Recovery!
  ZM.knockdown = (zb, dir, strength = 1.0) => {
    if (!zb || !zb.alive || zb.spec.legless || zb.type === 'boss' || zb.type === 'apex') return false;
    if (zb.type === 'juggernaut' && strength < 1.5) { zb.stumbleT = Math.max(zb.stumbleT || 0, 0.45); return false; }
    if (zb.knockdownT > 0 || zb.getupT > 0) return false;
    zb.knockdownT = clamp(0.75 + strength * 0.35, 0.75, 1.45);
    zb.getupT = 0;
    zb.perched = false;
    zb.climbing = false;
    if (dir) {
      zb.vel.x += dir.x * (3.8 * strength);
      zb.vel.z += dir.z * (3.8 * strength);
      zb.hitDir.copy(dir);
    }
    if (Z.Audio && Z.Audio.thud) Z.Audio.thud(zb.pos, 0.45);
    return true;
  };

  // Layer 4: Spawn Corrosive Bile Projectile (Spitter) or Hurled Concrete Rubble (Juggernaut)
  function spawnProjectile(kind, origin, targetPos, speed, dmg, srcZb) {
    if (!ZM.scene) return;
    getHazMats();
    const dx = targetPos.x - origin.x, dy = targetPos.y - origin.y, dz = targetPos.z - origin.z;
    const hDist = Math.max(0.5, Math.hypot(dx, dz));
    const flightT = clamp(hDist / speed, 0.35, 2.2);
    const g = 14.5;
    const vx = dx / flightT, vz = dz / flightT, vy = (dy + 0.5 * g * flightT * flightT) / flightT;
    const mesh = kind === 'bile'
      ? new Z.S.Mesh(Z.Geo.sphere(0.16, 12, 10), _bileMat)
      : new Z.S.Mesh(Z.Geo.icosphere(0.32, 1), _rubbleMat);
    mesh.position.copy(origin); mesh.castShadow = true;
    ZM.scene.add(mesh);
    ZM.projectiles.push({
      kind, mesh, pos: origin.clone(), vel: new Z.M.Vector3(vx, vy, vz), dmg, life: 3.5, src: srcZb,
      rot: new Z.M.Vector3(3 + Math.random() * 5, 4 + Math.random() * 4, 2 + Math.random() * 5),
    });
    while (ZM.projectiles.length > 18) { const old = ZM.projectiles.shift(); ZM.scene.remove(old.mesh); old.mesh.geometry.dispose(); }
  }

  function spawnAcidPool(pos, radius = 2.25) {
    if (!ZM.scene) return;
    getHazMats();
    const g = Z.Geo.circle(radius, 20);
    g.rotateX(-Math.PI / 2);
    const m = new Z.S.Mesh(g, _poolMat);
    m.position.set(pos.x, pos.y + 0.05, pos.z);
    ZM.scene.add(m);
    ZM.acidPools.push({ mesh: m, pos: pos.clone(), r: radius, life: 7.5, maxLife: 7.5, tick: 0 });
    while (ZM.acidPools.length > 10) { const old = ZM.acidPools.shift(); ZM.scene.remove(old.mesh); old.mesh.geometry.dispose(); }
  }

  // Layer 3: Utility AI Decision Scorer (flanking, pack staging, structural weak-point siege, role tactics)
  function scoreUtility(zb, ctx) {
    const { dist, dy, hasLos, aimDot, alliesNear, alliesFront, weakStruct, hasFortification, buildingNear } = ctx;
    const scores = {
      assault: 0.38 + (dist < 4.5 ? 0.52 : dist < 10 ? 0.22 : 0) + (hasLos ? 0.14 : 0),
      flank: 0.0,
      pack_stage: 0.0,
      siege_weak: 0.0,
      shriek: 0.0,
      ambush: 0.0,
      spit: 0.0,
      breach: 0.0,
      slam: 0.0,
      hurl: 0.0,
    };
    // 1. Flanking & Blind-Spot Instinct: peel away when player aims at us OR front lane is already crowded!
    if (!zb.spec.legless && zb.type !== 'bloater' && dist > 4.2 && dist < 26 && Math.abs(dy) < 2.6) {
      let fs = (zb.role === 'flanker' || zb.type === 'runner' || zb.type === 'stalker') ? 0.44 : 0.16;
      if (aimDot > 0.90) fs += 0.34;        // inside player's crosshair sightline -> peel out!
      if (alliesFront >= 2) fs += 0.28;     // front lane congested -> circle wide around building/cover!
      if (buildingNear) fs += 0.14;         // use urban corners/windows for blind-spot approach
      scores.flank = fs;
      if (aimDot > 0.93 && (zb.type === 'runner' || zb.type === 'stalker')) scores.assault -= 0.30;
    }
    // 2. Pack Staging / Herd Surge: spread out & gather buddies before rushing fortified base walls
    if (hasFortification && zb.role !== 'breacher' && zb.type !== 'juggernaut' && zb.type !== 'boss' && zb.type !== 'apex' && dist > 6.0 && dist < 24 && alliesNear < 2 && !zb.packSurging) {
      scores.pack_stage = 0.82;
    }
    // 3. Structural Weak-Point Siege Scoring: prioritize doors, low-HP blocks, twig/wood walls, & Valheim load-bearing supports!
    if (weakStruct) {
      let ss = 0.30 + weakStruct.vuln * 0.42;
      if (zb.role === 'breacher' || zb.type === 'bloater' || zb.type === 'demolisher' || zb.type === 'juggernaut') ss += 0.34;
      if (!zb.navOk || zb.stuckT > 0.55) ss += 0.36;
      scores.siege_weak = ss;
    }
    // 4. Archetype Role Specialties
    if (zb.type === 'screamer' && hasLos && dist > 9 && dist < 30 && zb.howlCd <= 0) {
      scores.shriek = 0.96;
    }
    if (zb.type === 'stalker' && zb.perched) {
      scores.ambush = dist < 8.5 ? 0.0 : 1.0; // stay silently perched until prey walks underneath!
    }
    if (zb.type === 'spitter' && hasLos && dist > 8.5 && dist < 29 && zb.spitCd <= 0) {
      scores.spit = 0.92 + (dy > 1.2 ? 0.12 : 0); // loves flushing elevated defenders!
    }
    if (zb.type === 'bloater' && (weakStruct || dist < 5.5)) {
      scores.breach = 0.90;
    }
    if ((zb.type === 'juggernaut' || zb.type === 'apex') && hasLos) {
      if (dist < 6.4 && (zb.slamCd || 0) <= 0) scores.slam = 0.95;
      else if (dist >= 7.0 && dist < 23 && (zb.hurlCd || 0) <= 0) scores.hurl = 0.88;
    }

    let best = 'assault', bestS = -1;
    for (const k in scores) { if (scores[k] > bestS) { bestS = scores[k]; best = k; } }
    zb.intent = best;
    zb.utilityScores = scores;
    return best;
  }
  ZM.scoreUtility = scoreUtility;

  // Evaluate best structural weak point near zombie (Valheim load-bearing pillars, wooden doors, damaged walls!)
  function findWeakStructure(zb, maxRange = 7.5) {
    const BList = Z.Base && Z.Base.list;
    if (!BList || !BList.length) return null;
    let best = null, bestScore = -1;
    for (const s of BList) {
      if (s.hp <= 0) continue;
      const d = Math.hypot(s.x - zb.pos.x, s.z - zb.pos.z);
      if (d > maxRange || Math.abs(s.y - zb.pos.y) > 2.6) continue;
      const id = (s.def && s.def.id) || '';
      const hpFrac = clamp(s.hp / Math.max(1, s.maxHp || 100), 0, 1);
      let vuln = (1 - hpFrac) * 0.45 + (1 - d / maxRange) * 0.35;
      if (id === 'door' || id === 'gate' || id === 'window') vuln += 0.42;           // doors & windows are weakest entries
      if (id === 'pillar' || id === 'foundation' || s.supportCount > 0) vuln += 0.34; // Valheim load-bearing supports!
      if ((s.tier || 0) === 0) vuln += 0.25;                                          // wood/twig structures over steel
      if (vuln > bestScore) { bestScore = vuln; best = { struct: s, dist: d, vuln: clamp(vuln, 0, 1.4) }; }
    }
    return best;
  }

  // Layer 1: Terrain-Conforming 2-Bone Foot IK & Slope/Rubble Probe (fast heightAt outdoors, full groundAt inside buildings!)
  function sampleFootIK(zb, W, dt) {
    const ik = zb.ik;
    const sY = Math.sin(zb.yaw), cY = Math.cos(zb.yaw);
    const rx = cY * 0.16, rz = -sY * 0.16;
    const fx = sY * 0.42, fz = cY * 0.42;
    const inBldg = zb.pos.y - W.heightAt(zb.pos.x, zb.pos.z) > 0.65;
    const probe = (px, pz) => inBldg ? W.groundAt(px, pz, zb.pos.y + 0.65) : W.heightAt(px, pz);
    const gL = probe(zb.pos.x + rx, zb.pos.z + rz);
    const gR = probe(zb.pos.x - rx, zb.pos.z - rz);
    const gF = probe(zb.pos.x + fx, zb.pos.z + fz);
    const gB = probe(zb.pos.x - fx, zb.pos.z - fz);
    const k = Math.min(1, (dt || 0.065) * 14);
    ik.lDelta = lerp(ik.lDelta, clamp(gL - zb.pos.y, -0.35, 0.38), k);
    ik.rDelta = lerp(ik.rDelta, clamp(gR - zb.pos.y, -0.35, 0.38), k);
    ik.slopePitch = lerp(ik.slopePitch, clamp(Math.atan2(gF - gB, 0.84), -0.58, 0.58), k);
    ik.slopeRoll = lerp(ik.slopeRoll, clamp(Math.atan2(gL - gR, 0.32), -0.42, 0.42), k);
    ik.pelvisDrop = lerp(ik.pelvisDrop, Math.min(0.26, Math.abs(gL - gR) * 0.48), k);
    ik.stepObstacle = Math.max(0, gF - zb.pos.y);
  }

  ZM.spawn = (type, x, z, opts = {}) => {
    const W = Z.World, seed = (Math.random() * 1e9) | 0;
    const t = TYPES[type] || TYPES.walker;
    const z0 = ZM.instance(type, seed);
    const role = opts.role || assignRole(type);
    const bldg = W && W.buildingAt ? W.buildingAt(x, z) : null;
    const perched = type === 'stalker' && (!!opts.perch || !!bldg) && !opts.rise;
    const dormant = perched || (!!opts.wander && !opts.rise && (type === 'walker' || type === 'stalker') && Math.random() < 0.28);
    const maxHp = t.hp * (opts.hpMul || 1);
    const legMax = maxHp * 0.34;
    const startY = perched && bldg ? W.groundAt(x, z, (bldg.y || W.heightAt(x, z)) + 0.5) + 2.55 : W.heightAt(x, z);
    const weakpoints = (type === 'juggernaut' || type === 'apex') ? [
      { id: 'crown', bone: B.head, off: [0, 0.14, 0.04], rad: 0.22, hp: maxHp * 0.22, broken: false },
      { id: 'lNode', bone: B.lUA, off: [0.09, 0.08, 0.04], rad: 0.20, hp: maxHp * 0.18, broken: false },
      { id: 'rNode', bone: B.rUA, off: [-0.09, 0.08, 0.04], rad: 0.20, hp: maxHp * 0.18, broken: false },
      { id: 'core',  bone: B.chest, off: [0, 0.24, 0.22], rad: 0.20, hp: maxHp * 0.24, broken: false },
    ] : null;
    const zb = {
      type, role, ...z0, seed, alive: true, hp: maxHp, maxHp,
      legHpL: legMax, legHpR: legMax, legMaxHp: legMax, weakpoints,
      speed: t.speed * (opts.spdMul || 1) * (0.86 + Math.random() * 0.28) * (role === 'flanker' ? 1.08 : 1), base: t,
      pos: new Z.M.Vector3(x, startY, z), vel: new Z.M.Vector3(), yaw: Math.random() * 6.28, prevYaw: 0, phase: Math.random() * 10,
      state: dormant ? 'dormant' : opts.wander ? 'wander' : 'chase',
      alertLevel: dormant || opts.wander ? 0 : 2,
      alertState: dormant ? 'DORMANT' : opts.wander ? 'ROAMING' : 'HUNTING',
      intent: dormant ? 'ambush' : opts.wander ? 'roam' : 'assault',
      suspicion: 0,
      wanderT: 0, wanderDir: Math.random() * 6.28, attackT: 0, atkCd: 0.5 + Math.random(), stagger: 0, hitDir: new Z.M.Vector3(),
      rise: opts.rise ? 1 : 0, burn: 0, slow: 0, flash: 0, groanT: Math.random() * 6, stuckT: 0, lastPos: new Z.M.Vector3(x, 0, z),
      detour: 0, detourDir: 1, removed: { head: false }, floorY: null, sx: 0,
      // Layer 1: Active Ragdoll / Foot IK / Stumble / Knockdown / Climbing
      ik: { lDelta: 0, rDelta: 0, slopePitch: 0, slopeRoll: 0, pelvisDrop: 0, stepObstacle: 0 },
      stumbleT: 0, knockdownT: 0, getupT: 0, perched, climbing: false,
      // Layer 2 & 3: Sensory Perception, Target Velocity Prediction & Utility AI
      thinkT: Math.random() * 0.28, utilityScores: null, packSurging: false, weakTarget: null,
      flankSide: Math.random() < 0.5 ? -1 : 1,
      flankShiftT: 4 + Math.random() * 5,
      hasLos: false, losT: Math.random() * 0.35, lostLosT: 0,
      lastSeen: new Z.M.Vector3(x, startY, z), lastTargetVel: new Z.M.Vector3(), memoryT: opts.wander || dormant ? 0 : 12,
      investPos: new Z.M.Vector3(x, startY, z), searchT: 0,
      lookAtPos: new Z.M.Vector3(x, startY, z), lookT: 0, headYaw: 0,
      alertT: 0, howlT: 0, howlCd: 3 + Math.random() * 5,
      spitT: 0, spitCd: 3 + Math.random() * 3, spitTarget: new Z.M.Vector3(),
      breachT: 0, slamCd: 3 + Math.random() * 2, hurlCd: 4 + Math.random() * 3, hurlT: 0,
      lungeT: 0, lungeCd: 2 + Math.random() * 3, lungeDir: new Z.M.Vector3(),
      evadeT: 0, evadeCd: 1.5 + Math.random() * 2.5, evadeDir: new Z.M.Vector3(),
      wallBashCd: 0,
    };
    zb.prevYaw = zb.yaw;
    zb.mesh.position.copy(zb.pos);
    if (zb.rise) zb.mesh.position.y -= zb.dims.H;
    ZM.scene.add(zb.mesh);
    ZM.list.push(zb);
    if (zb.rise && Z.FX) Z.FX.dirtBurst(zb.pos);
    return zb;
  };

  // ---------------------------------------------------------------- Layer 1: Active Ragdoll Procedural Locomotion & Terrain-Conforming IK
  const E = (b, x, y, z) => b.rotation.set(x, y, z);
  function animate(zb, dt, moveAmt, t) {
    const s = zb.spec, b = zb.bones, d = zb.dims, ik = zb.ik;
    const run = zb.type === 'runner' || zb.type === 'stalker' || zb.type === 'boss' || zb.lungeT > 0 ? 1 : 0;
    const frantic = zb.lungeT > 0 ? 1.45 : zb.evadeT > 0 ? 1.25 : zb.stumbleT > 0 ? 1.35 : 1.0;
    zb.phase += dt * frantic * (moveAmt > 0.05 ? (run ? 8.8 : 4.8) * (0.6 + moveAmt * 0.5) * (zb.base.heavy ? 0.72 : 1) : 1.2);
    const p = zb.phase, sw = Math.sin(p), cw = Math.cos(p), m = clamp(moveAmt, 0, 1);
    const jerk = s.jerk * Math.sin(t * 13 + zb.seed) * Math.sin(t * 7.1) * 0.12;
    const stag = zb.stagger;
    const hx = zb.hitDir.x, hz = zb.hitDir.z;
    const missingArmBias = (s.missingL ? 0.14 : 0) - (s.missingR ? 0.14 : 0);

    // 1A. Physical Knockback Knockdown Pose (sprawled flat on terrain/rubble!)
    if (zb.knockdownT > 0) {
      b[B.root].position.y = 0.18;
      E(b[B.root], -1.48, 0, 0.18 * Math.sin(zb.seed));
      E(b[B.spine], 0.18, 0, 0.12); E(b[B.chest], 0.12, 0, -0.08);
      E(b[B.neck], 0.35, 0, 0); E(b[B.head], 0.22, Math.sin(t * 6) * 0.18, 0.18);
      E(b[B.lTh], 0.15, 0, 0.25); E(b[B.rTh], -0.25, 0, -0.22);
      E(b[B.lSh], 0.45, 0, 0); E(b[B.rSh], 0.72, 0, 0);
      E(b[B.lUA], -0.45, 0, 0.75); E(b[B.rUA], -0.65, 0, -0.82);
      E(b[B.lFA], -0.45, 0, 0); E(b[B.rFA], -0.55, 0, 0);
      E(b[B.jaw], 0.42, 0, 0);
      return;
    }

    // 1B. Realistic 2-Stage Ground Push-Up Recovery (hands brace against ground -> knees tuck -> chest rises!)
    if (zb.getupT > 0) {
      const u = clamp(1 - zb.getupT / 1.15, 0, 1); // 0 = flat on dirt -> 1 = standing upright
      const sU = u * u * (3 - 2 * u);
      b[B.root].position.y = lerp(0.20, d.legLen - 0.05, sU);
      E(b[B.root], lerp(-1.35, 0.12, sU), 0, (1 - sU) * 0.18);
      E(b[B.lTh], lerp(-0.35, -1.15, Math.sin(u * Math.PI)) * (1 - sU * 0.7), 0, 0.15 * (1 - sU));
      E(b[B.rTh], lerp(-0.15, -0.95, Math.sin(u * Math.PI)) * (1 - sU * 0.7), 0, -0.15 * (1 - sU));
      E(b[B.lSh], lerp(0.55, 1.55, Math.sin(u * Math.PI)) * (1 - sU * 0.8), 0, 0);
      E(b[B.rSh], lerp(0.45, 1.35, Math.sin(u * Math.PI)) * (1 - sU * 0.8), 0, 0);
      E(b[B.spine], lerp(0.25, 0.65, Math.sin(u * Math.PI)), 0, 0);
      E(b[B.chest], lerp(0.15, 0.38, Math.sin(u * Math.PI)), 0, 0);
      E(b[B.neck], -0.45 * (1 - sU), 0, 0);
      E(b[B.head], -0.35 * (1 - sU), zb.headYaw * 0.5, 0);
      // Arms push downward against the dirt to lever torso back upright!
      const brace = Math.sin(u * Math.PI);
      E(b[B.lUA], -0.55 - brace * 0.95, 0.15, 0.35 * brace);
      E(b[B.rUA], -0.55 - brace * 0.95, -0.15, -0.35 * brace);
      E(b[B.lFA], -0.95 * (1 - u * 0.5), 0, 0);
      E(b[B.rFA], -0.95 * (1 - u * 0.5), 0, 0);
      E(b[B.jaw], 0.35, 0, 0);
      return;
    }

    // 1C. Stalker Ceiling / Rafter Ambush Cling Pose (4 limbs splayed conforming to ceiling/rafters!)
    if (zb.perched) {
      b[B.root].position.y = 0.08;
      E(b[B.root], Math.PI * 0.85, 0, 0);
      E(b[B.spine], 0.32, 0, 0); E(b[B.chest], 0.25, 0, 0);
      E(b[B.neck], -0.75, 0, 0); E(b[B.head], -0.45, clamp(zb.headYaw, -1.0, 1.0), 0);
      E(b[B.lTh], -1.35, 0, 0.55); E(b[B.rTh], -1.35, 0, -0.55);
      E(b[B.lSh], 1.75, 0, 0); E(b[B.rSh], 1.75, 0, 0);
      E(b[B.lUA], -1.55, 0, 0.52); E(b[B.rUA], -1.55, 0, -0.52);
      E(b[B.lFA], -1.15, 0, 0); E(b[B.rFA], -1.15, 0, 0);
      E(b[B.jaw], 0.18, 0, 0);
      return;
    }

    // 1D. Climber 4-Limb Procedural Wall-Scaling IK Pose!
    if (zb.climbing) {
      const cp = t * 8.5 + zb.seed, cs = Math.sin(cp);
      b[B.root].position.y = d.legLen * 0.72;
      E(b[B.root], -0.18, 0, cs * 0.12);
      E(b[B.spine], 0.22, -cs * 0.14, 0); E(b[B.chest], 0.14, cs * 0.12, 0);
      E(b[B.neck], -0.55, 0, 0); E(b[B.head], -0.35, 0, 0);
      E(b[B.lUA], -2.35 + cs * 0.65, 0, 0.32); E(b[B.rUA], -2.35 - cs * 0.65, 0, -0.32);
      E(b[B.lFA], -0.75 - Math.max(0, cs) * 0.6, 0, 0); E(b[B.rFA], -0.75 - Math.max(0, -cs) * 0.6, 0, 0);
      E(b[B.lTh], -0.85 - cs * 0.55, 0, 0.24); E(b[B.rTh], -0.85 + cs * 0.55, 0, -0.24);
      E(b[B.lSh], 1.25 + Math.max(0, -cs) * 0.6, 0, 0); E(b[B.rSh], 1.25 + Math.max(0, cs) * 0.6, 0, 0);
      E(b[B.jaw], 0.42, 0, 0);
      return;
    }

    // 1E. Dormant / Feeding Crouch Ambush Posture
    if (zb.state === 'dormant') {
      b[B.root].position.y = d.legLen * 0.52;
      E(b[B.root], 0.25, 0, 0);
      E(b[B.lTh], -1.25, 0, 0.14); E(b[B.rTh], -1.18, 0, -0.14);
      E(b[B.lSh], 1.75, 0, 0); E(b[B.rSh], 1.65, 0, 0);
      E(b[B.lF], -0.45, 0, 0); E(b[B.rF], -0.45, 0, 0);
      E(b[B.spine], 0.72 + Math.sin(t * 2.1 + zb.seed) * 0.05, 0, 0);
      E(b[B.chest], 0.45, 0, 0);
      E(b[B.neck], -0.45, 0, 0);
      E(b[B.head], -0.25 + Math.sin(t * 3.5 + zb.seed) * 0.06, zb.headYaw, s.headTilt * 0.6);
      E(b[B.lUA], -0.9 + Math.sin(t * 2.8) * 0.12, 0.15, 0.12); E(b[B.rUA], -0.85 - Math.sin(t * 2.8) * 0.12, -0.15, -0.12);
      E(b[B.lFA], -0.7, 0, 0); E(b[B.rFA], -0.7, 0, 0);
      E(b[B.jaw], 0.22 + Math.max(0, Math.sin(t * 4.5 + zb.seed)) * 0.25, 0, 0);
      return;
    }

    if (s.legless) {
      // Crawler: desperate terrain-conforming arm-dragging pull
      E(b[B.root], 1.25 - ik.slopePitch * 0.6, 0, ik.slopeRoll * 0.5);
      b[B.root].position.y = 0.22 + Math.abs(sw) * 0.04;
      E(b[B.spine], -0.25, 0, sw * 0.14); E(b[B.chest], -0.2, 0, 0); E(b[B.neck], -0.6, 0, 0);
      E(b[B.head], -0.3 + s.headTilt * 0.3, zb.headYaw * 0.7, s.headTilt);
      E(b[B.lUA], -2.2 + sw * 0.75 * m, 0, 0.35); E(b[B.lFA], -0.6 - Math.max(0, cw) * 0.85 * m, 0, 0);
      E(b[B.rUA], -2.2 - sw * 0.75 * m, 0, -0.35); E(b[B.rFA], -0.6 - Math.max(0, -cw) * 0.85 * m, 0, 0);
      E(b[B.lTh], 0.2, 0, 0.2); E(b[B.rTh], 0.2, 0, -0.2);
    } else {
      // 1F. Active Ragdoll Balance + Terrain-Conforming 2-Bone Foot IK + Limb-Damage Limp + Momentum Stumble!
      const stride = s.stride * (run ? 1.28 : 1) * m * (zb.stumbleT > 0 ? 0.72 : 1);
      const limpL = s.limp > 0 ? s.limp : 0, limpR = s.limp < 0 ? -s.limp : 0;
      // 2-Bone IK flexion lifts the uphill foot and plants the downhill foot cleanly on uneven rubble/slopes/stairs!
      const lLift = clamp(ik.lDelta + ik.pelvisDrop, 0, 0.42);
      const rLift = clamp(ik.rDelta + ik.pelvisDrop, 0, 0.42);
      const lIkHip = -lLift * 1.45, lIkKnee = lLift * 2.45;
      const rIkHip = -rLift * 1.45, rIkKnee = rLift * 2.45;
      const stumbleK = zb.stumbleT > 0 ? Math.sin(clamp(zb.stumbleT / 0.55, 0, 1) * Math.PI) : 0;

      const lsw = sw * stride * (1 - limpL * 0.58), rsw = -sw * stride * (1 - limpR * 0.58);
      E(b[B.lTh], -lsw - 0.05 + lIkHip + stag * 0.22 - stumbleK * 0.35, 0, 0.04 + limpL * 0.18 + stumbleK * 0.14);
      E(b[B.rTh], -rsw - 0.05 + rIkHip + stag * 0.22 + stumbleK * 0.25, 0, -0.04 - limpR * 0.18 - stumbleK * 0.14);
      E(b[B.lSh], Math.max(0, cw) * stride * 1.42 + 0.08 + lIkKnee + limpL * 0.34 + stumbleK * 0.45, 0, 0);
      E(b[B.rSh], Math.max(0, -cw) * stride * 1.42 + 0.08 + rIkKnee + limpR * 0.34, 0, 0);
      E(b[B.lF], -0.1 + lsw * 0.3 - ik.slopePitch * 0.7, 0, -ik.slopeRoll * 0.5);
      E(b[B.rF], -0.1 + rsw * 0.3 - ik.slopePitch * 0.7, 0, -ik.slopeRoll * 0.5);

      const bob = Math.abs(cw) * 0.055 * m * (run ? 1.6 : 1) + Math.abs(s.limp) * Math.max(0, sw) * 0.055 + stumbleK * 0.14;
      b[B.root].position.y = d.legLen - 0.03 - bob - ik.pelvisDrop + (zb.base.heavy ? -0.03 : 0);

      // Readable Biological Posture Telegraphs (Howl/Shriek, Spitter Throat-Retch, Juggernaut Windup, Investigate Alert!)
      const howlK = zb.howlT > 0 ? Math.sin(clamp(zb.howlT / 1.25, 0, 1) * Math.PI) : 0;
      const spitK = zb.spitT > 0 ? Math.sin(clamp(zb.spitT / 0.85, 0, 1) * Math.PI) : 0;
      const hurlK = zb.hurlT > 0 ? Math.sin(clamp(zb.hurlT / 0.85, 0, 1) * Math.PI) : 0;
      const alertSnap = zb.alertT > 0 ? Math.sin(clamp(zb.alertT / 0.55, 0, 1) * Math.PI) : 0;
      const lungeK = zb.lungeT > 0 ? clamp(zb.lungeT / 0.45, 0, 1) : 0;
      const evadeLean = zb.evadeT > 0 ? zb.flankSide * 0.26 : 0;
      const comLean = clamp(ik.slopePitch * 0.45, -0.25, 0.32); // uphill lean forward / downhill lean back!
      const lean = s.lean + comLean + (run ? 0.28 * m : 0) + lungeK * 0.42 + stumbleK * 0.52 + spitK * 0.40 - howlK * 0.58 - hurlK * 0.38 + stag * -0.6;

      E(b[B.root], lungeK * 0.15 + stumbleK * 0.22, sw * 0.12 * m, s.limp * 0.09 + cw * 0.04 * m + evadeLean + ik.slopeRoll * 0.32 + missingArmBias * 0.35);
      E(b[B.spine], lean * 0.55 + jerk - hz * stag * 0.35, -sw * 0.16 * m + missingArmBias, -s.limp * 0.10 + hx * stag * 0.45 + evadeLean * 0.5);
      E(b[B.chest], lean * 0.45 - stag * 0.28 - howlK * 0.24 - alertSnap * 0.18, -sw * 0.1 * m + zb.headYaw * 0.18, jerk * 0.5 + hx * stag * 0.25);
      E(b[B.neck], -lean * 0.6 + s.headLoll * 0.5 - stag * 0.35 - howlK * 0.52 - spitK * 0.35, zb.headYaw * 0.35, 0);
      // Spitter throat-swell visual telegraph right before vomiting corrosive bile!
      if (zb.type === 'spitter') {
        const swell = 1 + spitK * 0.62;
        b[B.neck].scale.set(swell, 1 + spitK * 0.2, swell);
      }
      // Directional head-tracking + searching/investigating scan sweep
      const searchScan = (zb.state === 'search' || zb.state === 'investigate') ? Math.sin(t * 2.5 + zb.seed) * (zb.state === 'search' ? 0.78 : 0.35) : 0;
      E(b[B.head], -lean * 0.35 - howlK * 0.38 + Math.sin(t * 1.3 + zb.seed) * 0.08 + s.headLoll * 0.3,
        clamp(zb.headYaw * 0.68 + searchScan + Math.sin(t * 0.7 + zb.seed) * 0.12, -1.12, 1.12),
        s.headTilt + alertSnap * 0.22 + Math.sin(t * 2.1) * 0.05);

      // Arms: reaching on chase/lunge, spread wide on shriek/stumble balance, overhead heave on Juggernaut rubble hurl!
      const up = s.armsUp * (zb.state === 'chase' ? 1 : zb.state === 'investigate' ? 0.62 : 0.30) + (run ? 0.25 : 0) + lungeK * 0.85 + hurlK * 1.45;
      const atk = zb.attackT > 0 ? Math.sin((1 - zb.attackT / 0.55) * Math.PI) : 0;
      E(b[B.lUA], -up - sw * 0.25 * m * (1 - up * 0.5) - atk * 1.25 + s.armAsym * 0.3 + howlK * 0.45, 0.1, 0.12 + atk * 0.3 + howlK * 0.58 + stumbleK * 0.78 + lungeK * 0.22);
      E(b[B.rUA], -up + sw * 0.25 * m * (1 - up * 0.5) - atk * 1.55 - s.armAsym * 0.3 + howlK * 0.45, -0.1, -0.12 - atk * 0.4 - howlK * 0.58 - stumbleK * 0.78 - lungeK * 0.22);
      E(b[B.lFA], -0.25 - up * 0.2 + Math.sin(t * 3 + 1) * 0.08, 0, 0); E(b[B.rFA], -0.3 - up * 0.2 + Math.sin(t * 3.4) * 0.08, 0, 0);
      E(b[B.lH], 0.2, 0, 0); E(b[B.rH], 0.2, 0, 0);
    }
    E(b[B.jaw], s.jawOpen + Math.max(0, Math.sin(t * 5 + zb.seed)) * 0.22 + (zb.attackT > 0 ? 0.52 : 0) + (zb.howlT > 0 ? 0.78 : 0) + (zb.spitT > 0 ? 0.65 : 0) + (zb.lungeT > 0 ? 0.45 : 0), 0, 0);
  }

  // ---------------------------------------------------------------- per-frame update (All 4 ARC-Inspired Realistic Systems!)
  const fwd = new Z.M.Vector3(), steer = new Z.M.Vector3(), tmp = new Z.M.Vector3(), tmp2 = new Z.M.Vector3(), pFwd = new Z.M.Vector3(), zEye = new Z.M.Vector3(), rayDir = new Z.M.Vector3();
  ZM.update = (dt, P, t, game) => {
    const W = Z.World;
    PACK.alertPulse = Math.max(0, PACK.alertPulse - dt * 0.5);
    PACK.screamerCd = Math.max(0, PACK.screamerCd - dt);
    const day = W.dayness || 0;
    const pSin = Math.sin(P.yaw), pCos = Math.cos(P.yaw);
    pFwd.set(-pSin, 0, -pCos).normalize();
    // Track player ground velocity smoothly for Layer-2 cover-break target prediction!
    if (!_pVelInit) { _pPrev.copy(P.pos); _pVel.set(0, 0, 0); _pVelInit = true; }
    else if (dt > 1e-4) {
      const iv = 1 / dt;
      _pVel.x = damp(_pVel.x, clamp((P.pos.x - _pPrev.x) * iv, -14, 14), 8, dt);
      _pVel.z = damp(_pVel.z, clamp((P.pos.z - _pPrev.z) * iv, -14, 14), 8, dt);
      _pPrev.copy(P.pos);
    }
    const activeVeh = Z.Vehicles && Z.Vehicles.active;
    const lightOn = !!(game && game.flashlight) || !!(activeVeh && activeVeh.lights);
    const bigEvent = !!(game && game.run && game.run.event && (game.run.event.type === 'bloodmoon' || game.run.event.type === 'siege'));

    // Spatial separation & pack density grid
    sepGrid.clear();
    let spotters = 0;
    for (const zb of ZM.list) {
      if (!zb.alive) continue;
      if ((zb.role === 'spotter' || zb.type === 'screamer') && zb.state === 'chase') spotters++;
      const k = Math.floor(zb.pos.x / 2) * 7919 + Math.floor(zb.pos.z / 2);
      let a = sepGrid.get(k); if (!a) sepGrid.set(k, (a = [])); a.push(zb);
    }
    PACK.spottersActive = spotters;

    for (let idx = ZM.list.length - 1; idx >= 0; idx--) {
      const zb = ZM.list[idx];
      if (!zb.alive) continue;
      zb.flash = Math.max(0, zb.flash - dt * 6);
      zb.alertT = Math.max(0, zb.alertT - dt);
      zb.howlT = Math.max(0, zb.howlT - dt);
      zb.howlCd = Math.max(0, zb.howlCd - dt);
      zb.spitT = Math.max(0, zb.spitT - dt);
      zb.spitCd = Math.max(0, zb.spitCd - dt);
      zb.hurlT = Math.max(0, zb.hurlT - dt);
      zb.hurlCd = Math.max(0, zb.hurlCd - dt);
      zb.slamCd = Math.max(0, (zb.slamCd || 0) - dt);
      zb.lungeT = Math.max(0, zb.lungeT - dt);
      zb.lungeCd = Math.max(0, zb.lungeCd - dt);
      zb.evadeT = Math.max(0, zb.evadeT - dt);
      zb.evadeCd = Math.max(0, zb.evadeCd - dt);
      zb.stumbleT = Math.max(0, zb.stumbleT - dt);
      zb.wallBashCd = Math.max(0, zb.wallBashCd - dt);
      zb.lookT = Math.max(0, zb.lookT - dt);
      zb.climbing = false;

      // Subtle grounded biological visual cues (blood-flush on scream/rage, sickly olive pulse on Spitter charge, fire glow)
      const screamFlush = zb.howlT > 0 ? 0.22 : 0;
      const spitGlow = zb.spitT > 0 ? 0.25 : 0;
      zb.mats[0].emissive.setRGB(zb.flash * 0.55 + zb.burn * 0.42 + screamFlush, zb.flash * 0.1 + zb.burn * 0.16 + spitGlow, 0);
      if (zb.burn > 0) {
        zb.burn -= dt;
        game && game.damageZombie && game.damageZombie(zb, 20 * dt, null, 'fire');
        if (!zb.alive) continue;
        if (Math.random() < dt * 14 && Z.FX) Z.FX.fireBurst(zb.mesh.position.clone().add(tmp.set(0, zb.dims.H * 0.6, 0)), 1.0);
        if (Math.random() < dt * 2.4) {
          for (const o of ZM.list) { if (o !== zb && o.alive && !(o.burn > 0) && o.pos.distanceToSquared(zb.pos) < 2.25) o.burn = 4.5; }
        }
      }

      // Rising out of the ground
      if (zb.rise > 0) {
        zb.rise -= dt * 0.7;
        const k = clamp(zb.rise, 0, 1);
        zb.mesh.position.set(zb.pos.x, zb.pos.y - k * zb.dims.H * 0.95, zb.pos.z);
        zb.mesh.rotation.set(-k * 0.5, zb.yaw, 0);
        animate(zb, dt, 0, t);
        E(zb.bones[B.lUA], -2.6 + Math.sin(t * 6) * 0.3, 0, 0.3); E(zb.bones[B.rUA], -2.4 + Math.cos(t * 6) * 0.3, 0, -0.3);
        if (Math.random() < dt * 6 && Z.FX) Z.FX.dirtBurst(zb.pos, 0.4);
        continue;
      }

      // Layer 1: Active Knockdown Sliding -> Ground Push-Up Recovery State!
      if (zb.knockdownT > 0) {
        zb.knockdownT -= dt;
        zb.vel.x *= Math.exp(-5.5 * dt); zb.vel.z *= Math.exp(-5.5 * dt);
        zb.pos.x += zb.vel.x * dt; zb.pos.z += zb.vel.z * dt;
        W.pushOut(zb.pos, 0.36, zb.pos.y, 1.0);
        zb.pos.y = damp(zb.pos.y, W.groundAt(zb.pos.x, zb.pos.z, zb.pos.y + 0.5), 16, dt);
        zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
        animate(zb, dt, 0, t);
        if (zb.knockdownT <= 0) zb.getupT = 1.15;
        continue;
      }
      if (zb.getupT > 0) {
        zb.getupT = Math.max(0, zb.getupT - dt);
        zb.vel.set(0, 0, 0);
        zb.pos.y = damp(zb.pos.y, W.groundAt(zb.pos.x, zb.pos.z, zb.pos.y + 0.5), 16, dt);
        zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
        animate(zb, dt, 0, t);
        continue;
      }

      const toP = tmp.set(P.pos.x - zb.pos.x, 0, P.pos.z - zb.pos.z), dist = toP.length();
      const dy = P.pos.y - zb.pos.y;
      if (dist > 105) { ZM.remove(zb, idx); continue; }

      // ---- LAYER 2: REALISTIC SENSORY PERCEPTION (Sight Cones + Flashlight + Crouch Stealth + Hearing + Memory Decay)
      zb.losT -= dt;
      if (zb.losT <= 0 && dist < 44) {
        zb.losT = 0.25 + Math.random() * 0.20;
        const zFwdX = Math.sin(zb.yaw), zFwdZ = Math.cos(zb.yaw);
        const toPX = dist > 1e-4 ? toP.x / dist : 0, toPZ = dist > 1e-4 ? toP.z / dist : 1;
        const facingDot = zFwdX * toPX + zFwdZ * toPZ;
        const inPlayerBeam = lightOn && ((-toPX * pFwd.x - toPZ * pFwd.z) > 0.85) && dist < 35;
        const stealthMul = (P.crouch > 0.5 && !lightOn) ? 0.50 : 1.0;
        const baseVis = (zb.type === 'screamer' || zb.role === 'spotter' ? 34 : zb.type === 'spitter' ? 30 : 24);
        const visRange = (baseVis * lerp(0.68, 1.15, day) + (inPlayerBeam ? 13 : 0)) * stealthMul;
        const coneLimit = zb.state === 'dormant' ? 0.45 : zb.state === 'investigate' || zb.state === 'search' ? -0.05 : -0.18;
        const inCone = (dist < 4.0) || (facingDot > coneLimit && dist < visRange) || inPlayerBeam;
        if (inCone) {
          zEye.set(zb.pos.x, zb.pos.y + (zb.perched ? -0.35 : zb.dims.H * 0.82), zb.pos.z);
          rayDir.set(P.pos.x - zEye.x, (P.pos.y + P.h * 0.72) - zEye.y, P.pos.z - zEye.z);
          const rLen = rayDir.length();
          if (rLen > 0.4) {
            rayDir.divideScalar(rLen);
            const block = W.ray(zEye, rayDir, rLen - 0.45);
            zb.hasLos = !block || (block.col && (block.col.vehicle || block.col.struct));
          } else zb.hasLos = true;
        } else {
          zb.hasLos = false;
        }
      } else if (dist >= 44) {
        zb.hasLos = false;
      }

      // Stalker Ceiling/Corner Ambush Drop: silently stays hidden until prey walks underneath or shines flashlight directly up!
      if (zb.perched) {
        const beamHit = lightOn && dist < 14 && zb.hasLos;
        if ((dist < 7.2 && zb.hasLos) || beamHit || zb.hp < zb.maxHp || dist < 4.5) {
          zb.perched = false;
          zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING';
          zb.lastSeen.copy(P.pos); zb.memoryT = 14;
          zb.lungeT = 0.5; zb.lungeDir.copy(toP).normalize();
          Z.Audio && Z.Audio.zombieAlert && Z.Audio.zombieAlert(zb.pos, 'hunt', zb.seed);
        } else {
          zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
          if (dist < 50) animate(zb, dt, 0, t);
          continue;
        }
      }

      // Gradual recognition & alert state machine (NO instant omniscient tracking from afar in darkness!)
      const loudDist = 9 + ((game && game.noise) || 0) * 38;
      const sensedClose = dist < (P.crouch > 0.5 ? 2.2 : 4.2) && Math.abs(dy) < 2.2;
      if (zb.hasLos) {
        const gainRate = dist < 11 ? 4.5 : (P.crouch > 0.5 && !lightOn ? 1.15 : 2.6);
        zb.suspicion = clamp(zb.suspicion + dt * gainRate, 0, 1);
        zb.lostLosT = 0;
      } else {
        zb.suspicion = Math.max(0, zb.suspicion - dt * 0.45);
        zb.lostLosT += dt;
      }

      if ((zb.hasLos && (zb.suspicion >= 0.85 || zb.state === 'chase')) || sensedClose || zb.hp < zb.maxHp) {
        if (zb.state !== 'chase') {
          zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING';
          zb.alertT = 0.55;
          if (Z.Audio && Z.Audio.zombieAlert && dist < 28) Z.Audio.zombieAlert(zb.pos, 'hunt', zb.seed);
          else if (Z.Audio && Z.Audio.groan && dist < 28) Z.Audio.groan(zb.pos, zb.type, zb.seed);
          if (zb.hasLos && dist < 20) broadcastPackAlert(zb, P.pos, zb.type === 'screamer' ? 32 : 12);
        }
        zb.lastSeen.copy(P.pos);
        zb.lastTargetVel.copy(_pVel);
        zb.memoryT = zb.type === 'screamer' || zb.role === 'spotter' ? 16 : 11;
      } else if (zb.hasLos && zb.suspicion > 0.25 && (zb.state === 'dormant' || zb.state === 'wander')) {
        // Caught a glimpse in the shadows -> enter INVESTIGATE cautiously!
        zb.state = 'investigate'; zb.alertLevel = 1; zb.alertState = 'INVESTIGATING';
        zb.investPos.copy(P.pos); zb.lookAtPos.copy(P.pos); zb.lookT = 2.4; zb.searchT = 6.5;
        if (Z.Audio && Z.Audio.zombieAlert && dist < 24) Z.Audio.zombieAlert(zb.pos, 'investigate', zb.seed);
      } else if (zb.state === 'dormant' || zb.state === 'wander') {
        if (dist < loudDist && ((game && game.noise) || 0) > 0.16) {
          zb.investPos.set(P.pos.x + (Math.random() - 0.5) * 3, P.pos.y, P.pos.z + (Math.random() - 0.5) * 3);
          zb.state = 'investigate'; zb.alertLevel = 1; zb.alertState = 'INVESTIGATING';
          zb.searchT = 6.5; zb.lookAtPos.copy(zb.investPos); zb.lookT = 2.2;
        } else if (zb.state === 'wander') {
          zb.alertLevel = 0; zb.alertState = 'ROAMING'; zb.intent = 'roam';
          zb.wanderT -= dt;
          if (zb.wanderT <= 0) { zb.wanderT = 3 + Math.random() * 5; zb.wanderDir += (Math.random() - 0.5) * 2.1; }
        }
      } else if (zb.state === 'chase') {
        zb.memoryT -= dt;
        if (zb.memoryT <= 0 && !bigEvent && dist > 13) {
          zb.state = 'search'; zb.alertLevel = 1; zb.alertState = 'SEARCHING'; zb.intent = 'search';
          zb.searchT = 6.0;
          // Target-tracking prediction around cover where survivor was heading!
          const leadT = clamp(zb.lostLosT, 0.4, 2.2);
          zb.investPos.set(zb.lastSeen.x + zb.lastTargetVel.x * leadT, zb.lastSeen.y, zb.lastSeen.z + zb.lastTargetVel.z * leadT);
        }
      } else if (zb.state === 'search') {
        zb.alertLevel = 1; zb.alertState = 'SEARCHING'; zb.intent = 'search';
        zb.searchT -= dt;
        if (zb.searchT <= 0) { zb.state = 'wander'; zb.alertLevel = 0; zb.alertState = 'ROAMING'; zb.intent = 'roam'; }
      }

      if (zb.state === 'dormant') {
        zb.alertLevel = 0; zb.alertState = 'DORMANT';
        zb.mesh.position.copy(zb.pos); zb.mesh.rotation.set(0, zb.yaw, 0);
        if (dist < 62) animate(zb, dt, 0, t);
        continue;
      }

      // ---- LAYER 3: STAGGERED UTILITY AI DECISION BRAIN (runs every ~0.28s per zombie)
      zb.thinkT -= dt;
      const aimDot = dist > 0.1 ? (-toP.x * pFwd.x - toP.z * pFwd.z) / dist : 0;
      if (zb.state === 'chase' && zb.thinkT <= 0) {
        zb.thinkT = 0.26 + Math.random() * 0.14;
        // Count nearby pack members & front-lane congestion using the spatial grid (O(1) fast!)
        let alliesNear = 0, alliesFront = 0;
        const gx0 = Math.floor(zb.pos.x / 2), gz0 = Math.floor(zb.pos.z / 2);
        for (let ix = -2; ix <= 2; ix++) for (let iz = -2; iz <= 2; iz++) {
          const cell = sepGrid.get((gx0 + ix) * 7919 + gz0 + iz);
          if (!cell) continue;
          for (const o of cell) {
            if (o === zb || !o.alive) continue;
            const d2 = (o.pos.x - zb.pos.x) ** 2 + (o.pos.z - zb.pos.z) ** 2;
            if (d2 < 36) {
              alliesNear++;
              const od = Math.hypot(P.pos.x - o.pos.x, P.pos.z - o.pos.z);
              if (od < dist - 0.8) alliesFront++;
            }
          }
        }
        if (alliesNear >= 2) zb.packSurging = true;
        const weakStruct = findWeakStructure(zb, 8.0);
        zb.weakTarget = weakStruct ? weakStruct.struct : null;
        const hasFortification = !!(Z.Base && Z.Base.list && Z.Base.list.length >= 2 && (weakStruct || findWeakStructure(zb, 15)));
        const buildingNear = !!(W.buildingAt && W.buildingAt(zb.pos.x, zb.pos.z));
        scoreUtility(zb, { dist, dy, hasLos: zb.hasLos, aimDot, alliesNear, alliesFront, weakStruct, hasFortification, buildingNear });
      }

      // ---- LAYER 4: ARCHETYPE SPECIAL ABILITIES & TELEGRAPHED EXECUTION
      zb.atkCd -= dt; zb.attackT = Math.max(0, zb.attackT - dt); zb.stagger = Math.max(0, zb.stagger - dt * 3);
      let speed = zb.speed * (zb.slow > 0 ? 0.45 : 1) * ((game && game.zombieSpeedMul) || 1);
      zb.slow = Math.max(0, zb.slow - dt);

      // 4A. SCREAMER / SPOTTER (Scout): locks sightline -> head-back high-decibel shriek -> alerts 55m + calls nearby pack -> retreats!
      if (zb.state === 'chase' && zb.intent === 'shriek' && zb.hasLos && dist > 8 && dist < 30 && zb.howlCd <= 0 && zb.howlT <= 0) {
        zb.howlT = 1.25;
        zb.howlCd = 14 + Math.random() * 6;
        broadcastPackAlert(zb, P.pos, 55, true);
        if (Z.Eco && Z.Eco.emitHeat) Z.Eco.emitHeat(zb.pos, 58, 1.5, 'shriek', 'zombies');
        else ZM.notifySound(zb.pos, 55, 1.5, 'shriek');
        Z.Audio && (Z.Audio.screamerShriek ? Z.Audio.screamerShriek(zb.pos) : Z.Audio.scream && Z.Audio.scream(zb.pos));
        if (PACK.screamerCd <= 0 && game && game.onScreamerAlert) {
          PACK.screamerCd = 22;
          game.onScreamerAlert(zb.pos, P.pos);
        }
      }

      // 4B. SPITTER (Ranged Artillery): 0.85s wet throat-swell telegraph -> launches parabolic corrosive bile glob with lead prediction!
      if (zb.state === 'chase' && zb.type === 'spitter' && zb.intent === 'spit' && zb.hasLos && zb.spitCd <= 0 && zb.spitT <= 0 && dist > 7.5 && dist < 30) {
        zb.spitT = 0.85;
        zb.spitCd = 5.2 + Math.random() * 2.5;
        zb.spitFired = false;
        const leadT = clamp(dist / 16, 0.35, 1.35);
        zb.spitTarget.set(P.pos.x + _pVel.x * leadT * 0.65, P.pos.y + 0.35, P.pos.z + _pVel.z * leadT * 0.65);
        Z.Audio && Z.Audio.spitterCharge && Z.Audio.spitterCharge(zb.pos);
      }
      if (zb.spitT > 0 && !zb.spitFired && zb.spitT < 0.25) {
        zb.spitFired = true;
        spawnProjectile('bile', zb.pos.clone().setY(zb.pos.y + zb.dims.H * 0.82), zb.spitTarget, 16.5, 18, zb);
      }

      // 4C. JUGGERNAUT / APEX: Rips concrete rubble from ground & hurls it at cover (7..22m) OR Shockwave Slam (< 6.4m)!
      if (zb.state === 'chase' && (zb.type === 'juggernaut' || zb.type === 'apex') && zb.hasLos) {
        if (zb.intent === 'slam' && dist < 6.4 && zb.slamCd <= 0) {
          zb.slamCd = zb.type === 'apex' ? 6.5 : 8.5; zb.attackT = 0.72;
          Z.FX && Z.FX.explosion && Z.FX.explosion(zb.pos.clone().setY(zb.pos.y + 0.35), zb.type === 'apex' ? 5.5 : 4.2);
          Z.Audio && (Z.Audio.juggernautRoar ? Z.Audio.juggernautRoar(zb.pos) : Z.Audio.boom && Z.Audio.boom(zb.pos, 1.3));
          if (game && game.shake) game.shake(Math.max(0.24, 0.85 - dist * 0.08));
          if (dist < 6.2 && game && game.hurtPlayer) game.hurtPlayer(Math.round((zb.type === 'apex' ? 32 : 24) * (1 - dist / 7.5)), zb.pos, 'blast');
        } else if (zb.intent === 'hurl' && dist >= 7.0 && dist < 23 && zb.hurlCd <= 0 && zb.hurlT <= 0) {
          zb.hurlT = 0.85; zb.hurlCd = 7.5 + Math.random() * 3.5; zb.hurlFired = false;
          Z.Audio && Z.Audio.juggernautRoar && Z.Audio.juggernautRoar(zb.pos);
        }
        if (zb.hurlT > 0 && !zb.hurlFired && zb.hurlT < 0.24) {
          zb.hurlFired = true;
          const leadT = clamp(dist / 18, 0.3, 1.2);
          const aimP = tmp2.set(P.pos.x + _pVel.x * leadT * 0.5, P.pos.y + 0.7, P.pos.z + _pVel.z * leadT * 0.5);
          spawnProjectile('rubble', zb.pos.clone().setY(zb.pos.y + zb.dims.H * 0.85), aimP, 18.5, 28, zb);
        }
      }

      // 4D. BLOATER (Biological Breacher): swells & ruptures violently when pressed against fortifications or tight player cover!
      if (zb.type === 'bloater' && zb.state === 'chase' && ((dist < 2.2 && !P.dead) || (zb.weakTarget && Math.hypot(zb.weakTarget.x - zb.pos.x, zb.weakTarget.z - zb.pos.z) < 2.0))) {
        if (!zb.breachT) { zb.breachT = 0.85; Z.Audio && Z.Audio.spitterCharge && Z.Audio.spitterCharge(zb.pos); }
      }
      if (zb.breachT > 0) {
        zb.breachT -= dt;
        const swell = 1 + (1 - zb.breachT / 0.85) * 0.24;
        zb.bones[B.spine].scale.set(swell, 1, swell);
        if (zb.breachT <= 0) {
          const bp = zb.pos.clone(); bp.y += 0.9;
          ZM.remove(zb, idx);
          Z.Physics && Z.Physics.explode && Z.Physics.explode(bp, 5.0, 185, { src: 'bloater' });
          spawnAcidPool(bp, 2.6);
          continue;
        }
      }

      // Crosshair Aim-Line Evasion: agile flankers/stalkers sense barrel lock & weave out of line of fire!
      if (zb.state === 'chase' && (zb.role === 'flanker' || zb.type === 'runner' || zb.type === 'stalker') && !zb.spec.legless && zb.hasLos && dist > 4.2 && dist < 19 && zb.evadeCd <= 0 && zb.evadeT <= 0 && zb.lungeT <= 0) {
        if (aimDot > 0.958) {
          zb.flankSide = -zb.flankSide;
          zb.evadeT = 0.48; zb.evadeCd = 2.4 + Math.random() * 2.0;
          zb.evadeDir.set(-toP.z * zb.flankSide, 0, toP.x * zb.flankSide).normalize();
        }
      }

      // Predatory Lunge Burst when closing into striking distance
      if (zb.state === 'chase' && !zb.spec.legless && !zb.base.heavy && zb.type !== 'bloater' && zb.type !== 'spitter' && zb.type !== 'screamer' && zb.hasLos && dist > 2.2 && dist < 4.2 && Math.abs(dy) < 1.0 && zb.lungeCd <= 0 && zb.lungeT <= 0 && zb.howlT <= 0 && !P.dead) {
        zb.lungeT = 0.44; zb.lungeCd = 3.4 + Math.random() * 3.0;
        zb.lungeDir.copy(toP).normalize();
        if (Z.Audio && Z.Audio.groan && Math.random() < 0.65) Z.Audio.groan(zb.pos, 'runner', zb.seed);
      }

      // ---- FOUR-WAY ECOSYSTEM TARGET SCAN (Zombies also hunt closer Human Factions & Healthy Wildlife!)
      let altTgt = null, altD = Math.min(24, dist - 0.8);
      if (Z.NPCs && Z.NPCs.units) {
        for (const u of Z.NPCs.units) {
          if (!u.alive || (u.rescueTarget && !u.recruited)) continue;
          const du = Math.hypot(u.pos.x - zb.pos.x, u.pos.z - zb.pos.z);
          if (du < altD) { altD = du; altTgt = { kind: 'human', obj: u, pos: u.pos, dist: du }; }
        }
      }
      if (Z.POIs && Z.POIs.wildlife) {
        for (const a of Z.POIs.wildlife) {
          if (!a.alive || a.infected || a.turningT > 0) continue;
          const da = Math.hypot(a.pos.x - zb.pos.x, a.pos.z - zb.pos.z);
          if (da < Math.min(16, altD)) { altD = da; altTgt = { kind: 'wildlife', obj: a, pos: a.pos, dist: da }; }
        }
      }
      if (altTgt && zb.state !== 'chase') {
        zb.state = 'chase'; zb.alertLevel = 2; zb.alertState = 'HUNTING'; zb.memoryT = 10;
      }

      // ---- STEERING (Flow Field + Utility Intent + Target Prediction + Flanking Curves + Pack Staging)
      steer.set(0, 0, 0);
      const terrain = W.heightAt(zb.pos.x, zb.pos.z), upstairs = zb.pos.y - terrain > 1.5;

      if (zb.howlT > 0 || zb.spitT > 0 || zb.hurlT > 0) {
        speed *= 0.10;
        steer.copy(toP).normalize();
      } else if (altTgt) {
        // Systemic 4-Way Attack: chase closer Human Faction member or Healthy Wildlife!
        steer.set(altTgt.pos.x - zb.pos.x, 0, altTgt.pos.z - zb.pos.z);
        if (steer.lengthSq() > 0.01) steer.normalize();
        const reachAlt = zb.base.reach + 0.45;
        if (altTgt.dist < reachAlt && zb.atkCd <= 0) {
          zb.attackT = 0.55; zb.atkCd = 1.05 + Math.random() * 0.4;
          if (altTgt.kind === 'human' && Z.NPCs && Z.NPCs.damageUnit) {
            Z.NPCs.damageUnit(altTgt.obj, zb.base.dmg * 0.72, steer.clone(), { G: game, srcFaction: 'zombies' });
          } else if (altTgt.kind === 'wildlife' && Z.POIs && Z.POIs.damageTarget) {
            Z.POIs.damageTarget({ kind: 'wildlife', target: altTgt.obj, point: altTgt.pos.clone() }, zb.base.dmg * 1.15, steer.clone(), game, 'zombies');
          }
        }
      } else if (zb.lungeT > 0) {
        speed *= 1.92;
        steer.copy(zb.lungeDir);
      } else if (zb.evadeT > 0) {
        speed *= 1.40;
        steer.copy(zb.evadeDir).addScaledVector(tmp2.copy(toP).normalize(), 0.45).normalize();
      } else if (zb.state === 'wander') {
        steer.set(Math.cos(zb.wanderDir), 0, Math.sin(zb.wanderDir));
        speed *= 0.42;
      } else if (zb.state === 'investigate') {
        const dxI = zb.investPos.x - zb.pos.x, dzI = zb.investPos.z - zb.pos.z, dI = Math.hypot(dxI, dzI);
        if (dI < 1.6) { zb.state = 'search'; zb.alertState = 'SEARCHING'; zb.searchT = 5.2 + Math.random() * 3; }
        else { steer.set(dxI / dI, 0, dzI / dI); speed *= 0.72; }
      } else if (zb.state === 'search') {
        speed *= 0.24;
        zb.wanderT -= dt;
        if (zb.wanderT <= 0) { zb.wanderT = 1.4 + Math.random() * 1.4; zb.wanderDir += (Math.random() - 0.5) * 2.8; }
        steer.set(Math.cos(zb.wanderDir), 0, Math.sin(zb.wanderDir));
      } else if (zb.intent === 'siege_weak' && zb.weakTarget && zb.weakTarget.hp > 0) {
        steer.set(zb.weakTarget.x - zb.pos.x, 0, zb.weakTarget.z - zb.pos.z);
        if (steer.lengthSq() > 0.04) steer.normalize();
      } else if (zb.type === 'screamer' && zb.hasLos && dist < 13) {
        // Screamer retreats & circles wide after shrieking so it stays alive calling more infected!
        const perpX = -toP.z / Math.max(0.1, dist) * zb.flankSide, perpZ = toP.x / Math.max(0.1, dist) * zb.flankSide;
        steer.set(perpX * 0.65 - (toP.x / Math.max(0.1, dist)) * 0.75, 0, perpZ * 0.65 - (toP.z / Math.max(0.1, dist)) * 0.75).normalize();
        speed *= 1.1;
      } else if (zb.type === 'spitter' && zb.hasLos && dist < 13 && dist > 4.5) {
        // Spitter holds artillery range (13..24m) and strafes sideways
        const perpX = -toP.z / dist * zb.flankSide, perpZ = toP.x / dist * zb.flankSide;
        steer.set(perpX * 0.88 - (toP.x / dist) * 0.35, 0, perpZ * 0.88 - (toP.z / dist) * 0.35).normalize();
        speed *= 0.72;
      } else if (zb.intent === 'pack_stage' && dist > 6.5) {
        // Pack staging: circle laterally along base perimeter waiting for 2+ nearby infected before rushing together!
        const perpX = -toP.z / dist * zb.flankSide, perpZ = toP.x / dist * zb.flankSide;
        steer.set(perpX * 0.92 + (toP.x / dist) * 0.22, 0, perpZ * 0.92 + (toP.z / dist) * 0.22).normalize();
        speed *= 0.65;
      } else if (dist < 2.4 && Math.abs(dy) < 1.2) {
        steer.copy(toP).normalize();
      } else {
        // Chase steering: Flow Field + Velocity-Predicted Cover Tracking + Blind-Spot Flanking Arcs
        let ok = false;
        const u = NAV.upperF;
        if (zb.hasLos || zb.memoryT > 4 || dist < 10) {
          if (upstairs && u.ok && Math.abs(zb.pos.y - u.y) < 1.2) ok = fieldDir(u, zb.pos.x, zb.pos.z, steer);
          else if (!upstairs) ok = fieldDir(NAV.ground, zb.pos.x, zb.pos.z, steer);
          else {
            const b = W.buildingAt(zb.pos.x, zb.pos.z);
            if (b) {
              const up = dy > 0.8;
              const st = b.stairs.find(s2 => up ? Math.abs(s2.y0 - zb.pos.y) < 1.2 : Math.abs(s2.y1 - zb.pos.y) < 1.2);
              if (st) { const tgt = up ? st.bottom : st.top; steer.set(tgt[0] - zb.pos.x, 0, tgt[1] - zb.pos.z); if (steer.lengthSq() < 1.5) steer.set(st.top[0] - st.bottom[0], 0, st.top[1] - st.bottom[1]).multiplyScalar(up ? 1 : -1); steer.normalize(); ok = true; }
            }
          }
        } else {
          // Lost LOS around cover: track toward velocity-predicted intercept point!
          const leadT = clamp(zb.lostLosT, 0, 2.0);
          const px = zb.lastSeen.x + zb.lastTargetVel.x * leadT;
          const pz = zb.lastSeen.z + zb.lastTargetVel.z * leadT;
          steer.set(px - zb.pos.x, 0, pz - zb.pos.z);
          if (steer.lengthSq() > 1.2) { steer.normalize(); ok = true; }
        }
        zb.navOk = ok;
        if (!ok) steer.copy(toP).normalize();
        if (dist < 6 && Math.abs(dy) < 1.0) steer.lerp(tmp2.copy(toP).normalize(), 0.5).normalize();

        // Utility AI Flanking Curve: circle around buildings/windows into player's blind spot!
        if ((zb.intent === 'flank' || zb.role === 'flanker') && dist > 4.6 && dist < 24 && Math.abs(dy) < 2.2) {
          zb.flankShiftT -= dt;
          if (zb.flankShiftT <= 0) { zb.flankShiftT = 4.2 + Math.random() * 4; if (Math.random() < 0.35) zb.flankSide = -zb.flankSide; }
          const perpX = -toP.z / dist * zb.flankSide, perpZ = toP.x / dist * zb.flankSide;
          const curve = clamp((dist - 4.6) / 9.5, 0.30, 0.78);
          steer.x += perpX * curve; steer.z += perpZ * curve;
          steer.normalize();
        }
      }

      // Oncoming Vehicle Dodge
      if (activeVeh && Math.abs(activeVeh.speed) > 6.5 && dist < 14 && !zb.spec.legless) {
        const vc = Math.cos(activeVeh.yaw), vs = Math.sin(activeVeh.yaw);
        const relX = zb.pos.x - activeVeh.pos.x, relZ = zb.pos.z - activeVeh.pos.z;
        const ahead = relX * vc - relZ * vs, side = relX * vs + relZ * vc;
        if (ahead > 1.5 && ahead < 13 && Math.abs(side) < 2.2) {
          const dodgeSign = side >= 0 ? 1 : -1;
          steer.x += vs * dodgeSign * 2.4; steer.z += vc * dodgeSign * 2.4;
          speed *= 1.35;
        }
      }

      // Detour when stuck
      if (zb.detour > 0) { zb.detour -= dt; steer.set(steer.x * Math.cos(1.2 * zb.detourDir) - steer.z * Math.sin(1.2 * zb.detourDir), 0, steer.x * Math.sin(1.2 * zb.detourDir) + steer.z * Math.cos(1.2 * zb.detourDir)); }

      // Pack Spread & Separation (prevents single-file conga-lining into player line of fire!)
      const gx = Math.floor(zb.pos.x / 2), gz = Math.floor(zb.pos.z / 2);
      const sepRad = zb.state === 'chase' && dist > 3.5 ? 1.18 : 0.82;
      const sepR2 = sepRad * sepRad;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const a = sepGrid.get((gx + i) * 7919 + gz + j); if (!a) continue;
        for (const o of a) {
          if (o === zb) continue;
          const ddx = zb.pos.x - o.pos.x, ddz = zb.pos.z - o.pos.z, d2 = ddx * ddx + ddz * ddz;
          if (d2 < sepR2 && d2 > 1e-6) { const k = (sepRad - Math.sqrt(d2)) * 2.25; steer.x += ddx * k; steer.z += ddz * k; }
        }
      }

      // Deterministic pause-safe pending melee impact (replaces setTimeout closures!)
      if (zb.pendingAtk) {
        zb.pendingAtk.t -= dt;
        if (zb.pendingAtk.t <= 0) {
          const pa = zb.pendingAtk; zb.pendingAtk = null;
          if (pa.kind === 'player' && !P.dead && Math.hypot(P.pos.x - zb.pos.x, P.pos.z - zb.pos.z) < pa.reach + 0.42 && !(Z.Vehicles && Z.Vehicles.active)) {
            game && game.hurtPlayer && game.hurtPlayer(pa.dmg, zb.pos);
          } else if (pa.kind === 'veh' && pa.veh && pa.veh.alive && Math.hypot(pa.veh.pos.x - zb.pos.x, pa.veh.pos.z - zb.pos.z) < 3.4) {
            Z.Vehicles.damage(pa.veh, pa.dmg);
            Z.Audio && Z.Audio.impact && Z.Audio.impact(pa.veh.pos, 'metal');
            if (game && game.shake) game.shake(0.14);
          } else if (pa.kind === 'struct' && pa.st && pa.st.hp > 0 && game && game.hurtStruct) {
            game.hurtStruct(pa.st, pa.dmg, zb);
          } else if (pa.kind === 'wall' && pa.wd && pa.wd.alive && Z.Destruct) {
            Z.Destruct.damage(pa.wd, pa.dmg, pa.pt, pa.dir, { player: false });
          }
        }
      }

      // ---- MELEE, VEHICLE SWARM, STRUCTURAL WEAK-POINT SIEGE & DESTRUCTIBLE BREACHING
      const reach = zb.base.reach;
      if (zb.state === 'chase' && dist < reach && Math.abs(dy) < 1.1 && zb.atkCd <= 0 && !P.dead && !activeVeh) {
        zb.attackT = 0.55; zb.atkCd = 1.05 + Math.random() * 0.45;
        zb.pendingAtk = { t: 0.25, kind: 'player', reach, dmg: zb.base.dmg * ((game && game.zombieDmgMul) || 1) };
      }
      if (zb.state === 'chase' && activeVeh && Math.abs(activeVeh.speed) < 5.5 && dist < 2.9 && zb.atkCd <= 0) {
        zb.attackT = 0.55; zb.atkCd = 1.1 + Math.random() * 0.4;
        zb.pendingAtk = { t: 0.25, kind: 'veh', veh: activeVeh, dmg: zb.base.dmg * 0.9 };
      }
      // Demolisher C4 Countdown
      if (zb.type === 'demolisher' && zb.fuseT > 0) {
        zb.fuseT -= dt;
        const beepPulse = Math.sin(t * 28) > 0 ? 1.8 : 0.2;
        zb.mats[0].emissive.setRGB(beepPulse, 0.1, 0.05);
        if (zb.fuseT <= 0) {
          const bp = zb.pos.clone(); bp.y += 1.0;
          ZM.remove(zb, idx);
          Z.Physics && Z.Physics.explode && Z.Physics.explode(bp, 6.2, 420, { src: 'demolisher', fire: true });
          continue;
        }
      }
      // Player Fortification Siege (targets Utility AI's chosen weak point first, Climbers scale walls with 4-limb IK!)
      if (zb.state === 'chase' && zb.atkCd <= 0 && game && game.structNear && !(dist < reach && Math.abs(dy) < 1.1)) {
        const st = (zb.weakTarget && zb.weakTarget.hp > 0 && Math.hypot(zb.weakTarget.x - zb.pos.x, zb.weakTarget.z - zb.pos.z) < 2.1) ? zb.weakTarget : game.structNear(zb);
        if (st && (zb.type === 'climber' || zb.type === 'stalker')) {
          zb.climbing = true;
          zb.pos.y = Math.min(st.y + st.def.h + 0.1, zb.pos.y + dt * 6.5);
          zb.vel.y = 0; zb.vy = 0;
        } else if (st && zb.type === 'demolisher' && !zb.fuseT) {
          zb.fuseT = 2.4;
          Z.Audio && Z.Audio.alarm && Z.Audio.alarm();
          game.msg && game.msg('WARNING: Demolisher C4 armed at your walls — shoot its HEAD to stop it!');
        } else if (st && (zb.intent === 'siege_weak' || zb.role === 'breacher' || !zb.navOk || zb.detour > 0 || zb.stuckT > 0.7)) {
          zb.attackT = 0.55; zb.atkCd = 0.95 + Math.random() * 0.45; zb.yaw = Math.atan2(st.x - zb.pos.x, st.z - zb.pos.z);
          const breachMul = zb.base.heavy ? 2.8 : zb.role === 'breacher' ? 2.1 : 1.5;
          zb.pendingAtk = { t: 0.25, kind: 'struct', st, dmg: zb.base.dmg * breachMul * ((game && game.zombieDmgMul) || 1) };
        }
      }
      // Destructible World Walls / Doors / Windows Breaching
      if (zb.state === 'chase' && zb.wallBashCd <= 0 && zb.atkCd <= 0 && Z.Destruct && (zb.role === 'breacher' || zb.stuckT > 0.82) && dist > 2.2) {
        zb.wallBashCd = 0.75;
        zEye.set(zb.pos.x, zb.pos.y + 1.0, zb.pos.z);
        rayDir.set(Math.sin(zb.yaw), 0, Math.cos(zb.yaw));
        const wh = W.ray(zEye, rayDir, 1.55);
        if (wh && wh.col && wh.col.destruct && wh.col.destruct.alive && (wh.col.destruct.kind === 'wallWood' || wh.col.destruct.kind === 'wallInterior' || wh.col.destruct.kind === 'furniture' || wh.col.destruct.kind === 'crate' || zb.base.heavy)) {
          zb.attackT = 0.55; zb.atkCd = 1.0;
          const wd = wh.col.destruct;
          const bDmg = zb.base.dmg * (zb.type === 'boss' || zb.type === 'apex' ? 4.5 : zb.base.heavy ? 3.2 : 1.4);
          zb.pendingAtk = { t: 0.25, kind: 'wall', wd, dmg: bDmg, pt: zEye.clone().addScaledVector(rayDir, 1.0), dir: rayDir.clone() };
        }
      }

      // Movement integration + sub-stepped collision + terrain slope/obstacle stumble check
      const moving = zb.attackT > 0 ? 0.15 : zb.stumbleT > 0 ? 0.55 : 1;
      if (steer.lengthSq() > 1e-6) steer.normalize();
      const v = speed * moving * (1 - zb.stagger * 0.8);
      zb.vel.x = damp(zb.vel.x, steer.x * v, 8, dt); zb.vel.z = damp(zb.vel.z, steer.z * v, 8, dt);
      const zRad = zb.base.heavy ? 0.5 : 0.32;
      const zmx = zb.vel.x * dt, zmz = zb.vel.z * dt, zmd = Math.hypot(zmx, zmz);
      const zSub = zmd > 0.18 ? Math.min(4, Math.ceil(zmd / 0.16)) : 1;
      for (let ks = 0; ks < zSub; ks++) {
        zb.pos.x += zmx / zSub; zb.pos.z += zmz / zSub;
        W.pushOut(zb.pos, zRad, zb.pos.y, 1.6);
      }
      if (!zb.climbing) {
        const gy = W.groundAt(zb.pos.x, zb.pos.z, zb.pos.y);
        if (gy < zb.pos.y - 0.05) { zb.vy = (zb.vy || 0) - 20 * dt; zb.pos.y = Math.max(gy, zb.pos.y + zb.vy * dt); }
        else { zb.vy = 0; zb.pos.y = damp(zb.pos.y, gy, 18, dt); }
      }

      // Layer 1: Staggered Terrain-Conforming Foot IK (every ~65ms with smooth damping) + Momentum Stumble!
      zb.ikT = (zb.ikT || 0) - dt;
      if (dist < 42 && !zb.spec.legless && zb.ikT <= 0) {
        zb.ikT = 0.065;
        sampleFootIK(zb, W, 0.065);
        const curSpd = Math.hypot(zb.vel.x, zb.vel.z);
        const turnRate = Math.abs(angDiff(zb.prevYaw || zb.yaw, zb.yaw)) / Math.max(0.01, dt);
        if (zb.stumbleT <= 0 && !zb.base.heavy && ((zb.ik.stepObstacle > 0.25 && curSpd > 2.3) || (turnRate > 4.2 && curSpd > 3.1 && Math.random() < 0.25))) {
          zb.stumbleT = 0.55;
        }
      }
      zb.prevYaw = zb.yaw;

      // Stuck detection & smooth detour escape
      zb.stuckT += dt;
      if (zb.stuckT > 1.0) {
        const moved = Math.hypot(zb.pos.x - zb.lastPos.x, zb.pos.z - zb.lastPos.z);
        if (moved < 0.35 && (zb.state === 'chase' || zb.state === 'investigate') && dist > 2) { zb.detour = 1.25; zb.detourDir = Math.random() < 0.5 ? -1 : 1; }
        zb.lastPos.copy(zb.pos); zb.stuckT = 0;
      }

      // Torso facing + independent cinematic head-tracking bone!
      const faceX = (zb.state === 'chase' && dist < 3.5) || zb.howlT > 0 || zb.spitT > 0 || zb.hurlT > 0 ? toP.x : zb.vel.x;
      const faceZ = (zb.state === 'chase' && dist < 3.5) || zb.howlT > 0 || zb.spitT > 0 || zb.hurlT > 0 ? toP.z : zb.vel.z;
      if (faceX * faceX + faceZ * faceZ > 1e-4) zb.yaw += angDiff(zb.yaw, Math.atan2(faceX, faceZ)) * Math.min(1, dt * 6.5);
      let wantHeadYaw = 0;
      if (zb.hasLos || zb.state === 'chase') wantHeadYaw = clamp(angDiff(zb.yaw, Math.atan2(toP.x, toP.z)), -1.05, 1.05);
      else if (zb.lookT > 0) wantHeadYaw = clamp(angDiff(zb.yaw, Math.atan2(zb.lookAtPos.x - zb.pos.x, zb.lookAtPos.z - zb.pos.z)), -1.05, 1.05);
      zb.headYaw = damp(zb.headYaw || 0, wantHeadYaw, 8, dt);

      zb.mesh.position.copy(zb.pos);
      zb.mesh.rotation.set(0, zb.yaw, 0);
      const spd = Math.hypot(zb.vel.x, zb.vel.z) / Math.max(0.5, zb.speed);
      if (dist < 68) animate(zb, dt, spd, t);

      // Ambient Groans & Breathing
      zb.groanT -= dt;
      if (zb.groanT <= 0) { zb.groanT = (zb.state === 'chase' ? 2.6 : 4.8) + Math.random() * 6.5; if (dist < 30 && Z.Audio && zb.type !== 'stalker') Z.Audio.groan(zb.pos, zb.type, zb.seed); }
    }

    // ---- LAYER 4: UPDATE SPITTER CORROSIVE BILE & JUGGERNAUT RUBBLE PROJECTILES
    for (let i = ZM.projectiles.length - 1; i >= 0; i--) {
      const pr = ZM.projectiles[i];
      pr.life -= dt;
      pr.vel.y -= 14.5 * dt;
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);
      pr.mesh.rotation.x += pr.rot.x * dt; pr.mesh.rotation.y += pr.rot.y * dt;
      const gy = W.groundAt(pr.pos.x, pr.pos.z, pr.pos.y + 0.6);
      const hitP = Math.hypot(pr.pos.x - P.pos.x, pr.pos.z - P.pos.z) < 0.85 && Math.abs(pr.pos.y - (P.pos.y + 0.9)) < 1.0;
      const hitG = pr.pos.y <= gy + 0.1;
      if (hitP || hitG || pr.life <= 0) {
        if (pr.kind === 'bile') {
          Z.Audio && Z.Audio.bileSplash && Z.Audio.bileSplash(pr.pos);
          spawnAcidPool(tmp.set(pr.pos.x, gy, pr.pos.z), 2.3);
          if (hitP && game && game.hurtPlayer) game.hurtPlayer(pr.dmg, pr.pos, 'acid');
        } else {
          // Hurled concrete rubble impact: shatter debris, damage nearby fortifications & cover!
          Z.Audio && Z.Audio.impact && Z.Audio.impact(pr.pos, 'stone');
          Z.FX && Z.FX.dirtBurst && Z.FX.dirtBurst(pr.pos, 1.4);
          if (Math.hypot(pr.pos.x - P.pos.x, pr.pos.z - P.pos.z) < 2.2 && game && game.hurtPlayer) {
            game.hurtPlayer(pr.dmg, pr.pos, 'blast');
            game.shake && game.shake(0.35);
          }
          if (Z.Base && Z.Base.list && game && game.hurtStruct) {
            for (const s of Z.Base.list) if (s.hp > 0 && Math.hypot(s.x - pr.pos.x, s.z - pr.pos.z) < 2.6) game.hurtStruct(s, 75, pr.src);
          }
        }
        ZM.scene.remove(pr.mesh); pr.mesh.geometry.dispose();
        ZM.projectiles.splice(i, 1);
      }
    }

    // ---- UPDATE CORROSIVE ACID POOLS (flush players from cover & corrode wooden defenses!)
    for (let i = ZM.acidPools.length - 1; i >= 0; i--) {
      const ap = ZM.acidPools[i];
      ap.life -= dt; ap.tick -= dt;
      const sc = clamp(ap.life / 1.5, 0.1, 1);
      ap.mesh.scale.set(sc, 1, sc);
      if (ap.tick <= 0) {
        ap.tick = 0.45;
        if (Math.hypot(P.pos.x - ap.pos.x, P.pos.z - ap.pos.z) < ap.r && Math.abs(P.pos.y - ap.pos.y) < 1.2 && !(Z.Vehicles && Z.Vehicles.active)) {
          game && game.hurtPlayer && game.hurtPlayer(6, ap.pos, 'acid');
        }
        if (Z.Base && Z.Base.list && game && game.hurtStruct) {
          for (const s of Z.Base.list) if (s.hp > 0 && (s.tier || 0) <= 1 && Math.hypot(s.x - ap.pos.x, s.z - ap.pos.z) < ap.r + 0.6) game.hurtStruct(s, 14, null);
        }
      }
      if (ap.life <= 0) { ZM.scene.remove(ap.mesh); ap.mesh.geometry.dispose(); ZM.acidPools.splice(i, 1); }
    }

    ZM.updateRagdolls(dt);
    // Update detached flying 3D gibs (heads/limbs arcing with gravity & blood trails!)
    if (ZM.gibs && ZM.gibs.length) {
      for (let i = ZM.gibs.length - 1; i >= 0; i--) {
        const gb = ZM.gibs[i]; gb.t += dt;
        gb.v.y -= 15.5 * dt;
        gb.m.position.addScaledVector(gb.v, dt);
        gb.m.rotation.x += gb.r.x * dt; gb.m.rotation.y += gb.r.y * dt; gb.m.rotation.z += gb.r.z * dt;
        const gy = W.groundAt(gb.m.position.x, gb.m.position.z, gb.m.position.y + 0.5) + 0.08;
        if (gb.m.position.y < gy && gb.v.y < 0) {
          gb.m.position.y = gy; gb.v.y = Math.abs(gb.v.y) * 0.28; gb.v.x *= 0.48; gb.v.z *= 0.48; gb.r.multiplyScalar(0.45);
          if (!gb.bounced) { gb.bounced = true; Z.FX && Z.FX.bloodPool && Z.FX.bloodPool(gb.m.position); Z.Audio && Z.Audio.thud && Z.Audio.thud(gb.m.position, 0.3); }
        }
        if (gb.t > 24) { ZM.scene.remove(gb.m); gb.m.geometry.dispose(); gb.m.material.dispose(); ZM.gibs.splice(i, 1); }
      }
    }
  };

  ZM.remove = (zb, idx) => {
    ZM.scene.remove(zb.mesh);
    if (!zb.mesh.userData.sharedGeo) zb.mesh.geometry.dispose();
    if (zb.mesh.skeleton) zb.mesh.skeleton.dispose();
    zb.mats.forEach(m => m.dispose());
    zb.alive = false; zb.pendingAtk = null;
    const i = idx != null ? idx : ZM.list.indexOf(zb); if (i >= 0) ZM.list.splice(i, 1);
  };
  ZM.clear = () => {
    for (const zb of ZM.list.slice()) ZM.remove(zb);
    for (const c of ZM.corpses.slice()) disposeCorpse(c); ZM.corpses.length = 0;
    for (const gb of ZM.gibs) { ZM.scene.remove(gb.m); gb.m.geometry.dispose(); gb.m.material.dispose(); } ZM.gibs.length = 0;
    for (const pr of ZM.projectiles) { ZM.scene.remove(pr.mesh); pr.mesh.geometry.dispose(); } ZM.projectiles.length = 0;
    for (const ap of ZM.acidPools) { ZM.scene.remove(ap.mesh); ap.mesh.geometry.dispose(); } ZM.acidPools.length = 0;
    _pVelInit = false;
  };

  // ---------------------------------------------------------------- hit tests (capsules + Juggernaut/Apex destructible weak points!)
  const CAPS = [
    ['head', B.head, null, 0.13, 'head'], ['torso', B.root, B.neck, 0.2, 'torso'],
    ['lUA', B.lUA, B.lFA, 0.07, 'arm'], ['lFA', B.lFA, B.lH, 0.06, 'arm'], ['rUA', B.rUA, B.rFA, 0.07, 'arm'], ['rFA', B.rFA, B.rH, 0.06, 'arm'],
    ['lTh', B.lTh, B.lSh, 0.09, 'leg'], ['lSh', B.lSh, B.lF, 0.07, 'leg'], ['rTh', B.rTh, B.rSh, 0.09, 'leg'], ['rSh', B.rSh, B.rF, 0.07, 'leg'],
  ];
  const pa = new Z.M.Vector3(), pb = new Z.M.Vector3();
  function raySegDist(o, d, a, b, out) {
    // closest distance between ray o+t d and segment ab; returns [dist, t]
    const u = d, v = _v2.subVectors(b, a), w = _v3.subVectors(o, a);
    const A = 1, Bv = u.dot(v), C = v.dot(v), D = u.dot(w), Ev = v.dot(w), den = A * C - Bv * Bv;
    let sc, tc;
    if (den < 1e-8) { sc = 0; tc = Ev / C; } else { sc = (Bv * Ev - C * D) / den; tc = (A * Ev - Bv * D) / den; }
    tc = clamp(tc, 0, 1); sc = Math.max(0, (tc * Bv - D) / A);
    out.copy(o).addScaledVector(u, sc);
    const cp = _v.copy(a).addScaledVector(v, tc);
    return [out.distanceTo(cp), sc];
  }
  const hitP = new Z.M.Vector3();
  ZM.rayHit = (o, d, maxD, ignore) => {
    let best = null;
    for (const zb of ZM.list) {
      if (!zb.alive || zb.rise > 0.6 || (ignore && ignore.has(zb))) continue;
      // quick bounding sphere test
      const cx = zb.pos.x - o.x, cy = zb.pos.y + zb.dims.H * 0.5 - o.y, cz = zb.pos.z - o.z;
      const tc = cx * d.x + cy * d.y + cz * d.z; if (tc < 0 || tc > maxD + 2) continue;
      const perp2 = cx * cx + cy * cy + cz * cz - tc * tc; const rr = zb.dims.H * 0.72; if (perp2 > rr * rr) continue;
      zb.mesh.updateMatrixWorld(true);
      // Check destructible Juggernaut / Apex weak-point nodules first with exact sphere-surface hit distance!
      if (zb.weakpoints) {
        for (const wp of zb.weakpoints) {
          if (wp.broken) continue;
          zb.bones[wp.bone].getWorldPosition(pa);
          pa.x += wp.off[0]; pa.y += wp.off[1]; pa.z += wp.off[2];
          const wx = pa.x - o.x, wy = pa.y - o.y, wz = pa.z - o.z;
          const wt = wx * d.x + wy * d.y + wz * d.z;
          if (wt > -wp.rad && wt < maxD + wp.rad) {
            const wd2 = wx * wx + wy * wy + wz * wz - wt * wt;
            if (wd2 < wp.rad * wp.rad) {
              const hitT = Math.max(0.01, wt - Math.sqrt(Math.max(0, wp.rad * wp.rad - wd2)));
              if (hitT < maxD && (!best || hitT < best.t)) {
                best = { zb, t: hitT, region: 'weakpoint', part: wp.id, wp, point: o.clone().addScaledVector(d, hitT) };
              }
            }
          }
        }
      }
      for (const [name, b0, b1, rad0, region] of CAPS) {
        if (name === 'head' && zb.removed.head) continue;
        const rad = rad0 * (zb.base.heavy ? 1.45 : 1) * (name === 'torso' ? zb.spec.bulk * (zb.spec.belly > 1.3 ? 1.3 : 1) : 1);
        zb.bones[b0].getWorldPosition(pa);
        if (b1 != null) zb.bones[b1].getWorldPosition(pb); else { pb.copy(pa).add(_v.set(0, 0.16 * zb.dims.hs, 0)); pa.y += 0.03; }
        if (name === 'lUA' && zb.spec.missingL === 'arm' || name === 'rUA' && zb.spec.missingR === 'arm') continue;
        const [dd, t] = raySegDist(o, d, pa, pb, hitP);
        if (dd < rad && t < maxD && (!best || t < best.t)) best = { zb, t, region, part: name, point: hitP.clone() };
      }
    }
    return best;
  };

  // ---------------------------------------------------------------- dismemberment, detached flying 3D gibs and death
  ZM.gibs = [];
  function spawnGib(pos, part, zb) {
    if (!ZM.scene) return;
    const isHead = part === 'head';
    const geo = isHead ? Z.Geo.sphere(0.115 * (zb.dims ? zb.dims.hs : 1), 10, 8) : Z.Geo.cylinder(0.042, 0.052, 0.34, 8);
    const mat = new THREE.MeshStandardMaterial({ color: isHead ? 0x55604e : 0x4b322c, roughness: 0.78 });
    const m = new Z.S.Mesh(geo, mat);
    m.position.copy(pos); m.castShadow = true;
    ZM.scene.add(m);
    const vel = new Z.M.Vector3((Math.random() - 0.5) * 4.2, 2.8 + Math.random() * 2.6, (Math.random() - 0.5) * 4.2);
    ZM.gibs.push({ m, v: vel, r: new Z.M.Vector3(6 + Math.random() * 8, 5 + Math.random() * 7, 4 + Math.random() * 6), t: 0, bounced: false });
    while (ZM.gibs.length > 24) { const old = ZM.gibs.shift(); ZM.scene.remove(old.m); old.m.geometry.dispose(); old.m.material.dispose(); }
  }
  ZM.sever = (zb, part) => {
    const s = zb.spec, b = zb.bones;
    let severed = null, boneIdx = -1;
    if (part === 'head' && !zb.removed.head) { zb.removed.head = true; b[B.head].scale.setScalar(0.001); severed = 'head'; boneIdx = B.head; }
    else if ((part === 'lFA' || part === 'lUA') && !s.missingL) { s.missingL = part === 'lUA' ? 'arm' : 'fore'; boneIdx = part === 'lUA' ? B.lUA : B.lFA; b[boneIdx].scale.setScalar(0.001); severed = part; }
    else if ((part === 'rFA' || part === 'rUA') && !s.missingR) { s.missingR = part === 'rUA' ? 'arm' : 'fore'; boneIdx = part === 'rUA' ? B.rUA : B.rFA; b[boneIdx].scale.setScalar(0.001); severed = part; }
    else if ((part === 'lSh' || part === 'rSh') && !s.legless && zb.type !== 'boss') { boneIdx = part === 'lSh' ? B.lSh : B.rSh; b[boneIdx].scale.setScalar(0.001); s.legless = true; zb.type = 'crawler'; zb.speed *= 0.45; severed = part; }
    if (severed && boneIdx >= 0) {
      const gp = new Z.M.Vector3();
      zb.mesh.updateMatrixWorld(true);
      b[boneIdx].getWorldPosition(gp);
      spawnGib(gp, severed, zb);
    }
    return severed;
  };

  // ---------------------------------------------------------------- verlet ragdolls
  // particle indices: 0 pelvis, 1 chest, 2 head, 3 lShoulder, 4 lElbow, 5 lHand, 6 rShoulder, 7 rElbow, 8 rHand, 9 lHip, 10 lKnee, 11 lFoot, 12 rHip, 13 rKnee, 14 rFoot
  const RP = [B.root, B.neck, B.head, B.lUA, B.lFA, B.lH, B.rUA, B.rFA, B.rH, B.lTh, B.lSh, B.lF, B.rTh, B.rSh, B.rF];
  const RC = [[0, 1], [1, 2], [1, 3], [1, 6], [3, 6], [0, 9], [0, 12], [9, 12], [3, 9], [6, 12], [3, 12], [6, 9], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14], [0, 3], [0, 6], [2, 3], [2, 6]];
  ZM.kill = (zb, impulse, hitPoint) => {
    zb.alive = false;
    const i = ZM.list.indexOf(zb); if (i >= 0) ZM.list.splice(i, 1);
    zb.mesh.updateMatrixWorld(true);
    const pts = RP.map(bi => { const p = new Z.M.Vector3(); zb.bones[bi].getWorldPosition(p); return { p, o: p.clone(), m: 1 }; });
    pts[2].p.add(_v.set(0, 0.1 * zb.dims.hs, 0)); pts[2].o.copy(pts[2].p);
    // feet/hands use the end of their bone
    const cons = RC.map(([a, b]) => [a, b, pts[a].p.distanceTo(pts[b].p)]);
    // initial velocity from the impulse, stronger near the hit
    for (const q of pts) {
      const near = hitPoint ? 1 / (1 + q.p.distanceTo(hitPoint) * 3) : 0.5;
      q.o.addScaledVector(impulse, -(0.35 + near * 0.9) / 60);
      q.o.addScaledVector(zb.vel, -1 / 60);
    }
    const rd = { zb, pts, cons, t: 0, sleep: 0, mesh: zb.mesh, bones: zb.bones, rest: zb.rest, fade: 0 };
    ZM.corpses.push(rd);
    while (ZM.corpses.length > (Z.quality ? Z.quality.corpses : 18)) disposeCorpse(ZM.corpses[0]);
    return rd;
  };
  function disposeCorpse(c) {
    ZM.scene.remove(c.mesh); if (!c.mesh.userData.sharedGeo) c.mesh.geometry.dispose(); c.zb.mats.forEach(m => m.dispose()); if (c.mesh.skeleton) c.mesh.skeleton.dispose();
    const i = ZM.corpses.indexOf(c); if (i >= 0) ZM.corpses.splice(i, 1);
  }
  ZM.explodeCorpse = (rd, impulse) => { for (const q of rd.pts) { q.o.addScaledVector(impulse, -1 / 60 * (0.6 + Math.random())); } rd.sleep = 0; };
  const up = new Z.M.Vector3(0, 1, 0), dn = new Z.M.Vector3(0, -1, 0);
  const qW = new Z.M.Quaternion(), qP = new Z.M.Quaternion(), mBasis = new Z.M.Matrix4();
  const xA = new Z.M.Vector3(), yA = new Z.M.Vector3(), zA = new Z.M.Vector3();
  function setBoneWorld(bone, yDir, fwdHint) {
    // build a world rotation whose local +Y points along yDir, with local +Z close to fwdHint
    yA.copy(yDir).normalize();
    zA.copy(fwdHint).addScaledVector(yA, -fwdHint.dot(yA)); if (zA.lengthSq() < 1e-6) zA.set(0, 0, 1).addScaledVector(yA, -yA.z); zA.normalize();
    xA.crossVectors(yA, zA).normalize();
    mBasis.makeBasis(xA, yA, zA); qW.setFromRotationMatrix(mBasis);
    bone.parent.getWorldQuaternion(qP); bone.quaternion.copy(qP.invert().multiply(qW));
    bone.updateMatrixWorld(true);
  }
  ZM.updateRagdolls = (dt) => {
    const W = Z.World, g = -16 * dt * dt;
    const sdt = Math.min(dt, 1 / 30);
    for (let ci = ZM.corpses.length - 1; ci >= 0; ci--) {
      const rd = ZM.corpses[ci];
      rd.t += dt;
      if (rd.t > 40) { rd.fade += dt * 0.25; rd.mesh.position.y -= dt * 0.15; if (rd.fade > 1) { disposeCorpse(rd); continue; } }
      if (rd.sleep > 1.2) continue;
      let motion = 0;
      for (const q of rd.pts) {
        const vx = (q.p.x - q.o.x) * 0.972, vy = (q.p.y - q.o.y) * 0.978, vz = (q.p.z - q.o.z) * 0.972;
        q.o.copy(q.p); q.p.x += vx; q.p.y += vy + g * (sdt / dt) * (sdt / dt); q.p.z += vz;
        motion += vx * vx + vy * vy + vz * vz;
      }
      for (let it = 0; it < 7; it++) {
        for (const [a, b, L] of rd.cons) {
          const A = rd.pts[a].p, Bp = rd.pts[b].p, dx = Bp.x - A.x, dy = Bp.y - A.y, dz = Bp.z - A.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = (d - L) / d * 0.5;
          A.x += dx * k; A.y += dy * k; A.z += dz * k; Bp.x -= dx * k; Bp.y -= dy * k; Bp.z -= dz * k;
        }
        for (const q of rd.pts) {
          const gy = W.groundAt(q.p.x, q.p.z, q.p.y + 0.3) + 0.05;
          if (q.p.y < gy) {
            const impactV = q.o.y - q.p.y;
            q.p.y = gy;
            const fx = q.p.x - q.o.x, fz = q.p.z - q.o.z;
            q.o.x = q.p.x - fx * 0.42; q.o.z = q.p.z - fz * 0.42;
            if (impactV > 0.08 && !rd._thudded) { rd._thudded = true; Z.Audio && Z.Audio.thud && Z.Audio.thud(q.p, 0.55); }
          }
          W.pushOut(q.p, 0.08, q.p.y - 0.2, 0.4);
        }
      }
      if (motion < 1e-6) rd.sleep += dt; else rd.sleep = 0;
      // drive bones from particles
      const P = rd.pts, bones = rd.bones, mesh = rd.mesh;
      const pel = P[0].p, chest = P[1].p;
      const right = _v.subVectors(P[3].p, P[6].p).normalize(); // l shoulder - r shoulder (local +x is left)
      const spineDir = _v2.subVectors(chest, pel).normalize();
      const fwdV = new Z.M.Vector3().crossVectors(right, spineDir).normalize();
      mesh.position.set(0, 0, 0); mesh.rotation.set(0, 0, 0); mesh.updateMatrixWorld(true);
      bones[B.root].position.copy(pel);
      bones[B.root].quaternion.identity(); bones[B.root].updateMatrixWorld(true);
      setBoneWorld(bones[B.root], spineDir, fwdV);
      setBoneWorld(bones[B.spine], spineDir, fwdV);
      setBoneWorld(bones[B.chest], spineDir, fwdV);
      setBoneWorld(bones[B.neck], _v3.subVectors(P[2].p, chest), fwdV);
      bones[B.head].quaternion.identity(); bones[B.head].updateMatrixWorld(true);
      const limb = (bone, a, b) => { setBoneWorld(bones[bone], _v3.subVectors(P[a].p, P[b].p), fwdV); };
      limb(B.lUA, 3, 4); limb(B.lFA, 4, 5); limb(B.rUA, 6, 7); limb(B.rFA, 7, 8);
      limb(B.lTh, 9, 10); limb(B.lSh, 10, 11); limb(B.rTh, 12, 13); limb(B.rSh, 13, 14);
    }
  };
})();
