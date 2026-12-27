"""把封面要用的去背素材輸出成 PNG。用法：python3 tools/promo/cutouts.py <暫存資料夾> <Fredoka.ttf>（需要 .art-build/ 與 art/ 母版）"""
import os,sys,shutil
sys.path.insert(0,'tools/art-v4')
import cv2,numpy as np
import build as B
D,FONT=sys.argv[1:3]; os.makedirs(D,exist_ok=True)
def save(n,im): cv2.imwrite(f'{D}/{n}.png',cv2.cvtColor(im,cv2.COLOR_RGBA2BGRA))
for n in ('girl_desk','lamb_happy','mochi_idle','poppy_happy','fox_happy','duck_run'): save(n,B.one(n)[1][0])
for n in ('post','cafe','greenhouse'): save('h_'+n,B.one(n)[1][0])
t=B.fit(B.vec('mill_tower'),h=278); mill=np.zeros((330,330,4),np.uint8); B.over(mill,t,165-t.shape[1]//2,38); bl=B.fit(B.vec('blades'),w=190)
B.over(mill,bl,165-bl.shape[1]//2,96-bl.shape[0]//2)
save('h_mill',mill)
far,ground,fl,fr=B.town_layers(); bg=np.dstack([cv2.resize(B.sky(0),(1672,941)),np.full((941,1672),255,np.uint8)]); B.over(bg,far,0,0); B.over(bg,ground,0,0); save('bg',bg); save('fl',fl); save('fr',fr)
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont as fix
f=TTFont(FONT); f=fix(f,{a.axisTag:(700 if a.axisTag=='wght' else a.defaultValue) for a in f['fvar'].axes}) if 'fvar' in f else f; f.save(f'{D}/title.ttf')
