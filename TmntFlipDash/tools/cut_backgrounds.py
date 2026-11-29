"""Kolbo background art -> src/assets/. Buildings/cloud: white-keyed, trimmed
(bottom-cropped first where the model painted a ground line or shadow).
Textures: a centre crop mirror-tiled 2x2, so the tile is seamless and the
model's edge vignette never shows. usage: python3 tools/cut_backgrounds.py <raw dir>"""
import sys, os
from PIL import Image, ImageOps
sys.argv = sys.argv[:2]
here = os.path.dirname(__file__); sys.path.insert(0, here)
RAW = sys.argv[1]
import importlib.util
spec = importlib.util.spec_from_file_location('cs', os.path.join(here, 'cut_sprites.py'))
src = open(os.path.join(here, 'cut_sprites.py')).read().split('\nrun = key_white')[0]
ns = {'__file__': os.path.join(here, 'cut_sprites.py')}; sys.argv = ['x', RAW]; exec(src, ns)
key_white, save, OUT = ns['key_white'], ns['save'], ns['OUT']

for name, bottom_crop in [('bld0', 0), ('bld1', 0.03), ('bld2', 0), ('bld3', 0.09), ('cloud', 0)]:
    im = Image.open(os.path.join(RAW, name + '.png')).convert('RGB')
    if bottom_crop:
        k = key_white(im); bb = k.getbbox()
        im = im.crop((0, 0, im.width, bb[3] - int(im.height * bottom_crop)))
    save(key_white(im), name, 720 if name != 'cloud' else 300)

for name, box in [('tex_brick', (200, 200, 824, 824)), ('tex_sewer', (0, 0, 1024, 1024)), ('tex_street', (120, 220, 620, 720))]:
    t = Image.open(os.path.join(RAW, name + '.png')).convert('RGB').crop(box).resize((256, 256), Image.LANCZOS)
    if name == 'tex_sewer':
        tile = t
    else:
        tile = Image.new('RGB', (512, 512))
        tile.paste(t, (0, 0)); tile.paste(ImageOps.mirror(t), (256, 0))
        tile.paste(ImageOps.flip(t), (0, 256)); tile.paste(ImageOps.flip(ImageOps.mirror(t)), (256, 256))
    p = os.path.join(OUT, name + '.webp'); tile.save(p, 'WEBP', quality=85, method=6); print(p, tile.size)
