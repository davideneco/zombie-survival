import * as THREE from 'three';

// =====================================================================
//  Sous-sols voûtés de la Citadelle de Besançon (casemates & arsenal).
//  - Deux zones souterraines connectées à y = -4.2 m :
//      1) Casemates du Front Royal (x -42..48, z -106..-68 + galerie x 38..50, z -68..-20)
//      2) Souterrains de l'Arsenal (x 36..108, z 36..118 + galerie x 38..50, z -20..36)
//  - Trois escaliers en pierre depuis la cour (trous `addGroundHole` + régions `stair` + liens `Levels`).
//  - Murs souterrains bornés en hauteur (y0 = -4.5, h = -0.1) pour ne jamais bloquer la surface (y = 0).
// =====================================================================

export function buildCitadelleBasements({ scene, levels, collision, lightSources, addDoor, zoneIndexByName, makeWallSign }) {
  const Y = -4.2;
  const CEIL_Y = -0.45;
  const WALL_H = CEIL_Y - Y;
  const Y0 = -4.5, H_TOP = -0.1;

  const root = new THREE.Group();
  root.name = 'citadelle_basements';
  scene.add(root);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7b7262, roughness: 0.92, metalness: 0.04 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x544e44, roughness: 0.95, metalness: 0.02 });
  const vaultMat = new THREE.MeshStandardMaterial({ color: 0x625a4d, roughness: 0.94, metalness: 0.03 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.48, metalness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.85 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb868 });

  const regCas = levels.addRegion('Casemates du Front Royal', Y, 'floor', { ground: true, navCell: 0.5, navMargin: 0.35 });
  const regArs = levels.addRegion("Souterrains de l'Arsenal", Y, 'floor', { ground: true, navCell: 0.5, navMargin: 0.35 });

  // Helper to add axis-aligned floor slab in a region + ceiling slab above
  const rects = []; // { x0, x1, z0, z1, region }
  function addChamber(region, x0, z0, x1, z1, hasCeiling = true) {
    rects.push({ x0, x1, z0, z1, region });
    levels.addPoly(region, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], Y);
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const fl = new THREE.Mesh(new THREE.BoxGeometry(w, 0.25, d), floorMat);
    fl.position.set(cx, Y - 0.125, cz);
    fl.receiveShadow = true;
    root.add(fl);
    if (hasCeiling) {
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.35, d + 0.6), vaultMat);
      ceil.position.set(cx, CEIL_Y + 0.175, cz);
      root.add(ceil);
      // Transverse stone vault ribs every 8 m
      const alongZ = d >= w;
      const span = alongZ ? d : w;
      const n = Math.max(1, Math.floor(span / 8));
      for (let i = 1; i < n; i++) {
        const rib = new THREE.Mesh(
          alongZ ? new THREE.BoxGeometry(w - 0.2, 0.38, 0.55) : new THREE.BoxGeometry(0.55, 0.38, d - 0.2),
          stoneMat
        );
        rib.position.set(alongZ ? cx : x0 + (w * i) / n, CEIL_Y - 0.15, alongZ ? z0 + (d * i) / n : cz);
        root.add(rib);
      }
    }
  }

  // Wall segment (both visual masonry and height-banded collision)
  function addWall(ax, az, bx, bz, thick = 0.6) {
    collision.addSegment(ax, az, bx, bz, H_TOP, Y0, 'wall');
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, WALL_H, thick), stoneMat);
    m.position.set((ax + bx) / 2, Y + WALL_H / 2, (az + bz) / 2);
    m.rotation.y = -Math.atan2(bz - az, bx - ax);
    m.receiveShadow = true;
    root.add(m);
  }

  // Structural pillar inside a hall
  function addPillar(cx, cz, size = 1.6) {
    collision.addBox(cx, cz, size, size, 0, H_TOP, Y0, 'wall');
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, WALL_H, size), stoneMat);
    m.position.set(cx, Y + WALL_H / 2, cz);
    root.add(m);
  }

  // Wall lantern (lightSource only, zero extra PointLight)
  function addTorch(x, z, y = Y + 2.4) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.22), ironMat);
    bracket.position.set(x, y, z);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.14), glowMat);
    bulb.position.set(x, y + 0.02, z);
    root.add(bracket, bulb);
    lightSources.push({ x, y, z, color: 0xff9f45, intensity: 7.5, dist: 15, base: 7.5, basement: true });
  }

  // Decorative wooden crate / barrel prop
  function addProp(x, z, w = 1.1, d = 1.1, h = 1.05, rot = 0) {
    collision.addBox(x, z, w, d, rot, Y + h, Y0, 'prop');
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
    m.position.set(x, Y + h / 2, z);
    m.rotation.y = rot;
    root.add(m);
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

  // Outer masonry walls — Casemates du Front Royal
  addWall(-42, -106, 48, -106); // north
  addWall(48, -106, 48, -68);   // east
  addWall(-42, -68, 38, -68);   // south up to gallery
  addWall(48, -68, 50, -68);    // jog
  // West wall of Casemates leaves stair A opening (z -101..-97)
  addWall(-42, -106, -42, -101.2);
  addWall(-42, -96.8, -42, -68);

  // Connecting gallery walls (x = 38 and x = 50, z = -68..36)
  addWall(38, -68, 38, 36);
  addWall(50, -68, 50, 36);

  // Outer masonry walls — Arsenal (x 36..108, z 36..118)
  addWall(36, 36, 38, 36);      // north-west corner
  addWall(50, 36, 108, 36);     // north wall east of gallery
  addWall(108, 36, 108, 118);   // east
  // South wall leaves Stair C opening (x 73..77)
  addWall(36, 118, 72.8, 118);
  addWall(77.2, 118, 108, 118);
  addWall(36, 36, 36, 118);     // west

  // Tactical stone pillars (cover & kiting lanes)
  for (const px of [-24, -4, 16, 34]) {
    addPillar(px, -94, 1.8);
    addPillar(px, -80, 1.8);
  }
  for (const [px, pz] of [[54, 54], [54, 82], [54, 104], [76, 58], [76, 86], [94, 68], [94, 96]]) {
    addPillar(px, pz, 1.8);
  }

  // Props & atmospheric lighting
  addProp(-14, -103, 1.4, 1.0, 1.1, 0.1);
  addProp(24, -71, 1.6, 1.0, 1.0, -0.2);
  addProp(64, 42, 1.5, 1.1, 1.1, 0.3);
  addProp(98, 110, 1.4, 1.4, 1.2, 0.15);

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

    // Smooth walk ramp for Levels.floorAt
    if (isX) {
      levels.addQuad(stairReg, [x0, 0, z0], [x0, 0, z1], [x1, Y, z1], [x1, Y, z0]);
    } else {
      levels.addQuad(stairReg, [x0, 0, z0], [x1, 0, z0], [x1, Y, z1], [x0, Y, z1]);
    }

    // Visual stone steps + side walls
    const stepLen = len / N_STEPS;
    const stepH = Math.abs(Y) / N_STEPS;
    for (let i = 0; i < N_STEPS; i++) {
      const topY = -i * stepH;
      const h = Math.max(0.25, stepH + 0.15);
      const m = new THREE.Mesh(
        isX ? new THREE.BoxGeometry(stepLen + 0.04, h, width) : new THREE.BoxGeometry(width, h, stepLen + 0.04),
        stoneMat
      );
      if (isX) m.position.set(x0 + (i + 0.5) * stepLen, topY - h / 2, mid);
      else m.position.set(mid, topY - h / 2, z0 + (i + 0.5) * stepLen);
      m.receiveShadow = true;
      root.add(m);
    }

    // Subterranean enclosing walls along stair sides + surface safety parapet (1.05 m high)
    const paraH = 1.05;
    if (isX) {
      for (const sz of [z0, z1]) {
        // Underground side wall
        collision.addSegment(x0, sz, x1, sz, 0.2, Y0, 'wall');
        // Surface parapet
        collision.addSegment(x0, sz, x1, sz, paraH, -0.2, 'wall');
        const wallM = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, Math.abs(Y) + paraH, 0.36), stoneMat);
        wallM.position.set((x0 + x1) / 2, (Y + paraH) / 2, sz);
        root.add(wallM);
      }
      // Back parapet at deep end (x1) on surface only (y0 = -0.2, h = paraH) so players don't fall in from behind!
      collision.addSegment(x1, z0, x1, z1, paraH, -0.2, 'wall');
      const backM = new THREE.Mesh(new THREE.BoxGeometry(0.4, paraH + 0.2, width + 0.4), stoneMat);
      backM.position.set(x1, paraH / 2, mid);
      root.add(backM);
    } else {
      for (const sx of [x0, x1]) {
        collision.addSegment(sx, z0, sx, z1, 0.2, Y0, 'wall');
        collision.addSegment(sx, z0, sx, z1, paraH, -0.2, 'wall');
        const wallM = new THREE.Mesh(new THREE.BoxGeometry(0.36, Math.abs(Y) + paraH, len + 0.4), stoneMat);
        wallM.position.set(sx, (Y + paraH) / 2, (z0 + z1) / 2);
        root.add(wallM);
      }
      collision.addSegment(x0, z1, x1, z1, paraH, -0.2, 'wall');
      const backM = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, paraH + 0.2, 0.4), stoneMat);
      backM.position.set(mid, paraH / 2, z1);
      root.add(backM);
    }

    // Levels link (surface region 0 -> targetReg)
    const path = isX
      ? [[x0 - 1.2, 0, mid], [x0 + 0.2, 0, mid], [x1 - 0.2, Y, mid], [x1 + 1.5, Y, mid]]
      : [[mid, 0, z0 - 1.2], [mid, 0, z0 + 0.2], [mid, Y, z1 - 0.2], [mid, Y, z1 + 1.5]];
    const link = levels.addLink(name, 0, targetReg, path, stairReg);
    link.closed = true;

    // Paid iron-bar gate at top entrance of stairwell
    const gx = isX ? x0 + 0.15 : mid, gz = isX ? mid : z0 + 0.15;
    const gateRot = isX ? Math.PI / 2 : 0;
    const gateGroup = new THREE.Group();
    gateGroup.position.set(gx, 0, gz);
    gateGroup.rotation.y = gateRot;
    const barCount = 7;
    for (let i = 0; i < barCount; i++) {
      const bx = -width / 2 + 0.3 + (i / (barCount - 1)) * (width - 0.6);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), ironMat);
      bar.position.set(bx, 1.1, 0);
      gateGroup.add(bar);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.1, 0.08), ironMat);
    cross.position.set(0, 1.1, 0);
    gateGroup.add(cross);
    const zi = zoneIndexByName(zoneName);
    const price = zi >= 0 ? (zi === zoneIndexByName('Casemates du Front Royal') ? 1250 : 1500) : 1250;
    if (makeWallSign) {
      const sign = makeWallSign(price, zoneName);
      sign.position.set(0, 1.45, -0.14);
      sign.rotation.y = Math.PI;
      const sign2 = makeWallSign(price, zoneName);
      sign2.position.set(0, 1.45, 0.14);
      gateGroup.add(sign, sign2);
    }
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
    addTorch(isX ? x0 + 2.5 : mid, isX ? mid : z0 + 2.5, -1.3);
  }

  // Stair A : Esplanade -> Casemates du Front Royal
  addStairwell({ name: 'Escalier Esplanade -> Casemates', targetReg: regCas, x0: -54, x1: -40, z0: -101, z1: -97, dir: '+x', zoneName: 'Casemates du Front Royal' });
  // Stair B : Cour d'Honneur Nord -> Souterrains de l'Arsenal
  addStairwell({ name: "Escalier Cour Nord -> Arsenal", targetReg: regArs, x0: 84, x1: 98, z0: 42, z1: 46, dir: '+x', zoneName: "Souterrains de l'Arsenal" });
  // Stair C : Cour d'Honneur Sud -> Souterrains de l'Arsenal
  addStairwell({ name: "Escalier Cour Sud -> Arsenal", targetReg: regArs, x0: 73, x1: 77, z0: 99, z1: 113, dir: '+z', zoneName: "Souterrains de l'Arsenal" });

  // ------------------------------------------------------------------ 3. Underground tunnel gate (Casemates <-> Arsenal at z = -20)
  const linkTunnel = levels.addLink('Galerie Casemates <-> Arsenal', regCas, regArs, [
    [44, Y, -23], [44, Y, -20], [44, Y, -17],
  ]);
  linkTunnel.closed = true;

  const tGate = new THREE.Group();
  tGate.position.set(44, Y, -20);
  for (let i = 0; i < 9; i++) {
    const bx = -5.4 + (i / 8) * 10.8;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, WALL_H, 6), ironMat);
    bar.position.set(bx, WALL_H / 2, 0);
    tGate.add(bar);
  }
  const tCross = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.14, 0.1), ironMat);
  tCross.position.set(0, 1.4, 0);
  tGate.add(tCross);
  const ziCas = zoneIndexByName('Casemates du Front Royal');
  const ziArs = zoneIndexByName("Souterrains de l'Arsenal");
  if (makeWallSign) {
    const s1 = makeWallSign(1500, "Souterrains de l'Arsenal");
    s1.position.set(0, 1.75, -0.15); s1.rotation.y = Math.PI;
    const s2 = makeWallSign(1500, 'Casemates du Front Royal');
    s2.position.set(0, 1.75, 0.15);
    tGate.add(s1, s2);
  }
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
    // Pack-a-Punch centered in the grand Arsenal vault!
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

  // Build dedicated 2D blueprint image for M map when underground
  function buildMapImage(halfX, halfZ, scale = 2) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(halfX * 2 * scale);
    cv.height = Math.round(halfZ * 2 * scale);
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#090c12';
    ctx.fillRect(0, 0, cv.width, cv.height);
    const toPx = (x, z) => [(x + halfX) * scale, (z + halfZ) * scale];

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let x = -halfX; x <= halfX; x += 20) { const [px] = toPx(x, 0); ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, cv.height); ctx.stroke(); }
    for (let z = -halfZ; z <= halfZ; z += 20) { const [, pz] = toPx(0, z); ctx.beginPath(); ctx.moveTo(0, pz); ctx.lineTo(cv.width, pz); ctx.stroke(); }

    // Underground chambers
    for (const r of rects) {
      const [x0, z0] = toPx(r.x0, r.z0), [x1, z1] = toPx(r.x1, r.z1);
      ctx.fillStyle = r.region === regCas ? 'rgba(62, 74, 94, 0.72)' : 'rgba(92, 66, 48, 0.75)';
      ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
      ctx.strokeStyle = '#d4b483';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0, z0, x1 - x0, z1 - z0);
    }
    // Stairwells
    for (const st of stairEntries) {
      const [x0, z0] = toPx(st.x0, st.z0), [x1, z1] = toPx(st.x1, st.z1);
      ctx.fillStyle = '#d49a42';
      ctx.fillRect(x0, z0, x1 - x0, z1 - z0);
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
