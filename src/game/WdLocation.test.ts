import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { PlayerMovement } from '../player/PlayerMovement';
import { WdPuzzle } from '../puzzles/WdPuzzle';
import { SchoolRun } from './SchoolRun';

test('room 12 door opens and the WD-09 is reachable inside', () => {
  const world = schoolFixture();
  new WdPuzzle(world, () => new SchoolRun(), () => {});
  const wd = world.item('wd09');
  assert.ok(wd.position.z > -38.42);
  const movement = new PlayerMovement(world);
  movement.place(new THREE.Vector3(-17.55,3.33575,-39.4));
  for (let i=0;i<200;i++) {
    world.beginFrame();
    world.updateSwingDoors(movement.position, .016, false);
    movement.move(new THREE.Vector3(0,0,1.3), .016);
    if (movement.position.z > -37.65) break;
  }
  assert.ok(movement.position.z > -37.8, movement.position.toArray().join(','));
  assert.ok(movement.position.distanceTo(wd.position) < 1.3);
});
