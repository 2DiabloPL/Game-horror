import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';

/** A bounded ground-following search used when a direct pursuit runs into walls. */
export function* monsterRouteSearch(world: SchoolWorld, start: THREE.Vector3, goal: THREE.Vector3): Generator<void, THREE.Vector3[], void> {
  const spacing = 0.8;
  const area = new THREE.Box3(
    new THREE.Vector3(Math.min(start.x, goal.x) - 5, Math.min(start.y, goal.y) - 2, Math.min(start.z, goal.z) - 5),
    new THREE.Vector3(Math.max(start.x, goal.x) + 5, Math.max(start.y, goal.y) + 3, Math.max(start.z, goal.z) + 5),
  );
  const sphere = new THREE.Sphere();
  const solids = world.activeSolids().filter(mesh => {
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    if (!mesh.geometry.boundingSphere) return false;
    sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
    return area.intersectsSphere(sphere);
  });
  const ray = new THREE.Raycaster();
  ray.firstHitOnly = true;
  const up = new THREE.Vector3(0, 1, 0), down = new THREE.Vector3(0, -1, 0);
  type Cell = { x: number; z: number; p: THREE.Vector3; g: number; f: number; parent?: Cell };
  const key = (x: number, z: number) => `${x},${z}`;
  const heuristic = (p: THREE.Vector3) => Math.hypot(p.x - goal.x, p.z - goal.z) + Math.abs(p.y - goal.y) * 1.5;
  const first: Cell = { x: 0, z: 0, p: start.clone(), g: 0, f: heuristic(start) };
  const open: Cell[] = [first];
  const best = new Map<string, number>([[key(0, 0), 0]]);
  let nearest = first, expanded = 0;
  while (open.length && expanded++ < 260) {
    if (expanded % 6 === 0) yield;
    open.sort((a, b) => b.f - a.f);
    const current = open.pop()!;
    if (heuristic(current.p) < heuristic(nearest.p)) nearest = current;
    if (Math.hypot(current.p.x - goal.x, current.p.z - goal.z) < spacing && Math.abs(current.p.y - goal.y) < .6) { nearest = current; break; }
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const x = current.x + dx, z = current.z + dz;
      if (Math.abs(x) > 22 || Math.abs(z) > 22) continue;
      const dest = new THREE.Vector3(start.x + x * spacing, current.p.y, start.z + z * spacing);
      const delta = dest.clone().sub(current.p), distance = delta.length();
      const direction = delta.clone().normalize();
      let blocked = false;
      for (const height of [.29, .9, 1.5]) {
        ray.set(current.p.clone().addScaledVector(up, height), direction);
        ray.far = distance + .22;
        if (ray.intersectObjects(solids, false).length) { blocked = true; break; }
      }
      if (blocked) continue;
      ray.set(dest.clone().addScaledVector(up, .3), down); ray.far = 1.1;
      const floor = ray.intersectObjects(solids, false).find(hit => hit.face && hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y > .55);
      if (!floor || Math.abs(floor.point.y - current.p.y) > .3) continue;
      dest.y = floor.point.y;
      const cost = current.g + distance + Math.abs(dest.y - current.p.y);
      const id = key(x, z);
      if (cost >= (best.get(id) ?? Infinity)) continue;
      best.set(id, cost);
      open.push({ x, z, p: dest, g: cost, f: cost + heuristic(dest), parent: current });
    }
  }
  const path: THREE.Vector3[] = [];
  for (let cell: Cell | undefined = nearest; cell?.parent; cell = cell.parent) path.push(cell.p);
  return path.reverse();
}

/** Synchronous helper for offline checks; gameplay advances the search over frames. */
export function findMonsterRoute(world: SchoolWorld, start: THREE.Vector3, goal: THREE.Vector3): THREE.Vector3[] {
  const search = monsterRouteSearch(world, start, goal);
  for (;;) {
    const result = search.next();
    if (result.done) return result.value;
  }
}
