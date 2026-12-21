import test from 'node:test';
import assert from 'node:assert/strict';
import { describeMatchLink, formatMatchWhen, isAppLinkEvent, isBotUserAgent, spotsLabel } from '../src/services/matchLinkRules.js';

const NOW = new Date('2026-12-21T12:00:00Z');
const base = { title: 'Pachanga Canterac', starts_at: '2026-12-22T19:00:00Z', status: 'scheduled', field_name: 'Canterac', city: 'Valladolid', spots_remaining: 3 };

test('open match shows the spots left and the booking button', () => {
  const link = describeMatchLink(base, NOW);
  assert.equal(link.state, 'open');
  assert.equal(link.status, 'Quedan 3 plazas');
  assert.equal(link.button, 'Reservar mi plaza en la app');
  assert.equal(link.place, 'Canterac, Valladolid');
  assert.equal(link.when, 'Martes, 22 de diciembre · 20:00');
  assert.equal(link.spotsLeft, 3);
});

test('one spot uses the singular', () => {
  assert.equal(spotsLabel(1), 'Queda 1 plaza');
  assert.equal(spotsLabel(-2), 'Quedan 0 plazas');
});

test('full by spots or by status points to the waitlist', () => {
  assert.equal(describeMatchLink({ ...base, spots_remaining: 0 }, NOW).state, 'full');
  const byStatus = describeMatchLink({ ...base, status: 'full', spots_remaining: 2 }, NOW);
  assert.equal(byStatus.state, 'full');
  assert.equal(byStatus.spotsLeft, 0);
  assert.match(byStatus.status, /lista de espera/);
});

test('played and cancelled matches send to the next ones', () => {
  const past = describeMatchLink({ ...base, starts_at: '2026-12-20T19:00:00Z' }, NOW);
  assert.equal(past.state, 'past');
  assert.equal(past.button, 'Ver próximos partidos');
  assert.equal(describeMatchLink({ ...base, status: 'cancelled' }, NOW).state, 'cancelled');
});

test('place does not repeat the city when the field already says it', () => {
  assert.equal(describeMatchLink({ ...base, field_name: 'Valladolid', city: 'valladolid' }, NOW).place, 'Valladolid');
  assert.equal(describeMatchLink({ ...base, city: '', location_name: 'Asturias' }, NOW).place, 'Canterac, Asturias');
});

test('bad dates do not break the page', () => {
  assert.equal(formatMatchWhen('nope'), '');
});

test('preview fetchers are not counted as opens', () => {
  assert.equal(isBotUserAgent('WhatsApp/2.23.20.0 A'), true);
  assert.equal(isBotUserAgent('facebookexternalhit/1.1'), true);
  assert.equal(isBotUserAgent('TelegramBot (like TwitterBot)'), true);
  assert.equal(isBotUserAgent(''), true);
  assert.equal(isBotUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'), false);
});

test('the app may only send its own events', () => {
  assert.equal(isAppLinkEvent('share'), true);
  assert.equal(isAppLinkEvent('booking'), true);
  assert.equal(isAppLinkEvent('open'), false);
  assert.equal(isAppLinkEvent(null), false);
});
