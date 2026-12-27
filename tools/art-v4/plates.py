"""背景層：把母版上的物件與介面抹掉，再拆成天空、遠景、地面、前景。以 OpenCV 的 shift-map 填補，結果快取在 .art-build。"""
import sys, os
from cutlib import *; from cuts import CUTS
OUT=ROOT+'/.art-build/'
def ell(m,cx,cy,rx,ry): cv2.ellipse(m,(cx,cy),(rx,ry),0,0,360,1,-1)
def fill(im,m,k=1.0):
    h,w=im.shape[:2]; s=cv2.resize(im,None,fx=k,fy=k,interpolation=cv2.INTER_AREA) if k!=1 else im; q=cv2.resize(m,(s.shape[1],s.shape[0]),interpolation=cv2.INTER_NEAREST)
    lab=cv2.cvtColor(s,cv2.COLOR_RGB2Lab); o=np.zeros_like(lab); cv2.xphoto.inpaint(lab,(1-q)*255,o,cv2.xphoto.INPAINT_SHIFTMAP); r=cv2.cvtColor(o,cv2.COLOR_Lab2RGB)
    r=cv2.resize(r,(w,h),interpolation=cv2.INTER_CUBIC) if k!=1 else r; a=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.2)[...,None]; return (im*(1-a)+r*a).astype(np.uint8)
def grow(m,n): return cv2.dilate(m,np.ones((3,3),np.uint8),iterations=n)
def town():
    im=art(1); m=np.zeros(im.shape[:2],np.uint8)
    for n,(s,b,neg,pos) in CUTS.items():
        if s==1: m|=cut(im,b,neg,pos)
    for b in [(322,380,475,488),(1490,325,1615,448),(15,390,100,560),(1238,378,1320,548),(958,372,1102,478)]: m|=cut(im,b)
    ell(m,690,592,206,74); m[370:600,600:780]=1; ell(m,560,560,60,46); ell(m,820,560,70,46); ell(m,790,500,50,40)
    ell(m,495,641,26,28); ell(m,975,445,40,28); ell(m,204,122,24,24); ell(m,517,142,24,24); ell(m,1247,150,24,24); ell(m,100,238,24,26); ell(m,316,238,24,30); ell(m,640,240,24,30); ell(m,408,240,20,24)
    for b in [(50,352,130,390),(55,295,190,385),(255,290,352,385),(372,322,490,386),(556,330,622,386),(752,308,905,392),(975,308,1045,392),(1160,310,1235,382),(1280,310,1400,386),(1040,238,1160,380),(1255,590,1345,690),(1335,612,1420,692),(1518,610,1650,692),(1385,345,1455,412),(940,325,1012,392),(120,625,300,715),(280,605,380,712),(612,300,662,376),(962,618,1034,690),(1205,632,1340,800),(50,455,100,525),(395,690,500,768),(735,270,772,322),(1276,430,1320,494)]: m[b[1]:b[3],b[0]:b[2]]=1
    m=grow(m,5); m[0:78,:]=1; m[0:95,1135:1468]=1
    r=fill(im,m); r[:78]=im[70:71].mean((0,1)); return r
JOBS={'town':town}
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for n in sys.argv[1:]: save(OUT+n+'.png',JOBS[n]())
