"""Links new fantasy players to their wiki driver (or team principal) by their nickname on the F1CC Discord server.
Runs every hour in sync.yml and writes data/fantasy_members.json: {"discord username": "driver or team id"}.
Needs the bot token in DISCORD_BOT_TOKEN. The log is public, so it never prints nicknames or other members.
Test: python fantasy_members.py --test"""
import json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request

GUILD = '1511327379534909551'
OUT = 'data/fantasy_members.json'

def get(url, headers):
    for last in (False, False, True):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=20) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or last: raise
            time.sleep(min(float(e.headers.get('Retry-After') or 5), 60) + 1)   # Discord asks to slow down

def plain(name):
    return ' '.join(unicodedata.normalize('NFKC', name or '').casefold().split())

def match(nick, db):
    """'Name #number | Team' or 'Name F2 | Team' is a driver, 'Name TP | Team' a principal.
    The full name has to fit one person, or else the surname together with the number (or with TP), as first names get shortened."""
    name = re.split(r'[|/]', nick)[0]
    number = re.search(r'#\s*(\d+)', name)
    name = re.sub(r'#\s*\d+', ' ', name).strip()
    principal = bool(re.search(r'\bTP$', name))
    name = plain(re.sub(r'(^|\s)(TP|F2|F1)$', '', name))
    if not name: return None
    people = {k: plain(v.get('team_principal')) for k, v in db['teams'].items()} if principal else {k: plain(v['name']) for k, v in db['drivers'].items()}
    hits = [k for k, v in people.items() if v == name]
    if not hits and ' ' in name and (principal or number):
        hits = [k for k, v in people.items() if v.split(' ')[-1:] == name.split(' ')[-1:]
                and (principal or str(db['drivers'][k].get('number')) == number[1])]
    return hits[0] if len(hits) == 1 else None

def main():
    token = os.environ.get('DISCORD_BOT_TOKEN', '').strip()
    if not token:
        return print('DISCORD_BOT_TOKEN is not set, skipped.')
    db = json.load(open('data/db.json', encoding='utf-8'))
    linked = json.load(open(OUT, encoding='utf-8'))
    season = json.load(open('data/fantasy_prices.json', encoding='utf-8'))['season']
    page = open('pages/fantasy-teams.html', encoding='utf-8').read()   # the public address and key live there
    base, key = re.search(r'https://\w+\.supabase\.co/rest/v1/', page)[0], re.search(r'sb_publishable_\w+', page)[0]
    teams = get(f'{base}fantasy_teams?select=display_name&season=eq.{season}', {'apikey': key})
    new = {t['display_name'] for t in teams if t['display_name']} - set(linked)
    for user in sorted(new):
        found = get(f'https://discord.com/api/v10/guilds/{GUILD}/members/search?limit=100&query={urllib.parse.quote(user)}',
                    {'Authorization': f'Bot {token}', 'User-Agent': 'DiscordBot (https://f1cc.wiki, 1.0)'})
        m = next((m for m in found if m['user']['username'] == user), None)
        who = m and match(m.get('nick') or m['user'].get('global_name') or '', db)
        if who and who not in linked.values():   # members can rename themselves, so nobody takes over a linked driver
            linked[user] = who
            print(f'{user} -> {who}')
        else:
            print(f'{user}: no sure match, link by hand in {OUT}')
    if new & set(linked):
        with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
            f.write(json.dumps(linked, ensure_ascii=False, indent=2) + '\n')

def test():
    db = {'drivers': {'a': {'name': 'Ann Öz', 'number': 7}, 'b': {'name': 'Bo Li'}, 'c': {'name': 'bo li'}}, 'teams': {'t': {'team_principal': 'Ann Öz'}, 'u': {'team_principal': None}}}
    for nick, want in {'Ann Öz #7 | Haas': 'a', 'ann öz F2 | VAR': 'a', 'Ann Öz TP | T': 't', 'Ann Öz': 'a', 'Bo Li #1 | X': None, 'Ann | X': None, '': None, 'TP | X': None,
                       'An Öz #7 | Haas': 'a', 'An Öz #8 | Haas': None, 'An Öz F2 | VAR': None, 'An Öz TP / T': 't', 'Öz #7': None}.items():
        assert match(nick, db) == want, nick
    print('ok')

if __name__ == '__main__':
    test() if '--test' in sys.argv else main()
