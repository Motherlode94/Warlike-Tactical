#!/usr/bin/env python3
"""Repère un commentaire // qui avale du code sur la même ligne (erreur déjà commise quatre fois)."""
import re, sys, glob
bad = 0
for f in sorted(glob.glob('js/*.js')) + ['tests/scenarios.js']:
    for n, line in enumerate(open(f, encoding='utf-8'), 1):
        s = re.sub(r"'(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|`(?:\\.|[^`\\])*`", "''", line)   # sans les chaînes
        i = s.find('//')
        if i < 0: continue
        c = s[i + 2:].rstrip()
        if re.search(r"[;}]\s*$", c) and not re.search(r" ;$|numéro}$", c) or re.search(r"\b(if|for|while|const|let|return)\b ?\(?.*[;{]", c) or re.search(r"[\w.\]]+ [-+*]?= [^;]+;", c):
            bad += 1; print('%s:%d  %s' % (f, n, c[:110]))
print('%d ligne(s) suspecte(s)' % bad); sys.exit(1 if bad else 0)
