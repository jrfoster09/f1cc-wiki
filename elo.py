#!/usr/bin/env python3
"""
F1CC ELO Engine
===============
Rates drivers from every finished race in data/races_<year>.json (F1) and data/races_<year>_f2.json (F2),
in two separate pools. New season files are picked up by themselves. Outputs data/elo.json.

- Everyone starts at 1500. Each race counts as a duel with every other finisher: beating a higher rated
  driver earns more, losing to a lower rated one costs more. Sprints count half.
- Each team has its own rating, learned from the same duels and added to the driver's side of the
  expectation, so a result in a strong car earns less. It is not shown as part of the driver's rating.
- A driver who does not finish has no duels, so a retirement changes nothing.
- Between seasons a rating keeps 40% of its distance to 1500 (teams 50%).
- A driver's first F1 rating is 1500 plus 20% of what they gained in F2.

The factors were picked on 2024-25 results and checked on 2026: the higher rated of two drivers finished
ahead 57% of the time in F1 (previous version 53%, average finish of the season so far 55%). In F2 it is 54%,
no better than the average finish.
"""

import glob
import json
import os
import re
from collections import defaultdict
from datetime import date
from itertools import combinations

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
OUT_PATH = os.path.join(DATA_DIR, 'elo.json')

START         = 1500.0
K             = 32
SPRINT_FACTOR = 0.5
DRIVER_CARRY  = 0.4   # share of the distance to 1500 kept between seasons
TEAM_CARRY    = 0.5
F2_CARRY      = 0.2


def expected(a, b):
    return 1.0 / (1.0 + 10.0 ** ((b - a) / 400.0))


class Pool:
    def __init__(self, feeder=None):
        self.feeder = feeder          # the F2 pool, for a driver's first F1 rating
        self.elo, self.peak, self.history = {}, {}, {}
        self.team = defaultdict(lambda: START)
        self.season, self.opening = None, {}

    def start_season(self, year):
        self.season = year
        for ratings, carry in ((self.elo, DRIVER_CARRY), (self.team, TEAM_CARRY)):
            for x in ratings:
                ratings[x] = START + (ratings[x] - START) * carry
        self.opening = {}             # rating before the first race of this season; also: who raced in it

    def add(self, driver):
        if driver not in self.elo:
            seed = self.feeder.elo.get(driver, START) if self.feeder else START
            self.elo[driver] = self.peak[driver] = START + (seed - START) * F2_CARRY
            self.history[driver] = []
        self.opening.setdefault(driver, self.elo[driver])

    def race(self, race):
        results = race['results']
        for r in results:
            self.add(r['driver'])
        before = {r['driver']: self.elo[r['driver']] for r in results}
        finishers = [r for r in results if isinstance(r['pos'], int)]
        d_gain, t_gain = defaultdict(float), defaultdict(float)
        for a, b in combinations(finishers, 2):
            strength = lambda r: self.elo[r['driver']] + self.team[r['team']] - START
            gain = (a['pos'] < b['pos']) - expected(strength(a), strength(b))
            d_gain[a['driver']] += gain
            d_gain[b['driver']] -= gain
            if a['team'] != b['team']:
                t_gain[a['team']] += gain
                t_gain[b['team']] -= gain
        k = K * (SPRINT_FACTOR if race.get('sprint') else 1) / max(len(results) - 1, 1)
        for team, gain in t_gain.items():
            self.team[team] += k * gain / 2     # two cars
        for r in results:
            driver = r['driver']
            self.elo[driver] += k * d_gain[driver]
            self.peak[driver] = max(self.peak[driver], self.elo[driver])
            self.history[driver].append({
                'season': self.season, 'round': race['round'], 'race': race['name'],
                'event_type': 'SPRINT' if race.get('sprint') else 'RACE',
                'elo_before': round(before[driver], 1), 'elo_after': round(self.elo[driver], 1),
                'delta': round(self.elo[driver] - before[driver], 2),
            })

    def output(self):
        """Drivers of the latest season first, with a rank; drivers who did not race in it follow without one."""
        rows = [{
            'pos': None, 'driver': d, 'active': d in self.opening,
            'current_elo': round(elo, 1), 'peak_elo': round(self.peak[d], 1),
            'season_change': round(elo - self.opening[d], 1) if d in self.opening else None,
            'total_races': len(self.history[d]), 'history': self.history[d],
        } for d, elo in self.elo.items()]
        rows.sort(key=lambda r: (not r['active'], -r['current_elo']))
        for i, r in enumerate(rows):
            if r['active']:
                r['pos'] = i + 1
        return {'season': self.season, 'rankings': rows}


def load_seasons():
    """[(year, is_f2, finished races)], oldest first and F1 before F2, so F1 newcomers bring last year's F2 rating."""
    seasons = []
    for path in glob.glob(os.path.join(DATA_DIR, 'races_*.json')):
        m = re.fullmatch(r'races_(\d{4})(_f2)?\.json', os.path.basename(path))
        if not m:
            continue
        with open(path, encoding='utf-8') as f:
            races = [r for r in json.load(f)['races'] if r.get('status') == 'complete' and r.get('results')]
        if races:
            seasons.append((int(m[1]), bool(m[2]), races))
    return sorted(seasons, key=lambda s: s[:2])


def run():
    f2 = Pool()
    f1 = Pool(feeder=f2)
    for year, is_f2, races in load_seasons():
        pool = f2 if is_f2 else f1
        pool.start_season(year)
        for race in races:
            pool.race(race)
        print(f'{year} {"F2" if is_f2 else "F1"}: {len(races)} races')
    out = {'last_updated': str(date.today()), 'f1': f1.output(), 'f2': f2.output()}
    with open(OUT_PATH, 'w', encoding='utf-8') as f:
        json.dump(out, f, indent=2, ensure_ascii=False)
    for name in ('f1', 'f2'):
        top = out[name]['rankings'][0]
        print(f'✓ {name.upper()} {out[name]["season"]}: #1 {top["driver"]} {top["current_elo"]}')


def _self_check():
    res = lambda *p: [{'driver': d, 'team': t, 'pos': pos} for d, t, pos in p]
    race = lambda results, **kw: {'round': 1, 'name': 'X', 'results': results, **kw}
    p = Pool()
    p.start_season(2024)
    p.race(race(res(('a', 't', 1), ('b', 't', 2), ('c', 'u', 3), ('d', 'u', 'DNF'))))
    assert p.elo['a'] > p.elo['b'] > p.elo['c'] and p.elo['d'] == START      # a retirement changes nothing
    assert abs(sum(p.elo.values()) - 4 * START) < 1e-9                       # points only change hands
    assert p.team['t'] > START > p.team['u']
    gain = p.elo['a'] - START
    p.start_season(2025)
    assert abs(p.elo['a'] - START - gain * DRIVER_CARRY) < 1e-9
    p.race(race(res(('b', 't', 1), ('c', 'u', 2))))
    rows = p.output()['rankings']
    assert [r['pos'] for r in rows] == [1, 2, None, None] and rows[0]['driver'] == 'b'
    up = Pool(feeder=p)
    up.start_season(2026)
    up.add('b')
    assert abs(up.elo['b'] - START - (p.elo['b'] - START) * F2_CARRY) < 1e-9


if __name__ == '__main__':
    _self_check()
    run()
