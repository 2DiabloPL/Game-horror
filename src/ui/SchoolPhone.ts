import * as THREE from 'three';
import type { SchoolItem } from '../interactions/SchoolItem';

/** A physical screen shared by desktop and VR; no floating world-label text. */
export class SchoolPhone {
  private amount = 0;
  private hand = new THREE.Group();
  private legacyChildren: THREE.Object3D[];
  readonly screen: THREE.Mesh;

  constructor(
    private item: SchoolItem,
    private camera: THREE.Camera,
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
    const texture = this.drawSchedule();
    this.screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.112, 0.218),
      new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
    );
    this.screen.position.z = 0.0075;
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
    item.object.add(body, this.screen, speaker, this.hand);
    item.object.visible = false;
  }

  /**
   * Dzienniczek elektroniczny: dwie matmy na pierwszej i drugiej godzinie
   * (08:00 i 08:55), potem reszta poniedziałku.
   */
  private drawSchedule(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 560;
    canvas.height = 1090;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#e8ecde';
    ctx.fillRect(0, 0, 560, 1090);
    ctx.fillStyle = '#101b19';
    ctx.fillRect(0, 0, 560, 292);
    ctx.fillStyle = '#c8db95';
    ctx.font = '24px Segoe UI, sans-serif';
    ctx.fillText('DZIENNIK ELEKTRONICZNY', 36, 52);
    ctx.fillStyle = '#e8ecde';
    ctx.font = 'bold 44px Segoe UI, sans-serif';
    ctx.fillText('IX LO w Gdańsku', 36, 118);
    ctx.font = '28px Segoe UI, sans-serif';
    ctx.fillText('Poniedziałek, 3 grudnia', 36, 172);
    ctx.fillStyle = '#b7c3ba';
    ctx.font = '23px Segoe UI, sans-serif';
    ctx.fillText('Plan lekcji · sala 204', 36, 216);
    ctx.fillStyle = '#c8db95';
    ctx.font = 'bold 24px Segoe UI, sans-serif';
    ctx.fillText('Dwie matmy na start…', 36, 262);

    const lessons: [string, string, string][] = [
      ['08:00', 'Matematyka', 'sala 204'],
      ['08:55', 'Matematyka', 'sala 204'],
      ['09:50', 'Fizyka', 'sala 12'],
      ['10:45', 'Chemia', 'sala 7'],
      ['11:40', 'Polski', 'sala 4'],
    ];
    for (let i = 0; i < lessons.length; i++) {
      const [hour, subject, room] = lessons[i];
      const y = 318 + i * 130;
      ctx.fillStyle = i < 2 ? '#c8db95' : '#dce2d2';
      ctx.fillRect(24, y, 512, 112);
      ctx.fillStyle = '#101b19';
      ctx.font = 'bold 28px Segoe UI, sans-serif';
      ctx.fillText(hour, 40, y + 42);
      ctx.font = 'bold 32px Segoe UI, sans-serif';
      ctx.fillText(subject, 40, y + 82);
      ctx.font = '23px Segoe UI, sans-serif';
      ctx.fillText(room, 390, y + 82);
    }
    ctx.fillStyle = '#101b19';
    ctx.font = '24px Segoe UI, sans-serif';
    ctx.fillText('Nie zasypiaj na pierwszej…', 36, 1010);
    ctx.fillRect(210, 1054, 140, 5);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  update(dt: number, morning: boolean, xr: boolean): void {
    const held = this.item.holder !== null;
    this.hand.visible = !xr;
    if (!morning) {
      this.amount = 0;
      this.item.object.visible = false;
      return;
    }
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
  }
}
