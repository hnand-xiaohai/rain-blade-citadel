"""Report bbox + foot-anchor of sprites.

Usage: py -I metrics.py <sprite.png> [...]
"""
import sys

import numpy as np
from PIL import Image

for p in sys.argv[1:]:
    im = Image.open(p).convert("RGBA")
    a = np.asarray(im)[..., 3]
    ys, xs = np.nonzero(a > 8)
    if not len(xs):
        print(f"{p}: empty")
        continue
    l, r, t, b = xs.min(), xs.max(), ys.min(), ys.max()
    h = b - t + 1
    # foot centroid: bottom 12% of the figure
    band = ys >= b - max(2, int(h * 0.12))
    foot_x = xs[band].mean()
    print(f"{p.split('/')[-1].split(chr(92))[-1]}: bbox x[{l},{r}] y[{t},{b}] "
          f"w={r-l+1} h={h} footX={foot_x:.0f} canvasCenter={(l+r)/2:.0f}")