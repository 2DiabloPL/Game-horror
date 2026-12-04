import bpy, json, math
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
scene=bpy.context.scene
for mat in bpy.data.materials:
    if mat.node_tree:
        bsdf=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if bsdf:mat.diffuse_color=bsdf.inputs['Base Color'].default_value
scene.render.engine='BLENDER_WORKBENCH'
scene.display.shading.light='STUDIO'
scene.display.shading.color_type='MATERIAL'
scene.display.shading.show_shadows=True
scene.display.shading.show_cavity=True
scene.display.shading.background_type='WORLD'
scene.world.color=(0.12,0.14,0.16)
scene.render.resolution_x=1600
scene.render.resolution_y=1600
scene.render.resolution_percentage=100
visible=[o for o in bpy.data.objects if o.type=='MESH' and o.visible_get() and not o.name.startswith(('PUT ','Human For Scale','LIGHTS AND'))]
camdata=bpy.data.cameras.new('Inspection Camera')
cam=bpy.data.objects.new('Inspection Camera',camdata);scene.collection.objects.link(cam);scene.camera=cam
camdata.type='ORTHO'
for level,prefixes in [('basement',('BL ','BR ','Shelf.','Generator','Fuel ','Piston','FlyWheel','Cylinder')),('ground',('F0L ','F0R ','Entrance ','Pillar ','Railing Bottom')),('first',('F1L ','F1R ','Connector '))]:
    selected=[o for o in visible if o.name.startswith(prefixes) and 'Roof' not in o.name and 'OutRoof' not in o.name]
    for o in bpy.data.objects:
        if o.type=='MESH': o.hide_render=o not in selected
    cam.location=(5,0,100);cam.rotation_euler=(0,0,0);camdata.ortho_scale=116
    scene.render.filepath=str(root/'output'/('school-plan-'+level+'.png'))
    bpy.ops.render.render(write_still=True)
for o in bpy.data.objects:
    if o.type=='MESH':o.hide_render=o not in visible
cam.location=(140,-160,135)
cam.rotation_euler=(Vector((4,0,6))-cam.location).to_track_quat('-Z','Y').to_euler();camdata.ortho_scale=150
scene.render.filepath=str(root/'output/school-source-iso.png');bpy.ops.render.render(write_still=True)
print('PREVIEWS_DONE')

