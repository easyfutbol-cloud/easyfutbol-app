import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHallOfFame, hallOfFameCardStats, hallOfFameMembers, heldRecords, playerPlaques, presentHallOfFame } from '../src/services/hallOfFameRules.js';

const row = (match_id, date, user_id, extra = {}) => ({ match_id, title: `P${match_id}`, starts_at: new Date(`${date}T18:00:00Z`), user_id, goals: 0, assists: 0, saves: 0, is_mvp: 0, result: 'win', ...extra });
const record = (hall, key) => hall.records.find((r) => r.key === key);
const ids = (r) => r.holders.map((h) => h.user_id);

test('igualar un récord lo comparte (cada uno desde su día); superarlo se lo queda uno solo', () => {
  const rows = [row(1, '2026-04-10', 1, { goals: 3 }), row(2, '2026-04-17', 2, { goals: 3 })];
  const shared = record(buildHallOfFame(rows), 'goals_match');
  assert.deepEqual(ids(shared), [1, 2]);
  assert.deepEqual(shared.holders.map((h) => h.since.toISOString().slice(0, 10)), ['2026-04-10', '2026-04-17']);
  assert.deepEqual(ids(record(buildHallOfFame([...rows, row(3, '2026-04-24', 2, { goals: 4 })]), 'goals_match')), [2]);
});

test('igualar de paso un total que luego se supera no deja a nadie de más', () => {
  // 2 llega a 3 goles cuando 1 ya tenía 3, pero 1 sigue marcando: el récord es solo de 1.
  const rows = [row(1, '2026-04-10', 1, { goals: 3 }), row(2, '2026-04-17', 2, { goals: 3 }), row(3, '2026-04-24', 1, { goals: 1 })];
  assert.deepEqual(ids(record(buildHallOfFame(rows), 'goals')), [1]);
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

test('carta Hall of Fame: totales, mejor racha de semanas y récords que tiene', () => {
  const hall = buildHallOfFame([
    row(1, '2026-04-10', 1, { goals: 2, is_mvp: 1 }), row(2, '2026-04-17', 1, { assists: 1 }), row(3, '2026-04-24', 1),
    row(4, '2026-05-15', 1, { goals: 1 }), row(4, '2026-05-15', 2, { goals: 1, saves: 3 }),
  ]);
  const stats = hallOfFameCardStats(hall, 1);
  assert.deepEqual(stats.totals, { matches: 4, goals: 3, assists: 1, mvps: 1, saves: 0, week_streak: 3 });
  assert.deepEqual(stats.records.map((r) => r.key).sort(), ['assists', 'goals', 'goals_match', 'matches', 'mvps', 'week_streak', 'win_streak']);
  assert.equal(stats.records.find((r) => r.key === 'matches').value, 4);
  assert.equal(hallOfFameCardStats(hall, 99), null);
});

test('Hall of Fame: entran los que tienen récord en la general o en su sede, sin repetir récords', () => {
  // Sede A: 1 y 2 juegan; sede B: solo 3 (menos que los de A, pero es el mejor de su sede)
  const a = [row(1, '2026-04-10', 1, { goals: 3 }), row(1, '2026-04-10', 2, { assists: 2 }), row(2, '2026-04-17', 1, { goals: 2 }), row(2, '2026-04-17', 2)];
  const b = [row(3, '2026-04-11', 3, { goals: 1, is_mvp: 1 })];
  const halls = [{ hall: buildHallOfFame([...a, ...b]), place: null }, { hall: buildHallOfFame(a), place: 'A' }, { hall: buildHallOfFame(b), place: 'B' }];
  const members = hallOfFameMembers(halls);
  assert.deepEqual(members.map((m) => m.user_id).sort(), [1, 2, 3]);
  // Más récords primero (el 3 es el único de su sede: los tiene casi todos allí)
  const counts = members.map((m) => m.records.length);
  assert.deepEqual(counts, [...counts].sort((x, y) => y - x));
  // El de la sede B trae sus récords de sede, marcados con su sitio
  const three = heldRecords(halls, 3);
  assert.ok(three.some((r) => r.key === 'goals' && r.place === 'B'));
  assert.ok(three.some((r) => r.key === 'mvps' && r.place === null));
  // Un récord general no se repite por la sede
  assert.equal(heldRecords(halls, 1).filter((r) => r.key === 'goals').length, 1);
  assert.equal(heldRecords(halls, 1).find((r) => r.key === 'goals').place, null);
  // La carta también suma los de sede
  assert.ok(hallOfFameCardStats(halls[0].hall, 3, halls.slice(1)).records.some((r) => r.place === 'B'));
});

test('empate: en la pantalla salen todos, el último en llegar primero, con su fecha (sin los bloqueados)', () => {
  const rows = [row(1, '2026-04-10', 1, { goals: 6 }), row(2, '2026-05-10', 2, { goals: 6 }), row(3, '2026-06-10', 3, { goals: 6 })];
  const hall = buildHallOfFame(rows);
  assert.deepEqual(ids(record(hall, 'goals_match')), [1, 2, 3]);
  const users = new Map([[1, { name: 'Ana' }], [2, { name: 'Bea' }], [3, { name: 'Cris' }]]);
  const shown = (hiddenIds) => presentHallOfFame(hall, { users, viewerId: 9, hiddenIds }).records.find((r) => r.key === 'goals_match').holders;
  assert.deepEqual(shown(new Set()).map((h) => h.name), ['Cris', 'Bea', 'Ana']);
  assert.deepEqual(shown(new Set()).map((h) => h.since.toISOString().slice(0, 10)), ['2026-06-10', '2026-05-10', '2026-04-10']);
  assert.ok(shown(new Set()).every((h) => h.match_title));
  assert.deepEqual(shown(new Set([3])).map((h) => h.name), ['Bea', 'Ana']);
  assert.deepEqual(shown(new Set([1, 2, 3])).map((h) => h.name), ['Jugador']);
  // Los tres siguen en el Hall of Fame (carta) y con su placa.
  assert.deepEqual(hallOfFameMembers([{ hall, place: null }]).map((m) => m.user_id).sort(), [1, 2, 3]);
  for (const id of [1, 2, 3]) assert.ok(playerPlaques(hall, id).some((p) => p.key === 'goals_match'));
});

test('temporadas: los récords empiezan de cero, los clubes no', async () => {
  const { seasonHall } = await import('../src/services/hallOfFameRules.js');
  const old = Array.from({ length: 24 }, (_, i) => row(i + 1, new Date(Date.UTC(2026, 3, 10 + i)).toISOString().slice(0, 10), 1, { goals: 2 }));
  const fresh = [row(100, '2027-01-05', 1, { goals: 1 }), row(100, '2027-01-05', 2, { goals: 3 })];
  const career = buildHallOfFame([...old, ...fresh]);
  const hall = seasonHall(career, buildHallOfFame(fresh));
  assert.deepEqual(ids(record(hall, 'goals')), [2]);
  assert.equal(record(hall, 'goals').value, 3);
  const view = presentHallOfFame(hall, { users: new Map([[1, { name: 'Ana' }], [2, { name: 'Luis' }]]), viewerId: 1 });
  assert.equal(view.clubs.find((c) => c.key === 'matches').me.value, 25);
  assert.equal(hallOfFameCardStats(hall, 1).totals.goals, 1);
  assert.equal(playerPlaques(hall, 2, { year: 2027, place: 'Asturias' })[0].title, 'Más partidos 2027 (Asturias)');
});
