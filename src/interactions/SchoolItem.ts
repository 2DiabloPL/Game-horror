import * as THREE from 'three';
import type { ItemData } from '../world/SceneTypes';

export const itemKinds = [
  'phone',
  'seat',
  'flashlight',
  'fuelCan',
  'cap',
  'wire',
  'feed',
  'starter',
  'terminal',
  'door',
  'serviceDoor',
  'fuelInlet',
  'monitor',
  'radio',
  'fuelHose',
  'fuelSource',
  'wd09',
] as const;
export type ItemKind = (typeof itemKinds)[number];

export class SchoolItem {
  readonly id: string;
  readonly kind: ItemKind;
  readonly index: number;
  readonly socket: boolean;
  readonly prompt: string;
  readonly anchor: THREE.Vector3;
  readonly homePosition: THREE.Vector3;
  readonly homeRotation: THREE.Quaternion;
  readonly homeParent: THREE.Object3D;
  connected = false;
  capOpen = false;
  holder: number | null = null;

  constructor(
    readonly object: THREE.Object3D,
    readonly data: ItemData,
  ) {
    this.id = data.id;
    this.kind = itemKinds[data.Kind];
    this.index = data.Index;
    this.socket = Boolean(data.Socket);
    this.prompt = data.Prompt;
    this.anchor = new THREE.Vector3(data.Anchor.x, data.Anchor.y, -data.Anchor.z);
    this.homeParent = object.parent!;
    this.homePosition = object.getWorldPosition(new THREE.Vector3());
    this.homeRotation = object.getWorldQuaternion(new THREE.Quaternion());
    object.userData.schoolItem = this;
  }

  get position(): THREE.Vector3 {
    return this.object.getWorldPosition(new THREE.Vector3());
  }

  get name(): string {
    if (this.kind === 'wire') return ['L1', 'N', 'PE', 'L2'][this.index];
    if (this.kind === 'feed') return this.index === 0 ? 'Wtyk A' : 'Wtyk B';
    const names: Partial<Record<ItemKind, string>> = {
      wd09: 'WD-09',
      phone: 'Telefon',
      flashlight: 'Latarka',
      fuelCan: 'Kanister',
      starter: 'Dźwignia agregatu',
      terminal: 'Terminal',
      door: 'Główne drzwi',
      seat: 'Twoje miejsce',
      fuelInlet: 'Fuel Input · agregat',
      fuelHose: 'Rura paliwowa',
      fuelSource: 'Fuel Output · zbiornik',
      cap: 'Korek',
      monitor: 'Monitoring · następna kamera',
      radio: this.object.userData.mounted ? 'Powtórz komunikat' : 'Weź krótkofalówkę',
    };
    return names[this.kind] ?? this.prompt;
  }

  get visible(): boolean {
    for (
      let current: THREE.Object3D | null = this.object;
      current;
      current = current.parent
    ) {
      if (!current.visible) return false;
    }
    return true;
  }
}
