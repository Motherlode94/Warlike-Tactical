#!/usr/bin/env python3
"""Fabrique les modèles supplémentaires de la 0.27 : quatre fantassins dérivés du fusilier du pack (tenues différentes, couleur de camp gardée)
et cinq bâtiments dessinés (caserne, atelier, héliport, piste, casemate), en version bleue et rouge.
Usage : python3 tools/make_models.py   (écrit dans assets/rts et assets/rts/red)"""
import os, random
from PIL import Image, ImageDraw
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'rts')
S = 4                                    # suréchantillonnage des tracés
OUT = (35, 33, 30, 255)                  # contour sombre du pack
TEAM = {'': (38, 112, 222), 'red': (226, 44, 40)}

def is_team(p, red):
    r, g, b, a = p
    if a < 40: return False
    return (r > 120 and r > g * 1.6 and r > b * 1.6) if red else (b > 120 and b > r * 1.5 and b > g * 1.15)
def lum(p): return 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]
def shade(c, k): return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)

def infantry(kind, red):
    sub = 'red' if red else ''
    im = Image.open(os.path.join(ROOT, sub, 'rifleman.png')).convert('RGBA'); px = im.load(); W, H = im.size
    team = TEAM[sub]; rnd = random.Random(sum(map(ord, kind)))
    # casque : pixels de couleur de camp dans le haut de l'image ; gilet : pixels clairs ni camp ni arme, au centre
    hx, hy, hr = 54.0, 28.0, 19.0     # casque du fusilier du pack : centre et rayon relevés sur le modèle
    pal = {'west': [(226, 204, 150), (176, 150, 104), (128, 110, 76)], 'east': [(52, 78, 44), (30, 46, 28), (84, 104, 58)], 'orient': [(74, 150, 150), (40, 96, 110), (150, 190, 170)], 'equator': [(222, 186, 70), (190, 150, 50), (150, 116, 40)]}[kind]
    for y in range(H):
        for x in range(W):
            p = px[x, y]
            if p[3] < 40 or is_team(p, red): continue
            r, g, b, a = p; l = lum(p); sat = max(r, g, b) - min(r, g, b)
            vest = l > 78 and sat > 14 and abs(x - hx) < W * 0.3 and hy - hr * 0.6 < y < hy + hr * 2.3 and not (r > 200 and g > 180 and b < 120)
            if not vest: continue
            k = l / 130.0
            if kind == 'orient': c = pal[((x // 4) * 7 + (y // 4) * 13 + (x // 4) * (y // 4)) % 3]            # camouflage en petits carrés
            elif kind == 'east': c = pal[0] if ((x + y) // 5) % 2 else pal[1]                                    # bandes obliques sombres
            elif kind == 'west': c = pal[0] if rnd.random() > 0.22 else pal[rnd.choice([1, 2])]                # mouchetis sable
            else: c = pal[0] if abs((x - hx) + (y - hy) * 0.9) > 5 else (92, 70, 44)                           # kaki clair et bandoulière de cuir
            px[x, y] = shade(c, min(1.25, max(0.6, k))) [:3] + (a,)
    ov = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0)); d = ImageDraw.Draw(ov); cx, cy, R = hx * S, hy * S, hr * S
    # sac à dos, dans le dos (en haut à gauche du casque) : c'est lui qui se lit de loin
    bx, by = cx - R * 0.95, cy - R * 0.55
    if kind == 'west':     # grand sac sable et antenne
        d.rounded_rectangle([bx - R * 0.85, by - R * 0.75, bx + R * 0.55, by + R * 0.75], radius=S * 4, fill=(214, 190, 136, 255), outline=OUT, width=int(S * 1.6)); d.line([(bx - R * 0.5, by - R * 0.6), (bx - R * 1.25, by - R * 1.75)], fill=OUT, width=int(S * 1.6))
    elif kind == 'east':   # couverture roulée vert sombre, en travers
        d.rounded_rectangle([bx - R * 1.0, by - R * 0.32, bx + R * 0.7, by + R * 0.32], radius=S * 5, fill=(40, 62, 36, 255), outline=OUT, width=int(S * 1.6))
        for k in (-0.5, 0.2): d.line([(bx + R * k, by - R * 0.3), (bx + R * k, by + R * 0.3)], fill=(110, 90, 50, 255), width=int(S * 1.6))
    elif kind == 'orient': # sac carré turquoise
        d.rectangle([bx - R * 0.7, by - R * 0.6, bx + R * 0.45, by + R * 0.55], fill=(60, 150, 150, 255), outline=OUT, width=int(S * 1.6)); d.rectangle([bx - R * 0.4, by - R * 0.3, bx + R * 0.1, by + R * 0.2], fill=(150, 200, 190, 255))
    else:                  # pas de sac : une musette jaune sur le côté
        d.ellipse([bx - R * 0.5, by + R * 0.5, bx + R * 0.45, by + R * 1.35], fill=(226, 180, 50, 255), outline=OUT, width=int(S * 1.6))
    if kind == 'west':     # casque du camp, casque radio sur les côtés et support de jumelles de nuit
        for sx in (-1, 1): d.rounded_rectangle([cx + sx * R * 0.78 - R * 0.2, cy - R * 0.34, cx + sx * R * 0.78 + R * 0.2, cy + R * 0.34], radius=S * 2, fill=(44, 46, 48, 255), outline=OUT, width=S)
        d.arc([cx - R * 0.8, cy - R * 0.8, cx + R * 0.8, cy + R * 0.8], 180, 360, fill=(44, 46, 48, 255), width=int(S * 2.2))
        d.rounded_rectangle([cx - R * 0.2, cy + R * 0.5, cx + R * 0.2, cy + R * 0.92], radius=S, fill=(60, 62, 64, 255), outline=OUT, width=S)
    elif kind == 'east':   # couvre-casque vert, la couleur du camp reste au sommet
        d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(66, 84, 56, 255), outline=OUT, width=int(S * 1.6)); d.ellipse([cx - R * 0.55, cy - R * 0.55, cx + R * 0.55, cy + R * 0.55], fill=team + (255,), outline=shade(team, 0.5), width=S)
        d.arc([cx - R * 0.8, cy - R * 0.8, cx + R * 0.8, cy + R * 0.8], 200, 340, fill=(104, 122, 80, 255), width=S * 2)
    elif kind == 'orient': # couvre-casque à petits carrés, dans les tons du camp
        import math
        d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=team + (255,))
        g = R / 4.2
        for i in range(-5, 6):
            for j in range(-5, 6):
                x0 = cx + i * g; y0 = cy + j * g
                if math.hypot(x0 + g / 2 - cx, y0 + g / 2 - cy) > R * 0.86 or rnd.random() < 0.45: continue
                d.rectangle([x0, y0, x0 + g, y0 + g], fill=shade(team, rnd.choice([0.6, 0.78, 1.2])))
        d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=OUT, width=int(S * 1.6))
    else:                  # béret penché avec insigne doré
        d.ellipse([cx - R * 1.08, cy - R * 0.95, cx + R * 0.92, cy + R * 0.9], fill=shade(team, 0.74), outline=OUT, width=int(S * 1.6)); d.ellipse([cx - R * 0.8, cy - R * 0.68, cx + R * 0.25, cy + R * 0.3], fill=shade(team, 0.92))
        d.ellipse([cx + R * 0.22, cy + R * 0.2, cx + R * 0.6, cy + R * 0.58], fill=(232, 196, 84, 255), outline=OUT, width=S)
    im.alpha_composite(ov.resize((W, H), Image.LANCZOS)); return im

def canvas(w, h): im = Image.new('RGBA', (w * S, h * S), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def box(d, x0, y0, x1, y1, fill, r=3, w=2.2): d.rounded_rectangle([x0 * S, y0 * S, x1 * S, y1 * S], radius=r * S, fill=fill, outline=OUT, width=int(w * S))
def hazard(d, x0, y0, x1, y1):
    d.rectangle([x0 * S, y0 * S, x1 * S, y1 * S], fill=(232, 190, 60, 255)); n = int((x1 - x0) / 6) + 2
    for k in range(-2, n): d.polygon([((x0 + k * 6) * S, y1 * S), ((x0 + k * 6 + 3) * S, y1 * S), ((x0 + k * 6 + 3 + (y1 - y0)) * S, y0 * S), ((x0 + k * 6 + (y1 - y0)) * S, y0 * S)], fill=(34, 32, 30, 255))
    d.rectangle([x0 * S, y0 * S, x1 * S, y1 * S], outline=OUT, width=S)
def vents(d, x, y, n, col=(96, 100, 100, 255)):
    for k in range(n): box(d, x + k * 13, y, x + k * 13 + 9, y + 9, col, r=1, w=1.4)
CON = (140, 143, 141, 255); CON2 = (112, 115, 114, 255); CON3 = (168, 171, 168, 255); ROOF = (92, 104, 72, 255); ROOF2 = (74, 86, 58, 255); SAND = (150, 122, 80, 255)

def building(kind, red):
    t = TEAM['red' if red else ''] + (255,)
    if kind == 'barracks':        # caserne : long bâtiment à toit à deux pentes, auvent, sacs de sable
        im, d = canvas(240, 144); box(d, 8, 26, 232, 126, CON2, r=4); box(d, 14, 32, 226, 120, ROOF, r=3); d.rectangle([14 * S, 74 * S, 226 * S, 78 * S], fill=ROOF2)
        for x in range(30, 220, 24): d.line([(x * S, 34 * S), (x * S, 118 * S)], fill=ROOF2, width=S)
        box(d, 92, 118, 148, 138, CON, r=2); box(d, 108, 124, 132, 138, (44, 44, 44, 255), r=1); d.rectangle([14 * S, 32 * S, 226 * S, 40 * S], fill=t); d.rectangle([14 * S, 32 * S, 226 * S, 40 * S], outline=OUT, width=S)
        vents(d, 40, 52, 3); vents(d, 160, 92, 3); 
        for x in (16, 34, 186, 204): box(d, x, 128, x + 16, 140, SAND, r=4, w=1.6)
        box(d, 196, 44, 214, 62, CON3, r=9); d.line([(205 * S, 53 * S), (205 * S, 30 * S)], fill=OUT, width=int(S * 1.4))
    elif kind == 'vfactory':      # atelier de véhicules : hangar, deux portes, portique
        im, d = canvas(288, 192); box(d, 8, 14, 280, 170, CON2, r=4); box(d, 16, 22, 272, 150, CON, r=3)
        for x in range(30, 270, 20): d.line([(x * S, 24 * S), (x * S, 148 * S)], fill=CON2, width=S)
        d.rectangle([16 * S, 22 * S, 272 * S, 32 * S], fill=t); d.rectangle([16 * S, 22 * S, 272 * S, 32 * S], outline=OUT, width=S)
        for x in (40, 160): box(d, x, 138, x + 88, 172, (52, 54, 54, 255), r=2); hazard(d, x, 166, x + 88, 172); [d.line([((x + 4) * S, yy * S), ((x + 84) * S, yy * S)], fill=(80, 82, 82, 255), width=S) for yy in range(144, 164, 5)]
        box(d, 24, 58, 264, 70, (200, 160, 50, 255), r=2); box(d, 120, 52, 150, 96, (220, 176, 56, 255), r=2); d.line([(135 * S, 96 * S), (135 * S, 122 * S)], fill=OUT, width=S * 2); box(d, 128, 120, 142, 130, (60, 60, 60, 255), r=1)
        vents(d, 30, 84, 4); vents(d, 200, 84, 4); box(d, 228, 104, 262, 132, CON3, r=3); box(d, 26, 104, 60, 132, CON3, r=3)
    elif kind == 'heliport':      # aire d'hélicoptères : dalle, cercle, H, feux, manche à air
        im, d = canvas(240, 240); box(d, 10, 10, 230, 230, (86, 90, 88, 255), r=10); box(d, 20, 20, 220, 220, (104, 108, 106, 255), r=6, w=1.4)
        d.ellipse([44 * S, 44 * S, 196 * S, 196 * S], outline=(236, 232, 214, 255), width=S * 5); d.ellipse([58 * S, 58 * S, 182 * S, 182 * S], outline=t, width=S * 4)
        for x in (94, 136): d.rectangle([x * S, 86 * S, (x + 10) * S, 154 * S], fill=(236, 232, 214, 255))
        d.rectangle([94 * S, 115 * S, 146 * S, 125 * S], fill=(236, 232, 214, 255))
        for (x, y) in [(22, 22), (206, 22), (22, 206), (206, 206), (114, 14), (114, 214), (14, 114), (214, 114)]: d.ellipse([x * S, y * S, (x + 12) * S, (y + 12) * S], fill=(240, 200, 70, 255), outline=OUT, width=S)
        hazard(d, 60, 222, 180, 228); d.line([(214 * S, 60 * S), (232 * S, 44 * S)], fill=(230, 110, 40, 255), width=S * 4); d.ellipse([208 * S, 54 * S, 220 * S, 66 * S], fill=CON3, outline=OUT, width=S)
    elif kind == 'airstrip':      # piste d'aviation : bande, axe, seuils, tour, manche à air
        im, d = canvas(480, 144); box(d, 6, 28, 474, 116, (74, 77, 76, 255), r=6); box(d, 14, 36, 466, 108, (92, 95, 93, 255), r=3, w=1.2)
        for x in range(60, 430, 44): d.rectangle([x * S, 70 * S, (x + 24) * S, 74 * S], fill=(236, 232, 214, 255))
        for y in range(42, 104, 10): d.rectangle([22 * S, y * S, 44 * S, (y + 5) * S], fill=(236, 232, 214, 255)); d.rectangle([436 * S, y * S, 458 * S, (y + 5) * S], fill=(236, 232, 214, 255))
        for x in range(20, 470, 30): d.ellipse([x * S, 30 * S, (x + 5) * S, 35 * S], fill=(240, 200, 70, 255)); d.ellipse([x * S, 109 * S, (x + 5) * S, 114 * S], fill=(240, 200, 70, 255))
        box(d, 206, 2, 274, 34, CON2, r=3); box(d, 214, 6, 266, 28, CON3, r=2); d.rectangle([214 * S, 6 * S, 266 * S, 12 * S], fill=t); d.rectangle([214 * S, 6 * S, 266 * S, 12 * S], outline=OUT, width=S)
        box(d, 232, 14, 248, 26, (60, 90, 110, 255), r=6, w=1.4); d.line([(262 * S, 8 * S), (262 * S, -4 * S)], fill=OUT, width=S * 2); hazard(d, 6, 118, 120, 124); hazard(d, 360, 118, 474, 124)
        box(d, 300, 6, 340, 30, ROOF, r=2); box(d, 346, 6, 386, 30, ROOF, r=2)
    else:                         # casemate : béton à pans coupés, créneau, sacs de sable
        im, d = canvas(110, 110); pts = [(30, 8), (80, 8), (102, 30), (102, 80), (80, 102), (30, 102), (8, 80), (8, 30)]
        d.polygon([(x * S, y * S) for x, y in pts], fill=CON2, outline=OUT); d.line([(x * S, y * S) for x, y in pts + pts[:1]], fill=OUT, width=int(S * 2.4), joint='curve')
        pt2 = [(36, 20), (74, 20), (90, 36), (90, 74), (74, 90), (36, 90), (20, 74), (20, 36)]; d.polygon([(x * S, y * S) for x, y in pt2], fill=CON, outline=OUT); d.line([(x * S, y * S) for x, y in pt2 + pt2[:1]], fill=OUT, width=int(S * 1.4))
        box(d, 38, 84, 72, 94, (30, 30, 30, 255), r=2, w=1.4); d.rectangle([44 * S, 92 * S, 66 * S, 106 * S], fill=(54, 56, 58, 255)); d.rectangle([44 * S, 92 * S, 66 * S, 106 * S], outline=OUT, width=S)
        d.ellipse([42 * S, 42 * S, 68 * S, 68 * S], fill=t, outline=OUT, width=int(S * 1.6)); d.ellipse([50 * S, 50 * S, 60 * S, 60 * S], fill=CON3, outline=OUT, width=S)
        for (x, y) in [(2, 86), (88, 86)]: box(d, x, y, x + 20, y + 14, SAND, r=5, w=1.6)
    return im.resize((im.width // S, im.height // S), Image.LANCZOS)

if __name__ == '__main__':
    n = 0
    for red in (False, True):
        sub = 'red' if red else ''
        for k in ('west', 'east', 'orient', 'equator'): infantry(k, red).save(os.path.join(ROOT, sub, 'inf_%s.png' % k)); n += 1
        for k in ('barracks', 'vfactory', 'heliport', 'airstrip', 'pillbox'): building(k, red).save(os.path.join(ROOT, sub, k + '.png')); n += 1
    print(n, 'modèles écrits')
