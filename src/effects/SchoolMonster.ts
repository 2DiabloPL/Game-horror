import * as THREE from 'three';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolWorld } from '../world/SchoolWorld';
import { PlayerMovement } from '../player/PlayerMovement';
import { monsterRouteSearch } from '../game/MonsterNavigation';
import {
  MONSTER_PUSH_BACK,
  MONSTER_TOUCH_COOLDOWN,
  MONSTER_TOUCH_DISTANCE,
  nextMonsterMode,
} from '../game/MonsterBrain';

const CHASE_SPEED = 3.85;
const PATROL_SPEED = 2;
const GROUND_FLOOR = 3.33575;
const PATROL_POINTS = [
  new THREE.Vector3(10.2, GROUND_FLOOR, -40.4),
  new THREE.Vector3(-18, GROUND_FLOOR, -40.4),
];
/** Wysokości ciała (nad stopami potwora), które liczą się jako „widzę go”. */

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
  private readonly movement: PlayerMovement;
  private current = '';
  private spawned = false;
  private cooldown = 0;
  private readonly point = new THREE.Vector3();
  private lastSeen: THREE.Vector3 | null = null;
  private readonly flat = new THREE.Vector3();
  private route: THREE.Vector3[] = [];
  private routeSearch: Generator<void, THREE.Vector3[], void> | null = null;
  private routeRefresh = 0;
  private wasSeen = false;
  private patrolling = false;
  private patrolTarget = 1;

  constructor(
    private readonly world: SchoolWorld,
    scene: THREE.Scene,
  ) {
    this.movement = new PlayerMovement(world);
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
    this.movement.place(position);
    this.lastSeen = null;
    this.route = [];
    this.routeSearch = null;
    this.routeRefresh = 0;
    this.wasSeen = false;
    this.patrolling = false;
    this.patrolTarget = 1;
    this.spawned = true;
    this.cooldown = MONSTER_TOUCH_COOLDOWN;
    this.object.visible = true;
    this.play('Walking');
  }

  activatePatrol(): void { this.patrolling = true; }

  hide(): void {
    this.spawned = false;
    this.patrolling = false;
    this.lastSeen = null;
    this.route = [];
    this.routeSearch = null;
    this.wasSeen = false;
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
    const seen = this.spawned && this.allowedGroundPosition(feet) && this.seesPlayer(eye);
    if (seen) { this.lastSeen = feet.clone(); this.route = []; this.routeSearch = null; this.routeRefresh = 0; }
    if (!seen && this.wasSeen) this.routeRefresh = 0;
    this.wasSeen = seen;
    const mode = nextMonsterMode({
      phase: run.phase,
      spawned: this.spawned,
      seen: seen || this.lastSeen !== null,
    });
    this.object.visible = mode !== 'hidden';
    if (mode === 'hidden') return null;
    this.cooldown = Math.max(0, this.cooldown - dt);
    const target = this.lastSeen;
    this.flat.set((target?.x ?? feet.x) - this.object.position.x, 0, (target?.z ?? feet.z) - this.object.position.z);
    const distance = this.flat.length();
    if (!seen && target && distance < 0.3 && Math.abs(target.y - this.object.position.y) < 0.5) this.lastSeen = null;
    if (mode === 'idle' || !this.lastSeen) {
      if (this.patrolling && ['generator', 'terminal', 'escape'].includes(run.phase)) this.updatePatrol(dt);
      else this.mixer.update(0);
      return null;
    }
    this.play('Running');
    this.mixer.update(dt);
    if (!seen && target) {
      this.routeRefresh -= dt;
      if (this.routeRefresh <= 0 && !this.routeSearch)
        this.routeSearch = monsterRouteSearch(this.world, this.object.position.clone(), target.clone());
      if (this.routeSearch) {
        const result = this.routeSearch.next();
        if (result.done) {
          this.route = result.value;
          let closest = 0;
          for (let i = 1; i < this.route.length; i++)
            if (this.route[i].distanceToSquared(this.object.position) < this.route[closest].distanceToSquared(this.object.position)) closest = i;
          if (closest > 0) this.route.splice(0, closest);
          this.routeSearch = null;
          this.routeRefresh = 1.5;
        }
      }
      while (this.route.length && Math.hypot(this.route[0].x - this.object.position.x, this.route[0].z - this.object.position.z) < .25) this.route.shift();
      const waypoint = this.route[0] ?? target;
      this.flat.set(waypoint.x - this.object.position.x, 0, waypoint.z - this.object.position.z);
    }
    const stepDistance = this.flat.length();
    if (stepDistance > 0.001) this.faceAndStep(this.flat.divideScalar(stepDistance), dt, stepDistance);
    if (Math.hypot(feet.x - this.object.position.x, feet.z - this.object.position.z) < MONSTER_TOUCH_DISTANCE && Math.abs(feet.y - this.object.position.y) < 1.5 && this.cooldown === 0) {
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
    this.movement.place(this.object.position);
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

  private seesPlayer(eye: THREE.Vector3): boolean {
    this.point.copy(this.object.position).add(new THREE.Vector3(0, 1.4, 0));
    const toEye = eye.clone().sub(this.point);
    const distance = toEye.length();
    if (distance < 0.001 || distance > 25) return false;
    this.raycaster.set(this.point, toEye.divideScalar(distance));
    this.raycaster.far = Math.max(0, distance - 0.2);
    return this.raycaster.intersectObjects(this.world.activeSolids(), false).length === 0;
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

  private allowedGroundPosition(position: THREE.Vector3): boolean {
    return Math.abs(position.y - GROUND_FLOOR) < .42 &&
      !this.world.zoneContains('StairZone', position.clone().add(new THREE.Vector3(0, .5, 0)));
  }

  private updatePatrol(dt: number): void {
    let target = PATROL_POINTS[this.patrolTarget];
    this.flat.set(target.x - this.object.position.x, 0, target.z - this.object.position.z);
    let distance = this.flat.length();
    if (distance < .5) {
      this.patrolTarget = 1 - this.patrolTarget;
      target = PATROL_POINTS[this.patrolTarget];
      this.flat.set(target.x - this.object.position.x, 0, target.z - this.object.position.z);
      distance = this.flat.length();
    }
    this.play('Walking');
    this.mixer.update(dt);
    if (distance > .001) this.faceAndStep(this.flat.divideScalar(distance), dt, distance, PATROL_SPEED);
  }

  private faceAndStep(direction: THREE.Vector3, dt: number, distance: number, speed = CHASE_SPEED): void {
    const want = Math.atan2(direction.x, direction.z);
    const turn = THREE.MathUtils.euclideanModulo(
      want - this.object.rotation.y + Math.PI,
      Math.PI * 2,
    ) - Math.PI;
    this.object.rotation.y += turn * (1 - Math.exp(-10 * dt));
    const step = Math.min(distance, speed * dt);
    for (const detour of DETOURS) {
      const heading = direction.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, detour);
      if (dt <= 0) return;
      const before = this.movement.position.clone();
      this.movement.move(heading.multiplyScalar(step / dt), dt);
      this.object.position.copy(this.movement.position);
      if (!this.allowedGroundPosition(this.object.position)) {
        this.movement.place(before);
        this.object.position.copy(before);
        continue;
      }
      if (this.object.position.distanceToSquared(before) > 0.000001) return;
    }
  }
}
