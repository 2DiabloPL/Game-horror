import type { SchoolRun } from './SchoolRun';

export const radioMessages = {
  flashlight: 'Weź latarkę z ławki obok.',
  exit: 'Wyjdź z sali i idź korytarzem do głównego wejścia. Sprawdź drzwi.',
  stairs:
    'Kieruj się do piwnicy. Tam znajduje się generator. Zejście jest obok sali 204.',
  descend: 'To tutaj. Zejdź po schodach do piwnicy.',
  basement:
    'Idź korytarzem w stronę sali 204. Na końcu skręć w lewo i wejdź do pomieszczenia technicznego.',
  fuel: 'Chwyć rurę przy Fuel Output na zbiorniku i podłącz ją do Fuel Input na agregacie.',
  wires:
    'Widzę, że przewody są rozłączone. Podłącz L1, N, PE i L2 do oznaczonych zacisków.',
  feed: 'Podłącz kabel siłowy. Wtyk A do agregatu, wtyk B do rozdzielni.',
  starter: 'Wszystko podłączone. Pociągnij szarpak dwa razy i uciekaj!',
  pullAgain: 'Jeszcze raz pociągnij szarpak.',
  return: 'Udaj się do portierni przy głównym wejściu. Tam odblokujesz drzwi.',
  terminal:
    'Tutaj jest też podgląd kamer. Na terminalu traf trzy razy w zielony sektor, żeby zwolnić rygiel.',
  unlock: 'Rygiel jest odblokowany. Wróć do głównego wejścia i otwórz drzwi.',
  leave: 'Drzwi są otwarte. Wyjdź na zewnątrz.',
  complete: 'Jesteś na zewnątrz. Udało się.',
} as const;

export type RadioCue = keyof typeof radioMessages;

export const routeObjectives: Partial<Record<RadioCue, string>> = {
  stairs: 'Znajdź zejście do piwnicy obok sali 204.',
  descend: 'Zejdź schodami do piwnicy.',
  basement: 'Znajdź agregat w pomieszczeniu technicznym.',
  return: 'Wróć na parter do portierni przy głównym wejściu.',
  terminal: 'Odblokuj główne drzwi na terminalu w portierni.',
};

export class RadioGuidance {
  private atStairs = false;
  private downstairs = false;
  private atGenerator = false;
  private atOffice = false;

  update(
    run: SchoolRun,
    place: {
      stairs: boolean;
      basement: boolean;
      generator: boolean;
      office: boolean;
    },
  ): RadioCue | null {
    switch (run.phase) {
      case 'night':
        return run.flashlightTaken ? 'exit' : 'flashlight';
      case 'generator':
        this.atStairs ||= place.stairs;
        this.downstairs ||= place.basement;
        this.atGenerator ||= place.generator;
        if (!run.fuelHoseConnected) {
          if (this.atGenerator) return 'fuel';
          if (this.downstairs) return 'basement';
          return this.atStairs ? 'descend' : 'stairs';
        }
        if (run.wireCount < 4) return 'wires';
        if (run.feedCount < 2) return 'feed';
        return run.readyPulls ? 'pullAgain' : 'starter';
      case 'terminal':
        this.atOffice ||= place.office;
        return this.atOffice ? 'terminal' : 'return';
      case 'escape':
        return run.doorOpen ? 'leave' : 'unlock';
      case 'complete':
        return 'complete';
      default:
        return null;
    }
  }
}
