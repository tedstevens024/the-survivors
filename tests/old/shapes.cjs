// The cars, boulders and rubble as they were before round 13 gave them new shapes. The layout test puts these back while it builds its
// worlds, so its hashes still prove that nothing else in a saved world has moved. Not used by the game.
'use strict';
module.exports = (Z) => {
  const W = Z.World, boxGeo = W.boxGeo, mergeGroupByMat = W.mergeGroupByMat, N1 = Z.N1, N2 = Z.N2, fbm = Z.fbm, lerp = Z.lerp;
  W.makeTruck = (r) => {
    const g = new Z.S.Group(), M = W.M;
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    add(boxGeo(1.92, 0.64, 1.70, 0.6), M.truck, 1.15, 0.88, 0);
    add(boxGeo(1.84, 0.14, 1.62, 0.6), M.truck, 1.13, 1.22, 0, 0, 0, -0.055); // sloped hood
    add(boxGeo(1.36, 0.08, 0.90, 0.6), M.truck, 1.05, 1.29, 0, 0, 0, -0.045); // hood bulge
    add(boxGeo(1.46, 0.72, 1.78, 0.6), M.truck, -0.28, 0.96, 0);
    add(boxGeo(1.22, 0.12, 1.68, 0.6), M.truck, -0.34, 1.89, 0);
    for (const sz of [-0.84, 0.84]) {
      add(boxGeo(0.09, 0.68, 0.09, 0.6), M.truck, 0.34, 1.56, sz, 0, 0, 0.28);
      add(boxGeo(0.14, 0.64, 0.09, 0.6), M.truck, -0.96, 1.56, sz);
      for (const wx of [1.32, -2.38]) add(Z.Geo.torus(0.50, 0.06, 8, 14, Math.PI), M.iron, wx, 0.45, sz * 1.04);
    }
    add(boxGeo(0.02, 0.60, 1.52), M.glass, 0.40, 1.58, 0, 0, 0, -0.26);
    add(boxGeo(0.95, 0.52, 0.02), M.glass, -0.34, 1.60, 0.90); add(boxGeo(0.95, 0.52, 0.02), M.glass, -0.34, 1.60, -0.90);
    add(boxGeo(2.6, 0.13, 1.85, 0.6), M.truck, -2.35, 0.72, 0);
    add(boxGeo(2.6, 0.55, 0.09, 0.6), M.truck, -2.35, 1.05, 0.89); add(boxGeo(2.6, 0.55, 0.09, 0.6), M.truck, -2.35, 1.05, -0.89);
    add(boxGeo(0.09, 0.55, 1.85, 0.6), M.truck, -3.62, 1.05, 0, 0, 0, 0.45);
    add(boxGeo(0.25, 0.28, 1.92, 0.6), M.iron, 2.18, 0.68, 0);
    for (let gi = 0; gi < 4; gi++) add(boxGeo(0.04, 0.045, 1.04), M.steel, 2.13, 0.84 + gi * 0.09, 0);
    add(boxGeo(0.10, 0.14, 0.28), M.lampOff, 2.13, 1.04, 0.65); add(boxGeo(0.10, 0.14, 0.28), M.lampOff, 2.13, 1.04, -0.65);
    add(boxGeo(0.42, 0.52, 1.5), M.soil, -0.58, 1.15, 0);
    const wheel = Z.Geo.cylinder(0.43, 0.43, 0.28, 24); wheel.rotateX(Math.PI / 2);
    const hub = Z.Geo.cylinder(0.24, 0.24, 0.30, 14); hub.rotateX(Math.PI / 2);
    for (const [x, z, s] of [[1.32, 0.88, 1], [1.32, -0.88, 1], [-2.38, 0.88, r && r() < 0.5 ? 0.78 : 1], [-2.38, -0.88, 1]]) {
      const w = add(wheel, M.rubber, x, 0.43 * s, z); w.scale.y = s;
      const h = add(hub, M.steel, x, 0.43 * s, z); h.scale.y = s;
    }
    mergeGroupByMat(g);
    g.userData.cols = [[-2.4, 1.05], [-0.6, 1.05], [1.2, 1.05]]; g.userData.halfLen = 2.2; g.userData.halfWid = 0.9; g.userData.obb = { w: 5.75, d: 1.92, offX: -0.72, h: 1.95 }; g.userData.cullRadius = 4.2;
    return g;
  };
  // a wrecked sedan: beveled low body, sloped cabin, fender flares, alloy rims, open or missing doors, flat tyres, maybe burnt out
  W.makeCar = (r) => {
    const g = new Z.S.Group(), M = W.M;
    const burnt = r() < 0.25, paint = burnt ? M.cars[4] : M.cars[(r() * 4) | 0];
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new Z.S.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    add(boxGeo(4.3, 0.54, 1.78, 0.6), paint, 0, 0.58, 0);
    add(boxGeo(1.32, 0.16, 1.66, 0.6), paint, 1.46, 0.89, 0, 0, 0, -0.08);
    add(boxGeo(0.90, 0.14, 1.64, 0.6), paint, -1.62, 0.88, 0, 0, 0, 0.04);
    const cab = Z.Geo.path(); cab.moveTo(-1.35, 0); cab.lineTo(0.96, 0); cab.lineTo(0.36, 0.62); cab.lineTo(-0.88, 0.62); cab.lineTo(-1.35, 0);
    const cg = Z.Geo.extrude(cab, { depth: 1.56, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.025, bevelSegments: 2 }); cg.translate(0, 0, -0.78);
    add(cg, paint, -0.1, 0.89, 0);
    const winMat = burnt ? M.burnt : M.glass;
    add(boxGeo(0.02, 0.58, 1.44), winMat, 0.58, 1.22, 0, 0, 0, -0.76);
    add(boxGeo(1.85, 0.44, 0.02), winMat, -0.24, 1.20, 0.81); add(boxGeo(1.85, 0.44, 0.02), winMat, -0.24, 1.20, -0.81);
    for (const sz of [-0.84, 0.84]) for (const wx of [1.34, -1.34]) add(Z.Geo.torus(0.40, 0.048, 8, 14, Math.PI), M.iron, wx, 0.36, sz * 1.02);
    add(boxGeo(0.12, 0.22, 1.66), M.steel, 2.18, 0.47, 0); add(boxGeo(0.12, 0.22, 1.66), M.steel, -2.18, 0.47, 0);
    for (let gi = 0; gi < 3; gi++) add(boxGeo(0.04, 0.035, 0.90), M.iron, 2.16, 0.65 + gi * 0.06, 0);
    add(boxGeo(0.06, 0.13, 0.28), M.lampOff, 2.16, 0.74, 0.6); add(boxGeo(0.06, 0.13, 0.28), M.lampOff, 2.16, 0.74, -0.6);
    if (r() < 0.5) { const d = add(boxGeo(1.0, 0.58, 0.05, 0.6), paint, 0.05, 0.74, 1.2, 0, -0.9, 0); d.position.x = 0.4; }
    const wheel = Z.Geo.cylinder(0.35, 0.35, 0.24, 22); wheel.rotateX(Math.PI / 2);
    const hub = Z.Geo.cylinder(0.20, 0.20, 0.26, 12); hub.rotateX(Math.PI / 2);
    for (const [x, z] of [[1.34, 0.84], [1.34, -0.84], [-1.34, 0.84], [-1.34, -0.84]]) {
      const flat = r() < 0.4 ? 0.72 : 1;
      const w = add(wheel, burnt ? M.burnt : M.rubber, x, 0.35 * flat, z); w.scale.y = flat;
      const h = add(hub, burnt ? M.iron : M.steel, x, 0.35 * flat, z); h.scale.y = flat;
    }
    mergeGroupByMat(g);
    g.userData.cols = [[-1.4, 0.95], [0, 0.95], [1.4, 0.95]]; g.userData.halfLen = 1.6; g.userData.halfWid = 0.8; g.userData.obb = { w: 4.42, d: 1.80, offX: 0, h: 1.55 }; g.userData.cullRadius = 3.8;
    g.userData.burnt = burnt;
    return g;
  };

  W.makeRock = (r, s) => {
    const g = Z.Geo.icosphere(1, 6), p = g.attributes.position, seed = r() * 50;
    const v = new Z.M.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = fbm(v.x * 1.35 + seed, v.y * 1.35 + v.z, 4, N1);
      const rd = Z.ridge(v.x * 2.1 + seed, v.z * 2.1 + v.y * 1.4, 3, N2);
      const ledge = Math.sin(v.y * 6.5 + n * 2.5) * 0.06;
      const flatBase = v.y < -0.45 ? lerp(1.0, 0.72, (-v.y - 0.45) / 0.55) : 1.0;
      v.multiplyScalar((0.72 + n * 0.42 + rd * 0.22 + ledge) * flatBase);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    const sx = s * (0.85 + r() * 0.52), sy = s * (0.48 + r() * 0.34), sz = s * (0.85 + r() * 0.52);
    g.scale(sx, sy, sz);
    g.computeVertexNormals();
    const m = new Z.S.Mesh(g, W.M.rock); m.castShadow = true; m.receiveShadow = true; m.rotation.y = r() * 6;
    m.userData.col = { r: Math.max(sx, sz) * 0.85, h: sy * 0.92, mat: 'stone' };
    m.userData.cullRadius = Math.max(sx, sy, sz) * 1.35; m.userData.cullDist = 78;
    return m;
  };
  W.makeRubble = (r, s, mat, pick) => { const m = W.makeRock(r, s); m.material = pick ? pick(r()) : mat; return m; };
  W.charCar = (car, how) => { const M = W.M; car.traverse(o => { if (o.isMesh && (how === 'all' || o.material !== M.glass)) o.material = how === 'rust' ? M.cars[4] : M.burnt; }); };
  W.stripCar = (car, r) => { const M = W.M; car.traverse(o => { if (o.isMesh && (o.material === M.rubber || o.material === M.burnt) && o.position.y < 0.5) o.visible = false; else if (o.isMesh && r() < 0.5 && o.material !== M.glass) o.material = M.rust; }); };
};
