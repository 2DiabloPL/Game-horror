import * as THREE from 'three';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolWorld } from '../world/SchoolWorld';
import {
  MONSTER_PUSH_BACK,
  MONSTER_TOUCH_COOLDOWN,
  MONSTER_TOUCH_DISTANCE,
  inViewCone,
  nextMonsterMode,
} from '../game/MonsterBrain';

const CHASE_SPEED = 4.5;
/** Wysokości ciała (nad stopami potwora), które liczą się jako „widzę go”. */
const BODY_HEIGHTS = [0.4, 1, 1.6];
/** Skręty próbowane, gdy ściana blokuje prostą drogę do gracza. */
const DETOURS = [0, 0.6, -0.6, 1.2, -1.2];

/**
 * Nocny potwór. Biegnie do gracza tylko wtedy, gdy ten go widzi (stożek widzenia
 * i brak ściany pomiędzy). Poza kadrem zastyga w miejscu.
 */
export class SchoolMonster {
  readonly object = new THREE.Group();
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly raycaster = new THREE.Raycaster();
  private current = '';
  private spawned = false;
  private cooldown = 0;
  private readonly point = new THREE.Vector3();
  private readonly flat = new THREE.Vector3();

  constructor(
    private readonly world: SchoolWorld,
    scene: THREE.Scene,
  ) {
    const { model, clips } = world.scene.monster;
    model.traverse((part) => {
      if (part instanceof THREE.SkinnedMesh) part.frustumCulled = false;
    });
    this.object.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.raycaster.firstHitOnly = true;
    this.object.visible = false;
    scene.add(this.object);
  }

  get visible(): boolean {
    return this.object.visible;
  }

  spawn(position: THREE.Vector3): void {
    this.object.position.copy(position);
    this.spawned = true;
    this.cooldown = MONSTER_TOUCH_COOLDOWN;
    this.object.visible = true;
    this.play('Walking');
  }

  hide(): void {
    this.spawned = false;
    this.object.visible = false;
  }

  /** Zwraca 'touch', gdy potwór właśnie dopadł gracza. */
  update(
    dt: number,
    run: SchoolRun,
    eye: THREE.Vector3,
    forward: THREE.Vector3,
    feet: THREE.Vector3,
  ): 'touch' | null {
    const mode = nextMonsterMode({
      phase: run.phase,
      spawned: this.spawned,
      seen: this.spawned && this.isSeen(eye, forward),
      sameFloor: Math.abs(feet.y - this.object.position.y) < 2,
    });
    this.object.visible = mode !== 'hidden';
    if (mode === 'hidden') return null;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.flat.set(feet.x - this.object.position.x, 0, feet.z - this.object.position.z);
    const distance = this.flat.length();
    if (mode === 'idle') {
      this.mixer.update(0);
      return null;
    }
    this.play('Running');
    this.mixer.update(dt);
    if (distance > 0.001) this.faceAndStep(this.flat.divideScalar(distance), dt, distance);
    if (distance < MONSTER_TOUCH_DISTANCE && this.cooldown === 0) {
      this.cooldown = MONSTER_TOUCH_COOLDOWN;
      return 'touch';
    }
    return null;
  }

  /** Odsuwa potwora od gracza po dotknięciu, żeby pościg był grywalny. */
  pushBack(from: THREE.Vector3, distance = MONSTER_PUSH_BACK): void {
    const away = this.object.position.clone().sub(from);
    away.y = 0;
    if (away.lengthSq() < 0.001) away.set(0, 0, 1);
    away.normalize();
    this.object.position.addScaledVector(away, this.freeDistance(away, distance));
  }

  reset(): void {
    this.hide();
    this.cooldown = 0;
    this.object.rotation.set(0, 0, 0);
  }

  private play(name: string): void {
    if (this.current === name) return;
    const next = this.actions.get(name) ?? [...this.actions.values()][0];
    if (!next) return;
    const previous = this.actions.get(this.current);
    next.reset().play();
    previous?.crossFadeTo(next, 0.15, false);
    this.current = name;
  }

  private isSeen(eye: THREE.Vector3, forward: THREE.Vector3): boolean {
    return BODY_HEIGHTS.some((height) => {
      this.point.copy(this.object.position);
      this.point.y += height;
      if (!inViewCone(eye, forward, this.point)) return false;
      const toPoint = this.point.clone().sub(eye);
      const distance = toPoint.length();
      this.raycaster.set(eye, toPoint.divideScalar(distance));
      this.raycaster.far = Math.max(0, distance - 0.3);
      return this.raycaster.intersectObjects(this.world.activeSolids(), false).length === 0;
    });
  }

  /** Jak daleko wzdłuż kierunku potwór może się przesunąć, zanim trafi w ścianę. */
  private freeDistance(direction: THREE.Vector3, wanted: number): number {
    const origin = this.object.position.clone();
    origin.y += 0.9;
    this.raycaster.set(origin, direction);
    this.raycaster.far = wanted + 0.4;
    const hit = this.raycaster.intersectObjects(this.world.activeSolids(), false)[0];
    return hit ? Math.max(0, Math.min(wanted, hit.distance - 0.4)) : wanted;
  }

  private faceAndStep(direction: THREE.Vector3, dt: number, distance: number): void {
    const want = Math.atan2(direction.x, direction.z);
    const turn = THREE.MathUtils.euclideanModulo(
      want - this.object.rotation.y + Math.PI,
      Math.PI * 2,
    ) - Math.PI;
    this.object.rotation.y += turn * (1 - Math.exp(-10 * dt));
    const step = Math.min(distance, CHASE_SPEED * dt);
    for (const detour of DETOURS) {
      const heading = direction.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, detour);
      const free = this.freeDistance(heading, step);
      if (free > step * 0.5) {
        this.object.position.addScaledVector(heading, free);
        return;
      }
    }
  }
}
