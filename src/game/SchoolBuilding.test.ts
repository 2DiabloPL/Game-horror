import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { PlayerMovement } from '../player/PlayerMovement';

const world = schoolFixture();
test('source school replaces the old building and keeps player/task anchors on the new floors', () => {
  const old = world.scene.objects.get('1853814209/1111811073467966292')!;
  assert.equal(old.visible, false);
  assert.equal(world.ref('Player').position.x, 41);
  assert.ok(Math.abs(world.ref('SeatAnchor').position.y - 3.34) < 0.01);
  assert.ok(
    world.scene.data.nodes.filter((n) => n.name.startsWith('School Assets /')).length >
      40,
  );
  assert.ok(
    world.zoneContains(
      'GeneratorRoom',
      world.ref('GeneratorBody').getWorldPosition(new THREE.Vector3()),
    ),
  );
  assert.equal(world.zoneContains('GeneratorRoom', world.ref('Player').position), false);
});

function walk(m: PlayerMovement, points: number[][], updateDoors = false) {
  for (const [x, y, z] of points) {
    for (let i = 0; i < 2500; i++) {
      const delta = new THREE.Vector3(x - m.position.x, 0, z - m.position.z);
      if (delta.length() < 0.035) break;
      delta.setLength(Math.min(2.4, delta.length() / 0.016));
      if (updateDoors) world.updateSwingDoors(m.position, 0.016, true);
      m.move(delta, 0.016);
    }
    assert.ok(
      Math.hypot(m.position.x - x, m.position.z - z) < 0.08,
      `blocked to ${[x, y, z]} at ${m.position.toArray()}`,
    );
    for (let i = 0; i < 40; i++) m.move(new THREE.Vector3(), 0.016);
    assert.ok(
      Math.abs(m.position.y - y) < 0.08,
      `floor at ${[x, y, z]} is ${m.position.y}`,
    );
  }
}
test('actual imported collisions allow basement-to-first-floor stairs in both directions', () => {
  const m = new PlayerMovement(world);
  m.place(new THREE.Vector3(-21.7, 0.02, -38.9));
  walk(m, [
    [-26.3, 1.68, -38.9],
    [-26.3, 1.68, -40.7],
    [-21.7, 3.34, -40.7],
    [-21.7, 3.34, -38.9],
    [-26.3, 5.24, -38.9],
    [-26.3, 5.24, -40.7],
    [-21.7, 7.14, -40.7],
  ]);
  walk(m, [
    [-26.3, 5.24, -40.7],
    [-26.3, 5.24, -38.9],
    [-21.7, 3.34, -38.9],
    [-21.7, 3.34, -40.7],
    [-26.3, 1.68, -40.7],
    [-26.3, 1.68, -38.9],
    [-21.7, 0.02, -38.9],
  ]);
});

test('annotated rooms, basement stairs and all puzzle positions remain accessible', () => {
 const paths=JSON.parse(readFileSync('src/game/fixtures/school-routes.json','utf8'));
 const m=new PlayerMovement(world);m.place(world.ref('Player').position);
 const follow = (points: number[][]) => walk(m, points, true);
 follow([[32.4,3.34,1.2],[32.4,3.34,.4],...paths.entry,[29,3.34,8.4],...paths.classroom,...paths.toStairs]);
 const down=[[24.57246,1.68,38.65],[26.3,1.68,38.65],[26.3,.02,34.8]];
 follow(down);follow(paths.generator);follow(paths.wires);follow(paths.starter);follow(paths.feedB);
 follow([...paths.feedB].reverse());follow([...paths.starter].reverse());follow([...paths.wires].reverse());follow([...paths.generator].reverse());
 follow([[26.3,1.68,38.65],[24.57246,1.68,38.65],[24.57246,3.34,34.8],...paths.office,...paths.return]);
});

test('classroom staircase connects the ground floor to the top floor in both directions', () => {
  const m = new PlayerMovement(world);
  m.place(new THREE.Vector3(26.3, 3.34, 34.8));
  const route = [
    [26.3, 5.24, 38.65], [24.57246, 5.24, 38.65],
    [24.57246, 7.14, 34.8], [26.3, 7.14, 34.8],
    [26.3, 9.055, 38.65], [24.57246, 9.055, 38.65],
    [24.57246, 10.97, 34.8],
  ];
  walk(m, route);
  walk(m, [...route].reverse().concat([[26.3, 3.34, 34.8]]));
});

test('opposite classroom staircase connects its landings in both directions', () => {
  const m = new PlayerMovement(world);
  m.place(new THREE.Vector3(25.55, 3.34, -37.6));
  const route = [
    [25.55, 5.24, -33.8], [23.8, 5.24, -33.8],
    [23.8, 7.14, -37.6], [25.55, 7.14, -37.6],
    [25.55, 9.055, -33.8], [23.8, 9.055, -33.8],
    [23.8, 10.97, -37.6],
  ];
  walk(m, route);
  walk(m, [...route].reverse().concat([[25.55, 3.34, -37.6]]));
});

test('both stairwells reach the top floor without leaving open authoring holes', () => {
  const m = new PlayerMovement(world);
  m.place(new THREE.Vector3(-21.7, 7.14, -38.9));
  walk(m, [
    [-26.3, 9.055, -38.9],
    [-26.3, 9.055, -40.7],
    [-21.7, 10.97, -40.7],
  ]);
  m.place(new THREE.Vector3(-26, 0.02, 35.6));
  for (const [base, top] of [
    [0.02, 3.34],
    [3.34, 7.14],
    [7.14, 10.97],
  ]) {
    walk(m, [
      [-26, base, 35.6],
      [-26, (base + top) / 2, 40.25],
      [-24.2, (base + top) / 2, 40.25],
      [-24.2, top, 35.6],
    ]);
  }
});

test('the stairwell at note 6 and its counterpart connect every storey in both directions', () => {
  for (const [returnX, outboundX, approachZ, turnZ] of [
    [24.57246, 26.3, 34.8, 38.65],
    [23.83, 25.55, -37.75, -33.8],
  ]) {
    const movement = new PlayerMovement(world);
    const route = [[outboundX, 0.02, approachZ]];
    for (const [base, top] of [[0.02, 3.34], [3.34, 7.14], [7.14, 10.97]]) {
      const half = (base + top) / 2;
      route.push([outboundX, base, approachZ], [outboundX, half, turnZ],
        [returnX, half, turnZ], [returnX, top, approachZ]);
    }
    movement.place(new THREE.Vector3(...route[0]));
    walk(movement, route);
    walk(movement, route.reverse());
  }
});

test('annotations place classroom, office, entry door and basement at the selected locations',()=>{
 const seat=world.ref('SeatAnchor').getWorldPosition(new THREE.Vector3());
 assert.ok(seat.z>34 && seat.z<40 && seat.x>8 && seat.x<18);
 const terminal=world.ref('TerminalButton').getWorldPosition(new THREE.Vector3());
 assert.ok(terminal.distanceTo(new THREE.Vector3(33.9355,4.42,9.58))<.1);
 assert.ok(world.ref('GeneratorBody').getWorldPosition(new THREE.Vector3()).y<2);
 assert.ok(Math.abs(world.ref('ExitHinge').position.z-6.77346)<.01);
 assert.ok(world.scene.data.nodes.filter(n=>n.name.startsWith('Entry fixed glass')||n.name==='Entry door panel').every(n=>!n.active));
});
