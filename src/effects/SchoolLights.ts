import * as THREE from 'three';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolWorld } from '../world/SchoolWorld';
import { atmosphere } from './AtmosphereConfig';
import { Environment } from './Environment';
import { createTorchCookie } from './Flashlight';

/** Tyle świateł jednocześnie oświetla scenę. Stała liczba = brak rekompilacji shaderów. */
const POOL = 5;
/** Najbliższe lampy z tej puli rzucają prawdziwe cienie (ściany, filary, regały, meble). */
const SHADOW_SLOTS = atmosphere.shadowSlots;
/** O tyle metrów lampa musi być bliżej, żeby przejąć slot z cieniem (histereza). */
const SHADOW_SWAP = 1.2;
/** Odległość (m), na której ostatnie światło puli płynnie gaśnie przy zmianie zestawu. */
const BLEND = 3.2;
/** Piętra są ważone mocniej, żeby lampy z innej kondygnacji nie przeświecały przez sufit. */
const FLOOR_WEIGHT = 2.6;

interface Source {
  light: THREE.Light;
  position: THREE.Vector3;
  intensity: number;
  color: THREE.Color;
  range: number;
  decay: number;
  seed: number;
  faulty: boolean;
}

const glowTexture = (() => {
  let texture: THREE.CanvasTexture | null = null;
  return () => {
    if (texture) return texture;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.45)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.1)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
})();

const lampTint = new THREE.Color(atmosphere.lampTint);

export class SchoolLights {
  private ambient = new THREE.AmbientLight('#ffffff', 1.4);
  private torch = new THREE.SpotLight(
    '#fff2cf',
    atmosphere.torchIntensity,
    atmosphere.torchRange,
    THREE.MathUtils.degToRad(atmosphere.torchAngle),
    1,
    1.25,
  );
  private readonly deskLight = new THREE.PointLight('#ffe9b0', 3, 2.8, 2);
  private readonly deskHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: '#ffe9b0',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  private sources: Source[];
  private rescue: THREE.Light[];
  private pool: THREE.SpotLight[] = [];
  private readonly slotSource = new Int16Array(POOL).fill(-1);
  private readonly slotDist = new Float32Array(POOL);
  private readonly taken = new Uint8Array(POOL);
  private glows: THREE.Sprite[] = [];
  private sunLight: THREE.DirectionalLight;
  private sunDir = new THREE.Vector3(-0.4, -0.8, -0.45);
  private sunDay = { intensity: 1, color: new THREE.Color('#fff4e0') };
  /** Lampy sufitowe świecą w dzień (przy zachmurzeniu) i po przywróceniu prądu. */
  lampsOn = false;
  private night = false;
  private stormAt = 14;
  private stormStart = -1;
  private time = 0;
  private readonly nIndex = new Int16Array(POOL);
  private readonly nDist = new Float32Array(POOL);
  private readonly beamTarget = new THREE.Vector3();
  readonly environment: Environment;
  /** Siła aktualnego błysku pioruna 0..1. */
  flash = 0;
  forcedDarkUntil = 0;
  flashlightOn = true;
  private hadFlashlight = false;

  constructor(
    private world: SchoolWorld,
    private scene: THREE.Scene,
  ) {
    scene.add(this.ambient);
    this.ambient.layers.enable(4);
    for (const light of world.scene.lights.values()) light.layers.enable(4);
    this.sources = world
      .refs('BuildingLights')
      .map((object) => world.scene.lights.get(String(object.userData.sourceId))!)
      .filter(
        (light): light is THREE.PointLight =>
          Boolean(light) && light instanceof THREE.PointLight,
      )
      .map((light, index) => {
        const position = light.getWorldPosition(new THREE.Vector3());
        const seed = (index + 1) * 17.11 + position.x * 0.37 + position.z * 0.91;
        return {
          light,
          position,
          intensity: light.intensity,
          color: light.color.clone(),
          range: light.distance,
          decay: light.decay,
          seed,
          faulty: (index * 7 + 3) % atmosphere.faultyLampEvery === 0,
        };
      });
    // Oryginalne światła budynku nigdy nie są rysowane — zastępuje je stała pula.
    for (const source of this.sources) source.light.visible = false;
    for (let i = 0; i < POOL; i++) {
      // Lampa sufitowa świeci w dół szerokim stożkiem: plamy światła na podłodze,
      // ciemne sufity i kąty zamiast równomiernego oświetlenia punktowego.
      const light = new THREE.SpotLight(
        '#ffffff',
        0,
        8,
        THREE.MathUtils.degToRad(atmosphere.lampAngle),
        atmosphere.lampPenumbra,
        1.5,
      );
      light.layers.enable(4);
      light.visible = false;
      if (i < SHADOW_SLOTS) {
        light.castShadow = true;
        light.shadow.mapSize.set(atmosphere.lampShadowMap, atmosphere.lampShadowMap);
        light.shadow.camera.near = 0.3;
        light.shadow.bias = -0.0006;
        light.shadow.normalBias = 0.03;
        light.shadow.radius = 2.5;
      }
      scene.add(light, light.target);
      this.pool.push(light);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture(),
          color: '#ffffff',
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        }),
      );
      glow.visible = false;
      glow.renderOrder = 6;
      scene.add(glow);
      this.glows.push(glow);
    }
    this.rescue = world
      .refs('RescueLights')
      .map((object) => world.scene.lights.get(String(object.userData.sourceId))!)
      .filter(Boolean);
    // Własne słońce z cieniem podąża za graczem; oryginalne światło sceny jest wyłączone.
    const original = world
      .ref('Sun')
      .children.find(
        (child): child is THREE.DirectionalLight =>
          child instanceof THREE.DirectionalLight,
      );
    if (original) {
      this.sunDay.intensity = original.intensity;
      this.sunDay.color.copy(original.color);
      original.visible = false;
    }
    // Oryginalne słońce świeci prawie pionowo (brak światła przez okna) — używamy skośnego.
    this.sunDir.fromArray(atmosphere.sunDirection).normalize();
    this.sunLight = new THREE.DirectionalLight(this.sunDay.color, this.sunDay.intensity);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const shadowCamera = this.sunLight.shadow.camera;
    shadowCamera.left = shadowCamera.bottom = -28;
    shadowCamera.right = shadowCamera.top = 28;
    shadowCamera.near = 1;
    shadowCamera.far = 170;
    shadowCamera.updateProjectionMatrix();
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.05;
    this.sunLight.shadow.radius = 2;
    this.sunLight.layers.enable(4);
    scene.add(this.sunLight, this.sunLight.target);
    world.ref('Torch').visible = false;
    scene.add(this.torch, this.torch.target);
    this.torch.castShadow = true;
    this.torch.map = createTorchCookie();
    this.torch.shadow.mapSize.set(1024, 1024);
    this.torch.shadow.camera.near = 0.15;
    this.torch.shadow.radius = 3;
    this.torch.shadow.bias = -0.0004;
    this.torch.shadow.normalBias = 0.02;
    this.deskLight.layers.enable(4);
    this.deskLight.visible = false;
    this.deskHalo.visible = false;
    this.deskHalo.scale.set(0.55, 0.55, 1);
    scene.add(this.deskLight, this.deskHalo);
    this.environment = new Environment(world, scene);
    this.reset();
  }

  setNight(): void {
    this.night = true;
    // Noc: słońce służy tylko do błysków pioruna, bez kosztownych cieni.
    this.sunLight.castShadow = false;
    this.environment.apply(true);
    this.ambient.color.setRGB(0.02, 0.031, 0.05);
    this.ambient.intensity = 1;
    this.stormAt = 9;
    this.stormStart = -1;
  }

  update(
    run: SchoolRun,
    head: THREE.Vector3,
    view: THREE.Matrix4,
    elapsed: number,
    dt: number,
  ): void {
    this.time += dt;
    const lampsOn = run.powered || run.phase === 'morning';
    // Po podniesieniu latarki w ciemności i po awarii zasilania zapal ją automatycznie.
    if (run.flashlightTaken && !lampsOn && (!this.hadFlashlight || this.lampsOn))
      this.flashlightOn = true;
    this.hadFlashlight = run.flashlightTaken;
    this.lampsOn = lampsOn;
    this.lightView(this.lampsOn, head);
    const deskFlashlight = this.world.item('flashlight');
    const deskLit = this.night && deskFlashlight.visible && !run.flashlightTaken;
    this.deskLight.visible = deskLit;
    this.deskHalo.visible = deskLit;
    if (deskLit) {
      deskFlashlight.object.getWorldPosition(this.deskLight.position);
      this.deskLight.position.y += 0.16;
      this.deskHalo.position.copy(this.deskLight.position);
    }
    this.torch.visible =
      run.flashlightTaken && this.flashlightOn && elapsed >= this.forcedDarkUntil;
    if (this.torch.visible) {
      this.torch.position.lerp(head, 1 - Math.exp(-dt / atmosphere.flashlightLag));
      this.beamTarget.set(0, 0, -15).applyMatrix4(view);
      this.torch.target.position.lerp(
        this.beamTarget,
        1 - Math.exp(-dt / atmosphere.flashlightLag),
      );
    }
    // Delikatne drżenie żarnika i rzadkie krótkie przygasanie — latarka żyje.
    const wobble =
      1 +
      0.025 * Math.sin(elapsed * 23.1) * Math.sin(elapsed * 7.7) -
      (Math.sin(elapsed * 1.7) * Math.sin(elapsed * 4.3) > 0.93 ? 0.35 : 0);
    this.torch.intensity =
      run.phase === 'generator' && Math.sin(elapsed * 37) > 0.98
        ? 2
        : atmosphere.torchIntensity * wobble;
    for (let i = 0; i < this.rescue.length; i++)
      this.rescue[i].visible =
        (run.phase === 'escape' || run.phase === 'complete') &&
        (Math.floor(elapsed * 3) + i) % 2 === 0;

    this.flash = this.night ? this.lightning(elapsed) : 0;
    if (this.night) this.ambient.intensity = 1 + this.flash * 4.5;
    if (this.night) {
      this.sunLight.color.set('#9db4ee');
      this.sunLight.intensity = this.flash * 2.4;
    } else {
      this.sunLight.color.copy(this.sunDay.color);
      this.sunLight.intensity = this.sunDay.intensity * atmosphere.sunBoost;
    }
    // Cień słońca obejmuje okolicę gracza; środek przyciągany do siatki, żeby krawędzie nie falowały.
    const grid = 1;
    this.sunLight.target.position.set(
      Math.round(head.x / grid) * grid,
      Math.round(head.y / grid) * grid,
      Math.round(head.z / grid) * grid,
    );
    this.sunLight.position
      .copy(this.sunLight.target.position)
      .addScaledVector(this.sunDir, -80);
    this.environment.update(dt, this.flash, head);
  }

  /** Podwójny błysk: ostry, przerwa, dłuższy i wygasanie. Zwraca 0..1. */
  private lightning(elapsed: number): number {
    if (this.stormStart < 0 && elapsed > this.stormAt) {
      this.stormStart = elapsed;
      this.stormAt =
        elapsed +
        atmosphere.lightningMin +
        Math.random() * (atmosphere.lightningMax - atmosphere.lightningMin);
    }
    if (this.stormStart < 0) return 0;
    const t = elapsed - this.stormStart;
    if (t > 0.9) {
      this.stormStart = -1;
      return 0;
    }
    const first = t < 0.07 ? 1 : 0;
    const second = t > 0.16 && t < 0.62 ? Math.exp(-(t - 0.16) * 6) : 0;
    const flutter = t > 0.16 && t < 0.62 ? 0.75 + 0.25 * Math.sin(t * 90) : 1;
    return Math.min(1, first * 0.85 + second * flutter);
  }

  /**
   * Ustawia pulę świateł wokół `position`. Wywoływana też przez monitoring,
   * więc nie alokuje i nie zmienia liczby aktywnych świateł.
   */
  lightView(powered: boolean, position: THREE.Vector3): void {
    if (!powered || !this.sources.length) {
      for (let i = 0; i < POOL; i++) {
        this.pool[i].visible = false;
        this.glows[i].visible = false;
      }
      return;
    }
    const nIndex = this.nIndex;
    const nDist = this.nDist;
    let count = 0;
    for (let i = 0; i < this.sources.length; i++) {
      const p = this.sources[i].position;
      // Lampa świeci w dół: ta poniżej głowy (piętro niżej) nic tu nie oświetli.
      const rise = p.y - position.y;
      const dy = rise >= -0.3 ? rise * FLOOR_WEIGHT : 40 - rise * FLOOR_WEIGHT;
      const dx = p.x - position.x;
      const dz = p.z - position.z;
      const distance = Math.sqrt(dx * dx + dz * dz + dy * dy);
      let at: number;
      if (count < POOL) at = count++;
      else if (distance < nDist[POOL - 1]) at = POOL - 1;
      else continue;
      while (at > 0 && nDist[at - 1] > distance) {
        nDist[at] = nDist[at - 1];
        nIndex[at] = nIndex[at - 1];
        at--;
      }
      nDist[at] = distance;
      nIndex[at] = i;
    }
    const edge = count >= POOL ? nDist[POOL - 1] : Infinity;
    this.assignSlots(count);
    const time = this.time;
    for (let slot = 0; slot < POOL; slot++) {
      const light = this.pool[slot];
      const glow = this.glows[slot];
      const index = this.slotSource[slot];
      if (index < 0) {
        light.visible = false;
        glow.visible = false;
        continue;
      }
      const source = this.sources[index];
      let weight = Number.isFinite(edge) ? (edge - this.slotDist[slot]) / BLEND : 1;
      weight = weight >= 1 ? 1 : weight <= 0 ? 0 : weight * weight * (3 - 2 * weight);
      const flicker = this.flicker(source, time);
      light.visible = true;
      light.position.copy(source.position);
      light.target.position.set(
        source.position.x,
        source.position.y - 1,
        source.position.z,
      );
      light.color.copy(source.color).multiply(lampTint);
      light.distance = source.range;
      light.decay = source.decay;
      light.intensity =
        source.intensity *
        atmosphere.lampIntensity *
        (this.night ? 1 : atmosphere.dayLampScale) *
        weight *
        flicker;
      // Poświata znika, gdy kamera jest tuż przy lampie — inaczej zalewa cały ekran.
      const real = Math.hypot(
        source.position.x - position.x,
        source.position.y - position.y,
        source.position.z - position.z,
      );
      const near = THREE.MathUtils.smoothstep(real, 1.3, 4);
      glow.visible = weight * flicker * near > 0.02;
      glow.position.copy(source.position);
      glow.scale.setScalar(1.1 + weight * 0.5);
      const material = glow.material as THREE.SpriteMaterial;
      material.color.copy(source.color);
      material.opacity = atmosphere.lampGlow * weight * Math.min(1, flicker) * near * 0.5;
    }
  }

  /**
   * Przypisuje najbliższe lampy do slotów tak, by lampa zostawała w swoim slocie
   * (stabilne cienie), a sloty z cieniem zajmowały najbliższe z nich.
   */
  private assignSlots(count: number): void {
    const { nIndex, nDist, slotSource, slotDist, taken } = this;
    taken.fill(0);
    for (let slot = 0; slot < POOL; slot++) {
      let found = -1;
      for (let k = 0; k < count; k++)
        if (nIndex[k] === slotSource[slot]) {
          found = k;
          break;
        }
      if (found < 0) slotSource[slot] = -1;
      else {
        taken[found] = 1;
        slotDist[slot] = nDist[found];
      }
    }
    for (let k = 0; k < count; k++) {
      if (taken[k]) continue;
      for (let slot = 0; slot < POOL; slot++)
        if (slotSource[slot] < 0) {
          slotSource[slot] = nIndex[k];
          slotDist[slot] = nDist[k];
          break;
        }
    }
    for (let rank = 0; rank < Math.min(SHADOW_SLOTS, count); rank++) {
      let slot = -1;
      for (let j = 0; j < POOL; j++) if (slotSource[j] === nIndex[rank]) slot = j;
      if (slot < SHADOW_SLOTS) continue;
      let worst = 0;
      for (let j = 1; j < SHADOW_SLOTS; j++)
        if (slotSource[j] < 0 || slotDist[j] > slotDist[worst]) worst = j;
      if (slotSource[worst] >= 0 && slotDist[worst] - nDist[rank] <= SHADOW_SWAP)
        continue;
      const source = slotSource[worst];
      const distance = slotDist[worst];
      slotSource[worst] = slotSource[slot];
      slotDist[worst] = slotDist[slot];
      slotSource[slot] = source;
      slotDist[slot] = distance;
    }
  }

  private flicker(source: Source, t: number): number {
    const mild =
      1 -
      atmosphere.lampFlicker *
        Math.max(0, Math.sin(source.seed + t * 4.1) * Math.sin(source.seed * 2 + t * 17));
    if (!source.faulty) return mild;
    // Uszkodzone lampy: serie szybkich zgaśnięć i trzaski.
    const burst =
      Math.sin(t * 0.7 + source.seed) * Math.sin(t * 1.9 + source.seed * 3) > 0.74;
    if (!burst) return mild;
    const cell = Math.floor(t * 22 + source.seed);
    const gate = Math.sin(cell * 12.9898 + source.seed) * 43758.5453;
    return mild * (gate - Math.floor(gate) > 0.45 ? 1 : 0.08);
  }

  /**
   * Kompiluje shadery dla wszystkich kombinacji świateł z góry (ekran ładowania),
   * żeby pierwsze włączenie prądu albo latarki nie zacinało gry.
   */
  async warmup(renderer: THREE.WebGLRenderer, camera: THREE.Camera): Promise<void> {
    const position = camera.getWorldPosition(new THREE.Vector3());
    // [cień słońca, lampy, latarka, światło ratunkowe]
    const combos: [boolean, boolean, boolean, boolean][] = [
      [true, true, false, false],
      [true, false, false, false],
      [false, false, false, false],
      [false, false, true, false],
      [false, true, false, false],
      [false, true, true, false],
      [false, true, true, true],
      [false, true, false, true],
    ];
    for (const [sun, pool, torch, rescue] of combos) {
      this.sunLight.castShadow = sun;
      this.lightView(pool, position);
      this.torch.visible = torch;
      this.deskLight.visible = !sun && !pool && !torch;
      this.rescue.forEach((light, i) => (light.visible = rescue && i === 0));
      await renderer.compileAsync(this.scene, camera);
    }
    this.sunLight.castShadow = !this.night;
    this.lightView(false, position);
    this.torch.visible = false;
    this.deskLight.visible = false;
    for (const light of this.rescue) light.visible = false;
  }

  reset(): void {
    this.night = false;
    this.flash = 0;
    this.time = 0;
    this.stormStart = -1;
    this.flashlightOn = true;
    this.hadFlashlight = false;
    this.lampsOn = false;
    this.forcedDarkUntil = 0;
    this.environment?.apply(false);
    this.ambient.color.setRGB(0.47, 0.49, 0.48);
    this.ambient.intensity = atmosphere.dayAmbient;
    this.sunLight.castShadow = true;
    for (let i = 0; i < POOL; i++) {
      this.pool[i].visible = false;
      this.glows[i].visible = false;
    }
    this.torch.visible = false;
    this.deskLight.visible = false;
    this.deskHalo.visible = false;
    for (const light of this.rescue) light.visible = false;
  }
}
