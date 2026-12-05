import * as THREE from 'three';
import { SchoolItem, itemKinds, type ItemKind } from '../interactions/SchoolItem';
import type { SceneNode } from './SceneTypes';
import type { LoadedScene } from './SceneLoader';

/** Wygodne odwołania do oryginalnych obiektów, bez szukania ich po nazwie co klatkę. */
export class SchoolWorld {
  readonly items: SchoolItem[];
  readonly solids: THREE.Mesh[];
  private frameSolids: THREE.Mesh[] | null = null;
  private swingDoors: {
    hinge: THREE.Object3D;
    angle: number;
    exit: boolean;
    pivot: THREE.Vector3;
  }[] = [];
  private slidingDoors: {
    carrier: THREE.Object3D;
    pivot: THREE.Object3D;
    slideObject: THREE.Object3D;
    settings: NonNullable<SceneNode['slidingDoor']>;
    time: number;
    opening: boolean;
  }[] = [];
  private readonly doorTarget = new THREE.Quaternion();
  private readonly doorTurn = new THREE.Quaternion();
  private readonly doorAxis = new THREE.Vector3(0, 1, 0);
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
    const flashlightNode = this.ref('Flashlight');
    scene.root.attach(flashlightNode);
    flashlightNode.position.set(15.55, 4.34, -33.45);
    flashlightNode.rotation.set(Math.PI / 2, 0, 0);
    this.items = scene.data.items.map((data) => new SchoolItem(this.get(data.id), data));
    this.solids = scene.colliders;
    const terminal = this.item('terminal').object;
    terminal.position.set(32.05, 4.73, 12.76);
    terminal.rotation.set(0, 0, 0);
    for (const node of scene.data.nodes) {
      if (node.slidingDoor)
        this.slidingDoors.push({
          carrier: this.get(node.id),
          pivot: this.get(node.slidingDoor.pivot),
          slideObject: this.get(node.slidingDoor.slideObject ?? node.id),
          settings: { ...node.slidingDoor, angle: -Math.abs(node.slidingDoor.angle) },
          time: 0,
          opening: false,
        });
      if (node.classroomDoor || node.swingAngle !== undefined || node.name === 'Wooden Door.046 hinge')
        this.swingDoors.push({
          hinge: this.get(node.id),
          angle: node.swingAngle ?? Math.PI / 2,
          exit: node.exitLeaf ?? false,
          pivot: new THREE.Vector3(),
        });
    }
    for (const object of scene.objects.values()) {
      this.initial.set(object, {
        position: object.position.clone(),
        rotation: object.quaternion.clone(),
        scale: object.scale.clone(),
        visible: object.visible,
      });
    }
    // Keep the car's entrance and exit route clear.
    for (const id of ['school:School Assets / barierka.004', 'school:School Assets / barierka.005']) {
      const barrier = scene.objects.get(id);
      if (barrier) { barrier.visible = false; this.rebase(barrier); }
    }
    // The generator end of the supply lead is permanently connected.
    for (const item of this.items.filter((item) => item.kind === 'feed' && item.index === 0)) {
      item.object.visible = false;
      this.rebase(item.object);
    }
    // Oryginalny rig i HUD Unity są zastąpione przez moduły przeglądarkowe.
    for (const field of ['Player', 'HUD', 'FadeScreen', 'PourStream'])
      this.ref(field).visible = false;
    this.ref('Ghost').visible = false;
    this.ref('Handprint').visible = false;
    const flashlight = this.item('flashlight').object;
    const originalParts = [...flashlight.children];
    if (
      this.equipModel('flashlight', flashlight, 0.27, (model) => {
        model.rotation.y = Math.PI;
      })
    ) {
      for (const part of originalParts)
        for (const mesh of part.children)
          if (mesh instanceof THREE.Mesh && !mesh.userData.colliderOwner)
            mesh.visible = false;
    }
    const equipment = flashlight.children[flashlight.children.length - 1];
    if (equipment) {
      flashlight.updateWorldMatrix(true, true);
      const bounds = new THREE.Box3().setFromObject(equipment);
      if (!bounds.isEmpty()) flashlight.position.y += 4.254 - bounds.min.y;
    }
    this.item('flashlight').homePosition.copy(flashlight.getWorldPosition(new THREE.Vector3()));
    this.rebase(flashlight);
    flashlight.visible = false;
    this.excludeFlashlight(flashlight);
  }

  /** Render the device normally, but keep it outside the flashlight's light layer. */
  excludeFlashlight(object: THREE.Object3D): void {
    object.traverse(part => {
      if (!(part instanceof THREE.Mesh) || part.userData.colliderOwner) return;
      const clone = (material: THREE.Material): THREE.Material => {
        const copy = material.clone();
        copy.onBeforeCompile = shader => {
          const lights = THREE.ShaderChunk.lights_fragment_begin;
          const start = lights.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )');
          const end = lights.indexOf('#if ( NUM_SUN_LIGHTS > 0 )', start);
          const filtered = lights.slice(0, start) + lights.slice(start, end).replace(
            'getSpotLightInfo( spotLight, geometryPosition, directLight );',
            'getSpotLightInfo( spotLight, geometryPosition, directLight ); if ( spotLight.distance > 14.99 && spotLight.distance < 15.01 ) directLight.color = vec3( 0.0 );',
          ) + lights.slice(end);
          shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', filtered);
        };
        copy.customProgramCacheKey = () => 'no-player-flashlight';
        return copy;
      };
      part.material = Array.isArray(part.material) ? part.material.map(clone) : clone(part.material);
    });
  }

  get hasAuthoredExit(): boolean {
    return this.swingDoors.some(({ exit }) => exit);
  }

  updateSwingDoors(position: THREE.Vector3, dt: number, exitOpen: boolean, onSteelDoorOpen?: (position: THREE.Vector3) => void, basementDoorUnlocked = true): void {
    for (const door of this.slidingDoors) {
      const { carrier, pivot, slideObject, settings } = door;
      const [x, y, z] = settings.approach;
      const near =
        basementDoorUnlocked && Math.abs(position.y - y) < 2.8 &&
        Math.hypot(position.x - x, position.z - z) < settings.range;
      if (near && !door.opening && dt > 0) onSteelDoorOpen?.(new THREE.Vector3(x, y, z));
      door.opening = near;
      const duration = settings.slideDuration + settings.turnDuration;
      door.time = THREE.MathUtils.clamp(door.time + (near ? dt : -dt), 0, duration);
      const slide = THREE.MathUtils.smoothstep(door.time, 0, settings.slideDuration);
      const turn = THREE.MathUtils.smoothstep(
        door.time,
        settings.slideDuration,
        duration,
      );
      slideObject.position
        .copy(this.initial.get(slideObject)!.position)
        .addScaledVector(new THREE.Vector3(...settings.translation), slide);
      pivot.quaternion
        .copy(this.initial.get(pivot)!.rotation)
        .multiply(this.doorTurn.setFromAxisAngle(this.doorAxis, settings.angle * turn));
      carrier.updateWorldMatrix(true, true);
    }
    for (const { hinge, angle, pivot, exit } of this.swingDoors) {
      hinge.getWorldPosition(pivot);
      const near =
        Math.abs(pivot.y - position.y) < 2 &&
        (pivot.x - position.x) ** 2 + (pivot.z - position.z) ** 2 < (hinge.name === 'Wooden Door.003 hinge' ? 1.15 : 2.4) ** 2;
      if (hinge.name === 'Wooden Door.003 hinge' && hinge.userData.playerPassable !== near) {
        hinge.userData.playerPassable = near;
        this.invalidateSolids();
      }
      this.doorTarget.copy(this.initial.get(hinge)!.rotation);
      if (exit ? exitOpen : near)
        this.doorTarget.multiply(this.doorTurn.setFromAxisAngle(this.doorAxis, angle));
      if (hinge.quaternion.angleTo(this.doorTarget) < 0.001) continue;
      hinge.quaternion.slerp(this.doorTarget, 1 - Math.exp(-9 * dt));
      hinge.updateWorldMatrix(true, true);
    }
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

  equipModel(
    kind: 'radio' | 'flashlight' | 'wd09',
    object: THREE.Object3D,
    size: number,
    pose: (model: THREE.Object3D) => void = () => {},
  ): boolean {
    const model = this.scene.equipment?.get(kind);
    if (!model) return false;
    pose(model);
    const bounds = new THREE.Box3().setFromObject(model);
    const extents = bounds.getSize(new THREE.Vector3());
    const longest = Math.max(extents.x, extents.y, extents.z);
    if (!(longest > 0)) return false;
    const mount = new THREE.Group();
    mount.scale.setScalar(size / longest);
    mount.position
      .copy(bounds.getCenter(new THREE.Vector3()))
      .multiplyScalar(-size / longest);
    mount.add(model);
    object.add(mount);
    return true;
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
      if (this.belongsTo(owner, this.item('seat').object)) return false;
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
        if (!current.visible || current.userData.playerPassable) return false;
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
    for (const door of this.slidingDoors) { door.time = 0; door.opening = false; }
    for (const door of this.swingDoors) delete door.hinge.userData.playerPassable;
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
