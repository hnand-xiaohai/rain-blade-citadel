import sys, os
import numpy as np
from PIL import Image, ImageDraw

path, out = sys.argv[1], sys.argv[2]
cols, rows = 4, 2
im = Image.open(path).convert('RGB')
cw, ch = im.width // cols, im.height // rows
cell = 220
sheet = Image.new('RGB', (cols * cell, rows * cell), (255, 255, 255))
d = ImageDraw.Draw(sheet)
for i in range(cols * rows):
    c, r = i % cols, i // cols
    p = im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)).resize((cell, cell), Image.LANCZOS)
    sheet.paste(p, (c * cell, r * cell))
    d.rectangle([c * cell, r * cell, c * cell + 34, r * cell + 20], fill=(0, 0, 0))
    d.text((c * cell + 4, r * cell + 4), '#%d' % (i + 1), fill=(255, 255, 0))
sheet.save(out)
print(out, sheet.size)