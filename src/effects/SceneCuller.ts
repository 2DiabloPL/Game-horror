import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';

interface Entry {
  mesh: THREE.Mesh;
  radius: number;
  center: THREE.Vector3;
  hidden: boolean;
}

/**
 * Odcina siatki, które mgła i tak całkowicie zasłania. Szkoła ma ~1,4 mln
 * trójkątów i ~3 tys. wywołań rysowania; w nocy, przy gęstej mgle, większość
 * kampusu jest poza zasięgiem widoku. Przeżywa przełączanie widoczności przez
 * grę: ukrywa wyłącznie to, co sam ukrył, i tylko to odkrywa.
 */
export class SceneCuller {
  enabled = true;
  hiddenCount = 0;
  private readonly entries: Entry[] = [];
  private readonly point = new THREE.Vector3();

  constructor(world: SchoolWorld) {
    const skip = new Set<THREE.Object3D>(world.items.map((item) => item.object));
    for (const character of world.scene.characters) skip.add(character.object);
    world.scene.root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (!mesh.visible || mesh.userData.colliderOwner || mesh.layers.mask !== 1) return;
      for (let parent: THREE.Object3D | null = mesh; parent; parent = parent.parent)
        if (skip.has(parent)) return;
      const geometry = mesh.geometry;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const sphere = geometry.boundingSphere;
      if (!sphere) return;
      this.entries.push({
        mesh,
        radius: sphere.radius,
        center: sphere.center.clone(),
        hidden: false,
      });
    });
  }

  get count(): number {
    return this.entries.length;
  }

  /** Ukrywa siatki dalsze niż `range` od `position` (liczone od krawędzi sfery otaczającej). */
  update(position: THREE.Vector3, range: number): void {
    if (!this.enabled) return;
    let hiddenCount = 0;
    for (const entry of this.entries) {
      const mesh = entry.mesh;
      this.point.copy(entry.center).applyMatrix4(mesh.matrixWorld);
      const radius = entry.radius * mesh.matrixWorld.getMaxScaleOnAxis();
      const hide = this.point.distanceTo(position) - radius > range;
      if (hide !== entry.hidden) {
        entry.hidden = hide;
        mesh.visible = !hide;
      }
      if (hide) hiddenCount++;
    }
    this.hiddenCount = hiddenCount;
  }

  /** Przywraca wszystko (np. dla edytora układu, który pokazuje całą scenę). */
  disable(): void {
    if (!this.enabled) return;
    this.enabled = false;
    for (const entry of this.entries)
      if (entry.hidden) {
        entry.hidden = false;
        entry.mesh.visible = true;
      }
    this.hiddenCount = 0;
  }

  enable(): void {
    this.enabled = true;
  }
}
