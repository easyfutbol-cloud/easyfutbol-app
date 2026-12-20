import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHeadToHead } from '../src/services/headToHeadRules.js';

const m = (id, mine, theirs, my_team = null, their_team = null, extra = {}) => ({
  match_id: id, title: `P${id}`, starts_at: new Date(Date.UTC(2026, 5, id)), my_result: mine, their_result: theirs, my_team, their_team,
  my_goals: 1, their_goals: 2, my_assists: 0, their_assists: 1, ...extra,
});

test('separa duelos de partidos en el mismo equipo', () => {
  const h = buildHeadToHead([
    m(1, 'win', 'loss', 'white', 'black'), m(2, 'loss', 'win'), m(3, 'win', 'loss'), m(4, 'draw', 'draw', 'white', 'black'),
    m(5, 'win', 'win', 'black', 'black'), m(6, 'loss', 'loss'), m(7, 'draw', 'draw', 'white', 'white'),
  ]);
  assert.equal(h.matches, 7);
  assert.deepEqual(h.rivals, { matches: 4, my_wins: 2, draws: 1, their_wins: 1 });
  assert.deepEqual(h.teammates, { matches: 3, wins: 1, draws: 1, losses: 1, win_rate: 33 });
});

test('un empate sin colores cuenta como partido, pero no se inventa el bando', () => {
  const h = buildHeadToHead([m(1, 'draw', 'draw')]);
  assert.equal(h.matches, 1);
  assert.equal(h.rivals.matches + h.teammates.matches, 0);
  assert.equal(h.last_matches[0].relation, null);
});

test('si cambiaron de equipo en el campo manda el acta, no la entrada', () => {
  assert.equal(buildHeadToHead([m(1, 'win', 'loss', 'white', 'white')]).rivals.my_wins, 1);
  assert.equal(buildHeadToHead([m(1, 'win', 'win', 'white', 'black')]).teammates.wins, 1);
});

test('sin resultado mío se deduce del otro', () => {
  assert.equal(buildHeadToHead([m(1, null, 'win', 'white', 'black')]).rivals.their_wins, 1);
  assert.equal(buildHeadToHead([m(1, null, 'win', 'white', 'white')]).teammates.wins, 1);
});

test('goles y asistencias del otro solo si los enseña', () => {
  const rows = [m(1, 'win', 'loss'), m(2, 'win', 'loss')];
  const hidden = buildHeadToHead(rows, { links: { to_me: 4 } });
  assert.equal(hidden.goals, null);
  assert.equal(hidden.assists, null);
  assert.equal(hidden.links, null);
  assert.equal(buildHeadToHead(rows, { show: { goals: true }, links: { to_me: 4 } }).links, null);
  const shown = buildHeadToHead(rows, { show: { goals: true, assists: true }, links: { to_me: '4', from_me: null } });
  assert.deepEqual(shown.goals, { mine: 2, theirs: 4 });
  assert.deepEqual(shown.links, { to_me: 4, from_me: 0 });
});

test('los últimos 5, del más reciente al más antiguo, y vacío sin partidos', () => {
  const h = buildHeadToHead([1, 2, 3, 4, 5, 6, 7].map((id) => m(id, 'win', 'loss')));
  assert.deepEqual(h.last_matches.map((x) => x.match_id), [7, 6, 5, 4, 3]);
  assert.equal(buildHeadToHead([]).matches, 0);
  assert.equal(buildHeadToHead([]).teammates.win_rate, null);
});
