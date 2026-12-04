import type { CampusData, QuaternionData, VectorData } from './SceneTypes';

/** Ręczne poprawki układu zapisane przez edytor. Wartości są lokalne względem rodzica węzła. */
export interface LayoutEntry {
  name?: string;
  position: VectorData;
  rotation: QuaternionData;
  active: boolean;
}
export type LayoutOverrides = Record<string, LayoutEntry>;

const finite = (v: unknown, n: number): v is number[] =>
  Array.isArray(v) && v.length === n && v.every((x) => typeof x === 'number' && Number.isFinite(x));

export function validLayout(data: unknown): data is LayoutOverrides {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  return Object.values(data).every((e) => {
    const entry = e as Partial<LayoutEntry>;
    return finite(entry?.position, 3) && finite(entry.rotation, 4) && typeof entry.active === 'boolean';
  });
}

/** Zapamiętuje oryginał w `baseline` i nakłada poprawki; ponowne wywołanie jest bezpieczne. */
export function applyLayout(data: CampusData, overrides: LayoutOverrides): void {
  for (const node of data.nodes) {
    node.baseline ??= {
      position: [...node.position],
      rotation: [...node.rotation],
      active: node.active,
    };
    const entry = overrides[node.id];
    if (!entry) continue;
    node.position = [...entry.position];
    node.rotation = [...entry.rotation];
    node.active = entry.active;
  }
}

export async function fetchLayout(): Promise<LayoutOverrides> {
  try {
    const response = await fetch('/assets/layout-overrides.json', { cache: 'no-store' });
    if (!response.ok) return {};
    const json: unknown = await response.json();
    return validLayout(json) ? json : {};
  } catch {
    return {};
  }
}
