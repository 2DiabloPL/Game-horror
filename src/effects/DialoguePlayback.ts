import type * as THREE from 'three';
import type { VoiceLine } from '../game/SchoolDialogue';
import type { SchoolAudio } from './SchoolAudio';

interface QueuedLine {
  line: VoiceLine;
  transmitter?: THREE.Object3D;
}

export class DialoguePlayback {
  private readonly story: QueuedLine[] = [];
  private guide: VoiceLine | null = null;
  private current: { line: VoiceLine; minimumEnd: number; ready: boolean } | null = null;
  private nextAt = 0;

  constructor(private audio: Pick<SchoolAudio, 'playVoice' | 'voiceSpeaking'>) {}

  get subtitle(): VoiceLine | null {
    return this.current?.line ?? null;
  }

  get idle(): boolean {
    return !this.current && !this.story.length && !this.guide;
  }

  enqueue(lines: VoiceLine[], transmitter?: THREE.Object3D): void {
    for (const line of lines) this.story.push({ line, transmitter });
  }

  setGuide(line: VoiceLine | null): void {
    this.guide = line;
  }

  update(elapsed: number): void {
    if (this.current) {
      if (
        !this.current.ready ||
        this.audio.voiceSpeaking ||
        elapsed < this.current.minimumEnd
      )
        return;
      this.current = null;
      this.nextAt = elapsed + 0.24;
    }
    if (elapsed < this.nextAt) return;
    const story = this.story.shift();
    const line = story?.line ?? this.guide;
    if (!line) return;
    if (!story) this.guide = null;
    const duration = line.file ? Math.max(1.05, line.text.length / 28) : 0.8;
    const active = { line, minimumEnd: elapsed + duration, ready: !line.file };
    this.current = active;
    if (line.file)
      void this.audio.playVoice(line, story?.transmitter).then(() => {
        active.ready = true;
      });
  }
}
