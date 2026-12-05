# Potwór (noc) i nauczyciel (lekcja) — plan implementacji

**Goal:** Dodać `nauczyciel.glb` w miejscu nauczyciela w sali 204 (faza poranna) oraz `potwor_PS.glb` jako nocnego potwora, który goni gracza tylko, gdy ten na niego patrzy.

**Architecture:** Loader wczytuje dwa nowe GLB i oddaje je w `LoadedScene`. Nauczyciel podmienia model istniejącego węzła „Nauczyciel” (reszta logiki dnia/nocy w `SchoolPopulation` już działa). Potwór to przepisana `SchoolMonster` (model + mikser `Walking`/`Running`), a czysta logika (stożek widzenia, tryb) siedzi w `src/game/MonsterBrain.ts`, testowanej bez grafiki.

**Tech Stack:** TypeScript, three 0.187, `node:test` przez `tsx` (`npm test`), Vite.

**Spec (zatwierdzona w rozmowie 2026-12-05):**
- Nauczyciel: ten sam punkt w sali 204, `nauczyciel.glb`, animacja `Idle_4` zapętlona; widoczny tylko w fazie `morning` (w nocy znika, jak dotąd).
- Potwór: ukryty rano; pojawia się w nocy po wyjściu z sali (po błysku zjawy „Ghost”) w miejscu `Ghost`; znika po ucieczce i po restarcie.
- Zachowanie: gdy gracz go **widzi** (stożek ±35°, ≤ 25 m, brak ściany, to samo piętro) → `Running` w stronę gracza. Gdy nie widzi → stoi (`Walking` zatrzymane). Dotknięcie (< 1,0 m): ciemność 1 s, bicie serca, odepchnięcie o 7 m, cooldown 3 s. Bez śmierci i restartu.
- Poza zakresem: kompresja modeli, potwór na monitoringu, szukanie drogi po schodach.

## Global Constraints

- Modele kopiowane z `C:\Users\omosz\Desktop` do `public/assets/characters/` jako `teacher.glb` i `monster.glb`.
- Teksty dla gracza po polsku. Kod i styl zgodny z projektem (prettier: `.prettierrc.json`).
- Nie commitujemy: drzewo robocze zawiera niezacommitowane zmiany właściciela w tych samych plikach.
- Nie edytujemy `public/assets/school-campus.json` (generowany z Blendera).

## Review Focus

- Rano potwór jest ukryty nawet po wywołaniu `update` (tryb `hidden`).
- Po `complete` i po `reset()` potwór znika.
- Widoczny, ale > 25 m → stoi.
- Widoczny, ale na innym piętrze (|Δy| ≥ 2) → stoi (brak przenikania przez podłogę).
- Dokładnie na granicy kąta (35°) i dystansu (25 m) — zachowanie określone i przetestowane.
- Ściana między nimi → nie widać → stoi.
- Dotyk dwa razy pod rząd → drugi w cooldownie nie gasi światła.
- `NaN` w odległości/kącie → stoi, nie biegnie.

## Pliki

- Create: `src/game/MonsterBrain.ts`, `src/game/MonsterBrain.test.ts`
- Create: `public/assets/characters/teacher.glb`, `public/assets/characters/monster.glb` (kopie)
- Modify: `src/world/SceneLoader.ts` (wczytanie, `LoadedScene.monster`, podmiana modelu nauczyciela)
- Rewrite: `src/effects/SchoolMonster.ts`
- Modify: `src/effects/SchoolScares.ts` (spawn), `src/game/SchoolGame.ts` (aktualizacja, reset)

---

### Task 1: Logika potwora (czysta)

**Files:** Create `src/game/MonsterBrain.ts`, Test `src/game/MonsterBrain.test.ts`

**Interfaces — Produces:**
```ts
export const MONSTER_RANGE = 25;            // m
export const MONSTER_VIEW_HALF_ANGLE = THREE.MathUtils.degToRad(35);
export const MONSTER_TOUCH_DISTANCE = 1.0;  // m
export const MONSTER_PUSH_BACK = 7;         // m
export const MONSTER_DARK_SECONDS = 1.0;
export const MONSTER_TOUCH_COOLDOWN = 3;    // s
export type MonsterMode = 'hidden' | 'idle' | 'chase';
export function inViewCone(eye: THREE.Vector3, forward: THREE.Vector3,
  target: THREE.Vector3, halfAngle?: number, range?: number): boolean;
export function nextMonsterMode(i: { phase: SchoolPhase; spawned: boolean;
  seen: boolean; sameFloor: boolean }): MonsterMode;
```
`inViewCone`: prawda, gdy `0 < dystans ≤ range` i kąt między `forward` a kierunkiem do celu `≤ halfAngle` (włącznie); `NaN` w dowolnym argumencie → `false`. `nextMonsterMode`: `hidden` gdy `!spawned` lub faza ∈ {`morning`,`blackout`,`complete`}; `chase` gdy `seen && sameFloor`; inaczej `idle`.

- [ ] **Step 1: Napisz testy** w `MonsterBrain.test.ts` (importy z `.ts`, jak w `SchoolRun.test.ts`):
  - `inViewCone` — cel na wprost w 10 m → `true`; cel za plecami → `false`; kąt dokładnie 35° → `true`, 35,5° → `false`; dystans dokładnie 25 → `true`, 25,01 → `false`; cel w tym samym punkcie → `false`; `NaN` → `false`.
  - `nextMonsterMode` — `morning`/`blackout`/`complete` → `hidden` nawet przy `seen`; `spawned:false` → `hidden`; `night` + `seen` + `sameFloor` → `chase`; `seen` bez `sameFloor` → `idle`; `!seen` → `idle`; `generator`/`terminal`/`escape` zachowują się jak `night`.
- [ ] **Step 2:** `npx tsx --test src/game/MonsterBrain.test.ts` — oczekiwane: FAIL (brak modułu).
- [ ] **Step 3: Zaimplementuj** `MonsterBrain.ts` wg powyższych sygnatur.
- [ ] **Step 4:** ten sam test — PASS.

### Task 2: Wczytanie modeli (loader)

**Files:** Copy modeli; Modify `src/world/SceneLoader.ts`

**Interfaces — Produces:** `LoadedScene.monster: { model: THREE.Group; clips: THREE.AnimationClip[] }` (klipy `Walking`, `Running`). Węzeł o nazwie `Nauczyciel` dostaje model z `characters/teacher.glb`, a jego klip `Idle_4` jest przemianowany na `Talk` (czego `SchoolPopulation` już szuka dla roli `Teacher`).

- [ ] **Step 1:** skopiuj `Desktop\nauczyciel.glb` → `public/assets/characters/teacher.glb`, `Desktop\potwor_PS.glb` → `public/assets/characters/monster.glb`.
- [ ] **Step 2:** w `loadScene` wczytaj oba pliki obok `male/female` (komunikat postępu zaktualizuj) i dodaj `monster` do zwracanego `LoadedScene` (oraz do interfejsu).
- [ ] **Step 3:** w pętli węzłów: dla `node.name === 'Nauczyciel'` użyj modelu `teacher.glb` zamiast `node.character`; klipy przekaż jako kopie z nazwą `Talk`.
- [ ] **Step 4:** `npx tsc --noEmit` — bez błędów.

### Task 3: `SchoolMonster` z modelem i widzeniem

**Files:** Rewrite `src/effects/SchoolMonster.ts`

**Interfaces — Consumes:** `LoadedScene.monster` (Task 2), `inViewCone`, `nextMonsterMode`, stałe z Task 1, `SchoolWorld.activeSolids()`.
**Produces:**
```ts
export class SchoolMonster {
  constructor(world: SchoolWorld, scene: THREE.Scene);
  readonly object: THREE.Group;
  get visible(): boolean;
  spawn(position: THREE.Vector3): void;      // ustawia spawned=true
  hide(): void;
  update(dt: number, run: SchoolRun, eye: THREE.Vector3, forward: THREE.Vector3,
    feet: THREE.Vector3): 'touch' | null;
  pushBack(from: THREE.Vector3, distance?: number): void;
  reset(): void;
}
```
`update`: oblicza `seen` = `inViewCone(eye, forward, pierś potwora)` **i** brak przeszkody (raycast z `eye` do piersi/głowy przez `world.activeSolids()`, trafienie bliżej niż cel − 0,3 m = zasłonięty); `sameFloor` = `|Δy| < 2`; tryb z `nextMonsterMode`. `hidden` → `object.visible=false`. `chase` → klip `Running`, ruch poziomy 4,5 m/s w stronę gracza, obrót ku niemu; przy ścianie (raycast poziomy na kroku + 0,4 m) próbuje skrętów ±35° i ±70°, inaczej stoi; `idle` → klip `Walking` z `timeScale = 0` (poza kadrem cicho). Zwraca `'touch'`, gdy dystans poziomy < `MONSTER_TOUCH_DISTANCE` i minął cooldown (`MONSTER_TOUCH_COOLDOWN`, liczony wewnętrznie w czasie `dt`).

- [ ] **Step 1:** model dodany do `object` (kopia `clone` z SkeletonUtils jest niepotrzebna — jedno użycie); `SkinnedMesh.frustumCulled = false`; skala 1.
- [ ] **Step 2:** zaimplementuj `update` wg opisu. Zmiana klipu przez `crossFadeTo` (0,15 s).
- [ ] **Step 3:** `npx tsc --noEmit` — bez błędów.

### Task 4: Integracja w grze

**Files:** Modify `src/game/SchoolGame.ts`, `src/effects/SchoolScares.ts`

**Interfaces — Consumes:** `SchoolMonster` (Task 3).

- [ ] **Step 1:** `SchoolGame`: pole `readonly monster = new SchoolMonster(world, scene)`; w `update` (gdy `running`) po `scares.update()` wywołaj `monster.update(dt, this.run, this.head, forward)` (forward z `view.matrixWorld`, tak jak widok w VR). Wynik `'touch'` → `lights.forcedDarkUntil = elapsed + MONSTER_DARK_SECONDS`, dźwięk `heartbeat` (0.5) i `flicker`, `monster.pushBack(head)`. W `reset()` → `monster.reset()`.
- [ ] **Step 2:** `SchoolScares`: 1,2 s po `ghostOutageAt` (czyli gdy zjawa znika) wywołaj `game.monster.spawn(pozycja Ghost)`, raz na przebieg; w `reset()` wyzeruj flagę.
- [ ] **Step 3:** `npm test` i `npx tsc --noEmit` — wszystko zielone.

### Task 5: Weryfikacja w grze

- [ ] **Step 1:** `npm run dev`, otwórz http://localhost:5175 w przeglądarce.
- [ ] **Step 2:** rano: nauczyciel stoi w sali 204, widać `Idle_4`, patrzy w stronę klasy (jeśli tył do klasy — popraw obrót w loaderze o π).
- [ ] **Step 3:** noc: potwór pojawia się po wyjściu z sali, biegnie przy patrzeniu, staje przy odwróceniu wzroku; dotyk gasi światło i odpycha.
- [ ] **Step 4:** zrzuty ekranu nauczyciela i potwora; zapisz wynik w odpowiedzi.
