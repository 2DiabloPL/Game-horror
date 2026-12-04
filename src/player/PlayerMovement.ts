import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';

/** Ruch kapsuły: poziomy ruch, małe stopnie, skok i grawitacja są liczone osobno. */
export class PlayerMovement {
  readonly position = new THREE.Vector3();
  private verticalSpeed = 0;
  private ray = new THREE.Raycaster();
  readonly radius = 0.22;
  readonly stepHeight = 0.26;
  /** Prędkość pionowa skoku; grawitacja 12 m/s² daje skok o ok. 1,3 m. */
  readonly jumpSpeed = 5.6;
  grounded = false;

  constructor(private world: SchoolWorld) {}

  /** Skok działa tylko z podłogi, więc w powietrzu nie ma podwójnego skoku. */
  jump(): boolean {
    if (!this.grounded) return false;
    this.verticalSpeed = this.jumpSpeed;
    this.grounded = false;
    return true;
  }

  move(direction: THREE.Vector3, dt: number, headOffset = new THREE.Vector3()): void {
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
    if (
      this.verticalSpeed <= 0 &&
      height !== null &&
      height <= this.position.y + this.stepHeight &&
      height >= this.position.y - 0.25
    ) {
      this.position.y = height;
      this.verticalSpeed = 0;
      this.grounded = true;
    } else {
      this.verticalSpeed = Math.max(-15, this.verticalSpeed - 12 * dt);
      const next = this.position.y + this.verticalSpeed * dt;
      if (height !== null && next <= height) {
        this.position.y = height;
        this.verticalSpeed = 0;
        this.grounded = true;
      } else {
        this.position.y = next;
        this.grounded = false;
      }
    }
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
    for (const height of [this.stepHeight + 0.02, 0.9, 1.5]) {
      const origin = this.position
        .clone()
        .add(headOffset)
        .add(new THREE.Vector3(0, height, 0));
      this.ray.set(origin, direction);
      const hit = this.ray.intersectObjects(solids, false)[0];
      if (hit) {
        const hinge = hit.object.userData.colliderOwner?.parent;
        if (hinge?.userData.classroomDoor && hinge.rotation.y === 0) {
          hinge.rotation.y = Math.PI / 2;
          hinge.updateWorldMatrix(true, true);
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
    this.grounded = false;
  }
}
