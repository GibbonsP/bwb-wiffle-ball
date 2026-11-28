import json
import numpy as np
from sklearn.linear_model import LogisticRegression

rows = json.load(open('scripts/wp_rows.json'))
events = json.load(open('scripts/event_log.json'))

def period_of(inning, is_bottom):
    return 2*(inning-1) + (1 if is_bottom else 0)

def features(inning, outs, bases, diff, is_bottom):
    b1,b2,b3 = bases
    period = period_of(inning, is_bottom)
    # outs/baserunners always help or hurt whichever team is CURRENTLY BATTING (more
    # outs against them = worse for them; a runner on base = better for them) — sign-
    # flipped here so the regression can learn one consistent coefficient for "effect on
    # the batting team," which then correctly flips onto the home-win-probability scale
    # depending on whether home or away is up. diff is already home-minus-away, which
    # doesn't need this flip.
    sign = 1 if is_bottom else -1
    return [diff, period, sign*outs, sign*b1, sign*b2, sign*b3, diff*period]

X, y = [], []
for r in rows:
    # "before" state feature row, labeled with that GAME's actual final home_won
    is_bottom = False  # filled properly below using event_log's is_away_batting
    pass

# rebuild features directly from event_log (has is_away_batting -> bottom = not is_away_batting)
X, y, meta_rows = [], [], []
for e in events:
    r = rows[e['row_idx']]
    is_bottom = not e['is_away_batting']
    f_before = features(e['inning'], e['outs_before'], e['bases_before'], e['diff_home_before'], is_bottom)
    X.append(f_before)
    y.append(r['home_won'])
    meta_rows.append(e['row_idx'])

X = np.array(X, dtype=float)
y = np.array(y, dtype=int)
print('training rows:', X.shape, 'home win rate:', y.mean())

clf = LogisticRegression(C=1.0, max_iter=2000)
clf.fit(X, y)
print('coefficients:', dict(zip(['diff','period','outs','b1','b2','b3','diff_x_period'], clf.coef_[0].round(4))))
print('intercept:', clf.intercept_[0].round(4))

# quick in-sample check: accuracy of predicted home-win at each play vs actual
preds = clf.predict_proba(X)[:,1]
acc = ((preds>0.5).astype(int) == y).mean()
print('in-sample accuracy (state-based P>0.5 vs actual winner):', round(acc,4))

def wp_home(inning, outs, bases, diff, is_bottom):
    f = np.array([features(inning, outs, bases, diff, is_bottom)])
    return clf.predict_proba(f)[0,1]

# ---- compute WPA per play ----
wpa_rows = []
for e in events:
    r = rows[e['row_idx']]
    is_away = e['is_away_batting']
    is_bottom_before = not is_away
    p_before = wp_home(e['inning'], e['outs_before'], e['bases_before'], e['diff_home_before'], is_bottom_before)

    # "after" state: if the half-inning just ended (outs_after>=3), the next state is the
    # START of the other half (or next inning) with 0 outs, empty bases, same score diff
    if e['outs_after'] >= 3:
        if is_away:
            # top ended -> bottom of same inning begins
            next_inning, next_bottom = e['inning'], True
        else:
            # bottom ended -> top of next inning begins (game likely over if inning>=3 and not tied)
            next_inning, next_bottom = e['inning']+1, False
        p_after = wp_home(next_inning, 0, (0,0,0), e['diff_home_after'], next_bottom)
    else:
        p_after = wp_home(e['inning'], e['outs_after'], e['bases_after'], e['diff_home_after'], is_bottom_before)

    delta_home = p_after - p_before
    batting_is_home = not is_away
    batting_wpa = delta_home if batting_is_home else -delta_home
    pitching_wpa = -batting_wpa

    wpa_rows.append({**e, 'p_before': float(p_before), 'p_after': float(p_after),
                      'batting_wpa': float(batting_wpa), 'pitching_wpa': float(pitching_wpa)})

json.dump(wpa_rows, open('scripts/wpa_rows.json','w'))
print('wrote', len(wpa_rows), 'WPA rows')

# sanity: sum of batting_wpa across a whole game should be close to +-0.5ish net
# (winner's total positive, loser's negative), check a couple games
by_game = {}
for w in wpa_rows:
    by_game.setdefault(w['gid'], []).append(w)
meta = json.load(open('scripts/games_2026_meta.json'))
sample_gids = list(by_game.keys())[:5]
for gid in sample_gids:
    ws = by_game[gid]
    away_total = sum(w['batting_wpa'] for w in ws if w['is_away_batting'])
    home_total = sum(w['batting_wpa'] for w in ws if not w['is_away_batting'])
    m = meta[str(gid)]
    print(gid, m['awayName'], m['awayScore'], '@', m['homeName'], m['homeScore'],
          'awayBatWPA=%.3f'%away_total, 'homeBatWPA=%.3f'%home_total)
