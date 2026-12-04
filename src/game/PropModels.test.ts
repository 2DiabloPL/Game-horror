import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createPropMeshes } from '../world/PropModels';
import type { CampusData } from '../world/SceneTypes';

const data: CampusData = JSON.parse(readFileSync('public/assets/campus.json', 'utf8'));
const binary = readFileSync('public/assets/geometry.bin');
const geometries = new Map(
  Object.entries(data.geometries).map(([id, source]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.name = source.name;
    geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array(
          binary.buffer,
          binary.byteOffset + source.position.offset,
          source.position.length,
        ),
        3,
      ),
    );
    return [id, geometry] as const;
  }),
);

test('generator imports each named part once and remains human-sized in world space', () => {
  const objects = new Map(
    data.nodes.map((node) => {
      const object = new THREE.Group();
      object.position.fromArray(node.position);
      object.quaternion.fromArray(node.rotation);
      object.scale.fromArray(node.scale);
      return [node.id, object] as const;
    }),
  );
  for (const node of data.nodes) objects.get(node.parent)?.add(objects.get(node.id)!);
  const parts = data.nodes.filter((node) => node.model?.includes('/portable_generator/'));
  assert.equal(parts.length, 4);
  for (const node of parts) {
    const meshes = createPropMeshes(
      node,
      data.props[node.model!],
      geometries,
      new THREE.MeshBasicMaterial(),
    );
    assert.equal(
      meshes.length,
      1,
      `${node.name} must not duplicate the entire generator`,
    );
    assert.equal(meshes[0].geometry.name, node.modelMesh);
    objects.get(node.id)!.add(...meshes);
  }
  const root = objects.get(String(data.director.GeneratorBody))!;
  root.updateWorldMatrix(true, true);
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  assert.ok(size.x > 1 && size.x < 3, `generator width ${size.x}m`);
  assert.ok(size.y > 0.7 && size.y < 2, `generator height ${size.y}m`);
  assert.ok(size.z > 0.5 && size.z < 2, `generator depth ${size.z}m`);
});
