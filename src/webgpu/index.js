import { WebGPURenderer } from 'three/webgpu';
import { applyTerrainNode } from './terrainNode.js';
import { createSkyNodeMaterial } from './skyNode.js';
import { createGroundNodeMaterial } from './groundNode.js';
import { createFacadeNodeMaterial } from './facadeNode.js';
import { createFoliageNodeMaterial, createInteriorNodeMaterial, createZombieSkinNodeMaterial } from './miscNodes.js';
import { createGPUComputeRain } from './weatherCompute.js';
import { createWebGPUPostPipeline } from './postPipeline.js';
import { getTerrainTSLData } from '../terrain.js';

// Create and initialize Three.js 0.188 WebGPURenderer (with automatic WebGL2 backend fallback!).
export async function createRenderer(opts = {}) {
  const forceWebGL = typeof location !== 'undefined' && new URLSearchParams(location.search).get('backend') === 'webgl';
  const renderer = new WebGPURenderer({
    antialias: opts.antialias ?? true,
    powerPreference: opts.powerPreference ?? 'high-performance',
    forceWebGL,
  });
  await renderer.init();

  // Compatibility shim for WebGLRenderer helpers used across the existing codebase
  const origCaps = renderer.capabilities || {};
  if (!origCaps.getMaxAnisotropy) {
    renderer.capabilities = {
      ...origCaps,
      isWebGL2: true,
      maxSamples: 4,
      getMaxAnisotropy: () => (renderer.getMaxAnisotropy ? renderer.getMaxAnisotropy() : 8),
    };
  }
  const backendName = renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2 · TSL';
  renderer.userData = { backendName, isWebGPUBackend: !!renderer.backend?.isWebGPUBackend };
  console.log(`[WebGPU] Initialized Three.js 0.188 backend: ${backendName}`);

  // Small unobtrusive corner pill showing active next-gen backend
  const badge = document.createElement('div');
  badge.id = 'webgpu-badge';
  badge.textContent = backendName;
  badge.style.cssText = 'position:fixed;bottom:8px;left:8px;z-index:9999;padding:2px 8px;border-radius:999px;font:600 10px/1.4 ui-monospace,monospace;letter-spacing:.06em;background:rgba(8,14,24,.72);color:#7dd3fc;border:1px solid rgba(125,211,252,.35);pointer-events:none;backdrop-filter:blur(4px);';
  document.body.appendChild(badge);
  if (renderer.onDeviceLost) {
    renderer.onDeviceLost = (info) => {
      console.warn('[WebGPU] Device lost:', info?.message || info);
      badge.textContent = 'WebGPU perdu → ?renderer=webgpu&backend=webgl';
      badge.style.color = '#fbbf24';
      badge.style.borderColor = 'rgba(251,191,36,.45)';
    };
  }
  return renderer;
}

// Walk scene once after world load and swap all legacy GLSL custom materials to native TSL NodeMaterials,
// attach GPU Compute Rain (12,000 streaks), and build the Three.js 0.188 RenderPipeline (SSR + GTAO + HDR Bloom).
export function initWebGPUScene({ renderer, scene, camera, world }) {
  const terrainData = getTerrainTSLData();
  const matCache = new WeakMap();
  const syncers = [];
  const windUniforms = [];
  const groundTimeUniforms = [];
  const zombieUpdaters = [];
  const interiorUpdaters = [];

  let skySync = null;
  const dome = world?.sky?.dome || world?.sky?.mesh;
  if (dome?.material?.uniforms) {
    const { mat, sync } = createSkyNodeMaterial(dome.material.uniforms);
    dome.material = mat;
    skySync = sync;
  }

  const upgradeMaterial = (orig) => {
    if (!orig) return orig;
    if (matCache.has(orig)) return matCache.get(orig);
    let next = orig;

    if (orig.userData?.tslGround) {
      const { api, origin } = orig.userData.tslGround;
      const g = createGroundNodeMaterial(orig, api, origin);
      groundTimeUniforms.push(g.uTime);
      next = g.mat;
    } else if (orig.userData?.tslFacade) {
      next = createFacadeNodeMaterial(orig, orig.userData.tslFacade);
    } else if (orig.userData?.tslFoliage) {
      const f = createFoliageNodeMaterial(orig);
      windUniforms.push(f.uWind);
      next = f.mat;
    } else if (orig.userData?.tslInterior) {
      const im = createInteriorNodeMaterial(orig, orig.userData.tslInterior);
      interiorUpdaters.push(() => { im.uAmb.value = orig.userData.tslInterior.value; });
      next = im.mat;
    } else if (orig.userData?.tslZombie) {
      const zm = createZombieSkinNodeMaterial(orig, orig.userData.tslZombie.bloodTex);
      zombieUpdaters.push(() => {
        zm.uCell.value.copy(orig.userData.uCell.value);
        zm.uBlood.value = orig.userData.uBlood.value || 0;
      });
      next = zm.mat;
    }

    if (terrainData && orig.userData?.terrainPatched && next.isNodeMaterial) {
      applyTerrainNode(next, terrainData.tex, terrainData.vec);
    }

    matCache.set(orig, next);
    return next;
  };

  scene.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(upgradeMaterial);
    } else {
      obj.material = upgradeMaterial(obj.material);
    }
  });

  // GPU Compute rain (runs on real WebGPU compute queues; safely disabled if backend lacks compute)
  let rain = null;
  if (renderer.userData?.isWebGPUBackend && typeof renderer.compute === 'function') {
    try {
      rain = createGPUComputeRain(scene, { count: 12000, area: 64, height: 28 });
    } catch (e) {
      console.warn('[WebGPU] GPU Compute rain disabled:', e?.message || e);
    }
  }

  // Native RenderPipeline: SSR + GTAO + HDR Bloom (enabled cleanly when WebGPU backend is active, lighter Bloom on fallback)
  let post = null;
  try {
    post = createWebGPUPostPipeline(renderer, scene, camera, {
      enableSSR: !!renderer.userData?.isWebGPUBackend,
      enableGTAO: !!renderer.userData?.isWebGPUBackend,
    });
  } catch (e) {
    console.warn('[WebGPU] RenderPipeline fallback to direct render:', e?.message || e);
  }

  let t = 0;
  return {
    backendName: renderer.userData?.backendName || 'WebGPU',
    rain,
    post,
    update(dt, skyK = 0) {
      t += dt;
      if (skySync) skySync();
      for (const u of groundTimeUniforms) u.value = t;
      for (const u of windUniforms) u.value = t;
      for (const fn of interiorUpdaters) fn();
      for (const fn of zombieUpdaters) fn();
      for (const fn of syncers) fn(dt, skyK);
      if (rain) rain.update(renderer, camera.position, dt, skyK);
    },
    render() {
      if (post) post.render();
      else renderer.render(scene, camera);
    },
    dispose() {
      rain?.dispose();
      post?.dispose();
    },
  };
}
