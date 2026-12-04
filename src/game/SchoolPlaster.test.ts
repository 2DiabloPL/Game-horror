import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('entrance walls and columns share the facade plaster material', () => {
  const campus = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
  const oldPlaster = new Set(['blend:Outside Wall', 'blend:Podcień • tynk mineralny', 'blend:Tynk piaskowoszary', 'blend:Skrzydła • tynk piaskowoszary']);
  for (const name of ['F0L Walls', 'F0R Walls', 'Pillar Back', 'Pillar Front', 'Pillar Mid']) {
    const n = campus.nodes.find((n: { name: string }) => n.name === 'School Assets / ' + name);
    const g = campus.geometries[n.geometry];
    assert.ok(g.uv, name);
    for (const group of g.groups) assert.ok(!oldPlaster.has(n.materials[group.materialIndex]), name);
  }
});
