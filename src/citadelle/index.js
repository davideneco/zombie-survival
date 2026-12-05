import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { initMeshOpt } from '../meshOpt.js';
import { seeded } from '../rng.js';
import { Collision } from '../collision.js';
import { NavGrid } from '../nav.js';
import { Levels } from '../levels.js';
import { stitchRings } from '../island.js';
import { preparePassages, cutIntervals, insideRuns, distToPassage } from '../passage.js';
import { createArchitecture, BAY_W } from '../architecture.js';
import { createInteriors } from '../interiors.js';
import { createKeyBuildings } from '../keyBuildings.js';
import { createGateBatch } from '../gateBatch.js';
import { detailCull } from '../detailCull.js';
import { createProps } from '../props.js';
import { createTrees } from '../trees.js';
import { createGround } from '../ground.js';
import { makeSkyDome } from '../sky.js';
import { makePerkMachine, makeAmmoStation, makeWallBuy, addPosts, makeMysteryBox, makePackAPunch, makeNvgStation, castShadowBiggest } from '../machines.js';
import { buildCitadelleBasements } from './basements.js';
import { createCitadelleMaterials, createStaticBatcher } from './materials.js';

// =====================================================================
//  Citadelle de Besançon (forteresse Vauban — données OSM + IGN BD TOPO)
//  - 8 zones de surface (Front Saint-Étienne -> Bastion de la Reine)
//  - 2 zones souterraines voûtées à y = -4,2 m (Casemates du Front Royal & Souterrains de l'Arsenal)
//  - Bâtiments multi-étages fortifiés (keyBuildings), intérieurs, barricades & barils
// =====================================================================

const texLoader = new THREE.TextureLoader();
const loadTex = (url) => new Promise((res, rej) => texLoader.load(url, res, undefined, rej));
const loadImg = (url) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });

async function loadPBR(name, renderer) {
  const base = `/textures/${name}/`;
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadTex(base + 'diff.jpg'),
    loadTex(base + 'nor.jpg').catch(() => null),
    loadTex(base + 'rough.jpg').catch(() => null),
  ]);
  map.colorSpace = THREE.SRGBColorSpace;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  for (const t of [map, normalMap, roughnessMap]) {
    if (!t) continue;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
  }
  return { map, normalMap, roughnessMap };
}

function polyArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length];
    s += x1 * z2 - x2 * z1;
  }
  return s / 2;
}

function pointInPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function cleanRing(pts) {
  const r = pts.slice();
  if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
  return r;
}

function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

function segInt(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz;
  const rxs = rx * sz - rz * sx;
  if (Math.abs(rxs) < 1e-9) return null;
  const qpx = cx - ax, qpz = cz - az;
  const t = (qpx * sz - qpz * sx) / rxs, u = (qpx * rz - qpz * rx) / rxs;
  if (t >= -0.02 && t <= 1.02 && u >= -0.02 && u <= 1.02) return Math.max(0, Math.min(1, t));
  return null;
}

function rippleNormalMap() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N);
  const hgt = (u, v) => {
    const a = (u / N) * Math.PI * 2, b = (v / N) * Math.PI * 2;
    return Math.sin(a * 3 + b * 2) * 0.5 + Math.sin(a * 7 - b * 5) * 0.3 + Math.sin(a * 13 + b * 11) * 0.15 + Math.sin(-a * 2 + b * 9) * 0.25;
  };
  for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
    const dx = hgt(u + 1, v) - hgt(u - 1, v), dz = hgt(u, v + 1) - hgt(u, v - 1);
    const nx = -dx * 2, nz = -dz * 2, ny = 1, l = Math.hypot(nx, ny, nz);
    const i = (v * N + u) * 4;
    img.data[i] = ((nx / l) * 0.5 + 0.5) * 255; img.data[i + 1] = ((nz / l) * 0.5 + 0.5) * 255; img.data[i + 2] = ((ny / l) * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const NAV_CELL = 0.75, NAV_MARGIN = 0.44;
const PASSAGE_H = 3.6;

export async function buildCitadelleWorld(scene, renderer) {
  const rnd = seeded(20250517);
  const [data] = await Promise.all([
    fetch(CONFIG.citadelle.dataUrl).then((r) => r.json()),
    initMeshOpt(),
  ]);
  const [cobble, roofP, barkP, plasterImg, plaster2Img] = await Promise.all([
    loadPBR('cobble', renderer), loadPBR('roof', renderer), loadPBR('bark', renderer),
    loadImg('/textures/plaster/diff.jpg'), loadImg('/textures/plaster2/diff.jpg'),
  ]);

  const halfX = data.half, halfZ = data.halfZ || data.half;
  const Z = CONFIG.sector;
  const ZONE_NAMES = Z.zones.map((z) => z.name);
  const NZONES = ZONE_NAMES.length;
  const startZone = Math.max(0, Z.zones.findIndex((z) => z.start));

  data.buildings = stitchRings(data.buildings);
  data.water = [...data.water.filter((w) => w.line), ...stitchRings(data.water.filter((w) => !w.line))];

  const citadelPoly = cleanRing(data.citadelPoly || [[-250, -250], [250, -250], [250, 250], [-250, 250]]);
  const inCitadel = (x, z) => pointInPoly(x, z, citadelPoly);

  const collision = new Collision(halfX, halfZ);
  const levels = new Levels();
  const blockers = [];
  const polygons = [];
  const lightSources = [];
  const props = createProps();

  // ------------------------------------------------------------------ 1. Ground & Hillside Backdrop
  const GROUND_W = halfX * 2 + 60, GROUND_H = halfZ * 2 + 60, GROUND_TILE = 2.2;
  const groundMat = new THREE.MeshStandardMaterial({
    map: cobble.map, normalMap: cobble.normalMap, roughnessMap: cobble.roughnessMap,
    color: 0x938d7e, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.92,
  });
  let groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_W, GROUND_H), groundMat);
  {
    const uv = groundMesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * GROUND_W) / GROUND_TILE, (uv.getY(i) * GROUND_H) / GROUND_TILE);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);
  }
  const cutGroundHoles = (polys) => {
    if (!polys.length) return;
    const hw = GROUND_W / 2, hh = GROUND_H / 2;
    const shape = new THREE.Shape([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const poly of polys) shape.holes.push(new THREE.Path(poly.map(([x, z]) => new THREE.Vector2(x, -z))));
    const geo = new THREE.ShapeGeometry(shape);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + hw) / GROUND_TILE, (pos.getY(i) + hh) / GROUND_TILE);
    groundMesh.geometry.dispose();
    groundMesh.geometry = geo;
  };

  // Water (Doubs river outside the hill, visual backdrop)
  let waterNormal = null;
  {
    waterNormal = rippleNormalMap();
    waterNormal.repeat.set(1 / 6, 1 / 6);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0f2a3c, roughness: 0.08, metalness: 0.6, normalMap: waterNormal, normalScale: new THREE.Vector2(0.6, 0.6),
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const pos = [], idx = [], uvs = [];
    const addTri = (a, b, c) => {
      const base = pos.length / 3;
      pos.push(a[0], -0.2, a[1], b[0], -0.2, b[1], c[0], -0.2, c[1]);
      uvs.push(a[0], a[1], b[0], b[1], c[0], c[1]);
      idx.push(base, base + 2, base + 1);
    };
    for (const w of data.water) {
      if (w.line) continue;
      const pts = cleanRing(w.pts);
      if (pts.length < 3) continue;
      try {
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
          addTri(pts[a], pts[b], pts[c]);
        }
      } catch {}
    }
    if (pos.length) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      wg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      wg.setIndex(idx);
      wg.computeVertexNormals();
      const wm = new THREE.Mesh(wg, waterMat);
      wm.receiveShadow = true;
      scene.add(wm);
    }
  }

  // Green lawns / parks inside the Citadelle
  {
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x263423, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const pos = [], idx = [];
    for (const pk of data.parks || []) {
      const pts = cleanRing(pk.pts);
      if (pts.length < 3) continue;
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      if (!inCitadel(cx, cz)) continue;
      try {
        const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
        const base = pos.length / 3;
        for (const [x, z] of pts) pos.push(x, 0.012, z);
        for (const [a, b, c] of tris) idx.push(base + a, base + c, base + b);
      } catch {}
    }
    if (pos.length) {
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gg.setIndex(idx);
      gg.computeVertexNormals();
      const gm = new THREE.Mesh(gg, grassMat);
      gm.receiveShadow = true;
      scene.add(gm);
    }
  }

  // ------------------------------------------------------------------ 2. Roads & Passages
  // Non-tunnel surface paths inside the Citadelle (both rendered as stone walkways and used to carve openings in walls/buildings)
  const surfacePaths = (data.roads || []).filter((r) => !r.tunnel && (r.layer ?? 0) >= 0);
  {
    const pathMat = new THREE.MeshStandardMaterial({ color: 0x777063, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const pos = [], idx = [];
    for (const r of surfacePaths) {
      const hw = Math.max(1.1, (r.width || (r.type === 'service' ? 4.2 : 2.8)) / 2);
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        if (!inCitadel(ax, az) && !inCitadel(bx, bz)) continue;
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 0.1) continue;
        const nx = (-dz / len) * hw, nz = (dx / len) * hw;
        const base = pos.length / 3;
        pos.push(ax + nx, 0.018, az + nz, ax - nx, 0.018, az - nz, bx - nx, 0.018, bz - nz, bx + nx, 0.018, bz + nz);
        idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
    if (pos.length) {
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      pg.setIndex(idx);
      pg.computeVertexNormals();
      const pm = new THREE.Mesh(pg, pathMat);
      pm.receiveShadow = true;
      scene.add(pm);
    }
  }

  // Passages (explicit building_passage tunnels + building crossings)
  const passages = preparePassages(data.passages || []);
  const { axisInside } = passages;

  // ------------------------------------------------------------------ 3. Vauban Limestone PBR Ramparts, Battlements & Neon Archways
  const mats = createCitadelleMaterials(renderer);
  const rampartGroup = new THREE.Group();
  rampartGroup.name = 'citadelle_ramparts';
  scene.add(rampartGroup);
  const rampartBatch = createStaticBatcher();

  // Outer perimeter Vauban ramparts (citadelPoly — completely enclosed, 7.5 m tall + crenelated merlons + neon bastion beacons)
  const RH = CONFIG.citadelle.rampartH || 7.5;
  for (let i = 0; i < citadelPoly.length; i++) {
    const [ax, az] = citadelPoly[i], [bx, bz] = citadelPoly[(i + 1) % citadelPoly.length];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const ry = -Math.atan2(dz, dx);
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    rampartBatch.box(mats.rampart, mx, RH / 2, mz, len + 0.4, RH, 1.85, ry, 3.6);
    // Stone base plinth + projecting Vauban cordon/coping ledge
    rampartBatch.box(mats.coping, mx, 0.45, mz, len + 0.5, 0.9, 2.2, ry, 3.0);
    rampartBatch.box(mats.coping, mx, RH + 0.18, mz, len + 0.55, 0.36, 2.15, ry, 3.0);
    // Crenelated merlons along long rampart faces
    if (len >= 6) {
      const mCount = Math.floor(len / 5.2);
      for (let k = 0; k < mCount; k++) {
        const t = (k + 0.5) / mCount;
        const px = ax + dx * t, pz = az + dz * t;
        rampartBatch.box(mats.rampart, px, RH + 0.85, pz, 2.4, 0.98, 1.5, ry, 2.6);
        rampartBatch.box(mats.coping, px, RH + 1.4, pz, 2.55, 0.16, 1.65, ry, 2.4);
      }
    }
    // Corner bastion neon beacon strip at major vertices
    if (i % 3 === 0) {
      rampartBatch.box(mats.iron, ax, RH + 1.1, az, 0.55, 1.8, 0.55);
      rampartBatch.box(mats.neonCyan, ax, RH + 1.85, az, 0.62, 0.22, 0.62);
    }
    collision.addSegment(ax, az, bx, bz, Infinity, -0.25, 'wall');
  }

  // Internal walls (city_wall, wall, retaining_wall) with automatic 5.6 m openings where footpaths cross
  const internalWallCuts = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) return [];
    const cuts = [];
    for (const r of surfacePaths) {
      for (let k = 0; k < r.pts.length - 1; k++) {
        const [cx, cz] = r.pts[k], [dx, dz] = r.pts[k + 1];
        const t = segInt(ax, az, bx, bz, cx, cz, dx, dz);
        if (t != null) {
          const halfT = Math.min(0.49, 2.8 / len);
          cuts.push([Math.max(0, t - halfT), Math.min(1, t + halfT)]);
        }
      }
    }
    if (!cuts.length) return [];
    cuts.sort((a, b) => a[0] - b[0]);
    const merged = [cuts[0]];
    for (let i = 1; i < cuts.length; i++) {
      const last = merged[merged.length - 1];
      if (cuts[i][0] <= last[1]) last[1] = Math.max(last[1], cuts[i][1]);
      else merged.push(cuts[i]);
    }
    return merged;
  };

  for (const w of data.walls || []) {
    if (w.kind === 'fence' || w.layer < 0) continue;
    const h = w.kind === 'city_wall' ? 5.2 : w.kind === 'retaining_wall' ? 2.4 : 2.8;
    const thick = w.kind === 'city_wall' ? 1.35 : 0.72;
    for (let i = 0; i < w.pts.length - 1; i++) {
      const [ax, az] = w.pts[i], [bx, bz] = w.pts[i + 1];
      if (!inCitadel((ax + bx) / 2, (az + bz) / 2)) continue;
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 0.4) continue;
      const cuts = internalWallCuts(ax, az, bx, bz);
      const runs = [];
      let cur = 0;
      for (const [c0, c1] of cuts) { if (c0 > cur) runs.push([cur, c0]); cur = Math.max(cur, c1); }
      if (cur < 1) runs.push([cur, 1]);
      const ry = -Math.atan2(dz, dx);
      for (const [t0, t1] of runs) {
        const segLen = (t1 - t0) * len;
        if (segLen < 0.5) continue;
        const sx = ax + dx * t0, sz = az + dz * t0, ex = ax + dx * t1, ez = az + dz * t1;
        rampartBatch.box(mats.rampart, (sx + ex) / 2, h / 2, (sz + ez) / 2, segLen, h, thick, ry, 3.2);
        rampartBatch.box(mats.coping, (sx + ex) / 2, h + 0.12, (sz + ez) / 2, segLen + 0.12, 0.24, thick + 0.24, ry, 2.8);
        collision.addSegment(sx, sz, ex, ez, Math.max(h, 4.5), -0.25, 'wall');
      }
      // Arch lintel + stone jamb pillars + neon under-strip over carved gateways in city_wall
      if (w.kind === 'city_wall') {
        for (const [c0, c1] of cuts) {
          const clen = (c1 - c0) * len;
          if (clen < 1 || clen > 8) continue;
          const sx = ax + dx * c0, sz = az + dz * c0, ex = ax + dx * c1, ez = az + dz * c1;
          const gmx = (sx + ex) / 2, gmz = (sz + ez) / 2;
          rampartBatch.box(mats.rampart, gmx, h - 0.65, gmz, clen + 0.3, 1.3, thick, ry, 2.8);
          rampartBatch.box(mats.coping, gmx, h + 0.14, gmz, clen + 0.45, 0.28, thick + 0.3, ry, 2.4);
          // Framed stone pilasters on left/right of gateway
          rampartBatch.box(mats.coping, sx, h / 2, sz, 0.5, h, thick + 0.25, ry, 2.4);
          rampartBatch.box(mats.coping, ex, h / 2, ez, 0.5, h, thick + 0.25, ry, 2.4);
          // Warm tactical neon guidance bar beneath the stone archway
          rampartBatch.box(mats.neonAmber, gmx, h - 1.33, gmz, clen - 0.4, 0.08, 0.14, ry);
          lightSources.push({ x: gmx, y: h - 1.5, z: gmz, color: 0xffaa44, intensity: 7.5, dist: 16, base: 7.5 });
        }
      }
    }
  }
  rampartBatch.build(rampartGroup, {
    castShadowMats: new Set([mats.rampart]),
    receiveShadowMats: new Set([mats.rampart, mats.coping]),
  });

  // ------------------------------------------------------------------ 4. Citadelle Buildings + Key Buildings + Interiors
  const blds = [];
  const bgBlds = [];
  for (const b of data.buildings || []) {
    if (b.tags?.wall === 'no') continue;
    const pts = cleanRing(b.pts);
    if (pts.length < 3 || Math.abs(polyArea(pts)) < 18) continue;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    if (inCitadel(cx, cz)) {
      blds.push({ ...b, pts, cx, cz, h: b.ignH ?? b.h ?? 9.5 });
    } else {
      bgBlds.push({ ...b, pts, cx, cz, h: b.ignH ?? b.h ?? 9.5 });
    }
  }

  // Also detect building crossings by surface footpaths that aren't already in data.passages
  const roadPassages = [];
  for (const r of surfacePaths) {
    for (let k = 0; k < r.pts.length - 1; k++) {
      const [cx, cz] = r.pts[k], [dx, dz] = r.pts[k + 1];
      if (!inCitadel(cx, cz) && !inCitadel(dx, dz)) continue;
      roadPassages.push([[cx, cz], [dx, dz]]);
    }
  }
  const edgeRoadCuts = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const cuts = len >= 0.05 ? cutIntervals(passages, ax, az, bx, bz, axisInside) : [];
    for (const [p0, p1] of roadPassages) {
      const t = segInt(ax, az, bx, bz, p0[0], p0[1], p1[0], p1[1]);
      if (t != null) {
        const ht = Math.min(0.45, 2.0 / Math.max(len, 1));
        cuts.push([Math.max(0, t - ht), Math.min(1, t + ht)]);
      }
    }
    cuts.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const c of cuts) {
      if (!out.length || c[0] > out[out.length - 1][1]) out.push([c[0], c[1]]);
      else out[out.length - 1][1] = Math.max(out[out.length - 1][1], c[1]);
    }
    return out;
  };

  const insideBuilding = (x, z) => {
    for (const b of blds) if (pointInPoly(x, z, b.pts)) return true;
    return false;
  };

  const doors = [];
  let lightTimer = 0;
  const arch = createArchitecture({ renderer, plasterImg, plaster2Img, roofP, rnd });
  const interiors = createInteriors();
  const keyBuildings = createKeyBuildings({ scene, collision, levels, interiors, lightSources, getDoors: () => doors, onLightsChanged: () => { lightTimer = 0; } });

  const IN = CONFIG.interiors;
  const dHash = (x, z) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
  const chooseDoor = (pts, h) => {
    if (!IN?.enabled || (h || 0) < IN.minHeight) return null;
    const area = Math.abs(polyArea(pts));
    if (area < IN.minArea || area > IN.maxArea || !interiors.valid(pts)) return null;
    let best = null, bestS = -1;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < IN.door + 1.4) continue;
      const ux = dx / len, uz = dz / len, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      let nx = uz, nz = -ux;
      if (pointInPoly(mx + nx * 0.3, mz + nz * 0.3, pts)) { nx = -nx; nz = -nz; }
      const free = (s, d) => { const x = mx + ux * s + nx * d, z = mz + uz * s + nz * d; return !insideBuilding(x, z) && inCitadel(x, z); };
      if (!free(0, 1.5) || !free(0, 3.8) || !free(-IN.door / 2, 1.2) || !free(IN.door / 2, 1.2)) continue;
      if (distToPassage(passages, mx, mz) < 4) continue;
      const t0 = 0.5 - IN.door / 2 / len, t1 = 0.5 + IN.door / 2 / len;
      if (edgeRoadCuts(ax, az, bx, bz).some(([c0, c1]) => c1 > t0 - 0.05 && c0 < t1 + 0.05)) continue;
      const sc = len + dHash(mx, mz) * 2;
      if (sc > bestS) { bestS = sc; best = { i, t0, t1 }; }
    }
    return best;
  };

  keyBuildings.pick({
    blds,
    chooseDoor,
    polyArea,
    streetFree: (x, z) => !insideBuilding(x, z) && inCitadel(x, z),
    cutsAt: edgeRoadCuts,
    skip: (k) => (blds[k].tags?.amenity === 'place_of_worship') || blds[k].id === 234274744,
  });

  const facadeSegs = [];
  const roomQueue = [];
  for (const [k, bld] of blds.entries()) {
    const pts = bld.pts;
    const door = chooseDoor(pts, bld.h);
    polygons.push({ pts, room: !!door });
    const edgeCuts = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      const cuts = edgeRoadCuts(ax, az, bx, bz);
      if (door && door.i === i) { cuts.push([door.t0, door.t1]); cuts.sort((p, q) => p[0] - q[0]); }
      for (const kw of keyBuildings.windowsOf(k)) if (kw.i === i) { cuts.push(kw.cut); cuts.sort((p, q) => p[0] - q[0]); }
      edgeCuts.push(cuts);
      const solid = [];
      let t = 0;
      for (const [t0, t1] of cuts) { if (t0 > t) solid.push([t, t0]); t = Math.max(t, t1); }
      if (t < 1) solid.push([t, 1]);
      for (const [t0, t1] of solid) {
        if ((t1 - t0) * len > 0.05) collision.addSegment(ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, Infinity, -0.25, 'wall');
      }
      if (len < 0.3 || keyBuildings.isKey(k)) continue;
      facadeSegs.push([ax, az, bx, bz, dz / len, -dx / len, Math.max(1, Math.round(len / BAY_W)), len]);
    }
    const streetEdges = pts.map(([ax, az], i) => {
      const [bx, bz] = pts[(i + 1) % pts.length], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 1) return false;
      let nx = dz / len, nz = -dx / len;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (pointInPoly(mx + nx * 0.3, mz + nz * 0.3, pts)) { nx = -nx; nz = -nz; }
      return !insideBuilding(mx + nx * 1.4, mz + nz * 1.4);
    });
    const style = bld.tags?.amenity === 'place_of_worship' ? 'civic' : 'classical';
    arch.building(pts, bld.tags || {}, bld.h, (i) => edgeCuts[i], {
      inSector: true, shop: false, passageH: PASSAGE_H, ignH: bld.ignH, island: true, streetEdges, style,
    });
    if (door) roomQueue.push({ pts, edgeCuts, door });
  }
  for (const q of roomQueue) interiors.addRoom(q.pts, q.edgeCuts, q.door);
  keyBuildings.prepare();

  // Valley buildings outside Citadelle walls (visual backdrop only)
  for (const bld of bgBlds) {
    arch.building(bld.pts, bld.tags || {}, bld.h, () => [], { inSector: false, shop: false, ignH: bld.ignH, style: 'plaster' });
  }
  arch.finish(scene);

  // Set finite y0 = -0.25 on ALL surface collision segments before adding underground basements!
  for (const s of collision.segs) if (s.y0 === -Infinity) s.y0 = -0.25;

  // ------------------------------------------------------------------ 5. Trees (filtered clear of stairwell holes & buildings)
  const treesList = [];
  for (const [tx, tz] of data.trees || []) {
    if (!inCitadel(tx, tz) || insideBuilding(tx, tz)) continue;
    // Skip trees near stairwell holes
    if (Math.hypot(tx + 47, tz + 99) < 12 || Math.hypot(tx - 91, tz - 44) < 10 || Math.hypot(tx - 75, tz - 106) < 10) continue;
    treesList.push({ x: tx, z: tz, h: 7 + rnd() * 5, r: 2.2 + rnd() * 1.1 });
    collision.addCircle(tx, tz, 0.35, 4, -0.25, 'prop');
  }
  const barkMat = new THREE.MeshStandardMaterial({ map: barkP.map, normalMap: barkP.normalMap, color: 0x6b5c4d, roughness: 0.95 });
  const treesApi = createTrees(scene, treesList, barkMat);

  // Street lamps & tactical neon beacons inside Citadelle (batched static GPU-only meshes)
  const lampGroup = new THREE.Group();
  lampGroup.name = 'citadelle_lamps_props';
  scene.add(lampGroup);
  const lampBatch = createStaticBatcher();
  const lampCoords = [];
  for (const [lx, lz] of data.lamps || []) {
    if (!inCitadel(lx, lz) || insideBuilding(lx, lz)) continue;
    lampCoords.push([lx, lz, false]);
  }
  // Key tactical courtyard lanterns with subtle cyan beacon ring
  for (const [lx, lz] of [[-120, -188], [-115, -110], [-30, -90], [45, -15], [76, 48], [66, 94], [135, 180], [105, 210]]) {
    lampCoords.push([lx, lz, true]);
  }
  for (const [lx, lz, isKey] of lampCoords) {
    lampBatch.cyl(mats.iron, lx, 2.1, lz, 0.06, 0.11, 4.2, 6);
    lampBatch.box(mats.iron, lx, 0.14, lz, 0.36, 0.28, 0.36);
    lampBatch.box(mats.iron, lx, 4.48, lz, 0.44, 0.08, 0.44);
    lampBatch.box(mats.iron, lx, 3.96, lz, 0.38, 0.07, 0.38);
    lampBatch.box(mats.neonAmber, lx, 4.22, lz, 0.22, 0.38, 0.22);
    if (isKey) {
      lampBatch.box(mats.neonCyan, lx, 2.85, lz, 0.24, 0.07, 0.24);
    }
    lightSources.push({ x: lx, y: 4.15, z: lz, color: isKey ? 0xffd088 : 0xffc670, intensity: isKey ? 8.5 : 7, dist: isKey ? 22 : 18, base: isKey ? 8.5 : 7 });
  }
  // Fortified military sandbag barricades & supply crates in open courtyards (safe clear of stairwells)
  const coverSpots = [
    [-112, -186, 0.2], [-108, -114, -0.35], [-24, -84, 0.15], [38, -8, -0.2],
    [80, 62, 0.4], [60, 82, -0.25], [126, 174, 0.3], [112, 222, -0.15],
  ];
  for (const [cx, cz, rot] of coverSpots) {
    if (!inCitadel(cx, cz) || insideBuilding(cx, cz)) continue;
    lampBatch.box(mats.sandbag, cx, 0.42, cz, 2.4, 0.84, 0.82, rot);
    lampBatch.box(mats.sandbag, cx, 0.94, cz, 1.9, 0.28, 0.66, rot);
    lampBatch.box(mats.wood, cx + Math.cos(rot) * 1.55, 0.5, cz - Math.sin(rot) * 1.55, 0.95, 1.0, 0.95, rot + 0.12);
    lampBatch.box(mats.iron, cx + Math.cos(rot) * 1.55, 0.96, cz - Math.sin(rot) * 1.55, 1.0, 0.08, 1.0, rot + 0.12);
    collision.addBox(cx, cz, 2.5, 0.9, -rot, 1.15, -0.25, 'prop');
  }
  lampBatch.build(lampGroup, { receiveShadowMats: new Set([mats.sandbag, mats.wood]) });

  // ------------------------------------------------------------------ 6. Doors & Basements
  const addDoor = (d) => { const id = doors.length; d.id = id; if (!d.points) d.points = d.hit || []; doors.push(d); return id; };
  const zoneIndexByName = (name) => ZONE_NAMES.indexOf(name);

  // Build Sous-Sols (adds ground holes, basement regions/links, stair doors & tunnel gate)
  const basements = buildCitadelleBasements({
    scene, levels, collision, lightSources, addDoor, zoneIndexByName, mats,
  });
  cutGroundHoles(levels.holePolys);

  // ------------------------------------------------------------------ 7. Surface NavGrid + Zones (0..7) + Surface Doors
  const passageRuns = insideRuns(passages, insideBuilding);
  const carveNav = (b) => {
    const carveSeg = (ax, az, bx, bz, hw) => {
      const ix0 = Math.max(0, nav.cx(Math.min(ax, bx) - hw)), ix1 = Math.min(nav.nx - 1, nav.cx(Math.max(ax, bx) + hw));
      const iz0 = Math.max(0, nav.cz(Math.min(az, bz) - hw)), iz1 = Math.min(nav.nz - 1, nav.cz(Math.max(az, bz) + hw));
      const abx = bx - ax, abz = bz - az, l2 = abx * abx + abz * abz;
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const px = nav.worldX(ix), pz = nav.worldZ(iz);
        let t = l2 > 0 ? ((px - ax) * abx + (pz - az) * abz) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        if (Math.hypot(px - ax - abx * t, pz - az - abz * t) < hw) b[iz * nav.nx + ix] = 0;
      }
    };
    for (const r of passageRuns) {
      for (let k = 0; k + 1 < r.pts.length; k++) carveSeg(r.pts[k][0], r.pts[k][1], r.pts[k + 1][0], r.pts[k + 1][1], Math.max(r.hw, 2.2));
    }
    for (const [p0, p1] of roadPassages) carveSeg(p0[0], p0[1], p1[0], p1[1], 2.2);
  };

  collision.build();
  const nav = new NavGrid(halfX, halfZ, collision, polygons, NAV_CELL, NAV_MARGIN);
  nav.segFilter = (it) => collision._blocks(it, 0);
  nav.outside = (x, z) => !inCitadel(x, z) || levels.inHole(x, z);
  nav.carve = carveNav;
  nav.build();

  // BFS reachable from startHint inside citadel
  const seeds = Z.zones.map((z) => (z.seed ? [z.seed.x, z.seed.z] : null));
  const snapFree = (x, z, maxR = 16) => {
    const ix0 = nav.cx(x), iz0 = nav.cz(z);
    if (!nav.blocked[nav.idx(ix0, iz0)]) return [ix0, iz0];
    for (let r = 1; r <= Math.ceil(maxR / NAV_CELL); r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const ix = ix0 + dx, iz = iz0 + dz;
        if (ix >= 0 && iz >= 0 && ix < nav.nx && iz < nav.nz && !nav.blocked[nav.idx(ix, iz)]) return [ix, iz];
      }
    }
    return null;
  };

  const reach = new Uint8Array(nav.nx * nav.nz);
  {
    const st = snapFree(CONFIG.startHint.x, CONFIG.startHint.z);
    if (st) {
      const q = [nav.idx(st[0], st[1])];
      reach[q[0]] = 1;
      for (let h = 0; h < q.length; h++) {
        const i = q[h], ix = i % nav.nx, iz = (i - ix) / nav.nx;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = ix + dx, nz = iz + dz;
          if (nx < 0 || nz < 0 || nx >= nav.nx || nz >= nav.nz) continue;
          const j = nav.idx(nx, nz);
          if (!reach[j] && !nav.blocked[j]) { reach[j] = 1; q.push(j); }
        }
      }
    }
  }
  const reachAt = (x, z) => {
    const ix = nav.cx(x), iz = nav.cz(z);
    return ix >= 0 && iz >= 0 && ix < nav.nx && iz < nav.nz && reach[nav.idx(ix, iz)] === 1;
  };

  // Flood-fill surface zones (0..7)
  const SURFACE_COUNT = Z.zones.filter((z) => z.pocket !== 'basement').length;
  const zoneLabel = new Int16Array(nav.nx * nav.nz).fill(-1);
  {
    const bestD = new Float32Array(nav.nx * nav.nz).fill(Infinity);
    const q = [];
    for (let zi = 0; zi < SURFACE_COUNT; zi++) {
      const s = seeds[zi];
      if (!s) continue;
      const cell = snapFree(s[0], s[1]);
      if (!cell) continue;
      const idx = nav.idx(cell[0], cell[1]);
      if (!reach[idx]) continue;
      seeds[zi] = [nav.worldX(cell[0]), nav.worldZ(cell[1])];
      zoneLabel[idx] = zi;
      bestD[idx] = 0;
      q.push(idx);
    }
    for (let h = 0; h < q.length; h++) {
      const i = q[h], zi = zoneLabel[i], d0 = bestD[i];
      const ix = i % nav.nx, iz = (i - ix) / nav.nx;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ix + dx, nz = iz + dz;
        if (nx < 0 || nz < 0 || nx >= nav.nx || nz >= nav.nz) continue;
        const j = nav.idx(nx, nz);
        if (!reach[j]) continue;
        const nd = d0 + NAV_CELL;
        if (nd < bestD[j]) { bestD[j] = nd; zoneLabel[j] = zi; q.push(j); }
      }
    }
  }

  // Wide zone labels (spread 6 m over walls for building/room classification)
  const zoneLabelWide = new Int16Array(zoneLabel);
  {
    const q = [];
    for (let i = 0; i < zoneLabelWide.length; i++) if (zoneLabelWide[i] >= 0) q.push(i, 0);
    for (let h = 0; h < q.length; h += 2) {
      const i = q[h], d = q[h + 1];
      if (d >= 8) continue;
      const ix = i % nav.nx, iz = (i - ix) / nav.nx, zi = zoneLabelWide[i];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ix + dx, nz = iz + dz;
        if (nx < 0 || nz < 0 || nx >= nav.nx || nz >= nav.nz) continue;
        const j = nav.idx(nx, nz);
        if (zoneLabelWide[j] < 0) { zoneLabelWide[j] = zi; q.push(j, d + 1); }
      }
    }
  }

  const zoneOfSurface = (x, z) => {
    const ix = nav.cx(x), iz = nav.cz(z);
    if (ix < 0 || iz < 0 || ix >= nav.nx || iz >= nav.nz) return -1;
    return zoneLabelWide[nav.idx(ix, iz)];
  };
  const zoneOf = (x, z, y = 0) => {
    const bz = basements.zoneOf(x, z, y);
    if (bz >= 0) return bz;
    return zoneOfSurface(x, z);
  };

  // Detect zone boundaries and build surface gates
  const doorPts = [];
  const gateBatch = createGateBatch(scene);
  {
    const NO_EDGE = -2;
    const groups = new Map();
    const ext = NAV_CELL / 2;
    const addRun = (a, b, r) => {
      if (a < 0 || b < 0 || a === b) return;
      const lo = Math.min(a, b), hi = Math.max(a, b), k = lo * 128 + hi;
      if (!groups.has(k)) groups.set(k, { a: lo, b: hi, runs: [] });
      groups.get(k).runs.push(r);
    };
    for (let ix = 0; ix < nav.nx; ix++) {
      const ex = nav.worldX(ix) + ext;
      let start = -1, pa = NO_EDGE, pb = NO_EDGE;
      for (let iz = 0; iz <= nav.nz; iz++) {
        let a = NO_EDGE, b = NO_EDGE;
        if (iz < nav.nz) {
          const i = nav.idx(ix, iz);
          if (reach[i] && reach[i + 1]) { a = zoneLabel[i]; b = zoneLabel[i + 1]; if (a === b) a = b = NO_EDGE; }
        }
        if (start >= 0 && (a !== pa || b !== pb)) { addRun(pa, pb, { x0: ex, z0: nav.worldZ(start) - ext, x1: ex, z1: nav.worldZ(iz - 1) + ext }); start = -1; }
        if (a !== NO_EDGE && start < 0) { start = iz; pa = a; pb = b; }
      }
    }
    for (let iz = 0; iz < nav.nz; iz++) {
      const ez = nav.worldZ(iz) + ext;
      let start = -1, pa = NO_EDGE, pb = NO_EDGE;
      for (let ix = 0; ix <= nav.nx; ix++) {
        let a = NO_EDGE, b = NO_EDGE;
        if (ix < nav.nx) {
          const i = nav.idx(ix, iz);
          if (reach[i] && reach[i + nav.nx]) { a = zoneLabel[i]; b = zoneLabel[i + nav.nx]; if (a === b) a = b = NO_EDGE; }
        }
        if (start >= 0 && (a !== pa || b !== pb)) { addRun(pa, pb, { x0: nav.worldX(start) - ext, z0: ez, x1: nav.worldX(ix - 1) + ext, z1: ez }); start = -1; }
        if (a !== NO_EDGE && start < 0) { start = ix; pa = a; pb = b; }
      }
    }

    const straightPieces = (runs) => {
      const left = runs.slice(), out = [];
      const near = (c, r) => Math.min(Math.hypot(c.x0 - r.x0, c.z0 - r.z0), Math.hypot(c.x0 - r.x1, c.z0 - r.z1), Math.hypot(c.x1 - r.x0, c.z1 - r.z0), Math.hypot(c.x1 - r.x1, c.z1 - r.z1)) < 2.2;
      while (left.length) {
        const cl = [left.pop()];
        for (let grown = true; grown;) {
          grown = false;
          for (let i = left.length - 1; i >= 0; i--) if (cl.some((c) => near(c, left[i]))) { cl.push(left[i]); left.splice(i, 1); grown = true; }
        }
        const P = cl.flatMap((r) => [[r.x0, r.z0], [r.x1, r.z1]]);
        let mx = 0, mz = 0; for (const [x, z] of P) { mx += x; mz += z; } mx /= P.length; mz /= P.length;
        let sxx = 0, sxz = 0, szz = 0;
        for (const [x, z] of P) { const dx = x - mx, dz = z - mz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
        const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
        let s0 = Infinity, s1 = -Infinity;
        for (const [x, z] of P) { const s = (x - mx) * ux + (z - mz) * uz; s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
        out.push({ x0: mx + ux * (s0 - 0.35), z0: mz + uz * (s0 - 0.35), x1: mx + ux * (s1 + 0.35), z1: mz + uz * (s1 + 0.35) });
      }
      return out;
    };

    const links = [...groups.values()];
    const SW = 512, SH_ = 192, sCols = 2, sRows = Math.max(1, Math.ceil(links.length / sCols));
    const signCv = document.createElement('canvas'); signCv.width = SW * sCols; signCv.height = SH_ * sRows;
    const signTex = new THREE.CanvasTexture(signCv); signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xffffff,
      emissiveMap: signTex,
      emissiveIntensity: 1.35,
      roughness: 0.36,
      metalness: 0.14,
    });
    const signUV = (geo, di) => {
      const ox = (di % sCols) * SW, oy = Math.floor(di / sCols) * SH_, uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (ox + 3 + uv.getX(i) * (SW - 6)) / signCv.width, 1 - (oy + 3 + (1 - uv.getY(i)) * (SH_ - 6)) / signCv.height);
      return geo;
    };

    links.forEach((g, di) => {
      const toZone = g.a === startZone ? g.b : g.b === startZone ? g.a : Math.max(g.a, g.b);
      const price = Math.max(Z.zones[g.a]?.doorPrice || 0, Z.zones[g.b]?.doorPrice || 0, Z.basePrice);
      const label = ZONE_NAMES[toZone];
      const sctx = signCv.getContext('2d');
      const ox = (di % sCols) * SW, oy = Math.floor(di / sCols) * SH_;
      sctx.fillStyle = '#070a10'; sctx.fillRect(ox, oy, SW, SH_);
      sctx.save();
      sctx.shadowColor = '#ffd24a'; sctx.shadowBlur = 14;
      sctx.strokeStyle = '#ffd24a'; sctx.lineWidth = 6; sctx.strokeRect(ox + 7, oy + 7, SW - 14, SH_ - 14);
      sctx.restore();
      sctx.textAlign = 'center';
      sctx.fillStyle = '#00e5ff'; sctx.font = 'bold 18px "Courier New", monospace'; sctx.fillText('SECTEUR CITADELLE · VERROUILLÉ', ox + SW / 2, oy + 38);
      sctx.fillStyle = '#fff'; sctx.font = 'bold 31px Arial, sans-serif'; sctx.fillText(label, ox + SW / 2, oy + 84);
      sctx.save();
      sctx.shadowColor = '#ffd24a'; sctx.shadowBlur = 16;
      sctx.fillStyle = '#ffd24a'; sctx.font = 'bold 52px Impact, Arial, sans-serif'; sctx.fillText(`${price} PTS`, ox + SW / 2, oy + 154);
      sctx.restore();

      const segs = [], hit = [], parts = [];
      for (const r of straightPieces(g.runs)) {
        const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
        if (len < 0.3) continue;
        segs.push(collision.addSegment(r.x0, r.z0, r.x1, r.z1, 3.4, -0.25, 'wall'));
        for (let s = 0; s <= len; s += 3) {
          const px = r.x0 + ((r.x1 - r.x0) * s) / len, pz = r.z0 + ((r.z1 - r.z0) * s) / len;
          hit.push({ x: px, z: pz });
          doorPts.push({ x: px, z: pz });
        }
        const gateMesh = props.gate(len, 3.1);
        const ang = Math.atan2(r.z1 - r.z0, r.x1 - r.x0);
        gateMesh.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
        gateMesh.rotation.y = -ang;
        // Glowing neon security strip along top rail of locked gate (removed automatically when gate opens)
        const neonBar = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.4, len - 0.3), 0.06, 0.1), mats.neonAmber);
        neonBar.position.set(0, 2.95, 0);
        gateMesh.add(neonBar);
        parts.push(gateMesh);
        if (len >= 2.2) {
          for (const side of [-1, 1]) {
            const sg = new THREE.Mesh(signUV(new THREE.PlaneGeometry(2.3, 0.86), di), signMat);
            sg.position.set(0, 1.5, side * 0.24);
            sg.rotation.y = side > 0 ? 0 : Math.PI;
            gateMesh.add(sg);
          }
        }
      }
      if (segs.length) {
        const doorObj = { name: label, price, a: g.a, b: g.b, toZone, open: false, segs, cells: [], meshes: parts, hit };
        addDoor(doorObj);
        for (const m of parts) gateBatch.take(doorObj, m);
      }
    });
    signTex.needsUpdate = true;
    gateBatch.build();
  }

  // ------------------------------------------------------------------ 8. Items (Surface Zones 0..7 + Underground Zones 8..9)
  const startPos = new THREE.Vector3(seeds[startZone][0], 0, seeds[startZone][1]);
  const stations = [];
  const stationPos = new THREE.Vector3(startPos.x + 6, 0, startPos.z);
  const wallWeapons = [];
  const machines = [];
  const boxes = [];
  const placed = [];

  const clearance = (ix, iz, r = 2) => {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const nx = ix + dx, nz = iz + dz;
      if (nx < 0 || nz < 0 || nx >= nav.nx || nz >= nav.nz) return false;
      if (nav.blocked[nav.idx(nx, nz)]) return false;
    }
    return true;
  };

  const candidatesNear = (cx, cz, clear, minD, maxD) => {
    const out = [];
    const step = 2;
    const x0 = nav.cx(cx - maxD), x1 = nav.cx(cx + maxD), z0 = nav.cz(cz - maxD), z1 = nav.cz(cz + maxD);
    for (let iz = z0; iz <= z1; iz += step) for (let ix = x0; ix <= x1; ix += step) {
      if (ix < 1 || iz < 1 || ix >= nav.nx - 1 || iz >= nav.nz - 1) continue;
      const x = nav.worldX(ix), z = nav.worldZ(iz);
      const d = Math.hypot(x - cx, z - cz);
      if (d < minD || d > maxD) continue;
      if (!reach[nav.idx(ix, iz)] || !clearance(ix, iz, clear)) continue;
      if (levels.inHole(x, z)) continue;
      out.push([x, z]);
    }
    return out;
  };

  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  const nearestDoorDist = (x, z) => {
    let m = Infinity;
    for (const p of doorPts) m = Math.min(m, Math.hypot(p.x - x, p.z - z));
    return m;
  };

  const spotIn = (zi, clear, minD, maxD, doorGap = 5) => {
    const s = seeds[zi];
    if (!s) return null;
    for (const [rad, cl, dg] of [[maxD, clear, doorGap], [maxD * 1.5, clear, Math.min(3, doorGap)], [maxD * 2.2, Math.max(1, clear - 1), 0]]) {
      const cands = shuffle(candidatesNear(s[0], s[1], cl, minD, rad).filter((p) =>
        zoneOfSurface(p[0], p[1]) === zi &&
        placed.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 5) &&
        nearestDoorDist(p[0], p[1]) >= dg
      ));
      if (cands.length) { placed.push(cands[0]); return cands[0]; }
    }
    return null;
  };

  const addStation = (x, z, fx, fz, y = 0, yaw = null) => {
    const g = makeAmmoStation();
    g.position.set(x, y, z);
    g.rotation.y = yaw != null ? yaw : Math.atan2(fx - x, fz - z);
    castShadowBiggest(g);
    scene.add(g);
    detailCull.addPoint(g, 2.5);
    const [w, d, h] = g.userData.size;
    collision.addBox(x, z, w, d, -g.rotation.y, y + h, y - 0.3);
    const pos = new THREE.Vector3(x, y, z);
    stations.push(pos);
    lightSources.push({ x, y: y + 2.2, z, color: 0xffe090, intensity: 6, dist: 7 });
    return pos;
  };

  const WALL_COLORS = { shotgun: 0xff8833, smg: 0x3399ff, sniper: 0x88ccff, lmg: 0xff5533, crossbow: 0xc89a50, m79: 0xff6a2a, magnum: 0xffc84a, saiga: 0xffc84a, mg42: 0xffc84a, barrett: 0xffc84a };
  const addWallBuy = (id, name, price, ammoPrice, lightHex, spot, fx, fz, y = 0, yaw = null) => {
    if (!spot) return;
    const [x, z] = spot;
    const rot = yaw != null ? yaw : Math.atan2(fx - x, fz - z);
    const g = makeWallBuy(id, name, price, lightHex);
    addPosts(g);
    g.position.set(x, y, z);
    g.rotation.y = rot;
    scene.add(g);
    detailCull.addPoint(g, 2.5);
    collision.addBox(x, z, 2.1, 0.35, -rot, y + 2.3, y - 0.3);
    wallWeapons.push({ id, name, price, ammoPrice, pos: new THREE.Vector3(x, y, z), group: g });
    lightSources.push({ x: x + Math.sin(rot) * 0.7, y: y + 1.8, z: z + Math.cos(rot) * 0.7, color: lightHex, intensity: 4.5, dist: 6 });
  };

  const signTex = (title, sub, color) => {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
    const x = cv.getContext('2d');
    x.fillStyle = '#0d0d10'; x.fillRect(0, 0, 512, 160);
    x.strokeStyle = color; x.lineWidth = 8; x.strokeRect(6, 6, 500, 148);
    x.textAlign = 'center';
    x.fillStyle = color; x.font = 'bold 50px Impact, Arial, sans-serif'; x.fillText(title, 256, 72);
    x.fillStyle = '#ffd24a'; x.font = 'bold 38px Arial, sans-serif'; x.fillText(sub, 256, 128);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  const addMachine = (type, id, spot, zi, y = 0, yaw = null) => {
    if (!spot) return;
    const [x, z] = spot;
    const [fx, fz] = seeds[zi] || [x, z + 5];
    let name, price, color, g;
    if (type === 'perk') {
      const P = CONFIG.perks[id];
      name = P.name; price = P.price; color = P.color;
      g = makePerkMachine(id, P, price);
    } else if (type === 'pap') {
      name = 'PACK-A-PUNCH'; price = CONFIG.papPrice; color = '#b24bff';
      g = makePackAPunch();
    } else if (type === 'nvg') {
      name = CONFIG.nvg.name; price = CONFIG.nvg.price; color = CONFIG.nvg.color;
      g = makeNvgStation(price);
    } else {
      name = 'BOÎTE MYSTÈRE'; price = CONFIG.box.price; color = '#5fb8ff';
      g = makeMysteryBox();
      const [, , bh] = g.userData.size;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.47), new THREE.MeshStandardMaterial({ map: signTex(name, `${price} PTS`, color), transparent: true, roughness: 0.7 }));
      sign.position.set(0, bh + 0.55, 0.3);
      g.add(sign);
      g.userData.sign = sign;
    }
    const [w, d, h] = g.userData.size;
    g.position.set(x, y, z);
    g.rotation.y = yaw != null ? yaw : Math.atan2(fx - x, fz - z);
    castShadowBiggest(g);
    scene.add(g);
    if (type !== 'box') {
      detailCull.addPoint(g, 3);
      collision.addBox(x, z, w, d, -g.rotation.y, y + h, y - 0.3);
    }
    const entry = {
      type, id, name, price, color,
      letter: type === 'perk' ? CONFIG.perks[id].letter : type === 'nvg' ? CONFIG.nvg.letter : null,
      zone: zi, pos: new THREE.Vector3(x, y, z), group: g, active: true,
      boxCol: type === 'box' ? { x, z, w, d, rot: -g.rotation.y, h: y + h, y0: y - 0.3 } : null,
    };
    machines.push(entry);
    lightSources.push({ x: x + Math.sin(g.rotation.y) * 1.2, y: y + h + 0.6, z: z + Math.cos(g.rotation.y) * 1.2, color: new THREE.Color(color).getHex(), intensity: 7, dist: 9, box: type === 'box' ? entry : null });
  };

  // Surface items (zones 0..SURFACE_COUNT-1)
  for (let zi = 0; zi < SURFACE_COUNT; zi++) {
    const zone = Z.zones[zi];
    if (!seeds[zi]) continue;
    const [fx, fz] = seeds[zi];
    const start = zi === startZone;
    for (const item of zone.items || []) {
      const [type, id] = item.split(':');
      if (type === 'station') {
        const sp = spotIn(zi, 2, start ? 5 : 3, start ? 16 : 26, 6);
        if (sp) { const s = addStation(sp[0], sp[1], fx, fz); s.zone = zi; }
      } else if (type === 'wall') {
        const W = CONFIG.weapons[id];
        const sp = spotIn(zi, 2, start ? 5 : 3, start ? 24 : 30, 5);
        addWallBuy(id, W.name, W.price, W.ammoPrice, WALL_COLORS[id] || 0xff8833, sp, fx, fz);
        if (wallWeapons.length) wallWeapons[wallWeapons.length - 1].zone = zi;
      } else {
        const sp = spotIn(zi, 2, 4, 30, 6);
        addMachine(type, id, sp, zi);
      }
    }
  }
  if (!stations.length) stations.push(stationPos.clone());
  else stationPos.copy(stations[0]);

  // Underground items (Zones 8 & 9, y = -4.2)
  const BY = CONFIG.citadelle.basementY;
  for (const [zi, list] of [[basements.ziCas, basements.casSpots], [basements.ziArs, basements.arsSpots]]) {
    for (const sp of list) {
      const [type, id] = sp.kind.split(':');
      if (type === 'station') {
        const st = addStation(sp.x, sp.z, sp.x, sp.z + 2, BY, sp.yaw);
        st.zone = zi;
      } else if (type === 'wall') {
        const W = CONFIG.weapons[id];
        addWallBuy(id, W.name, W.price, W.ammoPrice, WALL_COLORS[id] || 0xff8833, [sp.x, sp.z], sp.x, sp.z + 2, BY, sp.yaw);
        if (wallWeapons.length) wallWeapons[wallWeapons.length - 1].zone = zi;
      } else {
        addMachine(type, id, [sp.x, sp.z], zi, BY, sp.yaw);
      }
    }
  }

  for (const m of machines) if (m.type === 'box') boxes.push(m);
  function setActiveBox(idx) {
    boxes.forEach((b, i) => {
      const on = i === idx;
      b.active = on;
      b.group.visible = on;
      if (b.boxCol) {
        if (on && !b.boxSegs) {
          const { x, z, w, d, rot, h, y0 } = b.boxCol;
          const c = Math.cos(rot), s = Math.sin(rot);
          const pts = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([px, pz]) => [x + px * c - pz * s, z + px * s + pz * c]);
          b.boxSegs = pts.map((p, k) => collision.addSegment(p[0], p[1], pts[(k + 1) % 4][0], pts[(k + 1) % 4][1], h, y0 ?? -0.3));
          collision.build();
        }
        if (b.boxSegs) for (const sg of b.boxSegs) sg.off = !on;
      }
    });
    for (const ls of lightSources) if (ls.box) ls.off = !ls.box.active;
    lightTimer = 0;
  }
  setActiveBox(0);

  // ------------------------------------------------------------------ 9. Finalize Interiors, KeyBuildings, Levels & Nav
  interiors.finish(scene, collision, lightSources);
  keyBuildings.build();
  for (const s of collision.segs) if (s.y0 === -Infinity) s.y0 = -0.25;
  nav.polys = polygons.filter((p) => !p.room);
  nav.finalize = (b) => keyBuildings.stampNav(nav, b);
  collision.build();
  levels.build();
  levels.buildNavs(NavGrid, collision);
  keyBuildings.afterNavs();

  // Re-build surface nav with doors open then closed, and assign interior room zones
  for (const d of doors) if (!d.area) for (const s of d.segs) s.off = true;
  nav.build();
  for (let iz = 0; iz < nav.nz; iz++) for (let ix = 0; ix < nav.nx; ix++) {
    const x = nav.worldX(ix), z = nav.worldZ(iz);
    if (!inCitadel(x, z) || levels.inHole(x, z)) nav.blocked[nav.idx(ix, iz)] = 1;
  }
  for (const d of doors) {
    if (d.area === 'basement') continue;
    for (const s of d.segs) {
      s.off = false;
      const r = nav.margin + nav.cell;
      const ix0 = Math.max(0, nav.cx(Math.min(s.ax, s.bx) - r)), ix1 = Math.min(nav.nx - 1, nav.cx(Math.max(s.ax, s.bx) + r));
      const iz0 = Math.max(0, nav.cz(Math.min(s.az, s.bz) - r)), iz1 = Math.min(nav.nz - 1, nav.cz(Math.max(s.az, s.bz) + r));
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const i = nav.idx(ix, iz);
        if (nav.blocked[i]) continue;
        const px = nav.worldX(ix), pz = nav.worldZ(iz);
        if (distToSeg(px, pz, s.ax, s.az, s.bx, s.bz) < nav.margin + 0.35) { nav.blocked[i] = 1; d.cells.push(i); }
      }
    }
  }
  // Also populate nav cells for stairwell surface doors
  for (const d of doors) {
    if (d.area !== 'basement') continue;
    for (const s of d.segs) {
      if (s.y0 < -1) continue; // underground tunnel gate uses region nav, not surface nav
      const r = nav.margin + nav.cell;
      const ix0 = Math.max(0, nav.cx(Math.min(s.ax, s.bx) - r)), ix1 = Math.min(nav.nx - 1, nav.cx(Math.max(s.ax, s.bx) + r));
      const iz0 = Math.max(0, nav.cz(Math.min(s.az, s.bz) - r)), iz1 = Math.min(nav.nz - 1, nav.cz(Math.max(s.az, s.bz) + r));
      for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
        const i = nav.idx(ix, iz);
        if (nav.blocked[i]) continue;
        if (distToSeg(nav.worldX(ix), nav.worldZ(iz), s.ax, s.az, s.bx, s.bz) < nav.margin + 0.35) { nav.blocked[i] = 1; d.cells.push(i); }
      }
    }
  }
  nav.invalidate();

  for (const r of interiors.rooms) {
    if (!r.door || r.sealed) continue;
    const a = r.pts[r.door.i], b = r.pts[(r.door.i + 1) % r.pts.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const tm = (r.door.t0 + r.door.t1) / 2, mx = a[0] + (b[0] - a[0]) * tm, mz = a[1] + (b[1] - a[1]) * tm;
    let nx = (b[1] - a[1]) / len, nz = -(b[0] - a[0]) / len;
    if (pointInPoly(mx + nx * 0.3, mz + nz * 0.3, r.pts)) { nx = -nx; nz = -nz; }
    r.outside = [mx + nx * 1.6, mz + nz * 1.6];
    const zi = zoneOfSurface(r.outside[0], r.outside[1]);
    r.zone = zi >= 0 ? zi : 0;
    for (let iz = Math.max(0, nav.cz(r.minZ)); iz <= Math.min(nav.nz - 1, nav.cz(r.maxZ)); iz++) {
      for (let ix = Math.max(0, nav.cx(r.minX)); ix <= Math.min(nav.nx - 1, nav.cx(r.maxX)); ix++) {
        if (!pointInPoly(nav.worldX(ix), nav.worldZ(iz), r.pts)) continue;
        zoneLabelWide[nav.idx(ix, iz)] = r.zone;
      }
    }
  }
  for (const kb of keyBuildings.list) kb.zone = kb.room.zone ?? Math.max(0, zoneOfSurface(kb.foot[0], kb.foot[1]));
  keyBuildings.finishDoors((zi) => CONFIG.sector.zones[zi]?.doorPrice ?? 0);
  keyBuildings.validate(nav);

  // ------------------------------------------------------------------ 10. Zone State & Doors Open/Reset
  const zoneOpen = new Array(NZONES).fill(false);
  zoneOpen[startZone] = true;
  const zoneCenters = Z.zones.map((z, i) => ({
    name: z.name,
    x: seeds[i] ? seeds[i][0] : (i === basements.ziCas ? 4 : 72),
    z: seeds[i] ? seeds[i][1] : (i === basements.ziCas ? -86 : 76),
    area: z.pocket === 'basement' ? 'basement' : 'citadelle',
  }));
  const zoneArea = Z.zones.map((z) => (z.pocket === 'basement' ? 'basement' : 'citadelle'));

  function openDoor(id) {
    const d = doors[id];
    if (!d || d.open) return false;
    d.open = true;
    if (d.interior) {
      d.opened = []; d.opens = d.a; d.name = "l'étage";
      for (const s of d.segs) s.off = true;
      for (const m of d.meshes) { if (!m.userData.origParent && m.parent) m.userData.origParent = m.parent; m.parent?.remove(m); }
      for (const i of d.cells) nav.blocked[i] = 0;
      nav.invalidate();
      if (d.link) { d.link.closed = false; levels.invalidateHops(); }
      lightTimer = 0;
      return true;
    }
    d.opened = [d.a, d.b].filter((z) => z >= 0 && !zoneOpen[z]);
    d.opens = d.opened.length ? d.opened[0] : (d.toZone ?? d.b);
    d.name = ZONE_NAMES[d.opens] || d.name;
    for (const s of d.segs) s.off = true;
    if (d.batched) gateBatch.open(d);
    else for (const m of d.meshes) { if (!m.userData.origParent && m.parent) m.userData.origParent = m.parent; m.parent?.remove(m); }
    for (const i of d.cells) nav.blocked[i] = 0;
    nav.invalidate();
    if (d.a >= 0) zoneOpen[d.a] = true;
    if (d.b >= 0) zoneOpen[d.b] = true;
    if (d.links) { for (const l of d.links) l.closed = false; levels.invalidateHops(); }
    lightTimer = 0;
    return true;
  }

  function resetDoors() {
    zoneOpen.fill(false);
    zoneOpen[startZone] = true;
    let invHops = false;
    for (const d of doors) {
      d.open = false;
      d.opened = [];
      for (const s of d.segs) s.off = false;
      if (!d.batched) {
        for (const m of d.meshes) {
          if (!m.parent && m.userData.origParent) m.userData.origParent.add(m);
        }
      }
      if (d.cells?.length) for (const i of d.cells) nav.blocked[i] = 1;
      if (d.interior && d.link) { d.link.closed = true; invHops = true; }
      if (d.links) { for (const l of d.links) l.closed = true; invHops = true; }
    }
    nav.invalidate();
    if (invHops) levels.invalidateHops();
    gateBatch.reset();
    lightTimer = 0;
  }

  // ------------------------------------------------------------------ 11. Zombie Spawns (Window + Ground + Underground)
  const windowSpawns = [];
  const winGlassGeo = new THREE.PlaneGeometry(1.1, 1.5);
  const winGlowMat = new THREE.MeshBasicMaterial({ color: 0xff9933, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const winGlassMat = new THREE.MeshBasicMaterial({ color: 0x334455, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  for (const [ax, az, bx, bz, nx, nz, count] of facadeSegs) {
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
      const ox = cx + nx * 1.4, oz = cz + nz * 1.4;
      const ix = cx - nx * 1.6, iz = cz - nz * 1.6;
      if (!reachAt(ox, oz) || !inCitadel(ox, oz)) continue;
      const zi = zoneOfSurface(ox, oz);
      if (zi < 0) continue;
      const qg = new THREE.Group();
      qg.position.set(cx + nx * 0.06, 1.4, cz + nz * 0.06);
      qg.rotation.y = Math.atan2(nx, nz);
      const glass = new THREE.Mesh(winGlassGeo, winGlassMat);
      const glow = new THREE.Mesh(winGlassGeo, winGlowMat.clone());
      glow.position.z = 0.01;
      glow.visible = false;
      qg.add(glass, glow);
      scene.add(qg);
      detailCull.addPoint(qg, 1.5);
      qg.userData.warn = (tm) => { glow.visible = true; glow.material.opacity = 0.18 + 0.4 * Math.abs(Math.sin(tm * 13)); };
      qg.userData.broke = () => { glow.visible = false; glow.material.opacity = 0; glass.visible = false; };
      qg.userData.reset = () => { glow.visible = false; glow.material.opacity = 0; glass.visible = true; };
      windowSpawns.push({
        type: 'window',
        index: windowSpawns.length,
        zone: zi,
        outside: new THREE.Vector3(ox, 0, oz),
        inside: new THREE.Vector3(ix, 0, iz),
        center: new THREE.Vector3(cx + nx * 0.06, 1.4, cz + nz * 0.06),
        yaw: Math.atan2(nx, nz),
        nx, nz,
        busyUntil: 0,
        getQuad: () => qg,
      });
    }
  }

  const groundSpawns = [];
  for (let iz = 2; iz < nav.nz - 2; iz += 4) for (let ix = 2; ix < nav.nx - 2; ix += 4) {
    const idx = nav.idx(ix, iz);
    if (!reach[idx] || nav.blocked[idx]) continue;
    const x = nav.worldX(ix), z = nav.worldZ(iz);
    if (levels.inHole(x, z)) continue;
    const zi = zoneLabel[idx];
    if (zi >= 0) groundSpawns.push({ x, z, y: 0, zone: zi });
  }

  function pickWindow(px, pz, minD, maxD, now, allowAnyZone = false, py = 0) {
    if (py < -1.5) return null;
    const cands = [];
    for (const w of windowSpawns) {
      if (!allowAnyZone && !zoneOpen[w.zone]) continue;
      if (w.busyUntil > now) continue;
      const d = Math.hypot(w.outside.x - px, w.outside.z - pz);
      if (d >= minD && d <= maxD) cands.push(w);
    }
    return cands.length ? cands[Math.floor(Math.random() * cands.length)] : null;
  }

  function pickGround(px, pz, minD, maxD, allowAnyZone = false, py = 0) {
    // If target player is underground, strongly prefer underground spawns in open basement zones
    if (py < -1.5) {
      const bg = basements.pickGround(px, pz, Math.min(8, minD), maxD, (zi) => allowAnyZone || !!zoneOpen[zi]);
      if (bg) return bg;
    }
    const cands = [];
    for (const s of groundSpawns) {
      if (!allowAnyZone && !zoneOpen[s.zone]) continue;
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d >= minD && d <= maxD) cands.push(s);
    }
    if (cands.length) {
      const pick = cands[Math.floor(Math.random() * cands.length)];
      return new THREE.Vector3(pick.x, 0, pick.z);
    }
    // Fallback to open basement spawns if surface search fails
    return basements.pickGround(px, pz, 0, maxD * 1.5, (zi) => allowAnyZone || !!zoneOpen[zi]);
  }

  // ------------------------------------------------------------------ 12. 8-PointLight Pool + Sky
  const lightPool = Array.from({ length: 8 }, () => {
    const l = new THREE.PointLight(0xffc670, 0, 18, 1.8);
    scene.add(l);
    return l;
  });
  let lampScale = 1, lightY = 0;
  function assignLights(px, pz) {
    const active = [];
    for (const src of lightSources) {
      if (src.off) continue;
      const dy = (src.y || 0) - lightY;
      const d2 = (src.x - px) ** 2 + (src.z - pz) ** 2 + dy * dy;
      active.push({ src, d2 });
    }
    active.sort((a, b) => a.d2 - b.d2);
    for (let i = 0; i < lightPool.length; i++) {
      const l = lightPool[i], item = active[i];
      if (!item || item.d2 > 60 * 60) { l.intensity = 0; l.userData.src = null; continue; }
      const s = item.src;
      l.color.setHex(s.color);
      l.intensity = (s.base ?? s.intensity ?? 6) * (s.basement ? 1 : lampScale);
      l.distance = s.dist || 16;
      l.position.set(s.x, s.y, s.z);
      l.userData.src = s;
    }
  }

  const sky = new THREE.Group();
  const dome = makeSkyDome(300);
  sky.add(dome.mesh);
  const skyApi = { group: sky, dome: dome.mesh, setGradient: dome.setGradient, setK: dome.setK, setCloud: dome.setCloud, setRidge: dome.setRidge, update: dome.update, stars: null };
  const spArr = [];
  for (let i = 0; i < 400; i++) {
    const th = rnd() * Math.PI * 2, ph = rnd() * 1.2;
    spArr.push(Math.cos(th) * Math.cos(ph) * 290, Math.sin(ph) * 290 + 10, Math.sin(th) * Math.cos(ph) * 290);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(spArr, 3));
  skyApi.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdde6ff, size: 1.4, sizeAttenuation: false, fog: false }));
  sky.add(skyApi.stars);
  sky.scale.setScalar(0.5);
  scene.add(sky);

  // ------------------------------------------------------------------ 13. 2D Map Images (Surface & Basements)
  const MAP_SCALE = 1.2;
  const surfaceMapImg = (() => {
    const W = Math.round(halfX * 2 * MAP_SCALE), H = Math.round(halfZ * 2 * MAP_SCALE);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#060a12'; ctx.fillRect(0, 0, W, H);
    const toPx = (x, z) => [(x + halfX) * MAP_SCALE, (z + halfZ) * MAP_SCALE];
    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(0,229,255,0.04)'; ctx.lineWidth = 1;
    for (let x = -halfX; x <= halfX; x += 40) { const [px] = toPx(x, 0); ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke(); }
    for (let z = -halfZ; z <= halfZ; z += 40) { const [, pz] = toPx(0, z); ctx.beginPath(); ctx.moveTo(0, pz); ctx.lineTo(W, pz); ctx.stroke(); }
    // Citadelle footprint fill with Vauban neon perimeter
    ctx.beginPath();
    citadelPoly.forEach(([x, z], idx) => { const [px, pz] = toPx(x, z); if (!idx) ctx.moveTo(px, pz); else ctx.lineTo(px, pz); });
    ctx.closePath();
    ctx.fillStyle = '#1b222e'; ctx.fill();
    ctx.save();
    ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 10;
    ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    // Buildings
    for (const b of blds) {
      ctx.beginPath();
      b.pts.forEach(([x, z], idx) => { const [px, pz] = toPx(x, z); if (!idx) ctx.moveTo(px, pz); else ctx.lineTo(px, pz); });
      ctx.closePath();
      ctx.fillStyle = '#47433c'; ctx.fill();
      ctx.strokeStyle = '#a89a84'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    // Glowing stairwell entrances (cyan -> Casemates, violet -> Arsenal)
    for (const st of basements.stairEntries) {
      const [x0, z0] = toPx(st.x0, st.z0), [x1, z1] = toPx(st.x1, st.z1);
      const col = st.targetReg === basements.regArs ? '#c060ff' : '#00e5ff';
      ctx.save();
      ctx.shadowColor = col; ctx.shadowBlur = 10;
      ctx.fillStyle = col;
      ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
      ctx.restore();
    }
    return cv;
  })();

  const basementMapImg = new Image();
  basementMapImg.src = basements.buildMapImage(halfX, halfZ, MAP_SCALE);
  let showBasementMap = false;
  const surfaceView = { halfX, halfZ, scale: MAP_SCALE };
  const surfaceCrop = { x0: -220, x1: 230, z0: -250, z1: 280 };
  const basementCrop = { x0: -90, x1: 140, z0: -140, z1: 150 };

  const groundApi = createGround(scene, {
    mesh: groundMesh,
    polys: blds.map((b) => b.pts),
    bounds: { x0: -halfX, z0: -halfZ, w: halfX * 2, h: halfZ * 2 },
    onIsland: (x, z) => inCitadel(x, z) && !levels.inHole(x, z),
  });
  let reliefTimer = 0;
  let neonClock = 0;

  return {
    half: Math.max(halfX, halfZ),
    blockers,
    spawnPoints: [],
    windowSpawns,
    pickWindow,
    pickGround,
    stationPos,
    stations,
    wallWeapons,
    vehicleSpawns: [],
    parkings: [],
    bikeStations: [],
    doors,
    openDoor,
    resetDoors,
    zoneOf,
    startPos,
    nav,
    collision,
    machines,
    boxes,
    setActiveBox,
    zoneNames: ZONE_NAMES,
    zoneCenters,
    startZone,
    sealedPoints: [],
    get mapImage() { return showBasementMap ? basementMapImg : surfaceMapImg; },
    get mapView() { return surfaceView; },
    get mapCrop() { return showBasementMap ? basementCrop : surfaceCrop; },
    get mapTitle() { return showBasementMap ? 'SOUS-SOLS — CASEMATES & ARSENAL' : 'CITADELLE VAUBAN — BESANÇON'; },
    get mapLayerFilter() { return showBasementMap ? 'basement' : 'surface'; },
    mapAt: (_x, _z, y = 0) => { showBasementMap = y < -1.5; },
    gare: null,
    kr: null,
    areaOf: () => 'island',
    logicAreaOf: () => 'island',
    navAt: () => nav,
    regionAt: (x, z, y = 0) => basements.regionAt(x, z, y),
    localArea: 'island',
    setLocalArea: () => {},
    isZoneOpen: (i) => !!zoneOpen[i],
    setZoneOpen: (i, open = true) => { zoneOpen[i] = open; },
    zoneArea,
    cathedral: null,
    levels,
    hdf: null,
    tram: null,
    trams: [],
    vehicles: [],
    lightSources,
    sky: skyApi,
    setLampScale: (k) => { lampScale = k; lightTimer = 0; },
    interiors,
    roomOf: (x, z) => interiors.roomOf(x, z),
    keyBuildings: keyBuildings.list,
    kbAt: keyBuildings.at,
    kbApi: keyBuildings,
    barricades: keyBuildings.windows,
    relief: arch.relief,
    ground: groundApi,
    trees: treesApi,
    terrainY: () => 0,
    floorAt: (x, z, y, out) => levels.floorAt(x, z, y, out),
    collide: (pos, r, out, ignore) => collision.resolve(pos, r, out, ignore),
    rayHit: (ox, oy, oz, dx, dy, dz, maxT, withDyn) => collision.rayHit(ox, oy, oz, dx, dy, dz, maxT, withDyn),
    ceilingAt: (x, z, y) => {
      const bc = basements.ceilingAt(x, z, y);
      if (bc != null) return bc;
      if (y != null && y > 0.5) {
        const kc = keyBuildings.ceilingAt(x, z, y);
        if (kc != null) return kc;
      }
      return interiors.roomOf(x, z) >= 0 ? CONFIG.interiors.height : Infinity;
    },
    update(px, pz, dt, py) {
      sky.position.set(px, 0, pz);
      keyBuildings.update(px, pz);
      if (waterNormal) { waterNormal.offset.x += dt * 0.004; waterNormal.offset.y += dt * 0.0025; }
      neonClock += dt;
      for (let i = 0; i < mats.pulseMaterials.length; i++) {
        const p = mats.pulseMaterials[i];
        p.mat.emissiveIntensity = p.base + Math.sin(neonClock * p.hz * Math.PI * 2) * p.amp;
      }
      lightTimer -= dt;
      if (py != null) lightY = py;
      if (lightTimer <= 0) { lightTimer = 0.4; assignLights(px, pz); }
      reliefTimer -= dt;
      if (reliefTimer <= 0) { reliefTimer = 0.25; arch.relief.update(px, pz); interiors.update(px, pz); }
      detailCull.update(px, pz, scene.fog.density, detailCull.camera);
    },
    mapName: 'Citadelle Vauban, Besançon',
    basements,
  };
}
