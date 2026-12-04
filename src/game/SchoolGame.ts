import * as THREE from 'three';
import { SchoolRun } from './SchoolRun';
import { PlayerRig } from '../player/PlayerRig';
import { DesktopInput } from '../input/DesktopInput';
import { VRInput } from '../input/VRInput';
import { GrabSystem } from '../interactions/GrabSystem';
import { InteractionSystem } from '../interactions/InteractionSystem';
import type { SchoolItem } from '../interactions/SchoolItem';
import { GeneratorPuzzle } from '../puzzles/GeneratorPuzzle';
import { TerminalPuzzle } from '../puzzles/TerminalPuzzle';
import { PlayerActions } from '../interactions/PlayerActions';
import { SchoolAudio } from '../effects/SchoolAudio';
import { SchoolLights } from '../effects/SchoolLights';
import { SchoolPopulation } from '../effects/SchoolPopulation';
import { SchoolCutscene } from '../effects/SchoolCutscene';
import { SchoolCar } from '../effects/SchoolCar';
import { SchoolMonster } from '../effects/SchoolMonster';
import { SchoolStory } from '../effects/SchoolStory';
import { Hud } from '../ui/Hud';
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
  readonly terminal: TerminalPuzzle;
  readonly audio: SchoolAudio;
  readonly lights: SchoolLights;
  readonly population: SchoolPopulation;
  readonly cutscene: SchoolCutscene;
  readonly car: SchoolCar;
  readonly monster: SchoolMonster;
  readonly story: SchoolStory;
  readonly hud: Hud;
  readonly phone: SchoolPhone;
  readonly actions: PlayerActions;
  elapsed = 0;
  private note = '';
  private noteUntil = 0;
  private stepAt = 0;
  private morningBellPlayed = false;
  private nightIntro = false;
  private powerAnnounced = false;
  private hatchSprayAt = -1;
  private caughtAt = -10;
  private endingAt = -1;
  private screeched = false;
  private paperShown = false;
  private endingCamera = new THREE.Vector3();
  private endingTarget = new THREE.Vector3();
  private doorClosed: THREE.Quaternion;
  private serviceOpen: THREE.Quaternion;
  private hatchPosition: THREE.Vector3;

  constructor(
    readonly world: SchoolWorld,
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    canvas: HTMLCanvasElement,
  ) {
    this.player = new PlayerRig(world, scene);
    this.audio = new SchoolAudio(world, scene, this.player.camera);
    this.lights = new SchoolLights(world, scene);
    this.population = new SchoolPopulation(world);
    this.cutscene = new SchoolCutscene(
      world,
      this.player,
      this.population,
      this.lights,
      this.audio,
    );
    this.grabs = new GrabSystem(world);
    this.phone = new SchoolPhone(world.item('phone'), this.player.camera);
    this.interaction = new InteractionSystem(world);
    this.generator = new GeneratorPuzzle(
      world,
      this.grabs,
      () => this.run,
      this.audio,
      (text) => this.notify(text),
    );
    this.terminal = new TerminalPuzzle(world, () => this.run);
    this.car = new SchoolCar(scene);
    this.monster = new SchoolMonster(scene);
    this.story = new SchoolStory(this);
    this.hatchPosition = world
      .ref('StairHinge')
      .getWorldPosition(new THREE.Vector3());
    this.doorClosed = world.ref('ExitHinge').quaternion.clone();
    this.serviceOpen = world.ref('StairHinge').quaternion.clone();
    this.actions = new PlayerActions(this);
    this.desktop = new DesktopInput(this.player.camera, canvas, {
      interact: () => this.actions.interact(2),
      primary: () => this.actions.primary(),
      drop: () => this.actions.drop(2),
      flashlight: () => this.toggleFlashlight(),
      phone: () => this.actions.togglePhone(),
      jump: () => this.player.jump(),
      menuChanged: () => this.menuChanged(),
    });
    this.vr = new VRInput(
      renderer,
      this.player,
      {
        press: (hand) => {
          if (this.run.phase === 'complete') {
            this.reset();
            return;
          }
          void this.audio.unlock().then(() => this.startAmbience());
          this.actions.interact(hand);
        },
        jump: () => this.player.jump(),
        release: (hand) => this.actions.drop(hand),
        flashlight: () => {
          if (this.run.phase === 'complete') this.reset();
          else this.toggleFlashlight();
        },
        sessionChanged: () => {
          this.desktop.pause();
          this.menuChanged();
        },
      },
      document.getElementById('vr-entry')!,
    );
    this.hud = new Hud(this.player.camera);
    this.bindMenu();
    this.updateSigns();
    this.car.startIntro();
    this.hud.ready();
    this.menuChanged();
  }

  get running(): boolean {
    return this.desktop.active || this.vr.active;
  }

  private bindMenu(): void {
    document.getElementById('play')!.addEventListener('click', () => {
      void this.start(false);
    });
    document.getElementById('fallback')!.addEventListener('click', () => {
      void this.start(true);
    });
    document.getElementById('reset')!.addEventListener('click', () => this.reset());
  }

  private async start(fallback: boolean): Promise<void> {
    this.desktop.start(fallback);
    await this.audio.unlock();
    this.startAmbience();
  }

  /** Silnik auta w intro i sala lekcyjna w dzień. */
  private startAmbience(): void {
    if (this.run.phase === 'drive')
      void this.audio.play('carEngine', this.car.position, 0.32, true, 8);
    this.startClassroomAudio();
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

  /** Na wejściu tablica szkoły dostaje właściwą nazwę. */
  private updateSigns(): void {
    for (const node of this.world.scene.data.nodes) {
      if (!node.text) continue;
      const label = this.world.scene.labels.get(node.id);
      if (!label) continue;
      if (node.name === 'School entry')
        label.update('IX LO W GDAŃSKU\nWEJŚCIE / WYJŚCIE');
      if (node.name === 'Annotated entrance sign') label.update('IX LO / WEJŚCIE');
    }
  }

  private menuChanged(): void {
    this.hud?.setMenu(this.running, this.vr?.active ?? false);
  }

  notify(message: string): void {
    this.note = message;
    this.noteUntil = this.elapsed + 6;
  }

  /** E przy tablicy w portierni otwiera drzwi główne. */
  private pressPortalButton(): void {
    if (this.run.pressButton()) {
      this.doorOpenNow();
      void this.audio.play('connect', this.world.ref('TerminalButton').getWorldPosition(new THREE.Vector3()), 0.7);
      this.notify('Przycisk zadziałał. Drzwi główne są otwarte!');
      this.story.say(['Drzwi otwarte! Widzę cię. Biegiem do auta!']);
      return;
    }
    if (this.run.phase === 'generator')
      this.notify('Portiernia nie ma prądu. Najpierw uruchom agregat.');
    else if (this.run.powered) this.notify('Drzwi są już otwarte. Uciekaj!');
    else this.notify('Terminal bez zasilania.');
  }

  private doorOpenNow(): void {
    void this.audio.play(
      'door',
      this.world.ref('ExitHinge').getWorldPosition(new THREE.Vector3()),
      0.8,
    );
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
          this.notify('Dwie matmy… oko samo się zamyka.');
        } else this.notify('Najpierw sprawdź dzienniczek w telefonie.');
        break;
      case 'terminal':
        this.pressPortalButton();
        break;
      case 'door':
        if (this.run.phase === 'escape') {
          this.notify('Drzwi otwarte. Uciekaj do auta!');
          void this.audio.play('door', item.position, 0.8);
        } else if (this.run.phase === 'morning' || this.run.phase === 'walk')
          this.notify('Wejście na prąd. Drzwi otwierają się same.');
        else
          this.notify(
            this.run.powered
              ? 'Drzwi są otwarte.'
              : 'Drzwi są elektryczne. Bez prądu ani drgną.',
          );
        break;
      case 'serviceDoor':
        this.notify(
          this.run.phase === 'hatch'
            ? 'Mechanizm włazu zardzewiały. Spryskaj go WD-09 (E).'
            : 'Właz do piwnicy. Zardzewiały mechanizm.',
        );
        break;
    }
  }

  private toggleFlashlight(): void {
    if (!this.run.flashlightTaken) {
      this.notify('Najpierw znajdź telefon albo latarkę.');
      return;
    }
    this.lights.flashlightOn = !this.lights.flashlightOn;
    void this.audio.play('click', this.player.camera.getWorldPosition(new THREE.Vector3()), 0.5);
  }

  /** Fabuła: podniesienie krótkofalówki. */
  takeRadio(): void {
    if (!this.run.takeRadio()) return;
    void this.audio.play('click', this.player.camera.getWorldPosition(new THREE.Vector3()), 0.5);
    this.notify('Krótkofalówka. Ktoś jest po drugiej stronie.');
    this.story.say([
      'Halo? … Słyszysz mnie? Dobrze. Jestem w portierni.',
      'Prąd wysiadł. Drzwi są elektryczne, sam ich nie otworzysz.',
      'Idź do głównego wyjścia. Poprowadzę cię.',
    ]);
  }

  /** Fabuła: WD-09 z klasy i pierwszy pościg. */
  takeWd09(): void {
    if (!this.run.takeWd09()) return;
    this.notify('WD-09. Puszka prawie pusta, ale wystarczy.');
    void this.audio.play('click', this.player.camera.getWorldPosition(new THREE.Vector3()), 0.5);
    this.monster.spawn(
      this.world.ref('Ghost').getWorldPosition(new THREE.Vector3()),
    );
    void this.audio.play('flicker', this.player.camera.getWorldPosition(new THREE.Vector3()), 0.8);
    this.story.say([
      'Coś weszło do budynku. Widzisz je na końcu korytarza?',
      'Nie stój! Biegiem do piwnicy, do włazu!',
    ]);
  }

  /** Fabuła: spryskanie zardzewiałego włazu. */
  sprayHatch(): void {
    if (!this.run.sprayHatch()) {
      if (this.run.hatchSprayed) this.notify('Właz jest już spryskany.');
      return;
    }
    this.story.spray(this.hatchPosition);
    void this.audio.play('connect', this.hatchPosition, 0.5);
    this.notify('WD-09 rozpuszcza rdzę. Otwieram właz…');
    this.story.say(['Trzymaj się. Mechanizm puści za chwilę.']);
    this.hatchSprayAt = this.elapsed + 1.7;
  }

  /** Pominięcie jazdy samochodem. */
  skipIntro(): void {
    if (this.run.phase !== 'drive') return;
    this.car.finishIntro();
    this.finishDrive();
  }

  update(dt: number): void {
    this.world.beginFrame();
    const running = this.running;
    this.vr.update();
    this.hud.setMenu(running, this.vr.active);
    if (running) {
      this.elapsed += dt;
      this.desktop.update(dt, this.player.camera);
      if (this.run.phase === 'drive') this.updateDrive(dt);
      else if (this.run.phase === 'complete') this.updateEnding(dt);
      else {
        const input = this.vr.active ? this.vr.movement : this.desktop.movement;
        if (this.player.seated && input.lengthSq() > 0.01)
          this.cutscene.stand(this.vr.active);
        this.player.update(
          input.x,
          input.y,
          dt,
          this.vr.active,
          this.run.phase === 'blackout',
          !this.vr.active && this.desktop.sprinting,
        );
        this.actions.update(dt);
        this.cutscene.update(dt, this.run, this.vr.active);
        this.population.update(dt);
        this.terminal.update(dt);
        this.monster.update(
          dt,
          this.player.root.position,
          this.run.phase === 'chase' ? 4.1 : 4.7,
        );
        this.checkMonsterCatch();
        this.updateTransitions();
        if (input.lengthSq() > 0.1 && this.elapsed > this.stepAt && !this.player.seated) {
          this.stepAt = this.elapsed + 0.55;
          void this.audio.play('step', this.player.root.position, 0.16);
        }
      }
      this.story.update(dt);
      if (this.run.phase === 'drive')
        this.audio.moveLoop('carEngine', this.car.position);
    }
    this.phone.update(running ? dt : 0, this.run.phase === 'morning', this.vr.active);
    this.updateDoors(dt);
    this.generator.update(this.elapsed, running ? dt : 0);
    const head = this.player.camera.getWorldPosition(new THREE.Vector3());
    this.lights.update(this.run, head, this.elapsed, running ? dt : 0);
    this.audio.update(this.run, !running);
    this.hud.update(
      this.run,
      running ? this.actions.prompt() : '',
      this.elapsed < this.noteUntil ? this.note : '',
    );
  }

  private updateDrive(dt: number): void {
    const pose = this.car.updateIntro(dt);
    this.player.setDriverView(pose.position, pose.quaternion);
    if (pose.done) this.finishDrive();
  }

  private finishDrive(): void {
    if (!this.run.arrive()) return;
    this.player.reset(false);
    this.car.parkAtSchool();
    this.audio.stop('carEngine');
    this.story.say(
      [
        'Poniedziałek, 07:41. IX Liceum Ogólnokształcące w Gdańsku.',
        'Dwie matmy na osiem. Świetny początek tygodnia.',
      ],
      'MYŚLI',
    );
    this.notify('Wysiadasz z auta i idziesz w stronę wejścia.');
    void this.audio.play('door', this.player.root.position, 0.5);
  }

  private updateTransitions(): void {
    const head = this.player.camera.getWorldPosition(new THREE.Vector3());
    const feet = new THREE.Vector3(head.x, this.player.root.position.y + 0.5, head.z);
    if (this.run.phase === 'walk' && this.world.zoneContains('ExitZone', feet)) {
      if (this.run.enterSchool()) {
        this.story.say(['Drzwi na prąd. W środku ciepło, ale i tak chce się spać.']);
        this.notify('Jesteś w szkole. Sala 204 jest po lewej.');
      }
    }
    if (this.run.phase === 'night' && !this.nightIntro) {
      this.nightIntro = true;
      this.story.say([
        'Halo? … Halo, słyszysz mnie?',
        'Szkoła jest odcięta od prądu. Musisz się stąd wydostać.',
      ]);
    }
    if (this.run.phase === 'exit' && this.world.zoneContains('ExitZone', feet)) {
      if (this.run.discoverExit())
        this.story.say([
          'Drzwi są na prąd. Bez agregatu ich nie otworzysz.',
          'Agregat jest w piwnicy. Właz przy schodach jest zardzewiały.',
          'W sali 204, w skrzynce, jest WD-09. Weź go i wróć do włazu.',
        ]);
    }
    if (
      this.run.phase === 'chase' &&
      this.player.root.position.distanceTo(this.hatchPosition) < 3.4
    ) {
      if (this.run.hideFromChase()) {
        this.monster.hide();
        this.story.say([
          'Zgubiło cię. Właz jest przed tobą — spryskaj mechanizm WD-09.',
        ]);
      }
    }
    if (
      this.run.phase === 'hatch' &&
      this.hatchSprayAt > 0 &&
      this.elapsed >= this.hatchSprayAt
    ) {
      this.hatchSprayAt = -1;
      if (this.run.openHatch()) {
        const hinge = this.world.ref('StairHinge');
        hinge.quaternion.copy(this.serviceOpen);
        hinge.rotateY(-THREE.MathUtils.degToRad(100));
        hinge.updateWorldMatrix(true, true);
        void this.audio.play('door', this.hatchPosition, 0.8);
        this.story.say([
          'Wchodź. Agregat jest na dole. Połącz kable i pociągnij wajchę.',
        ]);
        this.notify('Właz otwarty. Schodzisz do piwnicy.');
      }
    }
    if (this.run.phase === 'portiernia' && !this.powerAnnounced) {
      this.powerAnnounced = true;
      this.monster.spawn(
        this.world.ref('Ghost').getWorldPosition(new THREE.Vector3()),
      );
      this.story.say([
        'Agregat pracuje. Światła wracają… ale coś idzie za tobą.',
        'Portiernia jest przy wejściu. Naciśnij przycisk otwierający drzwi!',
      ]);
    }
    if (this.run.phase === 'escape' && this.world.zoneContains('EndZone', feet)) {
      if (this.run.leave()) this.beginEnding();
    }
  }

  private checkMonsterCatch(): void {
    if (!this.monster.visible) return;
    if (
      this.monster.distanceTo(this.player.root.position) < 1.05 &&
      this.elapsed - this.caughtAt > 4
    ) {
      this.caughtAt = this.elapsed;
      this.story.flashCaught();
      this.monster.pushBack(this.player.root.position, 8);
      void this.audio.play('flicker', this.player.root.position, 0.9);
      this.notify('Prawie cię dopadło! Nie oglądaj się za siebie!');
    }
  }

  private beginEnding(): void {
    this.endingAt = 0;
    this.screeched = false;
    this.paperShown = false;
    this.monster.hide();
    const view = this.car.showForEnding();
    this.endingCamera.copy(view.camera);
    this.endingTarget.copy(view.target);
    this.player.setCinematic(view.camera, view.target);
    void this.audio.play('carEngine', this.car.position, 0.32, true, 8);
    this.story.say(['Wsiadaj! Nie ma czasu na pożegnania.'], 'KRÓTKOFALÓWKA');
    this.notify('Udało się. Wyjeżdżasz sprzed szkoły.');
  }

  private updateEnding(dt: number): void {
    this.endingAt += dt;
    this.car.updateEnding(dt);
    this.audio.moveLoop('carEngine', this.car.position);
    this.player.setCinematic(this.endingCamera, this.endingTarget);
    if (!this.screeched && this.endingAt > 1.4) {
      this.screeched = true;
      this.audio.screech();
    }
    if (!this.paperShown && this.endingAt > 3.4) {
      this.paperShown = true;
      this.story.showPaper();
    }
  }

  private updateDoors(dt: number): void {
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
    this.grabs.restoreParents();
    this.world.reset();
    this.player.reset(this.vr.active);
    this.run = new SchoolRun();
    this.phone.reset();
    this.elapsed = 0;
    this.morningBellPlayed = false;
    this.nightIntro = false;
    this.powerAnnounced = false;
    this.hatchSprayAt = -1;
    this.caughtAt = -10;
    this.endingAt = -1;
    this.screeched = false;
    this.paperShown = false;
    this.noteUntil = 0;
    this.actions.reset();
    this.generator.reset();
    this.terminal.reset();
    this.audio.reset();
    this.cutscene.reset();
    this.lights.reset();
    this.population.reset();
    this.story.reset();
    this.monster.reset();
    this.car.reset();
    this.car.startIntro();
    this.world.ref('StairHinge').quaternion.copy(this.serviceOpen);
    this.desktop.pause();
    this.hud.setMenu(false, this.vr.active);
    if (this.vr.active) void this.audio.unlock().then(() => this.startAmbience());
  }
}
