import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';

interface Person {
  object: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  home: THREE.Vector3;
  pathEnd: THREE.Vector3;
  patrol: boolean;
  returning: boolean;
  role: string;
  turning: boolean;
}

export class SchoolPopulation {
  private people: Person[];
  private body: Person;
  private seatedTime = 0;
  private standing = false;
  visible = true;

  constructor(private world: SchoolWorld) {
    const bodyObject = world.ref('SeatedBody');
    const all = world.scene.characters.map((character) => {
      const mixer = new THREE.AnimationMixer(character.object);
      const actions = new Map(
        character.clips.map((clip) => [clip.name, mixer.clipAction(clip)]),
      );
      character.object.traverse((object) => {
        if (object instanceof THREE.SkinnedMesh) object.frustumCulled = false;
      });
      return {
        object: character.object,
        mixer,
        actions,
        home: character.object.position.clone(),
        pathEnd: new THREE.Vector3().fromArray(
          character.node.actor?.pathEnd ?? [0, 0, 0],
        ),
        patrol: Boolean(character.node.actor?.patrol),
        returning: false,
        role: character.node.actor?.role ?? 'Seated',
        turning: false,
      };
    });
    this.body = all.find((person) => person.object === bodyObject)!;
    this.people = all.filter((person) => person !== this.body);
    this.body.object.traverse((object) => {
      if (object.name.toLowerCase() === 'head') object.scale.setScalar(0.0001);
    });
    this.reset();
  }

  private animate(person: Person, name: string): void {
    for (const action of person.actions.values()) action.stop();
    const action = person.actions.get(name);
    if (!action) return;
    action.reset();
    action.setLoop(
      name === 'SitEnter' || name === 'Stand' ? THREE.LoopOnce : THREE.LoopRepeat,
      Infinity,
    );
    action.clampWhenFinished = true;
    action.play();
  }

  setDay(day: boolean): void {
    this.visible = day;
    for (const person of this.people) person.object.visible = day;
  }

  setSeated(seated: boolean, xr: boolean): void {
    this.standing = false;
    this.body.object.visible = seated && !xr;
    this.seatedTime = 0;
    this.animate(this.body, seated ? 'SitEnter' : 'Stand');
  }

  beginStand(): void {
    this.standing = true;
    this.body.object.visible = true;
    this.animate(this.body, 'Stand');
  }

  update(dt: number): void {
    for (const person of this.people) {
      if (!person.object.visible) continue;
      person.mixer.update(dt);
      if (!person.patrol) continue;
      const target = person.returning ? person.home : person.pathEnd;
      const delta = target.clone().sub(person.object.position);
      delta.y = 0;
      if (delta.length() < 0.05) {
        person.returning = !person.returning;
        continue;
      }
      const targetRotation = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, Math.atan2(-delta.x, -delta.z), 0),
      );
      person.object.quaternion.rotateTowards(targetRotation, dt * Math.PI);
      const turning =
        person.object.quaternion.angleTo(targetRotation) > THREE.MathUtils.degToRad(10);
      if (turning !== person.turning) {
        person.turning = turning;
        this.animate(person, turning ? 'Idle' : 'Walk');
      }
      if (!turning) person.object.position.addScaledVector(delta.normalize(), dt * 0.9);
    }
    if (this.body.object.visible) {
      this.seatedTime += dt;
      if (!this.standing && this.seatedTime - dt < 1.05 && this.seatedTime >= 1.05)
        this.animate(this.body, 'Seated');
      this.body.mixer.update(dt);
    }
  }

  reset(): void {
    this.setDay(true);
    this.body.object.visible = false;
    for (const person of this.people) {
      person.object.position.copy(person.home);
      person.returning = false;
      this.animate(
        person,
        person.patrol ? 'Walk' : person.role === 'Seated' ? 'Seated' : 'Talk',
      );
      person.mixer.update(0.1);
    }
  }
}
