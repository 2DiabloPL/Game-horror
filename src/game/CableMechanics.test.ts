import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { schoolFixture } from './SchoolFixture';
import { SchoolRun } from './SchoolRun';
import { GeneratorPuzzle } from '../puzzles/GeneratorPuzzle';
import { GrabSystem } from '../interactions/GrabSystem';
import { InteractionSystem } from '../interactions/InteractionSystem';
import { PlayerActions } from '../interactions/PlayerActions';
import type { SchoolAudio } from '../effects/SchoolAudio';
import type { SchoolGame } from './SchoolGame';
const world = schoolFixture(),
  grabs = new GrabSystem(world),
  interaction = new InteractionSystem(world);
let run: SchoolRun;
const puzzle = new GeneratorPuzzle(
  world,
  grabs,
  () => run,
  { play: async () => {}, stop: () => {} } as unknown as SchoolAudio,
  () => {},
);
beforeEach(() => {
  grabs.restoreParents();
  world.reset();
  run = new SchoolRun();
  run.readPhone();
  run.sit();
  run.wake();
  run.takeFlashlight();
  run.discoverExit();
  puzzle.reset();
});
test('the tank stays fixed and the exported hose uses the exact Fuel Output and Fuel Input parts', () => {
  assert.equal(
    world.items.some((i) => i.kind === 'fuelCan' || i.kind === 'cap'),
    false,
  );
  assert.equal(world.ref('FuelOutput').name, 'School Assets / Fuel Output');
  assert.equal(world.ref('FuelInput').name, 'School Assets / Fuel Input');
  assert.ok(world.belongsTo(world.ref('FuelOutput'), world.item('fuelSource').object));
  assert.ok(
    world.belongsTo(world.ref('FuelInput'), world.item('fuelInlet', 0, true).object),
  );
  assert.ok(
    world
      .item('fuelHose')
      .anchor.distanceTo(world.ref('FuelOutput').getWorldPosition(new T.Vector3())) < 0.2,
  );
  const station = world.item('fuelSource'),
    home = station.position;
  assert.equal(grabs.take(station, 2), false);
  assert.ok(station.position.distanceTo(home) < 0.001);
  assert.ok(grabs.take(world.item('fuelHose'), 2));
  const actions = new PlayerActions({
    running: true,
    drive: { active: false },
    world,
    run,
    grabs,
    player: { camera: new T.PerspectiveCamera() },
    vr: { active: false },
    interaction: { aim: () => station },
  } as unknown as SchoolGame);
  grabs.release(2);
  actions.interact(2);
  assert.equal(grabs.held[2]?.kind, 'fuelHose');
  assert.ok(station.position.distanceTo(home) < 0.001);
});
test('fuel hose length is limited and only the generator fuel input accepts it', () => {
  const hose = world.item('fuelHose'),
    socket = world.item('fuelInlet', 0, true);
  assert.ok(socket.socket);
  assert.ok(grabs.take(hose, 2));
  grabs.follow(2, new T.Vector3(100, 10, 100), new T.Quaternion());
  assert.ok(Math.abs(hose.position.distanceTo(hose.anchor) - 9) < 0.001);
  assert.equal(puzzle.connect(hose, world.item('wire', 0, true)), false);
  assert.equal(run.fuelHoseConnected, false);
  hose.object.position.copy(socket.position).add(new T.Vector3(0.08, 0, 0));
  assert.ok(puzzle.connect(hose, socket));
  assert.ok(run.fuelHoseConnected);
  assert.equal(grabs.held[2], null);
  assert.ok(hose.position.distanceTo(socket.position) < 0.001);
  assert.equal(puzzle.connect(hose, socket), false);
  puzzle.update(0, 0.016);
  const mesh = world.scene.root.getObjectByName('Fuel hose') as T.Mesh<T.TubeGeometry>;
  const curve = mesh.geometry.parameters.path;
  assert.ok(curve.getPoint(0).distanceTo(hose.anchor) < 0.001);
  assert.ok(curve.getPoint(1).distanceTo(socket.position) < 0.001);
});
test('small plugs reject a wrong color and snap to their matching sockets', () => {
  const plug = world.item('wire', 0),
    wrong = world.item('wire', 1, true),
    right = world.item('wire', 0, true);
  grabs.take(plug, 2);
  plug.object.position.copy(wrong.position).add(new T.Vector3(-0.12, 0, 0));
  assert.equal(puzzle.nearestSocket(plug), wrong);
  assert.equal(puzzle.connect(plug, wrong), false);
  assert.equal(run.wireCount, 0);
  assert.equal(grabs.held[2], plug);
  plug.object.position.copy(right.position).add(new T.Vector3(-0.12, 0, 0));
  assert.equal(puzzle.nearestSocket(plug), right);
  assert.ok(puzzle.connect(plug, right));
  assert.equal(run.wireCount, 1);
  assert.equal(grabs.held[2], null);
  assert.ok(plug.connected);
});
test('desktop aim tolerates a small socket miss and cannot select a socket through a wall', () => {
  const plug = world.item('wire', 0),
    socket = world.item('wire', 0, true),
    at = socket.position;
  grabs.take(plug, 2);
  const camera = new T.PerspectiveCamera();
  camera.position.set(at.x - 1.6, at.y, at.z + 0.145);
  camera.lookAt(at.x, at.y, at.z + 0.145);
  camera.updateMatrixWorld();
  assert.equal(interaction.aim(camera, plug), socket);
  const owner = new T.Group(),
    wall = new T.Mesh(new T.BoxGeometry(0.12, 2, 2));
  owner.position.set(at.x - 0.8, at.y, at.z);
  wall.userData.colliderOwner = owner;
  owner.add(wall);
  world.scene.root.add(owner);
  world.solids.push(wall);
  world.beginFrame();
  assert.equal(interaction.aim(camera, plug), null);
  world.solids.splice(world.solids.indexOf(wall), 1);
  world.scene.root.remove(owner);
  world.beginFrame();
});
test('releasing a nearby cable docks it and restart restores the plugs', () => {
  const plug = world.item('wire', 2),
    socket = world.item('wire', 2, true);
  grabs.take(plug, 2);
  plug.object.position.copy(socket.position).add(new T.Vector3(-0.15, 0, 0));
  const actions = new PlayerActions({
    grabs,
    generator: puzzle,
    run,
  } as unknown as SchoolGame);
  actions.drop(2);
  assert.ok(plug.connected);
  assert.equal(run.wireCount, 1);
  grabs.restoreParents();
  world.reset();
  puzzle.reset();
  run = new SchoolRun();
  assert.ok(!plug.connected);
  assert.ok(plug.position.distanceTo(plug.homePosition) < 0.001);
  assert.equal(run.fuelHoseConnected, false);
});
test('the supply lead is fixed at the generator and connected at B', () => {
  puzzle.update(0, 0.016);
  const mesh = world.scene.root.getObjectByName(
    'Supply cable A-B',
  ) as T.Mesh<T.TubeGeometry>;
  assert.ok(
    mesh.geometry.parameters.path.getPoint(0).distanceTo(world.item('feed', 0, true).position) <
      0.001,
  );
  assert.ok(
    mesh.geometry.parameters.path.getPoint(1).distanceTo(world.item('feed', 1).position) <
      0.001,
  );
});
