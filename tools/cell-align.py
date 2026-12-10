import sys, os, glob
import numpy as np
from PIL import Image

COLS, ROWS = 4, 2
for f in sorted(glob.glob(sys.argv[1] + '/sheet*.jpg')):
    im = Image.open(f).convert('RGB')
    a = np.asarray(im).astype(np.int16)
    mn, mx = a.min(axis=2), a.max(axis=2)
    art = ~((mn >= 246) & ((mx - mn) <= 5))
    cw, ch = im.width / COLS, im.height / ROWS
    print('==', os.path.basename(f), 'cell %.0fx%.0f' % (cw, ch))
    out = []
    for i in range(COLS * ROWS):
        c, r = i % COLS, i // COLS
        y0, y1 = round(r * ch), round((r + 1) * ch)
        x0, x1 = round(c * cw), round((c + 1) * cw)
        sub = art[y0:y1, x0:x1]
        ys, xs = np.nonzero(sub)
        if not len(ys):
            out.append('--')
            continue
        bcx = (xs.min() + xs.max()) / 2
        # feet band centroid
        b = ys.max()
        band = ys >= b - max(2, int((b - ys.min() + 1) * 0.10))
        fcx = xs[band].mean()
        out.append('bbox%.0f foot%.0f gap%.0f' % (bcx, fcx, ch - 1 - b))
    for i, s in enumerate(out):
        print('   #%d %s' % (i + 1, s))