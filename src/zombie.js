import * as THREE from 'three';
import { CONFIG } from './config.js';
import { fx } from './fx.js';
import { terrainY } from './terrain.js';
import { morionGeometry, cuirassGeometry, pauldronGeometry } from './ironArmor.js';
import { reflective } from './envmap.js';
import { skinAssets, skinTextures, zombieMaterial, setCell, zombieGeometries, CELLS, hashId } from './zombieSkin.js';
import { preloadZombieModel, hasZombieModel, instantiateZombieRig } from './zombieModel.js';

export { preloadZombieModel };

// =====================================================================
//  Zombie : modèle articulé (hanches, genoux, épaules, coudes, mâchoire),
//  textures procédurales, apparition par fenêtre ou depuis le sol.
// =====================================================================

const WIN_WARN = 0.9;     // délai : ça cogne contre la fenêtre
const WIN_CLIMB = 1.5;    // durée de l'enjambement
const GND_DELAY = 1.1;    // délai : la terre tremble
const GND_RISE = 2.2;     // durée de la remontée

const ASH = new THREE.Color(0xb9b5ab); // couleur des cendres (l'Aube)
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------ Ressources partagées
// Textures (atlas de chair et de tissus, masque de sang) et géométries : zombieSkin.js (v0.47.0). Ici, seulement les matériaux simples partagés.
let ASSETS = null;
function assets() {
  if (ASSETS) return ASSETS;
  ASSETS = {
    geo: zombieGeometries(),
    eyeMat: new THREE.MeshStandardMaterial({ color: 0xffb81a, emissive: 0xff9900, emissiveIntensity: 2.5, roughness: 0.3 }),
    hitMat: new THREE.MeshBasicMaterial({ visible: false }),
  };
  return ASSETS;
}

// Toutes les textures de zombies (pour les envoyer à la carte graphique pendant le chargement)
export function zombieTextures() { return skinTextures(); }

let nextZombieId = 1;

// --------------------------------------------------------------- Classe
export class Zombie {
  /**
   * spawn : { type:'ground', pos } ou { type:'window', inside, outside, yaw, nx, nz, center, getQuad() }
   * onEvent(name, zombie) : 'knock' | 'glass' | 'rumble' | 'emerge'
   */
  constructor(scene, spawn, health, speed, onEvent, id = null, opts = {}) {
    const A = assets();
    this.id = id != null ? id : (nextZombieId++);
    this.scene = scene;
    this.spawn = spawn;
    this.onEvent = onEvent || (() => {});
    this.maxHealth = this.health = health;
    this.speed = speed;
    this.dead = false;
    this.deathT = 0;
    this.deathStyle = Math.floor(hashId(this.id, 11) * 3) % 3; // la chute est la même chez tous les joueurs
    this.deathSide = hashId(this.id, 12) < 0.5 ? -1 : 1;
    this.attackCd = 0.5;
    this.attackWindup = -1;
    this.hitFlash = 0;
    this.walkT = Math.random() * 10;
    this.stuckT = 0;
    this.sidestepT = 0;
    this.sidestepDir = 1;
    this.groanT = 2 + Math.random() * 6;
    this.yaw = 0;
    this._steer = { x: 0, z: 0 };
    this.vault = null; this.vaultCd = 0; // enjambement d'un obstacle bas (voir _tryVault)
    this.limp = Math.random() < 0.3;
    this.runner = speed > 3.2;
    this.crawler = false;
    this.noProgress = 0; // secondes passées sans réussir à avancer (coincé)
    this.region = 0;     // étage (0 = sol de la ville) ; link : escalier en cours d'emprunt
    this.onTrain = null; // { v, u, w, y, door, st } : dans le train à quai (v0.80.0, train.js), repère de la voiture
    // v0.82.0 (rideZombies.js) : zombies of the train ride. ride : kind ('track', 'side', 'brch', 'gang') ; rideW : { s, w, lane, rail } a
    // trackside zombie placed by its route abscissa s and offset w ; onTrain.st 'run' | 'hang' | 'climb' | 'gang' | 'in' : in the frame of the
    // moving train ; fall : { vx, vy, vz, gy } a corpse thrown off the train (shot off a window, run over)
    this.ride = null; this.rideW = null; this.fall = null;
    this.link = null;

    // Matériaux : un par zombie (le flash de dégâts, le sang et les cendres sont propres à chacun) mais tous sur les MÊMES atlas ; la cellule
    // (visage, peau, haut, pantalon), la teinte et la taille viennent de `id` (hachage) : tous les joueurs voient le même zombie
    const S = skinAssets(), hz = (k) => hashId(this.id, k);
    this.blood = 0.04 + 0.2 * hz(9); // sang d'origine ; chaque touche l'augmente (voir _bleed)
    const tone = Math.floor(hz(1) * 4) % 4; // le visage et la peau partagent la même teinte de base
    this.faceMat = zombieMaterial(S.flesh, CELLS.face[tone], this.blood);
    this.skinMat = zombieMaterial(S.flesh, CELLS.skin[tone], this.blood);
    this.shirtMat = zombieMaterial(S.cloth, CELLS.shirt[Math.floor(hz(3) * 6) % 6], this.blood);
    this.pantsMat = zombieMaterial(S.cloth, CELLS.pants[Math.floor(hz(4) * 4) % 4], this.blood * 0.6);
    const tint = new THREE.Color().setHSL(0.2 + 0.12 * hz(5), 0.04 + 0.1 * hz(6), 0.8 + 0.18 * hz(7));
    this.skinMat.color.copy(tint); this.faceMat.color.copy(tint);
    this.shirtMat.color.setScalar(0.8);
    this.pantsMat.color.setScalar(0.8);
    this.mats = [this.skinMat, this.shirtMat, this.pantsMat, this.faceMat];

    this.meshes = []; // cibles du raycast (hitbox invisibles)
    const bodyMeshes = [];
    const mesh = (geo, mat, parent, x, y, z, shadow = false, visual = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = shadow;
      parent.add(m);
      if (visual) bodyMeshes.push(m);
      return m;
    };

    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    const sc = 0.95 + 0.13 * hz(8);
    this.group.scale.setScalar(sc);

    const G = A.geo;
    // Bassin / hanches
    this.hips = new THREE.Group(); this.hips.position.y = 0.95; this.group.add(this.hips);
    mesh(G.pelvis, this.pantsMat, this.hips, 0, 0, 0, true).scale.set(1.15, 1, 0.75);

    // Colonne : courbée vers l'avant
    this.spine = new THREE.Group(); this.spine.position.y = 0.04; this.hips.add(this.spine);
    mesh(G.torso, this.shirtMat, this.spine, 0, 0.3, 0, true).scale.set(1.05, 1, 0.66);

    // Tête sculptée (orbites, nez, dents, cou : un seul maillage) + mâchoire articulée + yeux dans les orbites
    this.headGroup = new THREE.Group(); this.headGroup.position.set(0, 0.8, 0.05); this.spine.add(this.headGroup);
    mesh(G.head, this.faceMat, this.headGroup, 0, -0.012, 0, true);
    this.jaw = new THREE.Group(); this.jaw.position.set(0, -0.0391, 0.0); this.headGroup.add(this.jaw);
    mesh(G.jaw, this.faceMat, this.jaw, 0, 0, 0);
    this.eyes = [];
    for (const sx of [-1, 1]) this.eyes.push(mesh(G.eye, A.eyeMat, this.headGroup, sx * 0.043, 0.051, 0.088));
    const hitHead = mesh(G.hitHead, A.hitMat, this.headGroup, 0, 0.04, 0.02, false, false);
    hitHead.userData = { zombie: this, head: true };
    this.meshes.push(hitHead);

    // Bras : épaule -> coude -> main à griffes
    this.arms = [];
    for (const sx of [-1, 1]) {
      const shoulder = new THREE.Group(); shoulder.position.set(sx * 0.25, 0.52, 0); this.spine.add(shoulder);
      mesh(G.upperArm, this.shirtMat, shoulder, 0, -0.16, 0, true);
      const elbow = new THREE.Group(); elbow.position.y = -0.32; shoulder.add(elbow);
      mesh(G.foreHand, this.skinMat, elbow, 0, 0, 0);
      this.arms.push({ shoulder, elbow, side: sx });
    }

    // Jambes : hanche -> genou -> (tibia + chaussure : un maillage)
    this.legs = [];
    for (const sx of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(sx * 0.1, -0.02, 0); this.hips.add(hip);
      mesh(G.thigh, this.pantsMat, hip, 0, -0.22, 0, true);
      const knee = new THREE.Group(); knee.position.y = -0.45; hip.add(knee);
      mesh(G.shinFoot, this.pantsMat, knee, 0, 0, 0);
      this.legs.push({ hip, knee, side: sx });
    }

    // Hitbox du corps (repli procédural / variantes spéciales : bornée sous le cou pour ne pas masquer la tête)
    const hitBody = mesh(G.hitBody, A.hitMat, this.group, 0, 0.73, 0, false, false);
    hitBody.userData = { zombie: this, head: false };
    this.meshes.push(hitBody);
    this.hitBody = hitBody;
    this.hitHead = hitHead;

    // Modèle 3D externe (.glb) si préchargé : remplace les maillages procéduraux et verrouille les hitboxes sur les os réels
    if (hasZombieModel() && !opts.kind) {
      const rig = instantiateZombieRig();
      if (rig && (!opts.crawler || rig.hasBones)) {
        this._glbRig = rig;
        this.group.add(rig.root);
        for (const m of bodyMeshes) m.visible = false;
        if (rig.mats.length) {
          for (const pm of this.mats) pm.dispose();
          this.mats = rig.mats;
        }
        if (rig.bones.head && rig.bones.spine) {
          const invS = 1 / (rig.scale || 1);
          hitHead.parent?.remove(hitHead);
          hitBody.parent?.remove(hitBody);
          const rigHead = mesh(G.hitHead, A.hitMat, rig.bones.head.bone, 0, 0.12 * invS, 0.015 * invS, false, false);
          rigHead.scale.setScalar(0.92 * invS); // ~0.165 m radius matching skull
          rigHead.userData = { zombie: this, head: true };
          const rigTorso = mesh(G.hitTorso, A.hitMat, rig.bones.spine.bone, 0, 0.25 * invS, 0, false, false);
          rigTorso.scale.setScalar(invS);
          rigTorso.userData = { zombie: this, head: false };
          const rigLegs = mesh(G.hitLegs, A.hitMat, this.group, 0, 0.43, 0, false, false);
          rigLegs.userData = { zombie: this, head: false };
          this.hitHead = rigHead;
          this.hitBody = rigTorso;
          this.hitLegs = rigLegs;
          this.meshes = [rigHead, rigTorso, rigLegs];
        }
        // Variantes visuelles déterministes (synchronisées via hashId(id) sans coût réseau ni nouveau shader)
        this._applyGlbVariant(hz, A);
      } else if (rig) {
        rig.dispose();
      }
    }

    // ---- Apparition ----
    this.scene = scene;
    scene.add(this.group);
    this.startSpawn(spawn);
    if (opts.crawler) this.makeCrawler();
    if (opts.boss) this.makeBoss(opts.bossDamage || 45);
    if (opts.kind) this.makeKind(opts.kind);
  }

  _applyGlbVariant(hz, A) {
    const roll = hz(14);
    const invS = 1 / (this._glbRig?.scale || 1);
    const mats = this._glbRig?.mats || [];
    if (this.runner || roll < 0.20) {
      this.variant = 'sprinter';
      this.group.scale.set(0.93 * (0.96 + 0.06 * hz(8)), 1.02 + 0.05 * hz(8), 0.93 * (0.96 + 0.06 * hz(8)));
      for (const m of mats) {
        m.color.setRGB(1.06, 0.86, 0.82);
        if (m.emissive) { m.emissive.setHex(0x280604); m.emissiveIntensity = 0.28; }
      }
      this.glow = 0x280604;
    } else if (roll < 0.36) {
      this.variant = 'brute';
      const s = 1.07 + 0.06 * hz(8);
      this.group.scale.set(s * 1.08, s, s * 1.08);
      for (const m of mats) m.color.setRGB(0.68, 0.72, 0.82);
      // Casque anti-émeute partagé (géométrie/matériau mis en cache : 0 nouveau shader)
      if (this._glbRig.bones.head) {
        if (!A.riotHelmetGeo) {
          A.riotHelmetGeo = new THREE.SphereGeometry(0.112, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.52);
          A.riotHelmetMat = new THREE.MeshStandardMaterial({ color: 0x20262e, roughness: 0.42, metalness: 0.65 });
        }
        const helm = new THREE.Mesh(A.riotHelmetGeo, A.riotHelmetMat);
        helm.position.set(0, 0.13 * invS, -0.008 * invS);
        helm.scale.set(0.95 * invS, 0.88 * invS, 1.02 * invS);
        helm.castShadow = false;
        this._glbRig.bones.head.bone.add(helm);
      }
    } else if (roll < 0.48) {
      this.variant = 'hazmat';
      this.group.scale.setScalar(0.98 + 0.07 * hz(8));
      for (const m of mats) {
        m.color.setRGB(0.95, 1.08, 0.56);
        if (m.emissive) { m.emissive.setHex(0x1f2b04); m.emissiveIntensity = 0.25; }
      }
      this.glow = 0x1f2b04;
    } else {
      this.variant = 'civil';
      const palette = [
        [0.95, 0.98, 0.90], // blafard verdâtre
        [0.82, 0.88, 0.96], // cendré froid
        [0.96, 0.88, 0.78], // ocre terreux
        [0.84, 0.76, 0.76], // sombre ensanglanté
      ];
      const [r, g, b] = palette[Math.floor(hz(15) * palette.length) % palette.length];
      for (const m of mats) m.color.setRGB(r, g, b);
    }
  }

  // Initialise ou réinitialise l'apparition du zombie (à la création ou lors d'une relocalisation)
  startSpawn(spawn) {
    if (this.mound) {
      this.scene.remove(this.mound);
      if (this.mound.geometry) this.mound.geometry.dispose();
      if (this.mound.material) this.mound.material.dispose();
      this.mound = null;
    }
    this.spawn = spawn;
    this.spawnElapsed = 0;
    this.pos = this.group.position;
    if (spawn.type === 'window') {
      this.spawnType = 'window';
      this.total = WIN_WARN + WIN_CLIMB;
      this.pos.copy(spawn.inside);
      this.yaw = spawn.yaw;
      this.group.visible = false;
      this.quad = spawn.getQuad ? spawn.getQuad() : null;
      this._knocks = 0;
      this._broke = false;
    } else {
      this.spawnType = 'ground';
      this.total = GND_DELAY + GND_RISE;
      this.pos.copy(spawn.pos);
      const baseY = (spawn.pos.y || 0) + terrainY(spawn.pos.x, spawn.pos.z);
      this.pos.y = baseY - 2;
      this.yaw = Math.random() * Math.PI * 2;
      this.group.visible = false;
      this.mound = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x3a2e23, roughness: 1 })
      );
      this.mound.position.set(spawn.pos.x, baseY, spawn.pos.z);
      this.mound.scale.set(0.2, 0.05, 0.2);
      this.mound.receiveShadow = true;
      this.scene.add(this.mound);
      this.moundT = 0;
      this._rumbled = false;
      this._emerged = false;
    }
    this.spawnT = this.total;
    this.group.rotation.set(0, this.yaw, 0);
    this.stuckT = 0;
    this.sidestepT = 0;
    this.noProgress = 0;
    this.farT = 0;
    const px = spawn.pos ? spawn.pos.x : spawn.inside.x;
    const pz = spawn.pos ? spawn.pos.z : spawn.inside.z;
    this.anchorPos = { x: px, z: pz, t: 0 };
  }

  // Le Bourreau : géant, yeux rouges, frappe fort (fin de partie)
  makeBoss(damage) {
    this.boss = true;
    this.attackDamage = damage;
    this.group.scale.setScalar(1.75);
    this.runner = false; this.limp = false;
    const A = assets();
    const red = A.bossEye || (A.bossEye = new THREE.MeshStandardMaterial({ color: 0xff1808, emissive: 0xff1000, emissiveIntensity: 2.8, roughness: 0.3 }));
    for (const e of this.eyes) { e.material = red; e.scale.setScalar(1.6); }
    for (const m of this.mats) m.color.multiplyScalar(0.55);
  }

  // Variantes de la fin de partie : 'armored' (croisé en armure : encaisse, plus lent), 'bloat' (pestiféré gonflé de gaz : explose à sa mort) et
  // 'gargoyle' (Acte V : coureur de pierre qui surgit d'un parapet)
  makeKind(kind) {
    this.kind = kind;
    const A = assets();
    const metal = A.metalMat || (A.metalMat = reflective(new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.4, metalness: 0.85, emissive: 0x0c0e10 }), 1.2)); // reflets d'ambiance (envmap.js)
    if (kind === 'armored') {
      this.armor = 0.5; this.speed *= 0.8; this.runner = false;
      this.group.scale.multiplyScalar(1.12);
      for (const m of this.mats) m.color.multiplyScalar(0.7);
      // chevalier de fer : morion à crête, cuirasse à tassettes et épaulières (ironArmor.js, celles de la statue de l'Homme de Fer)
      const k = A.knight || (A.knight = { morion: morionGeometry(), cuirass: cuirassGeometry(), pauldrons: [pauldronGeometry(-1), pauldronGeometry(1)] });
      const morion = new THREE.Mesh(k.morion, metal);
      morion.position.set(0, 0.03, 0.0); morion.scale.setScalar(0.88); this.headGroup.add(morion);
      const cuirass = new THREE.Mesh(k.cuirass, metal);
      cuirass.position.set(0, 0.1, 0.0); cuirass.scale.set(0.64, 0.92, 0.5); this.spine.add(cuirass);
      this.arms.forEach((a, i) => { const pad = new THREE.Mesh(k.pauldrons[i], metal); pad.scale.setScalar(0.72); a.shoulder.add(pad); });
    } else if (kind === 'gargoyle') {
      // gargouille de pierre (Acte V) : coureur gris fissuré, cornes et ailes de chauve-souris repliées ; elle surgit d'un parapet
      this.armor = 0.8; this.runner = true; this.limp = false;
      setCell(this.skinMat, CELLS.stoneSkin); setCell(this.faceMat, CELLS.stoneFace); setCell(this.shirtMat, CELLS.stoneCloth); setCell(this.pantsMat, CELLS.stoneCloth);
      for (const m of this.mats) { m.color.setRGB(0.5, 0.52, 0.55); m.bumpScale = 1.3; m.roughness = 1; m.userData.uBlood.value = 0; }
      this.group.scale.multiplyScalar(1.1);
      const eye = A.gargEye || (A.gargEye = new THREE.MeshStandardMaterial({ color: 0xff7014, emissive: 0xff5500, emissiveIntensity: 2.6, roughness: 0.3 }));
      for (const e of this.eyes) { e.material = eye; e.scale.setScalar(1.5); }
      const hornGeo = A.hornGeo || (A.hornGeo = new THREE.ConeGeometry(0.03, 0.17, 6));
      for (const sx of [-1, 1]) { const h = new THREE.Mesh(hornGeo, this.faceMat); h.position.set(sx * 0.07, 0.17, 0.0); h.rotation.set(-0.35, 0, -sx * 0.45); this.headGroup.add(h); }
      if (!A.wingGeo) { // aile de chauve-souris : contour festonné dans le plan, doublement visible
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.2, 0.55); sh.lineTo(0.55, 0.78); sh.lineTo(0.45, 0.42); sh.lineTo(0.78, 0.5); sh.lineTo(0.62, 0.2); sh.lineTo(0.84, 0.18); sh.lineTo(0.5, -0.1); sh.lineTo(0.1, -0.18); sh.closePath();
        A.wingGeo = new THREE.ShapeGeometry(sh);
        const wu = A.wingGeo.attributes.uv, wp = A.wingGeo.attributes.position; for (let i = 0; i < wu.count; i++) wu.setXY(i, 0.1 + wp.getX(i) / 1.1, 0.1 + (wp.getY(i) + 0.2) / 1.1); // UV dans la cellule de pierre
        A.wingMat = zombieMaterial(skinAssets().cloth, CELLS.stoneCloth); A.wingMat.color.setRGB(0.42, 0.44, 0.46); A.wingMat.roughness = 1; A.wingMat.side = THREE.DoubleSide;
      }
      this.wings = [];
      for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(A.wingGeo, A.wingMat); w.scale.set(sx, 1, 1);
        const pivot = new THREE.Group(); pivot.position.set(sx * 0.08, 0.5, -0.14); pivot.rotation.set(0.1, sx * 0.9, 0); pivot.add(w); w.position.set(0, 0, 0); this.spine.add(pivot);
        this.wings.push(pivot);
      }
      this.appear = this._appearT = CONFIG.summit.gargoyles.appear; this._sc0 = this.group.scale.x; this.group.scale.setScalar(this._sc0 * 0.15);
    } else if (kind === 'bloat') {
      this.explodes = true; this.speed *= 0.7; this.runner = false;
      const sc = this.group.scale.x;
      this.group.scale.set(sc * 1.35, sc, sc * 1.35);
      setCell(this.skinMat, CELLS.plagueSkin); setCell(this.faceMat, CELLS.plagueFace); setCell(this.shirtMat, CELLS.burlap);
      this.skinMat.color.setRGB(0.78, 0.95, 0.5); this.faceMat.color.copy(this.skinMat.color);
      this.shirtMat.color.setRGB(0.7, 0.75, 0.5);
      this.glow = 0x1a2800;
    }
  }

  // Zombie rampant : jambes arrachées, se traîne au sol sur les bras, plus lent
  makeCrawler() {
    if (this.crawler) return;
    this.crawler = true;
    for (const l of this.legs) l.hip.visible = false;
    this._glbRig?.setCrawler(true);
    this.speed *= 0.45;
    this.runner = false;
    this.limp = false;
    if (this.hitLegs) {
      this.hitLegs.visible = false;
      this.meshes = this.meshes.filter((m) => m !== this.hitLegs);
    }
    if (!this._glbRig) {
      // hitbox couchée (modèle procédural)
      this.hitBody.position.set(0, 0.3, 0.35);
      this.hitBody.scale.set(1.0, 0.42, 1.5);
    }
  }

  _poseCrawl(walk, attacking) {
    const s = Math.sin(walk);
    this.hips.position.y = 0.2 + Math.abs(s) * 0.04;
    this.spine.rotation.x = 1.42 + s * 0.04;
    this.spine.rotation.z = s * 0.1;
    this.headGroup.rotation.x = attacking ? -0.9 : -1.15;
    this.headGroup.rotation.z = Math.sin(walk * 0.8) * 0.15;
    this.headGroup.rotation.y = 0;
    this.jaw.rotation.x = 0.25 + (Math.sin(walk * 1.3) * 0.5 + 0.5) * 0.3;
    this.arms.forEach((a, i) => {
      const ph = i === 0 ? 0 : Math.PI;
      const pull = Math.sin(walk + ph);
      a.shoulder.rotation.x = (attacking ? -2.5 : -2.15) + pull * 0.55;
      a.shoulder.rotation.z = a.side * 0.25;
      a.elbow.rotation.x = -0.25 - Math.max(0, -pull) * 0.7;
    });
  }

  // L'Aube (Acte V) : le zombie tombe en cendres (pâlit, s'affaisse et s'envole en poussière grise) ; il compte comme mort, sans tache de sang
  becomeAsh() {
    if (this.dead) return;
    this.damage(1e9, false);
    this.ashT = 0; this._decal = true;
    if (this.mound) { this.scene.remove(this.mound); this.mound = null; }
    this.group.visible = true; this.group.rotation.x = 0; this.group.rotation.z = 0;
    this._ashY = this.group.scale.y;
    this._ashCol = this.mats.map((m) => m.color.clone());
    fx.emit(this.pos.x, this.pos.y + 1.1, this.pos.z, { count: 7, color: [0xcfcac0, 0x9a968c, 0xe6e2d6], speed: 1.1, up: 1.8, size: 0.13, life: 1.3, grav: -0.6, spread: 0.55, glow: true });
  }
  _ashStep(dt) {
    this.ashT += dt; this.deathT += dt;
    const D = CONFIG.summit.dawn.ash, k = Math.min(1, this.ashT / D);
    this.mats.forEach((m, i) => { m.color.copy(this._ashCol[i]).lerp(ASH, Math.min(1, k * 1.6)); m.emissive.setRGB(0.16 * k, 0.16 * k, 0.15 * k); });
    this.group.scale.y = this._ashY * (1 - 0.94 * k * k);
    if (this.ashT < D && Math.random() < dt * 22) fx.emit(this.pos.x, this.pos.y + 1.6 * (1 - k), this.pos.z, { count: 2, color: [0xcfcac0, 0x9a968c, 0xe6e2d6], speed: 0.8, up: 1.5, size: 0.1, life: 1.1, grav: -0.5, spread: 0.45, glow: true });
    if (this.ashT > D + 0.1) this.group.visible = false;
  }

  // Peut-on lui tirer dessus ? (visible et pas encore sorti = déjà touchable à moitié)
  get targetable() {
    if (this.dead) return false;
    if (this.spawnT <= 0) return true;
    const e = this.spawnElapsed;
    return this.spawnType === 'window' ? e > WIN_WARN + WIN_CLIMB * 0.85 : e > GND_DELAY + GND_RISE * 0.7;
  }

  // Saute l'animation d'apparition (zombie déjà sorti)
  skipSpawn() {
    this.spawnElapsed = this.total;
    this.spawnT = 0;
    this.group.visible = true;
    this.group.rotation.set(0, this.yaw, 0);
    this.pos.y = terrainY(this.pos.x, this.pos.z);
    if (this.spawnType === 'window') {
      this.pos.copy(this.spawn.outside);
      if (this.quad && this.quad.userData && this.quad.userData.broke) this.quad.userData.broke();
    } else {
      this.pos.copy(this.spawn.pos);
    }
    this._broke = this._emerged = this._rumbled = true;
  }

  // Retourne true si le zombie meurt.
  // Veuve noire : vitesse x (1 - frac) pendant `time` s (le plus fort ralentissement l'emporte)
  slow(frac, time) {
    const k = 1 - frac;
    if (this.slowT > 0 && this.slowK < k) { this.slowT = Math.max(this.slowT, time); return; }
    this.slowK = k; this.slowT = Math.max(this.slowT || 0, time);
  }

  damage(amount, isHead = false) {
    if (this.dead) return false;
    this.health -= amount * (this.armor || 1);
    this.hitFlash = 0.1;
    this._bleed(isHead);
    if (this.health <= 0) {
      this.dead = true;
      this.deathT = 0;
      this._decal = false;
      if (isHead) {
        this.headGroup.visible = false; // tête explosée
        this._glbRig?.setHeadVisible(false);
        fx.blood(this.pos.x, this.pos.y + 1.55, this.pos.z, true);
      } else {
        for (const e of this.eyes) e.visible = false;
      }
      return true;
    }
    return false;
  }

  // Le sang gagne du terrain à chaque touche (seuil du masque de sang des matériaux) : tête -> visage, corps -> haut et peau
  _bleed(isHead) {
    if (this.kind === 'gargoyle') return;
    const add = (m, v) => { const u = m.userData?.uBlood; if (u) u.value = Math.min(1, u.value + v); };
    if (isHead) { add(this.faceMat, 0.16); add(this.skinMat, 0.03); } else { add(this.shirtMat, 0.09); add(this.skinMat, 0.05); add(this.pantsMat, 0.03); add(this.faceMat, 0.02); }
  }

  // ------------------------------------------------------------- Pose
  // walk : phase de marche ; arms : 0 = ballants, 1 = tendus ; lean : inclinaison du buste
  _pose(walk, amp, reach, lean, headNod) {
    const s = Math.sin(walk), c = Math.cos(walk);
    this.legs.forEach((l, i) => {
      const ph = i === 0 ? 1 : -1;
      let a = amp;
      let drag = 0;
      if (this.limp && i === 0) { a *= 0.45; drag = 0.25; }
      l.hip.rotation.x = -s * ph * 0.55 * a + drag * 0.5;
      const fwd = Math.max(0, c * ph);
      l.knee.rotation.x = 0.1 + fwd * 0.85 * a + drag;
    });
    this.arms.forEach((a, i) => {
      const ph = i === 0 ? 1 : -1;
      const sway = Math.sin(walk * 0.5 + i * 1.7) * 0.12;
      a.shoulder.rotation.x = -0.25 - reach * 1.25 + sway;
      a.shoulder.rotation.z = a.side * (0.12 - reach * 0.06);
      a.elbow.rotation.x = -0.35 - reach * 0.55 + Math.sin(walk * 0.7 + ph) * 0.08;
    });
    this.spine.rotation.x = lean + Math.sin(walk * 2) * 0.03;
    this.spine.rotation.z = Math.sin(walk) * (this.limp ? 0.12 : 0.05);
    this.hips.position.y = 0.95 - Math.abs(Math.sin(walk)) * 0.025 * amp - (this.limp ? 0.04 : 0);
    this.headGroup.rotation.x = headNod;
    this.headGroup.rotation.z = Math.sin(walk * 0.8) * 0.16;
    this.headGroup.rotation.y = Math.cos(walk * 0.4) * 0.14;
    this.jaw.rotation.x = 0.22 + (Math.sin(walk * 1.3) * 0.5 + 0.5) * 0.28;
    if (this.wings) { const f = Math.sin(walk * 1.5) * 0.16; this.wings[0].rotation.y = -0.9 - f; this.wings[1].rotation.y = 0.9 + f; } // gargouille : les ailes battent
  }

  // ---------------------------------------------------------- Apparition
  _spawnUpdate(dt) {
    this.spawnElapsed += dt;
    const e = this.spawnElapsed;
    this.spawnT = Math.max(0, this.total - e);
    const sp = this.spawn;

    if (this.spawnType === 'window') {
      if (e < WIN_WARN) {
        this.group.visible = false;
        this.quad.userData.warn(e);
        if (e >= this._knocks * 0.3) { this._knocks++; this.onEvent('knock', this); }
        return;
      }
      if (!this._broke) {
        this._broke = true;
        this.group.visible = true;
        this.quad.userData.broke();
        fx.glass(sp.center.x, sp.center.y, sp.center.z, sp.nx, sp.nz);
        this.onEvent('glass', this);
      }
      const t = Math.min(1, (e - WIN_WARN) / WIN_CLIMB);
      const ease = t * t * (3 - 2 * t);
      this.pos.x = sp.inside.x + (sp.outside.x - sp.inside.x) * ease;
      this.pos.z = sp.inside.z + (sp.outside.z - sp.inside.z) * ease;
      this.pos.y = terrainY(this.pos.x, this.pos.z) + 0.7 * Math.exp(-(((t - 0.45) / 0.24) ** 2));
      this.yaw = sp.yaw;
      this.group.rotation.set(0.5 * Math.sin(Math.PI * t), this.yaw, 0);
      this.walkT += dt * 2.2;
      this._pose(this.walkT, 0.5, 1, 0.35, 0.2);
      if (this.spawnT <= 0) { this.pos.copy(sp.outside); this.pos.y = terrainY(this.pos.x, this.pos.z); this.group.rotation.x = 0; }
      return;
    }

    // ---- sol ----
    const m = this.mound;
    const baseY = (sp.pos.y || 0) + terrainY(sp.pos.x, sp.pos.z);
    if (e < GND_DELAY) {
      this.group.visible = false;
      const k = e / GND_DELAY;
      m.scale.set(0.3 + k * 0.8, 0.05 + k * 0.32, 0.3 + k * 0.8);
      m.position.x = sp.pos.x + Math.sin(e * 55) * 0.03 * k;
      if (!this._rumbled) { this._rumbled = true; this.onEvent('rumble', this); }
      if (Math.random() < dt * 14) fx.dirt(sp.pos.x, baseY + 0.25, sp.pos.z, 3);
      return;
    }
    if (!this._emerged) {
      this._emerged = true;
      this.group.visible = true;
      fx.dirt(sp.pos.x, baseY + 0.3, sp.pos.z, 26);
      this.onEvent('emerge', this);
    }
    const t = Math.min(1, (e - GND_DELAY) / GND_RISE);
    const ease = 1 - Math.pow(1 - t, 2.2);
    this.pos.x = sp.pos.x; this.pos.z = sp.pos.z;
    this.pos.y = baseY - 1.95 + 1.95 * ease;
    this.group.rotation.set(0.35 * (1 - t), this.yaw, 0);
    if (t < 0.9 && Math.random() < dt * 10) fx.dirt(sp.pos.x, baseY + 0.1, sp.pos.z, 2);
    m.scale.set(1.1 + t * 0.2, 0.37 * (1 - t * 0.6), 1.1 + t * 0.2);
    this.walkT += dt * 1.6;
    // les bras sortent en premier, tendus vers le haut puis vers l'avant
    if (this.crawler) this._poseCrawl(this.walkT, false);
    else this._pose(this.walkT, 0.15, 1.7 - t * 0.7, 0.2 + 0.25 * (1 - t), 0.3 - t * 0.1);
    if (this.spawnT <= 0) { this.pos.y = baseY; this.group.rotation.x = 0; }
  }

  _updateMound(dt) {
    if (!this.mound) return;
    if (this.spawnT > 0) return;
    this.moundT += dt;
    const k = Math.max(0, 1 - this.moundT / 6);
    this.mound.scale.y = 0.15 * k + 0.001;
    if (k <= 0) { this.scene.remove(this.mound); this.mound.geometry.dispose(); this.mound.material.dispose(); this.mound = null; }
  }

  // ----------------------------------------------------------- Update
  update(dt, player, others, world) {
    this._updateCore(dt, player, others, world);
    this._glbRig?.sync(this, dt);
  }

  _updateCore(dt, player, others, world) {
    if (this.slowT > 0) this.slowT -= dt; // Veuve noire : toile qui ralentit
    this._updateMound(dt);

    // ----- Mort : chute + tâche de sang -----
    if (this.dead) {
      if (this.ashT != null) { this._ashStep(dt); return; } // l'Aube : il part en cendres
      this.deathT += dt;
      if (this.onTrain) world.rideCorpse?.(this, dt); // corpse in the moving train : stays in its frame ; outside it : thrown off (v0.82.0)
      if (this.fall) this._fallStep(dt);
      const p = Math.min(1, this.deathT / 0.6);
      const f = 1 - Math.pow(1 - p, 2);
      const g = this.group;
      if (this.deathStyle === 0) g.rotation.x = -f * (Math.PI / 2);
      else if (this.deathStyle === 1) g.rotation.x = f * (Math.PI / 2);
      else g.rotation.z = this.deathSide * f * (Math.PI / 2);
      // membres qui s'affalent
      this.arms.forEach((a) => { a.shoulder.rotation.x *= 1 - dt * 3; a.shoulder.rotation.z += (a.side * 1.1 - a.shoulder.rotation.z) * dt * 4; a.elbow.rotation.x *= 1 - dt * 3; });
      this.legs.forEach((l, i) => { l.hip.rotation.z += ((i ? 1 : -1) * 0.25 - l.hip.rotation.z) * dt * 4; l.hip.rotation.x *= 1 - dt * 3; l.knee.rotation.x *= 1 - dt * 3; });
      if (!this._decal && this.deathT > 0.4) { this._decal = true; fx.decal(this.pos.x, this.pos.z, 1.7); }
      if (this.deathT > 2.5 && !this.onTrain) this.pos.y -= dt * 0.8; // (in the train : rideCorpse sinks it)
      return;
    }

    // ----- Gargouille : elle gonfle sur son parapet avant de bondir -----
    if (this.appear > 0) {
      this.appear -= dt;
      const k = Math.max(0, Math.min(1, 1 - this.appear / this._appearT)), e = k * k * (3 - 2 * k);
      this.group.scale.setScalar(this._sc0 * (0.15 + 0.85 * e));
      if (!this.net && this.appear > 0) { this.attacking = false; this.walkT += dt * 1.2; this._pose(this.walkT, 0.15, 1.2, 0.5, 0.2); return; } // il se dresse sur son parapet avant de bondir
    }

    // ----- Flash rouge quand touché -----
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    const flash = this.hitFlash > 0 ? 0x660000 : this.glow || 0x000000;
    for (const m of this.mats) m.emissive.setHex(flash);

    // ----- Apparition en cours -----
    if (this.spawnT > 0) { this._spawnUpdate(dt); return; }

    // ----- Pantin réseau (client) : on suit l'état de l'hôte, sans IA -----
    if (this.net) {
      const n = this.net, k = Math.min(1, dt * 10);
      if (n.tu != null && world.rideNetStep) { world.rideNetStep(this, n, dt); return; } // in the frame of the train (v0.82.0) : local (u, w, y)
      if (this.onTrain) { this.onTrain = null; this.group.rotation.x = 0; } // (it got off)
      const bx = this.pos.x, bz = this.pos.z;
      // plus loin que drawRange (m) du joueur local : ni dessiné ni animé (il suit seulement l'hôte) ; le Bourreau garde sa propre visibilité
      if (!this.isBoss && Array.isArray(player) && player[0]) {
        const far = Math.hypot(n.x - player[0].pos.x, n.z - player[0].pos.z) > CONFIG.zombie.drawRange;
        if (far !== !this.group.visible) this.group.visible = !far;
        if (far) { this.pos.x = n.x; this.pos.z = n.z; this.pos.y = n.y || 0; return; }
      }
      this.pos.x += (n.x - this.pos.x) * k;
      this.pos.z += (n.z - this.pos.z) * k;
      this.pos.y += ((n.y || 0) - this.pos.y) * k;
      let d = n.yaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * k;
      this.group.rotation.set(0, this.yaw, 0);
      if (Math.hypot(n.x - this.pos.x, n.z - this.pos.z) > 8) { this.pos.x = n.x; this.pos.z = n.z; this.pos.y = n.y || 0; } // téléporté par l'hôte
      const moving = Math.hypot(this.pos.x - bx, this.pos.z - bz) > this.speed * dt * 0.3;
      this.walkT += dt * (moving ? this.speed * (this.runner ? 2.6 : 3.2) : 1.2);
      const lean = this.runner ? 0.5 : 0.28;
      const att = n.atk;
      if (this.crawler) { this._poseCrawl(this.walkT, att); return; }
      this._pose(this.walkT, moving ? (this.runner ? 1.25 : 1) : 0.15, att ? 1.5 : 0.85, att ? lean + 0.3 : lean, att ? 0.4 : 0.18);
      return;
    }

    const Z = CONFIG.zombie;
    if (this.rideW && world.rideWalkStep) { // trackside zombie of the train ride (v0.82.0) : placed along the route, walks to the track
      const mv = world.rideWalkStep(this, dt);
      this.attacking = false; this.walkT += dt * (mv ? this.speed * 3.2 : 1.2);
      this._pose(this.walkT, mv ? 1 : 0.15, this.rideW.rail ? 1.25 : 0.85, 0.28, this.rideW.rail ? -0.1 : 0.18);
      return;
    }
    const lv = world.levels, hasLv = !!lv && lv.links.length > 0;
    if (!this.link && !this.onTrain) this.pos.y = (this.region && lv ? lv.regions[this.region].y : 0) + terrainY(this.pos.x, this.pos.z); // le zombie reste à la hauteur de son étage (dans le train : son plancher)
    const zr = this.link ? (this.link.dir > 0 ? this.link.link.b : this.link.link.a) : this.region;

    let target = player;
    if (Array.isArray(player)) {
      let bestCost = Infinity;
      target = null;
      // seulement les joueurs debout, et atteignables (par les escaliers) : on ignore les joueurs à terre ou morts
      for (const pl of player) {
        if (!pl || pl.dead || pl.downed || pl.xfSafe) continue; // (xfSafe : riding the transfer tram, v0.83.0)
        let cost = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
        if (hasLv) {
          const pr = pl.tregion || 0;
          if (pr !== zr) { const hd = lv.hopDistance(zr, pr); if (hd === Infinity) continue; cost += hd + 12; }
        }
        if (cost < bestCost) { bestCost = cost; target = pl; }
      }
    }
    if (this.onTrain && this._trainStep(dt, target, world)) return; // dans le train (v0.80.0 à quai ; v0.82.0 en marche : il reste dans son repère)
    if (!target) { // personne à poursuivre : il titube sur place
      this.walkT += dt * 1.2;
      this.attacking = false;
      if (this.crawler) this._poseCrawl(this.walkT, false);
      else this._pose(this.walkT, 0.15, 0.85, this.runner ? 0.5 : 0.28, 0.18);
      return;
    }
    if (this.link) { this._onLink(dt, target, world); return; }
    if (this.vault) { this._vaultStep(dt); return; }
    this.vaultCd -= dt;
    // ----- Boarded window of a key building (barricades.js): stop and tear the planks off, one by one -----
    if (world.barApi?.tear(this, dt)) { this._tearStep(dt); return; }

    // ----- Objectif : le joueur (même étage), ou le pied de l'escalier qui mène vers lui -----
    let gx = target.pos.x, gz = target.pos.z, chase = true;
    const tr = hasLv ? target.tregion || 0 : 0;
    if (hasLv && this.region !== tr) {
      const hop = lv.nextHop(this.region, tr);
      if (!hop) { this.walkT += dt * 1.2; this._pose(this.walkT, 0.15, 0.85, 0.28, 0.18); return; }
      const L = hop.link, e = hop.dir > 0 ? L.path[0] : L.path[L.path.length - 1];
      gx = e[0]; gz = e[2]; chase = false;
      if (Math.hypot(gx - this.pos.x, gz - this.pos.z) < 1.3) { this.link = { link: L, dir: hop.dir, s: hop.dir > 0 ? 0 : L.length }; return; }
    }
    // gong du tram (v0.39.0) : à moins de `range` m du gong, un zombie qui n'est pas déjà sur un joueur va vers le tram (sa cible du champ de flux)
    const lure = world.lure;
    if (lure && lure.t > 0 && !this.region && !this.link && Math.hypot(lure.x - this.pos.x, lure.z - this.pos.z) < (lure.range || 50) && Math.hypot(gx - this.pos.x, gz - this.pos.z) > 5) { gx = lure.x; gz = lure.z; chase = false; }
    // cible dans une rame aux portes ouvertes (v0.40.0) : le zombie va d'abord devant la porte ouverte la plus proche (il ne peut ni entrer ni traverser la caisse)
    if (chase && !this.region && !this.link) { const tg = world.tramGoal?.(target, this); if (tg) { gx = tg.x; gz = tg.z; chase = false; } }
    // cible debout dans le train à quai (v0.80.0) : le zombie de la gare va à la porte ouverte la plus proche, puis monte (train.js)
    if (chase && this.region && !this.link && world.trainGoal) { const tg = world.trainGoal(target, this); if (tg) { gx = tg.x; gz = tg.z; chase = false; } }
    const dx = gx - this.pos.x;
    const dz = gz - this.pos.z;
    const dist = Math.hypot(dx, dz);

    // ----- Direction : tout droit si l'objectif est visible, sinon via le flow field de l'étage -----
    const nav = this.region && lv ? lv.regions[this.region].nav : world.nav;
    let dirx = dx / (dist || 1), dirz = dz / (dist || 1);
    let visible = true;
    if (nav) {
      visible = dist < 1.5 || nav.los(this.pos.x, this.pos.z, gx, gz);
      if (!visible) {
        const s = nav.steer(this.pos.x, this.pos.z, this._steer);
        if (s) {
          dirx = s.x; dirz = s.z;
        } else {
          const esc = nav.findEscapeSteer?.(this.pos.x, this.pos.z, this._steer);
          if (esc) { dirx = esc.x; dirz = esc.z; }
        }
      }
    }

    // ----- Orientation (lissée) -----
    const targetYaw = Math.atan2(dirx, dirz);
    let diff = targetYaw - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.yaw += diff * Math.min(1, dt * 8);
    this.group.rotation.set(0, this.yaw, 0);

    // ----- Déplacement -----
    this.attackCd -= dt;
    const inRange = chase && dist < Z.attackRange && visible && Math.abs(target.pos.y - this.pos.y) < 2.4;
    let moving = false;
    if (!inRange && this.attackWindup < 0) {
      moving = true;
      if (this.sidestepT > 0) {
        this.sidestepT -= dt;
        const a = this.sidestepDir * 1.2;
        const c = Math.cos(a), s = Math.sin(a);
        [dirx, dirz] = [dirx * c - dirz * s, dirx * s + dirz * c];
      }
      const bx = this.pos.x, bz = this.pos.z;
      const sp = (this.limp ? this.speed * 0.8 : this.speed) * (this.slowT > 0 ? this.slowK : 1);
      if (!visible && this.vaultCd <= 0 && !this.crawler && !this.region && this._tryVault(dirx, dirz, world, nav)) return; // le champ de flux traverse un obstacle bas : on l'enjambe
      this.pos.x += dirx * sp * dt;
      this.pos.z += dirz * sp * dt;

      for (const o of others) {
        if (o === this || o.dead || o.spawnT > 0) continue;
        const ox = this.pos.x - o.pos.x, oz = this.pos.z - o.pos.z;
        const d = Math.hypot(ox, oz);
        if (d > 0 && d < 0.8 && o.region === this.region && !o.link && !o.onTrain) {
          const push = (0.8 - d) * 0.5;
          this.pos.x += (ox / d) * push;
          this.pos.z += (oz / d) * push;
        }
      }
      const colOut = this._colOut || (this._colOut = { push: 0, kind: null, nx: 0, nz: 0 });
      colOut.push = 0;
      world.collide(this.pos, Z.radius, colOut);
      if (colOut.push > 0.02 && (colOut.nx || colOut.nz)) {
        const dot = dirx * colOut.nx + dirz * colOut.nz;
        if (dot < 0) {
          const tx = dirx - dot * colOut.nx, tz = dirz - dot * colOut.nz;
          const tl = Math.hypot(tx, tz);
          if (tl > 0.05) {
            const ty = Math.atan2(tx / tl, tz / tl);
            let dYaw = ty - this.yaw;
            dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
            this.yaw += dYaw * Math.min(1, dt * 10);
            this.group.rotation.set(0, this.yaw, 0);
          }
        }
        if (colOut.push > 0.15) {
          this.pos.x += colOut.nx * (colOut.push * 0.5);
          this.pos.z += colOut.nz * (colOut.push * 0.5);
        }
      }

      const moved = Math.hypot(this.pos.x - bx, this.pos.z - bz);
      if (!this.anchorPos) this.anchorPos = { x: this.pos.x, z: this.pos.z, t: 0 };
      this.anchorPos.t += dt;
      const dAnchor = Math.hypot(this.pos.x - this.anchorPos.x, this.pos.z - this.anchorPos.z);
      if (dAnchor > 2.0) {
        this.anchorPos.x = this.pos.x;
        this.anchorPos.z = this.pos.z;
        this.anchorPos.t = 0;
        this.noProgress = Math.max(0, this.noProgress - dt * 2);
      } else if (this.anchorPos.t > 2.0) {
        this.noProgress += dt;
      }

      if (moved < sp * dt * 0.35) {
        this.stuckT += dt;
        if (this.stuckT > 0.30 && this.sidestepT <= 0) {
          this.sidestepT = 0.85;
          // Choisit la tangente qui contourne l'obstacle vers la cible plutôt qu'un tirage aléatoire qui peut s'en éloigner
          if (colOut.push > 0.01 && (colOut.nx || colOut.nz)) {
            const cross = colOut.nx * dz - colOut.nz * dx;
            const smartDir = Math.abs(cross) > 0.05 ? Math.sign(cross) : ((this.sidestepDir || 1) * -1);
            this.sidestepDir = (this.noProgress > 2.0) ? ((this.sidestepDir || 1) * -1) : smartDir;
          } else {
            this.sidestepDir = (this.sidestepDir || (this.id % 2 ? 1 : -1)) * -1;
          }
          this.stuckT = 0;
        }
      } else {
        this.stuckT = Math.max(0, this.stuckT - dt);
      }
      this.walkT += dt * sp * (this.runner ? 2.6 : 3.2);
    } else {
      this.walkT += dt * 1.2;
    }

    this._strikeAndPose(dt, target, inRange, moving, world);
  }

  // ----- Tearing planks (the planks themselves are counted by barricades.js): face the barricade, arms up, banging -----
  _tearStep(dt) {
    const b = this.tearing?.b;
    if (b) {
      const want = Math.atan2(b.x - this.pos.x, b.z - this.pos.z);
      let d = want - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 8);
      this.group.rotation.set(0, this.yaw, 0);
    }
    this.attacking = true; // (the client puppets show the attack pose)
    this.walkT += dt * 5;
    if (this.crawler) { this._poseCrawl(this.walkT, true); return; }
    this._pose(this.walkT, 0.15, 1.5, (this.runner ? 0.5 : 0.28) + 0.3, 0.4);
  }

  // ----- Attaque, puis pose (aussi pour un zombie dans le train : _trainStep) -----
  _strikeAndPose(dt, target, inRange, moving, world) {
    const Z = CONFIG.zombie;
    if (this.attackWindup >= 0) {
      this.attackWindup -= dt;
      if (this.attackWindup < 0) {
        if (Math.hypot(target.pos.x - this.pos.x, target.pos.z - this.pos.z) < Z.attackRange + 0.5 && Math.abs(target.pos.y - this.pos.y) < 2.6) {
          if (!world.shield?.(target, this)) target.hurt(this.attackDamage || Z.damage); // une rame : la caisse encaisse (sauf devant une porte ouverte)
          world.onStrike?.(target); // crochet des motos et des rames : le véhicule de la victime perd des PV (hôte)
        }
        this.attackCd = Z.attackCooldown;
        this.attackWindup = -1;
      }
    } else if (inRange && this.attackCd <= 0) {
      this.attackWindup = 0.35;
    }

    // ----- Pose -----
    const attacking = this.attackWindup >= 0;
    this.attacking = attacking;
    if (this.crawler) { this._poseCrawl(this.walkT, attacking); return; }
    const lean = this.runner ? 0.5 : 0.28;
    this._pose(this.walkT, moving ? (this.runner ? 1.25 : 1) : 0.15, attacking ? 1.5 : 0.85, attacking ? lean + 0.3 : lean, attacking ? 0.4 : 0.18);
  }

  // ----- Dans le train à quai (v0.80.0, voir train.js) : marche dans le repère de la voiture -----
  _trainStep(dt, target, world) {
    const r = world.trainZombieStep?.(this, target, dt);
    if (!r) { this.onTrain = null; return false; }
    if (r.pose) { this.attacking = false; this._ridePose(dt, r.pose, r.k || 0, r.rate || 0); return true; } // outside or coming in (v0.82.0)
    this.attackCd -= dt;
    this.walkT += dt * (r.moving ? this.speed * (this.runner ? 2.6 : 3.2) : 1.2);
    this._strikeAndPose(dt, target, r.inRange, r.moving, world);
    return true;
  }

  // ----- Train ride poses (v0.82.0, host and clients) : 'run' alongside (rate : ground speed m/s), 'hang' at a window (fists banging on the
  // glass, a knock every CONFIG.intro.breach.knock s), 'climb' through it (k : 0..1, dives over the sill), 'walk' (coming in by the gangway)
  _ridePose(dt, pose, k, rate) {
    if (pose === 'run') { this.walkT += dt * Math.max(1.2, rate * 2.2); this.group.rotation.x = 0; this._pose(this.walkT, 1.3, 0.9, 0.5, 0.15); return; }
    if (pose === 'walk') { this.walkT += dt * this.speed * 3.2; this.group.rotation.x = 0; this._pose(this.walkT, 1, 0.85, 0.28, 0.18); return; }
    if (pose === 'hang') {
      this.walkT += dt * 7;
      const b = Math.sin(this.walkT), B = CONFIG.intro.breach;
      this.group.rotation.x = -0.12;
      this.legs.forEach((l, i) => { l.hip.rotation.x = 0.35 + Math.sin(this.walkT * 0.3 + i * 2) * 0.12; l.knee.rotation.x = 0.7 + i * 0.25; l.hip.rotation.z = 0; });
      this.arms.forEach((a, i) => { const s2 = i ? -b : b; a.shoulder.rotation.x = -2.55 + s2 * 0.32; a.shoulder.rotation.z = a.side * 0.18; a.elbow.rotation.x = -0.5 - Math.max(0, s2) * 0.6; });
      this.spine.rotation.x = 0.05 + b * 0.04; this.spine.rotation.z = 0;
      this.hips.position.y = 0.95;
      this.headGroup.rotation.x = -0.25; this.headGroup.rotation.z = b * 0.08; this.headGroup.rotation.y = 0;
      this.jaw.rotation.x = 0.35 + Math.abs(b) * 0.25;
      if ((this._knT = (this._knT ?? 0) - dt) <= 0) { this._knT = B.knock * (0.8 + Math.random() * 0.4); this.onEvent('knock', this); }
      return;
    }
    // climb
    const e = Math.sin(Math.PI * Math.min(1, k));
    this.walkT += dt * 5;
    this.group.rotation.x = 0.95 * e;
    this.legs.forEach((l, i) => { l.hip.rotation.x = -0.9 * e - 0.2 + Math.sin(this.walkT + i * 3) * 0.2; l.knee.rotation.x = 0.4 + 0.9 * e; l.hip.rotation.z = 0; });
    this.arms.forEach((a, i) => { a.shoulder.rotation.x = -1.6 - 0.5 * (1 - k) + Math.sin(this.walkT + i * 3) * 0.25; a.shoulder.rotation.z = a.side * 0.3; a.elbow.rotation.x = -0.4; });
    this.spine.rotation.x = 0.35 + 0.3 * e; this.spine.rotation.z = 0; this.hips.position.y = 0.95;
    this.headGroup.rotation.x = -0.3; this.headGroup.rotation.z = 0; this.jaw.rotation.x = 0.5;
  }
  // corpse thrown off the train : ballistic, then it slides to a stop on the ground (gy)
  _fallStep(dt) {
    const f = this.fall, p = this.pos;
    f.vy -= 14 * dt; p.x += f.vx * dt; p.y += f.vy * dt; p.z += f.vz * dt;
    if (p.y <= f.gy) { p.y = f.gy; f.vy = 0; const k = Math.max(0, 1 - dt * 5); f.vx *= k; f.vz *= k; }
    if (this.deathT > 2.5) f.gy -= dt * 0.8; // (sinks like the others)
  }
  // no spawn mound (zombies placed directly : the ride)
  dropMound() { if (this.mound) { this.scene.remove(this.mound); this.mound.geometry.dispose(); this.mound.material.dispose(); this.mound = null; } }

  // Enjambement (zombie) : devant un obstacle enjambable (banc, caisse, barrière…) que le champ de flux traverse, si l'arrivée est libre et
  // plus proche du joueur (walkDistance) : CONFIG.zombie.vault.time s de saut, sans collision, arme tendue comme à une fenêtre.
  _tryVault(dirx, dirz, world, nav) {
    const V = CONFIG.zombie.vault, col = world.collision;
    if (!col?.findVault || !nav?.walkDistance) return false;
    const h = col.findVault(this.pos.x, this.pos.z, dirx, dirz, V.reach, this._vh || (this._vh = {}));
    if (!h || h.tOut - h.tIn > 1.3 || -(dirx * h.nx + dirz * h.nz) < Math.cos((V.maxAngle * Math.PI) / 180)) return false;
    const lx = this.pos.x + dirx * (h.tOut + 0.5), lz = this.pos.z + dirz * (h.tOut + 0.5);
    const q = this._vq || (this._vq = { x: 0, y: 0, z: 0 });
    q.x = lx; q.y = terrainY(lx, lz); q.z = lz; world.collide(q, CONFIG.zombie.radius);
    if (Math.hypot(q.x - lx, q.z - lz) > 0.05 || nav.isBlockedAt(lx, lz)) return false;
    if (!(nav.walkDistance(lx, lz) < nav.walkDistance(this.pos.x, this.pos.z) - 0.3)) return false; // pas de progrès : inutile
    this.vault = { t: 0, x0: this.pos.x, z0: this.pos.z, x1: lx, z1: lz };
    this.attacking = false;
    return true;
  }

  _vaultStep(dt) {
    const v = this.vault, V = CONFIG.zombie.vault;
    v.t += dt;
    const u = Math.min(1, v.t / V.time), e = u * u * (3 - 2 * u);
    this.pos.x = v.x0 + (v.x1 - v.x0) * e; this.pos.z = v.z0 + (v.z1 - v.z0) * e;
    this.pos.y = terrainY(this.pos.x, this.pos.z) + V.arc * Math.sin(Math.PI * u);
    this.yaw = Math.atan2(v.x1 - v.x0, v.z1 - v.z0);
    this.group.rotation.set(0, this.yaw, 0);
    this.walkT += dt * 6;
    this.attacking = false;
    if (this.crawler) this._poseCrawl(this.walkT, false);
    else this._pose(this.walkT, 0.8, 1.6, 0.4, 0.2);
    if (u >= 1) { this.vault = null; this.vaultCd = V.cooldown; this.pos.y = terrainY(this.pos.x, this.pos.z); this.noProgress = 0; this.stuckT = 0; }
  }

  // Sur un escalier : le zombie suit le chemin 3D du lien (ou va à la rencontre du joueur qui s'y trouve) et frappe sur place
  _onLink(dt, target, world) {
    const lv = world.levels, k = this.link, L = k.link, Z = CONFIG.zombie;
    this.attackCd -= dt;
    const dx = target.pos.x - this.pos.x, dz = target.pos.z - this.pos.z, dy = target.pos.y - this.pos.y;
    const d3 = Math.hypot(dx, dz, dy);
    let moving = this.attackWindup < 0;
    if (target.region === L.region) { // le joueur est sur la même volée de marches : on va vers lui
      const ps = lv.project(L, target.pos.x, target.pos.z, target.pos.y);
      k.dir = ps >= k.s ? 1 : -1;
      if (Math.abs(ps - k.s) < 1.3) moving = false;
    }
    const inRange = d3 < Z.attackRange + 0.2 && Math.abs(dy) < 2.2;
    if (inRange) moving = false;
    const sp = (this.limp ? this.speed * 0.8 : this.speed) * (this.slowT > 0 ? this.slowK : 1);
    const tmp = this._lk || (this._lk = { x: 0, y: 0, z: 0, yaw: 0 });
    if (moving) k.s += k.dir * sp * 0.9 * dt;
    lv.pointOn(L, k.s, tmp);
    this.pos.set(tmp.x, tmp.y + terrainY(tmp.x, tmp.z), tmp.z); // (levels are relative to the terrain)
    let diff = (inRange ? Math.atan2(dx, dz) : tmp.yaw + (k.dir < 0 ? Math.PI : 0)) - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.yaw += diff * Math.min(1, dt * 8);
    this.group.rotation.set(0, this.yaw, 0);
    if (moving) this.walkT += dt * sp * (this.runner ? 2.6 : 3.2); else this.walkT += dt * 1.2;
    if (this.attackWindup >= 0) {
      this.attackWindup -= dt;
      if (this.attackWindup < 0) {
        if (d3 < Z.attackRange + 0.7) target.hurt(this.attackDamage || Z.damage);
        this.attackCd = Z.attackCooldown; this.attackWindup = -1;
      }
    } else if (inRange && this.attackCd <= 0) this.attackWindup = 0.35;
    this.attacking = this.attackWindup >= 0;
    if (k.s <= 0 || k.s >= L.length) { // arrivé : on reprend l'IA normale sur l'étage d'arrivée
      this.region = k.dir > 0 ? L.b : L.a;
      this.link = null;
    }
    if (this.crawler) { this._poseCrawl(this.walkT, this.attacking); return; }
    const lean = this.runner ? 0.5 : 0.28;
    this._pose(this.walkT, moving ? (this.runner ? 1.25 : 1) : 0.15, this.attacking ? 1.5 : 0.85, this.attacking ? lean + 0.3 : lean, this.attacking ? 0.4 : 0.18);
  }

  dispose() {
    this.scene.remove(this.group);
    this._glbRig?.dispose();
    for (const m of this.mats) m.dispose();
    if (this.mound) { this.scene.remove(this.mound); this.mound.geometry.dispose(); this.mound.material.dispose(); this.mound = null; }
  }
}
