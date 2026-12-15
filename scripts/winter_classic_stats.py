#!/usr/bin/env python3
"""Rebuild the Winter Classic Exhibition stat rows in players.json from the tournament's box scores.

Run from the repo root after adding or editing a Winter Classic game:  python3 scripts/winter_classic_stats.py
Idempotent: each participant gets one Exhib season row per (year, team) for the event, the
event's game ids are added to their `gids`, and `career` is adjusted by the change in that row
(career already includes Exhib). Home Run Derby shootouts are never counted (they are not in the box score data).
"""
import json, sys
EVENT_ID = 'winter-classic-2026'
raw = open('players.json', encoding='utf-8').read()
tail = raw[len(raw.rstrip('\n')):]
d = json.loads(raw)
P = d['players']
ev = next(e for e in d['exhibitions'] if e['id'] == EVENT_ID)
games = sorted((g for g in d['games'].values() if g.get('phase') == 'Exhib' and g.get('div') == ev['name']),
               key=lambda g: ((g.get('dt') or g['date']), g['gid']))
STAT_KEYS = ['G_bat','GS_bat','AB','R','1B','2B','3B','HR','RBI','BB','K','HBP','SB','CS','SF','SH','H','TB','PA',
             'G_pit','GS_pit','IPouts','pR','ER','pH','pBB','pHB','pK','CG','W','L','SV','BS',
             'G_fld','INN','TC','PO','A','E','DP']
def blank(): return {k: 0 for k in STAT_KEYS}
rows = {}   # (name, team) -> stat row
gids = {}   # name -> [gid]
for g in games:
    for side in ('away', 'home'):
        s = g[side]; team = s['team']
        for b in s.get('bat', []):
            r = rows.setdefault((b['n'], team), blank()); gids.setdefault(b['n'], [])
            if g['gid'] not in gids[b['n']]: gids[b['n']].append(g['gid'])
            h, d2, d3, hr = b['h'], b.get('2b', 0), b.get('3b', 0), b.get('hr', 0)
            r['G_bat'] += 1; r['GS_bat'] += 1
            r['AB'] += b['ab']; r['R'] += b['r']; r['H'] += h; r['2B'] += d2; r['3B'] += d3; r['HR'] += hr
            r['1B'] += h - d2 - d3 - hr; r['TB'] += h + d2 + 2*d3 + 3*hr
            r['RBI'] += b['rbi']; r['BB'] += b['bb']; r['K'] += b['k']; r['HBP'] += b.get('hbp', 0); r['SB'] += b.get('sb', 0)
            r['PA'] += b['ab'] + b['bb'] + b.get('hbp', 0)
        sole = len(s.get('pit', [])) == 1
        for p in s.get('pit', []):
            r = rows.setdefault((p['n'], team), blank()); gids.setdefault(p['n'], [])
            if g['gid'] not in gids[p['n']]: gids[p['n']].append(g['gid'])
            r['G_pit'] += 1; r['GS_pit'] += p.get('gs', 0); r['IPouts'] += p['ip']
            r['pR'] += p['r']; r['ER'] += p['er']; r['pH'] += p['h']; r['pBB'] += p['bb']; r['pK'] += p['k']
            r['W'] += p.get('w', 0); r['L'] += p.get('l', 0); r['SV'] += p.get('sv', 0)
            r['CG'] += 1 if sole else 0
year = int(ev['year'])
for (name, team), new in rows.items():
    p = P.get(name)
    if p is None:                                   # a participant with no player record yet
        z = blank()
        p = P[name] = {'name': name, 'career': dict(z), 'careerReg': dict(z), 'careerPO': dict(z), 'seasons': [],
                       'years': [], 'teamsByYear': {}, 'gids': [], 'firstDate': games[0]['date'], 'lastDate': games[-1]['date'],
                       'honors': {'rings': [], 'awards': [], 'asg': []}}
        print('created player record:', name)
    old = next((s for s in p['seasons'] if s['year'] == year and s['type'] == 'Exhib' and s['team'] == team), None)
    for k in STAT_KEYS:
        p['career'][k] = p['career'].get(k, 0) + new[k] - (old.get(k, 0) if old else 0)
    row = {**new, 'year': year, 'type': 'Exhib', 'team': team, 'teamPartial': False}
    if old: p['seasons'][p['seasons'].index(old)] = row
    else:
        idx = max([i for i, s in enumerate(p['seasons']) if s['year'] == year and s['type'] == 'Exhib'] + [-1])
        p['seasons'].insert(idx + 1 if idx >= 0 else len(p['seasons']), row)
    for gid in gids.get(name, []):
        if gid not in p['gids']: p['gids'].append(gid)
    if games[-1]['date'] > (p.get('lastDate') or ''): p['lastDate'] = games[-1]['date']
open('players.json', 'w', encoding='utf-8').write(json.dumps(d, separators=(',', ':'), ensure_ascii=False) + tail)
print('rebuilt', len(rows), 'player rows from', len(games), 'games')
