import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { schoolFixture } from './SchoolFixture';
import { PlayerMovement } from '../player/PlayerMovement';
import { SchoolPopulation } from '../effects/SchoolPopulation';
import { readFileSync } from 'node:fs';
const world = schoolFixture();
test('new school retains every task reference and all interaction hitboxes', () => {
  for (const field of [
    'SeatAnchor',
    'StandAnchor',
    'GeneratorBody',
    'FuelInlet',
    'TerminalButton',
    'ExitHinge',
    'GeneratorRoom',
    'MonitoringScreen',
  ])
    assert.ok(world.ref(field), field);
  assert.equal(world.scene.data.report.building?.source, 'School Assets.blend');
  assert.ok(
    world.zoneContains(
      'GeneratorRoom',
      world.ref('GeneratorBody').getWorldPosition(new T.Vector3()),
    ),
  );
  assert.ok(world.ref('SeatAnchor').position.z < 0);
  for (const item of world.items.filter((i) => i.kind !== 'phone'))
    assert.ok(
      world.solids.some((m) => world.belongsTo(m, item.object)),
      item.kind,
    );
});
function walk(m: PlayerMovement, points: number[][]) {
  for (const [x, y, z] of points) {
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
      `blocked towards ${[x, y, z]} at ${m.position.toArray()}`,
    );
    assert.ok(
      Math.abs(m.position.y - y) < 0.08,
      `height ${m.position.toArray()} expected ${y}`,
    );
  }
}
test('authored right staircase connects the upper floors in both directions', () => {
  const m = new PlayerMovement(world);
  m.place(new T.Vector3(25.8, 3.33575, -37));
  const route = [
    [25.8, 5.33575, -33],
    [23.8, 5.33575, -33],
    [23.8, 7.13575, -37],
    [25.8, 7.13575, -37],
    [25.8, 9.13575, -33],
    [23.8, 9.13575, -33],
    [23.8, 10.96575, -37],
  ];
  walk(m, route);
  walk(m, [...route].reverse().concat([[25.8, 3.33575, -37]]));
});
test('authored basement staircase allows descending and returning', () => {
  const m = new PlayerMovement(world);
  m.place(new T.Vector3(23.8, 3.33575, -37));
  const route = [
    [23.8, 1.93575, -33],
    [25.8, 1.93575, -33],
    [25.8, 0.74687, -37],
    [28, 0.02, -37],
  ];
  walk(m, route);
  walk(m, [
    [25.8, 0.74687, -37],
    [25.8, 1.93575, -33],
    [23.8, 1.93575, -33],
    [23.8, 3.33575, -37],
  ]);
});
test('ordinary doors stay closed when the player approaches', () => {
  const door = world.scene.data.nodes.find(n => n.name === 'Wooden Door.009 hinge');
  assert.ok(door);
  const hinge = world.get(door.id);
  const closed = hinge.quaternion.clone();
  for (let i = 0; i < 80; i++) world.updateSwingDoors(hinge.getWorldPosition(new T.Vector3()), .016, true);
  assert.ok(hinge.quaternion.angleTo(closed) < .001);
});
test('every seated character and the seat marker are aligned with a chair', () => {
  const local = schoolFixture();
  local.scene.characters = local.scene.data.nodes.filter(node => node.actor).map(node => ({
    node, object: local.get(node.id), clips: [],
  }));
  new SchoolPopulation(local);
  const seats = [...local.scene.objects.values()].filter(object =>
    object.name.startsWith('School Assets / Student Chair.') ||
    object.name.startsWith('School Assets / Chair Body.'));
  for (const person of local.scene.characters.filter(person => person.node.actor?.role === 'Seated')) {
    const position = person.object.getWorldPosition(new T.Vector3());
    assert.ok(seats.some(seat => {
      const chair = seat.getWorldPosition(new T.Vector3());
      return Math.hypot(position.x-chair.x, position.z-chair.z) < .05 && Math.abs(position.y-chair.y) < .65;
    }), person.node.name);
  }
  const marker = local.item('seat').position;
  const anchor = local.ref('SeatAnchor').getWorldPosition(new T.Vector3());
  assert.ok(Math.hypot(marker.x-anchor.x, marker.z-anchor.z) < .05);
});
test('task routes through Important Doors remain traversable', () => {
  const routes = JSON.parse(readFileSync('src/game/fixtures/school-routes.json', 'utf8'));
  for (const route of Object.values(routes) as number[][][]) {
    const m = new PlayerMovement(world);
    m.place(new T.Vector3(...(route[0] as [number, number, number])));
    walk(m, route);
  }
});
test('all eleven Important Doors open when approached, while Doors stay fixed', () => {
  world.reset();
  const important = world.scene.data.nodes.filter(n => n.classroomDoor);
  assert.equal(important.length, 11);
  for (const node of important) {
    const hinge = world.get(node.id);
    const closed = hinge.quaternion.clone();
    const position = hinge.getWorldPosition(new T.Vector3());
    for (let i = 0; i < 80; i++) world.updateSwingDoors(position, .016, true);
    assert.ok(hinge.quaternion.angleTo(closed) > .5, node.name);
    world.reset();
  }
  for (const [a, b] of [['001','002'],['032','033'],['078','079'],['080','081']]) {
    const leaves = [a,b].map(suffix => world.get(world.scene.data.nodes.find(n => n.name === `School Assets / Wooden Door.${suffix}`)!.id));
    const before = leaves.map(leaf => new T.Box3().setFromObject(leaf).getCenter(new T.Vector3()).z);
    const hinge = leaves[0].parent!;
    for (let i = 0; i < 80; i++) world.updateSwingDoors(hinge.getWorldPosition(new T.Vector3()), .016, true);
    const shifts = leaves.map((leaf,i) => new T.Box3().setFromObject(leaf).getCenter(new T.Vector3()).z - before[i]);
    assert.ok(shifts[0] * shifts[1] > .01, `${a}/${b}: ${shifts}`);
    world.reset();
  }
});
test('both entrance leaves swing to the same side', () => {
  world.reset();
  const leaves = ['Left Door', 'Right Door'].map(name =>
    world.get(world.scene.data.nodes.find(n => n.name === `School Assets / ${name}`)!.id));
  const before = leaves.map(leaf => new T.Box3().setFromObject(leaf).getCenter(new T.Vector3()).x);
  for (let i = 0; i < 80; i++) world.updateSwingDoors(new T.Vector3(31, 4, 3.5), .016, true);
  for (let i = 0; i < 2; i++)
    assert.ok(new T.Box3().setFromObject(leaves[i]).getCenter(new T.Vector3()).x > before[i] + .2);
  world.reset();
});

test('entrance fence blocks movement beside the double doors', () => {
  world.reset();
  for (const z of [0, 5.5]) {
    const movement = new PlayerMovement(world);
    movement.place(new T.Vector3(29.8, 3.33575, z));
    for (let frame = 0; frame < 100; frame++) {
      world.beginFrame();
      movement.move(new T.Vector3(2, 0, 0), 0.016);
    }
    assert.ok(movement.position.x < 30.8, `walked through fence at z=${z}`);
  }
});

import { SchoolRun } from './SchoolRun';
import { GeneratorPuzzle } from '../puzzles/GeneratorPuzzle';
import { TerminalPuzzle } from '../puzzles/TerminalPuzzle';
import { GrabSystem } from '../interactions/GrabSystem';
import type { SchoolAudio } from '../effects/SchoolAudio';
test('exported task objects complete hose, cables, starter, terminal and escape', () => {
  world.reset();
  const run = new SchoolRun(),
    grabs = new GrabSystem(world);
  const audio = { play: async () => {}, stop: () => {} } as unknown as SchoolAudio;
  const generator = new GeneratorPuzzle(
    world,
    grabs,
    () => run,
    audio,
    () => {},
  );
  assert.ok(run.readPhone());
  assert.ok(run.sit());
  assert.ok(run.wake());
  assert.ok(run.takeFlashlight());
  assert.ok(run.discoverExit());
  const hose = world.item('fuelHose');
  assert.ok(grabs.take(hose, 2));
  hose.object.position
    .copy(world.item('fuelInlet', 0, true).position)
    .add(new T.Vector3(0, 0, 0.1));
  assert.ok(generator.connect(hose, world.item('fuelInlet', 0, true)));
  assert.equal(run.fuelHoseConnected, true);
  assert.equal(
    generator.connect(world.item('wire', 0), world.item('wire', 1, true)),
    false,
  );
  for (let i = 0; i < 4; i++) {
    const plug = world.item('wire', i);
    assert.ok(grabs.take(plug, 2));
    assert.ok(generator.connect(plug, world.item('wire', i, true)));
    assert.ok(plug.connected);
    assert.ok(plug.position.distanceTo(world.item('wire', i, true).position) < 0.001);
  }
  assert.equal(world.item('feed', 0).visible, false);
  for (let i = 1; i < 2; i++) {
    const plug = world.item('feed', i);
    assert.ok(grabs.take(plug, 2));
    plug.object.position
      .copy(world.item('feed', i, true).position)
      .add(new T.Vector3(0.1, 0, 0));
    assert.ok(generator.connect(plug, world.item('feed', i, true)));
  }
  assert.ok(grabs.take(world.item('starter'), 2));
  generator.pull(2, 0.4, 2, 1);
  generator.pull(2, 0.4, 2, 2);
  assert.equal(run.phase, 'terminal');
  const terminal = new TerminalPuzzle(
    world,
    () => run,
    audio,
    () => {},
  );
  for (let i = 0; i < 3; i++) {
    terminal.markerAngle = run.hackCenter;
    terminal.submit(3 + i);
  }
  assert.equal(run.phase, 'escape');
  assert.ok(run.openDoor());
  assert.ok(run.leave());
  assert.equal(run.phase, 'complete');
  grabs.restoreParents();
  world.reset();
  assert.ok(world.items.every((i) => !i.connected && i.holder === null));
});

test('entrance steps lead into school and the opened exit reaches the ending zone', () => {
  world.reset();
  const m = new PlayerMovement(world);
  m.place(world.ref('Player').position);
  walk(m, [
    [32.4, 3.33575, 1.2],
    [32.4, 3.33575, 3.5],
    [29, 3.33575, 3.5],
  ]);
  walk(m, [[35, 2.33575, 3.5]]);
  assert.ok(
    world.zoneContains('EndZone', m.position.clone().add(new T.Vector3(0, 0.5, 0))),
  );
});

test('sprinting at twenty frames per second climbs the authored entrance steps', () => {
  world.reset();
  const m = new PlayerMovement(world);
  m.place(world.ref('Player').position);
  for (let i = 0; i < 200; i++) {
    const d = new T.Vector3(32.4 - m.position.x, 0, 1.2 - m.position.z);
    if (d.length() < 0.04) break;
    d.setLength(Math.min(10.8, d.length() / 0.05));
    m.move(d, 0.05);
  }
  assert.ok(
    m.position.distanceTo(new T.Vector3(32.4, 3.33575, 1.2)) < 0.08,
    m.position.toArray().join(','),
  );
});
