import * as THREE from 'three';
import type { SchoolGame } from '../game/SchoolGame';
import type { SchoolItem } from './SchoolItem';
import { StarterGesture } from '../puzzles/StarterGesture';

/** Interakcje gracza. Dzięki temu reżyser gry nie obsługuje szczegółów każdej dłoni. */
export class PlayerActions {
  private gestures = [new StarterGesture(), new StarterGesture()];
  private grabOrigins = [new THREE.Vector3(), new THREE.Vector3()];
  private pullAxes = [new THREE.Vector3(), new THREE.Vector3()];
  private grabOffsets = [new THREE.Quaternion(), new THREE.Quaternion()];
  private desktopStarterAt = -10;
  private rejectedSockets: (SchoolItem | null)[] = [null, null];
  constructor(private game: SchoolGame) {}

  togglePhone(): void {
    if (!this.game.running || this.game.vr.active || this.game.run.phase !== 'morning')
      return;
    if (this.game.grabs.held[2]?.kind === 'phone') {
      this.drop(2);
      return;
    }
    if (this.game.grabs.held[2]) return;
    this.takePhone(2);
  }

  private takePhone(hand: number): void {
    if (!this.game.grabs.take(this.game.world.item('phone'), hand)) return;
    this.game.run.readPhone();
    void this.game.audio.play(
      'click',
      this.game.player.camera.getWorldPosition(new THREE.Vector3()),
      0.15,
    );
  }

  private canGrab(item: SchoolItem): boolean {
    if (
      item.socket ||
      item.connected ||
      item.holder !== null ||
      this.game.run.phase === 'blackout' ||
      this.game.run.phase === 'complete'
    )
      return false;
    if (item.kind === 'phone') return this.game.run.phase === 'morning';
    return (
      this.game.run.phase === 'generator' &&
      ['wire', 'feed', 'starter'].includes(item.kind)
    );
  }

  interact(hand: number): void {
    if (
      !this.game.running ||
      this.game.run.phase === 'blackout' ||
      this.game.run.phase === 'complete' ||
      this.game.grabs.held[hand]
    )
      return;
    // Fabuła ma pierwszeństwo: krótkofalówka, WD-09 i zardzewiały właz.
    if (hand === 2 && this.game.story.tryInteract()) return;
    const source = hand === 2 ? this.game.player.camera : this.game.vr.aims[hand];
    const item =
      hand === 2 && this.game.run.phase === 'morning' && !this.game.run.phoneRead
        ? this.game.world.item('phone')
        : hand === 2
          ? this.game.interaction.aim(source)
          : (this.game.interaction.near(this.game.vr.grips[hand]) ??
            this.game.interaction.aim(source));
    if (!item) return;
    if (hand === 2 && item.kind === 'phone' && this.game.run.phase === 'morning') {
      this.takePhone(hand);
      return;
    }
    if (this.canGrab(item)) {
      if (
        hand < 2 &&
        item.kind === 'starter' &&
        item.position.distanceTo(
          this.game.vr.grips[hand].getWorldPosition(new THREE.Vector3()),
        ) > 0.2
      ) {
        this.game.notify('Podejdź i chwyć wajchę dłonią z bliska.');
        return;
      }
      if (!this.game.grabs.take(item, hand)) return;
      if (item.kind === 'phone') this.game.run.readPhone();
      if (hand < 2) {
        this.grabOffsets[hand]
          .copy(this.game.vr.grips[hand].getWorldQuaternion(new THREE.Quaternion()))
          .invert()
          .multiply(item.object.getWorldQuaternion(new THREE.Quaternion()));
        this.grabOrigins[hand].copy(this.game.vr.grips[hand].position);
        this.pullAxes[hand]
          .set(0, 0, 1)
          .applyQuaternion(this.game.player.root.quaternion.clone().invert());
        this.gestures[hand] = new StarterGesture();
        this.game.vr.pulse(hand);
      }
    } else this.game.useItem(item);
  }

  primary(): void {
    if (!this.game.running || this.game.vr.active || this.game.run.phase === 'blackout')
      return;
    const held = this.game.grabs.held[2];
    const target = this.game.interaction.aim(this.game.player.camera);
    if (held?.kind === 'wire' || held?.kind === 'feed') {
      if (target) this.game.generator.connect(held, target);
      return;
    }
    if (held?.kind === 'starter') {
      this.desktopStarterAt = this.game.elapsed;
      this.game.generator.pull(2, 0.4, 2, this.game.elapsed);
      return;
    }
    if (this.game.story.tryInteract()) return;
    if (!held && target?.kind === 'terminal')
      this.game.useItem(target);
    else if (!held) this.interact(2);
  }

  drop(hand: number): void {
    const item = this.game.grabs?.held[hand];
    if (!item) return;
    this.game.grabs.release(hand);
  }

  update(dt: number): void {
    for (let hand = 0; hand < 3; hand++) {
      const item = this.game.grabs.held[hand];
      if (!item) continue;
      if (item.kind === 'phone' && hand === 2) continue;
      if (item.kind === 'starter') {
        if (hand < 2) {
          const delta = this.game.vr.grips[hand].position
            .clone()
            .sub(this.grabOrigins[hand]);
          const speed = this.gestures[hand].sample(delta.dot(this.pullAxes[hand]), dt);
          item.object.position
            .copy(item.homePosition)
            .add(new THREE.Vector3(0, 0, this.gestures[hand].extension));
          if (speed !== null)
            this.game.generator.pull(
              speed,
              this.gestures[hand].extension,
              hand,
              this.game.elapsed,
            );
        } else
          item.object.position
            .copy(item.homePosition)
            .add(
              new THREE.Vector3(
                0,
                0,
                Math.sin(
                  Math.min(1, (this.game.elapsed - this.desktopStarterAt) / 0.4) *
                    Math.PI,
                ) * 0.4,
              ),
            );
        continue;
      }
      const source = hand === 2 ? this.game.player.camera : this.game.vr.grips[hand];
      source.updateWorldMatrix(true, false);
      const position =
        hand === 2
          ? source.localToWorld(new THREE.Vector3(0.2, -0.25, -0.55))
          : source.getWorldPosition(new THREE.Vector3());
      const rotation = source.getWorldQuaternion(new THREE.Quaternion());
      if (hand < 2) rotation.multiply(this.grabOffsets[hand]);
      this.game.grabs.follow(hand, position, rotation);
      if (hand < 2 && (item.kind === 'wire' || item.kind === 'feed')) {
        const socket = this.game.world.items.find(
          (candidate) =>
            candidate.socket &&
            candidate.kind === item.kind &&
            candidate.position.distanceTo(item.position) < 0.05,
        );
        if (!socket) this.rejectedSockets[hand] = null;
        else if (this.rejectedSockets[hand] !== socket) {
          if (!this.game.generator.connect(item, socket))
            this.rejectedSockets[hand] = socket;
        }
      }
    }
  }

  prompt(): string {
    if (this.game.run.phase === 'complete')
      return this.game.vr.active
        ? 'Spust / A / X — od początku'
        : 'Esc — menu / od początku';
    const story = this.game.story.prompt();
    if (story) return story;
    if (this.game.vr.active) {
      const item =
        this.game.interaction.near(this.game.vr.grips[1]) ??
        this.game.interaction.aim(this.game.vr.aims[1]) ??
        this.game.interaction.aim(this.game.vr.aims[0]);
      return item ? `${item.name} — spust: chwyć lub użyj` : '';
    }
    const held = this.game.grabs.held[2];
    if (held?.kind === 'phone') return 'TELEFON · T / Q / PPM — schowaj';
    if (held?.kind === 'starter') return 'WAJCHA · LPM — pociągnij · PPM — puść';
    if (held) return `${held.name} · LPM — użyj / podłącz · PPM — odłóż`;
    if (this.game.run.phase === 'morning' && !this.game.run.phoneRead)
      return 'T — wyjmij telefon i sprawdź dzienniczek';
    if (this.game.run.phase === 'blackout') return '';
    if (this.game.run.phase === 'generator' && !held)
      return 'Chwyć przewód lub wajchę agregatu.';
    if (this.game.run.phase === 'portiernia')
      return 'Podejdź do terminalu w portierni i naciśnij przycisk.';
    const item = this.game.interaction.aim(this.game.player.camera);
    if (!item) return '';
    return item.socket ? `Gniazdo ${item.name}` : `${item.name} · E / LPM — interakcja`;
  }

  reset(): void {
    this.desktopStarterAt = -10;
    this.rejectedSockets = [null, null];
    this.gestures = [new StarterGesture(), new StarterGesture()];
  }
}
