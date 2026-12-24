import * as THREE from 'three';
import { gpuOnly } from './gpuOnly.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// =====================================================================
//  Façades en relief (v0.45.0) : encadrements de fenêtres saillants (la vitre se trouve ~15 cm en retrait), appuis, linteaux, balcons,
//  corniches, descentes de gouttière et cheminées, posés sur les murs dessinés par architecture.js.
//  - AUCUN effet sur le jeu : les collisions, la navigation et les zones de tir restent sur le contour des bâtiments ;
//  - AUCUN tirage `rnd` (les choix viennent d'un hachage de la position : le monde est identique, version après version) ;
//  - regroupé par tuiles : un InstancedMesh de fenêtres par tuile de 32 m ; un de balcons, un de corniches et un maillage fusionné (tuyaux, cheminées) par tuile de 64 m ;
//  - détail coupé au-delà de `range` m du joueur (CONFIG.graphics.levels[q].facade : 30 / 60 / 110 m) : les tuiles lointaines ne sont pas dessinées.
// =====================================================================

const FINE = 32, COARSE = 64; // tuiles (m) : fenêtres (nombreuses : coupure précise) ; balcons, corniches, tuyaux, cheminées
const OW = 1.25, OH = 1.85; // ouverture de référence de la géométrie d'encadrement

// Boîte dont on ne garde que certaines faces (groupes de BoxGeometry : 0 droite, 1 gauche, 2 dessus, 3 dessous, 4 avant, 5 arrière)
function boxFaces(w, h, d, x, y, z, keep = [0, 1, 2, 3, 4]) {
  const g = new THREE.BoxGeometry(w, h, d);
  const idx = [];
  for (const k of keep) { const gr = g.groups[k]; for (let i = 0; i < gr.count; i++) idx.push(g.index.array[gr.start + i]); }
  g.setIndex(idx);
  g.clearGroups();
  g.translate(x, y, z);
  return g;
}
const merge = (parts) => { const g = mergeGeometries(parts.map((p) => p.toNonIndexed())); parts.forEach((p) => p.dispose()); return g; };

// Encadrement : montants (15 cm de saillie), linteau et appui plus saillants (32 triangles). Origine : milieu du bas de l'ouverture, sur le plan du mur ; z vers l'extérieur
function trimGeometry() {
  const J = 0.15, DEPTH = 0.15;
  return merge([
    boxFaces(J, OH, DEPTH, -(OW / 2 + J / 2), OH / 2, DEPTH / 2, [0, 1, 4]),   // montant gauche (dessus et dessous cachés par le linteau et l'appui)
    boxFaces(J, OH, DEPTH, OW / 2 + J / 2, OH / 2, DEPTH / 2, [0, 1, 4]),      // montant droit
    boxFaces(OW + 0.56, 0.17, 0.2, 0, OH + 0.085, 0.1),                        // linteau mouluré
    boxFaces(OW + 0.46, 0.1, 0.23, 0, -0.05, 0.115),                            // appui
  ]);
}

// Balcon : dalle, garde-corps en fer (lisse, poteaux, barreaux en bandes plates). Origine : milieu du bas de l'ouverture
function balconyGeometry() {
  const W = 2.0, D = 0.62, parts = [boxFaces(W, 0.1, D, 0, -0.13, D / 2), boxFaces(W + 0.05, 0.05, 0.05, 0, 0.98, D, [2, 4, 0, 1]), boxFaces(0.05, 0.05, D, -W / 2, 0.98, D / 2, [2, 0, 1]), boxFaces(0.05, 0.05, D, W / 2, 0.98, D / 2, [2, 0, 1])];
  parts.push(boxFaces(0.05, 1.0, 0.05, -W / 2, 0.42, D, [4, 0, 1]), boxFaces(0.05, 1.0, 0.05, W / 2, 0.42, D, [4, 0, 1]));
  const bars = (x0, z0, dx, dz, n) => { // barreaux : bandes verticales plates (un seul plan chacune, rendu des deux côtés)
    for (let i = 1; i < n; i++) {
      const f = i / n, g = new THREE.PlaneGeometry(0.03, 0.88); g.rotateY(dx ? 0 : Math.PI / 2); g.translate(x0 + dx * f, 0.45, z0 + dz * f); parts.push(g);
    }
  };
  bars(-W / 2, D, W, 0, 9); bars(-W / 2, 0, 0, D, 3); bars(W / 2, 0, 0, D, 3);
  return merge(parts);
}


// Corniche d'une longueur de 1 m, à étirer sur la longueur du mur (échelle x) : bandeau et larmier saillant, vus de face et par en dessous.
// Origine : sur le plan du mur, au sommet (y = 0) ; z vers l'extérieur ; centrée sur x
function corniceGeometry() {
  return merge([
    boxFaces(1, 0.16, 0.1, 0, -0.18, 0.05, [4, 3]),   // bandeau
    boxFaces(1, 0.14, 0.26, 0, -0.03, 0.13, [4, 3]),  // larmier
  ]);
}

// Soubassement (v0.72.0) : bloc de pierre au pied du mur (7 cm de saillie) coiffé d'un rebord. Longueur 1 m à étirer ; origine : plan du mur, sommet du rebord (y = 0), z vers l'extérieur
function plinthGeometry() {
  return merge([
    boxFaces(1, 0.8, 0.07, 0, -0.48, 0.035, [4, 2]),   // dé de pierre (sa face haute est sous le rebord)
    boxFaces(1, 0.09, 0.12, 0, -0.045, 0.06, [4, 2, 3]), // rebord
  ]);
}

// Chaînage d'angle (v0.73.0) : pierres d'angle en besace (largeurs alternées 0,5 / 0,32 m, 0,45 m de haut, 4 cm de saillie), 4 assises = 1,8 m.
// Origine : l'angle du mur au pied du motif ; les pierres s'étendent vers -x local (= le long du mur, depuis son point de départ) ; z vers l'extérieur
function quoinGeometry() {
  const parts = [];
  for (let i = 0; i < 4; i++) { const w = i % 2 ? 0.32 : 0.5; parts.push(boxFaces(w, 0.4, 0.04, -w / 2, i * 0.45 + 0.2, 0.02, [4, 2, 0])); }
  return merge(parts);
}

const hash2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }; // 0..1, déterministe

export function createRelief() {
  const fine = new Map(), coarse = new Map(); // tuiles : clé -> données
  const mk = (cx, cz, half) => ({ cx, cz, half, win: [], bal: [], cor: [], pl: [], qu: [], pos: [], nor: [], col: [], idx: [] });
  const getTile = (map, size, x, z) => {
    const ix = Math.floor(x / size), iz = Math.floor(z / size), k = ix * 8192 + iz;
    let t = map.get(k);
    if (!t) map.set(k, t = mk((ix + 0.5) * size, (iz + 0.5) * size, size * 0.7072));
    return t;
  };
  let count = { windows: 0, balconies: 0, cornices: 0, plinths: 0, quoins: 0, staticTris: 0 };
  const _c = new THREE.Color();

  // ---- géométrie statique (tuyaux, cheminées) : couleurs de sommet
  const quad = (t, a, b, c, d, n, col) => {
    const base = t.pos.length / 3;
    t.pos.push(...a, ...b, ...c, ...d);
    for (let i = 0; i < 4; i++) { t.nor.push(n[0], n[1], n[2]); t.col.push(col.r, col.g, col.b); }
    t.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  // Prisme vertical (tuyau, cheminée) : n côtés, rayon r, de y0 à y1
  const prism = (t, x, z, r, y0, y1, sides, rot, col, cap = true) => {
    for (let i = 0; i < sides; i++) {
      const a0 = rot + (i / sides) * Math.PI * 2, a1 = rot + ((i + 1) / sides) * Math.PI * 2, am = (a0 + a1) / 2;
      const p0 = [x + Math.cos(a0) * r, z + Math.sin(a0) * r], p1 = [x + Math.cos(a1) * r, z + Math.sin(a1) * r];
      quad(t, [p0[0], y0, p0[1]], [p1[0], y0, p1[1]], [p1[0], y1, p1[1]], [p0[0], y1, p0[1]], [Math.cos(am), 0, Math.sin(am)], col);
    }
    if (cap) { const base = t.pos.length / 3; t.pos.push(x, y1, z); t.nor.push(0, 1, 0); t.col.push(col.r, col.g, col.b); for (let i = 0; i <= sides; i++) { const a = rot + (i / sides) * Math.PI * 2; t.pos.push(x + Math.cos(a) * r, y1, z + Math.sin(a) * r); t.nor.push(0, 1, 0); t.col.push(col.r, col.g, col.b); } for (let i = 0; i < sides; i++) t.idx.push(base, base + 2 + i, base + 1 + i); }
  };

  // Oriented box on a facade (merged into the tile's static mesh, vertex colours): centre of its base on the wall plane at (x, y, z), outward (nx, nz),
  // width w along the wall, height h, depth d out of the wall. fm: faces to build (f front, t top, s sides, b bottom; the back is never seen)
  const obox = (t, x, y, z, nx, nz, w, h, d, col, fm = 'ftsb') => {
    const tx = -nz, tz = nx, hw = w / 2, P = (s, yy, o) => [x + tx * s + nx * o, y + yy, z + tz * s + nz * o];
    if (fm.includes('f')) quad(t, P(-hw, 0, d), P(hw, 0, d), P(hw, h, d), P(-hw, h, d), [nx, 0, nz], col);
    if (fm.includes('t')) quad(t, P(-hw, h, 0), P(hw, h, 0), P(hw, h, d), P(-hw, h, d), [0, 1, 0], col);
    if (fm.includes('b')) quad(t, P(-hw, 0, d), P(hw, 0, d), P(hw, 0, 0), P(-hw, 0, 0), [0, -1, 0], col);
    if (fm.includes('s')) { quad(t, P(-hw, 0, 0), P(-hw, 0, d), P(-hw, h, d), P(-hw, h, 0), [-tx, 0, -tz], col); quad(t, P(hw, 0, d), P(hw, 0, 0), P(hw, h, 0), P(hw, h, d), [tx, 0, tz], col); }
  };

  const snap = (map) => new Map([...map].map(([k, t]) => [k, [t.win.length, t.bal.length, t.cor.length, t.pos.length, t.nor.length, t.col.length, t.idx.length, t.pl.length, t.qu.length]]));
  const restore = (map, m) => {
    for (const [k, t] of map) { const s = m.get(k) || [0, 0, 0, 0, 0, 0, 0, 0, 0]; t.qu.length = s[8]; t.pl.length = s[7]; t.win.length = s[0]; t.bal.length = s[1]; t.cor.length = s[2]; t.pos.length = s[3]; t.nor.length = s[4]; t.col.length = s[5]; t.idx.length = s[6]; }
  };

  const api = {
    count: () => count,
    // Marque / retour en arrière (architecture.js : un bâtiment « fantôme » est construit puis effacé, sans rien laisser)
    mark: () => ({ fine: snap(fine), coarse: snap(coarse) }),
    rollback(m) { restore(fine, m.fine); restore(coarse, m.coarse); },

    // Fenêtre : (x, z) centre de l'ouverture sur le plan du mur, y bas de l'ouverture, (nx, nz) sortant, sx / sy : échelle par rapport à 1,25 x 1,85 m
    window(x, y, z, nx, nz, sx, sy, color, balcony = false) {
      const yaw = Math.atan2(nx, nz);
      getTile(fine, FINE, x, z).win.push(x, y, z, yaw, sx, sy, color.r, color.g, color.b);
      if (balcony) getTile(coarse, COARSE, x, z).bal.push(x, y, z, yaw, sx, 1, color.r * 0.45, color.g * 0.45, color.b * 0.45);
    },
    // Corniche en haut d'un mur (de A à B) à la hauteur y ; (nx, nz) : sortant. sy : échelle verticale (1 : corniche, ~0,7 : bandeau d'étage)
    cornice(ax, az, bx, bz, nx, nz, y, color, sy = 1) {
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az);
      getTile(coarse, COARSE, mx, mz).cor.push(mx, y, mz, Math.atan2(nx, nz), len, sy, color.r, color.g, color.b);
    },
    // Chaînage d'angle : colonne de pierres (tuiles de 1,8 m) de y0 à y1 à l'angle (x, z) d'un mur de normale (nx, nz), qui s'éloigne dans le sens du mur
    quoin(x, z, y0, y1, nx, nz, color) {
      const t = getTile(coarse, COARSE, x, z), yaw = Math.atan2(nx, nz);
      for (let y = y0; y < y1 - 0.5; y += 1.8) t.qu.push(x, y, z, yaw, 1, 1, color.r, color.g, color.b);
    },
    // Soubassement de pierre au pied d'un mur (de A à B) ; y : sommet du rebord
    plinth(ax, az, bx, bz, nx, nz, y, color) {
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az);
      getTile(coarse, COARSE, mx, mz).pl.push(mx, y, mz, Math.atan2(nx, nz), len, 1, color.r, color.g, color.b);
    },
    // Static pieces (step C2), merged per 64 m tile with the pipes and chimneys: no draw call of their own.
    // Box on a facade (see obox)
    box(x, y, z, nx, nz, w, h, d, color, fm) { obox(getTile(coarse, COARSE, x, z), x, y, z, nx, nz, w, h, d, color, fm); },
    // Board between two 3D points p0 and p1 of a wall plane (barge board along a gable edge): `h` tall, `d` out of the wall
    ribbon(p0, p1, nx, nz, h, d, color) {
      const t = getTile(coarse, COARSE, (p0[0] + p1[0]) / 2, (p0[2] + p1[2]) / 2);
      const o = (p) => [p[0] + nx * d, p[1], p[2] + nz * d], up = (p, k) => [p[0], p[1] + k, p[2]];
      quad(t, o(p0), o(p1), up(o(p1), h), up(o(p0), h), [nx, 0, nz], color);
      quad(t, up(p0, h), up(p1, h), up(o(p1), h), up(o(p0), h), [0, 1, 0], color);
      quad(t, p0, p1, o(p1), o(p0), [0, -1, 0], color);
    },
    // Descente de gouttière (tuyau gris-vert, section carrée à pans coupés)
    pipe(x, z, y0, y1) {
      prism(getTile(coarse, COARSE, x, z), x, z, 0.045, y0, y1, 5, 0.3, _c.setRGB(0.12, 0.13, 0.12), false);
    },
    // Cheminée de brique (corps + couronnement + conduit)
    chimney(x, z, y0, y1, w, rot, color) {
      const t = getTile(coarse, COARSE, x, z);
      prism(t, x, z, w * 0.72, y0, y1, 4, rot + Math.PI / 4, color, false);
      prism(t, x, z, w * 0.86, y1, y1 + 0.16, 4, rot + Math.PI / 4, _c.copy(color).multiplyScalar(0.8), true);
      prism(t, x, z, w * 0.5, y1 + 0.16, y1 + 0.5, 5, rot, _c.setRGB(0.1, 0.1, 0.1), true);
    },

    // Remove facade ornaments (party-wall balconies, window trims, pilasters) protruding inside fortified building interiors
    cullInside(polys) {
      if (!polys?.length) return;
      const boxes = polys.map((pts) => {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const [x, z] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        return { pts, x0, x1, z0, z1 };
      });
      const inAny = (x, z) => {
        for (const b of boxes) {
          if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
          let inside = false;
          const p = b.pts;
          for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
            const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1];
            if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
          }
          if (inside) return true;
        }
        return false;
      };
      const filterInst = (arr, pushDist) => {
        if (!arr.length) return arr;
        const out = [];
        for (let i = 0; i < arr.length; i += 9) {
          const x = arr[i], z = arr[i + 2], yaw = arr[i + 3];
          const px = x + Math.sin(yaw) * pushDist, pz = z + Math.cos(yaw) * pushDist;
          if (inAny(x, z) || inAny(px, pz)) continue;
          for (let k = 0; k < 9; k++) out.push(arr[i + k]);
        }
        return out;
      };
      for (const t of fine.values()) t.win = filterInst(t.win, 0.2);
      for (const t of coarse.values()) {
        t.bal = filterInst(t.bal, 0.35);
        t.cor = filterInst(t.cor, 0.2);
        t.pl = filterInst(t.pl, 0.15);
        t.qu = filterInst(t.qu, 0.15);
        if (t.idx.length) {
          const outIdx = [];
          const P = t.pos;
          for (let i = 0; i < t.idx.length; i += 3) {
            const a = t.idx[i] * 3, b = t.idx[i + 1] * 3, c = t.idx[i + 2] * 3;
            const cx = (P[a] + P[b] + P[c]) / 3, cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
            if (!inAny(cx, cz)) outIdx.push(t.idx[i], t.idx[i + 1], t.idx[i + 2]);
          }
          t.idx = outIdx;
        }
      }
    },

    // Construit les maillages et les ajoute à la scène ; ils portent userData.lod (le préchauffage des shaders ne les affiche pas tous)
    finish(scene) {
      const trim = trimGeometry(), balc = balconyGeometry(), corn = corniceGeometry(), plin = plinthGeometry(), quo = quoinGeometry();
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
      const balMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide });
      const staticMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
      const root = new THREE.Group(); root.name = 'relief:root'; root.matrixAutoUpdate = false;
      scene.add(root);
      const inst = (list, geo, mat, name, T) => {
        if (!list.length) return 0;
        const n = list.length / 9;
        const mesh = new THREE.InstancedMesh(geo, mat, n);
        for (let i = 0; i < n; i++) {
          const o = i * 9;
          q.setFromAxisAngle(up, list[o + 3]);
          m4.compose(pos.set(list[o], list[o + 1], list[o + 2]), q, sc.set(list[o + 4], list[o + 5], 1));
          mesh.setMatrixAt(i, m4); mesh.setColorAt(i, col.setRGB(list[o + 6], list[o + 7], list[o + 8]));
        }
        mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.receiveShadow = true; mesh.castShadow = false;
        mesh.name = name; mesh.matrixAutoUpdate = false; mesh.userData.lod = true;
        T.group.add(mesh);
        T.meshes.push(mesh);
        if (name === 'relief:quoins') T.quoin = mesh;
        return n;
      };
      count = { windows: 0, balconies: 0, cornices: 0, plinths: 0, quoins: 0, staticTris: 0 };
      api.tiles = [];
      for (const t of fine.values()) {
        const g = new THREE.Group(); g.matrixAutoUpdate = false; g.userData.lod = true;
        const T = { cx: t.cx, cz: t.cz, half: t.half, group: g, meshes: [], quoin: null };
        count.windows += inst(t.win, trim, trimMat, 'relief:windows', T);
        if (T.meshes.length) { root.add(g); api.tiles.push(T); }
      }
      for (const t of coarse.values()) {
        const g = new THREE.Group(); g.matrixAutoUpdate = false; g.userData.lod = true;
        const T = { cx: t.cx, cz: t.cz, half: t.half, group: g, meshes: [], quoin: null };
        count.balconies += inst(t.bal, balc, balMat, 'relief:balconies', T);
        count.cornices += inst(t.cor, corn, trimMat, 'relief:cornices', T);
        count.plinths += inst(t.pl, plin, trimMat, 'relief:plinths', T);
        count.quoins += inst(t.qu, quo, trimMat, 'relief:quoins', T);
        if (t.idx.length) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3));
          geo.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3));
          geo.setAttribute('color', new THREE.Float32BufferAttribute(t.col, 3));
          geo.setIndex(t.idx);
          geo.computeBoundingSphere();
          const m = new THREE.Mesh(geo, staticMat);
          gpuOnly(m); m.receiveShadow = true; m.name = 'relief:static'; m.matrixAutoUpdate = false; m.userData.lod = true;
          g.add(m); T.meshes.push(m);
          count.staticTris += t.idx.length / 3;
        }
        if (T.meshes.length) { root.add(g); api.tiles.push(T); }
      }
      fine.clear(); coarse.clear();
      api.px = 1e9; api.pz = 1e9;
      api.apply();
    },

    range: 60, px: 1e9, pz: 1e9, tiles: [],
    // Distance de coupure (m) : 0 = aucun relief
    setRange(r) { api.range = r; api.apply(); },
    // Les tuiles dont le bord est à plus de `range` m du joueur ne sont pas dessinées (seuil 2 m pour éviter le travail inutile)
    update(px, pz) {
      if ((px - api.px) ** 2 + (pz - api.pz) ** 2 < 4) return;
      api.px = px; api.pz = pz; api.apply();
    },
    apply() {
      const r = api.range;
      const qr = Math.min(r, 42); // chaînages d'angle de 4 cm : sous-pixel au-delà de 42 m
      for (const T of api.tiles) {
        const d = Math.hypot(T.cx - api.px, T.cz - api.pz) - T.half;
        const vis = r > 0 && d < r;
        if (T.group.visible !== vis) T.group.visible = vis;
        if (vis && T.quoin) {
          const visQ = qr > 0 && d < qr;
          if (T.quoin.visible !== visQ) T.quoin.visible = visQ;
        }
      }
    },
  };
  return api;
}

// Relief sink for streamed tiles (tiles.js): every call is ignored (painted windows only, like the station's background buildings), nothing is kept
const noop = () => {};
export const nullRelief = { count: () => 0, mark: () => null, rollback: noop, window: noop, cornice: noop, quoin: noop, plinth: noop, box: noop, ribbon: noop, pipe: noop, chimney: noop, cullInside: noop, finish: noop, setRange: noop, update: noop, tiles: [] };

export { hash2 };
