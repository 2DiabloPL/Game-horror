import * as THREE from 'three';
import { WorldLabel } from '../ui/WorldLabel';
import type { SchoolWorld } from '../world/SchoolWorld';
import { surveillanceLayer } from './PlayerAvatar';
import type { CampusData } from '../world/SceneTypes';

const feedInterval = 1 / 20;

type Feed = NonNullable<CampusData['securityCameras']>[number];
const floorNames = ['Piwnica', 'Parter', 'Piętro 1', 'Piętro 2'];

export class SchoolMonitoring {
  private readonly monitor = new THREE.Group();
  private readonly streams: { target: THREE.WebGLRenderTarget; nextFrame: number }[];
  private readonly feeds: Feed[];
  readonly channels: readonly string[];
  private readonly camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.08, 60);
  private readonly display: THREE.MeshBasicMaterial;
  private readonly mapCanvas = document.createElement('canvas');
  private readonly mapTexture = new THREE.CanvasTexture(this.mapCanvas);
  private readonly title: WorldLabel;
  private readonly nightVision = new THREE.AmbientLight('#a9d8b8', 1.15);
  private readonly seatedBody: THREE.Object3D;
  private readonly position = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private selected = 0;
  frames = 0;

  constructor(
    private world: SchoolWorld,
    private scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
  ) {
    const names = new Intl.Collator('pl', { numeric: true });
    this.feeds = [...(world.scene.data.securityCameras ?? [])].sort(
      (a, b) => a.floor - b.floor || names.compare(a.name, b.name),
    );
    this.channels = this.feeds.map((feed) => feed.name);
    this.streams = this.feeds.map(() => ({
      target: new THREE.WebGLRenderTarget(384, 216),
      nextFrame: 0,
    }));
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
    this.mapCanvas.width = 256;
    this.mapCanvas.height = 256;
    this.mapTexture.colorSpace = THREE.SRGBColorSpace;
    const mapSize = height * 0.53;
    const map = new THREE.Mesh(
      new THREE.PlaneGeometry(mapSize, mapSize),
      new THREE.MeshBasicMaterial({ map: this.mapTexture, fog: false, toneMapped: false }),
    );
    map.position.set((width - mapSize) / 2 - 0.01, (height - mapSize) / 2 - 0.01, 0.002);
    map.visible = this.feeds.length > 0;
    this.monitor.add(titleStrip, this.title.mesh, map);
    world.addItem('monitor', this.monitor, video);

    // Oświetlenie nocne jest widoczne wyłącznie w podglądzie monitoringu.
    this.camera.layers.enable(surveillanceLayer);
    this.nightVision.layers.set(surveillanceLayer);
    scene.add(this.nightVision);
    this.select(0);
  }

  get channel(): string {
    return this.feeds[this.selected]?.name ?? 'Brak kamer';
  }

  texture(index: number): THREE.Texture | null {
    return this.streams[index]?.target.texture ?? null;
  }

  drawFloor(ctx: CanvasRenderingContext2D, index: number, x: number, y: number, width: number, height: number): void {
    const active = this.feeds[index];
    if (!active) return;
    const floor = this.feeds.filter((feed) => feed.floor === active.floor);
    const plan = this.world.scene.data.floorMaps?.[active.floor] ?? [];
    const xs = [...floor.map((feed) => feed.position[0]), ...plan.flatMap(([x1, , x2]) => [x1, x2])];
    const zs = [...floor.map((feed) => feed.position[2]), ...plan.flatMap(([, z1, , z2]) => [z1, z2])];
    const minX = Math.min(...xs) - 3;
    const minZ = Math.min(...zs) - 3;
    const spanX = Math.max(...xs) + 3 - minX;
    const spanZ = Math.max(...zs) + 3 - minZ;
    const scale = Math.min((width - 10) / spanX, (height - 10) / spanZ);
    const px = (value: number) => x + (width - spanX * scale) / 2 + (value - minX) * scale;
    const py = (value: number) => y + (height - spanZ * scale) / 2 + (value - minZ) * scale;
    ctx.fillStyle = '#e8ecde';
    ctx.fillText(floorNames[active.floor] ?? '', x, y - 10);
    ctx.strokeStyle = '#506c61';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [x1, z1, x2, z2] of plan) {
      ctx.moveTo(px(x1), py(z1));
      ctx.lineTo(px(x2), py(z2));
    }
    ctx.stroke();
    for (const feed of floor) {
      const fx = px(feed.position[0]);
      const fy = py(feed.position[2]);
      const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(
        new THREE.Quaternion().fromArray(feed.rotation),
      );
      ctx.fillStyle = ctx.strokeStyle = feed === active ? '#d9f58c' : '#93aaa0';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + direction.x * 11, fy + direction.z * 11);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, fy, feed === active ? 5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  cycle(): void {
    if (this.feeds.length) this.select((this.selected + 1) % this.feeds.length);
  }

  private select(index: number): void {
    this.selected = index;
    this.display.map = this.texture(index);
    this.title.update(this.channel);
    const ctx = this.mapCanvas.getContext('2d')!;
    ctx.fillStyle = '#101b19';
    ctx.fillRect(0, 0, 256, 256);
    ctx.font = '24px Segoe UI, sans-serif';
    this.drawFloor(ctx, index, 10, 39, 236, 207);
    this.mapTexture.needsUpdate = true;
  }

  update(
    elapsed: number,
    viewer: THREE.Vector3,
    head: THREE.Camera,
    night: boolean,
    phoneChannel: number | null,
    phone: THREE.Object3D,
    lightView: (position: THREE.Vector3) => void,
  ): void {
    this.monitor.getWorldPosition(this.position);
    const requested = new Set<number>();
    if (viewer.distanceToSquared(this.position) <= 16) requested.add(this.selected);
    if (phoneChannel !== null) requested.add(phoneChannel);
    const due = [...requested].filter(
      (index) => this.streams[index] && elapsed >= this.streams[index].nextFrame,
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
        const feed = this.feeds[index];
        this.camera.position.fromArray(feed.position);
        this.camera.quaternion.fromArray(feed.rotation);
        // Keep the lens direction from Blender and use the school's vertical axis for roll.
        this.camera.getWorldDirection(this.direction);
        this.camera.lookAt(this.direction.add(this.camera.position));
        this.camera.fov = feed.fov;
        this.camera.updateProjectionMatrix();
        lightView(this.camera.position);
        renderer.setRenderTarget(stream.target);
        renderer.render(this.scene, this.camera);
        stream.nextFrame = elapsed + feedInterval;
        this.frames++;
      }
    } finally {
      lightView(viewer);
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
