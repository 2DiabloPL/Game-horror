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
  playback.setGuide(guidanceLine('flashlight'));
  playback.update(0);
  await Promise.resolve();
  playback.setGuide(guidanceLine('exit'));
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
      'audio/dialogue/pickupPlayer.wav',
      'audio/dialogue/pickupTK.wav',
      'audio/radio/exit.wav',
    ],
  );
});
