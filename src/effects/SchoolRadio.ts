import * as THREE from 'three';
import { RadioGuidance, radioMessages, type RadioCue } from '../game/RadioGuidance';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolItem } from '../interactions/SchoolItem';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolAudio } from './SchoolAudio';

export class SchoolRadio {
  private readonly item: SchoolItem;
  private readonly indicator: THREE.MeshBasicMaterial;
  private readonly location = new THREE.Vector3();
  private guidance = new RadioGuidance();
  cue: RadioCue | null = null;
  taken = false;

  constructor(
    private world: SchoolWorld,
    private audio: SchoolAudio,
  ) {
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
    radio.add(antenna, display, speaker);
    radio.position.set(10.98, 4.25, 36.515);
    radio.rotation.y = Math.PI;
    radio.visible = false;
    this.item = world.addItem('radio', radio, body);
  }

  get message(): string {
    return this.cue ? radioMessages[this.cue] : '';
  }

  use(): void {
    if (this.taken) {
      this.repeat();
      return;
    }
    this.item.object.userData.mounted = true;
    this.world.invalidateSolids();
    this.taken = true;
  }

  repeat(): void {
    if (this.cue) void this.audio.playRadio(this.cue);
  }

  update(
    run: SchoolRun,
    head: THREE.Vector3,
    floor: number,
    mount: THREE.Object3D,
  ): void {
    this.item.object.visible = !['morning', 'blackout'].includes(run.phase);
    if (!this.taken) return;
    const radio = this.item.object;
    if (radio.parent !== mount) {
      mount.add(radio);
      if (mount instanceof THREE.Camera) {
        radio.position.set(-0.38, -0.3, -0.59);
        radio.rotation.set(-0.15, 0.24, -0.1);
      } else {
        radio.position.set(0, 0.09, -0.06);
        radio.rotation.set(-0.65, 0, 0);
      }
    }
    this.indicator.color.set(this.audio.radioSpeaking ? '#d5eca3' : '#87aa55');
    const at = this.location.copy(head);
    at.y = floor + 0.5;
    const close = (x: number, z: number, radius: number) =>
      (at.x - x) ** 2 + (at.z - z) ** 2 < radius ** 2;
    const basement = floor < 0.6;
    const ground = Math.abs(floor - 3.34) < 0.6;
    const cue = this.guidance.update(run, {
      stairs: ground && close(24.57, 34.8, 2.4),
      basement,
      generator:
        basement && close(16, 37.59, 2.7) && this.world.zoneContains('GeneratorRoom', at),
      office: ground && at.x > 31.7 && close(33.83, 10.29, 2.5),
    });
    if (cue === this.cue) return;
    this.cue = cue;
    this.repeat();
  }

  reset(): void {
    this.taken = false;
    this.cue = null;
    this.guidance = new RadioGuidance();
  }
}
