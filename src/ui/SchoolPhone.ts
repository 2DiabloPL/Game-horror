import * as THREE from 'three';
import type { SchoolMonitoring } from '../effects/SchoolMonitoring';
import type { SchoolItem } from '../interactions/SchoolItem';

/** A physical screen shared by desktop and VR; no floating world-label text. */
export class SchoolPhone {
  private amount = 0;
  private turn = 0;
  private readonly device = new THREE.Group();
  private hand = new THREE.Group();
  private legacyChildren: THREE.Object3D[];
  private readonly appCanvas = document.createElement('canvas');
  private readonly appTexture: THREE.CanvasTexture;
  private readonly cameraScreen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly video: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly pointer = new THREE.Raycaster();
  private channel: number | null = null;
  /** Jasność ekranu: w dzień zwykła, w nocy mocno przygaszona, żeby nie oślepiała w ciemnej szkole. */
  private brightness = 0.8;
  readonly screen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor(
    private item: SchoolItem,
    private camera: THREE.PerspectiveCamera,
    private monitoring: Pick<SchoolMonitoring, 'channels' | 'texture'> &
      Partial<Pick<SchoolMonitoring, 'drawFloor'>>,
  ) {
    this.legacyChildren = [...item.object.children];
    for (const child of this.legacyChildren) child.visible = false;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.124, 0.242, 0.014),
      new THREE.MeshStandardMaterial({
        color: '#181e22',
        roughness: 0.45,
        metalness: 0.3,
      }),
    );
    this.appCanvas.width = 1090;
    this.appCanvas.height = 560;
    this.appTexture = new THREE.CanvasTexture(this.appCanvas);
    this.appTexture.colorSpace = THREE.SRGBColorSpace;
    this.appTexture.anisotropy = 4;
    this.screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.112, 0.218),
      new THREE.MeshBasicMaterial({ map: this.drawSchedule(), toneMapped: false }),
    );
    this.screen.position.z = 0.0075;
    this.cameraScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.218, 0.112),
      new THREE.MeshBasicMaterial({ map: this.appTexture, toneMapped: false }),
    );
    this.cameraScreen.position.z = this.screen.position.z;
    this.cameraScreen.rotation.z = -Math.PI / 2;
    this.cameraScreen.visible = false;
    const videoWidth = 0.1776;
    this.video = new THREE.Mesh(
      new THREE.PlaneGeometry(videoWidth, (videoWidth * 9) / 16),
      new THREE.MeshBasicMaterial({ map: monitoring.texture(0), toneMapped: false }),
    );
    this.video.position.set(-0.017, -0.00275, 0.0002);
    this.cameraScreen.add(this.video);
    const speaker = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.002, 0.001),
      new THREE.MeshBasicMaterial({ color: '#778383' }),
    );
    speaker.position.set(0, 0.116, 0.008);
    const skin = new THREE.MeshStandardMaterial({ color: '#b78060', roughness: 0.85 });
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.035), skin);
    palm.position.set(0.025, -0.065, -0.022);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.045, 4, 8), skin);
    thumb.position.set(0.057, -0.045, 0.014);
    thumb.rotation.z = -0.3;
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.26, 10),
      new THREE.MeshStandardMaterial({ color: '#293b47', roughness: 0.95 }),
    );
    sleeve.position.set(0.045, -0.225, -0.02);
    sleeve.rotation.z = 0.12;
    this.hand.add(palm, thumb, sleeve);
    this.device.add(body, this.screen, this.cameraScreen, speaker);
    item.object.add(this.device, this.hand);
    item.object.visible = false;
  }

  private drawSchedule(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 560;
    canvas.height = 1090;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#e8ecde';
    ctx.fillRect(0, 0, 560, 1090);
    ctx.fillStyle = '#101b19';
    ctx.fillRect(0, 0, 560, 270);
    ctx.fillStyle = '#c8db95';
    ctx.font = '24px Segoe UI, sans-serif';
    ctx.fillText('DZIENNIK UCZNIA', 36, 55);
    ctx.fillStyle = '#e8ecde';
    ctx.font = 'bold 46px Segoe UI, sans-serif';
    ctx.fillText('Plan lekcji', 36, 125);
    ctx.font = '30px Segoe UI, sans-serif';
    ctx.fillText('Poniedziałek', 36, 185);
    ctx.fillStyle = '#b7c3ba';
    ctx.font = '24px Segoe UI, sans-serif';
    ctx.fillText('5 lekcji · sala 9', 36, 230);
    for (let i = 0; i < 5; i++) {
      const y = 300 + i * 126;
      ctx.fillStyle = i === 0 ? '#c8db95' : '#dce2d2';
      ctx.fillRect(24, y, 512, 108);
      ctx.fillStyle = '#101b19';
      ctx.font = 'bold 36px Segoe UI, sans-serif';
      ctx.fillText(String(i + 1).padStart(2, '0'), 42, y + 65);
      ctx.font = 'bold 30px Segoe UI, sans-serif';
      ctx.fillText('Matematyka', 114, y + 46);
      ctx.font = '24px Segoe UI, sans-serif';
      ctx.fillText('Sala 9 · parter', 114, y + 82);
    }
    ctx.fillStyle = '#101b19';
    ctx.fillRect(24, 950, 512, 82);
    ctx.fillStyle = '#e8ecde';
    ctx.font = 'bold 32px Segoe UI, sans-serif';
    ctx.fillText('Kamery dostępne w nocy', 46, 1002);
    ctx.fillStyle = '#101b19';
    ctx.fillRect(210, 1054, 140, 5);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  get viewingCameras(): boolean {
    return this.channel !== null;
  }

  get liveChannel(): number | null {
    return this.item.holder !== null && this.item.visible ? this.channel : null;
  }

  get inView(): boolean {
    return this.item.visible && (this.item.holder !== null || this.amount > 0);
  }

  advance(morning: boolean): void {
    if (morning || !this.monitoring.channels.length) return;
    const next = (this.channel ?? -1) + 1;
    const end = next >= this.monitoring.channels.length;
    this.show(end ? (morning ? null : 0) : next);
  }

  aimsAt(source: THREE.Object3D): boolean {
    if (this.item.holder === null || !this.item.visible) return false;
    const screen = this.viewingCameras ? this.cameraScreen : this.screen;
    screen.updateWorldMatrix(true, false);
    this.pointer.far = 0.75;
    this.pointer.set(
      source.getWorldPosition(new THREE.Vector3()),
      source.getWorldDirection(new THREE.Vector3()).negate(),
    );
    return this.pointer.intersectObject(screen, false).length > 0;
  }

  private show(channel: number | null): void {
    this.channel = channel;
    this.screen.visible = channel === null;
    this.cameraScreen.visible = channel !== null;
    if (channel === null) return;
    this.video.material.map = this.monitoring.texture(channel);
    const ctx = this.appCanvas.getContext('2d')!;
    ctx.fillStyle = '#101b19';
    ctx.fillRect(0, 0, 1090, 560);
    ctx.fillStyle = '#c8db95';
    ctx.font = 'bold 25px Segoe UI, sans-serif';
    ctx.fillText('● NA ŻYWO', 924, 29);
    ctx.fillStyle = '#e8ecde';
    ctx.fillText(this.monitoring.channels[channel], 16, 29);
    ctx.fillStyle = '#080e0c';
    ctx.fillRect(16, 44, 888, 500);
    ctx.font = '22px Segoe UI, sans-serif';
    this.monitoring.drawFloor?.(ctx, channel, 916, 92, 163, 385);
    ctx.fillStyle = '#e8ecde';
    ctx.font = '24px Segoe UI, sans-serif';
    ctx.fillText('DALEJ →', 936, 522);
    this.appTexture.needsUpdate = true;
  }

  private dim(dt: number, morning: boolean): void {
    this.brightness = THREE.MathUtils.damp(this.brightness, morning ? 0.8 : 0.34, 3, dt);
    // Lekko zielonkawy odcień, jak w chłodnym ekranie telefonu w ciemności.
    const b = this.brightness;
    for (const mesh of [this.screen, this.cameraScreen, this.video])
      mesh.material.color.setRGB(b * 0.93, b, b * 0.97);
  }

  update(dt: number, morning: boolean, xr: boolean, available = true): void {
    this.dim(dt > 0 ? dt : 1 / 60, morning);
    const held = this.item.holder !== null;
    this.hand.visible = !xr;
    if (!available) {
      this.amount = 0;
      this.item.object.visible = false;
      return;
    }
    if (morning && this.viewingCameras) this.show(null);
    if (!morning && !this.viewingCameras && this.monitoring.channels.length) this.show(0);
    this.turn = THREE.MathUtils.clamp(
      this.turn + ((this.viewingCameras ? 1 : -1) * dt) / 0.23,
      0,
      1,
    );
    const landscape = THREE.MathUtils.smoothstep(this.turn, 0, 1);
    this.device.rotation.z = (landscape * Math.PI) / 2;
    this.hand.position.x = landscape * 0.074;
    if (xr) {
      this.amount = 0;
      this.item.object.visible = true;
      if (held) return; // Physical VR grip is handled by GrabSystem.
    } else {
      this.amount = THREE.MathUtils.clamp(
        this.amount + ((held ? 1 : -1) * dt) / 0.32,
        0,
        1,
      );
      this.item.object.visible = this.amount > 0;
    }
    const t = THREE.MathUtils.smoothstep(this.amount, 0, 1);
    const cameraDepth = -Math.max(0.18, 0.32 / this.camera.aspect);
    const position = this.camera.localToWorld(
      new THREE.Vector3(
        THREE.MathUtils.lerp(0.28, 0.16 * (1 - landscape), t),
        THREE.MathUtils.lerp(-0.65, THREE.MathUtils.lerp(-0.105, -0.012, landscape), t),
        THREE.MathUtils.lerp(
          -0.2,
          THREE.MathUtils.lerp(-0.38, cameraDepth, landscape),
          t,
        ),
      ),
    );
    const rotation = this.camera
      .getWorldQuaternion(new THREE.Quaternion())
      .multiply(
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            (1 - t) * 0.5,
            -0.08 * t * (1 - landscape),
            -0.07 * t * (1 - landscape),
          ),
        ),
      );
    const parent = this.item.object.parent!;
    this.item.object.position.copy(parent.worldToLocal(position));
    this.item.object.quaternion.copy(
      parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(rotation),
    );
  }

  reset(): void {
    for (const child of this.legacyChildren) child.visible = false;
    this.amount = 0;
    this.turn = 0;
    this.device.rotation.z = 0;
    this.hand.position.x = 0;
    this.item.object.visible = false;
    this.show(null);
  }
}
