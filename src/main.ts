import './style.css';
import * as THREE from 'three';
import { loadScene } from './world/SceneLoader';
import { SchoolWorld } from './world/SchoolWorld';
import { SchoolGame } from './game/SchoolGame';
import { DevNotes } from './ui/DevNotes';
import { LayoutEditor } from './ui/LayoutEditor';
import { Atmosphere, qualityTiers } from './effects/Atmosphere';
import { AdaptiveQuality } from './effects/AdaptiveQuality';
import { atmosphere as look } from './effects/AtmosphereConfig';

async function start(): Promise<void> {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    stencil: false,
    powerPreference: 'high-performance',
  });
  const basePixelRatio = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(basePixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Ten sam filmowy odcień w obu ścieżkach: z postprocessingiem (patrz Atmosphere) i bez.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;
  renderer.xr.enabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const loaded = await loadScene((message) => {
    document.getElementById('loading')!.textContent = message;
  });
  scene.add(loaded.root);
  const world = new SchoolWorld(loaded);
  const game = new SchoolGame(world, scene, renderer, canvas);
  const atmosphere = new Atmosphere(renderer, scene, game.player.camera);
  document.getElementById('loading')!.textContent = 'Kompilowanie oświetlenia…';
  await game.lights.warmup(renderer, game.player.camera);
  document.getElementById('loading')!.textContent = 'Szkoła gotowa.';
  // Przy spadku FPS zmniejszamy koszt efektów bez rozmywania sceny.
  renderer.info.autoReset = false;
  // Słabe karty zintegrowane zaczynają bez MSAA i mgły przy ziemi.
  const gpu = (() => {
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  })();
  const weakGpu = /Intel.*(UHD|HD Graphics|Iris(?! Xe))|SwiftShader|llvmpipe/i.test(gpu);
  const quality = new AdaptiveQuality(
    qualityTiers.length - 1,
    (level) => {
      atmosphere.setQuality(level);
      game.lights.environment.weather.setMistEnabled(qualityTiers[level].mist);
    },
    21,
    17.6,
    weakGpu ? 3 : 0,
  );
  if (weakGpu) {
    atmosphere.setQuality(3);
    game.lights.environment.weather.setMistEnabled(qualityTiers[3].mist);
  }
  const meter = document.createElement('pre');
  meter.style.cssText =
    'position:fixed;right:8px;top:8px;margin:0;padding:6px 8px;font:12px/1.35 monospace;color:#9f9;background:#000a;z-index:9;pointer-events:none;display:none';
  document.body.appendChild(meter);
  addEventListener('keydown', (event) => {
    if (event.code !== 'F3') return;
    event.preventDefault();
    meter.style.display = meter.style.display === 'none' ? 'block' : 'none';
  });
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
  let lastFrame = previous;
  let frames = 0;
  renderer.setAnimationLoop(() => {
    renderer.info.reset();
    const now = performance.now();
    const dt = Math.min((now - previous) / 1000, 0.05);
    previous = now;
    game.update(dt);
    editor?.update(dt);
    if (!editor?.active) game.renderMonitoring();
    const openingMenu = !game.running && game.elapsed === 0;
    if (editor?.active) game.culler.disable();
    else game.culler.enable();
    atmosphere.update(
      dt,
      game.player.camera,
      game.lights.flashlightOn && game.run.flashlightTaken,
      game.run.phase !== 'morning',
      game.run.powered,
      game.lights.flash,
    );
    if (atmosphere.enabled && !game.vr.active && !editor?.active && !openingMenu)
      atmosphere.render(dt);
    else
      renderer.render(
        scene,
        editor?.active ? editor.camera : openingMenu ? menuCamera : game.player.camera,
      );
    frames++;
    if (game.running && !game.vr.active) quality.sample(now - lastFrame, now);
    else quality.reset();
    lastFrame = now;
    if (meter.style.display !== 'none' && frames % 15 === 0)
      meter.textContent = `${quality.fps.toFixed(0)} FPS  ${quality.frameMs.toFixed(1)} ms
jakość ${quality.level} (${(qualityTiers[quality.level].scale * 100).toFixed(0)}%, MSAA ${qualityTiers[quality.level].msaa})
draw ${renderer.info.render.calls}  tri ${(renderer.info.render.triangles / 1000).toFixed(0)}k
ukryte ${game.culler.hiddenCount}/${game.culler.count}`;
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
