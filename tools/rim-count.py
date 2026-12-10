"""How many OPAQUE pale-neutral pixels are left (the visible white rim)?

Usage: py -I rim-count.py <sprite.png>
"""
import sys

import numpy as np
from PIL import Image

a = np.asarray(Image.open(sys.argv[1]).convert("RGBA")).astype(np.int16)
rgb, alpha = a[..., :3], a[..., 3]
mn, mx = rgb.min(axis=2), rgb.max(axis=2)
lum = rgb @ np.array([299, 587, 114]) / 1000.0
opaque = alpha >= 250
for lo, ch in ((235, 6), (240, 8), (245, 10), (235, 12)):
    m = opaque & (lum > lo) & ((mx - mn) <= ch)
    print(f"  lum>{lo} chroma<={ch}: {m.sum():6d} px  ({100.0*m.sum()/opaque.sum():.2f}% of opaque)")
print(f"  opaque total {opaque.sum()}")