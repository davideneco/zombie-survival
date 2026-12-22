import { RenderPipeline } from 'three/webgpu';
import {
  pass, mrt, output, normalView, metalness, roughness, screenUV, vec2, vec3, float, smoothstep,
  clamp, dot, fract, sin, max, mix,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { CONFIG } from '../config.js';

// Native Three.js 0.188 RenderPipeline for WebGPU/TSL:
// - Real-time Screen-Space Reflections (SSR) of buildings/windows on puddles & Ill river!
// - Ground-Truth Ambient Occlusion (GTAO) from depth + view-space normals
// - Physical HDR Bloom
// - Subtle peripheral chromatic aberration, micro film grain, and optical vignette
export function createWebGPUPostPipeline(renderer, scene, camera, { enableSSR = true, enableGTAO = true } = {}) {
  const pipeline = new RenderPipeline(renderer);
  const scenePass = pass(scene, camera);

  // Use MRT to export view normals + roughness/metalness cleanly for SSR & GTAO
  const mrtTargets = { output };
  if (enableSSR || enableGTAO) {
    mrtTargets.normal = normalView;
  }
  if (enableSSR) {
    mrtTargets.metalrough = vec2(metalness, roughness);
  }
  scenePass.setMRT(mrt(mrtTargets));

  const colorNode = scenePass.getTextureNode('output');
  const depthNode = scenePass.getTextureNode('depth');
  const normalNode = (enableSSR || enableGTAO) ? scenePass.getTextureNode('normal') : null;
  const mrNode = enableSSR ? scenePass.getTextureNode('metalrough') : null;

  let composed = colorNode;

  // GTAO (Ground-Truth Ambient Occlusion) — real contact shadows along walls, curbs, and vehicles
  let aoPass = null;
  if (enableGTAO && normalNode) {
    try {
      aoPass = ao(depthNode, normalNode, camera);
      aoPass.resolutionScale = 0.5;
      aoPass.radius.value = 1.4;
      aoPass.scale.value = 1.15;
      const aoFactor = mix(1.0, aoPass.getTextureNode().r, 0.52);
      composed = vec3(composed.rgb.mul(aoFactor)).toVec4(composed.a);
    } catch (e) {
      console.warn('[WebGPU] GTAO disabled:', e?.message || e);
    }
  }

  // SSR (Screen-Space Reflections) — reflects actual Strasbourg buildings, windows & lights in wet puddles & Ill river!
  let ssrPass = null;
  if (enableSSR && normalNode && mrNode) {
    try {
      ssrPass = ssr(colorNode, depthNode, normalNode, {
        metalnessNode: mrNode.x,
        roughnessNode: mrNode.y,
        reflectNonMetals: true,
        binaryRefine: false,
        camera,
      });
      ssrPass.resolutionScale = 0.5;
      ssrPass.maxDistance.value = 48;
      ssrPass.thickness.value = 0.25;
      ssrPass.quality.value = 0.55;
      const ssrCol = ssrPass.rgb;
      const ssrMask = ssrPass.a.mul(smoothstep(0.55, 0.04, mrNode.y));
      composed = mix(composed.rgb, composed.rgb.add(ssrCol.mul(0.85)), clamp(ssrMask, 0.0, 0.78)).toVec4(composed.a);
    } catch (e) {
      console.warn('[WebGPU] SSR disabled:', e?.message || e);
    }
  }

  // Physical HDR Bloom
  const H = CONFIG.graphics.halo;
  const bloomPass = bloom(colorNode, H.intensity * 0.65, 0.45, H.threshold + 0.15);
  let finalRgb = composed.rgb.add(bloomPass.rgb);

  // Subtle optical vignette (center crosshair stays crisp)
  const centered = screenUV.sub(0.5);
  const r2 = dot(centered, centered);
  const vig = float(1.0).sub(smoothstep(0.18, 0.72, r2).mul(0.18));
  finalRgb = finalRgb.mul(vig);

  // Subtle anti-banding film grain
  const grain = fract(sin(dot(screenUV.mul(1024.0), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).mul(0.010);
  finalRgb = max(finalRgb.add(grain), vec3(0.0));

  pipeline.outputNode = finalRgb.toVec4(1.0);
  return {
    pipeline,
    ssrPass,
    aoPass,
    bloomPass,
    render: () => pipeline.render(),
    dispose: () => {
      try { ssrPass?.dispose?.(); } catch {}
      try { aoPass?.dispose?.(); } catch {}
      try { bloomPass?.dispose?.(); } catch {}
      try { pipeline.dispose?.(); } catch {}
    },
  };
}
