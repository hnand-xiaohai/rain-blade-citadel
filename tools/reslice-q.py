"""Re-slice the 4x2 hero storyboards into 724x724 game sprites.

The storyboards are drawn as a fixed camera frame: every cell is the same size
and the ground line sits the same distance above the cell bottom (~21px), so a
crouch, a leap and a stand keep their real difference. The previous slicing
threw that away -- it measured each cell's content, scaled it to fill the same
box and re-centred it, so all 8 run frames came out 521px tall with the feet on
y=595, and the run cycle read as a character gliding along the floor.

So: cut the page white out, then scale the *whole cell* by one shared factor and
paste it at a fixed spot. No per-frame measuring means no frame-to-frame jitter,
and whatever the artist drew -- lean, trail, airborne gap -- survives.

White fringe: the sheets are ink on a white page, so an antialiased outline pixel
is literally ink mixed with white and reads near-white once un-premultiplied.
Un-mixing it would eat the pale art (the cream inner sleeve is 237/231/224), so
the alpha is kept and the colour is borrowed from the nearest solid ink instead
(a `bleed` pass). The cut edge then reads as ink thinning out.

Usage:
  py -I reslice-q.py <sheetdir> <outdir> [--scale=1.6] [--only=01_run,02_idle]
"""
import os
import sys
import glob

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CANVAS = 724
ANCHOR_X, ANCHOR_Y = 380, 595
COLS, ROWS = 4, 2
GROUND_IN_CELL = 21  # px from the cell bottom to the drawn ground line


def build_alpha(rgb, white_floor=246, max_gap=0.02):
    """Alpha mask: page white and small enclosed gaps out, art in."""
    arr = np.asarray(rgb).astype(np.int16)
    mn, mx = arr.min(axis=2), arr.max(axis=2)
    page_mask = (mn >= white_floor) & ((mx - mn) <= 5)
    near_white = Image.fromarray((page_mask * 255).astype(np.uint8), "L")

    flooded = near_white.copy()
    w, h = flooded.size
    for xy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if flooded.getpixel(xy) == 255:
            ImageDraw.floodfill(flooded, xy, 128)
    page = flooded.point(lambda v: 255 if v == 128 else 0)

    enclosed = near_white.copy()
    enclosed.paste(0, mask=page)
    gap_limit = int(w * h * max_gap)

    # Enclosed near-white islands small enough to be gaps inside the figure
    # (between fingers, under the cape). scipy-free connected components; the
    # earlier version copied the whole image per probe point and took minutes.
    from collections import deque
    lab = np.asarray(enclosed) > 0
    seen = np.zeros_like(lab)
    holes_mask = np.zeros_like(lab)
    for sy in range(0, h, 2):
        for sx in range(0, w, 2):
            if not lab[sy, sx] or seen[sy, sx]:
                continue
            q = deque([(sy, sx)])
            seen[sy, sx] = True
            pts = []
            while q:
                y, x = q.popleft()
                pts.append((y, x))
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < h and 0 <= nx < w and lab[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            if len(pts) <= gap_limit:
                for y, x in pts:
                    holes_mask[y, x] = True
    holes = Image.fromarray((holes_mask * 255).astype(np.uint8), "L")

    transparent = Image.new("L", (w, h), 0)
    transparent.paste(255, mask=page)
    transparent.paste(255, mask=holes)
    alpha = transparent.point(lambda v: 0 if v else 255)

    # The antialiasing band next to the cut is ink blended into page white,
    # landing in greys no threshold calls "page". Rebuild alpha there from
    # luminance so the edge fades out as the ink fades in.
    #
    # Two constraints keep this from eating the art:
    #  - the band is 4px wide, because JPEG noise pushes some boundary pixels
    #    just over the neutrality test, so they come back fully opaque *and*
    #    near-white (218/212/209 measured) — the last visible halo;
    #  - only neutral pixels are treated. The red ribbon is genuinely semi-
    #    transparent and bright, and luminance alone would shred it; it is
    #    saturated (chroma high) while every halo pixel is neutral.
    lum = np.asarray(rgb.convert("L")).astype(np.float32)
    arr16 = np.asarray(rgb).astype(np.int16)
    chroma = (arr16.max(axis=2) - arr16.min(axis=2)).astype(np.float32)
    a_arr = np.asarray(alpha).astype(np.float32) / 255.0
    transparent_px = a_arr < 0.5
    band = np.asarray(
        Image.fromarray((transparent_px * 255).astype(np.uint8), "L")
        .filter(ImageFilter.MaxFilter(9))
    ) > 0
    band &= ~transparent_px
    band &= chroma < 40
    soft = np.clip((white_floor - lum) / (white_floor - 40.0), 0.0, 1.0)
    a_arr = np.where(band, np.minimum(a_arr, soft), a_arr)
    return Image.fromarray((a_arr * 255).astype(np.uint8), "L")


def decontaminate(rgba, page_level=254.0, passes=10):
    """Remove the white page from every antialiased edge pixel.

    A visible edge pixel is the artist's colour blended toward the paper:
    `stored = colour*a + page*(1-a)`. The alpha is right; the colour is not.
    Bleeding a neighbour's colour in instead (what the old tool did) picks up
    whatever the nearest solid pixel happens to be — inside dark hair that is
    often a highlight, which is why the fringe survived on dark backgrounds.

    So un-mix it: `colour = (stored - page*(1-a)) / a`. Clamped, because the
    result of a near-transparent pixel is dominated by noise.

    Fully transparent pixels have no colour of their own, and the renderer
    interpolates them anyway, so those get the nearest solid colour bled in —
    otherwise the empty pixels' white would bleed back in on resize.
    """
    arr = np.asarray(rgba).astype(np.float32)
    rgb, alpha = arr[..., :3], arr[..., 3]
    a = alpha / 255.0

    # 1. Un-mix the page from visible pixels.
    unmixed = (rgb - page_level * (1.0 - a[..., None])) / np.maximum(a[..., None], 1e-3)
    visible = (alpha > 0) & (alpha < 250)
    rgb = np.where(visible[..., None], np.clip(unmixed, 0, 255), rgb)

    # 2. Bleed the nearest solid colour into the invisible ones, so the empty
    #    space carries ink rather than white when it gets resized.
    solid = alpha >= 250
    if solid.any():
        h, w = solid.shape
        known = solid.copy()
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
    return Image.fromarray(
        np.dstack([np.clip(rgb, 0, 255), alpha]).astype(np.uint8), "RGBA")


def content_center_x(cell):
    """Horizontal centre of the figure's alpha mass.

    Measured across every sheet this is the steadiest body marker available
    (sheet-to-sheet spread 25px, against 108px for the head band, which a leaping
    kick or a trailing ribbon wrecks). The bbox centre jumps whenever an arm or a
    sword reaches out, so it is not used. Computed once per sheet, never per
    frame — the lean inside a sheet is the artist's and stays.
    """
    alpha = np.asarray(cell)[..., 3]
    ys, xs = np.nonzero(alpha > 8)
    if not len(ys):
        return None
    return float(xs.mean())


def place_cell(cell, scale, ground_in_cell=GROUND_IN_CELL, cx_shift=0.0):
    """Scale the whole cell and paste it so the drawn ground line lands on the
    anchor. The cell's own frame is the registration: no per-frame measuring."""
    w = max(1, round(cell.width * scale))
    h = max(1, round(cell.height * scale))
    # Premultiplied resize: straight RGBA interpolation would average in the
    # fully-transparent pixels' colour and lighten the silhouette.
    fig = cell.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")
    fig = drop_orphans(fig)

    ground_y = round((cell.height - ground_in_cell) * scale)
    left = round(ANCHOR_X - w / 2 - cx_shift * scale)
    top = ANCHOR_Y - ground_y
    canvas = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    canvas.alpha_composite(fig, (left, top))
    return canvas


def drop_orphans(fig, min_px=40):
    """Delete tiny opaque specks floating free of the figure.

    A few leftover page pixels survive the cut around the ribbon and read as
    white dots on a dark background. They are the only opaque islands smaller
    than a hand, so anything under `min_px` that isn't connected to the body
    goes. The body is by far the largest island and is never touched.
    """
    from collections import deque
    alpha = np.asarray(fig)[..., 3]
    solid = alpha > 60
    h, w = solid.shape
    seen = np.zeros_like(solid)
    keep = np.zeros_like(solid)
    for sy in range(h):
        row = solid[sy]
        for sx in np.nonzero(row & ~seen[sy])[0]:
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
    opts = {"--scale": 1.6, "--only": "", "--ground": GROUND_IN_CELL}
    for a in sys.argv[1:]:
        if a.startswith("--"):
            k, _, v = a.partition("=")
            if k in opts:
                opts[k] = float(v) if k != "--only" else v
    if len(argv) != 2:
        raise SystemExit(__doc__)
    sheet_dir, out_dir = argv
    scale = opts["--scale"]
    ground = opts["--ground"]
    only = set(x for x in str(opts["--only"]).split(",") if x)
    os.makedirs(out_dir, exist_ok=True)

    for path in sorted(glob.glob(os.path.join(sheet_dir, "sheet*.jpg"))):
        name = os.path.basename(path)
        if only and not any(o in name for o in only):
            continue
        src = Image.open(path).convert("RGB")
        cut = src.convert("RGBA")
        cut.putalpha(build_alpha(src))
        cut = decontaminate(cut)
        cw, ch = cut.width / COLS, cut.height / ROWS
        tag = name.split("_")[0]
        cells = []
        for i in range(COLS * ROWS):
            c, r = i % COLS, i // COLS
            cells.append(cut.crop((round(c * cw), round(r * ch),
                                   round((c + 1) * cw), round((r + 1) * ch))))
        # One horizontal shift per sheet, from the median head centre: sheets
        # drawn on slightly different camera offsets then line up, while the
        # left/right lean inside a sheet is still the artist's.
        heads = [h for h in (content_center_x(c) for c in cells) if h is not None]
        cx_shift = (float(np.median(heads)) - cw / 2) if heads else 0.0
        print("%s: content cx %.1f, cell cx %.1f -> shift %+.1f px"
              % (name, np.median(heads), cw / 2, cx_shift))
        for i, cell in enumerate(cells):
            frame = place_cell(cell, scale, ground, cx_shift)
            out = os.path.join(out_dir, "_tmp_%s_%02d.png" % (tag, i + 1))
            frame.save(out)
            print("  %s #%d bbox=%s" % (name, i + 1, frame.getbbox()))


if __name__ == "__main__":
    main()