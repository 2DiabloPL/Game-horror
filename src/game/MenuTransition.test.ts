import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ScreenTransitions } from '../ui/ScreenTransitions';

test('arrival waits three seconds for black, then for scene and audio before three-second reveal', async () => {
  const transitions = Object.create(ScreenTransitions.prototype) as any;
  transitions.generation = 0;
  const calls: string[] = [];
  let finishBlack!: () => void, finishFrame!: () => void, finishLoading!: () => void;
  transitions.fade = (target: number, duration: number) => {
    calls.push(`fade:${target}:${duration}`);
    if (target === 1) return new Promise<void>(resolve => { finishBlack = resolve; });
    return Promise.resolve();
  };
  const loading = new Promise<void>(resolve => { finishLoading = resolve; });
  const frame = new Promise<void>(resolve => { finishFrame = resolve; });
  const task = transitions.startArrival(loading, () => { calls.push('switch'); return frame; });
  assert.deepEqual(calls, ['fade:1:3000']);
  finishBlack(); await Promise.resolve();
  assert.deepEqual(calls, ['fade:1:3000', 'switch']);
  finishLoading(); await Promise.resolve();
  assert.equal(calls.length, 2);
  finishFrame(); await task;
  assert.deepEqual(calls, ['fade:1:3000', 'switch', 'fade:0:3000']);
});

test('ending shows newspaper, waits five seconds and fades to the credits', async () => {
  const transitions = Object.create(ScreenTransitions.prototype) as any;
  const calls: string[] = [];
  Object.assign(transitions, {
    generation: 0, xr: false,
    ending: { style: { display: 'none' } }, credits: { style: { display: 'none' } },
    posterPlane: { visible: false }, creditsPlane: { visible: false }, posterBackdrop: { visible: false },
    fade: async (target: number, duration: number) => { calls.push(`fade:${target}:${duration}`); },
    wait: async (duration: number) => { calls.push(`wait:${duration}`); },
    slideCredits: async (duration: number) => { calls.push(`slide:${duration}`); },
  });
  await transitions.finish(() => calls.push('newspaper'));
  assert.deepEqual(calls, ['fade:1:1000', 'newspaper', 'fade:0:3000', 'wait:5000', 'fade:1:3000', 'slide:2500']);
  assert.equal(transitions.ending.style.display, 'none');
  assert.equal(transitions.credits.style.display, 'flex');
});
