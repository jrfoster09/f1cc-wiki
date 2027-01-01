// Absolute Data: one season scored under other rules. The rules are the formulas of Eren Aygen's "Absolute Data" Google Sheet.
// A rule: points per place in a Grand Prix (gp) and a sprint (sp), pole bonus, fastest lap bonus down to place flTo, and x2 when the double points finale counts double.
const F1 = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], F1S = [8, 7, 6, 5, 4, 3, 2, 1], F2S = [10, 8, 6, 5, 4, 3, 2, 1], MOTO = [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], MOTOS = [12, 9, 7, 6, 5, 4, 3, 2, 1];
const FIFTY = [50, 40, 34, 28, 24, 21, 18, 16, 14, 12, 10, 8, 7, 6, 5, 4, 3, 2, 1], ELEVENTH = a => p => a[p - 11] || 0;
const STREET = /albert park|jeddah|miami|monaco|gilles|baku|marina bay|singapore|las vegas/i;
const RULES = {
  real: { gp: F1, sp: F1S, fl: 1, flTo: 10, noSprintFl: true, x2: true },
  nascar: { gp: p => p === 1 ? 40 : p === 2 ? 35 : Math.max(1, 37 - p), sp: p => Math.max(0, 11 - p), pole: 1, fl: 1, flTo: 99, x2: true },
  motogp: { gp: MOTO, sp: MOTOS, x2: true },
  indycar: { gp: p => [50, 40, 35, 32, 30, 28, 26, 24, 22][p - 1] || (p <= 20 ? 30 - p : 5), sp: p => [25, 20, 18, 16, 14, 12, 10, 8, 6, 5, 4, 3, 2][p - 1] || (p <= 20 ? 1 : 0), pole: 1, fl: 1, flTo: 99, x2: true },
  formula_e: { gp: F1, sp: F1S, pole: 3, fl: 1, flTo: 10, x2: true },
  lemans: { gp: p => [38, 27, 23, 18, 15, 12, 9, 8, 7, 6, 5, 4, 3, 2][p - 1] || (p <= 20 ? 1 : 0), sp: [...MOTOS, 1] },
  mario: { gp: [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], sp: [7, 5, 4, 3, 2, 1] },
  wrc: { gp: F1, sp: F1S, fl: 5, flTo: 99 },
  f2: { gp: F1, sp: F2S, pole: 2, fl: 1, flTo: 10, x2: true },
  f1_2003: { gp: F2S, sp: [5, 4, 3, 2, 1] },
  f1_1991: { gp: [10, 6, 4, 3, 2, 1], sp: [3, 2, 1] },
  fifty: { gp: FIFTY, sp: p => (FIFTY[p - 1] || 0) / 2, pole: 1, poleTo: 10, fl: 1, flTo: 10 },
  eleventh: { gp: ELEVENTH(F1), sp: ELEVENTH(F1S) },
  podium: { gp: [15, 10, 5], sp: [10] },
  places: { gp: p => p, sp: p => p / 2, fl: 1, flTo: 10 },
  f2_f1: { gp: F1, sp: F1S, noSprintPole: true, pole: 2, fl: 1, flTo: 10 },
  f2_f2: { gp: F1, sp: F2S, noSprintPole: true, pole: 2, fl: 1, flTo: 10 },
  f2_25: { gp: F1, sp: F1, noSprintPole: true, pole: 2, fl: 1, flTo: 10 },
  f2_10: { gp: F2S, sp: F2S, noSprintPole: true, pole: 2, fl: 1, flTo: 10 },
  moto2: { gp: MOTO, sp: MOTOS, noSprintPole: true, pole: 2, fl: 1, flTo: 15 }
};
const isNum = Number.isInteger;

function score(rule, race, p, r) {
  if (!isNum(p) || p < 1) return 0;
  const scale = race.sprint ? rule.sp : rule.gp, pts = typeof scale === 'function' ? scale(p) : scale[p - 1] || 0;
  const fl = r?.fastest_lap && p <= (rule.flTo || 0) && !(race.sprint && rule.noSprintFl) ? rule.fl : 0, pole = r?.quali_pos === 1 && !(race.sprint && rule.noSprintPole) && p <= (rule.poleTo || 99) ? rule.pole || 0 : 0;
  return (pts + fl + pole) * (rule.x2 && race.double_points ? 2 : 1);
}

function computeAllAbsoluteData(races, f2) {
  const all = [...new Set(races.flatMap(e => e.results.map(r => r.driver)))];
  // Adds up one value per driver and race
  const sum = f => { const o = Object.fromEntries(all.map(d => [d, 0])); races.forEach(e => e.results.forEach(r => o[r.driver] += f(r, e) || 0)); return o; };
  const plus = (a, b) => Object.fromEntries(all.map(d => [d, a[d] + b[d]]));
  const by = rule => sum((r, e) => score(RULES[rule], e, r.pos, r));
  const gain = r => isNum(r.pos) && isNum(r.quali_pos) ? r.quali_pos - r.pos : null;
  const best = (e, f) => Math.max(...e.results.map(r => f(r) ?? 0));
  // Scored by how close you come to the highest number of that race: the highest gets the winner's points
  const fromTop = (f, rule) => sum((r, e) => { const v = f(r); return v > 0 ? score(rule, e, best(e, f) - v + 1, r) : 0; });
  const product = f => { const o = {}; races.forEach(e => e.results.forEach(r => { const v = f(r, e); if (v) o[r.driver] = (o[r.driver] || 1) * v; })); return Object.fromEntries(all.map(d => [d, o[d] || 0])); };
  const mean = k => { const o = {}; all.forEach(d => { const l = races.flatMap(e => e.results.filter(r => r.driver === d && isNum(r[k])).map(r => r[k])); if (l.length) o[d] = Math.round(l.reduce((a, b) => a + b) / l.length * 10) / 10; }); return o; };
  const only = (ok, rule) => sum((r, e) => ok(e) ? score(rule, e, r.pos, r) : 0);

  const table = (id, group, name, desc, pts, unit = '') => {
    const l = Object.entries(pts).sort((a, b) => unit === 'P' ? a[1] - b[1] : b[1] - a[1]);
    return { id, group, name, desc, unit, standings: l.map(([driver, points]) => ({ driver, points, pos: l.findIndex(x => x[1] === points) + 1 })) };
  };

  const quali = sum((r, e) => score({ gp: F1, sp: F1S, x2: true }, e, r.quali_pos)), net = sum(r => gain(r)), gained = sum(r => Math.max(0, gain(r)));
  if (f2) return [
    table('f2_f1', 'Other rulebooks', 'F1 points', '25 for a win, 8 for a sprint win, 2 for pole and 1 for the fastest lap.', by('f2_f1')),
    table('f2_f2', 'Other rulebooks', 'Real-life F2', '25 for a win, 10 for a sprint win, 2 for pole and 1 for the fastest lap.', by('f2_f2')),
    table('f2_25', 'Other rulebooks', '25 for every win', 'Sprints pay the same as the feature race.', by('f2_25')),
    table('f2_10', 'Other rulebooks', '10 for every win', 'Feature races pay the same as the sprints.', by('f2_10')),
    table('moto2', 'Other rulebooks', 'Moto2CC', '25-20-16-13-11 down to 15th, 12 for a sprint win.', by('moto2')),
    table('f2_quali', 'Qualifying', 'Qualifying only', 'Race points for the qualifying result.', quali),
    table('f2_avg_quali', 'Qualifying', 'Average grid', 'Average place on the grid, lowest first.', mean('quali_pos'), 'P'),
    table('f2_net', 'Places gained', 'Net places', 'Places gained minus places lost, from grid to finish.', net),
    table('f2_gained', 'Places gained', 'Places gained', 'Only the places gained count, lost places cost nothing.', gained),
    table('f2_avg_finish', 'Places gained', 'Average finish', 'Average finish, lowest first.', mean('pos'), 'P')
  ];

  const aq = mean('quali_pos'), af = mean('pos'), everyRace = by('places'), everyQuali = sum((r, e) => score({ gp: p => p, sp: p => p / 2 }, e, r.quali_pos));
  return [
    table('nascar', 'Other rulebooks', 'NASCCAR', '40 for a win, 35 for second, then one less per place. 1 for pole and the fastest lap.', by('nascar')),
    table('motogp', 'Other rulebooks', 'MotoCC', '25-20-16-13-11, points down to 15th. 12 for a sprint win.', by('motogp')),
    table('lemans', 'Other rulebooks', 'LeMansCC', '38-27-23-18-15, points down to 20th. 12 for a sprint win.', by('lemans')),
    table('mario', 'Other rulebooks', 'Mario Kart', '15-12-10-9-8, points down to 12th. 7 for a sprint win.', by('mario')),
    table('indycar', 'Other rulebooks', 'IndyCar', '50-40-35-32, points for everyone. 1 for pole and the fastest lap.', by('indycar')),
    table('formula_e', 'Other rulebooks', 'Formula E', '25-18-15, 3 for pole and 1 for the fastest lap.', by('formula_e')),
    table('wrc', 'Other rulebooks', 'WRCCC', 'F1 points, but 5 for the fastest lap.', by('wrc')),
    table('f2_system_in_f1', 'Other rulebooks', 'F2CC', '10 for a sprint win, 2 for pole and 1 for the fastest lap.', by('f2')),
    table('f1_2003_2008', 'Other rulebooks', 'F1 2003 to 2008', '10-8-6-5-4-3-2-1. 5 for a sprint win.', by('f1_2003')),
    table('f1_1991_2002', 'Other rulebooks', 'F1 1991 to 2002', '10-6-4-3-2-1. 3 for a sprint win.', by('f1_1991')),
    table('quali', 'Part of the season', 'Qualifying only', 'Race points for the qualifying result.', quali),
    table('combined_quali_race', 'Part of the season', 'Qualifying + race', 'Real points plus the qualifying points.', plus(by('real'), quali)),
    table('sprint', 'Part of the season', 'Sprints only', 'Points from the sprint races.', only(e => e.sprint, RULES.real)),
    table('main_race', 'Part of the season', 'Grands Prix only', 'Real points without the sprints.', only(e => !e.sprint, RULES.real)),
    table('street_tracks', 'Part of the season', 'Street circuits', 'Melbourne, Jeddah, Miami, Monaco, Montreal, Baku, Singapore and Las Vegas.', only(e => STREET.test(e.circuit), RULES.real)),
    table('podium', 'Part of the season', 'Podiums only', '15-10-5 for the podium, 10 for a sprint win.', by('podium')),
    table('pgc', 'Places gained', 'PGC', 'F1 points for the places gained: 25 for the biggest gain of the race, 18 for one place less.', fromTop(gain, { gp: F1, sp: F1S, x2: true })),
    table('pos_gain_loss', 'Places gained', 'Net places', 'Places gained minus places lost, from grid to finish.', net),
    table('just_gained', 'Places gained', 'Places gained', 'Only the places gained count, lost places cost nothing.', gained),
    table('avg_positions', 'Places gained', 'Average gain', 'Average grid place minus average finish.', Object.fromEntries(all.filter(d => aq[d] && af[d]).map(d => [d, Math.round((aq[d] - af[d]) * 10) / 10]))),
    table('system_50_1', 'Just for fun', '50 to 1', '50-40-34-28-24, points down to 19th. Half in sprints.', by('fifty')),
    table('reverse', 'Just for fun', 'Upside down', 'The last car to finish gets the winner\'s points.', fromTop(r => isNum(r.pos) ? r.pos : 0, { gp: F1, sp: F1S, fl: 1, flTo: 10, x2: true })),
    table('eleventh', 'Just for fun', '11th place wins', '25 for 11th, 18 for 12th, 15 for 13th. The top ten gets nothing.', by('eleventh')),
    table('every_pos_race', 'Just for fun', 'Finish = points', 'Your finishing place is your score, so the back wins. Half in sprints.', everyRace),
    table('every_pos_quali', 'Just for fun', 'Grid = points', 'Your grid place is your score, so the back wins. Half in sprints.', everyQuali),
    table('combined_pos', 'Just for fun', 'Grid + finish', 'Every grid place and every finish added up, so the back wins.', plus(everyRace, everyQuali)),
    table('multiply', 'Just for fun', 'Multiplied', 'F1 points multiplied instead of added. Races without points are skipped.', product((r, e) => score({ gp: F1, sp: F1S }, e, r.pos))),
    table('inverse_multiply', 'Just for fun', 'Multiplied places', 'Every finishing place multiplied, so the back wins.', product(r => isNum(r.pos) ? r.pos : 0))
  ];
}
if (typeof module !== 'undefined') module.exports = { computeAllAbsoluteData, score, RULES };
