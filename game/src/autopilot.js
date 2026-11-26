// Autopilot: flies the Kestrel-9 toward a point so screenshots can be staged
// from the real flight model. One clear job: a stick position for a target.

import { PLANE, RUNWAY, riverX } from './config.js';
import { clamp } from './prng.js';

/**
 * Steer toward `target` {x, y, z} at the given cruise speed.
 * Returns a stick { pitch, roll, throttle } like the input module's.
 * Banks are kept gentle (0.55 rad) so the turn reads as a turn, not a spin,
 * and the pitch gain is small so descents stay shallow.
 */
export function autopilot(state, target, cruiseSpeed) {
  if (state.y > RUNWAY.height + 160) state.climbedOut = true;
  const dx = target.x - state.x;
  const dz = target.z - state.z;
  const dist = Math.hypot(dx, dz);
  // Desired heading: yaw 0 is +x east, and yaw grows toward -z (north).
  // Positive yaw error needs a left turn, which is a negative bank. The
  // stick is a rate, not a bank angle: steer the bank toward the wanted
  // bank, or the aircraft rolls straight past it and fishtails.
  const wantYaw = Math.atan2(-dz, dx);
  let err = wantYaw - state.yaw;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  const wantBank = clamp(-err * 1.0, -0.55, 0.55);
  const roll = clamp((wantBank - state.roll) * 2.5, -1, 1);
  // Desired altitude: climb or descend toward the target, gently — except
  // close in, where a steeper drop is needed to meet a ring. On a runway
  // final, ride a ~6° glide slope instead of diving for the threshold:
  // hold altitude until close, then come down the slope.
  let targetY = target.y;
  if (target.y < RUNWAY.height + 10) {
    // Glide slope all the way to the threshold, then aim just below the
    // surface inside 200 m so the aircraft settles into the touchdown
    // instead of floating the length of the strip at 3 m.
    targetY = dist < 200 ? RUNWAY.height - 2 : RUNWAY.height + 3 + dist * 0.06;
  }
  const altErr = targetY - state.y;
  const maxDescent = dist < 600 ? 0.3 : 0.12;
  const wantPitch = clamp(altErr * 0.008, -maxDescent, 0.3);
  const pitch = clamp((wantPitch - state.pitch) * 2.2, -1, 1);
  // Slow for the runway: a target sitting on the strip means final approach.
  // Bang-bang around the cruise speed — a steady +0.2 input would ratchet
  // the throttle to full and leave the plane at max speed.
  let cruise = cruiseSpeed;
  if (target.y < RUNWAY.height + 10) cruise = 36;
  const throttle = state.speed < cruise ? 1 : state.speed > cruise + 6 ? -1 : 0;
  return { pitch, roll, throttle };
}

/** The next waypoint for a mission's autopilot. */
export function missionTarget(state) {
  if (state.mission === 'landing') {
    // Circuit: climb out east until high, then back to a long, low final.
    // The climb-out latches (climbedOut), so the phase never flickers at
    // the boundary the way a bare altitude check did.
    if (!state.climbedOut) {
      return { x: RUNWAY.x + 600, y: RUNWAY.height + 280, z: RUNWAY.z + 120 };
    }
    // The fix sits far west and high, so the 180° turn onto final happens
    // over the valley floor, not over the hills south of the strip.
    const fix = {
      x: RUNWAY.x - RUNWAY.length / 2 - 1600,
      y: RUNWAY.height + 220,
      z: RUNWAY.z,
    };
    const distFix = Math.hypot(state.x - fix.x, state.z - fix.z);
    // Latch the final: without it the target flip-flops between the fix
    // and the threshold and the aircraft circles forever.
    if (distFix < 200) state.onFinal = true;
    if (!state.onFinal) return fix;
    // Aim point 100 m past the threshold, as a real approach does — the
    // flare then puts the wheels on the asphalt, not on the grass short of it.
    return { x: RUNWAY.x - RUNWAY.length / 2 + 100, y: RUNWAY.height + 3, z: RUNWAY.z };
  }
  if (state.nextRing === 0 && !state.climbedOut) {
    // Climb out east first: the hills past the strip stand higher than the
    // canyon rings, so a straight line to ring 1 would fly into them.
    return { x: RUNWAY.x + 500, y: RUNWAY.height + 180, z: RUNWAY.z - 150 };
  }
  if (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    // Stay high until the canyon is underneath, then drop to the ring.
    // The plateau between the strip and the canyon is higher than the rings.
    const overCanyon = Math.abs(state.x - riverX(state.z)) < 400;
    if (!overCanyon && state.y > ring.y + 25) {
      return { x: ring.x, y: ring.y + 45, z: ring.z };
    }
    return { x: ring.x, y: ring.y, z: ring.z };
  }
  return { x: RUNWAY.x, y: RUNWAY.height + 120, z: RUNWAY.z };
}

/** Cruise speed the autopilot holds, m/s. */
export const AUTOPILOT_SPEED = PLANE.cruiseSpeed + 6;
