"""樣張式補畫（Criminisi）：每次從附近找最相像的一小塊完整畫面貼上，筆觸與邊線都保持原本的銳利度。"""
import numpy as np, cv2
def patchfill(im, mask, r=13, reach=200, ban=None, level=.15):
    """im：RGB；mask：要補的地方為 1；ban：不可當作樣本的地方。回傳補好的圖。"""
    H,W=im.shape[:2]; P=r+2; im=cv2.copyMakeBorder(im,P,P,P,P,cv2.BORDER_REFLECT); hole=cv2.copyMakeBorder(mask.astype(np.uint8),P,P,P,P,cv2.BORDER_CONSTANT,value=0)
    border=np.ones_like(hole); border[P:-P,P:-P]=0
    lab=cv2.cvtColor(im,cv2.COLOR_RGB2Lab).astype(np.float32); out=im.copy(); bad=(hole|border)
    if ban is not None: bad|=cv2.copyMakeBorder(ban.astype(np.uint8),P,P,P,P,cv2.BORDER_CONSTANT,value=0)
    n=2*r+1; usable=cv2.boxFilter(bad.astype(np.float32),-1,(n,n),normalize=False)<.5; conf=1-hole.astype(np.float32)
    lab[hole>0]=0; soft=cv2.createHanningWindow((n,n),cv2.CV_32F)**.3
    while hole.any():
        y0,x0,y1,x1=(lambda q:(q[0].min(),q[1].min(),q[0].max(),q[1].max()))(np.where(hole)); Y0,X0,Y1,X1=max(0,y0-P),max(0,x0-P),y1+P+1,x1+P+1
        h=hole[Y0:Y1,X0:X1]; edge=cv2.dilate(h,np.ones((3,3),np.uint8),borderValue=0)-h; front=h-cv2.erode(h,np.ones((3,3),np.uint8),borderValue=1)
        C=cv2.boxFilter(conf[Y0:Y1,X0:X1],-1,(n,n)); L=lab[Y0:Y1,X0:X1,0]; gx=cv2.Sobel(L,cv2.CV_32F,1,0); gy=cv2.Sobel(L,cv2.CV_32F,0,1); near=cv2.dilate(h,np.ones((5,5),np.uint8)); G=np.hypot(gx,gy)*(1-near)
        D=cv2.dilate(G,np.ones((9,9),np.uint8)); pr=C*(D/255+.12)*front; py,px=np.unravel_index(int(np.argmax(pr)),pr.shape); y,x=py+Y0,px+X0
        y=min(max(y,P),H+P-1); x=min(max(x,P),W+P-1)
        t=lab[y-r:y+r+1,x-r:x+r+1]; m=(1-hole[y-r:y+r+1,x-r:x+r+1]).astype(np.float32); k=reach
        while True:
            a,b,c,d=max(r,y-k),max(r,x-k),min(H+2*P-r-1,y+k),min(W+2*P-r-1,x+k); ok=usable[a:c+1,b:d+1]
            if ok.sum()>50 or k>2000: break
            k=int(k*1.6)
        I=lab[a-r:c+r+1,b-r:d+r+1]/255; T=t/255; s=(cv2.matchTemplate((I*I).sum(2),m,cv2.TM_CCORR)-2*sum(cv2.matchTemplate(I[...,i],T[...,i]*m,cv2.TM_CCORR) for i in range(3)))*65025; s=np.where(ok,s,np.inf); s=s+(np.abs(np.arange(a,c+1)-y)[:,None]*1.0)*m.sum()*level
        q=np.unravel_index(int(np.argmin(s)),s.shape); v,u=q[0]+a,q[1]+b; w=hole[y-r:y+r+1,x-r:x+r+1]>0
        S=slice(y-r,y+r+1),slice(x-r,x+r+1); R=slice(v-r,v+r+1),slice(u-r,u+r+1)
        mine=(conf[S]<1)&~w; mix=mine[...,None]*soft[...,None]*.5; src=im[R].astype(np.float32)
        o=out[S].astype(np.float32); o=o*(1-mix)+src*mix; o[w]=src[w]; out[S]=o.clip(0,255).astype(np.uint8); lab[S]=cv2.cvtColor(out[S],cv2.COLOR_RGB2Lab).astype(np.float32)
        cs=conf[S]; cs[w]=min(.98,float(C[py,px])*.98); hole[S]=0
    return out[P:-P,P:-P]
