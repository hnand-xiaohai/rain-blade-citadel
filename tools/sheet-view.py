import sys, os
import numpy as np
from PIL import Image, ImageDraw

root = sys.argv[1]
names = sys.argv[2].split(',')
out = sys.argv[3]
bg = tuple(int(x) for x in (sys.argv[4] if len(sys.argv) > 4 else '40,46,58').split(','))

cell = 260
cols = min(8, len(names))
rows = (len(names) + cols - 1) // cols
sheet = Image.new('RGBA', (cols * cell, rows * cell), bg + (255,))
d = ImageDraw.Draw(sheet)
for i, n in enumerate(names):
    p = os.path.join(root, n + '.png')
    im = Image.open(p).convert('RGBA')
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > 8)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    s = min(cell / im.width, (cell - 18) / im.height)
    im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    x = (i % cols) * cell + (cell - im.width) // 2
    y = (i // cols) * cell + (cell - im.height) // 2
    sheet.alpha_composite(im, (x, y))
    d.text(((i % cols) * cell + 5, (i // cols) * cell + 3), n, fill=(230, 220, 200, 255))
sheet.convert('RGB').save(out)
print(out, sheet.size)