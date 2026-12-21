import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { MarketProperties } from '../sim/profiles';

type PlugKind = MarketProperties['plug'];

const CORD_START = new THREE.Vector3(0.75, 0.2, -0.88);
const SOCKET = new THREE.Vector3(2.55, 0.28, -0.95);
const PLUGGED = new THREE.Vector3(SOCKET.x, SOCKET.y, SOCKET.z + 0.27);
const UNPLUGGED = new THREE.Vector3(2.3, 0.12, 0.35);

/** Cord, market-specific plug and the wall outlet block. */
export class PowerCord {
  readonly group = new THREE.Group();
  /** Clickable parts: plug and outlet. */
  readonly targets: THREE.Object3D[] = [];
  private readonly plug = new THREE.Group();
  private readonly pins: Record<PlugKind, THREE.Group>;
  private readonly slots: Record<PlugKind, THREE.Group>;
  private readonly cord: THREE.Mesh;
  private progress = 0;
  private drawn = -1;

  constructor() {
    const dark = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.6 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9b66a, metalness: 0.9, roughness: 0.3 });
    const hole = new THREE.MeshBasicMaterial({ color: 0x14171b });

    const outlet = new THREE.Mesh(
      new RoundedBoxGeometry(0.6, 0.56, 0.24, 5, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.5 }),
    );
    outlet.position.copy(SOCKET);
    outlet.castShadow = true;
    this.group.add(outlet);

    this.slots = { flatPins: contacts('flatPins', hole, 0.01), roundPins: contacts('roundPins', hole, 0.01) };
    this.pins = { flatPins: contacts('flatPins', brass, 0.17), roundPins: contacts('roundPins', brass, 0.17) };
    for (const slot of Object.values(this.slots)) {
      slot.position.copy(SOCKET).add(new THREE.Vector3(0, 0, 0.122));
      this.group.add(slot);
    }

    const housing = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.2, 0.24, 4, 0.05), dark);
    housing.castShadow = true;
    this.plug.add(housing);
    for (const pin of Object.values(this.pins)) {
      pin.position.z = -0.2;
      this.plug.add(pin);
    }
    this.group.add(this.plug);

    this.cord = new THREE.Mesh(new THREE.BufferGeometry(), dark);
    this.cord.castShadow = true;
    this.group.add(this.cord);

    this.targets.push(this.plug, outlet);
    for (const target of this.targets) target.userData['action'] = 'togglePlug';
  }

  update(plugged: boolean, kind: PlugKind, dt: number): void {
    for (const name of ['flatPins', 'roundPins'] as const) {
      this.pins[name].visible = name === kind;
      this.slots[name].visible = name === kind;
    }
    const target = plugged ? 1 : 0;
    this.progress += (target - this.progress) * Math.min(1, dt * 6);
    if (Math.abs(target - this.progress) < 0.001) this.progress = target;
    if (this.progress === this.drawn) return;
    this.drawn = this.progress;

    const p = this.progress;
    this.plug.position.lerpVectors(UNPLUGGED, PLUGGED, p);
    this.plug.position.y += Math.sin(p * Math.PI) * 0.25;
    this.plug.rotation.y = (1 - p) * -0.7;

    const back = new THREE.Vector3(0, 0, 1).applyEuler(this.plug.rotation);
    const end = this.plug.position.clone().addScaledVector(back, 0.11);
    const curve = new THREE.CatmullRomCurve3([
      CORD_START,
      new THREE.Vector3(1.1, 0.08, -1.25),
      new THREE.Vector3(1.75, 0.05, -0.9),
      new THREE.Vector3(2.05 - 0.55 * (1 - p), 0.05, -0.15 + 0.85 * (1 - p)),
      end.clone().addScaledVector(back, 0.35).setY(0.06),
      end,
    ]);
    this.cord.geometry.dispose();
    this.cord.geometry = new THREE.TubeGeometry(curve, 80, 0.035, 10);
  }
}

/** Two flat blades (America) or two round pins (Asia). */
function contacts(kind: PlugKind, material: THREE.Material, length: number): THREE.Group {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const geometry =
      kind === 'flatPins'
        ? new THREE.BoxGeometry(0.018, 0.085, length)
        : new THREE.CylinderGeometry(0.026, 0.026, length, 20).rotateX(Math.PI / 2);
    const contact = new THREE.Mesh(geometry, material);
    contact.position.x = side * 0.062;
    group.add(contact);
  }
  return group;
}
