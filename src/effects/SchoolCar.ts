import * as THREE from 'three';

export interface CarPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  done: boolean;
}

/**
 * Samochód z intro i finału. Jazda jest w pełni skryptowa: kamera siedzi
 * w środku, a auto okrąża budynek i zatrzymuje się przed wejściem.
 */
export class SchoolCar {
  readonly object = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private readonly center = new THREE.Vector3(4, 1.32, -4);
  private readonly radiusX = 52;
  private readonly radiusZ = 46;
  private readonly startAngle = Math.atan2(36 / 52, 8.5 / 46);
  private readonly loopSeconds = 15;
  private readonly parkSeconds = 3.2;
  private readonly parkPoint = new THREE.Vector3(40, 1.32, 4.5);
  private elapsed = 0;
  private intro = false;
  private fleeTime = -1;
  private endingT = 0;

  constructor(scene: THREE.Scene) {
    this.build();
    this.object.visible = false;
    scene.add(this.object);
  }

  private build(): void {
    const paint = new THREE.MeshStandardMaterial({
      color: '#5d6b74',
      roughness: 0.42,
      metalness: 0.55,
    });
    const dark = new THREE.MeshStandardMaterial({ color: '#121618', roughness: 0.9 });
    const glass = new THREE.MeshStandardMaterial({
      color: '#1d2a33',
      roughness: 0.15,
      metalness: 0.8,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.62, 4.2), paint);
    body.position.y = 0.62;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.28, 1.25), paint);
    hood.position.set(0, 0.98, -1.35);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.66, 2.1), paint);
    cabin.position.set(0, 1.26, 0.25);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.5, 0.06), glass);
    windshield.position.set(0, 1.32, -0.85);
    windshield.rotation.x = -0.32;
    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.46, 0.06), glass);
    rearGlass.position.set(0, 1.32, 1.32);
    rearGlass.rotation.x = 0.3;
    const bumpers = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.22, 0.22), dark);
    const frontBumper = bumpers.clone();
    frontBumper.position.set(0, 0.46, -2.1);
    const rearBumper = bumpers.clone();
    rearBumper.position.set(0, 0.46, 2.1);
    this.object.add(body, hood, cabin, windshield, rearGlass, frontBumper, rearBumper);

    for (const [x, z] of [
      [-0.86, -1.35],
      [0.86, -1.35],
      [-0.86, 1.4],
      [0.86, 1.4],
    ]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14),
        dark,
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.34, z);
      this.wheels.push(wheel);
      this.object.add(wheel);
    }

    const headlightMaterial = new THREE.MeshBasicMaterial({ color: '#fff4c9' });
    for (const x of [-0.62, 0.62]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), headlightMaterial);
      lamp.position.set(x, 0.78, -2.13);
      const light = new THREE.SpotLight('#fff1c4', 14, 34, 0.42, 0.45, 1.4);
      light.position.set(x, 0.8, -2.1);
      light.target.position.set(x, 0.1, -22);
      this.object.add(lamp, light, light.target);
    }
    const tailMaterial = new THREE.MeshBasicMaterial({ color: '#c0392b' });
    for (const x of [-0.66, 0.66]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.07), tailMaterial);
      lamp.position.set(x, 0.8, 2.13);
      this.object.add(lamp);
    }

    // Prosta kabina: deska rozdzielcza i kierownica, widoczne z miejsca kierowcy.
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.3), dark);
    dash.position.set(0, 1.02, -0.72);
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.028, 6, 18),
      new THREE.MeshStandardMaterial({ color: '#0c0e10', roughness: 0.7 }),
    );
    wheelRim.position.set(0.42, 1.06, -0.5);
    wheelRim.rotation.x = -0.45;
    this.object.add(dash, wheelRim);
  }

  spinWheels(dt: number, speed = 8): void {
    for (const wheel of this.wheels) wheel.rotation.x -= dt * speed;
  }

  get position(): THREE.Vector3 {
    return this.object.position;
  }

  startIntro(): void {
    this.intro = true;
    this.elapsed = 0;
    this.object.visible = true;
    this.placeOnLoop(0);
  }

  private placeOnLoop(progress: number): void {
    const a = this.startAngle + progress * Math.PI * 2;
    const x = this.center.x + Math.sin(a) * this.radiusX;
    const z = this.center.z + Math.cos(a) * this.radiusZ;
    this.object.position.set(x, this.center.y, z);
    const dx = Math.cos(a) * this.radiusX;
    const dz = -Math.sin(a) * this.radiusZ;
    this.object.rotation.set(0, Math.atan2(-dx, -dz), 0);
  }

  updateIntro(dt: number): CarPose {
    this.elapsed += dt;
    if (!this.intro) return { position: this.object.position.clone(), quaternion: this.object.quaternion.clone(), done: true };
    const loop = Math.min(1, this.elapsed / this.loopSeconds);
    this.placeOnLoop(loop);
    let done = false;
    if (this.elapsed > this.loopSeconds) {
      const t = Math.min(1, (this.elapsed - this.loopSeconds) / this.parkSeconds);
      const eased = t * t * (3 - 2 * t);
      const from = this.center.clone().add(
        new THREE.Vector3(
          Math.sin(this.startAngle) * this.radiusX,
          0,
          Math.cos(this.startAngle) * this.radiusZ,
        ),
      );
      this.object.position.copy(from.lerp(this.parkPoint, eased));
      this.object.rotation.set(0, THREE.MathUtils.lerp(this.headingOfLoop(), Math.PI / 2, eased), 0);
      done = t >= 1;
    }
    for (const wheel of this.wheels) wheel.rotation.x -= dt * 6;
    if (done) this.intro = false;
    return {
      position: this.object.position.clone(),
      quaternion: this.object.quaternion.clone(),
      done,
    };
  }

  private headingOfLoop(): number {
    const a = this.startAngle + Math.PI * 2;
    return Math.atan2(-Math.cos(a) * this.radiusX, Math.sin(a) * this.radiusZ);
  }

  /** Natychmiastowe zakończenie intro (pominięcie jazdy). */
  finishIntro(): void {
    this.intro = false;
    this.elapsed = this.loopSeconds + this.parkSeconds;
    this.parkAtSchool();
  }

  parkAtSchool(): void {
    this.object.position.copy(this.parkPoint);
    this.object.rotation.set(0, Math.PI / 2, 0);
    this.object.visible = true;
  }

  /** Samochód czeka przed szkołą, kamera patrzy na jego tył. */
  showForEnding(): { camera: THREE.Vector3; target: THREE.Vector3 } {
    this.object.visible = true;
    this.object.position.set(40, 1.32, 5.5);
    this.object.rotation.set(0, -Math.PI / 2, 0);
    this.fleeTime = -1;
    this.endingT = 0;
    return {
      camera: new THREE.Vector3(35, 2.6, 5.5),
      target: new THREE.Vector3(40.3, 1.5, 5.5),
    };
  }

  updateEnding(dt: number): void {
    this.endingT += dt;
    if (this.fleeTime < 0) {
      if (this.endingT >= 1.4) this.fleeTime = 0;
      return;
    }
    this.fleeTime += dt;
    this.object.position.x += dt * (3 + this.fleeTime * 7);
    for (const wheel of this.wheels) wheel.rotation.x -= dt * 18;
  }

  reset(): void {
    this.elapsed = 0;
    this.intro = false;
    this.fleeTime = -1;
    this.endingT = 0;
    this.object.visible = false;
    this.object.position.set(0, 0, 0);
  }
}
