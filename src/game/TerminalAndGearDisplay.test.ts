import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { schoolFixture } from './SchoolFixture';
import { SchoolRun } from './SchoolRun';
import { WdPuzzle } from '../puzzles/WdPuzzle';
import { DoorHighlight } from '../effects/DoorHighlight';
import { terminalScreenLayout } from '../puzzles/TerminalPuzzle';

test('terminal UI is centered inside its display and maintains 4:3 in world space', () => {
  const world = schoolFixture();
  const terminal = world.item('terminal').object;
  const displayNode = world.scene.data.nodes.find(node => node.name === 'Laptop display')!;
  const display = world.get(displayNode.id);
  const screen = terminalScreenLayout(terminal, display);
  const scale = terminal.getWorldScale(new THREE.Vector3());
  assert.ok(Math.abs((screen.width * Math.abs(scale.x)) / (screen.height * Math.abs(scale.y)) - 4/3) < .001);
  assert.ok(screen.width <= Math.abs(display.scale.x));
  assert.ok(screen.height <= Math.abs(display.scale.y));
  assert.equal(screen.x, display.position.x);
  assert.equal(screen.y, display.position.y);
  assert.ok(screen.z > display.position.z + Math.abs(display.scale.z)/2);
});

test('each sprayed gear loses its outline and door outline never includes gears', () => {
  const world = schoolFixture(), scene = new THREE.Scene();
  const material = new THREE.MeshBasicMaterial();
  const mainDoor = world.get('school:School Assets / Big Door Main');
  mainDoor.add(new THREE.Mesh(new THREE.BoxGeometry(1,2,.1), material));
  const gears = Array.from({length:6}, (_, i) => world.get(`school:School Assets / Gear ${i+1}`));
  for (const gear of gears) gear.add(new THREE.Mesh(new THREE.BoxGeometry(.2,.2,.2), material));
  let run = new SchoolRun(); run.phase = 'generator';
  const puzzle = new WdPuzzle(world, () => run, () => {});
  const doors = new DoorHighlight(world, scene);
  doors.update(run, new THREE.Vector3(-15,0,-38), true, true);
  const basementEntries = (doors as any).outlines.get('basement') as {source: THREE.Mesh}[];
  assert.ok(basementEntries.length > 0);
  for (const {source} of basementEntries)
    assert.ok(!gears.some(gear => world.belongsTo(source, gear)));
  puzzle.update();
  for (let i=0;i<6;i++) {
    const outlines: THREE.LineSegments[] = [];
    gears[i].traverse(part => { if (part.name === 'WD-09 gear highlight') outlines.push(part as THREE.LineSegments); });
    assert.ok(outlines.length > 0 && outlines.every(outline => outline.visible));
    const center = gears[i].getWorldPosition(new THREE.Vector3());
    const camera = new THREE.PerspectiveCamera();
    camera.position.copy(center).add(new THREE.Vector3(1,0,0));
    camera.lookAt(center); camera.updateMatrixWorld(true);
    assert.equal(puzzle.spray(camera), true);
    assert.ok(outlines.every(outline => !outline.visible));
  }
  run = new SchoolRun(); run.phase = 'generator';
  puzzle.reset();
  assert.ok((puzzle as any).outlines.every((outline: THREE.LineSegments) => outline.visible));
});
