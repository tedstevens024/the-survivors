// Hold the Yard engine, step E3: our own math library.
// Vectors, matrices, quaternions, euler angles, colours, boxes, spheres, rays and planes,
// written for this game. Method names follow the conventions the game code already uses,
// so the rest of the engine can move over one piece at a time.
// Matrices are column-major (elements[col * n + row]); set() takes arguments row by row.
(function () {
  'use strict';
  const Z = window.Z = window.Z || {};
  const M = Z.M = Z.M || {};

  // ---------- small helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const emod = (n, m) => ((n % m) + m) % m;
  const lerp = (a, b, t) => (1 - t) * a + t * b;
  let seed = 1234567, uuidN = 0;
  M.MathUtils = {
    DEG2RAD: Math.PI / 180, RAD2DEG: 180 / Math.PI,
    // Ids only need to be unique, so they come from a counter and never touch Math.random: making a
    // material or a render target must not change the game's random numbers (seeded runs stay comparable).
    generateUUID() {
      const n = ++uuidN, mix = (x) => { x = Math.imul(x ^ (x >>> 16), 0x7feb352d); x = Math.imul(x ^ (x >>> 15), 0x846ca68b); return (x ^ (x >>> 16)) >>> 0; };
      const hx = (v) => v.toString(16).padStart(8, '0');
      const s = hx(mix(n)) + hx(mix(n + 0x9e3779b9)) + hx(mix(n ^ 0x51ed270b)) + hx(n >>> 0);
      return (s.slice(0, 8) + '-' + s.slice(8, 12) + '-4' + s.slice(13, 16) + '-' + ((parseInt(s[16], 16) & 3) | 8).toString(16) + s.slice(17, 20) + '-' + s.slice(20)).toUpperCase();
    },
    clamp, euclideanModulo: emod, lerp,
    mapLinear: (x, a1, a2, b1, b2) => b1 + (x - a1) * (b2 - b1) / (a2 - a1),
    inverseLerp: (x, y, v) => (x !== y ? (v - x) / (y - x) : 0),
    damp: (x, y, l, dt) => lerp(x, y, 1 - Math.exp(-l * dt)),
    pingpong: (x, len = 1) => len - Math.abs(emod(x, len * 2) - len),
    smoothstep(x, a, b) { if (x <= a) return 0; if (x >= b) return 1; x = (x - a) / (b - a); return x * x * (3 - 2 * x); },
    smootherstep(x, a, b) { if (x <= a) return 0; if (x >= b) return 1; x = (x - a) / (b - a); return x * x * x * (x * (x * 6 - 15) + 10); },
    randInt: (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1)),
    randFloat: (lo, hi) => lo + Math.random() * (hi - lo),
    randFloatSpread: (r) => r * (0.5 - Math.random()),
    seededRandom(s) { if (s !== undefined) seed = s % 2147483647; seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; },
    degToRad: (d) => d * Math.PI / 180, radToDeg: (r) => r * 180 / Math.PI,
    isPowerOfTwo: (v) => (v & (v - 1)) === 0 && v !== 0,
    ceilPowerOfTwo: (v) => Math.pow(2, Math.ceil(Math.log(v) / Math.LN2)),
    floorPowerOfTwo: (v) => Math.pow(2, Math.floor(Math.log(v) / Math.LN2)),
  };

  // ---------- Vector2 ----------
  class Vector2 {
    constructor(x = 0, y = 0) { this.x = x; this.y = y; }
    get width() { return this.x; } set width(v) { this.x = v; }
    get height() { return this.y; } set height(v) { this.y = v; }
    set(x, y) { this.x = x; this.y = y; return this; }
    setScalar(s) { this.x = this.y = s; return this; }
    setX(x) { this.x = x; return this; } setY(y) { this.y = y; return this; }
    setComponent(i, v) { if (i === 0) this.x = v; else if (i === 1) this.y = v; else throw new Error('index is out of range: ' + i); return this; }
    getComponent(i) { if (i === 0) return this.x; if (i === 1) return this.y; throw new Error('index is out of range: ' + i); }
    clone() { return new this.constructor(this.x, this.y); }
    copy(v) { this.x = v.x; this.y = v.y; return this; }
    add(v) { this.x += v.x; this.y += v.y; return this; }
    addScalar(s) { this.x += s; this.y += s; return this; }
    addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; return this; }
    subScalar(s) { this.x -= s; this.y -= s; return this; }
    subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; return this; }
    multiply(v) { this.x *= v.x; this.y *= v.y; return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; return this; }
    divide(v) { this.x /= v.x; this.y /= v.y; return this; }
    divideScalar(s) { return this.multiplyScalar(1 / s); }
    applyMatrix3(m) { const x = this.x, y = this.y, e = m.elements; this.x = e[0] * x + e[3] * y + e[6]; this.y = e[1] * x + e[4] * y + e[7]; return this; }
    min(v) { this.x = Math.min(this.x, v.x); this.y = Math.min(this.y, v.y); return this; }
    max(v) { this.x = Math.max(this.x, v.x); this.y = Math.max(this.y, v.y); return this; }
    clamp(a, b) { this.x = Math.max(a.x, Math.min(b.x, this.x)); this.y = Math.max(a.y, Math.min(b.y, this.y)); return this; }
    clampScalar(a, b) { this.x = Math.max(a, Math.min(b, this.x)); this.y = Math.max(a, Math.min(b, this.y)); return this; }
    clampLength(a, b) { const l = this.length(); return this.divideScalar(l || 1).multiplyScalar(Math.max(a, Math.min(b, l))); }
    floor() { this.x = Math.floor(this.x); this.y = Math.floor(this.y); return this; }
    ceil() { this.x = Math.ceil(this.x); this.y = Math.ceil(this.y); return this; }
    round() { this.x = Math.round(this.x); this.y = Math.round(this.y); return this; }
    roundToZero() { this.x = this.x < 0 ? Math.ceil(this.x) : Math.floor(this.x); this.y = this.y < 0 ? Math.ceil(this.y) : Math.floor(this.y); return this; }
    negate() { this.x = -this.x; this.y = -this.y; return this; }
    dot(v) { return this.x * v.x + this.y * v.y; }
    cross(v) { return this.x * v.y - this.y * v.x; }
    lengthSq() { return this.x * this.x + this.y * this.y; }
    length() { return Math.sqrt(this.x * this.x + this.y * this.y); }
    manhattanLength() { return Math.abs(this.x) + Math.abs(this.y); }
    normalize() { return this.divideScalar(this.length() || 1); }
    angle() { return Math.atan2(-this.y, -this.x) + Math.PI; }
    distanceTo(v) { return Math.sqrt(this.distanceToSquared(v)); }
    distanceToSquared(v) { const dx = this.x - v.x, dy = this.y - v.y; return dx * dx + dy * dy; }
    manhattanDistanceTo(v) { return Math.abs(this.x - v.x) + Math.abs(this.y - v.y); }
    setLength(l) { return this.normalize().multiplyScalar(l); }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; return this; }
    lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; return this; }
    equals(v) { return v.x === this.x && v.y === this.y; }
    fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; return this; }
    toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; return a; }
    fromBufferAttribute(at, i) { this.x = at.getX(i); this.y = at.getY(i); return this; }
    rotateAround(c, ang) { const co = Math.cos(ang), s = Math.sin(ang), x = this.x - c.x, y = this.y - c.y; this.x = x * co - y * s + c.x; this.y = x * s + y * co + c.y; return this; }
    random() { this.x = Math.random(); this.y = Math.random(); return this; }
  }
  Vector2.prototype.isVector2 = true;

  // ---------- Vector3 ----------
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { if (z === undefined) z = this.z; this.x = x; this.y = y; this.z = z; return this; }
    setScalar(s) { this.x = this.y = this.z = s; return this; }
    setX(x) { this.x = x; return this; } setY(y) { this.y = y; return this; } setZ(z) { this.z = z; return this; }
    setComponent(i, v) { if (i === 0) this.x = v; else if (i === 1) this.y = v; else if (i === 2) this.z = v; else throw new Error('index is out of range: ' + i); return this; }
    getComponent(i) { if (i === 0) return this.x; if (i === 1) return this.y; if (i === 2) return this.z; throw new Error('index is out of range: ' + i); }
    clone() { return new this.constructor(this.x, this.y, this.z); }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
    addScalar(s) { this.x += s; this.y += s; this.z += s; return this; }
    addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
    subScalar(s) { this.x -= s; this.y -= s; this.z -= s; return this; }
    subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
    multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
    multiplyVectors(a, b) { this.x = a.x * b.x; this.y = a.y * b.y; this.z = a.z * b.z; return this; }
    applyEuler(e) { return this.applyQuaternion(_qa.setFromEuler(e)); }
    applyAxisAngle(axis, ang) { return this.applyQuaternion(_qa.setFromAxisAngle(axis, ang)); }
    applyMatrix3(m) { const x = this.x, y = this.y, z = this.z, e = m.elements; this.x = e[0] * x + e[3] * y + e[6] * z; this.y = e[1] * x + e[4] * y + e[7] * z; this.z = e[2] * x + e[5] * y + e[8] * z; return this; }
    applyNormalMatrix(m) { return this.applyMatrix3(m).normalize(); }
    applyMatrix4(m) {
      const x = this.x, y = this.y, z = this.z, e = m.elements, w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
      this.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w; this.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w; this.z = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w; return this;
    }
    applyQuaternion(q) {
      // v' = q v q*, expanded
      const x = this.x, y = this.y, z = this.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
      const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
      this.x = ix * qw - iw * qx - iy * qz + iz * qy; this.y = iy * qw - iw * qy - iz * qx + ix * qz; this.z = iz * qw - iw * qz - ix * qy + iy * qx; return this;
    }
    project(cam) { return this.applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); }
    unproject(cam) { return this.applyMatrix4(cam.projectionMatrixInverse).applyMatrix4(cam.matrixWorld); }
    transformDirection(m) { const x = this.x, y = this.y, z = this.z, e = m.elements; this.x = e[0] * x + e[4] * y + e[8] * z; this.y = e[1] * x + e[5] * y + e[9] * z; this.z = e[2] * x + e[6] * y + e[10] * z; return this.normalize(); }
    divide(v) { this.x /= v.x; this.y /= v.y; this.z /= v.z; return this; }
    divideScalar(s) { return this.multiplyScalar(1 / s); }
    min(v) { this.x = Math.min(this.x, v.x); this.y = Math.min(this.y, v.y); this.z = Math.min(this.z, v.z); return this; }
    max(v) { this.x = Math.max(this.x, v.x); this.y = Math.max(this.y, v.y); this.z = Math.max(this.z, v.z); return this; }
    clamp(a, b) { this.x = Math.max(a.x, Math.min(b.x, this.x)); this.y = Math.max(a.y, Math.min(b.y, this.y)); this.z = Math.max(a.z, Math.min(b.z, this.z)); return this; }
    clampScalar(a, b) { this.x = Math.max(a, Math.min(b, this.x)); this.y = Math.max(a, Math.min(b, this.y)); this.z = Math.max(a, Math.min(b, this.z)); return this; }
    clampLength(a, b) { const l = this.length(); return this.divideScalar(l || 1).multiplyScalar(Math.max(a, Math.min(b, l))); }
    floor() { this.x = Math.floor(this.x); this.y = Math.floor(this.y); this.z = Math.floor(this.z); return this; }
    ceil() { this.x = Math.ceil(this.x); this.y = Math.ceil(this.y); this.z = Math.ceil(this.z); return this; }
    round() { this.x = Math.round(this.x); this.y = Math.round(this.y); this.z = Math.round(this.z); return this; }
    roundToZero() { const r = (v) => (v < 0 ? Math.ceil(v) : Math.floor(v)); this.x = r(this.x); this.y = r(this.y); this.z = r(this.z); return this; }
    negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
    length() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
    manhattanLength() { return Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z); }
    normalize() { return this.divideScalar(this.length() || 1); }
    setLength(l) { return this.normalize().multiplyScalar(l); }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
    lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
    cross(v) { return this.crossVectors(this, v); }
    crossVectors(a, b) { const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z; this.x = ay * bz - az * by; this.y = az * bx - ax * bz; this.z = ax * by - ay * bx; return this; }
    projectOnVector(v) { const d = v.lengthSq(); if (d === 0) return this.set(0, 0, 0); const s = v.dot(this) / d; return this.copy(v).multiplyScalar(s); }
    projectOnPlane(n) { _va.copy(this).projectOnVector(n); return this.sub(_va); }
    reflect(n) { return this.sub(_va.copy(n).multiplyScalar(2 * this.dot(n))); }
    angleTo(v) { const d = Math.sqrt(this.lengthSq() * v.lengthSq()); if (d === 0) return Math.PI / 2; return Math.acos(clamp(this.dot(v) / d, -1, 1)); }
    distanceTo(v) { return Math.sqrt(this.distanceToSquared(v)); }
    distanceToSquared(v) { const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z; return dx * dx + dy * dy + dz * dz; }
    manhattanDistanceTo(v) { return Math.abs(this.x - v.x) + Math.abs(this.y - v.y) + Math.abs(this.z - v.z); }
    setFromSpherical(s) { return this.setFromSphericalCoords(s.radius, s.phi, s.theta); }
    setFromSphericalCoords(r, phi, th) { const sp = Math.sin(phi) * r; this.x = sp * Math.sin(th); this.y = Math.cos(phi) * r; this.z = sp * Math.cos(th); return this; }
    setFromCylindrical(c) { return this.setFromCylindricalCoords(c.radius, c.theta, c.y); }
    setFromCylindricalCoords(r, th, y) { this.x = r * Math.sin(th); this.y = y; this.z = r * Math.cos(th); return this; }
    setFromMatrixPosition(m) { const e = m.elements; this.x = e[12]; this.y = e[13]; this.z = e[14]; return this; }
    setFromMatrixScale(m) { const sx = this.setFromMatrixColumn(m, 0).length(), sy = this.setFromMatrixColumn(m, 1).length(), sz = this.setFromMatrixColumn(m, 2).length(); this.x = sx; this.y = sy; this.z = sz; return this; }
    setFromMatrixColumn(m, i) { return this.fromArray(m.elements, i * 4); }
    setFromMatrix3Column(m, i) { return this.fromArray(m.elements, i * 3); }
    equals(v) { return v.x === this.x && v.y === this.y && v.z === this.z; }
    fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; return this; }
    toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; return a; }
    fromBufferAttribute(at, i) { this.x = at.getX(i); this.y = at.getY(i); this.z = at.getZ(i); return this; }
    random() { this.x = Math.random(); this.y = Math.random(); this.z = Math.random(); return this; }
  }
  Vector3.prototype.isVector3 = true;

  // ---------- Vector4 ----------
  class Vector4 {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
    get width() { return this.z; } set width(v) { this.z = v; }
    get height() { return this.w; } set height(v) { this.w = v; }
    set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
    setScalar(s) { this.x = this.y = this.z = this.w = s; return this; }
    setX(v) { this.x = v; return this; } setY(v) { this.y = v; return this; } setZ(v) { this.z = v; return this; } setW(v) { this.w = v; return this; }
    setComponent(i, v) { if (i === 0) this.x = v; else if (i === 1) this.y = v; else if (i === 2) this.z = v; else if (i === 3) this.w = v; else throw new Error('index is out of range: ' + i); return this; }
    getComponent(i) { if (i === 0) return this.x; if (i === 1) return this.y; if (i === 2) return this.z; if (i === 3) return this.w; throw new Error('index is out of range: ' + i); }
    clone() { return new this.constructor(this.x, this.y, this.z, this.w); }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w !== undefined ? v.w : 1; return this; }
    add(v) { this.x += v.x; this.y += v.y; this.z += v.z; this.w += v.w; return this; }
    addScalar(s) { this.x += s; this.y += s; this.z += s; this.w += s; return this; }
    addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; this.w = a.w + b.w; return this; }
    addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; this.w += v.w * s; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; this.w -= v.w; return this; }
    subScalar(s) { this.x -= s; this.y -= s; this.z -= s; this.w -= s; return this; }
    subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; this.w = a.w - b.w; return this; }
    multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; this.w *= v.w; return this; }
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; this.w *= s; return this; }
    applyMatrix4(m) {
      const x = this.x, y = this.y, z = this.z, w = this.w, e = m.elements;
      this.x = e[0] * x + e[4] * y + e[8] * z + e[12] * w; this.y = e[1] * x + e[5] * y + e[9] * z + e[13] * w;
      this.z = e[2] * x + e[6] * y + e[10] * z + e[14] * w; this.w = e[3] * x + e[7] * y + e[11] * z + e[15] * w; return this;
    }
    divideScalar(s) { return this.multiplyScalar(1 / s); }
    setAxisAngleFromQuaternion(q) { this.w = 2 * Math.acos(q.w); const s = Math.sqrt(1 - q.w * q.w); if (s < 0.0001) { this.x = 1; this.y = 0; this.z = 0; } else { this.x = q.x / s; this.y = q.y / s; this.z = q.z / s; } return this; }
    min(v) { this.x = Math.min(this.x, v.x); this.y = Math.min(this.y, v.y); this.z = Math.min(this.z, v.z); this.w = Math.min(this.w, v.w); return this; }
    max(v) { this.x = Math.max(this.x, v.x); this.y = Math.max(this.y, v.y); this.z = Math.max(this.z, v.z); this.w = Math.max(this.w, v.w); return this; }
    clampScalar(a, b) { this.x = clamp(this.x, a, b); this.y = clamp(this.y, a, b); this.z = clamp(this.z, a, b); this.w = clamp(this.w, a, b); return this; }
    floor() { this.x = Math.floor(this.x); this.y = Math.floor(this.y); this.z = Math.floor(this.z); this.w = Math.floor(this.w); return this; }
    round() { this.x = Math.round(this.x); this.y = Math.round(this.y); this.z = Math.round(this.z); this.w = Math.round(this.w); return this; }
    negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; this.w = -this.w; return this; }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z + this.w * v.w; }
    lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w; }
    length() { return Math.sqrt(this.lengthSq()); }
    manhattanLength() { return Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z) + Math.abs(this.w); }
    normalize() { return this.divideScalar(this.length() || 1); }
    setLength(l) { return this.normalize().multiplyScalar(l); }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; this.w += (v.w - this.w) * t; return this; }
    lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; this.w = a.w + (b.w - a.w) * t; return this; }
    equals(v) { return v.x === this.x && v.y === this.y && v.z === this.z && v.w === this.w; }
    fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; this.w = a[o + 3]; return this; }
    toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; return a; }
    fromBufferAttribute(at, i) { this.x = at.getX(i); this.y = at.getY(i); this.z = at.getZ(i); this.w = at.getW(i); return this; }
  }
  Vector4.prototype.isVector4 = true;

  // ---------- Matrix3 ----------
  class Matrix3 {
    constructor() { this.elements = [1, 0, 0, 0, 1, 0, 0, 0, 1]; }
    set(a, b, c, d, e, f, g, h, i) { const t = this.elements; t[0] = a; t[1] = d; t[2] = g; t[3] = b; t[4] = e; t[5] = h; t[6] = c; t[7] = f; t[8] = i; return this; }
    identity() { return this.set(1, 0, 0, 0, 1, 0, 0, 0, 1); }
    copy(m) { const t = this.elements, s = m.elements; for (let i = 0; i < 9; i++) t[i] = s[i]; return this; }
    extractBasis(x, y, z) { x.setFromMatrix3Column(this, 0); y.setFromMatrix3Column(this, 1); z.setFromMatrix3Column(this, 2); return this; }
    setFromMatrix4(m) { const e = m.elements; return this.set(e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]); }
    multiply(m) { return this.multiplyMatrices(this, m); }
    premultiply(m) { return this.multiplyMatrices(m, this); }
    multiplyMatrices(a, b) {
      const A = a.elements, B = b.elements, t = this.elements;
      const a0 = A[0], a1 = A[1], a2 = A[2], a3 = A[3], a4 = A[4], a5 = A[5], a6 = A[6], a7 = A[7], a8 = A[8];
      const b0 = B[0], b1 = B[1], b2 = B[2], b3 = B[3], b4 = B[4], b5 = B[5], b6 = B[6], b7 = B[7], b8 = B[8];
      t[0] = a0 * b0 + a3 * b1 + a6 * b2; t[3] = a0 * b3 + a3 * b4 + a6 * b5; t[6] = a0 * b6 + a3 * b7 + a6 * b8;
      t[1] = a1 * b0 + a4 * b1 + a7 * b2; t[4] = a1 * b3 + a4 * b4 + a7 * b5; t[7] = a1 * b6 + a4 * b7 + a7 * b8;
      t[2] = a2 * b0 + a5 * b1 + a8 * b2; t[5] = a2 * b3 + a5 * b4 + a8 * b5; t[8] = a2 * b6 + a5 * b7 + a8 * b8;
      return this;
    }
    multiplyScalar(s) { const t = this.elements; for (let i = 0; i < 9; i++) t[i] *= s; return this; }
    determinant() { const t = this.elements, a = t[0], b = t[3], c = t[6], d = t[1], e = t[4], f = t[7], g = t[2], h = t[5], i = t[8]; return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g); }
    invert() {
      const t = this.elements, a = t[0], b = t[3], c = t[6], d = t[1], e = t[4], f = t[7], g = t[2], h = t[5], i = t[8];
      const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
      if (det === 0) return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0);
      const k = 1 / det;
      return this.set(A * k, (c * h - b * i) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, (c * d - a * f) * k, C * k, (b * g - a * h) * k, (a * e - b * d) * k);
    }
    transpose() { const t = this.elements; let s; s = t[1]; t[1] = t[3]; t[3] = s; s = t[2]; t[2] = t[6]; t[6] = s; s = t[5]; t[5] = t[7]; t[7] = s; return this; }
    getNormalMatrix(m4) { return this.setFromMatrix4(m4).invert().transpose(); }
    transposeIntoArray(r) { const m = this.elements; r[0] = m[0]; r[1] = m[3]; r[2] = m[6]; r[3] = m[1]; r[4] = m[4]; r[5] = m[7]; r[6] = m[2]; r[7] = m[5]; r[8] = m[8]; return this; }
    setUvTransform(tx, ty, sx, sy, rot, cx, cy) { const c = Math.cos(rot), s = Math.sin(rot); return this.set(sx * c, sx * s, -sx * (c * cx + s * cy) + cx + tx, -sy * s, sy * c, -sy * (-s * cx + c * cy) + cy + ty, 0, 0, 1); }
    scale(sx, sy) { const t = this.elements; t[0] *= sx; t[3] *= sx; t[6] *= sx; t[1] *= sy; t[4] *= sy; t[7] *= sy; return this; }
    rotate(th) {
      const c = Math.cos(th), s = Math.sin(th), t = this.elements, a11 = t[0], a12 = t[3], a13 = t[6], a21 = t[1], a22 = t[4], a23 = t[7];
      t[0] = c * a11 + s * a21; t[3] = c * a12 + s * a22; t[6] = c * a13 + s * a23; t[1] = -s * a11 + c * a21; t[4] = -s * a12 + c * a22; t[7] = -s * a13 + c * a23; return this;
    }
    translate(tx, ty) { const t = this.elements; t[0] += tx * t[2]; t[3] += tx * t[5]; t[6] += tx * t[8]; t[1] += ty * t[2]; t[4] += ty * t[5]; t[7] += ty * t[8]; return this; }
    equals(m) { const a = this.elements, b = m.elements; for (let i = 0; i < 9; i++) if (a[i] !== b[i]) return false; return true; }
    fromArray(a, o = 0) { for (let i = 0; i < 9; i++) this.elements[i] = a[i + o]; return this; }
    toArray(a = [], o = 0) { const t = this.elements; for (let i = 0; i < 9; i++) a[o + i] = t[i]; return a; }
    clone() { return new this.constructor().fromArray(this.elements); }
  }
  Matrix3.prototype.isMatrix3 = true;

  // ---------- Matrix4 ----------
  class Matrix4 {
    constructor() { this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
    set(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44) {
      const t = this.elements;
      t[0] = n11; t[4] = n12; t[8] = n13; t[12] = n14; t[1] = n21; t[5] = n22; t[9] = n23; t[13] = n24;
      t[2] = n31; t[6] = n32; t[10] = n33; t[14] = n34; t[3] = n41; t[7] = n42; t[11] = n43; t[15] = n44; return this;
    }
    identity() { return this.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); }
    clone() { return new Matrix4().fromArray(this.elements); }
    copy(m) { const t = this.elements, s = m.elements; for (let i = 0; i < 16; i++) t[i] = s[i]; return this; }
    copyPosition(m) { const t = this.elements, s = m.elements; t[12] = s[12]; t[13] = s[13]; t[14] = s[14]; return this; }
    setFromMatrix3(m) { const e = m.elements; return this.set(e[0], e[3], e[6], 0, e[1], e[4], e[7], 0, e[2], e[5], e[8], 0, 0, 0, 0, 1); }
    extractBasis(x, y, z) { x.setFromMatrixColumn(this, 0); y.setFromMatrixColumn(this, 1); z.setFromMatrixColumn(this, 2); return this; }
    makeBasis(x, y, z) { return this.set(x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, 0, 0, 0, 1); }
    extractRotation(m) {
      const t = this.elements, s = m.elements;
      const sx = 1 / _vb.setFromMatrixColumn(m, 0).length(), sy = 1 / _vb.setFromMatrixColumn(m, 1).length(), sz = 1 / _vb.setFromMatrixColumn(m, 2).length();
      t[0] = s[0] * sx; t[1] = s[1] * sx; t[2] = s[2] * sx; t[3] = 0; t[4] = s[4] * sy; t[5] = s[5] * sy; t[6] = s[6] * sy; t[7] = 0;
      t[8] = s[8] * sz; t[9] = s[9] * sz; t[10] = s[10] * sz; t[11] = 0; t[12] = 0; t[13] = 0; t[14] = 0; t[15] = 1; return this;
    }
    makeRotationFromEuler(e) { _qb.setFromEuler(e); return this.compose(_ZERO, _qb, _ONE); }
    makeRotationFromQuaternion(q) { return this.compose(_ZERO, q, _ONE); }
    lookAt(eye, target, up) {
      const t = this.elements;
      _vz.subVectors(eye, target); if (_vz.lengthSq() === 0) _vz.z = 1; _vz.normalize();
      _vx.crossVectors(up, _vz);
      if (_vx.lengthSq() === 0) { if (Math.abs(up.z) === 1) _vz.x += 0.0001; else _vz.z += 0.0001; _vz.normalize(); _vx.crossVectors(up, _vz); }
      _vx.normalize(); _vy.crossVectors(_vz, _vx);
      t[0] = _vx.x; t[4] = _vy.x; t[8] = _vz.x; t[1] = _vx.y; t[5] = _vy.y; t[9] = _vz.y; t[2] = _vx.z; t[6] = _vy.z; t[10] = _vz.z; return this;
    }
    multiply(m) { return this.multiplyMatrices(this, m); }
    premultiply(m) { return this.multiplyMatrices(m, this); }
    multiplyMatrices(a, b) {
      const A = a.elements, B = b.elements, t = this.elements;
      const a11 = A[0], a12 = A[4], a13 = A[8], a14 = A[12], a21 = A[1], a22 = A[5], a23 = A[9], a24 = A[13];
      const a31 = A[2], a32 = A[6], a33 = A[10], a34 = A[14], a41 = A[3], a42 = A[7], a43 = A[11], a44 = A[15];
      const b11 = B[0], b12 = B[4], b13 = B[8], b14 = B[12], b21 = B[1], b22 = B[5], b23 = B[9], b24 = B[13];
      const b31 = B[2], b32 = B[6], b33 = B[10], b34 = B[14], b41 = B[3], b42 = B[7], b43 = B[11], b44 = B[15];
      t[0] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41; t[4] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42;
      t[8] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43; t[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44;
      t[1] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41; t[5] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42;
      t[9] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43; t[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44;
      t[2] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41; t[6] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42;
      t[10] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43; t[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44;
      t[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41; t[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42;
      t[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43; t[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44;
      return this;
    }
    multiplyScalar(s) { const t = this.elements; for (let i = 0; i < 16; i++) t[i] *= s; return this; }
    // 2x2 sub-determinant expansion (pairs of rows)
    determinant() {
      const m = this.elements;
      const a = m[0], b = m[4], c = m[8], d = m[12], e = m[1], f = m[5], g = m[9], h = m[13];
      const i = m[2], j = m[6], k = m[10], l = m[14], mm = m[3], n = m[7], o = m[11], p = m[15];
      const s0 = a * f - b * e, s1 = a * g - c * e, s2 = a * h - d * e, s3 = b * g - c * f, s4 = b * h - d * f, s5 = c * h - d * g;
      const c5 = k * p - l * o, c4 = j * p - l * n, c3 = j * o - k * n, c2 = i * p - l * mm, c1 = i * o - k * mm, c0 = i * n - j * mm;
      return s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0;
    }
    transpose() {
      const t = this.elements; let s;
      s = t[1]; t[1] = t[4]; t[4] = s; s = t[2]; t[2] = t[8]; t[8] = s; s = t[6]; t[6] = t[9]; t[9] = s;
      s = t[3]; t[3] = t[12]; t[12] = s; s = t[7]; t[7] = t[13]; t[13] = s; s = t[11]; t[11] = t[14]; t[14] = s; return this;
    }
    setPosition(x, y, z) { const t = this.elements; if (x.isVector3) { t[12] = x.x; t[13] = x.y; t[14] = x.z; } else { t[12] = x; t[13] = y; t[14] = z; } return this; }
    invert() {
      // inverse via the same 2x2 sub-determinants as determinant()
      const m = this.elements;
      const a = m[0], b = m[4], c = m[8], d = m[12], e = m[1], f = m[5], g = m[9], h = m[13];
      const i = m[2], j = m[6], k = m[10], l = m[14], mm = m[3], n = m[7], o = m[11], p = m[15];
      const s0 = a * f - b * e, s1 = a * g - c * e, s2 = a * h - d * e, s3 = b * g - c * f, s4 = b * h - d * f, s5 = c * h - d * g;
      const c5 = k * p - l * o, c4 = j * p - l * n, c3 = j * o - k * n, c2 = i * p - l * mm, c1 = i * o - k * mm, c0 = i * n - j * mm;
      const det = s0 * c5 - s1 * c4 + s2 * c3 + s3 * c2 - s4 * c1 + s5 * c0;
      if (det === 0) return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      const q = 1 / det;
      return this.set(
        (f * c5 - g * c4 + h * c3) * q, (-b * c5 + c * c4 - d * c3) * q, (n * s5 - o * s4 + p * s3) * q, (-j * s5 + k * s4 - l * s3) * q,
        (-e * c5 + g * c2 - h * c1) * q, (a * c5 - c * c2 + d * c1) * q, (-mm * s5 + o * s2 - p * s1) * q, (i * s5 - k * s2 + l * s1) * q,
        (e * c4 - f * c2 + h * c0) * q, (-a * c4 + b * c2 - d * c0) * q, (mm * s4 - n * s2 + p * s0) * q, (-i * s4 + j * s2 - l * s0) * q,
        (-e * c3 + f * c1 - g * c0) * q, (a * c3 - b * c1 + c * c0) * q, (-mm * s3 + n * s1 - o * s0) * q, (i * s3 - j * s1 + k * s0) * q);
    }
    scale(v) { const t = this.elements, x = v.x, y = v.y, z = v.z; t[0] *= x; t[4] *= y; t[8] *= z; t[1] *= x; t[5] *= y; t[9] *= z; t[2] *= x; t[6] *= y; t[10] *= z; t[3] *= x; t[7] *= y; t[11] *= z; return this; }
    getMaxScaleOnAxis() { const t = this.elements; return Math.sqrt(Math.max(t[0] * t[0] + t[1] * t[1] + t[2] * t[2], t[4] * t[4] + t[5] * t[5] + t[6] * t[6], t[8] * t[8] + t[9] * t[9] + t[10] * t[10])); }
    makeTranslation(x, y, z) { return this.set(1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1); }
    makeRotationX(a) { const c = Math.cos(a), s = Math.sin(a); return this.set(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1); }
    makeRotationY(a) { const c = Math.cos(a), s = Math.sin(a); return this.set(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1); }
    makeRotationZ(a) { const c = Math.cos(a), s = Math.sin(a); return this.set(c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); }
    makeRotationAxis(ax, ang) {
      const c = Math.cos(ang), s = Math.sin(ang), k = 1 - c, x = ax.x, y = ax.y, z = ax.z, kx = k * x, ky = k * y;
      return this.set(kx * x + c, kx * y - s * z, kx * z + s * y, 0, kx * y + s * z, ky * y + c, ky * z - s * x, 0, kx * z - s * y, ky * z + s * x, k * z * z + c, 0, 0, 0, 0, 1);
    }
    makeScale(x, y, z) { return this.set(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1); }
    makeShear(x, y, z) { return this.set(1, y, z, 0, x, 1, z, 0, x, y, 1, 0, 0, 0, 0, 1); }
    compose(p, q, s) {
      const t = this.elements, x = q.x, y = q.y, z = q.z, w = q.w;
      const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      const sx = s.x, sy = s.y, sz = s.z;
      t[0] = (1 - (yy + zz)) * sx; t[1] = (xy + wz) * sx; t[2] = (xz - wy) * sx; t[3] = 0;
      t[4] = (xy - wz) * sy; t[5] = (1 - (xx + zz)) * sy; t[6] = (yz + wx) * sy; t[7] = 0;
      t[8] = (xz + wy) * sz; t[9] = (yz - wx) * sz; t[10] = (1 - (xx + yy)) * sz; t[11] = 0;
      t[12] = p.x; t[13] = p.y; t[14] = p.z; t[15] = 1; return this;
    }
    decompose(p, q, s) {
      const t = this.elements;
      let sx = _vb.set(t[0], t[1], t[2]).length();
      const sy = _vb.set(t[4], t[5], t[6]).length(), sz = _vb.set(t[8], t[9], t[10]).length();
      if (this.determinant() < 0) sx = -sx;
      p.x = t[12]; p.y = t[13]; p.z = t[14];
      _mb.copy(this); const r = _mb.elements, ix = 1 / sx, iy = 1 / sy, iz = 1 / sz;
      r[0] *= ix; r[1] *= ix; r[2] *= ix; r[4] *= iy; r[5] *= iy; r[6] *= iy; r[8] *= iz; r[9] *= iz; r[10] *= iz;
      q.setFromRotationMatrix(_mb); s.x = sx; s.y = sy; s.z = sz; return this;
    }
    makePerspective(l, r, top, bot, near, far) {
      return this.set(2 * near / (r - l), 0, (r + l) / (r - l), 0, 0, 2 * near / (top - bot), (top + bot) / (top - bot), 0,
        0, 0, -(far + near) / (far - near), -2 * far * near / (far - near), 0, 0, -1, 0);
    }
    makeOrthographic(l, r, top, bot, near, far) {
      const w = 1 / (r - l), h = 1 / (top - bot), p = 1 / (far - near);
      return this.set(2 * w, 0, 0, -(r + l) * w, 0, 2 * h, 0, -(top + bot) * h, 0, 0, -2 * p, -(far + near) * p, 0, 0, 0, 1);
    }
    equals(m) { const a = this.elements, b = m.elements; for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false; return true; }
    fromArray(a, o = 0) { for (let i = 0; i < 16; i++) this.elements[i] = a[i + o]; return this; }
    toArray(a = [], o = 0) { const t = this.elements; for (let i = 0; i < 16; i++) a[o + i] = t[i]; return a; }
  }
  Matrix4.prototype.isMatrix4 = true;

  // ---------- Quaternion ----------
  const noop = () => {};
  class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) { this._x = x; this._y = y; this._z = z; this._w = w; this._onChangeCallback = noop; }
    static slerp(a, b, out, t) { return out.copy(a).slerp(b, t); }
    static slerpFlat(dst, dO, s0, o0, s1, o1, t) { _qc.fromArray(s0, o0); _qd.fromArray(s1, o1); _qc.slerp(_qd, t).toArray(dst, dO); }
    static multiplyQuaternionsFlat(dst, dO, s0, o0, s1, o1) { _qc.fromArray(s0, o0); _qd.fromArray(s1, o1); _qc.multiply(_qd).toArray(dst, dO); return dst; }
    get x() { return this._x; } set x(v) { this._x = v; this._onChangeCallback(); }
    get y() { return this._y; } set y(v) { this._y = v; this._onChangeCallback(); }
    get z() { return this._z; } set z(v) { this._z = v; this._onChangeCallback(); }
    get w() { return this._w; } set w(v) { this._w = v; this._onChangeCallback(); }
    set(x, y, z, w) { this._x = x; this._y = y; this._z = z; this._w = w; this._onChangeCallback(); return this; }
    clone() { return new this.constructor(this._x, this._y, this._z, this._w); }
    copy(q) { this._x = q.x; this._y = q.y; this._z = q.z; this._w = q.w; this._onChangeCallback(); return this; }
    setFromEuler(e, update) {
      const x = e._x, y = e._y, z = e._z, o = e._order;
      const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
      // signs for (x, y, z, w) second terms, per rotation order
      const sg = EULER_SIGNS[o];
      if (!sg) { console.warn('Z.M.Quaternion.setFromEuler: unknown order ' + o); return this; }
      this._x = s1 * c2 * c3 + sg[0] * c1 * s2 * s3;
      this._y = c1 * s2 * c3 + sg[1] * s1 * c2 * s3;
      this._z = c1 * c2 * s3 + sg[2] * s1 * s2 * c3;
      this._w = c1 * c2 * c3 + sg[3] * s1 * s2 * s3;
      if (update !== false) this._onChangeCallback(); return this;
    }
    setFromAxisAngle(ax, ang) { const h = ang / 2, s = Math.sin(h); this._x = ax.x * s; this._y = ax.y * s; this._z = ax.z * s; this._w = Math.cos(h); this._onChangeCallback(); return this; }
    setFromRotationMatrix(m) {
      const t = m.elements, m11 = t[0], m12 = t[4], m13 = t[8], m21 = t[1], m22 = t[5], m23 = t[9], m31 = t[2], m32 = t[6], m33 = t[10], tr = m11 + m22 + m33;
      let s;
      if (tr > 0) { s = 0.5 / Math.sqrt(tr + 1); this._w = 0.25 / s; this._x = (m32 - m23) * s; this._y = (m13 - m31) * s; this._z = (m21 - m12) * s; }
      else if (m11 > m22 && m11 > m33) { s = 2 * Math.sqrt(1 + m11 - m22 - m33); this._w = (m32 - m23) / s; this._x = 0.25 * s; this._y = (m12 + m21) / s; this._z = (m13 + m31) / s; }
      else if (m22 > m33) { s = 2 * Math.sqrt(1 + m22 - m11 - m33); this._w = (m13 - m31) / s; this._x = (m12 + m21) / s; this._y = 0.25 * s; this._z = (m23 + m32) / s; }
      else { s = 2 * Math.sqrt(1 + m33 - m11 - m22); this._w = (m21 - m12) / s; this._x = (m13 + m31) / s; this._y = (m23 + m32) / s; this._z = 0.25 * s; }
      this._onChangeCallback(); return this;
    }
    setFromUnitVectors(a, b) {
      let r = a.dot(b) + 1;
      if (r < 0.000001) {
        r = 0; // opposite vectors: pick any perpendicular axis
        if (Math.abs(a.x) > Math.abs(a.z)) { this._x = -a.y; this._y = a.x; this._z = 0; this._w = r; }
        else { this._x = 0; this._y = -a.z; this._z = a.y; this._w = r; }
      } else { this._x = a.y * b.z - a.z * b.y; this._y = a.z * b.x - a.x * b.z; this._z = a.x * b.y - a.y * b.x; this._w = r; }
      return this.normalize();
    }
    angleTo(q) { return 2 * Math.acos(Math.abs(clamp(this.dot(q), -1, 1))); }
    rotateTowards(q, step) { const a = this.angleTo(q); if (a === 0) return this; return this.slerp(q, Math.min(1, step / a)); }
    identity() { return this.set(0, 0, 0, 1); }
    invert() { return this.conjugate(); }
    conjugate() { this._x *= -1; this._y *= -1; this._z *= -1; this._onChangeCallback(); return this; }
    dot(q) { return this._x * q._x + this._y * q._y + this._z * q._z + this._w * q._w; }
    lengthSq() { return this._x * this._x + this._y * this._y + this._z * this._z + this._w * this._w; }
    length() { return Math.sqrt(this.lengthSq()); }
    normalize() {
      let l = this.length();
      if (l === 0) { this._x = 0; this._y = 0; this._z = 0; this._w = 1; }
      else { l = 1 / l; this._x *= l; this._y *= l; this._z *= l; this._w *= l; }
      this._onChangeCallback(); return this;
    }
    multiply(q) { return this.multiplyQuaternions(this, q); }
    premultiply(q) { return this.multiplyQuaternions(q, this); }
    multiplyQuaternions(a, b) {
      const ax = a._x, ay = a._y, az = a._z, aw = a._w, bx = b._x, by = b._y, bz = b._z, bw = b._w;
      this._x = ax * bw + aw * bx + ay * bz - az * by; this._y = ay * bw + aw * by + az * bx - ax * bz;
      this._z = az * bw + aw * bz + ax * by - ay * bx; this._w = aw * bw - ax * bx - ay * by - az * bz;
      this._onChangeCallback(); return this;
    }
    slerp(qb, t) {
      if (t === 0) return this; if (t === 1) return this.copy(qb);
      const x = this._x, y = this._y, z = this._z, w = this._w;
      let ch = w * qb._w + x * qb._x + y * qb._y + z * qb._z;
      if (ch < 0) { this._w = -qb._w; this._x = -qb._x; this._y = -qb._y; this._z = -qb._z; ch = -ch; } else this.copy(qb);
      if (ch >= 1) { this._w = w; this._x = x; this._y = y; this._z = z; return this; }
      const sq = 1 - ch * ch;
      if (sq <= Number.EPSILON) {
        const s = 1 - t; this._w = s * w + t * this._w; this._x = s * x + t * this._x; this._y = s * y + t * this._y; this._z = s * z + t * this._z;
        this.normalize(); this._onChangeCallback(); return this;
      }
      const sh = Math.sqrt(sq), ht = Math.atan2(sh, ch), ra = Math.sin((1 - t) * ht) / sh, rb = Math.sin(t * ht) / sh;
      this._w = w * ra + this._w * rb; this._x = x * ra + this._x * rb; this._y = y * ra + this._y * rb; this._z = z * ra + this._z * rb;
      this._onChangeCallback(); return this;
    }
    slerpQuaternions(a, b, t) { return this.copy(a).slerp(b, t); }
    equals(q) { return q._x === this._x && q._y === this._y && q._z === this._z && q._w === this._w; }
    fromArray(a, o = 0) { this._x = a[o]; this._y = a[o + 1]; this._z = a[o + 2]; this._w = a[o + 3]; this._onChangeCallback(); return this; }
    toArray(a = [], o = 0) { a[o] = this._x; a[o + 1] = this._y; a[o + 2] = this._z; a[o + 3] = this._w; return a; }
    fromBufferAttribute(at, i) { this._x = at.getX(i); this._y = at.getY(i); this._z = at.getZ(i); this._w = at.getW(i); return this; }
    _onChange(cb) { this._onChangeCallback = cb; return this; }
  }
  Quaternion.prototype.isQuaternion = true;
  // [x, y, z, w] sign of the second product, by rotation order
  const EULER_SIGNS = { XYZ: [1, -1, 1, -1], YXZ: [1, -1, -1, 1], ZXY: [-1, 1, 1, -1], ZYX: [-1, 1, -1, 1], YZX: [1, 1, -1, -1], XZY: [-1, -1, 1, 1] };

  // ---------- Euler ----------
  class Euler {
    constructor(x = 0, y = 0, z = 0, order = Euler.DefaultOrder) { this._x = x; this._y = y; this._z = z; this._order = order; this._onChangeCallback = noop; }
    get x() { return this._x; } set x(v) { this._x = v; this._onChangeCallback(); }
    get y() { return this._y; } set y(v) { this._y = v; this._onChangeCallback(); }
    get z() { return this._z; } set z(v) { this._z = v; this._onChangeCallback(); }
    get order() { return this._order; } set order(v) { this._order = v; this._onChangeCallback(); }
    set(x, y, z, order) { this._x = x; this._y = y; this._z = z; this._order = order || this._order; this._onChangeCallback(); return this; }
    clone() { return new this.constructor(this._x, this._y, this._z, this._order); }
    copy(e) { this._x = e._x; this._y = e._y; this._z = e._z; this._order = e._order; this._onChangeCallback(); return this; }
    setFromRotationMatrix(m, order, update) {
      const t = m.elements, m11 = t[0], m12 = t[4], m13 = t[8], m21 = t[1], m22 = t[5], m23 = t[9], m31 = t[2], m32 = t[6], m33 = t[10], LIM = 0.9999999;
      order = order || this._order;
      switch (order) {
        case 'XYZ': this._y = Math.asin(clamp(m13, -1, 1)); if (Math.abs(m13) < LIM) { this._x = Math.atan2(-m23, m33); this._z = Math.atan2(-m12, m11); } else { this._x = Math.atan2(m32, m22); this._z = 0; } break;
        case 'YXZ': this._x = Math.asin(-clamp(m23, -1, 1)); if (Math.abs(m23) < LIM) { this._y = Math.atan2(m13, m33); this._z = Math.atan2(m21, m22); } else { this._y = Math.atan2(-m31, m11); this._z = 0; } break;
        case 'ZXY': this._x = Math.asin(clamp(m32, -1, 1)); if (Math.abs(m32) < LIM) { this._y = Math.atan2(-m31, m33); this._z = Math.atan2(-m12, m22); } else { this._y = 0; this._z = Math.atan2(m21, m11); } break;
        case 'ZYX': this._y = Math.asin(-clamp(m31, -1, 1)); if (Math.abs(m31) < LIM) { this._x = Math.atan2(m32, m33); this._z = Math.atan2(m21, m11); } else { this._x = 0; this._z = Math.atan2(-m12, m22); } break;
        case 'YZX': this._z = Math.asin(clamp(m21, -1, 1)); if (Math.abs(m21) < LIM) { this._x = Math.atan2(-m23, m22); this._y = Math.atan2(-m31, m11); } else { this._x = 0; this._y = Math.atan2(m13, m33); } break;
        case 'XZY': this._z = Math.asin(-clamp(m12, -1, 1)); if (Math.abs(m12) < LIM) { this._x = Math.atan2(m32, m22); this._y = Math.atan2(m13, m11); } else { this._x = Math.atan2(-m23, m33); this._y = 0; } break;
        default: console.warn('Z.M.Euler.setFromRotationMatrix: unknown order ' + order);
      }
      this._order = order; if (update !== false) this._onChangeCallback(); return this;
    }
    setFromQuaternion(q, order, update) { _mc.makeRotationFromQuaternion(q); return this.setFromRotationMatrix(_mc, order, update); }
    setFromVector3(v, order) { return this.set(v.x, v.y, v.z, order || this._order); }
    reorder(o) { _qe.setFromEuler(this); return this.setFromQuaternion(_qe, o); }
    equals(e) { return e._x === this._x && e._y === this._y && e._z === this._z && e._order === this._order; }
    fromArray(a) { this._x = a[0]; this._y = a[1]; this._z = a[2]; if (a[3] !== undefined) this._order = a[3]; this._onChangeCallback(); return this; }
    toArray(a = [], o = 0) { a[o] = this._x; a[o + 1] = this._y; a[o + 2] = this._z; a[o + 3] = this._order; return a; }
    toVector3(out) { return out ? out.set(this._x, this._y, this._z) : new Vector3(this._x, this._y, this._z); }
    _onChange(cb) { this._onChangeCallback = cb; return this; }
  }
  Euler.DefaultOrder = 'XYZ';
  Euler.RotationOrders = ['XYZ', 'YZX', 'ZXY', 'XZY', 'YXZ', 'ZYX'];
  Euler.prototype.isEuler = true;

  // ---------- Color ----------
  const NAMES = {
    black: 0x000000, white: 0xffffff, red: 0xff0000, green: 0x008000, lime: 0x00ff00, blue: 0x0000ff, yellow: 0xffff00, cyan: 0x00ffff, aqua: 0x00ffff,
    magenta: 0xff00ff, fuchsia: 0xff00ff, gray: 0x808080, grey: 0x808080, silver: 0xc0c0c0, maroon: 0x800000, olive: 0x808000, navy: 0x000080,
    purple: 0x800080, teal: 0x008080, orange: 0xffa500, brown: 0xa52a2a, pink: 0xffc0cb, gold: 0xffd700, darkgray: 0xa9a9a9, darkgrey: 0xa9a9a9,
    lightgray: 0xd3d3d3, lightgrey: 0xd3d3d3, darkred: 0x8b0000, darkgreen: 0x006400, darkblue: 0x00008b, skyblue: 0x87ceeb, tan: 0xd2b48c,
    beige: 0xf5f5dc, khaki: 0xf0e68c, crimson: 0xdc143c, coral: 0xff7f50, salmon: 0xfa8072, tomato: 0xff6347, olivedrab: 0x6b8e23, steelblue: 0x4682b4,
    slategray: 0x708090, slategrey: 0x708090, dimgray: 0x696969, dimgrey: 0x696969, firebrick: 0xb22222, sienna: 0xa0522d, chocolate: 0xd2691e,
  };
  const hue2rgb = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * 6 * (2 / 3 - t); return p; };
  const s2l = (c) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
  const l2s = (c) => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055);
  class Color {
    constructor(r, g, b) { this.r = 1; this.g = 1; this.b = 1; if (g === undefined && b === undefined) { if (r !== undefined) this.set(r); } else this.setRGB(r, g, b); }
    set(v) { if (v && v.isColor) this.copy(v); else if (typeof v === 'number') this.setHex(v); else if (typeof v === 'string') this.setStyle(v); return this; }
    setScalar(s) { this.r = this.g = this.b = s; return this; }
    setHex(h) { h = Math.floor(h); this.r = (h >> 16 & 255) / 255; this.g = (h >> 8 & 255) / 255; this.b = (h & 255) / 255; return this; }
    setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
    setHSL(h, s, l) {
      h = emod(h, 1); s = clamp(s, 0, 1); l = clamp(l, 0, 1);
      if (s === 0) { this.r = this.g = this.b = l; }
      else { const p = l <= 0.5 ? l * (1 + s) : l + s - l * s, q = 2 * l - p; this.r = hue2rgb(q, p, h + 1 / 3); this.g = hue2rgb(q, p, h); this.b = hue2rgb(q, p, h - 1 / 3); }
      return this;
    }
    setStyle(style) {
      let m;
      if ((m = /^((?:rgb|hsl)a?)\(([^)]*)\)/.exec(style))) {
        const name = m[1], parts = m[2].replace(/\s+/g, '');
        if (name === 'rgb' || name === 'rgba') {
          let c;
          if ((c = /^(\d+),(\d+),(\d+)(?:,(\d*\.?\d+))?$/.exec(parts))) { this.r = Math.min(255, parseInt(c[1], 10)) / 255; this.g = Math.min(255, parseInt(c[2], 10)) / 255; this.b = Math.min(255, parseInt(c[3], 10)) / 255; return this; }
          if ((c = /^(\d+)%,(\d+)%,(\d+)%(?:,(\d*\.?\d+))?$/.exec(parts))) { this.r = Math.min(100, parseInt(c[1], 10)) / 100; this.g = Math.min(100, parseInt(c[2], 10)) / 100; this.b = Math.min(100, parseInt(c[3], 10)) / 100; return this; }
        } else {
          const c = /^(\d*\.?\d+),(\d+)%,(\d+)%(?:,(\d*\.?\d+))?$/.exec(parts);
          if (c) return this.setHSL(parseFloat(c[1]) / 360, parseInt(c[2], 10) / 100, parseInt(c[3], 10) / 100);
        }
      } else if ((m = /^#([A-Fa-f\d]+)$/.exec(style))) {
        const hex = m[1];
        if (hex.length === 3) { this.r = parseInt(hex[0] + hex[0], 16) / 255; this.g = parseInt(hex[1] + hex[1], 16) / 255; this.b = parseInt(hex[2] + hex[2], 16) / 255; return this; }
        if (hex.length === 6) { this.r = parseInt(hex.slice(0, 2), 16) / 255; this.g = parseInt(hex.slice(2, 4), 16) / 255; this.b = parseInt(hex.slice(4, 6), 16) / 255; return this; }
      }
      if (style && style.length > 0) return this.setColorName(style);
      return this;
    }
    setColorName(n) { const h = NAMES[n.toLowerCase()]; if (h !== undefined) this.setHex(h); else console.warn('Z.M.Color: unknown colour ' + n); return this; }
    clone() { return new this.constructor(this.r, this.g, this.b); }
    copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
    copyGammaToLinear(c, g = 2) { this.r = Math.pow(c.r, g); this.g = Math.pow(c.g, g); this.b = Math.pow(c.b, g); return this; }
    copyLinearToGamma(c, g = 2) { const k = g > 0 ? 1 / g : 1; this.r = Math.pow(c.r, k); this.g = Math.pow(c.g, k); this.b = Math.pow(c.b, k); return this; }
    convertGammaToLinear(g) { return this.copyGammaToLinear(this, g); }
    convertLinearToGamma(g) { return this.copyLinearToGamma(this, g); }
    copySRGBToLinear(c) { this.r = s2l(c.r); this.g = s2l(c.g); this.b = s2l(c.b); return this; }
    copyLinearToSRGB(c) { this.r = l2s(c.r); this.g = l2s(c.g); this.b = l2s(c.b); return this; }
    convertSRGBToLinear() { return this.copySRGBToLinear(this); }
    convertLinearToSRGB() { return this.copyLinearToSRGB(this); }
    getHex() { return (this.r * 255) << 16 ^ (this.g * 255) << 8 ^ (this.b * 255) << 0; }
    getHexString() { return ('000000' + this.getHex().toString(16)).slice(-6); }
    getHSL(out = { h: 0, s: 0, l: 0 }) {
      const r = this.r, g = this.g, b = this.b, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mn + mx) / 2;
      let h, s;
      if (mn === mx) { h = 0; s = 0; }
      else {
        const d = mx - mn; s = l <= 0.5 ? d / (mx + mn) : d / (2 - mx - mn);
        if (mx === r) h = (g - b) / d + (g < b ? 6 : 0); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
        h /= 6;
      }
      out.h = h; out.s = s; out.l = l; return out;
    }
    getStyle() { return 'rgb(' + ((this.r * 255) | 0) + ',' + ((this.g * 255) | 0) + ',' + ((this.b * 255) | 0) + ')'; }
    offsetHSL(h, s, l) { this.getHSL(_hsl); _hsl.h += h; _hsl.s += s; _hsl.l += l; return this.setHSL(_hsl.h, _hsl.s, _hsl.l); }
    add(c) { this.r += c.r; this.g += c.g; this.b += c.b; return this; }
    addColors(a, b) { this.r = a.r + b.r; this.g = a.g + b.g; this.b = a.b + b.b; return this; }
    addScalar(s) { this.r += s; this.g += s; this.b += s; return this; }
    sub(c) { this.r = Math.max(0, this.r - c.r); this.g = Math.max(0, this.g - c.g); this.b = Math.max(0, this.b - c.b); return this; }
    multiply(c) { this.r *= c.r; this.g *= c.g; this.b *= c.b; return this; }
    multiplyScalar(s) { this.r *= s; this.g *= s; this.b *= s; return this; }
    lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
    lerpColors(a, b, t) { this.r = a.r + (b.r - a.r) * t; this.g = a.g + (b.g - a.g) * t; this.b = a.b + (b.b - a.b) * t; return this; }
    lerpHSL(c, t) { this.getHSL(_hsl); c.getHSL(_hsl2); return this.setHSL(lerp(_hsl.h, _hsl2.h, t), lerp(_hsl.s, _hsl2.s, t), lerp(_hsl.l, _hsl2.l, t)); }
    equals(c) { return c.r === this.r && c.g === this.g && c.b === this.b; }
    fromArray(a, o = 0) { this.r = a[o]; this.g = a[o + 1]; this.b = a[o + 2]; return this; }
    toArray(a = [], o = 0) { a[o] = this.r; a[o + 1] = this.g; a[o + 2] = this.b; return a; }
    fromBufferAttribute(at, i) { this.r = at.getX(i); this.g = at.getY(i); this.b = at.getZ(i); return this; }
    toJSON() { return this.getHex(); }
  }
  Color.NAMES = NAMES;
  Color.prototype.isColor = true;
  Color.prototype.r = 1; Color.prototype.g = 1; Color.prototype.b = 1;

  // ---------- Box3 ----------
  class Box3 {
    constructor(min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity)) { this.min = min; this.max = max; }
    set(a, b) { this.min.copy(a); this.max.copy(b); return this; }
    setFromArray(a) { this._fromFlat(a.length / 3, (i) => a[i * 3], (i) => a[i * 3 + 1], (i) => a[i * 3 + 2]); return this; }
    setFromBufferAttribute(at) { this._fromFlat(at.count, (i) => at.getX(i), (i) => at.getY(i), (i) => at.getZ(i)); return this; }
    _fromFlat(n, gx, gy, gz) {
      let ax = Infinity, ay = Infinity, az = Infinity, bx = -Infinity, by = -Infinity, bz = -Infinity;
      for (let i = 0; i < n; i++) { const x = gx(i), y = gy(i), z = gz(i); if (x < ax) ax = x; if (y < ay) ay = y; if (z < az) az = z; if (x > bx) bx = x; if (y > by) by = y; if (z > bz) bz = z; }
      this.min.set(ax, ay, az); this.max.set(bx, by, bz);
    }
    setFromPoints(pts) { this.makeEmpty(); for (let i = 0; i < pts.length; i++) this.expandByPoint(pts[i]); return this; }
    setFromCenterAndSize(c, s) { const h = _vc.copy(s).multiplyScalar(0.5); this.min.copy(c).sub(h); this.max.copy(c).add(h); return this; }
    setFromObject(o) { this.makeEmpty(); return this.expandByObject(o); }
    clone() { return new this.constructor().copy(this); }
    copy(b) { this.min.copy(b.min); this.max.copy(b.max); return this; }
    makeEmpty() { this.min.x = this.min.y = this.min.z = Infinity; this.max.x = this.max.y = this.max.z = -Infinity; return this; }
    isEmpty() { return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z; }
    getCenter(out) { return this.isEmpty() ? out.set(0, 0, 0) : out.addVectors(this.min, this.max).multiplyScalar(0.5); }
    getSize(out) { return this.isEmpty() ? out.set(0, 0, 0) : out.subVectors(this.max, this.min); }
    expandByPoint(p) { this.min.min(p); this.max.max(p); return this; }
    expandByVector(v) { this.min.sub(v); this.max.add(v); return this; }
    expandByScalar(s) { this.min.addScalar(-s); this.max.addScalar(s); return this; }
    expandByObject(o) {
      o.updateWorldMatrix(false, false);
      const g = o.geometry;
      if (g !== undefined) { if (g.boundingBox === null) g.computeBoundingBox(); _box.copy(g.boundingBox); _box.applyMatrix4(o.matrixWorld); this.union(_box); }
      const ch = o.children; for (let i = 0; i < ch.length; i++) this.expandByObject(ch[i]);
      return this;
    }
    containsPoint(p) { return !(p.x < this.min.x || p.x > this.max.x || p.y < this.min.y || p.y > this.max.y || p.z < this.min.z || p.z > this.max.z); }
    containsBox(b) { return this.min.x <= b.min.x && b.max.x <= this.max.x && this.min.y <= b.min.y && b.max.y <= this.max.y && this.min.z <= b.min.z && b.max.z <= this.max.z; }
    getParameter(p, out) { return out.set((p.x - this.min.x) / (this.max.x - this.min.x), (p.y - this.min.y) / (this.max.y - this.min.y), (p.z - this.min.z) / (this.max.z - this.min.z)); }
    intersectsBox(b) { return !(b.max.x < this.min.x || b.min.x > this.max.x || b.max.y < this.min.y || b.min.y > this.max.y || b.max.z < this.min.z || b.min.z > this.max.z); }
    intersectsSphere(s) { this.clampPoint(s.center, _vc); return _vc.distanceToSquared(s.center) <= s.radius * s.radius; }
    intersectsPlane(p) {
      let lo, hi; const n = p.normal;
      if (n.x > 0) { lo = n.x * this.min.x; hi = n.x * this.max.x; } else { lo = n.x * this.max.x; hi = n.x * this.min.x; }
      if (n.y > 0) { lo += n.y * this.min.y; hi += n.y * this.max.y; } else { lo += n.y * this.max.y; hi += n.y * this.min.y; }
      if (n.z > 0) { lo += n.z * this.min.z; hi += n.z * this.max.z; } else { lo += n.z * this.max.z; hi += n.z * this.min.z; }
      return lo <= -p.constant && hi >= -p.constant;
    }
    intersectsTriangle(tri) {
      // separating axis test: box axes, triangle normal, and the 9 edge cross products
      if (this.isEmpty()) return false;
      const c = this.getCenter(_t0), e = _t1.subVectors(this.max, c);
      const v0 = _t2.subVectors(tri.a, c), v1 = _t3.subVectors(tri.b, c), v2 = _t4.subVectors(tri.c, c);
      const f0 = _t5.subVectors(v1, v0), f1 = _t6.subVectors(v2, v1), f2 = _t7.subVectors(v0, v2);
      const ax = [0, -f0.z, f0.y, 0, -f1.z, f1.y, 0, -f2.z, f2.y, f0.z, 0, -f0.x, f1.z, 0, -f1.x, f2.z, 0, -f2.x, -f0.y, f0.x, 0, -f1.y, f1.x, 0, -f2.y, f2.x, 0];
      if (!satAxes(ax, v0, v1, v2, e)) return false;
      if (!satAxes([1, 0, 0, 0, 1, 0, 0, 0, 1], v0, v1, v2, e)) return false;
      const n = _t8.crossVectors(f0, f1);
      return satAxes([n.x, n.y, n.z], v0, v1, v2, e);
    }
    clampPoint(p, out) { return out.copy(p).clamp(this.min, this.max); }
    distanceToPoint(p) { return _vc.copy(p).clamp(this.min, this.max).sub(p).length(); }
    getBoundingSphere(out) { this.getCenter(out.center); out.radius = this.getSize(_vc).length() * 0.5; return out; }
    intersect(b) { this.min.max(b.min); this.max.min(b.max); if (this.isEmpty()) this.makeEmpty(); return this; }
    union(b) { this.min.min(b.min); this.max.max(b.max); return this; }
    applyMatrix4(m) {
      if (this.isEmpty()) return this;
      const a = this.min, b = this.max;
      _corners[0].set(a.x, a.y, a.z).applyMatrix4(m); _corners[1].set(a.x, a.y, b.z).applyMatrix4(m);
      _corners[2].set(a.x, b.y, a.z).applyMatrix4(m); _corners[3].set(a.x, b.y, b.z).applyMatrix4(m);
      _corners[4].set(b.x, a.y, a.z).applyMatrix4(m); _corners[5].set(b.x, a.y, b.z).applyMatrix4(m);
      _corners[6].set(b.x, b.y, a.z).applyMatrix4(m); _corners[7].set(b.x, b.y, b.z).applyMatrix4(m);
      return this.setFromPoints(_corners);
    }
    translate(o) { this.min.add(o); this.max.add(o); return this; }
    equals(b) { return b.min.equals(this.min) && b.max.equals(this.max); }
  }
  Box3.prototype.isBox3 = true;
  function satAxes(ax, v0, v1, v2, e) {
    for (let i = 0; i < ax.length; i += 3) {
      const x = ax[i], y = ax[i + 1], z = ax[i + 2];
      const r = e.x * Math.abs(x) + e.y * Math.abs(y) + e.z * Math.abs(z);
      const p0 = v0.x * x + v0.y * y + v0.z * z, p1 = v1.x * x + v1.y * y + v1.z * z, p2 = v2.x * x + v2.y * y + v2.z * z;
      if (Math.max(-Math.max(p0, p1, p2), Math.min(p0, p1, p2)) > r) return false;
    }
    return true;
  }

  // ---------- Sphere ----------
  class Sphere {
    constructor(center = new Vector3(), radius = -1) { this.center = center; this.radius = radius; }
    set(c, r) { this.center.copy(c); this.radius = r; return this; }
    setFromPoints(pts, center) {
      const c = this.center;
      if (center !== undefined) c.copy(center); else _box.setFromPoints(pts).getCenter(c);
      let m = 0; for (let i = 0; i < pts.length; i++) m = Math.max(m, c.distanceToSquared(pts[i]));
      this.radius = Math.sqrt(m); return this;
    }
    copy(s) { this.center.copy(s.center); this.radius = s.radius; return this; }
    isEmpty() { return this.radius < 0; }
    makeEmpty() { this.center.set(0, 0, 0); this.radius = -1; return this; }
    containsPoint(p) { return p.distanceToSquared(this.center) <= this.radius * this.radius; }
    distanceToPoint(p) { return p.distanceTo(this.center) - this.radius; }
    intersectsSphere(s) { const r = this.radius + s.radius; return s.center.distanceToSquared(this.center) <= r * r; }
    intersectsBox(b) { return b.intersectsSphere(this); }
    intersectsPlane(p) { return Math.abs(p.distanceToPoint(this.center)) <= this.radius; }
    clampPoint(p, out) {
      const d2 = this.center.distanceToSquared(p); out.copy(p);
      if (d2 > this.radius * this.radius) { out.sub(this.center).normalize(); out.multiplyScalar(this.radius).add(this.center); }
      return out;
    }
    getBoundingBox(out) { if (this.isEmpty()) { out.makeEmpty(); return out; } out.set(this.center, this.center); out.expandByScalar(this.radius); return out; }
    applyMatrix4(m) { this.center.applyMatrix4(m); this.radius = this.radius * m.getMaxScaleOnAxis(); return this; }
    translate(o) { this.center.add(o); return this; }
    expandByPoint(p) {
      _vc.subVectors(p, this.center); const d2 = _vc.lengthSq();
      if (d2 > this.radius * this.radius) { const d = Math.sqrt(d2), k = (d - this.radius) * 0.5; this.center.add(_vc.multiplyScalar(k / d)); this.radius += k; }
      return this;
    }
    union(s) {
      // grow to hold both ends of the line through the two centres
      _vd.subVectors(s.center, this.center).normalize().multiplyScalar(s.radius);
      this.expandByPoint(_ve.copy(s.center).add(_vd)); this.expandByPoint(_ve.copy(s.center).sub(_vd)); return this;
    }
    equals(s) { return s.center.equals(this.center) && s.radius === this.radius; }
    clone() { return new this.constructor().copy(this); }
  }

  // ---------- Plane ----------
  class Plane {
    constructor(normal = new Vector3(1, 0, 0), constant = 0) { this.normal = normal; this.constant = constant; }
    set(n, c) { this.normal.copy(n); this.constant = c; return this; }
    setComponents(x, y, z, w) { this.normal.set(x, y, z); this.constant = w; return this; }
    setFromNormalAndCoplanarPoint(n, p) { this.normal.copy(n); this.constant = -p.dot(this.normal); return this; }
    setFromCoplanarPoints(a, b, c) { const n = _vf.subVectors(c, b).cross(_vg.subVectors(a, b)).normalize(); return this.setFromNormalAndCoplanarPoint(n, a); }
    copy(p) { this.normal.copy(p.normal); this.constant = p.constant; return this; }
    normalize() { const k = 1 / this.normal.length(); this.normal.multiplyScalar(k); this.constant *= k; return this; }
    negate() { this.constant *= -1; this.normal.negate(); return this; }
    distanceToPoint(p) { return this.normal.dot(p) + this.constant; }
    distanceToSphere(s) { return this.distanceToPoint(s.center) - s.radius; }
    projectPoint(p, out) { return out.copy(this.normal).multiplyScalar(-this.distanceToPoint(p)).add(p); }
    intersectLine(line, out) {
      const dir = _vf.subVectors(line.end, line.start), den = this.normal.dot(dir);
      if (den === 0) { if (this.distanceToPoint(line.start) === 0) return out.copy(line.start); return null; }
      const t = -(line.start.dot(this.normal) + this.constant) / den;
      if (t < 0 || t > 1) return null;
      return out.copy(dir).multiplyScalar(t).add(line.start);
    }
    intersectsLine(line) { const a = this.distanceToPoint(line.start), b = this.distanceToPoint(line.end); return (a < 0 && b > 0) || (b < 0 && a > 0); }
    intersectsBox(b) { return b.intersectsPlane(this); }
    intersectsSphere(s) { return s.intersectsPlane(this); }
    coplanarPoint(out) { return out.copy(this.normal).multiplyScalar(-this.constant); }
    applyMatrix4(m, nm) {
      const n = nm || _m3.getNormalMatrix(m), ref = this.coplanarPoint(_vf).applyMatrix4(m), nn = this.normal.applyMatrix3(n).normalize();
      this.constant = -ref.dot(nn); return this;
    }
    translate(o) { this.constant -= o.dot(this.normal); return this; }
    equals(p) { return p.normal.equals(this.normal) && p.constant === this.constant; }
    clone() { return new this.constructor().copy(this); }
  }
  Plane.prototype.isPlane = true;

  // ---------- Ray ----------
  class Ray {
    constructor(origin = new Vector3(), direction = new Vector3(0, 0, -1)) { this.origin = origin; this.direction = direction; }
    set(o, d) { this.origin.copy(o); this.direction.copy(d); return this; }
    copy(r) { this.origin.copy(r.origin); this.direction.copy(r.direction); return this; }
    at(t, out) { return out.copy(this.direction).multiplyScalar(t).add(this.origin); }
    lookAt(v) { this.direction.copy(v).sub(this.origin).normalize(); return this; }
    recast(t) { this.origin.copy(this.at(t, _vh)); return this; }
    closestPointToPoint(p, out) {
      out.subVectors(p, this.origin); const d = out.dot(this.direction);
      if (d < 0) return out.copy(this.origin);
      return out.copy(this.direction).multiplyScalar(d).add(this.origin);
    }
    distanceToPoint(p) { return Math.sqrt(this.distanceSqToPoint(p)); }
    distanceSqToPoint(p) {
      const d = _vh.subVectors(p, this.origin).dot(this.direction);
      if (d < 0) return this.origin.distanceToSquared(p);
      _vh.copy(this.direction).multiplyScalar(d).add(this.origin); return _vh.distanceToSquared(p);
    }
    // closest approach between the ray and segment v0-v1 (squared distance)
    distanceSqToSegment(v0, v1, onRay, onSeg) {
      const segC = _vi.copy(v0).add(v1).multiplyScalar(0.5), segD = _vj.copy(v1).sub(v0).normalize(), diff = _vk.copy(this.origin).sub(segC);
      const ext = v0.distanceTo(v1) * 0.5, a01 = -this.direction.dot(segD), b0 = diff.dot(this.direction), b1 = -diff.dot(segD), c = diff.lengthSq(), det = Math.abs(1 - a01 * a01);
      let s0, s1, d2, ex;
      if (det > 0) {
        s0 = a01 * b1 - b0; s1 = a01 * b0 - b1; ex = ext * det;
        if (s0 >= 0) {
          if (s1 >= -ex) {
            if (s1 <= ex) { const id = 1 / det; s0 *= id; s1 *= id; d2 = s0 * (s0 + a01 * s1 + 2 * b0) + s1 * (a01 * s0 + s1 + 2 * b1) + c; }
            else { s1 = ext; s0 = Math.max(0, -(a01 * s1 + b0)); d2 = -s0 * s0 + s1 * (s1 + 2 * b1) + c; }
          } else { s1 = -ext; s0 = Math.max(0, -(a01 * s1 + b0)); d2 = -s0 * s0 + s1 * (s1 + 2 * b1) + c; }
        } else {
          if (s1 <= -ex) { s0 = Math.max(0, -(-a01 * ext + b0)); s1 = s0 > 0 ? -ext : Math.min(Math.max(-ext, -b1), ext); d2 = -s0 * s0 + s1 * (s1 + 2 * b1) + c; }
          else if (s1 <= ex) { s0 = 0; s1 = Math.min(Math.max(-ext, -b1), ext); d2 = s1 * (s1 + 2 * b1) + c; }
          else { s0 = Math.max(0, -(a01 * ext + b0)); s1 = s0 > 0 ? ext : Math.min(Math.max(-ext, -b1), ext); d2 = -s0 * s0 + s1 * (s1 + 2 * b1) + c; }
        }
      } else { s1 = a01 > 0 ? -ext : ext; s0 = Math.max(0, -(a01 * s1 + b0)); d2 = -s0 * s0 + s1 * (s1 + 2 * b1) + c; }
      if (onRay) onRay.copy(this.direction).multiplyScalar(s0).add(this.origin);
      if (onSeg) onSeg.copy(segD).multiplyScalar(s1).add(segC);
      return d2;
    }
    intersectSphere(s, out) {
      _vh.subVectors(s.center, this.origin);
      const tca = _vh.dot(this.direction), d2 = _vh.dot(_vh) - tca * tca, r2 = s.radius * s.radius;
      if (d2 > r2) return null;
      const thc = Math.sqrt(r2 - d2), t0 = tca - thc, t1 = tca + thc;
      if (t0 < 0 && t1 < 0) return null;
      return this.at(t0 < 0 ? t1 : t0, out);
    }
    intersectsSphere(s) { return this.distanceSqToPoint(s.center) <= s.radius * s.radius; }
    distanceToPlane(p) {
      const den = p.normal.dot(this.direction);
      if (den === 0) return p.distanceToPoint(this.origin) === 0 ? 0 : null;
      const t = -(this.origin.dot(p.normal) + p.constant) / den;
      return t >= 0 ? t : null;
    }
    intersectPlane(p, out) { const t = this.distanceToPlane(p); return t === null ? null : this.at(t, out); }
    intersectsPlane(p) { const d = p.distanceToPoint(this.origin); if (d === 0) return true; return p.normal.dot(this.direction) * d < 0; }
    intersectBox(b, out) {
      // slab test along each axis
      const o = this.origin, d = this.direction, ix = 1 / d.x, iy = 1 / d.y, iz = 1 / d.z;
      let tmin, tmax, ymin, ymax, zmin, zmax;
      if (ix >= 0) { tmin = (b.min.x - o.x) * ix; tmax = (b.max.x - o.x) * ix; } else { tmin = (b.max.x - o.x) * ix; tmax = (b.min.x - o.x) * ix; }
      if (iy >= 0) { ymin = (b.min.y - o.y) * iy; ymax = (b.max.y - o.y) * iy; } else { ymin = (b.max.y - o.y) * iy; ymax = (b.min.y - o.y) * iy; }
      if (tmin > ymax || ymin > tmax) return null;
      if (ymin > tmin || tmin !== tmin) tmin = ymin;
      if (ymax < tmax || tmax !== tmax) tmax = ymax;
      if (iz >= 0) { zmin = (b.min.z - o.z) * iz; zmax = (b.max.z - o.z) * iz; } else { zmin = (b.max.z - o.z) * iz; zmax = (b.min.z - o.z) * iz; }
      if (tmin > zmax || zmin > tmax) return null;
      if (zmin > tmin || tmin !== tmin) tmin = zmin;
      if (zmax < tmax || tmax !== tmax) tmax = zmax;
      if (tmax < 0) return null;
      return this.at(tmin >= 0 ? tmin : tmax, out);
    }
    intersectsBox(b) { return this.intersectBox(b, _vh) !== null; }
    intersectTriangle(a, b, c, cull, out) {
      const e1 = _vi.subVectors(b, a), e2 = _vj.subVectors(c, a), n = _vk.crossVectors(e1, e2);
      let DdN = this.direction.dot(n), sign;
      if (DdN > 0) { if (cull) return null; sign = 1; } else if (DdN < 0) { sign = -1; DdN = -DdN; } else return null;
      const diff = _vl.subVectors(this.origin, a);
      const DdQxE2 = sign * this.direction.dot(_vm.crossVectors(diff, e2)); if (DdQxE2 < 0) return null;
      const DdE1xQ = sign * this.direction.dot(e1.cross(diff)); if (DdE1xQ < 0) return null;
      if (DdQxE2 + DdE1xQ > DdN) return null;
      const QdN = -sign * diff.dot(n); if (QdN < 0) return null;
      return this.at(QdN / DdN, out);
    }
    applyMatrix4(m) { this.origin.applyMatrix4(m); this.direction.transformDirection(m); return this; }
    equals(r) { return r.origin.equals(this.origin) && r.direction.equals(this.direction); }
    clone() { return new this.constructor().copy(this); }
  }

  // ---------- Clock ----------
  const now = () => (typeof performance === 'undefined' ? Date : performance).now();
  class Clock {
    constructor(autoStart = true) { this.autoStart = autoStart; this.startTime = 0; this.oldTime = 0; this.elapsedTime = 0; this.running = false; }
    start() { this.startTime = now(); this.oldTime = this.startTime; this.elapsedTime = 0; this.running = true; }
    stop() { this.getElapsedTime(); this.running = false; this.autoStart = false; }
    getElapsedTime() { this.getDelta(); return this.elapsedTime; }
    getDelta() {
      let d = 0;
      if (this.autoStart && !this.running) { this.start(); return 0; }
      if (this.running) { const t = now(); d = (t - this.oldTime) / 1000; this.oldTime = t; this.elapsedTime += d; }
      return d;
    }
  }

  // scratch objects (module private)
  const _va = new Vector3(), _vb = new Vector3(), _vc = new Vector3(), _vd = new Vector3(), _ve = new Vector3(), _vf = new Vector3(), _vg = new Vector3();
  const _vh = new Vector3(), _vi = new Vector3(), _vj = new Vector3(), _vk = new Vector3(), _vl = new Vector3(), _vm = new Vector3();
  const _vx = new Vector3(), _vy = new Vector3(), _vz = new Vector3(), _ZERO = new Vector3(0, 0, 0), _ONE = new Vector3(1, 1, 1);
  const _t0 = new Vector3(), _t1 = new Vector3(), _t2 = new Vector3(), _t3 = new Vector3(), _t4 = new Vector3(), _t5 = new Vector3(), _t6 = new Vector3(), _t7 = new Vector3(), _t8 = new Vector3();
  const _qa = new Quaternion(), _qb = new Quaternion(), _qc = new Quaternion(), _qd = new Quaternion(), _qe = new Quaternion();
  const _mb = new Matrix4(), _mc = new Matrix4(), _m3 = new Matrix3();
  const _box = new Box3(), _corners = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new Vector3());
  const _hsl = { h: 0, s: 0, l: 0 }, _hsl2 = { h: 0, s: 0, l: 0 };

  // ---------- Triangle (barycentric helpers used by raycasting) ----------
  const _tv0 = new Vector3(), _tv1 = new Vector3(), _tv2 = new Vector3(), _tv3 = new Vector3();
  class Triangle {
    constructor(a = new Vector3(), b = new Vector3(), c = new Vector3()) { this.a = a; this.b = b; this.c = c; }
    static getNormal(a, b, c, out) {
      out.subVectors(c, b); _tv0.subVectors(a, b); out.cross(_tv0);
      const l = out.lengthSq(); if (l > 0) return out.multiplyScalar(1 / Math.sqrt(l));
      return out.set(0, 0, 0);
    }
    static getBarycoord(p, a, b, c, out) {
      _tv0.subVectors(c, a); _tv1.subVectors(b, a); _tv2.subVectors(p, a);
      const d00 = _tv0.dot(_tv0), d01 = _tv0.dot(_tv1), d02 = _tv0.dot(_tv2), d11 = _tv1.dot(_tv1), d12 = _tv1.dot(_tv2);
      const den = d00 * d11 - d01 * d01;
      if (den === 0) return out.set(-2, -1, -1);
      const inv = 1 / den, u = (d11 * d02 - d01 * d12) * inv, v = (d00 * d12 - d01 * d02) * inv;
      return out.set(1 - u - v, v, u);
    }
    static containsPoint(p, a, b, c) { this.getBarycoord(p, a, b, c, _tv3); return _tv3.x >= 0 && _tv3.y >= 0 && _tv3.x + _tv3.y <= 1; }
    static getUV(p, p1, p2, p3, u1, u2, u3, out) {
      this.getBarycoord(p, p1, p2, p3, _tv3);
      out.set(0, 0); out.addScaledVector(u1, _tv3.x); out.addScaledVector(u2, _tv3.y); out.addScaledVector(u3, _tv3.z); return out;
    }
    static isFrontFacing(a, b, c, dir) { _tv0.subVectors(c, b); _tv1.subVectors(a, b); return _tv0.cross(_tv1).dot(dir) < 0; }
    set(a, b, c) { this.a.copy(a); this.b.copy(b); this.c.copy(c); return this; }
    setFromPointsAndIndices(pts, i0, i1, i2) { this.a.copy(pts[i0]); this.b.copy(pts[i1]); this.c.copy(pts[i2]); return this; }
    clone() { return new this.constructor().copy(this); }
    copy(t) { this.a.copy(t.a); this.b.copy(t.b); this.c.copy(t.c); return this; }
    getArea() { _tv0.subVectors(this.c, this.b); _tv1.subVectors(this.a, this.b); return _tv0.cross(_tv1).length() * 0.5; }
    getMidpoint(out) { return out.addVectors(this.a, this.b).add(this.c).multiplyScalar(1 / 3); }
    getNormal(out) { return Triangle.getNormal(this.a, this.b, this.c, out); }
    getBarycoord(p, out) { return Triangle.getBarycoord(p, this.a, this.b, this.c, out); }
    getUV(p, u1, u2, u3, out) { return Triangle.getUV(p, this.a, this.b, this.c, u1, u2, u3, out); }
    containsPoint(p) { return Triangle.containsPoint(p, this.a, this.b, this.c); }
    isFrontFacing(dir) { return Triangle.isFrontFacing(this.a, this.b, this.c, dir); }
    equals(t) { return t.a.equals(this.a) && t.b.equals(this.b) && t.c.equals(this.c); }
  }

  Object.assign(M, { Vector2, Vector3, Vector4, Matrix3, Matrix4, Quaternion, Euler, Color, Box3, Sphere, Plane, Ray, Clock, Triangle });
})();
