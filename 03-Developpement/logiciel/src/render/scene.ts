import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Snapshot } from '../sim/types';
import { PotContents } from './contents';
import { ControlPanel, type PanelButton } from './controlPanel';
import { createCookerModel, POT_FLOOR, RIM_HEIGHT } from './cookerModel';
import { BoilOver, rattleAngle, Steam } from './effects';
import { PowerCord } from './powerCord';
import { POT_DEPTH, POT_RADIUS, toVisuals } from './visuals';

export type SceneAction = PanelButton | 'toggleLid' | 'togglePot' | 'togglePlug';

const LID_OPEN_ANGLE = -1.75;
const POT_ASIDE = new THREE.Vector3(-2.35, 0.045, 0.35);
const CLICK_PIXELS = 5;
const MIN_VERTICAL_FOV = 42;
const MIN_HORIZONTAL_FOV = 46;

/** The 3D view. It only reads snapshots and reports clicks. */
export class CookerScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  private readonly controls: OrbitControls;
  private readonly model = createCookerModel();
  private readonly panel = new ControlPanel();
  private readonly cord = new PowerCord();
  private readonly contents = new PotContents();
  private readonly steam = new Steam();
  private readonly boilOver = new BoilOver(RIM_HEIGHT);
  private readonly steamOrigin = new THREE.Vector3();
  private time = 0;
  private readonly targets: THREE.Object3D[];
  private lidOpening = 0;
  private potAside = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly onAction: (action: SceneAction) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    host.append(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x9aabbb);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
    this.addLights();
    this.addTable();

    this.panel.group.position.set(0, 0.6, 1.14);
    this.panel.group.rotation.x = -0.16;
    this.model.root.add(this.panel.group);
    this.model.pot.add(this.contents.group);
    this.scene.add(this.model.root, this.cord.group, this.steam.group, this.boilOver.group);
    this.model.lid.userData['action'] = 'toggleLid';
    this.model.pot.userData['action'] = 'togglePot';
    this.targets = [this.model.root, this.cord.group];

    this.camera.position.set(2.15, 5.3, 6.0);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.3, 0);
    this.controls.enableDamping = true;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 12;
    this.controls.maxPolarAngle = Math.PI * 0.49;

    this.listenForClicks();
    new ResizeObserver(() => {
      this.resize();
    }).observe(host);
    this.resize();
  }

  update(snapshot: Snapshot, dt: number): void {
    const visuals = toVisuals(snapshot);
    this.time += dt;
    this.lidOpening = approach(this.lidOpening, visuals.lidOpen ? 1 : 0, dt * 1.6);
    this.model.lid.rotation.x = LID_OPEN_ANGLE * smooth(this.lidOpening) + rattleAngle(visuals.lidRattle, this.time);

    // A pot at rest waits for the lid to be clear before it moves.
    const potTarget = visuals.potPresent ? 0 : 1;
    const atRest = this.potAside === 0 || this.potAside === 1;
    if (this.lidOpening > 0.75 || !atRest) {
      this.potAside = approach(this.potAside, potTarget, dt * 1.1);
    }
    this.placePot();

    this.model.heater.emissiveIntensity = visuals.heaterGlow * 1.2;
    this.panel.update(visuals, dt);
    this.cord.update(visuals.plugged, visuals.plug, dt);
    this.contents.update(visuals, dt);
    this.boilOver.update(visuals.boilOver, dt);
    if (this.lidOpening > 0.15 || this.potAside > 0) {
      this.model.pot.getWorldPosition(this.steamOrigin);
      this.steamOrigin.y += POT_DEPTH * 0.6;
      this.steam.update(visuals.steam, this.steamOrigin, POT_RADIUS * 0.75, dt);
    } else {
      this.model.vent.getWorldPosition(this.steamOrigin);
      this.steam.update(visuals.steam, this.steamOrigin, 0.05, dt);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  pressButton(id: PanelButton): void {
    this.panel.press(id);
  }

  /** Page coordinates of a panel button; used by the end-to-end tests. */
  buttonPosition(id: PanelButton): { x: number; y: number } | null {
    const button = this.panel.buttons.find((b) => b.userData['action'] === id);
    if (!button) return null;
    const point = button.getWorldPosition(new THREE.Vector3()).project(this.camera);
    const box = this.renderer.domElement.getBoundingClientRect();
    return { x: box.left + ((point.x + 1) / 2) * box.width, y: box.top + ((1 - point.y) / 2) * box.height };
  }

  /** Up out of the cooker, across, then down onto the table. */
  private placePot(): void {
    const across = smooth(THREE.MathUtils.clamp((this.potAside - 0.35) / 0.4, 0, 1));
    const lift = smooth(Math.min(1, this.potAside / 0.35)) * (1 - smooth(THREE.MathUtils.clamp((this.potAside - 0.75) / 0.25, 0, 1)));
    const { pot } = this.model;
    pot.position.set(
      POT_ASIDE.x * across,
      THREE.MathUtils.lerp(POT_FLOOR, POT_ASIDE.y, across) + 1.35 * lift,
      POT_ASIDE.z * across,
    );
  }

  private addLights(): void {
    const key = new THREE.DirectionalLight(0xfff3e2, 2.6);
    key.position.set(3.5, 6.5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -4.5;
    key.shadow.camera.right = 4.5;
    key.shadow.camera.top = 4.5;
    key.shadow.camera.bottom = -4.5;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 5;
    const fill = new THREE.DirectionalLight(0xdfeaff, 0.7);
    fill.position.set(-5, 4, 2);
    this.scene.add(key, fill);
  }

  private addTable(): void {
    const table = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.6, 0.16, 96),
      new THREE.MeshStandardMaterial({ color: 0xc99f74, roughness: 0.6 }),
    );
    table.position.y = -0.08;
    table.receiveShadow = true;
    this.scene.add(table);
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (width === 0 || height === 0) return;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    // Widen the view in a narrow window so the whole table stays in frame.
    const halfWidth = Math.tan(THREE.MathUtils.degToRad(MIN_HORIZONTAL_FOV / 2)) / this.camera.aspect;
    this.camera.fov = Math.max(MIN_VERTICAL_FOV, THREE.MathUtils.radToDeg(2 * Math.atan(halfWidth)));
    this.camera.updateProjectionMatrix();
  }

  private listenForClicks(): void {
    const element = this.renderer.domElement;
    let down = { x: 0, y: 0 };
    element.addEventListener('pointerdown', (e) => {
      down = { x: e.clientX, y: e.clientY };
    });
    element.addEventListener('pointerup', (e) => {
      // A drag moves the camera; only a still click operates the cooker.
      if (e.button !== 0 || Math.hypot(e.clientX - down.x, e.clientY - down.y) > CLICK_PIXELS) return;
      const action = this.pick(e);
      if (action) this.onAction(action);
    });
    element.addEventListener('pointermove', (e) => {
      if (e.buttons === 0) element.style.cursor = this.pick(e) ? 'pointer' : 'grab';
    });
  }

  private pick(e: PointerEvent): SceneAction | null {
    const box = this.renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((e.clientX - box.left) / box.width) * 2 - 1,
      1 - ((e.clientY - box.top) / box.height) * 2,
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(pointer, this.camera);
    // Only the front-most surface counts, so nothing is clicked through the body.
    let object: THREE.Object3D | null = ray.intersectObjects(this.targets, true)[0]?.object ?? null;
    while (object) {
      const action: unknown = object.userData['action'];
      if (typeof action === 'string') return action as SceneAction;
      object = object.parent;
    }
    return null;
  }
}

function approach(value: number, target: number, step: number): number {
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step);
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}
