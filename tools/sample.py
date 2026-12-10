"""Sample colour statistics of a rectangle in an image.

Usage: py -I sample.py <img.png> <l> <t> <r> <b> [label]
"""
import sys

import numpy as np
from PIL import Image

im = Image.open(sys.argv[1]).convert("RGB")
l, t, r, b = [int(v) for v in sys.argv[2:6]]
label = sys.argv[6] if len(sys.argv) > 6 else ""
a = np.asarray(im.crop((l, t, r, b))).astype(np.int16).reshape(-1, 3)
mn, mx = a.min(axis=1), a.max(axis=1)
ch = mx - mn
lum = a @ np.array([299, 587, 114]) / 1000.0
print(f"{label} n={len(a)}")
print(f"  mean {a.mean(axis=0).round(1)}  lum mean {lum.mean():.1f} p10 {np.percentile(lum,10):.0f} p90 {np.percentile(lum,90):.0f}")
print(f"  chroma mean {ch.mean():.1f} p90 {np.percentile(ch,90):.1f}")
sel = lum > 190
print(f"  lum>190: {sel.sum()} px, chroma mean {ch[sel].mean():.1f} p90 {np.percentile(ch[sel],90):.1f}, mean {a[sel].mean(axis=0).round(1)}")
sel2 = lum > 200
print(f"  lum>200: {sel2.sum()} px, chroma mean {ch[sel2].mean():.1f}, mean {a[sel2].mean(axis=0).round(1)}")