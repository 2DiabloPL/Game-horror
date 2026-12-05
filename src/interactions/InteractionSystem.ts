import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import { isCable, socketKind } from './CableConnection';
import type { SchoolItem } from './SchoolItem';

/** Najbliższa przeszkoda zasłania przedmiot tak samo jak w oryginalnej grze. */
export class InteractionSystem {
  private ray = new THREE.Raycaster();
  constructor(private world: SchoolWorld) {
    this.ray.far = 2.5;
  }

  aim(source: THREE.Object3D, held: SchoolItem | null = null): SchoolItem | null {
    source.updateWorldMatrix(true, false);
    this.ray.set(
      source.getWorldPosition(new THREE.Vector3()),
      source.getWorldDirection(new THREE.Vector3()).negate(),
    );
    // Obiekty kamery patrzą w -Z; zwykły Object3D zwraca kierunek +Z.
    if (source instanceof THREE.Camera) this.ray.ray.direction.negate();
    this.ray.far = 2.5;
    const hit = this.ray.intersectObjects(this.world.activeSolids(), false)[0];
    if (isCable(held)) {
      let best = Infinity,
        target: SchoolItem | null = null;
      for (const socket of this.world.items) {
        if (!socket.socket || !socket.visible || socket.kind !== socketKind(held))
          continue;
        const offset = socket.position.sub(this.ray.ray.origin),
          along = offset.dot(this.ray.ray.direction);
        if (along < 0.05 || along > 2.5 || (hit && along > hit.distance + 0.16)) continue;
        const miss = offset.addScaledVector(this.ray.ray.direction, -along).length();
        if (miss > 0.16) continue;
        const score = miss + along * 0.002;
        if (score < best) {
          best = score;
          target = socket;
        }
      }
      if (target) return target;
    }
    if (!hit) return null;
    const chair = this.world.scene.objects.get('school:School Assets / Student Chair.003');
    if (chair && this.world.belongsTo(hit.object, chair)) return this.world.item('seat');
    return (
      this.world.items.find(
        (item) => item.kind !== 'serviceDoor' && item.visible && this.world.belongsTo(hit.object, item.object),
      ) ?? null
    );
  }

  near(grip: THREE.Object3D): SchoolItem | null {
    const position = grip.getWorldPosition(new THREE.Vector3());
    let best = 0.18;
    let nearest: SchoolItem | null = null;
    for (const item of this.world.items) {
      if (
        item.kind === 'serviceDoor' ||
        !item.visible ||
        item.socket ||
        item.connected ||
        item.holder !== null ||
        (item.kind === 'radio' && item.object.parent === grip)
      )
        continue;
      const distance = item.position.distanceTo(position);
      if (distance < best) {
        nearest = item;
        best = distance;
      }
    }
    return nearest;
  }
}
