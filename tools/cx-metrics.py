import sys, os, glob
import numpy as np
from PIL import Image

COLS, ROWS = 4, 2


def metrics(art):
    ys, xs = np.nonzero(art)
    if not len(ys):
        return None
    t, b = ys.min(), ys.max()
    h = b - t + 1

    def centroid(lo, hi):
        band = np.zeros_like(art)
        band[t + int(h * lo): t + int(h * hi)] = art[t + int(h * lo): t + int(h * hi)]
        by, bx = np.nonzero(band)
        return float(bx.mean()) if len(bx) else None

    return {'all': centroid(0, 1), 'torso': centroid(0.40, 0.75),
            'legs': centroid(0.70, 1.0), 'head': centroid(0, 0.20)}


for f in sorted(glob.glob(sys.argv[1] + '/sheet*.jpg')):
    im = Image.open(f).convert('RGB')
    a = np.asarray(im).astype(np.int16)
    mn, mx = a.min(axis=2), a.max(axis=2)
    art = ~((mn >= 246) & ((mx - mn) <= 5))
    cw, ch = im.width / COLS, im.height / ROWS
    vals = {'all': [], 'torso': [], 'legs': [], 'head': []}
    for i in range(COLS * ROWS):
        c, r = i % COLS, i // COLS
        sub = art[round(r * ch):round((r + 1) * ch), round(c * cw):round((c + 1) * cw)]
        m = metrics(sub)
        if m:
            for k in vals:
                vals[k].append(m[k])
    print('%-30s ' % os.path.basename(f) +
          '  '.join('%s=%.0f(sp%.0f)' % (k, np.median(v), max(v) - min(v))
                    for k, v in vals.items()))