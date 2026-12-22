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
def pick(u,v,W,r): # a guitar pick: three arcs with rounded tips, one tip along -v
    t=W/S3; tips=[(t*np.cos(a),t*np.sin(a)) for a in np.radians([-90,30,150])]
    return rmaxn([np.sqrt((u-a)**2+(v-b)**2)-W for a,b in tips],r),tips
def corner_clear(x,y,z): # hollow block, slim round stem, and a wide dished foot whose tips point at the three centres
    R=np.sqrt(x*x+y*y+z*z); b=corner_body(x,y,z)+.12
    b=rmax(rmax(b,capblock([x,y,z],1.3),.3),21.3-R,1.0)
    shell=cut(b,b+1.05,.25)
    t=(x+y+z)/S3; rho=np.sqrt(mx(R*R-t*t,0)); u=(x-y)/S2; v=(x+y-2*z)/np.sqrt(6)
    stem=cyl(rho,t,1.95+.075*mx(15.6-t,0)**1.7+.05*mx(t-19.5,0)**1.4,11.6,30,.4)
    tri,tips=pick(u,v,13.8,3.3)
    lip=.38*np.clip((tri+1.5)/1.2,0,1)**2 # the rim thins out towards the core's side
    foot=rmax(tri,slab(R,10.72,12.0-lip),.42)
    s=rmin(stem,foot,1.7)
    for a,c in tips: s=cut(s,rmax(np.sqrt((u-a*.66)**2+(v-c*.66)**2)-.72,mx(9-R,R-13.4),.05),.16)
    s=cut(s,cyl(rho,t,1.55,9,13.2,.15),.2)
    s=cut(s,rmax(np.abs(rho-2.25)-.16,R-10.98,.05),.08) # the magnet's seat
    s=rmin(s,shell,.9)
    return cut(rmaxn([s,capblock([x,y,z],1.3)],.2),capsule_hole(x,y,z),.15)
def edge_clear(x,y,z): # hollow block, channelled neck with a collar of five beads, and a dished foot that rides over the corners' feet
    R=np.sqrt(x*x+y*y+z*z); b=edge_body(x,y,z)+.12
    b=rmax(rmax(b,capblock([x,y],1.3),.3),20.6-R,1.0)
    shell=cut(b,b+1.0,.25)
    d=(x+y)/S2; t=(x-y)/S2; az=np.abs(z)
    clear=(az-S2/2*d)*.8165+2.75 # room for the corners' stems
    strut=rmaxn([np.abs(t)-2.5,az-7.9,slab(d,13,36),clear],.4)
    strut=cut(strut,rmaxn([np.abs(t)-1.6,slab(d,17,35),6.9-az],.3),.25)
    ridge=rmaxn([np.abs(t)-4.9,az-8.7,slab(d,20.2,21.8)],.5)
    k=np.clip(np.round(t/1.9),-2,2)*1.9
    beads=cut(np.sqrt((t-k)**2+(d-21.0)**2+(az-8.7)**2)-.78,np.sqrt((t-k)**2+(d-21.0)**2)-.26,.1)
    W=9.1; lens=rmaxn([np.sqrt(t*t+(z-4.2)**2)-W,np.sqrt(t*t+(z+4.2)**2)-W],1.6) # two arcs meeting in rounded points
    lip=.4*np.clip((lens+1.5)/1.2,0,1)**2
    foot=rmaxn([lens,slab(R,12.3,13.7-lip)],.42)
    s=rmin(strut,foot,1.5)
    s=cut(s,rmax(np.sqrt((np.abs(t)-5.0)**2+z*z)-.7,mx(11-R,R-15),.05),.16)
    s=rmin(s,rmin(ridge,beads,.12),.5)
    s=cut(s,rmaxn([np.sqrt(t*t+z*z)-1.55,slab(d,9,14.7)],.15),.2)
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
STEP=.15 # one click, in height
def stairs(th): # two flights of eight steps in one turn, 0..7
    u=((th/np.pi)%1)*8; k=np.floor(u); f=u-k
    up=np.clip((f-.86)/.14,0,1); up=up*up*(3-2*up)
    return np.where(k<7,k+up,7*(1-up))
def pol(x,y): return np.sqrt(x*x+y*y),np.arctan2(y,x)
def stroke(px,py,pts): # distance to a polyline
    d=1e9
    for (ax,ay),(bx,by) in zip(pts[:-1],pts[1:]):
        vx,vy=bx-ax,by-ay; t=np.clip(((px-ax)*vx+(py-ay)*vy)/max(vx*vx+vy*vy,1e-9),0,1); d=mn(d,np.sqrt((px-ax-t*vx)**2+(py-ay-t*vy)**2))
    return d
def arc(cx,cy,rx,ry,a,b,n=9): return [(cx+rx*np.cos(np.radians(a+(b-a)*i/n)),cy+ry*np.sin(np.radians(a+(b-a)*i/n))) for i in range(n+1)]
GLYPH={ # drawn in a box about .8 wide and 1.2 tall, y up
 '1':[[(-.2,.32),(.06,.6),(.06,-.6)]],'2':[arc(0,.26,.32,.34,165,-25)+[(-.34,-.6),(.36,-.6)]],
 '3':[[(-.3,.6),(.3,.6),(-.02,.14)]+arc(0,-.24,.34,.36,85,-150)],'4':[[(.14,-.6),(.14,.6),(-.36,-.24),(.38,-.24)]],
 '5':[[(.3,.6),(-.24,.6),(-.28,.08)]+arc(0,-.22,.34,.38,125,-145)],'6':[[(.2,.6),(-.26,-.06)]+arc(0,-.24,.33,.36,150,-210,14)],
 '7':[[(-.34,.6),(.34,.6),(-.08,-.6)]],'8':[arc(0,.31,.26,.29,-90,270,14),arc(0,-.27,.33,.33,90,450,14)],
 'M':[[(-.42,-.55),(-.42,.55),(0,-.1),(.42,.55),(.42,-.55)]],'O':[arc(0,0,.45,.55,0,360,18)],
 'Y':[[(-.42,.55),(0,.02),(.42,.55)],[(0,.02),(0,-.55)]],'U':[[(-.4,.55),(-.4,-.12)]+arc(0,-.12,.4,.43,180,360)+[(.4,.55)]]}
def glyphs(x,y,items,w): # tops point outwards
    rho,th=pol(x,y); d=np.full_like(rho,9.)
    for ch,at,R,k in items:
        c,s=np.cos(at),np.sin(at); v=x*c+y*s-R; u=x*s-y*c
        near=mx(np.abs(u),np.abs(v))<1.6
        if np.any(near):
            q=9.
            for pts in GLYPH[ch]: q=mn(q,stroke(u[near]/k,v[near]/k,pts))
            d[near]=mn(d[near],q*k-w)
    return d
def center_clear(x,y,z): # housing: rounded-square cup, a flight of stairs on its floor, and the tube the core's arm runs in
    rho,th=pol(x,y); rr=rho*rho
    o=rmax(sq(x,y,8.75,6.9),slab(z,14.9,23.35),.7)
    c=cut(o,rmax(sq(x,y,7.9,6.1),slab(z,16.0,30),.6),.25)
    fl=rmaxn([sq(x,y,11.2,8.6),np.abs(z-(19.5+.0165*rr))-.62,6-rho],.45)
    c=rmin(c,fl,.7)
    skirt=rmaxn([rho-7.2-.35*(15.4-z),np.abs(rho-6.1-.35*(15.4-z))-.55,slab(z,13.4,15.7)],.3)
    c=rmin(c,skirt,.5)
    c=mn(c,rmax(np.abs(rho-5.78)-.4,mx(15.6-z,z-16.3-STEP*stairs(th)),.05))
    c=rmin(c,cyl(rho,z,1.98,15.2,19.7,.12),.25)
    return cut(c,rho-1.5,.15)
def dial(x,y,z): # the orange dial: stairs under and over, sixteen teeth, 1 to 8 twice round
    rho,th=pol(x,y); st=STEP*stairs(th)
    a=(th+np.pi/16)%(np.pi/8)-np.pi/16; g=np.abs(a)-np.pi/16 # g=0 midway between teeth
    w=rho*np.sin(np.abs(g)); l=rho*np.cos(g)
    lc=7.02; gap=np.where(l<lc,np.sqrt(w*w+(l-lc)**2)-.66,(w-.66-.16*(l-lc))*.987) # round valley, straight sides, only ever wider towards the rim
    plate=rmax(rmax(rho-7.68,-gap,.3),slab(z,17.75,19.05),.14)
    boss=cyl(rho,z,5.32,16.45,18.6,.12)
    under=rmax(rho-6.0,mx(16.5+st-z,z-18.4),.08); over=rmax(rho-5.95,mx(17.9-z,z-19.3-st),.08)
    s=mn(rmin(plate,boss,.1),mn(under,over))
    s=cut(s,cyl(rho,z,5.28,17.45,30,.12),.1)
    s=rmin(s,cyl(rho,z,2.92,17.0,20.2,.12),.12)
    num=[(str(k%8+1),(k+1)*np.pi/8,6.86,.94) for k in range(16)]
    s=mn(s,rmaxn([glyphs(x,y,num,.105),slab(z,18.8,19.3),5.9-rho,.06-gap,rho-7.6],.035))
    return cut(s,rho-2.2,.12)
def center_cup(x,y,z): # the mint cup: rides on the dial's stairs, holds the lower ring, and its two notches point at a number
    rho,th=pol(x,y); st=STEP*stairs(th)
    body=cyl(rho,z,5.12,18.15,23,.18)
    ledge=rmax(rho-5.86,mx(19.5+st-z,z-23),.08)
    flare=rmaxn([rho-(5.86+.74*np.clip((z-21.6)/1.3,0,1)**1.6),slab(z,21.2,23.9)],.16)
    s=mn(rmin(body,ledge,.06),flare)
    s=cut(s,cyl(rho,z,4.72,18.95,30,.15),.12); s=cut(s,rho-3.05,.14)
    s=mn(s,rmaxn([np.abs(np.abs(y)-1.2)-.38,slab(np.abs(x),5.3,6.45),slab(z,21.3,23.5)],.12)) # ribs beside each notch
    return cut(s,rmaxn([np.abs(y)-.8,5.45-np.abs(x),20.9-z],.1),.1)
def center_button(x,y,z): # the mint button: MOYU round a well, and the keyhole the arm's T head turns in
    rho,th=pol(x,y); R=lambda a,b: mx(np.abs(a)-1.72,np.abs(b)-.62)
    s=rmin(cyl(rho,z,4.6,22.25,23.7,.2),cyl(rho,z,3.02,20.9,22.6,.12),.05)
    s=mn(s,rmaxn([glyphs(x,y,[(c,-i*np.pi/2,3.2,1.1) for i,c in enumerate('MOYU')],.13),slab(z,23.4,23.92)],.04))
    s=cut(s,cyl(rho,z,1.85,23.0,30,.2),.2)
    s=cut(s,rmaxn([R(x,y),22.2-z],.1),.1)           # the T rests across here
    return cut(s,mn(rho-1.0,rmax(R(y,x),rho-1.75,.1)),.1) # and comes through here, a quarter turn away
def ring(x,y,z): return rmaxn([np.sqrt(x*x+y*y)-4.5,3.12-np.sqrt(x*x+y*y),slab(z,0,1.3)],.2)
def capsule(x,y,z): # spool: two rims, a ribbed waist
    rho,th=pol(x,y)
    waist=2.52-.42*np.clip((.62-np.abs(z+1.2))/.14,0,1)*(.5-.5*np.tanh(5*np.cos(8*th)-2.2))
    c=cut(rmax(rho-waist,slab(z,-2.3,0),.22),cyl(rho,z,1.62,-1.5,1,.15),.22)
    return cut(c,rmaxn([np.abs(rho-2.05)-.16,-.22-z],.08),.1)
def magnet(x,y,z): return cyl(np.sqrt(x*x+y*y),z,1.5,-2.2,-.12,.24)
DIRS=[np.array(d)/np.linalg.norm(d) for d in [(a,b,c) for a in(-1,0,1) for b in(-1,0,1) for c in(-1,0,1)] if sum(map(abs,d))>=2]
def core_clear(x,y,z): # one ball, six slim arms, each with a neck and a T head
    R=np.sqrt(x*x+y*y+z*z)
    c=cut(R-10.35,R-9.4,.25)
    for d in DIRS:
        t=x*d[0]+y*d[1]+z*d[2]; rho=np.sqrt(mx(R*R-t*t,0))
        c=rmin(c,cyl(rho,t,2.2,6.7,9.9,.3),.35)
    for d in DIRS:
        t=x*d[0]+y*d[1]+z*d[2]; rho=np.sqrt(mx(R*R-t*t,0))
        c=cut(c,cyl(rho,t,1.62,7.6,14,.15),.18)
    ax=[(x,y,z),(y,z,x),(z,x,y)]
    for u,v,w in ax:
        aw=np.abs(w); rho=np.sqrt(u*u+v*v)
        web=rmaxn([np.abs(u)-.4,np.abs(v)-3.2,aw-9.6],.2); c=rmin(c,web,.4)
        arm=rmax(rmax(rho-1.36,np.abs(v)-1.22,.12),aw-20.2,.2) # flats on two sides
        arm=rmin(arm,cyl(rho,aw,.84,18,22.6,.1),.25)
        head=rmax(rho-.95,slab(aw,22.25,23.35),.16); tee=rmaxn([np.abs(u)-1.55,np.abs(v)-.5,slab(aw,22.25,22.9)],.14)
        arm=mn(arm,rmin(head,tee,.12))
        c=rmin(c,rmin(arm,cyl(rho,aw,2.2,9.2,11.0,.3),.5),.45)
        c=cut(c,rmax(np.abs(rho-2.75)-.2,9.95-aw,.08),.1) # dimple round each arm
    seam=rmax(np.abs(z)-.12,10.15-R,.05); return cut(c,seam,.08)
C=lambda lo,hi:(np.array(lo,float),np.array(hi,float))
PARTS={
 'corner_cap':(corner_cap,C([8.6]*3,[28.4]*3),1),'corner_clear':(corner_clear,C([2.0]*3,[27.4]*3),1),
 'edge_cap':(edge_cap,C([8.6,8.6,-9.9],[28.4,28.4,9.9]),1),'edge_clear':(edge_clear,C([2.6,2.6,-10],[27.4,27.4,10]),1),
 'center_cap':(center_cap,C([-9.8,-9.8,22.6],[9.8,9.8,28.4]),.9),'center_clear':(center_clear,C([-12,-12,12.6],[12,12,24.2]),.95),
 'center_cup':(center_cup,C([-7.2,-7.2,17.6],[7.2,7.2,24.4]),.45),'center_button':(center_button,C([-5.1,-5.1,20.4],[5.1,5.1,24.4]),.28),'dial':(dial,C([-8.1,-8.1,16],[8.1,8.1,20.9]),.3),
 'ring':(ring,C([-5,-5,-.5],[5,5,1.8]),.5),
 'capsule':(capsule,C([-3,-3,-2.8],[3,3,.5]),.45),'magnet':(magnet,C([-2,-2,-2.7],[2,2,.4]),.45),
 'core_clear':(core_clear,C([-24]*3,[24]*3),1.2)}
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
    if name.endswith('_clear'): # how much plastic lies under each point, straight in: walk inwards until we are out again
        q=np.full(len(P),.06); live=np.ones(len(P),bool)
        for _ in range(60):
            d=-f(*(P[live]-N[live]*q[live][:,None]).T); q[live]+=mx(d*.9,.02); w=np.where(live)[0]; live[w[(d<.004)|(q[w]>8)]]=False
            if not live.any(): break
        mn(q,8).astype('<f4').tofile(f'{out}/{name}.thk')
    P.astype('<f4').tofile(f'{out}/{name}.pos'); N.astype('<f4').tofile(f'{out}/{name}.nrm'); F.astype('<u4').tofile(f'{out}/{name}.idx')
    return name,len(P),len(F),float(np.abs(f(*P.T)).max())
if __name__=='__main__':
    out=sys.argv[1]; vox=float(sys.argv[2]) if len(sys.argv)>2 else .3; names=sys.argv[3:] or list(PARTS)
    os.makedirs(out,exist_ok=True)
    names.sort(key=lambda n:-np.prod((PARTS[n][1][1]-PARTS[n][1][0])/PARTS[n][2]))
    with Pool(min(6,len(names))) as p:
        for r in p.imap_unordered(build,[(n,out,vox) for n in names]): print('%-14s v=%d f=%d residual=%.4fmm'%r,flush=True)
