// Background sculptor (round 13): loads the same files as the page and makes one body's shape per message, so nobody
// waits for a new zombie or survivor. Bones and materials are added on the main thread (zombie_body.js).
'use strict';
self.window = self;
self.document = { createElement: () => new OffscreenCanvas(1, 1) };
self.THREE = {};
importScripts('math.js', 'util.js', 'sculpt.js', 'human.js', 'dress.js', 'zombie_body.js');
self.onmessage = (ev) => {
  try {
    const m = self.Z.Zombies.sculpted(ev.data.type, ev.data.seed), hand = [];
    for (const g of [m.near, m.far]) for (const k of ['pos', 'nor', 'uv', 'col', 'body', 'si', 'sw', 'index']) hand.push(g[k].buffer);
    self.postMessage(m, hand);
  } catch (e) { self.postMessage({ error: String((e && e.stack) || e) }); }
};
