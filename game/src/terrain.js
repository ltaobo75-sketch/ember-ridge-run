// Ember Ridge terrain: the valley, the river, the strip and the sky.
// One clear job: turn the seeded noise into the world the plane flies over.

import * as THREE from 'three';
import { WORLD, RUNWAY, riverX } from './config.js';
import { makeNoise2D, smoothstep, lerp, clamp } from './prng.js';

const noise = makeNoise2D(WORLD.seed);

/**
 * Ground height at (x, z), in metres. The same function the physics uses for
 * collisions, so what you see is exactly what you can hit.
 */
export function terrainHeight(x, z) {
  const base =
    42 +
    118 * noise.fbm(x * 0.0006 + 11.3, z * 0.0006 + 7.1, 4) +
    52 * noise.fbm(x * 0.0021 + 3.7, z * 0.0021 + 9.4, 3);
  // Carve the canyon along the river.
  const dRiver = Math.abs(x - riverX(z));
  const carve = 74 * (1 - smoothstep(0, 300, dRiver));
  let h = base - carve;
  // Flatten the plateau under Ember Strip, with a wide apron so the
  // approach from the west is clear of the hills.
  const dStrip = Math.hypot(x - RUNWAY.x, z - RUNWAY.z);
  let flat = smoothstep(700, 380, dStrip);
  // A cleared approach corridor west of the strip, 900 m long and 260 m
  // wide: the valley a pilot actually flies down to reach the threshold.
  if (x < RUNWAY.x && Math.abs(z - RUNWAY.z) < 260) {
    flat = Math.max(flat, smoothstep(1250, 900, RUNWAY.x - x));
  }
  h = lerp(h, RUNWAY.height, flat);
  // Rim mountains toward the edges of the map.
  const edge = smoothstep(1450, 2000, Math.max(Math.abs(x), Math.abs(z)));
  h += edge * 190;
  return Math.max(10, h);
}

/** Is (x, z) over the river (ditching water)? */
export function overRiver(x, z) {
  return Math.abs(x - riverX(z)) < 46 && terrainHeight(x, z) < WORLD.waterY + 4;
}

/** Is (x, z) on the runway strip? */
export function onRunway(x, z) {
  const dx = Math.abs(x - RUNWAY.x);
  const dz = Math.abs(z - RUNWAY.z);
  return dx < RUNWAY.length / 2 && dz < RUNWAY.width / 2;
}

function colourFor(h, slope) {
  // Sand near the water, grass on the valley floor, rock on the slopes,
  // snow on the high rim. Returns [r, g, b] in 0..1.
  let r;
  let g;
  let b;
  if (h < 20) {
    [r, g, b] = [0.76, 0.66, 0.47];
  } else if (h < 85) {
    const t = (h - 20) / 65;
    [r, g, b] = [lerp(0.42, 0.55, t), lerp(0.55, 0.62, t), lerp(0.26, 0.32, t)];
  } else if (h < 165) {
    const t = (h - 85) / 80;
    [r, g, b] = [lerp(0.55, 0.48, t), lerp(0.47, 0.4, t), lerp(0.38, 0.34, t)];
  } else {
    const t = smoothstep(165, 210, h);
    [r, g, b] = [lerp(0.5, 0.92, t), lerp(0.44, 0.91, t), lerp(0.4, 0.89, t)];
  }
  if (slope > 0.55) {
    // Steep faces read as bare rock.
    const t = smoothstep(0.55, 0.9, slope);
    r = lerp(r, 0.45, t);
    g = lerp(g, 0.38, t);
    b = lerp(b, 0.32, t);
  }
  return [r, g, b];
}

/** Build the terrain mesh with vertex colours. */
export function buildTerrain(scene) {
  const size = WORLD.halfSize * 2;
  const seg = WORLD.segments;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    heights[i] = h;
  }
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i += 1) {
    const slope = 1 - nrm.getY(i);
    const [r, g, b] = colourFor(heights[i], slope);
    // A whisper of variation so the ground never looks flat-shaded.
    const jitter = 0.94 + 0.12 * noise.noise(pos.getX(i) * 0.05, pos.getZ(i) * 0.05);
    colours[i * 3] = clamp(r * jitter, 0, 1);
    colours[i * 3 + 1] = clamp(g * jitter, 0, 1);
    colours[i * 3 + 2] = clamp(b * jitter, 0, 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  scene.add(mesh);
  return mesh;
}

/** The river ribbon, a flat blue strip following the canyon floor. */
export function buildRiver(scene) {
  const pts = [];
  const idx = [];
  const step = 40;
  let n = 0;
  for (let z = -WORLD.halfSize; z <= WORLD.halfSize; z += step) {
    const cx = riverX(z);
    const w = 52;
    pts.push(cx - w, WORLD.waterY, z, cx + w, WORLD.waterY, z);
    if (n > 0) {
      const a = (n - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    n += 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({
    color: 0x3d7d9c,
    transparent: true,
    opacity: 0.92,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'river';
  scene.add(mesh);
  return mesh;
}

/** Ember Strip: asphalt, markings, windsock, hangars and fuel drums. */
export function buildRunway(scene) {
  const group = new THREE.Group();
  group.name = 'runway';
  const y = RUNWAY.height + 0.6;
  const asphalt = new THREE.Mesh(
    new THREE.BoxGeometry(RUNWAY.length, 1.2, RUNWAY.width),
    new THREE.MeshLambertMaterial({ color: 0x33333a }),
  );
  asphalt.position.set(RUNWAY.x, y, RUNWAY.z);
  group.add(asphalt);
  // Centreline dashes.
  const dashMat = new THREE.MeshLambertMaterial({ color: 0xf2ead2 });
  for (let dx = -RUNWAY.length / 2 + 20; dx < RUNWAY.length / 2 - 10; dx += 30) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(14, 0.3, 2.2), dashMat);
    dash.position.set(RUNWAY.x + dx, y + 0.7, RUNWAY.z);
    group.add(dash);
  }
  // Threshold bars at each end.
  for (const end of [-1, 1]) {
    for (let k = -2; k <= 2; k += 1) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 2.4), dashMat);
      bar.position.set(RUNWAY.x + end * (RUNWAY.length / 2 - 12), y + 0.7, RUNWAY.z + k * 4.6);
      group.add(bar);
    }
  }
  // Windsock on a pole beside the strip.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 14, 8),
    new THREE.MeshLambertMaterial({ color: 0xdddddd }),
  );
  pole.position.set(RUNWAY.x - 40, y + 7, RUNWAY.z + 34);
  group.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 9, 10),
    new THREE.MeshLambertMaterial({ color: 0xff7a2a }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(RUNWAY.x - 40, y + 13.5, RUNWAY.z + 34);
  sock.name = 'windsock';
  group.add(sock);
  // Two hangars and a fuel drum cluster off the south side.
  const hangarMat = new THREE.MeshLambertMaterial({ color: 0x7a6a58 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0x5a4a3e });
  for (const hx of [-70, -100]) {
    const hangar = new THREE.Mesh(new THREE.BoxGeometry(26, 12, 22), hangarMat);
    hangar.position.set(RUNWAY.x + hx, y + 6, RUNWAY.z - 46);
    group.add(hangar);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(27, 1.2, 23), roofMat);
    roof.position.set(RUNWAY.x + hx, y + 12.4, RUNWAY.z - 46);
    group.add(roof);
  }
  const drumMat = new THREE.MeshLambertMaterial({ color: 0xb03a2a });
  for (let i = 0; i < 4; i += 1) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3.4, 10), drumMat);
    drum.position.set(RUNWAY.x + 60 + (i % 2) * 4, y + 1.7, RUNWAY.z - 40 + Math.floor(i / 2) * 4);
    group.add(drum);
  }
  scene.add(group);
  return group;
}

/** Golden-hour sky dome, low sun and drifting cloud puffs. */
export function buildSky(scene) {
  // Gradient sky on a big inverted sphere.
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#6f9cc4');
  grad.addColorStop(0.45, '#c9a06a');
  grad.addColorStop(0.62, '#f7b267');
  grad.addColorStop(0.75, '#e08a4e');
  grad.addColorStop(1.0, '#8a5a3a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(5200, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }),
  );
  sky.name = 'sky';
  scene.add(sky);

  // Low sun disc with a soft glow sprite.
  const sunDir = new THREE.Vector3(-0.75, 0.22, -0.55).normalize();
  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(150, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe9b0, fog: false }),
  );
  sun.position.copy(sunDir).multiplyScalar(4800);
  sun.lookAt(0, 0, 0);
  sun.name = 'sun';
  scene.add(sun);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d');
  const radial = gctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  radial.addColorStop(0, 'rgba(255, 220, 150, 0.9)');
  radial.addColorStop(0.4, 'rgba(255, 170, 90, 0.35)');
  radial.addColorStop(1, 'rgba(255, 150, 60, 0)');
  gctx.fillStyle = radial;
  gctx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, fog: false, depthWrite: false, transparent: true }),
  );
  glow.scale.set(1400, 1400, 1);
  glow.position.copy(sunDir).multiplyScalar(4700);
  glow.name = 'sunglow';
  scene.add(glow);

  // Cloud puffs: flattened warm ellipsoids, slowly drifting. Unlit, so they
  // read as sunset-lit cloud against the sky instead of dark silhouettes.
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xf7d9b0,
    transparent: true,
    opacity: 0.8,
  });
  const clouds = new THREE.Group();
  clouds.name = 'clouds';
  const rand = makeNoise2D(WORLD.seed + 7);
  for (let i = 0; i < 26; i += 1) {
    const puff = new THREE.Group();
    const puffs = 2 + Math.floor(rand.noise(i * 3.1, 5.5) * 3);
    for (let k = 0; k < puffs; k += 1) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(26 + rand.noise(i, k * 7.7) * 30, 10, 8), cloudMat);
      s.scale.y = 0.38;
      s.position.set(k * 34 - puffs * 15, rand.noise(k, i) * 8, rand.noise(i * 2, k) * 20 - 10);
      puff.add(s);
    }
    puff.position.set(
      (rand.noise(i * 1.3, 2.2) - 0.5) * 3800,
      330 + rand.noise(i * 2.9, 8.8) * 160,
      (rand.noise(i * 4.7, 1.1) - 0.5) * 3800,
    );
    clouds.add(puff);
  }
  scene.add(clouds);
  return { sky, sun, clouds };
}

/** Warm low sun + soft hemisphere fill, matching the golden-hour sky. */
export function buildLights(scene) {
  const sun = new THREE.DirectionalLight(0xffb36b, 1.9);
  sun.position.set(-1400, 500, -900);
  scene.add(sun);
  // Warm fill from the south-east so the shadow side of the aircraft and
  // the valley floor never go black at sunset.
  const fill = new THREE.DirectionalLight(0xffd9a0, 0.55);
  fill.position.set(1200, 300, 900);
  scene.add(fill);
  const hemi = new THREE.HemisphereLight(0x9db8d6, 0x8a6a4a, 0.85);
  scene.add(hemi);
  scene.fog = new THREE.Fog(0xe8a06a, 500, 3400);
  return { sun, hemi };
}
