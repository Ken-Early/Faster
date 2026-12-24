"""Run blender -b -P concept-art/miata.py from the project root."""
import bpy
import bmesh
import json
from math import pi, sin, cos
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
kit = {}
pink=(1,.14,.42)
cream=(1,.84,.68)
black=(.018,.014,.036)

def loft(name, rings, radius, color=pink, copies=((0,0,0),)):
    count=len(rings[0])
    vertices=[(x,-z,y) for ring in rings for x,y,z in ring]
    faces=[list(range(count)),list(range(len(vertices)-count,len(vertices)))]
    for j in range(len(rings)-1):
        for i in range(count):
            a,b=j*count+i,j*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    for face in mesh.polygons:
        face.use_smooth=True
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,1)
    mesh.materials.append(mat)
    if name in ('deck','nose'):
        # Cut an open wheel well through each quarter panel, preserving the
        # inner sill. The separate rolled lip covers the top of the opening.
        center=1.21 if name=='deck' else -1.21
        arc=[(.407*cos(i*pi/24),.339+.398*sin(i*pi/24)) for i in range(25)]
        arc.extend([(-.407,-.1),(.407,-.1)])
        m=len(arc)
        for side in (-1,1):
            tool=bpy.data.meshes.new('Wheel clearance')
            verts=[(side*x,-center-z,y) for x in (.68,1.12) for z,y in arc]
            walls=[(i,(i+1)%m,m+(i+1)%m,m+i) for i in range(m)]
            tool.from_pydata(verts,[],walls+[list(range(m)),list(range(m,2*m))])
            bm=bmesh.new()
            bm.from_mesh(tool)
            bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
            bm.to_mesh(tool)
            bm.free()
            cutter=bpy.data.objects.new('Arch cutter',tool)
            bpy.context.collection.objects.link(cutter)
            cutter.hide_render=True
            cutter.hide_set(True)
            cut=obj.modifiers.new('Wheel arch','BOOLEAN')
            cut.object=cutter
            cut.operation='DIFFERENCE'
    bevel=obj.modifiers.new('Rolled lip','BEVEL')
    bevel.width=.008 if name in ('deck','nose') else radius
    bevel.segments=3
    bevel.angle_limit=.32
    bevel.harden_normals=True
    obj.modifiers.new('Reflections','WEIGHTED_NORMAL').weight=65
    bpy.context.view_layer.update()
    geo=obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    geo.calc_loop_triangles()
    points,normals,indices,lookup=[],[],[],{}
    def xyz(v):
        return tuple(round(a,5) for a in (v.x,v.z,-v.y))
    for tri in geo.loop_triangles:
        for i in tri.loops:
            key=(xyz(geo.vertices[geo.loops[i].vertex_index].co),xyz(geo.corner_normals[i].vector))
            if key not in lookup:
                lookup[key]=len(lookup)
                points.extend(key[0])
                normals.extend(key[1])
            indices.append(lookup[key])
    kit[name]=[points,normals,indices]
    for i,(x,y,z) in enumerate(copies):
        part=obj
        if i:
            part=obj.copy()
            bpy.context.collection.objects.link(part)
        part.location=(x,-z,y)

# A low central deck and rising fender crowns give the rear its two shoulders.
def coach(name,sections):
    half=[(.84,0),(.96,.09),(1,.27),(1,.72),(.973,.888),
          (.922,.98),(.842,1),(.748,.979),(.68,.947),(.39,.947)]
    profile=half+[(-x,y) for x,y in reversed(half)]
    loft(name,[[(x*w,lo+(hi-lo)*y,z) for x,y in profile] for z,lo,hi,w in sections],.028)

coach('deck',[(.665,.235,.869,.881),(.96,.198,.938,.904),(1.27,.195,.948,.923),
              (1.62,.204,.914,.921),(1.84,.216,.866,.888),(1.944,.261,.799,.804)])
coach('nose',[(-2.028,.237,.522,.664),(-1.945,.19,.638,.809),(-1.66,.18,.768,.899),
              (-1.23,.2,.822,.923),(-.75,.241,.86,.897),(-.518,.253,.851,.877)])
for s in (-1,1):
    loft('door'+str(s),[[(s*(x+w),y,z) for x,y in
          [(.72,.217),(.85,.217),(.893,.342),(.904,.65),(.886,.807),(.756,.807),(.716,.745)]]
          for z,w in [(-.659,0),(-.39,-.008),(.24,-.012),(.678,0)]],.026)

def ribbon(name,profile,rows,radius,color=pink):
    loft(name,[[(x,y+h*scale,z+d) for h,d in profile] for x,y,z,scale in rows],radius,color)

spans=[-.833,-.776,-.61,-.39,0,.39,.61,.776,.833]
ribbon('ducktail',[(-.08,-.068),(.017,-.081),(.038,.043),(.032,.079),(-.02,.077),(-.11,.032)],
       [(x,.893-.065*(x/.84)**4,1.825-.09*x*x,1-.42*(x/.84)**6) for x in spans],.013)
ribbon('valance',[(-.087,-.072),(.044,-.067),(.082,.013),(.047,.082),(-.02,.087),(-.083,.041)],
       [(x,.33+.035*(x/.84)**4,1.9-.129*x*x,1-.33*(x/.84)**6) for x in spans],.019)
ribbon('lip',[(-.019,-.055),(.024,-.04),(.015,.054),(-.022,.051)],
       [(x,.226+.043*(x/.84)**4,1.925-.126*x*x,1) for x in spans],.011,black)

def cushion(name,rows,color,copies):
    def rounded(a):
        return (1 if a>=0 else -1)*abs(a)**.56
    loft(name,[[(w*rounded(cos(i*pi/10)),h*rounded(sin(i*pi/10)),z) for i in range(20)]
               for z,w,h in rows],.007,color,copies)

cushion('headrest',[(-.082,.128,.087),(-.045,.156,.115),(.039,.156,.114),(.082,.131,.092)],
        cream,[(s*.409,1.158,.437) for s in [-1,1]])
cushion('bezel',[(-.046,.244,.109),(-.019,.264,.136),(.011,.257,.126),(.028,.239,.114)],
        black,[(s*.534,.566,1.969) for s in [-1,1]])
cushion('plate',[(-.025,.254,.109),(.002,.25,.106),(.014,.232,.092)],cream,[(0,.55,1.975)])
cushion('tonneau',[(-.171,.663,.071),(-.095,.755,.094),(.062,.757,.078),(.162,.612,.043)],
        black,[(0,.882,.748)])
loft('arch',[[(.014*cos(b),(.402+.042*sin(b))*sin(a),(.414+.042*sin(b))*cos(a))
              for b in [j*pi/5 for j in range(10)]] for a in [i*pi/24 for i in range(25)]],
     .003,pink,[(s*.922,.339,z) for s in [-1,1] for z in [-1.21,1.21]])
bpy.ops.object.camera_add(location=(0,-5.55,2.36))
cam=bpy.context.object
from mathutils import Vector
cam.rotation_euler=(Vector((0,-1,.71))-cam.location).to_track_quat('-Z','Y').to_euler()
bpy.context.scene.camera=cam
bpy.context.scene.display.shading.color_type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path('concept-art/miata.blend').resolve()),compress=True)
Path('miata-kit.js').write_text('// Generated by concept-art/miata.py in Blender\nexport default '+json.dumps(kit,separators=(',',':'))+'\n')
