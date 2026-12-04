import bpy,json
r=[]
for m in bpy.data.materials:
 r.append({'name':m.name,'diffuse':list(m.diffuse_color),'nodes':[(n.name,n.type,{i.name:list(i.default_value) if hasattr(i.default_value,'__len__') and not isinstance(i.default_value,str) else i.default_value for i in n.inputs if i.name in ['Base Color','Roughness','Metallic','Alpha']}) for n in m.node_tree.nodes] if m.node_tree else []})
print('MATERIALS',json.dumps(r))
