// Arcade flight model: throttle, pitch, bank, lift, stall, terrain, rings,
// fuel and damage. One clear job: move the aircraft and decide what happened.

import { PLANE, RUNWAY, RINGS, SCORE, riverX } from './config.js';
import { terrainHeight, overRiver, onRunway } from './terrain.js';
import { clamp, lerp } from './prng.js';

export const FLIGHT = {
  TITLE: 'title',
  FLYING: 'flying',
  CRASHED: 'crashed',
  LANDED: 'landed',
  COMPLETE: 'complete',
};

/** Fresh flight state, parked at the threshold of Ember Strip. */
export function freshState(missionId) {
  const startX = RUNWAY.x - RUNWAY.length / 2 + 18;
  const startZ = RUNWAY.z;
  const rings = RINGS.centres.map((c) => {
    const x = riverX(c.z) + c.dx;
    // Rings ride high over the canyon, just above the walls, so the approach
    // never has to dive through rock to reach one.
    return { x, y: terrainHeight(x, c.z) + 100, z: c.z, passed: false };
  });
  return {
    mission: missionId,
    mode: FLIGHT.TITLE,
    x: startX,
    y: RUNWAY.height + PLANE.gearHeight,
    z: startZ,
    yaw: 0, // east, down the strip
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: 100,
    integrity: 100,
    gearDown: true,
    score: 0,
    ringsPassed: 0,
    rings,
    nextRing: 0,
    time: 0,
    message: '',
    messageAt: -99,
    verticalSpeed: 0,
    landedSoft: false,
    crashReason: '',
    bestTime: null,
    airborne: false,
    climbedOut: false,
    onFinal: false,
  };
}

/** Unit forward vector from yaw/pitch (yaw 0 = +x east, pitch up positive). */
export function forwardOf(state) {
  const cy = Math.cos(state.yaw);
  const sy = Math.sin(state.yaw);
  const cp = Math.cos(state.pitch);
  const sp = Math.sin(state.pitch);
  return { x: cp * cy, y: sp, z: -cp * sy };
}

function say(state, text) {
  state.message = text;
  state.messageAt = state.time;
}

/**
 * One fixed step of the flight model.
 * `stick` is { pitch: -1..1, roll: -1..1, throttle: -1..1 } from input.
 * Returns an event string ('ring', 'crash', 'landed', 'complete', 'fuelout') or ''.
 */
export function stepFlight(state, stick, dt) {
  if (state.mode !== FLIGHT.FLYING) return '';
  state.time += dt;

  // --- Throttle and speed ---
  state.throttle = clamp(state.throttle + stick.throttle * dt * 0.6, 0, 1);
  const stalled = state.speed < PLANE.stallSpeed;
  const targetSpeed = state.fuel > 0 ? state.throttle * PLANE.maxSpeed : 0;
  state.speed += clamp(targetSpeed - state.speed, -PLANE.accel * dt * 1.4, PLANE.accel * dt);

  // --- Attitude ---
  const authority = clamp(state.speed / PLANE.stallSpeed, 0.25, 1);
  state.pitch += stick.pitch * PLANE.pitchRate * authority * dt;
  state.roll += stick.roll * PLANE.rollRate * authority * dt;
  // Gentle auto-level when the stick is centred.
  if (Math.abs(stick.roll) < 0.05) state.roll = lerp(state.roll, 0, dt * 0.5);
  state.pitch = clamp(state.pitch, -0.6, 0.7);
  state.roll = clamp(state.roll, -1.1, 1.1);
  if (stalled && state.airborne && state.throttle < 0.9) {
    // The nose drops in a stall — but not while the pilot is powering out
    // of it, so rotation at takeoff never reads as a stall.
    state.pitch -= 0.35 * dt;
    if (state.messageAt < state.time - 2) say(state, 'STALL — NOSE DOWN, ADD POWER');
  }

  // --- Turning: bank turns the nose ---
  const yawRate = -Math.tan(state.roll) * PLANE.turnFactor * clamp(state.speed / 40, 0.2, 1.4);
  state.yaw += yawRate * dt;

  // --- Motion ---
  const fwd = forwardOf(state);
  let vy = fwd.y * state.speed;
  if (stalled) vy -= (PLANE.stallSpeed - state.speed) * 0.45;
  state.verticalSpeed = vy;
  state.x += fwd.x * state.speed * dt;
  state.z += fwd.z * state.speed * dt;
  state.y += vy * dt;
  // Airborne only once the wheels are actually off the ground — rolling
  // down the strip at speed does not count, or every takeoff reads as a
  // landing a second later.
  const groundNow = terrainHeight(state.x, state.z);
  if (state.y - groundNow > PLANE.gearHeight + 0.5) state.airborne = true;

  // --- Fuel ---
  if (state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - (0.12 + 0.88 * state.throttle) * PLANE.fuelBurn * dt);
    if (state.fuel === 0) say(state, 'FUEL EMPTY — GLIDE HER IN');
  }

  // --- Soft world edge: the valley turns you back ---
  const edge = Math.max(Math.abs(state.x), Math.abs(state.z));
  if (edge > 1950) {
    const home = Math.atan2(-state.z, state.x);
    let err = home - state.yaw;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    state.roll = clamp(state.roll + err * dt * 0.8, -1.1, 1.1);
    if (state.messageAt < state.time - 3) say(state, 'EDGE OF THE VALLEY — TURN BACK');
  }

  // --- Rings ---
  if (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    const dx = state.x - ring.x;
    const dy = state.y - ring.y;
    const dz = state.z - ring.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < RINGS.radius * 0.85) {
      ring.passed = true;
      state.ringsPassed += 1;
      state.nextRing += 1;
      state.score += SCORE.ring;
      state.fuel = Math.min(100, state.fuel + 4);
      say(state, `RING ${state.ringsPassed} OF ${RINGS.count} — +${SCORE.ring}`);
      if (state.mission === 'rings' && state.ringsPassed === RINGS.count) {
        state.mode = FLIGHT.COMPLETE;
        state.bestTime = state.time;
        state.score += Math.max(0, Math.round((420 - state.time) * SCORE.timeBonusPerSecond));
        return 'complete';
      }
      return 'ring';
    }
  }

  // --- Ground ---
  const ground = groundNow;
  const clearance = state.y - ground;
  if (clearance <= PLANE.gearHeight) {
    if (!state.airborne) {
      // Still on the ground: taxi and roll along it, no drama.
      state.y = ground + PLANE.gearHeight;
      return '';
    }
    if (onRunway(state.x, state.z) && state.gearDown) {
      const sink = -state.verticalSpeed;
      const aligned = Math.abs(state.roll) < 0.3 && Math.abs(state.pitch) < 0.25;
      if (state.speed < 42 && sink < 5 && aligned) {
        // Touchdown.
        state.y = ground + PLANE.gearHeight;
        state.mode = FLIGHT.LANDED;
        state.landedSoft = sink < 2.5;
        state.score += SCORE.landing + (state.landedSoft ? SCORE.softLandingBonus : 0);
        state.fuel = 100;
        return 'landed';
      }
      if (state.speed < 55 && sink < 7) {
        // A hard bounce: damage, but she stays in the air.
        state.integrity -= 34;
        state.y = ground + PLANE.gearHeight + 3;
        state.verticalSpeed = 4;
        state.pitch = 0.12;
        say(state, 'HARD TOUCHDOWN — AIRFRAME DAMAGED');
        if (state.integrity <= 0) return crash(state, 'airframe gave out');
        return 'bounce';
      }
    }
    if (overRiver(state.x, state.z)) return crash(state, 'ditched in the river');
    return crash(state, 'flew into the mountainside');
  }
  // Low scrape over rough ground — never over the flattened strip apron,
  // where a low final is exactly what a landing looks like.
  if (clearance < 7 && state.speed > 30 && !onRunway(state.x, state.z) && ground > RUNWAY.height + 5) {
    state.integrity -= 20 * dt * 4;
    if (state.integrity <= 0) return crash(state, 'clipped a ridge');
  }
  return '';
}

function crash(state, reason) {
  state.mode = FLIGHT.CRASHED;
  state.crashReason = reason;
  state.integrity = 0;
  return 'crash';
}

/** Heading in degrees, 0 = north, 90 = east. */
export function headingDeg(state) {
  const deg = 90 - (state.yaw * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}
