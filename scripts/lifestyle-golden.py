#!/usr/bin/env python3
"""Reference results for the lifestyle engine (phase 1 parity), one file per example person.

Needs LibreOffice (soffice) and openpyxl, so it runs on a machine that has them, not in the app's build.
For each example A-E it sets Profile Input!B3, recalculates the whole workbook in LibreOffice, and writes
tests/fixtures/lifestyle/golden-<X>.json with the example's inputs and every value the TypeScript engine
must reproduce. The examples are invented people from the workbook; no personal data is involved.

Usage: python3 -I scripts/lifestyle-golden.py <workbook.xlsx> <recalc.py> <out-dir>
"""
import json, os, shutil, subprocess, sys, tempfile
import openpyxl

WB, RECALC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
EXAMPLES = {
    'A': 'Example A: age 15, volleyball player',
    'B': 'Example B: age 34, desk job',
    'C': 'Example C: age 52, raised blood sugar and blood pressure',
    'D': 'Example D: age 58, masters athlete',
    'E': 'Example E: age 74, low muscle and a fall',
}

# Variants (workbook v04 on): an example with the short check-in answered, so the mood and loneliness rules (R5, X1,
# X3) are tested on PHQ-2, GAD-2 and the ONS question. Set in a temporary copy of Example Profiles; the workbook is
# never changed. Rows 121-123 of Example Profiles are PHQ-2, GAD-2 and the ONS question.
VARIANTS = {
    'F': ('C', {121: 4, 122: 1, 123: 1}),
    'G': ('B', {121: 2, 122: 5, 123: 2}),
}
EX_COL = {'A': 4, 'B': 5, 'C': 6, 'D': 7, 'E': 8}

def num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None

def run(letter, name, tmp, extra=None):
    path = os.path.join(tmp, f'ex_{letter}.xlsx')
    wb = openpyxl.load_workbook(WB)
    wb['Profile Input']['B3'] = name
    if extra:
        base, cells = extra
        ep = wb['Example Profiles']
        for r, v in cells.items():
            assert ep.cell(r, 2).value and ep.cell(r, 2).value == wb['Profile Input'].cell(r, 2).value, f'Example Profiles row {r}'
            ep.cell(r, EX_COL[base]).value = v
    wb.save(path)
    res = subprocess.run([sys.executable, RECALC, path, '240'], capture_output=True, text=True, timeout=400)
    rep = json.loads(res.stdout[res.stdout.index('{'):])
    if rep.get('status') != 'success' or rep.get('total_errors'):
        raise SystemExit(f'{letter}: recalculation failed: {rep}')
    v = openpyxl.load_workbook(path, data_only=True)
    pi, pc, en, pr, lx = v['Profile Input'], v['Profile Cut-offs'], v['Lifestyle Engine'], v['Lifestyle Priorities'], v['Lifestyle x Categories']
    # inputs run to the last row of Profile Cut-offs (row 120 in v03, 124 from v04: the short check-in and the skin reading)
    last = max(r for r in range(47, pc.max_row + 1) if pc.cell(r, 1).value)
    ids = {r: pc.cell(r, 1).value for r in range(47, last + 1)}
    cats = [int(str(lx.cell(4, c).value).split(' ')[0]) for c in range(6, 39)]
    inputs = {
        'age': num(pi['E5'].value),
        'goals': [pi['E6'].value, pi['E7'].value],
        'flags': {pi.cell(r, 2).value: pi.cell(r, 5).value for r in range(8, 34)},
        'values': {ids[r]: num(pi.cell(r, 5).value) for r in ids if num(pi.cell(r, 5).value) is not None},
    }
    exp = {
        'scores': {ids[r]: num(pc.cell(r, 30).value) for r in ids},
        'derivedFlags': {pi.cell(r, 2).value: pi.cell(r, 5).value for r in range(34, 47)},
        'categories': {str(cats[i]): {'worst': num(en.cell(6, 25 + i).value), 'need': num(en.cell(5, 25 + i).value)} for i in range(33)},
        'actions': {},
        'top': [pr.cell(r, 11).value for r in range(26, 41) if pr.cell(r, 11).value],
        'aims': {pr.cell(44, c).value: [pr.cell(r, c).value for r in range(45, 51)] for c in (2, 3, 5, 6, 7)},
        'categoryTop': {str(pr.cell(r, 1).value): [pr.cell(r, c).value for c in (6, 7, 8)] for r in range(55, 88)},
        'categoryStatus': {str(pr.cell(r, 1).value): pr.cell(r, 3).value for r in range(55, 88)},
        'clinician': [pr.cell(r, 2).value for r in range(12, 20) if pr.cell(r, 2).value],
        'blocked': [pr.cell(r, 2).value for r in range(92, 112) if pr.cell(r, 2).value not in (None, '', 'None')],
        'dataCount': pr['C6'].value,
        # section 7 (v04 on): blood sugar (28a) and AGE exposure (28b); status, three steps and, for 28b, the food line
        'glycation': [{'part': pr.cell(r, 1).value, 'status': pr.cell(r, 3).value, 'steps': [pr.cell(r, c).value for c in (6, 7, 8)], 'food': pr.cell(r, 9).value}
                      for r in range(1, pr.max_row + 1) if pr.cell(r, 1).value in ('28a', '28b')],
    }
    for r in range(7, 60):
        a = en.cell(r, 1).value
        exp['actions'][a] = {
            'role': num(en.cell(r, 4).value), 'worst': num(en.cell(r, 7).value), 'status': en.cell(r, 8).value,
            'gap': num(en.cell(r, 9).value), 'blocks': num(en.cell(r, 10).value), 'clinician': num(en.cell(r, 11).value),
            'adapt': num(en.cell(r, 12).value), 'gate': num(en.cell(r, 13).value), 'six': num(en.cell(r, 14).value),
            'down': num(en.cell(r, 15).value), 'raw': num(en.cell(r, 16).value), 'rank': en.cell(r, 19).value,
            'aims': [num(en.cell(r, c).value) for c in range(20, 25)],
            'inCat': {str(cats[i]): num(en.cell(r, 58 + i).value) for i in range(33)},
            'care': en.cell(r, 92).value, 'helps': en.cell(r, 93).value, 'target': en.cell(r, 94).value,
        }
    return {'example': name + (f' + short check-in {extra[1]}' if extra else ''), 'workbook': os.path.basename(WB), 'inputs': inputs, 'expected': exp}

os.makedirs(OUT, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    todo = [(l, n, None) for l, n in EXAMPLES.items()] + [(l, EXAMPLES[b], (b, c)) for l, (b, c) in VARIANTS.items()]
    only = os.environ.get('ONLY')
    for letter, name, extra in todo:
        if only and letter not in only:
            continue
        data = run(letter, name, tmp, extra)
        with open(os.path.join(OUT, f'golden-{letter}.json'), 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1, sort_keys=True)
            f.write('\n')
        print(letter, 'top 3:', data['expected']['top'][:3], 'blocked:', len(data['expected']['blocked']))
