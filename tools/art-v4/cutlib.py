"""用 OpenCV 傳統方法（GrabCut、色彩遮罩）從美術母版裁出單一物件，不使用任何外部模型。"""
import numpy as np, cv2
import os
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
A=ROOT+'/art/ART_%03d.png'
def art(n): return cv2.imread(A%n)[:,:,::-1].copy()
def cut(img,box,neg=(),pos=(),rim=True,it=5):
    x0,y0,x1,y1=box; m=16; H,W=img.shape[:2]
    X0,Y0,X1,Y1=max(0,x0-m),max(0,y0-m),min(W,x1+m),min(H,y1+m); w=img[Y0:Y1,X0:X1].copy()
    k=np.full(w.shape[:2],cv2.GC_BGD,np.uint8); k[y0-Y0:y1-Y0,x0-X0:x1-X0]=cv2.GC_PR_FGD
    for a,b,c,d in neg: k[max(0,b-Y0):d-Y0,max(0,a-X0):c-X0]=cv2.GC_BGD
    for a,b,c,d in pos: k[b-Y0:d-Y0,a-X0:c-X0]=cv2.GC_FGD
    cv2.grabCut(w[:,:,::-1].copy(),k,None,np.zeros((1,65)),np.zeros((1,65)),it,cv2.GC_INIT_WITH_MASK)
    f=((k==1)|(k==3)).astype(np.uint8)
    f=cv2.morphologyEx(f,cv2.MORPH_OPEN,np.ones((3,3),np.uint8)); f=cv2.morphologyEx(f,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))
    n,l,s,_=cv2.connectedComponentsWithStats(f); big=max(s[1:,4]) if n>1 else 0
    for i in range(1,n):
        if s[i,4]<big*.02: f[l==i]=0
    q=np.pad(f,1); n,l,s,_=cv2.connectedComponentsWithStats(1-q); 
    for i in range(1,n):
        if i!=l[0,0] and s[i,4]<big*.03: q[l==i]=1
    f=q[1:-1,1:-1]
    if rim:
        near=cv2.dilate(f,np.ones((3,3),np.uint8),iterations=4)>0; f[near&(w.min(2)>225)]=1; f=cv2.morphologyEx(f,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    o=np.zeros((H,W),np.uint8); o[Y0:Y1,X0:X1]=f; return o
def rgba(img,mask,soft=.8,pad=4):
    ys,xs=np.where(mask>0); y0,y1,x0,x1=max(0,ys.min()-pad),min(img.shape[0],ys.max()+pad+1),max(0,xs.min()-pad),min(img.shape[1],xs.max()+pad+1)
    a=cv2.GaussianBlur(mask[y0:y1,x0:x1].astype(np.float32)*255,(0,0),soft); return np.dstack([img[y0:y1,x0:x1],np.clip(a,0,255).astype(np.uint8)]),(x0,y0)
def save(p,im): cv2.imwrite(p,cv2.cvtColor(im,cv2.COLOR_RGBA2BGRA) if im.shape[2]==4 else im[:,:,::-1])
def sheet(items,path,W=1500,bg=(120,150,190),k=1.0):
    x=y=6;rh=0;pos=[]
    for n,im in items:
        h,w=int(im.shape[0]*k),int(im.shape[1]*k)
        if x+w>W: x=6;y+=rh+20;rh=0
        pos.append((x,y,w,h)); x+=w+8; rh=max(rh,h)
    c=np.zeros((y+rh+20,W,3),np.uint8); c[:]=bg
    for (n,im),(x,y,w,h) in zip(items,pos):
        r=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA); a=r[...,3:]/255. if r.shape[2]==4 else np.ones((h,w,1)); v=min(w,W-x); c[y:y+h,x:x+v]=(c[y:y+h,x:x+v]*(1-a[:,:v])+r[:,:v,:3]*a[:,:v]).astype(np.uint8); cv2.putText(c,n,(x,y+h+14),0,.42,(255,255,255),1)
    save(path,c)
