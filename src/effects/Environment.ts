import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import { StormSky } from './StormSky';
import { Weather } from './Weather';
import { atmosphere as settings } from './AtmosphereConfig';

// `density` — we wnętrzach, `outdoor` — pod otwartym niebem (mgła nad kampusem jest gęstsza).
const DAY = {
  color: new THREE.Color('#a3b1b5'),
  outdoorColor: new THREE.Color('#9aa8ad'),
  density: 0.0048,
  outdoor: settings.fogOutdoorDay,
};
const NIGHT = {
  color: new THREE.Color('#0d1922'),
  outdoorColor: new THREE.Color('#15242d'),
  density: settings.fogIndoorNight,
  outdoor: settings.fogOutdoorNight,
};
const flashColor = new THREE.Color('#9fb6e8');

/** Niebo, mgła, deszcz i błyski — wspólny stan pogody dla dnia i nocy. */
export class Environment {
  readonly sky = new StormSky();
  readonly weather: Weather;
  /** Dalekość widoku po uwzględnieniu mgły — używana do odcinania odległych obiektów. */
  readonly fog = new THREE.FogExp2(DAY.color.getHex(), DAY.density);
  flash = 0;
  private isNight = false;
  private outdoors = 1;
  private readonly base = new THREE.Color();
  private readonly preset = { ...DAY };

  constructor(
    world: SchoolWorld,
    private scene: THREE.Scene,
  ) {
    this.weather = new Weather(world);
    scene.add(this.sky.mesh, this.weather.group);
    this.apply(false);
  }

  get night(): boolean {
    return this.isNight;
  }

  /**
   * Zasięg widoku, po którym mgła i tak zasłania obiekty. We wnętrzach mgła jest rzadka,
   * ale tam i tak widać tylko kilkadziesiąt metrów — dalej siatki można odciąć.
   */
  get visibility(): number {
    const p = this.preset;
    const indoor = Math.min(this.isNight ? 85 : 130, 2.2 / p.density);
    const outdoor = Math.min(180, 2.2 / p.outdoor);
    return THREE.MathUtils.lerp(indoor, outdoor, this.outdoors);
  }

  /** 0 wewnątrz budynku, 1 pod otwartym niebem. */
  get outdoorFactor(): number {
    return this.outdoors;
  }

  apply(night: boolean): void {
    this.isNight = night;
    Object.assign(this.preset, night ? NIGHT : DAY);
    this.applyFog();
    this.fog.color.copy(this.base);
    this.sky.horizon.copy(this.base);
    this.scene.fog = this.fog;
    this.scene.background = this.base.clone();
  }

  /** Gęstość i kolor mgły zależą od tego, czy gracz stoi pod gołym niebem. */
  private applyFog(): void {
    const p = this.preset;
    this.fog.density = THREE.MathUtils.lerp(p.density, p.outdoor, this.outdoors);
    this.base.copy(p.color).lerp(p.outdoorColor, this.outdoors);
  }

  update(dt: number, flash: number, viewer: THREE.Vector3): void {
    this.flash = flash;
    const open = this.weather.openAt(viewer.x, viewer.z);
    // Nieprawidłowa pozycja nie może zatruć mgły wartością NaN (czarny ekran).
    this.outdoors = Number.isFinite(open)
      ? THREE.MathUtils.damp(this.outdoors, open, 2.2, Math.max(dt, 1 / 60))
      : this.outdoors;
    if (!Number.isFinite(this.outdoors)) this.outdoors = 0;
    this.applyFog();
    this.sky.update(dt, this.isNight ? 1 : 0, flash);
    // Błysk rozjaśnia mgłę i horyzont na ułamek sekundy.
    this.fog.color.copy(this.base).lerp(flashColor, Math.min(1, flash * 0.55));
    this.sky.horizon.copy(this.fog.color);
    if (this.scene.background instanceof THREE.Color) this.scene.background.copy(this.fog.color);
    this.weather.update(
      dt,
      this.isNight ? settings.rainNightOpacity : settings.rainDayOpacity,
      flash,
      this.fog.density,
      this.fog.color,
      this.outdoors,
    );
  }
}

