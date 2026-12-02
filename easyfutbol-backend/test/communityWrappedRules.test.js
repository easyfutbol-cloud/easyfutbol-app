import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCommunityWrapped, matchWinner, personalizeCommunityWrapped } from '../src/services/communityWrappedRules.js';

const start = new Date('2026-03-31T22:00:00Z'); // 1 abr 00:00 Madrid

const matches = [
  { match_id: 1, title: 'A', starts_at: '2026-04-07T17:00:00Z', duration_min: 60, field_name: 'Norte', location_id: 1, location_name: 'Valladolid' },
  { match_id: 2, title: 'B', starts_at: '2026-04-14T17:00:00Z', duration_min: 90, field_name: 'Norte', location_id: 1, location_name: 'Valladolid' },
  { match_id: 3, title: 'C', starts_at: '2026-05-02T10:00:00Z', duration_min: 60, field_name: 'Sur', location_id: 2, location_name: 'Asturias' },
  { match_id: 4, title: 'Sin acta', starts_at: '2026-05-03T10:00:00Z', duration_min: 60, field_name: 'Sur', location_id: 2, location_name: 'Asturias' },
];
const row = (match_id, user_id, name, extra = {}) => ({ match_id, user_id, name, avatar_url: null, goals: 0, assists: 0, saves: 0, is_mvp: 0, result: null, team: null, ...extra });
const stats = [
  row(1, 10, 'Ana', { goals: 3, assists: 1, is_mvp: 1, result: 'win', team: 'white' }),
  row(1, 11, 'Bea', { goals: 1, result: 'win', team: 'white' }),
  row(1, 12, 'Carla', { goals: 2, result: 'loss', team: 'black' }),
  row(2, 10, 'Ana', { goals: 1, result: 'win', team: 'black' }),
  row(2, 11, 'Bea', { assists: 2, result: 'win', team: 'black' }),
  row(2, 12, 'Carla', { saves: 5, result: 'loss', team: 'white' }),
  row(3, 10, 'Ana', { result: 'draw' }),
  row(3, 13, 'Dani', { goals: 4, result: 'draw' }),
];
const firstMatches = [
  { user_id: 10, first_at: '2025-10-01T17:00:00Z' }, // venía de la web
  { user_id: 11, first_at: '2026-04-07T17:00:00Z' },
  { user_id: 12, first_at: '2026-04-07T17:00:00Z' },
  { user_id: 13, first_at: '2026-05-02T10:00:00Z' },
];
const goalLinks = [
  { scorer_id: 10, assister_id: 11 }, { scorer_id: 10, assister_id: 11 }, { scorer_id: 11, assister_id: 10 },
];

const build = () => buildCommunityWrapped({ year: 2026, periodStart: '2026-04-01', periodStartUtc: start, matches, stats, firstMatches, goalLinks });

test('totales solo con partidos con acta', () => {
  const data = build();
  assert.equal(data.totals.matches, 3);
  assert.equal(data.totals.players, 4);
  assert.equal(data.totals.new_players, 3);
  assert.equal(data.totals.goals, 11);
  assert.equal(data.totals.saves, 5);
  assert.equal(data.totals.minutes, 210);
  assert.equal(data.totals.fields, 2);
});

test('meses, sedes y jugadores nuevos por mes', () => {
  const data = build();
  assert.deepEqual(data.months.map((m) => [m.month, m.matches, m.players, m.new_players]), [['2026-04', 2, 3, 2], ['2026-05', 1, 2, 1]]);
  assert.equal(data.best_month.month, '2026-04');
  assert.deepEqual(data.sedes.map((s) => [s.name, s.matches, s.players]), [['Valladolid', 2, 3], ['Asturias', 1, 2]]);
  assert.equal(data.habits.favorite_weekday.day, 'martes');
});

test('líderes, récords y blancos contra negros', () => {
  const data = build();
  // Empate a 4: va antes quien los marcó en menos partidos.
  assert.deepEqual(data.leaders.goals.slice(0, 2).map((p) => p.name), ['Dani', 'Ana']);
  assert.equal(data.leaders.goals[0].value, 4);
  assert.equal(data.leaders.saves[0].name, 'Carla');
  assert.equal(data.leaders.win_rate.length, 0); // nadie llega a 10 partidos decididos
  assert.equal(data.records.most_goals_in_match.name, 'Dani');
  assert.equal(data.records.wildest_match.match_id, 1);
  assert.equal(data.records.best_win_streak.name, 'Ana');
  assert.deepEqual(data.colors, { white: 1, black: 1, draw: 1 });
});

test('pareja del año y conexión de gol', () => {
  const data = build();
  assert.deepEqual(data.duos[0].players.map((p) => p.name), ['Ana', 'Bea']);
  assert.equal(data.duos[0].count, 2);
  assert.equal(data.connections[0].assister.name, 'Bea');
  assert.equal(data.connections[0].scorer.name, 'Ana');
  assert.equal(data.connections[0].count, 2);
});

test('matchWinner deduce el color por quien perdió', () => {
  assert.equal(matchWinner([{ team: 'white', result: 'loss' }]), 'black');
  assert.equal(matchWinner([{ team: null, result: 'win' }]), null);
  assert.equal(matchWinner([{ team: null, result: 'draw' }]), 'draw');
});

test('personalizar quita bloqueados y añade tu hueco', () => {
  const data = personalizeCommunityWrapped(build(), { userId: 12, hiddenIds: new Set([11]) });
  assert.ok(!data.leaders.assists.some((p) => p.user_id === 11));
  assert.equal(data.duos.length, 0);
  assert.equal(data.connections.length, 0);
  assert.equal(data.you.matches, 2);
  assert.equal(data.you.rank, 2);
  assert.equal(data.you.total, 4);
  assert.equal(data._players, undefined);
  assert.equal(personalizeCommunityWrapped(build(), { userId: 99 }).you, null);
});

test('sin partidos devuelve ceros', () => {
  const data = buildCommunityWrapped({ year: 2026, periodStart: '2026-04-01', periodStartUtc: start });
  assert.equal(data.totals.matches, 0);
  assert.equal(data.best_month, null);
  assert.equal(data.records.wildest_match, null);
});
