"""Visualise where the pale cut-edge pixels are.

Usage: py -I pale-map.py <sprite.png> <out.png>
Reds = opaque-ish pale neutral pixels, yellows = partial pale pixels, grey = the
rest of the silhouette.
"""
import sys

import numpy as np
from PIL import Image

a = np.asarray(Image.open(sys.argv[1]).convert("RGBA")).astype(np.int16)
rgb, alpha = a[..., :3], a[..., 3]
mn, mx = rgb.min(axis=2), rgb.max(axis=2)
lum = rgb @ np.array([299, 587, 114]) / 1000.0

pale_partial = (alpha > 0) & (alpha < 250) & (lum > 190)
pale_solid = (alpha >= 250) & (lum > 235) & ((mx - mn) <= 12)
body = (alpha > 0) & ~pale_partial & ~pale_solid

out = np.zeros((*alpha.shape, 3), np.uint8)
out[body] = (70, 70, 76)
out[pale_solid] = (255, 40, 40)
out[pale_partial] = (255, 220, 40)

Image.fromarray(out).save(sys.argv[2])
print(f"pale_partial {pale_partial.sum()}  pale_solid {pale_solid.sum()}  body {body.sum()}")