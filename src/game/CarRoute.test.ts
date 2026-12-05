import { test } from 'node:test';
import assert from 'node:assert/strict';
import { schoolFixture } from './SchoolFixture';

test('barriers across the car route remain hidden and noncollidable after reset', () => {
  const world = schoolFixture();
  const barriers = ['004', '005'].map(n => world.get(`school:School Assets / barierka.${n}`));
  const check = () => {
    for (const barrier of barriers) {
      assert.equal(barrier.visible, false);
      assert.equal(world.activeSolids().some(mesh => world.belongsTo(mesh, barrier)), false);
    }
  };
  check(); world.reset(); check();
  assert.equal(world.get('school:School Assets / barierka.003').visible, true);
});
