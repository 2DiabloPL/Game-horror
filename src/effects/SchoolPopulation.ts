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
    // Move classroom chairs away from their desks before assigning occupants.
    for (const chair of world.scene.objects.values()) {
      if (!chair.name.startsWith('School Assets / Student Chair.')) continue;
      const p = chair.getWorldPosition(new THREE.Vector3());
      if (p.x < 10 || p.x > 16 || p.z < -39 || p.z > -32 || p.y < 3 || p.y > 5) continue;
      chair.position.x += 0.3;
      world.rebase(chair);
    }
    const chairs = [...world.scene.objects.values()]
      .filter(object => object.name.startsWith('School Assets / Student Chair.') ||
        object.name.startsWith('School Assets / Chair Body.'))
      .map(object => {
        // Blender origins are offset from the visible seats; use the chair's
        // geometry to place the occupant in the middle instead.
        const bounds = new THREE.Box3().setFromObject(object);
        return bounds.isEmpty() ? object.getWorldPosition(new THREE.Vector3()) : bounds.getCenter(new THREE.Vector3());
      });
    const occupied = new Set<number>();
    const seat = (person: Person): void => {
      let chosen = -1;
      let distance = 6 * 6;
      chairs.forEach((chair, index) => {
        if (occupied.has(index) || Math.abs(chair.y - person.home.y) > 1) return;
        const d = (chair.x - person.home.x) ** 2 + (chair.z - person.home.z) ** 2;
        if (d < distance) { chosen = index; distance = d; }
      });
      if (chosen < 0) return;
      occupied.add(chosen);
      person.home.x = chairs[chosen].x;
      person.home.z = chairs[chosen].z;
      person.object.position.copy(person.home);
      world.rebase(person.object);
    };
    // Reserve the player's chair before assigning the other seated characters.
    const playerChairObject = world.scene.objects.get('school:School Assets / Student Chair.003');
    const playerChairPosition = playerChairObject && new THREE.Box3().setFromObject(playerChairObject).getCenter(new THREE.Vector3());
    const playerChair = playerChairPosition && chairs.find(chair => chair.distanceTo(playerChairPosition) < .01);
    if (playerChair) {
      occupied.add(chairs.indexOf(playerChair));
      for (const field of ['SeatAnchor', 'SeatedBody']) {
        const object = world.ref(field);
        object.position.x = playerChair.x;
        object.position.z = playerChair.z;
        object.rotation.y = Math.PI / 2;
        world.rebase(object);
      }
      this.body.home.copy(world.ref('SeatedBody').position);
      const marker = world.item('seat').object;
      world.scene.root.attach(marker);
      marker.position.set(playerChair.x, playerChair.y + .18, playerChair.z);
      marker.traverse(part => {
        if (part instanceof THREE.Mesh && !part.userData.colliderOwner) part.visible = false;
      });
      world.rebase(marker);
    }
    for (const person of this.people) if (!person.patrol && person.role === 'Seated') seat(person);
    const teacher = this.people.find(person => person.role === 'Teacher');
    if (teacher) {
      teacher.home.set(9.6, teacher.home.y, -34.4);
      teacher.object.rotation.y = -Math.PI / 2;
      teacher.object.position.copy(teacher.home);
      world.rebase(teacher.object);
    }
    for (const person of this.people) {
      if (person.role === 'Seated' && person.object.name.startsWith('Ucze')) {
        person.object.rotation.y = Math.PI / 2;
        world.rebase(person.object);
      }
    }
    const lessonText = [...world.scene.objects.values()].find(object => object.name.startsWith('LEKCJA PIATA'));
    if (lessonText) { lessonText.visible = false; world.rebase(lessonText); }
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
    this.body.object.visible = false;
    this.seatedTime = 0;
    this.animate(this.body, seated ? 'SitEnter' : 'Stand');
  }

  beginStand(): void {
    this.standing = true;
    this.body.object.visible = false;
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
