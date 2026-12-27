"""把裁切素材、手繪素材與四季背景組成遊戲用的圖集。執行：bun run art（需要本機 art/ 內的八張母版）。"""
import json, glob, os, sys, math
from concurrent.futures import ProcessPoolExecutor
from cutlib import *; from cuts import CUTS; import plates
OUT=plates.OUT; DST=ROOT+'/src/assets/'; K=1280/1672; SC=1.5
CREAM=(255,249,240); INK=(113,91,82); rs=np.random.RandomState(7)
def noise(h,w,s,seed=1):
    r=np.random.RandomState(seed); n=np.zeros((h,w),np.float32)
    for o,a in ((s,.6),(s/2.5,.3),(s/7,.1)): g=r.rand(int(h/o)+3,int(w/o)+3).astype(np.float32); n+=a*cv2.resize(g,(w,h),interpolation=cv2.INTER_CUBIC)
    return n
def smooth(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def lerp(a,b,t): return a+(b-a)*(t[...,None] if isinstance(t,np.ndarray) and t.ndim==2 else t)
def sticker(im,mask,rim=4):
    """去掉母版殘留的白邊，重新描一圈粗細一致的奶油色外框。"""
    m=mask.copy(); pad=rim+4; ys,xs=np.where(m>0); y0,y1,x0,x1=ys.min()-pad,ys.max()+pad+1,xs.min()-pad,xs.max()+pad+1
    P=pad+4; im=cv2.copyMakeBorder(im,P,P,P,P,cv2.BORDER_REPLICATE); m=cv2.copyMakeBorder(m,P,P,P,P,cv2.BORDER_CONSTANT); c=im[y0+P:y1+P,x0+P:x1+P].astype(np.float32); q=m[y0+P:y1+P,x0+P:x1+P]
    e=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*rim+1,2*rim+1)); big=cv2.dilate(q,e); a=cv2.GaussianBlur(q.astype(np.float32),(0,0),.8)[...,None]; A=cv2.GaussianBlur(big.astype(np.float32),(0,0),.8)
    return np.dstack([c*a+np.array(CREAM)*(1-a),A*255]).astype(np.uint8),(int(x0),int(y0))
def one(n):
    s,b,neg,pos=CUTS[n]; im=art(s); m=cut(im,b,neg,pos,rim=False)
    k,l,st,_=cv2.connectedComponentsWithStats(m)
    if n.split('_')[0] in ('duck','poppy','fox','lamb','mochi','girl'):
        big=1+int(np.argmax(st[1:,4])); m=(l==big).astype(np.uint8)
    # 內部破洞一律補滿
    c,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); m=np.zeros_like(m)
    if n!='bridge': cv2.drawContours(m,c,-1,1,-1)
    else: m=cut(im,b,neg,pos,rim=False)
    return n,sticker(im,m)
def fit(im,w=None,h=None,k=None):
    H,W=im.shape[:2]; k=k or (w/W if w else h/H); return cv2.resize(im,(max(1,round(W*k)),max(1,round(H*k))),interpolation=cv2.INTER_AREA if k<1 else cv2.INTER_LANCZOS4)
def over(b,s,x,y,o=1.0):
    h,w=s.shape[:2]; X0,Y0,X1,Y1=max(0,x),max(0,y),min(b.shape[1],x+w),min(b.shape[0],y+h)
    if X1<=X0 or Y1<=Y0: return
    p=s[Y0-y:Y1-y,X0-x:X1-x].astype(np.float32); a=p[...,3:]/255*o; d=b[Y0:Y1,X0:X1].astype(np.float32)
    if b.shape[2]==4: A=a+d[...,3:]/255*(1-a); rgb=(p[...,:3]*a+d[...,:3]*(d[...,3:]/255)*(1-a))/np.maximum(A,1e-4); b[Y0:Y1,X0:X1]=np.dstack([rgb,A*255]).astype(np.uint8)
    else: b[Y0:Y1,X0:X1]=(d*(1-a)+p[...,:3]*a).astype(np.uint8)
def vec(n): return cv2.cvtColor(cv2.imread(f'{OUT}vec/{n}.png',cv2.IMREAD_UNCHANGED),cv2.COLOR_BGRA2RGBA)
# ---- 四季換色 ----
def blossoms(h,top):
    """地面圖裡屬於櫻花樹的範圍（其餘粉紅色是花，四季不換色）。top 是這張圖從母版的第幾列開始。"""
    m=np.zeros((h+600,1672),np.float32); cv2.rectangle(m,(0,0),(1160,338),1,-1); cv2.rectangle(m,(0,470),(250,690),1,-1); cv2.rectangle(m,(250,500),(340,690),1,-1); cv2.rectangle(m,(390,560),(540,650),1,-1); cv2.rectangle(m,(610,560),(690,650),1,-1)
    return cv2.GaussianBlur(m,(0,0),7)[top:top+h]
def season(im,s,trees=False,zone=None):
    """依色相分區換色，保留筆觸與棕色輪廓。s：0 春、1 夏、2 秋、3 冬。"""
    if s==0: return im
    al=im[...,3:] if im.shape[2]==4 else None; f=im[...,:3].astype(np.float32)/255; h=cv2.cvtColor(f,cv2.COLOR_RGB2HSV); H,S,V=h[...,0],h[...,1],h[...,2]
    g=smooth(H,48,66)*(1-smooth(H,165,185))*smooth(S,.05,.16); p=np.maximum(smooth(H,322,338),1-smooth(H,14,20))*smooth(S,.09,.16)*smooth(V,.62,.8)
    if zone is not None: p=p*zone; trees=True
    def tint(hue,sm,sa,vm,va=0): o=np.dstack([np.full_like(H,hue) if not isinstance(hue,np.ndarray) else hue,np.clip(S*sm+sa,0,1),np.clip(V*vm+va,0,1)]); return cv2.cvtColor(o.astype(np.float32),cv2.COLOR_HSV2RGB)
    if s==1: r=lerp(f,tint(np.clip(H+7,0,359),1.2,.03,.97),g); r=lerp(r,tint(92,.55,.16,.82),p) if trees else r
    if s==2: r=lerp(f,tint(H*.0+(30+V*14 if trees and zone is None else 46+V*12),1.12,.1 if trees and zone is None else .04,1.0),g); r=lerp(r,tint(14,1.2,.24,.95),p) if trees else r
    if s==3:
        g=np.maximum(g,smooth(H,38,47)*(1-smooth(H,165,185))*smooth(S,.05,.16))
        L=f.mean(2); ice=lerp(np.array([.45,.54,.64]),np.array([.965,.98,1.0]),smooth(L,.3,.74)); r=lerp(f,ice,g*.93); r=lerp(r,lerp(f,np.array([.99,.95,.97]),.55),p) if trees else r
        path_=smooth(H,16,22)*(1-smooth(H,44,50))*smooth(V,.8,.9); r=lerp(r,r*np.array([.95,.965,1.02])+.012,path_)
    r=(np.clip(r,0,1)*255).astype(np.uint8); return np.dstack([r,al]) if al is not None else r
def snowcap(sp,t=15,seed=3):
    """沿物件上緣長出一層厚薄不一的積雪，獨立成一張可開關的圖。"""
    a=(sp[...,3]>120).astype(np.uint8); h,w=a.shape; n=noise(1,w,26,seed)[0]+.5*noise(1,w,9,seed+1)[0]; th=(t*(.45+n*.75)).astype(int); cap=np.zeros_like(a)
    for x in range(w):
        for y in np.where((a[:,x]==1)&(np.r_[0,a[:-1,x]]==0))[0]:
            if y+34<h and a[min(h-1,y+34),x]: cap[max(0,y-3):y+th[x],x]=1
    cap=cv2.morphologyEx(cap,cv2.MORPH_OPEN,np.ones((3,7),np.uint8)); cap=(cv2.GaussianBlur(cap.astype(np.float32),(0,0),2)>.5).astype(np.uint8); low=np.clip(cap.astype(int)-np.roll(cap,-5,0),0,1); edge=cv2.dilate(cap,np.ones((3,3),np.uint8))-cap
    rgb=np.zeros((h,w,3),np.float32); rgb[:]=(250,252,255); rgb[low>0]=(208,222,240); rgb[edge>0]=(124,132,158); A=cv2.GaussianBlur(np.maximum(cap,edge).astype(np.float32),(0,0),.7)
    return np.dstack([rgb,A*255]).astype(np.uint8)
def ruin(sp,ivy=(),door=None,weeds=True):
    f=sp[...,:3].astype(np.float32); L=f.mean(2,keepdims=True); f=L+(f-L)*.5; f=(f*.86+34)*np.array([1,.975,.93])*(.92+.12*noise(*f.shape[:2],60,5)[...,None]); o=np.dstack([f,sp[...,3]]).clip(0,255).astype(np.uint8)
    for x,y,w in ivy: over(o,fit(vec('ruin_ivy'),w=w),x,y)
    if door: p=fit(vec('ruin_planks'),w=door[2]); over(o,p,door[0]-p.shape[1]//2,door[1]-p.shape[0]//2)
    if weeds:
        g=fit(vec('ruin_weeds'),h=44); y=o.shape[0]-46
        for x in range(4,o.shape[1]-g.shape[1],int(g.shape[1]*1.15)): over(o,g,x,y)
    return o
def dry(sp):
    """乾涸的噴泉：拿掉水柱，池底露出石頭。座標以 866×618 的草圖為準。"""
    h,w=sp.shape[:2]; k=w/866; S=lambda *v:[int(round(q*k)) for q in v]; o=sp.copy()
    def E(m,x,y,a,b,v=1): x,y,a,b=S(x,y,a,b); cv2.ellipse(m,(x,y),(a,b),0,0,360,v,-1)
    def B(m,x0,y0,x1,y1,v=1): x0,y0,x1,y1=S(x0,y0,x1,y1); m[y0:y1,x0:x1]=v
    keep=np.zeros((h,w),np.float32); E(keep,424,60,52,54); E(keep,424,148,58,54); E(keep,425,217,97,37); B(keep,392,225,460,330); E(keep,426,336,154,50); B(keep,0,245,214,618); B(keep,664,360,866,618); E(keep,430,455,300,90); B(keep,120,440,740,618)
    keep=cv2.GaussianBlur(keep,(0,0),1.2); o[...,3]=(o[...,3]*keep).astype(np.uint8)
    pool=np.zeros((h,w),np.float32); E(pool,428,450,264,70); E(pool,242,392,26,14); E(pool,603,392,26,14)
    for f in ((272,532,74,58),(540,548,58,64),(545,510,24,30),(667,530,78,62),(145,495,56,46),(720,490,40,34),(784,430,82,60),(90,425,80,66)): E(pool,*f,0)
    c=np.array([S(396,340),S(460,340),S(462,420),S(474,462),S(428,474),S(378,462),S(394,420)],np.int32); cv2.fillPoly(pool,[c],0)
    H=cv2.cvtColor(sp[...,:3],cv2.COLOR_RGB2HSV).astype(int); cup=np.zeros((h,w),np.float32); E(cup,426,322,122,24); cup*=((H[...,0]>85)&(H[...,0]<130)&(H[...,1]>50))|(sp[...,:3].min(2)>225); cup=cv2.dilate(cup,np.ones((3,3)))
    y=np.linspace(0,1,h)[:,None,None]; stone=np.array([176,160,150])+(noise(h,w,34,8)[...,None]-.5)*46+(noise(h,w,7,9)[...,None]-.5)*16-24*(1-y); m=cv2.GaussianBlur(np.maximum(pool,cup),(0,0),1)[...,None]
    o[...,:3]=(o[...,:3]*(1-m)+stone*m).clip(0,255).astype(np.uint8); return o
# ---- 背景 ----
def sky(s):
    top,bot=[((158,194,222),(226,238,244)),((140,192,230),(222,240,248)),((168,194,220),(250,232,212)),((160,178,214),(222,230,244))][s]; h,w=480,1672
    t=np.linspace(0,1,h)[:,None,None]; c=(np.array(top)*(1-t)+np.array(bot)*t)*np.ones((1,w,1)); c+=(noise(h,w,90,2)[...,None]-.5)*16+(rs.rand(h,w,1)-.5)*7
    return c.clip(0,255).astype(np.uint8)
def clouds():
    out=[]
    for i,(w,h) in enumerate(((300,96),(230,74))):
        m=np.zeros((h,w),np.float32)
        for cx,cy,r in ((.2,.72,.2),(.36,.5,.32),(.55,.42,.38),(.74,.6,.28),(.87,.76,.16)): cv2.ellipse(m,(int(cx*w),int(cy*h)),(int(r*h*1.15),int(r*h)),0,0,360,1,-1)
        m[int(h*.86):]=0; m=cv2.GaussianBlur(m,(0,0),1.6); sh=smooth(np.linspace(0,1,h),.45,.95)[:,None]*np.ones((1,w)); c=lerp(np.array([255.,253,248]),np.array([222.,230,240]),sh)+(noise(h,w,24,i)[...,None]-.5)*12; out.append(np.dstack([c,m*235]).clip(0,255).astype(np.uint8))
    return out
# 自動補畫留下的小碎片：（中心、半徑）←（取樣中心）
FIXES=[(1016,609,30,16,660,560),(1650,626,16,18,1560,662),(128,270,16,24,60,240),(288,272,18,20,330,180),(1112,241,16,14,1075,262),(1371,266,14,24,1400,300),(511,554,20,26,470,560),(80,376,16,24,130,372),(45,560,14,22,30,600),(1226,612,24,22,1160,680),(1432,608,28,16,1300,690),(584,502,18,16,640,520),(1458,667,18,14,1400,664),(372,548,16,18,320,560),(588,642,28,12,560,700),(1140,372,12,14,1190,400)]
def town_plate():
    p=cv2.imread(OUT+'town.png')[:,:,::-1].copy()
    for x,y,a,b,u,v in FIXES:
        A,B=a+5,b+5; m=np.zeros((B*2,A*2),np.float32); cv2.ellipse(m,(A,B),(a,b),0,0,360,1,-1); m=cv2.GaussianBlur(m,(0,0),2)[...,None]; x=min(x,1671-A); p[y-B:y+B,x-A:x+A]=(p[y-B:y+B,x-A:x+A]*(1-m)+p[v-B:v+B,u-A:u+A]*m).astype(np.uint8)
    return p
def town_layers():
    p=town_plate(); f=p.astype(np.float32); H=cv2.cvtColor(p,cv2.COLOR_RGB2HSV).astype(int)
    # 天空：從上緣往下連通的淡藍與白
    q=((f[...,2]>f[...,0]-12)&(f.min(2)>176)).astype(np.uint8); q[150:]=0; q[:78]=1; q=cv2.morphologyEx(q,cv2.MORPH_OPEN,np.ones((3,3),np.uint8)); n,l=cv2.connectedComponents(q,connectivity=4); s=(l==l[5,5]).astype(np.uint8); s=cv2.morphologyEx(s,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); s[:94,1130:1470]=1
    al=1-cv2.GaussianBlur(s.astype(np.float32),(0,0),1); line=np.full((941,1672),0,np.float32); x=np.arange(1672); yy=(318+10*np.sin(x/90)+6*np.sin(x/37)).astype(int)
    for i in x: line[:yy[i],i]=1
    line=cv2.GaussianBlur(line,(0,0),7); far=np.dstack([p,(al*line*255).astype(np.uint8)])[:350]; ground=np.dstack([p,np.where(np.arange(941)[:,None]>250,255,0)*np.ones((1,1672))]).astype(np.uint8)
    # 介面擋住的樹冠：把樹梢鏡射向上，補成圓弧
    row=far[84,:,3]>128; i=0; top=np.zeros((78,1672,4),np.uint8)
    while i<1672:
        if not row[i]: i+=1; continue
        j=i
        while j<1672 and row[j]: j+=1
        n=max(1,round((j-i)/120)); w=(j-i)/n
        for q in range(n):
            a,b=int(i+q*w)-(6 if q else 0),int(i+(q+1)*w)+6
            for X in range(max(0,a),min(1672,b)):
                u=(X-a)/(b-a)*2-1; hh=int(min(46,(b-a)*.34)*math.sqrt(max(0,1-u*u))*(1+.12*math.sin(X/5)))
                for Y in range(hh): top[77-Y,X]=far[80+Y,X]; top[77-Y,X,3]=255
        i=j
    far[78:84]=np.where(far[78:84,:,3:]>0,far[84:90][::-1],far[78:84]); far[:78]=top
    # 前景花叢
    fl=cut(p,(0,712,470,941),[(180,712,240,752),(385,712,470,850)],[(20,820,140,925)]); fr=cut(p,(1190,735,1672,941),[(1190,735,1370,800),(1190,735,1240,850)],[(1230,860,1300,915)])
    fl[:,0:3]=fl[:,3:4]; fr[:,-3:]=fr[:,-4:-3]
    return far,ground,rgba(p,fl)[0],rgba(p,fr)[0]
def shop_ground():
    """小舖與小鎮是同一片地：取小鎮地面的下半部，最下面一段略為拉長，補到畫面外。"""
    p=town_plate()[321:]; p=np.vstack([p[:-170],cv2.resize(p[-170:],(p.shape[1],222),interpolation=cv2.INTER_CUBIC)]); a=np.full(p.shape[:2],255,np.float32); a[:30]*=np.linspace(0,1,30)[:,None]
    return np.dstack([p,a]).astype(np.uint8)
def A_(x): return np.dstack([x,np.full(x.shape[:2],255,np.uint8)])
def soft(b,im,x,y,l=0,t=0,r=0,d=0):
    """貼上一塊，四邊可各自羽化。"""
    h,w=im.shape[:2]; m=np.ones((h,w),np.float32); X=np.arange(w)[None]; Y=np.arange(h)[:,None]
    if l: m*=np.clip(X/l,0,1)
    if r: m*=np.clip((w-1-X)/r,0,1)
    if t: m*=np.clip(Y/t,0,1)
    if d: m*=np.clip((h-1-Y)/d,0,1)
    over(b,np.dstack([im[...,:3],m*255]).astype(np.uint8),x,y)
def wall_():
    w=np.zeros((941,1672,3),np.float32); w[:]=(240,214,206); w+=(noise(941,1672,120,6)[...,None]-.5)*18+(rs.rand(941,1672,1)-.5)*6; w=w.clip(0,255).astype(np.uint8)
    for x in range(30,1672,88): cv2.line(w,(x,0),(x,941),(233,201,194),5,cv2.LINE_AA)
    return w
def beam(b,x0,y0,x1,y1,seed=1):
    g=cv2.resize(vec('desk_top')[24:104],(max(x1-x0,y1-y0),min(x1-x0,y1-y0))); g=np.rot90(g).copy() if y1-y0>x1-x0 else g; over(b,g,x0,y0); cv2.rectangle(b,(x0,y0),(x1,y1),(110,78,62),4,cv2.LINE_AA)
def window(b,x,y,w,h):
    """窗外就是小鎮：上緣取 ART_004 的遮陽棚與吊燈，下方接小鎮地面。"""
    t=cv2.imread(OUT+'town.png')[:,:,::-1][330:760,560:1300]; soft(b,cv2.resize(t,(w,h-148)),x,y+148); v=art(4)[76:232,496:1112]; soft(b,cv2.resize(v,(w,round(156*w/616))),x,y,d=26)
    beam(b,x-22,y-6,x,y+h); beam(b,x+w,y-6,x+w+22,y+h); beam(b,x-34,y+h-8,x+w+34,y+h+20)
def pot(b,n,x,y,k=1.0): sp=one(n)[1][0]; sp=fit(sp,k=k); over(b,sp,x,y-sp.shape[0])
def room_desk():
    o=wall_(); a=art(4); window(o,496,76,616,330); soft(o,a[118:270,1112:1194],1150,150,8,8,8,8); w=cv2.resize(vec('panelling'),(1672,240)); over(o,w,0,420)
    over(o,A_(a[72:640,0:395]),0,72); beam(o,392,72,418,640)
    pot(o,'pots',1130,424,.9); pot(o,'crop_daisy',500,404,.8); pot(o,'crop_lavender',1010,404,.8)
    over(o,cv2.resize(vec('desk_top')[:110],(1672,76)),0,0); over(o,cv2.resize(vec('desk_top'),(1672,310)),0,632); return o
def room_kitchen():
    o=wall_(); a=art(5); d=art(4); over(o,cv2.resize(vec('panelling'),(1672,300)),0,478); over(o,A_(d[72:470,0:250]),0,40); over(o,A_(a[0:470,283:540]),250,0); beam(o,240,0,262,478); beam(o,500,0,526,478); beam(o,0,452,526,482)
    v=a[98:452,1068:1394].copy(); W=v.shape[1]; over(o,A_(v),1072,98); over(o,A_(v[:,::-1][:,:278]),1072+W,98); soft(o,a[0:140,1190:1394],1194,0,0,0,0,2); beam(o,1050,60,1074,478); beam(o,1050,448,1672,480); beam(o,1072,78,1672,102)
    over(o,cv2.resize(vec('desk_top')[:110],(1672,60)),0,0); over(o,cv2.resize(vec('desk_top'),(1672,250)),0,752); return o
def edge(a,m=10):
    """水彩筆觸會讓圖的最外圈露出空白，改用內側的顏色補滿（不縮放，格子才會對準）。"""
    h,w=a.shape[:2]; return cv2.copyMakeBorder(a[m:h-m,m:w-m],m,m,m,m,cv2.BORDER_REFLECT)
def webp(n,im,q=84): cv2.imwrite(DST+n+'.webp',cv2.cvtColor(im,cv2.COLOR_RGBA2BGRA) if im.shape[2]==4 else im[:,:,::-1],[cv2.IMWRITE_WEBP_QUALITY,q]); return os.path.getsize(DST+n+'.webp')//1024
SN=['spring','summer','autumn','winter']
def main():
    os.makedirs(DST,exist_ok=True)
    for f in glob.glob(DST+'*.webp'): os.remove(f)
    miss=[n for n in ('town',) if not os.path.exists(OUT+n+'.png')]
    with ProcessPoolExecutor(4) as ex: list(ex.map(run_plate,miss)); cuts=dict(ex.map(one,CUTS)); ground=ex.submit(shop_ground); desk=ex.submit(room_desk); far,tg,fl,fr=town_layers(); cl=clouds(); sg=ground.result(); dk=desk.result()
    size={}
    for s in range(4):
        size['sky_'+SN[s]]=webp('sky_'+SN[s],sky(s),80); size['far_'+SN[s]]=webp('far_'+SN[s],season(far,s,True)); size['town_'+SN[s]]=webp('town_'+SN[s],season(tg,s,zone=blossoms(941,0))[250:]); size['shop_'+SN[s]]=webp('shop_'+SN[s],season(sg,s,zone=blossoms(sg.shape[0],321)))
    webp('room_desk',dk); webp('room_kitchen',room_kitchen()); webp('room_greenhouse',edge(vec('bg_greenhouse')[...,:3]))
    F={}; pos={}
    names={'mill':'mill','post':'post','bakery':'bakery','cafe':'cafe','board':'board','shop':'shop','kitchen':'kitchen','greenhouse':'greenhouse','fountain':'fountain'}
    R={'post':dict(ivy=[(18,96,250)],door=(151,226,86)),'bakery':dict(ivy=[(10,66,230)],door=(186,176,84)),'cafe':dict(ivy=[(96,96,250)],door=(217,204,80)),'kitchen':dict(ivy=[(6,58,250)],door=(197,192,86)),'greenhouse':dict(ivy=[(70,150,240)],door=(205,214,84)),'fountain':dict(ivy=[(110,196,180)])}
    # 風車：花叢取自母版，塔身與葉片各自獨立
    t=vec('mill_tower'); t=fit(t,h=278); mill=np.zeros((300,290,4),np.uint8); over(mill,t,145-t.shape[1]//2,300-t.shape[0]-14)
    lv,(lx,ly)=cuts['bush_mill']; over(mill,lv,2,300-lv.shape[0]); cuts['mill']=(mill,(50,86)); R['mill']=dict(ivy=[(70,96,150)],door=(145,236,74))
    for n in names:
        sp,(x,y)=cuts[n]; F['b_'+n]=fit(sp,k=K*SC); pos[n]=[round(x*K,1),round(y*K,1),round(sp.shape[1]*K,1),round(sp.shape[0]*K,1)]; F['b_'+n+'_snow']=fit(snowcap(sp),k=K*SC)
        if n in R: F['b_'+n+'_ruin']=fit(ruin(dry(sp) if n=='fountain' else sp,**R[n]),k=K*SC)
    for n in ('bridge','lamp'): sp,(x,y)=cuts[n]; F[n]=fit(sp,k=K*SC); F[n+'_snow']=fit(snowcap(sp,10),k=K*SC); pos[n]=[round(x*K,1),round(y*K,1)]
    for n,sp in (('fore_l',fl),('fore_r',fr)): F[n]=fit(sp,k=K*SC); F[n+'_snow']=fit(snowcap(sp,12),k=K*SC)
    for i,c in enumerate(cl): F[f'cloud_{i}']=fit(c,k=K*SC)
    who={'duck':(118,dict(idle='sing',happy='run',thanks='happy',walk='walk')),'poppy':(142,dict(idle='idle',happy='happy',thanks='talk',walk='walk')),'fox':(132,dict(idle='idle',happy='happy',thanks='talk',walk='walk')),'lamb':(136,dict(idle='happy',happy='happy',thanks='happy',walk='walk')),'mochi':(120,dict(idle='idle',happy='idle',thanks='idle',walk='front'))}
    for w,(h,p) in who.items():
        for k_,c in p.items(): F[f'cust_{w}_{k_}']=fit(cuts[f'{w}_{c}'][0],h=round(h*SC))
    for w,b in (('poppy','bust_poppy'),('fox','bust_fox'),('duck','bust_duck')): F['bust_'+w]=fit(cuts[b][0],k=K*SC)
    for a,c,h in (('idle','girl_idle',176),('cheer','girl_cheer',226),('walk','girl_walk',150),('think','girl_think',240),('note','girl_note',150),('desk','girl_desk',300)): F['girl_'+a]=fit(cuts[c][0],h=round(h*SC))
    F['mochi_sleep']=fit(cuts['mochi_sleep'][0],h=round(70*SC)); F['mochi_read']=fit(cuts['bench_cat'][0],k=K*SC); F['prop_board']=fit(cuts['sign_board'][0],k=K*SC); F['prop_can']=fit(cuts['can'][0],k=K*SC); F['prop_basket']=fit(cuts['basket'][0],k=K*SC); F['prop_pots']=fit(cuts['pots'][0],k=K*SC); F['lantern']=fit(cuts['lantern'][0],k=K*SC)
    for c in ('daisy','lavender','tulip','peony','strawberry','blueberry'): F[f'crop_{c}_ripe']=fit(cuts['crop_'+c][0],w=round(92*SC*(.92 if c in('tulip','peony') else 1)))
    old={os.path.basename(f)[:-4] for f in glob.glob(OUT+'vec/*.png')}
    for n in sorted(old):
        if n in F or n.startswith(('bg_','desk_top','panelling')) or n in ('crop_%s_ripe_hc'%c for c in ('daisy','lavender','tulip','peony','strawberry','blueberry')): continue
        F[n]=vec(n)
    pack(F,pos); print(size)
    print('total KB',sum(os.path.getsize(f) for f in glob.glob(DST+'*.webp'))//1024)
def run_plate(n): save(OUT+n+'.png',plates.JOBS[n]())
LATE=('jar_','room','letter','checkcloth','bust_','fruit_','tile_','girl_desk','girl_think','b_','bridge','fore_','lamp','blades','lantern','mochi_read','cust_bruno','cust_hamster','bunting','stamp_','girl_note','girl_walk')
def pack(F,pos):
    """第一批（小舖）先載入；小鎮、花語桌與迷你遊戲的圖集到了那裡才載。"""
    M,P=2048,3; pages=[]; group=lambda n:1 if n.startswith(LATE) and not n.endswith(('_mini',)) else 0
    # 小舖遠景用的小建築
    for n in ('mill','post','bakery','cafe'):
        for v in ('','_ruin','_snow'): F['m_'+n+v]=fit(F['b_'+n+v],k=.62)
    F['m_blades']=fit(F['blades'],k=.62)
    for gi in (0,1):
        ps=[]
        for n,im in sorted(((n,i) for n,i in F.items() if group(n)==gi),key=lambda t:(-t[1].shape[0],-t[1].shape[1])):
            h,w=im.shape[:2]; done=False
            for p in ps:
                for r in p['rows']:
                    if h<=r[2] and r[0]+w+P<=M: p['f'][n]=[r[0],r[1],w,h]; r[0]+=w+P; done=True; break
                if not done and p['y']+h+P<=M: p['f'][n]=[P,p['y'],w,h]; p['rows'].append([P+w+P,p['y'],h]); p['y']+=h+P; done=True
                if done: break
            if not done: ps.append(dict(rows=[[P+w+P,P,h]],y=P+h+P,f={n:[P,P,w,h]}))
        for p in ps: p['late']=gi; pages.append(p)
    meta=dict(scale=SC,pages=[],town=pos)
    for i,p in enumerate(pages):
        c=np.zeros((min(M,p['y']),M,4),np.uint8)
        for n,(x,y,w,h) in p['f'].items(): c[y:y+h,x:x+w]=F[n]
        print('atlas',i,c.shape[0],webp(f'atlas{i}',c,86),'KB',len(p['f']),'late' if p['late'] else 'first'); meta['pages'].append(dict(w=M,h=c.shape[0],late=p['late'],frames=p['f']))
    json.dump(meta,open(DST+'atlas.json','w'),separators=(',',':'))
if __name__=='__main__': main()
