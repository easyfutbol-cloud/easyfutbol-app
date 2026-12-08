import assert from 'node:assert/strict';
import test from 'node:test';

import { computeNewPlayerFunnel } from '../src/services/kpiMetrics.js';

const NOW = new Date('2026-12-08T12:00:00Z');
const DAY = 24 * 3600 * 1000;
const at = (iso, days = 0) => new Date(Date.parse(iso) + days * DAY).toISOString();
const user = (id, createdAt, extra = {}) => ({ id, created_at: createdAt, role: 'player', preferred_location: 'valladolid', ...extra });
const play = (playerId, matchId, startsAt, locationId = 1) => ({ player_id: playerId, match_id: matchId, starts_at: startsAt, location_id: locationId });
const buy = (userId, createdAt) => ({ user_id: userId, type: 'purchase', amount: 5, created_at: createdAt });

const SEPT = '2026-09-05T10:00:00Z';

test('cuenta cada paso dentro de los 60 días del registro', () => {
  const users = [user(1, SEPT), user(2, SEPT), user(3, SEPT), user(4, SEPT)];
  const participations = [
    play(1, 10, at(SEPT, 3)), play(1, 11, at(SEPT, 10)), play(1, 12, at(SEPT, 20)),
    play(2, 10, at(SEPT, 3)), play(2, 13, at(SEPT, 70)), // el segundo cae fuera de la ventana
    play(3, 14, at(SEPT, 5)), play(3, 15, at(SEPT, 6)),
  ];
  const passTransactions = [buy(1, at(SEPT, 1)), buy(2, at(SEPT, 2)), buy(4, at(SEPT, 90))];
  const { overall, monthly } = computeNewPlayerFunnel({ users, participations, passTransactions, now: NOW });
  assert.equal(overall.registrations, 4);
  assert.equal(overall.bought, 2);
  assert.equal(overall.played_1, 3);
  assert.equal(overall.played_2, 2);
  assert.equal(overall.played_3, 1);
  assert.equal(overall.played_without_buying, 1); // el 3 jugó sin comprar
  assert.equal(overall.rate_played_1, 0.75);
  assert.equal(overall.repeat_rate, 0.6667);
  assert.equal(overall.median_days_to_first, 3);
  assert.equal(overall.median_days_first_to_second, 4);
  assert.equal(monthly.find((m) => m.month === '2026-09').registrations, 4);
});

test('las cuentas que aún no han cumplido 60 días no cuentan como perdidas', () => {
  const recent = '2026-11-20T10:00:00Z';
  const { overall } = computeNewPlayerFunnel({ users: [user(1, recent)], participations: [], now: NOW });
  assert.equal(overall.registrations, 0);
  assert.equal(overall.rate_played_1, null);
});

test('los admins no cuentan y el filtro de sede usa la sede del jugador', () => {
  const users = [user(1, SEPT, { role: 'admin' }), user(2, SEPT, { preferred_location: 'asturias' }), user(3, SEPT)];
  assert.equal(computeNewPlayerFunnel({ users, participations: [], now: NOW }).overall.registrations, 2);
  assert.equal(computeNewPlayerFunnel({ users, participations: [], now: NOW, locationId: 2 }).overall.registrations, 1);
});

test('dos entradas del mismo partido son un solo partido', () => {
  const users = [user(1, SEPT)];
  const participations = [play(1, 10, at(SEPT, 3)), play(1, 10, at(SEPT, 3))];
  assert.equal(computeNewPlayerFunnel({ users, participations, now: NOW }).overall.played_2, 0);
});

test('un partido anterior al registro (entrada asignada antes de crear la cuenta) no cuenta', () => {
  const users = [user(1, SEPT)];
  const participations = [play(1, 10, at(SEPT, -2)), play(1, 11, at(SEPT, 4))];
  const { overall } = computeNewPlayerFunnel({ users, participations, now: NOW });
  assert.equal(overall.played_1, 1);
  assert.equal(overall.played_2, 0);
  assert.equal(overall.median_days_to_first, 4);
});
