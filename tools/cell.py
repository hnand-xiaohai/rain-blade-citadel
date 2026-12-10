"""Dump one sheet cell to PNG for inspection.

Usage: py -I cell.py <sheet.png> <cols> <rows> <index1based> <out.png>
"""
import sys

from PIL import Image

src = Image.open(sys.argv[1]).convert("RGB")
cols, rows, idx = int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
cw, ch = src.width / cols, src.height / rows
c = (idx - 1) % cols
r = (idx - 1) // cols
cell = src.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))
cell.save(sys.argv[5])
print("ok", cell.size)