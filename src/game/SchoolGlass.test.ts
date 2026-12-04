import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('exported school windows preserve Blender glass alpha', () => {
  const campus = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
  const glass = campus.materials['blend:Glass'];
  assert.ok(Math.abs(glass.color[3] - 0.2) < 0.000001);
  assert.equal(glass.transparent, true);
  assert.equal(campus.materials['blend:Window Plastic'].transparent, false);
});

test('window export retains all three panes and rubber seals from the source mesh', () => {
  const campus = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
  const groups = campus.geometries['blendmesh:F0L Windows'].groups;
  // Source: 1098 glass quads and 2928 rubber quads, two triangles per quad.
  assert.equal(groups.find((g: { materialIndex: number }) => g.materialIndex === 1).count, 1098 * 6);
  assert.equal(groups.find((g: { materialIndex: number }) => g.materialIndex === 2).count, 2928 * 6);
});
