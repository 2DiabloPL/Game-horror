import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { GeneratorMotion } from '../effects/GeneratorMotion';
import { SeatHighlight } from '../effects/SeatHighlight';
import { SchoolRun } from './SchoolRun';
import { DriveSequence } from '../effects/DriveSequence';

test('generator pistons oppose each other and flywheel speeds up from rest', () => {
  const world = schoolFixture(), motion = new GeneratorMotion(world);
  const parts = (motion as any).pistons as {object: THREE.Object3D; home: THREE.Vector3; stroke: THREE.Vector3; side: number}[];
  assert.equal(parts.length, 4);
  const wheel = world.get('school:School Assets / FlyWheel'), homeRotation = wheel.quaternion.clone();
  motion.update(.5, false);
  assert.ok(wheel.quaternion.angleTo(homeRotation) < 1e-6);
  motion.update(.5, true);
  const phase1 = (motion as any).phase;
  const left = parts[0].object.position.clone().sub(parts[0].home).dot(parts[0].stroke);
  const right = parts[3].object.position.clone().sub(parts[3].home).dot(parts[3].stroke);
  assert.ok(left * right < 0);
  assert.ok(wheel.quaternion.angleTo(homeRotation) > .01);
  motion.update(.5, true);
  assert.ok((motion as any).phase - phase1 > phase1);
  world.scene.root.updateMatrixWorld(true);
  for (const part of parts) {
    const worldOrigin = part.object.parent!.localToWorld(part.home.clone());
    const worldStroke = part.object.parent!.localToWorld(part.home.clone().add(part.stroke));
    assert.ok(Math.abs(worldOrigin.distanceTo(worldStroke) - .1) < .001);
  }
  motion.reset();
  assert.ok(wheel.quaternion.angleTo(homeRotation) < 1e-6);
  for (const part of parts) assert.ok(part.object.position.distanceTo(part.home) < 1e-6);
});

test('seat highlight is shown only while sitting is the active objective', () => {
  const world = schoolFixture(), scene = new THREE.Scene();
  const chair = world.get('school:School Assets / Student Chair.003');
  chair.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1), new THREE.MeshBasicMaterial()));
  const highlight = new SeatHighlight(world, scene), run = new SchoolRun();
  const line = scene.children.find(object => object.name === 'Cel: krzesło')!;
  assert.ok(line);
  highlight.update(run, true); assert.equal(line.visible, false);
  run.phoneRead = true;
  highlight.update(run, true); assert.equal(line.visible, true);
  run.phase = 'blackout';
  highlight.update(run, true); assert.equal(line.visible, false);
  run.phase = 'morning'; highlight.update(run, false); assert.equal(line.visible, false);
});

test('departure signals fade when the car starts moving', () => {
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 720 });
  const drive = new DriveSequence(new THREE.Scene());
  drive.startOutro(new THREE.Vector3(46, 2.6, 3.5));
  drive.update(2.89);
  assert.equal(drive.departureStarted, false);
  const car = (drive as any).car.object as THREE.Group;
  const before = car.position.z;
  drive.update(.02);
  assert.equal(drive.departureStarted, true);
  assert.ok(car.position.z < before);
});
