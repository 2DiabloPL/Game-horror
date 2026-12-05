import { test } from 'node:test';
import assert from 'node:assert/strict';
import { walkSway } from './WalkSway.ts';

test('sway alternates sides once per two steps and stays small', () => {
  const right = walkSway(Math.PI, 1, false);
  const left = walkSway(3 * Math.PI, 1, false);
  assert.ok(right.side > 0 && left.side < 0);
  assert.ok(right.roll < 0 && left.roll > 0);
  assert.ok(Math.abs(right.side) <= 0.02);
  assert.ok(Math.abs(right.roll) <= 0.01);
});

test('eyes dip at every step: lowest when crossing the middle, highest at the sides', () => {
  const middle = walkSway(0, 1, false);
  const side = walkSway(Math.PI, 1, false);
  assert.ok(middle.bob < 0 && side.bob > 0);
  assert.equal(middle.side, 0);
  assert.ok(Math.abs(walkSway(2 * Math.PI, 1, false).bob - middle.bob) < 1e-9);
  assert.ok(side.bob - middle.bob <= 0.045);
});

test('sway is zero when standing still and larger when sprinting', () => {
  assert.equal(walkSway(Math.PI, 0, false).side, 0);
  assert.equal(Math.abs(walkSway(Math.PI, 0, true).roll), 0);
  assert.ok(walkSway(Math.PI, 1, true).side > walkSway(Math.PI, 1, false).side);
});
