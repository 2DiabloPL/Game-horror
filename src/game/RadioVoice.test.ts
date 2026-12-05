import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RADIO_LEAD, RADIO_TAIL, radioTiming } from '../effects/RadioVoice.ts';

test('radio transmission adds a lead-in squelch and a tail after the voice', () => {
  const { voiceEnd, frames } = radioTiming(2, 44100);
  assert.equal(voiceEnd, RADIO_LEAD + 2);
  assert.equal(frames, Math.ceil((RADIO_LEAD + 2 + RADIO_TAIL) * 44100));
});

test('radio timing stays valid for a near-empty clip', () => {
  const { voiceEnd, frames } = radioTiming(0, 22050);
  assert.equal(voiceEnd, RADIO_LEAD);
  assert.ok(frames > 0);
});
