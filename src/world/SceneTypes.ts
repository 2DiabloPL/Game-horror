/** Neutralny format sceny. Identyfikatory są tekstem — Unity używa też liczb 64-bitowych. */
export type VectorData = [number, number, number];
export type QuaternionData = [number, number, number, number];
export type ColorData = { r: number; g: number; b: number; a?: number };
export type AttributeData = { offset: number; length: number };
export interface GeometryData {
  name: string;
  position: AttributeData;
  normal: AttributeData | null;
  uv: AttributeData | null;
  index: AttributeData;
  groups: { start: number; count: number; materialIndex: number }[];
}
export interface MaterialData {
  name: string;
  color: number[];
  emissive: number[];
  metalness: number;
  roughness: number;
  map: string | null;
  normalMap: string | null;
  repeat: number[];
  transparent: boolean;
}
export interface SceneNode {
  slidingDoor?: {
    pivot: string;
    slideObject?: string;
    translation: VectorData;
    approach: VectorData;
    angle: number;
    range: number;
    slideDuration: number;
    turnDuration: number;
  };
  classroomDoor?: boolean;
  swingAngle?: number;
  exitLeaf?: boolean;
  id: string;
  name: string;
  parent: string;
  position: VectorData;
  rotation: QuaternionData;
  scale: VectorData;
  active: boolean;
  baseline?: { position: VectorData; rotation: QuaternionData; active: boolean };
  geometry?: string;
  meshCollider?: string;
  primitive?: string;
  render?: boolean;
  materials?: (string | null)[];
  model?: string;
  modelMesh?: string;
  modelMaterial?: string | null;
  character?: string;
  actor?: { role: string; patrol: boolean; pathEnd: VectorData };
  colliders?: {
    center: VectorData;
    size: VectorData;
    trigger: boolean;
    enabled: boolean;
  }[];
  text?: {
    text: string;
    size: number;
    fontSize: number;
    color: ColorData;
    anchor: number;
  };
  light?: {
    type: number;
    color: ColorData;
    intensity: number;
    range: number;
    angle: number;
  };
}
export interface ItemData {
  id: string;
  Kind: number;
  Index: number;
  Socket: number;
  Prompt: string;
  HomePosition: { x: number; y: number; z: number };
  Anchor: { x: number; y: number; z: number };
  Spout: string;
  Indicator: string;
  Line: string;
}
export interface CampusData {
  props: Record<string, string[]>;
  nodes: SceneNode[];
  geometries: Record<string, GeometryData>;
  materials: Record<string, MaterialData>;
  director: Record<string, string | string[] | number>;
  items: ItemData[];
  actors: string[];
  securityCameras?: {
    name: string;
    position: VectorData;
    rotation: QuaternionData;
    fov: number;
    floor: number;
  }[];
  floorMaps?: [number, number, number, number][][];
  equipmentModels?: Partial<Record<'radio' | 'flashlight', string>>;
  audio: Record<string, string>;
  report: {
    missingAssets: string[];
    building?: {
      source: string;
      sha256: string;
      meshes: string[];
      units: string;
      glb: string;
      floors: number[];
      appliedAnnotationIds?: string[];
      stepProxy?: boolean;
    };
  };
}
export interface PropMeshData {
  name: string;
  position: number[];
  normal: number[];
  uv: number[];
}
