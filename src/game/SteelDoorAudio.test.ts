import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { dialogueLines, guidanceLine } from './SchoolDialogue';

test('steel door reports each opening only once and can report again after reset', () => {
  const world = schoolFixture();
  const door = world.scene.data.nodes.find(node => node.slidingDoor)!;
  const near = new THREE.Vector3(...door.slidingDoor!.approach);
  const far = near.clone().add(new THREE.Vector3(30, 0, 0));
  const events: THREE.Vector3[] = [];
  const onOpen = (p: THREE.Vector3) => events.push(p);
  for (let i = 0; i < 80; i++) world.updateSwingDoors(near, .016, false, onOpen);
  assert.equal(events.length, 1);
  for (let i = 0; i < 80; i++) world.updateSwingDoors(far, .016, false, onOpen);
  world.updateSwingDoors(near, .016, false, onOpen);
  assert.equal(events.length, 2);
  world.reset();
  world.updateSwingDoors(near, .016, false, onOpen);
  assert.equal(events.length, 3);
});

test('dialogue and guidance only use supplied voice recordings', () => {
  for (const scene of ['greeting','pickup','hallway','locked','ghost','stairs','generator','powered'] as const)
    for (const line of dialogueLines(scene)) assert.match(line.file!, /^audio\/(tk|player)\/vc\d+\.mp3$/);
  for (const cue of ['flashlight','exit','descend','basement','fuel','wires','feed','starter','pullAgain','terminal','unlock','leave','complete'] as const)
    assert.equal(guidanceLine(cue), null);
});
