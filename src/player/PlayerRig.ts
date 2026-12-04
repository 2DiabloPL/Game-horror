import * as THREE from 'three';
import { PlayerMovement } from './PlayerMovement';
import type { SchoolWorld } from '../world/SchoolWorld';

export class PlayerRig {
  readonly standingEyeHeight = 1.5;
  readonly root = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 180);
  readonly movement: PlayerMovement;
  seated = false;
  private startPosition: THREE.Vector3;
  private startRotation: THREE.Quaternion;

  constructor(
    private world: SchoolWorld,
    scene: THREE.Scene,
  ) {
    this.movement = new PlayerMovement(world);
    this.startPosition = world.ref('Player').getWorldPosition(new THREE.Vector3());
    this.startRotation = world.ref('Player').getWorldQuaternion(new THREE.Quaternion());
    this.root.add(this.camera);
    scene.add(this.root);
    this.reset();
  }

  update(
    x: number,
    y: number,
    dt: number,
    xr: boolean,
    blocked: boolean,
    sprint = false,
  ): void {
    if (this.seated || blocked) return;
    const forward = this.camera.getWorldDirection(new THREE.Vector3());
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
    const direction = forward.multiplyScalar(-y).addScaledVector(right, x);
    if (direction.length() > 1) direction.normalize();
    direction.multiplyScalar(xr ? 1.7 : 3.6 * (sprint ? 3 : 1));
    const headOffset = xr
      ? this.camera.getWorldPosition(new THREE.Vector3()).sub(this.root.position)
      : new THREE.Vector3();
    headOffset.y = 0;
    this.movement.move(direction, dt, headOffset);
    this.root.position.copy(this.movement.position);
  }

  /** Skok gracza; siedząc nie można skakać. Zwraca true, gdy skok się rozpoczął. */
  jump(): boolean {
    if (this.seated) return false;
    return this.movement.jump();
  }

  snapTurn(angle: number, head: THREE.Object3D): void {
    const before = head.getWorldPosition(new THREE.Vector3());
    const offset = before
      .clone()
      .sub(this.root.position)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    this.root.rotation.y += angle;
    this.movement.position.x += before.x - this.root.position.x - offset.x;
    this.movement.position.z += before.z - this.root.position.z - offset.z;
    this.root.position.copy(this.movement.position);
  }

  sit(xr: boolean): void {
    this.seated = true;
    this.moveHeadTo(
      this.world.ref('SeatAnchor').getWorldPosition(new THREE.Vector3()),
      xr,
    );
    if (!xr) {
      this.camera.position.y = 1.18;
      this.camera.quaternion.copy(
        this.world.ref('SeatAnchor').getWorldQuaternion(new THREE.Quaternion()),
      );
      this.root.quaternion.identity();
    }
  }

  stand(xr: boolean): void {
    this.seated = false;
    this.moveHeadTo(
      this.world.ref('StandAnchor').getWorldPosition(new THREE.Vector3()),
      xr,
    );
    if (!xr) this.camera.position.y = this.standingEyeHeight;
  }

  private moveHeadTo(position: THREE.Vector3, xr: boolean): void {
    if (xr) {
      const offset = this.camera
        .getWorldPosition(new THREE.Vector3())
        .sub(this.root.position);
      position.x -= offset.x;
      position.z -= offset.z;
    }
    this.movement.place(position);
    this.root.position.copy(position);
    this.root.updateMatrixWorld(true);
  }

  setVR(active: boolean): void {
    const heading = new THREE.Euler().setFromQuaternion(
      this.camera.getWorldQuaternion(new THREE.Quaternion()),
      'YXZ',
    );
    this.camera.position.set(0, active ? 0 : this.seated ? 1.18 : this.standingEyeHeight, 0);
    this.root.rotation.set(0, active ? heading.y : 0, 0);
    if (active) this.camera.quaternion.identity();
    else
      this.camera.rotation.set(
        THREE.MathUtils.clamp(heading.x, -1.4, 1.4),
        heading.y,
        0,
        'YXZ',
      );
  }

  /** Kamera w samochodzie: gracz siedzi na miejscu kierowcy. */
  setDriverView(carPosition: THREE.Vector3, carRotation: THREE.Quaternion): void {
    this.root.position.copy(carPosition);
    this.root.quaternion.copy(carRotation);
    this.camera.position.set(0.42, 1.14, 0.12);
    this.camera.quaternion.identity();
  }

  /** Kamera finału: ustawiona na zewnątrz, patrzy na wskazany punkt. */
  setCinematic(position: THREE.Vector3, target: THREE.Vector3): void {
    this.seated = false;
    this.root.quaternion.identity();
    this.root.position.copy(position);
    this.camera.position.set(0, 0, 0);
    this.root.updateMatrixWorld(true);
    this.camera.lookAt(target);
  }

  reset(xr = false): void {
    this.seated = false;
    this.movement.place(this.startPosition);
    this.root.position.copy(this.startPosition);
    this.root.quaternion.identity();
    this.camera.position.set(0, xr ? 0 : this.standingEyeHeight, 0);
    if (xr) {
      this.root.quaternion.copy(this.startRotation);
      this.camera.quaternion.identity();
    } else this.camera.quaternion.copy(this.startRotation);
  }
}
