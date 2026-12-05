import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';

/** Outline of the player's assigned chair while it is the active objective. */
export class SeatHighlight {
  private readonly entries: { source: THREE.Mesh; line: THREE.LineSegments }[] = [];
  constructor(world: SchoolWorld, scene: THREE.Scene) {
    const chair = world.scene.objects.get('school:School Assets / Student Chair.003');
    const material = new THREE.LineBasicMaterial({ color: '#bceba1', transparent: true, opacity: .8, depthWrite: false, fog: false });
    chair?.traverse(part => {
      if (!(part instanceof THREE.Mesh) || part.userData.colliderOwner || !part.geometry) return;
      const line = new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry, 30), material);
      line.name = 'Cel: krzesło'; line.matrixAutoUpdate = false; line.frustumCulled = false;
      line.renderOrder = 2000; line.visible = false; scene.add(line);
      this.entries.push({ source: part, line });
    });
  }
  update(run: SchoolRun, enabled: boolean): void {
    const show = enabled && run.phase === 'morning' && run.phoneRead;
    for (const { source, line } of this.entries) {
      line.visible = show;
      if (show) { source.updateWorldMatrix(true, false); line.matrix.copy(source.matrixWorld); line.matrixWorldNeedsUpdate = true; }
    }
  }
}
