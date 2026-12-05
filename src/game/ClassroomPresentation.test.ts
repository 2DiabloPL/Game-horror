import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ClassroomPresentation } from '../effects/ClassroomPresentation';
import type { SchoolWorld } from '../world/SchoolWorld';
import { SchoolCutscene } from '../effects/SchoolCutscene';
import { SchoolRun } from './SchoolRun';

test('the board shows the three slides in order and turns off after the last click', () => {
  const load = THREE.TextureLoader.prototype.load;
  const urls: string[] = [];
  THREE.TextureLoader.prototype.load = function(url: string) { urls.push(url); return new THREE.Texture(); };
  try {
    const root = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(.1, 1.8, 3.2));
    root.add(board); root.updateMatrixWorld(true);
    const world = { get: () => board, ref: () => board, scene: { root } } as unknown as SchoolWorld;
    const presentation = new ClassroomPresentation(world);
    assert.deepEqual(urls, ['/assets/classroom-slides/01.png', '/assets/classroom-slides/02.png', '/assets/classroom-slides/03.png']);
    presentation.start();
    assert.equal(presentation.active, true);
    assert.equal(presentation.screen.visible, true);
    const first = (presentation.screen.material as THREE.MeshBasicMaterial).map;
    assert.equal(presentation.advance(), false);
    assert.notEqual((presentation.screen.material as THREE.MeshBasicMaterial).map, first);
    assert.equal(presentation.advance(), false);
    assert.equal(presentation.advance(), true);
    assert.equal(presentation.active, false);
    assert.equal(presentation.screen.visible, false);
  } finally { THREE.TextureLoader.prototype.load = load; }
});

test('presentation frames the board and restores the seated camera after it ends', () => {
  const load = THREE.TextureLoader.prototype.load;
  THREE.TextureLoader.prototype.load = () => new THREE.Texture();
  try {
    const root = new THREE.Group(), playerRoot = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(.1, 1.8, 3.2));
    board.position.set(0, 2, 0); root.add(board);
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, .05, 100);
    playerRoot.position.set(4, 0, 0); playerRoot.add(camera); root.add(playerRoot);
    camera.position.y = 1.5; root.updateMatrixWorld(true);
    const world = { get: () => board, ref: () => board, scene: { root } } as unknown as SchoolWorld;
    const player: any = { root: playerRoot, camera, standingEyeHeight: 1.5, sit() { camera.position.y = 1.18; } };
    const cutscene = new SchoolCutscene(world, player, { setSeated() {} } as any, {} as any, { play: async () => {}, volume() {} } as any);
    cutscene.begin(false);
    const run = new SchoolRun();
    for (let i = 0; i < 80; i++) cutscene.update(.02, run, false);
    root.updateMatrixWorld(true); camera.updateProjectionMatrix();
    const screen = cutscene.presentation.screen;
    const center = screen.getWorldPosition(new THREE.Vector3()).project(camera);
    const corner = screen.localToWorld(new THREE.Vector3(1.568, .882, 0)).project(camera);
    assert.ok(Math.abs(center.x) < .001 && Math.abs(center.y) < .001);
    assert.ok(Math.abs(corner.x) <= .81 && Math.abs(corner.y) <= .81);
    for (let i = 0; i < 3; i++) cutscene.presentation.advance();
    for (let i = 0; i < 55; i++) cutscene.update(.02, run, false);
    assert.ok(camera.position.distanceTo(new THREE.Vector3(0, 1.18, 0)) < .001);
  } finally { THREE.TextureLoader.prototype.load = load; }
});
