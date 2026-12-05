import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';
import type { Speaker, VoiceLine } from '../game/SchoolDialogue';
import { generatorGain } from './GeneratorSound';
import { radioize } from './RadioVoice';

export const importedSounds: Record<string, string> = {
  nightAmbient: 'audio/imported/ambient.mp3',
  nightSiren: 'audio/siren.wav',
  monsterSound: 'audio/imported/dzwieki_potwor.mp3',
  heartLoop: 'audio/imported/heartbeat.mp3',
  playerSteps: 'audio/imported/kroki.mp3',
  steelDoor: 'audio/imported/open_steeldoor.mp3',
  classroomArrival: 'audio/spozniony.mp3',
};

export class SchoolAudio {
  private listener = new THREE.AudioListener();
  private voice = new THREE.Audio(this.listener);
  private deskRadio = new THREE.PositionalAudio(this.listener).setRefDistance(2);
  private activeVoice: THREE.Audio | THREE.PositionalAudio | null = null;
  private speaker: Speaker | null = null;
  private voiceRequest = 0;
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private sources = new Set<THREE.Audio | THREE.PositionalAudio>();
  private loops = new Map<string, THREE.Audio | THREE.PositionalAudio>();
  private generatorSources = new Map<
    THREE.PositionalAudio,
    { name: string; volume: number }
  >();
  private pendingLoops = new Map<string, number>();
  private nextRequest = 0;
  private generation = 0;
  unlocked = false;

  constructor(
    private world: SchoolWorld,
    private root: THREE.Object3D,
    camera: THREE.Camera,
  ) {
    camera.add(this.listener);
  }

  async unlock(): Promise<void> {
    await this.listener.context.resume();
    this.unlocked = true;
    if (!this.buffers.has('steelDoor')) {
      const loading = new THREE.AudioLoader().loadAsync('/assets/' + importedSounds.steelDoor);
      this.buffers.set('steelDoor', loading);
      void loading.catch(() => { if (this.buffers.get('steelDoor') === loading) this.buffers.delete('steelDoor'); });
    }
  }

  get radioSpeaking(): boolean {
    return this.speaker === 'TK' && this.voiceSpeaking;
  }

  get voiceSpeaking(): boolean {
    return this.activeVoice?.isPlaying ?? false;
  }

  async playVoice(line: VoiceLine, transmitter?: THREE.Object3D): Promise<void> {
    const file = line.file;
    if (!file) return;
    const request = ++this.voiceRequest;
    if (this.activeVoice?.isPlaying) this.activeVoice.stop();
    this.speaker = line.speaker;
    if (!this.buffers.has(file))
      this.buffers.set(file, new THREE.AudioLoader().loadAsync('/assets/' + file));
    // Głos TK idzie przez krótkofalówkę: wąskie pasmo, szum i „kssh”.
    const key = line.speaker === 'TK' ? 'radio:' + file : file;
    if (!this.buffers.has(key))
      this.buffers.set(
        key,
        this.buffers.get(file)!.then((voice) =>
          radioize(voice).catch((error) => {
            console.warn('Efekt krótkofalówki niedostępny', error);
            return voice;
          }),
        ),
      );
    try {
      const buffer = await this.buffers.get(key)!;
      if (request !== this.voiceRequest || !this.unlocked) return;
      const source = transmitter ? this.deskRadio : this.voice;
      transmitter?.add(source);
      this.activeVoice = source;
      source.setVolume(line.speaker === 'TK' ? 0.76 : 0.72);
      source.setBuffer(buffer).play();
    } catch (error) {
      this.buffers.delete(file);
      this.buffers.delete(key);
      console.warn('Nie udało się odtworzyć dialogu', file, error);
    }
  }

  async play(
    name: string,
    position: THREE.Vector3,
    volume = 0.5,
    loop = false,
    refDistance = 2,
    playbackRate = 1,
  ): Promise<void> {
    // Temporarily remove noisy ambience and impact effects reported by the player.
    // Disable at the source, including async requests and scripted scares.
    if (
      [
        'engine',
        'cough',
        'door',
        'hallway',
        'classroom',
        'step',
        'heartbeat',
        'breathing',
        'rain',
        'siren',
        'flicker',
      ].includes(name)
    )
      return;
    if (!this.unlocked || (loop && (this.loops.has(name) || this.pendingLoops.has(name))))
      return;
    const file = importedSounds[name] ?? (
      name === 'hallway'
        ? 'audio/hallway.wav'
        : name === 'classroom'
          ? 'audio/school-room.wav'
          : this.world.scene.data.audio[name]);
    if (!file) return;
    const generation = this.generation;
    const request = ++this.nextRequest;
    if (loop) this.pendingLoops.set(name, request);
    if (!this.buffers.has(name))
      this.buffers.set(name, new THREE.AudioLoader().loadAsync('/assets/' + file));
    try {
      const buffer = await this.buffers.get(name)!;
      if (generation !== this.generation) return;
      if (loop && this.pendingLoops.get(name) !== request) return;
      this.pendingLoops.delete(name);
      const local = ['nightAmbient', 'nightSiren', 'heartLoop', 'playerSteps'].includes(name);
      const source = local ? new THREE.Audio(this.listener) : new THREE.PositionalAudio(this.listener);
      source.setBuffer(buffer);
      source.setPlaybackRate(playbackRate);
      if (source instanceof THREE.PositionalAudio) {
        source.setRefDistance(refDistance);
        source.setMaxDistance(35);
        source.setRolloffFactor(0.7);
      }
      source.setVolume(volume);
      if ((name === 'engine' || name === 'cough') && source instanceof THREE.PositionalAudio) {
        // Async decodes must not produce a loud first frame outside the room.
        source.setVolume(0);
        this.generatorSources.set(source, { name, volume });
      }
      source.setLoop(loop);
      source.position.copy(position);
      this.root.add(source);
      this.sources.add(source);
      if (loop) this.loops.set(name, source);
      source.onEnded = () => {
        this.sources.delete(source);
        if (source instanceof THREE.PositionalAudio) this.generatorSources.delete(source);
        source.removeFromParent();
        source.disconnect();
      };
      source.play();
    } catch (error) {
      console.warn('Nie udało się odtworzyć dźwięku', name, error);
    } finally {
      if (this.pendingLoops.get(name) === request) this.pendingLoops.delete(name);
    }
  }

  stop(name: string): void {
    this.pendingLoops.delete(name);
    const source = this.loops.get(name);
    if (!source) return;
    source.stop();
    source.removeFromParent();
    source.disconnect();
    this.sources.delete(source);
    if (source instanceof THREE.PositionalAudio) this.generatorSources.delete(source);
    this.loops.delete(name);
  }

  update(run: SchoolRun, paused: boolean): void {
    const inRoom = this.world.zoneContains(
      'GeneratorRoom',
      this.listener.getWorldPosition(new THREE.Vector3()),
    );
    for (const [source, info] of this.generatorSources) {
      source.setVolume(
        info.name === 'engine'
          ? generatorGain(run.powered, inRoom)
          : inRoom
            ? info.volume
            : 0,
      );
    }
    const context = this.listener.context;
    if (this.unlocked && paused && context.state === 'running') void context.suspend();
    if (this.unlocked && !paused && context.state === 'suspended') void context.resume();
    this.loops
      .get('breathing')
      ?.position.copy(this.listener.getWorldPosition(new THREE.Vector3()));
  }

  updateLoop(name: string, enabled: boolean, position: THREE.Vector3, volume: number, refDistance = 2, playbackRate = 1): void {
    if (!enabled) {
      this.stop(name);
      return;
    }
    const source = this.loops.get(name);
    if (source) {
      source.position.copy(position);
      source.setVolume(volume);
      source.setPlaybackRate(playbackRate);
    } else void this.play(name, position.clone(), volume, true, refDistance, playbackRate);
  }

  volume(name: string, volume: number): void {
    this.loops.get(name)?.setVolume(volume);
  }

  get activeLoops(): string[] {
    return [...this.loops.keys()];
  }

  get generatorVolume(): number {
    return this.loops.get('engine')?.getVolume() ?? 0;
  }

  get state(): string {
    return this.listener.context.state;
  }

  reset(): void {
    this.generation++;
    this.voiceRequest++;
    if (this.activeVoice?.isPlaying) this.activeVoice.stop();
    this.activeVoice = null;
    this.speaker = null;
    this.deskRadio.removeFromParent();
    for (const source of this.sources) {
      if (source.isPlaying) source.stop();
      source.removeFromParent();
      source.disconnect();
    }
    this.sources.clear();
    this.generatorSources.clear();
    this.loops.clear();
    this.pendingLoops.clear();
  }
}
