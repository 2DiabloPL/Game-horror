import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { readFileSync } from 'node:fs';
import { readGeometry } from '../world/SceneLoader';
import { SchoolWorld } from '../world/SchoolWorld';
import type { CampusData } from '../world/SceneTypes';
import { applyLayout } from '../world/LayoutOverrides';

export function schoolFixture(): SchoolWorld {
  const data: CampusData = JSON.parse(
    readFileSync('public/assets/school-campus.json', 'utf8'),
  );
  applyLayout(data, JSON.parse(readFileSync('public/assets/layout-overrides.json', 'utf8')));
  const bytes = readFileSync('public/assets/school-geometry.bin');
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  );
  const root = new THREE.Group();
  const objects = new Map<string, THREE.Object3D>();
  const colliders: THREE.Mesh[] = [];
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const geometries = new Map<string, THREE.BufferGeometry>();
  for (const n of data.nodes) {
    const o = new THREE.Group();
    o.name = n.name;
    o.position.fromArray(n.position);
    o.quaternion.fromArray(n.rotation);
    o.scale.fromArray(n.scale);
    o.visible = n.active;
    o.userData.sourceId = n.id;
    objects.set(n.id, o);
    for (const c of n.colliders ?? []) {
      if (c.trigger || !c.enabled) continue;
      const m = new THREE.Mesh(new THREE.BoxGeometry(...c.size), material);
      m.position.fromArray(c.center);
      m.userData.colliderOwner = o;
      o.add(m);
      colliders.push(m);
    }
    if (n.meshCollider) {
      let g = geometries.get(n.meshCollider);
      if (!g) {
        g = readGeometry(data.geometries[n.meshCollider], buffer);
        g.boundsTree = new MeshBVH(g);
        geometries.set(n.meshCollider, g);
      }
      const m = new THREE.Mesh(g, material);
      m.raycast = acceleratedRaycast;
      m.userData.colliderOwner = o;
      o.add(m);
      colliders.push(m);
    }
  }
  for (const n of data.nodes) (objects.get(n.parent) ?? root).add(objects.get(n.id)!);
  root.updateMatrixWorld(true);
  return new SchoolWorld({
    data,
    root,
    objects,
    colliders,
    labels: new Map(),
    lights: new Map(),
    characters: [],
    monster: { model: new THREE.Group(), clips: [] },
  });
}
