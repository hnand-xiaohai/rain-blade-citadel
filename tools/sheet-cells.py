import sys
import numpy as np
from PIL import Image

path = sys.argv[1]
cols = int(sys.argv[2]) if len(sys.argv) > 2 else 4
rows = int(sys.argv[3]) if len(sys.argv) > 3 else 2
src = Image.open(path).convert('RGB')
a = np.array(src).astype(np.int16)
mn, mx = a.min(axis=2), a.max(axis=2)
page = (mn >= 246) & ((mx - mn) <= 5)
cw, ch = src.width / cols, src.height / rows
print('sheet', src.size, 'cell %.0fx%.0f' % (cw, ch))
for r in range(rows):
    for c in range(cols):
        x0, y0 = round(c * cw), round(r * ch)
        x1, y1 = round((c + 1) * cw), round((r + 1) * ch)
        m = ~page[y0:y1, x0:x1]
        ys, xs = np.nonzero(m)
        if not len(ys):
            print('  cell %d,%d empty' % (r, c))
            continue
        t, b = ys.min(), ys.max()
        l, rr = xs.min(), xs.max()
        print('  cell %d,%d  h=%d  top=%d bot=%d  w=%d  footgap=%d'
              % (r, c, b - t + 1, t, b, rr - l + 1, ch - 1 - b))