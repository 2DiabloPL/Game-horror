import * as THREE from 'three';

/** Małe efekty pomocnicze: strumień paliwa i krótki błysk przy podłączeniu. */
export class SchoolParticles {
  private stream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 1, 6),
    new THREE.MeshBasicMaterial({ color: '#d8c887', transparent: true, opacity: 0.8 }),
  );
  private sparks = new THREE.Points(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(36), 3),
    ),
    new THREE.PointsMaterial({ color: '#ffd58b', size: 0.035, depthWrite: false }),
  );
  private velocities: THREE.Vector3[] = [];
  private sparkTime = 0;

  constructor(root: THREE.Object3D) {
    root.add(this.stream, this.sparks);
    this.clear();
  }

  setPour(start: THREE.Vector3, end: THREE.Vector3): void {
    const direction = end.clone().sub(start);
    this.stream.visible = true;
    this.stream.position.copy(start).lerp(end, 0.5);
    this.stream.scale.y = Math.max(0.01, direction.length());
    this.stream.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize(),
    );
  }

  stopPour(): void {
    this.stream.visible = false;
  }

  spark(position: THREE.Vector3): void {
    this.sparks.position.copy(position);
    const points = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.velocities = [];
    for (let i = 0; i < 12; i++) {
      points.setXYZ(i, 0, 0, 0);
      this.velocities.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.7,
          Math.random() * 0.7,
          (Math.random() - 0.5) * 0.7,
        ),
      );
    }
    points.needsUpdate = true;
    this.sparkTime = 0.25;
    this.sparks.visible = true;
  }

  update(dt: number): void {
    if (this.sparkTime <= 0) return;
    this.sparkTime -= dt;
    const points = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.velocities.length; i++) {
      const velocity = this.velocities[i];
      velocity.y -= 3 * dt;
      points.setXYZ(
        i,
        points.getX(i) + velocity.x * dt,
        points.getY(i) + velocity.y * dt,
        points.getZ(i) + velocity.z * dt,
      );
    }
    points.needsUpdate = true;
    if (this.sparkTime <= 0) this.sparks.visible = false;
  }

  clear(): void {
    this.stream.visible = false;
    this.sparks.visible = false;
    this.sparkTime = 0;
  }
}
