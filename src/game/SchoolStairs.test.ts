import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const c = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
test('both authored staircases keep their rendered mesh as their collider', () => {
  for (const name of ['Stairs 1', 'Stairs 2', 'Entrance Floor']) {
    const n = c.nodes.find((n: any) => n.name === 'School Assets / ' + name);
    assert.equal(n.meshCollider, n.geometry);
    assert.ok(c.geometries[n.geometry].index.length > 30);
    assert.ok(c.geometries[n.geometry].uv.length > 0);
  }
});
