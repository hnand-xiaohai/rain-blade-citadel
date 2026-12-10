import sys, os, glob
import numpy as np
from PIL import Image

root = sys.argv[1]
for f in sorted(glob.glob(os.path.join(root, 'sheet*.jpg'))):
    im = Image.open(f).convert('RGB')
    cols, rows = 4, 2
    cw, ch = im.width / cols, im.height / rows
    a = np.array(im).astype(np.int16)
    mn, mx = a.min(axis=2), a.max(axis=2)
    art = ~((mn >= 246) & ((mx - mn) <= 5))
    hs, ws = [], []
    for r in range(rows):
        for c in range(cols):
            y0, y1 = round(r * ch), round((r + 1) * ch)
            x0, x1 = round(c * cw), round((c + 1) * cw)
            m = art[y0:y1, x0:x1]
            ys, xs = np.nonzero(m)
            if not len(ys):
                continue
            hs.append(ys.max() - ys.min() + 1)
            ws.append(xs.max() - xs.min() + 1)
    print('%-34s n=%d  h %d..%d  w %d..%d'
          % (os.path.basename(f), len(hs), min(hs), max(hs), min(ws), max(ws)))