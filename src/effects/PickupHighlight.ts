import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';

/** Outlines of the two items on the teacher's desk while they can be collected. */
export class PickupHighlight {
  private entries: { kind: 'flashlight' | 'radio'; source: THREE.Mesh; line: THREE.LineSegments }[] = [];
  constructor(private world: SchoolWorld, scene: THREE.Scene) {
    const material = new THREE.LineBasicMaterial({ color: '#bceba1', transparent: true, opacity: .8, depthTest: false, depthWrite: false, fog: false });
    for (const kind of ['flashlight', 'radio'] as const) {
      const item = world.item(kind);
      item.object.traverse(part => {
        if (!(part instanceof THREE.Mesh) || part.userData.colliderOwner || !part.geometry || !part.visible) return;
        const line = new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry, 30), material);
        line.name = `Podnieś: ${kind}`; line.matrixAutoUpdate = false; line.frustumCulled = false;
        line.renderOrder = 2000; line.visible = false; scene.add(line);
        this.entries.push({ kind, source: part, line });
      });
    }
  }
  update(run: SchoolRun, radioTaken: boolean, enabled: boolean): void {
    for (const entry of this.entries) {
      const item = this.world.item(entry.kind);
      const night = !['morning', 'blackout', 'complete'].includes(run.phase);
      entry.line.visible = enabled && night && item.visible &&
        (entry.kind === 'flashlight' ? !run.flashlightTaken : !radioTaken);
      if (!entry.line.visible) continue;
      entry.source.updateWorldMatrix(true, false);
      entry.line.matrix.copy(entry.source.matrixWorld);
      entry.line.matrixWorldNeedsUpdate = true;
    }
  }
}
