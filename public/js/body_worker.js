// Background sculptor (round 13): loads the same files as the page and makes one body's shape per message, so nobody
// waits for a new zombie or survivor. Bones and materials are added on the main thread (zombie_body.js).
'use strict';
self.window = self;
self.document = { createElement: () => new OffscreenCanvas(1, 1) };
self.THREE = {};
importScripts('math.js', 'util.js', 'sculpt.js', 'human.js', 'hands.js', 'dress.js', 'carbody.js', 'kinds.js', 'zombie_body.js');
self.onmessage = (ev) => {
  try {
    if (ev.data.car) { // a car's shell (carbody.js)
      const shape = self.Z.CarBody.raw(ev.data.car, ev.data.fine), give = []; for (const k in shape) for (const q in shape[k]) give.push(shape[k][q].buffer);
      return self.postMessage({ car: ev.data.car, fine: ev.data.fine, shape }, give);
    }
    const m = self.Z.Zombies.sculpted(ev.data.type, ev.data.seed), hand = [];
    for (const g of [m.near, m.far]) for (const k of ['pos', 'nor', 'uv', 'col', 'body', 'si', 'sw', 'index']) hand.push(g[k].buffer);
    self.postMessage(m, hand);
  } catch (e) { self.postMessage({ error: String((e && e.stack) || e) }); }
};
