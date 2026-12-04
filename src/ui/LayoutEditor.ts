import * as THREE from 'three';
import type { SchoolGame } from '../game/SchoolGame';
import type { SceneNode } from '../world/SceneTypes';
import { fetchLayout, validLayout, type LayoutOverrides } from '../world/LayoutOverrides';

type Category = 'prop' | 'game' | 'zone' | 'light' | 'sign' | 'build';
interface Editable {
  node: SceneNode;
  object: THREE.Object3D;
  category: Category;
  box: THREE.Box3;
  frame: THREE.LineSegments;
  label: THREE.Sprite;
}

const FLOORS = [
  ['Piwnica', 0.02],
  ['Parter', 3.34],
  ['Piętro 1', 7.14],
  ['Piętro 2', 10.97],
] as const;
const COLORS: Record<Category, number> = {
  prop: 0x8ab4ff,
  game: 0xffc94a,
  zone: 0x52f08a,
  light: 0xfff39a,
  sign: 0xff8fd0,
  build: 0xffa060,
};
const HIDDEN_REFS = new Set([
  'Player', 'HUD', 'FadeScreen', 'PourStream', 'Sun', 'RainParticles', 'Sparks', 'Liquid',
  'Phone', 'Flashlight', 'Torch', 'Marker', 'Sector', 'Population', 'DaySky', 'FuelNeedle',
]);
const ZONES = new Set(['ExitZone', 'ClassExitZone', 'StairZone', 'EndZone', 'GeneratorRoom']);

/** Edytor układu (F9): widok z góry, przeciąganie obiektów, zapis do layout-overrides.json. */
export class LayoutEditor {
  active = false;
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 40);
  private items: Editable[] = [];
  private overlay = new THREE.Group();
  private ambient = new THREE.AmbientLight(0xffffff, 2.6);
  private savedFog: THREE.Scene["fog"] = null;
  private panel = document.createElement('section');
  private info = document.createElement('div');
  private status = document.createElement('p');
  private picker = document.createElement('select');
  private floorButtons: HTMLButtonElement[] = [];
  private cutInput = document.createElement('input');
  private center = new THREE.Vector2();
  private view = 22;
  private floor = 1;
  private cut = 1.7;
  private selected: Editable | null = null;
  private hovered: Editable | null = null;
  private drag: { offset: THREE.Vector2; before: Snapshot } | null = null;
  private panning: { x: number; y: number } | null = null;
  private grid = true;
  private keys = new Set<string>();
  private layout: LayoutOverrides = {};
  private undo: { id: string; before: Snapshot }[] = [];
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private resume = false;
  private labelCache = new Map<string, THREE.CanvasTexture>();

  constructor(
    private game: SchoolGame,
    private scene: THREE.Scene,
    private canvas: HTMLCanvasElement,
  ) {
    this.camera.up.set(0, 0, -1);
    scene.add(this.overlay);
    this.buildItems();
    this.buildPanel();
    const launcher = this.button('DEV · F9 · Edytor układu', () => this.toggle());
    launcher.className += ' fixed bottom-4 right-60 z-40';
    document.body.append(launcher);
    window.addEventListener('keydown', (e) => this.onKey(e, true), true);
    window.addEventListener('keyup', (e) => this.onKey(e, false), true);
    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', () => this.onUp());
    canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    canvas.addEventListener('contextmenu', (e) => this.active && e.preventDefault());
    void fetchLayout().then((layout) => (this.layout = layout));
  }

  // ---------- zestaw edytowalnych obiektów ----------
  private buildItems(): void {
    const world = this.game.world;
    const data = world.scene.data;
    const ids = new Map<string, Category>();
    const mark = (id: unknown, cat: Category) => {
      if (typeof id === 'string' && world.scene.objects.has(id) && !ids.has(id)) ids.set(id, cat);
    };
    for (const [field, value] of Object.entries(data.director)) {
      if (HIDDEN_REFS.has(field) || field.endsWith('Audio')) continue;
      const category: Category = ZONES.has(field)
        ? 'zone'
        : field.endsWith('Lights')
          ? 'light'
          : field.endsWith('Text')
            ? 'sign'
            : 'game';
      if (typeof value === 'string') mark(value, category);
      else if (Array.isArray(value) && field.endsWith('Lights'))
        for (const id of value) mark(id, 'light');
    }
    for (const item of data.items) mark(item.id, 'game');
    for (const node of data.nodes) {
      if (node.model) mark(node.id, 'prop');
      else if (node.name.startsWith('Annotated') && !/step|landing|railing/i.test(node.name))
        mark(node.id, node.text ? 'sign' : 'build');
      else if (node.text) mark(node.id, 'sign');
    }
    const nodes = new Map(data.nodes.map((n) => [n.id, n]));
    for (const [id, category] of ids) {
      const node = nodes.get(id)!;
      const object = world.get(id);
      const frame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
        new THREE.LineBasicMaterial({ color: COLORS[category], depthTest: false }),
      );
      frame.renderOrder = 990;
      const label = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.labelTexture(node.name), depthTest: false }),
      );
      label.renderOrder = 995;
      this.overlay.add(frame, label);
      this.items.push({ node, object, category, box: new THREE.Box3(), frame, label });
    }
    this.overlay.visible = false;
  }

  private labelTexture(text: string): THREE.CanvasTexture {
    let texture = this.labelCache.get(text);
    if (texture) return texture;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(16,27,25,0.85)';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#e8ecde';
    ctx.font = 'bold 30px Segoe UI, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.replace(/\s+/g, ' ').slice(0, 30), 12, 34);
    texture = new THREE.CanvasTexture(canvas);
    this.labelCache.set(text, texture);
    return texture;
  }

  // ---------- panel ----------
  private button(text: string, action: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.className =
      'rounded border border-muted bg-school px-3 py-2 text-sm text-paper hover:bg-paper hover:text-school m-1';
    b.onclick = action;
    return b;
  }

  private buildPanel(): void {
    this.panel.className =
      'hidden fixed inset-y-4 left-4 z-50 w-80 max-w-full overflow-auto rounded-xl border border-muted bg-school p-4 text-paper shadow-xl font-sans text-sm';
    this.panel.setAttribute('aria-label', 'Edytor układu');
    const title = document.createElement('h2');
    title.className = 'text-xl font-semibold';
    title.textContent = 'DEV · Edytor układu';
    const help = document.createElement('p');
    help.className = 'my-2 text-muted';
    help.innerHTML =
      'F9 — otwórz / zamknij.<br>Lewy przycisk: wybierz i przeciągnij. Prawy / środkowy: przesuwaj widok. Kółko: zoom. WASD: widok. Strzałki: pchnięcie (Shift mniej, Ctrl więcej). Q/E: obrót (Shift dokładnie). H: ukryj/pokaż obiekt. G: siatka. Ctrl+Z: cofnij.';
    const floors = document.createElement('div');
    FLOORS.forEach(([name], i) => {
      const b = this.button(name, () => this.setFloor(i));
      this.floorButtons.push(b);
      floors.append(b);
    });
    const cutLabel = document.createElement('label');
    cutLabel.className = 'block my-2 text-muted';
    cutLabel.textContent = 'Wysokość przekroju nad podłogą';
    this.cutInput.type = 'range';
    this.cutInput.min = '0.4';
    this.cutInput.max = '3.2';
    this.cutInput.step = '0.1';
    this.cutInput.value = String(this.cut);
    this.cutInput.className = 'w-full';
    this.cutInput.oninput = () => (this.cut = Number(this.cutInput.value));
    cutLabel.append(this.cutInput);
    this.picker.className = 'w-full rounded border border-muted bg-school p-2 my-2';
    this.picker.setAttribute('aria-label', 'Lista obiektów');
    const first = document.createElement('option');
    first.textContent = '— wybierz obiekt z listy —';
    first.value = '';
    this.picker.append(first);
    for (const item of [...this.items].sort((a, b) => a.node.name.localeCompare(b.node.name))) {
      const o = document.createElement('option');
      o.value = item.node.id;
      o.textContent = item.node.name;
      this.picker.append(o);
    }
    this.picker.onchange = () => {
      const item = this.items.find((i) => i.node.id === this.picker.value);
      if (item) this.select(item, true);
    };
    this.info.className = 'my-2';
    this.status.className = 'my-2 text-signal';
    this.status.setAttribute('role', 'status');
    const close = this.button('Zamknij · F9', () => this.toggle());
    this.panel.append(title, help, floors, cutLabel, this.picker, this.info, this.status, close);
    document.body.append(this.panel);
    this.renderInfo();
  }

  private renderInfo(): void {
    this.info.replaceChildren();
    const item = this.selected;
    if (!item) {
      this.info.textContent = 'Nic nie wybrano.';
      return;
    }
    const wp = new THREE.Vector3();
    const wq = new THREE.Quaternion();
    item.object.updateWorldMatrix(true, false);
    item.object.matrixWorld.decompose(wp, wq, new THREE.Vector3());
    const yaw = THREE.MathUtils.radToDeg(new THREE.Euler().setFromQuaternion(wq, 'YXZ').y);
    const title = document.createElement('p');
    title.className = 'font-semibold';
    title.textContent = item.node.name;
    this.info.append(title);
    const row = (label: string, value: number, apply: (v: number) => void) => {
      const l = document.createElement('label');
      l.className = 'flex items-center justify-between my-1';
      l.textContent = label;
      const input = document.createElement('input');
      input.type = 'number';
      input.step = '0.05';
      input.value = value.toFixed(2);
      input.className = 'w-28 rounded border border-muted bg-school p-1 text-paper';
      input.onchange = () => {
        if (!Number.isFinite(input.valueAsNumber)) return;
        this.beginEdit(item);
        apply(input.valueAsNumber);
        this.commit(item);
      };
      l.append(input);
      this.info.append(l);
    };
    row('x', wp.x, (v) => this.setWorld(item, new THREE.Vector3(v, wp.y, wp.z), wq));
    row('y (wysokość)', wp.y, (v) => this.setWorld(item, new THREE.Vector3(wp.x, v, wp.z), wq));
    row('z', wp.z, (v) => this.setWorld(item, new THREE.Vector3(wp.x, wp.y, v), wq));
    row('obrót °', yaw, (v) =>
      this.setWorld(
        item,
        wp,
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(v)),
      ),
    );
    const visible = document.createElement('label');
    visible.className = 'flex items-center gap-2 my-2';
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = item.object.visible;
    check.onchange = () => this.setVisible(item, check.checked);
    visible.append(check, 'Widoczny / aktywny (H)');
    const reset = this.button('Przywróć oryginał', () => this.restore(item));
    const warp = this.button('Teleportuj tu gracza', () => this.warpPlayer(item));
    this.info.append(visible, reset, warp);
  }

  // ---------- włączanie ----------
  toggle(): void {
    this.active = !this.active;
    this.panel.classList.toggle('hidden', !this.active);
    this.overlay.visible = this.active;
    for (const id of ['menu', 'hud', 'crosshair', 'message', 'hint'])
      document.getElementById(id)?.classList.toggle('editor-hidden', this.active);
    if (this.active) {
      this.resume = this.game.desktop.active;
      this.game.desktop.pause();
      this.scene.add(this.ambient);
      this.savedFog = this.scene.fog;
      this.scene.fog = null;
      const p = this.game.player.root.position;
      this.center.set(p.x, p.z);
      this.setFloor(this.floorOf(p.y));
    } else {
      this.scene.remove(this.ambient);
      this.scene.fog = this.savedFog;
      this.drag = this.panning = null;
      if (this.resume) this.game.desktop.start(true);
    }
  }

  private floorOf(y: number): number {
    let index = 0;
    FLOORS.forEach(([, base], i) => {
      if (y >= base - 0.3) index = i;
    });
    return index;
  }

  private setFloor(i: number): void {
    this.floor = i;
    this.floorButtons.forEach((b, j) => {
      b.style.background = j === i ? '#e8ecde' : '';
      b.style.color = j === i ? '#101b19' : '';
    });
  }

  // ---------- klatka ----------
  update(dt: number): void {
    if (!this.active) return;
    const speed = this.view * 0.9 * dt;
    if (this.keys.has('KeyW')) this.center.y -= speed;
    if (this.keys.has('KeyS')) this.center.y += speed;
    if (this.keys.has('KeyA')) this.center.x -= speed;
    if (this.keys.has('KeyD')) this.center.x += speed;
    const aspect = innerWidth / innerHeight;
    const cam = this.camera;
    const base = FLOORS[this.floor][1];
    cam.left = -this.view * aspect;
    cam.right = this.view * aspect;
    cam.top = this.view;
    cam.bottom = -this.view;
    cam.position.set(this.center.x, base + this.cut, this.center.y);
    cam.lookAt(this.center.x, base - 1, this.center.y);
    cam.far = this.cut + base + 3;
    cam.updateProjectionMatrix();
    const low = base - 0.4;
    const high = base + this.cut;
    const labelH = this.view * 0.04;
    for (const item of this.items) {
      item.object.updateWorldMatrix(true, true);
      this.measure(item);
      const b = item.box;
      const here = b.max.y > low && b.min.y < high;
      item.frame.visible = here;
      const mine = item === this.selected;
      const hot = mine || item === this.hovered;
      item.label.visible = here && (hot || item.category !== 'prop');
      const size = b.getSize(new THREE.Vector3());
      const c = b.getCenter(new THREE.Vector3());
      item.frame.position.copy(c);
      item.frame.scale.set(Math.max(size.x, 0.1), Math.max(size.y, 0.1), Math.max(size.z, 0.1));
      (item.frame.material as THREE.LineBasicMaterial).color.setHex(
        mine ? 0xff3030 : hot ? 0xffffff : COLORS[item.category],
      );
      item.label.scale.set(labelH * 8, labelH, 1);
      item.label.position.set(c.x, high - 0.05, c.z - size.z / 2 - labelH * 0.6);
    }
    this.canvas.style.cursor = this.drag ? 'grabbing' : this.hovered ? 'grab' : 'default';
  }

  private measure(item: Editable): void {
    const b = item.box.makeEmpty();
    item.object.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && !mesh.userData.colliderOwner && mesh.geometry) b.expandByObject(mesh);
    });
    const collider = item.node.colliders?.[0];
    if (b.isEmpty() && collider) {
      const half = new THREE.Vector3().fromArray(collider.size).multiplyScalar(0.5);
      const center = new THREE.Vector3().fromArray(collider.center);
      b.set(center.clone().sub(half), center.clone().add(half)).applyMatrix4(
        item.object.matrixWorld,
      );
    }
    if (b.isEmpty()) {
      const p = new THREE.Vector3().setFromMatrixPosition(item.object.matrixWorld);
      b.setFromCenterAndSize(p, new THREE.Vector3(0.4, 0.4, 0.4));
    }
  }

  // ---------- wskaźnik ----------
  private worldAt(event: { clientX: number; clientY: number }): THREE.Vector2 {
    const r = this.canvas.getBoundingClientRect();
    const nx = ((event.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((event.clientY - r.top) / r.height) * 2 - 1;
    const aspect = innerWidth / innerHeight;
    return new THREE.Vector2(
      this.center.x + nx * this.view * aspect,
      this.center.y + ny * this.view,
    );
  }

  private pick(at: THREE.Vector2): Editable | null {
    const base = FLOORS[this.floor][1];
    let best: Editable | null = null;
    let bestArea = Infinity;
    const slack = this.view * 0.012;
    for (const item of this.items) {
      const b = item.box;
      if (!(b.max.y > base - 0.4 && b.min.y < base + this.cut)) continue;
      if (
        at.x < b.min.x - slack || at.x > b.max.x + slack ||
        at.y < b.min.z - slack || at.y > b.max.z + slack
      )
        continue;
      // Strefy są duże — mniejsze obiekty w ich wnętrzu wygrywają.
      const area = (b.max.x - b.min.x + 0.2) * (b.max.z - b.min.z + 0.2);
      if (area < bestArea) {
        best = item;
        bestArea = area;
      }
    }
    return best;
  }

  private onDown(e: PointerEvent): void {
    if (!this.active) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.button === 1 || e.button === 2) {
      this.panning = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.button !== 0) return;
    const at = this.worldAt(e);
    const hit = this.pick(at);
    this.select(hit, false);
    if (hit) {
      const p = new THREE.Vector3().setFromMatrixPosition(hit.object.matrixWorld);
      this.drag = {
        offset: new THREE.Vector2(p.x - at.x, p.z - at.y),
        before: this.snapshot(hit),
      };
    }
  }

  private onMove(e: PointerEvent): void {
    if (!this.active) return;
    if (this.panning) {
      const r = this.canvas.getBoundingClientRect();
      const perPixel = (this.view * 2) / r.height;
      this.center.x -= (e.clientX - this.panning.x) * perPixel;
      this.center.y -= (e.clientY - this.panning.y) * perPixel;
      this.panning = { x: e.clientX, y: e.clientY };
      return;
    }
    const at = this.worldAt(e);
    if (this.drag && this.selected) {
      let x = at.x + this.drag.offset.x;
      let z = at.y + this.drag.offset.y;
      if (this.grid && !e.altKey) {
        x = Math.round(x * 10) / 10;
        z = Math.round(z * 10) / 10;
      }
      const item = this.selected;
      const p = new THREE.Vector3();
      const q = new THREE.Quaternion();
      item.object.matrixWorld.decompose(p, q, new THREE.Vector3());
      this.setWorld(item, new THREE.Vector3(x, p.y, z), q);
      return;
    }
    if (e.target === this.canvas) this.hovered = this.pick(at);
  }

  private onUp(): void {
    this.panning = null;
    if (this.drag && this.selected) {
      const moved = this.snapshot(this.selected);
      if (!sameSnapshot(moved, this.drag.before)) {
        this.undo.push({ id: this.selected.node.id, before: this.drag.before });
        this.commit(this.selected);
      }
      this.renderInfo();
    }
    this.drag = null;
  }

  private onWheel(e: WheelEvent): void {
    if (!this.active) return;
    e.preventDefault();
    const before = this.worldAt(e);
    this.view = THREE.MathUtils.clamp(this.view * Math.exp(e.deltaY * 0.0012), 2, 60);
    const after = this.worldAt(e);
    this.center.add(before.sub(after));
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (down && e.code === 'F9') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.toggle();
      return;
    }
    if (!this.active) return;
    const typing = (e.target as HTMLElement)?.matches?.('input[type=number], select');
    if (typing && e.code !== 'Escape') return;
    e.stopImmediatePropagation();
    if (!down) return void this.keys.delete(e.code);
    this.keys.add(e.code);
    const item = this.selected;
    const step = e.shiftKey ? 0.01 : e.ctrlKey ? 0.5 : 0.05;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.toggle();
    } else if (e.code === 'KeyG') this.grid = !this.grid;
    else if (e.code === 'KeyZ' && e.ctrlKey) this.undoLast();
    else if (item && e.code.startsWith('Arrow')) {
      e.preventDefault();
      const dx = e.code === 'ArrowLeft' ? -step : e.code === 'ArrowRight' ? step : 0;
      const dz = e.code === 'ArrowUp' ? -step : e.code === 'ArrowDown' ? step : 0;
      this.nudge(item, dx, dz, 0);
    } else if (item && (e.code === 'PageUp' || e.code === 'PageDown'))
      this.nudge(item, 0, 0, e.code === 'PageUp' ? step : -step);
    else if (item && (e.code === 'KeyQ' || e.code === 'KeyE')) {
      const angle = THREE.MathUtils.degToRad(e.shiftKey ? 1 : 15) * (e.code === 'KeyQ' ? 1 : -1);
      this.rotate(item, angle);
    } else if (item && e.code === 'KeyH') this.setVisible(item, !item.object.visible);
    else if (item && (e.code === 'Delete' || e.code === 'Backspace'))
      this.setVisible(item, false);
  }

  // ---------- zmiany ----------
  private select(item: Editable | null, focus: boolean): void {
    this.selected = item;
    if (item && focus) {
      const c = item.box.getCenter(new THREE.Vector3());
      this.center.set(c.x, c.z);
      this.setFloor(this.floorOf(c.y));
    }
    this.picker.value = item?.node.id ?? '';
    this.renderInfo();
  }

  private snapshot(item: Editable): Snapshot {
    return {
      position: item.object.position.toArray() as [number, number, number],
      rotation: item.object.quaternion.toArray() as [number, number, number, number],
      active: item.object.visible,
    };
  }

  private applySnapshot(item: Editable, s: Snapshot): void {
    item.object.position.fromArray(s.position);
    item.object.quaternion.fromArray(s.rotation);
    item.object.visible = s.active;
    item.object.updateMatrixWorld(true);
  }

  private beginEdit(item: Editable): void {
    this.undo.push({ id: item.node.id, before: this.snapshot(item) });
    if (this.undo.length > 100) this.undo.shift();
  }

  private setWorld(item: Editable, position: THREE.Vector3, quaternion: THREE.Quaternion): void {
    const parent = item.object.parent;
    parent?.updateWorldMatrix(true, false);
    const world = new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1));
    const local = parent ? parent.matrixWorld.clone().invert().multiply(world) : world;
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    local.decompose(p, q, new THREE.Vector3());
    item.object.position.copy(p);
    item.object.quaternion.copy(q);
    item.object.updateMatrixWorld(true);
  }

  private nudge(item: Editable, dx: number, dz: number, dy: number): void {
    this.beginEdit(item);
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    item.object.matrixWorld.decompose(p, q, new THREE.Vector3());
    this.setWorld(item, p.add(new THREE.Vector3(dx, dy, dz)), q);
    this.commit(item);
    this.renderInfo();
  }

  private rotate(item: Editable, angle: number): void {
    this.beginEdit(item);
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    item.object.matrixWorld.decompose(p, q, new THREE.Vector3());
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle));
    this.setWorld(item, p, q);
    this.commit(item);
    this.renderInfo();
  }

  private setVisible(item: Editable, visible: boolean): void {
    this.beginEdit(item);
    item.object.visible = visible;
    this.commit(item);
    this.renderInfo();
  }

  private restore(item: Editable): void {
    const base = item.node.baseline;
    if (!base) return;
    this.beginEdit(item);
    this.applySnapshot(item, base);
    delete this.layout[item.node.id];
    this.finish(item);
    this.renderInfo();
  }

  private undoLast(): void {
    const last = this.undo.pop();
    const item = this.items.find((i) => i.node.id === last?.id);
    if (!last || !item) return;
    this.applySnapshot(item, last.before);
    this.commit(item);
    this.renderInfo();
  }

  private commit(item: Editable): void {
    const s = this.snapshot(item);
    const base = item.node.baseline;
    if (base && sameSnapshot(s, base)) delete this.layout[item.node.id];
    else
      this.layout[item.node.id] = {
        name: item.node.name,
        position: s.position,
        rotation: s.rotation,
        active: s.active,
      };
    this.finish(item);
  }

  private finish(item: Editable): void {
    item.node.position = this.snapshot(item).position;
    item.node.rotation = this.snapshot(item).rotation;
    item.node.active = item.object.visible;
    this.game.world.scene.root.updateMatrixWorld(true);
    this.game.world.rebase(item.object);
    this.status.textContent = 'Niezapisane zmiany…';
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.save(), 400);
  }

  private async save(): Promise<void> {
    try {
      if (!validLayout(this.layout)) throw Error('układ jest nieprawidłowy');
      const response = await fetch('/__dev/layout', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.layout),
      });
      if (!response.ok) throw Error((await response.json()).error ?? response.status);
      this.status.textContent = `Zapisano (${Object.keys(this.layout).length} zmian) w public/assets/layout-overrides.json.`;
    } catch (error) {
      this.status.textContent = 'Nie zapisano: ' + String(error);
    }
  }

  private warpPlayer(item: Editable): void {
    const p = new THREE.Vector3().setFromMatrixPosition(item.object.matrixWorld);
    const base = FLOORS[this.floorOf(p.y)][1];
    this.game.player.root.position.set(p.x, base, p.z);
    this.status.textContent = 'Gracz przeniesiony — zamknij edytor (F9), aby sprawdzić.';
  }
}

interface Snapshot {
  position: [number, number, number];
  rotation: [number, number, number, number];
  active: boolean;
}
function sameSnapshot(a: Snapshot, b: Snapshot): boolean {
  return (
    a.active === b.active &&
    a.position.every((v, i) => Math.abs(v - b.position[i]) < 1e-5) &&
    a.rotation.every((v, i) => Math.abs(v - b.rotation[i]) < 1e-5)
  );
}
