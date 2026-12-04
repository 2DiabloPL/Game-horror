"""Run in Blender. Read the user's school without saving it; export playable campus."""
import bpy, bmesh, json, math, hashlib, array
from pathlib import Path
from mathutils import Vector, Quaternion, Matrix
ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/'public/assets'
source=Path(bpy.data.filepath)
source_hash=hashlib.sha256(source.read_bytes()).hexdigest()
data=json.loads((ASSETS/'campus.json').read_text(encoding='utf-8'))
buffer=bytearray((ASSETS/'geometry.bin').read_bytes())
lookup={n['id']:n for n in data['nodes']}

def world(n):
    q=n['rotation']; m=Matrix.LocRotScale(Vector(n['position']),Quaternion((q[3],*q[:3])),Vector(n['scale']))
    return world(lookup[n['parent']])@m if n['parent'] in lookup else m

def descendant(n,root):
    while n:
        if n['id']==root:return True
        n=lookup.get(n['parent'])
    return False

def pose(n,m):
    p,q,s=m.decompose();n['position']=list(p);n['rotation']=[q.x,q.y,q.z,q.w];n['scale']=list(s)

def mapping(old,new,yaw=0):
    return Matrix.Translation(Vector(new))@Matrix.Rotation(yaw,4,'Y')@Matrix.Translation(-Vector(old))

def move_root(key,transform):
    n=lookup[key];parent=world(lookup[n['parent']]) if n['parent'] in lookup else Matrix.Identity(4)
    pose(n,parent.inverted()@transform@world(n))
    for item in data['items']:
        if descendant(lookup[item['id']],key):
            for field in ['Anchor','HomePosition']:
                p=item[field];v=transform@Vector((p['x'],p['y'],-p['z']));item[field]={'x':v.x,'y':v.y,'z':-v.z}
    for child in data['nodes']:
        if child.get('actor') and descendant(child,key):
            child['actor']['pathEnd']=list(transform@Vector(child['actor']['pathEnd']))

def at(key,p,yaw=0):
    n=lookup[key];n['parent']='1471507226';pose(n,Matrix.Translation(Vector(p))@Matrix.Rotation(yaw,4,'Y'))

def hide(key): lookup[key]['active']=False

# Detach the main door from the old building before disabling it.
door=data['director']['ExitHinge']
for n in data['nodes']:
    if n['id'].startswith('1853814209/'):
        n['active']=False
at(door,[35.3,3.73575,-1],-math.pi/2);lookup[door]['active']=True
# Remove old campus-specific architecture and signs; retain all mechanical references.
for n in list(data['nodes']):
    if n['name'] in ['Campus adapted staircase','Campus upper stair landing','Upper stairwell rail end','Upper stairwell rail left','Campus courtyard','Basement stair door hinge'] or (n['parent']=='1471507226' and (n.get('text') or n['name']=='Campus fluorescent fixture')):
        n['active']=False
class_map=Matrix.Translation(Vector((12.1762,3.34,37.2)))@Matrix.Rotation(math.pi,4,"Y")@Matrix.Diagonal(Vector((.75,1,.75,1)))@Matrix.Translation(Vector((8,-4.4,8.5)))
service_map=Matrix.Translation(Vector((16,.02,37)))@Matrix.Diagonal(Vector((.65,1,.65,1)))@Matrix.Translation(Vector((-17.5,-.85,-6.5)))
office_map=Matrix.Translation(Vector((33.5,3.34,9.57916)))@Matrix.Rotation(math.pi/2,4,"Y")@Matrix.Diagonal(Vector((.65,1,.65,1)))@Matrix.Translation(Vector((-17.5,-.85,9.2)))
for key in ['1738884650','279942966','1469119546','1564687941','1733302170',data['director']['SeatAnchor'],data['director']['StandAnchor'],data['director']['SeatedBody']]:move_root(key,class_map)
move_root('1208627503',service_map)
for key in ['1902145807','991527460','1728773982',data['director']['Handprint']]:move_root(key,office_map)
for n in data['nodes']:
    if not n.get('actor') or n['id']==data['director']['SeatedBody']:continue
    if n['position'][1]>4:move_root(n['id'],class_map)
    elif n['name']=='Dyżurny':move_root(n['id'],office_map)
    else:
        old=Vector(n['position']); move_root(n['id'],mapping(list(old),[-5+old.x,3.34,-40.2+old.z*.4]))
at(data['director']['Player'],[43,.04,1.2],math.pi/2)
at(data['director']['Ghost'],[-5,3.34,-40.5],math.pi/2)
at(data['director']['RainAudio'],[43,3,.4])
at('1923729730',[43,10,.4])
# Move retained practical lights into the two wings and task rooms.
light_positions=[[-24,5.9,-39],[-10,5.9,-40],[8,5.9,-40],[29,5.9,-36],[31,5.9,-12],[-24,9.7,-39],[-10,9.7,-40],[8,9.7,-40],[29,9.7,-36],[31,9.7,-12],[-15,5.9,-34],[-4,5.72,-35.25],[8,5.72,-35.25],[30,2.4,-40],[31,5.9,.4]]
for key,p in zip(data['director']['BuildingLights'],light_positions):at(key,p)
for key,p in zip(data['director']['RescueLights'],[[43,2,-3],[43,2,4]]):at(key,p)

serial=0
new_nodes=[]
def node(name,p=(0,0,0),scale=(1,1,1),parent='1471507226',primitive=None,material=None,collide=False):
    global serial
    serial+=1; n={'id':'blend:'+str(serial),'name':name,'parent':parent,'position':list(p),'rotation':[0,0,0,1],'scale':list(scale),'active':True}
    if primitive:n.update(primitive=primitive,materials=[material])
    if collide:n['colliders']=[{'center':[0,0,0],'size':[1,1,1],'enabled':True,'trigger':False}]
    new_nodes.append(n);lookup[n['id']]=n;return n

def material(name,color):
    key='blend:'+name
    data['materials'][key]={'name':name,'color':list(color),'emissive':[0,0,0],'roughness':.8,'metalness':0,'map':None,'normalMap':None,'repeat':[1,1],'transparent':color[3]<1}
    return key
stone=material('Stair concrete',[.3,.32,.29,1]);metal=material('Entry metal',[.1,.14,.15,1]);glass=material('Entry glass',[.18,.29,.31,.48]);grass=material('Outdoor ground',[.18,.23,.14,1])
data['materials'][stone].update(roughness=.99,map='textures/school/worn_stair_concrete.jpg',
    normalMap='textures/school/concrete_floor_worn_001_nor_gl_1k.jpg')
node('Entry door panel',[1.4,0,0],[2.8,2.8,.09],door,'box',glass,True)
for x in [.04,2.76]:node('Entry door frame',[x,0,.02],[.08,2.8,.12],door,'box',metal)
node('Entry door handle',[2.5,-.25,.12],[.08,.45,.1],door,'box',metal)
for z,depth in [(-3.8,5.6),(4.6,5.6)]:node('Entry fixed glass',[35.3,3.73575,z],[.12,2.8,depth],primitive='box',material=glass,collide=True)
node('Outdoor ground',[0,-.14,0],[200,.28,200],primitive='box',material=grass,collide=True)
# Exterior steps join the source entrance (1.34m) to outdoor ground (0m).
for i in range(8):
    h=(8-i)*1.34/8
    node('Entrance approach step',[37.4+i*.48,h/2,.4],[.49,h,5],primitive='box',material=stone,collide=True)

# Source contains authoring placeholders instead of traversable stairs.
# U-shaped flights fit the existing 4.67 x 3.49m openings at x=-26.87..-22.19.
for base,top,label in [(.02,3.34,'Basement'),(3.34,7.14,'First'),(7.14,10.97,'Second')]:
    half=(top-base)/2
    for i in range(10):
        h=(i+1)*half/10
        node(label+' stair up A',[-22.2-(i+.5)*.38,base+h-.08,-38.9],[.385,.16,1.4],primitive='box',material=stone,collide=True)
        # Opposite flight returns toward the corridor.
        h2=half+(i+1)*half/10
        node(label+' stair up B',[-26+(i+.5)*.38,base+h2-.08,-40.7],[.385,.16,1.4],primitive='box',material=stone,collide=True)
    node(label+' stair turning landing',[-26.43,base+half-.08,-39.8],[.87,.16,3.25],primitive='box',material=stone,collide=True)

# The second source stairwell is rotated 90 degrees; its opening is
# x=-26.88..-22.87, source Y=-40.82..-36.14 (game Z positive).
for base,top,label in [(.02,3.34,'Left basement'),(3.34,7.14,'Left first'),(7.14,10.97,'Left second')]:
    half=(top-base)/2
    for i in range(10):
        h=(i+1)*half/10
        node(label+' stair A',[-26,base+h-.08,36.145+(i+.5)*.38],[1.4,.16,.385],primitive='box',material=stone,collide=True)
        h2=half+(i+1)*half/10
        node(label+' stair B',[-24.2,base+h2-.08,39.945-(i+.5)*.38],[1.4,.16,.385],primitive='box',material=stone,collide=True)
    node(label+' landing',[-25.1,base+half-.08,40.38],[3.25,.16,.87],primitive='box',material=stone,collide=True)

# Keep named trigger references but move their volumes to real places in the model.
def zone(field,p,size):
    if field in data['director']:
        key=data['director'][field];at(key,p);n=lookup[key];n['active']=True
    else:
        n=node(field,p);data['director'][field]=n['id']
    n['colliders']=[{'center':[0,0,0],'size':size,'enabled':True,'trigger':True}]
zone('ExitZone',[33.7,3.5,.4],[4,3.5,5])
zone('EndZone',[42.7,1.5,.4],[4,4,6])
zone('ClassExitZone',[-20,4.5,-39],[4,3,4])
zone('StairZone',[-21.8,4.52,-39],[4,2.6,5])
zone('GeneratorRoom',[-4,4.62,-35.25],[10,3,7])
# Signs are placed facing people approaching the new corridor/doors.
def sign(name,text,p,yaw=0,size=.009):
    n=node(name,p);n['rotation']=[0,math.sin(yaw/2),0,math.cos(yaw/2)];n['text']={'text':text,'size':size,'fontSize':64,'color':{'r':.85,'g':.9,'b':.77,'a':1},'anchor':4};return n
sign('School entry','SZKOŁA / WEJŚCIE',[37.3,6.25,.4],math.pi/2,.012)
sign('Classroom 204','SALA 204',[-17.7,5.5,-38.65],math.pi,.007)
sign('First floor directions','PARTER: SALA 204 →\nAGREGAT / TERMINAL →',[29,5.7,-8],0,.009)
sign('Stairwell sign','PARTER / SALA 204\nAGREGAT / TERMINAL',[-21.9,5.4,-40],math.pi/2,.006)
sign('Technical room sign','POMIESZCZENIE TECHNICZNE\nAGREGAT',[-4,5.32,-38.65],0,.007)
sign('Office sign','DYŻURKA / TERMINAL',[8,5.32,-38.65],math.pi,.006)
data['director']['ServiceDirections']='Agregat jest na parterze, w pomieszczeniu technicznym obok sali 204.'
data['director']['ReturnDirections']='Terminal znajduje się w dyżurce na parterze, przy korytarzu.'
data['director']['OfficeObjective']='Odblokuj terminal w dyżurce na parterze.'


# Applied annotations from dev-notes/locations.json, 2026-11-27.
# Keep authoring notes unchanged; these explicit IDs document the placement decisions.
annotation_notes=json.loads((ROOT/'dev-notes/locations.json').read_text(encoding='utf-8'))['notes']
annotation_ids=[n['id'] for n in annotation_notes]
# Remove the improvised exterior glass partition completely.
for n in new_nodes:
    if n['name'].startswith(('Entry door','Entry fixed glass')):n['active']=False
# Actual main entrance at the annotated ground-floor corridor opening.
at(door,[27.55,4.83575,6.77346],0)
node('Annotated main entrance door',[1.4,0,0],[2.8,3,.1],door,'box',metal,True)
node('Annotated entrance handle',[2.5,0,.12],[.07,.4,.1],door,'box',stone)
# The other corridor opening is permanently closed, as requested.
node('Annotated closed north door',[29.08097,4.83575,-7.608],[3.1,3,.15],primitive='box',material=metal,collide=True)
zone('ExitZone',[29,4.6,8.4],[3.5,3,2.5])
zone('EndZone',[29,4.6,3.7],[3.5,3,2])
zone('ClassExitZone',[9.8,4.5,32.8],[5,3,3])
zone('StairZone',[24.57246,2.0,38],[2.2,4.5,8])
zone('GeneratorRoom',[16,1.4,37],[11,3,8])
at(data['director']['Ghost'],[21,3.34,32.5],math.pi/2)
# Cut a real stair opening in source meshes IN MEMORY; GLB and collision share it.
# Blender is Z up and the game negates Blender Y.
def bounds(obj):
    corners=[obj.matrix_world@Vector(c) for c in obj.bound_box]
    return [(min(v[a] for v in corners),max(v[a] for v in corners)) for a in range(3)]

def cut_warning(*parts):print('SCHOOL_EXPORT_WARNING',*parts)

bpy.ops.mesh.primitive_cube_add(size=1,location=(25.17,-37.8,7.3))
cutter=bpy.context.object;cutter.name='Annotation temporary stair cut';cutter.dimensions=(4.56,5.8,14.5)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
# Only the structural shell is cut. Doors, windows, furniture, railings and props are
# separate objects in newer files, and a boolean over them destroys or empties them.
STRUCTURE=(' Walls',' Floor',' Roof')
for obj in list(bpy.data.objects):
    if obj.type!='MESH' or obj==cutter or not obj.name.startswith(('F0','F1','F2','BL ','BR ')):continue
    if not any(word in obj.name for word in STRUCTURE):continue
    # Keep the top ceiling while clearing wall remnants all the way up to it.
    if obj.name.startswith('F2') and 'Roof' in obj.name:continue
    if not obj.data.polygons:continue
    before=bounds(obj)
    if not all(before[a][1]>lo and before[a][0]<hi for a,lo,hi in [(0,22.89,27.45),(1,-40.7,-34.9),(2,.05,14.55)]):continue
    backup=obj.data.copy()
    applied=False
    try:
        bpy.context.view_layer.objects.active=obj
        mod=obj.modifiers.new('Annotated stair opening','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cutter
        bpy.ops.object.modifier_apply(modifier=mod.name)
        applied=True
    except Exception as error:
        cut_warning('cięcie otworu schodów nie powiodło się dla',obj.name,'-',error)
    after=bounds(obj) if applied else before
    # A boolean that erased the mesh or shrank it is reverted instead of exported.
    intact=applied and len(obj.data.polygons)>0 and all(abs(after[a][0]-before[a][0])<.05 and abs(after[a][1]-before[a][1])<.05 for a in range(3))
    if not intact:
        obj.data=backup
        for leftover in [m for m in obj.modifiers if m.name=='Annotated stair opening']:obj.modifiers.remove(leftover)
        cut_warning('zachowano oryginalną siatkę',obj.name,'— otwór schodów nie został wycięty')
    elif backup.users==0:
        bpy.data.meshes.remove(backup)
bpy.data.objects.remove(cutter,do_unlink=True)
# Straight descending flight begins exactly at the annotated position.
node('Annotated stair top landing',[24.57246,3.26,34.95],[1.5,.16,.8],primitive='box',material=stone,collide=True)
for i in range(10):
    top=3.34-(i+1)*1.66/10
    node('Annotated basement step A '+str(i),[24.57246,top-.08,35.31144+(i+.5)*.30],[1.5,.16,.305],primitive='box',material=stone,collide=True)
    top=1.68-(i+1)*1.66/10
    node('Annotated basement step B '+str(i),[26.3,top-.08,38.31144-(i+.5)*.30],[1.5,.16,.305],primitive='box',material=stone,collide=True)
node('Annotated stair turn landing',[25.4,1.60,38.65],[3.5,.16,.7],primitive='box',material=stone,collide=True)
for x in [23.5,27.35]:node('Annotated stair railing',[x,3.85,37.15],[.08,1,4],primitive='box',material=metal,collide=True)
for n in new_nodes:
    if n.get('text'):n['active']=False
sign('Annotated classroom sign','SALA 204 / MATEMATYKA',[9.8,5.4,34.15],0,.008)
sign('Annotated office sign','DYŻURKA / KOMPUTER',[32.85,5.4,9.579],-math.pi/2,.008)
sign('Annotated stairs sign','PIWNICA / AGREGAT ↓',[24.57246,5.4,35.1],math.pi,.008)
sign('Annotated entrance sign','WEJŚCIE / WYJŚCIE',[29,6,6.8],0,.008)
for key,pos in zip(data['director']['BuildingLights'][-5:],[[11,5.9,37],[16,2.5,37],[33.5,5.8,9.6],[24.5,5.8,35],[24.5,2.5,42]]):at(key,pos)
data['director']['ServiceDirections']='Zejdź do piwnicy schodami obok sali 204. Agregat jest na dole.'
data['director']['ReturnDirections']='Komputer jest w dyżurce przy wejściu, na parterze.'
data['director']['OfficeObjective']='Wróć do dyżurki przy wejściu i odblokuj komputer.'

# Include authored additions while keeping loose asset-library prototypes out.
HIDDEN_BY_EXPORT=[]
exec(compile((ROOT/'tools/repair_school_stairs.py').read_text(encoding='utf-8'),'repair_school_stairs.py','exec'))
# Every numbered collection ('01 • …', '02 …', '05 …') holds authored school objects,
# so a newer file with an extra collection is exported instead of silently skipped.
def authored_collection(name):
    return len(name)>2 and name[:2].isdigit() and not name[2].isdigit()
authored={o for c in bpy.data.collections if authored_collection(c.name) for o in c.all_objects}
entry_hinge=bpy.data.objects.get('Zawias WEJŚCIE')
entry_parts=set(entry_hinge.children_recursive) if entry_hinge else set()
classroom_hinges=[o for o in bpy.data.objects if o.name.startswith('Zawias ') and o.name[7:8].isdigit()]
for hinge in classroom_hinges:
    hinge.rotation_euler.z=0
bpy.context.view_layer.update()
if entry_hinge:
    for n in new_nodes:
        if n['name'].startswith(('Annotated main entrance door','Annotated entrance handle')):n['active']=False
if bpy.data.objects.get('Płyta chodnikowa.071') in authored:
    at(data['director']['Player'],[41,1.38,1.2],math.pi/2)
    for n in new_nodes:
        if n['name']=='Entrance approach step':n['active']=False
stairs={o.name.split('.')[0] for c in bpy.data.collections if c.name.startswith('03') for o in c.all_objects}
for n in new_nodes:
    if n['name'] in stairs:n['active']=False
# Asset libraries are prototypes (one source object per kit), not placed building
# content. Their plural/located copies (Doors, Radiators, Cameras, …) are exported.
ASSET_LIBRARIES={'Teachers Chair','Teachers Desk','Student Chair','Student Desk','Flashlight','Big Lever','Radio','Fuel Tank','Generator','Camera','Radiator','Door','Big Door','Light','Scene Collection'}
# Authoring placeholders and reference helpers, not geometry of the school.
EXPORT_HELPERS={'Human For Scale','PUT LIGHT HERE','PUT MINIGAMES HERE','LIGHTS AND DOODADS HERE','Stairs 1','Stairs 2','Cube','Cylinder'}
EXPORTED_TYPES=('MESH','FONT','CURVE','SURFACE')
# Asset libraries are excluded at collection level; an object the author merely hid
# with H is still part of the model and must not disappear from the game.
layer_state={}
def read_layers(layer):
    layer_state[layer.collection.name]=(layer.exclude,layer.collection.hide_viewport)
    for child in layer.children:read_layers(child)
read_layers(bpy.context.view_layer.layer_collection)
def in_hidden_collection(o):
    if not o.users_collection:return True
    return not any(layer_state.get(c.name,(False,False))==(False,False) for c in o.users_collection)
def exportable(o):
    if o.type not in EXPORTED_TYPES:return False
    # 'Hide in render' is the explicit way to keep an object out of the game.
    if o.hide_render or o.name in HIDDEN_BY_EXPORT or in_hidden_collection(o):return False
    # 'PUT …' objects mark where geometry belongs; they are not geometry.
    if o.name.startswith('PUT ') or o.name.split('.')[0] in EXPORT_HELPERS:return False
    # Authored collections win, then everything placed in the building is exported.
    if o in authored:return True
    return not any(c.name in ASSET_LIBRARIES for c in o.users_collection)
selected=[o for o in bpy.data.objects if exportable(o)]
skipped=[]
for o in bpy.data.objects:
    if o.type not in EXPORTED_TYPES or exportable(o):continue
    skipped.append(o.name)
    print('SCHOOL_EXPORT_SKIP',o.name)
if skipped:print('SCHOOL_EXPORT_SKIP_COUNT',len(skipped))
# Repair inward source faces in memory, including mirrored floor slabs.
for o in selected:
    if o.type!='MESH':continue
    bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free();o.data.update()
# One plaster and world-aligned UVs keep the portico continuous with the facade.
exec(compile((ROOT/'tools/finish_school_stairs.py').read_text(encoding='utf-8'),'finish_school_stairs.py','exec'))
plaster=bpy.data.materials.get('Podcień • tynk drobnoziarnisty') or bpy.data.materials.get('Tynk piaskowoszary')
plaster_names={'Outside Wall','Tynk piaskowoszary','Podcień • tynk mineralny','Podcień • tynk drobnoziarnisty','Skrzydła • tynk piaskowoszary'}
if plaster:
    for o in selected:
        if o.type!='MESH':continue
        slots={i for i,m in enumerate(o.data.materials) if m and m.name in plaster_names}
        if not slots:continue
        for i in slots:o.data.materials[i]=plaster
        uv=o.data.uv_layers.active or o.data.uv_layers.new(name='UVMap')
        normals=o.matrix_world.to_3x3().inverted().transposed()
        for face in o.data.polygons:
            if face.material_index not in slots:continue
            normal=normals@face.normal
            axis=max(range(3),key=lambda a:abs(normal[a]))
            for li in face.loop_indices:
                p=o.matrix_world@o.data.vertices[o.data.loops[li].vertex_index].co
                uv.data[li].uv=((p.y if axis==0 else p.x)/3,(p.y if axis==2 else p.z)/3)
bpy.ops.object.select_all(action='DESELECT')
for o in selected:
    try:o.select_set(True)
    except Exception as error:print('SCHOOL_EXPORT_WARNING','nie można zaznaczyć',o.name,'-',error)
(ASSETS/'buildings').mkdir(exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(ASSETS/'buildings/school-assets.glb'),export_format='GLB',use_selection=True,export_animations=False,export_cameras=False,export_lights=False,export_apply=True)

def attribute(values,kind='f'):
    while len(buffer)%4:buffer.append(0)
    a=array.array(kind,values);result={'offset':len(buffer),'length':len(a)};buffer.extend(a.tobytes());return result

part_nodes={}
for o in selected:
    evaluated=o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    mesh=evaluated.to_mesh();mesh.calc_loop_triangles()
    positions=[];normals=[];indices=[];groups=[];uvs=[]
    uv_layer=mesh.uv_layers.active
    normal_matrix=o.matrix_world.to_3x3().inverted().transposed()
    mats=[]
    for mat in mesh.materials:
        if mat and mat.node_tree:
            bsdf=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            color=list(bsdf.inputs['Base Color'].default_value) if bsdf else [.5,.5,.5,1]
            if bsdf:color[3]=bsdf.inputs['Alpha'].default_value
            key=material(mat.name,color)
            if bsdf:
                data['materials'][key]['roughness']=bsdf.inputs['Roughness'].default_value
                data['materials'][key]['metalness']=bsdf.inputs['Metallic'].default_value
                for socket,field in [('Base Color','map'),('Normal','normalMap')]:
                    source_node=next((link.from_node for link in bsdf.inputs[socket].links),None)
                    if source_node and source_node.type=='NORMAL_MAP':
                        source_node=next((link.from_node for link in source_node.inputs['Color'].links),None)
                    if source_node and source_node.type=='TEX_IMAGE' and source_node.image:
                        path=Path('textures/school')/Path(source_node.image.filepath).name
                        if (ASSETS/path).is_file():
                            data['materials'][key][field]=path.as_posix()
        else:key=stone
        mats.append(key)
    for mat_index in range(max(1,len(mats))):
        start=len(indices)
        for tri in mesh.loop_triangles:
            if tri.material_index!=mat_index:continue
            loops=list(tri.loops)
            if o.matrix_world.determinant()<0:loops.reverse()
            for li in loops:
                vertex=mesh.vertices[mesh.loops[li].vertex_index]
                if uv_layer:uvs.extend(uv_layer.data[li].uv)
                v=o.matrix_world@vertex.co
                normal=(normal_matrix@mesh.corner_normals[li].vector).normalized()
                positions.extend((v.x,v.z,-v.y));normals.extend((normal.x,normal.z,-normal.y));indices.append(len(indices))
        if len(indices)>start:groups.append({'start':start,'count':len(indices)-start,'materialIndex':mat_index})
    key='blendmesh:'+o.name
    data['geometries'][key]={'name':o.name,'position':attribute(positions),'normal':attribute(normals),'uv':attribute(uvs) if uvs else None,'index':attribute(indices,'I'),'groups':groups}
    n=node('School Assets / '+o.name);n['geometry']=key;n['meshCollider']=key;n['materials']=mats or [stone]
    part_nodes[o]=n
    if o in entry_parts:
        n['parent']=door;pose(n,world(lookup[door]).inverted())
    evaluated.to_mesh_clear()
    # Keep all triangle faces available to collision rays, even with authoring normals.

# Keep world-baked vertices aligned while allowing the full assembly to swing about its jamb.
for hinge in classroom_hinges:
    x,y,z=hinge.matrix_world.translation
    pivot=node(hinge.name,(x,z,-y))
    pivot['classroomDoor']=True
    for part in hinge.children_recursive:
        if part in part_nodes:
            child=part_nodes[part]
            child['parent']=pivot['id']
            child['position']=[-x,-z,y]

data['nodes'].extend(new_nodes)
data['report']['building']={'source':source.name,'sha256':source_hash,'meshes':[o.name for o in selected],'skipped':skipped,'units':'meters, Blender Z-up converted to Three Y-up once','glb':'buildings/school-assets.glb','floors':[.02,3.34,7.14,10.97],'appliedAnnotationIds':annotation_ids}
(ASSETS/'school-campus.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
(ASSETS/'school-geometry.bin').write_bytes(buffer)
print('SCHOOL_EXPORTED',json.dumps({'meshes':len(selected),'bufferMB':round(len(buffer)/1e6,2),'sourceSHA256':source_hash}))
assert hashlib.sha256(source.read_bytes()).hexdigest()==source_hash,'Source blend changed'







