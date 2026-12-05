import * as THREE from 'three';
import type { SceneNode } from './SceneTypes';

export function createPropMeshes(
  node: SceneNode,
  sourceMeshes: string[],
  geometries: Map<string, THREE.BufferGeometry>,
  material: THREE.Material | THREE.Material[],
): THREE.Mesh[] {
  const selected = node.modelMesh
    ? sourceMeshes.filter((id) => geometries.get(id)?.name === node.modelMesh)
    : sourceMeshes;
  if (!selected.length) throw new Error(`Brak części modelu: ${node.modelMesh}`);
  return selected.map((id) => {
    const mesh = new THREE.Mesh(geometries.get(id)!, material);
    if (node.modelMesh) mesh.scale.setScalar(0.01);
    return mesh;
  });
}
