"""Konwersja źródłowych FBX. Uruchom w Blenderze z --factory-startup --background."""
import bpy
import bmesh
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / 'Blackout' / 'Assets'
OUTPUT = ROOT / 'public' / 'assets'
CLIPS = {'Idle_Loop': 'Idle', 'Idle_Talking_Loop': 'Talk', 'Walk_Loop': 'Walk', 'Sitting_Idle_Loop': 'Seated', 'Sitting_Enter': 'SitEnter', 'Sitting_Exit': 'Stand'}

def import_fbx(path):
    previous = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(path), use_anim=True)
    return [obj for obj in bpy.data.objects if obj not in previous]

def export_prop(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects = import_fbx(path)
    meshes = []
    for obj in objects:
        if obj.type != 'MESH': continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        uv_layer = mesh.uv_layers.active
        vertices, normals, uv = [], [], []
        for triangle in mesh.loop_triangles:
            # Jedno odbicie Z zmienia skrętność. Odwracamy też uzwojenie trójkąta.
            for loop_index in (triangle.loops[0], triangle.loops[2], triangle.loops[1]):
                loop = mesh.loops[loop_index]
                vertex = mesh.vertices[loop.vertex_index]
                vertices.extend([vertex.co.x, vertex.co.y, -vertex.co.z])
                normal = mesh.corner_normals[loop_index].vector
                normals.extend([normal.x, normal.y, -normal.z])
                uv.extend(list(uv_layer.data[loop_index].uv) if uv_layer else [0, 0])
        meshes.append({'name': obj.name, 'position': vertices, 'normal': normals, 'uv': uv})
    return meshes

def material(name, color):
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1)
    result.use_nodes = True
    shader = result.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = .92
    return result

def export_character(sex):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    animation_objects = import_fbx(SOURCE / 'Campus/Characters/Animations/UAL1_Standard.fbx')
    rig = next(obj for obj in animation_objects if obj.type == 'ARMATURE')
    rig.name = 'SchoolSkeleton'
    selected_actions = []
    for action in list(bpy.data.actions):
        source_name = action.name.split('|')[-1]
        if source_name in CLIPS:
            action.name = CLIPS[source_name]
            action.use_fake_user = True
            selected_actions.append(action)
        else:
            bpy.data.actions.remove(action)
    for obj in animation_objects:
        if obj != rig: bpy.data.objects.remove(obj, do_unlink=True)
    rig.animation_data_clear()
    skin = material('Skin', (.72, .49, .35) if sex == 'Female' else (.64, .43, .3))
    hair = material('Hair', (.035, .025, .02))
    shirt = material('Uniform shirt', (.35, .38, .42) if sex == 'Female' else (.2, .26, .34))
    trousers = material('Uniform trousers', (.08, .095, .12))
    models = SOURCE / 'Campus/Characters/Models'
    parts = [(models / f'Superhero_{sex}_FullBody.fbx', 'skin'), (models / f'{sex}_Peasant.fbx', 'outfit'), (models / ('Hair_Long.fbx' if sex == 'Female' else 'Hair_SimpleParted.fbx'), 'hair')]
    meshes = []
    for path, kind in parts:
        imported = import_fbx(path)
        for obj in imported:
            if obj.type != 'MESH': continue
            if kind == 'skin' and 'Eyes' not in obj.name and 'Eyebrows' not in obj.name:
                # Tak samo jak w CampusCharacters: pozostają głowa i dłonie, resztę zakrywa ubranie.
                keep_groups = {g.index for g in obj.vertex_groups if any(word in g.name.lower() for word in ('head', 'neck', 'hand', 'finger', 'thumb'))}
                keep_vertices = set()
                for vertex in obj.data.vertices:
                    if vertex.groups and max(vertex.groups, key=lambda group: group.weight).group in keep_groups:
                        keep_vertices.add(vertex.index)
                bm = bmesh.new(); bm.from_mesh(obj.data)
                remove = [face for face in bm.faces if not any(vertex.index in keep_vertices for vertex in face.verts)]
                bmesh.ops.delete(bm, geom=remove, context='FACES')
                bm.to_mesh(obj.data); bm.free()
            world_matrix = obj.matrix_world.copy()
            obj.parent = rig
            obj.matrix_world = world_matrix
            for modifier in obj.modifiers:
                if modifier.type == 'ARMATURE': modifier.object = rig
            chosen = hair if kind == 'hair' or 'Eyes' in obj.name or 'Eyebrows' in obj.name else skin if kind == 'skin' else shirt if 'Body' in obj.name or 'Arms' in obj.name else trousers
            obj.data.materials.clear(); obj.data.materials.append(chosen)
            for poly in obj.data.polygons: poly.material_index = 0
            meshes.append(obj)
        for obj in imported:
            if obj.type != 'MESH': bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.scene.render.fps = 30
    rig.animation_data_create()
    # Osobne paski NLA pozwalają zapisać wyłącznie sześć używanych animacji.
    for action in selected_actions:
        track = rig.animation_data.nla_tracks.new(); track.name = action.name
        track.strips.new(action.name, int(action.frame_range[0]), action)
        track.mute = True
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True)
    for obj in meshes: obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    target = OUTPUT / 'characters' / (sex.lower() + '.glb')
    target.parent.mkdir(exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_optimize_animation_size=True, export_materials='EXPORT', export_cameras=False, export_lights=False)
    print('CHARACTER_EXPORTED', sex, [action.name for action in selected_actions], target.stat().st_size)

scene = json.loads((OUTPUT / 'campus.json').read_text(encoding='utf-8'))
(ROOT / 'tools/cache').mkdir(exist_ok=True)
props = {}
for source in scene['models']:
    props[source] = export_prop(SOURCE / source)
(ROOT / 'tools/cache/props.json').write_text(json.dumps(props, separators=(',', ':')), encoding='utf-8')
print('PROPS_EXPORTED', len(props))
for sex in ('Male', 'Female'):
    export_character(sex)
