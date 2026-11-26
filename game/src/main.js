// Ember Ridge Run — bootstrap: the renderer, the scene, the cameras and the
// loop that ties flight, input, sound and instruments together.

import * as THREE from 'three';
import { WORLD, RUNWAY, RINGS, MISSIONS, PLANE, riverX } from './config.js';
import { buildTerrain, buildRiver, buildRunway, buildSky, buildLights, terrainHeight } from './terrain.js';
import { buildPlane } from './plane.js';
import { FLIGHT, freshState, stepFlight, forwardOf } from './physics.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createHud, showTitle, hideTitle, showEnd, hideEnd } from './hud.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
buildLights(scene);
buildSky(scene);
buildTerrain(scene);
buildRiver(scene);
buildRunway(scene);

const { group: planeGroup, prop, gear } = buildPlane();
scene.add(planeGroup);

// The canyon rings: glowing tori, the next one lit with a beacon column.
const ringGroup = new THREE.Group();
ringGroup.name = 'rings';
const ringMeshes = [];
const ringMatNext = new THREE.MeshLambertMaterial({
  color: 0xff9a2a,
  emissive: 0xcc6600,
  transparent: true,
  opacity: 0.95,
});
const ringMatDone = new THREE.MeshLambertMaterial({
  color: 0x3fae5a,
  emissive: 0x1d6a2e,
  transparent: true,
  opacity: 0.9,
});
const ringMatLater = new THREE.MeshLambertMaterial({
  color: 0x8a93a8,
  emissive: 0x2a2f3a,
  transparent: true,
  opacity: 0.75,
});
const beamMat = new THREE.MeshBasicMaterial({
  color: 0xffb36b,
  transparent: true,
  opacity: 0.16,
  depthWrite: false,
  side: THREE.DoubleSide,
});
let beam = null;

function buildRings(state) {
  while (ringGroup.children.length) ringGroup.remove(ringGroup.children[0]);
  ringMeshes.length = 0;
  state.rings.forEach((ring, i) => {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(RINGS.radius, RINGS.tube, 10, 40), ringMatLater);
    mesh.position.set(ring.x, ring.y, ring.z);
    // Face along the river, so a pilot flying the canyon sees the full ring.
    const slope = (riverX(ring.z + 50) - riverX(ring.z - 50)) / 100;
    mesh.rotation.y = Math.atan2(slope, 1);
    mesh.name = `ring-${i + 1}`;
    ringGroup.add(mesh);
    ringMeshes.push(mesh);
  });
  beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 400, 12, 1, true), beamMat);
  beam.name = 'beacon';
  ringGroup.add(beam);
}
scene.add(ringGroup);

function refreshRings(state) {
  ringMeshes.forEach((mesh, i) => {
    if (state.rings[i].passed) mesh.material = ringMatDone;
    else if (i === state.nextRing) mesh.material = ringMatNext;
    else mesh.material = ringMatLater;
  });
  if (beam) {
    if (state.nextRing < state.rings.length && state.mode === FLIGHT.FLYING) {
      const ring = state.rings[state.nextRing];
      beam.visible = true;
      beam.position.set(ring.x, ring.y + 200, ring.z);
    } else {
      beam.visible = false;
    }
  }
}

const input = createInput(canvas);
const audio = createAudio();
const hud = createHud();

let state = freshState('rings');
let cameraMode = 'chase'; // chase | cockpit | chase-low | chase-high | ramp
let cameraPos = new THREE.Vector3();
let cameraLook = new THREE.Vector3();
let shake = 0;
let staged = false;

buildRings(state);

function startMission(missionId) {
  state = freshState(missionId);
  state.mode = FLIGHT.FLYING;
  state.throttle = 0.35;
  buildRings(state);
  hideTitle();
  hideEnd();
  hud.showHint();
  audio.unlock();
}

function backToTitle() {
  state = freshState(state.mission);
  buildRings(state);
  showTitle(MISSIONS[state.mission]);
  hideEnd();
}

function endFlight(kind) {
  if (kind === 'crash') {
    audio.crash();
    shake = 1;
    showEnd('crash', state);
  } else if (kind === 'landed') {
    audio.thud();
    showEnd('landed', state);
  } else if (kind === 'complete') {
    audio.fanfare();
    showEnd('complete', state);
  }
}

function updateCamera(dt) {
  const fwd = forwardOf(state);
  const forward = new THREE.Vector3(fwd.x, fwd.y, fwd.z);
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, up).normalize();
  const trueUp = new THREE.Vector3().crossVectors(right, forward).normalize();
  let wantPos;
  let wantLook;
  if (cameraMode === 'cockpit') {
    wantPos = new THREE.Vector3(state.x, state.y, state.z)
      .addScaledVector(forward, 1.6)
      .addScaledVector(trueUp, 1.15);
    wantLook = new THREE.Vector3(state.x, state.y, state.z).addScaledVector(forward, 60);
  } else if (cameraMode === 'ramp') {
    // Low behind the parked plane, looking down the strip into the sunset.
    // The look point sits above and ahead of the plane, so the aircraft
    // reads in the lower half of the frame, clear of the title panel.
    wantPos = new THREE.Vector3(state.x, state.y, state.z)
      .addScaledVector(forward, -14)
      .addScaledVector(trueUp, 4)
      .addScaledVector(right, 9);
    wantLook = new THREE.Vector3(state.x, state.y, state.z)
      .addScaledVector(forward, 30)
      .addScaledVector(trueUp, 12);
  } else {
    const back = cameraMode === 'chase-low' ? 12 : 15;
    const height = cameraMode === 'chase-high' ? 7.5 : cameraMode === 'chase-low' ? 3.2 : 4.6;
    wantPos = new THREE.Vector3(state.x, state.y, state.z)
      .addScaledVector(forward, -back)
      .addScaledVector(trueUp, height);
    wantLook = new THREE.Vector3(state.x, state.y, state.z).addScaledVector(forward, 26);
  }
  const snap = cameraMode === 'ramp' ? 1 : 1 - Math.pow(0.0001, dt);
  cameraPos.lerp(wantPos, snap);
  cameraLook.lerp(wantLook, 1 - Math.pow(0.001, dt));
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 1.4);
    cameraPos.x += (Math.random() - 0.5) * shake * 1.2;
    cameraPos.y += (Math.random() - 0.5) * shake * 1.2;
  }
  return { pos: cameraPos, look: cameraLook };
}

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 9000);
cameraPos.set(state.x - 15, state.y + 4.6, state.z + 4);
cameraLook.set(state.x + 26, state.y, state.z);

function syncPlaneVisual() {
  planeGroup.position.set(state.x, state.y, state.z);
  // Three.js object: yaw about Y, pitch about Z in local space after yaw…
  // Use an explicit euler order so bank reads as a bank.
  planeGroup.rotation.order = 'YXZ';
  planeGroup.rotation.y = state.yaw + Math.PI / 2;
  planeGroup.rotation.x = -state.pitch;
  planeGroup.rotation.z = -state.roll;
  prop.rotation.z += 0.55 + state.throttle * 0.9;
  gear.visible = state.gearDown;
  // Windsock waves in the wind.
  const sock = scene.getObjectByName('windsock');
  if (sock) sock.rotation.y = Math.sin(performance.now() * 0.001) * 0.2;
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  dt = Math.min(dt, 0.1);

  // One-shot keys.
  if (input.wasPressed('KeyG')) state.gearDown = !state.gearDown;
  if (input.wasPressed('KeyC')) {
    cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
  }
  if (input.wasPressed('KeyM')) audio.toggleMute();
  if (input.wasPressed('KeyR')) {
    if (state.mode !== FLIGHT.TITLE) startMission(state.mission);
  }
  if (input.wasPressed('Digit1', 'Numpad1') && state.mode === FLIGHT.TITLE) startMission('rings');
  if (input.wasPressed('Digit2', 'Numpad2') && state.mode === FLIGHT.TITLE) startMission('landing');
  if (input.wasPressed('Digit3', 'Numpad3') && state.mode === FLIGHT.TITLE) startMission('free');
  if (input.wasPressed('Enter') && state.mode !== FLIGHT.FLYING) {
    if (state.mode === FLIGHT.TITLE) startMission(state.mission);
    else backToTitle();
  }

  // Fixed-step simulation.
  if (state.mode === FLIGHT.FLYING) {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const event = stepFlight(state, input.readStick(), STEP);
      if (event === 'crash') endFlight('crash');
      else if (event === 'landed') endFlight('landed');
      else if (event === 'complete') endFlight('complete');
      else if (event === 'ring') audio.ring();
      else if (event === 'bounce') audio.thud();
      if (state.mode !== FLIGHT.FLYING) break;
    }
  }
  input.endFrame();

  audio.update(state.throttle, state.speed, state.mode === FLIGHT.FLYING);
  syncPlaneVisual();
  refreshRings(state);
  const cam = updateCamera(dt);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
  camera.fov = 62 + clamp(state.speed / PLANE.maxSpeed, 0, 1) * 10;
  camera.updateProjectionMatrix();
  hud.update(state);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Title buttons.
document.querySelectorAll('[data-mission]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    startMission(btn.dataset.mission);
  });
});
document.getElementById('end-restart').addEventListener('click', () => {
  audio.unlock();
  if (state.mode === FLIGHT.LANDED && state.mission !== 'landing') startMission(state.mission);
  else backToTitle();
});
document.getElementById('title-start').addEventListener('click', () => {
  audio.unlock();
  startMission(state.mission);
});

// Screenshot staging: run the real game forward, freeze on the frame.
if (shotName) {
  const stagedShot = stageShot(shotName);
  state = stagedShot.state;
  cameraMode = stagedShot.camera;
  if (stagedShot.mission) state.mission = stagedShot.mission.id;
  buildRings(state);
  placePlaneOnGroundForShot();
  if (stagedShot.screen === FLIGHT.TITLE) {
    showTitle(MISSIONS[state.mission]);
  } else {
    hideTitle();
    hud.update(state);
  }
  cameraPos.set(state.x - 15, state.y + 4.6, state.z + 4);
  cameraLook.set(state.x + 26, state.y, state.z);
  syncPlaneVisual();
  refreshRings(state);
  const cam = updateCamera(1);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
  camera.fov = 68;
  camera.updateProjectionMatrix();
  hud.update(state);
  renderer.render(scene, camera);
  window.__shotReady = true;
  staged = true;
}

function placePlaneOnGroundForShot() {
  // Cover only: keep the parked plane sitting on the asphalt.
  if (state.mode === FLIGHT.TITLE) {
    state.y = terrainHeight(state.x, state.z) + 2.2;
  }
}

if (!staged) {
  showTitle(MISSIONS[state.mission]);
  requestAnimationFrame(frame);
}
