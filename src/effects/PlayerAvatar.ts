import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { PlayerRig } from '../player/PlayerRig';
import type { SchoolWorld } from '../world/SchoolWorld';

// Warstwy 1 i 2 są używane przez kamery oczu WebXR.
export const surveillanceLayer = 3;

export class PlayerAvatar {
  private readonly model: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions: Map<string, THREE.AnimationAction>;
  private readonly forward = new THREE.Vector3();
  private action?: THREE.AnimationAction;

  constructor(
    world: SchoolWorld,
    scene: THREE.Scene,
    private player: PlayerRig,
  ) {
    const body = world.ref('SeatedBody');
    const source = world.scene.characters.find((character) => character.object === body)!;
    this.model = clone(source.object);
    this.model.name = 'Gracz';
    this.model.visible = true;
    this.model.position.copy(player.root.position);
    this.model.traverse((object) => {
      object.layers.set(surveillanceLayer);
      if (!(object instanceof THREE.SkinnedMesh)) return;
      object.frustumCulled = false;
      if (
        object.material instanceof THREE.MeshStandardMaterial &&
        object.material.name === 'Uniform shirt'
      ) {
        const shirt = object.material.clone();
        shirt.color.set('#b85e36');
        object.material = shirt;
      }
    });
    scene.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = new Map(
      source.clips.map((clip) => [clip.name, this.mixer.clipAction(clip)]),
    );
  }

  update(dt: number, head: THREE.Vector3, view: THREE.Matrix4): void {
    this.model.visible = !this.player.seated;
    const feet = this.model.position;
    const speed = dt > 0 ? Math.hypot(head.x - feet.x, head.z - feet.z) / dt : 0;
    feet.set(head.x, this.player.root.position.y, head.z);
    this.forward.set(0, 0, -1).transformDirection(view);
    if (Math.hypot(this.forward.x, this.forward.z) > 0.001)
      this.model.rotation.y = Math.atan2(-this.forward.x, -this.forward.z);

    const clip = this.player.seated ? 'Seated' : speed > 0.15 ? 'Walk' : 'Idle';
    const next = this.actions.get(clip);
    if (next !== this.action) {
      this.action?.stop();
      this.action = next?.reset().play();
    }
    if (clip === 'Walk')
      this.action?.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / 2.4, 0.6, 2.2));
    this.mixer.update(dt);
  }
}
