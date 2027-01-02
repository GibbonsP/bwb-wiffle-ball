"""Builds index.html for BWB Front Office from ../../players.json and src.html. Run: python3 build.py"""
import json, os, io, base64
from PIL import Image
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..', '..')
D = json.load(open(os.path.join(root, 'players.json'))); P = D['players']
BK = ['BB','K','1B','2B','3B','HR']
SPLITS = ('Regular', 'Playoffs')
def pitch_counts(s):
    bf = sum((s.get(k) or 0) for k in ('IPouts','pH','pBB','pHB'))
    hr = s.get('pHR') or (s.get('pH') or 0) * .33
    return bf, dict(k=s.get('pK') or 0, bb=(s.get('pBB') or 0) + (s.get('pHB') or 0), h=(s.get('pH') or 0) - hr, hr=hr)
def bat_counts(s):
    c = {k: s.get(k) or 0 for k in BK}; c['BB'] += s.get('HBP') or 0
    return (s.get('PA') or 0), c

# what the league did in every season on file, so each player is judged against their own era
YB, YP = {}, {}
for p in P.values():
    for s in p['seasons']:
        if s['type'] != 'Regular': continue
        y = int(s['year'])
        for store, (n, c) in ((YB, bat_counts(s)), (YP, pitch_counts(s))):
            t = store.setdefault(y, dict(n=0)); t['n'] += n
            for k, v in c.items(): t[k] = t.get(k, 0) + v
def recent(store, k): return sum(store[y][k] for y in range(2023, 2027)) / sum(store[y]['n'] for y in range(2023, 2027))
NAMES = dict(bb='BB', k='K', b1='1B', b2='2B', b3='3B', hr='HR')
LG = {k: round(recent(YB, v), 4) for k, v in NAMES.items()}           # the game is played at 2023-26 levels
PLG = {k: round(recent(YP, k), 4) for k in ('k','bb','h','hr')}

# someone who has hardly played is assumed to be a below-average player until the numbers say otherwise
BPRIOR, BN = dict(bb=.88, k=1.14, b1=.86, b2=.8, b3=.8, hr=.62), 120
PPRIOR, PN = dict(k=.8, bb=1.18, h=1.1, hr=1.2), 110

def rates(p):
    ba, be, pa_, pe = {}, {}, {}, {}; fld = [0, 0]; sample = [0, 0]
    latest = max((int(s['year']) for s in p['seasons'] if s['type'] in SPLITS), default=2026)
    for s in p['seasons']:
        if s['type'] not in SPLITS: continue
        y = int(s['year']); w = .85 ** (latest - y)
        if y not in YB: continue
        n, c = bat_counts(s)
        for k, src in NAMES.items():
            ba[k] = ba.get(k, 0) + w * c[src]; be[k] = be.get(k, 0) + w * n * YB[y][src] / YB[y]['n']
        sample[0] += n
        n, c = pitch_counts(s)
        for k in PLG:
            pa_[k] = pa_.get(k, 0) + w * c[k]; pe[k] = pe.get(k, 0) + w * n * YP[y][k] / YP[y]['n']
        sample[1] += n
        fld[0] += w * (s.get('TC') or 0); fld[1] += w * (s.get('E') or 0)
    blend = lambda act, exp, lg, prior, n: round(lg * (act + n * lg * prior) / (exp + n * lg), 4)
    b = {k: blend(ba.get(k, 0), be.get(k, 0), LG[k], BPRIOR[k], BN) for k in NAMES}
    q = {k: blend(pa_.get(k, 0), pe.get(k, 0), PLG[k], PPRIOR[k], PN) for k in PLG}
    # fielding stats only exist for recent years, so this leans hard on the average until there are chances
    f = round(1 - (fld[1] + 3) / (fld[0] + 45), 3)
    return b, q, f, sum(sample)

def stamina(p):
    o = sum((s.get('IPouts') or 0) for s in p['seasons'] if s['type'] == 'Regular' and int(s['year']) >= 2023)
    g = sum((s.get('G_pit') or 0) for s in p['seasons'] if s['type'] == 'Regular' and int(s['year']) >= 2023)
    return round(min(10, max(3, (o + 8) / (g + 2))), 1)

# the most games anyone played for a club in a season stands in for that club's schedule
SCHED = {}
for p in P.values():
    for s in p['seasons']:
        if s['type'] != 'Regular': continue
        g = max(s.get('G_bat') or 0, s.get('G_pit') or 0)
        k = (s.get('team'), int(s['year'])); SCHED[k] = max(SCHED.get(k, 0), g)

def commitment(p):
    """0-100: how much of the schedule they have actually shown up for, recent seasons counting more."""
    rows = [s for s in p['seasons'] if s['type'] == 'Regular']
    latest = max((int(s['year']) for s in rows), default=2026)
    by_year = {}
    for s in rows:
        y = int(s['year']); g = max(s.get('G_bat') or 0, s.get('G_pit') or 0)
        a = by_year.setdefault(y, [0, 0]); a[0] += g; a[1] = max(a[1], SCHED.get((s.get('team'), y), 0))
    got = sum(.8 ** (latest - y) * min(g, of) for y, (g, of) in by_year.items())
    of = sum(.8 ** (latest - y) * of for y, (g, of) in by_year.items())
    return round(100 * (got + .45 * 12) / (of + 12))      # a short history counts as doubtful

def player(n, Y=None):
    p = P[n]
    if Y: p = {**p, 'seasons': [x for x in p['seasons'] if int(x['year']) <= Y]}
    b, q, f, smp = rates(p)
    ph = p.get('photo') or ''
    reg = [s for s in p['seasons'] if s['type'] == 'Regular']
    def split(kind):
        rows = [s for s in p['seasons'] if s['type'] == kind]
        t = lambda k: sum((s.get(k) or 0) for s in rows)
        pa, ab, outs = t('PA'), t('AB'), t('IPouts')
        ops = (t('H') + t('BB') + t('HBP')) / pa + t('TB') / max(ab, 1) if pa else 0
        return pa, ops, outs, t('ER') * 9 / outs if outs else 99
    r, o = split('Regular'), split('Playoffs')
    clutch = (o[0] >= 20 and o[1] > r[1] * 1.08) or (o[2] >= 30 and o[3] < r[3] * .8)
    return dict(arm=sum((s.get('IPouts') or 0) for s in p['seasons']) >= 15, com=commitment(p), last=max((int(s['year']) for s in p['seasons'] if s['type'] in SPLITS), default=2026), smp=int(smp), clutch=bool(clutch), n=n, b=b, p=q, f=f, st=stamina(p), yrs=len({int(s['year']) for s in reg}), ph='' if ph.startswith('data:') else ph)

teams, used, games = {}, set(), {}
for t, v in D['teams'].items():
    if '2026' not in v['seasons']: continue
    teams[t] = []
    for r in v['seasons']['2026']['roster']:
        n = r['name']
        if n not in P: continue
        g = sum((s.get('G_bat') or 0) for s in P[n]['seasons'] if int(s['year']) == 2026 and s.get('team') == t)
        if n not in games or g > games[n][0]: games[n] = (g, t)
for n, (g, t) in games.items(): teams[t].append(n); used.add(n)
# everyone else with stats on file is a free agent, including players who have been away for years
free = [n for n, p in P.items() if n not in used and any(x['type'] in ('Regular', 'Playoffs') and int(x['year']) >= 2023 for x in p['seasons'])]
COL = {'Brookside Kraken':['#4dcfef','#f819a3'],'Brookside Panthers':['#c20f12','#0d0c0c'],'Harris Kings':['#ff2121','#60a7ff'],
       'Brentwood Gladiators':['#4a09ac','#ffc039'],'Shelton Shock':['#4169e1','#393c73'],'Silver Lake Snapping Turtles':['#036a4f','#00d077']}
meta = {t: dict(logo=D['teams'][t].get('logo') or '', nick=D['teams'][t].get('nick') or t.split()[-1], c=COL.get(t, ['#1f6b45','#b4532a'])) for t in teams}
def thumb(path, px):
    if not path or path.startswith('data:'): return path or ''
    im = Image.open(os.path.join(root, path)).convert('RGBA'); im.thumbnail((px, px))
    o = io.BytesIO(); im.save(o, 'WEBP', quality=80)
    return 'data:image/webp;base64,' + base64.b64encode(o.getvalue()).decode()

# team jerseys from the league site's team pages: front and back, background cut out, so the live field can put them on the players
def tee(path, px=84):
    from collections import deque
    im = Image.open(os.path.join(root, path)).convert('RGBA'); W, H = im.size; pix = im.load()
    near = lambda p: p[0] > 228 and p[1] > 228 and p[2] > 228
    seen = set(); q = deque([(x, y) for x in (0, W - 1) for y in (0, H - 1)])
    while q:
        x, y = q.popleft()
        if (x, y) in seen or not (0 <= x < W and 0 <= y < H) or not near(pix[x, y]): continue
        seen.add((x, y)); pix[x, y] = (255, 255, 255, 0)
        q.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
    im = im.crop(im.getbbox()); im.thumbnail((px, px))
    o = io.BytesIO(); im.save(o, 'WEBP', quality=78)
    return 'data:image/webp;base64,' + base64.b64encode(o.getvalue()).decode()
players = {n: player(n) for n in list(used) + free}
for p in players.values(): p['ph'] = thumb(p['ph'] or P[p['n']].get('photo'), 128)
for n, p in players.items():
    p['hist'] = [[int(s['year']), s['type'][0], ((s.get('team') or '').split() or [''])[-1]] + [s.get(k) or 0 for k in
        ('G_bat','PA','AB','H','HR','RBI','BB','K','HBP','TB','G_pit','IPouts','W','L','SV','pK','pBB','ER','TC','E')]
        for s in P[n]['seasons'] if s['type'] in ('Regular', 'Playoffs')]
for m in meta.values(): m['logo'] = thumb(m['logo'], 220)
def history(t):
    # how the club has really played, from every box score on file, set against the league in the same seasons
    keys = ['g','bats','arms','pa','bb','k','hr','ab','h','pbb','pk']
    years, mine = {}, {}
    games = D['games'].values() if isinstance(D['games'], dict) else D['games']
    for g in games:
        if g['phase'] not in ('Regular', 'Playoffs'): continue
        for s in ('home', 'away'):
            x = g[s]; y = g['date'][:4]
            c = dict.fromkeys(keys, 0); c['g'] = 1; c['bats'] = len(x['bat']); c['arms'] = len(x['pit'])
            for r in x['bat']:
                for k in ('ab','h','hr','bb','k'): c[k] += r.get(k) or 0
                c['pa'] += (r.get('ab') or 0) + (r.get('bb') or 0) + (r.get('hbp') or 0)
            for r in x['pit']: c['pbb'] += r.get('bb') or 0; c['pk'] += r.get('k') or 0
            for store in [years] + ([mine] if x['team'] == t else []):
                d = store.setdefault(y, dict.fromkeys(keys, 0))
                for k in keys: d[k] += c[k]
    if not t: mine = years
    total = {k: sum(v[k] for v in mine.values()) for k in keys}
    n = max(total['g'], 1); pa = max(total['pa'], 1)
    out = dict(g=total['g'], bb=round(total['bb']/pa, 3), k=round(total['k']/pa, 3), hr=round(total['hr']/pa, 3),
               bats=round(total['bats']/n, 2), arms=round(total['arms']/n, 2))
    # each figure relative to what the league did in the seasons this club played (1.0 = average)
    for k, per in (('bb','pa'), ('k','pa'), ('hr','pa'), ('bats','g'), ('arms','g'), ('pbb','g'), ('pk','g')):
        exp = sum(v[per] * years[y][k] / max(years[y][per], 1) for y, v in mine.items())
        out['r' + k] = round(total[k] / exp, 3) if exp else 1
    return out

for t in meta:
    meta[t]['h'] = history(t)
    l = D['leadership'].get(t) or {}
    co = l.get('coCaptains') or []
    now = [x for x in co if 'Present' in x.get('years', '')] or co[-1:]
    meta[t]['cap'] = l.get('captain') or ''
    meta[t]['co'] = now[0]['name'] if now else ''
div = {}
dv = D['playoffs'].get('2026', {})
for i, k in enumerate(['brookside', 'brentwood']):
    for x in dv.get(k, {}).get('seeds', []): div[x['full']] = i
rest = [t for t in teams if t not in div]
for i in (0, 1):
    while sum(1 for v in div.values() if v == i) < 3 and rest: div[rest.pop()] = i
# each player's personality comes from what their BWB history actually shows, with the evidence for it
def persona(n, p):
    src = P[n]; h = src.get('honors') or {}
    reg = [s for s in src['seasons'] if s['type'] == 'Regular']
    years = sorted({int(s['year']) for s in reg}); clubs = [s.get('team') for s in reg]
    rings = len(h.get('rings') or [])
    home = max(set(clubs), key=clubs.count) if clubs else ''
    skip = lambda k: k
    if rings >= 3: pers, why = 'winner', f'{rings} titles in BWB'
    elif len(years) >= 5 and clubs.count(home) >= len(clubs) * .9: pers, why = 'loyal', f'{len(years)} seasons, nearly all with the {home}'
    elif p['com'] >= 80: pers, why = 'hungry', 'has shown up for almost everything'
    elif p['com'] <= 35 and sum(map(ord, n)) % 3 == 0: pers, why = 'easy', 'has only ever played when it suits them'
    elif p['clutch']: pers, why = 'competitor', 'raises their game in October'
    elif len(set(clubs)) >= 3: pers, why = 'money', f'has suited up for {len(set(clubs))} clubs'
    else: pers, why = ('team', 'competitor', 'money', 'easy')[sum(map(ord, n)) % 4], 'how they carry themselves'
    p.update(pers=pers, why=why, home=home)
for n, p in players.items(): persona(n, p)


# historic franchises: any club that is not in today's league can take a current club's place, with the roster it fielded in a chosen year
def colors(path, fb):
    try:
        im = Image.open(os.path.join(root, path)).convert('RGBA'); im.thumbnail((64, 64))
        px = [(r, g, b) for r, g, b, a in im.getdata() if a > 200 and max(r, g, b) - min(r, g, b) > 60 and 40 < (r + g + b) / 3 < 235]
        q = {}
        for r, g, b in px: k = (r // 48, g // 48, b // 48); q[k] = q.get(k, 0) + 1
        top = sorted(q, key=q.get, reverse=True)
        pick = []
        for k in top:
            c = tuple(min(255, v * 48 + 24) for v in k)
            if all(sum(abs(c[i] - o[i]) for i in range(3)) > 150 for o in pick): pick.append(c)
            if len(pick) == 2: break
        hx = ['#%02x%02x%02x' % c for c in pick]
        return (hx + fb)[:2] if hx else fb
    except Exception: return fb
hist_f, old, hp = {}, {}, {}
for t, v in D['teams'].items():
    if t in teams: continue
    yrs = {}
    for y, sn in v['seasons'].items():
        names = [r['name'] for r in sn['roster'] if r['name'] in P and any(x['type'] in ('Regular', 'Playoffs') for x in P[r['name']]['seasons'])]
        if names: yrs[y] = names
    if not yrs: continue
    meta[t] = dict(logo=thumb(v.get('logo') or '', 220), nick=v.get('nick') or t.split()[-1], c=colors(v.get('logo') or '', ['#1f6b45', '#b4532a']))
    meta[t]['h'] = history(t)
    l = D['leadership'].get(t) or {}; co = l.get('coCaptains') or []
    meta[t]['cap'] = l.get('captain') or ''; meta[t]['co'] = co[-1]['name'] if co else ''
    hist_f[t] = {y: yrs[y] for y in sorted(yrs)}
    for y, names in yrs.items():
        for n in names:
            if n not in players and n not in old:
                old[n] = player(n); old[n]['ph'] = thumb(old[n]['ph'] or P[n].get('photo'), 128); persona(n, old[n])
                old[n]['hist'] = [[int(x['year']), x['type'][0], ((x.get('team') or '').split() or [''])[-1]] + [x.get(k) or 0 for k in
                    ('G_bat','PA','AB','H','HR','RBI','BB','K','HBP','TB','G_pit','IPouts','W','L','SV','pK','pBB','ER','TC','E')]
                    for x in P[n]['seasons'] if x['type'] in ('Regular', 'Playoffs')]
                old[n]['last'] = 2026
            k = f'{n}|{y}'
            if k not in hp:
                q = player(n, int(y)); hp[k] = {a: q[a] for a in ('b','p','f','st','smp','yrs','com','clutch','arm')}

# the real BWB record books: every World Series champion and every year's awards, as the league site shows them
logo_cache = {}
def champ_logo(tm):
    if tm not in logo_cache: logo_cache[tm] = thumb((D['teams'].get(tm) or {}).get('logo') or '', 96)
    return logo_cache[tm]
champs = [dict(y=c['y'], tm=c.get('tm') or c.get('full'), full=c.get('full') or c.get('tm'), score=c.get('score') or '', pl=c.get('pl') or [],
               cap=c.get('captain') or '', logo=champ_logo(c.get('tm')) if c.get('tm') else '') for c in D['champs']]
KEEP = ['MVP','CY Young','Rookie of the Year','Batting Title','Home Run King','Comeback Player of the Year','Golden Hands','Silver Slugger','Reliever of the Year','Manager of the Year','Game Of The Year','Sox Trophy','Team of the Year','Postseason MVP']
awards = {y: [dict(a=x['award'], w=x['winner'], t=x.get('team') or '', n=(x.get('note') or '')[:140]) for x in L if x['award'] in KEEP] for y, L in D['awards'].items()}
# each franchise's name, town and logo in every season it played, so a past season looks the way it did (the Dashers, the Special K's, the Sea Thieves)
import re
_gen = open(os.path.join(root, 'generate.py')).read()
# the club's primary color (the one behind its logo) and a second: set by hand from the logos and jerseys, so dark and muted teams (navy, black) come out right
META_COL = {'Beaver Brook Lavahogs':['#e8781c','#6b6b6b'],'Brentwood Bananas':['#fcb424','#1a1a1a'],'Brentwood Braves':['#1c2a5c','#c8102e'],
            'Brentwood Mustangs':['#d8a878','#c0142f'],'Downtown Titans':['#9c243c','#c9a227'],'Glenwood Process':['#1d3fc0','#d81818'],
            'Purchase Dragons':['#1a1a1a','#e2601a'],'Purchase PawSox':['#1a2a5c','#c8102e'],'Brentwood Aces':['#1428d0','#0a1a6b'],
            'Brookside Squirrels':['#1f5a8a','#6a3a1a']}
ERA_COL = {('Brookside Panthers',2012):['#c41e24','#111111'],('Brookside Kraken',2012):['#f2b01e','#1a2a5c'],('Brookside Kraken',2013):['#8a1538','#f2b01e'],
           ('Brookside Kraken',2017):['#1b7f8a','#d8a818'],('Beaver Brook Lavahogs',2012):['#e8781c','#6b3a16'],('Beaver Brook Lavahogs',2013):['#f26a1b','#1a1a1a'],
           ('Beaver Brook Lavahogs',2015):['#1c2a6c','#c8102e'],('Beaver Brook Lavahogs',2016):['#b5301a','#f2b01e'],('Beaver Brook Lavahogs',2017):['#e0a81e','#7a4a25'],
           ('Beaver Brook Lavahogs',2018):['#1a1a1a','#d8a818'],('Brookside Squirrels',2012):['#1848a8','#d81848'],('Brentwood Mustangs',2016):['#3a4a7c','#8a93a3'],
           ('Brentwood Braves',2016):['#f07a1c','#1a1a1a'],('Glenwood Process',2017):['#4b2a80','#9aa0aa'],('Harris Kings',2018):['#c8102e','#1848a8'],
           ('Shelton Shock',2022):['#2b63c9','#f2b01e']}
for _t, _c in META_COL.items():
    if _t in meta: meta[_t]['c'] = _c
eras = {}
for _m in re.finditer(r"\{full:'([^']+)', nick:'[^']*', eras:\[(.*?)\]\}", _gen, re.S):
    _full, _body = _m.groups()
    if _full not in meta: continue
    _l = [dict(**{'from': int(a_), 'to': int(b_), 'loc': c_, 'nick': d_ or e_}) for a_, b_, c_, d_, e_ in re.findall(r"\{from:(\d+),to:(\d+),loc:'([^']*)',nick:(?:'([^']*)'|\"([^\"]*)\")\}", _body)]
    _lh = (D['teams'].get(_full) or {}).get('logoHistory') or []
    for i_, e in enumerate(_l):
        if i_ == len(_l) - 1: continue                       # the newest look is the one already in meta
        hit = [h for h in _lh if h['from'] <= e['from'] <= (h['to'] or 9999) and h.get('logo')]
        if hit and hit[-1]['logo'] != (D['teams'].get(_full) or {}).get('logo'):
            e['logo'] = thumb(hit[-1]['logo'], 200); e['c'] = ERA_COL.get((_full, e['from'])) or colors(hit[-1]['logo'], meta[_full]['c'])
    if _l: eras[_full] = _l
# real divisions in each season, so an older season starts with the league's own alignment
dv, dvn = {}, {}
for _y, _d in D['divisions'].items():
    _names = list(_d.keys())
    if len(_names) != 2: continue
    dvn[_y] = _names
    dv[_y] = {t[0]: i for i, k in enumerate(_names) for t in _d[k]}
import base64
bwb='data:image/png;base64,'+base64.b64encode(open(os.path.join(here,'..','..','favicon.png'),'rb').read()).decode()
# brand-new expansion franchises that never played (offered in the expansion vote)
for _full, _loc, _nick, _png, _c in [('Downtown Dukes','Downtown','Dukes','logos/dukes.png',['#300077','#2fd0dc']), ('Connecticut Rams','Connecticut','Rams','logos/rams.png',['#06244b','#6aaae8'])]:
    _p = os.path.join(os.path.dirname(os.path.abspath(__file__)), _png)
    meta[_full] = dict(logo=thumb(_p, 220), nick=_nick, c=_c, h={}, cap='', co='', nw=1)
    eras[_full] = [{'from': 2028, 'to': 2028, 'loc': _loc, 'nick': _nick}]
dlogo = {'Brookside': thumb(os.path.join(here,'logos','division-brookside.png'), 200), 'Brentwood': thumb(os.path.join(here,'logos','division-brentwood.png'), 200)}
import csv
HAND = {r['Player'].strip(): (r['Bats'].strip().upper()[:1] or 'R', r['Throws'].strip().upper()[:1] or 'R') for r in csv.DictReader(open(os.path.join(here,'handedness.csv'), encoding='utf-8-sig'))}
for _d in (players, old):   # anyone not on the sheet is left blank, and the game gives them a steady seeded hand
    for _n, _p in _d.items():
        if _n in HAND: _p['bt'], _p['th'] = HAND[_n]
# every franchise's jerseys, as shown on its team page; a club with none of its own gets a plain tee in its colors with its logo on the chest
def tee_from(im, px=84):
    im = im.crop(im.getbbox()); im.thumbnail((px, px))
    o = io.BytesIO(); im.save(o, 'WEBP', quality=78)
    return 'data:image/webp;base64,' + base64.b64encode(o.getvalue()).decode()
def default_tee(color, logo_uri):
    from PIL import ImageFilter
    ref = Image.open(os.path.join(root, D['teams']['Brookside Panthers']['jerseyHistory'][-1]['img'])).convert('RGBA'); W, H = ref.size; pix = ref.load()
    from collections import deque
    seen = set(); q = deque([(x, y) for x in (0, W - 1) for y in (0, H - 1)])
    while q:
        x, y = q.popleft()
        if (x, y) in seen or not (0 <= x < W and 0 <= y < H) or not (pix[x, y][0] > 228 and pix[x, y][1] > 228 and pix[x, y][2] > 228): continue
        seen.add((x, y)); pix[x, y] = (255, 255, 255, 0); q.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
    mask = ref.split()[3]; rgb = tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))
    out = Image.new('RGBA', ref.size, rgb + (0,)); out.putalpha(mask)
    edge = mask.filter(ImageFilter.MinFilter(7)); ring = Image.new('RGBA', ref.size, tuple(int(v * .62) for v in rgb) + (255,)); ring.putalpha(Image.composite(mask, Image.new('L', ref.size, 0), Image.eval(edge, lambda v: 255 - v)))
    out = Image.alpha_composite(out, ring)
    if logo_uri and logo_uri.startswith('data:'):
        lg = Image.open(io.BytesIO(base64.b64decode(logo_uri.split(',', 1)[1]))).convert('RGBA'); lg.thumbnail((170, 170))
        bb = mask.getbbox(); out.alpha_composite(lg, ((bb[0] + bb[2]) // 2 - lg.width // 2, bb[1] + int((bb[3] - bb[1]) * .2)))
    return tee_from(out)
for t in meta:
    _jh = sorted([h for h in ((D['teams'].get(t) or {}).get('jerseyHistory') or []) if h.get('from') is not None and h.get('img')], key=lambda h: h['from'])
    if _jh: meta[t]['jer'] = [dict(**{'from': h['from']}, f=tee(h['img'])) for h in _jh]
    else: meta[t]['jer'] = [{'from': 0, 'f': default_tee(meta[t]['c'][0], meta[t].get('logo')), 'plain': 1}]
# confetti colors: each club's jersey body and its main print color (white is always the third piece), matched to the jerseys by eye
CONF = {'Brookside Panthers': ['#111111', '#d01218'], 'Brookside Kraken': ['#74b9ee', '#f05aa8'], 'Harris Kings': ['#e03a4c', '#9dc9f2'],
        'Shelton Shock': ['#1f4fb8', '#0a1f5c'], 'Silver Lake Snapping Turtles': ['#0c6a50', '#7a4a25'], 'Brentwood Gladiators': ['#40236e', '#f2b91d'],
        'Brentwood Braves': ['#1c2a5c', '#c8102e'], 'Brentwood Bananas': ['#fcb424', '#1a1a1a'], 'Beaver Brook Lavahogs': ['#9a9a9a', '#e8781c'],
        'Downtown Titans': ['#9c243c', '#1a1a1a'], 'Glenwood Process': ['#1f3fb8', '#d81818'], 'Purchase Dragons': ['#151515', '#e2601a'],
        'Purchase PawSox': ['#1a2a5c', '#c8102e'], 'Brentwood Aces': ['#1428d0', '#1a1a1a'], 'Brentwood Mustangs': ['#d8a878', '#c0142f'],
        'Brookside Squirrels': ['#1f5a8a', '#6a3a1a'], 'Downtown Dukes': ['#300077', '#2fd0dc'], 'Connecticut Rams': ['#06244b', '#6aaae8']}
for t in meta:
    meta[t]['cf'] = CONF.get(t) or meta[t]['c'][:2]
data = dict(hand=HAND, dlogo=dlogo, hf=hist_f, old=old, hp=hp, bwb=bwb, div=div, lghist=history(None), meta=meta, eras=eras, dv=dv, dvn=dvn, lg=LG, plg=PLG, teams=teams, players=players, champs=champs, awards=awards)
out = open(os.path.join(here, 'src.html')).read().replace('/*DATA*/null', json.dumps(data, separators=(',', ':')))
open(os.path.join(here, 'index.html'), 'w').write(out)
print(len(data['players']), 'players,', len(free), 'free agents,', len(out) // 1024, 'KB', {t: len(r) for t, r in teams.items()})
