import sys, os, glob
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib.machinery import SourceFileLoader
sl = SourceFileLoader('rs', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'reslice-q.py'))
# just re-implement the small bits rather than importing main()

CANVAS, COLS, ROWS = 724, 4, 2


def alpha_of(img):
    arr = np.asarray(img).astype(np.int16)
    mn, mx = arr.min(axis=2), arr.max(axis=2)
    return ~((mn >= 246) & ((mx - mn) <= 5))


def head_cx(art):
    ys, xs = np.nonzero(art)
    if not len(ys):
        return None
    t, b = ys.min(), ys.max()
    h = b - t + 1
    band = art[t:t + max(4, int(h * 0.20))]
    by, bx = np.nonzero(band)
    if not len(bx):
        return None
    return float((bx.min() + bx.max()) / 2)


for f in sorted(glob.glob(sys.argv[1] + '/sheet*.jpg')):
    im = Image.open(f).convert('RGB')
    a = np.asarray(im)
    cw, ch = im.width / COLS, im.height / ROWS
    vals = []
    for i in range(COLS * ROWS):
        c, r = i % COLS, i // COLS
        sub = alpha_of(a[round(r * ch):round((r + 1) * ch), round(c * cw):round((c + 1) * cw)])
        hx = head_cx(sub)
        vals.append(hx)
    print('%-32s headCx %s' % (os.path.basename(f),
          ' '.join('%.0f' % v if v else '--' for v in vals)))