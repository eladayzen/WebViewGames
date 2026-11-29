# Flood-fill near-white background from the image border only (keeps white eyes/foam inside ink lines).
import sys
from collections import deque
from PIL import Image
src,dst=sys.argv[1],sys.argv[2]; crop_bottom=int(sys.argv[3]) if len(sys.argv)>3 else None
im=Image.open(src).convert('RGBA')
if crop_bottom: im=im.crop((0,0,im.width,crop_bottom))
W,H=im.size; px=im.load()
def bg(p): r,g,b,a=p; return min(r,g,b)>=225
seen=bytearray(W*H); q=deque()
for x in range(W):
  for y in (0,H-1): q.append((x,y))
for y in range(H):
  for x in (0,W-1): q.append((x,y))
while q:
  x,y=q.popleft(); i=y*W+x
  if seen[i]: continue
  seen[i]=1
  p=px[x,y]
  if not bg(p): continue
  m=min(p[:3]); a=0 if m>=245 else int(255*(245-m)/20)
  px[x,y]=(p[0],p[1],p[2],a)
  for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
    if 0<=nx<W and 0<=ny<H and not seen[ny*W+nx]: q.append((nx,ny))
bb=im.getbbox(); im=im.crop(bb)
s=512/max(im.size)
if s<1: im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
im.save(dst); print(dst, im.size)
