import { atmosphere } from '../effects/AtmosphereConfig';

/**
 * Kołysanie kamery przy chodzeniu w stylu Minecrafta. Kamera lekko pływa w bok
 * (raz na dwa kroki) i zanurza się przy każdym kroku: najniżej, gdy mija środek,
 * najwyżej przy największym wychyleniu w bok. `gait` rośnie z każdym krokiem,
 * `blend` 0..1 wygasza ruch przy zatrzymaniu. Zwraca przesunięcie w bok (m),
 * przechył (rad) i zmianę wysokości oczu (m).
 */
export function walkSway(gait: number, blend: number, sprint: boolean) {
  const phase = gait * 0.5;
  const side = Math.sin(phase) * blend;
  // Średnia z |cos| to 2/π, więc kamera waha się wokół normalnej wysokości oczu.
  const dip = (2 / Math.PI - Math.abs(Math.cos(phase))) * blend;
  return {
    side: side * (sprint ? atmosphere.sideSprint : atmosphere.sideWalk),
    roll: -side * (sprint ? atmosphere.rollSprint : atmosphere.rollWalk),
    bob: dip * (sprint ? atmosphere.bobSprint : atmosphere.bobWalk),
  };
}
