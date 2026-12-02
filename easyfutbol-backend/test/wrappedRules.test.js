import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWrapped, relationship, playerPersona } from '../src/services/wrappedRules.js';
import { wrappedPeriod } from '../src/services/wrappedService.js';

const ME = 1;
// 21:00 en Madrid en verano = 19:00 UTC.
const at = (date, utcHour = 19) => new Date(`${date}T${String(utcHour).padStart(2, '0')}:00:00Z`);
const match = (id, date, extra = {}) => ({
  match_id: id, title: `Partido ${id}`, starts_at: at(date), duration_min: 60,
  field_name: 'Campo A', goals: 0, assists: 0, saves: 0, is_mvp: 0, result: 'win', team: 'white', ...extra,
});

test('el periodo de 2026 empieza en el lanzamiento de la app (abril, hora de Madrid)', () => {
  const { startDate, start, end } = wrappedPeriod(2026);
  assert.equal(startDate, '2026-04-01');
  assert.equal(start.toISOString(), '2026-03-31T22:00:00.000Z');
  assert.equal(end.toISOString(), '2026-12-31T23:00:00.000Z');
  assert.equal(wrappedPeriod(2027).startDate, '2027-01-01');
});

test('relación por color de camiseta y, sin color, por el resultado', () => {
  assert.equal(relationship({ team: 'white', result: 'draw' }, { team: 'white', result: 'draw' }), 'teammate');
  assert.equal(relationship({ team: 'white', result: 'win' }, { team: 'black', result: 'loss' }), 'rival');
  assert.equal(relationship({ team: null, result: 'win' }, { team: 'black', result: 'loss' }), 'rival');
  assert.equal(relationship({ team: null, result: 'loss' }, { team: null, result: 'loss' }), 'teammate');
  assert.equal(relationship({ team: null, result: 'draw' }, { team: null, result: 'draw' }), null);
});

test('totales, rachas, mejor mes y mejor partido', () => {
  const myMatches = [
    match(1, '2026-05-05', { goals: 1, result: 'win' }),
    match(2, '2026-05-12', { goals: 2, result: 'win' }),
    match(3, '2026-05-19', { result: 'loss' }),
    match(4, '2026-06-02', { goals: 3, assists: 1, is_mvp: 1, result: 'win' }),
    match(5, '2026-09-01', { saves: 4, result: 'draw', duration_min: 90 }),
  ];
  const w = buildWrapped({ userId: ME, year: 2026, myMatches });
  assert.equal(w.full, true);
  assert.equal(w.totals.matches, 5);
  assert.equal(w.totals.goals, 6);
  assert.equal(w.totals.minutes, 330);
  assert.equal(w.totals.mvps, 1);
  assert.equal(w.totals.win_rate, 60);
  assert.equal(w.streaks.best_win_streak, 2);
  // 5, 12 y 19 de mayo son tres semanas seguidas; el 2 de junio ya no.
  assert.equal(w.streaks.best_week_streak, 3);
  assert.equal(w.best_month.month, '2026-05');
  assert.equal(w.best_month.label, 'mayo');
  assert.equal(w.best_match.match_id, 4);
  assert.equal(w.habits.favorite_weekday.day, 'martes');
  assert.equal(w.habits.favorite_hour.hour, 21);
  assert.equal(w.first_match.match_id, 1);
  assert.deepEqual(w.months.map((m) => m.month), ['2026-05', '2026-06', '2026-09']);
});

test('némesis, mejores compañeros, con quién y contra quién', () => {
  const myMatches = [
    match(1, '2026-05-05', { result: 'loss', team: 'white' }),
    match(2, '2026-05-12', { result: 'loss', team: null }),
    match(3, '2026-05-19', { result: 'win', team: 'white' }),
    match(4, '2026-05-26', { result: 'draw', team: 'white' }),
  ];
  const coPlayers = [
    { match_id: 1, user_id: 2, name: 'Nemo', result: 'win', team: 'black' },
    { match_id: 2, user_id: 2, name: 'Nemo', result: 'win', team: null },
    { match_id: 3, user_id: 2, name: 'Nemo', result: 'loss', team: 'black' },
    { match_id: 3, user_id: 3, name: 'Socio', result: 'win', team: 'white' },
    { match_id: 4, user_id: 3, name: 'Socio', result: 'draw', team: 'white' },
    { match_id: 4, user_id: 3, name: 'Socio', result: 'draw', team: 'white' }, // fila duplicada
    { match_id: 99, user_id: 4, name: 'Fuera', result: 'win', team: 'white' }, // partido que no es mío
  ];
  const w = buildWrapped({ userId: ME, year: 2026, myMatches, coPlayers });
  assert.equal(w.people.distinct_players, 2);
  assert.deepEqual(w.people.nemesis.map((p) => [p.name, p.count]), [['Nemo', 2]]);
  assert.deepEqual(w.people.best_partners.map((p) => [p.name, p.count]), [['Socio', 1]]);
  assert.deepEqual(w.people.most_against.map((p) => [p.name, p.count]), [['Nemo', 3]]);
  assert.deepEqual(w.people.most_with.map((p) => [p.name, p.count]), [['Socio', 2]]);
  assert.deepEqual(w.people.victims.map((p) => [p.name, p.count]), [['Nemo', 1]]);
});

test('socio de gol y percentil', () => {
  const w = buildWrapped({
    userId: ME,
    year: 2026,
    myMatches: [match(1, '2026-05-05', { goals: 2 })],
    goalLinks: [
      { scorer_id: 1, scorer_name: 'Yo', assister_id: 5, assister_name: 'Pase' },
      { scorer_id: 1, scorer_name: 'Yo', assister_id: 5, assister_name: 'Pase' },
      { scorer_id: 6, scorer_name: 'Delantero', assister_id: 1, assister_name: 'Yo' },
    ],
    ranking: { rank: 3, total: 120 },
  });
  assert.equal(w.full, false);
  assert.equal(w.goal_links.assisted_you_most.name, 'Pase');
  assert.equal(w.goal_links.assisted_you_most.count, 2);
  assert.equal(w.goal_links.you_assisted_most.name, 'Delantero');
  assert.equal(w.ranking.top_percent, 3);
});

test('sin partidos devuelve un wrapped vacío sin romperse', () => {
  const w = buildWrapped({ userId: ME, year: 2026 });
  assert.equal(w.totals.matches, 0);
  assert.equal(w.best_match, null);
  assert.equal(w.best_month, null);
  assert.equal(w.persona.key, 'teammate');
});

test('el tipo de jugador sigue el orden de las reglas', () => {
  assert.equal(playerPersona({ matches: 5, goals: 6, assists: 0, saves: 0, mvps: 0, winRate: 0, decided: 5, favoriteHour: 21 }).key, 'killer');
  assert.equal(playerPersona({ matches: 5, goals: 0, assists: 0, saves: 20, mvps: 0, winRate: 0, decided: 5, favoriteHour: 21 }).key, 'wall');
  assert.equal(playerPersona({ matches: 10, goals: 1, assists: 1, saves: 0, mvps: 0, winRate: 70, decided: 10, favoriteHour: 21 }).key, 'winner');
  assert.equal(playerPersona({ matches: 3, goals: 0, assists: 0, saves: 0, mvps: 0, winRate: 30, decided: 3, favoriteHour: 22 }).key, 'night');
});
