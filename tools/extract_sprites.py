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
    # Sol-air portable : antichar dont le tube devient gris clair à bande bleue ; casque à la couleur du camp
    im = base(sub, 'antiarmor'); ref = rd('', 'antiarmor'); h, w = im.shape[:2]
    rh = cv2.cvtColor(ref[..., :3].copy(), cv2.COLOR_BGR2HSV).astype(np.float32); xx = np.arange(w)[None, :] * np.ones((h, 1)); yy = np.arange(h)[:, None] * np.ones((1, w))
    olive = (ref[..., 3] > 200) & (rh[..., 0] >= 26) & (rh[..., 0] <= 64) & (rh[..., 1] > 40) & (rh[..., 2] > 50)
    yellow = (ref[..., 3] > 200) & (rh[..., 0] >= 18) & (rh[..., 0] <= 34) & (rh[..., 1] > 120) & (rh[..., 2] > 140)
    tube = (olive | yellow) & (xx < w * 0.30)                              # le lanceur, sans la manche
    n, lab, st, cen = cv2.connectedComponentsWithStats((olive & (xx > w * 0.34) & (yy < h * 0.60)).astype(np.uint8), connectivity=8)
    helmet = lab == (1 + int(np.argmax(st[1:, 4])))                         # le casque : plus grande tache olive hors du tube
    hsv = cv2.cvtColor(im[..., :3].copy(), cv2.COLOR_BGR2HSV).astype(np.float32); H_, S_, V_ = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    S_[tube] *= 0.15; V_[tube] = np.clip(V_[tube] * 1.5 + 30, 0, 225)
    band = tube & yellow; H_[band] = 108; S_[band] = 200; V_[band] = 220
    v0 = rh[..., 2][helmet]; H_[helmet] = 2 if sub else 108; S_[helmet] = 215 if sub else 205; V_[helmet] = np.clip(v0 * 1.35 + 40, 0, 245)
    im[..., :3] = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR); wr(sub, 'manpads', im)
    # Opérateur drone : éclaireur sans fusil (les deux mains sur la console), antenne dans le dos, pistolet à la ceinture.
    # Le drone est une unité à part, il n'est pas peint sur le soldat.
    im = base(sub, 'scout'); h, w = im.shape[:2]
    hsv = cv2.cvtColor(im[..., :3].copy(), cv2.COLOR_BGR2HSV).astype(np.float32)
    xx = np.arange(w)[None, :] * np.ones((h, 1)); yy = np.arange(h)[:, None] * np.ones((1, w))
    bcx, bcy, R = w * 0.43, h * 0.40, w * 0.44                                      # le corps tient dans ce disque ; ce qui dépasse en bas à droite est le fusil
    out_ = ((xx - bcx) ** 2 + (yy - bcy) ** 2 > R * R) & (xx + yy > bcx + bcy)
    im[..., 3][out_] = 0
    grey = (hsv[..., 1] < 70) & (hsv[..., 2] < 135) & (im[..., 3] > 0) & (xx > w * 0.40) & (yy > h * 0.46)   # reste du fusil devant le torse
    def d(col, m):
        bar(col, m, int(w * 0.30), int(h * 0.30), int(w * 0.13), int(h * 0.05), 2, STEEL, 2); disc(col, m, int(w * 0.13), int(h * 0.05), 2, (60, 200, 255), 2)   # antenne
        bar(col, m, int(w * 0.50), int(h * 0.09), int(w * 0.86), int(h * 0.36), 5, (42, 44, 46), 2); bar(col, m, int(w * 0.80), int(h * 0.30), int(w * 0.90), int(h * 0.42), 7, (58, 72, 96), 2)   # carabine en bandoulière dans le dos
        # console tenue à deux mains : les mains sont au bout des manches d'origine (deux bras, pas un de plus)
        lx, ly, rx, ry = int(w * 0.21), int(h * 0.69), int(w * 0.77), int(h * 0.67)
        box(col, m, lx + 6, min(ly, ry) - 7, rx - 6, max(ly, ry) + 9, (38, 40, 40)); cv2.rectangle(col, (lx + 12, min(ly, ry) - 3), (rx - 12, max(ly, ry) + 5), (170, 210, 120), -1)
        disc(col, m, lx, ly, 6, (66, 68, 68), 2); disc(col, m, rx, ry, 6, (66, 68, 68), 2)
    im[..., :3][grey] = (im[..., :3][grey] * 0 + np.array(OLIVE)).astype(np.uint8)
    shape(im, d)
    wr(sub, 'droneop', im)
    # Même soldat, arme en main : la console est rangée (sprite de l'éclaireur, avec l'antenne de l'opérateur)
    im = base(sub, 'scout'); h, w = im.shape[:2]
    shape(im, lambda col, m: (bar(col, m, int(w * 0.30), int(h * 0.30), int(w * 0.13), int(h * 0.05), 2, STEEL, 2), disc(col, m, int(w * 0.13), int(h * 0.05), 2, (60, 200, 255), 2)))
    wr(sub, 'droneop_armed', im)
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
print('+ mortar manpads droneop droneop_armed mlrs atgm_buggy sam_apc ucav loiter')

def make_excavator(sub):
    """Pelleteuse : châssis chenillé du VCI, tourelle remplacée par une plateforme à cabine.
    La flèche, le balancier et le godet sont dessinés et animés par le jeu (render.js)."""
    im = base(sub, 'ifv'); h0, w = im.shape[:2]
    TEAM = (214, 122, 36) if not sub else (52, 52, 208)
    def d(col, m):
        box(col, m, int(w * 0.17), int(h0 * 0.06), int(w * 0.83), int(h0 * 0.80), TEAM)                    # plateforme tournante (couvre tourelle et canon)
        box(col, m, int(w * 0.24), int(h0 * 0.66), int(w * 0.76), int(h0 * 0.78), STEEL_D)                  # contrepoids
        box(col, m, int(w * 0.21), int(h0 * 0.20), int(w * 0.50), int(h0 * 0.54), (52, 54, 54))             # cabine
        cv2.rectangle(col, (int(w * 0.25), int(h0 * 0.23)), (int(w * 0.46), int(h0 * 0.38)), (230, 200, 150), -1)   # vitre
        disc(col, m, int(w * 0.66), int(h0 * 0.40), 9, STEEL_D)                                              # pivot de la flèche
    # le canon dépasse du châssis vers l'avant : on l'efface
    yy = np.arange(h0)[:, None] * np.ones((1, w)); xx = np.arange(w)[None, :] * np.ones((h0, 1))
    im[..., 3][(yy < h0 * 0.10) & (np.abs(xx - w / 2) < w * 0.14)] = 0
    shape(im, d); wr(sub, 'excavator', im)
make_excavator(''); make_excavator('red'); print('+ excavator')

# ---- Camion de transport de troupes : plateau découvert, deux banquettes, arceaux nus ----
def make_troop_truck(sub):
    im = base(sub, 'supply_truck'); h, w = im.shape[:2]
    def d(col, m):
        x0, y0, x1, y1 = int(w * 0.13), int(h * 0.04), int(w * 0.87), int(h * 0.55)
        box(col, m, x0, y0, x1, y1, OLIVE_D)                                              # ridelles
        cv2.rectangle(col, (x0 + 7, y0 + 7), (x1 - 7, y1 - 6), (52, 66, 74), -1)          # plancher
        for yy in range(y0 + 15, y1 - 8, 9): cv2.line(col, (x0 + 8, yy), (x1 - 8, yy), (40, 52, 58), 1)
        for sx in (x0 + 8, x1 - 22):                                                      # banquettes en bois
            cv2.rectangle(col, (sx, y0 + 9), (sx + 14, y1 - 9), (70, 112, 150), -1); cv2.rectangle(col, (sx, y0 + 9), (sx + 14, y1 - 9), (23, 26, 27), 2)
        for k in range(4):                                                                # arceaux
            yy = int(y0 + 6 + k * (y1 - y0 - 12) / 3); cv2.line(col, (x0 + 2, yy), (x1 - 2, yy), (23, 26, 27), 5, cv2.LINE_AA); cv2.line(col, (x0 + 3, yy), (x1 - 3, yy), OLIVE, 2, cv2.LINE_AA)
    shape(im, d); wr(sub, 'troop_truck', im)
make_troop_truck(''); make_troop_truck('red'); print('+ troop_truck')

# ---- Unités spécialisées (équipe ATGM, tireur d'élite, commando, MRAP, atelier, thermobarique, brouilleur, hélico d'assaut, drone longue portée, avion d'appui) ----
YEL = (40, 190, 240)
def make_special(sub):
    TC = (255, 163, 74) if sub == '' else (70, 85, 255)
    OL, OLD = ((62, 104, 92), (44, 76, 66)) if sub == '' else ((128, 150, 166), (98, 116, 130))
    # Équipe missile antichar : tube sur trépied, lunette de tir
    src = base(sub, 'antiarmor'); h0, w0 = src.shape[:2]; im = np.zeros((h0 + 14, w0 + 26, 4), np.uint8); im[:h0, 26:] = src; h, w = im.shape[:2]
    def d(col, m):
        cx, cy = 26 + int(w0 * 0.17), int(h0 * 0.62)
        for ex, ey in ((cx - 24, cy + 26), (cx + 4, cy + 34), (cx - 22, cy - 6)): bar(col, m, cx, cy, ex, ey, 3, STEEL_D, 2)
        bar(col, m, cx, int(h0 * 0.02), cx, int(h0 * 0.86), 13, OLD, 3); bar(col, m, cx, int(h0 * 0.02), cx, int(h0 * 0.12), 15, STEEL, 2)
        box(col, m, cx - 20, cy - 16, cx - 9, cy + 2, STEEL_D, 2); disc(col, m, cx - 15, cy - 16, 4, (230, 200, 90), 2)
    shape(im, d); wr(sub, 'atgm_team', im)
    # Tireur d'élite : tenue de camouflage en lanières, long fusil à lunette
    src = base(sub, 'scout'); h0, w0 = src.shape[:2]; im = np.zeros((h0 + 30, w0 + 26, 4), np.uint8); im[:h0, :w0] = src; h, w = im.shape[:2]
    def d(col, m):
        rs = np.random.RandomState(5); tones = [(58, 96, 80), (46, 78, 70), (60, 92, 118), (40, 66, 58), (74, 112, 96)]
        x0, y0 = int(w0 * 0.58), int(h0 * 0.62); bar(col, m, x0, y0, x0 + 42, y0 + 54, 4, (40, 44, 46), 2); bar(col, m, x0 + 8, y0 + 6, x0 + 22, y0 + 24, 7, STEEL_D, 2); disc(col, m, x0 + 22, y0 + 24, 3, (230, 200, 90), 1)
        for k in range(46):
            a, rr_ = rs.uniform(0, 6.283), rs.uniform(0, 1) ** 0.6; px, py = int(w0 * 0.43 + np.cos(a) * rr_ * w0 * 0.33), int(h0 * 0.40 + np.sin(a) * rr_ * h0 * 0.31)
            disc(col, m, px, py, int(rs.randint(5, 10)), tones[k % 5], 2)
        for k in range(14):
            a = rs.uniform(0, 6.283); px, py = int(w0 * 0.43 + np.cos(a) * w0 * 0.34), int(h0 * 0.40 + np.sin(a) * h0 * 0.32); bar(col, m, px, py, px + int(np.cos(a) * 9), py + int(np.sin(a) * 9), 3, tones[k % 5], 1)
        disc(col, m, int(w0 * 0.20), int(h0 * 0.52), 6, TC, 2)
    shape(im, d); wr(sub, 'sniper', im)
    # Commando : tenue noire, béret, lunettes de vision nocturne, écusson
    im = tint(base(sub, 'rifleman'), sat=0.25, val=0.5); h, w = im.shape[:2]
    def d(col, m):
        hx, hy, hr = int(w * 0.44), int(h * 0.22), int(w * 0.17)
        disc(col, m, hx, hy, hr, (38, 40, 42), 3); cv2.ellipse(col, (hx - 3, hy - 3), (int(hr * 0.8), int(hr * 0.6)), 20, 0, 360, (52, 54, 58), -1, cv2.LINE_AA)
        disc(col, m, hx - int(hr * 0.5), hy - int(hr * 0.3), 4, TC, 1)
        box(col, m, hx - 6, hy + hr - 6, hx + 16, hy + hr + 1, (30, 32, 34), 2); disc(col, m, hx, hy + hr, 4, (120, 230, 140), 2); disc(col, m, hx + 11, hy + hr, 4, (120, 230, 140), 2)
        for sx in (0.17, 0.72): box(col, m, int(w * sx), int(h * 0.36), int(w * sx) + 9, int(h * 0.36) + 9, TC, 2)
    shape(im, d); wr(sub, 'commando', im)
    # Équipage : combinaison grise, casque souple noir
    im = tint(base(sub, 'rifleman'), sat=0.3, val=0.8); h, w = im.shape[:2]
    def d(col, m):
        hx, hy, hr = int(w * 0.44), int(h * 0.22), int(w * 0.17)
        disc(col, m, hx, hy, hr, (44, 46, 48), 3); bar(col, m, hx - hr, hy, hx + hr, hy, 4, (70, 72, 76), 0); disc(col, m, hx - hr + 2, hy + 3, 5, (30, 32, 34), 1); disc(col, m, hx + hr - 2, hy + 3, 5, (30, 32, 34), 1)
        box(col, m, int(w * 0.16), int(h * 0.40), int(w * 0.16) + 8, int(h * 0.40) + 8, TC, 2)
    shape(im, d); wr(sub, 'crewman', im)
    # Démineur : sapeur + détecteur à plateau
    src = base(sub, 'engineer'); h0, w0 = src.shape[:2]; im = np.zeros((h0 + 34, w0 + 22, 4), np.uint8); im[:h0, :w0] = src
    def d(col, m):
        x0, y0 = int(w0 * 0.56), int(h0 * 0.62); bar(col, m, x0, y0, x0 + 30, y0 + 44, 4, STEEL, 2)
        cv2.ellipse(col, (int(w0 * 0.44), int(h0 * 0.24)), (int(w0 * 0.17), int(w0 * 0.17)), 0, 200, 340, YEL, 7, cv2.LINE_AA)
        disc(col, m, x0 + 34, y0 + 50, 13, YEL, 3); cv2.circle(col, (x0 + 34, y0 + 50), 7, INK, 3, cv2.LINE_AA); box(col, m, x0 - 2, y0 - 4, x0 + 8, y0 + 6, (60, 200, 255), 2)
    shape(im, d); wr(sub, 'deminer', im)
    # Brouilleur portable : fusil anti-drone à antenne directive
    src = base(sub, 'rifleman'); h0, w0 = src.shape[:2]; im = np.zeros((h0 + 24, w0 + 24, 4), np.uint8); im[:h0, :w0] = src
    def d(col, m):
        x0, y0 = int(w0 * 0.50), int(h0 * 0.56); x1, y1 = x0 + 50, y0 + 58
        bar(col, m, x0, y0, x1, y1, 9, (48, 52, 54), 3)
        for k, L in ((0.35, 15), (0.6, 12), (0.85, 9)):
            cx, cy = int(x0 + (x1 - x0) * k), int(y0 + (y1 - y0) * k); bar(col, m, cx - L, cy + int(L * 0.85), cx + L, cy - int(L * 0.85), 4, (60, 200, 255), 2)
        cv2.ellipse(col, (int(w0 * 0.44), int(h0 * 0.22)), (int(w0 * 0.17), int(w0 * 0.17)), 0, 200, 340, (60, 200, 255), 7, cv2.LINE_AA)
    shape(im, d); wr(sub, 'jammer', im)
    # Char poseur de pont : châssis de char, travure repliée sur le dessus
    src = base(sub, 'tank'); h0, w0 = src.shape[:2]; im = np.zeros((h0 + 36, w0, 4), np.uint8); im[36:, :] = src; h, w = im.shape[:2]
    def d(col, m):
        box(col, m, int(w * 0.24), 48 + int(h0 * 0.18), int(w * 0.76), 36 + int(h0 * 0.80), OLD)
        for sx in (0.22, 0.60):
            x0 = int(w * sx); box(col, m, x0, 6, x0 + int(w * 0.18), 36 + int(h0 * 0.86), STEEL)
            for yy in range(16, 36 + int(h0 * 0.86) - 6, 13): cv2.line(col, (x0 + 2, yy), (x0 + int(w * 0.18) - 2, yy), STEEL_D, 3)
        for yy in (0.2, 0.5, 0.8): bar(col, m, int(w * 0.40), int(h * yy), int(w * 0.60), int(h * yy), 5, YEL, 2)
    shape(im, d); wr(sub, 'bridgelayer', im)
    # Le même char une fois le pont posé : plate-forme vide, vérins repliés
    im = np.zeros((h0 + 36, w0, 4), np.uint8); im[36:, :] = src
    def d2(col, m):
        box(col, m, int(w * 0.24), 48 + int(h0 * 0.18), int(w * 0.76), 36 + int(h0 * 0.80), OLD)
        for sx in (0.30, 0.66): bar(col, m, int(w * sx), 36 + int(h0 * 0.24), int(w * sx), 36 + int(h0 * 0.74), 6, STEEL_D, 2)
        bar(col, m, int(w * 0.34), 36 + int(h0 * 0.30), int(w * 0.66), 36 + int(h0 * 0.30), 5, YEL, 2)
    shape(im, d2); wr(sub, 'bridgelayer_empty', im)
    # MRAP : caisse haute sur roues, pare-brise, tourelleau
    im = tint(base(sub, 'apc'), sat=0.8, val=0.9); h, w = im.shape[:2]
    def d(col, m):
        x0, x1 = int(w * 0.17), int(w * 0.83)
        box(col, m, x0, int(h * 0.20), x1, int(h * 0.86), OL); cv2.rectangle(col, (x0, int(h * 0.20)), (x1, int(h * 0.27)), OLD, -1)
        box(col, m, x0 + 9, int(h * 0.29), x1 - 9, int(h * 0.37), (190, 170, 120), 2)                       # pare-brise
        for yy in (0.46, 0.60, 0.74):
            for xx in (x0 + 5, x1 - 13): cv2.rectangle(col, (xx, int(h * yy)), (xx + 8, int(h * yy) + 14), (150, 135, 100), -1); cv2.rectangle(col, (xx, int(h * yy)), (xx + 8, int(h * yy) + 14), INK, 2)
        disc(col, m, w // 2, int(h * 0.56), int(w * 0.15), STEEL_D); bar(col, m, w // 2, int(h * 0.56), w // 2, int(h * 0.33), 4, (40, 44, 46), 2)
        box(col, m, x0 + 10, int(h * 0.80), x1 - 10, int(h * 0.84), TC, 2)
    shape(im, d); wr(sub, 'mrap', im)
    # Camion atelier : plateau, grue jaune, caisses à outils
    im = base(sub, 'supply_truck'); h, w = im.shape[:2]
    def d(col, m):
        x0, y0, x1, y1 = int(w * 0.13), int(h * 0.04), int(w * 0.87), int(h * 0.55)
        box(col, m, x0, y0, x1, y1, STEEL_D); cv2.rectangle(col, (x0 + 6, y0 + 6), (x1 - 6, y1 - 6), (66, 70, 70), -1)
        box(col, m, x0 + 10, y0 + 10, x0 + 34, y0 + 40, (60, 80, 170), 2); box(col, m, x1 - 34, y0 + 10, x1 - 10, y0 + 30, OL, 2)
        disc(col, m, w // 2, int(h * 0.42), 12, YEL, 3); bar(col, m, w // 2, int(h * 0.42), int(w * 0.30), int(h * 0.12), 8, YEL, 3); disc(col, m, int(w * 0.30), int(h * 0.12), 4, (40, 44, 46), 2)
    shape(im, d); wr(sub, 'repair_truck', im)
    # Lance-roquettes thermobarique : châssis de char, caisson de 12 tubes
    im = base(sub, 'tank'); h, w = im.shape[:2]
    def d(col, m):
        x0, y0, x1, y1 = int(w * 0.20), int(h * 0.22), int(w * 0.80), int(h * 0.78)
        box(col, m, x0, y0, x1, y1, OLD); cv2.rectangle(col, (x0, y0), (x1, y0 + 8), OL, -1)
        for r in range(4):
            for c in range(3):
                cx, cy = int(x0 + (c + 0.5) * (x1 - x0) / 3), int(y0 + 12 + (r + 0.5) * (y1 - y0 - 14) / 4)
                cv2.circle(col, (cx, cy), 9, INK, -1, cv2.LINE_AA); cv2.circle(col, (cx, cy), 6, (60, 120, 235) if (r + c) % 2 == 0 else (48, 52, 54), -1, cv2.LINE_AA)
    shape(im, d); wr(sub, 'tos', im)
    # Brouilleur : camion à mâts et antennes fouets
    im = base(sub, 'supply_truck'); h, w = im.shape[:2]
    def d(col, m):
        x0, y0, x1, y1 = int(w * 0.13), int(h * 0.04), int(w * 0.87), int(h * 0.55)
        box(col, m, x0, y0, x1, y1, STEEL_D); cv2.rectangle(col, (x0 + 6, y0 + 6), (x1 - 6, y1 - 6), (58, 62, 64), -1)
        for (px, py) in ((0.30, 0.14), (0.70, 0.14), (0.30, 0.42), (0.70, 0.42)):
            cx, cy = int(w * px), int(h * py)
            for a in range(6): bar(col, m, cx, cy, cx + int(np.cos(a * 1.047) * 15), cy + int(np.sin(a * 1.047) * 15), 2, (200, 205, 205), 1)
            disc(col, m, cx, cy, 6, TC, 2)
        box(col, m, int(w * 0.40), int(h * 0.22), int(w * 0.60), int(h * 0.34), (60, 200, 255), 2)
    shape(im, d); wr(sub, 'ew_truck', im)
    # Hélicoptère d'assaut : cellule sombre, paniers latéraux
    src = tint(base(sub, 'transport_helicopter'), sat=0.75, val=0.66); h, w = src.shape[:2]
    def d(col, m):
        for sx in (0.36, 0.64): box(col, m, int(w * sx) - 6, int(h * 0.40), int(w * sx) + 6, int(h * 0.56), (48, 52, 54), 2); disc(col, m, int(w * sx), int(h * 0.40), 4, (60, 120, 235), 1)
    shape(src, d); wr(sub, 'assault_helicopter', src)
    # Drone d'attaque longue portée : aile delta, hélice propulsive
    im = np.zeros((120, 130, 4), np.uint8)
    def d(col, m):
        pts = np.array([[65, 8], [124, 104], [78, 92], [65, 112], [52, 92], [6, 104]], np.int32)
        for c, v in ((col, INK), (m, 255)): cv2.fillPoly(c, [pts], v, cv2.LINE_AA); cv2.polylines(c, [pts], True, v, 7, cv2.LINE_AA)
        cv2.fillPoly(col, [pts], (92, 96, 96), cv2.LINE_AA)
        bar(col, m, 65, 10, 65, 104, 13, (70, 74, 74), 2); disc(col, m, 65, 16, 6, TC, 2); bar(col, m, 50, 113, 80, 113, 3, (40, 44, 46), 1)
        for sx in (20, 110): bar(col, m, sx, 92, sx, 106, 4, TC, 1)
    shape(im, d); wr(sub, 'shahed', im)
    # Avion d'appui : cellule grise
    wr(sub, 'attack_plane', tint(base(sub, 'fighter'), sat=0.35, val=0.72))
make_special(''); make_special('red'); print('+ jammer crewman deminer bridgelayer atgm_team sniper commando mrap repair_truck tos ew_truck assault_helicopter shahed attack_plane')
