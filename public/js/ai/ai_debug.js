// F6: what every creature nearby is thinking - its goal, its three best-scoring goals, how alert it is and which
// group it belongs to. For tuning profiles in ai_profiles.js.
(() => {
  const Z = window.Z, AI = Z.AI;
  AI.debugOpen = false;
  let el = null, acc = 0;
  AI.toggleDebug = () => { AI.debugOpen = !AI.debugOpen; if (el) el.style.display = AI.debugOpen ? 'block' : 'none'; if (AI.debugOpen) AI.renderDebug(); };
  // everything with a brain, from every module
  AI.agents = () => {
    const out = [];
    const add = (o, kind, name) => { if (o && o.alive !== false && o.goal) out.push({ o, kind, name }); };
    if (Z.POIs && Z.POIs.wildlife) for (const a of Z.POIs.wildlife) add(a, 'animal', a.def ? a.def.name : a.kind);
    if (Z.NPCs && Z.NPCs.units) for (const u of Z.NPCs.units) add(u, 'person', u.name || u.faction);
    if (Z.Zombies && Z.Zombies.list) for (const zb of Z.Zombies.list) add(zb, 'zombie', zb.type);
    return out;
  };
  AI.debugLines = (P, maxD = 70) => {
    const lines = [];
    const list = AI.agents().map(a => ({ ...a, d: P ? Math.hypot(a.o.pos.x - P.pos.x, a.o.pos.z - P.pos.z) : 0 })).filter(a => a.d < maxD).sort((a, b) => a.d - b.d).slice(0, 24);
    for (const a of list) {
      const top = AI.top(a.o).map(([g, s]) => g + ' ' + s.toFixed(2)).join(', ');
      const grp = a.o.pack || a.o.faction || '';
      lines.push(`${a.name} ${a.d.toFixed(0)}m: ${a.o.goal}  [${top}]${a.o.alertState ? ' ' + a.o.alertState : ''}${grp ? ' (' + grp + ')' : ''}`);
    }
    return lines;
  };
  AI.renderDebug = () => {
    if (typeof document === 'undefined' || !document.body) return;
    if (!el) {
      el = document.createElement('div'); el.id = 'ai-debug';
      el.style.cssText = 'position:fixed;left:14px;top:94px;width:520px;max-height:72vh;overflow:hidden;padding:9px 11px;background:rgba(9,12,16,0.9);border:1px solid rgba(160,170,255,0.45);color:#dde2f2;font:10.5px/1.4 Consolas,monospace;z-index:95;pointer-events:none;border-radius:5px;white-space:pre;';
      document.body.appendChild(el);
    }
    el.style.display = AI.debugOpen ? 'block' : 'none';
    if (!AI.debugOpen) return;
    const P = Z.Game && Z.Game.P;
    const lines = AI.debugLines(P);
    el.textContent = 'AI (F6)  thinks so far: ' + AI.stats.thinks + '\n' + (lines.length ? lines.join('\n') : 'nobody thinking nearby');
  };
  AI.updateDebug = (dt) => { if (!AI.debugOpen) return; if ((acc += dt) > 0.25) { acc = 0; AI.renderDebug(); } };
})();
