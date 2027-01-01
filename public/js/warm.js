// Shapes that take a while to make (wrecks, rocks, ores) are made ahead: at the title screen a few milliseconds at a time, and
// whatever is left while a game loads. Met for the first time in play, each of them was a hitch.
//   Z.Warm.step(ms) : works for about ms milliseconds; true while there is more to do
(() => {
  'use strict';
  const Z = (window.Z = window.Z || {}), WM = (Z.Warm = { done: 0 }); let list = null;
  const jobs = () => {
    const L = [], CB = Z.CarBody, H = Z.Harvest;
    if (CB && CB.MODELS) for (const m of ['saloon', 'hatch', 'estate', 'pickup']) if (CB.MODELS[m]) for (const how of [0, 1, 2, 3]) { L.push(() => CB.geos(m, 0.5, how)); L.push(() => CB.geos(m, 0, how)); }
    if (CB && CB.MODELS) for (const m in CB.MODELS) L.push(() => CB.geos(m, 0, -1));
    if (H && H.shape) for (const k in H.KINDS) for (let v = 0; v < 3; v++) L.push(() => H.shape(k, v));
    return L;
  };
  WM.step = (ms = 4) => {
    if (!Z.T || !Z.World || !Z.World.M) return true; if (!list) list = jobs(); const t = performance.now();
    while (WM.done < list.length && performance.now() - t < ms) { try { list[WM.done](); } catch (e) { console.warn('warm:', e.message); } WM.done++; }
    return WM.done < list.length;
  };
})();
