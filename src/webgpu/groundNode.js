import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  Fn, uniform, texture, uv, positionWorld, float, vec2, vec3, vec4, dot, clamp, mix, smoothstep,
  floor, fract, sin, cos, length, exp, pow, step, normalize, normalMap,
} from 'three/tsl';
import { CONFIG } from '../config.js';

// TSL port of src/ground.js: scanned Poly Haven cobblestone PBR + SDF wall/gutter contact AO +
// moss + oil stains + animated concentric rain ripples + mirror Fresnel puddles (ready for SSR!).
export function createGroundNodeMaterial(origMat, groundApi, originVec) {
  const G = CONFIG.graphics.ground;
  const boundsW = groundApi.sdf.nx * G.cell;
  const boundsH = groundApi.sdf.nz * G.cell;
  const uTime = uniform(0);
  const uOrigin = uniform(originVec);
  const uSize = uniform(vec2(boundsW, boundsH));
  const uApronW = uniform(G.apron + G.kerb + G.gutter);
  const uPuddle = uniform(vec4(G.puddle.from, G.puddle.to, G.puddle.reflect, G.puddle.darken));

  const tSdf = groundApi.sdf.tex;
  const tNoise = groundApi.noise;

  const h21 = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));

  // Animated concentric rain ripples on wet puddles
  const rainRipple = Fn(([wp, t]) => {
    const cell = floor(wp.mul(0.9));
    const local = fract(wp.mul(0.9)).sub(0.5);
    const h = h21(cell);
    const phase = fract(t.mul(float(0.45).add(h.mul(0.35))).add(h.mul(7.3)));
    const center = vec2(h21(cell.add(1.7)), h21(cell.add(5.3))).sub(0.5).mul(0.52);
    const dv = local.sub(center);
    const d = length(dv).add(1e-4);
    const ring = sin(d.sub(phase.mul(0.42)).mul(58.0))
      .mul(exp(d.sub(phase.mul(0.42)).abs().mul(-16.0)))
      .mul(float(1.0).sub(phase))
      .mul(step(d, 0.46));
    return dv.div(d).mul(ring).mul(0.085);
  });

  const sampleGround = () => {
    const gp = positionWorld.xz;
    const suv = gp.sub(uOrigin).div(uSize);
    const gSd = texture(tSdf, clamp(suv, vec2(0.001), vec2(0.999))).r.mul(36.0).sub(10.0);
    const nL = texture(tNoise, gp.div(90.0)).r;
    const nM = texture(tNoise, gp.div(23.0).add(0.37)).g;
    const nF = texture(tNoise, gp.div(5.5).add(0.61)).b;
    const nG = texture(tNoise, gp.div(1.3)).a;
    const pn = nL.mul(0.45).add(nM.mul(0.40)).add(nF.mul(0.15));
    const openG = smoothstep(uApronW.sub(0.1), uApronW.add(0.5), gSd);
    const gPud = smoothstep(uPuddle.x, uPuddle.y, pn.add(nG.sub(0.5).mul(0.04))).mul(openG);
    const gWet = smoothstep(uPuddle.x.sub(0.14), uPuddle.y, pn).mul(openG);
    const wallAo = mix(0.38, 1.0, smoothstep(0.0, 2.8, gSd.max(0.0)));
    const gutterAo = float(1.0).sub(exp(gSd.sub(uApronW).mul(1.8).pow(2.0).negate()).mul(0.28));
    const nearWall = float(1.0).sub(smoothstep(0.4, 4.2, gSd));
    const moss = smoothstep(0.58, 0.78, nM.mul(0.6).add(nF.mul(0.4))).mul(nearWall).mul(step(0.0, gSd));
    const stain = smoothstep(0.68, 0.88, nF.mul(0.65).add(nG.mul(0.35))).mul(smoothstep(0.34, 0.6, nM));
    return { gSd, nL, nM, gPud, gWet, wallAo, gutterAo, moss, stain };
  };

  const mat = new MeshStandardNodeMaterial({
    color: origMat.color.clone(),
    map: origMat.map,
    roughnessMap: origMat.roughnessMap,
    metalness: 0.0,
    roughness: 1.0,
  });

  const g = sampleGround();
  const baseTex = texture(origMat.map, uv());
  const l2 = dot(texture(origMat.map, uv().mul(0.31).add(vec2(0.17, 0.43))).rgb, vec3(0.333));
  const cobbleLum = dot(baseTex.rgb, vec3(0.299, 0.587, 0.114));

  const albedo = baseTex.rgb
    .mul(vec3(origMat.color.r, origMat.color.g, origMat.color.b))
    .mul(float(0.80).add(clamp(l2.mul(1.6), 0.0, 1.0).mul(0.38)))
    .mul(vec3(float(0.80).add(g.nL.mul(0.42))))
    .mul(mix(vec3(0.94, 0.99, 1.07), vec3(1.08, 1.0, 0.91), smoothstep(0.28, 0.72, g.nM)))
    .mul(g.wallAo)
    .mul(g.gutterAo);
  const mossed = mix(albedo, albedo.mul(vec3(0.56, 0.78, 0.40)).add(vec3(0.008, 0.018, 0.0)), g.moss.mul(0.75));
  const stained = mossed.mul(float(1.0).sub(g.stain.mul(0.54)));
  const wetTint = pow(stained.max(vec3(0.001)), vec3(1.16)).mul(float(1.0).sub(g.gWet.mul(0.34)));
  const finalCol = mix(mix(stained, wetTint, g.gWet), wetTint.mul(uPuddle.w), g.gPud);
  mat.colorNode = finalCol;

  // Preserve real scanned Poly Haven roughnessMap + smooth glossy mirror puddles for SSR!
  const rTex = texture(origMat.roughnessMap, uv()).g;
  const crown = smoothstep(0.18, 0.48, cobbleLum);
  const baseR = clamp(rTex.mul(mix(1.08, 0.72, crown)), 0.18, 0.98);
  const wetR = mix(baseR, baseR.mul(0.40), g.gWet);
  mat.roughnessNode = mix(wetR, 0.025, g.gPud);
  // Subtle dielectric-to-mirror boost on puddles so SSR catches sharp building/window reflections
  mat.metalnessNode = g.gPud.mul(0.42).add(g.gWet.mul(0.08));

  // World-space animated rain ripples inside puddles via proper TSL tangent-to-view normalMap()
  const rip = rainRipple(positionWorld.xz, uTime)
    .add(rainRipple(positionWorld.xz.mul(1.63).add(4.1), uTime.add(1.37)).mul(0.7))
    .mul(g.gPud);
  const baseN = texture(origMat.normalMap, uv()).xyz.mul(2.0).sub(1.0);
  const flatN = normalize(vec3(
    rip.x.add(sin(positionWorld.x.mul(4.5).add(uTime.mul(0.7))).mul(0.010)),
    rip.y.add(cos(positionWorld.z.mul(4.5).sub(uTime.mul(0.6))).mul(0.010)),
    1.0,
  ));
  mat.normalNode = normalMap(normalize(mix(baseN, flatN, g.gPud.mul(0.95))).mul(0.5).add(0.5));

  return { mat, uTime, uOrigin };
}
