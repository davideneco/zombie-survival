import * as THREE from 'three';
import { CONFIG } from './config.js';

// =====================================================================
//  Dôme du ciel (v0.44.0) : UN maillage, UN shader, un seul appel de rendu.
//   - dégradé haut / milieu / bas (repeint par l'Acte V : summit.js appelle setGradient puis setK) ;
//   - nuages qui dérivent lentement (bruit fractal, pas de texture), éclairés par la lune la nuit, blancs le jour ;
//   - disque lunaire et halo (visibles seulement la nuit : k = 0 ; ils s'effacent avec l'aube).
//  Le dôme suit le joueur (realworld.js : group.position) et n'est pas touché par le brouillard.
// =====================================================================

const VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww; // profondeur maximale : le dôme est dessiné EN DERNIER et seulement là où rien d'autre n'a été dessiné (pas de bruit calculé sous les immeubles)
  }`;

const FRAG = /* glsl */`
  uniform vec3 uTop, uMid, uBot, uCloudNight, uMoonDir;
  uniform float uTime, uMoon, uCloud, uDay, uMoonSize, uRidge, uGlare;
  varying vec3 vDir;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; }
    return s;
  }

  void main() {
    float glare = clamp(uGlare, 0.0, 1.0);
    float spread = 1.0 - glare;
    vec3 d = normalize(vDir);
    float up = max(d.y, 0.0);
    float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5; // 1 au zénith, 0.5 à l'horizon
    vec3 col = v > 0.45 ? mix(uMid, uTop, pow((v - 0.45) / 0.55, 0.85)) : mix(uBot, uMid, v / 0.45);

    // Diffusion atmosphérique de Rayleigh + voile d'horizon réaliste
    float horizonBand = exp(-up * 6.5);
    vec3 sunDir = normalize(vec3(0.58, mix(0.18, 0.48, uDay), -0.64));
    vec3 lightDir = normalize(mix(uMoonDir, sunDir, uDay));
    float ld = max(dot(d, lightDir), 0.0);
    float mie = pow(ld, mix(10.0, 5.0, spread)) * mix(0.22, 0.12, spread) + pow(ld, mix(52.0, 20.0, spread)) * mix(0.36, 0.18, spread);
    vec3 mieCol = mix(vec3(0.10, 0.16, 0.30), vec3(0.95, 0.78, 0.56), uDay);
    col += mieCol * mie * (0.20 + 0.65 * horizonBand) * glare;
    col = mix(col, mix(vec3(0.025, 0.038, 0.072), vec3(0.62, 0.74, 0.88), uDay), horizonBand * 0.30);

    // Nuages volumétriques (2 couches + liseré argenté / sous-face ombrée)
    float dens = 0.0;
    float md = max(dot(d, uMoonDir), 0.0);
    if (uCloud > 0.0 && d.y > 0.0) {
      vec2 cp = d.xz / (d.y + 0.26);
      vec2 drift1 = vec2(uTime * 0.0085, uTime * 0.0038);
      vec2 drift2 = vec2(-uTime * 0.014, uTime * 0.0052) + 7.0;
      float c1 = fbm(cp * 1.45 + drift1);
      float c2 = fbm(cp * 3.4 + drift2);
      float cRaw = c1 * 0.74 + c2 * 0.36;
      dens = smoothstep(0.45, 0.82, cRaw) * smoothstep(0.025, 0.26, d.y) * uCloud;
      // Gradient vers la source lumineuse pour l'auto-ombrage du nuage
      vec2 lStep = normalize(lightDir.xz + vec2(1e-4)) * 0.14;
      float cLit = fbm((cp + lStep) * 1.45 + drift1) * 0.74 + c2 * 0.26;
      float selfLit = clamp((cRaw - cLit) * 3.2 + 0.52, 0.12, 1.0);
      float silver = pow(ld, 6.0) * (1.0 - smoothstep(0.52, 0.86, dens)) * 0.78;
      vec3 nightDark = uCloudNight * 0.45;
      vec3 nightLit = uCloudNight * (0.95 + 1.8 * pow(md, 10.0) * uMoon);
      vec3 dayDark = mix(uMid * 0.74, vec3(0.40, 0.48, 0.58), 0.62);
      vec3 dayLit = mix(vec3(0.84, 0.88, 0.92), vec3(0.95, 0.88, 0.76), horizonBand * 0.40);
      vec3 cc = mix(mix(nightDark, nightLit, selfLit), mix(dayDark, dayLit, selfLit), uDay);
      cc += mieCol * silver * (0.20 + 0.36 * uDay);
      col = mix(col, cc, dens * 0.88);
    }

    // Étoiles fines scintillantes la nuit (strictement masquées par les nuages et l'horizon)
    float nightVis = (1.0 - smoothstep(0.05, 0.38, uDay)) * smoothstep(0.08, 0.30, up) * (1.0 - smoothstep(0.06, 0.38, dens));
    if (nightVis > 0.01) {
      vec2 sp = floor((d.xz / (up + 0.25)) * 220.0);
      float sh = hash(sp);
      if (sh > 0.9965) {
        float tw = 0.65 + 0.35 * sin(uTime * (1.8 + fract(sh * 91.7) * 2.5) + sh * 120.0);
        vec3 starCol = mix(vec3(0.75, 0.84, 1.0), vec3(1.0, 0.92, 0.78), fract(sh * 37.3));
        col += starCol * tw * nightVis * 0.78;
      }
    }

    // Disque solaire doux de jour
    if (uDay > 0.05) {
      float sd = max(dot(d, sunDir), 0.0);
      float sDisc = smoothstep(mix(0.9992, 0.99965, spread), mix(0.9997, 0.99990, spread), sd);
      float sGlow = pow(sd, mix(140.0, 48.0, spread)) * mix(0.55, 0.22, spread) + pow(sd, mix(20.0, 8.0, spread)) * mix(0.14, 0.08, spread);
      col += vec3(1.0, 0.91, 0.74) * (sGlow + sDisc * mix(1.9, 0.8, spread)) * uDay * glare * (1.0 - 0.85 * dens);
    }

    // Lune : disque légèrement tacheté + halo (cachés par les nuages épais)
    if (uMoon > 0.0) {
      float cr = cos(uMoonSize * mix(1.0, 0.72, spread));
      float disc = smoothstep(cr, cr + 0.00035 + spread * 0.00035, md);
      float maria = vnoise(d.xy * 90.0 + d.z * 40.0) * 0.5 + vnoise(d.zy * 210.0) * 0.25;
      vec3 moonCol = vec3(0.96, 0.94, 0.86) * (mix(2.1, 1.0, spread) - mix(0.85, 0.45, spread) * maria) * glare;
      float halo = pow(md, mix(680.0, 240.0, spread)) * mix(0.52, 0.20, spread) + pow(md, mix(60.0, 20.0, spread)) * mix(0.16, 0.07, spread) + pow(md, mix(9.0, 4.0, spread)) * mix(0.045, 0.025, spread);
      col += uMoon * glare * (halo * vec3(0.45, 0.62, 0.96) * (1.0 - 0.65 * dens));
      col = mix(col, moonCol, disc * uMoon * (1.0 - 0.92 * dens));
    }

    // Lueur urbaine sodium rasante la nuit (halo chaud discret de Strasbourg dans la brume)
    if (uDay < 0.75) {
      col += vec3(0.22, 0.12, 0.05) * exp(-up * 12.0) * (1.0 - uDay) * 0.34;
    }

    // the Vosges (the train intro, v0.88.0) : a faint haze on the horizon and two layers of ridge to the west (-x), as dark silhouettes
    if (uRidge > 0.0) {
      float az = atan(d.z, d.x), west = smoothstep(-0.25, 0.75, -d.x);
      col += uRidge * vec3(0.17, 0.20, 0.29) * exp(-max(d.y, 0.0) * 9.0) * step(-0.02, d.y) * (0.45 + 0.55 * west);
      float hA = (0.03 + 0.12 * fbm(vec2(az * 5.0, 3.1)) + 0.015 * vnoise(vec2(az * 31.0, 1.7))) * west, hB = hA * 0.55;
      float mA = smoothstep(hA + 0.002, hA - 0.002, d.y) * step(0.001, hA), mB = smoothstep(hB + 0.002, hB - 0.002, d.y) * step(0.001, hA);
      col = mix(col, vec3(0.022, 0.032, 0.048), uRidge * mA);
      col = mix(col, vec3(0.006, 0.009, 0.014), uRidge * mB);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function makeSkyDome(radius = 300) {
  const C = CONFIG.graphics.sky;
  const el = C.moonElevation, az = C.moonAzimuth;
  const uniforms = {
    uTop: { value: new THREE.Color('#020408') }, uMid: { value: new THREE.Color('#050912') }, uBot: { value: new THREE.Color('#070c16') },
    uCloudNight: { value: new THREE.Color('#161c28') }, uMoonDir: { value: new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize() },
    uTime: { value: 0 }, uMoon: { value: 1 }, uCloud: { value: C.cloudCover }, uDay: { value: 0 }, uMoonSize: { value: C.moonSize }, uRidge: { value: 0 }, uGlare: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), mat);
  mesh.renderOrder = 1000; // après tous les objets opaques (voir le vertex shader : z = w)
  mesh.frustumCulled = false;
  let cloud = C.cloudCover;
  return {
    mesh,
    uniforms,
    setGradient(top, mid, bot) { uniforms.uTop.value.set(top); uniforms.uMid.value.set(mid); uniforms.uBot.value.set(bot); },
    // k : 0 nuit, 0,5 aube, 1 plein jour (summit.js) : la lune s'efface, les nuages passent du bleu nuit au blanc
    setK(k) {
      const s = (x) => x * x * (3 - 2 * x);
      uniforms.uMoon.value = 1 - s(Math.min(1, k / 0.35));
      uniforms.uDay.value = s(Math.min(1, Math.max(0, (k - 0.25) / 0.6)));
    },
    setCloud(v) { cloud = v; uniforms.uCloud.value = v; },
    setRidge(v) { uniforms.uRidge.value = v; }, // the distant ridge to the west (train intro) : 0 off, 1 on
    get cloud() { return cloud; },
    update(dt) { uniforms.uTime.value += dt; },
  };
}
