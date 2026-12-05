import * as THREE from 'three';
import { createStaticBatcher, makeNeonSignMaterial } from './materials.js';

// =====================================================================
//  Sous-sols voûtés & néon de la Citadelle de Besançon (casemates & arsenal).
//  - Deux zones souterraines connectées à y = -4.2 m :
//      1) Casemates du Front Royal (x -42..48, z -106..-68 + galerie x 38..50, z -68..-20)
//      2) Souterrains de l'Arsenal (x 36..108, z 36..118 + galerie x 38..50, z -20..36)
//  - Trois escaliers en pierre haute lisibilité (marches rainurées claires + contremarches
//    sombres + nez de marche ambre sur CHAQUE marche + garde-corps fer/néon + portiques).
//  - Toute la géométrie statique est fusionnée par matériau (gpuOnly, ~10 draw calls).
//  - Murs souterrains bornés en hauteur (y0 = -4.5, h = -0.1) pour ne jamais bloquer la surface.
// =====================================================================

export function buildCitadelleBasements({ scene, levels, collision, lightSources, addDoor, zoneIndexByName, mats }) {
  const Y = -4.2;
  const CEIL_Y = -0.45;
  const WALL_H = CEIL_Y - Y;
  const Y0 = -4.5, H_TOP = -0.1;

  const root = new THREE.Group();
  root.name = 'citadelle_basements';
  scene.add(root);

  const {
    basementWall: stoneMat,
    basementFloor: floorMat,
    basementVault: vaultMat,
    coping: trimMat,
    stairTread,
    stairRiser,
    iron: ironMat,
    wood: woodMat,
    oakDark,
    sandbag: sandbagMat,
    drumRed,
    neonCyan,
    neonViolet,
    neonAmber,
  } = mats;

  const batch = createStaticBatcher();

  const regCas = levels.addRegion('Casemates du Front Royal', Y, 'floor', { ground: true, navCell: 0.5, navMargin: 0.35 });
  const regArs = levels.addRegion("Souterrains de l'Arsenal", Y, 'floor', { ground: true, navCell: 0.5, navMargin: 0.35 });

  // Helper to add axis-aligned floor slab + vaulted ceiling + transverse stone ribs + neon ceiling tubes
  const rects = []; // { x0, x1, z0, z1, region }
  function addChamber(region, x0, z0, x1, z1, hasCeiling = true) {
    rects.push({ x0, x1, z0, z1, region });
    levels.addPoly(region, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], Y);
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const isArs = region === regArs;
    const neonMat = isArs ? neonViolet : neonCyan;
    const neonHex = isArs ? 0xb84dff : 0x00e5ff;

    batch.box(floorMat, cx, Y - 0.125, cz, w, 0.25, d, 0, 2.8);
    if (hasCeiling) {
      batch.box(vaultMat, cx, CEIL_Y + 0.175, cz, w + 0.6, 0.35, d + 0.6, 0, 3.6);
      const alongZ = d >= w;
      const span = alongZ ? d : w;
      const n = Math.max(2, Math.floor(span / 8));
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const rx = alongZ ? cx : x0 + w * t;
        const rz = alongZ ? z0 + d * t : cz;
        if (alongZ) {
          batch.box(stoneMat, rx, CEIL_Y - 0.16, rz, w - 0.2, 0.38, 0.62, 0, 3.0);
          batch.box(trimMat, x0 + 0.45, CEIL_Y - 0.45, rz, 0.6, 0.45, 0.7, 0, 2.4);
          batch.box(trimMat, x1 - 0.45, CEIL_Y - 0.45, rz, 0.6, 0.45, 0.7, 0, 2.4);
        } else {
          batch.box(stoneMat, rx, CEIL_Y - 0.16, rz, 0.62, 0.38, d - 0.2, 0, 3.0);
          batch.box(trimMat, rx, CEIL_Y - 0.45, z0 + 0.45, 0.7, 0.45, 0.6, 0, 2.4);
          batch.box(trimMat, rx, CEIL_Y - 0.45, z1 - 0.45, 0.7, 0.45, 0.6, 0, 2.4);
        }
        const bayX = alongZ ? cx : x0 + w * ((i - 0.5) / n);
        const bayZ = alongZ ? z0 + d * ((i - 0.5) / n) : cz;
        const tubeLen = Math.min(7.5, (alongZ ? w : d) * 0.46);
        if (alongZ) {
          batch.box(ironMat, bayX, CEIL_Y - 0.08, bayZ, tubeLen + 0.24, 0.1, 0.22);
          batch.box(neonMat, bayX, CEIL_Y - 0.14, bayZ, tubeLen, 0.06, 0.11);
        } else {
          batch.box(ironMat, bayX, CEIL_Y - 0.08, bayZ, 0.22, 0.1, tubeLen + 0.24);
          batch.box(neonMat, bayX, CEIL_Y - 0.14, bayZ, 0.11, 0.06, tubeLen);
        }
        if (i % 2 === 1) {
          lightSources.push({ x: bayX, y: CEIL_Y - 0.4, z: bayZ, color: neonHex, intensity: 6.5, dist: 18, base: 6.5, basement: true });
        }
      }
    }
  }

  // Wall segment (ashlar masonry + stone plinth + neon baseboard strip + height-banded collision)
  function addWall(ax, az, bx, bz, { thick = 0.65, neon = null, neonSide = 0 } = {}) {
    collision.addSegment(ax, az, bx, bz, H_TOP, Y0, 'wall');
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const ry = -Math.atan2(dz, dx);
    batch.box(stoneMat, mx, Y + WALL_H / 2, mz, len, WALL_H, thick, ry, 3.2);
    batch.box(trimMat, mx, Y + 0.22, mz, len, 0.44, thick + 0.18, ry, 2.6);
    batch.box(trimMat, mx, CEIL_Y - 0.14, mz, len, 0.26, thick + 0.16, ry, 2.6);
    if (neon && len >= 3) {
      const nx = -dz / len, nz = dx / len;
      const off = (thick / 2 + 0.11) * (neonSide || 1);
      batch.box(neon, mx + nx * off, Y + 0.48, mz + nz * off, len - 0.6, 0.075, 0.06, ry);
    }
  }

  // Framed underground stone doorway trim (jamb pilasters + stone lintel)
  function addArchFrame(cx, cz, width, ry = 0, neonMat = neonCyan) {
    const ux = Math.cos(ry), uz = -Math.sin(ry);
    const hw = width / 2 + 0.28;
    batch.box(trimMat, cx - ux * hw, Y + WALL_H / 2, cz - uz * hw, 0.65, WALL_H, 0.95, ry, 2.2);
    batch.box(trimMat, cx + ux * hw, Y + WALL_H / 2, cz + uz * hw, 0.65, WALL_H, 0.95, ry, 2.2);
    batch.box(trimMat, cx, CEIL_Y - 0.25, cz, width + 0.9, 0.52, 0.95, ry, 2.2);
    batch.box(neonMat, cx, CEIL_Y - 0.54, cz, width + 0.1, 0.07, 0.12, ry);
  }

  // Structural pillar inside a hall
  function addPillar(cx, cz, size = 1.8, neonMat = neonCyan) {
    collision.addBox(cx, cz, size, size, 0, H_TOP, Y0, 'wall');
    batch.box(stoneMat, cx, Y + WALL_H / 2, cz, size, WALL_H, size, 0, 2.6);
    batch.box(trimMat, cx, Y + 0.26, cz, size + 0.34, 0.52, size + 0.34, 0, 2.4);
    batch.box(trimMat, cx, CEIL_Y - 0.22, cz, size + 0.36, 0.44, size + 0.36, 0, 2.4);
    const band = size + 0.12;
    batch.box(neonMat, cx, Y + WALL_H - 0.68, cz, band, 0.07, band);
    batch.box(neonMat, cx, Y + 0.56, cz, band, 0.06, band);
  }

  // Wall sconce / amber torch
  function addTorch(x, z, y = Y + 2.45) {
    batch.box(ironMat, x, y - 0.06, z, 0.24, 0.38, 0.24);
    batch.box(ironMat, x, y + 0.18, z, 0.34, 0.07, 0.34);
    batch.box(neonAmber, x, y + 0.04, z, 0.14, 0.22, 0.14);
    lightSources.push({ x, y, z, color: 0xff9f45, intensity: 7.2, dist: 14, base: 7.2, basement: true });
  }

  // Munitions / crate tactical prop cluster
  function addCrateCluster(x, z, w = 1.2, d = 1.1, h = 1.05, rot = 0, withBarrel = false) {
    collision.addBox(x, z, w + (withBarrel ? 0.9 : 0), d, rot, Y + h, Y0, 'prop');
    batch.box(woodMat, x, Y + h / 2, z, w, h, d, rot, 1.5);
    batch.box(ironMat, x, Y + h - 0.06, z, w + 0.04, 0.08, d + 0.04, rot);
    batch.box(ironMat, x, Y + 0.08, z, w + 0.04, 0.08, d + 0.04, rot);
    if (withBarrel) {
      const bx = x + Math.cos(rot) * (w * 0.55 + 0.35), bz = z - Math.sin(rot) * (w * 0.55 + 0.35);
      batch.cyl(drumRed, bx, Y + 0.48, bz, 0.32, 0.32, 0.96, 10);
      batch.cyl(ironMat, bx, Y + 0.72, bz, 0.335, 0.335, 0.06, 10);
      batch.cyl(ironMat, bx, Y + 0.24, bz, 0.335, 0.335, 0.06, 10);
    }
  }

  // Underground wooden bench along masonry wall
  function addBench(x, z, ry = 0) {
    collision.addBox(x, z, 1.9, 0.55, -ry, Y + 0.55, Y0, 'prop');
    batch.box(oakDark, x, Y + 0.46, z, 1.85, 0.08, 0.5, ry);
    batch.box(ironMat, x - Math.cos(ry) * 0.72, Y + 0.22, z + Math.sin(ry) * 0.72, 0.1, 0.44, 0.44, ry);
    batch.box(ironMat, x + Math.cos(ry) * 0.72, Y + 0.22, z - Math.sin(ry) * 0.72, 0.1, 0.44, 0.44, ry);
  }

  // ------------------------------------------------------------------ 1. Chambers
  addChamber(regCas, -42, -106, 48, -68);
  addChamber(regCas, 38, -68, 50, -20);
  addChamber(regArs, 38, -20, 50, 36);
  addChamber(regArs, 36, 36, 108, 118);

  // Outer masonry walls — Casemates du Front Royal (cyan neon baseboard rails)
  addWall(-42, -106, 48, -106, { neon: neonCyan, neonSide: 1 });
  addWall(48, -106, 48, -68, { neon: neonCyan, neonSide: -1 });
  addWall(-42, -68, 38, -68, { neon: neonCyan, neonSide: -1 });
  addWall(48, -68, 50, -68);
  addWall(-42, -106, -42, -101.2);
  addWall(-42, -96.8, -42, -68, { neon: neonCyan, neonSide: 1 });
  addArchFrame(-42, -99, 4.0, Math.PI / 2, neonCyan);

  // Connecting gallery walls + framed portal at z = -20
  addWall(38, -68, 38, -20, { neon: neonCyan, neonSide: 1 });
  addWall(50, -68, 50, -20, { neon: neonCyan, neonSide: -1 });
  addWall(38, -20, 38, 36, { neon: neonViolet, neonSide: 1 });
  addWall(50, -20, 50, 36, { neon: neonViolet, neonSide: -1 });
  addArchFrame(44, -20, 11.4, 0, neonViolet);
  addArchFrame(44, 36, 11.4, 0, neonViolet);

  // Outer masonry walls — Arsenal (violet neon baseboard rails)
  addWall(36, 36, 38, 36);
  addWall(50, 36, 108, 36, { neon: neonViolet, neonSide: 1 });
  addWall(108, 36, 108, 118, { neon: neonViolet, neonSide: -1 });
  addWall(36, 118, 72.8, 118, { neon: neonViolet, neonSide: -1 });
  addWall(77.2, 118, 108, 118, { neon: neonViolet, neonSide: -1 });
  addArchFrame(75, 118, 4.0, 0, neonViolet);
  addWall(36, 36, 36, 118, { neon: neonViolet, neonSide: 1 });

  // Tactical stone pillars (cover & kiting lanes)
  for (const px of [-24, -4, 16, 34]) {
    addPillar(px, -94, 1.8, neonCyan);
    addPillar(px, -80, 1.8, neonCyan);
  }
  for (const [px, pz] of [[54, 54], [54, 82], [54, 104], [76, 58], [76, 86], [94, 68], [94, 96]]) {
    addPillar(px, pz, 1.8, neonViolet);
  }

  // Pack-a-Punch Neon Sanctuary Platform in the heart of the Arsenal (65, Y, 72)
  {
    const px = 65, pz = 72;
    batch.box(trimMat, px, Y + 0.03, pz, 7.2, 0.06, 7.2, 0, 2.2);
    for (const s of [-1, 1]) {
      batch.box(neonViolet, px, Y + 0.075, pz + s * 3.45, 7.0, 0.05, 0.11);
      batch.box(neonViolet, px + s * 3.45, Y + 0.075, pz, 0.11, 0.05, 7.0);
      batch.box(neonCyan, px, Y + 0.075, pz + s * 2.55, 5.1, 0.04, 0.07);
      batch.box(neonCyan, px + s * 2.55, Y + 0.075, pz, 0.07, 0.04, 5.1);
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bx = px + sx * 3.4, bz = pz + sz * 3.4;
        batch.box(ironMat, bx, Y + WALL_H / 2, bz, 0.28, WALL_H, 0.28);
        batch.box(neonViolet, bx, Y + WALL_H / 2, bz, 0.1, WALL_H - 0.5, 0.34);
        batch.box(neonCyan, bx, Y + 0.35, bz, 0.42, 0.12, 0.42);
      }
    }
    for (const s of [-1, 1]) {
      batch.box(neonViolet, px, CEIL_Y - 0.22, pz + s * 3.4, 7.0, 0.1, 0.12);
      batch.box(neonViolet, px + s * 3.4, CEIL_Y - 0.22, pz, 0.12, 0.1, 7.0);
    }
    lightSources.push({ x: px, y: Y + 2.6, z: pz, color: 0xc055ff, intensity: 11, dist: 20, base: 11, basement: true });
    lightSources.push({ x: px, y: Y + 1.4, z: pz + 2.6, color: 0x00e5ff, intensity: 6.5, dist: 14, base: 6.5, basement: true });
  }

  // Tactical cover clusters, benches, sandbag positions & drums underground
  addCrateCluster(-14, -103, 1.4, 1.0, 1.1, 0.1, true);
  addCrateCluster(24, -71, 1.6, 1.0, 1.0, -0.2, true);
  addCrateCluster(-32, -88, 1.2, 0.9, 0.95, 0.25, false);
  addCrateCluster(64, 42, 1.5, 1.1, 1.1, 0.3, true);
  addCrateCluster(98, 110, 1.4, 1.4, 1.2, 0.15, true);
  addCrateCluster(42, 84, 1.3, 1.0, 1.0, -0.15, false);
  addBench(-24, -70, 0);
  addBench(0, -104, 0);
  addBench(82, 38, 0);
  addBench(40, 115, 0);
  batch.box(sandbagMat, 40.2, Y + 0.42, -26, 2.2, 0.84, 0.85, 0.1);
  batch.box(sandbagMat, 47.8, Y + 0.42, -13, 2.2, 0.84, 0.85, -0.1);
  batch.box(sandbagMat, 40.5, Y + 0.42, 31, 2.4, 0.84, 0.82, -0.15);

  for (const x of [-34, -14, 6, 26, 44]) {
    addTorch(x, -105.4);
    addTorch(x, -68.6);
  }
  for (const z of [-54, -36, -4, 18]) addTorch(38.6, z);
  for (const [tx, tz] of [[42, 42], [68, 36.6], [100, 36.6], [107.4, 64], [107.4, 94], [64, 117.4], [92, 117.4], [36.6, 76], [36.6, 104]]) {
    addTorch(tx, tz);
  }

  // ------------------------------------------------------------------ 2. Stairwells (surface <-> y = -4.2)
  const stairEntries = [];
  const stairDoors = [];

  function addStairwell({ name, targetReg, x0, x1, z0, z1, dir, zoneName }) {
    const holePts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    levels.addGroundHole(holePts);

    const stairReg = levels.addRegion(name, Y / 2, 'stair');
    const N_STEPS = 20;
    const isX = dir === '+x';
    const len = isX ? (x1 - x0) : (z1 - z0);
    const width = isX ? (z1 - z0) : (x1 - x0);
    const mid = isX ? (z0 + z1) / 2 : (x0 + x1) / 2;
    const isArs = targetReg === regArs;
    const accentMat = isArs ? neonViolet : neonCyan;
    const accentHex = isArs ? 0xb84dff : 0x00e5ff;
    const accentCss = isArs ? '#c060ff' : '#00e5ff';

    // Smooth walk ramp for Levels.floorAt
    if (isX) {
      levels.addQuad(stairReg, [x0, 0, z0], [x0, 0, z1], [x1, Y, z1], [x1, Y, z0]);
    } else {
      levels.addQuad(stairReg, [x0, 0, z0], [x1, 0, z0], [x1, Y, z1], [x0, Y, z1]);
    }

    // High-contrast staircase steps: dark riser + grooved light limestone tread with projecting nosing + neon strip on EVERY step!
    const stepLen = len / N_STEPS;
    const stepH = Math.abs(Y) / N_STEPS;
    const treadH = 0.065;
    const riserH = Math.max(0.24, stepH + 0.14);
    for (let i = 0; i < N_STEPS; i++) {
      const topY = -i * stepH;
      if (isX) {
        const sx = x0 + (i + 0.5) * stepLen;
        // Dark vertical stone/iron riser body underneath tread
        batch.box(stairRiser, sx, topY - treadH - riserH / 2, mid, stepLen - 0.01, riserH, width - 0.12, 0, 1.5);
        // Bright grooved stone tread overhanging by 4 cm at the step edge (+x side = down edge)
        batch.box(stairTread, sx + 0.02, topY - treadH / 2, mid, stepLen + 0.05, treadH, width - 0.08, 0, 1.4);
        // Luminous amber safety edge strip on EVERY step edge so depth is unmistakable from above
        batch.box(neonAmber, sx + stepLen * 0.49, topY + 0.008, mid, 0.045, 0.02, width - 0.36);
      } else {
        const sz = z0 + (i + 0.5) * stepLen;
        batch.box(stairRiser, mid, topY - treadH - riserH / 2, sz, width - 0.12, riserH, stepLen - 0.01, 0, 1.5);
        batch.box(stairTread, mid, topY - treadH / 2, sz + 0.02, width - 0.08, treadH, stepLen + 0.05, 0, 1.4);
        batch.box(neonAmber, mid, topY + 0.008, sz + stepLen * 0.49, width - 0.36, 0.02, 0.045);
      }
    }

    // Wrought-iron stepped handrails along both sides of the descending staircase (visual cue + depth)
    for (let i = 0; i < N_STEPS; i++) {
      const tMid = (i + 0.5) / N_STEPS;
      const railY = -i * stepH + 0.85;
      if (isX) {
        const rx = x0 + tMid * len;
        for (const sz of [z0 + 0.25, z1 - 0.25]) {
          batch.box(ironMat, rx, railY - 0.4, sz, 0.05, 0.8, 0.05);
          batch.box(ironMat, rx, railY, sz, stepLen + 0.04, 0.06, 0.06);
          if (i % 2 === 0) batch.box(accentMat, rx, railY + 0.04, sz, stepLen, 0.025, 0.04);
        }
      } else {
        const rz = z0 + tMid * len;
        for (const sx of [x0 + 0.25, x1 - 0.25]) {
          batch.box(ironMat, sx, railY - 0.4, rz, 0.05, 0.8, 0.05);
          batch.box(ironMat, sx, railY, rz, 0.06, 0.06, stepLen + 0.04);
          if (i % 2 === 0) batch.box(accentMat, sx, railY + 0.04, rz, 0.04, 0.025, stepLen);
        }
      }
    }

    // Subterranean enclosing walls + surface safety parapet (1.08 m high) + neon portal archway
    const paraH = 1.08;
    const archH = 3.25;
    if (isX) {
      for (const sz of [z0, z1]) {
        collision.addSegment(x0, sz, x1, sz, 0.2, Y0, 'wall');
        collision.addSegment(x0, sz, x1, sz, paraH, -0.2, 'wall');
        batch.box(stoneMat, (x0 + x1) / 2, (Y + paraH) / 2, sz, len + 0.4, Math.abs(Y) + paraH, 0.38, 0, 2.8);
        batch.box(trimMat, (x0 + x1) / 2, paraH + 0.09, sz, len + 0.55, 0.18, 0.52, 0, 2.4);
        batch.box(accentMat, (x0 + x1) / 2, paraH + 0.2, sz, len - 0.4, 0.055, 0.08);
        batch.box(ironMat, x0 + 0.15, archH / 2, sz, 0.32, archH, 0.36);
        batch.box(accentMat, x0 - 0.02, archH / 2 + 0.2, sz, 0.07, archH - 0.6, 0.1);
      }
      batch.box(ironMat, x0 + 0.15, archH + 0.12, mid, 0.42, 0.34, width + 0.65);
      batch.box(accentMat, x0 - 0.07, archH + 0.12, mid, 0.08, 0.16, width + 0.3);
      batch.box(accentMat, x0 + 0.37, archH + 0.12, mid, 0.08, 0.16, width + 0.3);
      collision.addSegment(x1, z0, x1, z1, paraH, -0.2, 'wall');
      batch.box(stoneMat, x1, paraH / 2, mid, 0.42, paraH + 0.2, width + 0.45, 0, 2.6);
      batch.box(trimMat, x1, paraH + 0.12, mid, 0.54, 0.18, width + 0.6, 0, 2.4);
      lightSources.push({ x: x0 - 0.8, y: archH - 0.2, z: mid, color: accentHex, intensity: 8.5, dist: 16, base: 8.5 });
    } else {
      for (const sx of [x0, x1]) {
        collision.addSegment(sx, z0, sx, z1, 0.2, Y0, 'wall');
        collision.addSegment(sx, z0, sx, z1, paraH, -0.2, 'wall');
        batch.box(stoneMat, sx, (Y + paraH) / 2, (z0 + z1) / 2, 0.38, Math.abs(Y) + paraH, len + 0.4, 0, 2.8);
        batch.box(trimMat, sx, paraH + 0.09, (z0 + z1) / 2, 0.52, 0.18, len + 0.55, 0, 2.4);
        batch.box(accentMat, sx, paraH + 0.2, (z0 + z1) / 2, 0.08, 0.055, len - 0.4);
        batch.box(ironMat, sx, archH / 2, z0 + 0.15, 0.36, archH, 0.32);
        batch.box(accentMat, sx, archH / 2 + 0.2, z0 - 0.02, 0.1, archH - 0.6, 0.07);
      }
      batch.box(ironMat, mid, archH + 0.12, z0 + 0.15, width + 0.65, 0.34, 0.42);
      batch.box(accentMat, mid, archH + 0.12, z0 - 0.07, width + 0.3, 0.16, 0.08);
      batch.box(accentMat, mid, archH + 0.12, z0 + 0.37, width + 0.3, 0.16, 0.08);
      collision.addSegment(x0, z1, x1, z1, paraH, -0.2, 'wall');
      batch.box(stoneMat, mid, paraH / 2, z1, width + 0.45, paraH + 0.2, 0.42, 0, 2.6);
      batch.box(trimMat, mid, paraH + 0.12, z1, width + 0.6, 0.18, 0.54, 0, 2.4);
      lightSources.push({ x: mid, y: archH - 0.2, z: z0 - 0.8, color: accentHex, intensity: 8.5, dist: 16, base: 8.5 });
    }

    // Levels link (surface region 0 -> targetReg)
    const path = isX
      ? [[x0 - 1.2, 0, mid], [x0 + 0.2, 0, mid], [x1 - 0.2, Y, mid], [x1 + 1.5, Y, mid]]
      : [[mid, 0, z0 - 1.2], [mid, 0, z0 + 0.2], [mid, Y, z1 - 0.2], [mid, Y, z1 + 1.5]];
    const link = levels.addLink(name, 0, targetReg, path, stairReg);
    link.closed = true;

    // Paid iron-bar gate with tight end overlap so players cannot clip around jambs
    const gx = isX ? x0 + 0.15 : mid, gz = isX ? mid : z0 + 0.15;
    const gateRot = isX ? Math.PI / 2 : 0;
    const gateGroup = new THREE.Group();
    gateGroup.position.set(gx, 0, gz);
    gateGroup.rotation.y = gateRot;
    const gBatch = createStaticBatcher();
    const barCount = 7;
    for (let i = 0; i < barCount; i++) {
      const bx = -width / 2 + 0.25 + (i / (barCount - 1)) * (width - 0.5);
      gBatch.cyl(ironMat, bx, 1.15, 0, 0.035, 0.035, 2.3, 6);
    }
    gBatch.box(ironMat, 0, 1.1, 0, width - 0.1, 0.12, 0.09);
    gBatch.box(ironMat, 0, 2.25, 0, width - 0.1, 0.12, 0.1);
    gBatch.box(accentMat, 0, 2.15, 0, width - 0.25, 0.06, 0.12);
    gBatch.build(gateGroup);

    const zi = zoneIndexByName(zoneName);
    const price = zi >= 0 ? (zi === zoneIndexByName('Casemates du Front Royal') ? 1250 : 1500) : 1250;
    const signMat = makeNeonSignMaterial(price, zoneName, { accent: accentCss, subtitle: 'ACCÈS SOUS-SOL · ↓ -4,2 M' });
    const signGeo = new THREE.PlaneGeometry(2.25, 0.84);
    const sign1 = new THREE.Mesh(signGeo, signMat);
    sign1.position.set(0, 1.48, -0.14);
    sign1.rotation.y = Math.PI;
    const sign2 = new THREE.Mesh(signGeo, signMat);
    sign2.position.set(0, 1.48, 0.14);
    gateGroup.add(sign1, sign2);
    root.add(gateGroup);

    // Extend collision 0.35 m past stairwell inner width so it overlaps cleanly with side parapets
    const seg = isX
      ? collision.addSegment(gx, z0 - 0.35, gx, z1 + 0.35, 2.8, -0.4, 'wall')
      : collision.addSegment(x0 - 0.35, gz, x1 + 0.35, gz, 2.8, -0.4, 'wall');

    const hitA = isX ? { x: gx - 1.1, z: mid, y: 0 } : { x: mid, z: gz - 1.1, y: 0 };
    const hitB = isX ? { x: gx + 1.1, z: mid, y: 0 } : { x: mid, z: gz + 1.1, y: 0 };
    const doorObj = {
      name: zoneName,
      price,
      a: 0,
      b: zi,
      open: false,
      segs: [seg],
      cells: [],
      meshes: [gateGroup],
      hit: [hitA, hitB],
      links: [link],
      area: 'basement',
    };
    addDoor(doorObj);
    stairDoors.push(doorObj);
    stairEntries.push({ name, x0, x1, z0, z1, dir, link, stairReg, targetReg, door: doorObj, top: path[0], bot: path[path.length - 1] });
    addTorch(isX ? x0 + 3.0 : mid, isX ? mid : z0 + 3.0, -1.4);
  }

  addStairwell({ name: 'Escalier Esplanade -> Casemates', targetReg: regCas, x0: -54, x1: -40, z0: -101, z1: -97, dir: '+x', zoneName: 'Casemates du Front Royal' });
  addStairwell({ name: 'Escalier Cour Nord -> Arsenal', targetReg: regArs, x0: 84, x1: 98, z0: 42, z1: 46, dir: '+x', zoneName: "Souterrains de l'Arsenal" });
  addStairwell({ name: 'Escalier Cour Sud -> Arsenal', targetReg: regArs, x0: 73, x1: 77, z0: 99, z1: 113, dir: '+z', zoneName: "Souterrains de l'Arsenal" });

  // ------------------------------------------------------------------ 3. Underground tunnel gate (Casemates <-> Arsenal at z = -20)
  const linkTunnel = levels.addLink('Galerie Casemates <-> Arsenal', regCas, regArs, [
    [44, Y, -23], [44, Y, -20], [44, Y, -17],
  ]);
  linkTunnel.closed = true;

  const tGate = new THREE.Group();
  tGate.position.set(44, Y, -20);
  const tBatch = createStaticBatcher();
  for (let i = 0; i < 9; i++) {
    const bx = -5.4 + (i / 8) * 10.8;
    tBatch.cyl(ironMat, bx, WALL_H / 2, 0, 0.045, 0.045, WALL_H, 6);
  }
  tBatch.box(ironMat, 0, 1.4, 0, 11.8, 0.14, 0.1);
  tBatch.box(ironMat, 0, WALL_H - 0.15, 0, 11.8, 0.16, 0.14);
  tBatch.box(neonViolet, 0, WALL_H - 0.3, 0, 11.2, 0.07, 0.16);
  tBatch.build(tGate);

  const ziCas = zoneIndexByName('Casemates du Front Royal');
  const ziArs = zoneIndexByName("Souterrains de l'Arsenal");
  const tSignGeo = new THREE.PlaneGeometry(2.35, 0.88);
  const s1 = new THREE.Mesh(tSignGeo, makeNeonSignMaterial(1500, "Souterrains de l'Arsenal", { accent: '#c060ff', subtitle: 'GALERIE · PACK-A-PUNCH' }));
  s1.position.set(0, 1.8, -0.16); s1.rotation.y = Math.PI;
  const s2 = new THREE.Mesh(tSignGeo, makeNeonSignMaterial(1500, 'Casemates du Front Royal', { accent: '#00e5ff', subtitle: 'GALERIE SOUTERRAINE' }));
  s2.position.set(0, 1.8, 0.16);
  tGate.add(s1, s2);
  root.add(tGate);
  const tSeg = collision.addSegment(37.5, -20, 50.5, -20, H_TOP, Y0, 'wall');
  addDoor({
    name: "Galerie de l'Arsenal",
    price: 1500,
    a: ziCas,
    b: ziArs,
    open: false,
    segs: [tSeg],
    cells: [],
    meshes: [tGate],
    hit: [{ x: 44, z: -21.2, y: Y }, { x: 44, z: -18.8, y: Y }],
    links: [linkTunnel],
    area: 'basement',
  });

  batch.build(root, {
    receiveShadowMats: new Set([stoneMat, floorMat, trimMat, stairTread, stairRiser]),
  });

  // ------------------------------------------------------------------ 4. Underground item spots & zombie spawns
  const casSpots = [
    { kind: 'wall:crossbow', x: -30, z: -105.2, yaw: 0 },
    { kind: 'wall:m79', x: 18, z: -105.2, yaw: 0 },
    { kind: 'perk:tombstone', x: -12, z: -69.5, yaw: Math.PI },
    { kind: 'station', x: 6, z: -69.5, yaw: Math.PI },
    { kind: 'box', x: 30, z: -104.5, yaw: 0 },
    { kind: 'nvg', x: 48.8, z: -56, yaw: -Math.PI / 2 },
  ];

  const arsSpots = [
    { kind: 'pap', x: 65, z: 72, yaw: 0 },
    { kind: 'station', x: 37.5, z: 62, yaw: Math.PI / 2 },
    { kind: 'wall:magnum', x: 37.0, z: 90, yaw: Math.PI / 2 },
    { kind: 'wall:sniper', x: 107.0, z: 80, yaw: -Math.PI / 2 },
    { kind: 'perk:deathperception', x: 62, z: 37.5, yaw: 0 },
    { kind: 'box', x: 96, z: 115.5, yaw: Math.PI },
  ];

  const spawns = [
    { x: -32, z: -76, y: Y, zone: ziCas, region: regCas },
    { x: -14, z: -100, y: Y, zone: ziCas, region: regCas },
    { x: 10, z: -76, y: Y, zone: ziCas, region: regCas },
    { x: 28, z: -98, y: Y, zone: ziCas, region: regCas },
    { x: 44, z: -48, y: Y, zone: ziCas, region: regCas },
    { x: 44, z: 10, y: Y, zone: ziArs, region: regArs },
    { x: 46, z: 50, y: Y, zone: ziArs, region: regArs },
    { x: 64, z: 110, y: Y, zone: ziArs, region: regArs },
    { x: 100, z: 56, y: Y, zone: ziArs, region: regArs },
    { x: 100, z: 96, y: Y, zone: ziArs, region: regArs },
    { x: 46, z: 98, y: Y, zone: ziArs, region: regArs },
  ];

  function inBasement(x, z, y = 0) {
    if (y > -1.2 || y < -7.5) return false;
    return rects.some((r) => x >= r.x0 - 0.5 && x <= r.x1 + 0.5 && z >= r.z0 - 0.5 && z <= r.z1 + 0.5);
  }

  function ceilingAt(x, z, y) {
    if (y == null || y > -0.8 || y < -7.5) return null;
    for (const r of rects) {
      if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return CEIL_Y;
    }
    return null;
  }

  function zoneOf(x, z, y = 0) {
    if (y > -1.5 || y < -7.5) return -1;
    for (const r of rects) {
      if (x >= r.x0 - 0.5 && x <= r.x1 + 0.5 && z >= r.z0 - 0.5 && z <= r.z1 + 0.5) {
        return r.region === regCas ? ziCas : ziArs;
      }
    }
    return -1;
  }

  function regionAt(x, z, y = 0) {
    if (y > -1.5 || y < -7.5) return 0;
    for (const r of rects) {
      if (x >= r.x0 - 0.5 && x <= r.x1 + 0.5 && z >= r.z0 - 0.5 && z <= r.z1 + 0.5) return r.region;
    }
    return 0;
  }

  function pickGround(px, pz, minD, maxD, isZoneOpen) {
    const cands = [];
    for (const s of spawns) {
      if (!isZoneOpen(s.zone)) continue;
      const d = Math.hypot(s.x - px, s.z - pz);
      if (d >= minD && d <= maxD) cands.push(s);
    }
    if (!cands.length) return null;
    const pick = cands[Math.floor(Math.random() * cands.length)];
    return new THREE.Vector3(pick.x, pick.y, pick.z);
  }

  function buildMapImage(halfX, halfZ, scale = 2) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(halfX * 2 * scale);
    cv.height = Math.round(halfZ * 2 * scale);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, cv.width, cv.height);
    const toPx = (x, z) => [(x + halfX) * scale, (z + halfZ) * scale];

    ctx.strokeStyle = 'rgba(0,229,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = -halfX; x <= halfX; x += 20) { const [px] = toPx(x, 0); ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, cv.height); ctx.stroke(); }
    for (let z = -halfZ; z <= halfZ; z += 20) { const [, pz] = toPx(0, z); ctx.beginPath(); ctx.moveTo(0, pz); ctx.lineTo(cv.width, pz); ctx.stroke(); }

    for (const r of rects) {
      const [x0, z0] = toPx(r.x0, r.z0), [x1, z1] = toPx(r.x1, r.z1);
      const isCas = r.region === regCas;
      ctx.fillStyle = isCas ? 'rgba(8, 47, 73, 0.78)' : 'rgba(59, 7, 100, 0.72)';
      ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
      ctx.save();
      ctx.shadowColor = isCas ? '#00e5ff' : '#c060ff';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = isCas ? '#00e5ff' : '#c060ff';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x0, z0, x1 - x0, z1 - z0);
      ctx.restore();
    }
    for (const st of stairEntries) {
      const [x0, z0] = toPx(st.x0, st.z0), [x1, z1] = toPx(st.x1, st.z1);
      ctx.save();
      ctx.shadowColor = '#ffaa33';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ffaa33';
      ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
      ctx.restore();
    }
    return cv.toDataURL();
  }

  return {
    root,
    regCas,
    regArs,
    ziCas,
    ziArs,
    rects,
    stairEntries,
    casSpots,
    arsSpots,
    spawns,
    inBasement,
    ceilingAt,
    zoneOf,
    regionAt,
    pickGround,
    buildMapImage,
  };
}
