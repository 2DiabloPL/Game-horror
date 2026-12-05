import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SchoolRun } from './SchoolRun';
import { nextDoorGoal, DoorHighlight } from '../effects/DoorHighlight';
import { SchoolPopulation } from '../effects/SchoolPopulation';
import { schoolFixture } from './SchoolFixture';

test('door target follows the actual task and is cleared when no door is needed', () => {
  const run = new SchoolRun(), outside = new THREE.Vector3(30, 3.34, 0);
  assert.equal(nextDoorGoal(run, outside, false), null);
  run.phoneRead = true;
  assert.equal(nextDoorGoal(run, outside, false), 'classroom');
  assert.equal(nextDoorGoal(run, new THREE.Vector3(11,3.34,-36), false), null);
  run.phase = 'night';
  assert.equal(nextDoorGoal(run, outside, false), null);
  run.flashlightTaken = true;
  assert.equal(nextDoorGoal(run, outside, false), 'exit');
  run.phase = 'generator';
  assert.equal(nextDoorGoal(run, outside, false), 'basement');
  run.basementDoorInvestigated = true;
  assert.equal(nextDoorGoal(run, outside, false), 'room12');
  assert.equal(nextDoorGoal(run, outside, true), 'basement');
  for (let i=0;i<6;i++) run.oilGear(i);
  assert.equal(nextDoorGoal(run, new THREE.Vector3(-15,0,-38), false), 'basement');
  assert.equal(nextDoorGoal(run, new THREE.Vector3(10,0,-40), false), null);
  run.phase = 'terminal';
  assert.equal(nextDoorGoal(run, outside, false), 'office');
  run.phase = 'escape';
  assert.equal(nextDoorGoal(run, outside, false), 'office');
  assert.equal(nextDoorGoal(run, new THREE.Vector3(33.83, 3.34, 14.29), false), 'lever');
  run.phase = 'escape'; run.doorOpen = true;
  assert.equal(nextDoorGoal(run, outside, false), 'exit');
  run.phase = 'complete';
  assert.equal(nextDoorGoal(run, outside, false), null);
});

test('door outlines ignore depth and follow the moving door', () => {
  const world = schoolFixture(), scene = new THREE.Scene();
  const door = world.get('school:School Assets / Wooden Door.046');
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1,2,.1), new THREE.MeshBasicMaterial());
  door.add(mesh);
  const highlight = new DoorHighlight(world, scene), run = new SchoolRun();
  run.phase = 'generator'; run.basementDoorInvestigated = true;
  highlight.update(run, new THREE.Vector3(30,3.34,0), false, true);
  const line = scene.children.find(child => child.name === 'Cel: room12') as THREE.LineSegments;
  assert.ok(line?.visible);
  assert.equal((line.material as THREE.Material).depthTest, false);
  const before = line.matrix.clone();
  door.rotation.y += .5;
  highlight.update(run, new THREE.Vector3(30,3.34,0), false, true);
  assert.equal(before.equals(line.matrix), false);
  highlight.update(run, new THREE.Vector3(30,3.34,0), false, false);
  assert.equal(line.visible, false);
});

test('player body remains hidden when sitting and standing on desktop and VR', () => {
  const population = Object.create(SchoolPopulation.prototype) as any;
  const body = { object: new THREE.Group(), actions: new Map() };
  population.body = body;
  for (const xr of [false, true]) {
    population.setSeated(true, xr);
    assert.equal(body.object.visible, false);
    population.beginStand();
    assert.equal(body.object.visible, false);
    population.setSeated(false, xr);
    assert.equal(body.object.visible, false);
  }
});
