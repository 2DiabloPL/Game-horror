import * as THREE from 'three';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolWorld } from '../world/SchoolWorld';

export class SchoolLights {
  private ambient = new THREE.AmbientLight('#ffffff', 1.4);
  private torch = new THREE.SpotLight(
    '#fff2cf',
    20,
    15,
    THREE.MathUtils.degToRad(20),
    0.3,
    1.2,
  );
  private rain: THREE.Points;
  private building: THREE.Light[];
  private rescue: THREE.Light[];
  private night = false;
  private stormAt = 18;
  private lightningUntil = 0;
  forcedDarkUntil = 0;
  flashlightOn = true;

  constructor(
    private world: SchoolWorld,
    private scene: THREE.Scene,
  ) {
    scene.add(this.ambient);
    this.building = world
      .refs('BuildingLights')
      .map((object) => world.scene.lights.get(String(object.userData.sourceId))!)
      .filter(Boolean);
    this.rescue = world
      .refs('RescueLights')
      .map((object) => world.scene.lights.get(String(object.userData.sourceId))!)
      .filter(Boolean);
    world.ref('Torch').visible = false;
    const flashlight = world.item('flashlight').object;
    this.torch.position.set(0, 0, -0.18);
    const target = new THREE.Object3D();
    target.position.set(0, 0, -15);
    flashlight.add(this.torch, target);
    this.torch.target = target;
    const positions = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i++) {
      positions[i * 3] = Math.random() * 34 - 17;
      positions[i * 3 + 1] = Math.random() * 12;
      positions[i * 3 + 2] = -17 - Math.random() * 9;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rain = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: '#a7bdcf',
        size: 0.025,
        transparent: true,
        opacity: 0.6,
      }),
    );
    scene.add(this.rain);
    this.reset();
  }

  setNight(): void {
    this.night = true;
    this.world.ref('Sun').visible = false;
    this.scene.background = new THREE.Color('#03060b');
    this.scene.fog = new THREE.FogExp2('#050a10', 0.008);
    this.ambient.color.setRGB(0.012, 0.018, 0.03);
    this.ambient.intensity = 1;
    this.rain.visible = true;
  }

  update(run: SchoolRun, head: THREE.Vector3, elapsed: number, dt: number): void {
    const powered = run.powered;
    const nearest = [...this.building].sort(
      (a, b) =>
        a.getWorldPosition(new THREE.Vector3()).distanceToSquared(head) -
        b.getWorldPosition(new THREE.Vector3()).distanceToSquared(head),
    );
    for (const light of this.building)
      light.visible = (!this.night || powered) && nearest.indexOf(light) < 5;
    if (powered) {
      for (const light of this.building)
        if (light.visible)
          light.intensity = Math.sin(elapsed * 41 + light.id) > -0.95 ? 6 : 0.3;
    }
    this.torch.visible =
      run.flashlightTaken && this.flashlightOn && elapsed >= this.forcedDarkUntil;
    this.torch.intensity =
      run.phase === 'generator' && Math.sin(elapsed * 37) > 0.98 ? 3 : 20;
    for (let i = 0; i < this.rescue.length; i++)
      this.rescue[i].visible =
        (run.phase === 'escape' || run.phase === 'complete') &&
        (Math.floor(elapsed * 3) + i) % 2 === 0;
    if (this.night && elapsed > this.stormAt) {
      this.stormAt = elapsed + 18 + Math.random() * 12;
      this.lightningUntil = elapsed + 0.06;
    }
    if (this.night) this.ambient.intensity = elapsed < this.lightningUntil ? 6 : 1;
    if (this.rain.visible) {
      const position = this.rain.geometry.getAttribute(
        'position',
      ) as THREE.BufferAttribute;
      for (let i = 0; i < position.count; i++) {
        let y = position.getY(i) - dt * 7;
        if (y < 0) y += 12;
        position.setY(i, y);
      }
      position.needsUpdate = true;
    }
  }

  reset(): void {
    this.night = false;
    this.flashlightOn = true;
    this.forcedDarkUntil = 0;
    this.scene.background = new THREE.Color('#b3d5f0');
    this.scene.fog = new THREE.FogExp2('#b3cad6', 0.003);
    this.ambient.color.setRGB(0.47, 0.49, 0.48);
    this.ambient.intensity = 2;
    this.world.ref('Sun').visible = true;
    this.rain.visible = false;
    this.torch.visible = false;
    for (const light of this.rescue) light.visible = false;
  }
}
