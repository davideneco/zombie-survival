import { float, max, abs, clamp, positionLocal, modelWorldMatrix, texture, uniform, vec4, vec3 } from 'three/tsl';

// TSL vertex displacement replacing terrain.js THREE.Material.prototype.onBeforeCompile in WebGPU mode
export function applyTerrainNode(nodeMat, terrainTex, terrainVec) {
  if (!nodeMat || !terrainTex || !terrainVec || nodeMat.userData.tslTerrain) return nodeMat;
  nodeMat.userData.tslTerrain = true;
  const uTerrain = uniform(terrainVec);
  const basePos = nodeMat.positionNode || positionLocal;
  const wPos = modelWorldMatrix.mul(vec4(basePos, 1.0));
  const tUv = wPos.xz.add(uTerrain.xy).div(uTerrain.zw);
  const rawOff = texture(terrainTex, tUv).r;
  const edgeX = abs(wPos.x).sub(uTerrain.x);
  const edgeZ = abs(wPos.z).sub(uTerrain.y);
  const fade = float(1.0).sub(clamp(max(max(edgeX, edgeZ), float(0.0)).div(20.0), 0.0, 1.0));
  nodeMat.positionNode = basePos.add(vec3(0.0, rawOff.mul(fade), 0.0));
  return nodeMat;
}
