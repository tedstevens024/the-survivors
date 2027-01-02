// Things to use around the map, placed per chunk from the run's seed: Patch Press perk machines, weapon racks,
// chalked wall-buys, the Scavenger Cache (mystery crate), the Forge (upgrade station),
// loot spots to search, power-ups, supply drops and extraction points.
(() => {
  const Z = window.Z;
  const { rng, lc } = Z;
  const S = (Z.Stations = { list: [], traders: [], opened: new Set(), searched: new Set(), pickups: [], extracts: [] });
  // Trader Outpost hours: OPEN 06:00 (tod 0.25) to 21:55 (tod 0.91) — CLOSED & SHUTTERED AT NIGHT!
  S.isTraderOpen = () => {
    const tod = (Z.Game && Z.Game.tod != null) ? Z.Game.tod : 0.4;
    return tod >= 0.25 && tod < 0.91;
  };
  const _v = new Z.M.Vector3();

  // ---------------------------------------------------------------- perks (original names, looks and jingles)
  S.PERKS = [
    { id: 'ironbark', name: 'Ironbark', cost: 2500, color: 0xc0392b, glyph: '♣', desc: 'Take twice the damage before going down.' },
    { id: 'quickdraw', name: 'Quickdraw', cost: 3000, color: 0x27ae60, glyph: '✦', desc: 'Reload 50% faster and aim faster.' },
    { id: 'hailfire', name: 'Hailfire', cost: 2000, color: 0xe67e22, glyph: '✸', desc: 'Fire 30% faster with 20% more damage.' },
    { id: 'lazarus', name: 'Lazarus Knot', cost: 1500, color: 0x3498db, glyph: '∞', desc: 'Get back up once when you go down.' },
    { id: 'fleetfoot', name: 'Fleetfoot', cost: 2000, color: 0xf1c40f, glyph: '➹', desc: 'Sprint without tiring, 15% faster.' },
    { id: 'deadeye', name: 'Deadeye Stitch', cost: 1500, color: 0x9b59b6, glyph: '◎', desc: 'Headshots deal 60% more damage.' },
    { id: 'ember', name: 'Ember Heart', cost: 2000, color: 0xff5e2b, glyph: '♨', desc: 'Explosions spare you; attackers catch fire.' },
    { id: 'scavenger', name: "Scavenger's Mark", cost: 2500, color: 0x1abc9c, glyph: '⚑', desc: '25% more points and more drops.' },
  ];
  S.perkById = Object.fromEntries(S.PERKS.map(p => [p.id, p]));

  // ---------------------------------------------------------------- canvas signs
  const signCache = {};
  function sign(text, sub, color, w = 512, h = 256, glyph) {
    const k = text + sub + color + glyph; if (signCache[k]) return signCache[k];
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const col = '#' + new Z.M.Color(color).getHexString();
    g.fillStyle = '#0c0b0a'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, col); gr.addColorStop(1, '#000'); g.globalAlpha = 0.55; g.fillStyle = gr; g.fillRect(8, 8, w - 16, h - 16); g.globalAlpha = 1;
    g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    if (glyph) { g.font = `bold ${h * 0.42}px serif`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(glyph, w / 2, h * 0.5); }
    g.font = `bold ${glyph ? h * 0.15 : h * 0.24}px "Barlow Condensed", Impact, sans-serif`; g.fillStyle = '#fff'; g.textAlign = 'center';
    g.shadowColor = col; g.shadowBlur = 18; g.fillText(text.toUpperCase(), w / 2, glyph ? h * 0.75 : h * 0.5);
    g.shadowBlur = 0; g.font = `${h * 0.11}px "Barlow Condensed", sans-serif`; g.fillStyle = '#ddd'; g.fillText(sub, w / 2, glyph ? h * 0.9 : h * 0.75);
    // grime
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; g.fillRect(Math.random() * w, Math.random() * h, Math.random() * 6, Math.random() * 6); }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return (signCache[k] = t);
  }

  // ---------------------------------------------------------------- builders
  const M = () => Z.World.M;
  function perkMachine(perk) {
    const g = new Z.S.Group(), W = Z.World;
    const body = new Z.S.Mesh(W.boxGeo(1.0, 2.1, 0.8, 1), new THREE.MeshStandardMaterial({ map: Z.T.truck, normalMap: Z.T.truckN, color: lc(perk.color).multiplyScalar(1.6), roughness: 0.5, metalness: 0.6 }));
    body.position.y = 1.05; g.add(body);
    const face = new Z.S.Mesh(Z.Geo.plane(0.82, 1.1), new THREE.MeshStandardMaterial({ map: sign(perk.name, 'PATCH PRESS', perk.color, 256, 352, perk.glyph), emissive: 0xffffff, emissiveMap: sign(perk.name, 'PATCH PRESS', perk.color, 256, 352, perk.glyph), emissiveIntensity: 1.3, roughness: 0.3 }));
    face.position.set(0, 1.35, 0.405); g.add(face);
    const slot = new Z.S.Mesh(W.boxGeo(0.5, 0.18, 0.1, 1), M().iron); slot.position.set(0, 0.45, 0.42); g.add(slot);
    const top = new Z.S.Mesh(W.boxGeo(1.08, 0.14, 0.88, 1), M().iron); top.position.y = 2.15; g.add(top);
    const bulb = new Z.S.Mesh(Z.Geo.sphere(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: lc(perk.color).multiplyScalar(4), toneMapped: false })); bulb.position.set(0, 2.32, 0); g.add(bulb);
    for (const sx of [-0.42, 0.42]) { const p = new Z.S.Mesh(W.boxGeo(0.06, 1.9, 0.06, 1), M().steel); p.position.set(sx, 1.0, 0.42); g.add(p); }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function rack(def) {
    const g = new Z.S.Group(), W = Z.World;
    const board = new Z.S.Mesh(W.boxGeo(1.9, 1.1, 0.12, 1), W.M.wood); board.position.y = 1.4; g.add(board);
    for (const sx of [-0.85, 0.85]) { const post = new Z.S.Mesh(W.boxGeo(0.12, 2.0, 0.12, 1), W.M.wood); post.position.set(sx, 1.0, -0.05); g.add(post); }
    const label = new Z.S.Mesh(Z.Geo.plane(0.9, 0.22), new THREE.MeshStandardMaterial({ map: sign(def.name, def.label + ' • ' + def.cost, 0xd0a050, 512, 128), roughness: 0.8 }));
    label.position.set(0, 0.95, 0.07); g.add(label);
    const gun = Z.Guns.build(def, 0).group; gun.rotation.y = -Math.PI / 2; gun.position.set(0.35, 1.45, 0.12); gun.scale.setScalar(1.3); g.add(gun);
    // chalk outline glow so it reads from a distance
    const glow = new Z.S.Mesh(Z.Geo.plane(1.7, 0.5), new THREE.MeshBasicMaterial({ map: Z.T.soft, color: new Z.M.Color(1.2, 0.9, 0.5), transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false })); glow.position.set(0, 1.45, 0.065); g.add(glow);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  // ---------------------------------------------------------------- chalked wall-buys
  // The gun's side silhouette is rasterised from its own parts, traced to an outline, then roughed up into chalk.
  const chalkCache = {};
  function chalkTex(def) {
    if (chalkCache[def.id]) return chalkCache[def.id];
    const w = 1024, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    // 1. mask: the gun's real side silhouette, fitted to the board
    const m = document.createElement('canvas'); m.width = w; m.height = h; const mg = m.getContext('2d');
    const sil = Z.UI.gunSilhouette(def.id), sw = w * 1.15 * Math.min(1, Math.max(0.45, (sil.len || 1) / 1.15)), sh = sw * sil.height / sil.width;
    mg.drawImage(sil, (w - sw) / 2, h * 0.4 - sh / 2, sw, sh);
    // 2. trace: outline pixels and light hatching inside
    const md = mg.getImageData(0, 0, w, h).data, out = g.createImageData(w, h), od = out.data, R = rng(def.id.length * 977 + def.cost);
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : md[(y * w + x) * 4 + 3];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const inside = at(x, y) > 128;
      let edge = false;
      if (inside) for (let k = 2; k <= 10 && !edge; k += 2) edge = at(x + k, y) < 128 || at(x - k, y) < 128 || at(x, y + k) < 128 || at(x, y - k) < 128;
      let a = 0;
      if (edge) a = 0.85 + R() * 0.15;
      else if (inside && ((x + y) % 18 < 5)) a = 0.35 + R() * 0.3; // diagonal hatching
      if (a && R() < 0.15) a *= 0.35; // chalk skips on rough plaster
      if (a) { const i = (y * w + x) * 4; od[i] = 235; od[i + 1] = 232; od[i + 2] = 222; od[i + 3] = a * 255; }
    }
    g.putImageData(out, 0, 0);
    // 3. scrawled name and price, slightly crooked
    g.save(); g.translate(w / 2, h * 0.86); g.rotate((R() - 0.5) * 0.06);
    g.font = `bold 76px "Rubik Dirt", "Barlow Condensed", Impact, sans-serif`; g.textAlign = 'center'; g.fillStyle = 'rgba(238,234,224,0.9)';
    g.fillText(`${def.name.toUpperCase()}  ${def.cost}`, 0, 0); g.restore();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + R() * 0.6})`; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 2); }
    // smudges
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(230,226,216,${0.05 + R() * 0.06})`; g.lineWidth = 6 + R() * 14; g.beginPath(); const sx = R() * w, sy = R() * h; g.moveTo(sx, sy); g.lineTo(sx + (R() - 0.5) * 160, sy + (R() - 0.5) * 60); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.generateMipmaps = true;
    return (chalkCache[def.id] = t);
  }
  S.chalkTex = chalkTex;
  function chalkBuy(def, width = 1.9) {
    const g = new Z.S.Group();
    const mat = new THREE.MeshStandardMaterial({ map: chalkTex(def), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, emissive: 0x8a847a, emissiveMap: chalkTex(def) });
    const decal = new Z.S.Mesh(Z.Geo.plane(width, width / 2), mat); decal.position.y = 1.5; decal.renderOrder = 2; g.add(decal);
    g.userData.decal = decal;
    return g;
  }

  function crate() {
    const g = new Z.S.Group(), W = Z.World;
    const box = new Z.S.Mesh(W.boxGeo(1.6, 0.6, 0.8, 1), W.M.crate); box.position.y = 0.3; g.add(box);
    const lid = new Z.S.Group(); lid.position.set(0, 0.6, -0.4); g.add(lid);
    const lm = new Z.S.Mesh(W.boxGeo(1.62, 0.12, 0.82, 1), W.M.crate); lm.position.set(0, 0.06, 0.4); lid.add(lm);
    for (const sx of [-0.7, 0.7]) { const band = new Z.S.Mesh(W.boxGeo(0.08, 0.62, 0.84, 1), M().iron); band.position.set(sx, 0.3, 0); g.add(band); }
    const lbl = new Z.S.Mesh(Z.Geo.plane(0.9, 0.28), new THREE.MeshStandardMaterial({ map: sign('Scavenger Cache', '950', 0x55c0ff, 512, 160), emissive: 0x335577, emissiveIntensity: 0.6 })); lbl.position.set(0, 0.32, 0.405); g.add(lbl);
    const shaft = Z.Geo.cylinder(0.10, 0.34, 26, 16, 6, true); { const Q = shaft.attributes.position.array, C = new Float32Array(Q.length); for (let i = 0; i < Q.length; i += 3) { const k = Math.pow(Math.max(0, 1 - (Q[i + 1] + 13) / 26), 1.6); C[i] = C[i + 1] = C[i + 2] = k; } shaft.setAttribute('color', new Z.S.BufferAttribute(C, 3)); } // bright at the foot, gone by the top
    const beam = new Z.S.Mesh(shaft, new THREE.MeshBasicMaterial({ color: new Z.M.Color(0.4, 0.8, 1.6), vertexColors: true, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    beam.position.y = 13; g.add(beam);
    g.userData.lid = lid;
    g.traverse(o => { if (o.isMesh && o !== beam) o.castShadow = true; });
    return g;
  }
  function bench() {
    const g = new Z.S.Group(), W = Z.World;
    const top = new Z.S.Mesh(W.boxGeo(2.0, 0.08, 0.85, 1), W.M.wood); top.position.y = 0.92; g.add(top);
    for (const x of [-0.92, 0.92]) for (const z of [-0.36, 0.36]) { const leg = new Z.S.Mesh(W.boxGeo(0.08, 0.9, 0.08, 1), M().iron); leg.position.set(x, 0.45, z); g.add(leg); }
    const shelf = new Z.S.Mesh(W.boxGeo(1.9, 0.04, 0.7, 1), W.M.wood); shelf.position.y = 0.25; g.add(shelf);
    const board = new Z.S.Mesh(W.boxGeo(2.0, 1.1, 0.05, 1), W.M.wood); board.position.set(0, 1.55, -0.4); g.add(board);
    const vise = new Z.S.Group(); const vb = new Z.S.Mesh(W.boxGeo(0.18, 0.14, 0.22, 1), M().iron); vb.position.y = 0.07; vise.add(vb);
    const jaw = new Z.S.Mesh(W.boxGeo(0.2, 0.08, 0.04, 1), M().steel || M().iron); jaw.position.set(0, 0.17, 0.08); vise.add(jaw);
    const scr = new Z.S.Mesh(Z.Geo.cylinder(0.012, 0.012, 0.3, 6), M().iron); scr.rotation.x = Math.PI / 2; scr.position.set(0, 0.07, 0.22); vise.add(scr);
    vise.position.set(0.7, 0.96, 0.15); g.add(vise);
    // tools on the pegboard
    for (let i = 0; i < 6; i++) { const t = new Z.S.Mesh(W.boxGeo(0.04, 0.22 + (i % 3) * 0.06, 0.02, 1), M().iron); t.position.set(-0.8 + i * 0.22, 1.6, -0.36); t.rotation.z = (i % 2 ? 0.2 : -0.15); g.add(t); }
    // a stripped rifle lying on the bench
    try { const gn = Z.Guns.build(Z.Guns.byClass.ar[0], 0).group; gn.rotation.set(0, Math.PI / 2, Math.PI / 2); gn.position.set(-0.3, 0.98, 0.1); gn.scale.setScalar(1.0); g.add(gn); } catch (e) {}
    const lamp = new Z.S.Mesh(Z.Geo.cone(0.12, 0.14, 10, 1, true), M().iron); lamp.position.set(-0.6, 1.9, 0.05); g.add(lamp);
    { const arm = new Z.S.Mesh(W.boxGeo(0.02, 0.02, 0.45, 1), M().iron); arm.position.set(-0.6, 1.975, -0.165); g.add(arm); const plate = new Z.S.Mesh(W.boxGeo(0.07, 0.1, 0.02, 1), M().iron); plate.position.set(-0.6, 1.96, -0.37); g.add(plate); } // it hangs from the tool board
    const bulb = new Z.S.Mesh(Z.Geo.sphere(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0, toneMapped: false })); bulb.position.set(-0.6, 1.83, 0.05); g.add(bulb);
    const lbl = new Z.S.Mesh(Z.Geo.plane(1.0, 0.3), new THREE.MeshStandardMaterial({ map: sign('Gunsmith Bench', 'Fit attachments', 0x60a8e0, 512, 160), emissive: 0x204060, emissiveIntensity: 0.7 })); lbl.position.set(0, 2.18, -0.37); g.add(lbl);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function gunSafe() {
    // armored steel weapon safe with brass dial wheel & reinforcement ribs
    const g = new Z.S.Group(), W = Z.World;
    const bodyMat = new THREE.MeshStandardMaterial({ map: Z.T.truck, normalMap: Z.T.truckN, color: new Z.M.Color(0.24, 0.28, 0.22), roughness: 0.55, metalness: 0.72 });
    const body = new Z.S.Mesh(W.boxGeo(0.92, 1.52, 0.68, 1), bodyMat); body.position.y = 0.76; g.add(body);
    const door = new Z.S.Mesh(W.boxGeo(0.80, 1.38, 0.06, 1), M().iron); door.position.set(0, 0.76, 0.35); g.add(door);
    const dial = new Z.S.Mesh(Z.Geo.cylinder(0.08, 0.08, 0.05, 14), M().steel); dial.rotation.x = Math.PI / 2; dial.position.set(0.14, 0.88, 0.40); g.add(dial);
    for (let i = 0; i < 3; i++) { const sp = new Z.S.Mesh(W.boxGeo(0.025, 0.16, 0.025, 1), M().steel); sp.position.set(0.14, 0.88, 0.425); sp.rotation.z = i * Math.PI / 3; g.add(sp); }
    const lbl = new Z.S.Mesh(Z.Geo.plane(0.66, 0.18), new THREE.MeshStandardMaterial({ map: sign('GUN SAFE', 'SCAVENGE', 0x8ea86a, 256, 96), roughness: 0.75 })); lbl.position.set(0, 1.24, 0.385); g.add(lbl);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function toolBox() {
    // mechanic rolling red steel tool cabinet
    const g = new Z.S.Group(), W = Z.World;
    const redMat = new THREE.MeshStandardMaterial({ map: Z.T.truck, normalMap: Z.T.truckN, color: new Z.M.Color(0.68, 0.16, 0.12), roughness: 0.48, metalness: 0.62 });
    const cab = new Z.S.Mesh(W.boxGeo(0.98, 1.04, 0.56, 1), redMat); cab.position.y = 0.54; g.add(cab);
    for (let i = 0; i < 4; i++) { const h = new Z.S.Mesh(W.boxGeo(0.76, 0.035, 0.04, 1), M().steel); h.position.set(0, 0.24 + i * 0.22, 0.295); g.add(h); }
    const top = new Z.S.Mesh(W.boxGeo(1.02, 0.05, 0.60, 1), M().iron); top.position.y = 1.08; g.add(top);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function traderOutpost() {
    // Fortified Daytime-Only Trader Outpost with movable night security shutter & lantern
    const g = new Z.S.Group(), W = Z.World;
    const wallMat = new THREE.MeshStandardMaterial({ map: Z.T.truck, normalMap: Z.T.truckN, color: new Z.M.Color(0.36, 0.34, 0.28), roughness: 0.72, metalness: 0.45 });
    const awnMat = new THREE.MeshStandardMaterial({ map: Z.T.rag, color: new Z.M.Color(0.55, 0.24, 0.14), roughness: 0.9 });
    // Fortified timber & sheet-metal booth
    const back = new Z.S.Mesh(W.boxGeo(3.2, 2.7, 0.18, 0.5), wallMat); back.position.set(0, 1.35, -1.15); g.add(back);
    for (const sx of [-1.52, 1.52]) { const sw = new Z.S.Mesh(W.boxGeo(0.18, 2.7, 2.4, 0.5), wallMat); sw.position.set(sx, 1.35, 0); g.add(sw); }
    const roof = new Z.S.Mesh(W.boxGeo(3.6, 0.14, 3.0, 0.5), M().iron); roof.position.set(0, 2.74, 0.1); roof.rotation.x = 0.08; g.add(roof);
    const counter = new Z.S.Mesh(W.boxGeo(3.0, 1.05, 0.62, 0.5), W.M.wood); counter.position.set(0, 0.525, 0.92); g.add(counter);
    const awning = new Z.S.Mesh(W.boxGeo(3.5, 0.06, 1.15, 0.5), awnMat); awning.position.set(0, 2.52, 1.52); awning.rotation.x = 0.28; g.add(awning);
    // Movable corrugated steel security shutter (drops down to lock shop at night!)
    const shutter = new Z.S.Mesh(W.boxGeo(2.88, 1.48, 0.08, 0.5), M().iron);
    shutter.position.set(0, 2.45, 1.05); shutter.scale.y = 0.12; g.add(shutter);
    g.userData.shutter = shutter;
    // Hanging warm shop bulb + glowing Trader sign
    const bulb = new Z.S.Mesh(Z.Geo.sphere(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: new Z.M.Color(3.2, 2.4, 1.2), toneMapped: false }));
    bulb.position.set(0, 2.38, 1.35); g.add(bulb); g.userData.bulb = bulb;
    const lbl = new Z.S.Mesh(Z.Geo.plane(2.4, 0.48), new THREE.MeshStandardMaterial({ map: sign('TRADER OUTPOST', 'OPEN 06:00 - 22:00 · BOUNTIES & GEAR', 0xffb648, 512, 128), emissive: 0xffaa38, emissiveIntensity: 0.45, roughness: 0.5 }));
    lbl.position.set(0, 3.08, 1.25); g.add(lbl);
    { const bd = new Z.S.Mesh(W.boxGeo(2.46, 0.54, 0.03, 0.8), W.M.wood); bd.position.set(0, 3.08, 1.232); g.add(bd); for (const sx of [-0.9, 0.9]) { const po = new Z.S.Mesh(W.boxGeo(0.05, 0.66, 0.05, 1), M().iron); po.position.set(sx, 2.98, 1.195); g.add(po); } } // on a board, on two posts from the roof
    // Stacked supply crates inside booth
    const cr = new Z.S.Mesh(W.boxGeo(0.7, 0.7, 0.7, 1), W.M.crate); cr.position.set(-0.9, 0.35, -0.4); g.add(cr);
    const cr2 = new Z.S.Mesh(W.boxGeo(0.55, 0.55, 0.55, 1), W.M.crate); cr2.position.set(0.85, 0.28, -0.45); g.add(cr2);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function worldGun(def, broken) {
    // Physical 3D scavenged weapon lying flat on the ground/table (Broken OR Low-Ammo!)
    const g = new Z.S.Group();
    const gun = Z.Guns.build(def, 0).group;
    gun.rotation.set(0, Math.random() * 6.28, Math.PI / 2);
    gun.position.y = 0.08;
    gun.scale.setScalar(1.12);
    g.add(gun);
    const shine = new Z.S.Sprite(new THREE.SpriteMaterial({
      map: Z.T.soft,
      color: broken ? 0xff6a3a : 0xffd26a,
      transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    shine.scale.setScalar(0.85); shine.position.y = 0.22; g.add(shine);
    return g;
  }
  function medCabinet() {
    // weathered wall/floor field medical supply crate
    const g = new Z.S.Group(), W = Z.World;
    const wMat = new THREE.MeshStandardMaterial({ map: Z.T.truck, normalMap: Z.T.truckN, color: new Z.M.Color(0.84, 0.84, 0.80), roughness: 0.62, metalness: 0.3 });
    const rMat = new THREE.MeshStandardMaterial({ color: 0xb8241e, roughness: 0.6 });
    const box = new Z.S.Mesh(W.boxGeo(0.84, 0.92, 0.48, 1), wMat); box.position.y = 0.46; g.add(box);
    const c1 = new Z.S.Mesh(W.boxGeo(0.32, 0.09, 0.02, 1), rMat); c1.position.set(0, 0.54, 0.25); g.add(c1);
    const c2 = new Z.S.Mesh(W.boxGeo(0.09, 0.32, 0.02, 1), rMat); c2.position.set(0, 0.54, 0.25); g.add(c2);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function forge(surv) {
    const g = new Z.S.Group(), W = Z.World;
    const base = new Z.S.Mesh(W.boxGeo(1.8, 1.0, 1.1, 1), W.M.brick); base.position.y = 0.5; g.add(base);
    const anvil = new Z.S.Mesh(W.boxGeo(0.7, 0.25, 0.3, 1), M().iron); anvil.position.set(0, 1.15, 0); g.add(anvil);
    const horn = new Z.S.Mesh(Z.Geo.cone(0.12, 0.4, 10), M().iron); horn.rotation.z = Math.PI / 2; horn.position.set(-0.55, 1.18, 0); g.add(horn);
    const hood = new Z.S.Mesh(Z.Geo.cone(0.9, 0.8, 4, 1, true), M().iron); hood.position.set(0.3, 2.4, -0.2); hood.rotation.y = Math.PI / 4; g.add(hood);
    const pipe = new Z.S.Mesh(Z.Geo.cylinder(0.15, 0.15, 1.6, 10), M().iron); pipe.position.set(0.3, 3.5, -0.2); g.add(pipe);
    const coals = new Z.S.Mesh(Z.Geo.box(0.8, 0.05, 0.5), W.M.ember); coals.position.set(0.35, 1.02, 0.25); g.add(coals);
    const lbl = new Z.S.Mesh(Z.Geo.plane(1.0, 0.3), new THREE.MeshStandardMaterial({ map: sign('The Forge', surv ? 'Craft Upgrade' : 'Upgrade 5000', surv ? 0xd88838 : 0xb05cff, 512, 160), emissive: surv ? 0x552a0c : 0x442266, emissiveIntensity: 0.7 })); lbl.position.set(0, 0.6, 0.56); g.add(lbl);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function lootBag(tier) {
    const W = Z.World, g = new Z.S.Group();
    const kinds = tier >= 2 ? 'case' : tier === 1 ? 'box' : 'bag';
    let m = Z.Furn && Z.Furn.loot(tier); // polish 1: a duffel, a supply box or a hard case
    if (m) { /* made */ } else if (kinds === 'case') { m = new Z.S.Mesh(W.boxGeo(0.6, 0.22, 0.4, 1), new THREE.MeshStandardMaterial({ map: Z.T.polymer, normalMap: Z.T.polymerN, color: new Z.M.Color(0.6, 0.55, 0.3), roughness: 0.6 })); m.position.y = 0.11; }
    else if (kinds === 'box') { m = new Z.S.Mesh(W.boxGeo(0.5, 0.3, 0.35, 1), W.M.crate); m.position.y = 0.15; }
    else { m = new Z.S.Mesh(Z.Geo.sphere(0.25, 10, 8), new THREE.MeshStandardMaterial({ map: Z.T.rag, normalMap: Z.T.ragN, color: 0x6a6450, roughness: 1 })); m.scale.set(1.1, 0.7, 0.8); m.position.y = 0.16; }
    m.castShadow = true; g.add(m);
    const shine = new Z.S.Sprite(new THREE.SpriteMaterial({ map: Z.T.soft, color: tier >= 2 ? 0xffcc55 : tier === 1 ? 0x88ccff : 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); shine.scale.setScalar(0.9); shine.position.y = 0.3; g.add(shine);
    return g;
  }
  function barricade(width) {
    const W = Z.World, g = new Z.S.Group();
    for (let i = 0; i < 4; i++) { const p = new Z.S.Mesh(W.boxGeo(width + 0.3, 0.2, 0.06, 1), W.M.wood); p.position.set((Math.random() - 0.5) * 0.1, 0.5 + i * 0.45, 0); p.rotation.z = (Math.random() - 0.5) * 0.35; p.castShadow = true; g.add(p); }
    const lbl = new Z.S.Mesh(Z.Geo.plane(0.8, 0.22), new THREE.MeshStandardMaterial({ map: sign('Clear', 'barricade', 0xd0a050, 512, 140) })); lbl.position.set(0, 1.6, 0.05); g.add(lbl);
    return g;
  }

  // ---------------------------------------------------------------- per-chunk population
  S.lootBag = (t) => lootBag(t);
  // what was put down where the stairs are lies on the step, not in the air over it
  const onStep = (st, L) => { if (L.rest != null) return st; const W = Z.World, g = W.groundAt(st.pos.x, st.pos.z, st.pos.y + 0.25); if (W.gcol && W.gcol.t === 'r' && st.pos.y - g > 0.08 && st.pos.y - g < 3.4) st.pos.y = st.mesh.position.y = g; return st; };
  // a loot spot that is not tied to a chunk (dropped by zombies)
  S.addLoot = (pos, tier = 0) => { const st = { id: 'd' + Math.random().toString(36).slice(2), kind: 'loot', pos: pos.clone(), tier, r: 1.6, dropped: true }; st.mesh = lootBag(tier); st.mesh.scale.setScalar(0.8); st.mesh.position.copy(pos); st.mesh.rotation.y = Math.random() * 6; Z.World.scene.add(st.mesh); S.list.push(st); return st; };
  // deterministic "one per region" placement: the chosen chunk of each n x n region
  const SHELF = new Set(['worldgun', 'gunsafe', 'toolbox', 'medbox', 'ammo', 'bench', 'forge', 'rack', 'loot']); // they stand still until someone opens them (batch.js)
  const regionPick = (cx, cz, n, salt) => {
    const rx = Math.floor(cx / n), rz = Math.floor(cz / n);
    const rr = rng(((rx * 73856093) ^ (rz * 19349663) ^ (salt * 83492791) ^ ((Z.World.theme ? Z.World.theme.seed | 0 : 0) * 2654435761)) >>> 0);
    return (cx - rx * n) === ((rr() * n) | 0) && (cz - rz * n) === ((rr() * n) | 0);
  };
  S.regionPick = regionPick;
  // A generator: chunk streaming runs it a station at a time (each yield is a point where it may pause until the
  // next frame). S.populateChunk does the whole chunk in one go.
  S.populateChunkGen = function* (c, r) {
    const W = Z.World, game = Z.Game;
    const surv = !!(game && game.activeRuleset === 'survival');
    c.stations = [];
    const add = (st) => { st.chunk = c; c.stations.push(st); S.list.push(st); if (Z.Batch && SHELF.has(st.kind)) { if (!st.mesh.userData.cullDist) st.mesh.userData.cullDist = st.kind === 'worldgun' ? 45 : 80; Z.Batch.shelve(c, st.mesh, st.pos.x, st.pos.y, st.pos.z); } else W.scene.add(st.mesh); return st; };
    const start = c.cx === 0 && c.cz === 0;
    let si = 0;
    for (const sl of c.slots) {
      const id = c.key + ':s' + si++;
      let kind;
      if (surv) {
        // SURVIVAL: ZERO perk machines, ZERO wall-buys, ZERO mystery boxes!
        // Chunk (0,0) spawns 1 Trader Outpost (daytime shop & bounties), 1 Workbench, 1 Scavenged World Gun & 1 Tool/Med cache!
        if (start) kind = ['trader', 'worldgun', 'bench', 'toolbox'][si - 1] || 'none';
        else if (si === 1 && regionPick(c.cx, c.cz, 4, 151)) kind = 'trader';
        else if (si === 1 && regionPick(c.cx, c.cz, 4, 202)) kind = 'forge';
        else { const x = r(); kind = x < 0.26 ? 'worldgun' : x < 0.44 ? 'gunsafe' : x < 0.64 ? 'toolbox' : x < 0.78 ? 'medbox' : x < 0.86 ? 'bench' : x < 0.92 ? 'ammo' : 'none'; }
      } else {
        // FULL ARCADE MODE: Perk machines, Weapon racks, Mystery Cache, Forge & Gunsmith Bench!
        if (start) kind = ['rack', 'perk', 'bench', 'crate', 'rack'][si - 1] || 'none';
        else if (si === 1 && regionPick(c.cx, c.cz, 3, 101)) kind = 'crate';
        else if (si === 1 && regionPick(c.cx, c.cz, 4, 202)) kind = 'forge';
        else { const x = r(); kind = x < 0.32 ? 'perk' : x < 0.56 ? 'rack' : x < 0.64 ? 'crate' : x < 0.68 ? 'forge' : x < 0.78 ? 'bench' : x < 0.88 ? 'ammo' : 'none'; }
      }
      if (kind === 'none') continue;
      if ((kind === 'gunsafe' || kind === 'toolbox' || kind === 'medbox' || kind === 'worldgun') && S.searched.has(id)) continue;
      let mesh, st = { id, kind, pos: new Z.M.Vector3(sl.x, sl.y, sl.z), rot: sl.rot, r: kind === 'trader' ? 3.9 : 2.1 };
      if (kind === 'perk') { const p = S.PERKS[(r() * S.PERKS.length) | 0]; st.perk = p; mesh = perkMachine(p); st.cost = p.cost; c.emitters.push({ x: sl.x, y: sl.y + 2.6, z: sl.z, color: lc(p.color), i: 2.4, d: 9, flick: 0.03, always: true }); W.emitters.push(c.emitters[c.emitters.length - 1]); st.jingleT = r() * 30; }
      else if (kind === 'rack') { const pool = start ? Z.Guns.DEFS.filter(d => d.rarity === 0) : Z.Guns.DEFS.filter(d => d.rarity <= 2); const d = pool[(r() * pool.length) | 0]; st.def = d; st.cost = d.cost; mesh = rack(d); }
      else if (kind === 'crate') { mesh = crate(); st.cost = 950; st.state = 'idle'; }
      else if (kind === 'bench') { mesh = bench(); st.cost = 0; c.emitters.push({ x: sl.x, y: sl.y + 1.9, z: sl.z, color: lc(0xffd8a0), i: 1.2, d: 6, flick: 0.02, always: true }); W.emitters.push(c.emitters[c.emitters.length - 1]); }
      else if (kind === 'forge') { mesh = forge(surv); st.cost = 5000; st.survForge = surv; c.fires.push(new Z.M.Vector3(sl.x, sl.y + 1.05, sl.z)); W.fires.push(c.fires[c.fires.length - 1]); }
      else if (kind === 'trader') {
        mesh = traderOutpost();
        const em = { x: sl.x, y: sl.y + 2.4, z: sl.z, color: lc(0xffb648), i: 2.6, d: 14, flick: 0.02, always: true };
        c.emitters.push(em); W.emitters.push(em); st.emitter = em;
        S.traders.push(st);
      }
      else if (kind === 'worldgun') {
        // Spread ALL 156 weapons naturally across the survival map as Broken (~45%) or Low/Dry Ammo (~55%)!
        const def = Z.Guns.DEFS[(r() * Z.Guns.DEFS.length) | 0];
        st.def = def; st.broken = r() < 0.45; st.ammoFrac = st.broken ? 0 : (r() < 0.4 ? 0 : 0.15 + r() * 0.30);
        mesh = worldGun(def, st.broken);
      }
      else if (kind === 'gunsafe') { mesh = gunSafe(); st.tier = start ? 1 : (r() < 0.35 ? 2 : 1); }
      else if (kind === 'toolbox') { mesh = toolBox(); st.tier = 1; }
      else if (kind === 'medbox') { mesh = medCabinet(); st.tier = 1; }
      else if (kind === 'ammo') { mesh = new Z.S.Group(); for (let i = 0; i < 3; i++) { const b = new Z.S.Mesh(W.boxGeo(0.5, 0.28, 0.3, 1), new THREE.MeshStandardMaterial({ map: Z.T.polymer, color: new Z.M.Color(0.35, 0.4, 0.25), roughness: 0.7 })); b.position.set((i - 1) * 0.55, 0.14 + (i === 1 ? 0.28 : 0), 0); b.castShadow = true; mesh.add(b); } st.cost = 0; }
      mesh.position.copy(st.pos); mesh.rotation.y = sl.rot;
      st.mesh = mesh;
      if (kind !== 'worldgun') {
        // Exact rotated OBB dimensions matching each station's real 3D mesh footprint!
        const DIMS = {
          trader:  [3.25, 2.35, 2.75, 'metal'],
          bench:   [2.05, 0.90, 1.85, 'wood'],
          rack:    [1.92, 0.48, 2.15, 'wood'],
          crate:   [1.65, 0.85, 0.95, 'metal'],
          forge:   [1.82, 1.15, 2.10, 'stone'],
          perk:    [1.05, 0.85, 2.35, 'metal'],
          gunsafe: [0.96, 0.72, 1.68, 'metal'],
          toolbox: [1.02, 0.60, 1.25, 'metal'],
          medbox:  [0.88, 0.52, 1.38, 'metal'],
          ammo:    [1.65, 0.42, 0.62, 'metal'],
        };
        const dm = DIMS[kind] || [1.2, 1.2, 1.8, 'wood'];
        st.col = W.addCol(W.makeOBB(sl.x, sl.z, dm[0], dm[1], sl.rot, sl.y, sl.y + dm[2], dm[3], { station: st }), c.cols);
      }
      add(st);
      yield;
    }
    // chalked wall-buys on outside walls of buildings (ARCADE MODE ONLY — zero wall-buys in Survival!)
    if (!surv) {
      const wpool = Z.Guns.DEFS.filter(d => d.rarity <= 2);
      for (const b of c.buildings) {
        if (!b.wallSpots || !b.wallSpots.length || r() > (start ? 1 : 0.42)) continue;
        const sp = b.wallSpots[(r() * b.wallSpots.length) | 0];
        const def = (start ? Z.Guns.DEFS.filter(d => d.rarity === 0) : wpool)[(r() * (start ? Z.Guns.DEFS.filter(d => d.rarity === 0).length : wpool.length)) | 0];
        const [wx, wz] = b.toW(sp.lx, sp.lz), [px, pz] = b.toW(sp.lx + sp.nx * 0.9, sp.lz + sp.nz * 0.9);
        const st = { id: c.key + ':w' + b.key + sp.lx.toFixed(1) + sp.lz.toFixed(1), kind: 'rack', wall: true, def, cost: def.cost, pos: new Z.M.Vector3(px, b.base, pz), r: 2.0 };
        st.mesh = chalkBuy(def, Math.min(1.9, sp.L - 0.08)); st.mesh.position.set(wx, b.base, wz); st.mesh.rotation.y = b.theta + Math.atan2(sp.nx, sp.nz);
        add(st);
        yield;
      }
    }
    // loot spots (in buildings, sites and around — in Survival Mode, ~28% of indoor/world loot spots spawn physical scavenged World Guns!)
    let li = 0;
    for (const L of c.loot) {
      const id = c.key + ':l' + li++;
      if (S.searched.has(id) || r() < (surv ? 0.14 : 0.35)) continue;
      const y = L.y != null ? L.y : W.heightAt(L.x, L.z);
      if (surv && r() < 0.28) {
        const def = Z.Guns.DEFS[(r() * Z.Guns.DEFS.length) | 0];
        const broken = r() < 0.48;
        const ammoFrac = broken ? 0 : (r() < 0.45 ? 0 : 0.15 + r() * 0.30);
        const st = { id, kind: 'worldgun', def, broken, ammoFrac, pos: new Z.M.Vector3(L.x, y, L.z), r: 1.7 };
        st.mesh = worldGun(def, broken); st.mesh.position.copy(st.pos); if (L.rest != null) st.mesh.position.y = L.rest;
        add(onStep(st, L));
        yield;
      } else {
        const st = { id, kind: 'loot', pos: new Z.M.Vector3(L.x, y, L.z), tier: L.tier || 0, r: 1.6 };
        st.mesh = lootBag(st.tier); st.mesh.position.copy(st.pos); if (L.rest != null) st.mesh.position.y = L.rest; st.mesh.rotation.y = r() * 6;
        add(onStep(st, L));
      }
    }
    // paid barricades removed: every building is open from the start
    for (const b of (false ? c.buildings : [])) {
      if (!b.doors.length || r() > 0.4) continue;
      const d = b.doors[0], id = c.key + ':b' + b.key;
      if (S.opened.has(id)) continue;
      const mx = (d.x + d.inside[0]) / 2, mz = (d.z + d.inside[1]) / 2, y = b.base;
      const st = { id, kind: 'barricade', pos: new Z.M.Vector3(mx, y, mz), cost: 750 + ((r() * 4) | 0) * 250, r: 2.2, building: b };
      st.mesh = barricade(1.3); st.mesh.position.copy(st.pos); st.mesh.rotation.y = Math.atan2(d.inside[0] - d.x, d.inside[1] - d.z);
      st.col = W.addCol({ t: 'c', x: mx, z: mz, r: 0.75, y0: y, y1: y + 2.4, mat: 'wood' }, c.cols);
      add(st);
      b.locked = true; b.lockId = id;
    }
  };
  // round 11i: loot on a tower floor that was furnished after its block (the tag keeps what you searched searched)
  S.addFloorLoot = (c, list, tag) => {
    const W = Z.World, game = Z.Game, surv = !!(game && game.activeRuleset === 'survival'), r = Z.rng((W.hash(c.cx, c.cz, 0x10a) ^ (parseInt(tag.slice(1), 10) * 7919)) | 0);
    if (!c.stations) c.stations = [];
    const add = (st) => { st.chunk = c; c.stations.push(st); S.list.push(st); W.scene.add(st.mesh); };
    list.forEach((L, i) => {
      const id = c.key + ':' + tag + '_' + i, skip = r() < (surv ? 0.14 : 0.35), gun = surv && r() < 0.28, k = r(), broken = r() < 0.48, am = r();
      if (S.searched.has(id) || skip) return;
      if (gun) { const def = Z.Guns.DEFS[(k * Z.Guns.DEFS.length) | 0], st = { id, kind: 'worldgun', def, broken, ammoFrac: broken || am < 0.45 ? 0 : 0.15 + am * 0.3, pos: new Z.M.Vector3(L.x, L.y, L.z), r: 1.7 }; st.mesh = worldGun(def, broken); st.mesh.position.copy(st.pos); if (L.rest != null) st.mesh.position.y = L.rest; add(onStep(st, L)); }
      else { const st = { id, kind: 'loot', pos: new Z.M.Vector3(L.x, L.y, L.z), tier: L.tier || 0, r: 1.6 }; st.mesh = lootBag(st.tier); st.mesh.position.copy(st.pos); if (L.rest != null) st.mesh.position.y = L.rest; st.mesh.rotation.y = k * 6; add(onStep(st, L)); }
    });
  };
  S.populateChunk = (c, r) => { const g = S.populateChunkGen(c, r); while (!g.next().done); };
  // take a station's model out of the world and free its GPU buffers (crash fix: these used to stay on the GPU)
  S.drop = (m) => { if (!m) return; if (m.parent) m.parent.remove(m); Z.disposeObj(m); };
  S.unloadChunk = (c) => {
    if (!c.stations) return;
    for (const st of c.stations) {
      S.drop(st.mesh);
      if (st.col) { Z.World.removeCol(st.col); st.col = null; }
    }
    S.list = S.list.filter(s => s.chunk !== c && !(s.dropped && s.used));
    S.traders = S.traders.filter(s => s.chunk !== c);
  };

  // ---------------------------------------------------------------- interaction
  S.nearest = (p, look) => {
    let best = null, bd = 1e9;
    for (const st of S.list) {
      if (st.used) continue;
      const d = Math.hypot(st.pos.x - p.x, st.pos.z - p.z);
      if (d > st.r || Math.abs(st.pos.y - p.y) > 2.2) continue;
      // prefer what the player is looking at
      const dir = _v.set(st.pos.x - p.x, 0, st.pos.z - p.z).normalize();
      const score = d - (look ? Math.max(0, dir.dot(look)) * 1.2 : 0);
      if (score < bd) { bd = score; best = st; }
    }
    for (const pk of S.pickups) if (pk.kind === 'drop' && pk.mesh.position.distanceTo(p) < 1.8) return pk;
    return best;
  };
  S.prompt = (st, game) => {
    switch (st.kind) {
      case 'perk': return game.perks.has(st.perk.id) ? `${st.perk.name}: you have this` : game.perks.size >= game.perkSlots ? `${st.perk.name}: no free perk slots (${game.perkSlots})` : `Hold F to drink ${st.perk.name} [${game.price(st.cost)}]  ·  ${st.perk.desc}`;
      case 'rack': { const own = game.findGun(st.def.id); return own ? `Hold F for ${st.def.name} ammo [${game.price(Math.round(st.cost / 2))}]` : `Hold F to buy ${st.def.name} (${st.def.label}) [${game.price(st.cost)}]${st.wall ? ' · wall-buy' : ''}`; }
      case 'crate': return st.state === 'ready' ? `Hold F to take ${st.offer.def.name}` : st.state === 'spinning' ? '' : `Hold F to open the Scavenger Cache [${game.price(950)}]`;
      case 'forge': { const w = game.weapon(); return w ? (w.tier >= 3 ? 'This gun is fully forged' : st.survForge ? `Hold F to smelt-upgrade ${w.name} [3 Scrap + 2 Gun Parts]` : `Hold F to forge ${w.name} [${game.price(w.tier ? 2500 : 5000)}]`) : ''; }
      case 'bench': return 'Hold F to use the Gunsmith Bench (fit attachments)';
      case 'trader': return S.isTraderOpen() ? 'Hold F to open Trader Outpost (Quests, Bounties, Shop & Gun Repair)' : 'Trader Outpost CLOSED for the night (Reopens at 06:00 dawn)';
      case 'worldgun': return `Hold F to scavenge ${st.def.name} (${st.broken ? 'BROKEN — needs repair' : st.ammoFrac > 0 ? 'Low Ammo' : 'Empty — needs ammo'})`;
      case 'gunsafe': return 'Hold F to pry open the Gun Safe (weapons, ammo & optics)';
      case 'toolbox': return 'Hold F to search the Mechanic Tool Cabinet (parts, tools & repair kits)';
      case 'medbox': return 'Hold F to open the Medical Supply Crate (antibiotics, medkits & water)';
      case 'ammo': return 'Hold F to restock ammo for every gun (free, once)';
      case 'loot': return `Hold F to search ${['the bag', 'the crate', 'the case'][Math.min(2, st.tier)]}`;
      case 'barricade': return `Hold F to clear the barricade [${game.price(st.cost)}]`;
      case 'drop': return 'Hold F to open the supply drop';
      case 'extract': return '';
    }
    return '';
  };
  S.holdTime = (st) => (st.kind === 'gunsafe' ? 1.8 : st.kind === 'toolbox' || st.kind === 'medbox' ? 1.1 : st.kind === 'loot' ? 0.9 + st.tier * 0.4 : st.kind === 'drop' ? 2.5 : st.kind === 'barricade' ? 1.0 : 0.45);
  S.use = (st, game) => {
    const A = Z.Audio; if (st.mesh && st.mesh.parent && st.mesh.parent.userData.shelf) Z.World.scene.add(st.mesh); // off its shelf: it may open or change
    switch (st.kind) {
      case 'perk': {
        if (game.perks.has(st.perk.id) || game.perks.size >= game.perkSlots) return A.deny();
        if (!game.spend(st.cost)) return A.deny();
        game.addPerk(st.perk.id); A.jingle(S.PERKS.indexOf(st.perk) * 7919 + 17, st.pos); return;
      }
      case 'rack': {
        const own = game.findGun(st.def.id);
        if (own) { if (!game.spend(Math.round(st.cost / 2))) return A.deny(); own.mag = own.magSize; own.reserve = own.magSize * own.def.mags * (game.mods.ammoMul || 1); A.buy(); return; }
        if (!game.spend(st.cost)) return A.deny();
        game.giveGun(Z.Guns.make(st.def.id)); A.buy(); return;
      }
      case 'crate': {
        if (st.state === 'ready') { game.giveGun(Z.Guns.make(st.offer.def.id, st.offer.tier)); A.buy(); st.state = 'idle'; st.mesh.remove(st.offer.mesh); st.mesh.userData.lid.rotation.x = 0; st.uses = (st.uses || 0) + 1; if (st.uses > 4 + Math.random() * 4) { st.used = true; if (st.col) { Z.World.removeCol(st.col); st.col = null; } game.banner('The cache crumbles away', ''); setTimeout(() => S.drop(st.mesh), 600); } return; }
        if (st.state !== 'idle') return;
        if (!game.spend(950)) return A.deny();
        st.state = 'spinning'; A.crate();
        const lid = st.mesh.userData.lid; lid.rotation.x = -1.2;
        const show = { mesh: null, def: null, tier: 0 };
        let n = 0; const luck = game.mods.crateLuck || 0;
        const pickDef = () => { const pool = Z.Guns.DEFS; const wts = pool.map(d => [1.6, 1.3, 1.0 + luck, 0.6 + luck * 1.5][d.rarity]); let s = wts.reduce((a, b) => a + b, 0), x = Math.random() * s; for (let i = 0; i < pool.length; i++) { x -= wts[i]; if (x <= 0) return pool[i]; } return pool[0]; };
        const tick = () => {
          if (show.mesh) st.mesh.remove(show.mesh);
          show.def = pickDef(); show.tier = Math.random() < (game.mods.crateForged || 0) ? 1 : 0;
          show.mesh = Z.Guns.build(show.def, show.tier).group; show.mesh.rotation.y = Math.PI / 2; show.mesh.position.set(0, 0.8 + n * 0.02, 0); st.mesh.add(show.mesh);
          n++;
          if (n < 22) setTimeout(tick, 70 + n * n * 0.6); else { st.state = 'ready'; st.offer = show; A.buy(); st.expire = 9; }
        };
        tick(); return;
      }
      case 'forge': {
        const w = game.weapon(); if (!w || w.tier >= 3) return A.deny();
        if (st.survForge) {
          const h = game.have();
          if ((h.scrap || 0) < 3 || (h.parts || 0) < 2) { game.msg('Need 3 Scrap Metal & 2 Gun Parts to smelt-upgrade'); return A.deny(); }
          game.consume({ scrap: 3, parts: 2 });
        } else {
          if (!game.spend(w.tier ? 2500 : 5000)) return A.deny();
        }
        w.tier++; Z.Guns.applyTier(w); w.mag = w.magSize; w.reserve = w.magSize * w.def.mags * 1.5; game.refreshGun(); A.powerup(); game.banner(w.name, 'Forged at the anvil'); return;
      }
      case 'gunsafe':
      case 'toolbox':
      case 'medbox':
        st.used = true; S.searched.add(st.id); game.lootFrom(st); return;
      case 'worldgun': {
        st.used = true; S.searched.add(st.id); S.drop(st.mesh);
        game.pickupWorldGun && game.pickupWorldGun(st.def, st.broken, st.ammoFrac);
        return;
      }
      case 'trader': {
        if (!S.isTraderOpen()) { game.msg('Locked. They open at 06:00.'); return A.deny(); }
        game.openTrader && game.openTrader(st);
        return;
      }
      case 'ammo': for (const w of game.guns) if (w) { w.mag = w.magSize; w.reserve = w.magSize * w.def.mags * (game.mods.ammoMul || 1); } game.grenades = Math.max(game.grenades, game.maxGrenades); st.used = true; st.mesh.visible = false; if (st.col) { Z.World.removeCol(st.col); st.col = null; } A.pickup(); return;
      case 'loot': st.used = true; S.searched.add(st.id); S.drop(st.mesh); game.lootFrom(st); return;
      case 'barricade': {
        if (!game.spend(st.cost)) return A.deny();
        st.used = true; S.opened.add(st.id); Z.World.removeCol(st.col); st.building.locked = false; A.thud(st.pos, 1.3); Z.FX.dirtBurst(st.pos, 0.6);
        // planks fall
        st.mesh.children.forEach((p, i) => { p.userData.v = new Z.M.Vector3((Math.random() - 0.5) * 2, 2 + Math.random() * 2, 2 + Math.random()); });
        st.falling = 1.5; game.addXP(25); return;
      }
      case 'drop': st.used = true; game.openDrop(st); return;
      case 'bench': game.openBench && game.openBench(st); return;
    }
  };

  // a bag, a box or a gun lying upstairs or on a table: when what is under it goes, it drops to whatever is below
  const falling = []; S.falling = falling;
  S.wakeNear = (x, z, r, y0, y1) => { for (const st of S.list) if ((st.kind === 'loot' || st.kind === 'worldgun') && !st.used && st.mesh && Math.abs(st.pos.x - x) < r && Math.abs(st.pos.z - z) < r && st.mesh.position.y >= y0 - 0.2 && st.mesh.position.y <= y1) { st.look = 1.6; if (!falling.includes(st)) { st.fv = 0; falling.push(st); } } };
  function drop(dt) {
    const W = Z.World; for (let i = falling.length - 1; i >= 0; i--) {
      const st = falling[i]; if (st.used || !st.mesh || !st.mesh.parent) { falling.splice(i, 1); continue; } const m = st.mesh.position, g = W.groundAt(st.pos.x, st.pos.z, m.y - 0.34);
      if (g > m.y - 0.07) { if (st.fv > 0.5) Z.Audio && Z.Audio.thud && Z.Audio.thud(st.pos, 0.5); if (st.fv) { const d = g - m.y; m.y += d; st.pos.y += d; } st.fv = 0; if ((st.look -= dt) < 0) falling.splice(i, 1); continue; }
      if (!st.fv && st.mesh.parent.userData.shelf) W.scene.add(st.mesh); st.look = 1.6; st.fv = Math.min(18, st.fv + 9.81 * dt); const d = Math.min(st.fv * dt + 0.001, m.y - g); m.y -= d; st.pos.y -= d; st.mesh.updateMatrixWorld && st.mesh.updateMatrixWorld(true);
    }
  }
  // ---------------------------------------------------------------- per-frame (crate timeouts, jingles, falling planks, pickups)
  S.update = (dt, game, t) => {
    const P = game.P; if (falling.length) drop(dt);
    for (const st of S.list) {
      if (st.kind === 'crate' && st.state === 'ready') { st.offer.mesh.rotation.y += dt; st.expire -= dt; if (st.expire <= 0) { st.mesh.remove(st.offer.mesh); st.state = 'idle'; st.mesh.userData.lid.rotation.x = 0; } }
      if (st.kind === 'perk') { st.jingleT -= dt; if (st.jingleT <= 0) { st.jingleT = 40 + Math.random() * 40; if (st.pos.distanceTo(P.pos) < 14) Z.Audio.jingle(S.PERKS.indexOf(st.perk) * 7919 + 17, st.pos); } }
      if (st.falling > 0) { st.falling -= dt; st.mesh.children.forEach(p => { if (!p.userData.v) return; p.userData.v.y -= 9.8 * dt; p.position.addScaledVector(p.userData.v, dt); p.rotation.x += dt * 3; }); if (st.falling <= 0) S.drop(st.mesh); }
      if (st.kind === 'loot' && !st.used) { const s = st.mesh.children[1]; if (s) s.material.opacity = 0.25 + Math.sin(t * 3 + st.pos.x) * 0.12; }
      if (st.kind === 'worldgun' && !st.used) { const s = st.mesh.children[1]; if (s) s.material.opacity = 0.26 + Math.sin(t * 3.5 + st.pos.x) * 0.14; }
      if (st.kind === 'trader' && st.mesh) {
        const open = S.isTraderOpen();
        const sh = st.mesh.userData.shutter;
        if (sh) {
          const wantS = open ? 0.12 : 1.0, wantY = open ? 2.45 : 1.78;
          sh.scale.y += (wantS - sh.scale.y) * Math.min(1, dt * 4);
          sh.position.y += (wantY - sh.position.y) * Math.min(1, dt * 4);
        }
        if (st.mesh.userData.bulb) st.mesh.userData.bulb.visible = open;
        if (st.emitter) st.emitter.i = open ? 2.6 : 0.25;
      }
    }
    // power-ups and supply drops
    for (let i = S.pickups.length - 1; i >= 0; i--) {
      const pk = S.pickups[i];
      if (pk.kind === 'power') {
        pk.t -= dt; pk.mesh.rotation.y += dt * 2; pk.mesh.position.y = pk.y + 0.9 + Math.sin(t * 3) * 0.15;
        pk.mesh.visible = pk.t > 6 || Math.sin(t * 20) > 0;
        if (Math.random() < dt * 8) Z.FX.sparkle(pk.mesh.position, pk.color, 1);
        if (pk.mesh.position.distanceTo(_v.copy(P.pos).setY(P.pos.y + 0.9)) < 1.3) { game.applyPower(pk.type); S.drop(pk.mesh); S.pickups.splice(i, 1); continue; }
        if (pk.t <= 0) { S.drop(pk.mesh); S.pickups.splice(i, 1); }
      } else if (pk.kind === 'drop') {
        if (pk.falling) {
          pk.vy = Math.max(pk.vy - 3 * dt, -4); pk.mesh.position.y += pk.vy * dt;
          const gy = Z.World.groundAt(pk.mesh.position.x, pk.mesh.position.z, pk.mesh.position.y + 1);
          if (pk.mesh.position.y <= gy) {
            pk.mesh.position.y = gy; pk.falling = false; pk.chute.visible = false;
            if (!pk.col) pk.col = Z.World.addCol({ t: 'b', x0: pk.mesh.position.x - 0.62, x1: pk.mesh.position.x + 0.62, z0: pk.mesh.position.z - 0.62, z1: pk.mesh.position.z + 0.62, y0: gy, y1: gy + 0.95, mat: 'metal', station: pk });
            Z.Audio.thud(pk.mesh.position, 2); Z.FX.dirtBurst(pk.mesh.position, 1.5);
          }
        }
        if (Math.random() < dt * 6) Z.FX.beam(pk.mesh.position, new Z.M.Color(1, 0.3, 0.2));
        if (pk.used) { if (pk.col) { Z.World.removeCol(pk.col); pk.col = null; } S.drop(pk.mesh); S.pickups.splice(i, 1); }
      }
    }
  };
  S.POWERS = { reload: { name: 'Full Reload', color: new Z.M.Color(0.4, 1, 0.4), glyph: '▤' }, double: { name: 'Double Points', color: new Z.M.Color(1, 0.85, 0.2), glyph: '×2' }, reaper: { name: 'Reaper', color: new Z.M.Color(1, 0.2, 0.2), glyph: '☠' }, shock: { name: 'Shockwave', color: new Z.M.Color(0.4, 0.7, 1), glyph: '✺' }, salvage: { name: 'Salvage Bonus', color: new Z.M.Color(0.9, 0.6, 1), glyph: '$' } };
  const powerTex = {};
  S.spawnPower = (pos, type) => {
    const p = S.POWERS[type];
    let tex = powerTex[type];
    if (!tex) {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#' + p.color.getHexString(); g.beginPath(); g.arc(64, 64, 58, 0, 6.29); g.fill(); g.fillStyle = '#111'; g.font = 'bold 56px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.glyph, 64, 68);
      tex = powerTex[type] = new THREE.CanvasTexture(c);
    }
    const mesh = new Z.S.Mesh(Z.Geo.cylinder(0.32, 0.32, 0.06, 24), [new THREE.MeshStandardMaterial({ color: p.color, metalness: 0.8, roughness: 0.3 }), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })]);
    mesh.rotation.z = Math.PI / 2;
    const holder = new Z.S.Group(); holder.add(mesh); holder.position.copy(pos);
    Z.World.scene.add(holder);
    S.pickups.push({ kind: 'power', type, mesh: holder, y: pos.y, t: 28, color: p.color });
    Z.Audio.powerup();
  };
  S.spawnDrop = (pos) => {
    const W = Z.World, g = new Z.S.Group();
    const box = new Z.S.Mesh(W.boxGeo(1.2, 0.9, 1.2, 1), new THREE.MeshStandardMaterial({ map: Z.T.polymer, normalMap: Z.T.polymerN, color: new Z.M.Color(0.5, 0.55, 0.35), roughness: 0.6 })); box.position.y = 0.45; box.castShadow = true; g.add(box);
    const strap = new Z.S.Mesh(W.boxGeo(1.24, 0.94, 0.1, 1), W.M.iron); strap.position.y = 0.45; g.add(strap);
    const chute = new Z.S.Mesh(Z.Geo.sphere(2.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa04020, side: THREE.DoubleSide, roughness: 0.9 })); chute.position.y = 4.5; g.add(chute);
    g.position.set(pos.x, 70, pos.z); W.scene.add(g);
    const pk = { kind: 'drop', mesh: g, chute, falling: true, vy: -4, pos: g.position };
    S.pickups.push(pk);
    return pk;
  };
  S.clear = () => { falling.length = 0; for (const pk of S.pickups) { if (pk.col) { Z.World.removeCol(pk.col); pk.col = null; } S.drop(pk.mesh); } S.pickups.length = 0; S.traders.length = 0; S.opened.clear(); S.searched.clear(); };
})();
