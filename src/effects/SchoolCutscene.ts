import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';
import type { PlayerRig } from '../player/PlayerRig';
import type { SchoolAudio } from './SchoolAudio';
import type { SchoolLights } from './SchoolLights';
import type { SchoolPopulation } from './SchoolPopulation';
import { ClassroomPresentation } from './ClassroomPresentation';

const bellAt = 1.4;
const fadeOutAt = 2.5;
const blackoutAt = 3;
const fadeInAt = blackoutAt + 1;
const wakeAt = fadeInAt + 2;

export class SchoolCutscene {
  readonly presentation: ClassroomPresentation;
  private material = new THREE.MeshBasicMaterial({
    color: '#000000',
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  private time = -1;
  private nightApplied = false;
  private bellPlayed = false;
  private initialPosition = new THREE.Vector3();
  private targetPosition = new THREE.Vector3();
  private standTime = -1;
  private standAtBlack = false;
  private standXR = false;
  private standFrom = new THREE.Vector3();
  private standTo = new THREE.Vector3();
  private initialRotation = new THREE.Quaternion();
  private initialCameraPosition = new THREE.Vector3();
  private seatedCameraPosition = new THREE.Vector3();
  private boardCameraPosition = new THREE.Vector3();
  private boardCameraRotation = new THREE.Quaternion();
  private seatedRotation = new THREE.Quaternion();

  constructor(
    private world: SchoolWorld,
    private player: PlayerRig,
    private population: SchoolPopulation,
    private lights: SchoolLights,
    private audio: SchoolAudio,
  ) {
    this.presentation = new ClassroomPresentation(world);
    const fade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    fade.position.z = -0.08;
    fade.renderOrder = 10000;
    fade.frustumCulled = false;
    player.camera.add(fade);
  }

  begin(xr: boolean): void {
    this.presentation.start();
    this.time = 0;
    this.nightApplied = false;
    this.bellPlayed = false;
    this.initialPosition.copy(this.player.root.position);
    this.initialRotation.copy(this.player.camera.quaternion);
    this.initialCameraPosition.copy(this.player.camera.position);
    this.player.sit(xr);
    this.targetPosition.copy(this.player.root.position);
    if (!xr) {
      this.seatedCameraPosition.copy(this.player.camera.position);
      this.seatedRotation.copy(this.player.camera.quaternion);
      this.player.root.updateWorldMatrix(true, true);
      const screen = this.presentation.screen;
      screen.updateWorldMatrix(true, false);
      const center = screen.getWorldPosition(new THREE.Vector3());
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(screen.matrixWorld);
      const geometry = screen.geometry as THREE.PlaneGeometry;
      const vertical = Math.tan(THREE.MathUtils.degToRad(this.player.camera.fov) / 2);
      const distance = Math.max(
        geometry.parameters.height / (2 * vertical * .8),
        geometry.parameters.width / (2 * vertical * this.player.camera.aspect * .8),
      );
      const eye = center.clone().addScaledVector(normal, distance);
      this.boardCameraPosition.copy(this.player.root.worldToLocal(eye.clone()));
      const view = new THREE.PerspectiveCamera();
      view.position.copy(eye);
      view.lookAt(center);
      this.boardCameraRotation.copy(this.player.root.getWorldQuaternion(new THREE.Quaternion()).invert()).multiply(view.quaternion);
    }
    if (xr) this.material.opacity = 1;
    this.population.setSeated(true, xr);
    void this.audio.play(
      'chalk',
      this.targetPosition.clone().add(new THREE.Vector3(0, 1, -2)),
      0.35,
    );
  }

  stand(xr: boolean): void {
    if (this.standTime >= 0) return;
    this.standTime = 0;
    this.standXR = xr;
    this.standAtBlack = false;
    this.standFrom.copy(this.player.root.position);
    this.standTo.copy(
      this.world.ref('StandAnchor').getWorldPosition(new THREE.Vector3()),
    );
    if (!xr) this.population.beginStand();
  }

  update(dt: number, run: SchoolRun, xr: boolean): void {
    if (this.standTime >= 0) {
      this.standTime += dt;
      if (this.standXR) {
        this.material.opacity =
          this.standTime < 0.2
            ? this.standTime / 0.2
            : Math.max(0, 1 - (this.standTime - 0.2) / 0.3);
        if (!this.standAtBlack && this.standTime >= 0.2) {
          this.player.stand(true);
          this.population.setSeated(false, true);
          this.standAtBlack = true;
        }
        if (this.standTime >= 0.5) {
          this.standTime = -1;
          this.material.opacity = 0;
        }
      } else {
        const progress = THREE.MathUtils.smoothstep(this.standTime, 0, 1.05);
        this.player.root.position.lerpVectors(this.standFrom, this.standTo, progress);
        this.player.camera.position.y = THREE.MathUtils.lerp(1.18, this.player.standingEyeHeight, progress);
        if (this.standTime >= 1.05) {
          this.player.stand(false);
          this.population.setSeated(false, false);
          this.standTime = -1;
        }
      }
    }
    if (this.time < 0) return;
    this.time += dt;
    if (this.presentation.active) this.time = Math.min(this.time, 1.1);
    if (!xr && this.time <= 1.1) {
      const progress = THREE.MathUtils.smoothstep(this.time, 0, 1.1);
      this.player.root.position.lerpVectors(
        this.initialPosition,
        this.targetPosition,
        progress,
      );
      this.player.camera.position.lerpVectors(this.initialCameraPosition, this.boardCameraPosition, progress);
      this.player.camera.quaternion.slerpQuaternions(
        this.initialRotation,
        this.boardCameraRotation,
        progress,
      );
    }
    if (!xr && !this.presentation.active && this.time > 1.1 && this.time <= 2.5) {
      const progress = THREE.MathUtils.smoothstep(this.time, 1.1, 2.1);
      this.player.camera.position.lerpVectors(this.boardCameraPosition, this.seatedCameraPosition, progress);
      this.player.camera.quaternion.slerpQuaternions(this.boardCameraRotation, this.seatedRotation, progress);
    }
    if (xr && this.time < 0.5) this.material.opacity = Math.max(0, 1 - this.time * 2);
    if (!this.bellPlayed && this.time >= bellAt) {
      this.bellPlayed = true;
      void this.audio.play(
        'bell',
        this.world.ref('SeatAnchor').getWorldPosition(new THREE.Vector3()),
        0.45,
      );
    }
    if (this.time >= bellAt && this.time < blackoutAt)
      this.audio.volume(
        'classroom',
        0.3 * (1 - (this.time - bellAt) / (blackoutAt - bellAt)),
      );
    if (this.time >= fadeOutAt && this.time < blackoutAt)
      this.material.opacity = (this.time - fadeOutAt) / (blackoutAt - fadeOutAt);
    if (!this.nightApplied && this.time >= blackoutAt) {
      this.nightApplied = true;
      this.material.opacity = 1;
      this.lights.setNight();
      this.population.setDay(false);
      this.world.item('flashlight').object.visible = true;
      this.audio.stop('classroom');
      void this.audio.play(
        'siren',
        this.player.camera
          .getWorldPosition(new THREE.Vector3())
          .add(new THREE.Vector3(8, 0, 0)),
        0.3,
      );
      void this.audio.play(
        'rain',
        this.world.ref('RainAudio').getWorldPosition(new THREE.Vector3()),
        0.23,
        true,
      );
      void this.audio.play(
        'breathing',
        this.player.camera.getWorldPosition(new THREE.Vector3()),
        0.08,
        true,
      );
    }
    if (this.time >= fadeInAt)
      this.material.opacity = Math.max(0, (wakeAt - this.time) / (wakeAt - fadeInAt));
    if (this.time >= wakeAt) {
      this.time = -1;
      this.material.opacity = 0;
      run.wake();
    }
  }

  reset(): void {
    this.presentation.reset();
    this.time = -1;
    this.standTime = -1;
    this.material.opacity = 0;
  }
}
