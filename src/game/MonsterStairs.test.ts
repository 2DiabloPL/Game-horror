import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { SchoolMonster } from '../effects/SchoolMonster';
import { SchoolRun } from './SchoolRun';

test('monster does not pursue the player onto the staircase', () => {
  const world = schoolFixture(), monster = new SchoolMonster(world, new THREE.Scene());
  const run = new SchoolRun(); run.phase = 'generator';
  monster.spawn(new THREE.Vector3(-20.9, 3.33575, -40.4));
  (monster as any).seesPlayer = () => true;
  const onStairs = new THREE.Vector3(-24, 2.5, -40.4);
  for (let i=0; i<100; i++) { world.beginFrame(); monster.update(.016, run, onStairs.clone().add(new THREE.Vector3(0,1.5,0)), new THREE.Vector3(), onStairs); }
  assert.equal((monster as any).lastSeen, null);
  assert.ok(monster.object.position.x > -21.25);
  assert.ok(Math.abs(monster.object.position.y - 3.33575) < .1);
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
