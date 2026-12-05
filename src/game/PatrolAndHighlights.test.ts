import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { SchoolRun } from './SchoolRun';
import { SchoolMonster } from '../effects/SchoolMonster';
import { PickupHighlight } from '../effects/PickupHighlight';
import { SchoolScares } from '../effects/SchoolScares';

test('monster patrols the real corridor toward room 12 and returns toward room 9', () => {
  const world = schoolFixture(), monster = new SchoolMonster(world, new THREE.Scene()), run = new SchoolRun();
  run.phase = 'generator';
  monster.spawn(new THREE.Vector3(10.2,3.33575,-40.4)); monster.activatePatrol();
  (monster as any).seesPlayer = () => false;
  const feet = new THREE.Vector3(0,0,0), eye = new THREE.Vector3(0,1.5,0);
  for (let i=0;i<270;i++) { world.beginFrame(); monster.update(.05,run,eye,new THREE.Vector3(),feet); }
  assert.ok(monster.object.position.x < -16, monster.object.position.toArray().join(','));
  for (let i=0;i<100;i++) { world.beginFrame(); monster.update(.05,run,eye,new THREE.Vector3(),feet); }
  assert.ok(monster.object.position.x > -14, monster.object.position.toArray().join(','));
  assert.ok(Math.abs(monster.object.position.y - 3.33575) < .1);
});

test('flashlight and radio highlights disappear when each item is taken', () => {
  const world = schoolFixture(), scene = new THREE.Scene(), material = new THREE.MeshBasicMaterial();
  const flashlight = world.item('flashlight'); flashlight.object.visible = true;
  flashlight.object.add(new THREE.Mesh(new THREE.BoxGeometry(.2,.2,.2), material));
  const radioGroup = new THREE.Group(); radioGroup.add(new THREE.Mesh(new THREE.BoxGeometry(.2,.2,.2), material));
  const radio = world.addItem('radio', radioGroup, new THREE.Mesh(new THREE.BoxGeometry(.2,.2,.2), new THREE.MeshBasicMaterial({visible:false})));
  radio.object.visible = true;
  const highlights = new PickupHighlight(world, scene), run = new SchoolRun(); run.phase = 'night';
  const flashLines = scene.children.filter(o => o.name === 'Podnieś: flashlight');
  const radioLines = scene.children.filter(o => o.name === 'Podnieś: radio');
  assert.ok(flashLines.length && radioLines.length);
  highlights.update(run, false, true);
  assert.ok(flashLines.every(o => o.visible) && radioLines.every(o => o.visible));
  run.flashlightTaken = true; highlights.update(run, true, true);
  assert.ok(flashLines.every(o => !o.visible) && radioLines.every(o => !o.visible));
  run.flashlightTaken = false; run.phase = 'morning'; highlights.update(run, false, true);
  assert.ok(flashLines.every(o => !o.visible) && radioLines.every(o => !o.visible));
});

test('basement door becomes investigated only when the player approaches it', () => {
  const world = schoolFixture(), run = new SchoolRun(), camera = new THREE.PerspectiveCamera();
  run.phase = 'generator';
  const root = new THREE.Group(); root.position.set(-20, .02, -37);
  const game: any = {world, run, elapsed: 0, player: {camera, root}, monster: {visible:false, object:new THREE.Group()}, radio:{story(){}}, audio:{play:async()=>{}}, lights:{flashlightOn:false}, vr:{active:false}, notify(){}};
  const scares = new SchoolScares(game);
  camera.position.copy(root.position); camera.updateMatrixWorld(true);
  scares.update(); assert.equal(run.basementDoorInvestigated, false);
  root.position.set(-10,.02,-37); camera.position.copy(root.position); camera.updateMatrixWorld(true);
  scares.update(); assert.equal(run.basementDoorInvestigated, true);
});
