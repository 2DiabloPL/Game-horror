import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { SchoolRun } from './SchoolRun';
import { WdPuzzle } from '../puzzles/WdPuzzle';
import { SchoolMonster } from '../effects/SchoolMonster';

test('six different gears unlock the steel door and a fresh run locks it again', () => {
  const world = schoolFixture();
  let run = new SchoolRun(); run.phase = 'generator';
  const puzzle = new WdPuzzle(world, () => run, () => {});
  const node = world.scene.data.nodes.find(n => n.slidingDoor)!;
  const near = new THREE.Vector3(...node.slidingDoor!.approach);
  const pivot = world.get(node.slidingDoor!.pivot), closed = pivot.quaternion.clone();
  world.updateSwingDoors(near, 1, false, undefined, run.basementDoorUnlocked);
  assert.ok(pivot.quaternion.angleTo(closed) < .001);
  for (const gear of puzzle.gears) {
    const center = gear.getWorldPosition(new THREE.Vector3());
    const camera = new THREE.PerspectiveCamera();
    camera.position.copy(center).add(new THREE.Vector3(1,0,0));
    camera.lookAt(center); camera.updateMatrixWorld(true);
    assert.equal(puzzle.spray(camera), true);
  }
  assert.equal(run.oiledGearCount, 6);
  assert.equal(run.basementDoorUnlocked, true);
  world.updateSwingDoors(near, 2, false, undefined, run.basementDoorUnlocked);
  assert.ok(pivot.quaternion.angleTo(closed) > .5);
  world.reset(); run = new SchoolRun();
  assert.equal(run.basementDoorUnlocked, false);
});

test('monster moves toward last seen position after player disappears', () => {
  const world = schoolFixture();
  const monster = new SchoolMonster(world, new THREE.Scene());
  const brain = monster as any;
  brain.seesPlayer = () => true;
  brain.faceAndStep = (direction: THREE.Vector3, dt: number) => monster.object.position.addScaledVector(direction, dt);
  const run = new SchoolRun(); run.phase = 'night';
  monster.spawn(new THREE.Vector3(0,3.33575,0));
  monster.update(1, run, new THREE.Vector3(5,4.83575,0), new THREE.Vector3(0,0,-1), new THREE.Vector3(5,3.33575,0));
  brain.seesPlayer = () => false;
  monster.update(1, run, new THREE.Vector3(-5,4.83575,0), new THREE.Vector3(0,0,-1), new THREE.Vector3(-5,3.33575,0));
  assert.ok(monster.object.position.x > 1.5);
  for (let i=0;i<5;i++) monster.update(1,run,new THREE.Vector3(-5,4.83575,0),new THREE.Vector3(0,0,-1),new THREE.Vector3(-5,3.33575,0));
  assert.ok(monster.object.position.x >= 4.7);
});
