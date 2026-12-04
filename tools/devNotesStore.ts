import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

export interface LocationNote {
  id: string;
  text: string;
  position: number[];
  rotation: number[];
  createdAt: string;
  updatedAt: string;
}
export class DevNotesStore {
  constructor(private file: string) {}
  read(): LocationNote[] {
    return existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')).notes : [];
  }
  private write(notes: LocationNote[]): void {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(
      this.file + '.tmp',
      JSON.stringify(
        {
          version: 1,
          coordinates: 'Three.js world meters; Y up; position is player feet',
          notes,
        },
        null,
        2,
      ) + '\n',
    );
    renameSync(this.file + '.tmp', this.file);
  }
  add(data: unknown): LocationNote {
    const value = data as Partial<LocationNote>;
    const vector = (v: unknown): v is number[] =>
      Array.isArray(v) &&
      v.length === 3 &&
      v.every((n) => typeof n === 'number' && Number.isFinite(n));
    if (
      !vector(value?.position) ||
      !vector(value.rotation) ||
      typeof value.text !== 'string' ||
      value.text.length > 5000
    )
      throw Error('Nieprawidłowy komentarz lub pozycja.');
    const now = new Date().toISOString();
    const note = {
      id: randomUUID(),
      text: value.text,
      position: value.position,
      rotation: value.rotation,
      createdAt: now,
      updatedAt: now,
    };
    this.write([...this.read(), note]);
    return note;
  }
  edit(id: string, text: unknown): LocationNote {
    if (typeof text !== 'string' || text.length > 5000)
      throw Error('Komentarz może mieć do 5000 znaków.');
    const notes = this.read();
    const note = notes.find((n) => n.id === id);
    if (!note) throw Error('Nie znaleziono komentarza.');
    note.text = text;
    note.updatedAt = new Date().toISOString();
    this.write(notes);
    return note;
  }
  remove(id: string): void {
    this.write(this.read().filter((n) => n.id !== id));
  }
}
