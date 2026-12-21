"""Cycles check renders. blender -b -P preview.py -- RAW OUT.png VIEW [samples] [size]"""
import bpy,sys,numpy as np,itertools,math
from mathutils import Matrix,Vector
a=sys.argv[sys.argv.index('--')+1:]; raw,out,view=a[:3]; spp=int(a[3]) if len(a)>3 else 48; size=int(a[4]) if len(a)>4 else 800
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def srgb(h): 
    c=[int(h[i:i+2],16)/255 for i in(0,2,4)]; return [((x+.055)/1.055)**2.4 if x>.04045 else x/12.92 for x in c]+[1]
def mat(n,col,rough=.12,metal=0,trans=0,coat=0,ior=1.49):
    m=bpy.data.materials.new(n); m.use_nodes=True
    b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=srgb(col); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Transmission Weight'].default_value=trans; b.inputs['Coat Weight'].default_value=coat; b.inputs['IOR'].default_value=ior
    return m
COL={'U':'F3F4F1','D':'FFD400','F':'11B83A','B':'0A62D8','R':'E3231B','L':'FF7A0F'}
FM={k:mat('c'+k,v,.16,coat=.6) for k,v in COL.items()}
clear=mat('clear','F4F8FA',.02,trans=1,ior=1.2)
M={'corner_clear':clear,'edge_clear':clear,'center_clear':clear,'core_clear':clear,'center_mint':mat('mint','7FD9B4',.3),
 'center_copper':mat('copper','C98A5B',.45),'center_steel':mat('steel','55585C',.25,1),'screw':mat('screw','A9ADB2',.2,1),
 'capsG':mat('capsG','2E9E2C',.12,trans=.35),'capsB':mat('capsB','1457C8',.12,trans=.35),'magnet':mat('mag','D8DAD6',.18,1)}
def load(n):
    P=np.fromfile(f'{raw}/{n}.pos','<f4').reshape(-1,3);N=np.fromfile(f'{raw}/{n}.nrm','<f4').reshape(-1,3);F=np.fromfile(f'{raw}/{n}.idx','<u4').reshape(-1,3)
    return P,N,F
D={n:load(n) for n in ['corner_cap','corner_clear','edge_cap','edge_clear','center_cap','center_clear','center_mint','center_copper','center_steel','screw','capsule','magnet','core_clear']}
FACES={(1,0,0):'R',(-1,0,0):'L',(0,1,0):'B',(0,-1,0):'F',(0,0,1):'U',(0,0,-1):'D'}
def mesh(n,key,mats,pick=None):
    P,N,F=D[n]; me=bpy.data.meshes.new(key); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.ravel())
    me.loops.add(len(F)*3); me.loops.foreach_set('vertex_index',F.ravel().astype('i4')); me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start',np.arange(0,len(F)*3,3,dtype='i4'))
    for m in mats: me.materials.append(m)
    if pick is not None: me.polygons.foreach_set('material_index',pick(P[F].mean(1)).astype('i4'))
    me.update(); me.validate(); me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool)); me.normals_split_custom_set_from_vertices(N.tolist()); return me
cache={}
def add(n,mw,mats,pick=None,key=None):
    key=key or n+'_'.join(m.name for m in mats)
    if key not in cache: cache[key]=mesh(n,key,mats,pick)
    o=bpy.data.objects.new(key,cache[key]); o.matrix_world=mw; sc.collection.objects.link(o)
rots=[]
for p in itertools.permutations(range(3)):
    for s in itertools.product((1,-1),repeat=3):
        m=np.zeros((3,3)); 
        for i in range(3): m[p[i],i]=s[i]
        if np.linalg.det(m)>0: rots.append(m)
def rot_for(v,canon): return next(m for m in rots if np.allclose(m@np.array(canon),v))
hide={'solved':lambda c:False,'open':lambda c:c[2]==1 and c!=(0,0,1),'corner':lambda c:c!=(1,-1,1),'edge':lambda c:c!=(1,0,1) ,'center':lambda c:c!=(0,-1,0),'core':lambda c:True}[view]
arg=lambda C:np.argmax(np.abs(C),1)
def T(m,exp=0): return Matrix([[*m[i],0] for i in range(3)]+[[0,0,0,1]])
def along(p,d): 
    q=Vector((0,0,1)).rotation_difference(Vector(d)); return Matrix.Translation(Vector(p))@q.to_matrix().to_4x4()
for c in itertools.product((-1,0,1),repeat=3):
    k=sum(map(abs,c))
    if k==0 or hide(c): continue
    if k==3:
        R=rot_for(c,(1,1,1)); mats=[FM[FACES[tuple(int(v) for v in R[:,i])]] for i in range(3)]; mw=T(R)
        add('corner_cap',mw,mats,arg); add('corner_clear',mw,[clear])
        for i in range(3):
            p=[22.6]*3;p[i]=9.47;d=[0]*3;d[i]=-1
            for n in('capsule','magnet'): add(n,mw@along(p,d),[M['capsB' if n=='capsule' else n]])
        u=Vector((1,1,1)).normalized(); add('magnet',mw@along(u*11.0,-u),[M['magnet']])
    elif k==2:
        R=rot_for(c,(1,1,0)); mats=[FM[FACES[tuple(int(v) for v in R[:,i])]] for i in range(2)]; mw=T(R)
        add('edge_cap',mw,mats,lambda C:np.argmax(np.abs(C[:,:2]),1),key='e'+mats[0].name+mats[1].name); add('edge_clear',mw,[clear])
        for s in(1,-1):
            for n in('capsule','magnet'): add(n,mw@along((22.6,22.6,9.03*s),(0,0,s)),[M['capsG' if n=='capsule' else n]])
        u=Vector((1,1,0)).normalized(); add('magnet',mw@along(u*11.0,-u),[M['magnet']])
    else:
        R=rot_for(c,(0,0,1)); mw=T(R)
        add('center_cap',mw,[FM[FACES[c]]]); add('center_clear',mw,[clear])
        for n in('center_mint','center_copper','center_steel','screw'): add(n,mw,[M[n]])
if view in('solved','open','core'):
    add('core_clear',Matrix.Identity(4),[clear])
    for d in itertools.product((-1,0,1),repeat=3):
        if sum(map(abs,d))>=2: u=Vector(d).normalized(); add('magnet',along(u*8.75,u),[M['magnet']])
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True
next(n for n in w.node_tree.nodes if n.type=='BACKGROUND').inputs[0].default_value=(.62,.64,.66,1)
def light(loc,s,e):
    l=bpy.data.lights.new('l','AREA'); l.size=s; l.energy=e; o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o)
light((-90,-60,140),70,260000); light((120,-90,60),50,120000); light((0,120,80),60,90000)
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; cam.clip_end=5000; cam.clip_start=1
V={'solved':((-95,-190,95),(0,0,0),66),'open':((3,-14,175),(0,0,6),66),'corner':((60,-10,-25),(18,-18,18),70),'edge':((20,-62,20),(18,0,18),70),'center':((52,-38,14),(0,-20,0),70),'core':((30,-45,30),(0,0,0),70)}[view]
co.location=V[0]; co.rotation_euler=(Vector(V[1])-Vector(V[0])).to_track_quat('-Z','Y').to_euler(); cam.lens=V[2] if view in('open',) else 50 if view!='solved' else 85
sc.render.engine='CYCLES'; sc.cycles.samples=spp; sc.cycles.use_denoising=True; sc.cycles.max_bounces=24; sc.cycles.transmission_bounces=24
sc.view_settings.view_transform='Standard'
sc.render.resolution_x=sc.render.resolution_y=size; sc.render.filepath=out; bpy.ops.render.render(write_still=True)
