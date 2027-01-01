import hashlib
import json
import os
import shutil
import glob
import re

def slugify(name):
    # Replace spaces with underscore (Wikipedia style)
    slug = re.sub(r'\s+', '_', name.strip())
    # Remove any invalid filename characters
    slug = re.sub(r'[\/\\:\*\?"<>\|]', '', slug)
    return slug

def race_slug(race, season_key, season):
    """Same address as raceSlug() in js/core.js: 2026_Monaco_GP"""
    name = race['name']
    if re.fullmatch(r'[A-Z0-9]{2,5}', name):
        name = next((c['name'] for c in season.get('calendar', []) if c['round'] == race['round']), name)
    name = re.sub(r' Race$', '', name.replace('Grand Prix', 'GP', 1))
    return season_key + '_' + re.sub(r'[^A-Za-z0-9]+', '_', name).strip('_')

def stamp_assets():
    """Add ?v=<hash> to our own js and css links, so a browser never pairs a new page with a cached old script."""
    digest = hashlib.sha256()
    for path in sorted(glob.glob('js/*.js') + glob.glob('css/*.css') + glob.glob('data/*.js')):
        with open(path, 'rb') as f:
            digest.update(f.read())
    version = digest.hexdigest()[:10]
    link = re.compile(r'((?:src|href)="(?:\.\./|/)?(?:js|css|data)/[\w-]+\.(?:js|css))"')
    count = 0
    for path in glob.glob('*.html') + glob.glob('pages/*.html') + ['js/head.js']:
        with open(path, encoding='utf-8') as f:
            text = f.read()
        text, n = link.subn(rf'\1?v={version}"', text)
        if n:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(text)
        count += n
    print(f"Stamped {count} js and css links with v={version}.")

def main():
    print("Generating clean root pages and driver vanity pages...")

    # 1. Copy pages/*.html (except pages/index.html) to root
    copied_pages = 0
    for page_path in glob.glob('pages/*.html'):
        base = os.path.basename(page_path)
        if base == 'index.html':
            continue
        shutil.copy(page_path, base)
        copied_pages += 1
    print(f"Copied {copied_pages} core pages to root.")

    # 2. Read db.json to get all drivers
    with open('data/db.json', 'r', encoding='utf-8') as f:
        db = json.load(f)

    # 3. Read driver.html template
    with open('pages/driver.html', 'r', encoding='utf-8') as f:
        driver_template = f.read()

    drivers = db.get('drivers', {})
    generated_count = 0

    for driver_id, driver_data in drivers.items():
        name = driver_data.get('name', driver_id)
        slug = slugify(name)

        # Inject PRESET_DRIVER_ID so the page loads this driver instantly without query params
        preset_script = f'<script>window.PRESET_DRIVER_ID = "{driver_id}"; window.PRESET_DRIVER_SLUG = "{slug}";</script>'
        page_html = driver_template.replace('<head>', f'<head>\n  {preset_script}')

        target_file = f'{slug}.html'
        with open(target_file, 'w', encoding='utf-8') as f:
            f.write(page_html)
        generated_count += 1

    print(f"Generated {generated_count} driver vanity pages.")

    # 4. One page per season (/2026, /2026_f2); season.html reads the year from its address
    for season in db.get('seasons', {}):
        shutil.copy('pages/season.html', f'{season}.html')

    # 5. One page per team (/haas, /rodin); team.html reads the team from its address
    for team in db.get('teams', {}):
        shutil.copy('pages/team.html', f'{team}.html')

    # One page per circuit (/monza), named after its drawing; circuits.html reads it from its address
    for path in glob.glob('assets/tracks/*.svg'):
        shutil.copy('pages/circuits.html', f'{os.path.splitext(os.path.basename(path))[0]}.html')

    shutil.copy('pages/circuits.html', 'babi.html')   # Yas Marina's second address

    # 6. One page per race (/2026_Monaco_GP); race.html reads the race from its address
    for key, season in db.get('seasons', {}).items():
        if os.path.exists(f'data/races_{key}.json'):
            with open(f'data/races_{key}.json', encoding='utf-8') as f:
                for race in json.load(f)['races']:
                    shutil.copy('pages/race.html', f'{race_slug(race, key, season)}.html')

    stamp_assets()

if __name__ == '__main__':
    main()
