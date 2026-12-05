import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { initMeshOpt } from '../meshOpt.js';
import { seeded } from '../rng.js';
import { Collision } from '../collision.js';
import { NavGrid } from '../nav.js';
import { Levels } from '../levels.js';
import { computeIsland, stitchRings } from '../island.js';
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
import { buildCitadelleDecorations } from './decorations.js';
import { BESANCON_BRIDGES, stampBridgeStubsIntoIsland, RAMP_PATH, buildDowntownAndUpgrades } from './downtown.js';
import { installCustomTerrain, terrainY, patchObject, tessellate } from '../terrain.js';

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

const NAV_CELL = 1.0, NAV_MARGIN = 0.56;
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

  // Natural island flood-fill delimited by Le Doubs river loop + short neck seal south of Citadelle
  const islandWater = [
    ...data.water,
    { line: true, width: 22, pts: [[-160, 285], [60, 295], [380, 250]] },
  ];
  const isl = computeIsland({ half: halfX, halfZ, water: islandWater }, -542, -585, 3);
  stampBridgeStubsIntoIsland(isl);
  const inBoucle = (x, z) => {
    const i = Math.floor((x + isl.hx) / isl.cell), j = Math.floor((z + isl.hz) / isl.cell);
    return i >= 0 && j >= 0 && i < isl.nx && j < isl.nz && isl.island[j * isl.nx + i] === 1;
  };
  const inRawWater = (x, z) => {
    const i = Math.floor((x + isl.hx) / isl.cell), j = Math.floor((z + isl.hz) / isl.cell);
    return i >= 0 && j >= 0 && i < isl.nx && j < isl.nz && isl.rawWater[j * isl.nx + i] === 1;
  };
  const inPlayable = (x, z) => inCitadel(x, z) || inBoucle(x, z);

  // Install Besançon multi-elevation heightmap:
  // Citadelle plateau = 0.0 m (flat for exact basements/stairs),
  // monotonic downhill ramp along Rue des Fusillés (0 -> -16 m),
  // steep rocky cliff around other Citadelle flanks (0 -> -16 m over 42 m),
  // entire Boucle = -16.0 m, sunken Doubs riverbed = -18.8 m (below WATER_Y = -17.4 m)!
  const DOWNTOWN_Y = CONFIG.citadelle.downtownY ?? -16.0;
  const WATER_Y = CONFIG.citadelle.waterY ?? -17.4;
  {
    const thX = Math.max(halfX + 80, 1600), thZ = Math.max(halfZ + 80, 1600), tCell = 6;
    const tNx = Math.round((thX * 2) / tCell), tNz = Math.round((thZ * 2) / tCell);
    const th = new Float32Array(tNx * tNz);
    const smooth = (t) => t * t * (3 - 2 * t);
    const cEdges = citadelPoly.map((p, i) => {
      const q = citadelPoly[(i + 1) % citadelPoly.length];
      return [p[0], p[1], q[0], q[1]];
    });
    const rampPts = [[-238.5, -205.7], ...RAMP_PATH.slice(3, 8)];
    const rampCum = [0];
    for (let i = 1; i < rampPts.length; i++) {
      rampCum.push(rampCum[i - 1] + Math.hypot(rampPts[i][0] - rampPts[i - 1][0], rampPts[i][1] - rampPts[i - 1][1]));
    }
    const rampTotal = rampCum[rampCum.length - 1] || 1;
    const onBridgeHead = (x, z) => BESANCON_BRIDGES.some((br) => {
      const [ax, az] = br.a, [bx, bz] = br.b;
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (len * len)));
      const s = t * len;
      if (s > (br.cutoffS ?? 20) + 4) return false;
      return Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < br.w * 0.5 + 5;
    });
    for (let iz = 0; iz < tNz; iz++) {
      const z = (iz + 0.5) * tCell - thZ;
      for (let ix = 0; ix < tNx; ix++) {
        const x = (ix + 0.5) * tCell - thX;
        if (inCitadel(x, z)) { th[iz * tNx + ix] = 0; continue; }
        let dMin = Infinity;
        for (let k = 0; k < cEdges.length; k++) {
          const e = cEdges[k];
          const d = distToSeg(x, z, e[0], e[1], e[2], e[3]);
          if (d < dMin) dMin = d;
        }
        const baseY = DOWNTOWN_Y * smooth(Math.max(0, Math.min(1, (dMin - 3) / 42)));
        let y = baseY;
        if (x > -320 && x < 20 && z > -440 && z < -180) {
          let bestD = Infinity, bestArc = 0;
          for (let i = 0; i < rampPts.length - 1; i++) {
            const ax = rampPts[i][0], az = rampPts[i][1];
            const bx = rampPts[i + 1][0], bz = rampPts[i + 1][1];
            const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
            const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
            const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
            if (d < bestD) { bestD = d; bestArc = rampCum[i] + t * Math.sqrt(l2); }
          }
          if (bestD < 36) {
            const u = Math.max(0, Math.min(1, bestArc / rampTotal));
            const rampY = DOWNTOWN_Y * smooth(u);
            const wCorridor = smooth(Math.max(0, Math.min(1, 1 - (bestD - 10) / 26)));
            const wWall = smooth(Math.max(0, Math.min(1, (dMin - 2) / 10)));
            const w = wCorridor * wWall;
            y = baseY * (1 - w) + rampY * w;
          }
        }
        // Carve sunken riverbed for Le Doubs & Bassin de la Gare d'Eau (keep bridgehead approaches flush!)
        if (!inBoucle(x, z) && inRawWater(x, z) && !onBridgeHead(x, z)) {
          y = Math.min(y, WATER_Y - 1.4);
        }
        th[iz * tNx + ix] = y;
      }
    }
    installCustomTerrain({ h: th, nx: tNx, nz: tNz, hx: thX, hz: thZ, cell: tCell, water: WATER_Y });
  }

  const collision = new Collision(halfX, halfZ);
  const levels = new Levels();
  const blockers = [];
  const polygons = [];
  const lightSources = [];
  const props = createProps();

  // ------------------------------------------------------------------ 1. Ground & Le Doubs River
  const GROUND_W = halfX * 2 + 80, GROUND_H = halfZ * 2 + 80, GROUND_TILE = 2.4;
  const groundMat = new THREE.MeshStandardMaterial({
    map: cobble.map, normalMap: cobble.normalMap, roughnessMap: cobble.roughnessMap,
    color: 0x938d7e, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.92,
  });
  let groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_W, GROUND_H, 128, 128), groundMat);
  {
    const uv = groundMesh.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * GROUND_W) / GROUND_TILE, (uv.getY(i) * GROUND_H) / GROUND_TILE);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    groundMesh.frustumCulled = false;
    scene.add(groundMesh);
  }
  const cutGroundHoles = (polys) => {
    if (!polys.length) return;
    const hw = GROUND_W / 2, hh = GROUND_H / 2;
    const shape = new THREE.Shape([[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const poly of polys) shape.holes.push(new THREE.Path(poly.map(([x, z]) => new THREE.Vector2(x, -z))));
    let geo = new THREE.ShapeGeometry(shape);
    geo = tessellate(geo, 24);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + hw) / GROUND_TILE, (pos.getY(i) + hh) / GROUND_TILE);
    groundMesh.geometry.dispose();
    groundMesh.geometry = geo;
  };

  // Water: Le Doubs river loop, Canal & Bassin de la Gare d'Eau (polygons + continuous river ribbons at WATER_Y)
  let waterNormal = null;
  {
    waterNormal = rippleNormalMap();
    waterNormal.repeat.set(1 / 6, 1 / 6);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0f2d42, roughness: 0.08, metalness: 0.58, normalMap: waterNormal, normalScale: new THREE.Vector2(0.65, 0.65),
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const pos = [], idx = [], uvs = [];
    const addTri = (a, b, c) => {
      const base = pos.length / 3;
      pos.push(a[0], WATER_Y, a[1], b[0], WATER_Y, b[1], c[0], WATER_Y, c[1]);
      uvs.push(a[0], a[1], b[0], b[1], c[0], c[1]);
      idx.push(base, base + 2, base + 1);
    };
    for (const w of data.water) {
      if (!w.line) {
        const pts = cleanRing(w.pts);
        if (pts.length < 3) continue;
        try {
          for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
            addTri(pts[a], pts[b], pts[c]);
          }
        } catch {}
      } else if (w.pts?.length >= 2) {
        const hw = (w.width || 16) * 0.5;
        for (let k = 0; k + 1 < w.pts.length; k++) {
          const [ax, az] = w.pts[k], [bx, bz] = w.pts[k + 1];
          const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
          if (l < 0.2) continue;
          const nx = (-dz / l) * hw, nz = (dx / l) * hw;
          addTri([ax + nx, az + nz], [ax - nx, az - nz], [bx - nx, bz - nz]);
          addTri([ax + nx, az + nz], [bx - nx, bz - nz], [bx + nx, bz + nz]);
        }
      }
    }
    if (pos.length) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      wg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      wg.setIndex(idx);
      wg.computeVertexNormals();
      const wm = new THREE.Mesh(wg, waterMat);
      wm.userData.noTerrain = true;
      wm.frustumCulled = false;
      wm.receiveShadow = true;
      scene.add(wm);
    }
  }

  // ------------------------------------------------------------------ 2. Roads, Gatehouse Passages & Buildings Filtering
  const surfacePaths = (data.roads || []).filter((r) => !r.tunnel && (r.layer ?? 0) >= 0);

  const blds = [];
  const bgBlds = [];
  for (const b of data.buildings || []) {
    const bt = b.tags || {};
    if (bt.wall === 'no' || bt.building === 'roof' || bt.building === 'bridge' || bt.building === 'carport') continue;
    if (parseFloat(bt.min_height || '0') >= 2.2 || parseFloat(bt['building:min_level'] || '0') >= 1) continue;
    // Porte Noire is rendered as a bespoke walkable Gallo-Roman triumphal arch in downtown.js
    if ((b.name || '').toLowerCase().includes('porte noire')) continue;
    const h = b.ignH ?? b.h ?? 9.5;
    if (h < 1.2) continue;
    const pts = cleanRing(b.pts);
    if (pts.length < 3 || Math.abs(polyArea(pts)) < 18) continue;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    if (inPlayable(cx, cz)) {
      blds.push({ ...b, pts, cx, cz, h, inCitadel: inCitadel(cx, cz) });
    } else if (cx > -1430 && cx < 390 && cz > -1440 && cz < 320) {
      // Keep opposite-bank waterfront skyline across Le Doubs (within ~95 m of the Boucle) without wasting draw calls on distant suburbs
      let nearRiver = false;
      for (const [ox, oz] of [[90, 0], [-90, 0], [0, 90], [0, -90], [65, 65], [-65, 65], [65, -65], [-65, -65]]) {
        if (inBoucle(cx + ox, cz + oz)) { nearRiver = true; break; }
      }
      if (nearRiver) bgBlds.push({ ...b, pts, cx, cz, h });
    }
  }

  const insideBuilding = (x, z) => {
    for (const b of blds) if (pointInPoly(x, z, b.pts)) return true;
    return false;
  };

  // Stitch consecutive road/tunnel fragments so OSM passages terminating right on a facade edge stay continuous
  const stitchedPaths = [];
  {
    const segRoutes = (data.roads || []).filter((r) => (r.layer ?? 0) >= 0 && r.pts?.length >= 2);
    const used = new Uint8Array(segRoutes.length);
    const samePt = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.2;
    for (let s = 0; s < segRoutes.length; s++) {
      if (used[s]) continue;
      used[s] = 1;
      let chain = segRoutes[s].pts.slice();
      const width = segRoutes[s].width || (segRoutes[s].type === 'service' ? 4.2 : 3.4);
      let extended = true;
      while (extended) {
        extended = false;
        for (let k = 0; k < segRoutes.length; k++) {
          if (used[k]) continue;
          const p = segRoutes[k].pts;
          if (samePt(chain[chain.length - 1], p[0])) { chain.push(...p.slice(1)); used[k] = 1; extended = true; }
          else if (samePt(chain[chain.length - 1], p[p.length - 1])) { chain.push(...p.slice(0, -1).reverse()); used[k] = 1; extended = true; }
          else if (samePt(chain[0], p[p.length - 1])) { chain = [...p.slice(0, -1), ...chain]; used[k] = 1; extended = true; }
          else if (samePt(chain[0], p[0])) { chain = [...p.slice(1).reverse(), ...chain]; used[k] = 1; extended = true; }
        }
      }
      stitchedPaths.push({ pts: chain, width });
    }
  }

  // Synthesize enclosed vaulted gatehouse passages where footpaths cross completely through gatehouse buildings (incl. Porte Noire!)
  const gatehousePassages = [];
  for (const r of stitchedPaths) {
    const samples = [];
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      if (l < 0.05) continue;
      const steps = Math.max(1, Math.ceil(l / 0.65));
      for (let k = i === 0 ? 0 : 1; k <= steps; k++) {
        const t = k / steps;
        const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
        samples.push([px, pz, inPlayable(px, pz) && insideBuilding(px, pz)]);
      }
    }
    let i = 0;
    while (i < samples.length) {
      if (!samples[i][2]) { i++; continue; }
      let j = i;
      while (j < samples.length && samples[j][2]) j++;
      if (i > 0 && j < samples.length) {
        const iOut = i - 2 >= 0 && !samples[i - 2][2] ? i - 2 : i - 1;
        const jOut = j + 1 < samples.length && !samples[j + 1][2] ? j + 1 : j;
        const entry = samples[iOut], exit = samples[jOut];
        const span = Math.hypot(exit[0] - entry[0], exit[1] - entry[1]);
        if (span >= 1.8 && span <= 28) {
          const pts = [[entry[0], entry[1]]];
          for (let k = i; k < j; k += 2) pts.push([samples[k][0], samples[k][1]]);
          pts.push([exit[0], exit[1]]);
          gatehousePassages.push({ pts, width: Math.max(3.6, r.width || 4.0) });
        }
      }
      i = j;
    }
  }

  // Extend explicit OSM passages slightly past exterior facade vertices when safe (outside buildings)
  const extendedExplicitPassages = (data.passages || []).map((p) => {
    const pts = p.pts ? p.pts.map((pt) => [pt[0], pt[1]]) : [];
    if (pts.length >= 2) {
      const a = pts[0], b = pts[1], l0 = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l0 > 0.2) {
        const ex = a[0] - ((b[0] - a[0]) / l0) * 1.4, ez = a[1] - ((b[1] - a[1]) / l0) * 1.4;
        if (!insideBuilding(ex, ez) && inPlayable(ex, ez)) pts.unshift([ex, ez]);
      }
      const n = pts.length, c = pts[n - 2], d = pts[n - 1], l1 = Math.hypot(d[0] - c[0], d[1] - c[1]);
      if (l1 > 0.2) {
        const ex = d[0] + ((d[0] - c[0]) / l1) * 1.4, ez = d[1] + ((d[1] - c[1]) / l1) * 1.4;
        if (!insideBuilding(ex, ez) && inPlayable(ex, ez)) pts.push([ex, ez]);
      }
    }
    return { ...p, pts };
  });

  // Passages (explicit building_passage tunnels + courtyard gatehouse crossings)
  const passages = preparePassages([...extendedExplicitPassages, ...gatehousePassages]);
  const { axisInside } = passages;

  // ------------------------------------------------------------------ 3. Vauban Limestone PBR Ramparts, Battlements & Neon Archways
  const mats = createCitadelleMaterials(renderer);
  const rampartGroup = new THREE.Group();
  rampartGroup.name = 'citadelle_ramparts';
  scene.add(rampartGroup);
  const rampartBatch = createStaticBatcher();

  // Outer perimeter Vauban ramparts (citadelPoly — 7.5 m tall + crenelated merlons, with ONE framed 8.2 m Porte de la Ville exit to Centre-Ville)
  const RH = CONFIG.citadelle.rampartH || 7.5;
  const CITY_GATE = { x: -238.5, z: -205.7, halfW: 4.1 };
  for (let i = 0; i < citadelPoly.length; i++) {
    const [ax, az] = citadelPoly[i], [bx, bz] = citadelPoly[(i + 1) % citadelPoly.length];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const ry = -Math.atan2(dz, dx);
    // Check if this outer rampart segment crosses the Porte de la Ville exit to Centre-Ville
    let runs = [[0, 1]];
    if (distToSeg(CITY_GATE.x, CITY_GATE.z, ax, az, bx, bz) < 3.0) {
      const tGate = Math.max(0, Math.min(1, ((CITY_GATE.x - ax) * dx + (CITY_GATE.z - az) * dz) / (len * len)));
      const ht = Math.min(0.45, CITY_GATE.halfW / len);
      runs = [];
      if (tGate - ht > 0.01) runs.push([0, tGate - ht]);
      if (tGate + ht < 0.99) runs.push([tGate + ht, 1]);
    }
    for (const [t0, t1] of runs) {
      const sx = ax + dx * t0, sz = az + dz * t0, ex = ax + dx * t1, ez = az + dz * t1;
      const segLen = Math.hypot(ex - sx, ez - sz);
      if (segLen < 0.2) continue;
      const mx = (sx + ex) / 2, mz = (sz + ez) / 2;
      rampartBatch.box(mats.rampart, mx, RH / 2, mz, segLen + 0.4, RH, 1.85, ry, 3.6);
      rampartBatch.box(mats.coping, mx, 0.45, mz, segLen + 0.5, 0.9, 2.2, ry, 3.0);
      rampartBatch.box(mats.coping, mx, RH + 0.18, mz, segLen + 0.55, 0.36, 2.15, ry, 3.0);
      if (segLen >= 6) {
        const mCount = Math.floor(segLen / 5.2);
        for (let k = 0; k < mCount; k++) {
          const t = (k + 0.5) / mCount;
          const px = sx + (ex - sx) * t, pz = sz + (ez - sz) * t;
          rampartBatch.box(mats.rampart, px, RH + 0.85, pz, 2.4, 0.98, 1.5, ry, 2.6);
          rampartBatch.box(mats.coping, px, RH + 1.4, pz, 2.55, 0.16, 1.65, ry, 2.4);
        }
      }
      collision.addSegment(sx, sz, ex, ez, Infinity, -0.25, 'wall');
    }
    // Corner bastion neon beacon strip at major vertices
    if (i % 3 === 0) {
      rampartBatch.box(mats.iron, ax, RH + 1.1, az, 0.55, 1.8, 0.55);
      rampartBatch.box(mats.neonCyan, ax, RH + 1.85, az, 0.62, 0.22, 0.62);
    }
  }

  // Internal walls (city_wall, wall, retaining_wall) with automatic 5.6 m framed openings where footpaths or tunnels cross
  const wallCuttingPaths = [
    ...(data.roads || []).filter((r) => (r.layer ?? 0) >= 0),
    ...(data.passages || []),
    ...gatehousePassages,
  ];
  const internalWallCuts = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.5) return [];
    const cuts = [];
    for (const r of wallCuttingPaths) {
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
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (!inPlayable(mx, mz)) continue;
      // Keep Boucle quays & bridges open (marching-squares renders clean 1.15 m riverfront quay parapets along Le Doubs)
      if (!inCitadel(mx, mz)) continue;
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
      // Frame EVERY cut opening (city_wall, wall, retaining_wall) with solid stone jamb pilasters + arch lintel / wrought-iron overhead beam
      for (const [c0, c1] of cuts) {
        const clen = (c1 - c0) * len;
        if (clen < 1 || clen > 9) continue;
        const sx = ax + dx * c0, sz = az + dz * c0, ex = ax + dx * c1, ez = az + dz * c1;
        const gmx = (sx + ex) / 2, gmz = (sz + ez) / 2;
        rampartBatch.box(mats.coping, sx, h / 2, sz, 0.56, h, thick + 0.28, ry, 2.4);
        rampartBatch.box(mats.coping, ex, h / 2, ez, 0.56, h, thick + 0.28, ry, 2.4);
        rampartBatch.box(mats.coping, sx, h + 0.22, sz, 0.68, 0.18, thick + 0.4, ry, 2.2);
        rampartBatch.box(mats.coping, ex, h + 0.22, ez, 0.68, 0.18, thick + 0.4, ry, 2.2);
        if (w.kind === 'city_wall') {
          rampartBatch.box(mats.rampart, gmx, h - 0.65, gmz, clen + 0.3, 1.3, thick, ry, 2.8);
          rampartBatch.box(mats.coping, gmx, h + 0.14, gmz, clen + 0.45, 0.28, thick + 0.3, ry, 2.4);
          rampartBatch.box(mats.neonAmber, gmx, h - 1.33, gmz, clen - 0.4, 0.08, 0.14, ry);
          lightSources.push({ x: gmx, y: h - 1.5, z: gmz, color: 0xffaa44, intensity: 7.5, dist: 16, base: 7.5 });
        } else {
          // Framed wrought-iron gateway archway over non-city_wall openings
          const archTop = Math.max(h + 0.2, 3.15);
          rampartBatch.box(mats.iron, sx, archTop / 2, sz, 0.14, archTop, 0.14, ry);
          rampartBatch.box(mats.iron, ex, archTop / 2, ez, 0.14, archTop, 0.14, ry);
          rampartBatch.box(mats.iron, gmx, archTop, gmz, clen + 0.25, 0.18, 0.18, ry);
          rampartBatch.box(mats.neonAmber, gmx, archTop - 0.11, gmz, clen - 0.3, 0.05, 0.1, ry);
        }
      }
    }
  }

  // Marching-squares riverfront quay parapets along Le Doubs & Bassin de la Gare d'Eau (100% visible, zero invisible walls!)
  {
    const { cell, nx, nz, hx, hz } = isl;
    const val = (i, j) => (i >= 0 && j >= 0 && i < nx && j < nz && isl.island[j * nx + i] === 1 ? 1 : 0);
    const isWaterCell = (i, j) => i < 0 || j < 0 || i >= nx || j >= nz || isl.rawWater[j * nx + i] === 1;
    const SEGS = {
      1: [['L', 'B']], 2: [['B', 'R']], 3: [['L', 'R']], 4: [['T', 'R']], 5: [['L', 'T'], ['B', 'R']],
      6: [['T', 'B']], 7: [['L', 'T']], 8: [['L', 'T']], 9: [['T', 'B']], 10: [['T', 'R'], ['L', 'B']],
      11: [['T', 'R']], 12: [['L', 'R']], 13: [['B', 'R']], 14: [['L', 'B']],
    };
    for (let j = -1; j < nz; j++) {
      for (let i = -1; i < nx; i++) {
        const a = val(i, j), b = val(i + 1, j), c = val(i + 1, j + 1), d = val(i, j + 1);
        const k = a * 8 + b * 4 + c * 2 + d;
        if (k === 0 || k === 15) continue;
        const x0 = (i + 0.5) * cell - hx, z0 = (j + 0.5) * cell - hz, x1 = x0 + cell, z1 = z0 + cell;
        const P = { T: [(x0 + x1) / 2, z0], R: [x1, (z0 + z1) / 2], B: [(x0 + x1) / 2, z1], L: [x0, (z0 + z1) / 2] };
        const water = (!a && isWaterCell(i, j)) || (!b && isWaterCell(i + 1, j)) || (!c && isWaterCell(i + 1, j + 1)) || (!d && isWaterCell(i, j + 1));
        for (const [u, v] of SEGS[k]) {
          const [ax, az] = P[u], [bx, bz] = P[v];
          const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
          if (inCitadel(mx, mz)) continue;
          const len = Math.hypot(bx - ax, bz - az);
          if (len < 0.2) continue;
          const ry = -Math.atan2(bz - az, bx - ax);
          if (water) {
            // Visible Besançon limestone river quay parapet (1.15 m tall — bullets fire cleanly over it!)
            collision.addSegment(ax, az, bx, bz, 1.15, -0.25, 'wall');
            rampartBatch.box(mats.rampart, mx, 0.56, mz, len + 0.3, 1.12, 0.5, ry, 2.4);
            rampartBatch.box(mats.coping, mx, 1.16, mz, len + 0.35, 0.16, 0.6, ry, 2.2);
          } else {
            // Visible military quarantine barrier on non-water edges (e.g. south Citadelle neck)
            collision.addSegment(ax, az, bx, bz, 3.0, -0.25, 'wall');
            rampartBatch.box(mats.coping, mx, 0.55, mz, len + 0.25, 1.1, 0.58, ry, 2.4);
            rampartBatch.box(mats.iron, mx, 1.85, mz, len + 0.25, 1.5, 0.14, ry);
          }
        }
      }
    }
    // Tall collision segment across each mid-bridge quarantine checkpoint (matches the visible steel gate in downtown.js)
    for (const br of BESANCON_BRIDGES) {
      const [ax, az] = br.a, [bx, bz] = br.b;
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len, px = -uz, pz = ux;
      const cs = br.cutoffS ?? Math.min(len * 0.35, 22);
      const qx = ax + ux * cs, qz = az + uz * cs;
      const hw = br.w * 0.5;
      collision.addSegment(qx - px * hw, qz - pz * hw, qx + px * hw, qz + pz * hw, 3.2, -0.25, 'wall');
    }
  }

  const rampartMeshes = rampartBatch.build(rampartGroup, {
    castShadowMats: new Set([mats.rampart]),
    receiveShadowMats: new Set([mats.rampart, mats.coping]),
  });
  for (const m of rampartMeshes) m.frustumCulled = false;

  // ------------------------------------------------------------------ 4. Citadelle & La Boucle Buildings + Key Buildings + Interiors
  // Cut building facades ONLY for true under-building passages (never random footpath cuts into non-room hollow buildings!)
  const cutsAt = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    return len >= 0.05 ? cutIntervals(passages, ax, az, bx, bz, axisInside) : [];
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
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const onCitadel = inCitadel(cx, cz);
    // Only allow interiors on flat Citadelle plateau OR flat downtown Besançon (keep Boucle selective so draw calls & RAM stay well under budget)
    if (!onCitadel) {
      if (terrainY(cx, cz) > DOWNTOWN_Y + 0.8) return null;
      if (area < 180 || area > 580 || dHash(cx, cz) > 0.045) return null;
    }
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      if (cutsAt(ax, az, bx, bz).length > 0) return null;
    }
    let best = null, bestS = -1;
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < IN.door + 1.4) continue;
      const ux = dx / len, uz = dz / len, mx = (ax + bx) / 2, mz = (az + bz) / 2;
      let nx = uz, nz = -ux;
      if (pointInPoly(mx + nx * 0.3, mz + nz * 0.3, pts)) { nx = -nx; nz = -nz; }
      const free = (s, d) => { const x = mx + ux * s + nx * d, z = mz + uz * s + nz * d; return !insideBuilding(x, z) && inPlayable(x, z); };
      if (!free(0, 1.5) || !free(0, 3.8) || !free(-IN.door / 2, 1.2) || !free(IN.door / 2, 1.2)) continue;
      if (distToPassage(passages, mx, mz) < 4) continue;
      const t0 = 0.5 - IN.door / 2 / len, t1 = 0.5 + IN.door / 2 / len;
      if (cutsAt(ax, az, bx, bz).some(([c0, c1]) => c1 > t0 - 0.05 && c0 < t1 + 0.05)) continue;
      const sc = len + dHash(mx, mz) * 2;
      if (sc > bestS) { bestS = sc; best = { i, t0, t1 }; }
    }
    return best;
  };

  keyBuildings.pick({
    blds,
    chooseDoor,
    polyArea,
    streetFree: (x, z) => !insideBuilding(x, z) && inPlayable(x, z),
    cutsAt,
    skip: (k) => (blds[k].tags?.amenity === 'place_of_worship') || blds[k].id === 234274744 || blds[k].id === 32460887 || (!blds[k].inCitadel && terrainY(blds[k].cx, blds[k].cz) > DOWNTOWN_Y + 0.8),
  });

  const facadeSegs = [];
  const roomQueue = [];
  const doorTrimBatch = createStaticBatcher();
  for (const [k, bld] of blds.entries()) {
    const pts = bld.pts;
    const door = chooseDoor(pts, bld.h);
    polygons.push({ pts, room: !!door });
    const edgeCuts = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      const cuts = cutsAt(ax, az, bx, bz);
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
      if (door && door.i === i) {
        // Exterior stone doorway frame + porch light around every walkable building entrance
        const p0x = ax + dx * door.t0, p0z = az + dz * door.t0;
        const p1x = ax + dx * door.t1, p1z = az + dz * door.t1;
        const dw = Math.hypot(p1x - p0x, p1z - p0z);
        const mx = (p0x + p1x) / 2, mz = (p0z + p1z) / 2;
        const ry = -Math.atan2(dz, dx);
        let nx = dz / len, nz = -dx / len;
        if (pointInPoly(mx + nx * 0.3, mz + nz * 0.3, pts)) { nx = -nx; nz = -nz; }
        const dh = IN.doorHeight || 2.85;
        doorTrimBatch.box(mats.coping, p0x + nx * 0.14, dh / 2, p0z + nz * 0.14, 0.24, dh, 0.32, ry, 1.8);
        doorTrimBatch.box(mats.coping, p1x + nx * 0.14, dh / 2, p1z + nz * 0.14, 0.24, dh, 0.32, ry, 1.8);
        doorTrimBatch.box(mats.coping, mx + nx * 0.16, dh + 0.16, mz + nz * 0.16, dw + 0.52, 0.32, 0.38, ry, 1.8);
        doorTrimBatch.box(mats.oakDark, mx + nx * 0.08, 0.03, mz + nz * 0.08, dw + 0.1, 0.06, 0.28, ry);
        doorTrimBatch.box(mats.neonAmber, mx + nx * 0.22, dh + 0.04, mz + nz * 0.22, dw - 0.1, 0.05, 0.08, ry);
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
  for (const dm of doorTrimBatch.build(scene, { receiveShadowMats: new Set([mats.coping]) })) dm.frustumCulled = false;
  for (const q of roomQueue) interiors.addRoom(q.pts, q.edgeCuts, q.door);
  keyBuildings.prepare();

  // Valley buildings outside Citadelle walls (visual backdrop only)
  for (const bld of bgBlds) {
    arch.building(bld.pts, bld.tags || {}, bld.h, () => [], { inSector: false, shop: false, ignH: bld.ignH, style: 'plaster' });
  }
  arch.finish(scene);

  // Enclosed under-building passages (floor-level side walls + ceiling + warm lighting, zero hollow building voids!)
  const passageRuns = insideRuns(passages, insideBuilding);
  {
    const pos = [], nor = [], uv = [], idx = [];
    const quad = (p0, p1, p2, p3, n, u0, u1, v0, v1) => {
      const base = pos.length / 3;
      pos.push(...p0, ...p1, ...p2, ...p3);
      for (let k = 0; k < 4; k++) nor.push(...n);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (const r of passageRuns) {
      const P = r.pts, hw = r.hw;
      let dist = 0;
      const sides = { L: [], R: [] };
      for (let k = 0; k < P.length; k++) {
        const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)];
        const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        const nx = -dz / l, nz = dx / l;
        sides.L.push([P[k][0] + nx * hw, P[k][1] + nz * hw, nx, nz]);
        sides.R.push([P[k][0] - nx * hw, P[k][1] - nz * hw, -nx, -nz]);
      }
      for (let k = 0; k + 1 < P.length; k++) {
        const seg = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]);
        const u0 = dist / 2, u1 = (dist + seg) / 2;
        dist += seg;
        for (const side of ['L', 'R']) {
          const a = sides[side][k], b = sides[side][k + 1];
          collision.addSegment(a[0], a[1], b[0], b[1], PASSAGE_H, -0.25, 'wall');
          quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], PASSAGE_H, b[1]], [a[0], PASSAGE_H, a[1]], [-a[2], 0, -a[3]], u0, u1, 0, PASSAGE_H / 2);
        }
        const l0 = sides.L[k], l1 = sides.L[k + 1], r0 = sides.R[k], r1 = sides.R[k + 1];
        quad([l0[0], PASSAGE_H, l0[1]], [l1[0], PASSAGE_H, l1[1]], [r1[0], PASSAGE_H, r1[1]], [r0[0], PASSAGE_H, r0[1]], [0, -1, 0], u0, u1, 0, hw);
      }
      const mid = P[Math.floor(P.length / 2)];
      lightSources.push({ x: mid[0], y: PASSAGE_H - 0.4, z: mid[1], color: 0xffb867, intensity: 9, dist: 10 });
    }
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeBoundingSphere();
      const passMat = new THREE.MeshStandardMaterial({
        map: mats.rampart.map, normalMap: mats.rampart.normalMap, color: 0xb0a48e, roughness: 0.9, side: THREE.DoubleSide,
      });
      const m = new THREE.Mesh(g, passMat);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      scene.add(m);

      // Frame entrance and exit mouths of every gatehouse tunnel with stone jambs + lintel
      const portalBatch = createStaticBatcher();
      for (const r of passageRuns) {
        const P = r.pts, hw = r.hw;
        if (P.length < 2) continue;
        for (const [endPt, adjPt] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) {
          const dx = adjPt[0] - endPt[0], dz = adjPt[1] - endPt[1], len = Math.hypot(dx, dz) || 1;
          const nx = -dz / len, nz = dx / len;
          const ry = -Math.atan2(nz, nx); // align box local X across tunnel width (nx, nz)
          for (const side of [-1, 1]) {
            const jx = endPt[0] + nx * side * (hw + 0.14), jz = endPt[1] + nz * side * (hw + 0.14);
            portalBatch.box(mats.coping, jx, PASSAGE_H / 2, jz, 0.36, PASSAGE_H, 0.42, ry, 2.2);
          }
          portalBatch.box(mats.coping, endPt[0], PASSAGE_H + 0.18, endPt[1], hw * 2 + 0.65, 0.36, 0.46, ry, 2.2);
          portalBatch.box(mats.neonAmber, endPt[0], PASSAGE_H + 0.02, endPt[1], hw * 2 - 0.15, 0.05, 0.12, ry);
        }
      }
      for (const pm of portalBatch.build(scene, { receiveShadowMats: new Set([mats.coping]) })) pm.frustumCulled = false;
    }
  }

  // Set finite y0 = -0.25 on ALL surface collision segments before adding underground basements!
  for (const s of collision.segs) if (s.y0 === -Infinity) s.y0 = -0.25;

  // ------------------------------------------------------------------ 5. Trees (fixed th field so every trunk collision has a real visible tree!)
  const treesList = [];
  for (const [tx, tz] of data.trees || []) {
    if (!inPlayable(tx, tz) || inRawWater(tx, tz) || insideBuilding(tx, tz)) continue;
    // Skip trees near stairwell holes
    if (Math.hypot(tx + 47, tz + 99) < 12 || Math.hypot(tx - 91, tz - 44) < 10 || Math.hypot(tx - 75, tz - 106) < 10) continue;
    if (treesList.some((o) => Math.hypot(o.x - tx, o.z - tz) < 3.5)) continue;
    treesList.push({ x: tx, z: tz, th: 2.3 + rnd() * 1.4 });
    collision.addCircle(tx, tz, 0.35, 4, -0.25, 'prop');
    if (treesList.length >= 650) break;
  }
  const barkMat = new THREE.MeshStandardMaterial({ map: barkP.map, normalMap: barkP.normalMap, color: 0x6b5c4d, roughness: 0.95 });
  const treesApi = createTrees(scene, treesList, barkMat);
  {
    const origSetMode = treesApi.setMode.bind(treesApi);
    treesApi.setMode = (mode) => {
      origSetMode(mode);
      patchObject(treesApi.group);
    };
  }

  // Street lamps & tactical neon beacons across Citadelle & La Boucle (batched static GPU-only meshes)
  const lampGroup = new THREE.Group();
  lampGroup.name = 'citadelle_lamps_props';
  scene.add(lampGroup);
  const lampBatch = createStaticBatcher();
  const lampCoords = [];
  for (const [lx, lz] of data.lamps || []) {
    if (!inPlayable(lx, lz) || inRawWater(lx, lz) || insideBuilding(lx, lz)) continue;
    if (lampCoords.length >= 420) break;
    lampCoords.push([lx, lz, false]);
  }
  // Key tactical courtyard & Boucle lanterns with subtle cyan beacon ring
  for (const [lx, lz] of [
    [-120, -188], [-115, -110], [-30, -90], [45, -15], [76, 48], [66, 94], [135, 180], [105, 210],
    [-153, -295], [-180, -409], [-268, -486], [-314, -528], [-542, -585],
    [-710, -840], [-830, -1080], [-1040, -640], [-1080, -340],
  ]) {
    if (!insideBuilding(lx, lz)) lampCoords.push([lx, lz, true]);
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
  for (const lm of lampBatch.build(lampGroup, { receiveShadowMats: new Set([mats.sandbag, mats.wood]) })) lm.frustumCulled = false;

  // ------------------------------------------------------------------ 6. Doors & Basements
  const addDoor = (d) => { const id = doors.length; d.id = id; if (!d.points) d.points = d.hit || []; doors.push(d); return id; };
  const zoneIndexByName = (name) => ZONE_NAMES.indexOf(name);

  // Build Sous-Sols (adds ground holes, basement regions/links, stair doors & tunnel gate)
  const basements = buildCitadelleBasements({
    scene, levels, collision, lightSources, addDoor, zoneIndexByName, mats,
  });
  basements.root.traverse((o) => { o.userData.noTerrain = true; });
  cutGroundHoles(levels.holePolys);

  // Render green parks & lawns AFTER ground holes are cut (only genuine greenery, never landuse=residential!)
  {
    const GREEN_KINDS = new Set(['park', 'garden', 'grass', 'meadow', 'forest', 'village_green', 'recreation_ground', 'pitch', 'playground']);
    const holeBoxes = (levels.holePolys || []).map((poly) => {
      let hx0 = Infinity, hx1 = -Infinity, hz0 = Infinity, hz1 = -Infinity;
      for (const [x, z] of poly) {
        if (x < hx0) hx0 = x; if (x > hx1) hx1 = x;
        if (z < hz0) hz0 = z; if (z > hz1) hz1 = z;
      }
      return [hx0 - 0.1, hx1 + 0.1, hz0 - 0.1, hz1 + 0.1];
    });
    const clipPolyHalf = (poly, axis, val, keepLE) => {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const da = keepLE ? val - a[axis] : a[axis] - val;
        const db = keepLE ? val - b[axis] : b[axis] - val;
        if (da >= 0) out.push(a);
        if ((da >= 0) !== (db >= 0)) {
          const t = da / (da - db);
          out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      return out;
    };
    const subtractHoles = (tri, boxes) => {
      let cur = [tri];
      for (const [hx0, hx1, hz0, hz1] of boxes) {
        const next = [];
        for (const t of cur) {
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (const [x, z] of t) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
          if (x1 <= hx0 || x0 >= hx1 || z1 <= hz0 || z0 >= hz1) { next.push(t); continue; }
          const pushFan = (p) => { for (let k = 1; k + 1 < p.length; k++) next.push([p[0], p[k], p[k + 1]]); };
          const pL = clipPolyHalf(t, 0, hx0, true); if (pL.length >= 3) pushFan(pL);
          const pR = clipPolyHalf(t, 0, hx1, false); if (pR.length >= 3) pushFan(pR);
          const mid = clipPolyHalf(clipPolyHalf(t, 0, hx0, false), 0, hx1, true);
          if (mid.length >= 3) {
            const pB = clipPolyHalf(mid, 1, hz0, true); if (pB.length >= 3) pushFan(pB);
            const pT = clipPolyHalf(mid, 1, hz1, false); if (pT.length >= 3) pushFan(pT);
          }
        }
        cur = next;
      }
      return cur;
    };
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x263423, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const pos = [], idx = [];
    for (const pk of data.parks || []) {
      if (!GREEN_KINDS.has(pk.kind)) continue;
      const pts = cleanRing(pk.pts);
      if (pts.length < 3) continue;
      const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      if (!inPlayable(cx, cz)) continue;
      try {
        const tris = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
        for (const [a, b, c] of tris) {
          for (const sub of subtractHoles([pts[a], pts[c], pts[b]], holeBoxes)) {
            const base = pos.length / 3;
            pos.push(sub[0][0], 0.012, sub[0][1], sub[1][0], 0.012, sub[1][1], sub[2][0], 0.012, sub[2][1]);
            idx.push(base, base + 1, base + 2);
          }
        }
      } catch {}
    }
    if (pos.length) {
      let gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gg.setIndex(idx);
      gg = tessellate(gg, 22);
      gg.computeVertexNormals();
      const gm = new THREE.Mesh(gg, grassMat);
      gm.frustumCulled = false;
      gm.receiveShadow = true;
      scene.add(gm);
    }
  }

  // Render stone surface walkways & Boucle streets AFTER ground holes are cut (skip bridges, rendered in 3D by downtown.js)
  {
    const pathMat = new THREE.MeshStandardMaterial({ color: 0x6f6a5f, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const pos = [], idx = [];
    const inAnyHole = (x, z) => levels.inHole(x, z);
    for (const r of surfacePaths) {
      if (r.bridge) continue;
      const hw = Math.max(1.1, (r.width || (r.type === 'service' || r.type === 'living_street' || r.type === 'residential' || r.type === 'secondary' || r.type === 'tertiary' ? 4.4 : 2.8)) / 2);
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
        if (!inPlayable(ax, az) && !inPlayable(bx, bz)) continue;
        if (inRawWater(ax, az) && inRawWater(bx, bz)) continue;
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 0.1) continue;
        const nx = (-dz / len) * hw, nz = (dx / len) * hw;
        const onSlope = ax > -320 && ax < 20 && az > -420 && az < -180;
        const nSteps = Math.max(1, Math.ceil(len / (onSlope ? 2.5 : 8.0)));
        for (let k = 0; k < nSteps; k++) {
          const t0 = k / nSteps, t1 = (k + 1) / nSteps;
          const p0x = ax + dx * t0, p0z = az + dz * t0;
          const p1x = ax + dx * t1, p1z = az + dz * t1;
          const mx = (p0x + p1x) / 2, mz = (p0z + p1z) / 2;
          if (
            inAnyHole(p0x, p0z) || inAnyHole(p1x, p1z) || inAnyHole(mx, mz) ||
            inAnyHole(p0x + nx, p0z + nz) || inAnyHole(p0x - nx, p0z - nz) ||
            inAnyHole(p1x + nx, p1z + nz) || inAnyHole(p1x - nx, p1z - nz)
          ) continue;
          const base = pos.length / 3;
          pos.push(p0x + nx, 0.018, p0z + nz, p0x - nx, 0.018, p0z - nz, p1x - nx, 0.018, p1z - nz, p1x + nx, 0.018, p1z + nz);
          idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
        }
      }
    }
    if (pos.length) {
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      pg.setIndex(idx);
      pg.computeVertexNormals();
      const pm = new THREE.Mesh(pg, pathMat);
      pm.frustumCulled = false;
      pm.receiveShadow = true;
      scene.add(pm);
    }
  }

  // ------------------------------------------------------------------ 7. Surface NavGrid + Zones (Citadelle 0..7 + Full Boucle 10..17) + Surface Doors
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
  };

  collision.build();
  const NAV_OX = -1340, NAV_OZ = -1370, NAV_HX = 900, NAV_HZ = 850;
  const nav = new NavGrid(NAV_HX, NAV_HZ, collision, polygons, NAV_CELL, NAV_MARGIN, 2200);
  nav.ox = NAV_OX;
  nav.oz = NAV_OZ;
  nav.segFilter = (it) => collision._blocks(it, 0);
  nav.outside = (x, z) => !inPlayable(x, z) || levels.inHole(x, z);
  nav.carve = carveNav;
  nav.build();

  // BFS reachable from startHint across Citadelle + Centre-Ville
  const seeds = Z.zones.map((z) => (z.seed ? [z.seed.x, z.seed.z] : null));
  const surfaceZoneIds = Z.zones.map((z, i) => (z.pocket !== 'basement' ? i : -1)).filter((i) => i >= 0);
  const citadelZoneIds = Z.zones.map((z, i) => (!z.pocket && !z.downtown ? i : -1)).filter((i) => i >= 0);
  const downtownZoneIds = Z.zones.map((z, i) => (z.downtown ? i : -1)).filter((i) => i >= 0);

  const snapFree = (x, z, maxR = 16) => {
    const ix0 = nav.cx(x), iz0 = nav.cz(z);
    if (nav.inside(ix0, iz0) && !nav.blocked[nav.idx(ix0, iz0)]) return [ix0, iz0];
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

  // Flood-fill surface zones (Citadelle 0..7 strictly inside citadelPoly; Centre-Ville 10..13 strictly outside citadelPoly)
  const zoneLabel = new Int16Array(nav.nx * nav.nz).fill(-1);
  {
    const bestD = new Float32Array(nav.nx * nav.nz).fill(Infinity);
    const q = [];
    for (const zi of surfaceZoneIds) {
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
      const isDownZi = !!Z.zones[zi]?.downtown;
      const ix = i % nav.nx, iz = (i - ix) / nav.nx;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = ix + dx, nz = iz + dz;
        if (nx < 0 || nz < 0 || nx >= nav.nx || nz >= nav.nz) continue;
        const j = nav.idx(nx, nz);
        if (!reach[j]) continue;
        const inCit = inCitadel(nav.worldX(nx), nav.worldZ(nz));
        if (isDownZi ? inCit : !inCit) continue;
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

  // Detect zone boundaries and build surface gates (with recursive fitInto + diagonal pinhole sealing)
  const doorPts = [];
  const gateBatch = createGateBatch(scene, 480);
  {
    const NO_EDGE = -2;
    const groups = new Map();
    const halfCell = NAV_CELL / 2;
    const ext = NAV_CELL + 0.35;
    const addRun = (a, b, r) => {
      if (a < 0 || b < 0 || a === b) return;
      const lo = Math.min(a, b), hi = Math.max(a, b), k = lo * 128 + hi;
      if (!groups.has(k)) groups.set(k, { a: lo, b: hi, runs: [] });
      groups.get(k).runs.push(r);
    };
    for (let ix = 0; ix < nav.nx; ix++) {
      const ex = nav.worldX(ix) + halfCell;
      let start = -1, pa = NO_EDGE, pb = NO_EDGE;
      for (let iz = 0; iz <= nav.nz; iz++) {
        let a = NO_EDGE, b = NO_EDGE;
        if (iz < nav.nz) {
          const i = nav.idx(ix, iz);
          if (reach[i] && ix + 1 < nav.nx && reach[nav.idx(ix + 1, iz)]) {
            a = zoneLabel[i]; b = zoneLabel[nav.idx(ix + 1, iz)];
            if (a === b) a = b = NO_EDGE;
          }
        }
        if (start >= 0 && (a !== pa || b !== pb)) { addRun(pa, pb, { x0: ex, z0: nav.worldZ(start) - ext, x1: ex, z1: nav.worldZ(iz - 1) + ext }); start = -1; }
        if (a !== NO_EDGE && start < 0) { start = iz; pa = a; pb = b; }
      }
    }
    for (let iz = 0; iz < nav.nz; iz++) {
      const ez = nav.worldZ(iz) + halfCell;
      let start = -1, pa = NO_EDGE, pb = NO_EDGE;
      for (let ix = 0; ix <= nav.nx; ix++) {
        let a = NO_EDGE, b = NO_EDGE;
        if (ix < nav.nx) {
          const i = nav.idx(ix, iz);
          if (reach[i] && iz + 1 < nav.nz && reach[nav.idx(ix, iz + 1)]) {
            a = zoneLabel[i]; b = zoneLabel[nav.idx(ix, iz + 1)];
            if (a === b) a = b = NO_EDGE;
          }
        }
        if (start >= 0 && (a !== pa || b !== pb)) { addRun(pa, pb, { x0: nav.worldX(start) - ext, z0: ez, x1: nav.worldX(ix - 1) + ext, z1: ez }); start = -1; }
        if (a !== NO_EDGE && start < 0) { start = ix; pa = a; pb = b; }
      }
    }
    // Collect diagonal corner touches separately so they seal pinholes without polluting visual PCA fitInto
    const diagPairs = new Map();
    for (let iz = 0; iz < nav.nz - 1; iz++) {
      for (let ix = 0; ix < nav.nx - 1; ix++) {
        const i00 = nav.idx(ix, iz), i11 = nav.idx(ix + 1, iz + 1);
        const i10 = nav.idx(ix + 1, iz), i01 = nav.idx(ix, iz + 1);
        const checkPair = (ia, ib, dxSign) => {
          const za = zoneLabel[ia], zb = zoneLabel[ib];
          if (!reach[ia] || !reach[ib] || za < 0 || zb < 0 || za === zb) return;
          const x = nav.worldX(ix) + halfCell, z = nav.worldZ(iz) + halfCell;
          const lo = Math.min(za, zb), hi = Math.max(za, zb), k = lo * 128 + hi;
          if (!diagPairs.has(k)) diagPairs.set(k, []);
          diagPairs.get(k).push({ x, z, x0: x - ext * 0.9, z0: z + dxSign * ext * 0.9, x1: x + ext * 0.9, z1: z - dxSign * ext * 0.9 });
        };
        checkPair(i00, i11, 1);
        checkPair(i10, i01, -1);
      }
    }

    const fitInto = (out) => {
      const fit = (cl, depth) => {
        const P = cl.flatMap((r) => [[r.x0, r.z0], [r.x1, r.z1]]);
        let mx = 0, mz = 0;
        for (const [x, z] of P) { mx += x; mz += z; }
        mx /= P.length; mz /= P.length;
        let sxx = 0, sxz = 0, szz = 0;
        for (const [x, z] of P) { const dx = x - mx, dz = z - mz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
        const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz), ux = Math.cos(ang), uz = Math.sin(ang);
        let s0 = Infinity, s1 = -Infinity, dev = 0;
        for (const [x, z] of P) {
          const s = (x - mx) * ux + (z - mz) * uz;
          s0 = Math.min(s0, s); s1 = Math.max(s1, s);
          dev = Math.max(dev, Math.abs(-(x - mx) * uz + (z - mz) * ux));
        }
        if (cl.length === 1 || dev <= 1.15) {
          const e = cl.length === 1 ? 0.55 : 0.85;
          out.push({ x0: mx + ux * (s0 - e), z0: mz + uz * (s0 - e), x1: mx + ux * (s1 + e), z1: mz + uz * (s1 + e) });
          return;
        }
        if (depth >= 6) { out.push(...cl); return; }
        const key = (r) => ((r.x0 + r.x1) / 2 - mx) * ux + ((r.z0 + r.z1) / 2 - mz) * uz;
        const sorted = cl.slice().sort((p, q) => key(p) - key(q));
        const half = Math.ceil(sorted.length / 2);
        fit(sorted.slice(0, half), depth + 1);
        fit(sorted.slice(half), depth + 1);
      };
      return fit;
    };
    const straightPieces = (runs) => {
      const left = runs.slice(), out = [];
      const fit = fitInto(out);
      const near = (c, r) => Math.min(Math.hypot(c.x0 - r.x0, c.z0 - r.z0), Math.hypot(c.x0 - r.x1, c.z0 - r.z1), Math.hypot(c.x1 - r.x0, c.z1 - r.z0), Math.hypot(c.x1 - r.x1, c.z1 - r.z1)) < 2.4;
      while (left.length) {
        const cl = [left.pop()];
        for (let grown = true; grown;) {
          grown = false;
          for (let i = left.length - 1; i >= 0; i--) if (cl.some((c) => near(c, left[i]))) { cl.push(left[i]); left.splice(i, 1); grown = true; }
        }
        fit(cl, 0);
      }
      return out;
    };

    // Split startZone boundary breaches > 12 m apart into individual gates (matching realworld.js)
    const links = [];
    for (const g of groups.values()) {
      if (g.a !== startZone && g.b !== startZone) { links.push(g); continue; }
      const left = g.runs.slice();
      while (left.length) {
        const cluster = [left.pop()];
        for (let grown = true; grown;) {
          grown = false;
          for (let i = left.length - 1; i >= 0; i--) {
            const r = left[i];
            if (cluster.some((c) => Math.min(
              Math.hypot(c.x0 - r.x0, c.z0 - r.z0), Math.hypot(c.x0 - r.x1, c.z0 - r.z1),
              Math.hypot(c.x1 - r.x0, c.z1 - r.z0), Math.hypot(c.x1 - r.x1, c.z1 - r.z1)) < 12)) {
              cluster.push(r); left.splice(i, 1); grown = true;
            }
          }
        }
        links.push({ a: g.a, b: g.b, runs: cluster });
      }
    }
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
      sctx.fillStyle = '#00e5ff'; sctx.font = 'bold 18px "Courier New", monospace'; sctx.fillText('SECTEUR BESANÇON · VERROUILLÉ', ox + SW / 2, oy + 38);
      sctx.fillStyle = '#fff'; sctx.font = 'bold 31px Arial, sans-serif'; sctx.fillText(label, ox + SW / 2, oy + 84);
      sctx.save();
      sctx.shadowColor = '#ffd24a'; sctx.shadowBlur = 16;
      sctx.fillStyle = '#ffd24a'; sctx.font = 'bold 52px Impact, Arial, sans-serif'; sctx.fillText(`${price} PTS`, ox + SW / 2, oy + 154);
      sctx.restore();

      const segs = [], hit = [], parts = [];
      for (const r of straightPieces(g.runs)) {
        const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
        if (len < 0.3) continue;
        const ux = (r.x1 - r.x0) / len, uz = (r.z1 - r.z0) / len;
        segs.push(collision.addSegment(r.x0 - ux * 0.72, r.z0 - uz * 0.72, r.x1 + ux * 0.72, r.z1 + uz * 0.72, 3.6, -0.25, 'wall'));
        for (let s = 0; s <= len; s += 2.5) {
          const px = r.x0 + ux * s, pz = r.z0 + uz * s;
          hit.push({ x: px, z: pz, y: terrainY(px, pz) });
          doorPts.push({ x: px, z: pz });
        }
        const gateMesh = props.gate(len, 3.1);
        const ang = Math.atan2(r.z1 - r.z0, r.x1 - r.x0);
        gateMesh.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
        gateMesh.rotation.y = -ang;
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
      // Seal any uncovered diagonal corner pinhole for this cluster via collision-only segments
      const pairKey = Math.min(g.a, g.b) * 128 + Math.max(g.a, g.b);
      for (const dp of diagPairs.get(pairKey) || []) {
        if (
          segs.some((s) => distToSeg(dp.x, dp.z, s.ax, s.az, s.bx, s.bz) < 8.0) &&
          !segs.some((s) => distToSeg(dp.x, dp.z, s.ax, s.az, s.bx, s.bz) < nav.margin + 0.35)
        ) {
          segs.push(collision.addSegment(dp.x0, dp.z0, dp.x1, dp.z1, 3.6, -0.25, 'wall'));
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

  // ------------------------------------------------------------------ 8. Items (Citadelle Surface 0..7 + Downtown 10..13 + Underground 8..9)
  const startPos = new THREE.Vector3(seeds[startZone][0], terrainY(seeds[startZone][0], seeds[startZone][1]), seeds[startZone][1]);
  const stations = [];
  const stationPos = new THREE.Vector3(startPos.x + 6, terrainY(startPos.x + 6, startPos.z), startPos.z);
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
    const isBase = y < -1.5;
    const g = makeAmmoStation();
    g.position.set(x, y, z);
    g.rotation.y = yaw != null ? yaw : Math.atan2(fx - x, fz - z);
    if (isBase) g.traverse((o) => { o.userData.noTerrain = true; });
    else g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    castShadowBiggest(g);
    scene.add(g);
    detailCull.addPoint(g, 2.5);
    const [w, d, h] = g.userData.size;
    collision.addBox(x, z, w, d, -g.rotation.y, y + h, y - 0.3);
    const wy = isBase ? y : y + terrainY(x, z);
    const pos = new THREE.Vector3(x, wy, z);
    stations.push(pos);
    lightSources.push({ x, y: y + 2.2, z, color: 0xffe090, intensity: 6, dist: 7, basement: isBase });
    return pos;
  };

  const WALL_COLORS = { shotgun: 0xff8833, smg: 0x3399ff, sniper: 0x88ccff, lmg: 0xff5533, crossbow: 0xc89a50, m79: 0xff6a2a, magnum: 0xffc84a, saiga: 0xffc84a, mg42: 0xffc84a, barrett: 0xffc84a };
  const addWallBuy = (id, name, price, ammoPrice, lightHex, spot, fx, fz, y = 0, yaw = null) => {
    if (!spot) return;
    const [x, z] = spot;
    const isBase = y < -1.5;
    const rot = yaw != null ? yaw : Math.atan2(fx - x, fz - z);
    const g = makeWallBuy(id, name, price, lightHex);
    addPosts(g);
    g.position.set(x, y, z);
    g.rotation.y = rot;
    if (isBase) g.traverse((o) => { o.userData.noTerrain = true; });
    else g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    scene.add(g);
    detailCull.addPoint(g, 2.5);
    collision.addBox(x, z, 2.1, 0.35, -rot, y + 2.3, y - 0.3);
    const wy = isBase ? y : y + terrainY(x, z);
    wallWeapons.push({ id, name, price, ammoPrice, pos: new THREE.Vector3(x, wy, z), group: g });
    lightSources.push({ x: x + Math.sin(rot) * 0.7, y: y + 1.8, z: z + Math.cos(rot) * 0.7, color: lightHex, intensity: 4.5, dist: 6, basement: isBase });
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
    const isBase = y < -1.5;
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
    if (isBase) g.traverse((o) => { o.userData.noTerrain = true; });
    else g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    castShadowBiggest(g);
    scene.add(g);
    if (type !== 'box') {
      detailCull.addPoint(g, 3);
      collision.addBox(x, z, w, d, -g.rotation.y, y + h, y - 0.3);
    }
    const wy = isBase ? y : y + terrainY(x, z);
    const entry = {
      type, id, name, price, color,
      letter: type === 'perk' ? CONFIG.perks[id].letter : type === 'nvg' ? CONFIG.nvg.letter : null,
      zone: zi, pos: new THREE.Vector3(x, wy, z), group: g, active: true,
      boxCol: type === 'box' ? { x, z, w, d, rot: -g.rotation.y, h: y + h, y0: y - 0.3 } : null,
    };
    machines.push(entry);
    lightSources.push({ x: x + Math.sin(g.rotation.y) * 1.2, y: y + h + 0.6, z: z + Math.cos(g.rotation.y) * 1.2, color: new THREE.Color(color).getHex(), intensity: 7, dist: 9, box: type === 'box' ? entry : null, basement: isBase });
  };

  // Surface items across Citadelle (0..7) and Full Boucle de Besançon (10..17)
  for (const zi of surfaceZoneIds) {
    const zone = Z.zones[zi];
    if (!seeds[zi]) continue;
    const [fx, fz] = seeds[zi];
    const start = zi === startZone;
    for (const item of zone.items || []) {
      const [type, id] = item.split(':');
      if (type === 'station') {
        const sp = spotIn(zi, 2, start ? 5 : 3, start ? 16 : 36, 6);
        if (sp) { const s = addStation(sp[0], sp[1], fx, fz); s.zone = zi; }
      } else if (type === 'wall') {
        const W = CONFIG.weapons[id];
        const sp = spotIn(zi, 2, start ? 5 : 3, start ? 24 : 40, 5);
        addWallBuy(id, W.name, W.price, W.ammoPrice, WALL_COLORS[id] || 0xff8833, sp, fx, fz);
        if (wallWeapons.length) wallWeapons[wallWeapons.length - 1].zone = zi;
      } else {
        const sp = spotIn(zi, 2, 4, 42, 6);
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

  // Build Vauban cannons, watchboxes, fountains, flagpoles, command shelters, planters, benches & supply clusters across Citadelle zones
  const zoneAreaPre = new Array(NZONES).fill(0);
  for (let i = 0; i < zoneLabel.length; i++) if (reach[i] && zoneLabel[i] >= 0) zoneAreaPre[zoneLabel[i]] += NAV_CELL * NAV_CELL;
  buildCitadelleDecorations({
    scene,
    mats,
    seeds,
    surfaceCount: citadelZoneIds.length,
    collision,
    lightSources,
    inCitadel,
    insideBuilding,
    inHole: (x, z) => levels.inHole(x, z),
    nearDoorDist: nearestDoorDist,
    snapFree,
    nav,
    zoneOfSurface,
    zoneArea: zoneAreaPre,
    rnd,
  });

  // Build Citadelle Porte de la Ville, belvedere wayfinding, full Boucle landmarks & all 7 Doubs bridges
  buildDowntownAndUpgrades({
    scene,
    mats,
    collision,
    lightSources,
    inCitadel,
    inBoucle,
    insideBuilding,
    inHole: (x, z) => levels.inHole(x, z),
    nearDoorDist: nearestDoorDist,
    snapFree,
    nav,
    zoneOfSurface,
    seeds,
    zoneIndices: downtownZoneIds,
    rnd,
    downtownY: DOWNTOWN_Y,
  });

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
    if (!inPlayable(x, z) || levels.inHole(x, z)) nav.blocked[nav.idx(ix, iz)] = 1;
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
        if (distToSeg(px, pz, s.ax, s.az, s.bx, s.bz) < nav.margin + 0.48) { nav.blocked[i] = 1; d.cells.push(i); }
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
        if (distToSeg(nav.worldX(ix), nav.worldZ(iz), s.ax, s.az, s.bx, s.bz) < nav.margin + 0.48) { nav.blocked[i] = 1; d.cells.push(i); }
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
        outside: new THREE.Vector3(ox, terrainY(ox, oz), oz),
        inside: new THREE.Vector3(ix, terrainY(ix, iz), iz),
        center: new THREE.Vector3(cx + nx * 0.06, 1.4 + terrainY(cx, cz), cz + nz * 0.06),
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
    if (py - terrainY(px, pz) < -1.5) return null;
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
    // If target player is underground in Citadelle basements, strongly prefer underground spawns
    if (py - terrainY(px, pz) < -1.5) {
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
      return new THREE.Vector3(pick.x, terrainY(pick.x, pick.z), pick.z);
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
      const sy = src.basement ? src.y : (src.y || 0) + terrainY(src.x, src.z);
      const dy = sy - lightY;
      const d2 = (src.x - px) ** 2 + (src.z - pz) ** 2 + dy * dy;
      active.push({ src, sy, d2 });
    }
    active.sort((a, b) => a.d2 - b.d2);
    for (let i = 0; i < lightPool.length; i++) {
      const l = lightPool[i], item = active[i];
      if (!item || item.d2 > 65 * 65) { l.intensity = 0; l.userData.src = null; continue; }
      const s = item.src;
      l.color.setHex(s.color);
      l.intensity = (s.base ?? s.intensity ?? 6) * (s.basement ? 1 : lampScale);
      l.distance = s.dist || 16;
      l.position.set(s.x, item.sy, s.z);
      l.userData.src = s;
    }
  }

  const sky = new THREE.Group();
  const dome = makeSkyDome(300);
  dome.mesh.userData.noTerrain = true;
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
  skyApi.stars.userData.noTerrain = true;
  sky.add(skyApi.stars);
  sky.scale.setScalar(0.5);
  scene.add(sky);

  // ------------------------------------------------------------------ 13. 2D Map Images (Full Boucle de Besançon + Citadelle & Basements)
  const MAP_SCALE = 0.55;
  const surfaceMapImg = (() => {
    const W = Math.round(halfX * 2 * MAP_SCALE), H = Math.round(halfZ * 2 * MAP_SCALE);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#060a12'; ctx.fillRect(0, 0, W, H);
    const toPx = (x, z) => [(x + halfX) * MAP_SCALE, (z + halfZ) * MAP_SCALE];
    // Rasterize exact playable Boucle island & Le Doubs water from computeIsland()
    const img = ctx.getImageData(0, 0, W, H), d = img.data;
    for (let py = 0; py < H; py++) {
      const wz = py / MAP_SCALE - halfZ;
      const j = Math.floor((wz + isl.hz) / isl.cell);
      for (let px = 0; px < W; px++) {
        const wx = px / MAP_SCALE - halfX;
        const i = Math.floor((wx + isl.hx) / isl.cell);
        const o = (py * W + px) * 4;
        if (i >= 0 && j >= 0 && i < isl.nx && j < isl.nz) {
          const c = j * isl.nx + i;
          if (isl.island[c]) { d[o] = 22; d[o + 1] = 32; d[o + 2] = 46; d[o + 3] = 255; }
          else if (isl.rawWater[c]) { d[o] = 14; d[o + 1] = 62; d[o + 2] = 98; d[o + 3] = 255; }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(0,229,255,0.04)'; ctx.lineWidth = 1;
    for (let x = -halfX; x <= halfX; x += 100) { const [px] = toPx(x, 0); ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, H); ctx.stroke(); }
    for (let z = -halfZ; z <= halfZ; z += 100) { const [, pz] = toPx(0, z); ctx.beginPath(); ctx.moveTo(0, pz); ctx.lineTo(W, pz); ctx.stroke(); }
    // Citadelle plateau (elevated hilltop) with Vauban neon perimeter
    ctx.beginPath();
    citadelPoly.forEach(([x, z], idx) => { const [px, pz] = toPx(x, z); if (!idx) ctx.moveTo(px, pz); else ctx.lineTo(px, pz); });
    ctx.closePath();
    ctx.fillStyle = '#202b3b'; ctx.fill();
    ctx.save();
    ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 8;
    ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();
    // Buildings
    for (const b of blds) {
      ctx.beginPath();
      b.pts.forEach(([x, z], idx) => { const [px, pz] = toPx(x, z); if (!idx) ctx.moveTo(px, pz); else ctx.lineTo(px, pz); });
      ctx.closePath();
      ctx.fillStyle = b.inCitadel ? '#564e44' : '#3d4758'; ctx.fill();
      ctx.strokeStyle = b.inCitadel ? '#b6a78e' : '#6c7c94'; ctx.lineWidth = 0.8; ctx.stroke();
    }
    // All 7 Bridges over Le Doubs highlighted in warm gold
    ctx.lineCap = 'butt';
    for (const br of BESANCON_BRIDGES) {
      const [x0, z0] = toPx(br.a[0], br.a[1]);
      const [x1, z1] = toPx(br.b[0], br.b[1]);
      ctx.strokeStyle = '#ffd24a';
      ctx.lineWidth = Math.max(3, br.w * MAP_SCALE);
      ctx.beginPath(); ctx.moveTo(x0, z0); ctx.lineTo(x1, z1); ctx.stroke();
    }
    // Glowing stairwell entrances (cyan -> Casemates, violet -> Arsenal)
    for (const st of basements.stairEntries) {
      const [x0, z0] = toPx(st.x0, st.z0), [x1, z1] = toPx(st.x1, st.z1);
      const col = st.targetReg === basements.regArs ? '#c060ff' : '#00e5ff';
      ctx.save();
      ctx.shadowColor = col; ctx.shadowBlur = 6;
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
  const surfaceCrop = { x0: -1360, x1: 420, z0: -1430, z1: 340 };
  const basementCrop = { x0: -90, x1: 140, z0: -140, z1: 150 };

  const groundApi = createGround(scene, {
    mesh: groundMesh,
    polys: blds.map((b) => b.pts),
    bounds: { x0: -halfX, z0: -halfZ, w: halfX * 2, h: halfZ * 2 },
    onIsland: (x, z) => inPlayable(x, z) && !levels.inHole(x, z),
  });
  let reliefTimer = 0;
  let neonClock = 0;

  // Patch ALL static scenery onto Besançon's multi-elevation heightmap (Citadelle 0 m -> Centre-Ville -16 m)
  patchObject(scene, (o) => o.userData.noTerrain);
  assignLights(startPos.x, startPos.z);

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
    get mapTitle() { return showBasementMap ? 'SOUS-SOLS — CASEMATES & ARSENAL' : 'BESANÇON — CITADELLE & LA BOUCLE'; },
    get mapLayerFilter() { return showBasementMap ? 'basement' : 'surface'; },
    mapAt: (x, z, y = 0) => { showBasementMap = y - terrainY(x, z) < -1.5; },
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
    terrainY,
    floorAt: (x, z, y, out) => { const t = terrainY(x, z); levels.floorAt(x, z, y - t, out); out.y += t; return out; },
    collide: (pos, r, out, ignore) => { const t = terrainY(pos.x, pos.z); pos.y -= t; try { return collision.resolve(pos, r, out, ignore); } finally { pos.y += t; } },
    rayHit: (ox, oy, oz, dx, dy, dz, maxT, withDyn) => collision.rayHit(ox, oy - terrainY(ox, oz), oz, dx, dy, dz, maxT, withDyn),
    ceilingAt: (x, z, y) => {
      const t = terrainY(x, z);
      const bc = basements.ceilingAt(x, z, y);
      if (bc != null) return bc;
      const ly = y != null ? y - t : 0;
      if (ly > 0.5) {
        const kc = keyBuildings.ceilingAt(x, z, ly);
        if (kc != null) return kc + t;
      }
      return interiors.roomOf(x, z) >= 0 ? CONFIG.interiors.height + t : Infinity;
    },
    update(px, pz, dt, py) {
      sky.position.set(px, py ?? terrainY(px, pz), pz);
      basements.root.visible = px > -160 && px < 220 && pz > -200 && pz < 220;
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
    mapName: 'Citadelle & La Boucle, Besançon',
    basements,
  };
}
