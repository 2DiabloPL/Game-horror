import * as THREE from 'three';
import { RadioGuidance, routeObjectives, type RadioCue } from '../game/RadioGuidance';
import { dialogueLines, guidanceLine, type DialogueScene } from '../game/SchoolDialogue';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolItem } from '../interactions/SchoolItem';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolAudio } from './SchoolAudio';
import { DialoguePlayback } from './DialoguePlayback';

export class SchoolRadio {
  private readonly item: SchoolItem;
  private readonly indicator: THREE.MeshBasicMaterial;
  private readonly location = new THREE.Vector3();
  private playback: DialoguePlayback;
  private scenes = new Set<DialogueScene>();
  private asideAfter = 0;
  private guidance = new RadioGuidance();
  private runBlend = 0;
  cue: RadioCue | null = null;
  taken = false;

  constructor(
    private world: SchoolWorld,
    private audio: SchoolAudio,
  ) {
    this.playback = new DialoguePlayback(audio);
    const radio = new THREE.Group();
    const plastic = new THREE.MeshStandardMaterial({
      color: '#303c32',
      roughness: 0.9,
      emissive: '#1b231d',
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.17, 0.071), plastic);
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.01, 0.13, 8),
      plastic,
    );
    antenna.position.set(-0.049, 0.145, 0);
    this.indicator = new THREE.MeshBasicMaterial({ color: '#87aa55' });
    const display = new THREE.Mesh(new THREE.PlaneGeometry(0.073, 0.024), this.indicator);
    display.position.set(0, 0.039, 0.036);
    const speaker = new THREE.Mesh(
      new THREE.BoxGeometry(0.086, 0.055, 0.005),
      new THREE.MeshStandardMaterial({ color: '#171c18' }),
    );
    speaker.position.set(0, -0.024, 0.035);
    const authored = world.equipModel('radio', radio, 0.3);
    if (authored) body.visible = false;
    else radio.add(antenna, display, speaker);
    radio.position.set(15.93, 4.34, -33.45);
    radio.rotation.set(Math.PI / 2, 0, 0);
    radio.updateMatrixWorld(true);
    const radioBounds = new THREE.Box3().setFromObject(radio);
    if (!radioBounds.isEmpty()) radio.position.y += 4.254 - radioBounds.min.y;
    radio.visible = false;
    this.item = world.addItem('radio', radio, body);
    world.excludeFlashlight(radio);
  }

  get subtitle() {
    return this.playback.subtitle;
  }

  get routeObjective(): string | undefined {
    return this.cue ? routeObjectives[this.cue] : undefined;
  }

  story(scene: DialogueScene): void {
    if (this.scenes.has(scene)) return;
    this.scenes.add(scene);
    const lines = dialogueLines(scene);
    if (scene === 'greeting') this.playback.enqueue(lines, this.item.object);
    else
      this.playback.enqueue(
        this.taken ? lines : lines.filter((line) => line.speaker === 'Gracz'),
      );
  }

  use(): void {
    if (this.taken) {
      this.repeat();
      return;
    }
    this.item.object.userData.mounted = true;
    this.world.invalidateSolids();
    this.taken = true;
    this.story('pickup');
    this.repeat();
  }

  repeat(): void {
    if (this.taken && this.cue) this.playback.setGuide(guidanceLine(this.cue));
  }

  update(
    run: SchoolRun,
    head: THREE.Vector3,
    floor: number,
    mount: THREE.Object3D,
    elapsed: number,
    moving: boolean,
    phoneShown: boolean,
    sprinting = false,
    dt = 0,
  ): void {
    this.item.object.visible =
      !['morning', 'blackout'].includes(run.phase) && !(this.taken && phoneShown);
    const radio = this.item.object;
    if (this.taken && radio.parent !== mount) {
      mount.add(radio);
      if (mount instanceof THREE.Camera) {
        radio.position.set(-0.38, -0.3, -0.59);
        radio.rotation.set(-0.15, 0.24, -0.1);
      } else {
        radio.position.set(0, 0.09, -0.06);
        radio.rotation.set(-0.65, 0, 0);
      }
    }
    this.runBlend = THREE.MathUtils.damp(
      this.runBlend,
      this.taken && moving && sprinting && mount instanceof THREE.Camera ? 1 : 0,
      9,
      dt,
    );
    if (this.taken && mount instanceof THREE.Camera) {
      const step = elapsed * 16;
      radio.position.set(
        -0.38 + Math.sin(step * 0.5) * 0.04 * this.runBlend,
        -0.3 + Math.sin(step) * 0.035 * this.runBlend,
        -0.59,
      );
      radio.rotation.set(
        -0.15 + Math.sin(step) * 0.045 * this.runBlend,
        0.24,
        -0.1 + Math.sin(step * 0.5) * 0.055 * this.runBlend,
      );
    }
    this.indicator.color.set(this.audio.radioSpeaking ? '#d5eca3' : '#87aa55');
    const at = this.location.copy(head);
    at.y = floor + 0.5;
    const close = (x: number, z: number, radius: number) =>
      (at.x - x) ** 2 + (at.z - z) ** 2 < radius ** 2;
    const basement = floor < 0.6;
    const ground = Math.abs(floor - 3.34) < 0.6;
    const stairs = this.world.ref('StairZone').getWorldPosition(new THREE.Vector3());
    const generator = this.world
      .ref('GeneratorBody')
      .getWorldPosition(new THREE.Vector3());
    const cue = this.guidance.update(run, {
      stairs: ground && close(stairs.x, stairs.z, 4),
      basement,
      generator:
        basement &&
        close(generator.x, generator.z, 3.2) &&
        this.world.zoneContains('GeneratorRoom', at),
      office: ground && at.x > 31.7 && close(33.83, 14.29, 2.5),
    });
    if (run.phase === 'night') this.story('greeting');
    if (cue !== this.cue) {
      this.cue = cue;
      this.asideAfter = Math.max(this.asideAfter, elapsed + 8);
      if (cue === 'descend') this.story('stairs');
      if (cue === 'fuel') this.story('generator');
      if (cue === 'return' || cue === 'terminal') this.story('powered');
      this.repeat();
    }
    if (moving && this.taken && this.playback.idle && elapsed >= this.asideAfter) {
      const asides: DialogueScene[] = ['who', 'why'];
      if (this.scenes.has('ghost')) asides.push('monster');
      const aside = asides.find((scene) => !this.scenes.has(scene));
      if (aside) {
        this.story(aside);
        this.asideAfter = elapsed + 14;
      }
    }
    this.playback.update(elapsed);
  }

  reset(): void {
    this.taken = false;
    this.cue = null;
    this.guidance = new RadioGuidance();
    this.scenes.clear();
    this.asideAfter = 0;
    this.runBlend = 0;
    this.playback = new DialoguePlayback(this.audio);
  }
}
