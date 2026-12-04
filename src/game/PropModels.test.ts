import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const c = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
test('generator comes from the source school and its old shell stays hidden', () => {
  assert.equal(
    c.nodes.filter((n: any) => n.name === 'School Assets / Generator Body' && n.active)
      .length,
    1,
  );
  const g = c.nodes.find((n: any) => n.name === 'School Assets / Generator Body');
  assert.equal(g.parent, c.director.GeneratorBody);
  assert.ok(g.scale.every((x: number) => x < 0.1));
  assert.ok(!c.nodes.some((n: any) => n.model));
});
