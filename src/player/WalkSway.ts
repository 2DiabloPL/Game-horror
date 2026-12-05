import { atmosphere } from '../effects/AtmosphereConfig';

export function walkSway(gait: number, blend: number, sprint: boolean) {
  const phase = gait * 0.5;
  const side = Math.sin(phase) * blend;
  const dip = (2 / Math.PI - Math.abs(Math.cos(phase))) * blend;
  return {
    side: side * (sprint ? atmosphere.sideSprint : atmosphere.sideWalk),
    roll: -side * (sprint ? atmosphere.rollSprint : atmosphere.rollWalk),
    bob: dip * (sprint ? atmosphere.bobSprint : atmosphere.bobWalk),
  };
}
