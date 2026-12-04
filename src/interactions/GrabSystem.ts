import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import { cableLength, isCable } from './CableConnection';
import type { SchoolItem } from './SchoolItem';

/** Chwyt kinematyczny. Po puszczeniu przedmiot wraca na miejsce, jak w Campus. */
export class GrabSystem {
  readonly held: (SchoolItem | null)[] = [null, null, null];
  constructor(private world: SchoolWorld) {}

  take(item: SchoolItem, hand: number): boolean {
    if (
      item.kind === 'fuelSource' ||
      this.held[hand] ||
      item.holder !== null ||
      item.connected ||
      item.socket
    )
      return false;
    this.world.scene.root.attach(item.object);
    this.world.invalidateSolids();
    item.object.userData.mounted = false;
    item.holder = hand;
    this.held[hand] = item;
    return true;
  }

  follow(hand: number, position: THREE.Vector3, rotation: THREE.Quaternion): void {
    const item = this.held[hand];
    if (!item || item.kind === 'starter') return;
    const maxDistance = isCable(item) ? cableLength(item) : Infinity;
    const delta = position.clone().sub(item.anchor);
    if (delta.length() > maxDistance) {
      delta.setLength(maxDistance);
      position = item.anchor.clone().add(delta);
    }
    item.object.position.copy(position);
    item.object.quaternion.copy(rotation);
  }

  release(hand: number): void {
    const item = this.held[hand];
    if (!item) return;
    this.world.invalidateSolids();
    this.held[hand] = null;
    item.holder = null;
    if (item.connected) return;
    item.homeParent.attach(item.object);
    item.object.position.copy(item.homeParent.worldToLocal(item.homePosition.clone()));
    const parentRotation = item.homeParent
      .getWorldQuaternion(new THREE.Quaternion())
      .invert();
    item.object.quaternion.copy(parentRotation.multiply(item.homeRotation));
  }

  dock(item: SchoolItem, socket: SchoolItem): void {
    const hand = item.holder;
    if (hand !== null) this.held[hand] = null;
    item.holder = null;
    item.connected = true;
    this.world.scene.root.attach(item.object);
    this.world.invalidateSolids();
    item.object.position.copy(socket.position);
    item.object.quaternion.copy(socket.object.getWorldQuaternion(new THREE.Quaternion()));
  }

  releaseAll(): void {
    for (let hand = 0; hand < 3; hand++) this.release(hand);
  }

  restoreParents(): void {
    this.releaseAll();
    for (const item of this.world.items)
      if (item.object.parent !== item.homeParent) item.homeParent.attach(item.object);
  }
}
