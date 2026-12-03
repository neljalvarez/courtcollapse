#!/usr/bin/env python3
"""Prepare the Rooftop Rumble court art for gameplay.

The supplied background is one flat illustration that already contains a
court floor and two hoops. In Court Collapse the floor is made of separate
destructible platforms, so a painted floor left in the backdrop would make
gaps look walkable. This script:

  1. keeps the backdrop (sky, skyline, wall, fence, hoops) above the baked
     court and the hoop base blocks at both ends, and makes the baked court
     floor transparent - the game draws a real void there;
  2. cuts the FRONT half of each baked rim and its net out as an overlay, so
     the ball can be drawn between the backboard and the net and visibly drop
     through the hoop;
  3. writes a night-rain colour-graded variant;
  4. writes court.json with the screen-space rim positions the gameplay uses.

All screen coordinates assume the 1280x720 game view.
"""
import json, os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art-source', 'background_rooftop.png')
OUT = os.path.join(ROOT, 'public', 'assets', 'courts')

VIEW_W = 1280
CUT_Y = 488            # source y where the baked court floor starts
SIDE_CUT_Y = 600       # hoop base blocks are kept down to here at the ends
SIDE_L, SIDE_R = 235, 1437
RIM_Y = 317
RIMS = {'left': (142, 212), 'right': (1459, 1529)}
NET_BOTTOM = 376

def net_mask(region):
    rgb = region[:, :, :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = rgb.max(-1); mn = rgb.min(-1)
    white = (mx > 165) & ((mx - mn) < 60)
    red = (r > 140) & (g < 110) & (b < 110)
    outline = mx < 42
    m = white | red | outline
    from scipy import ndimage
    m = ndimage.binary_opening(m, iterations=1) | white
    return m

def main():
    src = Image.open(SRC).convert('RGBA')
    W, H = src.size
    S = VIEW_W / W
    a = np.array(src)
    alpha = np.full((H, W), 255, np.uint8)
    alpha[CUT_Y:, :] = 0
    alpha[CUT_Y:SIDE_CUT_Y, :SIDE_L] = 255
    alpha[CUT_Y:SIDE_CUT_Y, SIDE_R:] = 255
    # soft 3px fade on the cut line so it does not look razor-sliced
    for i in range(4):
        y = CUT_Y - 1 - i
        alpha[y, SIDE_L:SIDE_R] = np.minimum(alpha[y, SIDE_L:SIDE_R], 255 - (4 - i) * 40)
    a[:, :, 3] = alpha
    os.makedirs(os.path.join(OUT, 'rooftop'), exist_ok=True)

    def save_variant(arr, name):
        im = Image.fromarray(arr)
        im = im.resize((VIEW_W, round(H * S)), Image.LANCZOS)
        im = im.crop((0, 0, VIEW_W, round(SIDE_CUT_Y * S) + 1))
        im.save(os.path.join(OUT, 'rooftop', f'{name}.webp'), quality=88, method=6)
        return im

    save_variant(a, 'bg_sunset')
    # full, untouched backdrop for the menus
    full = src.resize((VIEW_W, round(H * S)), Image.LANCZOS)
    full.convert('RGB').save(os.path.join(OUT, 'rooftop', 'menu_sunset.webp'), quality=82, method=6)

    # night rain grade
    f = a[:, :, :3].astype(np.float32) / 255
    lum = f.mean(-1, keepdims=True)
    night = f * np.array([0.38, 0.42, 0.72]) + lum * np.array([0.02, 0.05, 0.12])
    warm = (f[..., 0] > 0.85) & (f[..., 1] > 0.6) & (f[..., 2] < 0.6)   # window/flood lights stay lit
    night[warm] = f[warm] * np.array([1.0, 0.85, 0.6])
    n = (np.clip(night, 0, 1) * 255).astype(np.uint8)
    na = a.copy(); na[:, :, :3] = n
    save_variant(na, 'bg_night')
    fulln = (np.clip(night, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(fulln).resize((VIEW_W, round(H * S)), Image.LANCZOS).save(
        os.path.join(OUT, 'rooftop', 'menu_night.webp'), quality=82, method=6)

    # rim/net front overlays
    court = {'viewW': VIEW_W, 'scale': S, 'rimY': round(RIM_Y * S, 1), 'rims': {}, 'overlays': {}}
    for side, (x0, x1) in RIMS.items():
        for variant, arr in (('sunset', a), ('night', na)):
            rx0, rx1, ry0, ry1 = x0 - 8, x1 + 8, RIM_Y - 1, NET_BOTTOM
            reg = arr[ry0:ry1, rx0:rx1].copy()
            m = net_mask(np.array(Image.open(SRC).convert('RGBA'))[ry0:ry1, rx0:rx1])
            reg[:, :, 3] = np.where(m, 255, 0).astype(np.uint8)
            im = Image.fromarray(reg)
            im = im.resize((max(1, round(im.size[0] * S)), max(1, round(im.size[1] * S))), Image.LANCZOS)
            im.save(os.path.join(OUT, 'rooftop', f'net_{side}_{variant}.png'))
        court['rims'][side] = {'x0': round(x0 * S, 1), 'x1': round(x1 * S, 1)}
        court['overlays'][side] = {'x': round((x0 - 8) * S, 1), 'y': round((RIM_Y - 1) * S, 1)}
    with open(os.path.join(OUT, 'rooftop', 'court.json'), 'w') as fh:
        json.dump(court, fh, indent=1)
    print(json.dumps(court))

if __name__ == '__main__':
    main()
