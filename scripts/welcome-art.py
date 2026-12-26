"""The welcome's pictures and numbers (Phase 18, boards 183–185; Nova, 26 December; 1.10.0-alpha.77).

Writes src/screens/welcome/art.json (the four pictures, screen 1 once per capacity, and the two strips the 3D map
wears) and src/screens/welcome/numbers.json, both from the data pack that public/data/pack.json points to, so the
welcome says what the pack holds. Run it after a new pack: python3 scripts/welcome-art.py (tests/unit/welcome.test.ts
fails until then). Screen 1 starts from the drawn maps of 1.10.0-alpha.31 (scripts/welcome/w1-base.json), with You
added above and the studies below; the drawing vocabulary is theirs: navy, cyan systems, gold for what is lit, labels
with a navy halo, lines that draw in and a slow light.
"""
import json, math, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PTR = json.load(open(os.path.join(ROOT, 'public/data/pack.json')))
P = json.load(open(os.path.join(ROOT, 'public/data', PTR['file'])))
C = P['counts']
SCREENED, QUAL, ITEMS = C['ledgerScreened'], C['ledgerQualifying'], C['ingredients']
TYPES = C['types']
CATS, MARKERS = C['categories'], C['markers']
f = lambda n: f'{n:,}'
HALO = 'stroke="#0b1626" stroke-width="4" stroke-linejoin="round" paint-order="stroke"'
ICON = {
    'person': 'M12 12a4 4 0 1 0 0-8a4 4 0 1 0 0 8zM4 21a8 8 0 0 1 16 0',
    'bolt': 'M13 2 4 14h7l-1 8 9-12h-7z',
    'sleep': 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
    'food': 'M3 11h18a9 9 0 0 1-18 0zM8 7c0-1 1-2 1-3M12 7c0-1 1-2 1-3M16 7c0-1 1-2 1-3',
    'pill': 'M8.5 15.5l7-7a3.5 3.5 0 0 0-5-5l-7 7a3.5 3.5 0 0 0 5 5zM7 7l5 5',
    'load': 'M4 19h16M6 19V11M10 19V7M14 19v-9M18 19V5',
    'check': 'M5 12.5l4.5 4.5L19 7',
    'clock': 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 7v5l3 2',
    'plan': 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4',
    'lock': 'M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    'leaf': 'M5 19c0-8 6-14 15-14 0 9-6 15-14 15M5 19l7-7',
    'cap': 'M12 4 2 9l10 5 10-5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5',
    'flask': 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3',
}
def ico(k, x, y, s=.58, col='#dffbff', w=2.2):
    return (f'<g transform="translate({x - 12 * s:.1f} {y - 12 * s:.1f}) scale({s})" color="{col}"><svg aria-hidden="true" width="24" height="24" '
            f'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"><path d="{ICON[k]}"/></svg></g>')
def sec(x, y, t, anchor='middle'):
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" fill="#8fa3ba" font-size="11" font-weight="600" letter-spacing="1.3" {HALO}>{t}</text>'
def txt(x, y, lines, size=10.5, fill='#9bb0c4', w=400, anchor='middle', lh=12):
    if isinstance(lines, str): lines = [lines]
    sp = ''.join(f'<tspan x="{x}" dy="{0 if i == 0 else lh}">{l}</tspan>' for i, l in enumerate(lines))
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" fill="{fill}" font-size="{size}" font-weight="{w}" {HALO}>{sp}</text>'
class Art:
    def __init__(s, w=390, h=330):
        s.w, s.h, s.parts, s.links, s.pul, s.k = w, h, [], [], [], 0
    def link(s, d, col='#5ee0ec', op=.45, delay=None):
        s.k += 1
        dl = delay if delay is not None else .3 + .12 * s.k
        s.links.append(f'<path class="w-glow w-draw" pathLength="100" style="animation-delay:{dl:.2f}s" d="{d}" stroke="{col}"/>'
                       f'<path class="w-core w-draw" pathLength="100" style="animation-delay:{dl:.2f}s" d="{d}" stroke="{col}" stroke-opacity="{op}"/>')
    def base(s, d):
        s.links.append(f'<path class="w-base" d="{d}"/>')
    def pulse(s, d, at):
        s.pul.append(f'<path class="wpulse wpulse--wide" pathLength="100" style="animation-delay:{at:.1f}s" d="{d}"/><path class="wpulse" pathLength="100" style="animation-delay:{at:.1f}s" d="{d}"/>')
    def add(s, x, delay=.1):
        s.parts.append(f'<g class="w-in" style="animation-delay:{delay:.2f}s">{x}</g>')
    def teal(s, x, y, k, label=None, r=11, delay=.1, ly=None):
        g = f'<circle cx="{x}" cy="{y}" r="{r + 5}" fill="url(#cg)"/><circle cx="{x}" cy="{y}" r="{r}" fill="#1f6d78" stroke="#5ee0ec" stroke-width="1.6"/>' + (ico(k, x, y) if k else '')
        if label: g += txt(x, ly or y + r + 16, label, fill='#cbd5e1', size=11)
        s.add(g, delay)
    def gold(s, x, y, k, label=None, r=16, above=True, delay=.1, big=True):
        g = (f'<circle class="w-ring" cx="{x}" cy="{y}" r="{r + 1}" fill="none" stroke="#f5b342" stroke-width="1.6"/><circle cx="{x}" cy="{y}" r="{r * 1.9:.0f}" fill="url(#w1aura)"/>'
             f'<circle cx="{x}" cy="{y}" r="{r}" fill="rgba(245,179,66,.18)" stroke="#f5b342" stroke-width="2.4"/>' + (ico(k, x, y, .75 * r / 16, '#ffd580', 1.9) if k else ''))
        if label: g += txt(x, y - r - 10 if above else y + r + 17, label, size=13 if big else 11.5, fill='#fff', w=700)
        s.add(g, delay)
    def dim(s, x, y, label=None, r=9.5, delay=.1, ly=None):
        g = f'<circle cx="{x}" cy="{y}" r="{r}" fill="#101b29" stroke="rgba(120,150,180,.5)" stroke-width="1.2"/>'
        if label: g += txt(x, ly or y + r + 16, label)
        s.add(g, delay)
    def cat(s, x, y, label, delay=.1):
        g = f'<circle cx="{x}" cy="{y}" r="7" fill="#2a2416" stroke="#f2b13c" stroke-width="1.5"/>' + txt(x, y + 21, label, size=10.5, fill='#cbd5e1')
        s.add(g, delay)
    def svg(s, label):
        defs = ('<defs><radialGradient id="gg"><stop offset="0" stop-color="#f2b13c" stop-opacity=".55"/><stop offset="1" stop-color="#f2b13c" stop-opacity="0"/></radialGradient>'
                '<radialGradient id="cg"><stop offset="0" stop-color="#5ee0ec" stop-opacity=".45"/><stop offset="1" stop-color="#5ee0ec" stop-opacity="0"/></radialGradient>'
                '<radialGradient id="w1aura"><stop offset="0" stop-color="#f5b342" stop-opacity=".42"/><stop offset="1" stop-color="#f5b342" stop-opacity="0"/></radialGradient></defs>')
        rings = ''.join(f'<circle cx="195" cy="{s.h / 2:.0f}" r="{r}" fill="none" stroke="#5ee0ec" stroke-opacity=".06"/>' for r in (60, 120, 180, 240, 300))
        return (f'<svg class="wl__pic wanim" viewBox="0 0 {s.w} {s.h}" role="img" aria-label="{label}">{defs}{rings}<g>{"".join(s.links)}</g>'
                f'<g class="wpulses">{"".join(s.pul)}</g>{"".join(s.parts)}</svg>')
curve = lambda x1, y1, x2, y2: f'M{x1} {y1}C{x1} {(y1 + y2) / 2:.1f} {x2} {(y1 + y2) / 2:.1f} {x2} {y2}'

# 1 · the promise: You, then the capacity map of alpha.31, then the studies beneath
BASE = json.load(open(os.path.join(ROOT, 'scripts/welcome/w1-base.json')))['w1']
DY, YOU_Y = 56, 30
def w1(cap):
    old = BASE[cap]
    head = re.match(r'<svg[^>]*>', old).group(0)
    inner = old[len(head):-len('</svg>')]
    cx = float(re.search(r'w-cap--on.*?cx="([0-9.]+)"', old).group(1))
    caps = [30, 92, 154, 216, 278, 340]
    a = Art(390, 320 + DY + 42)
    for x in caps:
        if x != cx: a.base(curve(195, YOU_Y + 14, x, 70 + DY - 10))
    a.link(curve(195, YOU_Y + 14, cx, 70 + DY - 17), '#f5b342', .55, .2)
    a.pulse(curve(cx, 70 + DY - 17, 195, YOU_Y + 14), 6)
    a.gold(195, YOU_Y, 'person', None, r=13, delay=0)
    a.add(txt(222, YOU_Y + 4, 'You', size=13, fill='#fff', w=700, anchor='start'), 0)
    yb = 320 + DY + 12
    a.add(''.join(f'<circle cx="{14 + i * 9.1:.1f}" cy="{yb}" r="1.9" fill="#f2b13c" fill-opacity="{.35 + .5 * ((i * 7) % 5 == 0)}"/>' for i in range(40)), .5)
    a.add(sec(195, yb + 20, f'{f(QUAL)} QUALIFYING STUDIES'), .6)
    label = re.search(r'aria-label="([^"]*)"', head).group(1)
    svg = a.svg('')
    # the base map, moved down under You, keeps its own buttons, links and light
    out = svg.replace('<svg class="wl__pic wanim"', '<svg class="wl__pic w1 wanim"', 1).replace('role="img" aria-label=""', f'role="group" aria-label="{label}"', 1)
    defs_old = re.search(r'<defs>.*?</defs>', inner, re.S).group(0)
    body_old = inner.replace(defs_old, '', 1)
    out = out.replace('</defs>', defs_old[len('<defs>'):-len('</defs>')] + '</defs>', 1)
    return out[:-len('</svg>')] + f'<g transform="translate(0 {DY})">{body_old}</g></svg>'

def strips():
    """The 3D map's two strips: You above its capacity buttons, the studies below its scene."""
    a = Art(390, 46)
    for x in (40, 117, 195, 273, 350): a.base(curve(195, 28, x, 46))
    a.gold(195, 18, 'person', None, r=11, delay=0)
    a.add(txt(216, 22, 'You', size=13, fill='#fff', w=700, anchor='start'), 0)
    top = a.svg('').replace('role="img" aria-label=""', 'aria-hidden="true"', 1).replace('class="wl__pic wanim"', 'class="w3d__you wanim"', 1)
    b = Art(390, 34)
    b.add(''.join(f'<circle cx="{14 + i * 9.1:.1f}" cy="8" r="1.9" fill="#f2b13c" fill-opacity="{.35 + .5 * ((i * 7) % 5 == 0)}"/>' for i in range(40)), .2)
    b.add(sec(195, 28, f'{f(QUAL)} QUALIFYING STUDIES'), .3)
    bot = b.svg('').replace('role="img" aria-label=""', 'aria-hidden="true"', 1).replace('class="wl__pic wanim"', 'class="w3d__studies wanim"', 1)
    return top, bot

# 2 · trust: the funnel
def w2():
    a = Art(390, 352)
    import random
    random.seed(4)
    dots = ''.join(f'<circle cx="{random.uniform(18, 372):.1f}" cy="{random.uniform(40, 82):.1f}" r="1.6" fill="#8fa3ba" fill-opacity="{random.uniform(.25, .6):.2f}"/>' for _ in range(260))
    a.add(dots, .05)
    a.add(sec(195, 22, f'{f(SCREENED)} STUDIES SCREENED'), 0)
    a.base('M18 92 C80 110 110 118 120 132'); a.base('M372 92 C310 110 280 118 270 132')
    q = ''.join(f'<circle cx="{random.uniform(112, 278):.1f}" cy="{random.uniform(146, 176):.1f}" r="1.9" fill="#5ee0ec" fill-opacity="{random.uniform(.45, .95):.2f}"/>' for _ in range(110))
    a.add(q, .35)
    a.add(sec(195, 196, f'{f(QUAL)} QUALIFY'), .4)
    ws = [6.3 * len(t) + 20 for t in ('2024–2026', 'Independent of industry', '5+ for a Keep')]
    x0 = 195 - (sum(ws) + 16) / 2
    pills = []
    for t, wv in zip(('2024–2026', 'Independent of industry', '5+ for a Keep'), ws):
        pills.append((t, x0 + wv / 2)); x0 += wv + 8
    for t, x in pills:
        wpx = 6.3 * len(t) + 20
        a.add(f'<rect x="{x - wpx / 2:.1f}" y="104" width="{wpx:.1f}" height="22" rx="11" fill="#0f2233" stroke="#5ee0ec" stroke-opacity=".55"/>'
              f'<text x="{x}" y="119" text-anchor="middle" fill="#dffbff" font-size="11" font-weight="600">{t}</text>', .25)
    groups = [('Foods', TYPES['Food'], 'food', 60), ('Food powders', TYPES['Food powder'], 'leaf', 150), ('Supplements', TYPES['Supplement'], 'pill', 240), ('Practices', TYPES['Practice'], 'clock', 330)]
    for _, _, _, x in groups: a.link(curve(195, 232, x, 246), '#f5b342', .4)
    for name, n, k, x in groups:
        a.add(f'<circle cx="{x}" cy="262" r="26" fill="url(#w1aura)"/><circle cx="{x}" cy="262" r="15" fill="rgba(245,179,66,.18)" stroke="#f5b342" stroke-width="2"/>' + ico(k, x, 262, .62, '#ffd580', 1.9)
              + txt(x, 296, name, size=11, fill='#fff', w=600) + txt(x, 311, f'{n}', size=12, fill='#ffd580', w=700), .55)
    a.add(sec(195, 222, f'{ITEMS} GRADED'), .5)
    grades = ''.join(f'<rect x="{126 + i * 36}" y="324" width="28" height="20" rx="6" fill="#16283b" stroke="#3b5577"/><text x="{140 + i * 36}" y="338" text-anchor="middle" fill="#cbd5e1" font-size="11.5" font-weight="700">{g}</text>' for i, g in enumerate('ABCD'))
    a.add(grades, .7)
    for x in (18, 372): pass
    a.pulse('M195 84V140', 3); a.pulse(curve(195, 232, 60, 246), 14); a.pulse(curve(195, 232, 240, 246), 26)
    return a.svg(f'{f(SCREENED)} studies screened; {f(QUAL)} qualify: published 2024 to 2026, independent of industry, five or more for a Keep. {ITEMS} foods, food powders, supplements and practices graded A to D.')

# 3 · today: the morning lined up
def w3():
    a = Art(390, 330)
    top = [(58, 'sleep', 'Sleep'), (150, 'food', 'Food'), (240, 'pill', 'Doses'), (332, 'load', 'Training load')]
    a.add(sec(195, 18, 'WHAT CAME BEFORE'), 0)
    for x, _, _ in top: a.link(curve(x, 64, 195, 150), '#5ee0ec', .45)
    a.link('M110 168 C140 168 160 160 178 156', '#5ee0ec', .45); a.link('M280 168 C250 168 230 160 212 156', '#5ee0ec', .45)
    a.link('M195 172V228', '#f5b342', .55)
    for i, (x, k, lab) in enumerate(top): a.teal(x, 50, k, lab, delay=.05 * i)
    a.add(sec(195, 196, 'THIS MORNING'), .45)
    a.teal(96, 168, 'check', 'Check-in', delay=.3)
    a.teal(294, 168, 'clock', 'Quick test', delay=.35)
    a.gold(195, 154, 'person', None, r=14, delay=.4)
    a.gold(195, 250, 'plan', None, r=17, delay=.6)
    a.add(txt(195, 286, 'Today’s plan', size=13, fill='#fff', w=700), .6)
    chips = [('Your day', 105), ('Training', 195), ('Stack timing', 288)]
    for t, x in chips:
        wpx = 6.8 * len(t) + 20
        a.add(f'<rect x="{x - wpx / 2:.1f}" y="298" width="{wpx:.1f}" height="22" rx="11" fill="#2a2416" stroke="#f2b13c" stroke-opacity=".7"/><text x="{x}" y="313" text-anchor="middle" fill="#ffe3a6" font-size="11" font-weight="600">{t}</text>', .7)
    for i, (x, _, _) in enumerate(top): a.pulse(curve(x, 64, 195, 150), 3 + 10 * i)
    a.pulse('M195 172V228', 8)
    return a.svg('Last night’s sleep, yesterday’s food, doses and training load, with this morning’s check-in and quick test, lead to today’s plan: your day, training and stack timing.')

# 4 · tomorrow: what you'll know, and when
def w4():
    a = Art(390, 330)
    X = 40
    st = [(30, 'TODAY', 'Your first reading beside your age'),
          (106, 'AFTER 14 MORNINGS', 'What came before your best mornings'),
          (182, 'WITH A LAB PANEL', f'Your {CATS} categories fill in'),
          (258, 'EVERY YEAR', 'The long view, year on year')]
    a.link(f'M{X} 30V258', '#5ee0ec', .35)
    for i, (y, h, t) in enumerate(st):
        if i == 0: a.gold(X, y, None, None, r=10, delay=0)
        else: a.teal(X, y, None, None, r=8, delay=.2 * i)
        a.add(f'<text x="{X + 22}" y="{y - 3}" fill="{"#ffd580" if i == 0 else "#8fa3ba"}" font-size="11" font-weight="600" letter-spacing="1.2" {HALO}>{h}</text>' + txt(X + 22, y + 13, t, size=11.5, fill='#fff', w=500, anchor='start'), .2 * i + .05)
    # mini pictures on the right
    R = 330
    bars = ''.join(f'<path d="M{R - 36} {22 + j * 8}H{R - 36 + w * .9:.0f}" stroke="{c}" stroke-width="4" stroke-linecap="round"/>' for j, (w, c) in enumerate([(66, '#5ee0ec'), (74, '#f2b13c'), (60, '#a3b3c6')]))
    a.add(bars, .1)
    md = ''.join(f'<circle cx="{R - 38 + j * 5.8:.1f}" cy="{106 + (6 if j % 3 else -2) * (1 if j % 2 else -1)}" r="{3.2 if j in (2, 5, 8, 10, 13) else 2.2}" fill="{"#f2b13c" if j in (2, 5, 8, 10, 13) else "#5f7893"}"/>' for j in range(14))
    a.add(md, .3)
    wh = ''
    for j in range(16):
        a0, a1 = j * 22.5 + 2, j * 22.5 + 20
        r1, r2 = 14, 26
        p = lambda r, ang: (R + 4 + r * math.cos(math.radians(ang - 90)), 182 + r * math.sin(math.radians(ang - 90)))
        x1, y1 = p(r2, a0); x2, y2 = p(r2, a1); x3, y3 = p(r1, a1); x4, y4 = p(r1, a0)
        on = j in (0, 1, 2, 4, 5, 7, 9, 10, 12, 13)
        wh += f'<path d="M{x1:.1f} {y1:.1f}A{r2} {r2} 0 0 1 {x2:.1f} {y2:.1f}L{x3:.1f} {y3:.1f}A{r1} {r1} 0 0 0 {x4:.1f} {y4:.1f}Z" fill="{"#f2b13c" if on else "#1c2d42"}" fill-opacity="{.85 if on else 1}"/>'
    a.add(wh, .5)
    yrs = [(R - 36, 266), (R - 12, 260), (R + 12, 263), (R + 36, 256)]
    a.add(f'<polyline points="{" ".join(f"{x},{y}" for x, y in yrs)}" fill="none" stroke="#5ee0ec" stroke-opacity=".6" stroke-width="1.6"/>' + ''.join(f'<circle cx="{x}" cy="{y}" r="3" fill="#5ee0ec"/>' for x, y in yrs), .7)
    a.add(f'<path d="M24 300H366" stroke="#3b5577" stroke-opacity=".6"/>' + ico('lock', 52, 318, .62, '#ffd580', 2) + f'<text x="66" y="322" fill="#cbd5e1" font-size="11.5" font-weight="600" {HALO}>On this phone only · No account · No analytics</text>', .8)
    a.pulse(f'M{X} 30V258', 4)
    return a.svg(f'What the app shows as your data grows: today your first reading beside your age; after 14 mornings what came before your best mornings; with a lab panel your {CATS} categories; every year the long view. All on this phone.')

if __name__ == '__main__':
    top, bot = strips()
    art = dict(w1={c: w1(c) for c in BASE}, w2=w2(), w3=w3(), w4=w4(), you=top, studies=bot)
    json.dump(art, open(os.path.join(ROOT, 'src/screens/welcome/art.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    nums = dict(pack=PTR['pack'], screened=SCREENED, qualifying=QUAL, graded=ITEMS, foods=TYPES['Food'], powders=TYPES['Food powder'],
                supplements=TYPES['Supplement'], practices=TYPES['Practice'], categories=CATS, markers=MARKERS)
    json.dump(nums, open(os.path.join(ROOT, 'src/screens/welcome/numbers.json'), 'w'), indent=2)
    print(nums)
