import * as THREE from 'three';
import type { SchoolGame } from '../game/SchoolGame';

/**
 * Warstwa fabuły: napisy krótkofalówki, rekwizyty (krótkofalówka, WD-09),
 * rozpylanie rdzy i finałowa gazeta.
 */
export class SchoolStory {
  private radioElement = document.getElementById('radio')!;
  private radioTag = document.getElementById('radio-tag')!;
  private radioText = document.getElementById('radio-text')!;
  private vision = document.getElementById('vision')!;
  private paper = document.getElementById('newspaper')!;
  private radioProp: THREE.Group;
  private wd09Prop: THREE.Group;
  private radioPosition = new THREE.Vector3();
  private wd09Position = new THREE.Vector3();
  private hatchPosition = new THREE.Vector3();
  private queue: string[] = [];
  private lineLeft = 0;
  private sprayEffect: { points: THREE.Points; until: number } | null = null;
  private glow = 0;

  constructor(private game: SchoolGame) {
    this.radioPosition.copy(this.anchorOffset(0.55, 0.12, 0.35));
    this.wd09Position.copy(this.anchorOffset(-0.55, 0.09, 0.55));
    this.hatchPosition.copy(
      game.world.ref('StairHinge').getWorldPosition(new THREE.Vector3()),
    );
    this.radioProp = this.buildRadio();
    this.wd09Prop = this.buildWd09();
    game.world.scene.root.add(this.radioProp, this.wd09Prop);
    this.radioProp.position.copy(this.radioPosition);
    this.wd09Prop.position.copy(this.wd09Position);
    this.radioProp.visible = false;
    this.wd09Prop.visible = false;
  }

  private anchorOffset(x: number, y: number, z: number): THREE.Vector3 {
    return this.game.world
      .ref('StandAnchor')
      .getWorldPosition(new THREE.Vector3())
      .add(new THREE.Vector3(x, y, z));
  }

  private buildRadio(): THREE.Group {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.2, 0.04),
      new THREE.MeshStandardMaterial({ color: '#20272b', roughness: 0.7, metalness: 0.2 }),
    );
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: '#0d1012', roughness: 0.6 }),
    );
    antenna.position.set(0.022, 0.17, 0);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.009, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#c8db95' }),
    );
    led.position.set(-0.02, 0.06, 0.022);
    const speaker = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, 0.003),
      new THREE.MeshBasicMaterial({ color: '#0a0d0e' }),
    );
    speaker.position.set(0, 0.03, 0.021);
    group.add(body, antenna, led, speaker);
    group.rotation.z = 0.35;
    return group;
  }

  private buildWd09(): THREE.Group {
    const group = new THREE.Group();
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.2, 14),
      new THREE.MeshStandardMaterial({ color: '#1f5fa8', roughness: 0.45, metalness: 0.4 }),
    );
    can.position.y = 0.1;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.045, 14),
      new THREE.MeshStandardMaterial({ color: '#e8ecde', roughness: 0.6 }),
    );
    cap.position.y = 0.222;
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.012, 0.04, 8),
      new THREE.MeshStandardMaterial({ color: '#c8cdd0', roughness: 0.4, metalness: 0.6 }),
    );
    nozzle.position.set(0.03, 0.245, 0);
    nozzle.rotation.z = -0.5;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.047, 0.047, 0.06, 14),
      new THREE.MeshStandardMaterial({ color: '#e8ecde', roughness: 0.7 }),
    );
    band.position.y = 0.13;
    group.add(can, cap, nozzle, band);
    return group;
  }

  say(lines: string | string[], tag = 'KRÓTKOFALÓWKA'): void {
    this.radioTag.textContent = tag;
    for (const line of Array.isArray(lines) ? lines : [lines]) this.queue.push(line);
  }

  flashCaught(): void {
    this.vision.classList.add('caught');
    window.setTimeout(() => this.vision.classList.remove('caught'), 450);
  }

  spray(at: THREE.Vector3): void {
    this.removeSpray();
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 0.06;
      positions[i * 3 + 1] = Math.random() * 0.05;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.06;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: '#b9d6df',
        size: 0.035,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    points.position.copy(at);
    this.game.world.scene.root.add(points);
    this.sprayEffect = { points, until: this.game.elapsed + 1.7 };
  }

  private removeSpray(): void {
    if (!this.sprayEffect) return;
    this.sprayEffect.points.geometry.dispose();
    (this.sprayEffect.points.material as THREE.Material).dispose();
    this.sprayEffect.points.removeFromParent();
    this.sprayEffect = null;
  }

  update(dt: number): void {
    if (this.lineLeft > 0) {
      this.lineLeft -= dt;
      if (this.lineLeft <= 0) this.radioElement.classList.remove('visible');
    }
    if (this.lineLeft <= 0 && this.queue.length) {
      this.radioText.textContent = this.queue.shift()!;
      this.radioElement.classList.add('visible');
      this.lineLeft = 5;
    }

    const run = this.game.run;
    this.radioProp.visible = run.phase === 'night';
    this.wd09Prop.visible = run.phase === 'wd09';
    this.glow += dt;
    const bob = Math.sin(this.glow * 2.2) * 0.03;
    this.radioProp.position.y = this.radioPosition.y + bob;
    this.wd09Prop.rotation.y += dt * 0.8;

    if (this.sprayEffect) {
      const attribute = this.sprayEffect.points.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      for (let i = 0; i < attribute.count; i++)
        attribute.setY(i, attribute.getY(i) + dt * (0.6 + (i % 5) * 0.1));
      attribute.needsUpdate = true;
      const material = this.sprayEffect.points.material as THREE.PointsMaterial;
      material.opacity =
        Math.max(0, (this.sprayEffect.until - this.game.elapsed) / 1.7) * 0.85;
      if (this.game.elapsed > this.sprayEffect.until) this.removeSpray();
    }
  }

  prompt(): string {
    const run = this.game.run;
    if (run.phase === 'drive') return 'E — pomiń jazdę';
    if (run.phase === 'night' && this.radioProp.visible && this.near(this.radioPosition))
      return 'E / spust — podnieś krótkofalówkę';
    if (run.phase === 'wd09' && this.wd09Prop.visible && this.near(this.wd09Position))
      return 'E / spust — weź WD-09';
    if (run.phase === 'hatch' && this.near(this.hatchPosition, 3))
      return 'E / spust — spryskaj zardzewiały właz WD-09';
    return '';
  }

  private near(position: THREE.Vector3, distance = 2.4): boolean {
    return (
      this.game.player.camera.getWorldPosition(new THREE.Vector3()).distanceTo(position) <
      distance
    );
  }

  tryInteract(): boolean {
    const run = this.game.run;
    if (run.phase === 'drive') {
      this.game.skipIntro();
      return true;
    }
    if (run.phase === 'night' && this.near(this.radioPosition)) {
      this.game.takeRadio();
      return true;
    }
    if (run.phase === 'wd09' && this.near(this.wd09Position)) {
      this.game.takeWd09();
      return true;
    }
    if (run.phase === 'hatch' && this.near(this.hatchPosition, 3)) {
      this.game.sprayHatch();
      return true;
    }
    return false;
  }

  showPaper(): void {
    this.paper.hidden = false;
  }

  reset(): void {
    this.queue = [];
    this.lineLeft = 0;
    this.radioElement.classList.remove('visible');
    this.vision.classList.remove('caught');
    this.paper.hidden = true;
    this.radioProp.visible = false;
    this.wd09Prop.visible = false;
    this.removeSpray();
  }
}
