"""風車與噴泉：從 ART_001 取材，拆成會轉的葉片、塔身，以及乾涸的噴泉。"""
from townplate import *
INKC=(98,66,52)
def _noise(h,w,s,seed): r=np.random.RandomState(seed); return cv2.resize(r.rand(h//s+2,w//s+2).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)[...,None]-.5
def mill_parts():
    """在放大四倍的圖上重組：右上的葉片最完整，轉四次成為一組；塔身左右對稱，補回被葉片擋住的部分。回傳（塔身, 左上角）、葉片。"""
    x0,y0,x1=45,95,361; im=art(1)[y0:390,x0:x1]; Q=4; b=cv2.resize(im,None,fx=Q,fy=Q,interpolation=cv2.INTER_CUBIC); h,w=b.shape[:2]; D=(85-x0)*Q
    P=lambda q:np.array([(x+D,y) for x,y in q],np.int32); hx,hy=527+D,412
    # 葉片
    m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[P([(712,58),(740,70),(738,86),(834,136),(832,152),(706,358),(690,352),(606,322),(572,380),(536,366)])],1)
    R=470; pad=cv2.copyMakeBorder(np.dstack([b,m*255]),R,R,R,R,cv2.BORDER_CONSTANT); c=pad[hy:hy+2*R,hx:hx+2*R].copy(); o=np.zeros_like(c)
    for k in range(4):
        r=cv2.warpAffine(c,cv2.getRotationMatrix2D((R,R),90*k,1),(2*R,2*R),flags=cv2.INTER_CUBIC); a=r[...,3:]/255.; o=(o*(1-a)+r*a).astype(np.uint8); o[...,3]=np.maximum(o[...,3],r[...,3])
    cv2.circle(o,(R,R),50,(*INKC,255),-1,cv2.LINE_AA); cv2.circle(o,(R,R),41,(240,184,52,255),-1,cv2.LINE_AA); cv2.circle(o,(R-10,R-12),20,(250,212,96,255),-1,cv2.LINE_AA); cv2.circle(o,(R,R),9,(150,98,50,255),-1,cv2.LINE_AA)
    blades=cv2.resize(o,None,fx=1/Q,fy=1/Q,interpolation=cv2.INTER_AREA)
    # 塔身
    t=b.copy().astype(np.float32); M=np.zeros((h,w),np.uint8); wall=P([(386,440),(636,440),(638,520),(704,1012),(314,1012),(382,520)]); arc=[(505+108*np.cos(t),332-122*np.sin(t)) for t in np.linspace(np.pi,0,40)]; dome=[(334,446),(340,404),(352,374),(374,352)]+arc+[(636,352),(658,374),(670,404),(676,446)]
    dome=np.vstack([P(dome),P([(x,446+18*np.sin((x-334)/342*np.pi)) for x in range(676,333,-19)])])
    cream=np.array([247.,233,221])+_noise(h,w,46,1)*16+_noise(h,w,9,2)*7; shade=np.clip((np.arange(w)[None,:,None]-(505+D))/150.,0,1); cream-=shade*np.array([10,16,20]); top=np.clip((560-np.arange(h)[:,None,None])/110.,0,1); cream-=top*np.array([16,20,20])
    wm=np.zeros((h,w),np.uint8); cv2.fillPoly(wm,[wall],1); up=wm.copy(); up[815:]=0; s=cv2.GaussianBlur(up.astype(np.float32),(0,0),3)[...,None]; t=t*(1-s)+cream*s
    keep=np.zeros((h,w),np.float32); cv2.ellipse(keep,(513+D,745),(70,68),0,0,360,1,-1); keep[:672]=0; keep=cv2.GaussianBlur(keep,(0,0),1.5)[...,None]; t=t*(1-keep)+b*keep
    pur=np.array([152.,128,204])+_noise(h,w,40,3)*30+_noise(h,w,11,4)*12-shade*20; dm=np.zeros((h,w),np.uint8); cv2.fillPoly(dm,[dome],1); s=cv2.GaussianBlur(dm.astype(np.float32),(0,0),1)[...,None]; t=t*(1-s)+pur*s
    t=t.clip(0,255).astype(np.uint8).copy(); cv2.ellipse(t,(478+D,262),(12,20),28,0,360,(206,190,236),-1,cv2.LINE_AA)
    L=lambda q,z=11:cv2.polylines(t,[P(q)],False,INKC,z,cv2.LINE_AA)
    L([(386,455),(382,520),(338,812)]); L([(636,455),(638,520),(676,812)]); L([(388,512),(512,522),(634,512)],6); cv2.polylines(t,[dome],True,INKC,12,cv2.LINE_AA)
    # 旗串蓋在塔身上
    f=np.zeros((h,w),np.uint8); cv2.polylines(f,[P([(x,668-60*((x-497)/445)**2) for x in range(44,946,10)])],False,1,16)
    for cx,wd,dp in [(83,40,88),(182,44,86),(290,44,82),(404,46,88),(513,46,88),(624,46,84),(716,40,80),(808,46,90),(906,40,84)]: y=668-60*((cx-497)/445)**2; cv2.fillPoly(f,[P([(cx-wd,y-4),(cx+wd,y-4),(cx+4,y+dp),(cx-4,y+dp)])],1)
    for cx,cy in ((58,566),(923,568)): cv2.circle(f,(cx+D,cy),44,1,-1)
    a=cv2.GaussianBlur(f.astype(np.float32),(0,0),1.5)[...,None]; t=(t*(1-a)+b*a).astype(np.uint8)
    M|=wm|dm|f; M=cv2.dilate(M,np.ones((9,9),np.uint8))&~(((b.min(2)>236)&(f>0)&(wm==0)).astype(np.uint8)); t1=cv2.resize(t,(w//Q,h//Q),interpolation=cv2.INTER_AREA); M=(cv2.resize(M*255,(w//Q,h//Q),interpolation=cv2.INTER_AREA)>127).astype(np.uint8)
    bush=cut(art(1),CUTS['bush_mill'][1],[(150,280,262,330)],CUTS['bush_mill'][3])[y0:390,x0:x1]; bush[:,(166-x0):(259-x0)]=0; q=bush>0; src=im.copy(); t1[q]=src[q]; M|=bush
    full=np.zeros((941,1672,3),np.uint8); full[y0:390,x0:x1]=t1; mm=Z(); mm[y0:390,x0:x1]=M; step=B(Z(),164,338,261,376)&(1-mm); full[step>0]=art(1)[step>0]; B(mm,164,338,261,376); return full,mm,blades
def fountain(full):
    g=cut(full,(486,372,902,666),[(486,372,612,470),(775,372,902,462)],[(560,545,826,622),(681,440,701,560),(680,388,694,410)]); m=Z(); E(m,693,577,202,81); m|=g; k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)); m=cv2.morphologyEx(m,cv2.MORPH_OPEN,k)
    B(m,684,380,692,440); n,l,st,_=cv2.connectedComponentsWithStats(m); return (l==1+int(np.argmax(st[1:,4]))).astype(np.uint8)
def dry_fountain(full,m):
    """沒有水的樣子：水柱後面補回小路與花草，水面換成石頭。"""
    H=cv2.cvtColor(full,cv2.COLOR_RGB2HSV).astype(int); blue=((H[...,0]>92)&(H[...,0]<122)&(H[...,1]>38)&(m>0)).astype(np.uint8); w=cv2.morphologyEx(blue,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))
    pool=E(Z(),693,566,112,37)&w; bowl=((E(Z(),691,510,44,12)|E(Z(),691,458,26,8))&w); arcs=grow(w&(1-pool)&(1-bowl),5); B(arcs,664,372,714,560,0); arcs[545:]=0; E(arcs,692,512,56,20,0); E(arcs,688,460,34,12,0)
    o=fill(full,arcs,fixed()|E(Z(),693,578,205,84),r=9); splash=grow(pool,4)&E(Z(),693,566,108,35); y=np.arange(941)[:,None,None]
    stone=np.array([188.,176,170])+_noise(941,1672,16,8)*34+_noise(941,1672,4,9)*12-np.clip((575-y)/40.,0,1)*24; k=np.maximum(splash,bowl); keep=cv2.inRange(full,(150,110,70),(250,226,205)); B(keep,672,520,714,582,1); keep=B(Z(),676,520,710,580); a=cv2.GaussianBlur((k&(1-keep)).astype(np.float32),(0,0),1)[...,None]; o=(o*(1-a)+stone*a).clip(0,255).astype(np.uint8); return o,m|(arcs&grow(m,3))
if __name__=='__main__':
    f=cv2.imread(OUT+'town_full.png')[:,:,::-1].copy(); a,m,b=mill_parts(); q=fountain(f); d,dm=dry_fountain(f,q); z=lambda i,k,x:np.dstack([i,k*255])[x[1]:x[3],x[0]:x[2]]
    sheet([('mill',z(a,m,(40,90,350,392))),('blades',b),('fountain',z(f,q,(470,370,916,670))),('dry',z(d,dm,(470,370,916,670)))],'/tmp/lm.png',W=1250)
