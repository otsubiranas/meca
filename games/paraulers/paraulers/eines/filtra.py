#!/usr/bin/env python3
"""Genera paraules.txt i paraules.js sense les paraules de paraulotes.txt.

Ús:  python3 filtra.py index.dic index.aff totes.txt
  - index.dic / index.aff: diccionari hunspell de Softcatalà (paquet npm dictionary-ca)
  - totes.txt: llista de formes vàlides (una per línia), sense filtrar. Es genera així:
      unmunch index.dic index.aff | grep -E "^[a-zàèéíïòóúüç·]{2,22}$" | sort -u > formes.txt
      LC_ALL=C.UTF-8 hunspell -i utf-8 -d index -G < formes.txt | sort -u > totes.txt
    (unmunch genera algunes formes falses; hunspell -G només deixa les correctes)
Necessita l'eina `unmunch` (paquet hunspell-tools).
"""
import json, re, subprocess, sys, tempfile, os
dic, aff, totes = sys.argv[1:4]
aqui = os.path.dirname(os.path.abspath(__file__))
llista = [l.strip() for l in open(os.path.join(aqui, 'paraulotes.txt'), encoding='utf-8') if l.strip() and not l.startswith('#')]
lemes = {l for l in llista if not l.startswith('re:')}
regexes = [re.compile(l[3:]) for l in llista if l.startswith('re:')]
linies = [l for l in open(dic, encoding='utf-8').read().split('\n')[1:] if l.split('/')[0] in lemes]
with tempfile.NamedTemporaryFile('w', suffix='.dic', delete=False, encoding='utf-8') as f:
    f.write(f'{len(linies)}\n' + '\n'.join(linies) + '\n')
out = subprocess.run(['unmunch', f.name, aff], capture_output=True, text=True, encoding='utf-8').stdout
os.unlink(f.name)
valida = re.compile(r'^[a-zàèéíïòóúüç·]{2,22}$')
prohibides = {w for w in out.split('\n') if valida.match(w)} | lemes
paraules = sorted(w for w in open(totes, encoding='utf-8').read().split('\n') if w and w not in prohibides and not any(r.match(w) for r in regexes))
fc, prev = [], ''
for w in paraules:
    p = 0
    while p < min(len(prev), len(w), 35) and prev[p] == w[p]: p += 1
    fc.append(chr(48 + p) + w[p:]); prev = w
txt = '\n'.join(fc)
arrel = os.path.dirname(aqui)
open(os.path.join(arrel, 'paraules.txt'), 'w', encoding='utf-8').write(txt)
open(os.path.join(arrel, 'paraules.js'), 'w', encoding='utf-8').write('window.PARAULES_FC=' + json.dumps(txt, ensure_ascii=False) + ';\n')
print(f'{len(lemes)} lemes, {len(prohibides)} formes prohibides, {len(paraules)} paraules finals')
