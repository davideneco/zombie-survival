import { CONFIG } from './config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wheelMean = (wheels, key) => {
  if (!wheels.length) return 1;
  let sum = 0;
  for (let i = 0; i < wheels.length; i++) sum += wheels[i][key];
  return sum / wheels.length;
};
const num = (v) => Number.isFinite(v) ? Math.round(v * 10000) / 10000 : 0;
const LABELS = ['FL', 'FR', 'RL', 'RR'];

// Bounded extensions to the existing arcade vehicle model. Per-wheel detail is local to the
// driver; aggregate maintenance wear is replicated for service pricing and late joiners.
export class VehiclePhysics {
  constructor(vehicle) {
    this.v = vehicle;
    this.reset();
  }

  reset() {
    const D = this.v.def, P = CONFIG.vehicles.physics;
    this.config = {
      tire: { ...P.tire, ...D.physics?.tire },
      suspension: { ...P.suspension, ...D.physics?.suspension },
      aero: { ...P.aero, ...D.physics?.aero },
      transmission: { ...P.transmission, ...D.physics?.transmission },
      engine: { ...P.engine, ...D.physics?.engine },
    };
    this.wheels = Array.from({ length: D.isCar ? 4 : 2 }, () => ({
      travel: 0, velocity: 0, load: 0.25, slip: 0, wear: 0, temp: 0.32, grip: 1, contact: 1,
    }));
    this.aero = { drag: 0, downforce: 0, lift: 0, airSpeed: 0 };
    this.transmission = { clutch: 1, efficiency: 1, differential: 0, wheelSpin: 0 };
    this.engine = { load: 0, temperature: 0.32, power: 1, torque: 0, limiter: 0, rpm: 0, running: false };
    this.components = { engine: 0, gearbox: 0, suspension: 0, brakes: 0, steering: 0 };
    this.tireGrip = 1;
    this.tireSlip = 0;
    this.tireWear = 0;
    this.tireTemp = 0.32;
    this.suspensionGrip = 1;
    // Aggregate maintenance state received from the driver; per-wheel detail stays local.
    this.netWear = 0;
    this.lastModifiers = { grip: 1, power: 1, brake: 1, steering: 1, shiftPower: 1, drag: 0, fuel: 1, speedCap: 1, traction: 1 };
  }

  // Maintenance is based on the worst worn system, not on HP alone.
  serviceFraction() {
    let component = 0;
    for (const key in this.components) component = Math.max(component, this.components[key]);
    return Math.max(wheelMean(this.wheels, 'wear'), component, this.netWear || 0);
  }

  // Map an impact into component wear without replacing the existing HP/dent system.
  addImpactDamage(lf, lr, severity) {
    const s = clamp(severity, 0, 1), c = this.components;
    if (lf > 0.35) {
      c.engine = clamp(c.engine + s * 0.32, 0, 1);
      c.steering = clamp(c.steering + s * 0.24, 0, 1);
      c.suspension = clamp(c.suspension + s * 0.18, 0, 1);
    } else if (lf < -0.35) {
      c.gearbox = clamp(c.gearbox + s * 0.28, 0, 1);
      c.suspension = clamp(c.suspension + s * 0.22, 0, 1);
    } else {
      c.suspension = clamp(c.suspension + s * 0.26, 0, 1);
      c.brakes = clamp(c.brakes + s * 0.18, 0, 1);
      c.steering = clamp(c.steering + s * 0.12, 0, 1);
    }
  }

  computeAero(sp) {
    const D = this.v.def, C = this.config.aero, speed = Math.abs(sp);
    const ratio = clamp(speed / D.maxSpeed, 0, 1.5);
    const damageDrag = 1 + (1 - this.v.hpFrac) * C.damageDrag + Math.min(0.2, (this.v.dentCount || 0) * 0.005);
    const quadratic = (D.isCar ? C.quadratic : 0) * sp * speed * damageDrag;
    const linear = D.drag * speed + (D.isCar ? 0.42 : 0.60);
    this.aero.airSpeed = speed;
    this.aero.drag = linear + quadratic;
    const downforce = D.isSuv ? 0.10 : D.isCar ? C.downforce : D.tank > 0 ? 0.04 : 0;
    const lift = D.isSuv ? 0.015 : D.isCar ? C.lift : D.tank > 0 ? 0.01 : 0;
    this.aero.downforce = ratio * ratio * downforce;
    this.aero.lift = ratio * ratio * lift;
    return this.aero;
  }

  // Shared modifiers used by the existing speed, steering, brake and grip paths.
  modifiers(dt, input) {
    const v = this.v, D = v.def, C = this.config, speed = Math.abs(v.speed);
    const aero = this.computeAero(v.speed);
    const aeroGrip = clamp(1 + aero.downforce - aero.lift, 0.75, 1.35);
    const grip = clamp(this.tireGrip * this.suspensionGrip * aeroGrip * (1 - this.components.suspension * 0.30), 0.30, 1.35);
    const idle = D.idleRpm || 900, redline = D.redlineRpm || 7500;
    const rpmNorm = clamp((v.rpmVal - idle) / Math.max(1, redline - idle), 0, 1.2);
    const rpmFactor = v.hasTank ? 1 - C.engine.rpmTorque * Math.abs(rpmNorm - 0.55) * 0.35 : 1;
    const T = this.transmission;
    const clutchTarget = v.shiftT > 0 ? 0.12 : speed < 2 && input.fwdKey ? 0.78 : 1;
    T.clutch += (clutchTarget - T.clutch) * Math.min(1, dt * C.transmission.clutchRate);
    const efficiencyTarget = C.transmission.efficiency * (1 - this.components.gearbox * 0.35);
    T.efficiency += (efficiencyTarget - T.efficiency) * Math.min(1, dt * 3);
    const shiftPower = v.shiftT > 0 ? clamp(0.35 + 0.65 * T.clutch, 0.35, 1) : 1;
    // Human-powered vehicles have no engine: never let the stopped-engine state cut their power.
    const enginePower = v.hasTank ? this.engine.power : 1;
    const engineDamage = v.hasTank ? this.components.engine : 0;
    const power = clamp(enginePower * (0.75 + 0.25 * T.efficiency) * rpmFactor * (1 - engineDamage * 0.25), 0.20, 1.15);
    const frontGrip = this.wheels[0]?.grip ?? this.tireGrip;
    const steering = clamp((0.75 + 0.25 * frontGrip) * (1 - this.components.steering * 0.45), 0.30, 1.10);
    const brake = clamp((0.70 + 0.30 * this.tireGrip) * (1 - this.components.brakes * 0.40), 0.30, 1.10);
    const fuel = v.hasTank ? 1 + this.engine.load * 0.15 + Math.max(0, this.engine.temperature - 0.70) * 0.5 : 1;
    // An empty or switched-off engine must coast, not instantly clamp the car to a lower speed.
    const speedCap = !v.hasTank || !this.engine.running ? 1 : clamp(0.72 + 0.28 * enginePower - engineDamage * 0.12, 0.55, 1);
    const traction = clamp(1 + (1 - this.tireGrip) * 0.65 + T.wheelSpin * 0.15 + T.differential * C.transmission.differential * 0.20, 0.80, 1.50);
    this.lastModifiers = { grip, power, brake, steering, shiftPower, drag: aero.drag, fuel, speedCap, traction };
    return this.lastModifiers;
  }

  update(dt, ctx = {}) {
    const v = this.v, sp = ctx.sp ?? v.speed, speed = Math.abs(sp);
    const accelLon = dt > 1e-4 ? clamp((sp - (ctx.prevSp ?? sp)) / dt, -35, 25) : 0;
    const accelLat = (ctx.yawRate || 0) * sp + (v.vLat || 0) * 1.8;
    this.updateSuspension(dt, accelLon, accelLat, ctx.kerb || 0, speed);
    this.updateTires(dt, ctx, speed);
    this.computeAero(sp);
    this.updateTransmission(dt, ctx, speed);
    this.updateEngine(dt, speed);
  }

  updateSuspension(dt, accelLon, accelLat, kerb, speed) {
    const v = this.v, D = v.def;
    if (!D.isCar) { this.suspensionGrip = 1; return; }
    const C = this.config.suspension, maxTravel = C.travel * (D.isSuv ? 1.25 : 1);
    const ratio = clamp(speed / D.maxSpeed, 0, 1.5);
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i], front = i < 2, left = i % 2 === 0;
      const longTransfer = clamp(accelLon * C.loadTransfer / Math.max(1, D.wheelbase) * 0.08, -0.22, 0.22);
      const latTransfer = clamp(accelLat * C.loadTransfer / 1.6 * 0.06, -0.22, 0.22);
      const targetLoad = clamp(0.25 + (front ? -longTransfer : longTransfer) + (left ? -latTransfer : latTransfer), 0.05, 0.65);
      w.load += (targetLoad - w.load) * Math.min(1, dt * 7);
      const phase = i * 1.73;
      const road = kerb > 0 ? Math.sin(v.wheelRot * C.kerbWave + phase) * kerb : Math.sin(v.wheelRot * C.roadWave + phase) * 0.12 * ratio;
      const targetTravel = clamp(road * (D.isSuv ? 0.065 : 0.035) - (w.load - 0.25) * 0.12, -maxTravel, maxTravel);
      const spring = C.spring * (D.isSuv ? 0.75 : 1) * (1 - this.components.suspension * 0.45);
      w.velocity += ((targetTravel - w.travel) * spring - w.velocity * C.damper) * dt;
      w.travel += w.velocity * dt;
      if (Math.abs(w.travel) > maxTravel) { // bump stop: absorb the hit instead of clipping silently
        w.travel = clamp(w.travel, -maxTravel, maxTravel);
        w.velocity *= -0.18;
      }
      w.contact = clamp(1 - Math.abs(w.travel) / Math.max(0.001, maxTravel) * 0.45 - Math.max(0, 0.12 - w.load) * 1.2, 0.35, 1);
    }
    this.suspensionGrip = clamp(wheelMean(this.wheels, 'contact') * (1 - this.components.suspension * C.gripLoss), 0.30, 1);
  }

  updateTires(dt, ctx, speed) {
    const v = this.v, D = v.def, C = this.config.tire;
    const ratio = clamp(speed / D.maxSpeed, 0, 1.5), kerb = ctx.kerb || 0;
    const baseSlip = clamp((Math.abs(v.vLat || 0) - 0.35) / 4 + (ctx.hb ? 0.55 : 0) + (v.throttle > 0 && speed < 6 ? 0.30 : 0) + ((v.brakePress || 0) > 0.75 && speed > 10 ? 0.20 : 0) + kerb * 0.20, 0, 1.5);
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i], axle = D.isCar ? (i < 2 ? 0.85 : 1.15) : (i === 0 ? 0.90 : 1.10);
      const targetSlip = baseSlip * axle * (0.75 + w.load * 0.5);
      w.slip += (targetSlip - w.slip) * Math.min(1, dt * 5);
      const targetTemp = clamp(0.32 + w.slip * 0.55 + ratio * 0.12, 0, 1);
      w.temp += (targetTemp - w.temp) * Math.min(1, dt * (targetTemp > w.temp ? C.heat : C.cool));
      const wearRate = C.baseWear * ratio + C.slipWear * w.slip * w.slip + C.brakeWear * (v.brakePress || 0) * ratio + C.kerbWear * kerb * ratio;
      w.wear = clamp(w.wear + wearRate * dt * (0.75 + w.temp * 0.5), 0, 1);
      const tempGrip = 1 - Math.max(0, w.temp - 0.72) * C.tempLoss - Math.max(0, 0.42 - w.temp) * 0.08;
      w.grip = clamp((1 - w.wear * C.gripLoss) * tempGrip, 0.25, 1);
    }
    this.tireGrip = clamp(wheelMean(this.wheels, 'grip'), 0.25, 1);
    this.tireSlip = wheelMean(this.wheels, 'slip');
    this.tireWear = wheelMean(this.wheels, 'wear');
    this.tireTemp = wheelMean(this.wheels, 'temp');
  }

  updateTransmission(dt, ctx, speed) {
    const v = this.v, T = this.transmission, C = this.config.transmission;
    const targetDifferential = clamp((Math.abs(ctx.yawRate || 0) * speed + Math.abs(v.vLat || 0)) * C.differential * 0.45 + (ctx.hb ? C.differential * 2.5 : 0), 0, 1);
    T.differential += (targetDifferential - T.differential) * Math.min(1, dt * 5);
    T.wheelSpin = clamp((v.throttle > 0 && speed < 6 ? 0.65 : 0) + this.tireSlip * 0.35 + (1 - this.tireGrip) * 0.25, 0, 1);
    const targetEfficiency = C.efficiency * (1 - this.components.gearbox * 0.35);
    T.efficiency += (targetEfficiency - T.efficiency) * Math.min(1, dt * 3);
  }

  updateEngine(dt, speed) {
    const v = this.v, D = v.def, E = this.engine, C = this.config.engine;
    const running = !!(v.hasTank && v.seats[0] != null && v.state === 'ok' && v.fuel > 0);
    const ratio = clamp(speed / D.maxSpeed, 0, 1.5);
    const targetLoad = running ? clamp(Math.abs(v.throttle || 0) * 0.70 + ratio * 0.30, 0, 1) : 0;
    E.load += (targetLoad - E.load) * Math.min(1, dt * 5);
    const targetTemp = running ? clamp(0.32 + E.load * 0.48 + (1 - v.hpFrac) * 0.22 - ratio * 0.06, 0.20, 1) : 0.25;
    E.temperature += (targetTemp - E.temperature) * Math.min(1, dt * (targetTemp > E.temperature ? C.heat : C.cooling));
    E.running = running;
    E.power = running ? clamp((1 - Math.max(0, E.temperature - 0.72) * C.powerLoss) * (1 - this.components.engine * 0.40) * (0.70 + 0.30 * v.hpFrac), 0.20, 1) : 0;
    const rpmNorm = clamp((v.rpmVal - (D.idleRpm || 900)) / Math.max(1, (D.redlineRpm || 7500) - (D.idleRpm || 900)), 0, 1.2);
    E.torque = running ? (v.throttle || 0) * E.power * (0.75 + 0.25 * Math.sin(Math.PI * clamp(rpmNorm, 0, 1))) : 0;
    E.limiter = running && v.rpmVal >= (D.redlineRpm || 7500) ? 1 : 0;
    E.rpm = v.rpmVal || 0;
  }

  // Root-mounted wheels stay on the ground while the body moves; front pivots include calipers.
  applyToModel(model) {
    if (!this.v.def.isCar || !model?.wheels) return;
    for (let i = 0; i < this.wheels.length; i++) {
      const object = i === 0 ? model.steerLeft : i === 1 ? model.steerRight : model.wheels[i];
      if (!object) continue;
      if (object.userData.physicsBaseY === undefined) object.userData.physicsBaseY = object.position.y;
      object.position.y = object.userData.physicsBaseY + this.wheels[i].travel;
    }
  }

  // Fresh JSON-safe data for the explicit circuit debug API; never called in the render loop.
  snapshot() {
    const v = this.v;
    return {
      tires: this.wheels.map((w, i) => ({ label: this.v.def.isCar ? LABELS[i] : i === 0 ? 'F' : 'R', wear: num(w.wear), temperature: num(w.temp), grip: num(w.grip), slip: num(w.slip), load: num(w.load), travel: num(w.travel), contact: num(w.contact) })),
      suspension: { pitch: num(v.pitch), pitchVelocity: num(v.pitchVel), roll: num(v.lean), rollVelocity: num(v.rollVel), heave: num(v.suspY), heaveVelocity: num(v.suspVel), grip: num(this.suspensionGrip) },
      damage: { hp: num(v.hp), hpMax: num(v.maxHp), zones: { ...(v.zoneDmg || {}) }, dentCount: v.dentCount || 0, components: { ...this.components }, damagePull: num(v.damagePull?.(v.speed) || 0) },
      aero: { drag: num(this.aero.drag), downforce: num(this.aero.downforce), lift: num(this.aero.lift), airSpeed: num(this.aero.airSpeed) },
      transmission: { clutch: num(this.transmission.clutch), efficiency: num(this.transmission.efficiency), differential: num(this.transmission.differential), wheelSpin: num(this.transmission.wheelSpin), gear: v.gear, label: v.gearLabel, manual: !!v.game.settings?.manualGearbox, drivetrain: v.def.drivetrain || null },
      engine: { running: !!this.engine.running, load: num(this.engine.load), temperature: num(this.engine.temperature), power: num(this.engine.power), torque: num(this.engine.torque), limiter: num(this.engine.limiter), rpm: num(v.rpmVal), fuel: num(v.fuel) },
      handling: { ...this.lastModifiers },
    };
  }
}
