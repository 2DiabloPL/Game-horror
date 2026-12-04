export function generatorGain(powered: boolean, inRoom: boolean): number {
  return powered && inRoom ? 0.7 : 0;
}
