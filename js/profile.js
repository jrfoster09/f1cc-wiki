// Shared by the driver and team pages. All numbers come from db.json, elo.json and the race files.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ord = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
const drvHref = d => '/' + encodeURIComponent(d.name.trim().replace(/\s+/g, '_'));
const raceHref = e => `/${e.slug}`;
const logo = id => `/${getTeamLogo(id, '')}`;
const label = k => k.replace('_f2', ' F2');
const cup = (k, team) => `/assets/${k.includes('_f2') ? team ? 'F2T' : 'F2C' : team ? 'WCC' : 'WDC'}.svg`;   // the drivers' or teams' trophy of that season
// One trophy per title won up to and including that season, in the same series
const cups = (db, key, id, isTeam) => { const n = Object.keys(db.seasons).filter(k => k <= key && k.includes('_f2') === key.includes('_f2') && db.seasons[k][isTeam ? 'champion_constructor' : 'champion_driver'] === id).length;
  return n ? `<span class="cupi" role="img" aria-label="${n} title${n > 1 ? 's' : ''}" title="${n} title${n > 1 ? 's' : ''}">${`<img src="${cup(key, isTeam)}" alt="">`.repeat(n)}</span>` : ''; };
const isN = Number.isInteger;
const fin = p => isN(p) ? 'P' + p : p;
const cls = r => !r ? 'none' : !isN(r.pos) ? 'dnf' : r.pos <= 3 ? 'p' + r.pos : r.points > 0 ? 'pts' : 'out';
// 2024 and 2025 ran the real cars: linked from formula1.com, not copied (pages that show them carry a credit). 2026 has the league's own, and 2025 F2 borrows the 2026 ones.
const F1_CARS = { red_bull: 'redbullracing', aston_martin: 'astonmartin', kick_sauber: 'kicksauber', vcarb: { 2024: 'rb', 2025: 'racingbulls' }, haas: { 2024: 'haas', 2025: 'haasf1team' } };
const carSrc = (id, y) => {
  if (['2026', '2026_f2', '2025_f2'].includes(y)) return `/assets/cars/${id}.webp`;
  if (y !== '2024' && y !== '2025') return '';
  const k = F1_CARS[id]?.[y] || F1_CARS[id] || id;
  return `https://media.formula1.com/image/upload/c_lfill,w_600/q_auto/v1740000001/common/f1/${y}/${k}/${y}${k}carright.webp`;
};
const pill = (id, db) => teamPill(id, db.teams, '../', '', `/${id}`);

async function loadAll() {
  const db = await loadDB(), R = {};
  await Promise.all(Object.keys(db.seasons).map(async k => { try { R[k] = (await (await fetch(`/data/races_${k}.json`)).json()).races; } catch { R[k] = []; } }));
  const elo = await fetch('/data/elo.json').then(r => r.json()).catch(() => null);
  const S = Object.keys(db.seasons).sort((a, b) => parseInt(a) - parseInt(b) || (b.includes('f2') ? 1 : 0) - (a.includes('f2') ? 1 : 0)).map(key => {
    const s = db.seasons[key], ev = [];
    seasonWeekends(s, R[key]).forEach(w => {
      const main = w[w.length - 1].r || w[0].r;
      w.forEach(({ r }) => r?.status === 'complete' && ev.push({ key, race: r, slug: raceSlug(r, key, s), flag: main.flag, circuit: main.circuit, sprint: !!r.sprint, name: raceName(main, s) + (r.sprint && w.length > 1 ? ' · Sprint' : ''), res: r.results || [] }));
    });
    return { key, year: key.slice(0, 4), f2: key.includes('f2'), upcoming: s.status === 'upcoming', s, ev };
  });
  return { db, S, elo };
}

const tally = list => { const n = f => list.filter(f).length;
  return { races: list.length, wins: n(x => x.r.pos === 1 && !x.sprint), sprints: n(x => x.r.pos === 1 && x.sprint), podiums: n(x => x.r.pos <= 3), poles: n(x => x.r.quali_pos === 1), fl: n(x => x.r.fastest_lap), dnf: n(x => !isN(x.r.pos)) }; };

// Who finished and who qualified ahead; a car that was not classified loses to one that was
function compare(o, me, mate) {
  const a = isN(me.pos) ? me.pos : 99, b = isN(mate.pos) ? mate.pos : 99;
  if (a < b) o.rf++; else if (b < a) o.ra++;
  if (me.quali_pos && mate.quali_pos) me.quali_pos < mate.quali_pos ? o.qf++ : o.qa++;
}

function driverModel({ db, S, elo }, id) {
  const d = { id, ...db.drivers[id] };
  const seasons = S.map(x => {
    const row = (x.s.driver_standings || []).find(y => y.driver === id);
    const ev = x.ev.map(e => ({ ...e, r: e.res.find(y => y.driver === id) })), run = ev.filter(e => e.r);
    if (!row && !run.length) return null;
    const teams = [...new Set(run.map(e => e.r.team))];
    run.forEach((e, i) => { if (i && run[i - 1].r.team !== e.r.team) e.r.joined = run[i - 1].r.team; });   // first race after a move: the team left behind
    run.forEach(e => e.mate = e.res.find(y => y.team === e.r.team && y.driver !== id));
    return { ...x, row, ev, run, teams: teams.length ? teams : row?.teams || [row.team], t: tally(run) };
  }).filter(Boolean);
  const f1 = seasons.filter(x => !x.f2), top = f1.some(x => x.run.length) ? f1 : seasons, last = seasons[seasons.length - 1];
  const all = top.flatMap(x => x.run), raced = seasons.filter(x => x.run.length);
  const mates = {};
  raced.forEach(x => x.run.forEach(e => { const m = e.mate; if (!m) return;
    const o = mates[m.driver] ??= { id: m.driver, ...db.drivers[m.driver], rf: 0, ra: 0, qf: 0, qa: 0, years: new Set() }; o.years.add(label(x.key));
    compare(o, e.r, m); }));
  const teamId = last.row?.team || last.teams[last.teams.length - 1];
  const best = seasons.filter(x => x.row && !x.upcoming && !x.f2).sort((a, b) => a.row.pos - b.row.pos)[0];
  return { d, seasons, raced, all, f1: f1.length > 0, t: tally(all), points: top.reduce((n, x) => n + (x.row?.points || 0), 0), teamId, team: db.teams[teamId], num: d.seasons?.[last.key]?.number || d.number || '',
    titles: S.filter(x => x.s.champion_driver === id).map(x => x.key), best, mates: Object.values(mates).sort((a, b) => b.rf + b.ra - a.rf - a.ra), elo: ['f1', 'f2'].map(p => [p.toUpperCase(), (elo?.[p]?.rankings || []).find(r => r.driver === id)]).filter(x => x[1]) };
}

function teamModel({ db, S }, id) {
  const team = { id, ...db.teams[id] };
  const seasons = S.map(x => {
    const row = (x.s.constructor_standings || []).find(y => y.team === id);
    const ev = x.ev.map(e => ({ ...e, cars: e.res.filter(y => y.team === id) })), run = ev.flatMap(e => e.cars.map(r => ({ ...e, r })));
    if (!row && !run.length) return null;
    const ids = [...new Set([...run.map(e => e.r.driver), ...(x.upcoming ? (x.s.driver_standings || []).filter(y => y.team === id).map(y => y.driver) : [])])];
    const drivers = ids.map(did => { const l = run.filter(e => e.r.driver === did); return { id: did, ...db.drivers[did], points: l.reduce((n, e) => n + (e.r.points || 0), 0), t: tally(l), row: (x.s.driver_standings || []).find(y => y.driver === did) }; }).sort((a, b) => b.t.races - a.t.races || b.points - a.points);
    return { ...x, row, ev, run, drivers, t: tally(run) };
  }).filter(Boolean);
  const roster = {};
  seasons.forEach(x => x.drivers.forEach(p => { const o = roster[p.id] ??= { id: p.id, name: p.name, flag_emoji: p.flag_emoji, by: {}, points: 0, races: 0, wins: 0 }; o.by[x.key] = p; o.points += p.points; o.races += p.t.races; o.wins += p.t.wins + p.t.sprints; }));
  const raced = seasons.filter(x => x.run.length);
  return { team, seasons, raced, all: raced.flatMap(x => x.run), t: tally(raced.flatMap(x => x.run)), points: seasons.reduce((n, x) => n + (x.row?.points || 0), 0), titles: S.filter(x => x.s.champion_constructor === id).map(x => x.key), roster: Object.values(roster).sort((a, b) => b.points - a.points) };
}

// ── pieces used by more than one mockup ──
const stats = l => `<dl class="st">${l.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const sec = (t, body, extra = '') => `<section class="sec"><h2>${t}${extra}</h2>${body}</section>`;
const seasonBtns = (l, on) => `<div class="tabs2">${l.map(x => `<button data-season="${x.key}" aria-pressed="${x.key === on}">${label(x.key)}</button>`).join('')}</div>`;
const tile = (e, r) => r ? `<a class="tl ${cls(r)}" href="${raceHref(e)}" title="${esc(e.name)}: ${fin(r.pos)}">${isN(r.pos) ? r.pos : r.pos === 'DSQ' ? 'DQ' : 'NF'}</a>` : `<span class="tl none" title="${esc(e.name)}: did not race"></span>`;
const KEY = `<div class="key"><span><i class="tl p1"></i>Win</span><span><i class="tl p2"></i>2nd</span><span><i class="tl p3"></i>3rd</span><span><i class="tl pts"></i>Points</span><span><i class="tl out"></i>No points</span><span><i class="tl dnf"></i>Not classified</span></div>`;
const flags = ev => ev.map(e => `<span class="fl" title="${esc(e.name)}">${e.flag}${e.sprint ? '<b>S</b>' : ''}</span>`).join('');
const duel = (a, b, what) => { const n = a + b || 1; return `<div class="du"><b class="${a >= b ? 'up' : ''}">${a}</b><div><span>${what}</span><i><u style="width:${a / n * 100}%"></u></i></div><b class="${b > a ? 'up' : ''}">${b}</b></div>`; };
function posLine(pts) {   // championship place by season; 1st at the top
  const W = 600, H = 190, max = Math.max(5, ...pts.map(p => p.v)), X = i => pts.length < 2 ? W / 2 : 50 + i * (W - 100) / (pts.length - 1), Y = v => 40 + (v - 1) / (max - 1) * (H - 85);
  return `<svg class="pl" viewBox="0 0 ${W} ${H}" role="img" aria-label="${pts.map(p => `${p.k}: ${ord(p.v)}`).join(', ')}"><polyline points="${pts.map((p, i) => X(i) + ',' + Y(p.v)).join(' ')}"/>${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.v)}" r="6"/><text class="v" x="${X(i)}" y="${Y(p.v) - 14}">${ord(p.v)}</text><text x="${X(i)}" y="${H - 8}">${p.k}</text>`).join('')}</svg>`;
}
function eloLine(h) {
  const W = 600, H = 190, v = h.map(x => x.elo_after), lo = Math.min(...v), hi = Math.max(...v), X = i => 8 + i * (W - 70) / (v.length - 1 || 1), Y = n => 24 + (hi - n) / (hi - lo || 1) * (H - 64);
  const yrs = h.map((x, i) => [x.season, i]).filter(([y, i]) => !i || h[i - 1].season !== y);
  return `<svg class="pl" viewBox="0 0 ${W} ${H}" role="img" aria-label="Elo rating from ${v[0]} to ${v[v.length - 1]}">${yrs.map(([y, i]) => `<line x1="${X(i)}" x2="${X(i)}" y1="10" y2="${H - 28}"/><text class="s" x="${X(i) + 4}" y="${H - 8}">${y}</text>`).join('')}<polyline points="${v.map((n, i) => X(i).toFixed(1) + ',' + Y(n).toFixed(1)).join(' ')}"/><circle cx="${X(v.length - 1)}" cy="${Y(v[v.length - 1])}" r="5"/><text class="v s" x="${X(v.length - 1) + 9}" y="${Y(v[v.length - 1]) + 5}">${Math.round(v[v.length - 1])}</text>${h.map((x, i) => `<rect x="${(X(i) - 4).toFixed(1)}" y="0" width="8" height="${H - 28}"><title>${esc(x.race)} ${x.season}: ${Math.round(x.elo_after)}</title></rect>`).join('')}</svg>`;
}
// Firsts and championships in date order; firsts from the same race share one entry, a title follows the last race of its season
function milestones(runs, list, db, titles = []) {
  const out = [];
  list.filter(Boolean).map(([t, e]) => ({ t, e, at: runs.indexOf(e) })).sort((a, b) => a.at - b.at).forEach(x => {
    const same = out.find(y => y.e.key === x.e.key && y.e.race === x.e.race);
    same ? same.t += ', ' + x.t[0].toLowerCase() + x.t.slice(1) : out.push(x);
  });
  titles.forEach(({ key, points }) => out.push({ t: key.includes('f2') ? 'F2 champion' : 'World champion', key, points, at: runs.findLastIndex(e => e.key === key) + .5 }));
  out.sort((a, b) => a.at - b.at);
  return out.length ? `<div class="tl2">${out.map(({ t, e, key, points }) => e
    ? `<a href="${raceHref(e)}"><span>${label(e.key)}</span><b>${t}</b><span>${e.flag} ${esc(e.name)}</span>${db ? `<span>${esc(db.drivers[e.r.driver].name)}</span>` : ''}</a>`
    : `<a class="ti" href="/${key}"><span>${label(key)}</span><b>${db ? t.replace('champion', 'champions') : t}</b><span>${points} points</span></a>`).join('')}</div>` : '';
}
function best(all) {   // best circuits: most points, then the better average finish
  const by = {};
  all.forEach(e => { const k = trackMap(e.circuit); if (!k) return; const o = by[k] ??= { map: k, id: trackId(e.circuit), name: e.name.replace(' · Sprint', ''), flag: e.flag, l: [], pts: 0, sum: 0 }; o.l.push(e); o.pts += e.r.points || 0; o.sum += isN(e.r.pos) ? e.r.pos : 20; });
  const top = Object.values(by).sort((a, b) => b.pts - a.pts || a.sum / a.l.length - b.sum / b.l.length).slice(0, 3);
  return top.length ? sec('Best circuits', `<div class="trk">${top.map(o => { const t = tally(o.l), hi = Math.min(...o.l.map(e => isN(e.r.pos) ? e.r.pos : 99));
    return `<a href="/${o.id}"><div class="tm">${o.map}</div><b>${o.flag} ${esc(o.name)}</b>${stats([['Wins', t.wins], t.sprints && ['Sprint wins', t.sprints], ['Podiums', t.podiums], ['Points', o.pts], !t.wins && !t.sprints && hi < 99 && ['Best', ord(hi)]])}</a>`; }).join('')}</div>`) : '';
}

// Tabs over the page; the season table inside one of them is redrawn when another season is picked
const pageTabs = l => `<div class="tabs">${l.map(([k, n]) => `<button class="tab-btn" data-tab="${k}" data-tab-group="default">${n}</button>`).join('')}</div>${l.map(([k, , h]) => `<div class="tab-panel" data-tab="${k}" data-tab-group="default">${h}</div>`).join('')}`;
function mountProfile(html, color, seasons, detail) {
  const root = document.getElementById('content');
  root.style.setProperty('--c', color);
  root.innerHTML = html;
  const emoji = el => window.twemoji?.parse(el, { folder: 'svg', ext: '.svg' });
  const box = document.getElementById('season-detail'), draw = key => {
    box.innerHTML = detail(seasons.find(x => x.key === key));
    box.querySelectorAll('[data-season]').forEach(b => b.onclick = () => { draw(b.dataset.season); box.querySelector('[aria-pressed=true]').focus(); });
    emoji(box);
  };
  if (box) draw(seasons[seasons.length - 1].key);
  initTabs();
  emoji(root);
}
