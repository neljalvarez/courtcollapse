#!/usr/bin/env python3
"""Court Collapse character sprite extractor.

Reads the AI-generated character sheets in art-source/, finds each pose by
connected-component analysis (NOT a fixed grid - the source sheets are
irregular), removes baked drop shadows, normalises scale per sheet so a
standing pose is the same height in every animation, aligns every frame on a
shared pivot (feet bottom / head centre) and packs one uniform-cell
spritesheet per character plus a JSON manifest the game reads.

Usage:  python3 tools/extract_characters.py
Outputs: public/assets/characters/<id>/<id>_sheet.webp
         public/assets/characters/<id>/<id>_anims.json
         tools/qc/<id>_contact.png  (visual QC sheet, not shipped)
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art-source')
OUT = os.path.join(ROOT, 'public', 'assets', 'characters')
QC = os.path.join(ROOT, 'tools', 'qc')

STAND_HEIGHT = 136          # exported pixel height of a standing pose
ALPHA_T = 40
BIG_AREA = 2500

# row index -> (anim name | None to skip, keep detached parts, frame slice)
CHARS = {
    'jet': {
        'jet_locomotion_sheet.png': {
            'shadow': True, 'ref_row': 0,
            'rows': [('idle', False, None), ('run', False, None), ('dribble', True, None),
                     (None, False, None), (None, False, None), (None, False, None)],
        },
        'jet_actions_sheet.png': {
            'shadow': False, 'ref_row': 5, 'scale_adj': 0.80,
            'rows': [('jump', False, None), ('shoot', False, None), ('dunk', False, None),
                     ('block', False, None), ('stumble', False, None), ('celebrate', False, None),
                     ('defeat', False, None)],
        },
    },
    'brick': {
        'brick_locomotion_sheet.png': {
            'shadow': True, 'ref_row': 0,
            'rows': [('idle', False, None), ('run', False, None), ('dribble', True, None)],
        },
        'brick_actions_sheet.png': {
            'shadow': False, 'ref_row': 4, 'scale_adj': 0.88,
            'rows': [('jump', False, None), ('shoot', False, None), ('dunk', False, None),
                     ('block', False, (0, 6)), ('celebrate', False, None), ('defeat', False, None)],
            'extra': [(3, 'kneel', (6, 8))],
        },
    },
}

def components(rgba):
    mask = rgba[:, :, 3] > ALPHA_T
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    objs = ndimage.find_objects(lab)
    comps = []
    for i, sl in enumerate(objs):
        area = int((lab[sl] == i + 1).sum())
        if area < 25:
            continue
        ys, xs = sl
        comps.append({'id': i + 1, 'y0': ys.start, 'y1': ys.stop, 'x0': xs.start, 'x1': xs.stop,
                      'area': area, 'cy': (ys.start + ys.stop) / 2, 'cx': (xs.start + xs.stop) / 2})
    return lab, comps

def cluster_rows(big):
    big = sorted(big, key=lambda c: c['cy'])
    rows, cur = [], []
    for c in big:
        if cur and c['cy'] - np.mean([d['cy'] for d in cur]) > 55:
            rows.append(cur); cur = []
        cur.append(c)
    if cur: rows.append(cur)
    return [sorted(r, key=lambda c: c['cx']) for r in rows]

def is_shadow(px):
    r, g, b = px[..., 0].astype(int), px[..., 1].astype(int), px[..., 2].astype(int)
    mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b)
    return (mx > 45) & (mx < 125) & ((mx - mn) < 22)

def extract_frame(rgba, lab, body, extras):
    ids = [body['id']] + [e['id'] for e in extras]
    comps = [body] + extras
    y0 = min(c['y0'] for c in comps); y1 = max(c['y1'] for c in comps)
    x0 = min(c['x0'] for c in comps); x1 = max(c['x1'] for c in comps)
    sub = rgba[y0:y1, x0:x1].copy()
    keep = np.isin(lab[y0:y1, x0:x1], ids)
    # soft edge: keep anti-aliased pixels adjacent to kept ones
    grown = ndimage.binary_dilation(keep, iterations=1)
    alpha = sub[:, :, 3].astype(np.float32)
    alpha[~grown] = 0
    alpha[grown & ~keep] = np.minimum(alpha[grown & ~keep], ALPHA_T)
    sub[:, :, 3] = alpha.astype(np.uint8)
    return sub

def remove_shadow(img):
    h = img.shape[0]
    band = max(10, int(h * 0.10))
    region = img[h - band:]
    sh = is_shadow(region) & (region[:, :, 3] > 0)
    # only remove shadow pixels that lie below the lowest dark outline in that column
    dark = (region[:, :, :3].max(axis=2) < 45) & (region[:, :, 3] > 120)
    for x in range(region.shape[1]):
        col_dark = np.where(dark[:, x])[0]
        limit = col_dark.max() + 2 if len(col_dark) else 0
        sh[:limit, x] = False
    region[sh, 3] = 0
    # drop tiny islands left after removal
    m = img[:, :, 3] > ALPHA_T
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    if n > 1:
        sizes = ndimage.sum(m, lab, range(1, n + 1))
        biggest = int(np.argmax(sizes)) + 1
        for i, s in enumerate(sizes):
            if s < 60 and i + 1 != biggest:
                img[lab == i + 1, 3] = 0
    return trim(img)

def trim(img):
    m = img[:, :, 3] > ALPHA_T
    ys, xs = np.where(m)
    return img[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

def pivot_x(img):
    h = img.shape[0]
    m = img[:, :, 3] > ALPHA_T
    band = m[int(h * 0.08):max(int(h * 0.42), int(h * 0.08) + 4)]
    xs = np.where(band)[1]
    return float(xs.mean()) if len(xs) else img.shape[1] / 2

def process_char(cid, cfg):
    frames = []      # list of (anim, PIL image, pivotx)
    anims = {}
    for sheet, scfg in cfg.items():
        rgba = np.array(Image.open(os.path.join(SRC, sheet)).convert('RGBA'))
        lab, comps = components(rgba)
        big = [c for c in comps if c['area'] >= BIG_AREA]
        gmed = np.median([c['area'] for c in big])
        small = [c for c in comps if c['area'] < BIG_AREA or c['area'] < gmed * 0.2]
        big = [c for c in big if c['area'] >= gmed * 0.2]
        rows = cluster_rows(big)
        # Treat ball-sized "big" components (detached dribble balls) as small
        fixed_rows = []
        for r in rows:
            med = np.median([c['area'] for c in r])
            fr = [c for c in r if c['area'] > med * 0.25]
            small += [c for c in r if c['area'] <= med * 0.25]
            fixed_rows.append(fr)
        rows = fixed_rows
        print(f'{sheet}: rows={[len(r) for r in rows]}')
        if len(rows) != len(scfg['rows']):
            print('  !! row count mismatch', len(rows), len(scfg['rows'])); sys.exit(1)
        # assign small comps to nearest body in the row they sit in
        attach = {c['id']: [] for r in rows for c in r}
        for s in small:
            best, bd = None, 1e9
            for r in rows:
                ry0 = min(c['y0'] for c in r) - 30; ry1 = max(c['y1'] for c in r) + 30
                if not (ry0 <= s['cy'] <= ry1):
                    continue
                for c in r:
                    dx = max(c['x0'] - s['x1'], s['x0'] - c['x1'], 0)
                    dy = max(c['y0'] - s['y1'], s['y0'] - c['y1'], 0)
                    d = dx + dy
                    if d < bd: bd, best = d, c
            if best is not None and bd < 70:
                attach[best['id']].append(s)
        # reference scale
        ref = rows[scfg['ref_row']][0]
        ref_img = extract_frame(rgba, lab, ref, [])
        if scfg['shadow']:
            ref_img = remove_shadow(ref_img)
        # The action sheets draw the characters chibi-er (bigger heads) than the
        # locomotion sheets; matching full height alone makes them look swollen,
        # so the action sheets get an extra visual-match factor.
        scale = STAND_HEIGHT / ref_img.shape[0] * scfg.get('scale_adj', 1.0)
        print(f'  scale {scale:.3f} (ref h={ref_img.shape[0]})')
        def emit(name, row, sl, keep_det):
            idxs = list(range(len(row)))
            if sl: idxs = idxs[sl[0]:sl[1]]
            out = []
            for i in idxs:
                body = row[i]
                ex = attach[body['id']] if keep_det else [e for e in attach[body['id']]
                     if e['x0'] >= body['x0'] - 2 and e['x1'] <= body['x1'] + 2 and e['y0'] >= body['y0'] - 2]
                img = extract_frame(rgba, lab, body, ex)
                if scfg['shadow']:
                    img = remove_shadow(img)
                else:
                    img = trim(img)
                pim = Image.fromarray(img)
                w, h = pim.size
                pim = pim.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
                px = pivot_x(np.array(pim))
                out.append(len(frames))
                frames.append((name, pim, px))
            anims[name] = out
        for ri, (name, keep_det, sl) in enumerate(scfg['rows']):
            if name: emit(name, rows[ri], sl, keep_det)
        for (ri, name, sl) in scfg.get('extra', []):
            emit(name, rows[ri], sl, False)
    # uniform cells
    left = max(px for _, im, px in frames)
    right = max(im.size[0] - px for _, im, px in frames)
    top = max(im.size[1] for _, im, _ in frames)
    pad = 4
    cw = int(np.ceil(left + right)) + pad * 2
    ch = int(top) + pad * 2
    pvx, pvy = int(np.ceil(left)) + pad, ch - pad
    cols = 12
    rows_n = int(np.ceil(len(frames) / cols))
    sheet = Image.new('RGBA', (cols * cw, rows_n * ch), (0, 0, 0, 0))
    for i, (_, im, px) in enumerate(frames):
        cx, cy = (i % cols) * cw, (i // cols) * ch
        sheet.paste(im, (cx + int(round(pvx - px)), cy + pvy - im.size[1]), im)
    od = os.path.join(OUT, cid)
    os.makedirs(od, exist_ok=True)
    sheet.save(os.path.join(od, f'{cid}_sheet.webp'), quality=92, alpha_quality=100, method=6)
    meta = {'id': cid, 'frameWidth': cw, 'frameHeight': ch, 'pivotX': pvx, 'pivotY': pvy,
            'standHeight': STAND_HEIGHT, 'frameCount': len(frames), 'anims': anims}
    with open(os.path.join(od, f'{cid}_anims.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    # QC contact sheet: every anim on its own row with pivot line
    os.makedirs(QC, exist_ok=True)
    maxlen = max(len(v) for v in anims.values())
    qc = Image.new('RGBA', (maxlen * cw + 120, len(anims) * ch), (60, 66, 84, 255))
    d = ImageDraw.Draw(qc)
    for r, (name, idxs) in enumerate(anims.items()):
        d.text((4, r * ch + 4), name, fill=(255, 255, 255, 255))
        for j, fi in enumerate(idxs):
            cell = sheet.crop(((fi % cols) * cw, (fi // cols) * ch, (fi % cols) * cw + cw, (fi // cols) * ch + ch))
            ox, oy = 120 + j * cw, r * ch
            qc.paste(cell, (ox, oy), cell)
            d.line([(ox, oy + pvy), (ox + cw, oy + pvy)], fill=(255, 80, 80, 255))
            d.line([(ox + pvx, oy), (ox + pvx, oy + ch)], fill=(80, 255, 80, 120))
    qc.convert('RGB').save(os.path.join(QC, f'{cid}_contact.png'))
    print(f'{cid}: {len(frames)} frames, cell {cw}x{ch}, sheet {sheet.size}')

if __name__ == '__main__':
    for cid, cfg in CHARS.items():
        process_char(cid, cfg)
