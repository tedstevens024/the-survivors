// Background texture painter. Loads the same util.js and textures.js as the page and runs one
// painting job per message, so several cores can paint at once during loading.
// Each reply carries the finished canvases as ImageBitmaps plus the texture settings for each key.
'use strict';
self.window = self;
self.document = { createElement: () => new OffscreenCanvas(1, 1) };
class CanvasTexture {
  constructor(image) {
    this.image = image; this.wrapS = 'clamp'; this.wrapT = 'clamp'; this.encoding = 'linear';
    this.repeat = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } };
  }
}
self.THREE = { CanvasTexture, RepeatWrapping: 'repeat', ClampToEdgeWrapping: 'clamp', sRGBEncoding: 'srgb' };
importScripts('util.js', 'textures.js');

self.onmessage = (ev) => {
  const job = ev.data && ev.data.job;
  try {
    const T = self.Z.T;
    const before = new Set(Object.keys(T));
    self.Z.runTexJob(job);
    const out = [], bitmaps = [], index = new Map();
    for (const key of Object.keys(T)) {
      if (before.has(key)) continue;
      const t = T[key];
      let img = index.get(t.image);
      if (img === undefined) { img = bitmaps.length; index.set(t.image, img); bitmaps.push(t.image.transferToImageBitmap()); }
      out.push({ key, img, srgb: t.encoding === 'srgb', wrapS: t.wrapS, wrapT: t.wrapT, rx: t.repeat.x, ry: t.repeat.y });
      delete T[key];
    }
    self.postMessage({ job, out, bitmaps }, bitmaps);
  } catch (e) {
    self.postMessage({ job, error: String((e && e.stack) || e) });
  }
};
