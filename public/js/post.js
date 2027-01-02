// The Survivors post-processing (engine step E1): our own chain in place of three.js's
// EffectComposer, RenderPass, ShaderPass, CopyShader, a bright pass and bloom.
//   scene -> sceneRT -> [bright pass -> 5-level blur pyramid -> weighted sum] added onto sceneRT -> grade -> screen
// Only plain WebGL render targets and full-screen triangles are used, so the same chain carries
// straight over to our own renderer in step E5.
(() => {
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  // one triangle that covers the screen
  function fullTri() {
    const g = new Z.S.BufferGeometry();
    g.setAttribute('position', new Z.S.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new Z.S.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    return g;
  }
  const rt = (w, h, depth, depthTex, hdr) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { hdr: !!hdr, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: !!depth, depthTexture: !!depthTex, stencilBuffer: false });
  const mat = (o) => new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, depthTest: false, depthWrite: false }, o));
  // Round 13: ambient occlusion by horizons. From each point, two lines through the picture (turned a little every frame,
  // the anti-aliasing averages them) look for how high the surroundings rise on both sides; what they hide of the sky is
  // taken off the light there, before the film curve, so creases, table legs and grass roots sit in soft shade.
  const AO_FS = `uniform sampler2D tDepth; uniform vec4 uP; uniform vec2 uInv; uniform float uNear, uFar, uNoise, uRad; varying vec2 vUv;
    float lin(float d){ return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear)); }
    vec3 vp(vec2 uv){ float z = lin(texture2D(tDepth, uv).r); return vec3((uv * 2.0 - 1.0 + uP.zw) * uP.xy * z, -z); }
    void main(){
      float d0 = texture2D(tDepth, vUv).r, z = lin(d0);
      if (d0 > 0.9995 || z > 90.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
      vec3 p = vp(vUv), r = vp(vUv + vec2(uInv.x, 0.0)), l = vp(vUv - vec2(uInv.x, 0.0)), u = vp(vUv + vec2(0.0, uInv.y)), b = vp(vUv - vec2(0.0, uInv.y));
      vec3 dx = abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l, dy = abs(u.z - p.z) < abs(b.z - p.z) ? u - p : p - b;
      vec3 n = cross(dx, dy), v = normalize(-p); { float nl = dot(n, n); n = nl > 1e-24 ? n * inversesqrt(nl) : v; }
      float rad = z < 1.0 ? 0.12 : uRad, px = clamp(rad / (uP.y * z * 2.0 * uInv.y), 3.0, 90.0);
      float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uNoise * 5.588238, vec2(0.06711056, 0.00583715))));
      float jit = fract(ign * 7.31 + uNoise * 0.618), sum = 0.0;
      for (int s = 0; s < 2; s++) {
        float a = (float(s) + ign) * 1.5707963; vec2 dir = vec2(cos(a), sin(a));
        vec3 sd = vec3(dir, 0.0), ax = normalize(cross(sd, v)), pn = n - ax * dot(n, ax); float pl = max(length(pn), 1e-4);
        vec3 tn = cross(v, ax); float gm = acos(clamp(dot(pn, v) / pl, -1.0, 1.0)) * (dot(pn, tn) < 0.0 ? -1.0 : 1.0);
        vec2 hz = vec2(-1.0);
        for (int i = 0; i < 5; i++) {
          float t = (float(i) + jit) / 5.0; vec2 o = dir * uInv * (t * t * px + 1.0);
          vec3 q1 = vp(vUv + o) - p, q2 = vp(vUv - o) - p; float l1 = length(q1), l2 = length(q2);
          hz.x = max(hz.x, mix(dot(q1, v) / max(l1, 1e-6), -1.0, smoothstep(rad * 0.4, rad, l1)));
          hz.y = max(hz.y, mix(dot(q2, v) / max(l2, 1e-6), -1.0, smoothstep(rad * 0.4, rad, l2)));
        }
        float h1 = -acos(clamp(hz.y, -1.0, 1.0)), h2 = acos(clamp(hz.x, -1.0, 1.0));
        h1 = gm + max(h1 - gm, -1.5707963); h2 = gm + min(h2 - gm, 1.5707963);
        float cg = cos(gm), sg = sin(gm);
        sum += pl * 0.25 * ((-cos(2.0 * h1 - gm) + cg + 2.0 * h1 * sg) + (-cos(2.0 * h2 - gm) + cg + 2.0 * h2 * sg));
      }
      float ao = sum >= 0.0 && sum < 10.0 ? clamp(sum * 0.5, 0.0, 1.0) : 1.0; // (where the sum fails, at the edge of a splinter, nothing is darkened: the blur would make a black square of it)
      gl_FragColor = vec4(mix(ao, 1.0, smoothstep(45.0, 90.0, z)), z, 0.0, 1.0);
    }`;
  const AOB_FS = `uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tIn, vUv); float s = c.r * 0.3, w = 0.3;
      for (int i = 1; i <= 3; i++) { float k = 0.26 - float(i) * 0.055; vec2 o = uDir * float(i); vec4 a = texture2D(tIn, vUv + o), b = texture2D(tIn, vUv - o);
        float wa = k * exp(-abs(a.g - c.g) * 14.0 / (0.3 + c.g * 0.25)), wb = k * exp(-abs(b.g - c.g) * 14.0 / (0.3 + c.g * 0.25)); s += a.r * wa + b.r * wb; w += wa + wb; }
      gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`;
  // darkest where the light is weak: strong sunlight comes from one side and is not stopped by a crease
  const AOM_FS = `uniform sampler2D tIn, tDepth; uniform vec2 uInv; uniform float uNear, uFar, uStr; varying vec2 vUv;
    float lin(float d){ return (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - (d * 2.0 - 1.0) * (uFar - uNear)); }
    void main(){ float z = lin(texture2D(tDepth, vUv).r); float s = 0.0, w = 0.0;
      for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec4 a = texture2D(tIn, vUv + (vec2(float(x), float(y)) - 0.5) * uInv); float k = 0.001 + exp(-abs(a.g - z) * 10.0 / (0.2 + z * 0.2)); s += a.r * k; w += k; }
      float ao = mix(1.0, s / w, uStr); if (!(ao >= 0.0 && ao <= 1.0)) ao = 1.0; gl_FragColor = vec4(vec3(ao, mix(ao, 1.0, 0.04), mix(ao, 1.0, 0.07)), 1.0); }`;
  const GRADE_FS = `uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform vec2 uInvSize; uniform vec2 uSunPos; uniform vec3 uSunCol; uniform float uSunVis, uAds, uNear, uFar, uWetness, uNearWater, uUnder; uniform float uFxaaOn, uSsaoOn, uSsrOn, uGodRaysOn; uniform float uTime, uHurt, uLow, uBlood, uFlash, uScope, uGrain, uRainLens, uBlastWave, uSpeedK, uHurtDir, uNightVis, uTaaOn; uniform mat4 uMbInvVP, uMbPrevVP; uniform float uMotionOn, uMbScale, uDofOn, uMenuBlur, uLensOn; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        float h2(vec2 p){ return fract(sin(dot(p, vec2(269.5,183.3))) * 43758.5453); }
        float linDepth(float d){
          float z = d * 2.0 - 1.0;
          return (2.0 * uNear * uFar) / max(0.0001, (uFar + uNear - z * (uFar - uNear)));
        }
        void main(){
          vec2 uv = vUv; vec2 c = uv - 0.5;
          float r2 = dot(c, c);
          // Radial Explosion Shockwave Refraction Ring
          if (uBlastWave > 0.005) {
            float dC = length(c);
            float front = (1.0 - uBlastWave) * 0.78;
            float ring = exp(-pow((dC - front) * 18.0, 2.0)) * uBlastWave * 0.026;
            uv += (c / max(dC, 0.001)) * ring;
          }
          // Dynamic Raindrops Refracting on Camera Lens outdoors
          if (uRainLens > 0.02) {
            vec2 g = uv * vec2(14.0, 8.0);
            vec2 id = floor(g);
            float spd = 0.35 + h(id) * 0.55;
            float ySlide = fract(g.y + uTime * spd * 0.32 + h2(id));
            vec2 dropP = vec2(fract(g.x) - 0.5 + sin(uTime * 1.4 + id.x * 3.1) * 0.08, ySlide - 0.5);
            float dDrop = length(dropP * vec2(1.0, 1.55));
            float mask = smoothstep(0.22, 0.06, dDrop) * step(0.48, h(id + 7.1)) * uRainLens;
            uv -= dropP * mask * 0.036;
          }
          float rawD = texture2D(tDepth, uv).r;
          float linD = linDepth(rawD);

          // REAL FXAA 3.11 LUMA-GUIDED ANTI-ALIASING (eliminates all jagged stair-step edges on guns, trees & buildings!)
          vec3 rgbNW = texture2D(tDiffuse, uv + vec2(-uInvSize.x, -uInvSize.y)).rgb;
          vec3 rgbNE = texture2D(tDiffuse, uv + vec2( uInvSize.x, -uInvSize.y)).rgb;
          vec3 rgbSW = texture2D(tDiffuse, uv + vec2(-uInvSize.x,  uInvSize.y)).rgb;
          vec3 rgbSE = texture2D(tDiffuse, uv + vec2( uInvSize.x,  uInvSize.y)).rgb;
          vec3 rgbM  = texture2D(tDiffuse, uv).rgb;
          vec3 lumaW = vec3(0.299, 0.587, 0.114);
          float lNW = dot(rgbNW, lumaW), lNE = dot(rgbNE, lumaW), lSW = dot(rgbSW, lumaW), lSE = dot(rgbSE, lumaW), lM = dot(rgbM, lumaW);
          float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
          float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
          float lRange = lMax - lMin;
          vec3 col = rgbM;
          float fxaaEdge = 0.0;
          if (uFxaaOn > 0.5 && lRange > max(0.0312, lMax * 0.085)) {
            fxaaEdge = clamp(lRange * 3.0, 0.0, 1.0);
            vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
            float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
            float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
            dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uInvSize;
            vec3 rgbA = 0.5 * (texture2D(tDiffuse, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
            vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tDiffuse, uv + dir * -0.5).rgb + texture2D(tDiffuse, uv + dir * 0.5).rgb);
            float lB = dot(rgbB, lumaW);
            col = (lB < lMin || lB > lMax) ? rgbA : rgbB;
          }
          // Overhaul 20: camera motion blur. Each pixel is put back where the camera saw it last frame
          // (depth and the two view-projection matrices), and the colour is smeared along that path. Only
          // the camera's own movement and turning blur; the gun (closer than 1.3 m) stays sharp.
          if (uMotionOn > 0.5 && uMbScale > 0.0 && linD > 1.3) {
            vec4 wp = uMbInvVP * vec4(uv * 2.0 - 1.0, min(rawD, 0.99995) * 2.0 - 1.0, 1.0); wp /= wp.w;
            vec4 pp = uMbPrevVP * wp;
            vec2 vel = (uv - (pp.xy / max(pp.w, 0.0001) * 0.5 + 0.5)) * uMbScale;
            float vl = length(vel);
            if (pp.w > 0.0 && vl > 0.0015) {
              vel *= min(1.0, 0.035 / vl);
              vec3 acc = col; float wsum = 1.0;
              for (int i = 0; i < 6; i++) {
                vec2 su = clamp(uv + vel * ((float(i) + h(gl_FragCoord.xy + uTime) ) / 6.0 - 0.5), vec2(0.002), vec2(0.998));
                float w = step(1.3, linDepth(texture2D(tDepth, su).r));
                acc += texture2D(tDiffuse, su).rgb * w; wsum += w;
              }
              col = acc / wsum;
            }
          }
          // lens: colour fringes toward the edges (more when hurt, after a blast or at speed), and a doubled,
          // swimming image when badly hurt. The lens switch turns these off; the red damage edge stays.
          float ca = (0.0005 + uHurt * 0.0075 + uBlastWave * 0.012 + uSpeedK * 0.0032 + r2 * 0.0010 + uLow * 0.004) * uLensOn;
          if (uLensOn > 0.5 && uLow > 0.05) {
            vec2 go = vec2(sin(uTime * 1.3), cos(uTime * 0.9)) * (0.004 + 0.004 * uLow);
            col = mix(col, texture2D(tDiffuse, uv + go).rgb, 0.3 * uLow);
          }
          if (ca > 0.0012) {
            col.r = mix(col.r, texture2D(tDiffuse, uv + c * ca).r, 0.65);
            col.b = mix(col.b, texture2D(tDiffuse, uv - c * ca).b, 0.65);
          }

          // REAL HARDWARE-DEPTH SSAO (8-tap golden-angle rotated spiral contact shadows!)
          if (uSsaoOn > 0.5 && uSsaoOn < 1.5 && rawD < 0.9992 && linD < 110.0) {
            float ao = 0.0;
            float baseAng = h(gl_FragCoord.xy) * 6.28318;
            float radPx = clamp(24.0 / max(1.2, linD * 0.32), 2.5, 16.0);
            float bias = 0.025 + linD * 0.008;
            float range = 0.45 + linD * 0.075;
            for (int i = 0; i < 8; i++) {
              float fi = float(i);
              float ang = baseAng + fi * 2.39996;
              float rTap = radPx * (0.32 + 0.68 * (fi + 0.5) / 8.0);
              vec2 off = vec2(cos(ang), sin(ang)) * uInvSize * rTap;
              float sd = linDepth(texture2D(tDepth, clamp(uv + off, vec2(0.002), vec2(0.998))).r);
              float diff = linD - sd;
              float occ = smoothstep(bias, bias + range * 0.35, diff) * (1.0 - smoothstep(range * 0.55, range * 1.45, diff));
              ao += occ;
            }
            float aoStrength = mix(0.46, 0.22, smoothstep(45.0, 110.0, linD));
            col *= 1.0 - clamp(ao * 0.125, 0.0, 1.0) * aoStrength;
          }

          // REAL SCREEN-SPACE REFLECTIONS (SSR) on wet roads, rain puddles & river water!
          float reflAmt = max(uWetness * 0.72, uNearWater * 0.85) * uSsrOn;
          if (reflAmt > 0.08 && uv.y < 0.56 && rawD < 0.999 && linD > 1.35 && linD < 68.0) {
            // Reconstruct vertical depth gradient to target flat horizontal ground/water planes cleanly
            float dUp = linDepth(texture2D(tDepth, clamp(uv + vec2(0.0, uInvSize.y * 2.0), vec2(0.002), vec2(0.998))).r);
            float flatPlane = smoothstep(0.01, 0.16, dUp - linD);
            if (flatPlane > 0.05) {
              float jitter = h(gl_FragCoord.xy + uTime) * 0.5;
              vec3 ssrCol = vec3(0.0);
              float ssrHit = 0.0;
              vec2 rUv = uv;
              for (int si = 1; si <= 5; si++) {
                float stepY = (float(si) + jitter) * 0.068 * (0.55 + (0.56 - uv.y));
                rUv = vec2(uv.x + sin(uv.y * 90.0 + uTime * 3.0) * 0.0018 * reflAmt, uv.y + stepY);
                if (rUv.y > 0.985) break;
                float sD = linDepth(texture2D(tDepth, rUv).r);
                if (sD > linD * 0.75 && sD < linD * 3.2 + 28.0) {
                  ssrCol = texture2D(tDiffuse, rUv).rgb;
                  ssrHit = (1.0 - float(si) / 6.2) * smoothstep(0.98, 0.75, rUv.y);
                  break;
                }
              }
              if (ssrHit > 0.01) {
                float fres = clamp(0.18 + pow(1.0 - clamp(uv.y * 1.9, 0.0, 1.0), 2.2) * 0.45, 0.0, 0.55);
                col = mix(col, max(col, ssrCol * 0.92), ssrHit * flatPlane * reflAmt * fres);
              }
            }
          }

          // REAL ADS DEPTH-OF-FIELD (soft peripheral bokeh blur around razor-sharp sights when aiming!)
          // Overhaul 20: depth of field. Aiming focuses on whatever is under the sights: the edges of the view
          // and everything well behind the target soften, the sights stay sharp. Menus blur the whole world.
          float coc = 0.0;
          if (uDofOn > 0.5) {
            if (uAds > 0.08) {
              float focus = linDepth(texture2D(tDepth, vec2(0.5)).r);
              float behind = linD > 1.3 ? smoothstep(focus * 1.35 + 1.5, focus * 3.0 + 8.0, linD) : 0.0;
              coc = uAds * max(smoothstep(0.025, 0.24, r2) * (linD < 1.3 ? 0.85 : 0.65), behind * 0.8);
            }
            coc = max(coc, uMenuBlur);
          }
          if (coc > 0.02) {
            float rad = 2.6 * coc + uMenuBlur * 4.0;
            vec3 dof = vec3(0.0); float a0 = h(gl_FragCoord.xy) * 6.2832;
            for (int i = 0; i < 8; i++) {
              float fi = float(i), a = a0 + fi * 2.39996, rr = sqrt((fi + 0.5) / 8.0) * rad;
              dof += texture2D(tDiffuse, clamp(uv + vec2(cos(a), sin(a)) * uInvSize * rr, vec2(0.002), vec2(0.998))).rgb;
            }
            col = mix(col, dof * 0.125, clamp(coc * 0.85, 0.0, 0.85));
          } else {
            // Surface-only Contrast-Adaptive Sharpening (suppressed on FXAA edges so textures stay razor-crisp & silhouettes stay silky smooth!)
            // round 10c: gentler, and never past the brightest or darkest neighbour, so dark edges against a bright
            // sky no longer get a white halo (it read as a ghosted double outline on trees, roofs and the gun)
            vec3 blur4 = (rgbNW + rgbNE + rgbSW + rgbSE) * 0.25;
            float sharpAmt = (0.14 + uTaaOn * 0.08) * (1.0 - fxaaEdge * 0.85);
            vec3 nMin = min(rgbM, min(min(rgbNW, rgbNE), min(rgbSW, rgbSE))), nMax = max(rgbM, max(max(rgbNW, rgbNE), max(rgbSW, rgbSE)));
            col = clamp(col + (col - blur4) * sharpAmt, nMin, nMax);
          }

          // REAL SCREEN-SPACE VOLUMETRIC GOD RAYS (warm golden crepuscular sun shafts without bleaching foliage!)
          if (uGodRaysOn > 0.5 && uSunVis > 0.02) {
            vec2 delta = (uv - uSunPos) * 0.068;
            vec2 sUv = uv - delta * h(gl_FragCoord.xy + uTime);
            float shaft = 0.0, decay = 1.0;
            for (int i = 0; i < 10; i++) {
              sUv -= delta;
              if (sUv.x > 0.0 && sUv.x < 1.0 && sUv.y > 0.0 && sUv.y < 1.0) {
                float isSky = step(0.9992, texture2D(tDepth, sUv).r);
                shaft += isSky * decay;
              }
              decay *= 0.86;
            }
            // Round 8: shafts only show where the sunlight is partly blocked (through branches, past a roof edge).
            // Open sky gets nothing, so the sky around the sun is no longer washed into a white glow.
            float open = shaft / 5.562;
            float broken = clamp(open * (1.0 - open) * 4.0, 0.0, 1.0);
            float sunProx = exp(-length((uv - uSunPos) * vec2(1.4, 1.0)) * 2.6);
            vec3 rayTint = clamp(uSunCol, vec3(0.1), vec3(1.15, 0.84, 0.52));
            col += rayTint * broken * 0.085 * uSunVis * sunProx;
          }

          // Peripheral Sprint / Tactical Slide Motion Pull
          if (uSpeedK > 0.02 && r2 > 0.08) {
            vec3 trail = texture2D(tDiffuse, uv - c * (uSpeedK * 0.024 * r2)).rgb;
            col = mix(col, trail, clamp(uSpeedK * r2 * 1.45, 0.0, 0.36));
          }

          // Overhaul 4: night vision. In the dark the eye sees with rods: colour drains out of dim areas
          // and what is left turns slightly blue, while lit areas (fires, flashlight) keep their colour.
          if (uNightVis > 0.01) {
            float lp = dot(col, vec3(0.299, 0.587, 0.114));
            float scot = uNightVis * (1.0 - smoothstep(0.03, 0.32, lp));
            col = mix(col, lp * vec3(0.74, 0.88, 1.14), scot * 0.5);
          }
          // Round 9: under water. The view wobbles, turns murky green-blue and fades out a few metres away.
          if (uUnder > 0.01) {
            vec2 wo = vec2(sin(uv.y * 38.0 + uTime * 2.1), cos(uv.x * 31.0 + uTime * 1.7)) * 0.004 * uUnder;
            vec3 uw = texture2D(tDiffuse, uv + wo).rgb;
            float zd = texture2D(tDepth, uv).r;
            float lin = linDepth(zd);
            vec3 murk = vec3(0.03, 0.12, 0.13);
            uw = mix(uw * vec3(0.45, 0.82, 0.86), murk, clamp(1.0 - exp(-lin * 0.32), 0.0, 0.94));
            col = mix(col, uw, clamp(uUnder, 0.0, 1.0));
          }
          // Filmic AAA Contrast S-Curve + Richer Teal-Shadow / Warm-Gold Highlight Split-Toning
          float l = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(vec3(l), col, 1.05 - uLow * 0.72);
          vec3 sCurve = col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0));
          col = mix(col, sCurve, 0.16);
          vec3 coolSh = vec3(0.97, 0.99, 1.02), warmHi = vec3(1.03, 1.01, 0.97);
          col *= mix(coolSh, warmHi, smoothstep(0.16, 0.76, l));
          col *= mix(vec3(1.0), vec3(1.12, 0.76, 0.74), uBlood * 0.55);
          float v = smoothstep(0.90, 0.20, length(c * vec2(1.0, 0.86)));
          col *= mix(0.74, 1.0, v);
          float dirBias = 1.0 + clamp(dot(normalize(c + vec2(0.0001)), vec2(sin(uHurtDir), -cos(uHurtDir))), 0.0, 1.0) * 0.85;
          col = mix(col, vec3(0.58, 0.02, 0.02), clamp((1.0 - v) * (uHurt * 0.82 * dirBias + uLow * 0.45), 0.0, 0.88));
          col += uFlash * 0.25;
          col += (h(uv * 900.0 + uTime) - 0.5) * 0.015 * uGrain;
          gl_FragColor = vec4(max(col, 0.0), 1.0);
        }`;
  const EYE = 'uniform sampler2D tEye; uniform float uEyeOn; float eye(){ return uEyeOn > 0.5 ? exp2(texture2D(tEye, vec2(0.5)).r) : 1.0; }'; // how far the eyes have adapted (see adapt)
  const LUM_W = 32, LUM_H = 18;
  const LEVELS = 5, KERNELS = [3, 5, 7, 9, 11], FACTORS = [1.0, 0.8, 0.6, 0.4, 0.2];
  function blurMat(radius) {
    const coef = []; for (let i = 0; i < radius; i++) coef.push(0.39894 * Math.exp(-0.5 * i * i / (radius * radius)) / radius);
    return mat({
      defines: { KR: radius },
      uniforms: { tIn: { value: null }, uInv: { value: new Z.M.Vector2() }, uDir: { value: new Z.M.Vector2() }, uC: { value: coef } },
      fragmentShader: `uniform sampler2D tIn; uniform vec2 uInv, uDir; uniform float uC[KR]; varying vec2 vUv;
        void main(){
          float ws = uC[0]; vec3 s = texture2D(tIn, vUv).rgb * ws;
          for (int i = 1; i < KR; i++) { vec2 o = uDir * uInv * float(i); float w = uC[i];
            s += (texture2D(tIn, vUv + o).rgb + texture2D(tIn, vUv - o).rgb) * w; ws += 2.0 * w; }
          gl_FragColor = vec4(s / ws, 1.0);
        }`,
    });
  }
  class Post {
    constructor(renderer, scene, camera, o = {}) {
      // round 13: the scene is kept as light (16-bit floats) through anti-aliasing and bloom, then goes through the film
      // curve once, for everything alike. Before, the sky and water skipped that curve and never matched the land.
      this.hdr = !!renderer.canHdr;
      this.r = renderer; this.scene = scene; this.camera = camera;
      this.bloomOn = o.bloom !== false; this.strength = o.strength ?? 0.24; this.radius = o.radius ?? 0.5; this.threshold = o.threshold ?? 0.97;
      this.cam = new Z.S.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new Z.S.Mesh(fullTri(), null); this.quad.frustumCulled = false;
      this.quadScene = new Z.S.Scene(); this.quadScene.add(this.quad);
      this.grade = mat({ uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uInvSize: { value: new Z.M.Vector2(1 / 1280, 1 / 720) }, uSunPos: { value: new Z.M.Vector2(0.5, 0.75) }, uSunCol: { value: new Z.M.Color(1.0, 0.78, 0.48) }, uSunVis: { value: 0 }, uAds: { value: 0 }, uMbInvVP: { value: new Z.M.Matrix4() }, uMbPrevVP: { value: new Z.M.Matrix4() }, uMotionOn: { value: 1 }, uMbScale: { value: 0 }, uDofOn: { value: 1 }, uMenuBlur: { value: 0 }, uLensOn: { value: 1 }, uNear: { value: 0.08 }, uFar: { value: 650.0 }, uWetness: { value: 0 }, uNearWater: { value: 0 }, uUnder: { value: 0 }, uFxaaOn: { value: 1 }, uSsaoOn: { value: 1 }, uSsrOn: { value: 1 }, uGodRaysOn: { value: 1 }, uTime: { value: 0 }, uHurt: { value: 0 }, uLow: { value: 0 }, uBlood: { value: 0 }, uFlash: { value: 0 }, uScope: { value: 0 }, uGrain: { value: 1 }, uRainLens: { value: 0 }, uBlastWave: { value: 0 }, uSpeedK: { value: 0 }, uHurtDir: { value: 0 }, uNightVis: { value: 0 }, uTaaOn: { value: 0 } }, fragmentShader: GRADE_FS });
      this.bright = mat({ uniforms: { tIn: { value: null }, uThr: { value: 0 }, uExp: { value: 1 }, uKnee: { value: 0.02 }, tEye: { value: null }, uEyeOn: { value: 0 } }, fragmentShader: `uniform sampler2D tIn; uniform float uThr, uExp, uKnee; varying vec2 vUv;
        ${EYE}
        void main(){ vec4 c = texture2D(tIn, vUv); c.rgb = all(lessThan(abs(c.rgb), vec3(6.0e4))) ? c.rgb * uExp * eye() : vec3(0.0); c.rgb = min(c.rgb, vec3(4.0)); float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); gl_FragColor = vec4(c.rgb * smoothstep(uThr, uThr + uKnee, l), c.a); }` });
      this.blurs = KERNELS.map(blurMat);
      const tU = {}; for (let i = 0; i < LEVELS; i++) tU['t' + i] = { value: null };
      this.combine = mat({
        uniforms: Object.assign(tU, { uStr: { value: 0 }, uF: { value: FACTORS.slice() } }),
        fragmentShader: `uniform sampler2D t0, t1, t2, t3, t4; uniform float uStr; uniform float uF[5]; varying vec2 vUv;
          float hDirt(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float lensDirt(vec2 uv){
            vec2 g = uv * vec2(11.0, 7.0);
            vec2 id = floor(g), f = fract(g) - 0.5;
            float r = hDirt(id);
            float bokeh = smoothstep(0.42, 0.08, length(f)) * step(0.62, r);
            float speck = smoothstep(0.18, 0.02, length(fract(uv * 27.0) - 0.5)) * step(0.75, hDirt(floor(uv * 27.0)));
            return clamp(bokeh * 0.55 + speck * 0.35, 0.0, 0.85);
          }
          void main(){
            vec3 base = uF[0] * texture2D(t0, vUv).rgb + uF[1] * texture2D(t1, vUv).rgb + uF[2] * texture2D(t2, vUv).rgb + uF[3] * texture2D(t3, vUv).rgb + uF[4] * texture2D(t4, vUv).rgb;
            // Cinema Anamorphic Horizontal Lens Flare Streaks on intense headlights, fire, sunrise & muzzle flashes!
            vec3 flare = (
              texture2D(t2, clamp(vUv + vec2(-0.08, 0.0), 0.0, 1.0)).rgb +
              texture2D(t2, clamp(vUv + vec2(-0.04, 0.0), 0.0, 1.0)).rgb +
              texture2D(t2, clamp(vUv + vec2( 0.04, 0.0), 0.0, 1.0)).rgb +
              texture2D(t2, clamp(vUv + vec2( 0.08, 0.0), 0.0, 1.0)).rgb +
              texture2D(t3, clamp(vUv + vec2(-0.15, 0.0), 0.0, 1.0)).rgb +
              texture2D(t3, clamp(vUv + vec2( 0.15, 0.0), 0.0, 1.0)).rgb
            ) * (1.0 / 6.0) * vec3(0.82, 0.94, 1.18) * 0.15;
            // Subtle optical lens dirt illuminated only by strong bloom highlights
            float dirt = lensDirt(vUv);
            vec3 outC = uStr * (base + flare + texture2D(t4, vUv).rgb * dirt * 0.42);
            gl_FragColor = vec4(outC, 1.0);
          }`,
      });
      this.add = mat({ uniforms: { tIn: { value: null } }, transparent: true, blending: THREE.AdditiveBlending, fragmentShader: 'uniform sampler2D tIn; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tIn, vUv); }' });
      // Eye adaptation, all of it on the graphics card: the picture is shrunk to 32 x 18 brightness samples, and a single
      // pixel (eyeRT) remembers how far the eyes have adapted, in stops, and moves towards what game.js asks for (this.eye).
      // Nothing is ever read back: a read-back makes the game wait for the card, and did so every ninth frame.
      this.autoExp = false; this.eye = { target: 0.3, lo: -0.32, hi: 0.44, dt: 1 / 60, reset: true }; this._eyeI = 0;
      this.eyeRT = this.hdr ? [rt(1, 1, false, false, true), rt(1, 1, false, false, true)] : null;
      this.eyeMat = mat({ uniforms: { tLum: { value: null }, tWas: { value: null }, uTarget: { value: 0.3 }, uLo: { value: 0 }, uHi: { value: 0 }, uDt: { value: 0 }, uReset: { value: 1 } }, fragmentShader: `uniform sampler2D tLum, tWas; uniform float uTarget, uLo, uHi, uDt, uReset; varying vec2 vUv;
        void main(){ float sum = 0.0, ws = 0.0;
          for (int y = 0; y < 9; y++) for (int x = 0; x < 16; x++) { vec2 p = (vec2(float(x), float(y)) + 0.5) / vec2(16.0, 9.0), d = p - 0.5; float w = 1.0 + 1.5 * max(0.0, 1.0 - length(d * vec2(1.6, 2.0)) * 1.4); sum += texture2D(tLum, p).r * w; ws += w; }
          float was = uReset > 0.5 ? 0.0 : texture2D(tWas, vec2(0.5)).r, m = sum / ws; if (!(was > -4.0 && was < 4.0)) was = 0.0;
          float e = m > 0.004 ? log2(uTarget / m) : 0.0; // an all-black picture says nothing: hold
          if (abs(e) > 0.07) was += e * (e < 0.0 ? 2.2 : 0.75) * uDt; // bright light fast, the dark slowly
          gl_FragColor = vec4(clamp(was, uLo, uHi), 0.0, 0.0, 1.0); }` });
      this.lumRT = rt(LUM_W, LUM_H);
      this.lumMat = mat({ uniforms: { tIn: { value: null } }, fragmentShader: `uniform sampler2D tIn; varying vec2 vUv;
        void main(){ vec3 s = vec3(0.0);
          for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) s += texture2D(tIn, vUv + (vec2(float(x), float(y)) - 1.0) * vec2(${(1 / (LUM_W * 3)).toFixed(5)}, ${(1 / (LUM_H * 3)).toFixed(5)})).rgb;
          float l = dot(s / 9.0, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(l, l, l, 1.0); }` });
      // Overhaul 6: temporal anti-aliasing. Each frame the camera is nudged by a fraction of a pixel
      // (Halton 2,3), and the new frame is blended with the last ones re-projected to where they now are.
      // A 3 x 3 colour range around each pixel clips old colours that no longer fit (stops ghosting).
      this.taaOn = false; this.taaRT = [rt(1, 1, false, false, this.hdr), rt(1, 1, false, false, this.hdr)]; this._taaI = 0; this._taaReset = true; this._jit = 0;
      this._vpPrev = new Z.M.Matrix4(); this._vpCur = new Z.M.Matrix4(); this._vpInv = new Z.M.Matrix4();
      this.taa = mat({
        uniforms: { tCur: { value: null }, tHist: { value: null }, tDepth: { value: null }, uInvVP: { value: this._vpInv }, uPrevVP: { value: this._vpPrev },
          uInv: { value: new Z.M.Vector2(1, 1) }, uReset: { value: 1 }, uNear: { value: 0.03 }, uFar: { value: 650 }, uExp: { value: 0 } },
        fragmentShader: `uniform sampler2D tCur, tHist, tDepth; uniform mat4 uInvVP, uPrevVP; uniform vec2 uInv; uniform float uReset, uNear, uFar, uExp; varying vec2 vUv;
          // light is squeezed into 0..1 while frames are blended, so one very bright spark can't flicker across the frame
          vec3 sq(vec3 c){ if (uExp <= 0.0) return c; c = max(c, 0.0) * uExp; return c / (1.0 + max(c.r, max(c.g, c.b))); }
          vec3 unsq(vec3 c){ if (uExp <= 0.0) return c; return c / max(1.0 - max(c.r, max(c.g, c.b)), 0.002) / uExp; }
          vec3 toY(vec3 c){ c = sq(all(lessThan(abs(c), vec3(6.0e4))) ? c : vec3(0.0)); // a broken pixel must not spread through the kept frames
            return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b); }
          vec3 toRGB(vec3 c){ return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
          void main(){
            vec3 cur = toY(texture2D(tCur, vUv).rgb);
            vec3 m1 = vec3(0.0), m2 = vec3(0.0), mn = vec3(1e5), mx = vec3(-1e5);
            float dMin = 1.0; vec2 dUv = vUv;
            for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
              vec2 o = vec2(float(x), float(y)) * uInv;
              vec3 c = toY(texture2D(tCur, vUv + o).rgb);
              m1 += c; m2 += c * c; mn = min(mn, c); mx = max(mx, c);
              float d = texture2D(tDepth, vUv + o).r;
              if (d < dMin) { dMin = d; dUv = vUv + o; }
            }
            // where the nearest surface around this pixel was last frame (nearest depth keeps edges clean)
            vec4 wp = uInvVP * vec4(dUv * 2.0 - 1.0, dMin * 2.0 - 1.0, 1.0); wp /= wp.w;
            vec4 pp = uPrevVP * wp;
            vec2 vel = (pp.xy / pp.w * 0.5 + 0.5) - dUv;
            float lin = (2.0 * uNear * uFar) / max(1e-4, uFar + uNear - (dMin * 2.0 - 1.0) * (uFar - uNear));
            bool isNear = lin < 0.7; // the gun and hands move with the camera
            if (isNear) vel = vec2(0.0);
            vec2 pUv = vUv + vel;
            vec3 mu = m1 / 9.0, sg = sqrt(max(m2 / 9.0 - mu * mu, 0.0));
            // round 10c: a tighter colour box, so old leaves and roof edges don't linger as a faint second outline
            vec3 hist = clamp(toY(texture2D(tHist, pUv).rgb), max(mn, mu - 1.0 * sg), min(mx, mu + 1.0 * sg));
            float px = length(vel / uInv);
            float a = mix(0.12, 0.45, clamp(px / 12.0, 0.0, 1.0));
            if (isNear) a = max(a, 0.5); // the gun sways and bobs, which the camera's motion doesn't cover: keep little history
            if (uReset > 0.5 || pUv.x < 0.0 || pUv.y < 0.0 || pUv.x > 1.0 || pUv.y > 1.0) a = 1.0;
            gl_FragColor = vec4(unsq(max(toRGB(mix(hist, cur, a)), 0.0)), 1.0);
          }` });
      this.copy = mat({ uniforms: { tIn: { value: null } }, fragmentShader: 'uniform sampler2D tIn; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tIn, vUv).rgb, 1.0); }' });
      // Overhaul 5: dynamic resolution. The 3D view drops in steps of 10% (to 60% at most) when frames run
      // slower than about 50 a second and climbs back when there is room; menus and the HUD stay sharp.
      this.dyn = { on: false, scale: 1, min: 0.6, avg: 16.7, t: 0, lastDown: -1e9, clock: 0, steps: 0, try: null, hold: 0 };
      this.sceneRT = rt(1, 1, true, true, this.hdr); this.brightRT = rt(1, 1, false, false, this.hdr); this.h = []; this.v = [];
      for (let i = 0; i < LEVELS; i++) { this.h.push(rt(1, 1, false, false, this.hdr)); this.v.push(rt(1, 1, false, false, this.hdr)); }
      this.ldrRT = this.hdr ? rt(1, 1) : null;
      this.tone = this.hdr ? mat({ uniforms: { tIn: { value: null }, tBloom: { value: null }, uExp: { value: 1 }, uBloom: { value: 0 }, tEye: { value: null }, uEyeOn: { value: 0 } }, fragmentShader: `uniform sampler2D tIn, tBloom; uniform float uExp, uBloom; varying vec2 vUv;
        ${EYE}
        ${Z.ACES}
        void main(){ vec3 c = max(texture2D(tIn, vUv).rgb, vec3(0.0)) * uExp * eye(); if (uBloom > 0.0) c += texture2D(tBloom, vUv).rgb; gl_FragColor = vec4(pow(aces(c), vec3(1.0 / 2.2)), 1.0); }` }) : null;
      if (this.hdr) {
        this.aoRT = [rt(1, 1, false, false, true), rt(1, 1, false, false, true)]; const V2 = Z.M.Vector2;
        this.ao = mat({ uniforms: { tDepth: { value: null }, uP: { value: new Z.M.Vector4() }, uInv: { value: new V2() }, uNear: { value: 0.1 }, uFar: { value: 650 }, uNoise: { value: 0 }, uRad: { value: 0.9 } }, fragmentShader: AO_FS });
        this.aoBlur = mat({ uniforms: { tIn: { value: null }, uDir: { value: new V2() } }, fragmentShader: AOB_FS });
        this.aoMul = mat({ uniforms: { tIn: { value: null }, tDepth: { value: null }, uInv: { value: new V2() }, uNear: { value: 0.1 }, uFar: { value: 650 }, uStr: { value: 0.8 } }, transparent: true, blending: 4, fragmentShader: AOM_FS });
      }
      this._s = new Z.M.Vector2();
      const s = renderer.getSize(new Z.M.Vector2()); this.setSize(s.x, s.y);
    }
    setSize(w, h) {
      this._cssW = w; this._cssH = h;
      const ds = this.dyn ? this.dyn.scale : 1;
      const pr = this.r.getPixelRatio(), W = Math.max(1, Math.round(w * pr * ds)), H = Math.max(1, Math.round(h * pr * ds));
      this.w = W; this.hgt = H;
      this.sceneRT.setSize(W, H); if (this.ldrRT) this.ldrRT.setSize(W, H);
      if (this.taaRT) { this.taaRT[0].setSize(W, H); this.taaRT[1].setSize(W, H); this._taaReset = true; this.taa.uniforms.uInv.value.set(1 / W, 1 / H); }
      if (this.grade && this.grade.uniforms.uInvSize) this.grade.uniforms.uInvSize.value.set(1 / Math.max(1, W), 1 / Math.max(1, H));
      let bw = Math.round(W / 2), bh = Math.round(H / 2);
      this.brightRT.setSize(bw, bh); if (this.aoRT) { this.aoRT[0].setSize(bw, bh); this.aoRT[1].setSize(bw, bh); }
      for (let i = 0; i < LEVELS; i++) { this.h[i].setSize(bw, bh); this.v[i].setSize(bw, bh); this.blurs[i].uniforms.uInv.value.set(1 / bw, 1 / bh); bw = Math.max(1, Math.round(bw / 2)); bh = Math.max(1, Math.round(bh / 2)); }
    }
    pass(m, target) {
      this.quad.material = m;
      this.r.setRenderTarget(target);
      if (this.r.renderQuad) this.r.renderQuad(this.quad, m, this.cam);
      else this.r.render(this.quadScene, this.cam);
    }
    // one step of the eyes; the picture it looks at is the finished one, before the grade
    adapt() {
      const E = this.eye, U = this.eyeMat.uniforms, to = this.eyeRT[this._eyeI ^= 1], was = this.eyeRT[this._eyeI ^ 1];
      this.lumMat.uniforms.tIn.value = this.ldrRT.texture; this.pass(this.lumMat, this.lumRT);
      U.tLum.value = this.lumRT.texture; U.tWas.value = was.texture; U.uTarget.value = E.target; U.uLo.value = E.lo; U.uHi.value = E.hi; U.uDt.value = Math.min(0.1, E.dt); U.uReset.value = E.reset ? 1 : 0; E.reset = false;
      this.pass(this.eyeMat, to);
    }
    // whether the picture is exposed by the eyes on the card (else by game.js's rule of thumb), and how far they are
    get eyeOn() { return !!(this.autoExp && this.eyeRT); }
    lookWith(U) { U.uEyeOn.value = this.eyeOn && !this.eye.reset ? 1 : 0; U.tEye.value = this.eyeRT ? this.eyeRT[this._eyeI].texture : null; }
    // feed the real time of the last frame (ms); returns true when the resolution changed
    updateDynRes(ms) {
      const d = this.dyn;
      if (!d.on) { if (d.scale !== 1) { d.scale = 1; this.setSize(this._cssW, this._cssH); return true; } return false; }
      if (!(ms > 0) || ms > 250) return false; // ignore pauses and tab switches
      d.avg += (ms - d.avg) * 0.06; d.t += ms; d.clock += ms;
      if (d.t < 1500) return false;
      let next = d.scale; const g = Z.Perf && Z.Perf.gpuMs;
      if (g > 0) { // the card's own time is known: a smaller picture only helps when the card is what holds things up
        if (g > 15.4) { d.lastDown = d.clock; if (d.scale > d.min + 1e-6) next = Math.max(d.min, d.scale - 0.1); }
        else if (d.scale < 1 && g * Math.pow((d.scale + 0.1) / d.scale, 2) < 13.4 && d.clock - d.lastDown > 6000) next = Math.min(1, d.scale + 0.1);
      } else if (d.try && d.clock - d.try.at > 2800) { // it isn't: see whether the last step down bought anything, and take it back if not
        if (d.avg > d.try.avg * 0.96) { next = d.try.from; d.hold = d.clock + 60000; } d.try = null;
      } else if (d.try || d.clock < d.hold) { /* wait and see */ } else
      if (d.avg > 19.6) { d.lastDown = d.clock; if (d.scale > d.min + 1e-6) { next = Math.max(d.min, d.scale - 0.1); d.try = { at: d.clock, avg: d.avg, from: d.scale }; } }
      else if (d.avg < 17.6 && d.scale < 1 && d.clock - d.lastDown > 8000) next = Math.min(1, d.scale + 0.1);
      d.t = 0;
      if (Math.abs(next - d.scale) < 1e-6) return false;
      d.scale = Math.round(next * 10) / 10; d.steps++;
      this.setSize(this._cssW, this._cssH);
      return true;
    }
    render() {
      const r = this.r, auto = r.autoClear, cam = this.camera;
      const taa = this.taaOn && !!cam.projectionMatrix;
      let jx = 0, jy = 0;
      if (taa) {
        // Halton (2, 3) sub-pixel offsets, 8 in a cycle
        const i = (this._jit = (this._jit + 1) & 7) + 1;
        const hal = (n, b) => { let f = 1, x = 0; while (n > 0) { f /= b; x += f * (n % b); n = Math.floor(n / b); } return x; };
        jx = (hal(i, 2) - 0.5) * 2 / this.w; jy = (hal(i, 3) - 0.5) * 2 / this.hgt;
        const pe = cam.projectionMatrix.elements; pe[8] += jx; pe[9] += jy;
      }
      r._noiseFrame = taa ? this._jit : 0;
      r.setRenderTarget(this.sceneRT); r.clear(); r._skylightNow = true; r.render(this.scene, cam); r._skylightNow = false;
      r._sceneCalls = r.info.render.calls; r._sceneCulled = r.info.render.culled;
      const aoU = this.grade.uniforms.uSsaoOn, aoOn = this.hdr && aoU && aoU.value > 0.5 && !!cam.projectionMatrix;
      if (aoU && aoU.value > 0.5) aoU.value = this.hdr ? 2 : 1; // 2: done here, the grade has nothing left to do
      if (aoOn) {
        const A = this.ao.uniforms, e = cam.projectionMatrix.elements, w = this.aoRT[0].width, h = this.aoRT[0].height, depth = this.sceneRT.depthTexture;
        A.tDepth.value = depth; A.uP.value.set(1 / e[0], 1 / e[5], e[8], e[9]); A.uInv.value.set(1 / w, 1 / h); A.uNear.value = cam.near || 0.03; A.uFar.value = cam.far || 650; A.uNoise.value = taa ? this._jit : 0; A.uRad.value = 0.9;
        r.autoClear = true; this.pass(this.ao, this.aoRT[0]);
        const B = this.aoBlur.uniforms; B.tIn.value = this.aoRT[0].texture; B.uDir.value.set(1 / w, 0); this.pass(this.aoBlur, this.aoRT[1]); B.tIn.value = this.aoRT[1].texture; B.uDir.value.set(0, 1 / h); this.pass(this.aoBlur, this.aoRT[0]);
        const M = this.aoMul.uniforms; M.tIn.value = this.aoRT[0].texture; M.tDepth.value = depth; M.uInv.value.set(1 / w, 1 / h); M.uNear.value = A.uNear.value; M.uFar.value = A.uFar.value; r.autoClear = false;
        this.sceneRT._noDepth = true; this.pass(this.aoMul, this.sceneRT); this.sceneRT._noDepth = false;
      }
      if (taa) {
        const pe = cam.projectionMatrix.elements; pe[8] -= jx; pe[9] -= jy;
        this._vpCur.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        this._vpInv.copy(this._vpCur).invert();
        const T = this.taa.uniforms, cur = this.taaRT[this._taaI], prev = this.taaRT[this._taaI ^ 1];
        T.tCur.value = this.sceneRT.texture; T.tHist.value = prev.texture; T.tDepth.value = this.sceneRT.depthTexture;
        T.uReset.value = this._taaReset ? 1 : 0; T.uExp.value = this.hdr ? r.toneMappingExposure : 0; T.uNear.value = cam.near || 0.03; T.uFar.value = cam.far || 650;
        r.autoClear = true; this.pass(this.taa, cur);
        // the blended frame goes back into the scene target (its depth stays for SSAO, SSR and fog)
        this.copy.uniforms.tIn.value = cur.texture; r.autoClear = false; this.pass(this.copy, this.sceneRT);
        this._vpPrev.copy(this._vpCur); this._taaI ^= 1; this._taaReset = false;
      } else this._taaReset = true;
      // camera motion blur: this frame's and last frame's view-projection (without the TAA nudge)
      if (cam.projectionMatrix && this.grade.uniforms.uMbInvVP) {
        const U = this.grade.uniforms, cur = this._mbCur || (this._mbCur = new Z.M.Matrix4());
        cur.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        U.uMbInvVP.value.copy(cur).invert();
        if (!this._mbHave) { U.uMbPrevVP.value.copy(cur); this._mbHave = true; }
        // shutter: half of what the camera moved in 1/60 s, whatever the frame rate
        const fdt = this.frameDt > 0 ? this.frameDt : 1 / 60;
        U.uMbScale.value = this.motionScale != null ? this.motionScale : 0.5 * Math.min(2, Math.max(0.25, (1 / 60) / fdt));
      }
      r.autoClear = false;
      if (this.bloomOn) {
        this.bright.uniforms.tIn.value = this.sceneRT.texture; this.bright.uniforms.uThr.value = this.hdr ? 1.05 : this.threshold; this.bright.uniforms.uKnee.value = this.hdr ? 1.6 : 0.02; this.bright.uniforms.uExp.value = this.hdr ? r.toneMappingExposure : 1; this.lookWith(this.bright.uniforms);
        r.autoClear = true; this.pass(this.bright, this.brightRT);
        let src = this.brightRT;
        for (let i = 0; i < LEVELS; i++) {
          const b = this.blurs[i], U = b.uniforms;
          U.tIn.value = src.texture; U.uDir.value.set(1, 0); this.pass(b, this.h[i]);
          U.tIn.value = this.h[i].texture; U.uDir.value.set(0, 1); this.pass(b, this.v[i]);
          src = this.v[i];
        }
        const C = this.combine.uniforms; C.uStr.value = this.strength;
        for (let i = 0; i < LEVELS; i++) { C['t' + i].value = this.v[i].texture; C.uF.value[i] = FACTORS[i] + (1.2 - 2 * FACTORS[i]) * this.radius; }
        this.pass(this.combine, this.h[0]);
        if (!this.hdr) { r.autoClear = false; this.add.uniforms.tIn.value = this.h[0].texture; this.pass(this.add, this.sceneRT); }
      }
      if (this.hdr) { // light becomes a picture here, once
        const U = this.tone.uniforms; U.tIn.value = this.sceneRT.texture; U.tBloom.value = this.h[0].texture; U.uBloom.value = this.bloomOn ? 1 : 0; U.uExp.value = r.toneMappingExposure; this.lookWith(U); r.autoClear = true; this.pass(this.tone, this.ldrRT);
        if (this.eyeOn) this.adapt();
      }
      this.grade.uniforms.tDiffuse.value = (this.hdr ? this.ldrRT : this.sceneRT).texture;
      if (this.grade.uniforms.uTaaOn) this.grade.uniforms.uTaaOn.value = taa ? 1 : 0;
      if (this.grade.uniforms.tDepth) this.grade.uniforms.tDepth.value = this.sceneRT.depthTexture;
      if (this.grade.uniforms.uNear) this.grade.uniforms.uNear.value = this.camera.near || 0.08;
      if (this.grade.uniforms.uFar) this.grade.uniforms.uFar.value = this.camera.far || 650.0;
      r.autoClear = true; this.pass(this.grade, null);
      if (this._mbCur) this.grade.uniforms.uMbPrevVP.value.copy(this._mbCur);
      r.autoClear = auto;
    }
  }
  Post.GRADE_FS = GRADE_FS;
  Post.EYE = EYE; Z.Post = Post;
})();
