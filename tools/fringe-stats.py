"""Report how close to page-white the cut edges of a sprite are.

A halo is edge pixels whose colour is nearly the page white. Print the share of
non-solid pixels that are that pale, plus the mean colour of the edge ring.

Usage: py -I fringe-stats.py <sprite.png> [...]
"""
import sys

import numpy as np
from PIL import Image, ImageFilter


def stats(path):
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im).astype(np.float32)
    rgb, alpha = a[..., :3], a[..., 3] / 255.0
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)

    partial = (alpha > 0.02) & (alpha < 0.995)
    solid = alpha >= 0.995
    # Edge ring: opaque pixels within 2px of transparent -- these are what
    # silhouette against the background.
    t = Image.fromarray(((alpha < 0.5) * 255).astype(np.uint8), "L")
    near_t = np.asarray(t.filter(ImageFilter.MaxFilter(5))) > 0
    ring = solid & near_t

    def pct(mask, cond):
        return 100.0 * (cond & mask).sum() / max(1, mask.sum())

    print(f"{path}  partial={partial.sum()}")
    print(f"   partial: pale(lum>200) {pct(partial, lum > 200):5.1f}%  "
          f"mid(150-200) {pct(partial, (lum > 150) & (lum <= 200)):5.1f}%  "
          f"mean={rgb[partial].mean(axis=0).round(1) if partial.any() else '-'}")
    print(f"   ring:    pale(lum>200) {pct(ring, lum > 200):5.1f}%  "
          f"mean={rgb[ring].mean(axis=0).round(1) if ring.any() else '-'}")


for p in sys.argv[1:]:
    stats(p)