import * as THREE from 'three';
import type { SchoolPhase } from './SchoolRun';

/** Reguły potwora bez grafiki: kiedy go widać i co wtedy robi. */
export const MONSTER_RANGE = 25;
export const MONSTER_VIEW_HALF_ANGLE = THREE.MathUtils.degToRad(35);
export const MONSTER_TOUCH_DISTANCE = 1;
export const MONSTER_PUSH_BACK = 7;
export const MONSTER_DARK_SECONDS = 1;
export const MONSTER_TOUCH_COOLDOWN = 3;

export type MonsterMode = 'hidden' | 'idle' | 'chase';

const hiddenPhases: SchoolPhase[] = ['morning', 'blackout', 'complete'];

/** Czy cel leży w stożku widzenia (granice włącznie). Brak liczby = nie widać. */
export function inViewCone(
  eye: THREE.Vector3,
  forward: THREE.Vector3,
  target: THREE.Vector3,
  halfAngle = MONSTER_VIEW_HALF_ANGLE,
  range = MONSTER_RANGE,
): boolean {
  const toTarget = target.clone().sub(eye);
  const distance = toTarget.length();
  if (!(distance > 0) || distance > range) return false;
  const angle = toTarget.angleTo(forward);
  return angle <= halfAngle + 1e-9;
}

export function nextMonsterMode(input: {
  phase: SchoolPhase;
  spawned: boolean;
  seen: boolean;
  sameFloor: boolean;
}): MonsterMode {
  if (!input.spawned || hiddenPhases.includes(input.phase)) return 'hidden';
  return input.seen && input.sameFloor ? 'chase' : 'idle';
}
