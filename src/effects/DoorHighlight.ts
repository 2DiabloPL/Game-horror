import * as THREE from 'three';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolWorld } from '../world/SchoolWorld';

export type DoorGoal = 'classroom' | 'room12' | 'basement' | 'office' | 'lever' | 'exit' | null;

/** Select the next door only when the current task actually requires one. */
export function nextDoorGoal(run: SchoolRun, feet: THREE.Vector3, holdingWd: boolean): DoorGoal {
  const insideClassroom = feet.x >= 9 && feet.x <= 17 && feet.z >= -39.5 && feet.z <= -32;
  const insideOffice = feet.x > 31.7 && Math.hypot(feet.x - 33.83, feet.z - 14.29) < 3;
  if (run.phase === 'morning') return run.phoneRead && !insideClassroom ? 'classroom' : null;
  if (run.phase === 'night') return run.flashlightTaken ? 'exit' : null;
  if (run.phase === 'generator') {
    if (!run.basementDoorUnlocked) {
      if (holdingWd || !run.basementDoorInvestigated) return 'basement';
      const insideRoom12 = feet.x > -22 && feet.x < -15 && feet.z > -38.5 && feet.z < -34;
      return insideRoom12 ? null : 'room12';
    }
    return feet.y > 2.5 || feet.x < -9.5 ? 'basement' : null;
  }
  if (run.phase === 'terminal') return insideOffice ? null : 'office';
  if (run.phase === 'escape') return run.doorOpen ? 'exit' : insideOffice ? 'lever' : 'office';
  return null;
}

const doorObjects: Record<Exclude<DoorGoal, null>, string[]> = {
  classroom: ['school:School Assets / Wooden Door.042'],
  room12: ['school:School Assets / Wooden Door.046'],
  basement: ['school:School Assets / Big Door Main'],
  office: ['school:School Assets / Wooden Door.003'],
  lever: [],
  exit: ['school:School Assets / Left Door', 'school:School Assets / Right Door'],
};

export class DoorHighlight {
  private readonly outlines = new Map<Exclude<DoorGoal, null>, { source: THREE.Mesh; line: THREE.LineSegments }[]>();
  private readonly material = new THREE.LineBasicMaterial({
    color: '#bceba1', transparent: true, opacity: .8,
    depthTest: false, depthWrite: false, fog: false,
  });

  constructor(world: SchoolWorld, scene: THREE.Scene) {
    for (const [goal, ids] of Object.entries(doorObjects) as [Exclude<DoorGoal, null>, string[]][]) {
      const entries: { source: THREE.Mesh; line: THREE.LineSegments }[] = [];
      for (const id of ids) {
        const door = world.scene.objects.get(id);
        door?.traverse(part => {
          if (!(part instanceof THREE.Mesh) || part.userData.colliderOwner || !part.geometry) return;
          for (let parent: THREE.Object3D | null = part; parent && parent !== door; parent = parent.parent)
            if (/^School Assets \/ Gear [1-6]$/.test(parent.name)) return;
          const line = new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry, 30), this.material);
          line.name = `Cel: ${goal}`;
          line.matrixAutoUpdate = false;
          line.frustumCulled = false;
          line.renderOrder = 2000;
          line.visible = false;
          scene.add(line);
          entries.push({ source: part, line });
        });
      }
      if (goal === 'lever') {
        world.item('door').object.traverse(part => {
          if (!(part instanceof THREE.Mesh) || part.userData.colliderOwner || !part.geometry) return;
          const line = new THREE.LineSegments(new THREE.EdgesGeometry(part.geometry, 30), this.material);
          line.name = 'Cel: dźwignia'; line.matrixAutoUpdate = false; line.frustumCulled = false;
          line.renderOrder = 2000; line.visible = false; scene.add(line);
          entries.push({ source: part, line });
        });
      }
      this.outlines.set(goal, entries);
    }
  }

  update(run: SchoolRun, feet: THREE.Vector3, holdingWd: boolean, enabled: boolean): void {
    const goal = enabled ? nextDoorGoal(run, feet, holdingWd) : null;
    for (const [name, entries] of this.outlines) {
      for (const { source, line } of entries) {
        line.visible = name === goal;
        if (!line.visible) continue;
        source.updateWorldMatrix(true, false);
        line.matrix.copy(source.matrixWorld);
        line.matrixWorldNeedsUpdate = true;
      }
    }
  }
}
