#!/usr/bin/env python3
"""Reference results for the skin AGE reading's rating (1.10.0-alpha.75, Phase 16): what the workbook says for a
reading at an age (Profile Input!G124, the word; Glycation Pathway!B73, usual for your age; Glycation Pathway!D20,
stage 4's word).

Needs LibreOffice (soffice) and openpyxl. For each case it sets Example C's age (Example Profiles!F5) and skin reading
(Example Profiles!F124) in a temporary copy, selects Example C (Profile Input!B3), recalculates the copy in LibreOffice
and writes tests/fixtures/signals/skin-golden.json. The workbook itself is never changed; the cases are made up.

Usage: python3 -I scripts/skin-golden.py <workbook.xlsx> <recalc.py> <out.json>
"""
import json, os, subprocess, sys, tempfile
import openpyxl

WB, RECALC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
EXAMPLE = 'Example C: age 52, raised blood sugar and blood pressure'
CASES = [
    (52, 2.4), (52, 2.1), (52, 3.2), (52, 1.5), (52, 2.36), (18, 1.2), (30, 2.2), (41, 1.0),
    (61, 2.9), (70, 3.5), (17, 1.3), (71, 2.5), (85, 3.0),
]
out = {'workbook': os.path.basename(WB), 'example': EXAMPLE, 'cases': []}
with tempfile.TemporaryDirectory() as tmp:
    for k, (age, value) in enumerate(CASES):
        wb = openpyxl.load_workbook(WB)
        wb['Profile Input']['B3'] = EXAMPLE
        wb['Example Profiles']['F5'] = age
        wb['Example Profiles']['F124'] = value
        path = os.path.join(tmp, f'case{k}.xlsx')
        wb.save(path)
        res = subprocess.run([sys.executable, RECALC, path, '300'], capture_output=True, text=True)
        info = json.loads(res.stdout or '{}')
        if info.get('status') not in ('success', 'errors_found'):
            sys.exit(f'recalc failed: {res.stdout} {res.stderr}')
        v = openpyxl.load_workbook(path, read_only=True, data_only=True)
        pi, gp = v['Profile Input'], v['Glycation Pathway']
        out['cases'].append({'age': age, 'value': value, 'word': pi['G124'].value, 'usual': gp['B73'].value, 'stage4': gp['D20'].value})
        print(age, value, pi['G124'].value, '|', gp['B73'].value, '|', gp['D20'].value, file=sys.stderr)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(out, open(OUT, 'w'), indent=1)
print(f'{len(out["cases"])} cases written to {OUT}')
