import json, re, sys
from collections import defaultdict

RAW = json.load(open('scripts/pbp_2026_raw.json'))
META = json.load(open('scripts/games_2026_meta.json'))
PLAYERS = json.load(open('players.json'))

# ---- known player names, for splitting multi-word names out of free text ----
NAMES = set(PLAYERS['players'].keys())
print('known names loaded:', len(NAMES), file=sys.stderr)

# ---- starting pitcher per (gid, side), from our OWN site's box score data ----
# the PBP feed only marks RELIEF changes ("X entered the game to pitch") — the
# starter for each side has to come from elsewhere. Our own games[gid].pit
# array already records pitching appearances in order via its 'o' field, so
# the lowest 'o' entry is that side's starter — reusing real box-score data
# rather than guessing from the play text.
OUR_GAMES = PLAYERS['games']
def starting_pitcher(gid, side):
    g = OUR_GAMES.get(str(gid))
    if not g: return None
    pit = g[side].get('pit') or []
    if not pit: return None
    return min(pit, key=lambda p: p.get('o', 999))['n']

SUB_RE = re.compile(r'entered the game to pitch')

def clean(desc):
    # PBP text uses periods in initials ("T.J. Ciafone") our roster doesn't ("TJ Ciafone")
    return desc.replace('.', '')

def longest_name_at(s, pos):
    """Return the longest known player name that matches starting at s[pos:], or None."""
    best = None
    for name in NAMES:
        if s.startswith(name, pos):
            if best is None or len(name) > len(best):
                best = name
    return best

SKIP_PATTERNS = [
    'was skipped',
    'skipped to the next half inning',
    'entered the game to pitch',
]

def is_skip(desc):
    d = desc.strip()
    if not d:
        return True
    for p in SKIP_PATTERNS:
        if p in d:
            return True
    # trailing lone name with no verb (e.g. "Brandon McDowell ")
    return False

def find_clauses(desc):
    """Find every '<name> scored' / '<name> to (second|third|home)' / '<name> out at (second|third|home)'
    clause in the text, returning [(name, fate)] in order. fate in {'scored','2B','3B','out'}."""
    clauses = []
    i = 0
    n = len(desc)
    while i < n:
        name = longest_name_at(desc, i)
        if name:
            rest = desc[i+len(name):]
            m = re.match(r'\s+(scored|to second|to third|to home|out at second|out at third|out at home)', rest)
            if m:
                tag = m.group(1)
                if tag == 'scored':
                    clauses.append((name, 'scored'))
                elif tag == 'to second':
                    clauses.append((name, '2B'))
                elif tag == 'to third':
                    clauses.append((name, '3B'))
                elif tag == 'to home':
                    clauses.append((name, 'scored'))
                elif tag.startswith('out at'):
                    clauses.append((name, 'out'))
                i += len(name) + len(m.group(0))
                continue
        i += 1
    return clauses

EVENT_PATTERNS = [
    ('SO', re.compile(r'struck out')),
    ('HR', re.compile(r"hit a grand slam|homered")),
    ('3B', re.compile(r'\btripled\b')),
    ('2B', re.compile(r'\bdoubled\b')),
    ('1B', re.compile(r'\bsingled\b')),
    ('BB', re.compile(r'\bwalked\b')),
    ('HBP', re.compile(r'hit by pitch')),
    ('SF', re.compile(r'sacrifice fly')),
    ('FC', re.compile(r"fielder's choice")),
    ('E', re.compile(r'reached on an error')),
    ('DP', re.compile(r'grounded into a double play')),
    ('OUT', re.compile(r'grounded out|flied out|popped out|lined out|fouled out')),
]

def classify(desc):
    for code, pat in EVENT_PATTERNS:
        if pat.search(desc):
            return code
    return None

def parse_play(desc):
    """Return dict: {batter, event, clauses} or None if unparseable/skip."""
    if is_skip(desc):
        return None
    desc = clean(desc)
    batter = longest_name_at(desc, 0)
    if not batter:
        return None
    event = classify(desc)
    if event is None:
        return None
    clauses = find_clauses(desc)
    # drop the batter's own leading clause duplication risk: keep all, batter may appear too
    return {'batter': batter, 'event': event, 'clauses': clauses}

# ---- base/out state simulation per half-inning ----
def new_state():
    return {'bases': {1: None, 2: None, 3: None}, 'outs': 0}

def apply_play(state, parsed, side_score_before):
    """Mutate a COPY of state per the parsed play; return (new_state, runs_scored, outs_added)."""
    bases = dict(state['bases'])
    outs = state['outs']
    batter = parsed['batter']
    event = parsed['event']
    runs = 0
    outs_added = 0

    # Walks/HBP are fully determined by current occupancy (standard force logic) —
    # NOT by name-matched clauses. This league's batting orders are short enough that
    # the same player can bat twice in one big inning, so the CURRENT batter drawing a
    # walk can share a name with an EXISTING runner already on base (e.g. on 3rd from
    # two batters ago) — a same-name collision that breaks clause-by-name matching for
    # this event specifically (a "<name> scored" clause on a bases-loaded walk means the
    # existing runner on 3rd, not the batter, even when they're the same person).
    if event in ('BB', 'HBP'):
        if bases[1] is not None:
            if bases[2] is not None:
                if bases[3] is not None:
                    runs += 1  # runner on 3rd forced home
                bases[3] = bases[2]
            bases[2] = bases[1]
        bases[1] = batter
        return {'bases': bases, 'outs': outs}, runs, 0

    clause_map = {}
    for nm, fate in parsed['clauses']:
        clause_map[nm] = fate  # last write wins if repeated

    # remove runners who scored/out from bases as we place them, track new bases dict
    def clear_name(nm):
        for b in (1,2,3):
            if bases[b] == nm:
                bases[b] = None

    # handle non-batter existing runners per explicit clauses first
    for nm, fate in list(clause_map.items()):
        if nm == batter:
            continue
        if fate == 'scored':
            clear_name(nm); runs += 1
        elif fate == '2B':
            clear_name(nm); bases[2] = nm
        elif fate == '3B':
            clear_name(nm); bases[3] = nm
        elif fate == 'out':
            clear_name(nm); outs_added += 1

    batter_fate = clause_map.get(batter)

    # batter's own resulting base — trust an explicit clause when present (covers the
    # occasional "reached on an error, then took an extra base" or odd DP where the
    # batter isn't actually out), otherwise fall back to the event's default outcome.
    if event == 'SO':
        outs_added += 1
    elif event == 'OUT':
        outs_added += 1
    elif event == 'SF':
        outs_added += 1
    elif event == 'DP':
        if batter_fate and batter_fate != 'out':
            if batter_fate == 'scored': runs += 1
            elif batter_fate == '2B': bases[2] = batter
            elif batter_fate == '3B': bases[3] = batter
        else:
            outs_added += 1
    elif event in ('1B','2B','3B','E','FC'):
        default_base = {'1B':1, '2B':2, '3B':3, 'E':1, 'FC':1}[event]
        if batter_fate == 'scored':
            runs += 1
        elif batter_fate == '2B':
            bases[2] = batter
        elif batter_fate == '3B':
            bases[3] = batter
        elif batter_fate == 'out':
            outs_added += 1
        else:
            bases[default_base] = batter
    elif event == 'HR':
        runs += 1  # batter always scores on a HR regardless of explicit clause

    new_outs = outs + outs_added
    return {'bases': bases, 'outs': min(new_outs,3)}, runs, outs_added

def bases_key(bases):
    return (1 if bases[1] else 0, 1 if bases[2] else 0, 1 if bases[3] else 0)

# ---- walk every game, building play-level training rows + per-player-game event log ----
rows = []          # for WP model fit: state before/after (home perspective) + game's home-won label
event_log = []      # per parsed play: full context for later WPA crediting

def sorted_inning_keys(innings):
    keys = list(innings.keys())
    def sortkey(k):
        v = int(k)
        return (abs(v), 0 if v > 0 else 1)
    return sorted(keys, key=sortkey)

skipped_unparsed = []
total_plays = 0
parsed_plays = 0

for gid_str, innings in RAW.items():
    gid = int(gid_str)
    meta = META.get(gid_str) or META.get(str(gid))
    if not meta:
        continue
    home_won = 1 if meta['homeScore'] > meta['awayScore'] else 0
    if meta['homeScore'] == meta['awayScore']:
        continue  # no ties expected, but guard
    # pitcher of record per side, carried across innings (not reset each
    # half) — starts at that side's box-score starter, updated whenever a
    # "entered the game to pitch" substitution marker appears for that side
    current_pitcher = {'away': starting_pitcher(gid, 'away'), 'home': starting_pitcher(gid, 'home')}
    for k in sorted_inning_keys(innings):
        inning_num = abs(int(k))
        is_away_batting = int(k) > 0
        fielding_side = 'home' if is_away_batting else 'away'
        state = new_state()
        for play in innings[k]:
            total_plays += 1
            desc = play['description']
            if SUB_RE.search(desc):
                name = longest_name_at(clean(desc), 0)
                if name: current_pitcher[fielding_side] = name
                continue
            parsed = parse_play(desc)
            if parsed is None:
                skipped_unparsed.append((gid, desc))
                continue
            parsed_plays += 1
            home_score_before = play['homeScore']
            away_score_before = play['awayScore']
            score_diff_home_before = home_score_before - away_score_before
            bases_before = bases_key(state['bases'])
            outs_before = state['outs']

            new_st, _est_runs, outs_added = apply_play(state, parsed, None)
            # trust the API's own runsScored for the actual tally (authoritative and
            # immune to the same-name-runner collisions that can throw off a from-
            # scratch count); only use our own parse for the resulting BASE occupancy.
            runs = play['runsScored']

            if is_away_batting:
                home_score_after = home_score_before
                away_score_after = away_score_before + runs
            else:
                home_score_after = home_score_before + runs
                away_score_after = away_score_before

            score_diff_home_after = home_score_after - away_score_after
            bases_after = bases_key(new_st['bases'])
            outs_after = new_st['outs']

            rows.append({
                'gid': gid, 'home_won': home_won,
                'inning_before': inning_num, 'outs_before': outs_before, 'bases_before': bases_before,
                'diff_before': score_diff_home_before,
                'inning_after': inning_num, 'outs_after': outs_after if outs_after<3 else 0,
                'inning_after_adj': inning_num if outs_after<3 else inning_num + (0 if is_away_batting else 1),
                'diff_after': score_diff_home_after,
                'half_ended': outs_after>=3,
            })
            event_log.append({
                'gid': gid, 'is_away_batting': is_away_batting, 'batter': parsed['batter'], 'event': parsed['event'],
                'pitcher': current_pitcher[fielding_side],
                'inning': inning_num, 'outs_before': outs_before, 'bases_before': bases_before, 'diff_home_before': score_diff_home_before,
                'outs_after': outs_after, 'bases_after': bases_after, 'diff_home_after': score_diff_home_after,
                'runs': runs, 'row_idx': len(rows)-1,
            })

            state = new_st
            if state['outs'] >= 3:
                break

print('total plays:', total_plays, 'parsed:', parsed_plays, 'skipped:', len(skipped_unparsed), file=sys.stderr)
print('sample skipped (non-skip-marker) unparsed:', file=sys.stderr)
shown = 0
for gid, d in skipped_unparsed:
    if 'skipped' not in d.lower() and 'entered the game' not in d.lower() and d.strip():
        print(' ', gid, repr(d), file=sys.stderr)
        shown += 1
        if shown > 20: break

json.dump(rows, open('scripts/wp_rows.json','w'))
json.dump(event_log, open('scripts/event_log.json','w'))
print('rows:', len(rows), 'events:', len(event_log), file=sys.stderr)
