// The Survivors engine, step E4: our own scene graph and geometry buffers.
// Objects, groups, meshes (plain, instanced, skinned), points, lines, sprites, cameras,
// fog, bones and skeletons, plus the vertex buffers and geometry container.
// Built on Z.M (math.js). Until our renderer lands (E5) these objects are drawn by the
// old renderer, so they keep the field names and flags it reads.
(function () {
  'use strict';
  const Z = window.Z = window.Z || {};
  const M = Z.M, S = Z.S = Z.S || {};
  const { Vector2, Vector3, Vector4, Matrix3, Matrix4, Quaternion, Euler, Color, Box3, Sphere, Ray, Triangle } = M;
  const uuid = () => M.MathUtils.generateUUID();
  // ids start high so they never collide with objects the old renderer makes itself
  let objId = 1000000, geoId = 1000000;
  const STATIC_DRAW = 35044;

  // ---------- events ----------
  class EventDispatcher {
    addEventListener(type, fn) {
      if (this._listeners === undefined) this._listeners = {};
      const L = this._listeners; if (L[type] === undefined) L[type] = [];
      if (L[type].indexOf(fn) === -1) L[type].push(fn);
    }
    hasEventListener(type, fn) { const L = this._listeners; return L !== undefined && L[type] !== undefined && L[type].indexOf(fn) !== -1; }
    removeEventListener(type, fn) { const L = this._listeners; if (L === undefined || !L[type]) return; const i = L[type].indexOf(fn); if (i !== -1) L[type].splice(i, 1); }
    dispatchEvent(ev) {
      const L = this._listeners; if (L === undefined || !L[ev.type]) return;
      ev.target = this; const list = L[ev.type].slice(0);
      for (let i = 0; i < list.length; i++) list[i].call(this, ev);
      ev.target = null;
    }
  }

  class Layers {
    constructor() { this.mask = 1; }
    set(c) { this.mask = 1 << c | 0; } enable(c) { this.mask |= 1 << c | 0; } enableAll() { this.mask = 0xffffffff | 0; }
    toggle(c) { this.mask ^= 1 << c | 0; } disable(c) { this.mask &= ~(1 << c | 0); } disableAll() { this.mask = 0; }
    test(l) { return (this.mask & l.mask) !== 0; }
  }

  // ---------- Object3D ----------
  const _v1 = new Vector3(), _q1 = new Quaternion(), _m1 = new Matrix4(), _target = new Vector3(), _pos = new Vector3(), _scl = new Vector3(), _quat = new Quaternion();
  const X_AXIS = new Vector3(1, 0, 0), Y_AXIS = new Vector3(0, 1, 0), Z_AXIS = new Vector3(0, 0, 1);
  const ADDED = { type: 'added' }, REMOVED = { type: 'removed' };
  class Object3D extends EventDispatcher {
    constructor() {
      super();
      Object.defineProperty(this, 'id', { value: objId++ });
      this.uuid = uuid(); this.name = ''; this.type = 'Object3D'; this.parent = null; this.children = [];
      this.up = Object3D.DefaultUp.clone();
      const position = new Vector3(), rotation = new Euler(), quaternion = new Quaternion(), scale = new Vector3(1, 1, 1);
      rotation._onChange(() => quaternion.setFromEuler(rotation, false));
      quaternion._onChange(() => rotation.setFromQuaternion(quaternion, undefined, false));
      // fixed slots, like the rest of the engine expects (assigning over them does nothing)
      Object.defineProperties(this, {
        position: { configurable: true, enumerable: true, value: position },
        rotation: { configurable: true, enumerable: true, value: rotation },
        quaternion: { configurable: true, enumerable: true, value: quaternion },
        scale: { configurable: true, enumerable: true, value: scale },
        modelViewMatrix: { value: new Matrix4() },
        normalMatrix: { value: new Matrix3() },
      });
      this.matrix = new Matrix4(); this.matrixWorld = new Matrix4();
      this.matrixAutoUpdate = Object3D.DefaultMatrixAutoUpdate; this.matrixWorldNeedsUpdate = false;
      this.layers = new Layers(); this.visible = true; this.castShadow = false; this.receiveShadow = false;
      this.frustumCulled = true; this.renderOrder = 0; this.animations = []; this.userData = {};
      this._hid = false; this._walk = null; this._bk = null; this._bk0 = false; this._fix = false; this._move = null; // batch.js: the children still worth visiting, the joined mesh this one is part of, stands still for good, and (a block) what in it moves
    }
    onBeforeRender() {} onAfterRender() {}
    applyMatrix4(m) { if (this.matrixAutoUpdate) this.updateMatrix(); this.matrix.premultiply(m); this.matrix.decompose(this.position, this.quaternion, this.scale); }
    applyQuaternion(q) { this.quaternion.premultiply(q); return this; }
    setRotationFromAxisAngle(a, ang) { this.quaternion.setFromAxisAngle(a, ang); }
    setRotationFromEuler(e) { this.quaternion.setFromEuler(e, true); }
    setRotationFromMatrix(m) { this.quaternion.setFromRotationMatrix(m); }
    setRotationFromQuaternion(q) { this.quaternion.copy(q); }
    rotateOnAxis(a, ang) { _q1.setFromAxisAngle(a, ang); this.quaternion.multiply(_q1); return this; }
    rotateOnWorldAxis(a, ang) { _q1.setFromAxisAngle(a, ang); this.quaternion.premultiply(_q1); return this; }
    rotateX(a) { return this.rotateOnAxis(X_AXIS, a); } rotateY(a) { return this.rotateOnAxis(Y_AXIS, a); } rotateZ(a) { return this.rotateOnAxis(Z_AXIS, a); }
    translateOnAxis(a, d) { _v1.copy(a).applyQuaternion(this.quaternion); this.position.add(_v1.multiplyScalar(d)); return this; }
    translateX(d) { return this.translateOnAxis(X_AXIS, d); } translateY(d) { return this.translateOnAxis(Y_AXIS, d); } translateZ(d) { return this.translateOnAxis(Z_AXIS, d); }
    localToWorld(v) { return v.applyMatrix4(this.matrixWorld); }
    worldToLocal(v) { return v.applyMatrix4(_m1.copy(this.matrixWorld).invert()); }
    lookAt(x, y, z) {
      if (x.isVector3) _target.copy(x); else _target.set(x, y, z);
      const parent = this.parent;
      this.updateWorldMatrix(true, false);
      _pos.setFromMatrixPosition(this.matrixWorld);
      // cameras and lights look down -z, everything else faces +z toward the target
      if (this.isCamera || this.isLight) _m1.lookAt(_pos, _target, this.up); else _m1.lookAt(_target, _pos, this.up);
      this.quaternion.setFromRotationMatrix(_m1);
      if (parent) { _m1.extractRotation(parent.matrixWorld); _q1.setFromRotationMatrix(_m1); this.quaternion.premultiply(_q1.invert()); }
    }
    add(o) {
      if (arguments.length > 1) { for (let i = 0; i < arguments.length; i++) this.add(arguments[i]); return this; }
      if (o === this) { console.error('Z.S.Object3D.add: an object cannot be its own child'); return this; }
      if (o && o.isObject3D) { if (o.parent !== null) o.parent.remove(o); o.parent = this; this.children.push(o); if (this._walk || this._fix || this._move) for (let n = o, p = this; p; n = p, p = p.parent) { if (p._walk && !p._walk.includes(n)) p._walk.push(n); if (p._move) { p._move.push(o); break; } } o.dispatchEvent(ADDED); }
      else console.error('Z.S.Object3D.add: not a scene object', o);
      return this;
    }
    remove(o) {
      if (arguments.length > 1) { for (let i = 0; i < arguments.length; i++) this.remove(arguments[i]); return this; }
      const i = this.children.indexOf(o);
      if (i === -1 && o.parent && o.parent !== this && o.parent.userData.shelf) return o.parent.remove(o), this; // it stood on a shelf (batch.js)
      if (i !== -1 && this.userData.shelf) window.Z.Batch.unfix(o);
      if (i !== -1) { if (!o._bkRoot && (o._bk || o._bk0 || o._walk) && window.Z.Batch) window.Z.Batch.wake(o); if (this._walk) { const k = this._walk.indexOf(o); if (k !== -1) this._walk.splice(k, 1); } o.parent = null; this.children.splice(i, 1); o.dispatchEvent(REMOVED); }
      return this;
    }
    removeFromParent() { if (this.parent !== null) this.parent.remove(this); return this; }
    clear() { this._walk = null; for (const c of this.children) { c.parent = null; c.dispatchEvent(REMOVED); } this.children.length = 0; return this; }
    attach(o) {
      this.updateWorldMatrix(true, false);
      _m1.copy(this.matrixWorld).invert();
      if (o.parent !== null) { o.parent.updateWorldMatrix(true, false); _m1.multiply(o.parent.matrixWorld); }
      o.applyMatrix4(_m1); this.add(o); o.updateWorldMatrix(false, true); return this;
    }
    getObjectById(id) { return this.getObjectByProperty('id', id); }
    getObjectByName(n) { return this.getObjectByProperty('name', n); }
    getObjectByProperty(k, v) {
      if (this[k] === v) return this;
      for (const c of this.children) { const o = c.getObjectByProperty(k, v); if (o !== undefined) return o; }
      return undefined;
    }
    getWorldPosition(t) { this.updateWorldMatrix(true, false); return t.setFromMatrixPosition(this.matrixWorld); }
    getWorldQuaternion(t) { this.updateWorldMatrix(true, false); this.matrixWorld.decompose(_pos, t, _scl); return t; }
    getWorldScale(t) { this.updateWorldMatrix(true, false); this.matrixWorld.decompose(_pos, _quat, t); return t; }
    getWorldDirection(t) { this.updateWorldMatrix(true, false); const e = this.matrixWorld.elements; return t.set(e[8], e[9], e[10]).normalize(); }
    raycast() {}
    traverse(fn) { fn(this); const c = this.children; for (let i = 0; i < c.length; i++) c[i].traverse(fn); }
    traverseVisible(fn) { if (this.visible === false) return; fn(this); const c = this.children; for (let i = 0; i < c.length; i++) c[i].traverseVisible(fn); }
    traverseAncestors(fn) { const p = this.parent; if (p !== null) { fn(p); p.traverseAncestors(fn); } }
    updateMatrix() { this.matrix.compose(this.position, this.quaternion, this.scale); this.matrixWorldNeedsUpdate = true; }
    updateMatrixWorld(force) {
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (this.matrixWorldNeedsUpdate || force) {
        if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
        this.matrixWorldNeedsUpdate = false; force = true;
      }
      if (this._move) { // a finished block: only what was put in later, or has come loose since, can have moved
        const m = this._move; for (let i = 0; i < m.length; i++) { const o = m[i]; if (o.parent === null) { m[i--] = m[m.length - 1]; m.pop(); } else o.updateMatrixWorld(force); } return;
      }
      const c = this.children; for (let i = 0; i < c.length; i++) c[i].updateMatrixWorld(force);
    }
    updateWorldMatrix(parents, children) {
      const p = this.parent;
      if (parents === true && p !== null) p.updateWorldMatrix(true, false);
      if (this.matrixAutoUpdate) this.updateMatrix();
      if (p === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(p.matrixWorld, this.matrix);
      if (children === true) { const c = this.children; for (let i = 0; i < c.length; i++) c[i].updateWorldMatrix(false, true); }
    }
    clone(recursive) { return new this.constructor().copy(this, recursive); }
    copy(s, recursive = true) {
      this.name = s.name; this.up.copy(s.up);
      this.position.copy(s.position); this.rotation.order = s.rotation.order; this.quaternion.copy(s.quaternion); this.scale.copy(s.scale);
      this.matrix.copy(s.matrix); this.matrixWorld.copy(s.matrixWorld);
      this.matrixAutoUpdate = s.matrixAutoUpdate; this.matrixWorldNeedsUpdate = s.matrixWorldNeedsUpdate;
      this.layers.mask = s.layers.mask; this.visible = s.visible; this.castShadow = s.castShadow; this.receiveShadow = s.receiveShadow;
      this.frustumCulled = s.frustumCulled; this.renderOrder = s.renderOrder;
      this.userData = JSON.parse(JSON.stringify(s.userData));
      if (recursive === true) for (const c of s.children) this.add(c.clone());
      return this;
    }
  }
  Object3D.DefaultUp = new Vector3(0, 1, 0);
  Object3D.DefaultMatrixAutoUpdate = true;
  Object3D.prototype.isObject3D = true;

  class Group extends Object3D { constructor() { super(); this.type = 'Group'; } }
  Group.prototype.isGroup = true;

  class Scene extends Object3D {
    constructor() { super(); this.type = 'Scene'; this.background = null; this.environment = null; this.fog = null; this.overrideMaterial = null; this.autoUpdate = true; }
    copy(s, recursive) {
      super.copy(s, recursive);
      if (s.background !== null) this.background = s.background.clone ? s.background.clone() : s.background;
      if (s.environment !== null) this.environment = s.environment.clone ? s.environment.clone() : s.environment;
      if (s.fog !== null) this.fog = s.fog.clone();
      if (s.overrideMaterial !== null) this.overrideMaterial = s.overrideMaterial.clone();
      this.autoUpdate = s.autoUpdate; this.matrixAutoUpdate = s.matrixAutoUpdate; return this;
    }
  }
  Scene.prototype.isScene = true;

  class FogExp2 {
    constructor(color, density = 0.00025) { this.name = ''; this.color = new Color(color); this.density = density; }
    clone() { return new FogExp2(this.color, this.density); }
  }
  FogExp2.prototype.isFogExp2 = true;
  class Fog {
    constructor(color, near = 1, far = 1000) { this.name = ''; this.color = new Color(color); this.near = near; this.far = far; }
    clone() { return new Fog(this.color, this.near, this.far); }
  }
  Fog.prototype.isFog = true;

  // ---------- buffers ----------
  class BufferAttribute {
    constructor(array, itemSize, normalized) {
      if (Array.isArray(array)) throw new TypeError('Z.S.BufferAttribute: array should be a typed array');
      this.name = ''; this.array = array; this.itemSize = itemSize; this.count = array !== undefined ? array.length / itemSize : 0;
      this.normalized = normalized === true; this.usage = STATIC_DRAW; this.updateRange = { offset: 0, count: -1 }; this.version = 0;
    }
    onUploadCallback() {}
    set needsUpdate(v) { if (v === true) this.version++; }
    setUsage(u) { this.usage = u; return this; }
    copy(s) { this.name = s.name; this.array = new s.array.constructor(s.array); this.itemSize = s.itemSize; this.count = s.count; this.normalized = s.normalized; this.usage = s.usage; return this; }
    copyAt(i1, a, i2) { i1 *= this.itemSize; i2 *= a.itemSize; for (let i = 0; i < this.itemSize; i++) this.array[i1 + i] = a.array[i2 + i]; return this; }
    copyArray(arr) { this.array.set(arr); return this; }
    copyColorsArray(cs) { let o = 0; for (const c of cs) { this.array[o++] = c.r; this.array[o++] = c.g; this.array[o++] = c.b; } return this; }
    copyVector2sArray(vs) { let o = 0; for (const v of vs) { this.array[o++] = v.x; this.array[o++] = v.y; } return this; }
    copyVector3sArray(vs) { let o = 0; for (const v of vs) { this.array[o++] = v.x; this.array[o++] = v.y; this.array[o++] = v.z; } return this; }
    copyVector4sArray(vs) { let o = 0; for (const v of vs) { this.array[o++] = v.x; this.array[o++] = v.y; this.array[o++] = v.z; this.array[o++] = v.w; } return this; }
    applyMatrix3(m) {
      if (this.itemSize === 2) for (let i = 0; i < this.count; i++) { _b2.fromBufferAttribute(this, i).applyMatrix3(m); this.setXY(i, _b2.x, _b2.y); }
      else if (this.itemSize === 3) for (let i = 0; i < this.count; i++) { _b3.fromBufferAttribute(this, i).applyMatrix3(m); this.setXYZ(i, _b3.x, _b3.y, _b3.z); }
      return this;
    }
    applyMatrix4(m) {
      if (this.itemSize === 3 && this.array instanceof Float32Array) { // the usual case, without a vector object per corner
        const a = this.array, e = m.elements, e0 = e[0], e1 = e[1], e2 = e[2], e3 = e[3], e4 = e[4], e5 = e[5], e6 = e[6], e7 = e[7], e8 = e[8], e9 = e[9], e10 = e[10], e11 = e[11], e12 = e[12], e13 = e[13], e14 = e[14], e15 = e[15];
        for (let i = 0, n = this.count * 3; i < n; i += 3) { const x = a[i], y = a[i + 1], z = a[i + 2], w = 1 / (e3 * x + e7 * y + e11 * z + e15); a[i] = (e0 * x + e4 * y + e8 * z + e12) * w; a[i + 1] = (e1 * x + e5 * y + e9 * z + e13) * w; a[i + 2] = (e2 * x + e6 * y + e10 * z + e14) * w; }
        return this;
      }
      for (let i = 0; i < this.count; i++) { _b3.fromBufferAttribute(this, i).applyMatrix4(m); this.setXYZ(i, _b3.x, _b3.y, _b3.z); } return this; }
    applyNormalMatrix(m) {
      if (this.itemSize === 3 && this.array instanceof Float32Array) {
        const a = this.array, e = m.elements, e0 = e[0], e1 = e[1], e2 = e[2], e3 = e[3], e4 = e[4], e5 = e[5], e6 = e[6], e7 = e[7], e8 = e[8];
        for (let i = 0, n = this.count * 3; i < n; i += 3) { const x = a[i], y = a[i + 1], z = a[i + 2], X = e0 * x + e3 * y + e6 * z, Y = e1 * x + e4 * y + e7 * z, Q = e2 * x + e5 * y + e8 * z, l = 1 / (Math.sqrt(X * X + Y * Y + Q * Q) || 1); a[i] = X * l; a[i + 1] = Y * l; a[i + 2] = Q * l; }
        return this;
      }
      for (let i = 0; i < this.count; i++) { _b3.fromBufferAttribute(this, i).applyNormalMatrix(m); this.setXYZ(i, _b3.x, _b3.y, _b3.z); } return this; }
    transformDirection(m) { for (let i = 0; i < this.count; i++) { _b3.fromBufferAttribute(this, i).transformDirection(m); this.setXYZ(i, _b3.x, _b3.y, _b3.z); } return this; }
    set(v, o = 0) { this.array.set(v, o); return this; }
    getX(i) { return this.array[i * this.itemSize]; } setX(i, x) { this.array[i * this.itemSize] = x; return this; }
    getY(i) { return this.array[i * this.itemSize + 1]; } setY(i, y) { this.array[i * this.itemSize + 1] = y; return this; }
    getZ(i) { return this.array[i * this.itemSize + 2]; } setZ(i, z) { this.array[i * this.itemSize + 2] = z; return this; }
    getW(i) { return this.array[i * this.itemSize + 3]; } setW(i, w) { this.array[i * this.itemSize + 3] = w; return this; }
    setXY(i, x, y) { i *= this.itemSize; this.array[i] = x; this.array[i + 1] = y; return this; }
    setXYZ(i, x, y, z) { i *= this.itemSize; this.array[i] = x; this.array[i + 1] = y; this.array[i + 2] = z; return this; }
    setXYZW(i, x, y, z, w) { i *= this.itemSize; this.array[i] = x; this.array[i + 1] = y; this.array[i + 2] = z; this.array[i + 3] = w; return this; }
    onUpload(cb) { this.onUploadCallback = cb; return this; }
    clone() { return new this.constructor(this.array, this.itemSize).copy(this); }
  }
  BufferAttribute.prototype.isBufferAttribute = true;
  const _b2 = new Vector2(), _b3 = new Vector3();
  const typed = (T) => class extends BufferAttribute { constructor(a, n, norm) { super(new T(a), n, norm); } };
  const Int8BufferAttribute = typed(Int8Array), Uint8BufferAttribute = typed(Uint8Array), Int16BufferAttribute = typed(Int16Array), Uint16BufferAttribute = typed(Uint16Array);
  const Int32BufferAttribute = typed(Int32Array), Uint32BufferAttribute = typed(Uint32Array), Float32BufferAttribute = typed(Float32Array), Float64BufferAttribute = typed(Float64Array);
  class InstancedBufferAttribute extends BufferAttribute {
    constructor(a, n, norm, meshPerAttribute = 1) { super(a, n, norm); this.meshPerAttribute = meshPerAttribute; }
    copy(s) { super.copy(s); this.meshPerAttribute = s.meshPerAttribute; return this; }
  }
  InstancedBufferAttribute.prototype.isInstancedBufferAttribute = true;

  const arrayMax = (a) => { let m = -Infinity; for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return a.length ? m : -Infinity; };
  const _gm = new Matrix4(), _gv = new Vector3(), _gbox = new Box3(), _gc = new Vector3();
  const boxOf = (B, p) => {
    if (p.itemSize !== 3 || !(p.array instanceof Float32Array)) return B.setFromBufferAttribute(p);
    const a = p.array; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0, n = p.count * 3; i < n; i += 3) { const x = a[i], y = a[i + 1], z = a[i + 2]; if (!(x >= x0)) x0 = x; if (!(x <= x1)) x1 = x; if (!(y >= y0)) y0 = y; if (!(y <= y1)) y1 = y; if (!(z >= z0)) z0 = z; if (!(z <= z1)) z1 = z; }
    B.min.set(x0, y0, z0); B.max.set(x1, y1, z1); return B;
  };
  class BufferGeometry extends EventDispatcher {
    constructor() {
      super();
      Object.defineProperty(this, 'id', { value: geoId++ });
      this.uuid = uuid(); this.name = ''; this.type = 'BufferGeometry'; this.index = null; this.attributes = {}; this.morphAttributes = {};
      this.morphTargetsRelative = false; this.groups = []; this.boundingBox = null; this.boundingSphere = null; this.drawRange = { start: 0, count: Infinity }; this.userData = {};
    }
    getIndex() { return this.index; }
    setIndex(ix) { this.index = Array.isArray(ix) ? new (arrayMax(ix) > 65535 ? Uint32BufferAttribute : Uint16BufferAttribute)(ix, 1) : ix; return this; }
    getAttribute(n) { return this.attributes[n]; }
    setAttribute(n, a) { this.attributes[n] = a; return this; }
    deleteAttribute(n) { delete this.attributes[n]; return this; }
    hasAttribute(n) { return this.attributes[n] !== undefined; }
    addGroup(start, count, materialIndex = 0) { this.groups.push({ start, count, materialIndex }); }
    clearGroups() { this.groups = []; }
    setDrawRange(start, count) { this.drawRange.start = start; this.drawRange.count = count; }
    applyMatrix4(m) {
      const p = this.attributes.position; if (p !== undefined) { p.applyMatrix4(m); p.needsUpdate = true; }
      const n = this.attributes.normal; if (n !== undefined) { n.applyNormalMatrix(new Matrix3().getNormalMatrix(m)); n.needsUpdate = true; }
      const t = this.attributes.tangent; if (t !== undefined) { t.transformDirection(m); t.needsUpdate = true; }
      if (this.boundingBox !== null) this.computeBoundingBox();
      if (this.boundingSphere !== null) this.computeBoundingSphere();
      return this;
    }
    rotateX(a) { return this.applyMatrix4(_gm.makeRotationX(a)); }
    rotateY(a) { return this.applyMatrix4(_gm.makeRotationY(a)); }
    rotateZ(a) { return this.applyMatrix4(_gm.makeRotationZ(a)); }
    translate(x, y, z) { return this.applyMatrix4(_gm.makeTranslation(x, y, z)); }
    scale(x, y, z) { return this.applyMatrix4(_gm.makeScale(x, y, z)); }
    lookAt(v) { const o = new Object3D(); o.lookAt(v); o.updateMatrix(); return this.applyMatrix4(o.matrix); }
    center() { this.computeBoundingBox(); this.boundingBox.getCenter(_gc).negate(); this.translate(_gc.x, _gc.y, _gc.z); return this; }
    setFromPoints(pts) { const a = []; for (const p of pts) a.push(p.x, p.y, p.z || 0); this.setAttribute('position', new Float32BufferAttribute(a, 3)); return this; }
    computeBoundingBox() {
      if (this.boundingBox === null) this.boundingBox = new Box3();
      const p = this.attributes.position, mp = this.morphAttributes.position;
      if (p === undefined) { this.boundingBox.set(new Vector3(-Infinity, -Infinity, -Infinity), new Vector3(Infinity, Infinity, Infinity)); return; }
      boxOf(this.boundingBox, p);
      if (mp) for (const m of mp) {
        _gbox.setFromBufferAttribute(m);
        if (this.morphTargetsRelative) { _gv.addVectors(this.boundingBox.min, _gbox.min); this.boundingBox.expandByPoint(_gv); _gv.addVectors(this.boundingBox.max, _gbox.max); this.boundingBox.expandByPoint(_gv); }
        else { this.boundingBox.expandByPoint(_gbox.min); this.boundingBox.expandByPoint(_gbox.max); }
      }
      if (isNaN(this.boundingBox.min.x) || isNaN(this.boundingBox.min.y) || isNaN(this.boundingBox.min.z)) console.error('Z.S.BufferGeometry.computeBoundingBox: NaN in position data', this);
    }
    computeBoundingSphere() {
      if (this.boundingSphere === null) this.boundingSphere = new Sphere();
      const p = this.attributes.position; if (!p) return;
      const c = this.boundingSphere.center;
      if (!this.boundingBox) this.boundingBox = boxOf(new Box3(), p); boxOf(_gbox, p); _gbox.getCenter(c);
      let mx = 0; if (p.itemSize === 3 && p.array instanceof Float32Array) { const a = p.array, x = c.x, y = c.y, z = c.z; for (let i = 0, n = p.count * 3; i < n; i += 3) { const dx = x - a[i], dy = y - a[i + 1], dz = z - a[i + 2], d = dx * dx + dy * dy + dz * dz; if (!(d <= mx)) mx = d; } } else for (let i = 0; i < p.count; i++) { _gv.fromBufferAttribute(p, i); mx = Math.max(mx, c.distanceToSquared(_gv)); }
      this.boundingSphere.radius = Math.sqrt(mx);
      if (isNaN(this.boundingSphere.radius)) console.error('Z.S.BufferGeometry.computeBoundingSphere: NaN in position data', this);
    }
    computeVertexNormals() {
      const ix = this.index, pos = this.attributes.position; if (pos === undefined) return;
      let nor = this.attributes.normal;
      if (nor === undefined) { nor = new BufferAttribute(new Float32Array(pos.count * 3), 3); this.setAttribute('normal', nor); }
      else for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 0, 0);
      const pA = _n[0], pB = _n[1], pC = _n[2], nA = _n[3], nB = _n[4], nC = _n[5], cb = _n[6], ab = _n[7];
      if (ix) {
        // area-weighted face normals summed onto shared vertices
        for (let i = 0; i < ix.count; i += 3) {
          const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
          pA.fromBufferAttribute(pos, a); pB.fromBufferAttribute(pos, b); pC.fromBufferAttribute(pos, c);
          cb.subVectors(pC, pB); ab.subVectors(pA, pB); cb.cross(ab);
          nA.fromBufferAttribute(nor, a); nB.fromBufferAttribute(nor, b); nC.fromBufferAttribute(nor, c);
          nA.add(cb); nB.add(cb); nC.add(cb);
          nor.setXYZ(a, nA.x, nA.y, nA.z); nor.setXYZ(b, nB.x, nB.y, nB.z); nor.setXYZ(c, nC.x, nC.y, nC.z);
        }
      } else {
        for (let i = 0; i < pos.count; i += 3) {
          pA.fromBufferAttribute(pos, i); pB.fromBufferAttribute(pos, i + 1); pC.fromBufferAttribute(pos, i + 2);
          cb.subVectors(pC, pB); ab.subVectors(pA, pB); cb.cross(ab);
          nor.setXYZ(i, cb.x, cb.y, cb.z); nor.setXYZ(i + 1, cb.x, cb.y, cb.z); nor.setXYZ(i + 2, cb.x, cb.y, cb.z);
        }
      }
      this.normalizeNormals(); nor.needsUpdate = true;
    }
    normalizeNormals() { const n = this.attributes.normal; for (let i = 0; i < n.count; i++) { _gv.fromBufferAttribute(n, i).normalize(); n.setXYZ(i, _gv.x, _gv.y, _gv.z); } }
    toNonIndexed() {
      if (this.index === null) { console.warn('Z.S.BufferGeometry.toNonIndexed: geometry is already non-indexed'); return this; }
      const conv = (a, ix) => {
        const src = a.array, n = a.itemSize, out = new src.constructor(ix.length * n);
        let k = 0; for (let i = 0; i < ix.length; i++) { const s = ix[i] * n; for (let j = 0; j < n; j++) out[k++] = src[s + j]; }
        return new BufferAttribute(out, n, a.normalized);
      };
      const g = new BufferGeometry(), ix = this.index.array;
      for (const name in this.attributes) g.setAttribute(name, conv(this.attributes[name], ix));
      for (const name in this.morphAttributes) g.morphAttributes[name] = this.morphAttributes[name].map((a) => conv(a, ix));
      g.morphTargetsRelative = this.morphTargetsRelative;
      for (const gr of this.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
      return g;
    }
    clone() { return new this.constructor().copy(this); }
    copy(s) {
      this.index = null; this.attributes = {}; this.morphAttributes = {}; this.groups = []; this.boundingBox = null; this.boundingSphere = null;
      this.name = s.name;
      if (s.index !== null) this.setIndex(s.index.clone());
      for (const n in s.attributes) this.setAttribute(n, s.attributes[n].clone());
      for (const n in s.morphAttributes) this.morphAttributes[n] = s.morphAttributes[n].map((a) => a.clone());
      this.morphTargetsRelative = s.morphTargetsRelative;
      for (const g of s.groups) this.addGroup(g.start, g.count, g.materialIndex);
      if (s.boundingBox !== null) this.boundingBox = s.boundingBox.clone();
      if (s.boundingSphere !== null) this.boundingSphere = s.boundingSphere.clone();
      this.drawRange.start = s.drawRange.start; this.drawRange.count = s.drawRange.count; this.userData = s.userData;
      return this;
    }
    dispose() { this.dispatchEvent({ type: 'dispose' }); }
  }
  BufferGeometry.prototype.isBufferGeometry = true;
  const _n = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new Vector3());

  // ---------- drawable objects ----------
  // until our own materials exist (E5), a mesh with no material gets the old renderer's plain one
  const defaultMaterial = (kind) => (window.THREE ? new THREE[kind]() : null);
  class Mesh extends Object3D {
    constructor(geometry = new BufferGeometry(), material = defaultMaterial('MeshBasicMaterial')) { super(); this.type = 'Mesh'; this.geometry = geometry; this.material = material; this.updateMorphTargets(); }
    copy(s) {
      super.copy(s);
      if (s.morphTargetInfluences !== undefined) this.morphTargetInfluences = s.morphTargetInfluences.slice();
      if (s.morphTargetDictionary !== undefined) this.morphTargetDictionary = Object.assign({}, s.morphTargetDictionary);
      this.material = s.material; this.geometry = s.geometry; return this;
    }
    updateMorphTargets() {
      const ma = this.geometry.morphAttributes, keys = Object.keys(ma);
      if (keys.length > 0) {
        const list = ma[keys[0]];
        if (list !== undefined) { this.morphTargetInfluences = []; this.morphTargetDictionary = {}; for (let i = 0; i < list.length; i++) { const n = list[i].name || String(i); this.morphTargetInfluences.push(0); this.morphTargetDictionary[n] = i; } }
      }
    }
  }
  // ---------- raycasting (same results as three r128) ----------
  const BACK = 1, DOUBLE = 2; // FrontSide is 0
  const _rInv = new Matrix4(), _rRay = new Ray(), _rSph = new Sphere();
  const _vA = new Vector3(), _vB = new Vector3(), _vC = new Vector3(), _tA = new Vector3(), _tB = new Vector3(), _tC = new Vector3();
  const _mA = new Vector3(), _mB = new Vector3(), _mC = new Vector3(), _uvA = new Vector2(), _uvB = new Vector2(), _uvC = new Vector2();
  const _hit = new Vector3(), _hitW = new Vector3();
  function triHit(obj, mw, mat, rc, ray, a, b, c, pos, morph, rel, uv, uv2) {
    _vA.fromBufferAttribute(pos, a); _vB.fromBufferAttribute(pos, b); _vC.fromBufferAttribute(pos, c);
    const inf = obj.morphTargetInfluences;
    if (mat.morphTargets && morph && inf) {
      _mA.set(0, 0, 0); _mB.set(0, 0, 0); _mC.set(0, 0, 0);
      for (let i = 0, n = morph.length; i < n; i++) {
        const f = inf[i], at = morph[i]; if (f === 0) continue;
        _tA.fromBufferAttribute(at, a); _tB.fromBufferAttribute(at, b); _tC.fromBufferAttribute(at, c);
        if (rel) { _mA.addScaledVector(_tA, f); _mB.addScaledVector(_tB, f); _mC.addScaledVector(_tC, f); }
        else { _mA.addScaledVector(_tA.sub(_vA), f); _mB.addScaledVector(_tB.sub(_vB), f); _mC.addScaledVector(_tC.sub(_vC), f); }
      }
      _vA.add(_mA); _vB.add(_mB); _vC.add(_mC);
    }
    if (obj.isSkinnedMesh) { obj.boneTransform(a, _vA); obj.boneTransform(b, _vB); obj.boneTransform(c, _vC); }
    const r = mat.side === BACK ? ray.intersectTriangle(_vC, _vB, _vA, true, _hit) : ray.intersectTriangle(_vA, _vB, _vC, mat.side !== DOUBLE, _hit);
    if (r === null) return null;
    _hitW.copy(_hit).applyMatrix4(mw);
    const distance = rc.ray.origin.distanceTo(_hitW);
    if (distance < rc.near || distance > rc.far) return null;
    const out = { distance, point: _hitW.clone(), object: obj };
    if (uv) { _uvA.fromBufferAttribute(uv, a); _uvB.fromBufferAttribute(uv, b); _uvC.fromBufferAttribute(uv, c); out.uv = Triangle.getUV(_hit, _vA, _vB, _vC, _uvA, _uvB, _uvC, new Vector2()); }
    if (uv2) { _uvA.fromBufferAttribute(uv2, a); _uvB.fromBufferAttribute(uv2, b); _uvC.fromBufferAttribute(uv2, c); out.uv2 = Triangle.getUV(_hit, _vA, _vB, _vC, _uvA, _uvB, _uvC, new Vector2()); }
    const face = { a, b, c, normal: new Vector3(), materialIndex: 0 };
    Triangle.getNormal(_vA, _vB, _vC, face.normal); out.face = face;
    return out;
  }
  // mesh test against a given world matrix, so instanced meshes reuse it per instance
  function raycastMesh(obj, mw, rc, list) {
    const g = obj.geometry, mat = obj.material;
    if (mat === undefined) return;
    if (g.boundingSphere === null) g.computeBoundingSphere();
    _rSph.copy(g.boundingSphere).applyMatrix4(mw);
    if (rc.ray.intersectsSphere(_rSph) === false) return;
    _rInv.copy(mw).invert(); _rRay.copy(rc.ray).applyMatrix4(_rInv);
    if (g.boundingBox !== null && _rRay.intersectsBox(g.boundingBox) === false) return;
    const idx = g.index, pos = g.attributes.position, morph = g.morphAttributes.position, rel = g.morphTargetsRelative;
    const uv = g.attributes.uv, uv2 = g.attributes.uv2, groups = g.groups, dr = g.drawRange;
    if (idx !== null) {
      if (Array.isArray(mat)) {
        for (const gr of groups) {
          const gm = mat[gr.materialIndex], st = Math.max(gr.start, dr.start), en = Math.min(gr.start + gr.count, dr.start + dr.count);
          for (let j = st; j < en; j += 3) { const h = triHit(obj, mw, gm, rc, _rRay, idx.getX(j), idx.getX(j + 1), idx.getX(j + 2), pos, morph, rel, uv, uv2); if (h) { h.faceIndex = Math.floor(j / 3); h.face.materialIndex = gr.materialIndex; list.push(h); } }
        }
      } else {
        const st = Math.max(0, dr.start), en = Math.min(idx.count, dr.start + dr.count);
        for (let i = st; i < en; i += 3) { const h = triHit(obj, mw, mat, rc, _rRay, idx.getX(i), idx.getX(i + 1), idx.getX(i + 2), pos, morph, rel, uv, uv2); if (h) { h.faceIndex = Math.floor(i / 3); list.push(h); } }
      }
    } else if (pos !== undefined) {
      if (Array.isArray(mat)) {
        for (const gr of groups) {
          const gm = mat[gr.materialIndex], st = Math.max(gr.start, dr.start), en = Math.min(gr.start + gr.count, dr.start + dr.count);
          for (let j = st; j < en; j += 3) { const h = triHit(obj, mw, gm, rc, _rRay, j, j + 1, j + 2, pos, morph, rel, uv, uv2); if (h) { h.faceIndex = Math.floor(j / 3); h.face.materialIndex = gr.materialIndex; list.push(h); } }
        }
      } else {
        const st = Math.max(0, dr.start), en = Math.min(pos.count, dr.start + dr.count);
        for (let i = st; i < en; i += 3) { const h = triHit(obj, mw, mat, rc, _rRay, i, i + 1, i + 2, pos, morph, rel, uv, uv2); if (h) { h.faceIndex = Math.floor(i / 3); list.push(h); } }
      }
    }
  }
  Mesh.prototype.raycast = function (rc, list) { raycastMesh(this, this.matrixWorld, rc, list); };
  Mesh.prototype.isMesh = true;

  const _im = new Matrix4(), _imw = new Matrix4();
  class InstancedMesh extends Mesh {
    constructor(geometry, material, count) {
      super(geometry, material);
      this.instanceMatrix = new InstancedBufferAttribute(new Float32Array(count * 16), 16); this.instanceColor = null;
      this.count = count; this.frustumCulled = false;
    }
    copy(s) { super.copy(s); this.instanceMatrix.copy(s.instanceMatrix); if (s.instanceColor !== null) this.instanceColor = s.instanceColor.clone(); this.count = s.count; return this; }
    getColorAt(i, c) { c.fromArray(this.instanceColor.array, i * 3); }
    getMatrixAt(i, m) { m.fromArray(this.instanceMatrix.array, i * 16); }
    setColorAt(i, c) {
      // sized for every instance the mesh was made for, not for its current count (which may be 0 while it fills)
      const cap = this.instanceMatrix.array.length / 16;
      if (this.instanceColor === null || this.instanceColor.array.length < cap * 3) { const a = new Float32Array(cap * 3).fill(1); if (this.instanceColor) a.set(this.instanceColor.array); this.instanceColor = new InstancedBufferAttribute(a, 3); }
      c.toArray(this.instanceColor.array, i * 3);
    }
    setMatrixAt(i, m) { m.toArray(this.instanceMatrix.array, i * 16); }
    updateMorphTargets() {}
    raycast(rc, list) {
      if (this.material === undefined) return;
      const tmp = [];
      for (let id = 0; id < this.count; id++) {
        this.getMatrixAt(id, _im); _imw.multiplyMatrices(this.matrixWorld, _im);
        raycastMesh(this, _imw, rc, tmp);
        for (const h of tmp) { h.instanceId = id; h.object = this; list.push(h); }
        tmp.length = 0;
      }
    }
    dispose() { this.dispatchEvent({ type: 'dispose' }); }
  }
  InstancedMesh.prototype.isInstancedMesh = true;

  class Bone extends Object3D { constructor() { super(); this.type = 'Bone'; } }
  Bone.prototype.isBone = true;

  const _sk = new Matrix4(), _id = new Matrix4();
  class Skeleton {
    constructor(bones = [], inverses = []) {
      this.uuid = uuid(); this.bones = bones.slice(0); this.boneInverses = inverses;
      this.boneMatrices = null; this.boneTexture = null; this.boneTextureSize = 0; this.frame = -1; this.init();
    }
    init() {
      const b = this.bones, inv = this.boneInverses;
      this.boneMatrices = new Float32Array((b.length + (this.fingers ? this.fingers.hands.length * 15 : 0)) * 16);
      if (inv.length === 0) this.calculateInverses();
      else if (b.length !== inv.length) { console.warn('Z.S.Skeleton: bone and inverse counts differ'); this.boneInverses = []; for (let i = 0; i < b.length; i++) this.boneInverses.push(new Matrix4()); }
    }
    calculateInverses() { this.boneInverses.length = 0; for (const b of this.bones) { const m = new Matrix4(); if (b) m.copy(b.matrixWorld).invert(); this.boneInverses.push(m); } }
    pose() {
      for (let i = 0; i < this.bones.length; i++) { const b = this.bones[i]; if (b) b.matrixWorld.copy(this.boneInverses[i]).invert(); }
      for (const b of this.bones) {
        if (!b) continue;
        if (b.parent && b.parent.isBone) { b.matrix.copy(b.parent.matrixWorld).invert(); b.matrix.multiply(b.matrixWorld); } else b.matrix.copy(b.matrixWorld);
        b.matrix.decompose(b.position, b.quaternion, b.scale);
      }
    }
    update() {
      const b = this.bones, inv = this.boneInverses, out = this.boneMatrices;
      for (let i = 0; i < b.length; i++) { _sk.multiplyMatrices(b[i] ? b[i].matrixWorld : _id, inv[i]); _sk.toArray(out, i * 16); }
      if (this.fingers) Z.Hands.write(this); // the finger joints (hands.js)
      if (this.boneTexture !== null) this.boneTexture.needsUpdate = true;
    }
    clone() { return new Skeleton(this.bones, this.boneInverses); }
    getBoneByName(n) { return this.bones.find((b) => b.name === n); }
    dispose() { if (this.boneTexture !== null) { this.boneTexture.dispose(); this.boneTexture = null; } }
  }

  const _sw = new Vector4(), _bt = new Vector3(), _bs = new Vector3();
  class SkinnedMesh extends Mesh {
    constructor(geometry, material) { super(geometry, material); this.type = 'SkinnedMesh'; this.bindMode = 'attached'; this.bindMatrix = new Matrix4(); this.bindMatrixInverse = new Matrix4(); }
    copy(s) { super.copy(s); this.bindMode = s.bindMode; this.bindMatrix.copy(s.bindMatrix); this.bindMatrixInverse.copy(s.bindMatrixInverse); this.skeleton = s.skeleton; return this; }
    bind(sk, bindMatrix) {
      this.skeleton = sk;
      if (bindMatrix === undefined) { this.updateMatrixWorld(true); this.skeleton.calculateInverses(); bindMatrix = this.matrixWorld; }
      this.bindMatrix.copy(bindMatrix); this.bindMatrixInverse.copy(bindMatrix).invert();
    }
    pose() { this.skeleton.pose(); }
    normalizeSkinWeights() {
      const w = this.geometry.attributes.skinWeight;
      for (let i = 0; i < w.count; i++) {
        _sw.x = w.getX(i); _sw.y = w.getY(i); _sw.z = w.getZ(i); _sw.w = w.getW(i);
        const s = 1 / _sw.manhattanLength(); if (s !== Infinity) _sw.multiplyScalar(s); else _sw.set(1, 0, 0, 0);
        w.setXYZW(i, _sw.x, _sw.y, _sw.z, _sw.w);
      }
    }
    updateMatrixWorld(force) {
      super.updateMatrixWorld(force);
      if (this.bindMode === 'attached') this.bindMatrixInverse.copy(this.matrixWorld).invert();
      else if (this.bindMode === 'detached') this.bindMatrixInverse.copy(this.bindMatrix).invert();
    }
    boneTransform(i, out) {
      const sk = this.skeleton, g = this.geometry;
      _bs.fromBufferAttribute(g.attributes.position, i).applyMatrix4(this.bindMatrix);
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; out.set(0, 0, 0);
      const idx = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], wt = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)];
      if (sk.fingers) for (let k = 0; k < 4; k++) if (idx[k] >= sk.fingers.base) idx[k] = sk.fingers.hands[((idx[k] - sk.fingers.base) / 15) | 0].bone; // a finger joint follows its hand here
      for (let k = 0; k < 4; k++) if (wt[k] !== 0) { _sk.multiplyMatrices(sk.bones[idx[k]].matrixWorld, sk.boneInverses[idx[k]]); out.addScaledVector(_bt.copy(_bs).applyMatrix4(_sk), wt[k]); }
      return out.applyMatrix4(this.bindMatrixInverse);
    }
  }
  SkinnedMesh.prototype.isSkinnedMesh = true;

  class Line extends Object3D {
    constructor(geometry = new BufferGeometry(), material = defaultMaterial('LineBasicMaterial')) { super(); this.type = 'Line'; this.geometry = geometry; this.material = material; this.updateMorphTargets(); }
    copy(s) { super.copy(s); this.material = s.material; this.geometry = s.geometry; return this; }
    updateMorphTargets() { Mesh.prototype.updateMorphTargets.call(this); }
    raycast(rc, list) {
      const g = this.geometry, mw = this.matrixWorld, th = rc.params.Line.threshold, dr = g.drawRange;
      if (g.boundingSphere === null) g.computeBoundingSphere();
      _rSph.copy(g.boundingSphere).applyMatrix4(mw); _rSph.radius += th;
      if (rc.ray.intersectsSphere(_rSph) === false) return;
      _rInv.copy(mw).invert(); _rRay.copy(rc.ray).applyMatrix4(_rInv);
      const lt = th / ((this.scale.x + this.scale.y + this.scale.z) / 3), lt2 = lt * lt, step = this.isLineSegments ? 2 : 1;
      const idx = g.index, pos = g.attributes.position;
      const test = (i, a, b) => {
        _tA.fromBufferAttribute(pos, a); _tB.fromBufferAttribute(pos, b);
        if (_rRay.distanceSqToSegment(_tA, _tB, _mA, _mB) > lt2) return;
        _mA.applyMatrix4(mw);
        const distance = rc.ray.origin.distanceTo(_mA);
        if (distance < rc.near || distance > rc.far) return;
        list.push({ distance, point: _mB.clone().applyMatrix4(mw), index: i, face: null, faceIndex: null, object: this });
      };
      if (idx !== null) { const st = Math.max(0, dr.start), en = Math.min(idx.count, dr.start + dr.count); for (let i = st; i < en - 1; i += step) test(i, idx.getX(i), idx.getX(i + 1)); }
      else { const st = Math.max(0, dr.start), en = Math.min(pos.count, dr.start + dr.count); for (let i = st; i < en - 1; i += step) test(i, i, i + 1); }
    }
  }
  Line.prototype.isLine = true;
  class LineSegments extends Line { constructor(g, m) { super(g, m); this.type = 'LineSegments'; } }
  LineSegments.prototype.isLineSegments = true;

  class Points extends Object3D {
    constructor(geometry = new BufferGeometry(), material = defaultMaterial('PointsMaterial')) { super(); this.type = 'Points'; this.geometry = geometry; this.material = material; this.updateMorphTargets(); }
    copy(s) { super.copy(s); this.material = s.material; this.geometry = s.geometry; return this; }
    updateMorphTargets() { Mesh.prototype.updateMorphTargets.call(this); }
    raycast(rc, list) {
      const g = this.geometry, mw = this.matrixWorld, th = rc.params.Points.threshold, dr = g.drawRange;
      if (g.boundingSphere === null) g.computeBoundingSphere();
      _rSph.copy(g.boundingSphere).applyMatrix4(mw); _rSph.radius += th;
      if (rc.ray.intersectsSphere(_rSph) === false) return;
      _rInv.copy(mw).invert(); _rRay.copy(rc.ray).applyMatrix4(_rInv);
      const lt = th / ((this.scale.x + this.scale.y + this.scale.z) / 3), lt2 = lt * lt;
      const idx = g.index, pos = g.attributes.position;
      const test = (a) => {
        _tA.fromBufferAttribute(pos, a);
        const d2 = _rRay.distanceSqToPoint(_tA);
        if (d2 < lt2) {
          const p = new Vector3(); _rRay.closestPointToPoint(_tA, p); p.applyMatrix4(mw);
          const distance = rc.ray.origin.distanceTo(p);
          if (distance < rc.near || distance > rc.far) return;
          list.push({ distance, distanceToRay: Math.sqrt(d2), point: p, index: a, face: null, object: this });
        }
      };
      if (idx !== null) { const st = Math.max(0, dr.start), en = Math.min(idx.count, dr.start + dr.count); for (let i = st; i < en; i++) test(idx.getX(i)); }
      else { const st = Math.max(0, dr.start), en = Math.min(pos.count, dr.start + dr.count); for (let i = st; i < en; i++) test(i); }
    }
  }
  Points.prototype.isPoints = true;

  // sprites share one unit quad facing the camera
  let spriteGeo = null;
  class Sprite extends Object3D {
    constructor(material = defaultMaterial('SpriteMaterial')) {
      super(); this.type = 'Sprite';
      if (spriteGeo === null) {
        spriteGeo = new BufferGeometry();
        spriteGeo.setIndex([0, 1, 2, 0, 2, 3]);
        spriteGeo.setAttribute('position', new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
        spriteGeo.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      }
      this.geometry = spriteGeo; this.material = material; this.center = new Vector2(0.5, 0.5);
    }
    copy(s) { super.copy(s); if (s.center !== undefined) this.center.copy(s.center); this.material = s.material; return this; }
    raycast(rc, list) {
      if (rc.camera === null) console.error('Z.S.Sprite: Raycaster.camera must be set to raycast against sprites.');
      _sScale.setFromMatrixScale(this.matrixWorld);
      _sView.copy(rc.camera.matrixWorld);
      this.modelViewMatrix.multiplyMatrices(rc.camera.matrixWorldInverse, this.matrixWorld);
      _sMv.setFromMatrixPosition(this.modelViewMatrix);
      if (rc.camera.isPerspectiveCamera && this.material.sizeAttenuation === false) _sScale.multiplyScalar(-_sMv.z);
      const rot = this.material.rotation; let sn, cs; if (rot !== 0) { cs = Math.cos(rot); sn = Math.sin(rot); }
      const c = this.center;
      const tv = (v) => {
        _sAl.subVectors(v, c).addScalar(0.5).multiply(_sScale);
        if (sn !== undefined) { _sRo.x = cs * _sAl.x - sn * _sAl.y; _sRo.y = sn * _sAl.x + cs * _sAl.y; } else _sRo.copy(_sAl);
        v.copy(_sMv); v.x += _sRo.x; v.y += _sRo.y; v.applyMatrix4(_sView);
      };
      tv(_vA.set(-0.5, -0.5, 0)); tv(_vB.set(0.5, -0.5, 0)); tv(_vC.set(0.5, 0.5, 0));
      _uvA.set(0, 0); _uvB.set(1, 0); _uvC.set(1, 1);
      let r = rc.ray.intersectTriangle(_vA, _vB, _vC, false, _hit);
      if (r === null) { tv(_vB.set(-0.5, 0.5, 0)); _uvB.set(0, 1); r = rc.ray.intersectTriangle(_vA, _vC, _vB, false, _hit); if (r === null) return; }
      const distance = rc.ray.origin.distanceTo(_hit);
      if (distance < rc.near || distance > rc.far) return;
      list.push({ distance, point: _hit.clone(), uv: Triangle.getUV(_hit, _vA, _vB, _vC, _uvA, _uvB, _uvC, new Vector2()), face: null, object: this });
    }
  }
  Sprite.prototype.isSprite = true;
  const _sScale = new Vector3(), _sView = new Matrix4(), _sMv = new Vector3(), _sAl = new Vector2(), _sRo = new Vector2();

  // ---------- cameras ----------
  class Camera extends Object3D {
    constructor() { super(); this.type = 'Camera'; this.matrixWorldInverse = new Matrix4(); this.projectionMatrix = new Matrix4(); this.projectionMatrixInverse = new Matrix4(); }
    copy(s, r) { super.copy(s, r); this.matrixWorldInverse.copy(s.matrixWorldInverse); this.projectionMatrix.copy(s.projectionMatrix); this.projectionMatrixInverse.copy(s.projectionMatrixInverse); return this; }
    getWorldDirection(t) { this.updateWorldMatrix(true, false); const e = this.matrixWorld.elements; return t.set(-e[8], -e[9], -e[10]).normalize(); }
    updateMatrixWorld(f) { super.updateMatrixWorld(f); this.matrixWorldInverse.copy(this.matrixWorld).invert(); }
    updateWorldMatrix(p, c) { super.updateWorldMatrix(p, c); this.matrixWorldInverse.copy(this.matrixWorld).invert(); }
    clone() { return new this.constructor().copy(this); }
  }
  Camera.prototype.isCamera = true;

  class PerspectiveCamera extends Camera {
    constructor(fov = 50, aspect = 1, near = 0.1, far = 2000) {
      super(); this.type = 'PerspectiveCamera'; this.fov = fov; this.zoom = 1; this.near = near; this.far = far; this.focus = 10; this.aspect = aspect;
      this.view = null; this.filmGauge = 35; this.filmOffset = 0; this.updateProjectionMatrix();
    }
    copy(s, r) {
      super.copy(s, r); this.fov = s.fov; this.zoom = s.zoom; this.near = s.near; this.far = s.far; this.focus = s.focus; this.aspect = s.aspect;
      this.view = s.view === null ? null : Object.assign({}, s.view); this.filmGauge = s.filmGauge; this.filmOffset = s.filmOffset; return this;
    }
    setFocalLength(f) { const v = 0.5 * this.getFilmHeight() / f; this.fov = M.MathUtils.RAD2DEG * 2 * Math.atan(v); this.updateProjectionMatrix(); }
    getFocalLength() { const v = Math.tan(M.MathUtils.DEG2RAD * 0.5 * this.fov); return 0.5 * this.getFilmHeight() / v; }
    getEffectiveFOV() { return M.MathUtils.RAD2DEG * 2 * Math.atan(Math.tan(M.MathUtils.DEG2RAD * 0.5 * this.fov) / this.zoom); }
    getFilmWidth() { return this.filmGauge * Math.min(this.aspect, 1); }
    getFilmHeight() { return this.filmGauge / Math.max(this.aspect, 1); }
    setViewOffset(fw, fh, x, y, w, h) {
      this.aspect = fw / fh;
      if (this.view === null) this.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: 0, width: 1, height: 1 };
      Object.assign(this.view, { enabled: true, fullWidth: fw, fullHeight: fh, offsetX: x, offsetY: y, width: w, height: h });
      this.updateProjectionMatrix();
    }
    clearViewOffset() { if (this.view !== null) this.view.enabled = false; this.updateProjectionMatrix(); }
    updateProjectionMatrix() {
      const near = this.near; let top = near * Math.tan(M.MathUtils.DEG2RAD * 0.5 * this.fov) / this.zoom, height = 2 * top, width = this.aspect * height, left = -0.5 * width;
      const v = this.view;
      if (v !== null && v.enabled) { const fw = v.fullWidth, fh = v.fullHeight; left += v.offsetX * width / fw; top -= v.offsetY * height / fh; width *= v.width / fw; height *= v.height / fh; }
      if (this.filmOffset !== 0) left += near * this.filmOffset / this.getFilmWidth();
      this.projectionMatrix.makePerspective(left, left + width, top, top - height, near, this.far);
      this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    }
  }
  PerspectiveCamera.prototype.isPerspectiveCamera = true;

  class OrthographicCamera extends Camera {
    constructor(left = -1, right = 1, top = 1, bottom = -1, near = 0.1, far = 2000) {
      super(); this.type = 'OrthographicCamera'; this.zoom = 1; this.view = null;
      this.left = left; this.right = right; this.top = top; this.bottom = bottom; this.near = near; this.far = far; this.updateProjectionMatrix();
    }
    copy(s, r) {
      super.copy(s, r); this.left = s.left; this.right = s.right; this.top = s.top; this.bottom = s.bottom; this.near = s.near; this.far = s.far; this.zoom = s.zoom;
      this.view = s.view === null ? null : Object.assign({}, s.view); return this;
    }
    setViewOffset(fw, fh, x, y, w, h) {
      if (this.view === null) this.view = { enabled: true, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: 0, width: 1, height: 1 };
      Object.assign(this.view, { enabled: true, fullWidth: fw, fullHeight: fh, offsetX: x, offsetY: y, width: w, height: h }); this.updateProjectionMatrix();
    }
    clearViewOffset() { if (this.view !== null) this.view.enabled = false; this.updateProjectionMatrix(); }
    updateProjectionMatrix() {
      const dx = (this.right - this.left) / (2 * this.zoom), dy = (this.top - this.bottom) / (2 * this.zoom), cx = (this.right + this.left) / 2, cy = (this.top + this.bottom) / 2;
      let l = cx - dx, r = cx + dx, t = cy + dy, b = cy - dy;
      const v = this.view;
      if (v !== null && v.enabled) {
        const sw = (this.right - this.left) / v.fullWidth / this.zoom, sh = (this.top - this.bottom) / v.fullHeight / this.zoom;
        l += sw * v.offsetX; r = l + sw * v.width; t -= sh * v.offsetY; b = t - sh * v.height;
      }
      this.projectionMatrix.makeOrthographic(l, r, t, b, this.near, this.far);
      this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    }
  }
  OrthographicCamera.prototype.isOrthographicCamera = true;

  // ---------- Raycaster ----------
  const byDist = (a, b) => a.distance - b.distance;
  function castInto(o, rc, list, rec) {
    if (o.layers.test(rc.layers)) o.raycast(rc, list);
    if (rec === true) for (const ch of o.children) castInto(ch, rc, list, true);
  }
  class Raycaster {
    constructor(origin, direction, near = 0, far = Infinity) {
      this.ray = new Ray(origin, direction); this.near = near; this.far = far; this.camera = null; this.layers = new Layers();
      this.params = { Mesh: {}, Line: { threshold: 1 }, LOD: {}, Points: { threshold: 1 }, Sprite: {} };
    }
    set(origin, direction) { this.ray.set(origin, direction); }
    setFromCamera(c, cam) {
      if (cam && cam.isPerspectiveCamera) {
        this.ray.origin.setFromMatrixPosition(cam.matrixWorld);
        this.ray.direction.set(c.x, c.y, 0.5).unproject(cam).sub(this.ray.origin).normalize(); this.camera = cam;
      } else if (cam && cam.isOrthographicCamera) {
        this.ray.origin.set(c.x, c.y, (cam.near + cam.far) / (cam.near - cam.far)).unproject(cam);
        this.ray.direction.set(0, 0, -1).transformDirection(cam.matrixWorld); this.camera = cam;
      } else console.error('Z.S.Raycaster: unsupported camera type');
    }
    intersectObject(o, rec = false, list = []) { castInto(o, this, list, rec); list.sort(byDist); return list; }
    intersectObjects(objs, rec = false, list = []) { for (const o of objs) castInto(o, this, list, rec); list.sort(byDist); return list; }
  }

  Object.assign(S, {
    Raycaster,
    EventDispatcher, Layers, Object3D, Group, Scene, Fog, FogExp2, Mesh, InstancedMesh, SkinnedMesh, Bone, Skeleton, Line, LineSegments, Points, Sprite,
    Camera, PerspectiveCamera, OrthographicCamera, BufferGeometry, BufferAttribute, InstancedBufferAttribute,
    Int8BufferAttribute, Uint8BufferAttribute, Int16BufferAttribute, Uint16BufferAttribute, Int32BufferAttribute, Uint32BufferAttribute, Float32BufferAttribute, Float64BufferAttribute,
  });
})();
