import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';

/**
 * Portiernia nie jest już minigrą: to jeden przycisk otwierający drzwi.
 * Klasa pilnuje tylko podświetlenia panelu i ukrywa stary wskaźnik sektora.
 */
export class TerminalPuzzle {
  private time = 0;

  constructor(
    private world: SchoolWorld,
    private getRun: () => SchoolRun,
  ) {
    for (const field of ['Marker', 'Sector'])
      this.world.ref(field).visible = false;
  }

  update(dt: number): void {
    this.time += dt;
    const run = this.getRun();
    const text = run.doorOpen
      ? 'DRZWI OTWARTE'
      : run.phase === 'portiernia'
        ? 'PRZYCISK OTWARCIA\nGŁÓWNE DRZWI'
        : 'BRAK ZASILANIA';
    this.world.scene.labels
      .get(String(this.world.ref('ScreenText').userData.sourceId))
      ?.update(
        text,
        run.phase === 'portiernia' || run.doorOpen ? '#c8db95' : '#80d89a',
      );
  }

  reset(): void {
    this.time = 0;
    for (const field of ['Marker', 'Sector'])
      this.world.ref(field).visible = false;
  }
}
