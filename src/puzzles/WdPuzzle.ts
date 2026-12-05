import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';

export class WdPuzzle {
  readonly gears: THREE.Object3D[];
  private ray = new THREE.Raycaster();
  private lastVrSpray = -Infinity;
  private readonly outlines: THREE.LineSegments[] = [];
  constructor(private world: SchoolWorld, private getRun: () => SchoolRun, private notify: (message: string) => void) {
    this.gears = Array.from({ length: 6 }, (_, i) => world.get(`school:School Assets / Gear ${i + 1}`));
    this.gears.forEach((gear, index) => {
      const meshes: THREE.Mesh[] = [];
      gear.traverse(part => { if (part instanceof THREE.Mesh && part.geometry) meshes.push(part); });
      for (const mesh of meshes) {
        const outline = new THREE.LineSegments(
          new THREE.EdgesGeometry(mesh.geometry, 30),
          new THREE.LineBasicMaterial({ color: '#91d9ee', transparent: true, opacity: 0.65, depthWrite: false }),
        );
        outline.name = 'WD-09 gear highlight';
        outline.userData.gearIndex = index;
        outline.scale.setScalar(1.015);
        mesh.add(outline);
        this.outlines.push(outline);
      }
    });
    const can = new THREE.Group();
    can.position.set(-17.5, 3.48, -36.8);
    if (!world.equipModel('wd09', can, 0.24)) {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .2, 16), new THREE.MeshStandardMaterial({ color: 0x174b99 }));
      can.add(body);
    }
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(.12,.25,.12), new THREE.MeshBasicMaterial({ visible: false }));
    world.addItem('wd09', can, hitbox);
    world.scene.root.updateMatrixWorld(true);
  }
  update(): void {
    const run = this.getRun();
    for (const outline of this.outlines)
      outline.visible = run.phase === 'generator' && !run.isGearOiled(outline.userData.gearIndex);
  }
  reset(): void { this.lastVrSpray = -Infinity; this.update(); }
  sprayNear(grip: THREE.Object3D, elapsed: number): void {
    if (elapsed - this.lastVrSpray < 0.6) return;
    const position = grip.getWorldPosition(new THREE.Vector3());
    const index = this.gears.findIndex(gear => gear.getWorldPosition(new THREE.Vector3()).distanceTo(position) < 0.35);
    if (index < 0 || !this.getRun().oilGear(index)) return;
    this.lastVrSpray = elapsed;
    this.update();
    const run = this.getRun();
    this.notify(run.basementDoorUnlocked ? 'Wszystkie koła nasmarowane. Drzwi działają!' : `Nasmarowano koło ${run.oiledGearCount}/6.`);
  }
  spray(source: THREE.Object3D): boolean {
    source.updateWorldMatrix(true, false);
    const origin = source.getWorldPosition(new THREE.Vector3());
    const direction = source.getWorldDirection(new THREE.Vector3());
    if (!(source instanceof THREE.Camera)) direction.negate();
    this.ray.set(origin, direction);
    let target = -1, best = Infinity;
    for (let i = 0; i < this.gears.length; i++) {
      const center = this.gears[i].getWorldPosition(new THREE.Vector3());
      const along = center.clone().sub(origin).dot(direction);
      if (along < 0 || along > 2.5) continue;
      const miss = this.ray.ray.distanceToPoint(center);
      if (miss < 0.32 && along < best) { target = i; best = along; }
    }
    if (target < 0) { this.notify('Wyceluj WD-09 w koło zębate przy drzwiach.'); return false; }
    if (!this.getRun().oilGear(target)) { this.notify('To koło jest już nasmarowane.'); return false; }
    this.update();
    const run = this.getRun();
    this.notify(run.basementDoorUnlocked ? 'Wszystkie koła nasmarowane. Drzwi działają!' : `Nasmarowano koło ${run.oiledGearCount}/6.`);
    return true;
  }
}
