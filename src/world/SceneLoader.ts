import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { WorldLabel } from '../ui/WorldLabel';
import { createPropMeshes } from './PropModels';
import { applyLayout, fetchLayout } from './LayoutOverrides';
import { atmosphere } from '../effects/AtmosphereConfig';
import { applyInteriorSurfaces } from './InteriorSurfaces';
import type { CampusData, GeometryData, MaterialData, SceneNode } from './SceneTypes';

export interface LoadedScene {
  data: CampusData;
  root: THREE.Group;
  objects: Map<string, THREE.Object3D>;
  colliders: THREE.Mesh[];
  labels: Map<string, WorldLabel>;
  characters: { node: SceneNode; object: THREE.Object3D; clips: THREE.AnimationClip[] }[];
  lights: Map<string, THREE.Light>;
  equipment?: Map<string, THREE.Group>;
  /** Model nocnego potwora; animacje `Walking` i `Running`. */
  monster: { model: THREE.Group; clips: THREE.AnimationClip[] };
}

/** Węzeł sceny, którego model podmieniamy na własny (nazwa → plik). */
const characterOverrides: Record<string, string> = {
  Nauczyciel: 'characters/teacher.glb',
};

async function readJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Nie można wczytać ${url}: ${response.status}`);
  return response.json() as Promise<T>;
}

/** Ładowanie jest jednorazowe. Reszta gry otrzymuje zwykłe obiekty Three.js. */
export async function loadScene(
  onProgress: (message: string) => void,
): Promise<LoadedScene> {
  onProgress('Odczyt sceny i geometrii szkoły…');
  const [data, geometryResponse] = await Promise.all([
    readJson<CampusData>('/assets/school-campus.json'),
    fetch('/assets/school-geometry.bin'),
  ]);
  if (!geometryResponse.ok) throw new Error('Brak pliku geometry.bin');
  applyLayout(data, await fetchLayout());
  const buffer = await geometryResponse.arrayBuffer();
  const geometries = new Map<string, THREE.BufferGeometry>();
  for (const [id, geometry] of Object.entries(data.geometries))
    geometries.set(id, readGeometry(geometry, buffer));
  const textures = new THREE.TextureLoader();
  const materials = new Map<string, THREE.Material>();
  for (const [id, material] of Object.entries(data.materials))
    materials.set(id, readMaterial(material, textures));
  applyInteriorSurfaces(data.materials, materials);
  const fallback = new THREE.MeshStandardMaterial({
    color: '#8b9490',
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const root = new THREE.Group();
  const objects = new Map<string, THREE.Object3D>();
  const labels = new Map<string, WorldLabel>();
  const lights = new Map<string, THREE.Light>();
  const colliders: THREE.Mesh[] = [];
  const characters: LoadedScene['characters'] = [];
  const gltfLoader = new GLTFLoader();
  const characterModels = new Map<string, GLTF>();
  const equipment = new Map<string, THREE.Group>(
    await Promise.all(
      Object.entries(data.equipmentModels ?? {}).map(async ([kind, path]) => {
        const model = await gltfLoader.loadAsync('/assets/' + path);
        return [kind, model.scene] as const;
      }),
    ),
  );
  equipment.set('wd09', (await gltfLoader.loadAsync('/assets/wd09.glb')).scene);
  onProgress('Wczytywanie postaci, nauczyciela i potwora…');
  for (const path of [
    'characters/male.glb',
    'characters/female.glb',
    ...Object.values(characterOverrides),
  ]) {
    characterModels.set(path, await gltfLoader.loadAsync('/assets/' + path));
  }
  const monsterGltf = await gltfLoader.loadAsync('/assets/characters/monster.glb');
  const monster = { model: monsterGltf.scene, clips: monsterGltf.animations };

  for (const node of data.nodes) {
    const object = new THREE.Group();
    object.name = node.name;
    object.userData.sourceId = node.id;
    object.position.fromArray(node.position);
    object.quaternion.fromArray(node.rotation);
    object.scale.fromArray(node.scale);
    object.visible = node.active;
    objects.set(node.id, object);

    const nodeMaterials = (node.materials ?? []).map((id) =>
      id ? (materials.get(id) ?? fallback) : fallback,
    );
    const material =
      nodeMaterials.length > 1
        ? nodeMaterials
        : (nodeMaterials[0] ?? materials.get(node.modelMaterial ?? '') ?? fallback);
    if ((node.geometry || node.primitive) && node.render !== false && !node.text) {
      const geometry = node.geometry
        ? geometries.get(node.geometry)
        : primitiveGeometry(node.primitive!);
      if (geometry) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = /Door|Chair|Desk|Generator|Walls|Pillar|Shelf|Drawer|Stairs|Radiator|Roof|Floor/i.test(node.name);
        mesh.receiveShadow = /Floor|Ground|Walls|Door|Pillar|Shelf|Drawer|Stairs|Desk|Chair|Radiator/i.test(node.name);
        object.add(mesh);
      }
    }
    if (node.model && node.render !== false) {
      const sourceMeshes = data.props[node.model];
      if (!sourceMeshes) throw new Error('Brak przekonwertowanego modelu: ' + node.model);
      object.add(...createPropMeshes(node, sourceMeshes, geometries, material));
    }
    if (node.character) {
      const override = characterOverrides[node.name];
      const model = characterModels.get(override ?? node.character)!;
      const character = clone(model.scene);
      object.add(character);
      // Własny model ma jeden klip (np. Idle_4); gra szuka klipu roli, tu: Talk.
      const clips = override
        ? model.animations.slice(0, 1).map((clip) => {
            const copy = clip.clone();
            copy.name = 'Talk';
            return copy;
          })
        : model.animations;
      characters.push({ node, object, clips });
    }
    if (node.text) {
      const color = new THREE.Color()
        .setRGB(node.text.color.r, node.text.color.g, node.text.color.b)
        .getStyle();
      const label = new WorldLabel(node.text.text, node.text.size, color, true);
      labels.set(node.id, label);
      object.add(label.mesh);
    }
    if (node.light) {
      const source = node.light;
      const color = new THREE.Color().setRGB(
        source.color.r,
        source.color.g,
        source.color.b,
      );
      const light =
        source.type === 1
          ? new THREE.DirectionalLight(color, source.intensity)
          : source.type === 0
            ? new THREE.SpotLight(
                color,
                source.intensity * 5,
                source.range,
                THREE.MathUtils.degToRad(source.angle / 2),
                0.3,
                1.5,
              )
            : new THREE.PointLight(color, source.intensity * 4, source.range, 1.5);
      if (light instanceof THREE.SpotLight || light instanceof THREE.DirectionalLight) {
        const target = new THREE.Object3D();
        target.position.z = -1;
        object.add(target);
        light.target = target;
      }
      object.add(light);
      lights.set(node.id, light);
    }
    for (const collider of node.colliders ?? []) {
      if (collider.trigger || !collider.enabled) continue;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...collider.size), fallback);
      mesh.position.fromArray(collider.center);
      mesh.visible = false;
      mesh.userData.colliderOwner = object;
      object.add(mesh);
      colliders.push(mesh);
    }
    if (node.meshCollider) {
      const geometry = geometries.get(node.meshCollider)!;
      if (!geometry.boundsTree) geometry.boundsTree = new MeshBVH(geometry);
      const mesh = new THREE.Mesh(geometry, fallback);
      mesh.raycast = acceleratedRaycast;
      mesh.visible = false;
      mesh.userData.colliderOwner = object;
      object.add(mesh);
      colliders.push(mesh);
      // Desk surfaces are thin enough to fall between the player's collision rays.
      // A solid bounding box keeps the whole desk from being walked through.
      if (/^School Assets \/ (Student Desk|Teachers Desk|Ławka)(?:\.\d+)?$/i.test(node.name)) {
        geometry.computeBoundingBox();
        const bounds = geometry.boundingBox;
        if (bounds && !bounds.isEmpty()) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(...bounds.getSize(new THREE.Vector3()).toArray()), fallback);
          box.position.copy(bounds.getCenter(new THREE.Vector3()));
          box.visible = false;
          box.userData.colliderOwner = object;
          object.add(box);
          colliders.push(box);
        }
      }
    }
  }
  for (const node of data.nodes) {
    const object = objects.get(node.id)!;
    const parent = objects.get(node.parent);
    (parent ?? root).add(object);
  }
  root.updateMatrixWorld(true);
  onProgress('Szkoła gotowa.');
  return { data, root, objects, colliders, labels, characters, lights, equipment, monster };
}

export function readGeometry(
  data: GeometryData,
  buffer: ArrayBuffer,
): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.name = data.name;
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array(buffer, data.position.offset, data.position.length),
      3,
    ),
  );
  if (data.normal)
    geometry.setAttribute(
      'normal',
      new THREE.BufferAttribute(
        new Float32Array(buffer, data.normal.offset, data.normal.length),
        3,
      ),
    );
  if (data.uv)
    geometry.setAttribute(
      'uv',
      new THREE.BufferAttribute(
        new Float32Array(buffer, data.uv.offset, data.uv.length),
        2,
      ),
    );
  geometry.setIndex(
    new THREE.BufferAttribute(
      new Uint32Array(buffer, data.index.offset, data.index.length),
      1,
    ),
  );
  for (const group of data.groups)
    geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.computeBoundingSphere();
  return geometry;
}

function readMaterial(
  data: MaterialData,
  loader: THREE.TextureLoader,
): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial {
  const parameters = {
    color: new THREE.Color().setRGB(data.color[0], data.color[1], data.color[2]),
    emissive: new THREE.Color().setRGB(
      data.emissive[0],
      data.emissive[1],
      data.emissive[2],
    ),
    transparent: data.transparent,
    opacity: data.color[3],
    side: data.transparent ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: !data.transparent,
  };
  // Chropowate, niemetaliczne powierzchnie (ściany, podłogi, meble) wyglądają tak samo
  // w tańszym modelu Lamberta; PBR zostaje tam, gdzie liczy się połysk (szkło, metal).
  const rough = !data.transparent && data.roughness >= 0.5 && data.metalness <= 0.3;
  const material =
    atmosphere.cheapMaterials && rough
      ? new THREE.MeshLambertMaterial(parameters)
      : new THREE.MeshStandardMaterial({
          ...parameters,
          roughness: data.roughness,
          metalness: data.metalness,
        });
  if (data.map) {
    material.map = loader.load('/assets/' + data.map);
    material.map.colorSpace = THREE.SRGBColorSpace;
    material.map.wrapS = material.map.wrapT = THREE.RepeatWrapping;
    material.map.repeat.set(data.repeat[0], data.repeat[1]);
  }
  if (data.normalMap) {
    material.normalMap = loader.load('/assets/' + data.normalMap);
    material.normalMap.wrapS = material.normalMap.wrapT = THREE.RepeatWrapping;
    material.normalMap.repeat.set(data.repeat[0], data.repeat[1]);
    material.normalScale.set(0.55, 0.55);
  }
  return material;
}

function primitiveGeometry(type: string): THREE.BufferGeometry {
  switch (type) {
    case 'torus':
      return new THREE.TorusGeometry(0.5, 0.12, 8, 24).rotateX(-Math.PI / 2);
    case 'sphere':
      return new THREE.SphereGeometry(0.5, 12, 8);
    case 'cylinder':
      return new THREE.CylinderGeometry(0.5, 0.5, 2, 12);
    case 'capsule':
      return new THREE.CapsuleGeometry(0.5, 1, 4, 8);
    case 'plane':
      return new THREE.PlaneGeometry(10, 10).rotateX(-Math.PI / 2);
    case 'quad':
      return new THREE.PlaneGeometry(1, 1);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}
