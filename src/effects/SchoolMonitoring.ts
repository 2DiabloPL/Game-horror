import * as THREE from 'three';
import { WorldLabel } from '../ui/WorldLabel';
import type { SchoolWorld } from '../world/SchoolWorld';
import { surveillanceLayer } from './PlayerAvatar';

const feedInterval = 1 / 20;
const feeds = [
  { name: 'GŁÓWNE WEJŚCIE', position: [30.2, 5.85, 8.6], target: [28.8, 4.25, 6.7] },
  { name: 'KORYTARZ', position: [29.5, 6.15, 30.5], target: [29, 4.3, 17] },
  { name: 'POM. TECHNICZNE', position: [15.15, 2.65, 39.4], target: [16.4, 0.9, 37] },
] as const;

export class SchoolMonitoring {
  private readonly monitor = new THREE.Group();
  private readonly streams = feeds.map(() => ({
    target: new THREE.WebGLRenderTarget(384, 216),
    nextFrame: 0,
  }));
  readonly channels: readonly string[] = feeds.map((feed) => feed.name);
  private readonly camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.08, 60);
  private readonly display: THREE.MeshBasicMaterial;
  private readonly title: WorldLabel;
  private readonly nightVision = new THREE.AmbientLight('#a9d8b8', 1.15);
  private readonly seatedBody: THREE.Object3D;
  private readonly position = new THREE.Vector3();
  private selected = 0;
  frames = 0;

  constructor(
    world: SchoolWorld,
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
  ) {
    this.seatedBody = world.ref('SeatedBody');
    const screen = world.scene.root.getObjectByName('School Assets / Ekran terminala')!;
    const bounds = new THREE.Box3().setFromObject(screen);
    const center = bounds.getCenter(new THREE.Vector3());
    center.z = bounds.max.z + 0.002;
    this.monitor.position.copy(screen.worldToLocal(center));
    screen.add(this.monitor);
    const width = bounds.max.x - bounds.min.x - 0.012;
    const height = (width * 9) / 16;
    this.display = new THREE.MeshBasicMaterial({
      map: this.texture(0),
      fog: false,
      toneMapped: false,
    });
    const video = new THREE.Mesh(new THREE.PlaneGeometry(width, height), this.display);
    const titleStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.058),
      new THREE.MeshBasicMaterial({ color: '#101b15', fog: false }),
    );
    titleStrip.position.set(0, -height / 2 + 0.029, 0.001);
    this.title = new WorldLabel('KAM 01', 0.01, '#beebad');
    this.title.mesh.geometry.dispose();
    this.title.mesh.geometry = new THREE.PlaneGeometry(width, 0.074);
    const uv = this.title.mesh.geometry.getAttribute('uv');
    for (let vertex = 0; vertex < uv.count; vertex++)
      uv.setY(vertex, 0.36 + uv.getY(vertex) * 0.28);
    this.title.mesh.position.set(0, titleStrip.position.y, 0.002);
    this.monitor.add(titleStrip, this.title.mesh);
    world.addItem('monitor', this.monitor, video);

    // Oświetlenie nocne jest widoczne wyłącznie w podglądzie monitoringu.
    this.camera.layers.enable(surveillanceLayer);
    this.nightVision.layers.set(surveillanceLayer);
    scene.add(this.nightVision);
    const housing = new THREE.BoxGeometry(0.16, 0.12, 0.26);
    const housingMaterial = new THREE.MeshStandardMaterial({
      color: '#253129',
      roughness: 0.85,
    });
    const indicator = new THREE.BoxGeometry(0.026, 0.016, 0.008);
    const indicatorMaterial = new THREE.MeshBasicMaterial({ color: '#a44a38' });
    for (const feed of feeds) {
      const unit = new THREE.Group();
      unit.position.fromArray(feed.position);
      unit.lookAt(new THREE.Vector3().fromArray(feed.target));
      const body = new THREE.Mesh(housing, housingMaterial);
      body.position.z = -0.18;
      const led = new THREE.Mesh(indicator, indicatorMaterial);
      led.position.set(0.05, 0, -0.046);
      unit.add(body, led);
      world.scene.root.add(unit);
    }
    this.select(0);
  }

  get channel(): string {
    return feeds[this.selected].name;
  }

  texture(index: number): THREE.Texture {
    return this.streams[index].target.texture;
  }

  cycle(): void {
    this.select((this.selected + 1) % feeds.length);
  }

  private select(index: number): void {
    this.selected = index;
    const feed = feeds[index];
    this.display.map = this.texture(index);
    this.title.update(`●  KAM 0${index + 1}  /  ${feed.name}`);
  }

  update(
    elapsed: number,
    viewer: THREE.Vector3,
    head: THREE.Camera,
    night: boolean,
    phoneChannel: number | null,
    phone: THREE.Object3D,
  ): void {
    this.monitor.getWorldPosition(this.position);
    const requested = new Set<number>();
    if (viewer.distanceToSquared(this.position) <= 16) requested.add(this.selected);
    if (phoneChannel !== null) requested.add(phoneChannel);
    const due = [...requested].filter(
      (index) => elapsed >= this.streams[index].nextFrame,
    );
    if (!due.length) return;
    const renderer = this.renderer;
    const previousTarget = renderer.getRenderTarget();
    const xrEnabled = renderer.xr.enabled;
    this.nightVision.visible = night;
    // Pomiń HUD, ekrany i model ciała używany w widoku pierwszoosobowym.
    const hidden = [this.monitor, phone, head, this.seatedBody].filter(
      (object) => object.visible,
    );
    for (const object of hidden) object.visible = false;
    try {
      renderer.xr.enabled = false;
      for (const index of due) {
        const stream = this.streams[index];
        const feed = feeds[index];
        this.camera.position.fromArray(feed.position);
        this.camera.lookAt(new THREE.Vector3().fromArray(feed.target));
        renderer.setRenderTarget(stream.target);
        renderer.render(this.scene, this.camera);
        stream.nextFrame = elapsed + feedInterval;
        this.frames++;
      }
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.xr.enabled = xrEnabled;
      for (const object of hidden) object.visible = true;
    }
  }

  reset(): void {
    this.frames = 0;
    for (const stream of this.streams) stream.nextFrame = 0;
    this.select(0);
  }
}
