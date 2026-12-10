"""Compose sliced sprites on a grey card for visual fringe checks.

Usage: py -I preview-grid.py <spritedir> <prefix> <count> <out.png>
"""
import os
import sys

from PIL import Image

spritedir, prefix, count, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
cols = 3
rows = (count + cols - 1) // cols
CW, CH = 224, 230
bg = Image.new("RGBA", (cols * CW + 20, rows * CH + 20), (62, 72, 84, 255))
for i in range(count):
    p = os.path.join(spritedir, f"{prefix}_{i + 1:02d}.png")
    if not os.path.exists(p):
        continue
    im = Image.open(p)
    cell = im.crop((110, 60, 680, 620)).resize((CW - 20, CH - 20), Image.LANCZOS)
    bg.alpha_composite(cell, (20 + (i % cols) * CW, 10 + (i // cols) * CH))
bg.convert("RGB").save(out)
print("ok", out)