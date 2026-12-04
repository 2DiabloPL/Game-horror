import type { SchoolItem } from './SchoolItem';
export type CableItem = SchoolItem & { kind: 'wire' | 'feed' | 'fuelHose' };
export const isCable = (item: SchoolItem | null | undefined): item is CableItem =>
  !!item && ['wire', 'feed', 'fuelHose'].includes(item.kind);
export const socketKind = (plug: SchoolItem) =>
  plug.kind === 'fuelHose' ? 'fuelInlet' : plug.kind;
export const cableLength = (plug: SchoolItem) =>
  plug.kind === 'fuelHose' ? 9 : plug.kind === 'feed' ? 5 : 2.6;
export const matchesSocket = (plug: SchoolItem, socket: SchoolItem) =>
  socket.socket &&
  socket.kind === socketKind(plug) &&
  (plug.kind === 'fuelHose' || plug.index === socket.index);
