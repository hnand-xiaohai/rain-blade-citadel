import sys, os, glob
import numpy as np
from PIL import Image


def head_metrics(art):
    """Head size proxy that a pose cannot change.

    The band from the top of the figure down to 20% of its height holds the head
    and nothing else, whatever the body is doing. Its filled area is therefore
    the steadiest measure of "how big is this character" across a sheet. Width
    alone is noisy: the red hair ribbon flares out on some frames only.
    """
    ys, xs = np.nonzero(art)
    if not len(ys):
        return None
    t, b = ys.min(), ys.max()
    h = b - t + 1
    band = art[t:t + max(4, int(h * 0.20))]
    area = int(band.sum())
    by, bx = np.nonzero(band)
    width = (bx.max() - bx.min() + 1) if len(bx) else 0
    return area, width, h


root = sys.argv[1]
rows, cols = 2, 4
print('%-32s %s' % ('sheet', 'headArea(med/range)   bodyH(med/range)'))
for f in sorted(glob.glob(os.path.join(root, 'sheet*.jpg'))):
    im = Image.open(f).convert('RGB')
    a = np.array(im).astype(np.int16)
    mn, mx = a.min(axis=2), a.max(axis=2)
    art = ~((mn >= 246) & ((mx - mn) <= 5))
    cw, ch = im.width / cols, im.height / rows
    areas, heights = [], []
    for r in range(rows):
        for c in range(cols):
            sub = art[round(r * ch):round((r + 1) * ch), round(c * cw):round((c + 1) * cw)]
            m = head_metrics(sub)
            if m:
                areas.append(m[0])
                heights.append(m[2])
    print('%-32s %5d (%d..%d)     %4d (%d..%d)'
          % (os.path.basename(f), int(np.median(areas)), min(areas), max(areas),
             int(np.median(heights)), min(heights), max(heights)))