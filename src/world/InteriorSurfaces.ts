import * as THREE from 'three';
import type { MaterialData } from './SceneTypes';

/**
 * Detal powierzchni wnętrza szkoły (korytarze, schody, drzwi, meble).
 *
 * Ściany i podłogi wnętrza mają w eksporcie zerowe UV i jednolity kolor, więc wyglądały
 * „czysto”. Tu generujemy raz proceduralne, kafelkowalne tekstury (tynk, olejna lamperia,
 * lastryko, beton, drewno) i nakładamy je triplanarnie w shaderze, w metrach:
 * - kolor materiału zostaje, tekstura tylko go moduluje (plamy, ziarno, odpryski, zacieki),
 * - wysokość z tekstury daje lekki relief (bump z pochodnych ekranowych),
 * - druga, duża tekstura „brudu” rozbija powtarzalność: zacieki na ścianach, przetarcia,
 *   ciemniejsze plamy na podłodze.
 * Ściany i podłogi używają współrzędnych świata (ciągłość między segmentami budynku),
 * drewno — współrzędnych obiektu (drzwi i szuflady się ruszają, tekstura nie „pływa”).
 * Oprócz wnętrza obejmuje teren przed wejściem: chodnik, schody wejściowe, trawniki.
 */

type Kind = 'plaster' | 'paint' | 'terrazzo' | 'concrete' | 'wood' | 'paving' | 'grass';

interface Surface {
  kind: Kind;
  /** Rozmiar kafla tekstury detalu w metrach. */
  tile: number;
  /** Siła modulacji koloru (0 = brak, 1 = pełna). */
  albedo: number;
  /** Siła reliefu. */
  bump: number;
  /** Siła plam brudu z dużej tekstury. */
  dirt: number;
  /** Siła pionowych zacieków (tylko powierzchnie pionowe). */
  drip: number;
  /** Mnożnik koloru w miejscach brudu. */
  dirtColor: [number, number, number];
  /** true: współrzędne obiektu (ruchome elementy). */
  objectSpace?: boolean;
  /**
   * Zastępuje oryginalną teksturę materiału (gdy UV w eksporcie są puste lub rozciągnięte,
   * z tekstury zostaje jeden ciemny piksel). Wartość to nowy kolor materiału (liniowy RGB).
   */
  replaceMap?: [number, number, number];
}

/** Materiały wnętrza (nazwy z eksportu Blendera). Nic spoza listy nie jest ruszane. */
const surfaces: Record<string, Surface> = {
  // Górna część ścian korytarzy, klatek schodowych.
  'WNĘTRZE | Jasny drobny tynk': {
    kind: 'plaster', tile: 2.4, albedo: 0.5, bump: 0.8, dirt: 0.3, drip: 0.2,
    dirtColor: [0.8, 0.77, 0.7],
  },
  // Olejna lamperia na dole ścian.
  'WNĘTRZE | Delikatna lamperia szałwiowa': {
    kind: 'paint', tile: 1.8, albedo: 0.55, bump: 0.8, dirt: 0.3, drip: 0.1,
    dirtColor: [0.78, 0.76, 0.7],
  },
  // Podłogi korytarzy i stopnie.
  'WNĘTRZE | Delikatne lastryko': {
    kind: 'terrazzo', tile: 2.0, albedo: 1.0, bump: 0.7, dirt: 0.75, drip: 0.0,
    dirtColor: [0.6, 0.56, 0.48],
  },
  'WNĘTRZE | Tynk piwnicy': {
    kind: 'plaster', tile: 2.0, albedo: 1.0, bump: 1.3, dirt: 0.95, drip: 1.0,
    dirtColor: [0.5, 0.47, 0.38],
  },
  'Basement Wall': {
    kind: 'concrete', tile: 2.5, albedo: 1.0, bump: 1.2, dirt: 0.8, drip: 0.9,
    dirtColor: [0.55, 0.5, 0.42],
  },
  'Top Wall': {
    kind: 'plaster', tile: 2.4, albedo: 0.5, bump: 0.8, dirt: 0.3, drip: 0.2,
    dirtColor: [0.8, 0.77, 0.7],
  },
  // Sufity korytarzy i klatek schodowych: zacieki wody, szare plamy.
  Roof: {
    kind: 'plaster', tile: 2.6, albedo: 0.45, bump: 0.6, dirt: 0.35, drip: 0.0,
    dirtColor: [0.8, 0.76, 0.66],
  },
  // Ciemne stopnie i posadzki klatek schodowych.
  Floor: {
    kind: 'concrete', tile: 2.0, albedo: 1.0, bump: 1.0, dirt: 0.6, drip: 0.0,
    dirtColor: [0.7, 0.66, 0.6],
  },
  // Drzwi, szafki, szuflady, półki, ławki, biurka.
  Wood: {
    kind: 'wood', tile: 1.2, albedo: 1.0, bump: 0.8, dirt: 0.5, drip: 0.0,
    dirtColor: [0.7, 0.62, 0.52], objectSpace: true,
  },
  'School wood': {
    kind: 'wood', tile: 1.0, albedo: 1.0, bump: 0.8, dirt: 0.45, drip: 0.0,
    dirtColor: [0.7, 0.62, 0.52], objectSpace: true,
  },

  // --- Teren przed szkołą ---
  // Chodnik z płyt 60×60 (kafel 2,4 m = 4×4 płyty).
  'NOWE | Chodnik płyty betonowe 60x60': {
    kind: 'paving', tile: 2.4, albedo: 1.0, bump: 1.2, dirt: 0.7, drip: 0.3,
    dirtColor: [0.6, 0.6, 0.5],
  },
  // Jasne ścieżki, posadzka podcienia przy wejściu.
  'Light Concrete': {
    kind: 'concrete', tile: 3.0, albedo: 0.8, bump: 1.0, dirt: 0.65, drip: 0.4,
    dirtColor: [0.62, 0.6, 0.5],
  },
  // Schody wejściowe i opaski z betonu.
  'NOWE | Beton drobnoziarnisty': {
    kind: 'concrete', tile: 2.0, albedo: 1.0, bump: 1.4, dirt: 0.8, drip: 0.6,
    // Kolor jak płyty chodnika (0.43, 0.43, 0.40), minimalnie ciemniej, żeby krawędzie stopni było widać.
    dirtColor: [0.55, 0.56, 0.45], replaceMap: [0.4, 0.4, 0.375],
  },
  // Trawniki.
  Grass: {
    kind: 'grass', tile: 3.0, albedo: 1.0, bump: 1.0, dirt: 0.6, drip: 0.0,
    dirtColor: [1.15, 0.85, 0.55],
  },
  'Grass.001': {
    kind: 'grass', tile: 3.0, albedo: 1.0, bump: 1.0, dirt: 0.6, drip: 0.0,
    dirtColor: [1.15, 0.85, 0.55],
  },
  'ZIELEŃ | Subtelna trawa': {
    kind: 'grass', tile: 3.0, albedo: 1.0, bump: 1.0, dirt: 0.6, drip: 0.0,
    dirtColor: [1.15, 0.85, 0.55],
  },
};

const SIZE = 512;

/** Deterministyczny generator (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Kafelkowalny szum wartości: siatka `px`×`py` zawija się na brzegach. */
function lattice(px: number, py: number, seed: number): Float32Array {
  const r = rng(seed);
  const g = new Float32Array(px * py);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return g;
}

function valueNoise(g: Float32Array, px: number, py: number, u: number, v: number): number {
  const x = u * px;
  const y = v * py;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const i0 = ((x0 % px) + px) % px;
  const j0 = ((y0 % py) + py) % py;
  const i1 = (i0 + 1) % px;
  const j1 = (j0 + 1) % py;
  const a = g[j0 * px + i0];
  const b = g[j0 * px + i1];
  const c = g[j1 * px + i0];
  const d = g[j1 * px + i1];
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Kafelkowalny fBm; `px`/`py` to okresy pierwszej oktawy w osiach (anizotropia, np. słoje). */
function makeFbm(seed: number, px: number, py: number, octaves: number) {
  const layers = Array.from({ length: octaves }, (_, o) => {
    const ppx = px << o;
    const ppy = py << o;
    return { g: lattice(ppx, ppy, seed + o * 1013), ppx, ppy };
  });
  return (u: number, v: number) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    for (const l of layers) {
      sum += valueNoise(l.g, l.ppx, l.ppy, u, v) * amp;
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Bufory: kolor RGB (0.5 = bez zmiany) i wysokość. */
interface Canvas {
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  h: Float32Array;
}

function blank(): Canvas {
  const n = SIZE * SIZE;
  const c = {
    r: new Float32Array(n),
    g: new Float32Array(n),
    b: new Float32Array(n),
    h: new Float32Array(n),
  };
  c.r.fill(0.5);
  c.g.fill(0.5);
  c.b.fill(0.5);
  c.h.fill(0.5);
  return c;
}

/** Rysuje kafelkowalną kreskę (pęknięcie, rysa) błądzeniem losowym. */
function scratch(
  c: Canvas,
  r: () => number,
  x: number,
  y: number,
  angle: number,
  steps: number,
  wobble: number,
  depth: number,
  darken: number,
  width = 1,
) {
  for (let s = 0; s < steps; s++) {
    angle += (r() - 0.5) * wobble;
    x += Math.cos(angle);
    y += Math.sin(angle);
    for (let wy = -width + 1; wy < width; wy++)
      for (let wx = -width + 1; wx < width; wx++) {
        const i = (((Math.round(y) + wy) & (SIZE - 1)) * SIZE) + ((Math.round(x) + wx) & (SIZE - 1));
        const f = width > 1 ? 1 - (Math.abs(wx) + Math.abs(wy)) / (2 * width) : 1;
        c.h[i] -= depth * f;
        c.r[i] -= darken * f;
        c.g[i] -= darken * f;
        c.b[i] -= darken * f;
      }
  }
}

function plaster(seed: number): Canvas {
  const c = blank();
  const r = rng(seed);
  const blotch = makeFbm(seed + 1, 3, 3, 5);
  const grain = makeFbm(seed + 2, 64, 64, 3);
  const trowel = makeFbm(seed + 3, 6, 10, 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      const b = blotch(u, v);
      const gr = grain(u, v);
      const t = trowel(u, v);
      const speck = r() < 0.004 ? -0.1 : 0;
      const tone = 0.5 + (b - 0.5) * 0.28 + (gr - 0.5) * 0.12 + (t - 0.5) * 0.08 + speck;
      c.r[i] = tone + (b - 0.5) * 0.04;
      c.g[i] = tone;
      c.b[i] = tone - (b - 0.5) * 0.05;
      c.h[i] = 0.5 + (gr - 0.5) * 0.55 + (t - 0.5) * 0.35 + speck * 2;
    }
  // Włoskowate pęknięcia tynku.
  for (let k = 0; k < 3; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, r() * Math.PI * 2, 40 + r() * 80, 0.9, 0.25, 0.04);
  return c;
}

function paint(seed: number): Canvas {
  const c = blank();
  const r = rng(seed);
  const blotch = makeFbm(seed + 1, 4, 4, 5);
  const brush = makeFbm(seed + 2, 4, 96, 3); // poziome pociągnięcia pędzla
  const orange = makeFbm(seed + 3, 48, 48, 2); // „skórka pomarańczy” farby olejnej
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      const b = blotch(u, v);
      const br = brush(u, v);
      const o = orange(u, v);
      const tone = 0.5 + (b - 0.5) * 0.22 + (br - 0.5) * 0.1;
      c.r[i] = tone;
      c.g[i] = tone + (b - 0.5) * 0.03;
      c.b[i] = tone;
      c.h[i] = 0.5 + (br - 0.5) * 0.3 + (o - 0.5) * 0.25;
    }
  // Odpryski farby: jaśniejszy tynk spod spodu, ostry uskok wysokości.
  // Kształt z szumu o wysokiej częstotliwości: postrzępione, wydłużone płaty, nie kółka.
  const chipShape = makeFbm(seed + 50, 32, 32, 3);
  for (let k = 0; k < 5; k++) {
    const cx = r() * SIZE;
    const cy = r() * SIZE;
    const rad = 3 + r() * r() * 14;
    const stretch = 1.4 + r() * 1.6; // odpryski rozchodzą się poziomo
    const R = Math.ceil(rad * stretch * 1.4);
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const px = (cx + dx + SIZE) % SIZE;
        const py = (cy + dy + SIZE) % SIZE;
        const n = chipShape(px / SIZE, py / SIZE);
        const d = Math.hypot(dx / stretch, dy) / rad + (n - 0.5) * 1.8;
        if (d > 1) continue;
        const i = ((Math.round(py) & (SIZE - 1)) * SIZE) + (Math.round(px) & (SIZE - 1));
        const edge = d > 0.8 ? -0.1 : 0;
        // Spod farby wychodzi szarawy tynk: rozjaśnienie i odbarwienie, nie jaskrawa plama.
        c.r[i] = c.r[i] * 0.4 + 0.36 + edge;
        c.g[i] = c.g[i] * 0.4 + 0.33 + edge;
        c.b[i] = c.b[i] * 0.4 + 0.32 + edge;
        c.h[i] = 0.3;
      }
  }
  // Rysy i otarcia (krzesła, plecaki).
  for (let k = 0; k < 18; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, (r() - 0.5) * 0.5, 15 + r() * 70, 0.15, 0.2, -0.06);
  for (let k = 0; k < 10; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, (r() - 0.5) * 0.6, 20 + r() * 50, 0.1, 0.1, 0.08, 2);
  return c;
}

function terrazzo(seed: number): Canvas {
  const c = blank();
  const r = rng(seed);
  const base = makeFbm(seed + 1, 4, 4, 5);
  const fine = makeFbm(seed + 2, 80, 80, 2);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      const b = base(u, v);
      const f = fine(u, v);
      const tone = 0.5 + (b - 0.5) * 0.2 + (f - 0.5) * 0.08;
      c.r[i] = tone + 0.01;
      c.g[i] = tone;
      c.b[i] = tone - 0.015;
      c.h[i] = 0.55 + (f - 0.5) * 0.12;
    }
  // Kruszywo: drobne, nieregularne ziarna w kilku odcieniach.
  const palette: [number, number, number][] = [
    [0.78, 0.76, 0.72], // biały marmur
    [0.66, 0.64, 0.6],
    [0.3, 0.29, 0.28], // czarny bazalt
    [0.4, 0.38, 0.36],
    [0.62, 0.42, 0.34], // czerwonawy
    [0.5, 0.48, 0.4],
  ];
  for (let k = 0; k < 5200; k++) {
    const cx = r() * SIZE;
    const cy = r() * SIZE;
    const rad = 0.8 + r() * r() * 4.2;
    const col = palette[Math.floor(r() * palette.length)];
    const sx = 0.6 + r() * 0.8;
    const rot = r() * Math.PI;
    const cs = Math.cos(rot);
    const sn = Math.sin(rot);
    const R = Math.ceil(rad * 1.5);
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const ax = (dx * cs + dy * sn) / (rad * sx);
        const ay = (-dx * sn + dy * cs) / (rad / sx);
        if (Math.abs(ax) + Math.abs(ay) * 0.8 + Math.hypot(ax, ay) * 0.3 > 1.15) continue;
        const i = (((Math.round(cy + dy)) & (SIZE - 1)) * SIZE) + ((Math.round(cx + dx)) & (SIZE - 1));
        c.r[i] = col[0];
        c.g[i] = col[1];
        c.b[i] = col[2];
        c.h[i] = 0.6;
      }
  }
  // Dylatacje lastryka: pola 1×1 m (kafel = 2 m, więc linie co pół tekstury).
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const lx = Math.min(x % (SIZE / 2), SIZE / 2 - (x % (SIZE / 2)));
      const ly = Math.min(y % (SIZE / 2), SIZE / 2 - (y % (SIZE / 2)));
      const d = Math.min(lx, ly);
      if (d > 2.5) continue;
      const i = y * SIZE + x;
      const k = d < 1.2 ? 1 : 0.4;
      c.r[i] = c.r[i] * (1 - k) + 0.28 * k;
      c.g[i] = c.g[i] * (1 - k) + 0.26 * k;
      c.b[i] = c.b[i] * (1 - k) + 0.22 * k;
      c.h[i] -= 0.3 * k;
    }
  // Rysy i ubytki.
  for (let k = 0; k < 14; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, r() * Math.PI * 2, 20 + r() * 90, 0.25, 0.15, 0.06);
  for (let k = 0; k < 4; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, r() * Math.PI * 2, 80 + r() * 120, 1.0, 0.35, 0.12);
  return c;
}

function concrete(seed: number): Canvas {
  const c = blank();
  const r = rng(seed);
  const blotch = makeFbm(seed + 1, 3, 3, 6);
  const grain = makeFbm(seed + 2, 96, 96, 2);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      const b = blotch(u, v);
      const gr = grain(u, v);
      const tone = 0.5 + (b - 0.5) * 0.4 + (gr - 0.5) * 0.18;
      c.r[i] = tone;
      c.g[i] = tone;
      c.b[i] = tone - (b - 0.5) * 0.04;
      c.h[i] = 0.5 + (gr - 0.5) * 0.6 + (b - 0.5) * 0.2;
    }
  // Pory i wżery.
  for (let k = 0; k < 900; k++) {
    const cx = Math.floor(r() * SIZE);
    const cy = Math.floor(r() * SIZE);
    const rad = 0.6 + r() * r() * 2.6;
    const R = Math.ceil(rad);
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy > rad * rad) continue;
        const i = (((cy + dy) & (SIZE - 1)) * SIZE) + ((cx + dx) & (SIZE - 1));
        c.h[i] = 0.15;
        c.r[i] -= 0.12;
        c.g[i] -= 0.12;
        c.b[i] -= 0.12;
      }
  }
  for (let k = 0; k < 6; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, r() * Math.PI * 2, 100 + r() * 160, 1.1, 0.4, 0.1);
  return c;
}

function wood(seed: number): Canvas {
  const c = blank();
  const r = rng(seed);
  // Słoje wzdłuż osi v: niska częstotliwość w v, wysoka w u.
  const warp = makeFbm(seed + 1, 3, 1, 4);
  const fiber = makeFbm(seed + 2, 128, 4, 3);
  const blotch = makeFbm(seed + 3, 3, 3, 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      const w = warp(u, v);
      const ring = Math.sin((u * 22 + w * 3.5) * Math.PI * 2) * 0.5 + 0.5;
      const ringSharp = Math.pow(ring, 3);
      const f = fiber(u, v);
      const b = blotch(u, v);
      const tone = 0.5 + (ringSharp - 0.3) * 0.22 + (f - 0.5) * 0.18 + (b - 0.5) * 0.16;
      c.r[i] = tone + 0.02 * ringSharp;
      c.g[i] = tone;
      c.b[i] = tone - 0.03 * ringSharp;
      c.h[i] = 0.5 + (f - 0.5) * 0.5 - ringSharp * 0.15;
    }
  // Rysy, otarcia, wgniecenia.
  for (let k = 0; k < 30; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, r() * Math.PI * 2, 8 + r() * 60, 0.12, 0.22, -0.09);
  for (let k = 0; k < 10; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, r() * Math.PI * 2, 6 + r() * 20, 0.6, 0.3, 0.1, 2);
  return c;
}

/** Płyty chodnikowe: każda płyta w innym odcieniu, ciemne fugi z mchem, wyszczerbione krawędzie. */
function paving(seed: number): Canvas {
  const c = blank();
  const r = rng(seed);
  const slabs = 4; // płyt na kafel
  const cell = SIZE / slabs;
  const slabTone = Array.from({ length: slabs * slabs }, () => (r() - 0.5) * 0.14);
  const slabTilt = Array.from({ length: slabs * slabs }, () => (r() - 0.5) * 0.25);
  const blotch = makeFbm(seed + 1, 4, 4, 5);
  const grain = makeFbm(seed + 2, 96, 96, 2);
  const chip = makeFbm(seed + 3, 32, 32, 3);
  const moss = makeFbm(seed + 4, 8, 8, 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      const sx = Math.floor(x / cell);
      const sy = Math.floor(y / cell);
      const s = sy * slabs + sx;
      const lx = x - sx * cell;
      const ly = y - sy * cell;
      // Odległość od krawędzi płyty, z wyszczerbieniami.
      const edge = Math.min(lx, ly, cell - lx, cell - ly) + (chip(u, v) - 0.5) * 7;
      const b = blotch(u, v);
      const gr = grain(u, v);
      const tone = 0.5 + slabTone[s] + (b - 0.5) * 0.3 + (gr - 0.5) * 0.14;
      c.r[i] = tone;
      c.g[i] = tone;
      c.b[i] = tone - 0.01;
      c.h[i] = 0.6 + (gr - 0.5) * 0.35 + slabTilt[s] * ((lx - cell / 2) / cell);
      if (edge < 3.2) {
        // Fuga: ciemna, wklęsła, miejscami zielona od mchu.
        const m = smooth(0.45, 0.7, moss(u, v));
        const k = edge < 1.6 ? 1 : 0.5;
        c.r[i] = c.r[i] * (1 - k) + (0.2 - m * 0.04) * k;
        c.g[i] = c.g[i] * (1 - k) + (0.21 + m * 0.045) * k;
        c.b[i] = c.b[i] * (1 - k) + (0.18 - m * 0.04) * k;
        c.h[i] = 0.15 + (1 - k) * 0.3;
      }
    }
  // Pęknięte płyty i rysy.
  for (let k = 0; k < 3; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, r() * Math.PI * 2, 60 + r() * 90, 0.7, 0.35, 0.12);
  for (let k = 0; k < 12; k++)
    scratch(c, r, r() * SIZE, r() * SIZE, r() * Math.PI * 2, 10 + r() * 30, 0.4, 0.15, 0.05);
  // Ciemne plamy (guma do żucia, olej, kałuże).
  for (let k = 0; k < 40; k++) {
    const cx = Math.floor(r() * SIZE);
    const cy = Math.floor(r() * SIZE);
    const rad = 1 + r() * r() * 6;
    const R = Math.ceil(rad);
    const dark = 0.05 + r() * 0.1;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dy * dy > rad * rad) continue;
        const i = (((cy + dy) & (SIZE - 1)) * SIZE) + ((cx + dx) & (SIZE - 1));
        c.r[i] -= dark;
        c.g[i] -= dark;
        c.b[i] -= dark;
      }
  }
  return c;
}

/** Trawa: źdźbła, kępy, pożółkłe placki i prześwity ziemi. */
function grass(seed: number): Canvas {
  const c = blank();
  const r = rng(seed);
  const clumps = makeFbm(seed + 1, 6, 6, 5);
  const dry = makeFbm(seed + 2, 3, 3, 5);
  const soil = makeFbm(seed + 3, 4, 4, 5);
  const fine = makeFbm(seed + 4, 128, 128, 2);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      const cl = clumps(u, v);
      const d = smooth(0.5, 0.75, dry(u, v));
      const s = smooth(0.62, 0.8, soil(u, v));
      const f = fine(u, v);
      // Mnożnik koloru materiału (1 = bez zmiany).
      const tone = 0.95 + (cl - 0.5) * 0.8 + (f - 0.5) * 0.6;
      // Zielone ↔ słomkowe (więcej czerwieni, mniej błękitu).
      let rr = tone * (1 - d) + tone * 2.1 * d;
      let gg = tone * (1 - d) + tone * 1.15 * d;
      let bb = tone * (1 - d) + tone * 0.8 * d;
      // Prześwity błota.
      rr = rr * (1 - s) + 1.9 * s;
      gg = gg * (1 - s) + 0.75 * s;
      bb = bb * (1 - s) + 1.8 * s;
      c.r[i] = rr * 0.5;
      c.g[i] = gg * 0.5;
      c.b[i] = bb * 0.5;
      c.h[i] = 0.5 + (f - 0.5) * 0.4 + (cl - 0.5) * 0.3 - s * 0.2;
    }
  // Pojedyncze źdźbła: krótkie jasne i ciemne kreski w różnych kierunkach.
  for (let k = 0; k < 9000; k++) {
    const x0 = r() * SIZE;
    const y0 = r() * SIZE;
    const a = r() * Math.PI * 2;
    const len = 3 + r() * 7;
    const light = r() < 0.5 ? 0.09 : -0.09;
    for (let t = 0; t < len; t++) {
      const i =
        ((Math.round(y0 + Math.sin(a) * t) & (SIZE - 1)) * SIZE) +
        (Math.round(x0 + Math.cos(a) * t) & (SIZE - 1));
      c.r[i] += light * 0.6;
      c.g[i] += light;
      c.b[i] += light * 0.4;
      c.h[i] += light * 1.5;
    }
  }
  return c;
}

/** Duża, wspólna tekstura brudu: R plamy, G zacieki pionowe, B drobne przetarcia. */
function grime(seed: number): Canvas {
  const c = blank();
  const blotch = makeFbm(seed + 1, 2, 2, 6);
  const streaks = makeFbm(seed + 2, 40, 2, 4);
  const streakMask = makeFbm(seed + 3, 3, 2, 3);
  const scuff = makeFbm(seed + 4, 12, 12, 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      const i = y * SIZE + x;
      c.r[i] = smooth(0.48, 0.78, blotch(u, v));
      c.g[i] = smooth(0.52, 0.85, streaks(u, v)) * smooth(0.45, 0.7, streakMask(u, v));
      c.b[i] = smooth(0.6, 0.8, scuff(u, v));
      c.h[i] = 0.5;
    }
  return c;
}

function toTexture(c: Canvas, anisotropy: number): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    data[i * 4] = clamp01(c.r[i]) * 255;
    data[i * 4 + 1] = clamp01(c.g[i]) * 255;
    data[i * 4 + 2] = clamp01(c.b[i]) * 255;
    data[i * 4 + 3] = clamp01(c.h[i]) * 255;
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const generators: Record<Kind, (seed: number) => Canvas> = {
  plaster,
  paint,
  terrazzo,
  concrete,
  wood,
  paving,
  grass,
};

const vertexHead = /* glsl */ `
varying vec3 vIsPos;
varying vec3 vIsNrm;
uniform float uIsObject;
`;

const vertexBody = /* glsl */ `
{
  vec3 isS = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
  vec3 isWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vec3 isWorldN = mat3(modelMatrix) * (objectNormal / (isS * isS));
  vIsPos = mix(isWorld, transformed * isS, uIsObject);
  vIsNrm = mix(isWorldN, objectNormal / isS, uIsObject);
}
`;

const fragmentHead = /* glsl */ `
varying vec3 vIsPos;
varying vec3 vIsNrm;
uniform sampler2D uIsDetail;
uniform sampler2D uIsGrime;
uniform float uIsScale;
uniform float uIsAlbedo;
uniform float uIsBump;
uniform float uIsDirt;
uniform float uIsDrip;
uniform vec3 uIsDirtColor;
vec3 isPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;

const fragmentAlbedo = /* glsl */ `
float isHeight = 0.5;
{
  vec3 isN = normalize(vIsNrm);
  vec3 isW = pow(abs(isN), vec3(4.0));
  isW /= max(isW.x + isW.y + isW.z, 1e-4);
  vec3 isP = vIsPos * uIsScale;
  vec4 isD = texture2D(uIsDetail, isP.zy) * isW.x
           + texture2D(uIsDetail, isP.xz) * isW.y
           + texture2D(uIsDetail, isP.xy) * isW.z;
  // Brud w skali ~7 m, przesunięty, żeby nie pokrywał się z kaflem detalu.
  vec3 isG3 = vIsPos * 0.14 + vec3(0.37, 0.11, 0.73);
  vec4 isG = texture2D(uIsGrime, isG3.zy) * isW.x
           + texture2D(uIsGrime, isG3.xz) * isW.y
           + texture2D(uIsGrime, isG3.xy) * isW.z;
  diffuseColor.rgb *= mix(vec3(1.0), isD.rgb * 2.0, uIsAlbedo);
  float isVertical = 1.0 - isW.y;
  float isDirt = clamp(isG.r * uIsDirt + isG.g * uIsDrip * isVertical + isG.b * uIsDirt * 0.35, 0.0, 1.0);
  diffuseColor.rgb *= mix(vec3(1.0), uIsDirtColor, isDirt);
  isHeight = isD.a - isDirt * 0.08;
}
`;

const fragmentNormal = /* glsl */ `
{
  // Wysokość 0..1 to ok. 6 mm reliefu; pochodne w przestrzeni widoku dają nachylenie w metrach.
  vec2 isDH = vec2(dFdx(isHeight), dFdy(isHeight)) * uIsBump * 0.006;
  normal = isPerturb(-vViewPosition, normal, isDH, faceDirection);
}
`;

/**
 * Podpina detal pod materiały wnętrza. Zmienia tylko materiały z listy `surfaces`.
 * @param data materiały z JSON-a sceny (po identyfikatorze)
 * @param materials gotowe materiały Three.js (po identyfikatorze)
 */
export function applyInteriorSurfaces(
  data: Record<string, MaterialData>,
  materials: Map<string, THREE.Material>,
  anisotropy = 8,
): void {
  const textures = new Map<Kind, THREE.DataTexture>();
  const detail = (kind: Kind, seed: number) => {
    let texture = textures.get(kind);
    if (!texture) {
      texture = toTexture(generators[kind](seed), anisotropy);
      textures.set(kind, texture);
    }
    return texture;
  };
  let grimeTexture: THREE.DataTexture | undefined;

  let seed = 7;
  for (const [id, material] of materials) {
    const surface = surfaces[data[id]?.name ?? ''];
    if (!surface) continue;
    if (
      !(material instanceof THREE.MeshLambertMaterial) &&
      !(material instanceof THREE.MeshStandardMaterial)
    )
      continue;
    grimeTexture ??= toTexture(grime(99), anisotropy);
    if (surface.replaceMap !== undefined) {
      material.map = null;
      material.normalMap = null;
      material.color.setRGB(...surface.replaceMap);
    }
    const uniforms = {
      uIsDetail: { value: detail(surface.kind, (seed += 31)) },
      uIsGrime: { value: grimeTexture },
      uIsScale: { value: 1 / surface.tile },
      uIsAlbedo: { value: surface.albedo },
      uIsBump: { value: surface.bump },
      uIsDirt: { value: surface.dirt },
      uIsDrip: { value: surface.drip },
      uIsDirtColor: { value: new THREE.Vector3(...surface.dirtColor) },
      uIsObject: { value: surface.objectSpace ? 1 : 0 },
    };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + vertexHead)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertexBody);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + fragmentHead)
        .replace('#include <map_fragment>', '#include <map_fragment>\n' + fragmentAlbedo)
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + fragmentNormal,
        );
    };
    material.customProgramCacheKey = () => 'interior-surface';
    material.userData.interiorSurface = surface.kind;
    material.needsUpdate = true;
  }
}
