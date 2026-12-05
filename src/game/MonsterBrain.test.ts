import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inViewCone, nextMonsterMode } from './MonsterBrain.ts';

const eye = new THREE.Vector3(0, 1.6, 0);
const forward = new THREE.Vector3(0, 0, -1);
const at = (angleDeg: number, distance: number) => {
  const a = THREE.MathUtils.degToRad(angleDeg);
  return new THREE.Vector3(Math.sin(a) * distance, 1.6, -Math.cos(a) * distance);
};

test('monster is seen straight ahead and not behind the player', () => {
  assert.equal(inViewCone(eye, forward, at(0, 10)), true);
  assert.equal(inViewCone(eye, forward, at(180, 10)), false);
});

test('view cone includes exactly 35 degrees and 25 metres but nothing beyond', () => {
  assert.equal(inViewCone(eye, forward, at(35, 10)), true);
  assert.equal(inViewCone(eye, forward, at(35.5, 10)), false);
  assert.equal(inViewCone(eye, forward, at(0, 25)), true);
  assert.equal(inViewCone(eye, forward, at(0, 25.01)), false);
});

test('a target at the eye position or with NaN input is never seen', () => {
  assert.equal(inViewCone(eye, forward, eye.clone()), false);
  assert.equal(inViewCone(eye, forward, new THREE.Vector3(NaN, 0, -3)), false);
  assert.equal(inViewCone(eye, new THREE.Vector3(NaN, 0, 0), at(0, 5)), false);
});

test('monster stays hidden in the morning, blackout and after escape', () => {
  for (const phase of ['morning', 'blackout', 'complete'] as const)
    assert.equal(
      nextMonsterMode({ phase, spawned: true, seen: true, sameFloor: true }),
      'hidden',
    );
  assert.equal(
    nextMonsterMode({ phase: 'night', spawned: false, seen: true, sameFloor: true }),
    'hidden',
  );
});

test('at night the monster chases only while seen on the same floor', () => {
  for (const phase of ['night', 'generator', 'terminal', 'escape'] as const) {
    const base = { phase, spawned: true };
    assert.equal(nextMonsterMode({ ...base, seen: true, sameFloor: true }), 'chase');
    assert.equal(nextMonsterMode({ ...base, seen: true, sameFloor: false }), 'idle');
    assert.equal(nextMonsterMode({ ...base, seen: false, sameFloor: true }), 'idle');
  }
});
