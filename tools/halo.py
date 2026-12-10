"""Composite a sprite over a saturated card to expose any pale halo.

Usage: py -I halo.py <sprite.png> <l> <t> <r> <b> <factor> <out.png>
"""
import sys

from PIL import Image

sp, l, t, r, b, f, out = sys.argv[1], *[int(v) for v in sys.argv[2:7]], sys.argv[7]
im = Image.open(sp).convert("RGBA")
cell = im.crop((l, t, r, b))
card = Image.new("RGBA", cell.size, (0, 128, 255, 255))
card.alpha_composite(cell)
card.convert("RGB").resize((cell.width * f, cell.height * f), Image.NEAREST).save(out)
print("ok", out)