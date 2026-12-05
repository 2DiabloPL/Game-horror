import * as THREE from 'three';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolWorld } from '../world/SchoolWorld';
import { atmosphere } from './AtmosphereConfig';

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
  private buildingIntensity = new Map<THREE.Light, number>();
  private night = false;
  private stormAt = 18;
  private lightningUntil = 0;
  private readonly beamTarget = new THREE.Vector3();
  forcedDarkUntil = 0;
  flashlightOn = true;

  constructor(
    private world: SchoolWorld,
    private scene: THREE.Scene,
  ) {
    scene.add(this.ambient);
    this.ambient.layers.enable(4);
    for (const light of world.scene.lights.values()) light.layers.enable(4);
    this.building = world
      .refs('BuildingLights')
      .map((object) => world.scene.lights.get(String(object.userData.sourceId))!)
      .filter(Boolean);
    for (const light of this.building) this.buildingIntensity.set(light, light.intensity);
    this.rescue = world
      .refs('RescueLights')
      .map((object) => world.scene.lights.get(String(object.userData.sourceId))!)
      .filter(Boolean);
    world.ref('Torch').visible = false;
    scene.add(this.torch, this.torch.target);
    this.torch.castShadow = true;
    this.torch.shadow.mapSize.set(512, 512);
    this.torch.shadow.radius = 3;
    this.torch.shadow.bias = -0.0003;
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

  update(
    run: SchoolRun,
    head: THREE.Vector3,
    view: THREE.Matrix4,
    elapsed: number,
    dt: number,
  ): void {
    this.lightView(run.powered, head);
    this.torch.visible =
      run.flashlightTaken && this.flashlightOn && elapsed >= this.forcedDarkUntil;
    if (this.torch.visible) {
      this.torch.position.lerp(head, 1 - Math.exp(-dt / atmosphere.flashlightLag));
      this.beamTarget.set(0, 0, -15).applyMatrix4(view);
      this.torch.target.position.lerp(this.beamTarget, 1 - Math.exp(-dt / atmosphere.flashlightLag));
    }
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
        let x = position.getX(i) + dt * atmosphere.wind * 2;
        if (x > 17) x -= 34;
        position.setX(i, x);
      }
      position.needsUpdate = true;
    }
  }

  lightView(powered: boolean, position: THREE.Vector3): void {
    const nearest = powered
      ? this.building
          .map((light) => ({
            light,
            distance: light.getWorldPosition(new THREE.Vector3()).distanceToSquared(position),
          }))
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 8)
          .map(({ light }) => light)
      : [];
    for (const light of this.building) {
      light.visible = nearest.includes(light);
      const base = this.buildingIntensity.get(light)!;
      const seed = light.id * 17.11;
      light.intensity = base * (1 - atmosphere.lampFlicker *
        Math.max(0, Math.sin(seed + position.x * .01 + performance.now() * .004) * Math.sin(seed * 2 + performance.now() * .017)));
    }
  }

  reset(): void {
    for (const light of this.building) light.visible = false;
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
