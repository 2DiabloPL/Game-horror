import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

export interface DesktopActions {
  interact(): void;
  primary(): void;
  drop(): void;
  flashlight(): void;
  phone(): void;
  radio(): void;
  jump(): void;
  menuChanged(): void;
}

export class DesktopInput {
  readonly controls: PointerLockControls;
  using = false;
  private keys = new Set<string>();
  private fallback = false;

  constructor(
    camera: THREE.Camera,
    private canvas: HTMLCanvasElement,
    private actions: DesktopActions,
  ) {
    this.controls = new PointerLockControls(camera, canvas);
    // Use one YXZ look path for pointer lock, keyboard and walk sway.
    this.controls.disconnect();
    const clear = () => {
      this.keys.clear();
      this.using = false;
      actions.drop();
    };
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== this.canvas) clear();
      actions.menuChanged();
    });
    document.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.mouseLook(camera, event);
    });
    document.addEventListener('pointerlockerror', () => {
      this.fallback = true;
      actions.menuChanged();
    });
    window.addEventListener('blur', () => {
      clear();
      this.pause();
    });
    window.addEventListener('keydown', (event) => {
      if (!this.active) return;
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'Space',
        ].includes(event.code)
      )
        event.preventDefault();
      this.keys.add(event.code);
      if (event.code === 'Escape') this.pause();
      if (event.repeat || !this.active) return;
      if (event.code === 'KeyE') actions.interact();
      if (event.code === 'KeyQ') actions.drop();
      if (event.code === 'KeyF') actions.flashlight();
      if (event.code === 'KeyT') actions.phone();
      if (event.code === 'KeyR') actions.radio();
      if (event.code === 'Space') actions.jump();
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    canvas.addEventListener('mousedown', (event) => {
      if (!this.active) return;
      if (event.button === 0) {
        this.using = true;
        actions.primary();
      }
      if (event.button === 2) actions.drop();
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.using = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('mousemove', (event) => {
      if (!this.fallback || !(event.buttons & 4)) return;
      this.mouseLook(camera, event);
    });
  }

  get active(): boolean {
    return document.pointerLockElement === this.canvas || this.fallback;
  }
  get sprinting(): boolean {
    return this.active && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'));
  }
  get movement(): THREE.Vector2 {
    return new THREE.Vector2(
      Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA')),
      Number(this.keys.has('KeyS')) - Number(this.keys.has('KeyW')),
    );
  }

  update(dt: number, camera: THREE.Camera): void {
    if (!this.active) return;
    const yaw = Number(this.keys.has('ArrowLeft')) - Number(this.keys.has('ArrowRight'));
    const pitch = Number(this.keys.has('ArrowUp')) - Number(this.keys.has('ArrowDown'));
    this.look(camera, yaw * dt * 1.3, pitch * dt * 1.3);
  }

  private mouseLook(camera: THREE.Camera, event: MouseEvent): void {
    const limit = 80;
    const x = THREE.MathUtils.clamp(event.movementX, -limit, limit);
    const y = THREE.MathUtils.clamp(event.movementY, -limit, limit);
    this.look(camera, -x * 0.002, -y * 0.002);
  }

  private look(camera: THREE.Camera, yaw: number, pitch: number): void {
    const angles = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    angles.y += yaw;
    angles.x = THREE.MathUtils.clamp(angles.x + pitch, -1.4, 1.4);
    camera.quaternion.setFromEuler(angles);
  }

  start(withoutPointerLock = false): void {
    this.fallback = withoutPointerLock;
    if (!withoutPointerLock) this.controls.lock();
    this.actions.menuChanged();
  }

  pause(): void {
    this.keys.clear();
    this.using = false;
    this.fallback = false;
    this.controls.unlock();
    this.actions.drop();
    this.actions.menuChanged();
  }
}
