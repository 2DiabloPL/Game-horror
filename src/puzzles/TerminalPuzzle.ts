import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolAudio } from '../effects/SchoolAudio';

export class TerminalPuzzle {
  markerAngle = 0;
  private sector: THREE.Line;
  private submitAfter = 0;
  private windowHit = false;
  private errorUntil = 0;
  private time = 0;

  constructor(
    private world: SchoolWorld,
    private getRun: () => SchoolRun,
    private audio: SchoolAudio,
    private notify: (text: string) => void,
  ) {
    this.sector = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 24 }, () => new THREE.Vector3()),
      ),
      new THREE.LineBasicMaterial({ color: '#80d89a' }),
    );
    world.ref('Sector').add(this.sector);
  }

  submit(elapsed: number): void {
    const run = this.getRun();
    if (run.phase !== 'terminal') {
      this.notify('Terminal nie ma zasilania. Uruchom agregat.');
      return;
    }
    if (elapsed < this.submitAfter) return;
    this.submitAfter = elapsed + 0.22;
    const success = run.hack(this.markerAngle);
    if (!success) this.errorUntil = elapsed + 0.45;
    void this.audio.play(
      success ? 'connect' : 'reject',
      this.world.ref('TerminalButton').getWorldPosition(new THREE.Vector3()),
      0.55,
    );
    this.notify(
      success
        ? this.getRun().phase === 'escape'
          ? 'SYSTEM RESTRYKCJI ZDJĘTY. Otwórz drzwi główne.'
          : `Trafienie ${run.hackStreak}/3. Kolejny sektor.`
        : 'ODMOWA DOSTĘPU. Sekwencja od nowa: 0/3.',
    );
    if (run.hackStreak === 2 && !this.windowHit) {
      this.windowHit = true;
      this.world.ref('Handprint').visible = true;
      void this.audio.play(
        'glass',
        this.world.ref('Handprint').getWorldPosition(new THREE.Vector3()),
        0.9,
      );
    }
  }

  update(dt: number): void {
    this.time += dt;
    const run = this.getRun();
    this.markerAngle = (this.markerAngle + 180 * dt) % 360;
    const angle = THREE.MathUtils.degToRad(this.markerAngle);
    this.world
      .ref('Marker')
      .position.set(Math.cos(angle) * 0.23, Math.sin(angle) * 0.23, 0.105);
    const positions = this.sector.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const a = THREE.MathUtils.degToRad(
        run.hackCenter - 22.5 + (45 * i) / (positions.count - 1),
      );
      positions.setXYZ(i, Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.09);
    }
    positions.needsUpdate = true;
    this.sector.geometry.computeBoundingSphere();
    const text =
      run.phase === 'escape' || run.phase === 'complete'
        ? 'WYJŚCIE ODBLOKOWANE'
        : run.phase === 'terminal'
          ? `TRAF ZIELONY SEKTOR\n${run.hackStreak}/3`
          : 'BRAK ZASILANIA';
    this.world.scene.labels
      .get(String(this.world.ref('ScreenText').userData.sourceId))
      ?.update(text, this.time < this.errorUntil ? '#ee7777' : '#80d89a');
  }

  reset(): void {
    this.markerAngle = 0;
    this.submitAfter = 0;
    this.windowHit = false;
    this.errorUntil = 0;
    this.time = 0;
  }
}
