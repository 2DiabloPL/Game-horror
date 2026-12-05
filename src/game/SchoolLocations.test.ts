import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { schoolFixture } from './SchoolFixture';
import { PlayerMovement } from '../player/PlayerMovement';
const world = schoolFixture();
const notes = JSON.parse(readFileSync('dev-notes/locations.json', 'utf8')).notes;
const marker = (id: string) =>
  new T.Vector3(
    ...((notes.find((n: any) => n.id === id)?.position ?? {
      '2d547a13-7ca6-4ab1-9a1d-8e66a92876bb': [17.932100586392632,.019985701856901766,-50.57389375679157],
      'fd002fd4-9004-4ba7-9821-d19e9ce6a458': [19.284863454607613,.019998566355358238,-36.49023402268353],
      'ebd1fbee-3c89-4af0-9ba8-23f505072cae': [-7.563901826164476,.019998151756301458,-36.943570381057256],
    }[id]) as [number, number, number]),
  );
const generatorMark = marker('2d547a13-7ca6-4ab1-9a1d-8e66a92876bb');
const wireMark = marker('fd002fd4-9004-4ba7-9821-d19e9ce6a458');
const approach = marker('ebd1fbee-3c89-4af0-9ba8-23f505072cae');
const doorNode = world.scene.data.nodes.find((n) => n.slidingDoor)!;
function moveTo(m: PlayerMovement, x: number, z: number) {
  for (let i = 0; i < 2000; i++) {
    world.beginFrame();
    world.updateSwingDoors(m.position, 0.016, true);
    const d = new T.Vector3(x - m.position.x, 0, z - m.position.z);
    if (d.length() < 0.04) break;
    d.setLength(Math.min(2.4, d.length() / 0.016));
    m.move(d, 0.016);
  }
  for (let i = 0; i < 40; i++) m.move(new T.Vector3(), 0.016);
  assert.ok(
    Math.hypot(m.position.x - x, m.position.z - z) < 0.08,
    m.position.toArray().join(','),
  );
}
test('all four approved location comments are recorded in the playable export', () => {
  for (const id of [
    '2d547a13-7ca6-4ab1-9a1d-8e66a92876bb',
    'fd002fd4-9004-4ba7-9821-d19e9ce6a458',
    'ebd1fbee-3c89-4af0-9ba8-23f505072cae',
    '7247f9d8-f9cf-4556-9512-0b3d5900c7f8',
  ])
    assert.ok(world.scene.data.report.building?.appliedAnnotationIds?.includes(id));
});
test('the enlarged generator stays grounded at the marked location', () => {
  const body = world.scene.data.nodes.find(
    (n) => n.name === 'School Assets / Generator Body',
  )!;
  const object = world.get(body.id);
  const ownMesh = object.children.find(
    (child) => child instanceof T.Mesh && child.userData.colliderOwner === object,
  )!;
  const box = new T.Box3().setFromObject(ownMesh),
    center = box.getCenter(new T.Vector3());
  assert.ok(Math.abs(center.x - generatorMark.x) < 0.01);
  assert.ok(Math.abs(center.z - generatorMark.z) < 0.01);
  assert.ok(Math.abs(box.min.y - generatorMark.y) < 0.01);
  const scale = world.ref('GeneratorBody').getWorldScale(new T.Vector3());
  assert.ok(Math.abs(Math.abs(scale.x) - 0.65 * 1.8) < 0.001);
  assert.ok(Math.abs(Math.abs(scale.y) - 1.8) < 0.001);
  for (const name of ['FuelInlet', 'Starter'])
    assert.ok(
      world.ref(name).getWorldPosition(new T.Vector3()).distanceTo(center) < 1.8,
      name,
    );
  const socket = world.item('feed', 0, true);
  assert.ok(socket.position.distanceTo(center) < 1.8);
  assert.ok(world.item('feed', 0).anchor.distanceTo(socket.position) < 5);
});
test('the complete cable panel and its plugs are beside the wire marker', () => {
  const panel = world.scene.data.nodes.find((n) => n.name === 'Fuse box')!;
  const pos = world.get(panel.id).getWorldPosition(new T.Vector3());
  assert.ok(Math.abs(pos.x - wireMark.x - 0.45) < 0.01);
  assert.ok(Math.abs(pos.z - wireMark.z) < 0.01);
  for (const item of world.items.filter((i) => i.kind === 'wire')) {
    assert.ok(
      Math.hypot(item.position.x - wireMark.x, item.position.z - wireMark.z) < 2.5,
    );
    if (!item.socket) assert.ok(item.position.distanceTo(item.anchor) < 2.6);
  }
  assert.ok(world.item('feed', 1, true).position.distanceTo(pos) < 1.8);
  const plugs = Array.from({ length: 4 }, (_, index) => world.item('wire', index));
  const sockets = Array.from({ length: 4 }, (_, index) => world.item('wire', index, true));
  assert.deepEqual([...plugs].sort((a, b) => b.position.z - a.position.z).map((item) => item.index), [0, 1, 2, 3]);
  assert.deepEqual([...sockets].sort((a, b) => b.position.z - a.position.z).map((item) => item.index), [1, 3, 0, 2]);
  for (let index = 0; index < 4; index++)
    assert.ok(Math.abs(plugs[index].position.z - sockets[index].position.z) >= 0.47);
});
test('Big Door Spin slides forward before the fixed hinge turns', () => {
  world.reset();
  const carrier = world.get(doorNode.id),
    pivot = world.get(doorNode.slidingDoor!.pivot),
    spin = world.get(doorNode.slidingDoor!.slideObject!),
    home = carrier.position.clone(),
    spinHome = spin.position.clone(),
    closed = pivot.quaternion.clone();
  world.updateSwingDoors(approach, 0.3, true);
  assert.ok(carrier.position.distanceTo(home) < 0.001);
  assert.ok(spin.position.x > spinHome.x + .3);
  assert.ok(pivot.quaternion.angleTo(closed) < .001);
  world.updateSwingDoors(approach, 0.25, true);
  assert.ok(carrier.position.distanceTo(home) < 0.001);
  assert.ok(Math.abs(spin.position.x - spinHome.x - .65) < .001);
  assert.ok(pivot.quaternion.angleTo(closed) < .001);
  world.updateSwingDoors(approach, 0.45, true);
  assert.ok(Math.abs(pivot.quaternion.angleTo(closed) - Math.PI / 4) < 0.001);
  world.updateSwingDoors(approach, 0.45, true);
  assert.ok(Math.abs(pivot.quaternion.angleTo(closed) - Math.PI / 2) < 0.001);
  world.updateSwingDoors(new T.Vector3(100, 0, 100), 0.45, true);
  assert.ok(carrier.position.distanceTo(home) < 0.001);
  assert.ok(Math.abs(spin.position.x - spinHome.x - .65) < .001);
  world.updateSwingDoors(new T.Vector3(100, 0, 100), 2, true);
  assert.ok(carrier.position.distanceTo(home) < 0.001);
  assert.ok(spin.position.distanceTo(spinHome) < .001);
  assert.ok(pivot.quaternion.angleTo(closed) < 0.001);
  world.updateSwingDoors(approach, 2, true);
  world.reset();
  assert.ok(carrier.position.distanceTo(home) < 0.001);
  assert.ok(pivot.quaternion.angleTo(closed) < 0.001);
});
test('new basement step is collidable and the door starts opening from farther away', () => {
  const step = world.scene.data.nodes.find(n => n.name === 'School Assets / Big Door Step');
  assert.ok(step?.active);
  assert.ok(world.solids.some(mesh => world.belongsTo(mesh, world.get(step.id))));
  world.reset();
  const spin = world.get(doorNode.slidingDoor!.slideObject!);
  const start = spin.position.clone();
  world.updateSwingDoors(approach.clone().add(new T.Vector3(4.5, 0, 0)), .25, true);
  assert.ok(spin.position.distanceTo(start) > .05);
});
test('the closed Big Door blocks the player and opens a traversable entrance', () => {
  world.reset();
  const m = new PlayerMovement(world);
  m.place(approach);
  for (let i = 0; i < 90; i++) m.move(new T.Vector3(-2, 0, 0), 0.016);
  assert.ok(m.position.x > -9, 'closed door must block the passage');
  moveTo(m, -11, approach.z);
  assert.ok(Math.abs(m.position.y - 0.02) < 0.04);
  moveTo(m, -6.3, approach.z);
  assert.ok(Math.abs(m.position.y - 0.02) < 0.04);
});
test('the former eastern passage has a solid wall again', () => {
  assert.ok(!world.scene.data.nodes.some((n) => n.name === 'Technical passage floor'));
  const walls = world
    .activeSolids()
    .filter((m) => m.parent?.name === 'School Assets / BR Walls');
  const r = new T.Raycaster(new T.Vector3(24, 1.3, -39), new T.Vector3(-1, 0, 0), 0, 6);
  assert.ok(r.intersectObjects(walls, false).length > 0);
});
test('the western staircase connects the intended basement entrance to the ground floor', () => {
  world.reset();
  const m = new PlayerMovement(world);
  m.place(new T.Vector3(-21.7, 3.33575, -40.7));
  for (const [x, z] of [
    [-26.3, -40.7],
    [-26.3, -38.9],
    [-21.7, -38.9],
  ])
    moveTo(m, x, z);
  assert.ok(Math.abs(m.position.y - 0.02) < 0.08, m.position.toArray().join(','));
  for (const [x, z] of [
    [-26.3, -38.9],
    [-26.3, -40.7],
    [-21.7, -40.7],
  ])
    moveTo(m, x, z);
  assert.ok(Math.abs(m.position.y - 3.33575) < 0.08, m.position.toArray().join(','));
});
