// Ember Ridge Run — shared constants: world layout, aircraft limits, missions.
// One clear job: every number the rest of the game agrees on lives here.

export const WORLD = {
  /** Half-size of the square terrain, in metres. */
  halfSize: 2000,
  /** Terrain mesh segments per side. */
  segments: 180,
  /** Water level of the canyon river. */
  waterY: 16,
  /** Seed for the terrain noise, so every run builds the same valley. */
  seed: 20261126,
};

/** The canyon river's centre line, x as a function of z. */
export function riverX(z) {
  return 350 * Math.sin(z * 0.0009) + 120 * Math.sin(z * 0.0021 + 1.7);
}

/** Ember Strip — the mountain runway. Heading 090, along +x. */
export const RUNWAY = {
  x: 1150,
  z: -1050,
  /** Flattened terrain height under the strip. */
  height: 95,
  length: 320,
  width: 26,
  /** Heading down the strip, radians (east). */
  heading: 0,
};

export const PLANE = {
  maxSpeed: 96, // m/s, about 186 kt
  cruiseSpeed: 58,
  stallSpeed: 22,
  accel: 14, // m/s^2 toward the throttle's target speed
  pitchRate: 0.55, // rad/s at full stick
  rollRate: 1.7, // rad/s at full stick
  turnFactor: 0.6, // how much bank turns the nose
  /** Fuel burn, percent per second at full throttle. */
  fuelBurn: 0.45,
  /** Ground clearance of the wheels, metres. */
  gearHeight: 2.2,
};

export const RINGS = {
  count: 8,
  radius: 18,
  tube: 2.4,
  /** Ring centres follow the canyon; y is set from the terrain at build time. */
  centres: [
    { z: -1400, dx: -40 },
    { z: -1000, dx: 55 },
    { z: -600, dx: -60 },
    { z: -200, dx: 45 },
    { z: 200, dx: -55 },
    { z: 600, dx: 60 },
    { z: 1000, dx: -45 },
    { z: 1400, dx: 50 },
  ],
};

export const MISSIONS = {
  rings: { id: 'rings', name: 'RING RUN', blurb: 'Thread all 8 canyon rings, then bring her home.' },
  landing: { id: 'landing', name: 'BUSH LANDING', blurb: 'Take off from Ember Strip, circle the valley, land her soft.' },
  free: { id: 'free', name: 'FREE FLIGHT', blurb: 'Golden hour, a full tank, nowhere to be.' },
};

export const SCORE = {
  ring: 500,
  landing: 1000,
  softLandingBonus: 500,
  timeBonusPerSecond: 10,
};
