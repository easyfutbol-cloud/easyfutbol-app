import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMonths, buildPlayerReport, buildReportSummary, buildSeries, buildTeaser, countLinks, matchHighlight, orderGoals, plusTenure, readMatch, readMatches, savedResult, savesInContext } from '../src/services/playerReportRules.js';

const ME = 7;
let nextId = 0;
const START = '2026-12-10T20:00:00Z';
// 'w' y 'b' = gol de cada equipo; mine/assist: índices de los que marcó o asistió
const goalsOf = (matchId, sequence, { mine = [], assist = [], start = START, step = 5 } = {}) => [...sequence].map((c, i) => ({
  id: nextId += 1, match_id: matchId, team_color: c === 'w' ? 'white' : 'black', minute: i * step,
  occurred_at: new Date(new Date(start).getTime() + (i + 1) * step * 60000).toISOString(),
  user_id: mine.includes(i) ? ME : 99, assist_user_id: assist.includes(i) ? ME : null,
}));
const match = (id, extra = {}) => ({ match_id: id, title: 'P', starts_at: START, duration_min: 60, team: 'white', result: 'win', goals: 0, assists: 0, saves: 0, is_mvp: 0, ...extra });

test('el gol de la victoria es el que pone por delante para siempre, no el primero', () => {
  const read = readMatch(match(1), goalsOf(1, 'wbbwww', { mine: [0, 3, 4, 5] }), ME);
  assert.deepEqual(read.mine.map((s) => s.kind), ['ahead', 'equalizer', 'winner', null]);
  assert.deepEqual([read.own, read.against], [4, 2]);
});

test('un empate o una derrota no tienen gol de la victoria', () => {
  assert.deepEqual(readMatch(match(1, { result: 'draw' }), goalsOf(1, 'wb', { mine: [0] }), ME).mine[0].kind, 'ahead');
  assert.deepEqual(readMatch(match(1, { result: 'loss' }), goalsOf(1, 'bwb', { mine: [1] }), ME).mine[0].kind, 'equalizer');
});

test('se descarta el partido si el marcador no cuadra, falta un color o no se sabe el orden', () => {
  assert.equal(readMatch(match(1, { result: 'loss' }), goalsOf(1, 'ww', { mine: [0] }), ME), null);
  assert.equal(readMatch(match(1), [...goalsOf(1, 'ww', { mine: [0] }), { id: 1, team_color: null }], ME), null);
  assert.equal(readMatch(match(1), [], ME), null);
  // Apuntados todos seguidos al acabar
  assert.equal(orderGoals(goalsOf(1, 'wbw', { step: 0.2 })), null);
  // Solo minutos: dos equipos en el mismo minuto
  const sameMinute = goalsOf(1, 'wb').map((g) => ({ ...g, occurred_at: null, minute: 10 }));
  assert.equal(orderGoals(sameMinute), null);
  assert.equal(orderGoals(goalsOf(1, 'wbw').map((g) => ({ ...g, occurred_at: null }))).length, 3);
});

test('si cambió de equipo en el campo manda el color de sus goles; si marcó con los dos, no cuenta', () => {
  assert.equal(readMatch(match(1, { team: 'black' }), goalsOf(1, 'ww', { mine: [0] }), ME).team, 'white');
  assert.equal(readMatch(match(1, { result: 'draw' }), goalsOf(1, 'wb', { mine: [0, 1] }), ME), null);
  assert.equal(readMatch(match(1, { team: null }), goalsOf(1, 'ww'), ME), null);
});

test('informe completo: decisivos, momentos y forma', () => {
  const matches = Array.from({ length: 9 }, (_, i) => match(i + 1, { starts_at: new Date(Date.parse(START) - i * 7 * 864e5).toISOString(), goals: i < 5 ? 2 : 0, field_name: i % 2 ? 'A' : 'B', result: i % 2 ? 'loss' : 'win' }));
  const goals = matches.flatMap((m) => goalsOf(m.match_id, m.result === 'win' ? 'bwww' : 'wbb', { mine: m.result === 'win' ? [1, 2] : [], start: m.starts_at, step: 15 }));
  const r = buildPlayerReport({ userId: ME, matches, goals, peers: { players: 20, position: 'forward', goals: '0.5', assists: 0, saves: 0 } });
  assert.equal(r.decisive.goals, 10); assert.equal(r.decisive.winners, 5); assert.equal(r.decisive.equalizers, 5); assert.equal(r.decisive.of_goals, 10);
  assert.equal(r.moments.total, 10); assert.deepEqual(r.moments.thirds, [0, 5, 5]); assert.equal(r.moments.best, null);
  assert.deepEqual(r.form.items, [{ key: 'goals', recent: 2, before: 0, peers: 0.5 }]);
  assert.equal(r.places.field.label, 'B'); assert.equal(r.places.field.win_rate, 100);
  assert.equal(r.places.weekday, null); // solo juega un día: no hay con qué comparar
});

test('con pocos datos dice lo que falta en vez de inventar', () => {
  const r = buildPlayerReport({ userId: ME, matches: [match(1, { goals: 1 })], goals: goalsOf(1, 'w', { mine: [0] }) });
  assert.deepEqual(r.decisive, { pending: { have: 1, need: 3 } });
  assert.deepEqual(r.moments, { pending: { have: 1, need: 5 } });
  assert.deepEqual(r.form, { pending: { have: 1, need: 8 } });
  const empty = buildPlayerReport({ userId: ME, matches: [], goals: [] });
  assert.equal(empty.matches, 0); assert.deepEqual(empty.months, []);
  assert.equal(buildTeaser(empty), null);
});

test('los meses se cortan en hora de Madrid y se comparan con el mes natural anterior', () => {
  const matches = [
    match(3, { starts_at: '2026-12-31T23:30:00Z', goals: 1 }), // ya es enero en Madrid
    match(2, { starts_at: '2026-12-10T20:00:00Z', goals: 3, is_mvp: 1 }), match(1, { starts_at: '2026-10-10T20:00:00Z', result: 'draw' }),
  ];
  const months = buildMonths(matches, readMatches(matches, [], ME));
  assert.deepEqual(months.map((m) => m.month), ['2027-01', '2026-12', '2026-10']);
  assert.equal(months[0].previous.goals, 3); assert.equal(months[1].previous, null);
  assert.equal(months[1].best.match_id, 2); assert.equal(months[2].best, null);
});

test('conexiones: goles que le han dado y los que ha dado', () => {
  const g = (user_id, assist_user_id) => ({ user_id, assist_user_id });
  assert.deepEqual(countLinks([g(ME, 1), g(ME, 1), g(2, ME), g(3, 4), g(ME, null)], ME), [{ user_id: 1, to_me: 2, from_me: 0 }, { user_id: 2, to_me: 0, from_me: 1 }]);
});

test('dato del partido: primero lo decisivo, luego récord y racha', () => {
  const read = readMatch(match(1), goalsOf(1, 'wbw', { mine: [0], assist: [2] }), ME);
  assert.equal(matchHighlight({ match: match(1), read }).text, 'Tu asistencia en el 2-1 puso a tu equipo por delante hasta el final.');
  const before = [match(4, { goals: 1 }), match(5), match(6, { result: 'loss' })];
  assert.equal(matchHighlight({ match: match(1, { goals: 3 }), read: null, previous: before }).text, '3 goles: nunca habías marcado tantos en un partido.');
  assert.equal(matchHighlight({ match: match(1), read: null, previous: before }).text, 'Llevas 3 victorias seguidas.');
  assert.equal(matchHighlight({ match: match(1, { result: 'loss' }), read: null, previous: before }), null);
});

test('antigüedad: suma periodos, no cuenta bajas ni solapes', () => {
  const now = new Date('2027-01-14T12:00:00Z');
  const d = (start, end = null) => ({ start, end });
  assert.equal(plusTenure([d('2026-10-14T12:00:00Z')], now).tier, 3);
  assert.equal(plusTenure([d('2026-10-14T13:00:00Z')], now).tier, 0);
  assert.equal(plusTenure([d('2026-10-14T12:00:00Z', '2099-12-31'), d('2026-11-01T00:00:00Z', '2027-02-01')], now).months, 3);
  const cut = plusTenure([d('2026-01-01T00:00:00Z', '2026-02-01T00:00:00Z'), d('2026-12-14T12:00:00Z')], now);
  assert.equal(cut.months, 2); assert.equal(cut.next.months, 3);
  assert.deepEqual(plusTenure([], now).months, 0);
  assert.equal(plusTenure([d('2025-01-01T00:00:00Z')], now).next, null);
});

// ---------- porteros ----------
const saveAt = (matchId, minute, user_id = ME, team_color = 'white') => ({ match_id: matchId, user_id, team_color, occurred_at: new Date(Date.parse(START) + minute * 60000).toISOString() });
const kept = (result, sequence, minutes) => {
  const m = match(1, { result, saves: minutes.length });
  const read = readMatch(m, goalsOf(1, sequence, { step: 10 }), ME);
  return savedResult(read, savesInContext(m, read, minutes.map((minute) => saveAt(1, minute)), ME));
};

test('una parada sostiene el resultado solo si encajar ahí lo habría cambiado', () => {
  assert.deepEqual(kept('win', 'wbw', [5, 40]), { result: 'win', saves: 1 });
  assert.equal(kept('win', 'wbw', [5]), null); // antes del gol de la victoria
  assert.equal(kept('win', 'wbww', [35, 50]), null); // ganó por dos
  assert.deepEqual(kept('draw', 'wb', [30, 50]), { result: 'draw', saves: 2 });
  assert.equal(kept('loss', 'wbb', [50]), null);
  assert.equal(kept('win', 'wbw', [40, 41, 41.5]), null); // apuntadas todas de golpe
  assert.equal(kept('win', 'wbw', [300]), null); // apuntada fuera del partido
});

test('portería: medias, cuándo le marcan, según el marcador y quién', () => {
  const matches = [1, 2, 3].map((id) => match(id, { saves: 4 })).concat(match(4, { saves: 1 }), match(5));
  const goals = [1, 2, 3, 4].flatMap((id) => goalsOf(id, 'wbbwww', { step: 9 })).map((g) => (g.match_id === 3 && g.team_color === 'black' ? { ...g, user_id: 50 } : g));
  const saves = [1, 2, 3].flatMap((id) => [12, 20, 30, 50].map((minute) => saveAt(id, minute))).concat(saveAt(4, 20), saveAt(4, 21, 8), saveAt(4, 40, 8));
  const { keeper: k } = buildPlayerReport({ userId: ME, matches, goals, saves, position: 'goalkeeper', teamIds: new Map([['3:50', 'white']]) });
  assert.equal(k.matches, 3); // en el 4 paró más un compañero y en el 5 no paró
  assert.equal(k.saves_per_match, 4);
  assert.deepEqual(k.against, { matches: 3, per_match: 2, clean_sheets: 0, save_rate: 67 });
  assert.deepEqual(k.conceded_thirds, { thirds: [3, 3, 0], total: 6, worst: null });
  assert.deepEqual(k.scorers, [{ user_id: 99, goals: 4 }]); // el 50 los metió en propia puerta
  // Ganando: 2 paradas (min. 12 y 50) y 1 gol; empatando: 1 y 1; perdiendo: 1 y 0
  assert.deepEqual(k.states, [{ key: 'ahead', saves: 6, shots: 9, rate: 67 }, { key: 'level', saves: 3, shots: 6, rate: 50 }]);
});

test('portería: quien no es portero no la ve, y con pocos partidos dice lo que falta', () => {
  const run = (saves, position) => buildPlayerReport({ userId: ME, matches: saves.map((n, i) => match(i + 1, { saves: n })), goals: [], position }).keeper;
  assert.equal(run([1, 0, 0], 'forward'), null);
  assert.deepEqual(run([1, 0], 'goalkeeper'), { pending: { have: 1, need: 3 } });
  assert.equal(run([2, 2, 2, 2, 2], null).matches, 5); // sin posición elegida, pero siempre para
  const k = run([5, 2, 2], 'goalkeeper');
  assert.equal(k.against, null); assert.equal(k.best, 5); assert.deepEqual(k.states, []);
  assert.deepEqual(buildTeaser({ keeper: k }), { keeper: true, value: 9, text: 'paradas en 3 partidos en la portería.' });
});

test('gráficos: del más antiguo al más nuevo, con el marcador solo si es fiable', () => {
  const list = [match(2, { starts_at: '2026-12-15T19:00:00Z', goals: 2, field_name: 'Canterac' }), match(1, { result: 'loss' })];
  const reads = readMatches(list, [...goalsOf(2, 'bwww', { mine: [1, 2], assist: [3], start: '2026-12-15T19:00:00Z' }), ...goalsOf(1, 'ww')], ME);
  const series = buildSeries(list, reads);
  assert.deepEqual(series.map((m) => m.match_id), [1, 2]);
  assert.deepEqual([series[0].own, series[0].involved], [null, null]);
  assert.deepEqual([series[1].own, series[1].against, series[1].involved, series[1].weekday, series[1].month, series[1].field], [3, 1, 3, 'martes', '2026-12', 'Canterac']);
  assert.deepEqual(buildSeries(list, reads, 1).map((m) => m.match_id), [2]);
});

test('tarjeta de Inicio: media reciente, comparación solo con partidos de sobra y paradas si es portero', () => {
  const list = Array.from({ length: 9 }, (_, i) => match(i + 1, { goals: i < 5 ? 2 : 0, assists: i === 0 ? 1 : 0, saves: 4 }));
  const s = buildReportSummary({ matches: list });
  assert.deepEqual([s.metric, s.recent, s.before], ['contributions', { matches: 5, average: 2.2 }, 0]);
  assert.deepEqual(s.bars.map((b) => b.value), [0, 0, 0, 0, 2, 2, 2, 2, 3]);
  assert.equal(buildReportSummary({ matches: list.slice(0, 7) }).before, null);
  assert.deepEqual([buildReportSummary({ matches: list, position: 'goalkeeper' }).metric, buildReportSummary({ matches: list, position: 'goalkeeper' }).recent.average], ['saves', 4]);
  assert.equal(buildReportSummary({ matches: [] }).recent, null);
});
