import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { findMonsterRoute } from './MonsterNavigation';
import type { SchoolWorld } from '../world/SchoolWorld';

test('monster route goes around a wall to reach last seen position', () => {
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(30,.2,30), material);
  floor.position.y = -.1;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(.3,3,4), material);
  wall.position.set(2,1.5,0);
  floor.updateMatrixWorld(true); wall.updateMatrixWorld(true);
  const world = { activeSolids: () => [floor, wall] } as unknown as SchoolWorld;
  const route = findMonsterRoute(world, new THREE.Vector3(0,0,0), new THREE.Vector3(4,0,0));
  assert.ok(route.some(point => Math.abs(point.z) > 2.2), JSON.stringify(route));
  assert.ok(route.at(-1)!.distanceTo(new THREE.Vector3(4,0,0)) < 1);
});
