import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cloneWeapon, pulseWeapon, weaponKit } from './weaponDisplay.js';
import { flashMaterial } from './fx.js';
import { CONFIG } from './config.js';
import { preloadCharacterModels, hasCharacterModel, instantiateCharacterRig } from './characterModel.js';

export { preloadCharacterModels };

// =====================================================================
//  Les personnages jouables : quatre survivants au physique, aux vêtements et à l'équipement distincts.
//  Le modèle est un humanoïde articulé (hanches, genoux, épaules, coudes) : les jambes marchent, les bras
//  saisissent réellement l'arme (cinématique inverse à deux segments), la tête suit la visée.
//  Repère : pieds à y = 0, l'avant du personnage est -z (comme la vue à la première personne).
// =====================================================================

export const CHARACTERS = [
  { id: 'marc', name: 'MARC', role: 'Soldat', accent: '#7cb342', skin: 0xe0b48f, hair: 0x2b1d12, hairStyle: 'short', beard: false, scale: [1.04, 1.02],
    fp: { sleeve: 0x4a5530, cuff: 0x262a1e, hand: 0x232620, finger: 0x1b1e19, knuckle: 0x3b4032, accent: 0x8ea850, camo: true, wrist: 'watch', handScale: 1.04, stance: 'tactical' } },
  { id: 'lea', name: 'LÉA', role: 'Infirmière', accent: '#4fc3f7', skin: 0xf1d0b0, hair: 0x8a3a18, hairStyle: 'ponytail', beard: false, scale: [0.94, 0.97],
    fp: { sleeve: 0xdfe6ee, cuff: 0x3a8ab8, hand: 0x4aa8e0, finger: 0x5ab8ee, knuckle: 0x3894cc, accent: 0xd02834, wrist: 'medband', handScale: 0.92, stance: 'steady' } },
  { id: 'karim', name: 'KARIM', role: 'Pompier', accent: '#ff8a3d', skin: 0x8d5a3b, hair: 0x111111, hairStyle: 'buzz', beard: true, scale: [1.1, 1.04],
    fp: { sleeve: 0xd8541a, cuff: 0xdfe600, hand: 0x28282d, finger: 0x1e1e22, knuckle: 0x4a4236, accent: 0xdfe600, wrist: 'hivis', handScale: 1.12, stance: 'heavy' } },
  { id: 'chloe', name: 'CHLOÉ', role: 'Étudiante', accent: '#ff5c7a', skin: 0xc9a07a, hair: 0x1c1a24, hairStyle: 'long', beard: false, scale: [0.96, 0.99],
    fp: { sleeve: 0xb8283c, cuff: 0xe8dcc4, hand: 0x323038, finger: 0xc9a07a, knuckle: 0x45424d, accent: 0xece0c8, fingerless: true, wrist: 'bracelet', handScale: 0.93, stance: 'agile' } },
  { id: 'lucian', name: 'LUCIAN', role: 'Le Purificateur', accent: '#dfe6ff', skin: 0x6b4630, hair: 0x15110e, hairStyle: 'buzz', beard: true, scale: [1.03, 1.05],
    fp: { sleeve: 0x16161c, cuff: 0xe6e8f0, hand: 0x1f1f26, finger: 0x17171d, knuckle: 0xc8a040, accent: 0xc8a040, wrist: 'relic', handScale: 1.03, stance: 'tactical' } },
  { id: 'picsou', name: 'PICSOU', role: 'Milliardaire', accent: '#ffd24a', skin: 0xf6f4ee, hair: 0xf6f4ee, hairStyle: 'none', duck: true, scale: [1.02, 0.8],
    fp: { sleeve: 0xb02020, cuff: 0xf6f6f8, hand: 0xf6f4ee, finger: 0xf8f6f0, knuckle: 0xeae6dc, accent: 0xffd24a, duck: true, wrist: 'cufflink', handScale: 1.0, stance: 'steady' } },
  { id: 'klukai', name: 'KLUKAI', role: 'Poupée tactique', accent: '#8fd3ff', skin: 0xf3dccb, hair: 0x9fd0ee, hairStyle: 'longtail', beard: false, eye: 0x3aa060, scale: [0.93, 0.98],
    fp: { sleeve: 0x6a3a9a, cuff: 0x141418, hand: 0x141418, finger: 0x1c1c22, knuckle: 0x3ac8ff, accent: 0x3ac8ff, wrist: 'tech', handScale: 0.91, stance: 'tactical' } },
  { id: 'harry', name: 'HARRY', role: 'Sorcier', accent: '#e0b040', skin: 0xf0cfb4, hair: 0x16110d, hairStyle: 'messy', beard: false, eye: 0x2f8a3a, scale: [0.95, 0.97],
    fp: { sleeve: 0x141418, cuff: 0x8a1a1a, hand: 0xf0cfb4, finger: 0xe8c4a6, knuckle: 0xe2ba98, accent: 0xd0a030, bare: true, wrist: 'gryff', handScale: 0.95, stance: 'agile' } },
];
export const charOf = (slot) => CHARACTERS[((slot % CHARACTERS.length) + CHARACTERS.length) % CHARACTERS.length];
export const slotColor = (slot) => charOf(slot).accent;
export const charStatsOf = (chOrSlot) => {
  const ch = typeof chOrSlot === 'number' ? charOf(chOrSlot) : (chOrSlot || CHARACTERS[0]);
  return CONFIG.characters?.[ch?.id] || CONFIG.characters?.marc || {
    tier: 1, unlockLevel: 1, power: 100, trait: '', maxHealth: CONFIG.player.maxHealth,
    dmgMult: 1, headMult: 1, fireRateMult: 1, speedMult: 1, reloadMult: 1, spreadMult: 1,
    regenRateMult: 1, regenDelayDelta: 0, reserveMult: 1, meleeMult: 1, pointsMult: 1,
    startPoints: CONFIG.player.startPoints, extraGrenades: 0,
  };
};
export const isCharUnlocked = (index, level = 1, unlockAll = false) => {
  if (unlockAll || index <= 0) return true;
  const st = charStatsOf(index);
  return (level | 0) >= (st.unlockLevel || 1);
};
export const highestUnlockedChar = (level = 1, unlockAll = false) => {
  let best = 0;
  for (let i = 0; i < CHARACTERS.length; i++) if (isCharUnlocked(i, level, unlockAll)) best = i;
  return best;
};

// ------------------------------------------------------------------ matériaux (partagés : peu de shaders différents)
const MATS = new Map();
const mat = (color, rough = 0.8, metal = 0.05, map = null) => {
  const key = `${color}|${rough}|${metal}|${map ? map.uuid : ''}`;
  let m = MATS.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, map }); MATS.set(key, m); }
  return m;
};

export function camoTexture() {
  if (CAMO) return CAMO;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#4a5530'; x.fillRect(0, 0, 256, 256);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const col of ['#2d3820', '#6d6b44', '#1d2418', '#7d7852', '#3a4628']) {
    x.fillStyle = col;
    for (let i = 0; i < 18; i++) {
      const cx = rnd() * 256, cy = rnd() * 256, r = 12 + rnd() * 28;
      x.beginPath();
      for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283, rr = r * (0.55 + rnd() * 0.75); x.lineTo(cx + Math.cos(a) * rr * 1.5, cy + Math.sin(a) * rr * 0.85); }
      x.closePath(); x.fill();
    }
  }
  // ripstop weave grid
  x.strokeStyle = 'rgba(0,0,0,0.09)'; x.lineWidth = 1;
  for (let i = 0; i < 256; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 1.5); t.colorSpace = THREE.SRGBColorSpace;
  CAMO = t;
  return t;
}
let CAMO = null;

// Shared subtle woven cloth texture (tinted by material color so all outfits gain crisp fabric detail)
let CLOTH_TEX = null;
export function clothTexture() {
  if (CLOTH_TEX) return CLOTH_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#e8e8e8'; x.fillRect(0, 0, 128, 128);
  let seed = 91; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < 128; y += 2) {
    x.fillStyle = y % 4 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
    x.fillRect(0, y, 128, 1);
  }
  for (let i = 0; i < 128; i += 4) {
    x.fillStyle = 'rgba(0,0,0,0.045)';
    x.fillRect(i, 0, 1, 128);
  }
  for (let i = 0; i < 600; i++) {
    x.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
    x.fillRect(rnd() * 128, rnd() * 128, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.SRGBColorSpace;
  CLOTH_TEX = t;
  return t;
}

// ------------------------------------------------------------------ visage (v0.103.0 — 512x512 haute précision)
// Tête sculptée d'une seule pièce (front, arcades, nez, lèvres, menton) dont la texture est peinte par personnage (peau, yeux, sourcils, bouche,
// barbe de trois jours, lunettes…) : 512 x 512, créée au premier avatar de ce personnage, partagée ensuite. Avant = -z ; UV plane sur la face.
const FACE_TEX = new Map();
const FEMALE = new Set(['lea', 'chloe', 'klukai']);
const hexCss = (h) => `#${new THREE.Color(h).getHexString()}`;
function faceTexture(ch) {
  let t = FACE_TEX.get(ch.id);
  if (t) return t;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), U = (u) => u * S, V = (v) => (1 - v) * S;
  const skin = new THREE.Color(ch.skin), hair = hexCss(ch.hair), female = FEMALE.has(ch.id);
  const shade = (k) => `rgb(${Math.min(255, Math.round(skin.r * 255 * k))},${Math.min(255, Math.round(skin.g * 255 * k))},${Math.min(255, Math.round(skin.b * 255 * k))})`;
  x.fillStyle = shade(1); x.fillRect(0, 0, S, S);
  // natural facial ambient occlusion & forehead/cheekbone lighting
  let g = x.createRadialGradient(S * 0.5, S * 0.48, S * 0.16, S * 0.5, S * 0.5, S * 0.72);
  g.addColorStop(0, 'rgba(255,248,240,0.08)'); g.addColorStop(0.65, 'rgba(0,0,0,0.04)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  // subtle chin & brow contour shadows
  g = x.createLinearGradient(0, V(0.75), 0, V(0.56));
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,15,10,0.12)');
  x.fillStyle = g; x.fillRect(U(0.18), V(0.75), U(0.64), V(0.56) - V(0.75));
  // fine skin micro-grain
  const rng = (() => { let q = 12345 + ch.id.length * 77; return () => ((q = (q * 16807) % 2147483647) / 2147483647); })();
  for (let i = 0; i < 2400; i++) { x.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,255,255'},${rng() * 0.045})`; x.fillRect(rng() * S, rng() * S, 2.2, 2.2); }
  // warm cheeks & cheekbones
  for (const sx of [-1, 1]) {
    g = x.createRadialGradient(U(0.5 + sx * 0.27), V(0.41), 4, U(0.5 + sx * 0.27), V(0.41), 68);
    g.addColorStop(0, female ? 'rgba(232,108,112,0.24)' : 'rgba(184,88,74,0.12)');
    g.addColorStop(1, 'rgba(184,88,74,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  }
  // nose bridge, soft shadows, nostrils & highlight
  g = x.createLinearGradient(U(0.41), 0, U(0.59), 0);
  g.addColorStop(0, 'rgba(0,0,0,0.15)'); g.addColorStop(0.32, 'rgba(0,0,0,0.03)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.10)'); g.addColorStop(0.68, 'rgba(0,0,0,0.03)'); g.addColorStop(1, 'rgba(0,0,0,0.15)');
  x.fillStyle = g; x.fillRect(U(0.41), V(0.58), U(0.18), V(0.37) - V(0.58));
  x.fillStyle = shade(0.64);
  for (const sx of [-1, 1]) { x.beginPath(); x.ellipse(U(0.5 + sx * 0.048), V(0.382), 9, 5.5, sx * 0.42, 0, 7); x.fill(); }
  x.fillStyle = 'rgba(255,250,245,0.16)'; x.beginPath(); x.ellipse(U(0.5), V(0.41), 10, 7, 0, 0, 7); x.fill();
  // eyes: socket shadow, sclera with upper shadow, layered iris with limbal ring, pupil, dual catchlights, eyelids & brows
  const irisCol = new THREE.Color(ch.eye || (ch.id === 'lea' ? 0x3a82a4 : ch.id === 'marc' ? 0x4c7288 : ch.id === 'chloe' ? 0x4b3424 : 0x3a2a1c));
  const irisDark = `#${irisCol.clone().multiplyScalar(0.5).getHexString()}`;
  const irisMid = `#${irisCol.getHexString()}`;
  const irisLight = `#${irisCol.clone().lerp(new THREE.Color(0xffffff), 0.35).getHexString()}`;
  for (const sx of [-1, 1]) {
    const cx = U(0.5 + sx * 0.212), cy = V(0.575);
    // orbital recess
    g = x.createRadialGradient(cx, cy, 10, cx, cy, 48);
    g.addColorStop(0, 'rgba(20,10,8,0.22)'); g.addColorStop(1, 'rgba(20,10,8,0)');
    x.fillStyle = g; x.beginPath(); x.ellipse(cx, cy, 48, 28, 0, 0, 7); x.fill();
    // sclera
    x.fillStyle = '#f4f1ea'; x.beginPath(); x.ellipse(cx, cy, 35, 18.5, 0, 0, 7); x.fill();
    x.save(); x.beginPath(); x.ellipse(cx, cy, 35, 18.5, 0, 0, 7); x.clip();
    // radial layered iris
    const ir = female ? 17.5 : 16;
    const ig = x.createRadialGradient(cx, cy + 2, 3, cx, cy, ir);
    ig.addColorStop(0, irisLight); ig.addColorStop(0.65, irisMid); ig.addColorStop(1, irisDark);
    x.fillStyle = ig; x.beginPath(); x.arc(cx, cy, ir, 0, 7); x.fill();
    // radial iris fibers
    x.strokeStyle = 'rgba(255,255,255,0.16)'; x.lineWidth = 1.2;
    for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; x.beginPath(); x.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6); x.lineTo(cx + Math.cos(a) * (ir - 2), cy + Math.sin(a) * (ir - 2)); x.stroke(); }
    // limbal ring & pupil
    x.strokeStyle = 'rgba(0,0,0,0.65)'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, ir - 1, 0, 7); x.stroke();
    x.fillStyle = '#080605'; x.beginPath(); x.arc(cx, cy, 7.8, 0, 7); x.fill();
    // dual catchlights
    x.fillStyle = 'rgba(255,255,255,0.95)'; x.beginPath(); x.arc(cx - 5.5, cy - 5.5, 3.6, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.arc(cx + 5, cy + 4.5, 1.8, 0, 7); x.fill();
    // upper lid cast shadow on eye
    g = x.createLinearGradient(0, cy - 20, 0, cy - 4);
    g.addColorStop(0, 'rgba(0,0,0,0.42)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(cx - 40, cy - 22, 80, 20);
    x.restore();
    // upper & lower lid crease
    x.strokeStyle = shade(0.28); x.lineWidth = female ? 5.2 : 4; x.beginPath(); x.ellipse(cx, cy, 35, 18.5, 0, Math.PI * 1.04, Math.PI * 1.96); x.stroke();
    x.strokeStyle = shade(0.55); x.lineWidth = 1.8; x.beginPath(); x.ellipse(cx, cy, 35, 18.5, 0, 0.08, Math.PI - 0.08); x.stroke();
    x.strokeStyle = 'rgba(30,15,10,0.22)'; x.lineWidth = 2; x.beginPath(); x.ellipse(cx, cy - 5, 34, 19, 0, Math.PI * 1.12, Math.PI * 1.88); x.stroke();
    if (female) {
      x.strokeStyle = '#140c0a'; x.lineWidth = 2.6;
      for (let k = 0; k < 6; k++) { const a = Math.PI * (1.1 + k * 0.16); x.beginPath(); x.moveTo(cx + Math.cos(a) * 35, cy + Math.sin(a) * 18.5); x.lineTo(cx + Math.cos(a) * 43, cy + Math.sin(a) * 25); x.stroke(); }
    }
    // textured eyebrow strokes
    x.strokeStyle = hair; x.lineWidth = female ? 7.5 : 11.5; x.lineCap = 'round';
    x.beginPath(); x.moveTo(cx - sx * 39, V(0.665) + 4); x.quadraticCurveTo(cx, V(0.706) - 6, cx + sx * 39, V(0.662) + 9); x.stroke();
  }
  // sculpted mouth & lips
  const lip = female ? '#b8525e' : shade(0.62);
  x.fillStyle = shade(0.48); x.beginPath(); x.ellipse(U(0.5), V(0.268), 42, 4.2, 0, 0, 7); x.fill();
  x.fillStyle = lip; x.beginPath(); x.moveTo(U(0.5) - 40, V(0.268)); x.quadraticCurveTo(U(0.5) - 12, V(0.268) - 22, U(0.5), V(0.268) - 14);
  x.quadraticCurveTo(U(0.5) + 12, V(0.268) - 22, U(0.5) + 40, V(0.268)); x.quadraticCurveTo(U(0.5), V(0.268) - 5, U(0.5) - 40, V(0.268)); x.fill();
  x.fillStyle = female ? '#cc6672' : shade(0.72); x.beginPath(); x.moveTo(U(0.5) - 36, V(0.268) + 2); x.quadraticCurveTo(U(0.5), V(0.268) + 28, U(0.5) + 36, V(0.268) + 2); x.closePath(); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.22)'; x.beginPath(); x.ellipse(U(0.5), V(0.268) + 11, 14, 3.8, 0, 0, 7); x.fill();
  // chin shadow below lower lip
  g = x.createRadialGradient(U(0.5), V(0.22), 2, U(0.5), V(0.22), 28);
  g.addColorStop(0, 'rgba(0,0,0,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(U(0.35), V(0.26), U(0.3), V(0.16) - V(0.26));
  // dense beard stubble
  if (ch.beard) {
    x.fillStyle = hair;
    for (let i = 0; i < 6500; i++) {
      const px = U(0.17 + rng() * 0.66), py = V(0.04 + rng() * 0.34);
      if (Math.abs(px - S / 2) < 32 && Math.abs(py - V(0.268)) < 12) continue;
      x.globalAlpha = 0.14 + rng() * 0.28;
      x.fillRect(px, py, 2.2, 3.4);
    }
    x.globalAlpha = 1;
  }
  // character-specific facial marks
  if (ch.id === 'marc') {
    // subtle tactical cheek camo streaks
    x.fillStyle = 'rgba(38,48,26,0.28)';
    for (const sx of [-1, 1]) { x.fillRect(U(0.5 + sx * 0.24) - 24, V(0.45), 48, 8); x.fillRect(U(0.5 + sx * 0.23) - 18, V(0.42), 36, 6); }
  }
  if (ch.id === 'harry') {
    x.strokeStyle = '#0e0e12'; x.lineWidth = 5.5;
    for (const sx of [-1, 1]) { x.beginPath(); x.arc(U(0.5 + sx * 0.212), V(0.575), 46, 0, 7); x.stroke(); }
    x.beginPath(); x.moveTo(U(0.5) - 16, V(0.575) - 4); x.lineTo(U(0.5) + 16, V(0.575) - 4); x.stroke();
    x.strokeStyle = '#b42828'; x.lineWidth = 4.5; x.beginPath(); x.moveTo(U(0.58), V(0.83)); x.lineTo(U(0.545), V(0.77)); x.lineTo(U(0.605), V(0.755)); x.lineTo(U(0.56), V(0.69)); x.stroke();
  }
  if (ch.id === 'lea') {
    x.fillStyle = 'rgba(155,82,48,0.42)';
    for (let i = 0; i < 65; i++) { const px = U(0.5 + (rng() - 0.5) * 0.68), py = V(0.41 + rng() * 0.09); x.beginPath(); x.arc(px, py, 1.8 + rng() * 1.2, 0, 7); x.fill(); }
  }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  FACE_TEX.set(ch.id, t);
  return t;
}
// tête sculptée : ellipsoïde au menton effilé, front, arcades, orbites, nez, pommettes, lèvres ; UV plane (avant = -z), l'arrière glisse vers un coin uni
const HEADC = { cy: 0.058, rx: 0.093, ry: 0.125, rz: 0.1 };
function faceHeadGeometry() {
  const s = new THREE.SphereGeometry(1, 28, 22), p = s.attributes.position, uv = s.attributes.uv, n = new THREE.Vector3();
  const gs = (d2, k) => Math.exp(-d2 / (2 * k * k));
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i);
    const { x, y } = n, z = -n.z; // z > 0 : avant (le modèle regarde vers -z)
    const taper = THREE.MathUtils.smoothstep(-y, -0.05, 0.9);
    const rx = HEADC.rx * (1 - 0.24 * taper), rz = HEADC.rz * (1 - 0.1 * taper);
    let out = 0;
    out += 0.006 * gs((y - 0.32) ** 2 + (Math.abs(x) - 0.35) ** 2 * 0.5, 0.22) * (z > 0.2 ? 1 : 0);              // arcades
    for (const sx of [-1, 1]) {
      out -= 0.006 * gs((x - sx * 0.43) ** 2 + (y - 0.2) ** 2 + (z - 0.88) ** 2, 0.17);                           // orbites
      out += 0.006 * gs((x - sx * 0.55) ** 2 + (y + 0.12) ** 2 + (z - 0.8) ** 2, 0.2);                            // pommettes
    }
    out += 0.014 * gs(x ** 2 + (y + 0.02) ** 2 * 0.4 + (z - 1) ** 2, 0.16);                                       // nez
    out += 0.008 * gs(x ** 2 + (y + 0.34) ** 2 * 1.5 + (z - 0.95) ** 2, 0.2);                                     // lèvres
    out += 0.006 * gs(x ** 2 + (y + 0.84) ** 2 + (z - 0.6) ** 2, 0.3);                                            // menton
    const X = x * (rx + out), Z = -z * (rz + out), Y = HEADC.cy + y * (HEADC.ry + out * 0.5);
    p.setXYZ(i, X, Y, Z);
    let u = 0.5 - 0.5 * (X / HEADC.rx), v = 0.5 + 0.5 * ((Y - HEADC.cy) / HEADC.ry);
    if (z < 0) { const k = Math.min(1, -z / 0.35), sm = k * k * (3 - 2 * k); u += (0.04 - u) * sm; v += (0.04 - v) * sm; }
    uv.setXY(i, u, v);
  }
  s.computeVertexNormals();
  return s;
}

// ------------------------------------------------------------------ petites aides de construction
const geoCache = new Map();
const G = (key, make) => { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; };
const put = (parent, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
  m.castShadow = true;
  parent.add(m);
  return m;
};
const capsule = (r, len) => G(`cap${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 5, 10));
const box = (w, h, d) => G(`box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const sphere = (r) => G(`sph${r}`, () => new THREE.SphereGeometry(r, 14, 10));
const cyl = (rt, rb, h, seg = 12) => G(`cyl${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
const torus = (r, t) => G(`tor${r}|${t}`, () => new THREE.TorusGeometry(r, t, 8, 18));
const dome = (r, frac = 0.5) => G(`dome${r}|${frac}`, () => new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * frac));

const L1 = 0.3, L2 = 0.3; // bras : épaule -> coude, coude -> poignet (+ main)
const T1 = 0.45, T2 = 0.45; // jambes
const SHOULDER_X = 0.2;
const DOWN = new THREE.Vector3(0, -1, 0);

// Fusionne, dans chaque articulation, les pièces fixes qui partagent le même matériau
function mergeStatic(root) {
  const groups = [];
  root.traverse((o) => { if (!o.isMesh && o.children.length) groups.push(o); });
  for (const g of groups) {
    const byMat = new Map();
    for (const c of g.children) if (c.isMesh && !c.children.length) { if (!byMat.has(c.material)) byMat.set(c.material, []); byMat.get(c.material).push(c); }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map((m) => { m.updateMatrix(); const gg = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()); for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k); return gg.applyMatrix4(m.matrix); });
      const merged = mergeGeometries(geos);
      if (!merged) continue;
      for (const m of list) g.remove(m);
      const mm = new THREE.Mesh(merged, mat); mm.castShadow = true;
      g.add(mm);
    }
  }
}

export class Avatar {
  constructor(ch) {
    this.ch = ch;
    const skin = mat(ch.skin, 0.75), hair = mat(ch.hair, 0.9);
    this.root = new THREE.Group();
    this.body = new THREE.Group(); // mis à l'échelle (taille / carrure)
    this.body.scale.set(ch.scale[0], ch.scale[1], ch.scale[0]);
    this.root.add(this.body);

    // ---- bassin et jambes
    this.hips = new THREE.Group(); this.hips.position.y = 0.92; this.body.add(this.hips);
    this.torsoG = new THREE.Group(); this.torsoG.position.y = 0.93; this.body.add(this.torsoG);
    this.legs = [];
    this.mats = { skin, hair };
    const out = this.outfit();
    this.mats.out = out;
    put(this.hips, capsule(0.15, 0.08), out.pants, 0, 0.02, 0, 0, 0, Math.PI / 2, 1, 1.05, 0.8);
    const cuffMat = mat(ch.fp.cuff, 0.72, 0.12);
    const fingerMat = mat(ch.fp.finger, ch.fp.bare || ch.fp.fingerless ? 0.74 : 0.68, 0.05);
    for (const side of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(side * 0.095, 0, 0); this.hips.add(hip);
      put(hip, capsule(0.08, 0.29), out.pants, 0, -0.225, 0, 0, 0, 0, 1.02, 1, 1.04);
      const knee = new THREE.Group(); knee.position.y = -T1; hip.add(knee);
      put(knee, capsule(0.064, 0.28), out.pantsLow || out.pants, 0, -0.22, 0);
      put(knee, sphere(0.07), out.pants, 0, 0, -0.01, 0, 0, 0, 0.95, 1, 0.9); // genou
      const foot = new THREE.Group(); foot.position.y = -T2; knee.add(foot);
      // sculpted combat boot / sneaker: ankle collar, mid vamp, rounded toe cap, contoured heel & lug sole
      put(foot, cyl(0.06, 0.066, 0.13, 12), out.boots, 0, 0.035, 0.015);
      put(foot, torus(0.06, 0.012), out.sole, 0, 0.09, 0.015, Math.PI / 2, 0, 0);
      put(foot, capsule(0.052, 0.12), out.boots, 0, -0.028, -0.045, Math.PI / 2, 0, 0, 1.02, 1, 0.86);
      put(foot, sphere(0.052), out.boots, 0, -0.032, -0.12, 0, 0, 0, 1.02, 0.78, 1.25); // rounded toe cap
      put(foot, capsule(0.054, 0.14), out.sole, 0, -0.066, -0.052, Math.PI / 2, 0, 0, 1.04, 1, 0.42); // sole
      put(foot, box(0.098, 0.028, 0.08), out.sole, 0, -0.07, 0.025); // heel block
      this.legs.push({ hip, knee, side });
    }

    // ---- buste (silhouette sculptée : taille affinée, poitrine, épaules, col)
    const t = this.torsoG;
    put(t, capsule(0.146, 0.1), out.pants, 0, 0.02, 0, 0, 0, Math.PI / 2, 1, 1.0, 0.82);
    put(t, cyl(0.162, 0.146, 0.27, 16), out.top, 0, 0.18, 0, 0, 0, 0, 1.06, 1, 0.82);
    put(t, capsule(0.168, 0.15), out.top, 0, 0.41, 0, 0, 0, 0, 1.16, 1, 0.8);
    put(t, torus(0.072, 0.022), out.top, 0, 0.56, 0, Math.PI / 2, 0, 0, 1.1, 1, 1); // col de veste
    put(t, cyl(0.044, 0.052, 0.11, 12), skin, 0, 0.6, 0);
    put(t, cyl(0.156, 0.156, 0.038, 16), out.belt, 0, 0.068, 0, 0, 0, 0, 1.08, 1, 0.86);
    put(t, box(0.048, 0.042, 0.016), mat(0xc4c8d0, 0.25, 0.92), 0, 0.068, -0.142); // boucle de ceinture
    // épaulières / manches sculptées
    for (const side of [-1, 1]) put(t, sphere(0.072), out.sleeve, side * SHOULDER_X, 0.5, 0, 0, 0, 0, 1.04, 0.96, 1.02);

    // ---- pivot de visée : épaules, bras, avant-bras à manchettes, mains articulées (paume + pouce + doigts)
    this.pitchG = new THREE.Group(); this.pitchG.position.set(0, 0.5, 0); t.add(this.pitchG);
    this.arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group(); sh.position.set(side * SHOULDER_X, 0, 0); this.pitchG.add(sh);
      put(sh, capsule(0.054, 0.2), out.sleeve, 0, -0.15, 0);
      const el = new THREE.Group(); el.position.y = -L1; sh.add(el);
      put(el, sphere(0.052), out.sleeve, 0, 0, 0);
      put(el, capsule(0.045, 0.175), out.foreSleeve || out.sleeve, 0, -0.145, 0);
      put(el, cyl(0.047, 0.049, 0.045, 12), cuffMat, 0, -0.265, 0); // manchette
      const wrist = new THREE.Group(); wrist.position.y = -L2; el.add(wrist);
      put(wrist, capsule(0.032, 0.048), out.gloves, 0, -0.042, 0, 0, 0, 0, 1.18, 1, 0.72); // paume sculptée
      put(wrist, capsule(0.015, 0.036), fingerMat, -side * 0.036, -0.052, -0.018, 0.35, 0, side * 0.45); // pouce
      put(wrist, capsule(0.026, 0.044), fingerMat, 0, -0.095, -0.014, 0.35, 0, 0, 1.25, 1, 0.65); // doigts courbés
      this.arms.push({ sh, el, wrist, side });
    }

    // ---- tête
    this.headG = new THREE.Group(); this.headG.position.set(0, 0.66, 0); this.headG.scale.setScalar(1.1); t.add(this.headG);
    if (ch.duck) this.duckHead(skin);
    else {
      const faceMat = mat(0xffffff, 0.7, 0.03, faceTexture(ch));
      put(this.headG, G('facehead', faceHeadGeometry), faceMat, 0, 0, 0);
      for (const sx of [-1, 1]) put(this.headG, G('ear', () => new THREE.SphereGeometry(0.022, 8, 6)), skin, sx * 0.093, 0.06, 0.0, 0, 0, 0, 0.5, 1.1, 0.8); // oreilles
    }
    this.hairStyle(hair);
    this.gear();
    this.weapon = null; this.weaponId = null; this.hands = null;
    this.flash = null;
    this.walk = 0; this.kick = 0; this.sway = 0;
    this.pole = [new THREE.Vector3(-0.5, -1, 0.15), new THREE.Vector3(0.5, -1, 0.15)];
    mergeStatic(this.root); // ~90 maillages -> ~32 : peu d'appels de dessin par coéquipier
    if (hasCharacterModel(ch.id)) {
      const rig = instantiateCharacterRig(ch.id);
      if (rig) {
        this._glbRig = rig;
        this.body.traverse((o) => { if (o.isMesh) o.visible = false; });
        this.root.add(rig.root);
      }
    }
    // Lunettes de vision nocturne tactiques (visibles quand le joueur active les NVG en multijoueur)
    this.nvgG = this.buildNvgGear();
    this.nvgG.visible = false;
    this.headG.add(this.nvgG);
    this.setWeapon('rifle');
  }

  buildNvgGear() {
    const g = new THREE.Group();
    const blk = mat(0x16181a, 0.45, 0.65), strap = mat(0x1c1e1c, 0.85, 0.1);
    const lens = new THREE.MeshStandardMaterial({ color: 0x22ff66, emissive: 0x39ff6a, emissiveIntensity: 2.2, roughness: 0.15, metalness: 0.3 });
    put(g, torus(0.098, 0.011), strap, 0, 0.088, 0.004, Math.PI / 2, 0, 0, 1.0, 1.06, 1.0); // harnais
    put(g, box(0.095, 0.032, 0.036), blk, 0, 0.082, -0.108); // pont avant
    for (const sx of [-1, 1]) {
      put(g, cyl(0.02, 0.018, 0.068, 10), blk, sx * 0.034, 0.076, -0.132, Math.PI / 2); // tubes jumelés
      put(g, cyl(0.015, 0.015, 0.006, 10), lens, sx * 0.034, 0.076, -0.167, Math.PI / 2); // lentilles vertes
    }
    return g;
  }

  // -------------------------------------------------------------- vêtements (avec grain textile procédural)
  outfit() {
    const id = this.ch.id;
    const cl = clothTexture();
    if (id === 'marc') {
      CAMO = camoTexture();
      const camo = mat(0xffffff, 0.88, 0.04, CAMO);
      return { top: camo, sleeve: camo, pants: camo, pantsLow: camo, boots: mat(0x1b1710, 0.82, 0.08), sole: mat(0x0c0c0c, 0.92), belt: mat(0x2a2418, 0.6), gloves: mat(0x1e201b, 0.72) };
    }
    if (id === 'lea') {
      return { top: mat(0xe4ebf2, 0.78, 0.02, cl), sleeve: mat(0xe4ebf2, 0.78, 0.02, cl), foreSleeve: mat(0x3a8ab8, 0.78, 0.02, cl), pants: mat(0x3a8ab8, 0.8, 0.02, cl), boots: mat(0xf0f2f4, 0.58), sole: mat(0x9a9aa4, 0.75), belt: mat(0x1c3a52, 0.7), gloves: mat(0x4aa8e0, 0.55) };
    }
    if (id === 'lucian') {
      const blk = mat(0x18181f, 0.6, 0.15, cl);
      return { top: blk, sleeve: blk, pants: mat(0x1e1e26, 0.75, 0.08, cl), boots: mat(0x0e0e10, 0.52, 0.18), sole: mat(0x060606, 0.9), belt: mat(0xc8a040, 0.32, 0.85), gloves: mat(0x22222a, 0.58, 0.12) };
    }
    if (id === 'picsou') {
      const red = mat(0xb42222, 0.72, 0.04, cl), white = mat(0xf6f4ee, 0.88);
      return { top: red, sleeve: red, foreSleeve: red, pants: white, pantsLow: white, boots: mat(0xf0f0f0, 0.68), sole: mat(0xf0a020, 0.5), belt: red, gloves: white };
    }
    if (id === 'klukai') {
      const blk = mat(0x16161c, 0.52, 0.22, cl);
      return { top: blk, sleeve: mat(0x6e3ca0, 0.66, 0.12, cl), foreSleeve: blk, pants: mat(0x24242e, 0.68, 0.1, cl), pantsLow: mat(0x0e0e14, 0.48, 0.2), boots: mat(0x101016, 0.45, 0.22), sole: mat(0x050505, 0.9), belt: mat(0x3ac8ff, 0.28, 0.4), gloves: blk };
    }
    if (id === 'harry') {
      const robe = mat(0x161619, 0.86, 0.02, cl);
      return { top: robe, sleeve: robe, pants: mat(0x4a4a52, 0.84, 0.02, cl), boots: mat(0x1c140d, 0.58, 0.12), sole: mat(0x0a0a0a, 0.9), belt: robe, gloves: mat(0xf0cfb4, 0.74) };
    }
    if (id === 'karim') {
      return { top: mat(0xdc561a, 0.72, 0.06, cl), sleeve: mat(0xdc561a, 0.72, 0.06, cl), pants: mat(0x1f283a, 0.82, 0.05, cl), boots: mat(0x141416, 0.66, 0.12), sole: mat(0x0a0a0a, 0.9), belt: mat(0x111111, 0.6), gloves: mat(0x2a2a2e, 0.7) };
    }
    return { top: mat(0xbe2a3e, 0.82, 0.03, cl), sleeve: mat(0xbe2a3e, 0.82, 0.03, cl), pants: mat(0x3f5f9a, 0.88, 0.02, cl), boots: mat(0xf2f2f4, 0.62), sole: mat(0xc8c8d0, 0.8), belt: mat(0x3a2a22, 0.7), gloves: mat(0x323038, 0.85) };
  }

  hairStyle(hair) {
    const h = this.headG, st = this.ch.hairStyle;
    if (st === 'short') { put(h, dome(0.108, 0.58), hair, 0, 0.075, 0.006, 0, 0, 0, 0.94, 1.1, 1.02); }
    else if (st === 'buzz') { put(h, dome(0.104, 0.5), hair, 0, 0.08, 0.002, 0, 0, 0, 0.93, 1.1, 1.0); }
    else if (st === 'ponytail') {
      put(h, dome(0.11, 0.6), hair, 0, 0.07, 0.01, 0, 0, 0, 0.95, 1.1, 1.05);
      put(h, capsule(0.03, 0.16), hair, 0, 0.0, 0.14, 0.7, 0, 0);
      put(h, torus(0.032, 0.008), mat(0xc22a3a, 0.6), 0, 0.06, 0.112, 0.7, 0, 0);
    } else if (st === 'none') {
      // (Picsou : plumes)
    } else if (st === 'messy') { // cheveux en bataille
      put(h, dome(0.11, 0.6), hair, 0, 0.075, 0.008, 0, 0, 0, 0.96, 1.12, 1.05);
      for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; put(h, sphere(0.035), hair, Math.cos(a) * 0.07, 0.16 + (k % 3) * 0.012, Math.sin(a) * 0.07 - 0.01); }
      put(h, sphere(0.04), hair, 0.03, 0.13, -0.085, 0, 0, 0, 1.4, 0.7, 0.6); // mèche sur le front
    } else if (st === 'longtail') { // longue queue de cheval
      put(h, dome(0.112, 0.62), hair, 0, 0.07, 0.01, 0, 0, 0, 0.96, 1.1, 1.06);
      put(h, capsule(0.04, 0.42), hair, 0, -0.12, 0.13, 0.25, 0, 0);
      put(h, torus(0.036, 0.01), mat(0x3ac8ff, 0.3, 0.4), 0, 0.08, 0.12, 0.7, 0, 0);
      for (const sx of [-1, 1]) put(h, capsule(0.026, 0.14), hair, sx * 0.09, -0.02, -0.03);
    } else {
      put(h, dome(0.113, 0.62), hair, 0, 0.07, 0.01, 0, 0, 0, 0.96, 1.1, 1.06);
      put(h, capsule(0.085, 0.16), hair, 0, -0.04, 0.05, 0, 0, 0, 1.0, 1, 0.7);
      for (const sx of [-1, 1]) put(h, capsule(0.03, 0.15), hair, sx * 0.088, -0.04, -0.01);
    }
    if (this.ch.beard) {
      put(h, G('beard', () => new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.4)), hair, 0, 0.06, -0.012, 0, 0, 0, 0.95, 1.1, 1.02);
      put(h, box(0.06, 0.012, 0.014), hair, 0, 0.032, -0.095); // moustache
    }
  }

  duckHead(white) {
    const h = this.headG;
    put(h, sphere(0.12), white, 0, 0.07, 0, 0, 0, 0, 1.0, 1.1, 1.05);
    const orange = mat(0xf0a020, 0.5);
    put(h, box(0.11, 0.035, 0.13), orange, 0, 0.03, -0.14);       // bec
    put(h, box(0.1, 0.025, 0.11), orange, 0, -0.005, -0.13);
    for (const sx of [-1, 1]) {
      put(h, sphere(0.032), mat(0xffffff, 0.3), sx * 0.045, 0.11, -0.1, 0, 0, 0, 0.9, 1.3, 0.6);
      put(h, sphere(0.014), mat(0x101010, 0.3), sx * 0.045, 0.11, -0.122);
      put(h, torus(0.03, 0.004), mat(0xd4a640, 0.3, 0.8), sx * 0.045, 0.11, -0.125); // pince-nez
      put(h, capsule(0.03, 0.06), white, sx * 0.105, 0.02, 0.0); // favoris
    }
  }

  // -------------------------------------------------------------- équipement propre à chaque personnage
  gear() {
    const id = this.ch.id, t = this.torsoG, h = this.headG, o = this.mats.out;
    if (id === 'lucian') {
      const blk = mat(0x101014, 0.6), white = mat(0xe8e8ee, 0.5), gold = mat(0xc8a040, 0.35, 0.8), glow = mat(0xdfe8ff, 0.3);
      glow.emissive = new THREE.Color(0x8fa8ff); glow.emissiveIntensity = 0.8;
      put(t, box(0.36, 0.55, 0.06), blk, 0, -0.18, 0.15); // pans du long manteau
      put(t, box(0.13, 0.55, 0.05), blk, -0.13, -0.18, -0.14); put(t, box(0.13, 0.55, 0.05), blk, 0.13, -0.18, -0.14);
      put(t, box(0.03, 0.62, 0.065), white, -0.07, 0.3, -0.145); put(t, box(0.03, 0.62, 0.065), white, 0.07, 0.3, -0.145); // liserés blancs
      put(t, cyl(0.1, 0.12, 0.12, 12), white, 0, 0.6, 0); // col montant
      for (const sx of [-1, 1]) { put(t, box(0.12, 0.05, 0.16), gold, sx * SHOULDER_X, 0.56, 0); put(t, box(0.06, 0.16, 0.1), white, sx * 0.17, -0.22, -0.02); }
      put(t, box(0.04, 0.04, 0.04), glow, 0, 0.45, -0.17); // relique lumineuse
    } else if (id === 'picsou') {
      const blk = mat(0x15151a, 0.6), spats = mat(0xf0f0f0, 0.7), orange = mat(0xf0a020, 0.5);
      put(h, cyl(0.1, 0.1, 0.2, 14), blk, 0, 0.27, 0.0); put(h, cyl(0.15, 0.15, 0.015, 16), blk, 0, 0.17, 0); // haut-de-forme
      put(h, cyl(0.101, 0.101, 0.03, 14), mat(0xb02020, 0.6), 0, 0.2, 0);
      put(t, box(0.3, 0.12, 0.2), blk, 0, 0.55, 0.0); // col de la redingote
      put(t, box(0.36, 0.4, 0.05), mat(0xb02020, 0.75), 0, -0.12, 0.13); // basques
      for (const l of this.legs) { put(l.knee, box(0.12, 0.08, 0.3), orange, 0, -0.43, -0.08); put(l.knee, cyl(0.065, 0.065, 0.12, 10), spats, 0, -0.36, 0); }
    } else if (id === 'klukai') {
      const blk = mat(0x141418, 0.6), purple = mat(0x6a3a9a, 0.7), cyan = mat(0x3ac8ff, 0.3, 0.3);
      put(h, dome(0.125, 0.5), blk, 0, 0.09, 0.0, 0, 0, 0, 1, 1, 1.05); put(h, box(0.18, 0.012, 0.12), blk, 0, 0.11, -0.13); // casquette
      put(t, torus(0.07, 0.025), blk, 0, 0.56, 0, Math.PI / 2, 0, 0); // masque autour du cou
      put(t, capsule(0.17, 0.08), purple, 0, 0.22, 0, 0, 0, 0, 1.18, 1, 0.84); // veste violette
      for (const sx of [-1, 1]) put(t, box(0.02, 0.36, 0.012), cyan, sx * 0.06, 0.35, -0.145);
      put(t, box(0.24, 0.26, 0.11), blk, 0, 0.36, 0.17); // sac tactique
      for (const l of this.legs) put(l.hip, box(0.1, 0.06, 0.13), cyan, 0, -0.3, -0.03); // sangles
    } else if (id === 'harry') {
      const blk = mat(0x121214, 0.85), red = mat(0x8a1a1a, 0.8), gold = mat(0xd0a030, 0.6), wood = mat(0x5a3a1e, 0.8);
      for (const sx of [-1, 1]) put(h, torus(0.03, 0.005), mat(0x202024, 0.3, 0.7), sx * 0.04, 0.085, -0.1); // lunettes rondes
      put(h, box(0.025, 0.004, 0.005), mat(0x202024, 0.3, 0.7), 0, 0.087, -0.104);
      put(h, box(0.006, 0.03, 0.004), mat(0xa02020, 0.6), 0.02, 0.14, -0.1, 0, 0, 0.6); // cicatrice
      put(t, cyl(0.17, 0.27, 0.62, 14), blk, 0, -0.2, 0.0, 0, 0, 0, 1, 1, 0.8); // robe de sorcier
      put(t, torus(0.09, 0.03), red, 0, 0.55, 0, Math.PI / 2, 0, 0); // écharpe Gryffondor
      for (let k = 0; k < 3; k++) put(t, box(0.07, 0.025, 0.04), k % 2 ? gold : red, 0.06, 0.42 - k * 0.07, -0.14);
      put(t, cyl(0.008, 0.008, 0.32, 6), wood, -0.16, 0.0, -0.1, 0.4, 0, 0); // baguette à la ceinture
    } else if (id === 'marc') {
      const od = mat(0x3a4228, 0.85), steel = mat(0x4a5238, 0.6, 0.2), blk = mat(0x1d1f1c, 0.7), strap = mat(0x25271f, 0.8);
      // casque avec couvre-casque, lunettes de vision nocturne relevées
      put(h, dome(0.128, 0.6), steel, 0, 0.075, 0.004, 0, 0, 0, 1, 1.08, 1.04);
      put(h, torus(0.122, 0.012), steel, 0, 0.06, 0, Math.PI / 2, 0, 0, 1, 1.05, 1.05);
      put(h, box(0.04, 0.05, 0.05), blk, 0, 0.17, -0.1);
      put(h, cyl(0.016, 0.016, 0.05, 8), blk, -0.018, 0.2, -0.118, Math.PI / 2);
      put(h, cyl(0.016, 0.016, 0.05, 8), blk, 0.018, 0.2, -0.118, Math.PI / 2);
      // gilet tactique : plaques, poches, sangles
      put(t, box(0.34, 0.36, 0.1), blk, 0, 0.4, -0.085);
      put(t, box(0.32, 0.34, 0.09), blk, 0, 0.4, 0.088);
      for (const x of [-0.11, 0, 0.11]) put(t, box(0.085, 0.1, 0.05), od, x, 0.3, -0.15);
      put(t, box(0.1, 0.08, 0.04), od, -0.1, 0.46, -0.145);
      put(t, box(0.04, 0.05, 0.03), mat(0xb89a30, 0.5, 0.6), 0.1, 0.46, -0.145);
      for (const sx of [-1, 1]) put(t, box(0.05, 0.12, 0.2), blk, sx * 0.13, 0.55, 0);
      put(t, box(0.04, 0.05, 0.03), mat(0x222222, 0.5, 0.5), 0.2, 0.52, -0.02); // radio d'épaule
      // sac à dos + sac de couchage roulé
      put(t, box(0.26, 0.34, 0.14), od, 0, 0.36, 0.19);
      put(t, box(0.2, 0.14, 0.05), strap, 0, 0.27, 0.27);
      put(t, cyl(0.055, 0.055, 0.3, 12), mat(0x5a5a46, 0.9), 0, 0.57, 0.2, 0, 0, Math.PI / 2);
      // genouillères
      for (const l of this.legs) put(l.knee, box(0.11, 0.1, 0.05), blk, 0, 0.01, -0.07);
    } else if (id === 'lea') {
      const white = mat(0xf4f4f6, 0.7), red = mat(0xc8202c, 0.5), bag = mat(0x3a7a52, 0.8);
      // blouse ouverte, brassard, stéthoscope, sacoche de soins
      put(t, capsule(0.17, 0.16), white, 0, 0.3, 0, 0, 0, 0, 1.08, 1, 0.82);
      put(t, box(0.05, 0.4, 0.06), mat(0x3a8ab8, 0.8), 0, 0.3, -0.11);
      put(h, torus(0.1, 0.014), red, 0, 0.095, 0, Math.PI / 2 - 0.1, 0, 0, 1, 1.1, 1);
      put(t, torus(0.085, 0.01), mat(0x222226, 0.5, 0.6), 0, 0.5, -0.02, Math.PI / 2 + 0.5, 0, 0);
      put(t, sphere(0.022), mat(0xc0c0c8, 0.3, 0.9), 0, 0.33, -0.15);
      put(t, box(0.07, 0.07, 0.07), white, -SHOULDER_X, 0.31, 0);
      put(t, box(0.04, 0.012, 0.075), red, -SHOULDER_X, 0.31, 0);
      put(t, box(0.012, 0.04, 0.075), red, -SHOULDER_X, 0.31, 0);
      put(t, box(0.28, 0.32, 0.14), bag, 0, 0.36, 0.18);
      put(t, box(0.09, 0.025, 0.01), white, 0, 0.4, 0.255);
      put(t, box(0.025, 0.09, 0.01), red, 0, 0.4, 0.256);
      put(t, box(0.3, 0.07, 0.15), mat(0x2d6042, 0.8), 0, 0.5, 0.18);
      for (const sx of [-1, 1]) put(t, box(0.04, 0.34, 0.012), mat(0x2d6042, 0.8), sx * 0.09, 0.4, -0.1); // bretelles
    } else if (id === 'karim') {
      const refl = mat(0xdfe600, 0.4, 0.2), blk = mat(0x141414, 0.7), yel = mat(0xe8c020, 0.55), met = mat(0x9a9aa2, 0.4, 0.8);
      // veste de pompier : bandes réfléchissantes
      put(t, box(0.36, 0.03, 0.27), refl, 0, 0.27, 0, 0, 0, 0, 1, 1, 0.8);
      put(t, box(0.36, 0.03, 0.27), refl, 0, 0.14, 0, 0, 0, 0, 1, 1, 0.78);
      for (const sx of [-1, 1]) put(t, box(0.05, 0.03, 0.05), refl, sx * SHOULDER_X, 0.4, 0, 0, 0, 0, 1, 1, 1).scale.set(1.2, 1, 1.2);
      put(t, box(0.04, 0.3, 0.012), refl, -0.07, 0.4, -0.14);
      put(t, box(0.04, 0.3, 0.012), refl, 0.07, 0.4, -0.14);
      // casque de chantier / pompier avec bavolet
      put(h, dome(0.13, 0.58), yel, 0, 0.075, 0.004, 0, 0, 0, 1, 1.05, 1.05);
      put(h, box(0.2, 0.012, 0.09), yel, 0, 0.085, -0.115);
      put(h, box(0.02, 0.025, 0.2), yel, 0, 0.2, 0);
      put(h, box(0.24, 0.07, 0.02), yel, 0, 0.0, 0.12, -0.2);
      // bouteille d'air + hache dans le dos
      put(t, cyl(0.065, 0.065, 0.46, 12), met, -0.075, 0.38, 0.2);
      put(t, cyl(0.065, 0.065, 0.46, 12), met, 0.075, 0.38, 0.2);
      put(t, cyl(0.022, 0.022, 0.1, 8), blk, 0, 0.62, 0.2, 0, 0, Math.PI / 2);
      put(t, cyl(0.014, 0.014, 0.6, 8), mat(0x6a4a2a, 0.8), 0.17, 0.25, 0.2, 0.3, 0, 0.15);
      put(t, box(0.12, 0.09, 0.02), mat(0xa02020, 0.5, 0.6), 0.21, 0.5, 0.3, 0.3, 0, 0.15);
      for (const l of this.legs) put(l.knee, box(0.14, 0.06, 0.12), refl, 0, -0.3, 0.0);
    } else {
      const cream = mat(0xece0c8, 0.95), pastel = mat(0x7ab8d8, 0.8), blk = mat(0x1a1a1e, 0.7);
      // parka à capuche, écharpe, sac à dos, casque audio autour du cou
      put(t, box(0.04, 0.4, 0.07), blk, 0, 0.3, -0.115); // fermeture
      put(t, capsule(0.12, 0.1), mat(0xa02034, 0.9), 0, 0.58, 0.07, 0.4, 0, 0, 1.3, 1, 0.9); // capuche rabattue
      put(t, torus(0.095, 0.034), cream, 0, 0.56, 0, Math.PI / 2 + 0.15, 0, 0);
      put(t, box(0.07, 0.2, 0.04), cream, 0.05, 0.45, -0.14, 0.1);
      put(t, torus(0.1, 0.012), blk, 0, 0.56, 0.01, Math.PI / 2 - 0.2, 0, 0);
      put(t, box(0.26, 0.3, 0.13), pastel, 0, 0.38, 0.19);
      put(t, box(0.2, 0.12, 0.05), mat(0x5a98b8, 0.8), 0, 0.3, 0.27);
      for (const sx of [-1, 1]) put(t, box(0.04, 0.34, 0.012), pastel, sx * 0.09, 0.4, -0.1);
      put(t, sphere(0.024), mat(0xffd24a, 0.5), 0.1, 0.25, 0.27); // porte-clés
      for (const l of this.legs) put(l.knee, box(0.1, 0.05, 0.012), mat(0x2f4a7a, 0.9), 0, -0.1, -0.065); // genoux usés
    }
  }

  // -------------------------------------------------------------- arme tenue à deux mains
  // level : niveau du Pack-a-Punch (0 à 3) : couleur du reflet et accessoires ; atts : liste d'accessoires aléatoires
  setWeapon(id, level = 0, atts = null) {
    level = level | 0;
    const attKey = Array.isArray(atts) && atts.length ? atts.slice().sort().join(',') : '';
    const key = id + (level ? '+' + level : '') + (attKey ? '@' + attKey : '');
    if (this.weaponId === key) return;
    this.weaponId = key;
    if (this.weapon) this.pitchG.remove(this.weapon);
    const kit = weaponKit();
    const w = cloneWeapon(kit.models[id] ? id : 'rifle', level, atts);
    this.wModel = w;
    this.scaleW = 1.15;
    this.weapon = new THREE.Group();
    w.scale.setScalar(this.scaleW);
    this.weapon.add(w);
    this.pitchG.add(this.weapon);
    const hd = kit.hands[id] || kit.hands.rifle;
    this.hands = hd;
    this.hasForegrip = !!(atts && atts.includes('foregrip')) || (level >= 2 && (CONFIG.weapons[id]?.cat === 'ar' || CONFIG.weapons[id]?.cat === 'smg' || CONFIG.weapons[id]?.cat === 'mg'));
    this.silenced = !!(atts && atts.includes('suppressor'));
    // la main arrière sert de repère : elle se pose sur un point fixe devant l'épaule droite
    this.grip = new THREE.Vector3(0.1, -0.19, -0.12);
    this.weapon.position.copy(this.grip).addScaledVector(hd.back, -this.scaleW);
    this.muzzleZ = (kit.muzzles[id] ?? -0.5) * this.scaleW;
    if (this.flash) this.weapon.add(this.flash);
    if (!this.flash) {
      this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), flashMaterial({ side: THREE.DoubleSide }));
      this.flash.visible = false;
      this.weapon.add(this.flash);
    }
    this.flash.position.set(0, 0.015, this.muzzleZ - 0.05);
  }

  // Coup de couteau : le bras droit part en avant pendant CONFIG.knife.stab s, l'arme tenue plonge (jouée chez les coéquipiers : p_state.mc)
  stab() { this.stabT = 0.35; }

  // Résout un bras : épaule (repère pitchG) -> cible, coude placé vers `pole`
  solveArm(arm, target) {
    const S = arm.sh.position;
    const d = new THREE.Vector3().subVectors(target, S);
    let dist = d.length();
    const reach = L1 + L2 - 0.01;
    if (dist > reach) { d.multiplyScalar(reach / dist); dist = reach; }
    const dir = d.clone().normalize();
    const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const pole = this.pole[arm.side > 0 ? 1 : 0].clone();
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = new THREE.Vector3().copy(dir).multiplyScalar(a).addScaledVector(pole, h); // relatif à l'épaule
    arm.sh.quaternion.setFromUnitVectors(DOWN, elbow.clone().normalize());
    const wr = new THREE.Vector3().copy(d).sub(elbow); // coude -> poignet, dans le repère du pitchG
    wr.applyQuaternion(arm.sh.quaternion.clone().invert());
    arm.el.quaternion.setFromUnitVectors(DOWN, wr.normalize());
  }

  // -------------------------------------------------------------- animation
  // s : { dt, speed, fwd (vitesse avant/arrière locale), pitch, reloading, aiming, downed, fire, nvg }
  update(s) {
    const dt = s.dt;
    if (this.nvgG) this.nvgG.visible = !!s.nvg;
    if (this.wModel) pulseWeapon(this.wModel, performance.now() / 1000); // niveau III : le reflet pulse
    if (s.seat) {
      // assis sur une moto : cuisses vers l'avant, genoux pliés, buste penché (plus pour le conducteur)
      for (const L of this.legs) { L.hip.rotation.set(1.2, 0, L.side * 0.12); L.knee.rotation.set(-1.4, 0, 0); }
      this.hips.position.y = 0.92; this.torsoG.position.y = 0.93;
      this.torsoG.rotation.x = s.seat === 1 ? -0.36 : -0.18;
    } else {
      // marche : balancement des jambes selon la vitesse réelle (+ flexion accroupie si s.crouching)
      const cr = s.crouching && !s.downed ? 1 : 0;
      this.crouch = (this.crouch || 0) + (cr - (this.crouch || 0)) * Math.min(1, dt * 10);
      const c = this.crouch;
      const sp = Math.min(8, s.speed);
      this.walk += dt * (sp > 0.2 ? 3 + sp * 1.25 : 0);
      const amp = Math.min(1, sp / 4) * 0.65 * (1 - 0.35 * c);
      const sw = Math.sin(this.walk) * amp * (s.fwd < -0.5 ? -1 : 1);
      this.legs[0].hip.rotation.x = sw + c * 1.15; this.legs[1].hip.rotation.x = -sw + c * 1.15;
      this.legs[0].knee.rotation.x = -Math.max(0, -Math.sin(this.walk + 0.9)) * amp * 1.1 - c * 1.35;
      this.legs[1].knee.rotation.x = -Math.max(0, Math.sin(this.walk + 0.9)) * amp * 1.1 - c * 1.35;
      // buste : léger rebond, penché en sprint ou accroupi
      const bob = Math.abs(Math.sin(this.walk)) * 0.025 * (amp > 0.05 ? 1 : 0);
      this.torsoG.position.y = 0.93 + bob - c * 0.36;
      this.hips.position.y = 0.92 + bob - c * 0.36;
      this.torsoG.rotation.x = -Math.min(0.2, sp * 0.02) - c * 0.16;
    }
    // visée : épaules, tête
    const pitch = s.pitch || 0;
    this.pitchG.rotation.x = pitch * 0.8 - this.torsoG.rotation.x;
    this.headG.rotation.x = pitch * 0.5 - this.torsoG.rotation.x;
    // conducteur : pas d'arme dans les mains
    if (s.seat === 1) {
      this.weapon.visible = false;
      this.flash.visible = false;
      this.pitchG.rotation.x = -this.torsoG.rotation.x;
      if (s.seat) {
        for (const a of this.arms) this.solveArm(a, new THREE.Vector3(a.side * 0.3, -0.32, -0.52));
      } else {
        const sp = Math.min(8, s.speed || 0), amp = Math.min(1, sp / 4) * 0.22;
        for (const a of this.arms) {
          const sw = Math.sin(this.walk + (a.side > 0 ? Math.PI : 0)) * amp;
          this.solveArm(a, new THREE.Vector3(a.side * 0.28, -0.52, -0.10 + sw));
        }
      }
      this._glbRig?.sync(this);
      return;
    }
    this.weapon.visible = true;
    // arme : recul, rechargement (elle se baisse et s'incline, main gauche au chargeur), visée
    this.kick = Math.max(0, this.kick - dt * 7);
    this.sway += dt;
    const w = this.weapon, g = this.grip;
    const rl = s.reloading ? 1 : 0;
    this.rl = (this.rl || 0) + (rl - (this.rl || 0)) * Math.min(1, dt * 8);
    if (rl) this.rlPhase = (this.rlPhase || 0) + dt * 3.8;
    else this.rlPhase = 0;
    const ads = s.aiming ? 1 : 0;
    this.ads = (this.ads || 0) + (ads - (this.ads || 0)) * Math.min(1, dt * 10);
    const breathe = Math.sin(this.sway * 1.6) * 0.004;
    const back = this.hands.back, front = this.hasForegrip && this.hands.fg ? this.hands.fg : this.hands.front;
    const sc = this.scaleW;
    w.position.set(g.x - back.x * sc - this.ads * 0.04, g.y - back.y * sc + breathe - this.rl * 0.09 + this.ads * 0.02, g.z - back.z * sc + this.kick * 0.05 - this.ads * 0.06);
    let sb = 0;
    if (this.stabT > 0) { this.stabT -= dt; const u = Math.max(0, this.stabT) / 0.35; sb = Math.sin(Math.min(1, 1 - u) * Math.PI); }
    w.position.y -= sb * 0.18;
    w.rotation.set(this.kick * 0.18 + this.rl * 0.45 + sb * 0.5, 0, this.rl * -0.32);
    // cibles des mains, dans le repère du pivot
    w.updateMatrix();
    const tr = new THREE.Vector3().copy(back).multiplyScalar(sc).applyMatrix4(w.matrix);
    const tl = front ? new THREE.Vector3().copy(front).multiplyScalar(sc).applyMatrix4(w.matrix) : new THREE.Vector3().copy(back).multiplyScalar(sc).add(new THREE.Vector3(-0.045, -0.035, -0.02)).applyMatrix4(w.matrix);
    if (this.rl > 0.15) {
      // left hand reaches down to pull/insert magazine during reload
      const dip = 0.5 - 0.5 * Math.cos(this.rlPhase);
      tl.y -= this.rl * (0.08 + dip * 0.14);
      tl.z += this.rl * 0.08;
    }
    if (sb > 0) { tr.z -= sb * 0.34; tr.x -= sb * 0.1; tr.y += sb * 0.04; } // main droite : coup vers l'avant
    this.solveArm(this.arms[1], tr);
    this.solveArm(this.arms[0], tl);
    // éclair de bouche (atténué si silencieux)
    if (s.fire) this.kick = 1;
    this.flash.visible = !this.silenced && this.kick > 0.6;
    if (this.flash.visible) this.flash.rotation.z = Math.random() * 3;
    this._glbRig?.sync(this);
  }

  dispose() { this.root.parent?.remove(this.root); } // géométries et matériaux sont partagés : rien à libérer
}

// ---------------------------------------------------------------- Personnage assis sur une moto (coéquipier ou joueur local)
// Le personnage devient un enfant de la moto (il en suit cap, inclinaison et position), assis sur la selle `seat`.
// `holder` : le groupe qui porte l'avatar (avatar.root dedans, plus l'étiquette de nom pour un coéquipier). Il ne doit pas être
// repeint en noir quand la moto devient une épave (userData.noWreck).
export function mountAvatar(holder, v, seat, avatar) {
  (v.seatParent ? v.seatParent(seat) : v.group).add(holder); // une rame : le module qui porte la place
  holder.userData.noWreck = true;
  const h = v.model.seats[seat].hip;
  holder.position.set(h[0], h[1] - 0.92 * avatar.ch.scale[1], h[2]);
  holder.rotation.set(0, v.model.seats[seat].ry || 0, 0);
}
export function dismountAvatar(holder) { holder.parent?.remove(holder); }
// Pose et animation assis : s = { dt, aimYaw (cap visé), pitch, weapon, pap, atts, reloading, aiming, fire, nvg }. Le conducteur a les deux mains
// sur le guidon (ou le pupitre) ; le buste du passager suit la visée (±1,3 rad autour de l'axe de la moto, ±2,2 rad en tram, où il est assis
// de profil) pour pouvoir tirer.
export function seatedUpdate(holder, v, seat, avatar, s) {
  const si = v.model.seats[seat], base = si.ry || 0, driver = v.isDriver ? v.isDriver(seat) : seat === 0;
  const d = Math.atan2(Math.sin(s.aimYaw - (v.seatYaw ? v.seatYaw(seat) : v.yaw) - base), Math.cos(s.aimYaw - (v.seatYaw ? v.seatYaw(seat) : v.yaw) - base)), tw = si.twist ?? 1.3;
  holder.rotation.y = base + (driver ? 0 : Math.max(-tw, Math.min(tw, d)));
  avatar.setWeapon(s.weapon, s.pap, s.atts);
  avatar.update({ dt: s.dt, speed: 0, fwd: 0, pitch: s.pitch, reloading: s.reloading, aiming: s.aiming, fire: s.fire, nvg: s.nvg, seat: driver ? 1 : 2 });
}

// Portrait pour le menu : rendu une fois dans un petit contexte WebGL à part
export function renderPortraits(size = 220) {
  const out = [];
  let r;
  try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return CHARACTERS.map(() => ''); }
  r.setSize(size, size * 1.25, false);
  r.setPixelRatio(1);
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdde8ff, 0x4a3a2a, 1.35));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.2); key.position.set(-2, 3, -3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x88aaff, 1.2); rim.position.set(3, 2, 3); scene.add(rim);
  const cam = new THREE.PerspectiveCamera(31, 1 / 1.25, 0.1, 20);
  for (const ch of CHARACTERS) {
    const hY = ch.duck ? 0.74 : 0.92;
    cam.position.set(-1.15, hY + 0.25, ch.duck ? -3.35 : -3.85);
    cam.lookAt(0, hY, 0);
    const av = new Avatar(ch);
    av.root.rotation.y = -0.18;
    av.setWeapon('rifle');
    av.update({ dt: 0.016, speed: 0, fwd: 0, pitch: 0.05 });
    scene.add(av.root);
    r.setClearColor(0x000000, 0);
    r.render(scene, cam);
    out.push(r.domElement.toDataURL('image/png'));
    scene.remove(av.root);
  }
  r.dispose(); r.forceContextLoss?.();
  return out;
}
