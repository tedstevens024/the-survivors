// Effects: a GPU particle system (sparks, blood mist, dust, smoke, fire, embers), blood and bullet-hole decals,
// tracers, explosions with light, fire on burning wrecks and barrels, weather around the camera (rain, snow,
// ash, lightning) and flocks of birds.
(() => {
  const Z = window.Z;
  // own random numbers: effects are cosmetic, so they never draw from (and shift) the game's shared Math.random
  let fseed = 0x0f7c5e;
  const frand = () => { fseed = (fseed + 0x6d2b79f5) | 0; let x = Math.imul(fseed ^ (fseed >>> 15), 1 | fseed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const { clamp, lerp } = Z;
  const FX = (Z.FX = {});
  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3();
  let scene, cam;

  // ---------------------------------------------------------------- particles: one pool, two blend modes
  function makePool(max, additive, tex) {
    const geo = new Z.S.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 4), size = new Float32Array(max), rot = new Float32Array(max);
    geo.setAttribute('position', new Z.S.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new Z.S.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new Z.S.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('rot', new Z.S.BufferAttribute(rot, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: 600 }, fogColor: { value: new Z.M.Color() }, fogDensity: { value: 0.01 } },
      vertexShader: `attribute float size; attribute float rot; attribute vec4 color; varying vec4 vC; varying float vR; varying float vFog; uniform float scale; uniform float fogDensity;
        void main(){ vC = color; vR = rot; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * scale / max(0.1, -mv.z); float d = -mv.z; vFog = 1.0 - exp(-fogDensity * 0.25 * d); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; varying vec4 vC; varying float vR; varying float vFog;
        void main(){ vec2 p = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); p = vec2(c*p.x - s*p.y, s*p.x + c*p.y) + 0.5; vec4 t = texture2D(map, p);
        vec4 o = vec4(pow(vC.rgb, vec3(2.2)), vC.a * t.a); ${additive ? 'o.rgb *= t.rgb * (1.0 - vFog) * 1.7;' : 'o.rgb = mix(o.rgb * mix(vec3(1.0), t.rgb, 0.5), fogColor, vFog);'} if (o.a < 0.004) discard; gl_FragColor = o; }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: true,
    });
    mat.light = true; // its colours are picked by eye, so the shader turns them into light first (round 13)
    const pts = new Z.S.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = additive ? 5 : 4;
    const P = { geo, mat, pts, max, n: 0, p: [] };
    for (let i = 0; i < max; i++) P.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 0, s1: 0, r: 1, g: 1, b: 1, a: 1, fade: 1, rot: 0, vr: 0, grav: 0, drag: 0, alive: false, ground: false });
    return P;
  }
  let add, norm;
  function emit(P, o) {
    let q = null;
    for (let k = 0; k < P.max; k++) { const i = (P.cursor = ((P.cursor || 0) + 1) % P.max); if (!P.p[i].alive) { q = P.p[i]; break; } }
    if (!q) q = P.p[(P.cursor = ((P.cursor || 0) + 1) % P.max)];
    q.alive = true; q.x = o.x; q.y = o.y; q.z = o.z; q.vx = o.vx || 0; q.vy = o.vy || 0; q.vz = o.vz || 0; q.life = 0; q.max = o.life || 1;
    q.s0 = o.s0 != null ? o.s0 : 0.2; q.s1 = o.s1 != null ? o.s1 : q.s0; q.r = o.r != null ? o.r : 1; q.g = o.g != null ? o.g : 1; q.b = o.b != null ? o.b : 1; q.a = o.a != null ? o.a : 1;
    q.rot = o.rot != null ? o.rot : frand() * 6.28; q.vr = o.vr || 0; q.grav = o.grav || 0; q.drag = o.drag || 0; q.ground = !!o.ground; q.fadeIn = o.fadeIn || 0; q.decal = o.decal || null;
  }
  function stepPool(P, dt) {
    const pos = P.geo.attributes.position.array, col = P.geo.attributes.color.array, size = P.geo.attributes.size.array, rot = P.geo.attributes.rot.array;
    let n = 0; const W = Z.World, arr = P.p, len = arr.length;
    for (let i = 0; i < len; i++) {
      const q = arr[i];
      if (!q.alive) continue;
      q.life += dt; if (q.life >= q.max) { q.alive = false; continue; }
      q.vy -= q.grav * dt;
      if (q.drag > 0) { const dr = Math.pow(1 - q.drag, dt * 60); q.vx *= dr; q.vy *= dr; q.vz *= dr; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += q.vr * dt;
      if (q.ground && q.vy < 0) { const gy = W.terrainAt(q.x, q.z, q.y + 0.3); if (q.y < gy + 0.02) { q.y = gy + 0.02; if (q.decal) { FX.decal(_v.set(q.x, q.y, q.z), _v2.set(0, 1, 0), q.decal, 0.08 + frand() * 0.12); q.decal = null; q.alive = false; continue; } q.vy *= -0.3; q.vx *= 0.5; q.vz *= 0.5; } }
      const k = q.life / q.max, fade = (1 - k) * (q.fadeIn ? Math.min(1, q.life / q.fadeIn) : 1);
      pos[n * 3] = q.x; pos[n * 3 + 1] = q.y; pos[n * 3 + 2] = q.z;
      col[n * 4] = q.r; col[n * 4 + 1] = q.g; col[n * 4 + 2] = q.b; col[n * 4 + 3] = q.a * fade;
      size[n] = lerp(q.s0, q.s1, k); rot[n] = q.rot; n++;
    }
    P.pts.visible = n > 0;
    if (n > 0 || P.lastN > 0) {
      P.lastN = n;
      P.geo.setDrawRange(0, n);
      if (n > 0) P.geo.attributes.position.needsUpdate = P.geo.attributes.color.needsUpdate = P.geo.attributes.size.needsUpdate = P.geo.attributes.rot.needsUpdate = true;
    }
  }

  // ---------------------------------------------------------------- flames: one upright card per fire, turned to you, with the
  // fire worked out in the shader: noise that streams upwards, torn off at the tips, pale and hot at the foot, dark orange above
  const flames = { t: 0, max: 28, near: [],
    make() {
      const N = this.max, g = new Z.S.BufferGeometry(), A = (k, w) => { const a = new Z.S.BufferAttribute(new Float32Array(N * 4 * w), w).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.pos = A('position', 3); this.uv = A('fuv', 2); this.sd = A('seed', 3); const ix = []; for (let i = 0; i < N; i++) { ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); for (let k = 0; k < 4; k++) this.uv.setXY(i * 4 + k, k === 1 || k === 2 ? 1 : -1, k > 1 ? 1 : 0); } g.setIndex(ix); this.uv.needsUpdate = true;
      const m = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, fogDensity: { value: 0.01 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: true,
        vertexShader: `attribute vec2 fuv; attribute vec3 seed; varying vec2 vU; varying vec3 vS; varying float vF; uniform float fogDensity;
          void main(){ vU = fuv; vS = seed; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vF = exp(-fogDensity * 0.25 * -mv.z); }`,
        fragmentShader: `varying vec2 vU; varying vec3 vS; varying float vF; uniform float t;
          float h(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
          float fb(vec2 p){ return n(p) * 0.55 + n(p * 2.07 + 7.1) * 0.29 + n(p * 4.3 + 3.7) * 0.16; }
          void main(){ float y = vU.y, s = vS.x, d = vS.y, T = t * vS.z; float x = vU.x + (fb(vec2(vU.x * 1.1 + s, y * 1.7 - T * 1.15)) - 0.5) * 1.5 * y;
            float w = mix(0.8, 0.12, pow(y, 0.85)) * smoothstep(-0.12, 0.16, y + 0.06); float body = 1.0 - abs(x) / max(w, 0.02);
            float q = fb(vec2(x * 2.3 * d + s * 3.1, y * 2.6 * d - T * 2.1)); float f = body * 0.95 + (q - 0.52) * (1.1 + y * 2.3) - y * 0.42;
            float a = smoothstep(0.02, 0.42, f) * smoothstep(1.0, 0.72, y); if (a < 0.004) discard; float hot = clamp(f * 1.25 - y * 0.55 + 0.1, 0.0, 1.0);
            vec3 c = mix(vec3(0.75, 0.09, 0.012), vec3(1.7, 0.52, 0.06), smoothstep(0.0, 0.45, hot)); c = mix(c, vec3(2.6, 1.55, 0.5), smoothstep(0.42, 0.95, hot)); gl_FragColor = vec4(c, a * vF); }` });
      m.light = true; this.m = m; this.g = g; this.mesh = new Z.S.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; scene.add(this.mesh);
    },
    step(dt, s, camPos) {
      this.t += dt; const L = this.near; L.length = 0; const dirn = cam.getWorldDirection(_v2), vx = dirn.x, vz = dirn.z;
      for (const f of Z.World.fires) { const dx = f.x - camPos.x, dz = f.z - camPos.z, d2 = dx * dx + dz * dz; if (d2 > 14400) continue; L.push([d2, f]);
        if (d2 < 1600) { const k = f.r ? clamp(f.r / 0.5, 0.2, 1.3) : 1; if (frand() < dt * 5 * k) emit(norm, { x: f.x, y: f.y + 0.95 * k, z: f.z, vx: R(0.3) + s.wind * 0.6, vy: 1 + frand(), vz: R(0.3), life: 3, s0: 0.3 * k, s1: 1.6 * k, r: 0.1, g: 0.09, b: 0.09, a: 0.3, fadeIn: 0.4 }); if (frand() < dt * 4 * k) emit(add, { x: f.x + R(0.15 * k), y: f.y + 0.3 * k, z: f.z + R(0.15 * k), vx: R(0.5), vy: 1.2 + frand() * 1.6, vz: R(0.5), life: 1.4, s0: 0.02, s1: 0.006, r: 3, g: 1.4, b: 0.4 }); } }
      if (L.length > this.max) { L.sort((a, b) => a[0] - b[0]); L.length = this.max; } L.sort((a, b) => b[0] - a[0]);
      const l = Math.hypot(vx, vz) || 1, rx = -vz / l, rz = vx / l; let i = 0;
      for (const [, f] of L) { const k = f.r ? clamp(f.r / 0.5, 0.2, 1.3) : 1, sd = (f.x * 7.13 + f.z * 3.77) % 50 + 50, w = 0.56 * k * (k < 0.4 ? 0.8 : 1), h = 1.25 * k * (0.92 + 0.08 * Math.sin(this.t * 5.3 + sd)), ln = s.wind * 0.12 * k; const y0 = f.y - 0.1 * k;
        for (let q = 0; q < 4; q++) { const e = q === 1 || q === 2 ? w : -w, up = q > 1; this.pos.setXYZ(i * 4 + q, f.x + rx * e + (up ? ln : 0), y0 + (up ? h : 0), f.z + rz * e); this.sd.setXYZ(i * 4 + q, sd, 0.8 + k * 0.35, 1 / Math.sqrt(0.35 + k * 0.65)); } i++; }
      this.mesh.visible = i > 0; if (i) { this.g.setDrawRange(0, i * 6); this.pos.needsUpdate = this.sd.needsUpdate = true; this.m.uniforms.t.value = this.t % 600; }
    } };

  // ---------------------------------------------------------------- decals: instanced quads laid on surfaces
  let decals;
  function makeDecals(max) {
    const T = Z.T;
    const geo = Z.Geo.plane(1, 1); geo.userData.shared = true;
    const mk = (map, color, opts = {}) => { const m = new Z.S.InstancedMesh(geo, new THREE.MeshStandardMaterial(Object.assign({ map, color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.3 }, opts)), max); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return { m, i: 0, max, full: false }; };
    decals = {
      blood: mk(T.blood, new Z.M.Color(0.42, 0.02, 0.02), { roughness: 0.14, metalness: 0.08 }),
      hole: mk(T.soft, new Z.M.Color(0.02, 0.02, 0.02), { roughness: 0.92 }),
      scorch: mk(T.soil, new Z.M.Color(0.16, 0.15, 0.14), { roughness: 1, opacity: 0.8 }),
    };
  }
  const _o = new Z.S.Object3D(), _v3 = new Z.M.Vector3(), _n = new Z.M.Vector3(), _at = new Z.M.Vector3();
  FX.decal = (p, n, kind, s) => {
    const D = decals[kind]; if (!D) return;
    _n.copy(n); _o.position.copy(p).addScaledVector(_n, 0.01); // (n may be one of the vectors used below: turned by its own copy, a patch on the ground stood upright like a black board)
    _o.lookAt(_at.copy(_o.position).add(_n)); _o.rotateZ(frand() * 6.28); _o.scale.setScalar(s);
    _o.updateMatrix(); D.m.setMatrixAt(D.i, _o.matrix);
    D.i = (D.i + 1) % D.max; if (D.i === 0) D.full = true;
    D.m.count = D.full ? D.max : D.i; D.m.instanceMatrix.needsUpdate = true;
  };

  // marks on a piece of wall that is no longer there go with it
  FX.wipe = (x, y, z, r, gone) => { for (const k in decals) { const D = decals[k], M = D.m.instanceMatrix.array, n = D.m.count; let any = false; for (let i = 0; i < n; i++) { const o = i * 16, X = M[o + 12], Y = M[o + 13], Q = M[o + 14], big = Math.hypot(M[o], M[o + 1], M[o + 2]), far = r + big * 0.5; if (!(big > 0) || Math.abs(X - x) > far || Math.abs(Y - y) > far || Math.abs(Q - z) > far) continue; let off = gone(X, Y, Q); if (!off && big > 0.3) for (let k = 0; k < 8 && !off; k++) { const u = Math.cos(k * 0.785) * 0.33, v = Math.sin(k * 0.785) * 0.33; off = gone(X + M[o] * u + M[o + 4] * v, Y + M[o + 1] * u + M[o + 5] * v, Q + M[o + 2] * u + M[o + 6] * v); } if (!off) continue; /* (a wide mark goes as soon as part of what it lies on does) */ for (let j = 0; j < 11; j++) M[o + j] = 0; any = true; } if (any) D.m.instanceMatrix.needsUpdate = true; } };

  // ---------------------------------------------------------------- tracers
  let tracerPool = [];
  function makeTracers() {
    const geo = Z.Geo.box(0.012, 0.012, 1); geo.translate(0, 0, -0.5); geo.userData.shared = true;
    const mat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(4, 2.8, 1.4), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    for (let i = 0; i < 40; i++) { const m = new Z.S.Mesh(geo, mat); m.visible = false; scene.add(m); tracerPool.push({ m, t: 0 }); }
  }
  FX.tracer = (s, alive) => {
    // Also support direct (p0, p1) Vector3 line tracers for AI Raiders, Companions & Turrets!
    if (s && s.isVector3 && alive && alive.isVector3) {
      const slot = tracerPool.find(t => t.t <= 0) || tracerPool[0];
      if (!slot) return;
      slot.t = 0.075;
      const m = slot.m; m.visible = true;
      const len = Math.min(28, s.distanceTo(alive));
      m.position.copy(s).lerp(alive, 0.5);
      m.lookAt(alive);
      m.scale.set(1.2, 1.2, Math.max(0.5, len));
      return;
    }
    if (!s.tracerObj) { s.tracerObj = tracerPool.find(t => t.t <= 0); if (!s.tracerObj) return; s.tracerObj.t = 0.5; }
    const t = s.tracerObj; t.t = 0.08; const m = t.m; m.visible = true;
    m.position.copy(s.pos); _v.copy(s.vel).normalize(); m.lookAt(_v2.copy(s.pos).sub(_v));
    m.scale.set(1, 1, Math.min(6, s.vel.length() * 0.012));
    if (!alive) t.t = 0.03;
  };

  // Next-Gen Ground Footprints (mud/snow boots), Vehicle Tire Tracks & 3D Storm Sky Lightning Bolts!
  let footprints = null, tireTracks = null, bolts = [];
  function makeTracks() {
    const fGeo = Z.Geo.plane(0.18, 0.34); fGeo.rotateX(-Math.PI / 2);
    const fMat = new THREE.MeshBasicMaterial({ color: 0x161412, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const fm = new Z.S.InstancedMesh(fGeo, fMat, 220); fm.count = 0; fm.frustumCulled = false; scene.add(fm);
    footprints = { m: fm, i: 0, max: 220, full: false };

    const tGeo = Z.Geo.plane(0.32, 0.85); tGeo.rotateX(-Math.PI / 2);
    const tMat = new THREE.MeshBasicMaterial({ color: 0x141312, transparent: true, opacity: 0.46, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const tm = new Z.S.InstancedMesh(tGeo, tMat, 420); tm.count = 0; tm.frustumCulled = false; scene.add(tm);
    tireTracks = { m: tm, i: 0, max: 420, full: false };
  }
  FX.footprint = (pos, yaw, leftSide = true, snow = false) => {
    if (!footprints) return;
    const side = leftSide ? -0.14 : 0.14;
    const x = pos.x + Math.cos(yaw) * side, z = pos.z - Math.sin(yaw) * side;
    const y = (Z.World ? Z.World.groundAt(x, z, pos.y + 0.4) : pos.y) + 0.025;
    _o.position.set(x, y, z); _o.rotation.set(0, yaw, 0); _o.scale.set(1, 1, 1); _o.updateMatrix();
    footprints.m.setMatrixAt(footprints.i, _o.matrix);
    if (footprints.m.setColorAt) footprints.m.setColorAt(footprints.i, snow ? new Z.M.Color(0.36, 0.42, 0.52) : new Z.M.Color(0.14, 0.11, 0.09));
    footprints.i = (footprints.i + 1) % footprints.max;
    if (footprints.i === 0) footprints.full = true;
    footprints.m.count = footprints.full ? footprints.max : footprints.i;
    footprints.m.instanceMatrix.needsUpdate = true;
  };
  FX.tireTrack = (pos, yaw, halfW = 0.82) => {
    if (!tireTracks) return;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (const s of [-halfW, halfW]) {
      const x = pos.x + cs * s, z = pos.z - sn * s;
      const y = (Z.World ? Z.World.groundAt(x, z, pos.y + 0.5) : pos.y) + 0.028;
      _o.position.set(x, y, z); _o.rotation.set(0, yaw, 0); _o.scale.set(1, 1, 1); _o.updateMatrix();
      tireTracks.m.setMatrixAt(tireTracks.i, _o.matrix);
      tireTracks.i = (tireTracks.i + 1) % tireTracks.max;
      if (tireTracks.i === 0) tireTracks.full = true;
    }
    tireTracks.m.count = tireTracks.full ? tireTracks.max : tireTracks.i;
    tireTracks.m.instanceMatrix.needsUpdate = true;
  };
  FX.flashAmt = 0;
  FX.lightningBolt = (targetPos) => {
    if (!scene) return;
    const g = new Z.S.Group();
    const bMat = new THREE.MeshBasicMaterial({ color: new Z.M.Color(5.5, 7.2, 12.0), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    let cx = targetPos.x, cy = (targetPos.y || 0) + 68, cz = targetPos.z;
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const nx = cx + R(4.8), ny = cy - 68 / segs, nz = cz + R(4.8);
      const len = Math.hypot(nx - cx, ny - cy, nz - cz);
      const seg = new Z.S.Mesh(Z.Geo.cylinder(0.14, 0.24, len, 5), bMat);
      seg.position.set((cx + nx) * 0.5, (cy + ny) * 0.5, (cz + nz) * 0.5);
      seg.lookAt(nx, ny, nz); seg.rotateX(Math.PI / 2);
      g.add(seg);
      if (i > 2 && i < 9 && frand() < 0.45) {
        const br = new Z.S.Mesh(Z.Geo.cylinder(0.06, 0.14, 8, 4), bMat);
        br.position.set(nx + R(2.5), ny - 3.5, nz + R(2.5));
        br.rotation.set(R(0.6), R(3), R(0.6)); g.add(br);
      }
      cx = nx; cy = ny; cz = nz;
    }
    scene.add(g);
    bolts.push({ g, mat: bMat, t: 0.28, max: 0.28 });
    FX.flashAmt = 1.0;
    const dist = cam ? Math.hypot(targetPos.x - cam.position.x, targetPos.z - cam.position.z) : 45;
    if (Z.Audio && Z.Audio.thunder) Z.Audio.thunder(clamp(dist / 343, 0.12, 1.4), clamp(1.3 - dist / 140, 0.4, 1.2));
  };

  // ---------------------------------------------------------------- the public effects
  FX.init = (sc, camera) => {
    scene = sc; cam = camera;
    add = makePool(2500, true, Z.T.soft); norm = makePool(2500, false, Z.T.puff);
    scene.add(add.pts, norm.pts); flames.make();
    makeDecals(512); makeTracers(); makeTracks(); makeWeather(); makeBirds();
    FX.plumes = [];
    FX.lights = []; for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xff9040, 0, 20, 2); scene.add(l); FX.lights.push({ l, t: 0, max: 1, i: 0 }); }
  };
  function flashLight(p, color, intensity, dur, dist = 20) { const L = FX.lights.reduce((a, b) => (a.t < b.t ? a : b)); L.l.position.copy(p); L.l.color.set(color); L.l.distance = dist; L.i = intensity; L.t = dur; L.max = dur; }
  const R = (a) => (frand() - 0.5) * 2 * a;
  FX.impact = (p, n, mat, w, exit) => {
    const metal = mat === 'metal', glass = mat === 'glass', soft = mat === 'dirt' || mat === 'grass' || mat === 'snow';
    // sparks on metal, chips and dust on everything
    if (metal) for (let i = 0; i < 10; i++) emit(add, { x: p.x, y: p.y, z: p.z, vx: n.x * 3.5 + R(3.2), vy: n.y * 3.5 + R(3) + 1.2, vz: n.z * 3.5 + R(3.2), life: 0.25 + frand() * 0.35, s0: 0.035, s1: 0.005, r: 3.4, g: 1.9, b: 0.75, grav: 9.5, drag: 0.02 });
    if (glass) for (let i = 0; i < 14; i++) emit(add, { x: p.x, y: p.y, z: p.z, vx: n.x * 2.5 + R(3.5), vy: n.y * 2 + frand() * 2.5, vz: n.z * 2.5 + R(3.5), life: 0.55 + frand() * 0.45, s0: 0.04, s1: 0.015, r: 1.4, g: 1.8, b: 2.1, a: 0.85, grav: 12, ground: true });
    const dc = soft ? [0.35, 0.28, 0.2] : glass ? [0.75, 0.85, 0.92] : mat === 'wood' ? [0.46, 0.35, 0.22] : [0.55, 0.53, 0.5];
    for (let i = 0; i < (soft ? 7 : 5); i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: n.x * 1.5 + R(0.9), vy: n.y * 1.5 + R(0.9) + 0.45, vz: n.z * 1.5 + R(0.9), life: 0.65 + frand() * 0.8, s0: 0.05, s1: 0.48 + frand() * 0.32, r: dc[0], g: dc[1], b: dc[2], a: 0.58, grav: soft ? 2 : 0.5, drag: 0.05 });
    for (let i = 0; i < 5; i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: n.x * 4.2 + R(2.2), vy: n.y * 4 + R(2) + 1.5, vz: n.z * 4.2 + R(2.2), life: 0.65, s0: 0.028, s1: 0.02, r: dc[0] * 0.6, g: dc[1] * 0.6, b: dc[2] * 0.6, grav: 12, ground: true });
    // Overhaul 17: what each surface throws out. Wood splinters, a dust cloud that hangs off stone and concrete,
    // a hot flash where metal is struck, clods out of soft ground, straw out of hay.
    if (mat === 'wood') for (let i = 0; i < 7; i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: n.x * 3 + R(2.4), vy: n.y * 3 + R(2) + 1.4, vz: n.z * 3 + R(2.4), life: 0.8 + frand() * 0.6, s0: 0.026, s1: 0.02, r: 0.74, g: 0.58, b: 0.38, grav: 11, ground: true, vr: R(16) });
    if (mat === 'stone' || mat === 'concrete' || mat === 'brick') for (let i = 0; i < 3; i++) emit(norm, { x: p.x + n.x * 0.1, y: p.y + n.y * 0.1, z: p.z + n.z * 0.1, vx: n.x * 0.7 + R(0.35), vy: n.y * 0.6 + 0.12 + R(0.12), vz: n.z * 0.7 + R(0.35), life: 1.8 + frand() * 1.2, s0: 0.12, s1: 0.85 + frand() * 0.4, r: 0.64, g: 0.62, b: 0.58, a: 0.32, grav: -0.04, drag: 0.09, fadeIn: 0.1 });
    if (metal) emit(add, { x: p.x + n.x * 0.01, y: p.y + n.y * 0.01, z: p.z + n.z * 0.01, life: 0.1, s0: 0.11, s1: 0.03, r: 4.2, g: 2.4, b: 0.9 });
    if (soft) for (let i = 0; i < 6; i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: n.x * 2 + R(1.4), vy: 1.8 + frand() * 1.8, vz: n.z * 2 + R(1.4), life: 0.9, s0: 0.035, s1: 0.03, r: mat === 'snow' ? 0.9 : 0.2, g: mat === 'snow' ? 0.92 : 0.15, b: mat === 'snow' ? 0.95 : 0.1, grav: 12, ground: true });
    if (mat === 'hay') for (let i = 0; i < 8; i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: n.x * 1.6 + R(1.6), vy: 1 + frand() * 1.5, vz: n.z * 1.6 + R(1.6), life: 1.4, s0: 0.03, s1: 0.025, r: 0.82, g: 0.7, b: 0.38, grav: 3, drag: 0.12, ground: true, vr: R(8) });
    if (!exit && !soft) FX.decal(p, n, 'hole', glass ? 0.08 : 0.055 + (w && w.dmg > 100 ? 0.035 : 0));
  };
  // a pane goes: a glittering sheet of splinters and crumbs, falling
  FX.glassSpray = (p, along, L, H, side, k = 1) => { const n = Math.min(70, Math.round(16 + L * H * 12)); for (let i = 0; i < n; i++) { const u = (frand() - 0.5) * L, y = (frand() - 0.5) * H, o = (0.4 + frand() * 1.8) * k; emit(i % 3 ? norm : add, { x: p.x + along.x * u, y: p.y + y, z: p.z + along.z * u, vx: side.x * o + R(0.7), vy: R(0.8) + 0.3 * k, vz: side.z * o + R(0.7), life: 0.7 + frand() * 0.7, s0: 0.03, s1: 0.012, r: i % 3 ? 0.72 : 0.9, g: i % 3 ? 0.84 : 1.1, b: i % 3 ? 0.84 : 1.2, a: 0.8, grav: 9.8, ground: true }); } };
  FX.electricArc = (p0, p1) => {
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      emit(add, { x: lerp(p0.x, p1.x, t) + R(0.08), y: lerp(p0.y, p1.y, t) + R(0.08), z: lerp(p0.z, p1.z, t) + R(0.08), vy: 0.2, life: 0.12 + frand() * 0.08, s0: 0.10, s1: 0.02, r: 0.8, g: 2.4, b: 4.5, a: 0.9 });
    }
  };
  // the cloud a breaking wall throws up
  FX.demolitionPlume = (p, dir, mat = 'stone', k = 1.0) => {
    const c = mat === 'wood' ? [0.46, 0.42, 0.36] : mat === 'metal' ? [0.35, 0.36, 0.38] : [0.57, 0.55, 0.51];
    const nCloud = Math.round(18 * k);
    for (let i = 0; i < nCloud; i++) {
      const dx = (dir ? dir.x * (1.8 + frand() * 3.0) : 0) + R(2.6 * k);
      const dy = (dir ? dir.y * 1.2 : 0) + 0.6 + frand() * 2.4;
      const dz = (dir ? dir.z * (1.8 + frand() * 3.0) : 0) + R(2.6 * k);
      emit(norm, { x: p.x + R(0.8 * k), y: p.y + R(0.7 * k), z: p.z + R(0.8 * k), vx: dx, vy: dy, vz: dz, life: 2.0 + frand() * 2.4, s0: 0.35 * k, s1: (1.6 + frand() * 1.2) * k, r: c[0], g: c[1], b: c[2], a: 0.62, grav: 0.45, drag: 0.045, fadeIn: 0.12, vr: R(0.8) });
    }
    const nSpark = mat === 'metal' ? Math.round(8 * k) : 0; // only steel throws sparks
    for (let i = 0; i < nSpark; i++) {
      emit(add, { x: p.x + R(0.5), y: p.y + R(0.5), z: p.z + R(0.5), vx: R(4.5), vy: 1.5 + frand() * 4.5, vz: R(4.5), life: 0.45 + frand() * 0.4, s0: 0.04, s1: 0.01, r: 2.8, g: 1.7, b: 0.7, grav: 10, ground: true });
    }
  };
  FX.blood = (p, dir, amount = 1, head = false) => {
    for (let i = 0; i < 10 * amount; i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: dir.x * 2 + R(1.4), vy: dir.y * 2 + R(1.2) + 0.5, vz: dir.z * 2 + R(1.4), life: 0.4 + frand() * 0.5, s0: 0.06, s1: 0.35, r: 0.32, g: 0.02, b: 0.02, a: 0.8, grav: 3, drag: 0.08 });
    for (let i = 0; i < 6 * amount; i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: dir.x * 4 + R(2), vy: dir.y * 3 + R(2) + 1.5, vz: dir.z * 4 + R(2), life: 1.4, s0: 0.035, s1: 0.03, r: 0.3, g: 0.01, b: 0.01, grav: 11, ground: true, decal: frand() < 0.5 ? 'blood' : null });
    if (head) for (let i = 0; i < 6; i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: R(3), vy: 2 + frand() * 3, vz: R(3), life: 1.2, s0: 0.05, s1: 0.05, r: 0.5, g: 0.35, b: 0.3, grav: 11, ground: true, decal: 'blood' });
  };
  FX.bloodPool = (p) => { const gy = Z.World.groundAt(p.x, p.z, p.y + 0.5); FX.decal(_v.set(p.x, gy, p.z), _v2.set(0, 1, 0), 'blood', 0.8 + frand() * 0.7); };
  FX.dirtBurst = (p, k = 1) => { for (let i = 0; i < 14 * k; i++) emit(norm, { x: p.x + R(0.4), y: p.y + 0.1, z: p.z + R(0.4), vx: R(1.5), vy: 1.5 + frand() * 2.5, vz: R(1.5), life: 0.9 + frand() * 0.6, s0: 0.1, s1: 0.7, r: 0.3, g: 0.24, b: 0.17, a: 0.7, grav: 5, drag: 0.03 }); };
  const DUST = { brick: [0.56, 0.51, 0.46], concrete: [0.60, 0.58, 0.54], plaster: [0.74, 0.72, 0.67], slab: [0.60, 0.58, 0.54], wood: [0.45, 0.41, 0.35], board: [0.45, 0.41, 0.35], roof: [0.42, 0.38, 0.33] }; FX.DUST = DUST;
  // Something heavy has struck the ground there: a puff that is pressed out along it, and grit that hops
  FX.debrisDust = (p, E, snd, kind) => { const c = DUST[kind] || (snd === 'wood' ? DUST.wood : DUST.concrete), k = Math.min(1.5, Math.pow(E / 1500, 0.4)), n = Math.round(2 + 6 * k); for (let i = 0; i < n; i++) { const a = frand() * 6.28, v = (0.6 + frand() * 1.6) * k; emit(norm, { x: p.x + Math.cos(a) * 0.15 * k, y: p.y + 0.06, z: p.z + Math.sin(a) * 0.15 * k, vx: Math.cos(a) * v, vy: 0.25 + frand() * 0.7 * k, vz: Math.sin(a) * v, life: 1.1 + frand() * 1.5 * k, s0: 0.12 + 0.12 * k, s1: 0.5 + 0.9 * k, r: c[0], g: c[1], b: c[2], a: 0.34 + 0.12 * k, grav: 0.06, drag: 0.06, fadeIn: 0.08, vr: R(1) }); } if (snd !== 'wood') for (let i = 0; i < 3 * k; i++) emit(norm, { x: p.x + R(0.15), y: p.y + 0.05, z: p.z + R(0.15), vx: R(2.4), vy: 1 + frand() * 2.2, vz: R(2.4), life: 0.7 + frand() * 0.6, s0: 0.022, s1: 0.018, r: c[0] * 0.7, g: c[1] * 0.7, b: c[2] * 0.7, a: 1, grav: 9.8, ground: true }); };
  // A house has come down: a wall of dust that rolls out over the ground and hangs in the air for a long while
  // leaves that lost their hold come fluttering down
  FX.shed = (P, n) => { const step = Math.max(1, Math.ceil(P.length / 3 / n)); for (let k = 0; k < P.length / 3; k += step) { const g = 0.16 + frand() * 0.2; emit(norm, { x: P[k * 3] + R(0.15), y: P[k * 3 + 1] + R(0.15), z: P[k * 3 + 2] + R(0.15), vx: R(0.8), vy: 0.2 - frand() * 0.8, vz: R(0.8), life: 2.2 + frand() * 2.2, s0: 0.055, s1: 0.05, r: g * 0.5, g, b: g * 0.28, a: 1, grav: 2.4, drag: 0.09, ground: true, vr: R(7) }); } };
  FX.dustWave = (p, r, kind, k = 1) => { const c = DUST[kind] || DUST.concrete, n = Math.round(26 + 34 * k); for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R(0.3), v = (2.2 + frand() * 4.2) * (0.6 + 0.5 * k), d = r * (0.3 + frand() * 0.6); emit(norm, { x: p.x + Math.cos(a) * d, y: p.y + 0.2 + frand() * 1.2, z: p.z + Math.sin(a) * d, vx: Math.cos(a) * v, vy: 0.3 + frand() * 1.5, vz: Math.sin(a) * v, life: 4.5 + frand() * 5.5, s0: 0.8 + frand(), s1: 3.2 + frand() * 3 * k, r: c[0], g: c[1], b: c[2], a: 0.46, grav: -0.02, drag: 0.035, fadeIn: 0.25, vr: R(0.5) }); } };
  // dust that trickles out of a crack
  FX.trickle = (p, kind, k = 1) => { const c = DUST[kind] || DUST.concrete; for (let i = 0; i < 3 * k; i++) emit(norm, { x: p.x + R(0.25), y: p.y, z: p.z + R(0.25), vx: R(0.25), vy: -0.3 - frand() * 0.6, vz: R(0.25), life: 0.9 + frand() * 0.8, s0: 0.05, s1: 0.32, r: c[0], g: c[1], b: c[2], a: 0.5, grav: 1.6, drag: 0.05, fadeIn: 0.05, vr: R(1) }); };
  FX.fireBurst = (p, k = 1) => { for (let i = 0; i < 3 * k; i++) emit(add, { x: p.x + R(0.2), y: p.y, z: p.z + R(0.2), vx: R(0.3), vy: 1.2 + frand(), vz: R(0.3), life: 0.5 + frand() * 0.4, s0: 0.3, s1: 0.05, r: 2.4, g: 1.0, b: 0.3, vr: R(2) }); };
  FX.explosion = (p, r, opts = {}) => {
    flashLight(p, 0xff8a3a, 60, 0.45, r * 5);
    for (let i = 0; i < 40; i++) { const a = frand() * 6.28, e = frand() * 1.5, sp = 3 + frand() * r * 1.4; emit(add, { x: p.x, y: p.y + 0.3, z: p.z, vx: Math.cos(a) * Math.cos(e) * sp, vy: Math.sin(e) * sp, vz: Math.sin(a) * Math.cos(e) * sp, life: 0.3 + frand() * 0.4, s0: r * 0.5, s1: r * 0.12, r: 3, g: 1.5, b: 0.5, drag: 0.12, vr: R(3) }); }
    for (let i = 0; i < 28; i++) emit(norm, { x: p.x + R(r * 0.3), y: p.y + 0.5, z: p.z + R(r * 0.3), vx: R(2.5), vy: 1.5 + frand() * 3, vz: R(2.5), life: 2.5 + frand() * 2.5, s0: r * 0.3, s1: r * 1.2, r: 0.12, g: 0.11, b: 0.1, a: 0.75, drag: 0.04, fadeIn: 0.2, vr: R(0.5) });
    for (let i = 0; i < 26; i++) emit(add, { x: p.x, y: p.y + 0.3, z: p.z, vx: R(9), vy: 3 + frand() * 9, vz: R(9), life: 0.8 + frand() * 1.2, s0: 0.05, s1: 0.02, r: 3, g: 1.6, b: 0.6, grav: 9.8, ground: true });
    const gy = Z.World.groundAt(p.x, p.z, p.y + 0.5);
    // the burnt patch lies on the ground: where the ground falls away under part of it (a kerb, a step, a hole) a smaller one, or none
for (let s = r * 0.95; s > 0.7; s *= 0.6) { const d = s * 0.45, h = (x, z) => Z.World.groundAt(p.x + x, p.z + z, p.y + 0.5) - gy, kx = (h(d, 0) - h(-d, 0)) / (2 * d), kz = (h(0, d) - h(0, -d)) / (2 * d); let flat = Math.hypot(kx, kz) < 0.7; for (let k = 0; k < 8 && flat; k++) { const x = Math.cos(k * 0.785) * d, z = Math.sin(k * 0.785) * d; flat = Math.abs(h(x, z) - kx * x - kz * z) < 0.12; } if (flat) { FX.decal(_v.set(p.x, gy + 0.03, p.z), _v3.set(-kx, 1, -kz).normalize(), 'scorch', s); break; } }
    FX.dirtBurst(p, 1.5);
    FX.smokePlume && FX.smokePlume(p, 18, Math.max(0.8, r * 0.25));
  };
  // Persistent lingering volumetric black smoke plumes (destroyed vehicles, blast craters, collapsed buildings!)
  FX.smokePlume = (p, dur = 24, scale = 1.0) => {
    if (!FX.plumes) FX.plumes = [];
    FX.plumes.push({ x: p.x, y: p.y + 0.4, z: p.z, t: dur, max: dur, scale, acc: 0 });
    if (FX.plumes.length > 18) FX.plumes.shift();
  };
  // Water wading / vehicle splash droplets
  FX.waterSplash = (p, amt = 1.0) => {
    const n = Math.round(8 * amt);
    for (let i = 0; i < n; i++) {
      emit(norm, { x: p.x + R(0.35), y: p.y + 0.08, z: p.z + R(0.35), vx: R(1.8 * amt), vy: 1.2 + frand() * 2.2 * amt, vz: R(1.8 * amt), life: 0.45 + frand() * 0.35, s0: 0.09 * amt, s1: 0.28 * amt, r: 0.72, g: 0.84, b: 0.90, a: 0.55, grav: 9.2 });
    }
  };
  FX.muzzleSmoke = (p, d) => { for (let i = 0; i < 2; i++) emit(norm, { x: p.x, y: p.y, z: p.z, vx: d.x * 0.8 + R(0.2), vy: 0.3 + R(0.1), vz: d.z * 0.8 + R(0.2), life: 0.8, s0: 0.05, s1: 0.35, r: 0.6, g: 0.6, b: 0.6, a: 0.18, drag: 0.04 }); };
  FX.sparkle = (p, color, n = 2) => { for (let i = 0; i < n; i++) emit(add, { x: p.x + R(0.3), y: p.y + R(0.3), z: p.z + R(0.3), vy: 0.6, life: 0.8, s0: 0.08, s1: 0.0, r: color.r * 3, g: color.g * 3, b: color.b * 3 }); };
  FX.beam = (p, color) => { emit(add, { x: p.x, y: p.y + frand() * 6, z: p.z, vy: 3, life: 0.8, s0: 0.5, s1: 0.2, r: color.r * 2, g: color.g * 2, b: color.b * 2, a: 0.6 }); };

  // ---------------------------------------------------------------- weather around the camera
  let rain, snow, flashT = 0, splashAcc = 0, sSeed = 0x2545f491;
  const srand = () => { sSeed ^= sSeed << 13; sSeed ^= sSeed >>> 17; sSeed ^= sSeed << 5; return ((sSeed >>> 0) % 1000003) / 1000003; };
  function makeWeather() {
    // Cinematic soft alpha-tapered volumetric rain ribbons (replaces jagged 1px aliased lines!)
    const N = 2600, geo = new Z.S.BufferGeometry();
    const pos = new Float32Array(N * 18), uv = new Float32Array(N * 12), vid = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = R(24), y = frand() * 22, z = R(24);
      const p = i * 18, u = i * 12, v = i * 6;
      const uvs = [[0, 1], [1, 1], [0, 0], [1, 1], [1, 0], [0, 0]];
      for (let k = 0; k < 6; k++) {
        pos[p + k * 3] = x; pos[p + k * 3 + 1] = y; pos[p + k * 3 + 2] = z;
        uv[u + k * 2] = uvs[k][0]; uv[u + k * 2 + 1] = uvs[k][1];
        vid[v + k] = i;
      }
    }
    geo.setAttribute('position', new Z.S.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new Z.S.BufferAttribute(uv, 2));
    geo.setAttribute('vid', new Z.S.BufferAttribute(vid, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, center: { value: new Z.M.Vector3() }, wind: { value: new Z.M.Vector2(1.0, 0.3) }, amount: { value: 0 }, color: { value: new Z.M.Color(0.75, 0.82, 0.92) } },
      vertexShader: `attribute float vid; uniform float t; uniform vec3 center; uniform vec2 wind; uniform float amount; varying float vA; varying vec2 vUv;
        void main(){
          vUv = uv;
          float idx = floor(vid + 0.5);
          vA = step(fract(idx * 0.6180339), amount);
          float y = mod(position.y - t * 20.0, 22.0);
          vec3 w = vec3(mod(position.x + wind.x * t * 3.2 - center.x + 24.0, 48.0) - 24.0, y - 5.0, mod(position.z + wind.y * t * 3.2 - center.z + 24.0, 48.0) - 24.0);
          float isBot = 1.0 - uv.y;
          float dropLen = 0.42 + fract(idx * 0.317) * 0.34;
          w.y -= dropLen * isBot;
          w.xz -= wind * 0.085 * isBot;
          vec3 wp = center + w;
          vec3 toCam = normalize(cameraPosition - wp);
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
          float halfW = 0.012 + clamp(length(wp - cameraPosition) * 0.0012, 0.0, 0.02);
          wp += right * ((uv.x - 0.5) * 2.0 * halfW);
          float distFade = 1.0 - smoothstep(12.0, 24.0, length(w.xz));
          vA *= distFade;
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: `uniform vec3 color; varying float vA; varying vec2 vUv;
        void main(){
          if (vA < 0.02) discard;
          float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
          float along = sin(vUv.y * 3.14159);
          float a = across * across * along * 0.24 * vA;
          if (a < 0.005) discard;
          gl_FragColor = vec4(pow(color, vec3(2.2)), a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    mat.light = true; rain = new Z.S.Mesh(geo, mat); rain.frustumCulled = false; rain.renderOrder = 6; scene.add(rain);
    // snow and ash share a point field
    const M = 4000, g2 = new Z.S.BufferGeometry(), p2 = new Float32Array(M * 3);
    for (let i = 0; i < M; i++) p2.set([R(25), frand() * 20, R(25)], i * 3);
    g2.setAttribute('position', new Z.S.BufferAttribute(p2, 3));
    const vid2 = new Float32Array(M); for (let i = 0; i < M; i++) vid2[i] = i; g2.setAttribute('vid', new Z.S.BufferAttribute(vid2, 1));
    const m2 = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, center: { value: new Z.M.Vector3() }, amount: { value: 0 }, color: { value: new Z.M.Color(1, 1, 1) }, speed: { value: 1 }, map: { value: Z.T.soft } },
      vertexShader: `attribute float vid; uniform float t; uniform vec3 center; uniform float amount; uniform float speed; varying float vA;
        void main(){ vec3 p = position; float id = vid; vA = step(fract(id * 0.6180339), amount);
        float y = mod(p.y - t * speed, 20.0); vec3 w = vec3(mod(p.x + sin(t * 0.7 + id) * 0.8 - center.x + 25.0, 50.0) - 25.0, y - 6.0, mod(p.z + cos(t * 0.5 + id * 1.3) * 0.8 - center.z + 25.0, 50.0) - 25.0);
        vec4 mv = viewMatrix * vec4(center + w, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 60.0 / max(1.0, -mv.z); }`,
      fragmentShader: `uniform vec3 color; uniform sampler2D map; varying float vA; void main(){ if (vA < 0.5) discard; float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(pow(color, vec3(2.2)), a * 0.85); }`, transparent: true, depthWrite: false });
    m2.light = true; snow = new Z.S.Points(g2, m2); snow.frustumCulled = false; scene.add(snow);
  }
  FX.weather = (dt, t, s, camPos) => {
    rain.material.uniforms.t.value = t; rain.material.uniforms.center.value.copy(camPos); rain.material.uniforms.amount.value = s.indoors ? 0 : s.rain;
    rain.material.uniforms.color.value.setRGB(0.35 + s.day * 0.35, 0.4 + s.day * 0.35, 0.5 + s.day * 0.35); rain.visible = s.rain > 0.01;
    // Overhaul 11: rain splashes on the ground around you. They take their random numbers from their own
    // generator, so the game's own random numbers (and seeded test runs) don't change when it rains.
    if (s.rain > 0.05 && !s.indoors && Z.World.groundAt) {
      splashAcc += dt * s.rain * 140;
      while (splashAcc >= 1) {
        splashAcc -= 1;
        const a = srand() * 6.28, rr = 1.2 + Math.sqrt(srand()) * 10;
        const x = camPos.x + Math.cos(a) * rr, z = camPos.z + Math.sin(a) * rr;
        const y = Z.World.groundAt(x, z, camPos.y + 4);
        if (!Number.isFinite(y)) continue;
        const sp = 0.35 + srand() * 0.4, l = 0.45 + s.day * 0.4;
        emit(norm, { x, y: y + 0.02, z, vx: (srand() - 0.5) * sp, vy: 0.9 + srand() * 0.8, vz: (srand() - 0.5) * sp, life: 0.22 + srand() * 0.12, s0: 0.03, s1: 0.012, r: l, g: l * 1.03, b: l * 1.1, a: 0.42, grav: 7, rot: srand() * 6.28 });
      }
    } else splashAcc = 0;
    snow.material.uniforms.t.value = t; snow.material.uniforms.center.value.copy(camPos);
    snow.material.uniforms.amount.value = s.indoors ? 0 : Math.max(s.snow, s.ash); snow.visible = s.snow + s.ash > 0.01;
    snow.material.uniforms.speed.value = s.ash > s.snow ? 0.6 : 1.4;
    snow.material.uniforms.color.value.setRGB(s.ash > s.snow ? 0.35 : 0.9 * (0.3 + s.day * 0.7), s.ash > s.snow ? 0.33 : 0.92 * (0.3 + s.day * 0.7), s.ash > s.snow ? 0.32 : (0.3 + s.day * 0.7));
    // fires on wrecks and barrels near the camera
    flames.step(dt, s, camPos);
    // Upgrade #19: Ambient Floating Indoor Dust Motes, Daytime Sunlit Pollen & Nighttime Meadow Fireflies!
    if (s.indoors) {
      if (frand() < dt * 11) {
        emit(norm, { x: camPos.x + R(5.5), y: camPos.y + R(2.2), z: camPos.z + R(5.5), vx: R(0.08), vy: 0.03 + R(0.06), vz: R(0.08), life: 3.4 + frand() * 2.2, s0: 0.024, s1: 0.012, r: 0.78, g: 0.74, b: 0.64, a: 0.24, fadeIn: 0.6 });
      }
    } else if (s.rain < 0.25 && s.snow < 0.25) {
      if (s.day < 0.35 && frand() < dt * 7) {
        // Bioluminescent warm twilight/night fireflies drifting over meadows & forest edges!
        emit(add, { x: camPos.x + R(14), y: camPos.y - 0.6 + frand() * 2.8, z: camPos.z + R(14), vx: R(0.42), vy: 0.12 + R(0.28), vz: R(0.42), life: 2.6 + frand() * 2.4, s0: 0.055, s1: 0.02, r: 1.4, g: 2.2, b: 0.45, a: 0.85, fadeIn: 0.55 });
      } else if (s.day > 0.45 && frand() < dt * 8) {
        // Sunlit floating woodland pollen specks
        emit(norm, { x: camPos.x + R(9), y: camPos.y + R(2.6), z: camPos.z + R(9), vx: s.wind * 0.45 + R(0.18), vy: 0.06 + R(0.08), vz: R(0.18), life: 3.2 + frand() * 2.0, s0: 0.026, s1: 0.014, r: 0.92, g: 0.88, b: 0.74, a: 0.26, fadeIn: 0.5 });
      }
    }
    // lightning in storms
    flashT -= dt;
    if (s.storm > 0 && frand() < dt * 0.08 * s.storm) { flashT = 0.25; FX.lightning = 1; Z.Audio && Z.Audio.thunder(200 + frand() * 1500); }
    FX.lightning = flashT > 0 ? (frand() < 0.6 ? 1 : 0.3) * (flashT / 0.25) : 0;
  };

  // ---------------------------------------------------------------- birds: flocks circling, scattering at gunfire
  let birds;
  function makeBirds() {
    const geo = new Z.S.BufferGeometry();
    geo.setAttribute('position', new Z.S.BufferAttribute(new Float32Array([0, 0, 0.12, -0.35, 0.05, -0.05, 0, 0, -0.1, 0, 0, 0.12, 0.35, 0.05, -0.05, 0, 0, -0.1]), 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.DoubleSide, fog: true });
    const N = 30; const m = new Z.S.InstancedMesh(geo, mat, N); m.frustumCulled = false; scene.add(m);
    birds = { m, list: [], N, scatter: 0 };
    for (let i = 0; i < N; i++) birds.list.push({ a: frand() * 6.28, r: 18 + frand() * 20, h: 22 + frand() * 10, sp: 0.15 + frand() * 0.15, ph: frand() * 6, cx: 0, cz: 0, flock: i % 3 });
  }
  const FLOCK_OFF = [[40, -30], [-50, 20], [10, 60]];
  FX.scatterBirds = () => { birds.scatter = 4; };
  FX.updateBirds = (dt, t, camPos, day) => {
    birds.m.visible = day > 0.25;
    if (!birds.m.visible) return;
    birds.scatter = Math.max(0, birds.scatter - dt);
    for (let i = 0; i < birds.N; i++) {
      const b = birds.list[i];
      const fc = FLOCK_OFF[b.flock];
      b.cx = lerp(b.cx, camPos.x + fc[0], dt * 0.05); b.cz = lerp(b.cz, camPos.z + fc[1], dt * 0.05);
      b.a += dt * b.sp * (1 + birds.scatter); const rr = b.r * (1 + birds.scatter * 0.3);
      _o.position.set(b.cx + Math.cos(b.a) * rr, b.h + Math.sin(t * 0.3 + b.ph) * 2 + birds.scatter * 3, b.cz + Math.sin(b.a) * rr);
      _o.rotation.set(0, -b.a, Math.sin(t * 2 + b.ph) * 0.3);
      const flap = Math.sin(t * (12 + birds.scatter * 4) + b.ph);
      _o.scale.set(1, 1 + flap * 1.2, 1);
      _o.updateMatrix(); birds.m.setMatrixAt(i, _o.matrix);
    }
    birds.m.instanceMatrix.needsUpdate = true;
  };

  FX.update = (dt, fog) => {
    if (FX.plumes && FX.plumes.length) {
      for (let i = FX.plumes.length - 1; i >= 0; i--) {
        const pl = FX.plumes[i];
        pl.t -= dt;
        if (pl.t <= 0) { FX.plumes.splice(i, 1); continue; }
        pl.acc += dt * (4.5 + pl.scale * 2.5);
        while (pl.acc >= 1) {
          pl.acc -= 1;
          const k = clamp(pl.t / pl.max, 0.2, 1);
          emit(norm, { x: pl.x + R(0.45 * pl.scale), y: pl.y, z: pl.z + R(0.45 * pl.scale), vx: 0.55 + R(0.35), vy: 1.6 + frand() * 1.4, vz: 0.2 + R(0.35), life: 3.4 + frand() * 2.2, s0: 0.45 * pl.scale, s1: 2.8 * pl.scale, r: 0.09, g: 0.085, b: 0.085, a: 0.58 * k, fadeIn: 0.35, vr: R(0.6), drag: 0.015 });
          if (pl.t > pl.max * 0.45 && frand() < 0.35) {
            emit(add, { x: pl.x + R(0.35 * pl.scale), y: pl.y - 0.1, z: pl.z + R(0.35 * pl.scale), vx: R(0.5), vy: 1.8 + frand() * 1.8, vz: R(0.5), life: 0.7 + frand() * 0.5, s0: 0.24 * pl.scale, s1: 0.04, r: 2.6, g: 1.1, b: 0.25, a: 0.8 });
          }
        }
      }
    }
    stepPool(add, dt); stepPool(norm, dt);
    for (const P of [add, norm]) { P.mat.uniforms.fogColor.value.copy(fog.color); P.mat.uniforms.fogDensity.value = fog.density; P.mat.uniforms.scale.value = innerHeight * 0.9; } flames.m.uniforms.fogDensity.value = fog.density;
    for (const L of FX.lights) { L.t = Math.max(0, L.t - dt); L.l.intensity = L.max ? L.i * (L.t / L.max) : 0; }
    for (const t of tracerPool) { if (t.t > 0) { t.t -= dt; if (t.t <= 0) t.m.visible = false; } }
    FX.flashAmt = Math.max(0, (FX.flashAmt || 0) - dt * 3.8);
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; b.t -= dt;
      b.mat.opacity = Math.max(0, b.t / b.max);
      if (b.t <= 0) { scene && scene.remove(b.g); Z.disposeObj && Z.disposeObj(b.g); b.mat && b.mat.dispose && b.mat.dispose(); bolts.splice(i, 1); }
    }
  };
  FX.still = () => { for (const P of [add, norm]) for (const q of P.p) q.alive = false; }; // nothing in the air
  FX.clear = () => { FX.still(); for (const k in decals) { decals[k].m.count = 0; decals[k].i = 0; decals[k].full = false; } if (footprints) { footprints.m.count = 0; footprints.i = 0; footprints.full = false; } if (tireTracks) { tireTracks.m.count = 0; tireTracks.i = 0; tireTracks.full = false; } for (const b of bolts) { scene && scene.remove(b.g); Z.disposeObj && Z.disposeObj(b.g); b.mat && b.mat.dispose && b.mat.dispose(); } bolts.length = 0; if (FX.plumes) FX.plumes.length = 0; };
})();
