"""Zoom a region of a sprite on a grey card.

Usage: py -I zoom.py <sprite.png> <l> <t> <r> <b> <factor> <out.png>
"""
import sys

from PIL import Image

sp, l, t, r, b, f, out = sys.argv[1], *[int(v) for v in sys.argv[2:7]], sys.argv[7]
im = Image.open(sp).convert("RGBA")
cell = im.crop((l, t, r, b))
card = Image.new("RGBA", cell.size, (62, 72, 84, 255))
card.alpha_composite(cell)
card = card.resize((cell.width * f, cell.height * f), Image.NEAREST)
card.convert("RGB").save(out)
print("ok", card.size)