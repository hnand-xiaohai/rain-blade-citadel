import sys, os, glob, re, collections
import numpy as np
from PIL import Image

root = sys.argv[1] if len(sys.argv) > 1 else '.'
files = glob.glob(os.path.join(root, '*.png'))

def bbox(path):
    a = np.array(Image.open(path).convert('RGBA'))[:, :, 3]
    ys, xs = np.where(a > 8)
    if len(ys) == 0:
        return None
    return xs.min(), xs.max(), ys.min(), ys.max()

groups = collections.defaultdict(list)
for f in files:
    n = os.path.basename(f)[:-4]
    m = re.match(r'^(Q_[A-Z]+|Q\d_[A-Z]*)', n)
    if m:
        groups[m.group(1)].append(n)

for g in sorted(groups):
    ks = sorted(groups[g])
    if len(ks) < 2:
        continue
    rows = []
    for k in ks:
        b = bbox(os.path.join(root, k + '.png'))
        if b:
            rows.append((k, b))
    if not rows:
        continue
    hs = [b[3] - b[2] + 1 for _, b in rows]
    foot = [b[3] for _, b in rows]
    cx = [(b[0] + b[1]) / 2 for _, b in rows]
    print('==', g, 'n=%d' % len(rows))
    print('   height min/max = %d/%d  spread=%.1f%%' % (min(hs), max(hs), 100 * (max(hs) - min(hs)) / max(hs)))
    print('   foot y min/max = %d/%d  spread=%d' % (min(foot), max(foot), max(foot) - min(foot)))
    print('   center x min/max = %.0f/%.0f  spread=%.0f' % (min(cx), max(cx), max(cx) - min(cx)))