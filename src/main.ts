import './style.css';
import * as THREE from 'three';
import { loadScene } from './world/SceneLoader';
import { SchoolWorld } from './world/SchoolWorld';
import { SchoolGame } from './game/SchoolGame';
import { DevNotes } from './ui/DevNotes';
import { LayoutEditor } from './ui/LayoutEditor';
import { Atmosphere } from './effects/Atmosphere';

async function start(): Promise<void> {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const loaded = await loadScene((message) => {
    document.getElementById('loading')!.textContent = message;
  });
  scene.add(loaded.root);
  const world = new SchoolWorld(loaded);
  const game = new SchoolGame(world, scene, renderer, canvas);
  const atmosphere = new Atmosphere(renderer, scene, game.player.camera);
  const effectsToggle = document.getElementById('postprocessing') as HTMLButtonElement;
  const updateEffectsLabel = () => {
    effectsToggle.textContent = `Postprocessing: ${atmosphere.enabled ? 'ON' : 'OFF'}`;
    effectsToggle.setAttribute('aria-pressed', String(atmosphere.enabled));
  };
  effectsToggle.addEventListener('click', () => {
    atmosphere.setEnabled(!atmosphere.enabled);
    updateEffectsLabel();
  });
  updateEffectsLabel();
  const menuCamera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.05, 80);
  menuCamera.position.set(48, 10, 20);
  menuCamera.lookAt(15, 5, 0);
  const updateMenuCamera = () => {
    const offset = innerWidth > 640 ? -innerWidth * 0.2 : 0;
    menuCamera.setViewOffset(innerWidth, innerHeight, offset, 0, innerWidth, innerHeight);
  };
  updateMenuCamera();
  if (import.meta.env.DEV) new DevNotes(game, scene);
  const editor = import.meta.env.DEV ? new LayoutEditor(game, scene, canvas) : null;
  let previous = performance.now();
  let frames = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    game.update(dt);
    editor?.update(dt);
    if (!editor?.active) game.renderMonitoring();
    const openingMenu = !game.running && game.elapsed === 0;
    atmosphere.update(dt, game.player.camera, game.lights.flashlightOn && game.run.flashlightTaken,
      game.run.phase !== 'morning', game.run.powered);
    if (atmosphere.enabled && !game.vr.active && !editor?.active && !openingMenu)
      atmosphere.render(dt);
    else renderer.render(scene, editor?.active ? editor.camera : openingMenu ? menuCamera : game.player.camera);
    frames++;
  });
  window.addEventListener('resize', () => {
    game.player.camera.aspect = innerWidth / innerHeight;
    game.player.camera.updateProjectionMatrix();
    updateMenuCamera();
    renderer.setSize(innerWidth, innerHeight);
    atmosphere.resize(innerWidth, innerHeight);
  });
  // Tylko odczyt: test nie może ustawić fazy gry ani zaliczyć zagadki za gracza.
  Object.defineProperty(window, 'campusDiagnostics', {
    get: () => ({
      frames,
      phase: game.run.phase,
      fuelHoseConnected: game.run.fuelHoseConnected,
      wires: game.run.wireCount,
      feeds: game.run.feedCount,
      pulls: game.run.readyPulls,
      phoneRead: game.run.phoneRead,
      phoneVisible: world.item('phone').object.visible,
      phoneChannel: game.phone.liveChannel,
      radioCue: game.radio.cue,
      radioSpeaking: game.audio.radioSpeaking,
      cameraChannel: game.monitoring.channel,
      cameraFrames: game.monitoring.frames,
      audioLoops: game.audio.activeLoops,
      audioState: game.audio.state,
      generatorVolume: game.audio.generatorVolume,
      inGeneratorRoom: world.zoneContains(
        'GeneratorRoom',
        game.player.camera.getWorldPosition(new THREE.Vector3()),
      ),
      building: world.scene.data.report.building,
      generatorSize: new THREE.Box3()
        .setFromObject(world.ref('GeneratorBody'))
        .getSize(new THREE.Vector3())
        .toArray(),
      flashlight: game.run.flashlightTaken,
      hackStreak: game.run.hackStreak,
      hackCenter: game.run.hackCenter,
      markerAngle: game.terminal.markerAngle,
      powered: game.run.powered,
      doorOpen: game.run.doorOpen,
      seated: game.player.seated,
      elapsed: game.elapsed,
      originalTorchVisible: world.ref('Torch').visible,
      running: game.running,
      xr: game.vr.active,
      player: game.player.root.position.toArray(),
      camera: game.player.camera.getWorldPosition(new THREE.Vector3()).toArray(),
      rotation: new THREE.Euler()
        .setFromQuaternion(game.player.camera.quaternion, 'YXZ')
        .toArray(),
      held: game.grabs.held.map((item) => item?.id ?? null),
      people: game.population.visible,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      items: world.items.map((item) => ({
        id: item.id,
        kind: item.kind,
        index: item.index,
        socket: item.socket,
        position: item.position.toArray(),
        connected: item.connected,
        visible: item.visible,
        capOpen: item.capOpen,
      })),
      referencePoints: [
        'SeatAnchor',
        'StandAnchor',
        'FuelInlet',
        'TerminalButton',
        'ExitHinge',
      ].map((name) => ({
        name,
        position: world.ref(name).getWorldPosition(new THREE.Vector3()).toArray(),
      })),
    }),
  });
}

start().catch((error) => {
  console.error(error);
  const loading = document.getElementById('loading')!;
  loading.dataset.error = '';
  loading.textContent = `Nie udało się uruchomić gry: ${error instanceof Error ? error.message : String(error)}`;
});
