#!/usr/bin/env python3
"""Cut the four expression heads per character out of the model sheet.

The heads are the only part of the supplied art kept for V2: they are large
(~190 px), clean and consistently drawn, so they stay sharp at gameplay size.
Bodies are drawn in code (src/art) and animated as a rig.

Each head is cut below the chin with a rounded mask (the collar/shoulders in
the source belong to the old body), the cut edge gets a matching dark outline,
loose effect marks (sparkles, !!) are removed, and the image is saved at the
source resolution - it is only ever scaled down in game.

Outputs public/assets/characters/<id>/<id>_head_<n>.png and heads.json with
the neck anchor of each head (pixel coords inside the image).
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art-source', 'character_model_sheet.png')
OUT = os.path.join(ROOT, 'public', 'assets', 'characters')

# box on the sheet, chin point (relative to box), half-width of the jaw mask
HEADS = {
    'jet': [((434, 315, 622, 516), (112, 160), 66), ((658, 315, 849, 516), (138, 158), 62),
            ((894, 315, 1103, 516), (128, 170), 62), ((1133, 315, 1314, 516), (134, 163), 64)],
    'brick': [((413, 857, 630, 1073), (128, 196), 70), ((651, 857, 869, 1073), (124, 196), 72),
              ((873, 857, 1087, 1073), (118, 208), 70), ((1111, 857, 1350, 1073), (126, 202), 74)],
}
OUTLINE = np.array([30, 24, 30], np.uint8)

def main():
    sheet = np.array(Image.open(SRC).convert('RGBA'))
    meta = {}
    for cid, heads in HEADS.items():
        meta[cid] = []
        for n, (box, (chx, chy), jaw) in enumerate(heads):
            x0, y0, x1, y1 = box
            img = sheet[y0:y1, x0:x1].copy()
            h, w = img.shape[:2]
            if cid == 'jet' and n == 2:
                # the comic '!!' marks beside the shocked face: yellow fill + their dark outline
                r, g, b = img[..., 0].astype(int), img[..., 1].astype(int), img[..., 2].astype(int)
                yel = (r > 200) & (g > 170) & (b < 120)
                yel[:, :140] = False
                near = ndimage.binary_dilation(yel, iterations=7)
                notskin = ~((r > 150) & (g > 80) & (g < 170) & (b < 120))   # keep the orange headband
                img[yel | (near & notskin & (np.arange(img.shape[1])[None, :] > 150)), 3] = 0
            if cid == 'brick':
                # lime jersey trim peeking in under the jaw
                r, g, b = img[..., 0].astype(int), img[..., 1].astype(int), img[..., 2].astype(int)
                lime = (g > 195) & (b < 120) & (r < 245) & (g >= r - 10)
                lime[:120] = False
                img[ndimage.binary_dilation(lime, iterations=4), 3] = 0
            alpha = img[:, :, 3] > 40
            # keep the largest connected blob (drops sparkles / !! marks)
            lab, k = ndimage.label(alpha, structure=np.ones((3, 3)))
            sizes = ndimage.sum(alpha, lab, range(1, k + 1))
            main_id = int(np.argmax(sizes)) + 1
            blob = ndimage.binary_dilation(lab == main_id, iterations=2)
            # jaw mask: everything above mid-face, an ellipse below it ending at the chin
            yy, xx = np.mgrid[0:h, 0:w]
            ys = np.where(alpha.any(axis=1))[0]
            top = ys.min()
            mid = top + (chy - top) * 0.45
            ry = chy - mid + 3
            ell = ((xx - chx) / jaw) ** 2 + ((yy - mid) / ry) ** 2 <= 1.0
            keep = blob & ((yy < mid) | ell)
            img[~keep, 3] = 0
            # outline the new cut edge
            cut = alpha & ~keep
            edge = keep & ndimage.binary_dilation(cut, iterations=3) & alpha
            img[edge, :3] = OUTLINE
            img[edge, 3] = 255
            # drop specks left by the edits
            a2 = img[:, :, 3] > 30
            lab2, k2 = ndimage.label(a2, structure=np.ones((3, 3)))
            if k2 > 1:
                sz = ndimage.sum(a2, lab2, range(1, k2 + 1))
                big = int(np.argmax(sz)) + 1
                img[(lab2 != big) & a2, 3] = 0
            ys, xs = np.where(img[:, :, 3] > 30)
            bx0, by0, bx1, by1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
            img = img[by0:by1, bx0:bx1]
            if cid == 'jet' and n == 2:
                img[:40, -42:, 3] = 0   # last faint stroke of the '!!' marks
            od = os.path.join(OUT, cid)
            os.makedirs(od, exist_ok=True)
            Image.fromarray(img).save(os.path.join(od, f'{cid}_head_{n}.png'), optimize=True)
            meta[cid].append({'w': int(bx1 - bx0), 'h': int(by1 - by0), 'neckX': int(chx - bx0), 'neckY': int(chy - by0)})
            print(cid, n, img.shape[1], 'x', img.shape[0])
    with open(os.path.join(OUT, 'heads.json'), 'w') as f:
        json.dump(meta, f, indent=1)

if __name__ == '__main__':
    main()
