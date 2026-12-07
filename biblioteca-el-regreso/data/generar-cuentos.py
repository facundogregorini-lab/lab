# Genera data/cuentos.js a partir de data/resumenes/*.json. Correr desde biblioteca-el-regreso/: python3 data/generar-cuentos.py
import json, glob, os
TIPO = {'cuentos': 'Cuento', 'relatos': 'Relato', 'fábulas': 'Fábula', 'cantos': 'Canto', 'capitulos': 'Capítulo', 'partes': 'Parte'}
idx, tipo = {}, {}
for f in sorted(glob.glob('data/resumenes/*.json')):
    d = json.load(open(f))
    if 'partes' in d:
        k = os.path.basename(f)[:-5]
        idx[k] = [p['t'] for p in d['partes']['lista']]
        tipo[k] = TIPO.get(d['partes']['tipo'], 'Parte')
out = ('// Generado desde data/resumenes/*.json (los cuentos, relatos y cantos de cada libro), para el buscador.\n'
       '// Se vuelve a generar con: python3 data/generar-cuentos.py\n'
       'BIBLIO.cuentos = ' + json.dumps(idx, ensure_ascii=False) + ';\n'
       'BIBLIO.cuentosTipo = ' + json.dumps(tipo, ensure_ascii=False) + ';\n')
open('data/cuentos.js', 'w').write(out)
print(len(idx), sum(map(len, idx.values())))
