"""Współdzielone bufory wyposażenia zamiast wielkiego JSON-a z floatami."""
from pathlib import Path
import json
import numpy as np

root = Path(__file__).resolve().parents[1]
assets = root / 'public/assets'
cache = root / 'tools/cache'
cache.mkdir(exist_ok=True)
source = assets / 'props.json'
if source.exists():
    source.replace(cache / 'props.json')
props = json.loads((cache / 'props.json').read_text(encoding='utf-8'))
scene = json.loads((assets / 'campus.json').read_text(encoding='utf-8'))
scene['geometries'] = {key: value for key, value in scene['geometries'].items() if not key.startswith('prop:')}
ends = []
for geometry in scene['geometries'].values():
    ends.extend(value['offset'] + value['length'] * 4 for name, value in geometry.items() if name in ('position', 'normal', 'uv', 'index') and value)
buffer = bytearray((assets / 'geometry.bin').read_bytes()[:max(ends)])

def attribute(array):
    while len(buffer) % 4:
        buffer.append(0)
    result = {'offset': len(buffer), 'length': int(array.size)}
    buffer.extend(array.tobytes())
    return result

scene['props'] = {}
for path, meshes in props.items():
    ids = []
    for index, mesh in enumerate(meshes):
        positions = np.array(mesh['position'], dtype='<f4').reshape(-1, 3)
        normals = np.array(mesh['normal'], dtype='<f4').reshape(-1, 3)
        uv = np.array(mesh['uv'], dtype='<f4').reshape(-1, 2)
        # Wierzchołek jest wspólny tylko, gdy pozycja, normalna i UV są identyczne.
        vertices, indices = np.unique(np.concatenate((positions, normals, uv), axis=1), axis=0, return_inverse=True)
        key = 'prop:' + path.split('/')[-2] + ':' + str(index)
        scene['geometries'][key] = {'name': mesh['name'], 'position': attribute(vertices[:, :3].astype('<f4')), 'normal': attribute(vertices[:, 3:6].astype('<f4')), 'uv': attribute(vertices[:, 6:8].astype('<f4')), 'index': attribute(indices.astype('<u4')), 'groups': []}
        ids.append(key)
    scene['props'][path] = ids
(assets / 'geometry.bin').write_bytes(buffer)
(assets / 'campus.json').write_text(json.dumps(scene, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(json.dumps({'propsJsonMB': round((cache / 'props.json').stat().st_size / 1e6, 2), 'sharedGeometryMB': round(len(buffer) / 1e6, 2), 'models': len(scene['props'])}))
