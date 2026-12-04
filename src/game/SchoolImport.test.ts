import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('authored school additions are included in the playable export', () => {
  const campus = JSON.parse(readFileSync('public/assets/school-campus.json', 'utf8'));
  const updatedSchool = campus.report.building.meshes.includes('Outside Paths');
  const additions = updatedSchool
    ? ['Outside Paths', 'Teachers Desk.003', 'Wooden Door.009', 'Spocznik piętra L']
    : ['Jezdnia', 'Blat dębowy', 'Skrzydło 204', 'Spocznik piętra L'];
  for (const name of additions) {
    assert.ok(
      campus.nodes.some(
        (n: { name: string; active: boolean }) =>
          n.active && n.name === 'School Assets / ' + name,
      ),
      name,
    );
  }
  const exitParents = campus.nodes.filter(
    (n: { name: string; exitLeaf?: boolean }) =>
      n.exitLeaf || n.name === 'School Assets / Skrzydło WEJŚCIE',
  );
  assert.ok(exitParents.length > 0);
  assert.ok(
    exitParents.every((n: { parent: string }) => n.parent === campus.director.ExitHinge),
  );
  assert.equal(
    campus.nodes.find((n: { name: string }) => n.name === 'Annotated stair top landing')
      .active,
    false,
  );
  const legacySteps = campus.nodes.filter(
    (n: { name: string }) => n.name === 'Entrance approach step',
  );
  assert.ok(legacySteps.length > 0);
  assert.ok(legacySteps.every((n: { active: boolean }) => !n.active));
});
