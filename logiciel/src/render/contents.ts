import * as THREE from 'three';
import { createRandom } from '../sim/random';
import type { Visuals } from './visuals';
import { Bubbles, rippleHeight } from './effects';
import { POT_RADIUS } from './visuals';

const GRAINS = 2600;
const RADIUS = POT_RADIUS - 0.012;
const RAW = new THREE.Color(0xcfc4a2);
const RAW_BROWN = new THREE.Color(0x9c7447);
const COOKED = new THREE.Color(0xfffdf6);
const COOKED_BROWN = new THREE.Color(0xc9a67a);

interface Grain {
  readonly x: number;
  readonly z: number;
  readonly lift: number;
  readonly rotation: THREE.Quaternion;
}

/** Rice and water inside the pot. Local origin is the pot's inner floor. */
export class PotContents {
  readonly group = new THREE.Group();
  private readonly bed: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private readonly grains: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly bubbles = new Bubbles();
  private readonly layout: Grain[] = [];
  private cooked = -1;
  private time = 0;
  private rippling = false;

  constructor() {
    this.bed = new THREE.Mesh(
      new THREE.CylinderGeometry(RADIUS, RADIUS, 1, 64),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    );
    this.bed.receiveShadow = true;

    this.grains = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.012, 8, 6).scale(1, 1, 2.6),
      new THREE.MeshStandardMaterial({ roughness: 0.55 }),
      GRAINS,
    );
    this.grains.castShadow = true;
    this.grains.receiveShadow = true;
    this.grains.frustumCulled = false;

    const random = createRandom(42);
    for (let i = 0; i < GRAINS; i += 1) {
      const radius = Math.sqrt(random()) * (RADIUS - 0.03);
      const angle = random() * Math.PI * 2;
      this.layout.push({
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        lift: random() * 0.02,
        rotation: new THREE.Quaternion().setFromEuler(
          new THREE.Euler((random() - 0.5) * 0.9, random() * Math.PI * 2, (random() - 0.5) * 0.9),
        ),
      });
    }

    this.water = new THREE.Mesh(
      new THREE.RingGeometry(0, RADIUS, 48, 14).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: 0x8fc7e8,
        transparent: true,
        opacity: 0.5,
        roughness: 0.06,
        metalness: 0,
        clearcoat: 1,
        depthWrite: false,
      }),
    );
    this.group.add(this.bed, this.grains, this.water, this.bubbles.mesh);
  }

  update(visuals: Visuals, dt: number): void {
    const { riceHeight, waterHeight, riceCooked, brownRice } = visuals;
    const hasRice = riceHeight > 0.001;
    this.bed.visible = hasRice;
    this.grains.visible = hasRice;
    if (hasRice) {
      this.bed.scale.y = riceHeight;
      this.bed.position.y = riceHeight / 2;
      this.grains.position.y = riceHeight;
      this.grains.material.color.lerpColors(brownRice ? RAW_BROWN : RAW, brownRice ? COOKED_BROWN : COOKED, riceCooked);
      this.bed.material.color.copy(this.grains.material.color).multiplyScalar(0.85);
      this.swell(riceCooked);
    }
    this.water.visible = waterHeight > 0.001;
    this.water.position.y = waterHeight;
    this.time += dt;
    this.ripple(this.water.visible ? visuals.bubbles : 0);
    // Once the rice rises above the water, bubbles break through its surface.
    this.bubbles.update(visuals.bubbles, Math.max(waterHeight, riceHeight), dt);
  }

  private ripple(amount: number): void {
    if (amount === 0 && !this.rippling) return;
    this.rippling = amount > 0;
    const position = this.water.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      position.setY(i, rippleHeight(position.getX(i), position.getZ(i), this.time, amount));
    }
    position.needsUpdate = true;
    this.water.geometry.computeVertexNormals();
  }

  /** Cooked grains are plumper and sit more loosely. */
  private swell(cooked: number): void {
    if (Math.abs(cooked - this.cooked) < 0.01) return;
    this.cooked = cooked;
    const matrix = new THREE.Matrix4();
    const scale = new THREE.Vector3(1 + 0.8 * cooked, 1 + 0.8 * cooked, 1 + 0.35 * cooked);
    const position = new THREE.Vector3();
    this.layout.forEach((grain, i) => {
      position.set(grain.x, grain.lift * (1 + cooked), grain.z);
      this.grains.setMatrixAt(i, matrix.compose(position, grain.rotation, scale));
    });
    this.grains.instanceMatrix.needsUpdate = true;
  }
}
