"""Measure raw content bbox of every cell in a sheet, before normalizing.

Usage: py -I cells-metrics.py <sheet.png> [cols] [rows]
"""
import sys

import numpy as np
from PIL import Image

path = sys.argv[1]
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 3
rows = int(sys.argv[3]) if len(sys.argv) > 3 else 2

im = Image.open(path).convert("RGB")
cw, ch = im.width / cols, im.height / rows
for i in range(cols * rows):
    c, r = i % cols, i // cols
    cell = np.asarray(im.crop((round(c * cw), round(r * ch),
                               round((c + 1) * cw), round((r + 1) * ch)))).astype(np.int16)
    mn, mx = cell.min(axis=2), cell.max(axis=2)
    art = ~((mn >= 248) & ((mx - mn) <= 5))
    ys, xs = np.nonzero(art)
    if not len(xs):
        print(f"  {i+1}: empty")
        continue
    # head band: top 25% of the figure -- proxy for "how big is the character"
    t, b = ys.min(), ys.max()
    h = b - t + 1
    head = art[t:t + max(3, int(h * 0.25))]
    hy, hx = np.nonzero(head)
    head_w = hx.max() - hx.min() + 1 if len(hx) else 0
    print(f"  {i+1}: w={xs.max()-xs.min()+1:4d} h={h:4d}  headBandW={head_w:4d}  "
          f"footY={b} centerX={(xs.min()+xs.max())//2}")