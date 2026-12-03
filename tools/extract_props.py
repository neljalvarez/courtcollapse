#!/usr/bin/env python3
"""Cut named props, platform pieces, VFX and UI icons out of the source sheets
and pack them into one texture atlas (Phaser JSON-hash format).

Each entry is a rectangle on a source sheet. Inside the rectangle only the
connected components whose centre lies inside it are kept, so neighbouring
artwork that pokes into the rectangle is not copied along.

Usage: python3 tools/extract_props.py
Outputs: public/assets/sprites/atlas.webp + atlas.json, tools/qc/atlas_contact.png
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art-source')
OUT = os.path.join(ROOT, 'public', 'assets', 'sprites')
QC = os.path.join(ROOT, 'tools', 'qc')

# name: (sheet, (x0, y0, x1, y1), scale)
C, V = 'court_assets_sheet.png', 'vfx_ui_sheet.png'
PROPS = {
    # platforms
    'platform_edge':   (C, (12, 322, 393, 396), 0.6),
    'platform_hazard': (C, (11, 426, 186, 509), 0.6),
    'pad_crown':       (C, (898, 413, 1112, 538), 0.5),
    'beam_small':      (C, (618, 542, 737, 657), 0.5),
    'beam_x':          (C, (19, 538, 311, 657), 0.5),
    'debris_a':        (C, (1015, 58, 1140, 169), 0.35),
    'debris_b':        (C, (968, 128, 1029, 182), 0.45),
    'debris_c':        (C, (982, 16, 1055, 85), 0.45),
    'debris_d':        (C, (1058, 16, 1114, 58), 0.5),
    'debris_e':        (C, (850, 17, 979, 172), 0.35),
    'scoreboard':      (C, (1302, 804, 1527, 999), 0.8),
    'speakers':        (C, (1122, 807, 1282, 997), 0.5),
    'cone':            (C, (280, 889, 364, 989), 0.5),
    'barrier':         (C, (711, 895, 894, 992), 0.5),
    # balls
    'ball':            (V, (14, 26, 142, 162), 0.25),
    'ball_fire':       (V, (388, 5, 522, 170), 0.25),
    'ball_gold':       (V, (645, 26, 770, 162), 0.25),
    # vfx
    'crack_1':         (V, (13, 405, 165, 461), 0.6),
    'crack_2':         (V, (168, 398, 343, 480), 0.6),
    'crack_3':         (V, (344, 401, 542, 483), 0.6),
    'crumble':         (V, (542, 349, 797, 498), 0.6),
    'rock_big':        (V, (810, 373, 924, 470), 0.4),
    'dust_small':      (V, (1129, 353, 1318, 489), 0.5),
    'dust_big':        (V, (1318, 353, 1535, 489), 0.5),
    'burst_crown':     (V, (11, 488, 252, 693), 0.6),
    'burst_pow':       (V, (262, 502, 508, 682), 0.6),
    'burst_rocks':     (V, (515, 495, 763, 691), 0.6),
    'rim_burst':       (V, (1229, 170, 1523, 365), 0.6),
    'streak_orange':   (V, (1015, 513, 1322, 578), 0.5),
    'streak_teal':     (V, (1024, 573, 1307, 626), 0.5),
    'streak_magenta':  (V, (1017, 626, 1288, 686), 0.5),
    'swoosh':          (V, (1299, 505, 1533, 694), 0.5),
    'crowd_a':         (V, (7, 706, 244, 837), 0.7),
    'crowd_b':         (V, (246, 705, 487, 842), 0.7),
    'crowd_c':         (V, (494, 694, 725, 842), 0.7),
    'star_big':        (V, (735, 725, 830, 830), 0.4),
    'sweat':           (V, (1154, 717, 1215, 819), 0.4),
    'exclaim':         (V, (1317, 707, 1525, 838), 0.4),
    'arrow_right':     (V, (32, 870, 162, 985), 0.6),
    'arrow_left':      (V, (168, 870, 285, 985), 0.6),
    'arrow_up':        (V, (288, 861, 392, 988), 0.6),
    'arrow_down':      (V, (390, 871, 488, 992), 0.6),
    'btn_pause':       (V, (889, 859, 1026, 999), 0.5),
    'btn_restart':     (V, (1038, 859, 1188, 999), 0.5),
    'btn_sound':       (V, (1198, 859, 1347, 999), 0.5),
    'btn_players':     (V, (1354, 859, 1513, 999), 0.5),
}

def cut(arr, rect):
    x0, y0, x1, y1 = rect
    sub = arr[y0:y1, x0:x1].copy()
    m = sub[:, :, 3] > 30
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    keep = np.zeros_like(m)
    for i, sl in enumerate(ndimage.find_objects(lab)):
        ys, xs = sl
        cy, cx = (ys.start + ys.stop) / 2, (xs.start + xs.stop) / 2
        touches = ys.start == 0 or xs.start == 0 or ys.stop == sub.shape[0] or xs.stop == sub.shape[1]
        area = (lab[sl] == i + 1).sum()
        # drop pieces of neighbouring art that only clip the edge of the rect
        if touches and area < 0.08 * m.sum():
            continue
        keep |= lab == i + 1
    keep = ndimage.binary_dilation(keep, iterations=1) & (sub[:, :, 3] > 0)
    sub[~keep, 3] = 0
    ys, xs = np.where(sub[:, :, 3] > 30)
    return sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

def main():
    sheets = {}
    imgs = {}
    for name, (sheet, rect, scale) in PROPS.items():
        if sheet not in sheets:
            sheets[sheet] = np.array(Image.open(os.path.join(SRC, sheet)).convert('RGBA'))
        im = Image.fromarray(cut(sheets[sheet], rect))
        w, h = im.size
        imgs[name] = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    # shelf pack, widest-first
    order = sorted(imgs, key=lambda k: -imgs[k].size[1])
    W, pad = 1024, 2
    x = y = shelf = 0
    pos = {}
    for k in order:
        w, h = imgs[k].size
        if x + w + pad > W:
            x, y, shelf = 0, y + shelf + pad, 0
        pos[k] = (x, y)
        x += w + pad
        shelf = max(shelf, h)
    H = y + shelf
    H2 = 1
    while H2 < H: H2 *= 2
    atlas = Image.new('RGBA', (W, H2), (0, 0, 0, 0))
    frames = {}
    for k, (px, py) in pos.items():
        atlas.paste(imgs[k], (px, py))
        w, h = imgs[k].size
        frames[k] = {'frame': {'x': px, 'y': py, 'w': w, 'h': h}, 'rotated': False, 'trimmed': False,
                     'spriteSourceSize': {'x': 0, 'y': 0, 'w': w, 'h': h}, 'sourceSize': {'w': w, 'h': h}}
    os.makedirs(OUT, exist_ok=True)
    atlas.save(os.path.join(OUT, 'atlas.webp'), quality=92, alpha_quality=100, method=6)
    with open(os.path.join(OUT, 'atlas.json'), 'w') as f:
        json.dump({'frames': frames, 'meta': {'image': 'atlas.webp', 'size': {'w': W, 'h': H2}, 'scale': '1'}}, f, indent=1)
    os.makedirs(QC, exist_ok=True)
    qc = Image.new('RGBA', atlas.size, (60, 66, 84, 255)); qc.alpha_composite(atlas)
    d = ImageDraw.Draw(qc)
    for k, (px, py) in pos.items():
        w, h = imgs[k].size
        d.rectangle((px, py, px + w, py + h), outline=(255, 60, 60, 255))
        d.text((px + 2, py + 2), k, fill=(255, 255, 255, 255))
    qc.convert('RGB').save(os.path.join(QC, 'atlas_contact.png'))
    print('atlas', atlas.size, len(frames), 'frames')

if __name__ == '__main__':
    main()
