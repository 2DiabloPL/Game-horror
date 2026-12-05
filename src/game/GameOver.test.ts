import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SchoolGame } from './SchoolGame';
import { ScreenTransitions } from '../ui/ScreenTransitions';

test('monster capture ends the run and opens the game-over transition', () => {
  const game = Object.create(SchoolGame.prototype) as any;
  let released = 0, stopped = 0, screens = 0;
  Object.assign(game, {
    head: new THREE.Vector3(), player: { root: { position: new THREE.Vector3() } },
    run: {}, monster: { update: () => 'touch' },
    grabs: { releaseAll: () => released++ }, audio: { reset: () => stopped++ },
    transitions: { gameOver: () => { screens++; return Promise.resolve(); } }, caught: false,
  });
  game.updateMonster(.016, new THREE.PerspectiveCamera());
  assert.equal(game.caught, true);
  assert.equal(released, 1);
  assert.equal(stopped, 1);
  assert.equal(screens, 1);
});

test('game-over screen appears after fade to black', async () => {
  const transition = Object.create(ScreenTransitions.prototype) as any;
  const events: string[] = [];
  Object.assign(transition, {
    generation: 0, xr: false,
    defeat: { style: { display: 'none' } },
    defeatPlane: { visible: false }, posterBackdrop: { visible: false },
    fade: async (target: number) => { events.push(`fade:${target}`); },
  });
  await transition.gameOver(() => { events.push('show'); });
  assert.equal(transition.defeat.style.display, 'flex');
  assert.deepEqual(events, ['fade:1', 'show', 'fade:0']);
});
