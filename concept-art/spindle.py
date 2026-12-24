"""Bake the Spindle kit with Blender. Run from the Faster root in background mode."""
import bpy
import json
import math
import base64
from math import sin, cos, pi
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
kit = {}

def bake(name, vertices, faces, radius, segments=3):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x,-z,y) for x,y,z in vertices], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for face in mesh.polygons:
        face.use_smooth = True
    if name=='cover':
        # Shallow pockets, with the blade of each louvre below the rolled lip.
        for i in range(4):
            z=.66+i*.119
            bpy.ops.mesh.primitive_cube_add(size=1,location=(0,-z,1.175-(z-.55)*.18))
            tool=bpy.context.object
            tool.dimensions=(.398,.084,.157)
            tool.rotation_euler.x=.178
            tool.hide_render=True
            tool.display_type='WIRE'
            cut=obj.modifiers.new('Vent recess','BOOLEAN')
            cut.object=tool
            cut.operation='DIFFERENCE'
            tool.select_set(False)
            tool.hide_set(True)
        bpy.context.view_layer.objects.active=obj
    bevel = obj.modifiers.new('Rolled edges','BEVEL')
    bevel.width = radius
    bevel.show_viewport=bevel.show_render=radius>0
    bevel.segments = segments
    bevel.angle_limit = .28
    bevel.harden_normals = True
    weighted = obj.modifiers.new('Panel normals','WEIGHTED_NORMAL')
    weighted.weight = 65
    bpy.context.view_layer.update()
    result = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    result.calc_loop_triangles()
    points, normals, indices, lookup = [], [], [], {}
    def convert(v):
        return tuple(round(n,5) for n in (v.x,v.z,-v.y))
    for tri in result.loop_triangles:
        for loop in tri.loops:
            p = convert(result.vertices[result.loops[loop].vertex_index].co)
            n = convert(result.corner_normals[loop].vector)
            if (p,n) not in lookup:
                lookup[p,n] = len(lookup)
                points.extend(p)
                normals.extend(n)
            indices.append(lookup[p,n])
    kit[name] = [points,normals,indices]
    print(name, len(indices)//3)
    obj.select_set(False)

def loft(name, rings, radius, segments=3):
    count = len(rings[0])
    faces = [list(range(count)),list(range((len(rings)-1)*count,len(rings)*count))]
    for row in range(len(rings)-1):
        for i in range(count):
            a,b = row*count+i,row*count+(i+1)%count
            faces.append((a,b,b+count,a+count))
    bake(name, sum(rings,[]), faces, radius, segments)

def shell(name, rows, bevel):
    rings = []
    for z,low,high,width in rows:
        rings.append([(x*width,low+(high-low)*y,z) for x,y in
                      [(.81,0),(1,.24),(.99,.70),(.78,.96),(.48,1),(-.48,1),
                       (-.78,.96),(-.99,.70),(-1,.24),(-.81,0)]])
    loft(name,rings,bevel)

shell('fairing',[(-1.78,.34,.63,.17),(-.72,.33,.89,.48),(.32,.35,.86,.55),
                 (1.12,.4,.84,.54),(1.4,.44,.79,.41)],.029)
for sign in [-1,1]:
    rings=[]
    for z,w,h in [(.14,.46,.96),(.56,.536,1.005),(1.09,.539,.983),(1.35,.415,.79)]:
        rings.append([(sign*x,y,z) for x,y in [(.19,.63),(.44,.56),(w+.04,.74),
                      (w,h-.085),(.332,h),(.235,h-.025)]])
    loft('shoulder'+str(sign),rings,.012,2)
loft('cover',[[(x*w,lo+(h-lo)*y,z) for x,y in [(.89,0),(1,.38),(.817,.939),(.73,1),
               (-.73,1),(-.817,.939),(-1,.38),(-.89,0)]]
              for z,lo,h,w in [(.08,.81,1.067,.34),(.55,.832,1.15,.35),
                               (1.1,.80,1.051,.30),(1.34,.775,.963,.245)]],.004,2)
shell('vent',[(-.036,-.017,.018,.186),(.036,-.017,.018,.186)],.009)
for name,profile in [('tank',[(-1.25,.066),(-1.17,.111),(-.89,.155),(.74,.155),(.84,.146)]),
                     ('tail',[(.825,.147),(.92,.141),(1.13,.086),(1.173,.07)])]:
    loft(name,[[(r*math.cos(i*math.pi/10),r*math.sin(i*math.pi/10),z)
                for i in range(20)] for z,r in profile],.012,2)

# A single crowned chevron wraps onto both shoulders, repeated around the axle.
rings = []
for x in [-.203,-.19,-.161,-.085,-.006,0,.006,.085,.161,.19,.203]:
    y=.431-.046*(abs(x)/.203)**5-(.006 if not x else 0)
    z=-.082*abs(x)/.203
    rings.append([(x,y+b,z+c) for b,c in [(-.052,-.077),(-.009,-.075),(0,0),(-.009,.075),(-.052,.077)]])
loft('tread',rings,.004,2)

# A swept vane with a narrow polished leading edge, instanced radially at runtime.
kit['bladeCount']=10
for name,start,end,lift in [('blade',-.18,.18,0),('bladeEdge',.109,.178,.003)]:
    rings=[]
    for i in range(15):
        t=i/14
        r=.049+.218*t
        a=.67*t**1.65
        rings.append([(r*cos(a+b),r*sin(a+b),lift+z+.012*(1-t)+.043*b)
                     for b,z in [(start,-.009),(end,-.009),(end,0),(start,0)]])
    loft(name,rings,0)

def tube(name,path,radius,squash=1):
    rings=[]
    for i,p in enumerate(path):
        axis=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        u=axis.cross(Vector((0,0,1) if name!='coil' else (0,1,0))).normalized()
        v=axis.cross(u)
        ring=[]
        for j in range(10):
            q=p+radius*(u*cos(j*pi/5)+v*sin(j*pi/5))
            ring.append((q.x,q.y/squash,q.z))
        rings.append(ring)
    loft(name,rings,0)

tube('coil',[Vector((.072*cos(i*pi/9),.073+.452*i/108,.072*sin(i*pi/9))) for i in range(109)],.027,.6)
for s in [-1,1]:
    path=[Vector((s*.435,.795,.215))]
    for j in range(9):
        a=.46+j*(pi/2-.46)/8
        path.append(Vector((s*(.181+.074*cos(a)),1.155+.074*sin(a),.05+.028*(1-sin(a)))))
    path.append(Vector((0,1.229,.05)))
    tube('hoop'+str(s),path,.036)

# Project the high-detail cover into an XZ atlas. RG carries normal X/Z,
# B is short-range occlusion, A encodes signed curvature (cavity to ridge).
cover=bpy.data.objects['cover']
cover.modifiers['Rolled edges'].segments=6
bpy.context.view_layer.update()
tree=BVHTree.FromObject(cover,bpy.context.evaluated_depsgraph_get())
size=256
data=bytearray()
directions=[Vector((cos(i*pi/6),sin(i*pi/6),.22+.48*(i%2))).normalized() for i in range(12)]
for j in range(size):
    for i in range(size):
        pos=Vector(((i+.5)*.74/size-.37,-(j+.5)*1.4/size,1.4))
        p,n,_,_=tree.ray_cast(pos,(0,0,-1))
        if p is None:
            data.extend((128,128,255,128))
            continue
        blocked=sum(tree.ray_cast(p+n*.001,d,.076)[0] is not None for d in directions if d.dot(n)>0)
        bend=0
        for axis in [(1,0,0),(0,1,0),(-1,0,0),(0,-1,0)]:
            q=tree.ray_cast(pos+Vector(axis)*.012,(0,0,-1))[0]
            if q is not None: bend+=(p-q).dot(n)
        data.extend((round(128+127*n.x),round(128-127*n.y),255-19*blocked,max(0,min(255,round(128+2400*bend)))))
kit['detail']=base64.b64encode(data).decode()
# Place linked copies of the export masters in their assembled positions for
# inspection. The game supplies the chassis, driver, hardware and other fittings.
def layout(name,placements,color):
    master=bpy.data.objects[name]
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,1)
    master.data.materials.append(mat)
    for i,(x,y,z,rx,rz,scale) in enumerate(placements):
        item=master
        if i:
            item=master.copy()
            bpy.context.collection.objects.link(item)
        item.location=(x,-z,y)
        item.rotation_euler=(rx,-rz,0)
        item.scale=scale
unit=(1,1,1)
dark=(.013,.016,.032)
for name in ('cover','fairing','shoulder1','shoulder-1','hoop1','hoop-1'):
    layout(name,[(0,0,0,0,0,unit)],dark if name.startswith('hoop') else (1,.133,.004))
layout('vent',[(0,1.134-(.11+i*.119)*.18,.66+i*.119,.178,0,(1.06,1.12,1)) for i in range(4)],dark)
for name in ('tank','tail'):
    layout(name,[(s*.677,.866,0,0,0,(1.12,1,1.12)) for s in [-1,1]],(1,.86,.63))
layout('coil',[(s*.45,.85,1.38,0,s*2.558,(1,1,.6)) for s in [-1,1]],(1,.58,.01))
layout('tread',[(s*.984,.431,1.21,i*pi/8,0,unit) for s in [-1,1] for i in range(16)],dark)
for name in ('blade','bladeEdge'):
    layout(name,[(0,.57,1.555,0,i*2*pi/kit['bladeCount'],unit) for i in range(kit['bladeCount'])],(0,.76,1) if name=='bladeEdge' else (0,.11,.25))
bpy.ops.object.camera_add(location=(0,-5.4,2.38))
camera=bpy.context.object
camera.rotation_euler=(Vector((0,-.8,.75))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.lens=52
bpy.context.scene.camera=camera
bpy.context.scene.display.shading.color_type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path('concept-art/spindle-hero.blend').resolve()),compress=True)
Path('spindle-kit.js').write_text('// Generated by concept-art/spindle.py in Blender\nexport default '+json.dumps(kit,separators=(',',':'))+'\n')
