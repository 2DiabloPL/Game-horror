import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const c = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
test('facades use the source materials and packed textures', () => {
  for (const name of [
    'F0L Walls',
    'F0R Walls',
    'Pillar Back',
    'Pillar Front',
    'Pillar Mid',
  ]) {
    const n = c.nodes.find((n: any) => n.name === 'School Assets / ' + name);
    assert.ok(c.geometries[n.geometry].uv);
    for (const m of n.materials) assert.ok(m.startsWith('source:'));
  }
});
test('unlit source materials do not emit white light', () => {
  for (const [key, m] of Object.entries(c.materials) as [string, any][])
    if (key.startsWith('source:') && m.name !== 'Lamp')
      assert.deepEqual(m.emissive, [0, 0, 0], m.name);
});
