import sys, os, glob, re, collections
import numpy as np
from PIL import Image


def load(path, size=(180, 180)):
    im = Image.open(path).convert('RGBA')
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > 8)
    if not len(ys):
        return None
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)).resize(size, Image.LANCZOS)
    arr = np.array(im).astype(np.float32)
    rgb = arr[:, :, :3] * (arr[:, :, 3:4] / 255.0)  # premultiply so alpha counts
    return rgb


def dist(a, b):
    return float(np.abs(a - b).mean())


root = sys.argv[1]
groups = collections.defaultdict(list)
for f in glob.glob(os.path.join(root, '*.png')):
    n = os.path.basename(f)[:-4]
    m = re.match(r'^(Q_[A-Z]+)', n)
    if m:
        groups[m.group(1)].append(n)

for g in sorted(groups):
    ks = sorted(groups[g])
    imgs = [load(os.path.join(root, k + '.png')) for k in ks]
    imgs = [(k, im) for k, im in zip(ks, imgs) if im is not None]
    if len(imgs) < 2:
        continue
    print('==', g)
    dups = []
    for i in range(len(imgs)):
        for j in range(i + 1, len(imgs)):
            d = dist(imgs[i][1], imgs[j][1])
            if d < 4.0:
                dups.append((imgs[i][0], imgs[j][0], d))
    if dups:
        for a, b, d in dups:
            print('   DUP %s == %s  (diff %.2f)' % (a, b, d))
    else:
        ds = [dist(imgs[i][1], imgs[i + 1][1]) for i in range(len(imgs) - 1)]
        print('   no dups; consecutive diff mean %.2f min %.2f' % (np.mean(ds), np.min(ds)))