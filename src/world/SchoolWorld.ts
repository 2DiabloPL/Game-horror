import * as THREE from 'three';
import { SchoolItem, itemKinds, type ItemKind } from '../interactions/SchoolItem';
import type { LoadedScene } from './SceneLoader';

/** Wygodne odwołania do oryginalnych obiektów, bez szukania ich po nazwie co klatkę. */
export class SchoolWorld {
  readonly items: SchoolItem[];
  readonly solids: THREE.Mesh[];
  private frameSolids: THREE.Mesh[] | null = null;
  private initial = new Map<
    THREE.Object3D,
    {
      position: THREE.Vector3;
      rotation: THREE.Quaternion;
      scale: THREE.Vector3;
      visible: boolean;
    }
  >();

  constructor(readonly scene: LoadedScene) {
    this.items = scene.data.items.map((data) => new SchoolItem(this.get(data.id), data));
    this.solids = scene.colliders;
    for (const node of scene.data.nodes) {
      if (node.classroomDoor) this.get(node.id).userData.classroomDoor = true;
    }
    for (const object of scene.objects.values()) {
      this.initial.set(object, {
        position: object.position.clone(),
        rotation: object.quaternion.clone(),
        scale: object.scale.clone(),
        visible: object.visible,
      });
    }
    // Oryginalny rig i HUD Unity są zastąpione przez moduły przeglądarkowe.
    for (const field of ['Player', 'HUD', 'FadeScreen', 'PourStream'])
      this.ref(field).visible = false;
    this.ref('Ghost').visible = false;
    this.ref('Handprint').visible = false;
    this.item('flashlight').object.visible = false;
  }

  /** Edytor zmienił pozycję obiektu — to jest teraz jego stan wyjściowy po resecie gry. */
  rebase(object: THREE.Object3D): void {
    this.initial.set(object, {
      position: object.position.clone(),
      rotation: object.quaternion.clone(),
      scale: object.scale.clone(),
      visible: object.visible,
    });
    this.invalidateSolids();
  }

  get(id: string): THREE.Object3D {
    const object = this.scene.objects.get(id);
    if (!object) throw new Error('Nie znaleziono obiektu sceny: ' + id);
    return object;
  }

  ref(field: string): THREE.Object3D {
    const id = this.scene.data.director[field];
    if (typeof id !== 'string') throw new Error('Brak odwołania reżysera: ' + field);
    return this.get(id);
  }

  refs(field: string): THREE.Object3D[] {
    const ids = this.scene.data.director[field];
    return Array.isArray(ids) ? ids.map((id) => this.get(id)) : [];
  }

  item(kind: ItemKind, index = 0, socket = false): SchoolItem {
    const item = this.items.find(
      (item) => item.kind === kind && item.index === index && item.socket === socket,
    );
    if (!item) throw new Error(`Brak przedmiotu: ${kind}/${index}/${socket}`);
    return item;
  }

  addItem(kind: ItemKind, object: THREE.Group, hitbox: THREE.Mesh): SchoolItem {
    object.name = kind;
    if (!object.parent) this.scene.root.add(object);
    object.add(hitbox);
    hitbox.userData.colliderOwner = object;
    this.solids.push(hitbox);
    const item = new SchoolItem(object, {
      id: kind,
      Kind: itemKinds.indexOf(kind),
      Index: 0,
      Socket: 0,
      Prompt: '',
      HomePosition: { x: 0, y: 0, z: 0 },
      Anchor: { x: 0, y: 0, z: 0 },
      Spout: '0',
      Indicator: '0',
      Line: '0',
    });
    this.items.push(item);
    this.rebase(object);
    return item;
  }

  belongsTo(object: THREE.Object3D, ancestor: THREE.Object3D): boolean {
    for (let current: THREE.Object3D | null = object; current; current = current.parent) {
      if (current === ancestor) return true;
    }
    return false;
  }

  beginFrame(): void {
    this.scene.root.updateMatrixWorld(true);
    this.frameSolids = null;
  }

  invalidateSolids(): void {
    this.frameSolids = null;
  }

  activeSolids(ignore?: THREE.Object3D): THREE.Mesh[] {
    if (!ignore && this.frameSolids) return this.frameSolids;
    const result = this.solids.filter((mesh) => {
      const owner = mesh.userData.colliderOwner as THREE.Object3D;
      if (ignore && this.belongsTo(owner, ignore)) return false;
      if (
        this.items.some(
          (item) =>
            (item.holder !== null ||
              item.connected ||
              item.kind === 'phone' ||
              item.object.userData.mounted) &&
            this.belongsTo(owner, item.object),
        )
      )
        return false;
      for (let current: THREE.Object3D | null = owner; current; current = current.parent)
        if (!current.visible) return false;
      return true;
    });
    if (!ignore) this.frameSolids = result;
    return result;
  }

  zoneContains(field: string, position: THREE.Vector3): boolean {
    const object = this.ref(field);
    const node = this.scene.data.nodes.find(
      (node) => node.id === object.userData.sourceId,
    );
    const collider = node?.colliders?.[0];
    if (!collider) return false;
    const local = object
      .worldToLocal(position.clone())
      .sub(new THREE.Vector3().fromArray(collider.center));
    return (
      Math.abs(local.x) <= collider.size[0] / 2 &&
      Math.abs(local.y) <= collider.size[1] / 2 &&
      Math.abs(local.z) <= collider.size[2] / 2
    );
  }

  reset(): void {
    this.invalidateSolids();
    for (const [object, initial] of this.initial) {
      object.position.copy(initial.position);
      object.quaternion.copy(initial.rotation);
      object.scale.copy(initial.scale);
      object.visible = initial.visible;
    }
    for (const item of this.items) {
      item.holder = null;
      item.connected = false;
      item.capOpen = false;
      item.object.userData.mounted = false;
    }
    for (const field of [
      'Player',
      'HUD',
      'FadeScreen',
      'PourStream',
      'Ghost',
      'Handprint',
      'Torch',
    ])
      this.ref(field).visible = false;
    this.item('flashlight').object.visible = false;
    this.scene.root.updateMatrixWorld(true);
  }
}
