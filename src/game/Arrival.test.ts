import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { PlayerRig } from '../player/PlayerRig';
import { DriveSequence } from '../effects/DriveSequence';
import { CAR_PARK_POSITION, PLAYER_ARRIVAL_POSITION } from './Arrival';

test('player starts beside the parked car and arrival ends at the player camera', () => {
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720 });
  const world = schoolFixture(), scene = new THREE.Scene();
  const player = new PlayerRig(world, scene);
  const drive = new DriveSequence(scene);
  assert.ok(player.root.position.distanceTo(PLAYER_ARRIVAL_POSITION) < 0.001);
  assert.ok(player.root.position.distanceTo(CAR_PARK_POSITION) < 2);
  assert.ok(Math.abs((player.movement.groundHeight(player.root.position) ?? 0) - player.root.position.y) < .1);
  const eye = player.camera.getWorldPosition(new THREE.Vector3());
  drive.startIntro(eye);
  assert.equal(drive.update(8), 'intro');
  assert.ok(drive.camera.position.distanceTo(eye) < .001);
  player.reset();
  assert.ok(player.root.position.distanceTo(PLAYER_ARRIVAL_POSITION) < .001);
});
