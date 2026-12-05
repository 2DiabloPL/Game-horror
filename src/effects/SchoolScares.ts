import * as THREE from 'three';
import type { SchoolGame } from '../game/SchoolGame';

/** Strefy strachu oraz finał. Zdarzenia używają czasu gry, więc pauza je zatrzymuje. */
export class SchoolScares {
  private ghostShown = false;
  private ghostOutageAt = -1;
  private monsterSpawned = false;
  private classroomMonsterPlaced = false;
  private stairsScaredAt = -1;
  private heartbeatAt = 0;
  private poking = [false, false];
  private steps: number[] = [];
  private ghostSteps: number[] = [];
  private doorSlammed = false;
  private handprintAt = -1;
  private handprintHome: THREE.Vector3;
  constructor(private game: SchoolGame) {
    this.handprintHome = game.world.ref('Handprint').position.clone();
  }
  update(): void {
    if (this.game.run.powered && !this.classroomMonsterPlaced) {
      this.classroomMonsterPlaced = true;
      this.monsterSpawned = true;
      this.game.monster.spawn(new THREE.Vector3(20.4355, 3.33575, -35.3984));
    }
    const handprint = this.game.world.ref('Handprint');
    if (handprint.visible) {
      if (this.handprintAt < 0) this.handprintAt = this.game.elapsed;
      handprint.position.y =
        this.handprintHome.y -
        Math.min(0.3, (this.game.elapsed - this.handprintAt) * 0.004);
    }
    const head = this.game.player.camera.getWorldPosition(new THREE.Vector3());
    const feet = new THREE.Vector3(
      head.x,
      this.game.player.root.position.y + 0.5,
      head.z,
    );
    if (this.game.world.zoneContains('ExitZone', feet) && this.game.run.discoverExit())
      this.game.radio.story('locked');
    if (
      this.game.run.phase !== 'morning' &&
      this.game.run.phase !== 'blackout' &&
      !this.ghostShown &&
      this.game.world.zoneContains('ClassExitZone', feet)
    ) {
      this.ghostShown = true;
      this.game.world.ref('Ghost').visible = true;
      this.game.radio.story('hallway');
      this.game.notify('Ktoś stoi na końcu korytarza…');
    }
    const ghost = this.game.world.ref('Ghost');
    if (ghost.visible && this.ghostOutageAt < 0) {
      const delta = ghost
        .getWorldPosition(new THREE.Vector3())
        .add(new THREE.Vector3(0, 1.5, 0))
        .sub(head);
      if (
        delta.length() < 2 ||
        (this.game.lights.flashlightOn &&
          this.game.run.flashlightTaken &&
          delta.length() < 19 &&
          delta.angleTo(this.game.player.camera.getWorldDirection(new THREE.Vector3())) <
            THREE.MathUtils.degToRad(13))
      ) {
        this.ghostOutageAt = this.game.elapsed;
        this.game.radio.story('ghost');
        this.game.lights.forcedDarkUntil = this.game.elapsed + 1.2;
        void this.game.audio.play('flicker', head, 0.6);
        this.ghostSteps = [
          this.game.elapsed + 0.15,
          this.game.elapsed + 0.38,
          this.game.elapsed + 0.61,
        ];
      }
    }
    if (this.ghostOutageAt >= 0 && this.game.elapsed - this.ghostOutageAt > 0.15)
      ghost.visible = false;
    if (
      this.ghostOutageAt >= 0 &&
      !this.monsterSpawned &&
      this.game.elapsed - this.ghostOutageAt > 1.2
    ) {
      // Zjawa gaśnie razem ze światłem, a w jej miejscu zostaje prawdziwy potwór.
      this.monsterSpawned = true;
      this.game.monster.spawn(ghost.getWorldPosition(new THREE.Vector3()));
    }
    while (this.ghostSteps.length && this.ghostSteps[0] <= this.game.elapsed) {
      this.ghostSteps.shift();
      const distance = 2 + this.ghostSteps.length * 1.5;
      void this.game.audio.play(
        'step',
        head
          .clone()
          .addScaledVector(
            this.game.player.camera.getWorldDirection(new THREE.Vector3()),
            distance,
          ),
        0.65,
      );
    }
    if (
      this.game.run.phase === 'generator' &&
      this.stairsScaredAt < 0 &&
      this.game.world.zoneContains('StairZone', feet)
    ) {
      this.stairsScaredAt = this.game.elapsed;
      this.steps = [
        this.game.elapsed,
        this.game.elapsed + 0.23,
        this.game.elapsed + 0.46,
      ];
    }
    while (this.steps.length && this.steps[0] <= this.game.elapsed) {
      this.steps.shift();
      void this.game.audio.play(
        'step',
        head
          .clone()
          .sub(
            this.game.player.camera
              .getWorldDirection(new THREE.Vector3())
              .multiplyScalar(1.5),
          ),
        0.65,
      );
    }
    if (
      this.stairsScaredAt >= 0 &&
      this.game.elapsed - this.stairsScaredAt > 0.8 &&
      !this.doorSlammed
    ) {
      this.game.closeServiceDoor();
      this.doorSlammed = true;
      void this.game.audio.play(
        'door',
        this.game.world.ref('StairHinge').getWorldPosition(new THREE.Vector3()),
        0.7,
      );
    }
    if (
      this.game.run.flashlightTaken &&
      this.game.elapsed > this.heartbeatAt &&
      this.game.run.phase !== 'complete'
    ) {
      this.heartbeatAt =
        this.game.elapsed + (this.game.run.phase === 'generator' ? 0.55 : 0.88);
      void this.game.audio.play('heartbeat', head, 0.15);
    }
    if (
      this.game.run.phase === 'escape' &&
      this.game.world.zoneContains('EndZone', feet) &&
      this.game.run.leave()
    ) {
      for (let hand = 0; hand < 3; hand++) this.game.actions.drop(hand);
      this.game.notify(
        `Jesteś na zewnątrz. Ucieczka udana! Czas: ${Math.round(this.game.elapsed)} s.`,
      );
      void this.game.audio.play('bell', head, 0.4);
    }
    if (this.game.vr.active) {
      for (let hand = 0; hand < 2; hand++) {
        const touching =
          this.game.vr.grips[hand]
            .getWorldPosition(new THREE.Vector3())
            .distanceTo(
              this.game.world.ref('TerminalButton').getWorldPosition(new THREE.Vector3()),
            ) < 0.09;
        if (touching && !this.poking[hand]) this.game.terminal.submit(this.game.elapsed);
        this.poking[hand] = touching;
      }
    }
  }

  reset(): void {
    this.ghostShown = false;
    this.ghostOutageAt = -1;
    this.monsterSpawned = false;
    this.classroomMonsterPlaced = false;
    this.stairsScaredAt = -1;
    this.heartbeatAt = 0;
    this.poking = [false, false];
    this.steps = [];
    this.ghostSteps = [];
    this.handprintAt = -1;
    this.doorSlammed = false;
  }
}
