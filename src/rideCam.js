import * as THREE from 'three';
import { CONFIG } from './config.js';
import { Avatar, mountAvatar, dismountAvatar, seatedUpdate } from './characters.js';

// =====================================================================
//  Vue à la troisième personne (à pied via CONFIG.player.tpCam ou sur un véhicule via CONFIG.vehicles.cam).
//  Il n'y a toujours qu'UNE caméra : player.camera, qui sert aussi aux tirs.
//  - À pied : épaule droite décalée (+0,42 m, bornée contre les murs) et rapprochée en visée (clic droit) ; les lunettes
//    complètes (ACOG/×4/Sniper) repassent automatiquement en vue lunette à la première personne pendant la visée.
//  - Collision : trois rayons pivot -> caméra (centre, puis ±rayOffset), médiane moins margin ; plafond et sol bornent la hauteur.
//  - AUCUNE lumière ajoutée ni masquée (ce qui recompilerait tous les shaders).
// =====================================================================

const ease = (t) => 1 - (1 - t) ** 3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class RideCam {
  constructor(player) {
    this.p = player;
    this.k = 0;               // 0 = première personne, 1 = bras tendu
    this.dist = 0;            // distance réelle caméra - pivot (m)
    this.cl = Infinity;       // longueur autorisée par les obstacles (lissée)
    this.len = 0;             // longueur du bras actuelle
    this.footArm = CONFIG.player.tpCam.arm;
    this.downTilt = 0;
    this.pivot = new THREE.Vector3();
    this.hasPivot = false;
    this.rateUp = 1 / CONFIG.vehicles.cam.mountTime;
    this.wasVeh = false; this.wasWant = false;
    this.avatar = null;
    this.holder = new THREE.Group();
    this.holder.rotation.order = 'YXZ';
    this.holder.visible = false;
    this.mounted = null;      // véhicule sur lequel le personnage est posé
    this.fireNow = false;
    this.fl = { y: 0, region: 0 };
    this.d = new THREE.Vector3(); this.tmp = new THREE.Vector3();
  }

  // Nouvelle partie / réapparition : retour à une vue normale
  reset() {
    this.k = 0; this.dist = 0; this.cl = Infinity; this.hasPivot = false; this.wasVeh = false; this.wasWant = false;
    this.footArm = CONFIG.player.tpCam.arm; this.downTilt = 0;
    if (this.mounted) { dismountAvatar(this.holder); this.mounted = null; }
    if (this.holder.parent) this.holder.parent.remove(this.holder);
    this.holder.visible = false;
  }

  get avatarVisible() { return this.holder.visible; }
  // le joueur regarde en vue externe (les tirs partent de plus loin que la caméra, le viewmodel 1re personne est caché)
  get external() {
    const max = this.wasVeh ? CONFIG.vehicles.cam.viewmodelMax : CONFIG.player.tpCam.viewmodelMax;
    return this.dist >= max;
  }
  fire() { this.fireNow = true; }
  stab() { this.avatar?.stab(); }

  wantThird(veh) {
    const p = this.p;
    if (p.game.camLock) return false; // cinématique orbitale (Acte V)
    if (veh) return p.game.settings.tpVehicle !== false && !(!veh.v.isDriver(veh.seat) && p.aiming);
    if (!p.game.settings.thirdPerson) return false;
    if (p.curCfg?.fullScope && p.aiming && !p.downed && !p.dead && !p.locked) return false; // lunette sniper/ACOG : visée directe
    return true;
  }

  // Appelé à chaque image (après le tir) : renvoie true si la caméra a été placée ici (sinon Player pose la vue à la première personne).
  // veh : { v, seat } ou null ; foot : œil à pied { x, y, z } ; shake : secousse (m)
  update(dt, veh, foot, shake) {
    const C = veh ? CONFIG.vehicles.cam : CONFIG.player.tpCam, p = this.p, w = p.world;
    const want = this.wantThird(veh);
    if (veh && !this.wasVeh) this.rateUp = 1 / C.mountTime;
    else if (!veh && want && !this.wasWant) this.rateUp = 1 / C.enterTime;
    else if (veh && want && !this.wasWant) this.rateUp = 1 / C.aimTime; // retour après la visée, ou touche V
    this.wasVeh = !!veh; this.wasWant = want;
    if (want) this.k = Math.min(1, this.k + dt * this.rateUp);
    else this.k = Math.max(0, this.k - dt / (veh ? C.aimTime : C.leaveTime));

    if (veh) {
      this.len = veh.v.def.camArm;
    } else {
      const targetArm = (p.aiming && !p.downed && !p.dead && !p.locked) ? C.aimArm : C.arm;
      this.footArm += (targetArm - this.footArm) * Math.min(1, dt * C.aimLerp);
      this.len = this.footArm;
    }

    if (this.k <= 0) { // première personne complète
      this.dist = 0; this.cl = Infinity; this.hasPivot = false;
      this.syncAvatar(dt, null);
      return false;
    }
    const arm = this.len * ease(this.k);

    // direction de visée (la même que celle de la caméra)
    const yaw = p.yaw, pitch = p.pitch + p.recoil;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
    const d = this.d.set(-sy * cp, sp, -cy * cp);

    // pivot : véhicule ou épaule droite du joueur à pied (bornée contre un mur à droite)
    const t = this.tmp;
    if (veh) {
      if (veh.v.def.isCar && this.k > 0.25) {
        veh.v.toWorld(veh.v.def.isSuv ? [0, 1.72, 0.35] : [0, 1.32, 0.25], t);
        t.y += C.pivotUp;
      } else {
        veh.v.eyeWorld(veh.seat, t);
        t.y += C.pivotUp;
        if (!veh.v.isDriver(veh.seat)) { t.x += cy * C.pivotRight; t.z -= sy * C.pivotRight; }
      }
    } else {
      let rOff = C.pivotRight;
      if (w.rayHit && rOff > 0) {
        const hitR = w.rayHit(foot.x, foot.y + C.pivotUp * 0.5, foot.z, cy, 0, -sy, rOff + 0.18);
        rOff = Math.max(0, Math.min(rOff, hitR - 0.18));
      }
      t.set(foot.x + cy * rOff, foot.y + C.pivotUp, foot.z - sy * rOff);
    }
    if (!this.hasPivot) { this.pivot.copy(t); this.hasPivot = true; }
    else this.pivot.lerp(t, 1 - Math.exp(-C.follow * dt));
    const pv = this.pivot;

    // collision : trois rayons parallèles pivot -> caméra (au centre, puis ±rayOffset), médiane
    let lim = this.len;
    if (w.rayHit) {
      const hits = [0, C.rayOffset, -C.rayOffset].map((off) => w.rayHit(pv.x + cy * off, pv.y, pv.z - sy * off, -d.x, -d.y, -d.z, this.len));
      hits.sort((a, b) => a - b);
      lim = hits[1] >= this.len ? this.len : Math.min(this.len, Math.max(C.minArm, hits[1] - C.margin));
    }
    if (lim < this.cl) this.cl = lim; else this.cl = Math.min(lim, this.cl + C.retreat * dt);
    const dist = Math.min(arm, this.cl);
    this.dist = dist;

    // position : le long de la visée, sous le plafond et au-dessus du sol
    const x = pv.x - d.x * dist, z = pv.z - d.z * dist;
    let y = pv.y - d.y * dist;
    if (w.floorAt) { w.floorAt(x, z, pv.y, this.fl); y = Math.max(y, this.fl.y + C.floorMargin); }
    const ceil = w.ceilingAt ? w.ceilingAt(x, z) : Infinity;
    if (ceil < Infinity) y = Math.min(y, ceil - C.ceilingMargin);
    const cam = p.camera;
    cam.position.set(x + (shake ? (Math.random() - 0.5) * shake * 0.25 : 0), y + (shake ? (Math.random() - 0.5) * shake * 0.25 : 0), z + (shake ? (Math.random() - 0.5) * shake * 0.25 : 0));
    cam.rotation.set(pitch, yaw, 0);

    this.syncAvatar(dt, veh);
    return true;
  }

  // Le personnage du joueur (Avatar) en vue 3e personne : sur le véhicule ou à pied
  syncAvatar(dt, veh) {
    const p = this.p;
    if (this.k <= 0) {
      if (this.mounted) { dismountAvatar(this.holder); this.mounted = null; this.holder.userData.seat = -1; }
      this.holder.visible = false;
      this.fireNow = false;
      return;
    }
    const ch = p.game.localCharacter();
    if (!this.avatar || this.avatar.ch.id !== ch.id) {
      if (this.mounted) { dismountAvatar(this.holder); this.mounted = null; }
      if (this.avatar) this.holder.remove(this.avatar.root);
      this.avatar = new Avatar(ch);
      this.holder.add(this.avatar.root);
      this.holder.userData.seat = -1;
    }

    const w = p.curW;
    if (veh) {
      if (this.mounted !== veh.v || this.holder.userData.seat !== veh.seat) {
        mountAvatar(this.holder, veh.v, veh.seat, this.avatar);
        this.mounted = veh.v; this.holder.userData.seat = veh.seat;
      }
      this.holder.visible = this.dist > CONFIG.vehicles.cam.avatarMin;
      if (!this.holder.visible) { this.fireNow = false; return; }
      seatedUpdate(this.holder, veh.v, veh.seat, this.avatar, {
        dt, aimYaw: p.yaw, pitch: p.pitch, weapon: w.id, pap: w.pap | 0, atts: w.atts,
        reloading: w.reloading, aiming: p.aiming, fire: this.fireNow, nvg: !!p.nvgOn,
      });
      this.fireNow = false;
      return;
    }

    // À pied
    if (this.mounted) { dismountAvatar(this.holder); this.mounted = null; this.holder.userData.seat = -1; }
    if (this.holder.parent !== p.scene) p.scene.add(this.holder);
    this.holder.visible = this.dist > CONFIG.player.tpCam.avatarMin;
    if (!this.holder.visible) { this.fireNow = false; return; }

    const isDown = !!(p.downed || p.dead);
    this.downTilt += ((isDown ? -Math.PI / 2 : 0) - this.downTilt) * Math.min(1, dt * 12);
    const vaultLift = p.vault ? 0.55 * Math.sin(Math.PI * Math.min(1, p.vault.t / p.vault.dur)) : 0;
    this.holder.position.set(p.pos.x, p.pos.y + (isDown ? 0.25 : 0) + vaultLift, p.pos.z);
    this.holder.rotation.set(this.downTilt, p.yaw, 0);

    const speed = p.dead ? 0 : Math.hypot(p.vel.x, p.vel.z);
    const fwd = -(p.vel.x * Math.sin(p.yaw) + p.vel.z * Math.cos(p.yaw));
    this.avatar.setWeapon(w.id, w.pap | 0, w.atts);
    this.avatar.update({
      dt, speed, fwd, pitch: p.pitch, reloading: !!w.reloading,
      aiming: !!p.aiming && !isDown && !p.locked,
      crouching: !!p.crouching && !isDown,
      downed: isDown, fire: this.fireNow, nvg: !!p.nvgOn,
    });
    this.fireNow = false;
  }

  // Bouche de l'arme du personnage (monde), ou null si le personnage n'est pas visible
  muzzleWorld(out) {
    if (!this.avatar || !this.holder.visible) return null;
    const a = this.avatar;
    a.weapon.updateWorldMatrix(true, false);
    return a.weapon.localToWorld(out.set(0, 0.015, a.muzzleZ));
  }

  // Point d'où part une grenade en vue externe : l'œil du joueur ou du pilote
  eyeOrigin(veh, foot, out) {
    if (veh) return veh.v.eyeWorld(veh.seat, out);
    return out.set(foot.x, foot.y, foot.z);
  }

  // Recentrage de la vue du conducteur derrière sa moto, et tangage borné en vue externe
  steer(dt, veh, sinceMouse) {
    const C = CONFIG.vehicles.cam, p = this.p;
    if (this.k < 0.5) return;
    p.pitch = clamp(p.pitch, C.pitchMin, C.pitchMax);
    if (veh.v.isDriver(veh.seat) && sinceMouse > C.recenterAfter) {
      const dy = angDiff(veh.v.seatYaw(veh.seat) + (veh.v.model.seats[veh.seat].ry || 0), p.yaw);
      p.yaw += Math.sign(dy) * Math.min(Math.abs(dy), C.recenterRate * dt);
      const dp = C.recenterPitch - p.pitch;
      p.pitch += Math.sign(dp) * Math.min(Math.abs(dp), C.recenterRate * 0.4 * dt);
    }
  }
}
