import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDefenseIndex, defenseOf } from '../src/services/defenseService.js';
import { computePlayerCard, defenseScore } from '../src/services/playerCardService.js';

const stats = { matches_played: 12, goals: 1, assists: 3, saves: 0, mvp_count: 1, win_rate: 50 };
const def = (conceded, matches = 10, average = 5) => ({ conceded, matches, average });

test('cuenta los goles del rival', () => {
  const index = buildDefenseIndex([{ match_id: 1, white: '3', black: '1', unknown: '0' }], [
    { match_id: 1, user_id: 7, result: 'win', team: 'white' },
    { match_id: 1, user_id: 8, result: 'loss', team: 'black' },
  ]);
  assert.equal(index.average, 2);
  assert.deepEqual(defenseOf(index, 7), { matches: 1, conceded: 1, average: 2 });
  assert.equal(defenseOf(index, 8).conceded, 3);
  assert.equal(defenseOf(index, 99), null);
});

test('descarta partidos con goles sin equipo, sin goles o que contradicen el resultado', () => {
  const index = buildDefenseIndex([
    { match_id: 1, white: 2, black: 1, unknown: 1 },
    { match_id: 2, white: 0, black: 0, unknown: 0 },
    { match_id: 3, white: 2, black: 1, unknown: 0 },
  ], [
    { match_id: 1, user_id: 7, result: 'win', team: 'white' },
    { match_id: 2, user_id: 7, result: 'draw', team: 'white' },
    { match_id: 3, user_id: 7, result: 'win', team: 'white' },
    { match_id: 3, user_id: 8, result: 'win', team: 'black' },
  ]);
  assert.equal(index.matches, 0);
  assert.equal(index.byUser.size, 0);
});

test('nota: 84 en lo normal, sube al encajar menos y baja al encajar más', () => {
  assert.equal(defenseScore(def(55)), 84);
  assert.ok(defenseScore(def(20)) >= 95, '2 encajados por partido es muy alto');
  assert.ok(defenseScore(def(80)) < 84);
  assert.equal(defenseScore(def(0, 2)), null);
  assert.equal(defenseScore(null), null);
  for (const conceded of [0, 400]) assert.ok(defenseScore(def(conceded)) >= 45 && defenseScore(def(conceded)) <= 99);
});

test('solo cambia a los defensas, y DEF ocupa el hueco de PAR', () => {
  for (const position of ['forward', 'midfielder', 'goalkeeper', null]) {
    assert.deepEqual(computePlayerCard({ ...stats, defense: def(10) }, position), computePlayerCard(stats, position));
  }
  const card = computePlayerCard({ ...stats, defense: def(20) }, 'defender');
  assert.deepEqual(card.attributes.map((a) => a.label), ['GOL', 'ASI', 'DEF', 'VIC', 'MVP', 'EXP']);
  assert.ok(card.overall > computePlayerCard(stats, 'defender').overall);
  assert.ok(card.overall > computePlayerCard({ ...stats, defense: def(80) }, 'defender').overall);
});
