import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SchoolScares } from '../effects/SchoolScares';
import { SchoolRun } from './SchoolRun';
import { dialogueLines } from './SchoolDialogue';
import { SchoolRadio } from '../effects/SchoolRadio';
import { RadioGuidance } from './RadioGuidance';

test('classroom arrival recording plays once on the morning entry and resets for a new run', () => {
  const run = new SchoolRun(), root = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  const ghost = new THREE.Group(), handprint = new THREE.Group(); ghost.visible = false; handprint.visible = false;
  const sounds: string[] = [];
  const game: any = {
    run, elapsed: 0, player: { camera, root }, monster: { visible: false, object: new THREE.Group() },
    world: { ref: (name: string) => name === 'Handprint' ? handprint : ghost, zoneContains: () => false },
    radio: { story() {} }, audio: { play: async (name: string) => { sounds.push(name); } },
    lights: { flashlightOn: false }, vr: { active: false }, notify() {},
  };
  const scares = new SchoolScares(game);
  root.position.y = 3.34; camera.position.set(8, 4.84, -35);
  scares.update(); assert.deepEqual(sounds, []);
  camera.position.x = 11;
  scares.update(); scares.update();
  assert.deepEqual(sounds, ['classroomArrival']);
  scares.reset(); scares.update();
  assert.deepEqual(sounds, ['classroomArrival', 'classroomArrival']);
});

test('closed-door line waits until player approaches the exit; first monster sound plays once', () => {
  const run = new SchoolRun(); run.phase = 'terminal';
  const events: string[] = [], camera = new THREE.PerspectiveCamera();
  const ghost = new THREE.Group(), handprint = new THREE.Group(); ghost.visible = false; handprint.visible = false;
  const monster = { visible: false, object: new THREE.Group(), spawn() {} };
  monster.object.position.set(6,0,0);
  let atExit = false;
  const game: any = {
    run, elapsed: 0, player: { camera, root: new THREE.Group() }, monster,
    world: { ref: (name: string) => name === 'Handprint' ? handprint : ghost, zoneContains: (name: string) => name === 'ExitZone' && atExit },
    radio: { story: (scene: string) => events.push(scene) },
    audio: { play: async () => {} }, lights: { flashlightOn: false },
    vr: { active: false }, notify() {},
  };
  const scares = new SchoolScares(game);
  // Avoid the independent scripted repositioning when power has just returned.
  (scares as any).classroomMonsterPlaced = true;
  scares.update(); assert.deepEqual(events, []);
  monster.visible = true; scares.update(); scares.update();
  assert.deepEqual(events, ['monsterHeard']);
  atExit = true; scares.update(); scares.update();
  assert.deepEqual(events, ['monsterHeard', 'powered']);
  scares.reset(); (scares as any).classroomMonsterPlaced = true;
  scares.update(); assert.deepEqual(events, ['monsterHeard', 'powered', 'powered', 'monsterHeard']);
  assert.equal(dialogueLines('monsterHeard')[0].file, 'audio/player/nie_jestem_sam.mp3');
});

test('generator power does not automatically trigger the locked-door scene', () => {
  const radio = Object.create(SchoolRadio.prototype) as any;
  const run = new SchoolRun(); run.phase = 'terminal';
  const scenes: string[] = [];
  Object.assign(radio, {
    item: { object: new THREE.Group() }, indicator: new THREE.MeshBasicMaterial(),
    location: new THREE.Vector3(), audio: { radioSpeaking: false },
    world: { ref: () => new THREE.Group(), zoneContains: () => false },
    guidance: new RadioGuidance(), cue: null, taken: false, runBlend: 0,
    playback: { update() {} }, story: (scene: string) => scenes.push(scene), repeat() {},
  });
  radio.update(run, new THREE.Vector3(18,1,-50), 0, new THREE.PerspectiveCamera(), 0, false, false);
  assert.equal(radio.cue, 'return');
  assert.ok(!scenes.includes('powered'));
});
