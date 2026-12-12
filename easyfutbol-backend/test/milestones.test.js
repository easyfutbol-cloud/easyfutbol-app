import test from 'node:test';
import assert from 'node:assert/strict';
import { milestoneCandidates, milestoneKey, milestoneList, milestonesReachedInMatch } from '../src/services/milestonesService.js';
import { rewardNotice } from '../src/services/engagementRules.js';

const progress = (over = {}) => ({
  matches: 0, goals: 0, assists: 0, mvps: 0,
  best_goals_in_match: 0, best_assists_in_match: 0, complete_player: 0,
  ...over,
});
const codes = (items) => items.map((item) => item.key.replace('hito:', ''));

test('sin partidos no hay hitos', () => {
  assert.deepEqual(milestoneCandidates(progress()), []);
});

test('alcanzar el objetivo exacto da el hito, quedarse a uno no', () => {
  const reached = codes(milestoneCandidates(progress({ matches: 5, goals: 9 })));
  assert.ok(reached.includes('DEBUTANTE'));
  assert.ok(reached.includes('MATCHES_5'));
  assert.ok(!reached.includes('MATCHES_10'));
  assert.ok(reached.includes('FIRST_GOAL'));
  assert.ok(!reached.includes('GOALS_10'));
});

test('cada hito va al libro de EasyPoints con su clave única y sus puntos', () => {
  const [first] = milestoneCandidates(progress({ matches: 1 }));
  assert.deepEqual(first, { amount: 15, type: 'milestone', key: milestoneKey('DEBUTANTE'), description: 'Hito: Debutante' });
});

test('los hitos de un solo partido usan el mejor partido', () => {
  const reached = codes(milestoneCandidates(progress({ matches: 1, goals: 3, best_goals_in_match: 3, assists: 1, complete_player: 1 })));
  for (const code of ['DEBUTANTE', 'FIRST_GOAL', 'FIRST_ASSIST', 'DOUBLE', 'HAT_TRICK', 'COMPLETE_PLAYER']) assert.ok(reached.includes(code), code);
  assert.ok(!reached.includes('ASSISTS_3_MATCH'));
});

test('la lista recorta el progreso al objetivo y marca los conseguidos', () => {
  const list = milestoneList(progress({ matches: 7 }));
  const five = list.find((item) => item.code === 'MATCHES_5');
  const ten = list.find((item) => item.code === 'MATCHES_10');
  assert.equal(five.progress, 5);
  assert.equal(five.completed, true);
  assert.equal(ten.progress, 7);
  assert.equal(ten.completed, false);
  assert.ok(ten.icon && ten.reward > 0);
});

test('progreso ausente o raro no rompe nada', () => {
  assert.deepEqual(milestoneCandidates(undefined), []);
  assert.deepEqual(milestoneCandidates({ matches: 'x' }), []);
});

test('hitos del partido: solo los que se cruzan con ese partido', async () => {
  // Antes del partido: 4 partidos y 1 gol. Con él: 5 partidos, 3 goles (hat-trick no, doblete sí).
  const before = { matchesCount: 4, goalsCount: 1, assistsCount: 0, mvpCount: 0, bestGoalsInMatch: 1, bestAssistsInMatch: 0, completePlayer: 0 };
  const after = { ...before, matchesCount: 5, goalsCount: 3, bestGoalsInMatch: 2 };
  const db = {
    async query(sql) {
      if (sql.includes('FROM matches WHERE id')) return [[{ id: 9, starts_at: new Date('2026-11-01T19:00:00Z') }]];
      return [[sql.includes('m.id <=') ? after : before]];
    },
  };
  const got = (await milestonesReachedInMatch(db, { userId: 1, matchId: 9 })).map((item) => item.code);
  assert.deepEqual(got.sort(), ['DOUBLE', 'MATCHES_5']);
});

test('hitos del partido: un partido anterior a la temporada no celebra nada', async () => {
  const db = { async query() { return [[{ id: 1, starts_at: new Date('2026-03-01T19:00:00Z') }]]; } };
  assert.deepEqual(await milestonesReachedInMatch(db, { userId: 1, matchId: 1 }), []);
});

test('el aviso dice hito cuando hay hitos y retos cuando solo hay retos', () => {
  assert.deepEqual(
    rewardNotice([{ type: 'milestone', amount: 35, description: 'Hito: Hat-trick' }]),
    { title: '🏅 ¡Hito conseguido!', body: 'Hat-trick · +35 EasyPoints' }
  );
  assert.equal(rewardNotice([{ type: 'challenge', amount: 40, description: 'Reto: A' }, { type: 'challenge', amount: 60, description: 'Reto: B' }]).body, 'Has completado 2 retos · +100 EasyPoints');
  const mixed = rewardNotice([{ type: 'challenge', amount: 40, description: 'Reto: A' }, { type: 'milestone', amount: 25, description: 'Hito: 5 partidos jugados' }]);
  assert.equal(mixed.title, '🏅 ¡Hito conseguido!');
  assert.equal(mixed.body, '2 premios nuevos · +65 EasyPoints');
});
