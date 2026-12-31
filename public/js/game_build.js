// Building mode: the ghost piece that follows the crosshair (3D raycast + Valheim socket snap), its stability colour,
// placing and demolishing. Split out of game.js; the build state stays there as G.build, and game.js calls updateBuild
// through G._in.
(() => {
  const Z = window.Z;
  const { clamp } = Z;
  const G = Z.Game, I = G._in, P = G.P;
  const build = G.build;
  const _v = new Z.M.Vector3(), _v2 = new Z.M.Vector3();
  const surv = () => !!(Z.Builder && G.isSurvival && G.isSurvival()); // Survival builds with builder.js
  G.toggleBuild = (on = !build.on) => {
    if (surv()) { Z.Builder.enter(on); return; }
    build.on = on; if (build.def && build.def.surv) build.def = null; // (a piece of Survival, from a game before)
    if (!on && build.ghost) { G.scene.remove(build.ghost); Z.disposeObj(build.ghost); build.ghost = null; }
    if (on && !build.def) G.selectBuild(Z.Base.DEFS[0]);
    G.onBuildMode && G.onBuildMode(on);
  };
  G.selectBuild = (def) => {
    if (surv()) { Z.Builder.select(def); return; }
    build.def = def;
    build.manualYawOff = 0;
    if (build.ghost) { G.scene.remove(build.ghost); Z.disposeObj(build.ghost); }
    const g = Z.Base.buildMesh(def);
    g.traverse(o => { if (o.isMesh || o.isInstancedMesh) { o.material = Z.Base.ghostMat || (Z.Base.ghostMat = new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.35, depthWrite: false })); o.castShadow = false; } });
    build.ghost = g; G.scene.add(g);
    build.yaw = Math.round(P.yaw / (Math.PI / 2)) * (Math.PI / 2);
    build.placeYaw = build.yaw;
    G.onBuildMode && G.onBuildMode(true);
  };
  function updateBuild() {
    if (surv()) { Z.Builder.frame(); return; }
    if (!build.on || !build.ghost) return;
    const d = build.def, W = Z.World;
    // True 3D crosshair raycast so build ghost goes EXACTLY where the player looks (ground, foundation edge, pillar top, 2nd story!)
    const eye = G.camera.getWorldPosition(_v);
    const fwd = G.camera.getWorldDirection(_v2);
    const rayHit = W.ray(eye, fwd, 7.6);
    let rawX, rawY, rawZ, hitStruct = null;
    if (rayHit && rayHit.t >= 0.85) {
      const t = clamp(rayHit.t, 1.35, 6.8);
      rawX = eye.x + fwd.x * t;
      rawY = eye.y + fwd.y * t;
      rawZ = eye.z + fwd.z * t;
      hitStruct = (rayHit.col && rayHit.col.struct) || null;
    } else {
      const defDist = (d.id === 'foundation' || d.id === 'roof') ? 3.8 : d.block ? 3.2 : 2.8;
      rawX = eye.x + fwd.x * defDist;
      rawZ = eye.z + fwd.z * defDist;
      rawY = clamp(eye.y + fwd.y * defDist, P.pos.y - 1.5, P.pos.y + 4.2);
    }
    build.aimStruct = hitStruct;

    const snap = Z.Base.snapPos(d, rawX, rawZ, build.yaw, P, rawY, hitStruct);
    const x = snap.x, y = snap.y, z = snap.z;
    // When snapped to a deck edge/grid, keep alignment crisp to 90-deg turns (R); free ground placement rotates freely!
    const snapTurn = Math.round(build.manualYawOff / (Math.PI / 2)) * (Math.PI / 2);
    const pYaw = snap.snapped ? (snap.yaw + snapTurn) : build.yaw;
    build.x = x; build.y = y; build.z = z; build.placeYaw = pYaw;
    build.snapKind = snap.snapKind || 'Ground';
    build.ghost.position.set(x, y, z); build.ghost.rotation.y = pYaw;

    const pay = Z.Base.payable(d, G.have());
    const pred = Z.Structural ? Z.Structural.predictStability(d, x, y, z) : { stability: 1, grounded: true, ok: true };
    const chk = Z.Base.checkPlace(d, x, z, pYaw, P, y);
    build.predStability = pred.stability; build.predGrounded = pred.grounded;
    if (!pay) { build.ok = false; build.reason = 'Not enough materials'; }
    else if (pred.ok === false || pred.stability < 0.05) { build.ok = false; build.reason = 'Unstable — add a Support Pillar'; }
    else if (!chk.ok) { build.ok = false; build.reason = chk.reason; }
    else { build.ok = true; build.reason = ''; }

    if (!build.ok) Z.Base.ghostMat.color.set(0xff4030);
    else if (Z.Structural) {
      const c = Z.Structural.colorFor(pred.stability, pred.grounded);
      Z.Base.ghostMat.color.setRGB(c[0], c[1], c[2]);
    } else Z.Base.ghostMat.color.set(0x40ff80);
  }
  G.placeBuild = () => {
    if (surv()) return Z.Builder.place();
    const d = build.def; if (!d) return;
    updateBuild();
    const pay = Z.Base.payable(d, G.have());
    if (!pay) { G.msg('Not enough materials'); Z.Audio && Z.Audio.deny && Z.Audio.deny(); return false; }
    if (!build.ok) { G.msg(build.reason || "Can't build there"); Z.Audio && Z.Audio.deny && Z.Audio.deny(); return false; }
    G.consume(pay);
    Z.Base.place(d, build.x, build.z, build.placeYaw, build.y);
    I.R.structuresBuilt++; G.addXP(15);
    G.questProgress('build', 1);
    if (d.id === 'bedroll' && G.isSurvival()) {
      G.msg('Bedroll placed! You can now choose to respawn here if you die.');
      G.saveSurvival(G.activeSaveSlot || 0, true);
    }
    return true;
  };
  G.demolishBuild = () => {
    if (!build.on) return false;
    if (surv()) return Z.Builder.remove();
    const eye = G.camera.getWorldPosition(_v), fwd = G.camera.getWorldDirection(_v2);
    const h = Z.World.ray(eye, fwd, 7.6);
    let target = (h && h.col && h.col.struct) || build.aimStruct;
    if (!target) {
      // Fallback: nearest player-built structure within 3.2m of crosshair point
      let bd = 2.2;
      for (const s of Z.Base.list) {
        const d = Math.hypot(s.x - build.x, s.z - build.z) + Math.abs(s.y - build.y) * 0.5;
        if (d < bd) { bd = d; target = s; }
      }
    }
    if (!target) { G.msg('Aim at a built piece and press Backspace / Middle-Click to demolish'); Z.Audio && Z.Audio.deny && Z.Audio.deny(); return false; }
    return Z.Base.demolish(target, G);
  };

  I.updateBuild = updateBuild;
})();
