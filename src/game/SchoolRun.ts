/** Reguły gry. Ten plik nie zna grafiki, kontrolerów ani dźwięku. */
export type SchoolPhase =
  | 'drive'
  | 'walk'
  | 'morning'
  | 'blackout'
  | 'night'
  | 'exit'
  | 'wd09'
  | 'chase'
  | 'hatch'
  | 'generator'
  | 'portiernia'
  | 'escape'
  | 'complete';
export type StarterResult = 'ignored' | 'not-ready' | 'started';

export class SchoolRun {
  phase: SchoolPhase = 'drive';
  phoneRead = false;
  radioTaken = false;
  wd09Taken = false;
  hatchSprayed = false;
  flashlightTaken = false;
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
    return this.wireCount === 4 && this.feedCount === 2;
  }
  /** Prąd w budynku pojawia się dopiero po starcie agregatu. */
  get powered() {
    return this.phase === 'portiernia' || this.phase === 'escape' || this.phase === 'complete';
  }

  get objective(): string {
    switch (this.phase) {
      case 'drive':
        return 'Poniedziałek, 07:41. Jedziesz do IX LO w Gdańsku.';
      case 'walk':
        return 'Wyjdź z auta i wejdź do szkoły przez drzwi na prąd.';
      case 'morning':
        return this.phoneRead
          ? 'Dwie matmy na start. Idź do sali 204 i usiądź w swojej ławce.'
          : 'Sprawdź dzienniczek w telefonie (T).';
      case 'blackout':
        return '…';
      case 'night':
        return 'Ciemno. Ktoś mówi przez krótkofalówkę. Podnieś ją z podłogi.';
      case 'exit':
        return 'Idź do głównego wyjścia. Sprawdź, czy drzwi się otwierają.';
      case 'wd09':
        return 'Wróć do sali 204 i weź WD-09 ze skrzynki.';
      case 'chase':
        return 'Coś idzie korytarzem. Uciekaj do włazu w piwnicy!';
      case 'hatch':
        return 'Spryskaj zardzewiały mechanizm włazu WD-09.';
      case 'generator':
        if (this.wireCount < 4)
          return 'W piwnicy: połącz przewody L1, N, PE i L2 z pasującymi zaciskami.';
        if (this.feedCount < 2)
          return 'Podłącz kabel siłowy: A do agregatu, B do rozdzielni.';
        return 'Przeciągnij wajchę agregatu.';
      case 'portiernia':
        return 'Prąd wrócił. Idź na portiernię i naciśnij przycisk otwierający drzwi.';
      case 'escape':
        return this.doorOpen
          ? 'Drzwi otwarte. Uciekaj do samochodu przed szkołą!'
          : 'Otwórz główne drzwi przyciskiem na portierni.';
      case 'complete':
        return 'Udało się. Wyjeżdżasz z Gdańska.';
    }
  }

  /** Koniec jazdy samochodem — gracz wysiada przed szkołą. */
  arrive(): boolean {
    if (this.phase !== 'drive') return false;
    this.phase = 'walk';
    return true;
  }

  /** Przejście przez elektryczne drzwi do środka. */
  enterSchool(): boolean {
    if (this.phase !== 'walk') return false;
    this.phase = 'morning';
    return true;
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
    // W ciemności telefon zastępuje latarkę.
    this.flashlightTaken = true;
    return true;
  }

  takeRadio(): boolean {
    if (this.phase !== 'night') return false;
    this.phase = 'exit';
    this.radioTaken = true;
    return true;
  }

  discoverExit(): boolean {
    if (this.phase !== 'exit' || !this.radioTaken) return false;
    this.phase = 'wd09';
    return true;
  }

  takeWd09(): boolean {
    if (this.phase !== 'wd09') return false;
    this.phase = 'chase';
    this.wd09Taken = true;
    return true;
  }

  hideFromChase(): boolean {
    if (this.phase !== 'chase') return false;
    this.phase = 'hatch';
    return true;
  }

  sprayHatch(): boolean {
    if (this.phase !== 'hatch' || !this.wd09Taken || this.hatchSprayed) return false;
    this.hatchSprayed = true;
    return true;
  }

  openHatch(): boolean {
    if (this.phase !== 'hatch' || !this.hatchSprayed) return false;
    this.phase = 'generator';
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
    this.phase = 'portiernia';
    return 'started';
  }

  /** Przycisk w portierni otwiera główne drzwi. */
  pressButton(): boolean {
    if (this.phase !== 'portiernia' || this.doorOpen) return false;
    this.phase = 'escape';
    this.doorOpen = true;
    return true;
  }

  leave(): boolean {
    if (this.phase !== 'escape' || !this.doorOpen) return false;
    this.phase = 'complete';
    return true;
  }
}
