import bpy,json
from pathlib import Path
report=[]
deps=bpy.context.evaluated_depsgraph_get()
for o in bpy.data.objects:
    report.append({'name':o.name,'collections':[c.name for c in o.users_collection],'hide':o.hide_get(),'visible':o.visible_get(),'modifiers':[(m.name,m.type) for m in o.modifiers],'evaldimensions':list(o.evaluated_get(deps).dimensions)})
Path('output/blend-collections.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
