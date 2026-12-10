"""Slice a 3x2 sprite sheet into 6 normalized 724x724 sprites.

The sheets are drawn on a white page, so a plain luminance threshold would
either eat the cream sleeves or leave a white ring around every dark shape.
Instead this separates "page white" from "art white":
  - fill regions of near-white that reach the sheet border (the page);
  - of what remains, only pixel clusters small enough to be gaps *inside* a
    figure (between fingers, under the cape, inside a sleeve fold) go too;
    large enclosed whites — the pale inner sleeve — stay opaque.

Usage:
  py -I slice-sheet.py <sheet.png> <outdir> <prefix> [--cols=3] [--rows=2]
                       [--max-h=500] [--max-w=560] [--white=246]
                       [--max-gap=0.02] [--flip=0]

--flip=1 mirrors the sheet first, for enemy art drawn facing left.
--scale=... forces one scale instead of the per-sheet tightest fit; use the same
value across a set of sheets so the character stays one size.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CANVAS = 724
ANCHOR_X, ANCHOR_Y = 380, 595


def build_alpha(rgb, white_floor, max_gap):
    """Alpha mask: 0 for page white and small enclosed gaps, 255 for art.

    Page white is not just bright — it is also almost perfectly neutral (the sheet's
    page measures 254/254/254). The pale inner sleeve is a warm cream (237/231/224,
    chroma ~13) and the paper glints carry tint too, so a tight neutrality test
    keeps them while still cutting every pixel of page.
    """
    arr = np.asarray(rgb).astype(np.int16)
    mn, mx = arr.min(axis=2), arr.max(axis=2)
    page_mask = (mn >= white_floor) & ((mx - mn) <= 5)
    near_white = Image.fromarray((page_mask * 255).astype(np.uint8), "L")

    # 1. The page: near-white connected to the sheet border.
    flooded = near_white.copy()
    w, h = flooded.size
    for xy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if flooded.getpixel(xy) == 255:
            ImageDraw.floodfill(flooded, xy, 128)
    page = flooded.point(lambda v: 255 if v == 128 else 0)

    # 2. Enclosed near-white islands: drop only the small ones.
    enclosed = near_white.copy()
    enclosed.paste(0, mask=page)
    gap_limit = int(w * h * max_gap)

    holes = Image.new("L", (w, h), 0)
    labels = enclosed.copy()
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            if labels.getpixel((x, y)) != 255:
                continue
            probe = labels.copy()
            ImageDraw.floodfill(probe, (x, y), 64)
            region = probe.point(lambda v: 255 if v == 64 else 0)
            if region.getbbox() and sum(region.histogram()[255:]) <= gap_limit:
                holes.paste(255, mask=region)
            labels = probe.point(lambda v: 0 if v == 64 else v)

    transparent = Image.new("L", (w, h), 0)
    transparent.paste(255, mask=page)
    transparent.paste(255, mask=holes)

    alpha = transparent.point(lambda v: 0 if v else 255)

    # The visible halo is the antialiasing band: ink blended into page white,
    # landing in the greys (lum ~150-245) that no threshold calls "page". Inside
    # a thin band next to the cut, rebuild alpha from luminance instead, so the
    # edge fades out as the ink fades in. Interior whites are far from the cut
    # and keep their hard alpha.
    lum = np.asarray(rgb.convert("L")).astype(np.float32)
    a_arr = np.asarray(alpha).astype(np.float32) / 255.0
    transparent_px = a_arr < 0.5
    # Dilate transparency by ~2px to find the band.
    band = np.asarray(
        Image.fromarray((transparent_px * 255).astype(np.uint8), "L")
        .filter(ImageFilter.MaxFilter(5))
    ) > 0
    band &= ~transparent_px

    ink_ref = 40.0
    soft = np.clip((white_floor - lum) / (white_floor - ink_ref), 0.0, 1.0)
    a_arr = np.where(band, np.minimum(a_arr, soft), a_arr)

    alpha = Image.fromarray((a_arr * 255).astype(np.uint8), "L")
    return alpha


def bleed_ink_color(rgba, passes=6):
    """Give every non-opaque pixel the colour of the nearest solid ink.

    A pixel on an antialiased outline is, by definition, ink mixed with the white
    page. Trying to un-mix it fails whenever the art itself is pale (the cream
    inner sleeve is 237/231/224 — "pale" there means the character, not the
    paper). So instead of un-mixing, throw the blended colour away and borrow the
    colour of the solid pixel next to it, keeping only the coverage in alpha. The
    cut edge then reads as ink thinning out, never as a pale ring.
    """
    arr = np.asarray(rgba).astype(np.float32)
    rgb, alpha = arr[..., :3].copy(), arr[..., 3]
    known = alpha >= 250.0
    if not known.any():
        return rgba

    h, w = known.shape
    for _ in range(passes):
        if known.all():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros((h, w), np.float32)
        padded_rgb = np.pad(rgb, ((1, 1), (1, 1), (0, 0)), mode="edge")
        kf = np.pad(known, 1, mode="constant").astype(np.float32)
        for dy in (0, 1, 2):
            for dx in (0, 1, 2):
                if dy == 1 and dx == 1:
                    continue
                acc += padded_rgb[dy:dy + h, dx:dx + w] * kf[dy:dy + h, dx:dx + w][..., None]
                cnt += kf[dy:dy + h, dx:dx + w]
        newly = (~known) & (cnt > 0)
        if not newly.any():
            break
        rgb[newly] = acc[newly] / cnt[newly][:, None]
        known |= newly

    out = np.dstack([np.clip(rgb, 0, 255), alpha])
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def cell_metrics(sprite):
    """Content bbox plus the horizontal centroid of the feet.

    The foot centroid, not the bbox centre, is what belongs on the anchor: a
    thrust or a raised sword stretches the bbox far to one side while the body
    stays put, and centring the bbox would slide the character sideways between
    frames. Bbox bottom is the ground line — these sheets have no floor shadow.
    """
    arr = np.asarray(sprite).astype(np.uint8)
    alpha = arr[..., 3]
    ys, xs = np.nonzero(alpha > 8)
    if not len(xs):
        return None
    l, r, t, b = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    h = b - t + 1
    band = ys >= b - max(2, int(h * 0.10))
    foot_x = float(xs[band].mean())
    return {"l": l, "r": r, "t": t, "b": b, "w": r - l + 1, "h": h, "foot_x": foot_x}


def sheet_scale(cells, max_w, max_h):
    """One scale for the whole sheet, so pose changes never resize the character.

    Fitting each frame to the box on its own makes a crouch as tall as a stand,
    and the character pulses between frames. The tightest fit among the frames is
    used instead: nothing overflows, and relative heights — a slide really is
    lower than a stance — survive into the game.
    """
    scales = [min(max_w / m["w"], max_h / m["h"]) for m in cells if m]
    return min(scales) if scales else 1.0


def normalize(sprite, m, scale):
    if not m:
        return None
    crop = sprite.crop((m["l"], m["t"], m["r"] + 1, m["b"] + 1))
    w = max(1, round(m["w"] * scale))
    h = max(1, round(m["h"] * scale))

    # Resize with premultiplied alpha. Straight RGBA interpolation averages in
    # the fully-transparent pixels' colour, which lightens the silhouette.
    figure = crop.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")

    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    foot_local = (m["foot_x"] - m["l"]) * scale
    left = int(round(ANCHOR_X - foot_local))
    left = max(0, min(left, CANVAS - w))
    top = max(0, min(ANCHOR_Y - h, CANVAS - h))
    canvas.alpha_composite(figure, (left, top))
    return canvas


if __name__ == "__main__":
    positional = []
    opts = {"--cols": 3, "--rows": 2, "--max-h": 500, "--max-w": 560,
            "--white": 246, "--max-gap": 0.02, "--flip": 0, "--scale": 0}
    for arg in sys.argv[1:]:
        if arg.startswith("--"):
            k, _, v = arg.partition("=")
            if k not in opts:
                raise SystemExit(f"未知选项 {k}\n{__doc__}")
            opts[k] = float(v)
        else:
            positional.append(arg)
    if len(positional) != 3:
        raise SystemExit(__doc__)

    sheet_path, outdir, prefix = positional
    cols, rows = int(opts["--cols"]), int(opts["--rows"])
    os.makedirs(outdir, exist_ok=True)

    src = Image.open(sheet_path).convert("RGB")
    alpha = build_alpha(src, int(opts["--white"]), opts["--max-gap"])
    cut = src.convert("RGBA")
    cut.putalpha(alpha)
    cut = bleed_ink_color(cut)

    cw, ch = cut.width / cols, cut.height / rows
    cells, metrics = [], []
    for r in range(rows):
        for c in range(cols):
            cell = cut.crop((round(c * cw), round(r * ch),
                             round((c + 1) * cw), round((r + 1) * ch)))
            if int(opts["--flip"]):
                # Enemy sheets are drawn facing LEFT, to face the protagonist. The
                # renderer draws every sprite facing RIGHT and mirrors it with
                # `facing`, so the art must be mirrored or enemies turn away.
                # Mirrored per cell: flipping the whole sheet would reverse the
                # column order and scramble the frame numbering.
                cell = cell.transpose(Image.FLIP_LEFT_RIGHT)
            cells.append(cell)
            metrics.append(cell_metrics(cell))

    scale = float(opts["--scale"]) if opts.get("--scale") else \
        sheet_scale(metrics, int(opts["--max-w"]), int(opts["--max-h"]))
    print(f"统一缩放 {scale:.4f}")

    for i, (cell, m) in enumerate(zip(cells, metrics), start=1):
        frame = normalize(cell, m, scale)
        if frame is None:
            print(f"  cell {i}: 空白，跳过")
            continue
        name = f"{prefix}_{i:02d}.png"
        frame.save(os.path.join(outdir, name))
        print(f"  {name}: bbox {frame.getbbox()}  (原画 {m['w']}x{m['h']})")
    print(f"完成 {len(cells)} 格 -> {outdir}")