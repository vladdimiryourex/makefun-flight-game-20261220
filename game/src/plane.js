// plane.js — Lumen-7 flight model: throttle, turn, climb, fuel, hull, landing judgement.

import { WORLD, clamp, wrapAngle } from './config.js';
import { terrainHeightAt } from './world.js';

export function freshPlane(tuning) {
  return {
    x: 0, z: -2600, alt: 900,
    heading: 0, pitch: 0, bank: 0,
    speedKt: 105, throttle: 0.62, verticalFpm: 0,
    fuel: tuning.fuelCap, hull: 100,
    gearDown: false, onGround: false,
    thermalLift: 0, stormShake: 0, wobble: 0,
  };
}

export function stepPlane(plane, input, tuning, world, dt) {
  const turnAuthority = tuning.turnRate * clamp(plane.speedKt / 110, 0.35, 1.25);
  plane.bank += ((input.bank * 0.95) - plane.bank) * Math.min(1, dt * 5);
  plane.pitch += ((input.pitch * 0.42) - plane.pitch) * Math.min(1, dt * 4);
  plane.heading = wrapAngle(plane.heading + plane.bank * 0.85 * turnAuthority * dt);

  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const targetKt = plane.throttle * tuning.maxKt - Math.sin(plane.pitch) * 26 - Math.abs(plane.bank) * 8;
  plane.speedKt += (targetKt - plane.speedKt) * Math.min(1, dt * 0.7);
  plane.speedKt = clamp(plane.speedKt, 0, tuning.maxKt + 30);

  let climbFpm = Math.sin(plane.pitch) * plane.speedKt * 14;
  if (plane.speedKt < tuning.stallKt) climbFpm -= (tuning.stallKt - plane.speedKt) * 22;
  plane.thermalLift = thermalLiftAt(plane, world);
  climbFpm += plane.thermalLift;
  plane.verticalFpm = climbFpm;
  plane.alt += (climbFpm / 60) * dt;

  const unitsPerSec = plane.speedKt * 1.9;
  plane.x += Math.sin(plane.heading) * unitsPerSec * dt;
  plane.z += Math.cos(plane.heading) * unitsPerSec * dt;

  plane.fuel = Math.max(0, plane.fuel - (0.1 + plane.throttle * 0.4) * tuning.fuelBurn * dt);
  if (plane.fuel <= 0) plane.throttle = 0;

  plane.stormShake = stormShakeAt(plane, world);
  if (plane.stormShake > 0) {
    plane.hull = Math.max(0, plane.hull - plane.stormShake * 2.4 * tuning.damageTaken * dt);
    plane.wobble = Math.min(1, plane.wobble + dt * 2);
  } else {
    plane.wobble = Math.max(0, plane.wobble - dt * 1.5);
  }

  plane.alt = clamp(plane.alt, -50, WORLD.ceilingFt);
  return judgeGroundContact(plane, world);
}

function thermalLiftAt(plane, world) {
  let lift = 0;
  for (const thermal of world.thermals) {
    const d = Math.hypot(plane.x - thermal.x, plane.z - thermal.z);
    if (d < thermal.radius) lift = Math.max(lift, thermal.lift * (1 - d / thermal.radius));
  }
  return lift;
}

function stormShakeAt(plane, world) {
  let shake = 0;
  for (const cell of world.stormCells) {
    const d = Math.hypot(plane.x - cell.x, plane.z - cell.z);
    if (d < cell.radius) shake = Math.max(shake, 1 - d / cell.radius);
  }
  return shake;
}

export function judgeGroundContact(plane, world) {
  const ground = terrainHeightAt(world, plane.x, plane.z);
  if (plane.alt > ground + 6) return 'airborne';
  let nearest = null;
  let nearestDist = Infinity;
  for (const field of world.airfields) {
    const d = Math.hypot(plane.x - field.x, plane.z - field.z);
    if (d < nearestDist) { nearestDist = d; nearest = field; }
  }
  const onRunway = nearest && nearestDist < nearest.length * 0.62;
  const gentle = plane.speedKt <= WORLD.landingMaxKt && plane.verticalFpm >= -WORLD.landingMaxSink;
  if (onRunway && plane.gearDown && gentle) {
    plane.alt = ground;
    return 'landed';
  }
  if (onRunway && plane.gearDown && plane.speedKt <= 130) {
    plane.hull = Math.max(0, plane.hull - 34);
    plane.alt = ground;
    return plane.hull > 0 ? 'hardLanding' : 'crashed';
  }
  return 'crashed';
}

export function ringThreaded(plane, ring) {
  const d = Math.hypot(plane.x - ring.x, plane.z - ring.z);
  return d < WORLD.ringRadius && Math.abs(plane.alt - ring.alt) < WORLD.ringAltBand;
}

export function distanceTo(plane, target) {
  return Math.hypot(plane.x - target.x, plane.z - target.z);
}

export function bearingTo(plane, target) {
  return wrapAngle(Math.atan2(target.x - plane.x, target.z - plane.z) - plane.heading);
}
