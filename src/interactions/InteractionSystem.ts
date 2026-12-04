import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolItem } from './SchoolItem';

/** Najbliższa przeszkoda zasłania przedmiot tak samo jak w oryginalnej grze. */
export class InteractionSystem {
  private ray = new THREE.Raycaster();
  constructor(private world: SchoolWorld) {
    this.ray.far = 2.5;
  }

  aim(source: THREE.Object3D): SchoolItem | null {
    source.updateWorldMatrix(true, false);
    this.ray.set(
      source.getWorldPosition(new THREE.Vector3()),
      source.getWorldDirection(new THREE.Vector3()).negate(),
    );
    // Obiekty kamery patrzą w -Z; zwykły Object3D zwraca kierunek +Z.
    if (source instanceof THREE.Camera) this.ray.ray.direction.negate();
    const hit = this.ray.intersectObjects(this.world.activeSolids(), false)[0];
    if (!hit) return null;
    return (
      this.world.items.find(
        (item) => item.visible && this.world.belongsTo(hit.object, item.object),
      ) ?? null
    );
  }

  near(grip: THREE.Object3D): SchoolItem | null {
    const position = grip.getWorldPosition(new THREE.Vector3());
    let best = 0.18;
    let nearest: SchoolItem | null = null;
    for (const item of this.world.items) {
      if (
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
