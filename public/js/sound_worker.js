// Makes the game's sounds in the background (sound_bank.js), one take after another, and hands each over as it is done.
// Takes in: {go: [names already there]} starts the whole list; {gun: key, q, n} makes n takes of a gun at once.
'use strict';
importScripts('/js/sound_dsp.js', '/js/sound_bank.js');
const B = self.Z.SoundBank, guns = []; let list = null, busy = false;
const send = (name, i, o) => self.postMessage({ name, i, rate: o.rate, ch: o.ch }, o.ch.map(b => b.buffer));
const next = () => {
  let t; if (guns.length) { const g = guns[0]; try { send(g.gun, g.i, B.make(g.gun, g.i, g.q)); } catch (e) { self.postMessage({ error: g.gun + ': ' + e.message }); } if (++g.i >= g.n) guns.shift(); }
  else if (list && (t = list.shift())) { try { send(t[0], t[1], B.make(t[0], t[1])); } catch (e) { self.postMessage({ error: t[0] + ': ' + e.message }); } }
  else { busy = false; if (list) { list = null; self.postMessage({ done: true }); } return; }
  setTimeout(next, 0); // (a gun just picked up is asked for meanwhile, and goes first)
};
self.onmessage = (e) => { const m = e.data; if (m.go) list = B.order(); if (m.gun) guns.push({ gun: m.gun, q: m.q, n: m.n || 4, i: m.from || 0 }); if (!busy) { busy = true; next(); } };
