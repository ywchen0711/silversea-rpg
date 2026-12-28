# contact sheet of base + expression cuts:  python tools/faces_sheet.py ids out.jpg
import sys
from PIL import Image
ids, out = sys.argv[1].split(','), sys.argv[2]
E = ['', '_smile', '_angry', '_sad', '_surprise']
S = 192
sheet = Image.new('RGB', (S * len(E), S * len(ids)), (40, 40, 44))
for r, k in enumerate(ids):
    for c, e in enumerate(E):
        try:
            im = Image.open(f'art/cut/{k}{e}.webp').convert('RGBA').resize((S, S))
            sheet.paste(im, (c * S, r * S), im)
        except FileNotFoundError:
            pass
sheet.save(out, quality=85)
