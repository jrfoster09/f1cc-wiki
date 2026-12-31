#!/usr/bin/env python3
"""
F1CC Fantasy prices
===================
Builds 2027 starting prices from 2026 F1 results, F1 Fantasy style.
Outputs data/fantasy_prices.json.

Starting price = per-race fantasy average from 2026, mapped onto a convex price curve (see to_price):
  a few premium assets, a cheap midfield, and better points-per-$M lower down, like the real game.
  - Drivers who changed team: 50% own 2026 score + 50% the new team's 2026 per-driver average.
  - Returning drivers (< MIN_RACES 2026 starts, a full earlier season): 50% that season + 50% new team.
  - Rookies (< MIN_RACES 2026 starts): 50% new team average + 50% grid minimum.
In-season changes: price_change() with the 3-race PPM table.
"""

import json
import os
from collections import defaultdict

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
OUT_PATH = os.path.join(DATA_DIR, 'fantasy_prices.json')
BASE, TARGET = '2026', '2027'

DRIVER_RANGE      = (4.5, 30.0)   # $M
CONSTRUCTOR_RANGE = (6.0, 30.0)
MIN_RACES = 5
PRICE_CURVE = 1.6   # >1 = top-heavy: an average team costs ~$100M, cheap picks are value picks

RACE_PTS   = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
SPRINT_PTS = [8, 7, 6, 5, 4, 3, 2, 1]
QUALI_PTS  = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]


def ordinal(n):
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def driver_breakdown(r, sprint):
    """Fantasy points for one result as [group, label, points] lines. No overtakes / pit stops / DOTD in our data."""
    lines, q, pos = [], r.get('quali_pos'), r['pos']
    group = 'Sprint' if sprint else 'Race'
    if not sprint and isinstance(q, int) and q <= 10:
        lines.append(['Qualifying', f'{ordinal(q)} place', QUALI_PTS[q - 1]])
    if pos in ('DNF', 'DSQ'):
        return lines + [[group, pos, -10 if sprint else -20]]
    table = SPRINT_PTS if sprint else RACE_PTS
    if pos <= len(table):
        lines.append([group, f'{ordinal(pos)} place', table[pos - 1]])
    if isinstance(q, int) and q != pos:
        gained = q - pos                    # grid = quali (we have no separate grid)
        n = abs(gained)
        lines.append([group, f"{n} position{'s' if n > 1 else ''} {'gained' if gained > 0 else 'lost'}",
                      max(gained, -10) if sprint else gained])
    if r.get('fastest_lap'):
        lines.append([group, 'Fastest lap', 5 if sprint else 10])
    return lines


def driver_score(r, sprint):
    return sum(p for _, _, p in driver_breakdown(r, sprint))


def quali_bonus_line(qs):
    """Constructor Q2/Q3 bonus from both drivers' quali positions (20-car grid), with its label."""
    q3 = sum(1 for q in qs if isinstance(q, int) and q <= 10)
    q2 = sum(1 for q in qs if isinstance(q, int) and q <= 15)
    if q3 == 2: return 'Both reached Q3', 10
    if q3 == 1: return 'One reached Q3', 5
    if q2 == 2: return 'Both reached Q2', 3
    if q2 == 1: return 'One reached Q2', 1
    return 'Neither reached Q2', -1


def quali_bonus(qs):
    return quali_bonus_line(qs)[1]


REAL_AVG_PPM = 0.9   # F1 Fantasy's Good/Poor boundary ~ an average asset


def price_change(price, last3_points, ppm_scale=1.0):
    """F1 Fantasy rule: rating from average PPM of the last 3 rounds, Tier A > $18.5M moves half as much.
    ppm_scale rescales the 1.2 / 0.9 / 0.6 thresholds: our scoring lacks overtakes/DOTD so PPM runs lower."""
    ppm = sum(p / price for p in last3_points) / len(last3_points) / ppm_scale
    step = 0.3 if ppm > 1.2 else 0.1 if ppm >= 0.9 else -0.1 if ppm >= 0.6 else -0.3
    if price <= 18.5:
        step *= 2
    return max(3.0, round(price + step, 1))


def to_prices(scores, rng, curve=PRICE_CURVE):
    """Half rank, half score gap, so one runaway asset (2026 VCARB) can't squash everyone else; then curved."""
    lo, hi = rng
    n, mn, mx = len(scores), min(scores), max(scores)
    order = sorted(range(n), key=lambda i: scores[i])
    rank = {i: r / (n - 1) if n > 1 else 0.5 for r, i in enumerate(order)}
    gap = lambda x: (x - mn) / (mx - mn) if mx > mn else 0.5
    return [round(lo + (hi - lo) * (0.5 * rank[i] + 0.5 * gap(x)) ** curve, 1) for i, x in enumerate(scores)]


def load_races(year):
    path = os.path.join(DATA_DIR, f'races_{year}.json')
    if not os.path.exists(path):
        return []
    with open(path, encoding='utf-8') as f:
        return [r for r in json.load(f)['races'] if r['status'] == 'complete']


def score_season(races):
    """Fantasy-score every result of one season, per driver and per constructor."""
    d_pts = defaultdict(list)                # driver -> per-round scores
    team_driver_pts = defaultdict(list)      # team -> all driver-round scores
    c_round = defaultdict(lambda: defaultdict(int))  # team -> round -> constructor score
    c_quali = defaultdict(lambda: defaultdict(list))
    d_round, d_team = defaultdict(dict), {}  # for the season stats page
    d_detail = defaultdict(dict)                         # driver -> round -> breakdown lines
    c_detail = defaultdict(lambda: defaultdict(list))    # team -> round -> breakdown lines
    for race in races:
        for r in race['results']:
            lines = driver_breakdown(r, race['sprint'])
            s = sum(p for _, _, p in lines)
            d_detail[r['driver']][race['id']] = lines
            c_detail[r['team']][race['id']].append(['Drivers', r['driver'], s])   # id; page shows the name
            d_pts[r['driver']].append(s)
            d_round[r['driver']][race['id']] = s
            d_team[r['driver']] = r['team']
            team_driver_pts[r['team']].append(s)
            c_round[r['team']][race['id']] += s
            if not race['sprint']:
                c_quali[r['team']][race['id']].append(r.get('quali_pos'))
    for team, rounds in c_quali.items():
        for rid, qs in rounds.items():
            label, bonus = quali_bonus_line(qs)
            c_round[team][rid] += bonus
            c_detail[team][rid].append(['Qualifying bonus', label, bonus])
    return d_pts, d_round, d_team, team_driver_pts, c_round, d_detail, c_detail


def weekends(races):
    """One column per race weekend: a sprint is folded into the Grand Prix that follows it in the file.
    Returns (columns, round id -> weekend id). Short header from `code` (2024/25) or the name (2026);
    a repeated code (2025 has AUS twice) gets a number so the columns stay apart."""
    seen, cols, owner, pending = defaultdict(int), [], {}, []
    for r in races:
        if r['sprint']:
            pending.append(r['id'])
            continue
        code = r.get('code') or r['name']
        seen[code] += 1
        for rid in pending + [r['id']]:
            owner[rid] = r['id']
        cols.append({'id': r['id'], 'name': code + (str(seen[code]) if seen[code] > 1 else ''), 'sprint': bool(pending),
                     'title': f"R{len(cols) + 1} · {r['name'] if r.get('code') else r.get('circuit', code)}"})
        pending = []
    assert not pending, f'sprint without a Grand Prix after it: {pending}'
    return cols, owner


def season_stats(races, db):
    """Weekend-by-weekend table for the stats page (sprint + qualifying + race together)."""
    _, d_round, d_team, _, c_round, d_detail, c_detail = score_season(races)
    cols, owner = weekends(races)
    name = lambda group, i: db[group].get(i, {}).get('name', i)

    def fold(rounds, detail, merge_drivers=False):
        pts, lines = defaultdict(int), defaultdict(list)
        for rid, v in rounds.items():
            pts[owner[rid]] += v
        for rid in [r['id'] for r in races if r['id'] in detail]:   # sprint lines before race lines
            w = lines[owner[rid]]                    # created even when nothing scored
            for g, label, v in detail[rid]:
                hit = merge_drivers and next((l for l in w if l[0] == g == 'Drivers' and l[1] == label), None)
                if hit:
                    hit[2] += v                      # constructor: one line per driver for the weekend
                else:
                    w.append([g, label, v])
        return dict(pts), dict(lines)

    out = {'rounds': cols, 'drivers': [], 'constructors': []}
    for did, rounds in d_round.items():
        pts, lines = fold(rounds, d_detail[did])
        out['drivers'].append({'id': did, 'name': name('drivers', did), 'team': d_team[did],
                               'rounds': pts, 'detail': lines, 'total': sum(pts.values())})
    for t, rounds in c_round.items():
        pts, lines = fold(rounds, c_detail[t], merge_drivers=True)
        out['constructors'].append({'id': t, 'name': name('teams', t), 'team': t,
                                    'rounds': pts, 'detail': lines, 'total': sum(pts.values())})
    for k in ('drivers', 'constructors'):
        out[k].sort(key=lambda x: -x['total'])
    return out


def main():
    with open(os.path.join(DATA_DIR, 'db.json'), encoding='utf-8') as f:
        db = json.load(f)
    races = load_races(BASE)
    d_pts, _, _, team_driver_pts, c_round, _, _ = score_season(races)

    avg = lambda xs: sum(xs) / len(xs) if xs else 0.0

    def past_form(did):
        """Scores from the latest earlier F1 season the driver ran a full-ish part of."""
        for year in range(int(BASE) - 1, int(BASE) - 3, -1):
            old = [driver_score(r, race['sprint']) for race in load_races(year)
                   for r in race['results'] if r['driver'] == did]
            if len(old) >= MIN_RACES:
                return old
        return []
    team_avg = {t: avg(v) for t, v in team_driver_pts.items()}
    grid_min = min(avg(v) for d, v in d_pts.items() if len(v) >= MIN_RACES)

    drivers = []
    for did, d in db['drivers'].items():
        nxt = d['seasons'].get(TARGET)
        if not nxt:
            continue
        team, prev = nxt['team'], d['seasons'].get(BASE, {}).get('team')
        own = d_pts.get(did, [])
        older = past_form(did) if len(own) < MIN_RACES else []
        if older:
            # back on the grid after a (part) season out: old form, but blended with the current car
            basis, score = 'returning', 0.5 * avg(older) + 0.5 * team_avg.get(team, grid_min)
        elif len(own) < MIN_RACES:
            basis, score = 'rookie', 0.5 * team_avg.get(team, grid_min) + 0.5 * grid_min
        elif prev != team:
            basis, score = 'team_change', 0.5 * avg(own) + 0.5 * team_avg.get(team, grid_min)
        else:
            basis, score = 'form', avg(own)
        drivers.append({'id': did, 'name': d['name'], 'team': team, 'basis': basis,
                        'score_per_race': round(score, 2)})

    constructors = [{'id': t, 'name': db['teams'].get(t, {}).get('name', t),
                     'score_per_race': round(avg(list(c_round[t].values())), 2)}
                    for t in {d['team'] for d in drivers}]

    for group, rng in ((drivers, DRIVER_RANGE), (constructors, CONSTRUCTOR_RANGE)):
        for x, price in zip(group, to_prices([x['score_per_race'] for x in group], rng)):
            x['price'] = price
        group.sort(key=lambda x: -x['price'])

    # league-average PPM maps onto the real game's average, so a typical asset holds its price
    ppm_scale = {k: round(sum(x['score_per_race'] / x['price'] for x in g) / len(g) / REAL_AVG_PPM, 3)
                 for k, g in (('drivers', drivers), ('constructors', constructors))}
    # projected move after one race at last season's average: the page's price-change badge
    for k, g in (('drivers', drivers), ('constructors', constructors)):
        for x in g:
            x['trend'] = round(price_change(x['price'], [x['score_per_race']] * 3, ppm_scale[k]) - x['price'], 1)

    # every F1 season with results, newest first, for the stats page and the league's scores's season switch
    stats = {str(y): season_stats(rs, db) for y in range(int(TARGET), 2000, -1) if (rs := load_races(y))}

    out = {'season': int(TARGET), 'based_on': int(BASE), 'budget': 100.0, 'ppm_scale': ppm_scale,
           'drivers': drivers, 'constructors': constructors, 'stats': stats}
    with open(OUT_PATH, 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=2, ensure_ascii=False)
    print(f'✓ fantasy_prices.json: {len(drivers)} drivers, {len(constructors)} constructors, ppm_scale {ppm_scale}')
    for x in drivers:
        print(f"  ${x['price']:>5.1f}M  {x['name']:<22} {x['team']:<13} {x['basis']}")
    for x in constructors:
        print(f"  ${x['price']:>5.1f}M  {x['name']}")


def _self_check():
    assert driver_score({'pos': 1, 'quali_pos': 1, 'fastest_lap': True}, False) == 45
    assert driver_score({'pos': 5, 'quali_pos': 12}, False) == 17       # 10 + 7 gained
    assert driver_score({'pos': 'DNF', 'quali_pos': 3}, True) == -10    # no quali pts in sprint
    assert driver_breakdown({'pos': 3, 'quali_pos': 1, 'fastest_lap': True}, True) == \
        [['Sprint', '3rd place', 6], ['Sprint', '2 positions lost', -2], ['Sprint', 'Fastest lap', 5]]
    assert driver_breakdown({'pos': 'DNF', 'quali_pos': 2}, False) == [['Qualifying', '2nd place', 9], ['Race', 'DNF', -20]]
    assert ordinal(11) == '11th' and ordinal(22) == '22nd'
    assert quali_bonus([4, 9]) == 10 and quali_bonus([16, 20]) == -1
    assert price_change(30.0, [40, 40, 40]) == 30.3                     # Tier A, Great
    assert price_change(5.0, [0, 0, 0]) == 4.4                          # Tier B, Terrible
    assert price_change(3.2, [0, 0, 0]) == 3.0                          # floor
    assert price_change(20.0, [6, 6, 6], ppm_scale=0.33) == 20.1        # 0.3 PPM is "Good" at our scale
    cols, owner = weekends([{'id': 'a', 'name': 'Australian Grand Prix', 'code': 'AUS', 'sprint': False},
                            {'id': 'b', 'name': 'Australian Grand Prix', 'code': 'AUS', 'sprint': False},
                            {'id': 'cs', 'name': 'MONS', 'circuit': 'Monaco Sprint', 'sprint': True},
                            {'id': 'c', 'name': 'MON', 'circuit': 'Monaco', 'sprint': False}])
    assert [x['name'] for x in cols] == ['AUS', 'AUS2', 'MON'] and cols[2]['title'] == 'R3 · Monaco'
    assert cols[2]['sprint'] and not cols[0]['sprint'] and owner['cs'] == 'c'
    ps = to_prices([1, 5, 9, 40], (4.5, 30.0))
    assert ps[0] == 4.5 and ps[-1] == 30.0 and ps == sorted(ps)          # ends pinned, order kept
    assert ps[2] > 4.5 + 25.5 * (9 / 40) ** 1.6                          # 2nd-best priced above a pure linear map


if __name__ == '__main__':
    _self_check()
    main()
