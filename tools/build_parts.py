"""Exact signed-distance models of every V11 part, in millimetres. usage: build_parts.py OUT [voxel] [part ...]"""
import sys, os, json, numpy as np
from multiprocessing import Pool
from skimage.measure import marching_cubes
H=27.75; I=9.35; Z=9.15
mx=np.maximum; mn=np.minimum
def rmaxn(ds,r):
    m=ds[0]; s=0
    for d in ds[1:]: m=mx(m,d)
    for d in ds: s=s+mx(d+r,0)**2
    return mn(m,-r)+np.sqrt(s)
def rmax(a,b,r): return rmaxn([a,b],r)
def rmin(a,b,r): return -rmaxn([-a,-b],r)
def cut(a,b,r): return rmax(a,-b,r)
def sq(x,y,h,r):
    qx=np.abs(x)-(h-r); qy=np.abs(y)-(h-r)
    return np.sqrt(mx(qx,0)**2+mx(qy,0)**2)+mn(mx(qx,qy),0)-r
def slab(z,a,b): return mx(a-z,z-b)
def cyl(rho,z,R,a,b,r): return rmax(rho-R,slab(z,a,b),r)
S2=np.sqrt(2); S3=np.sqrt(3)

def corner_body(x,y,z): return rmax(rmaxn([I-x,I-y,I-z],1.9),rmaxn([x-H,y-H,z-H],1.75),1.3)
def edge_body(x,y,z):
    s=np.abs(z)-Z
    return rmax(rmax(rmax(I-y,s,6.6),rmax(I-x,s,6.6),.8),rmax(x-H,y-H,1.75),1.3)
def capblock(cs,t,r=.4): return rmaxn([c-(H-t) for c in cs],r)
def corner_cap(x,y,z):
    b=corner_body(x,y,z); m=mn(mn(x,y),z)
    return mn(cut(b,capblock([x,y,z],1.25),.2), rmaxn([b,-capblock([x,y,z],2.3),14.6-m],.2))
def edge_cap(x,y,z):
    b=edge_body(x,y,z)
    return mn(cut(b,capblock([x,y],1.25),.2), rmaxn([b,-capblock([x,y],2.3),14.6-mn(x,y)],.2))
def capsule_hole(x,y,z): # corner: three pockets
    f=lambda a,b,c: cyl(np.sqrt((b-22.6)**2+(c-22.6)**2),a,2.62,I-1,I+2.7,.2)
    return mn(mn(f(x,y,z),f(y,x,z)),f(z,x,y))
def corner_clear(x,y,z):
    R=np.sqrt(x*x+y*y+z*z); b=corner_body(x,y,z)+.12
    b=rmax(rmax(b,capblock([x,y,z],1.3),.3),21.3-R,1.0)
    shell=cut(b,b+1.05,.25)
    t=(x+y+z)/S3; rho=np.sqrt(mx(R*R-t*t,0)); 
    u=(x-y)/S2; v=(x+y-2*z)/np.sqrt(6); th=np.arctan2(v,u)
    stem=cyl(rho,t,2.35+.10*mx(18-t,0)**1.2,11.6,30,.4)
    foot=rmax(rho-(5.7+.75*np.cos(3*th+np.pi/2)),slab(R,10.7,12.3),.55)
    s=rmin(stem,foot,1.3); s=cut(s,cyl(rho,t,1.55,9,13.2,.15),.2)
    s=rmin(s,shell,.9)
    return cut(rmaxn([s,capblock([x,y,z],1.3)],.2),capsule_hole(x,y,z),.15)
def edge_clear(x,y,z):
    R=np.sqrt(x*x+y*y+z*z); b=edge_body(x,y,z)+.12
    b=rmax(rmax(b,capblock([x,y],1.3),.3),20.6-R,1.0)
    shell=cut(b,b+1.0,.25)
    d=(x+y)/S2; t=(x-y)/S2; az=np.abs(z)
    strut=rmaxn([np.abs(t)-2.5,az-7.9,slab(d,13,36)],.4)
    strut=cut(strut,rmaxn([np.abs(t)-1.6,slab(d,17,35),6.9-az],.3),.25)
    ridge=rmaxn([np.abs(t)-4.7,az-8.7,slab(d,20.3,21.7)],.45)
    k=np.clip(np.round(t/1.75),-2,2)*1.75
    bumps=np.sqrt((t-k)**2+(d-21.0)**2+(az-8.7)**2)-.62
    foot=rmaxn([np.abs(t)-5.1,az-6.4,slab(R,10.7,12.6)],.7)
    s=rmin(strut,foot,1.2); s=rmin(s,rmin(ridge,bumps,.15),.5)
    s=cut(s,rmaxn([np.sqrt(t*t+z*z)-1.55,slab(d,9,13.4)],.15),.2)
    s=rmax(s,capblock([x,y],1.3),.2); s=rmin(s,shell,.6)
    pk=rmaxn([np.sqrt((x-22.6)**2+(y-22.6)**2)-2.62,6.4-az],.2)
    return cut(s,pk,.15)
def center_cap(x,y,z):
    rr=x*x+y*y; th=np.arctan2(y,x)
    o=rmax(sq(x,y,9.1,7.3),z-H+.0032*rr,1.9)
    low=23.75-.42*np.cos(4*th)
    o=rmax(o,low-z,.25)
    i=rmax(sq(x,y,7.95,6.2),z-26.3,.8); c=cut(o,i,.2)
    slot=rmaxn([np.abs(np.abs(mn(np.abs(x),np.abs(y)))-3.4)-1.0,slab(z,24.4,25.0),7.0-mx(np.abs(x),np.abs(y))],.1)
    return cut(c,slot,.12)
def center_clear(x,y,z):
    rr=x*x+y*y; rho=np.sqrt(rr)
    o=rmax(sq(x,y,8.75,6.9),slab(z,15.2,23.35),.7)
    c=cut(o,rmax(sq(x,y,7.8,6.0),slab(z,16.3,30),.6),.25)
    fl=rmaxn([sq(x,y,11.2,8.6),np.abs(z-(19.5+.0165*rr))-.62,6-rho],.45)
    c=rmin(c,fl,.7)
    skirt=rmaxn([rho-7.2-.35*(15.6-z),np.abs(rho-6.1-.35*(15.6-z))-.55,slab(z,13.4,15.9)],.3)
    c=rmin(c,skirt,.5)
    return cut(c,rho-2.7,.3)
def center_mint(x,y,z):
    rho=np.sqrt(x*x+y*y)
    c=rmin(cyl(rho,z,6.9,20.35,22.7,.3),cyl(rho,z,5.6,22.4,24.3,.4),.3)
    c=cut(c,rmaxn([mn(np.abs(x),np.abs(y))-.75,23.4-z],.1),.15)
    return cut(c,cyl(rho,z,2.6,10,23.7,.2),.2)
TEETH=lambda th,n,p: np.tanh(3.2*np.cos(n*th+p))
def dial_a(x,y,z): # upper dial, 24 teeth
    rho=np.sqrt(x*x+y*y); th=np.arctan2(y,x)
    a=rmin(cyl(rho,z,6.0+.34*TEETH(th,24,0),19.0,20.2,.12),cyl(rho,z,5.0,20.0,20.45,.12),.1)
    a=cut(a,cyl(np.sqrt((x-4.75)**2+y*y),z,.42,20.2,21,.08),.08) # index mark
    return cut(a,rho-3.9,.15)
def dial_b(x,y,z): # lower dial, 16 teeth over eight cam steps
    rho=np.sqrt(x*x+y*y); th=np.arctan2(y,x)
    b=cyl(rho,z,5.75+.42*TEETH(th,16,.6),17.7,18.85,.12)
    st=17.0+.55*(((th/np.pi*4)%1)); c=rmax(rho-5.3,mx(st-z,z-18.0),.12)
    return cut(rmin(b,c,.08),rho-3.9,.15)
def ring(z0): # one of the MagLev pair
    def f(x,y,z): return rmaxn([np.sqrt(x*x+y*y)-3.75,2.25-np.sqrt(x*x+y*y),slab(z,z0,z0+1.2)],.18)
    return f
ring_a=ring(18.6); ring_b=ring(16.7)
def screw(x,y,z):
    rho=np.sqrt(x*x+y*y)
    th=.12*np.sin(2*np.pi*z/.8-np.arctan2(y,x))
    s=rmin(cyl(rho,z,1.02+th,9.5,20,.15),cyl(rho,z,2.1,20,21.4,.35),.2)
    return cut(s,rmaxn([mn(np.abs(x),np.abs(y))-.28,mx(np.abs(x),np.abs(y))-1.35,20.7-z],.06),.08)
def capsule(x,y,z):
    rho=np.sqrt(x*x+y*y)
    c=cut(cyl(rho,z,2.52,-2.3,0,.35),cyl(rho,z,1.62,-1.5,1,.15),.22)
    return cut(c,rmaxn([np.abs(rho-2.05)-.16,-.22-z],.08),.1)
def magnet(x,y,z): return cyl(np.sqrt(x*x+y*y),z,1.5,-2.2,-.12,.24)
DIRS=[np.array(d)/np.linalg.norm(d) for d in [(a,b,c) for a in(-1,0,1) for b in(-1,0,1) for c in(-1,0,1)] if sum(map(abs,d))>=2]
def core_clear(x,y,z):
    R=np.sqrt(x*x+y*y+z*z)
    c=cut(R-9.3,R-8.35,.25)
    for d in DIRS:
        t=x*d[0]+y*d[1]+z*d[2]; rho=np.sqrt(mx(R*R-t*t,0))
        c=rmin(c,cyl(rho,t,2.2,5.6,8.9,.3),.35)
    for d in DIRS:
        t=x*d[0]+y*d[1]+z*d[2]; rho=np.sqrt(mx(R*R-t*t,0))
        c=cut(c,cyl(rho,t,1.62,6.3,12,.15),.18)
    ax=[(x,y,z),(y,z,x),(z,x,y)]
    for u,v,w in ax:
        hexa=mx(np.abs(u),mx(np.abs(u*.5+v*.8660254),np.abs(u*.5-v*.8660254)))
        aw=np.abs(w); arm=rmax(hexa-1.95,aw-14.9,.35)
        c=rmin(c,rmin(arm,rmax(hexa-2.75,slab(aw,8.3,10.9),.35),.4),.6)
        web=rmaxn([np.abs(u)-.4,np.abs(v)-3.2,aw-8.6],.2); c=rmin(c,web,.4)
    for u,v,w in ax: c=cut(c,rmax(np.sqrt(u*u+v*v)-1.2,3-np.abs(w),.1),.15)
    seam=rmax(np.abs(z+.0)-.13,9.1-R,.05); return cut(c,seam,.08)
C=lambda lo,hi:(np.array(lo,float),np.array(hi,float))
PARTS={
 'corner_cap':(corner_cap,C([8.6]*3,[28.4]*3),1),'corner_clear':(corner_clear,C([2.0]*3,[27.4]*3),1),
 'edge_cap':(edge_cap,C([8.6,8.6,-9.9],[28.4,28.4,9.9]),1),'edge_clear':(edge_clear,C([2.6,2.6,-10],[27.4,27.4,10]),1),
 'center_cap':(center_cap,C([-9.8,-9.8,22.6],[9.8,9.8,28.4]),.9),'center_clear':(center_clear,C([-12,-12,12.6],[12,12,24.2]),1),
 'center_mint':(center_mint,C([-7.4,-7.4,20],[7.4,7.4,24.8]),.75),'dial_a':(dial_a,C([-7,-7,18.6],[7,7,20.9]),.6),'dial_b':(dial_b,C([-7,-7,16.4],[7,7,19.3]),.6),
 'ring_a':(ring_a,C([-4.4,-4.4,18.1],[4.4,4.4,20.3]),.55),'ring_b':(ring_b,C([-4.4,-4.4,16.2],[4.4,4.4,18.4]),.55),'screw':(screw,C([-2.7,-2.7,9],[2.7,2.7,22]),.5),
 'capsule':(capsule,C([-3,-3,-2.8],[3,3,.5]),.45),'magnet':(magnet,C([-2,-2,-2.7],[2,2,.4]),.45),
 'core_clear':(core_clear,C([-15.6]*3,[15.6]*3),1.15)}
def build(job):
    name,out,vox=job; f,(lo,hi),k=PARTS[name]; v=vox*k
    lo=lo-v*np.array([.317,.421,.237]); n=np.ceil((hi-lo)/v).astype(int)+2 # keep the grid off the part's own planes
    ax=[(lo[i]+np.arange(n[i])*v).astype(np.float32) for i in range(3)]
    # evaluate in slabs to keep memory flat
    vol=np.concatenate([f(*np.meshgrid(ax[0][i:i+24],ax[1],ax[2],indexing='ij')) for i in range(0,n[0],24)]).astype(np.float32)
    P,F,_,_=marching_cubes(vol,0,spacing=(v,)*3); P=P.astype(np.float64)+lo
    def g(P,e=.004):
        o=np.empty_like(P)
        for i in range(3):
            d=np.zeros(3); d[i]=e; o[:,i]=(f(*(P+d).T)-f(*(P-d).T))/(2*e)
        return o
    for _ in range(4):
        G=g(P); L=np.maximum((G*G).sum(1),.25); st=(f(*P.T)/L)[:,None]*G
        ln=np.linalg.norm(st,axis=1,keepdims=True); P-=st*np.minimum(1,v*.5/np.maximum(ln,1e-9))
    # weld coincident vertices (grid-aligned faces create them); leftovers would open as cracks once simplified
    _,keep,inv=np.unique(np.round(P/2e-4).astype(np.int64),axis=0,return_index=True,return_inverse=True)
    P=P[keep]; F=inv.reshape(-1)[F]; F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,2]!=F[:,0])]
    N=g(P,.01); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    a,b,c=P[F[:,0]],P[F[:,1]],P[F[:,2]]; fn=np.cross(b-a,c-a)
    if (fn*N[F[:,0]]).sum()<0: F=F[:,::-1]
    P.astype('<f4').tofile(f'{out}/{name}.pos'); N.astype('<f4').tofile(f'{out}/{name}.nrm'); F.astype('<u4').tofile(f'{out}/{name}.idx')
    return name,len(P),len(F),float(np.abs(f(*P.T)).max())
if __name__=='__main__':
    out=sys.argv[1]; vox=float(sys.argv[2]) if len(sys.argv)>2 else .3; names=sys.argv[3:] or list(PARTS)
    os.makedirs(out,exist_ok=True)
    names.sort(key=lambda n:-np.prod((PARTS[n][1][1]-PARTS[n][1][0])/PARTS[n][2]))
    with Pool(min(6,len(names))) as p:
        for r in p.imap_unordered(build,[(n,out,vox) for n in names]): print('%-14s v=%d f=%d residual=%.4fmm'%r,flush=True)
