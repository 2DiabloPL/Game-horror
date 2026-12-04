import * as THREE from 'three';
import type { SchoolGame } from '../game/SchoolGame';
import type { LocationNote } from '../../tools/devNotesStore';

/** Local development annotations. The Vite endpoint writes the project JSON. */
export class DevNotes {
  private notes: LocationNote[] = [];
  private panel = document.createElement('section');
  private list = document.createElement('div');
  private status = document.createElement('p');
  private markers = new THREE.Group();
  private open = false;
  private queue: Promise<void> = Promise.resolve();
  private resume = false;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private drafts = new Map<string, string>();
  constructor(
    private game: SchoolGame,
    scene: THREE.Scene,
  ) {
    scene.add(this.markers);
    this.panel.className =
      'hidden fixed inset-y-4 right-4 z-50 w-96 max-w-full overflow-auto rounded-xl border border-muted bg-school p-4 text-paper shadow-xl font-sans';
    this.panel.setAttribute('aria-label', 'Komentarze miejsc');
    const title = document.createElement('h2');
    title.className = 'text-xl font-semibold';
    title.textContent = 'DEV · Komentarze miejsc';
    const help = document.createElement('p');
    help.className = 'my-3 text-sm text-muted';
    help.textContent =
      'F8 — otwórz / zamknij. Pozycja zostaje tam, gdzie dodasz komentarz. Edycja zapisuje się automatycznie do dev-notes/locations.json.';
    this.status.className = 'my-3 text-sm text-signal';
    this.status.setAttribute('role', 'status');
    const add = this.button('Dodaj w tym miejscu', () => this.add());
    add.dataset.action = 'add-note';
    const close = this.button('Zamknij · F8', () => this.toggle());
    this.list.className = 'flex flex-col gap-3 mt-4';
    this.panel.append(title, help, add, close, this.status, this.list);
    document.body.append(this.panel);
    const launcher = this.button('DEV · F8 · Komentarze', () => this.toggle());
    launcher.className += ' fixed bottom-4 right-4 z-40';
    document.body.append(launcher);
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.code === 'F8') {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.toggle();
        } else if (this.open) {
          event.stopImmediatePropagation();
          if (event.code === 'Escape') {
            event.preventDefault();
            this.toggle();
          }
        }
      },
      true,
    );
    void this.reload();
  }
  private button(text: string, action: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.className =
      'rounded border border-muted bg-school px-3 py-2 text-sm text-paper hover:bg-paper hover:text-school m-1';
    b.onclick = action;
    return b;
  }
  private async request(path = '', method = 'GET', data?: unknown): Promise<any> {
    const response = await fetch('/__dev/notes' + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error ?? 'Błąd zapisu');
    return result;
  }
  private async reload() {
    try {
      this.notes = await this.request();
      this.render();
      this.status.textContent = 'Wczytano komentarze z pliku.';
    } catch {
      this.status.textContent =
        'Nie można wczytać pliku. Narzędzie wymaga lokalnego serwera npm run dev.';
    }
  }
  private enqueue(task: () => Promise<void>) {
    this.status.textContent = 'Zapisywanie…';
    this.queue = this.queue
      .then(task)
      .then(() => {
        this.status.textContent = 'Zapisano w pliku dev-notes/locations.json.';
        this.drawMarkers();
      })
      .catch((e) => {
        this.status.textContent =
          'Nie zapisano: ' +
          String(e) +
          '. Tekst pozostaje w polu — popraw go, aby ponowić zapis.';
      });
  }
  private toggle() {
    this.open = !this.open;
    this.panel.classList.toggle('hidden', !this.open);
    if (this.open) {
      this.resume = this.game.desktop.active;
      this.game.desktop.pause();
      this.render();
    } else {
      this.flush();
      if (this.resume) this.game.desktop.start(true);
    }
  }
  private add() {
    const position = this.game.player.root.position.toArray();
    const e = new THREE.Euler().setFromQuaternion(
      this.game.player.camera.getWorldQuaternion(new THREE.Quaternion()),
      'YXZ',
    );
    this.enqueue(async () => {
      const note = await this.request('', 'POST', {
        text: 'Nowe miejsce — wpisz co ma tu być',
        position,
        rotation: [e.x, e.y, e.z],
      });
      this.notes.push(note);
      this.render();
    });
  }
  private save(id: string) {
    const text = this.drafts.get(id);
    if (text === undefined) return;
    this.drafts.delete(id);
    const timer = this.timers.get(id);
    if (timer) clearTimeout(timer);
    this.timers.delete(id);
    this.enqueue(async () => {
      try {
        const note = await this.request('/' + id, 'PUT', { text });
        const index = this.notes.findIndex((n) => n.id === id);
        if (index >= 0) this.notes[index] = note;
      } catch (e) {
        if (!this.drafts.has(id)) this.drafts.set(id, text);
        throw e;
      }
    });
  }
  private flush() {
    for (const id of this.drafts.keys()) this.save(id);
  }
  private render() {
    this.list.replaceChildren();
    if (!this.notes.length)
      this.list.textContent =
        'Brak komentarzy. Stań w wybranym miejscu i dodaj pierwszy.';
    this.notes.forEach((note, index) => {
      const card = document.createElement('article');
      card.className = 'rounded border border-muted p-3';
      const label = document.createElement('label');
      label.textContent = `#${index + 1} · x ${note.position[0].toFixed(2)}, y ${note.position[1].toFixed(2)}, z ${note.position[2].toFixed(2)}`;
      label.className = 'block text-sm text-muted';
      const input = document.createElement('textarea');
      input.id = 'note-' + note.id;
      label.htmlFor = input.id;
      input.setAttribute('aria-label', `Komentarz ${index + 1}`);
      input.maxLength = 5000;
      input.rows = 3;
      input.className =
        'my-2 w-full rounded border border-muted bg-school p-2 text-paper';
      input.value = this.drafts.get(note.id) ?? note.text;
      input.oninput = () => {
        this.drafts.set(note.id, input.value);
        this.status.textContent = 'Niezapisane zmiany…';
        clearTimeout(this.timers.get(note.id));
        this.timers.set(
          note.id,
          setTimeout(() => this.save(note.id), 500),
        );
      };
      input.onblur = () => this.save(note.id);
      const remove = this.button('Usuń komentarz', () => {
        clearTimeout(this.timers.get(note.id));
        this.timers.delete(note.id);
        this.drafts.delete(note.id);
        this.enqueue(async () => {
          await this.request('/' + note.id, 'DELETE');
          this.notes = this.notes.filter((n) => n.id !== note.id);
          this.render();
        });
      });
      card.append(label, input, remove);
      this.list.append(card);
    });
    this.drawMarkers();
  }
  private drawMarkers() {
    for (const child of [...this.markers.children]) {
      const s = child as THREE.Sprite;
      s.material.map?.dispose();
      s.material.dispose();
      this.markers.remove(s);
    }
    const targets = [
      {
        text: 'AGREGAT · PARTER',
        position: this.game.world
          .ref('GeneratorBody')
          .getWorldPosition(new THREE.Vector3())
          .toArray(),
      },
      {
        text: 'KOMPUTER / TERMINAL · PARTER',
        position: this.game.world
          .ref('TerminalButton')
          .getWorldPosition(new THREE.Vector3())
          .toArray(),
      },
    ];
    [...this.notes, ...targets].forEach((note, i) => {
      const canvas = document.createElement('canvas');
      canvas.width = 640;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#101b19';
      ctx.fillRect(0, 0, 640, 128);
      ctx.fillStyle = '#c8db95';
      ctx.font = 'bold 30px Segoe UI';
      ctx.fillText(
        i < this.notes.length ? `#${i + 1} DEV` : 'OBECNE POŁOŻENIE · PARTER',
        16,
        40,
      );
      ctx.fillStyle = '#e8ecde';
      ctx.font = '24px Segoe UI';
      ctx.fillText(note.text.replace(/\s+/g, ' ').slice(0, 45), 16, 85);
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: new THREE.CanvasTexture(canvas),
          depthTest: false,
          depthWrite: false,
        }),
      );
      sprite.position.fromArray(note.position).add(new THREE.Vector3(0, 2, 0));
      sprite.scale.set(3, 0.6, 1);
      sprite.renderOrder = 999;
      this.markers.add(sprite);
    });
  }
}
