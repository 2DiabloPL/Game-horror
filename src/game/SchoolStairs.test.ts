import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';

test('classroom stair shafts have no old walls crossing the flights above the basement cut', () => {
  const world = schoolFixture();
  for (const y of [6, 9.8, 12.8]) {
    const ray = new THREE.Raycaster(
      new THREE.Vector3(25.4, y, 37.1),
      new THREE.Vector3(1, 0, 0),
      0,
      2,
    );
    const walls = world
      .activeSolids()
      .filter((m) => /School Assets \/ F\dL Walls/.test(m.userData.colliderOwner.name));
    const hits = ray.intersectObjects(walls, false);
    assert.equal(hits.length, 0, `wall crosses left stair shaft at height ${y}`);
  }
});

test('top-floor stairwell dado ends at a level 1.2 metres above the floor', () => {
  const world = schoolFixture();
  const node = world.scene.data.nodes.find(
    (n) => n.name === 'School Assets / F2L Walls',
  )!;
  const mesh = world.scene.objects
    .get(node.id)!
    .children.find((o) => o instanceof THREE.Mesh) as THREE.Mesh;
  for (const group of mesh.geometry.groups) {
    const material = node.materials![group.materialIndex!];
    if (
      material !== 'blend:Stairwell lower plaster' &&
      material !== 'blend:Stairwell upper plaster'
    )
      continue;
    for (let i = group.start; i < group.start + group.count; i++) {
      const y = mesh.geometry.attributes.position.getY(mesh.geometry.index!.getX(i));
      assert.ok(
        material.endsWith('lower plaster') ? y <= 12.171 : y >= 12.169,
        `uneven dado at ${y}`,
      );
    }
  }
});

test('corridor side of the stair partition keeps its original wall finish', () => {
  const world = schoolFixture();
  for (const [position, direction] of [
    [
      [28, 8, 39],
      [-1, 0, 0],
    ],
    [
      [28, 4.1, 38.5],
      [0, 0, 1],
    ],
    [
      [28, 8, 38.5],
      [0, 0, 1],
    ],
  ]) {
    const ray = new THREE.Raycaster(
      new THREE.Vector3(...position),
      new THREE.Vector3(...direction),
      0,
      1,
    );
    const hit = ray.intersectObjects(world.activeSolids(), false)[0];
    assert.ok(hit);
    const node = world.scene.data.nodes.find(
      (n) => n.id === hit.object.userData.colliderOwner.userData.sourceId,
    )!;
    const geometry = (hit.object as THREE.Mesh).geometry;
    const group = geometry.groups.find(
      (g) => hit.faceIndex! * 3 >= g.start && hit.faceIndex! * 3 < g.start + g.count,
    )!;
    const material = node.materials![group.materialIndex!];
    assert.ok(
      typeof material === 'string' &&
        [
          'blend:Bottom Wall',
          'blend:WNĘTRZE | Delikatna lamperia szałwiowa',
          'blend:WNĘTRZE | Jasny drobny tynk',
        ].includes(material),
      String(material),
    );
  }
});

test('stair flights and landings use the same terrazzo finish with UVs', () => {
  const world = schoolFixture();
  for (const name of [
    'Bieg dolny L1',
    'Półpiętro L1',
    'Spocznik piętra L',
    'Annotated basement step A 0',
  ]) {
    const node = world.scene.data.nodes.find(
      (n) => n.name === 'School Assets / ' + name,
    )!;
    const geometry = world.scene.data.geometries[node.geometry!];
    assert.ok(geometry.uv, name);
    for (const group of geometry.groups) {
      assert.equal(
        node.materials![group.materialIndex],
        'blend:Stairwell terrazzo',
        name,
      );
    }
  }
});

test('basement landing is enclosed against the outdoor terrain', () => {
  const world = schoolFixture();
  for (const y of [0.5, 2.9]) {
    for (const x of [23.1, 25.4, 27.2]) {
      const ray = new THREE.Raycaster(
        new THREE.Vector3(x, y, 40),
        new THREE.Vector3(0, 0, 1),
        0,
        1,
      );
      assert.ok(
        ray.intersectObjects(world.activeSolids(), false).length > 0,
        `open basement rear wall at ${x},${y}`,
      );
    }
  }
});

test('floor landings close the outer corner and have no overlapping entrance slab', () => {
  const world = schoolFixture();
  const solids = world.activeSolids();
  for (const y of [3.34, 7.14, 10.97]) {
    const corner = new THREE.Raycaster(
      new THREE.Vector3(27.3, y + 0.1, 35.05),
      new THREE.Vector3(0, -1, 0),
      0,
      0.2,
    );
    assert.ok(
      corner.intersectObjects(solids, false).some((h) => Math.abs(h.point.y - y) < 0.01),
      `open corner on floor ${y}`,
    );
  }
  const seam = new THREE.Raycaster(
    new THREE.Vector3(24.8, 3.44, 34.7),
    new THREE.Vector3(0, -1, 0),
    0,
    0.2,
  );
  const owners = new Set(
    seam
      .intersectObjects(solids, false)
      .filter((h) => Math.abs(h.point.y - 3.34) < 0.01)
      .map((h) => h.object.userData.colliderOwner.name),
  );
  assert.equal(owners.size, 1, 'coplanar slabs cause flickering at the corridor seam');
});

test('half landings extend to the window wall without a drop beside the flights', () => {
  const world = schoolFixture();
  const solids = world.activeSolids();
  for (const y of [1.68, 5.24, 9.055]) {
    for (const x of [23.1, 25.4, 27.2]) {
      const ray = new THREE.Raycaster(
        new THREE.Vector3(x, y + 0.1, 40),
        new THREE.Vector3(0, -1, 0),
        0,
        0.2,
      );
      assert.ok(
        ray.intersectObjects(solids, false).some((h) => Math.abs(h.point.y - y) < 0.01),
        `missing landing at ${x},${y},40`,
      );
    }
  }
});
