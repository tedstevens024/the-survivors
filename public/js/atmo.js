// The Survivors: physically based sky (overhaul 1).
// One small single-scattering model of the air, used twice with the same numbers:
//   - in JavaScript, to colour the fog, the sun light, the ambient light and the water;
//   - in the sky shader (Z.Atmo.GLSL), for every pixel of the sky dome.
// Rayleigh scattering (air molecules) makes the sky blue and the low sun orange, Mie scattering
// (haze and dust) makes the glow around the sun, and ozone keeps the sky blue at dusk.
// Optical depth uses the Kasten-Young air mass, so there is no ray marching and no lookup texture.
(() => {
  // Scattering per km at sea level, scale heights in km (standard values from the literature)
  const BR = [5.8e-3, 13.5e-3, 33.1e-3], HR = 8.0;
  const BM = 21e-3, HM = 1.2, G = 0.76;
  const BO = [0.65e-3, 1.881e-3, 0.085e-3], OZ = 30.0;
  // Sun brightness in game units, matched so noon sky is as bright as the old hand-tuned sky
  const SUN_E = 20.0, MS = 0.05;
  // Round 7: how much of the haze's forward glow the sky shows. At full strength the glow around the
  // sun stayed brighter than the bloom threshold out to 10-15 degrees and read as a huge, close sun.
  const MIE_SKY = 0.3; // round 8: a smaller bright patch of sky around the sun
  const R = BR.map(b => b * HR), M = BM * HM, O = BO.map(b => b * OZ);

  // air mass along a direction whose sine of elevation is mu (1 straight up, about 36 at the horizon)
  function airmass(mu) {
    mu = Math.max(mu, 0);
    const deg = Math.acos(Math.min(1, mu)) * 57.29578;
    return 1 / (mu + 0.15 * Math.pow(Math.max(93.885 - deg, 0.01), -1.253));
  }
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // light reaching the ground from a sun at elevation sunY (0..1 per channel)
  function sunTransmittance(out, sunY) {
    const m = airmass(sunY);
    for (let i = 0; i < 3; i++) out[i] = Math.exp(-(R[i] + M * 1.1 + O[i]) * m);
    return out;
  }

  // sky radiance seen along unit direction v with the sun along unit direction s
  function sky(out, vx, vy, vz, sx, sy, sz) {
    const mv = airmass(vy), msun = airmass(sy);
    const c = vx * sx + vy * sy + vz * sz;
    const PR = 0.0596831 * (1 + c * c);
    const g2 = G * G;
    const PM = 0.1193662 * (1 - g2) * (1 + c * c) / ((2 + g2) * Math.pow(Math.max(1 + g2 - 2 * G * c, 1e-4), 1.5));
    const shadow = smooth(-0.12, 0.02, sy);
    // light scattered toward a raised view comes from higher air, where the sun's path is shorter
    // (ozone sits high, so it keeps the full path and keeps the dusk sky blue overhead)
    const k = 1 - 0.65 * Math.max(vy, 0);
    for (let i = 0; i < 3; i++) {
      const Ts = Math.exp(-((R[i] + M * 1.1) * k + O[i]) * msun);
      const ins = (R[i] * PR + M * PM * MIE_SKY) / (R[i] + M) * (1 - Math.exp(-(R[i] + M) * mv));
      out[i] = SUN_E * Ts * (ins + R[i] * MS) * shadow;
    }
    return out;
  }

  const GLSL = `
const vec3 ATMO_R = vec3(${R.map(x => x.toFixed(6)).join(', ')});
const float ATMO_M = ${M.toFixed(6)};
const vec3 ATMO_O = vec3(${O.map(x => x.toFixed(6)).join(', ')});
float atmoAirmass(float mu){ mu = max(mu, 0.0); float deg = acos(min(1.0, mu)) * 57.29578;
  return 1.0 / (mu + 0.15 * pow(max(93.885 - deg, 0.01), -1.253)); }
vec3 atmoSunT(float sy){ return exp(-(ATMO_R + ATMO_M * 1.1 + ATMO_O) * atmoAirmass(sy)); }
vec3 atmoSky(vec3 v, vec3 s){
  float c = dot(v, s);
  float PR = 0.0596831 * (1.0 + c * c);
  float g2 = ${(G * G).toFixed(4)};
  float PM = 0.1193662 * (1.0 - g2) * (1.0 + c * c) / ((2.0 + g2) * pow(max(1.0 + g2 - ${(2 * G).toFixed(3)} * c, 1e-4), 1.5));
  vec3 ins = (ATMO_R * PR + ATMO_M * PM * ${MIE_SKY.toFixed(3)}) / (ATMO_R + ATMO_M) * (1.0 - exp(-(ATMO_R + ATMO_M) * atmoAirmass(v.y)));
  float k = 1.0 - 0.65 * max(v.y, 0.0);
  vec3 Ts = exp(-((ATMO_R + ATMO_M * 1.1) * k + ATMO_O) * atmoAirmass(s.y));
  return ${SUN_E.toFixed(1)} * Ts * (ins + ATMO_R * ${MS.toFixed(3)}) * smoothstep(-0.12, 0.02, s.y);
}
`;

  Z.Atmo = { airmass, sky, sunTransmittance, GLSL, SUN_E, MIE_SKY };
})();
