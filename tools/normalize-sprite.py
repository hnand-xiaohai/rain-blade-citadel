"""Normalize a generated sprite onto the game's 724x724 canvas with the shared foot anchor.

Every sprite in the game is a 724x724 canvas whose content sits with its lowest
point on y=595 and the body centered near x=380 (measured from E01_ATK, E05_ELITE
and S_LAUNCH). Generation output varies wildly in canvas size and framing, so:
measure the opaque body, scale it to fit a target box, and drop it on the anchor.

Usage:
  py -I normalize-sprite.py <src.png> <dst.png> [--max-w=600] [--max-h=500]
                            [--alpha=8] [--bleed=0.0]

--alpha: only pixels more opaque than this count as the body. Frames with smoke
         or glow (the ghost) need 32-64, or the halo inflates the box and shrinks
         the character to a blob.
--bleed: grow the box outward by this fraction so the smoke stays in frame.
"""
import sys
from PIL import Image

CANVAS = 724
ANCHOR_X, ANCHOR_Y = 380, 595


def normalize(src, dst, max_w, max_h, alpha_floor, bleed):
    img = Image.open(src).convert("RGBA")

    alpha = img.split()[3]
    mask = alpha.point(lambda v: 255 if v > alpha_floor else 0)
    box = mask.getbbox()
    if not box:
        raise SystemExit(f"{src}: 图像全透明，没有可用的角色内容")

    if bleed:
        pad_x = round((box[2] - box[0]) * bleed)
        pad_y = round((box[3] - box[1]) * bleed)
        box = (
            max(0, box[0] - pad_x), max(0, box[1] - pad_y),
            min(img.width, box[2] + pad_x), min(img.height, box[3] + pad_y),
        )

    crop = img.crop(box)
    scale = min(max_w / crop.width, max_h / crop.height)
    new_w, new_h = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
    figure = crop.resize((new_w, new_h), Image.LANCZOS)

    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    left = max(0, min(ANCHOR_X - new_w // 2, CANVAS - new_w))
    top = max(0, min(ANCHOR_Y - new_h, CANVAS - new_h))
    canvas.alpha_composite(figure, (left, top))
    canvas.save(dst)

    out = canvas.getbbox()
    print(f"{dst}: {new_w}x{new_h} @ ({left},{top}) -> bbox {out}, bottom y={out[3]}")
    return canvas


if __name__ == "__main__":
    positional = []
    opts = {"--max-w": 600.0, "--max-h": 500.0, "--alpha": 8.0, "--bleed": 0.0}
    for arg in sys.argv[1:]:
        if arg.startswith("--"):
            k, _, v = arg.partition("=")
            if k not in opts:
                raise SystemExit(f"未知选项 {k}\n{__doc__}")
            opts[k] = float(v)
        else:
            positional.append(arg)
    if len(positional) != 2:
        raise SystemExit(__doc__)
    normalize(positional[0], positional[1],
              int(opts["--max-w"]), int(opts["--max-h"]),
              int(opts["--alpha"]), opts["--bleed"])