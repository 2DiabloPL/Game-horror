import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';

/** Ruch kapsuły: poziomy ruch, małe stopnie i grawitacja są liczone osobno. */
export class PlayerMovement {
  readonly position = new THREE.Vector3();
  private verticalSpeed = 0;
  private jumping = false;
  private ray = new THREE.Raycaster();
  readonly radius = 0.22;
  readonly stepHeight = 0.26;

  constructor(private world: SchoolWorld) {}

  move(direction: THREE.Vector3, dt: number, headOffset = new THREE.Vector3()): void {
    // Bound each collision step so sprinting still follows short stair treads.
    const steps = Math.max(
      1,
      Math.ceil((direction.length() * dt) / 0.1),
      Math.ceil(dt / (1 / 60)),
    );
    for (let i = 0; i < steps; i++) this.moveStep(direction, dt / steps, headOffset);
  }

  private moveStep(
    direction: THREE.Vector3,
    dt: number,
    headOffset: THREE.Vector3,
  ): void {
    const solids = this.world.activeSolids();
    const distance = direction.length() * dt;
    if (distance > 0) {
      const delta = direction.clone().multiplyScalar(dt);
      if (this.canMove(delta, solids, headOffset)) this.position.add(delta);
      else {
        const x = new THREE.Vector3(delta.x, 0, 0);
        const z = new THREE.Vector3(0, 0, delta.z);
        if (this.canMove(x, solids, headOffset)) this.position.add(x);
        if (this.canMove(z, solids, headOffset)) this.position.add(z);
      }
    }
    const height = this.groundHeight(this.position.clone().add(headOffset), solids);
    if (this.jumping) {
      this.advanceJump(dt, height, solids, headOffset);
      return;
    }
    if (
      height !== null &&
      height <= this.position.y + this.stepHeight &&
      height >= this.position.y - 0.25
    ) {
      this.position.y = height;
      this.verticalSpeed = 0;
    } else {
      this.verticalSpeed = Math.max(-15, this.verticalSpeed - 12 * dt);
      const next = this.position.y + this.verticalSpeed * dt;
      if (height !== null && next <= height) {
        this.position.y = height;
        this.verticalSpeed = 0;
      } else this.position.y = next;
    }
  }

  jump(headOffset = new THREE.Vector3()): void {
    if (this.jumping || this.verticalSpeed < 0) return;
    const floor = this.groundHeight(this.position.clone().add(headOffset));
    if (floor === null || Math.abs(floor - this.position.y) > 0.06) return;
    this.jumping = true;
    this.verticalSpeed = 4.2;
  }

  private advanceJump(
    dt: number,
    floor: number | null,
    solids: THREE.Mesh[],
    headOffset: THREE.Vector3,
  ): void {
    const speed = this.verticalSpeed;
    this.verticalSpeed = Math.max(-15, speed - 12 * dt);
    const distance = ((speed + this.verticalSpeed) / 2) * dt;
    if (distance > 0) {
      const up = new THREE.Vector3(0, 1, 0);
      const head = this.position.clone().add(headOffset).addScaledVector(up, 1.5);
      this.ray.far = distance + 0.02;
      for (const [x, z] of [
        [0, 0],
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const origin = head
          .clone()
          .add(new THREE.Vector3(x * this.radius, 0, z * this.radius));
        this.ray.set(origin, up);
        const hit = this.ray.intersectObjects(solids, false)[0];
        if (hit) this.ray.far = hit.distance;
      }
      if (this.ray.far < distance + 0.02) {
        this.position.y += Math.max(0, this.ray.far - 0.02);
        this.verticalSpeed = 0;
      } else this.position.y += distance;
      return;
    }
    const next = this.position.y + distance;
    if (floor !== null && floor <= this.position.y + 0.02 && next <= floor) {
      this.position.y = floor;
      this.verticalSpeed = 0;
      this.jumping = false;
    } else this.position.y = next;
  }

  private canMove(
    delta: THREE.Vector3,
    solids: THREE.Mesh[],
    headOffset: THREE.Vector3,
  ): boolean {
    if (delta.lengthSq() < 0.0000001) return true;
    const direction = delta.clone().normalize();
    this.ray.far = delta.length() + this.radius;
    // The lowest ray must sit just above allowed steps, or a 30cm shelf
    // plinth can pass below it and snap the feet into the shelving.
    for (const height of [this.jumping ? 0.02 : this.stepHeight + 0.02, 0.9, 1.5]) {
      const origin = this.position
        .clone()
        .add(headOffset)
        .add(new THREE.Vector3(0, height, 0));
      this.ray.set(origin, direction);
      const hit = this.ray.intersectObjects(solids, false)[0];
      if (hit) {
        if (!this.jumping && height === this.stepHeight + 0.02) {
          const floor = this.groundHeight(
            this.position.clone().add(headOffset).add(delta),
            solids,
          );
          this.ray.far = delta.length() + this.radius;
          if (
            floor !== null &&
            floor > this.position.y + 0.01 &&
            floor <= this.position.y + this.stepHeight
          )
            continue;
        }
        return false;
      }
    }
    return true;
  }

  groundHeight(
    position: THREE.Vector3,
    solids = this.world.activeSolids(),
  ): number | null {
    this.ray.set(
      position.clone().add(new THREE.Vector3(0, this.stepHeight + 0.04, 0)),
      new THREE.Vector3(0, -1, 0),
    );
    this.ray.far = 3;
    const hits = this.ray.intersectObjects(solids, false);
    for (const hit of hits) {
      if (!hit.face) continue;
      const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (normal.y > 0.55) return hit.point.y;
    }
    return null;
  }

  place(position: THREE.Vector3): void {
    this.position.copy(position);
    this.verticalSpeed = 0;
    this.jumping = false;
  }
}
