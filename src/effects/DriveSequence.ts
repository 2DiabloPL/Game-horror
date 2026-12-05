import * as THREE from 'three';
import { SchoolCar } from './SchoolCar';
import { CAR_PARK_POSITION } from '../game/Arrival';

/** Scripted arrival and departure in the real school scene. */
export class DriveSequence {
  readonly camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .05, 180);
  private readonly car: SchoolCar;
  private mode: 'intro' | 'outro' | null = null;
  private elapsed = 0;
  private finished = false;
  private readonly start = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly focus = new THREE.Vector3();
  constructor(scene: THREE.Scene) { this.car = new SchoolCar(scene); }
  get active(): boolean { return this.mode !== null; }
  get ending(): boolean { return this.mode === 'outro'; }
  get departureStarted(): boolean { return this.mode === 'outro' && this.elapsed >= 2.9; }
  startIntro(playerEye: THREE.Vector3): void {
    this.mode='intro'; this.elapsed=0; this.finished=false; this.end.copy(playerEye);
    this.car.parkAtSchool();
    this.car.object.position.copy(CAR_PARK_POSITION);
    this.car.object.position.z = -32;
    this.car.object.rotation.y = Math.PI;
    this.camera.position.set(56, 4.3, -40);
    this.camera.lookAt(48.5, 2.16, -32);
  }
  startOutro(playerEye: THREE.Vector3): void {
    this.mode='outro'; this.elapsed=0; this.finished=false; this.start.copy(playerEye);
    this.car.object.visible = true;
    this.car.object.position.copy(CAR_PARK_POSITION);
    this.car.object.rotation.set(0, 0, 0);
    this.camera.position.copy(playerEye);
    this.camera.lookAt(CAR_PARK_POSITION.clone().add(new THREE.Vector3(0, 1, 0)));
  }
  update(dt: number): 'intro' | 'outro' | null {
    if (!this.mode || this.finished) return null;
    this.elapsed += dt;
    if (this.mode === 'intro') {
      const drive = THREE.MathUtils.smoothstep(this.elapsed, 0, 4.2);
      this.car.object.position.z = THREE.MathUtils.lerp(-32, CAR_PARK_POSITION.z, drive);
      if (this.elapsed < 4.2) this.car.spinWheels(dt);
      if (this.elapsed < 4.4) {
        this.camera.position.set(56, 4.3, this.car.position.z - 8);
        this.focus.copy(this.car.position).add(new THREE.Vector3(0,1,0));
      } else {
        const leave=THREE.MathUtils.smoothstep(this.elapsed, 4.4, 7.3);
        this.camera.position.lerpVectors(new THREE.Vector3(56,4.3,-4.5), this.end, leave);
        this.focus.lerpVectors(new THREE.Vector3(48.5,2.16,3.5), new THREE.Vector3(31,2.7,3.5), leave);
      }
      this.camera.lookAt(this.focus);
      if (this.elapsed < 7.3) return null;
      this.mode=null; return 'intro';
    }
    if (this.elapsed < 2.9) {
      const approach = THREE.MathUtils.smoothstep(this.elapsed, 0, 2.9);
      this.camera.position.lerpVectors(this.start, new THREE.Vector3(56, 4.3, -4.5), approach);
      this.focus.lerpVectors(new THREE.Vector3(31, 2.7, 3.5), CAR_PARK_POSITION.clone().add(new THREE.Vector3(0, 1, 0)), approach);
    } else {
      const departure = THREE.MathUtils.smoothstep(this.elapsed, 2.9, 7.1);
      this.car.object.position.z = THREE.MathUtils.lerp(CAR_PARK_POSITION.z, -32, departure);
      this.car.spinWheels(dt);
      this.camera.position.set(56, 4.3, this.car.position.z - 8);
      this.focus.copy(this.car.position).add(new THREE.Vector3(0, 1, 0));
    }
    this.camera.lookAt(this.focus);
    if (this.elapsed < 7.1) return null;
    this.finished=true; return 'outro';
  }
  reset(): void { this.mode=null; this.elapsed=0; this.finished=false; this.car.reset(); }
  resize(width: number, height: number): void { this.camera.aspect=width/height; this.camera.updateProjectionMatrix(); }
}
