import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SchoolRun } from './SchoolRun.ts';

function reachGenerator() {
  const run = new SchoolRun();
  assert.equal(run.phase, 'drive');
  assert.equal(run.arrive(), true);
  assert.equal(run.enterSchool(), true);
  assert.equal(run.readPhone(), true);
  assert.equal(run.sit(), true);
  assert.equal(run.wake(), true);
  assert.equal(run.takeRadio(), true);
  assert.equal(run.discoverExit(), true);
  assert.equal(run.takeWd09(), true);
  assert.equal(run.hideFromChase(), true);
  assert.equal(run.sprayHatch(), true);
  assert.equal(run.openHatch(), true);
  return run;
}

test('scenario follows the drive, walk, lesson, walkie-talkie, chase and hatch order', () => {
  const run = new SchoolRun();
  assert.equal(run.sit(), false);
  assert.equal(run.enterSchool(), false);
  assert.equal(run.arrive(), true);
  assert.equal(run.arrive(), false);
  assert.equal(run.enterSchool(), true);
  assert.equal(run.sit(), false);
  assert.equal(run.readPhone(), true);
  assert.equal(run.sit(), true);
  assert.equal(run.wake(), true);
  assert.equal(run.flashlightTaken, true);
  assert.equal(run.takeRadio(), true);
  assert.equal(run.discoverExit(), true);
  assert.equal(run.takeWd09(), true);
  assert.equal(run.hideFromChase(), true);
  assert.equal(run.sprayHatch(), true);
  assert.equal(run.sprayHatch(), false);
  assert.equal(run.openHatch(), true);
  assert.equal(run.phase, 'generator');
});

test('generator needs four matching wires and both power cables before the lever starts it', () => {
  const run = reachGenerator();
  assert.equal(run.pull(3, 0.6), 'not-ready');
  for (let i = 0; i < 4; i++) {
    assert.equal(run.connectWire(i, (i + 1) % 4), false);
    assert.equal(run.connectWire(i, i), true);
    assert.equal(run.connectWire(i, i), false);
  }
  assert.equal(run.connectWire(4, 4), false);
  assert.equal(run.connectWire(0.5, 0.5), false);
  assert.equal(run.connectFeed(0, 1), false);
  run.connectFeed(0, 0);
  run.connectFeed(1, 1);
  assert.equal(run.ready, true);
  assert.equal(run.pull(NaN, 0.5), 'ignored');
  assert.equal(run.pull(1.79, 0.6), 'ignored');
  assert.equal(run.pull(2, 0.34), 'ignored');
  assert.equal(run.pull(1.8, 0.35), 'started');
  assert.equal(run.phase, 'portiernia');
  assert.equal(run.powered, true);
  assert.equal(run.pull(2, 0.4), 'ignored');
});

test('porter button opens the electric doors and only then can the player leave', () => {
  const run = reachGenerator();
  for (let i = 0; i < 4; i++) run.connectWire(i, i);
  run.connectFeed(0, 0);
  run.connectFeed(1, 1);
  run.pull(2, 0.4);
  assert.equal(run.pressButton(), true);
  assert.equal(run.doorOpen, true);
  assert.equal(run.phase, 'escape');
  assert.equal(run.pressButton(), false);
  assert.equal(run.leave(), true);
  assert.equal(run.phase, 'complete');
  assert.equal(run.leave(), false);
});

test('the exit cannot be discovered before taking the walkie-talkie', () => {
  const run = new SchoolRun();
  run.arrive();
  run.enterSchool();
  run.readPhone();
  run.sit();
  run.wake();
  assert.equal(run.discoverExit(), false);
  assert.equal(run.takeRadio(), true);
  assert.equal(run.discoverExit(), true);
  assert.equal(run.discoverExit(), false);
});
