import test from 'node:test';
import assert from 'node:assert/strict';
import { notifyNominees } from '../src/services/weeklyLineupService.js';

const fakeDb = (rows) => ({ query: async () => [rows] });

test('notifies each nominee once, with their position and a link to the nominee screen', async () => {
  const sent = [];
  const notify = async (_db, payload) => { sent.push(payload); return true; };
  const total = await notifyNominees(7, {
    db: fakeDb([{ user_id: 25, position: 'defensa' }, { user_id: 31, position: 'portero' }]),
    notify,
  });
  assert.equal(total, 2);
  assert.equal(sent[0].type, 'weekly_lineup_nominee');
  assert.match(sent[0].body, /candidato a defensa/);
  assert.deepEqual(sent[0].data, { screen: 'WeeklyLineupNominee' });
  assert.equal(sent[1].dedupeKey, 'weekly-lineup-nominee:7:31');
});

test('a failed or duplicate notice does not stop the rest', async () => {
  let calls = 0;
  const notify = async (_db, { userId }) => {
    calls += 1;
    if (userId === 1) throw new Error('boom');
    return userId !== 2; // 2 ya estaba avisado (dedupe)
  };
  const total = await notifyNominees(3, {
    db: fakeDb([{ user_id: 1, position: 'delantero' }, { user_id: 2, position: 'delantero' }, { user_id: 3, position: 'centrocampista' }]),
    notify,
  });
  assert.equal(calls, 3);
  assert.equal(total, 1);
});

test('notifyVotingOpen avisa una vez a cada usuario con notificaciones y abre la votación', async () => {
  const { notifyVotingOpen } = await import('../src/services/weeklyLineupService.js');
  const db = { query: async () => [[{ user_id: 5 }, { user_id: 9 }, { user_id: null }]] };
  const calls = [];
  const sent = await notifyVotingOpen(42, { db, notify: async (_db, payload) => { calls.push(payload); return payload.userId !== 9; } });
  assert.equal(sent, 1);
  assert.deepEqual(calls.map((c) => c.userId).sort(), [5, 9]);
  assert.equal(calls[0].type, 'weekly_lineup_open');
  assert.equal(calls[0].data.screen, 'WeeklyLineupVote');
  assert.equal(calls[0].dedupeKey, `weekly-lineup-open:42:${calls[0].userId}`);
});
