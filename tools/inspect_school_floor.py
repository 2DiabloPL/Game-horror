import bpy,json
from pathlib import Path
out={}
for name in ['F0R Floor','F1R Floor','F2R Floor','F0L Floor','F1L Floor','F2L Floor','BR Floor','F0L Walls','F0R Walls','F1R Walls','BR Walls']:
    o=bpy.data.objects[name]
    out[name]={'verts':[[round(c,3) for c in (o.matrix_world@v.co)] for v in o.data.vertices],'polys':[list(p.vertices) for p in o.data.polygons]}
Path('output/school-floor-geometry.json').write_text(json.dumps(out),encoding='utf-8')


