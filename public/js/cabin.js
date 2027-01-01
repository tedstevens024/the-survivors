// Inside the vehicles: the wheel, the clocks, the lever and pedals, radio, mirrors, door cards and what people left lying
// about. The shell, seats and bare dashboard come from carbody.js. Everything that never moves is one build of three
// materials for each model; only what turns, swings or lights up is a part of its own. It is put in when you come close.
// +X is forward, +Y up, +Z the right hand side; the driver sits on the left.
(() => {
  const Z = window.Z, CN = (Z.Cabin = {}), V = Z.M.Vector3, C3 = Z.M.Color, Q = Z.Geo, { clamp, damp } = Z;
  const DZ = -0.39; // where the wheel is, across the car
  CN.DZ = DZ;

  let mats = null;
  const M = () => mats || (mats = {
    matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
    satin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.30, metalness: 0.9 }),
    needle: new THREE.MeshBasicMaterial({ color: new C3(2.6, 0.42, 0.14), toneMapped: false }),
  });
  // a heap of small shapes, kept by what they are made of, then joined
  const heap = () => {
    const H = { matte: [], satin: [], metal: [] }, col = new C3();
    const add = (k, g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      g = g.index ? Z.World.norm(g) : g; if (rx || ry || rz) g.applyMatrix4(new Z.M.Matrix4().makeRotationFromEuler(new Z.M.Euler(rx, ry, rz))); g.translate(x, y, z);
      if (typeof c === 'number') col.setRGB(c, c, c); else col.setRGB(c[0], c[1], c[2]); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
      g.setAttribute('color', new Z.S.BufferAttribute(a, 3)); H[k].push(g); return add;
    };
    add.box = (k, w, h, d, c, x, y, z, rx, ry, rz, b = 0.006) => add(k, Q.bevelBox(w, h, d, Math.min(b, w / 3, h / 3, d / 3), 2), c, x, y, z, rx, ry, rz);
    add.cyl = (k, r0, r1, h, c, x, y, z, rx, ry, rz, n = 20) => add(k, Q.cylinder(r0, r1, h, n), c, x, y, z, rx, ry, rz);
    add.rod = (k, a, b, r0, r1, c, n = 12) => { const A = new V(...a), B = new V(...b), D = B.clone().sub(A), L = D.length(), g = Q.cylinder(r1, r0, L, n); g.applyMatrix4(new Z.M.Matrix4().makeRotationFromQuaternion(new Z.M.Quaternion().setFromUnitVectors(new V(0, 1, 0), D.multiplyScalar(1 / L)))); return add(k, g, c, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); };
    add.done = (shared = true) => { const G = new Z.S.Group(); for (const k in H) if (H[k].length) { const g = Z.World.merge(H[k]); g.computeBoundingSphere(); g.userData.shared = shared; g.userData.painted = true; H[k].forEach(q => q.dispose && q.dispose()); const m = new Z.S.Mesh(g, M()[k]); m.castShadow = false; m.receiveShadow = true; G.add(m); } return G; };
    return add;
  };
  const INK = 0.018, DARK = 0.032, GREY = 0.075, STEEL = 0.42, CREAM = [0.55, 0.50, 0.40];

  // ---- the clocks: one printed plate. Speed and revs, fuel and heat, and a row of lamps that come on when they should
  let faces = null;
  const tick = (g, a, r0, r1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(Math.sin(a) * r0, -Math.cos(a) * r0); g.lineTo(Math.sin(a) * r1, -Math.cos(a) * r1); g.stroke(); };
  const sheet = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, c); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return { c, g, t }; };
  const PALE = '#d9e6da', DIM = '#8fa596';
  const lampArt = [ // engine, battery, low fuel, lights, brakes
    ['#ff9a2a', (g) => { g.strokeRect(-20, -9, 32, 22); g.strokeRect(-10, -17, 16, 8); g.strokeRect(12, -4, 9, 12); g.beginPath(); g.moveTo(-28, -6); g.lineTo(-28, 10); g.stroke(); }], ['#ff4a36', (g) => { g.strokeRect(-22, -10, 44, 24); g.strokeRect(-16, -16, 8, 6); g.strokeRect(8, -16, 8, 6); g.fillRect(-15, 1, 10, 3); g.fillRect(6, 1, 10, 3); g.fillRect(9.5, -2.5, 3, 10); }],
    ['#ffb22e', (g) => { g.strokeRect(-18, -16, 22, 32); g.fillRect(-14, -11, 14, 9); g.beginPath(); g.moveTo(4, -6); g.quadraticCurveTo(14, -8, 13, 6); g.lineTo(13, 12); g.stroke(); }], ['#57b7ff', (g) => { g.beginPath(); g.arc(2, 0, 15, -1.57, 1.57); g.closePath(); g.stroke(); for (let i = -2; i <= 2; i++) g.fillRect(-26, i * 7 - 1.5, 20, 3); }],
    ['#ff4a36', (g) => { g.beginPath(); g.arc(0, 0, 14, 0, 7); g.stroke(); g.fillRect(-1.8, -8, 3.6, 10); g.fillRect(-1.8, 5, 3.6, 3.6); g.beginPath(); g.arc(0, 0, 21, 2.4, 3.9); g.stroke(); g.beginPath(); g.arc(0, 0, 21, -0.75, 0.75); g.stroke(); }]];
  const plates = () => {
    if (faces) return faces;
    const ring = (g, x, y, r, f) => { g.save(); g.translate(x, y); const s = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r); s.addColorStop(0, '#10140f'); s.addColorStop(1, '#070908'); g.fillStyle = s; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = '#4a544e'; g.lineWidth = 5; g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; f(g); g.restore(); };
    const cluster = sheet(1024, 392, (g) => {
      g.fillStyle = '#0b0c0c'; g.fillRect(0, 0, 1024, 392);
      ring(g, 700, 186, 158, () => { for (let i = 0; i <= 32; i++) { const a = -2.2 + i / 32 * 4.4, big = !(i % 4), mid = !(i % 2); tick(g, a, big ? 118 : mid ? 128 : 134, 146, big ? 6 : 3, i > 26 ? '#ff7a5a' : PALE); if (big) { g.fillStyle = PALE; g.font = 'bold 29px sans-serif'; g.fillText(String(i * 2.5), Math.sin(a) * 94, -Math.cos(a) * 94); } } g.font = '21px sans-serif'; g.fillStyle = DIM; g.fillText('MPH', 0, 60); });
      ring(g, 324, 186, 158, () => { for (let i = 0; i <= 30; i++) { const a = -2.2 + i / 30 * 4.4, big = !(i % 5); tick(g, a, big ? 116 : 130, 146, big ? 6 : 3, i > 24 ? '#ff5a3e' : PALE); if (big) { g.fillStyle = i > 24 ? '#ff7a5a' : PALE; g.font = 'bold 32px sans-serif'; g.fillText(String(i / 5), Math.sin(a) * 92, -Math.cos(a) * 92); } } g.strokeStyle = '#d8402a'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 148, -1.571 + 1.32, -1.571 + 2.2); g.stroke(); g.font = '20px sans-serif'; g.fillStyle = DIM; g.fillText('x1000 RPM', 0, 60); });
      const small = (x, a0, b0, name) => ring(g, x, 128, 74, () => { for (let i = 0; i <= 8; i++) { const a = -1.3 + i / 8 * 2.6, big = !(i % 4); tick(g, a, big ? 48 : 56, 66, big ? 6 : 3, (name === 'FUEL' ? i < 2 : i > 6) ? '#ff5a3e' : PALE); } g.fillStyle = PALE; g.font = 'bold 21px sans-serif'; g.fillText(a0, -44, 30); g.fillText(b0, 44, 30); g.font = '15px sans-serif'; g.fillStyle = DIM; g.fillText(name, 0, 50); });
      small(80, 'C', 'H', 'TEMP'); small(944, 'E', 'F', 'FUEL');
    });
    const lamps = sheet(320, 64, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 320, 64); lampArt.forEach(([c, f], i) => { g.save(); g.translate(32 + i * 64, 32); g.strokeStyle = g.fillStyle = c; g.lineWidth = 3.4; f(g); g.restore(); }); });
    const radio = sheet(256, 72, (g) => { g.fillStyle = '#04100a'; g.fillRect(0, 0, 256, 72); });
    const pod = sheet(256, 256, (g) => { g.fillStyle = '#0a0c0b'; g.fillRect(0, 0, 256, 256); ring(g, 128, 128, 124, () => { for (let i = 0; i <= 12; i++) { const a = -2.2 + i / 12 * 4.4, big = !(i % 2); tick(g, a, big ? 92 : 102, 113, big ? 6 : 3, PALE); if (big) { g.fillStyle = PALE; g.font = 'bold 26px sans-serif'; g.fillText(String(i * 5), Math.sin(a) * 70, -Math.cos(a) * 70); } } g.font = '18px sans-serif'; g.fillStyle = DIM; g.fillText('MPH', 0, 58); }); });
    const map = sheet(256, 256, (g) => { g.fillStyle = '#cfc3a0'; g.fillRect(0, 0, 256, 256); const R = Z.rng(77); g.strokeStyle = '#8aa06c'; g.lineWidth = 26; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(R() * 256, R() * 256); g.quadraticCurveTo(R() * 256, R() * 256, R() * 256, R() * 256); g.stroke(); } g.strokeStyle = '#6c98b4'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 190); g.bezierCurveTo(80, 150, 120, 240, 256, 170); g.stroke(); for (const [w, c] of [[5, '#a4552e'], [2, '#e8dcc0']]) { g.strokeStyle = c; g.lineWidth = w; const q = Z.rng(5); for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(q() * 256, q() * 256); g.lineTo(q() * 256, q() * 256); g.stroke(); } } g.strokeStyle = '#b02418'; g.lineWidth = 5; g.beginPath(); g.arc(150, 96, 22, 0, 7); g.stroke(); g.beginPath(); g.moveTo(40, 48); g.lineTo(64, 74); g.moveTo(64, 48); g.lineTo(40, 74); g.stroke(); g.fillStyle = 'rgba(70,50,20,0.13)'; for (const k of [64, 128, 192]) { g.fillRect(k - 1, 0, 2, 256); g.fillRect(0, k - 1, 256, 2); } });
    const lit = (s, k) => new THREE.MeshStandardMaterial({ map: s.t, emissive: new C3(1, 1, 1), emissiveMap: s.t, emissiveIntensity: k, roughness: 0.35, metalness: 0 });
    faces = { cluster: lit(cluster, 0.5), pod: lit(pod, 0.5), radio: new THREE.MeshBasicMaterial({ map: radio.t, toneMapped: false }), radioS: radio, lamp: new THREE.MeshBasicMaterial({ map: lamps.t, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), map: new THREE.MeshStandardMaterial({ map: map.t, roughness: 0.95 }) };
    return faces;
  };
  CN.plates = plates;
  const plate = (w, h, m, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => { const g = Q.plane(w, h), U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, u0 + U.getX(i) * (u1 - u0), v0 + U.getY(i) * (v1 - v0)); const o = new Z.S.Mesh(g, m); o.castShadow = false; o.receiveShadow = false; return o; };

  // ---- the wheel itself, made once: a padded rim with a seam, three spokes and a hub with the horn in it
  let wheelG = null, barG = null;
  CN.wheel = (pivot) => {
    if (!wheelG) {
      const a = heap(), rim = Q.torus(0.175, 0.016, 14, 56); rim.rotateY(Math.PI / 2); a('satin', rim, 0.030);
      for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + i * Math.PI / 2, g = Q.torus(0.0163, 0.0012, 6, 16); g.rotateX(Math.PI / 2); g.rotateX(0); g.translate(0, 0, 0); const m = new Z.M.Matrix4().makeRotationX(-t); g.rotateY(0); g.applyMatrix4(new Z.M.Matrix4().makeRotationX(Math.PI / 2)); g.translate(0, 0, 0.175); g.applyMatrix4(m); a('matte', g, 0.10); } // seams in the cover
      for (const [t, w] of [[0.12, 0.040], [Math.PI - 0.12, 0.040], [-Math.PI / 2, 0.052]]) { // spokes, dished towards the column
        const c = Math.cos(t), s = Math.sin(t), g = Q.bevelBox(0.014, w, 0.150, 0.005, 2); g.translate(0.014, 0, 0.100); g.rotateX(-t); a('satin', g, 0.055); const h = Q.cylinder(0.007, 0.007, 0.0165, 14); h.rotateZ(Math.PI / 2); h.translate(0.0135, 0, 0.098); h.rotateX(-t); a('matte', h, 0.006); void c; void s; }
      a('satin', Q.lathe([[0, -0.030], [0.034, -0.030], [0.052, -0.020], [0.060, 0.004], [0.050, 0.022], [0.030, 0.030], [0, 0.030]], 30), 0.040, 0.012, 0, 0, 0, 0, -Math.PI / 2); a('metal', Q.torus(0.022, 0.0022, 8, 26), 0.5, -0.0195, 0, 0, 0, Math.PI / 2); a.box('metal', 0.003, 0.022, 0.005, 0.5, -0.020, 0, 0, 0.5, 0, 0, 0.001);
      wheelG = a.done();
    }
    for (const m of wheelG.children) { const o = new Z.S.Mesh(m.geometry, m.material); o.castShadow = m === wheelG.children[1]; o.receiveShadow = true; pivot.add(o); }
  };
  // a quad's handlebar: grips, brake levers, cables, the thumb throttle and the bar pad
  CN.bars = (pivot) => {
    if (!barG) {
      const a = heap(); a.cyl('metal', 0.012, 0.012, 0.46, 0.10, 0, 0, 0, Math.PI / 2); for (const s of [1, -1]) {
        a.rod('metal', [0, 0, s * 0.20], [-0.01, 0.02, s * 0.27], 0.012, 0.012, 0.10); a.rod('metal', [-0.01, 0.02, s * 0.27], [-0.012, 0.022, s * 0.435], 0.012, 0.012, 0.10);
        const g = Q.cylinder(0.0175, 0.0175, 0.130, 18); g.rotateX(Math.PI / 2); g.translate(-0.012, 0.022, s * 0.365); a('matte', g, 0.030); for (let i = 0; i < 7; i++) { const t = Q.torus(0.0176, 0.0018, 6, 18); t.translate(-0.012, 0.022, s * (0.312 + i * 0.0175)); a('matte', t, 0.022); } a.cyl('matte', 0.022, 0.022, 0.008, 0.03, -0.012, 0.022, s * 0.300, Math.PI / 2); a.cyl('matte', 0.021, 0.019, 0.014, 0.03, -0.012, 0.022, s * 0.436, Math.PI / 2);
        a.box('satin', 0.040, 0.034, 0.030, 0.045, 0.012, 0.020, s * 0.272); a.rod('metal', [0.030, 0.020, s * 0.275], [0.058, 0.014, s * 0.330], 0.006, 0.006, 0.5); a.rod('metal', [0.058, 0.014, s * 0.330], [0.052, 0.012, s * 0.430], 0.006, 0.005, 0.5); a('metal', Q.sphere(0.0085, 12, 8), 0.5, 0.052, 0.012, s * 0.434);
        const P = [[0.030, 0.012, s * 0.262], [0.085, 0.00, s * 0.20], [0.10, -0.06, s * 0.10], [0.07, -0.16, s * 0.04]]; for (let i = 0; i < 3; i++) a.rod('matte', P[i], P[i + 1], 0.0042, 0.0042, 0.014, 8);
      }
      a.box('satin', 0.022, 0.012, 0.030, 0.05, -0.040, 0.004, 0.262, 0, 0, 0.5); a.cyl('matte', 0.026, 0.026, 0.20, 0.05, 0, 0.004, 0, Math.PI / 2); a.box('metal', 0.045, 0.040, 0.060, 0.16, 0, -0.026, 0); a.cyl('satin', 0.007, 0.007, 0.010, [0.5, 0.03, 0.02], -0.012, 0.040, -0.262);
      barG = a.done();
    }
    for (const m of barG.children) { const o = new Z.S.Mesh(m.geometry, m.material); o.castShadow = false; o.receiveShadow = true; pivot.add(o); }
  };

  // ---- the still things, one build for each model
  const STILL = new Map(), CARDS = new Map();
  const still = (name, P) => {
    let G = STILL.get(name); if (G) return G; const a = heap(), F = Z.CarBody.shape(P), fx = P.fw[0], by = P.belt, fl = P.floor, face = fx - 0.565, rough = P.army, box = a.box, cyl = a.cyl, rod = a.rod;
    // the hood over the clocks, and the column with its stalks
    const cx = fx - 0.525, cy = by + 0.085; box('matte', 0.10, 0.014, 0.355, 0.022, cx + 0.010, cy + 0.072, DZ, 0, 0, 0.10, 0.006); for (const s of [-1, 1]) box('matte', 0.085, 0.140, 0.014, 0.022, cx + 0.018, cy + 0.004, DZ + s * 0.171, 0, 0, 0, 0.006); box('matte', 0.060, 0.135, 0.34, 0.016, cx + 0.036, cy, DZ); box('matte', 0.075, 0.016, 0.35, 0.026, cx + 0.012, cy - 0.064, DZ);
    const hub = [CN.hubX(P), by + 0.055, DZ], dir = [Math.cos(0.42), -Math.sin(0.42)], along = (t, y = 0, z = 0) => [hub[0] + dir[0] * t - dir[1] * y, hub[1] + dir[1] * t + dir[0] * y, hub[2] + z];
    rod('satin', along(0.045), along(0.20), 0.046, 0.052, 0.034, 20); rod('metal', along(0.0), along(0.40), 0.017, 0.017, 0.12);
    for (const [s, up] of [[-1, 0.02], [1, 0.02]]) { rod('satin', along(0.075, up, s * 0.03), along(0.070, up + 0.035, s * 0.135), 0.0065, 0.0055, 0.022); const e = along(0.070, up + 0.037, s * 0.142); cyl('satin', 0.0095, 0.0095, 0.034, 0.03, e[0], e[1], e[2], Math.PI / 2, 0, 0); }
    { const k = along(0.115, -0.030, 0.050); cyl('metal', 0.013, 0.013, 0.012, 0.3, k[0], k[1], k[2], Math.PI / 2); box('metal', 0.004, 0.020, 0.012, 0.5, k[0], k[1] - 0.002, k[2] + 0.012); rod('metal', [k[0], k[1] - 0.012, k[2] + 0.014], [k[0] - 0.004, k[1] - 0.055, k[2] + 0.014], 0.0012, 0.0012, 0.5, 6); box('satin', 0.006, 0.030, 0.018, [0.35, 0.05, 0.03], k[0] - 0.005, k[1] - 0.068, k[2] + 0.014, 0.2, 0, 0.1, 0.003); } // the key, and its tag
    // the middle of the dash: vents, radio, heater
    const rz = 0.02, ry = by - 0.060; box('satin', 0.030, 0.185, 0.215, 0.030, face + 0.028, ry - 0.015, rz, 0, 0, 0.05, 0.008); // (its plate)
    const vent = (y, z, w) => { box('matte', 0.020, 0.052, w, 0.012, face + 0.012, y, z, 0, 0, 0, 0.005); for (let i = -2; i <= 2; i++) box('satin', 0.012, 0.0028, w - 0.012, 0.055, face + 0.001, y + i * 0.0095, z, 0, 0, 0.35, 0.001); box('satin', 0.010, 0.014, 0.010, 0.07, face - 0.004, y, z, 0, 0, 0, 0.003); };
    vent(ry + 0.040, rz - 0.052, 0.094); vent(ry + 0.040, rz + 0.052, 0.094); vent(by - 0.030, 0.66, 0.10); vent(by - 0.040, DZ - 0.245, 0.055);
    box('satin', 0.016, 0.052, 0.178, 0.020, face + 0.008, ry - 0.020, rz, 0, 0, 0, 0.004); for (const s of [-1, 1]) { cyl('satin', 0.0135, 0.015, 0.018, 0.045, face - 0.008, ry - 0.020, rz + s * 0.076, 0, 0, Math.PI / 2); box('metal', 0.002, 0.009, 0.002, 0.6, face - 0.018, ry - 0.014, rz + s * 0.076); } for (let i = 0; i < 5; i++) box('satin', 0.008, 0.007, 0.018, 0.07, face - 0.003, ry - 0.041, rz - 0.044 + i * 0.022, 0, 0, 0, 0.002);
    for (let i = 0; i < 3; i++) { cyl('satin', 0.0145, 0.017, 0.018, 0.040, face - 0.002, ry - 0.082, rz - 0.066 + i * 0.066, 0, 0, Math.PI / 2); box('matte', 0.002, 0.011, 0.003, i ? 0.6 : [0.5, 0.1, 0.05], face - 0.012, ry - 0.076, rz - 0.066 + i * 0.066); }
    // the passenger's side: a glovebox with its catch, a grab handle, and a strip along the edge
    box('matte', 0.018, 0.118, 0.36, 0.034, face + 0.022, by - 0.128, 0.42, 0, 0, 0.06, 0.012); box('metal', 0.010, 0.018, 0.045, 0.32, face + 0.006, by - 0.088, 0.42, 0, 0, 0, 0.004); box('satin', 0.012, 0.008, P.cabHalf * 2 - 0.34, rough ? 0.03 : 0.10, face + 0.026, by + 0.002, 0.06, 0, 0, 0, 0.003);
    if (P.bed || P.army) { rod('satin', [face - 0.012, by + 0.012, 0.32], [face - 0.012, by + 0.012, 0.56], 0.0105, 0.0105, 0.03); for (const z of [0.32, 0.56]) rod('satin', [face - 0.012, by + 0.012, z], [face + 0.05, by + 0.004, z], 0.0105, 0.012, 0.03); }
    // the tunnel down the middle, the gaiter and the handbrake
    const sx = P.seat[0], tx0 = P.bed ? sx + 0.34 : sx - 0.42, tx1 = fx - 0.40, th = P.army ? 0.30 : P.bed ? 0.09 : 0.17, tw = P.army ? 0.30 : 0.19, lx = CN.lever(P)[0]; box('matte', tx1 - tx0, th, tw, 0.030, (tx0 + tx1) / 2, fl + th / 2 - 0.01, 0, 0, 0, 0, 0.03);
    for (let i = 0; i < 5; i++) { const r = 0.058 - i * 0.0085; cyl('matte', r * 0.86, r, 0.012, 0.020 + (i % 2) * 0.008, lx, fl + th + i * 0.012, CN.lever(P)[2], 0, 0, 0, 22); }
    if (!P.bed) { box('matte', 0.24, 0.022, 0.044, 0.018, sx + 0.10, fl + th - 0.002, 0.060); rod('metal', [sx - 0.02, fl + th + 0.006, 0.060], [sx + 0.13, fl + th + 0.060, 0.060], 0.011, 0.011, 0.25); rod('satin', [sx + 0.12, fl + th + 0.056, 0.060], [sx + 0.235, fl + th + 0.098, 0.060], 0.0155, 0.0145, 0.026, 16); cyl('metal', 0.006, 0.006, 0.014, 0.6, sx + 0.243, fl + th + 0.101, 0.060, 0, 0, -1.2); for (const z of [-0.045, 0.045]) { const g = Q.torus(0.038, 0.004, 8, 24); g.rotateX(Math.PI / 2); a('satin', g, 0.05, lx + 0.16, fl + th + 0.002, z * 1.02); } } // cup holders
    CN.card(a, P, 1);
    // under the roof: visors, a lamp, the mirror's stalk; belts by the pillars
    const vx = P.fw[1] - 0.010, vy = P.roof - 0.060; for (const s of [-1, 1]) { box('matte', 0.118, 0.010, 0.34, [0.15, 0.143, 0.128], vx - 0.045, vy - 0.004, s * 0.37, 0, 0, -0.04, 0.005); rod('metal', [vx + 0.032, vy - 0.006, s * 0.20], [vx + 0.032, vy - 0.006, s * 0.53], 0.0045, 0.0045, 0.35, 8); } box('satin', 0.075, 0.014, 0.105, CREAM, (P.fw[1] + P.rw[1]) / 2 + 0.15, P.roof - 0.066, 0, 0, 0, 0, 0.006);
    const mp = CN.mirrorAt(P); rod('satin', [mp[0] + 0.065, mp[1] + 0.055, 0], [mp[0] + 0.015, mp[1] + 0.004, 0], 0.0075, 0.0070, 0.022);
    const bx = P.bed ? sx - 0.40 : P.doors[1] + 0.02; for (const s of [-1, 1]) { const w = F.wide(bx, by + 0.30) - 0.085; box('metal', 0.028, 0.055, 0.012, 0.3, bx, P.roof - 0.24, s * w, 0, 0, 0, 0.003); box('matte', 0.044, P.roof - 0.26 - (fl + 0.18), 0.003, 0.028, bx - 0.004, (P.roof - 0.26 + fl + 0.18) / 2, s * (w + 0.010), 0, 0, 0, 0.001); }
    // what is lying about: a water bottle in the holder, shells, a rag, a coat of dust-coloured odds and ends in the footwell
    const pz = 0.40, py = P.seatY + 0.115; box('matte', 0.20, 0.070, 0.15, [0.055, 0.065, 0.038], sx + 0.03, py + 0.030, pz + 0.10, 0, 0.35, 0, 0.008); box('metal', 0.012, 0.030, 0.050, 0.25, sx + 0.125, py + 0.042, pz + 0.065, 0, 0.35, 0, 0.003); // an ammunition tin
    for (let i = 0; i < 6; i++) { const t = i * 1.9; cyl('metal', 0.0048, 0.0052, 0.042, [0.55, 0.38, 0.14], tx1 - 0.24 + Math.sin(t) * 0.09, fl + 0.022, 0.30 + Math.cos(t * 1.7) * 0.12, Math.PI / 2, t, 0, 10); }
    const wb = [lx + 0.16, fl + th + 0.002, 0.046]; if (!P.bed) { a('satin', Q.lathe([[0, 0], [0.030, 0], [0.032, 0.008], [0.032, 0.100], [0.026, 0.125], [0.012, 0.145], [0.012, 0.160], [0, 0.160]], 22), [0.10, 0.20, 0.26], ...wb); cyl('satin', 0.0135, 0.0135, 0.016, [0.05, 0.12, 0.32], wb[0], wb[1] + 0.162, wb[2]); }
    G = a.done(); STILL.set(name, G); return G;
  };
  // a door card: armrest, pull, window winder, a speaker (s: 1 the passenger's side, -1 the driver's, which opens)
  CN.card = (a, P, s) => { const F = Z.CarBody.shape(P), by = P.belt, box = a.box, cyl = a.cyl, rod = a.rod;
    const dx = P.doors[0] - 0.42, dy = by - 0.21, w = Math.min(F.side(dx, dy), P.half) - (P.army ? 0.115 : 0.108);
      box('matte', 0.44, 0.045, 0.050, 0.050, dx, dy, s * (w - 0.012), 0, 0, 0, 0.018); rod('satin', [dx - 0.02, dy + 0.026, s * (w - 0.020)], [dx + 0.13, dy + 0.050, s * (w - 0.026)], 0.010, 0.010, 0.022); box('metal', 0.060, 0.022, 0.010, 0.38, dx + 0.14, dy + 0.085, s * (w + 0.006), 0, 0, 0, 0.004);
      { const kx = dx - 0.10, ky = dy - 0.080; cyl('metal', 0.018, 0.021, 0.020, 0.35, kx, ky, s * (w + 0.002), Math.PI / 2); rod('metal', [kx, ky, s * (w - 0.010)], [kx - 0.070, ky - 0.040, s * (w - 0.018)], 0.0075, 0.0060, 0.42); cyl('satin', 0.0095, 0.0110, 0.034, 0.03, kx - 0.070, ky - 0.040, s * (w - 0.036), Math.PI / 2); }
      cyl('matte', 0.062, 0.064, 0.010, 0.016, dx + 0.18, dy - 0.115, s * (w + 0.004), Math.PI / 2, 0, 0, 28); for (let i = 0; i < 4; i++) { const g = Q.torus(0.012 + i * 0.013, 0.0016, 6, 26); a('satin', g, 0.05, dx + 0.18, dy - 0.115, s * (w - 0.002)); } 
  };
  CN.hubX = (P) => P.fw[0] - (P.bed ? 0.68 : 0.61);
  CN.lever = (P) => [P.bed ? P.fw[0] - 0.60 : P.army ? P.fw[0] - 0.62 : P.fw[0] - 0.68, P.floor + (P.army ? 0.30 : P.bed ? 0.09 : 0.17) + 0.02, P.army ? -0.06 : 0];
  CN.mirrorAt = (P) => [P.fw[1] - 0.012, P.roof - 0.135, 0];
  const H_AT = { '-1': [1, -1], 0: [0, 0], 1: [-1, 1], 2: [-1, -1], 3: [0, 1], 4: [0, -1], 5: [1, 1] }; // the gate: across, along
  CN.gate = H_AT;

  // ---- puts it all in a vehicle; `v` as made by vehicles.js
  let glassMat = null, mirrorRT = null, mirrorCam = null;
  const mirrorMat = () => glassMat || (glassMat = new THREE.ShaderMaterial({ uniforms: { uView: { value: null }, uOn: { value: 0 }, uExp: { value: 0 }, tEye: { value: null }, uEyeOn: { value: 0 }, uSky: { value: new C3(0.3, 0.34, 0.38) } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D uView; uniform float uOn, uExp; uniform vec3 uSky; varying vec2 vUv; ${Z.Post.EYE} void main(){ vec3 c = uOn > 0.5 ? texture2D(uView, vUv).rgb : uSky; c = mix(c, vec3(dot(c, vec3(0.333))), 0.12) * 0.88 + vec3(0.006, 0.008, 0.010); if (uExp > 0.0) { c = min(c, vec3(0.985)); c = pow(c, vec3(2.2)); c = c * (0.62 + 0.9 * c * c) / (uExp * eye()); } gl_FragColor = vec4(c, 1.0); }` }));
  CN.fit = (v) => {
    if (v.cabin) return v.cabin; const atv = v.kind === 'atv', T = plates(), G = new Z.S.Group(), K = (v.cabin = { root: G, needles: {}, lamps: [], v }); G.userData.cabin = true;
    const needle = (len, w = 0.0035) => { const g = new Z.S.Group(), n = new Z.S.Mesh(Q.box(0.003, len, w), M().needle); n.position.y = len / 2 - len * 0.14; g.add(n); return g; };
    if (atv) { v.chassis.add(G); return K; }
    const P = K.P = Z.CarBody.MODELS[v.mesh.userData.wreck.model], name = v.mesh.userData.wreck.model; for (const m of still(name, P).children) { const o = new Z.S.Mesh(m.geometry, m.material); o.receiveShadow = true; o.castShadow = false; G.add(o); }
    // the clocks
    const cx = P.fw[0] - 0.527, cy = P.belt + 0.085, W = 0.312, Hh = 0.1195, pl = plate(W, Hh, T.cluster); pl.rotation.y = -Math.PI / 2; pl.position.set(cx, cy, DZ); G.add(pl); const at = (px, py) => [cx - 0.006, cy + (196 - py) / 392 * Hh, DZ + (px - 512) / 1024 * W];
    for (const [k, px, py, len, w] of [['speed', 700, 186, 0.046, 0.0036], ['rpm', 324, 186, 0.046, 0.0036], ['temp', 80, 128, 0.022, 0.0028], ['fuel', 944, 128, 0.022, 0.0028]]) { const n = needle(len, w), q = at(px, py); n.position.set(q[0], q[1], q[2]); G.add(n); K.needles[k] = n; const c = new Z.S.Mesh(Q.cylinder(0.0052, 0.0052, 0.006, 16), M().matte); c.geometry.setAttribute('color', new Z.S.BufferAttribute(new Float32Array(c.geometry.attributes.position.count * 3).fill(0.02), 3)); c.rotation.z = Math.PI / 2; c.position.set(q[0] - 0.001, q[1], q[2]); G.add(c); }
    for (let i = 0; i < 5; i++) { const l = plate(0.0165, 0.0165, T.lamp, i / 5, (i + 1) / 5), q = at(512 + (i - 2) * 58, 352); l.rotation.y = -Math.PI / 2; l.position.set(q[0] + 0.003, q[1], q[2]); l.visible = false; G.add(l); K.lamps.push(l); }
    { const r = plate(0.112, 0.0315, T.radio), y = P.belt - 0.060 - 0.014; r.rotation.y = -Math.PI / 2; r.position.set(P.fw[0] - 0.5655, y, 0.02); G.add(r); }
    { const m = plate(0.24, 0.24, T.map); m.rotation.set(-Math.PI / 2, 0, 0.5); m.position.set(P.seat[0] - 0.02, P.seatY + 0.128, 0.30); m.receiveShadow = true; G.add(m); }
    { let d = CARDS.get(name); if (!d) { const a = heap(); CN.card(a, P, -1); CARDS.set(name, (d = a.done())); } K.card = new Z.S.Group(); for (const m of d.children) { const o = new Z.S.Mesh(m.geometry, m.material); o.receiveShadow = true; o.castShadow = false; K.card.add(o); } G.add(K.card); }
    // the lever and the pedals
    { const a = heap(), L = CN.lever(P), h = P.bed || P.army ? 0.34 : 0.175; a.rod('metal', [0, 0, 0], [-0.02, h, 0], 0.0075, 0.0062, 0.3); a('satin', Q.lathe([[0, -0.030], [0.011, -0.028], [0.021, -0.008], [0.0225, 0.008], [0.017, 0.022], [0, 0.026]], 22), 0.026, -0.021, h + 0.016, 0); a.cyl('metal', 0.0100, 0.0100, 0.002, 0.5, -0.021, h + 0.0425, 0); K.lever = a.done(false); K.lever.position.set(L[0], L[1], L[2]); K.knob = [-0.021, h + 0.016, 0]; G.add(K.lever); }
    K.pedals = []; const px = P.fw[0] - (P.bed ? 0.36 : 0.34) + 0.105, py = P.floor + 0.135; for (const [z, w, h, tall] of [[0.12, 0.052, 0.120, 0], [0.005, 0.082, 0.060, 0.03], [-0.105, 0.070, 0.060, 0.03]]) { const a = heap(); a.rod('metal', [0.045, 0.20, 0], [0, 0.015, 0], 0.008, 0.007, 0.16); a.box('matte', 0.014, h, w, 0.020, -0.004, 0, 0, 0, 0, -0.55, 0.005); for (let i = -1; i <= 1; i++) a.box('matte', 0.005, 0.005, w - 0.014, 0.035, -0.012, i * h * 0.26, 0, 0, 0, -0.55, 0.0015); const g = a.done(false); g.position.set(px, py + tall, DZ + z); G.add(g); K.pedals.push(g); }
    // the mirrors, one inside and one on each door
    { const a = heap(), q = CN.mirrorAt(P), m = new Z.S.Group(); a.box('satin', 0.022, 0.066, 0.215, 0.022, 0.010, 0, 0, 0, 0, 0, 0.010); a.cyl('satin', 0.010, 0.012, 0.012, 0.03, 0.006, -0.040, 0); m.add(a.done(false)); const g = plate(0.199, 0.052, mirrorMat(), 0.78, 0.22, 0.20, 0.86); g.rotation.y = -Math.PI / 2; g.position.x = -0.0022; m.add(g); m.position.set(q[0], q[1], q[2]); m.rotation.set(0, 0.26, 0.12, 'YXZ'); G.add(m); K.mirror = m;
      const s = new Z.S.Group(), t = heap(); t.rod('matte', [0, 0, 0], [0, -0.075, 0], 0.0011, 0.0011, 0.05, 5); t.box('metal', 0.0025, 0.040, 0.022, 0.55, 0, -0.094, 0, 0, 0, 0, 0.001); t.box('metal', 0.0025, 0.036, 0.020, 0.45, 0.004, -0.098, 0.004, 0.25, 0.3, 0, 0.001); s.add(t.done(false)); s.position.set(q[0] - 0.004, q[1] - 0.044, 0); G.add(s); K.swing = s; K.sw = [0, 0, 0, 0]; } // somebody's tags, hung from the mirror
    for (const s of [-1, 1]) { const mx = P.fw[0] - (P.bed ? 0.22 : 0.27), my = P.belt + 0.075, mz = P.cabHalf + (P.bed ? 0.16 : 0.12), h = P.bed ? 0.19 : 0.092, g = plate(0.150, h, mirrorMat(), s < 0 ? 1.0 : 0.30, s < 0 ? 0.70 : 0.0, 0.06, 0.94); g.rotation.set(0, -Math.PI / 2 + s * 0.24, 0); g.position.set(mx - 0.0685, my + 0.004, s * mz); (s < 0 ? K.card : G).add(g); }
    v.chassis.add(G); return K;
  };
  CN.strip = (v) => { if (!v.cabin) return; v.chassis.remove(v.cabin.root); v.cabin.root.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); v.cabin = null; };
  // whatever you could look into gets its inside; what you left behind loses it again
  let tickN = 0; CN.near = (list, p, active) => { if (tickN++ % 20) return; for (const v of list) { if (!v.alive || v.kind === 'atv') continue; const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); if (v === active || d < 7) { if (!v.cabin) { CN.fit(v); return; } if (d < 5 && !v.cabin.ready && v.state === 'drivable') { v.cabin.ready = true; const w = v.mesh.userData.wreck; Z.CarBody.split(w.model, w.how); return; } } else if (v.cabin && d > 12) CN.strip(v); } };

  // ---- the driver's door: k from 0 shut to 1 wide open. The shell is only in two parts while it moves
  CN.door = (v, k) => {
    const K = v.cabin; if (!K || !K.P) return; const w = v.mesh.userData.wreck, kids = v.chassis.children;
    if (k <= 0.0005) { if (K.door) { v.chassis.remove(K.door); K.root.add(K.card); K.card.position.set(0, 0, 0); K.door = null; if (K.jamb) { K.root.remove(K.jamb); K.jamb = null; } const G = Z.CarBody.geos(w.model, 1, w.how); for (const c of kids) if (c.userData.part && G[c.userData.part]) c.geometry = G[c.userData.part]; } return; }
    const S = Z.CarBody.split(w.model, w.how), h = S.hinge; if (!K.door || K.doorHow !== w.how) {
      if (K.door) v.chassis.remove(K.door); K.doorHow = w.how; const D = (K.door = new Z.S.Group()); D.position.set(h[0], 0, h[2]); for (const c of kids) { const p = c.userData.part; if (!p || !S.rest[p]) continue; c.geometry = S.rest[p]; if (S.door[p]) { const o = new Z.S.Mesh(S.door[p], c.material); o.position.set(-h[0], 0, -h[2]); o.castShadow = p !== 'glass'; o.receiveShadow = true; o.renderOrder = c.renderOrder; D.add(o); } }
      if (S.lining) { const o = new Z.S.Mesh(S.lining, Z.World.M.carTrim); o.position.set(-h[0], 0, -h[2]); D.add(o); if (K.jamb) K.root.remove(K.jamb); K.jamb = new Z.S.Mesh(S.lining, Z.World.M.carTrim); K.root.add(K.jamb); } D.add(K.card); K.card.position.set(-h[0], 0, -h[2]); v.chassis.add(D);
    }
    K.door.rotation.y = -1.12 * k;
  };

  // ---- every frame for the one you drive
  let said = '', heat = 0;
  CN.update = (v, dt, game) => {
    const K = CN.fit(v), T = plates(), W = Z.World, N = K.needles, dark = 1 - clamp((W.dayness || 0) * 1.3, 0, 1), glow = v.lights ? 0.5 + dark * 0.35 : 0.16; T.cluster.emissiveIntensity = T.pod.emissiveIntensity = damp(T.cluster.emissiveIntensity, glow, 6, dt); M().needle.color.setRGB(0.7 + 1.9 * (v.lights ? 1 : 0.4), 0.12 + 0.3 * (v.lights ? 1 : 0.4), 0.05);
    if (!K.P) return; const mph = Math.abs(v.speed) * 2.237, run = v.fuel > 0; heat = damp(heat, 0.42 + (v.hp < v.maxHp * 0.45 ? 0.42 : 0) + (v.rpm || 0) * 0.08, 0.25, dt);
    N.speed.rotation.x = -2.2 + clamp(mph / 80, 0, 1) * 4.4; N.rpm.rotation.x = -2.2 + clamp(run ? 0.14 + (v.rpm || 0) * 0.68 : 0, 0, 1) * 4.4 + (run ? Math.sin((K.t = (K.t || 0) + dt) * 31) * 0.008 : 0); N.fuel.rotation.x = damp(N.fuel.rotation.x, -1.3 + clamp(v.fuel / v.maxFuel, 0, 1) * 2.6, 3, dt); N.temp.rotation.x = -1.3 + clamp(heat, 0, 1) * 2.6;
    const on = [v.hp < v.maxHp * 0.45, !run, v.fuel < v.maxFuel * 0.15, !!v.lights, !!v._hand]; for (let i = 0; i < 5; i++) K.lamps[i].visible = on[i];
    // the lever walks through the gate while they change gear
    const g = H_AT[v.gear == null ? 0 : v.gear] || H_AT[0]; K.gx = damp(K.gx || 0, g[0] * 0.13, 16, dt); K.gz = damp(K.gz || 0, g[1] * 0.17, 16, dt); K.lever.rotation.set(K.gx, 0, -K.gz + Math.sin((K.t || 0) * 38) * 0.004 * (run ? 1 : 0));
    const f = Z.Driver.figure(); if (f) { K.pedals[0].rotation.z = -(f.gas || 0) * 0.16; K.pedals[1].rotation.z = -(f.brk || 0) * 0.14; K.pedals[2].rotation.z = -(f.clu || 0) * 0.24; }
    // the tags swing with the car, like anything on a string
    { const s = K.sw, ax = clamp((v._ax || 0), -9, 9), az = clamp((v.yawV || 0) * v.speed, -9, 9), h = Math.min(dt, 0.05); s[2] += (-s[0] * 62 - ax * 3.4 - s[2] * 1.6) * h; s[0] += s[2] * h; s[3] += (-s[1] * 62 - az * 3.4 - s[3] * 1.6) * h; s[1] += s[3] * h; if (!(Math.abs(s[0]) < 1.3)) s[0] = s[2] = 0; if (!(Math.abs(s[1]) < 1.3)) s[1] = s[3] = 0; K.swing.rotation.set(s[1], 0, s[0]); }
    // the radio's clock tells the real time of day; the stations are long gone
    const tod = game && game.tod != null ? ((game.tod % 1) + 1) % 1 : 0, mins = Math.floor(tod * 1440), hh = Math.floor(mins / 60), mm = mins % 60, say = (hh % 12 || 12) + ':' + (mm < 10 ? '0' : '') + mm + (hh < 12 ? ' AM' : ' PM') + (run ? '' : '!');
    if (say !== said) { said = say; const { g: q, t } = T.radioS; q.fillStyle = '#031009'; q.fillRect(0, 0, 256, 72); if (run) { q.fillStyle = '#6ff0a4'; q.font = 'bold 40px monospace'; q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillText(say, 10, 30); q.font = '16px monospace'; q.fillStyle = '#3d9a68'; q.fillText('88.1  NO SIGNAL', 12, 60); } t.needsUpdate = true; }
  };

  // ---- what the mirrors show: the road behind, drawn small every third frame, with the shadows already there
  let mn = 0; const hid = [];
  CN.reflect = (v, renderer, scene, G, vm) => {
    const mat = mirrorMat(), K = v && v.cabin, q = Z.quality || {}, on = !!(K && K.P && Z.Vehicles.camMode === 1 && G.state !== 'title' && (q.scale == null || q.scale >= 0.8)); if (!on) { mat.uniforms.uOn.value = 0; return; }
    if (!mirrorRT) { mirrorRT = new THREE.WebGLRenderTarget(720, 200); mirrorCam = new Z.S.PerspectiveCamera(23, 3.6, 0.3, 650); mat.uniforms.uView.value = mirrorRT.texture; }
    if (mn++ % 3 && mat.uniforms.uOn.value) return; const P = K.P, e = new V(P.back - 0.10, P.belt + 0.28, 0); v.chassis.updateWorldMatrix(true, false); e.applyMatrix4(v.chassis.matrixWorld); mirrorCam.position.copy(e); v.chassis.getWorldQuaternion(mirrorCam.quaternion); mirrorCam.quaternion.multiply(new Z.M.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.PI / 2)); mirrorCam.updateMatrixWorld(true);
    hid.length = 0; const hide = (o) => { if (o && o.visible) { o.visible = false; hid.push(o); } }; hide(vm.root); hide(v.mesh); hide(Z.Game._in.body().mesh); const keep = renderer.keepShadows; renderer.keepShadows = true;
    try { renderer.setRenderTarget(mirrorRT); renderer.render(scene, mirrorCam); } finally { renderer.setRenderTarget(null); renderer.keepShadows = keep; for (const o of hid) o.visible = true; }
    mat.uniforms.uOn.value = 1; mat.uniforms.uExp.value = G.post && G.post.hdr ? renderer.toneMappingExposure : 0; if (G.post) G.post.lookWith(mat.uniforms);
  };
  CN.clear = () => { if (glassMat) glassMat.uniforms.uOn.value = 0; };
})();
