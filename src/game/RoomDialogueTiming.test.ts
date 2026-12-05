import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { SchoolRun } from './SchoolRun';
import { SchoolScares } from '../effects/SchoolScares';
import { dialogueLines, guidanceLine } from './SchoolDialogue';

test('door dialogue starts close to the steel door and generator dialogue only after entering the room', () => {
  const world = schoolFixture(), run = new SchoolRun(); run.phase = 'generator';
  const camera = new THREE.PerspectiveCamera(), root = new THREE.Group(), events: string[] = [];
  const game: any = {world, run, elapsed: 0, player: {camera, root}, monster: {visible:false, object:new THREE.Group()}, radio:{story:(name:string)=>events.push(name)}, audio:{play:async()=>{}}, lights:{flashlightOn:false}, vr:{active:false}, notify(){}};
  const scares = new SchoolScares(game);
  const move = (x: number) => { root.position.set(x,.02,-37); camera.position.set(x,1.52,-37); camera.updateMatrixWorld(true); scares.update(); };
  move(-15); move(-11.2);
  assert.equal(run.basementDoorInvestigated, false);
  assert.ok(!events.includes('stairs'));
  move(-10.2);
  assert.equal(run.basementDoorInvestigated, true);
  assert.equal(events.filter(x => x === 'stairs').length, 1);
  for (let i=0;i<6;i++) run.oilGear(i);
  move(-9.1);
  assert.ok(!events.includes('generator'));
  move(-8); move(-7);
  assert.equal(events.filter(x => x === 'generator').length, 1);
});

test('subtitles use the provided recorded wording for the generator route', () => {
  assert.equal(dialogueLines('stairs')[0].text, 'Nie mogę otworzyć drzwi.');
  assert.match(dialogueLines('stairs')[1].text, /sali nr 12/);
  assert.equal(dialogueLines('generator')[0].text, 'Co mam tu robić?');
  assert.match(dialogueLines('generator')[1].text, /kable są porozłączane/);
  assert.match(dialogueLines('locked')[1].text, /kamery nadal działają/);
  assert.match(guidanceLine('stairs')!.text, /sali 12/);
});
