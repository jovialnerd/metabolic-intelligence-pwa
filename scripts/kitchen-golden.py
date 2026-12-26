#!/usr/bin/env python3
"""Reference results for the cooking-method choice (1.10.0-alpha.74, Phase 15): what Excel gives a food's day amounts
when its method is changed in Ingredient Master's "Preparation (choose)" (column Z).

Needs LibreOffice (soffice) and openpyxl. In a temporary copy of the workbook it sets every food that has more than one
Composition per g row to each of its other methods in turn (one copy per round: round k gives each food its k-th other
method), recalculates the copy in LibreOffice, and writes tests/fixtures/kitchen/golden.json with each food's daily
amount and Ingredient Master's 61 per-day nutrient columns for that method. The workbook itself is never changed.

Usage: python3 -I scripts/kitchen-golden.py <workbook.xlsx> <recalc.py> <out.json>
"""
import json, os, re, subprocess, sys, tempfile
import openpyxl

WB, RECALC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]


def slug(t):
    import unicodedata
    t = unicodedata.normalize('NFKD', t.lower())
    t = ''.join(c for c in t if not unicodedata.combining(c))
    return re.sub(r'^_|_$', '', re.sub(r'[^a-z0-9]+', '_', t))


src = openpyxl.load_workbook(WB, read_only=True, data_only=True)
cp = src['Composition per g']
methods = {}
for r in cp.iter_rows(min_row=5, values_only=True):
    if r[0] and re.match(r'^I\d+$', str(r[0])):
        methods.setdefault(r[0], []).append(r[2])
multi = {k: v for k, v in methods.items() if len(v) > 1}

im = src['Ingredient Master']
hdr = [c.value for c in next(im.iter_rows(min_row=4, max_row=4))]
col = {h: i for i, h in enumerate(hdr) if h}
Z = col['Preparation (choose)']
DOSE = col['Daily amount (g/day)']
cph = [c.value for c in next(cp.iter_rows(min_row=4, max_row=4))]
nut = []
for h in cph:
    m = re.match(r'^(.*)\s\(([^()]+)/g\)$', str(h or ''))
    if m:
        nut.append((slug(m.group(1)), f'{m.group(1)} ({m.group(2)})'))
nut_col = {nid: col[label] for nid, label in nut if label in col}
assert len(nut_col) == 61, len(nut_col)
rows = {}
for k, r in enumerate(im.iter_rows(min_row=5, values_only=True), start=5):
    if r[0] in multi:
        rows[r[0]] = (k, r[Z])
src.close()

out = {'workbook': os.path.basename(WB), 'results': []}
rounds = max(len(v) for v in multi.values()) - 1
with tempfile.TemporaryDirectory() as tmp:
    for k in range(rounds):
        wb = openpyxl.load_workbook(WB)
        ws = wb['Ingredient Master']
        picked = {}
        for fid, ms in multi.items():
            others = [m for m in ms if m != rows[fid][1]]
            if k < len(others):
                ws.cell(rows[fid][0], Z + 1).value = others[k]
                picked[fid] = others[k]
        path = os.path.join(tmp, f'round{k}.xlsx')
        wb.save(path)
        res = subprocess.run([sys.executable, RECALC, path, '300'], capture_output=True, text=True)
        info = json.loads(res.stdout or '{}')
        if info.get('status') not in ('success', 'errors_found'):
            sys.exit(f'recalc failed: {res.stdout} {res.stderr}')
        v = openpyxl.load_workbook(path, read_only=True, data_only=True)['Ingredient Master']
        vals = {r[0]: r for r in v.iter_rows(min_row=5, values_only=True) if r[0] in picked}
        for fid, m in sorted(picked.items()):
            r = vals[fid]
            out['results'].append({'id': fid, 'preparation': m, 'doseG': r[DOSE], 'perDay': {nid: r[c] for nid, c in nut_col.items() if isinstance(r[c], (int, float)) and r[c] != 0}})
        print(f'round {k}: {len(picked)} foods', file=sys.stderr)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(out, open(OUT, 'w'), indent=1, sort_keys=True)
print(f'{len(out["results"])} method results written to {OUT}')
