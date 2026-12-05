import * as THREE from 'three';
import type { SchoolGame } from '../game/SchoolGame';
import type { SchoolItem } from './SchoolItem';
import { StarterGesture } from '../puzzles/StarterGesture';

import { isCable } from './CableConnection';

const mountedFlashlightScale = 0.55;

/** Interakcje gracza. Dzięki temu reżyser gry nie obsługuje szczegółów każdej dłoni. */
export class PlayerActions {
  private gestures = [new StarterGesture(), new StarterGesture()];
  private grabOrigins = [new THREE.Vector3(), new THREE.Vector3()];
  private pullAxes = [new THREE.Vector3(), new THREE.Vector3()];
  private grabOffsets = [new THREE.Quaternion(), new THREE.Quaternion()];
  private desktopStarterAt = -10;
  private rejectedSockets: (SchoolItem | null)[] = [null, null];
  private flashlightScale?: THREE.Vector3;
  constructor(private game: SchoolGame) {}

  togglePhone(): void {
    if (!this.game.running || this.game.vr.active || !this.game.phoneAvailable) return;
    if (this.game.grabs.held[2]?.kind === 'phone') {
      this.drop(2);
      return;
    }
    if (this.game.grabs.held[2]) this.drop(2);
    this.takePhone(2);
  }

  private takePhone(hand: number): void {
    const phone = this.game.world.item('phone');
    if (!this.game.grabs.take(phone, hand)) return;
    phone.object.visible = true;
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
    if (item.kind === 'phone') return true;
    if (item.kind === 'flashlight') return this.game.run.phase !== 'morning';
    return (
      this.game.run.phase === 'generator' &&
      ['fuelHose', 'wire', 'feed', 'wd09'].includes(item.kind)
    );
  }

  interact(hand: number): void {
    if (this.game.drive.active || this.game.introFadingOut) return;
    if (this.game.running && this.game.grabs.held[hand]?.kind === 'wd09') {
      this.game.wd.spray(hand === 2 ? this.game.player.camera : this.game.vr.aims[hand]);
      return;
    }
    if (
      !this.game.running ||
      this.game.run.phase === 'blackout' ||
      this.game.run.phase === 'complete' ||
      this.game.grabs.held[hand]
    )
      return;
    const source = hand === 2 ? this.game.player.camera : this.game.vr.aims[hand];
    if (hand < 2 && this.game.phone.aimsAt(source)) {
      this.game.phone.advance(this.game.run.phase === 'morning');
      return;
    }
    let item =
      hand === 2 && this.game.run.phase === 'morning' && !this.game.run.phoneRead
        ? this.game.world.item('phone')
        : hand === 2
          ? this.game.interaction.aim(source)
          : (this.game.interaction.near(this.game.vr.grips[hand]) ??
            this.game.interaction.aim(source));
    if (!item) return;
    if (item.kind === 'fuelSource') item = this.game.world.item('fuelHose');
    if (item.kind === 'flashlight' && hand === 0) {
      this.game.notify('Chwyć latarkę prawą ręką.');
      return;
    }
    if (hand === 2 && item.kind === 'phone') {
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
        this.game.notify('Podejdź i chwyć dźwignię dłonią z bliska.');
        return;
      }
      const wasMounted = item.object.userData.mounted === true;
      if (!this.game.grabs.take(item, hand)) return;
      if (item.kind === 'phone') this.game.run.readPhone();
      if (item.kind === 'flashlight') {
        if (wasMounted && this.flashlightScale)
          item.object.scale.copy(this.flashlightScale);
        else this.flashlightScale = item.object.scale.clone();
        if (!this.game.run.flashlightTaken) this.game.run.takeFlashlight();
        if (hand === 2) this.drop(hand);
      }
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
    if (this.game.drive.active) return;
    if (this.game.running && this.game.cutscene.presentation.active) {
      this.game.cutscene.presentation.advance();
      return;
    }
    if (!this.game.running || this.game.vr.active || this.game.run.phase === 'blackout')
      return;
    const held = this.game.grabs.held[2];
    if (held?.kind === 'wd09') { this.game.wd.spray(this.game.player.camera); return; }
    if (held?.kind === 'phone') {
      this.game.phone.advance(this.game.run.phase === 'morning');
      return;
    }
    const target = this.game.interaction.aim(this.game.player.camera);
    if (isCable(held)) {
      const target = this.game.interaction.aim(this.game.player.camera, held);
      if (target) this.game.generator.connect(held, target);
      return;
    }
    if (held?.kind === 'starter') {
      this.desktopStarterAt = this.game.elapsed;
      this.game.generator.pull(2, 0.4, 2, this.game.elapsed);
      return;
    }
    if (!held && target?.kind === 'terminal')
      this.game.terminal.submit(this.game.elapsed);
    else if (!held) this.interact(2);
  }

  drop(hand: number): void {
    const item = this.game.grabs?.held[hand];
    if (!item) return;
    if (isCable(item)) {
      const socket = this.game.generator.nearestSocket(item, 0.22);
      if (socket && this.game.generator.connect(item, socket)) return;
    }
    this.game.grabs.release(hand);
    if (item.kind === 'flashlight' && this.game.run.flashlightTaken) {
      this.game.player.camera.attach(item.object);
      item.object.position.set(0.18, -0.16, -0.28);
      this.flashlightScale ??= item.object.scale.clone();
      item.object.scale.copy(this.flashlightScale).multiplyScalar(mountedFlashlightScale);
      const beamDirection = new THREE.Vector3(0, 0, -4)
        .sub(item.object.position)
        .normalize();
      item.object.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, -1),
        beamDirection,
      );
      item.object.userData.mounted = true;
    }
  }

  update(dt: number): void {
    for (let hand = 0; hand < 3; hand++) {
      const item = this.game.grabs.held[hand];
      if (!item) continue;
      if (item.kind === 'phone' && hand === 2) continue;
      if (item.kind === 'wd09' && hand < 2) this.game.wd.sprayNear(this.game.vr.grips[hand], this.game.elapsed);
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
      if (hand < 2 && isCable(item)) {
        const socket = this.game.generator.nearestSocket(item, 0.2);
        if (!socket) this.rejectedSockets[hand] = null;
        else if (this.rejectedSockets[hand] !== socket) {
          if (!this.game.generator.connect(item, socket))
            this.rejectedSockets[hand] = socket;
        }
      }
    }
    const hand = this.game.vr.active ? (isCable(this.game.grabs.held[0]) ? 0 : 1) : 2;
    const held = this.game.grabs.held[hand];
    const source = hand === 2 ? this.game.player.camera : this.game.vr.aims[hand];
    this.game.generator.highlight(this.game.interaction.aim(source, held), held);
  }

  prompt(): string {
    if (this.game.run.phase === 'complete')
      return this.game.vr.active
        ? 'Spust / A / X — od początku'
        : 'Esc — menu / od początku';
    if (this.game.vr.active) {
      if (
        this.game.vr.aims.some(
          (aim, hand) =>
            !this.game.grabs.held[hand] && aim.visible && this.game.phone.aimsAt(aim),
        )
      )
        return this.game.run.phase === 'morning' ? 'Telefon — plan lekcji' : this.game.phone.viewingCameras
          ? 'Telefon · spust — następny widok'
          : 'Telefon · spust — otwórz kamery';
      const item =
        this.game.interaction.near(this.game.vr.grips[1]) ??
        this.game.interaction.near(this.game.vr.grips[0]) ??
        this.game.interaction.aim(this.game.vr.aims[1]) ??
        this.game.interaction.aim(this.game.vr.aims[0]);
      return item
        ? item.socket
          ? `Gniazdo ${item.name} — dopasuj oznaczenie`
          : `${item.name} — spust: chwyć lub użyj`
        : '';
    }
    const held = this.game.grabs.held[2];
    if (held?.kind === 'phone')
      return this.game.run.phase === 'morning' ? 'TELEFON — plan lekcji • T / Q / PPM — schowaj' : this.game.phone.viewingCameras
        ? 'KAMERY · LPM — następny widok · T / Q / PPM — schowaj'
        : 'TELEFON · LPM — otwórz kamery · T / Q / PPM — schowaj';
    if (held?.kind === 'wd09') return 'WD-09 · celuj w koło i kliknij LPM · Q — odłóż';
    if (held?.kind === 'starter') return 'DŹWIGNIA • LPM — obróć • PPM — puść';
    if (isCable(held))
      return held.kind === 'fuelHose'
        ? 'RURA · celuj w Fuel Input i kliknij LPM · Q — odłóż'
        : 'PRZEWÓD · celuj w pasujące gniazdo i kliknij LPM · Q — odłóż';
    if (this.game.run.phase === 'morning' && !this.game.run.phoneRead)
      return 'T — wyjmij telefon i sprawdź plan lekcji';
    if (this.game.run.phase === 'blackout') return '';
    const item = this.game.interaction.aim(this.game.player.camera);
    if (!item)
      return this.game.player.seated && this.game.run.phase === 'night'
        ? 'Weź latarkę z ławki obok. Ruch — wstań.'
        : '';
    return item.socket ? `Gniazdo ${item.name}` : `${item.name} · E / LPM — interakcja`;
  }

  reset(): void {
    this.desktopStarterAt = -10;
    this.flashlightScale = undefined;
    this.rejectedSockets = [null, null];
    this.gestures = [new StarterGesture(), new StarterGesture()];
  }
}
