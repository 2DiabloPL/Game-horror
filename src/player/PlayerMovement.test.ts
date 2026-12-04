import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PlayerMovement } from './PlayerMovement.ts';
import { StarterGesture } from '../puzzles/StarterGesture.ts';
import type { SchoolWorld } from '../world/SchoolWorld.ts';

test('player stays on floor and cannot walk through a wall', () => {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10));
  floor.position.y = -0.1;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 3, 0.2));
  wall.position.set(0, 1.5, -1);
  floor.updateMatrixWorld();
  wall.updateMatrixWorld();
  const world = { activeSolids: () => [floor, wall] } as unknown as SchoolWorld;
  const movement = new PlayerMovement(world);
  for (let i = 0; i < 100; i++) movement.move(new THREE.Vector3(0, 0, -2), 0.016);
  assert.ok(Math.abs(movement.position.y) < 0.01);
  assert.ok(movement.position.z > -1);
});

test('starter counts fast extension once and rearms after return', () => {
  const gesture = new StarterGesture();
  let count = 0;
  for (let i = 0; i < 8; i++) if (gesture.sample(i * 0.06, 0.025)) count++;
  for (let i = 0; i < 20; i++) if (gesture.sample(0.45, 0.016)) count++;
  assert.equal(count, 1);
  gesture.sample(0, 0.05);
  for (let i = 0; i < 8; i++) if (gesture.sample(i * 0.06, 0.025)) count++;
  assert.equal(count, 2);
});

test('VR floor sampling follows head offset rather than playspace origin', () => {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10));
  floor.position.y = -0.1;
  const step = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 2));
  step.position.set(2, 0.1, 0);
  floor.updateMatrixWorld();
  step.updateMatrixWorld();
  const world = { activeSolids: () => [floor, step] } as unknown as SchoolWorld;
  const movement = new PlayerMovement(world);
  movement.move(new THREE.Vector3(), 0.016, new THREE.Vector3(2, 0, 0));
  assert.ok(Math.abs(movement.position.y - 0.2) < 0.01);
});

// To jest test przejścia między trybami kamery, bez udawania prawdziwej sesji WebXR.
test('VR mode and VR restart keep spawn heading and avoid an extra eye-height offset', async () => {
  const { PlayerRig } = await import('./PlayerRig.ts');
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  const spawn = new THREE.Object3D();
  spawn.position.set(0.7, 0.03, -20);
  spawn.rotation.y = Math.PI;
  spawn.updateMatrixWorld();
  const world = { ref: () => spawn, activeSolids: () => [] } as unknown as SchoolWorld;
  const rig = new PlayerRig(world, new THREE.Scene());
  rig.setVR(true);
  assert.equal(rig.camera.position.y, 0);
  assert.ok(rig.camera.getWorldDirection(new THREE.Vector3()).z > 0.99);
  rig.reset(true);
  assert.equal(rig.camera.position.y, 0);
  assert.ok(rig.camera.getWorldDirection(new THREE.Vector3()).z > 0.99);
  rig.setVR(false);
  assert.equal(rig.camera.position.y, 1.5);
  assert.ok(rig.camera.getWorldDirection(new THREE.Vector3()).z > 0.99);
});

test('a ledge above the step limit blocks movement instead of snapping onto a shelf plinth', () => {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10));
  floor.position.y = -0.1;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2, 0.3, 2));
  plinth.position.set(0, 0.15, -2);
  floor.updateMatrixWorld();
  plinth.updateMatrixWorld();
  const world = { activeSolids: () => [floor, plinth] } as unknown as SchoolWorld;
  const movement = new PlayerMovement(world);
  for (let i = 0; i < 120; i++) movement.move(new THREE.Vector3(0, 0, -2.4), 0.016);
  assert.ok(
    movement.position.z > -1,
    `walked into shelf: ${movement.position.toArray()}`,
  );
  assert.ok(Math.abs(movement.position.y) < 0.01);
});

test('a jump can land on a raised platform and cannot be repeated in the air', () => {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10));
  floor.position.y = -0.1;
  const platform = new THREE.Mesh(new THREE.BoxGeometry(2, 0.4, 2));
  platform.position.set(0, 0.2, -2);
  floor.updateMatrixWorld();
  platform.updateMatrixWorld();
  const world = { activeSolids: () => [floor, platform] } as unknown as SchoolWorld;
  const movement = new PlayerMovement(world);
  movement.jump();
  let peak = 0;
  for (let frame = 0; frame < 60; frame++) {
    if (frame === 22) movement.jump();
    movement.move(new THREE.Vector3(0, 0, -3), 0.016);
    peak = Math.max(peak, movement.position.y);
  }
  assert.ok(peak > 0.65 && peak < 0.8, `jump peak was ${peak}`);
  assert.ok(movement.position.z < -1);
  assert.ok(Math.abs(movement.position.y - 0.4) < 0.01);
  movement.jump();
  movement.move(new THREE.Vector3(), 0.016);
  assert.ok(movement.position.y > 0.4);
});

test('a low ceiling stops the rise and the player returns to the floor', () => {
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.2, 10));
  floor.position.y = -0.1;
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 2));
  ceiling.position.set(1.12, 1.9, 0);
  floor.updateMatrixWorld();
  ceiling.updateMatrixWorld();
  const world = { activeSolids: () => [floor, ceiling] } as unknown as SchoolWorld;
  const movement = new PlayerMovement(world);
  movement.jump();
  let peak = 0;
  for (let frame = 0; frame < 60; frame++) {
    movement.move(new THREE.Vector3(), 0.016);
    peak = Math.max(peak, movement.position.y);
  }
  assert.ok(peak > 0.25 && peak < 0.3, `jump peak was ${peak}`);
  assert.ok(Math.abs(movement.position.y) < 0.01);
});

test('desktop sprint travels exactly three times walking distance and releases to walking', async () => {
  const { PlayerRig } = await import('./PlayerRig.ts');
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  const spawn = new THREE.Object3D();
  const world = { ref: () => spawn, activeSolids: () => [] } as unknown as SchoolWorld;
  const rig = new PlayerRig(world, new THREE.Scene());
  rig.update(0, -1, 0.1, false, false);
  const walk = Math.abs(rig.root.position.z);
  assert.ok(Math.abs(walk - 0.36) < 0.00001);
  rig.reset();
  rig.update(0, -1, 0.1, false, false, true);
  assert.ok(Math.abs(Math.abs(rig.root.position.z) / walk - 3) < 0.00001);
  rig.reset();
  rig.update(0, -1, 0.1, false, false, false);
  assert.ok(Math.abs(Math.abs(rig.root.position.z) - walk) < 0.00001);
});

test('standing perspective stays at 1.5 metres after standing and restarting', async () => {
  const { PlayerRig } = await import('./PlayerRig.ts');
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  const anchor = new THREE.Object3D();
  const world = { ref: () => anchor, activeSolids: () => [] } as unknown as SchoolWorld;
  const rig = new PlayerRig(world, new THREE.Scene());
  assert.equal(rig.camera.position.y, 1.5);
  rig.sit(false);
  assert.equal(rig.camera.position.y, 1.18);
  rig.stand(false);
  assert.equal(rig.camera.position.y, 1.5);
  rig.reset();
  assert.equal(rig.camera.position.y, 1.5);
});
