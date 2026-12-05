import * as THREE from 'three';
import { SchoolCar } from './SchoolCar';

/** Separate looping forest scene, so the school is never moved for the menu. */
export class ForestMenu {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, .1, 180);
  private readonly car: SchoolCar;
  private readonly trees: THREE.Group[] = [];
  private readonly stripes: THREE.Mesh[] = [];
  constructor() {
    this.scene.background = new THREE.Color('#a9b6ae');
    this.scene.fog = new THREE.Fog('#a9b6ae', 26, 115);
    this.scene.add(new THREE.HemisphereLight('#d9e8e4', '#36462f', 2.2));
    const sun = new THREE.DirectionalLight('#fff1d2', 2); sun.position.set(-15, 35, 18); this.scene.add(sun);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(250, 300), new THREE.MeshStandardMaterial({ color: '#334733', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.04; this.scene.add(ground);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 300), new THREE.MeshStandardMaterial({ color: '#303735', roughness: 1 }));
    road.rotation.x = -Math.PI / 2; road.position.y = 0; this.scene.add(road);
    const stripeMaterial = new THREE.MeshBasicMaterial({ color: '#aaa996' });
    for (let z = -120; z < 40; z += 8) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(.14, 3.2), stripeMaterial);
      stripe.rotation.x = -Math.PI / 2; stripe.position.set(0,.01,z); this.scene.add(stripe); this.stripes.push(stripe);
    }
    const trunk = new THREE.CylinderGeometry(.13,.25,2.4,6);
    const crown = new THREE.ConeGeometry(1.3,5,7);
    const bark = new THREE.MeshStandardMaterial({ color: '#493b2c', roughness: 1 });
    const foliage = [0x233d2d,0x2d4b35,0x38533b].map(color => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    for (let row=0; row<26; row++) for (const side of [-1,1]) for (let col=0;col<2;col++) {
      const tree = new THREE.Group();
      const stem = new THREE.Mesh(trunk,bark); stem.position.y=1.2;
      const leaves = new THREE.Mesh(crown,foliage[(row+col)%3]); leaves.position.y=4;
      tree.add(stem,leaves);
      const seed = Math.sin(row*17.4+col*8.3)*43758.5; const random=seed-Math.floor(seed);
      tree.position.set(side*(7+col*5+random*3),0,-120+row*6+random*3);
      tree.scale.setScalar(.85+random*.65); this.scene.add(tree); this.trees.push(tree);
    }
    this.car = new SchoolCar(this.scene); this.car.object.visible = true; this.car.position.set(1.2,0,0);
    this.camera.position.set(7.5, 4.1, 10); this.camera.lookAt(0,1.3,-4);
  }
  update(dt: number): void {
    this.car.spinWheels(dt);
    for (const tree of this.trees) { tree.position.z += dt*13; if (tree.position.z > 38) tree.position.z -= 156; }
    for (const stripe of this.stripes) { stripe.position.z += dt*13; if (stripe.position.z > 40) stripe.position.z -= 160; }
  }
  resize(width: number, height: number): void { this.camera.aspect=width/height; this.camera.updateProjectionMatrix(); }
}
