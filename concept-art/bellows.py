"""Run blender -b -P concept-art/bellows.py from the project root."""
import bpy
import bmesh
import json
import base64
import math
from math import pi, sin, cos
from pathlib import Path
from mathutils.bvhtree import BVHTree

bpy.ops.wm.read_factory_settings(use_empty=True)
kit = {}
lime=(.68,.83,.018)
cream=(1,.84,.68)
black=(.018,.014,.036)

def loft(name, rings, radius, color=lime, copies=((0,0,0),)):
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
    bevel=obj.modifiers.new('Rolled lip','BEVEL')
    bevel.width=radius
    bevel.segments=3
    bevel.angle_limit=.32
    bevel.harden_normals=True
    if radius:
        obj.modifiers.new('Reflections','WEIGHTED_NORMAL').weight=65
    else:
        bevel.show_viewport=bevel.show_render=False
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

# Broad chamfers on the deck read clearly from the chase camera.
profile=[(.86,0),(1,.27),(1,.55),(.94,.81),(.79,1),(.35,1)]
profile=profile+[(-x,y) for x,y in reversed(profile)]
loft('rescueDeck',[[(x*w,lo+(hi-lo)*y,z) for x,y in profile]
     for z,w,lo,hi in [(-1.78,.57,.32,.54),(-1.4,1.03,.32,.69),
       (-.72,1.12,.32,.76),(.88,1.11,.32,.74),(1.45,.97,.33,.68),(1.71,.76,.39,.59)]],.024)

# Project the markings onto the evaluated deck so they follow its bevels.
deck_tree=BVHTree.FromObject(bpy.data.objects['rescueDeck'],bpy.context.evaluated_depsgraph_get())
for side in (-1,1):
    def panel(u,v,lift):
        x,z=side*(.603+u*.238),1.345+v*.164-u*.062
        hit,_,_,_=deck_tree.ray_cast((x,-z,2),(0,0,-1))
        return (x,round(hit.z+lift,5),z)
    layers=[[(0,0),(1,0),(1,1),(0,1)]]
    for j in range(3):
        u=.085+j*.263
        layers.append([(u,.14),(u+.125,.14),(u+.261,.86),(u+.136,.86)])
    def tiles(layer,lift):
        def sample(s,t):
            a,b,c,d=layer
            uv=[(a[k]*(1-s)+b[k]*s)*(1-t)+(d[k]*(1-s)+c[k]*s)*t for k in range(2)]
            return panel(*uv,lift)
        return [[sample(i/5,j/5),sample((i+1)/5,j/5),sample((i+1)/5,(j+1)/5),sample(i/5,(j+1)/5)]
                for i in range(5) for j in range(5)]
    kit['hazard'+str(side)]=[tiles(layer,.019 if i else .014) for i,layer in enumerate(layers)]
    # Service hatches sit between each rear brace and the center cowling.
    def panel(u,v,lift):
        x,z=side*(.295+u*.205),1.12+v*.475-u*.035
        hit,_,_,_=deck_tree.ray_cast((x,-z,2),(0,0,-1))
        return (x,round(hit.z+lift,5),z)
    outline=[(.03,.10),(.93,0),(1,.88),(.15,1)]
    cover=[(.095,.155),(.87,.075),(.93,.82),(.20,.92)]
    inlay=[(.27,.27),(.77,.22),(.81,.70),(.34,.76)]
    louvers=[]
    for v in (.30,.425,.55,.675):
        louvers.append([(.36,v),(.724,v-.034),(.733,v+.015),(.37,v+.045)])
    kit['hatch'+str(side)]=[tiles(layer,.013+.003*i) for i,layer in enumerate([outline,cover,inlay,*louvers])]

# A continuous, pleated skirt split into the original two breakaway halves.
for side in (-1,1):
    rings=[]
    for i in range(97):
        a=i*pi/96
        c=cos(a)
        x=side*1.065*sin(a)**.72
        z=1.65*math.copysign(abs(c)**.72,c)
        nx,nz=side*1.65*sin(a)**1.28,1.065*math.copysign(abs(c)**1.28,c)
        length=(nx*nx+nz*nz)**.5
        nx,nz=nx/length,nz/length
        pleat=(1,.984,.92,.984)[i%4]
        rings.append([(x+nx*.205*cos(b)*pleat,.236+.213*sin(b)*pleat,z+nz*.205*cos(b)*pleat)
                      for b in [j*pi/8 for j in range(16)]])
    loft('skirt'+str(side),rings,0,black)

# The rear plate wraps into the corners, with the lens in its central recess.
bumper=[(.426,-.057),(.412,-.02),(.427,.035),(.451,.068),
        (.581,.068),(.607,.034),(.611,-.022),(.583,-.057)]
loft('rearValance',[[(x,.505+(y-.52)*scale,z+offset) for y,z in bumper]
     for x,offset,scale in [(-.64,1.712,.72),(-.55,1.716,1),(-.48,1.718,1),
                           (.48,1.718,1),(.55,1.716,1),(.64,1.712,.72)]],.013,black)

for name,cross,color in [
    ('fanDuct',[(.348,-.34),(.387,-.46),(.421,-.42),(.445,-.08),(.455,-.025),(.433,.034),(.371,.034),(.345,.003)],(1,.12,.023)),
    ('fanLip',[(.348,-.018),(.371,-.021),(.412,-.019),(.412,.025),(.378,.049),(.353,.038)],black)]:
    rings=[[(r*cos(a),r*sin(a),z) for r,z in cross] for a in [i*2*pi/48 for i in range(49)]]
    loft(name,rings,.005,color,[(s*.485,1.14,1.158) for s in (-1,1)])
    for obj in bpy.context.scene.objects:
        if obj.data==bpy.data.meshes[name]:
            obj.scale=(.82,.89,.82)

for name,lo,hi,lift,color in [('fanBlade',-.23,.23,0,(.10,.12,.15)),('fanEdge',.165,.224,.012,(.42,.48,.53))]:
    rings=[]
    for i in range(9):
        t=i/8
        r=.079+.258*t
        a=.59*t**1.4
        rings.append([(r*cos(a+b),r*sin(a+b),lift+z+.065*b-.038*t)
                      for b,z in [(lo,-.01),(hi,-.01),(hi,0),(lo,0)]])
    loft(name,rings,.002,color)
    part=bpy.data.objects[name]
    for j in range(2):
        for i in range(8):
            item=part if j==i==0 else part.copy()
            if item!=part:bpy.context.collection.objects.link(item)
            item.location=((2*j-1)*.485,-(1.158-.028*.89),1.14)
            item.rotation_euler.y=i*pi/4
            item.scale=(.82,.89,.82)

# A tileable relief atlas for stamped fasteners, fine dings and grooves.
size=128
height=[]
for j in range(size):
    for i in range(size):
        x,y=i/size,j/size
        r=((x-.5)**2+(y-.5)**2)**.5
        fastener=max(0,1-r/.11)**1.5
        grain=.009*sin(2*pi*(11*x+7*y))*sin(2*pi*(3*x-13*y))
        groove=.024*cos(2*pi*x*4)**16
        scratch=max(0,1-abs(sin(2*pi*(2*x+y)))/.09)*sin(pi*y)**16
        height.append(.15*fastener+grain-groove-.018*scratch)
data=bytearray()
for j in range(size):
    for i in range(size):
        dx=height[j*size+(i+1)%size]-height[j*size+(i-1)%size]
        dy=height[((j+1)%size)*size+i]-height[((j-1)%size)*size+i]
        data.extend((int(128-max(-127,min(127,dx*1600))),int(128-max(-127,min(127,dy*1600)))))
kit['relief']=base64.b64encode(data).decode()
bpy.context.scene.display.shading.color_type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path('concept-art/bellows.blend').resolve()),compress=True)
Path('bellows-kit.js').write_text('// Generated by concept-art/bellows.py in Blender\nexport default '+json.dumps(kit,separators=(',',':'))+'\n')
