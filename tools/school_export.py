"""Export the supplied Blender scene and independent game logic without legacy assets."""
import bpy, bmesh, json, math, hashlib, array, re
from pathlib import Path
from mathutils import Matrix, Vector, Quaternion
ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT/'public/assets'
source=Path(bpy.data.filepath)
data=json.loads((ROOT/'sources/school/gameplay.json').read_text(encoding='utf8'))
buffer=bytearray(); lookup={n['id']:n for n in data['nodes']}
basis=Matrix.Rotation(-math.pi/2,4,'X')
reflection=Matrix.Diagonal((1,1,-1,1))
def pose(n,m):
 p,q,s=m.decompose(); n.update(position=list(p),rotation=[q.x,q.y,q.z,q.w],scale=list(s))
def world(n):
 q=n['rotation']; m=Matrix.LocRotScale(Vector(n['position']),Quaternion((q[3],*q[:3])),Vector(n['scale']))
 return world(lookup[n['parent']])@m if n['parent'] in lookup else m
def new(name,p=(0,0,0),parent='1471507226',**kw):
 n=dict(id='school:'+name,name=name,parent=parent,position=list(p),rotation=[0,0,0,1],scale=[1,1,1],active=True,**kw);data['nodes'].append(n);lookup[n['id']]=n;return n
def ref(k):return lookup[data['director'][k]]
room=new('Generator room')
data['director']['GeneratorRoom']=room['id']
for n in data['nodes']:
 if n['name'] in {'Student chair back','Student seat','Student desktop','Desk leg','Math chalkboard','Office desk','Office archive binder','Old basement pipe','Basement stored box'}:
  n['active']=False;n.pop('colliders',None)
 if n['name']=='Fuel can model':n['render']=True
# Reflect gameplay groups into the authored right wing, preserving item relationships.
for key in ['1738884650','1208627503']:
 n=lookup[key];n['parent']='1471507226';pose(n,reflection@world(n))
for key in ['SeatAnchor','StandAnchor','SeatedBody','ClassExitZone','StairZone','Ghost','GeneratorRoom']:
 n=ref(key);n['position'][2]*=-1;n['rotation'][0]*=-1;n['rotation'][1]*=-1
lookup['1902145807']['position'][2]+=4.4
ref('Handprint')['position'][2]+=4.4
for n in data['nodes']:
 if n.get('actor') and n['id']!=data['director']['SeatedBody']:
  if n['name']=='Dyżurny':
   n['position'][2]+=4.4;n['actor']['pathEnd'][2]+=4.4
  else:
   n['position'][2]*=-1;n['actor']['pathEnd'][2]*=-1
for item in data['items']:
 if item['Kind'] not in [0]:
  for field in ['HomePosition','Anchor']:item[field]['z']*=-1
# The source generator is large. Keep its exact appearance at a practical size in the task room.
ref('Player')['position']=[41,1.38,1.2]
ref('StairHinge')['position']=[20.7,4.57,-38.8]
ref('StairZone')['position']=[25,4,-36]
ref('StairHinge')['active']=True
# Procedural scare effects retain their behavior without importing another model.
for key,color in [('game:shadow',[.015,.02,.025,.92]),('game:handprint',[.32,.015,.01,.75])]:
 data['materials'][key]=dict(name=key,color=color,emissive=[0,0,0],roughness=1,metalness=0,map=None,normalMap=None,repeat=[1,1],transparent=True)
shadow=new('Apparition silhouette',[0,.95,0],parent=ref('Ghost')['id'],primitive='capsule',materials=['game:shadow']);shadow['scale']=[.4,.62,.3]
palm=new('Handprint palm',parent=ref('Handprint')['id'],primitive='sphere',materials=['game:handprint']);palm['scale']=[.16,.19,.012]
for i in range(5):
 finger=new('Handprint finger '+str(i),[(i-2)*.034,.1+(0.02 if i in (1,2,3) else 0),0],parent=ref('Handprint')['id'],primitive='sphere',materials=['game:handprint']);finger['scale']=[.025,.16,.012]
# Export only bytes packed in this file. No texture lookup or downloading.
published={}; texture_dir=ASSETS/'textures/source';texture_dir.mkdir(parents=True,exist_ok=True)
def texture(image):
 if image.name in published:return published[image.name]
 if not image.packed_file:raise RuntimeError('Texture must be packed in source: '+image.name)
 payload=bytes(image.packed_file.data);suffix='.png' if payload.startswith(b'\x89PNG') else '.jpg'
 path='textures/source/'+hashlib.sha256(payload).hexdigest()+suffix
 (ASSETS/path).write_bytes(payload);published[image.name]=path;return path
for im in bpy.data.images:
 if im.packed_file:texture(im)
def image_link(socket):
 if not socket.is_linked:return None
 n=socket.links[0].from_node
 if n.type=='NORMAL_MAP':return image_link(n.inputs['Color'])
 return n if n.type=='TEX_IMAGE' else None
for mat in bpy.data.materials:
 if not mat.node_tree:continue
 bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
 if not bs:continue
 col=list(bs.inputs['Base Color'].default_value);col[3]=bs.inputs['Alpha'].default_value
 m=dict(name=mat.name,color=col,emissive=[v*bs.inputs['Emission Strength'].default_value for v in list(bs.inputs['Emission Color'].default_value)[:3]],roughness=bs.inputs['Roughness'].default_value,metalness=bs.inputs['Metallic'].default_value,map=None,normalMap=None,repeat=[1,1],transparent=col[3]<1)
 for socket,field in [('Base Color','map'),('Normal','normalMap')]:
  node=image_link(bs.inputs[socket])
  if node and node.image:m[field]=texture(node.image)
 data['materials']['source:'+mat.name]=m

def attribute(values,kind='f'):
 while len(buffer)%4:buffer.append(0)
 offset=len(buffer);buffer.extend(array.array(kind,values).tobytes());return dict(offset=offset,length=len(values))
prototypes={'Camera Body','Chair Body','Flashlight Body','Lever Body','Light Tubes','Radiator','Radio','Student Chair','Student Desk','Teachers Desk','WD-09','Wooden Door'}
excluded=set()
for obj in bpy.data.objects:
 if obj.name in prototypes or obj.name.startswith(('PUT LIGHT','LIGHTS AND','WAŻNY','Human For Scale','Rabata')):
  excluded.add(obj);excluded.update(obj.children_recursive)
# The original basement walls are restored. Access is through the authored Big Door.
# Lower the circular frame sill so the existing door opening is walkable.
frame=bpy.data.objects['Big Door Wall']
for child in list(frame.children):
 child_world=child.matrix_world.copy();child.parent=None;child.matrix_world=child_world
collision_frame=frame.copy();collision_frame.data=frame.data.copy();collision_frame.name='Big Door passage collision';bpy.context.scene.collection.objects.link(collision_frame)
collision_frame.data.transform(collision_frame.matrix_world);collision_frame.matrix_world=Matrix.Identity(4)
bm=bmesh.new();bm.from_mesh(collision_frame.data)
limits=[(-9.3,-7.9),(36.3,37.7),(-.1,.55)]
for axis,(low,high) in enumerate(limits):
 for value in (low,high):
  point=Vector((0,0,0));point[axis]=value;normal=Vector((0,0,0));normal[axis]=1
  bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=.00001,plane_co=point,plane_no=normal)
faces=[face for face in bm.faces if all(low-.0001<=face.calc_center_median()[axis]<=high+.0001 for axis,(low,high) in enumerate(limits))]
bmesh.ops.delete(bm,geom=faces,context='FACES');bm.to_mesh(collision_frame.data);bm.free();collision_frame.data.update()
selected=[o for o in bpy.context.scene.objects if o.type=='MESH' and o not in excluded]
seen=set();parts={};shared={};plans=[set() for _ in range(4)]
for mesh in {o.data for o in selected}:
 bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free();mesh.update()
dg=bpy.context.evaluated_depsgraph_get()
for o in sorted(selected,key=lambda o:o.name):
 # Remove coincident copies using mesh identity and world transform.
 duplicate=(o.data.name,tuple(round(v,5) for row in o.matrix_world for v in row))
 if duplicate in seen:continue
 seen.add(duplicate)
 sharekey=(o.data.name,tuple(m.name if m else '' for m in o.data.materials))
 if not o.modifiers and sharekey in shared:
  key,mats=shared[sharekey];n=new('School Assets / '+o.name,geometry=key,materials=mats);pose(n,basis@o.matrix_world@basis.inverted());parts[o.name]=n
  if not o.name.startswith(('Camera ','Light Tubes','Krzew','Korona','Pień','Drzewo')):n['meshCollider']=key
  continue
 ev=o.evaluated_get(dg);mesh=ev.to_mesh();mesh.calc_loop_triangles()
 positions=[];normals=[];uvs=[];indices=[];groups=[];cache={}
 mats=['source:'+m.name if m else 'game:default' for m in mesh.materials]
 # Select the actual texture UV channel, including explicitly named UV Map nodes.
 uv=mesh.uv_layers.active
 for mat in mesh.materials:
  if not mat or not mat.node_tree:continue
  bs=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
  tex=image_link(bs.inputs['Base Color']) if bs else None
  if tex and tex.inputs['Vector'].is_linked:
   uvnode=tex.inputs['Vector'].links[0].from_node
   if uvnode.type=='UVMAP':uv=mesh.uv_layers.get(uvnode.uv_map) or uv
 for mi in range(max(1,len(mats))):
  start=len(indices)
  for tri in mesh.loop_triangles:
   if tri.material_index!=mi:continue
   for li in tri.loops:
    co=mesh.vertices[mesh.loops[li].vertex_index].co;normal=mesh.corner_normals[li].vector;tc=tuple(uv.data[li].uv) if uv else (0,0)
    key=tuple(co)+tuple(normal)+tc
    if key not in cache:
     cache[key]=len(positions)//3;positions.extend((co.x,co.z,-co.y));normals.extend((normal.x,normal.z,-normal.y));uvs.extend(tc)
    indices.append(cache[key])
  if len(indices)>start:groups.append(dict(start=start,count=len(indices)-start,materialIndex=mi))
 key='source:'+o.name
 data['geometries'][key]=dict(name=o.name,position=attribute(positions),normal=attribute(normals),uv=attribute(uvs),index=attribute(indices,'I'),groups=groups)
 n=new('School Assets / '+o.name,geometry=key,materials=mats or ['game:default'])
 pose(n,basis@o.matrix_world@basis.inverted());parts[o.name]=n
 if not o.name.startswith(('Camera ','Light Tubes','Krzew','Korona','Pień','Drzewo')):n['meshCollider']=key
 if 'Walls' in o.name:
  transform=basis@o.matrix_world
  for triangle in mesh.loop_triangles:
   points=[transform@mesh.vertices[v].co for v in triangle.vertices]
   for level,height in enumerate([1.27,4.58575,8.38575,12.21575]):
    hits=[]
    for i,j in [(0,1),(1,2),(2,0)]:
     a,b=points[i],points[j]
     if (a.y<=height<b.y) or (b.y<=height<a.y):
      hit=a+(b-a)*((height-a.y)/(b.y-a.y));hits.extend([round(hit.x,3),round(hit.z,3)])
    if len(hits)==4:plans[level].add(tuple(hits))
 shared[sharekey]=(key,mats or ['game:default'])
 ev.to_mesh_clear()
# Preserve the original wall visually while allowing passage across its low sill.
parts['Big Door Wall'].pop('meshCollider',None)
parts['Big Door passage collision']['render']=False
# The entrance fence has gaps between its bars. Block the bars as a whole, leaving
# only the authored double-door opening traversable.
fence=parts['Fence']
fence_points=[world(fence)@(basis@Vector(c)) for c in bpy.data.objects['Fence'].bound_box]
door_points=[world(parts[name])@(basis@Vector(c)) for name in ('Left Door','Right Door') for c in bpy.data.objects[name].bound_box]
fence_min_z=min(p.z for p in fence_points);fence_max_z=max(p.z for p in fence_points)
door_min_z=min(p.z for p in door_points);door_max_z=max(p.z for p in door_points)
fence_x=sum(p.x for p in fence_points)/len(fence_points)
fence_min_y=min(p.y for p in fence_points);fence_max_y=max(p.y for p in fence_points)
for side,low,high in [('left',fence_min_z,door_min_z),('right',door_max_z,fence_max_z)]:
 if high-low<=0:raise ValueError('Entrance fence collision has no space beside the doors')
 new('Entrance fence collision '+side,[fence_x,(fence_min_y+fence_max_y)/2,(low+high)/2],render=False,
     colliders=[dict(center=[0,0,0],size=[.18,fence_max_y-fence_min_y,high-low],enabled=True,trigger=False)])
# Interactive doors use the authored origins as their hinges.
exit=ref('ExitHinge');exit.update(position=[31.04166,4.606414,3.499853],rotation=[0,0,0,1],scale=[1,1,1],active=True);exit.pop('colliders',None)
door_positions=set()
for name,n in parts.items():
 if name=='Wooden Door.041':
  hinge=ref('StairHinge');hinge['position']=n['position'][:];hinge['rotation']=[0,0,0,1]
  item=next(i for i in data['items'] if i['Kind']==10);target=lookup[item['id']];target.update(parent=hinge['id'],position=[0,0,0],rotation=[0,0,0,1],scale=[1,1,1],active=True)
  n.update(parent=target['id'],position=[0,0,0]);continue
 if name.startswith('Wooden Door.') or name in ('Left Door','Right Door'):
  signature=tuple(round(x,4) for x in n['position']+n['rotation']+n['scale'])
  if signature in door_positions:n['active']=False;continue
  door_positions.add(signature)
  pivot=new(name+' hinge',n['position'],parent=exit['id'] if name in ('Left Door','Right Door') else '1471507226')
  if name in ('Left Door','Right Door'):
   pivot['position']=[n['position'][i]-exit['position'][i] for i in range(3)];pivot['exitLeaf']=True;pivot['swingAngle']=math.copysign(math.pi/2,-pivot['position'][2])
  elif any(c.name=='Important Doors' for c in bpy.data.objects[name].users_collection):
   pivot['classroomDoor']=True
   # Paired leaves must turn to the same side of the opening.
   pivot['swingAngle']=-math.pi/2 if name in {'Wooden Door.002','Wooden Door.033','Wooden Door.079','Wooden Door.081'} else math.pi/2
  n['position']=[0,0,0];n['parent']=pivot['id']
# Replace the original task generator body with source geometry, no doubled housing.
gen=ref('GeneratorBody');gen['primitive']=None
if 'Generator Body' in parts:
 source_gen=parts['Generator Body']
 original_generator=basis@bpy.data.objects['Generator Body'].matrix_world@basis.inverted()
 gen['parent']='1471507226';gen['position']=list(original_generator.translation);gen['rotation']=[0,0,0,1];gen['scale']=[1,1,1]
 source_gen['parent']='1471507226';pose(source_gen,original_generator)
 for child in bpy.data.objects['Generator Body'].children_recursive:
  if child.name in parts:
   part=parts[child.name];part['parent']=source_gen['id'];part['active']=True
   pose(part,original_generator.inverted()@(basis@child.matrix_world@basis.inverted()))
# Hide imported task placeholders and scale references.
for name,n in parts.items():
 if name.startswith(('WA','PUT ')):n['active']=False
# Light sources and security camera viewpoints come from this scene.
data['director']['BuildingLights']=[];data['securityCameras']=[]
floors=[.02,3.33575,7.13575,10.96575]
for o in selected:
 if o.name.startswith('Light Tubes.'):
  p=basis@o.matrix_world.translation;n=new('Light '+o.name,p,light=dict(type=2,color=dict(r=1,g=.91,b=.75),intensity=2.2,range=8,angle=70));data['director']['BuildingLights'].append(n['id'])
 if o.name.startswith('Camera Pitch.'):
  p=basis@o.matrix_world.translation;direction=(basis@o.matrix_world).to_3x3()@Vector((1,0,0));direction.normalize();p+=direction*.08;direction.y-=.25
  q=direction.to_track_quat('-Z','Y')
  floor=max((i for i,f in enumerate(floors) if p.y>=f),default=0)
  data['securityCameras'].append(dict(name='KAM '+o.name.split('.')[-1],position=list(p),rotation=[q.x,q.y,q.z,q.w],floor=floor,fov=72))
screen=new('Monitoring screen',[32.37,4.85,13.48]);screen['rotation']=[0,.70710678,0,.70710678];data['director']['MonitoringScreen']=screen['id']
screen['active']=False
def zone(k,p,size):
 n=ref(k);n.update(position=p,rotation=[0,0,0,1],scale=[1,1,1],colliders=[dict(center=[0,0,0],size=size,enabled=True,trigger=True)])
zone('ExitZone',[32,4.6,3.5],[4,3,5]);zone('EndZone',[35,3,3.5],[3,4,4]);zone('GeneratorRoom',[16,1.4,-39],[12,3,10])
# Apply the four approved location comments. Positions are player feet in Y-up meters.
notes_path=ROOT/'dev-notes/locations.json'
notes_document=json.loads(notes_path.read_text(encoding='utf8')) if notes_path.exists() else {'notes':[]}
notes={note['id']:note for note in notes_document.get('notes',[])}
annotation_ids=['2d547a13-7ca6-4ab1-9a1d-8e66a92876bb','fd002fd4-9004-4ba7-9821-d19e9ce6a458','ebd1fbee-3c89-4af0-9ba8-23f505072cae','7247f9d8-f9cf-4556-9512-0b3d5900c7f8']
# Retain the approved placements even if their review comments are later removed.
annotation_defaults={
 annotation_ids[0]:[17.932100586392632,.019985701856901766,-50.57389375679157],
 annotation_ids[1]:[19.284863454607613,.019998566355358238,-36.49023402268353],
 annotation_ids[2]:[-7.563901826164476,.019998151756301458,-36.943570381057256],
 annotation_ids[3]:[-7.563901826164476,.019998151756301458,-36.943570381057256],
}
def note_position(note_id):
 values=notes.get(note_id,{'position':annotation_defaults[note_id]})['position']
 if len(values)!=3 or not all(isinstance(v,(int,float)) and math.isfinite(v) for v in values):raise ValueError('Invalid location comment '+note_id)
 return Vector(values)
def below(node,root_id):
 while node:
  if node['id']==root_id:return True
  node=lookup.get(node['parent'])
 return False
def relocate(node,transform):
 original=world(node)
 for item in data['items']:
  if below(lookup[item['id']],node['id']):
   for field in ('HomePosition','Anchor'):
    value=item[field];point=transform@Vector((value['x'],value['y'],-value['z']));item[field]=dict(x=point.x,y=point.y,z=-point.z)
 node['parent']='1471507226';pose(node,transform@original)

# The security puzzle sits on the guard's desk, and its lever releases the exit.
terminal=next(i for i in data['items'] if i['Kind']==8)
terminal_node=lookup[terminal['id']]
relocate(terminal_node,Matrix.Translation(Vector((31.25,4.58,13.18))-world(terminal_node).translation))
exit_item=next(i for i in data['items'] if i['Kind']==9)
exit_item['id']=parts['Lever Arm.001']['id']
exit_item['Prompt']='Otwórz drzwi dźwignią po zhakowaniu terminala'

# Keep the visual body and all generator controls together, larger, with the fuel hose controls.
generator_mark=note_position(annotation_ids[0]);generator_factor=1.0
source_bounds=[world(parts['Generator Body'])@(basis@Vector(corner)) for corner in bpy.data.objects['Generator Body'].bound_box]
base=Vector(((min(p.x for p in source_bounds)+max(p.x for p in source_bounds))/2,min(p.y for p in source_bounds),(min(p.z for p in source_bounds)+max(p.z for p in source_bounds))/2))
generator_transform=Matrix.Translation(base-generator_mark)
generator_keys={str(data['director'][field]) for field in ['GeneratorBody','FuelInlet','FuelNeedle','Starter','Can','EngineAudio','EffectAudio','FuelText']}
generator_keys.update(n['id'] for n in data['nodes'] if n['name'] in ['Fuel can workbench','SZARPAK / DWA MOCNE POCIAGNIECIA','A / AGREGAT'])
generator_keys.update(item['id'] for item in data['items'] if item['Kind']==6 and item['Index']==0)
for key in generator_keys:
 if key != str(data['director']['GeneratorBody']):relocate(lookup[key],generator_transform)

# The source lever is the interactive starter; the old pull handle is hidden.
lever=parts.get('Generator Lever')
if lever:
 starter_item=next(i for i in data['items'] if i['Kind']==7)
 ref('Starter')['active']=False
 starter_item['id']=lever['id'];starter_item['Prompt']='Obróć dźwignię agregatu'
 data['director']['Starter']=lever['id']

# Place the starter and gauge on the enlarged housing.
body_points=source_bounds
body_center=Vector(((min(p.x for p in body_points)+max(p.x for p in body_points))/2,(min(p.y for p in body_points)+max(p.y for p in body_points))/2,(min(p.z for p in body_points)+max(p.z for p in body_points))/2))
body_top=max(p.y for p in body_points);body_front=max(p.z for p in body_points)
for field,point in [('FuelNeedle',(body_center.x+.28,body_top+.08,body_front+.05)),('FuelText',(body_center.x,body_top+.28,body_front+.1))]:
 n=ref(field);relocate(n,Matrix.Translation(Vector(point)-world(n).translation))
socket=next(lookup[item['id']] for item in data['items'] if item['Kind']==6 and item['Socket'] and item['Index']==0)
relocate(socket,Matrix.Translation(Vector((body_center.x+.65,body_center.y,body_front+.08))-world(socket).translation))

# Remove obsolete generator signs and the old green instruction plates.
for n in data['nodes']:
 if n['name'] in ['SZARPAK / DWA MOCNE POCIAGNIECIA','A / AGREGAT','Generator status plate','Generator instruction plate']:
  n['active']=False
# The cable panel faces the marked standing position along the east wall.
wire_mark=note_position(annotation_ids[1]);panel=next(n for n in data['nodes'] if n['name']=='Fuse box')
panel_center=world(panel).translation.copy()
wire_transform=Matrix.Translation(Vector((wire_mark.x+.45,1.35,wire_mark.z)))@Matrix.Rotation(math.pi/2,4,'Y')@Matrix.Translation(-panel_center)
wire_keys={n['id'] for n in data['nodes'] if n['parent']=='1208627503' and n['id'] not in generator_keys}
for key in wire_keys:relocate(lookup[key],wire_transform)

# Cable stations use a consistent row of larger plugs and matching sockets.
def game_material(key,color,metalness=0):
 data['materials'][key]=dict(name=key,color=[*color,1],emissive=[0,0,0],roughness=.55,metalness=metalness,map=None,normalMap=None,repeat=[1,1],transparent=False)
 return key
rubber=game_material('game:cable rubber',[.035,.04,.045]);silver=game_material('game:connector metal',[.5,.55,.57],.65)
wire_colors=[game_material('game:wire '+str(i),c) for i,c in enumerate([[.65,.025,.02],[.025,.22,.75],[.85,.72,.035],[.055,.065,.07]])]
green=game_material('game:earth stripe',[.025,.4,.06])
def child_shape(name,parent,kind,scale,material,position=(0,0,0)):
 n=new(name,position,parent=parent,primitive=kind,materials=[material]);n['scale']=list(scale);return n

def rebuild_connector(n,position,material,socket=False):
 for old in list(data['nodes']):
  if old['id']!=n['id'] and below(old,n['id']):old['active']=False
 n.update(parent='1471507226',position=list(position),rotation=[0,0,-math.sqrt(.5),math.sqrt(.5)],scale=[1,1,1],active=True)
 n['colliders']=[dict(center=[0,0,0],size=[.25,.25,.25],enabled=True,trigger=False)]
 child_shape(n['name']+' grip',n['id'],'cylinder',[.15,.075,.15],material)
 child_shape(n['name']+' collar',n['id'],'cylinder',[.18,.025,.18],rubber,(0,-.055,0))
 if socket:child_shape(n['name']+' socket ring',n['id'],'torus',[.145,.145,.145],silver,(0,.075,0))
 else:child_shape(n['name']+' pin',n['id'],'cylinder',[.07,.04,.07],silver,(0,.11,0))

socket_slots=[2,0,3,1]
for index in range(4):
 z=wire_mark.z+(.72-socket_slots[index]*.48)
 for is_socket in (False,True):
  item=next(i for i in data['items'] if i['Kind']==5 and i['Index']==index and bool(i['Socket'])==is_socket)
  loose_z=wire_mark.z+(.72-index*.48)
  n=lookup[item['id']];rebuild_connector(n,(wire_mark.x+.13,1.05,z) if is_socket else (wire_mark.x+.13,1.45,loose_z),wire_colors[index],is_socket)
  anchor=Vector((wire_mark.x+.31,2.1,loose_z));item['Anchor']=dict(x=anchor.x,y=anchor.y,z=-anchor.z)
  if index==2:child_shape('PE green band '+str(is_socket),n['id'],'cylinder',[.154,.017,.154],green)
  label=new(('Gniazdo ' if is_socket else 'Przewód ')+['L1','N','PE','L2'][index],(wire_mark.x+.08,.83 if is_socket else 1.68,z if is_socket else loose_z),text=dict(text=['L1','N','PE','L2'][index],size=.013,fontSize=64,color=dict(r=.93,g=.96,b=.9),anchor=4));label['rotation']=[0,-math.sqrt(.5),0,math.sqrt(.5)]
# Old labels and indicator blocks are replaced by the larger socket rings.
for n in data['nodes']:
 if n['id'] in wire_keys and (n.get('text') or n['name']=='Wire success LED'):n['active']=False

# Fuel comes from the source tank through a draggable hose, with no carried can or pouring.
can=ref('Can');cap_item=next(i for i in data['items'] if i['Kind']==4)
for old in list(data['nodes']):
 if old['id']!=can['id'] and below(old,can['id']):old['active']=False
for n in data['nodes']:
 if n['name']=='Fuel can workbench':n['active']=False
ref('FuelNeedle')['active']=False
for item in data['items']:
 if item['id']==can['id']:item['Kind']=14;item['Prompt']='Chwyć rurę paliwową'
 if item['id']==data['director']['FuelInlet']:item['Socket']=1;item['Prompt']='Podłącz rurę do Fuel Input'
data['items']=[i for i in data['items'] if i['id']!=cap_item['id']]

input_part=parts['Fuel Input'];input_bounds=[world(input_part)@(basis@Vector(c)) for c in bpy.data.objects['Fuel Input'].bound_box]
input_center=sum(input_bounds,Vector())/8
input_world=world(input_part);input_axis=(input_world.to_3x3()@Vector((0,1,0))).normalized();input_rotation=input_axis.to_track_quat('Y','Z')
inlet=ref('FuelInlet')
for old in list(data['nodes']):
 if old['id']!=inlet['id'] and below(old,inlet['id']):old['active']=False
inlet.update(parent='1471507226',position=list(input_center),rotation=[input_rotation.x,input_rotation.y,input_rotation.z,input_rotation.w],scale=[1,1,1],active=True,colliders=[dict(center=[0,0,0],size=[.32,.32,.32],enabled=True,trigger=False)])
input_part['parent']=inlet['id'];pose(input_part,world(inlet).inverted()@input_world)
output_part=parts['Fuel Output'];output_bounds=[world(output_part)@(basis@Vector(c)) for c in bpy.data.objects['Fuel Output'].bound_box]
output_center=sum(output_bounds,Vector())/8
station=new('Fuel Output station',output_center)
for name in ['Cylinder','Fuel Output']:
 n=parts[name];matrix=world(n);n['parent']=station['id'];pose(n,world(station).inverted()@matrix)
station['name']='Zbiornik paliwa · Fuel Output'
data['items'].append(dict(id=station['id'],Kind=15,Index=0,Socket=0,Prompt='Chwyć rurę przy Fuel Output',HomePosition=dict(x=output_center.x,y=output_center.y,z=-output_center.z),Anchor=dict(x=0,y=0,z=0),Spout='0',Indicator='0',Line='0'))
anchor=output_center+Vector((.12,0,0))
rebuild_connector(can,anchor+Vector((.45,.05,.15)),rubber)
can['name']='Rura paliwowa'
for item in data['items']:
 if item['id']==can['id']:item['Anchor']=dict(x=anchor.x,y=anchor.y,z=-anchor.z)
data['director']['FuelOutput']=output_part['id'];data['director']['FuelInput']=input_part['id'];data['director']['FuelHose']=can['id']
# Socket rings are the visible connection indicators.
for item in data['items']:
 if item['Kind']==5 and item['Socket']:
  n=lookup[item['id']];item['Indicator']=next(c['id'] for c in data['nodes'] if c['parent']==n['id'] and c['name'].endswith('socket ring'))

# Large supply connectors remain two ends of one visible cable.
for item in data['items']:
 if item['Kind']!=6:continue
 n=lookup[item['id']]
 if item['Index']==0:
  mark=notes.get('c1123733-7dda-4184-a8b6-abafe72c4af8',{}).get('position',[input_center.x+1,.02,input_center.z+.4])
  point=(mark[0]+.32,mark[1]+.30,mark[2]) if item['Socket'] else (mark[0],mark[1]+.14,mark[2])
  anchor=Vector((mark[0],mark[1]+.12,mark[2]))
 else:
  point=(wire_mark.x+.13,.52,wire_mark.z+.92) if item['Socket'] else (wire_mark.x-.72,.42,wire_mark.z+.9)
  anchor=Vector((wire_mark.x-.4,.12,wire_mark.z+.95))
 rebuild_connector(n,point,wire_colors[1],bool(item['Socket']));item['Anchor']=dict(x=anchor.x,y=anchor.y,z=-anchor.z)
 item['Indicator']=next((c['id'] for c in data['nodes'] if c['parent']==n['id'] and c['name'].endswith('socket ring')),'0')
for field,text,point,yaw in [('FuseText','PRZEWODY 0/4\nKABEL SIŁOWY 0/2',(wire_mark.x+.02,2.27,wire_mark.z),-math.pi/2),('FuelText','RURA PALIWA\nNIEPODŁĄCZONA',(body_center.x,body_top+.25,body_front+.08),0)]:
 ref(field)['active']=False
 label=new(field+' connection status',point,text=dict(text=text,size=.012,fontSize=64,color=dict(r=.86,g=.94,b=.8),anchor=4));label['rotation']=[0,math.sin(yaw/2),0,math.cos(yaw/2)];data['director'][field]=label['id']

# Rotate the complete Big Door assembly around the authored hinge.
hinge_object=bpy.data.objects['Big Door Hinge'];hinge_matrix=basis@hinge_object.matrix_world@basis.inverted()
turn=new('Big Door turn',hinge_matrix.translation)
turn['slidingDoor']=dict(pivot=turn['id'],slideObject=parts['Big Door Spin']['id'],translation=[.65,0,0],angle=math.pi/2,range=6,slideDuration=.55,turnDuration=.9)
data['director']['BigDoor']=turn['id']
for obj in [hinge_object,*hinge_object.children_recursive]:
 if obj.name=='Big Door Step':continue
 n=parts[obj.name];parent=parts.get(obj.parent.name) if obj.parent and obj!=hinge_object else turn
 absolute=basis@obj.matrix_world@basis.inverted();n['parent']=parent['id'];pose(n,world(parent).inverted()@absolute)
# The note identifies the approach, while the assembly retains its authored hinge position.
turn['slidingDoor']['approach']=list(note_position(annotation_ids[2]))
data['director']['ServiceDirections']='W piwnicy przejdź przez metalowe drzwi Big Door. Agregat jest w głębi pomieszczenia, a przewody przy wschodniej ścianie.'
zone('GeneratorRoom',[5.8,1.4,-42],[30.4,3,22])
zone('StairZone',[-24,2,-39.8],[5.5,5,4])
# Source equipment is exported independently from this same file for held items.
data['equipmentModels']={}
for kind,name in [('flashlight','Flashlight Body'),('radio','Radio')]:
 obj=bpy.data.objects.get(name)
 if not obj:continue
 bpy.ops.object.select_all(action='DESELECT');obj.select_set(True)
 path='buildings/'+kind+'.glb';bpy.ops.export_scene.gltf(filepath=str(ASSETS/path),export_format='GLB',use_selection=True,export_animations=False)
 data['equipmentModels'][kind]=path
# Keep only used materials. All published texture files come from packed source images.
used={m for n in data['nodes'] for m in n.get('materials',[]) if m}
data['materials']={k:v for k,v in data['materials'].items() if k in used}
data['floorMaps']=[sorted(p) for p in plans]
# Keep the fingerprint in sync with schoolModelPlugin.ts across Git checkouts.
fingerprint=hashlib.sha256(source.read_bytes())
for path in (ROOT/'sources/school/gameplay.json',Path(__file__),notes_path):
 if path != notes_path or path.exists():
  fingerprint.update(path.read_bytes().replace(b'\r\n',b'\n'))
data['report']=dict(missingAssets=[],building=dict(source=source.name,sha256=fingerprint.hexdigest(),meshes=list(parts),units='meters, Y-up',glb='',floors=floors,appliedAnnotationIds=annotation_ids),packedTextures=len(published),exporter='school_export.py')
(ASSETS/'school-geometry.bin').write_bytes(buffer)
(ASSETS/'school-campus.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('SCHOOL_EXPORTED',len(parts),'meshes',len(buffer),'bytes',len(published),'packed images')
