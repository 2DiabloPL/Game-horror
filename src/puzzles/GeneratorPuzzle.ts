import * as THREE from 'three';
import { SchoolParticles } from '../effects/SchoolParticles';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolItem } from '../interactions/SchoolItem';
import type { GrabSystem } from '../interactions/GrabSystem';
import type { SchoolAudio } from '../effects/SchoolAudio';

export class GeneratorPuzzle {
  private cables = new Map<SchoolItem, THREE.Mesh>();
  private cableEnds = new Map<SchoolItem, THREE.Vector3>();
  private ledMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private generatorHome: THREE.Vector3;
  private particles: SchoolParticles;
  private lastPull = -1;

  constructor(
    private world: SchoolWorld,
    private grabs: GrabSystem,
    private getRun: () => SchoolRun,
    private audio: SchoolAudio,
    private notify: (message: string) => void,
  ) {
    this.particles = new SchoolParticles(world.scene.root);
    this.generatorHome = world.ref('GeneratorBody').position.clone();
    for (const item of world.items.filter(
      (item) => !item.socket && (item.kind === 'wire' || item.kind === 'feed'),
    )) {
      const color =
        item.kind === 'feed'
          ? '#181a1c'
          : ['#b32b26', '#247cae', '#b2aa38', '#202323'][item.index];
      const mesh = new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
      );
      world.scene.root.add(mesh);
      this.cables.set(item, mesh);
    }
  }

  removeCap(): void {
    const can = this.world.item('fuelCan');
    if (this.getRun().phase !== 'generator' || can.capOpen) return;
    can.capOpen = true;
    this.world.item('cap').object.visible = false;
    this.notify(
      'Korek zdjęty. Zbliż wylewkę do wlewu i przechyl kanister. Na PC: celuj we wlew i trzymaj LPM.',
    );
    void this.audio.play('click', can.position, 0.6);
  }

  connect(plug: SchoolItem, socket: SchoolItem): boolean {
    if (!socket.socket) return false;
    if (plug.kind !== socket.kind) {
      this.notify('To inny rodzaj gniazda. Dopasuj kabel do właściwego złącza.');
      return false;
    }
    const run = this.getRun();
    const accepted =
      plug.kind === 'wire'
        ? run.connectWire(plug.index, socket.index)
        : run.connectFeed(plug.index, socket.index);
    if (!accepted) {
      this.notify('Niezgodne oznaczenia. Dopasuj przewód do właściwego gniazda.');
      void this.audio.play('reject', socket.position, 0.4);
      return false;
    }
    this.grabs.dock(plug, socket);
    this.particles.spark(socket.position);
    if (socket.data.Indicator !== '0') {
      const indicator = this.world.scene.objects.get(socket.data.Indicator);
      indicator?.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        if (!this.ledMaterials.has(object))
          this.ledMaterials.set(object, object.material);
        object.material = new THREE.MeshBasicMaterial({ color: '#7bc07e' });
      });
    }
    this.notify(`${plug.name} podłączony.`);
    void this.audio.play('connect', socket.position, 0.6);
    return true;
  }

  pull(speed: number, distance: number, hand: number, elapsed: number): void {
    if (elapsed - this.lastPull < 0.45) return;
    const result = this.getRun().pull(speed, distance);
    if (result === 'ignored') return;
    this.lastPull = elapsed;
    if (result === 'not-ready') {
      this.notify('Brakuje przewodów lub kabli siłowych.');
      void this.audio.play(
        'cough',
        this.world.ref('GeneratorBody').getWorldPosition(new THREE.Vector3()),
        0.4,
      );
    }
    if (result === 'started') {
      this.grabs.release(hand);
      this.notify('Agregat działa. Idź na portiernię i naciśnij przycisk otwarcia drzwi.');
      void this.audio.play(
        'engine',
        this.world.ref('GeneratorBody').getWorldPosition(new THREE.Vector3()),
        0.7,
        true,
      );
    }
  }

  update(elapsed: number, dt: number): void {
    this.particles.update(dt);
    const run = this.getRun();
    if (run.powered)
      this.world
        .ref('GeneratorBody')
        .position.copy(this.generatorHome)
        .add(
          new THREE.Vector3(
            Math.sin(elapsed * 61) * 0.004,
            Math.sin(elapsed * 47) * 0.004,
            0,
          ),
        );
    const status = `PRZEWODY ${run.wireCount}/4 · KABLE ${run.feedCount}/2`;
    this.world.scene.labels
      .get(String(this.world.ref('FuseText').userData.sourceId))
      ?.update(status);
    this.world.scene.labels
      .get(String(this.world.ref('FuelText').userData.sourceId))
      ?.update(run.ready ? 'GOTOWY DO STARTU' : 'BRAK POŁĄCZEŃ');
    for (const [item, mesh] of this.cables) {
      const end = item.position;
      const previous = this.cableEnds.get(item);
      if (previous && previous.distanceToSquared(end) < 0.000001) continue;
      this.cableEnds.set(item, end.clone());
      const center = item.anchor.clone().lerp(end, 0.5);
      center.y -= Math.min(0.55, item.anchor.distanceTo(end) * 0.2);
      const curve = new THREE.QuadraticBezierCurve3(item.anchor, center, end);
      mesh.geometry.dispose();
      mesh.geometry = new THREE.TubeGeometry(
        curve,
        16,
        item.kind === 'feed' ? 0.023 : 0.012,
        5,
        false,
      );
    }
  }

  reset(): void {
    this.lastPull = -1;
    this.particles.clear();
    for (const [mesh, material] of this.ledMaterials) {
      if (!Array.isArray(mesh.material)) mesh.material.dispose();
      mesh.material = material;
    }
    this.ledMaterials.clear();
  }
}
