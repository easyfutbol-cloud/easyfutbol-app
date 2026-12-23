import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptsTeamChanges, canNotifyNow, colorRemaining, teamChangeBlock } from '../src/services/teamChangeRules.js';

const now = new Date('2026-12-28T11:00:00Z'); // 12:00 en Madrid
const match = { status: 'scheduled', starts_at: '2026-12-29T19:00:00Z' };
const plus = { eligible: true, suspended: false };
const seat = { ticket_type: 'white' };
const block = (extra = {}) => teamChangeBlock({ match, seats: [seat], plus, now, ...extra })?.code || null;

test('un Plus con una plaza puede pedir el cambio', () => assert.equal(block(), null));

test('explica por qué no se puede pedir', () => {
  assert.equal(block({ seats: [] }), 'NO_SEAT');
  assert.equal(block({ seats: [seat, seat] }), 'MULTIPLE_SEATS');
  assert.equal(block({ seats: [{ ticket_type: 'credit' }] }), 'NO_COLOR');
  assert.equal(block({ plus: { eligible: false } }), 'NOT_PLUS');
  assert.equal(block({ plus: { eligible: false, suspended: true } }), 'SUSPENDED');
  assert.equal(block({ requests: [{ status: 'undone' }] }), 'UNDONE');
  assert.equal(block({ requests: [{ status: 'cancelled' }, { status: 'expired' }] }), 'LIMIT');
});

test('se cierra 2 horas antes y no admite partidos cancelados', () => {
  assert.equal(acceptsTeamChanges(match, new Date('2026-12-29T16:59:00Z')), true);
  assert.equal(acceptsTeamChanges(match, new Date('2026-12-29T17:00:00Z')), false);
  assert.equal(acceptsTeamChanges({ ...match, status: 'full' }, now), true);
  assert.equal(acceptsTeamChanges({ ...match, status: 'cancelled' }, now), false);
});

test('cuenta los huecos de cada color', () => {
  assert.equal(colorRemaining(16, { white: 7, black: 8 }, 'white'), 1);
  assert.equal(colorRemaining(16, { white: 9 }, 'white'), 0);
  assert.equal(colorRemaining(16, {}, 'black'), 8);
});

test('de noche espera a las 9:00 salvo que el plazo acabe antes', () => {
  assert.equal(canNotifyNow(match.starts_at, now), true);
  assert.equal(canNotifyNow(match.starts_at, new Date('2026-12-28T22:30:00Z')), false); // 23:30
  assert.equal(canNotifyNow(match.starts_at, new Date('2026-12-29T01:00:00Z')), false); // 02:00
  assert.equal(canNotifyNow(match.starts_at, new Date('2026-12-29T08:00:00Z')), true); // 9:00
  assert.equal(canNotifyNow('2026-12-29T09:30:00Z', new Date('2026-12-28T22:30:00Z')), true); // partido 10:30
});
