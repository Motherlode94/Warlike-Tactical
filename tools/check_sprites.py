#!/usr/bin/env python3
"""Garde-fou : les modèles (extraits ou composés, bleus et rouges) ne doivent pas changer sans qu'on le veuille.
Usage : python3 tools/check_sprites.py           compare aux empreintes enregistrées (code de sortie 1 si écart)
        python3 tools/check_sprites.py --update  enregistre l'état courant comme référence"""
import hashlib, json, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'rts')
REF = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sprites.sha1.json')
def scan():
    out = {}
    for sub in ('', 'red'):
        d = os.path.join(ROOT, sub)
        for n in sorted(os.listdir(d)):
            if n.endswith('.png'): out[(sub + '/' if sub else '') + n] = hashlib.sha1(open(os.path.join(d, n), 'rb').read()).hexdigest()
    return out
cur = scan()
if '--update' in sys.argv:
    json.dump(cur, open(REF, 'w'), indent=0, sort_keys=True); print(len(cur), 'empreintes enregistrées'); sys.exit(0)
ref = json.load(open(REF)) if os.path.exists(REF) else {}
changed = [k for k in cur if k in ref and ref[k] != cur[k]]; new = [k for k in cur if k not in ref]; gone = [k for k in ref if k not in cur]
for label, lst in (('MODIFIÉ', changed), ('NOUVEAU', new), ('MANQUANT', gone)):
    for k in lst: print(label, k)
print(len(cur), 'modèles,', len(changed), 'modifiés,', len(new), 'nouveaux,', len(gone), 'manquants')
sys.exit(1 if changed or new or gone else 0)
