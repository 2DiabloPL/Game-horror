import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { SchoolMonster } from '../effects/SchoolMonster';

test('monster follows the western staircase up and down', () => {
  const world = schoolFixture();
  const monster = new SchoolMonster(world, new THREE.Scene());
  monster.spawn(new THREE.Vector3(-21.7, 3.33575, -40.7));
  const step = (monster as any).faceAndStep.bind(monster);
  for (const [x, z] of [[-26.3,-40.7],[-26.3,-38.9],[-21.7,-38.9],[-26.3,-38.9],[-26.3,-40.7],[-21.7,-40.7]]) {
    for (let i = 0; i < 1200; i++) {
      world.beginFrame();
      const direction = new THREE.Vector3(x-monster.object.position.x, 0, z-monster.object.position.z);
      if (direction.length() < 0.08) break;
      const distance = direction.length();
      step(direction.normalize(), 0.016, distance);
    }
    assert.ok(Math.hypot(x-monster.object.position.x, z-monster.object.position.z) < 0.1, monster.object.position.toArray().join(','));
  }
  assert.ok(Math.abs(monster.object.position.y - 3.33575) < 0.1);
});

test('classroom 9 door stays closed when the player is away', () => {
  const world = schoolFixture();
  const hinge = world.scene.data.nodes.find(n => n.name === 'Wooden Door.042 hinge')!;
  const door = world.get(hinge.id);
  const closed = door.quaternion.clone();
  for (let i=0;i<80;i++) world.updateSwingDoors(new THREE.Vector3(0,0,0), .016, false);
  assert.ok(door.quaternion.angleTo(closed) < 0.001);
  world.reset();
  assert.ok(door.quaternion.angleTo(closed) < 0.001);
});
