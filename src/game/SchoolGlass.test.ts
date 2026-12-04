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

test('window export retains the glass and rubber faces from both supported source layouts', () => {
  const campus = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
  const groups = campus.geometries['blendmesh:F0L Windows'].groups;
  const updatedSchool = campus.report.building.meshes.includes('Outside Paths');
  const [glassQuads, sealQuads] = updatedSchool ? [1080, 2880] : [1098, 2928];
  assert.equal(
    groups.find((g: { materialIndex: number }) => g.materialIndex === 1).count,
    glassQuads * 6,
  );
  assert.equal(
    groups.find((g: { materialIndex: number }) => g.materialIndex === 2).count,
    sealQuads * 6,
  );
});
