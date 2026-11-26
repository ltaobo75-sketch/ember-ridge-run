// The Kestrel-9 bush plane, built from primitives in one original livery:
// cream fuselage, teal wings, an amber cheatline. One clear job: the aircraft
// the camera follows, the prop that spins, the gear that comes down.

import * as THREE from 'three';

const CREAM = 0xf2e6c9;
const TEAL = 0x2e7f7a;
const AMBER = 0xe8912d;
const DARK = 0x2a2622;
const GLASS = 0x1d2b33;

/** Build the plane group. Forward is +z in local space. */
export function buildPlane() {
  const plane = new THREE.Group();
  plane.name = 'kestrel-9';

  const cream = new THREE.MeshLambertMaterial({ color: CREAM });
  const teal = new THREE.MeshLambertMaterial({ color: TEAL });
  const amber = new THREE.MeshLambertMaterial({ color: AMBER });
  const dark = new THREE.MeshLambertMaterial({ color: DARK });
  const glass = new THREE.MeshLambertMaterial({ color: GLASS, emissive: 0x223844 });

  // Fuselage: a tapered cylinder along z.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 6.4, 12), cream);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, 0, -0.4);
  plane.add(fuselage);
  // Nose cone.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 12), cream);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0, 3.6);
  plane.add(nose);
  // Amber cheatline along the fuselage.
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.87, 0.57, 6.4, 12, 1, true, 0, Math.PI), amber);
  stripe.rotation.x = Math.PI / 2;
  stripe.rotation.z = Math.PI;
  stripe.position.set(0, -0.05, -0.4);
  plane.add(stripe);
  // Canopy: a dark glass bubble over the cockpit.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.78, 14, 10), glass);
  canopy.scale.set(0.85, 0.7, 1.5);
  canopy.position.set(0, 0.62, 0.6);
  plane.add(canopy);
  // Main wing, high-mounted, slightly swept.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.28, 2.1), teal);
  wing.position.set(0, 0.55, 0.4);
  plane.add(wing);
  // Wing tips in amber.
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.3, 2.1), amber);
    tip.position.set(side * 5.35, 0.55, 0.4);
    plane.add(tip);
  }
  // Tail: horizontal stabiliser and fin.
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 1.1), teal);
  tailplane.position.set(0, 0.25, -3.4);
  plane.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 1.4), teal);
  fin.position.set(0, 0.85, -3.4);
  plane.add(fin);
  // Propeller: hub, two blades and a faint spinning disc.
  const prop = new THREE.Group();
  prop.name = 'prop';
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 10), amber);
  spinner.rotation.x = Math.PI / 2;
  spinner.position.set(0, 0, 4.5);
  prop.add(spinner);
  for (const angle of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.4, 0.12), dark);
    blade.rotation.z = angle;
    blade.position.set(0, 0, 4.35);
    prop.add(blade);
  }
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 24),
    new THREE.MeshBasicMaterial({
      color: 0x888888,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  disc.position.set(0, 0, 4.35);
  disc.name = 'propdisc';
  prop.add(disc);
  plane.add(prop);
  // Landing gear: two fixed wheels with struts, plus a tail wheel.
  const gear = new THREE.Group();
  gear.name = 'gear';
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 6), dark);
    strut.position.set(side * 0.9, -1.0, 0.9);
    strut.rotation.z = side * 0.35;
    gear.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.15, -1.65, 0.9);
    gear.add(wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10), dark);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -0.85, -3.3);
  gear.add(tailWheel);
  plane.add(gear);
  // Navigation lights: red port, green starboard, warm white tail.
  const navMat = (color) => new THREE.MeshBasicMaterial({ color });
  const port = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), navMat(0xff2a22));
  port.position.set(-5.8, 0.55, 0.4);
  plane.add(port);
  const starboard = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), navMat(0x2aff66));
  starboard.position.set(5.8, 0.55, 0.4);
  plane.add(starboard);
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), navMat(0xffe9b0));
  tailLight.position.set(0, 0.3, -3.7);
  plane.add(tailLight);

  return { group: plane, prop, gear };
}
