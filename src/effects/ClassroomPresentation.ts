import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';

/** Images displayed on the classroom 9 multimedia board. */
export class ClassroomPresentation {
  private readonly slides: THREE.Texture[];
  private readonly material: THREE.MeshBasicMaterial;
  readonly screen: THREE.Mesh;
  private index = -1;

  constructor(world: SchoolWorld) {
    const board = world.get('school:School Assets / Tablica');
    const bounds = new THREE.Box3().setFromObject(board);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const loader = new THREE.TextureLoader();
    this.slides = [1, 2, 3].map(i => {
      const texture = loader.load(`/assets/classroom-slides/0${i}.png`);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    });
    this.material = new THREE.MeshBasicMaterial({ map: this.slides[0], toneMapped: false });
    this.screen = new THREE.Mesh(new THREE.PlaneGeometry(size.z * .98, size.y * .98), this.material);
    this.screen.name = 'Prezentacja w sali 9';
    this.screen.position.copy(world.scene.root.worldToLocal(new THREE.Vector3(bounds.max.x + .01, center.y, center.z)));
    this.screen.rotation.y = Math.PI / 2;
    this.screen.visible = false;
    world.scene.root.add(this.screen);
  }

  get active(): boolean { return this.index >= 0; }
  start(): void { this.index = 0; this.material.map = this.slides[0]; this.material.needsUpdate = true; this.screen.visible = true; }
  advance(): boolean {
    if (!this.active) return false;
    this.index++;
    if (this.index >= this.slides.length) { this.reset(); return true; }
    this.material.map = this.slides[this.index];
    this.material.needsUpdate = true;
    return false;
  }
  reset(): void { this.index = -1; this.screen.visible = false; }
}
