"""Odczytuje zapisaną scenę Unity. Nie uruchamia ani nie zmienia projektu Unity."""
from pathlib import Path
from copy import deepcopy
import json
import re
import shutil
import numpy as np
import yaml

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / 'Blackout' / 'Assets'
OUTPUT = ROOT / 'public' / 'assets'
BUILTIN = {'10202': 'box', '10206': 'cylinder', '10207': 'sphere', '10208': 'capsule', '10209': 'plane', '10210': 'quad'}

def read_documents(path):
    text = path.read_text(encoding='utf-8-sig')
    result = {}
    for match in re.finditer(r'^--- !u!(\d+) &(-?\d+)( stripped)?\n(.*?)(?=^--- |\Z)', text, re.M | re.S):
        value = yaml.safe_load(match[4])
        result[match[2]] = {'kind': int(match[1]), 'data': next(iter(value.values())), 'stripped': bool(match[3])}
    return result

def vector(value, dimensions=3, default=0):
    return [float((value or {}).get(axis, default)) for axis in 'xyzw'[:dimensions]]

def position(value):
    result = vector(value)
    result[2] *= -1
    return result

def rotation(value):
    result = vector(value, 4)
    result[0] *= -1
    result[1] *= -1
    return result if sum(abs(v) for v in result) > .001 else [0, 0, 0, 1]

def color_data(value):
    value = value or {}
    if 'rgba' in value:
        packed = int(value['rgba'])
        return {channel: ((packed >> (index * 8)) & 255) / 255 for index, channel in enumerate('rgba')}
    return {channel: float(value.get(channel, 1)) for channel in 'rgba'}

def set_property(data, path, value):
    # Unity zapisuje nadpisania np. jako m_LocalPosition.x albo m_Materials.Array.data[0].
    parts = re.findall(r'[^.\[\]]+', path.replace('.Array.data', ''))
    current = data
    try:
        for part in parts[:-1]:
            current = current[int(part)] if isinstance(current, list) else current[part]
        last = int(parts[-1]) if isinstance(current, list) else parts[-1]
        old = current[last] if isinstance(current, list) else current.get(last)
        if not isinstance(value, dict) and old is not None:
            if path.startswith(('m_LocalPosition.', 'm_LocalRotation.', 'm_LocalScale.', 'PathEnd.')): value = float(value or 0)
            elif isinstance(old, bool): value = bool(int(value or 0))
            elif isinstance(old, int): value = int(float(value or 0))
            elif isinstance(old, float): value = float(value or 0)
        current[last] = value
    except (KeyError, IndexError, TypeError, ValueError):
        pass

class SceneConverter:
    def __init__(self):
        self.assets = {}
        self.scripts = {}
        for meta in SOURCE.rglob('*.meta'):
            match = re.search(r'^guid: (\w+)', meta.read_text(encoding='utf-8-sig', errors='replace'), re.M)
            if match:
                self.assets[match[1]] = meta.with_suffix('')
                if meta.name.endswith('.cs.meta'): self.scripts[match[1]] = meta.stem
        self.records = {}
        self.aliases = {}
        self.models = []
        self.nodes = []
        self.geometries = {}
        self.materials = {}
        self.missing = set()
        self.buffer = bytearray()
        self.textures = {}
        self.cache = {}

    def get_docs(self, path):
        if path not in self.cache: self.cache[path] = read_documents(path)
        return deepcopy(self.cache[path])

    def qualify(self, data, prefix):
        if isinstance(data, list): return [self.qualify(v, prefix) for v in data]
        if not isinstance(data, dict): return data
        if 'fileID' in data and not data.get('guid'):
            return {'fileID': prefix + str(data['fileID']) if data['fileID'] else '0'}
        return {key: self.qualify(value, prefix) for key, value in data.items()}

    def expand(self, path, prefix='', parent='0', overrides=None):
        overrides = overrides or []
        docs = self.get_docs(path)
        for change in overrides:
            target = docs.get(str(change['target']['fileID']))
            if target:
                value = change['objectReference'] if change.get('objectReference', {}).get('fileID') else change.get('value')
                set_property(target['data'], change['propertyPath'], value)
        roots = [key for key, doc in docs.items() if doc['kind'] == 4 and not doc['stripped'] and not doc['data'].get('m_Father', {}).get('fileID')]

        # Postacie mają własny GLB ze szkieletem i klipami. Nie powielamy setek kości w campus.json.
        if path.name in ('Male.prefab', 'Female.prefab') and 'Characters' in str(path):
            root = roots[0]
            root_doc = docs[root]['data']
            go = str(root_doc['m_GameObject']['fileID'])
            root_id = prefix + root
            node = self.transform_node(root_id, root_doc, docs[go]['data'], parent)
            node['character'] = 'characters/' + path.stem.lower() + '.glb'
            self.nodes.append(node)
            actor = next((d for d in docs.values() if d['kind'] == 114 and str(d['data'].get('m_GameObject', {}).get('fileID')) == go and 'Role' in d['data']), None)
            if actor: node['actor'] = {'role': actor['data'].get('Role', 'Seated'), 'patrol': bool(actor['data'].get('Patrol')), 'pathEnd': position(actor['data'].get('PathEnd'))}
            return {root: root_id, go: root_id}, [root_id]

        mapping = {key: prefix + key for key in docs}
        for key, doc in docs.items():
            if not doc['stripped'] and doc['kind'] != 1001:
                data = self.qualify(doc['data'], prefix)
                if doc['kind'] == 4 and key in roots: data['m_Father'] = {'fileID': parent}
                self.records[prefix + key] = {'kind': doc['kind'], 'data': data}

        instances = {}
        extra_roots = []
        for key, doc in docs.items():
            if doc['kind'] != 1001: continue
            data = doc['data']
            source = self.assets.get(data['m_SourcePrefab'].get('guid'))
            if source is None:
                self.missing.add(str(data['m_SourcePrefab'])); continue
            modifications = data['m_Modification']
            transform_parent = modifications.get('m_TransformParent', {}).get('fileID', 0)
            target_parent = prefix + str(transform_parent) if transform_parent else parent
            changes = modifications.get('m_Modifications', []) + overrides
            instance_prefix = prefix + key + '/'
            if source.suffix.lower() == '.fbx':
                transform = {'m_LocalPosition': {}, 'm_LocalRotation': {'w': 1}, 'm_LocalScale': {'x': 1, 'y': 1, 'z': 1}}
                name = source.stem
                materials = []
                root_transform_id = 'model'
                for change in changes:
                    prop = change['propertyPath']
                    if prop.startswith(('m_LocalPosition.', 'm_LocalRotation.', 'm_LocalScale.')):
                        set_property(transform, prop, float(change.get('value') or 0))
                        root_transform_id = str(change['target']['fileID'])
                    if prop == 'm_Name': name = change.get('value') or name
                    if prop.startswith('m_Materials') and change.get('objectReference', {}).get('guid'):
                        materials.append(change['objectReference']['guid'])
                node_id = instance_prefix + root_transform_id
                self.nodes.append({**self.transform_node(node_id, transform, {'m_Name': name, 'm_IsActive': 1}, target_parent), 'model': str(source.relative_to(SOURCE)).replace('\\','/'), 'modelMaterial': materials[-1] if materials else None})
                self.models.append(str(source.relative_to(SOURCE)).replace('\\','/'))
                instance_map = {root_transform_id: node_id}
                result_roots = [node_id]
            else:
                instance_map, result_roots = self.expand(source, instance_prefix, target_parent, changes)
            instances[str(key)] = (instance_map, result_roots)
            if not transform_parent: extra_roots.extend(result_roots)

        for key, doc in docs.items():
            if not doc['stripped']: continue
            data = doc['data']
            instance = instances.get(str(data.get('m_PrefabInstance', {}).get('fileID')))
            if not instance: continue
            source_id = str(data['m_CorrespondingSourceObject']['fileID'])
            actual = instance[0].get(source_id)
            if actual is None and doc['kind'] in (1, 4) and len(instance[1]) == 1: actual = instance[1][0]
            if actual:
                self.aliases[prefix + key] = actual
                mapping[key] = actual
        return mapping, [prefix + key for key in roots] + extra_roots

    def resolve(self, key):
        key = str(key)
        seen = set()
        while key in self.aliases and key not in seen:
            seen.add(key); key = self.aliases[key]
        return key

    def transform_node(self, key, transform, go, parent=None):
        return {'id': key, 'name': go.get('m_Name') or 'Object', 'parent': parent if parent is not None else transform.get('m_Father', {}).get('fileID', '0'), 'position': position(transform.get('m_LocalPosition')), 'rotation': rotation(transform.get('m_LocalRotation')), 'scale': vector(transform.get('m_LocalScale'), default=1), 'active': bool(go.get('m_IsActive', 1))}

    def copy_texture(self, guid):
        if guid in self.textures: return self.textures[guid]
        path = self.assets.get(guid)
        if not path or not path.exists():
            self.missing.add('texture:' + guid); return None
        name = 'textures/' + guid + path.suffix.lower()
        (OUTPUT / 'textures').mkdir(exist_ok=True)
        shutil.copyfile(path, OUTPUT / name)
        self.textures[guid] = name
        return name

    def material(self, guid):
        if not guid or guid in self.materials: return
        path = self.assets.get(guid)
        if not path or path.suffix != '.mat': return
        data = next(iter(self.get_docs(path).values()))['data']
        props = data.get('m_SavedProperties', {})
        colors = {key: value for entry in props.get('m_Colors', []) for key, value in entry.items()}
        floats = {key: value for entry in props.get('m_Floats', []) for key, value in entry.items()}
        textures = {key: value for entry in props.get('m_TexEnvs', []) for key, value in entry.items()}
        color = colors.get('_Color', {'r': .6, 'g': .6, 'b': .6, 'a': 1})
        tex = textures.get('_MainTex', {})
        bump = textures.get('_BumpMap', {})
        self.materials[guid] = {'name': data.get('m_Name'), 'color': [color.get(axis, 1) for axis in 'rgba'], 'emissive': [colors.get('_EmissionColor', {}).get(axis, 0) for axis in 'rgb'], 'metalness': floats.get('_Metallic', 0), 'roughness': 1 - float(floats.get('_Glossiness', .1)), 'map': self.copy_texture(tex['m_Texture']['guid']) if tex.get('m_Texture', {}).get('guid') else None, 'normalMap': self.copy_texture(bump['m_Texture']['guid']) if bump.get('m_Texture', {}).get('guid') else None, 'repeat': vector(tex.get('m_Scale'), 2, 1), 'transparent': floats.get('_Mode', 0) in (2, 3) or color.get('a', 1) < 1}

    def attribute(self, values, dtype):
        while len(self.buffer) % 4: self.buffer.append(0)
        array = np.asarray(values, dtype=dtype)
        offset = len(self.buffer)
        self.buffer.extend(array.tobytes())
        return {'offset': offset, 'length': int(array.size)}

    def geometry(self, guid):
        if guid in self.geometries: return guid
        path = self.assets.get(guid)
        if not path or path.suffix != '.asset':
            self.missing.add('mesh:' + str(path or guid)); return None
        data = next(iter(self.get_docs(path).values()))['data']
        if 'm_VertexData' not in data: return None
        vertex = data['m_VertexData']
        raw = bytes.fromhex(vertex['_typelessdata'])
        count = vertex['m_VertexCount']
        stride = len(raw) // count
        channels = vertex['m_Channels']
        def channel(index, width):
            ch = channels[index]
            if ch['dimension'] == 0: return None
            if ch['format'] != 0 or ch['stream'] != 0: raise ValueError('Unsupported vertex layout ' + str(path))
            return np.ndarray((count, width), dtype='<f4', buffer=raw, offset=ch['offset'], strides=(stride, 4)).copy()
        positions = channel(0, 3); positions[:, 2] *= -1
        normals = channel(1, 3)
        if normals is not None: normals[:, 2] *= -1
        uv = channel(4, 2)
        index_type = '<u4' if data.get('m_IndexFormat') else '<u2'
        indices = np.frombuffer(bytes.fromhex(data['m_IndexBuffer']), dtype=index_type).astype('<u4')
        triangles = indices.reshape(-1, 3).copy(); triangles[:, [1, 2]] = triangles[:, [2, 1]]
        self.geometries[guid] = {'name': data['m_Name'], 'position': self.attribute(positions, '<f4'), 'normal': self.attribute(normals, '<f4') if normals is not None else None, 'uv': self.attribute(uv, '<f4') if uv is not None else None, 'index': self.attribute(triangles, '<u4'), 'groups': [{'start': s['firstByte'] // (4 if data.get('m_IndexFormat') else 2), 'count': s['indexCount'], 'materialIndex': i} for i, s in enumerate(data['m_SubMeshes'])]}
        return guid

    def export(self):
        self.expand(SOURCE / 'Campus/Scenes/Campus.unity')
        go_transform = {}
        for key, doc in self.records.items():
            if doc['kind'] == 4:
                go_transform[self.resolve(doc['data']['m_GameObject']['fileID'])] = key
        def node_ref(value):
            key = self.resolve(value.get('fileID', '0') if isinstance(value, dict) else value)
            doc = self.records.get(key)
            if not doc: return key
            if doc['kind'] == 4: return key
            if doc['kind'] == 1: return go_transform.get(key, key)
            return go_transform.get(self.resolve(doc['data'].get('m_GameObject', {}).get('fileID', '0')), key)
        def script_data(value):
            if isinstance(value, list): return [script_data(v) for v in value]
            if isinstance(value, dict):
                if 'fileID' in value: return node_ref(value)
                return {k: script_data(v) for k, v in value.items()}
            return value
        for key, doc in self.records.items():
            if doc['kind'] != 4: continue
            transform = doc['data']
            go = self.records.get(self.resolve(transform['m_GameObject']['fileID']), {}).get('data', {})
            self.nodes.append(self.transform_node(key, transform, go))
        lookup = {node['id']: node for node in self.nodes}
        for node in self.nodes:
            node['parent'] = self.resolve(node['parent'])
            if node.get('modelMaterial'): self.material(node['modelMaterial'])
        items, actors, director = [], [], {}
        for key, doc in self.records.items():
            data, kind = doc['data'], doc['kind']
            target = lookup.get(node_ref(data.get('m_GameObject', {})))
            if not target: continue
            if kind == 33:
                mesh = data['m_Mesh']; guid = mesh.get('guid')
                if guid and guid in self.assets and self.assets[guid].suffix == '.asset': target['geometry'] = self.geometry(guid)
                elif guid and guid in self.assets and self.assets[guid].suffix.lower() == '.fbx':
                    source = str(self.assets[guid].relative_to(SOURCE)).replace('\\', '/')
                    target['model'] = source
                    target['modelMesh'] = target['name']
                    self.models.append(source)
                elif str(mesh['fileID']) in BUILTIN: target['primitive'] = BUILTIN[str(mesh['fileID'])]
            if kind == 23:
                target['render'] = bool(data.get('m_Enabled', 1))
                mats = [m.get('guid') for m in data.get('m_Materials', [])]
                target['materials'] = mats
                for guid in mats: self.material(guid)
            if kind in (65, 135, 136):
                target.setdefault('colliders', []).append({'center': position(data.get('m_Center')), 'size': vector(data.get('m_Size', {'x': .3, 'y': .3, 'z': .3})), 'trigger': bool(data.get('m_IsTrigger')), 'enabled': bool(data.get('m_Enabled', 1))})
            if kind == 64 and data.get('m_Mesh', {}).get('guid'):
                target['meshCollider'] = self.geometry(data['m_Mesh']['guid'])
            if kind == 102:
                target['text'] = {'text': data.get('m_Text') or '', 'size': data.get('m_CharacterSize', .1), 'fontSize': data.get('m_FontSize', 64), 'color': color_data(data.get('m_Color')), 'anchor': data.get('m_Anchor', 4)}
            if kind == 108:
                target['light'] = {'type': data.get('m_Type'), 'color': data.get('m_Color'), 'intensity': data.get('m_Intensity'), 'range': data.get('m_Range'), 'angle': data.get('m_SpotAngle')}
            if kind == 114:
                name = self.scripts.get(data.get('m_Script', {}).get('guid'))
                fields = {k: script_data(v) for k, v in data.items() if not k.startswith(('m_', 'serialized'))}
                if name == 'SchoolItem.cs': items.append({'id': target['id'], **fields})
                if name == 'SchoolDirector.cs': director = fields
                if name == 'CampusActor.cs': target['actor'] = {'role': fields.get('Role'), 'patrol': bool(fields.get('Patrol')), 'pathEnd': position(data.get('PathEnd'))}
        for node in self.nodes:
            if node.get('actor') and node.get('active') and node.get('character'): actors.append(node['id'])
        (OUTPUT / 'geometry.bin').write_bytes(self.buffer)
        audio = {}
        for path in (SOURCE / 'Resources/LessonFive/Audio').glob('*.wav'):
            (OUTPUT / 'audio').mkdir(exist_ok=True)
            shutil.copyfile(path, OUTPUT / 'audio' / path.name)
            audio[path.stem] = 'audio/' + path.name
        shutil.copyfile(ROOT.parent / 'Blackout/ASSET_CREDITS.md', OUTPUT / 'ASSET_CREDITS.md')
        scene = {'nodes': self.nodes, 'items': items, 'actors': actors, 'director': director, 'geometries': self.geometries, 'materials': self.materials, 'audio': audio, 'models': sorted(set(self.models)), 'report': {'missingAssets': sorted(self.missing), 'nodeCount': len(self.nodes), 'geometryCount': len(self.geometries), 'source': 'Campus 0.4.0', 'coordinates': 'meters, Y-up, Z reflected once; triangle winding reversed'}}
        (OUTPUT / 'campus.json').write_text(json.dumps(scene, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(json.dumps({'nodes': len(self.nodes), 'items': len(items), 'actors': len(actors), 'geometries': len(self.geometries), 'models': scene['models'], 'missing': sorted(self.missing)}, indent=2))

if __name__ == '__main__':
    OUTPUT.mkdir(parents=True, exist_ok=True)
    SceneConverter().export()
