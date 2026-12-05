import * as THREE from 'three';
import { WorldLabel } from './WorldLabel';
import type { VoiceLine } from '../game/SchoolDialogue';
import type { SchoolRun } from '../game/SchoolRun';

export class Hud {
  private menu = document.getElementById('menu')!;
  private play = document.getElementById('play')!;
  private playLabel = document.getElementById('play-label')!;
  private reset = document.getElementById('reset')!;
  private context = document.getElementById('menu-context')!;
  private objective = document.getElementById('objective')!;
  private progress = document.getElementById('progress')!;
  private hint = document.getElementById('hint')!;
  private message = document.getElementById('message')!;
  private dialogue = document.getElementById('dialogue')!;
  private speaker = document.getElementById('dialogue-speaker')!;
  private line = document.getElementById('dialogue-line')!;
  private vrLabel: WorldLabel;
  private vrPanel = new THREE.Group();

  constructor(camera: THREE.Camera) {
    this.vrLabel = new WorldLabel(
      'CEL\nSprawdź plan lekcji w telefonie.\nE / spust — interakcja',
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
    document.getElementById('loading')!.classList.add('hidden');
<<<<<<< HEAD
    for (const id of ['play', 'reset'])
=======
    for (const id of ['play', 'fallback', 'reset'])
>>>>>>> 69ff2ccde3706c6a248b8e5b1c31bf1cd3d7bdaa
      (document.getElementById(id) as HTMLButtonElement).disabled = false;
  }

  setMenu(running: boolean, xr: boolean, started = false, phoneCamera = false): void {
    const show = !running && !xr;
    const justOpened = show && this.menu.classList.contains('hidden');
    this.menu.classList.toggle('hidden', !show);
    if (show) {
      const label = started ? 'Wznów — PC' : 'Graj — PC';
      if (this.playLabel.textContent !== label) {
        this.playLabel.textContent = label;
<<<<<<< HEAD
        this.context.textContent = started ? 'Gra wstrzymana' : 'Horror na PC';
=======
        this.context.textContent = started ? 'Gra wstrzymana' : 'Horror na PC';
>>>>>>> 69ff2ccde3706c6a248b8e5b1c31bf1cd3d7bdaa
      }
      this.reset.classList.toggle('hidden', !started);
      if (justOpened) this.play.focus({ preventScroll: true });
    }
    document.getElementById('hud')!.classList.toggle('hidden', !running || xr);
    document
      .getElementById('crosshair')!
      .classList.toggle('hidden', xr || !running || phoneCamera);
    this.vrPanel.visible = xr;
  }

  update(
    run: SchoolRun,
    prompt: string,
    note: string,
    routeObjective: string | undefined,
    subtitle: VoiceLine | null,
    radioTaken: boolean,
  ): void {
    const objective = routeObjective ?? run.objective;
    if (this.objective.textContent !== objective) this.objective.textContent = objective;
    this.progress.textContent =
      run.phase === 'generator'
        ? `Rura paliwa ${run.fuelHoseConnected ? '✓' : '—'} · Przewody ${run.wireCount}/4 · Kabel ${run.feedCount}/2`
        : run.phase === 'terminal'
          ? `Terminal ${run.hackStreak}/3`
          : run.phase === 'morning'
            ? 'Sala 9 · parter'
            : run.phase === 'night' && !radioTaken
              ? 'Krótkofalówka leży na biurku nauczyciela w sali 9.'
              : '';
    this.hint.textContent = prompt;
    this.hint.classList.toggle('hidden', !prompt);
    this.message.textContent = note;
    this.message.classList.toggle('hidden', !note);
    this.dialogue.classList.toggle('hidden', !subtitle);
    if (subtitle) {
      if (this.speaker.textContent !== subtitle.speaker)
        this.speaker.textContent = subtitle.speaker;
      if (this.line.textContent !== subtitle.text) this.line.textContent = subtitle.text;
    }
    this.vrLabel.update(
      'AKTUALNE ZADANIE\n' +
        this.wrap(objective, 48) +
        '\n' +
        (this.progress.textContent ?? '') +
        '\n' +
        this.wrap(
          subtitle ? `${subtitle.speaker}: ${subtitle.text}` : note || prompt,
          48,
        ),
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
