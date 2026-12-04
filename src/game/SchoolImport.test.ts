import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
const c = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
test('one source school is published with no legacy building meshes', () => {
  for (const name of [
    'Outside Paths',
    'Stairs 1',
    'Stairs 2',
    'F0R Floor',
    'Wooden Door.009',
  ])
    assert.equal(
      c.nodes.filter((n: any) => n.name === 'School Assets / ' + name).length,
      1,
      name,
    );
  assert.ok(Object.keys(c.geometries).every((k) => k.startsWith('source:')));
  assert.ok(!c.nodes.some((n: any) => n.model));
  assert.equal(c.report.missingAssets.length, 0);
  for (const m of Object.values(c.materials) as any[])
    for (const field of ['map', 'normalMap'])
      if (m[field]) {
        assert.ok(m[field].startsWith('textures/source/'));
        assert.ok(existsSync('public/assets/' + m[field]));
      }
  assert.equal(c.report.packedTextures, 21);
});
