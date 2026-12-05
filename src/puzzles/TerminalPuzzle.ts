import * as THREE from 'three';
import type { SchoolWorld } from '../world/SchoolWorld';
import type { SchoolRun } from '../game/SchoolRun';
import type { SchoolAudio } from '../effects/SchoolAudio';

/** Fit a 4:3 UI within the display, accounting for the terminal's nonuniform scale. */
export function terminalScreenLayout(terminal: THREE.Object3D, display: THREE.Object3D) {
  const scale = terminal.getWorldScale(new THREE.Vector3());
  const width = Math.abs(display.scale.x) * .97;
  const height = width * Math.abs(scale.x / scale.y) * 768 / 1024;
  return { width, height, x: display.position.x, y: display.position.y, z: display.position.z + Math.abs(display.scale.z) / 2 + .002 };
}

export class TerminalPuzzle {
  markerAngle = 0;
  private sector: THREE.Line;
  private submitAfter = 0;
  private windowHit = false;
  private errorUntil = 0;
  private time = 0;
  private screenCanvas: HTMLCanvasElement | null = null;
  private screenTexture: THREE.CanvasTexture | null = null;
  private nextScreenDraw = 0;

  constructor(
    private world: SchoolWorld,
    private getRun: () => SchoolRun,
    private audio: SchoolAudio,
    private notify: (text: string) => void,
  ) {
    this.sector = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 24 }, () => new THREE.Vector3()),
      ),
      new THREE.LineBasicMaterial({ color: '#80d89a' }),
    );
    world.ref('Sector').add(this.sector);
    if (typeof document !== 'undefined') {
      this.screenCanvas = document.createElement('canvas');
      this.screenCanvas.width = 1024;
      this.screenCanvas.height = 768;
      this.screenTexture = new THREE.CanvasTexture(this.screenCanvas);
      this.screenTexture.colorSpace = THREE.SRGBColorSpace;
      const terminal = world.item('terminal').object;
      const displayNode = world.scene.data.nodes.find(node => node.name === 'Laptop display');
      const display = displayNode ? world.get(displayNode.id) : terminal;
      const layout = terminalScreenLayout(terminal, display);
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(layout.width, layout.height),
        new THREE.MeshBasicMaterial({ map: this.screenTexture }),
      );
      screen.name = 'Windows XP terminal screen';
      screen.position.set(layout.x, layout.y, layout.z);
      terminal.add(screen);
      world.ref('Marker').visible = false;
      world.ref('Sector').visible = false;
      world.ref('ScreenText').visible = false;
      const oldRing = world.scene.data.nodes.find(node => node.name === 'Terminal timing ring');
      if (oldRing) world.get(oldRing.id).visible = false;
      this.drawScreen();
    }
  }

  submit(elapsed: number): void {
    const run = this.getRun();
    if (run.phase !== 'terminal') {
      this.notify('Terminal nie ma zasilania. Uruchom agregat.');
      return;
    }
    if (elapsed < this.submitAfter) return;
    this.submitAfter = elapsed + 0.22;
    const success = run.hack(this.markerAngle);
    if (!success) this.errorUntil = elapsed + 0.45;
    void this.audio.play(
      success ? 'connect' : 'reject',
      this.world.ref('TerminalButton').getWorldPosition(new THREE.Vector3()),
      0.55,
    );
    this.notify(
      success
        ? this.getRun().phase === 'escape'
          ? 'SYSTEM RESTRYKCJI ZDJĘTY. Otwórz drzwi główne.'
          : `Trafienie ${run.hackStreak}/3. Kolejny sektor.`
        : 'ODMOWA DOSTĘPU. Sekwencja od nowa: 0/3.',
    );
    if (run.hackStreak === 2 && !this.windowHit) {
      this.windowHit = true;
      this.world.ref('Handprint').visible = true;
      void this.audio.play(
        'glass',
        this.world.ref('Handprint').getWorldPosition(new THREE.Vector3()),
        0.9,
      );
    }
  }

  update(dt: number): void {
    this.time += dt;
    if (this.screenCanvas) {
      this.world.ref('Marker').visible = false;
      this.world.ref('Sector').visible = false;
      this.world.ref('ScreenText').visible = false;
      const ring = this.world.scene.data.nodes.find(node => node.name === 'Terminal timing ring');
      if (ring) this.world.get(ring.id).visible = false;
    }
    const run = this.getRun();
    this.markerAngle = (this.markerAngle + 180 * dt) % 360;
    const angle = THREE.MathUtils.degToRad(this.markerAngle);
    this.world
      .ref('Marker')
      .position.set(Math.cos(angle) * 0.23, Math.sin(angle) * 0.23, 0.105);
    const positions = this.sector.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const a = THREE.MathUtils.degToRad(
        run.hackCenter - 22.5 + (45 * i) / (positions.count - 1),
      );
      positions.setXYZ(i, Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.09);
    }
    positions.needsUpdate = true;
    this.sector.geometry.computeBoundingSphere();
    if (this.time >= this.nextScreenDraw) {
      this.drawScreen();
      this.nextScreenDraw = this.time + 1 / 20;
    }
    const text =
      run.phase === 'escape' || run.phase === 'complete'
        ? 'WYJŚCIE ODBLOKOWANE'
        : run.phase === 'terminal'
          ? `TRAF ZIELONY SEKTOR\n${run.hackStreak}/3`
          : 'BRAK ZASILANIA';
    this.world.scene.labels
      .get(String(this.world.ref('ScreenText').userData.sourceId))
      ?.update(text, this.time < this.errorUntil ? '#ee7777' : '#80d89a');
  }

  private drawScreen(): void {
    const ctx = this.screenCanvas?.getContext('2d');
    if (!ctx || !this.screenTexture) return;
    const run = this.getRun();
    ctx.fillStyle = '#2468bc'; ctx.fillRect(0, 0, 1024, 768);
    const bg = ctx.createLinearGradient(0, 0, 0, 768);
    bg.addColorStop(0, '#377ee0'); bg.addColorStop(.68, '#79b6e4'); bg.addColorStop(.69, '#69a337'); bg.addColorStop(1, '#37821d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 768);
    ctx.fillStyle = '#063fc7'; ctx.fillRect(36, 48, 952, 666);
    const title = ctx.createLinearGradient(0, 48, 0, 112);
    title.addColorStop(0, '#3895f6'); title.addColorStop(.4, '#0656dc'); title.addColorStop(1, '#0035ac');
    ctx.fillStyle = title; ctx.fillRect(41, 52, 942, 59);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 29px Tahoma, sans-serif'; ctx.fillText('System zabezpieczeń', 62, 92);
    for (let i=0;i<3;i++) {
      ctx.fillStyle = i === 2 ? '#db5031' : '#3278db'; ctx.fillRect(842+i*43, 61, 36, 36);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.strokeRect(842+i*43, 61, 36, 36);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 27px Tahoma, sans-serif'; ctx.fillText(['−','□','×'][i], 849+i*43, 88);
    }
    ctx.fillStyle = '#ece9d8'; ctx.fillRect(42, 111, 940, 598);
    ctx.fillStyle = '#273047'; ctx.font = '23px Tahoma, sans-serif'; ctx.fillText('Plik      Edycja      Widok      Pomoc', 64, 148);
    ctx.fillStyle = '#f9f9f4'; ctx.fillRect(63, 168, 898, 508);
    ctx.strokeStyle = '#9b9b91'; ctx.lineWidth = 2; ctx.strokeRect(63, 168, 898, 508);
    ctx.fillStyle = '#174cac'; ctx.font = 'bold 30px Tahoma, sans-serif';
    const active = run.phase === 'terminal';
    const done = run.phase === 'escape' || run.phase === 'complete';
    ctx.fillText(done ? 'Wyjście odblokowane' : active ? 'Odblokowywanie drzwi' : 'Brak zasilania', 100, 224);
    ctx.fillStyle = '#333'; ctx.font = '24px Tahoma, sans-serif';
    ctx.fillText(active ? 'Traf wskaźnikiem w zielony sektor trzy razy.' : done ? 'Możesz otworzyć drzwi główne.' : 'Uruchom agregat, aby odblokować terminal.', 100, 264);
    const x=512, y=445, radius=145;
    ctx.lineWidth=28; ctx.strokeStyle='#c7c8c0'; ctx.beginPath(); ctx.arc(x,y,radius,0,Math.PI*2); ctx.stroke();
    const center = -THREE.MathUtils.degToRad(run.hackCenter);
    ctx.strokeStyle = active ? '#45b956' : '#8b9b8d'; ctx.beginPath(); ctx.arc(x,y,radius,center-Math.PI/8,center+Math.PI/8); ctx.stroke();
    const marker = -THREE.MathUtils.degToRad(this.markerAngle);
    ctx.strokeStyle = this.time < this.errorUntil ? '#db3f35' : '#184ed3'; ctx.lineWidth=8; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+Math.cos(marker)*radius,y+Math.sin(marker)*radius); ctx.stroke();
    ctx.fillStyle='#283856'; ctx.font='bold 27px Tahoma, sans-serif'; ctx.textAlign='center'; ctx.fillText(`Trafienia: ${run.hackStreak}/3`,x,650); ctx.textAlign='start';
    this.screenTexture.needsUpdate = true;
  }

  reset(): void {
    this.markerAngle = 0;
    this.submitAfter = 0;
    this.windowHit = false;
    this.errorUntil = 0;
    this.time = 0;
    this.nextScreenDraw = 0;
    this.drawScreen();
  }
}
