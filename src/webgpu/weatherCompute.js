import {
  MeshBasicNodeMaterial, InstancedMesh, BufferGeometry, Float32BufferAttribute, DoubleSide, AdditiveBlending,
} from 'three/webgpu';
import {
  Fn, uniform, instancedArray, instanceIndex, positionLocal, float, vec3, vec4, fract, floor, sin, dot, vec2,
} from 'three/tsl';

// True WebGPU Compute Shader rain system: simulates COUNT rain streaks completely on the GPU
// with zero per-frame CPU loop! Wraps seamlessly in a volume centered on the player camera.
export function createGPUComputeRain(scene, { count = 12000, area = 64, height = 28 } = {}) {
  const posBuffer = instancedArray(count, 'vec4'); // xyz = offset in box, w = speed multiplier
  const uCam = uniform(vec3(0, 0, 0));
  const uDt = uniform(0.016);
  const uTime = uniform(0);
  const uIntensity = uniform(0.85);
  const halfArea = area * 0.5;

  const h1 = Fn(([n]) => fract(sin(n.mul(127.1).add(311.7)).mul(43758.5453)));

  // One-time GPU initialization compute pass
  const computeInit = Fn(() => {
    const i = instanceIndex.toFloat();
    const x = h1(i.mul(1.13).add(0.1)).mul(area).sub(halfArea);
    const y = h1(i.mul(2.37).add(1.7)).mul(height);
    const z = h1(i.mul(3.71).add(2.9)).mul(area).sub(halfArea);
    const sp = float(0.82).add(h1(i.mul(5.19).add(4.3)).mul(0.56));
    posBuffer.element(instanceIndex).assign(vec4(x, y, z, sp));
  })().compute(count);

  // Per-frame GPU physics compute pass (gravity + slight wind drift + camera-relative wrap)
  const computeUpdate = Fn(() => {
    const p = posBuffer.element(instanceIndex).toVar();
    p.y.subAssign(uDt.mul(22.0).mul(p.w));
    p.x.addAssign(uDt.mul(1.85).mul(p.w));
    p.z.addAssign(uDt.mul(0.65).mul(p.w));

    // Wrap smoothly around camera box so rain never runs out anywhere on Strasbourg
    const dx = p.x.sub(uCam.x);
    const dz = p.z.sub(uCam.z);
    const rx = dx.sub(floor(dx.div(area).add(0.5)).mul(area)).add(uCam.x);
    const rz = dz.sub(floor(dz.div(area).add(0.5)).mul(area)).add(uCam.z);
    const dy = p.y.sub(uCam.y.sub(2.0));
    const ry = dy.sub(floor(dy.div(height)).mul(height)).add(uCam.y.sub(2.0));
    posBuffer.element(instanceIndex).assign(vec4(rx, ry, rz, p.w));
  })().compute(count);

  // Thin vertical camera-aligned streak quad (2 triangles per drop = fast instanced draw)
  const geo = new BufferGeometry();
  const w = 0.011, h = 0.62;
  geo.setAttribute('position', new Float32BufferAttribute([
    -w, 0, 0,  w, 0, 0,  w, h, 0,
    -w, 0, 0,  w, h, 0, -w, h, 0,
  ], 3));

  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    opacity: 0.24,
  });

  const pInst = posBuffer.element(instanceIndex);
  // Slight diagonal tilt matching wind vector (1.85, -22, 0.65)
  const tilt = vec3(positionLocal.y.mul(-0.08), 0.0, positionLocal.y.mul(-0.03));
  mat.positionNode = pInst.xyz.add(positionLocal).add(tilt);
  const fade = positionLocal.y.div(h);
  mat.colorNode = vec3(0.58, 0.72, 0.92).mul(fade.mul(uIntensity));
  mat.opacityNode = fade.mul(0.26).mul(uIntensity);

  const mesh = new InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.name = 'gpu-compute-rain';
  mesh.renderOrder = 20;
  scene.add(mesh);

  let initialized = false;
  return {
    mesh,
    count,
    update(renderer, camPos, dt, skyK = 0) {
      if (!initialized) {
        initialized = true;
        renderer.compute(computeInit);
      }
      uCam.value.copy(camPos);
      uDt.value = Math.min(0.05, Math.max(0.001, dt));
      uTime.value += dt;
      // Rain feels stronger at night/overcast, lighter at crisp midday
      uIntensity.value = 0.95 - 0.55 * skyK;
      renderer.compute(computeUpdate);
    },
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
