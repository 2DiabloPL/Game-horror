import * as THREE from 'three';
import { SchoolParticles } from '../effects/SchoolParticles';
import { GeneratorMotion } from '../effects/GeneratorMotion';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolItem } from '../interactions/SchoolItem';
import type { GrabSystem } from '../interactions/GrabSystem';
import type { SchoolAudio } from '../effects/SchoolAudio';
import {
  cableLength,
  isCable,
  matchesSocket,
  socketKind,
} from '../interactions/CableConnection';

export class GeneratorPuzzle {
  private cables = new Map<
    SchoolItem,
    { mesh: THREE.Mesh; start: THREE.Vector3; end: THREE.Vector3 }
  >();
  private supply: THREE.Mesh;
  private supplyEnds = [
    new THREE.Vector3(Infinity, 0, 0),
    new THREE.Vector3(Infinity, 0, 0),
  ];
  private markers = new Map<
    SchoolItem,
    THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>
  >();
  private generatorHome: THREE.Vector3;
  private leverHome: THREE.Quaternion;
  private leverTurn = 0;
  private particles: SchoolParticles;
  private readonly motion: GeneratorMotion;
  private lastPull = -1;
  private selected: SchoolItem | null = null;
  private held: SchoolItem | null = null;
  constructor(
    private world: SchoolWorld,
    private grabs: GrabSystem,
    private getRun: () => SchoolRun,
    private audio: SchoolAudio,
    private notify: (message: string) => void,
  ) {
    this.particles = new SchoolParticles(world.scene.root);
    this.motion = new GeneratorMotion(world);
    this.generatorHome = world.ref('GeneratorBody').position.clone();
    this.leverHome = world.ref('Starter').quaternion.clone();
    for (const item of world.items.filter((i) => isCable(i) && i.kind !== 'feed')) {
      const color =
        item.kind === 'fuelHose'
          ? '#272a28'
          : ['#c33d32', '#328bdd', '#cfb53b', '#252b2f'][item.index];
      const mesh = new THREE.Mesh(
        new THREE.BufferGeometry(),
        new THREE.MeshStandardMaterial({ color, roughness: 0.8 }),
      );
      mesh.name = item.kind === 'fuelHose' ? 'Fuel hose' : `Wire ${item.index}`;
      world.scene.root.add(mesh);
      this.cables.set(item, {
        mesh,
        start: new THREE.Vector3(Infinity, 0, 0),
        end: new THREE.Vector3(Infinity, 0, 0),
      });
    }
    this.supply = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ color: '#202a30', roughness: 0.8 }),
    );
    this.supply.name = 'Supply cable A-B';
    world.scene.root.add(this.supply);
    for (const item of world.items.filter(
      (i) => i.socket && ['wire', 'feed', 'fuelInlet'].includes(i.kind),
    )) {
      const marker = new THREE.Mesh(
        new THREE.TorusGeometry(0.12, 0.009, 8, 32),
        new THREE.MeshBasicMaterial({
          color: '#83a3b6',
          transparent: true,
          opacity: 0.38,
          depthWrite: false,
        }),
      );
      marker.rotation.x = -Math.PI / 2;
      marker.position.y = item.kind === 'fuelInlet' ? 0.07 : -0.11;
      item.object.add(marker);
      this.markers.set(item, marker);
    }
  }
  highlight(socket: SchoolItem | null, held: SchoolItem | null): void {
    this.selected = socket;
    this.held = held;
  }
  nearestSocket(plug: SchoolItem, distance = 0.2): SchoolItem | null {
    let nearest: SchoolItem | null = null,
      best = distance;
    for (const socket of this.world.items) {
      if (!socket.visible || !socket.socket || socket.kind !== socketKind(plug)) continue;
      const d = socket.position.distanceTo(plug.position);
      if (d < best) {
        best = d;
        nearest = socket;
      }
    }
    return nearest;
  }
  connect(plug: SchoolItem, socket: SchoolItem): boolean {
    if (!isCable(plug) || plug.connected || !socket.socket) return false;
    if (!matchesSocket(plug, socket)) {
      this.notify('Dopasuj oznaczenie i kolor przewodu do gniazda.');
      void this.audio.play('reject', socket.position, 0.3);
      return false;
    }
    if (
      plug.anchor.distanceTo(socket.position) > cableLength(plug) + 0.05 ||
      plug.position.distanceTo(socket.position) > 2.7
    ) {
      this.notify('Podejdź z końcówką bliżej gniazda.');
      return false;
    }
    const run = this.getRun();
    const accepted =
      plug.kind === 'fuelHose'
        ? run.connectFuelHose()
        : plug.kind === 'wire'
          ? run.connectWire(plug.index, socket.index)
          : run.connectFeed(plug.index, socket.index);
    if (!accepted) return false;
    this.grabs.dock(plug, socket);
    this.particles.spark(socket.position);
    this.notify(
      plug.kind === 'fuelHose'
        ? 'Rura podłączona. Fuel Output → Fuel Input.'
        : `${plug.name} podłączony. Gniazdo świeci na zielono.`,
    );
    void this.audio.play('connect', socket.position, 0.5);
    return true;
  }
  pull(speed: number, distance: number, hand: number, elapsed: number): void {
    if (elapsed - this.lastPull < 0.45) return;
    const result = this.getRun().pull(speed, distance);
    if (result === 'ignored') return;
    this.lastPull = elapsed;
    this.leverTurn = 1;
    if (result === 'not-ready') {
      this.notify(
        'Podłącz rurę paliwa, cztery małe przewody i oba końce kabla siłowego.',
      );
      void this.audio.play(
        'cough',
        this.world.ref('GeneratorBody').getWorldPosition(new THREE.Vector3()),
        0.4,
      );
    }
    if (result === 'cough') {
      this.notify('Silnik kaszle. Obróć dźwignię jeszcze raz.');
      void this.audio.play('cough', this.world.item('starter').position, 0.8);
    }
    if (result === 'started') {
      this.grabs.release(hand);
      this.notify('Agregat działa. Wróć do dyżurki i odblokuj terminal.');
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
    this.leverTurn = Math.max(0, this.leverTurn - dt * 1.6);
    this.world.ref('Starter').quaternion.copy(this.leverHome).multiply(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.leverTurn * 1.8),
    );
    const run = this.getRun();
    this.motion.update(dt, run.powered);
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
    this.world.scene.labels
      .get(String(this.world.ref('FuseText').userData.sourceId))
      ?.update(`PRZEWODY ${run.wireCount}/4\nKABEL SIŁOWY ${run.feedCount}/2`);
    this.world.scene.labels
      .get(String(this.world.ref('FuelText').userData.sourceId))
      ?.update(
        `RURA PALIWA\n${run.fuelHoseConnected ? 'PODŁĄCZONA ✓' : 'FUEL OUTPUT → FUEL INPUT'}`,
        run.fuelHoseConnected ? '#8fdf9f' : '#e5eddc',
      );
    for (const [socket, marker] of this.markers) {
      const connected = this.world.items.some(
        (i) => isCable(i) && i.connected && matchesSocket(i, socket),
      );
      marker.visible = run.phase === 'generator' || run.powered;
      marker.material.color.set(
        connected
          ? '#57e388'
          : this.selected === socket && isCable(this.held)
            ? matchesSocket(this.held, socket)
              ? '#b4f1c5'
              : '#f16151'
            : '#bc675f',
      );
      marker.material.opacity = connected ? 0.8 : this.selected === socket ? 0.8 : 0.55;
      marker.scale.setScalar(this.selected === socket ? 1.15 : 1);
    }
    for (const [item, cable] of this.cables) {
      cable.mesh.visible = item.kind !== 'wire' || item.connected;
      const start = item.anchor,
        end = item.position;
      if (
        cable.start.distanceToSquared(start) < 1e-7 &&
        cable.end.distanceToSquared(end) < 1e-7
      )
        continue;
      cable.start.copy(start);
      cable.end.copy(end);
      const center = start.clone().lerp(end, 0.5);
      center.y = Math.max(
        0.08,
        center.y -
          Math.min(item.kind === 'fuelHose' ? 1.3 : 0.35, start.distanceTo(end) * 0.13),
      );
      cable.mesh.geometry.dispose();
      cable.mesh.geometry = new THREE.TubeGeometry(
        new THREE.QuadraticBezierCurve3(start, center, end),
        item.kind === 'fuelHose' ? 40 : 20,
        item.kind === 'fuelHose' ? 0.065 : 0.014,
        8,
        false,
      );
    }
    const a = this.world.item('feed', 0, true).position,
      b = this.world.item('feed', 1).position;
    if (
      this.supplyEnds[0].distanceToSquared(a) > 1e-7 ||
      this.supplyEnds[1].distanceToSquared(b) > 1e-7
    ) {
      this.supplyEnds[0].copy(a);
      this.supplyEnds[1].copy(b);
      const wallX = 19.95;
      const points = [
        a,
        a.clone().add(new THREE.Vector3(0.2, -a.y + 0.08, 0.25)),
        new THREE.Vector3(wallX, 0.06, a.z + 0.4),
        new THREE.Vector3(wallX, 0.06, b.z),
        b.clone().add(new THREE.Vector3(-0.2, -b.y + 0.08, 0)),
        b,
      ];
      this.supply.geometry.dispose();
      this.supply.geometry = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points, false, 'centripetal'),
        72,
        0.025,
        8,
        false,
      );
    }
  }
  reset(): void {
    this.lastPull = -1;
    this.leverTurn = 0;
    this.particles.clear();
    this.motion.reset();
    this.selected = null;
    this.held = null;
    for (const c of this.cables.values()) {
      c.start.set(Infinity, 0, 0);
      c.end.set(Infinity, 0, 0);
    }
    this.supplyEnds[0].set(Infinity, 0, 0);
  }
}
