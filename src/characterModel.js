import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// =====================================================================
//  Modèles 3D externes (.glb) pour les personnages jouables.
//  Chargés une seule fois au démarrage depuis public/models/characters/<id>.glb.
//  Si un .glb est absent, le personnage conserve son Avatar procédural.
// =====================================================================

const TEMPLATES = new Map(); // id -> { scene, animations, clips, boneNames, armDropL, armDropR }
let LOAD_ALL_PROMISE = null;

const BONE_ALIASES = {
  hips: ['hips', 'pelvis', 'root_hips', 'mixamorighips', 'bip01_pelvis', 'cc_base_hip'],
  spine: ['spine1', 'spine_01', 'spine', 'chest', 'upperchest', 'mixamorigspine1', 'mixamorigspine', 'bip01_spine1'],
  neck: ['neck', 'mixamorigneck', 'bip01_neck', 'cc_base_neck'],
  head: ['head', 'mixamorighead', 'bip01_head', 'cc_base_head'],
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
  const byNorm = new Map(), all = [];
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

function normalizeCharacterScene(root, targetHeight = 1.76) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3(), center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const scale = size.y > 0.01 ? targetHeight / size.y : 1;

  const holder = new THREE.Group();
  holder.name = 'CharacterGlbHolder';
  // Avatar regarde vers -Z alors que glTF standard regarde vers +Z : rotation de 180° autour de Y
  root.rotation.y += Math.PI;
  root.scale.multiplyScalar(scale);
  root.position.set(center.x * scale, -box.min.y * scale, center.z * scale);
  holder.add(root);
  holder.updateMatrixWorld(true);
  return holder;
}

async function loadOne(id, targetHeight = 1.76) {
  if (TEMPLATES.has(id)) return TEMPLATES.get(id);
  const url = `./models/characters/${id}.glb`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return null; // Vite SPA fallback si le fichier est absent
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 12) return null;
    const magic = new DataView(buf).getUint32(0, true);
    const firstByte = new Uint8Array(buf, 0, 1)[0];
    if (magic !== 0x46546c67 && firstByte !== 0x7b) return null;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.parseAsync(buf, './models/characters/');
    if (!gltf?.scene) return null;

    const holder = normalizeCharacterScene(gltf.scene, targetHeight);
    const bones = matchBones(holder);
    const boneNames = {};
    for (const [k, b] of Object.entries(bones)) boneNames[k] = b.name;

    const armToDownL = computeRestArmToDown(bones.leftArm, bones.leftForeArm);
    const armToDownR = computeRestArmToDown(bones.rightArm, bones.rightForeArm);

    const tpl = { scene: holder, boneNames, armToDownL, armToDownR };
    TEMPLATES.set(id, tpl);
    return tpl;
  } catch {
    return null;
  }
}

export async function preloadCharacterModels(characters) {
  if (LOAD_ALL_PROMISE) return LOAD_ALL_PROMISE;
  LOAD_ALL_PROMISE = Promise.all(
    characters.map((ch) => loadOne(ch.id, 1.76))
  );
  return LOAD_ALL_PROMISE;
}

export const hasCharacterModel = (id) => TEMPLATES.has(id);

const _qParent = new THREE.Quaternion();
const _qTorso = new THREE.Quaternion();
const _qNeck = new THREE.Quaternion();
const _qPitch = new THREE.Quaternion();
const _qHead = new THREE.Quaternion();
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
    restModelQ,
    parentRestModelQ,
    parentWorldScaleY: Math.abs(parentScale.y) > 1e-5 ? parentScale.y : 1,
    restPosY: bone.position.y,
  };
}

function applyModelDelta(info, deltaModelQ, parentDeltaModelQ = null) {
  if (!info) return;
  if (parentDeltaModelQ) {
    _qParent.copy(parentDeltaModelQ).multiply(info.parentRestModelQ);
  } else {
    _qParent.copy(info.parentRestModelQ);
  }
  info.bone.quaternion
    .copy(_qParent)
    .invert()
    .multiply(deltaModelQ)
    .multiply(info.restModelQ);
}

export function instantiateCharacterRig(id) {
  const tpl = TEMPLATES.get(id);
  if (!tpl) return null;
  const root = cloneSkinned(tpl.scene);
  root.updateMatrixWorld(true);

  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
  });

  const byName = new Map();
  root.traverse((o) => { if (o.isBone && !byName.has(o.name)) byName.set(o.name, o); });
  const b = {};
  for (const [k, name] of Object.entries(tpl.boneNames)) {
    b[k] = cacheRestData(root, byName.get(name));
  }
  const hasBones = Object.keys(b).length > 0;

  return {
    root,
    hasBones,
    sync(avatar) {
      if (!hasBones) return;
      if (b.hips) {
        b.hips.bone.position.y = b.hips.restPosY + (avatar.hips.position.y - 0.92) / b.hips.parentWorldScaleY;
      }
      _qTorso.copy(avatar.torsoG.quaternion);
      applyModelDelta(b.spine, _qTorso);

      _qHead.copy(_qTorso).multiply(avatar.headG.quaternion);
      if (b.neck) {
        _qNeck.copy(_qTorso).slerp(_qHead, 0.42);
        applyModelDelta(b.neck, _qNeck, _qTorso);
        applyModelDelta(b.head, _qHead, _qNeck);
      } else {
        applyModelDelta(b.head, _qHead, _qTorso);
      }

      _qPitch.copy(_qTorso).multiply(avatar.pitchG.quaternion);
      // Avatar.arms[0] = côté -1 (gauche), Avatar.arms[1] = côté +1 (droite)
      const lArm = avatar.arms[0], rArm = avatar.arms[1];
      if (lArm) {
        _qSh.copy(_qPitch).multiply(lArm.sh.quaternion).multiply(tpl.armToDownL);
        applyModelDelta(b.leftArm, _qSh, _qTorso);
        _qEl.copy(_qPitch).multiply(lArm.sh.quaternion).multiply(lArm.el.quaternion).multiply(tpl.armToDownL);
        applyModelDelta(b.leftForeArm, _qEl, _qSh);
      }
      if (rArm) {
        _qSh.copy(_qPitch).multiply(rArm.sh.quaternion).multiply(tpl.armToDownR);
        applyModelDelta(b.rightArm, _qSh, _qTorso);
        _qEl.copy(_qPitch).multiply(rArm.sh.quaternion).multiply(rArm.el.quaternion).multiply(tpl.armToDownR);
        applyModelDelta(b.rightForeArm, _qEl, _qSh);
      }

      // Avatar.legs[0] = côté -1 (gauche), Avatar.legs[1] = côté +1 (droite)
      const lLeg = avatar.legs[0], rLeg = avatar.legs[1];
      if (lLeg) {
        _qHip.copy(lLeg.hip.quaternion);
        applyModelDelta(b.leftUpLeg, _qHip);
        _qKnee.copy(_qHip).multiply(lLeg.knee.quaternion);
        applyModelDelta(b.leftLeg, _qKnee, _qHip);
      }
      if (rLeg) {
        _qHip.copy(rLeg.hip.quaternion);
        applyModelDelta(b.rightUpLeg, _qHip);
        _qKnee.copy(_qHip).multiply(rLeg.knee.quaternion);
        applyModelDelta(b.rightLeg, _qKnee, _qHip);
      }
    },
  };
}
