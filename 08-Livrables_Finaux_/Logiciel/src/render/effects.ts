import * as THREE from 'three';
import { createRandom } from '../sim/random';
import type { Visuals } from './visuals';
import { POT_RADIUS } from './visuals';

const PUFFS = 90;
const BUBBLES = 70;
const DROPS = 60;

function softDisc(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('2D canvas is not available');
  const gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.2)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

interface Puff {
  readonly sprite: THREE.Sprite;
  readonly velocity: THREE.Vector3;
  age: number;
  life: number;
  strength: number;
}

/** Steam, from the vent when the lid is closed and the whole pot when open. */
export class Steam {
  readonly group = new THREE.Group();
  private readonly puffs: Puff[] = [];
  private readonly random = createRandom(7);
  private due = 0;

  constructor() {
    const map = softDisc();
    for (let i = 0; i < PUFFS; i += 1) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, color: 0xffffff }));
      sprite.visible = false;
      this.group.add(sprite);
      this.puffs.push({ sprite, velocity: new THREE.Vector3(), age: 1, life: 1, strength: 0 });
    }
  }

  /** `radius` is the size of the opening at `origin`. */
  update(amount: number, origin: THREE.Vector3, radius: number, dt: number): void {
    this.due = amount > 0.01 ? Math.min(3, this.due + dt * (4 + 34 * amount)) : 0;
    for (const puff of this.puffs) {
      if (puff.age >= puff.life) {
        if (this.due < 1) {
          puff.sprite.visible = false;
          continue;
        }
        this.due -= 1;
        this.emit(puff, amount, origin, radius);
      }
      puff.age += dt;
      const t = Math.min(1, puff.age / puff.life);
      puff.sprite.position.addScaledVector(puff.velocity, dt);
      puff.sprite.position.x += Math.sin(puff.age * 2.2 + puff.life * 9) * 0.1 * dt;
      puff.sprite.scale.setScalar(0.16 + radius * 0.35 + t * 0.75);
      puff.sprite.material.opacity = Math.sin(Math.PI * Math.sqrt(t)) * (0.25 + 0.75 * puff.strength);
    }
  }

  private emit(puff: Puff, amount: number, origin: THREE.Vector3, radius: number): void {
    const angle = this.random() * Math.PI * 2;
    const distance = Math.sqrt(this.random()) * radius;
    puff.sprite.position.set(origin.x + Math.cos(angle) * distance, origin.y, origin.z + Math.sin(angle) * distance);
    puff.velocity.set((this.random() - 0.5) * 0.16, 0.45 + 0.65 * amount * (0.6 + 0.4 * this.random()), (this.random() - 0.5) * 0.16);
    puff.age = 0;
    puff.life = 1.3 + this.random() * 1.1;
    puff.strength = amount;
    puff.sprite.visible = true;
  }
}

interface Bubble {
  x: number;
  z: number;
  age: number;
  life: number;
  size: number;
}

/** Bubbles swelling and bursting on the water surface. Child of the pot. */
export class Bubbles {
  readonly mesh: THREE.InstancedMesh;
  private readonly bubbles: Bubble[] = [];
  private readonly random = createRandom(11);
  private readonly matrix = new THREE.Matrix4();

  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.6, roughness: 0.05, clearcoat: 1, depthWrite: false }),
      BUBBLES,
    );
    this.mesh.frustumCulled = false;
    for (let i = 0; i < BUBBLES; i += 1) this.bubbles.push({ x: 0, z: 0, age: this.random(), life: 0, size: 0 });
  }

  update(amount: number, surface: number, dt: number): void {
    const active = Math.round(BUBBLES * Math.min(1, amount));
    this.mesh.visible = active > 0 && surface > 0;
    if (!this.mesh.visible) return;
    this.mesh.count = active;
    this.mesh.position.y = surface;
    for (let i = 0; i < active; i += 1) {
      const bubble = this.bubbles[i];
      if (!bubble) continue;
      bubble.age += dt;
      if (bubble.age >= bubble.life) {
        const angle = this.random() * Math.PI * 2;
        const distance = Math.sqrt(this.random()) * (POT_RADIUS - 0.09);
        bubble.x = Math.cos(angle) * distance;
        bubble.z = Math.sin(angle) * distance;
        bubble.age = 0;
        bubble.life = 0.25 + this.random() * 0.55;
        bubble.size = (0.018 + this.random() * 0.045) * (0.5 + 0.5 * amount);
      }
      const size = bubble.size * Math.sqrt(bubble.age / bubble.life) + 0.0001;
      this.matrix.makeScale(size, size * 0.8, size).setPosition(bubble.x, 0, bubble.z);
      this.mesh.setMatrixAt(i, this.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Foamy water running down the outside when the pot boils over. */
export class BoilOver {
  readonly group = new THREE.Group();
  private readonly drops: THREE.InstancedMesh;
  private readonly puddle: THREE.Mesh<THREE.CircleGeometry, THREE.MeshPhysicalMaterial>;
  private readonly layout: { readonly angle: number; readonly speed: number; phase: number; readonly size: number }[] = [];
  private readonly matrix = new THREE.Matrix4();
  private wetness = 0;

  constructor(private readonly rim: number) {
    const random = createRandom(23);
    this.drops = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshPhysicalMaterial({ color: 0xf2f8fc, transparent: true, opacity: 0.85, roughness: 0.1, clearcoat: 1 }),
      DROPS,
    );
    this.drops.frustumCulled = false;
    for (let i = 0; i < DROPS; i += 1) {
      this.layout.push({ angle: random() * Math.PI * 2, speed: 0.35 + random() * 0.5, phase: random(), size: 0.018 + random() * 0.026 });
    }
    this.puddle = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 64).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color: 0xa9cfe4, transparent: true, opacity: 0, roughness: 0.05, clearcoat: 1, depthWrite: false }),
    );
    this.puddle.position.y = 0.006;
    this.group.add(this.drops, this.puddle);
  }

  update(active: boolean, dt: number): void {
    this.drops.visible = active;
    // The puddle spreads while boiling over, then dries slowly.
    this.wetness = THREE.MathUtils.clamp(this.wetness + dt * (active ? 0.25 : -0.05), 0, 1);
    this.puddle.visible = this.wetness > 0;
    this.puddle.material.opacity = 0.45 * this.wetness;
    this.puddle.scale.setScalar(0.65 + 0.35 * this.wetness);
    if (!active) return;
    this.layout.forEach((drop, i) => {
      drop.phase = (drop.phase + dt * drop.speed) % 1;
      const y = this.rim * (1 - drop.phase);
      const radius = 1.2 - 0.1 * Math.max(0, 1 - y / 0.4);
      this.matrix.makeScale(drop.size, drop.size * 2, drop.size).setPosition(Math.cos(drop.angle) * radius, y, Math.sin(drop.angle) * radius);
      this.drops.setMatrixAt(i, this.matrix);
    });
    this.drops.instanceMatrix.needsUpdate = true;
  }
}

/** Small irregular lift of the lid, in radians. */
export function rattleAngle(strength: Visuals['lidRattle'], time: number): number {
  if (strength <= 0) return 0;
  const knock = Math.max(0, Math.sin(time * 31) * Math.sin(time * 7.3) + 0.35 * Math.sin(time * 53));
  return -0.022 * strength * knock;
}

/** Height of the water surface at a point, in scene units. */
export function rippleHeight(x: number, z: number, time: number, amount: number): number {
  return (
    amount *
    0.012 *
    (Math.sin(x * 17 + time * 9) + Math.sin(z * 21 - time * 11) + Math.sin((x + z) * 13 + time * 14))
  );
}
