import * as THREE from 'three';

/** Istota z korytarza: wysoka, ciemna sylwetka ze świecącymi oczami. */
export class SchoolMonster {
  readonly object = new THREE.Group();
  private eyeMaterial = new THREE.MeshBasicMaterial({ color: '#ff2d1f' });
  private limb: THREE.Mesh[] = [];
  private active = false;
  private bob = 0;

  constructor(scene: THREE.Scene) {
    const skin = new THREE.MeshStandardMaterial({
      color: '#16100f',
      roughness: 0.95,
      metalness: 0,
    });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.1, 4, 10), skin);
    torso.position.y = 1.35;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skin);
    head.position.set(0, 2.15, -0.02);
    head.scale.set(0.9, 1.2, 0.9);
    for (const x of [-0.36, 0.36]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 1.25, 4, 8), skin);
      arm.position.set(x, 1.3, 0);
      arm.rotation.z = x > 0 ? -0.12 : 0.12;
      this.limb.push(arm);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.9, 4, 8), skin);
      leg.position.set(x * 0.42, 0.45, 0);
      this.limb.push(leg);
      this.object.add(arm, leg);
    }
    for (const x of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), this.eyeMaterial);
      eye.position.set(x, 2.2, -0.22);
      this.object.add(eye);
    }
    const glow = new THREE.PointLight('#ff2a17', 2.2, 4, 2);
    glow.position.set(0, 2.1, -0.3);
    this.object.add(torso, head, glow);
    this.object.visible = false;
    scene.add(this.object);
  }

  get visible(): boolean {
    return this.object.visible;
  }

  spawn(position: THREE.Vector3): void {
    this.object.position.copy(position);
    this.object.visible = true;
    this.active = true;
  }

  hide(): void {
    this.active = false;
    this.object.visible = false;
  }

  distanceTo(position: THREE.Vector3): number {
    return this.object.position.distanceTo(position);
  }

  /** Goni gracza, ale nie przenika przez podłogę — trzyma wysokość stóp celu. */
  update(dt: number, target: THREE.Vector3, speed: number): void {
    if (!this.active) return;
    this.bob += dt;
    const flat = target.clone();
    flat.y = this.object.position.y;
    const delta = flat.clone().sub(this.object.position);
    const distance = delta.length();
    if (distance > 0.55) {
      delta.normalize();
      this.object.position.addScaledVector(delta, Math.min(distance, speed * dt));
      const yaw = Math.atan2(-delta.x, -delta.z);
      this.object.rotation.y = yaw;
    }
    this.object.position.y = target.y;
    const sway = Math.sin(this.bob * 9) * 0.06;
    for (const [index, limb] of this.limb.entries())
      limb.rotation.x = Math.sin(this.bob * 9 + index * 1.7) * 0.35;
    this.object.children[0].position.y = 1.35 + Math.abs(sway) * 0.4;
    this.eyeMaterial.color.setRGB(1, 0.12 + Math.abs(sway), 0.08);
  }

  /** Odsuwa bestię po nieudanym złapaniu, żeby pętla pościgu była grywalna. */
  pushBack(target: THREE.Vector3, distance = 7): void {
    const away = this.object.position.clone().sub(target);
    away.y = 0;
    if (away.lengthSq() < 0.001) away.set(0, 0, 1);
    this.object.position.addScaledVector(away.normalize(), distance);
  }

  reset(): void {
    this.hide();
    this.object.position.set(0, 0, 0);
    this.bob = 0;
  }
}
