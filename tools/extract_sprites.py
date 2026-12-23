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
print(len(NAMES), 'sprites écrits dans', OUT)
