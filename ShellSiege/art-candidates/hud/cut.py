import cv2, numpy as np
from PIL import Image
T = cv2.imread('art-candidates/hud/HUD-empty.png')            # BGR 2048x1152
hsv = cv2.cvtColor(T, cv2.COLOR_BGR2HSV)                       # H 0-179
H,S,V = hsv[...,0].astype(int), hsv[...,1].astype(int), hsv[...,2].astype(int)
blue   = (H>=95)&(H<=135)&(S>110)                              # azure, cyan, navy
violet = (H>=130)&(H<=160)&(S>90)
orange = (H>=8)&(H<=25)&(S>190)&(V>200)
def cut(name, box, m, close=9, hull=False):
    x0,y0,x1,y1 = box
    sub = np.zeros(m.shape, np.uint8); sub[y0:y1,x0:x1] = m[y0:y1,x0:x1]*255
    sub = cv2.morphologyEx(sub, cv2.MORPH_CLOSE, np.ones((close,close),np.uint8))
    n,lab,st,_ = cv2.connectedComponentsWithStats(sub)
    k = 1+np.argmax(st[1:,cv2.CC_STAT_AREA]); mk = (lab==k).astype(np.uint8)*255
    cnts,_ = cv2.findContours(mk, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)   # fill holes
    mk = np.zeros_like(mk); cv2.drawContours(mk, cnts, -1, 255, -1)
    core = cv2.morphologyEx(mk, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15)))   # solid colour only, whiskers off
    if hull:
        cnts,_ = cv2.findContours(core, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        c = max(cnts, key=cv2.contourArea); core = np.zeros_like(core); cv2.fillPoly(core,[cv2.convexHull(c)],255)
    # win back the dark outline: dark pixels within ~9px of the core belong to the panel
    dil = cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(19,19)))
    dark = ((V<85)&(dil>0)).astype(np.uint8)*255
    mk = cv2.bitwise_or(core, dark)
    mk = cv2.morphologyEx(mk, cv2.MORPH_CLOSE, np.ones((7,7),np.uint8))
    cnts,_ = cv2.findContours(mk, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    mk = np.zeros_like(mk); cv2.drawContours(mk, cnts, -1, 255, -1)
    mk = cv2.morphologyEx(mk, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))
    mk = cv2.erode(mk, np.ones((3,3),np.uint8))
    a = cv2.GaussianBlur(mk,(0,0),1.2)
    ys,xs = np.where(a>8); b=(xs.min(),ys.min(),xs.max()+1,ys.max()+1)
    rgba = np.dstack([T, a])[b[1]:b[3], b[0]:b[2]]
    cv2.imwrite(f'art-candidates/hud/cut/{name}.png', rgba)
    print(name, b, rgba.shape[1],'x',rgba.shape[0])
cut('hud-health',  (10,5,760,240),   blue)
cut('hud-ribbon',  (780,0,1300,125), violet)
cut('hud-chip',    (860,124,1180,235), blue, hull=True)
cut('hud-plate',   (1410,20,1780,185), blue, hull=True)
cut('hud-btn-orange',(1750,20,1915,150), orange, hull=True)
cut('hud-btn-blue',(1895,15,2048,150), blue, hull=True)
cut('hud-diamond', (890,860,1160,1130), blue, hull=True)
# preview on green / white / black
names=['hud-health','hud-ribbon','hud-chip','hud-plate','hud-btn-orange','hud-btn-blue','hud-diamond']
rows=[]
for bg in [(0,200,0),(255,255,255),(0,0,0)]:
    x=10; sheet=Image.new('RGB',(2300,260),bg)
    for n in names:
        im=Image.open(f'art-candidates/hud/cut/{n}.png').convert('RGBA'); 
        im = Image.merge('RGBA',im.split()[2::-1]+(im.split()[3],)) if False else im
        sheet.paste(im,(x,10),im); x+=im.width+20
    rows.append(sheet)
out=Image.new('RGB',(2300,780)); [out.paste(r,(0,i*260)) for i,r in enumerate(rows)]; out.save('art-candidates/hud/cut/preview.png')
