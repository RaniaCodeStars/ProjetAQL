import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { LedName, Visuals } from './visuals';
import { LED_NAMES } from './visuals';

export type PanelButton = 'nextMode' | 'toggleSoak' | 'toggleKeepWarm' | 'start' | 'cancel';

const BUTTONS: readonly { readonly id: PanelButton; readonly lines: readonly string[]; readonly color: string }[] = [
  { id: 'nextMode', lines: ['MODE'], color: '#3d4653' },
  { id: 'toggleSoak', lines: ['TREMPAGE', '1 h'], color: '#3d4653' },
  { id: 'toggleKeepWarm', lines: ['MAINTIEN', '4 h'], color: '#3d4653' },
  { id: 'start', lines: ['MARCHE'], color: '#1c7a43' },
  { id: 'cancel', lines: ['ANNULER'], color: '#ad3327' },
];

const LEDS: Readonly<Record<LedName, { readonly x: number; readonly y: number; readonly label: string; readonly color: number }>> = {
  fast: { x: -0.7, y: 0.28, label: 'RAPIDE', color: 0xffa51f },
  normal: { x: -0.7, y: 0.18, label: 'NORMAL', color: 0xffa51f },
  slow: { x: -0.7, y: 0.08, label: 'LENT', color: 0xffa51f },
  soak: { x: 0.38, y: 0.28, label: 'TREMPAGE', color: 0x37a8ff },
  keepWarm: { x: 0.38, y: 0.18, label: 'MAINTIEN', color: 0xff7a2b },
  operating: { x: 0.38, y: 0.08, label: 'EN OPÉRATION', color: 0x35e06f },
};

const WIDTH = 1.62;
const HEIGHT = 0.82;
const DEPTH = 0.42;
const FACE = DEPTH / 2;
const PIXELS = 900;

function canvas(width: number, height: number): CanvasRenderingContext2D {
  const element = document.createElement('canvas');
  element.width = Math.round(width * PIXELS);
  element.height = Math.round(height * PIXELS);
  const context = element.getContext('2d');
  if (!context) throw new Error('2D canvas is not available');
  return context;
}

function texturedPlane(width: number, height: number, context: CanvasRenderingContext2D): { mesh: THREE.Mesh; texture: THREE.CanvasTexture } {
  const texture = new THREE.CanvasTexture(context.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }),
  );
  return { mesh, texture };
}

/** The cooker's front panel: display, indicators and clickable buttons. */
export class ControlPanel {
  readonly group = new THREE.Group();
  /** Meshes to raycast, each with its button id in userData.action. */
  readonly buttons: THREE.Mesh[] = [];
  private readonly leds = new Map<LedName, THREE.MeshStandardMaterial>();
  private readonly pressed = new Map<string, number>();
  private readonly screen = canvas(0.6, 0.3);
  private readonly screenTexture: THREE.CanvasTexture;
  private shown = '';

  constructor() {
    const housing = new THREE.Mesh(
      new RoundedBoxGeometry(WIDTH, HEIGHT, DEPTH, 6, 0.08),
      new THREE.MeshPhysicalMaterial({ color: 0x20252d, roughness: 0.35, clearcoat: 0.5 }),
    );
    housing.castShadow = true;
    this.group.add(housing);

    const labels = canvas(WIDTH, HEIGHT);
    labels.fillStyle = '#dfe5ec';
    labels.font = '600 40px "Segoe UI", sans-serif';
    labels.textBaseline = 'middle';
    for (const name of LED_NAMES) {
      const { x, y, label, color } = LEDS[name];
      labels.fillText(label, (x + 0.045 + WIDTH / 2) * PIXELS, (HEIGHT / 2 - y) * PIXELS);
      const material = new THREE.MeshStandardMaterial({ color: 0x23272d, emissive: color, emissiveIntensity: 0, roughness: 0.3, toneMapped: false });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.019, 20, 12), material);
      led.position.set(x, y, FACE + 0.004);
      this.leds.set(name, material);
      this.group.add(led);
    }
    const face = texturedPlane(WIDTH, HEIGHT, labels).mesh;
    face.position.z = FACE + 0.002;
    this.group.add(face);

    const screen = texturedPlane(0.6, 0.3, this.screen);
    this.screenTexture = screen.texture;
    screen.mesh.position.set(0, 0.18, FACE + 0.005);
    this.group.add(screen.mesh);

    BUTTONS.forEach(({ id, lines, color }, index) => {
      const button = new THREE.Mesh(
        new RoundedBoxGeometry(0.265, 0.2, 0.07, 5, 0.03),
        new THREE.MeshStandardMaterial({ color, roughness: 0.45 }),
      );
      button.position.set((index - 2) * 0.295, -0.2, FACE + 0.015);
      button.userData['action'] = id;
      const context = canvas(0.265, 0.2);
      context.fillStyle = '#ffffff';
      context.font = '700 36px "Segoe UI", sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      lines.forEach((line, i) => {
        context.fillText(line, context.canvas.width / 2, context.canvas.height / 2 + (i - (lines.length - 1) / 2) * 50);
      });
      const label = texturedPlane(0.265, 0.2, context).mesh;
      label.position.z = 0.0365;
      button.add(label);
      this.buttons.push(button);
      this.group.add(button);
    });
  }

  press(id: string): void {
    this.pressed.set(id, 1);
  }

  update(visuals: Visuals, dt: number): void {
    for (const [name, material] of this.leds) material.emissiveIntensity = visuals.leds[name] ? 1 : 0;
    for (const button of this.buttons) {
      const id = String(button.userData['action']);
      const amount = Math.max(0, (this.pressed.get(id) ?? 0) - dt * 5);
      this.pressed.set(id, amount);
      button.position.z = FACE + 0.015 - 0.02 * amount;
    }
    this.drawScreen(visuals);
  }

  private drawScreen({ display, fault }: Visuals): void {
    const key = `${display.main}|${display.sub}|${String(fault)}`;
    if (key === this.shown) return;
    this.shown = key;
    const c = this.screen;
    const { width, height } = c.canvas;
    c.fillStyle = display.main ? '#06170f' : '#0a0c0f';
    c.beginPath();
    c.roundRect(0, 0, width, height, 22);
    c.fill();
    c.fillStyle = fault ? '#ff6b57' : '#62f5a5';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '700 150px Consolas, "Cascadia Mono", monospace';
    c.fillText(display.main, width / 2, height * 0.42);
    c.font = '600 46px "Segoe UI", sans-serif';
    c.fillText(display.sub, width / 2, height * 0.83);
    this.screenTexture.needsUpdate = true;
  }
}
