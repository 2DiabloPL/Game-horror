/** Reguły gry. Ten plik nie zna grafiki, kontrolerów ani dźwięku. */
export type SchoolPhase =
  'morning' | 'blackout' | 'night' | 'generator' | 'terminal' | 'escape' | 'complete';
export type StarterResult = 'ignored' | 'not-ready' | 'cough' | 'started';

export class SchoolRun {
  phase: SchoolPhase = 'morning';
  phoneRead = false;
  flashlightTaken = false;
  fuel = 0;
  readyPulls = 0;
  hackStreak = 0;
  doorOpen = false;
  private wires = new Set<number>();
  private feeds = new Set<number>();

  get wireCount() {
    return this.wires.size;
  }
  get feedCount() {
    return this.feeds.size;
  }
  get ready() {
    return this.fuel >= 0.9999 && this.wireCount === 4 && this.feedCount === 2;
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
          ? 'Znajdź salę 204 na parterze. Usiądź przy oznaczonej ławce.'
          : 'Sprawdź plan lekcji w telefonie.';
      case 'blackout':
        return 'Kreda. Zegar. Piąta lekcja…';
      case 'night':
        return this.flashlightTaken
          ? 'Sprawdź główne wyjście na parterze.'
          : 'Weź latarkę z ławki obok.';
      case 'generator':
        if (this.fuel < 0.9999)
          return 'Zdejmij korek i wlej paliwo do agregatu w pomieszczeniu technicznym.';
        if (this.wireCount < 4)
          return 'Połącz przewody L1, N, PE i L2 z pasującymi zaciskami.';
        if (this.feedCount < 2)
          return 'Podepnij kabel siłowy: A do agregatu, B do rozdzielni.';
        return this.readyPulls === 0
          ? 'Uruchom agregat: pociągnij szarpak dwa razy.'
          : 'Jeszcze raz pociągnij szarpak.';
      case 'terminal':
        return 'Wróć do dyżurki na parterze i odblokuj terminal.';
      case 'escape':
        return this.doorOpen
          ? 'Wyjdź na zewnątrz przez główne drzwi.'
          : 'Otwórz główne drzwi. Rygiel jest odblokowany.';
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

  pour(seconds: number, distance: number, angle: number, capOpen: boolean): boolean {
    if (this.phase !== 'generator' || !capOpen || this.fuel >= 1) return false;
    if (![seconds, distance, angle].every(Number.isFinite)) return false;
    if (seconds <= 0 || distance < 0 || distance > 0.15 || angle <= 60) return false;
    this.fuel = Math.min(1, this.fuel + seconds / 3.5);
    if (this.fuel > 0.99999) this.fuel = 1;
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
    if (this.readyPulls === 1) return 'cough';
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
