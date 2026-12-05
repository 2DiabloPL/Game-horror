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
  assert.equal(g.parent, '1471507226');
  const expectedPosition = [17.3474865, 1.8665898, -46.6456451];
  const expectedScale = [0.2187, 0.18225, 0.2187];
  assert.ok(g.position.every((x: number, i: number) => Math.abs(x - expectedPosition[i]) < 0.0001));
  assert.ok(g.scale.every((x: number, i: number) => Math.abs(x - expectedScale[i]) < 0.0001));
  assert.ok(!c.nodes.some((n: any) => n.model));
});
