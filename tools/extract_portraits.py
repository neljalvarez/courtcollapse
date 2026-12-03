#!/usr/bin/env python3
"""Cut the two large character busts (with their graffiti splashes) out of the
model sheet for the character-select and results screens."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = np.array(Image.open(os.path.join(ROOT, 'art-source', 'character_model_sheet.png')).convert('RGBA'))
OUT = os.path.join(ROOT, 'public', 'assets', 'characters')
for cid, (x0, y0, x1, y1) in {'jet': (0, 0, 372, 532), 'brick': (0, 545, 405, 1086)}.items():
    sub = src[y0:y1, x0:x1].copy()
    m = sub[:, :, 3] > 30
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    objs = ndimage.find_objects(lab)
    W = sub.shape[1]
    # drop tiny specks and anything cut off by the right edge (neighbouring poses)
    keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 400 and objs[i][1].stop < W - 2])
    sub[~ndimage.binary_dilation(keep, iterations=1), 3] = 0
    ys, xs = np.where(sub[:, :, 3] > 30)
    im = Image.fromarray(sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    im = im.resize((round(im.size[0] * 0.8), round(im.size[1] * 0.8)), Image.LANCZOS)
    im.save(os.path.join(OUT, cid, f'{cid}_portrait.webp'), quality=90, alpha_quality=100, method=6)
    print(cid, im.size)
