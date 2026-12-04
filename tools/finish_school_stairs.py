"""Consistent interior finishes and metre-based UVs around both stairwells."""
import bpy, bmesh
from mathutils import Vector

def finish_school_stairs(objects):
    floor=bpy.data.materials.get('Floor')
    plaster=bpy.data.materials.get('Podcień • tynk drobnoziarnisty')
    # Older school files have no authored stairwell materials to finish.
    if floor is None or plaster is None:
        print('SCHOOL_EXPORT_WARNING','brak materiałów schodów — pomijam wykończenie')
        return
    terrazzo=floor.copy()
    terrazzo.name='Stairwell terrazzo'
    lower=plaster.copy();lower.name='Stairwell lower plaster'
    upper=plaster.copy();upper.name='Stairwell upper plaster'
    for mat,color,roughness in [(terrazzo,(1,1,1,1),.88),(lower,(.62,.65,.60,1),.87),(upper,(.91,.90,.85,1),.96)]:
        bsdf=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if bsdf is None:continue
        bsdf.inputs['Base Color'].default_value=color
        bsdf.inputs['Roughness'].default_value=roughness
    zones=[[(22.89,27.45),(-40.7,-34.9)],[(22.89,26.94),(32.25,37.16)]]
    for obj in objects:
        if obj.type!='MESH' or not obj.data.polygons:continue
        whole=obj.name.startswith(('Bieg ','Półpiętro ','Spocznik piętra ','Annotated basement step ','Annotated stair turn landing'))
        building=any(word in obj.name for word in [' Walls',' Floor',' Roof']) or obj.name.startswith('Basement stair ')
        if not whole and not building:continue
        # One malformed mesh must not abort the export of the whole school.
        try:
            wall=' Walls' in obj.name or obj.name.startswith('Basement stair ')
            base={'F0':3.34,'F1':7.14,'F2':10.97}.get(obj.name[:2],.02)
            paint_height=base+1.2
            if wall:
                # Split at the paint line instead of inheriting irregular authoring polygons.
                bm=bmesh.new();bm.from_mesh(obj.data)
                cuts=[(2,paint_height)]+[(axis,edge) for zone in zones for axis,bounds in enumerate(zone) for edge in bounds]
                for axis,height in cuts:
                    point=Vector((0,0,0));point[axis]=height
                    direction=Vector((0,0,0));direction[axis]=1
                    plane=obj.matrix_world.inverted()@point
                    normal=obj.matrix_world.to_3x3().transposed()@direction
                    geometry=list(bm.verts)+list(bm.edges)+list(bm.faces)
                    if not geometry:break
                    bmesh.ops.bisect_plane(bm,geom=geometry,plane_co=plane,plane_no=normal,dist=.000001)
                bm.normal_update();bm.to_mesh(obj.data);bm.free();obj.data.update()
            uv=obj.data.uv_layers.active or obj.data.uv_layers.new(name='UVMap')
            normals=obj.matrix_world.to_3x3().inverted().transposed()
            for face in obj.data.polygons:
                points=[obj.matrix_world@obj.data.vertices[i].co for i in face.vertices]
                if not points:continue
                center=sum(points,points[0]*0)/len(points)
                zone=next((zone for zone in zones if all(lo-.02<=center[a]<=hi+.02 for a,(lo,hi) in enumerate(zone))),None)
                if not whole and zone is None:continue
                normal=normals@face.normal
                axis=max(range(3),key=lambda a:abs(normal[a]))
                if not whole and wall:
                    inward=sum((((lo+hi)/2)-center[a])*normal[a] for a,(lo,hi) in enumerate(zone))
                    if inward<=0:continue
                source=obj.data.materials[face.material_index] if face.material_index<len(obj.data.materials) else None
                finish=None
                if whole:finish=terrazzo
                elif source and source.name in ['Bottom Wall','Basement Wall','Top Wall']:
                    finish=lower if sum(p.z for p in points)/len(points)<paint_height else upper
                elif axis!=2 and (' Floor' in obj.name or ' Roof' in obj.name):finish=terrazzo
                if finish is None:continue
                slot=next((i for i,m in enumerate(obj.data.materials) if m==finish),None)
                if slot is None:
                    slot=len(obj.data.materials);obj.data.materials.append(finish)
                face.material_index=slot
                scale=1.2 if finish==terrazzo else 1.8
                for li in face.loop_indices:
                    p=obj.matrix_world@obj.data.vertices[obj.data.loops[li].vertex_index].co
                    uv.data[li].uv=((p.y if axis==0 else p.x)/scale,(p.y if axis==2 else p.z)/scale)
        except Exception as error:
            print('SCHOOL_EXPORT_WARNING','wykończenie schodów pominięte dla',obj.name,'-',error)

finish_school_stairs(selected)
