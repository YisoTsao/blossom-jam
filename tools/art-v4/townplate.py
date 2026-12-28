"""小鎮地面（v0.5）：保留 ART_001 的地面、花叢與小路，補掉會動的角色、會開關的物件和介面。
town_full 只是中間產物（放在不進版本庫的 .art-build/）；進遊戲前 build.py 的 lots() 會再挖掉所有房屋，房屋一律是獨立圖層。"""
import sys, os
from cutlib import *; from cuts import CUTS; from patchfill import patchfill
OUT=ROOT+'/.art-build/'; RING=(693,578,206,84)
def Z(): return np.zeros((941,1672),np.uint8)
def E(m,x,y,a,b,v=1): cv2.ellipse(m,(x,y),(a,b),0,0,360,v,-1); return m
def B(m,a,b,c,d,v=1): m[b:d,a:c]=v; return m
def grow(m,n): return cv2.dilate(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*n+1,2*n+1)))
def fill(im,m,ban,join=9,**k):
    """相連的洞一起補，不相連的各自補。"""
    n,l,st,_=cv2.connectedComponentsWithStats(grow(m,join)); o=im.copy(); ban=ban|m
    for i in range(1,n):
        x,y,w,h=st[i][:4]; R=260; a,b,c,d=max(0,y-R),max(0,x-R),min(941,y+h+R),min(1672,x+w+R); q=((l[a:c,b:d]==i)&(m[a:c,b:d]>0)).astype(np.uint8)
        v=(ban[a:c,b:d]&(1-q)).copy(); v[:max(0,330-a)]|=np.uint8(y+h/2>345); r=patchfill(o[a:c,b:d],q,ban=v,**k); o[a:c,b:d][q>0]=r[q>0]
    e=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.1)[...,None]; return (im*(1-e)*(1-m[...,None])+o*m[...,None]+(1-m[...,None])*e*o).clip(0,255).astype(np.uint8)
STARS=[(204,122),(517,142),(1247,150)]
BLADES=[(118,150,215,212),(214,100,300,200),(130,190,232,302),(208,190,312,282)]
def fixed():
    """不能拿來當樣本的地方：房屋、圍籬、橋、溪流、長椅。"""
    b=Z()
    for r in [(48,95,335,390),(368,165,665,388),(750,155,1050,395),(1036,140,1412,385),(1455,200,1640,362),(98,436,470,722),(955,455,1262,692),(1250,430,1662,702),(0,0,1672,84),(0,745,1672,941),(320,272,440,310),(100,398,178,452),(1396,290,1470,325),(740,730,1090,890),(0,640,110,720)]: B(b,*r)
    return E(b,*RING)|B(Z(),600,370,785,560)
def town_full():
    im=art(1); ban=fixed(); m=Z()
    for n in ('duck_walk','poppy_walk','fox_walk','lamb_walk','girl_walk','lamp'): s,b,ng,ps=CUTS[n]; m|=cut(im,b,ng,ps)
    for b in [(1490,325,1615,448),(322,380,475,488),(15,390,100,560),(1238,378,1320,548),(1385,345,1455,412)]: m|=cut(im,b)
    girl=grow(cut(im,CUTS['girl_walk'][1]),6); m=B(grow(m,6),1276,428,1324,496)
    for e in [(445,756,48,16),(612,760,72,20),(930,712,56,18),(1275,785,62,18),(1052,474,50,14),(400,474,80,14),(1552,442,68,16),(492,641,24,26),(980,445,34,28)]: E(m,*e)
    for x,y in [(625,148),(683,220),(707,272),(1448,138),(431,195)]: E(m,x,y,15,13)
    E(m,*STARS[0],26,26)
    # 背景單純的小地方直接暈開再補紙紋
    t=Z(); [E(t,x,y,17,15) for x,y in [(547,88),(1120,146),(1357,138),(760,689)]]; [E(t,x,y,25,25) for x,y in STARS[1:]]; roof=Z(); cv2.fillPoly(roof,[np.array([(517,160),(430,240),(605,240)],np.int32)],1); B(roof,1150,168,1360,300); t&=1-roof
    q=cv2.inpaint(im[:,:,::-1].copy(),t,9,cv2.INPAINT_TELEA)[:,:,::-1].astype(np.float32); g=cv2.GaussianBlur(np.random.RandomState(4).randn(941,1672,1).astype(np.float32),(0,0),.9)[...,None]*9; a=cv2.GaussianBlur(t.astype(np.float32),(0,0),1)[...,None]; im=(im*(1-a)+(q+g)*a).clip(0,255).astype(np.uint8)
    # 噴泉左下角被主角擋住：石圈左右對稱，把右邊鏡射過來
    im=im.copy(); y0,y1=560,672; half=im[y0:y1,693:900][:,::-1]; ring=E(Z(),693,578,204,83); g=((girl>0)&(ring>0))[y0:y1,487:694]; a=cv2.GaussianBlur(g.astype(np.float32),(0,0),1.2)[...,None]; im[y0:y1,487:694]=(im[y0:y1,487:694]*(1-a)+half*a).astype(np.uint8); m[(girl>0)&(ring>0)]=0
    # 風車葉片：葉片會轉，底圖上的要拿掉
    k=Z()
    P=lambda q:np.array([(85+x/4,95+y/4) for x,y in q]).round().astype(np.int32)
    for q in ([(120,200),(230,105),(470,235),(440,350),(500,400),(470,440),(130,260)],[(690,40),(850,125),(850,160),(710,375),(600,345),(520,420)],[(345,470),(460,490),(520,440),(400,700),(350,830),(200,750)],[(560,400),(900,580),(880,620),(820,750),(640,650),(570,590)]): cv2.fillPoly(k,[P(q)],1)
    tower=Z(); cv2.fillPoly(tower,[P([(330,455),(380,350),(430,240),(505,205),(590,240),(670,340),(680,440),(645,460),(700,1010),(310,1010),(375,470)])],1)
    m|=grow(k,7)&(1-tower); top=im[78:82,20:80].mean((0,1)); im[:76]=top; im[:96,1135:1470]=top; im[:86,1588:1662]=top
    ban2=ban.copy(); B(ban2,300,84,372,300,0); return fill(im,m,ban2)
def town_clean(full):
    """小舖用：把房屋也拿掉的空地。小舖的田、桌子和攤位會蓋住大部分補畫的地方。"""
    im=art(1); m=Z()
    for n in ('mill','post','bakery','cafe','board','shop','kitchen','greenhouse'): q,b,ng,ps=CUTS[n]; m|=cut(im,b,ng,ps)
    for r in [(80,212,342,292),(50,290,350,388),(372,322,500,390),(556,300,664,388),(752,318,1048,394),(1040,238,1235,382),(1160,310,1408,386),(1472,300,1640,362),(98,590,460,722),(955,458,1262,695),(1262,590,1660,702)]: B(m,*r)
    B(m,735,735,1080,892); E(m,*RING); B(m,600,370,785,560); return fill(full,grow(m,7),fixed(),r=15,level=.9)
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True); f=town_full(); save(OUT+'town_full.png',f)
    if len(sys.argv)<2: save(OUT+'town.png',town_clean(f))
