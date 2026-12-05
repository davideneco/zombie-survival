import * as THREE from 'three';
import { createStaticBatcher, makeNeonSignMaterial } from './materials.js';

// =====================================================================
//  Sous-sols voûtés & néon de la Citadelle de Besançon (casemates & arsenal).
//  - Deux zones souterraines connectées à y = -4.2 m :
//      1) Casemates du Front Royal (x -42..48, z -106..-68 + galerie x 38..50, z -68..-20)
//      2) Souterrains de l'Arsenal (x 36..108, z 36..118 + galerie x 38..50, z -20..36)
//  - Trois escaliers en pierre depuis la cour avec portiques néon, mains courantes lumineuses
//    et grilles payantes (trous `addGroundHole` + régions `stair` + liens `Levels`).
//  - Toute la géométrie statique est fusionnée par matériau (gpuOnly, ~9 draw calls au total).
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
    iron: ironMat,
    wood: woodMat,
    sandbag: sandbagMat,
    neonCyan,
    neonViolet,
    neonAmber,
    neonEmerald,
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
      // Transverse stone vault ribs + recessed neon ceiling light strips every 8 m
      const alongZ = d >= w;
      const span = alongZ ? d : w;
      const n = Math.max(2, Math.floor(span / 8));
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const rx = alongZ ? cx : x0 + w * t;
        const rz = alongZ ? z0 + d * t : cz;
        if (alongZ) {
          batch.box(stoneMat, rx, CEIL_Y - 0.16, rz, w - 0.2, 0.38, 0.62, 0, 3.0);
          // Chamfered corbel brackets at rib ends
          batch.box(trimMat, x0 + 0.45, CEIL_Y - 0.45, rz, 0.6, 0.45, 0.7, 0, 2.4);
          batch.box(trimMat, x1 - 0.45, CEIL_Y - 0.45, rz, 0.6, 0.45, 0.7, 0, 2.4);
        } else {
          batch.box(stoneMat, rx, CEIL_Y - 0.16, rz, 0.62, 0.38, d - 0.2, 0, 3.0);
          batch.box(trimMat, rx, CEIL_Y - 0.45, z0 + 0.45, 0.7, 0.45, 0.6, 0, 2.4);
          batch.box(trimMat, rx, CEIL_Y - 0.45, z1 - 0.45, 0.7, 0.45, 0.6, 0, 2.4);
        }
        // Neon ceiling light tube suspended between ribs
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

  // Wall segment (both visual ashlar masonry with stone plinth + neon baseboard strip and height-banded collision)
  function addWall(ax, az, bx, bz, { thick = 0.65, neon = null, neonSide = 0 } = {}) {
    collision.addSegment(ax, az, bx, bz, H_TOP, Y0, 'wall');
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const ry = -Math.atan2(dz, dx);
    batch.box(stoneMat, mx, Y + WALL_H / 2, mz, len, WALL_H, thick, ry, 3.2);
    // Molded baseboard plinth + upper cornice
    batch.box(trimMat, mx, Y + 0.22, mz, len, 0.44, thick + 0.18, ry, 2.6);
    batch.box(trimMat, mx, CEIL_Y - 0.14, mz, len, 0.26, thick + 0.16, ry, 2.6);
    // Optional tactical neon guide rail mounted cleanly along inner face
    if (neon && len >= 3) {
      const nx = -dz / len, nz = dx / len;
      const off = (thick / 2 + 0.11) * (neonSide || 1);
      batch.box(neon, mx + nx * off, Y + 0.48, mz + nz * off, len - 0.6, 0.075, 0.06, ry);
    }
  }

  // Structural pillar inside a hall (with chamfered plinth, capital, and vertical neon corner accent)
  function addPillar(cx, cz, size = 1.8, neonMat = neonCyan) {
    collision.addBox(cx, cz, size, size, 0, H_TOP, Y0, 'wall');
    batch.box(stoneMat, cx, Y + WALL_H / 2, cz, size, WALL_H, size, 0, 2.6);
    batch.box(trimMat, cx, Y + 0.26, cz, size + 0.34, 0.52, size + 0.34, 0, 2.4);
    batch.box(trimMat, cx, CEIL_Y - 0.22, cz, size + 0.36, 0.44, size + 0.36, 0, 2.4);
    // Neon accent band around pillar capital + subtle vertical strip
    const band = size + 0.12;
    batch.box(neonMat, cx, Y + WALL_H - 0.68, cz, band, 0.07, band);
    batch.box(neonMat, cx, Y + 0.56, cz, band, 0.06, band);
  }

  // Wall sconce / amber torch (warm contrast against cold cyan/violet neons)
  function addTorch(x, z, y = Y + 2.45) {
    batch.box(ironMat, x, y - 0.06, z, 0.24, 0.38, 0.24);
    batch.box(ironMat, x, y + 0.18, z, 0.34, 0.07, 0.34);
    batch.box(neonAmber, x, y + 0.04, z, 0.14, 0.22, 0.14);
    lightSources.push({ x, y, z, color: 0xff9f45, intensity: 7.2, dist: 14, base: 7.2, basement: true });
  }

  // Tactical cover cluster (wooden crate + sandbag stack)
  function addProp(x, z, w = 1.2, d = 1.1, h = 1.05, rot = 0) {
    collision.addBox(x, z, w, d, rot, Y + h, Y0, 'prop');
    batch.box(woodMat, x, Y + h / 2, z, w, h, d, rot, 1.5);
    // Iron corner strapping on crate
    batch.box(ironMat, x, Y + h - 0.06, z, w + 0.04, 0.08, d + 0.04, rot);
    batch.box(ironMat, x, Y + 0.08, z, w + 0.04, 0.08, d + 0.04, rot);
  }

  // ------------------------------------------------------------------ 1. Chambers
  // Casemates du Front Royal (Zone 8)
  addChamber(regCas, -42, -106, 48, -68);
  // North half of connecting gallery (Casemates -> Bunker gate at z = -20)
  addChamber(regCas, 38, -68, 50, -20);
  // South half of connecting gallery (Bunker gate at z = -20 -> Arsenal)
  addChamber(regArs, 38, -20, 50, 36);
  // Souterrains de l'Arsenal & Poudrière (Zone 9)
  addChamber(regArs, 36, 36, 108, 118);

  // Outer masonry walls — Casemates du Front Royal (cyan neon baseboard rails)
  addWall(-42, -106, 48, -106, { neon: neonCyan, neonSide: 1 }); // north (inside is +z)
  addWall(48, -106, 48, -68, { neon: neonCyan, neonSide: -1 });  // east (inside is -x)
  addWall(-42, -68, 38, -68, { neon: neonCyan, neonSide: -1 });  // south up to gallery (inside is -z)
  addWall(48, -68, 50, -68);
  // West wall of Casemates leaves stair A opening (z -101..-97)
  addWall(-42, -106, -42, -101.2);
  addWall(-42, -96.8, -42, -68, { neon: neonCyan, neonSide: 1 });

  // Connecting gallery walls (cyan north of gate, violet south of gate)
  addWall(38, -68, 38, -20, { neon: neonCyan, neonSide: 1 });
  addWall(50, -68, 50, -20, { neon: neonCyan, neonSide: -1 });
  addWall(38, -20, 38, 36, { neon: neonViolet, neonSide: 1 });
  addWall(50, -20, 50, 36, { neon: neonViolet, neonSide: -1 });

  // Outer masonry walls — Arsenal (violet neon baseboard rails)
  addWall(36, 36, 38, 36);
  addWall(50, 36, 108, 36, { neon: neonViolet, neonSide: 1 });
  addWall(108, 36, 108, 118, { neon: neonViolet, neonSide: -1 });
  // South wall leaves Stair C opening (x 73..77)
  addWall(36, 118, 72.8, 118, { neon: neonViolet, neonSide: -1 });
  addWall(77.2, 118, 108, 118, { neon: neonViolet, neonSide: -1 });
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
    // Low beveled stone pad + glowing violet & cyan neon floor perimeter strips (flush, non-blocking)
    batch.box(trimMat, px, Y + 0.03, pz, 7.2, 0.06, 7.2, 0, 2.2);
    for (const s of [-1, 1]) {
      batch.box(neonViolet, px, Y + 0.075, pz + s * 3.45, 7.0, 0.05, 0.11);
      batch.box(neonViolet, px + s * 3.45, Y + 0.075, pz, 0.11, 0.05, 7.0);
      batch.box(neonCyan, px, Y + 0.075, pz + s * 2.55, 5.1, 0.04, 0.07);
      batch.box(neonCyan, px + s * 2.55, Y + 0.075, pz, 0.07, 0.04, 5.1);
    }
    // 4 vertical iron & neon corner beacons framing the Pack-a-Punch altar
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bx = px + sx * 3.4, bz = pz + sz * 3.4;
        batch.box(ironMat, bx, Y + WALL_H / 2, bz, 0.28, WALL_H, 0.28);
        batch.box(neonViolet, bx, Y + WALL_H / 2, bz, 0.1, WALL_H - 0.5, 0.34);
        batch.box(neonCyan, bx, Y + 0.35, bz, 0.42, 0.12, 0.42);
      }
    }
    // Overhead neon halo ring above Pack-a-Punch
    for (const s of [-1, 1]) {
      batch.box(neonViolet, px, CEIL_Y - 0.22, pz + s * 3.4, 7.0, 0.1, 0.12);
      batch.box(neonViolet, px + s * 3.4, CEIL_Y - 0.22, pz, 0.12, 0.1, 7.0);
    }
    lightSources.push({ x: px, y: Y + 2.6, z: pz, color: 0xc055ff, intensity: 11, dist: 20, base: 11, basement: true });
    lightSources.push({ x: px, y: Y + 1.4, z: pz + 2.6, color: 0x00e5ff, intensity: 6.5, dist: 14, base: 6.5, basement: true });
  }

  // Props & warm sconces
  addProp(-14, -103, 1.4, 1.0, 1.1, 0.1);
  addProp(24, -71, 1.6, 1.0, 1.0, -0.2);
  addProp(64, 42, 1.5, 1.1, 1.1, 0.3);
  addProp(98, 110, 1.4, 1.4, 1.2, 0.15);
  // Sandbag cover near gallery choke point
  batch.box(sandbagMat, 40.2, Y + 0.42, -26, 2.2, 0.84, 0.85, 0.1);
  batch.box(sandbagMat, 47.8, Y + 0.42, -13, 2.2, 0.84, 0.85, -0.1);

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
    // dir: '+x' (descends east: high at x0, low at x1), '+z' (descends south: high at z0, low at z1)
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

    // Visual stone steps + glowing amber safety edge strips (batched!)
    const stepLen = len / N_STEPS;
    const stepH = Math.abs(Y) / N_STEPS;
    for (let i = 0; i < N_STEPS; i++) {
      const topY = -i * stepH;
      const h = Math.max(0.25, stepH + 0.15);
      if (isX) {
        const sx = x0 + (i + 0.5) * stepLen;
        batch.box(stoneMat, sx, topY - h / 2, mid, stepLen + 0.04, h, width, 0, 2.2);
        if (i % 4 === 0) batch.box(neonAmber, sx - stepLen * 0.45, topY + 0.02, mid, 0.06, 0.03, width - 0.5);
      } else {
        const sz = z0 + (i + 0.5) * stepLen;
        batch.box(stoneMat, mid, topY - h / 2, sz, width, h, stepLen + 0.04, 0, 2.2);
        if (i % 4 === 0) batch.box(neonAmber, mid, topY + 0.02, sz - stepLen * 0.45, width - 0.5, 0.03, 0.06);
      }
    }

    // Subterranean enclosing walls + surface safety parapet (1.05 m high) + neon tactical portal archway!
    const paraH = 1.08;
    const archH = 3.25;
    if (isX) {
      for (const sz of [z0, z1]) {
        collision.addSegment(x0, sz, x1, sz, 0.2, Y0, 'wall');
        collision.addSegment(x0, sz, x1, sz, paraH, -0.2, 'wall');
        batch.box(stoneMat, (x0 + x1) / 2, (Y + paraH) / 2, sz, len + 0.4, Math.abs(Y) + paraH, 0.38, 0, 2.8);
        batch.box(trimMat, (x0 + x1) / 2, paraH + 0.09, sz, len + 0.55, 0.18, 0.52, 0, 2.4);
        // Neon top guide strip along surface parapet
        batch.box(accentMat, (x0 + x1) / 2, paraH + 0.2, sz, len - 0.4, 0.055, 0.08);
        // Entry archway pillars at x0
        batch.box(ironMat, x0 + 0.15, archH / 2, sz, 0.32, archH, 0.36);
        batch.box(accentMat, x0 - 0.02, archH / 2 + 0.2, sz, 0.07, archH - 0.6, 0.1);
      }
      // Archway overhead beam + neon header bar at x0
      batch.box(ironMat, x0 + 0.15, archH + 0.12, mid, 0.42, 0.34, width + 0.65);
      batch.box(accentMat, x0 - 0.07, archH + 0.12, mid, 0.08, 0.16, width + 0.3);
      batch.box(accentMat, x0 + 0.37, archH + 0.12, mid, 0.08, 0.16, width + 0.3);
      // Back parapet at deep end (x1) on surface only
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
        // Entry archway pillars at z0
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

    // Paid iron-bar gate with neon lock bar + glowing neon sign at top entrance
    const gx = isX ? x0 + 0.15 : mid, gz = isX ? mid : z0 + 0.15;
    const gateRot = isX ? Math.PI / 2 : 0;
    const gateGroup = new THREE.Group();
    gateGroup.position.set(gx, 0, gz);
    gateGroup.rotation.y = gateRot;
    const gBatch = createStaticBatcher();
    const barCount = 7;
    for (let i = 0; i < barCount; i++) {
      const bx = -width / 2 + 0.3 + (i / (barCount - 1)) * (width - 0.6);
      gBatch.cyl(ironMat, bx, 1.15, 0, 0.035, 0.035, 2.3, 6);
    }
    gBatch.box(ironMat, 0, 1.1, 0, width - 0.2, 0.12, 0.09);
    gBatch.box(ironMat, 0, 2.25, 0, width - 0.15, 0.12, 0.1);
    gBatch.box(accentMat, 0, 2.15, 0, width - 0.35, 0.06, 0.12);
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

    const seg = isX
      ? collision.addSegment(gx, z0, gx, z1, 2.5, -0.2, 'wall')
      : collision.addSegment(x0, gz, x1, gz, 2.5, -0.2, 'wall');

    const hitA = isX ? { x: gx - 1.0, z: mid, y: 0 } : { x: mid, z: gz - 1.0, y: 0 };
    const hitB = isX ? { x: gx + 1.0, z: mid, y: 0 } : { x: mid, z: gz + 1.0, y: 0 };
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

  // Stair A : Esplanade -> Casemates du Front Royal
  addStairwell({ name: 'Escalier Esplanade -> Casemates', targetReg: regCas, x0: -54, x1: -40, z0: -101, z1: -97, dir: '+x', zoneName: 'Casemates du Front Royal' });
  // Stair B : Cour d'Honneur Nord -> Souterrains de l'Arsenal
  addStairwell({ name: 'Escalier Cour Nord -> Arsenal', targetReg: regArs, x0: 84, x1: 98, z0: 42, z1: 46, dir: '+x', zoneName: "Souterrains de l'Arsenal" });
  // Stair C : Cour d'Honneur Sud -> Souterrains de l'Arsenal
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
  tBatch.box(ironMat, 0, 1.4, 0, 11.6, 0.14, 0.1);
  tBatch.box(ironMat, 0, WALL_H - 0.15, 0, 11.6, 0.16, 0.14);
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
  const tSeg = collision.addSegment(38, -20, 50, -20, H_TOP, Y0, 'wall');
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

  // Finalize all static basement masonry, floors, pillars, steps & neon tubes into merged GPU-only meshes!
  batch.build(root, {
    receiveShadowMats: new Set([stoneMat, floorMat, trimMat]),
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
    // Pack-a-Punch centered on the neon sanctuary dais!
    { kind: 'pap', x: 65, z: 72, yaw: 0 },
    { kind: 'station', x: 37.5, z: 62, yaw: Math.PI / 2 },
    { kind: 'wall:magnum', x: 37.0, z: 90, yaw: Math.PI / 2 },
    { kind: 'wall:sniper', x: 107.0, z: 80, yaw: -Math.PI / 2 },
    { kind: 'perk:deathperception', x: 62, z: 37.5, yaw: 0 },
    { kind: 'box', x: 96, z: 115.5, yaw: Math.PI },
  ];

  const spawns = [
    // Casemates spawns
    { x: -32, z: -76, y: Y, zone: ziCas, region: regCas },
    { x: -14, z: -100, y: Y, zone: ziCas, region: regCas },
    { x: 10, z: -76, y: Y, zone: ziCas, region: regCas },
    { x: 28, z: -98, y: Y, zone: ziCas, region: regCas },
    { x: 44, z: -48, y: Y, zone: ziCas, region: regCas },
    // Arsenal spawns
    { x: 44, z: 10, y: Y, zone: ziArs, region: regArs },
    { x: 46, z: 50, y: Y, zone: ziArs, region: regArs },
    { x: 64, z: 110, y: Y, zone: ziArs, region: regArs },
    { x: 100, z: 56, y: Y, zone: ziArs, region: regArs },
    { x: 100, z: 96, y: Y, zone: ziArs, region: regArs },
    { x: 46, z: 98, y: Y, zone: ziArs, region: regArs },
  ];

  function inBasement(x, z, y = 0) {
    if (y > -1.2) return false;
    return rects.some((r) => x >= r.x0 - 0.5 && x <= r.x1 + 0.5 && z >= r.z0 - 0.5 && z <= r.z1 + 0.5);
  }

  function ceilingAt(x, z, y) {
    if (y == null || y > -0.8) return null;
    for (const r of rects) {
      if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return CEIL_Y;
    }
    return null;
  }

  function zoneOf(x, z, y = 0) {
    if (y > -1.5) return -1;
    for (const r of rects) {
      if (x >= r.x0 - 0.5 && x <= r.x1 + 0.5 && z >= r.z0 - 0.5 && z <= r.z1 + 0.5) {
        return r.region === regCas ? ziCas : ziArs;
      }
    }
    return -1;
  }

  function regionAt(x, z, y = 0) {
    if (y > -1.5) return 0;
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

  // Build dedicated neon blueprint 2D image for M map when underground
  function buildMapImage(halfX, halfZ, scale = 2) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(halfX * 2 * scale);
    cv.height = Math.round(halfZ * 2 * scale);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, cv.width, cv.height);
    const toPx = (x, z) => [(x + halfX) * scale, (z + halfZ) * scale];

    // Tactical grid
    ctx.strokeStyle = 'rgba(0,229,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = -halfX; x <= halfX; x += 20) { const [px] = toPx(x, 0); ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, cv.height); ctx.stroke(); }
    for (let z = -halfZ; z <= halfZ; z += 20) { const [, pz] = toPx(0, z); ctx.beginPath(); ctx.moveTo(0, pz); ctx.lineTo(cv.width, pz); ctx.stroke(); }

    // Neon chambers (cyan Casemates, violet Arsenal)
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
    // Glowing amber stairwells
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
