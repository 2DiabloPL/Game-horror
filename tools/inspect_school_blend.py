import bpy, json
from mathutils import Vector
from pathlib import Path
report = {'file':bpy.data.filepath,'units':bpy.context.scene.unit_settings.system,'scale':bpy.context.scene.unit_settings.scale_length,'objects':[],'images':[]}
for obj in bpy.data.objects:
    item={'name':obj.name,'type':obj.type,'location':list(obj.location),'rotation':list(obj.rotation_euler),'scale':list(obj.scale),'parent':obj.parent.name if obj.parent else None,'hidden':obj.hide_render}
    if obj.type=='MESH':
        corners=[obj.matrix_world @ Vector(v) for v in obj.bound_box]
        item.update(vertices=len(obj.data.vertices),faces=len(obj.data.polygons),min=[min(v[i] for v in corners) for i in range(3)],max=[max(v[i] for v in corners) for i in range(3)],materials=[m.name if m else None for m in obj.data.materials])
    report['objects'].append(item)
for img in bpy.data.images:
    report['images'].append({'name':img.name,'path':img.filepath,'packed':bool(img.packed_file),'size':list(img.size)})
Path('output/blend-inspection.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print('INSPECTION',json.dumps(report))
