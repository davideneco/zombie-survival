import * as THREE from 'three';
import { createStaticBatcher, makeWayfinderSignMaterial } from './materials.js';

// =====================================================================
//  Citadelle de Besançon Upgrades + Besançon Centre-Ville (La Boucle)
//  - Static GPU-only batched geometry (~10 draw calls total!)
//  - Built at local y = 0 so terrain.js vertex shader shifts everything
//    smoothly onto the Citadelle plateau (0 m), hillside ramp (0 -> -16 m),
//    and Besançon historic center (-16 m)!
// =====================================================================

export const DOWNTOWN_POLY = [
  [-254, -203],
  [-264, -220],
  [-248, -245],
  [-225, -310],
  [-315, -355],
  [-460, -430],
  [-592, -525],
  [-592, -662],
  [-475, -722],
  [-265, -675],
  [-110, -565],
  [-42, -455],
  [-48, -355],
  [-150, -242],
  [-178, -206],
];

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

export function buildDowntownAndUpgrades({
  scene, mats, collision, lightSources,
  inCitadel, inDowntown, insideBuilding, inHole, nearDoorDist, snapFree, nav, zoneOfSurface,
  seeds, zoneIndices, rnd,
}) {
  const group = new THREE.Group();
  group.name = 'besancon_downtown_props';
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

  const isSpotClear = (x, z, minClear = 2, doorGap = 5.5, minSpacing = 5.0) => {
    if (!inDowntown(x, z) || inCitadel(x, z) || insideBuilding(x, z) || inHole(x, z)) return false;
    if (distToRamp(x, z) < 5.2) return false;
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

  function pickDowntownSpot(cx, cz, zi, minR, maxR, minClear = 2, minSpacing = 5.0) {
    for (let t = 0; t < 70; t++) {
      const a = rnd() * Math.PI * 2;
      const r = minR + rnd() * (maxR - minR);
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const c = snapFree(x, z, 8);
      if (!c) continue;
      const wx = nav.worldX(c[0]), wz = nav.worldZ(c[1]);
      if (zoneOfSurface(wx, wz) !== zi) continue;
      if (!isSpotClear(wx, wz, minClear, 5.5, minSpacing)) continue;
      placed.push([wx, wz]);
      return [wx, wz];
    }
    return null;
  }

  // Helper: glowing directional street/sector signpost (readable French wayfinding!)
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
    }
    lightSources.push({ x, y: 3.1, z, color: new THREE.Color(accent).getHex(), intensity: 5.0, dist: 11, base: 5.0 });
  }

  // ------------------------------------------------------------------ 1. Citadelle Improvements (Wayfinding, Belvedere & Porte de la Ville)
  // Directional signposts in Front Saint-Étienne & Esplanade guiding players to Centre-Ville & Sous-Sols
  addWayfinderSign(-138, -203, 0.25, '← CENTRE-VILLE', 'CATHÉDRALE · PORTE NOIRE · GRANVELLE', '#00e5ff');
  addWayfinderSign(-114, -187, -0.35, 'CITADELLE VAUBAN', 'CASERNE OUEST · ESPLANADE · SOUS-SOLS', '#ffaa33');
  addWayfinderSign(-44, -95, -0.8, '↓ CASEMATES', 'ACCÈS SOUS-SOLS · PACK-A-PUNCH', '#c060ff');

  // Monumental Porte de la Ville Archway where Rue des Fusillés exits Front Saint-Étienne (edge 7 at x≈-238, z≈-206)
  {
    const gx = -238.5, gz = -205.7;
    const ry = 0.09; // aligned along NW rampart edge 7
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
    // Overhead wrought-iron portcullis teeth
    for (let k = -3; k <= 3; k++) {
      batch.cyl(mats.iron, gx + cos * k * 0.95, 5.1, gz + sin * k * 0.95, 0.04, 0.05, 1.1, 6);
    }
    // Hanging header plaque
    const gateSign = makeWayfinderSignMaterial('PORTE DE LA VILLE', 'DESCENTE CENTRE-VILLE DE BESANÇON', '#ffaa33');
    for (const side of [-1, 1]) {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.15), gateSign);
      pm.position.set(gx - sin * side * 1.12, 6.65, gz + cos * side * 1.12);
      pm.rotation.y = ry + (side > 0 ? 0 : Math.PI);
      pm.frustumCulled = false;
      pm.matrixAutoUpdate = false;
      pm.updateMatrix();
      group.add(pm);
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

  // Hillside Ramp Lanterns & Stone Retaining Curbs along Rue des Fusillés de la Résistance
  for (let i = 0; i < RAMP_PATH.length - 1; i++) {
    const [ax, az] = RAMP_PATH[i], [bx, bz] = RAMP_PATH[i + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 3) continue;
    const n = Math.max(1, Math.floor(len / 24));
    const nx = -dz / len, nz = dx / len;
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      const lx = ax + dx * t + nx * 4.4, lz = az + dz * t + nz * 4.4;
      if (insideBuilding(lx, lz) || !inDowntown(lx, lz)) continue;
      batch.cyl(mats.iron, lx, 2.1, lz, 0.05, 0.09, 4.2, 6);
      batch.box(mats.iron, lx, 0.15, lz, 0.34, 0.3, 0.34);
      batch.box(mats.neonAmber, lx, 4.2, lz, 0.22, 0.36, 0.22);
      lightSources.push({ x: lx, y: 4.15, z: lz, color: 0xffc670, intensity: 7.5, dist: 20, base: 7.5 });
    }
  }

  // ------------------------------------------------------------------ 2. Besançon Historic Landmarks (Centre-Ville en contre-bas)
  // A) Porte Noire (Gallo-Roman Triumphal Arch, IIe siècle — real OSM footprint at -247.8, -459.4)
  {
    const cx = -247.8, cz = -459.4;
    const ry = Math.atan2(8.25, 8.45); // span axis SW-NE perpendicular to Rue de la Convention
    const cos = Math.cos(ry), sin = -Math.sin(ry); // local +X along arch span
    const nx = Math.sin(ry), nz = Math.cos(ry);    // local +Z along Rue de la Convention (SE)
    const pierOffset = 3.95; // leaves 5.0 m wide clear walkable central archway
    const pierW = 2.9, pierD = 2.35, archSpringY = 6.2;

    for (const side of [-1, 1]) {
      const px = cx + cos * side * pierOffset;
      const pz = cz + sin * side * pierOffset;
      collision.addBox(px, pz, pierW - 0.15, pierD - 0.15, -ry, 9.5, -0.25, 'wall');
      // Stepped Roman plinth + main limestone pier + upper impost cornice
      batch.box(mats.coping, px, 0.35, pz, pierW + 0.35, 0.7, pierD + 0.35, ry, 2.4);
      batch.box(mats.rampart, px, archSpringY / 2, pz, pierW, archSpringY, pierD, ry, 2.6);
      batch.box(mats.coping, px, archSpringY + 0.18, pz, pierW + 0.42, 0.36, pierD + 0.42, ry, 2.2);
      // Engaged Corinthian pilasters on both front (NW) and back (SE) faces
      for (const face of [-1, 1]) {
        for (const colOff of [-0.92, 0.92]) {
          const kx = px + cos * colOff + nx * face * (pierD / 2 + 0.14);
          const kz = pz + sin * colOff + nz * face * (pierD / 2 + 0.14);
          batch.cyl(mats.coping, kx, 3.1, kz, 0.2, 0.24, 5.4, 8);
          batch.box(mats.coping, kx, 5.95, kz, 0.56, 0.28, 0.56, ry);
          batch.box(mats.coping, kx, 0.36, kz, 0.58, 0.42, 0.58, ry);
        }
      }
      // Subtle warm Roman uplight sconce at pier base
      batch.box(mats.neonAmber, px + nx * (pierD / 2 + 0.18), 0.75, pz + nz * (pierD / 2 + 0.18), 0.5, 0.12, 0.12, ry);
      batch.box(mats.neonAmber, px - nx * (pierD / 2 + 0.18), 0.75, pz - nz * (pierD / 2 + 0.18), 0.5, 0.12, 0.12, ry);
    }

    // Semicircular vaulted arch spandrels + stepped keystone voussoirs spanning the 5.0 m opening
    const spanW = pierOffset * 2 + pierW;
    batch.box(mats.rampart, cx, 8.25, cz, spanW, 2.1, pierD, ry, 2.8);
    // Arch haunches forming a crisp arched soffit silhouette over the street
    for (const side of [-1, 1]) {
      batch.box(mats.rampart, cx + cos * side * 2.1, 6.72, cz + sin * side * 2.1, 1.35, 1.05, pierD - 0.1, ry, 2.4);
      batch.box(mats.coping, cx + cos * side * 1.45, 7.18, cz + sin * side * 1.45, 1.0, 0.55, pierD + 0.12, ry, 2.2);
    }
    // Keystone at crown of the arch
    batch.box(mats.coping, cx, 7.45, cz, 0.85, 0.95, pierD + 0.28, ry, 2.0);
    // Grand Roman entablature cornice + attic frieze + crowning coping (height = 11.4 m)
    batch.box(mats.coping, cx, 9.45, cz, spanW + 0.7, 0.42, pierD + 0.65, ry, 2.4);
    batch.box(mats.rampart, cx, 10.42, cz, spanW - 0.2, 1.55, pierD - 0.15, ry, 2.6);
    batch.box(mats.coping, cx, 11.35, cz, spanW + 0.45, 0.36, pierD + 0.4, ry, 2.2);

    // Heritage frieze plaque on both faces of the Roman attic
    const archSign = makeWayfinderSignMaterial('PORTE NOIRE', 'ARC DE TRIOMPHE GALLO-ROMAIN · IIe SIÈCLE', '#ffaa33');
    for (const face of [-1, 1]) {
      const pm = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.08), archSign);
      pm.position.set(cx + nx * face * (pierD / 2 + 0.04), 10.42, cz + nz * face * (pierD / 2 + 0.04));
      pm.rotation.y = ry + (face > 0 ? 0 : Math.PI);
      pm.frustumCulled = false;
      pm.matrixAutoUpdate = false;
      pm.updateMatrix();
      group.add(pm);
    }

    lightSources.push({ x: cx, y: 6.4, z: cz, color: 0xffb860, intensity: 13.0, dist: 28, base: 13.0 });
    lightSources.push({ x: cx - nx * 4.5, y: 4.5, z: cz - nz * 4.5, color: 0xffc478, intensity: 9.0, dist: 20, base: 9.0 });
    lightSources.push({ x: cx + nx * 4.5, y: 4.5, z: cz + nz * 4.5, color: 0xffc478, intensity: 9.0, dist: 20, base: 9.0 });
  }

  // B) Cathédrale Saint-Jean (-237.5, -406.2) — warm parvis architectural uplights & signpost
  {
    const sx = -184, sz = -414;
    if (!insideBuilding(sx, sz)) {
      addWayfinderSign(sx, sz, 0.45, 'CATHÉDRALE ST-JEAN', 'QUARTIER SAINT-JEAN · LA BOUCLE', '#ffaa33');
    }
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
      if (insideBuilding(cx, cz) || !inDowntown(cx, cz)) continue;
      collision.addCircle(cx, cz, 0.48, 5.2, -0.25, 'prop');
      batch.box(mats.coping, cx, 0.25, cz, 1.0, 0.5, 1.0, a);
      batch.cyl(mats.rampart, cx, 2.45, cz, 0.34, 0.4, 3.9, 10);
      batch.box(mats.coping, cx, 4.55, cz, 0.96, 0.32, 0.96, a);
      if (i % 2 === 0) batch.box(mats.neonAmber, cx, 0.56, cz, 0.82, 0.05, 0.82, a);
    }
    lightSources.push({ x: scx, y: 3.6, z: scz, color: 0xffb866, intensity: 9.0, dist: 20, base: 9.0 });
  }

  // D) Place & Promenade Granvelle (-542, -585) — Bandstand Fountain & Luminous Downtown Hub
  {
    const gx = -542, gz = -585;
    if (!insideBuilding(gx, gz) && inDowntown(gx, gz)) {
      collision.addCircle(gx, gz, 2.4, 1.4, -0.25, 'prop');
      batch.cyl(mats.coping, gx, 0.34, gz, 2.3, 2.42, 0.68, 12);
      batch.cyl(mats.rampart, gx, 1.1, gz, 0.6, 0.78, 1.5, 10);
      batch.cyl(mats.coping, gx, 1.85, gz, 1.1, 0.5, 0.32, 12);
      batch.cyl(mats.neonCyan, gx, 0.72, gz, 2.02, 2.02, 0.06, 12);
      lightSources.push({ x: gx, y: 2.2, z: gz, color: 0x00e5ff, intensity: 10.0, dist: 22, base: 10.0 });
      addWayfinderSign(gx + 7.5, gz + 5.5, 0.78, 'PLACE GRANVELLE', 'GRANDE RUE · PACK-A-PUNCH', '#00e5ff');
    }
  }

  // ------------------------------------------------------------------ 3. Quarantine Perimeter Barricades around Downtown Outer Edges
  // Solid military roadblocks along outer edges of DOWNTOWN_POLY (excluding edges inside citadelPoly)
  for (let i = 0; i < DOWNTOWN_POLY.length; i++) {
    const [ax, az] = DOWNTOWN_POLY[i], [bx, bz] = DOWNTOWN_POLY[(i + 1) % DOWNTOWN_POLY.length];
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    if (inCitadel(mx, mz)) continue;
    // Skip the NW Citadelle junction edge (-178,-206) -> (-254,-203) where Porte de la Ville connects
    if (Math.hypot(mx + 216, mz + 204.5) < 42) continue;
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const ry = -Math.atan2(dz, dx);
    collision.addSegment(ax, az, bx, bz, 4.5, -0.25, 'wall');
    // Render concrete Jersey barriers + chain-link fence frames across open street crossings
    const segStep = 6.5;
    const count = Math.max(1, Math.floor(len / segStep));
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const sx = ax + dx * t, sz = az + dz * t;
      if (insideBuilding(sx, sz)) continue;
      const slen = Math.min(segStep - 0.25, len / count);
      batch.box(mats.coping, sx, 0.55, sz, slen, 1.1, 0.68, ry, 2.6);
      batch.box(mats.iron, sx, 1.85, sz, slen, 1.5, 0.14, ry);
      if (k % 3 === 0) {
        batch.box(mats.neonAmber, sx, 2.62, sz, 0.55, 0.1, 0.2, ry);
      }
    }
  }

  // ------------------------------------------------------------------ 4. Downtown Urban Props & Tactical Cover (All 4 Zones)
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
      const p = pickDowntownSpot(s[0], s[1], zi, 6, 42, 2, 7);
      if (p) addStreetLamp(p[0], p[1]);
    }
    for (let k = 0; k < 3; k++) {
      const p = pickDowntownSpot(s[0], s[1], zi, 6, 38, 2, 5.5);
      if (p) addCheckpoint(p[0], p[1], rnd() * Math.PI);
    }
    for (let k = 0; k < 3; k++) {
      const p = pickDowntownSpot(s[0], s[1], zi, 5, 36, 2, 4.8);
      if (p) addPlanter(p[0], p[1], rnd() * Math.PI);
    }
    for (let k = 0; k < 3; k++) {
      const p = pickDowntownSpot(s[0], s[1], zi, 5, 36, 2, 4.8);
      if (p) addBench(p[0], p[1], rnd() * Math.PI);
    }
  }

  batch.build(group, {
    castShadowMats: new Set([mats.rampart, mats.coping]),
    receiveShadowMats: new Set([mats.rampart, mats.coping, mats.wood, mats.sandbag, mats.hedge]),
  });

  return { group, count: placed.length };
}
