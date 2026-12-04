import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RadioGuidance } from './RadioGuidance';
import { SchoolRun } from './SchoolRun';

test('radio advances on arrival and on completed tasks without repeating earlier directions', () => {
  const run = new SchoolRun();
  const radio = new RadioGuidance();
  const nowhere = { stairs: false, basement: false, generator: false, office: false };
  const current = (place = nowhere) => radio.update(run, place);

  assert.equal(current(), null);
  run.readPhone();
  run.sit();
  run.wake();
  assert.equal(current(), 'flashlight');
  run.takeFlashlight();
  assert.equal(current(), 'exit');
  run.discoverExit();
  assert.equal(current(), 'stairs');
  assert.equal(current({ ...nowhere, stairs: true }), 'descend');
  assert.equal(current(), 'descend');
  assert.equal(current({ ...nowhere, basement: true }), 'basement');
  assert.equal(current({ ...nowhere, basement: true, generator: true }), 'fuel');
  assert.equal(current(), 'fuel');

  run.pour(1, 0.1, 70, true);
  assert.equal(current(), 'fuel');
  run.pour(3, 0.1, 70, true);
  assert.equal(current(), 'wires');
  for (let wire = 0; wire < 4; wire++) run.connectWire(wire, wire);
  assert.equal(current(), 'feed');
  run.connectFeed(0, 0);
  run.connectFeed(1, 1);
  assert.equal(current(), 'starter');
  run.pull(2, 0.4);
  assert.equal(current(), 'pullAgain');
  run.pull(2, 0.4);
  assert.equal(current(), 'return');
  assert.equal(current({ ...nowhere, office: true }), 'terminal');
  assert.equal(current(), 'terminal');
  for (let hit = 0; hit < 3; hit++) run.hack(run.hackCenter);
  assert.equal(current(), 'unlock');
  run.openDoor();
  assert.equal(current(), 'leave');
  run.leave();
  assert.equal(current(), 'complete');
});
