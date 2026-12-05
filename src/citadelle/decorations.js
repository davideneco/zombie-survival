import * as THREE from 'three';
import { createStaticBatcher } from './materials.js';

// =====================================================================
//  Citadelle de Besançon — Surface Historical & Tactical Decorations
//  Static GPU-only batched geometry (~8 draw calls total for 80+ props!):
//   - Vauban bronze siege cannons on oak carriages + stacked cannonballs
//   - Octagonal Vauban stone sentry watchboxes (guérites)
//   - Courtyard stone fountains / wells & flagpoles with spotlights
//   - Boxwood stone planters, wrought-iron benches, sandbag redoubts,
//     wooden supply crates, hazard barrels & tactical light bollards
// =====================================================================

export function buildCitadelleDecorations({
  scene, mats, seeds, surfaceCount, collision, lightSources,
  inCitadel, insideBuilding, inHole, nearDoorDist, snapFree, nav, zoneOfSurface,
  zoneArea, rnd,
}) {
  const group = new THREE.Group();
  group.name = 'citadelle_decorations';
  scene.add(group);
  const batch = createStaticBatcher();
  const placed = [];

  const isSpotClear = (x, z, minClear = 2, doorGap = 5.5, minSpacing = 6) => {
    if (!inCitadel(x, z) || insideBuilding(x, z) || inHole(x, z)) return false;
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

  function pickClearSpot(cx, cz, zi, minR, maxR, minClear = 2, minSpacing = 6) {
    for (let t = 0; t < 60; t++) {
      const a = rnd() * Math.PI * 2;
      const r = minR + rnd() * (maxR - minR);
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const c = snapFree(x, z, 6);
      if (!c) continue;
      const wx = nav.worldX(c[0]), wz = nav.worldZ(c[1]);
      if (zoneOfSurface(wx, wz) !== zi) continue;
      if (!isSpotClear(wx, wz, minClear, 5.5, minSpacing)) continue;
      placed.push([wx, wz]);
      return [wx, wz];
    }
    return null;
  }

  // Vauban artillery cannon on oak carriage + bronze barrel + stacked cannonballs
  function addCannon(x, z, ry) {
    collision.addBox(x, z, 2.2, 1.3, -ry, 1.25, -0.25, 'prop');
    const cos = Math.cos(ry), sin = -Math.sin(ry);
    // Oak carriage cheeks + axle + transom
    batch.box(mats.oakDark, x, 0.52, z, 1.65, 0.44, 0.62, ry);
    // Wheels (left/right)
    for (const side of [-0.46, 0.46]) {
      const wx = x - sin * side, wz = z + cos * side;
      batch.cyl(mats.wood, wx, 0.46, wz, 0.46, 0.46, 0.14, 12, Math.PI / 2, ry, 0);
      batch.cyl(mats.iron, wx, 0.46, wz, 0.48, 0.48, 0.06, 12, Math.PI / 2, ry, 0);
      batch.cyl(mats.iron, wx, 0.46, wz, 0.12, 0.12, 0.18, 8, Math.PI / 2, ry, 0);
    }
    // Bronze cannon barrel slightly elevated
    batch.cyl(mats.bronze, x + cos * 0.25, 0.88, z + sin * 0.25, 0.14, 0.2, 2.35, 12, 0, ry, Math.PI / 2 - 0.14);
    batch.cyl(mats.iron, x + cos * 1.38, 1.04, z + sin * 1.38, 0.16, 0.16, 0.1, 12, 0, ry, Math.PI / 2 - 0.14);
    // Cannonball pyramid beside carriage
    const bx = x - sin * 0.88 - cos * 0.4, bz = z + cos * 0.88 - sin * 0.4;
    batch.box(mats.coping, bx, 0.08, bz, 0.65, 0.16, 0.65, ry);
    batch.cyl(mats.iron, bx - 0.12, 0.24, bz - 0.1, 0.12, 0.12, 0.18, 8);
    batch.cyl(mats.iron, bx + 0.12, 0.24, bz + 0.1, 0.12, 0.12, 0.18, 8);
    batch.cyl(mats.iron, bx, 0.42, bz, 0.12, 0.12, 0.18, 8);
  }

  // Vauban stone sentry watchbox (guérite) with pointed slate roof & neon lantern
  function addSentryBox(x, z, ry) {
    collision.addCircle(x, z, 1.05, 3.6, -0.25, 'prop');
    batch.cyl(mats.coping, x, 0.35, z, 0.96, 1.06, 0.7, 8);
    batch.cyl(mats.rampart, x, 1.7, z, 0.88, 0.92, 2.0, 8);
    // Dark doorway cutout facing forward
    const cos = Math.cos(ry), sin = -Math.sin(ry);
    batch.box(mats.iron, x + cos * 0.74, 1.4, z + sin * 0.74, 0.26, 1.75, 0.68, ry);
    batch.cyl(mats.slate, x, 3.25, z, 0.08, 1.12, 1.15, 8);
    batch.cyl(mats.bronze, x, 3.9, z, 0.04, 0.1, 0.32, 8);
    batch.box(mats.neonAmber, x + cos * 0.92, 2.55, z + sin * 0.92, 0.16, 0.22, 0.22, ry);
    lightSources.push({ x: x + cos * 1.1, y: 2.6, z: z + sin * 1.1, color: 0xffaa45, intensity: 6.5, dist: 14, base: 6.5 });
  }

  // Octagonal stone courtyard fountain / cistern
  function addFountain(x, z) {
    collision.addCircle(x, z, 2.15, 1.3, -0.25, 'prop');
    batch.cyl(mats.coping, x, 0.32, z, 2.05, 2.15, 0.64, 10);
    batch.cyl(mats.rampart, x, 0.95, z, 0.55, 0.68, 1.3, 8);
    batch.cyl(mats.coping, x, 1.55, z, 0.92, 0.45, 0.28, 10);
    batch.cyl(mats.neonCyan, x, 0.68, z, 1.78, 1.78, 0.06, 10);
    lightSources.push({ x, y: 1.8, z, color: 0x00e5ff, intensity: 6.0, dist: 14, base: 6.0 });
  }

  // Pruned boxwood stone planter
  function addPlanter(x, z, ry) {
    collision.addBox(x, z, 2.2, 1.0, -ry, 1.1, -0.25, 'prop');
    batch.box(mats.coping, x, 0.28, z, 2.15, 0.56, 0.95, ry);
    batch.box(mats.hedge, x, 0.78, z, 1.85, 0.62, 0.68, ry);
  }

  // Wrought-iron + oak courtyard bench
  function addBench(x, z, ry) {
    collision.addBox(x, z, 1.9, 0.65, -ry, 0.9, -0.25, 'prop');
    const sin = -Math.sin(ry), cos = Math.cos(ry);
    batch.box(mats.wood, x, 0.45, z, 1.85, 0.08, 0.5, ry);
    batch.box(mats.wood, x - sin * 0.2, 0.8, z + cos * 0.2, 1.85, 0.32, 0.07, ry);
    for (const s of [-0.75, 0.75]) {
      batch.box(mats.iron, x + cos * s, 0.42, z + sin * s, 0.1, 0.84, 0.52, ry);
    }
  }

  // Tall Vauban flagpole with red/blue Citadelle pennant + amber spot
  function addFlagpole(x, z, red = false) {
    collision.addCircle(x, z, 0.4, 3.0, -0.25, 'prop');
    batch.cyl(mats.coping, x, 0.35, z, 0.45, 0.55, 0.7, 8);
    batch.cyl(mats.iron, x, 4.4, z, 0.05, 0.09, 7.6, 8);
    batch.cyl(mats.bronze, x, 8.3, z, 0.14, 0.14, 0.18, 8);
    batch.box(red ? mats.bannerRed : mats.bannerBlue, x + 0.95, 7.35, z, 1.8, 1.05, 0.06, 0.15);
    batch.box(mats.neonAmber, x, 0.8, z, 0.52, 0.07, 0.52);
  }

  // Military command tarp shelter / sandbag bunker + ammo crates & barrel
  function addCommandPost(x, z, ry) {
    collision.addBox(x, z, 2.8, 2.2, -ry, 2.3, -0.25, 'prop');
    const cos = Math.cos(ry), sin = -Math.sin(ry);
    for (const sx of [-1.2, 1.2]) {
      for (const sz of [-0.9, 0.9]) {
        batch.cyl(mats.iron, x + cos * sx - sin * sz, 1.15, z + sin * sx + cos * sz, 0.05, 0.05, 2.3, 6);
      }
    }
    batch.box(mats.canvasTarp, x, 2.28, z, 2.7, 0.1, 2.1, ry);
    batch.box(mats.sandbag, x, 0.42, z + cos * 0.75, 2.4, 0.84, 0.75, ry);
    batch.box(mats.wood, x - cos * 0.55, 0.5, z - sin * 0.55, 1.1, 1.0, 0.85, ry);
    batch.cyl(mats.drumRed, x + cos * 0.6, 0.48, z + sin * 0.6, 0.32, 0.32, 0.96, 10);
    batch.box(mats.neonCyan, x, 2.18, z, 1.6, 0.05, 0.08, ry);
    lightSources.push({ x, y: 2.05, z, color: 0x00e5ff, intensity: 5.5, dist: 12, base: 5.5 });
  }

  //Crate + Barrel tactical cluster
  function addSupplyCluster(x, z, ry) {
    collision.addBox(x, z, 1.9, 1.2, -ry, 1.1, -0.25, 'prop');
    const cos = Math.cos(ry), sin = -Math.sin(ry);
    batch.box(mats.wood, x - cos * 0.35, 0.5, z - sin * 0.35, 1.0, 1.0, 1.0, ry);
    batch.box(mats.iron, x - cos * 0.35, 0.96, z - sin * 0.35, 1.04, 0.07, 1.04, ry);
    batch.cyl(mats.drumRed, x + cos * 0.52, 0.48, z + sin * 0.52, 0.32, 0.32, 0.96, 10);
    batch.cyl(mats.iron, x + cos * 0.52, 0.72, z + sin * 0.52, 0.33, 0.33, 0.06, 10);
  }

  // Place rich thematic decorations across all 8 surface zones
  for (let zi = 0; zi < surfaceCount; zi++) {
    const s = seeds[zi];
    if (!s) continue;
    const area = zoneArea[zi] || 2000;
    const density = area > 4000 ? 1.5 : 1.0;

    // 1 cannon per surface zone (6+ across fortress)
    const cSp = pickClearSpot(s[0], s[1], zi, 4.5, 19, 2, 5.5);
    if (cSp) addCannon(cSp[0], cSp[1], rnd() * Math.PI * 2);

    // Sentry watchbox in gate/courtyard zones
    if (zi % 2 === 0 || zi === 0 || zi === 7) {
      const gSp = pickClearSpot(s[0], s[1], zi, 5.5, 22, 2, 5.5);
      if (gSp) addSentryBox(gSp[0], gSp[1], rnd() * Math.PI * 2);
    }

    // Courtyard fountain in the two grand courtyards / esplanade (zones 2 and 4)
    if (zi === 2 || zi === 4) {
      const fSp = pickClearSpot(s[0], s[1], zi, 4.5, 16, 3, 6.5);
      if (fSp) addFountain(fSp[0], fSp[1]);
    }

    // Flagpoles & military command tents in key zones
    if (zi === 0 || zi === 3 || zi === 5 || zi === 7) {
      const flSp = pickClearSpot(s[0], s[1], zi, 5.5, 20, 2, 5.0);
      if (flSp) addFlagpole(flSp[0], flSp[1], zi % 2 === 1);
    }
    if (zi === 1 || zi === 4 || zi === 6) {
      const cmdSp = pickClearSpot(s[0], s[1], zi, 6.0, 21, 3, 6.0);
      if (cmdSp) addCommandPost(cmdSp[0], cmdSp[1], rnd() * Math.PI * 2);
    }

    // Planters, benches & supply clusters for cover + life
    const nPlanters = Math.round(2 * density);
    for (let i = 0; i < nPlanters; i++) {
      const pSp = pickClearSpot(s[0], s[1], zi, 4.5, 23, 2, 4.5);
      if (pSp) addPlanter(pSp[0], pSp[1], rnd() * Math.PI);
    }
    const nBenches = Math.round(2 * density);
    for (let i = 0; i < nBenches; i++) {
      const bSp = pickClearSpot(s[0], s[1], zi, 4.5, 23, 2, 4.5);
      if (bSp) addBench(bSp[0], bSp[1], rnd() * Math.PI);
    }
    const nSupplies = Math.round(3 * density);
    for (let i = 0; i < nSupplies; i++) {
      const sSp = pickClearSpot(s[0], s[1], zi, 4.5, 24, 2, 4.5);
      if (sSp) addSupplyCluster(sSp[0], sSp[1], rnd() * Math.PI);
    }
  }

  batch.build(group, {
    castShadowMats: new Set([mats.rampart, mats.bronze, mats.slate]),
    receiveShadowMats: new Set([mats.rampart, mats.coping, mats.wood, mats.sandbag, mats.hedge]),
  });

  return { group, count: placed.length };
}
