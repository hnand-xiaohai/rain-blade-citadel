"""Print an RGBA scanline across a sprite edge.

Usage: py -I scan.py <sprite.png> <y> <x0> <x1>
"""
import sys

import numpy as np
from PIL import Image

a = np.asarray(Image.open(sys.argv[1]).convert("RGBA"))
y, x0, x1 = int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
for x in range(x0, x1):
    r, g, b, al = [int(v) for v in a[y, x]]
    ch = max(r, g, b) - min(r, g, b)
    lum = (299 * r + 587 * g + 114 * b) / 1000.0
    print(f"x={x:4d} rgba=({r:3d},{g:3d},{b:3d},{al:3d}) lum={lum:5.1f} chroma={ch:3d}")