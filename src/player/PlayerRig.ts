import * as THREE from 'three';
import { PlayerMovement } from './PlayerMovement';
import type { SchoolWorld } from '../world/SchoolWorld';
import { atmosphere } from '../effects/AtmosphereConfig';
import { walkSway } from './WalkSway';
import { PLAYER_ARRIVAL_POSITION } from '../game/Arrival';

export class PlayerRig {
  readonly standingEyeHeight = 1.5;
  readonly root = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 180);
  readonly movement: PlayerMovement;
  seated = false;
  private startPosition: THREE.Vector3;
  private startRotation: THREE.Quaternion;
  private gait = 0;
  private walkBlend = 0;
  private cameraDrift = new THREE.Vector3();
  private lastGroundY = 0;
  private landing = 0;
  private falling = false;

  constructor(
    private world: SchoolWorld,
    scene: THREE.Scene,
  ) {
    this.movement = new PlayerMovement(world);
    this.startPosition = PLAYER_ARRIVAL_POSITION.clone();
    this.startRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    this.root.add(this.camera);
    this.camera.layers.enable(4);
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
    this.movement.move(direction, dt, this.headOffset(xr));
    this.root.position.copy(this.movement.position);
    if (!xr) {
      const moving = Math.hypot(x, y) > 0.1;
      if (moving) this.gait += dt * (sprint ? 15 : 10);
      const base = this.standingEyeHeight;
      if (this.root.position.y < this.lastGroundY - .003) this.falling = true;
      else if (this.falling && this.root.position.y >= this.lastGroundY - .003) {
        this.landing = atmosphere.landing;
        this.falling = false;
      }
      this.lastGroundY = this.root.position.y;
      this.landing *= Math.exp(-dt * 13);
      this.cameraDrift.x = THREE.MathUtils.damp(this.cameraDrift.x, moving ? x * atmosphere.sway : 0, 7, dt);
      this.cameraDrift.z = THREE.MathUtils.damp(this.cameraDrift.z, moving ? -atmosphere.sway : 0, 7, dt);
      this.walkBlend = THREE.MathUtils.damp(this.walkBlend, moving ? 1 : 0, 8, dt);
      const sway = walkSway(this.gait, this.walkBlend, sprint);
      // Przesunięcie w bok liczone względem kierunku patrzenia, a przechył bezwzględnie
      // (nadpisuje poprzedni), żeby nie narastał razem z obrotem myszą.
      const angles = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      if (Math.abs(angles.z - sway.roll) > 1e-6) {
        angles.z = sway.roll;
        this.camera.quaternion.setFromEuler(angles);
      }
      this.camera.position.set(
        this.cameraDrift.x + Math.cos(angles.y) * sway.side,
        base + sway.bob + Math.sin(this.gait * .18) * atmosphere.breathing - this.landing,
        this.cameraDrift.z - Math.sin(angles.y) * sway.side,
      );
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68 + (sprint && moving ? atmosphere.sprintFov : 0), 5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  jump(xr: boolean): void {
    if (!this.seated) this.movement.jump(this.headOffset(xr));
  }

  private headOffset(xr: boolean): THREE.Vector3 {
    const offset = xr
      ? this.camera.getWorldPosition(new THREE.Vector3()).sub(this.root.position)
      : new THREE.Vector3();
    offset.y = 0;
    return offset;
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
    this.camera.position.set(
      0,
      active ? 0 : this.seated ? 1.18 : this.standingEyeHeight,
      0,
    );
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

  reset(xr = false): void {
    this.seated = false;
    this.movement.place(this.startPosition);
    this.root.position.copy(this.startPosition);
    this.root.quaternion.identity();
    this.camera.position.set(0, xr ? 0 : this.standingEyeHeight, 0);
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();
    this.cameraDrift.set(0, 0, 0);
    this.gait = 0;
    this.walkBlend = 0;
    this.falling = false;
    this.lastGroundY = this.root.position.y;
    if (xr) {
      this.root.quaternion.copy(this.startRotation);
      this.camera.quaternion.identity();
    } else this.camera.quaternion.copy(this.startRotation);
  }
}
