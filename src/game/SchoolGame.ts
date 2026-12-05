import * as THREE from 'three';
import { SchoolRun } from './SchoolRun';
import { PlayerRig } from '../player/PlayerRig';
import { DesktopInput } from '../input/DesktopInput';
import { VRInput } from '../input/VRInput';
import { GrabSystem } from '../interactions/GrabSystem';
import { InteractionSystem } from '../interactions/InteractionSystem';
import type { SchoolItem } from '../interactions/SchoolItem';
import { GeneratorPuzzle } from '../puzzles/GeneratorPuzzle';
import { WdPuzzle } from '../puzzles/WdPuzzle';
import { TerminalPuzzle } from '../puzzles/TerminalPuzzle';
import { PlayerActions } from '../interactions/PlayerActions';
import { SchoolScares } from '../effects/SchoolScares';
import { SchoolAudio } from '../effects/SchoolAudio';
import { SchoolLights } from '../effects/SchoolLights';
import { SceneCuller } from '../effects/SceneCuller';
import { SchoolPopulation } from '../effects/SchoolPopulation';
import { SchoolMonster } from '../effects/SchoolMonster';
import { DoorHighlight } from '../effects/DoorHighlight';
import { SeatHighlight } from '../effects/SeatHighlight';
import { PickupHighlight } from '../effects/PickupHighlight';
import { DriveSequence } from '../effects/DriveSequence';
import { SchoolCutscene } from '../effects/SchoolCutscene';
import { SchoolMonitoring } from '../effects/SchoolMonitoring';
import { PlayerAvatar } from '../effects/PlayerAvatar';
import { SchoolRadio } from '../effects/SchoolRadio';
import { Hud } from '../ui/Hud';
import { ScreenTransitions } from '../ui/ScreenTransitions';
import { SchoolPhone } from '../ui/SchoolPhone';
import type { SchoolWorld } from '../world/SchoolWorld';

/** Łączy gotowe moduły. Reguły pozostają w SchoolRun, a efekty w effects/. */
export class SchoolGame {
  run = new SchoolRun();
  readonly player: PlayerRig;
  readonly desktop: DesktopInput;
  readonly vr: VRInput;
  readonly grabs: GrabSystem;
  readonly interaction: InteractionSystem;
  readonly generator: GeneratorPuzzle;
  readonly wd: WdPuzzle;
  readonly terminal: TerminalPuzzle;
  readonly audio: SchoolAudio;
  readonly monitoring: SchoolMonitoring;
  readonly radio: SchoolRadio;
  readonly lights: SchoolLights;
  readonly culler: SceneCuller;
  readonly population: SchoolPopulation;
  readonly monster: SchoolMonster;
  readonly doorHighlight: DoorHighlight;
  readonly seatHighlight: SeatHighlight;
  readonly pickupHighlight: PickupHighlight;
  readonly drive: DriveSequence;
  readonly cutscene: SchoolCutscene;
  readonly hud: Hud;
  readonly transitions: ScreenTransitions;
  private endingShown = false;
  private endingFadeStarted = false;
  private caught = false;
  introFadingOut = false;
  private introFrameReady: (() => void) | null = null;
  readonly phone: SchoolPhone;
  readonly actions: PlayerActions;
  readonly scares: SchoolScares;
  elapsed = 0;
  private note = '';
  private noteUntil = 0;
  private stepAt = 0;
  private morningBellPlayed = false;
  private doorClosed: THREE.Quaternion;
  private exitLeverHome: THREE.Quaternion;
  private serviceOpen: THREE.Quaternion;
  private serviceTarget: THREE.Quaternion;
  private head = new THREE.Vector3();
  private readonly avatar: PlayerAvatar;

  constructor(
    readonly world: SchoolWorld,
    scene: THREE.Scene,
    private renderer: THREE.WebGLRenderer,
    canvas: HTMLCanvasElement,
  ) {
    this.player = new PlayerRig(world, scene);
    this.avatar = new PlayerAvatar(world, scene, this.player);
    this.audio = new SchoolAudio(world, scene, this.player.camera);
    this.monitoring = new SchoolMonitoring(world, scene, renderer);
    world.item('monitor').object.visible = false;
    this.radio = new SchoolRadio(world, this.audio);
    this.lights = new SchoolLights(world, scene);
    this.culler = new SceneCuller(world);
    this.population = new SchoolPopulation(world);
    this.seatHighlight = new SeatHighlight(world, scene);
    this.pickupHighlight = new PickupHighlight(world, scene);
    this.monster = new SchoolMonster(world, scene);
    this.doorHighlight = new DoorHighlight(world, scene);
    this.drive = new DriveSequence(scene);
    this.cutscene = new SchoolCutscene(
      world,
      this.player,
      this.population,
      this.lights,
      this.audio,
    );
    this.grabs = new GrabSystem(world);
    this.phone = new SchoolPhone(
      world.item('phone'),
      this.player.camera,
      this.monitoring,
    );
    this.interaction = new InteractionSystem(world);
    this.wd = new WdPuzzle(world, () => this.run, (text) => this.notify(text));
    this.generator = new GeneratorPuzzle(
      world,
      this.grabs,
      () => this.run,
      this.audio,
      (text) => this.notify(text),
    );
    this.terminal = new TerminalPuzzle(
      world,
      () => this.run,
      this.audio,
      (text) => this.notify(text),
    );
    this.doorClosed = world.ref('ExitHinge').quaternion.clone();
    this.exitLeverHome = world.item('door').object.quaternion.clone();
    this.serviceOpen = world.ref('StairHinge').quaternion.clone();
    this.serviceTarget = this.serviceOpen.clone();
    this.actions = new PlayerActions(this);
    this.scares = new SchoolScares(this);
    this.desktop = new DesktopInput(this.player.camera, canvas, {
      interact: () => this.actions.interact(2),
      primary: () => this.actions.primary(),
      drop: () => this.actions.drop(2),
      flashlight: () => this.toggleFlashlight(),
      phone: () => this.actions.togglePhone(),
      radio: () => this.radio.repeat(),
      jump: () => this.jump(false),
      menuChanged: () => this.menuChanged(),
    });
    this.vr = new VRInput(
      renderer,
      this.player,
      {
        press: (hand) => {
          if (this.run.phase === 'complete' || this.caught) {
            this.reset();
            return;
          }
          void this.audio.unlock().then(() => this.startClassroomAudio());
          this.actions.interact(hand);
        },
        release: (hand) => this.actions.drop(hand),
        jump: () => this.jump(true),
        flashlight: () => {
          if (this.run.phase === 'complete' || this.caught) this.reset();
          else this.toggleFlashlight();
        },
        sessionChanged: (active) => {
          this.desktop.pause();
          if (active && this.elapsed === 0 && !this.drive.active) {
            this.introFadingOut = true;
            void this.transitions.startArrival(Promise.resolve(), () => this.beginArrival(true));
          }
          this.menuChanged();
        },
      },
    );
    this.hud = new Hud(this.player.camera);
    this.transitions = new ScreenTransitions(this.player.camera, () => this.reset());
    this.bindMenu();
    this.menuChanged();
  }

  get running(): boolean {
    return !this.caught && (this.desktop.active || this.vr.active);
  }

  get phoneAvailable(): boolean {
    return this.run.phase !== 'blackout' && this.run.phase !== 'complete';
  }

  private jump(xr: boolean): void {
    if (
      this.caught ||
      xr !== this.vr.active ||
      this.run.phase === 'blackout' ||
      this.run.phase === 'complete'
    )
      return;
    this.player.jump(xr);
  }

  private bindMenu(): void {
    document.getElementById('play')!.addEventListener('click', () => {
      void this.start(false);
    });
    document.getElementById('reset')!.addEventListener('click', () => this.reset());
  }

  private waitForIntroFrame(): Promise<void> {
    return new Promise(resolve => { this.introFrameReady = resolve; });
  }

  markIntroFrameRendered(): void {
    const ready = this.introFrameReady;
    this.introFrameReady = null;
    ready?.();
  }

  private beginArrival(xr: boolean): Promise<void> {
    if (!this.running) {
      this.introFadingOut = false;
      this.transitions.reset();
      this.menuChanged();
      return Promise.resolve();
    }
    if (xr) this.player.reset(true);
    this.drive.startIntro(this.player.camera.getWorldPosition(new THREE.Vector3()));
    const frame = this.waitForIntroFrame();
    this.introFadingOut = false;
    this.menuChanged();
    return frame;
  }

  private async start(fallback: boolean): Promise<void> {
    if (this.caught || this.introFadingOut || this.drive.active) return;
    const firstStart = this.elapsed === 0 && !this.endingShown;
    const ready = this.audio.unlock().then(() => this.startClassroomAudio());
    if (firstStart) this.introFadingOut = true;
    const transition = firstStart
      ? this.transitions.startArrival(ready, () => this.beginArrival(false))
      : this.transitions.start(ready);
    this.desktop.start(fallback);
    await transition;
  }

  private startClassroomAudio(): void {
    if (this.run.phase !== 'morning') return;
    void this.audio.play(
      'classroom',
      this.world.ref('SeatAnchor').getWorldPosition(new THREE.Vector3()),
      0.38,
      true,
      5,
    );
    void this.audio.play('hallway', new THREE.Vector3(30, 4.7, -12), 0.45, true, 12);
    if (!this.morningBellPlayed) {
      this.morningBellPlayed = true;
      void this.audio.play(
        'bell',
        this.player.camera.getWorldPosition(new THREE.Vector3()),
        0.35,
        false,
        12,
      );
    }
  }

  private menuChanged(): void {
    this.hud?.setMenu(this.running && !this.introFadingOut, this.vr?.active ?? false, this.elapsed > 0);
  }
  notify(message: string): void {
    this.note = message;
    this.noteUntil = this.elapsed + 6;
  }

  useItem(item: SchoolItem): void {
    switch (item.kind) {
      case 'seat':
        if (this.run.sit()) {
          this.audio.stop('hallway');
          this.grabs.releaseAll();
          this.world.item('phone').object.visible = false;
          item.object.visible = false;
          this.cutscene.begin(this.vr.active);
          this.notify('Kreda. Zegar. Piąta lekcja.');
        } else this.notify('Najpierw sprawdź plan lekcji w telefonie.');
        break;
      case 'terminal':
        this.terminal.submit(this.elapsed);
        break;
      case 'starter':
        this.generator.pull(2, 0.4, 2, this.elapsed);
        break;
      case 'monitor':
        this.monitoring.cycle();
        break;
      case 'radio':
        if (item.visible) this.radio.use();
        break;
      case 'door':
        if (this.run.openDoor()) {
          this.notify('Rygiel puścił. Wyjdź przez główne drzwi.');
          void this.audio.play('steelDoor', item.position, 0.55);
          void this.audio.playVoice({ speaker: 'TK', text: '', file: 'audio/tk/vc9.mp3' });
        } else
          this.notify(
            this.run.phase === 'morning'
              ? 'Wejście jest otwarte. Sala 9 znajduje się na parterze.'
              : this.run.powered
                ? 'Drzwi kontroluje terminal w dyżurce.'
                : 'Rygiel nie ma zasilania. Agregat jest w piwnicy. Zejście znajduje się obok sali 12.',
          );
        break;
      case 'serviceDoor':
        this.notify('Te drzwi s\u0105 zamkni\u0119te.');
        break;
    }
  }

  private toggleFlashlight(): void {
    if (this.caught) return;    if (!this.run.flashlightTaken) {
      this.notify('Latarka leży na biurku nauczyciela w sali 9.');
      return;
    }
    this.lights.flashlightOn = !this.lights.flashlightOn;
    void this.audio.play('click', this.world.item('flashlight').position, 0.6);
  }

  update(dt: number): void {
    this.world.beginFrame();
    this.transitions.setXR(this.vr.active);
    if (this.run.phase === 'complete' && !this.endingShown) {
      this.endingShown = true;
      this.drive.startOutro(this.player.camera.getWorldPosition(new THREE.Vector3()));
      void this.audio.playVoice({ speaker: 'TK', text: '', file: 'audio/tk/vc10.mp3' });
    }
    const completedDrive = this.running ? this.drive.update(dt) : null;
    if (this.vr.active && this.drive.active) {
      this.player.root.position.copy(this.drive.camera.position).add(new THREE.Vector3(0, -1.6, 0));
      this.player.root.rotation.y = new THREE.Euler().setFromQuaternion(this.drive.camera.quaternion, 'YXZ').y;
    }
    if (completedDrive === 'intro' && this.vr.active) this.player.reset(true);
    if (this.drive.departureStarted && !this.endingFadeStarted) {
      this.endingFadeStarted = true;
      void this.transitions.finish(() => { this.drive.reset(); if (!this.vr.active) this.desktop.pause(); });
    }
    const running = this.running && !this.drive.active && !this.endingShown && !this.introFadingOut && !this.caught;
    this.vr.update();
    const input = this.vr.active ? this.vr.movement : this.desktop.movement;
    if (running) {
      this.elapsed += dt;
      this.desktop.update(dt, this.player.camera);
      if (this.player.seated && this.run.phase === 'night' && input.lengthSq() > 0.01)
        this.cutscene.stand(this.vr.active);
      this.player.update(
        input.x,
        input.y,
        dt,
        this.vr.active,
        this.run.phase === 'blackout' || this.run.phase === 'complete',
        !this.vr.active && this.desktop.sprinting,
      );
      this.actions.update(dt);
      this.cutscene.update(dt, this.run, this.vr.active);
      this.population.update(dt);
      this.terminal.update(dt);
      this.scares.update();
      if (input.lengthSq() > 0.1 && this.elapsed > this.stepAt && !this.player.seated) {
        this.stepAt = this.elapsed + 0.55;
        void this.audio.play('step', this.player.root.position, 0.16);
      }
    }
    this.phone.update(
      running ? dt : 0,
      this.run.phase === 'morning',
      this.vr.active,
      this.phoneAvailable,
    );
    this.hud.setMenu(
      this.running && !this.introFadingOut,
      this.vr.active,
      this.elapsed > 0,
      this.phone.inView && this.phone.viewingCameras,
    );
    this.updateDoors(dt);
    this.world.updateSwingDoors(
      this.player.root.position,
      dt,
      this.run.phase === 'morning' || this.run.doorOpen,
      (position) => { void this.audio.play('steelDoor', position, 1, false, 8, 1.5); },
      this.run.basementDoorUnlocked,
    );
    this.generator.update(this.elapsed, running ? dt : 0);
    this.wd.update();
    this.doorHighlight.update(this.run, this.player.root.position, this.grabs.held.some(item => item?.kind === 'wd09'), running);
    this.seatHighlight.update(this.run, running);
    this.pickupHighlight.update(this.run, this.radio.taken, running);
    const view = this.vr.active ? this.renderer.xr.getCamera() : this.player.camera;
    if (this.vr.active) view.layers.enable(4);
    if (this.vr.active) this.head.setFromMatrixPosition(view.matrixWorld);
    else this.player.camera.getWorldPosition(this.head);
    if (running) this.updateMonster(dt, view);
    this.avatar.update(running ? dt : 0, this.head, view.matrixWorld);
    this.lights.update(
      this.run,
      this.head,
      view.matrixWorld,
      this.elapsed,
      running ? dt : 0,
    );
    this.applyViewRange();
    const night = !this.caught && !['morning', 'blackout', 'complete'].includes(this.run.phase);
    const moving = !this.caught && input.lengthSq() > 0.1 && !this.player.seated;
    this.audio.updateLoop('nightAmbient', night, this.head, 0.55);
    this.audio.updateLoop('nightSiren', night, this.head, 0.07, 2, 0.72);
    this.audio.updateLoop('heartLoop', night && this.run.flashlightTaken, this.head, 0.12);
    const sprinting = !this.vr.active && this.desktop.sprinting;
    this.audio.updateLoop('playerSteps', !['blackout', 'complete'].includes(this.run.phase) && moving, this.player.root.position, sprinting ? 0.45 : 0.22, 2, sprinting ? 1.6 : 1);
    this.audio.updateLoop('monsterSound', night && this.monster.visible, this.monster.object.position, 0.7, 4);
    this.audio.update(this.run, !running && !this.endingShown);
    if (running)
      this.radio.update(
        this.run,
        this.head,
        this.player.root.position.y,
        this.vr.active ? this.vr.grips[0] : this.player.camera,
        this.elapsed,
        input.lengthSq() > 0.01 && !this.player.seated && this.run.phase !== 'complete',
        this.phone.inView,
        !this.vr.active && this.desktop.sprinting,
        dt,
      );
    this.hud.update(
      this.run,
      running ? (this.cutscene.presentation.active ? 'LPM — następny slajd' : this.actions.prompt()) : '',
      running && this.elapsed < this.noteUntil ? this.note : '',
      this.radio.routeObjective,
      running ? this.radio.subtitle : null,
      this.radio.taken,
    );
  }

  private updateMonster(dt: number, view: THREE.Camera): void {
    const forward = new THREE.Vector3(0, 0, -1).transformDirection(view.matrixWorld);
    const touched =
      this.monster.update(dt, this.run, this.head, forward, this.player.root.position) ===
      'touch';
    if (!touched) return;
    this.caught = true;
    this.grabs.releaseAll();
    this.audio.reset();
    void this.transitions.gameOver(() => { if (!this.vr.active) this.desktop.pause(); });
  }

  /** Mgła ogranicza widoczność, więc dalsze siatki i płaszczyzna odcięcia są zbędne. */
  private applyViewRange(): void {
    const range = this.lights.environment.visibility;
    this.culler.update(this.head, range);
    const camera = this.player.camera;
    const far = THREE.MathUtils.clamp(range + 12, 45, 180);
    if (Math.abs(camera.far - far) > 0.5) {
      camera.far = far;
      camera.updateProjectionMatrix();
    }
  }

  renderMonitoring(): void {
    if (this.running)
      this.monitoring.update(
        this.elapsed,
        this.head,
        this.player.camera,
        this.run.phase !== 'morning',
        this.phone.liveChannel,
        this.world.item('phone').object,
        (position) => {
          this.lights.lightView(this.lights.lampsOn, position);
          this.culler.update(position, this.lights.environment.visibility);
        },
      );
  }

  closeServiceDoor(): void {
    const rotation = new THREE.Euler().setFromQuaternion(this.serviceOpen);
    rotation.y = -Math.PI / 2;
    this.serviceTarget.setFromEuler(rotation);
  }

  private updateDoors(dt: number): void {
    const exitLever = this.world.item('door').object;
    const initialLever = this.exitLeverHome;
    const leverTarget = initialLever.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.run.doorOpen ? 1.8 : 0));
    exitLever.quaternion.slerp(leverTarget, 1 - Math.exp(-9 * dt));
    const service = this.world.ref('StairHinge');
    service.quaternion.slerp(this.serviceTarget, 1 - Math.exp(-9 * dt));
    service.updateWorldMatrix(true, true);
    if (this.world.hasAuthoredExit) return;
    const target = this.doorClosed.clone();
    if (this.run.phase === 'morning' || this.run.doorOpen)
      target.multiply(
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          THREE.MathUtils.degToRad(95),
        ),
      );
    this.world
      .ref('ExitHinge')
      .quaternion.rotateTowards(target, dt * THREE.MathUtils.degToRad(100));
  }

  reset(): void {
    this.transitions.reset();
    this.markIntroFrameRendered();
    this.drive.reset();
    this.endingShown = false;
    this.endingFadeStarted = false;
    this.caught = false;
    this.introFadingOut = false;
    this.grabs.restoreParents();
    this.world.reset();
    this.serviceTarget.copy(this.serviceOpen);
    this.player.reset(this.vr.active);
    this.run = new SchoolRun();
    this.phone.reset();
    this.radio.reset();
    this.monitoring.reset();
    this.elapsed = 0;
    this.morningBellPlayed = false;
    this.noteUntil = 0;
    this.actions.reset();
    this.scares.reset();
    this.generator.reset();
    this.wd.reset();
    this.terminal.reset();
    this.audio.reset();
    this.cutscene.reset();
    this.lights.reset();
    this.population.reset();
    this.monster.reset();
    this.desktop.pause();
    this.hud.setMenu(false, this.vr.active);
    if (this.vr.active) void this.audio.unlock().then(() => this.startClassroomAudio());
  }
}
