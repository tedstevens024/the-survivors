// The rubble's own processor core: takes orders in the order they were given, moves everything on by one tick, and sends
// back where each piece is. (rigid.js does the work, debris.js talks to it.)
'use strict';
importScripts('rigid.js', 'rigid_do.js');
const S = self.makeRigid(), run = self.rigidDo(S);
self.onmessage = (ev) => { const m = ev.data; try { const r = run(m); if (r) self.postMessage(r, [r.at.buffer]); } catch (e) { self.postMessage({ error: String((e && e.stack) || e) }); } };
