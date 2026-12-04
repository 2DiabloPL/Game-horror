import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLayout, validLayout } from '../world/LayoutOverrides';
import type { CampusData } from '../world/SceneTypes';

test('layout overrides move nodes, keep the original as baseline and reject bad data', () => {
  const data = {
    nodes: [{ id: 'a', position: [1, 2, 3], rotation: [0, 0, 0, 1], active: true }],
  } as unknown as CampusData;
  const layout = { a: { position: [5, 2, 3], rotation: [0, 1, 0, 0], active: false } };
  assert.ok(validLayout(layout));
  applyLayout(data, layout as never);
  applyLayout(data, layout as never);
  assert.deepEqual(data.nodes[0].position, [5, 2, 3]);
  assert.equal(data.nodes[0].active, false);
  assert.deepEqual(data.nodes[0].baseline?.position, [1, 2, 3]);
  assert.equal(validLayout({ a: { position: [1, 2], rotation: [0, 0, 0, 1], active: true } }), false);
});
