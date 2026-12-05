import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DialoguePlayback } from '../effects/DialoguePlayback';
import { dialogueLines, guidanceLine, type VoiceLine } from './SchoolDialogue';

test('dialogue takes turns and then plays the latest guidance for the current objective', async () => {
  const spoken: VoiceLine[] = [];
  const audio = {
    voiceSpeaking: false,
    async playVoice(line: VoiceLine) {
      spoken.push(line);
      this.voiceSpeaking = true;
    },
  };
  const playback = new DialoguePlayback(audio);
  const subtitle = () => playback.subtitle;
  playback.enqueue(dialogueLines('pickup'));
  playback.setGuide(guidanceLine('stairs'));
  playback.update(0);
  await Promise.resolve();
  playback.setGuide(guidanceLine('return'));
  playback.update(4);
  assert.equal(subtitle()?.speaker, 'Gracz');
  assert.equal(spoken.length, 1);
  audio.voiceSpeaking = false;
  playback.update(4.1);
  assert.equal(subtitle(), null);
  playback.update(4.4);
  await Promise.resolve();
  assert.equal(subtitle()?.speaker, 'TK');
  assert.equal(spoken.length, 2);
  audio.voiceSpeaking = false;
  playback.update(6);
  playback.update(6.3);
  assert.deepEqual(
    spoken.map((line) => line.file),
    [
      'audio/player/vc1.mp3',
      'audio/tk/vc2.mp3',
      'audio/tk/vc8.mp3',
    ],
  );
});


test('TK recordings are assigned to their matching lines', async () => {
  const { existsSync } = await import('node:fs');
  const assignments = [
    [dialogueLines('greeting')[0], 1],
    [dialogueLines('pickup')[1], 2],
    [dialogueLines('locked')[1], 3],
    [guidanceLine('stairs'), 4],
    [dialogueLines('ghost')[1], 5],
    [dialogueLines('stairs')[1], 6],
    [dialogueLines('generator')[1], 7],
    [guidanceLine('return'), 8],
  ] as const;
  for (const [line, index] of assignments) {
    assert.equal(line?.file, `audio/tk/vc${index}.mp3`);
    assert.ok(existsSync('public/assets/' + line?.file));
  }
  assert.equal(guidanceLine('flashlight'), null);
  assert.equal(guidanceLine('wires'), null);
});


test('player recordings match their scenes and exist', async () => {
  const { existsSync } = await import('node:fs');
  const lines = [dialogueLines('pickup')[0], dialogueLines('hallway')[0], dialogueLines('locked')[0], dialogueLines('ghost')[0], dialogueLines('ghost')[2], dialogueLines('stairs')[0], dialogueLines('generator')[0], dialogueLines('powered')[0]];
  for (const [i, line] of lines.entries()) {
    assert.equal(line.file, `audio/player/vc${i + 1}.mp3`);
    assert.ok(existsSync('public/assets/' + line.file));
  }
});
