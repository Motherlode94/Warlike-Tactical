#!/usr/bin/env python3
"""Lance la suite de non-régression (tests/scenarios.js) dans un Chrome sans écran.
Usage : python3 tools/run_tests.py [--chrome /chemin/vers/chrome] [--port 8767]
Sert le dépôt en local, ouvre index.html?test&headless, affiche chaque scénario ; code de sortie 1 au moindre échec."""
import argparse, functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--chrome', default=os.environ.get('CHROME', '/usr/bin/google-chrome')); ap.add_argument('--port', type=int, default=8767)
a = ap.parse_args(); root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *x): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', a.port), functools.partial(Quiet, directory=root)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=a.chrome if os.path.exists(a.chrome) else None, args=['--no-sandbox']); pg = b.new_page(viewport={'width': 1400, 'height': 850})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:%d/index.html?test&headless' % a.port); pg.wait_for_function('window.__wtReady === true', timeout=60000)
    res = pg.evaluate('WT.runAll()'); b.close()
srv.shutdown(); bad = 0
import subprocess
if subprocess.call([sys.executable, os.path.join(root, 'tools', 'check_comments.py')], cwd=root): bad += 1
import glob, shutil
if shutil.which('node'):
    for f in sorted(glob.glob(os.path.join(root, 'js', '*.js'))):
        if subprocess.call(['node', '--check', f]): bad += 1; print('ERREUR DE SYNTAXE :', f)   # un commentaire qui avale du code fait échouer la suite
for r in res:
    print(('OK   ' if r['ok'] else 'ECHEC') + ' ' + r['id'] + (' [reproductible]' if r['repro'] else '') + ' : ' + r['detail']); bad += 0 if r['ok'] else 1
for e in errs: print('ERREUR PAGE :', e)
print('%d/%d scénarios réussis' % (len(res) - bad, len(res))); sys.exit(1 if bad or errs else 0)
