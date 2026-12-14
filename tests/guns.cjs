// Gun shape test: every gun is built once and then copied. Checks, for every gun at tiers 0 and 1, that the copy looks
// exactly like a fresh build (same parts, positions, shapes and materials), that its moving parts, muzzle and scope
// point into the copy itself, and that two copies share shapes but not objects. Run: node tests/guns.cjs
'use strict';
const { makeHarness } = require(process.env.GAME_ROOT ? process.env.GAME_ROOT + '/tests/harness.cjs' : './harness.cjs');
(async () => {
  const H = makeHarness(); await H.boot();
  const Z = H.Z, GN = Z.Guns;
  const fails = [], check = (ok, what) => { if (!ok) { console.log('  FAIL ' + what); fails.push(what); } };
  const sig = (built) => {
    const out = [];
    built.group.updateMatrixWorld(true);
    built.group.traverse((o) => {
      const g = o.geometry, p = g && g.attributes.position;
      let s = 0; if (p) for (let i = 0; i < p.array.length; i += 7) s += p.array[i] * ((i % 13) + 1);
      out.push([o.type, o.visible, o.position.toArray().map((v) => v.toFixed(5)).join(','), o.rotation.toArray().slice(0, 3).map((v) => (+v).toFixed(5)).join(','),
        p ? p.count + ':' + s.toFixed(4) : '', o.material ? (o.material.type + ':' + (o.material.color ? o.material.color.getHexString() : '')) : '', JSON.stringify(o.userData)].join('/'));
    });
    return out.join('\n') + '|' + ['sightY', 'adsZ', 'aimZ', 'boreY', 'recB', 'recF', 'muzzleZ', 'length'].map((k) => (+built[k]).toFixed(5)).join(',')
      + '|' + built.handR.toArray().join(',') + '|' + built.handL.toArray().join(',') + '|' + (built.scope ? built.scope.zoom + ',' + built.scope.ocR + ',' + built.scope.ocZ : '');
  };
  const inside = (root, o) => { let found = false; root.traverse((x) => { if (x === o) found = true; }); return found; };
  let n = 0, tFresh = 0, tCopy = 0;
  for (const def of GN.DEFS) for (const tier of [0, 1]) {
    n++;
    let t0 = performance.now(); const fresh = GN.buildFresh(def, tier); tFresh += performance.now() - t0;
    const a = GN.build(def, tier);
    t0 = performance.now(); const b = GN.build(def, tier); tCopy += performance.now() - t0;
    const name = def.name + ' tier ' + tier;
    check(sig(fresh) === sig(a), name + ': the copy looks like a fresh build');
    check(sig(a) === sig(b), name + ': two copies look the same');
    check(a.group !== b.group && a.muzzle !== b.muzzle && a.handR !== b.handR, name + ': two copies are separate objects');
    for (const k of Object.keys(fresh.moving)) check(a.moving[k] && inside(a.group, a.moving[k]) && !inside(b.group, a.moving[k]), name + ': moving part ' + k + ' is in its own copy');
    check(inside(a.group, a.muzzle) && inside(a.group, a.eject), name + ': muzzle and ejection port are in the copy');
    if (fresh.scope) check(a.scope && inside(a.group, a.scope.ocular) && a.scope.ocular !== b.scope.ocular, name + ': the scope eyepiece is in the copy');
    const geoA = [], geoB = []; a.group.traverse((o) => o.geometry && geoA.push(o.geometry)); b.group.traverse((o) => o.geometry && geoB.push(o.geometry));
    check(geoA.length === geoB.length && geoA.every((g, i) => g === geoB[i] && g.userData.shared), name + ': copies share their shapes');
  }
  // a gun with attachments has its own look, so it gets its own template
  const w = GN.make(GN.DEFS.find((d) => d.cls === 'ar').id, 0); const plain = GN.build(w.def, 0);
  const att = ['a_longb', 'a_hush', 'a_vgrip'].map((id) => Z.Attach.byId[id]).find((x) => x && Z.Attach.fits(x, w.def));
  if (att) { w.att = { [att.slot]: att.id }; Z.Attach.apply(w); check(sig(GN.build(w.def, 0)) === sig(GN.buildFresh(w.def, 0)) && sig(GN.build(w.def, 0)) !== sig(plain), 'a gun with ' + att.id + ' fitted gets its own look'); }
  console.log('  ' + n + ' guns and tiers checked; fresh builds ' + (tFresh / n).toFixed(2) + ' ms each, copies ' + (tCopy / n).toFixed(2) + ' ms each (headless)');
  check(H.errors.length === 0, 'no script errors (' + H.errors.length + ')' + (H.errors.length ? '\n' + H.errors.slice(0, 3).join('\n') : ''));
  console.log(fails.length ? '\nFAIL guns (' + fails.length + ')' : '\nPASS guns');
  process.exit(fails.length ? 1 : 0);
})();
