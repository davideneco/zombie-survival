import { MeshStandardNodeMaterial, DoubleSide } from 'three/webgpu';
import {
  uniform, texture, uv, attribute, positionLocal, float, vec2, vec3, sin, clamp, mix, smoothstep,
} from 'three/tsl';
import { CONFIG } from '../config.js';

// TSL port of src/trees.js foliage card material with wind sway + atlas sub-cell selection
export function createFoliageNodeMaterial(origMat) {
  const T = CONFIG.graphics.trees;
  const uWind = uniform(0);
  const aCell = attribute('aCell', 'vec2');
  const mat = new MeshStandardNodeMaterial({
    map: origMat.map,
    alphaTest: 0.46,
    side: DoubleSide,
    roughness: 0.92,
    metalness: 0.0,
  });
  const cardUv = uv().mul(0.5).add(aCell);
  mat.colorNode = texture(origMat.map, cardUv);
  mat.opacityNode = texture(origMat.map, cardUv).a;
  const sway = sin(uWind.mul(1.7).add(positionLocal.x.mul(0.45)).add(positionLocal.z.mul(0.37)))
    .mul(T.sway)
    .mul(float(0.4).add(clamp(positionLocal.y.mul(0.18), 0.0, 1.0).mul(0.6)));
  mat.positionNode = positionLocal.add(vec3(sway, 0.0, sway.mul(0.7)));
  return { mat, uWind };
}

// TSL port of src/interiors.js ambient dimming material
export function createInteriorNodeMaterial(origMat, ambUniform) {
  const uAmb = uniform(ambUniform?.value ?? 1.0);
  const mat = new MeshStandardNodeMaterial({
    color: origMat.color.clone(),
    vertexColors: origMat.vertexColors,
    roughness: origMat.roughness,
    metalness: origMat.metalness,
    map: origMat.map || null,
    polygonOffset: origMat.polygonOffset,
    polygonOffsetFactor: origMat.polygonOffsetFactor,
    polygonOffsetUnits: origMat.polygonOffsetUnits,
  });
  if (origMat.map) {
    mat.colorNode = texture(origMat.map, uv()).rgb.mul(uAmb.mul(0.55).add(0.45));
  }
  return { mat, uAmb };
}

// TSL port of src/zombieSkin.js atlas cell + procedural blood mask
export function createZombieSkinNodeMaterial(origMat, bloodTex) {
  const uCell = uniform(origMat.userData.uCell.value.clone());
  const uBlood = uniform(origMat.userData.uBlood.value || 0);
  const uBSeed = uniform(origMat.userData.uBSeed.value.clone());
  const mat = new MeshStandardNodeMaterial({
    map: origMat.map,
    roughness: 0.85,
    metalness: 0.0,
  });
  const baseUv = uv();
  const atlasUv = baseUv.mul(uCell.zw).add(uCell.xy);
  const skinCol = texture(origMat.map, atlasUv).rgb;
  const bm = texture(bloodTex, baseUv.mul(vec2(1.6, 1.3)).add(uBSeed)).r;
  const th = float(0.97).sub(uBlood.mul(0.52));
  const bl = smoothstep(th, th.add(0.09), bm).mul(smoothstep(0.001, 0.02, uBlood));
  mat.colorNode = mix(skinCol, vec3(0.17, 0.008, 0.01).mul(float(0.65).add(bm.mul(0.7))), bl.mul(0.94));
  mat.roughnessNode = mix(0.85, 0.40, bl);
  return { mat, uCell, uBlood };
}
