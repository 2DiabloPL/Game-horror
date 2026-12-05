/** Reguły gry. Ten plik nie zna grafiki, kontrolerów ani dźwięku. */
export type SchoolPhase =
  'morning' | 'blackout' | 'night' | 'generator' | 'terminal' | 'escape' | 'complete';
export type StarterResult = 'ignored' | 'not-ready' | 'cough' | 'started';

export class SchoolRun {
  phase: SchoolPhase = 'morning';
  phoneRead = false;
  flashlightTaken = false;
  fuelHoseConnected = false;
  readyPulls = 0;
  hackStreak = 0;
  doorOpen = false;
  basementDoorInvestigated = false;
  private oiledGears = new Set<number>();
  private wires = new Set<number>();
  private feeds = new Set<number>([0]);

  isGearOiled(index: number) { return this.oiledGears.has(index); }
  get oiledGearCount() { return this.oiledGears.size; }
  get basementDoorUnlocked() { return this.oiledGears.size === 6; }
  oilGear(index: number): boolean {
    if (this.phase !== 'generator' || !Number.isInteger(index) || index < 0 || index >= 6 || this.oiledGears.has(index)) return false;
    this.oiledGears.add(index);
    return true;
  }

  get wireCount() {
    return this.wires.size;
  }
  get feedCount() {
    return this.feeds.size;
  }
  get ready() {
    return this.fuelHoseConnected && this.wireCount === 4 && this.feedCount === 2;
  }
  get powered() {
    return ['terminal', 'escape', 'complete'].includes(this.phase);
  }
  get hackCenter() {
    return [70, 215, 325][this.hackStreak] ?? 325;
  }

  get objective(): string {
    switch (this.phase) {
      case 'morning':
        return this.phoneRead
          ? 'Znajdź salę 9 na parterze. Usiądź przy oznaczonej ławce.'
          : 'Sprawdź plan lekcji w telefonie.';
      case 'blackout':
        return 'Kreda. Zegar. Piąta lekcja…';
      case 'night':
        return this.flashlightTaken
          ? 'Sprawdź główne wyjście na parterze.'
          : 'Weź latarkę z biurka nauczyciela.';
      case 'generator':
        if (!this.basementDoorUnlocked && !this.basementDoorInvestigated) return 'Sprawdź stalowe drzwi w piwnicy.';
        if (!this.basementDoorUnlocked) return `Znajdź WD-09 w sali 12 i nasmaruj koła drzwi w piwnicy (${this.oiledGearCount}/6).`;
        if (!this.fuelHoseConnected)
          return 'Przeciągnij rurę od Fuel Output na zbiorniku do Fuel Input na agregacie.';
        if (this.wireCount < 4)
          return 'Połącz przewody L1, N, PE i L2 z pasującymi zaciskami.';
        if (this.feedCount < 2)
          return 'Podepnij wtyk B kabla siłowego do rozdzielni.';
        return 'Uruchom agregat: poci\u0105gnij d\u017awigni\u0119 Generator Lever.';
      case 'terminal':
        return 'Zhakuj terminal na biurku w portierni.';
      case 'escape':
        return this.doorOpen
          ? 'Wyjdź na zewnątrz przez główne drzwi.'
          : 'Użyj dźwigni w portierni, aby otworzyć wyjście.';
      case 'complete':
        return 'Jesteś na zewnątrz. Ucieczka udana.';
    }
  }

  readPhone(): boolean {
    if (this.phase !== 'morning') return false;
    this.phoneRead = true;
    return true;
  }

  sit(): boolean {
    if (this.phase !== 'morning' || !this.phoneRead) return false;
    this.phase = 'blackout';
    return true;
  }

  wake(): boolean {
    if (this.phase !== 'blackout') return false;
    this.phase = 'night';
    return true;
  }

  takeFlashlight(): boolean {
    if (this.phase !== 'night') return false;
    this.flashlightTaken = true;
    return true;
  }

  discoverExit(): boolean {
    if (this.phase !== 'night' || !this.flashlightTaken) return false;
    this.phase = 'generator';
    return true;
  }

  connectFuelHose(): boolean {
    if (this.phase !== 'generator' || this.fuelHoseConnected) return false;
    this.fuelHoseConnected = true;
    return true;
  }

  connectWire(wire: number, socket: number): boolean {
    if (this.phase !== 'generator' || !Number.isInteger(wire) || wire < 0 || wire > 3)
      return false;
    if (wire !== socket || this.wires.has(wire)) return false;
    this.wires.add(wire);
    return true;
  }

  connectFeed(plug: number, socket: number): boolean {
    if (this.phase !== 'generator' || !Number.isInteger(plug) || plug < 0 || plug > 1)
      return false;
    if (plug !== socket || this.feeds.has(plug)) return false;
    this.feeds.add(plug);
    return true;
  }

  pull(speed: number, distance: number): StarterResult {
    if (this.phase !== 'generator' || ![speed, distance].every(Number.isFinite))
      return 'ignored';
    if (speed < 1.8 || distance < 0.35) return 'ignored';
    if (!this.ready) return 'not-ready';
    this.readyPulls++;
    this.phase = 'terminal';
    return 'started';
  }

  hack(angle: number): boolean {
    if (this.phase !== 'terminal') return false;
    const difference = Number.isFinite(angle)
      ? ((((angle - this.hackCenter + 540) % 360) + 360) % 360) - 180
      : 180;
    if (Math.abs(difference) > 22.5) {
      this.hackStreak = 0;
      return false;
    }
    this.hackStreak++;
    if (this.hackStreak === 3) this.phase = 'escape';
    return true;
  }

  openDoor(): boolean {
    if (this.phase !== 'escape' || this.doorOpen) return false;
    this.doorOpen = true;
    return true;
  }

  leave(): boolean {
    if (this.phase !== 'escape' || !this.doorOpen) return false;
    this.phase = 'complete';
    return true;
  }
}
