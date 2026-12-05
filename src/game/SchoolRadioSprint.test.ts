import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { SchoolRun } from './SchoolRun';
import { SchoolRadio } from '../effects/SchoolRadio';
import type { SchoolAudio } from '../effects/SchoolAudio';

test('the equipped walkie talkie follows the player while sprinting', () => {
  const world = schoolFixture();
  const audio = {
    radioSpeaking: false,
    voiceSpeaking: false,
    playVoice: async () => {},
  } as unknown as SchoolAudio;
  const radio = new SchoolRadio(world, audio);
  radio.taken = true;
  const run = new SchoolRun();
  run.phase = 'complete';
  const camera = new THREE.PerspectiveCamera();
  const head = new THREE.Vector3(0, 1.5, 0);
  radio.update(run, head, 0, camera, 1, true, false, true, 0.2);
  const model = world.item('radio').object;
  assert.equal(model.parent, camera);
  assert.ok(Math.abs(model.position.x + 0.38) > 0.01);
  radio.update(run, head, 0, camera, 2, false, false, false, 1);
  assert.ok(Math.abs(model.position.x + 0.38) < 0.001);
});
