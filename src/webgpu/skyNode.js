import { BackSide } from 'three/webgpu';
import {
  MeshBasicNodeMaterial,
} from 'three/webgpu';
import {
  Fn, uniform, positionLocal, normalize, max, min, clamp, mix, pow, sin, floor, fract, dot, exp, smoothstep,
  asin, atan, vec2, vec3, float, step, hash, Loop,
} from 'three/tsl';

// TSL port of src/sky.js: Rayleigh/Mie scattering, 2-layer volumetric clouds with self-shadowing,
// cloud-masked twinkling stars, soft sun disc, mottled moon + halo, warm sodium glow, Vosges ridge.
export function createSkyNodeMaterial(srcUniforms) {
  const uTop = uniform(srcUniforms.uTop.value);
  const uMid = uniform(srcUniforms.uMid.value);
  const uBot = uniform(srcUniforms.uBot.value);
  const uCloudNight = uniform(srcUniforms.uCloudNight.value);
  const uMoonDir = uniform(srcUniforms.uMoonDir.value);
  const uTime = uniform(srcUniforms.uTime.value);
  const uMoon = uniform(srcUniforms.uMoon.value);
  const uCloud = uniform(srcUniforms.uCloud.value);
  const uDay = uniform(srcUniforms.uDay.value);
  const uMoonSize = uniform(srcUniforms.uMoonSize.value);
  const uRidge = uniform(srcUniforms.uRidge.value);

  const hash2 = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));

  const vnoise = Fn(([p]) => {
    const i = floor(p);
    const f = fract(p);
    const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
    return mix(
      mix(hash2(i), hash2(i.add(vec2(1.0, 0.0))), u.x),
      mix(hash2(i.add(vec2(0.0, 1.0))), hash2(i.add(vec2(1.0, 1.0))), u.x),
      u.y,
    );
  });

  const fbm = Fn(([pIn]) => {
    const p = pIn.toVar();
    const s = float(0.0).toVar();
    const a = float(0.5).toVar();
    Loop(4, () => {
      s.addAssign(a.mul(vnoise(p)));
      p.assign(p.mul(2.03).add(vec2(17.0, 9.0)));
      a.mulAssign(0.5);
    });
    return s;
  });

  const skyColor = Fn(() => {
    const d = normalize(positionLocal);
    const up = max(d.y, 0.0);
    const v = asin(clamp(d.y, -1.0, 1.0)).div(3.14159265).add(0.5);
    const upper = mix(uMid, uTop, pow(max(v.sub(0.45), 0.0).div(0.55), 0.85));
    const lower = mix(uBot, uMid, clamp(v.div(0.45), 0.0, 1.0));
    const col = mix(lower, upper, step(0.45, v)).toVar();

    // Rayleigh / Mie horizon scatter
    const horizonBand = exp(up.mul(-6.5));
    const sunDir = normalize(vec3(0.58, mix(0.18, 0.48, uDay), -0.64));
    const lightDir = normalize(mix(uMoonDir, sunDir, uDay));
    const ld = max(dot(d, lightDir), 0.0);
    const mie = pow(ld, 10.0).mul(0.22).add(pow(ld, 52.0).mul(0.36));
    const mieCol = mix(vec3(0.10, 0.16, 0.30), vec3(0.95, 0.78, 0.56), uDay);
    col.addAssign(mieCol.mul(mie).mul(float(0.20).add(horizonBand.mul(0.65))));
    col.assign(mix(col, mix(vec3(0.025, 0.038, 0.072), vec3(0.62, 0.74, 0.88), uDay), horizonBand.mul(0.30)));

    // 2-layer volumetric clouds with light-step self-shadowing
    const md = max(dot(d, uMoonDir), 0.0);
    const cp = d.xz.div(d.y.add(0.26));
    const drift1 = vec2(uTime.mul(0.0085), uTime.mul(0.0038));
    const drift2 = vec2(uTime.mul(-0.014), uTime.mul(0.0052)).add(7.0);
    const c1 = fbm(cp.mul(1.45).add(drift1));
    const c2 = fbm(cp.mul(3.4).add(drift2));
    const cRaw = c1.mul(0.74).add(c2.mul(0.36));
    const above = step(0.0, d.y);
    const dens = smoothstep(0.45, 0.82, cRaw).mul(smoothstep(0.025, 0.26, d.y)).mul(uCloud).mul(above);
    const lStep = normalize(lightDir.xz.add(vec2(1e-4, 0.0))).mul(0.14);
    const cLit = fbm(cp.add(lStep).mul(1.45).add(drift1)).mul(0.74).add(c2.mul(0.26));
    const selfLit = clamp(cRaw.sub(cLit).mul(3.2).add(0.52), 0.12, 1.0);
    const silver = pow(ld, 6.0).mul(float(1.0).sub(smoothstep(0.52, 0.86, dens))).mul(0.78);
    const nightDark = uCloudNight.mul(0.45);
    const nightLit = uCloudNight.mul(float(0.95).add(pow(md, 10.0).mul(1.8).mul(uMoon)));
    const dayDark = mix(uMid.mul(0.74), vec3(0.40, 0.48, 0.58), 0.62);
    const dayLit = mix(vec3(0.84, 0.88, 0.92), vec3(0.95, 0.88, 0.76), horizonBand.mul(0.40));
    const cc = mix(mix(nightDark, nightLit, selfLit), mix(dayDark, dayLit, selfLit), uDay)
      .add(mieCol.mul(silver).mul(float(0.20).add(uDay.mul(0.36))));
    col.assign(mix(col, cc, dens.mul(0.88)));

    // Twinkling night stars masked behind clouds
    const nightVis = float(1.0).sub(smoothstep(0.05, 0.38, uDay))
      .mul(smoothstep(0.08, 0.30, up))
      .mul(float(1.0).sub(smoothstep(0.06, 0.38, dens)));
    const sp = floor(d.xz.div(up.add(0.25)).mul(220.0));
    const sh = hash2(sp);
    const isStar = step(0.9965, sh);
    const tw = float(0.65).add(sin(uTime.mul(float(1.8).add(fract(sh.mul(91.7)).mul(2.5))).add(sh.mul(120.0))).mul(0.35));
    const starCol = mix(vec3(0.75, 0.84, 1.0), vec3(1.0, 0.92, 0.78), fract(sh.mul(37.3)));
    col.addAssign(starCol.mul(tw).mul(nightVis).mul(isStar).mul(0.78));

    // Soft daytime sun disc
    const sd = max(dot(d, sunDir), 0.0);
    const sDisc = smoothstep(0.9992, 0.9997, sd);
    const sGlow = pow(sd, 140.0).mul(0.55).add(pow(sd, 20.0).mul(0.14));
    col.addAssign(vec3(1.0, 0.91, 0.74).mul(sGlow.add(sDisc.mul(1.9))).mul(uDay).mul(float(1.0).sub(dens.mul(0.85))));

    // Mottled moon disc + halo
    const cr = max(float(0.0), float(1.0).sub(uMoonSize.mul(uMoonSize).mul(0.5))); // cos approximation for tiny moon disc
    const disc = smoothstep(cr, cr.add(0.00035), md);
    const maria = vnoise(d.xy.mul(90.0).add(d.z.mul(40.0))).mul(0.5).add(vnoise(d.zy.mul(210.0)).mul(0.25));
    const moonCol = vec3(0.96, 0.94, 0.86).mul(float(2.1).sub(maria.mul(0.85)));
    const halo = pow(md, 680.0).mul(0.52).add(pow(md, 60.0).mul(0.16)).add(pow(md, 9.0).mul(0.045));
    col.addAssign(uMoon.mul(halo).mul(vec3(0.45, 0.62, 0.96)).mul(float(1.0).sub(dens.mul(0.65))));
    col.assign(mix(col, moonCol, disc.mul(uMoon).mul(float(1.0).sub(dens.mul(0.92)))));

    // Subtle warm sodium urban horizon glow at night
    col.addAssign(vec3(0.22, 0.12, 0.05).mul(exp(up.mul(-12.0))).mul(float(1.0).sub(uDay)).mul(0.34));

    // Distant Vosges ridge silhouette (train intro)
    const az = atan(d.z, d.x);
    const west = smoothstep(-0.25, 0.75, d.x.negate());
    const hA = float(0.03).add(fbm(vec2(az.mul(5.0), 3.1)).mul(0.12)).mul(west);
    const mA = smoothstep(hA.add(0.002), hA.sub(0.002), d.y).mul(step(0.001, hA));
    col.assign(mix(col, vec3(0.022, 0.032, 0.048), uRidge.mul(mA)));

    return min(col, vec3(4.0));
  });

  const mat = new MeshBasicNodeMaterial({
    side: BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
  });
  mat.colorNode = skyColor();

  // Keep sky uniforms live-synced with src/sky.js API (setGradient / setK / setCloud / update)
  const sync = () => {
    uTop.value.copy(srcUniforms.uTop.value);
    uMid.value.copy(srcUniforms.uMid.value);
    uBot.value.copy(srcUniforms.uBot.value);
    uCloudNight.value.copy(srcUniforms.uCloudNight.value);
    uMoonDir.value.copy(srcUniforms.uMoonDir.value);
    uTime.value = srcUniforms.uTime.value;
    uMoon.value = srcUniforms.uMoon.value;
    uCloud.value = srcUniforms.uCloud.value;
    uDay.value = srcUniforms.uDay.value;
    uMoonSize.value = srcUniforms.uMoonSize.value;
    uRidge.value = srcUniforms.uRidge.value;
  };
  return { mat, sync };
}
