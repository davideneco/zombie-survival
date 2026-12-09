import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// =====================================================================
//  Modèle 3D externe (.glb) pour les zombies (Mixamo / Tripo / Meshy).
//  Chargé une seule fois au démarrage depuis public/models/zombie.glb.
//  Si le fichier est absent, le jeu retombe automatiquement sur le modèle
//  procédural de zombieSkin.js sans erreur ni latence.
// =====================================================================

const TARGET_HEIGHT = 1.76;
const DEFAULT_MODEL_URL = './models/zombie.glb';

let TEMPLATE = null; // { scene, animations, boneNames, scale, hipsRestY, armDropL, armDropR }
let LOAD_PROMISE = null;

const BONE_ALIASES = {
  hips: ['hips', 'pelvis', 'root_hips', 'mixamorighips', 'bip01_pelvis', 'cc_base_hip'],
  spine: ['spine1', 'spine_01', 'spine', 'chest', 'upperchest', 'mixamorigspine1', 'mixamorigspine', 'bip01_spine1'],
  neck: ['neck', 'mixamorigneck', 'bip01_neck', 'cc_base_neck'],
  head: ['head', 'mixamorighead', 'bip01_head', 'cc_base_head'],
  jaw: ['jaw', 'jaw_bone', 'chin', 'cc_base_jawroot'],
  leftArm: ['leftarm', 'leftupperarm', 'upperarm_l', 'upper_arm_l', 'arm_l', 'l_upperarm', 'mixamorigleftarm', 'bip01_l_upperarm'],
  leftForeArm: ['leftforearm', 'leftlowerarm', 'lowerarm_l', 'forearm_l', 'l_forearm', 'mixamorigleftforearm', 'bip01_l_forearm'],
  rightArm: ['rightarm', 'rightupperarm', 'upperarm_r', 'upper_arm_r', 'arm_r', 'r_upperarm', 'mixamorigrightarm', 'bip01_r_upperarm'],
  rightForeArm: ['rightforearm', 'rightlowerarm', 'lowerarm_r', 'forearm_r', 'r_forearm', 'mixamorigrightforearm', 'bip01_r_forearm'],
  leftUpLeg: ['leftupleg', 'leftthigh', 'thigh_l', 'upperleg_l', 'l_thigh', 'mixamorigleftupleg', 'bip01_l_thigh'],
  leftLeg: ['leftleg', 'leftshin', 'leftcalf', 'calf_l', 'shin_l', 'lowerleg_l', 'l_calf', 'mixamorigleftleg', 'bip01_l_calf'],
  rightUpLeg: ['rightupleg', 'rightthigh', 'thigh_r', 'upperleg_r', 'r_thigh', 'mixamorigrightupleg', 'bip01_r_thigh'],
  rightLeg: ['rightleg', 'rightshin', 'rightcalf', 'calf_r', 'shin_r', 'lowerleg_r', 'r_calf', 'mixamorigrightleg', 'bip01_r_calf'],
};

const normBone = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function matchBones(root) {
  const byNorm = new Map();
  const all = [];
  root.traverse((o) => {
    if (o.isBone) {
      all.push(o);
      const n = normBone(o.name);
      if (!byNorm.has(n)) byNorm.set(n, o);
    }
  });
  const mapped = {};
  for (const [key, aliases] of Object.entries(BONE_ALIASES)) {
    for (const a of aliases) {
      if (byNorm.has(a)) { mapped[key] = byNorm.get(a); break; }
    }
    if (!mapped[key]) {
      const hit = all.find((b) => aliases.some((a) => normBone(b.name).endsWith(a)));
      if (hit) mapped[key] = hit;
    }
  }
  return mapped;
}

const DOWN_VEC = new THREE.Vector3(0, -1, 0);

function computeRestArmToDown(armBone, childBone) {
  const q = new THREE.Quaternion();
  if (!armBone || !childBone) return q;
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
  armBone.getWorldPosition(p0);
  childBone.getWorldPosition(p1);
  const v = p1.sub(p0);
  if (v.lengthSq() < 1e-6) return q;
  v.normalize();
  return q.setFromUnitVectors(v, DOWN_VEC);
}

function normalizeScene(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3(), center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const scale = size.y > 0.01 ? TARGET_HEIGHT / size.y : 1;

  const holder = new THREE.Group();
  holder.name = 'ZombieGlbHolder';
  root.scale.multiplyScalar(scale);
  root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  holder.add(root);
  holder.updateMatrixWorld(true);
  return { holder, scale };
}

function findClips(animations = []) {
  const pick = (re) => animations.find((c) => re.test(c.name)) || null;
  return {
    idle: pick(/idle|stand|breath/i),
    walk: pick(/walk|shamble|limp/i),
    run: pick(/run|sprint|chase/i),
    attack: pick(/attack|bite|hit|strike|slash/i),
    death: pick(/death|die|fall/i),
    crawl: pick(/crawl/i),
  };
}

export async function preloadZombieModel(url = DEFAULT_MODEL_URL) {
  if (TEMPLATE) return TEMPLATE;
  if (LOAD_PROMISE) return LOAD_PROMISE;
  LOAD_PROMISE = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) return null; // Vite SPA fallback si le fichier n'existe pas
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 12) return null;
      const magic = new DataView(buf).getUint32(0, true);
      const firstByte = new Uint8Array(buf, 0, 1)[0];
      if (magic !== 0x46546c67 && firstByte !== 0x7b) return null; // ni 'glTF' ni JSON

      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      const basePath = url.slice(0, url.lastIndexOf('/') + 1) || './';
      const gltf = await loader.parseAsync(buf, basePath);
      if (!gltf?.scene) return null;

      const { holder, scale } = normalizeScene(gltf.scene);
      const bones = matchBones(holder);
      const boneNames = {};
      for (const [k, b] of Object.entries(bones)) boneNames[k] = b.name;

      const armToDownL = computeRestArmToDown(bones.leftArm, bones.leftForeArm);
      const armToDownR = computeRestArmToDown(bones.rightArm, bones.rightForeArm);

      TEMPLATE = {
        scene: holder,
        animations: gltf.animations || [],
        clips: findClips(gltf.animations),
        boneNames,
        scale,
        armToDownL,
        armToDownR,
      };
      return TEMPLATE;
    } catch {
      return null;
    }
  })();
  return LOAD_PROMISE;
}

export const hasZombieModel = () => !!TEMPLATE;

// Calculs réutilisables pour transférer les rotations en espace modèle sur n'importe quel squelette
const _qParent = new THREE.Quaternion();
const _qSpine = new THREE.Quaternion();
const _qNeck = new THREE.Quaternion();
const _qHead = new THREE.Quaternion();
const _qJaw = new THREE.Quaternion();
const _qSh = new THREE.Quaternion();
const _qEl = new THREE.Quaternion();
const _qHip = new THREE.Quaternion();
const _qKnee = new THREE.Quaternion();

function cacheRestData(root, bone) {
  if (!bone) return null;
  const restModelQ = new THREE.Quaternion();
  const parentRestModelQ = new THREE.Quaternion();
  const parentScale = new THREE.Vector3(1, 1, 1);
  bone.getWorldQuaternion(restModelQ);
  if (bone.parent && bone.parent !== root) {
    bone.parent.getWorldQuaternion(parentRestModelQ);
    bone.parent.getWorldScale(parentScale);
  }
  return {
    bone,
    restLocalQ: bone.quaternion.clone(),
    restModelQ,
    parentRestModelQ,
    parentWorldScaleY: Math.abs(parentScale.y) > 1e-5 ? parentScale.y : 1,
    restPosY: bone.position.y,
    restScale: bone.scale.clone(),
  };
}

function applyModelDelta(info, deltaModelQ, parentDeltaModelQ = null) {
  if (!info) return;
  if (parentDeltaModelQ) {
    _qParent.copy(parentDeltaModelQ).multiply(info.parentRestModelQ);
  } else {
    _qParent.copy(info.parentRestModelQ);
  }
  // Q_local = P_curr^-1 * D_model * R_rest_model
  info.bone.quaternion
    .copy(_qParent)
    .invert()
    .multiply(deltaModelQ)
    .multiply(info.restModelQ);
}

export function instantiateZombieRig() {
  if (!TEMPLATE) return null;
  const root = cloneSkinned(TEMPLATE.scene);
  root.updateMatrixWorld(true);

  const mats = [];
  const matSet = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const cloned = list.map((m) => {
      if (!m) return m;
      const c = m.clone();
      if (!matSet.has(c) && c.color) { matSet.add(c); mats.push(c); }
      return c;
    });
    o.material = Array.isArray(o.material) ? cloned : cloned[0];
  });

  const byName = new Map();
  root.traverse((o) => { if (o.isBone && !byName.has(o.name)) byName.set(o.name, o); });
  const b = {};
  for (const [k, name] of Object.entries(TEMPLATE.boneNames)) {
    b[k] = cacheRestData(root, byName.get(name));
  }

  let mixer = null, actions = null, activeAction = null;
  const hasClips = !!(TEMPLATE.clips.walk || TEMPLATE.clips.run || TEMPLATE.clips.idle);
  if (hasClips) {
    mixer = new THREE.AnimationMixer(root);
    actions = {};
    for (const [k, clip] of Object.entries(TEMPLATE.clips)) {
      if (!clip) continue;
      const act = mixer.clipAction(clip);
      if (k === 'death') { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; }
      actions[k] = act;
    }
  }

  const playClip = (key, speed = 1) => {
    if (!actions) return;
    const next = actions[key] || actions.walk || actions.idle;
    if (!next) return;
    next.timeScale = speed;
    if (activeAction === next) return;
    next.reset().play();
    if (activeAction) activeAction.crossFadeTo(next, 0.18, false);
    activeAction = next;
  };

  return {
    root,
    mats,
    bones: b,
    scale: TEMPLATE.scale,
    hasBones: Object.keys(b).length > 0,
    setHeadVisible(vis) {
      if (b.head) {
        if (vis) b.head.bone.scale.copy(b.head.restScale);
        else b.head.bone.scale.setScalar(0.0001);
      }
    },
    setCrawler(on) {
      for (const k of ['leftUpLeg', 'rightUpLeg']) {
        if (!b[k]) continue;
        if (on) b[k].bone.scale.setScalar(0.0001);
        else b[k].bone.scale.copy(b[k].restScale);
      }
    },
    sync(zombie, dt = 0) {
      if (mixer) {
        if (zombie.dead) playClip('death', 1);
        else if (zombie.crawler && actions.crawl) playClip('crawl', 1);
        else if (zombie.attacking && actions.attack) playClip('attack', 1.1);
        else if (zombie.runner && actions.run) playClip('run', Math.max(0.8, zombie.speed / 4));
        else playClip('walk', Math.max(0.7, zombie.speed / 2));
        mixer.update(dt);
        return;
      }
      if (!this.hasBones) return;

      if (b.hips) {
        b.hips.bone.position.y = b.hips.restPosY + (zombie.hips.position.y - 0.95) / b.hips.parentWorldScaleY;
      }
      _qSpine.copy(zombie.spine.quaternion);
      applyModelDelta(b.spine, _qSpine);

      _qHead.copy(_qSpine).multiply(zombie.headGroup.quaternion);
      if (b.neck) {
        _qNeck.copy(_qSpine).slerp(_qHead, 0.42);
        applyModelDelta(b.neck, _qNeck, _qSpine);
        applyModelDelta(b.head, _qHead, _qNeck);
      } else {
        applyModelDelta(b.head, _qHead, _qSpine);
      }

      if (b.jaw) {
        _qJaw.copy(_qHead).multiply(zombie.jaw.quaternion);
        applyModelDelta(b.jaw, _qJaw, _qHead);
      }

      // Bras : zombie.arms[0] = côté -1 (droit), zombie.arms[1] = côté +1 (gauche)
      const rArm = zombie.arms[0], lArm = zombie.arms[1];
      if (rArm) {
        _qSh.copy(_qSpine).multiply(rArm.shoulder.quaternion).multiply(TEMPLATE.armToDownR);
        applyModelDelta(b.rightArm, _qSh, _qSpine);
        _qEl.copy(_qSpine).multiply(rArm.shoulder.quaternion).multiply(rArm.elbow.quaternion).multiply(TEMPLATE.armToDownR);
        applyModelDelta(b.rightForeArm, _qEl, _qSh);
      }
      if (lArm) {
        _qSh.copy(_qSpine).multiply(lArm.shoulder.quaternion).multiply(TEMPLATE.armToDownL);
        applyModelDelta(b.leftArm, _qSh, _qSpine);
        _qEl.copy(_qSpine).multiply(lArm.shoulder.quaternion).multiply(lArm.elbow.quaternion).multiply(TEMPLATE.armToDownL);
        applyModelDelta(b.leftForeArm, _qEl, _qSh);
      }

      // Jambes : zombie.legs[0] = côté -1 (droit), zombie.legs[1] = côté +1 (gauche)
      const rLeg = zombie.legs[0], lLeg = zombie.legs[1];
      if (rLeg) {
        _qHip.copy(rLeg.hip.quaternion);
        applyModelDelta(b.rightUpLeg, _qHip);
        _qKnee.copy(_qHip).multiply(rLeg.knee.quaternion);
        applyModelDelta(b.rightLeg, _qKnee, _qHip);
      }
      if (lLeg) {
        _qHip.copy(lLeg.hip.quaternion);
        applyModelDelta(b.leftUpLeg, _qHip);
        _qKnee.copy(_qHip).multiply(lLeg.knee.quaternion);
        applyModelDelta(b.leftLeg, _qKnee, _qHip);
      }
    },
    dispose() {
      if (mixer) mixer.stopAllAction();
      for (const m of mats) m.dispose();
    },
  };
}
