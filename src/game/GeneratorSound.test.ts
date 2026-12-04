import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generatorGain } from '../effects/GeneratorSound';

test('generator is completely silent before starting and outside its room', () => {
  assert.equal(generatorGain(false, false), 0);
  assert.equal(generatorGain(false, true), 0);
  assert.equal(generatorGain(true, false), 0);
  assert.equal(generatorGain(true, true), 0.7);
});
