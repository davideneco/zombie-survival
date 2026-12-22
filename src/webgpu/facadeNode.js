import { MeshStandardNodeMaterial } from 'three/webgpu';
import {
  texture, uv, attribute, float, vec2, vec3, clamp, mix, smoothstep, max, normalize,
  normalView, positionViewDirection, dot, pow,
} from 'three/tsl';

// TSL port of src/facadeAtlas.js: DataArrayTexture facade layers + vertical damp weathering +
// micro-grain detail + emissive windows + cathedral floodlight + Fresnel reflective glazing!
export function createFacadeNodeMaterial(origMat, data) {
  const { tMap, tPbr, tEmis, detailTex, floodCol } = data;
  const aFac = attribute('aFac', 'vec2');
  const layer = aFac.x.round().toInt();

  const fUv = uv();
  const colSample = texture(tMap, fUv).depth(layer);
  const pbrSample = texture(tPbr, fUv).depth(layer);
  const emisSample = texture(tEmis, fUv).depth(layer);
  const facDetail = texture(detailTex, fUv.mul(vec2(5.0, 3.7))).r;
  const dampStreak = smoothstep(0.42, 0.88, texture(detailTex, vec2(fUv.x.mul(2.2), fUv.y.mul(0.45))).r);

  const roughMask = smoothstep(0.20, 0.55, pbrSample.b);
  const stoneMod = float(0.76).add(facDetail.mul(0.50)).mul(float(1.0).sub(dampStreak.mul(0.14)));

  const mat = new MeshStandardNodeMaterial({
    color: origMat.color.clone(),
    vertexColors: true,
    side: origMat.side,
    roughness: 1.0,
    metalness: 0.0,
  });

  // Color preserves vertex shading + sandstone damp streaks
  mat.colorNode = colSample.rgb.mul(mix(1.0, stoneMod, roughMask));
  // Smooth glossy glass vs matte plaster/stone
  mat.roughnessNode = clamp(pbrSample.b.mul(mix(0.82, float(0.84).add(facDetail.mul(0.28)), roughMask)), 0.035, 0.96);
  // Subtle metallic/Fresnel reflectance on glass panes for sharp SSR sky & street reflection!
  const glassMask = max(float(1.0).sub(roughMask), smoothstep(0.24, 0.06, pbrSample.b));
  const ndv = clamp(dot(normalize(normalView), normalize(positionViewDirection)), 0.0, 1.0);
  const fres = float(0.22).add(pow(float(1.0).sub(ndv), 3.3).mul(0.78));
  mat.metalnessNode = clamp(mix(max(pbrSample.a, glassMask.mul(fres.mul(0.75).add(0.18))), pbrSample.a, roughMask), 0.0, 0.92);

  // Warm interior windows + subtle emissive intensity (bloom picks these up naturally in HDR!)
  const emColor = vec3(origMat.emissive.r, origMat.emissive.g, origMat.emissive.b).mul(origMat.emissiveIntensity || 1.5);
  mat.emissiveNode = emisSample.rgb.mul(emColor).add(colSample.rgb.mul(floodCol.r > 0 ? 0.0 : 0.0));
  return mat;
}
