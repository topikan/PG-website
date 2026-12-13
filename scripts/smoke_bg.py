import numpy as np, cv2, sys
W,H = int(sys.argv[1]), int(sys.argv[2]); out=sys.argv[3]
rng=np.random.default_rng(7)
def fbm(oct=7, base=4, persist=0.55, seed=0):
    r=np.random.default_rng(seed); acc=np.zeros((H,W),np.float32); amp=1; tot=0
    for k in range(oct):
        gw=max(2,int(base*2**k*W/1920*1.0)+2); gh=max(2,int(base*2**k*H/1920)+2)
        g=r.random((gh,gw)).astype(np.float32)
        acc+=cv2.resize(g,(W,H),interpolation=cv2.INTER_CUBIC)*amp; tot+=amp; amp*=persist
    return acc/tot
# domain warp for wispy smoke
n1=fbm(seed=1); n2=fbm(seed=2)
xs,ys=np.meshgrid(np.arange(W,dtype=np.float32),np.arange(H,dtype=np.float32))
s=W*0.08
base=fbm(oct=8,base=2,persist=0.6,seed=3)
warped=cv2.remap(base,xs+(n1-0.5)*s*2,ys+(n2-0.5)*s*2,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
x=xs/W; y=ys/H
# density: heavy at sides and bottom, light at top-center
side=np.clip(np.abs(x-0.5)*2,0,1)**1.3
bottom=np.clip((y-0.35)/0.65,0,1)**1.4
mask=np.clip(side*0.9+bottom*0.9+0.08,0,1)
smoke=np.clip((warped-0.34)*3.2,0,1)**1.15*mask
# red zones: low-frequency blobs, biased to bottom-left, top-left, bottom-right
rn=fbm(oct=4,base=2,seed=5)
redzone=np.clip((rn-0.5)*2,0,1)*0.4
bias=np.clip(np.exp(-((x-0.0)**2/0.03+(y-0.6)**2/0.25))*1.0+np.exp(-((x-0.15)**2/0.05+(y-0.15)**2/0.03))*0.7+np.exp(-((x-0.95)**2/0.02+(y-1.0)**2/0.05))*0.8,0,1)
red=np.clip(redzone*0.6+bias,0,1)*np.clip(smoke*1.8,0,1)
img=np.zeros((H,W,3),np.float32)
white=np.array([205,205,210],np.float32)/255
redc=np.array([210,20,18],np.float32)/255
img+=smoke[...,None]*white*0.75
img=img*(1-red[...,None]*0.75)+red[...,None]*redc*0.8
# fine grain
img+= (rng.random((H,W,1)).astype(np.float32)-0.5)*0.015
img=np.clip(img,0,1)
cv2.imwrite(out,(img[...,::-1]*255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,80])
