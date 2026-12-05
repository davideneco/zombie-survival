import * as THREE from 'three';
import { createStaticBatcher, makeWayfinderSignMaterial } from './materials.js';
import { detailCull } from '../detailCull.js';

// =====================================================================
//  Citadelle de Besançon Upgrades + ENTIRE Boucle de Besançon (Le Doubs & Bridges)
//  - Static GPU-only batched geometry (~12 draw calls total for ALL landmarks + 7 bridges!)
//  - Built at local y = 0 so terrain.js vertex shader shifts everything
//    smoothly onto the Citadelle plateau (0 m), hillside ramp (0 -> -16 m),
//    and Besançon Boucle (-16 m, with Le Doubs at -17.4 m).
//  - ZERO arbitrary invisible perimeter walls: the real Doubs river, stone quay
//    parapets, and 7 barricaded bridges naturally delimit the entire map.
// =====================================================================

// Real Rue des Fusillés de la Résistance descent from Front Saint-Étienne gate to Quartier Saint-Jean
export const RAMP_PATH = [
  [-136.9, -212.3],
  [-177.9, -206.9],
  [-235.2, -200.4],
  [-242.3, -214.5],
  [-234.4, -223.2],
  [-152.9, -294.6],
  [-63.9, -372.7],
  [-62.3, -382.0],
  [-73.0, -389.2],
  [-121.5, -391.4],
  [-167.1, -387.9],
  [-179.7, -409.3],
];

// All 7 real bridges crossing Le Doubs around La Boucle de Besançon
// a = inner Boucle bank endpoint, b = outer bank endpoint (across Le Doubs), w = deck width (m), walk = walkable approach distance onto bridge (m)
export const BESANCON_BRIDGES = [
  { name: 'PONT BATTANT',           sub: 'QUAI VAUBAN · BATTANT · QUARANTAINE',       a: [-953, -1071], b: [-1003, -1108], w: 11.5, walk: 18 },
  { name: 'PONT ROBERT-SCHWINT',    sub: 'BOUCLE NORD · QUARANTAINE',                 a: [-605, -1265], b: [-582, -1416],  w: 11.5, walk: 20 },
  { name: 'PONT DE LA RÉPUBLIQUE',  sub: 'VERS PARC MICAUD · QUARANTAINE',            a: [-413, -1211], b: [-329, -1352],  w: 12.0, walk: 20 },
  { name: 'PONT DE BREGILLE',       sub: 'AV. ARTHUR-GAULARD · QUARANTAINE',          a: [-63, -888],   b: [16, -926],     w: 11.5, walk: 18 },
  { name: 'PONT DE CHARDONNET',     sub: 'PORTE RIVOTTE · LA RODIA · QUARANTAINE',    a: [107, -506],   b: [222, -432],    w: 7.0,  walk: 18 },
  { name: 'PONT CANOT',             sub: 'QUAI VEIL-PICARD · CHAMARS · QUARANTAINE',  a: [-1238, -570], b: [-1336, -602],  w: 11.5, walk: 20 },
  { name: 'PONT CHARLES-DE-GAULLE', sub: "PARC DE LA GARE D'EAU · QUARANTAINE",       a: [-1147, -163], b: [-1298, -61],   w: 13.5, walk: 22 },
];

// Stamp walkable bridgehead stubs into computeIsland()'s island grid BEFORE marching-squares quay generation:
// marching-squares then automatically wraps stone parapets along both sides of the walkable bridge deck
// and seals the mid-bridge cutoff with a visible military barricade — zero invisible walls, 100% watertight!
export function stampBridgeStubsIntoIsland(isl) {
  const { cell, nx, nz, hx, hz, island } = isl;
  for (const br of BESANCON_BRIDGES) {
    const [ax, az] = br.a, [bx, bz] = br.b;
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    const px = -uz, pz = ux;
    // Find where the bridge first exits existing island cells (starting from inner bank a)
    let exitT = 0;
    for (let s = 0; s <= len; s += cell * 0.5) {
      const x = ax + ux * s, z = az + uz * s;
      const i = Math.floor((x + hx) / cell), j = Math.floor((z + hz) / cell);
      if (i >= 0 && j >= 0 && i < nx && j < nz && island[j * nx + i]) exitT = s;
      else if (s > exitT + 14) break;
    }
    const stubStart = Math.max(0, exitT - 6);
    const stubEnd = Math.min(len - 8, exitT + br.walk);
    br.cutoffS = stubEnd;
    const hw = Math.max(2.6, br.w * 0.5 - 0.55);
    const stepsS = Math.ceil((stubEnd - stubStart) / (cell * 0.4));
    const stepsW = Math.ceil((hw * 2) / (cell * 0.4));
    for (let is = 0; is <= stepsS; is++) {
      const s = stubStart + ((stubEnd - stubStart) * is) / Math.max(1, stepsS);
      for (let iw = 0; iw <= stepsW; iw++) {
        const wOff = -hw + (hw * 2 * iw) / Math.max(1, stepsW);
        const x = ax + ux * s + px * wOff;
        const z = az + uz * s + pz * wOff;
        const i = Math.floor((x + hx) / cell), j = Math.floor((z + hz) / cell);
        if (i >= 1 && j >= 1 && i < nx - 1 && j < nz - 1) island[j * nx + i] = 1;
      }
    }
  }
}

export function buildDowntownAndUpgrades({
  scene, mats, collision, lightSources,
  inCitadel, inBoucle, insideBuilding, inHole, nearDoorDist, snapFree, nav, zoneOfSurface,
  seeds, zoneIndices, rnd, downtownY = -16.0,
}) {
  const group = new THREE.Group();
  group.name = 'besancon_boucle_landmarks';
  scene.add(group);
  const batch = createStaticBatcher();
  const placed = [];

  const distToRamp = (x, z) => {
    let best = Infinity;
    for (let i = 0; i < RAMP_PATH.length - 1; i++) {
      const [ax, az] = RAMP_PATH[i], [bx, bz] = RAMP_PATH[i + 1];
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
      const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      if (d < best) best = d;
    }
    return best;
  };

  const nearBridge = (x, z) => BESANCON_BRIDGES.some((br) => {
    const [ax, az] = br.a, [bx, bz] = br.b;
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    return Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < br.w * 0.75 + 4;
  });

  const isSpotClear = (x, z, minClear = 2, doorGap = 5.5, minSpacing = 6.0) => {
    if (!inBoucle(x, z) || inCitadel(x, z) || insideBuilding(x, z) || inHole(x, z)) return false;
    if (distToRamp(x, z) < 5.5 || nearBridge(x, z)) return false;
    if (nearDoorDist(x, z) < doorGap) return false;
    if (placed.some((p) => Math.hypot(p[0] - x, p[1] - z) < minSpacing)) return false;
    const ix = nav.cx(x), iz = nav.cz(z);
    for (let dz = -minClear; dz <= minClear; dz++) {
      for (let dx = -minClear; dx <= minClear; dx++) {
        const jx = ix + dx, jz = iz + dz;
        if (!nav.inside(jx, jz) || nav.blocked[nav.idx(jx, jz)]) return false;
      }
    }
    return true;
  };

  function pickDowntownSpot(cx, cz, zi, minR, maxR, minClear = 2, minSpacing = 6.0) {
    for (let t = 0; t < 75; t++) {
      const a = rnd() * Math.PI * 2;
      const r = minR + rnd() * (maxR - minR);
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const c = snapFree(x, z, 10);
      if (!c) continue;
      const wx = nav.worldX(c[0]), wz = nav.worldZ(c[1]);
      if (zoneOfSurface(wx, wz) !== zi) continue;
      if (!isSpotClear(wx, wz, minClear, 5.5, minSpacing)) continue;
      placed.push([wx, wz]);
      return [wx, wz];
    }
    return null;
  }

  // Helper: glowing directional street/sector signpost (readable French wayfinding, zero frustum culling at y=-16m)
  function addWayfinderSign(x, z, ry, title, sub, accent = '#00e5ff') {
    if (insideBuilding(x, z)) return;
    batch.cyl(mats.iron, x, 1.55, z, 0.06, 0.08, 3.1, 8);
    batch.box(mats.coping, x, 0.2, z, 0.45, 0.4, 0.45, ry);
    batch.box(mats.iron, x, 2.75, z, 2.15, 0.72, 0.12, ry);
    const signMat = makeWayfinderSignMaterial(title, sub, accent);
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.62), signMat);
      const sin = Math.sin(ry), cos = Math.cos(ry);
      p.position.set(x + sin * side * 0.075, 2.75, z + cos * side * 0.075);
      p.rotation.y = ry + (side > 0 ? 0 : Math.PI);
      p.frustumCulled = false;
      p.matrixAutoUpdate = false;
      p.updateMatrix();
      group.add(p);
      detailCull.addPoint(p, 3, 135);
    }
    lightSources.push({ x, y: 3.1, z, color: new THREE.Color(accent).getHex(), intensity: 5.0, dist: 12, base: 5.0 });
  }

  // ------------------------------------------------------------------ 1. Citadelle Improvements (Wayfinding, Belvedere & Porte de la Ville)
  addWayfinderSign(-138, -203, 0.25, '← CENTRE-VILLE', 'LA BOUCLE · CATHÉDRALE · GRANVELLE', '#00e5ff');
  addWayfinderSign(-114, -187, -0.35, 'CITADELLE VAUBAN', 'CASERNE OUEST · ESPLANADE · SOUS-SOLS', '#ffaa33');
  addWayfinderSign(-44, -95, -0.8, '↓ CASEMATES', 'ACCÈS SOUS-SOLS · PACK-A-PUNCH', '#c060ff');

  // Monumental Porte de la Ville Archway where Rue des Fusillés exits Front Saint-Étienne
  {
    const gx = -238.5, gz = -205.7;
    const ry = 0.09;
    const cos = Math.cos(ry), sin = -Math.sin(ry);
    const hw = 4.2;
    for (const side of [-1, 1]) {
      const px = gx + cos * side * hw, pz = gz + sin * side * hw;
      batch.box(mats.rampart, px, 3.8, pz, 1.5, 7.6, 2.3, ry, 3.0);
      batch.box(mats.coping, px, 7.85, pz, 1.8, 0.45, 2.6, ry, 2.6);
      batch.box(mats.neonAmber, px, 6.2, pz, 0.18, 2.2, 2.45, ry);
    }
    batch.box(mats.rampart, gx, 6.65, gz, hw * 2 + 1.6, 1.9, 2.1, ry, 3.0);
    batch.box(mats.coping, gx, 7.75, gz, hw * 2 + 2.2, 0.35, 2.45, ry, 2.6);
    batch.box(mats.neonAmber, gx, 5.65, gz, hw * 2 - 0.8, 0.09, 0.16, ry);
    for (let k = -3; k <= 3; k++) {
      batch.cyl(mats.iron, gx + cos * k * 0.95, 5.1, gz + sin * k * 0.95, 0.04, 0.05, 1.1, 6);
    }
    const gateSign = makeWayfinderSignMaterial('PORTE DE LA VILLE', 'DESCENTE VERS LA BOUCLE DE BESANÇON', '#ffaa33');
    for (const side of [-1, 1]) {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.15), gateSign);
      pm.position.set(gx - sin * side * 1.12, 6.65, gz + cos * side * 1.12);
      pm.rotation.y = ry + (side > 0 ? 0 : Math.PI);
      pm.frustumCulled = false;
      pm.matrixAutoUpdate = false;
      pm.updateMatrix();
      group.add(pm);
      detailCull.addPoint(pm, 4, 160);
    }
    lightSources.push({ x: gx, y: 5.3, z: gz, color: 0xffaa44, intensity: 10.0, dist: 20, base: 10.0 });
  }

  // Panoramic Vauban Rampart Belvedere Lights along NW Front Saint-Étienne overlooking Besançon below
  for (const [bx, bz] of [[-175, -209], [-205, -206], [-115, -238], [-62, -252]]) {
    batch.cyl(mats.coping, bx, 0.45, bz, 0.36, 0.44, 0.9, 8);
    batch.cyl(mats.iron, bx, 2.4, bz, 0.05, 0.08, 3.2, 6);
    batch.box(mats.neonCyan, bx, 4.05, bz, 0.24, 0.36, 0.24);
    lightSources.push({ x: bx, y: 4.1, z: bz, color: 0x00e5ff, intensity: 7.0, dist: 18, base: 7.0 });
  }

  // Hillside Ramp Lanterns along Rue des Fusillés de la Résistance
  for (let i = 0; i < RAMP_PATH.length - 1; i++) {
    const [ax, az] = RAMP_PATH[i], [bx, bz] = RAMP_PATH[i + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 3) continue;
    const n = Math.max(1, Math.floor(len / 24));
    const nx = -dz / len, nz = dx / len;
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      const lx = ax + dx * t + nx * 4.4, lz = az + dz * t + nz * 4.4;
      if (insideBuilding(lx, lz) || !inBoucle(lx, lz)) continue;
      batch.cyl(mats.iron, lx, 2.1, lz, 0.05, 0.09, 4.2, 6);
      batch.box(mats.iron, lx, 0.15, lz, 0.34, 0.3, 0.34);
      batch.box(mats.neonAmber, lx, 4.2, lz, 0.22, 0.36, 0.22);
      lightSources.push({ x: lx, y: 4.15, z: lz, color: 0xffc670, intensity: 7.5, dist: 20, base: 7.5 });
    }
  }

  // ------------------------------------------------------------------ 2. Besançon Historic Landmarks across La Boucle
  // A) Porte Noire (Gallo-Roman Triumphal Arch, IIe siècle — walkable central vault at -247.8, -459.4)
  {
    const cx = -247.8, cz = -459.4;
    const ry = Math.atan2(8.25, 8.45);
    const cos = Math.cos(ry), sin = -Math.sin(ry);
    const nx = Math.sin(ry), nz = Math.cos(ry);
    const pierOffset = 3.95;
    const pierW = 2.9, pierD = 2.35, archSpringY = 6.2;

    for (const side of [-1, 1]) {
      const px = cx + cos * side * pierOffset;
      const pz = cz + sin * side * pierOffset;
      collision.addBox(px, pz, pierW - 0.15, pierD - 0.15, -ry, 9.5, -0.25, 'wall');
      batch.box(mats.coping, px, 0.35, pz, pierW + 0.35, 0.7, pierD + 0.35, ry, 2.4);
      batch.box(mats.rampart, px, archSpringY / 2, pz, pierW, archSpringY, pierD, ry, 2.6);
      batch.box(mats.coping, px, archSpringY + 0.18, pz, pierW + 0.42, 0.36, pierD + 0.42, ry, 2.2);
      for (const face of [-1, 1]) {
        for (const colOff of [-0.92, 0.92]) {
          const kx = px + cos * colOff + nx * face * (pierD / 2 + 0.14);
          const kz = pz + sin * colOff + nz * face * (pierD / 2 + 0.14);
          batch.cyl(mats.coping, kx, 3.1, kz, 0.2, 0.24, 5.4, 8);
          batch.box(mats.coping, kx, 5.95, kz, 0.56, 0.28, 0.56, ry);
          batch.box(mats.coping, kx, 0.36, kz, 0.58, 0.42, 0.58, ry);
        }
      }
      batch.box(mats.neonAmber, px + nx * (pierD / 2 + 0.18), 0.75, pz + nz * (pierD / 2 + 0.18), 0.5, 0.12, 0.12, ry);
      batch.box(mats.neonAmber, px - nx * (pierD / 2 + 0.18), 0.75, pz - nz * (pierD / 2 + 0.18), 0.5, 0.12, 0.12, ry);
    }

    const spanW = pierOffset * 2 + pierW;
    batch.box(mats.rampart, cx, 8.25, cz, spanW, 2.1, pierD, ry, 2.8);
    for (const side of [-1, 1]) {
      batch.box(mats.rampart, cx + cos * side * 2.1, 6.72, cz + sin * side * 2.1, 1.35, 1.05, pierD - 0.1, ry, 2.4);
      batch.box(mats.coping, cx + cos * side * 1.45, 7.18, cz + sin * side * 1.45, 1.0, 0.55, pierD + 0.12, ry, 2.2);
    }
    batch.box(mats.coping, cx, 7.45, cz, 0.85, 0.95, pierD + 0.28, ry, 2.0);
    batch.box(mats.coping, cx, 9.45, cz, spanW + 0.7, 0.42, pierD + 0.65, ry, 2.4);
    batch.box(mats.rampart, cx, 10.42, cz, spanW - 0.2, 1.55, pierD - 0.15, ry, 2.6);
    batch.box(mats.coping, cx, 11.35, cz, spanW + 0.45, 0.36, pierD + 0.4, ry, 2.2);

    const archSign = makeWayfinderSignMaterial('PORTE NOIRE', 'ARC DE TRIOMPHE GALLO-ROMAIN · IIe SIÈCLE', '#ffaa33');
    for (const face of [-1, 1]) {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.08), archSign);
      pm.position.set(cx + nx * face * (pierD / 2 + 0.04), 10.42, cz + nz * face * (pierD / 2 + 0.04));
      pm.rotation.y = ry + (face > 0 ? 0 : Math.PI);
      pm.frustumCulled = false;
      pm.matrixAutoUpdate = false;
      pm.updateMatrix();
      group.add(pm);
      detailCull.addPoint(pm, 4, 160);
    }
    lightSources.push({ x: cx, y: 6.4, z: cz, color: 0xffb860, intensity: 13.0, dist: 28, base: 13.0 });
  }

  // B) Cathédrale Saint-Jean (-237.5, -406.2)
  {
    const sx = -184, sz = -414;
    if (!insideBuilding(sx, sz)) addWayfinderSign(sx, sz, 0.45, 'CATHÉDRALE ST-JEAN', 'QUARTIER SAINT-JEAN · RIVOTTE', '#ffaa33');
    lightSources.push({ x: -214, y: 7.5, z: -412, color: 0xffc876, intensity: 12.0, dist: 28, base: 12.0 });
    lightSources.push({ x: -237, y: 9.5, z: -424, color: 0xffb860, intensity: 11.0, dist: 26, base: 11.0 });
  }

  // C) Square Castan — Iconic Semi-Circular Gallo-Roman Corinthian Columns
  {
    const scx = -266, scz = -504;
    const cols = 6;
    for (let i = 0; i < cols; i++) {
      const a = -0.3 + (i / (cols - 1)) * 1.9;
      const cx = scx + Math.cos(a) * 6.5, cz = scz + Math.sin(a) * 6.5;
      if (insideBuilding(cx, cz) || !inBoucle(cx, cz)) continue;
      collision.addCircle(cx, cz, 0.48, 5.2, -0.25, 'prop');
      batch.box(mats.coping, cx, 0.25, cz, 1.0, 0.5, 1.0, a);
      batch.cyl(mats.rampart, cx, 2.45, cz, 0.34, 0.4, 3.9, 10);
      batch.box(mats.coping, cx, 4.55, cz, 0.96, 0.32, 0.96, a);
      if (i % 2 === 0) batch.box(mats.neonAmber, cx, 0.56, cz, 0.82, 0.05, 0.82, a);
    }
    lightSources.push({ x: scx, y: 3.6, z: scz, color: 0xffb866, intensity: 9.0, dist: 20, base: 9.0 });
  }

  // D) Place & Promenade Granvelle (-542, -585) — Fountain & Luminous Hub
  {
    const gx = -542, gz = -585;
    if (!insideBuilding(gx, gz) && inBoucle(gx, gz)) {
      collision.addCircle(gx, gz, 2.4, 1.4, -0.25, 'prop');
      batch.cyl(mats.coping, gx, 0.34, gz, 2.3, 2.42, 0.68, 12);
      batch.cyl(mats.rampart, gx, 1.1, gz, 0.6, 0.78, 1.5, 10);
      batch.cyl(mats.coping, gx, 1.85, gz, 1.1, 0.5, 0.32, 12);
      batch.cyl(mats.neonCyan, gx, 0.72, gz, 2.02, 2.02, 0.06, 12);
      lightSources.push({ x: gx, y: 2.2, z: gz, color: 0x00e5ff, intensity: 10.0, dist: 22, base: 10.0 });
      addWayfinderSign(gx + 7.5, gz + 5.5, 0.78, 'PLACE GRANVELLE', 'MUSÉE DU TEMPS · PACK-A-PUNCH', '#00e5ff');
    }
  }

  // E) Place du 8-Septembre / Grande Rue (-710, -840)
  {
    const x = -710, z = -840;
    if (!insideBuilding(x, z) && inBoucle(x, z)) {
      addWayfinderSign(x + 5, z - 4, 0.6, 'PLACE DU 8-SEPTEMBRE', 'GRANDE RUE · BEAUX-ARTS · BREGILLE', '#00e5ff');
    }
  }

  // F) Place de la Révolution & Musée des Beaux-Arts (-830, -1080) — Historic Plaza Fountain
  {
    const rx = -836, rz = -1085;
    if (!insideBuilding(rx, rz) && inBoucle(rx, rz)) {
      collision.addCircle(rx, rz, 2.6, 1.5, -0.25, 'prop');
      batch.cyl(mats.coping, rx, 0.36, rz, 2.5, 2.65, 0.72, 12);
      batch.cyl(mats.rampart, rx, 1.2, rz, 0.55, 0.8, 1.7, 10);
      batch.cyl(mats.coping, rx, 2.05, rz, 1.25, 0.5, 0.35, 12);
      batch.cyl(mats.neonAmber, rx, 0.76, rz, 2.2, 2.2, 0.06, 12);
      lightSources.push({ x: rx, y: 2.6, z: rz, color: 0xffc470, intensity: 11.0, dist: 24, base: 11.0 });
      addWayfinderSign(rx - 8, rz + 6, -0.75, 'PLACE DE LA RÉVOLUTION', 'MUSÉE DES BEAUX-ARTS · PONT BATTANT', '#ffaa33');
    }
  }

  // G) Parc de la Gare d'Eau & Chamars (-1080, -340) — Lakeside Gazebo & Promenade
  {
    const px = -1080, pz = -340;
    if (!insideBuilding(px, pz) && inBoucle(px, pz)) {
      addWayfinderSign(px + 6, pz - 4, 0.35, "PARC DE LA GARE D'EAU", 'CHAMARS · PONT CHARLES-DE-GAULLE', '#00e5ff');
      // Small timber-and-stone park bandstand pillars clear of center
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const kx = px - 10 + Math.cos(a) * 3.8, kz = pz - 6 + Math.sin(a) * 3.8;
        if (!insideBuilding(kx, kz) && inBoucle(kx, kz)) {
          collision.addCircle(kx, kz, 0.28, 3.6, -0.25, 'prop');
          batch.cyl(mats.iron, kx, 1.8, kz, 0.14, 0.18, 3.6, 8);
        }
      }
      batch.cyl(mats.slate, px - 10, 3.85, pz - 6, 0.4, 4.4, 0.9, 10);
      lightSources.push({ x: px - 10, y: 3.3, z: pz - 6, color: 0xffcf78, intensity: 10.0, dist: 22, base: 10.0 });
    }
  }

  // ------------------------------------------------------------------ 3. All 7 Iconic Bridges over Le Doubs (horizontal at downtownY, 1.4m above Le Doubs!)
  {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.name = 'besancon_doubs_bridges';
    bridgeGroup.position.y = downtownY;
    scene.add(bridgeGroup);
    const bBatch = createStaticBatcher();

    for (const br of BESANCON_BRIDGES) {
      const [ax, az] = br.a, [bx, bz] = br.b;
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      if (len < 10) continue;
      const ux = dx / len, uz = dz / len;
      const px = -uz, pz = ux; // perpendicular across bridge width
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      const ry = -Math.atan2(dz, dx);

      // Full stone/asphalt bridge deck spanning Le Doubs (1.4 m above WATER_Y = -17.4 m!)
      bBatch.box(mats.coping, mx, -0.18, mz, len + 4, 0.42, br.w, ry, 3.2);
      // Side stone bridge parapets extending across the entire Doubs river
      for (const side of [-1, 1]) {
        const ox = px * side * (br.w * 0.5 - 0.28), oz = pz * side * (br.w * 0.5 - 0.28);
        bBatch.box(mats.rampart, mx + ox, 0.55, mz + oz, len + 2, 1.15, 0.48, ry, 2.8);
        bBatch.box(mats.coping, mx + ox, 1.18, mz + oz, len + 2.2, 0.18, 0.6, ry, 2.4);
      }
      // Massive limestone river piers descending into Le Doubs riverbed (-19.0 m)
      const piers = Math.max(2, Math.floor(len / 26));
      for (let k = 1; k <= piers; k++) {
        const s = (len * k) / (piers + 1);
        const cx = ax + ux * s, cz = az + uz * s;
        bBatch.box(mats.rampart, cx, -1.65, cz, 2.4, 3.0, br.w + 1.1, ry, 3.0);
        bBatch.box(mats.coping, cx, -0.25, cz, 2.8, 0.35, br.w + 1.5, ry, 2.6);
      }
      // Bridge streetlamps along both parapets
      const lampsN = Math.max(2, Math.floor(len / 24));
      for (let k = 0; k <= lampsN; k++) {
        const s = 4 + ((len - 8) * k) / Math.max(1, lampsN);
        for (const side of [-1, 1]) {
          const lx = ax + ux * s + px * side * (br.w * 0.5 - 0.3);
          const lz = az + uz * s + pz * side * (br.w * 0.5 - 0.3);
          bBatch.cyl(mats.iron, lx, 2.75, lz, 0.05, 0.08, 3.2, 6);
          bBatch.box(mats.neonAmber, lx, 4.4, lz, 0.22, 0.36, 0.22);
        }
        if (k <= 1) {
          lightSources.push({ x: ax + ux * s, y: 4.2, z: az + uz * s, color: 0xffc670, intensity: 8.5, dist: 22, base: 8.5 });
        }
      }
      // Mid-bridge Military Quarantine Checkpoint Gate & Sign right at br.cutoffS (matching the marching-squares cutoff!)
      const cs = br.cutoffS ?? Math.min(len * 0.35, 22);
      const qx = ax + ux * cs, qz = az + uz * cs;
      const barW = Math.max(3.6, br.w - 1.2);
      bBatch.box(mats.coping, qx, 0.55, qz, 0.85, 1.1, barW, ry, 2.4);
      bBatch.box(mats.iron, qx, 1.9, qz, 0.18, 1.65, barW, ry);
      bBatch.box(mats.neonAmber, qx, 2.78, qz, 0.24, 0.12, barW - 0.4, ry);
      const brSign = makeWayfinderSignMaterial(br.name, br.sub, '#ffaa33');
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.96), brSign);
      pm.position.set(qx - ux * 0.58, 2.1, qz - uz * 0.58);
      pm.rotation.y = Math.atan2(-ux, -uz);
      pm.frustumCulled = false;
      pm.matrixAutoUpdate = false;
      pm.updateMatrix();
      bridgeGroup.add(pm);
      detailCull.addPoint(pm, 4, 150);
      lightSources.push({ x: qx - ux * 1.5, y: 3.1, z: qz - uz * 1.5, color: 0xffaa44, intensity: 9.0, dist: 20, base: 9.0 });
    }

    const bMeshes = bBatch.build(bridgeGroup, {
      castShadowMats: new Set([mats.rampart, mats.coping]),
      receiveShadowMats: new Set([mats.rampart, mats.coping]),
    });
    for (const m of bMeshes) m.frustumCulled = false;
    bridgeGroup.traverse((o) => { o.userData.noTerrain = true; });
  }

  // ------------------------------------------------------------------ 4. Boucle Urban Props & Tactical Cover (All 8 Downtown Zones)
  const addPlanter = (x, z, ry) => {
    collision.addBox(x, z, 2.2, 1.0, -ry, 1.1, -0.25, 'prop');
    batch.box(mats.coping, x, 0.28, z, 2.15, 0.56, 0.95, ry);
    batch.box(mats.hedge, x, 0.78, z, 1.85, 0.62, 0.68, ry);
  };
  const addBench = (x, z, ry) => {
    collision.addBox(x, z, 1.9, 0.65, -ry, 0.9, -0.25, 'prop');
    const sin = -Math.sin(ry), cos = Math.cos(ry);
    batch.box(mats.wood, x, 0.45, z, 1.85, 0.08, 0.5, ry);
    batch.box(mats.wood, x - sin * 0.2, 0.8, z + cos * 0.2, 1.85, 0.32, 0.07, ry);
    for (const s of [-0.75, 0.75]) batch.box(mats.iron, x + cos * s, 0.42, z + sin * s, 0.1, 0.84, 0.52, ry);
  };
  const addCheckpoint = (x, z, ry) => {
    collision.addBox(x, z, 2.7, 1.2, -ry, 1.25, -0.25, 'prop');
    const cos = Math.cos(ry), sin = -Math.sin(ry);
    batch.box(mats.sandbag, x, 0.42, z, 2.5, 0.84, 0.82, ry);
    batch.box(mats.sandbag, x, 0.95, z, 2.0, 0.28, 0.64, ry);
    batch.cyl(mats.drumRed, x + cos * 1.45, 0.48, z + sin * 1.45, 0.32, 0.32, 0.96, 10);
    batch.box(mats.neonAmber, x, 1.16, z, 0.6, 0.08, 0.16, ry);
  };
  const addStreetLamp = (x, z) => {
    batch.cyl(mats.iron, x, 2.25, z, 0.05, 0.09, 4.5, 6);
    batch.box(mats.iron, x, 0.16, z, 0.34, 0.32, 0.34);
    batch.box(mats.neonAmber, x, 4.45, z, 0.24, 0.38, 0.24);
    lightSources.push({ x, y: 4.35, z, color: 0xffc672, intensity: 8.0, dist: 20, base: 8.0 });
  };

  for (const zi of zoneIndices) {
    const s = seeds[zi];
    if (!s) continue;
    for (let k = 0; k < 4; k++) {
      const p = pickDowntownSpot(s[0], s[1], zi, 6, 52, 2, 8);
      if (p) addStreetLamp(p[0], p[1]);
    }
    for (let k = 0; k < 3; k++) {
      const p = pickDowntownSpot(s[0], s[1], zi, 6, 48, 2, 6.5);
      if (p) addCheckpoint(p[0], p[1], rnd() * Math.PI);
    }
    for (let k = 0; k < 3; k++) {
      const p = pickDowntownSpot(s[0], s[1], zi, 5, 46, 2, 5.5);
      if (p) addPlanter(p[0], p[1], rnd() * Math.PI);
    }
    for (let k = 0; k < 3; k++) {
      const p = pickDowntownSpot(s[0], s[1], zi, 5, 46, 2, 5.5);
      if (p) addBench(p[0], p[1], rnd() * Math.PI);
    }
  }

  const meshes = batch.build(group, {
    castShadowMats: new Set([mats.rampart, mats.coping]),
    receiveShadowMats: new Set([mats.rampart, mats.coping, mats.wood, mats.sandbag, mats.hedge]),
  });
  // Disable Three.js CPU sphere culling on terrain-displaced merged batches so nothing disappears at y = -16 m
  for (const m of meshes) m.frustumCulled = false;

  return { group, count: placed.length };
}
