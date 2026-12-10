"""Re-slice the 3x2 enemy and boss storyboards into 724x724 game sprites.

Same idea as reslice-q.py (shared scale per sheet, fixed cell frame, un-mixed
page white) but tuned for these sheets:

 - 3 columns x 2 rows, and the boss sheet is taller — cells are not square.
 - The art is ink-wash with deliberate splatter spray. The splatter is *semi-
   transparent by design*, so the white-contamination cut must not treat it as
   a halo: it is neutral grey ink (chroma low) and these sheets are pure line
   art, so the cut only fires right at the page boundary instead of working
   from a dilated transparency ring.

Usage: py -I reslice-enemy.py <sheetdir> <outdir> [--scale=1.6]
"""
import os
import sys
import glob

import numpy as np
from PIL import Image, ImageDraw

CANVAS = 724
ANCHOR_X, ANCHOR_Y = 380, 595
COLS, ROWS = 3, 2


def build_alpha(rgb, white_floor=200, chroma_max=10):
    """Alpha: the page goes, everything the brush touched stays.

    These sheets are black ink and a red sash on pure white (255/255/255), so
    anything bright *and* neutral is page — including the compression mush left
    around ink strokes, which is what read as a white fringe. A flood fill from
    the border misses those: the cell grid plus the splatter closes them into
    islands, and ~20000 bright opaque pixels survived inside the spray. A direct
    bright-and-neutral test has no such blind spot.
    """
    arr = np.asarray(rgb).astype(np.int16)
    mn, mx = arr.min(axis=2), arr.max(axis=2)
    page_mask = (mn >= white_floor) & ((mx - mn) <= chroma_max)
    return Image.fromarray(np.where(page_mask, 0, 255).astype(np.uint8), "L")


def decontaminate(rgba, page_level=254.0):
    """Un-mix the white page out of the *solid* edges only.

    These sheets are ink wash with deliberate splatter: spray, smoke and dust
    are the artist's, drawn semi-transparent grey. Un-mixing the page out of a
    50%-alpha spray pixel turns it into a bright dot, so the spray came out
    speckled white. Only pixels that are opaque enough to be a real outline
    get the un-mix; everything softer keeps the colour the artist painted.
    """
    arr = np.asarray(rgba).astype(np.float32)
    rgb, alpha = arr[..., :3], arr[..., 3]
    a = alpha / 255.0
    unmixed = (rgb - page_level * (1.0 - a[..., None])) / np.maximum(a[..., None], 1e-3)
    solid = (alpha >= 200) & (alpha < 250)
    rgb = np.where(solid[..., None], np.clip(unmixed, 0, 255), rgb)
    # A soft pixel that is still page-white is spray contaminated by the page,
    # not paint: fade it out instead of painting a bright dot.
    lum = rgb.mean(axis=2)
    wash = (alpha > 0) & (alpha < 200) & (lum > 232)
    alpha = np.where(wash, 0.0, alpha)
    return Image.fromarray(
        np.dstack([np.clip(rgb, 0, 255), alpha]).astype(np.uint8), "RGBA")


def content_center_x(cell):
    alpha = np.asarray(cell)[..., 3]
    ys, xs = np.nonzero(alpha > 8)
    if not len(ys):
        return None
    return float(xs.mean())


def place_cell(cell, scale, cell_h, cx_shift=0.0):
    w = max(1, round(cell.width * scale))
    h = max(1, round(cell_h * scale))
    fig = cell.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")
    fig = drop_orphans(fig)
    # Ground line: the figure's own lowest ink, since these sheets draw no
    # consistent floor band. Measured per cell here because the splatter would
    # otherwise pull the box down.
    alpha = np.asarray(fig)[..., 3]
    ys = np.nonzero((alpha > 40).any(axis=1))[0]
    bottom = int(ys.max()) if len(ys) else h - 1
    left = round(ANCHOR_X - w / 2 - cx_shift * scale)
    top = ANCHOR_Y - bottom
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    canvas.alpha_composite(fig, (left, top))
    return canvas


def drop_orphans(fig, min_px=90):
    """Delete stray specks that belong to the neighbouring cell.

    The cell grid is not perfectly aligned with the art, so a sliver of the next
    frame's straw hat lands at the top of some cells. It is always small and
    always detached from the figure, so anything under `min_px` that is not
    connected to the main body goes.
    """
    from collections import deque
    alpha = np.asarray(fig)[..., 3]
    solid = alpha > 60
    h, w = solid.shape
    seen = np.zeros_like(solid)
    keep = np.zeros_like(solid)
    for sy in range(h):
        for sx in np.nonzero(solid[sy] & ~seen[sy])[0]:
            if seen[sy, sx]:
                continue
            q = deque([(sy, sx)])
            seen[sy, sx] = True
            pts = []
            while q:
                y, x = q.popleft()
                pts.append((y, x))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            if len(pts) >= min_px:
                for y, x in pts:
                    keep[y, x] = True
    if keep.all():
        return fig
    arr = np.asarray(fig).copy()
    arr[..., 3] = np.where(keep, arr[..., 3], 0)
    return Image.fromarray(arr, "RGBA")


def main():
    argv = [a for a in sys.argv[1:] if not a.startswith("--")]
    scale = 1.6
    flip = True
    for a in sys.argv[1:]:
        if a.startswith("--scale="):
            scale = float(a.split("=", 1)[1])
        elif a == "--no-flip":
            flip = False
    if len(argv) != 2:
        raise SystemExit(__doc__)
    sheet_dir, out_dir = argv
    os.makedirs(out_dir, exist_ok=True)

    paths = sorted(glob.glob(os.path.join(sheet_dir, "*.webp")))
    for path in paths:
        name = os.path.basename(path)
        src = Image.open(path).convert("RGB")
        cut = src.convert("RGBA")
        cut.putalpha(build_alpha(src))
        cut = decontaminate(cut)
        cw, ch = cut.width / COLS, cut.height / ROWS
        cells = [cut.crop((round(c * cw), round(r * ch),
                           round((c + 1) * cw), round((r + 1) * ch)))
                 for r in range(ROWS) for c in range(COLS)]
        if flip:
            # These sheets are drawn facing the player (to the left); the
            # renderer draws every sprite facing right and mirrors it with
            # `facing`. Flip per cell, not the sheet, or the column order
            # reverses and the frame numbering scrambles.
            cells = [c.transpose(Image.FLIP_LEFT_RIGHT) for c in cells]
        heads = [h for h in (content_center_x(c) for c in cells) if h is not None]
        cx_shift = (float(np.median(heads)) - cw / 2) if heads else 0.0
        print("%s: shift %+.1f" % (name, cx_shift))
        for i, cell in enumerate(cells, start=1):
            frame = place_cell(cell, scale, ch, cx_shift)
            tag = name.split("_")[0].upper()
            frame.save(os.path.join(out_dir, "_tmp_%s_%02d.png" % (tag, i)))


if __name__ == "__main__":
    main()