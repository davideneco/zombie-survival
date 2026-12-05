import * as THREE from 'three';
import { gpuOnly } from '../gpuOnly.js';

// =====================================================================
//  Citadelle de Besançon — Procedural Vauban PBR masonry, grooved
//  stair treads, wet basement flagstones, artillery metals, foliage,
//  bloom-ready tactical neon materials & static GPU-only mesh batcher.
// =====================================================================

function sobelNormalFromHeight(hArr, N, strength = 2.6) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(N, N);
  const at = (x, y) => hArr[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1))
               - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1))
               - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      const nx = -gx * strength, ny = -gy * strength, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const i = (y * N + x) * 4;
      img.data[i] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function hash2(x, y) {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// Procedural Jura/Vauban running-bond ashlar masonry (albedo + Sobel normal + roughness)
function buildAshlarPBR(renderer, { baseRGB, mortarRGB, rows = 8, cols = 4, damp = 0, roughBase = 0.86 }) {
  const N = 512;
  const diffCv = document.createElement('canvas');
  const roughCv = document.createElement('canvas');
  diffCv.width = diffCv.height = roughCv.width = roughCv.height = N;
  const dCtx = diffCv.getContext('2d');
  const rCtx = roughCv.getContext('2d');
  const dImg = dCtx.createImageData(N, N);
  const rImg = rCtx.createImageData(N, N);
  const hArr = new Float32Array(N * N);

  const rowH = N / rows;
  const colW = N / cols;
  const mortarPx = 3.5;

  for (let y = 0; y < N; y++) {
    const r = Math.floor(y / rowH);
    const fy = y - r * rowH;
    const xOff = (r % 2) * (colW * 0.5);
    for (let x = 0; x < N; x++) {
      const sx = (x + xOff) % N;
      const c = Math.floor(sx / colW);
      const fx = sx - c * colW;

      const edgeDist = Math.min(fx, colW - fx, fy, rowH - fy);
      const isMortar = edgeDist < mortarPx;
      const bevel = Math.min(1, Math.max(0, (edgeDist - mortarPx) / 7));

      const blockRnd = hash2(c + r * 13.3, r * 7.7);
      const grain = (hash2(x * 0.45, y * 0.45) - 0.5) * 0.14
                  + (hash2(x * 0.12, y * 0.12) - 0.5) * 0.1;
      const dampBand = damp > 0 ? Math.max(0, Math.sin((x / N) * Math.PI * 4 + blockRnd * 4) * 0.5 + 0.5) * damp : 0;

      const idx = y * N + x;
      const h = isMortar ? 0.15 : (0.55 + bevel * 0.35 + grain * 0.35 + (blockRnd - 0.5) * 0.1);
      hArr[idx] = Math.max(0, Math.min(1, h));

      let cr, cg, cb, rough;
      if (isMortar) {
        cr = mortarRGB[0]; cg = mortarRGB[1]; cb = mortarRGB[2];
        rough = 0.96;
      } else {
        const shade = (0.86 + blockRnd * 0.24 + grain) * (0.88 + 0.12 * bevel) * (1 - dampBand * 0.28);
        cr = Math.min(255, Math.max(0, baseRGB[0] * shade));
        cg = Math.min(255, Math.max(0, baseRGB[1] * shade));
        cb = Math.min(255, Math.max(0, baseRGB[2] * shade));
        rough = Math.max(0.28, Math.min(0.98, roughBase - dampBand * 0.38 + grain * 0.25));
      }

      const p = idx * 4;
      dImg.data[p] = cr; dImg.data[p + 1] = cg; dImg.data[p + 2] = cb; dImg.data[p + 3] = 255;
      const rv = Math.round(rough * 255);
      rImg.data[p] = rv; rImg.data[p + 1] = rv; rImg.data[p + 2] = rv; rImg.data[p + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(diffCv);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughCv);
  const normalMap = sobelNormalFromHeight(hArr, N, 2.8);
  const aniso = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  for (const t of [map, roughnessMap, normalMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
  }
  return { map, normalMap, roughnessMap };
}

// Non-slip grooved pale stone stair tread texture (high visibility + sharp step grooves)
function buildStairTreadPBR(renderer) {
  const N = 256;
  const diffCv = document.createElement('canvas');
  diffCv.width = diffCv.height = N;
  const dCtx = diffCv.getContext('2d');
  const dImg = dCtx.createImageData(N, N);
  const hArr = new Float32Array(N * N);

  for (let y = 0; y < N; y++) {
    // Horizontal anti-slip chisel grooves + worn center tread sheen
    const groove = (y % 24) < 5 ? -0.22 : 0;
    const edgeWear = Math.sin((y / N) * Math.PI);
    for (let x = 0; x < N; x++) {
      const grain = (hash2(x * 0.4, y * 0.4) - 0.5) * 0.1;
      const joint = (x % 128) < 3 ? -0.35 : 0;
      const h = Math.max(0, Math.min(1, 0.72 + groove + joint + grain * 0.5));
      hArr[y * N + x] = h;
      const lum = (0.88 + edgeWear * 0.1 + groove * 0.55 + joint * 0.65 + grain);
      const p = (y * N + x) * 4;
      dImg.data[p] = Math.min(255, Math.max(0, Math.round(205 * lum)));
      dImg.data[p + 1] = Math.min(255, Math.max(0, Math.round(192 * lum)));
      dImg.data[p + 2] = Math.min(255, Math.max(0, Math.round(166 * lum)));
      dImg.data[p + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  const map = new THREE.CanvasTexture(diffCv);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = sobelNormalFromHeight(hArr, N, 3.2);
  const aniso = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  for (const t of [map, normalMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
  }
  return { map, normalMap };
}

// Wet stone flagstones for basements — specular puddles reflect neon strips cleanly
function buildFlagstonePBR(renderer) {
  const N = 512;
  const diffCv = document.createElement('canvas');
  const roughCv = document.createElement('canvas');
  diffCv.width = diffCv.height = roughCv.width = roughCv.height = N;
  const dCtx = diffCv.getContext('2d');
  const rCtx = roughCv.getContext('2d');
  const dImg = dCtx.createImageData(N, N);
  const rImg = rCtx.createImageData(N, N);
  const hArr = new Float32Array(N * N);

  const cells = 4;
  const step = N / cells;
  for (let y = 0; y < N; y++) {
    const cy = Math.floor(y / step);
    const fy = y - cy * step;
    for (let x = 0; x < N; x++) {
      const cx = Math.floor(x / step);
      const fx = x - cx * step;
      const edge = Math.min(fx, step - fx, fy, step - fy);
      const seam = edge < 4;
      const bev = Math.min(1, Math.max(0, (edge - 4) / 8));
      const tileRnd = hash2(cx * 11.3, cy * 19.7);
      const grain = (hash2(x * 0.35, y * 0.35) - 0.5) * 0.14;
      const puddleWave = Math.sin((x / N) * Math.PI * 2) * Math.cos((y / N) * Math.PI * 2)
                       + 0.45 * Math.sin(((x + y) / N) * Math.PI * 4);
      const puddle = Math.max(0, Math.min(1, (puddleWave - 0.35) * 1.4));

      const idx = y * N + x;
      hArr[idx] = seam ? 0.12 : (0.65 + bev * 0.25 + grain * 0.2) * (1 - puddle * 0.2);

      const shade = (seam ? 0.42 : (0.76 + tileRnd * 0.22 + grain)) * (1 - puddle * 0.24);
      const p = idx * 4;
      dImg.data[p] = Math.round(78 * shade);
      dImg.data[p + 1] = Math.round(80 * shade);
      dImg.data[p + 2] = Math.round(88 * shade);
      dImg.data[p + 3] = 255;

      const rough = seam ? 0.94 : Math.max(0.14, 0.78 - puddle * 0.62 + grain * 0.18);
      const rv = Math.round(rough * 255);
      rImg.data[p] = rv; rImg.data[p + 1] = rv; rImg.data[p + 2] = rv; rImg.data[p + 3] = 255;
    }
  }
  dCtx.putImageData(dImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(diffCv);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(roughCv);
  const normalMap = sobelNormalFromHeight(hArr, N, 2.2);
  const aniso = Math.min(4, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  for (const t of [map, roughnessMap, normalMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
  }
  return { map, normalMap, roughnessMap };
}

function buildHedgeTex() {
  const N = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#254223';
  ctx.fillRect(0, 0, N, N);
  for (let i = 0; i < 600; i++) {
    const x = hash2(i, 1.3) * N, y = hash2(i, 9.7) * N, r = 2 + hash2(i, 4.1) * 4;
    ctx.fillStyle = i % 3 === 0 ? '#325a2f' : i % 3 === 1 ? '#1a3118' : '#2b4f28';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createCitadelleMaterials(renderer) {
  const vaubanPBR = buildAshlarPBR(renderer, {
    baseRGB: [188, 174, 148],
    mortarRGB: [98, 91, 78],
    rows: 8,
    cols: 4,
    damp: 0.12,
    roughBase: 0.88,
  });
  const bunkerPBR = buildAshlarPBR(renderer, {
    baseRGB: [118, 114, 108],
    mortarRGB: [52, 50, 48],
    rows: 6,
    cols: 4,
    damp: 0.55,
    roughBase: 0.82,
  });
  const flagPBR = buildFlagstonePBR(renderer);
  const treadPBR = buildStairTreadPBR(renderer);

  const rampart = new THREE.MeshStandardMaterial({
    map: vaubanPBR.map,
    normalMap: vaubanPBR.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: vaubanPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
  });
  const coping = new THREE.MeshStandardMaterial({
    map: vaubanPBR.map,
    normalMap: vaubanPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0xd6cab4,
    roughness: 0.84,
    metalness: 0.06,
  });
  const stairTread = new THREE.MeshStandardMaterial({
    map: treadPBR.map,
    normalMap: treadPBR.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughness: 0.72,
    metalness: 0.06,
  });
  const stairRiser = new THREE.MeshStandardMaterial({
    color: 0x35373c,
    roughness: 0.88,
    metalness: 0.15,
  });
  const basementWall = new THREE.MeshStandardMaterial({
    map: bunkerPBR.map,
    normalMap: bunkerPBR.normalMap,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: bunkerPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
  });
  const basementVault = new THREE.MeshStandardMaterial({
    map: bunkerPBR.map,
    normalMap: bunkerPBR.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    color: 0x8a8784,
    roughness: 0.88,
    metalness: 0.05,
  });
  const basementFloor = new THREE.MeshStandardMaterial({
    map: flagPBR.map,
    normalMap: flagPBR.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: flagPBR.roughnessMap,
    roughness: 1.0,
    metalness: 0.14,
  });
  const iron = new THREE.MeshStandardMaterial({
    color: 0x242830,
    roughness: 0.42,
    metalness: 0.86,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: 0x6f613b,
    roughness: 0.34,
    metalness: 0.82,
  });
  const wood = new THREE.MeshStandardMaterial({
    color: 0x5c3e26,
    roughness: 0.84,
    metalness: 0.04,
  });
  const oakDark = new THREE.MeshStandardMaterial({
    color: 0x3f2918,
    roughness: 0.78,
    metalness: 0.05,
  });
  const sandbag = new THREE.MeshStandardMaterial({
    color: 0x9c8e72,
    roughness: 0.95,
    metalness: 0.02,
  });
  const hedge = new THREE.MeshStandardMaterial({
    map: buildHedgeTex(),
    roughness: 0.94,
    metalness: 0.02,
  });
  const slate = new THREE.MeshStandardMaterial({
    color: 0x2b313b,
    roughness: 0.76,
    metalness: 0.18,
  });
  const canvasTarp = new THREE.MeshStandardMaterial({
    color: 0x454e3c,
    roughness: 0.9,
    metalness: 0.04,
  });
  const bannerRed = new THREE.MeshStandardMaterial({
    color: 0x992222,
    roughness: 0.82,
    metalness: 0.05,
  });
  const bannerBlue = new THREE.MeshStandardMaterial({
    color: 0x1e3f78,
    roughness: 0.82,
    metalness: 0.05,
  });
  const drumRed = new THREE.MeshStandardMaterial({
    color: 0x8d2b24,
    roughness: 0.56,
    metalness: 0.45,
  });

  // Bloom-ready neon emissive materials (standard PBR, zero extra custom shader programs)
  const neonCyan = new THREE.MeshStandardMaterial({
    color: 0x90f5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 2.5,
    roughness: 0.2,
    metalness: 0.1,
  });
  const neonViolet = new THREE.MeshStandardMaterial({
    color: 0xe6b8ff,
    emissive: 0xb84dff,
    emissiveIntensity: 2.7,
    roughness: 0.2,
    metalness: 0.1,
  });
  const neonAmber = new THREE.MeshStandardMaterial({
    color: 0xffe0a3,
    emissive: 0xff9f2e,
    emissiveIntensity: 2.4,
    roughness: 0.22,
    metalness: 0.1,
  });
  const neonEmerald = new THREE.MeshStandardMaterial({
    color: 0xa6ffd0,
    emissive: 0x22ff88,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });

  return {
    rampart,
    coping,
    stairTread,
    stairRiser,
    basementWall,
    basementVault,
    basementFloor,
    iron,
    bronze,
    wood,
    oakDark,
    sandbag,
    hedge,
    slate,
    canvasTarp,
    bannerRed,
    bannerBlue,
    drumRed,
    neonCyan,
    neonViolet,
    neonAmber,
    neonEmerald,
    pulseMaterials: [
      { mat: neonViolet, base: 2.6, amp: 0.75, hz: 1.8 },
      { mat: neonCyan, base: 2.35, amp: 0.35, hz: 1.1 },
    ],
  };
}

// High-contrast glowing neon signage canvas (color + matching emissiveMap)
export function makeNeonSignMaterial(price, label, { accent = '#ffd24a', subtitle = 'SECTEUR VERROUILLÉ' } = {}) {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 192;
  const x = cv.getContext('2d');

  x.fillStyle = '#070a10';
  x.fillRect(0, 0, 512, 192);
  x.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 192; y += 8) x.fillRect(0, y, 512, 2);

  x.save();
  x.shadowColor = accent;
  x.shadowBlur = 18;
  x.strokeStyle = accent;
  x.lineWidth = 6;
  x.strokeRect(8, 8, 496, 176);
  x.lineWidth = 10;
  for (const [cx, cy, dx, dy] of [[12, 12, 28, 28], [500, 12, -28, 28], [12, 180, 28, -28], [500, 180, -28, -28]]) {
    x.beginPath();
    x.moveTo(cx + dx, cy);
    x.lineTo(cx, cy);
    x.lineTo(cx, cy + dy);
    x.stroke();
  }
  x.restore();

  x.textAlign = 'center';
  x.fillStyle = accent;
  x.font = 'bold 18px "Courier New", monospace';
  x.fillText(subtitle, 256, 38);

  x.save();
  x.shadowColor = accent;
  x.shadowBlur = 12;
  x.fillStyle = '#ffffff';
  x.font = 'bold 31px Arial, sans-serif';
  x.fillText(label, 256, 86);
  x.restore();

  x.save();
  x.shadowColor = accent;
  x.shadowBlur = 20;
  x.fillStyle = accent;
  x.font = 'bold 54px Impact, Arial, sans-serif';
  x.fillText(`${price} PTS`, 256, 156);
  x.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 1.45,
    roughness: 0.35,
    metalness: 0.15,
  });
}

// High-contrast French wayfinding & heritage monument plaque material (no PTS suffix)
export function makeWayfinderSignMaterial(title, subtitle = '', accent = '#00e5ff') {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 160;
  const x = cv.getContext('2d');

  x.fillStyle = '#0b0f17';
  x.fillRect(0, 0, 512, 160);
  x.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 160; y += 8) x.fillRect(0, y, 512, 2);

  x.save();
  x.shadowColor = accent;
  x.shadowBlur = 14;
  x.strokeStyle = accent;
  x.lineWidth = 5;
  x.strokeRect(8, 8, 496, 144);
  x.restore();

  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.save();
  x.shadowColor = accent;
  x.shadowBlur = 14;
  x.fillStyle = '#ffffff';
  x.font = 'bold 42px Arial, sans-serif';
  x.fillText(title, 256, subtitle ? 64 : 80, 472);
  x.restore();

  if (subtitle) {
    x.fillStyle = accent;
    x.font = 'bold 21px Arial, sans-serif';
    x.fillText(subtitle, 256, 118, 472);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 1.25,
    roughness: 0.38,
    metalness: 0.15,
  });
}

// Static geometry batcher: merges boxes, cylinders & cones per material with world-scaled UVs
export function createStaticBatcher() {
  const buckets = new Map();
  const getBucket = (mat) => {
    let b = buckets.get(mat);
    if (!b) {
      b = { pos: [], nor: [], uv: [], idx: [] };
      buckets.set(mat, b);
    }
    return b;
  };

  function pushGeo(mat, geo) {
    const b = getBucket(mat);
    const p = geo.attributes.position.array;
    const n = geo.attributes.normal.array;
    const u = geo.attributes.uv.array;
    const ix = geo.index.array;
    const base = b.pos.length / 3;
    for (let i = 0; i < p.length; i++) { b.pos.push(p[i]); b.nor.push(n[i]); }
    for (let i = 0; i < u.length; i++) b.uv.push(u[i]);
    for (let i = 0; i < ix.length; i++) b.idx.push(base + ix[i]);
    geo.dispose();
  }

  function box(mat, cx, cy, cz, w, h, d, ry = 0, uvScale = 3.2) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const dims = [
      [d, h], [d, h],
      [w, d], [w, d],
      [w, h], [w, h],
    ];
    for (let f = 0; f < 6; f++) {
      const [su, sv] = dims[f];
      const o = f * 4;
      for (let k = 0; k < 4; k++) {
        uv.setXY(o + k, uv.getX(o + k) * (su / uvScale), uv.getY(o + k) * (sv / uvScale));
      }
    }
    if (ry) g.rotateY(ry);
    g.translate(cx, cy, cz);
    pushGeo(mat, g);
  }

  function cyl(mat, cx, cy, cz, rt, rb, h, segs = 8, rx = 0, ry = 0, rz = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs);
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(cx, cy, cz);
    pushGeo(mat, g);
  }

  function build(parent, { castShadowMats = null, receiveShadowMats = null } = {}) {
    const meshes = [];
    for (const [mat, b] of buckets.entries()) {
      if (!b.pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      const m = new THREE.Mesh(geo, mat);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      if (castShadowMats?.has(mat)) m.castShadow = true;
      if (receiveShadowMats?.has(mat)) m.receiveShadow = true;
      gpuOnly(m);
      parent.add(m);
      meshes.push(m);
    }
    buckets.clear();
    return meshes;
  }

  return { box, cyl, build };
}
