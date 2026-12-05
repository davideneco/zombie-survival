// Fetch OpenStreetMap + IGN BD TOPO data for La Citadelle de Besançon + Centre-Ville (La Boucle) -> public/data/citadelle.json
// Frame: local metres centered at (47.2300, 6.0335), x = east, z = south.
// Asymmetric bounds cover both the Citadelle hilltop (x -295..250, z -290..350)
// and Besançon historic downtown below to the NW (Cathédrale Saint-Jean, Porte Noire, Square Castan, Place Victor-Hugo, Granvelle).
import fs from 'node:fs';
import path from 'node:path';

const LAT = 47.2300, LON = 6.0335;
const MIN_X = -620, MAX_X = 340, MIN_Z = -760, MAX_Z = 360;
const HALF = Math.max(Math.abs(MIN_X), Math.abs(MAX_X));
const HALFZ = Math.max(Math.abs(MIN_Z), Math.abs(MAX_Z));
const OUT_PATH = 'public/data/citadelle.json';

const mPerDegLat = 111320;
const mPerDegLon = 111320 * Math.cos((LAT * Math.PI) / 180);

const toLon = (x) => LON + x / mPerDegLon;
const toLat = (z) => LAT - z / mPerDegLat;
const toLocal = (p) => [
  +((p.lon - LON) * mPerDegLon).toFixed(2),
  +(-(p.lat - LAT) * mPerDegLat).toFixed(2),
];

const UA = 'ZombieSurvivalGame/1.1 (tools/fetch-citadelle.mjs)';
async function fetchOsmTiled() {
  // Fetch in 2x2 tiles so we stay comfortably below OSM /api/0.6/map.json 50k node limit
  const xSplits = [MIN_X, -150, MAX_X];
  const zSplits = [MIN_Z, -200, MAX_Z];
  const elemMap = new Map();
  for (let ix = 0; ix < xSplits.length - 1; ix++) {
    for (let iz = 0; iz < zSplits.length - 1; iz++) {
      const minLon = toLon(xSplits[ix]), maxLon = toLon(xSplits[ix + 1]);
      const maxLat = toLat(zSplits[iz]), minLat = toLat(zSplits[iz + 1]);
      const bbox = `${minLon.toFixed(6)},${minLat.toFixed(6)},${maxLon.toFixed(6)},${maxLat.toFixed(6)}`;
      const url = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`;
      console.log(`→ Fetching OSM tile (${ix},${iz}):`, url);
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`OSM HTTP ${res.status} on tile (${ix},${iz})`);
      const tile = await res.json();
      for (const el of tile.elements || []) elemMap.set(`${el.type}:${el.id}`, el);
    }
  }
  return [...elemMap.values()];
}

const elements = await fetchOsmTiled();
const nodes = new Map();
const ways = new Map();
for (const el of elements) {
  if (el.type === 'node') nodes.set(el.id, el);
  else if (el.type === 'way') ways.set(el.id, el);
}

const ringOf = (ids) => (ids || []).map((id) => nodes.get(id)).filter(Boolean).map(toLocal);

const KEEP = ['building', 'building:part', 'building:levels', 'building:min_level', 'roof:shape', 'roof:levels', 'roof:height',
  'roof:direction', 'roof:orientation', 'height', 'min_height', 'building:colour', 'roof:colour', 'building:material', 'roof:material',
  'historic', 'amenity', 'tourism', 'religion', 'name', 'wikidata', 'wall'];
const tagsOf = (t) => { const o = {}; for (const k of KEEP) if (t[k] != null) o[k] = t[k]; return o; };
const heightOf = (t = {}) => {
  if (t.height) { const h = parseFloat(t.height); if (!isNaN(h)) return h; }
  if (t['building:levels']) { const l = parseFloat(t['building:levels']); if (!isNaN(l)) return l * 3.2 + 1.5; }
  return 9.5;
};

const out = {
  center: { lat: LAT, lon: LON },
  half: HALF,
  halfZ: HALFZ,
  bounds: { minX: MIN_X, maxX: MAX_X, minZ: MIN_Z, maxZ: MAX_Z },
  citadelPoly: null,
  buildings: [],
  parts: [],
  walls: [],
  passages: [],
  roads: [],
  water: [],
  trees: [],
  lamps: [],
  furniture: [],
  parks: [],
};

for (const el of elements) {
  const t = el.tags || {};
  if (el.type === 'node') {
    const p = toLocal(el);
    if (t.natural === 'tree') out.trees.push(p);
    else if (t.highway === 'street_lamp') out.lamps.push(p);
    else if (t.amenity || t.barrier === 'bollard' || t.tourism === 'artwork' || t.historic) {
      out.furniture.push({ p, kind: t.amenity || (t.barrier === 'bollard' ? 'bollard' : t.tourism || t.historic), name: t.name || null });
    }
    continue;
  }
  if (el.type === 'way') {
    const pts = ringOf(el.nodes);
    if (pts.length < 2) continue;
    if (el.id === 678700046) {
      out.citadelPoly = pts;
      continue;
    }
    if (t.tunnel === 'building_passage' || (t.highway && t.covered === 'yes')) {
      out.passages.push({ pts, width: parseFloat(t.width) || null, name: t.name || null });
    }
    if (t['building:part']) {
      out.parts.push({ id: el.id, pts, tags: tagsOf(t) });
    } else if (t.building) {
      out.buildings.push({ id: el.id, pts, h: heightOf(t), name: t.name || null, tags: tagsOf(t) });
    } else if (t.barrier === 'city_wall' || t.barrier === 'wall' || t.barrier === 'retaining_wall') {
      out.walls.push({ id: el.id, kind: t.barrier, layer: parseInt(t.layer || '0', 10) || 0, pts });
    } else if (t.highway) {
      out.roads.push({
        id: el.id,
        pts,
        type: t.highway,
        width: parseFloat(t.width) || null,
        tunnel: !!t.tunnel,
        bridge: !!t.bridge,
        layer: parseInt(t.layer || '0', 10) || 0,
        area: t.area === 'yes',
        surface: t.surface || null,
        name: t.name || null,
      });
    } else if (t.waterway || t.natural === 'water') {
      out.water.push({ pts, line: !!t.waterway, width: parseFloat(t.width) || null });
    } else if (t.leisure || t.landuse) {
      out.parks.push({ pts, kind: t.leisure || t.landuse });
    }
  } else if (el.type === 'relation' && el.members) {
    for (const m of el.members) {
      if (m.role !== 'outer' || m.type !== 'way') continue;
      const w = ways.get(m.ref);
      if (!w) continue;
      const pts = ringOf(w.nodes);
      if (pts.length < 3) continue;
      if (t['building:part']) out.parts.push({ id: el.id, pts, tags: tagsOf(t) });
      else if (t.building) out.buildings.push({ id: el.id, pts, h: heightOf(t), name: t.name || null, tags: tagsOf(t) });
      else if (t.natural === 'water') out.water.push({ pts, line: false, width: null });
    }
  }
}

// IGN BD TOPO heights across the full Citadelle + Besançon downtown bbox
try {
  const minLon = toLon(MIN_X), maxLon = toLon(MAX_X);
  const minLat = toLat(MAX_Z), maxLat = toLat(MIN_Z);
  const ignUrl = `https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=BDTOPO_V3:batiment&SRSNAME=CRS:84&BBOX=${minLon.toFixed(6)},${minLat.toFixed(6)},${maxLon.toFixed(6)},${maxLat.toFixed(6)},CRS:84&OUTPUTFORMAT=application/json&COUNT=5000`;
  console.log('→ Fetching IGN BD TOPO WFS...');
  const ignRes = await fetch(ignUrl, { headers: { 'User-Agent': UA } });
  if (ignRes.ok) {
    const ign = await ignRes.json();
    const ignPts = [];
    for (const f of ign.features || []) {
      const h = parseFloat(f.properties?.hauteur);
      if (!Number.isFinite(h) || h <= 0) continue;
      const ring0 = f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates[0]?.[0] : f.geometry?.coordinates?.[0];
      if (!ring0?.length) continue;
      let cx = 0, cz = 0;
      for (const [lon, lat] of ring0) { const [x, z] = toLocal({ lat, lon }); cx += x / ring0.length; cz += z / ring0.length; }
      ignPts.push({ cx, cz, h: +h.toFixed(1), zMin: parseFloat(f.properties?.altitude_minimale_sol) || null });
    }
    let matched = 0;
    for (const b of out.buildings) {
      let cx = 0, cz = 0;
      for (const [x, z] of b.pts) { cx += x / b.pts.length; cz += z / b.pts.length; }
      let bestD = 18, best = null;
      for (const q of ignPts) { const d = Math.hypot(q.cx - cx, q.cz - cz); if (d < bestD) { bestD = d; best = q; } }
      if (best) {
        b.ignH = best.h;
        if (best.zMin != null) b.zMin = best.zMin;
        matched++;
      }
    }
    console.log(`  IGN BD TOPO: ${matched}/${out.buildings.length} buildings calibrated`);
  }
} catch (e) {
  console.log('  IGN BD TOPO skipped:', e.message);
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(OUT_PATH, JSON.stringify(out));
console.log(`OK -> ${OUT_PATH}: ${out.buildings.length} buildings, ${out.parts.length} parts, ${out.walls.length} walls, ${out.passages.length} passages, ${out.roads.length} roads, ${out.trees.length} trees`);
