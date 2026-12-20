import * as THREE from 'three';
import { buildWeaponModels, attachAccessories } from './viewmodels.js';
import { CONFIG, PAP_LEVELS, papPulse, WEAPON_CAMOS } from './config.js';
import { reflective } from './envmap.js';

// Modèles d'armes réutilisés hors de la vue à la première personne : boîte mystère, Pack-a-Punch,
// armes tenues par les autres joueurs. Les prototypes sont construits une seule fois ; les copies partagent
// géométries et matériaux (donc aucun nouveau shader à compiler).

let KIT = null;

export function weaponKit() {
  if (KIT) return KIT;
  const holder = new THREE.Group();
  const built = buildWeaponModels(holder);
  const models = {}, hands = {}, muzzles = {};
  for (const [id, grp] of Object.entries(built.vms)) {
    holder.remove(grp);
    grp.visible = true;
    models[id] = grp;
    const bh = built.hands[id];
    hands[id] = {
      front: bh?.front ? bh.front.clone() : null,
      fg: bh?.fg ? bh.fg.clone() : null,
      back: bh?.back ? bh.back.clone() : new THREE.Vector3(0, -0.11, 0.08),
    };
    muzzles[id] = built.info[id].muzzle;
  }
  KIT = { models, hands, muzzles };
  return KIT;
}

// Copie d'une arme (même orientation que la vue à la première personne : -z vers l'avant).
// level : niveau du Pack-a-Punch (0 à 3) ; atts : liste d'accessoires aléatoires (optionnel).
export function cloneWeapon(id, level = 0, atts = null) {
  const kit = weaponKit();
  const mid = kit.models[id] ? id : 'rifle';
  const src = kit.models[mid];
  const g = src.clone(true);
  g.visible = true;
  level = level | 0;
  if (level > 0 || (Array.isArray(atts) && atts.length)) {
    attachAccessories(g, mid, level, src, { atts });
  }
  if (level > 0) papify(g, level);
  return g;
}

// Reflet de la couleur du niveau : les matériaux sont copiés (la copie partagée par le reste du jeu ne change pas) ; ceux qui brillent
// d'eux-mêmes (point rouge, bulbe, laser) gardent leur couleur. Niveau III : l'intensité pulse (pulseWeapon).
const PULSE = new WeakMap();
const PAP_GLOW = 0.55;
export function papify(g, level = 1) {
  const L = PAP_LEVELS[level] || PAP_LEVELS[1];
  const copies = new Map(), mats = [];
  g.traverse((o) => {
    if (!o.isMesh || o.userData.glow) return;
    let m = copies.get(o.material);
    if (!m) {
      m = o.material.clone();
      copies.set(o.material, m);
      if (m.userData.envK != null) reflective(m, m.userData.envK); // la copie garde ses reflets d'ambiance (et suit leur intensité)
      if (m.emissive) { m.emissive.setHex(L.color); m.emissiveIntensity = PAP_GLOW; mats.push(m); }
    }
    o.material = m;
  });
  if (L.pulseHz) PULSE.set(g, { level, mats });
}

// Fait pulser le reflet d'une arme de niveau III (t : secondes) ; sans effet sur les autres
export function pulseWeapon(g, t) {
  const p = PULSE.get(g);
  if (!p) return;
  const k = PAP_GLOW * papPulse(p.level, t);
  for (const m of p.mats) m.emissiveIntensity = k;
}

// Applique une finition / camouflage sur les matériaux opaques non lumineux d'une arme (clonables ou restaurables en 'standard').
const ORIG_MAT = new WeakMap();
export function applyCamo(g, camoId = 'standard', { clone = false, papLevel = 0 } = {}) {
  if (!g) return;
  const camo = WEAPON_CAMOS.find((c) => c.id === camoId) || WEAPON_CAMOS[0];
  const copies = new Map();
  g.traverse((o) => {
    if (!o.isMesh || o.userData.glow || o.userData.skin || Array.isArray(o.material)) return;
    const mat = o.material;
    if (!mat || mat.transparent) return;
    let target = mat;
    if (clone) {
      target = copies.get(mat);
      if (!target) {
        target = mat.clone();
        if (target.userData.envK != null) reflective(target, target.userData.envK);
        copies.set(mat, target);
      }
      o.material = target;
    }
    let orig = ORIG_MAT.get(target);
    if (!orig) {
      orig = {
        color: target.color ? target.color.getHex() : null,
        metalness: target.metalness,
        roughness: target.roughness,
        emissive: target.emissive ? target.emissive.getHex() : null,
        emissiveIntensity: target.emissiveIntensity,
      };
      ORIG_MAT.set(target, orig);
    }
    if (camo.id === 'standard') {
      if (orig.color != null && target.color) target.color.setHex(orig.color);
      if (orig.metalness != null) target.metalness = orig.metalness;
      if (orig.roughness != null) target.roughness = orig.roughness;
      if (!papLevel && orig.emissive != null && target.emissive) {
        target.emissive.setHex(orig.emissive);
        target.emissiveIntensity = orig.emissiveIntensity ?? 1;
      }
    } else {
      if (camo.color != null && target.color) target.color.setHex(camo.color);
      if (camo.metalness != null) target.metalness = camo.metalness;
      if (camo.roughness != null) target.roughness = camo.roughness;
      if (!papLevel && target.emissive) {
        target.emissive.setHex(camo.emissive ?? 0x000000);
        target.emissiveIntensity = camo.emissiveIntensity ?? 0;
      }
    }
  });
}

// Présentoir : toutes les armes empilées au même endroit, une seule visible à la fois (boîte mystère, Pack-a-Punch).
// scale : taille d'affichage ; chaque arme est centrée sur son centre géométrique.
export function makeDisplay(scale = 1.9) {
  const root = new THREE.Group();
  const items = {}, models = {};
  const kit = weaponKit();
  // un élément par arme et par niveau (créé à la demande pour les niveaux 1 à 3)
  const make = (id, level) => {
    const key = level ? `${id}:${level}` : id;
    if (items[key]) return items[key];
    const pivot = new THREE.Group();
    const m = cloneWeapon(id, level);
    const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3());
    m.position.sub(c);
    pivot.add(m);
    pivot.scale.setScalar(scale);
    pivot.visible = false;
    pivot.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    root.add(pivot);
    items[key] = pivot; models[key] = m;
    return pivot;
  };
  for (const id of Object.keys(kit.models)) make(id, 0);
  let shown = null;
  return {
    root,
    // id : arme à montrer (null : rien) ; level : niveau du Pack-a-Punch (0 : arme ordinaire)
    show(id, level = 0) {
      if (shown && items[shown]) items[shown].visible = false;
      shown = null;
      if (!id || !kit.models[id]) return;
      level = level | 0;
      make(id, level).visible = true;
      shown = level ? `${id}:${level}` : id;
    },
    // version Pack-a-Punch d'une arme, au niveau donné
    showPap(id, level = 1) { this.show(id, level); },
    // fait pulser le reflet de l'arme montrée si elle est de niveau III
    pulse(t) { if (shown && models[shown]) pulseWeapon(models[shown], t); },
    get current() { return shown; },
    ids: () => Object.keys(kit.models),
    poolIds: () => Object.keys(CONFIG.box.pool),
  };
}
