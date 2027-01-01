// Clean .html from address bar
(function() {
  if (typeof window !== 'undefined' && window.location) {
    var p = window.location.pathname;
    if (p.endsWith('/index.html') || p.endsWith('/index')) {
      var c = p.replace(/\/index(\.html)?$/, '') || '/';
      window.history.replaceState(null, '', c + window.location.search + window.location.hash);
    } else if (p.endsWith('.html')) {
      var c = p.replace(/\.html$/, '');
      window.history.replaceState(null, '', c + window.location.search + window.location.hash);
    }
  }
})();

// ── F1CC Core JS ──
// Loads db.json and exposes helpers used by all pages.

var DB = (typeof window !== 'undefined' && window.DB) ? window.DB : null;

async function loadDB() {
  if (DB) return DB;
  const resp = await fetch('../data/db.json', { cache: 'no-cache' });
  DB = await resp.json();
  return DB;
}

// Call from index.html (same dir as data/)
async function loadDBRoot() {
  if (DB) return DB;
  const resp = await fetch('data/db.json', { cache: 'no-cache' });
  DB = await resp.json();
  return DB;
}

const TEAM_LOGOS = {
  red_bull:      'assets/logos/redbull.png',
  ferrari:       'assets/logos/ferrari.png',
  mclaren:       'assets/logos/mclaren.png',
  mercedes:      'assets/logos/mercedes.png',
  aston_martin:  'assets/logos/astonMartin.png',
  alpine:        'assets/logos/alpine.png',
  williams:      'assets/logos/williams.png',
  vcarb:         'assets/logos/visarb.png',
  kick_sauber:   'assets/logos/kick_sauber.png',
  haas:          'assets/logos/haas.png',
  audi:          'assets/logos/audi.png',
  prema:         'assets/logos/prema.png',
  mp_motorsport: 'assets/logos/mp.png',
  dams:          'assets/logos/dams.png',
  var:           'assets/logos/var.png',
  campos:        'assets/logos/campos.png',
  trident:       'assets/logos/trident.png',
  invicta:       'assets/logos/invicta.png',
  rodin:         'assets/logos/rodin.png',
  hitech:        'assets/logos/hitech.png',
  aix:           'assets/logos/aix.png',
  art:           'assets/logos/art.png',
};

function getTeamLogo(teamId, prefix = '../') {
  const rel = TEAM_LOGOS[teamId];
  return rel ? `${prefix}${rel}` : '';
}

const TEAM_SVGS = {
  red_bull:      'assets/logos/redbull.svg',
  ferrari:       'assets/logos/ferrari.svg',
  mclaren:       'assets/logos/mclaren.svg',
  mercedes:      'assets/logos/mercedes.svg',
  aston_martin:  'assets/logos/astonMartin.svg',
  alpine:        'assets/logos/alpine.svg',
  williams:      'assets/logos/williams.svg',
  vcarb:         'assets/logos/visarb.svg',
  kick_sauber:   'assets/logos/kick_sauber.svg',
  haas:          'assets/logos/haas.svg',
  audi:          'assets/logos/audi.svg',
  prema:         'assets/logos/prema.svg',
  mp_motorsport: 'assets/logos/mp.svg',
  dams:          'assets/logos/dams.svg',
  var:           'assets/logos/var.svg',
  campos:        'assets/logos/campos.svg',
  trident:       'assets/logos/trident.svg',
  invicta:       'assets/logos/invicta.svg',
  rodin:         'assets/logos/rodin.svg',
  hitech:        'assets/logos/hitech.svg',
  aix:           'assets/logos/aix.svg',
  art:           'assets/logos/art.svg',
};

function getTeamSvg(teamId, prefix = '../') {
  const rel = TEAM_SVGS[teamId];
  return rel ? `${prefix}${rel}` : '';
}

// Team colour light enough to read as text on our greys (Ferrari, Audi, Rodin are too dark as they are)
function teamTextColor(hex) { return `color-mix(in srgb, ${hex} 60%, #fff)`; }

function getTeamStyle(teamId, teams) {
  const t = teams[teamId];
  if (!t) return '';
  const hex = t.color;
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  // text is the team colour mixed with white: dark liveries (Ferrari, Audi, Rodin) are unreadable otherwise
  return `background:rgba(${r},${g},${b},0.22);color:color-mix(in srgb, ${hex} 45%, #fff);border-color:rgba(${r},${g},${b},0.55)`;
}

function teamPill(teamId, teams, prefix = '../', label, href) {
  const t = teams[teamId];
  if (!t) return '';
  const logo = getTeamLogo(teamId, prefix);
  const imgHtml = logo ? `<img src="${logo}" alt="" style="height:12px;width:auto;object-fit:contain" onerror="this.style.display='none'">` : '';
  const [open, close] = href ? [`a href="${href}" title="${t.name}"`, 'a'] : ['span', 'span'];
  return `<${open} class="team-pill" style="${getTeamStyle(teamId, teams)};display:inline-flex;align-items:center;gap:6px">${imgHtml}${label || t.short}</${close}>`;
}

// Pill that opens the team page. Use teamPill inside cards that are links themselves.
function teamLink(teamId, teams, label) {
  return teamPill(teamId, teams, '../', label, `/${teamId}`) || teamId || '—';
}

// Small tag for a driver's F1 academy
function academyTag(teamId, teams, suffix = '') {
  const t = teams[teamId];
  return t ? `<a class="academy-tag" href="/${teamId}" title="${t.name} Academy" style="${getTeamStyle(teamId, teams)};display:inline-flex;align-items:center;gap:5px"><img src="${getTeamLogo(teamId)}" alt="" style="height:10px;width:auto;object-fit:contain" onerror="this.style.display='none'">${t.short}${suffix}</a>` : '';
}

// Top three as a podium. items: { icon, name, sub, val, color }, in finishing order
function podiumHtml(items) {
  return `<div class="pod">${items.slice(0, 3).map((x, i) => `<div class="pod-i p${i + 1}" style="--c:${x.color || 'var(--navy-border)'}">
    <div class="pod-icon">${x.icon}</div><div class="pod-box"><b>${i + 1}</b><div class="pod-name">${x.name}</div>${x.sub || ''}<div class="pod-val">${x.val}</div></div></div>`).join('')}</div>`;
}

// Circuit name (spelled differently in every season file) -> drawing in assets/tracks
const TRACKS = [[/albert/i, 'albert_park'], [/bahrain/i, 'bahrain'], [/jeddah/i, 'jeddah'], [/suzuka/i, 'suzuka'], [/shanghai/i, 'shanghai'],
  [/miami/i, 'miami'], [/imola/i, 'imola'], [/monaco|monte carlo/i, 'monaco'], [/barcelona/i, 'catalunya'], [/villeneuve/i, 'villeneuve'],
  [/red bull ring/i, 'red_bull_ring'], [/silverstone/i, 'silverstone'], [/\bspa\b/i, 'spa'], [/hungaroring/i, 'hungaroring'], [/zandvoort/i, 'zandvoort'],
  [/monza/i, 'monza'], [/baku/i, 'baku'], [/marina bay/i, 'marina_bay'], [/americas|cota/i, 'americas'], [/rodriguez/i, 'rodriguez'],
  [/interlagos/i, 'interlagos'], [/las vegas/i, 'vegas'], [/losail|lusail/i, 'losail'], [/yas marina/i, 'yas_marina']];
const trackId = circuit => TRACKS.find(([re]) => re.test(circuit || ''))?.[1];
function trackMap(circuit) {
  const t = trackId(circuit);
  return t ? `<img class="trackphoto" src="../assets/tracks/${t}.webp" alt="" loading="lazy"><span class="trackmap" style="-webkit-mask-image:url(../assets/tracks/${t}.svg);mask-image:url(../assets/tracks/${t}.svg)"></span>` : '';
}
const TRACK_CREDIT = '<p class="track-credit"><a href="/credits" target="_blank" rel="noopener">Track drawing and photo credits</a></p>';

// A sprint that is its own round joins the Grand Prix after it: [[{ c: calendar entry, r: race }], …]
function seasonWeekends(season, races) {
  const cal = season.calendar || [];
  const rows = (cal.length ? cal : races).map(c => ({ c, r: races.find(x => x.round === c.round) }));
  const base = x => (x.c.code || '').replace(/S$/, '').slice(0, 2);
  const real = x => x.r?.flag && x.r.flag !== '🏁';   // some sprint rounds carry a chequered flag, not the country's
  const weekends = [];
  rows.forEach((x, i) => {
    const prev = rows[i - 1], w = weekends[weekends.length - 1];
    const same = prev?.c.sprint && !x.c.sprint && w?.length === 1 &&
      (real(x) && real(prev) ? x.r.flag === prev.r.flag : base(x) === base(prev));
    same ? w.push(x) : weekends.push([x]);
  });
  return weekends;
}

// Some race files only carry a code ("AUS", "SPR"); the calendar has the full name
function raceName(race, season) {
  return /^[A-Z0-9]{2,5}$/.test(race.name) ? season?.calendar?.find(c => c.round === race.round)?.name || race.name : race.name;
}

// Short address of a race: 2026_Monaco_GP, 2026_Chinese_GP_Sprint, 2026_f2_Monaco_Feature
// shortcut: two races with one name in a season would share it, add the round number if that ever happens. generate_pages.py (race_slug) makes the same names.
function raceSlug(race, key, season) {
  return `${key}_${raceName(race, season).replace('Grand Prix', 'GP').replace(/ Race$/, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
}

function posBadge(pos) {
  const cls = pos === 1 ? 'p1' : pos === 2 ? 'p2' : pos === 3 ? 'p3' : '';
  return `<div class="pos-badge ${cls}">${pos}</div>`;
}

// [given name, surname] for the cards that set the surname large. Chinese names have the surname in front: surname_first in db.json
function nameParts(d) {
  const [first, ...rest] = d.name.trim().split(/\s+/);
  return !rest.length ? ['', first] : d.surname_first ? [rest.join(' '), first] : [first, rest.join(' ')];
}

function getDriverSlug(driverId, drivers) {
  const d = (drivers || (typeof DB !== 'undefined' ? DB?.drivers : null))?.[driverId];
  if (d && d.name) {
    return d.name.trim().replace(/\s+/g, '_');
  }
  return driverId ? `driver?id=${driverId}` : '';
}

function driverLink(driverId, drivers) {
  const d = (drivers || (typeof DB !== 'undefined' ? DB?.drivers : null))?.[driverId];
  if (!d) return driverId;
  const slug = getDriverSlug(driverId, drivers);
  return `<a class="driver-name-link" href="${slug}">${d.name}</a>`;
}

function driverCell(driverId, drivers) {
  const d = drivers[driverId];
  if (!d) return `<td>${driverId}</td>`;
  return `<td><div class="driver-name-cell"><span class="driver-flag">${d.flag || ''}</span>${driverLink(driverId, drivers)}</div></td>`;
}

function initTabs() {
  // ARIA tablist setup
  document.querySelectorAll('.tabs').forEach(tablist => {
    tablist.setAttribute('role', 'tablist');
  });

  document.querySelectorAll('.tab-btn').forEach(btn => {
    const tab = btn.dataset.tab;
    const group = btn.dataset.tabGroup || 'default';
    const panelId = `tabpanel-${tab}-${group}`;
    const btnId = `tab-${tab}-${group}`;

    btn.id = btnId;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', 'false');
    btn.setAttribute('aria-controls', panelId);

    const panel = document.querySelector(`.tab-panel[data-tab="${tab}"][data-tab-group="${group}"]`);
    if (panel) {
      panel.id = panelId;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', btnId);
      panel.setAttribute('tabindex', '0');
    }

    btn.addEventListener('click', () => {
      document.querySelectorAll(`.tab-btn[data-tab-group="${group}"]`).forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      document.querySelectorAll(`.tab-panel[data-tab-group="${group}"]`).forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      document.querySelector(`.tab-panel[data-tab="${tab}"][data-tab-group="${group}"]`)?.classList.add('active');
    });

    btn.addEventListener('keydown', (e) => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
      e.preventDefault();
      const allTabs = [...document.querySelectorAll(`.tab-btn[data-tab-group="${group}"]`)];
      const idx = allTabs.indexOf(btn);
      let target;
      if (e.key === 'ArrowRight') target = allTabs[(idx + 1) % allTabs.length];
      else if (e.key === 'ArrowLeft') target = allTabs[(idx - 1 + allTabs.length) % allTabs.length];
      else if (e.key === 'Home') target = allTabs[0];
      else if (e.key === 'End') target = allTabs[allTabs.length - 1];
      if (target) { target.click(); target.focus(); }
    });
  });

  // Activate first tab in each group
  const groups = new Set();
  document.querySelectorAll('.tab-btn').forEach(b => groups.add(b.dataset.tabGroup || 'default'));
  groups.forEach(g => {
    const first = document.querySelector(`.tab-btn[data-tab-group="${g}"]`);
    if (first && !document.querySelector(`.tab-btn[data-tab-group="${g}"].active`)) first.click();
  });
}

function initMobileNav() {
  const btn = document.getElementById('nav-hamburger');
  const links = document.getElementById('nav-links');
  if (!btn || !links) return;

  btn.addEventListener('click', () => {
    const isOpen = links.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(isOpen));
    btn.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
  });

  // Close on link click
  links.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => {
      links.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Open navigation menu');
    });
  });

  // Close on resize to desktop
  window.addEventListener('resize', () => {
    if (window.innerWidth > 700) {
      links.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });
}

document.addEventListener('DOMContentLoaded', initMobileNav);

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function countryFlag(code) {
  if (!code) return '';
  return code.toUpperCase().replace(/./g, c => String.fromCodePoint(c.charCodeAt(0) + 127397));
}

function initNav(activePage) {
  const nav = document.getElementById('nav');
  if (!nav) return;
  nav.querySelectorAll('a').forEach(a => {
    if (a.dataset.page === activePage) a.classList.add('active');
  });
}

function buildStandingsTable(standings, db, showGap = true) {
  if (!standings || standings.length === 0) return '<p style="color:var(--text-muted);padding:1rem 0">No standings data yet.</p>';
  const leader = standings[0]?.points || 0;
  return `
  <table class="standings-table">
    <thead>
      <tr>
        <th style="width:40px">Pos</th>
        <th>Driver</th>
        <th>Team</th>
        <th><abbr title="Wins">W</abbr></th><th><abbr title="Podiums">P</abbr></th>
        <th>Pts</th>
        ${showGap ? '<th>Gap</th>' : ''}
      </tr>
    </thead>
    <tbody>
      ${standings.map((s, i) => {
        const d = db.drivers[s.driver];
        const gap = s.points === leader ? '—' : '+' + (leader - s.points);
        return `<tr class="${i === 0 ? 'leader' : ''}">
          <td>${posBadge(s.pos)}</td>
          ${driverCell(s.driver, db.drivers)}
          <td>${teamLink(s.team, db.teams)}</td>
          <td>${s.wins ?? 0}</td>
          <td>${s.podiums ?? 0}</td>
          <td class="pts-cell">${s.points}</td>
          ${showGap ? `<td class="gap-cell">${gap}</td>` : ''}
        </tr>`;
      }).join('')}
    </tbody>
  </table>`;
}

function buildConstructorTable(standings, db) {
  if (!standings || standings.length === 0) return '<p style="color:var(--text-muted);padding:1rem 0">No data yet.</p>';
  const leader = standings[0]?.points || 0;
  return `
  <table class="standings-table">
    <thead>
      <tr>
        <th style="width:40px">Pos</th>
        <th>Constructor</th>
        <th>Points</th>
        <th>Gap</th>
      </tr>
    </thead>
    <tbody>
      ${standings.map((s, i) => {
        const t = db.teams[s.team];
        const gap = s.points === leader ? '—' : '+' + (leader - s.points);
        return `<tr class="${i === 0 ? 'leader' : ''}">
          <td>${posBadge(s.pos)}</td>
          <td>${teamPill(s.team, db.teams)}&nbsp;&nbsp;<a class="driver-name-link" href="/${s.team}">${t?.name || s.team}</a></td>
          <td class="pts-cell">${s.points}</td>
          <td class="gap-cell">${gap}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>`;
}

