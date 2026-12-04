import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DevNotesStore } from '../../tools/devNotesStore';

test('location comments survive reopening, editing and deletion without changing coordinates', () => {
  const dir = mkdtempSync(join(tmpdir(), 'school-notes-'));
  try {
    const file = join(dir, 'locations.json');
    const note = new DevNotesStore(file).add({
      text: 'Tu agregat',
      position: [1, 3.34, 2],
      rotation: [0, 1, 0],
    });
    const reopened = new DevNotesStore(file);
    assert.equal(reopened.read()[0].text, 'Tu agregat');
    reopened.edit(note.id, 'Tu komputer');
    assert.deepEqual(new DevNotesStore(file).read()[0].position, [1, 3.34, 2]);
    assert.equal(reopened.read()[0].text, 'Tu komputer');
    assert.throws(() => reopened.edit(note.id, 'x'.repeat(5001)));
    reopened.remove(note.id);
    assert.deepEqual(new DevNotesStore(file).read(), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
