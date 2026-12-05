import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';

/** Motion of the original Blender generator parts, in their authored axes. */
export class GeneratorMotion {
  private readonly pistons: { object: THREE.Object3D; home: THREE.Vector3; stroke: THREE.Vector3; side: number }[] = [];
  private readonly flywheel?: THREE.Object3D;
  private readonly flywheelHome?: THREE.Quaternion;
  private time = 0;
  private phase = 0;

  constructor(world: SchoolWorld) {
    world.scene.root.updateMatrixWorld(true);
    for (let i = 1; i <= 4; i++) {
      const object = world.scene.objects.get(`school:School Assets / Piston ${i}`);
      if (!object?.parent) continue;
      const origin = object.getWorldPosition(new THREE.Vector3());
      // Blender local Z is local Y after the Blender-to-Three.js basis conversion.
      const direction = new THREE.Vector3(0, 1, 0).transformDirection(object.matrixWorld);
      const endpoint = object.parent.worldToLocal(origin.clone().addScaledVector(direction, .1));
      const start = object.parent.worldToLocal(origin.clone());
      this.pistons.push({ object, home: object.position.clone(), stroke: endpoint.sub(start), side: i <= 2 ? 1 : -1 });
    }
    this.flywheel = world.scene.objects.get('school:School Assets / FlyWheel');
    this.flywheelHome = this.flywheel?.quaternion.clone();
  }
  update(dt: number, powered: boolean): void {
    if (!powered || dt <= 0) return;
    this.time += dt;
    const ramp = THREE.MathUtils.smoothstep(this.time, 0, 2);
    this.phase += 10 * ramp * dt;
    const displacement = Math.sin(this.phase) * .5;
    for (const { object, home, stroke, side } of this.pistons)
      object.position.copy(home).addScaledVector(stroke, displacement * side);
    if (this.flywheel && this.flywheelHome)
      this.flywheel.quaternion.copy(this.flywheelHome).multiply(
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.phase),
      );
  }
  reset(): void {
    this.time = 0; this.phase = 0;
    for (const { object, home } of this.pistons) object.position.copy(home);
    if (this.flywheel && this.flywheelHome) this.flywheel.quaternion.copy(this.flywheelHome);
  }
}
