import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHallOfFame, playerPlaques, presentHallOfFame } from '../src/services/hallOfFameRules.js';

const row = (match_id, date, user_id, extra = {}) => ({ match_id, title: `P${match_id}`, starts_at: new Date(`${date}T18:00:00Z`), user_id, goals: 0, assists: 0, saves: 0, is_mvp: 0, result: 'win', ...extra });
const record = (hall, key) => hall.records.find((r) => r.key === key);
const ids = (r) => r.holders.map((h) => h.user_id);

test('el récord es de quien llegó primero; igualarlo no lo quita y superarlo sí', () => {
  const rows = [row(1, '2026-04-10', 1, { goals: 3 }), row(2, '2026-04-17', 2, { goals: 3 })];
  assert.deepEqual(ids(record(buildHallOfFame(rows), 'goals_match')), [1]);
  assert.deepEqual(ids(record(buildHallOfFame([...rows, row(3, '2026-04-24', 2, { goals: 4 })]), 'goals_match')), [2]);
});

test('si llegan en el mismo partido lo comparten', () => {
  assert.deepEqual(ids(record(buildHallOfFame([row(1, '2026-04-10', 1, { goals: 2 }), row(1, '2026-04-10', 2, { goals: 2 })]), 'goals')), [1, 2]);
});

test('mejorar tu récord no cambia desde cuándo lo tienes', () => {
  const hall = buildHallOfFame([row(1, '2026-04-10', 1, { goals: 2 }), row(2, '2026-04-17', 1, { goals: 1 })]);
  assert.equal(record(hall, 'goals').value, 3);
  assert.equal(record(hall, 'goals').holders[0].since.toISOString().slice(0, 10), '2026-04-10');
});

test('las paradas anteriores a la fecha no cuentan', () => {
  const rows = [row(1, '2026-09-30', 1, { saves: 9 }), row(2, '2026-10-02', 2, { saves: 4 })];
  const hall = buildHallOfFame(rows, { savesSince: '2026-09-30T22:00:00Z' });
  for (const key of ['saves', 'saves_match']) {
    assert.deepEqual(ids(record(hall, key)), [2]);
    assert.equal(record(hall, key).value, 4);
  }
});

test('rachas: el empate corta, el partido sin acta no, y las semanas van seguidas', () => {
  const hall = buildHallOfFame([
    row(1, '2026-04-10', 1), row(2, '2026-04-17', 1, { result: null }), row(3, '2026-04-24', 1),
    row(4, '2026-05-08', 1, { result: 'draw' }), row(5, '2026-05-15', 1),
  ]);
  assert.equal(record(hall, 'win_streak').value, 2);
  assert.equal(record(hall, 'week_streak').value, 3);
});

test('clubes: cada uno en su nivel más alto, y el progreso al siguiente', () => {
  const rows = Array.from({ length: 50 }, (_, i) => row(i + 1, new Date(Date.UTC(2026, 3, 10 + i)).toISOString().slice(0, 10), 1));
  const hall = buildHallOfFame(rows);
  const view = presentHallOfFame(hall, { users: new Map([[1, { name: 'Ana' }]]), viewerId: 1 });
  const club = view.clubs.find((c) => c.key === 'matches');
  assert.deepEqual(club.tiers.map((t) => [t.tier, t.members.length]), [[200, 0], [100, 0], [50, 1], [25, 0]]);
  assert.deepEqual(club.me, { value: 50, next: 100 });
});

test('bloqueados: sin nombre en récords y fuera de los clubes; sin datos no hay récords', () => {
  const rows = Array.from({ length: 25 }, (_, i) => row(i + 1, new Date(Date.UTC(2026, 3, 10 + i)).toISOString().slice(0, 10), 1));
  const view = presentHallOfFame(buildHallOfFame(rows), { users: new Map([[1, { name: 'Ana' }]]), viewerId: 2, hiddenIds: new Set([1]) });
  assert.equal(view.records[0].holders[0].id, null);
  assert.equal(JSON.stringify(view).includes('Ana'), false);
  assert.deepEqual(buildHallOfFame([]).records, []);
});

test('las placas del perfil respetan las estadísticas ocultas', () => {
  const hall = buildHallOfFame([row(1, '2026-04-10', 1, { goals: 3 })]);
  const keys = (visibleStats) => playerPlaques(hall, 1, { visibleStats }).map((p) => p.key);
  assert.ok(keys(null).includes('goals'));
  assert.ok(!keys([]).includes('goals'));
  assert.ok(keys([]).includes('matches'));
});
