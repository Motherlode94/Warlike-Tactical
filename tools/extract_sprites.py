#!/usr/bin/env python3
"""Découpe assets/atlas_original.png en sprites transparents + variantes de l'équipe rouge.

Usage :  python3 tools/extract_sprites.py            (depuis la racine du dépôt)
Dépendances : pip install opencv-python numpy

La planche a un fond sombre uni (~#222221). Chaque sprite est isolé par composantes
connexes ; l'ordre de lecture (ligne par ligne, de gauche à droite) donne son nom.
"""
import os, sys
import cv2, numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATLAS = os.path.join(ROOT, 'assets', 'atlas_original.png')
OUT = os.path.join(ROOT, 'assets', 'rts')
NAMES = ("scout antiarmor rifleman machinegunner engineer medic tank artillery command_truck anti_air apc supply_truck buggy ifv "
         "transport_helicopter fighter helicopter drone fixed_drone shell missile w_lmg rocket grenade mine medkit ammo repair w_rifle w_smg w_launcher "
         "bunker missile_turret radar turret cover explosion smoke blast spark crater target selection muzzle smoke_small").split()
FX = {'explosion', 'smoke', 'blast', 'spark', 'target', 'selection', 'muzzle', 'smoke_small'}      # effets : alpha progressif
TEAM = set(NAMES[:19]) | {'bunker', 'missile_turret', 'radar', 'turret', 'cover'}                    # sprites recolorés pour l'ennemi
BG = 34.0

a = cv2.imread(ATLAS); H, W = a.shape[:2]
near = (np.abs(a.astype(int) - np.array([34, 34, 33])).max(2) <= 4).astype(np.uint8)
n, lab, stats, _ = cv2.connectedComponentsWithStats(near, connectivity=4)
bg = np.zeros((H, W), np.uint8)
for i in range(1, n):
    if stats[i][4] >= 80: bg[lab == i] = 1          # fond = grandes zones de la couleur de fond (y compris les trous)
fg = cv2.morphologyEx((1 - bg).astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(cv2.dilate(fg, np.ones((13, 13), np.uint8)), connectivity=8)
comps = []
for i in range(1, n):
    ys, xs = np.where((lab == i) & (fg > 0))
    if len(xs) >= 60: comps.append((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1, i))
comps.sort(key=lambda b: (b[1] // 10, b[0]))
if len(comps) != len(NAMES): sys.exit(f'{len(comps)} sprites trouvés, {len(NAMES)} attendus : adapter NAMES à la planche.')

def enemy(bgr):
    """Bleu -> rouge, vert olive -> sable."""
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV).astype(np.float32); h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    blue = (h >= 95) & (h <= 128) & (s > 70); h[blue] = np.clip(2 + (h[blue] - 110) * 0.25, 0, 6); s[blue] = np.clip(s[blue] * 0.95, 0, 255)
    olive = (h >= 28) & (h <= 62) & (s > 45) & (~blue); h[olive] = 17; s[olive] *= 0.62; v[olive] = np.clip(v[olive] * 1.22 + 8, 0, 255)
    return cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)

os.makedirs(os.path.join(OUT, 'red'), exist_ok=True)
for name, (x0, y0, x1, y1, li) in zip(NAMES, comps):
    X0, Y0, X1, Y1 = max(0, x0 - 3), max(0, y0 - 3), min(W, x1 + 3), min(H, y1 + 3)
    rgb = a[Y0:Y1, X0:X1].astype(np.float32); own = lab[Y0:Y1, X0:X1] == li
    if name in FX:
        al = np.clip(np.maximum((rgb - BG).max(2) / 85.0, (BG - rgb.max(2)) / 20.0), 0, 1) * own
        col = np.clip((rgb - BG * (1 - al[..., None])) / np.maximum(al[..., None], 0.05), 0, 255)
    else:
        m = (fg[Y0:Y1, X0:X1] > 0) & own; al = m.astype(np.float32)
        dist = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 3); v = rgb.max(2); sat = rgb.max(2) - rgb.min(2)
        sh = m & (dist <= 3.5) & (sat < 8) & (v >= 16) & (v < BG)       # ombre douce du bord -> noir semi-transparent
        al[sh] = (BG - v[sh]) / BG; col = rgb.copy(); col[sh] = 0
        al = np.where(m & ~sh, np.maximum(al, cv2.GaussianBlur(al, (3, 3), 0)), al)
    out = np.dstack([col.astype(np.uint8), (al * 255).astype(np.uint8)])
    cv2.imwrite(os.path.join(OUT, name + '.png'), out)
    if name in TEAM:
        o2 = out.copy(); o2[..., :3] = enemy(out[..., :3]); cv2.imwrite(os.path.join(OUT, 'red', name + '.png'), o2)

# ---- Modèles dérivés (absents de la planche) ----
def make_ambulance(sub):
    """Ambulance = camion de ravitaillement, bâche blanc cassé + croix rouge."""
    im = cv2.imread(os.path.join(OUT, sub, 'supply_truck.png'), cv2.IMREAD_UNCHANGED); h, w = im.shape[:2]; al = im[..., 3]
    hsv = cv2.cvtColor(im[..., :3].copy(), cv2.COLOR_BGR2HSV).astype(np.float32); Hh, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    yy = np.arange(h)[:, None] * np.ones((1, w))
    tarp = (yy < h * 0.60) & (al > 200) & (V > 60) & (S > 25) & (((Hh >= 25) & (Hh <= 65)) | ((Hh >= 10) & (Hh <= 24)))
    S[tarp] *= 0.12; V[tarp] = np.clip(V[tarp] * 1.75 + 35, 0, 238)
    out = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)
    ys, xs = np.where(tarp); cx, cy = int(xs.mean()), int(ys.mean()); r = int(min(xs.max() - xs.min(), ys.max() - ys.min()) * 0.30)
    cv2.circle(out, (cx, cy), r + 3, (23, 26, 27), -1, cv2.LINE_AA); cv2.circle(out, (cx, cy), r, (240, 243, 246), -1, cv2.LINE_AA)
    a, b = int(r * 0.26), int(r * 0.72)
    for (x0, y0, x1, y1) in ((cx - a, cy - b, cx + a, cy + b), (cx - b, cy - a, cx + b, cy + a)): cv2.rectangle(out, (x0, y0), (x1, y1), (44, 38, 214), -1, cv2.LINE_AA)
    y1 = int(ys.max()) - 6; row = np.where(tarp[y1])[0]
    if len(row): cv2.rectangle(out, (int(row.min()) + 4, y1 - 5), (int(row.max()) - 4, y1), (44, 38, 214), -1)
    cv2.imwrite(os.path.join(OUT, sub, 'ambulance.png'), np.dstack([out, al]))
make_ambulance(''); make_ambulance('red')
print(len(NAMES), 'sprites écrits dans', OUT, '+ ambulance')

# ---- Nouvelles unités, composées à partir des sprites de la planche (même trait, même palette) ----
INK = (27, 26, 23)
def rd(sub, n): return cv2.imread(os.path.join(OUT, sub, n + '.png'), cv2.IMREAD_UNCHANGED)
def wr(sub, n, im): cv2.imwrite(os.path.join(OUT, sub, n + '.png'), im)
def base(sub, n):
    p = os.path.join(OUT, sub, n + '.png'); return rd(sub, n) if os.path.exists(p) else rd('', n)
def paste(dst, src, cx, cy, scale=1.0, rot=0):
    """Colle src (BGRA) centré en (cx, cy) sur dst, avec alpha."""
    if rot: src = cv2.rotate(src, rot)
    if scale != 1.0: src = cv2.resize(src, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    h, w = src.shape[:2]; x0, y0 = int(cx - w / 2), int(cy - h / 2)
    sx0, sy0 = max(0, -x0), max(0, -y0); x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(dst.shape[1], x0 + w - sx0), min(dst.shape[0], y0 + h - sy0)
    s = src[sy0:sy0 + (y1 - y0), sx0:sx0 + (x1 - x0)].astype(np.float32); d = dst[y0:y1, x0:x1].astype(np.float32)
    a = s[..., 3:] / 255.0; d[..., :3] = d[..., :3] * (1 - a) + s[..., :3] * a; d[..., 3:] = np.maximum(d[..., 3:], s[..., 3:])
    dst[y0:y1, x0:x1] = d.astype(np.uint8)
def shape(im, draw):
    """Dessine sur un calque BGR + masque, puis fusionne (alpha 255 là où l'on a dessiné)."""
    col = im[..., :3].copy(); m = np.zeros(im.shape[:2], np.uint8); draw(col, m)
    im[..., :3] = np.where(m[..., None] > 0, col, im[..., :3]); im[..., 3] = np.maximum(im[..., 3], m)
def box(col, m, x0, y0, x1, y1, fill, t=3):
    for c, v in ((col, INK), (m, 255)): cv2.rectangle(c, (x0 - t, y0 - t), (x1 + t, y1 + t), v, -1, cv2.LINE_AA)
    cv2.rectangle(col, (x0, y0), (x1, y1), fill, -1, cv2.LINE_AA)
def disc(col, m, x, y, r, fill, t=3):
    for c, v in ((col, INK), (m, 255)): cv2.circle(c, (x, y), r + t, v, -1, cv2.LINE_AA)
    cv2.circle(col, (x, y), r, fill, -1, cv2.LINE_AA)
def bar(col, m, x0, y0, x1, y1, w, fill, t=3):
    for c, v in ((col, INK), (m, 255)): cv2.line(c, (x0, y0), (x1, y1), v, w + 2 * t, cv2.LINE_AA)
    cv2.line(col, (x0, y0), (x1, y1), fill, w, cv2.LINE_AA)
def tint(im, sat=1.0, val=1.0, add=0):
    hsv = cv2.cvtColor(im[..., :3].copy(), cv2.COLOR_BGR2HSV).astype(np.float32); hsv[..., 1] *= sat; hsv[..., 2] = hsv[..., 2] * val + add
    im[..., :3] = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR); return im
OLIVE, OLIVE_D, STEEL, STEEL_D = (62, 104, 92), (44, 76, 66), (120, 124, 122), (78, 82, 80)

def make_new(sub):
    # Mortier : fusilier + tube, plaque de base et bipied
    src = base(sub, 'rifleman'); h0, w0 = src.shape[:2]; im = np.zeros((h0 + 8, w0 + 34, 4), np.uint8); im[:h0, 34:] = src; h, w = im.shape[:2]
    def d(col, m):
        bx, by, dx, dy, L = 24, int(h * 0.42), 0.79, 0.61, 46
        ex, ey = bx + int(L * dx), by + int(L * dy)
        bar(col, m, ex - 6, ey - 8, ex + 12, ey - 26, 3, STEEL_D, 2); bar(col, m, ex - 8, ey - 4, ex - 26, ey + 12, 3, STEEL_D, 2)   # bipied
        disc(col, m, bx, by, 12, STEEL_D); disc(col, m, bx, by, 5, STEEL, 0)                                                     # plaque de base
        bar(col, m, bx, by, ex, ey, 11, (84, 132, 116)); bar(col, m, bx + int(8 * dx), by + int(8 * dy), bx + int(15 * dx), by + int(15 * dy), 11, OLIVE_D, 0)
        disc(col, m, ex, ey, 5, (18, 18, 18), 3)
    shape(im, d); wr(sub, 'mortar', im)
    # Sol-air portable : antichar, tube gris clair à bande bleue et tête chercheuse
    im = base(sub, 'antiarmor'); h, w = im.shape[:2]; hsv = cv2.cvtColor(im[..., :3].copy(), cv2.COLOR_BGR2HSV).astype(np.float32)
    xx = np.arange(w)[None, :] * np.ones((h, 1)); tube = (xx < w * 0.36) & (im[..., 3] > 200) & (hsv[..., 2] > 55)
    band = tube & (hsv[..., 0] >= 18) & (hsv[..., 0] <= 34) & (hsv[..., 1] > 120)
    hsv[..., 1][tube] *= 0.15; hsv[..., 2][tube] = np.clip(hsv[..., 2][tube] * 1.5 + 30, 0, 225)
    hsv[..., 0][band] = 108; hsv[..., 1][band] = 200; hsv[..., 2][band] = 220
    im[..., :3] = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR); wr(sub, 'manpads', im)
    # Opérateur drone : éclaireur + son quadricoptère
    im = base(sub, 'scout'); h, w = im.shape[:2]; big = np.zeros((h + 26, w + 26, 4), np.uint8); big[26:, 13:13 + w] = im
    paste(big, base(sub, 'drone'), 40, 26, 0.36); wr(sub, 'droneop', big)
    # Lance-roquettes multiple : camion + panier de 15 tubes
    im = base(sub, 'supply_truck'); h, w = im.shape[:2]
    def d(col, m):
        x0, y0, x1, y1 = int(w * 0.16), int(h * 0.05), int(w * 0.84), int(h * 0.53)
        box(col, m, x0, y0, x1, y1, OLIVE_D); cv2.rectangle(col, (x0, y0), (x1, y0 + 7), OLIVE, -1)
        for r in range(5):
            for c in range(3):
                cx, cy = int(x0 + (c + 0.5) * (x1 - x0) / 3), int(y0 + 12 + (r + 0.5) * (y1 - y0 - 14) / 5)
                cv2.circle(col, (cx, cy), 9, INK, -1, cv2.LINE_AA); cv2.circle(col, (cx, cy), 6, (44, 60, 190) if (r + c) % 4 == 0 else (30, 34, 32), -1, cv2.LINE_AA); cv2.circle(col, (cx - 2, cy - 2), 2, (150, 160, 150), -1, cv2.LINE_AA)
    shape(im, d); wr(sub, 'mlrs', im)
    # Buggy antichar : buggy + rampe et deux missiles
    im = base(sub, 'buggy'); h, w = im.shape[:2]
    shape(im, lambda col, m: box(col, m, int(w * 0.30), int(h * 0.36), int(w * 0.70), int(h * 0.74), STEEL_D))
    mi = base(sub, 'missile'); s = h * 0.46 / mi.shape[0]
    paste(im, mi, w * 0.40, h * 0.50, s); paste(im, mi, w * 0.60, h * 0.50, s); wr(sub, 'atgm_buggy', im)
    # Blindé sol-air : blindé léger + tourelle à quatre missiles
    im = base(sub, 'apc'); h, w = im.shape[:2]
    def d(col, m): disc(col, m, w // 2, int(h * 0.50), int(w * 0.30), OLIVE_D); box(col, m, int(w * 0.22), int(h * 0.30), int(w * 0.78), int(h * 0.66), STEEL_D)
    shape(im, d); s = h * 0.36 / mi.shape[0]
    for k in (0.31, 0.44, 0.56, 0.69): paste(im, mi, w * k, h * 0.47, s)
    wr(sub, 'sam_apc', im)
    # Drone armé : drone à voilure fixe gris, deux missiles sous les ailes
    im = tint(base(sub, 'fixed_drone'), sat=0.42, val=0.86); h, w = im.shape[:2]; s = h * 0.42 / mi.shape[0]
    big = np.zeros((int(h * 1.5), int(w * 1.5), 4), np.uint8)
    paste(big, mi, big.shape[1] * 0.27, big.shape[0] * 0.44, s * 1.5); paste(big, mi, big.shape[1] * 0.73, big.shape[0] * 0.44, s * 1.5)
    paste(big, im, big.shape[1] / 2, big.shape[0] / 2, 1.5)
    ys, xs = np.where(big[..., 3] > 0); wr(sub, 'ucav', big[ys.min():ys.max() + 1, xs.min():xs.max() + 1])
    # Munition rôdeuse : petite voilure sombre à ogive rouge
    im = tint(base(sub, 'fixed_drone'), sat=0.7, val=0.55); h, w = im.shape[:2]
    shape(im, lambda col, m: disc(col, m, w // 2, int(h * 0.13), 7, (44, 38, 214), 2)); wr(sub, 'loiter', im)
make_new(''); make_new('red')
print('+ mortar manpads droneop mlrs atgm_buggy sam_apc ucav loiter')
