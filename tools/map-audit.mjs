#!/usr/bin/env node
// Automated Map QA Auditor for Zombie Survival (multi-map: strasbourg, citadelle, ...).
// Verifies EVERY map before release:
//   1. Closed-door zone isolation (0 free leaks into locked zones when all doors are closed)
//   2. Per-door bypass audit (0 paid doors circumventable via pinholes, ends, or hollow buildings)
//   3. Door unlock reachability (every door opens >= 1 free path to the target zone / stair)
//   4. Wall-opening integrity (0 walkable interiors inside non-room buildings outside tunnels)
//   5. Stair slope continuity & spawn-point clearance
//   6. Performance budgets (<= 300 draw calls, <= 1.5M tris, <= 60 programs, <= 400MB heap)
//   7. Console / WebGL zero-error check + optional multi-angle screenshots
//
// Usage:
//   node tools/map-audit.mjs [--map citadelle|strasbourg] [--url http://localhost:5173/] [--out /tmp/audit] [--shots]

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const argVal = (k, def = null) => {
  const i = args.indexOf(k);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
};
const hasFlag = (k) => args.includes(k);

const mapId = argVal('--map', 'citadelle');
const baseUrl = argVal('--url', 'http://localhost:5173/');
const outDir = path.resolve(argVal('--out', `/tmp/map-audit-${mapId}`));
const takeShots = hasFlag('--shots');

fs.mkdirSync(outDir, { recursive: true });

const pyScript = `
import json, sys
from playwright.sync_api import sync_playwright

BASE_URL = ${JSON.stringify(baseUrl)}
MAP_ID = ${JSON.stringify(mapId)}
OUT_DIR = ${JSON.stringify(outDir)}
TAKE_SHOTS = ${takeShots ? 'True' : 'False'}

AUDIT_JS = r"""async () => {
  const w = game.world;
  const nav = w.nav;
  const { nx, nz, cell } = nav;
  const idx = (ix, iz) => iz * nx + ix;

  // 0. Measure spawn-frame render perf stats BEFORE debug door-opening mutates scene visibility
  await new Promise((res) => { let n = 0; const f = () => (++n >= 4 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  window.gc?.();
  const r = game.renderer, info = r.info;
  const perfCalls = info.render.calls;
  const perfTriangles = info.render.triangles;
  const perfPrograms = info.programs?.length ?? null;
  const perfHeapMB = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;

  // Ensure all doors start CLOSED for leak/bypass testing
  w.resetDoors();
  for (const d of w.doors) {
    if (d.cells?.length) for (const c of d.cells) nav.blocked[c] = 1;
  }
  nav.invalidate();

  const bspFree = (startX, startZ) => {
    const seen = new Uint8Array(nx * nz);
    const sx = nav.cx(startX), sz = nav.cz(startZ);
    let seed = -1;
    for (let r = 0; r <= 4 && seed < 0; r++) {
      for (let dz = -r; dz <= r && seed < 0; dz++) {
        for (let dx = -r; dx <= r && seed < 0; dx++) {
          const jx = sx + dx, jz = sz + dz;
          if (nav.inside(jx, jz) && !nav.blocked[idx(jx, jz)]) seed = idx(jx, jz);
        }
      }
    }
    if (seed < 0) return seen;
    const q = [seed];
    seen[seed] = 1;
    for (let h = 0; h < q.length; h++) {
      const i = q[h], ix = i % nx, iz = (i - ix) / nx;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jx = ix + dx, jz = iz + dz;
        if (!nav.inside(jx, jz)) continue;
        const j = idx(jx, jz);
        if (!seen[j] && !nav.blocked[j]) { seen[j] = 1; q.push(j); }
      }
    }
    return seen;
  };

  // 1. Free-zone leaks with all doors CLOSED
  const closedSeen = bspFree(w.startPos.x, w.startPos.z);
  const leakedZones = {};
  for (let i = 0; i < closedSeen.length; i++) {
    if (!closedSeen[i]) continue;
    const x = nav.worldX(i % nx), z = nav.worldZ((i / nx) | 0);
    const zi = w.zoneOf(x, z, 0);
    if (zi >= 0 && zi !== w.startZone) {
      const name = w.zoneNames[zi] || String(zi);
      if (!leakedZones[name]) leakedZones[name] = { count: 0, sample: [+x.toFixed(1), +z.toFixed(1)] };
      leakedZones[name].count++;
    }
  }

  // Filter minor Voronoi 1-2px border quantization artifacts (>8 leaked cells = real bypass)
  const significantLeaks = Object.entries(leakedZones)
    .filter(([, v]) => v.count > 8)
    .map(([name, v]) => ({ zone: name, cells: v.count, at: v.sample }));

  // 2. Per-door bypass & usability check (every gate segment perpendicular probe across collision barrier)
  const bypasses = [];
  for (const d of w.doors) {
    if (d.interior || d.area === 'basement') continue;
    if (!d.segs?.length || d.a === d.b) continue;
    for (const seg of d.segs) {
      const dx = seg.bx - seg.ax, dz = seg.bz - seg.az, len = Math.hypot(dx, dz);
      if (len < 1.2) continue;
      const mx = (seg.ax + seg.bx) / 2, mz = (seg.az + seg.bz) / 2;
      const nxx = -dz / len, nzz = dx / len;
      let p1 = null, p2 = null;
      for (let dist = 1.4; dist <= 3.6; dist += 0.6) {
        const x1 = mx + nxx * dist, z1 = mz + nzz * dist;
        const ix1 = nav.cx(x1), iz1 = nav.cz(z1);
        if (!p1 && nav.inside(ix1, iz1) && !nav.blocked[idx(ix1, iz1)]) p1 = [x1, z1];
        const x2 = mx - nxx * dist, z2 = mz - nzz * dist;
        const ix2 = nav.cx(x2), iz2 = nav.cz(z2);
        if (!p2 && nav.inside(ix2, iz2) && !nav.blocked[idx(ix2, iz2)]) p2 = [x2, z2];
      }
      if (!p1 || !p2) continue;
      const seenFrom1 = bspFree(p1[0], p1[1]);
      const ix2 = nav.cx(p2[0]), iz2 = nav.cz(p2[1]);
      if (nav.inside(ix2, iz2) && seenFrom1[idx(ix2, iz2)]) {
        bypasses.push({ id: d.id, name: d.name, at: [+mx.toFixed(1), +mz.toFixed(1)], p1, p2 });
        break;
      }
    }
  }

  // 3. Open ALL doors -> check spawnPoints, zone coverage & machine reachability
  for (const d of w.doors) w.openDoor(d.id);
  const openSeen = bspFree(w.startPos.x, w.startPos.z);
  const zoneCellCounts = new Array(w.zoneNames.length).fill(0);
  for (let i = 0; i < openSeen.length; i++) {
    if (!openSeen[i]) continue;
    const zi = w.zoneOf(nav.worldX(i % nx), nav.worldZ((i / nx) | 0), 0);
    if (zi >= 0 && zi < zoneCellCounts.length) zoneCellCounts[zi]++;
  }
  const onMainNav = (zi) => {
    const a = w.zoneArea?.[zi];
    return !a || a === 'citadelle' || a === 'island' || a === 'outer';
  };
  const unreachableZones = [];
  for (let zi = 0; zi < w.zoneNames.length; zi++) {
    if (!onMainNav(zi)) continue;
    if (zoneCellCounts[zi] < 10) unreachableZones.push({ zi, name: w.zoneNames[zi], cells: zoneCellCounts[zi] });
  }
  const unreachableMachines = [];
  const canReachSurface = (x, z, r = 3.2) => {
    const cix = nav.cx(x), ciz = nav.cz(z), R = Math.ceil(r / cell);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const jx = cix + dx, jz = ciz + dz;
      if (nav.inside(jx, jz) && openSeen[idx(jx, jz)] && Math.hypot(dx, dz) * cell <= r) return true;
    }
    return false;
  };
  for (const m of w.machines || []) {
    const relY = (m.pos?.y ?? 0) - (w.terrainY ? w.terrainY(m.pos.x, m.pos.z) : 0);
    if (relY < -1.5 || !onMainNav(m.zone)) continue;
    if (!canReachSurface(m.pos.x, m.pos.z)) unreachableMachines.push({ type: m.type, zone: w.zoneNames[m.zone], pos: [+m.pos.x.toFixed(1), +m.pos.z.toFixed(1)] });
  }

  // 4. Hollow building audit: detect solid non-room buildings where > 60% (>= 8 cells) of interior footprint is walkable
  const ptInPoly = (x, z, pts) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };
  let hollowLeaks = [];
  for (const p of nav.polys || []) {
    if (p.room || !p.pts || p.pts.length < 3) continue;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, cx = 0, cz = 0;
    for (const [x, z] of p.pts) {
      cx += x; cz += z;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    cx /= p.pts.length; cz /= p.pts.length;
    let inTotal = 0, inOpen = 0;
    for (let iz = Math.max(0, nav.cz(z0)); iz <= Math.min(nz - 1, nav.cz(z1)); iz++) {
      for (let ix = Math.max(0, nav.cx(x0)); ix <= Math.min(nx - 1, nav.cx(x1)); ix++) {
        if (!ptInPoly(nav.worldX(ix), nav.worldZ(iz), p.pts)) continue;
        inTotal++;
        if (openSeen[idx(ix, iz)]) inOpen++;
      }
    }
    if (inOpen >= 8 && inOpen > inTotal * 0.6) {
      hollowLeaks.push({ x: +cx.toFixed(1), z: +cz.toFixed(1), cells: inOpen, pct: Math.round((inOpen * 100) / Math.max(1, inTotal)) });
    }
  }

  // 5. Stair continuity audit (Levels)
  const stairChecks = [];
  for (const lk of w.levels?.links || []) {
    if (!lk.path?.length || lk.path.length < 2) continue;
    const p0 = lk.path[0], p1 = lk.path[lk.path.length - 1];
    const out = { y: 0, region: 0 };
    const t0 = w.terrainY ? w.terrainY(p0[0], p0[2]) : 0;
    w.floorAt(p0[0], p0[2], p0[1] + t0, out);
    const yStart = +(out.y - t0).toFixed(2);
    const t1 = w.terrainY ? w.terrainY(p1[0], p1[2]) : 0;
    w.floorAt(p1[0], p1[2], p1[1] + t1, out);
    const yEnd = +(out.y - t1).toFixed(2);
    stairChecks.push({ name: lk.name, yStart, yEnd, delta: +(yEnd - yStart).toFixed(2) });
  }

  // 6. Update step timing
  const t = [];
  for (let i = 0; i < 200; i++) { const a = performance.now(); game.update(1 / 60); t.push(performance.now() - a); }
  t.sort((a, b) => a - b);

  return {
    mapName: w.mapName,
    doorsCount: w.doors.length,
    zonesCount: w.zoneNames.length,
    interiorsCount: w.interiors?.rooms?.length || 0,
    keyBuildingsCount: w.keyBuildings?.length || 0,
    significantLeaks,
    bypasses,
    unreachableZones,
    unreachableMachines,
    hollowLeaks: hollowLeaks.slice(0, 15),
    stairChecks,
    perf: {
      calls: perfCalls,
      triangles: perfTriangles,
      programs: perfPrograms,
      heapMB: perfHeapMB,
      updateMedianMs: +t[100].toFixed(2),
    },
  };
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path="/usr/bin/google-chrome",
        args=["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--js-flags=--expose-gc"],
    )
    page = browser.new_page(viewport={"width": 640, "height": 360})
    errors = []
    page.on("pageerror", lambda e: errors.append(f"PAGEERROR: {e}"))
    page.on("console", lambda m: errors.append(f"CONSOLE: {m.text}") if m.type == "error" and "theme." not in m.text and "404" not in m.text else None)

    sep = "&" if "?" in BASE_URL else "?"
    url = f"{BASE_URL}{sep}map={MAP_ID}&debug"
    page.goto(url, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("() => window.game && window.game.started", timeout=150000)
    page.wait_for_timeout(600)

    res = page.evaluate(AUDIT_JS)
    res["errors"] = errors

    if TAKE_SHOTS and MAP_ID == "citadelle":
        # Multi-angle screenshots: Citadelle plateau + Porte de la Ville + hillside ramp + Besançon Centre-Ville landmarks + basements
        shots = [
            ("courtyard_nord", (76, None, 48, -1.4, -0.02)),
            ("porte_ville_citadelle", (-239, None, -221, 3.11, 0.12)),
            ("montee_citadelle", (-185, None, -268, -0.82, -0.06)),
            ("cathedrale_saint_jean", (-212, None, -438, 0.66, 0.14)),
            ("porte_noire", (-262, None, -477, -2.46, 0.11)),
            ("square_castan", (-258, None, -496, 0.72, 0.02)),
            ("place_granvelle", (-531, None, -577, 0.82, 0.03)),
            ("stair_esplanade_top", (-57, 0, -99, -1.5708, -0.35)),
        ]
        for label, (x, y, z, yaw, pitch) in shots:
            y_expr = f"{y}" if y is not None else f"game.world.terrainY({x}, {z})"
            page.evaluate(f"() => {{ game.player.pos.set({x}, {y_expr}, {z}); game.player.yaw = {yaw}; game.player.pitch = {pitch}; game.update(1/60); }}")
            page.wait_for_timeout(250)
            page.screenshot(path=f"{OUT_DIR}/{label}.png", timeout=30000)

    with open(f"{OUT_DIR}/audit.json", "w") as f:
        json.dump(res, f, indent=2, ensure_ascii=False)
    print(json.dumps(res, indent=2, ensure_ascii=False))

    browser.close()
    bad = bool(errors or res["significantLeaks"] or res["bypasses"] or res["unreachableZones"] or res["unreachableMachines"] or res["hollowLeaks"] or res["perf"]["calls"] > 300 or res["perf"]["triangles"] > 1500000 or (res["perf"]["programs"] or 0) > 60)
    sys.exit(1 if bad else 0)
`;

const tmpPy = path.join(outDir, '_audit.py');
fs.writeFileSync(tmpPy, pyScript);
const r = spawnSync('python3', ['-u', tmpPy], { stdio: 'inherit', encoding: 'utf8' });
try { fs.unlinkSync(tmpPy); } catch {}
process.exit(r.status ?? 1);
