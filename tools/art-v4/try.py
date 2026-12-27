import sys,time; from concurrent.futures import ProcessPoolExecutor
from cutlib import *; from cuts import CUTS
def one(n): s,b,neg,pos=CUTS[n]; im=art(s); return n,rgba(im,cut(im,b,neg,pos))[0]
if __name__=='__main__':
    names=[n for n in CUTS if len(sys.argv)<3 or any(n.startswith(p) for p in sys.argv[2:])]
    with ProcessPoolExecutor(4) as ex: r=list(ex.map(one,names))
    sheet(r,sys.argv[1] if len(sys.argv)>1 else '/tmp/art/sheet.png',1600)
