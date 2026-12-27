import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { warmUpload } from './gpuOnly.js';
import { shareProgramFlags } from './programShare.js';
import { CONFIG, MAPS, papAmmoMult } from './config.js';
import { buildRealWorld } from './realworld.js';
import { applyCircuitDaylight, buildCircuitWorld } from './circuit.js';
import { installCircuitMode } from './circuitMode.js';
import { Player } from './player.js';
import { makeGrenadeModel } from './fpHands.js';
import { Zombie, zombieTextures, preloadZombieModel } from './zombie.js';
import { Boss } from './boss.js';
import { Tanner } from './tanner.js';
import { Angel } from './angel.js';
import { installSummit } from './summit.js';
import { installPerkFx } from './perkFx.js';
import { terrainY } from './terrain.js';
import { installFinale } from './finale.js';
import { Hud } from './hud.js';
import { Scoreboard } from './scoreboard.js';
import { Sfx } from './audio.js';
import { fx } from './fx.js';
import { Net } from './net.js';
import { RemotePlayer, slotColor } from './remote.js';
import { CHARACTERS, Avatar, charOf, charStatsOf, isCharUnlocked, renderPortraits, preloadCharacterModels } from './characters.js';
import { makeTeddy } from './machines.js';
import { installMachineFx } from './machineFx.js';
import { installVehicles } from './vehicles.js';
import { installTram } from './tram.js';
import { installTramWalk, pushOut } from './tramInterior.js';
import { installTrain } from './train.js';
import { installIntro } from './intro.js';
import { installAmbience } from './ambience.js';
import { installRideZombies } from './rideZombies.js';
import { wreckMaterial } from './vehicleModels.js';
import { installLauncher } from './launcher.js';
import { makeDisplay } from './weaponDisplay.js';
import { installUi } from './ui.js';
import { installModMenu } from './modMenu.js';
import { installGunsmith } from './gunsmith.js';
import { installAccount, totalXpForLevel } from './account.js';
import { installUnstick } from './unstick.js';
import { installBarricades } from './barricades.js';
import { installBarrels } from './barrels.js';
import { installTransfer } from './transfer.js';
import { installTiles } from './tiles.js';
import { installBridge } from './district/bridge.js';
import { installKeybinds } from './keybinds.js';
import { installKeysMenu } from './keysMenu.js';
import { installChat } from './chat.js';
import { createGraphics } from './graphics.js';
import { contact } from './contact.js';
import { installShadowProxies } from './shadowProxy.js';
import { detailCull } from './detailCull.js';
const r2 = (v) => Math.round(v * 100) / 100;

document.getElementById('version').textContent = __GAME_VERSION__;
// Version du jeu (« v0.27.0 », sans le commit ni la date) : jointe au message `join`, et comparée à celle de l'hôte dans `sync`.
// Les identifiants de porte (et les emplacements des objets des zones ajoutées) dépendent de la version : un client d'une autre
// version verrait d'autres portes et d'autres prix.
const GAME_V = String(__GAME_VERSION__).split(' ')[0];

// ---------------------------------------------------------------- Rendu PBR réaliste & sombre (WebGL2 par défaut, WebGPU/TSL via ?renderer=webgpu)
const IS_WEBGPU = new URLSearchParams(location.search).get('renderer') === 'webgpu';
const webgpuMod = IS_WEBGPU ? await import('./webgpu/index.js') : null;
const renderer = webgpuMod
  ? await webgpuMod.createRenderer({ antialias: true, powerPreference: 'high-performance' })
  : new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05; // exposition cinématographique sombre
document.body.prepend(renderer.domElement);
// The static city geometry is GPU-only (gpuOnly.js drops the CPU copies after upload): a lost WebGL context cannot be re-uploaded, so reload.
if (!IS_WEBGPU) renderer.domElement.addEventListener('webglcontextrestored', () => location.reload());

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060c); // nuit d'encre Call of Duty Zombies
scene.fog = new THREE.FogExp2(0x050810, 0.021); // brouillard sombre de distance

// au-delà de ~150 m le brouillard cache tout : inutile de dessiner plus loin
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 170);

// Éclairage nocturne réaliste : aucune AmbientLight blanche ou intense
// Ciel froid très atténué (0.28) et lueur lunaire directionnelle bleutée discrète avec ombres douces
const hemi = new THREE.HemisphereLight(0x182436, 0x0a0c10, 0.28);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0x5c7ca8, 0.42);
moon.position.set(25, 55, 15);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 });
moon.shadow.bias = -0.0004;
moon.shadow.normalBias = 0.035;
scene.add(moon, moon.target);
const MOON_OFFSET = new THREE.Vector3(25, 55, 15);

// ------------------------------------------------------- Options (client)
const DEFAULT_SETTINGS = { brightness: 1.4, fov: 80, sens: 1, volume: 1, music: 0.5, quality: 1, maxFps: 60, thirdPerson: false, tpVehicle: true, chat: true, cinema: true, halo: true, manualGearbox: false, dayCycle: 'auto' }; // chat : afficher le chat écrit (Options) ; thirdPerson : vue à la troisième personne à pied ; tpVehicle : vue à la troisième personne en véhicule ; manualGearbox : boîte manuelle ou automatique ; maxFps : limite FPS (30/60/120/0)
const settings = { ...DEFAULT_SETTINGS };
try { Object.assign(settings, JSON.parse(localStorage.getItem('zombie_settings') || '{}')); } catch {}

// Qualité : 0 = Rapide, 1 = Normale, 2 = Haute (CONFIG.graphics.levels, appliqué par graphics.js : résolution, ombres, ciel, particules, passe finale)
const gfx = createGraphics({ renderer, scene, camera, hemi, moon, settings });
gfx.setTone();
let appliedQuality = null;
function applyVisualSettings() {
  const sb = scene.userData.skyBase;
  if (sb) sb.hemiI = sb.hemiBase * settings.brightness;
  hemi.intensity = (sb ? sb.hemiI : 0.28 * settings.brightness);
  gfx.applyExposure();
  const q = settings.quality ?? 1;
  if (q === appliedQuality) return;
  appliedQuality = q;
  gfx.applyQuality(q);
}
applyVisualSettings();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  gfx.resize();
});

// ----------------------------------------------------------------- Jeu
fx.init(scene);
const hud = new Hud();
const sfx = new Sfx();
const IS_CIRCUIT = CONFIG.map === 'circuit';
const world = IS_CIRCUIT ? await buildCircuitWorld(scene, renderer) : await buildRealWorld(scene, renderer);
if (!IS_CIRCUIT) installShadowProxies(renderer, () => world.localArea);
detailCull.camera = camera; // (detailCull.js) frustum test of the merged city tiles

let nextPuId = 1;

// Géométries / matériaux partagés (créer un matériau en pleine partie coûte une initialisation de shader)
const HALO_GEO = new THREE.SphereGeometry(0.6, 12, 10);
const JERRY_GEO = new THREE.BoxGeometry(0.34, 0.46, 0.16);
const JERRY_NECK = new THREE.CylinderGeometry(0.035, 0.035, 0.1, 8);
const JERRY_HANDLE = new THREE.BoxGeometry(0.1, 0.06, 0.05);
const TRACER_MATS = new Map();

// Modèles 3D distincts par type de bonus (construits et mis en cache une seule fois : aucune allocation de shader en pleine partie)
const POWERUP_ASSETS = (() => {
  const mkPart = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const c = g.index ? g.toNonIndexed() : g.clone();
    if (sx !== 1 || sy !== 1 || sz !== 1) c.scale(sx, sy, sz);
    if (rx) c.rotateX(rx);
    if (ry) c.rotateY(ry);
    if (rz) c.rotateZ(rz);
    if (x || y || z) c.translate(x, y, z);
    c.computeVertexNormals();
    return c;
  };
  const merge = (list) => {
    const m = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    return m;
  };
  const matOf = (color, emissive, ei = 1.15, rough = 0.28, metal = 0.35) => new THREE.MeshStandardMaterial({
    color, emissive, emissiveIntensity: ei, roughness: rough, metalness: metal,
  });
  const haloMat = (color, opacity = 0.34) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
  });

  // 1) Mort instantanée : Crâne avec cavités sombres + fémurs croisés
  const boneParts = [
    mkPart(new THREE.SphereGeometry(0.24, 14, 10), 0, 0.13, 0, 0, 0, 0, 0.92, 1.05, 1.0), // crâne
    mkPart(new THREE.BoxGeometry(0.22, 0.14, 0.22), 0, -0.02, 0.04),                     // mâchoire
    mkPart(new THREE.BoxGeometry(0.28, 0.045, 0.08), 0, 0.14, 0.18),                     // arcade sourcilière
    mkPart(new THREE.CylinderGeometry(0.036, 0.036, 0.72, 8), 0, -0.22, -0.04, 0, 0, 1.05),  // os 1
    mkPart(new THREE.CylinderGeometry(0.036, 0.036, 0.72, 8), 0, -0.22, -0.04, 0, 0, -1.05), // os 2
  ];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    boneParts.push(mkPart(new THREE.SphereGeometry(0.052, 8, 6), sx * 0.31, -0.22 + sy * 0.16, -0.04));
  }
  const skullEyes = merge([
    mkPart(new THREE.SphereGeometry(0.058, 8, 6), -0.082, 0.12, 0.19, 0, 0, 0, 1.0, 0.85, 0.6),
    mkPart(new THREE.SphereGeometry(0.058, 8, 6), 0.082, 0.12, 0.19, 0, 0, 0, 1.0, 0.85, 0.6),
    mkPart(new THREE.ConeGeometry(0.036, 0.07, 4), 0, 0.04, 0.21),
    mkPart(new THREE.BoxGeometry(0.16, 0.024, 0.04), 0, -0.06, 0.155),
  ]);

  // 2) Double points : Médaillon doré avec « ×2 » en relief
  const dpRing = merge([
    mkPart(new THREE.TorusGeometry(0.36, 0.045, 10, 28)),
    mkPart(new THREE.TorusGeometry(0.30, 0.02, 8, 24), 0, 0, 0.025),
    mkPart(new THREE.TorusGeometry(0.30, 0.02, 8, 24), 0, 0, -0.025),
  ]);
  const dpText = merge([
    // Signe « × » à gauche
    mkPart(new THREE.BoxGeometry(0.055, 0.24, 0.08), -0.15, 0, 0, 0, 0, 0.78),
    mkPart(new THREE.BoxGeometry(0.055, 0.24, 0.08), -0.15, 0, 0, 0, 0, -0.78),
    // Chiffre « 2 » à droite
    mkPart(new THREE.BoxGeometry(0.19, 0.055, 0.09), 0.12, 0.14, 0),            // barre haute
    mkPart(new THREE.BoxGeometry(0.055, 0.14, 0.09), 0.19, 0.07, 0),            // montant haut-droit
    mkPart(new THREE.BoxGeometry(0.19, 0.055, 0.09), 0.12, 0.0, 0),             // barre médiane
    mkPart(new THREE.BoxGeometry(0.055, 0.14, 0.09), 0.05, -0.07, 0),           // montant bas-gauche
    mkPart(new THREE.BoxGeometry(0.20, 0.058, 0.09), 0.12, -0.14, 0),           // base
  ]);

  // 3) Bombe nucléaire : ogive profilée inclinée + collerette sombre + 4 ailerons
  const nukeBody = merge([
    mkPart(new THREE.SphereGeometry(0.18, 14, 12), 0, 0.02, 0, 0, 0, 0, 1.0, 1.75, 1.0), // corps ogival
    mkPart(new THREE.CylinderGeometry(0.11, 0.15, 0.22, 12), 0, -0.27, 0),                // cône de queue
    mkPart(new THREE.TorusGeometry(0.155, 0.026, 8, 18), 0, -0.35, 0, Math.PI / 2),       // anneau stabilisateur
  ]);
  const nukeFins = merge([
    mkPart(new THREE.BoxGeometry(0.36, 0.16, 0.025), 0, -0.31, 0),
    mkPart(new THREE.BoxGeometry(0.025, 0.16, 0.36), 0, -0.31, 0),
    mkPart(new THREE.SphereGeometry(0.075, 10, 8), 0, 0.31, 0),
  ]);
  nukeBody.rotateZ(-0.45);
  nukeFins.rotateZ(-0.45);

  // 4) Munitions max : Caisse militaire nervurée + 3 cartouches dorées sur le dessus
  const ammoBox = merge([
    mkPart(new THREE.BoxGeometry(0.50, 0.32, 0.34), 0, -0.05, 0),              // caisse
    mkPart(new THREE.BoxGeometry(0.54, 0.07, 0.38), 0, 0.12, 0),               // couvercle
    mkPart(new THREE.BoxGeometry(0.16, 0.04, 0.04), 0, 0.19, 0),               // poignée
    mkPart(new THREE.BoxGeometry(0.52, 0.05, 0.36), 0, -0.18, 0),              // rebord inférieur
  ]);
  const ammoBullets = merge([
    mkPart(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 8), -0.12, 0.24, 0),
    mkPart(new THREE.ConeGeometry(0.038, 0.08, 8), -0.12, 0.36, 0),
    mkPart(new THREE.CylinderGeometry(0.038, 0.038, 0.18, 8), 0.0, 0.25, 0),
    mkPart(new THREE.ConeGeometry(0.038, 0.08, 8), 0.0, 0.38, 0),
    mkPart(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 8), 0.12, 0.24, 0),
    mkPart(new THREE.ConeGeometry(0.038, 0.08, 8), 0.12, 0.36, 0),
  ]);

  return {
    insta_kill: {
      col: 0xff2222,
      parts: [
        [merge(boneParts), matOf(0xff4444, 0xff1111, 1.05, 0.35, 0.15)],
        [skullEyes, matOf(0x160404, 0x220000, 0.2, 0.8, 0.1)],
      ],
      halo: haloMat(0xff2222, 0.34),
    },
    double_points: {
      col: 0xffaa00,
      parts: [
        [dpRing, matOf(0xffaa00, 0xff8800, 0.9, 0.22, 0.7)],
        [dpText, matOf(0xffe066, 0xffcc22, 1.35, 0.2, 0.6)],
      ],
      halo: haloMat(0xffaa00, 0.32),
    },
    nuke: {
      col: 0xffdd22,
      parts: [
        [nukeBody, matOf(0xffcc22, 0xff9900, 0.95, 0.25, 0.65)],
        [nukeFins, matOf(0x3a2810, 0xff5500, 0.65, 0.4, 0.7)],
      ],
      halo: haloMat(0xffdd22, 0.36),
    },
    max_ammo: {
      col: 0x22ff66,
      parts: [
        [ammoBox, matOf(0x1fd855, 0x11cc44, 0.9, 0.35, 0.35)],
        [ammoBullets, matOf(0xffd24a, 0xffaa22, 1.1, 0.22, 0.75)],
      ],
      halo: haloMat(0x22ff66, 0.34),
    },
    fuel: {
      col: 0xb81208,
      mat: matOf(0xb81208, 0xb81208, 0.25, 0.3, 0.15),
      halo: haloMat(0xb81208, 0.16),
    },
  };
})();

const game = {
  started: false,
  playing: false,
  over: false,
  time: 0,
  points: 0,
  kills: 0,
  headshots: 0,
  statRevives: 0,
  netPing: 0,
  pingTimer: 0,
  round: 0,
  toSpawn: 0,
  spawnTimer: 0,
  intermission: 0,
  zombieHealth: 100,
  zombieSpeed: 2,
  zombies: [],
  effects: [],
  powerups: [],
  grenadesLive: [],
  boxMove: null,
  finale: null,
  finaleDone: false,
  boxUses: 0,
  boxLimit: 10,
  relocateTimer: 0,
  buffs: { instaKill: 0, doublePoints: 0 },
  sfx, hud, world, settings,
  player: null,

  // Multijoueur & Spawn
  activeSpawn: null,
  spawnZoneIndex: null,
  net: null,
  isHost: false,
  isClient: false,
  isMultiplayer: false,
  roomCode: null,
  mySlot: 0,
  playerName: localStorage.getItem('zombie_name') || 'Joueur',
  charPref: Math.max(0, Math.min(CHARACTERS.length - 1, parseInt(localStorage.getItem('zombie_char') || '0', 10) || 0)), // personnage choisi dans le menu
  remotes: new Map(), // pid -> RemotePlayer
  _pv: new THREE.Vector3(),
  netTimer: 0,
  reviveTimer: 0,
  reviveTarget: null,

  saveSettings() {
    try { localStorage.setItem('zombie_settings', JSON.stringify(settings)); } catch {}
    this.account?.onSettingsChanged?.();
  },

  // Personnage du joueur local (celui des coéquipiers voient) : le choix du menu en solo, l'emplacement attribué en salon
  localCharacter() { return charOf(this.isMultiplayer ? this.mySlot : this.charPref); },

  // Touche V sur une moto : bascule troisième / première personne, mémorisée
  toggleVehicleView() {
    settings.tpVehicle = settings.tpVehicle === false;
    this.saveSettings();
    hud.popup(settings.tpVehicle ? 'VUE : 3E PERSONNE' : 'VUE : 1RE PERSONNE', 'bonus');
  },

  // Touche P à pied (ou Options) : bascule troisième / première personne, mémorisée
  toggleThirdPerson() {
    settings.thirdPerson = !settings.thirdPerson;
    this.syncThirdPersonBtn?.();
    this.saveSettings();
    hud.popup(settings.thirdPerson ? 'VUE : 3E PERSONNE' : 'VUE : 1RE PERSONNE', 'bonus');
  },

  hitTargets() {
    const list = world.blockers.slice();
    for (const z of this.zombies) if (z.targetable) list.push(...z.meshes);
    return list;
  },

  // Bruit de tir (chaque arme a le sien) ; v : volume, dist : distance de la source en mètres
  weaponSound(id, v = 1, dist = 0, silenced = false) {
    sfx.gun(id, v, dist, silenced);
  },

  // Zombies seuls (les murs sont gérés par world.rayHit sur la grande carte)
  zombieTargets() {
    const list = [];
    for (const z of this.zombies) if (z.targetable) list.push(...z.meshes);
    return list;
  },

  addPoints(n, cls = '') {
    const pm = n > 0 ? (this.player?.charStats?.().pointsMult || 1) : 1;
    const gain = pm !== 1 ? Math.round(n * pm) : n;
    this.points += gain;
    hud.popup(`+${gain}`, cls);
  },

  // Santé d'un zombie ordinaire à la manche r (courbe de CONFIG.zombie.health)
  zombieHealthAt(r) {
    const H = CONFIG.zombie.health;
    return r < H.softRound ? H.base + r * H.perRound : Math.round(H.hardBase * Math.pow(H.hardGrowth, r - H.softRound + 1));
  },

  // Dégâts d'un coup de couteau sur z (voir CONFIG.knife) ; head / back : tête ou dos (x weakMult, non cumulés)
  meleeDamage(z, head, back) {
    const K = CONFIG.knife;
    const ax = this.player.hasAxe ? K.axe.dmgMult : 1; // Hache du Bourreau (récompense de la finale)
    const cm = this.player?.charStats?.().meleeMult || 1;
    if (z.isBoss && !z.mini) return K.boss.dmg * ax * cm; // face / dos : appliqués par Boss.damage (finale.boss.sens), comme pour les balles
    return Math.max(K.minDamage, K.healthFrac * this.zombieHealthAt(this.round)) * (head || back ? K.weakMult : 1) * ax * cm;
  },

  // extra (le Bourreau) : { ray : tir direct du pistolet à rayons, back : coup de couteau porté dans son dos, ax, az : position de l'attaquant }
  // a zombie in the moving train (v0.82.0) : its blood flies with the train (fx carry) and leaves no stain on the walls outside it
  hitZombie(z, head, point, damage, headMult, fromPid = null, mel = false, extra = null) {
    const carry = !!z.onTrain && !!this.rideFxCarry?.(z);
    try { return this._hitZombie(z, head, point, damage, headMult, fromPid, mel, extra); } finally { if (carry) fx.setCarry(0, 0); }
  },
  _hitZombie(z, head, point, damage, headMult, fromPid = null, mel = false, extra = null) {
    if (this.isClient) {
      // Le client envoie l'impact à l'hôte
      fx.blood(point.x, point.y, point.z, false);
      if (!z.onTrain) this._bloodWall(point, false);
      z._bleed?.(head); // le sang de ses propres tirs (l'hôte seul voit tous les impacts : aucun message réseau de plus)
      sfx.hit(head);
      hud.hitMarker(false);
      this.net?.send({
        t: 'z_hit',
        zid: z.id,
        head,
        dmg: damage,
        mult: headMult,
        pt: { x: point.x, y: point.y, z: point.z },
        ...(mel ? { mel: 1 } : null),
        ...(extra && extra.ray ? { rg: 1 } : null),
      });
      return;
    }

    // Traitement sur l'hôte (ou en solo)
    if (this.buffs.instaKill > 0 && !z.boss) damage = 999999;
    // couteau : l'armure (chevalier de fer) est ignorée ; pas de bonus de tête ici (déjà dans les dégâts)
    const hit = z.isBoss && !z.mini ? { x: extra?.ax ?? point.x, z: extra?.az ?? point.z, back: extra?.back, ray: !!extra?.ray, mel, pid: fromPid ?? this.net?.id ?? null } : null;
    // Ange du Jugement : trompette = dégâts x weakMult quelle que soit l'arme (pas le bonus de tête de l'arme)
    const killed = z.damage(mel ? damage / (z.armor || 1) : z.weakMult ? damage * (head ? z.weakMult : 1) : damage * (head ? headMult : 1), head, hit);

    fx.blood(point.x, point.y, point.z, killed && !head);
    if (fromPid == null && !z.onTrain) this._bloodWall(point, killed);
    sfx.hit(head);

    if (fromPid == null) {
      hud.hitMarker(killed);
    }

    const mult = this.buffs.doublePoints > 0 ? 2 : 1;
    const K = CONFIG.knife;
    const award = (mel ? (killed ? K.points.kill : K.points.hit) : (killed ? (head ? 100 : 60) : 10)) * mult;

    if (fromPid != null) {
      // Récompense pour un client distant
      this.net?.send({ t: 'pts', pts: award, head: killed && head, kill: killed }, fromPid);
    } else {
      // Récompense pour l'hôte
      if (killed) {
        this.kills++;
        if (head) this.headshots = (this.headshots || 0) + 1;
        this.account?.onKill({ head, boss: Boolean(z.isBoss || z.mini) });
        sfx.kill(head);
        this.addPoints(award, head ? 'head' : '');
      } else {
        this.addPoints(award);
      }
    }

    if (killed) {
      if (this.isMultiplayer) {
        this.net?.send({ t: 'z_dead', id: z.id, head, px: point.x, py: point.y, pz: point.z });
      }
      // Chance d'apparition d'un bonus COD ; le Bourreau, lui, lâche toujours des munitions max
      this.onFinaleKill(z);
      if (fromPid == null) this.perkFx?.onKill(z); // Vautour
      this.maybeDropFuel(z.pos); // bidon d'essence (rare, seulement si une moto est à moitié vide)
      if (z.isAngel) { /* l'Ange tourne hors de la tour : ses points suffisent */ }
      else if (z.isBoss) this.spawnPowerup(z.pos, null, 'max_ammo');
      else if (Math.random() < CONFIG.powerups.dropChance) this.spawnPowerup(z.pos);
    }
    return killed; // (client : undefined, l'hôte tranche)
  },

  // Tache de sang sur le mur derrière la cible touchée (tir du joueur local seulement) : rayon horizontal dans le sens du tir, tache tournée vers le tireur
  _bloodWall(point, big) {
    if (Math.random() > (big ? 0.9 : 0.4) || !world.rayHit) return;
    const dx = point.x - camera.position.x, dz = point.z - camera.position.z, h = Math.hypot(dx, dz);
    if (h < 0.5) return;
    const ux = dx / h, uz = dz / h, t = world.rayHit(point.x, point.y, point.z, ux, 0, uz, 4.5);
    if (t >= 4.4) return;
    fx.wallDecal(point.x + ux * t, point.y + (Math.random() - 0.5) * 0.5, point.z + uz * t, -ux, -uz, 0.55 + Math.random() * 0.8);
  },

  impact(point, color = 0xcccccc) {
    if (color === 0xcccccc) fx.dust(point.x, point.y, point.z);
    else fx.blood(point.x, point.y, point.z, false);
  },

  tracer(from, to, color = 0xffdd88) {
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    let mat = TRACER_MATS.get(color);
    if (!mat) { mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75 }); TRACER_MATS.set(color, mat); }
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    this.effects.push({ obj: line, life: 0.05, max: 0.05, sharedMat: true });
  },

  // extra : { tc: couleur de la traînée, nt: 1 = pas de traînée (projectile) }
  onPlayerShot(origin, end, weaponId, extra = {}) {
    if (!this.isMultiplayer) return;
    this.net?.send({
      t: 'p_shot',
      origin: { x: origin.x, y: origin.y, z: origin.z },
      end: { x: end.x, y: end.y, z: end.z },
      w: weaponId,
      ...extra,
    });
  },

  onPlayerDowned() {
    if (!this.isMultiplayer) return;
    this.net?.send({ t: 'p_down' });
    this.checkTeamWipe();
  },

  // Repères des coéquipiers : triangles de la boussole, indicateurs fléchés des joueurs à terre hors de vue, vue du joueur à terre
  updateTeamMarks() {
    const p = this.player, marks = [], dmarks = [];
    if (this.isMultiplayer) {
      const W = window.innerWidth, H = window.innerHeight;
      for (const r of this.remotes.values()) {
        if (r.dead) continue;
        const dx = r.pos.x - p.pos.x, dz = r.pos.z - p.pos.z, dist = Math.hypot(dx, dz), down = !!r.downed;
        marks.push({ bearing: (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360, color: r.color, down });
        if (!down) continue;
        const v = this._pv.set(r.pos.x, r.pos.y + 0.6, r.pos.z).project(camera);
        const behind = v.z > 1;
        let nx = behind ? -v.x : v.x, ny = behind ? -v.y : v.y;
        if (!behind && Math.abs(nx) < 0.9 && Math.abs(ny) < 0.88) continue; // à l'écran : sa croix et son compte à rebours suffisent
        const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
        const k = Math.min(0.9 / Math.max(Math.abs(nx), 1e-4), 0.82 / Math.max(Math.abs(ny), 1e-4));
        dmarks.push({ x: (nx * k * 0.5 + 0.5) * W, y: (-ny * k * 0.5 + 0.5) * H, angle: Math.atan2(nx, ny), text: `${r.name} · ${Math.round(dist)} m · ${r.bo} s`, color: r.color });
      }
    }
    hud.drawCompass(p.yaw, marks);
    hud.setDownMarks(dmarks);
    // vue du joueur à terre
    let info = null;
    if (this.isMultiplayer && p.downed && !p.dead) {
      let nearest = null, reviver = null;
      for (const r of this.remotes.values()) {
        if (r.dead || r.downed) continue;
        const d = Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z);
        if (!nearest || d < nearest.dist) nearest = { name: r.name, dist: d };
        if (r.rv != null && r.rv === this.net?.id) reviver = { name: r.name, left: Math.max(0, r.rvl) };
      }
      info = { sec: Math.ceil(p.bleedout), nearest, reviver };
    }
    hud.setDownedView(info);
  },

  checkTeamWipe() {
    if (this.isClient) return; // Seul l'hôte arbitre la défaite d'équipe
    const localDown = this.player.downed || this.player.dead;
    if (!localDown) return;
    for (const r of this.remotes.values()) {
      if (!r.dead && !r.downed) return; // Au moins un coéquipier est debout
    }
    this.gameOver();
  },

  // ------------------------------------------------------------- Étages (cathédrale)
  // Région (étage) de chaque joueur : tregion = étage « utile » (un joueur sur un escalier compte pour l'extrémité la plus proche)
  updateLevels() {
    const lv = world.levels;
    if (!lv || !lv.links.length) return;
    const p = this.player;
    p.tregion = lv.endRegion(p.region || 0, p.pos.x, p.pos.z, p.pos.y);
    for (const r of this.remotes.values()) {
      r.region = r.tr && !r.ride ? (this.rideById(r.tr.id)?.walkRegion ?? lv.regionAt(r.pos.x, r.pos.z, r.pos.y)) : lv.regionAt(r.pos.x, r.pos.z, r.pos.y); // debout dans le train : la région de la gare
      r.tregion = lv.endRegion(r.region, r.pos.x, r.pos.z, r.pos.y);
    }
  },
  // Sources du champ de flux d'un étage : les joueurs qui y sont, et le pied de l'escalier qui mène aux autres
  fieldTargets(region, players) {
    const lv = world.levels;
    if (!lv || !lv.links.length) return players;
    const out = [];
    for (const pl of players) {
      const pr = pl.tregion || 0;
      if (pr === region) { out.push(pl); continue; }
      const hop = lv.nextHop(region, pr);
      if (!hop) continue;
      const L = hop.link, e = hop.dir > 0 ? L.path[0] : L.path[L.path.length - 1];
      out.push({ x: e[0], z: e[2] });
    }
    return out;
  },
  // Champs de flux des étages où se trouvent des zombies (grilles petites : calcul complet toutes les 0,3 s)
  updateRegionFields(dt, players) {
    const lv = world.levels;
    if (!lv || !lv.links.length) return;
    this.regionFieldT = (this.regionFieldT || 0) - dt;
    if (this.regionFieldT > 0) return;
    this.regionFieldT = 0.3;
    const used = new Set();
    for (const z of this.zombies) if (!z.dead && z.region) used.add(z.region);
    for (const r of used) {
      const reg = lv.regions[r];
      if (!reg.nav) continue;
      const t = this.fieldTargets(r, players);
      if (t.length) reg.nav.computeField(t);
    }
  },

  // Caisse de munitions d'un immeuble fortifié à portée (même étage) ; une fois par manche et par joueur (local : les munitions sont locales)
  nearCrate() {
    const p = this.player;
    for (const kb of world.keyBuildings || []) {
      const c = kb.crate;
      if (!c || kb.demoted || (p.region || 0) !== c.region) continue;
      if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < CONFIG.barricades.crate.reach) return { kb: kb.id, ...c };
    }
    return null;
  },
  crateLeft(c) {
    const e = this.crateUses?.get(c.kb);
    return !e || e.round !== this.round || e.n < CONFIG.barricades.crate.usesPerRound;
  },

  // Debug / tests: put the local player on a floor of key building i (0 = ground room, 1.. = upper floors) in front of the stair
  tpKeyBuilding(i, floor = 1) {
    const kb = world.keyBuildings?.[i];
    if (!kb) return null;
    const st = kb.stand(Math.min(floor, kb.nUp)), p = this.player;
    p.pos.set(st.x, st.y + world.terrainY(st.x, st.z) + 0.05, st.z);
    p.yaw = Math.atan2(kb.lay.sdx, kb.lay.sdz); p.pitch = 0;
    return { id: kb.id, zone: kb.zoneName, region: st.region };
  },

  // Zombies coincés dans le décor ou partis trop loin : on les fait réapparaître près des joueurs (hôte).
  // force : appel du menu debug (U), sans attendre la seconde de recharge et avec des seuils plus bas ; renvoie le nombre de zombies déplacés.
  relocateZombies(dt, targets, force = false) {
    if (!force) {
      this.relocateTimer = (this.relocateTimer ?? 0) - dt;
      if (this.relocateTimer > 0 || !targets.length || !world.pickGround) return 0;
      this.relocateTimer = 0.5; // vérification 2 fois par seconde
    } else if (!targets.length || !world.pickGround) return 0;
    // players on an upper floor (key buildings, cathedral) count through the foot of the stair that leads to them: the ground zombies still get relocated
    const lv = world.levels, groundTargets = [];
    for (const t of targets) {
      if (!t.tregion) { groundTargets.push(t); continue; }
      const hop = lv?.nextHop(0, t.tregion);
      if (hop) { const e = hop.dir > 0 ? hop.link.path[0] : hop.link.path[hop.link.path.length - 1]; groundTargets.push({ pos: { x: e[0], y: 0, z: e[2] }, tregion: 0 }); }
    }
    if (!groundTargets.length) return 0;
    targets = groundTargets;
    let moved = 0;
    const now = this.time || performance.now() / 1000;

    for (const z of this.zombies) {
      if (z.dead || z.spawnT > 0 || z.region || z.link || z.ride || (z.isBoss && !z.mini)) continue;
      let near = Infinity;
      for (const t of targets) near = Math.min(near, Math.hypot(t.pos.x - z.pos.x, t.pos.z - z.pos.z));

      // Gestion du timer d'éloignement (secondes réelles cumulées)
      if (!force) {
        if (near > 40) {
          z.farTimer = (z.farTimer || 0) + 0.5;
        } else {
          z.farTimer = Math.max(0, (z.farTimer || 0) - 1.0);
        }
      }

      // Critères de relocalisation :
      // 1) Coincé contre un mur / porte fermée depuis > 2s sans avancer (noProgress)
      const stuck = z.noProgress > (force ? 0.8 : 2.0) && near > (force ? 4 : 7);
      // 2) Très loin (> 100m, ex. resté au spawn quand le joueur est à Kléber) : relocalisation rapide
      const veryFar = near > (force ? 35 : 100) && (force || (z.farTimer || 0) >= 0.5);
      // 3) Loin (> 60m) : relocalisation au bout de 1.5s
      const midFar = near > (force ? 25 : 60) && (force || (z.farTimer || 0) >= 1.5);
      // 4) À distance modérée (> 40m) : relocalisation après 3.5s si le zombie ne se rapproche pas
      const far = near > 40 && (z.farTimer || 0) >= 3.5;

      if (!stuck && !veryFar && !midFar && !far) continue;

      // Choisir un joueur cible (le plus proche ou au hasard)
      const t = targets[Math.floor(Math.random() * targets.length)];

      // Périmètre d'apparition autour du joueur : 16m à 35m (idéal visuel et gameplay)
      let sp = null;
      if (world.pickWindow && Math.random() < 0.45) {
        sp = world.pickWindow(t.pos.x, t.pos.z, 14, 38, now);
      }
      if (!sp && world.pickGround) {
        const g = world.pickGround(t.pos.x, t.pos.z, 16, 34);
        if (g) sp = { type: 'ground', pos: g };
      }
      if (!sp && world.pickWindow) {
        sp = world.pickWindow(t.pos.x, t.pos.z, 10, 50, now, true);
      }
      if (!sp && world.pickGround) {
        const g = world.pickGround(t.pos.x, t.pos.z, 14, 45, true);
        if (g) sp = { type: 'ground', pos: g };
      }
      if (!sp) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 16 + Math.random() * 14;
        const safePos = new THREE.Vector3(t.pos.x + Math.cos(ang) * dist, 0, t.pos.z + Math.sin(ang) * dist);
        world.collide?.(safePos, 0.8);
        sp = { type: 'ground', pos: safePos };
      }

      z.startSpawn(sp);
      z.noProgress = 0;
      z.farTimer = 0;
      z.farT = 0;
      moved++;

      const destX = sp.type === 'window' ? sp.inside.x : sp.pos.x;
      const destZ = sp.type === 'window' ? sp.inside.z : sp.pos.z;
      if (this.isMultiplayer) {
        this.net?.send({ t: 'z_reloc', id: z.id, x: destX, z: destZ });
      }
    }
    return moved;
  },

  // ------------------------------------------------------------- Bonus (Power-ups COD)
  spawnPowerup(pos, customId = null, forcedType = null) {
    const types = ['max_ammo', 'insta_kill', 'nuke', 'double_points'];
    const type = forcedType || types[Math.floor(Math.random() * types.length)];
    const puid = customId || nextPuId++;

    const grp = new THREE.Group();
    const asset = POWERUP_ASSETS[type] || POWERUP_ASSETS.max_ammo;

    if (type === 'fuel') { // bidon d'essence : corps, goulot et poignée
      const baseMat = asset.mat;
      grp.add(new THREE.Mesh(JERRY_GEO, baseMat));
      const nz = new THREE.Mesh(JERRY_NECK, baseMat); nz.position.set(0.1, 0.27, 0); grp.add(nz);
      const hd = new THREE.Mesh(JERRY_HANDLE, baseMat); hd.position.set(-0.07, 0.27, 0); grp.add(hd);
    } else {
      for (const [geo, mat] of asset.parts) grp.add(new THREE.Mesh(geo, mat));
    }

    // halo lumineux (pas de PointLight : ajouter/cacher une lumière fait recompiler tous les shaders)
    const halo = new THREE.Mesh(HALO_GEO, asset.halo);
    halo.scale.setScalar(0.9);
    grp.add(halo);

    const baseY = Math.max(terrainY(pos.x, pos.z), pos.y || 0);
    const probe = { x: pos.x, y: baseY, z: pos.z };
    if (world.collide) world.collide(probe, 0.45);
    grp.position.set(probe.x, baseY + 0.9, probe.z);
    scene.add(grp);

    const pu = {
      id: puid,
      type,
      grp,
      life: CONFIG.powerups.duration,
      maxLife: CONFIG.powerups.duration,
      baseY: baseY + 0.9, // à la hauteur de l'étage où le zombie est tombé (terrasse de la flèche…)
    };
    this.powerups.push(pu);

    if (this.isHost) {
      this.net?.send({ t: 'pu_spawn', id: puid, type, x: probe.x, y: pos.y || 0, z: probe.z });
    }
    return pu;
  },

  collectPowerup(p, byRemote = false, pid = null) {
    sfx.powerup();
    if (p.type === 'fuel') {
      // l'hôte répartit l'essence (moto du ramasseur, sinon la plus vide) ; les autres reçoivent v_fuel
      if (!byRemote && !this.isClient) this.hostFuelPickup(pid ?? (this.net?.id ?? 0));
      hud.announce('ESSENCE !', `Bidon : +${CONFIG.vehicles.fuel.jerrican} L`.replace('.', ','), 2200);
      hud.popup('+2,5 L ESSENCE', 'bonus');
    } else if (p.type === 'max_ammo') {
      for (const w of this.player.inventory) {
        this.player.refill(w);
      }
      this.player.grenades = CONFIG.grenade.max;
      hud.announce('MUNITIONS MAX !', 'Réserves pleines pour toute l’équipe', 2500);
      hud.popup('MUNITIONS MAX', 'bonus');
    } else if (p.type === 'insta_kill') {
      this.buffs.instaKill = CONFIG.powerups.buffDuration;
      hud.announce('MORT INSTANTANÉE !', '30 secondes', 2500);
      hud.popup('MORT INSTANTANÉE', 'bonus');
    } else if (p.type === 'nuke') {
      sfx.nuke();
      hud.flashNuke();
      hud.announce('BOMBE !', '+400 points', 2500);
      hud.popup('+400 BOMBE', 'bonus');
      this.addPoints(400, 'bonus');
      if (!this.isClient) {
        for (const z of this.zombies) {
          if (z.dead || z.boss) continue;
          z.damage(999999, false);
          if (this.isMultiplayer) this.net?.send({ t: 'z_dead', id: z.id, head: false });
        }
      }
    } else if (p.type === 'double_points') {
      this.buffs.doublePoints = CONFIG.powerups.buffDuration;
      hud.announce('POINTS DOUBLES !', '30 secondes', 2500);
      hud.popup('POINTS DOUBLES', 'bonus');
    }

    if (this.isHost && !byRemote) {
      this.net?.send({ t: 'pu_collect', id: p.id, type: p.type });
    }
  },

  // ------------------------------------------------------------- Interactions (Touche E)
  interact() {
    const p = this.player;
    if (p.downed || p.dead) return;

    // 0) Sur une moto : E descend
    if (p.vehicle) { this.leaveVehicle(); return; }

    // 1) Réanimation d'un coéquipier (déclenchée en maintenant E dans update)
    if (this.nearDownedTeammate()) return;

    // 2) Borne de munitions
    if (this.nearStation()) {
      const cfg = p.curCfg;
      if (p.curW.reserve >= cfg.maxReserve) return;
      if (this.points < cfg.ammoPrice) { sfx.deny(); return; }
      this.points -= cfg.ammoPrice;
      p.refill(p.curW);
      sfx.buy();
      return;
    }

    // 3) Machines : atouts, Pack-a-Punch, boîte mystère
    const m = this.nearMachine();
    if (m) { this.useMachine(m); return; }

    // 4) Armes au mur (prioritaires sur une porte toute proche)
    const ww = this.nearWallWeapon();
    if (ww) {
      const cur = p.inventory.find((w) => w.id === ww.id);
      if (cur) {
        const max = p.statsOf(cur).maxReserve;
        if (cur.reserve >= max) return;
        const price = ww.ammoPrice * papAmmoMult(cur.pap);
        if (this.points < price) { sfx.deny(); return; }
        this.points -= price;
        p.refill(cur);
        sfx.buy();
      } else {
        if (this.points < ww.price) { sfx.deny(); return; }
        this.points -= ww.price;
        const nw = p.giveWeapon(ww.id, 0, 'wall');
        sfx.buy();
        const attNames = (nw?.atts || []).map((k) => CONFIG.attachments?.defs?.[k]?.name).filter(Boolean);
        hud.announce(ww.name, attNames.length ? attNames.join(' · ') : 'Arme acquise !', 2500);
      }
      return;
    }

    // 4a) Caisse de munitions du point de repli (immeuble fortifié) : recharge l'arme en main, une fois par manche
    const crate = this.nearCrate();
    if (crate) {
      const cfg = p.curCfg;
      if (!this.crateLeft(crate)) { sfx.deny(); return; }
      if (p.curW.reserve >= cfg.maxReserve) return;
      const u = (this.crateUses ||= new Map()), e = u.get(crate.kb) || { round: -1, n: 0 };
      if (e.round !== this.round) { e.round = this.round; e.n = 0; }
      e.n++; u.set(crate.kb, e);
      p.refill(p.curW);
      sfx.buy();
      hud.announce('CAISSE DE MUNITIONS', cfg.name, 2000);
      return;
    }

    // 4b) Borne du parking (à plus de 2,4 m de toute place de moto : jamais en concurrence avec « monter »)
    const np = this.nearPump();
    if (np) { this.usePump(np); return; }

    // 4c) Sous-station du tram (Homme de Fer) : 2000 pts, une fois pour l'équipe
    if (this.nearSubstation?.()) { this.useSubstation(); return; }

    // 4c2) Pont de Krutenau (porte payee) : traverser
    if (this.nearBridge?.()) { this.useBridge(); return; }

    // 4d) Borne du tram de transfert (Gare Centrale <-> Homme de Fer)
    if (this.nearTransfer?.()) { this.useTransfer(); return; }

    // 5) Moto ou rame : monter (avant la porte : les motos sont posées loin des portes)
    const nv = this.nearVehicle();
    if (nv) { if (nv.foot) this.boardTramOnFoot(nv); else this.tryMount(nv.v, nv.seat); return; }

    // 6) Porte payante
    const door = this.nearDoor();
    if (door) {
      const price = this.doorPrice(door);
      if (this.points < price) { sfx.deny(); return; }
      this.points -= price;
      this.openDoor(door.id);
      if (this.isMultiplayer) this.net?.send({ t: 'door_open', id: door.id });
    }
  },

  // Bénédiction de l'Aube : toutes les portes restantes sont gratuites
  doorPrice(d) { return this.freeDoors ? 0 : d.price; },

  reviveTime() { return this.player.perks.quickrevive ? 1.2 : 2.5; },

  nearMachine() {
    if (!world.machines) return null;
    const p = this.player.pos;
    for (const m of world.machines) {
      if (m.type === 'box' && (!m.active || this.boxMove)) continue; // une seule boîte, et pas pendant son déplacement
      if (Math.abs(p.y - (m.pos.y || 0)) <= 2.4 && Math.hypot(p.x - m.pos.x, p.z - m.pos.z) < 2.6) return m;
    }
    return null;
  },

  perkPrice(id) {
    const P = CONFIG.perks[id];
    return !this.isMultiplayer && P.soloPrice ? P.soloPrice : P.price;
  },

  machinePrompt(m) {
    const p = this.player;
    if (m.type === 'clock') return this.finalePrompt(m);
    if (m.type === 'nvg') {
      if (p.hasNvg) return `${CONFIG.nvg.name} (acquise — ${game.binds.tag('nvg')} activer / désactiver)`;
      return `${game.binds.tag('interact')} Acheter Lunettes de vision nocturne (${CONFIG.nvg.price} pts)`;
    }
    if (m.type === 'perk') {
      if (p.perks[m.id]) return `${m.name} (déjà acquis)`;
      if (this.perkFx?.full()) return `${m.name} — ${this.perkFx.slots} atouts au maximum`;
      return `${game.binds.tag('interact')} ${m.name} — ${CONFIG.perks[m.id].desc} (${this.perkPrice(m.id)} pts)`;
    }
    if (m.type === 'pap') return this.papPrompt(m);
    return this.boxPrompt(m);
  },

  useMachine(m) {
    const p = this.player;
    if (m.type === 'clock') {
      const F = CONFIG.finale;
      if (this.finale || this.finaleDone || !this.finaleReady()) { sfx.deny(); return; }
      if (this.points < F.price) { sfx.deny(); return; }
      this.points -= F.price;
      if (this.isClient) this.net?.send({ t: 'finale_req' });
      else this.startFinale();
      return;
    }
    if (m.type === 'nvg') {
      if (p.hasNvg) { p.toggleNvg(); return; }
      if (this.points < CONFIG.nvg.price) { sfx.deny(); return; }
      this.points -= CONFIG.nvg.price;
      p.grantNvg(true);
      sfx.buy();
      hud.announce('VISION NOCTURNE', `Appuyez sur ${game.binds.tag('nvg')} pour activer / désactiver`, 3000);
      return;
    }
    if (m.type === 'perk') {
      if (p.perks[m.id]) return;
      if (this.perkFx?.full()) { sfx.deny(); hud.announce('ATOUTS AU MAXIMUM', `${this.perkFx.slots} atouts portés au plus`, 2000); return; }
      const price = this.perkPrice(m.id);
      if (this.points < price) { sfx.deny(); return; }
      this.points -= price;
      p.addPerk(m.id);
      sfx.jingle();
      hud.announce(m.name, CONFIG.perks[m.id].desc, 2500);
      return;
    }
    if (m.type === 'pap') {
      if (this.papAnim?.machine === m) { this.takePap(); return; }
      this.buyPap();
      return;
    }
    if (this.boxRoll?.machine === m) { this.takeBoxWeapon(); return; }
    this.buyBox();
  },

  // ---------------------------------------------------------- Boîte mystère : une seule, qui se déplace
  // Compte un tirage (hôte / solo). Retourne true si ce tirage donne le nounours (la boîte va partir).
  countBoxUse() {
    this.boxUses++;
    const teddy = this.boxUses >= this.boxLimit;
    if (this.isHost) this.net?.send({ t: 'box_state', uses: this.boxUses });
    return teddy;
  },
  // L'hôte choisit le prochain emplacement et prévient tout le monde
  hostMoveBox() {
    const boxes = world.boxes || [];
    if (boxes.length < 2) return;
    const cur = boxes.findIndex((b) => b.active);
    // la boîte ne réapparaît que dans une zone déjà ouverte (sinon elle serait hors de portée), jamais au même endroit
    const open = boxes.map((b, i) => i).filter((i) => i !== cur && (!world.isZoneOpen || world.isZoneOpen(boxes[i].zone)));
    if (!open.length) return;
    const next = open[Math.floor(Math.random() * open.length)];
    this.boxUses = 0;
    this.boxLimit = 1 + Math.floor(Math.random() * CONFIG.box.maxUses);
    this.net?.send({ t: 'box_move', idx: next });
    this.startBoxMove(next);
  },
  // Animation : le nounours apparaît, la boîte s'envole puis réapparaît ailleurs
  startBoxMove(next) {
    const from = (world.boxes || []).find((b) => b.active);
    if (!from) { world.setActiveBox?.(next); return; }
    const teddy = makeTeddy();
    teddy.position.set(0, 0.9, 0);
    from.group.add(teddy);
    this.boxMove = { t: 0, from, next, teddy };
    sfx.nuke?.();
  },
  updateBoxMove(dt) {
    const mv = this.boxMove;
    if (!mv) return;
    mv.t += dt;
    mv.teddy.rotation.y += dt * 3;
    mv.teddy.position.y = 0.9 + Math.min(1, mv.t) * 0.6;
    if (mv.t > 1.2) { mv.from.group.position.y = (mv.t - 1.2) ** 2 * 6; mv.from.group.rotation.y += dt * 2 * (mv.t - 1.2); }
    if (mv.t < 3.4) return;
    mv.from.group.remove(mv.teddy);
    mv.from.group.rotation.y = Math.atan2(world.zoneCenters[mv.from.zone].x - mv.from.pos.x, world.zoneCenters[mv.from.zone].z - mv.from.pos.z);
    world.setActiveBox(mv.next);
    const nb = world.boxes[mv.next];
    hud.announce('BOÎTE MYSTÈRE', `Elle est réapparue : ${world.zoneNames[nb.zone]}`, 3500);
    this.boxMove = null;
  },
  resetBox() {
    if (!world.boxes?.length) return;
    const targetZone = this.spawnZoneIndex != null ? this.spawnZoneIndex : world.startZone;
    let bIdx = world.boxes.findIndex((b) => b.zone === targetZone);
    if (bIdx < 0) bIdx = Math.max(0, world.boxes.findIndex((b) => b.zone === world.startZone));
    world.setActiveBox(Math.max(0, bIdx));
    this.boxUses = 0;
    this.boxLimit = 1 + Math.floor(Math.random() * CONFIG.box.maxUses);
    if (this.boxMove) { this.boxMove.from.group.remove(this.boxMove.teddy); this.boxMove = null; }
  },

  // ---------------------------------------------------------- Grenades / explosions
  throwGrenade(origin, vel, mine, fromPid = null) {
    const mesh = makeGrenadeModel({ withPin: false, withLed: true, scale: 1.05 });
    mesh.position.copy(origin);
    scene.add(mesh);
    const led = mesh.getObjectByName('fuseLed') || null;
    this.grenadesLive.push({
      mesh, led, pos: origin.clone(), vel: vel.clone(), t: CONFIG.grenade.fuse,
      rx: 7 + Math.random() * 5, ry: (Math.random() - 0.5) * 8,
      mine, owner: mine ? null : fromPid, tram: mine ? this.player.onTram?.v || null : null,
    }); // tram : lancée de l'intérieur d'une rame (v0.40.0) : elle ignore la caisse et rebondit sur le plancher
    if (mine && this.isMultiplayer) {
      this.net?.send({ t: 'nade', o: { x: origin.x, y: origin.y, z: origin.z }, v: { x: vel.x, y: vel.y, z: vel.z }, tr: this.player.onTram ? this.player.onTram.v.id : undefined });
    }
  },

  updateGrenades(dt) {
    const G = 18;
    const allySelf = (g) => (CONFIG.grenade.allyDamage ? true : g.mine);
    const pulseLed = (g) => {
      if (!g.led) return;
      const frac = 1 - Math.max(0, g.t) / CONFIG.grenade.fuse;
      const freq = 5 + frac * 24;
      const p = 0.5 + 0.5 * Math.sin((CONFIG.grenade.fuse - g.t) * freq * Math.PI);
      g.led.material.emissiveIntensity = 0.5 + 3.2 * p;
    };
    for (let i = this.grenadesLive.length - 1; i >= 0; i--) {
      const g = this.grenadesLive[i];
      g.t -= dt;
      pulseLed(g);
      if (g.tram?.isTrain && this.trainGrenadeStep(g, g.tram, dt, G)) { // inside the train (v0.81.0) : simulated in the coach frame
        if (g.t <= 0) {
          g.led?.material?.dispose?.();
          scene.remove(g.mesh);
          this.grenadesLive.splice(i, 1);
          this.explode(g.pos, CONFIG.grenade.radius, CONFIG.grenade.damage, g.mine ? null : g.owner, 0xff8a2a, allySelf(g));
        }
        continue;
      }
      g.vel.y -= G * dt;
      const before = g.pos.clone();
      g.pos.addScaledVector(g.vel, dt);
      // rebonds sur les murs : on se sert de la collision du monde pour trouver la normale
      const pushed = g.pos.clone();
      world.collide(pushed, 0.12, null, g.tram ? g.tram.dynKey || 'tram' + g.tram.id : null);
      const nx = pushed.x - g.pos.x, nz = pushed.z - g.pos.z, l = Math.hypot(nx, nz);
      if (l > 1e-4) {
        const ux = nx / l, uz = nz / l, dot = g.vel.x * ux + g.vel.z * uz;
        if (dot < 0) {
          g.vel.x -= 1.6 * dot * ux; g.vel.z -= 1.6 * dot * uz;
          if (Math.abs(dot) > 1.8) {
            const dist = Math.hypot(g.pos.x - this.player.pos.x, g.pos.z - this.player.pos.z);
            if (dist < 28) sfx.grenadeBounce?.(Math.min(1, Math.abs(dot) / 10) * Math.max(0.15, 1 - dist / 28));
          }
        }
        g.pos.x = pushed.x; g.pos.z = pushed.z;
      }
      let gy = world.floorAt ? world.floorAt(g.pos.x, g.pos.z, g.pos.y + 0.3, this._gfl || (this._gfl = { y: 0, region: 0 })).y + 0.09 : 0.09;
      if (g.tram && g.pos.y > 0.2) {
        if (g.tram.walkFloorAt) { // the train (v0.80.0) : its floor, and its side walls bounce the grenade back (it does not fly out through the body)
          const t = g.tram, tl = t.worldToWalk(g.pos.x, g.pos.z, this._gtl || (this._gtl = { u: 0, w: 0 })), wall = t.walkCfg.wall - 0.12, I = t.interior;
          if (tl.w !== 99 && tl.u > I.u0 - 0.6 && tl.u < I.u1 + 0.6 && Math.abs(tl.w) < wall + 0.6) {
            const q = t.frame(tl.u, this._gtf || (this._gtf = {})), rx = -q.tz, rz = q.tx;
            if (Math.abs(tl.w) > wall) { // side walls
              const sd = Math.sign(tl.w), vr = g.vel.x * rx + g.vel.z * rz, back = Math.abs(tl.w) - wall;
              g.pos.x -= rx * sd * back; g.pos.z -= rz * sd * back;
              if (vr * sd > 0) { g.vel.x -= 1.6 * vr * rx; g.vel.z -= 1.6 * vr * rz; }
            }
            const ue = tl.u < I.u0 + 0.12 ? I.u0 + 0.12 - tl.u : tl.u > I.u1 - 0.12 ? I.u1 - 0.12 - tl.u : 0; // closed ends of the train
            if (ue) { const va = g.vel.x * q.tx + g.vel.z * q.tz; g.pos.x += q.tx * ue; g.pos.z += q.tz * ue; if (va * ue < 0) { g.vel.x -= 1.6 * va * q.tx; g.vel.z -= 1.6 * va * q.tz; } }
            const ceil = t.ceilY - 0.1; if (g.pos.y > ceil) { g.pos.y = ceil; if (g.vel.y > 0) g.vel.y *= -0.3; } // ceiling
          }
          const fy = t.walkFloorAt(g.pos.x, g.pos.z); if (fy != null) gy = fy + 0.09;
        } else { const tl = g.tram.worldToWalk(g.pos.x, g.pos.z, this._gtl || (this._gtl = { u: 0, w: 0 })); if (Math.abs(tl.w) < 1.15 && Math.abs(tl.u) < g.tram.interior.uEnd) gy = CONFIG.tram.car.floor + 0.09; } // plancher de la rame
      }
      if (g.pos.y < gy) {
        const impact = Math.abs(g.vel.y);
        g.pos.y = gy; g.vel.y = impact * 0.35; g.vel.x *= 0.6; g.vel.z *= 0.6;
        g.rx *= 0.62; g.ry *= 0.62;
        if (impact > 1.6) {
          const dist = Math.hypot(g.pos.x - this.player.pos.x, g.pos.z - this.player.pos.z);
          if (dist < 28) sfx.grenadeBounce?.(Math.min(1, impact / 11) * Math.max(0.15, 1 - dist / 28));
        }
        if (g.vel.y < 0.6) g.vel.y = 0;
      }
      g.mesh.position.copy(g.pos);
      const spd = Math.hypot(g.vel.x, g.vel.y, g.vel.z);
      if (spd > 0.12) { g.mesh.rotation.x += dt * g.rx; g.mesh.rotation.y += dt * g.ry; }
      if (Number.isNaN(before.x)) g.t = 0;
      if (g.t <= 0) {
        g.led?.material?.dispose?.();
        scene.remove(g.mesh);
        this.grenadesLive.splice(i, 1);
        this.explode(g.pos, CONFIG.grenade.radius, CONFIG.grenade.damage, g.mine ? null : g.owner, 0xff8a2a, allySelf(g));
      }
    }
  },

  // A grenade thrown inside the regional train (v0.81.0) : simulated in the frame of the train (u along, w right, y up), so it flies, bounces
  // and rests in the coach whatever the train does (speed, braking, curves). The throw velocity carries the train speed (player.js, `nade`) :
  // removed at the first step. Walls, ends, ceiling, floor, and the seats / partitions (pushOut, below the seat backs). false : not inside.
  trainGrenadeStep(g, t, dt, G) {
    let L = g.tl;
    if (!L) {
      const tl = t.worldToWalk(g.pos.x, g.pos.z, this._gtl || (this._gtl = { u: 0, w: 0 })), I = t.interior;
      if (tl.w === 99 || Math.abs(tl.w) > t.walkCfg.wall + 0.3 || tl.u < I.u0 - 0.5 || tl.u > I.u1 + 0.5) return false;
      const q = t.frame(tl.u, this._gtf || (this._gtf = {}));
      L = g.tl = { u: tl.u, w: tl.w, y: g.pos.y, vu: g.vel.x * q.tx + g.vel.z * q.tz - t.v, vw: -g.vel.x * q.tz + g.vel.z * q.tx, vy: g.vel.y, p: { u: 0, w: 0 } };
    }
    const I = t.interior, wall = t.walkCfg.wall - 0.12, ceil = t.ceilY - 0.1;
    L.vy -= G * dt; L.u += L.vu * dt; L.w += L.vw * dt; L.y += L.vy * dt;
    const floor = (t.floorAt ? t.floorAt(L.u) : t.floorY) + 0.09; // (raised floors over the bogies)
    if (Math.abs(L.w) > wall) { const sd = Math.sign(L.w); L.w = sd * wall; if (L.vw * sd > 0) L.vw *= -0.6; }
    if (L.u < I.u0 + 0.12) { L.u = I.u0 + 0.12; if (L.vu < 0) L.vu *= -0.6; }
    if (L.u > I.u1 - 0.12) { L.u = I.u1 - 0.12; if (L.vu > 0) L.vu *= -0.6; }
    if (L.y < floor + 1.05) { // seats, partitions, end walls (the gangways and partition doors stay open)
      const p = L.p; p.u = L.u; p.w = L.w;
      if (pushOut(t.walkLists(L.u, false), p, 0.12) > 0) {
        const du = p.u - L.u, dw = p.w - L.w, l = Math.hypot(du, dw) || 1, nu = du / l, nw = dw / l, dot = L.vu * nu + L.vw * nw;
        if (dot < 0) { L.vu -= 1.6 * dot * nu; L.vw -= 1.6 * dot * nw; }
        L.u = p.u; L.w = p.w;
      }
    }
    if (L.y > ceil) { L.y = ceil; if (L.vy > 0) L.vy *= -0.3; }
    if (L.y < floor) {
      const impact = Math.abs(L.vy);
      L.y = floor; L.vy = impact * 0.35; L.vu *= 0.6; L.vw *= 0.6;
      if (impact > 1.6) sfx.grenadeBounce?.(Math.min(1, impact / 11) * 0.8);
      if (L.vy < 0.6) L.vy = 0;
    }
    t.walkToWorld(L.u, L.w, L.y, g.pos);
    g.mesh.position.copy(g.pos);
    if (Math.abs(L.vu) + Math.abs(L.vw) > 0.05 || L.vy) { g.mesh.rotation.x += dt * g.rx; g.mesh.rotation.y += dt * g.ry; }
    return true;
  },

  // Explosion : effets pour tout le monde ; dégâts aux zombies calculés par l'hôte (ou en solo).
  // owner : id du joueur distant à récompenser, null = joueur local.
  // self : dégâts maximaux au joueur local (décroissent avec la distance) ; true = ceux des grenades ; faux = aucun
  // (le M79 et les grenades ne blessent jamais les PV des alliés : seul le lanceur peut subir des dégâts propres). src : origine ('blast').
  explode(pos, radius, damage, owner, color, self = false, src = 'blast') {
    fx.explosion(pos.x, pos.y, pos.z, radius, color);
    const p = this.player;
    const d = Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z);
    sfx.explosion?.(Math.max(0.1, 1 - d / 60));
    if (d < radius * 1.8) p.recoil += 0.04 * (1 - d / (radius * 1.8));
    if (self && d < radius && !p.downed && !p.dead && this.blastExposed(pos, p.pos)) p.hurt((self === true ? CONFIG.grenade.selfDamage : self) * (1 - d / radius), src);
    if (this.isClient) return;
    this.areaDamage(pos, radius, damage, owner);
    this.damageVehiclesInRadius?.(pos, radius, damage); // les motos : 10 % des dégâts infligés aux zombies (hôte)
  },

  // Le souffle d'une explosion en `pos` atteint-il un corps dont les pieds sont en `feet` ? Non si un mur, un plancher ou une rame est entre les deux
  // (rayons du centre vers quelques hauteurs du corps, voir CONFIG.blast : un seul rayon libre suffit). Sans collision (monde de test) : oui.
  blastExposed(pos, feet) {
    if (!world.rayHit) return true;
    const B = CONFIG.blast;
    for (const h of B.probes) {
      const ty = feet.y + h, dx = feet.x - pos.x, dy = ty - (pos.y + B.lift), dz = feet.z - pos.z, d = Math.hypot(dx, dy, dz);
      if (d < B.nudge + 0.05) return true; // (at the very centre)
      const ux = dx / d, uy = dy / d, uz = dz / d, rest = d - B.nudge;
      if (world.rayHit(pos.x + ux * B.nudge, pos.y + B.lift + uy * B.nudge, pos.z + uz * B.nudge, ux, uy, uz, rest, true) >= rest - B.slack) return true;
    }
    return false;
  },

  // Dégâts de zone sur les zombies (hôte / solo) ; les survivants peuvent perdre leurs jambes
  areaDamage(pos, radius, damage, owner) {
    let kills = 0, pts = 0;
    const mult = this.buffs.doublePoints > 0 ? 2 : 1;
    for (const z of this.zombies) {
      if (z.dead || z.spawnT > 0) continue;
      const d = Math.hypot(z.pos.x - pos.x, z.pos.z - pos.z);
      if (d > radius) continue;
      if (Math.abs(z.pos.y + 1 - pos.y) > 2.5) continue; // pas à travers le plafond ou le plancher (z.pos.y = pieds, +1 = torse)
      if (!this.blastExposed(pos, z.pos)) continue; // ni à travers un mur ou une rame
      const dmg = this.buffs.instaKill > 0 && !z.boss ? 999999 : damage * Math.pow(1 - d / radius, 0.6);
      const killed = z.damage(dmg, false, z.isBoss && !z.mini ? { zone: true } : null);
      fx.blood(z.pos.x, 1, z.pos.z, killed);
      if (killed) {
        kills++; pts += 60 * mult;
        if (this.isMultiplayer) this.net?.send({ t: 'z_dead', id: z.id, head: false });
        this.onFinaleKill(z);
        this.maybeDropFuel(z.pos);
        if (z.isAngel) { /* l'Ange tourne hors de la tour : ses points suffisent */ }
      else if (z.isBoss) this.spawnPowerup(z.pos, null, 'max_ammo');
        else if (Math.random() < CONFIG.powerups.dropChance) this.spawnPowerup(z.pos);
      } else {
        pts += 10 * mult;
        if (!z.crawler && Math.random() < CONFIG.zombie.legBlowChance) {
          z.makeCrawler();
          if (this.isMultiplayer) this.net?.send({ t: 'z_crawl', id: z.id });
        }
      }
    }
    if (!pts || owner === false) return; // owner === false : personne à récompenser (moto sans conducteur qui explose)
    if (owner != null) this.net?.send({ t: 'pts', pts, kill: kills > 0, kills }, owner);
    else { this.kills += kills; if (kills) { this.account?.onKill({ count: kills }); sfx.kill(); } this.addPoints(pts); }
  },

  // Impact explosif d'une arme (pistolet à rayons, carreau explosif de l'arbalète) : l'effet est vu par tout le monde,
  // les dégâts sont calculés par l'hôte (un client lui envoie `splash`, l'hôte relaie l'effet aux autres par `boom`)
  splash(point, radius, damage, color = 0x44ff66) {
    fx.explosion(point.x, point.y, point.z, radius, color);
    const pt = { x: point.x, y: point.y, z: point.z };
    if (this.isClient) {
      this.net?.send({ t: 'splash', pt, r: radius, dmg: damage, c: color });
      return;
    }
    this.areaDamage(point, radius, damage, null);
    if (this.isMultiplayer) this.net?.send({ t: 'boom', pt, r: radius, c: color });
  },

  // PHD Flopper : onde explosive aux pieds du joueur à l'atterrissage (Player.onLand). Dégâts aux zombies seulement (aucun aux joueurs) :
  // le joueur calcule les dégâts de la manche, l'hôte les applique et attribue les points (splash), les autres machines montrent l'effet.
  flop(pos) {
    const F = CONFIG.phd;
    this.splash(new THREE.Vector3(pos.x, pos.y, pos.z), F.radius, F.base + F.perRound * Math.max(1, this.round), F.color);
    sfx.explosion?.(0.7);
    this.shake = Math.max(this.shake || 0, 0.45);
  },

  nearStation() {
    const p = this.player.pos;
    for (const s of world.stations || (world.stationPos ? [world.stationPos] : [])) {
      if (s && Math.abs(p.y - (s.y || 0)) <= 2.4 && Math.hypot(p.x - s.x, p.z - s.z) < 3.2) return true;
    }
    return false;
  },

  // Porte verrouillée à portée (n'importe quel point de la barrière)
  nearDoor() {
    if (!world.doors) return null;
    const p = this.player.pos;
    let best = null, bestD = 3.4;
    for (const d of world.doors) {
      if (d.open) continue;
      for (const pt of d.points.length ? d.points : d.hit || []) {
        if (pt.y != null && Math.abs(p.y - pt.y) > 2.4) continue;
        const dist = Math.hypot(p.x - pt.x, p.z - pt.z);
        if (dist < bestD) { bestD = dist; best = d; }
      }
    }
    return best;
  },

  openDoor(id, announce = true) {
    if (!world.openDoor(id)) return;
    const d = world.doors[id];
    sfx.buy();
    // première ouverture de la zone du parking des motos : on l'annonce (le « P » bleu de la carte indique l'endroit)
    const pk = (world.parkings || []).find((q) => !this.parkingSeen?.has(q.zone) && d.opened.includes(q.zone)), firstPark = !!pk;
    if (firstPark) (this.parkingSeen ||= new Set()).add(pk.zone);
    if (announce && d.interior) hud.announce('ESCALIER', 'Accès à l\'étage', 2500);
    else if (announce) {
      if (firstPark) hud.announce(`PARKING ${pk.name.replace(/^Place /, '').toUpperCase()} — ${pk.size} moto${pk.size > 1 ? 's' : ''}`, `Repérez le « P » bleu sur la carte ${game.binds.tag('map')}`, 4500);
      else hud.announce('PORTE OUVERTE', `Accès à ${d.name}`, 2500);
    }
    if (!this.isClient) this.openingBonus(d); // hôte ou solo : le bonus est ensuite annoncé aux clients par pu_spawn
  },

  // Première ouverture d'une zone extérieure (CONFIG.sector.zones[].outer) : un bonus (CONFIG.powerups.openingBonus) apparaît à quelques
  // mètres de la porte, du côté de la nouvelle zone ; une seule fois par zone (même si une autre porte la touche plus tard)
  openingBonus(d) {
    for (const zi of d.opened || []) {
      const Z = CONFIG.sector.zones[zi];
      if (!Z || !Z.outer) continue;
      this.bonusZones ||= new Set();
      if (this.bonusZones.has(zi)) continue;
      this.bonusZones.add(zi);
      const list = CONFIG.powerups.openingBonus, type = list[Math.floor(Math.random() * list.length)];
      // point libre dans la nouvelle zone, entre 3 et 9 m du milieu de la porte, le plus près possible
      const mid = d.points[Math.floor(d.points.length / 2)];
      let spot = null;
      for (let r = 3; r <= 9 && !spot; r += 1.5) {
        for (let a = 0; a < 16 && !spot; a++) {
          const x = mid.x + Math.cos((a / 16) * Math.PI * 2) * r, z = mid.z + Math.sin((a / 16) * Math.PI * 2) * r;
          if (world.zoneOf(x, z) === zi && !world.nav.isBlockedAt(x, z)) spot = { x, z };
        }
      }
      if (!spot) { const c = world.zoneCenters[zi]; spot = c ? { x: c.x, z: c.z } : mid; }
      this.spawnPowerup(new THREE.Vector3(spot.x, 0, spot.z), null, type);
    }
  },

  nearWallWeapon() {
    if (!world.wallWeapons) return null;
    const p = this.player.pos;
    for (const ww of world.wallWeapons) {
      if (Math.abs(p.y - (ww.pos.y || 0)) <= 2.4 && Math.hypot(p.x - ww.pos.x, p.z - ww.pos.z) < 2.8) return ww;
    }
    return null;
  },

  nearDownedTeammate() {
    if (!this.isMultiplayer) return null;
    const p = this.player.pos;
    for (const tm of this.remotes.values()) {
      if ((tm.dead || tm.downed) && Math.hypot(p.x - tm.pos.x, p.z - tm.pos.z) < 2.6) return tm;
    }
    return null;
  },

  // ---------------------------------------------------------- Manches
  startRound() {
    if (world.isCircuitTest) return;
    this.round++;
    this.barrels?.reset(); // the explosive barrels come back
    const r = this.round;
    const countMult = this.isMultiplayer ? 1 + this.remotes.size * 0.75 : 1;
    this.toSpawn = Math.round((4 + r * 3) * countMult);
    this.zombieHealth = this.zombieHealthAt(r) * (this.eternal ? CONFIG.summit.eternal.healthMult : 1); // Nuit éternelle (après l'Aube) : +30 % de vie
    this.zombieSpeed = Math.min(CONFIG.zombie.speedStart + r * CONFIG.zombie.speedPerRound, CONFIG.zombie.speedMax);
    this.spawnTimer = 1;
    hud.setRound(r);
    this.account?.onRoundReached(r);
    sfx.roundStart();
    hud.announce(`MANCHE ${r}`, `${this.toSpawn} zombies`);

    // Réanime le joueur s'il était à terre lors de la manche précédente
    if (this.player.downed || this.player.dead) this.player.revive();
    this.player.grenades = Math.min(CONFIG.grenade.max, this.player.grenades + CONFIG.grenade.perRound);

    if (this.isHost) {
      this.net?.send({ t: 'round_start', r, toSpawn: this.toSpawn });
    }
    if (!this.isClient) this.hostRespawnCheck?.(); // motos détruites : retour au parking (hôte)
    if (!this.isClient) this.maybeSpawnTanner();
  },

  // Maître Tanneur (CONFIG.tanner) : aux manches fromRound, fromRound + every… si l'une de ses zones est ouverte (hôte ou solo)
  maybeSpawnTanner() {
    if (world.isCircuitTest) return false;
    const T = CONFIG.tanner, r = this.round;
    if (!T || r < T.fromRound || (r - T.fromRound) % T.every !== 0 || this.finale || this.zombies.some((z) => z.mini && !z.dead)) return false;
    const open = T.zones.map((n) => world.zoneNames.indexOf(n)).filter((i) => i >= 0 && world.isZoneOpen(i));
    if (!open.length) return false;
    const zi = open[Math.floor(Math.random() * open.length)], zc = world.zoneCenters[zi];
    if (!zc) return false;
    let g = null;
    for (let k = 0; k < 6 && !g; k++) g = world.pickGround?.(zc.x, zc.z, 0, 25 + k * 10);
    const x = g ? g.x : zc.x, zz = g ? g.z : zc.z;
    const np = 1 + this.remotes.size, hp = Math.round(T.healthMult * this.zombieHealthAt(r) * (1 + T.perPlayer * (np - 1)));
    const z = new Tanner(scene, { type: 'ground', pos: new THREE.Vector3(x, 0, zz) }, hp, () => {}, null, { ctx: this.bossCtx });
    z.skipSpawn(); z.pos.set(x, 0, zz); z.ctx = this.bossCtx;
    this.zombies.push(z);
    this.net?.send({ t: 'z_spawn', id: z.id, st: 'ground', fin: 1, boss: 1, tanner: 1, wi: -1, x, z: zz, y: 0, hp, spd: T.speed, crawl: 0, region: 0 });
    const sub = `Il rôde dans ${world.zoneNames[zi]}…`;
    hud.announce('MAÎTRE TANNEUR', sub, 4200);
    if (this.isHost) this.net?.send({ t: 'finale_say', title: 'MAÎTRE TANNEUR', sub, ms: 4200 });
    return true;
  },

  // Barre de vie du Maître Tanneur (la finale a la sienne) : calculée sur l'hôte / en solo, reçue par `mini_info` chez les clients
  updateMiniBar(dt) {
    if (this.isClient) { this.miniBarT = (this.miniBarT || 0) - dt; if (this.miniBarT <= 0) this.miniBar = null; return; }
    const t = this.zombies.find((z) => z.mini && !z.dead);
    this.miniBar = t ? { hp: Math.max(0, Math.round(t.health)), max: t.maxHealth, phase: 1, inv: false, name: t.name, thresholds: [] } : null;
    if (t && this.isMultiplayer) { this.miniT = (this.miniT || 0) - dt; if (this.miniT <= 0) { this.miniT = 0.3; this.net?.send({ t: 'mini_info', hp: this.miniBar.hp, max: this.miniBar.max, name: t.name }); } }
  },

  // Joueur autour duquel apparaît le prochain zombie : poids 1 / (1 + n), n = zombies vivants à moins de spawnBalance.radius m de lui.
  // Des joueurs éloignés les uns des autres se partagent ainsi les zombies au lieu de les voir tous venir sur le même (maxAlive reste fixe).
  spawnTarget(pool) {
    if (pool.length < 2) return pool[0];
    const R = CONFIG.zombie.spawnBalance.radius, wts = pool.map((pl) => {
      let n = 0;
      for (const z of this.zombies) if (!z.dead && Math.hypot(z.pos.x - pl.pos.x, z.pos.z - pl.pos.z) < R) n++;
      return 1 / (1 + n);
    });
    let t = Math.random() * wts.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) { t -= wts[i]; if (t <= 0) return pool[i]; }
    return pool[pool.length - 1];
  },

  pickSpawn() {
    // Les zombies apparaissent autour d'un joueur vivant tiré au hasard (hôte ou coéquipier).
    const alive = [this.player, ...this.remotes.values()].filter((pl) => !pl.dead && !pl.downed);
    const ground = alive.filter((pl) => !pl.xfSafe); // (not around a rider of the transfer tram, v0.83.0)
    const pool = ground.length ? ground : alive.length ? alive : [this.player];
    const pp = this.spawnTarget(pool).pos;
    if (world.pickWindow) {
      if (Math.random() < 0.65) {
        const w = world.pickWindow(pp.x, pp.z, 12, 48, this.time, false, pp.y);
        if (w) { w.busyUntil = this.time + 4; return w; }
      }
      let g = world.pickGround(pp.x, pp.z, 16, 40, false, pp.y);
      if (g) return { type: 'ground', pos: g };
      const w = world.pickWindow(pp.x, pp.z, 10, 60, this.time, true, pp.y);
      if (w) { w.busyUntil = this.time + 4; return w; }
      g = world.pickGround(pp.x, pp.z, 14, 50, true, pp.y);
      if (g) return { type: 'ground', pos: g };

      // Secours : case dégagée dans la zone ouverte la plus PROCHE du joueur (et non l'index 0 !)
      if (world.zoneCenters && world.zoneCenters.length) {
        const sortedZones = [];
        for (let zi = 0; zi < world.zoneCenters.length; zi++) {
          if (world.isZoneOpen?.(zi) && world.zoneCenters[zi]) {
            const zc = world.zoneCenters[zi];
            sortedZones.push({ zi, zc, dist: Math.hypot((zc.x ?? zc[0]) - pp.x, (zc.z ?? zc[1]) - pp.z) });
          }
        }
        sortedZones.sort((a, b) => a.dist - b.dist);
        for (const sz of sortedZones) {
          const zg = world.pickGround(sz.zc.x ?? sz.zc[0], sz.zc.z ?? sz.zc[1], 1, 24, false, pp.y);
          if (zg) return { type: 'ground', pos: zg };
        }
      }
      const ang = Math.random() * Math.PI * 2;
      const d = 16 + Math.random() * 12;
      const safePos = new THREE.Vector3(pp.x + Math.cos(ang) * d, 0, pp.z + Math.sin(ang) * d);
      world.collide?.(safePos, 0.8);
      return { type: 'ground', pos: safePos };
    }
    const wins = world.windowSpawns;
    if (wins && wins.length && Math.random() < 0.65) {
      for (let tries = 0; tries < 25; tries++) {
        const w = wins[Math.floor(Math.random() * wins.length)];
        const d = Math.hypot(w.outside.x - pp.x, w.outside.z - pp.z);
        if (d < 11 || d > 70 || w.busyUntil > this.time) continue;
        w.busyUntil = this.time + 4;
        return w;
      }
    }
    let best = null, bestD = -1;
    for (let i = 0; i < 3; i++) {
      const sp = world.spawnPoints[Math.floor(Math.random() * world.spawnPoints.length)];
      const d = sp.distanceTo(pp);
      if (d > bestD) { bestD = d; best = sp; }
    }
    return { type: 'ground', pos: best.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2)) };
  },

  spawnZombie(extra = false) {
    if (world.isCircuitTest) return null;
    const spawn = this.pickSpawn();
    const Zc = CONFIG.zombie;
    // chevalier de fer : dans la zone de l'Homme de Fer, à partir de la manche fromRound, `chance` de chance, maxAlive en vie
    // au plus. L'hôte tire au sort (z_spawn porte kind) ; le zombie n'est ni coureur ni rampant.
    const IK = Zc.ironKnight, sx0 = spawn.type === 'window' ? spawn.outside.x : spawn.pos.x, sz0 = spawn.type === 'window' ? spawn.outside.z : spawn.pos.z, sy0 = spawn.type === 'window' ? (spawn.outside.y || 0) : (spawn.pos.y || 0);
    const knight = !!IK && this.round >= IK.fromRound && !!world.zoneOf && world.zoneNames[world.zoneOf(sx0, sz0, sy0)] === IK.zone
      && this.zombies.filter((q) => q.ironKnight && !q.dead).length < IK.maxAlive && Math.random() < IK.chance;
    // pestiféré (variante 'bloat') : zones, manche, chance et plafond de CONFIG.zombie.pestilent ; l'hôte tire (z_spawn porte kind)
    const PE = Zc.pestilent;
    const pest = !knight && !!PE && this.round >= PE.fromRound && !!world.zoneOf && PE.zones.includes(world.zoneNames[world.zoneOf(sx0, sz0, sy0)])
      && this.zombies.filter((q) => q.pestilent && !q.dead).length < PE.maxAlive && Math.random() < PE.chance;
    let speed = this.zombieSpeed * (0.85 + Math.random() * 0.3);
    if (!knight && !pest && this.round >= Zc.runnerRound && Math.random() < Zc.runnerChance) speed *= Zc.runnerMult; // coureur
    const onEvent = (name, z) => {
      const d = Math.hypot(z.pos.x - this.player.pos.x, z.pos.z - this.player.pos.z);
      const v = Math.max(0, 1 - d / 45);
      if (name === 'knock') sfx.knock(v);
      else if (name === 'glass') { sfx.glass(v); sfx.groan(Math.min(1, v * 1.4)); }
      else if (name === 'rumble') sfx.rumble(v);
      else if (name === 'emerge') { sfx.dirt(v); sfx.groan(Math.min(1, v * 1.4)); }
    };
    const crawl = !knight && !pest && this.round >= Zc.crawlerRound && Math.random() < Zc.crawlerChance;
    const nm = this.summitFx?.nightHealthMult?.() ?? 1; // cycle jour / nuit : un peu plus de vie la nuit
    const hp = Math.round((knight ? this.zombieHealth * IK.healthMult : pest ? this.zombieHealth * PE.healthMult : this.zombieHealth) * nm);
    const kind = knight ? 'armored' : pest ? 'bloat' : null;
    const z = new Zombie(scene, spawn, hp, speed, onEvent, null, { crawler: crawl, kind });
    z.region = world.regionAt?.(sx0, sz0, sy0) || 0; // station / basement zombies walk on their region's grid
    if (knight) z.ironKnight = true;
    if (pest) z.pestilent = true;
    this.zombies.push(z);
    if (!extra) this.toSpawn--;

    if (this.isHost) {
      const wi = spawn.type === 'window' ? (spawn.index ?? world.windowSpawns.indexOf(spawn)) : -1;
      const sx = spawn.type === 'window' ? spawn.outside.x : spawn.pos.x;
      const sz = spawn.type === 'window' ? spawn.outside.z : spawn.pos.z;
      this.net?.send({
        t: 'z_spawn',
        id: z.id,
        st: spawn.type,
        wi,
        x: sx,
        z: sz,
        ...(sy0 ? { y: sy0 } : null),
        hp: z.health,
        spd: speed, // avant les réductions de vitesse de la variante et du rampant : le client les réapplique dans makeKind / makeCrawler
        crawl: crawl ? 1 : 0,
        kind,
        ...(z.region ? { region: z.region } : null),
      });
    }
  },

  // Position et état du joueur local, envoyés aux autres (20 Hz, et tout de suite après une téléportation)
  sendPlayerState() {
    const p = this.player;
    if (!this.isMultiplayer || !this.net?.connected) return;
    this.net.send({
      t: 'p_state',
      x: Math.round(p.pos.x * 100) / 100,
      y: Math.round(p.pos.y * 100) / 100,
      z: Math.round(p.pos.z * 100) / 100,
      yaw: Math.round(p.yaw * 100) / 100,
      pitch: Math.round(p.pitch * 100) / 100,
      hp: Math.round(p.health),
      downed: p.downed,
      dead: p.dead,
      pts: this.points,
      kills: this.kills,
      hs: this.headshots || 0,
      downs: p.statDowns || 0,
      revs: this.statRevives || 0,
      ping: this.netPing || 0,
      w: p.curW.id,
      pap: p.curW.pap | 0,                                           // niveau du Pack-a-Punch (0 à 3) : couleur et accessoires chez les coéquipiers
      att: p.curW.atts || [],                                        // accessoires aléatoires montés sur l'arme
      nvg: p.nvgOn ? 1 : 0,                                          // lunettes de vision nocturne abaissées
      rl: p.curW.reloading ? 1 : 0,
      ads: p.aiming ? 1 : 0,
      cr: p.crouching ? 1 : 0,
      vt: p.vault ? Math.round(Math.min(1, p.vault.t / p.vault.dur) * 100) / 100 : 0, // progression de l'enjambement (animation des coéquipiers)
      fh: this.fanalHold ? 1 : 0,                                   // Fanal d'Erwin : je maintiens la touche (Acte V)
      mc: p.mc,                                                     // coups de couteau donnés (les coéquipiers animent leur avatar)
      bo: p.downed && !p.dead ? Math.ceil(p.bleedout) : 0,         // secondes avant la mort (à terre)
      rv: this.reviveTarget ? this.reviveTarget.id : null,          // coéquipier que je suis en train de réanimer
      rvl: this.reviveTarget ? Math.round((this.reviveTime() - this.reviveTimer) * 10) / 10 : 0,
      ...(p.onTram ? { vh: p.onTram.v.id, lx: r2(p.onTram.w), ly: r2(p.onTram.y), lz: r2(-p.onTram.u), lyw: r2(Math.atan2(Math.sin(p.yaw - p.onTram.fy), Math.cos(p.yaw - p.onTram.fy))) } : null), // debout dans une rame (v0.40.0) : position dans le repère de la rame (lx : à droite, ly : hauteur, lz : vers l'arrière) et cap relatif
    });
  },

  // ------------------------------------------------------------ États
  reset(resetStats = true) {
    for (const z of this.zombies) z.dispose();
    this.zombies = [];
    for (const e of this.effects) scene.remove(e.obj);
    this.effects = [];
    for (const pu of this.powerups) scene.remove(pu.grp);
    this.powerups = [];
    for (const g of this.grenadesLive) scene.remove(g.mesh);
    this.grenadesLive = [];
    this.resetShells?.();
    this.resetBoxRoll?.();
    this.resetPap?.();
    if (resetStats) this.resetBox();
    if (resetStats) {
      this.finale = null; this.finaleDone = false; this.eternal = false; this.blessed = false; this.freeDoors = false; this.dawnOn = false; this.heliOn = false;
      this.bonusZones?.clear(); this.parkingSeen?.clear(); this.miniBar = null; this.miniBarT = 0;
      world.resetDoors?.();
      this.barricades?.reset?.();
      this.barrels?.reset?.();
      hud.setBanner?.(null); hud.setBossBar?.(null); hud.setFanal?.(null);
    }
    this.heliOn = false;
    hud.el.hud.style.visibility = '';
    hud.el.announce.style.visibility = '';
    hud.el.announce.classList.remove('show');
    for (const tm of this.remotes.values()) { if (tm.group) tm.group.visible = true; }
    this.summitFx?.clear();
    this.perkFx?.reset();
    this.clearBossFx?.();
    fx.clear();

    this.over = false;
    this.time = 0;
    if (resetStats) {
      this.points = this.player?.charStats?.().startPoints ?? CONFIG.player.startPoints;
      this.kills = 0;
      this.headshots = 0;
      this.statRevives = 0;
      if (this.player) this.player.statDowns = 0;
      this.round = 0;
      if (this.started && !world.isCircuitTest) this.account?.beginSession();
    }
    hud.setRound(this.round);
    this.intermission = (!world.isCircuitTest && (this.isHost || !this.isMultiplayer)) ? 2 : 0;
    this.toSpawn = 0;
    this.buffs.instaKill = 0;
    this.buffs.doublePoints = 0;
    this.player.reset();
    if (this.isHost || !this.isMultiplayer) {
      if (resetStats || !this.activeSpawn) this.pickRandomSpawn();
      this.applySpawnPoint(this.activeSpawn, this.mySlot || 0);
    } else if (this.activeSpawn) {
      this.applySpawnPoint(this.activeSpawn, this.mySlot || 1);
    }
    this.resetVehicles?.();
    this.resetTransfer?.();
    this.introReset?.(); // train intro (v0.81.0) : starts when the start spot is the intro's, otherwise the train is parked
    this.onCircuitReset?.();
  },

  pickRandomSpawn() {
    if (this.startArea === 'gare' && world.gare) { this.activeSpawn = world.gare.start; return this.activeSpawn; } // départ « Gare Centrale » (menu)
    if (this.startArea === 'intro' && this.introSpawn) { this.activeSpawn = this.introSpawn; return this.activeSpawn; } // départ « Train » (v0.81.0, intro.js)
    const pool = world.isCircuitTest ? world.spawnPoints : CONFIG.spawnPoints;
    if (!pool?.length) return null;
    const sp = pool[Math.floor(Math.random() * pool.length)];
    this.activeSpawn = sp;
    return sp;
  },

  applySpawnPoint(sp, slot = 0) {
    if (!sp) return;
    this.activeSpawn = sp;
    const yaw = sp.yaw || 0;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const isCoop = this.isMultiplayer || this.remotes.size > 0;
    const side = isCoop ? (slot === 0 ? -0.8 : (slot === 1 ? 0.8 : (slot - 0.5) * 1.2)) : 0;
    let px = sp.x + rx * side;
    let pz = sp.z + rz * side;
    // garde-fou : un point de départ pris dans un mur ou un bâtiment (case bloquée de la grille) est ramené sur la case libre la plus proche,
    // à défaut au départ de la carte, pour ne jamais apparaître enfermé
    const nav = world.navAt ? world.navAt(px, pz) : world.nav; // the station has its own grid
    if (nav && nav.isBlockedAt?.(px, pz)) {
      const f = nav.nearestFree(px, pz, 40); // [ix, iz] (rayon en cases)
      if (f) { px = nav.worldX(f[0]); pz = nav.worldZ(f[1]); } else { px = world.startPos.x; pz = world.startPos.z; }
    }

    if (this.player) {
      this.player.pos.set(px, 0, pz);
      this.player.vel.set(0, 0, 0);
      this.player.yaw = yaw;
      this.player.pitch = 0;
      this.player.camera?.rotation.set(0, yaw, 0);
    }

    let zi = world.zoneNames ? world.zoneNames.indexOf(sp.zone) : -1;
    if (zi < 0 && world.zoneOf) zi = world.zoneOf(sp.x, sp.z);
    if (zi >= 0) {
      this.spawnZoneIndex = zi;
      world.setZoneOpen?.(zi, true);

      if (world.doors) {
        for (const d of world.doors) {
          if (d.basePrice == null) d.basePrice = d.price;
          d.price = d.basePrice;
          if ((d.a === zi || d.b === zi) && !d.portal && !d.interior && d.price > 750) {
            d.price = 750;
          }
        }
      }

      if (world.boxes?.length) {
        let bIdx = world.boxes.findIndex((b) => b.zone === zi);
        if (bIdx < 0 && sp.area) bIdx = world.boxes.findIndex((b) => CONFIG.sector.zones[b.zone]?.pocket === sp.area); // station start : the station's box
        if (bIdx >= 0) world.setActiveBox?.(bIdx);
      }
    }

    for (const rp of this.remotes.values()) {
      const rSide = rp.slot === 0 ? -0.8 : (rp.slot === 1 ? 0.8 : (rp.slot - 0.5) * 1.2);
      rp.pos.set(sp.x + rx * rSide, 0, sp.z + rz * rSide);
      rp.yaw = yaw;
    }

    if (!sp.intro && this.started) hud.announce('ZONE DE DÉPART', sp.name.toUpperCase(), 3500); // (the train intro has its own title card)
  },

  gameOver() {
    if (world.isCircuitTest || this.over) return;
    this.over = true;
    this.player.releaseInputs();
    this.ui?.closeOverlays();
    document.exitPointerLock();
    hud.prompt(null);

    const xpHtml = this.account?.finishMatch({
      victory: false, round: this.round, kills: this.kills, headshots: this.headshots || 0,
      revives: this.statRevives || 0, points: this.points, duration: Math.round(this.time), multiplayer: this.isMultiplayer,
    }) || '';
    const btnLabel = (this.isHost || !this.isMultiplayer) ? 'REJOUER' : null;
    const subtitle = ((this.isHost || !this.isMultiplayer)
      ? `Vous avez survécu jusqu'à la <b style="color:#fff">manche ${this.round}</b><br>${this.kills} zombies tués`
      : `Vous avez survécu jusqu'à la <b style="color:#fff">manche ${this.round}</b><br>En attente que l'hôte relance…`) + xpHtml;

    hud.showOverlay('ÉQUIPE ÉLIMINÉE', subtitle, btnLabel);

    if (this.isHost) {
      this.net?.send({ t: 'game_over', round: this.round, kills: this.kills });
    }
  },

  exitToMenu(noticeTitle = null, noticeText = null) {
    if (this.net) {
      try { if (this.net.connected) this.net.send({ t: 'leave' }); } catch {}
      this.net.close();
      this.net = null;
    }
    for (const id of [...this.remotes.keys()]) removeRemote(id);
    this.isMultiplayer = false;
    this.isHost = true;
    this.isClient = false;
    this.roomCode = null;
    this.started = false;
    this.playing = false;
    this.over = false;
    this.activeSpawn = null;
    this.netPing = null;
    this.syncCircuitButtons?.();
    this.ui?.closeOverlays();
    this.ui?.showBanner(false);
    this.player.releaseInputs();
    if (document.pointerLockElement) document.exitPointerLock();
    hud.setRoomBadge(null);
    hud.setTeammates([]);
    hud.prompt(null);
    hud.setVehicle(null);
    hud.setMark?.(null);
    hud.el.lobbyBox?.classList.add('hidden');
    if (hud.el.lobbyPlayers) hud.el.lobbyPlayers.innerHTML = '';
    if (hud.el.lobbyStatus) hud.el.lobbyStatus.innerHTML = '';
    hud.el.btnStartGame?.classList.add('hidden');
    this.reset(true);
    hud.showMenu(
      noticeTitle || (world.isCircuitTest ? 'STRASBOURG RING' : 'ZOMBIE SURVIVAL'),
      noticeText || (world.isCircuitTest ? `${world.mapName}<br>Circuit d’essai en libre circulation, sans zombies.` : `${world.mapName}<br>Survivez seul ou en coopération.`)
    );
    if (noticeTitle) hud.showPanel('menuPanel');
  },

  // ----------------------------------------------------- Boucle de jeu
  updateCircuit(dt) {
    this.time += dt;
    const p = this.player;
    this.player.active = this.playing;
    this.updateVehicles(dt);
    p.update(dt, this.time);
    world.setLocalArea?.(world.areaOf(p.pos.x, p.pos.z));
    world.update?.(p.pos.x, p.pos.z, dt, p.pos.y);
    RemotePlayer.tick(dt);
    for (const tm of this.remotes.values()) tm.update(dt, this.view);
    fx.update(dt);
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.shrink) e.obj.scale.setScalar(Math.max(0.01, e.life / e.max));
      if (e.life <= 0) {
        scene.remove(e.obj);
        e.obj.geometry.dispose();
        if (!e.sharedMat) e.obj.material.dispose();
        this.effects.splice(i, 1);
      }
    }
    moon.target.position.set(Math.round(p.pos.x), 0, Math.round(p.pos.z));
    moon.position.copy(moon.target.position).add(MOON_OFFSET);

    // Vehicle state is synchronized by installVehicles; only the player/ping share this branch.
    if (this.isMultiplayer && this.net?.connected) {
      this.netTimer -= dt;
      if (this.netTimer <= 0) { this.netTimer = 0.05; this.sendPlayerState(); }
      this.pingTimer = (this.pingTimer || 0) - dt;
      if (this.pingTimer <= 0) {
        this.pingTimer = 2;
        if (this.net.isHost) this.netPing = 0;
        else this.net.send({ t: 'ping', t0: performance.now() }, this.net.id);
      }
    }

    hud.drawRadar(p, [], [], [...this.remotes.values()]);
    hud.drawMap(world, p, [...this.remotes.values()], this.isMultiplayer ? slotColor(this.mySlot) : '#66ff99');
    if (world.zoneOf) hud.setZone(world.zoneNames[world.zoneOf(p.pos.x, p.pos.z, p.pos.y)]);
    hud.setVehicle(p.vehicle ? p.vehicle.v.hudInfo() : null);
    if (this.isMultiplayer) {
      const teamList = [{ name: this.playerName, points: 0, health: p.health, dead: false, color: slotColor(this.mySlot) }];
      for (const r of this.remotes.values()) teamList.push({ name: r.name, points: 0, health: r.health, dead: false, color: r.color });
      hud.setTeammates(teamList);
    }
    let promptText = null;
    if (p.vehicle) {
      const B = game.binds, kE = B.tag('interact');
      promptText = p.vehicle.seat === 0
        ? `${B.moveLabel()} : conduire · ${B.tag('jump')} : frein · ${B.tag('vehicleView')} : vue · ${kE} : descendre`
        : `${kE} : descendre`;
    } else {
      const np = this.nearPump(), nv = this.nearVehicle();
      if (np) promptText = this.pumpPrompt(np);
      else if (nv) promptText = this.vehiclePrompt(nv);
    }
    hud.prompt(promptText);
    this.onCircuitTick?.(dt);
  },

  update(dt) {
    if (world.isCircuitTest) { this.updateCircuit(dt); return; }
    this.time += dt;
    const p = this.player;

    // Le joueur local n'est contrôlable que si le pointer lock est actif
    this.player.active = this.playing;
    this.updateVehicles(dt);
    this.updateTransfer?.(dt); // tram transfer (v0.79.0) : decor car, ride, fade, teleport
    this.updateIntro?.(dt);    // train intro (v0.81.0) : clock, train pose, doors, announcements, skip
    this.updateRide?.(dt);     // zombies of the ride (v0.82.0) : spawns, roof, roadkills, removals
    this.updateTrain?.(dt);    // regional train (v0.80.0) : LED flicker
    p.update(dt, this.time);
    world.setLocalArea?.(world.areaOf(p.pos.x, p.pos.z)); // only the local player's area is drawn (island or station)
    this.summitFx?.cameraStep(dt); // vue orbitale de l'Aube : prend la caméra après le joueur
    this.summitFx?.step(dt);
    this.perkFx?.update(dt);
    this.unstick?.update(dt);
    this.barricades?.flush(dt); // plank debris, host batches of plank changes
    this.barrels?.flush(dt);    // chain reaction of the explosive barrels

    // Mise à jour des coéquipiers
    RemotePlayer.tick(dt);
    for (const tm of this.remotes.values()) tm.update(dt, this.view);

    // Buffs temporaires
    if (this.buffs.instaKill > 0) this.buffs.instaKill = Math.max(0, this.buffs.instaKill - dt);
    if (this.buffs.doublePoints > 0) this.buffs.doublePoints = Math.max(0, this.buffs.doublePoints - dt);

    world.update?.(p.pos.x, p.pos.z, dt, p.pos.y);
    this.tiles?.update(dt); // streamed world tiles around the local camera (tiles.js, visual only)

    // Lumière de lune suivant le joueur
    moon.target.position.set(Math.round(p.pos.x), 0, Math.round(p.pos.z));
    moon.position.copy(moon.target.position).add(MOON_OFFSET);

    // Pathfinding / champ de flux multi-joueurs (Hôte ou Solo uniquement)
    // (calculé par tranches à chaque image sur toute la carte, uniquement vers les joueurs debout)
    this.updateLevels(dt);
    if (world.nav && (this.isHost || !this.isMultiplayer)) {
      const targets = [p, ...this.remotes.values()].filter((pl) => !pl.dead && !pl.downed && !pl.xfSafe); // (riders of the transfer tram : nobody chases them, v0.83.0)
      if (targets.length) {
        const gt = [...this.fieldTargets(0, targets)];
        if (world.lure) gt.push({ x: world.lure.x, z: world.lure.z }); // gong du tram : le champ de flux a une cible de plus (les zombies à moins de 50 m)
        if (gt.length) {
          if (world.nav.updateField) {
            // champ borné autour des joueurs (CONFIG.zombie.flow), relancé au plus toutes les `interval` s une fois fini
            const F = CONFIG.zombie.flow, nv = world.nav;
            this.flowCool = (this.flowCool ?? 0) - dt;
            if (nv.job || this.flowCool <= 0) {
              nv.updateField(gt, F.budget, Math.round((F.range / nv.cell) * 10));
              if (!nv.job) this.flowCool = F.interval;
            }
          } else {
            this.navTimer = (this.navTimer ?? 0) - dt;
            if (this.navTimer <= 0) { world.nav.computeField(gt); this.navTimer = 0.15; }
          }
        }
        this.updateRegionFields(dt, targets);
      }
      this.relocateZombies(dt, targets);
    }
    this.updateGrenades(dt);
    this.updateShells(dt);
    this.updateBoxRoll(dt);
    this.updatePap(dt);
    this.updateBoxMove(dt);

    this.updateMiniBar(dt);
    this.updateFinale(dt);

    // Gestion des manches (Hôte ou Solo UNIQUEMENT) — en pause pendant l'Heure du Jugement
    if ((this.isHost || !this.isMultiplayer) && !this.finale) {
      const alive = this.zombies.filter((z) => !z.dead).length;
      if (this.toSpawn > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && alive < CONFIG.zombie.maxAlive) {
          this.spawnZombie();
          this.spawnTimer = Math.max(0.4, 2 - this.round * 0.1);
        }
      } else if (alive === 0 && this.round > 0 && this.intermission <= 0) {
        this.intermission = 6;
        sfx.roundEnd();
        hud.announce('MANCHE TERMINÉE', 'La prochaine arrive…', 4000);
        if (this.isHost) this.net?.send({ t: 'round_end' });
      }
      if (this.intermission > 0 && !this.introBlocksRound?.()) { // (no round during the train intro : intro.js starts round 1 after the stop)
        this.intermission -= dt;
        if (this.intermission <= 0) this.startRound();
      }
    }

    // Zombies
    const targets = [p, ...this.remotes.values()];
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      z.update(dt, targets, this.zombies, world);
      if (z.dead && z.deathT > 4) { z.dispose(); this.zombies.splice(i, 1); continue; }
      if (!z.dead && z.spawnT <= 0) {
        z.groanT -= dt;
        if (z.groanT <= 0) {
          z.groanT = 4 + Math.random() * 6;
          const d = Math.hypot(z.pos.x - p.pos.x, z.pos.z - p.pos.z);
          sfx.groan(Math.max(0, 1 - d / 30), z.variant);
        }
      }
    }

    // Power-ups sur le sol
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pu = this.powerups[i];
      pu.life -= dt;
      pu.grp.rotation.y += dt * 2.8;
      pu.grp.position.y = pu.baseY + Math.sin(this.time * 3) * 0.12;

      if (!pu.pending && pu.life < 6) pu.grp.visible = Math.floor(pu.life * 6) % 2 === 0;

      // Ramassage par le joueur local
      const d = Math.hypot(p.pos.x - pu.grp.position.x, p.pos.z - pu.grp.position.z);
      if (d < 1.85 && Math.abs(p.pos.y + 0.9 - pu.baseY) < 2.2) { // (même étage : un bonus tombé sur la terrasse ne se ramasse pas depuis la rue)
        if (this.isClient) {
          if (!pu.pending) { pu.pending = true; this.net?.send({ t: 'pu_pickup', id: pu.id }); }
          pu.grp.visible = false;
          continue;
        }
        this.collectPowerup(pu);
        scene.remove(pu.grp);
        this.powerups.splice(i, 1);
        continue;
      }

      if (pu.life <= 0) {
        scene.remove(pu.grp);
        this.powerups.splice(i, 1);
      }
    }

    fx.update(dt);

    // Effets visuels
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      if (e.shrink) e.obj.scale.setScalar(Math.max(0.01, e.life / e.max));
      if (e.life <= 0) {
        scene.remove(e.obj);
        e.obj.geometry.dispose();
        if (!e.sharedMat) e.obj.material.dispose();
        this.effects.splice(i, 1);
      }
    }

    // Réanimation en continu (touche E maintenue par un joueur vivant)
    const downedTeammate = this.nearDownedTeammate();
    if (downedTeammate && !p.downed && !p.dead && game.binds.down('interact', p.keys)) {
      this.reviveTarget = downedTeammate;
      this.reviveTimer += dt;
      if (this.reviveTimer >= this.reviveTime()) {
        this.reviveTimer = 0;
        this.reviveTarget = null;
        this.statRevives = (this.statRevives || 0) + 1;
        this.account?.onRevive();
        this.addPoints(250, 'bonus');
        hud.announce('RÉANIMATION !', '+250 points', 2000);
        if (this.isHost) {
          downedTeammate.dead = false;
          downedTeammate.downed = false;
          downedTeammate.health = 50;
          this.net?.send({ t: 'revive', id: downedTeammate.id });
        } else {
          this.net?.send({ t: 'revive_req', id: downedTeammate.id });
        }
      }
    } else {
      this.reviveTimer = 0;
      this.reviveTarget = null;
    }

    // ----------------- Synchronisation réseau (20 Hz)
    if (this.isMultiplayer && this.net?.connected) {
      this.netTimer -= dt;
      if (this.netTimer <= 0) {
        this.netTimer = 0.05; // 20 fois par seconde

        this.sendPlayerState(); // position et état du joueur local

        // L'hôte envoie la position et l'état de tous les zombies
        if (this.isHost && this.zombies.length > 0) {
          const zdata = [];
          for (const z of this.zombies) {
            const row = [
              z.id,
              Math.round(z.pos.x * 100) / 100,
              Math.round(z.pos.z * 100) / 100,
              Math.round(z.yaw * 100) / 100,
              z.attacking ? 1 : 0,
              Math.round(z.pos.y * 100) / 100,
              z.isBoss ? z.bs : 0,
              z.isBoss && z.state === 'hidden' ? 1 : 0,
            ];
            zdata.push(z.onTrain && this.rideTick ? this.rideTick(z, row) : row); // in the train frame (v0.82.0) : + tu, tw, ty, ryw, st, k
          }
          this.net?.send({ t: 'z_tick', z: zdata });
        }
      }

      // Mesure du ping (toutes les 2 secondes en multijoueur)
      this.pingTimer = (this.pingTimer || 0) - dt;
      if (this.pingTimer <= 0) {
        this.pingTimer = 2.0;
        if (this.net.isHost) {
          this.netPing = 0;
        } else {
          this.net.send({ t: 'ping', t0: performance.now() }, this.net.id);
        }
      }
    }

    // Radar tactique
    const pois = (world.stations || [world.stationPos]).map((s) => ({ x: s.x, z: s.z, color: '#33ff77' }));
    if (world.doors) {
      for (const d of world.doors) if (!d.open) for (const pt of d.points) pois.push({ x: pt.x, z: pt.z, color: '#ff5533' });
    }
    if (world.wallWeapons) {
      for (const ww of world.wallWeapons) pois.push({ x: ww.pos.x, z: ww.pos.z, color: '#ffaa33' });
    }
    if (world.machines) {
      for (const m of world.machines) if (m.type === 'nvg') pois.push({ x: m.pos.x, z: m.pos.z, color: '#39ff6a' });
    }
    hud.drawRadar(p, this.zombies, pois, [...this.remotes.values()]);

    // HUD
    const curW = p.curW;
    const curCfg = p.curCfg;
    hud.setHealth(p.health, p.maxHealth);
    hud.setNades(p.grenades);
    hud.setPerks(p.perks, CONFIG.perks);
    this.updateTeamMarks();
    if (world.zoneOf) hud.setZone(world.zoneNames[world.zoneOf(p.pos.x, p.pos.z, p.pos.y)]);
    hud.drawMap(world, p, [...this.remotes.values()], this.isMultiplayer ? slotColor(this.mySlot) : '#66ff99');
    hud.setAmmo(curW.ammo, curW.reserve, curW.reloading, curCfg.gl ? curW.gl : undefined);
    hud.setPoints(this.points);
    hud.setInventory(p.inventory, p.weaponIdx);
    hud.setPowerups(this.buffs);

    // Liste des coéquipiers
    if (this.isMultiplayer) {
      const teamList = [{ name: this.playerName, points: this.points, health: p.health, dead: p.downed || p.dead, color: slotColor(game.mySlot) }];
      for (const r of this.remotes.values()) {
        teamList.push({ name: r.name, points: r.points, health: r.health, dead: r.dead || r.downed, color: r.color });
      }
      hud.setTeammates(teamList);
    }

    // Prompt contextuel
    let promptText = null;
    this.barActive = false;
    hud.setVehicle(p.vehicle ? p.vehicle.v.hudInfo() : null); // tableau de bord complet (compte-tours, vitesse, rapport, PV, essence)
    if (p.vehicle) {
      const B = game.binds, kE = B.tag('interact');
      if (p.vehicle.v.isTram) promptText = this.tramRideHint(p.vehicle.v, p.vehicle.seat);
      else if (p.vehicle.v.state === 'burning') promptText = `SAUTEZ ! ${kE}`;
      else if (p.vehicle.seat === 0) {
        if (p.vehicle.v.hasTank) {
          const isMan = !!settings.manualGearbox;
          const kMode = B.tag('gearMode'), kUp = B.tag('gearUp'), kDn = B.tag('gearDown');
          promptText = isMan
            ? `${kUp}/${kDn} Rapports +/- · ${kMode} Boîte Auto · ${kE} Descendre`
            : `${kMode} Boîte Manuelle · ${kUp}/${kDn} Rapports · ${kE} Descendre`;
        } else {
          promptText = `${kE} Descendre`;
        }
      } else {
        promptText = `${kE} Descendre · clic gauche : tirer`;
      }
    } else if (downedTeammate) {
      const left = Math.max(0, this.reviveTime() - this.reviveTimer).toFixed(1);
      promptText = `${game.binds.tag('interact')} Maintenir pour réanimer ${downedTeammate.name} (${left}s)`;
    } else if (this.nearStation()) {
      promptText = curW.reserve >= curCfg.maxReserve
        ? 'Munitions au maximum'
        : `${game.binds.tag('interact')} Munitions ${curCfg.name} (${curCfg.ammoPrice} pts)`;
      if (this.barricades && !this.barricades.kit) promptText += ` · ${this.barricades.deployPrompt()}`;
    } else if (this.nearMachine()) {
      promptText = this.machinePrompt(this.nearMachine());
    } else if (this.nearWallWeapon()) {
      const ww = this.nearWallWeapon();
      const wState = p.inventory.find((w) => w.id === ww.id);
      if (wState) {
        const price = ww.ammoPrice * papAmmoMult(wState.pap);
        promptText = wState.reserve >= p.statsOf(wState).maxReserve
          ? `${ww.name} (Munitions pleines)`
          : `${game.binds.tag('interact')} Munitions ${ww.name} (${price} pts)`;
      } else {
        const full = p.inventory.length >= p.maxWeapons;
        promptText = `${game.binds.tag('interact')} Acheter ${ww.name} (${ww.price} pts)${full ? ' — remplace l’arme en main' : ''}`;
      }
    } else if (this.nearPump()) {
      promptText = this.pumpPrompt(this.nearPump());
    } else if (this.nearSubstation?.()) {
      promptText = this.substationPrompt();
    } else if (this.nearBridge?.()) {
      promptText = this.bridgePrompt();
    } else if (this.nearTransfer?.()) {
      promptText = this.transferPrompt();
    } else if (this.nearVehicle()) {
      promptText = this.vehiclePrompt(this.nearVehicle());
    } else if (this.nearCrate()) {
      promptText = this.crateLeft(this.nearCrate()) ? `${game.binds.tag('interact')} Caisse de munitions (gratuit, une fois par manche)` : 'Caisse de munitions — vide jusqu\'à la prochaine manche';
    } else if ((this.barTarget = this.barricades?.nearest(p.pos.x, p.pos.z)) && this.barTarget.n < this.barTarget.max) {
      this.barActive = true;
      promptText = this.barricades.capReached() ? `${game.binds.tag('interact')} Maintenir : réparer la barricade — Plafond de réparation atteint` : `${game.binds.tag('interact')} Maintenir : réparer la barricade (+${CONFIG.barricades.repair.points})`;
    } else if (this.nearDoor()) {
      const d = this.nearDoor(), here = world.zoneOf(this.player.pos.x, this.player.pos.z, this.player.pos.y);
      const to = here === d.a ? d.b : here === d.b ? d.a : d.toZone; // la zone de l'autre côté de la barrière
      promptText = d.interior ? `${game.binds.tag('interact')} Porte de l'escalier — ${this.freeDoors ? 'gratuit' : `${d.price} pts`}` : `${game.binds.tag('interact')} Ouvrir la porte vers ${world.zoneNames[to]} (${this.freeDoors ? 'gratuit' : `${d.price} pts`})`;
    }
    if (!promptText && p.onTram && !p.vehicle) promptText = this.tramWalkHint(p.onTram.v); // debout dans la rame
    const fanalPrompt = this.fanalPrompt?.();
    if (fanalPrompt && !p.vehicle) promptText = fanalPrompt;
    if (!promptText && this.barricades?.kit) promptText = this.barricades.placePrompt();
    if (!promptText && p.vaultReady && !p.vault) promptText = `${game.binds.tag('jump')} Enjamber`;
    if (this.barricades) { this.barricades.target = this.barTarget; this.barricades.hold(dt, this.barActive && !p.dead && !p.downed && game.binds.down('interact', p.keys)); }
    hud.prompt(promptText);
  },
};

sfx.setVolume(settings.volume);
sfx.setMusicVolume(settings.music);
game.gfx = gfx;
game.player = new Player(camera, scene, world, game);
hud.setWeapon(game.player.curCfg.name, game.player.curCfg.caliber);
installKeybinds(game, { hud }); // game.binds : touches modifiables (Options > Touches)
gfx.attach(game, { world }); // ciel, torche, reflets d'ambiance, ombres de contact (graphics.js)
if (IS_CIRCUIT) applyCircuitDaylight({ scene, world, hemi, moon, moonOffset: MOON_OFFSET, gfx, brightness: settings.brightness });
installVehicles(game, { world, scene, hud, sfx });
if (IS_CIRCUIT) {
  game.rides = () => [...game.vehicles];
  game.rideById = (id) => game.vehicles[id];
}
installCircuitMode(game, { world, hud });
installUnstick(game, { world, hud, sfx });
if (!IS_CIRCUIT) {
  installMachineFx(game, { world, hud, sfx, fx });
  installPerkFx(game, { scene, fx, hud, sfx }); // neuf atouts supplémentaires (perkFx.js)
  installSummit(game, { world, scene, hud, sfx, fx, hemi, moon, moonOffset: MOON_OFFSET, camera }); // Acte V : faisceau, Fanal, ciel de l'Aube, vue orbitale
  installFinale(game, { world, scene, hud, sfx, fx });
  if (webgpuMod) gfx.webgpu = webgpuMod.initWebGPUScene({ renderer, scene, camera, world });
  installTram(game, { world, scene, hud, sfx });
  installTramWalk(game, { world, hud, sfx }); // intérieur praticable de la rame (v0.40.0)
  installTrain(game, { world, hud }); // regional train parked at quai 1 of the station (v0.80.0) : walk frame, zombies boarding
  installIntro(game, { world, hud, sfx }); // train intro (v0.81.0) : the ride into the station, then round 1
  installAmbience(game, { world, sfx }); // city / station background sound by area and night (ambience.js)
  installRideZombies(game, { world, scene, sfx }); // zombies of the train ride (v0.82.0) : trackside, breaches at the windows, the gangway
  installLauncher(game, { world, scene, fx });
  installModMenu(game, { world, hud, sfx });
  installGunsmith(game, { hud, sfx });
  installBarricades(game, { scene, world, hud, sfx }); // window barricades of the key buildings (barricades.js)
  installBarrels(game, { scene, world, sfx }); // explosive barrels next to them (barrels.js)
  installTransfer(game, { world, hud, sfx, scene }); // tram Gare Centrale <-> Homme de Fer (v0.79.0)
  installBridge(game, { world, hud, sfx }); // gate + bridge to the Krutenau district (district/bridge.js)
  installTiles(game, { world, scene, camera }); // world tiles outside the island core, streamed around the local camera (step B, tiles.js)
}
RemotePlayer.rideOf = (id) => game.rideById?.(id) || game.vehicles?.[id]; // coéquipiers debout dans une rame : leur position est dans le repère de la rame
const START_LABELS = {
  intro: 'TGV inOui 9572 — arrivée en gare (intro)',
  gare: 'Gare Centrale (quai 1)',
  island: 'Grande Île — lieu aléatoire',
};
let portraitUrls = [];
let previewCharIdx = game.charPref;
let charCards = [];
const fmtPct = (m) => {
  const d = Math.round((m - 1) * 100);
  return d === 0 ? 'Base' : `${d > 0 ? '+' : ''}${d}%`;
};
const fmtReload = (m) => {
  const d = Math.round((1 - m) * 100);
  return d === 0 ? 'Base' : `+${d}%`;
};
const renderCharDetail = (idx) => {
  const box = document.getElementById('charDetail');
  if (!box) return;
  const ch = charOf(idx);
  const st = charStatsOf(idx);
  const info = game.account ? game.account.levelInfo() : { level: 1, totalXp: 0 };
  const unlocked = isCharUnlocked(idx, info.level, !!game.unlockAllChars);
  const isSel = idx === game.charPref;

  const chips = [
    { k: 'PV MAX', v: `${st.maxHealth}`, hi: st.maxHealth > CONFIG.player.maxHealth },
    { k: 'DÉGÂTS', v: fmtPct(st.dmgMult), hi: st.dmgMult > 1 },
    { k: 'VITESSE', v: fmtPct(st.speedMult), hi: st.speedMult > 1 },
    { k: 'RECHARG.', v: fmtReload(st.reloadMult), hi: st.reloadMult < 1 },
    { k: 'CADENCE', v: fmtPct(st.fireRateMult), hi: st.fireRateMult > 1 },
    { k: 'TIR TÊTE', v: fmtPct(st.headMult), hi: st.headMult > 1 },
    { k: 'RÉGÉN.', v: st.regenRateMult > 1 ? `+${Math.round((st.regenRateMult - 1) * 100)}%` : 'Base', hi: st.regenRateMult > 1 },
    { k: 'PTS DÉPART', v: `${st.startPoints}`, hi: st.startPoints > CONFIG.player.startPoints },
  ];
  if (st.pointsMult > 1) chips.push({ k: 'GAINS PTS', v: fmtPct(st.pointsMult), hi: true });
  if (st.reserveMult > 1) chips.push({ k: 'MUNITIONS', v: fmtPct(st.reserveMult), hi: true });
  if (st.meleeMult > 1) chips.push({ k: 'MÊLÉE', v: fmtPct(st.meleeMult), hi: true });
  if (st.extraGrenades > 0) chips.push({ k: 'GRENADES', v: `+${st.extraGrenades}`, hi: true });

  let lockBar = '';
  if (!unlocked) {
    const reqTotal = totalXpForLevel(st.unlockLevel);
    const curTotal = info.totalXp || 0;
    const remain = Math.max(0, reqTotal - curTotal);
    const pct = reqTotal > 0 ? Math.min(100, Math.round((curTotal / reqTotal) * 100)) : 0;
    lockBar = `<div class="char-lock-info">`
      + `<div class="char-lock-row"><b>🔒 Verrouillé — Niveau ${st.unlockLevel} requis</b><span>Encore ${remain.toLocaleString('fr-FR')} XP (${pct}%)</span></div>`
      + `<div class="char-lock-bar"><i style="width:${pct}%"></i></div>`
      + `</div>`;
  }

  const badge = isSel
    ? '<span class="cd-status sel">✓ ÉQUIPÉ</span>'
    : unlocked
      ? '<span class="cd-status ok">✓ DÉBLOQUÉ</span>'
      : `<span class="cd-status locked">🔒 NIV. ${st.unlockLevel}</span>`;

  box.style.setProperty('--cc', ch.accent);
  box.innerHTML = `
    <div class="cd-head">
      <div>
        <b style="color:${ch.accent}">${ch.name}</b>
        <span class="cd-role">${ch.role} · Palier ${st.tier}/8</span>
        <span class="cd-pwr">⚡ ${st.power}</span>
      </div>
      ${badge}
    </div>
    <div class="cd-trait">${st.trait}</div>
    <div class="cd-grid">
      ${chips.map((c) => `<div class="cd-stat ${c.hi ? 'hi' : ''}"><span>${c.k}</span><b>${c.v}</b></div>`).join('')}
    </div>
    ${lockBar}
  `;
};

const syncTitleLoadout = () => {
  const ch = charOf(game.charPref);
  const st = charStatsOf(game.charPref);
  const nameEl = document.getElementById('titleCharName');
  const statsEl = document.getElementById('titleCharStats');
  const startEl = document.getElementById('titleStartLabel');
  const imgEl = document.getElementById('titleCharImg');
  if (nameEl && ch) {
    nameEl.textContent = `${ch.name} · ${ch.role} · ⚡ ${st.power}`;
    nameEl.style.color = ch.accent || '#fff';
  }
  if (statsEl) {
    const info = game.account ? game.account.levelInfo() : { level: 1 };
    const unlockedCount = CHARACTERS.filter((_, i) => isCharUnlocked(i, info.level, !!game.unlockAllChars)).length;
    const parts = [`❤ ${st.maxHealth} PV`];
    if (st.dmgMult > 1) parts.push(`💥 +${Math.round((st.dmgMult - 1) * 100)}%`);
    if (st.speedMult > 1) parts.push(`🏃 +${Math.round((st.speedMult - 1) * 100)}%`);
    if (st.pointsMult > 1) parts.push(`🪙 +${Math.round((st.pointsMult - 1) * 100)}%`);
    parts.push(`👥 ${unlockedCount}/${CHARACTERS.length}`);
    statsEl.textContent = parts.join(' · ');
  }
  if (startEl) startEl.textContent = `Départ : ${START_LABELS[game.startArea] || START_LABELS.island}`;
  if (imgEl && portraitUrls[game.charPref]) imgEl.src = portraitUrls[game.charPref];
};

game.refreshCharacters = () => {
  const info = game.account ? game.account.levelInfo() : { level: 1 };
  if (!isCharUnlocked(game.charPref, info.level, !!game.unlockAllChars)) {
    game.charPref = 0;
    try { localStorage.setItem('zombie_char', '0'); } catch {}
    game.player.setCharacter(charOf(0));
    previewCharIdx = 0;
  }
  charCards.forEach((c, k) => {
    const ok = isCharUnlocked(k, info.level, !!game.unlockAllChars);
    const st = charStatsOf(k);
    c.classList.toggle('sel', k === game.charPref);
    c.classList.toggle('locked', !ok);
    c.classList.toggle('preview', !ok && k === previewCharIdx);
    const lockEl = c.querySelector('.char-lock');
    if (lockEl) lockEl.textContent = ok ? '' : `🔒 NIV. ${st.unlockLevel}`;
  });
  renderCharDetail(previewCharIdx);
  syncTitleLoadout();
};
{ // menu : « Départ » (train intro / Gare Centrale / Grande Île), remembered locally ; default CONFIG.start (v0.81.0)
  const sel = document.getElementById('startArea'), qs = new URLSearchParams(location.search);
  const pickBtns = [...document.querySelectorAll('#spawnPicks .spawn-pick')];
  const ok = (v) => (v === 'intro' ? !!game.introAvailable : v === 'gare' ? !!world.gare : v === 'island');
  let v = localStorage.getItem('zombie_start') || (CONFIG.start === 'classic' ? 'island' : CONFIG.start);
  if (qs.has('debug')) v = qs.has('intro') ? 'intro' : qs.has('gare') ? 'gare' : 'island'; // ?debug alone : the classic start (test harness)
  if (!ok(v)) v = ok('intro') ? 'intro' : 'island';
  game.startArea = v;
  const syncSpawnUi = () => {
    if (sel) sel.value = game.startArea;
    for (const b of pickBtns) {
      const val = b.dataset.spawn;
      b.disabled = !ok(val);
      b.classList.toggle('sel', val === game.startArea);
    }
    syncTitleLoadout();
  };
  if (sel) {
    for (const o of sel.options) o.disabled = !ok(o.value);
    sel.disabled = !world.gare;
    sel.addEventListener('change', () => {
      game.startArea = sel.value;
      game.activeSpawn = null;
      try { localStorage.setItem('zombie_start', sel.value); } catch { /* private mode */ }
      syncSpawnUi();
    });
  }
  for (const b of pickBtns) {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (b.disabled) return;
      game.startArea = b.dataset.spawn;
      game.activeSpawn = null;
      try { localStorage.setItem('zombie_start', game.startArea); } catch { /* private mode */ }
      syncSpawnUi();
    });
  }
  syncSpawnUi();
}
game.initVehicles();
if (!IS_CIRCUIT) game.initTrams();
game.player.setCharacter(charOf(game.charPref));

// Choix du personnage (menu) : cartes avec portrait, stats et déblocage par niveau XP
{
  const row = document.getElementById('charRow');
  if (row) {
    charCards = CHARACTERS.map((ch, i) => {
      const st = charStatsOf(i);
      const c = document.createElement('div');
      c.className = 'char-card'; c.style.setProperty('--c', ch.accent);
      c.innerHTML = `<span class="char-tier">T${st.tier}</span><span class="char-pwr">⚡${st.power}</span><img alt="${ch.name}" /><b>${ch.name}</b><small>${ch.role}</small><span class="char-lock"></span>`;
      c.addEventListener('click', (e) => {
        e.stopPropagation();
        previewCharIdx = i;
        const lv = game.account ? game.account.levelInfo().level : 1;
        if (isCharUnlocked(i, lv, !!game.unlockAllChars)) {
          game.charPref = i;
          try { localStorage.setItem('zombie_char', String(i)); } catch {}
          game.player.setCharacter(ch);
          if (game.account?.state?.mode === 'account') game.account.syncNow(true);
        }
        game.refreshCharacters();
      });
      row.appendChild(c);
      return c;
    });
    game.refreshCharacters();
    game.renderCharacterPortraits = () => {
      try {
        portraitUrls = renderPortraits(220);
        portraitUrls.forEach((u, i) => { charCards[i].querySelector('img').src = u; });
        syncTitleLoadout();
      } catch (err) { console.warn('portraits', err); }
    };
  }
}

// --------------------------------------------- Multijoueur / Réseau
// Empreinte des portes (zones reliées et prix, dans l'ordre des identifiants) : identique chez tous les joueurs d'une même version
function doorsHash() {
  let h = 2166136261;
  for (const ch of (world.doors || []).map((d) => `${d.a}-${d.b}-${d.basePrice ?? d.price}`).join(',')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
}

function addRemote(id, name, slot) {
  if (game.remotes.has(id)) return game.remotes.get(id);
  const rp = new RemotePlayer(scene, id, name, slot, game.net);
  if (game.activeSpawn) {
    const yaw = game.activeSpawn.yaw || 0;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const rSide = slot === 0 ? -0.8 : (slot === 1 ? 0.8 : (slot - 0.5) * 1.2);
    rp.pos.set(game.activeSpawn.x + rx * rSide, 0, game.activeSpawn.z + rz * rSide);
    rp.yaw = yaw;
  }
  game.remotes.set(id, rp);
  return rp;
}

function removeRemote(id) {
  const rp = game.remotes.get(id);
  if (rp) {
    rp.dispose();
    game.remotes.delete(id);
  }
}

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function updateLobbyUI(peers) {
  const box = hud.el.lobbyPlayers;
  if (!box) return;
  box.innerHTML = peers.map((p) => `
    <div>● <b>${esc(p.name)}</b> ${p.id === game.net?.hostId ? '<span style="color:#ffd24a">(Hôte)</span>' : ''}</div>
  `).join('');
}

function refreshLobby() {
  const peers = [{ id: game.net.id, name: game.playerName }];
  for (const r of game.remotes.values()) peers.push({ id: r.id, name: r.name });
  updateLobbyUI(peers);
}

function setupNetworkHandlers(net) {
  game.bindVehicleNet(net);
  game.onBarricadeNet?.(net); // bar_fix, bar, bar_place, bar_new, bar_no
  game.onBarrelNet?.(net); // brl_hit, brl_boom
  game.onTransferNet?.(net); // tram transfer : xf_req, xf_call, xf_go, xf_left
  game.onIntroNet?.(net); // train intro : tn_sync, intro_skip
  game.onRideNet?.(net);  // zombies of the ride : tn_win, tn_rk, tn_rm
  // Déconnexion et migration d'hôte
  net.on('disconnect', () => {
    if (game.net !== net) return;
    hud.announce('DÉCONNECTÉ', 'Perte de connexion au serveur', 4000);
    if (game.isMultiplayer) {
      game.exitToMenu('CONNEXION PERDUE', 'La connexion au serveur multijoueur a été interrompue.');
    }
  });
  net.on('closed', () => {
    if (game.net !== net) return;
    game.exitToMenu('SALON FERMÉ', "L'hôte a fermé la partie.");
  });
  net.on('host', (m) => {
    if (game.net !== net) return;
    if (m.left != null) {
      game.onPeerLeft(m.left);
      const gone = game.remotes.get(m.left);
      if (gone) game.chat.system(`${gone.name} a quitté la partie.`);
      removeRemote(m.left);
    }
    net.hostId = m.id;
    const wasHost = game.isHost;
    game.isHost = net.id != null && net.id === m.id;
    game.isClient = !game.isHost;

    const hostName = game.isHost ? game.playerName : (game.remotes.get(m.id)?.name || `Joueur ${m.id}`);
    refreshLobby();
    if (!game.started) {
      hud.el.btnStartGame?.classList.toggle('hidden', !game.isHost);
      if (hud.el.lobbyStatus && game.roomCode) {
        hud.el.lobbyStatus.innerHTML = game.isHost
          ? `VOUS ÊTES L'HÔTE ! CODE : <b style="color:#fff; font-size:24px;">${game.roomCode}</b>`
          : `SALON : <b style="color:#fff;">${game.roomCode}</b><div style="font-size:15px; color:#aaa; margin-top:6px;">Nouvel hôte : ${esc(hostName)}</div>`;
      }
    }

    game.chat.system(game.isHost ? "Vous êtes désormais l'hôte de la partie." : `${hostName} est désormais l'hôte.`);
    hud.announce('NOUVEL HÔTE', game.isHost ? 'Vous prenez le relais !' : `${hostName} prend le relais`, 3000);

    if (game.started && game.isHost && !wasHost) {
      for (const z of game.zombies) {
        const wasHidden = z.isBoss && !z.isAngel && !z.mini && (!z.group.visible || z.net?.bs === 9);
        z.net = null;
        if (z.isBoss || z.mini || z.isAngel) z.ctx = game.bossCtx;
        if (wasHidden && !z.dead && game.finale && game.finale.st === 'boss1') {
          z.arrive?.(0, z.pos.x, z.pos.z, 0);
        }
      }
      game.promoteFinaleHost?.();
      if (game.over) {
        hud.showOverlay(
          'ÉQUIPE ÉLIMINÉE',
          `Vous avez survécu jusqu'à la <b style="color:#fff">manche ${game.round}</b><br>${game.kills} zombies tués`,
          'REJOUER'
        );
      } else {
        if (!game.finale && game.toSpawn <= 0 && game.intermission <= 0 && game.zombies.filter((z) => !z.dead).length === 0) {
          game.intermission = 2;
        }
        game.checkTeamWipe();
      }
    }
  });
  net.on('left', (m) => {
    game.onPeerLeft(m.id); // libère ses places de moto (hôte)
    const gone = game.remotes.get(m.id);
    if (gone) game.chat.system(`${gone.name} a quitté la partie.`); // ses messages restent dans le journal
    removeRemote(m.id);
    refreshLobby();
    game.checkTeamWipe();
  });

  // Chat écrit : le relais diffuse à tous (expéditeur compris) ; `chat_lim` : notre message a dépassé le débit du relais
  net.on('chat', (m) => game.chat.receive(m));
  net.on('chat_lim', () => game.chat.limited());

  // Nouveau joueur
  net.on('peer', (m) => {
    addRemote(m.id, m.name, m.slot);
    game.chat.system(`${m.name} a rejoint la partie.`);
    refreshLobby();
    sfx.buy();
    hud.announce('COÉQUIPIER', `${m.name} a rejoint !`, 2500);

    // L'hôte synchronise le nouvel arrivant
    if (game.isHost) {
      if (!game.activeSpawn) game.pickRandomSpawn();
      let joinPos = null;
      if (game.started && !game.introState?.() && !game.transferState?.()) {
        const mates = [game.player, ...game.remotes.values()].filter((pl) => pl && !pl.dead && !pl.downed && !pl.vehicle && !pl.onTram);
        const ref = mates[0] || game.player;
        if (ref?.pos) {
          joinPos = { x: Math.round(ref.pos.x * 100) / 100, y: Math.round(ref.pos.y * 100) / 100, z: Math.round(ref.pos.z * 100) / 100, yaw: Math.round((ref.yaw || 0) * 1000) / 1000, region: ref.region || 0 };
        }
      }
      net.send({
        t: 'sync',
        v: GAME_V,
        map: CONFIG.map,
        dh: doorsHash(),
        sp: game.activeSpawn,
        started: game.started,
        over: !!game.over,
        joinPos,
        round: game.round,
        toSpawn: game.toSpawn,
        intermission: game.intermission,
        buffs: game.buffs,
        doors: (world.doors || []).filter((d) => d.open).map((d) => d.id),
        box: (world.boxes || []).findIndex((b) => b.active),
        finale: game.finale ? 1 : null,
        finaleDone: game.finaleDone,
        summit: game.finaleDone && (game.finale || game.dawnOn || game.heliOn) ? { st: game.summitState?.() || null, fan: game.finale?.fan || 0, dawn: game.dawnOn ? Math.round((game.time - game.dawnT0) * 10) / 10 : null, heli: !!game.heliOn, eternal: !!game.eternal } : null, // Acte V en cours (ou Aube passée)
        vehicles: game.vehicleSnapshot(),
        bars: game.barricades?.snapshot() || null, // plank counts that differ from full, deployed barricades
        brls: game.barrels?.snapshot() || [], // exploded barrels
        intro: game.introState?.() || null, // train intro running : { tau, ph } (the joiner stands in the train)
        xf: game.transferState?.() || null, // tram transfer running (v0.83.0) : the joiner sees the same car
        zombies: game.zombies.map((z) => ({
          id: z.id,
          st: z.spawnType,
          wi: z.spawnType === 'window' ? (z.spawn.index ?? world.windowSpawns.indexOf(z.spawn)) : -1,
          x: z.pos.x,
          z: z.pos.z,
          hp: z.health,
          spd: z.speed / (z.crawler ? 0.45 : 1) / (z.kind === 'armored' ? 0.8 : z.kind === 'bloat' ? 0.7 : 1), // vitesse d'avant les réductions (le client les réapplique)
          spawnT: z.spawnT,
          crawl: z.crawler ? 1 : 0,
          boss: z.isBoss ? 1 : 0,
          tanner: z.mini && !z.isAngel ? 1 : 0,
          angel: z.isAngel ? 1 : 0,
          kind: z.kind || null,
          y: z.pos.y,
          ...(z.region ? { region: z.region } : null), // (station zombies : their floor region)
          ...game.rideSyncZombie?.(z), // zombie of the train ride (v0.82.0) : rk, train frame tu / tw / ty / ts
        })),
        tnWin: game.rideDamageState?.() || null, // the train's broken windows, blood on the cab (v0.82.0)
      }, m.id);
    }
  });

  // État des autres joueurs
  net.on('p_state', (m) => {
    let rp = game.remotes.get(m.from);
    if (!rp) rp = addRemote(m.from, `Joueur ${m.from}`, m.from);
    const wasOut = rp.dead || rp.downed;
    rp.setState(m);
    if (game.isHost && !wasOut && (rp.dead || rp.downed)) game.checkTeamWipe();
  });

  // Un coéquipier tombe à terre : message avec la distance et la direction, trois bips d'alarme
  net.on('p_down', (m) => {
    const rp = game.remotes.get(m.from);
    if (!rp) return;
    rp.downed = true;
    const p = game.player, dx = rp.pos.x - p.pos.x, dz = rp.pos.z - p.pos.z;
    const dir = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360) / 45) % 8]; // cap 0 = nord (-z), 90 = est (+x)
    hud.announce(`${String(rp.name).toUpperCase()} EST À TERRE`, `${Math.round(Math.hypot(dx, dz))} m ${dir} · maintenez ${game.binds.tag('interact')} pour le réanimer`, 3500);
    sfx.down?.(Math.max(0.4, 1 - Math.hypot(dx, dz) / 120));
    game.checkTeamWipe();
  });

  // Menu debug de l'hôte : téléportation (dbg_tp : de l'hôte seulement), réponse du client, annonce à tous
  net.onHost('dbg_tp', (m) => game.debugMenu.receive(m));
  net.on('dbg_ack', (m) => { if (game.isHost) game.debugMenu.onAck(m); });
  net.onHost('dbg_note', (m) => { const t = String(m.text || '').slice(0, 120); hud.toast(t); console.info('[DBG]', t); });

  // Tirs des coéquipiers (traçantes + sons)
  net.on('p_shot', (m) => {
    const o = new THREE.Vector3(m.origin.x, m.origin.y, m.origin.z);
    const e = new THREE.Vector3(m.end.x, m.end.y, m.end.z);
    if (!m.nt) game.tracer(o, e, m.tc); // pas de traînée pour un projectile (M79) ; couleur propre à l'arme (carreau)
    game.remotes.get(m.from)?.fire();
    const d = Math.hypot(m.origin.x - game.player.pos.x, m.origin.z - game.player.pos.z);
    if (d < 80) game.weaponSound(m.w, Math.max(0.25, 1 - d / 100), d, !!m.sil);
  });

  // Dégâts reçus
  net.on('hurt', (m) => {
    game.player.hurt(m.amount, m.src || null); // src absent : coup de zombie
    if (m.src === 'chain') game.player.pullBy(m.kx || 0, m.kz || 0); // Chaînes du Bourreau : on est attiré de (kx, kz) m
    else if (m.kx || m.kz) { game.player.vel.x += m.kx || 0; game.player.vel.z += m.kz || 0; game.player.vy = Math.max(game.player.vy, 3.2); }
  });

  // Points reçus (client)
  net.onHost('pts', (m) => {
    game.addPoints(m.pts, m.head ? 'head' : '');
    if (m.kill) {
      game.kills += m.kills || 1;
      if (m.head) game.headshots = (game.headshots || 0) + 1;
      game.account?.onKill({ count: m.kills || 1, head: Boolean(m.head) });
      sfx.kill();
    }
  });

  // Écho de ping (mesure de la latence aller-retour vers le relais)
  net.on('ping', (m) => {
    if (m.t0 != null) game.netPing = Math.max(1, Math.round(performance.now() - m.t0));
  });

  // Zombies (spécifique client)
  net.onHost('z_spawn', (m) => {
    if (world.isCircuitTest) return;
    let spawn;
    if (m.st === 'window' && world.windowSpawns && m.wi >= 0) {
      spawn = world.windowSpawns[m.wi];
    } else {
      spawn = { type: 'ground', pos: new THREE.Vector3(m.x, 0, m.z) };
    }
    if (game.zombies.some((q) => q.id === m.id)) return;
    const onEvent = (name, z) => {
      const d = Math.hypot(z.pos.x - game.player.pos.x, z.pos.z - game.player.pos.z);
      const v = Math.max(0, 1 - d / 45);
      if (name === 'knock') sfx.knock(v);
      else if (name === 'glass') { sfx.glass(v); sfx.groan(Math.min(1, v * 1.4)); }
      else if (name === 'rumble') sfx.rumble(v);
      else if (name === 'emerge') { sfx.dirt(v); sfx.groan(Math.min(1, v * 1.4)); }
    };
    const z = m.angel ? new Angel(scene, spawn, m.hp, onEvent, m.id, {}) : m.tanner ? new Tanner(scene, spawn, m.hp, onEvent, m.id, {}) : m.boss ? new Boss(scene, spawn, m.hp, onEvent, m.id, {}) : new Zombie(scene, spawn, m.hp, m.spd, onEvent, m.id, { crawler: !!m.crawl, kind: m.kind || null });
    if (m.run) z.runner = true;
    if (m.fin) { z.skipSpawn(); z.pos.set(m.x, m.y || 0, m.z); if (m.boss && !m.tanner && !m.angel) z.group.visible = false; }
    z.net = { x: m.x, z: m.z, y: m.y || 0, yaw: 0, atk: false, bs: m.angel ? 25 : m.boss && !m.tanner ? 9 : 0 };
    if (m.angel || m.region) z.region = m.region || 0;
    if (m.rk) game.rideNetSpawn?.(z, m); // zombie of the train ride (v0.82.0) : kind, train frame
    game.zombies.push(z);
  });

  net.onHost('z_reloc', (m) => {
    const z = game.zombies.find((zb) => zb.id === m.id);
    if (z && !z.dead) {
      z.startSpawn({ type: 'ground', pos: new THREE.Vector3(m.x, 0, m.z) });
      if (m.region != null) z.region = m.region; // moved to another area (tram transfer)
      if (z.net) { z.net.x = m.x; z.net.z = m.z; z.net.y = 0; }
    }
  });

  net.onHost('z_tick', (m) => {
    if (world.isCircuitTest) return;
    const map = new Map();
    for (const z of game.zombies) map.set(z.id, z);
    for (const [id, x, z, yaw, atk, y, bs, hid, tu, tw, ty, ryw, ts, tk] of m.z) {
      const zombie = map.get(id);
      if (zombie) {
        zombie.net = { x, z, yaw, atk: !!atk, y: y || 0, bs: bs || 0, ...(tu != null ? { tu, tw, ty, ryw, ts, k: tk } : null) }; // tu… : in the train frame (v0.82.0)
        if (zombie.isBoss) zombie.group.visible = !hid;
      }
    }
  });

  net.onHost('z_dead', (m) => {
    const z = game.zombies.find((zb) => zb.id === m.id);
    if (z) z.damage(999999, m.head);
  });

  net.on('br_x', (m) => { if (game.isHost) game.hostBridgeFollow?.(m.fa, m.to, m.x, m.z, game.remotes.get(m.from)); }); // a client crossed the Krutenau bridge: the host moves the zombies it left behind
  net.on('z_hit', (m) => {
    if (!game.isHost) return;
    const z = game.zombies.find((zb) => zb.id === m.zid);
    if (z) {
      if (m.mel) { // couteau : l'hôte vérifie la portée et borne les dégâts (une seule valeur possible par zombie)
        const rp = game.remotes.get(m.from), K = CONFIG.knife;
        if (!rp || Math.hypot(rp.pos.x - z.pos.x, rp.pos.z - z.pos.z) > K.hostRange) return;
        const back = z.isBoss && !z.mini ? z.isBack(rp.pos.x, rp.pos.z) : false, ax = game.finaleDone ? K.axe.dmgMult : 1; // l'hôte décide du dos (le client envoie sa valeur de base)
        game.hitZombie(z, !!m.head, m.pt, Math.min(+m.dmg || 0, game.meleeDamage(z, true, true) / (game.player.hasAxe ? K.axe.dmgMult : 1) * ax), 1, m.from, true, { back, ax: rp.pos.x, az: rp.pos.z });
        return;
      }
      game.hitZombie(z, m.head, m.pt, m.dmg, m.mult, m.from, false, { ray: !!m.rg });
    }
  });

  // Grenades lancées par un coéquipier : simulées localement (effets + dégâts côté hôte)
  net.on('nade', (m) => {
    const o = new THREE.Vector3(m.o.x, m.o.y, m.o.z), v = new THREE.Vector3(m.v.x, m.v.y, m.v.z);
    if (m.k === 'm79') game.launchShell(o, v, false, m.from, m.pap | 0, m.dm || 1); // projectile de M79 ; sans k : grenade à main
    else { game.throwGrenade(o, v, false, m.from); if (m.tr != null) { const t = game.rideById(m.tr | 0); if (t?.walkFrame) game.grenadesLive[game.grenadesLive.length - 1].tram = t; } } // lancée de l'intérieur d'une rame (ou du train)
  });
  // Fin de partie
  net.on('finale_req', () => { if (!world.isCircuitTest && game.isHost && !game.finale && !game.finaleDone && game.finaleReady()) game.startFinale(); }); // l'hôte revalide : manche et quartiers ouverts
  net.onHost('finale_start', () => { if (world.isCircuitTest) return; game.finale = { remote: true }; game.finaleIntro(); });
  net.onHost('finale_win', () => { if (!world.isCircuitTest) game.winFinale(); });
  net.onHost('finale_info', (m) => { if (!world.isCircuitTest) game.finaleInfo(m); });
  net.onHost('dawn', (m) => { if (!world.isCircuitTest) game.dawnRun(m.k || 0); }); // Acte V : l'Aube se lève (k : secondes déjà écoulées chez un joueur qui arrive en cours)
  net.onHost('heli_escape', (m) => { if (!world.isCircuitTest) game.heliRun(m.k || 0); });
  net.onHost('finale_say', (m) => { if (!world.isCircuitTest) hud.announce(m.title, game.keyed ? game.keyed(m.sub) : m.sub, m.ms); });
  net.onHost('boss_fx', (m) => { if (!world.isCircuitTest) game.bossEvent(m.name, m); });
  net.onHost('mini_info', (m) => { if (world.isCircuitTest) return; game.miniBar = { hp: m.hp, max: m.max, phase: 1, inv: false, name: m.name || 'MAÎTRE TANNEUR', thresholds: [] }; game.miniBarT = 1.5; });

  // Boîte mystère : l'hôte compte les tirages et décide des déplacements
  net.on('box_req', (m) => { if (game.isHost && !game.hostBoxRoll(m.from, m.owned || [])) net.send({ t: 'box_deny' }, m.from); });
  net.onHost('box_roll', (m) => game.startBoxRoll(m));
  net.onHost('box_deny', () => { game.points += CONFIG.box.price; sfx.deny(); });
  net.on('box_take', (m) => { if (game.isHost) game.hostBoxTake(m.from); });
  net.onHost('box_taken', (m) => game.onBoxTaken(m.pid));
  net.onHost('box_expire', () => { if (game.boxRoll?.phase === 'offer') { game.boxRoll.offerT = 0; } });
  net.on('pap_req', (m) => { if (game.isHost && !game.hostPapStart(m.from, m.w, m.lv)) net.send({ t: 'pap_deny' }, m.from); });
  net.onHost('pap_start', (m) => game.startPapAnim(m));
  net.onHost('pap_deny', () => { game.points += game._papPaid || 0; game._papPaid = 0; game.player.locked = false; sfx.deny(); });
  net.on('pap_taken', () => game.endPap());
  net.onHost('box_state', (m) => { game.boxUses = m.uses; });
  net.onHost('box_move', (m) => { game.startBoxMove(m.idx); });

  // Impact explosif d'un coéquipier (pistolet à rayons) : dégâts appliqués par l'hôte
  net.on('splash', (m) => {
    if (!game.isHost) return;
    const c = m.c ?? 0x44ff66;
    game.areaDamage(m.pt, m.r, m.dmg, m.from);
    fx.explosion(m.pt.x, m.pt.y, m.pt.z, m.r, c); // l'hôte voit l'effet, puis le relaie aux autres clients (pas à l'émetteur : o)
    game.net.send({ t: 'boom', pt: m.pt, r: m.r, c, o: m.from });
  });
  net.onHost('boom', (m) => {
    if (m.o != null && m.o === net.id) return; // c'est notre propre impact : déjà affiché
    fx.explosion(m.pt.x, m.pt.y, m.pt.z, m.r, m.c ?? 0x44ff66);
  });
  net.onHost('z_crawl', (m) => {
    const z = game.zombies.find((zb) => zb.id === m.id);
    if (z && !z.dead) z.makeCrawler();
  });

  // Portes payantes : achetées par un joueur, ouvertes pour tout le monde
  net.on('door_open', (m) => { game.openDoor(m.id); });

  // Bonus
  net.onHost('pu_spawn', (m) => {
    game.spawnPowerup(new THREE.Vector3(m.x, m.y || 0, m.z), m.id, m.type);
  });
  net.on('pu_pickup', (m) => {
    if (!game.isHost) return;
    const idx = game.powerups.findIndex((p) => p.id === m.id);
    if (idx >= 0) {
      const pu = game.powerups[idx];
      game.collectPowerup(pu, false, m.from);
      scene.remove(pu.grp);
      game.powerups.splice(idx, 1);
    }
  });
  net.onHost('pu_collect', (m) => {
    const idx = game.powerups.findIndex((p) => p.id === m.id);
    if (idx >= 0) {
      const pu = game.powerups[idx];
      game.collectPowerup(pu, true);
      scene.remove(pu.grp);
      game.powerups.splice(idx, 1);
    }
  });

  // Manches
  net.onHost('round_start', (m) => {
    if (world.isCircuitTest) return;
    game.introForceDone?.();
    game.round = m.r;
    game.toSpawn = m.toSpawn;
    hud.setRound(m.r);
    game.account?.onRoundReached(m.r);
    game.barrels?.reset();
    sfx.roundStart();
    hud.announce(`MANCHE ${m.r}`, `${m.toSpawn} zombies`);
    if (game.player.downed || game.player.dead) game.player.revive();
    game.player.grenades = Math.min(CONFIG.grenade.max, game.player.grenades + CONFIG.grenade.perRound);
  });
  net.onHost('round_end', () => {
    if (world.isCircuitTest) return;
    sfx.roundEnd();
    hud.announce('MANCHE TERMINÉE', 'La prochaine arrive…', 4000);
  });

  // Réanimation
  net.on('revive_req', (m) => {
    if (!game.isHost) return;
    if (m.id === net.id) {
      game.player.revive();
    } else {
      const r = game.remotes.get(m.id);
      if (r) { r.dead = false; r.downed = false; r.health = 50; }
    }
    net.send({ t: 'revive', id: m.id });
  });

  net.onHost('revive', (m) => {
    if (m.id === net.id) {
      game.player.revive();
    } else {
      const r = game.remotes.get(m.id);
      if (r) { r.dead = false; r.downed = false; r.health = 50; }
    }
  });

  // Synchronisation globale (pour le nouveau client qui rejoint)
  net.onHost('sync', (m) => {
    if (m.map && m.map !== CONFIG.map && MAPS[m.map]) {
      try { localStorage.setItem('zombie_map', m.map); } catch {}
      const u = new URL(location.href);
      u.searchParams.set('map', m.map);
      if (game.roomCode) u.searchParams.set('join', game.roomCode);
      location.href = u.toString();
      return;
    }
    // même version, mêmes portes (identifiants et prix) que l'hôte : sinon la partie est incohérente, on quitte
    if ((m.v && m.v !== GAME_V) || (m.dh && m.dh !== doorsHash())) {
      game.exitToMenu(
        'VERSION INCOMPATIBLE',
        `Version du jeu différente de celle de l'hôte (${m.v || '?'} contre ${GAME_V}). Rechargez la page pour vous synchroniser.`
      );
      return;
    }
    if (m.started != null) game.started = !!m.started || game.started;
    game.round = m.round;
    game.toSpawn = m.toSpawn;
    hud.setRound(m.round);
    if (m.sp) game.applySpawnPoint(m.sp, game.mySlot || 1);
    game.buffs = m.buffs || game.buffs;
    for (const id of m.doors || []) game.openDoor(id, false);
    if (m.joinPos && !m.intro && !m.xf && game.player) {
      const jp = m.joinPos;
      const nav = jp.region ? world.levels?.regions?.[jp.region]?.nav : (world.navAt ? world.navAt(jp.x, jp.z) : world.nav);
      let px = jp.x, pz = jp.z;
      if (nav && nav.isBlockedAt?.(px, pz)) {
        const f = nav.nearestFree(px, pz, 20);
        if (f) { px = nav.worldX(f[0]); pz = nav.worldZ(f[1]); }
      }
      game.player.pos.set(px, jp.y || 0, pz);
      game.player.vel.set(0, 0, 0);
      game.player.yaw = jp.yaw || 0;
      game.player.pitch = 0;
      game.player.region = jp.region || 0;
      game.player.camera?.rotation.set(0, game.player.yaw, 0);
    }
    if (m.box != null && m.box >= 0) world.setActiveBox?.(m.box);
    game.finaleDone = !!m.finaleDone;
    game.finale = m.finale != null ? { remote: true, ...(m.summit ? { st: m.summit.st, fan: m.summit.fan } : null) } : null;
    if (m.summit) game.applySummitSync?.(m.summit);
    game.applyVehicleSnapshot(m.vehicles);
    game.barricades?.restore(m.bars);
    game.barrels?.restore(m.brls);

    // Supprimer d'éventuels zombies locaux existants
    for (const z of game.zombies) z.dispose();
    game.zombies = [];

    for (const zd of world.isCircuitTest ? [] : m.zombies) {
      let spawn;
      if (zd.st === 'window' && world.windowSpawns && zd.wi >= 0) {
        spawn = world.windowSpawns[zd.wi];
      } else {
        spawn = { type: 'ground', pos: new THREE.Vector3(zd.x, 0, zd.z) };
      }
      const z = zd.angel ? new Angel(scene, spawn, zd.hp, () => {}, zd.id, {}) : zd.tanner ? new Tanner(scene, spawn, zd.hp, () => {}, zd.id, {}) : zd.boss ? new Boss(scene, spawn, zd.hp, () => {}, zd.id, {}) : new Zombie(scene, spawn, zd.hp, zd.spd, () => {}, zd.id, { crawler: !!zd.crawl, kind: zd.kind || null });
      z.pos.set(zd.x, zd.y || 0, zd.z);
      if (zd.spawnT <= 0) z.skipSpawn();
      z.net = { x: zd.x, z: zd.z, y: zd.y || 0, yaw: 0, atk: false, bs: zd.angel ? 0 : undefined };
      if (zd.angel) z.region = 1;
      if (zd.region) z.region = zd.region;
      if (zd.rk || zd.tu != null) game.rideNetSpawn?.(z, zd);
      game.zombies.push(z);
    }
    if (m.intro) game.introJoin?.(m.intro); // train intro running (v0.81.0)
    if (m.xf) game.transferJoin?.(m.xf); // tram transfer running (v0.83.0)
    if (m.tnWin) game.rideApplyDamage?.(m.tnWin); // (after introJoin : it resets the train)
    if (m.over) game.gameOver();
  });

  // Démarrage par l'hôte
  net.onHost('start', (m) => {
    game.started = true;
    if (m?.sp) game.applySpawnPoint(m.sp, game.mySlot || 1);
    game.reset(false);
    hud.showOverlay(
      world.isCircuitTest ? 'CIRCUIT LANCÉ !' : 'PARTIE LANCÉE !',
      world.isCircuitTest ? "L'hôte a ouvert le circuit.<br><b style='color:#ffd24a;'>Cliquez pour explorer librement !</b>" : "L'hôte a lancé le combat.<br><b style='color:#ffd24a;'>Cliquez sur le bouton pour entrer en jeu !</b>",
      world.isCircuitTest ? 'EXPLORER' : 'COMBATTRE'
    );
  });

  net.onHost('restart', (m) => {
    game.started = true;
    if (m?.sp) game.applySpawnPoint(m.sp, game.mySlot || 1);
    game.reset(true);
    hud.showOverlay(
      world.isCircuitTest ? 'CIRCUIT RÉINITIALISÉ' : 'NOUVELLE PARTIE',
      world.isCircuitTest ? "L'hôte a réinitialisé le circuit.<br><b style='color:#ffd24a;'>Cliquez pour continuer !</b>" : "L'hôte a relancé la partie.<br><b style='color:#ffd24a;'>Cliquez pour continuer !</b>",
      'REPRENDRE'
    );
  });

  net.onHost('game_over', (m) => {
    game.over = true;
    game.player.releaseInputs();
    game.ui.closeOverlays();
    document.exitPointerLock();
    hud.prompt(null);
    const xpHtml = game.account?.finishMatch({
      victory: false, round: m.round || game.round, kills: game.kills, headshots: game.headshots || 0,
      revives: game.statRevives || 0, points: game.points, duration: Math.round(game.time), multiplayer: true,
    }) || '';
    hud.showOverlay(
      'ÉQUIPE ÉLIMINÉE',
      `Vous avez survécu jusqu'à la <b style="color:#fff">manche ${m.round || game.round}</b><br>En attente que l'hôte relance…${xpHtml}`,
      null
    );
  });
}

// --------------------------------------------- Menu / Pointer lock
const canvas = renderer.domElement;

// Le navigateur n'autorise le son qu'après une interaction : on initialise et réveille l'AudioContext dès le 1er geste
const wakeAudio = () => {
  sfx.init();
  if (sfx.ctx && sfx.ctx.state === 'suspended') {
    sfx.ctx.resume().catch(() => {});
  }
};
for (const ev of ['pointerdown', 'keydown', 'click']) {
  window.addEventListener(ev, wakeAudio, { capture: true, passive: true });
}

function lockAndPlay() {
  sfx.init();
  const restarted = game.over && (game.isHost || !game.isMultiplayer);
  if (restarted) {
    game.pickRandomSpawn();
    game.reset(true);
    if (game.isHost) game.net?.send({ t: 'restart', sp: game.activeSpawn });
    hud.hideOverlay();
  }
  const req = canvas.requestPointerLock();
  if (req && req.catch) req.catch(() => {
    if (restarted && document.pointerLockElement !== canvas) {
      hud.showOverlay('NOUVELLE PARTIE', 'Cliquez pour reprendre le contrôle !', 'REPRENDRE');
    }
  });
}

installUi(game, { hud, canvas, lockAndPlay }); // pile de couches, Échap, carte, plein écran
installKeysMenu(game, { hud }); // Options > Touches
installChat(game, { hud, sfx, canvas }); // chat écrit (multijoueur)
installAccount(game, {
  hud,
  sfx,
  onProfileChange({ username, charPref }) {
    if (username) {
      game.playerName = username;
      if (hud.el.playerName) hud.el.playerName.value = username;
      try { localStorage.setItem('zombie_name', username); } catch {}
    }
    const lv = game.account ? game.account.levelInfo().level : 1;
    if (charPref != null && charPref >= 0 && charPref < CHARACTERS.length && charPref !== game.charPref && isCharUnlocked(charPref, lv, !!game.unlockAllChars)) {
      game.charPref = charPref;
      previewCharIdx = charPref;
      try { localStorage.setItem('zombie_char', String(charPref)); } catch {}
      game.player.setCharacter(charOf(charPref));
    }
    game.refreshCharacters?.();
  },
  onLevelChange() {
    game.refreshCharacters?.();
  },
});
game.scoreboard = new Scoreboard(game); // tableau des scores [TAB]

// Clic direct sur le canvas en cours de partie pour reprendre le contrôle
canvas.addEventListener('click', () => {
  if (game.started && !game.over && document.pointerLockElement !== canvas) {
    lockAndPlay();
  }
});

// Clics sur le bouton d'overlay (PAUSE / REJOUER / ENTRER EN JEU)
hud.el.ovBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  lockAndPlay();
});

// Nom du joueur
hud.el.playerName.value = game.playerName;
hud.el.playerName.addEventListener('input', (e) => {
  game.playerName = e.target.value.trim() || 'Joueur';
  localStorage.setItem('zombie_name', game.playerName);
  const nameEl = document.getElementById('accStripName');
  if (nameEl && game.account?.state?.mode !== 'account') nameEl.textContent = `${game.playerName} (Invité)`;
});

// Mode Solo
hud.el.btnSolo.addEventListener('click', (e) => {
  e.stopPropagation();
  if (game.net) {
    try { if (game.net.connected) game.net.send({ t: 'leave' }); } catch {}
    game.net.close();
    game.net = null;
  }
  for (const id of [...game.remotes.keys()]) removeRemote(id);
  hud.el.lobbyBox?.classList.add('hidden');
  game.roomCode = null;
  game.isMultiplayer = false;
  game.isHost = true;
  game.isClient = false;
  game.started = true;
  game.syncCircuitButtons?.();
  hud.setRoomBadge(null);
  hud.hideOverlay();
  game.reset(true);
  lockAndPlay();
});

// Créer salon Co-op (Hôte)
async function hostRoom(requestedCode = null) {
  if (game.net) {
    try { if (game.net.connected) game.net.send({ t: 'leave' }); } catch {}
    game.net.close();
    game.net = null;
  }
  try {
    const net = new Net();
    await net.connect();
    game.net = net;
    setupNetworkHandlers(net);

    net.on('joined', (m) => {
      net.id = m.id;
      game.mySlot = m.slot || 0;
      game.player.setCharacter(charOf(game.mySlot));
      net.hostId = m.host;
      game.isHost = true;
      game.isClient = false;
      game.isMultiplayer = true;
      game.roomCode = m.code;
      game.syncCircuitButtons?.();

      hud.setRoomBadge(m.code);
      hud.el.lobbyBox.classList.remove('hidden');
      hud.el.lobbyStatus.innerHTML = `SALON CRÉÉ ! CODE : <b style="color:#fff; font-size:24px;">${m.code}</b>`;
      hud.el.btnStartGame.classList.remove('hidden');
      updateLobbyUI(m.peers);
    });

    net.send({ t: 'create', name: game.playerName, slot: game.charPref, v: GAME_V, map: CONFIG.map, code: requestedCode || undefined });
  } catch (err) {
    hud.showMenu('ERREUR RÉSEAU', `Impossible d'héberger le salon : ${esc(err.message)}`);
    hud.showPanel('menuPanel');
  }
}

hud.el.btnHost.addEventListener('click', (e) => {
  e.stopPropagation();
  hostRoom();
});

// Rejoindre salon (Client)
async function joinRoom(rawCode, retries = 0) {
  const code = (rawCode || hud.el.joinCode.value || '').toUpperCase().trim();
  if (code.length < 4) {
    hud.showMenu('CODE INVALIDE', 'Veuillez entrer un code de 4 lettres.');
    hud.showPanel('menuPanel');
    return;
  }
  if (game.net) {
    try { if (game.net.connected) game.net.send({ t: 'leave' }); } catch {}
    game.net.close();
    game.net = null;
  }

  try {
    const net = new Net();
    await net.connect();
    game.net = net;
    setupNetworkHandlers(net);

    net.on('error', (m) => {
      if (game.net === net) game.net = null;
      net.close();
      if (retries > 0) {
        setTimeout(() => joinRoom(code, retries - 1), 400);
        return;
      }
      hud.showMenu('ERREUR SALON', esc(m.msg || 'Erreur salon.'));
      hud.showPanel('menuPanel');
    });

    net.on('joined', (m) => {
      if (m.map && m.map !== CONFIG.map && MAPS[m.map]) {
        try { localStorage.setItem('zombie_map', m.map); } catch {}
        net.close();
        if (game.net === net) game.net = null;
        const u = new URL(location.href);
        u.searchParams.set('map', m.map);
        u.searchParams.set('join', m.code);
        u.searchParams.delete('host');
        location.href = u.toString();
        return;
      }
      net.id = m.id;
      game.mySlot = m.slot || 0;
      game.player.setCharacter(charOf(game.mySlot));
      net.hostId = m.host;
      game.isHost = false;
      game.isClient = true;
      game.isMultiplayer = true;
      game.roomCode = m.code;
      game.syncCircuitButtons?.();

      // Vide les zombies locaux
      for (const z of game.zombies) z.dispose();
      game.zombies = [];

      hud.setRoomBadge(m.code);
      hud.el.lobbyBox.classList.remove('hidden');
      hud.el.lobbyStatus.innerHTML = `SALON REJOINT : <b style="color:#fff;">${m.code}</b>`;
      hud.el.btnStartGame.classList.add('hidden');
      updateLobbyUI(m.peers);

      // Crée les coéquipiers déjà présents
      for (const p of m.peers) {
        if (p.id !== net.id) addRemote(p.id, p.name, p.slot);
      }

      if (m.started) {
        game.started = true;
        hud.showOverlay(
          'PARTIE EN COURS',
          "La session a déjà commencé !<br><b style='color:#ffd24a'>Cliquez pour rejoindre vos coéquipiers !</b>",
          'REJOINDRE'
        );
      } else {
        hud.el.lobbyStatus.innerHTML += `<div style="font-size:15px; color:#aaa; margin-top:6px;">En attente que l'hôte lance la partie…</div>`;
      }
    });

    net.send({ t: 'join', code, name: game.playerName, slot: game.charPref, v: GAME_V });
  } catch (err) {
    hud.showMenu('ERREUR RÉSEAU', `Impossible de rejoindre : ${esc(err.message)}`);
    hud.showPanel('menuPanel');
  }
}

hud.el.btnJoin.addEventListener('click', (e) => {
  e.stopPropagation();
  joinRoom();
});

// Lancer la partie (Hôte)
hud.el.btnStartGame.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!game.isHost) return;
  game.started = true;
  if (!game.activeSpawn) game.pickRandomSpawn();
  game.applySpawnPoint(game.activeSpawn, 0);
  game.net.send({ t: 'start', sp: game.activeSpawn, ...(game.activeSpawn?.intro ? { intro: { tau: 0 } } : null) });
  hud.hideOverlay();
  game.reset(false);
  lockAndPlay();
});

document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) {
    game.ui.onPointerLocked();
  } else if (game._victory) {
    game._victory = false;
    game.playing = false;
  } else {
    game.ui.onPointerUnlocked(); // souris libérée en jeu = Échap : ferme la carte / le menu debug, sinon pause
  }
});

// --------------------------------------------- Menus : titre / options / pause
const optInputs = {
  brightness: document.getElementById('optBrightness'),
  fov: document.getElementById('optFov'),
  sens: document.getElementById('optSens'),
  volume: document.getElementById('optVolume'),
  music: document.getElementById('optMusic'),
  quality: document.getElementById('optQuality'),
};
const optFormat = {
  brightness: (v) => `${Math.round(v * 100)}%`,
  fov: (v) => `${Math.round(v)}°`,
  sens: (v) => `${(+v).toFixed(2)}x`,
  volume: (v) => `${Math.round(v * 100)}%`,
  music: (v) => `${Math.round(v * 100)}%`,
  quality: (v) => ['Rapide', 'Normale', 'Haute'][Math.round(v)] || 'Normale',
};
for (const [key, input] of Object.entries(optInputs)) {
  input.value = settings[key];
  input.nextElementSibling.textContent = optFormat[key](settings[key]);
  input.addEventListener('input', () => {
    settings[key] = parseFloat(input.value);
    input.nextElementSibling.textContent = optFormat[key](settings[key]);
    applyVisualSettings();
    sfx.setVolume(settings.volume);
    sfx.setMusicVolume(settings.music);
    game.saveSettings();
  });
}

// Contrôle des morceaux de musique (Jeaux Davide, Midnight Lurch, etc.)
const btnNextMusic = document.getElementById('btnNextMusic');
const btnTitleMusic = document.getElementById('btnTitleMusic');
const btnPauseMusic = document.getElementById('btnPauseMusic');

const syncMusicTrackBtn = (info) => {
  const t = info || sfx.getCurrentTrack();
  let label = '♫ MUSIQUE : ROCK INTÉGRÉ';
  if (t && t.isCustom && t.total > 1) {
    label = `♫ MUSIQUE : ${t.name.toUpperCase()} (${t.index + 1}/${t.total}) ▶`;
  } else if (t && t.name) {
    label = `♫ MUSIQUE : ${t.name.toUpperCase()} ▶`;
  }
  for (const b of [btnNextMusic, btnTitleMusic, btnPauseMusic]) {
    if (b) b.textContent = label;
  }
};

for (const b of [btnNextMusic, btnTitleMusic, btnPauseMusic]) {
  if (b) {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      wakeAudio();
      sfx.nextTrack();
      syncMusicTrackBtn();
    });
  }
}

sfx.onTrackChange = (info) => {
  syncMusicTrackBtn(info);
  if (info?.name) {
    if (game.started && !game.over) {
      hud.popup(`♫ ${info.name}`, 'bonus');
      game.chat?.system?.(`♫ Piste audio : ${info.name} (${info.index + 1}/${info.total})`);
    }
  }
};
syncMusicTrackBtn();

window.addEventListener('keydown', (e) => {
  if (game.chat?.open || e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
  if (e.code === 'KeyN' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
    wakeAudio();
    sfx.nextTrack();
    syncMusicTrackBtn();
  }
});

// Limite FPS (économie CPU/GPU sur écrans 120-240 Hz : défaut 60 FPS)
const btnMaxFps = document.getElementById('btnMaxFps');
const FPS_STEPS = [30, 60, 120, 0];
const syncMaxFps = () => {
  if (!btnMaxFps) return;
  const v = Number.isFinite(settings.maxFps) ? settings.maxFps : 60;
  btnMaxFps.textContent = `LIMITE FPS : ${v > 0 ? `${v} FPS` : 'ILLIMITÉ'}`;
  btnMaxFps.classList.toggle('is-on', v > 0 && v <= 60);
  btnMaxFps.classList.toggle('is-alt', v > 60);
  btnMaxFps.classList.toggle('is-off', v === 0);
};
if (btnMaxFps) {
  btnMaxFps.addEventListener('click', () => {
    const cur = Number.isFinite(settings.maxFps) ? settings.maxFps : 60;
    const idx = FPS_STEPS.indexOf(cur);
    settings.maxFps = FPS_STEPS[(idx + 1) % FPS_STEPS.length];
    syncMaxFps();
    game.saveSettings();
  });
}
syncMaxFps();

// « Effets cinéma » : vignette et grain (CSS) et, en qualité Haute, la table de couleurs
const btnCinema = document.getElementById('btnCinema');
const syncCinema = () => {
  const on = settings.cinema !== false;
  btnCinema.textContent = `EFFETS CINÉMA : ${on ? 'OUI' : 'NON'}`;
  btnCinema.classList.toggle('is-on', on);
  btnCinema.classList.toggle('is-off', !on);
};
btnCinema.addEventListener('click', () => { settings.cinema = settings.cinema === false; syncCinema(); gfx.applyCinema(); game.saveSettings(); });
syncCinema();
// « Halo lumineux » (qualité Haute) : fenêtres, lampadaires et flammes rayonnent ; désactivable
const btnHalo = document.getElementById('btnHalo');
const syncHalo = () => {
  const on = settings.halo !== false;
  btnHalo.textContent = `HALO (HAUTE) : ${on ? 'OUI' : 'NON'}`;
  btnHalo.classList.toggle('is-on', on);
  btnHalo.classList.toggle('is-off', !on);
};
btnHalo.addEventListener('click', () => { settings.halo = settings.halo === false; syncHalo(); gfx.applyHalo(); game.saveSettings(); });
syncHalo();

// Cycle jour / nuit (summit.js) : auto (le temps passe), toujours nuit, toujours jour ; effectif dès la prochaine partie pour l'heure de départ, tout de suite pour le ciel
const btnDay = document.getElementById('btnDayCycle');
const DAY_LABELS = { auto: 'AUTO', night: 'TOUJOURS NUIT', day: 'TOUJOURS JOUR' };
const syncDay = () => {
  if (!btnDay) return;
  const fixedDay = !!world.isCircuitTest;
  const v = settings.dayCycle || 'auto';
  btnDay.textContent = fixedDay ? 'CYCLE JOUR / NUIT : JOUR FIXE' : `CYCLE JOUR / NUIT : ${DAY_LABELS[v] || 'AUTO'}`;
  btnDay.disabled = fixedDay;
  btnDay.title = fixedDay ? 'Le circuit utilise un éclairage diurne fixe.' : '';
  btnDay.classList.toggle('is-on', fixedDay || v === 'day');
  btnDay.classList.toggle('is-alt', !fixedDay && v === 'auto');
  btnDay.classList.toggle('is-off', !fixedDay && v === 'night');
};
if (btnDay) btnDay.addEventListener('click', () => { if (world.isCircuitTest) return; settings.dayCycle = settings.dayCycle === 'auto' ? 'night' : settings.dayCycle === 'night' ? 'day' : 'auto'; syncDay(); game.saveSettings(); });
syncDay();
const clockEl = document.getElementById('clock');
let clockTxt = null;
const updateClock = () => { // horloge du HUD (auto seulement)
  const fx_ = game.summitFx, show = !!fx_ && fx_.clockVisible() && game.started && !game.over;
  const txt = show ? `${fx_.clockText()}<small>${fx_.phaseName()}</small>` : '';
  if (txt !== clockTxt) { clockTxt = txt; clockEl.style.display = show ? 'block' : 'none'; clockEl.innerHTML = txt; }
};

const btnThirdPerson = document.getElementById('btnThirdPerson');
const syncThirdPerson = () => {
  if (!btnThirdPerson) return;
  const tp = !!settings.thirdPerson;
  btnThirdPerson.textContent = `CAMÉRA À PIED : ${tp ? '3E PERSONNE' : '1RE PERSONNE'}`;
  btnThirdPerson.classList.toggle('is-on', tp);
  btnThirdPerson.classList.toggle('is-alt', !tp);
};
game.syncThirdPersonBtn = syncThirdPerson;
if (btnThirdPerson) {
  btnThirdPerson.addEventListener('click', () => { settings.thirdPerson = !settings.thirdPerson; syncThirdPerson(); game.saveSettings(); });
}
syncThirdPerson();

const btnGearbox = document.getElementById('btnGearbox');
const syncGearbox = () => {
  if (!btnGearbox) return;
  const man = !!settings.manualGearbox;
  btnGearbox.textContent = `BOÎTE DE VITESSES : ${man ? 'MANUELLE' : 'AUTOMATIQUE'}`;
  btnGearbox.classList.toggle('is-on', man);
  btnGearbox.classList.toggle('is-alt', !man);
};
game.syncGearboxBtn = syncGearbox;
if (btnGearbox) {
  btnGearbox.addEventListener('click', () => { settings.manualGearbox = !settings.manualGearbox; syncGearbox(); game.saveSettings(); });
}
syncGearbox();

// Réinitialiser toutes les options (sauf les liaisons de touches qui ont leur propre bouton dans Touches)
document.getElementById('btnOptReset')?.addEventListener('click', (e) => {
  e.stopPropagation();
  Object.assign(settings, DEFAULT_SETTINGS);
  for (const [key, input] of Object.entries(optInputs)) {
    input.value = settings[key];
    input.nextElementSibling.textContent = optFormat[key](settings[key]);
  }
  appliedQuality = null;
  applyVisualSettings();
  sfx.setVolume(settings.volume);
  sfx.setMusicVolume(settings.music);
  syncMaxFps();
  syncCinema(); gfx.applyCinema();
  syncHalo(); gfx.applyHalo();
  syncDay();
  syncThirdPerson();
  syncGearbox();
  game.chat?.setVisible?.(settings.chat !== false);
  game.chat?.syncButton?.();
  game.saveSettings();
});

const openOptions = (back) => game.ui.openOptions(back);

hud.el.titlePanel.addEventListener('click', (e) => e.stopPropagation());
hud.el.menuPanel.addEventListener('click', (e) => e.stopPropagation());
hud.el.pausePanel.addEventListener('click', (e) => e.stopPropagation());
hud.el.optionsPanel.addEventListener('click', (e) => e.stopPropagation());
document.getElementById('btnQuickSolo')?.addEventListener('click', (e) => { e.stopPropagation(); hud.el.btnSolo.click(); });
document.getElementById('btnTitleEdit')?.addEventListener('click', (e) => { e.stopPropagation(); hud.showPanel('menuPanel'); });
document.getElementById('btnPlay').addEventListener('click', () => hud.showPanel('menuPanel'));
document.getElementById('btnOptions').addEventListener('click', () => openOptions('titlePanel'));
document.getElementById('btnPauseOptions').addEventListener('click', () => openOptions('pausePanel'));
document.getElementById('btnModMenu')?.addEventListener('click', () => {
  if (game.isMultiplayer && !game.isHost) {
    hud.popup("Menu Mods réservé à l'hôte", 'warning');
    return;
  }
  hud.hideOverlay();
  game.modMenu?.show();
});
document.getElementById('btnOptBack').addEventListener('click', () => hud.showPanel(game.ui.optionsBack));
document.getElementById('btnResume').addEventListener('click', () => lockAndPlay());
document.getElementById('btnModeBack').addEventListener('click', (e) => {
  e.stopPropagation();
  // Un salon déjà créé/rejoint doit être quitté avant de revenir au menu principal.
  if (game.net) { game.exitToMenu(); return; }
  hud.showPanel('titlePanel');
});
document.getElementById('btnQuit').addEventListener('click', (e) => {
  e.stopPropagation();
  game.exitToMenu();
});

// Précompilation de tous les shaders pendant le chargement : sinon chaque nouvel objet (zombie rampant,
// arme sortie de la boîte, grenade, bonus…) fait compiler son shader en pleine partie et le jeu saccade.
function precompileShaders() {
  const temp = [];
  const add = (o) => { scene.add(o); temp.push(o); };
  const sp = { type: 'ground', pos: world.startPos.clone() };
  const zs = world.isCircuitTest ? [] : [new Zombie(scene, sp, 100, 1, () => {}), new Zombie(scene, sp, 100, 1, () => {}, null, { crawler: true }), new Zombie(scene, sp, 100, 1, () => {}, null, { boss: true })];
  if (!world.isCircuitTest) {
    add(makeGrenadeModel({ withPin: true, withLed: true }));
    add(makeTeddy());
    const disp = makeDisplay(); add(disp.root); disp.showPap('rifle');
    for (const k of ['armored', 'bloat']) zs.push(new Zombie(scene, sp, 100, 1, () => {}, null, { kind: k }));
    zs.push(new Boss(scene, sp, 100, () => {}, null, {}));
  }
  add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), wreckMaterial())); // épave de moto (matériau noir partagé)
  for (const ch of [CHARACTERS[0], CHARACTERS[1]]) { const av = new Avatar(ch); av.flash.visible = true; add(av.root); }
  add(new THREE.Mesh(HALO_GEO, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.35), new THREE.MeshStandardMaterial({ color: 0x22ff66, emissive: 0x22ff66, emissiveIntensity: 1.2, roughness: 0.3 })));
  add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ transparent: true })));
  const tagTex = new THREE.CanvasTexture(document.createElement('canvas'));
  add(new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex, depthTest: false, transparent: true })));
  add(new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex, depthTest: false, transparent: true, fog: false }))); // étiquette de nom des coéquipiers
  if (world.windowSpawns?.length) world.windowSpawns[0].getQuad();
  shareProgramFlags(scene); // before the compile: materials that differ only by a baked flag share one program (programShare.js)
  // les objets cachés (autres armes, zombies en attente…) sont rendus visibles le temps de la compilation ;
  // pas les lumières, pour compiler avec le vrai nombre de lumières
  const hidden = [], culled = [];
  scene.traverse((o) => {
    if (!o.visible && !o.isLight && !o.userData.lod) { hidden.push(o); o.visible = true; } // (le relief des façades lointain reste coupé : ses shaders sont compilés par les tuiles proches)
    if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
  });
  gfx.compile(); // (dans la cible de la qualité Haute si besoin : un seul jeu de variantes de shaders)
  if (!world.isCircuitTest) for (const t of zombieTextures()) renderer.initTexture(t);
  // vrai rendu (avec les ombres), à l'écran derrière le menu : envoie textures et géométries à la carte
  // graphique et force le pilote à finir la compilation, sinon c'est le premier affichage en jeu qui saccade.
  // (pas dans une cible hors écran : three.js y utilise d'autres variantes de shaders, sans tone mapping)
  renderer.shadowMap.needsUpdate = true;
  gfx.render();
  warmUpload(scene, renderer, () => gfx.render()); // the hidden LOD meshes (interiors, relief) upload now, so their CPU arrays are freed at load
  for (const o of hidden) o.visible = false;
  for (const o of culled) o.frustumCulled = true;
  // on retire les zombies témoins SANS libérer leurs matériaux : un shader dont plus aucun matériau ne se sert
  // est détruit par three.js, et serait recompilé au premier zombie de la manche suivante
  for (const z of zs) { scene.remove(z.group); if (z.mound) scene.remove(z.mound); }
  for (const o of temp) scene.remove(o);
  tagTex.dispose();
}
await Promise.all([...(world.isCircuitTest ? [] : [preloadZombieModel()]), preloadCharacterModels(CHARACTERS)]);
precompileShaders();
game.renderCharacterPortraits?.();

game.reset(true);
hud.showMenu(
  world.isCircuitTest ? 'STRASBOURG RING' : 'ZOMBIE SURVIVAL',
  world.isCircuitTest ? `${world.mapName}<br>Circuit d’essai en libre circulation, sans zombies.` : `${world.mapName}<br>Survivez seul ou en coopération.`
);

// Mode debug : ?debug&x=0&z=0&yaw=0&pitch=0, ou reconnexion auto salon : ?host=ABCD / ?join=ABCD
const q = new URLSearchParams(location.search);
if (q.has('host') || q.has('join')) {
  const hCode = q.get('host');
  const jCode = q.get('join');
  const cleanUrl = new URL(location.href);
  cleanUrl.searchParams.delete('host');
  cleanUrl.searchParams.delete('join');
  history.replaceState(null, '', cleanUrl.toString());
  hud.showPanel('menuPanel');
  if (hCode) {
    hostRoom(hCode);
  } else if (jCode) {
    hud.el.joinCode.value = jCode;
    joinRoom(jCode, 5);
  }
}
if (q.has('debug')) {
  const pl = game.player;
  if (q.has('gare') && world.gare) { game.startArea = 'gare'; game.pickRandomSpawn(); game.applySpawnPoint(game.activeSpawn, 0); } // ?debug&gare : start at the station
  if (q.has('gare') && q.has('train') && game.train) { const t = game.train; game.placeInTram(t, t.veh[2].uc + 1.0, 0); } // ?debug&gare&train : standing in the aisle of the middle coach
  // ?debug&intro : the train intro (the start area was chosen before the first reset : the player already stands in the train at τ = 0)
  if (q.has('x')) pl.pos.x = parseFloat(q.get('x'));
  if (q.has('z')) pl.pos.z = parseFloat(q.get('z'));
  if (q.has('yaw')) pl.yaw = parseFloat(q.get('yaw'));
  if (q.has('pitch')) pl.pitch = parseFloat(q.get('pitch'));
  game.started = true;
  game.playing = true;
  hud.hideOverlay();
  console.log('[DBG] windowSpawns=', world.windowSpawns?.length, 'groundSpawns=', world.spawnPoints.length);

  const adv = (z, t) => { for (let k = 0; k < Math.round(t / 0.05); k++) z.update(0.05, [pl], game.zombies, world); };
  const fwd = (d, side = 0) => ({ x: pl.pos.x - Math.sin(pl.yaw) * d + Math.cos(pl.yaw) * side, z: pl.pos.z - Math.cos(pl.yaw) * d - Math.sin(pl.yaw) * side });
  if (!world.isCircuitTest && q.has('zw') && world.windowSpawns?.length) {
    const wins = [...world.windowSpawns].sort((a, b) => Math.hypot(a.outside.x - pl.pos.x, a.outside.z - pl.pos.z) - Math.hypot(b.outside.x - pl.pos.x, b.outside.z - pl.pos.z));
    const w = wins[parseInt(q.get('wi') || '0')];
    pl.pos.x = w.outside.x + w.nx * 4.5; pl.pos.z = w.outside.z + w.nz * 4.5;
    pl.yaw = Math.atan2(w.nx, w.nz); pl.pitch = -0.05;
    const z = new Zombie(scene, w, 100, 2, () => {});
    game.zombies.push(z);
    adv(z, parseFloat(q.get('zw')));
  }
  if (!world.isCircuitTest && q.has('zg')) {
    const f = fwd(4);
    const z = new Zombie(scene, { type: 'ground', pos: new THREE.Vector3(f.x, 0, f.z) }, 100, 2, () => {});
    game.zombies.push(z);
    adv(z, parseFloat(q.get('zg')));
  }
  if (!world.isCircuitTest && q.has('zn')) {
    const n = parseInt(q.get('zn'));
    for (let i = 0; i < n; i++) {
      const f = fwd(3 + i * 1.6, (i % 2 ? 1 : -1) * (0.8 + i * 0.3));
      const z = new Zombie(scene, { type: 'ground', pos: new THREE.Vector3(f.x, 0, f.z) }, 100, 2, () => {});
      game.zombies.push(z);
      adv(z, 4.5);
    }
  }
}

// ------------------------------------------------------------- Boucle
// Musique : de plus en plus dure avec les manches, à fond pendant le finale, étouffée dans les menus et en pause
// (en multijoueur la partie continue pendant la pause, donc la musique aussi)
function updateMusicMood() {
  const inGame = game.started && !game.over;
  const intensity = !inGame ? 0.3 : game.finale ? 1 : Math.min(0.85, 0.3 + game.round * 0.05);
  const paused = !game.isMultiplayer && !game.playing;
  // Muffled uniquement si le joueur est en pause d'une partie active (jamais sur l'écran titre ou les menus)
  sfx.setMood(intensity, inGame && paused);
}

let shadowFrame = 0;
let lastFrameMs = 0;
let lastSimMs = 0;
function frame(now = performance.now()) {
  requestAnimationFrame(frame);
  // Onglet caché : aucune dépense CPU/GPU de rendu
  if (document.hidden) { lastSimMs = now; return; }
  const frozen = !game.isMultiplayer && !game.playing && game.started && !game.over && !q.has('debug');
  const idleUi = !q.has('debug') && (!game.started || game.over || frozen || (!game.isMultiplayer && !!game.gunsmith?.open));
  const capFps = idleUi ? 15 : (Number.isFinite(settings.maxFps) ? settings.maxFps : 60);
  if (capFps > 0 && lastFrameMs > 0) {
    const minInterval = (1000 / capFps) - 1.5;
    if (now - lastFrameMs < minInterval) return;
  }
  lastFrameMs = now;
  const dt = lastSimMs > 0 ? Math.min(Math.max(0.001, (now - lastSimMs) * 0.001), 0.05) : 1 / 60;
  lastSimMs = now;
  // Solo : le menu pause fige le jeu. En multijoueur la partie continue.
  if (game.started && !game.over && !frozen) game.update(dt);
  else if (frozen) { game.summitFx?.step(dt, true); game.introFrozen?.(); } // le ciel de l'Aube continue pendant la pause du solo (the train intro's rolling sound stops)
  hud.update(dt);
  updateClock();
  game.scoreboard?.update(dt);
  game.chat?.update(dt);
  updateMusicMood();
  game.ambienceFrame?.(dt);
  // ombres : ignorées quand la scène est figée/menu, recalculées une image sur deux en jeu
  if (!idleUi) {
    shadowFrame++;
    if (shadowFrame % (gfx.level?.shadowEvery ?? 2) === 0) renderer.shadowMap.needsUpdate = true;
  }
  gfx.update(dt);
  gfx.render();
}
frame();

window.game = game;
window.__game = game;
game.scene = scene; // accès console / outils de test (tools/make-docs.mjs)
game.fx = fx;
game.THREE = THREE;
game.renderer = renderer;
game.camera = camera;
// Vue partagée avec les repères des coéquipiers (remote.js) : caméra, hauteur d'écran, test de visibilité (rayon 4 fois par seconde et par joueur)
game.view = {
  camera,
  get height() { return renderer.domElement.clientHeight || window.innerHeight; },
  occluded(from, pos, y) {
    const dx = pos.x - from.x, dy = y - from.y, dz = pos.z - from.z, d = Math.hypot(dx, dy, dz);
    if (d < 1) return false;
    return world.rayHit(from.x, from.y, from.z, dx / d, dy / d, dz / d, d, true) < d - 0.6;
  },
};
