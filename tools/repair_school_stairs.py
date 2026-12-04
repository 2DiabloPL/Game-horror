"""Fit the authored stair flights, landings and rails in memory during export."""
import bpy
from mathutils import Vector

def repair_school_stairs():
    # A newer or older school file may miss objects this repair expects. Every lookup
    # is optional, so one renamed object can no longer abort the whole export.
    hidden=globals().setdefault('HIDDEN_BY_EXPORT',[])
    def warn(message):print('SCHOOL_EXPORT_WARNING',message)
    def hide(obj):
        if obj.name not in hidden:hidden.append(obj.name)
        try:obj.hide_set(True)
        except Exception as error:warn('nie można ukryć',obj.name,'-',error)

    if not bpy.data.objects.get('Bieg dolny L1'):
        warn('brak autorskich biegów schodów — pomijam dopasowanie schodów')
        return
    collection=bpy.data.collections.get('03 • Klatki schodowe') or next(
        (c for c in bpy.data.collections if c.name.startswith('03')),None)
    if collection is None:warn('brak kolekcji schodów — nowe poręcze nie zostaną dodane')
    rail=bpy.data.objects.get('Poręcz biegu')
    rail_material=None
    if rail and rail.type=='MESH' and rail.data.materials:rail_material=rail.data.materials[0]
    if rail_material is None:
        rail_material=bpy.data.materials.get('Metal') or bpy.data.materials.get('Poręcz')
        warn('brak materiału poręczy — używam zastępczego')
    if rail_material is None:
        rail_material=bpy.data.materials.new('Stair rail')
        rail_material.diffuse_color=(.1,.1,.1,1)

    def resize(obj,xlo,xhi,ylo=None,yhi=None):
        try:
            obj.data=obj.data.copy()
            points=[obj.matrix_world@v.co for v in obj.data.vertices]
            if not points:return
            bounds=[(min(p[a] for p in points),max(p[a] for p in points)) for a in range(3)]
            inverse=obj.matrix_world.inverted()
            for vertex,p in zip(obj.data.vertices,points):
                for axis,lo,hi in [(0,xlo,xhi),(1,ylo,yhi)]:
                    if lo is None:continue
                    oldlo,oldhi=bounds[axis]
                    # A flat or degenerate axis has no range to scale; keep it as authored.
                    if abs(oldhi-oldlo)<1e-6:continue
                    p[axis]=lo+(p[axis]-oldlo)*(hi-lo)/(oldhi-oldlo)
                vertex.co=inverse@p
            uv=obj.data.uv_layers.active
            if uv:
                for face in obj.data.polygons:
                    normal=obj.matrix_world.to_3x3().inverted().transposed()@face.normal
                    axis=max(range(3),key=lambda a:abs(normal[a]))
                    for li in face.loop_indices:
                        p=obj.matrix_world@obj.data.vertices[obj.data.loops[li].vertex_index].co
                        uv.data[li].uv=((p.y if axis==0 else p.x)/2,(p.y if axis==2 else p.z)/2)
            obj.data.update()
        except Exception as error:
            warn('nie udało się dopasować',obj.name,'-',error)

    for obj in list(bpy.data.objects):
        name=obj.name
        if name=='Annotated stair top landing':hide(obj)
        if name.startswith(('Obrzeże szybu ','Zamknięcie za spocznikiem ','Poręcz biegu','Annotated stair railing')) or (name.split('.')[0]=='Słupek' and any(c.name.startswith('Schody') for c in obj.users_collection)):
            hide(obj)
        if name.startswith('Bieg '):
            left=' L' in name
            upper=name.startswith('Bieg górny')
            resize(obj,22.89 if upper else (25.55 if left else 24.8), (25.32246 if left else 24.58) if upper else (27.45 if left else 26.94))
        if name.startswith('Półpiętro L') or name=='Annotated stair turn landing':
            resize(obj,22.89,27.45,-40.70,-38.31144 if name.startswith('Półpiętro') else -38.3)
        if name.startswith('Półpiętro R'):
            resize(obj,22.89,26.94,32.25,34.16)
        if name.startswith('Spocznik piętra L'):
            resize(obj,22.89,27.45,-35.31144,-34.9)
        if name.startswith('Annotated basement step A '):resize(obj,22.89,25.32246)
        if name.startswith('Annotated basement step B '):resize(obj,25.55,27.45)
        if name.startswith(('Annotated basement step A ','Annotated basement step B ')):
            # Overlap the risers vertically; the original 16 cm slabs left 6 mm gaps.
            try:
                inverse=obj.matrix_world.inverted()
                points=[obj.matrix_world@v.co for v in obj.data.vertices]
                if not points:continue
                middle=(min(p.z for p in points)+max(p.z for p in points))/2
                for vertex,p in zip(obj.data.vertices,points):
                    if p.z<middle:p.z-=.02
                    vertex.co=inverse@p
                obj.data.update()
            except Exception as error:
                warn('nie udało się pogrubić stopnia',obj.name,'-',error)

    def bar(name,a,b,width=.045):
        if collection is None:return
        a,b=Vector(a),Vector(b)
        delta=b-a
        if delta.length<1e-6:return
        try:
            bpy.ops.mesh.primitive_cube_add(size=1,location=(a+b)/2)
            obj=bpy.context.object
            obj.name=name
            obj.rotation_euler=delta.to_track_quat('Z','Y').to_euler()
            obj.dimensions=(width,width,delta.length)
            obj.data.materials.append(rail_material)
            for owner in list(obj.users_collection):owner.objects.unlink(obj)
            collection.objects.link(obj)
        except Exception as error:
            warn('nie udało się dodać poręczy',name,'-',error)

    # The expanded landing reaches beyond the old basement shell; enclose it.
    wall_material=bpy.data.materials.get('Basement Wall')
    if collection is None or wall_material is None:
        warn('brak ścian piwnicy lub ich materiału — pomijam domknięcie szybu')
    else:
        for name,position,dimensions in [
            ('Basement stair rear wall',(25.17,-40.78,1.68),(4.72,.18,3.38)),
            ('Basement stair left wall',(22.81,-37.99,1.68),(.18,5.74,3.38)),
            ('Basement stair right wall',(27.53,-37.99,1.68),(.18,5.74,3.38)),
        ]:
            try:
                bpy.ops.mesh.primitive_cube_add(size=1,location=position)
                wall=bpy.context.object
                wall.name=name
                wall.dimensions=dimensions
                wall.data.materials.append(wall_material)
                for owner in list(wall.users_collection):owner.objects.unlink(wall)
                collection.objects.link(wall)
            except Exception as error:
                warn('nie udało się dodać ściany',name,'-',error)

    def rail(x,y0,y1,z0,z1):
        bar('Stair handrail',(x,y0,z0+.95),(x,y1,z1+.95))
        bar('Stair midrail',(x,y0,z0+.48),(x,y1,z1+.48),.025)
        for t in [0,.5,1]:
            y=y0+(y1-y0)*t
            z=z0+(z1-z0)*t
            bar('Stair post',(x,y,z),(x,y,z+.95))

    for base,top in [(.02,3.34),(3.34,7.14),(7.14,10.97)]:
        middle=(base+top)/2
        rail(25.52,-35.31144,-38.31144,base,middle)
        rail(25.35,-38.31144,-35.31144,middle,top)
        bar('Stair rail turn',(25.35,-38.31144,middle+.95),(25.52,-38.31144,middle+.95))
        bar('Stair rail turn',(25.35,-35.31144,top+.95),(25.52,-35.31144,top+.95))
        rail(24.77,37.16,34.16,base,middle)
        rail(24.61,34.16,37.16,middle,top)
        bar('Stair rail turn',(24.61,34.16,middle+.95),(24.77,34.16,middle+.95))
        bar('Stair rail turn',(24.61,37.16,top+.95),(24.77,37.16,top+.95))
    bpy.context.view_layer.update()

repair_school_stairs()
