import * as THREE from 'three';
import type { SchoolMonitoring } from '../effects/SchoolMonitoring';
import type { SchoolItem } from '../interactions/SchoolItem';

/** A physical screen shared by desktop and VR; no floating world-label text. */
export class SchoolPhone {
  private amount = 0;
  private hand = new THREE.Group();
  private legacyChildren: THREE.Object3D[];
  private readonly schedule: THREE.CanvasTexture;
  private readonly appCanvas = document.createElement('canvas');
  private readonly appTexture: THREE.CanvasTexture;
  private readonly video: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly pointer = new THREE.Raycaster();
  private channel: number | null = null;
  readonly screen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor(
    private item: SchoolItem,
    private camera: THREE.Camera,
    private monitoring: Pick<SchoolMonitoring, 'channels' | 'texture'>,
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
    this.schedule = this.drawSchedule();
    this.appCanvas.width = 560;
    this.appCanvas.height = 1090;
    this.appTexture = new THREE.CanvasTexture(this.appCanvas);
    this.appTexture.colorSpace = THREE.SRGBColorSpace;
    this.appTexture.anisotropy = 4;
    this.screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.112, 0.218),
      new THREE.MeshBasicMaterial({ map: this.schedule, toneMapped: false }),
    );
    this.screen.position.z = 0.0075;
    this.video = new THREE.Mesh(
      new THREE.PlaneGeometry(0.1032, (0.1032 * 9) / 16),
      new THREE.MeshBasicMaterial({ map: monitoring.texture(0), toneMapped: false }),
    );
    this.video.position.set(0, 0.027, 0.0077);
    this.video.visible = false;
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
    item.object.add(body, this.screen, this.video, speaker, this.hand);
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
    ctx.fillText('5 lekcji · sala 204', 36, 230);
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
      ctx.fillText('Sala 204 · parter', 114, y + 82);
    }
    ctx.fillStyle = '#101b19';
    ctx.fillRect(24, 950, 512, 82);
    ctx.fillStyle = '#e8ecde';
    ctx.font = 'bold 32px Segoe UI, sans-serif';
    ctx.fillText('Otwórz kamery', 46, 1002);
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

  advance(morning: boolean): void {
    const next = (this.channel ?? -1) + 1;
    const end = next >= this.monitoring.channels.length;
    this.show(end ? (morning ? null : 0) : next);
  }

  aimsAt(source: THREE.Object3D): boolean {
    if (this.item.holder === null || !this.item.visible) return false;
    this.screen.updateWorldMatrix(true, false);
    this.pointer.far = 0.75;
    this.pointer.set(
      source.getWorldPosition(new THREE.Vector3()),
      source.getWorldDirection(new THREE.Vector3()).negate(),
    );
    return this.pointer.intersectObject(this.screen, false).length > 0;
  }

  private show(channel: number | null): void {
    this.channel = channel;
    this.screen.material.map = channel === null ? this.schedule : this.appTexture;
    this.video.visible = channel !== null;
    if (channel === null) return;
    this.video.material.map = this.monitoring.texture(channel);
    const ctx = this.appCanvas.getContext('2d')!;
    ctx.fillStyle = '#101b19';
    ctx.fillRect(0, 0, 560, 1090);
    ctx.fillStyle = '#c8db95';
    ctx.font = '28px Segoe UI, sans-serif';
    ctx.fillText('●  NA ŻYWO', 24, 70);
    ctx.fillStyle = '#e8ecde';
    ctx.font = 'bold 60px Segoe UI, sans-serif';
    ctx.fillText('Kamery', 24, 151);
    ctx.font = 'bold 33px Segoe UI, sans-serif';
    ctx.fillText(this.monitoring.channels[channel], 24, 220);
    ctx.fillStyle = '#080e0c';
    ctx.fillRect(22, 265, 516, 291);
    this.monitoring.channels.forEach((name, index) => {
      const active = channel === index;
      const y = 610 + index * 116;
      ctx.fillStyle = active ? '#c8db95' : '#263531';
      ctx.fillRect(24, y, 512, 98);
      ctx.fillStyle = active ? '#101b19' : '#e8ecde';
      ctx.font = 'bold 29px Segoe UI, sans-serif';
      ctx.fillText(`0${index + 1}   ${name}`, 44, y + 60);
    });
    ctx.fillStyle = '#e8ecde';
    ctx.font = '26px Segoe UI, sans-serif';
    ctx.fillText('Następny widok', 24, 1007);
    ctx.fillRect(210, 1054, 140, 5);
    this.appTexture.needsUpdate = true;
  }

  update(dt: number, morning: boolean, xr: boolean, available = true): void {
    const held = this.item.holder !== null;
    this.hand.visible = !xr;
    if (!available) {
      this.amount = 0;
      this.item.object.visible = false;
      return;
    }
    if (!morning && !this.viewingCameras) this.show(0);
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
    const position = this.camera.localToWorld(
      new THREE.Vector3(
        THREE.MathUtils.lerp(0.28, 0.16, t),
        THREE.MathUtils.lerp(-0.65, -0.105, t),
        THREE.MathUtils.lerp(-0.2, -0.38, t),
      ),
    );
    const rotation = this.camera
      .getWorldQuaternion(new THREE.Quaternion())
      .multiply(
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler((1 - t) * 0.5, -0.08 * t, -0.07 * t),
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
    this.item.object.visible = false;
    this.show(null);
  }
}
