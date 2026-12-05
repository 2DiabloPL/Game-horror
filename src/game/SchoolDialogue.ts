import type { RadioCue } from './RadioGuidance';

export type Speaker = 'TK' | 'Gracz';
export interface VoiceLine {
  speaker: Speaker;
  text: string;
  file?: string;
}

const lines = {
  greeting: ['TK', 'Halo, halo, słyszysz mnie? Jesteś tam? Halo, halo.'],
  pickupPlayer: ['Gracz', 'Kto tam? Co tu się dzieje?'],
  pickupTK: ['TK', 'Uciekaj ze szkoły!'],
  emptyPlayer: ['Gracz', 'Co tu się stało? Dlaczego nikogo nie ma?'],
  lockedPlayer: ['Gracz', 'Drzwi są zamknięte. Co zrobić?'],
  lockedTK: [
    'TK',
    'Wygląda na to, że nie ma prądu. Generator wysiadł. O dziwo kamery nadal działają. Muszą mieć zapasową baterię.',
  ],
  ghostPlayer: ['Gracz', 'Uważaj. Coś chyba jest w szkole.'],
  ghostTK: ['TK', 'Jak to coś?'],
  ghostReply: ['Gracz', 'Przypomina człowieka, ale jest coś z nim nie tak.'],
  stairsPlayer: ['Gracz', 'Nie mogę otworzyć drzwi.'],
  stairsTK: ['TK', 'Nikt ich nie otwierał od wielu lat, pewnie są zardzewiałe. W sali nr 12 znajduje się WD-09, powinno pomóc.'],
  generatorPlayer: ['Gracz', 'Co mam tu robić?'],
  generatorTK: ['TK', 'Widzę, że kable są porozłączane, połącz je. Następnie musisz podłączyć generator ze zbiornikiem z paliwem. I na końcu wajchę przekręć i UCIEKAJ!!!'],
  poweredPlayer: ['Gracz', 'Drzwi są nadal zamknięte.'],
  monsterHeardPlayer: ['Gracz', 'Nie jestem sam.'],
  monsterSeenTK: ['TK', 'Uciekaj, to jakiś potwór!'],
} as const satisfies Record<string, readonly [Speaker, string]>;

const scenes = {
  greeting: ['greeting'],
  pickup: ['pickupPlayer', 'pickupTK'],
  hallway: ['emptyPlayer'],
  locked: ['lockedPlayer', 'lockedTK'],
  ghost: ['ghostPlayer', 'ghostTK', 'ghostReply'],
  stairs: ['stairsPlayer', 'stairsTK'],
  generator: ['generatorPlayer', 'generatorTK'],
  powered: ['poweredPlayer'],
  monsterHeard: ['monsterHeardPlayer'],
  monsterSeen: ['monsterSeenTK'],
} as const satisfies Record<string, readonly (keyof typeof lines)[]>;

export type DialogueScene = keyof typeof scenes;

const tkRecordings: Partial<Record<keyof typeof lines, number>> = {
  greeting: 1,
  pickupTK: 2,
  lockedTK: 3,
  ghostTK: 5,
  stairsTK: 6,
  generatorTK: 7,
};

const playerRecordings: Partial<Record<keyof typeof lines, number>> = {
  pickupPlayer: 1, emptyPlayer: 2, lockedPlayer: 3, ghostPlayer: 4,
  ghostReply: 5, stairsPlayer: 6, generatorPlayer: 7, poweredPlayer: 8,
};

export function dialogueLines(scene: DialogueScene): VoiceLine[] {
  return scenes[scene].map((id) => {
    const [speaker, text] = lines[id];
    return {
      speaker,
      text,
      file: id === 'generatorTK' ? 'audio/tk/mateusz.mp3'
        : id === 'monsterSeenTK' ? 'audio/tk/uciekaj-potwor.mp3'
        : id === 'monsterHeardPlayer' ? 'audio/player/nie_jestem_sam.mp3'
        : id in playerRecordings
        ? `audio/player/vc${playerRecordings[id]}.mp3`
        : id in tkRecordings
        ? `audio/tk/vc${tkRecordings[id]}.mp3`
        : undefined,
    };
  });
}

export function guidanceLine(cue: RadioCue): VoiceLine | null {
  if (cue === 'stairs') return {
    speaker: 'TK',
    text: 'Kieruj się do piwnicy, tam znajduje się generator, wejście jest przy sali 12.',
    file: 'audio/tk/vc4.mp3',
  };
  if (cue === 'return') return {
    speaker: 'TK',
    text: 'Udaj się do portierni, tam otwórz drzwi.',
    file: 'audio/tk/vc8.mp3',
  };
  return null;
}
