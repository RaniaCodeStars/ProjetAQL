import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { POT_DEPTH, POT_RADIUS } from './visuals';

/** Height of the pot's inner floor when it sits in the cooker. */
export const POT_FLOOR = 0.42;
export const RIM_HEIGHT = POT_FLOOR + POT_DEPTH;
const HINGE = new THREE.Vector3(0, RIM_HEIGHT + 0.03, -1.14);

export interface CookerModel {
  readonly root: THREE.Group;
  /** Rotates about the rear hinge. */
  readonly lid: THREE.Group;
  /** Local origin is the pot's inner floor. */
  readonly pot: THREE.Group;
  readonly vent: THREE.Object3D;
  readonly heater: THREE.MeshStandardMaterial;
}

function lathe(points: readonly (readonly [number, number])[], material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
      96,
    ),
    material,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createCookerModel(): CookerModel {
  const root = new THREE.Group();
  const shell = new THREE.MeshPhysicalMaterial({
    color: 0xf4f1ea,
    roughness: 0.32,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
    side: THREE.DoubleSide,
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc5cad0, metalness: 0.95, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.55 });
  const nonStick = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide });

  // Insulated body: outer wall, rounded rim, inner well.
  const rim = RIM_HEIGHT;
  root.add(
    lathe(
      [
        [0, 0.07], [0.98, 0.07], [1.06, 0.09], [1.11, 0.14], [1.15, 0.28], [1.18, 0.55], [1.19, 0.85],
        [1.17, 1.1], [1.14, rim - 0.06], [1.11, rim - 0.015], [1.06, rim], [1.0, rim - 0.01], [0.97, rim - 0.04],
      ],
      shell,
    ),
    lathe([[0.97, rim - 0.04], [0.95, rim - 0.1], [0.95, 0.3], [0, 0.3]], steel),
  );
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.145, 0.018, 12, 96), steel);
  band.rotation.x = Math.PI / 2;
  band.position.y = rim - 0.075;
  root.add(band);

  for (let i = 0; i < 4; i += 1) {
    const angle = Math.PI / 4 + (i * Math.PI) / 2;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.08, 24), dark);
    foot.position.set(Math.cos(angle) * 0.82, 0.04, Math.sin(angle) * 0.82);
    root.add(foot);
  }

  for (const side of [-1, 1]) {
    const grip = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.12, 0.6, 4, 0.05), dark);
    grip.position.set(side * 1.24, 0.95, 0);
    grip.castShadow = true;
    root.add(grip);
  }

  const heater = new THREE.MeshStandardMaterial({ color: 0x55585e, metalness: 0.6, roughness: 0.5, emissive: 0xff4a10, emissiveIntensity: 0 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.72, 0.06, 64), heater);
  plate.position.y = 0.335;
  root.add(plate);

  // Pot: inside, rolled rim, outside.
  const pot = new THREE.Group();
  pot.position.y = POT_FLOOR;
  const r = POT_RADIUS;
  pot.add(
    lathe([[0, 0], [r - 0.12, 0], [r - 0.04, 0.02], [r - 0.005, 0.08], [r, 0.16], [r, POT_DEPTH - 0.02]], nonStick),
    lathe(
      [
        [r, POT_DEPTH - 0.02], [r + 0.02, POT_DEPTH + 0.005], [r + 0.12, POT_DEPTH + 0.005], [r + 0.13, POT_DEPTH - 0.01],
        [r + 0.035, POT_DEPTH - 0.02], [r + 0.03, 0.14], [r, 0.03], [r - 0.08, -0.035], [0, -0.04],
      ],
      new THREE.MeshStandardMaterial({ color: 0xb4b9bf, metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide }),
    ),
  );
  addFillMarks(pot);
  root.add(pot);

  // Lid, built around its own centre then offset from the hinge.
  const lid = new THREE.Group();
  lid.position.copy(HINGE);
  const dome = new THREE.Group();
  dome.position.set(0, 0, -HINGE.z);
  dome.add(
    lathe(
      [[1.1, 0], [1.13, 0.03], [1.12, 0.08], [1.06, 0.15], [0.9, 0.22], [0.6, 0.275], [0.3, 0.295], [0, 0.3]],
      shell,
    ),
    lathe([[0, 0.02], [0.8, 0.02], [0.86, -0.02], [0.9, 0.01], [1.1, 0]], new THREE.MeshStandardMaterial({ color: 0xd5d9dd, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide })),
  );
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.06, 32), dark);
  vent.position.set(0, 0.29, -0.45);
  dome.add(vent);

  const handle = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.36, 0.26, 0.2),
        new THREE.Vector3(-0.3, 0.4, 0.2),
        new THREE.Vector3(0, 0.44, 0.2),
        new THREE.Vector3(0.3, 0.4, 0.2),
        new THREE.Vector3(0.36, 0.26, 0.2),
      ]),
      48,
      0.045,
      16,
    ),
    dark,
  );
  handle.castShadow = true;
  dome.add(handle);
  lid.add(dome);
  root.add(lid);

  const hinge = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.16, 0.16, 4, 0.05), dark);
  hinge.position.set(0, HINGE.y - 0.06, HINGE.z - 0.03);
  root.add(hinge);

  return { root, lid, pot, vent, heater };
}

/** Water-level marks every 250 mL on the pot wall. */
function addFillMarks(pot: THREE.Group): void {
  const material = new THREE.MeshBasicMaterial({ color: 0xd8dde3 });
  const area = Math.PI * POT_RADIUS ** 2;
  for (let ml = 250; ml <= 1500; ml += 250) {
    const long = ml % 500 === 0;
    const mark = new THREE.Mesh(new THREE.BoxGeometry(long ? 0.2 : 0.11, 0.008, 0.004), material);
    mark.position.set(0, ml / 1000 / area, -POT_RADIUS + 0.012);
    pot.add(mark);
  }
}
