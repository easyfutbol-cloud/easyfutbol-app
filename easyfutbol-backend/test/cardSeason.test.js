import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_SEASON_START, cardSeasonSince, getCardStatsForUsers, getSnapshotStats } from '../src/services/cardSeasonService.js';
import { computePlayerCard } from '../src/services/playerCardService.js';

const BEFORE = new Date('2026-12-31T22:59:59Z');
const AFTER = new Date('2026-12-31T23:00:00Z');
const row = (matches, goals) => ({ user_id: 7, matches_played: matches, goals, assists: 0, saves: 0, mvp_count: 0, wins: matches, losses: 0, draws: 0 });
// El 7 lleva 20 partidos en 2026 y `season` en 2027; el 8 no ha jugado nunca.
const db = (season) => ({
  query: async (sql, params) => {
    if (sql.includes('match_live_events')) return [[]];
    const since = params.includes(CARD_SEASON_START);
    assert.equal(sql.includes('starts_at >= ?'), since);
    const found = since ? season : row(20, 30);
    return [found && params[0].includes(7) ? [found] : []];
  },
});

test('se reinicia a las 00:00 de Madrid del 1 de enero de 2027, ni un segundo antes', () => {
  assert.equal(cardSeasonSince(BEFORE), null);
  assert.equal(cardSeasonSince(AFTER), CARD_SEASON_START);
});

test('antes cuenta todo; después, solo 2027 y todos empiezan sin media', async () => {
  const before = (await getCardStatsForUsers(db(null), [7, 8], BEFORE)).get(7);
  assert.equal(computePlayerCard(before, 'forward').provisional, false);
  const after = await getCardStatsForUsers(db(null), [7, 8], AFTER);
  for (const id of [7, 8]) {
    const card = computePlayerCard(after.get(id), 'forward');
    assert.equal(card.provisional, true);
    assert.equal(card.matches_played, 0);
  }
  const three = (await getCardStatsForUsers(db(row(3, 3)), [7], AFTER)).get(7);
  assert.equal(computePlayerCard(three, 'forward').provisional, false);
});

test('una carta que se guarda usa 2027 si ya ha jugado y, si no, lo de siempre', async () => {
  assert.equal((await getSnapshotStats(db(null), 7, AFTER)).matches_played, 20);
  assert.equal((await getSnapshotStats(db(row(2, 4)), 7, AFTER)).matches_played, 2);
  assert.equal((await getSnapshotStats(db(null), 7, BEFORE)).matches_played, 20);
  assert.equal(await getSnapshotStats(db(null), 8, AFTER), undefined);
});
