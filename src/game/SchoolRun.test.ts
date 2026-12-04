import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SchoolRun } from './SchoolRun.ts';

function reachGenerator() {
  const run = new SchoolRun();
  assert.equal(run.sit(), false);
  assert.equal(run.openDoor(), false);
  assert.equal(run.readPhone(), true);
  assert.equal(run.sit(), true);
  assert.equal(run.wake(), true);
  assert.equal(run.discoverExit(), false);
  assert.equal(run.takeFlashlight(), true);
  assert.equal(run.discoverExit(), true);
  return run;
}

test('story requires phone, seat, waking and flashlight in this order', () => {
  const run = reachGenerator();
  assert.equal(run.phase, 'generator');
  assert.equal(run.sit(), false);
  assert.equal(run.leave(), false);
});

test('fuel respects cap, distance, tilt and frame-independent duration', () => {
  const run = reachGenerator();
  assert.equal(run.pour(1, 0.1, 90, false), false);
  assert.equal(run.pour(1, 0.151, 90, true), false);
  assert.equal(run.pour(1, 0.1, 60, true), false);
  assert.equal(run.pour(NaN, 0.1, 90, true), false);
  assert.equal(run.pour(1.75, 0.15, 61, true), true);
  assert.equal(run.fuel, 0.5);
  for (let i = 0; i < 175; i++) run.pour(0.01, 0.1, 90, true);
  assert.equal(run.fuel, 1);
  assert.equal(run.ready, false);
});

test('generator requires four unique matching wires, both feeds and two valid pulls', () => {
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
  run.pour(3.5, 0.1, 90, true);
  assert.equal(run.ready, true);
  assert.equal(run.pull(NaN, 0.5), 'ignored');
  assert.equal(run.pull(1.79, 0.6), 'ignored');
  assert.equal(run.pull(2, 0.34), 'ignored');
  assert.equal(run.pull(1.8, 0.35), 'cough');
  assert.equal(run.pull(2, 0.4), 'started');
  assert.equal(run.phase, 'terminal');
  assert.equal(run.pull(2, 0.4), 'ignored');
});

test('terminal requires three consecutive hits, then opening the door before leaving', () => {
  const run = reachGenerator();
  for (let i = 0; i < 4; i++) run.connectWire(i, i);
  run.connectFeed(0, 0);
  run.connectFeed(1, 1);
  run.pour(3.5, 0.1, 90, true);
  run.pull(2, 0.4);
  run.pull(2, 0.4);
  assert.equal(run.hack(70), true);
  assert.equal(run.hack(0), false);
  assert.equal(run.hackStreak, 0);
  assert.equal(run.hack(NaN), false);
  for (let i = 0; i < 3; i++) assert.equal(run.hack(run.hackCenter + 360), true);
  assert.equal(run.leave(), false);
  assert.equal(run.openDoor(), true);
  assert.equal(run.leave(), true);
  assert.equal(run.phase, 'complete');
  assert.equal(run.leave(), false);
});
