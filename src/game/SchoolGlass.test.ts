import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const c = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
test('source glazing preserves alpha and opaque window frames', () => {
  assert.ok(Math.abs(c.materials['source:Glass'].color[3] - 0.2) < 1e-6);
  assert.equal(c.materials['source:Glass'].transparent, true);
  assert.equal(c.materials['source:Window Plastic'].transparent, false);
});
test('window export preserves multiple material groups and UV coordinates', () => {
  const n = c.nodes.find((n: any) => n.name === 'School Assets / F0L Windows'),
    g = c.geometries[n.geometry];
  assert.ok(g.groups.length >= 3);
  assert.ok(g.uv.length > 0);
  for (const group of g.groups) assert.ok(c.materials[n.materials[group.materialIndex]]);
});
