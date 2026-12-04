import { radioMessages, type RadioCue } from './RadioGuidance';

export type Speaker = 'TK' | 'Gracz';
export interface VoiceLine {
  speaker: Speaker;
  text: string;
  file?: string;
}

const lines = {
  greeting: ['TK', 'Halo, halo. Słyszysz mnie? Jesteś tam? Halo?'],
  pickupPlayer: ['Gracz', 'Kto tam? Co tu się dzieje?'],
  pickupTK: ['TK', 'Uciekaj ze szkoły!'],
  emptyPlayer: ['Gracz', 'Co tu się stało? Dlaczego nikogo nie ma?'],
  emptyTK: ['TK', 'W gazecie piszą, że podczas lekcji był wybuch chemiczny.'],
  lockedPlayer: ['Gracz', 'Drzwi są zamknięte. Co zrobić?'],
  lockedTK: [
    'TK',
    'Wygląda na to, że nie ma prądu. Generator wysiadł. O dziwo kamery wciąż działają. Muszą mieć zapasową baterię.',
  ],
  camerasPlayer: ['Gracz', 'Masz dostęp do kamer?'],
  silence: ['TK', '…'],
  ghostPlayer: ['Gracz', 'Uważaj. Coś chyba jest w szkole.'],
  ghostTK: ['TK', 'Jak to coś?'],
  ghostReply: ['Gracz', 'Przypomina człowieka, ale jest coś z nim nie tak.'],
  stairsPlayer: ['Gracz', 'To tędy mam zejść do piwnicy?'],
  stairsTK: ['TK', 'Tak. Nikt tu nie schodził od lat. Uważaj pod nogi.'],
  generatorPlayer: ['Gracz', 'Co mam tu robić?'],
  poweredPlayer: ['Gracz', 'Agregat działa, ale drzwi nadal są zamknięte.'],
  whoPlayer: ['Gracz', 'Kim ty jesteś?'],
  whoTK: ['TK', 'Kiedyś uczyłem w tej szkole. Ale to było dawno.'],
  whyPlayer: ['Gracz', 'A reszta? Dlaczego nikogo nie ma?'],
  whyTK: ['TK', 'Wszyscy uciekli, ale ty spałeś.'],
  monsterPlayer: ['Gracz', 'Czym jest ten potwór?'],
  monsterTK: ['TK', 'Wybuch chemiczny musiał to coś stworzyć.'],
  monsterWarning: ['TK', 'Lepiej się do niego nie zbliżaj.'],
} as const satisfies Record<string, readonly [Speaker, string]>;

const scenes = {
  greeting: ['greeting'],
  pickup: ['pickupPlayer', 'pickupTK'],
  hallway: ['emptyPlayer', 'emptyTK'],
  locked: ['lockedPlayer', 'lockedTK', 'camerasPlayer', 'silence'],
  ghost: ['ghostPlayer', 'ghostTK', 'ghostReply'],
  stairs: ['stairsPlayer', 'stairsTK'],
  generator: ['generatorPlayer'],
  powered: ['poweredPlayer'],
  who: ['whoPlayer', 'whoTK'],
  why: ['whyPlayer', 'whyTK'],
  monster: ['monsterPlayer', 'monsterTK', 'monsterWarning'],
} as const satisfies Record<string, readonly (keyof typeof lines)[]>;

export type DialogueScene = keyof typeof scenes;

export function dialogueLines(scene: DialogueScene): VoiceLine[] {
  return scenes[scene].map((id) => {
    const [speaker, text] = lines[id];
    return {
      speaker,
      text,
      file: id === 'silence' ? undefined : `audio/dialogue/${id}.wav`,
    };
  });
}

export function guidanceLine(cue: RadioCue): VoiceLine {
  return {
    speaker: 'TK',
    text: radioMessages[cue],
    file: `audio/radio/${cue}.wav`,
  };
}
