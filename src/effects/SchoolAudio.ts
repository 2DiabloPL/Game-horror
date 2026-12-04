import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';
import { generatorGain } from './GeneratorSound';

export class SchoolAudio {
  private listener = new THREE.AudioListener();
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private sources = new Set<THREE.PositionalAudio>();
  private loops = new Map<string, THREE.PositionalAudio>();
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
  }

  async play(
    name: string,
    position: THREE.Vector3,
    volume = 0.5,
    loop = false,
    refDistance = 2,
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
    const file =
      name === 'hallway'
        ? 'audio/hallway.wav'
        : name === 'classroom'
          ? 'audio/school-room.wav'
          : name === 'carEngine'
            ? 'audio/engine.wav'
            : this.world.scene.data.audio[name];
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
      const source = new THREE.PositionalAudio(this.listener);
      source.setBuffer(buffer);
      source.setRefDistance(refDistance);
      source.setMaxDistance(35);
      source.setRolloffFactor(0.7);
      source.setVolume(volume);
      if (name === 'engine' || name === 'cough') {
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
        this.generatorSources.delete(source);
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
    this.generatorSources.delete(source);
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

  volume(name: string, volume: number): void {
    this.loops.get(name)?.setVolume(volume);
  }

  /** Pozycja pętli, która jedzie razem z samochodem. */
  moveLoop(name: string, position: THREE.Vector3): void {
    this.loops.get(name)?.position.copy(position);
  }

  /** Syntetyczny pisk opon do finałowego odjazdu. */
  screech(): void {
    if (!this.unlocked) return;
    const context = this.listener.context;
    const duration = 1.1;
    const buffer = context.createBuffer(
      1,
      Math.floor(context.sampleRate * duration),
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const t = i / context.sampleRate;
      const envelope = Math.max(0, 1 - t / duration);
      const wobble = 0.65 + Math.sin(t * 90) * 0.35;
      data[i] = (Math.random() * 2 - 1) * envelope * wobble * 0.5;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1400;
    const gain = context.createGain();
    gain.gain.value = 0.45;
    source.connect(filter).connect(gain).connect(context.destination);
    source.start();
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
