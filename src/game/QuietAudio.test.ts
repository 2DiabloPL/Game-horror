import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SchoolAudio } from '../effects/SchoolAudio';
test('removed knocking and engine tracks never reach the audio loader', async () => {
  const audio = Object.create(SchoolAudio.prototype) as SchoolAudio;
  Object.assign(audio, { unlocked: true, loops: new Map(), pendingLoops: new Map() });
  for (const name of [
    'engine',
    'cough',
    'door',
    'hallway',
    'classroom',
    'step',
    'heartbeat',
    'breathing',
    'rain',
  ]) {
    await assert.doesNotReject(
      () => audio.play(name, new THREE.Vector3(), 1, true),
      name,
    );
  }
});
