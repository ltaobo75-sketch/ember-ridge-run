// Screenshot staging: play the real game forward from a fresh world for a
// fixed number of steps under the autopilot, so each ?shot= frame is what a
// short game really looks like — and the same seed always gives the same frame.

import { FLIGHT, freshState, stepFlight } from './physics.js';
import { autopilot, missionTarget, AUTOPILOT_SPEED } from './autopilot.js';
import { MISSIONS, RUNWAY } from './config.js';

const STEP = 1 / 60;

/** Run the flight model forward for `seconds` under the autopilot. */
function flyFor(state, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const stick = autopilot(state, missionTarget(state), AUTOPILOT_SPEED);
    const event = stepFlight(state, stick, STEP);
    if (event === 'crash' || event === 'landed' || event === 'complete') break;
  }
  return state;
}

/**
 * Stage a named scene and return { state, screen, camera } for the renderer.
 * - cover: parked on Ember Strip at golden hour, title screen up.
 * - play: mid-flight through the canyon rings, HUD lit.
 * - land: on final approach, gear down, the strip ahead.
 * - vista: high over the valley, banking toward the sun.
 */
export function stageShot(name) {
  if (name === 'play') {
    const state = freshState('rings');
    state.mode = FLIGHT.FLYING;
    state.throttle = 0.8;
    state.gearDown = true;
    flyFor(state, 56);
    return { state, screen: FLIGHT.FLYING, camera: 'chase' };
  }
  if (name === 'land') {
    const state = freshState('landing');
    state.mode = FLIGHT.FLYING;
    state.throttle = 0.8;
    state.gearDown = true;
    flyFor(state, 88);
    state.gearDown = true;
    return { state, screen: FLIGHT.FLYING, camera: 'chase-low' };
  }
  if (name === 'vista') {
    const state = freshState('free');
    state.mode = FLIGHT.FLYING;
    state.throttle = 0.85;
    state.gearDown = true;
    flyFor(state, 30);
    return { state, screen: FLIGHT.FLYING, camera: 'chase-high' };
  }
  // Default: the cover — title screen over a parked plane at sunset.
  // Park at the east end of the strip, nose into the low sun.
  const state = freshState('rings');
  state.mission = 'rings';
  state.x = RUNWAY.x + RUNWAY.length / 2 - 20;
  state.yaw = Math.PI;
  return { state, screen: FLIGHT.TITLE, camera: 'ramp', mission: MISSIONS.rings };
}
