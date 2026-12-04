import * as THREE from 'three';
import { WorldLabel } from './WorldLabel';
import type { SchoolRun } from '../game/SchoolRun';

export class Hud {
  private objective = document.getElementById('objective')!;
  private progress = document.getElementById('progress')!;
  private hint = document.getElementById('hint')!;
  private message = document.getElementById('message')!;
  private vrLabel: WorldLabel;
  private vrPanel = new THREE.Group();

  constructor(camera: THREE.Camera) {
    this.vrLabel = new WorldLabel(
      'CEL\nSprawdź dzienniczek w telefonie.\nE / spust — interakcja',
      0.015,
    );
    this.vrLabel.mesh.geometry.dispose();
    this.vrLabel.mesh.geometry = new THREE.PlaneGeometry(1.05, 0.32);
    const backing = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 0.38),
      new THREE.MeshBasicMaterial({
        color: '#101b19',
        transparent: true,
        opacity: 0.88,
        depthTest: false,
      }),
    );
    backing.position.z = -0.008;
    backing.renderOrder = 1000;
    this.vrLabel.mesh.renderOrder = 1001;
    (this.vrLabel.mesh.material as THREE.MeshBasicMaterial).depthTest = false;
    this.vrPanel.add(backing, this.vrLabel.mesh);
    this.vrPanel.position.set(0, -0.38, -1.3);
    camera.add(this.vrPanel);
  }

  ready(): void {
    document.getElementById('loading')!.textContent =
      'IX LO w Gdańsku wczytane. Wsiądź do auta i zacznij poniedziałek.';
    for (const id of ['play', 'fallback', 'reset'])
      (document.getElementById(id) as HTMLButtonElement).disabled = false;
  }

  setMenu(running: boolean, xr: boolean): void {
    document.getElementById('menu')!.classList.toggle('hidden', running || xr);
    document.getElementById('hud')!.classList.toggle('hidden', xr);
    document.getElementById('crosshair')!.classList.toggle('hidden', xr || !running);
    this.vrPanel.visible = xr;
  }

  update(run: SchoolRun, prompt: string, note: string): void {
    this.objective.textContent = run.objective;
    switch (run.phase) {
      case 'drive':
        this.progress.textContent = '07:41 · droga do szkoły';
        break;
      case 'morning':
        this.progress.textContent = 'Poniedziałek · 08:00 · sala 204';
        break;
      case 'chase':
        this.progress.textContent = 'Biegnij!';
        break;
      case 'generator':
        this.progress.textContent = `Przewody ${run.wireCount}/4 · Kable ${run.feedCount}/2`;
        break;
      case 'portiernia':
        this.progress.textContent = 'Portiernia · przycisk otwarcia drzwi';
        break;
      default:
        this.progress.textContent = '';
    }
    this.hint.textContent = prompt;
    this.hint.classList.toggle('hidden', !prompt);
    this.message.textContent = note;
    this.message.classList.toggle('hidden', !note);
    this.vrLabel.update(
      this.wrap(run.objective, 48) +
        '\n' +
        (this.progress.textContent ?? '') +
        '\n' +
        this.wrap(note || prompt, 48),
    );
  }

  private wrap(text: string, width: number): string {
    const lines = [''];
    for (const word of text.split(' ')) {
      if (lines[lines.length - 1].length + word.length > width) lines.push('');
      lines[lines.length - 1] += (lines[lines.length - 1] ? ' ' : '') + word;
    }
    return lines.join('\n');
  }
}
